import type { PlatformAdapter } from './types';

export type { PlatformAdapter, PlatformUser, Shell, HapticKind } from './types';

let adapter: PlatformAdapter | null = null;

/** Factory: the build target decides the adapter, so the other two are left out of the bundle. */
export async function initPlatform(): Promise<PlatformAdapter> {
  if (adapter) return adapter;
  let next: PlatformAdapter;
  if (__PLATFORM__ === 'crazygames') next = (await import('./crazygames')).createCrazyGamesAdapter();
  else if (__PLATFORM__ === 'native') next = (await import('./native')).createNativeAdapter();
  else next = (await import('./web')).createWebAdapter();
  await next.init();
  adapter = next;
  return next;
}

export function platform(): PlatformAdapter {
  if (!adapter) throw new Error('platform not initialised');
  return adapter;
}
