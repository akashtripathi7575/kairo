import { useEffect, useRef, useState } from 'react';
import { todayISO } from '@shared/dates';

/** Current time, re-rendered on each second (or minute) boundary. */
export function useNow(granularity: 'second' | 'minute' = 'second'): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t: number;
    const schedule = () => {
      const d = new Date();
      const ms =
        granularity === 'second' ? 1000 - d.getMilliseconds() : 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds());
      t = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, ms + 8);
    };
    schedule();
    const onVisible = () => setNow(new Date());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [granularity]);
  return now;
}

/** Today's local date; updates at midnight. */
export function useToday(): string {
  const now = useNow('minute');
  return todayISO(now);
}

/** Remaining ms for a running timer, ticking smoothly. */
export function useRemaining(status: string, endsAt: number | null, remainingMs: number): number {
  const [, force] = useState(0);
  useEffect(() => {
    if (status !== 'running' || !endsAt) return;
    const id = window.setInterval(() => force((n) => n + 1), 200);
    return () => window.clearInterval(id);
  }, [status, endsAt]);
  if (status === 'running' && endsAt) return Math.max(0, endsAt - Date.now());
  return remainingMs;
}

/** Debounced callback that can be flushed (e.g. before switching documents). */
export function useDebouncedSaver<T>(save: (value: T) => void, delay = 450) {
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<{ value: T } | null>(null);
  const saveRef = useRef(save);
  saveRef.current = save;

  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current) {
      const { value } = pending.current;
      pending.current = null;
      saveRef.current(value);
    }
  };
  const queue = (value: T) => {
    pending.current = { value };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, delay);
  };
  useEffect(() => {
    window.addEventListener('blur', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('blur', flush);
      window.removeEventListener('beforeunload', flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { queue, flush, isPending: () => pending.current !== null };
}
