import { Color, DoubleSide, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../field';

const MAX = 260;
interface P { p: Vector3; v: Vector3; age: number; life: number; size: number; gravity: number; drag: number; spin: number }

/** Confetti, dust and sparks from one small instanced pool. */
export class Particles {
  readonly mesh = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ side: DoubleSide }), MAX);
  private list: (P | null)[] = new Array(MAX).fill(null);
  private next = 0;
  private live = 0;
  private m = new Matrix4();
  private q = new Quaternion();
  private s = new Vector3();
  private axis = new Vector3(0.6, 0.7, 0.4).normalize();

  constructor() {
    const zero = new Matrix4().makeScale(0, 0, 0);
    const white = new Color('#ffffff');
    for (let i = 0; i < MAX; i++) {
      this.mesh.setMatrixAt(i, zero);
      this.mesh.setColorAt(i, white);
    }
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  burst(at: Vec3, colors: string[], n: number, o: { speed: number; up: number; size: number; life: number; gravity: number; spread?: number }) {
    const c = new Color();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * o.speed, spread = o.spread ?? 0;
      const id = this.next++ % MAX;
      if (!this.list[id]) this.live++;
      this.list[id] = {
        p: new Vector3(at[0] + (Math.random() - 0.5) * spread, at[1], at[2] + (Math.random() - 0.5) * spread),
        v: new Vector3(Math.cos(a) * r, o.up * (0.4 + Math.random()), Math.sin(a) * r),
        age: 0, life: o.life * (0.6 + Math.random() * 0.6), size: o.size * (0.6 + Math.random() * 0.8), gravity: o.gravity, drag: 1.4, spin: Math.random() * 14 - 7,
      };
      this.mesh.setColorAt(id, c.set(colors[i % colors.length]!));
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
  }

  clear() {
    this.list.fill(null);
    this.live = 0;
    this.mesh.visible = false;
    const zero = this.m.makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number) {
    if (!this.live) { this.mesh.visible = false; return; }
    this.list.forEach((p, i) => {
      if (!p) return;
      p.age += dt;
      if (p.age > p.life) {
        this.list[i] = null;
        this.live--;
        this.mesh.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        return;
      }
      p.v.y -= p.gravity * dt;
      p.v.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.p.addScaledVector(p.v, dt);
      if (p.p.y < 0.03) p.p.y = 0.03;
      const k = p.size * Math.min(1, (p.life - p.age) * 3);
      this.m.compose(p.p, this.q.setFromAxisAngle(this.axis, p.age * p.spin), this.s.setScalar(k));
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
