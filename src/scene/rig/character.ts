import { Bone, Euler, Matrix4, MeshStandardMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { CHAR_SCALE, type Vec3 } from '../field';
import type { TeamLook } from '../types';
import type { Pose } from './pose';
import { Settle } from './settle';
import { deep, light, mix, personTexture } from './cloth';
import { B, BIND, BONE_COUNT, HIP_X, LEN, NECK, SHOULDER, buildCharacter, paint, type Built, type Kit, type Slot } from './model';

const SKINS = ['#dba57f', '#c98d62', '#b3754a', '#94593a', '#6b4029', '#d09a72'];
const HAIR = ['#1d1512', '#2e1f16', '#4a2f1d', '#141414'];

const DOWN = new Vector3(0, -1, 0);
const v = () => new Vector3();
const s = { a: v(), b: v(), c: v(), d: v(), e: v(), hip: v(), tl: v(), tr: v(), x: v(), y: v(), z: v(), q: new Quaternion(), q2: new Quaternion(), e1: new Euler(), m: new Matrix4() };

export class Character {
  readonly mesh: SkinnedMesh;
  private bones: Bone[] = [];
  private built: Built;
  private look: TeamLook = { color: '#2F8557', accent: '#FBF1DC' };
  private number: number;
  private seed: number;
  private label = '';
  /** what the eyes follow, in world space, and how much (0..1) */
  gaze: { at: Vec3; k: number } | null = null;
  readonly material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });

  constructor(readonly kit: Kit, seed: number, private fine = true) {
    this.seed = seed;
    this.number = 1 + (seed % 98);
    this.built = buildCharacter({ kit, seed, fine });
    this.mesh = new SkinnedMesh(this.built.geometry, this.material);
    for (let i = 0; i < BONE_COUNT; i++) {
      const bone = new Bone();
      this.bones.push(bone);
      this.mesh.add(bone);
    }
    this.mesh.bind(new Skeleton(this.bones, BIND.map(([x, y, z]) => new Matrix4().makeTranslation(-x, -y, -z))), new Matrix4());
    this.mesh.scale.setScalar(CHAR_SCALE);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    if (kit !== 'batter') this.bones[B.bat]!.scale.setScalar(0);
    this.repaint();
  }

  setLook(look: TeamLook) {
    this.look = look;
    this.repaint();
  }

  /** New player in the same actor: new number and face. */
  setIdentity(seed: number, label = '') {
    if (seed === this.seed && label === this.label) return;
    this.label = label;
    this.seed = seed;
    this.number = 1 + (seed % 98);
    this.built.geometry.dispose();
    this.built = buildCharacter({ kit: this.kit, seed, fine: this.fine });
    this.mesh.geometry = this.built.geometry;
    this.repaint();
  }

  private repaint() {
    const umpire = this.kit === 'umpire';
    const shirt = umpire ? '#b9d3e6' : this.look.color, accent = umpire ? '#23262d' : this.look.accent;
    const skin = SKINS[this.seed % SKINS.length]!, hair = HAIR[(this.seed >>> 3) % HAIR.length]!;
    const palette: Record<Slot, string> = {
      printed: '#ffffff', shirt, accent, skin, hair,
      trousers: umpire ? '#1f232b' : deep(shirt, light(shirt) > 0.45 ? 0.9 : 0.82), piping: accent,
      helmet: light(shirt) > 0.45 && light(accent) < 0.35 ? accent : deep(shirt, 0.78), pad: '#f3f0e6', padEdge: light(shirt) > 0.7 ? '#d8d2c0' : mix(shirt, '#ffffff', 0.12),
      glove: this.kit === 'keeper' ? '#e8ae3c' : '#f5f2ea', shoe: '#f7f7f5', sole: '#3a3f48', bat: '#dcb67c', batEdge: '#c79b5e', grip: mix(shirt, '#101010', 0.55), dark: '#1b1d22', steel: '#c9ced6', white: '#f6f3ea',
    };
    this.material.map?.dispose();
    this.material.map = personTexture({ shirt, accent, skin, hair, name: this.label || '', number: this.number, seed: this.seed, umpire, fine: this.fine });
    this.material.needsUpdate = true;
    paint(this.built, palette);
  }

  private settle = new Settle();
  private wanted: Pose | null = null;
  private stand: { pos: Vec3; yaw: number } = { pos: [0, 0, 0], yaw: 0 };
  private head = { yaw: 0, pitch: 0, set: false };

  /** Where to stand; takes effect in `step`. */
  place(pos: Vec3, yaw: number) { this.stand = { pos, yaw }; }

  /** What to do; takes effect in `step`. */
  apply(p: Pose) { this.wanted = p; }

  /** Moves the body to what was asked for, easing across any sudden change of action. `smooth` off jumps straight there. */
  step(dt: number, smooth = true) {
    if (!this.wanted) return;
    const now = this.settle.step({ pos: this.stand.pos, yaw: this.stand.yaw, pose: this.wanted }, dt, smooth);
    this.mesh.position.set(now.pos[0], now.pos[1], now.pos[2]);
    this.mesh.rotation.y = now.yaw;
    this.solve(now.pose, now.cut ? 1 : 1 - Math.exp(-dt * 16));
  }

  get position(): Vec3 { return [this.mesh.position.x, this.mesh.position.y, this.mesh.position.z]; }

  /** World position of a point given in this character's space. */
  toWorld(p: Vec3): Vec3 {
    s.a.set(p[0], p[1], p[2]).multiplyScalar(CHAR_SCALE).applyAxisAngle(s.y.set(0, 1, 0), this.mesh.rotation.y).add(this.mesh.position);
    return [s.a.x, s.a.y, s.a.z];
  }

  private solve(p: Pose, turnHead: number) {
    const bone = (i: number) => this.bones[i]!;
    const holdsBat = this.kit === 'batter';
    const torsoQ = s.q.setFromEuler(s.e1.set(p.lean, p.yaw, p.roll, 'YXZ'));
    const pelvisQ = s.q2.setFromEuler(s.e1.set(p.lean * 0.35, p.yaw * 0.5 + p.twist, p.roll * 0.5, 'YXZ'));
    const hip = s.hip.set(...p.hip);

    const handL = s.tl, handR = s.tr;
    const batDir = s.d.set(...p.bat).normalize();
    if (holdsBat) {
      // Left hand on top, right hand just below it on the handle.
      handL.set(...p.grip);
      handR.set(...p.grip).addScaledVector(batDir, 0.11);
      if (p.free > 0) handL.lerp(s.b.set(...p.handL), p.free);
      // Lean the body into the reach so the gloves never leave the handle.
      for (let i = 0; i < 3; i++) {
        for (const [side, hand] of [[1, handL], [-1, handR]] as const) {
          if (side > 0 && p.free > 0.5) continue;
          s.a.set(side * SHOULDER.x, SHOULDER.y, 0).applyQuaternion(torsoQ).add(hip);
          const excess = s.a.distanceTo(hand) - (LEN.uarm + LEN.farm) * 0.985;
          if (excess > 0) hip.addScaledVector(s.b.copy(hand).sub(s.a).normalize(), excess * 0.8);
        }
      }
      hip.y = Math.max(0.45, Math.min(0.9, hip.y));
    } else {
      handL.set(...p.handL);
      handR.set(...p.handR);
    }

    bone(B.torso).position.copy(hip);
    bone(B.torso).quaternion.copy(torsoQ);
    bone(B.pelvis).position.copy(hip);
    bone(B.pelvis).quaternion.copy(pelvisQ);

    const head = bone(B.head);
    head.position.set(0, NECK, 0).applyQuaternion(torsoQ).add(hip);
    // Head stays fairly level whatever the torso does.
    let hy = p.headYaw, hp = p.headPitch;
    if (this.gaze && this.gaze.k > 0) {
      const at = s.a.set(...this.gaze.at).sub(this.mesh.position).applyAxisAngle(s.y.set(0, 1, 0), -this.mesh.rotation.y).divideScalar(CHAR_SCALE);
      at.sub(s.b.copy(head.position).setY(head.position.y + 0.19));
      const flat = Math.hypot(at.x, at.z), turn = Math.atan2(at.x, at.z) - p.yaw;
      const around = Math.atan2(Math.sin(turn), Math.cos(turn));
      hy += (p.yaw + Math.max(-1.25, Math.min(1.25, around)) - hy) * this.gaze.k;
      hp += (Math.max(-0.6, Math.min(0.75, Math.atan2(at.y, flat))) - hp) * this.gaze.k;
    }
    const k = this.head.set ? turnHead : 1;
    hy = this.head.yaw += (hy - this.head.yaw) * k;
    hp = this.head.pitch += (hp - this.head.pitch) * k;
    this.head.set = true;
    head.quaternion.setFromEuler(s.e1.set(p.lean * 0.2 - hp, hy, p.roll * 0.3, 'YXZ'));

    for (const [side, hand, ui, fi, hi] of [[1, handL, B.uarmL, B.farmL, B.handL], [-1, handR, B.uarmR, B.farmR, B.handR]] as const) {
      const root = s.a.set(side * SHOULDER.x, SHOULDER.y, 0).applyQuaternion(torsoQ).add(hip);
      const raised = hand.y > root.y;
      const pole = s.e.set(side * (0.12 + p.flare * 0.95), raised ? 0.1 : -0.7, -1 + p.flare * 0.5).applyQuaternion(torsoQ);
      const end = this.limb(root, hand, LEN.uarm, LEN.farm, pole, ui, fi);
      bone(hi).position.copy(end);
      bone(hi).quaternion.copy(bone(fi).quaternion);
      if (holdsBat && (side < 0 || p.free < 0.5)) {
        // fist closed round the handle, knuckles pointing away from the wrist
        const y = v1.copy(batDir).negate();
        const z = v2.set(0, -1, 0).applyQuaternion(bone(fi).quaternion);
        z.addScaledVector(y, -z.dot(y));
        if (z.lengthSq() > 1e-3) bone(hi).quaternion.setFromRotationMatrix(s.m.makeBasis(v3.crossVectors(y, z.normalize()), y, z));
      }
    }

    for (const [side, foot, fy, fp, ti, si, fi] of [[1, p.footL, p.footYawL, p.footPitchL, B.thighL, B.shinL, B.footL], [-1, p.footR, p.footYawR, p.footPitchR, B.thighR, B.shinR, B.footR]] as const) {
      const root = s.a.set(side * HIP_X, -0.02, 0).applyQuaternion(pelvisQ).add(hip);
      // rolls over the ball of the foot with the heel up, and over the heel with the toes up
      const pivot = fp > 0 ? 0.115 : -0.05, cp = Math.cos(fp), sp = Math.sin(fp);
      const up = 0.09 * cp + pivot * sp, fwd = pivot - (pivot * cp - 0.09 * sp);
      const ankle = s.c.set(foot[0] + Math.sin(fy) * fwd, foot[1] + up, foot[2] + Math.cos(fy) * fwd);
      const pole = s.e.set(Math.sin(fy) + side * 0.12, 0.05, Math.cos(fy));
      const end = this.limb(root, ankle, LEN.thigh, LEN.shin, pole, ti, si);
      bone(fi).position.copy(end);
      bone(fi).quaternion.setFromEuler(s.e1.set(fp, fy, 0, 'YXZ'));
    }

    if (holdsBat) {
      const bat = bone(B.bat);
      bat.position.set(...p.grip);
      // Turn the face of the blade towards the bowler as far as the bat's angle allows.
      const y = s.y.copy(batDir).negate();
      const z = s.z.set(1, 0, 0.15).addScaledVector(y, -s.z.set(1, 0, 0.15).dot(y));
      if (z.lengthSq() < 1e-4) z.set(0, 0, 1);
      z.normalize();
      bat.quaternion.setFromRotationMatrix(s.m.makeBasis(s.x.crossVectors(y, z), y, z));
    }
  }

  private limb(root: Vector3, target: Vector3, l1: number, l2: number, pole: Vector3, upper: number, lower: number): Vector3 {
    const dir = s.x.copy(target).sub(root);
    let d = dir.length();
    if (d < 1e-4) { dir.set(0, -1, 0); d = 1e-4; }
    dir.divideScalar(d);
    d = Math.min(l1 + l2 - 0.001, Math.max(Math.abs(l1 - l2) + 0.02, d));
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const n = s.y.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (n.lengthSq() < 1e-6) n.set(1, 0, 0).addScaledVector(dir, -dir.x);
    n.normalize();
    const mid = s.b.copy(root).addScaledVector(dir, along).addScaledVector(n, out);
    const end = dir.multiplyScalar(d).add(root);
    this.segment(upper, root, mid, pole);
    this.segment(lower, mid, end, pole);
    return s.c.copy(end);
  }

  /** Points a bone's -y from `from` to `to`, with its +z as close to `forward` as it can. */
  private segment(i: number, from: Vector3, to: Vector3, forward: Vector3) {
    const b = this.bones[i]!;
    b.position.copy(from);
    const y = v1.copy(from).sub(to).normalize();
    const z = v2.copy(forward).addScaledVector(y, -forward.dot(y));
    if (z.lengthSq() < 1e-6) { b.quaternion.setFromUnitVectors(DOWN, v3.copy(y).negate()); return; }
    z.normalize();
    b.quaternion.setFromRotationMatrix(s.m.makeBasis(v3.crossVectors(y, z), y, z));
  }

  dispose() {
    this.built.geometry.dispose();
    this.material.map?.dispose();
    this.material.dispose();
    this.mesh.skeleton.dispose();
  }
}

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();

