import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from './Icon'
import mark from '../assets/brand/mark.png'
import { CURRENCY } from '../config'
import { avatarVariant, cx, initial, num } from '../lib/format'
import { friendly } from '../lib/errors'

export function Avatar({ name, size = 28 }) {
  return (
    <span className="avatar" data-v={avatarVariant(name)} style={{ '--s': `${size}px` }} aria-hidden="true">
      {initial(name)}
    </span>
  )
}

// السعر على "ضربة فرشاة" بنفس لون وخط دائرة الشعار
export function PriceTag({ value, large }) {
  return (
    <span className={cx('brush', large && 'brush-lg')}>
      <bdi className="num">{num(value)}</bdi>
      <small>{CURRENCY}</small>
    </span>
  )
}

export function ProductImage({ src, alt = '' }) {
  const [bad, setBad] = useState(false)
  if (!src || bad) {
    return (
      <div className="ph" style={{ '--m': `url(${mark})` }}>
        <i />
      </div>
    )
  }
  return <img src={src} alt={alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} />
}

export const Spinner = () => <span className="spinner" role="status" aria-label="جاري التحميل" />

export function SkeletonGrid({ n = 6 }) {
  return (
    <div className="grid-products" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" style={{ aspectRatio: '4 / 5' }} />
      ))}
    </div>
  )
}

export function SkeletonList({ n = 4 }) {
  return (
    <div className="list" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="skeleton" style={{ height: 96, borderRadius: 20 }} />
      ))}
    </div>
  )
}

export function EmptyState({ title, body, action }) {
  return (
    <div className="empty">
      <span className="empty-mark" style={{ '--m': `url(${mark})` }} />
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="errorbox" role="alert">
      <b>{friendly(error)}</b>
      {onRetry && (
        <button className="btn btn-outline btn-sm" onClick={onRetry}>
          <Icon name="refresh" size={18} /> حاول مرة ثانية
        </button>
      )}
    </div>
  )
}

// ملاحظة عنبرية: تُستخدم لأي شيء "بدون نت" ولسا ما تم
export function PendingNote({ children, icon = 'wifiOff' }) {
  return (
    <div className="pending-note">
      <Icon name={icon} size={18} />
      <span>{children}</span>
    </div>
  )
}

export function PageHead({ title, back, children }) {
  const nav = useNavigate()
  return (
    <div className="page-head">
      {back && (
        <button className="icon-btn back-btn" aria-label="رجوع" onClick={() => (window.history.length > 1 ? nav(-1) : nav(back === true ? '/' : back))}>
          <Icon name="arrowRight" />
        </button>
      )}
      <h1 className="page-title grow">{title}</h1>
      {children}
    </div>
  )
}
