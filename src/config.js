// كل الإعدادات في مكان واحد
export const API_BASE = import.meta.env.VITE_API_BASE || '/api'
export const CURRENCY = 'ر.س' // غيّرها لو عملتكم غير الريال السعودي
export const APP_VERSION = __APP_VERSION__
export const PAGE_SIZE = 10

export const RECAPTCHA = {
  siteKey: import.meta.env.VITE_RECAPTCHA_SITE_KEY || '',
  version: import.meta.env.VITE_RECAPTCHA_VERSION === 'v3' ? 'v3' : 'v2',
}

export const FIREBASE = __FIREBASE_CONFIG__
export const VAPID_KEY = import.meta.env.VITE_VAPID_KEY || ''
export const FIREBASE_READY = Boolean(FIREBASE.apiKey && FIREBASE.projectId && FIREBASE.messagingSenderId && FIREBASE.appId && VAPID_KEY)
