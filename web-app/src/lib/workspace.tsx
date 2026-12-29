/**
 * The signed-in user's workspace, loaded from Supabase. Row-level security decides what comes back,
 * so every query here only returns what this user may see. Pages read it through useWorkspace().
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { useSession } from './session';
import type { EventItem, EventType, Message, Notice, Priority, Profile, Rsvp, Task, TaskStatus, MemberRole } from './model';
import type { Comment, FileItem, Photo, ScheduleItem } from './model';
import { MAX_UPLOAD_BYTES, stripImage } from './media';
import { describeAlert } from './alerts';
import type { VenueChoice } from './venue';
import { AppShellSkeleton } from '../app/AppLayout';
import { EmptyState } from '../components/EmptyState';

/** Turns a storage or database error from an upload into words a guest can act on. */
function uploadError(message: string): string {
  if (/row-level security|not allowed|permission/i.test(message)) {
    return 'You can add photos and files after you reply Yes or Maybe to the invitation, and while the event is open.';
  }
  if (/storage is full/i.test(message)) return "This event's storage is full. Ask an admin to remove old files or raise the limit.";
  return message;
}

/** The storage bucket for photos and files. Paths start with the event id. */
const BUCKET = 'event-media';

const EVENT_TYPES: EventType[] = ['birthday', 'wedding', 'housewarming', 'trip', 'party', 'other'];
const MEDIA_TINTS = ['#ffd8a8', '#fcc2d7', '#b2f2e6', '#d0bfff', '#a5d8ff'];

/** Which alerts each checkbox on the profile page controls. */
export interface NotificationChoices {
  tasks: boolean;
  chat: boolean;
  reminders: boolean;
  email: boolean;
}
type NotificationGroup = 'tasks' | 'chat' | 'reminders';
const PREF_GROUPS: Record<NotificationGroup, string[]> = {
  tasks: ['task_assigned', 'task_claimed', 'task_due', 'task_overdue', 'tasks_unassigned'],
  chat: ['mention'],
  reminders: ['event_reminder', 'event_starting'],
};

const ALL_NOTIFICATION_TYPES = [
  'deletion_scheduled', 'event_cancelled', 'event_changed', 'event_postponed', 'event_reminder', 'event_starting',
  'invitation', 'join_request', 'mention', 'removal_request', 'report', 'rsvp_received', 'rsvp_reminder',
  'task_assigned', 'task_claimed', 'task_declined', 'task_due', 'task_overdue', 'tasks_unassigned',
];

/** A saved invitee, private to the signed-in user. */
export interface Contact {
  id: string;
  contactKey: string; // lower-cased email, or the digits of a phone number
  name?: string;
  email?: string;
  phone?: string;
}

/** Changes an admin can make to an event. Only the fields listed here are saved. */
export interface EventPatch {
  title?: string;
  coordinatorsCanInvite?: boolean;
  status?: 'cancelled' | 'archived' | 'postponed';
  cancelMessage?: string | null;
  rsvpDeadline?: string | null; // ISO; null clears it (replies close at the start)
  askPartySize?: boolean;
  maxExtraGuests?: number | null;
}

export interface ContactInput {
  name: string;
  email: string;
  phone: string;
}

/** Builds the database row for a contact, or returns the reason it is not valid. */
export function contactRow(input: ContactInput): Row | string {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.replace(/\D/g, '');
  if (!email && !phone) return 'Add an email or a phone number.';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Check the email address.';
  if (phone && !/^[0-9]{8,15}$/.test(phone)) return 'Check the phone number (8 to 15 digits).';
  return {
    name: name || null,
    email: email || null,
    phone: phone || null,
    contact_key: email || phone,
    last_used_at: new Date().toISOString(),
  };
}

/** A named set of saved contacts, used to add several people to an invitation at once. */
export interface ContactGroup {
  id: string;
  name: string;
  contactIds: string[]; // ids from Contact.id
}

/** The extra detail a guest gives with a yes: adults and kids, or just a number of extra guests. */
export interface PartyReply {
  adults?: number;
  kids?: number;
  guests?: number;
}

export interface NewEvent {
  title: string;
  type: EventType;
  startsAt: string; // ISO with offset
  endsAt?: string;
  venueName: string;
  venueAddress: string;
  venueLatitude?: number | null;
  venueLongitude?: number | null;
  description?: string; // up to 400 characters
  rsvpDeadline?: string | null; // ISO with offset; null means the RSVP closes at the first start
  showAttendees?: boolean; // false: only admins and coordinators see replies and the attendee list
  askPartySize?: boolean; // guests say how many adults and kids are coming
  maxExtraGuests?: number | null; // most people a guest may bring besides themselves
}

export interface Workspace {
  profiles: Profile[];
  /** The signed-in user's saved contacts (private). */
  contacts: Contact[];
  /** The signed-in user's contact groups. */
  contactGroups: ContactGroup[];
  events: EventItem[];
  tasks: Task[];
  messages: Message[];
  notices: Notice[];
  photos: Photo[];
  files: FileItem[];
  schedule: ScheduleItem[];
  comments: Comment[];
  profileById: (id: string) => Profile | undefined;
  eventById: (id: string) => EventItem | undefined;
  tasksFor: (eventId: string) => Task[];
  messagesFor: (eventId: string) => Message[];
  commentsFor: (taskId: string) => Comment[];
  /** The signed-in user's member id in this event, if they are a member. */
  myMemberId: (eventId: string) => string | undefined;
  /** False when the person is invited but has not replied yes or maybe (admins can always add). The database enforces this too. */
  canContribute: (eventId: string) => boolean;
  /** Each action returns an error message, or null on success. */
  updateTask: (taskId: string, patch: { status?: TaskStatus; priority?: Priority; dueDate?: string | null; blockedReason?: string | null; hiddenFromGuests?: boolean }) => Promise<string | null>;
  setTaskAssignees: (eventId: string, taskId: string, userIds: string[]) => Promise<string | null>;
  /** Take a task that no one is assigned to. */
  claimTask: (taskId: string) => Promise<string | null>;
  /** Admins only (enforced by the database). Coordinators must have said yes. */
  setMemberRole: (eventId: string, userId: string, role: 'coordinator' | 'member') => Promise<string | null>;
  /** Admins and coordinators. Returns a status: sent, reminded_today, no_contact or already_replied. */
  remindMember: (memberId: string) => Promise<{ status?: string; error?: string }>;
  /** Admins only (enforced by the database). Shows or hides replies and the guest list from members. */
  setShowAttendees: (eventId: string, show: boolean) => Promise<string | null>;
  createTask: (eventId: string, input: { title: string; dueDate: string | null; priority: Priority; assigneeIds: string[]; hiddenFromGuests?: boolean }) => Promise<{ id?: string; error?: string }>;
  addComment: (eventId: string, taskId: string, body: string, mentionUserIds?: string[]) => Promise<string | null>;
  postMessage: (eventId: string, body: string, mentionUserIds?: string[]) => Promise<string | null>;
  /** The signed-in user's role and RSVP in an event. */
  myRole: (eventId: string) => MemberRole | undefined;
  myRsvp: (eventId: string) => Rsvp | undefined;
  /** Admins and coordinators always; other guests only when the event shows attendees. */
  canSeeAttendees: (eventId: string) => boolean;
  /** Answers the invitation for the first function of the event. */
  respond: (eventId: string, status: 'accepted' | 'maybe' | 'declined', party?: PartyReply) => Promise<string | null>;
  /** Admins only (enforced by the database). Returns a link for the invitee. */
  invitePerson: (eventId: string, email: string | null, phone: string | null, name?: string | null) => Promise<{ link?: string; error?: string }>;
  /** Saved contacts not yet invited to this event. */
  contactsFor: (eventId: string) => Contact[];
  /** Contact groups: create, delete, and set which contacts a group holds. */
  /** Admins only (enforced by the database). Saves the name of a guest who has no account; empty clears it. */
  setInviteeName: (memberId: string, name: string) => Promise<string | null>;
  createContactGroup: (name: string) => Promise<{ error?: string }>;
  deleteContactGroup: (groupId: string) => Promise<string | null>;
  setGroupContacts: (groupId: string, contactIds: string[]) => Promise<string | null>;
  renameContactGroup: (groupId: string, name: string) => Promise<string | null>;
  /** Saved contacts (private). A contact needs an email or a phone number. */
  addContact: (input: ContactInput) => Promise<string | null>;
  updateContact: (contactId: string, input: ContactInput) => Promise<string | null>;
  deleteContact: (contactId: string) => Promise<string | null>;
  createEvent: (input: NewEvent) => Promise<{ id?: string; error?: string }>;
  /** Saves the display name and language code (for example 'en'). */
  updateProfile: (displayName: string, locale: string) => Promise<string | null>;
  loadMyPrefs: () => Promise<{ locale: string; prefs: NotificationChoices }>;
  saveNotificationPrefs: (prefs: NotificationChoices) => Promise<string | null>;
  /** Marks the given alerts read, or every unread alert when no ids are given. */
  markNoticesRead: (ids?: string[]) => Promise<string | null>;
  reload: () => Promise<void>;
  /** Admins only (enforced by the database). Saves the changed fields. */
  updateEvent: (eventId: string, patch: EventPatch) => Promise<string | null>;
  /** Admins only. Sets the start and end (ISO strings) of one function. Guests are told and asked to reply again. */
  updateSchedule: (functionId: string, startsAt: string, endsAt: string) => Promise<string | null>;
  /** Admins only. Saves the venue of one function. */
  updateVenue: (functionId: string, venue: VenueChoice) => Promise<string | null>;
  /** Admins only. Turning links off revokes them all; turning on creates a new link and returns its token. */
  setInviteLinksActive: (eventId: string, active: boolean) => Promise<{ token?: string; error?: string }>;
  /** Admins only. The name must match the event title exactly. Deleted events can be restored for 30 days. */
  deleteEvent: (eventId: string, confirmTitle: string) => Promise<string | null>;
  /** Any member who can write. Re-encodes the photo first, so the stored copy has no location data. */
  uploadPhoto: (eventId: string, file: File) => Promise<string | null>;
  /** Any member who can write. Photos up to 10 MB; a smaller copy without location data is stored. */
  uploadFile: (eventId: string, file: File) => Promise<string | null>;
  /** A link that works for one hour, for a stored photo or file. */
  fileUrl: (storagePath: string) => Promise<string | null>;
}

interface Data {
  profiles: Profile[];
  events: EventItem[];
  tasks: Task[];
  messages: Message[];
  notices: Notice[];
  photos: Photo[];
  files: FileItem[];
  schedule: ScheduleItem[];
  comments: Comment[];
  /** key `${eventId}|${userId}` -> member id */
  memberIds: Map<string, string>;
  /** member id -> user id */
  memberUser: Map<string, string>;
  /** The signed-in user's saved contacts (RLS keeps them private). */
  contacts: Contact[];
  /** `${eventId}|${contactKey}` for every invitation the signed-in user can see (admins only). */
  invitedKeys: Set<string>;
  /** The signed-in user's contact groups (private, like contacts). */
  contactGroups: ContactGroup[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = any;

function fail(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
}

async function loadData(): Promise<Data> {
  const sb = supabase!;
  const [profilesQ, eventsQ, tasksQ, helpersQ, messagesQ, commentsQ, mediaQ, filesQ, scheduleQ, notifQ, contactsQ, invitesQ, groupsQ] = await Promise.all([
    sb.from('profiles').select('id,display_name'),
    sb.from('events').select(
      'id,title,type,status,created_by,show_attendees,coordinators_can_invite,ask_party_size,max_extra_guests,rsvp_deadline,time_zone,storage_used_bytes,storage_quota_bytes,event_functions(id,title,starts_at,ends_at,venue_name,address,latitude,longitude,position),' +
      'event_members(id,user_id,role,left_at,invited_name),rsvps(member_id,function_id,status,needs_reconfirm,guest_count,adults,kids)',
    ).is('deleted_at', null),
    sb.from('tasks').select('id,event_id,title,status,priority,due_date,owner_member_id,blocked_reason,deleted_at,hidden_from_guests').is('deleted_at', null),
    sb.from('task_helpers').select('task_id,member_id'),
    sb.from('messages').select('id,event_id,author_member_id,body,created_at,removed_at').is('removed_at', null).order('created_at'),
    sb.from('task_comments').select('id,event_id,task_id,author_member_id,body,created_at').order('created_at'),
    sb.from('media').select('id,event_id,uploader_member_id,storage_path,created_at,removed_at').is('removed_at', null).order('created_at'),
    sb.from('files').select('id,event_id,uploader_member_id,name,storage_path,size_bytes,created_at,removed_at').is('removed_at', null).order('created_at'),
    sb.from('schedule_items').select('id,event_id,starts_at,title').order('starts_at'),
    sb.from('notifications').select('id,event_id,type,data,link,read_at,created_at').order('created_at', { ascending: false }),
    sb.from('contacts').select('id,contact_key,name,email,phone').order('last_used_at', { ascending: false }),
    sb.from('invitations').select('event_id,member_id,email,phone'),
    sb.from('contact_groups').select('id,name,contact_group_members(contact_id)').order('name'),
  ]);
  for (const q of [profilesQ, eventsQ, tasksQ, helpersQ, messagesQ, commentsQ, mediaQ, filesQ, scheduleQ, notifQ, contactsQ, invitesQ, groupsQ]) fail(q.error);

  const contacts: Contact[] = (contactsQ.data as Row[]).map((c) => ({
    id: c.id, contactKey: c.contact_key, name: c.name ?? undefined, email: c.email ?? undefined, phone: c.phone ?? undefined,
  }));
  const invitedKeys = new Set<string>(
    (invitesQ.data as Row[]).map((i) => `${i.event_id}|${i.email ?? String(i.phone ?? '').replace(/\D/g, '')}`),
  );
  // Where each invitation went. Row-level security returns these rows to event admins only.
  const inviteContacts = new Map<string, string>(
    (invitesQ.data as Row[]).map((i) => [i.member_id as string, (i.email ?? i.phone ?? '') as string]),
  );
  const contactGroups: ContactGroup[] = (groupsQ.data as Row[]).map((g) => ({
    id: g.id,
    name: g.name,
    contactIds: (g.contact_group_members ?? []).map((m: Row) => m.contact_id as string),
  }));

  const profiles: Profile[] = (profilesQ.data as Row[]).map((p) => ({ id: p.id, displayName: p.display_name, contact: '' }));

  // Member lookup: every member row we can see, across all events.
  const memberIds = new Map<string, string>();
  const memberUser = new Map<string, string>();
  for (const e of eventsQ.data as Row[]) {
    for (const m of e.event_members ?? []) {
      if (!m.user_id) continue;
      memberUser.set(m.id, m.user_id);
      if (!m.left_at) memberIds.set(`${e.id}|${m.user_id}`, m.id);
    }
  }
  const userOf = (memberId: string | null | undefined) => (memberId ? memberUser.get(memberId) ?? '' : '');

  const events: EventItem[] = (eventsQ.data as Row[]).map((e) => {
    const fns = [...(e.event_functions ?? [])].sort((a: Row, b: Row) => a.position - b.position);
    const main = fns[0];
    const rsvpFor = (memberId: string) =>
      (e.rsvps ?? []).find((r: Row) => r.member_id === memberId && r.function_id === main?.id)?.status as Rsvp | undefined;
    const type: EventType = EVENT_TYPES.includes(e.type) ? e.type : 'other';
    const rsvpRow = (memberId: string) => (e.rsvps ?? []).find((r: Row) => r.member_id === memberId && r.function_id === main?.id);
    const reconfirmFor = (memberId: string) =>
      (e.rsvps ?? []).find((r: Row) => r.member_id === memberId && r.function_id === main?.id)?.needs_reconfirm === true;
    const members = (e.event_members ?? [])
      .filter((m: Row) => m.user_id && !m.left_at)
      .map((m: Row) => ({
        memberId: m.id as string,
        userId: m.user_id as string,
        role: (m.role === 'guest' ? 'member' : m.role) as MemberRole,
        rsvp: rsvpFor(m.id) ?? 'pending',
        needsReconfirm: reconfirmFor(m.id),
        adults: (rsvpRow(m.id)?.adults as number | null | undefined) ?? null,
        kids: (rsvpRow(m.id)?.kids as number | null | undefined) ?? null,
        guests: Number(rsvpRow(m.id)?.guest_count ?? 0),
      }));
    return {
      id: e.id,
      title: e.title,
      type,
      startsAt: main?.starts_at ?? '',
      endsAt: main?.ends_at ?? main?.starts_at ?? '',
      venueName: main?.venue_name ?? '',
      venueAddress: main?.address ?? '',
      functionId: main?.id,
      latitude: main?.latitude ?? null,
      longitude: main?.longitude ?? null,
      status: e.status === 'archived' ? 'archived' : e.status === 'draft' ? 'draft' : e.status === 'postponed' ? 'postponed' : e.status === 'cancelled' ? 'cancelled' : 'active',
      createdBy: (e.created_by as string | null) ?? null,
      showAttendees: e.show_attendees !== false,
      coordinatorsCanInvite: e.coordinators_can_invite === true,
      askPartySize: e.ask_party_size === true,
      maxExtraGuests: (e.max_extra_guests as number | null) ?? null,
      rsvpDeadline: (e.rsvp_deadline as string | null) ?? null,
      timeZone: e.time_zone as string | undefined,
      storageUsedBytes: Number(e.storage_used_bytes ?? 0),
      storageQuotaBytes: Number(e.storage_quota_bytes ?? 0),
      members,
      invitees: (e.event_members ?? [])
        .filter((m: Row) => !m.user_id && !m.left_at)
        .map((m: Row) => ({
          memberId: m.id as string,
          name: (m.invited_name as string | null) ?? '',
          contact: inviteContacts.get(m.id),
          role: (m.role === 'guest' ? 'member' : m.role) as MemberRole,
          rsvp: rsvpFor(m.id) ?? 'pending',
        })),
    };
  });

  const helpers = new Map<string, string[]>();
  for (const h of helpersQ.data as Row[]) {
    helpers.set(h.task_id, [...(helpers.get(h.task_id) ?? []), userOf(h.member_id)]);
  }
  const tasks: Task[] = (tasksQ.data as Row[]).map((t) => ({
    id: t.id,
    eventId: t.event_id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.due_date ?? undefined,
    blockedReason: t.blocked_reason ?? undefined,
    assigneeIds: [userOf(t.owner_member_id), ...(helpers.get(t.id) ?? [])].filter(Boolean),
    hiddenFromGuests: t.hidden_from_guests === true,
  }));

  const messages: Message[] = (messagesQ.data as Row[]).map((m) => ({
    id: m.id,
    eventId: m.event_id,
    authorId: userOf(m.author_member_id),
    body: m.body ?? '',
    sentAt: m.created_at,
  }));

  const comments: Comment[] = (commentsQ.data as Row[]).map((c) => ({
    id: c.id,
    taskId: c.task_id,
    authorId: userOf(c.author_member_id),
    body: c.body,
    at: c.created_at,
  }));

  const photos: Photo[] = (mediaQ.data as Row[]).map((p, i) => ({
    id: p.id,
    eventId: p.event_id,
    uploaderId: userOf(p.uploader_member_id),
    caption: '',
    tint: MEDIA_TINTS[i % MEDIA_TINTS.length],
    at: p.created_at,
    storagePath: p.storage_path,
  }));

  const files: FileItem[] = (filesQ.data as Row[]).map((f) => ({
    id: f.id,
    eventId: f.event_id,
    name: f.name,
    size: formatBytes(Number(f.size_bytes)),
    uploaderId: userOf(f.uploader_member_id),
    date: String(f.created_at).slice(0, 10),
    storagePath: f.storage_path,
  }));

  const schedule: ScheduleItem[] = (scheduleQ.data as Row[]).map((s) => ({
    id: s.id,
    eventId: s.event_id,
    time: new Date(s.starts_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
    title: s.title,
  }));

  const eventTitles = new Map<string, string>((eventsQ.data as Row[]).map((e) => [e.id as string, e.title as string]));
  const notices: Notice[] = (notifQ.data as Row[]).map((n) => {
    const d = describeAlert(String(n.type), (n.data ?? {}) as Record<string, unknown>);
    const eventTitle = (n.event_id && eventTitles.get(n.event_id)) || (n.data?.title as string) || '';
    return {
      id: n.id,
      kind: d.kind,
      eventTitle,
      detail: d.detail,
      text: [d.kind, eventTitle, d.detail].filter(Boolean).join(' – '),
      link: n.link,
      read: n.read_at !== null,
      day: String(n.created_at).slice(0, 10),
    };
  });

  return { profiles, events, tasks, messages, notices, photos, files, schedule, comments, memberIds, memberUser, contacts, invitedKeys, contactGroups };
}

function buildWorkspace(d: Data, me: string, reload: () => Promise<void>): Workspace {
  const sb = supabase!;
  const memberOf = (eventId: string, userId: string) => d.memberIds.get(`${eventId}|${userId}`);
  const mentionRows = (eventId: string, userIds: string[]) =>
    userIds.map((u) => memberOf(eventId, u)).filter((m): m is string => !!m);
  const run = async (q: PromiseLike<{ error: { message: string } | null }>): Promise<string | null> => {
    const r = await q;
    if (r.error) return r.error.message;
    await reload();
    return null;
  };

  return {
    profiles: d.profiles,
    contacts: d.contacts,
    contactGroups: d.contactGroups,
    events: d.events,
    tasks: d.tasks,
    messages: d.messages,
    notices: d.notices,
    photos: d.photos,
    files: d.files,
    schedule: d.schedule,
    comments: d.comments,
    profileById: (id) => d.profiles.find((p) => p.id === id),
    eventById: (id) => d.events.find((e) => e.id === id),
    tasksFor: (eventId) => d.tasks.filter((t) => t.eventId === eventId),
    messagesFor: (eventId) => d.messages.filter((m) => m.eventId === eventId),
    commentsFor: (taskId) => d.comments.filter((c) => c.taskId === taskId),
    myMemberId: (eventId) => memberOf(eventId, me),
    canContribute: (eventId) => {
      const ev = d.events.find((x) => x.id === eventId);
      const mine = ev?.members.find((m) => m.userId === me);
      if (!ev || !mine) return false;
      if (ev.status === 'archived' || ev.status === 'cancelled') return false;
      return mine.role === 'admin' || mine.rsvp === 'accepted' || mine.rsvp === 'maybe';
    },

    updateTask: (taskId, patch) => {
      const row: Row = {};
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.priority !== undefined) row.priority = patch.priority;
      if (patch.dueDate !== undefined) row.due_date = patch.dueDate;
      if (patch.blockedReason !== undefined) row.blocked_reason = patch.blockedReason;
      if (patch.hiddenFromGuests !== undefined) row.hidden_from_guests = patch.hiddenFromGuests;
      return run(sb.from('tasks').update(row).eq('id', taskId));
    },

    createTask: async (eventId, input) => {
      const title = input.title.trim();
      if (!title) return { error: 'Give the task a title.' };
      const owners = input.assigneeIds.map((u) => memberOf(eventId, u)).filter((m): m is string => !!m);
      const ins = await sb.from('tasks')
        .insert({
          event_id: eventId,
          title,
          due_date: input.dueDate,
          priority: input.priority,
          owner_member_id: owners[0] ?? null,
          hidden_from_guests: input.hiddenFromGuests ?? false,
          created_by: me,
        })
        .select('id')
        .single();
      if (ins.error) return { error: ins.error.message };
      const taskId = ins.data.id as string;
      if (owners.length > 1) {
        const helpers = owners.slice(1).map((member_id) => ({ event_id: eventId, task_id: taskId, member_id }));
        const h = await sb.from('task_helpers').insert(helpers);
        if (h.error) return { id: taskId, error: `Task saved, but helpers were not added: ${h.error.message}` };
      }
      await reload();
      return { id: taskId };
    },

    setShowAttendees: (eventId, show) => run(sb.rpc('set_show_attendees', { p_event: eventId, p_show: show })),

    remindMember: async (memberId) => {
      const { data, error } = await sb.rpc('remind_member', { p_member: memberId });
      if (error) return { error: error.message };
      return { status: data as string };
    },

    setMemberRole: (eventId, userId, role) => {
      const member = memberOf(eventId, userId);
      if (!member) return Promise.resolve('This person is not a member of the event.');
      return run(sb.from('event_members').update({ role }).eq('id', member));
    },

    // One database call: the first person is the owner, the rest are helpers.
    claimTask: async (taskId) => {
      const { error } = await sb.rpc('claim_task', { p_task: taskId });
      await reload(); // also on failure, so a task someone else took stops showing as open
      return error?.message ?? null;
    },

    setTaskAssignees: (eventId, taskId, userIds) => {
      const members = userIds.map((u) => memberOf(eventId, u)).filter((m): m is string => !!m);
      return run(sb.rpc('set_task_assignees', { p_task: taskId, p_members: members }));
    },

    addComment: async (eventId, taskId, body, mentionUserIds = []) => {
      const author = memberOf(eventId, me);
      if (!author) return 'You are not a member of this event.';
      const ins = await sb.from('task_comments')
        .insert({ event_id: eventId, task_id: taskId, author_member_id: author, body })
        .select('id').single();
      if (ins.error) return ins.error.message;
      const rows = mentionRows(eventId, mentionUserIds).map((member_id) => ({ comment_id: ins.data.id, member_id }));
      if (rows.length) {
        const m = await sb.from('task_comment_mentions').insert(rows);
        if (m.error) return m.error.message;
      }
      await reload();
      return null;
    },

    postMessage: async (eventId, body, mentionUserIds = []) => {
      const author = memberOf(eventId, me);
      if (!author) return 'You are not a member of this event.';
      const ins = await sb.from('messages')
        .insert({ event_id: eventId, author_member_id: author, kind: 'text', body })
        .select('id').single();
      if (ins.error) return ins.error.message;
      const rows = mentionRows(eventId, mentionUserIds).map((member_id) => ({ message_id: ins.data.id, member_id }));
      if (rows.length) {
        const m = await sb.from('message_mentions').insert(rows);
        if (m.error) return m.error.message;
      }
      await reload();
      return null;
    },

    myRole: (eventId) => d.events.find((e) => e.id === eventId)?.members.find((m) => m.userId === me)?.role,
    myRsvp: (eventId) => d.events.find((e) => e.id === eventId)?.members.find((m) => m.userId === me)?.rsvp,
    canSeeAttendees: (eventId) => {
      const e = d.events.find((x) => x.id === eventId);
      if (!e) return false;
      const role = e.members.find((m) => m.userId === me)?.role;
      return role === 'admin' || role === 'coordinator' || e.showAttendees !== false;
    },

    respond: async (eventId, status, party) => {
      const fn = await sb.from('event_functions').select('id').eq('event_id', eventId).order('position').limit(1).single();
      if (fn.error) return fn.error.message;
      const r = await sb.rpc('respond_rsvp', { p_function: fn.data.id, p_status: status, p_guest_count: party?.guests ?? 0, p_adults: party?.adults ?? null, p_kids: party?.kids ?? null });
      if (r.error) return r.error.message;
      await reload();
      return null;
    },

    invitePerson: async (eventId, email, phone, name) => {
      const { data, error } = await sb.rpc('invite_person', {
        p_event: eventId,
        p_name: name?.trim() || null,
        p_email: email,
        p_phone: phone,
        p_channel: email ? 'email' : 'sms',
      });
      if (error) return { error: error.message };
      await reload();
      const res = data as { token?: string | null; result?: string } | null;
      if (!res?.token) return { error: res?.result === 'host' ? 'That person is the host.' : 'No invitation was created.' };
      // Keep the invitee as a contact for next time (the invitation itself is already saved).
      const key = email ? email.toLowerCase() : (phone ?? '').replace(/\D/g, '');
      await sb.from('contacts').upsert(
        {
          owner_user_id: me, contact_key: key, email: email?.toLowerCase() ?? null, phone: phone ?? null,
          ...(name?.trim() ? { name: name.trim() } : {}), // an unnamed invite keeps the name already saved
          last_used_at: new Date().toISOString(),
        },
        { onConflict: 'owner_user_id,contact_key' },
      );
      return { link: `${window.location.origin}/i/${res.token}` };
    },

    contactsFor: (eventId) => d.contacts
      .filter((c) => !d.invitedKeys.has(`${eventId}|${c.contactKey}`))
      .sort((a, b) => (a.name ?? a.email ?? a.phone ?? '').localeCompare(b.name ?? b.email ?? b.phone ?? '', undefined, { sensitivity: 'base' })),

    setInviteeName: (memberId, name) =>
      run(sb.from('event_members').update({ invited_name: name.trim() || null }).eq('id', memberId)),

    renameContactGroup: async (groupId, name) => {
      const clean = name.trim();
      if (!clean) return 'Enter a group name.';
      const { error } = await sb.from('contact_groups').update({ name: clean }).eq('id', groupId);
      if (error) return error.code === '23505' ? 'You already have a group with that name.' : error.message;
      await reload();
      return null;
    },

    addContact: async (input) => {
      const row = contactRow(input);
      if (typeof row === 'string') return row;
      const { error } = await sb.from('contacts').insert({ ...row, owner_user_id: me });
      if (error) return error.code === '23505' ? 'That email or phone is already in your contacts.' : error.message;
      await reload();
      return null;
    },

    updateContact: async (contactId, input) => {
      const row = contactRow(input);
      if (typeof row === 'string') return row;
      const { error } = await sb.from('contacts').update(row).eq('id', contactId);
      if (error) return error.code === '23505' ? 'That email or phone is already in your contacts.' : error.message;
      await reload();
      return null;
    },

    deleteContact: (contactId) => run(sb.from('contacts').delete().eq('id', contactId)),

    createContactGroup: async (name) => {
      const clean = name.trim();
      if (!clean) return { error: 'Enter a group name.' };
      const { error } = await sb.from('contact_groups').insert({ owner_user_id: me, name: clean });
      if (error) return { error: error.code === '23505' ? 'You already have a group with that name.' : error.message };
      await reload();
      return {};
    },

    deleteContactGroup: (groupId) => run(sb.from('contact_groups').delete().eq('id', groupId)),

    setGroupContacts: async (groupId, contactIds) => {
      // Replace the whole membership: remove the old rows, then insert the chosen contacts.
      const removed = await sb.from('contact_group_members').delete().eq('group_id', groupId);
      if (removed.error) return removed.error.message;
      if (contactIds.length > 0) {
        const added = await sb.from('contact_group_members').insert(
          contactIds.map((contact_id) => ({ group_id: groupId, contact_id, owner_user_id: me })),
        );
        if (added.error) return added.error.message;
      }
      await reload();
      return null;
    },

    updateEvent: (eventId, patch) => {
      const row: Row = {};
      if (patch.title !== undefined) row.title = patch.title;
      if (patch.coordinatorsCanInvite !== undefined) row.coordinators_can_invite = patch.coordinatorsCanInvite;
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.cancelMessage !== undefined) row.cancel_message = patch.cancelMessage;
      if (patch.rsvpDeadline !== undefined) row.rsvp_deadline = patch.rsvpDeadline;
      if (patch.askPartySize !== undefined) row.ask_party_size = patch.askPartySize;
      if (patch.maxExtraGuests !== undefined) row.max_extra_guests = patch.maxExtraGuests;
      return run(sb.from('events').update(row).eq('id', eventId));
    },

    updateSchedule: (functionId, startsAt, endsAt) =>
      run(sb.from('event_functions').update({ starts_at: startsAt, ends_at: endsAt }).eq('id', functionId)),

    updateVenue: (functionId, venue) =>
      run(sb.from('event_functions').update({
        venue_name: venue.name,
        address: venue.address,
        latitude: venue.latitude,
        longitude: venue.longitude,
      }).eq('id', functionId)),

    setInviteLinksActive: async (eventId, active) => {
      if (!active) {
        const r = await sb.from('event_links').update({ revoked_at: new Date().toISOString() }).eq('event_id', eventId).is('revoked_at', null);
        return r.error ? { error: r.error.message } : {};
      }
      const { data, error } = await sb.rpc('create_event_link', { p_event: eventId });
      if (error) return { error: error.message };
      await reload();
      return { token: data as string };
    },

    deleteEvent: (eventId, confirmTitle) => run(sb.rpc('delete_event', { p_event: eventId, p_confirm_title: confirmTitle })),

    uploadPhoto: async (eventId, file) => {
      const member = memberOf(eventId, me);
      if (!member) return 'You are not a member of this event.';
      let photo: { blob: Blob; width: number; height: number };
      try {
        photo = await stripImage(file);
      } catch (e) {
        return e instanceof Error ? e.message : 'This photo could not be processed.';
      }
      const path = `${eventId}/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from(BUCKET).upload(path, photo.blob, { contentType: 'image/jpeg' });
      if (up.error) return uploadError(up.error.message);
      const ins = await sb.from('media').insert({
        event_id: eventId,
        uploader_member_id: member,
        kind: 'photo',
        storage_path: path,
        mime_type: 'image/jpeg',
        size_bytes: photo.blob.size,
        width: photo.width,
        height: photo.height,
      });
      if (ins.error) {
        await sb.storage.from(BUCKET).remove([path]);
        return uploadError(ins.error.message);
      }
      await reload();
      return null;
    },

    uploadFile: async (eventId, file) => {
      const member = memberOf(eventId, me);
      if (!member) return 'You are not a member of this event.';
      if (file.size === 0) return `"${file.name}" is empty.`;
      if (file.size > MAX_UPLOAD_BYTES) return `"${file.name}" is larger than 20 MB.`;
      const path = `${eventId}/${crypto.randomUUID()}`;
      const type = file.type || 'application/octet-stream';
      const up = await sb.storage.from(BUCKET).upload(path, file, { contentType: type });
      if (up.error) return uploadError(up.error.message);
      const ins = await sb.from('files').insert({
        event_id: eventId,
        uploader_member_id: member,
        name: file.name.slice(0, 255),
        storage_path: path,
        mime_type: type,
        size_bytes: file.size,
      });
      if (ins.error) {
        await sb.storage.from(BUCKET).remove([path]);
        return uploadError(ins.error.message);
      }
      await reload();
      return null;
    },

    fileUrl: async (storagePath) => {
      const r = await sb.storage.from(BUCKET).createSignedUrl(storagePath, 3600);
      return r.data?.signedUrl ?? null;
    },

    createEvent: async (input) => {
      const { data, error } = await sb.rpc('create_event', {
        p_title: input.title,
        p_type: input.type,
        p_starts_at: input.startsAt,
        p_ends_at: input.endsAt ?? null,
        p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        p_description: input.description ?? '',
        p_venue_name: input.venueName,
        p_address: input.venueAddress,
        p_latitude: input.venueLatitude ?? null,
        p_longitude: input.venueLongitude ?? null,
        p_rsvp_deadline: input.rsvpDeadline ?? null,
        p_show_attendees: input.showAttendees ?? true,
        p_ask_party_size: input.askPartySize ?? false,
        p_max_extra_guests: input.maxExtraGuests ?? null,
      });
      if (error) return { error: error.message };
      await reload();
      return { id: data as string };
    },

    updateProfile: (displayName, locale) => run(sb.from('profiles').update({ display_name: displayName, locale }).eq('id', me)),

    loadMyPrefs: async () => {
      const [p, n] = await Promise.all([
        sb.from('profiles').select('locale').eq('id', me).single(),
        sb.from('notification_preferences').select('type,push,email').eq('user_id', me),
      ]);
      fail(p.error);
      fail(n.error);
      const rows = new Map<string, { push: boolean; email: boolean }>(
        ((n.data ?? []) as Row[]).map((r) => [r.type as string, { push: r.push as boolean, email: r.email as boolean }]),
      );
      // No saved choice means off.
      const push = (group: NotificationGroup) => rows.get(PREF_GROUPS[group][0])?.push ?? false;
      return {
        locale: (p.data as Row)?.locale ?? 'en',
        prefs: {
          tasks: push('tasks'),
          chat: push('chat'),
          reminders: push('reminders'),
          email: rows.get('mention')?.email ?? false,
        },
      };
    },

    saveNotificationPrefs: async (prefs) => {
      // One row per notification type, so the email switch covers RSVPs, invitations and event updates too.
      const groupOf = new Map<string, NotificationGroup>();
      for (const g of Object.keys(PREF_GROUPS) as NotificationGroup[]) for (const t of PREF_GROUPS[g]) groupOf.set(t, g);
      const rows = ALL_NOTIFICATION_TYPES.map((type) => {
        const group = groupOf.get(type);
        return { user_id: me, type, push: group ? prefs[group] : false, email: prefs.email, sms: false };
      });
      return run(sb.from('notification_preferences').upsert(rows, { onConflict: 'user_id,type' }));
    },

    markNoticesRead: (ids) => {
      let q = sb.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
      if (ids) q = q.in('id', ids);
      return run(q);
    },

    reload,
  };
}

const WorkspaceContext = createContext<Workspace | null>(null);

/** Tables that change while people use the app (all are in the supabase_realtime publication). */
const LIVE_TABLES = ['messages', 'rsvps', 'tasks', 'task_comments', 'notifications', 'event_members', 'media', 'files', 'events', 'event_functions'] as const;

/** Loads the workspace for the signed-in user. Render it inside RequireSignedIn. */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const me = user?.id ?? '';
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!supabase || !me) return;
    try {
      setData(await loadData());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    }
  }, [me]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Live updates (item 5): reload when something changes. Changes that arrive together are
  // merged into one reload. Row-level security decides what each person receives.
  useEffect(() => {
    if (!supabase || !me) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 300);
    };
    const client = supabase;
    const channel = LIVE_TABLES.reduce(
      (ch, table) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, later),
      client.channel(`workspace-${me}`),
    ).subscribe();
    return () => {
      clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [me, reload]);

  const value = useMemo(() => (data ? buildWorkspace(data, me, reload) : null), [data, me, reload]);

  if (error) {
    return (
      <div className="center-page">
        <EmptyState
          icon="alert"
          tint="rose"
          title="We could not load your events"
          text={error}
          action={<button type="button" className="btn btn-primary" onClick={() => void reload()}>Try again</button>}
        />
      </div>
    );
  }
  if (!value) return <AppShellSkeleton />;
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): Workspace {
  const w = useContext(WorkspaceContext);
  if (!w) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return w;
}
