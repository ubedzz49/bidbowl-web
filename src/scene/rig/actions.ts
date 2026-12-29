import { CHAR_SCALE, type Vec3 } from '../field';
import { lerp, mix, smooth, span } from '../math';
import { blend, footfall, pose, sampleKeys, type Key, type Plant, type Pose } from './pose';

const TAU = Math.PI * 2;
const frac = (v: number) => v - Math.floor(v);

/** Waiting about. Everyone does it a little differently, and nobody stands like a post. */
export function idlePose(t: number, seed: number): Pose {
  const breath = Math.sin(t * 1.8 + seed), sway = Math.sin(t * 0.37 + seed * 2.1), k = smooth(sway * 1.6 + 0.5) * 2 - 1;
  const base = pose({
    hip: [k * 0.045, 0.845 + breath * 0.005, 0], roll: -k * 0.05, lean: 0.05 + breath * 0.012, yaw: k * 0.05,
    headYaw: Math.sin(t * 0.43 + seed * 3) * 0.35,
    footL: [0.15, 0, 0.03], footR: [-0.15, 0, -0.02], footYawL: 0.3, footYawR: -0.25,
    footPitchR: Math.max(0, k) * 0.35, footPitchL: Math.max(0, -k) * 0.35,
    handL: [0.27 + k * 0.03, 0.8 + breath * 0.008, 0.08], handR: [-0.27 + k * 0.03, 0.8 + breath * 0.008, 0.08],
  });
  switch (Math.floor(Math.abs(seed) * 1.7) % 4) {
    case 1: // hands on hips
      return { ...base, flare: 1, handL: [0.17 + k * 0.045, 0.97, 0.05], handR: [-0.17 + k * 0.045, 0.97, 0.05] };
    case 2: // arms folded
      return { ...base, flare: 0.8, lean: 0.0, handL: [-0.12, 1.17 + breath * 0.006, 0.2], handR: [0.13, 1.11 + breath * 0.006, 0.23] };
    case 3: { // shaking the arms loose now and then
      const w = Math.max(0, Math.sin(t * 0.6 + seed)) ** 6 * 0.05;
      return { ...base, handL: [0.29, 0.82 + Math.sin(t * 17) * w, 0.1], handR: [-0.29, 0.82 - Math.sin(t * 17) * w, 0.1] };
    }
    default: return base;
  }
}

/** Ready crouch for fielders and the keeper as the ball is bowled. */
export function readyPose(deep: number): Pose {
  return pose({
    hip: [0, 0.84 - 0.27 * deep, -0.05 - 0.1 * deep], lean: 0.22 + 0.5 * deep, headPitch: 0.1 * deep,
    handL: [0.15, 0.78 - 0.34 * deep, 0.34 + 0.06 * deep], handR: [-0.15, 0.78 - 0.34 * deep, 0.34 + 0.06 * deep],
    footL: [0.27, 0, 0.03], footR: [-0.27, 0, 0], footYawL: 0.45, footYawR: -0.45, footPitchL: 0.18 * deep, footPitchR: 0.18 * deep, flare: 0.6,
  });
}

/** Keeper squatting on the haunches with the gloves together near the ground. */
export const squatPose = (t: number): Pose => pose({
  hip: [0, 0.42 + Math.sin(t * 1.7) * 0.004, -0.14], lean: 0.62, headPitch: 0.2,
  handL: [0.09, 0.3, 0.42], handR: [-0.09, 0.3, 0.42], footL: [0.22, 0, 0.04], footR: [-0.22, 0, 0.02],
  footYawL: 0.6, footYawR: -0.6, footPitchL: 0.42, footPitchR: 0.42, flare: 0.8,
});

/**
 * Running, driven by distance: `phase` goes up by one for every `stride` metres covered (two steps),
 * and a foot on the ground travels back exactly as fast as the body moves on, so it never slides.
 * `pace` 0 is a walk and 1 a sprint.
 */
export function runPose(phase: number, pace: number, stride = 2.6): Pose {
  const L = stride / CHAR_SCALE;
  const duty = Math.min(lerp(0.6, 0.32, pace), 0.6 / L), half = (L * duty) / 2;
  const leg = (c: number): { p: Vec3; pitch: number } => {
    if (c < duty) {
      const k = c / duty;
      const heel = -lerp(0.32, 0.06, pace) * (1 - smooth(k / 0.22)), toe = smooth((k - 0.5) / 0.5) * lerp(0.7, 0.95, pace);
      return { p: [0, 0, half * (1 - 2 * k)], pitch: heel + toe };
    }
    const k = (c - duty) / (1 - duty), m = -L * (1 - duty) * 0.5;
    const k2 = k * k, k3 = k2 * k;
    const z = -half * (1 - 3 * k2 + 2 * k3) + half * (3 * k2 - 2 * k3) + m * (k3 - 2 * k2 + k) + m * (k3 - k2);
    // the heel folds up behind, then the knee drives through
    const y = Math.sin(Math.PI * k ** 0.72) * lerp(0.07, 0.4, pace);
    const pitch = lerp(lerp(0.7, 0.95, pace) + Math.sin(Math.PI * Math.min(1, k * 1.5)) * pace * 0.7, -lerp(0.32, 0.06, pace), smooth(k * 1.15));
    return { p: [0, y, z], pitch };
  };
  const l = leg(frac(phase)), r = leg(frac(phase + 0.5));
  const mid = (frac(phase) - duty / 2) * TAU; // 0 when the left leg carries the weight
  const swing = Math.cos(mid + Math.PI * duty); // left foot forward is 1
  const lean = lerp(0.05, 0.24, pace);
  const hip: Vec3 = [Math.cos(mid) * lerp(0.025, 0.012, pace), lerp(0.845, 0.82, pace) - Math.cos(2 * mid) * lerp(0.012, 0.035, pace), 0];
  const yaw = swing * lerp(0.1, 0.24, pace);
  const sy = hip[1] + Math.cos(lean) * 0.515, sz = Math.sin(lean) * 0.515;
  const arm = (side: number, s: number): Vec3 => {
    const a = s * lerp(0.32, 0.85, pace) - 0.12 * pace, bend = lerp(0.28, 1.55, pace) + Math.max(0, s) * 0.3;
    return [side * lerp(0.25, 0.2 - Math.max(0, s) * 0.09, pace), sy - Math.cos(a) * 0.31 - Math.cos(a + bend) * 0.28, sz - side * Math.sin(yaw) * 0.2 + Math.sin(a) * 0.31 + Math.sin(a + bend) * 0.28];
  };
  const w = lerp(0.1, 0.075, pace);
  return pose({
    hip, lean, yaw, twist: -yaw * 1.1, roll: Math.cos(mid) * -0.03,
    footL: [w, l.p[1], l.p[2]], footR: [-w, r.p[1], r.p[2]], footPitchL: l.pitch, footPitchR: r.pitch, footYawL: 0.08, footYawR: -0.08,
    handL: arm(1, -swing), handR: arm(-1, swing), flare: 0.12, headPitch: lean * 0.3,
  });
}

/** A batter running: bat in the right hand, slid along the ground at the crease. */
export function batterRunPose(phase: number, reach: number, stride = 2.6): Pose {
  const r = runPose(phase, 0.85, stride);
  const bat: Vec3 = mix([0.12, -0.28, 0.95], [0.02, -0.5, 0.86], reach);
  const hand = mix(r.handR, [-0.2, 0.62, 0.62], reach);
  const l = Math.hypot(...bat);
  return {
    ...r, lean: r.lean + reach * 0.55, hip: [r.hip[0], r.hip[1] - reach * 0.17, r.hip[2]], free: 1, bat,
    grip: [hand[0] - (bat[0] / l) * 0.11, hand[1] - (bat[1] / l) * 0.11, hand[2] - (bat[2] / l) * 0.11],
  };
}

/** Standing with the bat as a walking stick. */
export const restingBat = (p: Pose): Pose => ({ ...p, free: 1, flare: 0.35, handL: [0.27, 0.82, 0.08], grip: [-0.3, 0.88, 0.1], bat: [-0.06, -0.97, 0.22] });

const arms = (t: number, p: Partial<Pose>): Key => ({ t, p: pose({ flare: 0.5, ...p }) });

/**
 * Overarm bowling, right arm. u is seconds from release: the bound, back foot, front foot, release at 0
 * and the run on. `travel(u)` is how far the body has gone since release, so that planted feet stay planted.
 */
export function bowlPose(u: number, gather: number, spin: boolean, travel: (u: number) => number, runOn: number): Pose {
  const g = gather, jump = spin ? 0.02 : 0.1, s = runOn / 1.3;
  const body: Key[] = [
    arms(-g, { hip: [0, 0.83, 0], lean: 0.12, yaw: 0, handL: [0.16, 1.2, 0.3], handR: [-0.14, 1.12, 0.3] }),
    arms(-0.76 * g, { hip: [0, 0.88 + jump, 0], lean: 0, yaw: -0.5, twist: 0.1, handL: [0.12, 1.5, 0.34], handR: [-0.05, 1.3, 0.32], flare: 0.8 }),
    arms(-0.5 * g, { hip: [0, 0.85, -0.02], lean: -0.17, yaw: -1.05, twist: 0.2, roll: 0.08, handL: [0.18, 1.94, 0.36], handR: [-0.1, 1.02, 0.1] }),
    arms(-0.3 * g, { hip: [0, 0.82, 0], lean: -0.16, yaw: -1.0, twist: 0.35, roll: 0.05, handL: [0.24, 1.78, 0.52], handR: [-0.2, 0.86, -0.42] }),
    arms(-0.14 * g, { hip: [0, 0.79, 0.03], lean: -0.05, yaw: -0.6, twist: 0.4, roll: -0.08, handL: [0.32, 1.32, 0.5], handR: [-0.32, 1.4, -0.6] }),
    arms(0, { hip: [0.02, 0.85, 0.05], lean: 0.14, yaw: 0.08, twist: 0.1, roll: -0.2, handL: [0.27, 1.0, 0.16], handR: [-0.26, 1.97, 0.1] }),
    arms(0.07, { hip: [0.03, 0.85, 0.08], lean: 0.42, yaw: 0.45, roll: -0.16, handL: [0.34, 0.98, -0.08], handR: [-0.13, 1.5, 0.66], headPitch: 0.15 }),
    arms(0.17, { hip: [0.03, 0.81, 0.08], lean: 0.72, yaw: 0.85, roll: -0.06, handL: [0.42, 1.14, -0.3], handR: [0.2, 0.74, 0.56], headPitch: 0.35 }),
    arms(0.3, { hip: [0, 0.8, 0.05], lean: 0.66, yaw: 0.8, handL: [0.4, 1.12, -0.28], handR: [0.28, 0.72, 0.28], headPitch: 0.35 }),
    arms(0.52, { hip: [0, 0.82, 0.02], lean: 0.32, yaw: 0.2, handL: [0.28, 0.95, 0.2], handR: [-0.12, 0.9, 0.28], headPitch: 0.1 }),
    arms(0.85, { hip: [0, 0.845, 0], lean: 0.1, yaw: 0 }),
  ];
  const p = { ...sampleKeys(body, u) };
  const back = spin ? -0.36 : -0.56, front = spin ? 0.32 : 0.38;
  const R: Plant[] = [{ x: -0.1, z: travel(-g) - 0.35, t0: -9, t1: -g * 1.02 }, { x: -0.1, z: back, t0: -0.52 * g, t1: 0.05 }, { x: -0.1, z: 1.0 * s, t0: 0.38, t1: 0.66 }, { x: -0.15, z: 1.28 * s, t0: 0.95, t1: 99 }];
  const L: Plant[] = [{ x: 0.08, z: travel(-g) + 0.22, t0: -9, t1: -0.82 * g }, { x: 0.06, z: front, t0: -0.14 * g, t1: 0.3 }, { x: 0.15, z: 1.33 * s, t0: 0.72, t1: 99 }];
  const now = travel(u), l = footfall(L, u, 0.2), r = footfall(R, u, 0.24);
  p.footL = [l.x, l.y, l.z - now]; p.footR = [r.x, r.y, r.z - now];
  p.footPitchL = l.pitch; p.footPitchR = r.pitch;
  // the back foot lands side-on, the front foot points at the batter
  p.footYawR = -1.2 * smooth(span(u, -0.7 * g, -0.5 * g)) * (1 - smooth(span(u, 0, 0.2))) - 0.15;
  p.footYawL = 0.1;
  return p;
}

/** Four ways of being happy. */
export const cheerPose = (t: number, seed: number): Pose => {
  const kind = Math.floor(Math.abs(seed) * 1.3) % 4, x = frac(t * 1.55 + seed * 0.37);
  // crouch, spring, hang, land
  const air = x < 0.3 || x > 0.8 ? 0 : Math.sin(((x - 0.3) / 0.5) * Math.PI), dip = x < 0.3 ? Math.sin((x / 0.3) * Math.PI) : x > 0.8 ? Math.sin(((x - 0.8) / 0.2) * Math.PI) * 0.7 : 0;
  const wave = Math.sin(t * 9 + seed);
  if (kind === 1) { // fists pumping, leaning back
    const pump = Math.max(0, Math.sin(t * 8 + seed));
    return pose({ hip: [0, 0.79 - pump * 0.05, 0], lean: -0.12 + pump * 0.14, headPitch: 0.22, footL: [0.25, 0, 0.1], footR: [-0.25, 0, -0.08], handL: [0.3, 1.2 + pump * 0.22, 0.32], handR: [-0.3, 1.2 + pump * 0.22, 0.32], flare: 0.7 });
  }
  if (kind === 2) { // clapping above the head
    const c = 0.06 + Math.abs(wave) * 0.14;
    return pose({ hip: [0, 0.84 + Math.abs(wave) * 0.012, 0], lean: -0.03, headPitch: 0.12, handL: [c, 1.72, 0.3], handR: [-c, 1.72, 0.3], flare: 1 });
  }
  const one = kind === 3;
  return pose({
    hip: [0, 0.84 + air * 0.24 - dip * 0.13, 0], lean: 0.04 + dip * 0.2 - air * 0.14, headPitch: 0.25, yaw: one ? air * 0.4 : 0,
    handL: one ? [0.36, 1.15, 0.2] : [0.38 + air * 0.06, 1.5 + air * 0.52 - dip * 0.2, 0.12], handR: [-0.32, 1.52 + air * 0.54 - dip * 0.25, 0.14],
    footL: [0.17, air * 0.24, -air * 0.1], footR: [-0.17, air * 0.21, -air * (one ? 0.26 : 0.06)], footPitchL: air * 0.8, footPitchR: air * 0.9, flare: 0.8,
  });
};

/** Both arms up, knees bent, shouting at the umpire. */
export const appealPose = (t: number): Pose => pose({
  hip: [0, 0.7 + Math.sin(t * 9) * 0.012, -0.05], lean: -0.1, headPitch: 0.2, yaw: Math.sin(t * 7) * 0.05,
  handL: [0.42, 1.78 + Math.sin(t * 9) * 0.03, 0.3], handR: [-0.42, 1.78 + Math.sin(t * 9) * 0.03, 0.3], footL: [0.3, 0, 0.16], footR: [-0.3, 0, -0.1], footPitchR: 0.35, flare: 0.8,
});

export const dejectedPose = (): Pose => pose({
  hip: [0.03, 0.835, 0], lean: 0.24, headPitch: -0.5, free: 1, handL: [0.26, 0.76, 0.14], handR: [-0.26, 0.76, 0.14],
  grip: [-0.3, 0.8, 0.16], bat: [-0.1, -0.95, 0.3],
});

export const raisedBatPose = (t: number): Pose => pose({
  lean: -0.05, headPitch: 0.18, yaw: 0.12, free: 1, grip: [-0.3, 1.72 + Math.sin(t * 4) * 0.03, 0.16], bat: [-0.2, 0.96, 0.1],
  handL: [0.32, 1.2, 0.3], footL: [0.17, 0, 0.06], footR: [-0.17, 0, -0.05], footPitchR: 0.2, flare: 0.6,
});

/** Umpire signals, t seconds since the signal started. */
export function signalPose(kind: 'four' | 'six' | 'out', t: number): Pose {
  const rest = pose({ handL: [0.1, 0.92, -0.16], handR: [-0.1, 0.92, -0.16], flare: 0.7 });
  const k = smooth(t / 0.38);
  if (kind === 'out') return blend(rest, pose({ handR: [-0.24, 1.95, 0.24], handL: [0.12, 0.92, -0.14], headPitch: 0.03, flare: 0.5 }), k);
  if (kind === 'six') return blend(rest, pose({ handR: [-0.27, 1.95, 0.08], handL: [0.27, 1.95, 0.08], lean: -0.04, headPitch: 0.06, flare: 0.6 }), k);
  const sweep = Math.sin(t * 8.5);
  return blend(rest, pose({ handR: [-0.2 - sweep * 0.42, 1.2 + Math.cos(t * 17) * 0.02, 0.45 - Math.abs(sweep) * 0.12], handL: [0.26, 0.8, 0.06], yaw: -sweep * 0.16, flare: 0.8 }), k);
}

export type FieldKind = 'collect' | 'dive' | 'catch' | 'highCatch' | 'stump' | 'watch';

const collectKeys: Key[] = [
  { t: -0.34, p: readyPose(0.4) },
  { t: -0.1, p: pose({ hip: [0, 0.56, -0.08], lean: 0.85, headPitch: 0.1, handL: [0.14, 0.32, 0.4], handR: [-0.14, 0.32, 0.4], footL: [0.2, 0, 0.3], footR: [-0.22, 0, -0.28], footPitchR: 0.6 }) },
  { t: 0, p: pose({ hip: [0, 0.46, -0.06], lean: 1.0, headPitch: -0.05, handL: [0.08, 0.1, 0.46], handR: [-0.08, 0.1, 0.46], footL: [0.2, 0, 0.3], footR: [-0.22, 0, -0.3], footPitchR: 0.8 }) },
  { t: 0.12, p: pose({ hip: [0, 0.52, -0.06], lean: 0.85, handL: [0.06, 0.26, 0.4], handR: [-0.06, 0.26, 0.4], footL: [0.2, 0, 0.3], footR: [-0.22, 0, -0.3], footPitchR: 0.7 }) },
  { t: 0.5, p: pose({ hip: [0, 0.83, 0], lean: 0.12, handL: [0.07, 1.08, 0.3], handR: [-0.07, 1.08, 0.3], footL: [0.18, 0, 0.2], footR: [-0.18, 0, -0.12] }) },
];
const diveKeys: Key[] = [
  { t: -0.4, p: readyPose(0.4) },
  { t: -0.2, p: pose({ hip: [0, 0.6, 0.1], lean: 0.9, headPitch: 0.5, handL: [0.16, 0.6, 0.7], handR: [-0.16, 0.6, 0.7], footL: [0.12, 0, -0.1], footR: [-0.14, 0.05, -0.55], footPitchL: 0.8, footPitchR: 1.2 }) },
  { t: 0, p: pose({ hip: [0, 0.27, 0.15], lean: 1.42, headPitch: 0.8, handL: [0.12, 0.16, 1.24], handR: [-0.12, 0.16, 1.24], footL: [0.14, 0.12, -0.68], footR: [-0.16, 0.3, -0.62], footPitchL: 1.4, footPitchR: 1.5 }) },
  { t: 0.3, p: pose({ hip: [0, 0.17, 0.25], lean: 1.48, headPitch: 0.7, handL: [0.2, 0.1, 1.3], handR: [-0.16, 0.1, 1.32], footL: [0.16, 0.03, -0.58], footR: [-0.18, 0.06, -0.56], footPitchL: 1.5, footPitchR: 1.5 }) },
  { t: 0.75, p: pose({ hip: [0, 0.18, 0.25], lean: 1.35, headPitch: 0.8, handL: [0.24, 0.08, 1.1], handR: [-0.22, 0.08, 1.1], footL: [0.16, 0.02, -0.56], footR: [-0.18, 0.02, -0.56], footPitchL: 1.5, footPitchR: 1.5 }) },
  { t: 1.25, p: pose({ hip: [0, 0.46, 0.1], lean: 0.7, headPitch: 0.3, handL: [0.24, 0.42, 0.55], handR: [-0.24, 0.42, 0.55], footL: [0.17, 0, 0.4], footR: [-0.17, 0, -0.3], footPitchR: 1.1 }) },
  { t: 1.7, p: pose({ lean: 0.12 }) },
];
const catchKeys: Key[] = [
  { t: -0.3, p: readyPose(0.4) },
  { t: 0, p: pose({ hip: [0, 0.72, -0.05], lean: 0.3, handL: [0.07, 0.9, 0.48], handR: [-0.07, 0.9, 0.48], footL: [0.27, 0, 0.05], footR: [-0.27, 0, 0], footYawL: 0.4, footYawR: -0.4 }) },
  { t: 0.14, p: pose({ hip: [0, 0.68, -0.1], lean: 0.28, handL: [0.07, 0.9, 0.26], handR: [-0.07, 0.9, 0.26], footL: [0.27, 0, 0.05], footR: [-0.27, 0, 0], footYawL: 0.4, footYawR: -0.4 }) },
  { t: 0.6, p: pose({ lean: 0.08, handL: [0.09, 1.08, 0.28], handR: [-0.09, 1.08, 0.28], footL: [0.22, 0, 0.05], footR: [-0.22, 0, 0] }) },
];
const highCatchKeys: Key[] = [
  { t: -0.35, p: readyPose(0.15) },
  { t: -0.02, p: pose({ hip: [0, 0.84, 0], lean: -0.1, headPitch: 0.5, handL: [0.07, 1.68, 0.32], handR: [-0.07, 1.68, 0.32], footL: [0.2, 0, 0.12], footR: [-0.2, 0, -0.12], flare: 0.8 }) },
  { t: 0.14, p: pose({ hip: [0, 0.76, -0.04], lean: 0.04, headPitch: 0.1, handL: [0.07, 1.34, 0.26], handR: [-0.07, 1.34, 0.26], footL: [0.2, 0, 0.12], footR: [-0.2, 0, -0.12], flare: 0.8 }) },
  { t: 0.45, p: pose({ hip: [0, 0.78, 0], lean: 0.12, handL: [0.07, 1.12, 0.24], handR: [-0.07, 1.12, 0.24], footL: [0.2, 0, 0.12], footR: [-0.2, 0, -0.12] }) },
];
const stumpKeys: Key[] = [
  { t: -0.35, p: squatPose(0) },
  { t: 0, p: pose({ hip: [0, 0.6, -0.1], lean: 0.5, handL: [0.09, 0.52, 0.45], handR: [-0.09, 0.52, 0.45], footL: [0.27, 0, 0], footR: [-0.27, 0, 0] }) },
  { t: 0.1, p: pose({ hip: [0.02, 0.6, -0.08], lean: 0.5, handL: [0.12, 0.54, 0.34], handR: [-0.06, 0.54, 0.34], footL: [0.27, 0, 0], footR: [-0.27, 0, 0] }) },
  { t: 0.27, p: pose({ hip: [0.18, 0.58, 0.05], lean: 0.6, yaw: 0.5, handL: [0.45, 0.62, 0.55], handR: [0.27, 0.62, 0.6], footL: [0.34, 0, 0.05], footR: [-0.25, 0, 0], footPitchR: 0.6 }) },
  { t: 0.6, p: pose({ hip: [0.08, 0.76, 0], lean: 0.2, handL: [0.4, 1.4, 0.3], handR: [-0.2, 1.4, 0.3], footL: [0.3, 0, 0.05], footR: [-0.24, 0, 0] }) },
];
/** Beaten: pulls up out of the run and stands with hands on hips. */
const watchKeys: Key[] = [
  { t: -0.3, p: readyPose(0.1) },
  { t: 0.1, p: pose({ hip: [0, 0.8, -0.04], lean: 0.02, handL: [0.34, 0.98, 0.16], handR: [-0.34, 0.98, 0.16], footL: [0.15, 0, 0.18], footR: [-0.15, 0, -0.12] }) },
  { t: 0.7, p: pose({ hip: [0.02, 0.85, 0], handL: [0.235, 0.93, 0.05], handR: [-0.235, 0.93, 0.05], flare: 0.95, footL: [0.15, 0, 0.06], footR: [-0.15, 0, -0.02] }) },
];

const FIELD_KEYS: Record<FieldKind, Key[]> = { collect: collectKeys, dive: diveKeys, catch: catchKeys, highCatch: highCatchKeys, stump: stumpKeys, watch: watchKeys };

/** Fielding action around the moment of arrival; u in seconds relative to the ball getting there. */
export function fieldPose(kind: FieldKind, u: number, throwIn: number | null): Pose {
  const own = sampleKeys(FIELD_KEYS[kind], u);
  if (throwIn == null || u <= throwIn - 0.3) return own;
  return blend(own, sampleKeys(throwKeys, u - throwIn), smooth(span(u, throwIn - 0.3, throwIn - 0.16)));
}

/** Overarm throw, let go at 0: crow hop, arm cocked, hips before shoulders, arm across. */
const throwKeys: Key[] = [
  { t: -0.3, p: pose({ hip: [0, 0.68, -0.05], lean: 0.5, yaw: -0.2, handL: [0.1, 0.7, 0.4], handR: [-0.1, 0.7, 0.4], footL: [0.17, 0, 0.12], footR: [-0.2, 0, -0.12] }) },
  { t: -0.17, p: pose({ hip: [0, 0.82, -0.08], yaw: -0.95, lean: -0.1, handR: [-0.35, 1.25, -0.42], handL: [0.22, 1.42, 0.5], footL: [0.14, 0.1, 0.3], footR: [-0.18, 0, -0.22], footYawR: -0.9 }) },
  { t: -0.07, p: pose({ hip: [0, 0.8, 0.02], yaw: -0.7, twist: 0.5, lean: -0.05, handR: [-0.42, 1.62, -0.28], handL: [0.3, 1.25, 0.42], footL: [0.14, 0, 0.42], footR: [-0.18, 0, -0.24], footYawR: -0.8, footPitchR: 0.4, flare: 0.9 }) },
  { t: 0, p: pose({ hip: [0, 0.82, 0.1], yaw: 0.2, lean: 0.2, roll: -0.12, handR: [-0.24, 1.86, 0.3], handL: [0.32, 1.02, 0.1], footL: [0.14, 0, 0.42], footR: [-0.18, 0, -0.24], footPitchR: 0.8 }) },
  { t: 0.12, p: pose({ hip: [0, 0.8, 0.16], yaw: 0.8, lean: 0.6, handR: [0.18, 0.85, 0.6], handL: [0.4, 1.0, -0.2], footL: [0.14, 0, 0.42], footR: [-0.17, 0.12, -0.05], footPitchR: 1.1 }) },
  { t: 0.32, p: pose({ hip: [0, 0.8, 0.18], yaw: 0.6, lean: 0.45, handR: [0.16, 0.76, 0.4], handL: [0.36, 0.95, -0.1], footL: [0.14, 0, 0.42], footR: [-0.17, 0, 0.45] }) },
  { t: 0.75, p: pose({ hip: [0, 0.845, 0.3], lean: 0.1, footL: [0.15, 0, 0.36], footR: [-0.15, 0, 0.34] }) },
];
