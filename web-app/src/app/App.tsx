import { Route, Routes } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { EventLayout } from './EventLayout';
import { RequireSignedIn } from './RequireSignedIn';

// Public screens
import LoginPage from '../pages/auth/LoginPage';
import SignupPage from '../pages/auth/SignupPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import ResetPasswordPage from '../pages/auth/ResetPasswordPage';
import PrivacyPage from '../pages/auth/PrivacyPage';
import TermsPage from '../pages/auth/TermsPage';
import { SiteFooter } from '../components/SiteFooter';
import InvitationPage from '../pages/invite/InvitationPage';

// Signed-in screens outside an event
import HomePage from '../pages/home/HomePage';
import AlertsPage from '../pages/home/AlertsPage';
import ProfilePage from '../pages/home/ProfilePage';
import EventsPage from '../pages/events/EventsPage';
import CreateEventPage from '../pages/events/CreateEventPage';
import EventDayPage from '../pages/events/EventDayPage';

// Screens inside one event
import OverviewPage from '../pages/event/OverviewPage';
import InvitePage from '../pages/event/InvitePage';
import PeoplePage from '../pages/event/PeoplePage';
import TasksPage from '../pages/event/TasksPage';
import TaskDetailPage from '../pages/event/TaskDetailPage';
import ChatPage from '../pages/event/ChatPage';
import MemoriesPage from '../pages/event/MemoriesPage';
import FilesPage from '../pages/event/FilesPage';
import SettingsPage from '../pages/event/SettingsPage';
import WrapUpPage from '../pages/event/WrapUpPage';

import NotFoundPage from '../pages/NotFoundPage';

export function App() {
  return (
    <div className="site-root">
    <Routes>
      {/* Public: no sign-in needed */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/i/:token" element={<InvitationPage />} />

      {/* Signed in */}
      <Route element={<RequireSignedIn><AppLayout /></RequireSignedIn>}>
        <Route index element={<HomePage />} />
        <Route path="notifications" element={<AlertsPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="events/new" element={<CreateEventPage />} />

        <Route path="events/:id" element={<EventLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="invite" element={<InvitePage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="tasks/:taskId" element={<TaskDetailPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="memories" element={<MemoriesPage />} />
          <Route path="files" element={<FilesPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="complete" element={<WrapUpPage />} />
          <Route path="live" element={<EventDayPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    <SiteFooter />
    </div>
  );
}
