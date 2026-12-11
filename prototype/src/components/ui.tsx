import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { EventState, Rsvp, TaskStatus } from '../types';

type Variant = 'primary' | 'secondary' | 'danger';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent text-white shadow-md shadow-pink-200',
  secondary: 'bg-card border border-line text-ink shadow-sm',
  danger: 'bg-red-700 text-white',
};
export const buttonClass = (v: Variant = 'primary') =>
  `inline-flex min-h-11 items-center justify-center gap-1 rounded-full px-5 font-medium disabled:opacity-45 ${VARIANT[v]}`;

export function Button({ variant, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

/** Pass `tone` (a background class) for a pastel card. */
export const Card = ({ children, className = '', tone }: { children: ReactNode; className?: string; tone?: string }) => (
  <section className={`rounded-3xl p-4 ${tone ?? 'border border-line bg-card shadow-sm shadow-pink-100'} ${className}`}>{children}</section>
);

export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error && <span role="alert" className="block text-sm text-red-700">{error}</span>}
    </label>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5 accent-brand" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

const TONE = {
  green: 'bg-emerald-100 text-emerald-900',
  amber: 'bg-amber-100 text-amber-900',
  red: 'bg-red-100 text-red-900',
  grey: 'bg-slate-100 text-slate-800',
};

export const Chip = ({ tone = 'grey', children }: { tone?: keyof typeof TONE; children: ReactNode }) => (
  <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[tone]}`}>{children}</span>
);

export const RSVP_LABEL: Record<Rsvp, [string, keyof typeof TONE]> = {
  accepted: ['Accepted', 'green'],
  maybe: ['Maybe', 'amber'],
  pending: ['Pending', 'grey'],
  declined: ['Declined', 'red'],
  noResponse: ['No response', 'grey'],
};
export const TASK_LABEL: Record<TaskStatus, [string, keyof typeof TONE]> = {
  notStarted: ['Not started', 'grey'],
  inProgress: ['In progress', 'amber'],
  blocked: ['Blocked', 'red'],
  completed: ['Completed', 'green'],
};
export const STATE_LABEL: Record<EventState, [string, keyof typeof TONE]> = {
  draft: ['Draft', 'grey'],
  active: ['Upcoming', 'green'],
  eventDay: ['Event day', 'amber'],
  completed: ['Completed', 'grey'],
  postponed: ['Postponed', 'amber'],
  cancelled: ['Cancelled', 'red'],
  archived: ['Archived', 'grey'],
  deleted: ['Deleted', 'red'],
};

export function StatusChip({ map, value }: { map: Record<string, [string, keyof typeof TONE]>; value: string }) {
  const [label, tone] = map[value];
  return <Chip tone={tone}>{label}</Chip>;
}

export function EmptyState({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center text-muted">
      <p>{text}</p>
      {children}
    </div>
  );
}

export const Blocked = ({ text }: { text: string }) => (
  <EmptyState text={text}>
    <Link to="/" className={buttonClass('secondary')}>Go home</Link>
  </EmptyState>
);

export function PageHeader({ title, back, right }: { title: string; back?: boolean | string; right?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <header className="flex min-h-16 items-center gap-3 px-4">
      {back && (
        <button
          type="button"
          aria-label="Back"
          className="size-11 shrink-0 rounded-full bg-soft text-xl"
          onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))}
        >
          ←
        </button>
      )}
      <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{title}</h1>
      {right}
    </header>
  );
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl bg-card p-5 text-ink shadow-xl backdrop:bg-slate-900/40"
    >
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <div className="space-y-3">{children}</div>
    </dialog>
  );
}
