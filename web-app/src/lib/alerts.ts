/** Plain-words label and detail line for an alert, from its type and the data saved with it. */

const KIND: Record<string, string> = {
  invitation: 'Invitation',
  rsvp_received: 'Reply received',
  rsvp_reminder: 'Reply reminder',
  task_assigned: 'Task assigned',
  task_claimed: 'Task taken',
  task_due: 'Task due soon',
  task_overdue: 'Task overdue',
  tasks_unassigned: 'Tasks need an owner',
  task_declined: 'Task declined',
  mention: 'Mention',
  event_reminder: 'Event reminder',
  event_starting: 'Starting soon',
  event_changed: 'Event updated',
  event_postponed: 'Event postponed',
  event_cancelled: 'Event cancelled',
  join_request: 'Join request',
  removal_request: 'Removal request',
  report: 'Report',
  deletion_scheduled: 'Deletion scheduled',
};

const REPLY: Record<string, string> = { accepted: 'Yes', maybe: 'Maybe', declined: 'No', waitlisted: 'Waitlisted' };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function describeAlert(type: string, data: Record<string, unknown>): { kind: string; detail: string } {
  const kind = KIND[type] ?? type.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const title = typeof data.title === 'string' ? data.title : '';
  let detail = '';
  switch (type) {
    case 'invitation': detail = 'You are invited. Open to reply.'; break;
    case 'rsvp_received': {
      const who = typeof data.name === 'string' && data.name ? data.name : 'Someone';
      const answer = REPLY[String(data.status)] ?? '';
      const adults = Number(data.adults ?? 0);
      const kids = Number(data.kids ?? 0);
      const guests = Number(data.guests ?? 0);
      const party = adults > 0
        ? ` (${plural(adults, 'adult', 'adults')}${kids ? `, ${plural(kids, 'kid', 'kids')}` : ''})`
        : guests > 0 ? ` (+${plural(guests, 'guest', 'guests')})` : '';
      detail = `${who} replied ${answer}${party}`.trim();
      break;
    }
    case 'rsvp_reminder': detail = 'Please reply to the invitation'; break;
    case 'task_assigned': detail = title; break;
    case 'task_claimed': {
      const who = typeof data.name === 'string' && data.name ? data.name : 'Someone';
      detail = title ? `${who} took ${title}` : `${who} took a task`;
      break;
    }
    case 'task_due': detail = title ? `${title} is due soon` : 'A task is due soon'; break;
    case 'task_overdue': detail = title ? `${title} is overdue` : 'A task is overdue'; break;
    case 'tasks_unassigned': {
      const n = Number(data.count ?? 0);
      detail = n > 0 ? `${plural(n, 'task needs', 'tasks need')} a new owner` : 'Some tasks need a new owner';
      break;
    }
    case 'task_declined': detail = title ? `${title} was declined` : 'A task was declined'; break;
    case 'mention': detail = 'You were mentioned'; break;
    case 'event_reminder': detail = 'Coming up soon'; break;
    case 'event_starting': detail = 'Starts soon'; break;
    case 'event_changed': detail = 'The date or venue changed. Please check and confirm your reply.'; break;
    case 'event_postponed': detail = 'A new date will be shared'; break;
    case 'event_cancelled': detail = typeof data.message === 'string' && data.message ? data.message : 'This event was cancelled'; break;
    case 'join_request': detail = 'Someone asked to join'; break;
    case 'removal_request': detail = 'A photo removal was requested'; break;
    case 'report': detail = 'A report needs review'; break;
    case 'deletion_scheduled': detail = 'It will be removed after 30 days'; break;
  }
  return { kind, detail };
}
