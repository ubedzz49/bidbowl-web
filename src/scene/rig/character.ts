import { Bone, Euler, Matrix4, MeshLambertMaterial, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { CHAR_SCALE, type Vec3 } from '../field';
import type { TeamLook } from '../types';
import type { Pose } from './pose';
import { B, BONE_COUNT, HIP_X, LEN, SHOULDER, buildCharacter, paint, type Built, type Kit, type Slot } from './model';

const SKINS = ['#f1c9a0', '#dba57a', '#c08256', '#9a6240', '#72462f', '#e8b78c'];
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
  readonly material = new MeshLambertMaterial({ vertexColors: true });

  constructor(readonly kit: Kit, seed: number) {
    this.seed = seed;
    this.number = 1 + (seed % 98);
    this.built = buildCharacter({ kit, number: this.number, seed });
    this.mesh = new SkinnedMesh(this.built.geometry, this.material);
    for (let i = 0; i < BONE_COUNT; i++) {
      const bone = new Bone();
      this.bones.push(bone);
      this.mesh.add(bone);
    }
    this.mesh.bind(new Skeleton(this.bones, this.bones.map(() => new Matrix4())), new Matrix4());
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
  setIdentity(seed: number) {
    if (seed === this.seed) return;
    this.seed = seed;
    this.number = 1 + (seed % 98);
    this.built.geometry.dispose();
    this.built = buildCharacter({ kit: this.kit, number: this.number, seed });
    this.mesh.geometry = this.built.geometry;
    this.repaint();
  }

  private repaint() {
    const umpire = this.kit === 'umpire';
    const palette: Record<Slot, string> = {
      shirt: umpire ? '#d9534a' : this.look.color,
      accent: umpire ? '#7a1f1b' : this.look.accent,
      trousers: umpire ? '#23262d' : shade(this.look.color, 0.62),
      skin: SKINS[this.seed % SKINS.length]!,
      helmet: shade(this.look.color, 0.8),
      pad: '#f4f1e8', glove: this.kit === 'keeper' ? '#e8ae3c' : '#f4f1e8', shoe: '#f6f4ee', bat: '#e3b878', grip: '#26333a', dark: '#1b1d22', white: '#fbf8ef',
      hair: HAIR[(this.seed >> 3) % HAIR.length]!, mouth: '#7c2f28',
    };
    paint(this.built, palette);
  }

  place(pos: Vec3, yaw: number) {
    this.mesh.position.set(pos[0], pos[1], pos[2]);
    this.mesh.rotation.y = yaw;
  }

  get position(): Vec3 { return [this.mesh.position.x, this.mesh.position.y, this.mesh.position.z]; }

  /** World position of a point given in this character's space. */
  toWorld(p: Vec3): Vec3 {
    s.a.set(p[0], p[1], p[2]).multiplyScalar(CHAR_SCALE).applyAxisAngle(s.y.set(0, 1, 0), this.mesh.rotation.y).add(this.mesh.position);
    return [s.a.x, s.a.y, s.a.z];
  }

  apply(p: Pose) {
    const bone = (i: number) => this.bones[i]!;
    const holdsBat = this.kit === 'batter';
    const torsoQ = s.q.setFromEuler(s.e1.set(p.lean, p.yaw, p.roll, 'YXZ'));
    const pelvisQ = s.q2.setFromEuler(s.e1.set(p.lean * 0.35, p.yaw * 0.5, p.roll * 0.5, 'YXZ'));
    const hip = s.hip.set(...p.hip);

    const handL = s.tl, handR = s.tr;
    const batDir = s.d.set(...p.bat).normalize();
    if (holdsBat) {
      // Left hand on top, right hand just below it on the handle.
      handL.set(...p.grip);
      handR.set(...p.grip).addScaledVector(batDir, 0.11);
      // Lean the body into the reach so the gloves never leave the handle.
      for (let i = 0; i < 3; i++) {
        for (const [side, hand] of [[1, handL], [-1, handR]] as const) {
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
    head.position.set(0, 0.62, 0).applyQuaternion(torsoQ).add(hip);
    // Head stays fairly level whatever the torso does.
    head.quaternion.setFromEuler(s.e1.set(p.lean * 0.3 - p.headPitch, p.headYaw, p.roll * 0.3, 'YXZ'));

    for (const [side, hand, ui, fi, hi] of [[1, handL, B.uarmL, B.farmL, B.handL], [-1, handR, B.uarmR, B.farmR, B.handR]] as const) {
      const root = s.a.set(side * SHOULDER.x, SHOULDER.y, 0).applyQuaternion(torsoQ).add(hip);
      const raised = hand.y > root.y;
      const pole = s.e.set(side * 1, raised ? 0.1 : -0.7, -0.55).applyQuaternion(torsoQ);
      const end = this.limb(root, hand, LEN.uarm, LEN.farm, pole, ui, fi);
      bone(hi).position.copy(end);
      bone(hi).quaternion.copy(bone(fi).quaternion);
    }

    for (const [side, foot, fy, ti, si, fi] of [[1, p.footL, p.footYawL, B.thighL, B.shinL, B.footL], [-1, p.footR, p.footYawR, B.thighR, B.shinR, B.footR]] as const) {
      const root = s.a.set(side * HIP_X, -0.02, 0).applyQuaternion(pelvisQ).add(hip);
      const ankle = s.c.set(foot[0], foot[1] + 0.09, foot[2]);
      const pole = s.e.set(Math.sin(fy) + side * 0.12, 0.05, Math.cos(fy));
      const end = this.limb(root, ankle, LEN.thigh, LEN.shin, pole, ti, si);
      bone(fi).position.copy(end);
      bone(fi).rotation.set(0, fy, 0);
    }

    if (holdsBat) {
      const bat = bone(B.bat);
      bat.position.copy(handL);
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
    this.material.dispose();
    this.mesh.skeleton.dispose();
  }
}

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();

export function shade(hex: string, k: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (!Number.isFinite(n)) return hex;
  const c = (x: number) => Math.round(Math.min(255, x * k)).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}
