/* SKYHENGE GUARDIANS / moorings.ts
   The island of the ships: its shape, and the stonework on it. An open fan of paved rays runs from where you come in, with a place for a ship at
   the end of each, and behind them stand old gates of rough stone, wide enough to fly on through. The ships themselves, and what they float over, come with
   home (home.ts). Every place is in layout.ts. It draws no numbers from the map's own row, so nothing else moves with it. */
import * as THREE from 'three';
import { TAU, lerp, seeded, smooth } from './config';
import { BERTHS, FLEET, RAY, downRay, moored, mooring } from './layout';
import { Leaves } from './leaves';
import { paver } from './obelisk';
import { carved, inscribe } from './runes';
import { FLEET as SAYS } from './carvings';
import { GeoBatch, M, box, cyl } from './world';
import type { WorldBuilder } from './world';
import type { Island, Random, ScenerySlot } from './types';

/** How high over the rim the lower ground is, and the step over that. Low enough to fly over from a ship in front without climbing. */
const COURT = 4.2,
  STEP = 4.8,
  /** The floor at the foot of the fan. */
  FOOT = 9.5,
  /** The gates behind the ships: how far out they stand, how far each upright is from the middle of its gate, how tall those are over the ground there on the
      ray in the middle and on the ones beside it, and the single stones past them. The ways out of all the places go through a gate or beside one. */
  GATES = { r: 88, half: 6.7, tall: [16.8, 14.2], lone: 1.74, stump: 10.6 },
  STONE = [0xd8c6ad, 0xcbb89f, 0xbfae98, 0xe0d0b6],
  DARK = 0x8d7f7a,
  GOLD = 0xe0a356;

/** The island itself, in place of the one that was dealt. */
export const moorage = (dealt: Island): Island => {
  const back = Math.atan2(moored(FLEET.foot + 1, 0)[1] - FLEET.z, moored(FLEET.foot + 1, 0)[0] - FLEET.x),
    rim = Float32Array.from({ length: 257 }, (_, k) => {
      // long at the front, where you come in, and drawn in on both sides of that, like the root of a fan
      const a = (k / 256) * TAU,
        off = Math.abs(Math.atan2(Math.sin(a - back), Math.cos(a - back)));
      return FLEET.R * (0.985 + 0.09 * smooth(2.7, 3.05, off) - 0.09 * Math.exp(-(((off - 2.3) / 0.36) ** 2)) + 0.022 * Math.sin(a * 7 + 1) + 0.016 * Math.sin(a * 13));
    });
  return {
    ...dealt,
    x: FLEET.x,
    z: FLEET.z,
    R: FLEET.R,
    rise: COURT + STEP,
    rim,
    reach: Math.max(...rim) ** 2,
    seep: null,
    shape: (x, z, out) => {
      const [deep, side] = mooring(x, z);
      return COURT * smooth(1, 0.87, out) + (deep > 0 ? STEP * smooth(FLEET.wall + 0.2, FLEET.wall + 1.6, Math.hypot(deep, side)) : 0);
    },
  };
};
/** Whether there is stone underfoot, so that no grass grows. */
export const paved = (x: number, z: number) => {
  const [deep, side] = mooring(x, z),
    r = Math.hypot(deep, side),
    a = Math.atan2(side, deep);
  if (r < FOOT + 2 || (deep > 0 && Math.abs(r - FLEET.wall - 0.6) < 3)) return true;
  if (Math.abs(side) < 4.4 && deep > FLEET.wall - 9 && deep < FLEET.wall + 2) return true;
  return BERTHS.some(b => !b.row && ((r < b.r && Math.abs(a - b.a) * r < 2.6) || Math.hypot(side - Math.sin(b.a) * b.r, deep - Math.cos(b.a) * b.r) < 7.2));
};

/** A stone roughly dressed, `w` by `d` across and `h` high from the ground up: worn round at its corners, thinner at the top, and out of true everywhere. */
const hewn = (w: number, h: number, d: number, q: Random, thin = 0.82) => {
  const N = 20,
    ROWS = 7,
    pos: number[] = [],
    lump = Array.from({ length: 4 }, () => q() * TAU),
    row = (i: number) => {
      const t = i / ROWS,
        k = lerp(1, thin, t) * (i === ROWS ? 0.9 : 1),
        dx = (q() - 0.5) * 0.16 * w * (i ? 1 : 0),
        dz = (q() - 0.5) * 0.12 * d * (i ? 1 : 0);
      return Array.from({ length: N }, (_, j) => {
        const a = ((j + 0.5) / N) * TAU,
          [c, s] = [Math.cos(a), Math.sin(a)],
          out = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** (-1 / 5) * (1 + 0.035 * Math.sin(a * 3 + t * 5 + lump[0]) + 0.03 * Math.sin(a * 5 - t * 9 + lump[1]));
        return new THREE.Vector3((c * out * w * k) / 2 + dx, h * t + (i === ROWS ? 0.03 * h * Math.sin(a + lump[2]) : 0), (s * out * d * k) / 2 + dz);
      });
    },
    rows = Array.from({ length: ROWS + 1 }, (_, i) => row(i)),
    put = (...all: THREE.Vector3[]) => all.forEach(v => pos.push(v.x, v.y, v.z)),
    lid = (ring: THREE.Vector3[], up: boolean) => {
      const mid = ring.reduce((m, v) => m.addScaledVector(v, 1 / N), new THREE.Vector3());
      ring.forEach((v, j) => (up ? put(v, mid, ring[(j + 1) % N]) : put(mid, v, ring[(j + 1) % N])));
    };
  for (let i = 0; i < ROWS; i++)
    for (let j = 0; j < N; j++) {
      const n = (j + 1) % N;
      put(rows[i][j], rows[i + 1][j], rows[i + 1][n], rows[i][j], rows[i + 1][n], rows[i][n]);
    }
  lid(rows[ROWS], true);
  lid(rows[0], false);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
};

/** Puts up all that stands there. What it is made of goes with the rest of the scenery, but for the words on the old stones at the back, which it hands back. */
export function buildMoorings(world: WorldBuilder, isl: Island, still: Record<ScenerySlot, THREE.BufferGeometry[]>) {
  const rng = seeded(7310),
    b = new GeoBatch(rng),
    g = new GeoBatch(seeded(7311)),
    leaf = new Leaves(),
    [X, Z] = moored(0, 0),
    fan = M(X, 0, Z, 0, downRay(0)),
    /** On a ray, `r` metres out: +z is back toward the foot of the fan. */
    on = (a: number, r: number, y: number) => fan.clone().multiply(M(0, 0, 0, 0, -a)).multiply(M(0, y, -r)),
    tone = () => STONE[Math.floor(rng() * STONE.length)],
    low = isl.base + COURT,
    high = low + STEP,
    ring = (r0: number, r1: number, a: number, wide: number, y0: number, y1: number, colour: number, opt = {}) => b.add(paver(r0, r1, Math.PI - a, wide, y0, y1), fan, colour, opt),
    solid = (deep: number, side: number, r: number, from: number, to: number) => world.colliders.push({ x: moored(deep, side)[0], z: moored(deep, side)[1], r, low: from, top: to, nm: 0, mono: false });
  b.patina = true;
  g.lit = false;

  // the floor at the foot of the fan: a sun, with the rays running out of it
  b.add(cyl(FOOT + 0.9, FOOT + 0.2, 5, 32), fan.clone().multiply(M(0, low - 2.2)), DARK, { rough: 0.2 });
  for (const [n, r0, r1, up, turn] of [[9, 1.9, 4.6, 0.62, 0], [18, 4.9, 8, 0.54, 0.5], [24, 8.2, FOOT + 1.4, 0.42, 0]] as const)
    for (let i = 0; i < n; i++) ring(r0, r1, ((i + turn) / n) * TAU, (TAU / n) * 0.96, low - 1, low + up - rng() * 0.08, tone(), { rough: 0.1, moss: 0.35 });
  b.add(cyl(1.7, 1.8, 1.2, 12), fan.clone().multiply(M(0, low + 0.3)), GOLD, { gold: 1 });
  for (const [r, y] of [[4.75, 0.5], [8.1, 0.42]]) b.add(new THREE.TorusGeometry(r, 0.17, 4, 48).rotateX(Math.PI / 2), fan.clone().multiply(M(0, low + y)), GOLD, { gold: 1 });
  for (let i = 0; i < 9; i++) carved(g, SAYS.floor[(i + 4) % 9], on(((i + 0.5) / 9) * TAU, 6.5, low + 0.6).multiply(M(0, 0, 0, -Math.PI / 2, 0, 0, 0.62, 0.62, 1)), 0xffffff);

  for (const { a, r, row } of BERTHS) {
    if (row) continue;
    // a way of flagstones to each place, wider as it goes, with a gap down the middle that its light lies in
    const N = 12;
    for (let i = 0; i < N; i++) {
      const from = FOOT + 2 + (i / N) * (r - FOOT - 8.4),
        long = (r - FOOT - 8.4) / N - 0.16,
        w = lerp(0.8, 1.7, i / N);
      for (const k of [-1, 1]) b.add(box(w, 0.9, long), on(a, from + long / 2, low - 0.08 - rng() * 0.07).multiply(M(k * (w / 2 + 0.3), 0)), tone(), { rough: 0.09, moss: 0.5 });
    }
    for (let i = 0; i < 14; i++) b.add(paver(3.4, 6.6, (i / 14) * TAU, (TAU / 14) * 0.96, -0.7, 0.32 - rng() * 0.08), on(a, r, low), tone(), { rough: 0.1, moss: 0.45 });
    // and a word on the wall behind it, laid along the curve
    const word = SAYS.wall[Math.round(a / RAY + 2.5)];
    [...word].forEach((c, i) => carved(g, c, on(a + ((i - (word.length - 1) / 2) * 2.15) / (FLEET.wall - 1.28), FLEET.wall - 1.28, low + 2.35).multiply(M(0, 0, 0, 0, 0, 0, 1.05, 1.05, 1)), 0xffffff));
  }

  // the step: a wall right across the island, with a stair in the middle and a pillar where each pier stands before it
  const N = 44;
  for (let i = 0; i < N; i++) {
    const wide = (Math.PI * 1.02) / N,
      a = (i + 0.5 - N / 2) * wide,
      [x, z] = moored(Math.cos(a) * FLEET.wall, Math.sin(a) * FLEET.wall);
    if (Math.hypot(x - isl.x, z - isl.z) > world.radiusAt(isl, Math.atan2(z - isl.z, x - isl.x)) * 0.985 || Math.abs(Math.sin(a) * FLEET.wall) < 4) continue;
    const y = world.islandHeight(isl, ...moored(Math.cos(a) * (FLEET.wall - 2), Math.sin(a) * (FLEET.wall - 2))) - 2;
    ring(FLEET.wall - 1, FLEET.wall + 2.2, a, wide * 0.985, y, low + 2.3 - rng() * 0.1, tone(), { rough: 0.16, moss: 0.4 });
    ring(FLEET.wall - 0.75, FLEET.wall + 2.2, a + wide * 0.03, wide * 0.985, low + 2.3, high - 0.3, tone(), { rough: 0.16, moss: 0.4 });
    ring(FLEET.wall - 0.92, FLEET.wall + 0.4, a, wide, high - 0.62, high - 0.32, GOLD, { gold: 1 });
    ring(FLEET.wall - 1.35, FLEET.wall + 2.6, a, wide * 0.985, high - 0.32, high + 0.34, tone(), { rough: 0.1, moss: 0.6 });
  }
  for (let i = 0; i < 9; i++) {
    const y = low + ((i + 1) / 9) * (STEP + 0.3);
    b.add(box(7, 1.6, 1.3), on(0, FLEET.wall - 6.4 + i, y - 0.8), tone(), { rough: 0.08, moss: 0.4 });
  }
  for (const k of [-1, 1]) {
    b.add(box(1.3, 2.4, 9.6), on(0, FLEET.wall - 2.2, low + 1).multiply(M(k * 4.2, 0)), tone(), { rough: 0.14, moss: 0.4 });
    b.add(box(1.5, STEP + 1.4, 2.4), on(0, FLEET.wall, low + STEP / 2).multiply(M(k * 4.2, 0)), tone(), { rough: 0.12 }).add(box(1.7, 0.4, 2.6), on(0, FLEET.wall, high + 0.85).multiply(M(k * 4.2, 0)), GOLD, { gold: 1 });
  }

  // a pier between every two ships. They stay lower than a ship floats, so the way is open to all sides
  for (const n of [-3, -2, -1, 1, 2, 3]) {
    const a = n * RAY,
      r = BERTHS[0].r,
      at = on(a, r, low);
    b.add(box(3.4, 0.9, 3.4), at.clone().multiply(M(0, 0.3)), tone(), { rough: 0.12, moss: 0.5 }).add(box(2.6, 0.8, 2.6), at.clone().multiply(M(0, 1.1)), tone(), { rough: 0.1 });
    b.add(cyl(0.85, 1.35, 3.6, 4), at.clone().multiply(M(0, 3.2, 0, 0, Math.PI / 4)), tone(), { rough: 0.1 });
    b.add(cyl(1.02, 1.02, 0.3, 4), at.clone().multiply(M(0, 5, 0, 0, Math.PI / 4)), GOLD, { gold: 1 }).add(cyl(0.02, 0.86, 1.3, 4), at.clone().multiply(M(0, 5.8, 0, 0, Math.PI / 4)), GOLD, { gold: 1 });
    const nth = n + (n < 0 ? 3 : 2);
    for (const f of [0, 1]) carved(g, SAYS.piers[f][f ? 5 - nth : nth], at.clone().multiply(M(0, 0, 0, 0, f * Math.PI)).multiply(M(0, 3.1, 0.84, -0.098, 0, 0, 0.6, 0.6, 1)), 0xffffff);
    solid(Math.cos(a) * r, Math.sin(a) * r, 1.4, low - 2, low + 6.4);
    // and its pillar in the wall
    if (Math.abs(n) > 2) continue;
    b.add(box(2.6, STEP + 1.2, 1.6), on(a, FLEET.wall - 1.2, low + STEP / 2 - 0.2), tone(), { rough: 0.12 }).add(box(2.9, 0.45, 1.9), on(a, FLEET.wall - 1.2, high + 0.6), GOLD, { gold: 1 });
  }

  const words = gates();
  // trees to the sides, where nothing is flown past
  world.rng = seeded(7313);
  for (const [deep, side] of [[8, 25], [18, 34], [27, 41], [22, 45], [36, 50], [95, 7], [96, 20], [90, 41], [84, 47]])
    for (const k of [-1, 1]) {
      if (deep === 18 && k < 0) continue; // the stream runs there
      const [x, z] = moored(deep + (k > 0 ? 2.2 : 0), k * side),
        out = Math.hypot(x - isl.x, z - isl.z) / world.radiusAt(isl, Math.atan2(z - isl.z, x - isl.x));
      if (out < 0.94) world.cypress(leaf, x, z, 6 + rng() * 4.5);
    }
  still.ruin.push(b.build());
  still.leaf.push(leaf.build());
  still.glyph.push(g.build());
  return words;

  /** Three gates of two uprights and a stone laid over them, and a single one at either end. The last lintel has slid down on one side. */
  function gates() {
    const q = seeded(7312),
      cut = new GeoBatch(seeded(7314)),
      { r, half, tall, lone, stump } = GATES;
    cut.lit = false;
    /** One upright, `side` metres along from the ray `a`, with its word cut in the front from the top down. */
    const upright = (a: number, side: number, h: number, word: string, whole = true) => {
      const spot = on(a, r, 0).multiply(M(side, 0)),
        [x, z] = [spot.elements[12], spot.elements[14]],
        y = world.islandHeight(isl, x, z),
        at = on(a, r, y).multiply(M(side, 0, 0, 0, 0, Math.sign(side || a) * 0.022)),
        hue = STONE[Math.floor(q() * 3)];
      b.add(hewn(4.6, h + 1.2, 3.5, q), at.clone().multiply(M(0, -1.2)), hue, { sharp: 34, moss: 0.35 });
      // packed round the foot with smaller ones
      for (let i = 0; i < 6; i++) {
        const t = ((i + q() * 0.6) / 6) * TAU,
          w = 1.1 + q() * 0.9;
        b.add(hewn(w * 1.4, w, w, q, 0.7), at.clone().multiply(M(Math.cos(t) * 2.9, -0.35, Math.sin(t) * 2.4, 0, -t, 0)), STONE[2], { sharp: 34, moss: 0.7 });
      }
      if (whole) b.add(box(4.16, 0.42, 3.24), at.clone().multiply(M(0, h - 1.5)), GOLD, { gold: 1 });
      const long = h - (whole ? 4.4 : 2.6);
      inscribe(cut, word, at.clone().multiply(M(0, 1.7 + long / 2, 1.78, -0.02)), { down: true, size: 0.8, room: long, deep: 0.3 });
      world.colliders.push({ x, z, r: 2.3, low: y - 2, top: y + h, nm: 0, mono: false });
      return y + h;
    };
    /** The stone over two of them, from one top to the other. */
    const lintel = (a: number, y0: number, y1: number) => {
      const long = half * 2 + 5.4,
        lean = Math.atan2(y1 - y0, half * 2),
        at = on(a, r, (y0 + y1) / 2).multiply(M(0, 0, 0, 0, 0, lean));
      b.add(hewn(3.1, long, 4.2, q, 0.94), at.clone().multiply(M(long / 2, 1.5, 0, 0, 0, Math.PI / 2)), STONE[1], { sharp: 34, moss: 0.5 });
      b.add(box(0.5, 3.36, 4.46), at.clone().multiply(M(-half, 1.5)), GOLD, { gold: 1 }).add(box(0.5, 3.3, 4.4), at.clone().multiply(M(half, 1.5)), GOLD, { gold: 1 });
      for (let i = -2; i <= 2; i++) {
        const p = new THREE.Vector3().setFromMatrixPosition(at.clone().multiply(M(i * 3.8, 1.5)));
        world.colliders.push({ x: p.x, z: p.z, r: 2.1, low: p.y - 1.8, top: p.y + 1.8, nm: 0, mono: false });
      }
    };
    SAYS.gates.forEach(([left, right], i) => {
      const a = (i - 1) * RAY,
        h = tall[Math.abs(i - 1)],
        slid = i === 2;
      lintel(a, upright(a, -half, h, left), upright(a, half, slid ? h - 3.4 : h, right));
    });
    upright(-lone * RAY, 0, stump, SAYS.lone[0], false);
    upright(lone * RAY, 0, stump, SAYS.lone[1], false);
    return cut.build();
  }
}
