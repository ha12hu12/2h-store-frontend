import { Link } from 'react-router-dom'
import { EmptyState } from '../components/ui'

export default function NotFound() {
  return <EmptyState title="الصفحة مو موجودة" body="يمكن الرابط غلط أو انحذفت الصفحة." action={<Link to="/" className="btn btn-primary">رجوع للرئيسية</Link>} />
}
