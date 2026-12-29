import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { BOUNDARY, type Vec3 } from './field';

/** Part of the screen (normalised device coords) that the HUD leaves free: top 16% and bottom 30% are covered. */
const SAFE = { x: 0.9, top: 0.64, bottom: -0.36 };

export interface Framing {
  /** must all be visible inside the safe band */
  points: Vec3[];
  /** direction the camera looks, as azimuth (0 = towards the batter, -z) and downward pitch, radians */
  azimuth: number;
  pitch: number;
  /** vertical field of view in degrees for wide and tall screens */
  fov: [number, number];
}

interface Placed { pos: Vector3; dir: Vector3; fov: number }

/**
 * With the view direction fixed, "every point inside the safe rectangle" is a set of linear limits on the
 * camera position, so the closest position that satisfies them has a closed form.
 */
export function fit(f: Framing, aspect: number): Placed {
  const fov = aspect >= 1 ? f.fov[0] : f.fov[1];
  const tv = Math.tan(MathUtils.degToRad(fov) / 2), th = tv * aspect;
  const dir = new Vector3(Math.sin(f.azimuth) * Math.cos(f.pitch), -Math.sin(f.pitch), -Math.cos(f.azimuth) * Math.cos(f.pitch));
  const right = new Vector3().crossVectors(dir, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, dir);
  let xl = Infinity, xr = Infinity, yt = Infinity, yb = Infinity;
  const p = new Vector3();
  for (const pt of f.points) {
    p.set(...pt);
    const px = p.dot(right), py = p.dot(up), pz = p.dot(dir);
    xr = Math.min(xr, SAFE.x * th * pz - px);
    xl = Math.min(xl, SAFE.x * th * pz + px);
    yt = Math.min(yt, SAFE.top * tv * pz - py);
    yb = Math.min(yb, py - SAFE.bottom * tv * pz);
  }
  const cx = (xl + xr) / (2 * SAFE.x * th);
  const cy = (yt + yb) / ((SAFE.top - SAFE.bottom) * tv);
  const c = Math.min(cx, cy);
  // Centre the leftover slack on whichever axis was not the tight one.
  const a = (xl - xr) / 2;
  const b = (SAFE.top * tv * c - yt + (SAFE.bottom * tv * c + yb)) / 2;
  const pos = new Vector3().addScaledVector(right, a).addScaledVector(up, b).addScaledVector(dir, c);
  return { pos, dir, fov };
}

/** The camera stands on the grass side of the stands. */
const INSIDE = BOUNDARY + 1.5;
const WIDEST = 66;

/**
 * A tall screen needs so much distance for a big hit that the lens would end up behind the crowd. Then it
 * stays at the rope, opens up and turns so the points fill the screen, favouring the first one (the ball).
 */
export function keepInside(f: Framing, want: Placed, aspect: number): Placed {
  if (Math.hypot(want.pos.x, want.pos.z) <= INSIDE) return want;
  const pos = want.pos.clone();
  const flat = Math.hypot(want.dir.x, want.dir.z), fx = want.dir.x / flat, fz = want.dir.z / flat;
  // straight ahead until the rope; if the line misses the ground, the nearest spot on the rope
  const b = pos.x * fx + pos.z * fz, c = pos.x ** 2 + pos.z ** 2 - INSIDE ** 2, root = b * b - c;
  if (root > 0 && b < 0) { const go = -b - Math.sqrt(root); pos.x += fx * go; pos.z += fz * go; }
  else { const k = INSIDE / Math.hypot(pos.x, pos.z); pos.x *= k; pos.z *= k; }
  pos.y = Math.min(12, Math.max(4, pos.y));

  const base = Math.atan2(fx, fz);
  const seen = f.points.map(([x, y, z]) => {
    const turn = Math.atan2(x - pos.x, z - pos.z) - base;
    return [Math.atan2(Math.sin(turn), Math.cos(turn)), Math.atan2(y - pos.y, Math.hypot(x - pos.x, z - pos.z))] as const;
  });
  const range = (i: 0 | 1) => { const all = seen.map((q) => q[i]); return [Math.min(...all), Math.max(...all)] as const; };
  const [x0, x1] = range(0), [y0, y1] = range(1);
  const tall = SAFE.top - SAFE.bottom;
  const need = Math.max(Math.tan((x1 - x0) / 2) / (SAFE.x * aspect), Math.tan((y1 - y0) / 2) / (tall / 2));
  const fov = Math.min(WIDEST, Math.max(want.fov, MathUtils.radToDeg(Math.atan(need) * 2)));
  const tv = Math.tan(MathUtils.degToRad(fov) / 2);
  // what does not fit is lost on the side away from the ball
  const aim = (lo: number, hi: number, ball: number, half: number) => (hi - lo <= half * 2 ? (lo + hi) / 2 : Math.max(lo + half, Math.min(hi - half, ball)));
  const yaw = base + aim(x0, x1, seen[0]![0], Math.atan(SAFE.x * tv * aspect));
  const pitch = aim(y0, y1, seen[0]![1], Math.atan((tall / 2) * tv)) - Math.atan(((SAFE.top + SAFE.bottom) / 2) * tv);
  return { pos, fov, dir: new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)) };
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(30, 1, 0.5, 700);
  private pos = new Vector3(0, 9, 34);
  private dir = new Vector3(0, -0.2, -1).normalize();
  private fov = 30;
  private shakeAmp = 0;
  private time = 0;
  private fresh = true;

  shake(amp: number) { this.shakeAmp = Math.max(this.shakeAmp, amp); }
  cut() { this.fresh = true; }

  update(f: Framing, dt: number, speed = 4.5) {
    this.time += dt;
    const target = keepInside(f, fit(f, this.camera.aspect), this.camera.aspect);
    // Never let the lens dip into the turf.
    target.pos.y = Math.max(1.2, target.pos.y);
    // Swinging round to a shot that faces another way would sweep over bare grass: cut to it, as television does.
    const turned = this.dir.dot(target.dir) < 0.4;
    const k = this.fresh || turned ? 1 : 1 - Math.exp(-dt * speed);
    this.fresh = false;
    this.pos.lerp(target.pos, k);
    this.dir.lerp(target.dir, k).normalize();
    this.fov = MathUtils.lerp(this.fov, target.fov, k);
    this.shakeAmp *= Math.exp(-dt * 6);
    const sway = Math.sin(this.time * 0.35) * 0.12;
    this.camera.position.copy(this.pos);
    this.camera.position.x += sway + Math.sin(this.time * 61) * this.shakeAmp;
    this.camera.position.y += Math.sin(this.time * 47) * this.shakeAmp;
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.pos.x + sway * 0.5 + this.dir.x * 20, this.pos.y + this.dir.y * 20, this.pos.z + this.dir.z * 20);
  }
}
