/**
 * Session backed by Supabase Auth (email and password). `user` is null when signed out.
 * `ready` is false until the stored session has been read, so screens do not flash to sign-in.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session as AuthSession } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile } from './model';
import { friendlyPasswordError } from './password';

interface Session {
  user: Profile | null;
  ready: boolean;
  /** Returns an error message, or null when signed in. */
  signIn: (email: string, password: string) => Promise<string | null>;
  /**
   * Creates an account. `needsConfirmation` is true when the email must be confirmed
   * before the first sign-in.
   */
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  /** Emails a link to reset the password. Returns an error or null. It never says whether the address has an account. */
  requestPasswordReset: (email: string) => Promise<string | null>;
  /** Sets a new password for the signed-in person (also used after a reset link). Returns an error or null. */
  updatePassword: (password: string) => Promise<string | null>;
  /** Starts an email change. Supabase sends a confirmation link to the new address. Returns an error or null. */
  changeEmail: (email: string) => Promise<string | null>;
}

const SessionContext = createContext<Session | null>(null);

function toProfile(s: AuthSession): Profile {
  const meta = (s.user.user_metadata ?? {}) as { display_name?: string };
  return {
    id: s.user.id,
    displayName: meta.display_name || s.user.email || 'You',
    contact: s.user.email ?? '',
  };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(supabase === null);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAuth(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setAuth(s));
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return 'The backend is not configured. Check .env.local.';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? error.message : null;
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    if (!supabase) return { error: 'The backend is not configured. Check .env.local.', needsConfirmation: false };
    // `name` feeds the profile trigger; `display_name` is what the app reads back.
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name, display_name: name, terms_accepted_at: new Date().toISOString() } },
    });
    if (error) return { error: friendlyPasswordError(error.message), needsConfirmation: false };
    return { error: null, needsConfirmation: data.session === null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!supabase) return 'The backend is not configured. Check .env.local.';
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
    // A missing account is not reported, so the form cannot be used to find out who has one.
    if (error && !/not found|no user/i.test(error.message)) return error.message;
    return null;
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    if (!supabase) return 'The backend is not configured. Check .env.local.';
    const { error } = await supabase.auth.updateUser({ password });
    return error ? friendlyPasswordError(error.message) : null;
  }, []);

  const changeEmail = useCallback(async (email: string) => {
    if (!supabase) return 'The backend is not configured. Check .env.local.';
    const { error } = await supabase.auth.updateUser({ email });
    return error ? error.message : null;
  }, []);

  const value = useMemo<Session>(
    () => ({ user: auth ? toProfile(auth) : null, ready, signIn, signUp, signOut, requestPasswordReset, updatePassword, changeEmail }),
    [auth, ready, signIn, signUp, signOut, requestPasswordReset, updatePassword, changeEmail],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider');
  return session;
}
