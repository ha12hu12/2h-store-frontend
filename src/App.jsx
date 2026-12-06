import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import AppShell, { Splash, ToastHost, UpdatePrompt } from './components/AppShell'
import logo from './assets/brand/logo-disc.png'
import { ActionProvider } from './lib/actions'
import { AuthProvider, useAuth } from './lib/auth'
import { friendly } from './lib/errors'
import { doneText, TYPE_LABEL } from './lib/offlineCopy'
import { cleanupLegacyPush, notificationTarget, onForegroundMessage, syncPushToken } from './lib/push'
import { flush, setQueueHooks } from './lib/queue'
import { toast } from './lib/toast'
import { prefetchOfflineData } from './lib/data'
import Account from './pages/Account'
import EditProduct from './pages/EditProduct'
import Home from './pages/Home'
import Login from './pages/Login'
import Mine from './pages/Mine'
import NewPledge from './pages/NewPledge'
import NewProduct from './pages/NewProduct'
import NotFound from './pages/NotFound'
import Pending from './pages/Pending'
import Product from './pages/Product'
import Purchases from './pages/Purchases'
import Register from './pages/Register'
import WhatsNew from './pages/WhatsNew'

// أي عملية خلصت: نحدّث الشاشات المتأثرة
const INVALIDATE = {
  'product.create': [['products'], ['mine']],
  'product.delete': [['products'], ['mine'], ['product']],
  'product.update': [['products'], ['mine'], ['product']],
  'cart.buy': [['carts'], ['products'], ['product'], ['me']],
  'cart.cancel': [['carts'], ['products'], ['product'], ['me']],
  'user.money': [['me']],
  'user.username': [['me']],
  'user.password': [],
}

// ينفّذ العمليات المعلّقة لما يرجع النت أو يرجع المستخدم للتطبيق
function QueueBridge() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const { status, verified, renameLocal } = useAuth()

  useEffect(() => {
    setQueueHooks({
      onDone(item, _result, { silent }) {
        for (const key of INVALIDATE[item.type] || []) qc.invalidateQueries({ queryKey: key })
        if (item.type === 'user.username') renameLocal(item.payload.username)
        if (!silent) toast.success(doneText(item))
      },
      onFailed(item, error, { silent }) {
        if (!silent) toast.error(`${TYPE_LABEL[item.type]}: ${error.message}`, { action: { label: 'التفاصيل', onClick: () => nav('/pending') } })
      },
    })
  }, [qc, nav, renameLocal])

  useEffect(() => {
    if (status !== 'authed') return undefined
    const go = () => flush()
    const onVisible = () => document.visibilityState === 'visible' && go()
    go()
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(go, 20000)
    return () => {
      window.removeEventListener('online', go)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(timer)
    }
  }, [status, verified])

  return null
}

// بعد ما تتأكد الجلسة نحمّل مسبقاً مشترياتي ومنتجاتي والديون عشان تفتح بدون نت
function PrefetchBridge() {
  const qc = useQueryClient()
  const { status, verified } = useAuth()
  useEffect(() => {
    if (status !== 'authed' || !verified) return undefined
    const t = setTimeout(() => prefetchOfflineData(qc), 1500)
    return () => clearTimeout(t)
  }, [status, verified, qc])
  return null
}

// إشعارات: ننظّف القديم، نسجّل توكن الجهاز، ونعرض الإشعار داخل التطبيق لو كان مفتوح
function PushBridge() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const { status, verified } = useAuth()

  useEffect(() => {
    cleanupLegacyPush()
  }, [])

  useEffect(() => {
    if (status !== 'authed' || !verified) return undefined
    syncPushToken()
    let off = () => {}
    let dead = false
    onForegroundMessage((payload) => {
      const d = { ...(payload.notification || {}), ...(payload.data || {}) }
      qc.invalidateQueries({ queryKey: ['products'] })
      toast.info(d.body || d.title || 'منتج جديد', { title: d.title, ms: 8000, action: { label: 'افتح', onClick: () => nav(notificationTarget(d)) } })
    })
      .then((fn) => {
        if (dead) fn()
        else off = fn
      })
      .catch(() => {})
    return () => {
      dead = true
      off()
    }
  }, [status, verified, qc, nav])

  return null
}

// لما تضغط على إشعار والتطبيق مفتوح، الـ service worker يطلب منا نفتح المنتج
function SwNavigator() {
  const nav = useNavigate()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return undefined
    const onMsg = (e) => {
      if (e.data?.type === 'NAVIGATE' && e.data.url) nav(e.data.url)
    }
    navigator.serviceWorker.addEventListener('message', onMsg)
    return () => navigator.serviceWorker.removeEventListener('message', onMsg)
  }, [nav])
  return null
}

function BootError() {
  const { error, retryBoot, forgetLocal } = useAuth()
  return (
    <div className="splash">
      <img src={logo} alt="2h-store" width="200" height="190" />
      <h1 style={{ color: '#fff', fontSize: '1.4rem' }}>السيرفر مو جاهز</h1>
      <p>{friendly(error)}</p>
      <div className="stack" style={{ width: 'min(320px, 100%)' }}>
        <button className="btn btn-block" onClick={retryBoot}>
          حاول مرة ثانية
        </button>
        <button className="btn btn-block btn-ghost" style={{ color: '#fff' }} onClick={forgetLocal}>
          سجّل دخول من جديد
        </button>
      </div>
    </div>
  )
}

function RequireAuth() {
  const { status } = useAuth()
  const loc = useLocation()
  if (status === 'booting') return <Splash />
  if (status === 'error') return <BootError />
  if (status === 'anon') return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  return <AppShell />
}

export default function App() {
  return (
    <AuthProvider>
      <ActionProvider>
        <QueueBridge />
        <PrefetchBridge />
        <PushBridge />
        <SwNavigator />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route element={<RequireAuth />}>
            <Route index element={<Home />} />
            <Route path="product/:id" element={<Product />} />
            <Route path="product/:id/edit" element={<EditProduct />} />
            <Route path="new" element={<NewProduct />} />
            <Route path="new/pledge" element={<NewPledge />} />
            <Route path="mine" element={<Mine />} />
            <Route path="purchases" element={<Purchases />} />
            <Route path="account" element={<Account />} />
            <Route path="pending" element={<Pending />} />
            <Route path="whats-new" element={<WhatsNew />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        <ToastHost />
        <UpdatePrompt />
      </ActionProvider>
    </AuthProvider>
  )
}
