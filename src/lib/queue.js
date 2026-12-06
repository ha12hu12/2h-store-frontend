import { set, del, entries, createStore as idbStore } from 'idb-keyval'
import { api, loadAll, withLock } from './api'
import { createStore, useStore } from './store'
import { isOnline } from './connection'
import { friendly } from './errors'
import { seal, unseal, vaultAvailable } from './vault'
import { uuid } from './format'

/* ============ طابور العمليات (بدون نت) ============
   كل عملية تنكتب في IndexedDB أولاً، وبعدها تتنفذ بالترتيب لما يتوفر النت.
   - العمليات تتنفذ بنفس ترتيب كتابتها (واحدة واحدة)
   - المنتج الجديد له idempotency_key: لو الرد ضاع وأعدنا الإرسال، السيرفر ما يكرره
   - الشراء ما له حماية في السيرفر، فنحميه بأنفسنا: نعدّ مشترياتك قبل الإرسال، ولو الرد ضاع نتأكد قبل ما نعيد */
const db = idbStore('2h-store-queue', 'kv')
const bus = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('2h-queue') : null

export const queueStore = createStore({ ready: false, userId: null, items: [], flushing: false })
export const useQueue = () => useStore(queueStore)

const hooks = { onDone() {}, onFailed() {}, onExpired() {} }
export const setQueueHooks = (h) => Object.assign(hooks, h)
export const setQueueUser = (userId) => queueStore.set((s) => (s.userId === userId ? s : { ...s, userId }))

const results = new Map() // نتيجة العمليات الناجحة (مثلاً رقم المنتج الجديد)
const immediate = new Set() // عمليات نفّذناها فوراً والواجهة هي اللي تعرض نتيجتها
const byTime = (a, b) => a.createdAt - b.createdAt
export const findItem = (id) => queueStore.get().items.find((i) => i.id === id)

async function safe(fn) {
  try {
    return await fn()
  } catch (e) {
    console.warn('[2h] storage error', e) // IndexedDB غير متاح: نكمل في الذاكرة فقط
    return undefined
  }
}
async function put(item) {
  queueStore.set((s) => ({ ...s, items: [...s.items.filter((i) => i.id !== item.id), item].sort(byTime) }))
  await safe(() => set(item.id, item, db))
  bus?.postMessage(1)
}
async function drop(id) {
  queueStore.set((s) => ({ ...s, items: s.items.filter((i) => i.id !== id) }))
  await safe(() => del(id, db))
  bus?.postMessage(1)
}

async function reload() {
  const all = await safe(async () => (await entries(db)).map(([, v]) => v).sort(byTime))
  if (all) queueStore.set((s) => ({ ...s, items: all }))
}
bus?.addEventListener('message', () => {
  if (!queueStore.get().flushing) reload()
})

export async function initQueue() {
  const all = (await safe(async () => (await entries(db)).map(([, v]) => v).sort(byTime))) || []
  for (const it of all) {
    // كان قيد الإرسال لما انقفل التطبيق: ما نعرف إذا وصل للسيرفر أو لا
    if (it.state === 'sending') {
      it.state = 'pending'
      it.maybeSent = true
      await safe(() => set(it.id, it, db))
    }
  }
  queueStore.set((s) => ({ ...s, ready: true, items: all }))
}

/* ============ إضافة عملية ============ */
export async function enqueue(type, payload, meta = {}) {
  const { userId } = queueStore.get()
  const mine = queueStore.get().items.filter((i) => i.userId === userId && i.state !== 'failed')

  if (type === 'user.password' && !vaultAvailable()) throw new Error('vault-unavailable')

  if (type === 'product.create') {
    const dup = mine.find((i) => i.type === type && i.payload.idempotency_key === payload.idempotency_key)
    if (dup) return dup
  }
  if (type === 'product.delete') {
    const dup = mine.find((i) => i.type === type && i.payload.productId === payload.productId)
    if (dup) return dup
    for (const i of mine) if (i.type === 'product.update' && i.payload.productId === payload.productId && i.state === 'pending') await drop(i.id)
  }
  if (type === 'product.update') {
    const prev = mine.find((i) => i.type === type && i.payload.productId === payload.productId && i.state === 'pending')
    if (prev) {
      const merged = { ...prev, payload: { ...prev.payload, changes: { ...prev.payload.changes, ...payload.changes } } }
      await put(merged)
      return merged
    }
  }
  if (type === 'cart.cancel') {
    const dup = mine.find((i) => i.type === type && i.payload.cartId === payload.cartId)
    if (dup) return dup
  }
  // رصيد/اسم/كلمة مرور: آخر تعديل هو اللي يُعتمد
  if (type === 'user.money' || type === 'user.username' || type === 'user.password') {
    for (const i of mine) if (i.type === type && i.state === 'pending') await drop(i.id)
  }

  const item = { id: uuid(), type, userId, createdAt: Date.now(), state: 'pending', attempts: 0, serverErrors: 0, payload, meta, error: null }
  if (type === 'user.password') {
    item.sealed = await seal(payload) // مشفّرة: ما نخزن الباسوورد نص صريح
    item.payload = {}
  }
  await put(item)
  return item
}

/* ============ التنفيذ ============ */
const ignore404 = async (fn) => {
  try {
    return await fn()
  } catch (e) {
    if (e.status === 404) return { alreadyGone: true } // انحذف قبل كذا: النتيجة اللي نبيها متحققة
    throw e
  }
}

const countMyCartsFor = async (pid) => (await loadAll('/carts/me')).filter((c) => c.product?.id === pid).length

async function executeBuy(item) {
  const pid = item.payload.productId
  const wasMaybeSent = item.maybeSent
  if (item.payload.baseline == null) {
    item.payload = { ...item.payload, baseline: await countMyCartsFor(pid) }
  } else if (wasMaybeSent && (await countMyCartsFor(pid)) > item.payload.baseline) {
    return { verified: true } // الطلب السابق وصل فعلاً (الرد بس ضاع): لا نشتري مرة ثانية
  }
  item.maybeSent = true
  await put({ ...item })
  return api(`/carts/${pid}`, { method: 'POST' })
}

async function executePassword(item) {
  const body = await unseal(item.sealed)
  const wasMaybeSent = item.maybeSent
  item.maybeSent = true
  await put({ ...item })
  try {
    return await api('/users/password', { method: 'PUT', body })
  } catch (e) {
    if (e.status === 403 && wasMaybeSent) {
      // يمكن المحاولة السابقة نجحت: نجرب بكلمة المرور الجديدة كأنها الحالية
      return api('/users/password', { method: 'PUT', body: { current_password: body.new_password, new_password: body.new_password } })
    }
    throw e
  }
}

function execute(item) {
  const p = item.payload
  switch (item.type) {
    case 'product.create':
      return api('/products', { method: 'POST', body: p })
    case 'product.delete':
      return ignore404(() => api(`/products/${p.productId}`, { method: 'DELETE' }))
    case 'product.update':
      return api(`/products/${p.productId}`, { method: 'PATCH', body: p.changes })
    case 'cart.buy':
      return executeBuy(item)
    case 'cart.cancel':
      return ignore404(() => api(`/carts/${p.cartId}`, { method: 'DELETE' }))
    case 'user.money':
      return api('/users/money', { method: 'PATCH', body: { money: p.money } })
    case 'user.username':
      return api('/users/username', { method: 'PATCH', body: { username: p.username } })
    case 'user.password':
      return executePassword(item)
    default:
      throw new Error(`unknown action ${item.type}`)
  }
}

export function failMessage(item, e) {
  const d = typeof e?.detail === 'string' ? e.detail : ''
  switch (item.type) {
    case 'cart.buy':
      if (/product is out/i.test(d)) return 'خلصت كمية المنتج قبل ما يرجع الإنترنت، فانلغت العملية ولم يتم الشراء.'
      if (/enough cash/i.test(d)) return 'رصيدك ما كفى وقت التنفيذ، فانلغت العملية ولم يتم الشراء.'
      if (e?.status === 404) return 'المنتج انحذف قبل ما يرجع الإنترنت، فانلغت العملية.'
      break
    case 'product.create':
      if (e?.status === 409) return 'ما انضاف المنتج لأن محاولة سابقة انتهت (المنتج انحذف). أضفه من جديد.'
      break
    case 'product.update':
      if (e?.status === 404) return 'المنتج انحذف قبل ما يرجع الإنترنت، فما تم التعديل.'
      break
    case 'user.username':
      return 'ما قدرنا نغيّر الاسم (يمكن محجوز). جرّب اسم ثاني.'
    case 'user.password':
      if (e?.status === 403) return 'كلمة المرور الحالية غلط، فما تغيّرت.'
      break
    default:
  }
  return friendly(e)
}

const MAX_SERVER_ERRORS = { 'user.username': 2 }

async function runOne(item) {
  const cur = { ...item, state: 'sending', attempts: item.attempts + 1, error: null }
  await put(cur)
  try {
    const result = await execute(cur)
    results.set(cur.id, result)
    await drop(cur.id)
    hooks.onDone(cur, result, { silent: immediate.has(cur.id) })
    return 'continue'
  } catch (e) {
    const status = typeof e?.status === 'number' ? e.status : -1
    if (status === 0) {
      await put({ ...cur, state: 'pending' }) // ما فيه نت فعلياً: نوقف ونعيد لاحقاً
      return 'stop'
    }
    if (status === 401) {
      await put({ ...cur, state: 'pending' })
      hooks.onExpired()
      return 'stop'
    }
    if (status === 429) {
      await put({ ...cur, state: 'pending', retryAt: Date.now() + Math.max(15, e.retryAfter || 30) * 1000 })
      return 'stop'
    }
    if (status >= 500) {
      const n = (cur.serverErrors || 0) + 1
      if (n < (MAX_SERVER_ERRORS[cur.type] ?? 5)) {
        await put({ ...cur, state: 'pending', serverErrors: n, retryAt: Date.now() + Math.min(60, 5 * n) * 1000 })
        return 'stop'
      }
    }
    const error = { status, message: failMessage(cur, e) }
    await put({ ...cur, state: 'failed', error, maybeSent: false })
    hooks.onFailed(cur, error, { silent: immediate.has(cur.id) })
    return 'continue'
  }
}

export async function flush() {
  if (!isOnline() || !queueStore.get().ready) return
  await withLock('2h-queue', async () => {
    await reload() // نقرأ آخر نسخة (ممكن تبويب ثاني نفّذ أشياء)
    queueStore.set((s) => ({ ...s, flushing: true }))
    try {
      for (let guard = 0; guard < 200 && isOnline(); guard++) {
        const { items, userId } = queueStore.get()
        if (userId == null) break
        const next = items.find((i) => i.userId === userId && i.state === 'pending')
        if (!next || (next.retryAt && next.retryAt > Date.now())) break
        if ((await runOne(next)) === 'stop') break
      }
    } finally {
      queueStore.set((s) => ({ ...s, flushing: false }))
    }
  })
}

/* يُستخدم من الواجهة: يسجّل العملية، ولو النت شغال ينفّذها فوراً */
export async function submit(type, payload, meta = {}) {
  const item = await enqueue(type, payload, meta)
  immediate.add(item.id)
  try {
    await flush()
  } finally {
    immediate.delete(item.id)
  }
  const cur = findItem(item.id)
  if (!cur) {
    const result = results.get(item.id)
    results.delete(item.id)
    return { status: 'done', item, result }
  }
  if (cur.state === 'failed') {
    await drop(cur.id)
    return { status: 'failed', item: cur, error: cur.error }
  }
  return { status: 'queued', item: cur }
}

export const cancelItem = (id) => drop(id)
export async function retryItem(id) {
  const it = findItem(id)
  if (!it) return
  await put({ ...it, state: 'pending', error: null, retryAt: 0, serverErrors: 0 })
  flush()
}
export async function purgeUserItems(userId) {
  for (const i of queueStore.get().items.filter((x) => x.userId === userId)) await drop(i.id)
}
