import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { useSession } from '../lib/session';

/** Top bar for pages anyone can open: brand on the left, sign-in actions on the right. */
export function PublicHeader({ sections }: { sections?: boolean }) {
  const { user } = useSession();
  return (
    <header className="lp-nav">
      <Link to={ROUTES.home} className="lp-brand">
        <img src="/logo.svg" alt="" className="brand-logo" />
        Event Workspace
      </Link>
      {sections && (
        <nav className="lp-nav__links" aria-label="Page sections">
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
        </nav>
      )}
      <div className="lp-nav__acts">
        {user ? (
          <Link to={ROUTES.home} className="btn btn-primary lp-sm">Open my events</Link>
        ) : (
          <>
            <Link to={ROUTES.login} className="btn btn-ghost lp-sm">Log in</Link>
            <Link to={ROUTES.signup} className="btn btn-primary lp-sm">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
