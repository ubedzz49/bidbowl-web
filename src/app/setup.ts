import { TEAM_COLORS, TEAM_EMBLEMS, rulesFor, type CpuStyle, type FormatId, type GameSetup, type SeatSetup, type TournamentKind } from '@bidbowl/engine';
import type { TeamPick } from '../api/types';
import { CLUB_NAMES } from '../store/profile';

export type Difficulty = 'easy' | 'normal' | 'tough';
const STYLES: Record<Difficulty, CpuStyle[]> = {
  easy: ['thrifty', 'thrifty', 'balanced'],
  normal: ['balanced', 'aggressive', 'thrifty'],
  tough: ['aggressive', 'balanced', 'aggressive'],
};

export interface SeatDraft extends TeamPick {
  human: boolean;
}

const pickFree = <T,>(all: readonly T[], used: Set<T>, rand: () => number): T => {
  const free = all.filter((x) => !used.has(x));
  return free[Math.floor(rand() * free.length)] ?? all[0]!;
};

export function randomTeam(taken: TeamPick[] = [], rand: () => number = Math.random): TeamPick {
  return {
    name: pickFree(CLUB_NAMES, new Set(taken.map((t) => t.name)), rand),
    color: pickFree<string>(TEAM_COLORS, new Set(taken.map((t) => t.color)), rand),
    emblem: pickFree<string>(TEAM_EMBLEMS, new Set(taken.map((t) => t.emblem)), rand),
  };
}

/** Fills the table with `count` seats, keeping the ones already drafted. */
export function resizeSeats(seats: SeatDraft[], count: number): SeatDraft[] {
  const next = seats.slice(0, count);
  while (next.length < count) next.push({ ...randomTeam(next), human: false });
  return next;
}

/** The first `people` seats are played by hand, the rest by the computer. Adds seats if there are too few. */
export function seatPeople(seats: SeatDraft[], people: number): SeatDraft[] {
  return resizeSeats(seats, Math.max(seats.length, people)).map((s, i) => ({ ...s, human: i < people }));
}

export function offlineSetup(opts: {
  format: FormatId;
  tournament: TournamentKind;
  seats: SeatDraft[];
  difficulty: Difficulty;
  now?: number;
  seed?: number;
}): GameSetup {
  const styles = STYLES[opts.difficulty];
  let cpu = 0;
  const seats: SeatSetup[] = opts.seats.map((s) => ({
    name: s.name.trim(),
    color: s.color,
    emblem: s.emblem,
    control: s.human ? 'human' : 'cpu',
    ...(s.human ? {} : { cpuStyle: styles[cpu++ % styles.length]! }),
  }));
  return {
    seed: opts.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]!,
    rules: rulesFor(opts.format, { tournament: opts.tournament, clock: 'relaxed' }),
    seats,
    manualMatches: true,
    now: opts.now ?? Date.now(),
  };
}

export function quickSeats(team: TeamPick): SeatDraft[] {
  // the computer teams must not clash with yours
  return seatPeople(resizeSeats([{ ...team, human: true }], 4), 1);
}
