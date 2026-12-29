/** Dev only: opens GameRoot on a LocalSession. ?format=blitz&teams=4&humans=1&seed=7&league=1 */
import '../../styles/base.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { FormatId } from '@bidbowl/engine';
import { offlineSetup, resizeSeats } from '../../app/setup';
import { initPlatform } from '../../platform';
import { LocalSession } from '../../session/LocalSession';
import type { EmoteKey, GameSession } from '../../session/types';
import { Toaster } from '../../ui';
import GameRoot from '../GameRoot';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => Number(q.get(k) ?? d);

function make(): LocalSession {
  const humans = num('humans', 1);
  const seats = resizeSeats([], num('teams', 4)).map((s, i) => ({ ...s, human: i < humans }));
  const setup = offlineSetup({ format: (q.get('format') ?? 'blitz') as FormatId, tournament: q.has('league') ? 'league' : 'knockout', seats, difficulty: 'normal', seed: num('seed', 7) });
  if (q.has('online')) {
    setup.manualMatches = false;
    setup.rules = { ...setup.rules, clock: 'live' };
  }
  return LocalSession.create(setup, { persist: () => {} });
}

/** ?online=1: the local engine dressed up as the server, to see the online-only parts of the screens. */
function asOnline(local: LocalSession): GameSession {
  const emotes = new Set<(seat: number, key: EmoteKey) => void>();
  Object.assign(window, { drop: () => Object.assign(local.getSnapshot(), { connection: 'reconnecting' }) });
  return {
    mode: 'online',
    localSeats: [0],
    getSnapshot: local.getSnapshot,
    subscribe: (cb) => local.subscribe(cb),
    onEvents: (cb) => local.onEvents(cb),
    send: (cmd) => local.send(cmd),
    now: local.now,
    leave: () => local.leave(),
    emote: (key) => emotes.forEach((l) => l(0, key)),
    onEmote: (cb) => {
      emotes.add(cb);
      return () => void emotes.delete(cb);
    },
  };
}

function Harness({ first }: { first: GameSession }) {
  const [session, setSession] = useState<GameSession>(first);
  const [out, setOut] = useState(false);
  const restart = () => {
    session.leave();
    const next = make();
    Object.assign(window, { session: next });
    setSession(next);
    setOut(false);
  };
  if (out) return <button onClick={restart}>Left the game. Start again</button>;
  return <GameRoot session={session} onExit={() => setOut(true)} onRematch={restart} />;
}

void initPlatform().then(() => {
  const local = make();
  const first = q.has('online') ? asOnline(local) : local;
  Object.assign(window, { session: first });
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Harness first={first} />
      <Toaster />
    </StrictMode>,
  );
});
