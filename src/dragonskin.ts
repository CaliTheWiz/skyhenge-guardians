/* SKYHENGE GUARDIANS / dragonskin.ts
   The Sky Dragon's body, in its rest pose: standing, neck and tail out straight, wings spread flat.

   It is one animal and not an assembly of parts. The trunk, neck, tail, shoulders, haunches and legs are described as one
   solid of soft shapes that melt into each other (`hide`), and a single closed skin is stretched over it when the game
   loads (`nets`). dragon.ts bends that skin over the skeleton laid out here (`REST`), so there is no seam to open anywhere.
   Its scales are drawn by the shader in rows that run round it and shrink with it, down to the tip of the tail.
   Its head and jaw are made the same way, finer. What stands on the skin, the horns, claws, crest, frill, wings and the
   blade at the end of its tail, is added to the same mesh and moves with the skin under it. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, smooth } from './config';
import { ACROSS, FUME, FUMES, brew } from './fumes';
import { SCALES } from './carvings';
import { glRunes, runePage } from './runes';
import { ECL, TIME } from './textures';

type P3 = readonly [number, number, number];
export const sides = [1, -1] as const;
/** How many bones the neck and tail have, and the joints of one wing finger. */
export const NECK = 7,
  TAIL = 16,
  FINGERS = 4,
  KNUCKLES = 3,
  FRILL = 5;
const NECK_GAP = 3.3,
  TAIL_GAP = 2.95;

/* ---------- the skeleton at rest: +z is forward, +y up, and +x its left ---------- */
export const REST: THREE.Vector3[] = [];
const joint = (x: number, y: number, z: number) => REST.push(new THREE.Vector3(x, y, z)) - 1,
  row = (n: number, at: (i: number) => P3) => Array.from({ length: n }, (_, i) => joint(...at(i)));
export interface LegBones {
  side: number;
  fore: boolean;
  /** Shoulder or hip, elbow or knee, wrist or hock, ankle, and toes. In a front leg the wrist is the ankle. */
  joints: number[];
}
export interface WingBones {
  side: number;
  /** Shoulder, elbow and wrist; then the joints of each finger, and a point past the end of each. */
  arm: number[];
  fingers: number[][];
}
/** How large its wings are, against 1 for a pair 100 m from tip to tip, which looked too small to lift 123 m of it; and how much thicker their bones are for that. */
const WIDE = 1.4,
  STOUT = 1.24;
/** Out from its shoulder, by how far that was on the small ones. */
const outward = (side: number, x: number, z: number) => [side * (4.2 + (x - 4.2) * WIDE), 4.4, 1 + (z - 1) * WIDE] as const;
export const BONES = {
  chest: joint(0, 0, 0),
  loin: joint(0, 0, -10),
  hips: joint(0, 0, -19),
  neck: row(NECK, i => [0, 0, 6 + i * NECK_GAP]),
  head: joint(0, 0, 6 + NECK * NECK_GAP),
  jaw: joint(0, -1, 6 + NECK * NECK_GAP + 1.6),
  tail: row(TAIL + 1, i => [0, 0, -23 - i * TAIL_GAP]),
  legs: [true, false].flatMap(fore =>
    sides.map(
      (side): LegBones => ({
        side,
        fore,
        joints: fore
          ? [joint(side * 4.4, -1.4, 1.6), joint(side * 5.9, -9.2, -1.6), joint(side * 5.8, -17.2, 0.8), joint(side * 5.8, -18.6, 3)]
          : [joint(side * 3.7, 0, -19.5), joint(side * 5.6, -8.2, -14.6), joint(side * 5.4, -14.4, -21.4), joint(side * 5.4, -18.6, -19.6), joint(side * 5.4, -19, -17.2)],
      }),
    ),
  ),
  wings: sides.map(
    (side): WingBones => ({
      side,
      arm: [joint(side * 4.2, 4.4, 1), joint(...outward(side, 14.2, -2.4)), joint(...outward(side, 27.2, 4))],
      fingers: [
        [0.95, 0.3, 24],
        [0.83, -0.56, 25],
        [0.45, -0.89, 23],
        [0.05, -1, 19],
      ].map(([x, z, long]) => row(KNUCKLES + 1, i => outward(side, 27.2 + (x * long * i) / KNUCKLES, 4 + (z * long * i) / KNUCKLES))),
    }),
  ),
  frill: sides.map(side => row(FRILL, i => {
    const a = FRILL_AT(i);
    return [side * Math.cos(a) * 2.5, 0.4 + Math.sin(a) * 2.6, 6 + NECK * NECK_GAP + 0.2];
  })),
};
/** The four toes of a paw, from the inside out: which way each points, and how long it is. */
export const DIGITS: readonly (readonly [yaw: number, long: number])[] = [
  [-0.55, 0.92],
  [-0.16, 1.1],
  [0.24, 1.08],
  [0.66, 0.88],
];
const SOLE = -19.6; // the ground under it at rest
/** A place on a toe, at rest: how far along it, and how high. */
const onToe = ({ joints, side, fore }: LegBones, d: number, f: number, h: number): P3 => {
  const a = REST[joints[fore ? 2 : 3]],
    k = fore ? 1 : 1.12,
    [yaw, long] = DIGITS[d],
    L = long * k * 1.15;
  return [a.x + Math.sin(yaw) * side * (0.6 + f * L), SOLE + h, a.z + 1.3 * k + Math.cos(yaw) * f * L];
};
/** Where a toe bends: at the paw, in the middle, and at the root of the claw. */
const BENDS: readonly (readonly [number, number])[] = [
  [0.1, 1.3],
  [1.9, 1.5],
  [3.4, 0.95],
];
/** The joints of every toe of every paw, and of the claw behind it. */
export const TOES = BONES.legs.map(l => ({
  digits: DIGITS.map((_, d) => BENDS.map(([f, h]) => joint(...onToe(l, d, f, h)))),
  spur: joint(REST[l.joints[l.fore ? 2 : 3]].x, SOLE + 1.5, REST[l.joints[l.fore ? 2 : 3]].z - 0.6),
}));
/** What its face moves with, besides its jaw: a brow over each eye, and the lip under it. */
export const FACE = {
  brows: sides.map(s => joint(s * 2.3, 2.1, REST[BONES.head].z + 4)),
  lips: sides.map(s => joint(s * 1.7, -0.6, REST[BONES.head].z + 6)),
};
/** Where round the head each spine of the frill grows: from beside the jaw to nearly the crown. */
function FRILL_AT(i: number) {
  return lerp(-0.75, 1.32, i / (FRILL - 1));
}
export const FRILL_ANGLE = FRILL_AT;
export const HEAD_Z = REST[BONES.head].z,
  TIP_Z = REST[BONES.tail[TAIL]].z;
/** The bones down the middle of it, from head to tail: whatever lies between two of them bends with both. */
const LINE = [BONES.head, ...[...BONES.neck].reverse(), BONES.chest, BONES.loin, BONES.hips, ...BONES.tail];

/** The build of its trunk, from the back of the head to the end of the tail: z, half its width, half its depth, and how high the middle is. */
const BUILD: readonly (readonly [z: number, w: number, h: number, y: number])[] = [
  [34, 1.6, 1.8, 0.2],
  [30, 2.35, 2.55, 0.1],
  [26, 2.3, 2.65, 0],
  [20, 2.6, 3.15, 0],
  [13, 3.35, 4.1, -0.1],
  [7, 4.5, 5.5, -0.35],
  [2, 5.4, 6.7, -0.75],
  [-3, 5.6, 7, -0.95],
  [-9, 4.9, 5.8, -0.35],
  [-14, 4.05, 4.5, 0.35],
  [-19, 4.3, 4.9, 0.2],
  [-24, 3.7, 4.1, 0.1],
  [-31, 2.85, 3.05, 0],
  [-40, 2.05, 2.2, 0],
  [-50, 1.4, 1.5, 0],
  [-60, 0.86, 0.9, 0],
  [-68, 0.46, 0.48, 0],
  [-72, 0.2, 0.2, 0],
  [-76, 0.1, 0.1, 0],
];
/** Width, depth and height of the trunk at a place along it, with no corners between the entries above. */
export function build(z: number, out: [number, number, number] = [0, 0, 0]) {
  const B = BUILD,
    last = B.length - 1;
  let i = 0;
  while (i < last - 1 && z < B[i + 1][0]) i++;
  const p1 = B[i],
    p2 = B[i + 1],
    p0 = B[Math.max(0, i - 1)],
    p3 = B[Math.min(last, i + 2)],
    d = p2[0] - p1[0],
    t = clamp((z - p1[0]) / d, 0, 1),
    t2 = t * t,
    t3 = t2 * t;
  for (let k = 0; k < 3; k++) {
    const m1 = i ? ((p2[k + 1] - p0[k + 1]) / (p2[0] - p0[0])) * d : 0,
      m2 = i < last - 1 ? ((p3[k + 1] - p1[k + 1]) / (p3[0] - p1[0])) * d : 0;
    out[k] = (2 * t3 - 3 * t2 + 1) * p1[k + 1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[k + 1] + (t3 - t2) * m2;
  }
  return out;
}

/* ---------- soft shapes ---------- */
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
/** How far a point is from a round limb that runs from a to b and changes thickness on the way. */
const limb = (x: number, y: number, z: number, a: P3, b: P3, r0: number, r1: number) => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    dz = b[2] - a[2],
    t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - lerp(r0, r1, t);
};
const egg = (x: number, y: number, z: number, c: P3, r: P3) => {
  const q = Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]);
  return (q - 1) * Math.min(...r);
};
const at = (i: number) => REST[i].toArray() as unknown as P3;
const _b: [number, number, number] = [0, 0, 0];
/** Trunk alone, one leg alone and one wing root alone: which of them a point of the skin belongs to decides what it moves with. */
const trunk = (x: number, y: number, z: number) => {
  build(z, _b);
  const q = Math.hypot(x / _b[0], (y - _b[2]) / _b[1]);
  return Math.max((q - 1) * Math.min(_b[0], _b[1]), z - 33, -75 - z);
};
const FORE = BONES.legs[0].joints.map(at),
  HIND = BONES.legs[2].joints.map(at),
  WING = BONES.wings[0].arm.map(at);
const foreleg = (x: number, y: number, z: number) => {
  let d = limb(x, y, z, FORE[0], FORE[1], 3.5, 1.9);
  d = melt(d, egg(x, y, z, [5.1, -4.2, 1.2], [2.3, 4, 2.9]), 1.4); // the shoulder
  d = melt(d, limb(x, y, z, FORE[1], FORE[2], 1.95, 1.05), 1.1);
  d = melt(d, egg(x, y, z, [6.2, -11, -1.2], [1.75, 3, 1.9]), 1); // the forearm
  return melt(d, limb(x, y, z, FORE[2], [5.8, -18.4, 2.6], 1.15, 1.1), 0.8);
};
const hindleg = (x: number, y: number, z: number) => {
  let d = limb(x, y, z, HIND[0], HIND[1], 4.1, 2.3);
  d = melt(d, egg(x, y, z, [5, -3.6, -18], [2.6, 5.2, 4]), 1.6); // the haunch
  d = melt(d, limb(x, y, z, HIND[1], HIND[2], 2.3, 1.05), 1.2);
  d = melt(d, egg(x, y, z, [5.7, -10.2, -17.2], [1.7, 2.9, 2.1]), 1); // the calf
  return melt(d, limb(x, y, z, HIND[2], HIND[3], 1.1, 1.05), 0.7);
};
const wingroot = (x: number, y: number, z: number) =>
  melt(limb(x, y, z, [2.6, 3.4, 0], WING[0], 3, 2.5), limb(x, y, z, WING[0], WING[1], 2.4, 1.15 * STOUT), 1.5);
const breast = (x: number, y: number, z: number) => egg(x, y, z, [2.7, -4.6, 3.6], [2.9, 3, 4.6]);
/** The whole animal, for x at or left of the middle. */
const hide = (x: number, y: number, z: number) => {
  let d = trunk(x, y, z);
  if (z < 12 && z > -31) {
    d = melt(d, breast(x, y, z), 2);
    if (z > -10) d = melt(melt(d, foreleg(x, y, z), 1.8), wingroot(x, y, z), 2.2);
    if (z < -7) d = melt(d, hindleg(x, y, z), 2);
  }
  return d;
};

/** Stretches a closed skin over a solid. The solid is given as numbers on a block of points, below zero inside it. One corner
    goes in every cell the surface passes through, and a face across every edge it cuts. */
function nets(nx: number, ny: number, nz: number, f: Float32Array, place: (i: number, j: number, k: number) => THREE.Vector3) {
  const at = new Int32Array(nx * ny * nz).fill(-1),
    pts: THREE.Vector3[] = [],
    quads: number[] = [],
    X = 1,
    Y = nx,
    Z = nx * ny;
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = i + j * Y + k * Z;
        let n = 0,
          sx = 0,
          sy = 0,
          sz = 0;
        const cut = (a: number, b: number, x: number, y: number, z: number, ax: number) => {
          const p = f[a],
            q = f[b];
          if (p < 0 === q < 0) return;
          const t = p / (p - q);
          sx += x + (ax === 0 ? t : 0);
          sy += y + (ax === 1 ? t : 0);
          sz += z + (ax === 2 ? t : 0);
          n++;
        };
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            cut(o + a * Y + b * Z, o + X + a * Y + b * Z, 0, a, b, 0);
            cut(o + a * X + b * Z, o + Y + a * X + b * Z, a, 0, b, 1);
            cut(o + a * X + b * Y, o + Z + a * X + b * Y, a, b, 0, 2);
          }
        if (!n) continue;
        at[o] = pts.length;
        pts.push(place(i + sx / n, j + sy / n, k + sz / n));
      }
  const face = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) quads.push(a, d, c, b);
    else quads.push(a, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const o = i + j * Y + k * Z,
          s = f[o] < 0;
        if (s !== f[o + X] < 0) face(at[o - Y - Z], at[o - Z], at[o], at[o - Y], !s);
        if (s !== f[o + Y] < 0) face(at[o - X - Z], at[o - X], at[o], at[o - Z], !s);
        if (s !== f[o + Z] < 0) face(at[o - X - Y], at[o - Y], at[o], at[o - X], !s);
      }
  return { pts, quads };
}

/* ---------- the mesh ---------- */
type Tie = readonly (readonly [bone: number, share: number])[];
interface Corner {
  p: THREE.Vector3;
  n: THREE.Vector3;
  tie: Tie;
  colour?: THREE.Color | number;
  gold?: number;
  shade?: number;
  /** Scales: how far round and along in scales, how strongly they show, and from -1 (belly) over 0 (flank) to 1 (back). On a
      wing: across and along the web, and how near it is to the edge. */
  skin?: readonly [number, number, number, number];
  /** Which of its lights this carries, and how brightly. */
  lamp?: readonly [number, number];
  /** How far from here it lies while it is held down, and by which part of the dragon it is raised. */
  lay?: readonly [number, number, number, number];
}
const _c = new THREE.Color();
class Mesher {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly made: number[] = [];
  private readonly skin: number[] = [];
  private readonly lamp: number[] = [];
  private readonly lay: number[] = [];
  private readonly at: number[] = [];
  private readonly share: number[] = [];
  readonly faces: number[] = [];
  add(v: Corner) {
    this.pos.push(v.p.x, v.p.y, v.p.z);
    this.nor.push(v.n.x, v.n.y, v.n.z);
    _c.set(v.colour ?? 0xffffff);
    this.col.push(_c.r, _c.g, _c.b);
    this.made.push(v.shade ?? 0, v.gold ?? 0);
    this.skin.push(...(v.skin ?? [v.p.x + v.p.y, v.p.z, 0, 0]));
    this.lamp.push(...(v.lamp ?? [0, 0]));
    this.lay.push(...(v.lay ?? [0, 0, 0, 0]));
    const t = [...v.tie].sort((a, b) => b[1] - a[1]).slice(0, 4),
      sum = t.reduce((s, q) => s + q[1], 0) || 1;
    for (let i = 0; i < 4; i++) {
      this.at.push(t[i]?.[0] ?? 0);
      this.share.push((t[i]?.[1] ?? 0) / sum);
    }
    return this.pos.length / 3 - 1;
  }
  quad(a: number, b: number, c: number, d: number) {
    this.faces.push(a, b, c, a, c, d);
  }
  done() {
    const g = new THREE.BufferGeometry(),
      set = (k: string, a: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    set('position', this.pos, 3);
    set('normal', this.nor, 3);
    set('color', this.col, 3);
    set('aMade', this.made, 2);
    set('aSkin', this.skin, 4);
    set('aLamp', this.lamp, 2);
    set('aLay', this.lay, 4);
    g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(this.at, 4));
    set('skinWeight', this.share, 4);
    g.setIndex(this.faces);
    return g;
  }
}
/** Which bones a place down the middle of it bends with. */
const spine = (z: number): Tie => {
  let i = 0;
  while (i < LINE.length - 2 && z < REST[LINE[i + 1]].z) i++;
  const a = REST[LINE[i]].z,
    b = REST[LINE[i + 1]].z,
    t = clamp((a - z) / (a - b), 0, 1);
  return [
    [LINE[i], 1 - t],
    [LINE[i + 1], t],
  ];
};
/** Which bones of a limb a point bends with: the one it lies along, and near a joint the next as well. */
const chain = (p: THREE.Vector3, bones: readonly number[], soft: number): Tie => {
  let best = 1e9,
    seg = 0,
    along = 0;
  for (let i = 0; i < bones.length - 1; i++) {
    const a = REST[bones[i]],
      d = _u.subVectors(REST[bones[i + 1]], a),
      L = d.length(),
      t = clamp(_v.subVectors(p, a).dot(d) / (L * L), 0, 1),
      far = _w.copy(a).addScaledVector(d, t).distanceTo(p);
    if (far >= best) continue;
    best = far;
    seg = i;
    along = t * L;
  }
  const L = REST[bones[seg]].distanceTo(REST[bones[seg + 1]]),
    last = seg === bones.length - 2,
    next = last ? 0 : 0.5 * smooth(L - soft, L + soft * 0.1, along),
    prev = seg ? 0.5 * (1 - smooth(-soft * 0.1, soft, along)) : 0;
  return [
    [bones[seg], 1 - next - prev],
    [bones[seg + 1], next],
    [bones[Math.max(0, seg - 1)], prev],
  ];
};
const _u = new THREE.Vector3(),
  _v = new THREE.Vector3(),
  _w = new THREE.Vector3();
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A tapering round limb through a line of points, its end drawn to a point: horns, claws, fingers and wing bones. */
interface Rod {
  pts: readonly P3[];
  r: readonly number[];
  n?: number;
  tie: (p: THREE.Vector3, t: number) => Tie;
  colour?: (t: number) => number;
  gold?: (t: number) => number;
  /** Flattened: how much wider than thick, and across which way. */
  wide?: number;
  across?: P3;
  lay?: (p: THREE.Vector3, t: number) => readonly [number, number, number, number];
  lamp?: readonly [number, number];
  steps?: number;
  skin?: (a: number, t: number) => readonly [number, number, number, number];
}
function rod(m: Mesher, o: Rod) {
  const n = o.n ?? 8,
    curve = new THREE.CatmullRomCurve3(o.pts.map(p => V3(...p)), false, 'centripetal'),
    steps = o.steps ?? (o.pts.length - 1) * 4,
    up = V3(...(o.across ?? [0, 1, 0.01])),
    rows: number[][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      f = t * (o.r.length - 1),
      j = Math.min(o.r.length - 2, Math.floor(f)),
      r = lerp(o.r[j], o.r[j + 1], f - j),
      // (by point and not by length, so that each thickness is where it was written)
      p = curve.getPoint(t),
      d = curve.getTangent(t),
      s = V3(0, 0, 0).crossVectors(up, d).normalize(),
      u = V3(0, 0, 0).crossVectors(d, s),
      wide = o.wide ?? 1;
    rows.push(
      Array.from({ length: n }, (_, k) => {
        const a = (k / n) * TAU,
          c = Math.cos(a),
          q = Math.sin(a),
          P = p.clone().addScaledVector(s, c * r * wide).addScaledVector(u, q * r),
          N = V3(0, 0, 0).addScaledVector(s, c / wide).addScaledVector(u, q).normalize();
        return m.add({ p: P, n: N, tie: o.tie(P, t), colour: o.colour?.(t), gold: o.gold?.(t), lay: o.lay?.(P, t), lamp: o.lamp, skin: o.skin?.(a, t) });
      }),
    );
  }
  for (let i = 0; i < steps; i++) for (let k = 0; k < n; k++) m.quad(rows[i][k], rows[i][(k + 1) % n], rows[i + 1][(k + 1) % n], rows[i + 1][k]);
}
const stuck =
  (b: number): Rod['tie'] =>
  () => [[b, 1]];

/* ---------- colours ---------- */
const IVORY = 0xf1e8d6,
  BONE = 0xdccdb0,
  GOLD = 0xffffff, // the patina shader paints gold itself: these parts only carry the mark
  MAW = 0x7a2a33;
/** Its lights, each lit by dragon.ts: four stretches of rune down its side, its eyes, the stone in its brow, and its mouth. */
export const LAMPS = { runes: 0, eyes: 4, brow: 5, maw: 6 };
/** Which stretch of it a place belongs to, front to back. The first three parts of `lay` say what is held down until then. */
export const zone = (z: number) => (z > 3 ? 0 : z > -15 ? 1 : z > -37 ? 2 : 3);
/** What `uRise` raises: the crest over each stretch, and its crown. */
export const CROWN = 4;

const ROUND = 26; // scales round the trunk
const VERY = 0.78; // the size of a cell of the block, across the body

/** The trunk and legs. */
function body(m: Mesher) {
  // across, the block shrinks with the body, so the skin is as fine on the tail as on the chest
  const tight = (z: number) => {
      build(z, _b);
      return z > 9 ? lerp(1, clamp(_b[0] / 4.4, 0.05, 1), smooth(9, 13, z)) : z < -27 ? lerp(1, clamp(_b[0] / 4.4, 0.025, 1), smooth(-27, -32, z)) : 1;
    },
    zs: number[] = [];
  for (let z = 34; z > -77; z -= VERY * 1.15 * Math.max(0.28, tight(z))) zs.push(z);
  const nz = zs.length,
    half = Math.ceil(10.6 / VERY),
    nx = half * 2,
    ny = Math.ceil(29.8 / VERY),
    low = -20.6,
    f = new Float32Array(nx * ny * nz),
    X = (i: number) => (i - half + 0.5) * VERY,
    Y = (j: number) => low + j * VERY;
  for (let k = 0; k < nz; k++) {
    const z = zs[k],
      s = tight(z),
      legs = z < 12 && z > -31;
    build(z, _b);
    const reach = Math.max(_b[0], _b[1]) + 2;
    for (let j = 0; j < ny; j++) {
      const y = Y(j) * s,
        far = !legs && Math.abs(y - _b[2]) > reach;
      let d = 9,
        skip = 0;
      for (let i = half; i < nx; i++) {
        const x = X(i) * s;
        // well away from the surface, the next few along can't be near it either
        if (skip-- <= 0) {
          d = far || (!legs && x > reach) ? 9 : hide(x, y, z);
          skip = Math.floor(Math.abs(d) / (VERY * s * 1.5)) - 2;
        }
        f[i + (j + k * ny) * nx] = f[nx - 1 - i + (j + k * ny) * nx] = d;
      }
    }
  }
  const { pts, quads } = nets(nx, ny, nz, f, (i, j, k) => {
    const q = Math.min(nz - 2, Math.floor(k)),
      z = lerp(zs[q], zs[q + 1], k - q),
      s = tight(z);
    return V3(X(i) * s, Y(j) * s, z);
  });
  // how far along it is, counted in scales
  const LONG: number[] = [0];
  for (let z = 34; z > -78; z -= 0.5) {
    build(z, _b);
    LONG.push(LONG[LONG.length - 1] + (0.5 * ROUND) / (Math.PI * (_b[0] + _b[1])) / 1.15);
  }
  const rows = (z: number) => {
    const q = clamp((34 - z) / 0.5, 0, LONG.length - 2),
      i = Math.floor(q);
    return lerp(LONG[i], LONG[i + 1], q - i);
  };
  const info = pts.map(p => {
    const e = 0.08,
      side = p.x < 0 ? -1 : 1,
      F = (x: number, y: number, z: number) => hide(Math.abs(x), y, z),
      n = V3(F(p.x + e, p.y, p.z) - F(p.x - e, p.y, p.z), F(p.x, p.y + e, p.z) - F(p.x, p.y - e, p.z), F(p.x, p.y, p.z + e) - F(p.x, p.y, p.z - e)).normalize();
    // settle it on to the surface itself, which irons out the steps of the block
    for (let i = 0; i < 2; i++) p.addScaledVector(n, clamp(-F(p.x, p.y, p.z), -0.3, 0.3) * 0.8);
    const { x, y, z } = p,
      a = Math.abs(x),
      T = Math.min(trunk(a, y, z), z < 12 ? breast(a, y, z) + 0.6 : 99),
      near = z < 12 && z > -31,
      limbs = near ? [z > -10 ? foreleg(a, y, z) : 99, z < -7 ? hindleg(a, y, z) : 99, z > -10 ? wingroot(a, y, z) : 99] : [99, 99, 99],
      L = Math.min(...limbs),
      which = limbs.indexOf(L),
      own = smooth(-1.4, 2.6, T - L),
      s = side > 0 ? 0 : 1,
      leg = which < 2 ? BONES.legs[which * 2 + s] : null,
      joints = leg ? leg.joints.slice(0, leg.fore ? 4 : 4) : BONES.wings[s].arm;
    // shade: how shut in it is, felt for along the way out
    let shut = 0;
    for (const [d, k] of [
      [0.8, 0.9],
      [2, 0.5],
      [4, 0.28],
    ])
      shut += Math.max(0, d - F(x + n.x * d, y + n.y * d, z + n.z * d)) * k * (0.8 / d);
    const tie: Tie = own < 0.01 ? spine(z) : [...spine(z).map(([b, w]) => [b, w * (1 - own)] as const), ...chain(p, joints, which === 2 ? 3 : 2.4).map(([b, w]) => [b, w * own] as const)];
    return { p, n, tie, shade: clamp(shut * 0.8, 0, 0.8), on: own > 0.62 ? which + 1 : 0, side, own };
  });
  const made = new Map<string, number>();
  for (let q = 0; q < quads.length; q += 4) {
    const Q = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]].map(i => info[i]),
      // a face lies wholly on the trunk or wholly on one limb, so that its rows of scales never cross from one to the other
      on = Q.map(v => v.on).sort()[1],
      wrap = Q.some(v => v.p.x > 0 && v.p.y < 0) && Q.some(v => v.p.x <= 0 && v.p.y < 0) && !on,
      c = Q.map((v, i) => {
        const id = quads[q + i],
          key = `${id},${on},${wrap && v.p.x <= 0 ? 1 : 0}`,
          old = made.get(key);
        if (old !== undefined) return old;
        const { p } = v;
        let skin: [number, number, number, number];
        if (!on) {
          build(p.z, _b);
          const a = Math.atan2(p.x / _b[0], -(p.y - _b[2]) / _b[1]) / TAU, // from the belly, 0, round to 1
            up = (p.y - _b[2]) / _b[1] / Math.max(0.6, Math.hypot(p.x / _b[0], (p.y - _b[2]) / _b[1]));
          skin = [(a < 0 && !(wrap && p.x <= 0) ? a + 1 : a) * ROUND, rows(p.z), Math.max(0.01, 1 - smooth(0.15, 0.6, v.own)), up < 0 ? -smooth(0.5, 0.78, -up) : smooth(-0.3, 0.72, up)];
        } else {
          const J = on === 1 ? FORE : on === 2 ? HIND : WING,
            x = Math.abs(p.x);
          let best = 1e9,
            u = 0,
            t = 0,
            run = 0;
          for (let i = 0; i < J.length - 1; i++) {
            const A = V3(...J[i]),
              D = V3(...J[i + 1]).sub(A),
              len = D.length(),
              k = clamp(V3(x, p.y, p.z).sub(A).dot(D) / (len * len), 0, 1),
              off = V3(x, p.y, p.z).sub(A).addScaledVector(D, -k),
              far = off.length();
            if (far < best) {
              best = far;
              u = on === 3 ? Math.atan2(off.y, off.z) : Math.atan2(off.x, off.z);
              t = run + k * len;
            }
            run += len;
          }
          skin = [((u / TAU + 0.5) * (on === 3 ? 10 : 11) + 40) % 40, t / 1.05 + 0.3, Math.max(0.01, smooth(0.62, 0.95, v.own)), on === 3 ? 0.55 : 0.72 * smooth(-0.5, 0.8, v.n.x * v.side + v.n.y * 0.5) * (1 - smooth(1, 9.5, t)) + 0.12];
        }
        const z = p.z,
          i2 = m.add({ p, n: v.n, tie: v.tie, shade: v.shade, skin, lamp: on ? [0, 0] : [zone(z), 1] });
        made.set(key, i2);
        return i2;
      });
    m.quad(c[3], c[2], c[1], c[0]); // the slices run from nose to tail, against z, which would leave every face looking inward
  }
}

/** Marks the surface of an eye, for the shader. */
const EYED = 6;
/** Where its left eye is set into the head, and the hollow round it. */
const EYE: P3 = [2.72, 0.95, 4.5],
  SOCKET: P3 = [0.75, 0.55, 1.25];
/** The head, or the lower jaw, in the head's own place. */
function skull(m: Mesher, lower: boolean) {
  const LIP = (z: number) => -0.95 - 0.75 * smooth(1.5, 6, z) + 0.75 * smooth(6.5, 10.5, z) - 0.5 * smooth(10.5, 12.5, z), // the line of its mouth
    upper = (x: number, y: number, z: number) => {
      let d = egg(x, y, z, [0, 0.6, 1.4], [3.2, 2.7, 4.2]);
      d = melt(d, limb(x, y * 1.1, z, [0.3, 0.2, 4.6], [0.25, -0.35, 11.4], 2.2, 1.15), 1.4);
      d = melt(d, limb(x, y, z, [0.62, 0.75, 9.4], [0.5, 0.15, 11.9], 0.72, 0.92), 0.7); // the nose
      d = melt(d, limb(x, y, z, [0, -0.2, 12], [0, -1.5, 12.7], 0.62, 0.16), 0.7); // and the beak it ends in
      d = melt(d, limb(x, y, z, [0, 2.35, 5.5], [0, 1.2, 10.6], 0.8, 0.4), 0.9); // the bridge of it
      d = melt(d, limb(x, y, z, [1.15, 1.5, 7.9], [3.35, 2.95, 1.2], 0.45, 1.1), 0.55); // the brow
      d = melt(d, egg(x, y, z, [2.6, -0.8, 1], [1.7, 2.1, 2.8]), 0.9); // the cheek
      d = melt(d, limb(x, y, z, [2.5, -0.35, 3], [1.35, -0.75, 9], 0.75, 0.45), 0.5); // the ridge under the eye
      d = Math.max(d, -egg(x, y, z, EYE, SOCKET)); // the eye
      d = Math.max(d, -egg(x, y, z, [1.2, 0.5, 12.3], [0.45, 0.26, 0.62])); // the nostril
      const roof = LIP(z) + (1 - smooth(0.7, 1.25, x + 0.03 * (13 - z))) * 0.75; // hollow inside its lips
      return Math.max(d, (roof - y) * 0.9 - 9 * (1 - smooth(-1.4, 0.6, z)));
    },
    under = (x: number, y: number, z: number) => {
      let d = limb(x, y, z, [2.2, -1.6, 0.2], [0.6, -1.65, 10.9], 1.45, 0.72);
      d = melt(d, limb(x, y * 1.2, z, [0, -2, 1], [0, -1.7, 10.8], 1.4, 0.75), 1.2);
      d = melt(d, egg(x, y, z, [2.5, -1.3, 1], [1.1, 1.6, 2]), 0.8);
      d = melt(d, limb(x, y, z, [0, -2.2, 10.2], [0, -3.9, 8.9], 0.5, 0.05), 0.6);
      const top = LIP(z) - 0.08 - (1 - smooth(0.55, 1, x + 0.03 * (13 - z))) * 0.55;
      return Math.max(d, y - top);
    },
    F = lower ? under : upper,
    cell = 0.32,
    nx = 30,
    lo: P3 = [((1 - nx) / 2) * cell, lower ? -4.6 : -3.4, -3.4],
    ny = lower ? 16 : 26,
    nz = 57,
    f = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = nx >> 1, d = 0, skip = 0; i < nx; i++) {
        if (skip-- <= 0) {
          d = F(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
          skip = Math.floor(Math.abs(d) / (cell * 1.5)) - 2;
        }
        f[i + (j + k * ny) * nx] = f[nx - 1 - i + (j + k * ny) * nx] = d;
      }
  const { pts, quads } = nets(nx, ny, nz, f, (i, j, k) => V3(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell)),
    A = (x: number, y: number, z: number) => F(Math.abs(x), y, z),
    bone = lower ? BONES.jaw : BONES.head,
    ids = pts.map(p => {
      const e = 0.06,
        { x, y, z } = p,
        n = V3(A(x + e, y, z) - A(x - e, y, z), A(x, y + e, z) - A(x, y - e, z), A(x, y, z + e) - A(x, y, z - e)).normalize();
      let shut = 0;
      for (const d of [0.4, 1, 2]) shut += Math.max(0, d - A(x + n.x * d, y + n.y * d, z + n.z * d)) * (0.5 / d);
      const inside = lower ? n.y > 0.55 && y > LIP(z) - 1.1 : n.y < -0.4 && y < LIP(z) + 1.1 && z > 1,
        hole = !lower && egg(Math.abs(x), y, z, EYE, SOCKET) < 0.14,
        s = x < 0 ? 1 : 0,
        soft = (at: P3, r: P3) => 1 - smooth(0.35, 1.25, Math.hypot((Math.abs(x) - at[0]) / r[0], (y - at[1]) / r[1], (z - at[2]) / r[2])),
        brow = lower || inside ? 0 : 0.9 * soft([2.4, 2.1, 4.4], [1.7, 1.2, 3.6]),
        lip = lower || inside ? 0 : 0.9 * (1 - brow) * soft([1.7, -0.7, 8], [1.3, 1.1, 4]);
      p.z += HEAD_Z;
      // small scales over the cheeks and crown, bare stone down to the lips
      return m.add({
        p,
        n,
        tie: lower ? [[bone, 1]] : z < -1 ? [[bone, smooth(-3.6, -1, z)], [BONES.neck[NECK - 1], 1 - smooth(-3.6, -1, z)]] : [[bone, 1 - brow - lip], [FACE.brows[s], brow], [FACE.lips[s], lip]],
        colour: inside ? MAW : hole ? 0x1c1a2a : IVORY,
        shade: clamp(shut, 0, 0.8),
        lamp: inside ? [LAMPS.maw, 0.5] : [0, 0],
        skin: [(Math.abs(x) - y) * 1.25 * (x < 0 ? -1 : 1) + 60, (12 - z) * 1.15, inside || hole ? 0 : 0.85 * (1 - smooth(4, 9.5, z)) * (lower ? 0.6 : 1) + 0.02, lower ? -0.1 : 0.95 * smooth(0.15, 0.7, n.y + (y - 1.6) * 0.18) * (1 - 0.3 * smooth(9, 13, z))],
      });
    });
  for (let q = 0; q < quads.length; q += 4) m.quad(ids[quads[q]], ids[quads[q + 1]], ids[quads[q + 2]], ids[quads[q + 3]]);
}

/** What grows on the head: horns, brow plates, teeth, eyes, and the crown that lies flat until it is free. */
function headgear(m: Mesher) {
  const H = BONES.head,
    J = BONES.jaw,
    Z = HEAD_Z,
    ringed = (from: number, every: number) => (t: number) => (t > from && t < 0.86 && ((t - from) / every) % 1 < 0.34) || t > 0.92 ? 1 : 0;
  for (const s of sides) {
    // the great horns, out and back and up at the ends
    rod(m, {
      pts: [[s * 1.7, 2, Z + 1.6], [s * 2.5, 3.9, Z - 1.2], [s * 3.7, 5.2, Z - 5], [s * 4.8, 6.2, Z - 9.4], [s * 5.1, 8.2, Z - 13.4], [s * 4.3, 11.2, Z - 15.6]],
      r: [1.35, 1.2, 0.98, 0.72, 0.42, 0.02],
      n: 10,
      steps: 40,
      tie: stuck(H),
      colour: () => IVORY,
      gold: ringed(0.12, 0.16),
    });
    // a second pair, lower, sweeping round the frill
    rod(m, { pts: [[s * 2.5, 0.4, Z + 0.6], [s * 4, 0.6, Z - 1.6], [s * 5.2, 1.3, Z - 4.8], [s * 5.4, 2.6, Z - 7.6]], r: [0.85, 0.7, 0.42, 0.02], n: 8, steps: 18, tie: stuck(H), colour: () => BONE, gold: ringed(0.15, 0.24) });
    // spikes along the jaw
    for (let i = 0; i < 3; i++) rod(m, { pts: [[s * (2.6 - i * 0.35), -1.7 - i * 0.1, Z + 2.2 + i * 2.1], [s * (3.5 - i * 0.4), -2.5, Z + 0.9 + i * 2.1], [s * (3.9 - i * 0.45), -2.7, Z - 1 + i * 2.2]], r: [0.45 - i * 0.07, 0.3 - i * 0.05, 0.02], n: 6, steps: 7, tie: stuck(J), colour: () => IVORY, gold: t => (t < 0.3 ? 0 : 1) });
    // gold along the brow and the lip
    rod(m, { pts: [[s * 0.95, 1.85, Z + 8.6], [s * 1.9, 2.45, Z + 6.2], [s * 3, 3.3, Z + 3.4], [s * 4.1, 4.3, Z + 0.4], [s * 4.8, 5.5, Z - 2.6]], r: [0.05, 0.3, 0.42, 0.34, 0.02], n: 6, steps: 16, tie: p => { const w = 0.9 * (1 - smooth(1.5, 5, Math.abs(p.z - Z - 4.4))); return [[H, 1 - w], [FACE.brows[s > 0 ? 0 : 1], w]]; }, gold: () => 1, colour: () => GOLD });
    // eyes
    const eye = new THREE.IcosahedronGeometry(1, 2),
      p = eye.attributes.position,
      base = Array.from({ length: p.count }, (_, i) => {
        const n = V3(p.getX(i), p.getY(i), p.getZ(i));
        return m.add({ p: V3(s * (n.x * 0.42 + n.z * -0.2 + EYE[0] - 0.42), n.y * 0.48 - n.z * 0.22 + EYE[1], n.z * 1.12 + Z + EYE[2]), n, tie: [[H, 1]], lamp: [LAMPS.eyes, 1], skin: [n.z, n.y, 0, EYED] });
      });
    for (let i = 0; i < base.length; i += 3) m.faces.push(base[i], base[s > 0 ? i + 1 : i + 2], base[s > 0 ? i + 2 : i + 1]);
    // teeth: two long fangs and rows behind them
    const tooth = (b: number, x: number, y: number, z: number, long: number, r: number) =>
      rod(m, { pts: [[s * x, y - Math.sign(long) * 0.25, Z + z], [s * x * 1.04, y + long * 0.6, Z + z + 0.1], [s * x, y + long, Z + z - 0.25]], r: [r, r * 0.75, 0.01], n: 5, steps: 4, tie: stuck(b), colour: () => IVORY });
    tooth(H, 1.02, -0.95, 10.9, -2.7, 0.38);
    for (let i = 0; i < 7; i++) tooth(H, 1.15 + i * 0.19, -1.0 - 0.6 * smooth(0, 4, i) + 0.35 * smooth(4, 7, i), 9.7 - i * 1.0, -1.05 + (i % 2) * 0.35, 0.22);
    tooth(J, 0.8, -1.2, 10.3, 2, 0.3);
    for (let i = 0; i < 6; i++) tooth(J, 0.95 + i * 0.2, -1.35 - 0.4 * smooth(0, 4, i), 9.2 - i * 1.05, 0.85 - (i % 2) * 0.3, 0.19);
  }
  // plates down the nose and up the brow, growing toward the crown
  for (let i = 0; i < 6; i++) {
    const z = 10.4 - i * 1.6,
      y = [1.5, 1.95, 2.45, 2.95, 3.1, 3.15][i],
      k = 0.55 + i * 0.13;
    rod(m, { pts: [[0, y - 0.35, Z + z + 0.6], [0, y + 0.35 * k, Z + z - 0.5], [0, y + 1.5 * k, Z + z - 2.4 * k]], r: [0.4 * k, 0.5 * k, 0.02], wide: 1.5, n: 7, steps: 7, tie: stuck(H), colour: () => GOLD, gold: () => 1 });
  }
  // tongue
  rod(m, { pts: [[0, -1.9, Z + 2.5], [0, -1.7, Z + 5.6], [0, -1.6, Z + 8.6], [0, -1.4, Z + 10]], r: [0.8, 0.75, 0.5, 0.05], wide: 1.5, n: 8, steps: 10, tie: stuck(J), colour: () => 0x8f3040, lamp: [LAMPS.maw, 0.6] });
  // the crown: gold blades between the horns, round a stone of light
  for (let k = -3; k <= 3; k++) {
    const e = Math.abs(k),
      root: P3 = [k * 0.62, 2.7 - e * 0.12, Z + 0.4 - e * 0.35],
      tall = 5.6 - e * 0.95;
    rod(m, {
      pts: [root, [root[0] * 1.35, root[1] + tall * 0.5, root[2] - tall * 0.28], [root[0] * 1.7, root[1] + tall, root[2] - tall * 0.72]],
      r: [0.42, 0.5, 0.02],
      wide: 1.35,
      n: 6,
      steps: 8,
      tie: stuck(H),
      gold: () => 1,
      lay: (_, t) => [0, -tall * 0.92 * t, -tall * 0.25 * t, CROWN],
    });
  }
  const stone = new THREE.OctahedronGeometry(1, 1),
    q = stone.attributes.position,
    ids = Array.from({ length: q.count }, (_, i) => {
      const n = V3(q.getX(i), q.getY(i), q.getZ(i));
      return m.add({ p: V3(n.x * 0.55, n.y * 0.4 + 3.15, n.z * 0.95 + Z + 2.7), n, tie: [[H, 1]], lamp: [LAMPS.brow, 1], colour: 0x224455 });
    });
  for (let i = 0; i < ids.length; i += 3) m.faces.push(ids[i], ids[i + 1], ids[i + 2]);
}

/** Paws and claws. */
function paws(m: Mesher) {
  BONES.legs.forEach((leg, at) => {
    const { joints, side, fore } = leg,
      toe = TOES[at],
      ankle = joints[fore ? 2 : 3],
      toes = joints[fore ? 3 : 4],
      a = REST[ankle],
      k = fore ? 1 : 1.12,
      foot: Rod['tie'] = p => {
        const w = smooth(REST[toes].z - 0.8, REST[toes].z + 0.8, p.z);
        return [
          [ankle, 1 - w],
          [toes, w],
        ];
      },
      y0 = SOLE;
    // the pad
    rod(m, { pts: [[a.x, a.y + 0.7, a.z - 0.6], [a.x, y0 + 1.25, a.z + 0.7], [a.x, y0 + 1, a.z + 2.8 * k]], r: [1.05, 1.35, 1.05], wide: 1.3, n: 9, steps: 8, tie: foot, colour: () => IVORY });
    DIGITS.forEach((_, d) => {
      const q = (f: number, h: number) => onToe(leg, d, f, h),
        bones = toe.digits[d],
        [o, e] = [V3(...q(0, 0)), V3(...q(1, 0))],
        way = e.sub(o),
        tie: Rod['tie'] = p => {
          const f = V3(0, 0, 0).subVectors(p, o).setY(0).dot(way) / way.lengthSq(),
            [w0, w1, w2] = [smooth(-0.6, 0.6, f), smooth(1.3, 2.5, f), smooth(2.9, 3.7, f)];
          return [
            [toes, 1 - w0],
            [bones[0], w0 - w1],
            [bones[1], w1 - w2],
            [bones[2], w2],
          ];
        };
      rod(m, { pts: [q(0, 1.15), q(1.5, 1.75), q(3, 0.95), q(4, 0.75)], r: [0.85, 0.82, 0.68, 0.5], n: 7, steps: 10, tie, colour: t => (t > 0.55 ? IVORY : BONE) });
      rod(m, { pts: [q(3.3, 0.95), q(4.5, 1.15), q(5.6, 0.5), q(6.1, -0.5)], r: [0.6, 0.5, 0.3, 0.01], n: 7, steps: 8, tie, gold: () => 1 });
    });
    // and one behind
    const b = (f: number, h: number): P3 => [a.x - side * f * 0.35, y0 + h, a.z - 0.4 - f];
    rod(m, { pts: [b(0, 1.5), b(1.2, 1.5), b(2.2, 1), b(3, -0.3)], r: [0.75, 0.55, 0.38, 0.01], n: 6, steps: 8, tie: stuck(toe.spur), gold: t => (t > 0.4 ? 1 : 0), colour: () => IVORY });
    // a gold band above the paw, and a spur at the elbow or knee
    const up = REST[joints[fore ? 1 : 2]],
      band = (t: number, r: number) => {
        const c = V3(0, 0, 0).lerpVectors(a, up, t),
          d = V3(0, 0, 0).subVectors(up, a).normalize();
        rod(m, { pts: [c.clone().addScaledVector(d, -0.55), c, c.clone().addScaledVector(d, 0.55)].map(v => v.toArray() as unknown as P3), r: [r * 0.94, r * 1.08, r * 0.94], n: 12, steps: 4, tie: p => chain(p, joints.slice(0, 4), 2.4), gold: () => 1 });
      };
    band(fore ? 0.16 : 0.42, fore ? 1.36 : 1.28);
    const e = REST[joints[1]],
      dir = fore ? -1 : 1;
    rod(m, { pts: [[e.x + side * 0.3, e.y + 0.4, e.z + dir * 0.6], [e.x + side * 0.7, e.y + 0.7, e.z + dir * 2.4], [e.x + side * 0.9, e.y + 1.9, e.z + dir * 4]], r: [0.95, 0.62, 0.02], n: 7, steps: 8, tie: p => chain(p, joints.slice(0, 4), 2.4), colour: () => IVORY, gold: t => (t > 0.45 ? 1 : 0) });
  });
}

/** The crest: one line of blades down its back, tall on the neck and shoulders, small on the tail. */
function crest(m: Mesher) {
  let z = HEAD_Z - 3.4;
  while (z > TIP_Z + 5) {
    const [w, h, y] = build(z),
      k = z > 4 ? lerp(0.9, 1.12, smooth(HEAD_Z, 8, z)) : lerp(0.26, 1.1, smooth(TIP_Z, 2, z)) * (z < -4 && z > -20 ? 0.92 : 1),
      tall = 4.6 * k,
      top = y + h * 0.95,
      zz = z,
      on = zone(z);
    rod(m, {
      pts: [[0, top - 0.5 * k, z + 1.3 * k], [0, top + tall * 0.42, z - 0.5 * k], [0, top + tall * 0.86, z - 2.5 * k], [0, top + tall, z - 4.4 * k]],
      r: [0.95 * k, 0.85 * k, 0.42 * k, 0.01],
      wide: 0.42,
      n: 8,
      steps: 9,
      tie: p => spine(Math.min(zz + 0.6, Math.max(p.z, zz - 1.2))),
      colour: t => (t < 0.42 ? 0x2f9ea6 : IVORY),
      gold: t => (t > 0.62 ? 1 : 0),
      lay: (p, t) => [0, -(p.y - top) * 0.72 * t, -tall * 0.42 * t, on],
    });
    z -= 2.7 * k + 0.35 * w * 0.3;
  }
}

/* ---------- webs ---------- */
/** A web of skin between two lines of points, each tied to bones of its own. It hangs a little between them, and is cut in a
    curve along its far edge. */
function web(m: Mesher, A: (t: number) => { p: THREE.Vector3; tie: Tie }, B: (t: number) => { p: THREE.Vector3; tie: Tie }, o: { along: number; across: number; sag: number; cut: number; id: number; lay?: (u: number, t: number) => readonly [number, number, number, number]; flip?: boolean; near?: number }) {
  const rows: number[][] = [];
  for (let i = 0; i <= o.along; i++) {
    const t0 = lerp(o.near ?? 0, 1, i / o.along),
      line: number[] = [];
    for (let k = 0; k <= o.across; k++) {
      const u = k / o.across,
        hang = 4 * u * (1 - u),
        t = t0 * (1 - o.cut * hang * t0 * t0),
        a = A(t),
        b = B(t),
        p = a.p.clone().lerp(b.p, u);
      p.y -= hang * o.sag * t0;
      const tie = [...a.tie.map(([q, w]) => [q, w * (1 - u)] as const), ...b.tie.map(([q, w]) => [q, w * u] as const)];
      line.push(m.add({ p, n: V3(0, 1, 0), tie, skin: [u, t0, 1 - i / o.along, o.id], lay: o.lay?.(u, t0) }));
    }
    rows.push(line);
  }
  for (let i = 0; i < o.along; i++)
    for (let k = 0; k < o.across; k++) {
      const [a, b, c, d] = [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]];
      if (o.flip) m.quad(a, d, c, b);
      else m.quad(a, b, c, d);
    }
}
/** Along a chain of bones, in their rest pose. */
const line = (bones: readonly number[]) => (t: number) => {
  const f = clamp(t, 0, 1) * (bones.length - 1),
    i = Math.min(bones.length - 2, Math.floor(f)),
    k = f - i,
    p = REST[bones[i]].clone().lerp(REST[bones[i + 1]], k);
  // each joint bends a little on either side of itself
  const next = i < bones.length - 2 ? 0.5 * smooth(0.6, 1, k) : 0,
    prev = i ? 0.5 * (1 - smooth(0, 0.4, k)) : 0;
  return {
    p,
    tie: [
      [bones[i], 1 - next - prev],
      [bones[i + 1], next],
      [bones[Math.max(0, i - 1)], prev],
    ] as Tie,
  };
};
/** Wings: arms and fingers go in with the hide, the skin between them in a mesh of its own. */
function wings(m: Mesher, w: Mesher) {
  for (const W of BONES.wings) {
    const s = W.side,
      arm = W.arm.map(at),
      wrist = arm[2];
    rod(m, {
      pts: [lerp3(arm[0], arm[1], 0.45 / WIDE), lerp3(arm[0], arm[1], 0.75), arm[1], lerp3(arm[1], arm[2], 0.3), lerp3(arm[1], arm[2], 0.7), wrist, [wrist[0] + s * 1.4, wrist[1], wrist[2] + 0.5]],
      r: [1.35, 1.25, 1.4, 1.5, 0.98, 1.12, 0.3].map(r => r * STOUT),
      n: 10,
      steps: 30,
      tie: p => chain(p, [...W.arm, W.fingers[0][1]], 2.6),
      skin: (a, t) => [((a / TAU) * 8 + 80) % 80, t * 20 * WIDE, 0.9, 0.55],
    });
    // the thumb: a hooked claw at the wrist, which it climbs with
    rod(m, { pts: [[wrist[0], wrist[1] + 0.2, wrist[2] + 0.6], [wrist[0] - s * 0.4, wrist[1] + 0.9, wrist[2] + 3], [wrist[0] + s * 0.5, wrist[1] + 0.5, wrist[2] + 5.2], [wrist[0] + s * 1.6, wrist[1] - 0.9, wrist[2] + 6.4]], r: [0.85, 0.7, 0.4, 0.01], n: 8, steps: 12, tie: stuck(W.arm[1]), colour: () => IVORY, gold: t => (t > 0.45 ? 1 : 0) });
    // gold at elbow and wrist
    for (const [i, r] of [
      [1, 1.62 * STOUT],
      [2, 1.36 * STOUT],
    ] as const) {
      const c = V3(...arm[i]),
        d = V3(...arm[i]).sub(V3(...arm[i - 1])).normalize();
      rod(m, { pts: [-0.6, 0, 0.6].map(q => c.clone().addScaledVector(d, q - 0.9).toArray() as unknown as P3), r: [r * 0.92, r * 1.05, r * 0.92], n: 12, steps: 4, tie: p => chain(p, [...W.arm, W.fingers[0][1]], 2.6), gold: () => 1 });
    }
    W.fingers.forEach((f, n) => {
      const L = line(f);
      rod(m, {
        pts: [0, 0.2, 0.333, 0.5, 0.667, 0.85, 1, 1.0].map((t, i) => {
          const p = L(t).p;
          if (i === 7) p.add(L(1).p.clone().sub(L(0.9).p).multiplyScalar(0.9));
          return p.toArray() as unknown as P3;
        }),
        r: [0.82, 0.62, 0.66, 0.44, 0.46, 0.3, 0.24, 0.01].map(r => r * STOUT * (n ? 0.92 : 1.12)),
        n: 7,
        steps: 28,
        tie: (_, t) => L(t * 1.0).tie,
        colour: () => IVORY,
        gold: t => (t > 0.86 || Math.abs(t - 0.3) < 0.02 || Math.abs(t - 0.58) < 0.02 ? 1 : 0),
      });
    });
    // the skin: from finger to finger, and from the last one in to the flank as far back as the hips
    const flip = s > 0;
    for (let n = 0; n < FINGERS - 1; n++) web(w, line(W.fingers[n]), line(W.fingers[n + 1]), { along: 12, across: 8, sag: 1.1 * WIDE, cut: n ? 0.2 : 0.24, id: n, flip });
    const last = line(W.fingers[FINGERS - 1]),
      edge = (u: number) => {
        // the front edge of the inner web runs along the arm, from the wrist in to the shoulder
        const f = clamp(u, 0, 1) * 2,
          i = f < 1 ? 1 : 0,
          k = f < 1 ? f : f - 1,
          p = REST[W.arm[i + 1]].clone().lerp(REST[W.arm[i]], k);
        return { p, tie: chain(p, W.arm, 3) };
      },
      flank = (t: number) => {
        const z = lerp(0.5, -17.5, t),
          [bw, bh, by] = build(z);
        return { p: V3(s * bw * 0.8, by + bh * 0.56, z), tie: spine(z) };
      },
      along = 14,
      across = 14,
      rows: number[][] = [];
    for (let i = 0; i <= along; i++) {
      const t0 = i / along,
        cells: number[] = [];
      for (let k = 0; k <= across; k++) {
        const u = k / across,
          hang = 4 * u * (1 - u),
          t = t0 * (1 - 0.27 * hang * t0 * t0),
          top = edge(u),
          a = last(t),
          b = flank(t),
          // back from the arm, as far as the finger reaches on one side and the flank on the other
          foot = a.p.clone().lerp(b.p, u),
          bow = top.p.clone().sub(REST[W.arm[2]].clone().lerp(flank(0).p, u)),
          p = foot.addScaledVector(bow, 1 - t);
        p.y -= hang * 1.6 * WIDE * t0;
        const lead = (1 - t) ** 2,
          tie: Tie = [...top.tie.map(([q, x]) => [q, x * lead] as const), ...a.tie.map(([q, x]) => [q, x * (1 - u) * (1 - lead)] as const), ...b.tie.map(([q, x]) => [q, x * u * (1 - lead)] as const)],
          sum = new Map<number, number>();
        for (const [q, x] of tie) sum.set(q, (sum.get(q) ?? 0) + x);
        cells.push(w.add({ p, n: V3(0, 1, 0), tie: [...sum], skin: [u, t0, 1 - t0, 3] }));
      }
      rows.push(cells);
    }
    for (let i = 0; i < along; i++)
      for (let k = 0; k < across; k++) {
        const [a, b, c, d] = [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]];
        if (flip) w.quad(a, d, c, b);
        else w.quad(a, b, c, d);
      }
  }
}
const lerp3 = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** How long each spine of the frill is: the longest stand up behind the horns. */
export const FRILL_LONG = [7.5, 9.5, 11.5, 12.5, 11];
/** The frill: long spines round the back of its head with a web between them, drawn here lying straight back along the neck. */
function frill(m: Mesher, w: Mesher) {
  BONES.frill.forEach((bones, q) => {
    const s = sides[q],
      spineOf = (i: number) => (t: number) => {
        const p = REST[bones[i]].clone();
        p.z -= t * FRILL_LONG[i];
        return { p, tie: [[bones[i], 1]] as Tie };
      };
    bones.forEach((b, i) => {
      const L = spineOf(i);
      rod(m, { pts: [0, 0.35, 0.7, 1.12].map(t => L(t).p.toArray() as unknown as P3), r: [0.42, 0.34, 0.22, 0.01], n: 6, steps: 10, tie: stuck(b), colour: () => IVORY, gold: t => (t > 0.66 || t < 0.16 ? 1 : 0) });
    });
    for (let i = 0; i < FRILL - 1; i++) web(w, spineOf(i), spineOf(i + 1), { along: 7, across: 4, sag: 0, cut: 0.26, id: 5, flip: s < 0 });
    // and across the crown, from one side to the other
    if (!q) {
      const other = BONES.frill[1][FRILL - 1];
      web(w, spineOf(FRILL - 1), t => {
        const p = REST[other].clone();
        p.z -= t * FRILL_LONG[FRILL - 1];
        return { p, tie: [[other, 1]] as Tie };
      }, { along: 7, across: 4, sag: 0, cut: 0.2, id: 5 });
    }
  });
}
/** The end of the tail: a long gold point with a leaf of web on each side, like the head of a spear. */
export const TAIL_BLADE = 11;
function blade(m: Mesher, w: Mesher) {
  const end = BONES.tail[TAIL],
    Z = TIP_Z,
    B = TAIL_BLADE;
  rod(m, { pts: [[0, 0, Z + 4], [0, 0.1, Z + 1], [0, 0, Z - 3], [0, 0, Z - 7.5], [0, 0, Z - B]], r: [0.72, 0.86, 0.6, 0.36, 0.01], wide: 1.25, n: 8, steps: 18, tie: p => spine(p.z), gold: () => 1 });
  for (const s of sides) {
    const rib = (x: number, z: number) => (t: number) => ({ p: V3(s * x * Math.sin(t * 1.35) * 1.02, 0, Z + 1.4 + (z - 1.4) * t ** 1.25), tie: [[end, 1]] as Tie }),
      ribs = [rib(0.05, -B + 1.2), rib(2.9, -8.2), rib(4.7, -4.6), rib(4.9, -0.4)],
      // folded, they lie in along the point
      shut = (p: THREE.Vector3): [number, number, number, number] => [-p.x * 0.72, 0, -Math.abs(p.x) * 0.35, 3];
    ribs.forEach((L, i) => i && rod(m, { pts: [0, 0.33, 0.66, 1, 1.12].map(t => L(t).p.toArray() as unknown as P3), r: [0.36, 0.28, 0.2, 0.1, 0.01], n: 5, steps: 12, tie: stuck(end), gold: t => (t > 0.55 ? 1 : 0), colour: () => IVORY, lay: p => shut(p) }));
    for (let i = 0; i < 3; i++) web(w, ribs[i], ribs[i + 1], { along: 7, across: 4, sag: 0, cut: 0.2, id: 6, flip: s > 0, lay: (u, t) => shut(ribs[i](t).p.lerp(ribs[i + 1](t).p, u)) });
  }
}

/* ---------- shaders ---------- */
const lamps = { value: Array.from({ length: 7 }, () => new THREE.Vector3()) };
/** What dragon.ts sets each frame. */
export const HIDE = {
  /** The colour of each of its lights. */
  uLamp: lamps,
  /** How far each stretch of the crest, and the crown, stands up. */
  uRise: { value: [0, 0, 0, 0, 0] },
  /** Fire on its way up from the chest: how much, and its colour. */
  uFire: { value: new THREE.Vector4(0, 1, 0.3, 0.05) },
  /** How hot the lava has left it at the head, shoulders, hips and tail. */
  uHot: { value: new THREE.Vector4(0, 0, 0, 0) },
  /** How awake the light in its wings is: 0 bound, 1 its own. */
  uWake: { value: 0 },
  /** Its eyes: which way they look, forward and up, and how wide the slit is. */
  uGaze: { value: new THREE.Vector3(0.5, 0, 0.3) },
  /** How far down the upper lid is, how far up the lower one is, and how far the upper one slants down to the front. */
  uLid: { value: new THREE.Vector3(0, 0, 0) },
  /** How far the void has got into it from the collar at its neck, and from each of the others, front to back. */
  uCurse: { value: [0, 0, 0, 0, 0] },
  /** How fiercely the void burns at its edge, which is when it is losing ground. */
  uSear: { value: 0 },
  /** Who looks out of its eyes: 0 itself, 1 the void. */
  uGone: { value: 0 },
};
/** Where the collar at its neck sits (`NAPE` in shackles.ts, which reads this file). */
const CHOKE = 25.9;
const VERT = /* glsl */ `
  attribute vec4 aSkin, aLay;
  attribute vec2 aLamp;
  uniform vec3 uLamp[7];
  uniform float uRise[5];
  uniform vec4 uHot;
  uniform float uCurse[5];
  varying float vCurse; // how much of it the void has here
  varying vec4 vSkin;
  varying vec3 vLampC;
  varying vec2 vAlong; // where along the body, and how hot it is there
  varying vec3 vRest; // where it is while the Dragon stands at rest, so that what is drawn there stays with it
`;
const VERT_AT = /* glsl */ `
  #include <begin_vertex>
  transformed += aLay.xyz * (1. - uRise[int(aLay.w + .5)]);
  vSkin = aSkin;
  vLampC = uLamp[int(aLamp.x + .5)] * aLamp.y;
  vRest = position;
  vAlong.x = position.z;
  float zz = position.z;
  vAlong.y = zz > 6. ? mix(uHot.y, uHot.x, smoothstep(6., 28., zz)) : zz > -19. ? mix(uHot.z, uHot.y, smoothstep(-19., 6., zz)) : mix(uHot.w, uHot.z, smoothstep(-52., -19., zz));
  {
    // the void spreads from each collar along the body and down the legs, from the shoulders out along the wings, and round the eyes
    float down = max(0., -position.y - 7.) * 1.1, wing = smoothstep(7., 10., abs(position.x)) * step(zz, 18.);
    vCurse = uCurse[0] * (1. - max((zz - ${CHOKE}) / 15., (${CHOKE} - zz) / 26.)); // its face stays its own colour, or it has none
    vCurse = max(vCurse, uCurse[1] * (1. - (abs(zz - 9.5) + down) / 26.));
    vCurse = max(vCurse, uCurse[2] * (1. - (abs(zz + 14.6) + down) / 26.));
    vCurse = max(vCurse, uCurse[3] * (1. - (abs(zz + 29.5) + down) / 24.));
    vCurse = max(vCurse, uCurse[4] * (1. - abs(zz + 46.) / 42.));
    vCurse = max(0., mix(vCurse, uCurse[2] * (1. - (abs(position.x) - 7.) / ${(46 * WIDE).toFixed(1)}), wing));
    vCurse += uCurse[0] * .42 * smoothstep(3.4, .8, length((vec3(abs(position.x), position.yz) - vec3(${EYE[0]}, ${EYE[1]}, ${(HEAD_Z + EYE[2]).toFixed(2)})) * vec3(1., 1.3, .7)));
  }
`;
/** The void in its hide, for both skins. It is the same dark and the same stars as in the shackles (`GL_VOID` in titan.ts), told with less work:
    a full attack fills half of an upright phone with this. `inkOf` says how far inside a stain a point is, above 0, and `CURSED` colours it. */
const GL_CURSE = /* glsl */ `
  varying float vCurse;
  uniform float uSear;
  float inkOf(vec3 at, float along){
    // lumps to spread by, and the net of threads that lies in the same picture for the fine black veins it sends ahead of itself
    vec2 m = texture2D(uFume, (at.xz * .38 + at.y * vec2(.28, -.31)) * ${(1 / ACROSS).toFixed(5)}).rg;
    return vCurse * .98 - m.r * .75 - fume(at.zy * .9 + at.x * vec2(.4, .7)) * .35 + along + .34 * m.g * smoothstep(.08, .4, vCurse);
  }
  vec3 voidIn(vec3 d, float t){
    vec2 p = d.xy / (1.2 + abs(d.z)) * 3.;
    vec2 m = texture2D(uFume, (p * 2.2 + vec2(t * .05, -t * .08)) * ${(1 / ACROSS).toFixed(5)}).rg;
    vec3 c = vec3(.003, .003, .010) + mix(vec3(.012, .014, .10), vec3(.05, .02, .17), m.g) * smoothstep(.5, .9, m.r);
    vec2 g = p * 11., f = fract(g) - .5;
    g = mod(floor(g), 97.);
    float h = fract(sin(dot(g, vec2(41.3, 289.1))) * 43758.5453);
    f += (vec2(fract(h * 17.), fract(h * 91.)) - .5) * .7;
    return c + vec3(1.5, 1.4, 2.1) * smoothstep(.13, .03, length(f)) * step(.6, h) * (.45 + .55 * sin(t * (1.5 + h * 3.) + h * 40.));
  }
`;
const FRAG = /* glsl */ `
  varying vec4 vSkin;
  varying vec3 vLampC;
  varying vec2 vAlong;
  varying vec3 vRest;
  uniform vec4 uFire;
  uniform float uScaleTime;
  uniform vec3 uGaze, uLid;
  uniform float uGone;
  float skHash(vec2 p){ return fract(sin(dot(mod(p, 97.), vec2(41.3, 289.1))) * 43758.5453); }
  // One scale over the next, like tiles: each is a shield with a keel, rooted under the one in front of it.
  // Gives its height, how near the point is to its rim, how near to the shadow under the one in front, and which it is.
  vec4 scaleAt(vec2 p){
    float row = floor(p.y), n;
    vec2 f;
    #define SK_LONG(x) (1.02 + .62 * (1. - pow(min(abs(x) * 2., 1.), 1.7)))
    float back = row - 1.;
    n = p.x + .5 * mod(back, 2.);
    f = vec2(fract(n) - .5, p.y - back);
    float far = SK_LONG(f.x) - f.y, gap = -far;
    if (far < 0.) {
      back = row;
      n = p.x + .5 * mod(back, 2.);
      f = vec2(fract(n) - .5, p.y - back);
      far = SK_LONG(f.x) - f.y;
    } else gap = 1.;
    float keel = 1. - abs(f.x) * 2.;
    return vec4(.35 + .4 * f.y + .35 * keel * smoothstep(0., .5, far), far, gap, skHash(vec2(floor(n), back)));
  }
`;
/** Runs once the base colour is known, ahead of the patina's own layers. */
const FRAG_SCALES = /* glsl */ `
  #include <color_fragment>
  float skH = .5, skGold = 0., skGap = 0., skSheen = 0., skFine = .5;
  float skShow = vSkin.z * (1. - smoothstep(.3, .75, max(fwidth(vSkin.x), fwidth(vSkin.y))));
  float skEye = 1.;
  if (vSkin.w > 5.) {
    // an eye: a slit in a bright ring, on a dark ball, behind lids that close over it
    vec2 e = vSkin.xy, at = vec2(e.x * 1.12, e.y * .48) - uGaze.xy * vec2(.5, .16);
    float ring = length(at) / .5;
    skEye = .05 + 2.3 * smoothstep(1.05, .8, ring) * (.35 + .65 * smoothstep(.25, .9, ring));
    skEye *= smoothstep(.75, 1.25, length(at / vec2(mix(.05, .17, uGaze.z), .5)));
    float open = smoothstep(0., .16, 1.05 - uLid.x * 2.1 - uLid.z * e.x - e.y) * smoothstep(0., .16, e.y + 1.05 - uLid.y * 2.1);
    // the void has no pupil: the whole of the eye burns, unsteadily
    float burn = fume(e * 1.3 + vec2(0., -uScaleTime * 1.6));
    skEye = mix(skEye, (.55 + 1.5 * burn) * smoothstep(1.25, .5, length(e * vec2(.8, 1.))), smoothstep(burn * .6, burn * .6 + .3, uGone * 1.1));
    skEye *= open;
    diffuseColor.rgb = mix(vec3(.035, .19, .24), vec3(.02, .02, .04), open);
  } else if (vSkin.z > .001) {
    vec4 s = scaleAt(vSkin.xy);
    float tone = vSkin.w, belly = smoothstep(.25, .6, -tone);
    // broad plates under it, one across the whole belly to every row and a half
    float b = fract(vSkin.y * .62);
    vec4 plate = vec4(.3 + .6 * smoothstep(0., .85, b) - .5 * smoothstep(.88, 1., b), (1. - b) * 1.6, b * 1.6, .5);
    s = mix(s, plate, step(.5, belly));
    // the colour goes over from back to flank scale by scale, not in a wash
    float dye = smoothstep(.34, .52, tone + (s.w - .5) * .34 * skShow);
    vec3 pale = mix(vec3(.90, .84, .72), vec3(.96, .92, .84), s.w), deep = mix(vec3(.022, .235, .30), vec3(.05, .42, .44), s.w);
    deep = mix(deep, vec3(.012, .115, .21), smoothstep(.72, 1., tone + (s.w - .5) * .3));
    vec3 c = mix(pale, deep, dye);
    c = mix(c, vec3(.93, .83, .62), belly);
    // each scale has a grain of its own that runs out to the rim, and the dark ones turn violet as they turn away, like oil on water
    skFine = fume(vec2(vSkin.x * 7., vSkin.y * 1.7) + s.w * 9.);
    c *= .72 + .56 * skFine;
    float away = 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)));
    c = mix(c, c * vec3(1.5, .75, 1.7) + vec3(.03, .0, .07), dye * smoothstep(.25, .85, away + (s.w - .5) * .3) * .75);
    skSheen = mix(.12, .34, dye) * (.4 + skFine);
    c *= 1. - .5 * skShow * smoothstep(.22, 0., s.z) - .1 * skShow * (1. - s.x);
    diffuseColor.rgb *= mix(vec3(.86, .8, .7), c, min(1., vSkin.z * 4.));
    skH = s.x + (skFine - .5) * .3;
    // gold at the rims: bright down the back, a thread on the flanks, and along every plate of the belly
    float rim = smoothstep(mix(.09, .2, max(dye, belly * .8)), .03, s.y);
    skGold = rim * skShow * mix(.55, 1., max(dye, belly));
    skGap = skShow * smoothstep(.3, 0., s.z);
  } else {
    // horn, claw and bone: grain drawn out along it, and veins of gold like those in marble
    skFine = fume(vec2((vRest.x + vRest.y * .8) * 1.9, vRest.z * .7 + vRest.y * .5));
    diffuseColor.rgb *= .66 + .62 * skFine;
    skGold = smoothstep(.45, .9, thread(vRest.xy * 1.3 + vRest.z * vec2(.6, -.8))) * .7;
    skSheen = .2 * skFine;
  }
  float ckInk = -1., ckDrain = 0.;
  if (vCurse > .001 && vSkin.w < 5.) {
    ckInk = inkOf(vRest, skGap * .16);
    ckDrain = smoothstep(.0, .3, vCurse);
    float grey = dot(diffuseColor.rgb, vec3(.3, .55, .15));
    diffuseColor.rgb = mix(diffuseColor.rgb, (grey * .62 + .03) * vec3(.80, .78, 1.), ckDrain * .85);
    skGold *= 1. - .6 * ckDrain;
  }
`;
/** Lays the void over whatever is there: black, with a thin violet edge that burns bright when it is driven back. */
const CURSED = /* glsl */ `
  float ckDark = 0.;
  if (ckInk > -.25) {
    float ink = ckDark = smoothstep(0., .05, ckInk), edge = smoothstep(.05 + .02 * uSear, 0., abs(ckInk - .01));
    diffuseColor.rgb *= 1. - ink;
    totalEmissiveRadiance *= 1. - ink;
    roughnessFactor = mix(roughnessFactor, 1., ink);
    metalnessFactor *= 1. - ink;
    if (ink > 0.) {
      // the cold light along its outline is all that gives a black thing a shape
      vec3 to = normalize(vViewPosition);
      float rim = pow(1. - clamp(abs(dot(to, normal)), 0., 1.), 2.8);
      totalEmissiveRadiance += ink * (voidIn(inverseTransformDirection(-to, viewMatrix), uScaleTime) + vec3(.20, .16, .85) * rim * .8);
    }
    totalEmissiveRadiance += edge * mix(vec3(.24, .14, .95), vec3(.5, 1.5, 1.7), uSear) * (.75 + .25 * sin(uScaleTime * 2.1 + vCurse * 14.));
  }
`;
/** How big the runes down its sides are: rows of scales, and scales across, to a unit of a rune's box. */
const MARK = { row: 0.62, scale: 0.85 };
const FRAG_LIT = /* glsl */ `
  #include <emissivemap_fragment>
  ${CURSED}
  {
    // the thread of runes down each side: a line, and a rune on it every few scales. They run from the neck back on its left, and from the tail forward on its right
    bool left = vSkin.x < ${(ROUND / 2).toFixed(1)};
    float side = left ? vSkin.x - ${(ROUND * 0.285).toFixed(2)} : ${(ROUND * 0.715).toFixed(2)} - vSkin.x, along = vSkin.y / 5., way = left ? 1. : -1.;
    int nth = int(mod(floor(along), ${SCALES.length}.)), cut = scaled(left ? nth : ${SCALES.length - 1} - nth);
    vec2 box = vec2(${(5 / MARK.row).toFixed(3)} * way, ${(1 / MARK.scale).toFixed(3)});
    float thread = smoothstep(.17, .06, abs(side)) * (cut == 0 ? 1. : step(${(MARK.row * 1.25).toFixed(2)}, abs(fract(along) - .5) * 5.));
    float mark = rune(cut, vec2(fract(along) - .5, side) * box, vec2(dFdx(along), dFdx(vSkin.x) * way) * box, vec2(dFdy(along), dFdy(vSkin.x) * way) * box);
    float lit_ = vSkin.z > .001 ? max(thread, mark) * vSkin.z : skEye;
    totalEmissiveRadiance += vLampC * lit_ * (.75 + .25 * sin(uScaleTime * 2.4 + vAlong.x * .28));
    if (vSkin.z > .001) {
      // fire shows between the scales on its way up the neck, and lava runs out from under them
      float up = smoothstep(3., 11., vAlong.x) * uFire.x * (.6 + .4 * sin(vAlong.x * .5 - uScaleTime * 13.));
      totalEmissiveRadiance += uFire.yzw * up * (skGap * 3. + .12);
      float hot = vAlong.y * vAlong.y;
      totalEmissiveRadiance += vec3(5.5, 1.35, .12) * hot * (skGap * 1.2 + .22);
    }
  }
`;
/** What the hide and the webs share: gold, shade in the folds, and the light under the clouds. The patina every other stone thing
    in the game wears does a great deal for things that stand on islands, and none of it shows on this. As close as it comes
    when it attacks it can fill half the screen, so whatever is worked out for each point of it has to earn its place. */
const LIT_PARS = /* glsl */ `
  uniform float uWebEcl;
  varying vec2 vMade; // how shut in it is, and how much of it is gold
  varying vec3 vOut; // which way it faces, across and up, and how high up in the world it is
`;
const LIT_GOLD = /* glsl */ `
  float dkDirt = clamp(vMade.x * 1.1 - .32, 0., .8) * .5;
  vec3 dkMetal = vec3(.89, .49, .122) * mix(vec3(1.), vColor.rgb, .35) * mix(vec3(1.), vec3(.55, .46, .37), dkDirt) * (.62 + .7 * dkFine);
  dkMetal = mix(dkMetal, vec3(.20, .17, .24) * (.6 + .7 * dkFine), ckDrain * .8);
  diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(.58, .45, .36), dkDirt), dkMetal, dkGold);
`;
const LIT_AFTER = /* glsl */ `
  float dkOpen = 1. - vMade.x * .92, dkSun = 1. - vMade.x * .6, dkUp = clamp(vOut.y, -1., 1.) * faceDirection;
  reflectedLight.indirectDiffuse *= dkOpen;
  reflectedLight.indirectSpecular *= dkOpen * dkOpen;
  reflectedLight.directDiffuse *= dkSun;
  reflectedLight.directSpecular = min(reflectedLight.directSpecular * dkSun, vec3(1.8));
  // its gold keeps a light of its own where the sky's is gone, and under the clouds the rivers light all of it from beneath
  vec3 dkLight = vec3(.525, .735, .525) * dkGold * (1. - .8 * ckDrain) * dkOpen * (.34 + .66 * max(uWebEcl, smoothstep(-34., -50., vOut.z) * .6)) * (.42 + .58 * smoothstep(-.6, .9, dkUp + .35 * vOut.x));
  dkLight += vec3(2.6, .62, .12) * smoothstep(${(CFG.seaY + 4).toFixed(1)}, ${(CFG.seaY - 24).toFixed(1)}, vOut.z) * (.5 - .5 * dkUp) * (.14 + .92 * (1. - smoothstep(${CFG.lavaY.toFixed(1)}, -62., vOut.z))) * dkOpen;
  reflectedLight.indirectDiffuse += dkLight * BRDF_Lambert(material.diffuseContribution);
  reflectedLight.indirectSpecular += dkLight * RECIPROCAL_PI * material.specularColorBlended * (.35 + .65 * material.roughness);
  // nothing shines on a hole
  reflectedLight.indirectSpecular *= 1. - ckDark;
  reflectedLight.directSpecular *= 1. - ckDark;
`;
const lit = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  Object.assign(sh.uniforms, HIDE, { uRunes: { value: runePage() }, uScaleTime: TIME, uWebEcl: ECL, uFume: FUME });
  sh.vertexShader =
    'attribute vec2 aMade; varying vec2 vMade; varying vec3 vOut;\n' +
    VERT +
    sh.vertexShader
      .replace('#include <begin_vertex>', VERT_AT)
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vMade = aMade;\n  vOut = vec3(normalize(objectNormal).xy, transformed.y);');
  sh.fragmentShader =
    LIT_PARS +
    sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor - dkSheen, .54 - dkFine * .24, dkGold) + dkDirt * .3;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = dkGold;')
      .replace('#include <aomap_fragment>', LIT_AFTER);
};
const skinned = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  lit(sh);
  sh.fragmentShader = FUMES + GL_CURSE + FRAG + glRunes({ scaled: SCALES }) + sh.fragmentShader
    .replace('#include <color_fragment>', `${FRAG_SCALES}\n  float dkGold = max(vMade.y, skGold), dkFine = skFine, dkSheen = skSheen;\n${LIT_GOLD}`)
    .replace('#include <normal_fragment_maps>', `
      if (skShow > .01) normal = perturbNormalArb(-vViewPosition, normal, clamp(vec2(dFdx(skH), dFdy(skH)), -.5, .5) * skShow * .62, faceDirection);`)
    .replace('#include <bumpmap_pars_fragment>', PERTURB)
    .replace('#include <emissivemap_fragment>', FRAG_LIT);
};
/** Tilts the face of a point by how steeply a height changes across the screen there (three.js has it, but only along with a map). */
const PERTURB = /* glsl */ `
  vec3 perturbNormalArb(vec3 at, vec3 n, vec2 d, float side) {
    vec3 x = normalize(dFdx(at)), y = normalize(dFdy(at)), a = cross(y, n), b = cross(n, x);
    float det = dot(x, a) * side;
    return normalize(abs(det) * n - sign(det) * (d.x * a + d.y * b));
  }
`;
/** The webs: thin enough for the light behind them to come through, with veins that carry its own. */
const webbed = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  lit(sh);
  sh.fragmentShader = FUMES + `varying vec4 vSkin; varying vec3 vLampC; varying vec2 vAlong; varying vec3 vRest; uniform float uWake, uScaleTime;\n` + GL_CURSE + sh.fragmentShader
    .replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      float wbV = vSkin.y, wbU = vSkin.x;
      // folds that run out from the root, and veins that branch off the bones
      float fold = .5 + .5 * sin(wbU * 25. + sin(wbV * 5. + vSkin.w) * 1.2);
      float side = min(wbU, 1. - wbU);
      float br = abs(fract(wbV * 7. - side * 5.5 + vSkin.w * .37) - .5) * 2.;
      float vein = smoothstep(.13, .02, br * (.35 + side * 2.2)) * smoothstep(.5, .08, side) * smoothstep(1., .75, wbV);
      vec3 near = vec3(.045, .30, .37), mid = vec3(.05, .50, .50), far = vec3(.62, .78, .62), rim = vec3(.98, .70, .28);
      vec3 web = mix(near, mid, smoothstep(.05, .5, wbV));
      web = mix(web, far, smoothstep(.5, .93, wbV) * .8);
      web = mix(web, rim, smoothstep(.09, .03, vSkin.z));
      web *= .86 + .2 * fold;
      web = mix(web, vec3(.95, .74, .36), vein * .75);
      // stretched skin between them: mottled, creased across the pull, with a net of fine vessels
      float dkFine = fume(vec2(wbU * 10. + vSkin.w * 5., wbV * 17.)), net = thread(vec2(wbU * 7. + vSkin.w * 3., wbV * 13.)) * smoothstep(1., .8, wbV);
      web *= .74 + .5 * dkFine;
      web = mix(web, mix(vec3(.75, .5, .3), vec3(.9, .8, .5), wbV), net * .32);
      float dkSheen = .22 * dkFine;
      float ckInk = -1., ckDrain = 0.;
      if (vCurse > .001) {
        // it runs out along the veins first
        ckInk = inkOf(vRest, vein * .2 - .1);
        ckDrain = smoothstep(0., .25, vCurse);
        web = mix(web, (dot(web, vec3(.3, .55, .15)) * .55 + .02) * vec3(.80, .72, 1.05), ckDrain * .9);
      }
      diffuseColor.rgb *= web;
      float dkGold = 0.;
      ${LIT_GOLD}`)
    .replace('#include <emissivemap_fragment>', /* glsl */ `
      #include <emissivemap_fragment>
      // light from behind it, most where it is thin
      float thin = smoothstep(.1, 1., wbV) * .6 + .25;
      ${CURSED}
      totalEmissiveRadiance += web * thin * (1. - ckDark) * (.34 - .12 * fold) * (faceDirection < 0. ? 1.25 : .8);
      totalEmissiveRadiance += vec3(.35, 1.9, 1.7) * vein * uWake * (.55 + .45 * sin(uScaleTime * 1.9 - wbV * 6.));
      totalEmissiveRadiance += vec3(5., 1.3, .15) * vAlong.y * vAlong.y * (.12 + vein * .5);`);
};

/** The whole of it, ready to be hung on its bones: the hide and the webs. */
export function dragonSkin() {
  brew();
  const m = new Mesher(),
    w = new Mesher();
  body(m);
  skull(m, false);
  skull(m, true);
  headgear(m);
  paws(m);
  crest(m);
  wings(m, w);
  frill(m, w);
  blade(m, w);
  const hideG = m.done(),
    webG = w.done();
  webG.computeVertexNormals();
  const made = (params: THREE.MeshStandardMaterialParameters, patch: typeof lit, key: string) => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...params });
    mat.onBeforeCompile = patch;
    mat.customProgramCacheKey = () => key;
    return mat;
  };
  return {
    hide: hideG,
    web: webG,
    stone: made({ emissive: 0x8fd0ea, emissiveIntensity: 0, roughness: 0.8 }, skinned, 'dragon'),
    skin: made({ side: THREE.DoubleSide, roughness: 0.75 }, webbed, 'dragonweb'),
  };
}
