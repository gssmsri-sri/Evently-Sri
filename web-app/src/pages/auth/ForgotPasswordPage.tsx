import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { useSession } from '../../lib/session';

/** Asks for an email address and sends a reset link. The reply is the same whether or not an account exists. */
export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useSession();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    setError('');
    setBusy(true);
    const err = await requestPasswordReset(email.trim());
    setBusy(false);
    if (err) return setError(err);
    setSent(true);
  };

  return (
    <div className="center-page">
      <div className="auth-card">
        <div style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: '0.5rem' }}>
          <img src="/logo.svg" alt="" style={{ width: '3rem', height: '3rem' }} />
          <h1>Reset your password</h1>
          <p className="muted">Enter your email and we will send you a link to choose a new password.</p>
        </div>
        <section className="card">
          {sent ? (
            <div className="stack" role="status">
              <h2>Check your email</h2>
              <p>If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. The link works once and expires after a short time.</p>
              <Link to={ROUTES.login} className="btn btn-primary btn-block" style={{ textAlign: 'center' }}>Back to sign in</Link>
            </div>
          ) : (
            <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
              <label className="field">
                Email
                <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </label>
              {error && <p className="field-error" role="alert">{error}</p>}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            </form>
          )}
        </section>
        <p className="small muted" style={{ textAlign: 'center' }}>
          <Link to={ROUTES.login}>Back to sign in</Link>
        </p>
      </div>
    </div>
  );
}
