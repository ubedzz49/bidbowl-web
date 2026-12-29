import { LOOP_STEPS, STEP, scheduleStep } from './music';
import { SOUNDS, type SoundKey } from './sounds';
import { makeLimiter, makeNoise, type Voice } from './synth';

const CROWD_GAIN = [0, 0.05, 0.11, 0.2] as const;

/** The live graph. Only ever built from a user gesture. */
export class AudioEngine {
  private sfx: GainNode;
  private music: GainNode;
  private master: GainNode;
  private crowd: { gain: GainNode; tone: BiquadFilterNode } | null = null;
  private noise: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextAt = 0;

  constructor(readonly ctx: AudioContext) {
    const limiter = makeLimiter(ctx);
    this.master = ctx.createGain();
    this.master.connect(limiter.input);
    this.sfx = ctx.createGain();
    this.music = ctx.createGain();
    this.sfx.connect(this.master);
    this.music.connect(this.master);
    this.noise = makeNoise(ctx);
  }

  private ramp(p: AudioParam, value: number, seconds: number) {
    const t = this.ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(value, t, seconds / 3);
  }

  setVolumes(sfx: number, music: number) {
    this.ramp(this.sfx.gain, sfx, 0.08);
    this.ramp(this.music.gain, music * 0.6, 0.08);
  }

  setMuted(muted: boolean) { this.ramp(this.master.gain, muted ? 0 : 1, 0.06); }

  play(key: SoundKey) {
    const v: Voice = { ctx: this.ctx, out: this.sfx, t: this.ctx.currentTime + 0.01, noise: this.noise };
    SOUNDS[key](v);
  }

  setCrowd(level: 0 | 1 | 2 | 3) {
    if (!this.crowd) {
      if (level === 0) return;
      const src = this.ctx.createBufferSource();
      src.buffer = makeNoise(this.ctx, 3.7);
      src.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 500;
      band.Q.value = 0.6;
      const low = this.ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 1400;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      // Two slow, unrelated swells stop the murmur sounding like a fixed hiss.
      const swell = this.ctx.createGain();
      swell.gain.value = 1;
      for (const [rate, depth] of [[0.13, 0.22], [0.31, 0.14]] as const) {
        const lfo = this.ctx.createOscillator(), amount = this.ctx.createGain();
        lfo.frequency.value = rate;
        amount.gain.value = depth;
        lfo.connect(amount).connect(swell.gain);
        lfo.start();
      }
      src.connect(band).connect(low).connect(swell).connect(gain).connect(this.sfx);
      src.start();
      this.crowd = { gain, tone: low };
    }
    this.ramp(this.crowd.gain.gain, CROWD_GAIN[level], 0.9);
    this.ramp(this.crowd.tone.frequency, 900 + level * 450, 0.9);
  }

  setMusic(on: boolean) {
    if (!on) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      return;
    }
    if (this.timer) return;
    this.step = 0;
    this.nextAt = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.schedule(), 40);
  }

  private schedule() {
    if (this.ctx.state !== 'running') return;
    // After a stall, skip ahead rather than playing the backlog at once.
    if (this.nextAt < this.ctx.currentTime) this.nextAt = this.ctx.currentTime + 0.02;
    while (this.nextAt < this.ctx.currentTime + 0.2) {
      scheduleStep({ ctx: this.ctx, out: this.music, t: this.nextAt, noise: this.noise }, this.step);
      this.step = (this.step + 1) % LOOP_STEPS;
      this.nextAt += STEP;
    }
  }
}
