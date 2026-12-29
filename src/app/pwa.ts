import { create } from 'zustand';

export const useUpdate = create<{ apply: (() => void) | null }>(() => ({ apply: null }));

/** Website only: offline play, and a prompt instead of a surprise reload when a new version lands. */
export function registerServiceWorker(): void {
  if (__PLATFORM__ !== 'web' || !import.meta.env.PROD || import.meta.env.MODE === 'demo' || !('serviceWorker' in navigator)) return;
  const offer = (worker: ServiceWorker) =>
    useUpdate.setState({
      apply: () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
        worker.postMessage('skip-waiting');
      },
    });
  const register = () =>
    void navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
          });
        });
      })
      .catch(() => {});
  // boot is async, so the page has usually finished loading already
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
