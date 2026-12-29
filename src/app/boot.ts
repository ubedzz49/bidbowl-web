import { initPlatform } from '../platform';
import { hydrateStores } from '../store/persist';
import { useNav, type Route } from './nav';
import { registerServiceWorker } from './pwa';
import { loadSave } from './services';

const PATHS: Record<string, Route> = { '/privacy': 'privacy', '/terms': 'terms', '/disclaimer': 'disclaimer', '/how-to-play': 'howto' };

export async function boot(): Promise<void> {
  const platform = await initPlatform();
  platform.loadingStart();
  await hydrateStores(platform);
  await loadSave();
  history.replaceState({ depth: 0 }, '');

  const nav = useNav.getState();
  const code = platform.incomingRoomCode();
  if (code) nav.replace('room', { code });
  else if (platform.instantMultiplayer()) nav.replace('room', { code: 'new' });
  else if (platform.shell === 'web') nav.replace(PATHS[location.pathname] ?? 'landing');

  platform.loadingStop();
  registerServiceWorker();
}
