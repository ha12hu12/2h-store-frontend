import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import Captcha from '../components/Captcha'
import { Splash } from '../components/AppShell'
import logo from '../assets/brand/logo-disc.png'
import { useAuth } from '../lib/auth'
import { useConnection } from '../lib/connection'
import { friendly } from '../lib/errors'
import { toast } from '../lib/toast'

const NAME_RE = /^[\p{L}\p{N}_.-]{3,30}$/u

export default function Register() {
  const { status, register } = useAuth()
  const nav = useNavigate()
  const { online } = useConnection()
  const captcha = useRef(null)
  const [f, setF] = useState({ username: '', password: '', confirm: '' })
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  if (status === 'booting') return <Splash />
  if (status === 'authed') return <Navigate to="/" replace />

  async function submit(e) {
    e.preventDefault()
    setError('')
    const username = f.username.trim()
    if (!online) return setError('إنشاء الحساب يحتاج إنترنت.')
    if (!NAME_RE.test(username)) return setError('اسم المستخدم من 3 إلى 30 حرف (حروف وأرقام ونقطة وشرطة فقط، بدون مسافات).')
    if (f.password.length < 6) return setError('كلمة المرور لازم تكون 6 أحرف أو أكثر.')
    if (f.password !== f.confirm) return setError('كلمتا المرور مو متطابقتين.')
    setBusy(true)
    try {
      const token = await captcha.current.getToken('register')
      if (!token) {
        setError('أكّد إنك مو روبوت أولاً.')
        return
      }
      await register({ username, password: f.password, captcha: token })
      toast.success('تم إنشاء حسابك. سجّل دخول الحين.')
      nav('/login', { replace: true, state: { username } })
    } catch (err) {
      setError(friendly(err))
      captcha.current?.reset()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit} noValidate>
        <img className="auth-logo" src={logo} alt="2h-store" width="190" height="181" />
        <h1>إنشاء حساب</h1>
        <div className="field">
          <label htmlFor="ru">اسم المستخدم</label>
          <input id="ru" className="input" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck="false" value={f.username} onChange={set('username')} />
          <div className="hint">هذا الاسم يشوفه الكل في المنتجات والقَطّات.</div>
        </div>
        <div className="field">
          <label htmlFor="rp">كلمة المرور</label>
          <div className="input-wrap">
            <input id="rp" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.password} onChange={set('password')} />
            <button type="button" className="icon-btn" aria-label={show ? 'أخفِ كلمة المرور' : 'أظهر كلمة المرور'} onClick={() => setShow((s) => !s)}>
              <Icon name={show ? 'eyeOff' : 'eye'} />
            </button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="rc">أعد كتابة كلمة المرور</label>
          <input id="rc" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={f.confirm} onChange={set('confirm')} />
        </div>
        <Captcha ref={captcha} />
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? <span className="spinner" /> : 'أنشئ الحساب'}
        </button>
        <p className="auth-foot">
          عندك حساب؟ <Link to="/login">سجّل دخول</Link>
        </p>
      </form>
    </div>
  )
}
