// @vitest-environment jsdom
import { createGame, rulesFor, step, validateTeamName, type GameState } from '@bidbowl/engine';
import { describe, expect, it } from 'vitest';
import { offlineSetup, quickSeats, resizeSeats } from '../src/app/setup';
import { EMPTY_CAREER, recordGame } from '../src/store/career';
import { CLUB_NAMES } from '../src/store/profile';

describe('offline setup', () => {
  it('only offers club names the engine accepts', () => {
    for (const name of CLUB_NAMES) expect(validateTeamName(name), name).toMatchObject({ ok: true });
  });

  it('gives every seat its own name, colour and emblem', () => {
    const seats = resizeSeats([], 8);
    for (const key of ['name', 'color', 'emblem'] as const) expect(new Set(seats.map((s) => s[key])).size).toBe(8);
  });

  it('builds a game the engine accepts: one person against three computers', () => {
    const setup = offlineSetup({ format: 'blitz', tournament: 'knockout', difficulty: 'normal', seats: quickSeats({ name: 'My Side', color: '#E5402A', emblem: 'star' }) });
    expect(setup.seats.map((s) => s.control)).toEqual(['human', 'cpu', 'cpu', 'cpu']);
    expect(setup.rules).toMatchObject(rulesFor('blitz', { clock: 'relaxed' }));
    expect(createGame(setup).teams).toHaveLength(4);
  });

  it('records a finished tournament in the career', () => {
    const setup = offlineSetup({ format: 'blitz', tournament: 'knockout', difficulty: 'easy', seats: resizeSeats([], 2), seed: 7, now: 0 });
    let state: GameState = createGame(setup);
    let now = 0;
    state = step(state, { type: 'AUTO_AUCTION' }, now).state;
    for (let i = 0; i < 200 && state.phase !== 'finished'; i++) {
      now += 60_000;
      const next = state.fixtures.find((f) => f.status === 'ready');
      state = step(state, next ? { type: 'SIM_MATCH', matchId: next.id } : { type: 'TICK' }, now).state;
    }
    expect(state.phase).toBe('finished');
    const career = recordGame(EMPTY_CAREER, state, [state.awards!.champion], 1);
    expect(career).toMatchObject({ games: 1, titles: 1, bestRank: 1 });
    expect(career.achievements).toHaveProperty('champion');
    expect(career.history).toHaveLength(1);
  });
});
