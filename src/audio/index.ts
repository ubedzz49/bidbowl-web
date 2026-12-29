import { AudioEngine } from './engine';
import type { SoundKey } from './sounds';

export type { SoundKey } from './sounds';
type Level = 0 | 1 | 2 | 3;

let engine: AudioEngine | null = null;
let level: Level = 0;
let music = false;
let muted = false;
let volumes = { sfx: 0.9, music: 0.6 };

const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const hidden = () => typeof document !== 'undefined' && document.hidden;

function sync() {
  if (!engine) return;
  const ctx = engine.ctx;
  if (hidden()) { void ctx.suspend().catch(() => {}); return; }
  if (ctx.state !== 'running' && ctx.state !== 'closed') void ctx.resume().catch(() => {});
}

function unlock() {
  if (!engine) {
    const Ctor = typeof window === 'undefined' ? undefined : window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      engine = new AudioEngine(new Ctor({ latencyHint: 'interactive' }));
    } catch {
      return;
    }
    engine.setVolumes(volumes.sfx, volumes.music);
    engine.setMuted(muted);
    engine.setCrowd(level);
    engine.setMusic(music);
  }
  sync();
}

if (typeof window !== 'undefined') {
  // Browsers only allow audio to start from a gesture, so nothing is created until one arrives.
  for (const type of ['pointerup', 'touchend', 'keydown'] as const) window.addEventListener(type, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', sync);
}

export const sound = {
  unlock,
  play(k: SoundKey): void {
    if (!engine || muted || hidden() || engine.ctx.state === 'closed') return;
    engine.play(k);
  },
  crowd(l: Level): void {
    level = l;
    engine?.setCrowd(l);
  },
  music(on: boolean): void {
    music = on;
    engine?.setMusic(on);
  },
  setVolumes(v: { sfx: number; music: number }): void {
    volumes = { sfx: clamp(v.sfx), music: clamp(v.music) };
    engine?.setVolumes(volumes.sfx, volumes.music);
  },
  setMuted(m: boolean): void {
    muted = m;
    engine?.setMuted(m);
  },
};
