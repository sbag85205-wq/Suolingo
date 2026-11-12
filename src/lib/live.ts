// Tiny realtime layer: one Supabase channel → "something changed" → every
// mounted useLive() hook refetches. Simple, and it also recovers after a
// phone wakes up (iOS drops sockets in the background).
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { kstToday } from './date';

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

export function notifyChange() {
  clearTimeout(timer);
  timer = setTimeout(() => listeners.forEach((l) => l()), 120);
}

export function startRealtime(): () => void {
  const channel = supabase.channel('suolingo-db');
  for (const table of ['profiles', 'goals', 'daily_messages', 'daily_checks', 'daily_notes', 'daily_fortunes', 'fortune_draws', 'routine_reactions']) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table }, notifyChange);
  }
  channel.subscribe((status) => {
    if (status === 'SUBSCRIBED') notifyChange(); // catch up after (re)connect
  });
  const onWake = () => document.visibilityState === 'visible' && notifyChange();
  document.addEventListener('visibilitychange', onWake);
  window.addEventListener('online', notifyChange);
  return () => {
    document.removeEventListener('visibilitychange', onWake);
    window.removeEventListener('online', notifyChange);
    supabase.removeChannel(channel);
  };
}

/** Runs fetcher now, whenever deps change, and on every realtime change. */
export function useLive<T>(fetcher: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;
  const seq = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const value = await fetchRef.current();
      if (mine === seq.current) { setData(value); setError(null); }
    } catch (e) {
      if (mine === seq.current) setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    reload();
    listeners.add(reload);
    return () => { listeners.delete(reload); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, reload };
}

/** Today's KST date; flips at Korean midnight even if the app stays open. */
export function useKstToday() {
  const [today, setToday] = useState(kstToday);
  useEffect(() => {
    const tick = () => setToday(kstToday());
    const id = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return today;
}
