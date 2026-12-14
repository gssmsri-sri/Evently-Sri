import { Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import {
  AVATAR_TINTS, TASK_LABEL, TINT, byName, daysUntil, formatWhen, initials, isOverdue,
  memberCount, type EventItem,
} from '../../lib/model';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';

function NextEvent({ event }: { event: EventItem }) {
  const { profileById, canSeeAttendees } = useWorkspace();
  const days = daysUntil(event.startsAt);
  const accepted = memberCount(event, 'accepted');
  // Hidden guest lists are not shown to guests, so no count or faces either.
  const seeGuests = canSeeAttendees(event.id);
  return (
    <Link to={ROUTES.event(event.id)} className={`card-link hero ${TINT[event.type]}`} style={{ border: '1px solid var(--line)' }}>
      <span className="chip" style={{ justifySelf: 'start', background: 'var(--card)' }}>{event.type}</span>
      <h2>{event.emoji} {event.title}</h2>
      <p className="muted">{formatWhen(event.startsAt)} · {event.venueName}</p>
      <div className="task-row">
        <span className="avatar-row" aria-hidden>
          {seeGuests && event.members
            .filter((m) => m.rsvp === 'accepted')
            .sort((a, b) => byName(profileById(a.userId)?.displayName ?? '', profileById(b.userId)?.displayName ?? ''))
            .slice(0, 4).map((m, i) => {
            const p = profileById(m.userId)!;
            return (
              <span key={m.userId} className="avatar" style={{ background: AVATAR_TINTS[i] }}>{initials(p.displayName)}</span>
            );
          })}
        </span>
        <span className="small">{seeGuests ? `${accepted} going · ` : ''}{days === 0 ? 'Today' : days > 0 ? `In ${days} days` : 'Past'}</span>
      </div>
    </Link>
  );
}

export default function HomePage() {
  const { user } = useSession();
  const { events, tasks, notices } = useWorkspace();
  // Only events that have not started yet; past events never count as the next one.
  const upcoming = events
    .filter((e) => e.status === 'active' && daysUntil(e.startsAt) >= 0)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const next = upcoming[0];
  const mine = tasks.filter((t) => t.assigneeIds.includes(user!.id) && t.status !== 'completed');
  const invitations = upcoming.filter((e) => e.members.find((m) => m.userId === user!.id)?.rsvp === 'pending');
  const unread = notices.filter((n) => !n.read);

  return (
    <div className="stack">
      <section>
        <h1>Hello, {user!.displayName.split(' ')[0]}</h1>
        <p className="muted">Here is what needs you this week.</p>
      </section>

      <div className="grid-2">
        <section aria-labelledby="next-event" className="stack">
          <div className="section-title">
            <h2 id="next-event">Next event</h2>
          </div>
          {next ? <NextEvent event={next} /> : (
            <div className="card empty">
              <p>No events yet. Plan your first one.</p>
              <Link to={ROUTES.createEvent} className="btn btn-primary" style={{ marginTop: '1rem' }}>Create event</Link>
            </div>
          )}
        </section>

        <section aria-labelledby="my-tasks" className="stack">
          <div className="section-title">
            <h2 id="my-tasks">My open tasks</h2>
            <span className="small muted">{mine.length} open</span>
          </div>
          <div className="card" style={{ display: 'grid', gap: '0.75rem' }}>
            {mine.length === 0 && <p className="muted">Nothing assigned to you.</p>}
            {mine.map((t) => (
              <Link key={t.id} to={ROUTES.eventTask(t.eventId, t.id)} className="task-row" style={{ textDecoration: 'none' }}>
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block' }}>{t.title}</strong>
                  <span className="small muted">{t.dueDate ? `Due ${t.dueDate}` : 'No due date'}</span>
                </span>
                {isOverdue(t) ? <span className="chip chip-red">Overdue</span> : <span className="chip">{TASK_LABEL[t.status]}</span>}
              </Link>
            ))}
          </div>
        </section>
      </div>

      {invitations.length > 0 && (
        <section aria-labelledby="invites" className="stack">
          <h2 id="invites">Waiting for your reply</h2>
          <div className="card-link stack" style={{ gap: '0.5rem' }}>
            {invitations.map((e) => (
              <Link key={e.id} to={ROUTES.event(e.id)} className="card task-row" style={{ textDecoration: 'none' }}>
                <span>{e.emoji} {e.title}<span className="small muted" style={{ display: 'block' }}>{formatWhen(e.startsAt)}</span></span>
                <span className="btn btn-primary" style={{ minHeight: '2.25rem' }}>Reply</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {unread.length > 0 && (
        <section aria-labelledby="alerts-h" className="stack">
          <div className="section-title">
            <h2 id="alerts-h">Alerts</h2>
            <Link to={ROUTES.alerts} className="small">See all</Link>
          </div>
          <p className="small">{unread.length} unread</p>
        </section>
      )}

      <div>
        <Link to={ROUTES.createEvent} className="btn btn-primary">+ Create event</Link>
      </div>
    </div>
  );
}
