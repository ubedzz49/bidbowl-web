import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { StatusBar } from '@capacitor/status-bar';
import { cleanRoomCode, copyText, local } from './common';
import type { PlatformAdapter } from './types';

const quiet = async (fn: () => Promise<unknown>): Promise<void> => {
  try {
    await fn();
  } catch {
    /* a missing native plugin must not break the game */
  }
};

export function createNativeAdapter(): PlatformAdapter {
  let launchCode: string | null = null;
  return {
    shell: 'app',
    async init() {
      await quiet(() => StatusBar.hide());
      await quiet(async () => {
        const url = (await App.getLaunchUrl())?.url;
        if (url) launchCode = cleanRoomCode(new URL(url).searchParams.get('room'));
      });
    },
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
      await quiet(() => (value === null ? Preferences.remove({ key }) : Preferences.set({ key, value })));
    },
    async loadItem(key) {
      try {
        return (await Preferences.get({ key })).value ?? local.get(key);
      } catch {
        return local.get(key);
      }
    },
    async invite(code) {
      const site = import.meta.env.VITE_PUBLIC_URL;
      const text = `Join my Bid & Bowl auction. Room code ${code}`;
      try {
        await Share.share({ title: 'Bid & Bowl', text, ...(site ? { url: `${site}?room=${code}` } : {}) });
        return 'shared';
      } catch (e) {
        if (/cancel/i.test((e as Error).message)) return 'shared';
        return (await copyText(code)) ? 'copied' : 'failed';
      }
    },
    incomingRoomCode: () => launchCode,
    instantMultiplayer: () => false,
    muted: () => false,
    onMuteChange: () => () => {},
    haptic(kind) {
      void quiet(() =>
        kind === 'success'
          ? Haptics.notification({ type: NotificationType.Success })
          : kind === 'warning'
            ? Haptics.notification({ type: NotificationType.Warning })
            : Haptics.impact({ style: kind === 'heavy' ? ImpactStyle.Heavy : ImpactStyle.Light }),
      );
    },
    onBack(cb) {
      const handle = App.addListener('backButton', cb);
      return () => void handle.then((h) => h.remove());
    },
  };
}

export const exitApp = () => void quiet(() => App.exitApp());
