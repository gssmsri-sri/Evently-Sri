import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { findOrCreateUser } from '../store/actions';
import { CODE_MINUTES, checkCode, isValidContact, normaliseContact } from '../store/rules';
import { Button, Card, Field, PageHeader } from '../components/ui';

const DEMO_CODE = '123456';

/** S01 and AUTH-1: passwordless sign-in. No code is really sent. */
export function Login() {
  const { state, update } = useStore();
  const navigate = useNavigate();
  const { state: nav } = useLocation() as { state: { from?: string } | null };
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState<{ code: string; sentAt: number; wrongTries: number }>();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const known = state.users.find((u) => normaliseContact(u.contact) === normaliseContact(contact));
  const locked = !!error && !!sent && sent.wrongTries >= 5;

  const send = () => {
    if (!isValidContact(contact)) return setError('Enter a valid email or phone number.');
    setSent({ code: DEMO_CODE, sentAt: Date.now(), wrongTries: 0 });
    setCode('');
    setError('');
  };

  const verify = () => {
    // Asked before the code is checked, so a missing name does not use up a try.
    if (!known && !name.trim()) return setError('Add your name.');
    const result = checkCode(sent!, code, Date.now());
    if (result === 'expired') return setError('That code has expired. Send a new code.');
    if (result !== 'ok') {
      setSent({ ...sent!, wrongTries: sent!.wrongTries + 1 });
      return setError(result === 'locked' ? 'Too many wrong tries. Send a new code.' : 'That code is wrong. Check it and try again.');
    }
    update((d) => {
      d.currentUserId = findOrCreateUser(d, name, contact);
      d.signedOut = false;
    });
    navigate(nav?.from ?? '/', { replace: true });
  };

  return (
    <div className="m-3 space-y-4 rounded-[2rem] bg-linear-to-b from-orange-300 to-pink-500 px-4 pb-4 pt-10">
      <div className="text-center">
        <p className="mx-auto mb-4 flex size-24 items-center justify-center rounded-full bg-white/80 text-5xl" aria-hidden>🎉</p>
        {/* A solid panel keeps the heading readable on the light gradient. */}
        <div className="rounded-3xl bg-white/85 px-3 py-3">
          <h1 className="text-2xl font-bold">Event Workspace</h1>
          <p className="text-muted">Plan, coordinate, communicate and remember.</p>
        </div>
      </div>
      <Card>
        <form
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (sent) verify();
            else send();
          }}
        >
          <Field label="Phone or email" error={sent ? undefined : error || undefined}>
            <input autoComplete="username" value={contact} readOnly={!!sent} onChange={(e) => setContact(e.target.value)} />
          </Field>
          {!sent ? (
            <>
              <Button type="submit" className="w-full">Send code</Button>
              <p className="text-sm text-muted">Demo organiser: +91 90000 10000</p>
            </>
          ) : (
            <>
              {!known && (
                <Field label="Your name">
                  <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
              )}
              <Field label="Verification code" error={error || undefined}>
                <input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
              </Field>
              <p className="text-sm text-muted">Prototype: no code is sent. Use {DEMO_CODE}. It expires in {CODE_MINUTES} minutes.</p>
              <Button type="submit" className="w-full" disabled={locked}>Sign in</Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={send}>Send new code</Button>
                <Button variant="secondary" onClick={() => { setSent(undefined); setError(''); }}>Change contact</Button>
              </div>
            </>
          )}
        </form>
      </Card>
      <p className="text-center">
        <Link to="/privacy" className="inline-block min-h-11 rounded-full bg-white/85 px-5 py-2 underline">Privacy</Link>
      </p>
    </div>
  );
}

export function Privacy() {
  return (
    <>
      <PageHeader title="Privacy" back />
      <div className="space-y-3 px-4">
        <p>This is a prototype, not a released service. What you type stays in this browser, and nothing is sent to a server.</p>
        <p>Use sample details only. Reset the demo data to clear them.</p>
        <p className="text-muted">A reviewed privacy policy and terms are required before the first release (PRV-5).</p>
      </div>
    </>
  );
}
