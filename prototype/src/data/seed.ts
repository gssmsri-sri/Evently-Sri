import type { AppState, Media, Member, Task, TaskStatus, User } from '../types';
import { DAY, toLocal } from '../store/rules';

/** The sample data below is written as if today were this date, then moved to the real today. */
const WRITTEN_FOR = '2027-05-25';

function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00`);
  d.setDate(d.getDate() + days);
  return toLocal(d).slice(0, 10);
}

/** Moves every stored date or date-time by whole days. */
function shiftDates<T>(value: T, days: number): T {
  if (typeof value === 'string') {
    return (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(value) ? addDays(value.slice(0, 10), days) + value.slice(10) : value) as T;
  }
  if (Array.isArray(value)) return value.map((v) => shiftDates(v, days)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shiftDates(v, days)])) as T;
  }
  return value;
}

/** Demo clock choices, relative to the sample event's start. */
export function demoDates(eventStart: string) {
  const day = eventStart.slice(0, 10);
  return [
    { label: '6 days before the sample event', value: `${addDays(day, -6)}T09:00` },
    { label: 'Sample event day', value: `${day}T13:00` },
    { label: 'Day after the sample event', value: `${addDays(day, 1)}T10:00` },
  ];
}

const NAMES = [
  'Meera', 'Arjun', 'Priya', 'Lakshmi', 'Ravi', 'Kiran', 'Anil', 'Venkat', 'Divya', 'Rahul', 'Sneha', 'Vikram',
  'Anjali', 'Manoj', 'Pooja', 'Sanjay', 'Deepa', 'Naveen', 'Kavya', 'Harish', 'Swathi', 'Ganesh', 'Nisha', 'Rohit',
  'Bhavana', 'Karthik', 'Shruti', 'Mahesh', 'Asha', 'Tarun', 'Geetha', 'Suresh', 'Latha',
  // contacts who are not invited yet
  'Farhan', 'Joseph', 'Ritu', 'Imran', 'Neha',
];

const users: User[] = NAMES.map((name, i) => ({
  id: `u${i}`,
  name,
  contact: i % 2 ? `${name.toLowerCase()}@example.com` : `+91 90000 ${String(10000 + i)}`,
}));

export function placeholderPhoto(emoji: string, hue: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl(${hue},70%,70%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360},70%,45%)"/></linearGradient></defs><rect width="320" height="320" fill="url(#g)"/><text x="160" y="200" font-size="120" text-anchor="middle">${emoji}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const member = (userId: string, patch: Partial<Member> = {}): Member => ({
  userId,
  role: 'member',
  rsvp: 'accepted',
  approved: true,
  chatEnabled: true,
  ...patch,
});

function seedTasks(): Task[] {
  const done = [
    'Book venue', 'Finalise guest list', 'Send invitations', 'Choose theme', 'Order cake', 'Confirm menu',
    'Book photographer', 'Shortlist music', 'Buy return gifts', 'Print banner', 'Arrange seating', 'Pay venue advance',
    'Order flowers', 'Buy candles', 'Plan games', 'Confirm parking', 'Collect food preferences', 'Prepare photo wall',
  ];
  const rows: [string, TaskStatus, string, string, Task['priority']][] = [
    ['Cake pickup', 'inProgress', 'u1', '2027-05-24', 'high'],
    ['Arrange decorations', 'inProgress', 'u2', '2027-05-29', 'high'],
    ['Confirm catering', 'inProgress', 'u4', '2027-05-28', 'medium'],
    ['Arrange music', 'inProgress', 'u5', '2027-05-29', 'medium'],
    ['Send reminders', 'inProgress', 'u0', '2027-05-30', 'low'],
    ['Pack return gifts', 'notStarted', 'u3', '2027-05-30', 'medium'],
    ['Brief the photographer', 'notStarted', '', '2027-05-30', 'low'],
  ];
  const finished: Task[] = done.map((title, i) => ({
    id: `td${i}`, eventId: 'ev1', title, assignees: [{ userId: `u${(i % 5) + 1}`, accepted: true }],
    dueDate: `2027-05-${String(2 + i).padStart(2, '0')}`, priority: 'medium', status: 'completed', comments: [],
  }));
  const open: Task[] = rows.map(([title, status, owner, dueDate, priority], i) => ({
    id: `to${i}`, eventId: 'ev1', title, status,
    assignees: owner ? [{ userId: owner, accepted: status === 'inProgress' }] : [], dueDate, priority, comments: [],
  }));
  open[1].comments = [
    { id: 'c1', authorId: 'u0', body: '@Priya any update on the decorator?', at: '2027-05-23T18:10' },
    { id: 'c2', authorId: 'u2', body: 'Decorator confirmed. Sharing colours tonight.', at: '2027-05-23T19:02' },
  ];
  return [...finished, ...open];
}

const textFile = (id: string, name: string, uploaderId: string, body: string) => ({
  id, eventId: 'ev1', uploaderId, name, size: body.length, at: '2027-05-23T12:00',
  data: `data:text/plain;charset=utf-8,${encodeURIComponent(body)}`,
});

export function seed(now: string = toLocal(new Date())): AppState {
  const days = Math.round((Date.parse(now.slice(0, 10)) - Date.parse(WRITTEN_FOR)) / DAY);
  return { ...shiftDates(sample(), days), now };
}

function sample(): AppState {
  const guests: Member[] = Array.from({ length: 32 }, (_, i) => {
    const id = `u${i + 1}`;
    if (i + 1 === 1) return member(id, { role: 'coordinator' });
    if (i >= 30) return member(id, { rsvp: 'pending' }); // Suresh and Latha
    if (i >= 26) return member(id, { rsvp: 'maybe' });
    return member(id);
  });
  const photos: Media[] = ['🎂', '🎈', '🎉', '🌸', '🎁', '🕯️', '🍰', '🎶', '📸'].map((emoji, i) => ({
    id: `p${i}`, eventId: 'ev1', uploaderId: `u${i % 4}`, src: placeholderPhoto(emoji, i * 41),
    size: 1_800_000, at: '2027-05-22T17:00',
  }));

  return {
    version: 2,
    now: `${WRITTEN_FOR}T09:00`,
    currentUserId: 'u0',
    users,
    events: [
      {
        id: 'ev1', title: "Lakshmi's 18th Birthday", type: 'Birthday', emoji: '🎂',
        description: 'Lunch celebration with family and friends.', instructions: 'Please arrive by 12:00.',
        dressCode: 'Smart casual', isPublic: false, status: 'active', createdBy: 'u0',
        functions: [{
          id: 'fn1', title: "Lakshmi's 18th Birthday", startsAt: '2027-05-31T12:30', endsAt: '2027-05-31T15:30',
          venue: { name: 'Zaatar', address: 'Bellandur, Bengaluru' },
        }],
        settings: { coordinatorsCanInvite: false, maybeHasAccess: true, requireApproval: false },
        link: { token: 'demo-birthday', revoked: false },
        members: [member('u0', { role: 'admin' }), ...guests],
      },
      {
        id: 'ev2', title: "Ravi's Housewarming", type: 'Housewarming', emoji: '🏠',
        description: 'Breakfast and house blessing.', isPublic: false, status: 'active', createdBy: 'u4',
        functions: [{
          id: 'fn2', title: "Ravi's Housewarming", startsAt: '2027-06-12T08:00', endsAt: '2027-06-12T12:00',
          venue: { name: 'Green Meadows, Flat 302', address: 'Sarjapur Road, Bengaluru' },
        }],
        settings: { coordinatorsCanInvite: false, maybeHasAccess: true, requireApproval: false },
        link: { token: 'demo-housewarming', revoked: false },
        members: [member('u4', { role: 'admin' }), member('u0', { rsvp: 'pending' }), member('u5')],
      },
    ],
    tasks: seedTasks(),
    messages: [
      { id: 'm1', eventId: 'ev1', authorId: 'u0', body: 'Welcome everyone! Please reach by 12.', at: '2027-05-22T10:00' },
      { id: 'm2', eventId: 'ev1', authorId: 'u2', body: 'Decorations are sorted 👍', at: '2027-05-23T19:05' },
      { id: 'm3', eventId: 'ev1', authorId: 'u4', body: '@Meera should I confirm 30 vegetarian meals?', at: '2027-05-24T08:30' },
      { id: 'm4', eventId: 'ev1', authorId: 'u1', body: "I'll pick up the cake.", at: '2027-05-24T09:15' },
    ],
    media: photos,
    files: [
      textFile('f1', 'Lunch menu.txt', 'u4', 'Starters, biryani, paneer curry, cake and ice cream.'),
      textFile('f2', 'Run sheet.txt', 'u0', '12:00 Arrive\n12:30 Welcome\n13:00 Lunch\n14:30 Cake cutting'),
    ],
    notifications: [
      { id: 'n1', userId: 'u0', text: "You are invited to Ravi's Housewarming.", link: '/i/demo-housewarming', at: '2027-05-24T12:00', read: false },
      { id: 'n2', userId: 'u0', text: "Ravi mentioned you in Lakshmi's 18th Birthday.", link: '/events/ev1/chat', at: '2027-05-24T08:30', read: false },
    ],
    lastRead: { 'ev1:u0': '2027-05-23T23:00' },
    muted: {},
  };
}
