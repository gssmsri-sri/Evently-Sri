import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';

/** The logo on sign-in and sign-up screens. Tapping it goes to the landing page. */
export function AuthLogo() {
  return (
    <Link to={ROUTES.home} className="auth-logo" aria-label="Event Workspace home">
      <img src="/logo.svg" alt="" style={{ width: '3rem', height: '3rem' }} />
    </Link>
  );
}
