/** World units are metres. +z points from the batter to the bowler, +x is screen right on the broadcast view. */
export type Vec3 = [number, number, number];

export const PITCH_HALF = 10.06;
export const CREASE = 8.84;
export const BOUNDARY = 34;
/** Characters and stumps are drawn a little larger than life so they read on a phone. */
export const CHAR_SCALE = 1.22;

export const BATTER_POS: Vec3 = [0.5, 0, -8.85];
export const NON_STRIKER_POS: Vec3 = [-1.75, 0, 8.3];
export const UMPIRE_POS: Vec3 = [-2.3, 0, 12.2];
export const BOWLER_X = 0.6;
export const BOWLER_CREASE = 8.9;
/** Bowling hand at the moment of release, in bowler-local units. */
export const RELEASE_LOCAL: Vec3 = [-0.27, 1.98, 0.12];
export const RELEASE: Vec3 = [
  BOWLER_X - RELEASE_LOCAL[0] * CHAR_SCALE,
  RELEASE_LOCAL[1] * CHAR_SCALE,
  BOWLER_CREASE - RELEASE_LOCAL[2] * CHAR_SCALE,
];

export const RUNUP_START = { pace: 15.5, spin: 12 } as const;
export const keeperHome = (style: 'pace' | 'spin'): Vec3 => (style === 'pace' ? [-0.25, 0, -15.6] : [-0.45, 0, -11.5]);

/** Degrees clockwise (seen from above) from straight back past the bowler. 90 is the off side for a right-hander. */
export function direction(angle: number): Vec3 {
  const a = (angle * Math.PI) / 180;
  return [-Math.sin(a), 0, Math.cos(a)];
}

export const FIELDERS: readonly Vec3[] = [
  [-9, 0, 9], // mid off
  [9.5, 0, 9], // mid on
  [-13, 0, -5], // cover
  [13, 0, -5], // square leg
  [-4.2, 0, -16.5], // slip / short third
  [-22, 0, 12], // long off
  [21, 0, 13], // deep mid wicket
  [-23, 0, -13], // third
  [21, 0, -16], // fine leg
];
