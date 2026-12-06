import { CURRENCY } from '../config'

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })
export const num = (n) => nf.format(Number(n) || 0)
export const money = (n) => `${num(n)} ${CURRENCY}`
export const initial = (name = '') => Array.from(name.trim())[0]?.toUpperCase() || '؟'
export const avatarVariant = (name = '') => {
  let h = 0
  for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0
  return h % 4
}
export const cx = (...a) => a.filter(Boolean).join(' ')

export function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
