import type { Vec3 } from '../field';
import { clamp, len, mix, norm, lerp, smooth, span } from '../math';

/**
 * A pose is a set of targets in the character's own space (+z is where the chest faces, +x is the
 * character's left). Limbs are solved with two-bone IK, so feet stay planted and hands stay on the bat.
 */
export interface Pose {
  hip: Vec3;
  yaw: number; // torso twist
  /** extra turn of the hips against the chest */
  twist: number;
  lean: number; // forward
  roll: number;
  headYaw: number;
  headPitch: number;
  handL: Vec3;
  handR: Vec3;
  footL: Vec3;
  footR: Vec3;
  footYawL: number;
  footYawR: number;
  /** above 0 the heel is up and the ball of the foot stays put, below 0 the toes are up */
  footPitchL: number;
  footPitchR: number;
  /** 0 keeps the elbows behind and close to the ribs, 1 lets them stick out */
  flare: number;
  /** 1 takes the left hand off the bat, which then follows `handL` */
  free: number;
  /** grip point and direction from grip to toe; only for characters holding a bat */
  grip: Vec3;
  bat: Vec3;
}

export const pose = (p: Partial<Pose> = {}): Pose => ({
  hip: [0, 0.86, 0], yaw: 0, twist: 0, lean: 0.04, roll: 0, headYaw: 0, headPitch: 0,
  handL: [0.27, 0.79, 0.07], handR: [-0.27, 0.79, 0.07],
  footL: [0.14, 0, 0], footR: [-0.14, 0, 0], footYawL: 0.2, footYawR: -0.2, footPitchL: 0, footPitchR: 0,
  flare: 0.35, free: 0, grip: [0, 0.9, 0.3], bat: [0, -1, 0], ...p,
});

/** Spherical interpolation so a swinging bat keeps its length through large arcs. */
export function slerp(a: Vec3, b: Vec3, t: number): Vec3 {
  const na = norm(a), nb = norm(b);
  const dot = Math.min(1, Math.max(-1, na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2]));
  const th = Math.acos(dot);
  if (th < 1e-3 || Math.PI - th < 1e-3) return norm(mix(na, nb, t));
  const s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return [na[0] * wa + nb[0] * wb, na[1] * wa + nb[1] * wb, na[2] * wa + nb[2] * wb];
}

export const SCALARS = ['yaw', 'twist', 'lean', 'roll', 'headYaw', 'headPitch', 'footYawL', 'footYawR', 'footPitchL', 'footPitchR', 'flare', 'free'] as const;
export const VECTORS = ['hip', 'handL', 'handR', 'footL', 'footR', 'grip', 'bat'] as const;

export function blend(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out = { ...a };
  for (const k of SCALARS) out[k] = lerp(a[k], b[k], t);
  for (const k of VECTORS) out[k] = mix(a[k], b[k], t);
  out.bat = len(a.bat) && len(b.bat) ? slerp(a.bat, b.bat, t) : b.bat;
  return out;
}

export interface Key { t: number; p: Pose }

/** Slope at the middle of three points that never makes the curve overshoot any of them. */
function slope(t0: number, a: number, t1: number, b: number, t2: number, c: number): number {
  const h0 = t1 - t0, h1 = t2 - t1;
  if (h0 <= 0 || h1 <= 0) return 0;
  const d0 = (b - a) / h0, d1 = (c - b) / h1;
  if (d0 * d1 <= 0) return 0;
  const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
  return (w0 + w1) / (w0 / d0 + w1 / d1);
}

/** Plays through the keys without stopping at them: every joint keeps its speed from one key into the next. */
export function sampleKeys(keys: readonly Key[], t: number): Pose {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1]!.t) i++;
  const a = keys[i]!, b = keys[i + 1];
  if (!b) return a.p;
  const u = span(t, a.t, b.t), h = b.t - a.t;
  if (u <= 0) return a.p;
  const z = keys[i - 1], c = keys[i + 2];
  const u2 = u * u, u3 = u2 * u;
  const h1 = 3 * u2 - 2 * u3, h0 = 1 - h1, m0 = (u3 - 2 * u2 + u) * h, m1 = (u3 - u2) * h;
  const curve = (get: (p: Pose) => number) => {
    const pa = get(a.p), pb = get(b.p);
    const sa = z ? slope(z.t, get(z.p), a.t, pa, b.t, pb) : 0, sb = c ? slope(a.t, pa, b.t, pb, c.t, get(c.p)) : 0;
    return h0 * pa + h1 * pb + m0 * sa + m1 * sb;
  };
  const out = { ...a.p };
  for (const k of SCALARS) out[k] = curve((p) => p[k]);
  for (const k of VECTORS) out[k] = [curve((p) => p[k][0]), curve((p) => p[k][1]), curve((p) => p[k][2])];
  out.bat = norm(out.bat);
  return out;
}

/** One foot on the ground: where, from when until when. */
export interface Plant { x: number; z: number; t0: number; t1: number }

/** A foot walking through its plants: still while planted, rolling over the toes and swinging through between them. */
export function footfall(plants: readonly Plant[], t: number, lift = 0.16): { x: number; y: number; z: number; pitch: number } {
  let i = 0;
  while (i < plants.length - 1 && t >= plants[i + 1]!.t0) i++;
  const a = plants[i]!, b = plants[i + 1];
  if (t <= a.t1 || !b) {
    const heel = b ? smooth(span(t, a.t1 - 0.12, a.t1)) * 0.8 : 0;
    const toe = i > 0 ? 1 - smooth(span(t, a.t0, a.t0 + 0.07)) : 0;
    return { x: a.x, y: 0, z: a.z, pitch: heel - toe * 0.28 };
  }
  const u = span(t, a.t1, b.t0), e = smooth(u) * 0.7 + u * 0.3;
  return { x: lerp(a.x, b.x, e), y: Math.sin(Math.PI * u ** 0.8) * lift * clamp(Math.abs(b.z - a.z) * 1.6 + 0.25), z: lerp(a.z, b.z, e), pitch: lerp(0.8, -0.28, smooth(u)) };
}
