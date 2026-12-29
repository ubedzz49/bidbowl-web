import type { Vec3 } from '../field';
import { add, mul, norm, sub } from '../math';
import type { ShotStyle } from '../timeline';
import { pose, type Key, type Pose } from './pose';

/** Distance from the top hand to the middle of the blade. */
export const SWEET = 0.62;

// Right-hander: +x is towards the bowler, +z is towards the ball's line.
const stanceBase: Partial<Pose> = {
  hip: [0, 0.8, -0.02], lean: 0.34, headYaw: 1.25, headPitch: -0.22,
  footL: [0.27, 0, 0.02], footR: [-0.27, 0, 0], footYawL: 0.35, footYawR: 0,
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
      const through = pose({ ...stanceBase, ...stride, yaw: 0.45, grip: [0.46, 1.14, 0.38], bat: norm([0.97, 0.15, 0.2]) });
      const finish = pose({ ...stanceBase, ...stride, hip: [0.28, 0.82, 0.02], yaw: 0.9, lean: 0.14, headYaw: 0.6, headPitch: 0, grip: [0.3, 1.56, 0.26], bat: norm([-0.45, 0.75, -0.48]) });
      return { top: bigBacklift(), hit, through, finish };
    }
    case 'loft': {
      const hit = hitPose(c, [0.42, -0.9, 0.08], { ...stride, hip: [0.18, 0.74, 0.03], yaw: 0.2, lean: 0.3 });
      const through = pose({ ...stanceBase, ...stride, yaw: 0.65, lean: 0.12, grip: [0.45, 1.34, 0.34], bat: norm([0.85, 0.5, 0.12]) });
      const finish = pose({ ...stanceBase, ...stride, hip: [0.2, 0.84, 0.0], yaw: 1.15, lean: -0.08, headYaw: 0.4, headPitch: 0.3, grip: [0.14, 1.66, 0.22], bat: norm([-0.65, 0.5, -0.55]) });
      return { top: bigBacklift(), hit, through, finish };
    }
    case 'pull': {
      const back: Partial<Pose> = { hip: [-0.08, 0.82, -0.08], footL: [0.3, 0, -0.22], footR: [-0.3, 0, 0.02], footYawL: 1.0, footYawR: 0.5, headYaw: 0.5, headPitch: -0.05, lean: 0.1 };
      const hit = hitPose(c, [0.3, 0.04, 0.95], { ...back, yaw: 0.85 });
      const through = pose({ ...stanceBase, ...back, yaw: 1.35, grip: [0.34, 1.28, 0.08], bat: norm([0.96, 0.12, -0.25]) });
      const finish = pose({ ...stanceBase, ...back, yaw: 1.75, headYaw: -0.1, grip: [0.02, 1.4, -0.26], bat: norm([-0.45, 0.45, -0.77]) });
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
  const flight = tContact - tRelease;
  const down = Math.min(0.17, flight * 0.4);
  const through = Math.min(0.12, (end - tContact) * 0.1);
  return [
    { t: 0, p: stance() },
    { t: tRelease * 0.6, p: stance() },
    { t: tContact - down, p: s.top },
    { t: tContact, p: s.hit, ease: (u) => u * u },
    { t: tContact + through, p: s.through, ease: (u) => u },
    { t: tContact + through + Math.min(0.24, (end - tContact) * 0.2), p: s.finish },
  ];
}
