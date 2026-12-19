import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import type { EventType } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { EMPTY_VENUE, type VenueChoice } from '../../lib/venue';
import { VenueSearch } from '../../components/VenueSearch';
import { GuestOptions, parseLimit } from '../../components/GuestOptions';
import { dateToDeadline, dayOf, todayDate } from '../../lib/deadline';

type Step = 1 | 2 | 3;
const TYPES: { label: string; value: EventType }[] = [
  { label: 'Birthday', value: 'birthday' },
  { label: 'Wedding', value: 'wedding' },
  { label: 'Housewarming', value: 'housewarming' },
  { label: 'Party', value: 'party' },
  { label: 'Trip', value: 'trip' },
  { label: 'Other', value: 'other' },
];
const DESCRIPTION_MAX = 400;

/** Local date and time in the format datetime-local inputs use: YYYY-MM-DDTHH:mm. */
function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** S04: three steps. Saving creates the event and its first function in the database. */
export default function CreateEventPage() {
  const navigate = useNavigate();
  const { createEvent } = useWorkspace();
  const [step, setStep] = useState<Step>(1);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<EventType>('birthday');
  const [description, setDescription] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [rsvpDeadline, setRsvpDeadline] = useState('');
  const [showAttendees, setShowAttendees] = useState(true);
  const [askParty, setAskParty] = useState(false);
  const [limitOn, setLimitOn] = useState(false);
  const [limit, setLimit] = useState('2');
  const [venue, setVenue] = useState<VenueChoice>(EMPTY_VENUE);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Earliest allowed date and time: now. Past dates are greyed out in the picker.
  const now = toLocalInput(new Date());

  const next = (e: FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (!title.trim()) return setError('Give the event a name.');
      if (description.length > DESCRIPTION_MAX) return setError(`The description can be at most ${DESCRIPTION_MAX} characters.`);
    }
    if (step === 2) {
      if (!start) return setError('Add a start date and time.');
      const startAt = new Date(start);
      if (startAt.getTime() < Date.now()) return setError('The start must be in the future.');
      if (end && new Date(end).getTime() <= startAt.getTime()) return setError('The end must be after the start.');
      if (rsvpDeadline) {
        if (rsvpDeadline < todayDate()) return setError('The RSVP deadline cannot be in the past.');
        if (rsvpDeadline > dayOf(start)) return setError('The RSVP deadline must be on or before the day of the event.');
      }
      const lim = parseLimit(limitOn, limit);
      if (lim.error) return setError(lim.error);
    }
    setError('');
    setStep((s) => (s < 3 ? ((s + 1) as Step) : s));
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await createEvent({
      title: title.trim(),
      type,
      description: description.trim(),
      startsAt: new Date(start).toISOString(),
      endsAt: end ? new Date(end).toISOString() : undefined,
      rsvpDeadline: dateToDeadline(rsvpDeadline),
      showAttendees,
      askPartySize: askParty,
      maxExtraGuests: parseLimit(limitOn, limit).value,
      venueName: venue.name.trim(),
      venueAddress: venue.address.trim(),
      venueLatitude: venue.latitude,
      venueLongitude: venue.longitude,
    });
    setBusy(false);
    if (res.error) return setError(res.error);
    if (res.id) navigate(ROUTES.eventPeople(res.id));
  };

  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div>
        <h1>Create an event</h1>
        <p className="muted small">Step {step} of 3</p>
      </div>

      <ol style={{ display: 'flex', gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }} aria-label="Steps">
        {['What', 'When and where', 'Review'].map((label, i) => (
          <li key={label} className={`chip ${i + 1 === step ? 'tint-rose' : ''}`} aria-current={i + 1 === step}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      <form className="card stack" onSubmit={step === 3 ? save : next}>
        {step === 1 && (
          <>
            <label className="field">
              Event name
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event Name" autoFocus />
            </label>
            <label className="field">
              Type
              <select value={type} onChange={(e) => setType(e.target.value as EventType)}>
                {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="field">
              Description (optional)
              <textarea
                rows={4}
                maxLength={DESCRIPTION_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this event about?"
                aria-describedby="description-count"
              />
              <span id="description-count" className="small muted" style={{ textAlign: 'right' }}>
                {description.length}/{DESCRIPTION_MAX}
              </span>
            </label>
          </>
        )}

        {step === 2 && (
          <>
            <label className="field">
              Starts
              <input type="datetime-local" min={now} value={start} onChange={(e) => setStart(e.target.value)} />
              <span className="small muted">Past dates and times cannot be chosen.</span>
            </label>
            <label className="field">
              Ends (optional)
              <input type="datetime-local" min={start || now} value={end} onChange={(e) => setEnd(e.target.value)} />
              <span className="small muted">Must be after the start.</span>
            </label>
            <label className="field">
              Reply by (optional)
              <input
                type="date"
                min={todayDate()}
                max={start ? dayOf(start) : undefined}
                value={rsvpDeadline}
                onChange={(e) => setRsvpDeadline(e.target.value)}
              />
              <span className="small muted">Guests can reply until the end of this day. Leave empty to close replies at the start.</span>
            </label>
            <GuestOptions askParty={askParty} onAskParty={setAskParty} limitOn={limitOn} onLimitOn={setLimitOn} limit={limit} onLimit={setLimit} />
            <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: '0.5rem' }}>
              <legend style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Who can see the guest list?</legend>
              <label style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minHeight: '2.75rem' }}>
                <input type="radio" name="show-attendees" checked={showAttendees} onChange={() => setShowAttendees(true)} />
                Show to everyone: replies and attendees are visible to all guests
              </label>
              <label style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minHeight: '2.75rem' }}>
                <input type="radio" name="show-attendees" checked={!showAttendees} onChange={() => setShowAttendees(false)} />
                Hide: only admins and coordinators see replies and attendees
              </label>
            </fieldset>
            <VenueSearch value={venue} onChange={setVenue} />
          </>
        )}

        {step === 3 && (
          <dl style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.5rem 1rem', margin: 0 }}>
            <dt className="muted">Name</dt><dd style={{ margin: 0 }}>{title || '—'}</dd>
            <dt className="muted">Type</dt><dd style={{ margin: 0 }}>{TYPES.find((t) => t.value === type)?.label}</dd>
            <dt className="muted">Description</dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}>{description.trim() || '—'}</dd>
            <dt className="muted">Starts</dt><dd style={{ margin: 0 }}>{start ? start.replace('T', ' ') : '—'}</dd>
            <dt className="muted">Ends</dt><dd style={{ margin: 0 }}>{end ? end.replace('T', ' ') : '—'}</dd>
            <dt className="muted">RSVP by</dt><dd style={{ margin: 0 }}>{rsvpDeadline || 'Until the start'}</dd>
            <dt className="muted">Guest numbers</dt><dd style={{ margin: 0 }}>{askParty ? 'Asks for adults and kids' : 'Not asked'}{limitOn ? `, up to ${limit} extra per guest` : ''}</dd>
            <dt className="muted">Venue</dt><dd style={{ margin: 0 }}>{venue.name ? `${venue.name}${venue.address ? `, ${venue.address}` : ''}` : '—'}</dd>
            <dt className="muted">Attendees</dt><dd style={{ margin: 0 }}>{showAttendees ? 'Shown to everyone' : 'Only admins and coordinators'}</dd>
          </dl>
        )}

        {error && <p className="field-error" role="alert">{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
          {step > 1 ? (
            <button type="button" className="btn btn-secondary" onClick={() => setStep((s) => (s - 1) as Step)}>Back</button>
          ) : (
            <Link to={ROUTES.events} className="btn btn-secondary">Cancel</Link>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {step === 3 ? (busy ? 'Creating…' : 'Create event') : 'Next'}
          </button>
        </div>
      </form>
    </div>
  );
}
