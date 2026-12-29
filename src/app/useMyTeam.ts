import { useEffect, useState } from 'react';
import { validateTeamName } from '@bidbowl/engine';
import type { TeamPick } from '../api/types';
import { useProfile } from '../store/profile';
import { randomTeam } from './setup';

/** The remembered team, created on first use. */
export function useMyTeam(): [TeamPick, (t: TeamPick) => void] {
  const stored = useProfile((s) => s.team);
  const set = useProfile((s) => s.set);
  const [draft] = useState(() => randomTeam());
  useEffect(() => {
    if (!stored) set({ team: draft });
  }, [stored, draft, set]);
  return [stored ?? draft, (team) => set({ team })];
}

/** A team that is safe to send: a half-typed name falls back to a default. */
export const readyTeam = (t: TeamPick): TeamPick => {
  const v = validateTeamName(t.name);
  return { ...t, name: v.ok ? v.name : randomTeam().name };
};
