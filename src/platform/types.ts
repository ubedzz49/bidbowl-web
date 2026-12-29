export type Shell = 'web' | 'app' | 'portal';
export type HapticKind = 'tap' | 'heavy' | 'success' | 'warning';

export interface PlatformUser {
  name: string;
  avatar?: string;
}

/** Adapter: everything that differs between the website, the CrazyGames portal and the Android app. */
export interface PlatformAdapter {
  readonly shell: Shell;
  init(): Promise<void>;
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happyTime(): void;
  getUser(): Promise<PlatformUser | null>;
  getUserToken(): Promise<string | null>;
  /** Resolves when the ad is over or could not run. Never rejects. */
  showInterstitial(hooks?: { onStart?(): void; onEnd?(): void }): Promise<void>;
  /** true only if the whole ad was watched */
  showRewarded(hooks?: { onStart?(): void; onEnd?(): void }): Promise<boolean>;
  saveItem(key: string, value: string | null): Promise<void>;
  loadItem(key: string): Promise<string | null>;
  /** shares a room invite; 'copied' means the link went to the clipboard */
  invite(roomCode: string): Promise<'shared' | 'copied' | 'failed'>;
  incomingRoomCode(): string | null;
  /** true when the player came in expecting a multiplayer lobby straight away */
  instantMultiplayer(): boolean;
  muted(): boolean;
  onMuteChange(cb: (muted: boolean) => void): () => void;
  haptic(kind: HapticKind): void;
  /** hardware back button; no-op where there is none */
  onBack(cb: () => void): () => void;
}
