/** Small building blocks. Everything works on any BaseAudioContext so it can be rendered offline and measured. */
export interface Voice { ctx: BaseAudioContext; out: AudioNode; t: number; noise: AudioBuffer }

export function makeNoise(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  let a = 0x2545f491;
  for (let i = 0; i < d.length; i++) {
    a ^= a << 13; a ^= a >>> 17; a ^= a << 5;
    d[i] = ((a >>> 0) / 4294967296) * 2 - 1;
  }
  return buf;
}

/** Attack then exponential fall; never starts or ends with a step. */
export function envelope(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.gain.linearRampToValueAtTime(0, t + attack + decay + 0.01);
  g.connect(out);
  return g;
}

export interface ToneOptions { at?: number; freq: number; to?: number; type?: OscillatorType; peak: number; attack?: number; decay: number; detune?: number }

export function tone(v: Voice, o: ToneOptions): void {
  const t = v.t + (o.at ?? 0), attack = o.attack ?? 0.004;
  const osc = v.ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + attack + o.decay);
  if (o.detune) osc.detune.value = o.detune;
  osc.connect(envelope(v.ctx, v.out, t, o.peak, attack, o.decay));
  osc.start(t);
  osc.stop(t + attack + o.decay + 0.03);
}

export interface NoiseOptions { at?: number; filter: BiquadFilterType; freq: number; to?: number; q?: number; peak: number; attack?: number; decay: number }

export function hiss(v: Voice, o: NoiseOptions): void {
  const t = v.t + (o.at ?? 0), attack = o.attack ?? 0.002, length = attack + o.decay + 0.03;
  const src = v.ctx.createBufferSource();
  src.buffer = v.noise;
  src.loop = true;
  const f = v.ctx.createBiquadFilter();
  f.type = o.filter;
  f.frequency.setValueAtTime(o.freq, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + length);
  f.Q.value = o.q ?? 0.8;
  src.connect(f).connect(envelope(v.ctx, v.out, t, o.peak, attack, o.decay));
  src.start(t, (o.freq % 97) / 100);
  src.stop(t + length);
}

/**
 * Master chain: a fast compressor followed by a soft clipper whose curve never reaches full scale,
 * so stacked sounds can be loud without ever clipping.
 */
export function makeLimiter(ctx: BaseAudioContext): { input: AudioNode } {
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 6;
  comp.ratio.value = 14;
  comp.attack.value = 0.002;
  comp.release.value = 0.18;
  const clip = ctx.createWaveShaper();
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / 512) - 1, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.24 * Math.tanh((a - 0.7) / 0.24));
  }
  clip.curve = curve;
  comp.connect(clip).connect(ctx.destination);
  return { input: comp };
}
