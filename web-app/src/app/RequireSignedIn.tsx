import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '../lib/session';
import { WorkspaceProvider } from '../lib/workspace';
import { AppShellSkeleton } from './AppLayout';
import LandingPage from '../pages/landing/LandingPage';
import { ROUTES } from './routes';

/**
 * Shows the landing page at "/" to people who are not signed in, and sends them to the sign-in screen (S01) everywhere else, then back where they were.
 * Signed-in screens get the workspace loaded from the database.
 */
export function RequireSignedIn({ children }: { children: ReactNode }) {
  const { user, ready } = useSession();
  const location = useLocation();
  if (!ready) return <AppShellSkeleton />;
  // Visitors who are not signed in see the landing page at "/"; every other screen sends them to sign in.
  if (!user && location.pathname === ROUTES.home) return <LandingPage />;
  if (!user) return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  return <WorkspaceProvider>{children}</WorkspaceProvider>;
}
