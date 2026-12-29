/** The guided game from How to play: a real blitz against the computer with the coach switched on. */
import { useEffect, useState } from 'react';
import { offlineSetup, quickSeats, randomTeam } from '../app/setup';
import GameRoot from '../game/GameRoot';
import { usePrefs } from '../game/lib/prefs';
import { LocalSession } from '../session/LocalSession';
import { useProfile } from '../store/profile';

export default function Tutorial({ onDone, onExit }: { onDone(): void; onExit(): void }) {
  const [session, setSession] = useState<LocalSession | null>(null);
  useEffect(() => {
    usePrefs.getState().set({ coachSeen: [], coachOff: false });
    const team = useProfile.getState().team ?? randomTeam();
    const next = LocalSession.create(offlineSetup({ format: 'blitz', tournament: 'knockout', seats: quickSeats(team), difficulty: 'easy' }), {
      persist: () => {},
    });
    setSession(next);
    return () => next.leave();
  }, []);
  return session ? <GameRoot session={session} onExit={onExit} onRematch={onDone} /> : null;
}
