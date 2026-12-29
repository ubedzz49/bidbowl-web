import { sound } from '..';
import { LOOP_STEPS, STEP, scheduleStep } from '../music';
import { SOUNDS, type SoundKey } from '../sounds';
import { makeLimiter, makeNoise, type Voice } from '../synth';

/** Renders each sound through the real master chain and measures it. */
async function render(seconds: number, fill: (v: Voice) => void) {
  const ctx = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
  fill({ ctx, out: makeLimiter(ctx).input, t: 0.05, noise: makeNoise(ctx) });
  const data = (await ctx.startRendering()).getChannelData(0);
  let peak = 0, sum = 0, nan = 0, jump = 0, prev = 0;
  for (const x of data) {
    if (!Number.isFinite(x)) { nan++; continue; }
    peak = Math.max(peak, Math.abs(x));
    sum += x * x;
    jump = Math.max(jump, Math.abs(x - prev));
    prev = x;
  }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / data.length).toFixed(4), nan, tail: +Math.abs(prev).toFixed(5), jump: +jump.toFixed(3) };
}

async function check() {
  const report: Record<string, Awaited<ReturnType<typeof render>>> = {};
  for (const [key, fn] of Object.entries(SOUNDS)) report[key] = await render(4, fn);
  report['music loop'] = await render(LOOP_STEPS * STEP + 1, (v) => { for (let i = 0; i < LOOP_STEPS; i++) scheduleStep({ ...v, t: 0.05 + i * STEP }, i); });
  report['everything at once'] = await render(4, (v) => { for (const fn of Object.values(SOUNDS)) fn(v); });
  return report;
}

const ui = document.getElementById('ui')!;
const button = (label: string, fn: () => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => { sound.unlock(); fn(); };
  ui.append(b);
};
for (const k of Object.keys(SOUNDS) as SoundKey[]) button(k, () => sound.play(k));
for (const l of [0, 1, 2, 3] as const) button(`crowd ${l}`, () => sound.crowd(l));
button('music on', () => sound.music(true));
button('music off', () => sound.music(false));

void check().then((r) => {
  document.getElementById('out')!.textContent = JSON.stringify(r, null, 1);
  Object.assign(window, { report: r });
});
