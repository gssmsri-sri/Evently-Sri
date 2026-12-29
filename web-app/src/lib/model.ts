/**
 * Shared types and formatting helpers for the app. Everything here is used with live data
 * from Supabase; there is no demo or seed data in the app.
 */

export type EventType = 'birthday' | 'wedding' | 'housewarming' | 'trip' | 'party' | 'other';
export type MemberRole = 'admin' | 'coordinator' | 'member';
export type Rsvp = 'accepted' | 'maybe' | 'declined' | 'pending';
export type TaskStatus = 'not_started' | 'in_progress' | 'blocked' | 'completed';
export type Priority = 'low' | 'medium' | 'high';

export interface Profile {
  id: string;
  displayName: string;
  contact: string;
}

export interface Member {
  memberId: string; // the event_members id, used by Remind
  userId: string;
  role: MemberRole;
  rsvp: Rsvp;
  /** True after an admin changed the date: this person should confirm their reply again. */
  needsReconfirm?: boolean;
  /** Adults (including the person) and kids, when the event asked. */
  adults?: number | null;
  kids?: number | null;
  /** People besides the person who replied. */
  guests?: number;
}

/** Alphabetical order for names, ignoring case and accents. Use it for every list of people. */
export const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });

/** A guest who has no account yet. Shown by name only; `name` is '' until an admin adds one. */
export interface Invitee {
  memberId: string;
  name: string;
  /** Email or phone the invitation went to. The database returns it to admins only. */
  contact?: string;
  role: MemberRole;
  rsvp: Rsvp;
}

export interface EventItem {
  id: string;
  title: string;
  type: EventType;
  startsAt: string; // ISO with offset
  endsAt: string;
  venueName: string;
  venueAddress: string;
  functionId?: string; // the first function, which holds the venue
  latitude?: number | null;
  longitude?: number | null;
  status: 'draft' | 'active' | 'postponed' | 'archived' | 'cancelled';
  createdBy?: string | null; // profile id of the event creator; null if their account was deleted
  showAttendees?: boolean; // false: only admins and coordinators see replies and the attendee list
  coordinatorsCanInvite?: boolean;
  /** Guests say how many adults and kids are coming when they reply yes. */
  askPartySize?: boolean;
  /** The most people a guest may bring besides themselves; null or missing means no limit. */
  maxExtraGuests?: number | null;
  /** Last moment to reply (end of the deadline day); null means the start. */
  rsvpDeadline?: string | null;
  timeZone?: string;
  storageUsedBytes?: number; // bytes used by photos and files in this event
  storageQuotaBytes?: number; // the event's storage limit
  members: Member[];
  invitees: Invitee[];
}

export interface Task {
  id: string;
  eventId: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueDate?: string; // YYYY-MM-DD
  blockedReason?: string; // set while status is blocked
  assigneeIds: string[];
  hiddenFromGuests: boolean; // organisers only: guests without the task cannot see it
}

export interface Message {
  id: string;
  eventId: string;
  authorId: string;
  body: string;
  sentAt: string;
}

export interface Notice {
  id: string;
  /** Short name of what the alert is about, for example "Task assigned". */
  kind: string;
  /** The event the alert belongs to, when known. */
  eventTitle: string;
  /** A line of detail, for example the task name. May be empty. */
  detail: string;
  text: string;
  link: string;
  read: boolean;
  day: string; // YYYY-MM-DD
}

export interface Photo {
  id: string;
  eventId: string;
  uploaderId: string;
  caption: string;
  tint: string;
  at: string;
  storagePath: string; // the stored copy (location data already removed)
}

export interface FileItem {
  id: string;
  eventId: string;
  name: string;
  size: string;
  uploaderId: string;
  date: string;
  storagePath: string;
}

export interface ScheduleItem {
  id: string;
  eventId: string;
  time: string;
  title: string;
}

export interface Comment {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  at: string;
}

/** Today's date in the user's time zone, as YYYY-MM-DD. */
export function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const memberCount = (e: EventItem, rsvp: Rsvp) => e.members.filter((m) => m.rsvp === rsvp).length;

/** A deadline as a day, for example "Sat, Dec 20". */
export function formatDeadline(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDay(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** Days from today to the given date (negative when in the past). */
export function daysUntil(iso: string) {
  const start = Date.parse(`${today()}T00:00:00`);
  const target = Date.parse(`${iso.slice(0, 10)}T00:00:00`);
  return Math.round((target - start) / 86_400_000);
}

/** No one has taken it yet, so anyone in the event group can. */
export const isOpenTask = (t: Task) => t.assigneeIds.length === 0 && t.status !== 'completed';

export const isOverdue = (t: Task) => !!t.dueDate && t.status !== 'completed' && t.dueDate < today();

export const TASK_LABEL: Record<TaskStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  blocked: 'Blocked',
  completed: 'Completed',
};

export const TINT: Record<EventType, string> = {
  birthday: 'tint-peach',
  wedding: 'tint-rose',
  housewarming: 'tint-mint',
  trip: 'tint-sky',
  party: 'tint-lavender',
  other: 'tint-rose',
};

/** Overlapping colours for avatars, one per person. */
export const AVATAR_TINTS = ['#ffd8a8', '#fcc2d7', '#d0bfff', '#b2f2e6', '#a5d8ff'];
export const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('');
