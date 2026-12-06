async function decode(file) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file)
    } catch {
      /* نكمل بالطريقة الثانية */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

// نصغّر الصورة ونحوّلها لنص (data URL) حجمه حوالي 70KB: تنحفظ مع المنتج حتى بدون نت
export async function compressImage(file, { max = 720, targetBytes = 70 * 1024 } = {}) {
  const bmp = await decode(file)
  const w = bmp.width || bmp.naturalWidth
  const h = bmp.height || bmp.naturalHeight
  let scale = Math.min(1, max / Math.max(w, h))
  let quality = 0.78
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  let out = ''
  for (let i = 0; i < 7; i++) {
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    out = canvas.toDataURL('image/jpeg', quality)
    if (out.length * 0.75 <= targetBytes) break
    if (quality > 0.52) quality -= 0.08
    else scale *= 0.85
  }
  bmp.close?.()
  return out
}
