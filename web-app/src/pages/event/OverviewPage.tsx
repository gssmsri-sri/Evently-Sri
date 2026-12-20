import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { partyTotals } from '../../lib/party';
import { AVATAR_TINTS, byName, daysUntil, formatWhen, formatDeadline, initials, isOverdue, memberCount, TINT, type Rsvp } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { useSession } from '../../lib/session';
import { ReplyCard } from '../../components/ReplyCard';
import { ConflictNotice } from '../../components/ConflictNotice';
import { conflictsFor } from '../../lib/overlap';
import type { PartyReply } from '../../lib/workspace';
import { downloadIcs } from '../../lib/calendar';
import { NotFoundInline } from '../NotFoundPage';

/** S07: countdown, RSVP counts, task progress and needs-attention items, in one glance. */
export default function OverviewPage() {
  const { id = '' } = useParams();
  const { user } = useSession();
  const { events, eventById, tasksFor, profileById, myRole, myRsvp, respond, canSeeAttendees: seeAttendees } = useWorkspace();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const event = eventById(id);
  if (!event) return <NotFoundInline />;

  const eventTasks = tasksFor(id);
  const done = eventTasks.filter((t) => t.status === 'completed').length;
  const pct = eventTasks.length ? Math.round((done / eventTasks.length) * 100) : 0;
  const overdue = eventTasks.filter(isOverdue);
  const pending = memberCount(event, 'pending');
  const days = daysUntil(event.startsAt);
  const isAdmin = myRole(id) === 'admin';
  const reply = myRsvp(id);
  const myMember = event.members.find((m) => m.userId === user?.id);
  const conflicts = event.status === 'active' || event.status === 'postponed' ? conflictsFor(event, events, user?.id ?? '') : [];
  const totals = partyTotals(event);
  const needsReconfirm = event.members.find((m) => m.userId === user?.id)?.needsReconfirm === true;
  const postponed = event.status === 'postponed';
  // Coordinators cannot change their reply; an admin has to remove the role first.
  const locked = myRole(id) === 'coordinator';
  // Guest list: always visible to admins and coordinators; to others only when the event shows attendees.
  const canSeeAttendees = seeAttendees(id);

  const answer = async (value: Exclude<Rsvp, 'pending'>, party?: PartyReply) => {
    setBusy(true);
    setError('');
    const err = await respond(id, value, party);
    setBusy(false);
    return err;
  };

  return (
    <div className="stack">
      {postponed && (
        <section
          className="card"
          role="status"
          style={{ background: '#ffe8cc', border: '1px solid #f59f00', color: '#5c3a00', boxShadow: 'none' }}
        >
          <strong>This event is postponed.</strong> A new date has not been set yet. You will be told when it is.
        </section>
      )}
      <section className={`hero ${TINT[event.type]}`} style={{ border: '1px solid var(--line)' }}>
        <p className="small">{days === 0 ? 'Today' : days > 0 ? `In ${days} days` : 'Past'} · {formatWhen(event.startsAt)}</p>
        <p>{event.venueName}{event.venueAddress ? `, ${event.venueAddress}` : ''}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button type="button" className="btn btn-secondary" style={{ minHeight: '2.25rem' }} onClick={() => downloadIcs(event)}>
            Add to calendar (.ics)
          </button>
          <a
            className="btn btn-secondary"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${event.venueName} ${event.venueAddress}`)}`}
            target="_blank"
            rel="noreferrer"
          >
            Open map
          </a>
        </div>
      </section>

      {needsReconfirm && !postponed && (
        <section className="card" role="status" style={{ borderColor: '#f59f00' }}>
          <strong>The date changed.</strong> Please confirm your reply again below.
        </section>
      )}

      {/* Admins (including the creator) host the event, so they are not asked to reply. They still see clashes. */}
      {myRole(id) === 'admin' && (event.status === 'active' || postponed) && <ConflictNotice conflicts={conflicts} />}

      {myRole(id) !== 'admin' && reply && (event.status === 'active' || postponed) && (
        <section className="card stack" aria-labelledby="reply-h">
          <h2 id="reply-h">Will you come?</h2>
          {locked ? (
            <p className="small muted">You are a coordinator for this event, so your reply is locked. Ask an admin if you need to change it.</p>
          ) : (
            <ReplyCard
              current={reply}
              askParty={event.askPartySize === true}
              maxExtra={event.maxExtraGuests ?? null}
              saved={{ adults: myMember?.adults, kids: myMember?.kids, guests: myMember?.guests }}
              disabled={busy}
              onSubmit={answer}
            >
              {reply === 'pending' && <p className="small muted">You have not replied yet.</p>}
              {event.rsvpDeadline && <p className="small muted">Reply by {formatDeadline(event.rsvpDeadline)}.</p>}
            </ReplyCard>
          )}
          <ConflictNotice conflicts={conflicts} />
          {error && <p className="field-error" role="alert">{error}</p>}
        </section>
      )}

      <div className="grid-2">
        <section className="card stack" aria-labelledby="attention">
          <h2 id="attention">Needs attention</h2>
          {overdue.length === 0 && pending === 0 && <p className="muted">All clear.</p>}
          {overdue.map((t) => (
            <Link key={t.id} to={ROUTES.eventTask(id, t.id)} className="task-row" style={{ textDecoration: 'none' }}>
              <span>! {t.title} is overdue</span>
            </Link>
          ))}
          {pending > 0 && isAdmin && (
            <Link to={ROUTES.eventPeople(id)} style={{ textDecoration: 'none' }}>
              ! {pending} {pending === 1 ? 'person has' : 'people have'} not replied
            </Link>
          )}
        </section>

        <section className="card stack" aria-labelledby="rsvp">
          <h2 id="rsvp">Replies</h2>
          {!canSeeAttendees ? (
            <p className="small muted">The organisers have hidden the guest list.</p>
          ) : (<>
          <p>
            <strong>{memberCount(event, 'accepted')}</strong> yes ·{' '}
            <strong>{memberCount(event, 'maybe')}</strong> maybe ·{' '}
            <strong>{pending}</strong> pending ·{' '}
            <strong>{memberCount(event, 'declined')}</strong> declined
          </p>
          {totals.people > 0 && (
            <p className="small">
              <strong>{totals.people}</strong> {totals.people === 1 ? 'person' : 'people'} expected
              {event.askPartySize && totals.counted > 0 && <> ({totals.adults} {totals.adults === 1 ? 'adult' : 'adults'}, {totals.kids} {totals.kids === 1 ? 'kid' : 'kids'})</>}
            </p>
          )}
          <div className="avatar-row" aria-hidden>
            {event.members
              .filter((m) => m.rsvp === 'accepted')
              .sort((a, b) => byName(profileById(a.userId)?.displayName ?? '', profileById(b.userId)?.displayName ?? ''))
              .map((m, i) => (
              <span key={m.userId} className="avatar" style={{ background: AVATAR_TINTS[i % AVATAR_TINTS.length] }}>
                {initials(profileById(m.userId)?.displayName ?? '?')}
              </span>
            ))}
          </div>
          </>)}
        </section>
      </div>

      <section className="card stack" aria-labelledby="progress">
        <div className="section-title">
          <h2 id="progress">Tasks</h2>
          <span className="small">{done}/{eventTasks.length} done</span>
        </div>
        <progress className="progress" value={pct} max={100} aria-label="Task progress" />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <Link className="btn btn-secondary" to={ROUTES.eventTasks(id)}>Tasks</Link>
          {isAdmin && <Link className="btn btn-secondary" to={ROUTES.eventInvite(id)}>Invite</Link>}
          <Link className="btn btn-secondary" to={ROUTES.eventMemories(id)}>+ Photo</Link>
        </div>
      </section>
    </div>
  );
}
