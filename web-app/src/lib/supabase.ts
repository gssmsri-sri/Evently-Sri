import { createClient } from '@supabase/supabase-js';

/**
 * One Supabase client for the app. Set the values in .env.local (see .env.example).
 * The publishable (anon) key is safe in the browser; row-level security protects the data.
 */
const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = url && key ? createClient(url, key) : null;

export const backendReady = supabase !== null;
