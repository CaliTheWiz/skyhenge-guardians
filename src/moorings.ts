/* SKYHENGE GUARDIANS / moorings.ts
   The island of the ships: its shape, and the stonework on it. It is built as a bird on the wing seen from above: an open fan of paved rays is
   the tail, with a place for a ship at the end of each, and behind them stand two great wings of stone. The ships themselves, and what they float over,
   come with home (home.ts). Every place is in layout.ts. It draws no numbers from the map's own row, so nothing else moves with it. */
import * as THREE from 'three';
import { TAU, lerp, seeded, smooth } from './config';
import { BERTHS, FLEET, RAY, downRay, moored, mooring } from './layout';
import { Leaves } from './leaves';
import { paver } from './obelisk';
import { carved } from './runes';
import { FLEET as SAYS } from './carvings';
import { GeoBatch, M, box, cyl } from './world';
import type { WorldBuilder } from './world';
import type { Island, ScenerySlot } from './types';

/** How high over the rim the lower ground is, and the step over that. Low enough to fly over from a ship in front without climbing. */
const COURT = 4.2,
  STEP = 4.8,
  /** The floor at the foot of the fan. */
  FOOT = 9.5,
  /** The wings: which ray each stands on and how far out, between the ways that lead on past the ships; how high its shoulder is over the ground there. */
  WING = { a: 0.368, r: 88, up: 14.5 },
  /** The long feathers of one, from the upright one to the lowest: how long each is. */
  LONG = [27, 28.5, 28.5, 27.5, 25.5, 23, 20, 16],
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

/** One feather, cut to an edge on both sides with a ridge down the middle. It grows from the origin straight up and bends over to the side of `k`, `bend`
    radians by its tip; `wide` and `thick` are half of what they measure where it is widest. */
const feather = (long: number, wide: number, thick: number, bend: number, k: number) => {
  const N = 8,
    pos: number[] = [],
    put = (...all: THREE.Vector3[]) => all.forEach(v => pos.push(v.x, v.y, v.z)),
    rows = Array.from({ length: N }, (_, i) => {
      const t = (i / N) * 1.04,
        w = wide * lerp(0.5, 1, smooth(0, 0.4, t)) * Math.sqrt(Math.max(0.02, 1 - Math.max(0, (t - 0.62) / 0.42) ** 2)),
        d = thick * (1 - 0.6 * t),
        m = quill(long, bend, k, t);
      // the edge that is outward is the narrow one, as on a bird
      return ([[k > 0 ? 0.8 : 1.15, 0], [0, d], [k > 0 ? -1.15 : -0.8, 0], [0, -d]] as const).map(([x, z]) => new THREE.Vector3(x * w, 0, z).applyMatrix4(m));
    }),
    tip = new THREE.Vector3().applyMatrix4(quill(long, bend, k, 1));
  for (let i = 0; i < N; i++)
    for (let j = 0; j < 4; j++) {
      const q = (j + 1) % 4,
        a = rows[i][j],
        b = rows[i][q];
      if (i === N - 1) put(a, tip, b);
      else put(a, rows[i + 1][j], rows[i + 1][q], a, rows[i + 1][q], b);
    }
  put(rows[0][0], rows[0][1], rows[0][2], rows[0][0], rows[0][2], rows[0][3]);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
};
/** A point along the middle of a feather, and which way it runs there. */
const quill = (long: number, bend: number, k: number, t: number) => {
  const h = bend * t;
  return M(k * long * (bend > 0.01 ? (1 - Math.cos(h)) / bend : 0), long * (bend > 0.01 ? Math.sin(h) / bend : t), 0, 0, 0, -k * h);
};

/** Puts up all that stands there. What it is made of goes with the rest of the scenery, but for the wings and the light in them, which it hands back. */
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

  const wings = new GeoBatch(seeded(7312)),
    light = new GeoBatch(seeded(7314));
  wings.patina = true;
  light.lit = false;
  for (const k of [-1, 1]) wing(k);
  // trees to the sides, where nothing is flown past
  world.rng = seeded(7313);
  for (const [deep, side] of [[8, 25], [18, 34], [27, 41], [22, 45], [36, 50], [92, 13], [96, 20], [90, 41], [84, 47], [73, 49]])
    for (const k of [-1, 1]) {
      if (deep === 18 && k < 0) continue; // the stream runs there
      const [x, z] = moored(deep + (k > 0 ? 2.2 : 0), k * side),
        out = Math.hypot(x - isl.x, z - isl.z) / world.radiusAt(isl, Math.atan2(z - isl.z, x - isl.x));
      if (out < 0.94) world.cypress(leaf, x, z, 6 + rng() * 4.5);
    }
  still.ruin.push(b.build());
  still.leaf.push(leaf.build());
  still.glyph.push(g.build());
  return { wings: wings.build(), light: light.build() };

  function wing(k: number) {
    const deep = Math.cos(WING.a) * WING.r,
      side = k * Math.sin(WING.a) * WING.r,
      top = high + WING.up,
      foot = fan.clone().multiply(M(side, high, -deep, 0, -k * 0.3));
    // the shaft it stands on
    b.add(box(8, 1.4, 6.6), foot.clone().multiply(M(0, 0)), tone(), { rough: 0.16, moss: 0.5 }).add(box(6.6, 1.2, 5.4), foot.clone().multiply(M(0, 1.2)), tone(), { rough: 0.12, moss: 0.3 });
    for (let i = 0; i < 5; i++) {
      const w = lerp(5, 3.7, i / 4),
        h = (WING.up - 3.6) / 5;
      b.add(box(w, h - 0.12, w * 0.8), foot.clone().multiply(M(0, 1.8 + h * (i + 0.5))), tone(), { rough: 0.12 });
      if (i === 1 || i === 4) b.add(box(w + 0.4, 0.4, w * 0.8 + 0.4), foot.clone().multiply(M(0, 1.8 + h * (i + 1))), GOLD, { gold: 1 });
      for (const f of [0, 1]) if (i > 0 && i < 4) carved(g, SAYS.wings[f][+(k > 0 !== !!f)][3 - i], foot.clone().multiply(M(0, 1.8 + h * (i + 0.45), 0, 0, f * Math.PI)).multiply(M(0, 0, w * 0.4 + 0.06, 0, 0, 0, 0.6, 0.6, 1)), 0xffffff);
    }
    // the shoulder: a round stone with a sun on it that every feather grows out of
    const joint = foot.clone().multiply(M(0, WING.up));
    wings.add(cyl(3.3, 3.3, 3.6, 20).rotateX(Math.PI / 2), joint, STONE[0], { rough: 0.05 });
    for (const f of [-1, 1]) {
      wings.add(new THREE.TorusGeometry(2.9, 0.3, 5, 28), joint.clone().multiply(M(0, 0, f * 1.85)), GOLD, { gold: 1 });
      wings.add(cyl(1, 1.5, 0.7, 12).rotateX((f * Math.PI) / 2), joint.clone().multiply(M(0, 0, f * 2)), GOLD, { gold: 1 });
      for (let i = 0; i < 8; i++) light.add(box(0.24, 0.9, 0.1), joint.clone().multiply(M(0, 0, f * 1.84, 0, 0, (i / 8) * TAU)).multiply(M(0, 2)), 0xffffff);
    }
    /** One row of them, the ones in front shorter. */
    const row = (all: readonly number[], a0: number, a1: number, wide: number, thick: number, z: number, main: boolean) =>
      all.forEach((long, i) => {
        const t = i / (all.length - 1),
          a = lerp(a0, a1, t),
          bend = 0.42 * (1 - t * 0.8),
          at = joint.clone().multiply(M(0, 0, z + (i % 2) * 0.35, 0, 0, -k * a)).multiply(M(0, 2.2));
        wings.add(feather(long, wide, thick, bend, k), at, STONE[(i + (main ? 0 : 1)) % 4], { rough: 0.05, sharp: 20 });
        wings.add(feather(long * 0.93, 0.26, thick + 0.22, bend, k), at, GOLD, { gold: 1, sharp: 20 });
        if (!main) return;
        // light in the barbs
        for (const s of [0.62, 0.74])
          for (const [f, e] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
            const w = wide * (e * k > 0 ? 0.8 : 1.15) * 0.92,
              d = thick * (1 - 0.6 * s);
            light.add(box(w * 0.5, 0.15, 0.1), at.clone().multiply(quill(long, bend, k, s)).multiply(M(e * w * 0.52, 0.35, f * (d * 0.5 + 0.1), 0, f * e * Math.atan2(d, w), e * 0.5)), 0xffffff);
          }
        for (let j = 1; j < 4; j++) {
          const p = new THREE.Vector3().applyMatrix4(at.clone().multiply(quill(long, bend, k, (j + 0.4) / 4))),
            tall = (long / 8) * Math.abs(Math.cos(a + bend * 0.6)) + 1.3;
          world.colliders.push({ x: p.x, z: p.z, r: 1.7, low: p.y - tall, top: p.y + tall, nm: 0, mono: false });
        }
      });
    row(LONG, -0.06, 1.42, 2.5, 0.62, -0.6, true);
    row([15, 15.5, 15, 14, 12.5, 10.5, 8.5], 0.02, 1.36, 2.1, 0.6, 0.75, false);
    row([8.6, 8.6, 8.2, 7.4, 6.4, 5.4], 0.06, 1.3, 1.7, 0.55, 1.7, false);
    solid(deep, side, 2.9, high - 2, top + 3);
  }
}
