import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Icon from '../components/Icon'
import { Avatar, EmptyState, ErrorBox, PageHead, PendingNote, PriceTag, ProductImage } from '../components/ui'
import { api } from '../lib/api'
import { useActions } from '../lib/actions'
import { useAuth } from '../lib/auth'
import { isOnline } from '../lib/connection'
import { useMe, useMyCarts, usePendingItems, useProduct, useUnpaid } from '../lib/data'
import { friendly } from '../lib/errors'
import { money, num } from '../lib/format'
import { TYPE_LABEL } from '../lib/offlineCopy'
import { cancelItem } from '../lib/queue'
import { toast } from '../lib/toast'

// ملخص القَطّة لصاحبها: مدفوع / باقي / بانتظار الاستلام
function PledgeOwner({ p }) {
  const unpaid = useUnpaid()
  const shares = Object.entries(p.pledge_shares || {})
  const total = shares.reduce((s, [, v]) => s + Number(v), 0)
  const waiting = (unpaid.data || []).filter((c) => c.product?.id === p.id)
  const waitingNames = new Set(waiting.map((c) => c.buyer.username))
  const waitingSum = waiting.reduce((s, c) => s + Number(p.pledge_shares?.[c.buyer.username] || 0), 0)
  const remaining = Number(p.price) // ينقص كل ما تستلم حصة
  const collected = total >= remaining ? total - remaining : 0
  const paid = collected + waitingSum
  const left = Math.max(0, remaining - waitingSum)
  const pct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0
  return (
    <div className="card stack">
      <h3 className="card-title">ملخص القَطّة</h3>
      <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="نسبة المدفوع">
        <i style={{ width: `${pct}%` }} />
      </div>
      <div>
        <div className="kv">
          <span>مدفوع</span>
          <b className="num">{money(paid)}</b>
        </div>
        <div className="kv">
          <span>باقي</span>
          <b className="num">{money(left)}</b>
        </div>
        {waitingSum > 0 && (
          <div className="kv">
            <span>بانتظار استلامك</span>
            <b className="num">{money(waitingSum)}</b>
          </div>
        )}
      </div>
      {waitingSum > 0 && (
        <Link className="btn btn-soft btn-sm" to="/mine?tab=debts">
          استلم المبالغ من «الديون»
        </Link>
      )}
      <div>
        {shares.map(([name, share]) => (
          <div className="member" key={name}>
            <Avatar name={name} />
            <span className="grow">{name}</span>
            {waitingNames.has(name) && <span className="chip chip-ok">دفع</span>}
            <b className="num">{money(share)}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Product() {
  const pid = Number(useParams().id)
  const nav = useNavigate()
  const qc = useQueryClient()
  const { user } = useAuth()
  const { run, ask } = useActions()
  const q = useProduct(pid)
  const p = q.data
  const me = useMe().data
  const items = usePendingItems()
  const mine = useMemo(() => items.filter((i) => i.payload?.productId === pid && i.state !== 'failed'), [items, pid])

  const isOwner = Boolean(p && user && p.owner.id === user.id)
  const pledge = p?.pledge_shares ?? null
  const myShare = pledge && user ? pledge[user.username] : undefined
  const carts = useMyCarts({ enabled: Boolean(pledge) && !isOwner })
  const alreadyPaid = Boolean(carts.data?.some((c) => c.product?.id === pid))
  const deleting = mine.some((i) => i.type === 'product.delete')

  if (!p && q.isPending) {
    return (
      <>
        <PageHead title="" back="/" />
        <div className="skeleton" style={{ height: 320 }} />
      </>
    )
  }
  if (!p) {
    return q.error?.status === 404 ? (
      <EmptyState title="المنتج مو موجود" body="يمكن انحذف." action={<Link to="/" className="btn btn-primary">رجوع للرئيسية</Link>} />
    ) : (
      <ErrorBox error={q.error} onRetry={() => q.refetch()} />
    )
  }

  const buy = () =>
    run({
      type: 'cart.buy',
      payload: { productId: pid },
      meta: { name: p.product_name, price: p.price },
      subject: `${p.product_name} — ${money(p.price)}`,
      confirm: {
        title: 'تأكيد الشراء',
        confirmLabel: 'اشتر الحين',
        blocked: isOnline() && me && me.money < p.price ? 'رصيدك ما يكفي لشراء هذا المنتج.' : null,
        body: (
          <div>
            <div className="kv">
              <span>المنتج</span>
              <b>{p.product_name}</b>
            </div>
            <div className="kv">
              <span>السعر</span>
              <b className="num">{money(p.price)}</b>
            </div>
            {me && (
              <>
                <div className="kv">
                  <span>رصيدك الحالي</span>
                  <b className="num">{money(me.money)}</b>
                </div>
                <div className="kv">
                  <span>رصيدك بعد الشراء</span>
                  <b className="num">{money(me.money - p.price)}</b>
                </div>
              </>
            )}
          </div>
        ),
      },
      successMessage: 'تم الشراء 🎉',
    })

  async function remove() {
    const res = await run({
      type: 'product.delete',
      payload: { productId: pid },
      meta: { name: p.product_name },
      subject: p.product_name,
      confirm: { title: 'حذف المنتج؟', body: `بيتحذف «${p.product_name}» نهائياً.`, confirmLabel: 'احذف المنتج', danger: true },
      successMessage: 'تم حذف المنتج',
    })
    if (res.status === 'done') nav('/mine', { replace: true })
  }

  async function payShare() {
    if (!isOnline()) return toast.error('دفع حصة القَطّة يحتاج إنترنت.')
    const ok = await ask({ title: 'تدفع حصتك؟', body: `بينسحب ${money(myShare)} من رصيدك.`, confirmLabel: 'ادفع حصتي' })
    if (!ok) return
    try {
      await api(`/carts/pledges/${pid}`, { method: 'POST' })
      toast.success('تم دفع حصتك 💰')
      for (const k of [['carts'], ['me'], ['product', pid], ['unpaid']]) qc.invalidateQueries({ queryKey: k })
    } catch (e) {
      toast.error(friendly(e))
    }
  }

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: p.product_name, text: `${p.product_name} — ${money(p.price)}`, url: location.href })
      else {
        await navigator.clipboard.writeText(location.href)
        toast.info('اننسخ رابط المنتج.')
      }
    } catch {
      /* المستخدم لغى المشاركة */
    }
  }

  const out = !pledge && p.amount <= 0
  return (
    <>
      <PageHead title="تفاصيل المنتج" back="/">
        <button className="icon-btn" aria-label="مشاركة" onClick={share} style={{ color: 'var(--text)' }}>
          <Icon name="share" />
        </button>
      </PageHead>

      {mine.map((i) => (
        <div className="pending-box" key={i.id} style={{ marginBottom: 12 }}>
          <div className="pending-tag">
            <Icon name="wifiOff" size={18} />
            <span className="grow">{TYPE_LABEL[i.type]} بدون نت: لن تتم حتى يرجع الإنترنت.</span>
            <button className="btn btn-sm btn-outline" onClick={() => cancelItem(i.id)}>
              ألغِ العملية
            </button>
          </div>
        </div>
      ))}

      <div className="pdp">
        <div className="pdp-media">
          <ProductImage src={p.image_url} alt={p.product_name} />
          <PriceTag value={p.price} large />
        </div>
        <div className="pdp-info">
          <h2 className="pdp-title">{p.product_name}</h2>
          <div className="pdp-meta">
            <span className="row">
              <Avatar name={p.owner.username} />
              {p.owner.username}
            </span>
            {pledge ? <span className="chip chip-sky">قَطّة</span> : out ? <span className="chip chip-out">خلص</span> : <span className="chip">باقي {num(p.amount)}</span>}
          </div>

          {p.description ? <p className="pdp-desc">{p.description}</p> : <p className="dim">ما فيه وصف لهذا المنتج.</p>}

          {pledge && isOwner && <PledgeOwner p={p} />}
          {pledge && !isOwner && myShare != null && (
            <div className="card-flat row">
              <Icon name="coins" />
              <div className="grow">حصتك في القَطّة</div>
              <b className="num">{money(myShare)}</b>
            </div>
          )}
          {pledge && !isOwner && myShare == null && <PendingNote icon="info">انت مو من المشاركين في هذي القَطّة.</PendingNote>}

          <div className="pdp-actions">
            {!isOwner && !pledge && (
              <button className="btn btn-primary btn-block" disabled={out || deleting} onClick={buy}>
                {out ? 'المنتج خلص' : 'اشتر الحين'}
              </button>
            )}
            {!isOwner && pledge && myShare != null && (
              <button className="btn btn-primary btn-block" disabled={alreadyPaid} onClick={payShare}>
                {alreadyPaid ? 'دفعت حصتك ✓' : `ادفع حصتي (${money(myShare)})`}
              </button>
            )}
            {isOwner && (
              <div className="pair">
                <Link to={`/product/${pid}/edit`} className="btn btn-outline" aria-disabled={deleting}>
                  <Icon name="edit" size={18} /> تعديل
                </Link>
                <button className="btn btn-outline" style={{ color: 'var(--danger)' }} disabled={deleting} onClick={remove}>
                  <Icon name="trash" size={18} /> حذف
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
