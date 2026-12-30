/* SKYHENGE GUARDIANS / pools.ts
   The lie of the land at the oasis: a horseshoe of rock with springs in it, ledge under ledge, and the water that runs down over them into pools. All
   of it is worked out here once, as numbers: how high the rock stands at any spot, how far it is to the nearest water, and where it is wet with
   spray. What draws it (oasis.ts), the sand and rock (desert.ts), whatever grows there and whatever flies or walks there all go by those.
   Spots are given as x, metres to the right of the course, and u, metres on along it, both from the flat rock in the middle. */
import * as THREE from 'three';
import { clamp, fbm, lerp, noise2, smooth } from './config';
import { HOLLOWS, LAIN, WELL, brim } from './hollows';
import type { Hollow } from './hollows';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Blob = readonly [x: number, u: number, r: number];
/** Water that lies: its height over the lowest, and round pieces that run into each other. `white` stands in a basin that it has built up for itself. */
export interface Pool {
  readonly y: number;
  readonly blobs: readonly Blob[];
  readonly soft: number;
  readonly white?: boolean;
}
/** Water that comes down: where it goes over the edge, which way, how wide, and from how high to how high. `spring`: it comes out of the rock there. */
export interface Fall {
  readonly x: number;
  readonly u: number;
  readonly to: number; // the way it goes, as an angle from x toward u
  readonly w: number;
  readonly y0: number;
  readonly y1: number;
  readonly spring?: boolean;
}
/** How far out the flat rock in the middle goes, and how high it lies. */
export const ISLE = { r: 45, y: 5 } as const;
/** From the lowest up. The first goes all the way round the flat rock. */
export const WATER: readonly Pool[] = [
  { y: 0, soft: 7, blobs: [[84, -40, 15], [66, -50, 20], [80, -8, 24], [74, 26, 25], [50, 58, 22], [16, 74, 18], [-4, 92, 13], [-6, 112, 9], [-30, 66, 18], [-62, 44, 22], [-82, 12, 20], [-78, -24, 19], [-52, -56, 20], [-26, -76, 13], [26, -78, 17], [38, -102, 9], [50, -118, 6]] },
  { y: 0, soft: 5, blobs: [[-92, -86, 11], [-82, -95, 7]] },
  // under the fall that one sees first, at the end of the rock
  { y: 0, soft: 5, blobs: [[126, -92, 11], [114, -102, 11], [98, -106, 8]] },
  { y: 34, soft: 5, blobs: [[142, -62, 8.5], [147, -52, 7]] },
  // under the great fall, on the ledge over the lake
  { y: 11, soft: 6, blobs: [[125, 4, 10], [128, 20, 11], [123, 36, 9]] },
  { y: 47, soft: 5, blobs: [[149, 22, 9], [161, 26, 8]] },
  // the steps at the back
  { y: 11, soft: 4, blobs: [[80, 86, 9], [87, 78, 6]] },
  { y: 31, soft: 4, blobs: [[101, 101, 8.5], [107, 94, 6]] },
  // under the spring at the front
  { y: 11, soft: 4, blobs: [[115, -44, 8], [110, -52, 6]] },
  // and the white ones on the other side
  { y: 3.6, soft: 4, white: true, blobs: [[-114, -2, 9], [-113, 12, 8]] },
  { y: 7.4, soft: 4, white: true, blobs: [[-130, -14, 8], [-127, -24, 5]] },
  { y: 8.4, soft: 4, white: true, blobs: [[-132, 12, 9]] },
  { y: 12.6, soft: 4, white: true, blobs: [[-148, -2, 8.5]] },
  { y: 14, soft: 4, white: true, blobs: [[-149, 24, 7.5]] },
  { y: 19, soft: 4, white: true, blobs: [[-166, 10, 9]] },
  { y: 25, soft: 4, white: true, blobs: [[-184, 6, 7], [-186, 15, 6]] },
];
const LEFT = 0; // the way the ones on the left go
export const FALLS: readonly Fall[] = [
  { x: 140.5, u: 22, to: Math.PI + 0.1, w: 18, y0: 47, y1: 11 },
  { x: 173, u: 28, to: Math.PI + 0.2, w: 7, y0: 62, y1: 47, spring: true },
  { x: 112, u: 21, to: Math.PI + 0.1, w: 24, y0: 11, y1: 0 },
  { x: 96, u: 94, to: Math.PI + 0.8, w: 13, y0: 31, y1: 11 },
  { x: 76, u: 77, to: Math.PI + 0.85, w: 13, y0: 11, y1: 0 },
  { x: 112, u: 110, to: Math.PI + 0.75, w: 7, y0: 48, y1: 31, spring: true },
  { x: 126, u: -48, to: Math.PI - 0.1, w: 7, y0: 30, y1: 11, spring: true },
  { x: 104, u: -47, to: Math.PI - 0.2, w: 9, y0: 11, y1: 0 },
  { x: 137, u: -71.5, to: -Math.PI / 2 - 0.45, w: 15, y0: 34, y1: 0 },
  { x: 158, u: -52, to: Math.PI + 0.1, w: 7, y0: 50, y1: 34, spring: true },
  { x: -105, u: 2, to: LEFT, w: 17, y0: 3.6, y1: 0 },
  { x: -122, u: -13, to: LEFT, w: 9, y0: 7.4, y1: 3.6 },
  { x: -123, u: 11, to: LEFT, w: 11, y0: 8.4, y1: 3.6 },
  { x: -140, u: -5, to: LEFT - 0.3, w: 9, y0: 12.6, y1: 7.4 },
  { x: -141.5, u: 22, to: LEFT - 0.6, w: 8, y0: 14, y1: 8.4 },
  { x: -158, u: 6, to: LEFT - 0.35, w: 9, y0: 19, y1: 12.6 },
  { x: -160, u: 17, to: LEFT + 0.5, w: 6, y0: 19, y1: 14 },
  { x: -177, u: 8, to: LEFT, w: 10, y0: 25, y1: 19 },
];
/** The rock bridge at the back, which one flies under: its two feet, how high it is underneath and how thick. */
export const BRIDGE = { x0: -40, x1: 36, u: 100, under: 45, thick: 13 } as const;
/** The way over to the flat rock from the front. */
const CAUSEWAY = [[-4, -40], [-12, -60], [-6, -82], [-14, -104]] as const;

const round = (blobs: readonly Blob[], soft: number, x: number, u: number) => {
  let q = 1e-9;
  for (const [a, b, r] of blobs) q += Math.exp((r - Math.hypot(x - a, u - b)) / soft);
  return -soft * Math.log(q);
};
const seg = (x: number, u: number, [a, b]: readonly [number, number], [c, d]: readonly [number, number]) => {
  const k = clamp(((x - a) * (c - a) + (u - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
  return Math.hypot(x - lerp(a, c, k), u - lerp(b, d, k));
};
const causeway = (x: number, u: number) => {
  let d = 1e3;
  for (let i = 1; i < CAUSEWAY.length; i++) d = Math.min(d, seg(x, u, CAUSEWAY[i - 1], CAUSEWAY[i]));
  return d + 2 * noise2(x * 0.09, u * 0.09) - 1;
};
/** Metres outside the edge of the flat rock. */
const isle = (x: number, u: number) => {
  const a = Math.atan2(u, x);
  return Math.hypot(x, u) - ISLE.r - 3.4 * Math.sin(a * 3 + 1) - 1.8 * Math.sin(a * 7) - 3 * (noise2(x * 0.08 + 9, u * 0.08) - 0.5);
};
/** Metres to the edge of one pool, and below 0 in it. */
const edge = (p: Pool, x: number, u: number) => {
  const wob = 0.5 * Math.sin(x * 0.33 + 1.7 * Math.sin(u * 0.21)) + 0.4 * Math.sin(u * 0.47 + x * 0.1);
  let d = round(p.blobs, p.soft, x, u) + wob * (p.y ? 0.7 : 2.2);
  if (p === WATER[0]) {
    d = Math.max(d, 1.5 - isle(x, u), 6.2 - causeway(x, u));
  }
  return d;
};
/** A cliff from 0 up to 1 over `t` from 0 to 1, with two ledges in it. */
const cliff = (t: number) => 0.38 * smooth(0, 0.22, t) + 0.34 * smooth(0.36, 0.56, t) + 0.28 * smooth(0.72, 0.95, t);

/** The rock, over the lowest water, without any of the pools in it. */
const rock = (x: number, u: number) => {
  let h = -9;
  const i = isle(x, u);
  if (i < 6) {
    // a slab with a step round it, a little hollow on top where sand has gathered
    h = Math.max(h, lerp(-3, 2, cliff(clamp((5 - i) / 4, 0, 1))), lerp(-3, ISLE.y, cliff(clamp(-i / 3.4, 0, 1))) + 0.5 * smooth(-4, -7, i) * smooth(-20, -8, i) + 0.7 * (fbm(x * 0.05, u * 0.05) - 0.5));
  }
  const c = causeway(x, u);
  if (c < 9) h = Math.max(h, 1.5 - 2.6 * smooth(3, 9, c) + 0.6 * noise2(x * 0.2, u * 0.2));
  const far = Math.hypot(x / 108, u / 90),
    way = Math.atan2(x, u);
  if (far > 0.85) {
    // the horseshoe: it stands on the right and comes round the back, and is open in front and toward the sun
    const held = smooth(0.12, 0.62, way) * smooth(2.75, 2.1, way),
      rough = 22 * (fbm(x * 0.021 + 3, u * 0.021) - 0.5) + 9 * (fbm(x * 0.07, u * 0.07 + 5) - 0.5),
      d = (far - 1) * 100 + rough * smooth(-4, 20, (far - 1) * 100) - (1 - held) * 120 - 2.4 * Math.max(0, u - 118 + 30 * (fbm(x * 0.03, 4) - 0.5)) - 2.4 * Math.max(0, x - 196) - 2.6 * Math.max(0, -u - 112 + 26 * (fbm(x * 0.035, 9) - 0.5)),
      cove = Math.exp(-(((u - 22) / 15) ** 2)) * smooth(100, 118, x), // where the great fall comes down in one
      steps: [number, number][] = [
        [5 * (1 - cove) + 5 * cove, 11.8],
        [lerp(27, 34, cove), 18],
        [lerp(50, 35, cove), 18.4],
        [70 - 6 * cove, 21],
      ];
    if (d > -8) {
      let y = -3;
      for (const [k, [at, up]] of steps.entries()) y += (up + (k ? 0 : 3)) * cliff(clamp((d - at - 5 * (noise2(x * 0.05 + k * 9, u * 0.05) - 0.5) * (1 - cove)) / 6.5, 0, 1));
      y += 13 * (fbm(x * 0.028 + 1, u * 0.028 + 8) - 0.45) * smooth(66, 84, d) - 0.62 * Math.max(0, d - 92);
      h = Math.max(h, y);
    }
  }
  // the feet of the bridge
  for (const [a, r] of [[BRIDGE.x0 - 9, 15], [BRIDGE.x1 + 9, 15]] as const) {
    const q = Math.hypot(x - a, (u - BRIDGE.u) * 0.8) - r - 6 * (fbm(x * 0.09 + a, u * 0.09) - 0.5);
    if (q < 9) h = Math.max(h, -4 + 15 * cliff(clamp((9 - q) / 5, 0, 1)) + 46 * cliff(clamp((2 - q) / 9, 0, 1)));
  }
  return h;
};
/** The rock with the pools set in it. */
const shape = (x: number, u: number) => {
  let h = rock(x, u);
  for (const p of WATER) {
    if (p === WATER[0]) continue;
    const [bx, bu] = p.blobs[0];
    if (Math.abs(x - bx) > 60 || Math.abs(u - bu) > 60) continue;
    const f = edge(p, x, u);
    if (f > 16) continue;
    if (f <= 0) h = p.y - 0.25 - Math.min(-f * 0.4, 1.7);
    else if (!p.y) h = Math.min(h, 0.6 + f * 5);
    else if (f < 2.6) h = clamp(h, p.y + 0.55 * smooth(0, 1, f), p.y + 0.6 + f * 5);
    else h = Math.max(h, p.y + 0.55 - (p.white ? 2.6 : 3.4) * (f - 2.6));
  }
  // where it goes over the edge there is a channel, and nothing in the way below
  for (const f of FALLS) {
    const dx = x - f.x,
      du = u - f.u,
      out = dx * Math.cos(f.to) + du * Math.sin(f.to),
      off = Math.abs(du * Math.cos(f.to) - dx * Math.sin(f.to)) - f.w / 2;
    const drop = f.y0 - f.y1;
    if (off > 1.6 || out < -5 || out > 3 + 1.7 * Math.sqrt(drop)) continue;
    const k = smooth(1.6, 0, off);
    if (f.spring) {
      if (out > -1) h = lerp(h, Math.min(h, f.y0 - 1 - 4 * (out + 1)), k * +(h > f.y1 + 1)); // it comes out of a hole in the face
      if (out > -1 && h < f.y1 + 1) h = Math.max(h, f.y1 - 1);
    } else h = out < 0.4 ? lerp(h, Math.min(h, f.y0 - 0.5), k) : lerp(h, Math.min(h, Math.max(f.y1 - 1.6, f.y0 - 0.5 - Math.max(4.2, drop / 4) * (out - 0.4))), k);
  }
  return h;
};

/** The square it is all worked out for, and how fine. */
const X0 = -232,
  U0 = -172,
  NX = 292,
  NU = 228,
  STEP = 1.6;
export const LAID = { x0: X0, u0: U0, nx: NX, nu: NU, step: STEP } as const;
const high = new Float32Array(NX * NU).fill(-9),
  wet = new Float32Array(NX * NU).fill(99);
/** Where the flat rock is in the world. */
const HOME = V(1e6, 0, 1e6);
/** What the shaders look it up in: how far to the water, how much falls close by, and how white the stone is. */
const MAP = { value: null as THREE.DataTexture | null },
  FRAME = { value: new THREE.Vector4(1e6, 1e6, 1, 1) };
/** How full the pools are: 0 dry, 1 to the brim. They fill from the middle of each. */
export const FILL = { value: 0 };

/** Works it all out, once, with places to stop on the way. `at` is the flat rock's middle, on the lowest water. */
export function* lay(at: THREE.Vector3): Generator<void, void, void> {
  HOME.copy(at);
  if (MAP.value) return;
  const half = new Uint16Array(NX * NU * 4),
    to = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < NU; j++) {
    if (j % 28 === 27) yield;
    for (let i = 0; i < NX; i++) {
      const x = X0 + i * STEP,
        u = U0 + j * STEP,
        o = j * NX + i;
      high[o] = shape(x, u);
      let d = 99,
        foam = 0,
        white = 0;
      for (const p of WATER) {
        if (Math.abs(x - p.blobs[0][0]) > 200) continue;
        const e = edge(p, x, u);
        d = Math.min(d, e);
        if (p.white) white = Math.max(white, smooth(9, 3, e));
      }
      for (const f of FALLS) {
        const throwOut = 2 + 1.5 * Math.sqrt(f.y0 - f.y1),
          cx = f.x + Math.cos(f.to) * throwOut,
          cu = f.u + Math.sin(f.to) * throwOut,
          q = seg(x, u, [cx - (Math.sin(f.to) * f.w) / 2, cu + (Math.cos(f.to) * f.w) / 2], [cx + (Math.sin(f.to) * f.w) / 2, cu - (Math.cos(f.to) * f.w) / 2]);
        foam = Math.max(foam, Math.exp(-q / (2.2 + 0.16 * (f.y0 - f.y1))));
      }
      wet[o] = d;
      half.set([to(clamp(d, -40, 99)), to(foam), to(white), to(clamp(high[o], -9, 90))], o * 4);
    }
  }
  const t = new THREE.DataTexture(half, NX, NU, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  MAP.value = t;
  FRAME.value.set(HOME.x + X0 - STEP / 2, HOME.z - U0 + STEP / 2, 1 / (NX * STEP), 1 / (NU * STEP));
}
/* The pools of the five wells (hollows.ts). Each has a square of its own in one long picture, and fills by itself. */
const TILE = 96,
  FINE = 2, // metres
  SPAN = TILE * FINE,
  /** How far they fill from the well: metres that the edge of the water has to go. */
  WELLING = 60;
/** For each well where it is, how full its pool is, and how brightly the ground is lit where the green has just got to. */
export const TARNS = { value: HOLLOWS.map(() => new THREE.Vector4(1e6, 1e6, 0, 0)) },
  /** How far out from each it has gone green. */
  LUSH = { value: HOLLOWS.map(() => 0) };
const TARN = { value: null as THREE.DataTexture | null };
const tarn = (x: number, z: number) => LAIN.findIndex(q => Math.abs(q.x - x) < SPAN * 0.49 && Math.abs(q.z - z) < SPAN * 0.49);
/** The same for those, once they are where they belong. */
export function* layTarns(): Generator<void, void, void> {
  LAIN.forEach((q, i) => ((TARNS.value[i].x = q.x), (TARNS.value[i].y = q.z)));
  if (TARN.value) return;
  const n = HOLLOWS.length,
    half = new Uint16Array(TILE * n * TILE * 4),
    to = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < n; i++) {
    const h: Hollow = HOLLOWS[i];
    for (let k = 0; k < TILE; k++)
      for (let j = 0; j < TILE; j++) {
        const u = (j + 0.5 - TILE / 2) * FINE,
          v = (k + 0.5 - TILE / 2) * FINE,
          e = brim(i, LAIN[i].x + u, LAIN[i].z + v);
        half.set([to(clamp(e, -60, 98)), to(Math.exp(-Math.max(0, Math.hypot(u, v) - WELL.foot) / 3.6) * 0.8), to(h.white ? smooth(10, 1, e) : 0), to(0)], (k * TILE * n + i * TILE + j) * 4);
      }
    yield;
  }
  const t = new THREE.DataTexture(half, TILE * n, TILE, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  TARN.value = t;
}
const read = (a: Float32Array, x: number, z: number, none: number) => {
  const i = (x - HOME.x - X0) / STEP,
    j = (HOME.z - z - U0) / STEP;
  if (!(i >= 0 && j >= 0 && i < NX - 1.001 && j < NU - 1.001)) return none;
  const m = i | 0,
    n = j | 0,
    o = n * NX + m;
  return lerp(lerp(a[o], a[o + 1], i - m), lerp(a[o + NX], a[o + NX + 1], i - m), j - n);
};
/** How high the rock stands there, in the world, or far below everything where there is none. */
export const crag = (x: number, z: number) => HOME.y + read(high, x, z, -1e3);
/** Metres to the edge of the nearest water, and below 0 in it: at the oasis as it is once it is full, and at the wells as it is now. */
export const shore = (x: number, z: number) => {
  const i = tarn(x, z);
  return i < 0 ? read(wet, x, z, 99) : brim(i, x, z) + (1 - TARNS.value[i].z) * WELLING;
};
/** From the oasis's own numbers to the world's. */
export const spot = (x: number, u: number, y: number, out: THREE.Vector3) => out.set(HOME.x + x, HOME.y + y, HOME.z - u);
/** The height of the water at a spot that has any. */
export const level = (x: number, z: number) => {
  const i = tarn(x, z);
  if (i >= 0) return LAIN[i].y;
  let best = 1e9,
    y = 0;
  for (const p of WATER) {
    const d = edge(p, x - HOME.x, HOME.z - z);
    if (d < best) [best, y] = [d, p.y];
  }
  return HOME.y + y;
};
/** Metres to the edge of one of them. */
export const edgeOf = edge;

export const GL_POOLS = `
  uniform sampler2D uPools, uTarn; uniform vec4 uPoolsAt, uTarns[${HOLLOWS.length}]; uniform float uFill, uLush[${HOLLOWS.length}];
  /** What poolAt leaves about the water it has found: how full it is, metres its edge has still to go, and how far from where it has gone green, with how bright an edge.
      It is one of the wells' if gWell is 1. Nothing green is said of the oasis itself, which has numbers of its own. */
  float gFill, gLeft, gWell; vec4 gGreen;
  /** Metres to the edge of the nearest water, how near it is to where some comes down, how white the stone is, and how high it stands. */
  vec4 poolAt(vec2 p){
    gFill = uFill; gLeft = 0.; gWell = 0.; gGreen = vec4(0.);
    vec2 q = vec2(p.x - uPoolsAt.x, uPoolsAt.y - p.y) * uPoolsAt.zw;
    if (max(abs(q.x - .5), abs(q.y - .5)) <= .495) return textureLod(uPools, q, 0.);
    for (int i = 0; i < ${HOLLOWS.length}; i++) {
      vec4 t = uTarns[i]; vec2 d = (p - t.xy) / ${SPAN.toFixed(1)};
      if (max(abs(d.x), abs(d.y)) > .49) continue;
      gFill = t.z; gLeft = (1. - t.z) * ${WELLING.toFixed(1)}; gWell = 1.; gGreen = vec4(t.xy, uLush[i], t.w);
      return textureLod(uTarn, vec2((float(i) + d.x + .5) / ${HOLLOWS.length.toFixed(1)}, d.y + .5), 0.);
    }
    return vec4(99., 0., 0., -9.);
  }`;
export const POOLS = { uPools: MAP, uPoolsAt: FRAME, uFill: FILL, uTarn: TARN, uTarns: TARNS, uLush: LUSH };
