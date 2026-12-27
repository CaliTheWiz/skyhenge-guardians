/* SKYHENGE WARRIORS / serpent.ts
   What the Gatekeeper looks like: a feathered sky dragon carved from white marble, with a deep chest, four clawed legs and
   two pairs of wings, gold at the rims of its scales, turquoise feathers and runes of its own light. keeper.ts decides where
   it goes and how its spine lies; this file dresses that in scales, feathers, wings and legs, and moves them.
   The Warden's work is what holds it: four spiked collars bolted round its body, each pinning something down, a
   tight one round its neck with a great crystal standing up behind its head, and long chains from each to the next. Every collar that breaks gives a
   part of the guardian back:
     0  the throat  its beard, and the first of the crest down its back
     1  the chest   the great wings
     2  the waist   the lesser wings
     3  the tail    the fan at its end
   and when the one at its neck bursts, the ruff that was clamped under it opens wide round its face and stays open, and
   its own gold crown stands up again. Each stretch of the crest rises as the collar over it goes.
   Nothing here can hit or be hit. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { GL_NOISE, SURFACE, TIME } from './textures';
import { Voxels, carveGeometry, dressGeometry, glowOn } from './bake';
import { REGAL, patinaMaterial } from './patina';
import { GL_VOID, gemMaterial } from './titan';
import { GeoBatch, M, PropBatch, box, loft } from './world';
import type { Prop, VFXPool } from './world';

export const SEGS = 26,
  GAP = 4.5,
  HEAD = 1.45,
  /** Which vertebrae a collar holds. */
  HELD = [3, 8, 13, 18];
/** Its build, vertebra by vertebra: a slim neck, deep shoulders and chest, a waist, hips, and a long tail that thins to
    nothing. `girth` is how wide it is there and `depth` how much deeper than wide. */
const BUILD = [0.86, 0.82, 0.9, 1.16, 1.58, 1.88, 1.84, 1.58, 1.28, 1.08, 1.14, 1.34, 1.24, 0.98, 0.85, 0.78, 0.72, 0.66, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25],
  DEPTH = [1.04, 1.04, 1.06, 1.1, 1.18, 1.26, 1.24, 1.14, 1.04, 1, 1.02, 1.06, 1.04];
export const girth = (i: number) => BUILD[i];
const depth = (i: number) => DEPTH[i] ?? 1;

const IVORY = 0xf4ecdc,
  CREAM = 0xe4d6bd,
  TURQ = 0x2fa8a6,
  DEEP = 0x14607a,
  GOLD = 0xffffff, // the patina shader paints gold itself: these parts only carry the mark
  gilt = { jitter: 0.1, gold: 1 },
  worn = { rough: 0.1, jitter: 0.08 },
  sides = [-1, 1] as const;
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _x = new THREE.Vector3(),
  X_AXIS = new THREE.Vector3(1, 0, 0),
  _y = new THREE.Vector3(),
  _z = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _qq = new THREE.Quaternion(),
  UP = new THREE.Vector3(0, 1, 0);

/* ---------- shapes ---------- */
type P3 = readonly [number, number, number];
/** A small closed solid from its corners and faces. Each face is turned to look away from the middle, whichever way it was written. */
const solid = (pts: readonly P3[], faces: readonly (readonly [number, number, number])[]) => {
  const V = pts.map(p => new THREE.Vector3(...p)),
    mid = V.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / V.length),
    out: number[] = [];
  for (const [i, j, k] of faces) {
    const n = _a.subVectors(V[j], V[i]).cross(_b.subVectors(V[k], V[i])),
      f = n.dot(_c.copy(V[i]).sub(mid)) < 0 ? [i, k, j] : [i, j, k];
    for (const q of f) out.push(V[q].x, V[q].y, V[q].z);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
};
/** One scale: a pointed shield with a ridge down it, lying along -z from its root. */
const scale = (w: number, l: number, h: number) =>
  solid(
    [
      [-0.66 * w, 0, 0],
      [0.66 * w, 0, 0],
      [-w, 0, -0.5 * l],
      [w, 0, -0.5 * l],
      [0, 0.1 * h, -l],
      [0, h, 0],
      [0, 1.3 * h, -0.5 * l],
    ],
    [
      [0, 5, 6],
      [0, 6, 2],
      [2, 6, 4],
      [1, 6, 5],
      [1, 3, 6],
      [3, 4, 6],
      [0, 2, 4],
      [0, 4, 1],
      [1, 4, 3],
      [0, 1, 5],
    ],
  );
/** A round, tapering limb through a line of points: horns, brows, beards and wing bones. */
const limb = (pts: readonly P3[], radii: readonly number[], n = 6) => {
  const V = pts.map(p => new THREE.Vector3(...p)),
    out: number[] = [],
    rings: THREE.Vector3[][] = [],
    up = new THREE.Vector3(0, 0, 1);
  V.forEach((v, i) => {
    const t = new THREE.Vector3().subVectors(V[Math.min(i + 1, V.length - 1)], V[Math.max(i - 1, 0)]).normalize(),
      s = new THREE.Vector3().crossVectors(t, up);
    if (s.lengthSq() < 1e-3) s.set(1, 0, 0);
    s.normalize();
    const u = new THREE.Vector3().crossVectors(s, t);
    rings.push(
      Array.from({ length: n }, (_, j) => {
        const a = (j / n) * TAU;
        return new THREE.Vector3().copy(v).addScaledVector(s, Math.cos(a) * radii[i]).addScaledVector(u, Math.sin(a) * radii[i]);
      }),
    );
  });
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      tri(rings[i][j], rings[i + 1][k], rings[i][k]);
      tri(rings[i][j], rings[i + 1][j], rings[i + 1][k]);
    }
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n,
      z = rings.length - 1;
    tri(V[0], rings[0][j], rings[0][k]);
    tri(V[z], rings[z][k], rings[z][j]);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
};
/** On the skin of a body that runs along z: at an angle round it (0 is the right side, a quarter turn is the back), `r` out,
    with whatever lies there tipped up at its far end. */
const round = (a: number, r: number, z: number, tilt = 0) =>
  new THREE.Matrix4()
    .makeRotationZ(a - Math.PI / 2)
    .multiply(new THREE.Matrix4().makeTranslation(0, r, z))
    .multiply(new THREE.Matrix4().makeRotationX(tilt));
const VIOLET = 0x2c2148,
  PLATE = 0x4a3a72,
  hard = { rough: 0.06, jitter: 0.2 };
/** Part of a heavy band round z, from one angle to another, with a raised gold lip along each side. `at` says how far out the
    band's inner face is at an angle; the profile is measured from there. */
const BAND: readonly (readonly [out: number, z: number])[] = [
  [0, -1.9],
  [1.2, -2.1],
  [1.55, -1.65],
  [0.85, -1.2],
  [1.05, 0],
  [0.85, 1.2],
  [1.55, 1.65],
  [1.2, 2.1],
  [0, 1.9],
];
function band(b: GeoBatch, a0: number, a1: number, n: number, at: (a: number) => THREE.Vector2, size: number, mat: THREE.Matrix4 | null = null) {
  const ring = (a: number) => {
      const o = at(a),
        L = o.length();
      return BAND.map(([r, z]) => {
        const k = (L + r * size) / L,
          v = new THREE.Vector3(o.x * k, o.y * k, z * size);
        return mat ? v.applyMatrix4(mat) : v;
      });
    },
    c = new THREE.Color();
  let p = ring(a0);
  const close = (q: THREE.Vector3[], flip: boolean) => {
    for (let k = 1; k < q.length - 1; k++) b.tri(q[0], flip ? q[k + 1] : q[k], flip ? q[k] : q[k + 1], c.set(PLATE));
  };
  close(p, true);
  for (let i = 1; i <= n; i++) {
    const q = ring(lerp(a0, a1, i / n));
    for (let k = 0; k < BAND.length; k++) {
      const j = (k + 1) % BAND.length,
        gold = k === 1 || k === 2 || k === 5 || k === 6 ? 1 : 0;
      c.set(k === 3 || k === 4 ? PLATE : VIOLET).multiplyScalar(0.88 + b.rng() * 0.24);
      b.tri(p[k], q[j], p[j], c, gold);
      b.tri(p[k], q[k], q[j], c, gold);
    }
    p = q;
  }
  close(p, false);
}
/** Half of a collar, from one bolted joint round to the other: thick band, spikes raked back, sockets for the crystals. The
    other half is the same thing turned round. */
const SOCKETS = [0.62, 1.57, 2.52];
function collar(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.obsidian.scale);
  b.patina = true;
  band(b, 0.07, Math.PI - 0.07, 9, a => new THREE.Vector2(Math.cos(a) * 3.55, Math.sin(a) * 3.55), 1);
  for (const a of [0.15, 1.1, 2.04, 2.99]) {
    const at = round(a, 4.3, 0);
    b.add(limb([[0, 0, 0.2], [0, 1.7, -0.5], [0, 3.2, -2], [0, 4.1, -3.9]], [0.95, 0.72, 0.4, 0.03], 5), at, PLATE, hard);
    b.add(limb([[0, 0.95, -0.12], [0, 1.45, -0.36]], [0.98, 0.9], 5), at, GOLD, gilt);
    b.add(limb([[0, 2.9, -1.7], [0, 4.15, -3.95]], [0.56, 0.03], 5), at, GOLD, gilt);
  }
  for (const a of SOCKETS) {
    b.add(new THREE.CylinderGeometry(1.25, 1.5, 0.7, 6), round(a, 4.85, 0), GOLD, gilt);
    for (let k = 0; k < 3; k++) b.add(new THREE.ConeGeometry(0.34, 1.7, 4), round(a, 5.5, 0).multiply(M(Math.cos(k * 2.09) * 1.12, 0, Math.sin(k * 2.09) * 1.12, Math.sin(k * 2.09) * -0.25, 0, Math.cos(k * 2.09) * 0.25)), GOLD, gilt);
  }
  // the joints: a lug at each end with a bolt through it, and an eye for the chain at one
  for (const e of [0, Math.PI]) {
    const s = e ? -1 : 1;
    b.add(box(1.9, 0.9, 3.4), M(s * 5, 0.52, 0), VIOLET, hard);
    for (const z of [-1, 1]) b.add(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 6), M(s * 5.2, 0.75, z), GOLD, gilt);
  }
  b.add(new THREE.TorusGeometry(0.95, 0.32, 5, 9), M(6.7, 0, 0, 0, 0, 0), GOLD, gilt);
  return b;
}
/** Half of the neck collar, clamped tight behind the jaw: a broad band with a stud at the throat, a side eye for its
    chain, and half of the claw that holds the great crystal at the nape. `s` is the side. */
function choker(rng: () => number, s: number) {
  const b = new GeoBatch(rng, SURFACE.obsidian.scale * 1.4),
    q = Math.PI / 2,
    at = (a: number) => new THREE.Vector2(Math.cos(a) * 3.3, Math.sin(a) * 3.3);
  b.patina = true;
  band(b, s > 0 ? -q + 0.02 : q + 0.02, s > 0 ? q - 0.02 : 3 * q - 0.02, 11, at, 1.12);
  // short studs all round, so that it can't be mistaken for an ornament
  for (const k of [0.55, 1.05, 1.98, 2.5, 2.98]) {
    const a = q - s * k;
    b.add(new THREE.CylinderGeometry(0.62, 0.78, 0.4, 6), round(a, 4.42, 0), GOLD, gilt);
    b.add(new THREE.ConeGeometry(0.56, 2.1, 5), round(a, 5.55, 0), PLATE, hard);
  }
  // the bolted joint down the throat
  b.add(box(0.95, 1.5, 3.9), round(-q + s * 0.13, 4.5, 0), VIOLET, hard);
  for (const z of [-1.1, 1.1]) b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.7, 6), round(-q + s * 0.13, 5.4, z), GOLD, gilt);
  // the eye its chain hangs from
  b.add(new THREE.CylinderGeometry(0.95, 1.1, 0.8, 7), round(s > 0 ? 0 : Math.PI, 4.5, 0), GOLD, gilt);
  b.add(new THREE.TorusGeometry(0.85, 0.28, 5, 9), M(s * 5.6, 0, 0), GOLD, gilt);
  // the claw at the nape: a heavy block, and prongs that close round the foot of the crystal
  b.add(box(2.6, 1.5, 4.6), M(s * 1.32, 4.2, 0), VIOLET, hard);
  b.add(box(2.7, 0.4, 4.9), M(s * 1.37, 4.95, 0), GOLD, gilt);
  for (const [x, z, t] of [
    [2.5, 1.7, 3.4],
    [2.7, -1.6, 4.2],
    [0.8, -2.4, 5.2],
  ])
    b.add(limb([[s * x, 4.6, z], [s * x * 1.18, 4.6 + t * 0.55, z * 1.2], [s * x * 0.8, 4.6 + t, z * 0.8]], [0.6, 0.45, 0.03], 5), null, GOLD, gilt);
  return b;
}
/** The crystal that stands up behind its head: where each shard leans from the claw, and its width and height. */
const SPIRE: readonly (readonly [x: number, lean: number, wide: number, tall: number])[] = [
  [0, 0, 2.7, 5.9],
  [1.5, -0.3, 1.9, 4],
  [-1.5, 0.3, 1.9, 4],
  [2.3, -0.68, 1.4, 2.6],
  [-2.3, 0.68, 1.4, 2.6],
];
/** A six-sided crystal with splinters at its foot, standing on y. */
function crystal(rng: () => number) {
  const b = new GeoBatch(rng),
    shaft = (m: THREE.Matrix4, w: number, h: number) => {
      const c = new THREE.Color(0xffffff),
        at = (i: number, r: number, y: number) => new THREE.Vector3(Math.cos((i / 6) * TAU) * r, y, Math.sin((i / 6) * TAU) * r).applyMatrix4(m),
        top = at(0, w * 0.15, h);
      for (let i = 0; i < 6; i++) {
        const y0 = h * (0.56 + ((i * 5) % 6) * 0.03),
          y1 = h * (0.56 + (((i + 1) * 5) % 6) * 0.03);
        b.tri(at(i, w * 0.8, -0.2), at(i, w, y0), at(i + 1, w, y1), c);
        b.tri(at(i, w * 0.8, -0.2), at(i + 1, w, y1), at(i + 1, w * 0.8, -0.2), c);
        b.tri(at(i, w, y0), top, at(i + 1, w, y1), c);
      }
    };
  shaft(M(), 0.62, 2.1);
  for (let k = 0; k < 3; k++) shaft(M(Math.cos(k * 2.1 + 0.4) * 0.42, 0, Math.sin(k * 2.1 + 0.4) * 0.42, Math.sin(k * 2.1 + 0.4) * 0.5, 0, Math.cos(k * 2.1 + 0.4) * -0.5), 0.3, 1.25);
  return b;
}

/** One vertebra: two rows of overlapping scales over a drum, broad scutes under it, and a gold medallion on each flank.
    It is longer than the gap to the next one, so the body stays closed as it bends. */
function vertebra(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2),
    lamp = new GeoBatch(rng);
  b.patina = true;
  b.add(new THREE.CylinderGeometry(2.6, 2.5, 5.4, 10).rotateX(Math.PI / 2), null, CREAM, { jitter: 0.1 });
  for (const row of [1, 0]) {
    const n = row ? 9 : 8,
      z = row ? 2.5 : 0.35;
    for (let k = 0; k < n; k++) {
      const a = (-30 + (k + (row ? 0 : 0.5)) * 30) * (Math.PI / 180),
        back = Math.abs(a - Math.PI / 2) < 0.62;
      b.add(scale(1.06, 3.5, 0.42), round(a, 2.72, z, 0.17), back ? TURQ : IVORY, worn);
      if (!row) b.add(scale(1.26, 3.86, 0.3), round(a, 2.66, z + 0.06, 0.15), GOLD, gilt);
    }
  }
  // the belly: two broad plates, each lapping the next
  const c = new THREE.Color();
  for (const z1 of [2.6, 0.3]) {
    const z0 = z1 - 2.75,
      A = (k: number) => (-152 + k * 24.8) * (Math.PI / 180),
      at = (k: number, r: number, z: number) => new THREE.Vector3(Math.cos(A(k)) * r, Math.sin(A(k)) * r * 0.98, z);
    for (let k = 0; k < 5; k++) {
      c.set(k === 2 ? IVORY : CREAM).multiplyScalar(0.95 + rng() * 0.1);
      const p = at(k, 2.74, z1),
        q = at(k + 1, 2.74, z1),
        r = at(k + 1, 3.12, z0),
        s = at(k, 3.12, z0),
        t = at(k + 1, 2.6, z0 - 0.05),
        u = at(k, 2.6, z0 - 0.05);
      b.tri(p, r, q, c);
      b.tri(p, s, r, c);
      b.tri(s, t, r, c, 1);
      b.tri(s, u, t, c, 1);
    }
  }
  for (const s of sides) {
    const a = s > 0 ? 0.02 : Math.PI - 0.02;
    b.add(new THREE.CylinderGeometry(1.05, 1.25, 0.5, 8), round(a, 3.28, -0.9), GOLD, gilt);
    b.add(new THREE.CylinderGeometry(0.78, 0.78, 0.3, 8), round(a, 3.44, -0.9), DEEP, worn);
    // the light in it: a ring broken by a stroke, and a thread that runs from one vertebra to the next
    lamp.add(new THREE.OctahedronGeometry(0.42, 0), round(a, 3.62, -0.9).multiply(M(0, 0, 0, 0, 0, 0, 1, 0.35, 1.5)), 0xffffff);
    for (const e of [-0.42, 0.42]) lamp.add(box(0.13, 0.12, 0.72), round(a, 3.62, -0.9).multiply(M(e, 0, 0, 0, e * -0.8)), 0xffffff);
    lamp.add(box(0.2, 0.16, 4.7), round(s > 0 ? -0.5 : Math.PI + 0.5, 3.02, 0.1, 0.05), 0xffffff);
  }
  return [b, lamp] as const;
}
/** The face: a long temple mask with a heavy brow, a crown of gold between two swept horns, and a serpent's fangs. */
function mask(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2);
  b.patina = true;
  loft(
    b,
    [
      { z: -3.8, w: 2.2, h: 2.1, y: 0.2, drop: 0.85 },
      { z: -1.7, w: 3.25, h: 2.8, y: 0.35, p: 2.3, drop: 0.7 },
      { z: 0.9, w: 3.45, h: 2.75, y: 0.35, p: 2.4, drop: 0.55 },
      { z: 3.2, w: 2.55, h: 2.1, y: 0.2, p: 2.5, drop: 0.5 },
      { z: 5.2, w: 1.85, h: 1.45, y: 0, p: 2.6, drop: 0.5 },
      { z: 7.4, w: 1.62, h: 1.2, y: -0.1, p: 2.6, drop: 0.5 },
      { z: 8.9, w: 1.72, h: 1.3, y: 0, p: 2.3, drop: 0.5 },
      { z: 10, w: 1.25, h: 0.85, y: -0.1, p: 2.3, drop: 0.6 },
      { z: 10.5, w: 0.6, h: 0.4, y: -0.15, drop: 0.8 },
    ],
    16,
    (c, i, j) => c.set(j > 7 ? 0x6b2f33 : i > 5 ? CREAM : IVORY).multiplyScalar(0.95 + rng() * 0.1),
  );
  // plates down the nose, each lapping the one behind it, rimmed in gold
  for (const [z, y, w] of [
    [9.4, 1.15, 0.72],
    [7.7, 1.02, 0.85],
    [6, 1.24, 1.02],
    [4.3, 1.85, 1.25],
  ] as const) {
    b.add(scale(w * 1.18, 2.9, 0.4), M(0, y, z, 0.14 + (z < 7 ? 0.28 : 0)), GOLD, gilt);
    b.add(scale(w, 2.6, 0.55), M(0, y + 0.1, z, 0.14 + (z < 7 ? 0.28 : 0)), TURQ, worn);
  }
  for (const s of sides) {
    // brow, eye socket, cheek
    b.add(limb([[s * 0.75, 1.75, 6.2], [s * 1.7, 2.35, 4.5], [s * 2.9, 2.75, 2], [s * 3.7, 3.1, -1.2], [s * 3.9, 3.5, -3.4]], [0.25, 0.62, 0.85, 0.6, 0.06], 5), null, IVORY, worn);
    b.add(limb([[s * 1.3, 2.75, 5.2], [s * 2.5, 3.35, 2.8], [s * 3.6, 3.75, -0.6], [s * 4.1, 4.4, -3.6]], [0.1, 0.3, 0.3, 0.04], 4), null, GOLD, gilt);
    b.add(new THREE.OctahedronGeometry(1, 0), M(s * 2.35, 1.3, 3.3, 0, s * -0.5, 0, 0.75, 0.95, 1.9), 0x3c2a2c, { jitter: 0.1 });
    for (let k = 0; k < 3; k++) {
      const at = M(s * (3.05 - k * 0.05), 0.55 - k * 0.85, 1.5 - k * 0.5, 0, s * 0.42, s * -1.35);
      b.add(scale(0.95, 3.9 - k * 0.3, 0.35), at, GOLD, gilt);
      b.add(scale(0.8, 3.5 - k * 0.3, 0.55), at.clone().multiply(M(0, 0.12, 0)), k % 2 ? TURQ : IVORY, worn);
    }
    // nostril and lip
    b.add(new THREE.OctahedronGeometry(0.42, 0), M(s * 1.05, 0.62, 9.5, 0, s * 0.5, 0, 0.8, 0.7, 1.2), 0x3c2a2c);
    b.add(limb([[s * 0.7, -0.55, 10.2], [s * 1.62, -0.62, 8.9], [s * 1.6, -0.62, 7.2], [s * 1.95, -0.6, 5], [s * 2.8, -0.7, 2.6]], [0.12, 0.22, 0.2, 0.2, 0.1], 4), null, GOLD, gilt);
    // two long fangs and a row of teeth
    b.add(limb([[s * 1.12, -0.4, 8.9], [s * 1.2, -1.7, 9], [s * 1.12, -3.1, 8.5]], [0.42, 0.3, 0.02], 5), null, IVORY, { jitter: 0.05 });
    for (let k = 0; k < 5; k++) b.add(new THREE.ConeGeometry(0.24, 1.15 - k * 0.1, 4), M(s * (1.42 + k * 0.14), -1.1, 7.6 - k * 0.95, Math.PI), IVORY, { jitter: 0.05 });
    // the great horns: ivory ringed with gold, out and back and then up at the tips
    const H: P3[] = [[s * 1.9, 2.4, -1.6], [s * 3.5, 3.9, -3.4], [s * 5, 4.9, -6], [s * 5.9, 6.2, -8.8], [s * 5.9, 8.4, -10.8], [s * 5.1, 10.8, -11.4]],
      R = [1.05, 0.95, 0.78, 0.56, 0.32, 0.03];
    b.add(limb(H, R, 7), null, IVORY, worn);
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Vector3(...H[k]).lerp(_d.set(...H[k + 1]), 0.45),
        q = new THREE.Vector3(...H[k]).lerp(_d, 0.68),
        r = lerp(R[k], R[k + 1], 0.55) + 0.13;
      b.add(limb([p.toArray() as unknown as P3, q.toArray() as unknown as P3], [r, r], 7), null, GOLD, gilt);
    }
    b.add(limb([[s * 5.72, 8.9, -10.95], [s * 5.05, 11, -11.45]], [0.36, 0.03], 7), null, GOLD, gilt);
    // and a lower pair, sweeping back from the jaw
    b.add(limb([[s * 2.9, -0.5, -1.4], [s * 4.3, -1.2, -3.6], [s * 5.1, -1.1, -6.2], [s * 5.4, -0.2, -8.2]], [0.7, 0.55, 0.34, 0.03], 5), null, GOLD, gilt);
  }
  return b;
}
/** Its own crown: gold blades standing between the horns, round a stone of light. It lies flat until the end. */
function sunCrown(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2);
  b.patina = true;
  for (let k = -3; k <= 3; k++) {
    const e = Math.abs(k),
      at = M(k * 0.78, 2.9 - e * e * 0.07, 0.3 - e * 0.45, 0.95, k * -0.2, k * -0.1);
    b.add(scale(0.62 - e * 0.05, 6.6 - e * 1.15, 0.4), at, GOLD, gilt);
    if (e < 3) b.add(scale(0.34, 3.6 - e * 0.7, 0.3), at.clone().multiply(M(0, 0.36, -0.3)), TURQ, worn);
  }
  b.add(limb([[-3.1, 1.9, 0.4], [-1.9, 2.75, 1.4], [0, 3.1, 2.1], [1.9, 2.75, 1.4], [3.1, 1.9, 0.4]], [0.12, 0.42, 0.55, 0.42, 0.12], 6), null, GOLD, gilt);
  return b;
}
/** The lower jaw, built round its hinge. */
function jawbone(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2);
  b.patina = true;
  loft(
    b,
    [
      { z: -1.2, w: 1.9, h: 0.5, y: -0.5, drop: 2 },
      { z: 0.6, w: 2.65, h: 0.45, y: -0.45, p: 2.5, drop: 2.4 },
      { z: 3.2, w: 2.05, h: 0.4, y: -0.4, p: 2.5, drop: 2 },
      { z: 6, w: 1.5, h: 0.35, y: -0.35, p: 2.5, drop: 1.9 },
      { z: 8.4, w: 1.4, h: 0.35, y: -0.3, p: 2.3, drop: 2 },
      { z: 9.4, w: 0.7, h: 0.25, y: -0.25, drop: 1.6 },
    ],
    12,
    (c, _, j) => c.set(j < 6 ? 0x6b2f33 : j > 7 && j < 10 ? CREAM : IVORY).multiplyScalar(0.95 + rng() * 0.1),
  );
  for (const s of sides) {
    b.add(limb([[s * 0.6, -0.12, 9.3], [s * 1.42, -0.1, 8.2], [s * 1.55, -0.12, 6], [s * 2.1, -0.15, 3.2], [s * 2.6, -0.2, 0.8]], [0.12, 0.2, 0.18, 0.18, 0.1], 4), null, GOLD, gilt);
    b.add(limb([[s * 0.95, 0, 8.1], [s * 1.02, 1, 8.3], [s * 0.95, 2, 7.9]], [0.32, 0.22, 0.02], 5), null, IVORY, { jitter: 0.05 });
    for (let k = 0; k < 4; k++) b.add(new THREE.ConeGeometry(0.2, 0.95, 4), M(s * (1.18 + k * 0.17), 0.4, 6.9 - k), IVORY, { jitter: 0.05 });
  }
  return b;
}
/** One feather, ten metres long: ivory at the root, turquoise along the vane, its edges notched and its quill gold. */
function plume(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 1.4),
    lamp = new GeoBatch(rng);
  b.patina = true;
  const stops = [0, 1.6, 3.5, 5.4, 7.2, 8.8, 10],
    wide = [0.22, 0.72, 1, 1.05, 0.92, 0.62, 0],
    sag = (z: number) => -0.012 * z * z,
    c = new THREE.Color();
  for (const s of sides)
    for (let i = 0; i < 6; i++) {
      const z0 = stops[i],
        z1 = stops[i + 1],
        w0 = wide[i],
        // each barb leans back past the next one's root, which cuts a notch in the edge
        w1 = i < 5 ? wide[i + 1] * 1.14 : 0,
        q0 = new THREE.Vector3(0, sag(z0) + 0.16, z0),
        q1 = new THREE.Vector3(0, sag(z1) + 0.16, z1),
        e0 = new THREE.Vector3(s * w0, sag(z0) - 0.06, z0 + 0.25),
        e1 = new THREE.Vector3(s * w1, sag(z1) - 0.1, z1 + (i < 5 ? 0.45 : 0));
      for (const top of [1, -1]) {
        c.set([IVORY, IVORY, TURQ, TURQ, TURQ, DEEP][i]).multiplyScalar((top > 0 ? 1 : 0.8) * (0.93 + rng() * 0.14));
        const f = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => (s * top > 0 ? b.tri(p, q, r, c) : b.tri(p, r, q, c)),
          d = top > 0 ? 0 : -0.05,
          v = [q0, q1, e1, e0].map(p => p.clone().setY(p.y + d));
        f(v[0], v[1], v[2]);
        f(v[0], v[2], v[3]);
      }
    }
  b.add(limb([[0, 0.14, 0], [0, sag(3.5) + 0.2, 3.5], [0, sag(7) + 0.2, 7], [0, sag(10), 10.1]], [0.26, 0.2, 0.13, 0.02], 4), null, GOLD, gilt);
  lamp.add(box(0.3, 0.3, 7), M(0, sag(6) + 0.3, 6.4, 0.11), 0xffffff);
  return [b, lamp] as const;
}

/** The upper half of a leg, ten metres long down +z: a heavy muscle under lapping scales, and a gold band at the knee. */
function thigh(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2);
  b.patina = true;
  b.add(limb([[0, 0, -2], [0, 0.5, 0], [0, 0.7, 2.6], [0, 0.35, 5.6], [0, 0, 8.4], [0, 0, 10.3]], [1.3, 2.5, 2.7, 1.9, 1.15, 1.05], 9), null, IVORY, worn);
  for (const s of sides)
    for (let k = 0; k < 4; k++) {
      const at = M(s * (2.35 - k * 0.36), 1.1 - k * 0.2, 0.6 + k * 2, 0, 0, s * -1.2).multiply(M(0, 0, 0, 0, Math.PI));
      b.add(scale(1.35 - k * 0.16, 3.7, 0.4), at, GOLD, gilt);
      b.add(scale(1.18 - k * 0.16, 3.3, 0.62), at, k % 2 ? IVORY : TURQ, worn);
    }
  b.add(limb([[0, 0, 9.1], [0, 0, 10.5]], [1.42, 1.36], 9), null, GOLD, gilt);
  return b;
}
/** The lower half: lean, plated down the front. */
function shin(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2);
  b.patina = true;
  b.add(limb([[0, 0, -0.6], [0, -0.35, 2.4], [0, -0.1, 6], [0, 0, 10]], [1.1, 1.4, 0.88, 0.72], 8), null, IVORY, worn);
  for (let k = 0; k < 4; k++) b.add(scale(0.95 - k * 0.09, 3.2, 0.45), M(0, 1 - k * 0.12, 0.4 + k * 2.2, 0.08, Math.PI), k % 2 ? IVORY : TURQ, worn);
  b.add(limb([[0, 0, 8.7], [0, 0, 9.9]], [1.06, 1], 8), null, GOLD, gilt);
  return b;
}
/** A foot: three long toes spread forward and one behind, each knuckled in ivory with a hooked gold talon. */
function talon(rng: () => number) {
  const b = new GeoBatch(rng, SURFACE.stone.scale * 2);
  b.patina = true;
  b.add(limb([[0, 0, -0.7], [0, 0.1, 1], [0, 0, 2.8]], [0.8, 1.3, 1], 7), null, IVORY, worn);
  for (const [a, l] of [[-0.62, 1], [-0.12, 1.14], [0.42, 1], [2.75, 0.8]] as const) {
    const at = M(0, 0, a > 2 ? 0.6 : 1.6, 0, a);
    b.add(limb([[0, 0, 0.4], [0, 0.75 * l, 2.2 * l], [0, 0.25, 4.2 * l]], [0.72, 0.62, 0.5], 6), at, IVORY, worn);
    b.add(scale(0.55, 2, 0.4), at.clone().multiply(M(0, 0.95 * l, 1.3 * l, -0.1, Math.PI)), TURQ, worn);
    b.add(limb([[0, 0.3, 3.8 * l], [0, 0.25, 5 * l], [0, -0.75, 6.3 * l], [0, -2, 6.7 * l]], [0.56, 0.5, 0.3, 0.02], 6), at, GOLD, gilt);
  }
  return b;
}

/** The light the marble holds takes the colour of whatever is painted there, so gold stays gold and its mouth stays dark. */
const cool = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb * (1. - patGold * .6);');
};

/** The shackles are cut out of the Void Titan's void: looking at one is looking through it at a dark sky. The stars are placed by the
    direction you look in, not on the surface, so they stay put while the metal swings across them. The violet at the
    edges keeps a chain readable against dark rock. */
const hollow = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.uniforms.uVoidTime = TIME;
  sh.fragmentShader = sh.fragmentShader
    .replace('void main() {', `uniform float uVoidTime;\n${GL_NOISE}\n${GL_VOID}\nvoid main() {`)
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      {
        vec3 vo = normalize(vViewPosition);
        float dark = 1. - patGold, rim = pow(1. - abs(dot(vo, normal)), 2.6);
        diffuseColor.rgb *= mix(1., .22, dark);
        totalEmissiveRadiance += dark * (voidSky(inverseTransformDirection(-vo, viewMatrix), vec2(0.), uVoidTime) + vec3(.36, .22, 1.25) * rim * .8);
      }`,
    );
};

/** What keeper.ts tells the body each frame. */
export interface Bearing {
  mode: 'under' | 'rise' | 'rear' | 'lunge' | 'cross' | 'crawl' | 'dive' | 'exit' | 'roam';
  /** Jaw, throat and drawn-back head, 0 to 1. */
  gape: number;
  heat: number;
  pull: number;
  /** A rain of fire: head and wings thrown up. */
  storm: boolean;
  stunned: boolean;
  winded: boolean;
  free: boolean;
  /** How angry it is, 0 to 2. */
  rage: number;
  /** How freshly its brow was hit, 0 to 1. */
  hurt: number;
  /** How firmly it has hold of the rock, 0 to 1, and whether it has got to the top of a pillar. */
  grip: number;
  top: boolean;
  /** Wings: 1 thrown open and high, -1 swept down in one hard stroke, 0 for whatever they were doing. */
  flare: number;
  /** Coming down on to the ground, with its legs held out to meet it. */
  reach: boolean;
}
/** A number that swings toward its target and a little past it, the way a feather settles. */
class Spring {
  x = 0;
  private v = 0;
  constructor(
    private readonly k: number,
    private readonly c: number,
  ) {}
  to(want: number, dt: number) {
    this.v += (this.k * (want - this.x) - this.c * this.v) * dt;
    return (this.x += this.v * dt);
  }
}
/** Loose stone: half a collar. */
interface Bit {
  p: Prop;
  v: THREE.Vector3;
  axis: THREE.Vector3;
  spin: number;
  t: number;
}
interface Collar {
  /** Carries it on its vertebra. */
  hub: THREE.Object3D;
  halves: { p: Prop; at: THREE.Matrix4 }[];
  gems: { p: Prop; at: THREE.Matrix4; size: number }[];
  held: boolean;
  hit: number;
}
/** What the end of a chain is fixed to: one of the collars, or the one at its neck (4), at a point of its own. */
interface Hook {
  on: number;
  at: THREE.Vector3;
}
/** A hanging chain: a row of points kept a link apart, falling, dragging and swinging on their own. */
interface Rope {
  a: Hook;
  b: Hook;
  /** Where along the body it hangs, so it only has to keep off the vertebrae near it. */
  lo: number;
  hi: number;
  pts: THREE.Vector3[];
  was: THREE.Vector3[];
  links: Prop[];
  /** Seconds since one of its holds broke, or below zero while it has both. */
  gone: number;
}
/** From one link to the next, and how big a link is drawn. */
const LINK = 2.45,
  LINK_SIZE = 1.38;
interface Wing {
  side: number;
  seg: number;
  /** Lengths of its three bones, and of its shortest and longest feathers. */
  bones: readonly [number, number, number];
  from: number;
  to: number;
  arms: Prop[];
  /** Each feather: how far along the arm it grows, which row it is in, and its share of the full length. */
  feathers: { p: Prop; u: number; row: number; long: number }[];
  /** How far behind the great wings it beats. */
  late: number;
  open: Spring;
  lift: Spring;
  raise: Spring;
}
/** How each bone of a wing lies, shoulder to hand: its angle forward of straight out when the wing is open and when it is
    folded, how high it is held in a glide, how far it swings in a beat, and how long after the shoulder. The lag is what
    makes the beat run out along the wing. */
const JOINTS = [
  { open: 0.2, shut: -1.42, high: 0.3, swing: 0.6, lag: 0 },
  { open: 0.34, shut: 1.44, high: 0.1, swing: 0.74, lag: 0.55 },
  { open: -0.3, shut: -1.5, high: -0.02, swing: 0.95, lag: 1.15 },
] as const;
interface Leg {
  side: number;
  seg: number;
  fore: boolean;
  size: number;
  parts: [Prop, Prop, Prop];
  /** Which way each part points, across, up and along the body, easing toward where it wants to be. */
  way: Spring[];
  /** Where its foot has hold, where it stepped from, which way is out of the rock there, how far through a step it is (1 when
      it is down), and how much of the leg goes by that rather than by its pose in the air. */
  readonly foot: THREE.Vector3;
  readonly from: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly set: THREE.Vector3[];
  air: number;
  on: number;
}
/** How far the body goes over a foot before it steps. */
const STRIDE = 13;
/** How a leg is held, as directions for thigh, shin and foot: [out, up, along the body]. */
type Stance = readonly [number, number, number, number, number, number, number, number, number];
const STANCE: Record<'fore' | 'hind', Record<'reach' | 'push' | 'tuck' | 'rear' | 'limp' | 'land', Stance>> = {
  fore: {
    reach: [0.5, -0.75, 0.55, 0.05, -0.75, 0.75, 0, -0.1, 1],
    push: [0.55, -0.7, -0.35, 0.1, -0.75, -0.5, 0, -0.75, -0.55],
    tuck: [0.45, -0.55, -0.8, 0, -0.25, 1, 0, -0.5, -0.8],
    rear: [0.8, -0.75, 0.2, 0.1, -0.85, 0.65, -0.1, -0.9, 0.05],
    limp: [0.45, -0.8, -0.5, 0.1, -0.7, -0.6, 0, -0.5, -0.8],
    land: [0.7, -0.6, 0.6, 0.25, -0.75, 0.65, 0.1, 0.05, 1],
  },
  hind: {
    reach: [0.5, -0.7, 0.5, 0.05, -0.85, -0.45, 0, -0.75, 0.6],
    push: [0.45, -0.55, -0.6, 0.05, -0.4, -0.95, 0, -0.35, -0.95],
    tuck: [0.45, -0.4, 0.75, 0, -0.25, -1, 0, -0.1, -1],
    rear: [0.8, -0.55, 0.1, 0.1, -0.6, -0.7, 0, -0.9, 0.2],
    limp: [0.45, -0.7, -0.5, 0, -0.5, -0.85, 0, -0.3, -1],
    land: [0.7, -0.6, 0.65, 0.2, -0.95, 0.15, 0.1, -0.3, 0.95],
  },
};

export class SerpentLook {
  readonly head: Prop;
  readonly jaw: Prop;
  readonly segs: Prop[];
  /** Which way is up for the head: kept from frame to frame, so it never flips over when it looks straight up. */
  readonly crown = new THREE.Vector3(0, 1, 0);
  private readonly runes: Prop[];
  private readonly eyes: Prop[];
  private readonly jewel: Prop;
  private readonly collars: Collar[];
  private readonly choker: { hub: THREE.Object3D; spire: THREE.Object3D; halves: Prop[]; gems: Prop[]; held: boolean };
  /** How far a point is from rock, with the way out of it. Set by the fight, which knows the canyon. */
  rock: (p: THREE.Vector3, n: THREE.Vector3) => number = () => 99;
  /** The middle of the crystal behind its head: what to shoot at the end. */
  readonly nape = new THREE.Vector3();
  /** Where the ruff grows from: behind the collar while that is on, round the face when it is off. */
  private mane = 1;
  /** Seconds since the collar at its neck burst. */
  private freeT = 99;
  private readonly gold: Prop;
  private readonly goldUp = new Spring(60, 8);
  private readonly ropes: Rope[] = [];
  private readonly wings: Wing[] = [];
  readonly legs: Leg[] = [];
  private readonly ruff: { p: Prop; a: number; row: number; k: number }[] = [];
  private readonly spine: Prop[] = [];
  private readonly beard: Prop[] = [];
  private readonly fan: Prop[] = [];
  private bits: Bit[] = [];
  private readonly flare = new Spring(70, 9);
  private readonly bristle = new Spring(50, 8);
  private readonly tailOpen = new Spring(30, 6);
  /** Wing beat, counted up so that a change of pace never makes it jump. */
  private beat = 0;
  /** How hard the wings are working, 0 gliding to 1; and seconds until it changes between beating and gliding. */
  private readonly effort = new Spring(5, 4.2);
  private work = 1;
  private workT = 2;
  /** How hot each vertebra still is from the lava, 0 to 1. */
  private readonly glaze = new Float32Array(SEGS + 1);
  /** Seconds since each collar broke: a wave of its own light runs out along the body from there. */
  private readonly surge = [99, 99, 99, 99];
  private blink = 3;
  private laid = false;
  /** Its white stone. Lit a little from within, more so in the red of the canyon, where it would take the colour of the rock. */
  private readonly marble: THREE.MeshStandardMaterial;

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
  ) {
    const rng = seeded(4141),
      marble = (this.marble = patinaMaterial('stone', { emissive: 0x8fd0ea, emissiveIntensity: 0.3 }, { wear: 0.8, dirt: 0.75 }, cool, 'marble')),
      iron = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, hollow, 'void'),
      glow = () => new THREE.MeshBasicMaterial(),
      lit = { shadow: true, data: { aRune: 3 } },
      carve = (g: THREE.BufferGeometry, lamps: THREE.BufferGeometry, reach: number, beside: readonly number[], cell = 0.24) => {
        // neighbours along the spine count too: the gaps between vertebrae are the deepest creases it has
        const pos = g.attributes.position.array,
          near = [pos, ...beside.map(z => g.clone().translate(0, 0, z).attributes.position.array)],
          all = new Float32Array(pos.length * near.length);
        near.forEach((p, i) => all.set(p, i * pos.length));
        const v = Voxels.around(all, cell);
        v.addTriangles(all);
        return dressGeometry(g, { edge: 0.3, shade: v.shadeMesh(pos), gold: g.userData.gold, glow: glowOn(pos, lamps.attributes.position.array, reach) });
      };
    const [bone, thread] = vertebra(rng),
      threadG = thread.build(),
      bones = new PropBatch(scene, carve(bone.build(), threadG, 3, [GAP, -GAP]), marble, SEGS, lit),
      threads = new PropBatch(scene, threadG, glow(), SEGS, { tint: true });
    // eyes, and the stone of light in its brow that the Warden's crystal covers
    const eye = new GeoBatch(rng);
    eye.add(new THREE.OctahedronGeometry(1, 0), M(0, 0, 0, 0, 0, 0, 0.5, 0.6, 1.35), 0xffffff);
    const eyeAt = new GeoBatch(rng);
    for (const s of sides) eyeAt.add(new THREE.OctahedronGeometry(1, 0), M(s * 2.62, 1.38, 3.5, 0, s * -0.5, 0, 0.5, 0.6, 1.35), 0xffffff);
    const eyeG = eyeAt.build(),
      masks = new PropBatch(scene, carve(mask(rng).build(), eyeG, 3.6, [-GAP - 1.1]), marble, 1, lit),
      jaws = new PropBatch(scene, carve(jawbone(rng).build(), eyeG, 3, []), marble, 1, lit),
      eyes = new PropBatch(scene, eye.build(), glow(), 3, { tint: true });
    const [vane, quill] = plume(rng),
      feathers = new PropBatch(scene, carve(vane.build(), quill.build(), 1.5, []), marble, 260, lit),
      limbs = [thigh, shin, talon].map(f => new PropBatch(scene, carveGeometry(f(rng).build(), 0.3), marble, 4, lit));
    const arm = new GeoBatch(rng, SURFACE.stone.scale * 2);
    arm.patina = true;
    arm.add(limb([[0, 0, -0.6], [0, 0.2, 2], [0, 0.1, 6], [0, 0, 10]], [0.9, 1.25, 0.85, 0.7], 7), null, IVORY, worn);
    for (const z of [0.9, 4.2, 7.4]) arm.add(scale(1.05, 3.4, 0.4), M(0, 0.75, z + 1.6, 0.06), z > 4 ? TURQ : IVORY, worn);
    for (const z of [0.2, 9.3]) arm.add(new THREE.CylinderGeometry(1.12, 1.12, 0.6, 7).rotateX(Math.PI / 2), M(0, 0, z), GOLD, gilt);
    const arms = new PropBatch(scene, carveGeometry(arm.build(), 0.3), marble, 12, lit);

    /* the Warden's work: near-black violet stone with gold lips and spikes, and pink light where to shoot */
    const link = new GeoBatch(rng, SURFACE.obsidian.scale);
    link.patina = true;
    link.add(new THREE.TorusGeometry(1, 0.32, 5, 9).scale(0.74, 1.2, 1).rotateX(Math.PI / 2), null, PLATE, hard);
    const cuffs = new PropBatch(scene, carveGeometry(collar(rng).build(), 0.24), iron, 8, lit),
      chokers = sides.map(s => new PropBatch(scene, carveGeometry(choker(rng, s).build(), 0.16), iron, 1, lit)),
      golds = new PropBatch(scene, carveGeometry(sunCrown(rng).build(), 0.24), marble, 1, lit),
      chain = new PropBatch(scene, carveGeometry(link.build(), 0.14), iron, 98, lit),
      gems = new PropBatch(scene, crystal(rng).build(), gemMaterial(), 32, { tint: true });

    this.head = masks.add();
    this.jaw = jaws.add(this.head);
    this.jaw.position.set(0, -1.2, 0.2);
    this.eyes = sides.map(s => {
      const e = eyes.add(this.head);
      e.position.set(s * 2.62, 1.38, 3.5);
      e.rotation.y = s * -0.5;
      return e;
    });
    this.jewel = eyes.add(this.head);
    this.jewel.position.set(0, 3.05, 1.5);
    this.jewel.rotation.x = 0.5;
    this.segs = Array.from({ length: SEGS }, () => bones.add());
    this.runes = this.segs.map(s => threads.add(s));

    // the ruff: two rings of feathers round the back of the head, open below for the jaw
    for (const row of [0, 1]) {
      const n = row ? 13 : 15;
      for (let k = 0; k < n; k++) this.ruff.push({ p: feathers.add(), a: Math.PI / 2 + ((k - (n - 1) / 2) / (n - 1)) * (row ? 4 : 4.3), row, k });
    }
    for (let i = 0; i < 5; i++) this.beard.push(feathers.add());
    for (let i = 0; i < SEGS - 1; i++) this.spine.push(feathers.add());
    for (let i = 0; i < 9; i++) this.fan.push(feathers.add());
    for (const [seg, bones, from, to, n] of [
      [5, [9, 12, 10], 13, 25, 24],
      [11, [3.2, 4.2, 3.6], 7, 13.5, 10],
    ] as const)
      for (const side of sides) {
        const w: Wing = {
          side,
          seg,
          bones,
          from,
          to,
          arms: bones.map(() => arms.add()),
          feathers: [],
          late: seg > 8 ? 1.5 : 0,
          open: new Spring(20, 6.5),
          lift: new Spring(16, 6.5),
          raise: new Spring(16, 6.5),
        };
        // the flight feathers, then one or two rows of shorter ones over their roots
        for (let k = 0; k < n; k++) w.feathers.push({ p: feathers.add(), u: k / (n - 1), row: 0, long: 1 });
        for (let k = 0; k < n - 5; k++) w.feathers.push({ p: feathers.add(), u: (k + 0.5) / (n - 4), row: 1, long: 0.55 });
        if (seg < 8) for (let k = 0; k < n - 9; k++) w.feathers.push({ p: feathers.add(), u: (k + 0.3) / (n - 9), row: 2, long: 0.3 });
        this.wings.push(w);
      }
    for (const [seg, size] of [
      [5, 1],
      [11, 0.92],
    ] as const)
      for (const side of sides)
        this.legs.push({
          side,
          seg,
          fore: seg < 8,
          size,
          parts: [limbs[0].add(), limbs[1].add(), limbs[2].add()],
          way: STANCE[seg < 8 ? 'fore' : 'hind'].tuck.map(x => Object.assign(new Spring(26, 7), { x })),
          foot: new THREE.Vector3(),
          from: new THREE.Vector3(),
          out: new THREE.Vector3(0, 1, 0),
          set: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
          air: 1,
          on: 0,
        });

    this.collars = HELD.map((_, h) => {
      const hub = new THREE.Object3D(),
        turn = [0, 0.5, -0.4, 0.3][h],
        c: Collar = { hub, halves: [], gems: [], held: true, hit: 0 };
      for (const e of [0, Math.PI]) {
        c.halves.push({ p: cuffs.add(hub), at: new THREE.Matrix4().makeRotationZ(turn + e) });
        // six crystals round it, so one always faces you: a great one in the middle of each half
        for (const a of SOCKETS) c.gems.push({ p: gems.add(hub), at: round(a + turn + e, 5.1, 0), size: a === SOCKETS[1] ? 1.75 : 1.25 });
      }
      return c;
    });
    // the collar round its neck, with the crystal standing up out of it behind the head
    const hub = new THREE.Object3D(),
      spire = new THREE.Object3D();
    this.choker = {
      hub,
      spire,
      halves: chokers.map(c => c.add(hub)),
      gems: SPIRE.map(([x, lean, wide, tall]) => {
        const p = gems.add(spire);
        M(x, 0, 0, 0, 0, lean, wide, tall, wide).decompose(p.position, p.quaternion, p.scale);
        return p;
      }),
      held: true,
    };
    this.gold = golds.add(this.head);
    // chains hang from the neck to each collar in turn, both sides, with slack in them
    const rope = (a: Hook, b: Hook, n: number, lo: number, hi: number) => {
        const v = () => Array.from({ length: n + 1 }, () => new THREE.Vector3());
        this.ropes.push({ a, b, lo, hi, pts: v(), was: v(), links: Array.from({ length: n }, () => chain.add()), gone: -1 });
      },
      eyelet = (h: number, s: number): Hook => ({
        on: h,
        at: h > 3 ? new THREE.Vector3(s * 6.4, 0, 0) : new THREE.Vector3(Math.cos([0, 0.5, -0.4, 0.3][h]) * 7.4 * s, Math.sin([0, 0.5, -0.4, 0.3][h]) * 7.4 * s, 0),
      });
    for (const s of sides) {
      rope(eyelet(4, s), eyelet(0, s), 10, 0, 3);
      for (let h = 0; h < 3; h++) rope(eyelet(h, s), eyelet(h + 1, s), 13, HELD[h], HELD[h + 1]);
    }
    this.bind(false);
  }

  /** Everything on or off. Loose stone goes with it. */
  show(on: boolean) {
    this.head.visible = on;
    const all = [this.segs, this.spine, this.beard, this.fan, this.ruff.map(r => r.p), ...this.wings.map(w => [...w.arms, ...w.feathers.map(f => f.p)]), ...this.legs.map(l => l.parts)];
    for (const g of all) for (const p of g) p.visible = on;
    if (!on) this.bind(false);
  }
  /** Puts every collar and chain back, or takes them all away without a trace. */
  bind(on: boolean) {
    for (const b of this.bits) b.p.visible = false;
    this.bits = [];
    this.collars.forEach((c, i) => {
      c.held = c.hub.visible = on;
      c.hit = 0;
      for (const b of c.halves) {
        c.hub.add(b.p);
        b.at.decompose(b.p.position, b.p.quaternion, b.p.scale);
        b.p.visible = on;
      }
      for (const g of c.gems) g.at.decompose(g.p.position, g.p.quaternion, g.p.scale);
      this.surge[i] = 99;
    });
    const n = this.choker;
    n.held = n.hub.visible = n.spire.visible = on;
    for (const p of n.halves) {
      n.hub.add(p);
      p.position.set(0, 0, 0);
      p.quaternion.identity();
      p.scale.setScalar(1);
      p.visible = true;
    }
    this.mane = on ? 1 : 0;
    this.freeT = 99;
    for (const r of this.ropes) {
      r.gone = on ? -1 : 99;
      for (const p of r.links) p.visible = on;
    }
    this.glaze.fill(0);
    this.laid = false;
  }
  held(i: number) {
    return this.collars[i].held;
  }
  hit(i: number) {
    this.collars[i].hit = 1;
  }
  private loose(p: Prop, from: THREE.Vector3, force: number) {
    if (!p.visible) return;
    p.updateWorldMatrix(true, false);
    p.matrixWorld.decompose(p.position, p.quaternion, p.scale);
    p.removeFromParent();
    this.bits.push({
      p,
      v: new THREE.Vector3().copy(p.position).sub(from).setLength(force * rand(0.6, 1.3)).add(_a.set(rand(-4, 4), rand(4, 14), rand(-4, 4))),
      axis: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
      spin: rand(3, 9),
      t: 0,
    });
  }
  /** A collar is broken: its halves burst apart, its chains let go at both ends and fall, and the light comes back. */
  snap(i: number) {
    const c = this.collars[i];
    if (!c.held) return;
    c.held = false;
    const at = this.segs[HELD[i]].position;
    for (const b of c.halves) {
      // away from each other, not from the middle they share
      _d.set(0, -6, 0).applyMatrix4(b.at).applyQuaternion(c.hub.quaternion).add(at);
      this.loose(b.p, _d, 17);
    }
    c.hub.visible = false;
    this.surge[i] = 0;
    this.blaze(at, 60, 26);
  }
  /** The collar bursts off its neck, and it is free. */
  release() {
    for (let i = 0; i < 4; i++) this.snap(i);
    const n = this.choker,
      at = n.hub.position;
    n.halves.forEach((p, i) => {
      _d.set(sides[i] * -5, -3, 2).applyQuaternion(n.hub.quaternion).add(at);
      this.loose(p, _d, 24);
    });
    n.held = n.hub.visible = n.spire.visible = false;
    this.freeT = 0;
    this.surge.fill(0);
    this.goldUp.x = 0;
    this.blaze(this.nape, 90, 40);
  }
  /** Motes of its own light, thrown off all round. */
  private blaze(at: THREE.Vector3, n: number, force: number) {
    for (let k = 0; k < n; k++) {
      _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(force * rand(0.3, 1));
      const gold = k % 3 === 0;
      this.fx.spark(at.x, at.y, at.z, _a.x, _a.y, _a.z, rand(0.6, 1.4), rand(0.14, 0.34), gold ? 3 : 0.6, gold ? 2.1 : 2.9, gold ? 0.7 : 2.6, -2, 2.2);
    }
  }

  /** How far the wingbeat lifts the body, part by part: the chest is thrown up by each downstroke, and neck and tail follow late. */
  bob(i: number) {
    const e = this.wings[0].open.x * this.effort.x,
      away = Math.abs(i - 5);
    return -Math.cos(this.beat - away * 0.16) * 1.9 * e * Math.exp(-away * 0.09);
  }
  /** Sets one vertebra: `z` is the way the body runs there, `up` its back, and `long` how far apart its neighbours are. */
  frame(i: number, z: THREE.Vector3, up: THREE.Vector3, long: number) {
    const s = this.segs[i],
      g = girth(i),
      h = g * depth(i);
    _x.crossVectors(up, z).normalize();
    _y.crossVectors(z, _x);
    s.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, z));
    s.scale.set(g, h, clamp(long / GAP, 0.7, 1.5) * 1.03);
    // the back runs level: a deep chest hangs below it
    s.position.addScaledVector(_y, (g - h) * 2.4);
  }
  /** Turns the head to look along `f`, rolled by `bank` from where `up` is up. */
  face(f: THREE.Vector3, bank: number, dt: number, up = UP) {
    const u = this.crown;
    _x.crossVectors(up, f);
    const flat = _x.length(); // near zero when it looks straight up or down: then it keeps the roll it had
    if (flat > 0.05) {
      _y.crossVectors(f, _x.multiplyScalar(1 / flat)).addScaledVector(_x, bank);
      // by angle, not by blending the two: upside down, a blend has nothing to pull on and it would hang there
      if (!dt) u.copy(_y);
      else {
        const a = Math.atan2(_a.crossVectors(u, _y).dot(f), u.dot(_y));
        u.applyAxisAngle(f, clamp(a * (1 - Math.exp(-7 * flat * dt)), -3.4 * dt, 3.4 * dt));
      }
    }
    _x.crossVectors(u, f);
    // looking exactly along its own crown leaves no roll to keep: without this it would lose its bearings for good
    if (_x.lengthSq() < 1e-4) _x.set(f.z, 0, -f.x).addScaledVector(X_AXIS, 1e-3 + Math.abs(f.y));
    _x.addScaledVector(f, -_x.dot(f)).normalize();
    u.crossVectors(f, _x).normalize();
    this.head.quaternion.setFromRotationMatrix(_m.makeBasis(_x, u, f));
  }
  /** Points a feather: root, the way it runs, the way its face looks, and its length and width. */
  private lay(p: Prop, at: THREE.Vector3, d: THREE.Vector3, up: THREE.Vector3, len: number, wide: number) {
    _z.copy(d).normalize();
    _x.crossVectors(up, _z).normalize();
    _y.crossVectors(_z, _x);
    p.position.copy(at);
    p.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
    p.scale.set(wide, wide, len / 10);
  }

  /** Dresses the body for this frame, once the head and vertebrae are in place. */
  update(dt: number, k: Bearing) {
    if (!this.head.visible) return this.fall(dt);
    const T = TIME.value,
      threat = Math.max(k.gape * 0.7, k.heat * 0.8, k.pull * 1.2, k.storm ? 1 : 0),
      sleek = k.mode === 'lunge' || k.mode === 'dive' || k.mode === 'under';
    this.marble.emissiveIntensity = lerp(0.95, 0.3, smooth(CFG.seaY - 30, CFG.seaY + 20, this.head.position.y));
    /* ---- heat and light along the body ---- */
    for (let i = 0; i < SEGS; i++) {
      const s = this.segs[i],
        y = s.position.y,
        r = this.runes[i],
        hot = (this.glaze[i] = y < CFG.lavaY + 2 && !(k.mode === 'roam') ? 1 : Math.max(0, this.glaze[i] - dt * 0.42)),
        wave = 0.78 + 0.32 * Math.sin(T * 2.6 - i * 0.55);
      let light = 0;
      for (let h = 0; h < 4; h++) {
        const near = Math.floor(i / 5.5) === h || k.free;
        if (this.collars[h].held) continue;
        // the wave of light that runs out from a broken collar
        const gone = this.surge[h] * 13 - Math.abs(i - HELD[h]);
        if (near && gone > 0) light = 1;
        light += 2.2 * Math.exp(-((gone - 1) ** 2) * 0.35);
      }
      // asleep it is only an ember; awake it runs like water
      const L = light * wave;
      r.tint.setRGB(0.16 + 0.55 * L, 0.2 + 2.3 * L, 0.24 + 2.15 * L);
      r.tint.toArray(s.data.aRune);
      // fire coming up from its chest shows between the scales before it leaves the mouth
      const fire = k.heat * Math.max(0, 1 - i / 7) * (0.7 + 0.3 * Math.sin(T * 14 + i * 1.3));
      if (k.free) s.data.aRune[1] += fire * 4;
      else {
        s.data.aRune[0] += fire * 5;
        s.data.aRune[1] += fire * 1.6;
      }
      s.data.aRune[0] += hot * hot * 7;
      s.data.aRune[1] += hot * hot * 1.7;
      s.data.aRune[2] += hot * hot * 0.1;
      // lava runs off it as it climbs out
      if (dt && hot > 0.25 && y > CFG.lavaY + 3 && Math.random() < hot * 0.16)
        this.fx.spark(s.position.x + rand(-3, 3), y - 2, s.position.z + rand(-3, 3), rand(-2, 2), rand(-4, 2), rand(-2, 2), rand(0.7, 1.3), rand(0.2, 0.42), 3.4, 1.2, 0.25, 26, 0.4);
    }
    for (let h = 0; h < 4; h++) this.surge[h] += dt;
    /* ---- face ---- */
    this.jaw.rotation.x = k.gape * 0.62;
    this.blink = this.blink < -0.12 ? rand(2, 6) : this.blink - dt;
    const lids = k.stunned ? 0.18 : k.winded ? 0.5 : this.blink < 0 ? 0.15 : 1,
      glare = 0.8 + 0.2 * Math.sin(T * 5) + k.hurt * 1.6 + k.heat;
    for (const e of this.eyes) {
      e.scale.y = dt ? damp(e.scale.y, lids, 22, dt) : lids;
      if (k.free) e.tint.setRGB(0.7, 2.8, 2.6);
      else e.tint.setRGB(1.25 * glare, 0.95 * glare, 2.5 * glare); // the void looking out: pink is only ever something to shoot
    }
    this.gold.visible = k.free;
    // it springs up into place as the Warden's collar comes off
    this.gold.scale.setScalar(clamp(this.goldUp.to(k.free && this.freeT > 0.7 ? 1 : 0, dt), 0.01, 1.4));
    this.jewel.visible = k.free;
    this.jewel.scale.setScalar(1.5 + Math.sin(T * 3) * 0.08);
    this.jewel.tint.setRGB(0.8, 3, 2.7);
    this.eyes[0].tint.toArray(this.head.data.aRune);
    for (let q = 0; q < 3; q++) this.head.data.aRune[q] *= 0.3;
    // the throat glows down into the jaw as the fire comes up
    this.jaw.data.aRune.set([this.head.data.aRune[0] + k.heat * (k.free ? 0.3 : 3), this.head.data.aRune[1] + k.heat * (k.free ? 2.4 : 1.1), this.head.data.aRune[2] + k.heat * (k.free ? 2.4 : 0.2)]);
    /* ---- feathers ---- */
    this.yoke(dt);
    this.crest(dt, T, k, threat, sleek);
    this.fly(dt, T, k, threat, sleek);
    this.walk(dt, T, k);
    this.hold(dt, T, k);
    this.fall(dt);
    this.laid = true;
  }
  /** What a feather is lit by: its body's own light, the wave from a breaking collar, and the heat it carries. */
  private tone(p: Prop, own: number, hot: number) {
    p.data.aRune[0] = 0.25 * own + hot * hot * 5;
    p.data.aRune[1] = 2.6 * own + hot * hot * 1.2;
    p.data.aRune[2] = 2.5 * own + hot * hot * 0.1;
  }
  /** The collar sits on the first of the neck, turned halfway to the head; its crystal stands up the way the head does, so it
      always shows over the brow from in front. */
  private yoke(dt: number) {
    const n = this.choker,
      H = this.head,
      N = this.segs[0];
    n.hub.position.copy(N.position).lerp(_a.set(0, 0, -4.9).applyQuaternion(H.quaternion).add(H.position), 0.3);
    n.hub.quaternion.copy(N.quaternion).slerp(H.quaternion, 0.45);
    n.spire.position.set(0, 4.4, 0).applyQuaternion(n.hub.quaternion).add(n.hub.position);
    n.spire.quaternion.copy(H.quaternion).multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), -0.2));
    this.nape.set(0, 5.6, 0).applyQuaternion(n.spire.quaternion).add(n.spire.position);
    this.freeT += dt;
    this.mane = dt ? damp(this.mane, n.held ? 1 : 0, 2.2, dt) : this.mane;
  }
  /** The ruff round its neck, the beard, the feathers down its spine and the fan of its tail. */
  private crest(dt: number, T: number, k: Bearing, threat: number, sleek: boolean) {
    const H = this.head,
      loose = !this.collars[0].held,
      limp = k.stunned || k.winded,
      pinned = this.choker.held,
      // clamped shut under the collar, whatever it does; and once that is off it never folds up again, only leans back with speed
      want = pinned ? 0.02 + 0.03 * threat : sleek ? 0.5 : 0.8 + 0.06 * Math.sin(T * 1.1) + threat * 0.2,
      open = this.flare.to(want, dt),
      X = V[0].set(1, 0, 0).applyQuaternion(H.quaternion),
      Y = V[1].set(0, 1, 0).applyQuaternion(H.quaternion),
      Z = V[2].set(0, 0, 1).applyQuaternion(H.quaternion),
      own = (h: number) => (this.collars[h].held ? 0.1 : 1 + 2.5 * Math.exp(-this.surge[h] * 1.3)) * (0.85 + 0.15 * Math.sin(T * 2)),
      glow0 = own(0) + threat * 0.4;
    // it grows from behind the collar while that is on, and comes forward round the face when it is off
    const back = V[3].copy(H.position).addScaledVector(Z, -3);
    if (this.mane > 0.01) {
      const n = this.choker.hub;
      back.lerp(_a.set(0, 0, -2.2).applyQuaternion(n.quaternion).add(n.position), this.mane);
      _qq.copy(H.quaternion).slerp(n.quaternion, this.mane);
      X.set(1, 0, 0).applyQuaternion(_qq);
      Y.set(0, 1, 0).applyQuaternion(_qq);
      Z.set(0, 0, 1).applyQuaternion(_qq);
    }
    const snug = 1 - this.mane * 0.22;
    for (const f of this.ruff) {
      const c = Math.cos(f.a),
        s = Math.sin(f.a),
        // set free, it unfolds from the top down both sides, each feather a little after the one before
        late = 0.25 + 0.8 * Math.abs(f.a - Math.PI / 2) / 2.15,
        out = pinned ? 0 : smooth(late, late + 0.7, this.freeT),
        // a ripple runs round it, and it shivers while it threatens
        psi = clamp(lerp(0.03, 1, pinned ? 1 : out) * (open * 1.32 + f.row * -0.16 + Math.sin(T * 2.1 + f.k * 0.8) * 0.05 + Math.sin(T * 31 + f.k * 2) * 0.012 * threat), -0.05, 1.45),
        long = (f.row ? 8.2 : 13.5) * lerp(0.7, 0.94 + 0.42 * Math.max(0, s), out),
        r = f.row ? 4.4 : 4.7;
      _n.copy(X).multiplyScalar(c).addScaledVector(Y, s); // outward
      _d.copy(back).addScaledVector(_n, r * snug).addScaledVector(Z, f.row * 1.1).addScaledVector(Y, 0.4);
      _z.copy(_n).multiplyScalar(Math.sin(psi)).addScaledVector(Z, -Math.cos(psi));
      _y.copy(_n).multiplyScalar(Math.cos(psi)).addScaledVector(Z, Math.sin(psi));
      const d = _a.copy(_z),
        u = _b.copy(_y);
      this.lay(f.p, _d, d, u, long, (f.row ? 1.25 : 1.5) * lerp(1.25, 0.95, this.mane));
      this.tone(f.p, glow0, this.glaze[0]);
    }
    X.set(1, 0, 0).applyQuaternion(H.quaternion);
    Y.set(0, 1, 0).applyQuaternion(H.quaternion);
    Z.set(0, 0, 1).applyQuaternion(H.quaternion);
    // the beard hangs from the jaw and trails behind it
    this.jaw.updateWorldMatrix(true, false);
    this.beard.forEach((p, i) => {
      const e = i - 2;
      _d.set(e * 0.42, -1.05, 6.6 - Math.abs(e) * 1.1).applyMatrix4(this.jaw.matrixWorld);
      _a.copy(Z).multiplyScalar(-0.75 - 0.2 * Math.sin(T * 1.7 + i)).addScaledVector(Y, -0.75 - (loose ? 0.2 : 0)).addScaledVector(X, e * 0.14 + Math.sin(T * 2.3 + i) * 0.06);
      this.lay(p, _d, _a, _b.copy(Z).multiplyScalar(-1).addScaledVector(Y, -0.4), 5.4 - Math.abs(e) * 1.1, 0.7);
      this.tone(p, glow0, this.glaze[0]);
    });
    // the crest down its back stands up when it is angry, and a wave runs along it
    const up = this.bristle.to(limp ? 0 : sleek ? 0.05 : 0.25 + threat * 0.6 + k.rage * 0.12, dt);
    this.spine.forEach((p, i) => {
      const s = this.segs[i],
        g = girth(i),
        h = Math.min(3, Math.floor(i / 5.5)),
        // each collar holds its own stretch of the crest down
        pitch = this.collars[h].held ? 0.12 + up * 0.2 : 0.42 + up * 0.7 + 0.1 * Math.sin(T * 3.2 - i * 0.5);
      _x.set(1, 0, 0).applyQuaternion(s.quaternion);
      _y.set(0, 1, 0).applyQuaternion(s.quaternion);
      _z.set(0, 0, 1).applyQuaternion(s.quaternion);
      _d.copy(s.position).addScaledVector(_y, 2.95 * g * depth(i)).addScaledVector(_z, 1.2);
      _a.copy(_z).multiplyScalar(-Math.cos(pitch)).addScaledVector(_y, Math.sin(pitch));
      _b.copy(_y).multiplyScalar(Math.cos(pitch)).addScaledVector(_z, Math.sin(pitch));
      this.lay(p, _d, _a, _b, (i < 5 ? 9.5 : 8.4) * g ** 0.6, 1.3 * g ** 0.5);
      this.tone(p, own(h), this.glaze[i]);
    });
    // the tail: a fan, bound shut until the last collar lets go of it
    const end = this.segs[SEGS - 1],
      f = this.tailOpen.to(this.collars[3].held ? 0.12 : sleek ? 0.3 : 1, dt);
    _x.set(1, 0, 0).applyQuaternion(end.quaternion);
    _y.set(0, 1, 0).applyQuaternion(end.quaternion);
    _z.set(0, 0, 1).applyQuaternion(end.quaternion);
    X.copy(_x);
    Y.copy(_y);
    Z.copy(_z);
    this.fan.forEach((p, i) => {
      const e = i - 4,
        a = e * 0.24 * f + Math.sin(T * 2.2 + i * 0.4) * 0.05 * f;
      _d.copy(end.position).addScaledVector(Z, -1.5).addScaledVector(Y, 0.05 * Math.abs(e));
      _a.copy(Z).multiplyScalar(-Math.cos(a)).addScaledVector(X, Math.sin(a)).addScaledVector(Y, 0.12 * Math.sin(T * 1.8));
      this.lay(p, _d, _a, Y, 21 - Math.abs(e) * 2.1, 1.9);
      this.tone(p, own(3), this.glaze[SEGS - 1]);
    });
  }
  /** The wings: folded along its back while a collar pins them, and after that what drives it along. It beats them a few
      times and then glides; every joint swings a little after the one before, and folds in on the way up. */
  private fly(dt: number, T: number, k: Bearing, threat: number, sleek: boolean) {
    const rear = k.mode === 'rear' || k.mode === 'rise' || k.top,
      limp = k.stunned || k.winded,
      // on foot they are carried half open over its back
      foot = rear ? 0 : k.grip;
    if ((this.workT -= dt) < 0) {
      this.work = this.work ? 0 : 1;
      this.workT = this.work ? rand(3.6, 5.6) : rand(2.2, 3.8);
    }
    const up = Math.max(0, k.flare),
      down = Math.max(0, -k.flare),
      work = this.effort.to(k.flare ? 0.05 : rear ? 0.34 + threat * 0.2 : limp ? 0.12 : sleek ? 0.05 : k.mode === 'exit' ? 1.05 : (this.work ? 0.85 : 0.1) * (1 - foot * 0.95), dt);
    this.beat += dt * (rear ? 1.7 : k.mode === 'exit' ? 4.2 : 1.7 + 1.7 * work);
    for (const w of this.wings) {
      const h = w.seg < 8 ? 1 : 2,
        bound = this.collars[h].held,
        strain = bound ? Math.max(0, Math.sin(T * 0.9 + w.seg)) ** 8 * Math.sin(T * 24) * 0.02 : 0,
        o = clamp(w.open.to(k.flare ? (bound ? 0.62 : 1.08) : bound ? 0.02 + threat * 0.04 : sleek ? 0.3 : limp ? 0.55 : 1 - 0.55 * foot, dt) + strain, 0, 1.12),
        // reared, the wings sweep up toward the head and stand either side of it
        lift = w.lift.to(k.flare ? up * 0.35 - down * 0.45 : bound ? 0 : sleek ? -0.35 : limp ? -0.4 : rear ? 0.42 + threat * 0.25 + (k.storm ? 0.25 : 0) : -0.15 * foot, dt),
        raise = w.raise.to(k.flare ? up * (k.top ? 1.25 : bound ? 1.05 : 0.8) - down * 0.75 : bound ? 0.75 : limp ? -0.3 : rear ? -0.12 : sleek ? 0.1 : 0.06 + 0.5 * foot, dt),
        amp = bound ? 0 : work,
        s = this.segs[w.seg],
        g = girth(w.seg);
      _x.set(1, 0, 0).applyQuaternion(s.quaternion);
      _y.set(0, 1, 0).applyQuaternion(s.quaternion);
      _z.set(0, 0, 1).applyQuaternion(s.quaternion);
      const X = V[0].copy(_x).multiplyScalar(w.side),
        Y = V[1].copy(_y),
        Z = V[2].copy(_z),
        big = w.bones[0] + w.bones[1] + w.bones[2],
        ends = this.reach;
      ends[0].copy(s.position).addScaledVector(X, 2.2 * g).addScaledVector(Y, 1.9 * g);
      for (let j = 0; j < 3; j++) {
        const J = JOINTS[j],
          at = this.beat - w.late - J.lag,
          // it folds in as it comes up and opens to push down
          fold = clamp(1 - o + amp * Math.max(0, Math.cos(at)) * [0.06, 0.2, 0.34][j], 0, 1.05);
        this.plan[j] = lerp(J.open + lift * (1 - j * 0.25), J.shut, fold);
        this.rise[j] = J.high * o + raise * (bound ? 1 : 1 + j * 0.2) + amp * J.swing * Math.sin(at);
        const a = this.plan[j],
          e = this.rise[j];
        ends[j + 1]
          .copy(ends[j])
          .addScaledVector(X, Math.cos(a) * Math.cos(e) * w.bones[j])
          .addScaledVector(Y, Math.cos(a) * Math.sin(e) * w.bones[j])
          .addScaledVector(Z, Math.sin(a) * w.bones[j]);
      }
      const own = (bound ? 0.1 : 1 + 2.5 * Math.exp(-this.surge[h] * 1.3)) * (0.85 + 0.15 * Math.sin(T * 2 - w.seg)),
        hot = this.glaze[w.seg + 1],
        size = (big / 25) ** 0.7;
      w.arms.forEach((p, j) => {
        V[6].subVectors(ends[j + 1], ends[j]);
        this.lay(p, ends[j], V[6], Y, w.bones[j] * 1.04, size * [1.5, 1.2, 0.85][j]);
        this.tone(p, own, hot);
      });
      const tip = this.plan[2];
      for (const f of w.feathers) {
        // where on the arm it grows, and how high the arm is held just there, eased from bone to bone
        const far = f.u * big,
          j = far < w.bones[0] ? 0 : far < w.bones[0] + w.bones[1] ? 1 : 2,
          v = (far - (j > 0 ? w.bones[0] : 0) - (j > 1 ? w.bones[1] : 0)) / w.bones[j],
          q = v < 0.5 ? Math.max(0, j - 1) : Math.min(2, j + 1),
          high = lerp(this.rise[j], this.rise[q], Math.abs(v - 0.5)),
          // the air bends it the other way from the stroke, most at the tip
          drag = -amp * Math.cos(this.beat - w.late - 0.5 - f.u * 1.1) * 0.34 * f.u,
          e = high + drag + (f.row ? 0.03 : 0),
          // straight back by the body, fanned round to straight out at the hand
          a = lerp(-1.52, lerp(-1.5, tip + 0.16, smooth(0.36, 1.02, f.u) ** 0.9), Math.min(1, o)) + Math.sin(T * 2.3 - f.u * 4) * 0.02,
          len = lerp(w.from, w.to, smooth(0, 0.86, f.u)) * f.long * (f.row ? 1 : 1 - 0.16 * smooth(0.9, 1, f.u));
        V[5].copy(ends[j]).lerp(ends[j + 1], v);
        V[7].copy(X).multiplyScalar(Math.cos(e)).addScaledVector(Y, Math.sin(e));
        // the face of the wing, leaning a little more for each feather so they lie one over the next
        V[4].copy(Y).multiplyScalar(Math.cos(e)).addScaledVector(X, -Math.sin(e));
        V[6].copy(V[7]).multiplyScalar(Math.cos(a)).addScaledVector(Z, Math.sin(a));
        V[5].addScaledVector(V[4], size * (f.row * 0.55 + f.u * 0.3));
        V[4].addScaledVector(V[7], 0.14);
        // light, or torn air, streams off the tips when it moves fast
        if (dt && !bound && f.u === 1 && !f.row && (k.mode === 'exit' || k.mode === 'roam' || k.mode === 'lunge') && Math.random() < 0.6) {
          V[3].copy(V[5]).addScaledVector(V[6], len);
          this.fx.spark(V[3].x, V[3].y, V[3].z, -Z.x * 4, -Z.y * 4, -Z.z * 4, k.mode === 'roam' ? 1.6 : 0.8, big > 15 ? 0.34 : 0.22, 0.6, 2.7, 2.4, 0, 0.4);
        }
        this.lay(f.p, V[5], V[6], V[4], len, size * (f.row ? 1.5 : lerp(1.75, 1.45, f.u)));
        this.tone(f.p, own, hot);
      }
    }
  }
  private readonly reach = Array.from({ length: 4 }, () => new THREE.Vector3());
  private readonly plan = [0, 0, 0];
  private readonly rise = [0, 0, 0];
  /** The legs. In the air they reach and push in turn, as if it swam or ran on the wind; reared, the claws come up at you; and
      on rock each foot stays where it was put down until the body has gone past it, and then steps forward to a new hold. */
  private walk(dt: number, T: number, k: Bearing) {
    const rear = k.mode === 'rear' || k.mode === 'rise',
      limp = k.stunned || k.winded;
    this.legs.forEach((l, n) => {
      const S = STANCE[l.fore ? 'fore' : 'hind'],
        s = this.segs[l.seg],
        g = girth(l.seg),
        step = 0.5 + 0.5 * Math.sin(T * 1.5 + (l.side > 0 ? 0 : 2.6) + (l.fore ? 0 : 2)),
        A = limp ? S.limp : k.reach ? S.land : k.mode === 'lunge' ? S.reach : rear ? S.rear : k.mode === 'dive' || k.mode === 'under' ? S.tuck : S.reach,
        B = limp || k.reach || k.mode === 'lunge' || rear || k.mode === 'dive' || k.mode === 'under' ? A : S.push,
        W = l.way.map((w, q) => w.to(lerp(A[q], B[q], step) + (rear ? Math.sin(T * 1.3 + n * 1.9 + q) * 0.12 + (q === 5 || q === 2 ? k.pull * 0.6 : 0) : 0), dt));
      _x.set(l.side, 0, 0).applyQuaternion(s.quaternion);
      _y.set(0, 1, 0).applyQuaternion(s.quaternion);
      _z.set(0, 0, 1).applyQuaternion(s.quaternion);
      const X = V[0].copy(_x),
        Y = V[1].copy(_y),
        Z = V[2].copy(_z),
        at = V[3].copy(s.position).addScaledVector(X, 2.1 * g).addScaledVector(Y, -1.5 * g),
        long = [9 * l.size, 7.6 * l.size, 11 * l.size];
      this.tread(l, n, at, X, Y, Z, dt, k);
      l.parts.forEach((p, j) => {
        const d = V[4].copy(X).multiplyScalar(W[j * 3]).addScaledVector(Y, W[j * 3 + 1]).addScaledVector(Z, W[j * 3 + 2]).normalize();
        if (l.on > 0.01) d.lerp(l.set[j], l.on).normalize();
        // no part of a leg goes through rock, whether it has a hold on it or not: it folds up against it instead
        const keep = [1.6, 1.3, -1.3][j] * l.size;
        for (let i = 0; i < 2; i++) {
          const off = this.rock(V[5].copy(at).addScaledVector(d, long[j]), V[6]);
          if (off < keep) d.addScaledVector(V[6], Math.min(1.5, (keep - off) / long[j])).normalize();
        }
        // the front of a leg faces forward and up
        V[5].copy(Z).multiplyScalar(j === 2 ? 0.3 : 1).addScaledVector(Y, j === 2 ? 1 : 0.4).addScaledVector(X, 0.2);
        if (j === 2 && l.on > 0.01) V[5].lerp(l.out, l.on);
        this.lay(p, at, d, V[5], long[j], l.size * [1.45, 1.4, 1.25][j]);
        this.tone(p, 0.12, this.glaze[l.seg]);
        at.addScaledVector(d, long[j] * 0.97);
      });
    });
  }
  /** Finds a foot its hold on the rock, and bends the leg to reach it. */
  private tread(l: Leg, n: number, hip: THREE.Vector3, X: THREE.Vector3, Y: THREE.Vector3, Z: THREE.Vector3, dt: number, k: Bearing) {
    const a = 8.7 * l.size,
      b = 7.4 * l.size,
      far = (a + b) * 0.97,
      hold = (lead: number, out: THREE.Vector3) => {
        // the place on the rock nearest to where the foot would like to be
        out.copy(hip).addScaledVector(X, 5.5 * l.size).addScaledVector(Y, -6 * l.size).addScaledVector(Z, lead);
        for (let i = 0; i < 2; i++) out.addScaledVector(l.out, -this.rock(out, l.out));
        return out.addScaledVector(l.out, 1.7 * l.size).distanceTo(hip) < far * 1.12;
      };
    let near = false;
    if (k.grip > 0.25) {
      if (l.air >= 1) {
        near = l.foot.distanceTo(hip) < far * 1.25;
        const behind = V[6].subVectors(l.foot, hip).dot(Z),
          // one foot of a pair at a time, and the pairs in turn, unless it would be dragged
          busy = this.legs[n ^ 1].air < 1 || this.legs[(n + 2) % 4].air < 0.5;
        if (l.on < 0.05 || behind < -STRIDE * 0.95 || ((behind < -STRIDE / 2 || l.foot.distanceTo(hip) > far) && !busy)) {
          l.air = 0;
          l.from.copy(l.on < 0.05 ? hip : l.foot);
        }
      }
      if (l.air < 1) {
        l.air = Math.min(1, l.air + dt / 0.27);
        near = hold(STRIDE / 2, V[6]);
        const e = l.air * l.air * (3 - 2 * l.air);
        l.foot.copy(l.from).lerp(V[6], e).addScaledVector(l.out, Math.sin(l.air * Math.PI) * 3.4 * l.size);
        if (l.air >= 1 && near && dt)
          for (let i = 0; i < 2; i++) this.fx.puff(l.foot.x, l.foot.y, l.foot.z, rand(-3, 3) + l.out.x * 4, rand(1, 4), rand(-3, 3) + l.out.z * 4, rand(0.4, 0.8), rand(1, 1.9), 0.3, 0.17, 0.12);
      }
    }
    l.on = dt ? damp(l.on, near ? k.grip : 0, near ? 14 : 7, dt) : 0;
    if (l.on < 0.01) return;
    // two bones: the elbow goes out and back, the knee out and forward
    const d = V[6].subVectors(l.foot, hip),
      r = clamp(d.length(), Math.abs(a - b) + 0.5, far);
    d.normalize();
    const c = clamp((a * a + r * r - b * b) / (2 * a * r), -1, 1),
      pole = V[7].copy(Z).multiplyScalar(l.fore ? -0.75 : 0.8).addScaledVector(X, 0.7).addScaledVector(Y, 0.7);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    l.set[0].copy(d).multiplyScalar(c).addScaledVector(pole, Math.sqrt(1 - c * c));
    l.set[1].copy(d).multiplyScalar(r).addScaledVector(l.set[0], -a).normalize();
    // the paw lies along the rock with its claws dug in, bent over an edge if there is one; as the foot swings, it hangs
    const down = l.air < 1 ? Math.sin(l.air * Math.PI) : 0,
      paw = V[6].copy(Z).addScaledVector(X, 0.25).addScaledVector(l.out, -Z.dot(l.out) - 0.2 - 0.8 * down).normalize(),
      long = 11 * l.size;
    if (down < 0.5)
      for (let i = 0; i < 3; i++) {
        const tip = V[7].copy(l.foot).addScaledVector(paw, long),
          off = this.rock(tip, V[5]) + 0.9 * l.size;
        paw.addScaledVector(V[5], (-clamp(off, -6, 14) / long) * (1 - 2 * down)).normalize();
      }
    l.set[2].lerp(paw, l.on < 0.05 ? 1 : 1 - Math.exp(-16 * dt)).normalize();
  }
  /** The collars that hold it, and their chains. */
  private hold(dt: number, T: number, k: Bearing) {
    const pulse = 0.78 + 0.22 * Math.sin(T * 5);
    this.collars.forEach((c, i) => {
      if (!c.held) return;
      const s = this.segs[HELD[i]];
      c.hit = damp(c.hit, 0, 9, dt);
      c.hub.position.copy(s.position);
      c.hub.quaternion.copy(s.quaternion);
      c.hub.scale.set(1, depth(HELD[i]), 1).multiplyScalar(girth(HELD[i]) * (1.06 + c.hit * 0.05));
      const P = pulse + c.hit * 1.8;
      for (const g of c.gems) {
        g.p.tint.setRGB(2.3 * P, 0.28 * P, 0.95 * P);
        g.p.scale.setScalar(g.size * (1 + c.hit * 0.15));
      }
    });
    const n = this.choker;
    if (n.held) {
      const P = pulse + k.hurt * 1.6 + k.heat * 0.6 + Math.max(0, k.pull);
      n.gems.forEach((g, i) => {
        g.tint.setRGB(2.3 * P, 0.28 * P, 0.95 * P);
        const [, , wide, tall] = SPIRE[i],
          e = 1 + k.hurt * 0.1;
        g.scale.set(wide * e, tall * e, wide * e);
      });
    }
    for (const r of this.ropes) this.swing(r, dt);
  }
  /** Where a hook is now, or null if what it was fixed to has gone. */
  private hook(h: Hook, out: THREE.Vector3) {
    const c = h.on > 3 ? this.choker : this.collars[h.on];
    return c.held ? out.copy(h.at).multiplyScalar(c.hub.scale.x).applyQuaternion(c.hub.quaternion).add(c.hub.position) : null;
  }
  /** One chain, for one frame. Its points fall and drift on their own; then each is pulled back to a link's length from the
      next, pushed out of the body, and the ends are put back on their hooks. All its swing and whip comes out of that. */
  private swing(r: Rope, dt: number) {
    if (r.gone > 4) return;
    const n = r.links.length,
      P = r.pts;
    let a = this.hook(r.a, V[0]),
      b = this.hook(r.b, V[1]);
    // a chain that has lost either end lets go of the other as well: none of them ever trails loose
    if (!a || !b || r.gone >= 0) {
      a = b = null;
      r.gone = Math.max(0, r.gone) + dt;
      if (r.gone > 4) {
        for (const p of r.links) p.visible = false;
        return;
      }
    }
    if (!this.laid || (a && P[0].distanceToSquared(a) > 1600)) {
      // starting out, or carried off somewhere in one go
      for (let i = 0; i <= n; i++) {
        P[i].copy(a ?? b ?? P[i]);
        if (a && b) P[i].lerp(b, i / n);
        P[i].y -= Math.sin((i / n) * Math.PI) * 6;
        r.was[i].copy(P[i]);
      }
    } else if (dt) {
      for (let i = 0; i <= n; i++) {
        _a.copy(P[i]).sub(r.was[i]).multiplyScalar(1 - 0.55 * dt).clampLength(0, 1.9);
        r.was[i].copy(P[i]);
        P[i].add(_a);
        P[i].y -= 34 * dt * dt;
      }
      for (let pass = 0; pass < 7; pass++) {
        if (a) P[0].copy(a);
        if (b) P[n].copy(b);
        for (let i = 0; i < n; i++) {
          _a.subVectors(P[i + 1], P[i]);
          const d = _a.length() || 1;
          if (d < LINK * 0.8 && pass < 6) continue; // slack folds up
          const e = (d - LINK) / d,
            w0 = i === 0 && a ? 0 : 1,
            w1 = i === n - 1 && b ? 0 : 1,
            w = w0 + w1 || 1;
          P[i].addScaledVector(_a, (e * w0) / w);
          P[i + 1].addScaledVector(_a, (-e * w1) / w);
        }
        if (pass % 3 !== 1 || r.gone >= 0) continue;
        for (let i = 1; i < n; i++) {
          // it lies on the body rather than passing through it
          const near = lerp(r.lo, r.hi, i / n);
          for (let j = Math.max(0, Math.floor(near) - 1); j <= Math.min(SEGS - 1, Math.floor(near) + 2); j++) {
            const g = 3.9 * girth(j) + 0.6;
            _a.subVectors(P[i], this.segs[j].position);
            const d = _a.length();
            if (d < g && d > 0.01) P[i].addScaledVector(_a, (g - d) / d);
          }
        }
      }
    }
    if (a) P[0].copy(a);
    if (b) P[n].copy(b);
    for (let i = 0; i < n; i++) {
      V[2].addVectors(P[i], P[i + 1]).multiplyScalar(0.5);
      V[3].subVectors(P[i + 1], P[i]);
      this.turnLink(r.links[i], V[2], V[3], V[4].set(0.35, 0.15, 1), i % 2 === 1);
    }
  }
  private turnLink(p: Prop, at: THREE.Vector3, d: THREE.Vector3, up: THREE.Vector3, quarter: boolean) {
    this.lay(p, at, d, up, 10 * LINK_SIZE, LINK_SIZE);
    if (quarter) p.quaternion.multiply(_q.set(0, 0, Math.SQRT1_2, Math.SQRT1_2));
    p.data.aRune.fill(0);
  }
  /** Broken stone on its way down. */
  private fall(dt: number) {
    for (const b of this.bits) {
      b.t += dt;
      b.v.y -= 30 * dt;
      b.v.multiplyScalar(1 - 0.25 * dt);
      b.p.position.addScaledVector(b.v, dt);
      b.p.quaternion.premultiply(_q.setFromAxisAngle(b.axis, b.spin * dt));
      b.p.data.aRune?.fill(0);
      if (b.p.position.y < CFG.lavaY - 1 || b.t > 5) {
        if (b.t <= 5 && Math.random() < 0.5)
          for (let i = 0; i < 4; i++) this.fx.spark(b.p.position.x, CFG.lavaY + 1, b.p.position.z, rand(-6, 6), rand(8, 20), rand(-6, 6), rand(0.4, 0.8), rand(0.14, 0.3), 3.4, 1.3, 0.3, 26, 0.8);
        b.p.visible = false;
      }
    }
    if (this.bits.length) this.bits = this.bits.filter(b => b.p.visible);
  }
}
/** Scratch for the wings and chains, which need more at once than the shared ones above. */
const V = Array.from({ length: 8 }, () => new THREE.Vector3());
