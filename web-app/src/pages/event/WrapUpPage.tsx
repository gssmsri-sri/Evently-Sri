import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { today } from '../../lib/model';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';

type Choice = 'keep' | 'archive' | 'delete';

/** S15: wrap up an event after it happens. Archive and delete are saved to the database. */
export default function WrapUpPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { eventById, tasksFor, photos, files, myRole, updateEvent, deleteEvent } = useWorkspace();
  const event = eventById(id);
  const [choice, setChoice] = useState<Choice>('keep');
  const [understood, setUnderstood] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!event) return <NotFoundInline />;
  if (myRole(id) !== 'admin') {
    return (
      <section className="card stack">
        <h2>Only admins can open the event summary</h2>
        <p className="muted">Ask an event admin to close or archive this event.</p>
      </section>
    );
  }

  const eventTasks = tasksFor(id);
  const completed = eventTasks.filter((t) => t.status === 'completed').length;
  const open = eventTasks.length - completed;
  const yes = event.members.filter((m) => m.rsvp === 'accepted').length;
  const pics = photos.filter((p) => p.eventId === id).length;
  const docs = files.filter((f) => f.eventId === id).length;
  const ready = choice === 'keep' || understood;

  // Keep leaves the event as it is. Archive and delete change the database.
  const finish = async () => {
    setError(null);
    if (choice === 'keep') return setDone('Kept active. Nothing has changed.');
    setBusy(true);
    if (choice === 'archive') {
      const err = await updateEvent(id, { status: 'archived' });
      setBusy(false);
      return err ? setError(err) : setDone('Archived. Everyone can still read the event.');
    }
    const err = await deleteEvent(id, event.title);
    setBusy(false);
    if (err) return setError(err);
    navigate(ROUTES.events);
  };

  const options: { value: Choice; label: string; hint: string }[] = [
    { value: 'keep', label: 'Keep active', hint: 'Stays open so people can still add photos and files.' },
    { value: 'archive', label: 'Archive', hint: 'Moves it to Past. Everyone can still read it.' },
    { value: 'delete', label: 'Delete', hint: 'Removes the event and all its data for everyone.' },
  ];

  return (
    <div className="stack" style={{ maxWidth: 720 }}>
      <section className="card stack" aria-labelledby="summary-h">
        <h2 id="summary-h">Summary</h2>
        <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(8rem, 1fr))', gap: '1rem', margin: 0 }}>
          <div><dt className="small muted">Guests who said yes</dt><dd style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{yes}</dd></div>
          <div><dt className="small muted">Tasks done</dt><dd style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{completed}/{eventTasks.length}</dd></div>
          <div><dt className="small muted">Photos</dt><dd style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{pics}</dd></div>
          <div><dt className="small muted">Files</dt><dd style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700 }}>{docs}</dd></div>
        </dl>
        {open > 0 && (
          <p className="field-error">{open} {open === 1 ? 'task is' : 'tasks are'} still open. <Link to={ROUTES.eventTasks(id)}>Review tasks</Link></p>
        )}
        <p className="small muted">Event date: {today() === event.startsAt.slice(0, 10) ? 'today' : event.startsAt.slice(0, 10)}</p>
      </section>

      <section className="card stack" aria-labelledby="choice-h">
        <h2 id="choice-h">What next?</h2>
        {options.map((o) => (
          <label key={o.value} className="card" style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', boxShadow: 'none', cursor: 'pointer', border: choice === o.value ? '2px solid var(--brand)' : '1px solid var(--line)' }}>
            <input
              type="radio"
              name="wrap-choice"
              value={o.value}
              checked={choice === o.value}
              onChange={() => { setChoice(o.value); setUnderstood(false); setDone(null); }}
              style={{ width: '1.25rem', height: '1.25rem', marginTop: '0.2rem' }}
            />
            <span>
              <strong>{o.label}</strong>
              <span className="small muted" style={{ display: 'block' }}>{o.hint}</span>
            </span>
          </label>
        ))}

        {choice === 'delete' && (
          <label style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', minHeight: '2.75rem' }}>
            <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} style={{ width: '1.25rem', height: '1.25rem' }} />
            I understand this cannot be undone.
          </label>
        )}

        {done && <p role="status" className="chip chip-green" style={{ justifySelf: 'start' }}>{done}</p>}
        {error && <p className="field-error" role="alert">{error}</p>}

        <button
          type="button"
          className={choice === 'delete' ? 'btn btn-secondary' : 'btn btn-primary'}
          style={{ justifySelf: 'start' }}
          disabled={!ready || busy}
          onClick={() => void finish()}
        >
          {choice === 'keep' ? 'Keep active' : choice === 'archive' ? 'Archive event' : 'Delete event'}
        </button>
      </section>
    </div>
  );
}
