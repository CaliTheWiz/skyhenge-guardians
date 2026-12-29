/* SKYHENGE GUARDIANS / henges.ts
   What was built among the stars, in the same pale stone, gold and runes as Skyhenge: rings to fly through, gateways adrift in the air of
   the cracked world, a circle over the moon, islands torn loose with their temples still on them, and one ring so large that it goes round a
   world. Without it this could be anybody's sky. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, seeded } from './config';
import { GL_MIST, MIST } from './air';
import { CARVED, patinaMaterial } from './patina';
import { stack } from './stones';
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
/** A column of marks on a face that looks along +z, `w` wide, from the foot up. */
const marks = (g: GeoBatch, face: THREE.Matrix4, w: number, h: number, r: Random) => {
  const t = w * 0.16,
    put = (wide: number, tall: number, x: number, y: number, turn = 0) => g.add(box(wide, tall, 0.12), face.clone().multiply(M(x, y, 0, 0, 0, turn)), 0xffffff, { jitter: 0.25 });
  for (let y = 0; y < h - w; ) {
    const kind = r(),
      side = r() < 0.5 ? -1 : 1,
      tall = w * (0.9 + r() * 0.6);
    if (kind < 0.35) {
      put(t, tall, side * w * 0.3, y + tall / 2);
      put(w * 0.7, t, 0, y + tall * 0.3);
      put(w * 0.45, t, side * w * 0.1, y + tall * 0.75);
    } else if (kind < 0.6) for (const k of [-1, 1]) put(t, tall * 0.8, k * w * 0.2, y + tall / 2, k * 0.5);
    else if (kind < 0.85) {
      put(w * 0.8, t, 0, y);
      put(t, tall, side * w * 0.32, y + tall / 2);
      put(w * 0.8, t, 0, y + tall);
    } else for (const k of [0.2, 0.7]) put(w * 0.3, w * 0.3, 0, y + tall * k, Math.PI / 4);
    y += tall + w * 0.55;
  }
};
const column = (b: GeoBatch, x: number, y: number, z: number, h: number, r: number, broken: boolean, tone: () => number) => {
  b.add(box(r * 3.2, r, r * 3.2), M(x, y + r / 2, z), tone(), { rough: 0.15 });
  const n = Math.max(2, Math.round(h / (r * 3)));
  for (let i = 0; i < n; i++) b.add(cyl(r * (0.98 - 0.12 * ((i + 1) / n)), r * (1 - (0.12 * i) / n), (h / n) * 0.97, 10), M(x, y + r + (h * (i + 0.5)) / n, z, 0, i, broken && i === n - 1 ? 0.12 : 0), tone(), { rough: broken && i === n - 1 ? 0.5 : 0.1, moss: 0.3 });
  if (broken) return;
  b.add(cyl(r * 1.5, r * 0.86, r * 0.9, 10), M(x, y + h + r * 1.4, z), 0xffffff, GOLD);
  b.add(box(r * 3.2, r * 0.6, r * 3.2), M(x, y + h + r * 2.1, z), tone(), { rough: 0.1 });
};
const obelisk = (b: GeoBatch, g: GeoBatch, x: number, y: number, z: number, h: number, w: number, r: Random, tone: () => number) => {
  for (let i = 0; i < 2; i++) b.add(box(w * (2.6 - i * 0.6), w * 0.5, w * (2.6 - i * 0.6)), M(x, y + w * (0.25 + i * 0.5), z), tone(), { rough: 0.2, moss: 0.4 });
  b.add(cyl(w * 0.58, w * 0.82, h, 4).rotateY(Math.PI / 4), M(x, y + w + h / 2, z), 0xbfa58c, { rough: 0.3 });
  b.add(cyl(0.02, w * 0.58, w * 0.9, 4).rotateY(Math.PI / 4), M(x, y + w + h + w * 0.45, z), 0xffffff, GOLD);
  for (let s = 0; s < 4; s++) marks(g, M(x, y + w * 1.4, z, 0, (s * Math.PI) / 2).multiply(M(0, 0, w * 0.6, -Math.atan2(w * 0.17, h))), w * 0.6, h * 0.86, r);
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
      else for (const z of [-1, 1]) marks(g, M(Math.cos(a) * (RING + 3.6), Math.sin(a) * (RING + 3.6), z * 4.05, 0, 0, a).multiply(M(0, -long * 0.36, 0, 0, z > 0 ? 0 : Math.PI)), 3.4, long, r);
    }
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
/** Two standing stones and the one laid over them, on the piece of ground they were torn up with. Its floor is y = 0. */
const gate = () =>
  make(311, (b, g, r, tone, hard, k) => {
    const { wide, high } = GATE;
    for (const side of [-1, 1]) {
      const x = side * (wide + 5);
      for (let i = 0; i < 4; i++) b.add(box(10 - i * 0.5 + r(), high / 4 - 0.25, 8 - i * 0.35 + r()), M(x + (r() - 0.5) * 0.6, (high * (i + 0.5)) / 4 - 2, 0, 0, (r() - 0.5) * 0.08), tone(), { rough: 0.6, moss: i ? 0.2 : 0.6, jitter: 0.08 });
      b.add(box(11, 1.4, 9), M(x, high * 0.5 - 2, 0), 0xffffff, GOLD);
      b.add(box(13, 3, 11), M(x, 0, 0), tone(), { rough: 0.4, moss: 0.6 });
      for (const z of [-1, 1]) for (const y of [3, high * 0.55]) marks(g, M(x, y, z * 4.35, 0, z > 0 ? 0 : Math.PI), 4, high * 0.38, r);
      for (const y of [4, 14, 24, 34]) hard.push([x, y, 0, 6]);
    }
    b.add(box(wide * 2 + 30, 3, 26), M(0, -2.6, 0), tone(), { rough: 1.6, moss: 0.8 });
    hang(k, -3.6, () => {
      for (const [x, z, w, h] of [[0, 0, 15, 44], [-21, 1, 13, 25], [20, -1, 14, 31]] as const) {
        stack(k, x, z, -3.6, h, [w, w * 0.8, w * 0.45, w * 0.1], ROCK, ASH, 350 + x);
        hard.push([x, -12, -z, w * 0.9], [x, -h * 0.62, -z, w * 0.55]);
      }
    });
    b.add(box(wide * 2 + 25, 8, 10), M(0.6, high + 2, 0, 0, 0, 0.012), tone(), { rough: 0.7, moss: 0.7 });
    b.add(box(wide * 2 + 26, 1.2, 11), M(0.6, high - 1.4, 0, 0, 0, 0.012), 0xffffff, GOLD);
    b.add(new THREE.OctahedronGeometry(3.4, 0), M(0, high + 2, 0, 0, 0, 0, 1, 1, 1.75), 0xffffff, GOLD);
    for (const z of [-1, 1]) for (const k of [-1, 1]) marks(g, M(k * 14, high + 2, z * 5.1, 0, z > 0 ? 0 : Math.PI, Math.PI / 2).multiply(M(0, -6, 0)), 4, 13, r);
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
      obelisk(b, g, 0, 0.5, 0, 30, 4.2, r, tone);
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
/** One length of the ring that goes round a world. */
const kerb = () =>
  make(331, (b, g, r, tone) => {
    // laid like the kerb of a well: a course inside, a course outside that breaks its joints, and gold let in between
    for (const k of [-1, 1]) b.add(box(11 + r() * 2, 43, 44 + r() * 5), M(-4 + r(), k * 22.2, 0), tone(), { rough: 2.2, jitter: 0.06 });
    b.add(box(9, 72 + r() * 8, 34), M(6, 5, 0), tone(), { rough: 2.2, jitter: 0.06 });
    b.add(box(2, 89.6, 38), M(1.6, 0, 0), 0xffffff, GOLD);
    marks(g, M(-10.9, -40, 0, 0, -Math.PI / 2), 15, 84, r);
    for (const z of [-1, 1]) marks(g, M(5.5, -24, z * 18.2, 0, z > 0 ? 0 : Math.PI), 6, 56, r);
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

export interface Sites {
  readonly crags: readonly Place[];
  readonly rings: readonly Place[];
  readonly gates: readonly Place[];
  readonly temples: readonly Place[];
  readonly obelisks: readonly Place[];
  readonly kerbs: readonly Place[];
}
/** Far off, it all takes on the colour of the air. */
const misted: ShaderPatch = sh => {
  Object.assign(sh.uniforms, MIST);
  sh.fragmentShader = `${GL_MIST}\n${sh.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = misty(gl_FragColor.rgb, length(vViewPosition));')}`;
};
/** Puts it all up, and says where the ship can run into it. */
export function raise(root: THREE.Object3D, rune: THREE.Material, sites: Sites) {
  const stone = patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 1 }, { wear: 1, moss: 0.35, dirt: 1, gild: 1 }, misted, 'adrift'),
    rock = patinaMaterial('cliff', {}, { dirt: 0.55, bare: true, tone: [0.62, 1.3], grain: { of: 'rock', span: 30, deep: 1.5 } }, misted, 'adrift'),
    lumps: { at: THREE.Vector3; r: number }[] = [],
    // in lots, by where they are, so that what is behind you costs nothing
    put = (p: Piece, places: readonly Place[]) => {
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
  put(ring(), sites.rings);
  put(gate(), sites.gates);
  put(island(321, true), sites.temples);
  put(island(325, false), sites.obelisks);
  put(kerb(), sites.kerbs);
  put(crag(), sites.crags);
  return lumps;
}
