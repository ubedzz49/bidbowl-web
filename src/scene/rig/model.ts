import { BufferAttribute, BufferGeometry, Color, Matrix4 } from 'three';
import { SHIRT, HEAD, PLAIN } from './cloth';

export type Kit = 'batter' | 'bowler' | 'keeper' | 'fielder' | 'umpire' | 'bare';
export type Slot = 'shirt' | 'accent' | 'trousers' | 'piping' | 'skin' | 'helmet' | 'pad' | 'padEdge' | 'glove' | 'shoe' | 'sole' | 'bat' | 'batEdge' | 'grip' | 'dark' | 'steel' | 'white' | 'hair' | 'printed';

export const B = { pelvis: 0, torso: 1, head: 2, uarmL: 3, uarmR: 4, farmL: 5, farmR: 6, handL: 7, handR: 8, thighL: 9, thighR: 10, shinL: 11, shinR: 12, footL: 13, footR: 14, bat: 15 } as const;
export const BONE_COUNT = 16;

export const LEN = { uarm: 0.31, farm: 0.29, thigh: 0.387, shin: 0.387 };
export const SHOULDER = { x: 0.2, y: 0.515 };
export const HIP_X = 0.095;
export const NECK = 0.568;

const HY = 0.86;
/** Where each bone sits while the body is being modelled: standing straight, arms hanging. */
export const BIND: [number, number, number][] = [
  [0, HY, 0], [0, HY, 0], [0, HY + NECK, 0],
  [SHOULDER.x, HY + SHOULDER.y, 0], [-SHOULDER.x, HY + SHOULDER.y, 0],
  [SHOULDER.x, HY + SHOULDER.y - LEN.uarm, 0], [-SHOULDER.x, HY + SHOULDER.y - LEN.uarm, 0],
  [SHOULDER.x, HY + SHOULDER.y - LEN.uarm - LEN.farm, 0], [-SHOULDER.x, HY + SHOULDER.y - LEN.uarm - LEN.farm, 0],
  [HIP_X, HY - 0.02, 0], [-HIP_X, HY - 0.02, 0],
  [HIP_X, HY - 0.02 - LEN.thigh, 0], [-HIP_X, HY - 0.02 - LEN.thigh, 0],
  [HIP_X, HY - 0.02 - LEN.thigh - LEN.shin, 0], [-HIP_X, HY - 0.02 - LEN.thigh - LEN.shin, 0],
  [0, 0, 0],
];

export interface Built { geometry: BufferGeometry; slots: Uint8Array; names: Slot[] }
export interface LookOptions { kit: Kit; seed: number; fine: boolean }

type V3 = [number, number, number];
/** One cross-section of a tube. `sq` above 2 makes it boxier. */
interface Ring { y: number; rx: number; rz: number; x?: number; z?: number; sq?: number; slot?: Slot; tilt?: number }
type Weights = (p: V3) => [number, number, number];

class Builder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; slot: number[] = []; si: number[] = []; sw: number[] = []; index: number[] = [];
  names: Slot[] = [];

  private slotId(s: Slot) { let i = this.names.indexOf(s); if (i < 0) i = this.names.push(s) - 1; return i; }

  /** Adds triangles given in the space of `bone`; normals are smoothed over shared positions. */
  part(points: V3[], tris: number[], slots: Slot[], bone: number, opts: { uv?: [number, number][]; weights?: Weights; flat?: boolean; m?: Matrix4 } = {}) {
    if (opts.flat) {
      const p2: V3[] = [], s2: Slot[] = [];
      for (const t of tris) { p2.push(points[t]!); s2.push(slots[t]!); }
      points = p2; slots = s2; tris = p2.map((_, i) => i);
    }
    if (opts.m) {
      const e = opts.m.elements;
      points = points.map(([x, y, z]) => [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!]);
    }
    const base = this.pos.length / 3;
    const sum = new Map<string, V3>();
    const key = (p: V3, i: number) => (opts.flat ? String(i) : `${Math.round(p[0] * 2e4)},${Math.round(p[1] * 2e4)},${Math.round(p[2] * 2e4)}`);
    for (let i = 0; i < tris.length; i += 3) {
      const a = points[tris[i]!]!, b = points[tris[i + 1]!]!, c = points[tris[i + 2]!]!;
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const n: V3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const t of [tris[i]!, tris[i + 1]!, tris[i + 2]!]) {
        const k = key(points[t]!, t), s = sum.get(k);
        if (s) { s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } else sum.set(k, [...n]);
      }
    }
    const o = BIND[bone]!;
    points.forEach((p, i) => {
      const n = sum.get(key(p, i)) ?? [0, 1, 0];
      const l = Math.hypot(...n) || 1;
      this.nor.push(n[0] / l, n[1] / l, n[2] / l);
      this.pos.push(p[0] + o[0], p[1] + o[1], p[2] + o[2]);
      this.uv.push(...(opts.uv?.[i] ?? PLAIN));
      this.slot.push(this.slotId(slots[i]!));
      const [b0, b1, w1] = opts.weights?.(p) ?? [bone, bone, 0];
      this.si.push(b0, b1, 0, 0);
      this.sw.push(1 - w1, w1, 0, 0);
    });
    for (const t of tris) this.index.push(base + t);
  }

  /** A closed tube through the rings, listed from top to bottom. */
  loft(rings: Ring[], seg: number, slot: Slot, bone: number, opts: { weights?: Weights; m?: Matrix4; uv?: (theta: number, y: number) => [number, number]; caps?: boolean; bulge?: (theta: number, y: number) => number } = {}) {
    const pts: V3[] = [], slots: Slot[] = [], tris: number[] = [], uv: [number, number][] = [];
    const row = (r: Ring, s: Slot) => {
      for (let i = 0; i <= seg; i++) {
        const th = Math.PI / 2 + (i / seg) * Math.PI * 2; // the seam runs down the left side
        const sx = Math.sin(th), cz = Math.cos(th), e = 2 / (r.sq ?? 2);
        const k = opts.bulge ? 1 + opts.bulge(th, r.y) : 1;
        const dz = Math.sign(cz) * Math.abs(cz) ** e * r.rz * k;
        pts.push([(r.x ?? 0) + Math.sign(sx) * Math.abs(sx) ** e * r.rx * k, r.y - dz * (r.tilt ?? 0), (r.z ?? 0) + dz]);
        slots.push(s);
        if (opts.uv) uv.push(opts.uv(i / seg, r.y));
      }
    };
    rings.forEach((r, i) => {
      const s = r.slot ?? slot, prev = rings[i - 1];
      if (prev && (prev.slot ?? slot) !== s) row(prev, s); // a clean edge between two colours
      row(r, s);
    });
    const w = seg + 1, rows = pts.length / w;
    let y = 0;
    for (let i = 0; i + 1 < rows; i++, y++) for (let j = 0; j < seg; j++) {
      const a = i * w + j, b = a + 1, c = a + w, d = c + 1;
      tris.push(a, c, b, b, c, d);
    }
    if (opts.caps !== false) for (const [r, up] of [[0, true], [rows - 1, false]] as const) {
      const ring = up ? rings[0]! : rings[rings.length - 1]!, c = pts.length;
      pts.push([ring.x ?? 0, ring.y + (up ? 1 : -1) * Math.min(ring.rx, ring.rz) * 0.25, ring.z ?? 0]);
      slots.push(slots[r * w]!);
      if (opts.uv) uv.push(opts.uv(0.5, ring.y));
      for (let j = 0; j < seg; j++) tris.push(...(up ? [c, r * w + j, r * w + j + 1] : [c, r * w + j + 1, r * w + j]));
    }
    this.part(pts, tris, slots, bone, { ...opts, uv: opts.uv ? uv : undefined });
  }

  ball(c: V3, r: V3, slot: Slot, bone: number, seg = 10, opts: { weights?: Weights; from?: number; to?: number; m?: Matrix4; bulge?: (theta: number, y: number) => number } = {}) {
    const from = opts.from ?? 0, to = opts.to ?? 1, n = Math.max(4, Math.round(seg * 0.7 * (to - from) + 1));
    const rings: Ring[] = [];
    for (let i = 0; i <= n; i++) {
      const a = Math.PI * (from + (to - from) * Math.min(0.985, Math.max(0.015, i / n)));
      rings.push({ y: c[1] + Math.cos(a) * r[1], rx: Math.sin(a) * r[0], rz: Math.sin(a) * r[2], x: c[0], z: c[2] });
    }
    this.loft(rings, seg, slot, bone, opts);
  }

  /** A round bar through points. */
  bar(path: V3[], radius: number | ((k: number) => number), slot: Slot, bone: number, seg = 6, m?: Matrix4) {
    const pts: V3[] = [], tris: number[] = [];
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)]!, b = path[Math.min(path.length - 1, i + 1)]!;
      let d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const l = Math.hypot(...d) || 1; d = [d[0] / l, d[1] / l, d[2] / l];
      const ref: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let u: V3 = [ref[1] * d[2] - ref[2] * d[1], ref[2] * d[0] - ref[0] * d[2], ref[0] * d[1] - ref[1] * d[0]];
      const ul = Math.hypot(...u) || 1; u = [u[0] / ul, u[1] / ul, u[2] / ul];
      const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
      const r = typeof radius === 'number' ? radius : radius(i / (path.length - 1));
      for (let j = 0; j < seg; j++) {
        const t = (j / seg) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
        pts.push([p[0] + u[0] * c + v[0] * s, p[1] + u[1] * c + v[1] * s, p[2] + u[2] * c + v[2] * s]);
      }
      if (i) for (let j = 0; j < seg; j++) {
        const q = (i - 1) * seg, n = (j + 1) % seg;
        tris.push(q + j, q + n, q + seg + j, q + n, q + seg + n, q + seg + j);
      }
    });
    const last = (path.length - 1) * seg;
    for (let j = 1; j + 1 < seg; j++) { tris.push(0, j + 1, j); tris.push(last, last + j, last + j + 1); }
    this.part(pts, tris, pts.map(() => slot), bone, { m });
  }

  /** A sheet given by a function of u, v in 0..1, with thickness towards -normal. */
  sheet(f: (u: number, v: number) => V3, back: (u: number, v: number) => V3, nu: number, nv: number, slot: (u: number, v: number) => Slot, bone: number) {
    const pts: V3[] = [], slots: Slot[] = [], tris: number[] = [];
    for (const g of [f, back]) for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { pts.push(g(j / nu, i / nv)); slots.push(slot(j / nu, i / nv)); }
    const w = nu + 1, n = w * (nv + 1);
    for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) {
      const a = i * w + j, b = a + 1, c = a + w, d = c + 1;
      tris.push(a, c, b, b, c, d, n + a, n + b, n + c, n + b, n + d, n + c);
    }
    const edge = (a: number, b: number) => tris.push(a, b, n + a, b, n + b, n + a);
    for (let j = 0; j < nu; j++) { edge(j, j + 1); edge(nv * w + j + 1, nv * w + j); }
    for (let i = 0; i < nv; i++) { edge((i + 1) * w, i * w); edge(i * w + nu, (i + 1) * w + nu); }
    this.part(pts, tris, slots, bone);
  }

  build(): Built {
    const g = new BufferGeometry();
    const f = (a: number[], n: number) => new BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(this.pos, 3));
    g.setAttribute('normal', f(this.nor, 3));
    g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.pos.length), 3));
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.si), 4));
    g.setAttribute('skinWeight', f(this.sw, 4));
    g.setIndex(this.index);
    return { geometry: g, slots: new Uint8Array(this.slot), names: this.names };
  }
}

/** Legs are drawn at 0.43 a bone and scaled to fit. */
const LEG = LEN.thigh / 0.43;
const st = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x: number, w: number) => Math.exp(-(x * x) / (w * w));

export function buildCharacter({ kit, seed, fine }: LookOptions): Built {
  const b = new Builder();
  const N = fine ? 24 : 14, n = fine ? 14 : 9;
  const umpire = kit === 'umpire';
  const padded = kit === 'batter' || kit === 'keeper';
  // small differences in build between people
  const broad = 1 + ((seed % 7) - 3) * 0.012, belly = ((seed >>> 3) % 5) * 0.006 + (umpire ? 0.03 : 0);

  // ---------- shirt ----------
  const shirt: Ring[] = [
    { y: 0.585, rx: 0.066, rz: 0.068, z: -0.006 }, { y: 0.572, rx: 0.094, rz: 0.08, z: -0.006 }, { y: 0.556, rx: 0.148, rz: 0.093, z: -0.004, sq: 2.1 },
    { y: 0.534, rx: 0.194, rz: 0.103, sq: 2.25 }, { y: 0.495, rx: 0.213, rz: 0.113, sq: 2.35 }, { y: 0.42, rx: 0.198, rz: 0.124, z: 0.006, sq: 2.4 },
    { y: 0.34, rx: 0.183, rz: 0.121 + belly * 0.4, z: 0.005, sq: 2.3 }, { y: 0.25, rx: 0.17, rz: 0.114 + belly, z: 0.002, sq: 2.2 }, { y: 0.16, rx: 0.163, rz: 0.113 + belly * 1.2, sq: 2.2 },
    { y: 0.08, rx: 0.165, rz: 0.117 + belly, sq: 2.2 }, { y: 0.0, rx: 0.174, rz: 0.126 + belly * 0.6, sq: 2.2 }, { y: -0.07, rx: 0.181, rz: 0.134, sq: 2.2 }, { y: -0.085, rx: 0.176, rz: 0.129, sq: 2.2 },
  ];
  shirt.forEach((r) => { r.rx *= broad; });
  b.loft(shirt, N, 'printed', B.torso, {
    weights: ([, y]) => [B.torso, B.pelvis, 1 - st(y, -0.04, 0.24)],
    uv: (u, y) => SHIRT(u, (y + 0.085) / 0.67),
    // cloth hangs in soft folds round the waist
    bulge: (t, y) => Math.sin(t * 7 + y * 9 + seed) * 0.012 * st(-y, -0.3, 0.0) + Math.sin(t * 4 + seed) * 0.008,
  });
  // collar and neck
  b.loft([{ y: 0.6, rx: 0.06, rz: 0.063, z: -0.004, tilt: 0.28 }, { y: 0.604, rx: 0.066, rz: 0.069, z: -0.004, tilt: 0.28 }, { y: 0.592, rx: 0.074, rz: 0.076, z: -0.003, tilt: 0.26 }, { y: 0.572, rx: 0.086, rz: 0.083, z: -0.002, tilt: 0.2 }], N, umpire ? 'dark' : 'accent', B.torso, { caps: false });
  b.loft([{ y: 0.09, rx: 0.052, rz: 0.055, z: 0 }, { y: 0.03, rx: 0.052, rz: 0.055, z: -0.004 }, { y: -0.04, rx: 0.06, rz: 0.062, z: -0.006 }], n, 'skin', B.head, { caps: false, weights: ([, y]) => [B.head, B.torso, 1 - st(y, -0.03, 0.08)] });

  // ---------- trousers ----------
  b.loft([{ y: 0.03, rx: 0.155, rz: 0.108 }, { y: -0.04, rx: 0.165, rz: 0.118 }, { y: -0.1, rx: 0.168, rz: 0.12 }, { y: -0.15, rx: 0.14, rz: 0.1 }, { y: -0.17, rx: 0.08, rz: 0.07 }], N, 'trousers', B.pelvis);
  for (const [side, t, s, f] of [[1, B.thighL, B.shinL, B.footL], [-1, B.thighR, B.shinR, B.footR]] as const) {
    const leg: Ring[] = [
      { y: 0.04, rx: 0.07, rz: 0.092, x: -side * 0.012 }, { y: -0.03, rx: 0.087, rz: 0.106, z: -0.004 }, { y: -0.12, rx: 0.088, rz: 0.102 }, { y: -0.24, rx: 0.077, rz: 0.089, z: 0.004 },
      { y: -0.35, rx: 0.067, rz: 0.077, z: 0.004 }, { y: -0.41, rx: 0.064, rz: 0.073, z: 0.005 }, { y: -0.45, rx: 0.063, rz: 0.071, z: 0.002 }, { y: -0.52, rx: 0.063, rz: 0.071, z: -0.006 },
      { y: -0.6, rx: 0.061, rz: 0.069, z: -0.01 }, { y: -0.7, rx: 0.055, rz: 0.06, z: -0.005 }, { y: -0.79, rx: 0.054, rz: 0.06 }, { y: -0.845, rx: 0.058, rz: 0.069, z: 0.008 }, { y: -0.85, rx: 0.05, rz: 0.06, z: 0.008 },
    ];
    for (const r of leg) r.y *= LEG;
    b.loft(leg, n + 2, 'trousers', t, {
      weights: ([, yy]) => { const y = yy / LEG; return (y > -0.2 ? [t, B.pelvis, st(y, -0.1, 0.05) * 0.7] : [t, s, st(-y, 0.36, 0.5)]); },
      bulge: (a, y) => Math.sin(a * 5 + y * 26 + seed) * 0.016 * st(-y, 0.2, 0.6),
    });
    // stripe down the outside
    if (!umpire) b.bar([-0.05, -0.18, -0.3, -0.42].map((y): V3 => [side * (0.0785 - st(-y, 0.05, 0.42) * 0.016 + 0.004), y * LEG, 0]), 0.008, 'piping', t, 4);

    // ---------- shoe: ankle at the origin, sole at -0.09 ----------
    const across = new Matrix4().makeRotationX(Math.PI / 2); // tube along the foot
    const shoe = (y: number, rx: number, rz: number, h: number): Ring => ({ y, rx, rz, z: h, sq: 2.5 });
    b.loft([shoe(-0.083, 0.024, 0.024, 0.045), shoe(-0.075, 0.034, 0.042, 0.035), shoe(-0.04, 0.041, 0.055, 0.026), shoe(0.02, 0.041, 0.052, 0.03), shoe(0.08, 0.046, 0.038, 0.045), shoe(0.13, 0.047, 0.03, 0.052), shoe(0.17, 0.038, 0.024, 0.056), shoe(0.19, 0.02, 0.014, 0.06)].reverse(), n, 'shoe', f, { m: across });
    b.loft([shoe(-0.088, 0.03, 0.009, 0.081), shoe(-0.04, 0.043, 0.01, 0.081), shoe(0.03, 0.04, 0.01, 0.081), shoe(0.12, 0.05, 0.01, 0.081), shoe(0.18, 0.036, 0.01, 0.079), shoe(0.2, 0.014, 0.008, 0.077)].reverse(), n, 'sole', f, { m: across });
    for (const x of [0.02, 0.05]) b.bar([[-0.036, -0.025, x + 0.03], [0, 0.0 - x * 0.35, x + 0.035], [0.036, -0.025, x + 0.03]], 0.006, 'accent', f, 5);

    // ---------- pads ----------
    if (padded) {
      const wide = kit === 'keeper' ? 0.088 : 0.098, top = kit === 'keeper' ? 0.0 : 0.13, low = -0.36;
      const shape = (off: number) => (u: number, v: number): V3 => {
        const y = top + (low - top) * v, a = (u - 0.5) * 2;
        const w = wide * (1 - 0.22 * st(v, 0.55, 1)) * (v < 0.12 ? 0.75 + 0.25 * Math.sqrt(v / 0.12) : 1);
        const rib = off > 0 ? Math.abs(Math.cos(u * Math.PI * 6)) * 0.007 * st(v, 0.3, 0.36) : 0;
        const knee = gauss(y + 0.0, 0.07) * 0.022;
        return [a * w, y, 0.108 + (off > 0 ? 0.018 + rib : -0.012) + knee - a * a * 0.062 - st(v, 0.7, 1) * 0.02];
      };
      b.sheet(shape(1), shape(0), fine ? 18 : 12, fine ? 14 : 8, (u, v) => (v > 0.27 && v < 0.33 ? 'accent' : v < 0.03 || u < 0.05 || u > 0.95 ? 'padEdge' : 'pad'), s);
      for (const y of [-0.12, -0.28]) b.bar(Array.from({ length: 7 }, (_, i): V3 => { const a = Math.PI * (0.02 + (i / 6) * 0.96); return [Math.cos(a) * 0.076, y, -Math.sin(a) * 0.078 + 0.02]; }), 0.012, 'padEdge', s, 5);
    }
  }

  // ---------- arms ----------
  for (const [side, u, f, h] of [[1, B.uarmL, B.farmL, B.handL], [-1, B.uarmR, B.farmR, B.handR]] as const) {
    const cut = umpire ? 0.03 : 0;
    b.loft([
      { y: -0.002, rx: 0.03, rz: 0.05, x: -side * 0.05 }, { y: -0.006, rx: 0.048, rz: 0.066, x: -side * 0.032 }, { y: -0.018, rx: 0.058, rz: 0.075, x: -side * 0.014 }, { y: -0.034, rx: 0.063, rz: 0.077, x: -side * 0.005 }, { y: -0.055, rx: 0.066, rz: 0.076 },
      { y: -0.11, rx: 0.065, rz: 0.071 }, { y: -0.18, rx: 0.066, rz: 0.071 }, { y: -0.205 - cut, rx: 0.068, rz: 0.073 }, { y: -0.222 - cut, rx: 0.069, rz: 0.074, slot: umpire ? 'shirt' : 'accent' }, { y: -0.226 - cut, rx: 0.05, rz: 0.055, slot: 'dark' },
    ], n + 2, 'shirt', u, { weights: ([, y]) => [u, B.torso, st(y, -0.07, 0.03) * 0.6], bulge: (a, y) => Math.sin(a * 5 + y * 30 + seed) * 0.02 * st(-y, 0.02, 0.15) });
    b.loft([
      { y: -0.17, rx: 0.045, rz: 0.05 }, { y: -0.24, rx: 0.042, rz: 0.045 }, { y: -0.29, rx: 0.037, rz: 0.04 }, { y: -0.32, rx: 0.037, rz: 0.041 }, { y: -0.36, rx: 0.042, rz: 0.043 },
      { y: -0.41, rx: 0.041, rz: 0.04 }, { y: -0.49, rx: 0.033, rz: 0.032 }, { y: -0.56, rx: 0.027, rz: 0.023 }, { y: -0.605, rx: 0.028, rz: 0.021 },
    ], n, 'skin', u, { weights: ([, y]) => [u, f, st(-y, 0.25, 0.37)] });

    if (kit === 'batter') {
      // Closed round the handle: the hand bone's y runs along the bat, z points away from the wrist.
      b.ball([0, 0, -0.026], [0.042, 0.052, 0.03], 'glove', h, n);
      for (let i = 0; i < 4; i++) {
        const y = 0.039 - i * 0.026;
        b.bar(Array.from({ length: 6 }, (_, k): V3 => { const a = -0.5 + (k / 5) * 3.6; return [Math.cos(a) * 0.036 * side, y, Math.sin(a) * 0.036]; }), 0.0155, i === 1 ? 'accent' : 'glove', h, 7);
      }
      b.bar([[-0.03 * side, 0.03, -0.02], [-0.04 * side, 0.052, 0.012], [-0.02 * side, 0.05, 0.036]], 0.016, 'glove', h, 7);
      b.loft([{ y: -0.2, rx: 0.036, rz: 0.034 }, { y: -0.215, rx: 0.044, rz: 0.042 }, { y: -0.27, rx: 0.047, rz: 0.044 }, { y: -0.285, rx: 0.04, rz: 0.038 }], n, 'glove', f);
      b.loft([{ y: -0.232, rx: 0.0465, rz: 0.0445 }, { y: -0.252, rx: 0.049, rz: 0.0465 }], n, 'accent', f, { caps: false });
    } else if (kit === 'keeper') {
      b.loft([{ y: 0.07, rx: 0.05, rz: 0.046 }, { y: 0.02, rx: 0.044, rz: 0.036 }, { y: -0.03, rx: 0.062, rz: 0.034, slot: 'glove' }, { y: -0.09, rx: 0.07, rz: 0.03, slot: 'glove' }, { y: -0.13, rx: 0.062, rz: 0.024, slot: 'glove' }, { y: -0.155, rx: 0.04, rz: 0.016, slot: 'glove' }], n, 'accent', h);
      b.bar([[-0.036 * side, -0.02, 0.008], [-0.066 * side, -0.055, 0.018], [-0.066 * side, -0.105, 0.024]], (k) => 0.025 - k * 0.005, 'glove', h, 7);
      b.ball([0, -0.075, 0.026], [0.045, 0.05, 0.012], 'dark', h, 8);
    } else {
      b.loft([{ y: 0.012, rx: 0.027, rz: 0.021 }, { y: -0.03, rx: 0.036, rz: 0.021 }, { y: -0.075, rx: 0.039, rz: 0.019, z: 0.002 }, { y: -0.088, rx: 0.034, rz: 0.015, z: 0.004 }], n, 'skin', h);
      for (let i = 0; i < 4; i++) {
        const x = -0.027 + i * 0.018, l = [0.05, 0.062, 0.058, 0.044][i]!;
        b.bar([[x, -0.078, 0.004], [x, -0.078 - l * 0.55, 0.012], [x * 0.9, -0.078 - l * 0.9, 0.032]], (k) => 0.0098 - k * 0.0022, 'skin', h, 6);
      }
      b.bar([[-0.026 * side, -0.02, 0.006], [-0.045 * side, -0.05, 0.02], [-0.043 * side, -0.082, 0.032]], (k) => 0.012 - k * 0.003, 'skin', h, 6);
    }
  }

  // ---------- head: origin at the base of the neck ----------
  const cy = 0.178, long = 1 + ((seed >>> 2) % 5) * 0.012;
  const cols = fine ? 40 : 20, rows = fine ? 30 : 14;
  /** Skin at angle `th` round the head and `ph` down from the crown; `grow` pushes it outwards. */
  const skull = (th: number, ph: number, grow = 0): V3 => {
    const h = Math.cos(ph); // 1 at the crown, -1 under the chin
    let r = Math.sin(ph);
    if (h < 0) r = Math.max(0, r) ** (0.82); // fuller below the cheekbones
    const jaw = 1 - 0.2 * st(-h, 0.15, 0.95), front = Math.max(0, Math.cos(th));
    let x = Math.sin(th) * r * (0.088 + grow) * jaw * (1 + 0.05 * gauss(h - 0.35, 0.4));
    let z = Math.cos(th) * r * ((Math.cos(th) > 0 ? 0.1 : 0.106 * (1 - 0.22 * st(-h, 0.2, 0.9))) + grow);
    let y = cy + h * (0.132 * long + grow);
    if (grow === 0) {
      const c = front ** 3;
      z += c * r * (0.007 * gauss(h - 0.3, 0.14) - 0.011 * gauss(h - 0.12, 0.1) * gauss(Math.abs(x) - 0.034, 0.018) * 1.3 + 0.006 * gauss(h + 0.42, 0.13) * gauss(x, 0.035) + 0.013 * st(-h, 0.6, 0.86) * gauss(x, 0.04));
      z += gauss(x, 0.0115 + 0.007 * st(-h, -0.1, 0.22)) * (Math.cos(th) > 0 ? 1 : 0) * (0.03 * st(-h, -0.3, 0.16) * (1 - st(-h, 0.16, 0.27)));
      x += Math.sign(x) * 0.004 * gauss(h + 0.05, 0.16) * gauss(z - 0.055, 0.04); // cheekbones
      if (h < -0.75) y += front * 0.004;
    }
    return [x, y, z];
  };
  const face: V3[] = [], tri: number[] = [], fuv: [number, number][] = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    face.push(skull((j / cols - 0.5) * Math.PI * 2, (i / rows) * Math.PI)); // seam at the back
    fuv.push(HEAD(j / cols, 1 - i / rows));
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * (cols + 1) + j, c = a + cols + 1; tri.push(a, c, a + 1, a + 1, c, c + 1); }
  b.part(face, tri, face.map(() => 'printed'), B.head, { uv: fuv });
  for (const side of [1, -1]) if (kit !== 'batter') b.ball([side * 0.089, cy + 0.004, -0.006], [0.011, 0.031, 0.019], 'skin', B.head, 8);

  const R = 0.108;
  if (kit === 'batter') {
    const shell = (u: number, v: number, r: number): V3 => {
      const th = (u - 0.5) * Math.PI * 2, f = Math.max(0, Math.cos(th));
      const end = 0.63 - 0.2 * st(f, 0.1, 0.62) ; // cut away in front of the face, down over the ears
      const ph = Math.max(0.02, v) * Math.PI * end;
      return [Math.sin(th) * Math.sin(ph) * r * 0.99, cy + 0.022 + Math.cos(ph) * r * 1.12, Math.cos(th) * Math.sin(ph) * r * 1.13 - 0.004];
    };
    b.sheet((u, v) => shell(u, v, R + 0.008), (u, v) => shell(u, v, R - 0.004), fine ? 30 : 20, fine ? 14 : 9, (_, v) => (v > 0.95 ? 'dark' : 'helmet'), B.head);
    b.ball([0, cy + 0.098, 0.106], [0.016, 0.018, 0.006], 'accent', B.head, 8);
    // peak
    b.sheet((u, v) => { const a = (u - 0.5) * 1.9; return [Math.sin(a) * (0.108 + v * 0.01), cy + 0.064 - v * 0.012 - a * a * 0.008, Math.cos(a) * (0.112 + v * 0.055) - 0.002]; }, (u, v) => { const a = (u - 0.5) * 1.9; return [Math.sin(a) * (0.108 + v * 0.01), cy + 0.056 - v * 0.012 - a * a * 0.008, Math.cos(a) * (0.112 + v * 0.053) - 0.002]; }, 12, 3, () => 'helmet', B.head);
    // grille
    const arc = (y: number, r: number, w: number): V3[] => Array.from({ length: 11 }, (_, i): V3 => { const a = (i / 10 - 0.5) * 2 * w; return [Math.sin(a) * (r - 0.022), y, Math.cos(a) * r + 0.004]; });
    for (const [y, r] of [[0.018, 0.146], [-0.012, 0.149], [-0.044, 0.147], [-0.078, 0.138]] as const) b.bar(arc(cy + y, r, 1.25), 0.0036, 'steel', B.head, 5);
    for (const x of [-0.052, 0.052]) b.bar([[x, cy + 0.02, 0.139], [x, cy - 0.03, 0.143], [x, cy - 0.078, 0.131]], 0.0036, 'steel', B.head, 5);
  } else if (kit === 'bare') {
    // Hair follows the skull down to a hairline: high over the forehead, in front of the ears, low at the nape.
    const style = (seed >>> 5) % 4, thick = [0.005, 0.011, 0.016, 0.009][style]!, side = seed % 2 ? 1 : -1;
    const line = (th: number) => { const a = Math.abs(th), h = a < 0.62 ? 0.7 - a * a * 0.18 : a < 1.25 ? 0.63 - st(a, 0.62, 1.05) * 0.6 : 0.03 - st(a, 1.55, 2.2) * 0.5; return Math.acos(h); };
    const lock = (u: number, v: number, out: number): V3 => {
      const th = (u - 0.5) * Math.PI * 2, front = Math.max(0, Math.cos(th));
      const edge = 1 - st(v, 0.8, 1) * 0.92, comb = 1 + 0.16 * Math.sin(th * 13 + v * 5 + seed) + 0.1 * Math.sin(th * 29);
      const quiff = style === 2 ? 0.02 * front ** 2 * gauss(v - 0.72, 0.3) : style === 1 ? 0.012 * gauss(th - side * 0.5, 0.7) * gauss(v - 0.6, 0.35) : 0;
      return skull(th, Math.max(0.03, v) * line(th), 0.0012 + out * (thick * comb + quiff) * edge);
    };
    b.sheet((u, v) => lock(u, v, 1), (u, v) => lock(u, v, 0), fine ? 56 : 28, fine ? 16 : 9, () => 'hair', B.head);
  } else if (umpire || (kit === 'fielder' && seed % 4 === 1)) {
    // broad-brimmed hat
    const s: Slot = umpire ? 'white' : 'helmet';
    b.loft([{ y: cy + 0.142, rx: 0.055, rz: 0.062, sq: 2.4 }, { y: cy + 0.136, rx: 0.088, rz: 0.098, sq: 2.3 }, { y: cy + 0.09, rx: 0.1, rz: 0.113 }, { y: cy + 0.066, rx: 0.103, rz: 0.117 }, { y: cy + 0.066, rx: 0.1035, rz: 0.1175, slot: umpire ? 'dark' : 'accent' }, { y: cy + 0.048, rx: 0.105, rz: 0.119, slot: umpire ? 'dark' : 'accent' }, { y: cy + 0.046, rx: 0.106, rz: 0.12 }, { y: cy + 0.034, rx: 0.178, rz: 0.186 }, { y: cy + 0.03, rx: 0.176, rz: 0.184 }, { y: cy + 0.038, rx: 0.1, rz: 0.114 }], N, s, B.head, { caps: false, bulge: (t, y) => (y < cy + 0.036 ? Math.cos(t * 2) * 0.03 : 0) });
    b.ball([0, cy + 0.128, 0], [0.085, 0.017, 0.095], s, B.head, n);
  } else {
    // cap over short hair
    const th = 0.5;
    b.ball([0, cy + 0.042, -0.006], [0.1, 0.102, 0.115], 'helmet', B.head, N, { from: 0, to: th - 0.03 });
    b.loft([{ y: cy + 0.062, rx: 0.1005, rz: 0.1155, z: -0.006 }, { y: cy + 0.048, rx: 0.1012, rz: 0.1162, z: -0.006 }], N, 'accent', B.head, { caps: false });
    b.ball([0, cy + 0.143, -0.004], [0.009, 0.006, 0.009], 'accent', B.head, 7);
    b.sheet((u, v) => { const a = (u - 0.5) * 2.1; return [Math.sin(a) * (0.099 - v * 0.012), cy + 0.061 - v * 0.012 - a * a * (0.004 + v * 0.009), Math.cos(a) * (0.108 + v * 0.078)]; }, (u, v) => { const a = (u - 0.5) * 2.1; return [Math.sin(a) * (0.099 - v * 0.012), cy + 0.055 - v * 0.012 - a * a * (0.004 + v * 0.009), Math.cos(a) * (0.108 + v * 0.077)]; }, 12, 4, () => 'helmet', B.head);
  }

  if (kit === 'batter') {
    // Bat runs along -y from the top hand, face towards +z.
    b.loft([{ y: 0.105, rx: 0.0165, rz: 0.018 }, { y: 0.098, rx: 0.0185, rz: 0.02 }, { y: 0.085, rx: 0.016, rz: 0.018 }, { y: -0.06, rx: 0.0165, rz: 0.0185 }, { y: -0.2, rx: 0.018, rz: 0.019 }, { y: -0.215, rx: 0.018, rz: 0.018 }], n, 'grip', B.bat);
    const cross = (y: number, w: number, spine: number): V3[] => [[-w, y, 0.0], [-w * 0.96, y, 0.017], [0, y, 0.021], [w * 0.96, y, 0.017], [w, y, 0.0], [w * 0.98, y, -0.012], [w * 0.3, y, -spine], [0, y, -spine - 0.004], [-w * 0.3, y, -spine], [-w * 0.98, y, -0.012]];
    const cuts: [number, number, number][] = [[-0.2, 0.016, 0.014], [-0.222, 0.036, 0.018], [-0.25, 0.052, 0.022], [-0.29, 0.054, 0.026], [-0.45, 0.054, 0.034], [-0.6, 0.054, 0.044], [-0.69, 0.054, 0.036], [-0.745, 0.05, 0.02], [-0.765, 0.034, 0.012]];
    const pts: V3[] = [], tris: number[] = [], sl: Slot[] = [];
    cuts.forEach(([y, w, s], i) => {
      pts.push(...cross(y, w, s)); for (let j = 0; j < 10; j++) sl.push(j === 0 || j === 4 ? 'batEdge' : 'bat');
      if (i) for (let j = 0; j < 10; j++) { const q = (i - 1) * 10, m = (j + 1) % 10; tris.push(q + j, q + 10 + j, q + m, q + m, q + 10 + j, q + 10 + m); }
    });
    for (let j = 1; j + 1 < 10; j++) { tris.push(0, j, j + 1); tris.push(80, 80 + j + 1, 80 + j); }
    b.part(pts, tris, sl, B.bat);
    // stickers on the face and the back
    b.sheet((u, v) => [(u - 0.5) * 0.098, -0.31 - v * 0.12, 0.0222 - (u - 0.5) ** 2 * 0.012], (u, v) => [(u - 0.5) * 0.098, -0.31 - v * 0.12, 0.018 - (u - 0.5) ** 2 * 0.012], 4, 6, (_, v) => (v > 0.4 && v < 0.6 ? 'dark' : 'accent'), B.bat);
    b.sheet((u, v) => [(0.5 - u) * 0.05, -0.3 - v * 0.2, -0.0345 - v * 0.012], (u, v) => [(0.5 - u) * 0.05, -0.3 - v * 0.2, -0.026 - v * 0.012], 2, 6, () => 'accent', B.bat);
  }
  return b.build();
}

export function paint(built: Built, palette: Record<Slot, string>): void {
  const attr = built.geometry.getAttribute('color') as BufferAttribute;
  const colors = built.names.map((s) => new Color(palette[s]));
  for (let i = 0; i < built.slots.length; i++) { const c = colors[built.slots[i]!]!; attr.setXYZ(i, c.r, c.g, c.b); }
  attr.needsUpdate = true;
}
