import { createStore, useStore } from './store'

export const conn = createStore({ online: navigator.onLine, slow: 0 })

window.addEventListener('online', () => conn.set((s) => ({ ...s, online: true })))
window.addEventListener('offline', () => conn.set((s) => ({ ...s, online: false })))

export const useConnection = () => useStore(conn)
export const isOnline = () => navigator.onLine

// لو الطلب تأخر أكثر من 6 ثواني نعرض "السيرفر يصحى" (Render المجاني ينام لو ما أحد يستخدمه)
export function trackRequest(delay = 6000) {
  let shown = false
  const t = setTimeout(() => {
    shown = true
    conn.set((s) => ({ ...s, slow: s.slow + 1 }))
  }, delay)
  return () => {
    clearTimeout(t)
    if (shown) conn.set((s) => ({ ...s, slow: Math.max(0, s.slow - 1) }))
  }
}
