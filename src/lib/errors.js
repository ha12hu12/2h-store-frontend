export class ApiError extends Error {
  constructor(status, detail, extra = {}) {
    super(typeof detail === 'string' ? detail : `HTTP ${status}`)
    this.status = status // 0 = ما وصلنا للسيرفر (نت مقطوع)
    this.detail = detail
    Object.assign(this, extra)
  }
  get isNetwork() {
    return this.status === 0
  }
}

// رسائل الباك إند إنجليزي؛ نحوّلها لعربي يفهمه أي مستخدم
const MAP = [
  [/there is no user with/i, 'ما لقينا حساب بهذا الاسم.'],
  [/could not validate credentials/i, 'كلمة المرور غلط.'],
  [/recaptcha/i, 'فشل التحقق من أنك مو روبوت. جرّب مرة ثانية.'],
  [/already exist/i, 'اسم المستخدم محجوز، اختر اسم ثاني.'],
  [/product is out/i, 'المنتج خلص.'],
  [/enough cash to buy/i, 'رصيدك ما يكفي لشراء هذا المنتج.'],
  [/enough cash to put in pledge/i, 'رصيدك ما يكفي لدفع حصتك.'],
  [/pledge amount exceeds/i, 'القَطّة اكتملت أو حصتك أكبر من المتبقي.'],
  [/not part of (the )?pledge/i, 'انت مو من المشاركين في هذي القَطّة.'],
  [/not a pledge product/i, 'هذا المنتج مو قَطّة.'],
  [/incorrect current password/i, 'كلمة المرور الحالية غلط.'],
  [/deleted but the id is still synced/i, 'هذي المحاولة انتهت لأن المنتج انحذف. أضفه من جديد.'],
  [/product not found|there is no product|order not found/i, 'المنتج مو موجود (يمكن انحذف).'],
  [/cart not found/i, 'العملية مو موجودة.'],
  [/cannot update this product|cannot delete this cart|not allowed/i, 'ما عندك صلاحية لهذي العملية.'],
]

export function friendly(err) {
  if (!err) return 'صار خطأ غير متوقع.'
  if (err.isNetwork) return 'ما فيه اتصال بالإنترنت.'
  if (err.status === 429) return 'طلبات كثيرة بسرعة. انتظر شوي وجرّب مرة ثانية.'
  if (err.status === 401) return 'انتهت جلستك، سجّل دخول من جديد.'
  if (err.status === 422) return 'فيه معلومة غير صحيحة في اللي كتبته. راجعها وجرّب مرة ثانية.'
  if (err.status >= 500) return 'فيه مشكلة في السيرفر. جرّب بعد شوي.'
  const d = typeof err.detail === 'string' ? err.detail : ''
  for (const [re, msg] of MAP) if (re.test(d)) return msg
  return 'تعذّرت العملية. جرّب مرة ثانية.'
}
