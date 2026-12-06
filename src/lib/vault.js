import { get, set, createStore } from 'idb-keyval'

/* كلمة المرور اللي تنكتب بدون نت لازم تنتظر في الجهاز لين يرجع النت.
   ما نخزنها نص صريح: نشفّرها بمفتاح AES غير قابل للتصدير ويبقى داخل المتصفح.
   (حماية إضافية: لو أحد شاف ملفات المتصفح ما يلقى الباسوورد مكتوب) */
const store = createStore('2h-store-vault', 'kv')
let keyPromise

function getKey() {
  keyPromise ??= (async () => {
    let key = await get('k', store)
    if (!key) {
      key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
      await set('k', key, store)
    }
    return key
  })()
  return keyPromise
}

export const vaultAvailable = () => typeof crypto !== 'undefined' && !!crypto.subtle

export async function seal(obj) {
  const key = await getKey()
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)))
  return { iv, data }
}

export async function unseal(box) {
  const key = await getKey()
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, key, box.data)
  return JSON.parse(new TextDecoder().decode(plain))
}
