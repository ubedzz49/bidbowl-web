import { hiss, tone, type Voice } from './synth';

/** An original eight-bar loop in D with a flat seventh: hand drum, shaker, bass and a marimba-like line. */
export const BPM = 96;
export const STEP = 60 / BPM / 4;
export const LOOP_STEPS = 8 * 16;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const _ = 0;

// One entry per eighth note; 0 is a rest.
const MELODY = [
  74, _, 78, _, 81, 79, 78, _,   76, _, 74, 76, _, _, _, _,
  72, _, 76, _, 79, 76, 72, _,   74, _, _, _, 69, _, 71, _,
  74, _, 74, 76, 78, _, 81, _,   83, _, 81, 79, 78, _, 76, _,
  79, _, 76, _, 72, _, 76, 78,   74, _, _, _, _, _, _, _,
];
const BASS = [38, 38, 36, 38, 38, 43, 36, 38];

export function scheduleStep(v: Voice, step: number): void {
  const i = step % LOOP_STEPS;
  const bar = Math.floor(i / 16), beat = i % 16;

  if (beat % 2 === 0) {
    const n = MELODY[i / 2];
    if (n) {
      tone(v, { freq: hz(n), type: 'triangle', peak: 0.2, decay: 0.34 });
      tone(v, { freq: hz(n) * 3.98, peak: 0.035, decay: 0.07 });
    }
  }
  const root = BASS[bar]!;
  if (beat === 0 || beat === 10) tone(v, { freq: hz(root), peak: 0.3, attack: 0.01, decay: 0.4 });
  if (beat === 6) tone(v, { freq: hz(root + 7), peak: 0.2, attack: 0.01, decay: 0.25 });

  // Low open stroke and high slap of a hand drum.
  if (beat === 0 || beat === 7 || beat === 10) tone(v, { freq: 150, to: 92, peak: 0.28, decay: 0.14 });
  if (beat === 4 || beat === 12 || (bar % 4 === 3 && beat === 14)) {
    tone(v, { freq: 340, to: 290, peak: 0.14, decay: 0.07 });
    hiss(v, { filter: 'bandpass', freq: 1800, q: 1.4, peak: 0.13, decay: 0.05 });
  }
  if (beat % 2 === 0) hiss(v, { filter: 'highpass', freq: 6500, peak: beat % 4 === 2 ? 0.07 : 0.035, decay: 0.04 });
}
