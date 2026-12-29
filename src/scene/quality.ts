import type { Quality } from './types';

export interface QualitySettings { pixelRatio: number; shadows: boolean; shadowSize: number; crowd: number; antialias: boolean }

export const QUALITY: Record<Quality, QualitySettings> = {
  low: { pixelRatio: 1, shadows: false, shadowSize: 512, crowd: 700, antialias: false },
  medium: { pixelRatio: 1.5, shadows: true, shadowSize: 1024, crowd: 1600, antialias: true },
  high: { pixelRatio: 2, shadows: true, shadowSize: 2048, crowd: 3000, antialias: true },
};

const ORDER: Quality[] = ['low', 'medium', 'high'];

/** Steps quality down (never up) when frames stay slow for a couple of seconds. */
export class FrameGovernor {
  private total = 0;
  private frames = 0;
  private skip = 60;

  sample(dtMs: number, current: Quality): Quality | null {
    if (this.skip > 0) { this.skip--; return null; }
    if (dtMs > 250) return null; // a stall, not a slow device
    this.total += dtMs;
    if (++this.frames < 90) return null;
    const avg = this.total / this.frames;
    this.total = this.frames = 0;
    const i = ORDER.indexOf(current);
    // Phones in battery saver cap the loop at 30 Hz, which must not count as slow.
    if (avg > 37 && i > 0) {
      this.skip = 60;
      return ORDER[i - 1]!;
    }
    return null;
  }
}
