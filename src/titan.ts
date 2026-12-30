/* SKYHENGE GUARDIANS / titan.ts
   The house style of the Void Titan, and the shapes that everything of its is carved from: the
   Titan itself (warden.ts), the enemies that serve it (foes.ts, the sentinels in entities.ts) and its crystals.
     void    a dark full of stars, edged in cold violet light. It is what wears the armour: there is nobody inside. It is also
             the Titan's cloak, and what is shut in the heart of every crystal
     stone   near-black violet, in plates with a broad gold bevel
     gold    its regalia: masks, crowns, bands and claws
     pink    light from inside, and always the place to shoot
   Its signs are the mask, the crown of horns and the broken wheel: something of its always has one of them. Only the Titan
   itself has hands.
   Everything here faces +z. Hands point their fingers up +y with the palm toward +z. */
import * as THREE from 'three';
import { TAU, lerp, seeded } from './config';
import { GL_NOISE, SURFACE, TIME } from './textures';
import { GeoBatch, M, box, cyl, loft } from './world';
import { layerOf } from './hulls';
import { BOW } from './smooth';
import type { Section } from './types';

export const REGALIA = {
  /** Its stone, from the hollows to the plates that catch the light. */
  deep: 0x171026,
  stone: 0x2c2148,
  plate: 0x4a3a72,
  lit: 0x6a559e,
  /** Its light. Hot pink means shoot here. */
  pink: [2.3, 0.28, 0.95] as const,
};
const GOLD = { gold: 1, jitter: 0.1 };
const _k = new THREE.Color();
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const oct = () => new THREE.OctahedronGeometry(1, 0);

/** A batch whose parts can be marked as solid gold. */
export function carving(seed: number, scale = SURFACE.obsidian.scale) {
  const b = new GeoBatch(seeded(seed), scale);
  b.patina = true;
  b.hide = layerOf('glass');
  b.round = BOW;
  return b;
}
type Outline = readonly (readonly [x: number, y: number])[];
/** Draws an outline's gentle corners as a curve, by bowing out the edges between them. A corner that turns more than this many
    degrees is a point, and stays one. Each new edge remembers which old one it came from. */
const POINT = 55;
function curved(line: Outline) {
  const n = line.length,
    way = line.map(([x, y], i) => Math.atan2(line[(i + 1) % n][1] - y, line[(i + 1) % n][0] - x)), // of the edge that starts here
    turn = way.map((w, i) => {
      const d = w - way[(i + n - 1) % n];
      return Math.atan2(Math.sin(d), Math.cos(d));
    }),
    soft = turn.map(t => (Math.abs(t) < (POINT * Math.PI) / 180 ? t / 2 : 0)),
    out: [x: number, y: number, edge: number][] = [];
  line.forEach(([x, y], i) => {
    const j = (i + 1) % n,
      [u, v] = line[j],
      bow = (soft[i] + soft[j]) / 8; // as a part of the edge's length
    out.push([x, y, i]);
    if (Math.abs(bow) > BOW) out.push([(x + u) / 2 + (v - y) * bow, (y + v) / 2 - (u - x) * bow, i]);
  });
  return out;
}
/** A stone plate with a gold bevel all round: the outline runs anticlockwise, seen from the front. `bend` can curve it. */
export function plate(
  b: GeoBatch,
  line: Outline,
  mat: THREE.Matrix4 | null,
  { deep = 0.3, rim = 0.16, colour = REGALIA.stone, gold = 1, bend = null as ((v: THREE.Vector3) => void) | null } = {},
) {
  const outline = curved(line),
    tone = line.map(() => 0.9 + 0.2 * b.rng()),
    n = outline.length,
    cx = outline.reduce((s, p) => s + p[0], 0) / n,
    cy = outline.reduce((s, p) => s + p[1], 0) / n,
    put = (x: number, y: number, z: number) => {
      const v = V(x, y, z);
      if (bend) bend(v);
      return mat ? v.applyMatrix4(mat) : v;
    },
    inset = outline.map(([x, y]) => {
      const L = Math.hypot(x - cx, y - cy) || 1,
        k = Math.max(0, 1 - (rim * 1.4) / L);
      return put(cx + (x - cx) * k, cy + (y - cy) * k, deep);
    }),
    edge = outline.map(([x, y]) => put(x, y, deep * 0.45)),
    back = outline.map(([x, y]) => put(cx + (x - cx) * 0.96, cy + (y - cy) * 0.96, -deep * 0.5)),
    mid = put(cx, cy, deep * 1.25),
    rear = put(cx, cy, -deep * 0.5),
    face = new THREE.Color(colour),
    dark = new THREE.Color(REGALIA.deep),
    bevel = gold ? new THREE.Color(0xffffff) : face;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    b.tri(mid, inset[i], inset[j], _k.copy(face).multiplyScalar(tone[outline[i][2]]));
    b.tri(inset[i], edge[i], edge[j], bevel, gold);
    b.tri(inset[i], edge[j], inset[j], bevel, gold);
    b.tri(edge[i], back[i], back[j], dark);
    b.tri(edge[i], back[j], edge[j], dark);
    b.tri(rear, back[j], back[i], dark);
  }
}
/** A flat curved bar round the z axis, from angle a0 to a1, coming to a point at both ends when `taper` is 1. */
export function arc(
  b: GeoBatch,
  R: number,
  w: number,
  d: number,
  a0: number,
  a1: number,
  colour: number,
  { gold = 0, taper = 1, mat = null as THREE.Matrix4 | null, n = 10 } = {},
) {
  const c = new THREE.Color(colour),
    ring = (i: number) => {
      const u = i / n,
        a = lerp(a0, a1, u),
        k = lerp(1, Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, u))) ** 0.7, taper),
        r = [R - w * 0.35 * k, R + w * 0.1 * k, R + w * 0.65 * k];
      return [V(r[0], 0, 0), V(r[1], 0, d * k), V(r[2], 0, 0), V(r[1], 0, -d * k)].map(p => {
        const q = V(Math.cos(a) * p.x, Math.sin(a) * p.x, p.z);
        return mat ? q.applyMatrix4(mat) : q;
      });
    };
  let p = ring(0);
  for (let i = 1; i <= n; i++) {
    const q = ring(i);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      _k.copy(c).multiplyScalar(0.9 + 0.2 * b.rng());
      b.tri(p[k], q[k], p[j], _k, gold);
      b.tri(q[k], q[j], p[j], _k, gold);
    }
    p = q;
  }
}

/* ---------------------------------------------------------------------
   THE MASK
   --------------------------------------------------------------------- */
/** One half of its face, brow to beard. The other half is the mirror image. */
const FACE = {
  t0: [0, 1.42, 0.55],
  t1: [0.52, 1.34, 0.42],
  t2: [1.0, 1.12, -0.1],
  b0: [0, 0.62, 1.0],
  b1: [0.24, 0.46, 0.98],
  b2: [0.92, 0.86, 0.5],
  e0: [0.2, 0.34, 0.72],
  e1: [0.86, 0.68, 0.34],
  l0: [0.24, 0.16, 0.74],
  l1: [0.84, 0.36, 0.4],
  n0: [0, -0.24, 1.32],
  n1: [0.19, -0.26, 0.86],
  c0: [0.62, -0.02, 0.72],
  c1: [1.02, 0.2, 0.02],
  j0: [0.8, -0.78, 0.2],
  u0: [0, -0.5, 0.98],
  u1: [0.4, -0.56, 0.7],
} as const;
type Point = keyof typeof FACE;
const MASK: readonly (readonly [Point, Point, Point])[] = [
  ['t0', 'b0', 't1'], ['b0', 'b1', 't1'], ['t1', 'b1', 'b2'], ['t1', 'b2', 't2'], // brow
  ['b1', 'e0', 'b2'], ['e0', 'e1', 'b2'], // the brow's underside
  ['b2', 'c1', 't2'], ['b2', 'e1', 'l1'], ['b2', 'l1', 'c1'], // temple
  ['b0', 'n0', 'b1'], ['b1', 'n0', 'n1'], ['b1', 'n1', 'l0'], ['b1', 'l0', 'e0'], // nose
  ['l0', 'c0', 'l1'], ['l0', 'n1', 'c0'], ['l1', 'c0', 'c1'], // cheek
  ['c0', 'j0', 'c1'], ['n1', 'u1', 'c0'], ['c0', 'u1', 'j0'],
  ['n0', 'u0', 'n1'], ['n1', 'u0', 'u1'],
];
/** The triangles above that have broken off one side of the Titan's own mask. */
const SHARDS = [2, 3, 6, 8];
const at = (p: readonly number[], s: number, m: THREE.Matrix4) => V(p[0] * s, p[1], p[2]).applyMatrix4(m);
/** A face is one worked piece of metal, so only its hardest folds stay cut. */
const FLESH = 80;
/** Its face, from the brow to the upper lip, in gold. About 2 across. */
export function mask(b: GeoBatch, m: THREE.Matrix4, broken = false) {
  const c = new THREE.Color(0xffffff),
    gold = 1,
    was = b.crisp;
  b.crisp = FLESH;
  for (const s of [1, -1])
    for (const [n, [p, q, r]] of MASK.entries()) {
      const A = at(FACE[p], s, m),
        B = at(FACE[q], s, m),
        C = at(FACE[r], s, m);
      if (broken && s < 0 && SHARDS.includes(n)) {
        // this piece has come away and hangs beside the hole it left
        const mid = A.clone().add(B).add(C).divideScalar(3),
          far = mid.clone().sub(V(0, 0.3, -0.4).applyMatrix4(m)).multiplyScalar(0.32 + (n % 3) * 0.1);
        for (const v of [A, B, C]) v.lerp(mid, 0.28).add(far);
        const back = [A, C, B].map(v => v.clone().addScaledVector(far, -0.12));
        b.tri(back[0], back[2], back[1], new THREE.Color(REGALIA.stone));
      }
      if (s > 0) b.tri(A, B, C, c, gold);
      else b.tri(A, C, B, c, gold);
    }
  // inlay: a dark tear down each cheek, a ridge of stone up the brow
  const ink = new THREE.Color(REGALIA.deep);
  for (const s of broken ? [1] : [1, -1]) {
    const q = [[0.44, 0.13, 0.76], [0.64, 0.1, 0.74], [0.5, -0.74, 0.62]].map(p => at(p, s, m)),
      r = [[0.3, 0.72, 1.0], [0.88, 1.02, 0.42], [0.62, 1.22, 0.52]].map(p => at(p, s, m));
    for (const t of [q, r]) s > 0 ? b.tri(t[0], t[2], t[1], ink) : b.tri(t[0], t[1], t[2], ink);
    if (s > 0) b.tri(r[0], r[1], r[2], ink);
    else b.tri(r[0], r[2], r[1], ink);
  }
  b.crisp = was;
}
/** Its jaw and long plaited beard, hung from (0, -0.45, 0.2) so that it can drop open. */
export function jaw(b: GeoBatch, m: THREE.Matrix4, metal = 1, colour = 0xffffff) {
  const was = b.crisp;
  b.crisp = FLESH;
  const c = new THREE.Color(colour),
    dark = new THREE.Color(REGALIA.stone),
    P = {
      a: [0, -0.62, 0.94], b: [0.38, -0.66, 0.72], c: [0.78, -0.72, 0.16], d: [0, -1.02, 1.04], e: [0.36, -1.12, 0.7],
      f: [0.6, -1.22, 0.14], g: [0, -1.3, 0.94], h: [0.26, -1.5, 0.56], i: [0, -2.35, 0.78], j: [0, -1.5, 0.2],
    } as const,
    T: readonly (readonly [keyof typeof P, keyof typeof P, keyof typeof P])[] = [
      ['a', 'd', 'b'], ['b', 'd', 'e'], ['b', 'e', 'c'], ['c', 'e', 'f'], ['d', 'g', 'e'], ['e', 'g', 'h'], ['e', 'h', 'f'], ['g', 'i', 'h'], ['h', 'i', 'j'], ['f', 'h', 'j'],
    ];
  for (const s of [1, -1])
    for (const [p, q, r] of T) {
      const A = at(P[p], s, m),
        B = at(P[q], s, m),
        C = at(P[r], s, m),
        gold = r === 'j' ? 0 : metal,
        k = r === 'j' ? dark : c;
      if (s > 0) b.tri(A, B, C, k, gold);
      else b.tri(A, C, B, k, gold);
    }
  b.crisp = was;
}
/** The light behind the mask: two slits for eyes, and the mouth when `mouth` is set. */
export function gaze(u: GeoBatch, m: THREE.Matrix4, mouth = false) {
  const c = new THREE.Color(0xffffff);
  for (const s of [1, -1]) {
    const q = [FACE.e0, FACE.l0, FACE.l1, FACE.e1].map(p => at([p[0], p[1], p[2] - 0.02], s, m));
    if (s < 0) q.reverse();
    u.tri(q[0], q[1], q[2], c);
    u.tri(q[0], q[2], q[3], c);
  }
  u.add(oct(), m.clone().multiply(M(0, 1.02, 0.8, -0.35, 0, 0, 0.1, 0.27, 0.08)), 0xffffff); // and the sign on its brow
  if (mouth) u.add(box(0.72, 0.62, 0.5), m.clone().multiply(M(0, -0.74, 0.24)), 0xffffff);
}
/** Spires standing round the brow, tallest in the middle, from a gold band. */
export function crown(b: GeoBatch, m: THREE.Matrix4, count = 7, tall = 2.6, sweep = 1.25) {
  for (let i = 0; i < count; i++) {
    const k = (i / (count - 1)) * 2 - 1,
      a = k * sweep,
      h = tall * (1 - 0.62 * Math.abs(k)) * (i % 2 === (count >> 1) % 2 ? 1 : 0.72),
      at = m.clone().multiply(M(Math.sin(a) * 1.02, 1.25 - Math.abs(k) * 0.1, Math.cos(a) * 0.72 - 0.35, -0.12 * Math.cos(a), a, -k * 0.42));
    b.add(new THREE.ConeGeometry(0.21, h, 4), at.clone().multiply(M(0, h * 0.5, 0, 0, Math.PI / 4)), 0xffffff, GOLD);
    b.add(oct(), at.clone().multiply(M(0, 0.05, 0.1, 0, 0, 0, 0.2, 0.3, 0.2)), REGALIA.plate, { jitter: 0.2 });
  }
}

/* ---------------------------------------------------------------------
   THE GRIP
   --------------------------------------------------------------------- */
const tube = (b: GeoBatch, s: readonly Section[], m: THREE.Matrix4, colour: number, n = 6) =>
  loft(b, s, n, (c, _i, j) => c.setHex(colour).multiplyScalar(j % 2 ? 1.12 : 0.9), m.clone().multiply(M(0, 0, 0, -Math.PI / 2)));
/** One bone of a finger, from its joint at the origin up to y = 1, with a gold band over the knuckle. */
export function bone(b: GeoBatch, m: THREE.Matrix4, w = 0.4, len = 1) {
  tube(b, [{ z: 0.02 * len, w: w * 0.8, h: w * 0.8 }, { z: 0.2 * len, w, h: w }, { z: 0.72 * len, w: w * 0.82, h: w * 0.86 }, { z: 0.96 * len, w: w * 0.6, h: w * 0.64 }], m, REGALIA.stone);
  b.add(cyl(w * 1.1, w * 1.14, len * 0.17, 6), m.clone().multiply(M(0, len * 0.24, 0, 0, Math.PI / 6)), 0xffffff, GOLD);
  plate(b, [[-w * 0.62, 0], [w * 0.62, 0], [w * 0.5, len * 0.42], [0, len * 0.55], [-w * 0.5, len * 0.42]], m.clone().multiply(M(0, len * 0.34, -w * 0.82, 0.08, Math.PI)), { deep: 0.1, rim: 0.05, colour: REGALIA.plate, gold: 0 });
}
/** The last bone, which ends in a gold claw. */
export function claw(b: GeoBatch, m: THREE.Matrix4, w = 0.36, len = 1.1) {
  tube(b, [{ z: 0, w: w * 0.75, h: w * 0.75 }, { z: 0.18 * len, w, h: w }, { z: 0.55 * len, w: w * 0.84, h: w * 0.84 }], m, REGALIA.stone);
  tube(b, [{ z: 0.44 * len, w: w * 0.98, h: w * 0.98 }, { z: 0.56 * len, w: w * 0.94, h: w * 0.94 }, { z: 1.3 * len, w: 0.02, h: 0.02, y: -w * 0.5 }], m, 0xffffff);
  goldLast(b, 6 * 2 * 2 + 12);
}
/** Marks the last `n` triangles added to a batch as gold. */
function goldLast(b: GeoBatch, n: number) {
  b.gold.fill(1, b.gold.length - n * 3);
}
/** The palm, from the wrist's cuff to the knuckles. `seal` takes the glowing sign on the back of the hand. */
export function palm(b: GeoBatch, seal: GeoBatch | null, m: THREE.Matrix4) {
  tube(b, [{ z: -1.7, w: 1.05, h: 0.75 }, { z: -0.9, w: 1.45, h: 0.72 }, { z: 0.7, w: 1.72, h: 0.62 }, { z: 1.35, w: 1.6, h: 0.5 }], m, REGALIA.stone, 8);
  // the back of the hand: one great plate, and a boss over each knuckle
  plate(b, [[-1.35, -1.3], [1.35, -1.3], [1.6, 0.6], [0.7, 1.25], [-0.7, 1.25], [-1.6, 0.6]], m.clone().multiply(M(0, 0, -0.62, 0, Math.PI)), { deep: 0.32, rim: 0.2, colour: REGALIA.plate });
  for (let i = 0; i < 4; i++) b.add(oct(), m.clone().multiply(M((i - 1.5) * 0.82, 1.35, -0.42, 0, 0, 0, 0.36, 0.42, 0.42)), 0xffffff, GOLD);
  // the cuff: a flared collar with a gold lip and three fins
  b.add(cyl(1.55, 1.1, 1.5, 8), m.clone().multiply(M(0, -2.35, 0, 0, Math.PI / 8)), REGALIA.plate, { jitter: 0.2 });
  b.add(cyl(1.68, 1.6, 0.3, 8), m.clone().multiply(M(0, -1.6, 0, 0, Math.PI / 8)), 0xffffff, GOLD);
  b.add(cyl(1.2, 1.24, 0.26, 8), m.clone().multiply(M(0, -3, 0, 0, Math.PI / 8)), 0xffffff, GOLD);
  for (const a of [-1.1, 0, 1.1])
    plate(b, [[-0.3, 0], [0.3, 0], [0.12, -2.1], [0, -2.4], [-0.12, -2.1]], m.clone().multiply(M(Math.sin(a) * 1.45, -1.7, -Math.cos(a) * 1.45, -0.28, Math.PI - a)), { deep: 0.16, rim: 0.09 });
  if (seal) {
    const at = m.clone().multiply(M(0, -0.05, -1.06, 0, Math.PI));
    seal.add(new THREE.TorusGeometry(0.62, 0.075, 4, 16), at, 0xffffff);
    seal.add(oct(), at.clone().multiply(M(0, 0, 0, 0, 0, 0, 0.2, 0.42, 0.1)), 0xffffff);
    for (const s of [-1, 1]) seal.add(box(0.09, 0.62, 0.08), at.clone().multiply(M(s * 0.95, 0.1, 0, 0, 0, s * -0.2)), 0xffffff);
  }
}
/** Where each finger is rooted on the palm and how long it is; the last is the thumb. */
export const FINGERS = [
  { x: -1.23, y: 1.25, len: 0.92 },
  { x: -0.41, y: 1.42, len: 1.06 },
  { x: 0.41, y: 1.42, len: 1 },
  { x: 1.23, y: 1.22, len: 0.84 },
] as const;
/** Bone lengths of a finger, joint to joint. */
export const BONES = [1.5, 1.2, 1] as const;

/** A whole hand in one piece, for things that never open: fingers curled by `curl` at each joint. */
export function hand(b: GeoBatch, seal: GeoBatch | null, m: THREE.Matrix4, curl: number, thumb: 1 | -1 = 1, spread = 0.09) {
  palm(b, seal, m);
  for (const [i, f] of FINGERS.entries()) {
    let at = m.clone().multiply(M(f.x, f.y, 0, 0, 0, -(i - 1.5) * spread));
    for (let k = 0; k < 3; k++) {
      at.multiply(M(0, 0, 0, curl * [0.8, 1, 0.75][k]));
      const L = BONES[k] * f.len;
      if (k < 2) bone(b, at, 0.42 - k * 0.04, L);
      else claw(b, at, 0.34, L);
      at = at.clone().multiply(M(0, L, 0));
    }
  }
  const at = m.clone().multiply(M(thumb * 1.35, -0.6, 0.15, 0.25, 0, thumb * -0.85));
  at.multiply(M(0, 0, 0, curl * 0.4));
  bone(b, at, 0.46, 1.35);
  claw(b, at.clone().multiply(M(0, 1.35, 0, curl * 0.7, 0, thumb * 0.35)), 0.4, 1.15);
}

/** One horn of its crown, standing on y and curling in over whatever it guards. About 3.8 tall. */
export const HORN: Outline = [[-0.42, -0.5], [0.42, -0.5], [0.62, 0.6], [0.3, 2.3], [0, 3.3], [-0.3, 2.3], [-0.62, 0.6]];
export const hornCurl = (v: THREE.Vector3) => void (v.z += 0.5 - (v.y - 0.7) ** 2 * 0.17);

/** The setting a crystal stands in: a crown of five horns on a spiked root, and two broken arcs of the wheel round it. Every
    corner also says which way its piece flies when the crystal cracks (`aDir`). */
export function setting() {
  const pos: number[] = [],
    col: number[] = [],
    dir: number[] = [],
    gold: number[] = [];
  const add = (seed: number, d: THREE.Vector3, make: (b: GeoBatch) => void) => {
    const b = carving(seed);
    make(b);
    for (let i = 0; i < b.pos.length; i += 3) dir.push(d.x, d.y, d.z);
    for (const v of b.pos) pos.push(v);
    for (const v of b.col) col.push(v);
    for (const v of b.gold) gold.push(v);
  };
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU,
      out = V(Math.sin(a), 0.15 * (i % 2 ? 1 : -1), Math.cos(a));
    add(610 + i, out, b => {
      const turn = M(0, 0, 0, 0, a);
      plate(b, HORN.map(([x, y]) => [x * 1.05, y * 1.22] as const), turn.clone().multiply(M(0, -2.5, 1.45)), { deep: 0.36, rim: 0.2, colour: i % 2 ? REGALIA.stone : REGALIA.plate, bend: v => void (v.z += 0.62 - (v.y - 1) ** 2 * 0.13) });
      b.add(oct(), turn.clone().multiply(M(0, -2.75, 1.7, 0.3, 0, 0, 0.42, 0.7, 0.42)), 0xffffff, GOLD);
    });
  }
  add(620, V(0.02, -0.6, 0.02), b => {
    b.add(cyl(1.75, 1.15, 0.8, 10), M(0, -3.05, 0), REGALIA.stone, { jitter: 0.15 });
    b.add(cyl(1.86, 1.86, 0.26, 10), M(0, -2.62, 0), 0xffffff, GOLD);
    b.add(new THREE.ConeGeometry(1.1, 2.3, 6), M(0, -4.5, 0, Math.PI), REGALIA.deep, { jitter: 0.25 });
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.24, 1.5, 4), M(Math.sin((i + 0.5) / 5 * TAU) * 1.45, -3.7, Math.cos((i + 0.5) / 5 * TAU) * 1.45, 0, ((i + 0.5) / 5) * TAU).multiply(M(0, 0, 0, Math.PI - 0.35)), 0xffffff, GOLD);
  });
  for (const [i, s] of [1, -1].entries())
    add(630 + i, V(s * 0.8, 0.5, s * 0.5), b => {
      const at = M(0, 0.1, 0, Math.PI / 2 + 0.22, 0, 0.1);
      arc(b, 3.15, 0.42, 0.17, i * Math.PI + 0.2, i * Math.PI + 2.7, 0xffffff, { gold: 1, n: 14, mat: at });
      for (let q = 0; q < 4; q++) {
        const e = i * Math.PI + 0.62 + q * 0.55;
        plate(b, [[-0.16, 0], [0.16, 0], [0, 0.85]], at.clone().multiply(M(Math.cos(e) * 3.3, Math.sin(e) * 3.3, 0, 0, 0, e - Math.PI / 2)), { deep: 0.14, rim: 0.05, colour: REGALIA.lit });
      }
    });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aDir', new THREE.Float32BufferAttribute(dir, 3));
  g.userData.gold = Float32Array.from(gold);
  return g;
}

/* ---------------------------------------------------------------------
   THE VOID
   --------------------------------------------------------------------- */
/** The void: darkness with drifts of cold cloud and stars in it, looked up by the way you are looking, so whatever is made of
    it is a hole into somewhere else rather than a painted surface. `at` slides it along as the thing itself moves. */
export const GL_VOID = /* glsl */ `
  float star(vec2 p, float size, float t){
    vec2 g = floor(p), f = fract(p) - .5;
    float h = h21(g);
    vec2 o = (vec2(h21(g + 7.3), h21(g + 13.7)) - .5) * .7;
    return smoothstep(size, size * .25, length(f - o)) * step(.62, h) * (.45 + .55 * sin(t * (1.5 + h * 3.) + h * 40.));
  }
  vec3 voidSky(vec3 d, vec2 at, float t){
    vec2 p = d.xy / (1.2 + abs(d.z)) * 3. + at;
    float a = fbm(p * 1.3 + vec2(t * .03, -t * .05)), b = fbm(p * 2.6 + a * 2.2 + vec2(9., t * .04));
    float drift = smoothstep(.40, .78, a * .55 + b * .55);
    vec3 c = vec3(.006, .004, .020);
    c += mix(vec3(.03, .02, .24), vec3(.26, .03, .36), smoothstep(.35, .7, b)) * drift;
    c += vec3(.10, .34, .62) * pow(drift, 4.) * smoothstep(.5, .7, a) * .9;
    c += vec3(.85, .80, 1.25) * star(p * 15., .13, t);
    c += vec3(1.7, 1.55, 2.1) * star(p * 6.3 + 4., .085, t * .6);
    return c;
  }
`;
/** What is inside its armour. Instanced, or a single mesh. The edge burns cold, or a dark body would be lost against a dark sky. */
export function voidMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uFlare: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vW, vN;
      varying vec2 vAt;
      void main(){
        vec4 p = vec4(position, 1.);
        vec3 n = normal;
        // it never quite holds its shape
        p.xyz += n * (sin(position.y * 2.1 + uTime * 1.7) + sin(position.x * 2.7 - uTime * 1.3 + position.z * 1.9)) * .035;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 w = modelMatrix * p;
        vN = mat3(modelMatrix) * n;
        vW = w.xyz;
        vAt = position.xy * .06;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      ${GL_VOID}
      uniform float uTime, uFlare;
      varying vec3 vW, vN;
      varying vec2 vAt;
      void main(){
        vec3 v = normalize(vW - cameraPosition), n = normalize(vN);
        float rim = pow(1. - clamp(abs(dot(n, v)), 0., 1.), 2.6);
        vec3 c = voidSky(v, vAt, uTime);
        c += vec3(.36, .22, 1.25) * rim * (1. + uFlare * 1.5) + vec3(.8, .7, 1.2) * pow(rim, 5.);
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });
}
/** Builds a batch with corners that share a place sharing a normal as well, so that the void has no facets. */
export function smoothed(b: GeoBatch) {
  const g = b.build(),
    p = g.attributes.position,
    n = g.attributes.normal,
    sum = new Map<string, THREE.Vector3>(),
    key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 50)).join();
  for (let i = 0; i < p.count; i++) {
    const k = key(i),
      v = sum.get(k) ?? new THREE.Vector3();
    sum.set(k, v.add(V(n.getX(i), n.getY(i), n.getZ(i))));
  }
  for (const v of sum.values()) v.normalize();
  for (let i = 0; i < p.count; i++) {
    const v = sum.get(key(i))!;
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
/** A tapering tube through points. One that stays in a plane does not twist if it is told what stands square to that: `across`. */
export function sweep(b: GeoBatch, pts: (readonly [number, number, number])[], r: number[], n: number, colour: number, gold = 0, across: THREE.Vector3 | null = null) {
  const P = new THREE.CatmullRomCurve3(pts.map(p => V(...p))).getPoints(pts.length * 4),
    c = new THREE.Color(colour),
    rings = P.map((p, i) => {
      const t = P[Math.min(i + 1, P.length - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize(),
        x = across ?? new THREE.Vector3().crossVectors(Math.abs(t.y) > 0.95 ? V(0, 0, 1) : V(0, 1, 0), t).normalize(),
        y = new THREE.Vector3().crossVectors(t, x),
        f = (i / (P.length - 1)) * (r.length - 1),
        k = Math.min(f | 0, r.length - 2),
        q = lerp(r[k], r[k + 1], f - k);
      return Array.from({ length: n }, (_, j) => p.clone().addScaledVector(x, Math.cos((j / n) * TAU) * q).addScaledVector(y, Math.sin((j / n) * TAU) * q));
    });
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      b.tri(rings[i][j], rings[i][k], rings[i + 1][j], c, gold);
      b.tri(rings[i][k], rings[i + 1][k], rings[i + 1][j], c, gold);
    }
}

/** A rounded lump of the void. */
export const lump = (x: number, y: number, z: number, detail = 2) => new THREE.IcosahedronGeometry(1, detail).scale(x, y, z);
/** A strip of it that trails off to a torn point: `long` along +y from its root, waving more the further out it gets. */
export function rag(wide: number, long: number, seed: number, torn = true) {
  const g = new THREE.CylinderGeometry(torn ? 0.02 : wide * 1.1, wide, long, 9, 7, true).translate(0, long / 2, 0),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / long,
      w = Math.sin(k * 5 + seed) * k * wide * 0.7;
    p.setXYZ(i, p.getX(i) * (1 + Math.sin(k * 9 + seed * 2) * 0.22) + w, p.getY(i), p.getZ(i) * 0.6 + Math.cos(k * 4 + seed) * k * wide * 0.5);
  }
  return g;
}
/** Pink crystal with a piece of the void shut inside it: bright at every edge, and deep when you look straight in. Instanced, or a single mesh coloured by `uTint`.
    `within` is for something more shut up inside: GLSL that gets the colour `c`, the way you look `v`, the facet's normal `n` and the place on it `vW`. */
export function gemMaterial(within: { uniforms: Record<string, THREE.IUniform>; head: string; body: string } | null = null) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uTint: { value: new THREE.Color(1, 1, 1) }, ...within?.uniforms },
    vertexShader: /* glsl */ `
      uniform vec3 uTint;
      varying vec3 vW, vT;
      void main(){
        vec4 p = vec4(position, 1.);
        vT = uTint;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vT *= instanceColor;
        #endif
        vec4 w = modelMatrix * p;
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      ${GL_VOID}
      uniform float uTime;
      varying vec3 vW, vT;
      ${within?.head ?? ''}
      void main(){
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(vW - cameraPosition);
        float f = abs(dot(n, v)), rim = pow(1. - f, 1.6);
        // each facet bends the view its own way, so the void inside breaks up into pieces
        vec3 in1 = voidSky(normalize(v + n * .55), vec2(0.), uTime * 2.);
        float facet = .55 + .45 * dot(n, normalize(vec3(.4, .8, .3)));
        float vein = smoothstep(.09, 0., abs(fbm(vW.xy * .55 + vW.z * .4 + n.xy * 3.) - .5));
        float deep = smoothstep(.62, .97, f);
        vec3 c = vT * (.2 + .4 * facet * facet + .85 * rim + .55 * vein) * (1. - deep * .72);
        c += in1 * deep * 1.2;
        ${within?.body ?? ''}
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });
}
/** A cut crystal, pointed at both ends, standing on y. Sized 1 across and `tall` high from the middle. */
export function gem(tall = 1.9, sides = 6, seed = 5, splinters = 3) {
  const b = new GeoBatch(seeded(seed)),
    rng = seeded(seed + 1),
    c = new THREE.Color(0xffffff),
    shaft = (m: THREE.Matrix4, w: number, h: number) => {
      const lo = Array.from({ length: sides }, (_, i) => V(Math.cos((i / sides) * TAU) * w * 0.86, -h * (0.34 + rng() * 0.12), Math.sin((i / sides) * TAU) * w * 0.86)),
        hi = lo.map((_, i) => V(Math.cos(((i + 0.1) / sides) * TAU) * w, h * (0.34 + rng() * 0.2), Math.sin(((i + 0.1) / sides) * TAU) * w)),
        top = V((rng() - 0.5) * w * 0.4, h, (rng() - 0.5) * w * 0.4),
        end = V(0, -h, 0);
      for (const v of [...lo, ...hi, top, end]) v.applyMatrix4(m);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        b.tri(lo[i], hi[i], hi[j], c);
        b.tri(lo[i], hi[j], lo[j], c);
        b.tri(hi[i], top, hi[j], c);
        b.tri(lo[i], lo[j], end, c);
      }
    };
  shaft(M(), 1, tall);
  for (let i = 0; i < splinters; i++) {
    const a = (i / splinters) * TAU + 0.6;
    shaft(M(Math.cos(a) * 0.72, -tall * 0.3, Math.sin(a) * 0.72, Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42), 0.4, tall * (0.5 + 0.12 * i));
  }
  return b.build();
}
/** The cloak: a piece torn out of the void, hung from its shoulders and still burning away at the hem. Opaque, so it costs one
    plain draw. `uWind` leans it (in the wearer's own frame), `uLoose` lets it go: it lifts away, spreads and burns out. */
export function cloak() {
  const across = 44,
    down = 26,
    p: number[] = [],
    id: number[] = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) p.push(i / across, j / down, 0);
  for (let j = 0; j < down; j++)
    for (let i = 0; i < across; i++) {
      const a = j * (across + 1) + i,
        q = a + across + 1;
      id.push(a, q, a + 1, q, q + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(id);
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: TIME,
      uWind: { value: new THREE.Vector3() },
      uFlow: { value: 0 },
      uLoose: { value: 0 },
      uHurt: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uWind;
      uniform float uFlow, uLoose;
      varying vec3 vW;
      varying vec2 vC;
      void main(){
        vec2 c = position.xy;
        vC = c;
        float s = c.x * 2. - 1., v = c.y, a = s * 2.05, side = abs(s);
        // hung over both shoulders and round the back, narrow at the collar and wide at the hem
        float R = mix(5.6, 17., pow(v, .85)), D = mix(2.6, 11., pow(v, .9));
        vec3 q = vec3(sin(a) * R, 5.6 - side * side * 1.6 - v * (25. - 6. * side * side), -cos(a) * D - 1.2);
        // folds that run down it, and swell travelling from collar to hem
        float fold = sin(a * 9. + v * 2.2 + sin(uFlow * .7 + v * 3.) * .8), roll = sin(uFlow * 1.6 - v * 6. + a * 1.7);
        vec2 outw = normalize(vec2(sin(a), -cos(a)));
        q.xz += outw * (fold * (.25 + 1.15 * v) + roll * 1.5 * v * v);
        q.y += roll * .9 * v * v;
        q += uWind * v * v;
        // let go: it opens out and rises like a sheet in an updraught
        float l = uLoose * uLoose * (3. - 2. * uLoose);
        q.xz *= 1. + l * 2.6;
        q.y = mix(q.y, 16. + v * 20. + roll * 3. + (1. - side) * 6., l) + uLoose * 26.;
        vec4 w = modelMatrix * vec4(q, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      ${GL_VOID}
      uniform float uTime, uLoose, uHurt;
      varying vec3 vW;
      varying vec2 vC;
      void main(){
        float side = abs(vC.x * 2. - 1.);
        float rag = fbm(vec2(vC.x * 26., vC.y * 7.)) * .30 + fbm(vec2(vC.x * 7. + 4., 2.)) * .26;
        float left = min(1.12 - rag - vC.y, (1.03 - side) * 1.7 - rag * .22 * vC.y); // how far this point is from the torn edge
        left -= uLoose * (1.25 - .5 * fbm(vC * 9.)) * 1.05;
        if (left < 0.) discard;
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), v = normalize(vW - cameraPosition);
        n *= -sign(dot(n, v));
        vec3 c = voidSky(v, vC * vec2(.3, .22) - vec2(0., uTime * .02), uTime);
        float fold = .5 + .5 * dot(n, normalize(vec3(.35, .75, .25)));
        c *= .55 + .9 * fold;
        // folds seen edge on catch a cold light, which is what draws its shape against the sky
        c += vec3(.16, .10, .62) * pow(1. - abs(dot(n, v)), 3.2);
        // the hem burns: white at the very edge, violet behind it, and embers of it eating inward
        float ember = smoothstep(.62, .8, fbm(vec2(vC.x * 40., vC.y * 22. + uTime * .5)));
        c += vec3(1.5, 1.35, 2.2) * smoothstep(.022, .004, left);
        c += vec3(.62, .22, 1.7) * smoothstep(.13, 0., left) * (.45 + .9 * ember);
        c += vec3(1.2, .35, .9) * uHurt * .22;
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return { mesh, u: m.uniforms as Record<'uWind' | 'uFlow' | 'uLoose' | 'uHurt', THREE.IUniform> };
}
