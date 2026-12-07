import { FIREBASE, VAPID_KEY, FIREBASE_READY } from '../config'
import { api } from './api'

const TOKEN_KEY = '2h:pushToken'

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

export function pushInfo() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  return {
    supported,
    configured: FIREBASE_READY,
    permission: supported ? Notification.permission : 'unsupported',
    needsInstall: isIOS() && !isStandalone(), // الآيفون: الإشعارات تشتغل فقط بعد تثبيت التطبيق
    enabled: supported && Notification.permission === 'granted' && Boolean(localStorage.getItem(TOKEN_KEY)),
  }
}

let msgPromise
function messaging() {
  if (!FIREBASE_READY) return Promise.resolve(null) // إعدادات Firebase ناقصة: ما نشغّل شيء
  msgPromise ??= (async () => {
    // نحمّل Firebase بس لما نحتاجه (يخفف حجم أول تحميل)
    const [{ initializeApp, getApps }, m] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
    if (!(await m.isSupported())) return null
    const app = getApps()[0] ?? initializeApp(FIREBASE)
    return { m, inst: m.getMessaging(app) }
  })()
  return msgPromise
}

async function swRegistration() {
  const reg = await navigator.serviceWorker.getRegistration('/')
  if (reg?.active) return reg
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error('sw-timeout')), 8000))])
}

async function registerToken() {
  const mm = await messaging()
  if (!mm) throw new Error('unsupported')
  const token = await mm.m.getToken(mm.inst, { vapidKey: VAPID_KEY, serviceWorkerRegistration: await swRegistration() })
  if (!token) throw new Error('no-token')
  // نرسل التوكن للسيرفر إذا تغيّر، أو مرة في كل جلسة (السيرفر ما يكرره)
  if (localStorage.getItem(TOKEN_KEY) !== token || !sessionStorage.getItem('2h:pushPosted')) {
    await api('/device-token', { method: 'POST', body: { token } })
    localStorage.setItem(TOKEN_KEY, token)
    sessionStorage.setItem('2h:pushPosted', '1')
  }
  return token
}

export async function enablePush() {
  const fail = (step, msg) => Object.assign(new Error(msg), { step })

  if (!FIREBASE_READY) throw fail('config', 'not-configured')

  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw fail('permission', perm)

  const reg = await swRegistration().catch(() => { throw fail('sw', 'sw-timeout') })

  const mm = await messaging()
  if (!mm) throw fail('firebase', 'unsupported')

  let token
  try {
    token = await mm.m.getToken(mm.inst, { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg })
  } catch (e) {
    throw fail('token', e?.code || e?.message || 'token-error')
  }
  if (!token) throw fail('token', 'no-token')

  try {
    await api('/device-token', { method: 'POST', body: { token } })
  } catch (e) {
    throw fail('server', e?.message || 'server-error')
  }
  localStorage.setItem(TOKEN_KEY, token)
  sessionStorage.setItem('2h:pushPosted', '1')
  return token
}

export async function syncPushToken() {
  if (FIREBASE_READY && 'Notification' in window && Notification.permission === 'granted') {
    try {
      await registerToken()
    } catch {
      /* نحاول مرة ثانية في الجلسة الجاية */
    }
  }
}

export async function disablePush() {
  const mm = await messaging()
  try {
    if (mm) await mm.m.deleteToken(mm.inst) // يبطّل التوكن عند Firebase: ما يصله شيء بعدها
  } catch {
    /* تجاهل */
  }
  localStorage.removeItem(TOKEN_KEY)
}

export async function onForegroundMessage(cb) {
  const mm = await messaging()
  return mm ? mm.m.onMessage(mm.inst, cb) : () => {}
}

// النسخة القديمة من التطبيق كانت تسجّل firebase-messaging-sw.js لوحده؛ لو بقي، الإشعار يوصل مرتين
export async function cleanupLegacyPush() {
  if (!('serviceWorker' in navigator) || localStorage.getItem('2h:legacyPushCleaned')) return
  try {
    for (const r of await navigator.serviceWorker.getRegistrations()) {
      const url = (r.active || r.waiting || r.installing)?.scriptURL || ''
      if (url.endsWith('/firebase-messaging-sw.js')) {
        try {
          await (await r.pushManager.getSubscription())?.unsubscribe()
        } catch {
          /* تجاهل */
        }
        await r.unregister()
        localStorage.removeItem(TOKEN_KEY)
      }
    }
    localStorage.setItem('2h:legacyPushCleaned', '1')
  } catch {
    /* تجاهل */
  }
}

export function notificationTarget(d = {}) {
  if (d.product_id) return `/product/${d.product_id}`
  try {
    const u = new URL(d.url, location.origin)
    return u.origin === location.origin ? u.pathname + u.search : '/'
  } catch {
    return '/'
  }
}
