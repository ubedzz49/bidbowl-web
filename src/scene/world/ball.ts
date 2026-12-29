import { AdditiveBlending, BufferAttribute, BufferGeometry, CircleGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { Vec3 } from '../field';

const TRAIL = 22;

export class BallView {
  readonly group = new Group();
  private ball = new Group();
  private shadow: Mesh;
  private trail: Mesh;
  private positions = new Float32Array(TRAIL * 2 * 3);
  private colors = new Float32Array(TRAIL * 2 * 3);
  private points: Vector3[] = [];

  constructor() {
    const core = new Mesh(new SphereGeometry(0.095, 12, 10), new MeshLambertMaterial({ color: '#fffdf4', emissive: '#8a8478' }));
    const seam = new Mesh(new TorusGeometry(0.096, 0.012, 4, 16), new MeshBasicMaterial({ color: '#c5352c' }));
    core.castShadow = true;
    this.ball.add(core, seam);
    this.shadow = new Mesh(new CircleGeometry(0.14, 12).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.4, depthWrite: false }));
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new BufferAttribute(this.colors, 3));
    const index: number[] = [];
    for (let i = 0; i < TRAIL - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(index);
    this.trail = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.trail.frustumCulled = false;
    this.group.add(this.ball, this.shadow, this.trail);
    this.hide();
  }

  hide() {
    this.group.visible = false;
    this.points.length = 0;
  }

  /** `history` is the ball's recent path, newest first. */
  update(pos: Vec3, history: Vec3[], camera: Vector3, dt: number) {
    this.group.visible = true;
    this.ball.position.set(...pos);
    this.ball.rotation.x -= dt * 22;
    // Grows with distance so it never turns into a single pixel.
    const k = Math.max(1, camera.distanceTo(this.ball.position) / 19);
    this.ball.scale.setScalar(k);
    this.shadow.position.set(pos[0], 0.026, pos[2]);
    this.shadow.scale.setScalar(k / (1 + pos[1] * 0.12));

    const dir = new Vector3(), side = new Vector3(), view = new Vector3();
    for (let i = 0; i < TRAIL; i++) {
      const p = history[Math.min(i, history.length - 1)] ?? pos;
      const q = history[Math.min(i + 1, history.length - 1)] ?? pos;
      dir.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      view.set(camera.x - p[0], camera.y - p[1], camera.z - p[2]);
      side.crossVectors(dir, view).normalize().multiplyScalar(0.075 * k * (1 - i / TRAIL));
      this.positions.set([p[0] + side.x, p[1] + side.y, p[2] + side.z, p[0] - side.x, p[1] - side.y, p[2] - side.z], i * 6);
      const a = 0.5 * (1 - i / TRAIL) ** 1.5;
      this.colors.set([a, a * 0.55, a * 0.3, a, a * 0.55, a * 0.3], i * 6);
    }
    this.trail.geometry.getAttribute('position').needsUpdate = true;
    this.trail.geometry.getAttribute('color').needsUpdate = true;
  }
}
