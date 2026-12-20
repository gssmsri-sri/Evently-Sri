import { Link, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session';
import { ROUTES } from '../app/routes';
import { COMPANY_NAME } from '../lib/legal';

/** Footer on every screen: links to the legal pages and the copyright line. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  const { user, ready } = useSession();
  const { pathname } = useLocation();
  // The landing page has its own footer.
  if (!user && pathname === ROUTES.home && ready) return null;
  return (
    <footer className="site-footer">
      <nav aria-label="Legal" className="site-footer__links">
        <Link to={ROUTES.privacy}>Privacy notice</Link>
        <Link to={ROUTES.terms}>Terms</Link>
      </nav>
      <p className="small muted">© {year} {COMPANY_NAME}. All rights reserved.</p>
    </footer>
  );
}
