import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { createEvent, type NewEvent } from '../store/actions';
import { isPastStart, toLocal, validateTimes } from '../store/rules';
import { Button, Card, Check, Field, PageHeader } from '../components/ui';
import { fmtDate, fmtTime } from '../components/util';

export const EVENT_TYPES: Record<string, string> = {
  Birthday: '🎂', Wedding: '💍', Anniversary: '💞', Housewarming: '🏠', Religious: '🙏', Graduation: '🎓',
  Corporate: '💼', Family: '👨‍👩‍👧', Trip: '✈️', 'School/College': '🏫', Sports: '🏅', Party: '🎉', Conference: '🎤', Other: '📌',
};

const DRAFT_KEY = 'event-workspace-r0-form';
const blank: NewEvent = {
  title: '', type: 'Birthday', emoji: '🎂', description: '', startsAt: '', endsAt: '',
  venue: { name: '', address: '' }, isPublic: false,
};

/** EVT-1: end defaults to start plus 3 hours. */
function plusHours(local: string, hours: number) {
  const d = new Date(local);
  d.setHours(d.getHours() + hours);
  return toLocal(d);
}

function loadDraft(): NewEvent {
  try {
    return { ...blank, ...JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') };
  } catch {
    return blank;
  }
}

export function CreateEvent() {
  const { update, state } = useStore();
  const navigate = useNavigate();
  const [form, setForm] = useState(loadDraft);
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<NewEvent>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
    } catch {
      // the form still works without saving
    }
  }, [form]);

  const titleError = form.title.trim() ? undefined : 'Give the event a name.';
  const timeError =
    validateTimes(form.startsAt, form.endsAt) ??
    (isPastStart(form.startsAt, state.now)
      ? `The start is in the past. Pick a time after ${fmtDate(state.now)}, ${fmtTime(state.now)}.`
      : undefined);
  const error = step === 0 ? titleError : step === 1 ? timeError : undefined;

  const next = () => {
    if (error) return setTried(true);
    setTried(false);
    setStep(step + 1);
  };

  const create = () => {
    const id = update((d) =>
      createEvent(d, { ...form, title: form.title.trim(), endsAt: form.endsAt || plusHours(form.startsAt, 3) }),
    );
    localStorage.removeItem(DRAFT_KEY);
    navigate(`/events/${id}/invite`, { replace: true });
  };

  return (
    <>
      <PageHeader title="Create event" back />
      <form
        className="space-y-4 px-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (step < 2) next();
          else create();
        }}
      >
        <p className="text-sm text-muted">Step {step + 1} of 3 · {['What', 'When and where', 'Review'][step]}</p>

        {step === 0 && (
          <>
            <Field label="Event name" error={tried ? titleError : undefined}>
              <input value={form.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} />
            </Field>
            <Field label="Event type">
              <select value={form.type} onChange={(e) => set({ type: e.target.value, emoji: EVENT_TYPES[e.target.value] })}>
                {Object.entries(EVENT_TYPES).map(([t, icon]) => <option key={t} value={t}>{icon} {t}</option>)}
              </select>
            </Field>
            <Field label="Description (optional)">
              <textarea value={form.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-medium">More details</summary>
              <div className="space-y-3">
                <Field label="Instructions"><textarea value={form.instructions ?? ''} onChange={(e) => set({ instructions: e.target.value })} /></Field>
                <Field label="Dress code"><input value={form.dressCode ?? ''} onChange={(e) => set({ dressCode: e.target.value })} /></Field>
                <Field label="Budget"><input value={form.budget ?? ''} onChange={(e) => set({ budget: e.target.value })} /></Field>
                <Check label="Public event (private is the default)" checked={form.isPublic} onChange={(isPublic) => set({ isPublic })} />
              </div>
            </details>
          </>
        )}

        {step === 1 && (
          <>
            <Field label="Starts" error={tried ? timeError : undefined}>
              <input
                type="datetime-local"
                min={state.now}
                value={form.startsAt}
                onChange={(e) => set({ startsAt: e.target.value, endsAt: e.target.value ? plusHours(e.target.value, 3) : '' })}
              />
            </Field>
            <Field label="Ends">
              <input type="datetime-local" min={form.startsAt || state.now} value={form.endsAt}onChange={(e) => set({ endsAt: e.target.value })} />
            </Field>
            <Field label="Venue name"><input value={form.venue.name} onChange={(e) => set({ venue: { ...form.venue, name: e.target.value } })} /></Field>
            <Field label="Address"><input value={form.venue.address} onChange={(e) => set({ venue: { ...form.venue, address: e.target.value } })} /></Field>
            <p className="text-sm text-muted">Prototype: venue search and map pin are not connected. Type the venue by hand.</p>
          </>
        )}

        {step === 2 && (
          <Card className="space-y-1">
            <p className="text-lg font-bold">{form.emoji} {form.title}</p>
            <p>{form.type}</p>
            <p>{fmtDate(form.startsAt)} {fmtTime(form.startsAt)} to {form.endsAt && `${fmtDate(form.endsAt)} ${fmtTime(form.endsAt)}`}</p>
            <p>{[form.venue.name, form.venue.address].filter(Boolean).join(', ') || 'Venue to be set'}</p>
            {form.description && <p className="text-muted">{form.description}</p>}
          </Card>
        )}

        <div className="flex gap-2">
          {step > 0 && <Button variant="secondary" onClick={() => setStep(step - 1)}>Back</Button>}
          <Button type="submit" className="flex-1">{step < 2 ? 'Next' : 'Create'}</Button>
        </div>
      </form>
    </>
  );
}
