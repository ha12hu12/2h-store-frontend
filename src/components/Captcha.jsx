import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { RECAPTCHA } from '../config'
import { captchaEnabled, captchaRenderV2, captchaResetV2, captchaV3Token } from '../lib/recaptcha'

// v2: مربع "أنا لست روبوت" يظهر في الصفحة | v3: غير مرئي | بدون مفتاح (تطوير): نتخطّاه
const Captcha = forwardRef(function Captcha(_, ref) {
  const box = useRef(null)
  const token = useRef(null)
  const wid = useRef(null)

  useEffect(() => {
    if (!captchaEnabled || RECAPTCHA.version !== 'v2' || !box.current) return undefined
    let dead = false
    const dark = document.documentElement.dataset.theme !== 'light'
    captchaRenderV2(box.current, { theme: dark ? 'dark' : 'light', onToken: (t) => (token.current = t) })
      .then((id) => {
        if (!dead) wid.current = id
      })
      .catch(() => {})
    return () => {
      dead = true
    }
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      async getToken(action) {
        if (!captchaEnabled) return import.meta.env.PROD ? null : 'no-captcha' // في الإنتاج بدون مفتاح: ما نتخطّى التحقق بصمت
        if (RECAPTCHA.version === 'v3') return captchaV3Token(action)
        return token.current
      },
      reset() {
        token.current = null
        if (wid.current != null) captchaResetV2(wid.current)
      },
    }),
    [],
  )

  if (!captchaEnabled) {
    return import.meta.env.PROD ? (
      <div className="form-error" role="alert">
        التحقق من الروبوت غير مضبوط: ضع VITE_RECAPTCHA_SITE_KEY في إعدادات Vercel ثم أعد النشر.
      </div>
    ) : null
  }
  if (RECAPTCHA.version === 'v3') return null
  return <div className="captcha-box" ref={box} />
})

export default Captcha
