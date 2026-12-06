import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import ProductForm from '../components/ProductForm'
import { Avatar, ErrorBox, PageHead, PendingNote, Spinner } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useConnection } from '../lib/connection'
import { useUsers } from '../lib/data'
import { friendly } from '../lib/errors'
import { money, uuid } from '../lib/format'
import { toast } from '../lib/toast'

// القَطّة: منتج يشارك فيه أكثر من شخص، وكل واحد يدفع حصته. تحتاج إنترنت (نجيب أسماء المشاركين من السيرفر)
export default function NewPledge() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuth()
  const { online } = useConnection()
  const users = useUsers()
  const key = useRef(uuid()).current
  const [total, setTotal] = useState('')
  const [sel, setSel] = useState({}) // { اسم_المستخدم: "الحصة" }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const t = Number(total) || 0
  const names = Object.keys(sel)
  const sum = names.reduce((s, n) => s + (Number(sel[n]) || 0), 0)
  const diff = Math.round((t - sum) * 100) / 100
  const remainClass = names.length && t > 0 ? (Math.abs(diff) < 0.005 ? 'ok' : 'bad') : ''

  const toggle = (name) =>
    setSel((s) => {
      const n = { ...s }
      if (name in n) delete n[name]
      else n[name] = ''
      return n
    })

  function splitEqual() {
    if (!names.length || !(t > 0)) return setError('اكتب المبلغ الكامل واختر المشاركين أولاً.')
    setError('')
    const each = Math.floor((t / names.length) * 100) / 100
    const first = Math.round((t - each * (names.length - 1)) * 100) / 100
    setSel(Object.fromEntries(names.map((n, i) => [n, String(i === 0 ? first : each)])))
  }

  async function publish(values) {
    setError('')
    if (!online) return setError('إنشاء القَطّة يحتاج إنترنت.')
    if (!(t > 0)) return setError('اكتب المبلغ الكامل للقَطّة.')
    if (!names.length) return setError('اختر المشاركين.')
    if (names.some((n) => !(Number(sel[n]) > 0))) return setError('حدد حصة كل مشارك (أكبر من صفر).')
    if (Math.abs(diff) > 0.005) return setError(diff > 0 ? `باقي ${money(diff)} ما انوزع على المشاركين.` : `الحصص تزيد ${money(-diff)} عن المبلغ الكامل.`)
    setBusy(true)
    try {
      const shares = Object.fromEntries(names.map((n) => [n, Number(sel[n])]))
      const res = await api('/products', { method: 'POST', body: { ...values, amount: 1, price: t, pledge_shares: shares, idempotency_key: key } })
      for (const k of [['products'], ['mine']]) qc.invalidateQueries({ queryKey: k })
      toast.success('تم نشر القَطّة 💰')
      nav(`/product/${res.id}`, { replace: true })
    } catch (e) {
      setError(friendly(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead title="أنشئ قَطّة 💰" back="/new" />
      {!online && <PendingNote>إنشاء القَطّة يحتاج إنترنت (عشان نجيب أسماء المشاركين).</PendingNote>}
      <ProductForm lite submitLabel="انشر القَطّة" onSubmit={publish} busy={busy}>
        <section className="card stack">
          <h3 className="card-title">المبلغ والمشاركين</h3>
          <div className="field">
            <label htmlFor="tot">المبلغ الكامل</label>
            <input id="tot" className="input" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
          </div>
          <div className="row">
            <b className="grow">المشاركين وحصة كل واحد</b>
            <button type="button" className="btn btn-sm btn-soft" onClick={splitEqual}>
              وزّع بالتساوي
            </button>
          </div>
          {users.isPending ? (
            <div className="center">
              <Spinner />
            </div>
          ) : users.isError ? (
            <ErrorBox error={users.error} onRetry={() => users.refetch()} />
          ) : (
            <div>
              {users.data.map((u) => (
                <div className="share-row" key={u.id}>
                  <input type="checkbox" id={`u${u.id}`} checked={u.username in sel} onChange={() => toggle(u.username)} />
                  <label htmlFor={`u${u.id}`} className="row">
                    <Avatar name={u.username} /> {u.username}
                    {u.username === user.username ? ' (انت)' : ''}
                  </label>
                  <input
                    className="input"
                    inputMode="decimal"
                    placeholder="الحصة"
                    aria-label={`حصة ${u.username}`}
                    disabled={!(u.username in sel)}
                    value={sel[u.username] ?? ''}
                    onChange={(e) => setSel((s) => ({ ...s, [u.username]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
          )}
          <div className={`remain ${remainClass}`}>
            <span>المتبقي بدون توزيع</span>
            <b className="num">{money(diff)}</b>
          </div>
          {error && (
            <div className="form-error" role="alert">
              {error}
            </div>
          )}
        </section>
      </ProductForm>
    </>
  )
}
