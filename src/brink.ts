/* SKYHENGE GUARDIANS / brink.ts
   The ways down through the canyon's lava at home, as they look from outside: the head of an old shaft. A ring of worn stones with long stone feathers laid out
   round it like the rays of a sun, the same as on the seal in front of the great room. It has sunk and leans, so on its low side the lava comes over it in slow
   tongues and on its high side it stands clear. Inside, the shaft is lined with stones, and feathers point the way down.
     brink   the stone and the lava of one of them */
import * as THREE from 'three';
import { plume } from './aerie';
import { MOUTHS, ROOM, noise, out } from './burrow';
import { Carver } from './carver';
import type { Stuff } from './carver';
import { CFG, TAU, clamp, hash2, lerp, seeded, smooth } from './config';
import { Ooze } from './ooze';
import type { Lie } from './ooze';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  C = (hex: number) => new THREE.Color(hex);
const IVORY = 0xb29a80,
  SAND = 0x8d7565,
  TEAL = 0x4a7472,
  CORAL = 0x8f5442,
  STONE = [0x9a7f69, 0x8a705e, 0xa58a70, 0x7d6557] as const,
  GOLD = 0xe0a356;
/** How many stones the ring has, how far in and out they go, how high they stand over the middle of it, and how much it leans. */
const RING = { n: 22, from: 14.1, to: 18.2, top: 1.6, lean: 0.12 } as const;
/** Where the lava comes over, a broad apron of it and what sags out of that: how far round from the lowest place, how wide to either side, how thick, and how far down it has got. */
const TONGUES = [
  { at: -0.02, half: 8.4, thick: 1.5, deep: 3.4, drips: false },
  { at: 0.08, half: 4.9, thick: 2, deep: 18, drips: false },
  { at: -0.41, half: 2, thick: 1.7, deep: 6.8, drips: true },
  { at: 0.47, half: 1.5, thick: 1.35, deep: 4.9, drips: true },
  { at: 1.09, half: 2.5, thick: 1.15, deep: 11, drips: true },
  { at: -1.16, half: 2.5, thick: 1.2, deep: 4.6, drips: true },
] as const;
/** Which of the stones are gone: how far round from the lowest place, and how far to either side. */
const GAPS = [
  [1.09, 0.16],
  [-1.16, 0.15],
] as const;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Which way it leans: away from the volcano and to one side, so that whoever comes from there sees the lava on the far wall of it. */
const LOW = MOUTHS.map(m => Math.atan2(m.z - ROOM.z, m.x - ROOM.x) + 0.7 * Math.sign(m.x));
/** How far a point is outside the ring and the first stones under it, which stand further in than the rock behind them, and the lava on them further still. Wider over the lava, so that a ship slides in. */
export function lining(x: number, y: number, z: number) {
  const h = y - CFG.lavaY;
  if (h > 8 || h < -12) return -30;
  for (const [i, m] of MOUTHS.entries()) {
    const q = Math.hypot(x - m.x, z - m.z);
    if (q < 24) return q - 12.9 + 2 * smooth(0.66, 0.44, Math.abs(wrap(Math.atan2(z - m.z, x - m.x) - LOW[i]))) - 1.5 * Math.max(h, 0) - 3 * Math.max(-7 - h, 0);
  }
  return -30;
}

export function* brink(m: (typeof MOUTHS)[number], rock: THREE.Material, lava: THREE.Material): Generator<THREE.Mesh | null> {
  const rng = seeded(Math.round(m.x) & 255),
    low = LOW[MOUTHS.indexOf(m)],
    /** A point of it: how far round, how far out, and how high while it still stood straight. */
    on = (a: number, r: number, y: number) => V(m.x + Math.cos(a) * r, CFG.lavaY + y - RING.lean * r * Math.cos(a - low) * smooth(-11, -1.5, y), m.z + Math.sin(a) * r),
    /** How far out the rock of the shaft is, or nothing where the tunnel goes off. */
    wall = (a: number, y: number) => {
      for (let r = 11; r < 17.5; r += 0.25) if (out(m.x + Math.cos(a) * r, CFG.lavaY + y, m.z + Math.sin(a) * r) > -0.35) return Math.min(r, 14.6);
      return 0;
    },
    b = new Carver((x, y, z, nx, ny, nz) => {
      const h = y - CFG.lavaY,
        q = Math.hypot(x - m.x, z - m.z),
        day = smooth(-13, 0.5, h),
        up = (0.5 + 0.5 * ny) ** 1.5,
        // what is outside is lit from under by the canyon's lava, and what is inside by what is further down
        lit = q > 14.3 && h > -0.8 ? 0.62 * Math.exp(-Math.max(h, 0) / 2) * clamp(0.62 - 0.6 * ny, 0, 1) : clamp(0.45 - 0.5 * ny, 0.08, 1) * lerp(0.16, 1.5, smooth(-2, -15, h));
      return [0.16 + day * (0.92 * up + 0.12 * Math.max(0, nx)), 0.085 + day * (0.62 * up + 0.07 * Math.max(0, nx)), 0.085 + day * (0.56 * up + 0.05 * Math.max(0, nx)), lit];
    }, 0),
    /** One stone: a wedge of the ring with its edges worn off. `face`: which side of it is seen, the top or the inside. */
    stone = (a: number, wide: number, r0: number, r1: number, y0: number, y1: number, hex: number, inside: boolean) => {
      const cut = 0.2 + rng() * 0.16,
        turn = (rng() - 0.5) * 0.05,
        s: Stuff = { wild: 0.42 },
        c = C(hex).multiplyScalar(0.8 + rng() * 0.4),
        at = (u: number, v: number, w: number, k: number) => {
          // u round it, v up it, w out, each from -1 to 1. k: how much is cut off its edges there
          const r = lerp(r0, r1, (w * (1 - k * 0.08) + 1) / 2),
            y = lerp(y0, y1, (v + 1) / 2) - (v > 0 ? k * cut * 0.9 : 0) + turn * u * 3;
          return on(a + (u * (wide - k * cut * 0.9)) / 2 / r, inside && w < 0 ? r + k * cut * 0.7 : r, y);
        },
        ring = (v: number, k: number) => [at(-1, v, -1, k), at(1, v, -1, k), at(1, v, 1, k), at(-1, v, 1, k)];
      if (inside) {
        // only the side that shows, and its cut edges
        const F = (k: number, w: number) => [on(a - (wide - k * 2) / 2 / r0, r0 + w, y0 + k), on(a + (wide - k * 2) / 2 / r0, r0 + w, y0 + k), on(a + (wide - k * 2) / 2 / r0, r0 + w, y1 - k), on(a - (wide - k * 2) / 2 / r0, r0 + w, y1 - k)],
          O = F(0.04, 0.55),
          I = F(cut, 0);
        b.quad(I[0], I[1], I[2], I[3], c, s);
        for (let i = 0; i < 4; i++) b.quad(O[i], O[(i + 1) % 4], I[(i + 1) % 4], I[i], c, { wild: 0.42, open: 0.55 });
        return;
      }
      const A = ring(-1, 0),
        B = ring(0.72, 0),
        T = ring(1, 1.6);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        b.quad(B[j], B[i], A[i], A[j], c, s);
        b.quad(T[j], T[i], B[i], B[j], c, s);
      }
      b.quad(T[0], T[1], T[2], T[3], c, s);
      // a line of gold let into the top, where it is still there
      if (rng() < 0.45) {
        const g = 0.035,
          L = (r: number, q: number) => on(a + (q * wide * 0.4) / r, r, y1 + g + turn * q * 2.4);
        b.quad(L(16.2, -1), L(16.2, 1), L(16.6, 1), L(16.6, -1), C(GOLD), { gold: 0.9, wild: 0.5, open: 0.42 });
      }
    },
    gone = (a: number) => GAPS.some(([at, half]) => Math.abs(wrap(a - low - at)) < half);

  /* the ring */
  for (let i = 0; i < RING.n; i++) {
    const a = low + ((i + 0.5) / RING.n) * TAU;
    if (gone(a)) continue;
    const drop = rng() < 0.16 ? 0.5 + rng() * 0.5 : rng() * 0.16;
    stone(a, (TAU / RING.n) * 16 * 0.97, RING.from + rng() * 0.25, RING.to + rng() * 0.4, -2.6, RING.top - drop, STONE[i % 4], false);
  }
  yield null;
  // what is behind the stones and between them
  b.sheet(
    [1, -1.5, -4.5].map(y => Array.from({ length: 49 }, (_, j) => on((-j / 48) * TAU, 15.3, y))),
    C(0x2b2026),
    { wild: 1, open: 0.5 },
  );
  b.sheet(
    [0.6, -3].map(y => Array.from({ length: 49 }, (_, j) => on((j / 48) * TAU, 17.6, y))),
    C(0x2b2026),
    { wild: 1, open: 0.5 },
  );
  /* the rays: feathers of stone, a long one under every joint and a short one on every stone */
  for (const short of [false, true])
    for (let i = 0; i < RING.n; i++) {
      const a = low + ((i + (short ? 0.5 : 0)) / RING.n) * TAU + (rng() - 0.5) * 0.02;
      if (rng() < (short ? 0.16 : 0.07) || (short && gone(a))) continue;
      const at = on(a, 17.7, short ? 1.05 : 0.62),
        end = on(a, short ? 24.5 : 30.5, short ? -0.1 : -1.5),
        way = end.clone().sub(at),
        // some have broken off
        long = way.length() * (rng() < 0.3 ? 0.45 + 0.3 * rng() : 1);
      plume(b, at, way, long, short ? 2.9 : 3.7, V(0, 1, 0), { body: short ? SAND : IVORY, tip: short ? TEAL : CORAL, from: short ? 0.62 : 0.6, spine: true, under: 0.35, tilt: 0.05, wild: 0.5 });
    }
  yield null;
  /* inside: feathers that point down, and under them the stones the shaft is lined with, as far as the rock goes straight down */
  const N = 24;
  for (let c = 0; c < 6; c++) {
    const y = -1.7 - c * 2.15;
    for (let i = 0; i < N; i++) {
      const a = ((i + (c % 2) * 0.5) / N) * TAU,
        r = Math.min(wall(a, y - 2.1) || 99, wall(a, y) || 99);
      if (r > 20 || (c > 1 && noise(i * 0.7, c * 0.9, m.x) < 0.33)) continue;
      stone(a, (TAU / N) * r, r - (c < 3 ? 0.55 + rng() * 0.25 : 0), r, y - 2.12, y, STONE[(i + c) % 4], true);
    }
    yield null;
  }
  for (let i = 0; i < 18; i++) {
    const a = low + ((i + 0.5) / 18) * TAU,
      r = wall(a, -5);
    if (!r || rng() < 0.1) continue;
    const at = on(a, 13.5, -0.3),
      end = on(a, Math.min(13.2, r - 1), -7.2);
    plume(b, at, end.clone().sub(at), end.distanceTo(at) * (rng() < 0.2 ? 0.7 : 1), 3.4, V(-Math.cos(a), 0, -Math.sin(a)), { body: i % 2 ? 0xd8c2a2 : IVORY, tip: i % 2 ? CORAL : TEAL, from: 0.6, spine: true, under: 0.3, tilt: 0.05, wild: 0.3 });
  }
  yield new THREE.Mesh(b.build(), rock);

  /* the lava that has found its way over */
  const o = new Ooze();
  TONGUES.forEach(({ at, half, thick, deep, drips }, k) => {
    const a = low + at,
      cut = gone(a) ? 1.5 : 0,
      line: Lie[] = [],
      lay = (r: number, y: number, nr: number, ny: number, h: number, t: number) => line.push({ at: on(a + 0.05 * Math.sin(y * 0.5 + k), r, y), face: V(Math.cos(a) * nr, ny, Math.sin(a) * nr).normalize(), half: half * (half > 6 ? Math.min(h, 1.12) : h), thick: thick * t });
    // out of the lake, up against the ring, over it, and down
    lay(28, -1.9 - cut * 0.4, 0, 1, 1.35, 0.6);
    lay(23.5, 0.1 - cut * 0.5, 0, 1, 1.4, 0.8);
    lay(19, 1.25 - cut * 0.8, 0, 1, 1.15, 0.8);
    lay(16.2, 1.6 - cut, -0.15, 1, 0.95, 0.78);
    lay(14.5, 1.35 - cut, -0.6, 0.8, 0.92, 0.85);
    lay(13.6, 0.2 - cut * 0.7, -1, 0.35, 0.95, 1);
    const floor = -deep;
    for (let y = -2; y > floor; y -= 1.5) {
      const q = y / floor,
        r = wall(a, y) || 14.4;
      lay(Math.min(13.5, r - 0.6), y, -1, 0.1, lerp(0.95, half > 4 ? 0.42 : 0.7, q ** 0.7) + 0.18 * (hash2(k, Math.round(y)) - 0.5), lerp(1, 0.75, q) + 0.25 * smooth(0.6, 1, q) * +drips);
    }
    lay(Math.min(13.5, (wall(a, floor) || 14.4) - 0.6), floor, -1, 0, half > 4 && half < 6 ? 0.42 : 0.7, drips ? 1 : 0.8);
    o.tongue(line, k + 1 + (m.x > 0 ? 0 : 9), { drips, open: deep > 15, about: m });
  });
  yield new THREE.Mesh(o.build(), lava);
}
