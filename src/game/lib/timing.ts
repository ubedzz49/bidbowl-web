/** 0..1..0 triangle wave: where the marker is after `elapsed` ms, one direction taking `sweep` ms. */
export function markerAt(elapsed: number, sweep: number): number {
  const t = (((elapsed / sweep) % 2) + 2) % 2;
  return t <= 1 ? t : 2 - t;
}

/** The engine reads 0.5 as neutral: a tap dead centre gives 1, the very edge gives 0. */
export function timingValue(position: number): number {
  return Math.max(0, Math.min(1, 1 - Math.abs(position - 0.5) * 2));
}

export function timingWord(value: number): string {
  return value >= 0.85 ? 'Perfect timing' : value >= 0.65 ? 'Well timed' : value >= 0.35 ? 'Okay' : 'Mistimed';
}
