import { createGame, nextWakeAt, step, viewFor, type Command, type GameEvent, type GameSetup, type GameState, type GameView } from '@bidbowl/engine';
import { toast } from '../ui/toast';
import type { GameSession, SessionSnapshot } from './types';

export interface SaveGame {
  v: 1;
  state: GameState;
  clock: number;
  localSeats: number[];
  savedAt: number;
}

export interface LocalSessionOptions {
  /** write the save, or delete it with null */
  persist(save: SaveGame | null): void;
  onFinished?(state: GameState, localSeats: number[]): void;
  onReject?(message: string, code: string): void;
}

const SAVE_EVERY_MS = 2000;
const MIN_WAIT_MS = 16;

/** Runs the engine in this tab against a clock that stops while the game is paused or hidden. */
export class LocalSession implements GameSession {
  readonly mode = 'local' as const;
  localSeats: number[];
  private state: GameState;
  private snapshot!: SessionSnapshot;
  private virtual: number;
  private resumedAt: number;
  private menuPaused = false;
  private hidden = false;
  private closed = false;
  private wake: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private phaseKey = '';
  private readonly changeListeners = new Set<() => void>();
  private readonly eventListeners = new Set<(e: GameEvent[], v: GameView) => void>();
  private readonly queue: Command[] = [];
  private draining = false;

  private constructor(
    state: GameState,
    clock: number,
    localSeats: number[],
    private readonly opts: LocalSessionOptions,
  ) {
    this.state = state;
    this.virtual = clock;
    this.resumedAt = Date.now();
    this.localSeats = localSeats;
    this.publish();
    this.phaseKey = keyOf(state);
    if (typeof document !== 'undefined') {
      this.hidden = document.hidden;
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('pagehide', this.save);
    }
    this.save();
    this.schedule();
  }

  static create(setup: GameSetup, opts: LocalSessionOptions): LocalSession {
    const seats = setup.seats.flatMap((s, i) => (s.control === 'human' ? [i] : []));
    return new LocalSession(createGame(setup), setup.now, seats, opts);
  }

  static restore(save: SaveGame, opts: LocalSessionOptions): LocalSession {
    return new LocalSession(save.state, save.clock, save.localSeats, opts);
  }

  private get paused(): boolean {
    return this.menuPaused || this.hidden;
  }

  now = (): number => (this.paused || this.closed ? this.virtual : this.virtual + (Date.now() - this.resumedAt));

  getSnapshot = (): SessionSnapshot => this.snapshot;

  subscribe(onChange: () => void): () => void {
    this.changeListeners.add(onChange);
    return () => void this.changeListeners.delete(onChange);
  }

  onEvents(cb: (events: GameEvent[], view: GameView) => void): () => void {
    this.eventListeners.add(cb);
    return () => void this.eventListeners.delete(cb);
  }

  send(cmd: Command): void {
    if (this.closed) return;
    this.queue.push(cmd);
    this.drain();
  }

  pause(): void {
    this.setPaused(() => (this.menuPaused = true));
  }

  resume(): void {
    this.setPaused(() => (this.menuPaused = false));
  }

  leave(): void {
    if (this.closed) return;
    this.save();
    this.virtual = this.now();
    this.closed = true;
    this.clearTimers();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
      window.removeEventListener('pagehide', this.save);
    }
    this.changeListeners.clear();
    this.eventListeners.clear();
  }

  private setPaused(change: () => void): void {
    const before = this.now();
    change();
    this.virtual = before;
    this.resumedAt = Date.now();
    if (this.paused) {
      this.clearWake();
      this.save();
    } else this.schedule();
  }

  private onVisibility = (): void => this.setPaused(() => (this.hidden = document.hidden));

  /** Commands sent from inside a listener wait their turn, so events arrive in order. */
  private drain(): void {
    if (this.draining) return;
    this.draining = true;
    try {
      let cmd: Command | undefined;
      while (!this.closed && (cmd = this.queue.shift())) this.apply(cmd);
    } finally {
      this.draining = false;
    }
    this.schedule();
  }

  private apply(cmd: Command): void {
    const result = step(this.state, cmd, this.now());
    if (result.error) {
      if (cmd.type !== 'TICK') (this.opts.onReject ?? ((m) => toast(m, 'bad')))(result.error.message, result.error.code);
      return;
    }
    if (result.state === this.state && result.events.length === 0) return;
    const wasFinished = this.state.phase === 'finished';
    this.state = result.state;
    this.publish();
    this.changeListeners.forEach((l) => l());
    if (result.events.length) this.eventListeners.forEach((l) => l(result.events, this.snapshot.view));
    if (!wasFinished && this.state.phase === 'finished') this.opts.onFinished?.(this.state, this.localSeats);
    this.autosave();
  }

  private publish(): void {
    const seat = this.localSeats.length === 1 ? this.localSeats[0]! : null;
    this.snapshot = { view: viewFor(this.state, seat), online: this.localSeats, connection: 'ok' };
  }

  private schedule(): void {
    this.clearWake();
    if (this.closed || this.paused) return;
    const at = nextWakeAt(this.state);
    if (at === null) return;
    this.wake = setTimeout(() => this.send({ type: 'TICK' }), Math.max(MIN_WAIT_MS, at - this.now()));
  }

  private autosave(): void {
    const key = keyOf(this.state);
    if (key !== this.phaseKey) {
      this.phaseKey = key;
      this.save();
    } else this.saveTimer ??= setTimeout(this.save, SAVE_EVERY_MS);
  }

  private save = (): void => {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    if (this.closed) return;
    this.opts.persist(
      this.state.phase === 'finished'
        ? null
        : { v: 1, state: this.state, clock: this.now(), localSeats: this.localSeats, savedAt: Date.now() },
    );
  };

  private clearWake(): void {
    if (this.wake) clearTimeout(this.wake);
    this.wake = null;
  }

  private clearTimers(): void {
    this.clearWake();
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
  }
}

/** Changes whenever the game moves to a new screen or a new lot. */
function keyOf(s: GameState): string {
  const matches = Object.values(s.matches)
    .map((m) => `${m.id}:${m.phase}:${m.current}`)
    .join(',');
  return `${s.phase}|${s.auction.lot?.playerId ?? ''}:${s.auction.lot?.status ?? ''}|${matches}`;
}
