import { CylinderGeometry, Group, Mesh, MeshLambertMaterial } from 'three';
import { CHAR_SCALE, PITCH_HALF } from '../field';

const H = 0.71 * CHAR_SCALE;
const GAP = 0.135 * CHAR_SCALE;

interface Loose { mesh: Mesh; home: [number, number, number]; v: [number, number, number]; spin: [number, number, number] }

export class Wicket {
  readonly group = new Group();
  private stumps: Mesh[] = [];
  private bails: Loose[] = [];

  constructor(readonly end: 'striker' | 'bowler') {
    const wood = new MeshLambertMaterial({ color: '#f5d9a0', emissive: '#2a1c08' });
    const band = new MeshLambertMaterial({ color: '#c5352c' });
    const geo = new CylinderGeometry(0.032, 0.032, H, 8).translate(0, H / 2, 0);
    const ring = new CylinderGeometry(0.035, 0.035, 0.09, 8);
    for (let i = -1; i <= 1; i++) {
      const s = new Mesh(geo, wood);
      const r = new Mesh(ring, band);
      r.position.y = H * 0.78;
      s.add(r);
      s.position.x = i * GAP;
      s.castShadow = true;
      this.stumps.push(s);
      this.group.add(s);
    }
    const bail = new CylinderGeometry(0.022, 0.022, GAP, 6).rotateZ(Math.PI / 2);
    const out = end === 'striker' ? -1 : 1;
    for (const i of [-1, 1]) {
      const mesh = new Mesh(bail, wood);
      this.bails.push({ mesh, home: [(i * GAP) / 2, H + 0.02, 0], v: [i * 1.1, 3.6 + i * 0.5, out * (1.4 - i * 0.6)], spin: [9, 4 * i, 12 * i] });
      this.group.add(mesh);
    }
    this.group.position.z = out * PITCH_HALF;
    this.reset();
  }

  reset() { this.pose(-1); }

  /** `t` seconds since the wicket was broken; negative means intact. */
  pose(t: number) {
    const out = this.end === 'striker' ? -1 : 1;
    const fall = t < 0 ? 0 : Math.min(1, t * 3.2);
    this.stumps.forEach((s, i) => {
      const k = [0.25, 1, 0.55][i]!;
      s.rotation.set(out * fall * k * 1.15, 0, (i - 1) * fall * k * 0.45);
      s.position.z = out * fall * k * 0.12;
    });
    for (const b of this.bails) {
      const u = Math.max(0, t);
      const y = Math.max(0.03, b.home[1] + b.v[1] * u - 4.9 * u * u);
      const air = t < 0 ? 0 : Math.min(u, (b.v[1] + Math.sqrt(b.v[1] ** 2 + 19.6 * b.home[1])) / 9.8);
      b.mesh.position.set(b.home[0] + b.v[0] * air, t < 0 ? b.home[1] : y, b.v[2] * air);
      b.mesh.rotation.set(b.spin[0] * air, b.spin[1] * air, b.spin[2] * air);
    }
  }
}
