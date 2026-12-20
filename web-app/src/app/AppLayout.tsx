import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session';
import { initials } from '../lib/model';
import { Icon, type IconName } from '../components/Icon';
import { PageSkeleton, Sk } from '../components/Skeleton';
import { ROUTES } from './routes';

const NAV: { to: string; label: string; icon: IconName; end?: boolean; create?: boolean }[] = [
  { to: ROUTES.home, label: 'Home', icon: 'home', end: true },
  { to: ROUTES.events, label: 'Events', icon: 'calendar', end: true },
  { to: ROUTES.createEvent, label: 'Create', icon: 'plus', create: true },
  { to: ROUTES.alerts, label: 'Alerts', icon: 'bell' },
  { to: ROUTES.profile, label: 'Profile', icon: 'user' },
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
              <Icon name={item.icon} /> {item.label}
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
            <Icon name={item.icon} className={item.create ? undefined : 'nav-icon'} />
            {!item.create && item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/**
 * The same frame as AppLayout (brand, nav, header), shown while the workspace loads,
 * with shimmering placeholders where the content will be.
 */
export function AppShellSkeleton() {
  return (
    <div className="app-shell">
      <aside className="sidebar" aria-hidden="true">
        <span className="brand-mark">
          <img src="/logo.svg" alt="" className="brand-logo" />
          Event Workspace
        </span>
        <nav style={{ display: 'grid', gap: '0.25rem', marginTop: '1rem' }}>
          {NAV.map((item) => (
            <a key={item.label}><Icon name={item.icon} /> {item.label}</a>
          ))}
        </nav>
      </aside>

      <div style={{ flex: 1, minWidth: 0 }}>
        <header
          className="app-main"
          style={{ paddingBottom: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}
        >
          <span className="brand-mark mobile-brand">
            <img src="/logo.svg" alt="" className="brand-logo" />
            Event Workspace
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Sk w="2rem" h="2rem" round /><Sk w="3.5rem" h="0.875rem" pill />
          </span>
        </header>
        <main className="app-main"><PageSkeleton /></main>
      </div>

      <nav className="bottom-nav" aria-hidden="true">
        {NAV.map((item) => (
          <a key={item.label} className={item.create ? 'nav-create' : undefined}>
            <Icon name={item.icon} className={item.create ? undefined : 'nav-icon'} />
            {!item.create && item.label}
          </a>
        ))}
      </nav>
    </div>
  );
}
