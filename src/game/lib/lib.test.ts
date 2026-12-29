import { createGame, getPlayer, PLAYERS, step, viewFor, type GameState, type Innings } from '@bidbowl/engine';
import { describe, expect, it } from 'vitest';
import { offlineSetup, resizeSeats } from '../../app/setup';
import { nextStep, STEPS } from '../../tutorial/steps';
import { needs, paddle, seatForKey } from './auction';
import { focusMatch, nextFixture, stillIn } from './flow';
import { move, toggle } from './lineup';
import { batAt, bowlAt, chase, overBalls, scoreAt } from './match';
import { bestBuy, gradeFor, strength } from './squad';
import { markerAt, timingValue } from './timing';

const NOW = 1_000_000;
const start = (): GameState => {
  const seats = resizeSeats([], 4).map((s, i) => ({ ...s, human: i === 0 }));
  return createGame(offlineSetup({ format: 'blitz', tournament: 'knockout', seats, difficulty: 'normal', seed: 3, now: NOW }));
};
const run = (s: GameState, cmd: Parameters<typeof step>[1]): GameState => {
  const r = step(s, cmd, NOW);
  expect(r.error).toBeUndefined();
  return r.state;
};

describe('auction helpers', () => {
  it('offers the opening price, then says you lead', () => {
    let s = start();
    const before = paddle(viewFor(s, 0), 0);
    expect(before).toMatchObject({ canBid: true, leading: false, note: null });
    expect(before.amount).toBe(getPlayer(s.auction.lot!.playerId).basePrice);
    s = run(s, { type: 'BID', seat: 0, amount: before.amount });
    const after = paddle(viewFor(s, 0), 0);
    if (s.auction.lot?.status === 'open') expect(after).toMatchObject({ canBid: false, leading: true, note: 'You hold the top bid' });
  });

  it('explains an empty purse in plain words', () => {
    const view = viewFor(start(), 0);
    const poor = { ...view, teams: view.teams.map((t) => ({ ...t, purse: 0 })) };
    expect(paddle(poor, 0).note).toBe('Not enough money left');
  });

  it('counts what a finished squad holds', () => {
    const s = run(start(), { type: 'AUTO_AUCTION' });
    const n = needs(viewFor(s, 0), 0);
    expect(n.have).toBeGreaterThanOrEqual(n.min);
    expect(n.keepers).toBeGreaterThanOrEqual(1);
    expect(n.bowlers).toBeGreaterThanOrEqual(n.bowlersMin);
  });

  it('maps number keys to local seats only', () => {
    expect(seatForKey('2', [0, 1])).toBe(1);
    expect(seatForKey('3', [0, 1])).toBeNull();
    expect(seatForKey('p', [0])).toBeNull();
  });
});

describe('squad review', () => {
  it('grades a squad and finds a bought player as best buy', () => {
    const s = run(start(), { type: 'AUTO_AUCTION' });
    const view = viewFor(s, 0);
    expect(strength(view, 0).grade).toMatch(/^(A\+|A|B\+|B|C|D)$/);
    expect(bestBuy(view.teams[0]!.squad)?.auto).toBeFalsy();
    expect(bestBuy([{ playerId: PLAYERS[0]!.id, price: 0, auto: true }])).toBeNull();
    expect(gradeFor(95)).toBe('A+');
    expect(gradeFor(10)).toBe('D');
  });
});

describe('tournament focus', () => {
  it('puts my live match on screen and leaves the hub otherwise', () => {
    let s = run(start(), { type: 'AUTO_AUCTION' });
    s = run(s, { type: 'READY', seat: 0 });
    let view = viewFor(s, 0);
    expect(focusMatch(view, [0], null)).toBeNull();
    const mine = nextFixture(view, [0])!;
    expect([mine.home, mine.away]).toContain(0);
    s = run(s, { type: 'START_MATCH', matchId: mine.id });
    view = viewFor(s, 0);
    expect(focusMatch(view, [0], null)).toBe(mine.id);
    expect(stillIn(view, 0)).toBe(true);
    s = run(s, { type: 'SIM_MATCH', matchId: mine.id });
    expect(focusMatch(viewFor(s, 0), [0], null)).toBeNull();
  });
});

describe('scoreboard', () => {
  const ball = (n: number, over: number, ballInOver: number, runs: number, total: number, wicket: 'bowled' | null = null) => ({
    n, over, ballInOver, runs, total, wicket, wickets: wicket ? 1 : 0, strikerId: 1, nonStrikerId: 2, bowlerId: 9,
    intent: 'attack' as const, delivery: 'good' as const, angle: 0, power: 1, edge: 'even' as const,
  });
  const inn = { balls: [ball(1, 0, 1, 4, 4), ball(2, 0, 2, 6, 10), ball(3, 0, 3, 0, 10, 'bowled')], target: 20, maxOvers: 5 } as unknown as Innings;

  it('only shows the balls that have landed', () => {
    expect(scoreAt(inn, 1)).toEqual({ runs: 4, wickets: 0, balls: 1 });
    expect(batAt(inn.balls, 2, 1)).toEqual({ runs: 10, balls: 2, fours: 1, sixes: 1 });
    expect(bowlAt(inn.balls, 3, 9)).toEqual({ balls: 3, runs: 10, wickets: 1 });
    expect(overBalls(inn.balls, 2, false)).toHaveLength(2);
  });

  it('works out the chase', () => {
    expect(chase(inn, scoreAt(inn, 2))).toEqual({ need: 10, ballsLeft: 28, required: (10 / 28) * 6 });
  });
});

describe('line-up and timing', () => {
  it('adds up to the side size, removes and reorders', () => {
    expect(toggle([1, 2], 3, 2)).toEqual([1, 2]);
    expect(toggle([1, 2], 1, 2)).toEqual([2]);
    expect(move([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });

  it('sweeps there and back, best in the middle', () => {
    expect(markerAt(0, 900)).toBe(0);
    expect(markerAt(900, 900)).toBe(1);
    expect(markerAt(1350, 900)).toBeCloseTo(0.5);
    expect(timingValue(0.5)).toBe(1);
    expect(timingValue(0)).toBe(0);
  });

  it('coaches the first unseen control that is on screen', () => {
    expect(nextStep(['bid'], (t) => t === 'bid' || t === 'pass')?.id).toBe('pass');
    expect(nextStep(STEPS.map((s) => s.id), () => true)).toBeNull();
  });
});
