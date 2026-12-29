import { cleanRoomCode, copyText, local } from './common';
import type { HapticKind, PlatformAdapter, Shell } from './types';

const PATTERNS: Record<HapticKind, number | number[]> = { tap: 8, heavy: 28, success: [12, 40, 18], warning: [30, 40, 30] };

function detectShell(): Shell {
  const forced = import.meta.env.DEV ? new URLSearchParams(location.search).get('shell') : null;
  if (forced === 'app' || forced === 'portal' || forced === 'web') return forced;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return standalone ? 'app' : 'web';
}

export function createWebAdapter(): PlatformAdapter {
  return {
    shell: detectShell(),
    async init() {},
    loadingStart() {},
    loadingStop() {},
    gameplayStart() {},
    gameplayStop() {},
    happyTime() {},
    async getUser() {
      return null;
    },
    async getUserToken() {
      return null;
    },
    async showInterstitial() {},
    async showRewarded() {
      return false;
    },
    async saveItem(key, value) {
      local.set(key, value);
    },
    async loadItem(key) {
      return local.get(key);
    },
    async invite(code) {
      const url = `${location.origin}${location.pathname}?room=${code}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Bid & Bowl', text: `Join my auction. Room code ${code}`, url });
          return 'shared';
        } catch (e) {
          if ((e as Error).name === 'AbortError') return 'shared';
        }
      }
      return (await copyText(url)) ? 'copied' : 'failed';
    },
    incomingRoomCode: () => cleanRoomCode(new URLSearchParams(location.search).get('room')),
    instantMultiplayer: () => false,
    muted: () => false,
    onMuteChange: () => () => {},
    haptic(kind) {
      try {
        navigator.vibrate?.(PATTERNS[kind]);
      } catch {
        /* not supported */
      }
    },
    onBack: () => () => {},
  };
}
