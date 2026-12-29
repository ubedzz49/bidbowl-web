import type { PlatformAdapter } from '../platform/types';
import { parseJson } from './json';
import { useCareer } from './career';
import { useProfile } from './profile';
import { DEFAULT_SETTINGS, useSettings, type Settings } from './settings';

type Store<T> = { getState(): T; setState(patch: Partial<T>): void; subscribe(cb: (state: T) => void): () => void };

async function bind<T>(platform: PlatformAdapter, key: string, store: Store<T>, pick: (s: T) => Partial<T>): Promise<void> {
  const saved = parseJson<Partial<T>>(await platform.loadItem(key));
  if (saved) store.setState(saved);
  let last = JSON.stringify(pick(store.getState()));
  store.subscribe((s) => {
    const next = JSON.stringify(pick(s));
    if (next === last) return;
    last = next;
    void platform.saveItem(key, next);
  });
}

const pickSettings = (s: Settings): Settings =>
  Object.fromEntries(Object.keys(DEFAULT_SETTINGS).map((k) => [k, s[k as keyof Settings]])) as unknown as Settings;

export async function hydrateStores(platform: PlatformAdapter): Promise<void> {
  await Promise.all([
    bind(platform, 'settings', useSettings, pickSettings),
    bind(platform, 'profile', useProfile, (s) => ({ team: s.team, seenIntro: s.seenIntro, format: s.format })),
    bind(platform, 'career', useCareer, (s) => ({ career: s.career })),
  ]);
}
