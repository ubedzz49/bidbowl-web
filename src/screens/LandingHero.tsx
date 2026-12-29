import { useEffect, useRef } from 'react';
import type { BallResult } from '@bidbowl/engine';
import { useSettings } from '../store/settings';
import { useReducedMotion } from '../ui';

const demo = (n: number, patch: Partial<BallResult>): BallResult => ({
  n,
  over: 0,
  ballInOver: n,
  strikerId: 1,
  nonStrikerId: 2,
  bowlerId: 3,
  intent: 'attack',
  delivery: 'good',
  runs: 4,
  wicket: null,
  angle: 130,
  power: 0.8,
  edge: 'bat',
  total: 0,
  wickets: 0,
  ...patch,
});

const REEL = [
  demo(1, { runs: 4, angle: 120 }),
  demo(2, { runs: 6, intent: 'slog', angle: 330, power: 1 }),
  demo(3, { runs: 0, wicket: 'bowled', delivery: 'yorker', edge: 'bowl', power: 0.2 }),
  demo(4, { runs: 1, intent: 'rotate', angle: 240, power: 0.4, edge: 'even' }),
];

/** A short highlights reel behind the landing title. The CSS stadium shows if 3D cannot. */
export default function LandingHero() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();
  const quality = useSettings((s) => s.quality);

  useEffect(() => {
    let alive = true;
    let cleanup = () => {};
    const el = canvas.current;
    if (!el) return;
    void import('../scene')
      .then(({ createMatchScene }) => {
        if (!alive) return;
        const scene = createMatchScene(el, { quality: quality === 'high' ? 'medium' : quality });
        const ro = new ResizeObserver(() => scene.resize());
        ro.observe(el);
        cleanup = () => {
          ro.disconnect();
          scene.dispose();
        };
        scene.setTeams({ color: '#E5402A', accent: '#FBF1DC' }, { color: '#2F7DE1', accent: '#F4C20D' });
        scene.setPlayers({ striker: 'Kohly', nonStriker: 'Sharmaa', bowler: 'Bumraah', bowlStyle: 'pace' });
        scene.idle();
        el.dataset.ready = 'true';
        if (reduced) return;
        const run = async (i: number) => {
          await new Promise((r) => setTimeout(r, 1400));
          if (!alive) return;
          await scene.playBall(REEL[i % REEL.length]!, 3200);
          if (alive) void run(i + 1);
        };
        void run(0).catch(() => {});
      })
      .catch(() => {});
    return () => {
      alive = false;
      cleanup();
    };
  }, [quality, reduced]);

  return <canvas ref={canvas} className="hero-canvas" aria-hidden />;
}
