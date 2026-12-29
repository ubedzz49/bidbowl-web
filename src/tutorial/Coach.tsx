/** Lights up the real control the first time it appears. Offline the clock waits while you read. */
import { zoomOf } from '../ui/zoom';
import { useEffect, useState } from 'react';
import { usePrefs } from '../game/lib/prefs';
import type { GameSession } from '../session/types';
import { Button } from '../ui';
import { nextStep, type Step } from './steps';

const find = (target: string): HTMLElement | null => {
  const el = document.querySelector<HTMLElement>(`[data-coach="${target}"]`);
  return el && el.getClientRects().length ? el : null;
};

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function Coach({ session }: { session: GameSession }) {
  const seen = usePrefs((p) => p.coachSeen);
  const off = usePrefs((p) => p.coachOff);
  const set = usePrefs((p) => p.set);
  const [current, setCurrent] = useState<{ step: Step; box: Box } | null>(null);

  useEffect(() => {
    if (off) return setCurrent(null);
    const look = () => {
      const step = document.querySelector('[aria-modal="true"], .g-cover') ? null : nextStep(seen, (t) => !!find(t));
      if (!step) return setCurrent(null);
      const r = find(step.target)!.getBoundingClientRect();
      const k = zoomOf(document.body);
      const box = { top: r.top / k, left: r.left / k, width: r.width / k, height: r.height / k };
      setCurrent((c) => (c && c.step.id === step.id && JSON.stringify(c.box) === JSON.stringify(box) ? c : { step, box }));
    };
    look();
    const t = setInterval(look, 300);
    return () => clearInterval(t);
  }, [seen, off]);

  const id = current?.step.id;
  useEffect(() => {
    if (!id) return;
    session.pause?.();
    // using the highlighted control counts as having understood it
    const used = (e: Event) => {
      if ((e.target as Element).closest?.(`[data-coach="${current!.step.target}"]`) && current!.step.id !== 'needs' && current!.step.id !== 'lineup') {
        set({ coachSeen: [...usePrefs.getState().coachSeen, id] });
      }
    };
    window.addEventListener('click', used);
    return () => {
      window.removeEventListener('click', used);
      session.resume?.();
    };
  }, [id, session]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!current) return null;
  const { step, box } = current;
  const k = zoomOf(document.body);
  const wide = window.innerWidth / k;
  const high = window.innerHeight / k;
  const below = box.top + box.height / 2 < high / 2;
  const width = Math.min(320, wide - 24);
  const beside = box.height > high * 0.55;
  const left = beside
    ? box.left + box.width + width + 16 < wide
      ? box.left + box.width + 12
      : Math.max(12, wide - width - 12)
    : Math.max(12, Math.min(wide - width - 12, box.left + box.width / 2 - width / 2));
  const place = beside ? { top: 12 } : below ? { top: box.top + box.height + 12 } : { bottom: high - box.top + 12 };
  return (
    <div className="g-coach">
      <div className="g-coach-light" style={{ top: box.top - 6, left: box.left - 6, width: box.width + 12, height: box.height + 12 }} />
      <div className="g-coach-bubble" style={{ left, width, ...place }} role="status">
        <h3 className="bb-display">{step.title}</h3>
        <p>{step.text}</p>
        <div className="g-coach-actions">
          <Button size="sm" variant="ghost" data-testid="coach-skip" onClick={() => set({ coachOff: true })}>
            Skip tips
          </Button>
          <Button size="sm" variant="brass" data-testid="coach-ok" onClick={() => set({ coachSeen: [...seen, step.id] })}>
            Got it
          </Button>
        </div>
      </div>
    </div>
  );
}
