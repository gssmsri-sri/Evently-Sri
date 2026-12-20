import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { formatDeadline, formatWhen, TINT, type EventType } from '../../lib/model';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../lib/session';
import { ReplyCard } from '../../components/ReplyCard';
import { ConflictNotice } from '../../components/ConflictNotice';
import { loadMyCommitments, overlapping, type Commitment } from '../../lib/overlap';
import type { PartyReply } from '../../lib/workspace';
import { Splash } from '../../components/Skeleton';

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
  ask_party_size?: boolean;
  max_extra_guests?: number | null;
  /** The host's first name. */
  host_name?: string | null;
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
  const [mine, setMine] = useState<Commitment[]>([]);

  // Signed-in guests are told if this event overlaps another one of theirs.
  useEffect(() => {
    if (!user) return;
    let active = true;
    void loadMyCommitments(user.id).then((c) => active && setMine(c));
    return () => { active = false; };
  }, [user]);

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
    return <Splash message="Opening your invitation" />;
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
  const send = async (value: Reply, party?: PartyReply): Promise<string | null> => {
    if (!supabase || !first) return 'This invitation cannot be answered right now.';
    setBusy(true);
    const joined = await supabase.rpc('accept_invitation', { p_token: token });
    if (joined.error) {
      setBusy(false);
      return joined.error.message;
    }
    const saved = await supabase.rpc('respond_rsvp', {
      p_function: first.id,
      p_status: value,
      p_guest_count: party?.guests ?? 0,
      p_adults: party?.adults ?? null,
      p_kids: party?.kids ?? null,
    });
    setBusy(false);
    if (saved.error) return saved.error.message;
    setReply(value);
    return null;
  };
  const conflicts = first
    ? overlapping(first.starts_at, first.ends_at, mine.filter((c) => !(c.title === invitation.title && c.startsAt === first.starts_at)))
    : [];

  const mapLink = (f: InvitationFunction) =>
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${f.venue_name ?? ''} ${f.address ?? ''}`)}`;

  return (
    <div className="center-page">
      <div className="auth-card">
        <section className={`hero ${TINT[invitation.type] ?? 'tint-rose'}`} style={{ border: '1px solid var(--line)', textAlign: 'center' }}>
          <p className="small muted">{cancelled ? 'Cancelled' : postponed ? 'Postponed' : invitation.host_name ? `${invitation.host_name} invited you` : 'You are invited'}</p>
          <h1>{invitation.title}</h1>
          {(invitation.functions ?? []).map((f) => (
            <div key={f.id} style={{ display: 'grid', gap: '0.25rem', marginTop: '0.5rem' }}>
              {f.title && f.title.trim().toLowerCase() !== invitation.title.trim().toLowerCase() && <strong>{f.title}</strong>}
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
          <section className="card stack notice-orange">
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
            {invitation.rsvp_deadline && <p className="small muted">Reply by {formatDeadline(invitation.rsvp_deadline)}.</p>}
            {!user ? (
              <>
                <p>You can see the details above without an account. To reply, sign in or create a free account. You will come back to this page afterwards.</p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Link className="btn btn-primary" style={{ flex: '1 1 10rem' }} to={ROUTES.login} state={{ from: ROUTES.invitation(token) }}>
                    Sign in to reply
                  </Link>
                  <Link className="btn btn-primary" style={{ flex: '1 1 10rem' }} to={ROUTES.signup} state={{ from: ROUTES.invitation(token) }}>
                    Create an account
                  </Link>
                </div>
              </>
            ) : (
              <>
                <ReplyCard
                  current={reply}
                  askParty={invitation.ask_party_size === true}
                  maxExtra={invitation.max_extra_guests ?? null}
                  disabled={busy || !first}
                  onSubmit={send}
                />
                <ConflictNotice conflicts={conflicts} />
                {reply && <p role="status">{LABELS[reply]}</p>}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
