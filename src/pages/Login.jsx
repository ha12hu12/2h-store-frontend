import { useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import Icon from '../components/Icon'
import Captcha from '../components/Captcha'
import { Splash } from '../components/AppShell'
import logo from '../assets/brand/logo-disc.png'
import { useAuth } from '../lib/auth'
import { useConnection } from '../lib/connection'
import { friendly } from '../lib/errors'

export default function Login() {
  const { status, login } = useAuth()
  const loc = useLocation()
  const { online, slow } = useConnection()
  const captcha = useRef(null)
  const [username, setUsername] = useState(loc.state?.username || '')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (status === 'booting') return <Splash />
  if (status === 'authed') return <Navigate to={loc.state?.from || '/'} replace />

  async function submit(e) {
    e.preventDefault()
    setError('')
    if (!online) return setError('تسجيل الدخول يحتاج إنترنت.')
    if (!username.trim() || !password) return setError('اكتب اسم المستخدم وكلمة المرور.')
    setBusy(true)
    try {
      const token = await captcha.current.getToken('login')
      if (!token) {
        setError('أكّد إنك مو روبوت أولاً.')
        return
      }
      await login({ username: username.trim(), password, captcha: token })
    } catch (err) {
      setError(err?.message === 'captcha-load' ? 'ما قدرنا نحمّل التحقق من الروبوت. تأكد من الإنترنت.' : friendly(err))
      captcha.current?.reset()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit} noValidate>
        <img className="auth-logo" src={logo} alt="2h-store" width="190" height="181" />
        <h1>تسجيل الدخول</h1>
        <div className="field">
          <label htmlFor="u">اسم المستخدم</label>
          <input id="u" className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck="false" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="p">كلمة المرور</label>
          <div className="input-wrap">
            <input id="p" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="icon-btn" aria-label={show ? 'أخفِ كلمة المرور' : 'أظهر كلمة المرور'} onClick={() => setShow((s) => !s)}>
              <Icon name={show ? 'eyeOff' : 'eye'} />
            </button>
          </div>
        </div>
        <Captcha ref={captcha} />
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        {busy && slow > 0 && <div className="hint center">السيرفر يصحى من النوم… لحظات.</div>}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? <span className="spinner" /> : 'ادخل'}
        </button>
        <p className="auth-foot">
          ما عندك حساب؟ <Link to="/register">أنشئ حساب</Link>
        </p>
      </form>
    </div>
  )
}
