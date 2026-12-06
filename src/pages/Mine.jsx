import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import Icon from '../components/Icon'
import { Avatar, EmptyState, ErrorBox, PageHead, PendingNote, ProductImage, SkeletonList } from '../components/ui'
import { api } from '../lib/api'
import { useActions } from '../lib/actions'
import { isOnline } from '../lib/connection'
import { pendingFlags, useMyProducts, usePendingItems, useUnpaid } from '../lib/data'
import { friendly } from '../lib/errors'
import { cx, money } from '../lib/format'
import { cancelItem } from '../lib/queue'
import { toast } from '../lib/toast'

function flagText(f = {}) {
  if (f.delete) return 'حذف بدون نت: لن يتم حتى يرجع الإنترنت.'
  if (f.update) return 'تعديل بدون نت: لن يتم حتى يرجع الإنترنت.'
  return null
}

function MyProducts() {
  const q = useMyProducts()
  const items = usePendingItems()
  const { run } = useActions()
  const creates = useMemo(() => items.filter((i) => i.type === 'product.create' && i.state !== 'failed'), [items])
  const flags = useMemo(() => pendingFlags(items), [items])
  const list = q.data || []

  const remove = (p) =>
    run({
      type: 'product.delete',
      payload: { productId: p.id },
      meta: { name: p.product_name },
      subject: p.product_name,
      confirm: { title: 'حذف المنتج؟', body: `بيتحذف «${p.product_name}» نهائياً.`, confirmLabel: 'احذف المنتج', danger: true },
      successMessage: 'تم حذف المنتج',
    })

  const offlineEmpty = q.isPending && q.fetchStatus === 'paused'
  return (
    <div className="list">
      {creates.map((i) => (
        <div className="item is-pending" key={i.id}>
          <div className="item-img">
            <ProductImage src={i.payload.image_url} />
          </div>
          <div className="item-main">
            <div className="item-title">{i.payload.product_name}</div>
            <div className="item-sub">
              <span className="num">{money(i.payload.price)}</span> • الكمية {i.payload.amount}
            </div>
            <PendingNote>إضافة بدون نت: لن تتم حتى يرجع الإنترنت.</PendingNote>
          </div>
          <div className="item-actions">
            <button className="btn btn-outline btn-sm" onClick={() => cancelItem(i.id)}>
              ألغِ الإضافة
            </button>
          </div>
        </div>
      ))}
      {offlineEmpty && !creates.length ? (
        <EmptyState title="ما فيه بيانات محفوظة" body="افتح هذي الصفحة وأنت متصل بالإنترنت مرة وحدة عشان نحفظها." />
      ) : q.isPending && !offlineEmpty ? (
        <SkeletonList />
      ) : q.isError && !list.length ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : list.length === 0 && !creates.length ? (
        <EmptyState title="ما أضفت منتجات للحين" action={<Link to="/new" className="btn btn-primary">أضف أول منتج</Link>} />
      ) : (
        list.map((p) => {
          const f = flags[p.id]
          return (
            <div className={cx('item', f && 'is-pending')} key={p.id}>
              <Link to={`/product/${p.id}`} className="item-img">
                <ProductImage src={p.image_url} />
              </Link>
              <div className="item-main">
                <Link to={`/product/${p.id}`} className="item-title">
                  {p.product_name}
                </Link>
                <div className="item-sub">
                  <span className="num">{money(p.price)}</span> • {p.pledge_shares ? 'قَطّة' : `الكمية ${p.amount}`}
                </div>
                {f && flagText(f) && <PendingNote>{flagText(f)}</PendingNote>}
              </div>
              <div className="item-actions">
                <Link className="btn btn-outline btn-sm" to={`/product/${p.id}/edit`} aria-disabled={Boolean(f?.delete)}>
                  <Icon name="edit" size={16} /> تعديل
                </Link>
                <button className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} disabled={Boolean(f?.delete)} onClick={() => remove(p)}>
                  <Icon name="trash" size={16} /> حذف
                </button>
              </div>
            </div>
          )
        })
      )}
    </div>
  )
}

// الديون = الناس اللي اشتروا منك وما استلمت فلوسك للحين
function Debts() {
  const q = useUnpaid()
  const { ask } = useActions()
  const qc = useQueryClient()
  const [term, setTerm] = useState('')
  const [busyId, setBusyId] = useState(null)
  const amountOf = (c) => (c.product?.pledge_shares ? Number(c.product.pledge_shares[c.buyer.username] ?? 0) : Number(c.product?.price ?? 0))
  const list = useMemo(() => {
    const t = term.trim().toLowerCase()
    return (q.data || []).filter((c) => !t || c.buyer.username.toLowerCase().includes(t))
  }, [q.data, term])
  const total = list.reduce((s, c) => s + amountOf(c), 0)

  async function collect(c) {
    if (!isOnline()) return toast.error('تحصيل الدين يحتاج إنترنت.')
    const ok = await ask({
      title: 'استلمت المبلغ؟',
      body: `${c.buyer.username} دفع ${money(amountOf(c))} على «${c.product.product_name}». بيضاف المبلغ لرصيدك.`,
      confirmLabel: 'استلمت المبلغ',
    })
    if (!ok) return
    setBusyId(c.id)
    try {
      await api(`/carts/${c.id}`, { method: 'PATCH' })
      toast.success('تم تحصيل المبلغ ✓')
      for (const k of [['unpaid'], ['me'], ['mine'], ['products'], ['product']]) qc.invalidateQueries({ queryKey: k })
    } catch (e) {
      toast.error(friendly(e))
    } finally {
      setBusyId(null)
    }
  }

  if (q.isPending) return q.fetchStatus === 'paused' ? <EmptyState title="ما فيه بيانات محفوظة" body="افتح هذي الصفحة وأنت متصل بالإنترنت مرة وحدة." /> : <SkeletonList />
  if (q.isError && !q.data) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />
  return (
    <div className="stack">
      <div className="card-flat row">
        <Icon name="wallet" />
        <div className="grow">اللي لك عند الناس</div>
        <b className="num">{money(total)}</b>
      </div>
      <div className="search">
        <Icon name="search" size={20} />
        <input className="input" placeholder="ابحث باسم المشتري" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="ابحث باسم المشتري" />
      </div>
      {list.length === 0 ? (
        <EmptyState title={term ? 'ما لقينا أحد بهذا الاسم' : 'ما أحد مديون لك'} body={term ? undefined : 'لما أحد يشتري منتجك بيظهر هنا لين تستلم فلوسك.'} />
      ) : (
        <div className="list">
          {list.map((c) => (
            <div className="item" key={c.id}>
              <Link to={`/product/${c.product.id}`} className="item-img">
                <ProductImage src={c.product.image_url} />
              </Link>
              <div className="item-main">
                <div className="item-title">{c.product.product_name}</div>
                <div className="item-sub row">
                  <Avatar name={c.buyer.username} size={22} /> {c.buyer.username} • <span className="num">{money(amountOf(c))}</span>
                </div>
                {c.product.pledge_shares && <span className="chip chip-sky">حصة قَطّة</span>}
              </div>
              <div className="item-actions">
                <button className="btn btn-primary btn-sm" disabled={busyId === c.id} onClick={() => collect(c)}>
                  {busyId === c.id ? <span className="spinner" /> : 'استلمت المبلغ'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Mine() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'debts' ? 'debts' : 'products'
  return (
    <>
      <PageHead title="منتجاتي" />
      <div className="seg" role="tablist" style={{ marginBottom: 16 }}>
        <button role="tab" aria-selected={tab === 'products'} onClick={() => setParams({})}>
          منتجاتي
        </button>
        <button role="tab" aria-selected={tab === 'debts'} onClick={() => setParams({ tab: 'debts' })}>
          الديون
        </button>
      </div>
      {tab === 'products' ? <MyProducts /> : <Debts />}
    </>
  )
}
