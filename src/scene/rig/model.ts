import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Kit = 'batter' | 'bowler' | 'keeper' | 'fielder' | 'umpire';
export type Slot = 'shirt' | 'accent' | 'trousers' | 'skin' | 'helmet' | 'pad' | 'glove' | 'shoe' | 'bat' | 'grip' | 'dark' | 'white' | 'hair' | 'mouth';

/** Bone order. Each body part is rigidly bound to one bone, so a whole character is one draw call. */
export const B = { pelvis: 0, torso: 1, head: 2, uarmL: 3, uarmR: 4, farmL: 5, farmR: 6, handL: 7, handR: 8, thighL: 9, thighR: 10, shinL: 11, shinR: 12, footL: 13, footR: 14, bat: 15 } as const;
export const BONE_COUNT = 16;

export const LEN = { uarm: 0.32, farm: 0.3, thigh: 0.43, shin: 0.43 };
export const SHOULDER = { x: 0.27, y: 0.5 };
export const HIP_X = 0.13;

export interface Built { geometry: BufferGeometry; slots: Slot[]; ranges: number[] }

export interface LookOptions { kit: Kit; number: number; seed: number }

export function buildCharacter({ kit, number, seed }: LookOptions): Built {
  const parts: BufferGeometry[] = [];
  const slots: Slot[] = [];
  const ranges: number[] = [];

  const put = (geo: BufferGeometry, bone: number, slot: Slot) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    const n = g.getAttribute('position').count;
    const idx = new Uint16Array(n * 4);
    const w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { idx[i * 4] = bone; w[i * 4] = 1; }
    g.setAttribute('skinIndex', new BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new BufferAttribute(w, 4));
    g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3), 3));
    parts.push(g);
    slots.push(slot);
    ranges.push(n);
    if (geo !== g) geo.dispose();
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z);
  const ball = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, seg = 10) =>
    new SphereGeometry(r, seg, Math.max(6, seg - 2)).scale(sx, sy, sz).translate(x, y, z);
  /** Tapered limb hanging from the bone origin down -y. */
  const limb = (r0: number, r1: number, l: number) => new CylinderGeometry(r0, r1, l, 9, 1, true).translate(0, -l / 2, 0);
  const tube = (rTop: number, rBot: number, h: number, y: number, sx = 1, sz = 1, seg = 10) =>
    new CylinderGeometry(rTop, rBot, h, seg).scale(sx, 1, sz).translate(0, y, 0);

  const umpire = kit === 'umpire';
  const padded = kit === 'batter' || kit === 'keeper';

  // Torso, origin at the hips.
  put(tube(0.245, 0.175, 0.42, 0.33, 1.12, 0.74), B.torso, 'shirt');
  put(ball(0.245, 0, 0.53, 0, 1.12, 0.52, 0.74, 12), B.torso, 'shirt');
  put(tube(0.182, 0.176, 0.07, 0.1, 1.13, 0.76), B.torso, umpire ? 'dark' : 'accent');
  put(box(0.5, 0.05, 0.02, 0, 0.47, 0.168), B.torso, 'accent');
  put(tube(0.075, 0.095, 0.09, 0.64), B.torso, 'skin');
  put(new TorusGeometry(0.09, 0.022, 6, 12).rotateX(Math.PI / 2).translate(0, 0.615, 0), B.torso, umpire ? 'white' : 'accent');
  if (umpire) put(box(0.03, 0.4, 0.02, 0, 0.36, 0.17), B.torso, 'white');
  else digits(number).forEach(([x, y]) => put(box(0.036, 0.042, 0.02, x, 0.36 + y, -0.178 - (y > 0 ? 0.012 : 0)), B.torso, 'white'));

  put(ball(0.185, 0, 0.02, 0, 1.08, 0.72, 0.82), B.pelvis, 'trousers');

  // Head, origin at the neck.
  const hr = 0.185;
  put(ball(hr, 0, 0.17, 0, 1, 1.02, 0.98, 14), B.head, 'skin');
  for (const s of [-1, 1]) {
    put(ball(0.034, s * 0.064, 0.19, 0.166, 1, 1.15, 0.5, 8), B.head, 'white');
    put(ball(0.018, s * 0.062, 0.188, 0.185, 1, 1.2, 0.6, 6), B.head, 'dark');
    put(box(0.062, 0.016, 0.02, s * 0.066, 0.243, 0.17), B.head, 'hair');
    put(ball(0.036, s * 0.183, 0.165, 0, 0.55, 1, 0.8, 6), B.head, 'skin');
  }
  put(ball(0.026, 0, 0.145, 0.186, 1, 1, 0.9, 6), B.head, 'skin');
  put(box(0.07, 0.018, 0.012, 0, 0.092, 0.166), B.head, 'mouth');
  if (seed % 3 === 0) put(ball(0.11, 0, 0.075, 0.085, 1.15, 0.62, 0.95, 8), B.head, 'hair');
  else if (seed % 3 === 1) put(box(0.1, 0.022, 0.02, 0, 0.115, 0.176), B.head, 'hair');

  const dome = (r: number, y: number, depth = 0.5) => new SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI * depth).translate(0, y, 0);
  if (kit === 'batter') {
    put(dome(0.212, 0.205, 0.46), B.head, 'helmet');
    put(new SphereGeometry(0.21, 14, 6, Math.PI * 0.85, Math.PI * 1.3, Math.PI * 0.4, Math.PI * 0.32).translate(0, 0.19, -0.004), B.head, 'helmet');
    put(box(0.2, 0.022, 0.1, 0, 0.268, 0.215), B.head, 'helmet');
    for (const [y, z] of [[0.13, 0.22], [0.075, 0.212], [0.02, 0.19]] as const) put(box(0.27, 0.014, 0.014, 0, y, z), B.head, 'pad');
    for (const s of [-1, 1]) put(box(0.014, 0.15, 0.014, s * 0.13, 0.09, 0.2), B.head, 'pad');
  } else {
    put(dome(0.198, umpire ? 0.215 : 0.205, 0.44), B.head, umpire ? 'white' : 'helmet');
    if (umpire) put(tube(0.29, 0.29, 0.018, 0.24, 1, 1, 16), B.head, 'white');
    else {
      put(box(0.17, 0.02, 0.13, 0, 0.262, 0.212), B.head, 'helmet');
      put(ball(0.19, 0, 0.19, -0.02, 1.02, 0.9, 0.96, 10), B.head, 'hair');
    }
  }

  // Arms.
  for (const [u, f, h] of [[B.uarmL, B.farmL, B.handL], [B.uarmR, B.farmR, B.handR]] as const) {
    put(ball(0.092, 0, 0, 0), u, 'shirt');
    put(limb(0.09, 0.072, LEN.uarm * 0.72), u, 'shirt');
    put(limb(0.064, 0.062, LEN.uarm).translate(0, 0, 0), u, 'skin');
    put(tube(0.076, 0.076, 0.035, -LEN.uarm * 0.72), u, 'accent');
    put(ball(0.066, 0, 0, 0, 1, 1, 1, 8), f, 'skin');
    put(limb(0.064, 0.047, LEN.farm), f, 'skin');
    if (kit === 'keeper') {
      put(ball(0.11, 0, -0.035, 0, 1, 1.2, 0.75), h, 'glove');
      put(tube(0.07, 0.085, 0.07, 0.04), h, 'accent');
    } else if (kit === 'batter') {
      put(box(0.11, 0.12, 0.115, 0, -0.01, 0), h, 'glove');
      put(ball(0.07, 0, -0.06, 0, 1, 0.8, 1, 8), h, 'glove');
      put(tube(0.062, 0.062, 0.05, 0.065), h, 'accent');
    } else put(ball(0.068, 0, -0.015, 0, 0.9, 1.1, 0.8, 8), h, 'skin');
  }

  // Legs.
  for (const [t, s, f] of [[B.thighL, B.shinL, B.footL], [B.thighR, B.shinR, B.footR]] as const) {
    put(ball(0.11, 0, 0, 0), t, 'trousers');
    put(limb(0.112, 0.085, LEN.thigh), t, 'trousers');
    put(ball(0.086, 0, 0, 0, 1, 1, 1, 8), s, 'trousers');
    put(limb(0.084, 0.062, LEN.shin), s, 'trousers');
    if (padded) {
      // z is forward on the shin bone.
      put(box(0.19, 0.4, 0.07, 0, -0.22, 0.085), s, 'pad');
      put(ball(0.1, 0, -0.01, 0.075, 1, 1.05, 0.62), s, 'pad');
      for (const x of [-0.047, 0.047]) put(box(0.012, 0.38, 0.014, x, -0.23, 0.121), s, 'accent');
      put(box(0.2, 0.025, 0.09, 0, -0.1, 0.085), s, 'accent');
    }
    // Foot origin is the ankle, sole at -0.09.
    put(ball(0.085, 0, -0.035, 0.05, 0.95, 0.72, 1.65), f, 'shoe');
    put(box(0.15, 0.028, 0.27, 0, -0.082, 0.05), f, 'dark');
  }

  if (kit === 'batter') {
    // Bat runs along -y from the top hand, face towards +z.
    put(tube(0.024, 0.024, 0.32, -0.07, 1, 1, 8), B.bat, 'grip');
    put(tube(0.03, 0.03, 0.025, 0.095, 1, 1, 8), B.bat, 'dark');
    put(box(0.135, 0.55, 0.05, 0, -0.5, 0), B.bat, 'bat');
    put(box(0.05, 0.46, 0.028, 0, -0.49, -0.036), B.bat, 'bat');
    put(box(0.09, 0.05, 0.05, 0, -0.205, 0), B.bat, 'bat');
    put(box(0.139, 0.09, 0.054, 0, -0.38, 0), B.bat, 'accent');
  }

  const geometry = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!geometry) throw new Error('character geometry could not be merged');
  return { geometry, slots, ranges };
}

/** 3x5 block digits, centred, as cell offsets on the back (mirrored so they read from behind). */
function digits(n: number): [number, number][] {
  const font = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
  const text = String(n).slice(0, 2);
  const cell = 0.036, out: [number, number][] = [];
  const width = text.length * 3 * cell + (text.length - 1) * cell;
  [...text].forEach((ch, d) => {
    const bits = font[Number(ch)]!;
    for (let i = 0; i < 15; i++) if (bits[i] === '1') {
      const x = d * 4 * cell + (i % 3) * cell - width / 2 + cell / 2;
      out.push([-x, (2 - Math.floor(i / 3)) * 0.042]);
    }
  });
  return out;
}

export function paint(built: Built, palette: Record<Slot, string>): void {
  const attr = built.geometry.getAttribute('color') as BufferAttribute;
  const c = new Color();
  let v = 0;
  built.slots.forEach((slot, i) => {
    c.set(palette[slot]);
    for (let k = 0; k < built.ranges[i]!; k++, v++) attr.setXYZ(v, c.r, c.g, c.b);
  });
  attr.needsUpdate = true;
}
