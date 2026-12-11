/** State changes. Each function mutates a draft copy of the state. */
import type { AppState, EventItem, Member, Role, Rsvp, Task, TaskStatus, Venue } from '../types';
import { eventState, findMember, isLastAdmin, mainFunction, normaliseContact, rsvpDeadline } from './rules';

export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const getEvent = (s: AppState, id: string) => s.events.find((e) => e.id === id)!;
export const userName = (s: AppState, id?: string) => s.users.find((u) => u.id === id)?.name ?? 'Unassigned';

const admins = (e: EventItem) => e.members.filter((m) => m.role === 'admin' && !m.leftAt).map((m) => m.userId);
const invitees = (e: EventItem) => e.members.filter((m) => !m.leftAt && !m.optedOut).map((m) => m.userId);

/** Nobody is notified about their own action. */
export function notify(s: AppState, userIds: string[], text: string, link: string, actorId = s.currentUserId) {
  for (const userId of new Set(userIds)) {
    if (userId === actorId) continue;
    s.notifications.unshift({ id: uid('n'), userId, text, link, at: s.now, read: false });
  }
}

export interface NewEvent {
  title: string;
  type: string;
  emoji: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: Venue;
  instructions?: string;
  dressCode?: string;
  budget?: string;
  isPublic: boolean;
}

export function createEvent(s: AppState, input: NewEvent): string {
  const id = uid('ev');
  const { startsAt, endsAt, venue, ...rest } = input;
  s.events.push({
    ...rest,
    id,
    status: 'draft',
    createdBy: s.currentUserId,
    functions: [{ id: uid('fn'), title: input.title, startsAt, endsAt, venue }],
    settings: { coordinatorsCanInvite: false, maybeHasAccess: true, requireApproval: false },
    link: { token: uid('inv'), revoked: false },
    members: [{ userId: s.currentUserId, role: 'admin', rsvp: 'accepted', approved: true, chatEnabled: true }],
  });
  return id;
}

/** BR-4: reuse an existing person with the same phone or email. */
export function findOrCreateUser(s: AppState, name: string, contact: string): string {
  const key = normaliseContact(contact);
  const found = s.users.find((u) => normaliseContact(u.contact) === key);
  if (found) return found.id;
  const id = uid('u');
  s.users.push({ id, name: name.trim() || contact.split('@')[0], contact: contact.trim() });
  return id;
}

const newMember = (userId: string, approved = true): Member => ({
  userId,
  role: 'member',
  rsvp: 'pending',
  approved,
  chatEnabled: true,
});

export function activate(e: EventItem) {
  if (e.status === 'draft') e.status = 'active';
}

export function invite(s: AppState, eventId: string, userIds: string[]): number {
  const e = getEvent(s, eventId);
  let added = 0;
  for (const userId of new Set(userIds)) {
    const existing = e.members.find((m) => m.userId === userId);
    if (existing && !existing.leftAt) continue; // already invited, or opted out (RSVP-3)
    if (existing) Object.assign(existing, newMember(userId), { leftAt: undefined });
    else e.members.push(newMember(userId));
    notify(s, [userId], `You are invited to ${e.title}.`, `/i/${e.link.token}`);
    added++;
  }
  if (added) activate(e);
  return added;
}

/** Reply from the invitation page. Returns an error message, or undefined on success. */
export function replyByLink(s: AppState, eventId: string, userId: string, rsvp: Rsvp): string | undefined {
  const e = getEvent(s, eventId);
  let m = e.members.find((x) => x.userId === userId);
  if (m?.leftAt) {
    Object.assign(m, newMember(userId, !e.settings.requireApproval), { leftAt: undefined });
  }
  if (!m) {
    m = newMember(userId, !e.settings.requireApproval);
    e.members.push(m);
    if (!m.approved) notify(s, admins(e), `${userName(s, userId)} asks to join ${e.title}.`, `/events/${e.id}/people`, userId);
  }
  if (new Date(s.now) > new Date(rsvpDeadline(e))) return 'The reply deadline has passed. Contact the organiser.';
  m.optedOut = false;
  activate(e);
  setRsvp(s, eventId, userId, rsvp);
}

export function setRsvp(s: AppState, eventId: string, userId: string, rsvp: Rsvp) {
  const e = getEvent(s, eventId);
  const m = e.members.find((x) => x.userId === userId);
  if (!m) return;
  m.rsvp = rsvp;
  m.needsReconfirm = false;
  notify(s, admins(e), `${userName(s, userId)} replied "${rsvp}" to ${e.title}.`, `/events/${e.id}/people`, userId);
}

export function optOut(s: AppState, eventId: string, userId: string) {
  const m = getEvent(s, eventId).members.find((x) => x.userId === userId);
  if (!m || isLastAdmin(getEvent(s, eventId), userId)) return;
  unassignOpenTasks(s, eventId, userId);
  m.optedOut = true;
}

function unassignOpenTasks(s: AppState, eventId: string, userId: string) {
  const open = s.tasks.filter((t) => t.eventId === eventId && t.status !== 'completed' && t.assignees.some((a) => a.userId === userId));
  for (const t of open) t.assignees = t.assignees.filter((a) => a.userId !== userId);
  return open.length;
}

/** BR-7 and BR-8: used for both leaving and removal. */
export function removeMember(s: AppState, eventId: string, userId: string): string | undefined {
  const e = getEvent(s, eventId);
  if (isLastAdmin(e, userId)) return 'Make someone else an admin first.';
  const m = e.members.find((x) => x.userId === userId);
  if (!m) return;
  m.leftAt = s.now;
  const n = unassignOpenTasks(s, eventId, userId);
  if (n) notify(s, admins(e), `${n} task(s) are now unassigned in ${e.title}.`, `/events/${e.id}/tasks`);
}

export function setRole(s: AppState, eventId: string, userId: string, role: Role): string | undefined {
  const e = getEvent(s, eventId);
  if (role !== 'admin' && isLastAdmin(e, userId)) return 'Make someone else an admin first.';
  const m = findMember(e, userId);
  if (m) m.role = role;
}

export function remind(s: AppState, eventId: string, userId: string) {
  const e = getEvent(s, eventId);
  const m = findMember(e, userId);
  if (!m) return;
  m.remindedOn = s.now.slice(0, 10);
  notify(s, [userId], `Reminder: please reply to ${e.title}.`, `/i/${e.link.token}`);
}

/** EVT-5 and BR-3 */
export function editSchedule(s: AppState, eventId: string, startsAt: string, endsAt: string, venue: Venue) {
  const e = getEvent(s, eventId);
  const f = mainFunction(e);
  const dateChanged = f.startsAt !== startsAt || f.endsAt !== endsAt;
  const venueChanged = f.venue.name !== venue.name || f.venue.address !== venue.address;
  const wasPostponed = e.status === 'postponed';
  Object.assign(f, { startsAt, endsAt, venue });
  if (wasPostponed) e.status = 'active';
  if (dateChanged || wasPostponed) {
    for (const m of e.members) {
      if (m.userId !== e.createdBy && (m.rsvp === 'accepted' || m.rsvp === 'maybe')) m.needsReconfirm = true;
    }
  }
  if (dateChanged || venueChanged || wasPostponed) {
    notify(s, invitees(e), `${e.title}: the date or venue changed.`, `/events/${e.id}`);
  }
}

export function postpone(s: AppState, eventId: string) {
  const e = getEvent(s, eventId);
  e.status = 'postponed';
  notify(s, invitees(e), `${e.title} is postponed. A new date will follow.`, `/events/${e.id}`);
}

export function cancelEvent(s: AppState, eventId: string, message: string) {
  const e = getEvent(s, eventId);
  e.status = 'cancelled';
  e.cancelMessage = message.trim() || undefined;
  notify(s, invitees(e), `${e.title} is cancelled.`, `/events/${e.id}`);
}

export function archive(s: AppState, eventId: string) {
  const e = getEvent(s, eventId);
  e.status = 'archived';
  e.keepActive = false;
}

/** Only for events that have ended (section 6.1). */
export function keepActive(s: AppState, eventId: string) {
  const e = getEvent(s, eventId);
  if (e.status === 'archived') e.status = 'active';
  if (eventState(e, s.now) === 'completed') e.keepActive = true;
}

export function deleteEvent(s: AppState, eventId: string) {
  const e = getEvent(s, eventId);
  e.deletedAt = s.now;
  notify(s, invitees(e), `${e.title} will be permanently deleted in 30 days. Download your photos.`, `/events/${e.id}/memories`);
}

export const restoreEvent = (s: AppState, eventId: string) => {
  getEvent(s, eventId).deletedAt = undefined;
};

export function addTask(s: AppState, eventId: string, patch: Partial<Task> & { title: string }) {
  const t: Task = { id: uid('t'), eventId, priority: 'medium', status: 'notStarted', comments: [], assignees: [], ...patch };
  s.tasks.push(t);
  if (t.assignees.length) notify(s, t.assignees.map((a) => a.userId), `${userName(s, s.currentUserId)} assigned you "${t.title}".`, `/events/${t.eventId}/tasks/${t.id}`);
  return t.id;
}

/** Sets who is on the task. People already on it keep their acceptance; new people must accept. */
export function assignTask(s: AppState, taskId: string, userIds: string[]) {
  const t = s.tasks.find((x) => x.id === taskId)!;
  const before = new Set(t.assignees.map((a) => a.userId));
  t.assignees = [...new Set(userIds)].map(
    (userId) => t.assignees.find((a) => a.userId === userId) ?? { userId, accepted: userId === s.currentUserId },
  );
  const added = t.assignees.map((a) => a.userId).filter((id) => !before.has(id) && id !== s.currentUserId);
  if (added.length) notify(s, added, `${userName(s, s.currentUserId)} assigned you "${t.title}".`, `/events/${t.eventId}/tasks/${t.id}`);
}

/** The assignee accepts their own assignment. */
export function acceptTask(s: AppState, taskId: string, userId: string) {
  const a = s.tasks.find((x) => x.id === taskId)!.assignees.find((x) => x.userId === userId);
  if (a) a.accepted = true;
}

/** BR-10: Blocked needs a reason. */
export function setTaskStatus(s: AppState, taskId: string, status: TaskStatus, reason = ''): string | undefined {
  const t = s.tasks.find((x) => x.id === taskId)!;
  if (status === 'blocked' && !reason.trim()) return 'Say what is blocking this task.';
  t.status = status;
  t.blockedReason = status === 'blocked' ? reason.trim() : undefined;
  acceptTask(s, taskId, s.currentUserId);
}

/** The current person declines their own assignment. */
export function declineTask(s: AppState, taskId: string) {
  const t = s.tasks.find((x) => x.id === taskId)!;
  const e = getEvent(s, t.eventId);
  notify(s, admins(e), `${userName(s, s.currentUserId)} declined "${t.title}".`, `/events/${e.id}/tasks/${t.id}`);
  t.assignees = t.assignees.filter((a) => a.userId !== s.currentUserId);
}

export function mentionedUsers(s: AppState, e: EventItem, body: string) {
  const lower = body.toLowerCase();
  return invitees(e).filter((id) => {
    const first = userName(s, id).split(' ')[0].toLowerCase();
    return new RegExp(`@${first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(lower);
  });
}

export function addComment(s: AppState, taskId: string, body: string) {
  const t = s.tasks.find((x) => x.id === taskId)!;
  const e = getEvent(s, t.eventId);
  t.comments.push({ id: uid('c'), authorId: s.currentUserId, body, at: s.now });
  notify(s, mentionedUsers(s, e, body), `${userName(s, s.currentUserId)} mentioned you on "${t.title}".`, `/events/${e.id}/tasks/${t.id}`);
}

export function sendMessage(s: AppState, eventId: string, body: string, extra: { photo?: string; fileName?: string } = {}) {
  const e = getEvent(s, eventId);
  s.messages.push({ id: uid('m'), eventId, authorId: s.currentUserId, body, at: s.now, ...extra });
  notify(s, mentionedUsers(s, e, body), `${userName(s, s.currentUserId)} mentioned you in ${e.title}.`, `/events/${e.id}/chat`);
}
