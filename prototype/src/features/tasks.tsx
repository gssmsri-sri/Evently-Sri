import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { acceptTask, addComment, addTask, assignTask, declineTask, setTaskStatus, userName } from '../store/actions';
import {
  can, canUpdateTaskStatus, compareByName, findMember, hasGroupAccess, isAssignee, isOverdue, isPastDueDate, sortTasks, today,
} from '../store/rules';
import { MentionList, mentionableIds, useMentions } from '../components/mention';
import { Blocked, Button, Card, Check, Chip, EmptyState, Field, StatusChip, TASK_LABEL } from '../components/ui';
import { fmtDate, fmtTime } from '../components/util';
import { useEvent } from './event';
import type { AppState, Priority, Task, TaskStatus } from '../types';

const FILTERS = ['All', 'Mine', 'Overdue', 'Blocked'] as const;

/** Names of everyone on a task, in contact order. */
const assigneeNames = (state: AppState, t: Task) =>
  t.assignees.map((a) => userName(state, a.userId)).sort(compareByName).join(', ') || 'Unassigned';

/** Drop-down of people to assign. It opens with every accepted person, in contact order. */
function AssigneePicker({ task, options, onChange }: { task: Task; options: string[]; onChange: (userIds: string[]) => void }) {
  const { state } = useStore();
  const chosen = task.assignees.map((a) => a.userId);
  return (
    <Field label="Assigned to">
      <details className="rounded-xl border border-line">
        <summary className="flex min-h-11 cursor-pointer items-center px-3">{assigneeNames(state, task)}</summary>
        <div className="max-h-64 overflow-y-auto border-t border-line p-2">
          {options.length === 0 && <p className="py-2 text-muted">No accepted people yet.</p>}
          {options.map((id) => (
            <Check
              key={id}
              label={userName(state, id)}
              checked={chosen.includes(id)}
              onChange={(on) => onChange(on ? [...chosen, id] : chosen.filter((x) => x !== id))}
            />
          ))}
        </div>
      </details>
    </Field>
  );
}

export function Tasks() {
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const { state: nav } = useLocation() as { state: { add?: boolean } | null };
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [title, setTitle] = useState('');
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (nav?.add) input.current?.focus();
  }, [nav]);

  if (!hasGroupAccess(event, findMember(event, me))) return <Blocked text="Accept the invitation to see tasks." />;

  const manage = can(event, me, 'manageTasks', now);
  const all = state.tasks.filter((t) => t.eventId === event.id);
  const match: Record<(typeof FILTERS)[number], (t: Task) => boolean> = {
    All: () => true,
    Mine: (t) => isAssignee(t, me),
    Overdue: (t) => isOverdue(t, now),
    Blocked: (t) => t.status === 'blocked',
  };
  const list = sortTasks(all.filter(match[filter]), now);

  return (
    <div className="space-y-3 px-4">
      {manage && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return input.current?.focus();
            update((d) => addTask(d, event.id, { title: title.trim() }));
            setTitle('');
            setFilter('All');
            toast('Task added.');
          }}
        >
          <input ref={input} aria-label="New task" placeholder="New task" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Button type="submit">Add</Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f} className="whitespace-nowrap !px-3" variant={f === filter ? 'primary' : 'secondary'} aria-pressed={f === filter} onClick={() => setFilter(f)}>
            {f} ({all.filter(match[f]).length})
          </Button>
        ))}
      </div>
      {list.length === 0 && <EmptyState text={all.length ? 'No tasks match this filter.' : 'Nothing to do yet.'} />}
      {list.map((t) => (
        <Link key={t.id} to={t.id} className="block">
          <Card className="flex items-center justify-between gap-2">
            <span className="min-w-0">
              <span className={`block ${t.status === 'completed' ? 'text-muted line-through' : 'font-medium'}`}>{t.title}</span>
              <span className="text-sm text-muted">
                {assigneeNames(state, t)}{t.dueDate && ` · ${fmtDate(t.dueDate)}`}{t.comments.length > 0 && ` · 💬 ${t.comments.length}`}
              </span>
            </span>
            <span className="flex flex-col items-end gap-1">
              {isOverdue(t, now) && <Chip tone="red">Overdue</Chip>}
              <StatusChip map={TASK_LABEL} value={t.status} />
            </span>
          </Card>
        </Link>
      ))}
    </div>
  );
}

/** Saves only today or later. A date already saved may pass and show as Overdue. */
function DueDate({ value, now, onSave }: { value?: string; now: string; onSave: (date?: string) => void }) {
  const [typed, setTyped] = useState(value ?? '');
  const rejected = typed !== (value ?? '') && isPastDueDate(typed, now);
  return (
    <Field label="Due date" error={rejected ? `That date is in the past and was not saved. Pick ${fmtDate(today(now))} or later.` : undefined}>
      <input
        type="date"
        min={today(now)}
        value={typed}
        onChange={(e) => {
          // Keep what is typed, because a half-typed year looks like a past date.
          const date = e.target.value;
          setTyped(date);
          if (!isPastDueDate(date, now)) onSave(date || undefined);
        }}
      />
    </Field>
  );
}

export function TaskDetail() {
  const { taskId } = useParams();
  const { state, update, toast } = useStore();
  const { event, me, now } = useEvent();
  const navigate = useNavigate();
  const task = state.tasks.find((t) => t.id === taskId && t.eventId === event.id);
  const [reason, setReason] = useState<string>();
  const [error, setError] = useState('');
  const [comment, setComment] = useState('');
  // Called before the early returns below, so the hook order never changes.
  const mentions = useMentions(state, mentionableIds(state, event, me), comment, setComment);

  if (!hasGroupAccess(event, findMember(event, me))) return <Blocked text="Accept the invitation to see tasks." />;
  if (!task) return <Blocked text="This task was not found. It may have been deleted." />;

  const manage = can(event, me, 'manageTasks', now);
  const mayUpdate = canUpdateTaskStatus(event, task, me, now);
  const mayComment = can(event, me, 'participate', now);
  // Everyone accepted, plus anyone already on this task so they can be unticked.
  const acceptedIds = event.members.filter((m) => m.approved && !m.leftAt && !m.optedOut && m.rsvp === 'accepted').map((m) => m.userId);
  const options = [...new Set([...acceptedIds, ...task.assignees.map((a) => a.userId)])].sort((a, b) =>
    compareByName(userName(state, a), userName(state, b)),
  );
  const mine = task.assignees.find((a) => a.userId === me);
  const edit = (patch: Partial<Task>) => update((d) => void Object.assign(d.tasks.find((t) => t.id === task.id)!, patch));
  const blocking = reason !== undefined;

  const choose = (status: TaskStatus) => {
    setError('');
    if (status === 'blocked') return setReason(task.blockedReason ?? '');
    setReason(undefined);
    update((d) => setTaskStatus(d, task.id, status));
  };

  return (
    <div className="space-y-3 px-4">
      <Link to={`/events/${event.id}/tasks`} className="inline-flex min-h-11 items-center underline">← All tasks</Link>
      <Card className="space-y-3">
        {manage ? (
          <Field label="Task">
            <input
              key={task.id}
              defaultValue={task.title}
              onBlur={(e) => {
                const value = e.target.value.trim();
                if (value) edit({ title: value });
                else e.target.value = task.title;
              }}
            />
          </Field>
        ) : (
          <h2 className="text-lg font-bold">{task.title}</h2>
        )}
        {isOverdue(task, now) && <Chip tone="red">Overdue</Chip>}

        {mine && !mine.accepted && task.status !== 'completed' && mayComment && (
          <div className="space-y-2 rounded-xl border border-line p-3">
            <p>This task was assigned to you.</p>
            <div className="flex gap-2">
              <Button onClick={() => update((d) => acceptTask(d, task.id, me))}>Accept task</Button>
              <Button variant="secondary" onClick={() => update((d) => declineTask(d, task.id))}>Decline</Button>
            </div>
          </div>
        )}

        <div>
          <p className="mb-1 text-sm font-medium">Status</p>
          {mayUpdate ? (
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(TASK_LABEL) as TaskStatus[]).map((s) => {
                const on = blocking ? s === 'blocked' : s === task.status;
                return (
                  <Button key={s} variant={on ? 'primary' : 'secondary'} aria-pressed={on} onClick={() => choose(s)}>
                    {TASK_LABEL[s][0]}
                  </Button>
                );
              })}
            </div>
          ) : (
            <StatusChip map={TASK_LABEL} value={task.status} />
          )}
        </div>
        {blocking && mayUpdate ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              const result = update((d) => setTaskStatus(d, task.id, 'blocked', reason));
              if (result) setError(result);
              else setReason(undefined);
            }}
          >
            <Field label="What is blocking it?" error={error || undefined}>
              <input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
            </Field>
            <Button type="submit">Save as blocked</Button>
          </form>
        ) : (
          task.blockedReason && <p className="text-sm">Blocked: {task.blockedReason}</p>
        )}

        {manage ? (
          <>
            <AssigneePicker task={task} options={options} onChange={(ids) => update((d) => assignTask(d, task.id, ids))} />
            <DueDate key={task.id} value={task.dueDate} now={now} onSave={(dueDate) => edit({ dueDate })} />
            <Field label="Priority">
              <select value={task.priority} onChange={(e) => edit({ priority: e.target.value as Priority })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </Field>
            <Button
              variant="danger"
              onClick={() => {
                const copy = task;
                navigate(`/events/${event.id}/tasks`);
                update((d) => void (d.tasks = d.tasks.filter((t) => t.id !== copy.id)));
                toast('Task deleted.', () => update((d) => void d.tasks.push(copy)));
              }}
            >
              Delete task
            </Button>
          </>
        ) : (
          <p className="text-muted">
            Assigned to: {assigneeNames(state, task)} · Due: {task.dueDate ? fmtDate(task.dueDate) : 'not set'} · Priority: {task.priority}
          </p>
        )}
      </Card>

      <Card className="space-y-2">
        <h3 className="font-bold">Discussion</h3>
        {task.comments.length === 0 && <p className="text-muted">No comments yet.</p>}
        {task.comments.map((c) => (
          <div key={c.id} className="border-t border-line pt-2">
            <p className="text-sm text-muted">{userName(state, c.authorId)} · {fmtDate(c.at)} {fmtTime(c.at)}</p>
            <p className="break-words">{c.body}</p>
          </div>
        ))}
        {mayComment && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!comment.trim()) return;
              update((d) => addComment(d, task.id, comment.trim()));
              setComment('');
            }}
          >
            <div className="relative min-w-0 flex-1">
              <MentionList state={state} mentions={mentions} />
              <input
                className="w-full"
                aria-label="Add a comment"
                placeholder="Comment, or @name"
                value={comment}
                onKeyDown={mentions.onKeyDown}
                onChange={(e) => mentions.onTextChange(e.target.value)}
              />
            </div>
            <Button type="submit">Post</Button>
          </form>
        )}
      </Card>
    </div>
  );
}
