import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { TINT, type EventType } from '../../lib/model';
import { EventTypeIcon } from '../../components/Icon';
import { useWorkspace } from '../../lib/workspace';
import { EMPTY_VENUE, type VenueChoice } from '../../lib/venue';
import { VenueSearch } from '../../components/VenueSearch';
import { GuestOptions, parseLimit } from '../../components/GuestOptions';
import { FormSection, Segmented, StepProgress, SummaryRow } from '../../components/FormParts';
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

  const typeLabel = TYPES.find((t) => t.value === type)?.label ?? '';
  const when = (v: string) => (v ? new Date(v).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

  return (
    <div className="stack" style={{ maxWidth: 640 }}>
      <div>
        <h1>{step === 3 ? 'Review your event' : 'Create an event'}</h1>
      </div>
      <StepProgress step={step} total={3} labels={['What', 'When and where', 'Review']} />

      <form className="stack" onSubmit={step === 3 ? save : next}>
        {step === 1 && (
          <FormSection icon="spark" title="About the event">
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
          </FormSection>
        )}

        {step === 2 && (
          <>
            <FormSection icon="calendar" title="Date and time">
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
            </FormSection>
            <FormSection icon="users" title="Guests and their families">
              <GuestOptions askParty={askParty} onAskParty={setAskParty} limitOn={limitOn} onLimitOn={setLimitOn} limit={limit} onLimit={setLimit} />
            </FormSection>
            <FormSection icon="eye" title="Who can see the guest list?">
              <Segmented
                name="show-attendees"
                legend="Who can see the guest list?"
                value={showAttendees ? 'all' : 'hosts'}
                options={[{ value: 'all', label: 'Everyone' }, { value: 'hosts', label: 'Hosts only' }]}
                onChange={(v) => setShowAttendees(v === 'all')}
              />
              <p className="small muted">
                {showAttendees
                  ? 'Replies and attendees are visible to all guests.'
                  : 'Only admins and coordinators see replies and attendees.'}
              </p>
            </FormSection>
            <FormSection icon="pin" title="Venue">
              <VenueSearch value={venue} onChange={setVenue} />
            </FormSection>
          </>
        )}

        {step === 3 && (
          <>
            <div className={`card ${TINT[type]} summary-hero`}>
              <span className="lp-badge" style={{ background: '#fff' }}><EventTypeIcon type={type} /></span>
              <div><b>{title || 'Untitled event'}</b><small>{typeLabel}</small></div>
            </div>
            <section className="card">
              {description.trim() && <SummaryRow icon="chat" tint="lavender" label="Description" value={description.trim()} onEdit={() => setStep(1)} />}
              <SummaryRow icon="calendar" tint="peach" label="Starts" value={when(start) || '—'} onEdit={() => setStep(2)} />
              <SummaryRow icon="clock" tint="sky" label="Ends · Reply by" value={`${end ? when(end) : 'No end time'} · ${rsvpDeadline || 'Until the start'}`} onEdit={() => setStep(2)} />
              <SummaryRow icon="pin" tint="mint" label="Venue" value={venue.name ? `${venue.name}${venue.address ? `, ${venue.address}` : ''}` : 'Not added'} onEdit={() => setStep(2)} />
              <SummaryRow icon="users" tint="lavender" label="Guests" value={`${askParty ? 'Asks for adults and kids' : 'Guest numbers not asked'}${limitOn ? `, up to ${limit} extra per guest` : ''}`} onEdit={() => setStep(2)} />
              <SummaryRow icon="eye" tint="rose" label="Guest list" value={showAttendees ? 'Shown to everyone' : 'Only admins and coordinators'} onEdit={() => setStep(2)} />
            </section>
          </>
        )}

        {error && <p className="field-error" role="alert">{error}</p>}

        <div className="action-bar">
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
