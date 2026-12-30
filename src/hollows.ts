/* SKYHENGE GUARDIANS / hollows.ts
   Where the five wells lie along the open way to the den, and the ground round each: a wide, shallow hollow with the bed of a pool in it. It is all
   sums and draws nothing, because the sand, the ship, the water (pools.ts) and what grows there (wells.ts) have to agree about it. */
import { clamp, lerp, noise2, smooth } from './config';

/** Round pieces of a pool that run into each other: metres from the well along the world's own x and z, and how far each reaches. */
type Lobe = readonly [x: number, z: number, r: number];
export interface Hollow {
  /** Along the way to the den, and to its side. */
  readonly s: number;
  readonly a: number;
  /** How far out from the well the ground is its own. Up to there the sand round it has come down level. */
  readonly r: number;
  /** How far the water lies below the sand round it. */
  readonly floor: number;
  readonly lobes: readonly Lobe[];
  /** The stone at the water is pale, as at the white steps of the first oasis. */
  readonly white?: true;
}
const R = 110;
/** No two pools have the same shape. */
export const HOLLOWS = [
  { s: 1550, a: 34, r: R, floor: 4, lobes: [[0, 0, 28], [33, 13, 15], [-30, -20, 17]] },
  { s: 3600, a: -36, r: R, floor: 4, lobes: [[0, 0, 24], [27, -23, 18], [46, 2, 13], [-15, -33, 14]] },
  { s: 5600, a: 32, r: R, floor: 4, white: true, lobes: [[0, 0, 24], [5, 34, 17], [-10, 57, 12], [9, -33, 18], [-8, -55, 11]] },
  { s: 7500, a: -34, r: R, floor: 4, lobes: [[0, 0, 26], [40, 3, 16], [-23, 34, 16], [-21, -36, 16]] },
  { s: 10200, a: 36, r: R, floor: 4, white: true, lobes: [[0, 0, 34], [36, -26, 19], [-42, 19, 20], [6, 47, 15]] },
] as const satisfies readonly Hollow[];
/** How far out the well stands in stone, and how high its rim is over the water. */
export const WELL = { foot: 13.5, rim: 5.4 } as const;
/** How much of the edge of each is left to what draws the sand round it. */
const LAP = 8,
  SOFT = 8;

/** Where each lies in the world, and `y`, how high its water stands. Far off until they are settled. */
export const LAIN = HOLLOWS.map(() => ({ x: 1e6, y: 0, z: 1e6 }));
/** Says where they are, once gorge.ts knows. */
export const settle = (at: readonly { readonly x: number; readonly y: number; readonly z: number }[]) => at.forEach(({ x, y, z }, i) => (LAIN[i] = { x, y, z }));
/** Which of them a spot is in, or -1. */
export const inside = (x: number, z: number) => LAIN.findIndex((q, i) => (q.x - x) ** 2 + (q.z - z) ** 2 < HOLLOWS[i].r ** 2);

/** Metres to the edge of the pool of one of them, and below 0 in it. */
export function brim(i: number, x: number, z: number) {
  const u = x - LAIN[i].x,
    v = z - LAIN[i].z;
  let q = 1e-9;
  for (const [a, b, r] of HOLLOWS[i].lobes) q += Math.exp((r - Math.hypot(u - a, v - b)) / SOFT);
  return -SOFT * Math.log(q) + 1.5 * Math.sin(u * 0.17 + 1.7 * Math.sin(v * 0.11)) + 0.8 * Math.sin(v * 0.31 + u * 0.07);
}
/** The ground of one as it is drawn, without the well. */
export function bowl(i: number, x: number, z: number) {
  const { y } = LAIN[i],
    d = Math.hypot(x - LAIN[i].x, z - LAIN[i].z),
    e = brim(i, x, z),
    bed = e < 0 ? -0.2 - Math.min(-e * 0.26, 3.4) : -0.2 + Math.min(e * 0.24, 0.9) + Math.min(Math.max(0, e - 6) * 0.07, 3) + 1.1 * noise2(x * 0.05, z * 0.05) * smooth(3, 20, e);
  return lerp(y + bed, y + HOLLOWS[i].floor, smooth(HOLLOWS[i].r * 0.66, HOLLOWS[i].r, d));
}
/** What the ship and all else there goes by, or null outside them. The well itself lifts whoever comes over it, so that nobody is stopped by its rim. */
export function dip(x: number, z: number) {
  const i = inside(x, z);
  if (i < 0) return null;
  const d = Math.hypot(x - LAIN[i].x, z - LAIN[i].z);
  return Math.max(bowl(i, x, z), LAIN[i].y + WELL.rim - clamp((d - WELL.foot) / 14, 0, 1) * (WELL.rim + 4));
}
/** Whether the ground there is drawn by wells.ts, and has to be left lower by what draws the rest. */
export const own = (x: number, z: number) => LAIN.some((q, i) => (q.x - x) ** 2 + (q.z - z) ** 2 < (HOLLOWS[i].r - LAP) ** 2);
