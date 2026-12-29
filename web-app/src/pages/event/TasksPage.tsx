import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { TASK_LABEL, initials, isOpenTask, isOverdue, type Priority, type Task, type TaskStatus } from '../../lib/model';
import { useSession } from '../../lib/session';
import { ReplyPrompt } from '../../components/ReplyPrompt';
import { useWorkspace } from '../../lib/workspace';
import { NotFoundInline } from '../NotFoundPage';
import { EmptyState } from '../../components/EmptyState';
import { Icon } from '../../components/Icon';
import { ClaimButton } from '../../components/ClaimButton';

type Filter = 'All' | 'Open' | 'Mine' | 'Overdue' | 'Blocked';
const FILTERS: Filter[] = ['All', 'Open', 'Mine', 'Overdue', 'Blocked'];

const match: Record<Filter, (t: Task, me: string) => boolean> = {
  All: () => true,
  Open: isOpenTask,
  Mine: (t, me) => t.assigneeIds.includes(me),
  Overdue: (t) => isOverdue(t),
  Blocked: (t) => t.status === 'blocked',
};

const BOARD: TaskStatus[] = ['not_started', 'in_progress', 'blocked', 'completed'];

/** One task on the board: the whole card opens the task details. */
function BoardCard({ t, canAdd, nameOf }: { t: Task; canAdd: boolean; nameOf: (id: string) => string }) {
  return (
    <Link to={ROUTES.eventTask(t.eventId, t.id)} className="card-link card" style={{ display: 'grid', gap: '0.375rem', padding: '0.75rem' }}>
      <strong style={{ textDecoration: t.status === 'completed' ? 'line-through' : undefined, overflowWrap: 'anywhere' }}>{t.title}</strong>
      <span className="small muted">
        {t.assigneeIds.length ? t.assigneeIds.map(nameOf).join(', ') : 'Unassigned'}
        {t.dueDate && ` · Due ${t.dueDate}`}
      </span>
      <span className="avatar-row">
        {t.assigneeIds.map((a) => (
          <span key={a} className="avatar" title={nameOf(a)} aria-label={nameOf(a)} style={{ background: 'var(--soft)' }}>{initials(nameOf(a))}</span>
        ))}
      </span>
      {(isOverdue(t) || (canAdd && t.hiddenFromGuests)) && (
        <span style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
          {isOverdue(t) && <span className="chip chip-red">Overdue</span>}
          {canAdd && t.hiddenFromGuests && <span className="chip chip-soft">Hidden from guests</span>}
        </span>
      )}
    </Link>
  );
}

/** S09: task list with filters. Overdue sorts first, then due date, then priority. Admins and coordinators can add tasks. */
export default function TasksPage() {
  const { id = '' } = useParams();
  const { user } = useSession();
  const { eventById, tasksFor, profileById, myRole, createTask, canContribute } = useWorkspace();
  const [filter, setFilter] = useState<Filter>('All');
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [assignees, setAssignees] = useState<string[]>([]);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const event = eventById(id);
  if (!event) return <NotFoundInline />;

  const canAdd = myRole(id) === 'admin' || myRole(id) === 'coordinator';
  // Admins and coordinators see every task so they can assign them; members see their own.
  // Every member sees every task; the database hides the ones an organiser has hidden from guests.
  const all = tasksFor(id);
  const order = { high: 0, medium: 1, low: 2 } as const;
  const list = all
    .filter((t) => match[filter](t, user!.id))
    .sort((a, b) =>
      Number(a.status === 'completed') - Number(b.status === 'completed') ||
      Number(isOverdue(b)) - Number(isOverdue(a)) ||
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
      order[a.priority] - order[b.priority],
    );
  // Only accepted members (and admins) can own tasks; the database rejects anyone else.
  const people = event.members
    .filter((m) => m.role === 'admin' || m.rsvp === 'accepted')
    .map((m) => profileById(m.userId))
    .filter((p): p is NonNullable<typeof p> => p !== undefined)
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  const toggleAssignee = (userId: string) =>
    setAssignees((cur) => (cur.includes(userId) ? cur.filter((x) => x !== userId) : [...cur, userId]));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await createTask(id, { title, dueDate: dueDate || null, priority, assigneeIds: assignees, hiddenFromGuests: hidden });
    setBusy(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    setTitle('');
    setDueDate('');
    setPriority('medium');
    setAssignees([]);
    setHidden(false);
    setAdding(false);
  };

  return (
    <div className="stack">
      <ReplyPrompt eventId={id} what="see and work on tasks" />
      <div className="section-title">
        <h2>Tasks</h2>
        {canAdd && !adding && (
          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: '2.25rem' }}
            aria-expanded={false}
            onClick={() => { setAdding(true); setError(''); }}
          >
            + Add task
          </button>
        )}
      </div>

      {canAdd && adding && (
        <form className="card stack" onSubmit={save} aria-label="New task">
          <h3 className="form-section__title"><Icon name="tasks" /> New task</h3>
          <label className="field">
            Task
            <input autoFocus required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Confirm cake order" />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '1rem' }}>
            <label className="field">
              Due date
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </label>
            <label className="field">
              Priority
              <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="small muted" style={{ marginBottom: '0.5rem' }}>Assign to (first person is the owner)</legend>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.25rem 1rem' }}>
              {people.map((p) => (
                <label key={p.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', minHeight: '2.5rem' }}>
                  <input type="checkbox" checked={assignees.includes(p.id)} onChange={() => toggleAssignee(p.id)} style={{ width: '1.25rem', height: '1.25rem' }} />
                  {p.displayName}
                </label>
              ))}
            </div>
          </fieldset>
          <label style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', minHeight: '2.25rem' }}>
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} style={{ width: '1.125rem', height: '1.125rem' }} />
            Hide this task from guests (organisers and assignees still see it)
          </label>
          {error && <p className="field-error" role="alert">{error}</p>}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" style={{ flex: '1 1 10rem' }} disabled={busy || !title.trim()}>
              {busy ? 'Saving…' : 'Save task'}
            </button>
            <button type="button" className="btn btn-primary" style={{ flex: '1 1 10rem' }} onClick={() => { setAdding(false); setError(''); }}>
              Close
            </button>
          </div>
        </form>
      )}

      <div role="group" aria-label="Filter tasks" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={f === filter}
            className={`btn ${f === filter ? 'btn-primary' : 'btn-secondary'}`}
            style={{ minHeight: '2.25rem' }}
            onClick={() => setFilter(f)}
          >
            {f} ({all.filter((t) => match[f](t, user!.id)).length})
          </button>
        ))}
      </div>

      {filter === 'All' ? (
        // Swim lanes: one column per status, so the progress of the whole event reads at a glance.
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(13rem, 1fr))', gap: '0.75rem', alignItems: 'start' }}>
          {BOARD.map((status, i) => {
            const column = list.filter((t) => t.status === status);
            return (
              <section
                key={status}
                aria-labelledby={`col-${status}`}
                className={`stack lane lane-${(i % 4) + 1}`}
                style={{ minWidth: 0 }}
              >
                <div className="section-title" style={{ minHeight: '2.25rem' }}>
                  <h3 id={`col-${status}`}>{TASK_LABEL[status]}</h3>
                  <span className="chip">{column.length}</span>
                </div>
                {column.length === 0 && <p className="small muted">No tasks</p>}
                {column.map((t) => (
                  <div key={t.id} style={{ display: 'grid', gap: '0.375rem' }}>
                    <BoardCard t={t} canAdd={canAdd} nameOf={(a) => profileById(a)?.displayName ?? 'Guest'} />
                    {isOpenTask(t) && canContribute(id) && <ClaimButton taskId={t.id} />}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon="tasks" tint="mint" title="No tasks match this filter" text="Try another filter, or add a task." />
      ) : (
        <ul className="grid-2" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {list.map((t) => (
            <li key={t.id} style={{ display: 'grid', gap: '0.375rem', alignContent: 'start' }}>
              <Link to={ROUTES.eventTask(id, t.id)} className="card-link card task-row">
                <span style={{ minWidth: 0 }}>
                  <strong style={{ display: 'block', textDecoration: t.status === 'completed' ? 'line-through' : undefined }}>{t.title}</strong>
                  <span className="small muted">
                    {t.assigneeIds.length ? t.assigneeIds.map((a) => profileById(a)?.displayName ?? 'Guest').join(', ') : 'Unassigned'}
                    {t.dueDate && ` · Due ${t.dueDate}`}
                  </span>
                  <span className="avatar-row" style={{ marginTop: '0.375rem' }}>
                    {t.assigneeIds.map((a) => (
                      <span key={a} className="avatar" title={profileById(a)?.displayName ?? 'Guest'} aria-label={profileById(a)?.displayName ?? 'Guest'}
                        style={{ background: 'var(--soft)' }}>{initials(profileById(a)?.displayName ?? 'Guest')}</span>
                    ))}
                  </span>
                </span>
                <span style={{ display: 'grid', gap: '0.25rem', justifyItems: 'end' }}>
                  {isOverdue(t) && <span className="chip chip-red">Overdue</span>}
                  {canAdd && t.hiddenFromGuests && <span className="chip chip-soft">Hidden from guests</span>}
                  <span className="chip">{TASK_LABEL[t.status]}</span>
                </span>
              </Link>
              {isOpenTask(t) && canContribute(id) && <ClaimButton taskId={t.id} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
