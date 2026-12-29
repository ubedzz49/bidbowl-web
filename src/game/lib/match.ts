import type { BallResult, Innings } from '@bidbowl/engine';

export interface Score {
  runs: number;
  wickets: number;
  balls: number;
}

/** The score after the first `shown` balls, so the board never spoils a ball still in the air. */
export function scoreAt(inn: Innings, shown: number): Score {
  const last = inn.balls[shown - 1];
  return last ? { runs: last.total, wickets: last.wickets, balls: shown } : { runs: 0, wickets: 0, balls: 0 };
}

export interface BatFigures {
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}

export function batAt(balls: readonly BallResult[], shown: number, playerId: number): BatFigures {
  const out = { runs: 0, balls: 0, fours: 0, sixes: 0 };
  for (const b of balls.slice(0, shown)) {
    if (b.strikerId !== playerId) continue;
    out.balls++;
    out.runs += b.runs;
    if (b.runs === 4) out.fours++;
    if (b.runs === 6) out.sixes++;
  }
  return out;
}

export function bowlAt(balls: readonly BallResult[], shown: number, playerId: number): { balls: number; runs: number; wickets: number } {
  const out = { balls: 0, runs: 0, wickets: 0 };
  for (const b of balls.slice(0, shown)) {
    if (b.bowlerId !== playerId) continue;
    out.balls++;
    out.runs += b.runs;
    if (b.wicket && b.wicket !== 'runout') out.wickets++;
  }
  return out;
}

/** Balls of the over on show. Empty once a new over is about to start. */
export function overBalls(balls: readonly BallResult[], shown: number, overFinishedAndGone: boolean): BallResult[] {
  const seen = balls.slice(0, shown);
  const last = seen.at(-1);
  if (!last || (overFinishedAndGone && last.ballInOver === 6)) return [];
  return seen.filter((b) => b.over === last.over);
}

export const ballLabel = (b: BallResult): string => (b.wicket ? 'W' : String(b.runs));

export interface Chase {
  need: number;
  ballsLeft: number;
  required: number;
}

export function chase(inn: Innings, score: Score): Chase | null {
  if (inn.target === null) return null;
  const need = Math.max(0, inn.target - score.runs);
  const ballsLeft = Math.max(0, inn.maxOvers * 6 - score.balls);
  return { need, ballsLeft, required: ballsLeft ? (need / ballsLeft) * 6 : 0 };
}

export const runRate = (s: Score): number => (s.balls ? (s.runs / s.balls) * 6 : 0);
