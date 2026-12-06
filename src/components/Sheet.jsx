import { useEffect, useRef } from 'react'

// نافذة سفلية فوق <dialog> الأصلي: يعطينا قفل التركيز وزر Esc وإغلاق الخلفية بدون كود إضافي
export default function Sheet({ open, onClose, label, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-label={label}
      onClose={() => onClose?.()}
      onClick={(e) => {
        if (e.target === ref.current) onClose?.()
      }}
    >
      {open && (
        <div className="sheet-body">
          <div className="sheet-grab" aria-hidden="true" />
          {children}
        </div>
      )}
    </dialog>
  )
}
