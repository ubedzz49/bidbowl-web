import { CircleGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial } from 'three';
import type { BallResult } from '@bidbowl/engine';
import { BATTER_POS, BOUNDARY, BOWLER_CREASE, BOWLER_X, CHAR_SCALE, FIELDERS, NON_STRIKER_POS, PITCH_HALF, RUNUP_START, UMPIRE_POS, keeperHome, type Vec3 } from './field';
import { clamp, dist2d, hash, mix, smooth, span } from './math';
import type { Framing } from './camera';
import { sampleBall } from './paths';
import type { CameraShot, Move, Timeline, Who } from './timeline';
import { Character } from './rig/character';
import { appealPose, batterRunPose, bowlPose, cheerPose, dejectedPose, fieldPose, idlePose, raisedBatPose, readyPose, runPose, signalPose } from './rig/actions';
import { battingKeys, stance } from './rig/shots';
import { blend, sampleKeys, type Key, type Pose } from './rig/pose';
import { BallView } from './world/ball';
import { Particles } from './world/particles';
import { Wicket } from './world/stumps';
import type { ScenePlayers, TeamLook } from './types';

const UMPIRE_CAM = Math.PI - 0.22;
const faceYaw = (from: Vec3, to: Vec3) => Math.atan2(to[0] - from[0], to[2] - from[2]);
const gatherTime = (tRelease: number) => Math.min(0.5, tRelease * 0.45);

export interface FrameState { framing: Framing; camSpeed: number; cut: boolean; shot: CameraShot | 'idle' }

/** Turns a timeline plus a clock into poses, ball position and a camera request. */
export class Director {
  readonly group = new Group();
  readonly striker = new Character('batter', 3);
  readonly nonStriker = new Character('batter', 8);
  readonly bowler = new Character('bowler', 17);
  readonly keeper = new Character('keeper', 25);
  readonly fielders = FIELDERS.map((_, i) => new Character('fielder', 31 + i * 7));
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
      new CircleGeometry(0.42, 16).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.26, depthWrite: false }),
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
    this.striker.setIdentity(hash(p.striker));
    this.nonStriker.setIdentity(hash(p.nonStriker));
    this.bowler.setIdentity(hash(p.bowler));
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
    this.nonStriker.mesh.visible = this.bowler.mesh.visible = true;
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
    const state = tl ? this.frameBall(tl, Math.min(t, tl.duration + 4), clock, cameraPos, dt) : this.frameIdle(clock);
    const slow = tl?.slowmo && t >= tl.slowmo.t0 && t <= tl.slowmo.t1 ? 0.4 : 1;
    this.particles.update(dt * slow);
    this.placeBlobs();
    return state;
  }

  private frameIdle(clock: number): FrameState {
    const party = this.party;
    const bowlerHome: Vec3 = [BOWLER_X + 0.15, 0, RUNUP_START[this.style] - 1.8];
    this.striker.place(BATTER_POS, -Math.PI / 2);
    const s = stance();
    const tap = Math.max(0, Math.sin(clock * 3.2)) * 0.05 * (Math.sin(clock * 0.7) > 0 ? 1 : 0);
    this.striker.apply(party && party.kind !== 'wicket' ? raisedBatPose(party.t) : { ...s, grip: [s.grip[0], s.grip[1] + tap, s.grip[2]], hip: [s.hip[0], s.hip[1] + Math.sin(clock * 1.7) * 0.008, s.hip[2]] });
    this.nonStriker.place(NON_STRIKER_POS, Math.PI);
    this.nonStriker.apply({ ...idlePose(clock, 2), grip: [0.02, 0.86, 0.3], bat: [0, -0.96, 0.28] });
    this.bowler.place(bowlerHome, Math.PI);
    const cheer = party?.kind === 'wicket' || party?.kind === 'win';
    this.bowler.apply(cheer ? cheerPose(clock, 1) : idlePose(clock, 5));
    this.keeper.place(keeperHome(this.style), 0);
    this.keeper.apply(cheer ? cheerPose(clock, 2) : blend(idlePose(clock, 1), readyPose(0.6), 0.7));
    this.fielders.forEach((f, i) => {
      const home = FIELDERS[i]!;
      f.place(home, faceYaw(home, BATTER_POS));
      f.apply(cheer ? cheerPose(clock, i) : idlePose(clock, i * 2.3));
    });
    this.umpire.place(UMPIRE_POS, Math.PI);
    this.umpire.apply(idlePose(clock, 9));
    this.ball.hide();
    return { framing: this.framing('bowl', null, 0), camSpeed: 2.5, cut: false, shot: 'idle' };
  }

  private frameBall(tl: Timeline, t: number, clock: number, cameraPos: import('three').Vector3, dt: number): FrameState {
    const passed = (x: number) => this.lastT < x && t >= x;
    this.bowlerFrame(tl, t, clock);
    this.batters(tl, t, clock);
    this.fielding(tl, t, clock);
    this.umpireFrame(tl, t, clock);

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
    for (const c of [this.nonStriker, this.bowler]) c.mesh.visible = cue.shot !== 'umpire';
    const fast = cue.shot === 'follow' || cue.shot === 'boundary' || cue.shot === 'run';
    return { framing: this.framing(cue.shot, tl, t), camSpeed: fast ? 8.5 : cue.shot === 'bat' ? 7 : 4, cut: changed && !!cue.cut, shot: cue.shot };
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
    const r = bones[8]!.position, l = bones[7]!.position;
    const p: Vec3 = which === 'right' ? [r.x, r.y - 0.04, r.z] : [(r.x + l.x) / 2, (r.y + l.y) / 2, (r.z + l.z) / 2 + 0.04];
    return c.toWorld(p);
  }

  private character(who: Who): Character {
    return who === 'keeper' ? this.keeper : who === 'bowler' ? this.bowler : this.fielders[who]!;
  }

  private bowlerFrame(tl: Timeline, t: number, clock: number) {
    const spin = tl.style === 'spin';
    const gather = gatherTime(tl.tRelease);
    const u = t - tl.tRelease;
    const start = RUNUP_START[tl.style];
    const gatherFrom = BOWLER_CREASE + (spin ? 0.6 : 1.5);
    if (u < -gather) {
      const k = span(t, 0, tl.tRelease - gather);
      const z = start + (gatherFrom - start) * (k * k * 0.5 + k * 0.5);
      this.bowler.place([BOWLER_X + (1 - k) * 0.2, 0, z], Math.PI);
      this.bowler.apply(runPose((start - z) / (spin ? 2.2 : 2.9), spin ? 0.2 : 0.35 + k * 0.6));
      return;
    }
    const move = tl.moves.find((m) => m.who === 'bowler');
    const rest: Vec3 = [BOWLER_X, 0, BOWLER_CREASE];
    if (u <= 0) {
      const k = span(u, -gather, 0);
      const z = gatherFrom + (BOWLER_CREASE - gatherFrom) * k;
      this.bowler.place([BOWLER_X, 0, z], Math.PI);
      const phase = (start - gatherFrom) / (spin ? 2.2 : 2.9);
      this.bowler.apply(blend(runPose(phase, spin ? 0.2 : 0.95), bowlPose(u, gather, spin), smooth(k * 3)));
      return;
    }
    const drift = smooth(span(u, 0, 0.7));
    const stop: Vec3 = [BOWLER_X + drift * 0.7, 0, BOWLER_CREASE - drift * 1.2];
    if (move && t > move.t0) return this.run(this.bowler, mix(rest, stop, 1), move, t, clock, 1);
    this.bowler.place(stop, Math.PI);
    let p = bowlPose(u, gather, spin);
    if (u > 0.55) p = blend(p, idlePose(clock, 5), smooth(span(u, 0.55, 0.9)));
    if (tl.appeal != null && t >= tl.appeal) {
      this.bowler.place(stop, 0);
      p = appealPose(clock);
    }
    if (tl.celebrate != null && t >= tl.celebrate) p = cheerPose(clock, 1);
    this.bowler.apply(p);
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
    let nsPose: Pose = { ...idlePose(clock, 2), grip: [-0.02, 0.86, 0.34], bat: [0, -0.93, 0.36] };

    if (run && run.count > 0 && t >= run.t0) {
      const each = (run.t1 - run.t0) / run.count;
      const n = Math.min(run.count - 1, Math.floor((t - run.t0) / each));
      let k = span(t, run.t0 + n * each, run.t0 + (n + 1) * each);
      const last = n === run.count - 1;
      const enter = smooth(span(t, run.t0, run.t0 + Math.min(0.18, each * 0.3)));
      const reach = last ? smooth(span(k, 0.75, 1)) : smooth(span(k, 0.85, 1));
      const runner = (from: number, to: number, lane: number, breaking: boolean): [Vec3, number, Pose] => {
        const short = run.out && last && breaking;
        const kk = short ? k * 0.9 : k;
        const z = from + (to - from) * kk;
        const moving = t < run.t1;
        const p = moving ? batterRunPose(Math.abs(z) / 2.6, reach) : short ? dejectedPose() : { ...idlePose(clock, 4), grip: [-0.3, 0.82, 0.16] as Vec3, bat: [0, -0.95, 0.3] as Vec3 };
        return [[lane, 0, z], to > from ? 0 : Math.PI, p];
      };
      const a = BATTER_POS[2], b = NON_STRIKER_POS[2] + 0.3;
      const forward = n % 2 === 0;
      const brokenZ = tl.stumps?.end === 'bowler' ? 1 : -1;
      const [sPos, sYaw, sPose] = runner(forward ? a : b, forward ? b : a, BATTER_POS[0] + 0.9 * enter, (forward ? 1 : -1) === brokenZ);
      const [oPos, oYaw, oPose] = runner(forward ? b - (n === 0 ? 1 : 0) : a, forward ? a : b, NON_STRIKER_POS[0] - 0.1, (forward ? -1 : 1) === brokenZ);
      pos = sPos; yaw = sYaw; pose = blend(pose, sPose, enter);
      nsPos = oPos; nsYaw = oYaw; nsPose = oPose;
      k = 0;
    } else {
      if (out && out !== 'runout' && t >= tl.tOutcome + 0.25) pose = blend(pose, dejectedPose(), smooth(span(t, tl.tOutcome + 0.25, tl.tOutcome + 0.6)));
      if (sixOrFour && t >= tl.tOutcome) pose = blend(pose, raisedBatPose(clock), smooth(span(t, tl.tOutcome, tl.tOutcome + 0.35)) * (result.runs >= 6 ? 1 : 0));
      // A bowled or caught batter turns to look at what happened.
      if (out === 'bowled') pose = { ...pose, headYaw: pose.headYaw - 2.6 * smooth(span(t, tl.tContact + 0.1, tl.tContact + 0.4)) * (1 - span(t, tl.tOutcome + 0.25, tl.tOutcome + 0.6)) };
    }
    this.striker.place(pos, yaw);
    this.striker.apply(pose);
    this.nonStriker.place(nsPos, nsYaw);
    this.nonStriker.apply(nsPose);
  }

  private run(c: Character, home: Vec3, move: Move, t: number, clock: number, seed: number) {
    const k = span(t, move.t0, move.t1);
    const d = dist2d(home, move.to);
    const pos = mix(home, move.to, move.act === 'dive' ? k : smooth(k) * 0.4 + k * 0.6);
    pos[1] = 0;
    const travel = d > 0.3 ? faceYaw(home, move.to) : faceYaw(pos, BATTER_POS);
    const facing = move.act === 'highCatch' || move.act === 'catch' || move.act === 'stump' ? faceYaw(move.to, BATTER_POS) : travel;
    const turn = smooth(span(k, 0.72, 1));
    let yaw = travel + Math.atan2(Math.sin(facing - travel), Math.cos(facing - travel)) * turn;
    const u = t - move.t1;
    const throwIn = move.throwAt == null ? null : move.throwAt - move.t1;
    if (throwIn != null && u > throwIn - 0.3) {
      const want = faceYaw(move.to, [0, 0, 0]);
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * smooth(span(u, throwIn - 0.3, throwIn - 0.1));
    }
    if (move.who === 'keeper' && move.act === 'stump') yaw = 0;
    c.place(pos, yaw);
    let pose = fieldPose(move.act, u, throwIn);
    if (d > 0.6 && move.act !== 'stump') {
      const gait = runPose((k * d) / 2.6 + seed * 0.3, clamp(d / 8, 0.25, 1));
      pose = blend(gait, pose, smooth(span(t, move.t1 - 0.3, move.t1 - 0.08)));
    }
    c.apply(pose);
  }

  private fielding(tl: Timeline, t: number, clock: number) {
    const ready = smooth(span(t, tl.tRelease * 0.5, tl.tRelease));
    const cheering = tl.celebrate != null && t >= tl.celebrate;
    const appealing = tl.appeal != null && t >= tl.appeal && !cheering;

    const actors: [Who, Character, Vec3, number][] = [
      ['keeper', this.keeper, keeperHome(tl.style), 0],
      ...this.fielders.map((f, i): [Who, Character, Vec3, number] => [i, f, FIELDERS[i]!, i + 2]),
    ];
    for (const [who, c, home, seed] of actors) {
      const move = tl.moves.find((m) => m.who === who);
      if (move && t >= move.t0) {
        this.run(c, home, move, t, clock, seed);
        const done = tl.held?.who === who ? tl.held.t + 0.35 : Infinity;
        if (cheering && t > done) c.apply(cheerPose(clock, seed));
        else if (appealing && who === 'keeper' && t > tl.appeal! + 0.12) c.apply(appealPose(clock));
        continue;
      }
      // Walk in a step as the bowler approaches.
      const step = who === 'keeper' ? 0 : smooth(span(t, 0, tl.tRelease)) * 1.1;
      const toBat = faceYaw(home, BATTER_POS);
      const pos: Vec3 = [home[0] + Math.sin(toBat) * step, 0, home[2] + Math.cos(toBat) * step];
      c.place(pos, who === 'keeper' ? 0 : toBat);
      let pose: Pose = t < tl.tRelease * 0.85 && who !== 'keeper'
        ? blend(runPose(step / 1.2 + seed * 0.2, 0), readyPose(0.45), ready)
        : blend(idlePose(clock, seed), readyPose(who === 'keeper' ? (tl.style === 'pace' ? 0.6 : 1) : 0.45), who === 'keeper' ? 1 : ready);
      if (who === 'keeper') pose = blend(pose, readyPose(tl.delivery === 'bouncer' ? 0 : 0.55), smooth(span(t, tl.tBounce, tl.tContact)));
      if (t > tl.tContact + 0.3 && who !== 'keeper') pose = blend(pose, idlePose(clock, seed), smooth(span(t, tl.tContact + 0.3, tl.tContact + 0.7)));
      if (appealing && (who === 'keeper' || who === 4)) pose = appealPose(clock + seed);
      if (cheering) pose = cheerPose(clock, seed);
      c.apply(pose);
    }
  }

  private umpireFrame(tl: Timeline, t: number, clock: number) {
    const signal = tl.umpire;
    const on = signal && t >= signal.t;
    this.umpire.place(UMPIRE_POS, on ? -UMPIRE_CAM : Math.PI);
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
