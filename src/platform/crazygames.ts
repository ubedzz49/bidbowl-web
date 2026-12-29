import { cleanRoomCode, copyText, local } from './common';
import type { PlatformAdapter } from './types';

interface AdCallbacks {
  adStarted(): void;
  adFinished(): void;
  adError(error: unknown): void;
}
/** The parts of SDK v3 we use. https://docs.crazygames.com/sdk/ */
export interface CrazySdk {
  init(): Promise<void>;
  game: {
    loadingStart(): void;
    loadingStop(): void;
    gameplayStart(): void;
    gameplayStop(): void;
    happytime(): void;
    settings?: { muteAudio?: boolean };
    addSettingsChangeListener(fn: (s: { muteAudio?: boolean }) => void): void;
    removeSettingsChangeListener(fn: (s: { muteAudio?: boolean }) => void): void;
    inviteLink(params: Record<string, string>): string;
    inviteParams?: Record<string, string> | null;
    isInstantMultiplayer?: boolean;
  };
  user: {
    isUserAccountAvailable?: boolean;
    getUser(): Promise<{ username: string; profilePictureUrl?: string } | null>;
    getUserToken(): Promise<string>;
  };
  data: { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
  ad: { requestAd(type: 'midgame' | 'rewarded', callbacks: AdCallbacks): void };
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazySdk };
  }
}

const AD_TIMEOUT_MS = 120_000;
const INIT_TIMEOUT_MS = 6_000;

export function createCrazyGamesAdapter(getSdk: () => CrazySdk | undefined = () => window.CrazyGames?.SDK): PlatformAdapter {
  let sdk: CrazySdk | undefined;
  let playing = false;

  /** A missing or failing SDK must never break the game. */
  const safe = <T>(fn: (s: CrazySdk) => T, fallback: T): T => {
    try {
      return sdk ? fn(sdk) : fallback;
    } catch {
      return fallback;
    }
  };

  const ad = (type: 'midgame' | 'rewarded', hooks?: { onStart?(): void; onEnd?(): void }) =>
    new Promise<boolean>((resolve) => {
      let started = false;
      let done = false;
      const finish = (watched: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (started) hooks?.onEnd?.();
        resolve(watched);
      };
      const timer = setTimeout(() => finish(false), AD_TIMEOUT_MS);
      const asked = safe((s) => {
        s.ad.requestAd(type, {
          adStarted: () => {
            started = true;
            hooks?.onStart?.();
          },
          adFinished: () => finish(true),
          adError: () => finish(false),
        });
        return true;
      }, false);
      if (!asked) finish(false);
    });

  return {
    shell: 'portal',
    async init() {
      try {
        const candidate = getSdk();
        if (!candidate) return;
        await Promise.race([
          candidate.init(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('sdk init timeout')), INIT_TIMEOUT_MS)),
        ]);
        sdk = candidate;
      } catch {
        sdk = undefined;
      }
    },
    loadingStart: () => safe((s) => s.game.loadingStart(), undefined),
    loadingStop: () => safe((s) => s.game.loadingStop(), undefined),
    gameplayStart() {
      if (playing) return;
      playing = true;
      safe((s) => s.game.gameplayStart(), undefined);
    },
    gameplayStop() {
      if (!playing) return;
      playing = false;
      safe((s) => s.game.gameplayStop(), undefined);
    },
    happyTime: () => safe((s) => s.game.happytime(), undefined),
    async getUser() {
      try {
        if (!sdk?.user.isUserAccountAvailable) return null;
        const u = await sdk.user.getUser();
        return u ? { name: u.username, avatar: u.profilePictureUrl } : null;
      } catch {
        return null;
      }
    },
    async getUserToken() {
      try {
        if (!sdk?.user.isUserAccountAvailable) return null;
        return (await sdk.user.getUserToken()) || null;
      } catch {
        return null;
      }
    },
    async showInterstitial(hooks) {
      await ad('midgame', hooks);
    },
    showRewarded: (hooks) => ad('rewarded', hooks),
    async saveItem(key, value) {
      // the SDK keeps data per portal account; a copy in this browser would leak to the next person who signs in here
      if (!sdk) return local.set(key, value);
      safe((s) => (value === null ? s.data.removeItem(`bidbowl.${key}`) : s.data.setItem(`bidbowl.${key}`, value)), undefined);
    },
    async loadItem(key) {
      return sdk ? safe((s) => s.data.getItem(`bidbowl.${key}`), null) : local.get(key);
    },
    async invite(code) {
      const link = safe((s) => s.game.inviteLink({ roomId: code }), '');
      return (await copyText(link || code)) ? 'copied' : 'failed';
    },
    incomingRoomCode: () => safe((s) => cleanRoomCode(s.game.inviteParams?.roomId), null),
    instantMultiplayer: () => safe((s) => s.game.isInstantMultiplayer === true, false),
    muted: () => safe((s) => s.game.settings?.muteAudio === true, false),
    onMuteChange(cb) {
      const listener = (settings: { muteAudio?: boolean }) => cb(settings.muteAudio === true);
      safe((s) => s.game.addSettingsChangeListener(listener), undefined);
      return () => safe((s) => s.game.removeSettingsChangeListener(listener), undefined);
    },
    haptic() {},
    onBack: () => () => {},
  };
}
