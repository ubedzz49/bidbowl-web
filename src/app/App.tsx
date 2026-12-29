import { lazy, Suspense, useEffect } from 'react';
import { Button, Toaster, useReducedMotion } from '../ui';
import { platform } from '../platform';
import { sound } from '../audio';
import { useSettings } from '../store/settings';
import Home from '../screens/Home';
import { ErrorBoundary } from './ErrorBoundary';
import { Backdrop, Logo, TabBar, TABS } from './layout';
import { useNav, type Route } from './nav';
import { useUpdate } from './pwa';
import { discardSave, exitGame, leaveGame, rematch, useGame } from './services';

const GameRoot = lazy(() => import('../game/GameRoot'));
const SCREENS: Record<Exclude<Route, 'game' | 'home'>, React.LazyExoticComponent<() => React.ReactNode>> = {
  landing: lazy(() => import('../screens/Landing')),
  setup: lazy(() => import('../screens/Setup')),
  queue: lazy(() => import('../screens/Queue')),
  room: lazy(() => import('../screens/Room')),
  career: lazy(() => import('../screens/Career')),
  ranks: lazy(() => import('../screens/Ranks')),
  settings: lazy(() => import('../screens/Settings')),
  howto: lazy(() => import('../screens/HowTo')),
  privacy: lazy(() => import('../screens/Legal')),
  terms: lazy(() => import('../screens/Legal')),
  disclaimer: lazy(() => import('../screens/Legal')),
};

export const Loading = ({ label = 'Loading' }: { label?: string }) => (
  <div className="boot" role="status">
    <span className="boot-ball">
      <Logo size={72} />
    </span>
    <p>{label}</p>
  </div>
);

/** Settings and the portal both get a say in what is heard. */
function useSound(inGame: boolean) {
  useEffect(() => {
    let portalMuted = platform().muted();
    const apply = () => {
      const s = useSettings.getState();
      sound.setVolumes({ sfx: s.sfx, music: s.music });
      sound.setMuted(s.mute || portalMuted);
    };
    apply();
    const offSettings = useSettings.subscribe(apply);
    const offPortal = platform().onMuteChange((m) => {
      portalMuted = m;
      apply();
    });
    const press = (e: PointerEvent) => {
      sound.unlock();
      if ((e.target as Element).closest?.('button') && useNav.getState().route !== 'game') sound.play('tap');
    };
    window.addEventListener('pointerdown', press);
    return () => {
      offSettings();
      offPortal();
      window.removeEventListener('pointerdown', press);
    };
  }, []);
  useEffect(() => sound.music(!inGame), [inGame]);
}

export default function App() {
  const route = useNav((s) => s.route);
  const active = useGame((s) => s.active);
  const joining = useGame((s) => s.joining);
  const update = useUpdate((s) => s.apply);
  const leftHanded = useSettings((s) => s.leftHanded);
  const reduced = useReducedMotion();
  const shell = platform().shell;
  const inGame = route === 'game' && !!active;
  useSound(inGame);

  useEffect(() => {
    const pop = (e: PopStateEvent) => useNav.getState().pop((e.state as { depth?: number } | null)?.depth ?? 0);
    window.addEventListener('popstate', pop);
    const offBack = platform().onBack(() => {
      // in a match (or the tutorial) the game's own menu owns the back button
      if (document.querySelector('.g-root')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else if (useNav.getState().stack.length) history.back();
      else if (__PLATFORM__ === 'native') void import('../platform/native').then((m) => m.exitApp());
    });
    return () => {
      window.removeEventListener('popstate', pop);
      offBack();
    };
  }, []);

  // the browser back button walked out of a match: keep the save, stop the session
  useEffect(() => {
    if (route !== 'game' && useGame.getState().active) exitGame();
    if (route === 'game' && !useGame.getState().active) useNav.getState().reset('home');
  }, [route]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduced-motion', reduced);
    document.documentElement.classList.toggle('left-handed', leftHanded);
  }, [reduced, leftHanded]);

  const Screen = route === 'home' || route === 'game' ? null : SCREENS[route];
  const tabs = shell === 'app' && TABS.some((t) => t.route === route);

  return (
    <ErrorBoundary onHome={() => exitGame()} onDiscard={discardSave}>
      {!inGame && route !== 'landing' && <Backdrop />}
      {inGame ? (
        <Suspense fallback={<Loading label="Setting out the chairs" />}>
          <div className="game-host">
            <GameRoot key={active.id} session={active.session} onExit={(reason) => void leaveGame(reason)} onRematch={() => void rematch()} />
          </div>
        </Suspense>
      ) : (
        <div className={tabs ? 'shell shell-tabs' : 'shell'}>
          <Suspense fallback={<Loading />}>{Screen ? <Screen /> : <Home />}</Suspense>
          {tabs && <TabBar />}
        </div>
      )}
      {joining && (
        <div className="bb-scrim bb-scrim-modal">
          <Loading label="Joining the match" />
        </div>
      )}
      {update && (
        <div className="update" role="status">
          <span>A new version is ready.</span>
          <Button size="sm" variant="brass" onClick={update}>
            Update
          </Button>
          <Button size="sm" variant="ghost" icon="close" aria-label="Later" onClick={() => useUpdate.setState({ apply: null })} />
        </div>
      )}
      <Toaster />
    </ErrorBoundary>
  );
}
