/**
 * Screen inventory from DEVELOPER_REQUIREMENTS.md section 7.2.
 * Keep this in step with that table. Each page file reads its entry here.
 */
export interface ScreenSpec {
  id: string;
  name: string;
  route: string;
  primaryAction: string;
  mustShow: string[];
  /** Release from the requirements, where one is given. */
  release?: 'R2';
}

export const SCREENS = {
  S01: { id: 'S01', name: 'Welcome and sign in', route: '/login', primaryAction: 'Send code', mustShow: ['Phone or email field', 'Privacy link'] },
  S02: { id: 'S02', name: 'Home', route: '/', primaryAction: 'Create event', mustShow: ['Next event card', 'My open tasks', 'Pending invitations'] },
  S03: { id: 'S03', name: 'Events', route: '/events', primaryAction: 'Open event', mustShow: ['Filters: Upcoming, Drafts, Past'] },
  S04: { id: 'S04', name: 'Create event', route: '/events/new', primaryAction: 'Create', mustShow: ['Step 1: What', 'Step 2: When and where', 'Step 3: Review'] },
  S05: { id: 'S05', name: 'Invite', route: '/events/:id/invite', primaryAction: 'Send invitations', mustShow: ['Contacts', 'Email', 'Link', 'Selected count'] },
  S06: { id: 'S06', name: 'Invitation page', route: '/i/:token', primaryAction: 'Accept', mustShow: ['Basics', 'Map link', 'Accept, Maybe, Decline'] },
  S07: { id: 'S07', name: 'Overview', route: '/events/:id', primaryAction: 'Context action', mustShow: ['Countdown', 'RSVP counts', 'Task progress', 'Unread', 'Photos', 'Location'] },
  S08: { id: 'S08', name: 'People', route: '/events/:id/people', primaryAction: 'Invite', mustShow: ['Grouped by RSVP', 'Role badges', 'Remind'] },
  S09: { id: 'S09', name: 'Tasks', route: '/events/:id/tasks', primaryAction: 'Add task', mustShow: ['Filters: Mine, All, Overdue, Blocked'] },
  S10: { id: 'S10', name: 'Task detail', route: '/events/:id/tasks/:taskId', primaryAction: 'Update status', mustShow: ['Assignees', 'Due date', 'Priority', 'Attachments', 'Thread'] },
  S11: { id: 'S11', name: 'Chat', route: '/events/:id/chat', primaryAction: 'Send', mustShow: ['Messages', 'Pinned announcement', '@mentions'] },
  S12: { id: 'S12', name: 'Memories', route: '/events/:id/memories', primaryAction: 'Add photos', mustShow: ['Grid', 'Uploader', 'Multi-select download'] },
  S13: { id: 'S13', name: 'Files', route: '/events/:id/files', primaryAction: 'Upload', mustShow: ['Name', 'Size', 'Uploader', 'Date'] },
  S14: { id: 'S14', name: 'Settings', route: '/events/:id/settings', primaryAction: 'Save', mustShow: ['Permissions', 'Link control', 'Cancel event', 'Delete event'] },
  S15: { id: 'S15', name: 'Wrap-up', route: '/events/:id/complete', primaryAction: 'Archive', mustShow: ['Summary', 'Keep Active', 'Archive', 'Delete'] },
  S16: { id: 'S16', name: 'Alerts', route: '/notifications', primaryAction: 'Open item', mustShow: ['Grouped by day', 'Unread state'] },
  S17: { id: 'S17', name: 'Profile', route: '/profile', primaryAction: 'Save', mustShow: ['Details', 'Notifications', 'Language', 'Export data', 'Delete account'] },
  S18: { id: 'S18', name: 'Event Day', route: '/events/:id/live', primaryAction: 'Share moment', mustShow: ['Headcount', 'Urgent tasks', 'Schedule', 'Venue', 'Contacts'], release: 'R2' },
} satisfies Record<string, ScreenSpec>;

export type ScreenId = keyof typeof SCREENS;
