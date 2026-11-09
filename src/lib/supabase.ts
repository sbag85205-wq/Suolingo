import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isConfigured = Boolean(url && key);

// The session (refresh token) is kept by supabase-js in localStorage and
// refreshed automatically — the server re-checks it on every request, so we
// never trust a stored user id on its own.
export const supabase = createClient(url || 'http://localhost', key || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'suolingo-auth' },
});
