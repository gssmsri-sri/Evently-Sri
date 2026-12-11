import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { archive, cancelEvent, deleteEvent, editSchedule, keepActive, postpone, removeMember, uid } from '../store/actions';
import { can, isLastAdmin, isPastStart, mainFunction, validateTimes } from '../store/rules';
import { Blocked, Button, Card, Check, Dialog, Field } from '../components/ui';
import { useEvent } from './event';
import type { EventItem, EventSettings } from '../types';

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const { state, update, toast } = useStore();
  const { event } = useEvent();
  const navigate = useNavigate();
  const [typed, setTyped] = useState('');
  const count = (list: { eventId: string }[]) => list.filter((x) => x.eventId === event.id).length;
  return (
    <Dialog title="Delete this event?" onClose={onClose}>
      <p>
        This removes the group, {count(state.messages)} messages, {count(state.media)} photos, {count(state.tasks)} tasks and {count(state.files)} files.
        You can restore it for 30 days. After that it is gone for good.
      </p>
      <p>Members are told, so they can download photos first.</p>
      <Button variant="secondary" onClick={() => navigate(`/events/${event.id}/memories`)}>Download photos first</Button>
      <Field label={`Type "${event.title}" to confirm`}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <Button
          variant="danger"
          disabled={typed.trim() !== event.title}
          onClick={() => {
            navigate('/events');
            update((d) => deleteEvent(d, event.id));
            toast('Event deleted. Restore it from Events within 30 days.');
          }}
        >
          Delete
        </Button>
        <Button variant="secondary" onClick={onClose}>Keep it</Button>
      </div>
    </Dialog>
  );
}

function ScheduleForm({ event }: { event: EventItem }) {
  const { state, update, toast } = useStore();
  const f = mainFunction(event);
  const [title, setTitle] = useState(event.title);
  const [startsAt, setStart] = useState(f.startsAt);
  const [endsAt, setEnd] = useState(f.endsAt);
  const [venue, setVenue] = useState(f.venue);
  // An event already under way can still be edited, as long as its start is left alone.
  const movedToPast = (startsAt !== f.startsAt || event.status === 'postponed') && isPastStart(startsAt, state.now);
  const error = !title.trim()
    ? 'Give the event a name.'
    : !endsAt
      ? 'Add an end time.'
      : (validateTimes(startsAt, endsAt) ?? (movedToPast ? 'The start is in the past. Pick a later date.' : undefined));
  return (
    <Card>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (error) return;
          update((d) => {
            d.events.find((x) => x.id === event.id)!.title = title.trim();
            editSchedule(d, event.id, startsAt, endsAt, venue);
          });
          toast('Saved. Invitees are told about date or venue changes.');
        }}
      >
        <h2 className="font-bold">Event details</h2>
        <Field label="Name"><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Starts"><input type="datetime-local" value={startsAt} onChange={(e) => setStart(e.target.value)} /></Field>
        <Field label="Ends" error={error}><input type="datetime-local" value={endsAt} onChange={(e) => setEnd(e.target.value)} /></Field>
        <Field label="Venue name"><input value={venue.name} onChange={(e) => setVenue({ ...venue, name: e.target.value })} /></Field>
        <Field label="Address"><input value={venue.address} onChange={(e) => setVenue({ ...venue, address: e.target.value })} /></Field>
        <Button type="submit" disabled={!!error}>{event.status === 'postponed' ? 'Save new date' : 'Save'}</Button>
      </form>
    </Card>
  );
}

export function Settings() {
  const { update, toast } = useStore();
  const { event, me, now, status } = useEvent();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'cancel' | 'postpone' | 'delete' | 'leave'>();
  const [message, setMessage] = useState('');
  const edit = can(event, me, 'editEvent', now);
  const admin = can(event, me, 'lifecycle', now);
  const close = () => setDialog(undefined);
  const setting = (patch: Partial<EventSettings>) =>
    update((d) => void Object.assign(d.events.find((x) => x.id === event.id)!.settings, patch));
  const link = (patch: Partial<EventItem['link']>) =>
    update((d) => void Object.assign(d.events.find((x) => x.id === event.id)!.link, patch));

  return (
    <div className="space-y-3 px-4">
      <h2 className="text-lg font-bold">Settings</h2>
      {edit && status !== 'completed' && <ScheduleForm key={`${event.id}${mainFunction(event).startsAt}`} event={event} />}
      {edit && (
        <Card className="space-y-2">
          <h2 className="font-bold">Permissions</h2>
          <Check label="Coordinators can invite" checked={event.settings.coordinatorsCanInvite} onChange={(v) => setting({ coordinatorsCanInvite: v })} />
          <Check label="“Maybe” replies can use chat and tasks" checked={event.settings.maybeHasAccess} onChange={(v) => setting({ maybeHasAccess: v })} />
          <Check label="Approve people who join by link" checked={event.settings.requireApproval} onChange={(v) => setting({ requireApproval: v })} />
          <Field label="Reply deadline (blank means the event start)">
            <input type="datetime-local" value={event.settings.rsvpDeadline ?? ''} onChange={(e) => setting({ rsvpDeadline: e.target.value || undefined })} />
          </Field>
        </Card>
      )}
      {edit && (
        <Card className="space-y-2">
          <h2 className="font-bold">Invitation link</h2>
          <p>{event.link.revoked ? 'The link is turned off.' : 'The link is on.'}</p>
          <div className="flex flex-wrap gap-2">
            {!event.link.revoked && <Button variant="secondary" onClick={() => link({ revoked: true })}>Turn off link</Button>}
            <Button
              variant="secondary"
              onClick={() => {
                link({ token: uid('inv'), revoked: false });
                toast('New link created. The old one no longer works.');
              }}
            >
              Create new link
            </Button>
          </div>
        </Card>
      )}
      {admin && (
        <Card className="space-y-2">
          <h2 className="font-bold">Manage event</h2>
          <div className="flex flex-wrap gap-2">
            {status === 'active' && <Button variant="secondary" onClick={() => setDialog('postpone')}>Postpone</Button>}
            {(status === 'active' || status === 'draft' || status === 'postponed') && (
              <Button variant="secondary" onClick={() => setDialog('cancel')}>Cancel event</Button>
            )}
            {(status === 'completed' || status === 'archived') && (
              <Button variant="secondary" onClick={() => navigate(`/events/${event.id}/complete`)}>Wrap up</Button>
            )}
            <Button variant="danger" onClick={() => setDialog('delete')}>Delete event</Button>
          </div>
        </Card>
      )}
      <Button variant="secondary" className="w-full" onClick={() => setDialog('leave')}>Leave event</Button>

      {dialog === 'delete' && <DeleteDialog onClose={close} />}
      {dialog === 'postpone' && (
        <Dialog title="Postpone this event?" onClose={close}>
          <p>Invitees are told. Set the new date in Event details when you know it.</p>
          <div className="flex gap-2">
            <Button onClick={() => { update((d) => postpone(d, event.id)); close(); }}>Postpone</Button>
            <Button variant="secondary" onClick={close}>Not now</Button>
          </div>
        </Dialog>
      )}
      {dialog === 'cancel' && (
        <Dialog title="Cancel this event?" onClose={close}>
          <p>Invitees are told and the event becomes read-only. This prototype cannot undo it.</p>
          <Field label="Message (optional)"><textarea value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => { update((d) => cancelEvent(d, event.id, message)); close(); }}>Cancel event</Button>
            <Button variant="secondary" onClick={close}>Keep event</Button>
          </div>
        </Dialog>
      )}
      {dialog === 'leave' && (
        <Dialog title="Leave this event?" onClose={close}>
          {isLastAdmin(event, me) ? (
            <p>You are the only admin. Make someone else an admin on the People tab, or delete the event.</p>
          ) : (
            <p>Your open tasks become unassigned. Your messages stay, marked “Former member”.</p>
          )}
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={isLastAdmin(event, me)}
              onClick={() => { navigate('/events'); update((d) => void removeMember(d, event.id, me)); }}
            >
              Leave
            </Button>
            <Button variant="secondary" onClick={close}>Stay</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

export function WrapUp() {
  const { state, update, toast } = useStore();
  const { event, me, now, status } = useEvent();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  if (!can(event, me, 'lifecycle', now)) return <Blocked text="Only an admin can wrap up the event." />;
  if (status !== 'completed' && status !== 'archived') return <Blocked text="You can wrap up after the event has ended." />;
  const tasks = state.tasks.filter((t) => t.eventId === event.id);
  const stats = [
    ['Participants', event.members.filter((m) => !m.leftAt && m.rsvp === 'accepted').length],
    ['Tasks done', `${tasks.filter((t) => t.status === 'completed').length}/${tasks.length}`],
    ['Messages', state.messages.filter((m) => m.eventId === event.id).length],
    ['Photos', state.media.filter((m) => m.eventId === event.id).length],
  ];
  const done = (text: string) => {
    toast(text);
    navigate(`/events/${event.id}`);
  };
  return (
    <div className="space-y-3 px-4">
      <h2 className="text-lg font-bold">🎉 Event completed</h2>
      <div className="grid grid-cols-2 gap-2 text-center">
        {stats.map(([label, value]) => (
          <Card key={label}><span className="block text-2xl font-bold">{value}</span><span className="text-sm text-muted">{label}</span></Card>
        ))}
      </div>
      <Card className="space-y-2">
        <Button className="w-full" onClick={() => { update((d) => keepActive(d, event.id)); done('The group stays active.'); }}>Keep Active</Button>
        <p className="text-sm text-muted">Chat and photos stay open.</p>
        <Button variant="secondary" className="w-full" disabled={status === 'archived'} onClick={() => { update((d) => archive(d, event.id)); done('Event archived.'); }}>
          Archive
        </Button>
        <p className="text-sm text-muted">Everyone can view and download. No new posts.</p>
        <Button variant="danger" className="w-full" onClick={() => setDeleting(true)}>Delete</Button>
        <p className="text-sm text-muted">Removed after a 30-day recovery period.</p>
      </Card>
      {deleting && <DeleteDialog onClose={() => setDeleting(false)} />}
    </div>
  );
}
