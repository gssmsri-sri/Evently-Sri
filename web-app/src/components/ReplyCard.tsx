import { useEffect, useState, type ReactNode } from 'react';
import type { PartyReply } from '../lib/workspace';

type Answer = 'accepted' | 'maybe' | 'declined';
const ANSWERS: { value: Answer; label: string }[] = [
  { value: 'accepted', label: 'Yes' },
  { value: 'maybe', label: 'Maybe' },
  { value: 'declined', label: 'No' },
];

const REPLY_CLASS: Record<Answer, string> = { accepted: 'btn-yes', maybe: 'btn-maybe', declined: 'btn-no' };

interface Props {
  /** The person's current reply, if any. */
  current?: Answer | 'pending' | 'waitlisted' | null;
  /** The event asks how many adults and kids are coming. */
  askParty: boolean;
  /** The most people they may bring besides themselves, or null for no limit. */
  maxExtra: number | null;
  /** What they gave last time, to pre-fill the form. */
  saved?: { adults?: number | null; kids?: number | null; guests?: number };
  disabled?: boolean;
  /** Returns an error message, or null when the reply was saved. */
  onSubmit: (answer: Answer, party?: PartyReply) => Promise<string | null>;
  children?: ReactNode;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number.isFinite(n) ? n : min)));

/**
 * Yes / Maybe / No buttons. When the event asks for party details, a yes opens a small form first:
 * adults (including the person replying) and kids, or one number of extra guests.
 */
export function ReplyCard({ current, askParty, maxExtra, saved, disabled, onSubmit, children }: Props) {
  const needsDetails = askParty || maxExtra !== null;
  const [openYes, setOpenYes] = useState(false);
  const [adults, setAdults] = useState(saved?.adults ?? 1);
  const [kids, setKids] = useState(saved?.kids ?? 0);
  const [guests, setGuests] = useState(saved?.guests ?? 0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // Keep the form in step with what is saved (for example after a live update).
  useEffect(() => {
    setAdults(saved?.adults ?? 1);
    setKids(saved?.kids ?? 0);
    setGuests(saved?.guests ?? 0);
  }, [saved?.adults, saved?.kids, saved?.guests]);

  const showForm = needsDetails && (openYes || current === 'accepted');
  const extraPeople = askParty ? adults + kids - 1 : guests;
  const overLimit = maxExtra !== null && extraPeople > maxExtra;

  const submit = async (answer: Answer) => {
    setError('');
    setDone(false);
    if (answer === 'accepted' && needsDetails) {
      if (askParty && adults < 1) return setError('At least one adult is coming: you.');
      if (overLimit) return setError(`You can bring up to ${maxExtra} ${maxExtra === 1 ? 'person' : 'people'} besides yourself.`);
    }
    setBusy(true);
    const party: PartyReply | undefined =
      answer === 'accepted' && needsDetails ? (askParty ? { adults, kids } : { guests }) : undefined;
    const err = await onSubmit(answer, party);
    setBusy(false);
    if (err) return setError(err);
    setOpenYes(false);
    setDone(true);
  };

  const press = (answer: Answer) => {
    if (answer === 'accepted' && needsDetails && current !== 'accepted') {
      setOpenYes(true);
      setError('');
      return;
    }
    if (answer !== 'accepted') setOpenYes(false);
    void submit(answer);
  };

  return (
    <div className="stack">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
        {ANSWERS.map((a) => (
          <button
            key={a.value}
            type="button"
            aria-pressed={current === a.value || (a.value === 'accepted' && openYes)}
            className={`btn ${REPLY_CLASS[a.value]}`}
            disabled={busy || disabled}
            onClick={() => press(a.value)}
          >
            {a.label}
          </button>
        ))}
      </div>

      {showForm && (
        <fieldset style={{ border: '1px solid var(--line)', borderRadius: '0.5rem', padding: '0.75rem 1rem', display: 'grid', gap: '0.75rem', margin: 0 }}>
          <legend style={{ fontWeight: 600, padding: '0 0.25rem' }}>Who is coming?</legend>
          {askParty ? (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <label className="field">
                  Adults (including you)
                  <input type="number" inputMode="numeric" min={1} max={50} value={adults} onChange={(e) => setAdults(clamp(Number(e.target.value), 0, 50))} />
                </label>
                <label className="field">
                  Kids (under 12)
                  <input type="number" inputMode="numeric" min={0} max={50} value={kids} onChange={(e) => setKids(clamp(Number(e.target.value), 0, 50))} />
                </label>
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                For example, you, your wife and 2 kids is 2 adults and 2 kids.
                {maxExtra !== null && ` You can bring up to ${maxExtra} ${maxExtra === 1 ? 'person' : 'people'} besides yourself.`}
              </p>
            </>
          ) : (
            <label className="field">
              How many people are you bringing (besides you)?
              <input type="number" inputMode="numeric" min={0} max={maxExtra ?? 50} value={guests} onChange={(e) => setGuests(clamp(Number(e.target.value), 0, 50))} />
              <span className="small muted">You can bring up to {maxExtra} {maxExtra === 1 ? 'person' : 'people'}.</span>
            </label>
          )}
          {overLimit && <p className="field-error" role="alert" style={{ margin: 0 }}>That is more than the {maxExtra} you can bring.</p>}
          {current === 'accepted' && askParty && saved?.adults == null && (
            <p className="small" style={{ margin: 0 }}>You said yes before the host asked for numbers. Please add them and save.</p>
          )}
          <button type="button" className="btn btn-primary" style={{ justifySelf: 'start' }} disabled={busy || disabled || overLimit} onClick={() => void submit('accepted')}>
            {busy ? 'Saving…' : current === 'accepted' ? 'Save numbers' : 'Confirm yes'}
          </button>
        </fieldset>
      )}

      {current === 'accepted' && !showForm && !error && done && <p role="status" className="small">Saved.</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
      {children}
    </div>
  );
}
