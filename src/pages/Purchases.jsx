import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, ErrorBox, PageHead, PendingNote, ProductImage, SkeletonList } from '../components/ui'
import { useActions } from '../lib/actions'
import { useMe, useMyCarts, usePendingItems } from '../lib/data'
import { cx, money } from '../lib/format'
import { cancelItem } from '../lib/queue'

export default function Purchases() {
  const q = useMyCarts()
  const me = useMe().data
  const items = usePendingItems()
  const { run } = useActions()
  const buys = useMemo(() => items.filter((i) => i.type === 'cart.buy' && i.state !== 'failed'), [items])
  const cancelling = useMemo(() => new Set(items.filter((i) => i.type === 'cart.cancel' && i.state !== 'failed').map((i) => i.payload.cartId)), [items])
  const list = q.data || []

  const cancel = (c) =>
    run({
      type: 'cart.cancel',
      payload: { cartId: c.id },
      meta: { name: c.product.product_name, price: c.product.price },
      subject: `${c.product.product_name} — ${money(c.product.price)}`,
      confirm: { title: 'حذف الشراء؟', body: `بيتحذف شراء «${c.product.product_name}» وبيرجع لك المبلغ (${money(c.product.price)}) ويرجع المنتج للمخزون.`, confirmLabel: 'احذف الشراء', danger: true },
      successMessage: 'تم حذف الشراء',
    })

  const offlineEmpty = q.isPending && q.fetchStatus === 'paused'
  return (
    <>
      <PageHead title="مشترياتي" />
      <div className="list">
        {buys.map((i) => (
          <div className="item is-pending" key={i.id}>
            <Link to={`/product/${i.payload.productId}`} className="item-img">
              <ProductImage src={null} />
            </Link>
            <div className="item-main">
              <div className="item-title">{i.meta?.name}</div>
              <div className="item-sub">
                <span className="num">{money(i.meta?.price)}</span>
              </div>
              <PendingNote>شراء بدون نت: لن يتم حتى يرجع الإنترنت.</PendingNote>
            </div>
            <div className="item-actions">
              <button className="btn btn-outline btn-sm" onClick={() => cancelItem(i.id)}>
                ألغِ العملية
              </button>
            </div>
          </div>
        ))}

        {offlineEmpty && !buys.length ? (
          <EmptyState title="ما فيه بيانات محفوظة" body="افتح هذي الصفحة وأنت متصل بالإنترنت مرة وحدة عشان نحفظها." />
        ) : q.isPending && !offlineEmpty ? (
          <SkeletonList />
        ) : q.isError && !list.length ? (
          <ErrorBox error={q.error} onRetry={() => q.refetch()} />
        ) : list.length === 0 && !buys.length ? (
          <EmptyState title="ما اشتريت شي للحين" body="لما تشتري منتج بيظهر هنا." action={<Link to="/" className="btn btn-primary">تصفّح المنتجات</Link>} />
        ) : (
          list.map((c) => {
            const pledge = Boolean(c.product?.pledge_shares)
            const share = pledge ? c.product.pledge_shares[me?.username] : null
            const wait = cancelling.has(c.id)
            return (
              <div className={cx('item', wait && 'is-pending')} key={c.id}>
                <Link to={`/product/${c.product.id}`} className="item-img">
                  <ProductImage src={c.product.image_url} />
                </Link>
                <div className="item-main">
                  <Link to={`/product/${c.product.id}`} className="item-title">
                    {c.product.product_name}
                  </Link>
                  <div className="item-sub">
                    من {c.product.owner.username} • <span className="num">{money(pledge ? share ?? 0 : c.product.price)}</span>
                  </div>
                  {pledge && <span className="chip chip-sky">دفعة قَطّة</span>}
                  {wait && <PendingNote>حذف الشراء بدون نت: لن يتم حتى يرجع الإنترنت.</PendingNote>}
                </div>
                {!pledge && !wait && (
                  <div className="item-actions">
                    <button className="btn btn-outline btn-sm" style={{ color: 'var(--danger)' }} onClick={() => cancel(c)}>
                      حذف الشراء
                    </button>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </>
  )
}
