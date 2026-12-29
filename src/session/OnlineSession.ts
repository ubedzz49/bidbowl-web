import type { Command, GameEvent, GameView } from '@bidbowl/engine';
import { toast } from '../ui/toast';
import type { EmoteKey, GameSession, SessionSnapshot } from './types';

export interface GameTicket {
  gameId: string;
  seat: number;
  ticket: string;
  wsPath: string;
}

export type ServerMessage =
  | { t: 'hello'; now: number; view: GameView; seat: number; seatsOnline: number[] }
  | { t: 'update'; now: number; seq: number; view: GameView; events: GameEvent[] }
  | { t: 'reject'; id: number; code: string; message: string }
  | { t: 'pong'; ts: number; now: number }
  | { t: 'emote'; seat: number; key: EmoteKey }
  | { t: 'presence'; seatsOnline: number[] }
  | { t: 'bye'; reason: string };

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e?: unknown) => void) | null;
  onerror: ((e?: unknown) => void) | null;
}

export interface OnlineSessionOptions {
  ticket: GameTicket;
  url(ticket: GameTicket): string;
  createSocket?(url: string): SocketLike;
  /** asks GET /play/active for a fresh ticket; null means the game is over, throwing means try the old one */
  refreshTicket?(): Promise<GameTicket | null>;
  onReject?(message: string, code: string): void;
}

const OPEN = 1;
const MAX_TRIES = 10;
const PING_MS = 8000;
/** silence this long means the line is dead even if the socket still looks open, as after a switch from wifi to mobile data */
const SILENCE_MS = 18_000;
/** close reasons that no reconnect can fix */
const FINAL = /replaced|abandon|finish|gone|kick|invalid/i;

export class OnlineSession implements GameSession {
  readonly mode = 'online' as const;
  localSeats: number[];
  private snapshot!: SessionSnapshot;
  private ticket: GameTicket;
  private socket: SocketLike | null = null;
  private offset = 0;
  private bestRtt = Infinity;
  private cmdId = 0;
  private seq = -1;
  private tries = 0;
  private dead = false;
  private heardAt = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private ping: ReturnType<typeof setInterval> | null = null;
  private ready: { resolve(s: OnlineSession): void; reject(e: Error): void } | null = null;
  private readonly changeListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(e: GameEvent[], v: GameView) => void>();
  private readonly emoteListeners = new Set<(seat: number, key: EmoteKey) => void>();

  private constructor(private readonly opts: OnlineSessionOptions) {
    this.ticket = opts.ticket;
    this.localSeats = [opts.ticket.seat];
  }

  /** Resolves once the server has said hello, so there is always a view to draw. */
  static connect(opts: OnlineSessionOptions): Promise<OnlineSession> {
    const session = new OnlineSession(opts);
    return new Promise((resolve, reject) => {
      session.ready = { resolve, reject };
      session.open();
      if (typeof window !== 'undefined') {
        window.addEventListener('offline', session.onOffline);
        window.addEventListener('online', session.onOnline);
      }
    });
  }

  now = (): number => Date.now() + this.offset;

  getSnapshot = (): SessionSnapshot => this.snapshot;

  subscribe(onChange: () => void): () => void {
    this.changeListeners.add(onChange);
    return () => void this.changeListeners.delete(onChange);
  }

  onEvents(cb: (events: GameEvent[], view: GameView) => void): () => void {
    this.eventListeners.add(cb);
    return () => void this.eventListeners.delete(cb);
  }

  onEmote(cb: (seat: number, key: EmoteKey) => void): () => void {
    this.emoteListeners.add(cb);
    return () => void this.emoteListeners.delete(cb);
  }

  send(cmd: Command): void {
    if (!this.write({ t: 'cmd', id: ++this.cmdId, cmd })) this.reject('Reconnecting. Try again in a moment.', 'NOT_CONNECTED');
  }

  emote(key: EmoteKey): void {
    this.write({ t: 'emote', key });
  }

  private onOffline = (): void => {
    if (this.snapshot && this.socket) this.lost();
  };

  /** Back on a network: try now rather than after the rest of the wait. */
  private onOnline = (): void => {
    if (this.dead || !this.retry) return;
    clearTimeout(this.retry);
    this.retry = null;
    this.tries = 1;
    void this.reconnect();
  };

  private unplug(): void {
    this.dead = true;
    if (typeof window === 'undefined') return;
    window.removeEventListener('offline', this.onOffline);
    window.removeEventListener('online', this.onOnline);
  }

  leave(): void {
    this.unplug();
    this.stopTimers();
    this.drop();
    this.changeListeners.clear();
    this.eventListeners.clear();
    this.emoteListeners.clear();
  }

  private reject(message: string, code: string): void {
    (this.opts.onReject ?? ((m) => toast(m, 'bad')))(message, code);
  }

  private write(msg: object): boolean {
    if (this.socket?.readyState !== OPEN) return false;
    this.socket.send(JSON.stringify(msg));
    return true;
  }

  private open(): void {
    const create = this.opts.createSocket ?? ((url) => new WebSocket(url) as unknown as SocketLike);
    try {
      this.socket = create(this.opts.url(this.ticket));
    } catch {
      this.lost();
      return;
    }
    this.socket.onmessage = (e) => this.receive(e.data);
    this.socket.onclose = () => this.lost();
    this.socket.onerror = () => {};
  }

  private drop(): void {
    const s = this.socket;
    this.socket = null;
    if (!s) return;
    s.onmessage = s.onclose = s.onerror = null;
    s.close();
  }

  private stopTimers(): void {
    if (this.retry) clearTimeout(this.retry);
    if (this.ping) clearInterval(this.ping);
    this.retry = this.ping = null;
  }

  private lost(): void {
    this.stopTimers();
    this.drop();
    if (this.dead) return;
    if (this.tries >= MAX_TRIES) return this.end('Could not reach the game server.');
    this.set({ connection: 'reconnecting' });
    const wait = Math.min(8000, 500 * 2 ** this.tries);
    this.tries++;
    this.retry = setTimeout(() => void this.reconnect(), wait);
  }

  private lastTry = false;

  private async reconnect(): Promise<void> {
    if (this.opts.refreshTicket) {
      try {
        const fresh = await this.opts.refreshTicket();
        if (this.dead) return;
        if (fresh?.gameId === this.ticket.gameId) this.ticket = fresh;
        else if (this.lastTry) return this.end('This game has ended.');
        // the match may have ended while we were cut off: the server still shows the result for a few minutes
        else this.lastTry = true;
      } catch {
        /* server unreachable: retry with the ticket we have */
      }
    }
    if (!this.dead) this.open();
  }

  private end(why: string): void {
    this.unplug();
    this.stopTimers();
    this.drop();
    this.set({ connection: 'closed' });
    this.ready?.reject(new Error(why));
    this.ready = null;
  }

  private set(patch: Partial<SessionSnapshot>): void {
    if (!this.snapshot) return;
    this.snapshot = { ...this.snapshot, ...patch };
    this.changeListeners.forEach((l) => l());
  }

  private sendPing = (): void => {
    if (Date.now() - this.heardAt > SILENCE_MS) return this.lost();
    this.write({ t: 'ping', ts: Date.now() });
  };

  private receive(raw: unknown): void {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(String(raw)) as ServerMessage;
    } catch {
      return;
    }
    this.heardAt = Date.now();
    switch (msg.t) {
      case 'hello':
        this.tries = 0;
        this.lastTry = false;
        this.seq = -1;
        // rough until the first pong measures the round trip
        if (this.bestRtt === Infinity) this.offset = msg.now - Date.now();
        this.localSeats = [msg.seat];
        this.snapshot = { view: msg.view, online: msg.seatsOnline, connection: 'ok' };
        this.changeListeners.forEach((l) => l());
        if (this.ping) clearInterval(this.ping);
        this.sendPing();
        this.ping = setInterval(this.sendPing, PING_MS);
        this.ready?.resolve(this);
        this.ready = null;
        break;
      case 'update':
        if (msg.seq <= this.seq || !this.snapshot) return;
        this.seq = msg.seq;
        this.set({ view: msg.view, connection: 'ok' });
        if (msg.events.length) this.eventListeners.forEach((l) => l(msg.events, msg.view));
        break;
      case 'pong': {
        const rtt = Date.now() - msg.ts;
        // the fastest round trip gives the best estimate; let it age so drift is corrected
        if (rtt <= this.bestRtt * 1.25) {
          this.offset = msg.now + rtt / 2 - Date.now();
          this.bestRtt = Math.min(this.bestRtt, rtt);
        }
        break;
      }
      case 'presence':
        this.set({ online: msg.seatsOnline });
        break;
      case 'reject':
        this.reject(msg.message, msg.code);
        break;
      case 'emote':
        this.emoteListeners.forEach((l) => l(msg.seat, msg.key));
        break;
      case 'bye':
        if (FINAL.test(msg.reason)) {
          this.end(msg.reason === 'replaced' ? 'This game was opened somewhere else.' : 'This game has ended.');
        } else this.lost();
        break;
    }
  }
}
