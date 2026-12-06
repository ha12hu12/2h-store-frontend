/* Service worker واحد يسوي ثلاث أشياء:
   1) يخزّن التطبيق (HTML/JS/CSS/خطوط/أيقونات) عشان يفتح بدون نت
   2) يستقبل إشعارات Firebase حتى لو التطبيق مقفول
   3) يفتح المنتج الصحيح لما تضغط على الإشعار
   لازم يكون واحد فقط على نطاق "/" (لو سجّلنا service worker ثاني للإشعارات يتعارضون) */
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { initializeApp } from 'firebase/app'
import { getMessaging, onBackgroundMessage } from 'firebase/messaging/sw'

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

// أي تنقّل داخل التطبيق يرجع index.html (تطبيق من صفحة واحدة)، ما عدا طلبات الـ API
registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//, /^\/auth\//] }))

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
})
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

function targetUrl(data = {}) {
  if (data.product_id) return `/product/${data.product_id}`
  try {
    const u = new URL(data.url, self.location.origin)
    return u.origin === self.location.origin ? u.pathname + u.search : '/'
  } catch {
    return '/'
  }
}

// نسجّل listener الضغط قبل Firebase عشان نتحكم فيه نحن (ونمنع فتح نافذتين)
self.addEventListener('notificationclick', (event) => {
  const n = event.notification
  const fcm = n.data?.FCM_MSG || {}
  const data = fcm.data || n.data || {}
  const url = fcm.fcmOptions?.link ? targetUrl({ url: fcm.fcmOptions.link }) : targetUrl(data)
  n.close()
  event.stopImmediatePropagation()
  event.waitUntil(
    (async () => {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const win = wins.find((w) => new URL(w.url).origin === self.location.origin)
      if (win) {
        await win.focus().catch(() => {})
        win.postMessage({ type: 'NAVIGATE', url })
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})

const cfg = typeof __FIREBASE_CONFIG__ !== 'undefined' ? __FIREBASE_CONFIG__ : null
if (cfg && cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId) {
  try {
    const messaging = getMessaging(initializeApp(cfg))
    onBackgroundMessage(messaging, (payload) => {
      // رسائل فيها notification تعرضها مكتبة Firebase بنفسها: نتجنب التكرار
      if (payload.notification) return undefined
      const d = payload.data || {}
      return self.registration.showNotification(d.title || '2h-store', {
        body: d.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        lang: 'ar',
        dir: 'rtl',
        tag: d.tag || (d.product_id ? `product-${d.product_id}` : undefined), // نفس الإشعار ما يظهر مرتين
        data: d,
      })
    })
  } catch (e) {
    console.warn('[sw] firebase init failed', e)
  }
}
