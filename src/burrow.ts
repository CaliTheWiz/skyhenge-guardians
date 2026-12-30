/* SKYHENGE GUARDIANS / burrow.ts
   The shape of the tunnels under the canyon's lava, as plain numbers: two ways down that begin as holes in the lava, meet in front
   of a great room under the volcano, and the shaft that goes up from that room into the volcano's own vent. Everything is a row of round rooms
   and the ways between them. What is drawn (warren.ts), what stops a ship or a shot, and where the lens may go are all read
   from here, so they can't disagree. */
import { TAU, clamp, hash2, lerp, smooth } from './config';

/** The great room: its middle, how far out its wall is, how high up and down from there it goes, how round its edges are, and the lava in it. */
export const ROOM = { x: 0, y: -279, z: -17, r: 67, half: 64, round: 44, lava: -336 } as const;
/** A place in the tunnels. Angles go round the volcano, in degrees, with 90 to the south. */
type Place = readonly [deg: number, out: number, y: number, r: number];
/** `m` and `w` are the ways down. The rest is where the ways fork: `a`, `b` and `c` in the east, `d`, `e` and `f` in the west. */
const PLACES = {
  m0: [-28, 262, -118, 15],
  m1: [-28, 262, -138, 14.5],
  m2: [-20, 232, -160, 12.5],
  m3: [-6, 222, -176, 12],
  a: [6, 238, -186, 21],
  a1: [18, 268, -180, 11.5],
  a2: [29, 283, -190, 16],
  m4: [14, 196, -198, 11.5],
  m5: [2, 168, -210, 12],
  m6: [-14, 158, -216, 12],
  b: [-31, 172, -224, 22],
  b1: [-46, 148, -214, 11.5],
  b2: [-60, 164, -224, 16],
  m7: [-36, 214, -240, 12],
  m8: [-21, 238, -253, 12],
  m9: [-5, 222, -263, 12],
  c: [8, 196, -270, 20],
  c1: [20, 228, -258, 11.5],
  c2: [32, 220, -248, 15],
  m10: [24, 168, -281, 12],
  m11: [40, 178, -291, 12],
  m12: [56, 160, -293, 12.5],
  m13: [71, 176, -289, 12],
  w0: [153, 265, -118, 15],
  w1: [153, 265, -138, 14.5],
  w2: [145, 238, -160, 12.5],
  w3: [158, 212, -176, 12],
  d: [172, 224, -188, 21],
  d1: [184, 254, -180, 11.5],
  d2: [196, 262, -192, 16],
  w4: [181, 188, -202, 11.5],
  w5: [197, 174, -214, 12],
  e: [213, 190, -224, 21],
  e1: [227, 166, -214, 11.5],
  e2: [242, 180, -206, 16],
  w6: [207, 226, -240, 12],
  w7: [191, 234, -251, 12],
  f: [175, 214, -262, 20],
  f1: [163, 246, -252, 11.5],
  f2: [150, 236, -242, 15],
  w8: [165, 180, -274, 12],
  w9: [149, 172, -284, 12],
  w10: [132, 186, -293, 12],
  w11: [111, 170, -291, 12],
  hall: [90, 152, -287, 27],
  /** The door of the great room, and a step inside it. */
  door: [90, 104, -281, 13],
  sill: [90, 62, -281, 15],
} as const satisfies Record<string, Place>;
export type PlaceId = keyof typeof PLACES;
/** The ways between them. `lava` runs along the floor of some. */
const WAYS: readonly (readonly [from: PlaceId, to: PlaceId, lava?: 1])[] = [
  ['m0', 'm1', 1],
  ['m1', 'm2', 1],
  ['m2', 'm3', 1],
  ['m3', 'a', 1],
  ['a', 'a1'],
  ['a1', 'a2'],
  ['a', 'm4'],
  ['m4', 'm5'],
  ['m5', 'm6', 1],
  ['m6', 'b', 1],
  ['b', 'b1'],
  ['b1', 'b2'],
  ['b', 'm7', 1],
  ['m7', 'm8', 1],
  ['m8', 'm9'],
  ['m9', 'c', 1],
  ['c', 'c1'],
  ['c1', 'c2'],
  ['c', 'm10', 1],
  ['m10', 'm11', 1],
  ['m11', 'm12'],
  ['m12', 'm13'],
  ['m13', 'hall', 1],
  ['w0', 'w1', 1],
  ['w1', 'w2', 1],
  ['w2', 'w3', 1],
  ['w3', 'd', 1],
  ['d', 'd1'],
  ['d1', 'd2'],
  ['d', 'w4'],
  ['w4', 'w5'],
  ['w5', 'e', 1],
  ['e', 'e1'],
  ['e1', 'e2'],
  ['e', 'w6', 1],
  ['w6', 'w7', 1],
  ['w7', 'f'],
  ['f', 'f1'],
  ['f1', 'f2'],
  ['f', 'w8', 1],
  ['w8', 'w9', 1],
  ['w9', 'w10'],
  ['w10', 'w11'],
  ['w11', 'hall', 1],
  ['hall', 'door'],
  ['door', 'sill'],
];
/** What is walled up: the way it is in, how far along, and what stands behind it is up to WAYS. */
export const WALLS: readonly (readonly [from: PlaceId, to: PlaceId, at: number])[] = [
  ['a', 'm4', 0.55],
  ['b', 'b1', 0.6],
  ['b', 'm7', 0.62],
  ['m8', 'm9', 0.5],
  ['c', 'c1', 0.6],
  ['m11', 'm12', 0.45],
  ['d', 'd1', 0.62],
  ['w4', 'w5', 0.5],
  ['e', 'w6', 0.62],
  ['f', 'f1', 0.62],
  ['f', 'w8', 0.62],
  ['w9', 'w10', 0.5],
  ['hall', 'door', 0.78],
];
/** Where the ways end in nothing, but for what somebody left there. */
export const ENDS: readonly PlaceId[] = ['a2', 'b2', 'c2', 'd2', 'e2', 'f2'];
/** The two holes in the lava: x, z, and how far across from the middle the hole is. */
export const MOUTHS = (['m0', 'w0'] as const).map(id => {
  const { x, z } = spotOf(id);
  return { x, z, r: 14.6 };
});
/** The way up out of the great room, to where the volcano's vent takes over. */
const SHAFT = [
  { x: 0, y: -222, z: -17, r: 20 },
  { x: 0, y: -200, z: -17, r: 15.5 },
  { x: -3, y: -160, z: -9, r: 15 },
  { x: -9, y: -96, z: 13, r: 16 },
] as const;

export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}
export function spotOf(id: PlaceId): Spot {
  const [deg, out, y, r] = PLACES[id],
    a = (deg / 360) * TAU;
  return { x: ROOM.x + Math.cos(a) * out, y, z: ROOM.z + Math.sin(a) * out, r };
}
/** A way with everything the sums need. `fa` and `fb` are the heights of its floor at each end. */
export interface Way {
  readonly a: Spot;
  readonly b: Spot;
  readonly fa: number;
  readonly fb: number;
  readonly lava: boolean;
  readonly long: number;
  readonly from: PlaceId | null;
  readonly to: PlaceId | null;
  /** The box it lies in, with some room round it. */
  readonly box: readonly [number, number, number, number, number, number];
}
/** How far under the middle of a way its floor is, as a share of its width. */
const floorOf = (s: Spot) => s.y - s.r * 0.62;
const REACH = 26,
  way = (a: Spot, b: Spot, fa: number, fb: number, lava: boolean, from: PlaceId | null = null, to: PlaceId | null = null): Way => ({
    a,
    b,
    fa,
    fb,
    lava,
    from,
    to,
    long: Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z),
    box: [
      Math.min(a.x - a.r, b.x - b.r) - REACH,
      Math.max(a.x + a.r, b.x + b.r) + REACH,
      Math.min(a.y - a.r, b.y - b.r) - REACH,
      Math.max(a.y + a.r, b.y + b.r) + REACH,
      Math.min(a.z - a.r, b.z - b.r) - REACH,
      Math.max(a.z + a.r, b.z + b.r) + REACH,
    ],
  });
/** A dry floor lies this much over lava that ends against it. */
const DRY = 1.1;
export const WAYS_OF: readonly Way[] = [
  ...WAYS.map(([from, to, lava]) => {
    const a = spotOf(from),
      b = spotOf(to);
    // the way straight down from a hole ends in the pool under it
    return way(a, b, floorOf(a.y - b.y > 15 && a.x === b.x ? b : a) + (lava ? 0 : DRY), floorOf(b) + (lava ? 0 : DRY), !!lava, from, to);
  }),
  // the great room has no floor to stand on under its door, and the shaft none at all
  ...SHAFT.slice(1).map((b, i) => way(SHAFT[i], b, -1e4, -1e4, false)),
];
export const wayOf = (from: PlaceId, to: PlaceId) => WAYS_OF.find(w => w.from === from && w.to === to)!;

/** Two shapes run into each other over this many metres. */
const K = 9;
const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** How far a point is outside one way: less than nothing inside it. */
export function outOf(w: Way, x: number, y: number, z: number) {
  const { a, b } = w,
    dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    t = clamp(((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (w.long * w.long), 0, 1),
    // it is wide at its ends, where a room is, and its own width in between
    slim = Math.min(a.r, b.r, 13.5),
    r = lerp(slim, t < 0.5 ? a.r : b.r, smooth(0.3, 0, Math.min(t, 1 - t) * (w.long / 60))),
    d = Math.hypot(x - a.x - dx * t, y - a.y - dy * t, z - a.z - dz * t) - r,
    f = lerp(w.fa, w.fb, t) - y;
  // the floor is cut flat, with a round edge
  return f < -40 ? d : -blend(-d, -f, 5);
}
/** What stands in the great room: x, z, how wide it is, and its top. The first is the great hawk, the second what lies under the light. */
export const STANDS: readonly (readonly [x: number, z: number, r: number, top: number])[] = [
  [0, -74, 15, -238],
  [0, -17, 13, -311],
  ...(
    [
      [205, 47, 6.5, -300],
      [222, 55, 5, -318],
      [192, 57, 4.5, -324],
      [-25, 47, 6.5, -292],
      [-42, 55, 5, -314],
      [-12, 57, 4.5, -322],
      [152, 53, 5.5, -309],
      [165, 58, 4, -321],
      [28, 53, 5.5, -305],
      [14, 58, 4, -319],
    ] as const
  ).map(([deg, d, r, top]) => [ROOM.x + Math.cos((deg / 360) * TAU) * d, ROOM.z + Math.sin((deg / 360) * TAU) * d, r, top] as const),
];
/** How far out the wall of the great room is at a height. */
export const wallAt = (y: number) => {
  const v = Math.max(Math.abs(y - ROOM.y) - (ROOM.half - ROOM.round), 0);
  return ROOM.r - ROOM.round + Math.sqrt(Math.max(ROOM.round ** 2 - v * v, 0));
};
/** How far a point is outside the great room. */
export function outOfRoom(x: number, y: number, z: number) {
  const q = Math.hypot(x - ROOM.x, z - ROOM.z) - (ROOM.r - ROOM.round),
    v = Math.abs(y - ROOM.y) - (ROOM.half - ROOM.round),
    d = Math.hypot(Math.max(q, 0), Math.max(v, 0)) + Math.min(Math.max(q, v), 0) - ROOM.round;
  return Math.max(d, ROOM.lava - y);
}
/** How far a point is outside all of it, or less than nothing for how deep in the open it is. Right near the rock, and only roughly further off. `ways` can be the few
    that are near, if somebody has looked. */
export function out(x: number, y: number, z: number, ways: readonly Way[] = WAYS_OF) {
  let d = outOfRoom(x, y, z);
  if (d < 0) for (const [sx, sz, r, top] of STANDS) if (y < top + 12) d = Math.max(d, -Math.hypot(Math.max(Math.hypot(x - sx, z - sz) - r, 0), Math.max(y - top, 0)));
  if (d > REACH) d = REACH;
  for (const w of ways) {
    const b = w.box;
    if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue;
    d = blend(d, outOf(w, x, y, z), K);
  }
  return d;
}

/* ---------------------------------------------------------------- the rock that is drawn */
const h3 = (x: number, y: number, z: number) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise in space, 0 to 1. */
export const noise = (x: number, y: number, z: number) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    s = (v: number) => v * v * (3 - 2 * v),
    u = s(x - i),
    v = s(y - j),
    w = s(z - k),
    at = (dz: number) => lerp(lerp(h3(i, j, k + dz), h3(i + 1, j, k + dz), u), lerp(h3(i, j + 1, k + dz), h3(i + 1, j + 1, k + dz), u), v);
  return lerp(at(0), at(1), w);
};
/** How much further out than `out` the rock is drawn: always some, so that what a ship slides along is never inside what you see. The great room was cut
    by hand, into pillars that stand close together. */
/** Which of the pillars in the wall of the great room a corner is on, and how near its edge, from 0 to 1. */
const PILLARS = 54;
export function pillarAt(x: number, z: number) {
  const a = (Math.atan2(z - ROOM.z, x - ROOM.x) / TAU + 0.5) * PILLARS,
    i = Math.floor(a);
  return { i: i % PILLARS, edge: Math.abs(a - i - 0.5) * 2 };
}
export function rough(x: number, y: number, z: number, room: number) {
  const wild = 0.45 + 2.9 * noise(x * 0.085, y * 0.085, z * 0.085) ** 2 + 1.1 * noise(x * 0.21 + 9, y * 0.21, z * 0.21);
  if (room > 12) return wild;
  const { i, edge } = pillarAt(x, z),
    // each pillar is as deep as chance has it, and broken off here and there
    step = hash2(i, 5) * 2.6 + (hash2(i, Math.floor(y / 21 + hash2(i, 2) * 3)) > 0.62 ? 1.5 : 0),
    pipe = 5 + step + 1.9 * edge ** 3;
  return lerp(pipe, wild, smooth(4, 12, room));
}
/** How high the lava stands under a point, and how far that is from any of it: below nothing over it. Ways that pass far over or under the point don't count. */
export function lavaAt(x: number, y: number, z: number, ways: readonly Way[] = WAYS_OF) {
  let sum = 0,
    by = 0,
    near = 1e9;
  for (const w of ways) {
    const { a, b } = w,
      dx = b.x - a.x,
      dz = b.z - a.z,
      l = dx * dx + dz * dz;
    if (!w.lava || l < 1) continue;
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / l, 0, 1),
      d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t) - lerp(a.r, b.r, t);
    const f = lerp(w.fa, w.fb, t);
    if (d > 60 || Math.abs(y - 9 - f) > 21) continue;
    const k = Math.exp(-(d + 20) / 2.5);
    sum += f * k;
    by += k;
    near = Math.min(near, d);
  }
  return { y: by ? sum / by : -1e4, d: near };
}
/** Metres between two corners of it. */
export const GRID = 3.6,
  BLOCK = 8;
export interface Piece {
  readonly pos: number[];
  readonly nor: number[];
  readonly idx: number[];
}
/** Draws the skin between open and rock through a cube of BLOCK cells, or nothing if there is none in it. The corners on its edge are the same as its neighbour's. */
export function skin(bx: number, by: number, bz: number): Piece | null {
  const S = GRID * BLOCK,
    mx = (bx + 0.5) * S,
    my = (by + 0.5) * S,
    mz = (bz + 0.5) * S,
    far = S * 0.87 + GRID * 2,
    room = outOfRoom(mx, my, mz) < far + 16,
    near = WAYS_OF.filter(w => {
      const b = w.box;
      return mx > b[0] - S && mx < b[1] + S && my > b[2] - S && my < b[3] + S && mz > b[4] - S && mz < b[5] + S && outOf(w, mx, my, mz) < far + K + 4;
    });
  if (!room && !near.length) return null;
  const field = (x: number, y: number, z: number) => {
      const r = outOfRoom(x, y, z);
      let d = Math.min(r, REACH);
      for (const w of near) d = blend(d, outOf(w, x, y, z), K);
      return d - rough(x, y, z, r);
    },
    N = BLOCK + 2,
    v = new Float32Array(N * N * N),
    at = (i: number, j: number, k: number) => (k * N + j) * N + i,
    X = (i: number) => bx * S + (i - 1) * GRID,
    Y = (j: number) => by * S + (j - 1) * GRID,
    Z = (k: number) => bz * S + (k - 1) * GRID;
  let inside = 0;
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if ((v[at(i, j, k)] = field(X(i), Y(j), Z(k))) < 0) inside++;
  if (!inside || inside === v.length) return null;
  const pos: number[] = [],
    nor: number[] = [],
    idx: number[] = [],
    made = new Int32Array(N * N * N).fill(-1);
  const corner = (i: number, j: number, k: number) => {
    const key = at(i, j, k);
    if (made[key] >= 0) return made[key];
    let x = 0,
      y = 0,
      z = 0,
      n = 0;
    const cross = (i0: number, j0: number, k0: number, i1: number, j1: number, k1: number) => {
      const a = v[at(i + i0, j + j0, k + k0)],
        b = v[at(i + i1, j + j1, k + k1)];
      if (a < 0 === b < 0) return;
      const t = a / (a - b);
      x += lerp(i0, i1, t);
      y += lerp(j0, j1, t);
      z += lerp(k0, k1, t);
      n++;
    };
    for (let p = 0; p < 2; p++)
      for (let q = 0; q < 2; q++) {
        cross(0, p, q, 1, p, q);
        cross(p, 0, q, p, 1, q);
        cross(p, q, 0, p, q, 1);
      }
    const px = X(i) + (x / n) * GRID,
      py = Y(j) + (y / n) * GRID,
      pz = Z(k) + (z / n) * GRID,
      e = 0.9,
      nx = field(px - e, py, pz) - field(px + e, py, pz),
      ny = field(px, py - e, pz) - field(px, py + e, pz),
      nz = field(px, py, pz - e) - field(px, py, pz + e),
      l = Math.hypot(nx, ny, nz) || 1;
    pos.push(px, py, pz);
    nor.push(nx / l, ny / l, nz / l);
    return (made[key] = pos.length / 3 - 1);
  };
  // the holes are open at the top, and the shaft where it comes out into the vent
  const top = Math.hypot(mx - ROOM.x, mz - ROOM.z) < 90 ? -112 : -129.2,
    quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
      if (Math.min(pos[a * 3 + 1], pos[b * 3 + 1], pos[c * 3 + 1], pos[d * 3 + 1]) > top) return;
      if (flip) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    };
  for (let k = 1; k <= BLOCK; k++)
    for (let j = 1; j <= BLOCK; j++)
      for (let i = 1; i <= BLOCK; i++) {
        const o = v[at(i, j, k)] < 0;
        if (o !== v[at(i + 1, j, k)] < 0) quad(corner(i, j - 1, k - 1), corner(i, j, k - 1), corner(i, j, k), corner(i, j - 1, k), o);
        if (o !== v[at(i, j + 1, k)] < 0) quad(corner(i - 1, j, k - 1), corner(i - 1, j, k), corner(i, j, k), corner(i, j, k - 1), o);
        if (o !== v[at(i, j, k + 1)] < 0) quad(corner(i - 1, j - 1, k), corner(i, j - 1, k), corner(i, j, k), corner(i - 1, j, k), o);
      }
  return idx.length ? { pos, nor, idx } : null;
}
/** Every cube there may be something in. */
export function blocks() {
  const S = GRID * BLOCK,
    seen = new Map<string, readonly [number, number, number]>(),
    lo = Math.floor,
    mark = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, near: (x: number, y: number, z: number) => number) => {
      for (let i = lo(x0 / S); i <= lo(x1 / S); i++)
        for (let j = lo(y0 / S); j <= lo(y1 / S); j++)
          for (let k = lo(z0 / S); k <= lo(z1 / S); k++) if (Math.abs(near((i + 0.5) * S, (j + 0.5) * S, (k + 0.5) * S)) < S * 0.87 + 7) seen.set(`${i},${j},${k}`, [i, j, k]);
    };
  for (const w of WAYS_OF) mark(...w.box, (x, y, z) => Math.min(outOf(w, x, y, z), 0) || outOf(w, x, y, z));
  const R = ROOM.r + 12,
    H = ROOM.half + 12;
  mark(ROOM.x - R, ROOM.x + R, ROOM.y - H, ROOM.y + H, ROOM.z - R, ROOM.z + R, outOfRoom);
  return [...seen.values()];
}
