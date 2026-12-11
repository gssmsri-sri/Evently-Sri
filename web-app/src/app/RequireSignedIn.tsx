import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session';
import { WorkspaceProvider } from '../lib/workspace';
import { ROUTES } from './routes';

/**
 * Sends people who are not signed in to the sign-in screen (S01), then back where they were.
 * Signed-in screens get the workspace loaded from the database.
 */
export function RequireSignedIn({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!ready) return <p className="muted center-page">Loading…</p>;
  if (!user) return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  return <WorkspaceProvider>{children}</WorkspaceProvider>;
}
