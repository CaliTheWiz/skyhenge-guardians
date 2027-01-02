/* SKYHENGE GUARDIANS / corals.ts
   What grows on the free reef (lagoon.ts): sixteen kinds of it, from antlers and tables to fans, sponges, giant clams and sea grass. Where each stands goes by how deep it is, how steep, and
   whether there is rock or sand, and every stretch of the reef has its own few kinds and colours, so that one place looks like no other. Nothing is kept of that: the reef is cut into squares, and a square
   plants itself when somebody comes near it, always the same. Near by everything has all its branches, further off fewer, and beyond that it is a lump of its colour.
   It is alive: soft things sway, and bend away from a ship that goes by, clams shut and worms of the sand go down into it. */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import { START } from './icefield';
import { GL_SHORE, SEA } from './icelook';
import { Coral } from './icereef';
import { noise } from './icework';
import { inside, lean, reefy, sand } from './lagoon';
import type { Air } from './icelook';
import type { Making } from './making';
import type { Random } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------- what they look like: each about two to four metres across, standing at nought, `aTip` being how far out something is ---------- */
/** Antlers. */
function antlers(q: Random, deep: number, n: number, fat: number) {
  const c = new Coral(),
    grow = (from: THREE.Vector3, way: THREE.Vector3, r: number, long: number, left: number) => {
      const to = from.clone().addScaledVector(way, long);
      c.limb(from, to, r, r * 0.74, 1 - (left + 1) / (deep + 1), 1 - left / (deep + 1), n, !left);
      if (!left) return;
      for (let i = 0, k = left === deep ? 3 : 2; i < k; i++) {
        const a = q() * TAU;
        grow(to, way.clone().add(V(Math.cos(a) * 0.8, 0.3, Math.sin(a) * 0.8)).normalize(), r * 0.74, long * (0.7 + q() * 0.25), left - 1);
      }
    };
  for (let i = 0; i < 4; i++) grow(V(Math.cos(i * 1.6) * 0.5, -0.5, Math.sin(i * 1.6) * 0.5), V(Math.cos(i * 1.6) * 0.75, 0.9, Math.sin(i * 1.6) * 0.75).normalize(), 0.24 * fat, 5.2 / (deep + 1.4), deep);
  return c.build();
}
/** Something turned on a wheel: `line` gives how wide and how high it is, `wave` how its edge goes. */
function turned(line: readonly (readonly [r: number, y: number, tip: number])[], n: number, wave: (a: number, k: number) => [number, number] = () => [1, 0], c = new Coral(), at = V()) {
  const rows = line.map(([r, y, tip], j) => {
    const k = j / (line.length - 1);
    return Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * TAU,
        [w, h] = wave(a, k);
      return c.put(V(at.x + Math.cos(a) * r * w, at.y + y + h, at.z + Math.sin(a) * r * w), V(0, 1), tip);
    });
  });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) c.face(rows[j][i], rows[j + 1][i], rows[j][i + 1], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
  return c;
}
const shaped = (c: Coral) => {
  const g = c.build();
  g.computeVertexNormals();
  return g;
};
/** A table: one wide plate with a frayed edge on a stem, and a smaller one under it. */
function table(q: Random, n: number, lod: boolean) {
  const c = new Coral();
  for (const [x, y, R, by] of lod ? [[0, 2.1, 3.7, 1]] : [[0, 2.1, 3.7, 1], [1.5, 1.05, 2, 4]]) {
    const rim = Array.from({ length: n }, () => 0.84 + q() * 0.24),
      w = (a: number, k: number): [number, number] => [lerp(1, rim[Math.round((a / TAU) * n) % n], k), 0.16 * k * Math.sin(a * 3 + by)];
    turned([[0.55, -y - 0.5, 0], [0.42, -0.9, 0.05], [R * 0.5, -0.24, 0.05], [R, 0.24, 0.9]], n, (a, k) => (k > 0.6 ? w(a, k) : [1, 0]), c, V(x, y));
    turned([[R, 0.24, 1], [R * 0.7, 0.16, 0.55], [R * 0.34, -0.02, 0.35], [0, -0.1, 0.3]], n, (a, k) => w(a, 1 - k), c, V(x, y));
  }
  return shaped(c);
}
/** Lumps that have grown together. */
function lumps(q: Random, many: number, fine: number, tall: number, rough = 0.3) {
  const c = new Coral();
  for (let i = 0; i < many; i++) {
    const a = i * 2.4 + q(),
      r = i ? 0.75 + 0.5 * Math.sqrt(i) : 0,
      R = (i ? 0.75 + q() * 0.5 : 1.35) * (1 - i * 0.02),
      g = new THREE.IcosahedronGeometry(1, fine),
      p = g.attributes.position,
      at: number[] = [];
    for (let k = 0; k < p.count; k++) {
      const v = V().fromBufferAttribute(p, k),
        w = 1 + rough * (noise(v.x * 1.7 + i * 7, v.y * 1.7, v.z * 1.7) - 0.5);
      at.push(c.put(V(Math.cos(a) * r + v.x * R * w, R * 0.45 * tall * (i ? 1 : 1.5) + v.y * R * w * tall, Math.sin(a) * r + v.z * R * w), v, clamp(0.35 + v.y * 0.45, 0, 1)));
    }
    for (let k = 0; k < at.length; k += 3) c.face(at[k], at[k + 1], at[k + 2]);
  }
  return c.build();
}
/** Leaves of stone, rolled round one another like a cabbage. */
function cabbage(q: Random, leaves: number, n: number, m: number) {
  const c = new Coral();
  for (let l = 0; l < leaves; l++) {
    const from = l * 2.25 + q() * 0.5,
      wide = 2.3 + q() * 0.9,
      R = 1.1 + l * 0.42,
      rows = Array.from({ length: m + 1 }, (_, j) => {
        const k = j / m;
        return Array.from({ length: n + 1 }, (_, i) => {
          const u = i / n,
            a = from + (u - 0.5) * wide,
            r = R * (0.25 + 0.95 * k ** 0.8) + 0.16 * k * Math.sin(u * 17 + l),
            y = (2.5 - l * 0.34) * k * (0.72 + 0.28 * Math.sin(u * Math.PI)) - 0.3 + 0.2 * k * Math.sin(u * 13 + l * 2);
          return c.put(V(Math.cos(a) * r, y, Math.sin(a) * r), V(-Math.cos(a), 0.5, -Math.sin(a)), k);
        });
      });
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) c.face(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i], rows[j][i + 1], rows[j + 1][i + 1]);
  }
  return shaped(c);
}
/** A sheet, a little bowed, that the painter makes into a net of fine branches (`FAN`). `aTip` and the side it is on tell it where it is. */
function sheet() {
  const c = new Coral(),
    n = 6,
    rows = Array.from({ length: 5 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => c.put(V((i / n - 0.5) * 5, (j / 4) * 4.4 - 0.25, 0.55 * Math.cos((i / n - 0.5) * 2.6) - 0.3 * (j / 4) ** 2), V(0, 0.2, 1).normalize(), j / 4)));
  for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) c.face(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i], rows[j][i + 1], rows[j + 1][i + 1]);
  return c.build();
}
/** A soft tree, whose branches end in bunches. */
function bunches(q: Random, many: number, n: number, fine: number) {
  const c = new Coral();
  c.limb(V(0, -0.4), V(0.1, 2.4, 0), 0.36, 0.22, 0, 0.25, n, false);
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      k = i / many,
      y = 0.9 + 2.4 * k,
      r = 1.65 * (1 - 0.6 * k) * (0.75 + q() * 0.4),
      to = V(Math.cos(a) * r, y + 0.35, Math.sin(a) * r);
    c.limb(V(0.05, y - 0.4), to, 0.12, 0.09, 0.2, 0.5, 3, false);
    const g = new THREE.IcosahedronGeometry(0.42 + q() * 0.22, fine),
      p = g.attributes.position,
      at: number[] = [];
    for (let j = 0; j < p.count; j++) {
      const v = V().fromBufferAttribute(p, j);
      at.push(c.put(v.clone().add(to), v.normalize(), 0.72 + 0.28 * v.y));
    }
    for (let j = 0; j < at.length; j += 3) c.face(at[j], at[j + 1], at[j + 2]);
  }
  return c.build();
}
/** Toadstools of leather with a wavy edge. */
function toadstool(n: number, many: number) {
  const c = new Coral();
  for (let i = 0; i < many; i++) {
    const a = i * 2.3,
      r = i ? 1.7 : 0,
      z = i ? 0.55 + 0.1 * i : 1,
      w = (b: number, k: number): [number, number] => [1 + 0.1 * k * Math.sin(b * 5 + i), 0.28 * k * k * Math.sin(b * 5 + i * 2)];
    turned([[0.5 * z, -0.4, 0], [0.42 * z, 1.25 * z, 0.1], [1.75 * z, 1.5 * z, 0.3]], n, (b, k) => (k > 0.9 ? w(b, 1) : [1, 0]), c, V(Math.cos(a) * r, 0, Math.sin(a) * r));
    turned([[1.75 * z, 1.5 * z, 0.6], [1.2 * z, 1.85 * z, 1], [0.55 * z, 1.72 * z, 0.9], [0, 1.66 * z, 0.8]], n, (b, k) => w(b, 1 - k), c, V(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  return shaped(c);
}
/** Pipes of sponge, open at the top. */
function pipes(q: Random, many: number, n: number) {
  const c = new Coral();
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      r = 0.55 * Math.sqrt(i),
      h = 2.1 + q() * 2.3,
      l = 0.16 * r,
      at = V(Math.cos(a) * r, 0, Math.sin(a) * r),
      from = at.clone().setY(-0.5),
      to = at.clone().add(V(Math.cos(a) * l * h, h, Math.sin(a) * l * h));
    c.limb(from, to, 0.28, 0.46, 0, 0.9, n, false);
    c.limb(to, to.clone().lerp(from, 0.3), 0.46, 0.2, 1, 0, n, false);
  }
  return c.build();
}
/** A barrel as large as a hut, with ribs. */
const barrel = (n: number) => shaped(turned([[0.9, -0.5, 0], [1.5, 0.9, 0.3], [1.65, 2, 0.6], [1.35, 3, 1], [1.05, 2.9, 0.7], [0.75, 1.5, 0]], n, (a, k) => [1 + 0.11 * Math.cos(a * (n / 2)) * (k < 0.7 ? 1 : 0.3), 0]));
/** An anemone: a cushion with a crown of arms. */
function anemone(q: Random, many: number, n: number, steps: number) {
  const c = turned([[1.1, -0.3, 0], [1.25, 0.5, 0.05], [0, 0.72, 0.15]], 8);
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      r = 1.2 * Math.sqrt((i + 0.5) / many),
      long = 1.25 + q() * 0.5;
    let p = V(Math.cos(a) * r, 0.55 - 0.1 * r, Math.sin(a) * r),
      way = V(Math.cos(a) * r * 0.75, 1, Math.sin(a) * r * 0.75).normalize();
    for (let j = 0; j < steps; j++) {
      const to = p.clone().addScaledVector(way, long / steps);
      c.limb(p, to, j ? 0.1 : 0.12, j === steps - 1 ? 0.14 : 0.1, 0.2 + (0.8 * j) / steps, 0.2 + (0.8 * (j + 1)) / steps, n, j === steps - 1);
      p = to;
      way = way.clone().add(V(Math.cos(a) * 0.3, -0.05, Math.sin(a) * 0.3)).normalize();
    }
  }
  return shaped(c);
}
/** A giant clam: two shells with a wavy edge, and between them a soft lip. `aTip` over 1 is that lip, and the side is in the normal. */
function clam(n: number) {
  const c = new Coral();
  for (const k of [-1, 1]) {
    const at = (u: number, j: number, soft: boolean) => {
      const a = (u - 0.5) * Math.PI,
        wave = 0.28 * Math.sin(u * TAU * 2.5 + (k > 0 ? Math.PI : 0)) * j * j,
        r = j ** 0.7;
      return V(Math.sin(a) * 1.9 * (0.25 + 0.75 * r), Math.cos(a) * 1.25 * r + 0.1 + (soft ? -0.08 : 0), k * ((soft ? 0.5 : 0.95) * Math.sin(r * 2.2) * (0.35 + 0.65 * Math.cos(a * 0.8)) * (j < 1 || !soft ? 1 : 0.2) + 0.06) + wave * (soft ? 0.9 : 1));
    };
    for (const soft of [false, true]) {
      const J = soft ? [0.72, 0.9, 1] : [0, 0.4, 0.75, 1],
        rows = J.map(j => Array.from({ length: n + 1 }, (_, i) => c.put(at(i / n, j, soft), V(0, 0.4, k), soft ? 1.1 + j * 0.9 : j * 0.9)));
      for (let j = 0; j < J.length - 1; j++) for (let i = 0; i < n; i++) c.face(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i], rows[j][i + 1], rows[j + 1][i + 1]);
    }
  }
  return shaped(c);
}
/** Whips, some of them curled like a spring. */
function whips(q: Random, many: number, steps: number) {
  const c = new Coral();
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      turn = i % 2 ? 9 : 2,
      wide = i % 2 ? 0.28 : 0.5,
      h = 3.5 + q() * 2.2,
      at = (k: number) => V(Math.cos(a) * 0.5 + Math.cos(a + k * turn) * wide * k ** 0.5 + Math.cos(a) * k * 1.1, h * k - 0.3, Math.sin(a) * 0.5 + Math.sin(a + k * turn) * wide * k ** 0.5 + Math.sin(a) * k * 1.1);
    for (let j = 0; j < steps; j++) c.limb(at(j / steps), at((j + 1) / steps), 0.1 - (0.05 * j) / steps, 0.1 - (0.05 * (j + 1)) / steps, j / steps, (j + 1) / steps, 3, j === steps - 1);
  }
  return c.build();
}
/** Blades of grass, in a tuft. */
function grass(q: Random, many: number, steps: number) {
  const c = new Coral();
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      r = 2.3 * Math.sqrt((i + 0.3) / many),
      h = 1.5 + q() * 1.7,
      b = q() * TAU,
      side = V(Math.cos(b) * 0.15, 0, Math.sin(b) * 0.15),
      up = V(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4),
      n = V(Math.sin(b), 0.6, -Math.cos(b)).normalize();
    let was: number[] = [];
    for (let j = 0; j <= steps; j++) {
      const k = j / steps,
        p = V(Math.cos(a) * r, -0.2, Math.sin(a) * r).addScaledVector(up, h * k),
        w = 1 - k * k,
        on = [c.put(p.clone().addScaledVector(side, w), n, k), c.put(p.clone().addScaledVector(side, -w), n, k)];
      if (j) c.face(was[0], was[1], on[0], on[0], was[1], on[1]);
      was = on;
    }
  }
  return c.build();
}
/** A star with five arms. */
function star() {
  const c = new Coral(),
    top = c.put(V(0, 0.45), V(0, 1), 0.4);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU,
      p = (b: number, r: number, y: number, t: number) => c.put(V(Math.cos(a + b) * r, y, Math.sin(a + b) * r), V(Math.cos(a + b) * 0.5, 1, Math.sin(a + b) * 0.5).normalize(), t),
      l = p(-0.62, 0.62, 0.05, 0),
      r = p(0.62, 0.62, 0.05, 0),
      m = p(0, 1.1, 0.34, 0.7),
      e = p(0, 2, 0.08, 1);
    c.face(top, m, l, top, r, m, l, m, e, m, r, e);
  }
  return c.build();
}
/** Thin eels that stand up out of the sand, and look into the current. */
function eels(q: Random, many: number, steps: number) {
  const c = new Coral();
  for (let i = 0; i < many; i++) {
    const a = i * 2.4,
      r = 2.9 * Math.sqrt(i / many),
      h = 1.7 + q() * 1.1,
      at = (k: number) => V(Math.cos(a) * r + 0.55 * smooth(0.6, 1, k) + 0.1 * Math.sin(k * 6 + i), h * k - 0.25 * smooth(0.8, 1, k) - 0.1, Math.sin(a) * r + 0.1 * Math.cos(k * 5 + i));
    for (let j = 0; j < steps; j++) c.limb(at(j / steps), at((j + 1) / steps), 0.09, j === steps - 1 ? 0.11 : 0.09, j / steps, (j + 1) / steps, 4, j === steps - 1);
  }
  return c.build();
}

/** How each is drawn: what the painter does with it, how much it sways, and how large it grows. `glow` lights its tips, as some do by themselves. */
type Way = 'stone' | 'folds' | 'net' | 'soft' | 'clam' | 'eel';
const WAYS: readonly Way[] = ['stone', 'folds', 'net', 'soft', 'clam', 'eel'];
interface Kind {
  readonly id: string;
  readonly way: Way;
  readonly sway: number;
  readonly size: readonly [least: number, most: number];
  /** What it comes in. The second of each pair is what its tips are. */
  readonly tones: readonly (readonly [number, number])[];
  readonly make: (q: Random, far: boolean) => THREE.BufferGeometry;
  /** A lump stands for it further off: how wide and how high. Nothing does if there is none. */
  readonly lump?: readonly [wide: number, high: number];
  /** How many may be drawn at once, near by and further off. */
  readonly most: readonly [near: number, far: number];
}
const KINDS = [
  { id: 'antlers', way: 'stone', sway: 0, size: [1.1, 2.6], lump: [2.6, 2.6], most: [150, 420], tones: [[0x8a5a2a, 0xffe0a8], [0x3f5fb0, 0xbfe0ff], [0x7a3f9c, 0xf0c4ff], [0x5c7a34, 0xe8ffae], [0xb0506a, 0xffd0d8]], make: (q, f) => (f ? antlers(q, 1, 3, 1.5) : antlers(q, 3, 4, 1.05)) },
  { id: 'table', way: 'stone', sway: 0, size: [0.9, 2.3], lump: [3.2, 1.2], most: [110, 320], tones: [[0x6f5a36, 0xd8c890], [0x4f7060, 0xc0f0d0], [0x7c4f74, 0xf4c0e8], [0x3f6a94, 0xb8e4ff]], make: (q, f) => table(q, f ? 9 : 20, f) },
  { id: 'brain', way: 'folds', sway: 0, size: [0.9, 2.8], lump: [2.1, 1.6], most: [90, 260], tones: [[0x8c7a34, 0xe0e88a], [0x4a7a52, 0xa6f0a0], [0x9a5a48, 0xffc49a], [0x7a6a8c, 0xe0d0f8]], make: (q, f) => lumps(q, 1, f ? 2 : 4, 0.9).scale(1.5, 1.3, 1.5) },
  { id: 'knobs', way: 'stone', sway: 0, size: [0.9, 2.4], lump: [2.4, 1.6], most: [90, 260], tones: [[0xb0703c, 0xffdc9c], [0x9c3f5c, 0xffb0c0], [0xa0a04c, 0xf8ffb0], [0x5a6aa8, 0xc8d8ff]], make: (q, f) => lumps(q, f ? 3 : 8, f ? 1 : 2, 1.15) },
  { id: 'cabbage', way: 'stone', sway: 0, size: [1, 2.6], lump: [2.3, 1.7], most: [90, 240], tones: [[0x9c8a3c, 0xfff0a0], [0x4c8c6c, 0xb0ffd8], [0xa85c40, 0xffcaa0], [0x74508c, 0xe8c0ff]], make: (q, f) => cabbage(q, f ? 3 : 5, f ? 5 : 12, f ? 1 : 3) },
  { id: 'fan', way: 'net', sway: 0.35, size: [1.1, 2.7], lump: [2, 2], most: [110, 260], tones: [[0xd03048, 0xff9a8c], [0xe07a20, 0xffe08c], [0x9a3cb4, 0xf0a8ff], [0xe0b820, 0xfff4b0]], make: () => sheet() },
  { id: 'tree', way: 'soft', sway: 0.4, size: [0.8, 2], lump: [1.5, 2.2], most: [90, 220], tones: [[0xe85a8c, 0xffd0e4], [0xf07a4c, 0xffe0b8], [0xa050d0, 0xf4c8ff], [0xf0e0dc, 0xff6a70]], make: (q, f) => bunches(q, f ? 7 : 18, f ? 3 : 6, f ? 0 : 1) },
  { id: 'toadstool', way: 'soft', sway: 0.16, size: [0.9, 2.1], lump: [2, 1.5], most: [70, 180], tones: [[0xa89468, 0xf4ecc0], [0x8ca070, 0xe8ffc0], [0xb08878, 0xffe0d0]], make: (_, f) => toadstool(f ? 8 : 20, f ? 1 : 3) },
  { id: 'pipes', way: 'soft', sway: 0.08, size: [1, 2.3], lump: [1.5, 2.6], most: [70, 180], tones: [[0xf0c020, 0xfff48c], [0x8a4cc8, 0xe8b8ff], [0x38a0b8, 0xb0ffff], [0xe06030, 0xffc890]], make: (q, f) => pipes(q, f ? 4 : 8, f ? 4 : 8) },
  { id: 'barrel', way: 'soft', sway: 0, size: [1.1, 2.6], lump: [1.6, 2.6], most: [40, 120], tones: [[0x9c4a3c, 0xffb090], [0x7c5c8c, 0xe0c0f0], [0x8c6c3c, 0xf0d898]], make: (_, f) => barrel(f ? 8 : 22) },
  { id: 'anemone', way: 'soft', sway: 0.7, size: [0.9, 1.9], lump: [1.5, 1], most: [60, 150], tones: [[0x8c6c50, 0xfff0c8], [0x50806c, 0xc0ffe0], [0xa04c8c, 0xffb8f0], [0xb08c40, 0xffffb0]], make: (q, f) => anemone(q, f ? 14 : 38, f ? 3 : 4, f ? 1 : 2) },
  { id: 'clam', way: 'clam', sway: 0, size: [0.9, 1.9], lump: [1.8, 1.1], most: [40, 110], tones: [[0xc8bca0, 0x2060ff], [0xb8ac98, 0x18c8a8], [0xc4b49c, 0x9a40f0], [0xbcb0a0, 0xf0a030]], make: (_, f) => clam(f ? 10 : 30) },
  { id: 'whips', way: 'soft', sway: 0.5, size: [1, 2], most: [70, 180], tones: [[0xd84030, 0xffc0a0], [0xe0c040, 0xffffc0], [0xc060a0, 0xffc8f0]], make: (q, f) => whips(q, f ? 3 : 7, f ? 3 : 12) },
  { id: 'grass', way: 'soft', sway: 0.65, size: [1, 1.9], most: [420, 700], tones: [[0x2c6430, 0x9cd860], [0x3c7438, 0xb8e070]], make: (q, f) => grass(q, f ? 9 : 26, f ? 1 : 3) },
  { id: 'star', way: 'stone', sway: 0, size: [0.5, 1.2], most: [60, 90], tones: [[0x2050e0, 0x70a0ff], [0xe04020, 0xffb060], [0xe0a020, 0xffe890], [0xa02080, 0xff90d0]], make: () => star() },
  { id: 'eels', way: 'eel', sway: 0.3, size: [0.9, 1.3], most: [50, 90], tones: [[0xd8d0b0, 0xfff8e0], [0xe0b040, 0xfff0a0]], make: (q, f) => eels(q, f ? 7 : 14, f ? 3 : 8) },
] as const satisfies readonly Kind[];
type Id = (typeof KINDS)[number]['id'];
const OF = Object.fromEntries(KINDS.map((k, i) => [k.id, i])) as Record<Id, number>;
/** What grows together: on the flat tops near the surface, down the walls, and where it is deep. Each stretch of reef has one of them for its own. */
const SHALLOW: readonly (readonly (readonly [Id, number])[])[] = [
    [['antlers', 9], ['table', 3], ['knobs', 2], ['clam', 0.7], ['star', 0.5]],
    [['table', 8], ['antlers', 2], ['brain', 2], ['cabbage', 1], ['clam', 0.5]],
    [['brain', 3], ['knobs', 5], ['cabbage', 2], ['anemone', 2], ['star', 0.6]],
    [['toadstool', 4], ['tree', 1.5], ['anemone', 3], ['antlers', 2], ['clam', 1.2]],
    [['cabbage', 5], ['table', 3], ['knobs', 2], ['antlers', 2], ['anemone', 0.8]],
  ],
  STEEP: readonly (readonly (readonly [Id, number])[])[] = [
    [['fan', 7], ['tree', 3], ['whips', 2], ['pipes', 1.5], ['cabbage', 1]],
    [['tree', 7], ['fan', 2], ['pipes', 2], ['whips', 1]],
    [['pipes', 5], ['barrel', 2], ['fan', 2], ['cabbage', 2], ['tree', 1]],
    [['cabbage', 6], ['table', 2], ['fan', 2], ['knobs', 1.5]],
  ],
  DEEP: readonly (readonly [Id, number])[] = [['fan', 4], ['whips', 4], ['barrel', 2], ['tree', 3], ['pipes', 1.5]];
const pick = (from: readonly (readonly [Id, number])[], k: number) => {
  let sum = 0;
  for (const f of from) sum += f[1];
  let at = k * sum;
  for (const f of from) if ((at -= f[1]) <= 0) return OF[f[0]];
  return OF[from[0][0]];
};

/* ---------- where they stand ---------- */
/** How wide a square is, how far apart things stand in it, and how far off the squares are of which all is drawn, some, and any. */
const SQUARE = 42,
  STEP = 4.7,
  NEAR = 46,
  MID = 160,
  FAR = 400,
  EACH = 20; // numbers for each of them: where it is, and its two colours
interface Patch {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  /** For each kind, all of them one after the other, and the lumps that stand for them. */
  readonly sets: readonly (Float32Array | null)[];
  readonly lumps: Float32Array | null;
}
/** What is written for each: a matrix of twelve numbers, and two colours with something by chance after each. */
const write = (to: number[], m: THREE.Matrix4, a: THREE.Color, b: THREE.Color, by: number, more: number) => {
  const e = m.elements;
  to.push(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], a.r, a.g, a.b, by, b.r, b.g, b.b, more);
};
const TONES = KINDS.map(k => k.tones.map(t => t.map(h => new THREE.Color(h))));
/** Something planted by hand, or on rock that stands on the floor: which kind, where, and which way is out. */
export interface Plant {
  readonly kind: Id;
  readonly at: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly size: number;
}

/** Pictures of one kind, in one degree of detail. */
class Stock {
  n = 0;
  readonly mesh: THREE.Mesh;
  private readonly data: Float32Array;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly g: THREE.InstancedBufferGeometry;
  constructor(
    from: THREE.BufferGeometry,
    mat: THREE.Material,
    private readonly most: number,
  ) {
    this.g = new THREE.InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'aTip']) this.g.setAttribute(k, from.getAttribute(k));
    this.g.setIndex(from.index);
    this.data = new Float32Array(most * EACH);
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, EACH);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['aX', 'aY', 'aZ', 'aTone', 'aEnd'].forEach((k, i) => this.g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, mat);
    this.mesh.frustumCulled = false;
  }
  add(set: Float32Array | null) {
    if (!set || this.n + set.length / EACH > this.most) return;
    this.data.set(set, this.n * EACH);
    this.n += set.length / EACH;
  }
  done() {
    this.g.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) {
      this.buf.clearUpdateRanges();
      this.buf.addUpdateRange(0, this.n * EACH);
      this.buf.needsUpdate = true;
    }
    this.n = 0;
  }
}

export class Corals {
  readonly root = new THREE.Group();
  private readonly near: Stock[] = [];
  private readonly mid: Stock[] = [];
  private lump!: Stock;
  private readonly patches = new Map<number, Patch>();
  private readonly seen = V(0, -1e4);
  private readonly way = V();
  /** What was planted by hand, by the square it is in. */
  private readonly set = new Map<number, Plant[]>();
  /** Where anemones stand near by, for those that live in them (fishes.ts). */
  readonly homes: THREE.Vector3[] = [];

  constructor(private readonly air: Air) {}
  *raise(): Making<void> {
    const q = seeded(4711);
    for (const k of KINDS as readonly Kind[]) {
      const mat = this.skin(k);
      this.near.push(new Stock(k.make(q, false), mat, k.most[0]));
      this.mid.push(new Stock(k.make(q, true), mat, k.most[1]));
      yield;
    }
    const g = lumps(q, 1, 0, 1, 1.5);
    g.translate(0, -0.6, 0);
    this.lump = new Stock(g, this.skin({ way: 'stone', sway: 0 }), 2600);
    for (const s of [...this.near, ...this.mid, this.lump]) {
      s.done();
      this.root.add(s.mesh);
    }
  }
  /** One program for all of them, which a few numbers tell what to do. */
  private skin(k: Pick<Kind, 'way' | 'sway'>) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...this.air.u, uWay: { value: new THREE.Vector2(WAYS.indexOf(k.way), k.sway) } },
      vertexShader: /* glsl */ `
        attribute float aTip; attribute vec4 aX, aY, aZ, aTone, aEnd; uniform vec2 uWay; uniform float uTime; uniform vec4 uShip; uniform vec3 uLampAt;
        varying vec3 vO, vN, vP; varying vec4 vC, vE; varying float vT;
        void main(){
          vec3 p = position, n = normal, at = vec3(aX.w, aY.w, aZ.w); float by = aTone.a * 40., near = smoothstep(26., 5., length(at - uLampAt)); vT = aTip; vP = position;
          // none of it stands in the way of the lens or before the ship, and far off it sinks away and does not go out at once
          float big = length(aY.xyz), off = length(at - cameraPosition); vec3 see = uLampAt - cameraPosition, mid = at + vec3(aX.y, aY.y, aZ.y) * 1.2; float on = clamp(dot(mid - cameraPosition, see) / max(dot(see, see), .01), 0., .8); p *= mix(.3, 1., smoothstep(1.2, 3., length(mid - cameraPosition - see * on) / big)) * smoothstep(2., 5.2, off / big) * smoothstep(${FAR.toFixed(1)}, ${(FAR * 0.72).toFixed(1)}, off);
          if (uWay.x > 4.5) { p.y = p.y * (1. - near) - .5 * near; p.x += .25 * sin(uTime * 1.1 + by + p.z * 2.) * aTip; } // eels: down into the sand
          else if (uWay.x > 3.5) { float open = .30 + .10 * sin(uTime * .5 + by) - .42 * smoothstep(30., 12., length(at - uLampAt)); float s = sign(p.z + .0001), a = open * s, y = p.y; p.y = y * cos(a); p.z += sin(a) * y * 1.1; } // clams: shut
          vec3 o = vec3(dot(aX.xyz, p), dot(aY.xyz, p), dot(aZ.xyz, p)) + at; vN = vec3(dot(aX.xyz, n), dot(aY.xyz, n), dot(aZ.xyz, n));
          if (uWay.y > 0.) { float t = uTime * .9 + o.x * .06 + o.z * .045, k = uWay.y * aTip * aTip * length(aY.xyz); o.x += (sin(t) + .4 * sin(t * 2.3 + by)) * k * .55; o.z += cos(t * .8 + by) * k * .35; vec3 d = o - uLampAt; float l = length(d); o += d / max(l, 1.) * smoothstep(17., 4., l) * 2.6 * min(k, 1.); }
          vO = o; vC = aTone; vE = aEnd; gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN, vP; varying vec4 vC, vE; varying float vT; uniform vec2 uWay; ${GL_SHORE}
        void main(){
          vec3 N = normalize(vN), c; if (!gl_FrontFacing) N = -N; float f = texture2D(uPage, vP.xy * .21 + vP.z * .17 + vC.a).r, g = texture2D(uPage, vP.xz * .47 + vP.y * .39).b, t = clamp(vT, 0., 1.), glow = 0.;
          if (uWay.x > 1.5 && uWay.x < 2.5) {
            // a net of branches that fork on their way out to a round edge
            vec2 q = vec2(vP.x / 2.5, vT); float r = length(vec2(q.x, q.y)), a = atan(q.x, q.y + .06), e = .93 + .07 * sin(a * 9. + vC.a * 20.) + (f - .5) * .3; if (r > e) discard;
            float w = (texture2D(uPage, vP.xy * .11 + vC.a).r - .5) * .9, lv = floor(r * 4.6), many = 3.5 * exp2(lv), b = abs(fract((a + w * .5 * r) * many) - .5) / many * (r + .05) * 5., ring = abs(fract(r * 17. + w * 3.) - .5) / 17. * 5.; float in1 = min(b, ring + .012); if (in1 > .052 - .026 * r) discard; t = r; N = normalize(N + vec3(0., .25, 0.)); }
          c = mix(vC.rgb, vE.rgb, t * t * .75) * (.55 + .8 * f) * (.75 + .5 * g); c *= mix(.34, 1., smoothstep(0., .55, t));
          if (uWay.x > .5 && uWay.x < 1.5) { vec3 d = normalize(vP); float m = texture2D(uPage, d.xz * .19 + vC.a).r * 5. + texture2D(uPage, d.xy * .16 + d.zx * .07).r * 5., k = abs(fract(m * 1.9) - .5) * 2.; c = mix(vC.rgb * .42, vE.rgb * .82, smoothstep(.18, .72, k)) * (.6 + .6 * f) * mix(.5, 1., smoothstep(-.3, .5, d.y)); }
          if (uWay.x > 3.5 && uWay.x < 4.5) { float l = clamp(vT - 1., 0., 1.); c = vT > 1.05 ? mix(vE.rgb * .55, vE.rgb * 1.5, smoothstep(.42, .62, texture2D(uPage, vP.xy * .33 + vC.a).r)) + vec3(.1, .9, .8) * smoothstep(.9, 1., l) * .8 : vC.rgb * (.35 + .5 * f) * (.55 + .45 * sin(atan(vP.x, vP.y + .2) * 22.)) + .08; glow = vT > 1.05 ? .25 : 0.; }
          vec3 own = vE.rgb * (pow(t, 5.) * .16 + glow) * (uWay.x < .5 || uWay.x > 2.5 ? 1. : .3);
          gl_FragColor = vec4(shored(c, vO, N, own), 1.);
        }`,
    });
  }
  /** Something for a place that is picked by hand. Before anybody is there. */
  plant(p: Plant) {
    const k = key(p.at.x, p.at.z);
    if (!this.set.has(k)) this.set.set(k, []);
    this.set.get(k)!.push(p);
  }
  /** Plants a square. */
  private grow(i: number, j: number): Patch {
    const q = seeded(i * 7919 + j * 104729 + 11),
      sets: number[][] = KINDS.map(() => []),
      lumps: number[] = [],
      mx = (i + 0.5) * SQUARE,
      mz = (j + 0.5) * SQUARE,
      n = Math.floor(SQUARE / STEP),
      put = (kind: number, size: number, tone: number) => {
        const k: Kind = KINDS[kind],
          [a, b] = TONES[kind][tone % k.tones.length];
        _o.scale.setScalar(size);
        _o.updateMatrix();
        _c.copy(a).offsetHSL((q() - 0.5) * 0.05, 0, (q() - 0.5) * 0.06);
        write(sets[kind], _o.matrix, _c, b, q(), 0);
        if (!k.lump) return;
        _o.scale.set(size * k.lump[0] * 0.56, size * k.lump[1] * 0.56, size * k.lump[0] * 0.56);
        _o.updateMatrix();
        write(lumps, _o.matrix, _c.lerp(b, 0.2).multiplyScalar(0.8), _c, q(), 0);
      };
    for (let u = 0; u < n; u++)
      for (let v = 0; v < n; v++) {
        const x = i * SQUARE + (u + 0.1 + q() * 0.8) * STEP,
          z = j * SQUARE + (v + 0.1 + q() * 0.8) * STEP,
          a = q(),
          b = q(),
          c = q(),
          turn = q() * TAU,
          y = sand(x, z),
          h = y - SEA;
        if (h > 0.4 || !inside(x, z)) continue;
        const reef = reefy(x, z),
          s = START - z,
          // each stretch has its own
          main = noise(x * 0.0125 + 3, 51, s * 0.0125),
          tone = Math.floor(noise(x * 0.019 + 9, 52, s * 0.019) * 9 + b * 1.6);
        lean(x, z, _n);
        const steep = _n.y < 0.74;
        _p.set(x, y, z);
        if (reef < 0.42) {
          // sand: meadows of grass, and now and then something by itself
          const field = noise(x * 0.016 + 5, 53, s * 0.016);
          if (h < -7 && h > -48 && field > 0.5 && a < 0.35 + (field - 0.5) * 6) {
            _o.position.copy(_p);
            _o.quaternion.setFromAxisAngle(UP, turn);
            put(OF.grass, 1.4 + c * 1.6, tone);
          } else if (a > 0.93 && h < -5) {
            const kind = h < -60 ? [OF.whips, OF.barrel][(c * 2) | 0] : field < 0.42 ? OF.eels : [OF.star, OF.star, OF.brain, OF.clam, OF.antlers, OF.anemone, OF.barrel][(c * 7) | 0];
            _o.position.copy(_p);
            _o.quaternion.setFromAxisAngle(UP, turn);
            const k: Kind = KINDS[kind];
            put(kind, Math.min(lerp(...k.size, b * b), -h / 3.4), tone + ((q() * 4) | 0));
          }
          continue;
        }
        const bare = h < -95 ? 0.62 : h < -60 ? 0.4 : 0.14;
        if (a < bare) continue;
        const from = h < -62 ? DEEP : steep ? STEEP[Math.floor(main * 7.99) % 4] : SHALLOW[Math.floor(main * 14.99) % 5],
          kind = pick(from, c),
          k: Kind = KINDS[kind],
          room = -h / (k.lump?.[1] ?? 2.6) + 0.3, // hardly any of it stands out of the water
          size = Math.min(lerp(...k.size, b * b), room);
        if (size < 0.35) continue;
        // out from the wall, and up
        _u.copy(_n).addScaledVector(UP, kind === OF.fan ? 1.1 : 0.55).normalize();
        _o.position.copy(_p).addScaledVector(_n, -0.3);
        _o.quaternion.setFromUnitVectors(UP, _u);
        if (kind === OF.fan && steep) _o.quaternion.multiply(_q.setFromAxisAngle(UP, Math.atan2(_n.x, _n.z) + 1.2 * (turn / TAU - 0.5)));
        else _o.quaternion.multiply(_q.setFromAxisAngle(UP, turn));
        put(kind, size, tone);
      }
    for (const p of this.set.get(key(mx, mz)) ?? []) {
      _o.position.copy(p.at);
      _o.quaternion.setFromUnitVectors(UP, p.out).multiply(_q.setFromAxisAngle(UP, q() * TAU));
      put(OF[p.kind], p.size, Math.floor(q() * 9));
    }
    // every other one of them will do for further off
    const mixed = lumps.length ? new Float32Array(lumps.length) : null,
      half = Math.ceil(lumps.length / EACH / 2);
    for (let k = 0; k < lumps.length / EACH; k++) mixed!.set(lumps.slice(k * EACH, (k + 1) * EACH), (k % 2 ? half + (k >> 1) : k >> 1) * EACH);
    const pack = (l: number[]) => (l.length ? new Float32Array(l) : null);
    return { x: mx, z: mz, y: sand(mx, mz), sets: sets.map(pack), lumps: mixed };
  }
  /** Hands over what can be seen from `eye`, which looks along `way`. `rich` is how far off everything still has its detail, 1 at best. Squares plant themselves a few at a time, the nearest first. */
  update(eye: THREE.Vector3, way: THREE.Vector3, below: boolean, wide: number, rich: number, most = 9) {
    if (this.seen.distanceToSquared(eye) < 81 && this.way.dot(way) > 0.985 && !this.left) return;
    this.seen.copy(eye);
    this.way.copy(way);
    this.left = false;
    const i0 = Math.floor(eye.x / SQUARE),
      j0 = Math.floor(eye.z / SQUARE),
      R = Math.ceil(FAR / SQUARE),
      // what comes into sight before the next time it is asked counts too
      edge = Math.cos(Math.min(wide + 0.3, 3));
    this.homes.length = 0;
    let made = 0;
    for (const [i, j] of rings(R)) {
      const x = (i0 + i + 0.5) * SQUARE - eye.x,
        z = (j0 + j + 0.5) * SQUARE - eye.z,
        flat = Math.hypot(x, z);
      if (flat > FAR) continue;
      const id = key(x + eye.x, z + eye.z);
      let p = this.patches.get(id);
      if (!p) {
        if (made >= most) {
          this.left = true;
          continue;
        }
        made++;
        this.patches.set(id, (p = this.grow(i0 + i, j0 + j)));
      }
      const y = p.y - eye.y,
        d = Math.hypot(flat, y);
      if (d > FAR) continue;
      // in the picture? A square is seen as a ball
      if (d > 62 && (x * way.x + y * way.y + z * way.z) / d < edge - 42 / d) continue;
      const at = (d * (below ? 1 : 1.15)) / rich;
      if (at > FAR) continue;
      if (at > MID) {
        this.lump.add(p.lumps && at > 270 ? p.lumps.subarray(0, Math.ceil(p.lumps.length / EACH / 2) * EACH) : p.lumps);
        continue;
      }
      const to = at < NEAR ? this.near : this.mid;
      p.sets.forEach((s, k) => s && to[k].add(s));
      const a = p.sets[OF.anemone];
      if (a && at < 150) for (let k = 0; k < a.length && this.homes.length < 12; k += EACH) this.homes.push(V(a[k + 3], a[k + 7], a[k + 11]));
    }
    for (const s of this.near) s.done();
    for (const s of this.mid) s.done();
    this.lump.done();
    // and what is far behind is forgotten
    if (this.patches.size > 900) for (const [id, p] of this.patches) if (Math.hypot(p.x - eye.x, p.z - eye.z) > FAR * 1.5) this.patches.delete(id);
  }
  private left = true;
}
const key = (x: number, z: number) => Math.floor(x / SQUARE) * 4096 + Math.floor(z / SQUARE);
/** Squares round one, the nearest first. */
let ringed: [number, number][] | null = null;
const rings = (R: number) =>
  (ringed ??= Array.from({ length: (2 * R + 1) ** 2 }, (_, k): [number, number] => [(k % (2 * R + 1)) - R, Math.floor(k / (2 * R + 1)) - R]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)));
const UP = V(0, 1, 0),
  _o = { position: V(), quaternion: new THREE.Quaternion(), scale: V(), matrix: new THREE.Matrix4(), updateMatrix() { this.matrix.compose(this.position, this.quaternion, this.scale); } },
  _c = new THREE.Color(),
  _n = V(),
  _p = V(),
  _u = V(),
  _q = new THREE.Quaternion();
