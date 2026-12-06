import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import Sheet from '../components/Sheet'
import { InstallRow, PushRow } from '../components/Prompts'
import { Avatar, PageHead, PendingNote } from '../components/ui'
import { APP_VERSION } from '../config'
import { useActions } from '../lib/actions'
import { useAuth } from '../lib/auth'
import { isOnline } from '../lib/connection'
import { useMe, usePendingItems } from '../lib/data'
import { friendly } from '../lib/errors'
import { money } from '../lib/format'
import { THEMES, useTheme } from '../lib/theme'
import { toast } from '../lib/toast'

const NAME_RE = /^[\p{L}\p{N}_.-]{3,30}$/u

function EditSheet({ open, onClose, title, intro, fields, validate, onSubmit, submitLabel }) {
  const [vals, setVals] = useState({})
  const [err, setErr] = useState({})
  useEffect(() => {
    if (open) {
      setVals(Object.fromEntries(fields.map((f) => [f.name, f.initial ?? ''])))
      setErr({})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  function submit(e) {
    e.preventDefault()
    const errs = validate(vals)
    if (errs && Object.keys(errs).length) return setErr(errs)
    onSubmit(vals)
  }
  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <form className="form" onSubmit={submit} noValidate>
        <h2 className="sheet-title">{title}</h2>
        {intro}
        {fields.map((f) => (
          <div className="field" key={f.name}>
            <label htmlFor={`f-${f.name}`}>{f.label}</label>
            <input
              id={`f-${f.name}`}
              className="input"
              type={f.type || 'text'}
              inputMode={f.inputMode}
              autoComplete={f.autoComplete || 'off'}
              autoCapitalize="none"
              value={vals[f.name] ?? ''}
              onChange={(e) => setVals((s) => ({ ...s, [f.name]: e.target.value }))}
              aria-invalid={Boolean(err[f.name])}
            />
            {err[f.name] && <div className="field-error">{err[f.name]}</div>}
            {f.hint && <div className="hint">{f.hint}</div>}
          </div>
        ))}
        <div className="sheet-actions">
          <button className="btn btn-primary btn-block">{submitLabel}</button>
          <button type="button" className="btn btn-outline btn-block" onClick={onClose}>
            إلغاء
          </button>
        </div>
      </form>
    </Sheet>
  )
}

export default function Account() {
  const nav = useNavigate()
  const { user, logout, deleteAccount } = useAuth()
  const { run, ask } = useActions()
  const me = useMe().data
  const items = usePendingItems()
  const { theme, setTheme } = useTheme()
  const [sheet, setSheet] = useState(null)

  const active = items.filter((i) => i.state !== 'failed')
  const pendMoney = active.find((i) => i.type === 'user.money')
  const pendName = active.find((i) => i.type === 'user.username')
  const pendPass = active.find((i) => i.type === 'user.password')
  const name = me?.username ?? user.username

  const changeMoney = async (v) => {
    setSheet(null)
    await run({ type: 'user.money', payload: { money: Number(v.money) }, subject: `الرصيد الجديد: ${money(v.money)}`, successMessage: 'تم تعديل رصيدك' })
  }
  const changeName = async (v) => {
    setSheet(null)
    await run({ type: 'user.username', payload: { username: v.username.trim() }, subject: `الاسم الجديد: ${v.username.trim()}`, successMessage: 'تم تغيير اسمك' })
  }
  const changePass = async (v) => {
    setSheet(null)
    await run({ type: 'user.password', payload: { current_password: v.current, new_password: v.next }, successMessage: 'تم تغيير كلمة المرور' })
  }

  async function doLogout() {
    if (!isOnline()) return toast.error('تسجيل الخروج يحتاج إنترنت (عشان السيرفر يلغي جلستك).')
    const n = active.length
    const ok = await ask({ title: 'تسجيل الخروج؟', body: n ? `عندك ${n} عملية معلّقة، بتبقى محفوظة وتتنفذ لما ترجع بنفس الحساب.` : undefined, confirmLabel: 'اخرج' })
    if (!ok) return
    try {
      await logout()
      nav('/login', { replace: true })
    } catch (e) {
      toast.error(friendly(e))
    }
  }

  async function doDelete() {
    if (!isOnline()) return toast.error('حذف الحساب يحتاج إنترنت.')
    const ok = await ask({ title: 'حذف حسابك نهائياً؟', body: 'بتنحذف بياناتك ومنتجاتك ومشترياتك، وما يمكن التراجع.', confirmLabel: 'نعم، احذف حسابي', danger: true })
    if (!ok) return
    const sure = await ask({ title: 'متأكد 100%؟', body: `الحساب «${name}» بينحذف الحين.`, confirmLabel: 'احذف الحساب', danger: true })
    if (!sure) return
    try {
      await deleteAccount()
      toast.success('تم حذف حسابك.')
      nav('/login', { replace: true })
    } catch (e) {
      toast.error(friendly(e))
    }
  }

  return (
    <>
      <PageHead title="حسابي" />
      <div className="profile">
        <Avatar name={name} size={58} />
        <div className="grow">
          <div className="profile-name">{name}</div>
          <div className="profile-balance">
            رصيدك<b className="num">{me ? money(me.money) : '…'}</b>
          </div>
        </div>
      </div>
      {pendMoney && <PendingNote>تعديل الرصيد إلى {money(pendMoney.payload.money)} بدون نت: لن يتم حتى يرجع الإنترنت.</PendingNote>}
      {pendName && <PendingNote>تغيير الاسم إلى «{pendName.payload.username}» بدون نت: لن يتم حتى يرجع الإنترنت. اسمك الحالي يظهر للمستخدمين كما هو.</PendingNote>}
      {pendPass && <PendingNote>تغيير كلمة المرور بدون نت: لن يتم حتى يرجع الإنترنت. كلمة المرور القديمة هي الشغالة الحين.</PendingNote>}

      <div className="group">
        <div className="group-title">حسابي</div>
        <div className="setting-list">
          <button className="setting-row" onClick={() => setSheet('money')}>
            <Icon name="wallet" />
            <div className="grow">تعديل الرصيد</div>
            <Icon name="chevronLeft" />
          </button>
          <button className="setting-row" onClick={() => setSheet('name')}>
            <Icon name="user" />
            <div className="grow">تغيير الاسم</div>
            <Icon name="chevronLeft" />
          </button>
          <button className="setting-row" onClick={() => setSheet('pass')}>
            <Icon name="lock" />
            <div className="grow">تغيير كلمة المرور</div>
            <Icon name="chevronLeft" />
          </button>
        </div>
      </div>

      <div className="group">
        <div className="group-title">الإعدادات</div>
        <div className="setting-list">
          <div className="theme-opts" role="group" aria-label="المظهر">
            {THEMES.map((t) => (
              <button key={t.id} className="theme-opt" aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>
                <span className="theme-swatch" style={{ '--a': t.a, '--b': t.b }} />
                {t.label}
              </button>
            ))}
          </div>
          <PushRow />
          <InstallRow />
        </div>
      </div>

      <div className="group">
        <div className="group-title">مساعدة</div>
        <div className="setting-list">
          <Link to="/whats-new" className="setting-row">
            <Icon name="star" />
            <div className="grow">ما الجديد</div>
            <Icon name="chevronLeft" />
          </Link>
          <Link to="/pending" className="setting-row">
            <Icon name="clock" />
            <div className="grow">
              العمليات المعلّقة
              <small>{active.length ? `${active.length} بانتظار الإنترنت` : 'ما فيه عمليات معلّقة'}</small>
            </div>
            <Icon name="chevronLeft" />
          </Link>
        </div>
      </div>

      <div className="group">
        <div className="setting-list">
          <button className="setting-row" onClick={doLogout}>
            <Icon name="logout" />
            <div className="grow">تسجيل الخروج</div>
          </button>
          <button className="setting-row danger" onClick={doDelete}>
            <Icon name="trash" />
            <div className="grow">حذف الحساب</div>
          </button>
        </div>
      </div>
      <p className="app-version">2h-store {APP_VERSION}</p>

      <EditSheet
        open={sheet === 'money'}
        onClose={() => setSheet(null)}
        title="تعديل الرصيد"
        intro={me && <p className="dim">رصيدك الحالي: {money(me.money)}</p>}
        fields={[{ name: 'money', label: 'الرصيد الجديد', inputMode: 'numeric', initial: me ? String(Math.round(me.money)) : '' }]}
        validate={(v) => (Number.isInteger(Number(v.money)) && v.money !== '' && Number(v.money) >= 0 ? null : { money: 'اكتب رقم صحيح (0 أو أكثر).' })}
        onSubmit={changeMoney}
        submitLabel="احفظ الرصيد"
      />
      <EditSheet
        open={sheet === 'name'}
        onClose={() => setSheet(null)}
        title="تغيير الاسم"
        fields={[{ name: 'username', label: 'الاسم الجديد', autoComplete: 'username', initial: name, hint: 'من 3 إلى 30 حرف، بدون مسافات.' }]}
        validate={(v) => {
          const n = v.username.trim()
          if (!NAME_RE.test(n)) return { username: 'من 3 إلى 30 حرف (حروف وأرقام ونقطة وشرطة فقط).' }
          if (n === name) return { username: 'هذا هو اسمك الحالي.' }
          return null
        }}
        onSubmit={changeName}
        submitLabel="غيّر الاسم"
      />
      <EditSheet
        open={sheet === 'pass'}
        onClose={() => setSheet(null)}
        title="تغيير كلمة المرور"
        fields={[
          { name: 'current', label: 'كلمة المرور الحالية', type: 'password', autoComplete: 'current-password' },
          { name: 'next', label: 'كلمة المرور الجديدة', type: 'password', autoComplete: 'new-password', hint: '6 أحرف أو أكثر.' },
          { name: 'again', label: 'أعد كتابة الجديدة', type: 'password', autoComplete: 'new-password' },
        ]}
        validate={(v) => {
          const e = {}
          if (!v.current) e.current = 'اكتب كلمة المرور الحالية.'
          if (v.next.length < 6) e.next = 'لازم 6 أحرف أو أكثر.'
          if (v.next !== v.again) e.again = 'مو متطابقة.'
          return e
        }}
        onSubmit={changePass}
        submitLabel="غيّر كلمة المرور"
      />
    </>
  )
}
