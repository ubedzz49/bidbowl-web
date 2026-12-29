/** Small per-device choices that only matter inside a game. */
import { create } from 'zustand';

interface Prefs {
  /** same device, two captains: hide each other's ball choices behind a pass screen */
  hiddenChoices: boolean;
  autoTiming: boolean;
  speed: 1 | 2;
  coachSeen: string[];
  coachOff: boolean;
}

const KEY = 'bidbowl-game-prefs';
const DEFAULTS: Prefs = { hiddenChoices: false, autoTiming: false, speed: 1, coachSeen: [], coachOff: false };

function load(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return DEFAULTS;
  }
}

export const usePrefs = create<Prefs & { set(patch: Partial<Prefs>): void }>((set, get) => ({
  ...load(),
  set(patch) {
    set(patch);
    const { hiddenChoices, autoTiming, speed, coachSeen, coachOff } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ hiddenChoices, autoTiming, speed, coachSeen, coachOff }));
    } catch {
      /* storage can be blocked inside a portal frame; the choice then lasts for this visit */
    }
  },
}));
