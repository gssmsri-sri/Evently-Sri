import { NavLink, Outlet, useParams } from 'react-router-dom';
import { formatWhen } from '../lib/model';
import { useWorkspace } from '../lib/workspace';
import { ROUTES } from './routes';
import { NotFoundInline } from '../pages/NotFoundPage';
import { EventTypeIcon, Icon } from '../components/Icon';
import { EventMenu } from '../components/EventMenu';

/**
 * Shared frame for every screen inside one event: header, tabs, and the event menu.
 * Files and Settings are in the menu because five tabs is the limit on small screens.
 */
export function EventLayout() {
  const { id = '' } = useParams();
  const { eventById, myRole } = useWorkspace();
  const event = eventById(id);
  if (!event) return <NotFoundInline />;
  const isAdmin = myRole(id) === 'admin';

  const tabs = [
    { to: ROUTES.event(id), label: 'Overview', end: true },
    { to: ROUTES.eventPeople(id), label: 'People' },
    { to: ROUTES.eventTasks(id), label: 'Tasks' },
    { to: ROUTES.eventChat(id), label: 'Chat' },
    { to: ROUTES.eventMemories(id), label: 'Memories' },
  ];

  return (
    <div>
      <div className="event-header">
        <NavLink to={ROUTES.events} className="back" aria-label="Back to events"><Icon name="back" /></NavLink>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 className="title-with-icon" style={{ fontSize: '1.25rem' }}>
            <EventTypeIcon type={event.type} />
            <span className="title-with-icon__text">{event.title}</span>
          </h1>
          <p className="small muted">{formatWhen(event.startsAt)} · {event.venueName}</p>
        </div>
        {isAdmin && <EventMenu eventId={id} />}
      </div>

      <nav className="event-tabs" aria-label="Event">
        {tabs.map((t) => (
          <NavLink key={t.label} to={t.to} end={t.end}>{t.label}</NavLink>
        ))}
      </nav>

      <Outlet />
    </div>
  );
}
