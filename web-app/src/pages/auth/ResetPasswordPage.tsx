import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { useSession } from '../../lib/session';
import { MIN_PASSWORD_LENGTH, passwordProblem } from '../../lib/password';
import { Splash } from '../../components/Skeleton';
import { AuthLogo } from '../../components/AuthLogo';

/**
 * Opened from the reset email. Supabase signs the person in with the link, so a session means the
 * link was valid. Without a session the link is missing, used or expired.
 */
export default function ResetPasswordPage() {
  const { user, ready, updatePassword } = useSession();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (!ready) return <Splash />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const weak = passwordProblem(password);
    if (weak) return setError(weak);
    if (password !== confirm) return setError('The two passwords do not match.');
    setError('');
    setBusy(true);
    const err = await updatePassword(password);
    setBusy(false);
    if (err) return setError(err);
    setDone(true);
    setTimeout(() => navigate(ROUTES.home, { replace: true }), 1500);
  };

  return (
    <div className="center-page">
      <div className="auth-card">
        <div style={{ textAlign: 'center', display: 'grid', justifyItems: 'center', gap: '0.5rem' }}>
          <AuthLogo />
          <h1>Choose a new password</h1>
        </div>
        <section className="card">
          {!user ? (
            <div className="stack" role="alert">
              <h2>This link is not valid</h2>
              <p>The reset link may have been used already or has expired. Ask for a new one.</p>
              <Link to={ROUTES.forgotPassword} className="btn btn-primary btn-block" style={{ textAlign: 'center' }}>Send a new link</Link>
            </div>
          ) : done ? (
            <p role="status">Your password is changed. Taking you to your events…</p>
          ) : (
            <form onSubmit={submit} style={{ display: 'grid', gap: '1rem' }}>
              <label className="field">
                New password
                <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <span className="small muted">At least {MIN_PASSWORD_LENGTH} characters, with letters and numbers.</span>
              </label>
              <label className="field">
                Confirm new password
                <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </label>
              {error && <p className="field-error" role="alert">{error}</p>}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
