import { money } from './format'

// نص التحذير: عنوان كبير ثم نقاط قصيرة تنفهم من أول قراءة
const AFTER = 'ستتم العملية أول ما يرجع الإنترنت وأنت فاتح التطبيق.'

export const OFFLINE_COPY = {
  'product.create': {
    title: 'انت تضيف المنتج بدون نت!',
    cta: 'فهمت، انشر المنتج',
    points: ['لن ينضاف المنتج حتى يرجع الإنترنت.', AFTER],
  },
  'product.delete': {
    title: 'انت تحذف المنتج بدون نت!',
    cta: 'فهمت، احذف المنتج',
    points: ['لن يُحذف المنتج حتى يرجع الإنترنت.', 'سيبقى ظاهرًا للجميع إلى ذلك الحين.', AFTER],
  },
  'product.update': {
    title: 'انت تعدّل المنتج بدون نت!',
    cta: 'فهمت، عدّل المنتج',
    points: ['لن يتغير المنتج حتى يرجع الإنترنت.', 'سيظهر للجميع كما هو الآن إلى ذلك الحين.', AFTER],
  },
  'cart.buy': {
    title: 'انت تشتري المنتج بدون نت!',
    cta: 'فهمت، اشتر',
    points: ['لن تتم عملية الشراء حتى يرجع الإنترنت.', 'لو خلصت كمية المنتج قبل ما يرجع الاتصال، ستُلغى العملية ولن يتم الشراء.', AFTER],
  },
  'cart.cancel': {
    title: 'انت تحذف الشراء بدون نت!',
    cta: 'فهمت، احذف الشراء',
    points: ['لن يُحذف الشراء ولن يرجع لك المبلغ حتى يرجع الإنترنت.', AFTER],
  },
  'user.money': {
    title: 'انت تعدّل رصيدك بدون نت!',
    cta: 'فهمت، عدّل الرصيد',
    points: ['لن يتغير رصيدك حتى يرجع الإنترنت.', AFTER],
  },
  'user.username': {
    title: 'انت تغيّر اسمك بدون نت!',
    cta: 'فهمت، غيّر الاسم',
    points: ['لن يتغير الاسم حتى يرجع الإنترنت.', 'سيظهر اسمك للمستخدمين كما هو الآن إلى ذلك الحين.', AFTER],
  },
  'user.password': {
    title: 'انت تغيّر كلمة المرور بدون نت!',
    cta: 'فهمت، غيّر كلمة المرور',
    points: ['لن تتغير كلمة المرور حتى يرجع الإنترنت.', 'تبقى كلمة المرور القديمة هي الشغالة إلى ذلك الحين.', AFTER],
  },
}

// النص اللي نكتبه على أي شيء معلّق (بلون مختلف)
export const PENDING_TEXT = 'بدون نت — لن تتم حتى يرجع الإنترنت'

export const TYPE_LABEL = {
  'product.create': 'إضافة منتج',
  'product.delete': 'حذف منتج',
  'product.update': 'تعديل منتج',
  'cart.buy': 'شراء منتج',
  'cart.cancel': 'حذف شراء',
  'user.money': 'تعديل الرصيد',
  'user.username': 'تغيير الاسم',
  'user.password': 'تغيير كلمة المرور',
}

const FIELD = { product_name: 'الاسم', description: 'الوصف', amount: 'الكمية', price: 'السعر', image_url: 'الصورة' }

export function describe(item) {
  const p = item.payload || {}
  const m = item.meta || {}
  const name = m.name ? `«${m.name}»` : ''
  switch (item.type) {
    case 'product.create':
      return { title: `إضافة «${p.product_name}»`, sub: `${money(p.price)} • الكمية ${p.amount}` }
    case 'product.delete':
      return { title: `حذف ${name}`, sub: '' }
    case 'product.update':
      return { title: `تعديل ${name}`, sub: `التعديل: ${Object.keys(p.changes || {}).map((k) => FIELD[k] || k).join('، ')}` }
    case 'cart.buy':
      return { title: `شراء ${name}`, sub: m.price != null ? money(m.price) : '' }
    case 'cart.cancel':
      return { title: `حذف شراء ${name}`, sub: 'بيرجع لك المبلغ' }
    case 'user.money':
      return { title: 'تعديل الرصيد', sub: `الرصيد الجديد: ${money(p.money)}` }
    case 'user.username':
      return { title: 'تغيير الاسم', sub: `الاسم الجديد: ${p.username}` }
    case 'user.password':
      return { title: 'تغيير كلمة المرور', sub: '' }
    default:
      return { title: item.type, sub: '' }
  }
}

export function doneText(item) {
  const m = item.meta || {}
  const name = m.name ? `«${m.name}»` : ''
  return (
    {
      'product.create': `تم نشر ${name}`,
      'product.delete': `تم حذف ${name}`,
      'product.update': `تم تعديل ${name}`,
      'cart.buy': `تم شراء ${name}`,
      'cart.cancel': `تم حذف شراء ${name}`,
      'user.money': 'تم تعديل رصيدك',
      'user.username': 'تم تغيير اسمك',
      'user.password': 'تم تغيير كلمة المرور',
    }[item.type] || 'تمت العملية'
  )
}
