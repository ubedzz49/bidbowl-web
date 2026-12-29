import type { Vec3 } from '../field';
import { len, mix, norm, lerp, smooth, span } from '../math';

/**
 * A pose is a set of targets in the character's own space (+z is where the chest faces, +x is the
 * character's left). Limbs are solved with two-bone IK, so feet stay planted and hands stay on the bat.
 */
export interface Pose {
  hip: Vec3;
  yaw: number; // torso twist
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
  /** grip point and direction from grip to toe; only for characters holding a bat */
  grip: Vec3;
  bat: Vec3;
}

export const pose = (p: Partial<Pose> = {}): Pose => ({
  hip: [0, 0.86, 0], yaw: 0, lean: 0.04, roll: 0, headYaw: 0, headPitch: 0,
  handL: [0.36, 0.8, 0.06], handR: [-0.36, 0.8, 0.06],
  footL: [0.16, 0, 0], footR: [-0.16, 0, 0], footYawL: 0.15, footYawR: -0.15,
  grip: [0, 0.9, 0.3], bat: [0, -1, 0], ...p,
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

export function blend(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const n = (x: number, y: number) => lerp(x, y, t);
  const v = (x: Vec3, y: Vec3) => mix(x, y, t);
  return {
    hip: v(a.hip, b.hip), yaw: n(a.yaw, b.yaw), lean: n(a.lean, b.lean), roll: n(a.roll, b.roll),
    headYaw: n(a.headYaw, b.headYaw), headPitch: n(a.headPitch, b.headPitch),
    handL: v(a.handL, b.handL), handR: v(a.handR, b.handR), footL: v(a.footL, b.footL), footR: v(a.footR, b.footR),
    footYawL: n(a.footYawL, b.footYawL), footYawR: n(a.footYawR, b.footYawR),
    grip: v(a.grip, b.grip), bat: len(a.bat) && len(b.bat) ? slerp(a.bat, b.bat, t) : b.bat,
  };
}

export interface Key { t: number; p: Pose; ease?: (u: number) => number }

export function sampleKeys(keys: readonly Key[], t: number): Pose {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1]!.t) i++;
  const a = keys[i]!, b = keys[i + 1];
  if (!b) return a.p;
  return blend(a.p, b.p, (b.ease ?? smooth)(span(t, a.t, b.t)));
}
