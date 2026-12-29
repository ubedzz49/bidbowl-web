import type { Vec3 } from './field';
import { lerp, span } from './math';

/** One closed-form piece of ball flight: a straight line in x/z with a parabolic bump of height `arc`. */
export interface Segment {
  t0: number;
  t1: number;
  a: Vec3;
  b: Vec3;
  arc: number;
  /** ease the horizontal speed down, for a ball rolling to a stop */
  slow?: boolean;
  /** number of bounces that shrink along the piece */
  hops?: number;
}

export function sampleSegment(s: Segment, t: number): Vec3 {
  let u = span(t, s.t0, s.t1);
  if (s.slow) u = 1 - (1 - u) * (1 - u);
  let y = lerp(s.a[1], s.b[1], u) + 4 * s.arc * u * (1 - u);
  if (s.hops && s.hops > 0) y += Math.abs(Math.sin(u * Math.PI * s.hops)) * 0.35 * (1 - u);
  return [lerp(s.a[0], s.b[0], u), y, lerp(s.a[2], s.b[2], u)];
}

export function sampleBall(segs: readonly Segment[], t: number): Vec3 | null {
  const first = segs[0];
  if (!first || t < first.t0) return null;
  let cur = first;
  for (const s of segs) if (t >= s.t0) cur = s;
  return sampleSegment(cur, t);
}
