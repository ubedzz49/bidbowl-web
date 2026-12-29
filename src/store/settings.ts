import { create } from 'zustand';

export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  sfx: number; // 0-1
  music: number; // 0-1
  mute: boolean;
  haptics: boolean;
  quality: Quality;
  reducedMotion: boolean;
  leftHanded: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  sfx: 0.8,
  music: 0.5,
  mute: false,
  haptics: true,
  quality: 'high',
  reducedMotion: false,
  leftHanded: false,
};

export const useSettings = create<Settings & { set(patch: Partial<Settings>): void }>((set) => ({
  ...DEFAULT_SETTINGS,
  set: (patch) => set(patch),
}));
