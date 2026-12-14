import { NavLink, Outlet, useParams } from 'react-router-dom';
import { formatWhen } from '../lib/model';
import { useWorkspace } from '../lib/workspace';
import { ROUTES } from './routes';
import { NotFoundInline } from '../pages/NotFoundPage';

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
        <NavLink to={ROUTES.events} className="back" aria-label="Back to events">←</NavLink>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 style={{ fontSize: '1.25rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            <span aria-hidden>{event.emoji} </span>
            {event.title}
          </h1>
          <p className="small muted">{formatWhen(event.startsAt)} · {event.venueName}</p>
        </div>
        {isAdmin && (
          <details style={{ position: 'relative' }}>
            <summary className="back" aria-label="Event menu" style={{ listStyle: 'none', cursor: 'pointer' }}>⋮</summary>
            <div className="card" style={{ position: 'absolute', right: 0, top: '3rem', display: 'grid', gap: '0.25rem', minWidth: '10rem', padding: '0.5rem', zIndex: 10 }}>
              <NavLink to={ROUTES.eventFiles(id)}>📁 Files</NavLink>
              <NavLink to={ROUTES.eventSettings(id)}>⚙️ Settings</NavLink>
              <NavLink to={ROUTES.eventWrapUp(id)}>✅ Event Summary</NavLink>
            </div>
          </details>
        )}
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
