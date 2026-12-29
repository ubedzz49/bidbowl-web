import type { BallResult, Delivery } from '@bidbowl/engine';
import { BATTER_POS, BOUNDARY, BOWLER_CREASE, BOWLER_X, CHAR_SCALE, CREASE, FIELDERS, PITCH_HALF, RELEASE, direction, keeperHome, type Vec3 } from './field';
import { add, clamp, dist2d, mix, mul } from './math';
import type { Segment } from './paths';

export type ShotStyle = 'defend' | 'push' | 'drive' | 'pull' | 'loft' | 'leave' | 'stumped';
export type CameraShot = 'bowl' | 'bat' | 'follow' | 'boundary' | 'wicket' | 'catch' | 'umpire' | 'run';
export type FieldAction = 'collect' | 'dive' | 'catch' | 'highCatch' | 'stump' | 'watch';
export type Who = number | 'keeper' | 'bowler';

export interface Move {
  who: Who;
  /** starts running */
  t0: number;
  /** arrives, then performs `act` */
  t1: number;
  to: Vec3;
  act: FieldAction;
  /** if set, throws the ball at this time */
  throwAt?: number;
}

export interface Timeline {
  duration: number;
  tRelease: number;
  tBounce: number;
  tContact: number;
  tOutcome: number;
  delivery: Delivery;
  style: 'pace' | 'spin';
  shot: ShotStyle;
  /** where the bat meets the ball (or where it swings, on a miss) */
  contact: Vec3;
  hit: boolean;
  padHit: boolean;
  ball: Segment[];
  /** ball is inside a glove or hand from this time on */
  held: { t: number; who: Who } | null;
  moves: Move[];
  run: { count: number; t0: number; t1: number; out: boolean } | null;
  stumps: { t: number; end: 'striker' | 'bowler' } | null;
  umpire: { t: number; signal: 'four' | 'six' | 'out' } | null;
  appeal: number | null;
  celebrate: number | null;
  camera: { t: number; shot: CameraShot; cut?: boolean }[];
  cheer: { t: number; level: number } | null;
  slowmo: { t0: number; t1: number } | null;
  /** boundary crossing or landing spot, for effects */
  impact: Vec3 | null;
}

export interface TimelineContext { bowlStyle: 'pace' | 'spin' }

const BOUNCE_Z: Record<Delivery, number> = { yorker: -8.4, good: -4.6, bouncer: 0.4, slower: -5.0 };
const CONTACT_Y: Record<Delivery, number> = { yorker: 0.16, good: 0.74, bouncer: 1.55, slower: 0.62 };
const FLIGHT: Record<Delivery, number> = { yorker: 0.6, good: 0.64, bouncer: 0.66, slower: 0.88 };

export function chooseShot(b: BallResult): { shot: ShotStyle; hit: boolean; padHit: boolean } {
  const aggressive = b.intent === 'attack' || b.intent === 'slog';
  const behind = b.angle > 120 && b.angle < 240;
  const swing: ShotStyle =
    b.delivery === 'bouncer' && b.intent !== 'defend' ? 'pull'
    : b.intent === 'slog' ? 'loft'
    : b.intent === 'attack' ? (b.angle >= 230 && b.angle <= 300 && b.delivery !== 'yorker' ? 'pull' : 'drive')
    : b.intent === 'rotate' ? 'push'
    : 'defend';

  if (b.wicket === 'bowled') return { shot: swing, hit: false, padHit: false };
  if (b.wicket === 'lbw') return { shot: b.delivery === 'bouncer' ? 'defend' : swing === 'loft' ? 'drive' : swing, hit: false, padHit: true };
  if (b.wicket === 'stumped') return { shot: 'stumped', hit: false, padHit: false };
  if (b.wicket === 'caught') return { shot: b.runs === 0 && b.intent === 'defend' ? 'defend' : swing, hit: true, padHit: false };
  if (b.wicket === 'runout') return { shot: swing === 'defend' ? 'push' : swing, hit: true, padHit: false };
  if (b.runs >= 6) return { shot: b.delivery === 'bouncer' ? 'pull' : 'loft', hit: true, padHit: false };
  if (b.runs === 4) return { shot: swing === 'defend' ? 'push' : swing === 'loft' ? 'drive' : swing, hit: true, padHit: false };
  if (b.runs > 0) return { shot: swing === 'defend' ? 'push' : swing, hit: true, padHit: false };
  if (aggressive && (b.power < 0.4 || b.edge === 'bowl')) return { shot: swing, hit: false, padHit: false };
  if (b.delivery === 'bouncer' && b.intent === 'defend' && !behind) return { shot: 'leave', hit: false, padHit: false };
  return { shot: swing === 'loft' ? 'drive' : swing, hit: true, padHit: false };
}

function nearestFielder(target: Vec3, pool: readonly number[] = FIELDERS.map((_, i) => i)): number {
  let best = pool[0] ?? 0;
  for (const i of pool) if (dist2d(FIELDERS[i]!, target) < dist2d(FIELDERS[best]!, target)) best = i;
  return best;
}

/** A fielder flat out, metres a second. */
const SPRINT = 8.5;

/** How far a fielder gets towards `to` in `seconds`, and whether that is all the way. */
function chase(who: number, to: Vec3, seconds: number): { to: Vec3; there: boolean } {
  const home = FIELDERS[who]!, d = dist2d(home, to), k = Math.min(1, (SPRINT * seconds) / Math.max(d, 0.01));
  const p = mix(home, to, k);
  return { to: [p[0], 0, p[2]], there: d * (1 - k) < 1.5 };
}

const at = (from: Vec3, angle: number, d: number, y = 0.09): Vec3 => {
  const p = add(from, mul(direction(angle), d));
  return [p[0], y, p[2]];
};

/** The point of the ball's path, between two depths, that a fielder can get to soonest. */
function meet(angle: number, near: number, far: number, y: number, pool?: readonly number[]): { spot: Vec3; who: number } {
  let best: { spot: Vec3; who: number; d: number } | null = null;
  for (let i = 0; i <= 8; i++) {
    const spot = at(BATTER_POS, angle, near + ((far - near) * i) / 8, y), who = nearestFielder(spot, pool);
    const d = dist2d(FIELDERS[who]!, spot);
    if (!best || d < best.d) best = { spot, who, d };
  }
  return best!;
}

/** Distance from `from` along `angle` to the circle of radius `r` around the middle of the pitch. */
function toRadius(from: Vec3, angle: number, r: number): number {
  const [dx, , dz] = direction(angle);
  const b = from[0] * dx + from[2] * dz;
  const c = from[0] ** 2 + from[2] ** 2 - r * r;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}

export function buildTimeline(b: BallResult, durationMs: number, ctx: TimelineContext): Timeline {
  const duration = clamp(durationMs, 600, 8000) / 1000;
  const style = ctx.bowlStyle;
  const { shot, hit, padHit } = chooseShot(b);
  const delivery = b.delivery;

  const runCount = b.wicket === 'runout' ? b.runs + 1 : b.wicket || b.runs >= 4 ? 0 : b.runs;

  // Natural lengths in seconds; squeezed or relaxed to fit the slot.
  const runupN = style === 'pace' ? 1.45 : 1.05;
  const flightN = FLIGHT[delivery] * (style === 'spin' ? 1.12 : 1);
  const postN = b.wicket === 'runout' ? 1.2 + runCount * 1.4 : b.wicket ? 2.2 : b.runs >= 6 ? 2.3 : b.runs === 4 ? 2.0 : runCount ? 0.7 + runCount * 1.25 : 1.3;
  const total = runupN + flightN + postN;
  const k = Math.min(1, duration / total);
  let flight = Math.max(flightN * k, Math.min(0.3, duration * 0.28));
  let runup = runupN * k * (k < 1 ? 0.85 : 1);
  runup = Math.min(runup, duration * 0.4);
  flight = Math.min(flight, duration * 0.32);
  const spare = duration - runup - flight - postN;
  if (spare > 0) runup += Math.min(0.5, spare * 0.4);

  const tRelease = runup;
  const tContact = runup + flight;
  const post = duration - tContact;
  /** time after contact, as a fraction of what is left */
  const P = (f: number) => tContact + post * f;

  // Where the ball meets the batter.
  const frontY = CONTACT_Y[delivery];
  const forward = delivery === 'yorker' ? -0.05 : shot === 'pull' ? 0.5 : shot === 'leave' ? 0.3 : 0.36;
  const lineX = shot === 'pull' ? -0.18 : delivery === 'bouncer' ? 0.0 : -0.02;
  let contact: Vec3 = [lineX, frontY, BATTER_POS[2] + forward];
  if (padHit) contact = [0.14, delivery === 'bouncer' ? 0.95 : 0.46, BATTER_POS[2] + 0.55];

  const bounceZ = BOUNCE_Z[delivery];
  const beforeBounce = clamp((RELEASE[2] - bounceZ) / (RELEASE[2] - contact[2]), 0.2, 0.96);
  const tBounce = tRelease + flight * (delivery === 'yorker' ? 0.93 : beforeBounce * 0.94);
  const bx = mix(RELEASE, contact, beforeBounce)[0];
  const bounce: Vec3 = [bx, 0.09, delivery === 'yorker' ? contact[2] + 0.25 : bounceZ];
  const spinTurn = style === 'spin' ? (b.n % 2 ? 0.45 : -0.45) : 0;
  const ball: Segment[] = [
    { t0: tRelease, t1: tBounce, a: RELEASE, b: [bounce[0] + spinTurn, bounce[1], bounce[2]], arc: delivery === 'slower' ? 1.25 : style === 'spin' ? 0.8 : delivery === 'bouncer' ? -0.25 : 0.18 },
    { t0: tBounce, t1: tContact, a: [bounce[0] + spinTurn, bounce[1], bounce[2]], b: contact, arc: delivery === 'bouncer' ? 0.45 : delivery === 'slower' ? 0.22 : 0.06 },
  ];

  const tl: Timeline = {
    duration, tRelease, tBounce, tContact, tOutcome: P(0.45), delivery, style, shot, contact, hit, padHit,
    ball, held: null, moves: [], run: null, stumps: null, umpire: null, appeal: null, celebrate: null,
    camera: [{ t: 0, shot: 'bowl' }, { t: tRelease + flight * 0.15, shot: 'bat' }],
    cheer: null, slowmo: null, impact: null,
  };
  const push = (t0: number, t1: number, x: Segment['a'], y: Segment['b'], arc: number, extra: Partial<Segment> = {}) =>
    ball.push({ t0, t1, a: x, b: y, arc, ...extra });
  const keeper = keeperHome(style);
  const stumpBase: Vec3 = [0, 0.45, -PITCH_HALF];

  const keeperTake = (from: Vec3, tFrom: number, tTo: number, wide = 0) => {
    const glove: Vec3 = [keeper[0] + wide, delivery === 'bouncer' ? 1.55 : 0.75, keeper[2] + 0.55];
    push(tFrom, tTo, from, glove, delivery === 'yorker' ? 0.1 : 0.12);
    tl.moves.push({ who: 'keeper', t0: tFrom, t1: tTo, to: [keeper[0] + wide, 0, keeper[2]], act: 'catch' });
    tl.held = { t: tTo, who: 'keeper' };
  };
  const umpireOut = (t: number) => {
    tl.umpire = { t, signal: 'out' };
    tl.camera.push({ t, shot: 'umpire', cut: true });
  };

  if (b.wicket === 'bowled') {
    const tHit = tContact + Math.min(0.14, post * 0.08);
    push(tContact, tHit, contact, stumpBase, 0.02);
    push(tHit, P(0.4), stumpBase, [-0.6, 0.09, -PITCH_HALF - 2.4], 0.5, { slow: true });
    tl.stumps = { t: tHit, end: 'striker' };
    tl.slowmo = { t0: tHit, t1: P(0.4) };
    tl.tOutcome = tHit + Math.min(0.1, post * 0.05);
    tl.camera.push({ t: tContact, shot: 'wicket' });
    tl.celebrate = P(0.3);
    tl.cheer = { t: tHit, level: 3 };
    umpireOut(P(0.66));
  } else if (b.wicket === 'lbw') {
    push(tContact, P(0.25), contact, [0.7, 0.09, contact[2] + 0.9], 0.18, { slow: true });
    tl.appeal = P(0.08);
    tl.tOutcome = P(0.56);
    tl.camera.push({ t: tContact, shot: 'wicket' });
    umpireOut(P(0.36));
    tl.celebrate = P(0.72);
    tl.camera.push({ t: P(0.72), shot: 'wicket', cut: true });
    tl.cheer = { t: P(0.56), level: 3 };
  } else if (b.wicket === 'stumped') {
    const tTake = tContact + Math.min(0.2, post * 0.12);
    const tStump = tTake + Math.min(0.28, post * 0.14);
    const gloves: Vec3 = [-0.45, 0.62, -PITCH_HALF - 0.12];
    push(tContact, tTake, contact, gloves, 0.05);
    tl.moves.push({ who: 'keeper', t0: tRelease, t1: tTake, to: [-0.45, 0, -10.85], act: 'stump' });
    tl.held = { t: tTake, who: 'keeper' };
    tl.stumps = { t: tStump, end: 'striker' };
    tl.slowmo = { t0: tTake, t1: tStump + post * 0.2 };
    tl.appeal = tStump;
    tl.tOutcome = P(0.55);
    tl.camera.push({ t: tContact, shot: 'wicket' });
    umpireOut(P(0.42));
    tl.celebrate = P(0.68);
    tl.cheer = { t: P(0.55), level: 3 };
  } else if (b.wicket === 'caught') {
    const soft = b.intent === 'defend' || b.intent === 'rotate' || (b.angle > 130 && b.angle < 230);
    if (soft && shot !== 'loft') {
      // Thin edge carrying to the keeper.
      const tTake = P(0.18);
      keeperTake(contact, tContact, tTake, -0.8);
      tl.tOutcome = tTake;
      tl.camera.push({ t: tContact, shot: 'catch' });
      tl.impact = [keeper[0] - 0.8, 1, keeper[2]];
    } else {
      const reach = clamp(14 + b.power * 14, 12, BOUNDARY - 4);
      const edge = toRadius(BATTER_POS, b.angle, BOUNDARY - 3);
      const { spot, who } = meet(b.angle, Math.min(reach - 4, edge), Math.min(reach + 4, edge), 2.1);
      const tCatch = P(0.5);
      push(tContact, tCatch, contact, spot, 6 + b.power * 4);
      tl.moves.push({ who, t0: P(0.04), t1: tCatch - post * 0.06, to: [spot[0], 0, spot[2]], act: 'highCatch' });
      tl.held = { t: tCatch, who };
      tl.tOutcome = tCatch;
      tl.impact = spot;
      tl.camera.push({ t: tContact + post * 0.03, shot: 'follow' }, { t: P(0.34), shot: 'catch' });
    }
    tl.slowmo = { t0: tl.tOutcome - post * 0.12, t1: tl.tOutcome + post * 0.08 };
    tl.cheer = { t: tl.tOutcome, level: 3 };
    tl.celebrate = tl.tOutcome + post * 0.08;
    umpireOut(P(0.74));
  } else if (b.runs >= 6 && !b.wicket) {
    const d = toRadius(BATTER_POS, b.angle, BOUNDARY + 6 + b.power * 4);
    const land = at(BATTER_POS, b.angle, d, 3.4);
    const tLand = P(0.55);
    push(tContact, tLand, contact, land, 9 + b.power * 6);
    tl.impact = land;
    tl.tOutcome = tLand;
    tl.cheer = { t: P(0.1), level: 3 };
    const who = nearestFielder(at(BATTER_POS, b.angle, BOUNDARY), [5, 6, 7, 8, 2, 3]);
    const under = at(BATTER_POS, b.angle, toRadius(BATTER_POS, b.angle, BOUNDARY - 1.5), 0);
    tl.moves.push({ who, t0: P(0.08), t1: tLand, to: chase(who, under, tLand - P(0.08)).to, act: 'watch' });
    tl.camera.push({ t: tContact + post * 0.03, shot: 'follow' }, { t: tLand, shot: 'boundary' });
    tl.umpire = { t: P(0.68), signal: 'six' };
    tl.camera.push({ t: P(0.68), shot: 'umpire', cut: true });
  } else if (b.runs === 4 && !b.wicket) {
    const rope = at(BATTER_POS, b.angle, toRadius(BATTER_POS, b.angle, BOUNDARY));
    const tRope = P(0.55);
    const first = at(BATTER_POS, b.angle, 4);
    push(tContact, P(0.07), contact, first, 0.05);
    push(P(0.07), tRope, first, rope, 0, { hops: 4, slow: true });
    push(tRope, tRope + post * 0.06, rope, at(rope, b.angle, 1.4, 0.09), 0.25);
    const who = nearestFielder(mix(BATTER_POS, rope, 0.8), [0, 1, 2, 3, 5, 6, 7, 8]);
    const run = chase(who, at(rope, b.angle, -1.6, 0), P(0.56) - P(0.05));
    tl.moves.push({ who, t0: P(0.05), t1: P(0.56), to: run.to, act: run.there ? 'dive' : 'watch' });
    tl.impact = rope;
    tl.tOutcome = tRope;
    tl.cheer = { t: tRope, level: 2 };
    tl.camera.push({ t: tContact + post * 0.04, shot: 'follow' }, { t: P(0.42), shot: 'boundary' });
    tl.umpire = { t: P(0.66), signal: 'four' };
    tl.camera.push({ t: P(0.66), shot: 'umpire', cut: true });
  } else if (!hit) {
    keeperTake(contact, tContact, P(0.3), 0);
    tl.tOutcome = P(0.3);
  } else if (b.wicket === 'runout') {
    const spot = at(BATTER_POS, b.angle, Math.min(13, toRadius(BATTER_POS, b.angle, BOUNDARY - 5)));
    const who = nearestFielder(spot);
    const tPick = P(0.32);
    const tThrow = P(0.42);
    const tBreak = P(0.6);
    const end: 'striker' | 'bowler' = runCount % 2 === 1 ? 'bowler' : 'striker';
    const target: Vec3 = [0, 0.5, end === 'bowler' ? PITCH_HALF : -PITCH_HALF];
    push(tContact, tPick, contact, spot, 0.3, { slow: true, hops: 2 });
    tl.moves.push({ who, t0: tContact, t1: tPick, to: [spot[0], 0, spot[2]], act: 'collect', throwAt: tThrow });
    push(tThrow, tBreak, [spot[0], 1.7, spot[2]], target, 1.1);
    tl.run = { count: runCount, t0: P(0.04), t1: tBreak + post * 0.05, out: true };
    tl.stumps = { t: tBreak, end };
    tl.appeal = tBreak;
    tl.slowmo = { t0: tBreak - post * 0.08, t1: tBreak + post * 0.12 };
    tl.tOutcome = P(0.72);
    tl.cheer = { t: tBreak, level: 3 };
    tl.camera.push({ t: tContact + post * 0.04, shot: 'follow' }, { t: tPick, shot: 'run' });
    umpireOut(P(0.72));
  } else if (b.runs === 0) {
    // Blocked or straight to a fielder.
    if (shot === 'defend') {
      // blocked back down the pitch, for the bowler to pick up
      const side = b.angle > 180 ? b.angle - 360 : b.angle;
      const rest = at(contact, Math.abs(side) > 90 ? 12 : clamp(side, -24, 24), 9.5);
      push(tContact, P(0.72), contact, rest, 0.12, { slow: true, hops: 2 });
      tl.moves.push({ who: 'bowler', t0: P(0.02), t1: P(0.8), to: [rest[0], 0, rest[2]], act: 'collect' });
      tl.held = { t: P(0.84), who: 'bowler' };
      push(P(0.72), P(0.84), rest, [rest[0], 0.5, rest[2]], 0);
    } else {
      const spot = at(BATTER_POS, b.angle, Math.min(14, toRadius(BATTER_POS, b.angle, BOUNDARY - 4)));
      const who = nearestFielder(spot);
      push(tContact, P(0.45), contact, spot, 0.25, { slow: true, hops: 3 });
      tl.moves.push({ who, t0: tContact, t1: P(0.45), to: [spot[0], 0, spot[2]], act: 'collect' });
      tl.held = { t: P(0.45), who };
      tl.camera.push({ t: tContact + post * 0.05, shot: 'follow' });
    }
    tl.tOutcome = P(0.45);
  } else {
    const [near, far] = runCount === 1 ? [10, 17] : runCount === 2 ? [18, 27] : [23, 31];
    const edge = toRadius(BATTER_POS, b.angle, BOUNDARY - 1.5);
    const { spot, who } = meet(b.angle, Math.min(near!, edge), Math.min(far!, edge), 0.09, runCount > 1 ? [5, 6, 7, 8, 2, 3] : undefined);
    const tPick = P(runCount > 1 ? 0.5 : 0.36);
    const tThrow = tPick + post * 0.1;
    const tBack = P(0.8);
    const toKeeper = runCount % 2 === 0;
    const glove: Vec3 = toKeeper ? [-0.3, 0.9, -PITCH_HALF - 0.4] : [BOWLER_X, 1.1, BOWLER_CREASE];
    push(tContact, tPick, contact, spot, b.intent === 'slog' ? 2.5 : 0.25, { slow: true, hops: 3 });
    tl.moves.push({ who, t0: P(0.02), t1: tPick, to: [spot[0], 0, spot[2]], act: 'collect', throwAt: tThrow });
    push(tThrow, tBack, [spot[0], 1.8, spot[2]], glove, 1.8);
    tl.moves.push({ who: toKeeper ? 'keeper' : 'bowler', t0: P(0.1), t1: tBack, to: [glove[0], 0, glove[2]], act: 'catch' });
    tl.held = { t: tBack, who: toKeeper ? 'keeper' : 'bowler' };
    tl.run = { count: runCount, t0: P(0.03), t1: P(0.84), out: false };
    tl.tOutcome = P(0.82);
    tl.camera.push({ t: tContact + post * 0.05, shot: 'follow' }, { t: P(0.62), shot: 'run' });
  }

  tl.camera.sort((x, y) => x.t - y.t);
  return tl;
}

/** Seconds a batter needs to cover one run at the drawn scale; exported for the director's run cycle. */
export const RUN_LENGTH = CREASE * 2 - CHAR_SCALE * 0.6;
