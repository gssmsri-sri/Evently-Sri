import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session';
import { initials } from '../lib/model';
import { ROUTES } from './routes';

const NAV = [
  { to: ROUTES.home, label: 'Home', icon: '🏠', end: true },
  { to: ROUTES.events, label: 'Events', icon: '🎉', end: true },
  { to: ROUTES.createEvent, label: 'Create', icon: '+', create: true },
  { to: ROUTES.alerts, label: 'Alerts', icon: '🔔' },
  { to: ROUTES.profile, label: 'Profile', icon: '👤' },
];

/**
 * Phone: bottom bar. Tablet and desktop (900px and up): left sidebar.
 * The same links are used at every size.
 */
export function AppLayout() {
  const { user, signOut } = useSession();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Sidebar">
        <NavLink to={ROUTES.home} end className="brand-mark">
          <img src="/logo.svg" alt="" className="brand-logo" />
          Event Workspace
        </NavLink>
        <nav aria-label="Main" style={{ display: 'grid', gap: '0.25rem', marginTop: '1rem' }}>
          {NAV.map((item) => (
            <NavLink key={item.label} to={item.to} end={item.end}>
              <span aria-hidden>{item.icon}</span> {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div style={{ flex: 1, minWidth: 0 }}>
        <header
          className="app-main"
          style={{ paddingBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}
        >
          {/* Phone and small tablet: the brand sits at the top, because the sidebar is hidden there. */}
          <NavLink to={ROUTES.home} end className="brand-mark mobile-brand" aria-label="Event Workspace home">
            <img src="/logo.svg" alt="" className="brand-logo" />
            Event Workspace
          </NavLink>
          <span className="small muted" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {user && (
              <span className="avatar" style={{ background: 'var(--peach)', margin: 0 }} aria-hidden>
                {initials(user.displayName)}
              </span>
            )}
            {user ? `Hi, ${user.displayName.split(' ')[0]}` : ''}
          </span>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: '2.25rem', padding: '0.25rem 0.875rem' }}
            onClick={() => {
              signOut();
              navigate(ROUTES.login);
            }}
          >
            Sign out
          </button>
        </header>

        <main className="app-main">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Main">
        {NAV.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            end={item.end}
            className={item.create ? 'nav-create' : undefined}
            aria-label={item.create ? 'Create event' : undefined}
          >
            <span className={item.create ? undefined : 'nav-icon'} aria-hidden>{item.icon}</span>
            {!item.create && item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
