import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import Icon from './Icon'
import Brand from './Brand'
import { Spinner } from './ui'
import logo from '../assets/brand/logo-disc.png'
import { useConnection } from '../lib/connection'
import { usePendingItems } from '../lib/data'
import { useQueue } from '../lib/queue'
import { useStore } from '../lib/store'
import { dismissToast, toasts } from '../lib/toast'

const NAV = [
  { to: '/', label: 'الرئيسية', icon: 'home', end: true },
  { to: '/purchases', label: 'مشترياتي', icon: 'bag' },
  { to: '/new', label: 'إضافة', icon: 'plus', add: true },
  { to: '/mine', label: 'منتجاتي', icon: 'box' },
  { to: '/account', label: 'حسابي', icon: 'user' },
]

function TopBar() {
  const n = usePendingItems().length
  return (
    <header className="topbar">
      <div className="topbar-in">
        <Brand />
        <div className="topbar-actions">
          {n > 0 && (
            <Link to="/pending" className="pending-chip" aria-label={`${n} عمليات معلّقة`}>
              <Icon name="clock" size={14} /> {n} معلّقة
            </Link>
          )}
          <Link to="/whats-new" className="icon-btn" aria-label="ما الجديد" style={{ color: 'var(--bar-fg)' }}>
            <Icon name="star" />
          </Link>
        </div>
      </div>
    </header>
  )
}

function Nav() {
  return (
    <nav className="nav" aria-label="التنقل الرئيسي">
      <div className="nav-in">
        {NAV.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.end} className={`nav-link${i.add ? ' nav-add' : ''}`}>
            {i.add ? (
              <span className="nav-add-btn">
                <Icon name={i.icon} size={26} />
                <span className="nav-add-text">أضف منتج</span>
              </span>
            ) : (
              <Icon name={i.icon} />
            )}
            <span className="nav-label">{i.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function StatusBar() {
  const { online, slow } = useConnection()
  const items = usePendingItems()
  const { flushing } = useQueue()
  const pending = items.filter((i) => i.state !== 'failed').length
  const failed = items.filter((i) => i.state === 'failed').length
  return (
    <>
      {!online && (
        <div className="banner banner-pending" role="status">
          <Icon name="wifiOff" />
          <div className="grow">
            أنت بدون نت. كمّل عادي، والعمليات اللي تسويها بتنتظر رجوع الإنترنت
            {pending > 0 && (
              <>
                {' '}
                (عندك {pending} معلّقة، <Link to="/pending">شوفها</Link>)
              </>
            )}
            .
          </div>
        </div>
      )}
      {online && slow > 0 && (
        <div className="banner" role="status">
          <Spinner />
          <div className="grow">السيرفر يصحى من النوم… لحظات.</div>
        </div>
      )}
      {online && pending > 0 && (
        <div className="banner banner-pending" role="status">
          <Icon name={flushing ? 'refresh' : 'clock'} />
          <div className="grow">
            {flushing ? 'جاري تنفيذ عملياتك المعلّقة…' : `عندك ${pending} عملية بانتظار التنفيذ.`} <Link to="/pending">التفاصيل</Link>
          </div>
        </div>
      )}
      {online && failed > 0 && (
        <div className="banner" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }} role="alert">
          <Icon name="info" />
          <div className="grow">
            فشلت {failed} عملية. <Link to="/pending">شوف السبب</Link>
          </div>
        </div>
      )}
    </>
  )
}

export function ToastHost() {
  const list = useStore(toasts)
  const icon = { success: 'check', error: 'info', pending: 'wifiOff', info: 'info' }
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          <Icon name={icon[t.kind]} size={20} />
          <div className="grow">
            {t.title && <b>{t.title}</b>}
            {t.text}
          </div>
          {t.action && (
            <button
              onClick={() => {
                t.action.onClick()
                dismissToast(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

// التحديث ما ينفرض فجأة (ممكن تكون تكتب منتج): نعرض زر "حدّث الآن"
export function UpdatePrompt() {
  const {
    needRefresh: [need],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000)
    },
  })
  if (!need) return null
  return (
    <div className="banner banner-update" role="alert">
      <Icon name="refresh" />
      <div className="grow">يوجد تحديث جديد للتطبيق</div>
      <button className="btn btn-sm" onClick={() => updateServiceWorker(true)}>
        حدّث الآن
      </button>
    </div>
  )
}

export function Splash({ children }) {
  const { slow } = useConnection()
  return (
    <div className="splash">
      <img src={logo} alt="2h-store" width="260" height="248" />
      <Spinner />
      <p>{slow > 0 ? 'السيرفر يصحى من النوم… لحظات.' : 'جاري التحميل…'}</p>
      {children}
    </div>
  )
}

export default function AppShell() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <div className="shell">
      <TopBar />
      <Nav />
      <main className="main">
        <div className="main-in">
          <StatusBar />
          <Outlet />
        </div>
      </main>
    </div>
  )
}
