import { API_BASE } from '../config'
import { ApiError } from './errors'
import { trackRequest } from './connection'

/* ============ الجلسة =============
   - access token: يعيش في الذاكرة فقط (ما نكتبه في localStorage عشان ما تسرقه أي ثغرة XSS)
   - refresh token: كوكي httpOnly يديرها المتصفح والسيرفر، الجافاسكربت ما تشوفها */
let accessToken = null
export const getToken = () => accessToken
export const setToken = (t) => {
  accessToken = t
}

const expiredListeners = new Set()
export const onSessionExpired = (fn) => {
  expiredListeners.add(fn)
  return () => expiredListeners.delete(fn)
}
const emitExpired = () => expiredListeners.forEach((fn) => fn())

// بين التبويبات: نشارك التوكن الجديد ونتزامن على تسجيل الخروج
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('2h-auth') : null
channel?.addEventListener('message', (e) => {
  if (e.data?.type === 'token') accessToken = e.data.token
  if (e.data?.type === 'logout') {
    accessToken = null
    emitExpired()
  }
})
export const broadcastLogout = () => channel?.postMessage({ type: 'logout' })

const chains = new Map()
export async function withLock(name, fn) {
  if (navigator.locks?.request) return navigator.locks.request(name, fn)
  const next = (chains.get(name) || Promise.resolve()).catch(() => {}).then(fn)
  chains.set(name, next)
  return next
}

// مسارات المصادقة تمرّ على /auth مباشرة (مو /api) عشان الكوكي (path=/auth) تنرسل لها
const baseFor = (path) => (path.startsWith('/auth/') ? '' : API_BASE)

async function rawFetch(path, { method = 'GET', body, query, auth = true, timeout = 60000, noAbort = false } = {}) {
  const url = new URL(baseFor(path) + path, location.origin)
  if (query) for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v)
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`

  const ctrl = new AbortController()
  const timer = noAbort ? null : setTimeout(() => ctrl.abort(), timeout)
  const done = trackRequest()
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    })
    const text = await res.text()
    let data = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = null
      }
    }
    if (!res.ok) throw new ApiError(res.status, data?.detail ?? data?.error ?? res.statusText, { data, retryAfter: Number(res.headers.get('retry-after')) || 0 })
    return data
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError(0, 'network', { cause: e })
  } finally {
    if (timer) clearTimeout(timer)
    done()
  }
}

/* ============ تجديد الجلسة ============
   مهم: الباك إند يلغي الـ refresh token القديم أول ما يستخدمه (rotation)، ولو استُخدم مرتين يعتبرها سرقة
   ويطلّعك من كل الأجهزة. عشان كذا: طلب تجديد واحد فقط في نفس الوقت (قفل)، وما نلغيه بمهلة زمنية. */
let refreshing = null
export function refreshSession(staleToken = null) {
  if (!refreshing) {
    refreshing = withLock('2h-refresh', async () => {
      // staleToken = التوكن اللي فشل طلبنا بسببه. لو تغيّر من وقتها، يعني طلب ثاني أو تبويب ثاني جدّد: نستخدم الجديد
      if (accessToken && accessToken !== staleToken) return accessToken
      const data = await rawFetch('/auth/refresh', { method: 'POST', auth: false, noAbort: true })
      accessToken = data.access_token
      channel?.postMessage({ type: 'token', token: accessToken })
      return accessToken
    }).finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

async function ensureToken(staleToken = null) {
  try {
    return await refreshSession(staleToken)
  } catch (e) {
    if (e.status === 401) {
      accessToken = null
      emitExpired()
    }
    throw e
  }
}

export async function api(path, opts = {}) {
  const auth = opts.auth !== false
  if (auth && !accessToken) await ensureToken() // أول طلب بعد فتح التطبيق: ننتظر التجديد
  const used = accessToken
  try {
    return await rawFetch(path, opts)
  } catch (e) {
    if (e.status === 401 && auth) {
      await ensureToken(used)
      return rawFetch(path, opts) // محاولة ثانية واحدة فقط
    }
    throw e
  }
}

// يجيب كل الصفحات (الباك إند يعطي 10 فقط في الطلب). نستخدمه للقوائم الصغيرة (عائلة!)
export async function loadAll(path, { query = {}, first = 10, cap = 30 } = {}) {
  const out = []
  let after
  for (let i = 0; i < cap; i++) {
    const page = await api(path, { query: { ...query, first, after } })
    out.push(...page.edges.map((e) => e.node))
    if (!page.pageInfo.hasNextPage) break
    after = page.pageInfo.endCursor
  }
  return out
}
