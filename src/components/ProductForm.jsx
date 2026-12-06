import { useState } from 'react'
import Icon from './Icon'
import { compressImage } from '../lib/image'
import { toast } from '../lib/toast'

/* نموذج المنتج (إضافة/تعديل). lite = بدون كمية وسعر (للقَطّة). children = أي حقول إضافية قبل زر الحفظ */
export default function ProductForm({ initial, submitLabel, onSubmit, busy, lite, minAmount = 1, children }) {
  const [v, setV] = useState({
    product_name: initial?.product_name ?? '',
    description: initial?.description ?? '',
    amount: String(initial?.amount ?? 1),
    price: initial?.price != null ? String(initial.price) : '',
    image_url: initial?.image_url ?? '',
  })
  const [errors, setErrors] = useState({})
  const [urlMode, setUrlMode] = useState(false)
  const [loadingImg, setLoadingImg] = useState(false)
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }))

  async function pick(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setLoadingImg(true)
    try {
      const data = await compressImage(f)
      setV((s) => ({ ...s, image_url: data }))
    } catch {
      toast.error('ما قدرنا نقرأ الصورة. جرّب صورة ثانية.')
    } finally {
      setLoadingImg(false)
    }
  }

  function validate() {
    const e = {}
    const name = v.product_name.trim()
    if (!name) e.product_name = 'اكتب اسم المنتج.'
    else if (name.length > 100) e.product_name = 'الاسم طويل (الحد 100 حرف).'
    if (v.description.length > 1000) e.description = 'الوصف طويل (الحد 1000 حرف).'
    if (!lite) {
      const amount = Number(v.amount)
      if (!Number.isInteger(amount) || amount < minAmount) e.amount = minAmount > 0 ? 'اكتب كمية صحيحة (1 أو أكثر).' : 'اكتب كمية صحيحة.'
      if (!(Number(v.price) > 0)) e.price = 'اكتب سعر أكبر من صفر.'
    }
    if (v.image_url && !/^(data:image\/|https?:\/\/)/i.test(v.image_url)) e.image_url = 'الرابط لازم يبدأ بـ https://'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function submit(ev) {
    ev.preventDefault()
    if (!validate()) return
    onSubmit({
      product_name: v.product_name.trim(),
      description: v.description.trim() || null,
      ...(lite ? {} : { amount: Number(v.amount), price: Number(v.price) }),
      image_url: v.image_url || null,
    })
  }

  const isData = v.image_url.startsWith('data:')
  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="img-picker">
        <div className="img-preview">
          {v.image_url ? (
            <>
              <img src={v.image_url} alt="معاينة الصورة" />
              <button type="button" className="icon-btn" aria-label="احذف الصورة" onClick={() => setV((s) => ({ ...s, image_url: '' }))}>
                <Icon name="x" />
              </button>
            </>
          ) : (
            <div className="center">
              <Icon name="image" size={34} />
              <div>{loadingImg ? 'جاري تجهيز الصورة…' : 'أضف صورة للمنتج'}</div>
            </div>
          )}
        </div>
        <div className="two-col">
          <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
            <Icon name="image" size={18} /> اختر أو صوّر
            <input type="file" accept="image/*" onChange={pick} className="sr-only" />
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setUrlMode((x) => !x)}>
            أو الصق رابط
          </button>
        </div>
        {urlMode && (
          <input className="input input-ltr" inputMode="url" placeholder="https://…" aria-label="رابط الصورة" value={isData ? '' : v.image_url} onChange={set('image_url')} aria-invalid={Boolean(errors.image_url)} />
        )}
        {errors.image_url && <div className="field-error">{errors.image_url}</div>}
      </div>

      <div className="field">
        <label htmlFor="pn">اسم المنتج</label>
        <input id="pn" className="input" maxLength={100} value={v.product_name} onChange={set('product_name')} aria-invalid={Boolean(errors.product_name)} />
        {errors.product_name && <div className="field-error">{errors.product_name}</div>}
      </div>

      <div className="field">
        <label htmlFor="pd">الوصف (اختياري)</label>
        <textarea id="pd" className="textarea" maxLength={1000} value={v.description} onChange={set('description')} aria-invalid={Boolean(errors.description)} />
        {errors.description && <div className="field-error">{errors.description}</div>}
      </div>

      {!lite && (
        <div className="two-col">
          <div className="field">
            <label htmlFor="pp">السعر</label>
            <input id="pp" className="input" inputMode="decimal" value={v.price} onChange={set('price')} aria-invalid={Boolean(errors.price)} />
            {errors.price && <div className="field-error">{errors.price}</div>}
          </div>
          <div className="field">
            <label htmlFor="pa">الكمية</label>
            <input id="pa" className="input" inputMode="numeric" value={v.amount} onChange={set('amount')} aria-invalid={Boolean(errors.amount)} />
            {errors.amount && <div className="field-error">{errors.amount}</div>}
          </div>
        </div>
      )}

      {children}

      <button className="btn btn-primary btn-block" disabled={busy || loadingImg}>
        {busy ? <span className="spinner" /> : submitLabel}
      </button>
    </form>
  )
}
