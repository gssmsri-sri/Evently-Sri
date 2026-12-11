import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { eventState, findMember, isAssignee, isOverdue, isRecoverable, mainFunction, sortTasks } from '../store/rules';
import { restoreEvent } from '../store/actions';
import { Button, Card, Chip, EmptyState, Field, PageHeader, STATE_LABEL, StatusChip, TASK_LABEL, buttonClass } from '../components/ui';
import { countdown, fmtDate, fmtWhen } from '../components/util';
import { Going, Tag, tint } from '../components/theme';
import type { EventItem } from '../types';

function useMyEvents() {
  const { state } = useStore();
  return state.events
    .filter((e) => findMember(e, state.currentUserId))
    .sort((a, b) => mainFunction(a).startsAt.localeCompare(mainFunction(b).startsAt));
}

function EventCard({ event }: { event: EventItem }) {
  const { state } = useStore();
  const status = eventState(event, state.now);
  return (
    <Link to={`/events/${event.id}`} className="block rounded-3xl">
      <Card tone={tint(event)} className="space-y-2">
        <span className="flex items-center justify-between gap-2">
          <Tag>{event.type}</Tag>
          <StatusChip map={STATE_LABEL} value={status} />
        </span>
        <span className="block text-lg font-semibold">{event.emoji} {event.title}</span>
        <span className="block text-sm text-muted">{fmtWhen(event)} · {mainFunction(event).venue.name || 'Venue to be set'}</span>
        <span className="flex items-center justify-between gap-2">
          <Going event={event} />
          <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full border border-ink">↗</span>
        </span>
      </Card>
    </Link>
  );
}

export function Home() {
  const { state } = useStore();
  const me = state.users.find((u) => u.id === state.currentUserId)!;
  const events = useMyEvents().filter((e) => !e.deletedAt);
  const upcoming = events.filter((e) => ['active', 'eventDay'].includes(eventState(e, state.now)));
  const invitations = upcoming.filter((e) => findMember(e, me.id)!.rsvp === 'pending');
  const next = upcoming.find((e) => findMember(e, me.id)!.rsvp !== 'pending');
  const myTasks = sortTasks(
    state.tasks.filter((t) => isAssignee(t, me.id) && t.status !== 'completed' && events.some((e) => e.id === t.eventId && e.status === 'active')),
    state.now,
  );

  return (
    <>
      <PageHeader title={`Hello, ${me.name}`} />
      <div className="space-y-5 px-4">
        {events.length === 0 && (
          <EmptyState text="No events yet. Plan your first one.">
            <Link to="/events/new" className={buttonClass()}>Create event</Link>
          </EmptyState>
        )}
        {next && (
          <section className="space-y-2">
            <h2 className="font-bold">Next event · {countdown(mainFunction(next).startsAt, state.now)}</h2>
            <EventCard event={next} />
          </section>
        )}
        {invitations.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-bold">Waiting for your reply</h2>
            {invitations.map((e) => (
              <Card key={e.id} tone={tint(e)} className="flex items-center justify-between gap-3">
                <span>{e.emoji} {e.title}<span className="block text-sm text-muted">{fmtWhen(e)}</span></span>
                <Link to={`/i/${e.link.token}`} className={buttonClass()}>Reply</Link>
              </Card>
            ))}
          </section>
        )}
        {events.length > 0 && (
          <section className="space-y-2">
            <h2 className="font-bold">My open tasks</h2>
            {myTasks.length === 0 && <p className="text-muted">Nothing assigned to you.</p>}
            {myTasks.map((t) => (
              <Link key={t.id} to={`/events/${t.eventId}/tasks/${t.id}`} className="block">
                <Card className="flex items-center justify-between gap-2">
                  <span>{t.title}<span className="block text-sm text-muted">{t.dueDate ? `Due ${fmtDate(t.dueDate)}` : 'No due date'}</span></span>
                  {isOverdue(t, state.now) ? <Chip tone="red">Overdue</Chip> : <StatusChip map={TASK_LABEL} value={t.status} />}
                </Card>
              </Link>
            ))}
          </section>
        )}
        {events.length > 0 && <Link to="/events/new" className={`${buttonClass()} w-full`}>Create event</Link>}
      </div>
    </>
  );
}

export function Events() {
  const { state, update } = useStore();
  const [filter, setFilter] = useState<'Upcoming' | 'Drafts' | 'Past'>('Upcoming');
  const all = useMyEvents();
  const bucket = (e: EventItem) => {
    const s = eventState(e, state.now);
    if (s === 'draft') return 'Drafts';
    return ['completed', 'archived', 'cancelled'].includes(s) ? 'Past' : 'Upcoming';
  };
  const list = all.filter((e) => !e.deletedAt && bucket(e) === filter);
  const deleted = all.filter((e) => isRecoverable(e, state.now) && findMember(e, state.currentUserId)!.role === 'admin');

  return (
    <>
      <PageHeader title="Events" />
      <div className="space-y-3 px-4">
        <div className="flex gap-2">
          {(['Upcoming', 'Drafts', 'Past'] as const).map((f) => (
            <Button key={f} variant={f === filter ? 'primary' : 'secondary'} aria-pressed={f === filter} onClick={() => setFilter(f)}>{f}</Button>
          ))}
        </div>
        {list.length === 0 && <EmptyState text={`No ${filter.toLowerCase()} events.`} />}
        {list.map((e) => <EventCard key={e.id} event={e} />)}
        {deleted.length > 0 && <h2 className="pt-4 font-bold">Recently deleted</h2>}
        {deleted.map((e) => (
          <Card key={e.id} className="flex items-center justify-between gap-2">
            <span>{e.title}<span className="block text-sm text-muted">Deleted {fmtDate(e.deletedAt!)}</span></span>
            <Button variant="secondary" onClick={() => update((d) => restoreEvent(d, e.id))}>Restore</Button>
          </Card>
        ))}
      </div>
    </>
  );
}

export function Alerts() {
  const { state, update } = useStore();
  const navigate = useNavigate();
  const list = state.notifications.filter((n) => n.userId === state.currentUserId);
  const days = [...new Set(list.map((n) => n.at.slice(0, 10)))].sort().reverse();
  return (
    <>
      <PageHeader title="Alerts" />
      <div className="space-y-3 px-4">
        {list.length === 0 && <EmptyState text="No alerts yet." />}
        {days.map((day) => (
          <section key={day} className="space-y-2">
            <h2 className="text-sm font-bold text-muted">{fmtDate(day)}</h2>
            {list.filter((n) => n.at.startsWith(day)).map((n) => (
              <button
                key={n.id}
                type="button"
                className={`block w-full rounded-3xl border border-line p-4 text-left ${n.read ? 'bg-card text-muted' : 'bg-soft font-semibold'}`}
                onClick={() => {
                  update((d) => void (d.notifications.find((x) => x.id === n.id)!.read = true));
                  navigate(n.link);
                }}
              >
                {!n.read && <Chip tone="amber">New</Chip>} {n.text}
              </button>
            ))}
          </section>
        ))}
        <p className="text-sm text-muted">Prototype: alerts appear here only. Nothing is sent.</p>
      </div>
    </>
  );
}

export function Profile() {
  const { state, update, reset, toast } = useStore();
  const me = state.users.find((u) => u.id === state.currentUserId)!;
  const [name, setName] = useState(me.name);
  const [seen, setSeen] = useState(me.id);
  if (seen !== me.id) {
    setSeen(me.id);
    setName(me.name);
  }
  return (
    <>
      <PageHeader title="Profile" />
      <div className="space-y-4 px-4">
        <Field label="Name" error={name.trim() ? undefined : 'Name is required.'}>
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <p className="text-muted">Contact: {me.contact}</p>
        <Button
          disabled={!name.trim()}
          onClick={() => {
            update((d) => void (d.users.find((u) => u.id === me.id)!.name = name.trim()));
            toast('Profile saved.');
          }}
        >
          Save
        </Button>
        <Button variant="secondary" className="w-full" onClick={() => update((d) => void (d.signedOut = true))}>Sign out</Button>
        <Card className="space-y-2 text-sm text-muted">
          <p>Language, notification choices, data export and account deletion are planned for the full release and are not part of this prototype.</p>
          <Button variant="secondary" onClick={reset}>Reset demo data</Button>
        </Card>
      </div>
    </>
  );
}
