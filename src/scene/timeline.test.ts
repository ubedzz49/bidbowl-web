import { describe, expect, it } from 'vitest';
import type { BallResult, BatIntent, Delivery, WicketKind } from '@bidbowl/engine';
import { buildTimeline, chooseShot, type Timeline } from './timeline';
import { sampleBall } from './paths';
import { BOUNDARY } from './field';

const base: BallResult = {
  n: 1, over: 0, ballInOver: 1, strikerId: 1, nonStrikerId: 2, bowlerId: 3, intent: 'attack', delivery: 'good',
  runs: 0, wicket: null, angle: 45, power: 0.7, edge: 'even', total: 0, wickets: 0,
};
const intents: BatIntent[] = ['defend', 'rotate', 'attack', 'slog'];
const deliveries: Delivery[] = ['good', 'yorker', 'bouncer', 'slower'];
const wickets: (WicketKind | null)[] = [null, 'bowled', 'caught', 'lbw', 'stumped', 'runout'];
const durations = [900, 1500, 2500, 4000];

function check(tl: Timeline, seconds: number, wicket: WicketKind | null): string | null {
  const times = [tl.tRelease, tl.tBounce, tl.tContact, tl.tOutcome, tl.stumps?.t, tl.umpire?.t, tl.appeal, tl.celebrate,
    tl.cheer?.t, tl.held?.t, tl.run?.t0, tl.run?.t1, ...tl.camera.map((c) => c.t),
    ...tl.ball.flatMap((s) => [s.t0, s.t1]), ...tl.moves.flatMap((m) => [m.t0, m.t1, m.throwAt])];
  if (times.some((t) => t != null && !(t >= 0 && t <= seconds + 1e-9))) return 'time out of range';
  if (!(tl.tRelease < tl.tBounce && tl.tBounce <= tl.tContact && tl.tOutcome >= tl.tContact)) return 'out of order';
  if (tl.ball.some((s) => s.t1 < s.t0) || tl.moves.some((m) => m.t1 < m.t0)) return 'negative span';
  for (let i = 0; i <= 10; i++) {
    const p = sampleBall(tl.ball, (tl.duration * i) / 10);
    if (p && !p.every(Number.isFinite)) return 'ball position not finite';
  }
  if ((wicket === 'bowled' || wicket === 'stumped' || wicket === 'runout') && !tl.stumps) return 'stumps intact';
  if (wicket && tl.umpire?.signal !== 'out') return 'umpire did not give it';
  return null;
}

describe('buildTimeline', () => {
  it('is valid for every combination', () => {
    let count = 0;
    const bad: string[] = [];
    for (const intent of intents) for (const delivery of deliveries) for (const wicket of wickets)
      for (let runs = 0; runs <= 6; runs++) for (const durationMs of durations)
        for (const bowlStyle of ['pace', 'spin'] as const) for (const angle of [0, 100, 180, 275]) {
          count++;
          const tl = buildTimeline({ ...base, intent, delivery, wicket, runs, angle, power: angle / 360 }, durationMs, { bowlStyle });
          const problems = check(tl, durationMs / 1000, wicket);
          if (problems) bad.push(`${intent} ${delivery} ${wicket} ${runs} ${durationMs} ${bowlStyle} ${angle}: ${problems}`);
        }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(count).toBe(4 * 4 * 6 * 7 * 4 * 2 * 4);
  }, 30_000);

  it('puts the ball on the bat at contact', () => {
    const tl = buildTimeline({ ...base, runs: 4 }, 3000, { bowlStyle: 'pace' });
    const p = sampleBall(tl.ball.slice(0, 2), tl.tContact)!;
    p.forEach((v, i) => expect(v).toBeCloseTo(tl.contact[i]!, 6));
  });

  it('shows the delivery in the bounce point and height', () => {
    const at = (delivery: Delivery) => buildTimeline({ ...base, delivery }, 3000, { bowlStyle: 'pace' });
    expect(at('bouncer').ball[0]!.b[2]).toBeGreaterThan(at('good').ball[0]!.b[2]);
    expect(at('good').ball[0]!.b[2]).toBeGreaterThan(at('yorker').ball[0]!.b[2]);
    expect(at('bouncer').contact[1]).toBeGreaterThan(at('yorker').contact[1]);
    const flight = (d: Delivery) => at(d).tContact - at(d).tRelease;
    expect(flight('slower')).toBeGreaterThan(flight('good'));
  });

  it('sends a six beyond the rope and a four to it', () => {
    for (const [runs, min] of [[6, BOUNDARY + 1], [4, BOUNDARY - 0.5]] as const) {
      const tl = buildTimeline({ ...base, runs, angle: 210 }, 3000, { bowlStyle: 'spin' });
      expect(Math.hypot(tl.impact![0], tl.impact![2])).toBeGreaterThan(min);
    }
  });

  it('never hits the ball when bowled, lbw or stumped', () => {
    for (const wicket of ['bowled', 'lbw', 'stumped'] as const) expect(chooseShot({ ...base, wicket }).hit).toBe(false);
  });
});
