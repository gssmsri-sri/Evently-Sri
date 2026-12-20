import { Link } from 'react-router-dom';
import { ROUTES } from '../app/routes';
import { useSession } from '../lib/session';
import { useWorkspace } from '../lib/workspace';

/**
 * Tells a member who cannot take part yet what to do. Shown on Chat, Memories, Files, Tasks and Event day.
 * `what` finishes the sentence "Reply Yes or Maybe to …", for example "chat with the group".
 * Renders nothing when the person can already take part.
 */
export function ReplyPrompt({ eventId, what }: { eventId: string; what: string }) {
  const { user } = useSession();
  const { eventById, canContribute } = useWorkspace();
  const event = eventById(eventId);
  if (!event || canContribute(eventId)) return null;

  const mine = event.members.find((m) => m.userId === user?.id);
  let text: string;
  let action = true;
  if (event.status === 'cancelled' || event.status === 'archived') {
    text = `This event is ${event.status}, so you can no longer ${what}.`;
    action = false;
  } else if (mine?.rsvp === 'declined') {
    text = `You replied No to this invitation. To ${what}, change your reply to Yes or Maybe.`;
  } else {
    text = `You have not replied to this invitation yet. Reply Yes or Maybe to ${what}.`;
  }

  return (
    <div className="card stack" role="status" style={{ background: 'var(--soft)', boxShadow: 'none' }}>
      <p>{text}</p>
      {action && (
        <Link className="btn btn-primary" style={{ justifySelf: 'start' }} to={ROUTES.event(eventId)}>
          Reply on the Overview page
        </Link>
      )}
    </div>
  );
}
