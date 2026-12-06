import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import ProductForm from '../components/ProductForm'
import { ErrorBox, PageHead } from '../components/ui'
import { useActions } from '../lib/actions'
import { useAuth } from '../lib/auth'
import { useProduct } from '../lib/data'
import { toast } from '../lib/toast'

export default function EditProduct() {
  const pid = Number(useParams().id)
  const nav = useNavigate()
  const { user } = useAuth()
  const { run } = useActions()
  const q = useProduct(pid)
  const p = q.data
  const [busy, setBusy] = useState(false)

  if (!p) return q.isError ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : <div className="skeleton" style={{ height: 400 }} />
  if (p.owner.id !== user.id) return <Navigate to={`/product/${pid}`} replace />
  const isPledge = p.pledge_shares != null

  async function submit(values) {
    // نرسل فقط الحقول اللي تغيّرت
    const changes = {}
    for (const [k, val] of Object.entries(values)) {
      const old = p[k] ?? null
      const same = k === 'amount' || k === 'price' ? Number(val) === Number(old) : val === old
      if (!same) changes[k] = val
    }
    if (!Object.keys(changes).length) {
      toast.info('ما غيّرت شي.')
      return nav(`/product/${pid}`, { replace: true })
    }
    setBusy(true)
    const res = await run({
      type: 'product.update',
      payload: { productId: pid, changes },
      meta: { name: p.product_name },
      subject: p.product_name,
      successMessage: 'تم تعديل المنتج',
    })
    setBusy(false)
    if (res.status === 'done' || res.status === 'queued') nav(`/product/${pid}`, { replace: true })
  }

  return (
    <>
      <PageHead title="تعديل المنتج" back={`/product/${pid}`} />
      <ProductForm initial={p} submitLabel="احفظ التعديل" onSubmit={submit} busy={busy} lite={isPledge} minAmount={0} />
    </>
  )
}
