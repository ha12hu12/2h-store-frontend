import { createStore } from './store'

export const toasts = createStore([])
let counter = 0

export const dismissToast = (id) => toasts.set((list) => list.filter((t) => t.id !== id))

function push(kind, text, opts = {}) {
  const id = ++counter
  toasts.set((list) => [...list.slice(-2), { id, kind, text, ...opts }])
  setTimeout(() => dismissToast(id), opts.ms ?? 4800)
}

// toast.success('تم') — تقدر تستدعيها من أي ملف
export const toast = {
  info: (t, o) => push('info', t, o),
  success: (t, o) => push('success', t, o),
  error: (t, o) => push('error', t, { ms: 6500, ...o }),
  pending: (t, o) => push('pending', t, { ms: 6500, ...o }),
}
