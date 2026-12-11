import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';

export function NotFoundInline() {
  return (
    <section className="empty card">
      <h2>We could not find that</h2>
      <p style={{ margin: '0.5rem 0 1rem' }}>It may have been deleted, or the link is wrong.</p>
      <Link to={ROUTES.home} className="btn btn-primary">Go to Home</Link>
    </section>
  );
}

export default function NotFoundPage() {
  return (
    <section className="empty card">
      <h1>Page not found</h1>
      <p style={{ margin: '0.5rem 0 1rem' }}>Check the address, or go back to Home.</p>
      <Link to={ROUTES.home} className="btn btn-primary">Go to Home</Link>
    </section>
  );
}
