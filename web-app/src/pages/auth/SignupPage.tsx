import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { useSession } from '../../lib/session';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '../../lib/password';
import { Splash } from '../../components/Skeleton';
import { AuthLogo } from '../../components/AuthLogo';

/** S02: create an account with name, email and password. Then you can create events. */
export default function SignupPage() {
  const { user, ready, signUp } = useSession();
  const navigate = useNavigate();
  // Opened from an invitation: go back there after signing up.
  const from = (useLocation().state as { from?: string } | null)?.from ?? ROUTES.home;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [agreed, setAgreed] = useState(false);

  if (!ready) return <Splash />;
  if (user) return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    const weak = passwordProblem(password);
    if (weak) return setError(weak);
    if (password !== confirm) return setError('The two passwords do not match.');
    if (!agreed) return setError('Agree to the terms and the privacy notice to create an account.');
    setError('');
    setBusy(true);
    const r = await signUp(name.trim(), email.trim(), password);
    setBusy(false);
    if (r.error) {
      setError(/already registered/i.test(r.error) ? 'An account with this email already exists. Sign in instead.' : r.error);
      return;
    }
    if (r.needsConfirmation) {
      setCheckEmail(true);
      return;
    }
    navigate(from, { replace: true });
  };

  return (
    <div className="center-page">
      <div className="auth-card">
        <div style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: '0.5rem' }}>
          <AuthLogo />
          <h1>Create your account</h1>
          <p className="muted">Sign up to plan events and invite your friends.</p>
        </div>

        <section className="card">
          {checkEmail ? (
            <div className="stack" role="status">
              <h2>Check your email</h2>
              <p>We sent a confirmation link to <strong>{email.trim()}</strong>. Open it, then sign in.</p>
              <Link to={ROUTES.login} state={{ from }} className="btn btn-primary btn-block" style={{ textAlign: 'center' }}>Go to sign in</Link>
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
              <label className="field">
                Your name
                <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Maha Lakshmi" maxLength={80} />
              </label>
              <label className="field">
                Email
                <input
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
              <label className="field">
                Password
                <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <span className="small muted">At least {MIN_PASSWORD_LENGTH} characters, with letters and numbers.</span>
              </label>
              <label className="field">
                Confirm password
                <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
              <label style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ width: '1.25rem', height: '1.25rem', marginTop: '0.125rem' }} />
                <span className="small">I agree to the <Link to={ROUTES.terms} target="_blank">terms</Link> and the <Link to={ROUTES.privacy} target="_blank">privacy notice</Link>.</span>
              </label>
              {error && <p className="field-error" role="alert">{error}</p>}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Creating account…' : 'Create account'}
              </button>
            </form>
          )}
        </section>

        <p className="small muted" style={{ textAlign: 'center' }}>
          Already have an account? <Link to={ROUTES.login} state={{ from }}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}
