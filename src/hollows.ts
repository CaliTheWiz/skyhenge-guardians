/* SKYHENGE GUARDIANS / hollows.ts
   Where the sand of the free desert lies level, for water to stand in: how far along the old course (`s`), how far to the right of it (`a`), how far
   out it reaches (`r`) and how far below the sand round it the bottom is (`floor`). Nothing is strewn there. */
import type * as THREE from 'three';

export interface Hollow {
  readonly s: number;
  readonly a: number;
  readonly r: number;
  readonly floor: number;
}
export const HOLLOWS: readonly Hollow[] = [];
/** Told once where places along the course are, and how high the sand lies without any of them. */
export const settle = (_place: (s: number, a: number, out: THREE.Vector3) => THREE.Vector3, _base: (x: number, z: number) => number) => {};
/** The height of the sand there once they are dug into it. */
export const dip = (_x: number, _z: number, y: number) => y;
/** Whether the ground there is drawn finer than the rest, by whoever draws the water. */
export const own = (_x: number, _z: number) => false;
