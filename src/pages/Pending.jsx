import { EmptyState, PageHead } from '../components/ui'
import { useConnection } from '../lib/connection'
import { usePendingItems } from '../lib/data'
import { cx } from '../lib/format'
import { PENDING_TEXT, describe } from '../lib/offlineCopy'
import { cancelItem, flush, retryItem, useQueue } from '../lib/queue'

function QueueCard({ item, online }) {
  const d = describe(item)
  const failed = item.state === 'failed'
  return (
    <div className={cx('queue-item', failed && 'failed')}>
      <h3>{d.title}</h3>
      {d.sub && <p>{d.sub}</p>}
      <p>
        <b>{failed ? 'فشلت العملية: ' : item.state === 'sending' ? 'جاري التنفيذ…' : online ? 'بانتظار دورها في التنفيذ…' : PENDING_TEXT}</b>
        {failed && item.error?.message}
      </p>
      <div className="queue-actions">
        {failed && (
          <button className="btn btn-sm btn-outline" onClick={() => retryItem(item.id)}>
            أعد المحاولة
          </button>
        )}
        <button className="btn btn-sm btn-outline" disabled={item.state === 'sending'} onClick={() => cancelItem(item.id)}>
          {failed ? 'احذفها' : 'ألغِ العملية'}
        </button>
      </div>
    </div>
  )
}

export default function Pending() {
  const items = usePendingItems()
  const { online } = useConnection()
  const { flushing } = useQueue()
  const active = items.filter((i) => i.state !== 'failed')
  const failed = items.filter((i) => i.state === 'failed')
  return (
    <>
      <PageHead title="العمليات المعلّقة" back="/account" />
      <div className="card-flat stack" style={{ marginBottom: 16 }}>
        <p>هذي العمليات سجّلتها بدون نت. بتتم تلقائياً أول ما يرجع الإنترنت وأنت فاتح التطبيق.</p>
        <button className="btn btn-primary btn-sm" disabled={!online || flushing || !active.length} onClick={() => flush()}>
          {flushing ? 'جاري التنفيذ…' : 'نفّذها الآن'}
        </button>
      </div>
      {items.length === 0 ? (
        <EmptyState title="ما عندك عمليات معلّقة" body="كل شي تمام ✓" />
      ) : (
        <div className="list">
          {active.map((i) => (
            <QueueCard key={i.id} item={i} online={online} />
          ))}
          {failed.map((i) => (
            <QueueCard key={i.id} item={i} online={online} />
          ))}
        </div>
      )}
    </>
  )
}
