import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../../lib/session';
import { ROUTES } from '../../app/routes';
import { Splash } from '../../components/Skeleton';
import { AuthLogo } from '../../components/AuthLogo';

/** S01: sign in with email and password (Supabase Auth). */
export default function LoginPage() {
  const { user, ready, signIn } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? ROUTES.home;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!ready) return <Splash />;
  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    setError('');
    setBusy(true);
    const err = await signIn(email.trim(), password);
    setBusy(false);
    if (err) {
      setError(err === 'Invalid login credentials' ? 'That email or password is not right.' : err);
      return;
    }
    navigate(from, { replace: true });
  };

  return (
    <div className="center-page">
      <div className="auth-card">
        <div style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: '0.5rem' }}>
          <AuthLogo />
          <h1>Welcome to Event Workspace</h1>
          <p className="muted">Plan, coordinate and remember your events in one place.</p>
        </div>

        <section className="card">
          <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
            <label className="field">
              Email
              <input
                type="email"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label className="field">
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && <p className="field-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <p className="small" style={{ textAlign: 'center', margin: 0 }}>
              <Link to={ROUTES.forgotPassword}>Forgot your password?</Link>
            </p>
          </form>
        </section>

        <p className="small muted" style={{ textAlign: 'center' }}>
          New here? <Link to={ROUTES.signup}>Create an account</Link>
        </p>
        <p className="small muted" style={{ textAlign: 'center' }}>
          By continuing you agree to the <a href={ROUTES.terms}>terms</a> and the <a href={ROUTES.privacy}>privacy notice</a>.
        </p>
      </div>
    </div>
  );
}
