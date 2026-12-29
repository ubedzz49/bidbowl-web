import { hiss, tone, type Voice } from './synth';

export type SoundKey = 'tap' | 'bid' | 'outbid' | 'tick' | 'hammer' | 'sold' | 'unsold' | 'coin' | 'bat' | 'four' | 'six' | 'wicket' | 'over' | 'win' | 'lose' | 'whoosh' | 'error';

/** A wooden gavel: a sharp click, then the block ringing at unrelated wooden modes. */
function knock(v: Voice, at: number, size = 1) {
  hiss(v, { at, filter: 'bandpass', freq: 2600, q: 1.2, peak: 0.55 * size, decay: 0.025 });
  tone(v, { at, freq: 196, to: 150, peak: 0.7 * size, attack: 0.001, decay: 0.16 });
  tone(v, { at, freq: 437, to: 410, peak: 0.34 * size, attack: 0.001, decay: 0.09 });
  tone(v, { at, freq: 1130, peak: 0.16 * size, attack: 0.001, decay: 0.045 });
}

function crack(v: Voice, at: number, size = 1) {
  hiss(v, { at, filter: 'highpass', freq: 1800, peak: 0.8 * size, attack: 0.001, decay: 0.035 });
  tone(v, { at, freq: 940, to: 620, type: 'triangle', peak: 0.5 * size, attack: 0.001, decay: 0.07 });
  tone(v, { at, freq: 1720, to: 1500, peak: 0.22 * size, attack: 0.001, decay: 0.05 });
  tone(v, { at, freq: 210, to: 120, peak: 0.45 * size, attack: 0.001, decay: 0.09 });
}

/** A burst of many voices: wide noise that rises and hangs, with a few whistles on top. */
function cheer(v: Voice, at: number, seconds: number, size: number) {
  hiss(v, { at, filter: 'bandpass', freq: 700, to: 1100, q: 0.7, peak: 0.5 * size, attack: 0.18, decay: seconds });
  hiss(v, { at: at + 0.05, filter: 'bandpass', freq: 1900, to: 1500, q: 1.1, peak: 0.22 * size, attack: 0.3, decay: seconds * 0.8 });
  for (let i = 0; i < 3; i++) tone(v, { at: at + 0.2 + i * 0.23, freq: 1500 + i * 260, to: 2100 + i * 190, peak: 0.035 * size, attack: 0.06, decay: 0.25 });
}

function groan(v: Voice, at: number, size: number) {
  hiss(v, { at, filter: 'bandpass', freq: 520, to: 240, q: 2, peak: 0.6 * size, attack: 0.15, decay: 1.1 });
  for (const d of [-14, 0, 11]) tone(v, { at, freq: 190, to: 118, type: 'sawtooth', detune: d, peak: 0.04 * size, attack: 0.2, decay: 0.9 });
}

const note = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const pluck = (v: Voice, at: number, midi: number, peak: number, decay = 0.35) => {
  tone(v, { at, freq: note(midi), type: 'triangle', peak, decay });
  tone(v, { at, freq: note(midi) * 4, peak: peak * 0.18, decay: decay * 0.25 });
};

export const SOUNDS: Record<SoundKey, (v: Voice) => void> = {
  tap: (v) => tone(v, { freq: 660, to: 440, type: 'triangle', peak: 0.22, decay: 0.05 }),
  bid: (v) => { pluck(v, 0, 72, 0.32, 0.14); pluck(v, 0.07, 79, 0.3, 0.18); },
  outbid: (v) => { pluck(v, 0, 67, 0.34, 0.16); pluck(v, 0.09, 61, 0.34, 0.24); },
  tick: (v) => { hiss(v, { filter: 'bandpass', freq: 3400, q: 4, peak: 0.5, decay: 0.02 }); tone(v, { freq: 1250, peak: 0.12, decay: 0.03 }); },
  hammer: (v) => knock(v, 0),
  sold: (v) => { knock(v, 0); knock(v, 0.17, 0.85); [72, 76, 79, 84].forEach((n, i) => pluck(v, 0.34 + i * 0.07, n, 0.24, 0.4)); },
  unsold: (v) => { knock(v, 0, 0.6); pluck(v, 0.18, 60, 0.28, 0.3); pluck(v, 0.34, 55, 0.28, 0.5); },
  coin: (v) => {
    for (let i = 0; i < 9; i++) {
      // The flip slows as it rises.
      const at = i * 0.06 + i * i * 0.004;
      tone(v, { at, freq: 2350 + (i % 2) * 410, peak: 0.2, attack: 0.001, decay: 0.07 });
      tone(v, { at, freq: 5100, peak: 0.05, attack: 0.001, decay: 0.04 });
    }
    tone(v, { at: 0.95, freq: 2640, peak: 0.3, attack: 0.001, decay: 0.5 });
  },
  bat: (v) => crack(v, 0),
  four: (v) => { cheer(v, 0, 1.5, 0.8); [67, 71, 74].forEach((n, i) => pluck(v, i * 0.09, n, 0.22)); },
  six: (v) => { cheer(v, 0, 2.3, 1.1); [67, 71, 74, 79, 83].forEach((n, i) => pluck(v, i * 0.085, n, 0.24, 0.5)); tone(v, { freq: 90, to: 42, peak: 0.5, decay: 0.5 }); },
  wicket: (v) => {
    for (const [at, f] of [[0, 620], [0.035, 840], [0.075, 530]] as const) tone(v, { at, freq: f, to: f * 0.8, type: 'triangle', peak: 0.42, attack: 0.001, decay: 0.1 });
    hiss(v, { filter: 'highpass', freq: 1200, peak: 0.45, decay: 0.12 });
    cheer(v, 0.18, 1.3, 0.75);
    groan(v, 0.25, 0.5);
  },
  over: (v) => { pluck(v, 0, 76, 0.28, 0.5); pluck(v, 0.16, 72, 0.28, 0.7); },
  win: (v) => {
    ([[0, 67], [0.14, 72], [0.28, 76], [0.42, 79], [0.66, 76], [0.8, 84]] as const).forEach(([at, n]) => { pluck(v, at, n, 0.3, 0.5); pluck(v, at, n - 12, 0.14, 0.4); });
    for (const n of [60, 64, 67, 72]) tone(v, { at: 0.8, freq: note(n), type: 'triangle', peak: 0.12, attack: 0.02, decay: 1.4 });
    cheer(v, 0.3, 2.2, 0.7);
  },
  lose: (v) => { ([[0, 67], [0.28, 63], [0.56, 60], [0.9, 55]] as const).forEach(([at, n]) => pluck(v, at, n, 0.3, 0.6)); groan(v, 0.5, 0.7); },
  whoosh: (v) => hiss(v, { filter: 'bandpass', freq: 320, to: 2600, q: 1.6, peak: 0.45, attack: 0.14, decay: 0.2 }),
  error: (v) => { tone(v, { freq: 196, type: 'square', peak: 0.12, decay: 0.11 }); tone(v, { at: 0.14, freq: 165, type: 'square', peak: 0.12, decay: 0.18 }); },
};
