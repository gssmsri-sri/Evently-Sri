import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { EmptyState } from '../components/EmptyState';

export function NotFoundInline() {
  return (
    <EmptyState icon="search" tint="peach" title="We could not find that" text="It may have been deleted, or the link is wrong."
      action={<Link to={ROUTES.home} className="btn btn-primary">Go to Home</Link>} />
  );
}

export default function NotFoundPage() {
  return (
    <EmptyState icon="search" tint="peach" title="Page not found" text="Check the address, or go back to Home."
      action={<Link to={ROUTES.home} className="btn btn-primary">Go to Home</Link>} />
  );
}
