import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { setRsvp } from '../store/actions';
import {
  can, eventState, findMember, hasGroupAccess, isOverdue, isReadOnly, isRecoverable, mainFunction, rsvpCounts, rsvpDeadline, sortTasks,
} from '../store/rules';
import { Blocked, Button, Card, PageHeader, RSVP_LABEL, STATE_LABEL, StatusChip, buttonClass } from '../components/ui';
import { countdown, downloadIcs, fmtTime, fmtWhen, mapUrl } from '../components/util';
import { Going, Tag, tint } from '../components/theme';
import type { EventItem, EventState } from '../types';

export interface EventContext {
  event: EventItem;
  me: string;
  now: string;
  status: EventState;
}

export const useEvent = () => useOutletContext<EventContext>();

export function unreadCount(messages: { eventId: string; authorId: string; at: string }[], lastRead: Record<string, string>, eventId: string, me: string) {
  const since = lastRead[`${eventId}:${me}`] ?? '';
  return messages.filter((m) => m.eventId === eventId && m.authorId !== me && m.at > since).length;
}

/** Section 7.1: Files and Settings sit in the event menu. Remounted on navigation, so it closes itself. */
function EventMenu({ base, deleted }: { base: string; deleted: boolean }) {
  const items = deleted
    ? [['memories', '📷 Memories'], ['files', '📁 Files']]
    : [['files', '📁 Files'], ['settings', '⚙️ Settings']];
  return (
    <details className="relative">
      <summary aria-label="Event menu" className="flex size-11 cursor-pointer list-none items-center justify-center rounded-full bg-soft text-2xl">⋮</summary>
      <ul className="absolute right-0 z-20 mt-1 w-44 rounded-3xl border border-line bg-card py-2 shadow-lg">
        {items.map(([path, label]) => (
          <li key={path}>
            <Link to={`${base}/${path}`} className="flex min-h-11 items-center px-4">{label}</Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function EventLayout() {
  const { id } = useParams();
  const { pathname } = useLocation();
  const { state } = useStore();
  const event = state.events.find((e) => e.id === id);
  const me = state.currentUserId;
  if (!event) return <Blocked text="This event was not found." />;
  const mine = findMember(event, me);
  if (!mine) return <Blocked text="You do not have access to this event. Open its invitation link to join." />;
  const status = eventState(event, state.now);
  // Members keep access to Memories and Files so they can download before the purge (BR-12).
  if (status === 'deleted' && !(isRecoverable(event, state.now) && /\/(memories|files)$/.test(pathname))) {
    return (
      <Blocked text={isRecoverable(event, state.now)
        ? 'This event is deleted. An admin can restore it from Events for 30 days.'
        : 'This event was permanently deleted.'} />
    );
  }
  const access = hasGroupAccess(event, mine);
  const unread = access ? unreadCount(state.messages, state.lastRead, event.id, me) : 0;
  const base = `/events/${event.id}`;
  const tabs = [
    ['', 'Overview'],
    ['people', 'People'],
    ['tasks', 'Tasks'],
    ['chat', unread ? `Chat (${unread})` : 'Chat'],
    ['memories', 'Memories'],
  ];

  return (
    <>
      <PageHeader
        title={event.title}
        back="/events"
        right={<EventMenu key={pathname} base={base} deleted={status === 'deleted'} />}
      />
      {status !== 'deleted' && (
        <nav aria-label="Event" className="sticky top-0 z-10 mb-2 flex gap-1 overflow-x-auto bg-page px-2 py-2">
          {tabs.map(([path, label]) => (
            <NavLink
              key={path}
              to={path ? `${base}/${path}` : base}
              end={!path}
              className={({ isActive }) =>
                `flex min-h-11 flex-auto items-center justify-center whitespace-nowrap rounded-full px-2 text-sm ${isActive ? 'bg-accent font-semibold text-white' : 'text-muted'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
      )}
      {isReadOnly(status) && status !== 'deleted' && (
        <p className="mx-4 mb-3 rounded-xl border border-line bg-card p-3 text-sm">
          This event is {status}. You can view and download, but not post or change things.
        </p>
      )}
      <Outlet context={{ event, me, now: state.now, status } satisfies EventContext} />
    </>
  );
}

const RSVP_TINT: Record<string, string> = { Yes: 'bg-mint', Maybe: 'bg-peach', Declined: 'bg-rose', Pending: 'bg-lavender' };

export function Overview() {
  const { state, update } = useStore();
  const { event, me, now, status } = useEvent();
  const mine = findMember(event, me)!;
  const access = hasGroupAccess(event, mine);
  const f = mainFunction(event);
  const base = `/events/${event.id}`;
  const counts = rsvpCounts(event, now);
  const tasks = state.tasks.filter((t) => t.eventId === event.id);
  const by = (s: string) => tasks.filter((t) => t.status === s).length;
  const overdue = sortTasks(tasks.filter((t) => isOverdue(t, now)), now);
  const blocked = tasks.filter((t) => t.status === 'blocked');
  const unread = unreadCount(state.messages, state.lastRead, event.id, me);
  const photos = state.media.filter((m) => m.eventId === event.id).length;
  const open = status === 'active' || status === 'eventDay';
  const canReply = me !== event.createdBy && (status === 'active' || status === 'postponed') && new Date(now) <= new Date(rsvpDeadline(event));
  const waitingReplies = counts.pending + counts.noResponse;

  const attention: [string, string][] = [];
  if (access && status !== 'archived') {
    for (const t of overdue) attention.push([`${t.title} is overdue`, `${base}/tasks/${t.id}`]);
    for (const t of blocked) attention.push([`${t.title} is blocked`, `${base}/tasks/${t.id}`]);
  }
  if (open && waitingReplies && (mine.role === 'admin' || mine.role === 'coordinator')) {
    attention.push([`${waitingReplies} ${waitingReplies === 1 ? 'person has' : 'people have'} not replied`, `${base}/people`]);
  }

  return (
    <div className="space-y-3 px-4">
      <Card tone={tint(event)} className="space-y-1">
        <div className="flex items-center justify-between gap-2 pb-1">
          <Tag>{event.type}</Tag>
          <StatusChip map={STATE_LABEL} value={status} />
        </div>
        <div>
          <span className="text-2xl font-semibold">
            {event.emoji} {status === 'postponed' ? 'New date to follow' : countdown(f.startsAt, now)}
          </span>
        </div>
        <p>{fmtWhen(event)} to {fmtTime(f.endsAt)}</p>
        <p>📍 {[f.venue.name, f.venue.address].filter(Boolean).join(', ') || 'Venue to be set'}</p>
        {event.cancelMessage && status === 'cancelled' && <p>“{event.cancelMessage}”</p>}
        <div className="flex flex-wrap gap-2 pt-2">
          <a href={mapUrl(event)} target="_blank" rel="noreferrer" className={buttonClass('secondary')}>Open in Maps</a>
          {open && <Button variant="secondary" onClick={() => downloadIcs(event)}>Add to calendar</Button>}
        </div>
        {event.description && <p className="pt-2 text-muted">{event.description}</p>}
        {event.dressCode && <p className="text-sm text-muted">Dress code: {event.dressCode}</p>}
        {event.instructions && <p className="text-sm text-muted">{event.instructions}</p>}
        <div className="pt-2"><Going event={event} /></div>
      </Card>

      {status === 'draft' && can(event, me, 'invite', now) && (
        <Link to={`${base}/invite`} className={`${buttonClass()} w-full`}>Invite people to start</Link>
      )}
      {status === 'completed' && can(event, me, 'lifecycle', now) && !event.keepActive && (
        <Card className="space-y-2">
          <p className="font-bold">The event has ended. What happens next?</p>
          <Link to={`${base}/complete`} className={`${buttonClass()} w-full`}>Wrap up</Link>
        </Card>
      )}

      {me !== event.createdBy && (canReply || mine.needsReconfirm) && (
        <Card className="space-y-2">
          <p className="font-bold">
            {mine.needsReconfirm ? 'The date changed. Please reconfirm.' : <>Your reply: <StatusChip map={RSVP_LABEL} value={mine.rsvp} /></>}
          </p>
          {canReply && (
            <div className="grid grid-cols-3 gap-2">
              {([['accepted', 'Accept'], ['maybe', 'Maybe'], ['declined', 'Decline']] as const).map(([value, label]) => (
                <Button
                  key={value}
                  variant={mine.rsvp === value && !mine.needsReconfirm ? 'primary' : 'secondary'}
                  onClick={() => update((d) => setRsvp(d, event.id, me, value))}
                >
                  {label}
                </Button>
              ))}
            </div>
          )}
        </Card>
      )}

      {!access ? (
        <Card>
          <p>{mine.approved ? 'Accept the invitation to see tasks, chat and photos.' : 'The organiser needs to approve you before you can open the group.'}</p>
        </Card>
      ) : (
        <>
          {attention.length > 0 && (
            <Card>
              <h2 className="font-bold">Needs attention</h2>
              <ul>
                {attention.map(([text, to]) => (
                  <li key={to}><Link to={to} className="flex min-h-11 items-center underline">⚠️ {text}</Link></li>
                ))}
              </ul>
            </Card>
          )}
          <Link to={`${base}/people`} className="grid grid-cols-4 gap-2 text-center">
            {([['Yes', counts.accepted], ['Maybe', counts.maybe], [counts.noResponse ? 'No reply' : 'Pending', waitingReplies], ['Declined', counts.declined]] as const).map(
              ([label, n]) => (
                <Card key={label} tone={RSVP_TINT[label] ?? 'bg-peach'} className="!rounded-2xl !p-2">
                  <span className="block text-2xl font-bold">{n}</span>
                  <span className="text-xs text-muted">{label}</span>
                </Card>
              ),
            )}
          </Link>
          <p className="text-center text-sm text-muted">{Object.values(counts).reduce((a, b) => a + b, 0)} invited</p>
          <Link to={`${base}/tasks`} className="block">
            <Card className="space-y-2">
              <p className="font-bold">Tasks {by('completed')}/{tasks.length}</p>
              <progress className="h-3 w-full accent-brand" aria-label="Tasks completed" value={by('completed')} max={tasks.length || 1} />
              <p className="text-sm text-muted">
                {by('inProgress')} in progress · {by('notStarted')} not started · {by('blocked')} blocked
              </p>
            </Card>
          </Link>
          <div className="grid grid-cols-2 gap-2">
            <Link to={`${base}/chat`}><Card tone="bg-lavender" className="h-full"><span className="block text-2xl font-bold">{unread}</span>unread messages</Card></Link>
            <Link to={`${base}/memories`}><Card tone="bg-sky" className="h-full"><span className="block text-2xl font-bold">{photos}</span>photos</Card></Link>
          </div>
          <div className="flex gap-2">
            {can(event, me, 'manageTasks', now) && <Link to={`${base}/tasks`} state={{ add: true }} className={`${buttonClass()} flex-1`}>+ Task</Link>}
            {can(event, me, 'invite', now) && <Link to={`${base}/invite`} className={`${buttonClass('secondary')} flex-1`}>Invite</Link>}
            {can(event, me, 'participate', now) && <Link to={`${base}/memories`} className={`${buttonClass('secondary')} flex-1`}>+ Photo</Link>}
          </div>
        </>
      )}
    </div>
  );
}
