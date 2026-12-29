import type { Vec3 } from '../field';
import { add, mix, mul, norm, sub } from '../math';
import type { ShotStyle } from '../timeline';
import { pose, slerp, type Key, type Pose } from './pose';

/** Distance from the top hand to the middle of the blade. */
export const SWEET = 0.62;

// Right-hander: +x is towards the bowler, +z is towards the ball's line.
const stanceBase: Partial<Pose> = {
  hip: [0, 0.8, -0.02], lean: 0.34, headYaw: 1.25, headPitch: -0.22,
  footL: [0.24, 0, 0.02], footR: [-0.24, 0, 0], footYawL: 0.35, footYawR: 0, flare: 1,
};
export const stance = () => pose({ ...stanceBase, grip: [-0.02, 0.9, 0.36], bat: norm([-0.33, -0.94, -0.03]) });
export const backlift = () => pose({ ...stanceBase, hip: [-0.05, 0.81, -0.02], yaw: -0.25, grip: [-0.3, 1.13, 0.24], bat: norm([-0.72, 0.68, -0.12]) });
const bigBacklift = () => pose({ ...stanceBase, hip: [-0.08, 0.82, -0.02], yaw: -0.45, grip: [-0.34, 1.34, 0.14], bat: norm([-0.6, 0.78, -0.2]) });

interface Swing { top: Pose; hit: Pose; through: Pose; finish: Pose }

function hitPose(c: Vec3, dir: Vec3, rest: Partial<Pose>): Pose {
  const d = norm(dir);
  return pose({ ...stanceBase, ...rest, grip: sub(c, mul(d, SWEET)), bat: d });
}

/** `c` is the contact point in batter space. */
export function swing(style: ShotStyle, c: Vec3): Swing {
  const stride: Partial<Pose> = { hip: [0.2, 0.76, 0.03], footL: [0.6, 0, 0.14], footR: [-0.25, 0, 0], footYawL: 0.6, lean: 0.4, headYaw: 1.0, headPitch: -0.45 };
  const low = Math.max(0, 0.7 - c[1]);
  switch (style) {
    case 'defend': {
      const high = c[1] > 0.95;
      const hit = high
        ? hitPose(c, [0.25, 0.95, 0.05], { hip: [-0.05, 0.86, -0.04], lean: 0.12, headYaw: 1.25 })
        : hitPose(c, [0.16, -0.98, 0.04], { ...stride, hip: [0.2, 0.76 - low * 0.25, 0.03], lean: 0.42 + low * 0.3 });
      return { top: backlift(), hit, through: { ...hit, grip: add(hit.grip, [0.06, 0.01, 0]) }, finish: hit };
    }
    case 'push': {
      const hit = hitPose(c, [0.22, -0.97, 0.05], { ...stride, hip: [0.2, 0.77 - low * 0.2, 0.03] });
      const through = pose({ ...stanceBase, ...stride, grip: [0.42, 1.02 - low * 0.3, 0.38], bat: norm([0.75, -0.65, 0.05]) });
      return { top: backlift(), hit, through, finish: through };
    }
    case 'drive': {
      const hit = hitPose(c, [0.18, -0.98, 0.06], { ...stride, hip: [0.22, 0.75 - low * 0.2, 0.03], yaw: 0.1 });
      const through = pose({ ...stanceBase, ...stride, footPitchR: 0.5, footYawR: 0.3, yaw: 0.45, grip: [0.46, 1.14, 0.38], bat: norm([0.97, 0.15, 0.2]) });
      const finish = pose({ ...stanceBase, ...stride, footPitchR: 0.8, footYawR: 0.6, hip: [0.28, 0.82, 0.02], yaw: 0.9, lean: 0.14, headYaw: 0.6, headPitch: 0, grip: [0.3, 1.56, 0.26], bat: norm([-0.45, 0.75, -0.48]) });
      return { top: bigBacklift(), hit, through, finish };
    }
    case 'loft': {
      const hit = hitPose(c, [0.42, -0.9, 0.08], { ...stride, hip: [0.18, 0.74, 0.03], yaw: 0.2, lean: 0.3 });
      const through = pose({ ...stanceBase, ...stride, footPitchR: 0.55, footYawR: 0.4, yaw: 0.65, lean: 0.12, grip: [0.45, 1.34, 0.34], bat: norm([0.85, 0.5, 0.12]) });
      const finish = pose({ ...stanceBase, ...stride, footPitchR: 0.95, footYawR: 0.9, hip: [0.22, 0.84, 0.0], yaw: 1.15, lean: -0.08, headYaw: 0.4, headPitch: 0.3, grip: [0.14, 1.66, 0.22], bat: norm([-0.65, 0.5, -0.55]) });
      return { top: bigBacklift(), hit, through, finish };
    }
    case 'pull': {
      const back: Partial<Pose> = { hip: [-0.08, 0.82, -0.08], footL: [0.3, 0, -0.22], footR: [-0.3, 0, 0.02], footYawL: 1.0, footYawR: 0.5, headYaw: 0.5, headPitch: -0.05, lean: 0.1 };
      const hit = hitPose(c, [0.3, 0.04, 0.95], { ...back, yaw: 0.85 });
      const through = pose({ ...stanceBase, ...back, footPitchR: 0.4, yaw: 1.3, grip: [0.34, 1.28, 0.08], bat: norm([0.96, 0.12, -0.25]) });
      const finish = pose({ ...stanceBase, ...back, footPitchR: 0.7, footYawR: 0.9, yaw: 1.55, headYaw: -0.1, grip: [0.02, 1.4, -0.26], bat: norm([-0.45, 0.45, -0.77]) });
      return { top: bigBacklift(), hit, through, finish };
    }
    case 'leave': {
      const hit = pose({ ...stanceBase, hip: [-0.06, 0.68, -0.14], lean: 0.05, roll: 0.1, headYaw: 1.2, headPitch: 0.2, grip: [-0.12, 0.92, 0.22], bat: norm([-0.35, 0.93, 0]) });
      return { top: backlift(), hit, through: hit, finish: stance() };
    }
    case 'stumped': {
      // Down the track and nowhere near it.
      const charge: Partial<Pose> = { hip: [0.82, 0.74, 0.04], footL: [1.22, 0, 0.14], footR: [0.5, 0, 0.02], lean: 0.55, headYaw: 0.9, headPitch: -0.3 };
      const hit = hitPose(add(c, [0.82, 0.05, 0.02]), [0.5, -0.86, 0], charge);
      const through = pose({ ...stanceBase, ...charge, yaw: 0.7, grip: [1.15, 1.0, 0.3], bat: norm([0.9, 0.25, 0]) });
      const finish = pose({ ...stanceBase, ...charge, yaw: -0.5, headYaw: -1.4, headPitch: -0.2, grip: [0.56, 0.9, 0.3], bat: norm([-0.8, -0.55, 0]) });
      return { top: bigBacklift(), hit, through, finish };
    }
  }
}

/** Full batting action on the timeline's clock. */
export function battingKeys(style: ShotStyle, c: Vec3, tRelease: number, tContact: number, end: number): Key[] {
  const s = swing(style, c);
  const flight = tContact - tRelease, after = end - tContact;
  const down = Math.min(0.2, flight * 0.36);
  const through = Math.min(0.11, after * 0.08);
  const still = stance(), up = s.top;
  // weight goes back as the bat goes up, then the front foot strides while the hands stay high
  const press: Pose = { ...still, hip: [-0.05, 0.79, -0.03], grip: mix(still.grip, up.grip, 0.35), bat: slerp(still.bat, up.bat, 0.35), footL: [0.24, 0, 0.02], footPitchL: 0.3 };
  const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, 0.09, (a[2] + b[2]) / 2];
  const strides = s.hit.footL[0] - still.footL[0] > 0.1 || style === 'pull';
  const lifted: Pose = { ...up, footL: strides ? mid(still.footL, s.hit.footL) : up.footL, footPitchL: strides ? -0.1 : 0, hip: mix(up.hip, s.hit.hip, 0.3) };
  // foot down and hips through before the hands come: that is where the power is
  const planted: Pose = { ...up, footL: s.hit.footL, footR: s.hit.footR, footYawL: s.hit.footYawL, footYawR: s.hit.footYawR, hip: mix(up.hip, s.hit.hip, 0.75), lean: up.lean + (s.hit.lean - up.lean) * 0.6, twist: 0.25 };
  const lag: Pose = { ...planted, hip: mix(up.hip, s.hit.hip, 0.95), yaw: (up.yaw + s.hit.yaw) / 2, lean: s.hit.lean, headYaw: s.hit.headYaw, headPitch: s.hit.headPitch, grip: add(mix(up.grip, s.hit.grip, 0.62), [-0.03, 0.02, 0.02]), bat: slerp(up.bat, s.hit.bat, 0.42), twist: 0.2 };
  const t1 = tContact + through, t2 = t1 + Math.min(0.26, after * 0.2), big = s.finish !== s.through && s.finish !== s.hit;
  const keys: Key[] = [
    { t: 0, p: still },
    { t: tRelease * 0.72, p: still },
    { t: tRelease + flight * 0.08, p: press },
    { t: tContact - down * 1.9, p: lifted },
    { t: tContact - down, p: planted },
    { t: tContact - down * 0.42, p: lag },
    { t: tContact, p: s.hit },
    { t: tContact + through * 0.45, p: { ...s.through, yaw: (s.hit.yaw + s.through.yaw) / 2, hip: mix(s.hit.hip, s.through.hip, 0.5), grip: mix(s.hit.grip, s.through.grip, 0.55), bat: slerp(s.hit.bat, s.through.bat, 0.5), footPitchR: s.through.footPitchR * 0.5 } },
    { t: t1, p: s.through },
    { t: t2, p: s.finish },
  ];
  if (big) keys.push({ t: t2 + 0.35, p: { ...s.finish, hip: add(s.finish.hip, [0.02, 0.01, 0]) } });
  if (after > 1) keys.push({ t: t2 + (big ? 0.85 : 0.7), p: relaxed(s.hit) });
  return keys;
}

/** Upright again, bat hanging in the right hand, watching where it went. */
const relaxed = (from: Pose): Pose => pose({
  hip: [(from.footL[0] + from.footR[0]) / 2, 0.83, 0.02], lean: 0.1, yaw: 0.35, headYaw: 0.9, footL: from.footL, footR: [from.footR[0] + 0.12, 0, from.footR[2]], footYawL: 0.5, footYawR: 0.2, footPitchR: 0.25,
  free: 1, flare: 0.4, handL: [(from.footL[0] + from.footR[0]) / 2 + 0.24, 0.86, 0.12], grip: [(from.footL[0] + from.footR[0]) / 2 - 0.27, 0.86, 0.16], bat: norm([0.05, -0.93, 0.34]),
});
