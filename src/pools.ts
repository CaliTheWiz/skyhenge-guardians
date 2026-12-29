/* SKYHENGE GUARDIANS / pools.ts
   Where there is water in the free desert: a few small pools and the stream that feeds one of them. Their shape is one number for any spot, the
   metres to the nearest edge and less than none in the water. The water, the sand round it and everything that grows there go by the same number,
   so it is written twice, for the shaders and for the rest. */
import * as THREE from 'three';
import { TAU } from './config';

const MANY = 16,
  SOFT = 7;
/** Round pieces that run into each other: x, z and how wide. */
export const BLOBS = { value: Array.from({ length: MANY }, () => new THREE.Vector3(1e6, 1e6, 1)) },
  /** The middle of them all, and how far from it any of them reaches. */
  ALL = { value: new THREE.Vector3(1e6, 1e6, 1) },
  /** How full they are: 0 dry, 1 to the brim. They fill from the middle of each. */
  FILL = { value: 0 };
export const lay = (blobs: readonly { x: number; z: number; r: number }[]) => {
  const n = blobs.length,
    x = blobs.reduce((q, b) => q + b.x / n, 0),
    z = blobs.reduce((q, b) => q + b.z / n, 0);
  blobs.forEach((b, i) => BLOBS.value[i].set(b.x, b.z, b.r));
  ALL.value.set(x, z, Math.max(...blobs.map(b => Math.hypot(b.x - x, b.z - z) + b.r)));
};
/** Metres to the edge of the nearest pool once it is full, and below 0 in it. */
export const shore = (x: number, z: number) => {
  let q = 0;
  for (const b of BLOBS.value) q += Math.exp((b.z - Math.hypot(x - b.x, z - b.y)) / SOFT);
  return -SOFT * Math.log(q + 1e-9) + 1.9 * Math.sin(x * 0.13 + 1.7 * Math.sin(z * 0.07)) + 1.1 * Math.sin(z * 0.23 + x * 0.05);
};
export const GL_POOLS = `
  uniform vec3 uBlobs[${MANY}], uPools; uniform float uFill;
  float shoreAt(vec2 p){
    float q = 1e-9;
    for (int i = 0; i < ${MANY}; i++) q += exp((uBlobs[i].z - distance(p, uBlobs[i].xy)) / ${SOFT.toFixed(1)});
    return -${SOFT.toFixed(1)} * log(q) + 1.9 * sin(p.x * .13 + 1.7 * sin(p.y * .07)) + 1.1 * sin(p.y * .23 + p.x * .05);
  }`;
export const POOLS = { uBlobs: BLOBS, uPools: ALL, uFill: FILL };
/** A spot round the pools at random. */
export const about = (q: () => number, out: number) => {
  const b = BLOBS.value[Math.floor(q() * MANY)],
    a = q() * TAU,
    r = b.z + (q() * 1.3 - 0.3) * out;
  return { x: b.x + Math.cos(a) * r, z: b.y + Math.sin(a) * r };
};
