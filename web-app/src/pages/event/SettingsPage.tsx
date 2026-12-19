import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { VenueSearch } from '../../components/VenueSearch';
import { GuestOptions, parseLimit } from '../../components/GuestOptions';
import { dateToDeadline, deadlineToDate, todayDate } from '../../lib/deadline';
import { useWorkspace } from '../../lib/workspace';
import { type VenueChoice } from '../../lib/venue';
import { NotFoundInline } from '../NotFoundPage';

/** S14: event settings. Save writes the changes to the database; only admins can change them. */
/** Local date and time in the format datetime-local inputs use: YYYY-MM-DDTHH:mm. */
function toLocalInput(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SettingsPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { eventById, myRole, updateEvent, updateSchedule, updateVenue, setInviteLinksActive, deleteEvent } = useWorkspace();
  const event = eventById(id);

  const [title, setTitle] = useState(event?.title ?? '');
  const [venue, setVenue] = useState<VenueChoice>({
    name: event?.venueName ?? '',
    address: event?.venueAddress ?? '',
    latitude: event?.latitude ?? null,
    longitude: event?.longitude ?? null,
  });
  // The database has one flag for this: true means coordinators can invite as well as admins.
  const [coordinatorsCanInvite, setCoordinatorsCanInvite] = useState(event?.coordinatorsCanInvite ?? false);
  const [linkOn, setLinkOn] = useState(true);
  const [linkChanged, setLinkChanged] = useState(false);
  const [newLink, setNewLink] = useState<string | null>(null);
  const [start, setStart] = useState(toLocalInput(event?.startsAt ?? ''));
  const [end, setEnd] = useState(toLocalInput(event?.endsAt ?? ''));
  const [deadline, setDeadline] = useState(deadlineToDate(event?.rsvpDeadline));
  const [askParty, setAskParty] = useState(event?.askPartySize === true);
  const [limitOn, setLimitOn] = useState(event?.maxExtraGuests != null);
  const [limit, setLimit] = useState(String(event?.maxExtraGuests ?? 2));
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelNote, setCancelNote] = useState('');
  const [confirmText, setConfirmText] = useState('');
  if (!event) return <NotFoundInline />;
  if (myRole(id) !== 'admin') {
    return (
      <section className="card stack">
        <h2>Only admins can open Settings</h2>
        <p className="muted">Ask an event admin if you need to change something here.</p>
      </section>
    );
  }

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const errors: string[] = [];

    const eventPatch: { title?: string; coordinatorsCanInvite?: boolean; rsvpDeadline?: string | null; askPartySize?: boolean; maxExtraGuests?: number | null } = {};
    if (title.trim() && title.trim() !== event.title) eventPatch.title = title.trim();
    if (coordinatorsCanInvite !== (event.coordinatorsCanInvite ?? false)) eventPatch.coordinatorsCanInvite = coordinatorsCanInvite;
    if (deadline !== deadlineToDate(event.rsvpDeadline)) {
      if (deadline && deadline < todayDate()) errors.push('The reply deadline cannot be in the past.');
      else if (deadline && start && deadline > start.slice(0, 10)) errors.push('The reply deadline must be on or before the day of the event.');
      else eventPatch.rsvpDeadline = dateToDeadline(deadline);
    }
    if (askParty !== (event.askPartySize === true)) eventPatch.askPartySize = askParty;
    const lim = parseLimit(limitOn, limit);
    if (lim.error) errors.push(lim.error);
    else if (lim.value !== (event.maxExtraGuests ?? null)) eventPatch.maxExtraGuests = lim.value;
    if (Object.keys(eventPatch).length > 0) {
      const err = await updateEvent(id, eventPatch);
      if (err) errors.push(err);
    }

    const startIso = start ? new Date(start).toISOString() : '';
    const endIso = end ? new Date(end).toISOString() : '';
    const dateChanged = startIso !== new Date(event.startsAt).toISOString() || (endIso !== '' && endIso !== new Date(event.endsAt).toISOString());
    if (dateChanged && event.functionId) {
      if (!start) errors.push('Add a start date and time.');
      else if (new Date(start).getTime() <= Date.now()) errors.push('The new start must be in the future.');
      else if (end && new Date(end).getTime() <= new Date(start).getTime()) errors.push('The end must be after the start.');
      else {
        const err = await updateSchedule(event.functionId, startIso, endIso || new Date(new Date(start).getTime() + 3 * 3600 * 1000).toISOString());
        if (err) errors.push(err);
      }
    }

    const venueChanged =
      venue.name !== event.venueName || venue.address !== event.venueAddress ||
      venue.latitude !== (event.latitude ?? null) || venue.longitude !== (event.longitude ?? null);
    if (venueChanged && event.functionId) {
      const err = await updateVenue(event.functionId, { ...venue, name: venue.name.trim(), address: venue.address.trim() });
      if (err) errors.push(err);
    }

    if (linkChanged) {
      const res = await setInviteLinksActive(id, linkOn);
      if (res.error) errors.push(res.error);
      if (res.token) setNewLink(`${window.location.origin}/i/${res.token}`);
      setLinkChanged(false);
    }

    setBusy(false);
    setMessage(errors.length ? { kind: 'error', text: errors.join(' ') } : { kind: 'ok', text: 'Saved.' });
  };

  const cancelEvent = async () => {
    setBusy(true);
    setMessage(null);
    const err = await updateEvent(id, { status: 'cancelled', cancelMessage: cancelNote.trim() || null });
    setBusy(false);
    setMessage(err ? { kind: 'error', text: err } : { kind: 'ok', text: 'The event is cancelled. Guests will see the message.' });
  };

  const postpone = async () => {
    setBusy(true);
    setMessage(null);
    const err = await updateEvent(id, { status: 'postponed' });
    setBusy(false);
    setMessage(err ? { kind: 'error', text: err } : { kind: 'ok', text: 'The event is postponed. Guests are told. Set a new date above to bring it back.' });
  };

  const remove = async () => {
    setBusy(true);
    const err = await deleteEvent(id, confirmText);
    setBusy(false);
    if (err) return setMessage({ kind: 'error', text: err });
    navigate(ROUTES.events);
  };

  const isCancelled = event.status === 'cancelled';

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <form className="stack" onSubmit={save}>
        <section className="card stack" aria-labelledby="basics-h">
          <h2 id="basics-h">Event details</h2>
          <label className="field">
            Name
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
          </label>
          <VenueSearch value={venue} onChange={setVenue} />
        </section>

        <section className="card stack" aria-labelledby="when-h">
          <h2 id="when-h">Date and time</h2>
          {event.status === 'postponed' && <p className="small" role="status">This event is postponed. Pick a new start to make it active again.</p>}
          <label className="field">
            Starts
            <input type="datetime-local" value={start} min={toLocalInput(new Date().toISOString())} onChange={(e) => setStart(e.target.value)} disabled={event.status === 'cancelled' || event.status === 'archived'} />
          </label>
          <label className="field">
            Ends
            <input type="datetime-local" value={end} min={start || toLocalInput(new Date().toISOString())} onChange={(e) => setEnd(e.target.value)} disabled={event.status === 'cancelled' || event.status === 'archived'} />
          </label>
          <p className="small muted">Changing the date tells every guest and asks people who said yes or maybe to confirm again.</p>
        </section>

        <section className="card stack" aria-labelledby="replies-h">
          <h2 id="replies-h">Replies</h2>
          <label className="field">
            Reply by
            <input type="date" min={todayDate()} max={start ? start.slice(0, 10) : undefined} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            <span className="small muted">Guests can reply until the end of this day. Clear it to close replies at the start.</span>
          </label>
          <GuestOptions askParty={askParty} onAskParty={setAskParty} limitOn={limitOn} onLimitOn={setLimitOn} limit={limit} onLimit={setLimit} />
          <p className="small muted">Changes apply to new replies. People who already said yes keep their reply and can update their numbers.</p>
        </section>

        <section className="card stack" aria-labelledby="perm-h">
          <h2 id="perm-h">Who can invite people</h2>
          <label className="field">
            Invitations
            <select value={coordinatorsCanInvite ? 'coordinators' : 'admins'} onChange={(e) => setCoordinatorsCanInvite(e.target.value === 'coordinators')}>
              <option value="coordinators">Coordinators and admins</option>
              <option value="admins">Only admins</option>
            </select>
          </label>
        </section>

        <section className="card stack" aria-labelledby="link-h">
          <h2 id="link-h">Invitation link</h2>
          <label style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minHeight: '2.75rem' }}>
            <input
              type="checkbox"
              checked={linkOn}
              onChange={(e) => { setLinkOn(e.target.checked); setLinkChanged(true); }}
              style={{ width: '1.25rem', height: '1.25rem' }}
            />
            Invitation link is active
          </label>
          <p className="small muted">
            Turning this off revokes the shared links, so new people cannot join from them. Existing guests are not affected.
            Turning it on creates a new link.
          </p>
          {newLink && (
            <p className="small">New link: <a href={newLink}>{newLink}</a></p>
          )}
        </section>

        {message && (
          <p role="status" className={message.kind === 'ok' ? 'chip chip-green' : 'field-error'} style={{ justifySelf: 'start' }}>
            {message.text}
          </p>
        )}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>

      <section className="card stack" aria-labelledby="danger-h" style={{ borderColor: 'var(--danger, #e03131)' }}>
        <h2 id="danger-h">Postpone, cancel or delete</h2>
        {event.status === 'active' && (
          <>
            <p className="small muted">Not sure of the new date yet? Postpone tells guests the event is on hold.</p>
            <button type="button" className="btn btn-secondary" style={{ justifySelf: 'start' }} disabled={busy} onClick={() => void postpone()}>
              Postpone event
            </button>
          </>
        )}
        {isCancelled ? (
          <p role="status">This event is cancelled.</p>
        ) : (
          <>
            <label className="field">
              Message for guests (optional)
              <textarea rows={2} value={cancelNote} onChange={(e) => setCancelNote(e.target.value)} />
            </label>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ justifySelf: 'start' }}
              disabled={busy}
              onClick={() => void cancelEvent()}
            >
              Cancel event
            </button>
          </>
        )}
        <label className="field">
          Type the event name to delete it
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder={event.title} />
        </label>
        <button
          type="button"
          className="btn btn-primary"
          style={{ justifySelf: 'start', background: '#e03131' }}
          disabled={busy || confirmText !== event.title}
          onClick={() => void remove()}
        >
          Delete event
        </button>
        <p className="small muted">Deleting removes the event for everyone. You can restore it for 30 days after deleting.</p>
      </section>
    </div>
  );
}
