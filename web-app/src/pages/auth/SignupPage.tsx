import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { useSession } from '../../lib/session';

/** S02: create an account with name, email and password. Then you can create events. */
export default function SignupPage() {
  const { user, ready, signUp } = useSession();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  if (!ready) return <p className="muted center-page">Loading…</p>;
  if (user) return <Navigate to={ROUTES.home} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (password.length < 6) return setError('Use at least 6 characters for the password.');
    if (password !== confirm) return setError('The two passwords do not match.');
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
    navigate(ROUTES.home, { replace: true });
  };

  return (
    <div className="center-page">
      <div className="auth-card">
        <div style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: '0.5rem' }}>
          <img src="/logo.svg" alt="" style={{ width: '3rem', height: '3rem' }} />
          <h1>Create your account</h1>
          <p className="muted">Sign up to plan events and invite your friends.</p>
        </div>

        <section className="card">
          {checkEmail ? (
            <div className="stack" role="status">
              <h2>Check your email</h2>
              <p>We sent a confirmation link to <strong>{email.trim()}</strong>. Open it, then sign in.</p>
              <Link to={ROUTES.login} className="btn btn-primary btn-block" style={{ textAlign: 'center' }}>Go to sign in</Link>
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
              <label className="field">
                Your name
                <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Asha Menon" maxLength={80} />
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
                <span className="small muted">At least 6 characters.</span>
              </label>
              <label className="field">
                Confirm password
                <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
              {error && <p className="field-error" role="alert">{error}</p>}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Creating account…' : 'Create account'}
              </button>
            </form>
          )}
        </section>

        <p className="small muted" style={{ textAlign: 'center' }}>
          Already have an account? <Link to={ROUTES.login}>Sign in</Link>
        </p>
        <p className="small muted" style={{ textAlign: 'center' }}>
          By continuing you agree to the <a href={ROUTES.privacy}>privacy notice</a>.
        </p>
      </div>
    </div>
  );
}
