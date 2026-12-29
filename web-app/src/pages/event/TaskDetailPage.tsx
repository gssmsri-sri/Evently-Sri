import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ROUTES } from '../../app/routes';
import { TASK_LABEL, byName, initials, isOverdue, type Priority, type Profile, type TaskStatus } from '../../lib/model';
import { useSession } from '../../lib/session';
import { ReplyPrompt } from '../../components/ReplyPrompt';
import { useWorkspace } from '../../lib/workspace';
import { MentionInput, mentionedUserIds, type Mentionable } from '../../components/MentionInput';
import { NotFoundInline } from '../NotFoundPage';
import { Icon } from '../../components/Icon';
import { InlineEmpty } from '../../components/EmptyState';
import { ClaimButton } from '../../components/ClaimButton';
import { isOpenTask } from '../../lib/model';

const STATUSES: TaskStatus[] = ['not_started', 'in_progress', 'blocked', 'completed'];

/** S10: one task. Every change is saved to the database, then the page reloads its data. */
export default function TaskDetailPage() {
  const { id = '', taskId = '' } = useParams();
  const { user } = useSession();
  const ws = useWorkspace();
  const event = ws.eventById(id);
  const task = ws.tasks.find((t) => t.id === taskId && t.eventId === id);
  const canManage = ws.myRole(id) === 'admin' || ws.myRole(id) === 'coordinator';
  const isAdmin = ws.myRole(id) === 'admin';
  const [body, setBody] = useState('');
  const [blockedReason, setBlockedReason] = useState('');
  const [askReason, setAskReason] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!event || !task) return <NotFoundInline />;
  const thread = ws.commentsFor(task.id);
  const mine = task.assigneeIds.includes(user!.id);
  // Organisers can change any task; other members only the tasks assigned to them (the database enforces this).
  // Completed tasks are read-only for everyone except admins. Discussion stays open.
  const canEdit = canManage || mine;
  const completedLock = task.status === 'completed' && !isAdmin;
  const locked = completedLock || !ws.canContribute(id) || !canEdit;
  // Only accepted members (and admins) can own tasks; the database rejects anyone else.
  const eventMembers = event.members
    .filter((m) => m.role === 'admin' || m.rsvp === 'accepted')
    .map((m) => ws.profileById(m.userId))
    .filter((p): p is Profile => p !== undefined)
    .sort((a, b) => byName(a.displayName, b.displayName));

  // Names in @ suggestions follow the guest-list rule: everyone for organisers, organisers only when the list is hidden.
  const seeEveryone = canManage || ws.canSeeAttendees(id);
  const mentionCandidates: Mentionable[] = event.members
    .filter((m) => m.userId !== user!.id && (seeEveryone || m.role === 'admin'))
    .map((m) => ({ userId: m.userId, name: ws.profileById(m.userId)?.displayName ?? '' }))
    .filter((c) => c.name);

  const run = async (action: Promise<string | null>) => {
    setBusy(true);
    const err = await action;
    setBusy(false);
    setError(err ?? '');
  };

  const chooseStatus = (status: TaskStatus) => {
    setError('');
    if (status === 'blocked') return setAskReason(true);
    setAskReason(false);
    // Leaving "blocked" clears the reason, so it no longer shows.
    void run(ws.updateTask(task.id, { status, blockedReason: null }));
  };

  const saveBlocked = (e: FormEvent) => {
    e.preventDefault();
    if (!blockedReason.trim()) return setError('Say what is blocking this task.');
    setAskReason(false);
    void run(ws.updateTask(task.id, { status: 'blocked', blockedReason: blockedReason.trim() }));
  };

  const post = (e: FormEvent) => {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBody('');
    void run(ws.addComment(id, task.id, text, mentionedUserIds(text, mentionCandidates)));
  };

  const toggleAssignee = (userId: string, on: boolean) => {
    const next = on ? [...task.assigneeIds, userId] : task.assigneeIds.filter((a) => a !== userId);
    void run(ws.setTaskAssignees(id, task.id, next));
  };

  return (
    <div className="stack" style={{ maxWidth: 760 }}>
      <Link to={ROUTES.eventTasks(id)} className="small icon-text"><Icon name="back" /> All tasks</Link>

      <section className="card stack">
        <div className="section-title" style={{ alignItems: 'flex-start' }}>
          <h1 style={{ fontSize: '1.375rem' }}>{task.title}</h1>
          {isOverdue(task) && <span className="chip chip-red">Overdue</span>}
        </div>

        {locked && ws.canContribute(id) && (
          <p className="card small" role="status" style={{ background: 'var(--soft)', boxShadow: 'none', margin: 0 }}>
            {!canEdit
              ? 'You can view this task but not change it. Only organisers and the people it is assigned to can update its status, assignees, due date or priority. You can still comment below.'
              : 'This task is completed, so only an admin can change it. You can still comment below.'}
          </p>
        )}

        {canManage && (
          <label style={{ display: 'flex', gap: '0.625rem', alignItems: 'center', minHeight: '2.25rem' }}>
            <input
              type="checkbox"
              checked={task.hiddenFromGuests}
              disabled={busy || locked}
              onChange={(e) => void run(ws.updateTask(task.id, { hiddenFromGuests: e.target.checked }))}
              style={{ width: '1.125rem', height: '1.125rem' }}
            />
            Hide this task from guests (organisers and assignees still see it)
          </label>
        )}

        {task.status === 'blocked' && task.blockedReason && (
          <div role="status" className="card" style={{ background: 'var(--soft)', boxShadow: 'none' }}>
            <p className="small muted">Blocked</p>
            <p style={{ overflowWrap: 'anywhere' }}>{task.blockedReason}</p>
          </div>
        )}

        {isOpenTask(task) && ws.canContribute(task.eventId) && (
          <div className="card stack" style={{ background: 'var(--soft)', boxShadow: 'none' }}>
            <p>No one has taken this task yet.</p>
            <ClaimButton taskId={task.id} />
          </div>
        )}

        {mine && task.status !== 'completed' && (
          <div className="card stack" style={{ background: 'var(--soft)', boxShadow: 'none' }}>
            <p>This task was assigned to you.</p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {task.status === 'not_started' && (
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void run(ws.updateTask(task.id, { status: 'in_progress' }))}>
                  Start task
                </button>
              )}
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => toggleAssignee(user!.id, false)}>
                Decline
              </button>
            </div>
          </div>
        )}

        <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small muted" style={{ marginBottom: '0.5rem' }}>Status</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))', gap: '0.5rem' }}>
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={task.status === s}
                className={`btn ${task.status === s ? 'btn-primary' : 'btn-secondary'}`}
                disabled={busy}
                onClick={() => chooseStatus(s)}
              >
                {TASK_LABEL[s]}
              </button>
            ))}
          </div>
        </fieldset>

        {askReason && (
          <form onSubmit={saveBlocked} className="stack">
            <label className="field">
              What is blocking it?
              <input autoFocus value={blockedReason} onChange={(e) => setBlockedReason(e.target.value)} />
            </label>
            <button type="submit" className="btn btn-primary">Save as blocked</button>
          </form>
        )}
        {error && <p className="field-error" role="alert">{error}</p>}

        <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="small muted" style={{ marginBottom: '0.5rem' }}>Assigned to</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.25rem 1rem' }}>
            {eventMembers.map((p) => (
              <label key={p.id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', minHeight: '2.5rem' }}>
                <input
                  type="checkbox"
                  checked={task.assigneeIds.includes(p.id)}
                  disabled={busy}
                  onChange={(e) => toggleAssignee(p.id, e.target.checked)}
                  style={{ width: '1.25rem', height: '1.25rem' }}
                />
                {p.displayName}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset disabled={locked} style={{ border: 0, padding: 0, margin: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '1rem' }}>
          <label className="field">
            Due date
            <input
              type="date"
              value={task.dueDate ?? ''}
              onChange={(e) => void run(ws.updateTask(task.id, { dueDate: e.target.value || null }))}
            />
          </label>
          <label className="field">
            Priority
            <select
              value={task.priority}
              onChange={(e) => void run(ws.updateTask(task.id, { priority: e.target.value as Priority }))}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        </div>
        </fieldset>

        <div className="avatar-row" aria-label="Assignees">
          {task.assigneeIds.map((a) => (
            <span key={a} className="avatar" style={{ background: 'var(--soft)' }}>{initials(ws.profileById(a)?.displayName ?? '?')}</span>
          ))}
          {task.assigneeIds.length === 0 && <span className="small muted">No one assigned yet</span>}
        </div>
      </section>

      <section className="card stack" aria-labelledby="thread-h">
        <h2 id="thread-h" className="form-section__title"><Icon name="chat" /> Discussion</h2>
        <ReplyPrompt eventId={id} what="comment on this task" />
        {thread.length === 0 && <InlineEmpty icon="chat" tint="sky" title="No comments yet" />}
        {thread.map((c) => (
          <div key={c.id} style={{ borderTop: '1px solid var(--line)', paddingTop: '0.5rem' }}>
            <p className="small muted">{ws.profileById(c.authorId)?.displayName ?? 'Former member'}</p>
            <p style={{ overflowWrap: 'anywhere' }}>{c.body}</p>
          </div>
        ))}
        <form onSubmit={post} style={{ display: 'flex', gap: '0.5rem' }}>
          <MentionInput ariaLabel="Add a comment" placeholder="Comment, or @name" value={body} onChange={setBody} candidates={mentionCandidates} disabled={!ws.canContribute(id)} />
          <button type="submit" className="btn btn-primary" disabled={!body.trim() || busy || !ws.canContribute(id)}>Post</button>
        </form>
      </section>

    </div>
  );
}
