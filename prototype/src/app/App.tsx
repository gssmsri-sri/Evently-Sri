import { useEffect } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../store/store';
import { demoDates } from '../data/seed';
import { compareByName } from '../store/rules';
import { fmtDate } from '../components/util';
import { Blocked } from '../components/ui';
import { Alerts, Events, Home, Profile } from '../features/home';
import { CreateEvent } from '../features/create';
import { Invite, InvitationPage, People } from '../features/people';
import { EventLayout, Overview } from '../features/event';
import { TaskDetail, Tasks } from '../features/tasks';
import { Chat } from '../features/chat';
import { Memories } from '../features/memories';
import { Settings, WrapUp } from '../features/lifecycle';
import { Files } from '../features/files';
import { Login, Privacy } from '../features/login';

function DemoBar() {
  const { state, update, reset } = useStore();
  const navigate = useNavigate();
  const people = state.users
    .filter((u) => ['u0', 'u1', 'u2', 'u4', 'u31'].includes(u.id) || u.id === state.currentUserId)
    .sort((a, b) => compareByName(a.name, b.name));
  const sampleStart = state.events.find((e) => e.id === 'ev1')?.functions[0].startsAt;
  const dates = sampleStart ? demoDates(sampleStart) : [];
  const custom = !!state.demoDate && !dates.some((d) => d.value === state.demoDate);
  return (
    <details className="border-b border-amber-200 bg-amber-50 px-4 text-sm text-amber-950">
      <summary className="flex min-h-11 cursor-pointer items-center">
        Demo controls · viewing as {state.users.find((u) => u.id === state.currentUserId)?.name}
        {state.demoDate && ` · pretending it is ${fmtDate(state.demoDate)}`}
      </summary>
      <div className="grid gap-2 pb-3 [&_select]:bg-white [&_select]:text-black">
        <label>
          View as
          <select
            value={state.currentUserId}
            onChange={(e) => {
              update((d) => void Object.assign(d, { currentUserId: e.target.value, signedOut: false }));
              // The screen may belong to the previous person, so start again from Home.
              navigate('/');
            }}
          >
            {people.map((u) => {
              const role = state.events[0]?.members.find((m) => m.userId === u.id);
              const note = role ? (role.rsvp === 'pending' ? 'pending guest' : role.role) : 'not invited';
              return <option key={u.id} value={u.id}>{u.name} ({note})</option>;
            })}
          </select>
        </label>
        <label>
          Event date control
          <select value={state.demoDate ?? ''} onChange={(e) => update((d) => void (d.demoDate = e.target.value || undefined))}>
            <option value="">Today (real date)</option>
            {dates.map((d) => <option key={d.value} value={d.value}>{d.label} · {fmtDate(d.value)}</option>)}
            {custom && <option value={state.demoDate}>{fmtDate(state.demoDate!)}</option>}
          </select>
        </label>
        <button type="button" className="min-h-11 rounded-xl border border-amber-700 font-medium" onClick={reset}>
          Reset demo data
        </button>
      </div>
    </details>
  );
}

function BottomNav() {
  const { state } = useStore();
  const unread = state.notifications.filter((n) => n.userId === state.currentUserId && !n.read).length;
  const items = [
    ['/', '🏠', 'Home'],
    ['/events', '📅', 'Events'],
    ['/events/new', '➕', 'Create'],
    ['/notifications', '🔔', unread ? `Alerts (${unread})` : 'Alerts'],
    ['/profile', '👤', 'Profile'],
  ];
  return (
    <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-10 mx-auto flex max-w-lg gap-1 rounded-full bg-accent p-1.5 shadow-lg shadow-pink-300/60">
      {items.map(([to, icon, label]) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `flex min-h-13 flex-1 flex-col items-center justify-center rounded-full text-xs text-white focus-visible:outline-white ${isActive ? 'bg-black/25 font-bold' : ''}`
          }
        >
          <span aria-hidden className="text-lg leading-6">{icon}</span>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function App() {
  const { state, toastMessage, dismissToast } = useStore();
  const { pathname } = useLocation();
  // Invitation, sign-in and privacy pages are open to people who are not signed in.
  const openPage = pathname.startsWith('/i/') || pathname === '/login' || pathname === '/privacy';
  const mustSignIn = !!state.signedOut && !openPage;
  const guestPage = openPage || !!state.signedOut;
  const inChat = pathname.endsWith('/chat');

  useEffect(() => {
    // Braces matter: scrollTo can return a promise, which React would treat as a clean-up function.
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={`mx-auto min-h-screen max-w-xl ${guestPage ? 'pb-6' : 'pb-24'}`}>
      <DemoBar />
      <main className={inChat ? '' : 'pb-4'}>
        {mustSignIn ? (
          <Navigate to="/login" replace state={{ from: pathname }} />
        ) : (
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/" element={<Home />} />
          <Route path="/events" element={<Events />} />
          <Route path="/events/new" element={<CreateEvent />} />
          <Route path="/notifications" element={<Alerts />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/i/:token" element={<InvitationPage />} />
          <Route path="/events/:id" element={<EventLayout />}>
            <Route index element={<Overview />} />
            <Route path="invite" element={<Invite />} />
            <Route path="people" element={<People />} />
            <Route path="tasks" element={<Tasks />} />
            <Route path="tasks/:taskId" element={<TaskDetail />} />
            <Route path="chat" element={<Chat />} />
            <Route path="memories" element={<Memories />} />
            <Route path="settings" element={<Settings />} />
            <Route path="complete" element={<WrapUp />} />
            <Route path="files" element={<Files />} />
          </Route>
          <Route path="*" element={<Blocked text="This page does not exist." />} />
        </Routes>
        )}
      </main>
      {toastMessage && (
        <div role="status" className="fixed inset-x-4 bottom-24 z-20 mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-ink px-5 py-2 text-white shadow-lg">
          <span className="flex-1 py-2">{toastMessage.text}</span>
          {toastMessage.undo && (
            <button type="button" className="min-h-11 font-bold underline" onClick={() => { toastMessage.undo!(); dismissToast(); }}>
              Undo
            </button>
          )}
        </div>
      )}
      {!guestPage && <BottomNav />}
    </div>
  );
}
