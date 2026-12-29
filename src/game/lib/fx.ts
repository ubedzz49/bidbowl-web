import { sound, type SoundKey } from '../../audio';
import { platform, type HapticKind } from '../../platform';

/** Sound and haptics that never break the game if a module is not ready (dev harness, tests). */
export function play(key: SoundKey): void {
  sound.play(key);
}
export function crowd(level: 0 | 1 | 2 | 3): void {
  sound.crowd(level);
}
export function haptic(kind: HapticKind): void {
  try {
    platform().haptic(kind);
  } catch {
    /* no platform adapter in the dev harness */
  }
}
export function gameplayStop(): void {
  try {
    platform().gameplayStop();
  } catch {
    /* same */
  }
}
