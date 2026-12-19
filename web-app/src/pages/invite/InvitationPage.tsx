import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { formatWhen, TINT, type EventType } from '../../lib/model';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';

type Reply = 'accepted' | 'maybe' | 'declined';

interface InvitationFunction {
  id: string;
  title: string | null;
  starts_at: string;
  ends_at: string | null;
  venue_name: string | null;
  address: string | null;
}

/** What get_invitation returns for a valid token. It needs no sign-in. */
interface Invitation {
  title: string;
  type: EventType;
  status: string;
  cancel_message: string | null;
  rsvp_deadline: string | null;
  functions: InvitationFunction[] | null;
}

const LABELS: Record<Reply, string> = {
  accepted: 'You said yes. See you there!',
  maybe: 'You said maybe.',
  declined: 'You declined.',
};

/**
 * S06: public invitation page, opened from a link. The event details come from the database
 * for this token. Signed-in people can reply; the reply is saved.
 */
export default function InvitationPage() {
  const { token = '' } = useParams();
  const { user, ready } = useSession();
  // undefined while loading, null when the link is not valid
  const [invitation, setInvitation] = useState<Invitation | null | undefined>(undefined);
  const [reply, setReply] = useState<Reply | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setInvitation(null);
      return;
    }
    let active = true;
    supabase.rpc('get_invitation', { p_token: token }).then(({ data, error: e }) => {
      if (!active) return;
      setInvitation(e || !data ? null : (data as Invitation));
    });
    return () => {
      active = false;
    };
  }, [token]);

  if (invitation === undefined || !ready) {
    return <div className="center-page"><p className="muted">Loading the invitation…</p></div>;
  }
  if (invitation === null) {
    return (
      <div className="center-page">
        <section className="card stack auth-card">
          <h1>This invitation is not valid</h1>
          <p className="muted">The link may be out of date. Ask the host to send a new one.</p>
        </section>
      </div>
    );
  }

  const first = invitation.functions?.[0];
  const cancelled = invitation.status === 'cancelled';
  const postponed = invitation.status === 'postponed';

  // Accepting joins the event; the reply is then saved against its first function.
  const send = async (value: Reply) => {
    if (!supabase || !first) return;
    setBusy(true);
    setError('');
    const joined = await supabase.rpc('accept_invitation', { p_token: token });
    if (joined.error) {
      setBusy(false);
      setError(joined.error.message);
      return;
    }
    const saved = await supabase.rpc('respond_rsvp', { p_function: first.id, p_status: value, p_guest_count: null });
    setBusy(false);
    if (saved.error) {
      setError(saved.error.message);
      return;
    }
    setReply(value);
  };

  const mapLink = (f: InvitationFunction) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${f.venue_name ?? ''} ${f.address ?? ''}`)}`;

  return (
    <div className="center-page">
      <div className="auth-card">
        <section className={`hero ${TINT[invitation.type] ?? 'tint-rose'}`} style={{ border: '1px solid var(--line)', textAlign: 'center' }}>
          <p className="small muted">{cancelled ? 'Cancelled' : postponed ? 'Postponed' : 'You are invited'}</p>
          <h1>{invitation.title}</h1>
          {(invitation.functions ?? []).map((f) => (
            <div key={f.id} style={{ display: 'grid', gap: '0.25rem', marginTop: '0.5rem' }}>
              {f.title && <strong>{f.title}</strong>}
              <p>{formatWhen(f.starts_at)}</p>
              {(f.venue_name || f.address) && (
                <p>
                  {[f.venue_name, f.address].filter(Boolean).join(', ')}{' '}
                  <a href={mapLink(f)} target="_blank" rel="noreferrer">Open map</a>
                </p>
              )}
            </div>
          ))}
        </section>

        {postponed && (
          <section className="card stack">
            <p role="status">This event has been postponed. The host will share a new date. You can still reply now.</p>
          </section>
        )}

        {cancelled && (
          <section className="card stack">
            <p role="status">This event has been cancelled.{invitation.cancel_message ? ` ${invitation.cancel_message}` : ''}</p>
          </section>
        )}

        {!cancelled && (
          <section className="card stack" aria-labelledby="rsvp-h">
            <h2 id="rsvp-h">Will you come?</h2>
            {!user ? (
              <>
                <p>Sign in to reply. Use the email or phone this invitation was sent to.</p>
                <Link className="btn btn-primary" style={{ justifySelf: 'start' }} to={ROUTES.login} state={{ from: ROUTES.invitation(token) }}>
                  Sign in to reply
                </Link>
              </>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
                  {(['accepted', 'maybe', 'declined'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={reply === value}
                      className={`btn ${reply === value ? 'btn-primary' : 'btn-secondary'}`}
                      disabled={busy || !first}
                      onClick={() => void send(value)}
                    >
                      {value === 'accepted' ? 'Accept' : value === 'maybe' ? 'Maybe' : 'Decline'}
                    </button>
                  ))}
                </div>
                {error && <p className="field-error" role="alert">{error}</p>}
                {reply && <p role="status">{LABELS[reply]}</p>}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
