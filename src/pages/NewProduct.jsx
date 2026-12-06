import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import ProductForm from '../components/ProductForm'
import { PageHead } from '../components/ui'
import { useActions } from '../lib/actions'
import { uuid } from '../lib/format'

export default function NewProduct() {
  const nav = useNavigate()
  const { run } = useActions()
  const key = useRef(uuid()).current // نفس المفتاح لو ضغط مرتين: السيرفر ما يكرر المنتج
  const [busy, setBusy] = useState(false)

  async function submit(values) {
    setBusy(true)
    const res = await run({
      type: 'product.create',
      payload: { ...values, idempotency_key: key },
      meta: { name: values.product_name },
      subject: values.product_name,
      successMessage: 'تم نشر المنتج 🎉',
    })
    setBusy(false)
    if (res.status === 'done' && res.result?.id) nav(`/product/${res.result.id}`, { replace: true })
    else if (res.status === 'queued') nav('/', { replace: true })
  }

  return (
    <>
      <PageHead title="أضف منتج" back="/" />
      <Link to="/new/pledge" className="top-switch" style={{ marginBottom: 16 }}>
        <div>
          <b>تبي تجمّع فلوس مع غيرك؟</b>
          <div className="hint">أنشئ قَطّة 💰</div>
        </div>
        <Icon name="chevronLeft" />
      </Link>
      <ProductForm submitLabel="انشر المنتج" onSubmit={submit} busy={busy} />
    </>
  )
}
