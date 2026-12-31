/* SKYHENGE GUARDIANS / henges.ts
   What was built among the stars, in the same pale stone, gold and runes as Skyhenge: rings to fly through, gateways adrift in the air of
   the cracked world, a circle over the moon, islands torn loose with their temples still on them, and one ring so large that it goes round a
   world. Without it this could be anybody's sky. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, fbm, seeded, smooth } from './config';
import { AIR, GL_AIR } from './air';
import { STARS } from './carvings';
import { CARVED, patinaMaterial } from './patina';
import { inscribe } from './runes';
import { stack } from './stones';
import { TIME } from './textures';
import { GeoBatch, M, box, cyl } from './world';
import type { Random, ShaderPatch } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The ring's middle line, and how wide and high the way through a gateway is. */
export const RING = 34;
const GATE = { wide: 17, high: 46 } as const;
const GOLD = { gold: 1, jitter: 0.1 },
  TURF = [0x6f8f45, 0x5a8248, 0x7a9450];

/** Somewhere a piece can stand, and how large it is there. */
export type Place = readonly [at: THREE.Matrix4, size: number];
/** A frame at a point: which way is up there, and which way the traveller goes. */
export const stand = (at: THREE.Vector3, up: THREE.Vector3, ahead: THREE.Vector3) => {
  const z = ahead.clone().normalize(),
    x = V().crossVectors(up, z).normalize(),
    y = V().crossVectors(z, x);
  return new THREE.Matrix4().makeBasis(x, y, z).setPosition(at);
};

/** One shape, all over the place, with the runes cut into it. `hard` is where it can be flown into: balls, in its own measure. */
interface Piece {
  readonly stone: THREE.BufferGeometry;
  /** What nobody cut: the ground it is on. */
  readonly rock: THREE.BufferGeometry;
  readonly rune: THREE.BufferGeometry;
  readonly hard: readonly (readonly [x: number, y: number, z: number, r: number])[];
}
const make = (seed: number, build: (b: GeoBatch, g: GeoBatch, r: Random, tone: () => number, hard: [number, number, number, number][], k: GeoBatch) => void, edge = 0.5): Piece => {
  const r = seeded(seed),
    b = new GeoBatch(seeded(seed + 1), 0.05),
    g = new GeoBatch(seeded(seed + 2)),
    k = new GeoBatch(seeded(seed + 3)),
    hard: [number, number, number, number][] = [];
  b.patina = true;
  g.lit = false;
  build(b, g, r, () => CARVED.stone[(r() * CARVED.stone.length) | 0], hard, k);
  return { stone: b.pos.length ? carveGeometry(b.build(), edge) : new THREE.BufferGeometry(), rock: k.build(), rune: g.build(), hard };
};
/** What is cut stands this far out of the stone and as deep in it, since the stone is rough. */
const DEEP = 0.6;
/** Words round a ring as it is seen from either side: `words` are read clockwise with their tops outward, and go to the stones at the angles `at`. */
const about = (g: GeoBatch, words: readonly string[], at: readonly number[], back: boolean, y: number, R: number, z: number, size: number, room: number) => {
  if (words.length !== at.length) throw new Error(`${words.length} words for ${at.length} stones`);
  words.forEach((w, i) => {
    const a = back ? Math.PI - at[i] : at[i];
    inscribe(g, w, M(0, y, 0, 0, back ? Math.PI : 0).multiply(M(Math.cos(a) * R, Math.sin(a) * R, z, 0, 0, a - Math.PI / 2)), { size, room, deep: DEEP });
  });
};
const column = (b: GeoBatch, x: number, y: number, z: number, h: number, r: number, broken: boolean, tone: () => number) => {
  b.add(box(r * 3.2, r, r * 3.2), M(x, y + r / 2, z), tone(), { rough: 0.15 });
  const n = Math.max(2, Math.round(h / (r * 3)));
  for (let i = 0; i < n; i++) b.add(cyl(r * (0.98 - 0.12 * ((i + 1) / n)), r * (1 - (0.12 * i) / n), (h / n) * 0.97, 10), M(x, y + r + (h * (i + 0.5)) / n, z, 0, i, broken && i === n - 1 ? 0.12 : 0), tone(), { rough: broken && i === n - 1 ? 0.5 : 0.1, moss: 0.3 });
  if (broken) return;
  b.add(cyl(r * 1.5, r * 0.86, r * 0.9, 10), M(x, y + h + r * 1.4, z), 0xffffff, GOLD);
  b.add(box(r * 3.2, r * 0.6, r * 3.2), M(x, y + h + r * 2.1, z), tone(), { rough: 0.1 });
};
const obelisk = (b: GeoBatch, g: GeoBatch, x: number, y: number, z: number, h: number, w: number, words: readonly string[], tone: () => number) => {
  for (let i = 0; i < 2; i++) b.add(box(w * (2.6 - i * 0.6), w * 0.5, w * (2.6 - i * 0.6)), M(x, y + w * (0.25 + i * 0.5), z), tone(), { rough: 0.2, moss: 0.4 });
  b.add(cyl(w * 0.58, w * 0.82, h, 4).rotateY(Math.PI / 4), M(x, y + w + h / 2, z), 0xbfa58c, { rough: 0.3 });
  b.add(cyl(0.02, w * 0.58, w * 0.9, 4).rotateY(Math.PI / 4), M(x, y + w + h + w * 0.45, z), 0xffffff, GOLD);
  words.forEach((word, s) => inscribe(g, word, M(x, y + w * 1.4, z, 0, (s * Math.PI) / 2).multiply(M(0, h * 0.44, w * 0.5, -Math.atan2(w * 0.17, h))), { size: w * 0.3, room: h * 0.84, down: true, deep: DEEP }));
};

/** A ring of great blocks with a gold lip, and gaps where some have gone: they hang near by. */
const ring = () =>
  make(301, (b, g, r, tone, hard) => {
    const n = 18,
      lost = new Set([3, 4, 11]);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU,
        gone = lost.has(i),
        R = RING + 3.4 + (gone ? 9 + r() * 8 : r() * 0.6),
        at = M(Math.cos(a) * R, Math.sin(a) * R, gone ? r() * 16 - 8 : 0, gone ? r() : 0, gone ? r() : 0, a + (gone ? r() - 0.5 : 0)),
        long = (RING * TAU) / n - 0.5;
      b.add(box(6.4 + r() * 1.6, long, 7 + r()), at, tone(), { rough: 0.5, jitter: 0.08 });
      hard.push([at.elements[12], at.elements[13], at.elements[14], 5.2]);
      if (gone) continue;
      b.add(box(1, long + 0.5, 8.6), M(Math.cos(a) * (RING - 0.4), Math.sin(a) * (RING - 0.4), 0, 0, 0, a), 0xffffff, GOLD);
      if (i % 3 === 0) b.add(cyl(0.05, 1.9, 8, 4).rotateZ(-Math.PI / 2), M(Math.cos(a) * (RING + 11), Math.sin(a) * (RING + 11), 0, 0, 0, a), 0xffffff, GOLD);
    }
    // clockwise from either gap, as it is seen from before it and from behind
    const cut = (back: boolean, line: string, from: number, count: number) => about(g, line.split(' '), Array.from({ length: count }, (_, i) => ((((from + (back ? i : -i)) % n) + 0.5) / n) * TAU), back, 0, RING + 3.6, 4.1, 1.5, 10.6);
    cut(false, STARS.ring[0], 2 + n, 9);
    cut(false, STARS.ring[1], 10, 6);
    cut(true, STARS.ring[1], 5, 6);
    cut(true, STARS.ring[0], 12, 9);
  });
/** Turns over what `build` adds, about a height, so that it hangs from there instead of standing. */
const hang = (b: GeoBatch, y: number, build: () => void) => {
  const from = b.pos.length;
  build();
  for (let i = from; i < b.pos.length; i += 3) {
    b.pos[i + 1] = 2 * y - b.pos[i + 1];
    b.pos[i + 2] *= -1;
  }
};
const ROCK = [0x4a4a70, 0x585680, 0x6a648e].map(c => new THREE.Color(c)),
  ASH = new THREE.Color(0x9a90ac);
/** What a building that was never torn loose stands on: courses of great blocks, that go as deep as any ground there is uneven, with solid stone behind them. */
const footings = (b: GeoBatch, x: number, z: number, w: number, d: number, courses: number, r: Random, tone: () => number) => {
  const high = 3.1;
  b.add(box(w - 1.6, courses * high, d - 1.6), M(x, (-courses * high) / 2 - 0.05, z), tone(), { rough: 0.2, moss: 0.5 });
  for (let c = 0; c < courses; c++)
    for (const [long, far, turn] of [[w, d / 2, 0], [w, -d / 2, 0], [d, w / 2, 1], [d, -w / 2, 1]] as const) {
      const n = Math.max(2, Math.round(long / 6.5)),
        each = long / n;
      for (let i = 0; i < n; i++) {
        const along = -long / 2 + each * (i + 0.5) + (c % 2 ? each * 0.12 : -each * 0.12) * (i ? 1 : 0),
          out = far - Math.sign(far) * (0.9 - r() * 0.35 - c * 0.12);
        b.add(box(turn ? 2.2 : each * 0.97, high * 0.96, turn ? each * 0.97 : 2.2), M(x + (turn ? out : along), -high * (c + 0.5), z + (turn ? along : out)), tone(), { rough: 0.45, moss: 0.6, jitter: 0.09 });
      }
    }
};
/** Two standing stones and the one laid over them. Its floor is y = 0. Under it is the piece of ground they were torn up with, or, `planted`, what it was built on. */
const gate = (planted = false) =>
  make(311, (b, g, r, tone, hard, k) => {
    const { wide, high } = GATE;
    for (const side of [-1, 1]) {
      const x = side * (wide + 5);
      for (let i = 0; i < 4; i++) b.add(box(10 - i * 0.5 + r(), high / 4 - 0.25, 8 - i * 0.35 + r()), M(x + (r() - 0.5) * 0.6, (high * (i + 0.5)) / 4 - 2, 0, 0, (r() - 0.5) * 0.08), tone(), { rough: 0.6, moss: i ? 0.2 : 0.6, jitter: 0.08 });
      b.add(box(11, 1.4, 9), M(x, high * 0.5 - 2, 0), 0xffffff, GOLD);
      b.add(box(13, 3, 11), M(x, 0, 0), tone(), { rough: 0.4, moss: 0.6 });
      for (const y of [4, 14, 24, 34]) hard.push([x, y, 0, 6]);
    }
    if (planted)
      for (const side of [-1, 1]) {
        footings(b, side * (wide + 5), 0, 19, 17, 5, r, tone);
        b.add(box(15.5, 1.6, 13.5), M(side * (wide + 5), 0.5, 0), tone(), { rough: 0.4, moss: 0.5 });
      }
    else b.add(box(wide * 2 + 30, 3, 26), M(0, -2.6, 0), tone(), { rough: 1.6, moss: 0.8 });
    if (!planted) hang(k, -3.6, () => {
      for (const [x, z, w, h] of [[0, 0, 15, 44], [-21, 1, 13, 25], [20, -1, 14, 31]] as const) {
        stack(k, x, z, -3.6, h, [w, w * 0.8, w * 0.45, w * 0.1], ROCK, ASH, 350 + x);
        hard.push([x, -12, -z, w * 0.9], [x, -h * 0.62, -z, w * 0.55]);
      }
    });
    b.add(box(wide * 2 + 25, 8, 10), M(0.6, high + 2, 0, 0, 0, 0.012), tone(), { rough: 0.7, moss: 0.7 });
    b.add(box(wide * 2 + 26, 1.2, 11), M(0.6, high - 1.4, 0, 0, 0, 0.012), 0xffffff, GOLD);
    b.add(new THREE.OctahedronGeometry(3.4, 0), M(0, high + 2, 0, 0, 0, 0, 1, 1, 1.75), 0xffffff, GOLD);
    STARS.gate.forEach((words, back) => {
      const face = M(0, 0, 0, 0, back * Math.PI),
        cut = (word: string, x: number, y: number, z: number, room: number, down = true) => inscribe(g, word, face.clone().multiply(M(x, y, z)), { size: 1.7, room, down, deep: DEEP });
      cut(words[0], -14, high + 2, 5.1, 15, false);
      cut(words[1], 14, high + 2, 5.1, 15, false);
      [words[2], words[3], words[4], words[5]].forEach((w, i) => cut(w, (i < 2 ? -1 : 1) * (wide + 5), i % 2 ? 11.4 : 32.4, 4.3, i % 2 ? 16.6 : 18.6));
    });
    for (let x = -24; x <= 24; x += 8) hard.push([x, high + 2, 0, 5]);
  });
/** An island broken off the ground, with what stood on it. */
const island = (seed: number, temple: boolean) =>
  make(seed, (b, g, r, tone, hard, k) => {
    const n = 17,
      R = 24,
      out = Array.from({ length: n }, () => 0.8 + r() * 0.35),
      at = (i: number, k: number, y: number) => {
        const a = ((i % n) / n) * TAU;
        return V(Math.cos(a) * R * k * out[i % n], y, Math.sin(a) * R * k * 0.8 * out[i % n]);
      },
      green = TURF.map(c => new THREE.Color(c)),
      steps = [[1, 0], [1.04, -2.5], [0.8, -5], [0.02, -6]],
      p = Array.from({ length: n }, () => steps.map((_, j) => (j ? 0.72 + r() * 0.5 : 1)));
    for (let i = 0; i < n; i++) {
      b.tri(at(i + 1, 1, 0), at(i, 1, 0), V(0, 1.2, 0), green[(r() * 3) | 0]);
      for (let j = 0; j + 1 < steps.length; j++) {
        const [k0, y0] = steps[j],
          [k1, y1] = steps[j + 1],
          q = (o: number) => p[(i + o) % n],
          c = j ? ROCK[j % 3] : green[1];
        const [s, t, u, v] = [at(i, k0 * q(0)[j], y0), at(i + 1, k0 * q(1)[j], y0), at(i, k1 * q(0)[j + 1], y1), at(i + 1, k1 * q(1)[j + 1], y1)];
        b.tri(s, t, u, c);
        b.tri(t, v, u, c);
      }
    }
    // what it was torn out of the ground with
    hang(k, -2, () => {
      for (const [x, z, w, h] of [[0, 0, 17, 42], [-12, 5, 11, 22], [11, 6, 12, 29], [9, -8, 10, 19], [-9, -8, 12, 33]] as const) stack(k, x, z, -2, h, [w, w * 0.82, w * 0.46, w * 0.08], ROCK, ASH, seed + x);
    });
    const cypress = (x: number, z: number, h: number) => {
      for (let i = 0; i < 4; i++) b.add(new THREE.ConeGeometry(h * (0.17 - i * 0.03), h * 0.5, 7), M(x, 0.6 + h * (0.25 + i * 0.2), z, 0, i), [0x3f6b4c, 0x4c7750, 0x35604c][i % 3], { rough: 0.5, jitter: 0.15 });
    };
    if (temple) {
      for (let i = 0; i < 3; i++) b.add(box(26 - i * 2.4, 1, 17 - i * 2.4), M(0, 1 + i, 0), tone(), { rough: 0.2, moss: 0.5 });
      for (let i = 0; i < 4; i++) for (const z of [-5, 5]) column(b, -9 + i * 6, 3.5, z, z < 0 && i === 3 ? 6 : 13, 1.05, i === 3, tone);
      for (const z of [-5, 5]) b.add(box(16.5, 2, 3.2), M(-3, 20.6, z), tone(), { rough: 0.25, moss: 0.5 }).add(box(16.9, 0.5, 3.6), M(-3, 19.4, z), 0xffffff, GOLD);
      b.add(box(3.4, 2, 13), M(-9.6, 22.4, 0), tone(), { rough: 0.3, moss: 0.5 });
      cypress(15, 5, 12);
      cypress(-17, 4, 15);
      hard.push([-8, 12, 0, 11], [4, 12, 0, 11]);
    } else {
      obelisk(b, g, 0, 0.5, 0, 30, 4.2, STARS.stone, tone);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.4;
        column(b, Math.cos(a) * 14, 0.4, Math.sin(a) * 11, i % 2 ? 10 : 4, 1, i % 2 === 0, tone);
      }
      cypress(9, -13, 13);
      cypress(-18, 2, 11);
      hard.push([0, 12, 0, 6], [0, 25, 0, 5]);
    }
    hard.push([0, -9, 0, 17], [9, -4, 0, 13], [-9, -4, 0, 13], [0, -26, 0, 9]);
  }, 0.35);
/** A temple where it was built: a floor on three steps, two rows of columns with what they carried still on most of them, and the far end fallen in. */
const temple = () =>
  make(371, (b, _g, r, tone, hard) => {
    footings(b, 0, 0, 39, 25, 5, r, tone);
    for (let i = 0; i < 3; i++) b.add(box(37 - i * 2.6, 1.15, 23.4 - i * 2.6), M(0, 0.5 + i * 1.1, 0), tone(), { rough: 0.25, moss: 0.45 });
    const floor = 3.2,
      high = 14,
      last = { [-7]: 1, 7: 3 } as const;
    for (const z of [-7, 7] as const) {
      for (let i = 0; i < 5; i++) {
        const broken = i > last[z];
        column(b, -13 + i * 6.5, floor, z, broken ? 2.5 + r() * 5 : high, 1.15, broken, tone);
      }
      // what they carry: a beam with gold let in under it, and the ends of the rafters
      const to = -13 + last[z] * 6.5,
        long = to + 13 + 4,
        mid = (to - 13) / 2;
      b.add(box(long, 0.55, 4), M(mid, floor + high + 3.1, z), 0xffffff, GOLD).add(box(long - 0.3, 2.2, 3.5), M(mid, floor + high + 4.4, z), tone(), { rough: 0.25, moss: 0.4 });
      b.add(box(long + 0.8, 0.9, 4.7), M(mid, floor + high + 5.9, z), tone(), { rough: 0.2, moss: 0.6 });
      for (let x = -14; x < to + 1.4; x += 2.6) b.add(box(1, 0.8, 5), M(x, floor + high + 6.7, z), tone(), { rough: 0.1 });
    }
    // the gable over the way in, with a sun on it
    b.add(box(3.5, 2.2, 14), M(-13, floor + high + 4.4, 0), tone(), { rough: 0.25, moss: 0.4 });
    const gable = new THREE.CylinderGeometry(1, 1, 3, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2);
    b.add(gable, new THREE.Matrix4().makeScale(1, 5.2, 11.4).setPosition(-13, floor + high + 8.9, 0), tone(), { rough: 0.2, moss: 0.5 });
    for (const k of [-1, 1]) b.add(box(3.7, 0.7, 11.8), M(-13, floor + high + 10.4, k * 5.2, k * 0.665), 0xffffff, GOLD);
    b.add(cyl(1.7, 1.7, 3.6, 16).rotateZ(Math.PI / 2), M(-13, floor + high + 8.6, 0), 0xffffff, GOLD);
    // inside it a stone with a gold heart
    b.add(box(4.6, 1.2, 4.6), M(-3, floor + 0.5, 0), tone(), { rough: 0.2 }).add(cyl(1.3, 1.7, 3.4, 8), M(-3, floor + 2.6, 0), tone(), { rough: 0.15 });
    b.add(new THREE.OctahedronGeometry(1.7, 0), M(-3, floor + 6.6, 0, 0, 0.4, 0, 1, 1.45, 1), 0xffffff, GOLD);
    // and what came down lies where it fell
    for (const [x, y, z, a, h] of [[9, 4.2, -2.5, 0.5, 5], [5.5, 4.2, 1.6, 2.1, 4], [15, 4.1, 2, 1.2, 4.6], [22.5, 0.4, 5, 0.3, 5], [21.5, 0.2, -6, 1.9, 3.6]] as const) b.add(cyl(1.08, 1.14, h, 10).rotateZ(Math.PI / 2), M(x, y, z, 0, a), tone(), { rough: 0.35, moss: 0.5 });
    b.add(box(8, 2.1, 3.3), M(8.5, 4.4, -6.2, 0.1, 0.35, -0.12), tone(), { rough: 0.5, moss: 0.6 }).add(box(3.2, 1.3, 3.2), M(24, 0.3, 0.5, 0.3, 0.6, 0.2), 0xffffff, GOLD);
    hard.push([-12, 18, 0, 10], [-11, 8, 5, 7], [-11, 8, -5, 7], [-2, 9, 0, 8], [6, 12, 7, 6], [9, 5, 0, 7]);
  }, 0.35);
/** The same obelisk as on the islands, on a round floor of its own with a ring of columns. */
const needle = () =>
  make(375, (b, g, r, tone, hard) => {
    for (let i = 0; i < 5; i++) b.add(cyl(20.5 - i * 0.2, 20.7 - i * 0.2, 3.1, 14), M(0, -1.6 - i * 3, 0, 0, i * 0.22), tone(), { rough: 0.9, moss: 0.6 });
    for (let i = 0; i < 3; i++) b.add(cyl(19 - i * 2, 19.5 - i * 2, 1.2, 28), M(0, 0.4 + i * 1.1, 0, 0, i * 0.1), tone(), { rough: 0.2, moss: 0.4 });
    b.add(cyl(9.6, 9.8, 0.6, 28), M(0, 3.1, 0), 0xffffff, GOLD).add(cyl(8.8, 9, 1, 28), M(0, 3.1, 0), tone(), { rough: 0.15 });
    obelisk(b, g, 0, 3.4, 0, 32, 4.4, STARS.stone, tone);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.2,
        broken = [1, 2, 5].includes(i);
      column(b, Math.cos(a) * 13, 3, Math.sin(a) * 13, broken ? 2 + 4 * r() : 10.5, 0.95, broken, tone);
    }
    for (const [x, z, a] of [[10, 5, 0.4], [18, 10, 1.4], [-12, 12, 2.4]] as const) b.add(cyl(0.9, 0.95, 4, 10).rotateZ(Math.PI / 2), M(x, x > 16 || z > 11 ? 1.6 : 4.4, z, 0, a), tone(), { rough: 0.3, moss: 0.5 });
    hard.push([0, 12, 0, 6], [0, 21, 0, 5], [0, 31, 0, 4.5]);
  }, 0.35);
/** One length of the ring that goes round a world. */
const kerb = () =>
  make(331, (b, g, r, tone) => {
    // laid like the kerb of a well: a course inside, a course outside that breaks its joints, and gold let in between
    for (const k of [-1, 1]) b.add(box(11 + r() * 2, 43, 44 + r() * 5), M(-4 + r(), k * 22.2, 0), tone(), { rough: 2.2, jitter: 0.06 });
    b.add(box(9, 72 + r() * 8, 34), M(6, 5, 0), tone(), { rough: 2.2, jitter: 0.06 });
    b.add(box(2, 89.6, 38), M(1.6, 0, 0), 0xffffff, GOLD);
    // tops to one side on the face toward the world, and outward on the edges
    inscribe(g, STARS.kerb.inner, new THREE.Matrix4().makeBasis(V(0, -1), V(0, 0, 1), V(-1)).setPosition(-10.9, 0, 0), { size: 4, room: 78, deep: 1.2 });
    for (const k of [-1, 1]) inscribe(g, STARS.kerb.edge, new THREE.Matrix4().makeBasis(V(0, -k), V(1), V(0, 0, k)).setPosition(6.6, 0, k * 18.2), { size: 1.8, room: 56, deep: 1.2 });
  }, 1.4);

/** Rock broken along its joints, tallest in the middle, and as deep below as it is high. */
const crag = () =>
  make(341, (_b, _g, _r, _t, hard, k) => {
    for (const [x, z, w, h, d] of [[0, 0, 15, 38, 52], [14, 6, 12, 22, 34], [-13, 8, 11, 12, 38], [3, -13, 10, 17, 24]] as const) {
      stack(k, x, z, 0, h, [w * 1.1, w * 0.95, w * 0.7, w * 0.4], ROCK, ASH, 340 + x);
      hang(k, 0, () => stack(k, x, -z, 0, d, [w * 1.1, w * 0.85, w * 0.45, w * 0.08], ROCK, ASH, 340 + x));
      for (let y = 0; y < h; y += w) hard.push([x, y, z, w * (1 - 0.45 * (y / h))]);
      for (let y = w; y < d; y += w) hard.push([x, -y, z, w * (1 - 0.8 * (y / d))]);
    }
  });

/** Ground with a room under it: a broad lid of turf with the stumps of a court on it, and rock hanging all round from its rim, but for one gap in that. Nothing closes it from below. */
const hollow = () =>
  make(361, (b, g, r, tone, hard, k) => {
    const n = 21,
      R = 47,
      out = Array.from({ length: n }, () => 0.86 + r() * 0.24),
      at = (i: number, k: number, y: number) => {
        const a = ((i % n) / n) * TAU;
        return V(Math.cos(a) * R * k * out[i % n], y, Math.sin(a) * R * k * out[i % n]);
      },
      green = TURF.map(c => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      b.tri(at(i + 1, 1, 0), at(i, 1, 0), V(0, 1.6, 0), green[(r() * 3) | 0]);
      const rim = [[1, 0], [1.03, -3], [0.9, -8]] as const;
      rim.slice(1).forEach(([k1, y1], j) => {
        const [k0, y0] = rim[j],
          [s, t, u, v] = [at(i, k0, y0), at(i + 1, k0, y0), at(i, k1, y1), at(i + 1, k1, y1)];
        b.tri(s, t, u, j ? ROCK[i % 3] : green[1]);
        b.tri(t, v, u, j ? ROCK[i % 3] : green[1]);
      });
    }
    // its underside, which is the roof: a rough vault, highest in the middle
    const steps = 6,
      vault = (i: number, j: number) => {
        const q = at(i, 0.9 * (j / steps), 0),
          bump = fbm(q.x * 0.09 + 31, q.z * 0.09 - 17) - 0.5;
        return q.setY(j === steps ? -8 : -7.2 - 9 * bump - 5 * Math.abs(fbm(q.x * 0.21 - 9, q.z * 0.21 + 5) - 0.5));
      },
      hue = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
        const y = (a.y + b.y + c.y) / 3;
        return ROCK[0].clone().lerp(ROCK[2], smooth(-4, -12, y));
      },
      face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => k.tri(a, b, c, hue(a, b, c));
    for (let i = 0; i < n; i++)
      for (let j = 0; j < steps; j++) {
        const [s, t, u, v] = [vault(i, j), vault(i + 1, j), vault(i, j + 1), vault(i + 1, j + 1)];
        if (j) face(s, u, t);
        face(t, u, v);
      }
    hang(k, -6, () => {
      for (let i = 0; i < 11; i++) {
        if (i === 3) continue;
        const a = ((i + 0.15 * r()) / 11) * TAU,
          h = 34 + 26 * r(),
          [x, z] = [Math.cos(a) * R * 0.83, Math.sin(a) * R * 0.83];
        stack(k, x, z, -6, h, [13.5, 12, 8, 1.6], ROCK, ASH, 360 + i);
        for (let y = 2; y < h - 6; y += 11) hard.push([x, -12 - y, -z, 11.5 * (1 - 0.55 * (y / h))]);
      }
      for (let i = 0; i < 9; i++) {
        const a = r() * TAU,
          d = 26 * Math.sqrt(r());
        stack(k, Math.cos(a) * d, Math.sin(a) * d, -4, 4 + 9 * r(), [4, 2.6, 0.4], ROCK, ASH, 380 + i);
      }
    });
    obelisk(b, g, 0, 1, -4, 26, 4, STARS.stone, tone);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.2;
      column(b, Math.cos(a) * 28, 0.6, Math.sin(a) * 28, i % 3 === 1 ? 12 : 3 + 4 * r(), 1.3, i % 3 !== 1, tone);
    }
    hard.push([0, 10, -4, 6], [0, 22, -4, 5]);
    for (const [x, z] of [[0, 0], [20, 0], [-20, 0], [0, 20], [0, -20], [27, 27], [-27, 27], [27, -27], [-27, -27]]) hard.push([x, -3, z, 9]);
  }, 0.35);

/** What hides in the sun: a rock with a court on it, a broken ring standing round that, and pillars on the way in. It is entered along -z, and the
    ring's middle is `HIDE.up` over the floor. */
export const HIDE = { up: 34, ring: 58 } as const;
const sanctum = () =>
  make(351, (b, g, r, tone, hard, k) => {
    const floor = [[0, 0, 50, 104], [-40, 10, 30, 62], [41, 6, 32, 74], [14, -44, 28, 50], [-22, -40, 30, 66], [-20, 42, 26, 46], [24, 44, 24, 40]] as const;
    hang(k, -2, () => {
      for (const [x, z, w, h] of floor) stack(k, x, z, -2, h, [w, w * 0.84, w * 0.5, w * 0.1], ROCK, ASH, 360 + x);
    });
    for (const [x, z, w, h] of floor) hard.push([x, -w * 0.72, -z, w * 0.72], [x, -h * 0.6, -z, w * 0.5]);
    // spires at the back and to the sides, like the last teeth of a crown
    for (const [x, z, w, h] of [[-60, -14, 15, 62], [-70, 12, 12, 34], [62, -18, 17, 78], [73, 10, 12, 40], [-44, -46, 13, 36], [47, -48, 14, 30]] as const) {
      stack(k, x, z, -30, h, [w * 1.25, w, w * 0.7, w * 0.3], ROCK, ASH, 371 + x);
      for (let y = -24; y < h - 6; y += w) hard.push([x, y, z, w * (1 - 0.45 * Math.max(0, y / h))]);
    }
    // the court: three steps, worn round
    for (let i = 0; i < 3; i++) b.add(cyl(47 - i * 9, 48.5 - i * 9, 2.4, 14), M(0, -0.9 + i * 1.8, 0, 0, i * 0.2), tone(), { rough: 1.3, moss: 0.15, jitter: 0.08 });
    b.add(cyl(27.6, 27.9, 0.7, 28), M(0, 3.3, 0), 0xffffff, GOLD);
    b.add(cyl(26.4, 26.6, 1.2, 28), M(0, 3.4, 0), tone(), { rough: 0.3 });
    // the ring, with the sun behind it
    const n = 24,
      lost = new Set([4, 5, 6, 15]);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU,
        gone = lost.has(i),
        R = HIDE.ring + 6 + (gone ? 12 + r() * 13 : r()),
        at = M(Math.cos(a) * R, HIDE.up + Math.sin(a) * R, gone ? r() * 24 - 12 : 0, gone ? r() : 0, gone ? r() : 0, a + (gone ? r() - 0.5 : 0)),
        long = (HIDE.ring * TAU) / n - 0.4;
      b.add(box(11 + r() * 2, long, 11 + r() * 1.5), at, tone(), { rough: 0.8, jitter: 0.08 });
      hard.push([at.elements[12], at.elements[13], at.elements[14], 8]);
      if (gone) continue;
      b.add(box(1.4, long + 0.4, 13), M(Math.cos(a) * (HIDE.ring - 0.3), HIDE.up + Math.sin(a) * (HIDE.ring - 0.3), 0, 0, 0, a), 0xffffff, GOLD);
      // rays, so that it is a sun itself
      if (i % 2 === 0) b.add(cyl(0.05, 3, 19, 4).rotateZ(-Math.PI / 2), M(Math.cos(a) * (HIDE.ring + 21), HIDE.up + Math.sin(a) * (HIDE.ring + 21), 0, 0, 0, a), 0xffffff, GOLD);
    }
    // up one side of it to the gap at the top and down the other. The rest stands in the ground, and behind it the spires hide more
    const cut = (back: boolean, line: string, stones: readonly number[]) => about(g, line.split(' '), stones.map(s => ((s + 0.5) / n) * TAU), back, HIDE.up, HIDE.ring + 6, 6.5, 2.1, 13.6);
    cut(false, STARS.court[0], [13, 12, 11, 10, 9, 8, 7]);
    cut(false, STARS.court[1], [3, 2, 1, 0, 23, 22]);
    cut(true, STARS.court[2], [2, 3]);
    cut(true, STARS.court[3], [7, 8, 9]);
    // two rows of pillars, most of them broken, and what fell off them
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const broken = (i + (side > 0 ? 1 : 0)) % 3 === 1,
          h = broken ? 9 + r() * 8 : 25;
        column(b, side * (23 + i * 1.5), 1, 22 + i * 13, h, 2, broken, tone);
        if (!broken) hard.push([side * (23 + i * 1.5), 14, 22 + i * 13, 4.5]);
        else b.add(cyl(1.9, 2, 12, 10).rotateZ(Math.PI / 2), M(side * (33 + r() * 4), 3, 22 + i * 13, 0, r() * 2), tone(), { rough: 0.4 });
      }
    for (const side of [-1, 1]) {
      obelisk(b, g, side * 45, -1, -2, 42, 5, STARS.pillars[side < 0 ? 0 : 1], tone);
      hard.push([side * 45, 12, -2, 7], [side * 45, 30, -2, 6]);
    }
    // slabs of the same floor, adrift at the foot of the way in
    for (let i = 0; i < 7; i++) b.add(box(15 - i, 3, 11 - i * 0.6), M((r() - 0.5) * 16, -3 - i * 2.6, 74 + i * 15, (r() - 0.5) * 0.3, r(), (r() - 0.5) * 0.3), tone(), { rough: 1, moss: 0.2 });
  }, 0.8);

export interface Sites {
  readonly hides?: readonly Place[];
  readonly crags?: readonly Place[];
  readonly hollows?: readonly Place[];
  readonly rings?: readonly Place[];
  readonly gates?: readonly Place[];
  readonly temples?: readonly Place[];
  readonly obelisks?: readonly Place[];
  readonly kerbs?: readonly Place[];
  /** The same, where they were built and still stand. */
  readonly doors?: readonly Place[];
  readonly shrines?: readonly Place[];
  readonly needles?: readonly Place[];
}
/** A light that only what is built out here knows of: where it is, and its colour, which says how far it reaches as well. */
export const HEARTH = { uHearth: { value: V() }, uHearthC: { value: V() } };
/** The runes, and the ship that wakes them. */
export const WAKER = { uWaker: { value: V() } };
/** Far off, it all takes on the colour of the air. */
const misted: ShaderPatch = sh => {
  Object.assign(sh.uniforms, AIR, HEARTH);
  sh.fragmentShader = `${GL_AIR}\nuniform vec3 uHearth, uHearthC;\n${sh.fragmentShader.replace(
    '#include <fog_fragment>',
    `#include <fog_fragment>
    { vec3 l = uHearth - vPatW; float d = length(l); gl_FragColor.rgb += diffuseColor.rgb * uHearthC * (.25 + .75 * max(dot(normal, mat3(viewMatrix) * l) / max(d, .1), 0.)) * 900. / (300. + d * d); }
    gl_FragColor.rgb = misty(gl_FragColor.rgb, vPatW);`,
  )}`;
};
/** Runes that sleep until a ship is near, and then burn gold, the nearest first. */
const waking = () => {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 2.1, 1.85) });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, AIR, WAKER, { uTime: TIME });
    sh.vertexShader = `varying vec3 vRune;\n${sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRune = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;')}`;
    sh.fragmentShader = `varying vec3 vRune; uniform vec3 uWaker; uniform float uTime; ${GL_AIR}\n${sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float near = length(vRune - uWaker), woke = smoothstep(150., 45., near), run = pow(.5 + .5 * sin(near * .22 - uTime * 7.), 6.);
      outgoingLight = mix(outgoingLight * .62, vec3(3.4, 1.9, .5) * (.75 + 1.6 * run), woke);
      #include <opaque_fragment>`,
    ).replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = misty(gl_FragColor.rgb, vRune);')}`;
  };
  return m;
};
let runes: THREE.Material | null = null;
/** Puts it all up, and says where the ship can run into it. */
export function raise(root: THREE.Object3D, sites: Sites) {
  const rune = (runes ??= waking()),
    stone = patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 1 }, { wear: 1, moss: 0.35, dirt: 1, gild: 1 }, misted, 'adrift'),
    rock = patinaMaterial('cliff', {}, { dirt: 0.55, bare: true, tone: [0.62, 1.3], grain: { of: 'rock', span: 30, deep: 1.5 } }, misted, 'adrift'),
    lumps: { at: THREE.Vector3; r: number }[] = [],
    // in lots, by where they are, so that what is behind you costs nothing
    put = (build: () => Piece, places: readonly Place[] = []) => {
      if (!places.length) return;
      const p = build();
      const lots = new Map<string, Place[]>();
      for (const q of places) {
        const key = [12, 13, 14].map(i => Math.round(q[0].elements[i] / 700)).join();
        lots.set(key, [...(lots.get(key) ?? []), q]);
      }
      for (const lot of lots.values()) some(p, lot);
    },
    some = (p: Piece, places: readonly Place[]) => {
      const pair = ([[p.stone, stone], [p.rock, rock], [p.rune, rune]] as const).filter(([g]) => g.attributes.position?.count).map(([g, m]) => {
          const im = new THREE.InstancedMesh(g, m, places.length);
          root.add(im);
          return im;
        }),
        s = V();
      places.forEach(([at, size], i) => {
        const m = at.clone().scale(s.setScalar(size));
        for (const im of pair) im.setMatrixAt(i, m);
        for (const [x, y, z, r] of p.hard) lumps.push({ at: V(x, y, z).applyMatrix4(m), r: r * size });
      });
      for (const im of pair) im.computeBoundingSphere();
    };
  put(() => ring(), sites.rings);
  put(() => gate(), sites.gates);
  put(() => island(321, true), sites.temples);
  put(() => island(325, false), sites.obelisks);
  put(() => kerb(), sites.kerbs);
  put(() => crag(), sites.crags);
  put(() => hollow(), sites.hollows);
  put(sanctum, sites.hides);
  put(() => gate(true), sites.doors);
  put(temple, sites.shrines);
  put(needle, sites.needles);
  return lumps;
}
