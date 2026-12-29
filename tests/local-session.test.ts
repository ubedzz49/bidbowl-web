// @vitest-environment jsdom
import { rulesFor, type GameSetup } from '@bidbowl/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalSession, type SaveGame } from '../src/session/LocalSession';

const setup = (humans = 1): GameSetup => ({
  seed: 42,
  now: Date.now(),
  manualMatches: true,
  rules: rulesFor('blitz', { clock: 'relaxed' }),
  seats: ['Gully Giants', 'Monsoon Mules', 'Harbour Gulls', 'Kite Street CC'].map((name, i) => ({
    name,
    color: ['#E5402A', '#F5860A', '#F4C20D', '#2F7DE1'][i]!,
    emblem: 'star',
    control: i < humans ? 'human' : 'cpu',
    cpuStyle: 'balanced',
  })),
});

let saved: SaveGame | null = null;
let writes = 0;
const persist = (s: SaveGame | null) => {
  saved = s && (JSON.parse(JSON.stringify(s)) as SaveGame);
  writes++;
};

const hide = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('LocalSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    saved = null;
    writes = 0;
    hide(false);
  });
  afterEach(() => vi.useRealTimers());

  it('runs the auction on its own clock and saves as it goes', () => {
    const s = LocalSession.create(setup(), { persist });
    const events: string[] = [];
    s.onEvents((e) => events.push(...e.map((x) => x.type)));
    expect(saved).not.toBeNull();
    vi.advanceTimersByTime(30_000);
    expect(events).toContain('LOT_OPENED');
    expect(events.some((e) => e === 'LOT_SOLD' || e === 'LOT_UNSOLD')).toBe(true);
    expect(s.getSnapshot().view.you).toBe(0);
    s.leave();
  });

  it('stops time while paused or hidden', () => {
    const s = LocalSession.create(setup(), { persist });
    vi.advanceTimersByTime(2000);
    s.pause();
    const at = s.now();
    const snapshot = s.getSnapshot();
    vi.advanceTimersByTime(60_000);
    expect(s.now()).toBe(at);
    expect(s.getSnapshot()).toBe(snapshot);
    hide(true);
    s.resume();
    vi.advanceTimersByTime(5000);
    expect(s.now()).toBe(at); // still hidden
    hide(false);
    vi.advanceTimersByTime(1000);
    expect(s.now()).toBe(at + 1000);
    s.leave();
  });

  it('resumes from the save with the clock where it stopped', () => {
    const first = LocalSession.create(setup(), { persist });
    vi.advanceTimersByTime(12_000);
    first.leave();
    const kept = saved!;
    vi.advanceTimersByTime(3_600_000);
    const again = LocalSession.restore(kept, { persist });
    expect(again.now()).toBe(kept.clock);
    expect(again.getSnapshot().view.auction.lot?.playerId).toBe(kept.state.auction.lot?.playerId);
    expect(again.localSeats).toEqual([0]);
    vi.advanceTimersByTime(20_000);
    expect(again.getSnapshot().view.auction.log.length).toBeGreaterThan(kept.state.auction.log.length);
    again.leave();
  });

  it('writes at most every two seconds between phase changes', () => {
    const s = LocalSession.create(setup(), { persist });
    writes = 0;
    vi.advanceTimersByTime(20_000);
    const lots = s.getSnapshot().view.auction.log.length + 1;
    expect(writes).toBeGreaterThan(0);
    expect(writes).toBeLessThanOrEqual(lots * 3 + 10);
    s.leave();
  });

  it('supports several people on one device and hides private state from none of their seats', () => {
    const s = LocalSession.create(setup(2), { persist });
    expect(s.localSeats).toEqual([0, 1]);
    expect(s.getSnapshot().view.you).toBeNull();
    s.leave();
  });

  it('reports rejected commands and keeps the state', () => {
    const onReject = vi.fn();
    const s = LocalSession.create(setup(), { persist, onReject });
    const before = s.getSnapshot();
    s.send({ type: 'BID', seat: 0, amount: 1 });
    expect(onReject).toHaveBeenCalledOnce();
    expect(s.getSnapshot()).toBe(before);
    s.leave();
  });

  it('plays a whole tournament and deletes the save at the end', () => {
    const onFinished = vi.fn();
    const s = LocalSession.create(setup(), { persist, onFinished });
    s.send({ type: 'AUTO_AUCTION' });
    s.send({ type: 'READY', seat: 0 });
    vi.advanceTimersByTime(1000);
    for (let i = 0; i < 40 && s.getSnapshot().view.phase !== 'finished'; i++) {
      const view = s.getSnapshot().view;
      const next = view.fixtures.find((f) => f.status === 'ready');
      if (next) s.send({ type: 'SIM_MATCH', matchId: next.id });
      vi.advanceTimersByTime(5000);
    }
    expect(s.getSnapshot().view.phase).toBe('finished');
    expect(onFinished).toHaveBeenCalledOnce();
    expect(saved).toBeNull();
    s.leave();
  });
});
