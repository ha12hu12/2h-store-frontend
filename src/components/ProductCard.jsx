import { Link } from 'react-router-dom'
import Icon from './Icon'
import { Avatar, PriceTag, ProductImage } from './ui'
import { cx, num } from '../lib/format'

export default function ProductCard({ product, me, flags = {} }) {
  const pledge = product.pledge_shares
  const myShare = pledge && me ? pledge[me.username] : undefined
  const out = !pledge && product.amount <= 0
  const pend = flags.delete ? 'حذف بانتظار الإنترنت' : flags.buy ? 'شراء بانتظار الإنترنت' : flags.update ? 'تعديل بانتظار الإنترنت' : null

  return (
    <Link to={`/product/${product.id}`} className={cx('pcard', pend && 'is-pending')}>
      <div className="pcard-media">
        <ProductImage src={product.image_url} />
        <PriceTag value={product.price} />
        <div className="chips">
          {pledge && <span className="chip chip-sky">قَطّة</span>}
          {out && <span className="chip chip-out">خلص</span>}
        </div>
      </div>
      <div className="pcard-body">
        <h3 className="pcard-title">{product.product_name}</h3>
        <div className="pcard-meta">
          <Avatar name={product.owner.username} size={22} />
          <span className="grow">{product.owner.username}</span>
          {!pledge && !out && (
            <span>
              باقي <b className="num">{product.amount}</b>
            </span>
          )}
        </div>
        {myShare != null && (
          <span className="chip chip-ok">
            حصتك: <span className="num">{num(myShare)}</span>
          </span>
        )}
      </div>
      {pend && (
        <div className="pending-tag">
          <Icon name="wifiOff" size={16} />
          <span>{pend}: لن تتم حتى يرجع الإنترنت</span>
        </div>
      )}
    </Link>
  )
}

// منتج أضفته بدون نت وما انرفع للسيرفر للحين
export function PendingCreateCard({ item }) {
  const p = item.payload
  return (
    <div className="pcard is-pending" aria-label="منتج بانتظار النشر">
      <div className="pcard-media">
        <ProductImage src={p.image_url} />
        <PriceTag value={p.price} />
        <div className="chips">
          <span className="chip chip-pending">لم يُنشر بعد</span>
        </div>
      </div>
      <div className="pcard-body">
        <h3 className="pcard-title">{p.product_name}</h3>
      </div>
      <div className="pending-tag">
        <Icon name="wifiOff" size={16} />
        <span>إضافة بدون نت: لن تتم حتى يرجع الإنترنت</span>
      </div>
    </div>
  )
}
