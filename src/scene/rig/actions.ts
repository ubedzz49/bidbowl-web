import type { Vec3 } from '../field';
import { clamp, easeOut, lerp, mix, smooth, span } from '../math';
import { blend, pose, sampleKeys, type Key, type Pose } from './pose';

const TAU = Math.PI * 2;

export function idlePose(t: number, seed: number): Pose {
  const b = Math.sin(t * 1.9 + seed);
  return pose({
    hip: [0, 0.855 + b * 0.008, 0], lean: 0.05 + b * 0.012, headYaw: Math.sin(t * 0.43 + seed * 3) * 0.35,
    handL: [0.36, 0.79 + b * 0.014, 0.07], handR: [-0.36, 0.79 + b * 0.014, 0.07],
  });
}

/** Ready crouch for fielders and the keeper as the ball is bowled. */
export function readyPose(deep: number): Pose {
  return pose({
    hip: [0, 0.86 - 0.22 * deep, -0.05], lean: 0.2 + 0.35 * deep, headPitch: -0.2 * deep,
    handL: [0.17, 0.72 - 0.22 * deep, 0.38], handR: [-0.17, 0.72 - 0.22 * deep, 0.38],
    footL: [0.27, 0, 0.02], footR: [-0.27, 0, 0.02], footYawL: 0.35, footYawR: -0.35,
  });
}

/** `phase` advances by one per stride pair; `pace` 0 is a walk and 1 a sprint. */
export function runPose(phase: number, pace: number): Pose {
  const a = phase * TAU;
  const s = Math.sin(a), c = Math.cos(a);
  const stride = lerp(0.24, 0.44, pace), lift = lerp(0.08, 0.3, pace), swingY = lerp(0.05, 0.24, pace);
  return pose({
    hip: [0, 0.84 + Math.abs(c) * 0.05, 0], lean: lerp(0.08, 0.3, pace), yaw: s * 0.16 * pace,
    footL: [0.14, Math.max(0, c) * lift, s * stride], footR: [-0.14, Math.max(0, -c) * lift, -s * stride],
    footYawL: 0, footYawR: 0,
    handL: [0.32, 0.92 + Math.max(0, -s) * swingY, -s * stride * 0.75 + 0.1],
    handR: [-0.32, 0.92 + Math.max(0, s) * swingY, s * stride * 0.75 + 0.1],
  });
}

/** A batter running with the bat held low in front. */
export function batterRunPose(phase: number, reach: number): Pose {
  const r = runPose(phase, 0.85);
  const grip: Vec3 = mix([-0.16, 0.98, 0.3], [-0.12, 0.62, 0.55], reach);
  return { ...r, lean: 0.3 + reach * 0.5, hip: [r.hip[0], r.hip[1] - reach * 0.14, r.hip[2]], grip, bat: [0, -0.55 + reach * 0.2, 0.83] };
}

/** Overarm bowling. u < 0 is the gather, 0 is release, > 0 the follow through. All in seconds. */
export function bowlPose(u: number, gather: number, spin: boolean): Pose {
  const shoulderR: Vec3 = [-0.25, 1.36, 0];
  const arm = (angle: number, r = 0.6): Vec3 => [shoulderR[0] - 0.03, shoulderR[1] - Math.cos(angle) * r, shoulderR[2] - Math.sin(angle) * r];
  const before = clamp(1 + u / gather);
  if (u <= 0) {
    // Arm travels down, back and over; release happens just past the top.
    const ang = lerp(0.25, Math.PI + 0.2, smooth(before) * before);
    const jump = Math.sin(clamp(before / 0.6) * Math.PI) * (spin ? 0.04 : 0.22);
    const plant = smooth(span(before, 0.35, 0.85));
    return pose({
      hip: [0, 0.86 + jump - 0.04 * plant, 0],
      lean: lerp(-0.14, 0.12, plant), roll: Math.sin(before * Math.PI) * 0.18 + 0.12 * plant,
      yaw: lerp(0.15, -0.55, Math.sin(before * Math.PI)) - 0.1,
      handR: arm(ang),
      handL: mix(mix([0.3, 1.0, 0.25], [0.2, 2.0, 0.3], smooth(span(before, 0, 0.55))), [0.34, 0.95, 0.15], smooth(span(before, 0.65, 1))),
      footL: [0.1, jump * 0.6 + lerp(0.3, 0, plant), lerp(0.1, 0.55, plant)],
      footR: [-0.12, jump, lerp(-0.1, -0.3, plant)],
      headYaw: 0.1, headPitch: -0.05,
    });
  }
  const after = clamp(u / 0.55);
  const ang = lerp(Math.PI + 0.2, TAU - 0.35, easeOut(after));
  return pose({
    hip: [lerp(0, 0.06, after), 0.82 - Math.sin(after * Math.PI) * 0.08, lerp(0, 0.45, easeOut(after))],
    lean: lerp(0.12, 0.6, Math.sin(after * Math.PI * 0.75)), yaw: lerp(-0.1, 0.7, after), roll: lerp(0.12, 0, after),
    handR: after < 0.6 ? arm(ang) : mix(arm(ang), [0.1, 0.7, 0.5], smooth(span(after, 0.6, 1))),
    handL: [0.4, 0.9, -0.2],
    footL: [0.12, 0, lerp(0.55, 0.5, after)],
    footR: [-0.2, Math.sin(clamp(after * 1.4) * Math.PI) * 0.3, lerp(-0.3, 0.75, easeOut(after))],
    headPitch: -0.1,
  });
}

export const cheerPose = (t: number, seed: number): Pose => {
  const j = Math.abs(Math.sin(t * 6 + seed));
  return pose({
    hip: [0, 0.84 + j * 0.16, 0], lean: -0.08, headPitch: 0.3,
    handL: [0.5, 1.82 + j * 0.1, 0.05], handR: [-0.5, 1.82 + j * 0.1, 0.05],
    footL: [0.18, j * 0.14, 0], footR: [-0.18, j * 0.1, 0],
  });
};

export const appealPose = (t: number): Pose => pose({
  hip: [0, 0.72, 0], lean: -0.14, headPitch: 0.2, yaw: Math.sin(t * 14) * 0.03,
  handL: [0.55, 1.75, 0.2], handR: [-0.55, 1.75, 0.2], footL: [0.36, 0, 0.1], footR: [-0.36, 0, -0.05],
});

export const dejectedPose = (): Pose => pose({
  hip: [0, 0.84, 0], lean: 0.22, headPitch: -0.55, handL: [0.3, 0.75, 0.1], handR: [-0.3, 0.75, 0.1],
  grip: [-0.3, 0.8, 0.14], bat: [0, -0.95, 0.3],
});

export const raisedBatPose = (t: number): Pose => pose({
  lean: -0.08, headPitch: 0.25, grip: [-0.34, 1.72 + Math.sin(t * 5) * 0.05, 0.12], bat: [-0.25, 0.96, 0],
  handL: [0.4, 1.5, 0.1], footL: [0.2, 0, 0], footR: [-0.2, 0, 0],
});

/** Umpire signals, t seconds since the signal started. */
export function signalPose(kind: 'four' | 'six' | 'out', t: number): Pose {
  const rest = pose({ handL: [0.3, 0.82, 0.05], handR: [-0.3, 0.82, 0.05] });
  const k = easeOut(t / 0.22);
  if (kind === 'out') return blend(rest, pose({ handR: [-0.27, 2.05, 0.2], handL: [0.3, 0.82, 0.05], headPitch: 0.05 }), k);
  if (kind === 'six') return blend(rest, pose({ handR: [-0.34, 2.05, 0.05], handL: [0.34, 2.05, 0.05], lean: -0.05 }), k);
  const sweep = Math.sin(t * 11);
  return blend(rest, pose({ handR: [-0.2 - sweep * 0.45, 1.2, 0.45 - Math.abs(sweep) * 0.12], yaw: -sweep * 0.2 }), k);
}

export type FieldKind = 'collect' | 'dive' | 'catch' | 'highCatch' | 'stump';

/** Fielding action around the moment of arrival; u in seconds relative to the ball getting there. */
export function fieldPose(kind: FieldKind, u: number, throwIn: number | null): Pose {
  if (throwIn != null && u > throwIn - 0.22) {
    const k = span(u, throwIn - 0.22, throwIn + 0.14);
    return sampleKeys(throwKeys, k);
  }
  const ready = readyPose(0.4);
  const into = smooth(span(u, -0.28, 0));
  switch (kind) {
    case 'collect':
      return blend(ready, pose({ hip: [0, 0.5, -0.1], lean: 0.85, headPitch: -0.2, handL: [0.12, 0.12, 0.5], handR: [-0.12, 0.12, 0.5], footL: [0.22, 0, 0.3], footR: [-0.25, 0, -0.2] }), into);
    case 'dive': {
      const flat = pose({ hip: [0, 0.3, 0.1], lean: 1.45, headPitch: 0.9, handL: [0.18, 0.3, 1.25], handR: [-0.18, 0.3, 1.25], footL: [0.18, 0.12, -0.75], footR: [-0.2, 0.24, -0.72] });
      return blend(ready, flat, into);
    }
    case 'catch': {
      const take = pose({ hip: [0, 0.72, -0.05], lean: 0.3, handL: [0.09, 0.86, 0.5], handR: [-0.09, 0.86, 0.5], footL: [0.28, 0, 0.05], footR: [-0.28, 0, 0], footYawL: 0.4, footYawR: -0.4 });
      return blend(ready, take, into);
    }
    case 'highCatch': {
      const take = pose({ hip: [0, 0.83, 0], lean: -0.12, headPitch: 0.45, handL: [0.09, 1.66, 0.34], handR: [-0.09, 1.66, 0.34], footL: [0.22, 0, 0.1], footR: [-0.22, 0, -0.1] });
      const clutch = pose({ lean: 0.1, handL: [0.07, 1.15, 0.3], handR: [-0.07, 1.15, 0.3], footL: [0.22, 0, 0.1], footR: [-0.22, 0, -0.1] });
      return u < 0.12 ? blend(ready, take, into) : blend(take, clutch, smooth(span(u, 0.12, 0.45)));
    }
    case 'stump': {
      const take = pose({ hip: [0, 0.55, -0.1], lean: 0.55, handL: [0.12, 0.5, 0.45], handR: [-0.12, 0.5, 0.45], footL: [0.3, 0, 0], footR: [-0.3, 0, 0] });
      const whip = pose({ hip: [0.2, 0.55, 0.05], lean: 0.6, yaw: 0.5, handL: [0.45, 0.6, 0.55], handR: [0.25, 0.6, 0.6], footL: [0.35, 0, 0.05], footR: [-0.25, 0, 0] });
      return u < 0.1 ? blend(ready, take, into) : blend(take, whip, easeOut(span(u, 0.1, 0.28)));
    }
  }
}

const throwKeys: Key[] = [
  { t: 0, p: pose({ hip: [0, 0.6, -0.05], lean: 0.6, handL: [0.12, 0.3, 0.45], handR: [-0.12, 0.3, 0.45], footL: [0.2, 0, 0.3], footR: [-0.22, 0, -0.2] }) },
  { t: 0.45, p: pose({ yaw: -0.8, lean: -0.1, handR: [-0.45, 1.6, -0.45], handL: [0.3, 1.4, 0.5], footL: [0.2, 0, 0.45], footR: [-0.22, 0, -0.3] }) },
  { t: 0.62, p: pose({ yaw: 0.1, lean: 0.15, handR: [-0.28, 1.95, 0.25], handL: [0.35, 1.1, 0.2], footL: [0.2, 0, 0.45], footR: [-0.22, 0, -0.3] }) },
  { t: 1, p: pose({ yaw: 0.7, lean: 0.55, handR: [0.2, 0.75, 0.5], handL: [0.4, 0.95, -0.2], footL: [0.2, 0, 0.45], footR: [-0.22, 0.15, -0.1] }) },
];
