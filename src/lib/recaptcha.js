import { RECAPTCHA } from '../config'

export const captchaEnabled = Boolean(RECAPTCHA.siteKey)
let loading

function load() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = RECAPTCHA.version === 'v3' ? `https://www.google.com/recaptcha/api.js?render=${RECAPTCHA.siteKey}` : 'https://www.google.com/recaptcha/api.js?render=explicit'
    s.async = true
    s.onload = () => window.grecaptcha.ready(resolve)
    s.onerror = () => {
      loading = null
      reject(new Error('captcha-load'))
    }
    document.head.appendChild(s)
  })
  return loading
}

export const captchaV3Token = async (action) => {
  await load()
  return window.grecaptcha.execute(RECAPTCHA.siteKey, { action })
}
export const captchaRenderV2 = async (el, { theme, onToken }) => {
  await load()
  return window.grecaptcha.render(el, { sitekey: RECAPTCHA.siteKey, theme, callback: onToken, 'expired-callback': () => onToken(null), 'error-callback': () => onToken(null) })
}
export const captchaResetV2 = (id) => window.grecaptcha?.reset(id)
