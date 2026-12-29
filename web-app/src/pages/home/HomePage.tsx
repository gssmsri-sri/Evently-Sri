import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import {
  AVATAR_TINTS, TASK_LABEL, TINT, byName, daysUntil, formatWhen, initials, isOverdue,
  memberCount, type EventItem, type Task, isOpenTask } from '../../lib/model';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { EventTypeIcon } from '../../components/Icon';
import { EmptyState, InlineEmpty } from '../../components/EmptyState';
import { ClaimButton } from '../../components/ClaimButton';

function NextEvent({ event }: { event: EventItem }) {
  const { profileById, canSeeAttendees } = useWorkspace();
  const days = daysUntil(event.startsAt);
  const accepted = memberCount(event, 'accepted');
  // Hidden guest lists are not shown to guests, so no count or faces either.
  const seeGuests = canSeeAttendees(event.id);
  return (
    <Link to={ROUTES.event(event.id)} className={`card-link hero ${TINT[event.type]}`} style={{ border: '1px solid var(--line)' }}>
      <span className="chip" style={{ justifySelf: 'start', background: 'var(--card)' }}>{event.type}</span>
      <h2 className="title-with-icon"><EventTypeIcon type={event.type} /><span className="title-with-icon__text">{event.title}</span></h2>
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

type StatusFilter = 'open' | 'not_started' | 'in_progress' | 'blocked' | 'overdue';
type SortKey = 'due' | 'priority' | 'event';

const PAGE_SIZE = 5;
const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;
const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'open', label: 'All open' },
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'blocked', label: 'Blocked' },
  { value: 'overdue', label: 'Overdue' },
];

/** The signed-in person's open tasks across every event they are in, with filters, sorting and paging. */
function MyOpenTasks({ tasks, events, userId }: { tasks: Task[]; events: EventItem[]; userId: string }) {
  const [eventId, setEventId] = useState('all');
  const [status, setStatus] = useState<StatusFilter>('open');
  const [sort, setSort] = useState<SortKey>('due');
  const [page, setPage] = useState(0);

  const titleOf = (id: string) => events.find((e) => e.id === id)?.title ?? 'Event';
  const byDue = (a: Task, b: Task) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999');

  const mine = tasks.filter((t) => t.assigneeIds.includes(userId) && t.status !== 'completed');
  const matching = mine
    .filter((t) => eventId === 'all' || t.eventId === eventId)
    .filter((t) => {
      if (status === 'open') return true;
      if (status === 'overdue') return isOverdue(t);
      return t.status === status;
    })
    .sort((a, b) => {
      if (sort === 'priority') return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || byDue(a, b);
      if (sort === 'event') return byName(titleOf(a.eventId), titleOf(b.eventId)) || byDue(a, b);
      return byDue(a, b);
    });

  const pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const shown = matching.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);
  // Changing a filter or sort starts again from the first page.
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(0); };

  return (
    <section aria-labelledby="my-tasks" className="stack">
      <div className="section-title" style={{ minHeight: '2.25rem' }}>
        <h2 id="my-tasks">My open tasks</h2>
        <span className="small muted">{matching.length} {matching.length === 1 ? 'task' : 'tasks'}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))', gap: '0.5rem' }}>
        <label className="field">
          <span className="small muted">Event</span>
          <select value={eventId} onChange={(e) => change(setEventId)(e.target.value)}>
            <option value="all">All events</option>
            {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="small muted">Status</span>
          <select value={status} onChange={(e) => change(setStatus)(e.target.value as StatusFilter)}>
            {STATUS_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="small muted">Sort by</span>
          <select value={sort} onChange={(e) => change(setSort)(e.target.value as SortKey)}>
            <option value="due">Due date</option>
            <option value="priority">Priority</option>
            <option value="event">Event</option>
          </select>
        </label>
      </div>

      <div className="card zebra" style={{ display: 'grid', alignContent: 'start', minHeight: '17rem', padding: 0 }}>
        {shown.length === 0 && (mine.length === 0
          ? <InlineEmpty icon="tasks" title="Nothing assigned to you" text="When someone gives you a task, it shows up here." />
          : <InlineEmpty icon="sliders" tint="sky" title="No tasks match these filters" text="Try a different event or status." />)}
        {shown.map((t) => (
          <Link key={t.id} to={ROUTES.eventTask(t.eventId, t.id)} className="task-row zebra-row" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{t.title}</strong>
              <span className="small muted">{titleOf(t.eventId)} · {t.dueDate ? `Due ${t.dueDate}` : 'No due date'}</span>
            </span>
            {isOverdue(t) ? <span className="chip chip-red">Overdue</span> : <span className="chip">{TASK_LABEL[t.status]}</span>}
          </Link>
        ))}
      </div>

      {matching.length > PAGE_SIZE && (
        <div className="task-row">
          <button type="button" className="btn btn-secondary" style={{ minHeight: '2.25rem' }} disabled={current === 0} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span className="small muted">Page {current + 1} of {pages}</span>
          <button type="button" className="btn btn-secondary" style={{ minHeight: '2.25rem' }} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}

/** Tasks with no one assigned, across the events the signed-in person has joined. */
function OpenTasks({ tasks, events }: { tasks: Task[]; events: EventItem[] }) {
  const { canContribute } = useWorkspace();
  const [all, setAll] = useState(false);
  const open = tasks
    .filter((t) => isOpenTask(t) && canContribute(t.eventId))
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  if (open.length === 0) return null;
  const titleOf = (id: string) => events.find((e) => e.id === id)?.title ?? 'Event';
  return (
    <section aria-labelledby="open-tasks" className="stack">
      <div className="section-title" style={{ minHeight: '2.25rem' }}>
        <h2 id="open-tasks">Tasks you can pick up</h2>
        <span className="small muted">{open.length} {open.length === 1 ? 'task' : 'tasks'}</span>
      </div>
      <div className="card zebra" style={{ display: 'grid', padding: 0 }}>
        {(all ? open : open.slice(0, PAGE_SIZE)).map((t) => (
          <div key={t.id} className="task-row zebra-row">
            <Link to={ROUTES.eventTask(t.eventId, t.id)} style={{ textDecoration: 'none', color: 'inherit', minWidth: 0 }}>
              <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{t.title}</strong>
              <span className="small muted">{titleOf(t.eventId)} · {t.dueDate ? `Due ${t.dueDate}` : 'No due date'}</span>
            </Link>
            <ClaimButton taskId={t.id} />
          </div>
        ))}
      </div>
      {open.length > PAGE_SIZE && (
        <button type="button" className="btn btn-secondary" style={{ justifySelf: 'start', minHeight: '2.25rem' }} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show all ${open.length}`}
        </button>
      )}
    </section>
  );
}

export default function HomePage() {
  const { user } = useSession();
  const { events, tasks, notices } = useWorkspace();
  // Only events that have not started yet; past events never count as the next one.
  const upcoming = events
    .filter((e) => (e.status === 'active' || e.status === 'postponed') && daysUntil(e.startsAt) >= 0)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const next = upcoming[0];
  const invitations = upcoming.filter((e) => e.members.find((m) => m.userId === user!.id)?.rsvp === 'pending');
  const unread = notices.filter((n) => !n.read);

  return (
    <div className="stack">
      <section>
        <h1>Hello, {user!.displayName.split(' ')[0]}</h1>
        <p className="muted">Here is what needs you this week.</p>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section aria-labelledby="next-event" className="stack">
          <div className="section-title" style={{ minHeight: '2.25rem' }}>
            <h2 id="next-event">Next event</h2>
          </div>
          {next ? <NextEvent event={next} /> : (
            <EmptyState icon="calendar" title="No plans yet? Let's fix that" text="Create your first event and invite your people. It only takes a minute."
              action={<Link to={ROUTES.createEvent} className="btn btn-primary">Create an event</Link>} />
          )}
        </section>

        <MyOpenTasks tasks={tasks} events={events} userId={user!.id} />
      </div>

      <OpenTasks tasks={tasks} events={events} />

      {invitations.length > 0 && (
        <section aria-labelledby="invites" className="stack">
          <h2 id="invites">Waiting for your reply</h2>
          <div className="card-link stack" style={{ gap: '0.5rem' }}>
            {invitations.map((e) => (
              <Link key={e.id} to={ROUTES.event(e.id)} className="card task-row" style={{ textDecoration: 'none' }}>
                <span className="icon-text"><EventTypeIcon type={e.type} /><span><span>{e.title}</span><span className="small muted" style={{ display: 'block' }}>{formatWhen(e.startsAt)}</span></span></span>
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

    </div>
  );
}
