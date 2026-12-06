import { Link } from 'react-router-dom'
import mark from '../assets/brand/mark.png'
import word from '../assets/brand/wordmark.png'

// العلامة والكلمة من الشعار نفسه، ونلوّنهم بالـ CSS حسب الثيم
export default function Brand() {
  return (
    <Link to="/" className="brand" aria-label="2h-store — الرئيسية">
      <span className="brand-mark" style={{ '--m': `url(${mark})` }} aria-hidden="true" />
      <span className="brand-word" style={{ '--m': `url(${word})` }} aria-hidden="true" />
    </Link>
  )
}
