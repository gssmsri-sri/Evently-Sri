import { describe, expect, it } from 'vitest';
import { demoDates, seed } from '../data/seed';
import {
  addTask, archive, cancelEvent, createEvent, deleteEvent, editSchedule, findOrCreateUser, getEvent, invite, keepActive,
  mentionedUsers, removeMember, replyByLink, setTaskStatus,
} from './actions';
import {
  can, checkCode, compareByName, eventState, findMember, hasGroupAccess, isAssignee, isOverdue, isPastDueDate, isPastStart,
  isRecoverable, rsvpCounts, sortTasks, storageUsed, validateTimes,
} from './rules';

const [PLANNING, EVENT_DAY, AFTER] = demoDates('2027-05-31T12:30').map((d) => d.value);
const base = () => seed(PLANNING);

describe('dates', () => {
  it('moves the sample data to whatever today is', () => {
    const s = seed('2026-11-25T22:00');
    expect(s.now).toBe('2026-11-25T22:00');
    expect(getEvent(s, 'ev1').functions[0].startsAt).toBe('2026-12-01T12:30');
    expect(s.tasks.filter((t) => isOverdue(t, s.now)).map((t) => t.title)).toEqual(['Cake pickup']);
    expect(s.messages.every((m) => m.at < s.now)).toBe(true);
  });
  it('rejects only past starts and due dates', () => {
    const now = '2026-11-25T22:00';
    expect(isPastStart('2026-11-25T21:59', now)).toBe(true);
    expect(isPastStart('2026-11-25T22:01', now)).toBe(false);
    expect(isPastStart('2026-12-10T10:00', now)).toBe(false);
    expect(isPastDueDate('2026-11-24', now)).toBe(true);
    expect(isPastDueDate('2026-11-25', now)).toBe(false);
    expect(isPastDueDate('', now)).toBe(false);
  });
});

describe('seed data', () => {
  it('matches the build guide', () => {
    const s = base();
    const e = getEvent(s, 'ev1');
    expect(rsvpCounts(e, s.now)).toMatchObject({ accepted: 26, maybe: 4, pending: 2 });
    const tasks = s.tasks.filter((t) => t.eventId === 'ev1');
    expect(tasks).toHaveLength(25);
    expect(tasks.filter((t) => t.status === 'completed')).toHaveLength(18);
    expect(tasks.filter((t) => t.status === 'inProgress')).toHaveLength(5);
    expect(tasks.filter((t) => isOverdue(t, s.now)).map((t) => t.title)).toEqual(['Cake pickup']);
  });
});

describe('event states', () => {
  it('follows the clock', () => {
    const e = getEvent(base(), 'ev1');
    expect(eventState(e, PLANNING)).toBe('active');
    expect(eventState(e, EVENT_DAY)).toBe('eventDay');
    expect(eventState(e, AFTER)).toBe('completed');
  });
  it('turns pending replies into no response after the deadline', () => {
    expect(rsvpCounts(getEvent(base(), 'ev1'), AFTER)).toMatchObject({ pending: 0, noResponse: 2 });
  });
  it('makes archived and cancelled events read-only, and Keep Active reopens', () => {
    const s = base();
    s.now = AFTER;
    archive(s, 'ev1');
    expect(can(getEvent(s, 'ev1'), 'u0', 'chat', s.now)).toBe(false);
    keepActive(s, 'ev1');
    expect(can(getEvent(s, 'ev1'), 'u0', 'chat', s.now)).toBe(true);
    cancelEvent(s, 'ev2', '');
    expect(can(getEvent(s, 'ev2'), 'u4', 'chat', s.now)).toBe(false);
  });
  it('keeps deleted events recoverable for 30 days', () => {
    const s = base();
    deleteEvent(s, 'ev1');
    const e = getEvent(s, 'ev1');
    expect(isRecoverable(e, '2027-06-23T09:00')).toBe(true);
    expect(isRecoverable(e, '2027-06-25T09:00')).toBe(false);
  });
});

describe('permissions', () => {
  const e = () => getEvent(base(), 'ev1');
  it('separates the roles', () => {
    expect(can(e(), 'u0', 'editEvent', PLANNING)).toBe(true);
    expect(can(e(), 'u1', 'manageTasks', PLANNING)).toBe(true);
    expect(can(e(), 'u1', 'editEvent', PLANNING)).toBe(false);
    expect(can(e(), 'u2', 'manageTasks', PLANNING)).toBe(false);
    expect(can(e(), 'u2', 'chat', PLANNING)).toBe(true);
    expect(can(e(), 'u31', 'chat', PLANNING)).toBe(false); // pending
    expect(can(e(), 'u37', 'participate', PLANNING)).toBe(false); // not invited
  });
  it('lets coordinators invite only when enabled', () => {
    const event = e();
    expect(can(event, 'u1', 'invite', PLANNING)).toBe(false);
    event.settings.coordinatorsCanInvite = true;
    expect(can(event, 'u1', 'invite', PLANNING)).toBe(true);
  });
  it('follows the Maybe setting', () => {
    const event = e();
    const maybe = event.members.find((m) => m.rsvp === 'maybe')!;
    expect(hasGroupAccess(event, maybe)).toBe(true);
    event.settings.maybeHasAccess = false;
    expect(hasGroupAccess(event, maybe)).toBe(false);
  });
});

describe('contact order', () => {
  it('sorts by first name, then last name', () => {
    const names = ['Ravi Kumar', 'Meera Shah', 'Ravi Anand', 'Arjun', 'Meera Iyer'];
    expect([...names].sort(compareByName)).toEqual(['Arjun', 'Meera Iyer', 'Meera Shah', 'Ravi Anand', 'Ravi Kumar']);
  });
});

describe('membership', () => {
  it('protects the last admin', () => {
    expect(removeMember(base(), 'ev1', 'u0')).toMatch(/admin/);
  });
  it('unassigns open tasks only', () => {
    const s = base();
    removeMember(s, 'ev1', 'u2');
    expect(s.tasks.some((t) => isAssignee(t, 'u2') && t.status !== 'completed')).toBe(false);
    expect(s.tasks.some((t) => isAssignee(t, 'u2'))).toBe(true);
    expect(findMember(getEvent(s, 'ev1'), 'u2')).toBeUndefined();
  });
  it('merges invitations for the same contact', () => {
    const s = base();
    expect(findOrCreateUser(s, 'x', ' ARJUN@example.com ')).toBe('u1');
    expect(invite(s, 'ev1', ['u1'])).toBe(0);
  });
  it('holds link joiners for approval when asked', () => {
    const s = base();
    getEvent(s, 'ev1').settings.requireApproval = true;
    const id = findOrCreateUser(s, 'New', 'new@example.com');
    expect(replyByLink(s, 'ev1', id, 'accepted')).toBeUndefined();
    expect(hasGroupAccess(getEvent(s, 'ev1'), findMember(getEvent(s, 'ev1'), id))).toBe(false);
  });
  it('matches whole names in mentions', () => {
    const s = base();
    expect(mentionedUsers(s, getEvent(s, 'ev1'), 'hi @priya!')).toEqual(['u2']);
    expect(mentionedUsers(s, getEvent(s, 'ev1'), 'hi @priyanka')).toEqual([]);
  });
});

describe('sign-in codes', () => {
  const sent = { code: '123456', sentAt: 0, wrongTries: 0 };
  it('accepts the right code within 10 minutes', () => {
    expect(checkCode(sent, ' 123456 ', 599_999)).toBe('ok');
    expect(checkCode(sent, '123456', 600_000)).toBe('expired');
  });
  it('locks on the fifth wrong try and stays locked', () => {
    expect(checkCode({ ...sent, wrongTries: 3 }, '000000', 1)).toBe('wrong');
    expect(checkCode({ ...sent, wrongTries: 4 }, '000000', 1)).toBe('locked');
    expect(checkCode({ ...sent, wrongTries: 5 }, '123456', 1)).toBe('locked');
  });
});

describe('storage', () => {
  it("counts only this event's photos and files", () => {
    const s = base();
    const photos = s.media.reduce((n, m) => n + m.size, 0);
    const files = s.files.reduce((n, f) => n + f.size, 0);
    expect(storageUsed(s, 'ev1')).toBe(photos + files);
    expect(storageUsed(s, 'ev2')).toBe(0);
  });
});

describe('events and tasks', () => {
  it('starts as a draft and activates on the first invitation', () => {
    const s = base();
    const id = createEvent(s, {
      title: 'T', type: 'Party', emoji: '🎉', description: '', isPublic: false,
      startsAt: '2027-07-01T10:00', endsAt: '2027-07-01T13:00', venue: { name: '', address: '' },
    });
    expect(getEvent(s, id).status).toBe('draft');
    invite(s, id, ['u1']);
    expect(getEvent(s, id).status).toBe('active');
  });
  it('asks for reconfirmation after a date change', () => {
    const s = base();
    const f = getEvent(s, 'ev1').functions[0];
    editSchedule(s, 'ev1', '2027-06-05T12:30', '2027-06-05T15:30', f.venue);
    expect(findMember(getEvent(s, 'ev1'), 'u2')!.needsReconfirm).toBe(true);
    expect(findMember(getEvent(s, 'ev1'), 'u0')!.needsReconfirm).toBeFalsy();
  });
  it('rejects an end before the start', () => {
    expect(validateTimes('2027-01-02T10:00', '2027-01-02T09:00')).toBeTruthy();
    expect(validateTimes('2027-01-02T10:00', '2027-01-02T11:00')).toBeUndefined();
  });
  it('needs a reason to block, and sorts overdue first', () => {
    const s = base();
    const id = addTask(s, 'ev1', { title: 'New' });
    expect(setTaskStatus(s, id, 'blocked')).toBeTruthy();
    expect(setTaskStatus(s, id, 'blocked', 'waiting')).toBeUndefined();
    expect(sortTasks(s.tasks, s.now)[0].title).toBe('Cake pickup');
  });
});
