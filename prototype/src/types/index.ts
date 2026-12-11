export type Role = 'admin' | 'coordinator' | 'member' | 'guest';
export type Rsvp = 'pending' | 'accepted' | 'maybe' | 'declined' | 'noResponse';
export type StoredStatus = 'draft' | 'active' | 'postponed' | 'cancelled' | 'archived';
export type EventState = StoredStatus | 'eventDay' | 'completed' | 'deleted';
export type TaskStatus = 'notStarted' | 'inProgress' | 'blocked' | 'completed';
export type Priority = 'low' | 'medium' | 'high';

export interface User {
  id: string;
  name: string;
  contact: string; // phone or email
}

export interface Venue {
  name: string;
  address: string;
  lat?: number;
  lng?: number;
}

/** Decision D9: every event has at least one Function. The R0 UI edits the first. */
export interface EventFunction {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue: Venue;
}

export interface Member {
  userId: string;
  role: Role;
  rsvp: Rsvp;
  /** false while waiting for admin approval after joining by shared link */
  approved: boolean;
  chatEnabled: boolean;
  needsReconfirm?: boolean;
  optedOut?: boolean;
  leftAt?: string;
  remindedOn?: string;
}

export interface EventSettings {
  coordinatorsCanInvite: boolean; // D5
  maybeHasAccess: boolean; // D6
  requireApproval: boolean; // BR-6
  rsvpDeadline?: string; // D7: defaults to event start
}

export interface EventItem {
  id: string;
  title: string;
  type: string;
  description: string;
  emoji: string;
  instructions?: string;
  dressCode?: string;
  budget?: string;
  isPublic: boolean;
  status: StoredStatus;
  keepActive?: boolean;
  cancelMessage?: string;
  deletedAt?: string;
  functions: EventFunction[];
  settings: EventSettings;
  link: { token: string; revoked: boolean };
  members: Member[];
  createdBy: string;
}

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  at: string;
}

/** One person on a task. Each person accepts their own assignment. */
export interface Assignee {
  userId: string;
  accepted: boolean;
}

export interface Task {
  id: string;
  eventId: string;
  title: string;
  assignees: Assignee[];
  dueDate?: string; // YYYY-MM-DD
  priority: Priority;
  status: TaskStatus;
  blockedReason?: string;
  comments: Comment[];
}

export interface Message {
  id: string;
  eventId: string;
  authorId: string;
  body: string;
  at: string;
  photo?: string;
  fileName?: string;
  removed?: boolean;
  reportedBy?: string[];
}

export interface Media {
  id: string;
  eventId: string;
  uploaderId: string;
  src: string;
  size: number;
  at: string;
  removalRequestedBy?: string;
}

export interface FileItem {
  id: string;
  eventId: string;
  uploaderId: string;
  name: string;
  size: number;
  at: string;
  /** Kept only for small files, because the prototype stores everything in the browser. */
  data?: string;
}

export interface Notification {
  id: string;
  userId: string;
  text: string;
  link: string;
  at: string;
  read: boolean;
}

export interface AppState {
  version: number;
  now: string; // current local time, or demoDate when one is chosen
  demoDate?: string; // set only from Demo controls
  currentUserId: string;
  users: User[];
  events: EventItem[];
  tasks: Task[];
  messages: Message[];
  media: Media[];
  files: FileItem[];
  signedOut?: boolean;
  notifications: Notification[];
  lastRead: Record<string, string>; // `${eventId}:${userId}`
  muted: Record<string, boolean>;
}
