import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import ProductCard, { PendingCreateCard } from '../components/ProductCard'
import { InstallCard, PushPrompt } from '../components/Prompts'
import { EmptyState, ErrorBox, PageHead, SkeletonGrid, Spinner } from '../components/ui'
import { flatten, pendingFlags, useMe, usePendingItems, useProducts } from '../lib/data'

export default function Home() {
  const q = useProducts()
  const me = useMe().data
  const items = usePendingItems()
  const products = useMemo(() => flatten(q.data), [q.data])
  const creates = useMemo(() => items.filter((i) => i.type === 'product.create' && i.state !== 'failed'), [items])
  const flags = useMemo(() => pendingFlags(items), [items])
  const sentinel = useRef(null)
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q

  // نحمّل الصفحة التالية لما يقترب المستخدم من آخر القائمة
  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasNextPage) return undefined
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isFetchingNextPage) fetchNextPage()
      },
      { rootMargin: '500px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  const offlineEmpty = q.isPending && q.fetchStatus === 'paused' && products.length === 0

  return (
    <>
      <PushPrompt />
      <InstallCard />
      <PageHead title="المنتجات" />

      {creates.length > 0 && (
        <section className="section">
          <h2 className="section-title">
            <Icon name="wifiOff" /> بانتظار النشر (أضفتها بدون نت)
          </h2>
          <div className="grid-products">
            {creates.map((i) => (
              <PendingCreateCard key={i.id} item={i} />
            ))}
          </div>
        </section>
      )}

      {offlineEmpty ? (
        <EmptyState title="ما فيه بيانات محفوظة" body="افتح التطبيق مرة وأنت متصل بالإنترنت عشان نحفظ المنتجات. وتقدر تضيف منتج حتى بدون نت." action={<Link to="/new" className="btn btn-primary">أضف منتج</Link>} />
      ) : q.isPending ? (
        <SkeletonGrid />
      ) : q.isError && products.length === 0 ? (
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      ) : products.length === 0 && creates.length === 0 ? (
        <EmptyState title="ما فيه منتجات للحين" body="كن أول من يضيف منتج!" action={<Link to="/new" className="btn btn-primary">أضف منتج</Link>} />
      ) : (
        <>
          <div className="grid-products">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} me={me} flags={flags[p.id]} />
            ))}
          </div>
          {hasNextPage && (
            <div className="load-more" ref={sentinel}>
              {isFetchingNextPage ? (
                <Spinner />
              ) : (
                <button className="btn btn-outline" onClick={() => fetchNextPage()}>
                  تحميل المزيد
                </button>
              )}
            </div>
          )}
        </>
      )}
    </>
  )
}
