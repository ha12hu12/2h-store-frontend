import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, setToken, refreshSession, onSessionExpired, broadcastLogout } from './api'
import { setQueueUser, purgeUserItems } from './queue'
import { persister } from './query'
import { toast } from './toast'

const USER_KEY = '2h:user'
const LAST_KEY = '2h:lastUser'
const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY))
  } catch {
    return null
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ANON = { status: 'anon', user: null, verified: false, error: null }

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

/* الحالة:
   booting  = أول مرة، ننتظر نعرف إذا فيه جلسة
   authed   = مسجّل دخول (verified=true يعني السيرفر أكّد الجلسة؛ false يعني نشتغل من نسخة محفوظة وبدون نت)
   anon     = مو مسجّل
   error    = مشكلة في السيرفر وقت الفتح */
export function AuthProvider({ children }) {
  const qc = useQueryClient()
  const [state, setState] = useState(() => {
    const user = readUser()
    return { status: user ? 'authed' : 'booting', user, verified: false, error: null }
  })
  const ref = useRef(state)
  ref.current = state

  const wipeLocal = useCallback(async () => {
    setToken(null)
    localStorage.removeItem(USER_KEY)
    qc.clear()
    await persister.removeClient()
    setQueueUser(null)
  }, [qc])

  const applyUser = useCallback(
    (me) => {
      const last = localStorage.getItem(LAST_KEY)
      if (last && last !== String(me.id)) qc.clear() // مستخدم ثاني على نفس الجهاز: ما نعرض بيانات الأول
      localStorage.setItem(LAST_KEY, String(me.id))
      localStorage.setItem(USER_KEY, JSON.stringify({ id: me.id, username: me.username }))
      qc.setQueryData(['me'], me)
      setQueueUser(me.id)
      setState({ status: 'authed', user: { id: me.id, username: me.username }, verified: true, error: null })
    },
    [qc],
  )

  const boot = useCallback(async () => {
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await refreshSession()
          break
        } catch (e) {
          // 502/503/504 = السيرفر لسا يصحى (Render المجاني): ننتظر ونحاول
          if ([502, 503, 504].includes(e.status) && attempt < 4) {
            await sleep(3000)
            continue
          }
          throw e
        }
      }
      applyUser(await api('/users/me'))
    } catch (e) {
      if (e.isNetwork) {
        // بدون نت: لو عندنا نسخة محفوظة نكمل منها (وضع بدون اتصال)
        setState((s) => (s.user ? { ...s, status: 'authed', verified: false } : { ...ANON, error: 'offline' }))
      } else if (e.status === 401) {
        await wipeLocal()
        setState(ANON)
      } else {
        setState((s) => ({ ...s, status: 'error', error: e }))
      }
    }
  }, [applyUser, wipeLocal])

  useEffect(() => {
    if (ref.current.user) setQueueUser(ref.current.user.id)
    boot()
  }, [boot])

  useEffect(
    () =>
      onSessionExpired(async () => {
        toast.error('انتهت جلستك، سجّل دخول من جديد.')
        await wipeLocal()
        setState(ANON)
      }),
    [wipeLocal],
  )

  // رجع النت وإحنا شغالين من نسخة محفوظة: نتأكد من الجلسة
  useEffect(() => {
    const on = () => {
      const s = ref.current
      if (s.status === 'authed' && !s.verified) boot()
    }
    window.addEventListener('online', on)
    return () => window.removeEventListener('online', on)
  }, [boot])

  const login = useCallback(
    async ({ username, password, captcha }) => {
      const res = await api('/auth/login', { method: 'POST', auth: false, query: { token: captcha }, body: { username, password } })
      setToken(res.access_token)
      applyUser(await api('/users/me'))
    },
    [applyUser],
  )

  const register = useCallback(({ username, password, captcha }) => api('/users', { method: 'POST', auth: false, query: { token: captcha }, body: { username, password } }), [])

  // تسجيل الخروج لازم يكون بنت: السيرفر هو اللي يلغي الجلسة، والكوكي ما تنمسح من الجافاسكربت
  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST', auth: false })
    broadcastLogout()
    await wipeLocal()
    setState(ANON)
  }, [wipeLocal])

  const deleteAccount = useCallback(async () => {
    const uid = ref.current.user?.id
    await api('/users', { method: 'DELETE' })
    try {
      await api('/auth/logout', { method: 'POST', auth: false })
    } catch {
      /* الحساب انحذف أصلاً */
    }
    broadcastLogout()
    await purgeUserItems(uid)
    await wipeLocal()
    setState(ANON)
  }, [wipeLocal])

  const forgetLocal = useCallback(async () => {
    await wipeLocal()
    setState(ANON)
  }, [wipeLocal])

  const renameLocal = useCallback(
    (username) => {
      const u = readUser()
      if (u) localStorage.setItem(USER_KEY, JSON.stringify({ ...u, username }))
      setState((s) => (s.user ? { ...s, user: { ...s.user, username } } : s))
      qc.setQueryData(['me'], (me) => (me ? { ...me, username } : me))
    },
    [qc],
  )

  const value = useMemo(() => ({ ...state, login, register, logout, deleteAccount, forgetLocal, renameLocal, retryBoot: boot }), [state, login, register, logout, deleteAccount, forgetLocal, renameLocal, boot])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
