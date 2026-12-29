import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GameSession, SessionSnapshot } from '../session/types';
import { useSettings } from '../store/settings';

export function useSession(session: GameSession): SessionSnapshot {
  return useSyncExternalStore(
    (cb) => session.subscribe(cb),
    () => session.getSnapshot(),
  );
}

/** Re-renders at `fps` with the value of `fn()` (e.g. session.now). */
export function useNow(fn: () => number = Date.now, fps = 10): number {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const [now, setNow] = useState(() => fn());
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const gap = 1000 / fps;
    const tick = (t: number) => {
      if (t - last >= gap - 1) {
        last = t;
        setNow(fnRef.current());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fps]);
  return now;
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia?.(query);
      m?.addEventListener('change', cb);
      return () => m?.removeEventListener('change', cb);
    },
    () => window.matchMedia?.(query).matches ?? false,
    () => false,
  );
}

export function useOrientation(): 'portrait' | 'landscape' {
  return useMedia('(orientation: portrait)') ? 'portrait' : 'landscape';
}

export function useReducedMotion(): boolean {
  const system = useMedia('(prefers-reduced-motion: reduce)');
  const chosen = useSettings((s) => s.reducedMotion);
  return system || chosen;
}
