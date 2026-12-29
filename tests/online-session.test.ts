// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnlineSession, type GameTicket, type OnlineSessionOptions, type ServerMessage, type SocketLike } from '../src/session/OnlineSession';

class FakeSocket implements SocketLike {
  readyState = 1;
  sent: { t: string; [k: string]: unknown }[] = [];
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  constructor(readonly url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
  }
  say(m: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  die() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const ticket: GameTicket = { gameId: 'g1', seat: 2, ticket: 'aaa', wsPath: '/api/game/ws' };
const view = (phase: string) => ({ phase }) as never;
const hello = (now = Date.now()): ServerMessage => ({ t: 'hello', now, view: view('auction'), seat: 2, seatsOnline: [0, 2] });

let sockets: FakeSocket[] = [];
const connect = async (extra: Partial<OnlineSessionOptions> = {}, serverNow?: number) => {
  const promise = OnlineSession.connect({ ticket, url: (t) => `ws://x${t.wsPath}?ticket=${t.ticket}`, createSocket: (u) => (sockets.push(new FakeSocket(u)), sockets.at(-1)!), ...extra });
  sockets[0]!.say(hello(serverNow));
  return promise;
};

describe('OnlineSession', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
  });
  afterEach(() => vi.useRealTimers());

  it('takes its view and clock from the server', async () => {
    const s = await connect({}, Date.now() + 5000);
    expect(s.localSeats).toEqual([2]);
    expect(s.getSnapshot()).toMatchObject({ connection: 'ok', online: [0, 2] });
    expect(s.now() - Date.now()).toBe(5000);
    const ping = sockets[0]!.sent.find((m) => m.t === 'ping') as unknown as { ts: number };
    vi.advanceTimersByTime(200);
    sockets[0]!.say({ t: 'pong', ts: ping.ts, now: Date.now() + 7000 });
    expect(s.now() - Date.now()).toBe(7100);
    s.leave();
  });

  it('numbers commands, applies updates in order and passes on rejections', async () => {
    const onReject = vi.fn();
    const s = await connect({ onReject });
    const seen: string[] = [];
    s.onEvents((e) => seen.push(...e.map((x) => x.type)));
    s.send({ type: 'PASS', seat: 2 });
    s.send({ type: 'PASS', seat: 2 });
    expect(sockets[0]!.sent.filter((m) => m.t === 'cmd').map((m) => m.id)).toEqual([1, 2]);
    sockets[0]!.say({ t: 'update', now: 0, seq: 5, view: view('squads'), events: [{ type: 'SEAT_PASSED', seat: 2 }] });
    sockets[0]!.say({ t: 'update', now: 0, seq: 4, view: view('auction'), events: [{ type: 'SEAT_PASSED', seat: 1 }] });
    expect(s.getSnapshot().view.phase).toBe('squads');
    expect(seen).toEqual(['SEAT_PASSED']);
    sockets[0]!.say({ t: 'reject', id: 2, code: 'STALE', message: 'Too late' });
    expect(onReject).toHaveBeenCalledWith('Too late', 'STALE');
    s.leave();
  });

  it('reconnects with a fresh ticket and backs off', async () => {
    const s = await connect({ refreshTicket: async () => ({ ...ticket, ticket: 'bbb' }) });
    sockets[0]!.die();
    expect(s.getSnapshot().connection).toBe('reconnecting');
    await vi.advanceTimersByTimeAsync(500);
    expect(sockets[1]!.url).toContain('ticket=bbb');
    sockets[1]!.die();
    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    sockets[2]!.say(hello());
    expect(s.getSnapshot().connection).toBe('ok');
    s.leave();
  });

  it('gives up after ten tries', async () => {
    const s = await connect();
    for (let i = 0; i <= 10; i++) {
      sockets.at(-1)!.die();
      await vi.advanceTimersByTimeAsync(8000);
    }
    expect(sockets).toHaveLength(11);
    expect(s.getSnapshot().connection).toBe('closed');
  });

  it('closes when the game is gone or the seat was taken over', async () => {
    const gone = await connect({ refreshTicket: async () => null });
    sockets[0]!.die();
    await vi.advanceTimersByTimeAsync(500);
    // one more go with the old ticket, in case only the result screen is left to see
    expect(sockets).toHaveLength(2);
    sockets[1]!.say({ t: 'bye', reason: 'gone' });
    expect(gone.getSnapshot().connection).toBe('closed');
    sockets = [];
    const replaced = await connect();
    sockets[0]!.say({ t: 'bye', reason: 'replaced' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(replaced.getSnapshot().connection).toBe('closed');
    expect(sockets).toHaveLength(1);
  });

  it('notices a dead line that still looks open, and hurries when the network returns', async () => {
    const s = await connect();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.getSnapshot().connection).toBe('reconnecting');
    const before = sockets.length;
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(sockets.length).toBeGreaterThanOrEqual(before);
    sockets.at(-1)!.say(hello());
    expect(s.getSnapshot().connection).toBe('ok');
    window.dispatchEvent(new Event('offline'));
    expect(s.getSnapshot().connection).toBe('reconnecting');
    s.leave();
  });

  it('stops for good when left', async () => {
    const s = await connect();
    s.leave();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sockets).toHaveLength(1);
  });
});
