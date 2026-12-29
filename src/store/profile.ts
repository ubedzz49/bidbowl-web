import type { FormatId } from '@bidbowl/engine';
import { create } from 'zustand';
import type { TeamPick } from '../api/types';

export const CLUB_NAMES = [
  'Gully Giants',
  'Monsoon Mules',
  'Chai Stall XI',
  'Banyan Blazers',
  'Harbour Gulls',
  'Tin Roof Tigers',
  'Salt Pan Stars',
  'Kite Street CC',
  'Pickle Jar XI',
  'Lantern Larks',
  'Mango Pickers',
  'Dust Devils XI',
];

interface Profile {
  team: TeamPick | null;
  seenIntro: boolean;
  format: FormatId;
  set(patch: Partial<Omit<Profile, 'set'>>): void;
}

export const useProfile = create<Profile>((set) => ({
  team: null,
  seenIntro: false,
  format: 'blitz',
  set: (patch) => set(patch),
}));
