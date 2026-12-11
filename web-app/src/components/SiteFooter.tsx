import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { COMPANY_NAME } from '../lib/legal';

/** Footer on every screen: links to the legal pages and the copyright line. */
export function SiteFooter() {
  const year = new Date().getFullYear();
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
