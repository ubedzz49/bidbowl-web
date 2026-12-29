import type { Command, GameEvent, GameView } from '@bidbowl/engine';

export type EmoteKey = 'gg' | 'wow' | 'sweat' | 'laugh' | 'fire' | 'clap';
export type Connection = 'ok' | 'reconnecting' | 'closed';

export interface SessionSnapshot {
  view: GameView;
  online: number[];
  connection: Connection;
}

/** Strategy: hides whether the engine runs in this tab or on the game server. */
export interface GameSession {
  readonly mode: 'local' | 'online';
  /** Returns the same object until something changes, so it works with useSyncExternalStore. */
  getSnapshot(): SessionSnapshot;
  subscribe(onChange: () => void): () => void;
  onEvents(cb: (events: GameEvent[], view: GameView) => void): () => void;
  send(cmd: Command): void;
  /** server-corrected or pausable clock */
  now(): number;
  pause?(): void;
  resume?(): void;
  /** seats this device controls */
  localSeats: number[];
  leave(): void;
  /** online only */
  emote?(key: EmoteKey): void;
  onEmote?(cb: (seat: number, key: EmoteKey) => void): () => void;
}
