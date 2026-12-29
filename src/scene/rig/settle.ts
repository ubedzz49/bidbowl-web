import { CHAR_SCALE, type Vec3 } from '../field';
import { smooth, span } from '../math';
import { SCALARS, VECTORS, blend, type Pose } from './pose';

export interface Body { pos: Vec3; yaw: number; pose: Pose }

/** Seconds a sudden change takes to fade. */
const FADE = 0.26;
/** Further than this is a new scene, not a movement. */
const TELEPORT = 3.5;
/** How far a joint may be from where its own speed was taking it before it counts as a jump, in metres per 60th of a second. */
const JUMP = { hip: 0.1, handL: 0.2, handR: 0.2, grip: 0.24, footL: 0.17, footR: 0.17 } as const;
const JOINTS = Object.keys(JUMP) as (keyof typeof JUMP)[];

const around = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function joint(b: Body, k: keyof typeof JUMP): Vec3 {
  const [x, y, z] = b.pose[k], c = Math.cos(b.yaw) * CHAR_SCALE, s = Math.sin(b.yaw) * CHAR_SCALE;
  return [b.pos[0] + x * c + z * s, b.pos[1] + y * CHAR_SCALE, b.pos[2] - x * s + z * c];
}

/**
 * Actions are written one by one, so going from one to the next can move a hand or a foot half a metre
 * in one frame. When that happens the difference is remembered and faded out, so the body flows into
 * the new action while the new action itself keeps its own timing.
 */
export class Settle {
  private asked: Record<string, Vec3> | null = null;
  /** null right after a jump: the next frame shows how fast the new action moves */
  private speed: Record<string, Vec3> | null = null;
  private pace: Vec3 = [0, 0, 0];
  private from: Vec3 = [0, 0, 0];
  private shown: Body | null = null;
  private gap: Body | null = null;
  private age = 0;

  step(want: Body, dt: number, on: boolean): Body & { cut: boolean } {
    const last = this.shown, asked = this.asked;
    const here: Record<string, Vec3> = {};
    for (const k of JOINTS) here[k] = joint(want, k);

    const far = !last || Math.hypot(want.pos[0] - last.pos[0], want.pos[2] - last.pos[2]) > TELEPORT;
    if (!on || far || !asked) {
      this.gap = null;
      this.speed = null;
      this.pace = [0, 0, 0];
      this.asked = here;
      this.from = want.pos;
      this.shown = want;
      return { ...want, cut: true };
    }

    this.age += dt;
    if (dt > 0) {
      const slack = Math.min(2, Math.max(1, dt * 60));
      const speed = this.speed;
      const jumped = speed && JOINTS.some((k) => {
        const off = sub(here[k]!, plus(asked[k]!, speed[k]!, dt));
        return Math.hypot(...off) > JUMP[k] * slack;
      });
      if (jumped) {
        this.gap = { pos: sub(plus(last.pos, this.pace, dt), want.pos), yaw: around(last.yaw - want.yaw), pose: this.difference(last.pose, want.pose) };
        this.age = 0;
        this.speed = null;
      } else {
        this.speed = {};
        for (const k of JOINTS) this.speed[k] = plus([0, 0, 0], sub(here[k]!, asked[k]!), 1 / dt);
        this.pace = plus([0, 0, 0], sub(want.pos, this.from), 1 / dt);
      }
    }
    this.asked = here;
    this.from = want.pos;

    const left = this.gap ? 1 - smooth(span(this.age, 0, FADE)) : 0;
    if (left <= 0) this.gap = null;
    const g = this.gap;
    this.shown = g ? { pos: plus(want.pos, g.pos, left), yaw: want.yaw + g.yaw * left, pose: this.add(want.pose, g.pose, left) } : want;
    return { ...this.shown, cut: false };
  }

  private difference(a: Pose, b: Pose): Pose {
    const out = { ...a };
    for (const k of SCALARS) out[k] = a[k] - b[k];
    for (const k of VECTORS) out[k] = sub(a[k], b[k]);
    out.bat = a.bat; // a direction: turned towards, not added
    return out;
  }

  private add(p: Pose, gap: Pose, k: number): Pose {
    const out = { ...p };
    for (const i of SCALARS) out[i] = p[i] + gap[i] * k;
    for (const i of VECTORS) out[i] = plus(p[i], gap[i], k);
    out.bat = blend(p, gap, k).bat;
    return out;
  }
}
