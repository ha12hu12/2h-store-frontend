import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import Sheet from '../components/Sheet'
import Icon from '../components/Icon'
import { submit, cancelItem } from './queue'
import { OFFLINE_COPY } from './offlineCopy'
import { toast } from './toast'
import { isOnline } from './connection'

/* مسار أي عملية تقبل "بدون نت":
   1) بدون نت  → نعرض التحذير (عنوان كبير + نقاط)، ولو وافق نسجّلها في الطابور
   2) فيه نت   → (تأكيد اختياري) ثم تنفّذ فوراً
   3) النت انقطع أثناء التنفيذ → تنحفظ في الطابور ونعرض نفس التحذير كمعلومة */
const Ctx = createContext(null)
export const useActions = () => useContext(Ctx)

function Warn({ action, info, busy, onConfirm, onCancel, onKeep }) {
  const copy = OFFLINE_COPY[action.type]
  return (
    <div className="warn">
      <span className="warn-badge">
        <Icon name="wifiOff" />
      </span>
      <h2 className="warn-title">{copy.title}</h2>
      {action.subject && <div className="warn-subject">{action.subject}</div>}
      <ul className="warn-list">
        {copy.points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className="sheet-actions">
        {info ? (
          <>
            <button className="btn btn-pending btn-block" onClick={onKeep}>
              فهمت
            </button>
            <button className="btn btn-outline btn-block" onClick={onCancel}>
              ألغِ العملية
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-pending btn-block" disabled={busy} onClick={onConfirm}>
              {busy ? <span className="spinner" /> : copy.cta}
            </button>
            <button className="btn btn-outline btn-block" disabled={busy} onClick={onCancel}>
              إلغاء
            </button>
          </>
        )}
      </div>
    </div>
  )
}

export function ActionProvider({ children }) {
  const [view, setView] = useState(null)
  const done = useRef(null)

  const close = useCallback((value) => {
    setView(null)
    const f = done.current
    done.current = null
    f?.(value)
  }, [])

  const exec = useCallback(
    async (action, fromWarning) => {
      setView((v) => (v ? { ...v, busy: true } : v))
      let r
      try {
        r = await submit(action.type, action.payload, action.meta)
      } catch (e) {
        const msg = e?.message === 'vault-unavailable' ? 'تغيير كلمة المرور بدون نت غير متاح على هذا الجهاز.' : 'تعذّرت العملية.'
        r = { status: 'failed', error: { message: msg } }
      }
      if (r.status === 'done') {
        if (action.successMessage) toast.success(action.successMessage)
        return close(r)
      }
      if (r.status === 'failed') {
        toast.error(r.error?.message || 'تعذّرت العملية.')
        return close(r)
      }
      if (fromWarning) {
        toast.pending('انحفظت العملية. لن تتم حتى يرجع الإنترنت.')
        return close(r)
      }
      setView({ mode: 'queued', action, item: r.item }) // انقطع النت أثناء التنفيذ
    },
    [close],
  )

  const run = useCallback(
    (action) =>
      new Promise((resolve) => {
        done.current = resolve
        if (!isOnline()) setView({ mode: 'offline', action })
        else if (action.confirm) setView({ mode: 'confirm', action })
        else exec(action, false)
      }),
    [exec],
  )

  // تأكيد عادي (للعمليات اللي تحتاج نت): ترجع true/false
  const ask = useCallback(
    (confirm) =>
      new Promise((resolve) => {
        done.current = resolve
        setView({ mode: 'ask', confirm })
      }),
    [],
  )

  const value = useMemo(() => ({ run, ask }), [run, ask])
  const c = view?.mode === 'confirm' ? view.action.confirm : view?.mode === 'ask' ? view.confirm : null

  const dismiss = () => {
    if (!view || view.busy) return
    if (view.mode === 'queued') close({ status: 'queued', item: view.item })
    else close(view.mode === 'ask' ? false : { status: 'cancelled' })
  }

  return (
    <Ctx.Provider value={value}>
      {children}
      <Sheet open={Boolean(view)} onClose={dismiss} label="تأكيد">
        {c && (
          <div className="stack">
            <h2 className="sheet-title">{c.title}</h2>
            {c.body && <div>{c.body}</div>}
            {c.blocked && <div className="form-error">{c.blocked}</div>}
            <div className="sheet-actions">
              <button
                className={`btn ${c.danger ? 'btn-danger' : 'btn-primary'} btn-block`}
                disabled={view.busy || Boolean(c.blocked)}
                onClick={() => (view.mode === 'ask' ? close(true) : exec(view.action, false))}
              >
                {view.busy ? <span className="spinner" /> : c.confirmLabel || 'تأكيد'}
              </button>
              <button className="btn btn-outline btn-block" disabled={view.busy} onClick={dismiss}>
                إلغاء
              </button>
            </div>
          </div>
        )}
        {(view?.mode === 'offline' || view?.mode === 'queued') && (
          <Warn
            action={view.action}
            info={view.mode === 'queued'}
            busy={view.busy}
            onConfirm={() => exec(view.action, true)}
            onCancel={() => {
              if (view.mode === 'queued') cancelItem(view.item.id)
              close({ status: 'cancelled' })
            }}
            onKeep={() => close({ status: 'queued', item: view.item })}
          />
        )}
      </Sheet>
    </Ctx.Provider>
  )
}
