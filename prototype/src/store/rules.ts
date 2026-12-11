/** Pure business rules and permissions (DEVELOPER_REQUIREMENTS sections 5 and 6). */
import type { AppState, EventItem, EventState, Member, Rsvp, Task } from '../types';

export const DAY = 86_400_000;
export const RECOVERY_DAYS = 30;

const time = (iso: string) => new Date(iso).getTime();

export const mainFunction = (e: EventItem) => e.functions[0];

export function eventState(e: EventItem, now: string): EventState {
  if (e.deletedAt) return 'deleted';
  if (e.status !== 'active') return e.status;
  const f = mainFunction(e);
  if (time(now) >= time(f.endsAt)) return 'completed';
  if (time(now) >= time(f.startsAt)) return 'eventDay';
  return 'active';
}

export const isRecoverable = (e: EventItem, now: string) =>
  !!e.deletedAt && time(now) - time(e.deletedAt) < RECOVERY_DAYS * DAY;

/** BR-11 */
export const isReadOnly = (state: EventState) =>
  state === 'archived' || state === 'cancelled' || state === 'deleted';

export const rsvpDeadline = (e: EventItem) => e.settings.rsvpDeadline || mainFunction(e).startsAt;

export function effectiveRsvp(e: EventItem, m: Member, now: string): Rsvp {
  return m.rsvp === 'pending' && time(now) > time(rsvpDeadline(e)) ? 'noResponse' : m.rsvp;
}

export const findMember = (e: EventItem, userId: string) =>
  e.members.find((m) => m.userId === userId && !m.leftAt && !m.optedOut);

/** Section 6.2: who may use chat, tasks and photos. */
export function hasGroupAccess(e: EventItem, m: Member | undefined): boolean {
  if (!m || m.leftAt || m.optedOut || !m.approved) return false;
  if (m.role === 'admin') return true;
  if (m.rsvp === 'accepted') return true;
  return m.rsvp === 'maybe' && e.settings.maybeHasAccess;
}

export type Action =
  | 'editEvent'
  | 'invite'
  | 'manageMembers'
  | 'manageTasks'
  | 'participate' // comment, upload, view tasks and memories
  | 'chat'
  | 'announce'
  | 'moderate'
  | 'lifecycle';

export function can(e: EventItem, userId: string, action: Action, now: string): boolean {
  const m = findMember(e, userId);
  if (!m) return false;
  const state = eventState(e, now);
  const admin = m.role === 'admin';
  if (action === 'lifecycle') return admin;
  if (isReadOnly(state)) return false;
  if (!hasGroupAccess(e, m)) return false;
  const coordinator = m.role === 'coordinator';
  switch (action) {
    case 'editEvent':
    case 'manageMembers':
    case 'moderate':
      return admin;
    case 'invite':
      return admin || (coordinator && e.settings.coordinatorsCanInvite);
    case 'manageTasks':
    case 'announce':
      return admin || coordinator;
    case 'chat':
      return m.chatEnabled;
    case 'participate':
      return true;
  }
}

export const isAssignee = (t: Task, userId: string) => t.assignees.some((a) => a.userId === userId);

export function canUpdateTaskStatus(e: EventItem, t: Task, userId: string, now: string) {
  return can(e, userId, 'manageTasks', now) || (isAssignee(t, userId) && can(e, userId, 'participate', now));
}

/** Splits "Meera Shah" into first and last name. A single word is a first name. */
export function splitName(name: string) {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  return { first, last: rest.join(' ') };
}

/** Sort order for every contact list: first name, then last name. */
export function compareByName(a: string, b: string): number {
  const x = splitName(a);
  const y = splitName(b);
  return (
    x.first.localeCompare(y.first, undefined, { sensitivity: 'base' }) ||
    x.last.localeCompare(y.last, undefined, { sensitivity: 'base' }) ||
    a.localeCompare(b)
  );
}

export const today = (now: string) => now.slice(0, 10);

const pad = (n: number) => String(n).padStart(2, '0');

/** A date as local "YYYY-MM-DDTHH:mm", the format the app stores. */
export const toLocal = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** BR-13: a new or changed event start must be in the future. */
export const isPastStart = (startsAt: string, now: string) => !!startsAt && time(startsAt) <= time(now);

/** BR-13: a new or changed task due date cannot be before today. */
export const isPastDueDate = (date: string, now: string) => !!date && date < today(now);

/** BR-9: derived, not a status. */
export const isOverdue = (t: Task, now: string) =>
  !!t.dueDate && t.status !== 'completed' && t.dueDate < today(now);

const PRIORITY = { high: 0, medium: 1, low: 2 } as const;

/** TSK-5: overdue first, then due date, then priority. Completed tasks go last. */
export function sortTasks(tasks: Task[], now: string): Task[] {
  return [...tasks].sort(
    (a, b) =>
      Number(a.status === 'completed') - Number(b.status === 'completed') ||
      Number(isOverdue(b, now)) - Number(isOverdue(a, now)) ||
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
      PRIORITY[a.priority] - PRIORITY[b.priority],
  );
}

/** BR-1 */
export function validateTimes(startsAt: string, endsAt: string): string | undefined {
  if (!startsAt) return 'Add a start date and time.';
  if (endsAt && time(endsAt) <= time(startsAt)) return 'End must be after the start. Change the end time.';
}

export const normaliseContact = (c: string) => {
  const t = c.trim().toLowerCase();
  return t.includes('@') ? t : t.replace(/[^\d+]/g, '');
};

export const isValidEmail = (s: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);
export const isValidContact = (s: string) =>
  isValidEmail(s.trim()) || /^\+?\d{8,15}$/.test(s.replace(/[\s()-]/g, ''));

export function rsvpCounts(e: EventItem, now: string) {
  const counts: Record<Rsvp, number> = { pending: 0, accepted: 0, maybe: 0, declined: 0, noResponse: 0 };
  for (const m of e.members) {
    // The creator is the host, not an invitee.
    if (m.userId === e.createdBy || m.leftAt || m.optedOut || !m.approved) continue;
    counts[effectiveRsvp(e, m, now)]++;
  }
  return counts;
}

export const STORAGE_QUOTA = 2 * 1024 ** 3; // MEM-6 proposed free quota

/** Photos and files share the event's quota. */
export const storageUsed = (s: Pick<AppState, 'media' | 'files'>, eventId: string) =>
  [...s.media, ...s.files].reduce((sum, x) => sum + (x.eventId === eventId ? x.size : 0), 0);

export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;

/** AUTH-1: a code expires after 10 minutes and locks after 5 wrong tries. */
export function checkCode(
  sent: { code: string; sentAt: number; wrongTries: number },
  entered: string,
  at: number,
): 'ok' | 'wrong' | 'expired' | 'locked' {
  if (sent.wrongTries >= CODE_TRIES) return 'locked';
  if (at - sent.sentAt >= CODE_MINUTES * 60_000) return 'expired';
  if (entered.trim() === sent.code) return 'ok';
  return sent.wrongTries + 1 >= CODE_TRIES ? 'locked' : 'wrong';
}

/** GRP-3: true if removing or demoting this person would leave no admin. */
export function isLastAdmin(e: EventItem, userId: string) {
  const admins = e.members.filter((m) => m.role === 'admin' && !m.leftAt && !m.optedOut);
  return admins.length === 1 && admins[0].userId === userId;
}
