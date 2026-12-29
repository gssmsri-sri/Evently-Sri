import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { AVATAR_TINTS, byName, initials, type MemberRole, type Rsvp } from '../../lib/model';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';
import { partyText, partyTotals } from '../../lib/party';

const GROUPS: { rsvp: Rsvp; label: string; chip: string }[] = [
  { rsvp: 'accepted', label: 'Yes', chip: 'chip-green' },
  { rsvp: 'maybe', label: 'Maybe', chip: 'chip-amber' },
  { rsvp: 'pending', label: 'No reply yet', chip: '' },
  { rsvp: 'declined', label: 'Declined', chip: 'chip-red' },
];

/** What the database said about a reminder, in words for the host. */
const REMINDER_MESSAGE: Record<string, string> = {
  sent: 'Reminder sent',
  reminded_today: 'Already reminded today',
  no_contact: 'No email or account to reach this guest',
  already_replied: 'Already replied',
};

interface Row {
  key: string; // event_members id
  name: string;
  role: MemberRole;
  rsvp: Rsvp;
  userId?: string; // only for people with an account
  invitee?: boolean; // guest without an account
  named?: boolean; // invitees: whether an admin or the inviter has given a name
  contact?: string; // invitees: email or phone, for admins only
  party?: string; // for example "2 adults, 2 kids"; shown to admins and coordinators only
}

/** Admins can add or change the name of a guest who has no account. */
function InviteeName({ memberId, name, save }: { memberId: string; name: string; save: (memberId: string, name: string) => Promise<string | null> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!editing) {
    return (
      <button type="button" className="btn btn-secondary" style={{ minHeight: '2rem' }} onClick={() => { setValue(name); setEditing(true); }}>
        {name ? 'Edit name' : 'Add name'}
      </button>
    );
  }
  const submit = async () => {
    setBusy(true);
    const err = await save(memberId, value);
    setBusy(false);
    if (err) return setError(err);
    setEditing(false);
  };
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); void submit(); }}
      style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', width: '100%' }}
    >
      <input aria-label="Guest name" autoFocus value={value} maxLength={80} onChange={(e) => setValue(e.target.value)} style={{ flex: 1, minWidth: '10rem' }} />
      <button type="submit" className="btn btn-primary" style={{ minHeight: '2.25rem' }} disabled={busy}>Save</button>
      <button type="button" className="btn btn-secondary" style={{ minHeight: '2.25rem' }} onClick={() => setEditing(false)}>Cancel</button>
      {error && <p className="field-error" role="alert" style={{ width: '100%' }}>{error}</p>}
    </form>
  );
}

/** S08: guest list grouped by reply, with role badges and a reminder button. */
export default function PeoplePage() {
  const { id = '' } = useParams();
  const { user } = useSession();
  const { eventById, profileById, myRole, setMemberRole, setShowAttendees, remindMember, setInviteeName, canSeeAttendees: seeAttendees } = useWorkspace();
  const event = eventById(id);
  const [reminder, setReminder] = useState<Record<string, string>>({});
  const [roleError, setRoleError] = useState('');
  const [roleBusy, setRoleBusy] = useState(false);
  if (!event) return <NotFoundInline />;
  // Only the person who created the event can send reminders.
  const isCreator = event.createdBy === user!.id;
  // Admins choose coordinators (the database enforces this too).
  const isAdmin = myRole(id) === 'admin';
  // Guests see the list only when the event shows attendees; admins and coordinators always do.
  const canSeeAttendees = seeAttendees(id);
  const seesParty = myRole(id) === 'admin' || myRole(id) === 'coordinator';
  const totals = partyTotals(event);

  const rows: Row[] = [
    ...event.members.map((m) => ({
      key: m.memberId,
      name: profileById(m.userId)?.displayName ?? 'Guest',
      role: m.role,
      rsvp: m.rsvp,
      userId: m.userId,
      party: m.rsvp === 'accepted' ? partyText(m) : '',
    })),
    ...event.invitees.map((i) => ({ key: i.memberId, name: i.name || 'Guest', role: i.role, rsvp: i.rsvp, invitee: true, named: i.name !== '', contact: i.contact })),
  ]; // unnamed guests show as "Guest"; only admins also see where the invitation went
  rows.sort((a, b) => byName(a.name, b.name));

  const toggleShow = async () => {
    setRoleBusy(true);
    setRoleError('');
    const err = await setShowAttendees(id, !(event.showAttendees !== false));
    setRoleBusy(false);
    if (err) setRoleError(err);
  };

  const changeRole = async (userId: string, role: 'coordinator' | 'member') => {
    setRoleBusy(true);
    setRoleError('');
    const err = await setMemberRole(id, userId, role);
    setRoleBusy(false);
    if (err) setRoleError(err);
  };

  const remind = async (memberId: string) => {
    setReminder((r) => ({ ...r, [memberId]: 'Sending…' }));
    const res = await remindMember(memberId);
    const text = res.error ?? REMINDER_MESSAGE[res.status ?? ''] ?? 'Could not send the reminder';
    setReminder((r) => ({ ...r, [memberId]: text }));
  };

  return (
    <div className="stack">
      <div className="section-title">
        <h2>{rows.length} people</h2>
        {isCreator && <Link to={ROUTES.eventInvite(id)} className="btn btn-primary" style={{ minHeight: '2.25rem' }}>Invite</Link>}
      </div>
      {roleError && <p className="field-error" role="alert">{roleError}</p>}
      {isAdmin && (
        <section className="card stack" aria-label="Guest list visibility">
          <p>
            Guest list: <strong>{event.showAttendees !== false ? 'shown to everyone' : 'only admins and coordinators'}</strong>
          </p>
          <button type="button" className="btn btn-secondary" style={{ justifySelf: 'start' }} disabled={roleBusy} onClick={() => void toggleShow()}>
            {event.showAttendees !== false ? 'Hide from guests' : 'Show to everyone'}
          </button>
        </section>
      )}
      {canSeeAttendees && totals.people > 0 && (
        <section className="card stack" aria-label="Expected people">
          <p>
            <strong>{totals.people}</strong> {totals.people === 1 ? 'person' : 'people'} expected
            {event.askPartySize && <> · {totals.adults} {totals.adults === 1 ? 'adult' : 'adults'}, {totals.kids} {totals.kids === 1 ? 'kid' : 'kids'}</>}
          </p>
        </section>
      )}
      {!canSeeAttendees && (
        <>
          <p className="card small muted">The organisers have hidden the guest list. You can see the organisers and yourself.</p>
          <section className="card stack" aria-label="Organisers and you">
            <h3>Organisers and you</h3>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
              {rows.filter((r) => r.role === 'admin' || r.userId === user!.id).map((m) => (
                <li key={m.key} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span className="avatar" style={{ background: AVATAR_TINTS[0], margin: 0 }} aria-hidden>{initials(m.name)}</span>
                  <span>
                    {m.name}
                    {m.role !== 'member' && <span className="chip chip-soft" style={{ marginLeft: '0.5rem', background: 'var(--soft)' }}>{m.role}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {canSeeAttendees && GROUPS.map((group) => {
        const list = rows.filter((r) => r.rsvp === group.rsvp);
        if (!list.length) return null;
        return (
          <section key={group.rsvp} className="card stack" aria-label={group.label}>
            <h3 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <span className={`chip ${group.chip}`}>{group.label}</span> {list.length}
            </h3>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
              {list.map((m, i) => {
                const message = reminder[m.key];
                const canRemind = isCreator && (m.rsvp === 'pending' || m.rsvp === 'maybe');
                return (
                  <li key={m.key} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', borderTop: i ? '1px solid var(--line)' : undefined, paddingTop: i ? '0.5rem' : 0 }}>
                    <span className="avatar" style={{ background: AVATAR_TINTS[i % AVATAR_TINTS.length], margin: 0 }} aria-hidden>{initials(m.name)}</span>
                    {/* The 12rem basis keeps the text readable: on narrow screens the buttons wrap below it. */}
                    <span style={{ flex: '1 1 12rem', minWidth: 0 }}>
                      {m.name}
                      {m.role !== 'member' && <span className="chip chip-soft" style={{ marginLeft: '0.5rem', background: 'var(--soft)' }}>{m.role}</span>}
                      {!m.userId && <span className="small muted" style={{ marginLeft: '0.5rem' }}>invited, no account yet</span>}
                      {seesParty && m.party && <span className="small muted" style={{ marginLeft: '0.5rem' }}>{m.party}</span>}
                      {isAdmin && m.contact && <span className="small muted" style={{ display: 'block', overflowWrap: 'anywhere' }}>{m.contact}</span>}
                    </span>
                    {m.invitee && isAdmin && (
                      <InviteeName memberId={m.key} name={m.named ? m.name : ''} save={setInviteeName} />
                    )}
                    {m.userId && isAdmin && m.rsvp === 'accepted' && m.role !== 'admin' && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '2.25rem' }}
                        disabled={roleBusy}
                        onClick={() => void changeRole(m.userId!, m.role === 'coordinator' ? 'member' : 'coordinator')}
                      >
                        {m.role === 'coordinator' ? 'Remove coordinator' : 'Make coordinator'}
                      </button>
                    )}
                    {canRemind && (
                      message === 'Reminder sent' || message === 'Already reminded today' ? (
                        <span className="small" role="status">{message}</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ minHeight: '2.25rem' }}
                          disabled={message === 'Sending…'}
                          onClick={() => void remind(m.key)}
                        >
                          Remind
                        </button>
                      )
                    )}
                    {canRemind && message && message !== 'Reminder sent' && message !== 'Already reminded today' && (
                      <span className="small muted" role="status">{message}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <p className="small muted">The Yes count includes the host.</p>
    </div>
  );
}
