import { useState } from 'react'
import Icon from './Icon'
import Sheet from './Sheet'
import { disablePush, enablePush, isIOS, isStandalone, pushInfo } from '../lib/push'
import { promptInstall, useInstall } from '../lib/install'
import { toast } from '../lib/toast'
import { isOnline } from '../lib/connection'

function pushError(e) {
  const m = e?.message || ''
  const where = e?.step ? ` (الخطوة: ${e.step} — ${e.message})` : ''
  if (!isOnline() || e?.isNetwork) return 'تفعيل الإشعارات يحتاج إنترنت.'
  if (m === 'denied') return 'الإشعارات محظورة. فعّلها من إعدادات المتصفح للموقع.'
  if (m === 'default') return 'ما وافقت على الإذن. جرّب مرة ثانية.'
  if (m === 'not-configured') return 'إعدادات Firebase ناقصة (راجع ملف .env).'
  if (m === 'unsupported') return 'جهازك ما يدعم الإشعارات.'
  return 'تعذّر تفعيل الإشعارات.' + where
}

/* بطاقة تظهر في الرئيسية: "فعّل الإشعارات" */
export function PushPrompt() {
  const [hidden, setHidden] = useState(() => Boolean(localStorage.getItem('2h:pushDismissed')))
  const [busy, setBusy] = useState(false)
  const info = pushInfo()
  if (hidden || !info.supported || !info.configured || info.permission !== 'default') return null

  async function enable() {
    setBusy(true)
    try {
      await enablePush()
      toast.success('تم تفعيل الإشعارات 🔔')
      setHidden(true)
    } catch (e) {
      toast.error(pushError(e))
    } finally {
      setBusy(false)
    }
  }
  const dismiss = () => {
    localStorage.setItem('2h:pushDismissed', '1')
    setHidden(true)
  }
  return (
    <div className="card-flat row" style={{ marginBottom: 14 }}>
      <Icon name="bell" />
      <div className="grow">
        <b>فعّل الإشعارات</b>
        <div className="hint">توصلك المنتجات الجديدة أول بأول، حتى لو التطبيق مقفول.</div>
      </div>
      <button className="btn btn-primary btn-sm" onClick={enable} disabled={busy}>
        فعّلها
      </button>
      <button className="icon-btn" onClick={dismiss} aria-label="لاحقاً">
        <Icon name="x" />
      </button>
    </div>
  )
}

export function InstallSteps() {
  return (
    <div className="stack">
      <h2 className="sheet-title">ثبّت التطبيق على جوالك</h2>
      <div className="card-flat stack">
        <b>آيفون (Safari)</b>
        <ol className="stack" style={{ listStyle: 'decimal', paddingInlineStart: 22 }}>
          <li>افتح الموقع في Safari.</li>
          <li>اضغط زر المشاركة (المربع اللي فيه سهم لفوق).</li>
          <li>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</li>
        </ol>
      </div>
      <div className="card-flat stack">
        <b>أندرويد (Chrome)</b>
        <ol className="stack" style={{ listStyle: 'decimal', paddingInlineStart: 22 }}>
          <li>اضغط ⋮ (النقاط الثلاث) أعلى المتصفح.</li>
          <li>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li>
        </ol>
      </div>
    </div>
  )
}

/* صفوف الإعدادات (صفحة حسابي) */
export function PushRow() {
  const [info, setInfo] = useState(pushInfo)
  const [busy, setBusy] = useState(false)
  const refresh = () => setInfo(pushInfo())

  let sub = 'توصلك المنتجات الجديدة أول بأول.'
  if (info.needsInstall) sub = 'على الآيفون: ثبّت التطبيق أولاً (من زر المشاركة) ثم فعّل الإشعارات.'
  else if (!info.supported) sub = 'جهازك أو متصفحك ما يدعم الإشعارات.'
  else if (info.permission === 'denied') sub = 'محظورة. فعّلها من إعدادات المتصفح للموقع.'
  else if (!info.configured) sub = 'إعدادات Firebase ناقصة (راجع ملف .env).'
  else if (info.enabled) sub = 'مفعّلة على هذا الجهاز ✓'

  async function toggle() {
    if (busy) return
    setBusy(true)
    try {
      if (info.enabled) {
        await disablePush()
        toast.info('تم إيقاف الإشعارات على هذا الجهاز.')
      } else {
        await enablePush()
        toast.success('تم تفعيل الإشعارات 🔔')
      }
    } catch (e) {
      toast.error(pushError(e))
    } finally {
      setBusy(false)
      refresh()
    }
  }
  const disabled = !info.supported || info.needsInstall || !info.configured || info.permission === 'denied'
  return (
    <div className="setting-row">
      <Icon name="bell" />
      <div className="grow">
        تفعيل الإشعارات
        <small>{sub}</small>
      </div>
      <button className="switch" role="switch" aria-checked={info.enabled} aria-label="تفعيل الإشعارات" disabled={disabled || busy} onClick={toggle} style={disabled ? { opacity: 0.5 } : undefined} />
    </div>
  )
}

export function InstallRow() {
  const { canInstall, installed } = useInstall()
  const [open, setOpen] = useState(false)
  if (installed || isStandalone()) {
    return (
      <div className="setting-row">
        <Icon name="download" />
        <div className="grow">
          التطبيق مثبّت على جهازك
          <small>تقدر تفتحه من الشاشة الرئيسية ✓</small>
        </div>
      </div>
    )
  }
  return (
    <>
      <button className="setting-row" onClick={() => (canInstall ? promptInstall() : setOpen(true))}>
        <Icon name="download" />
        <div className="grow">
          ثبّت التطبيق على جوالك
          <small>{isIOS() ? 'يفتح بسرعة ويشتغل بدون نت.' : 'يفتح بأيقونة مثل أي تطبيق.'}</small>
        </div>
        <Icon name="chevronLeft" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="تثبيت التطبيق">
        <InstallSteps />
        <button className="btn btn-primary btn-block" onClick={() => setOpen(false)}>
          تمام
        </button>
      </Sheet>
    </>
  )
}

/* بطاقة تظهر بالرئيسية للآيفون (أو أي متصفح ما يدعم زر التثبيت التلقائي) */
export function InstallCard() {
  const { canInstall, installed } = useInstall()
  const [hidden, setHidden] = useState(() => Boolean(localStorage.getItem('2h:installDismissed')))
  const [open, setOpen] = useState(false)
  if (hidden || installed || isStandalone()) return null
  if (!canInstall && !isIOS()) return null
  const dismiss = () => {
    localStorage.setItem('2h:installDismissed', '1')
    setHidden(true)
  }
  return (
    <div className="card-flat row" style={{ marginBottom: 14 }}>
      <Icon name="download" />
      <div className="grow">
        <b>ثبّت التطبيق على جوالك</b>
        <div className="hint">يفتح بسرعة، ويشتغل حتى بدون نت.</div>
      </div>
      <button className="btn btn-primary btn-sm" onClick={() => (canInstall ? promptInstall() : setOpen(true))}>
        ثبّته
      </button>
      <button className="icon-btn" onClick={dismiss} aria-label="لاحقاً">
        <Icon name="x" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="تثبيت التطبيق">
        <InstallSteps />
        <button className="btn btn-primary btn-block" onClick={() => setOpen(false)}>
          تمام
        </button>
      </Sheet>
    </div>
  )
}
