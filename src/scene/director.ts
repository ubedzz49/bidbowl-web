import { DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { BallResult } from '@bidbowl/engine';
import { BATTER_POS, BOUNDARY, BOWLER_CREASE, BOWLER_X, CHAR_SCALE, FIELDERS, NON_STRIKER_POS, PITCH_HALF, RUNUP_START, UMPIRE_POS, keeperHome, type Vec3 } from './field';
import { clamp, dist2d, hash, lerp, mix, smooth, span } from './math';
import type { Framing } from './camera';
import { sampleBall } from './paths';
import type { CameraShot, Move, Timeline, Who } from './timeline';
import { Character } from './rig/character';
import { appealPose, batterRunPose, bowlPose, cheerPose, dejectedPose, fieldPose, idlePose, raisedBatPose, readyPose, restingBat, runPose, signalPose, squatPose } from './rig/actions';
import { battingKeys, stance } from './rig/shots';
import { blend, sampleKeys, type Key, type Pose } from './rig/pose';
import { BallView } from './world/ball';
import { Particles } from './world/particles';
import { Wicket } from './world/stumps';
import { canvasTexture } from './world/textures';
import type { ScenePlayers, TeamLook } from './types';

const UMPIRE_CAM = Math.PI - 0.22;
const faceYaw = (from: Vec3, to: Vec3) => Math.atan2(to[0] - from[0], to[2] - from[2]);
/** The shorter way round from one heading to another. */
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const surname = (name: string) => name.trim().split(/\s+/).pop() ?? '';
const gatherTime = (tRelease: number) => Math.min(0.5, tRelease * 0.45);

/** Soft contact shadow under each pair of feet. */
const softSpot = () => canvasTexture(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});

export interface FrameState { framing: Framing; camSpeed: number; cut: boolean; shot: CameraShot | 'idle' }

/** Turns a timeline plus a clock into poses, ball position and a camera request. */
export class Director {
  readonly group = new Group();
  readonly striker = new Character('batter', 3);
  readonly nonStriker = new Character('batter', 8);
  readonly bowler = new Character('bowler', 17);
  readonly keeper = new Character('keeper', 25);
  readonly fielders = FIELDERS.map((_, i) => new Character('fielder', 31 + i * 7, false));
  readonly umpire = new Character('umpire', 2);
  readonly particles = new Particles();
  private ball = new BallView();
  private wickets = { striker: new Wicket('striker'), bowler: new Wicket('bowler') };
  private blobs: InstancedMesh;
  private style: 'pace' | 'spin' = 'pace';
  private timeline: Timeline | null = null;
  private keys: Key[] = [];
  private result: BallResult | null = null;
  private lastT = -1;
  private cameraIndex = -1;
  private party: { kind: 'four' | 'six' | 'wicket' | 'win'; t: number } | null = null;
  private look: TeamLook = { color: '#e8ae3c', accent: '#10231d' };

  constructor() {
    const all = this.all();
    this.blobs = new InstancedMesh(
      new PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: softSpot(), color: '#000000', transparent: true, opacity: 0.5, depthWrite: false }),
      all.length,
    );
    this.blobs.instanceMatrix.setUsage(DynamicDrawUsage);
    this.blobs.frustumCulled = false;
    this.group.add(...all.map((c) => c.mesh), this.ball.group, this.wickets.striker.group, this.wickets.bowler.group, this.particles.mesh, this.blobs);
  }

  all(): Character[] { return [this.striker, this.nonStriker, this.bowler, this.keeper, ...this.fielders, this.umpire]; }

  setTeams(batting: TeamLook, bowling: TeamLook) {
    this.look = batting;
    for (const c of [this.striker, this.nonStriker]) c.setLook(batting);
    for (const c of [this.bowler, this.keeper, ...this.fielders]) c.setLook(bowling);
  }

  setPlayers(p: ScenePlayers) {
    this.style = p.bowlStyle;
    this.striker.setIdentity(hash(p.striker), surname(p.striker));
    this.nonStriker.setIdentity(hash(p.nonStriker), surname(p.nonStriker));
    this.bowler.setIdentity(hash(p.bowler), surname(p.bowler));
  }

  play(timeline: Timeline, result: BallResult) {
    this.clear();
    this.timeline = timeline;
    this.result = result;
    const c = timeline.contact;
    const local: Vec3 = [(c[2] - BATTER_POS[2]) / CHAR_SCALE, c[1] / CHAR_SCALE, -(c[0] - BATTER_POS[0]) / CHAR_SCALE];
    this.keys = battingKeys(timeline.shot, local, timeline.tRelease, timeline.tContact, timeline.duration);
  }

  clear() {
    this.timeline = null;
    this.result = null;
    for (const c of this.all()) c.mesh.visible = true;
    this.party = null;
    this.lastT = -1;
    this.cameraIndex = -1;
    this.wickets.striker.reset();
    this.wickets.bowler.reset();
    this.particles.clear();
    this.ball.hide();
  }

  celebrate(kind: 'four' | 'six' | 'wicket' | 'win') {
    this.party = { kind, t: 0 };
    const colors = [this.look.color, this.look.accent, '#e8ae3c', '#fbf1dc'];
    const at: Vec3 = kind === 'wicket' ? [0, 2, -PITCH_HALF] : [0, 5.5, -8];
    this.particles.burst(at, kind === 'wicket' ? ['#c5352c', '#fbf1dc', '#e8ae3c'] : colors, kind === 'win' ? 220 : 90, { speed: 6, up: 6, size: 0.22, life: 2.6, gravity: 5, spread: kind === 'win' ? 10 : 2 });
  }

  /** `t` is seconds into the current ball; `clock` is free-running seconds for idle motion. */
  update(t: number, clock: number, dt: number, cameraPos: import('three').Vector3): FrameState {
    const tl = this.timeline;
    if (this.party) {
      this.party.t += dt;
      if (this.party.t > (this.party.kind === 'win' ? 6 : 2.2)) this.party = null;
    }
    const state = tl ? this.frameBall(tl, Math.min(t, tl.duration + 4), clock, cameraPos, dt) : this.frameIdle(clock, dt);
    const slow = tl?.slowmo && t >= tl.slowmo.t0 && t <= tl.slowmo.t1 ? 0.4 : 1;
    this.particles.update(dt * slow);
    this.placeBlobs();
    return state;
  }

  private frameIdle(clock: number, dt: number): FrameState {
    const party = this.party;
    for (const c of this.all()) c.gaze = null;
    const bowlerHome: Vec3 = [BOWLER_X + 0.2, 0, RUNUP_START[this.style]];
    this.striker.place(BATTER_POS, -Math.PI / 2);
    const s = stance();
    const tap = Math.max(0, Math.sin(clock * 3.2)) * 0.05 * (Math.sin(clock * 0.7) > 0 ? 1 : 0);
    this.striker.apply(party && party.kind !== 'wicket' ? raisedBatPose(party.t) : { ...s, grip: [s.grip[0], s.grip[1] + tap, s.grip[2]], hip: [s.hip[0], s.hip[1] + Math.sin(clock * 1.7) * 0.008, s.hip[2]] });
    this.nonStriker.place(NON_STRIKER_POS, Math.PI);
    this.nonStriker.apply(restingBat(idlePose(clock, 0)));
    this.bowler.place(bowlerHome, Math.PI);
    const cheer = party?.kind === 'wicket' || party?.kind === 'win';
    this.bowler.apply(cheer ? cheerPose(clock, 1) : idlePose(clock, 0));
    this.keeper.place(keeperHome(this.style), 0);
    this.keeper.apply(cheer ? cheerPose(clock, 2) : squatPose(clock));
    this.fielders.forEach((f, i) => {
      const home = FIELDERS[i]!;
      f.place(home, faceYaw(home, BATTER_POS));
      f.apply(cheer ? cheerPose(clock, i) : idlePose(clock, i * 2.3));
    });
    this.umpire.place(UMPIRE_POS, Math.PI);
    this.umpire.apply(idlePose(clock, 9));
    this.settleAll(dt);
    this.ball.hide();
    return { framing: this.framing('bowl', null, 0), camSpeed: 2.5, cut: false, shot: 'idle' };
  }

  private frameBall(tl: Timeline, t: number, clock: number, cameraPos: import('three').Vector3, dt: number): FrameState {
    const passed = (x: number) => this.lastT < x && t >= x;
    this.bowlerFrame(tl, t, clock);
    this.batters(tl, t, clock);
    this.fielding(tl, t, clock);
    this.umpireFrame(tl, t, clock);
    this.settleAll(dt);

    if (tl.stumps) this.wickets[tl.stumps.end].pose(this.slowTime(tl, t, tl.stumps.t));

    const pos = this.ballAt(tl, t);
    const history: Vec3[] = [];
    for (let i = 0; i < 16; i++) history.push(this.ballAt(tl, t - i * 0.0065) ?? pos!);
    if (pos) this.ball.update(pos, tl.held && t >= tl.held.t ? [pos] : history, cameraPos, dt);
    else this.ball.hide();

    if (passed(tl.tBounce)) {
      const b = tl.ball[0]!.b;
      this.particles.burst([b[0], 0.08, b[2]], ['#d9bf8a', '#b3915f'], 12, { speed: 1.6, up: 1.4, size: 0.09, life: 0.5, gravity: 6 });
    }
    if (tl.hit && passed(tl.tContact)) this.particles.burst(tl.contact, ['#ffffff', '#ffd978'], tl.shot === 'loft' || tl.shot === 'pull' ? 22 : 10, { speed: 4, up: 2, size: 0.08, life: 0.3, gravity: 4 });
    if (tl.stumps && passed(tl.stumps.t)) this.particles.burst([0, 0.7, tl.stumps.end === 'striker' ? -PITCH_HALF : PITCH_HALF], ['#f5d9a0', '#c5352c', '#ffffff'], 26, { speed: 3.5, up: 3, size: 0.1, life: 0.8, gravity: 9 });
    if (tl.impact && this.result && !this.result.wicket && passed(tl.tOutcome)) {
      const six = this.result.runs >= 6;
      this.particles.burst([tl.impact[0], tl.impact[1] + 0.5, tl.impact[2]], [this.look.color, '#e8ae3c', '#fbf1dc', '#c5352c'], six ? 180 : 80, { speed: 7, up: six ? 9 : 5, size: six ? 0.42 : 0.26, life: 2, gravity: 6, spread: 3 });
    }

    let index = 0;
    tl.camera.forEach((c, i) => { if (t >= c.t) index = i; });
    const cue = tl.camera[index]!;
    const changed = index !== this.cameraIndex;
    this.cameraIndex = index;
    this.lastT = t;
    // The close-up of the umpire is a separate camera: anyone between it and him is left out.
    const [ux, , uz] = UMPIRE_POS, ax = Math.sin(UMPIRE_CAM), az = Math.cos(UMPIRE_CAM);
    for (const c of this.all()) {
      const dx = c.mesh.position.x - ux, dz = c.mesh.position.z - uz, along = Math.abs(dx * ax + dz * az), aside = Math.abs(dx * az - dz * ax);
      const between = c !== this.umpire && aside < 1.1 + along * 0.12;
      c.mesh.visible = cue.shot !== 'umpire' || !between;
    }
    const fast = cue.shot === 'follow' || cue.shot === 'boundary' || cue.shot === 'run';
    return { framing: this.framing(cue.shot, tl, t), camSpeed: fast ? 8.5 : cue.shot === 'bat' ? 7 : 4, cut: changed && !!cue.cut, shot: cue.shot };
  }

  private settleAll(dt: number) {
    // The umpire only turns round behind a camera cut, so there is nothing to ease.
    for (const c of this.all()) c.step(dt, c !== this.umpire);
  }

  /** Time since `from`, running at 40% during the slow-motion window. */
  private slowTime(tl: Timeline, t: number, from: number): number {
    const since = t - from;
    if (since < 0 || !tl.slowmo) return since;
    const slow = Math.max(0, Math.min(t, tl.slowmo.t1) - from);
    return since - slow * 0.6;
  }

  private ballAt(tl: Timeline, t: number): Vec3 | null {
    if (t < tl.tRelease) return this.handsOf(this.bowler, 'right');
    const free = sampleBall(tl.ball, t);
    if (!tl.held || t < tl.held.t - 0.05) return free;
    const hands = this.handsOf(this.character(tl.held.who), 'both');
    return mix(free ?? hands, hands, smooth(span(t, tl.held.t - 0.05, tl.held.t + 0.04)));
  }

  private handsOf(c: Character, which: 'right' | 'both'): Vec3 {
    const bones = c.mesh.children;
    const palm = (i: number) => new Vector3(0, -0.09, 0.035).applyQuaternion(bones[i]!.quaternion).add(bones[i]!.position);
    const p = palm(8);
    if (which === 'both') p.add(palm(7)).multiplyScalar(0.5);
    return c.toWorld([p.x, p.y, p.z]);
  }

  private character(who: Who): Character {
    return who === 'keeper' ? this.keeper : who === 'bowler' ? this.bowler : this.fielders[who]!;
  }

  /** How far down the pitch the bowler is at `u` seconds from release: run-up, gather and run-on in one smooth line. */
  private bowlerTrack(tl: Timeline, u: number): { z: number; after: number; runOn: number } {
    const spin = tl.style === 'spin', gather = gatherTime(tl.tRelease), run = tl.tRelease - gather;
    const start = RUNUP_START[tl.style], from = BOWLER_CREASE + (spin ? 0.6 : 1.5);
    const k1 = 1.3, vIn = (k1 * (start - from)) / run, vOut = ((from - BOWLER_CREASE) / gather) * 0.85;
    const runOn = (spin ? 0.8 : 1.3) * CHAR_SCALE;
    if (u < -gather) {
      const k = span(u, -tl.tRelease, -gather);
      return { z: start - (start - from) * (k * k * (k1 - 1) + k * (2 - k1)), after: 0, runOn };
    }
    if (u <= 0) {
      const k = 1 + u / gather, k2 = k * k, k3 = k2 * k, D = from - BOWLER_CREASE;
      return { z: from - (D * (3 * k2 - 2 * k3) + Math.min(vIn * gather, 2.6 * D) * (k3 - 2 * k2 + k) + vOut * gather * (k3 - k2)), after: 0, runOn };
    }
    const after = runOn * (1 - Math.exp((-u * vOut) / runOn));
    return { z: BOWLER_CREASE - after, after, runOn };
  }

  private bowlerAt(tl: Timeline, u: number): Vec3 {
    const lead = 1 - span(u, -tl.tRelease, -gatherTime(tl.tRelease));
    return [BOWLER_X + lead * 0.2 + smooth(span(u, 0.1, 1)) * 0.15, 0, this.bowlerTrack(tl, u).z];
  }

  private bowlerFrame(tl: Timeline, t: number, clock: number) {
    const spin = tl.style === 'spin';
    const gather = gatherTime(tl.tRelease);
    const u = t - tl.tRelease;
    const start = RUNUP_START[tl.style], stride = spin ? 1.7 : 2.9;
    const pos = this.bowlerAt(tl, u);
    // The run-up is measured so that the last stride leaves the left foot ready to jump from.
    const gait = (z: number) => runPose((start - z - (start - this.bowlerTrack(tl, -gather).z)) / stride + 0.1, spin ? 0.15 : 0.45 + 0.5 * span(t, 0, tl.tRelease - gather), stride);
    this.bowler.gaze = { at: [BATTER_POS[0] - 0.4, 0.8, BATTER_POS[2]], k: 1 };
    const move = tl.moves.find((m) => m.who === 'bowler');
    const party = this.partyTime(tl, t);
    if (move && t > move.t0 && !party) {
      this.run(this.bowler, this.bowlerAt(tl, move.t0 - tl.tRelease), move, t, 1);
      return;
    }
    if (party) return this.converge(tl, 'bowler', this.bowler, move ? move.to : this.bowlerAt(tl, tl.celebrate! - tl.tRelease), Math.PI, party, clock, 0);
    this.bowler.place(pos, Math.PI);
    let p: Pose;
    if (u < -gather) {
      p = gait(pos[2]);
      if (t < 0.35) p = blend(idlePose(clock, 0), p, smooth(t / 0.35));
    } else {
      const { runOn } = this.bowlerTrack(tl, 0);
      const travel = (at: number) => (BOWLER_CREASE - this.bowlerTrack(tl, at).z) / CHAR_SCALE;
      p = bowlPose(u, gather, spin, travel, runOn / CHAR_SCALE);
      if (u < -gather * 0.7) p = blend(gait(pos[2]), p, smooth(span(u, -gather, -gather * 0.7)));
      if (u > 0.95) p = blend(p, { ...idlePose(clock, 0), footL: p.footL, footR: p.footR }, smooth(span(u, 0.95, 1.4)));
    }
    if (tl.appeal != null && t >= tl.appeal) {
      this.bowler.place(pos, Math.PI * (1 - smooth(span(t, tl.appeal, tl.appeal + 0.3))));
      this.bowler.gaze = { at: [UMPIRE_POS[0], 2, UMPIRE_POS[2]], k: 1 };
      p = blend(p, appealPose(clock), smooth(span(t, tl.appeal, tl.appeal + 0.28)));
    }
    this.bowler.apply(p);
  }

  /** Seconds since the fielding side started celebrating, or 0. */
  private partyTime(tl: Timeline, t: number): number {
    return tl.celebrate != null && t > tl.celebrate ? t - tl.celebrate : 0;
  }

  /** Everyone close enough runs to whoever took the wicket and jumps about around them. */
  private converge(tl: Timeline, who: Who, c: Character, from: Vec3, yaw: number, since: number, clock: number, seed: number) {
    const heldBy = tl.held && typeof tl.held.who === 'number' ? tl.held.who : null;
    const hero: Who = heldBy ?? 'bowler';
    const move = tl.moves.find((m) => m.who === hero);
    const at = move ? move.to : this.bowlerAt(tl, tl.celebrate! - tl.tRelease);
    const d = dist2d(from, at);
    if (who === hero || d > 26) {
      c.place(from, yaw);
      c.gaze = null;
      c.apply(blend(idlePose(clock, seed), cheerPose(clock, who === hero ? 0 : seed), smooth(since / 0.3)));
      return;
    }
    const dir = d > 0.01 ? [(from[0] - at[0]) / d, (from[2] - at[2]) / d] as const : [1, 0] as const;
    const angle = Math.atan2(dir[0], dir[1]) + (((seed * 2.4) % 1) - 0.5) * 0.9, r = 1.25 + (seed % 2) * 0.35;
    const spot: Vec3 = [at[0] + Math.sin(angle) * r, 0, at[2] + Math.cos(angle) * r];
    const total = dist2d(from, spot), delay = 0.12 + (seed % 3) * 0.09, time = Math.max(0.5, total / 5.6);
    const x = span(since, delay, delay + time), k = smooth(x) * 0.4 + x * 0.6;
    const pos = mix(from, spot, k);
    const heading = total > 0.4 ? faceYaw(from, spot) : yaw, facing = faceYaw(spot, at);
    let y = turnTo(yaw, heading, smooth(span(since, delay * 0.4, delay + 0.25)));
    y = turnTo(y, facing, smooth(span(x, 0.82, 1)));
    c.place(pos, y);
    c.gaze = { at: [at[0], 1.9, at[2]], k: 1 };
    const pace = clamp(total / 9, 0.4, 0.9), stride = lerp(1.6, 2.7, pace);
    let p = blend(idlePose(clock, seed), { ...runPose((k * total) / stride + seed * 0.3, pace, stride) }, smooth(span(since, delay * 0.5, delay + 0.2)));
    if (x < 0.85) { // arms out on the way
      const up = smooth(span(x, 0.1, 0.4)) * (seed % 2 ? 0.8 : 0.35);
      p = { ...p, handL: mix(p.handL, [0.52, 1.5, 0.15], up), handR: mix(p.handR, [-0.52, 1.5, 0.15], up) };
    }
    c.apply(blend(p, cheerPose(clock, seed), smooth(span(x, 0.84, 1))));
  }

  private batters(tl: Timeline, t: number, clock: number) {
    const result = this.result!;
    const out = result.wicket;
    const run = tl.run;
    const sixOrFour = !out && result.runs >= 4;
    let pose: Pose = sampleKeys(this.keys, t);
    let pos: Vec3 = [...BATTER_POS];
    let yaw = -Math.PI / 2;

    const back = Math.min(1, smooth(span(t, tl.tRelease, tl.tContact)));
    let nsPos: Vec3 = [NON_STRIKER_POS[0], 0, NON_STRIKER_POS[2] - back * 1.0];
    let nsYaw = Math.PI;
    const backing = back * 1.0;
    let nsPose: Pose = blend(restingBat(idlePose(clock, 0)), batterRunPose(backing / 1.3, 0, 1.3), smooth(back * 4) * (1 - smooth(span(t, tl.tContact - 0.05, tl.tContact + 0.25))));

    if (run && run.count > 0 && t >= run.t0) {
      const each = (run.t1 - run.t0) / run.count;
      const n = Math.min(run.count - 1, Math.floor((t - run.t0) / each));
      const k = span(t, run.t0 + n * each, run.t0 + (n + 1) * each);
      const last = n === run.count - 1;
      const enter = smooth(span(t, run.t0, run.t0 + Math.min(0.18, each * 0.3)));
      const reach = last ? smooth(span(k, 0.75, 1)) : smooth(span(k, 0.85, 1));
      const runner = (from: number, to: number, lane: number, breaking: boolean): [Vec3, number, Pose] => {
        const short = run.out && last && breaking;
        // away from the crease, flat out, then the last lunge
        const eased = k * 0.72 + smooth(k) * 0.28, kk = short ? eased * 0.9 : eased;
        const z = from + (to - from) * kk, way = to > from ? 0 : Math.PI;
        const stride = clamp(Math.abs(to - from) / each / 3.3, 2.4, 5);
        const standing = short ? dejectedPose() : restingBat(idlePose(clock, 0));
        const p = blend(batterRunPose(Math.abs(z - from) / stride + 0.1, reach, stride), standing, smooth(span(t, run.t1, run.t1 + 0.4)));
        // turning for another
        let yaw = way;
        if (!last && k > 0.86) yaw -= (Math.PI / 2) * smooth(span(k, 0.86, 1));
        if (n > 0 && k < 0.14) yaw += (Math.PI / 2) * (1 - smooth(span(k, 0, 0.14)));
        return [[lane, 0, z], yaw, p];
      };
      const a = BATTER_POS[2], b = NON_STRIKER_POS[2] + 0.3;
      const forward = n % 2 === 0;
      const brokenZ = tl.stumps?.end === 'bowler' ? 1 : -1;
      const [sPos, sYaw, sPose] = runner(forward ? a : b, forward ? b : a, BATTER_POS[0] + 1.15 * enter, (forward ? 1 : -1) === brokenZ);
      const [oPos, oYaw, oPose] = runner(forward ? b - (n === 0 ? 1 : 0) : a, forward ? a : b, NON_STRIKER_POS[0] - 0.1, (forward ? -1 : 1) === brokenZ);
      pos = sPos; yaw = sYaw; pose = blend(pose, sPose, enter);
      nsPos = oPos; nsYaw = oYaw; nsPose = oPose;
    } else {
      if (out && out !== 'runout' && t >= tl.tOutcome + 0.25) pose = blend(pose, dejectedPose(), smooth(span(t, tl.tOutcome + 0.25, tl.tOutcome + 0.6)));
      if (sixOrFour && t >= tl.tOutcome) pose = blend(pose, raisedBatPose(clock), smooth(span(t, tl.tOutcome, tl.tOutcome + 0.35)) * (result.runs >= 6 ? 1 : 0));
      // A bowled or caught batter turns to look at what happened.
      if (out === 'bowled') pose = { ...pose, headYaw: pose.headYaw - 1.7 * smooth(span(t, tl.tContact + 0.1, tl.tContact + 0.4)) * (1 - span(t, tl.tOutcome + 0.25, tl.tOutcome + 0.6)) };
    }
    const ball = sampleBall(tl.ball, t);
    const follow = out === 'bowled' || !ball ? 0 : smooth(span(t, tl.tContact + 0.06, tl.tContact + 0.3)) * (out ? 1 - smooth(span(t, tl.tOutcome, tl.tOutcome + 0.3)) : 1);
    this.striker.gaze = ball ? { at: ball, k: tl.run && t >= tl.run.t0 ? follow * 0.4 : follow } : null;
    this.nonStriker.gaze = ball ? { at: ball, k: smooth(span(t, tl.tRelease, tl.tRelease + 0.2)) * (tl.run && t >= tl.run.t0 ? 0.4 : 1) } : null;
    this.striker.place(pos, yaw);
    this.striker.apply(pose);
    this.nonStriker.place(nsPos, nsYaw);
    this.nonStriker.apply(nsPose);
  }

  private run(c: Character, home: Vec3, move: Move, t: number, seed: number) {
    const k = span(t, move.t0, move.t1), time = move.t1 - move.t0;
    const d = dist2d(home, move.to);
    const eased = move.act === 'dive' ? k * 0.8 + k * k * 0.2 : smooth(k) * 0.45 + k * 0.55;
    const pos = mix(home, move.to, eased);
    pos[1] = 0;
    const watch = faceYaw(home, BATTER_POS);
    const travel = d > 0.6 ? faceYaw(home, move.to) : watch;
    const facing = move.act === 'highCatch' || move.act === 'catch' || move.act === 'stump' ? faceYaw(move.to, BATTER_POS) : travel;
    let yaw = turnTo(move.who === 'bowler' ? Math.PI : move.who === 'keeper' ? 0 : watch, travel, smooth(span(t, move.t0, move.t0 + Math.min(0.25, time * 0.4))));
    yaw = turnTo(yaw, facing, smooth(span(k, 0.72, 1)));
    const u = t - move.t1;
    const throwIn = move.throwAt == null ? null : move.throwAt - move.t1;
    if (throwIn != null && u > throwIn - 0.35) yaw = turnTo(yaw, faceYaw(move.to, [0, 0, 0]), smooth(span(u, throwIn - 0.35, throwIn - 0.1)));
    if (move.who === 'keeper' && move.act === 'stump') yaw = 0;
    c.place(pos, yaw);
    let pose = fieldPose(move.act, u, throwIn);
    if (move.act !== 'stump') {
      // quick runners take longer steps; a short shuffle takes small ones
      const pace = clamp(d / Math.max(0.2, time) / 6.5, 0.12, 1), stride = Math.min(Math.max(lerp(1.2, 2.9, pace), d / Math.max(0.2, time) / 3.3), Math.max(0.8, d));
      const gait = d > 0.3 ? runPose((eased * d) / stride + seed * 0.3, pace, stride) : readyPose(0.35);
      const act = move.act === 'dive' ? 0.36 : 0.3;
      pose = blend(blend(readyPose(0.45), gait, smooth(span(t, move.t0, move.t0 + 0.18))), pose, smooth(span(t, move.t1 - act, move.t1 - 0.08)));
    }
    c.apply(pose);
  }

  private fielding(tl: Timeline, t: number, clock: number) {
    const ready = smooth(span(t, tl.tRelease * 0.7, tl.tRelease));
    const party = this.partyTime(tl, t);
    const appealing = tl.appeal != null && t >= tl.appeal && !party;
    const ball = sampleBall(tl.ball, t);

    const actors: [Who, Character, Vec3, number][] = [
      ['keeper', this.keeper, keeperHome(tl.style), 1],
      ...this.fielders.map((f, i): [Who, Character, Vec3, number] => [i, f, FIELDERS[i]!, i + 2]),
    ];
    for (const [who, c, home, seed] of actors) {
      const move = tl.moves.find((m) => m.who === who);
      const holds = tl.held?.who === who && t > tl.held.t;
      c.gaze = ball && !holds ? { at: ball, k: smooth(span(t, tl.tRelease, tl.tRelease + 0.15)) } : null;
      // Walk in a few steps as the bowler approaches.
      const toBat = faceYaw(home, BATTER_POS), walkIn = who === 'keeper' ? 0 : 1.5;
      const step = smooth(span(t, 0, tl.tRelease)) * walkIn;
      const spot = (d: number): Vec3 => [home[0] + Math.sin(toBat) * d, 0, home[2] + Math.cos(toBat) * d];
      if (party) {
        const moved = move && tl.celebrate! >= move.t0;
        this.converge(tl, who, c, moved ? mix(spot(walkIn), move.to, span(tl.celebrate!, move.t0, move.t1)) : spot(walkIn), who === 'keeper' ? 0 : toBat, party, clock, seed);
        continue;
      }
      if (move && t >= move.t0) {
        this.run(c, spot(walkIn), move, t, seed);
        if (appealing && who === 'keeper' && t > tl.appeal! + 0.12) c.apply(appealPose(clock));
        continue;
      }
      c.place(spot(step), who === 'keeper' ? 0 : toBat);
      let pose: Pose;
      if (who === 'keeper') {
        const wait = blend(squatPose(clock), readyPose(tl.style === 'pace' ? 0.75 : 1), smooth(span(t, tl.tRelease - 0.15, tl.tRelease + 0.2)));
        pose = blend(wait, readyPose(tl.delivery === 'bouncer' ? 0 : 0.5), smooth(span(t, tl.tBounce, tl.tContact)));
      } else {
        const walk = blend(idlePose(clock, seed), runPose(step / 1.15 + seed * 0.2, 0, 1.15), smooth(t / 0.3));
        // little hop into the crouch as the ball is let go
        const hop = Math.sin(span(t, tl.tRelease - 0.12, tl.tRelease + 0.14) * Math.PI) * 0.05;
        const crouch = readyPose(0.55);
        pose = blend(walk, { ...crouch, hip: [0, crouch.hip[1] + hop, crouch.hip[2]], footL: [0.27, hop * 0.8, 0.03], footR: [-0.27, hop * 0.8, 0] }, ready);
        pose = blend(pose, idlePose(clock, seed), smooth(span(t, tl.tContact + 0.5, tl.tContact + 1)));
      }
      if (appealing && (who === 'keeper' || who === 4 || who === 0)) pose = blend(pose, appealPose(clock + seed), smooth(span(t, tl.appeal! + (seed % 3) * 0.05, tl.appeal! + 0.35)));
      c.apply(pose);
    }
  }

  private umpireFrame(tl: Timeline, t: number, clock: number) {
    const signal = tl.umpire;
    const on = signal && t >= signal.t;
    this.umpire.place(UMPIRE_POS, on ? -UMPIRE_CAM : Math.PI);
    this.umpire.gaze = on || t < tl.tRelease ? null : { at: sampleBall(tl.ball, t) ?? [0, 1, 0], k: 1 };
    this.umpire.apply(on ? signalPose(signal.signal, t - signal.t) : idlePose(clock, 9));
  }

  private framing(shot: CameraShot, tl: Timeline | null, t: number): Framing {
    const box = (x: number, z: number, w: number, h: number, d = 0): Vec3[] => [
      [x - w, 0, z - d], [x + w, 0, z - d], [x - w, h, z + d], [x + w, h, z + d], [x, 0, z + d],
    ];
    const ball = tl ? sampleBall(tl.ball, t) : null;
    const azimuthTo = (p: Vec3, limit: number) => clamp(Math.atan2(p[0], -(p[2] + 2)), -limit, limit);
    const keeper = this.keeper.position;

    switch (shot) {
      case 'bowl': {
        const b = this.bowler.position;
        return { points: [...box(0, -9, 1.7, 2.5), [keeper[0], 0.3, Math.max(keeper[2], -13)], [b[0] + 0.45, 0.9, Math.min(b[2], 13)], [b[0] - 0.45, 2.4, Math.min(b[2], 13)]], azimuth: 0.08, pitch: 0.22, fov: [21, 34] };
      }
      case 'bat':
        return { points: [...box(0.1, -9, 1.35, 2.3), [0, 0, -6]], azimuth: 0.11, pitch: 0.18, fov: [15, 28] };
      case 'follow': {
        // Where the shot is going, not the throw that comes back.
        const target = tl?.impact ?? tl?.ball[2]?.b ?? [0, 0, 0];
        const lead = ball ?? target;
        return { points: [lead, [lead[0], 0, lead[2]], mix(lead, target, 0.55), [BATTER_POS[0], 1.8, BATTER_POS[2]], [BATTER_POS[0], 0, BATTER_POS[2]], ...box(lead[0], lead[2], 1.8, 2)], azimuth: azimuthTo(target, 1.25), pitch: 0.34, fov: [32, 50] };
      }
      case 'boundary': {
        const p = tl?.impact ?? [0, 0, -BOUNDARY];
        const lead = ball ?? p;
        const az = Math.atan2(p[0], -p[2]);
        return { points: [...box(p[0], p[2], 3.6, 3.5), lead], azimuth: az, pitch: 0.24, fov: [28, 46] };
      }
      case 'wicket': {
        const bowled = tl?.stumps?.end === 'striker';
        return { points: [...box(0, bowled ? -9.7 : -9.2, 1.7, 2.3, 1.2), [keeper[0], 1.2, Math.max(keeper[2], -12.5)]], azimuth: 0.5, pitch: 0.2, fov: [20, 34] };
      }
      case 'catch': {
        const who = tl?.held?.who;
        const p = who != null ? this.character(who).position : (tl?.impact ?? BATTER_POS);
        const soft = who === 'keeper';
        return { points: [...box(p[0], p[2], 2, 2.8), ...(soft ? box(0, -9, 1.6, 2.2) : [[p[0], 2.4, p[2]] as Vec3]), ...(ball && ball[1] < 8 ? [ball] : [])], azimuth: soft ? 0.45 : azimuthTo(p, 1.4), pitch: 0.2, fov: [26, 40] };
      }
      case 'run': {
        const end = tl?.stumps?.end === 'bowler' ? PITCH_HALF : tl?.stumps ? -PITCH_HALF : 0;
        // For a run out, hold the stumps under threat and the last few metres the batter is racing over.
        const focus = tl?.stumps
          ? [...box(0, end, 1.2, 2.3, 0.4), ...box(0, end - Math.sign(end) * 5.5, 1.5, 2.3)]
          : [...box(this.striker.position[0], this.striker.position[2], 1, 2.2), ...box(this.nonStriker.position[0], this.nonStriker.position[2], 1, 2.2)];
        return { points: focus, azimuth: 0.62, pitch: 0.3, fov: [30, 48] };
      }
      case 'umpire': {
        const [x, , z] = UMPIRE_POS;
        return { points: box(x, z, 1.0, 2.6), azimuth: UMPIRE_CAM, pitch: 0.06, fov: [19, 32] };
      }
    }
  }

  private placeBlobs() {
    const m = new Matrix4();
    this.all().forEach((c, i) => {
      const hip = c.mesh.children[0]!.position;
      const p = c.toWorld([hip.x, 0, hip.z]);
      m.makeTranslation(p[0], 0.024, p[2]);
      if (!c.mesh.visible) m.makeScale(0, 0, 0);
      this.blobs.setMatrixAt(i, m);
    });
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const c of this.all()) c.dispose();
  }
}
