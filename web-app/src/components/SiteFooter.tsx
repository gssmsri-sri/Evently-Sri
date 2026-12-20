import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { COMPANY_NAME } from '../lib/legal';
import { useSession } from '../lib/session';

/** One footer for every screen: brand, links and the copyright line. */
export function SiteFooter() {
  const year = new Date().getFullYear();
  const { user } = useSession();
  return (
    <footer className={`site-footer${user ? ' site-footer--with-nav' : ''}`}>
      <div className="site-footer__top">
        <Link to={ROUTES.home} className="site-footer__brand">
          <img src="/logo.svg" alt="" className="brand-logo" />
          Event Workspace
        </Link>
      </div>
      <nav aria-label="Footer" className="site-footer__links">
        {!user && <Link to={ROUTES.login}>Log in</Link>}
        {!user && <Link to={ROUTES.signup}>Sign up</Link>}
        <Link to={ROUTES.privacy}>Privacy notice</Link>
        <Link to={ROUTES.terms}>Terms</Link>
      </nav>
      <small>© {year} {COMPANY_NAME}. All rights reserved.</small>
    </footer>
  );
}
