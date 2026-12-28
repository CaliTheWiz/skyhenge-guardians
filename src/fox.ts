/* SKYHENGE GUARDIANS / fox.ts
   Ninetail: a nine-tailed fox of broken midnight stone. It has a real fox's bones, and everything it does is a pose of those
   bones or a stride between poses: it stands, looks about, sits, stretches, walks, trots, gallops, leaps and pounces. The same
   animal is the Shard's skin, the runaway at home and what waits in the wood. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, seeded, smooth } from './config';
import { patinaMaterial } from './patina';
import { beam, facetsLit, middle, rough, shatter, slice, split, wrap } from './shard';
import { Yard, facets, sides } from './yard';
import { ghost } from './foxfire';
import type { Face } from './shard';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches,
  SIZE = 0.9,
  X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  WHITE = 0xffffff,
  /** Where its paws stand, under the middle of its chest. */
  GROUND = -2.35;
export const FOX_GROUND = GROUND * SIZE;

/* ---------- its bones, standing ---------- */
type Joint = 'pelvis' | 'loin' | 'chest' | 'neck' | 'head' | 'earL' | 'earR' | LegBone;
type LegId = 'fl' | 'fr' | 'hl' | 'hr';
type LegBone = `${LegId}${0 | 1 | 2 | 3}`;
interface Leg {
  readonly id: LegId;
  readonly k: number;
  readonly hind: boolean;
  /** Shoulder, elbow, wrist, paw; or hip, knee, hock, paw. */
  readonly rest: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  readonly a: number;
  readonly b: number;
}
const LEGS: readonly Leg[] = sides.flatMap(k =>
  [false, true].map((hind): Leg => {
    const rest = hind
      ? ([V(k * 0.4, 0.1, 1.45), V(k * 0.5, -0.72, 0.95), V(k * 0.44, -1.45, 1.95), V(k * 0.44, GROUND + 0.1, 1.6)] as const)
      : ([V(k * 0.4, -0.05, -1.45), V(k * 0.46, -0.85, -1.02), V(k * 0.42, -1.72, -1.28), V(k * 0.42, GROUND + 0.1, -1.38)] as const);
    return { id: `${hind ? 'h' : 'f'}${k < 0 ? 'l' : 'r'}`, k, hind, rest, a: rest[0].distanceTo(rest[1]), b: rest[1].distanceTo(rest[2]) };
  }),
);
const REST: Record<Joint, THREE.Vector3> = {
  pelvis: V(0, 0.28, 0.3),
  loin: V(0, 0.28, 0.3),
  chest: V(0, 0.28, 0.3),
  neck: V(0, 0.45, -1.85),
  head: V(0, 1.42, -2.5),
  earL: V(-0.32, 1.86, -2.55),
  earR: V(0.32, 1.86, -2.55),
  ...(Object.fromEntries(LEGS.flatMap(l => l.rest.map((p, i) => [`${l.id}${i}`, p]))) as Record<LegBone, THREE.Vector3>),
};
const JOINTS = Object.keys(REST) as Joint[];

/* ---------- its body, whole, before it is broken ---------- */
interface Part {
  readonly on: Joint;
  readonly solid: (q: () => number) => Face[];
  readonly count: number;
  readonly stones: readonly number[];
  readonly stray: number;
}
const COAT = [0x2f2d56, 0x3d3670, 0x272a4e, 0x483f7e, 0x584c90],
  SOCKS = [0x17142a, 0x1e1a36, 0x131122],
  PALE = [0xe6def6, 0xd2c6ee, 0xf3ecfb];
type P3 = readonly [number, number, number];
const lump = (pts: readonly P3[], by = 0.05) => (q: () => number) => wrap(rough(pts, q, by));
/** A long solid from one joint to the next, cut clean across at both ends so that light shows in the joints. */
const bone = (a: THREE.Vector3, b: THREE.Vector3, wa: number, wb: number, deep = 1.35) => (q: () => number) => {
  const n = b.clone().sub(a),
    L = n.length();
  n.divideScalar(L);
  const f = X.clone().cross(n).normalize(),
    ring = (at: THREE.Vector3, w: number, out: number) =>
      [[1, 0], [0.3, 1], [-0.9, 0.35], [-0.5, -0.95], [0.6, -0.8]].map(([x, z]) => at.clone().addScaledVector(n, out).addScaledVector(X, x * w).addScaledVector(f, z * w * deep)); // prettier-ignore
  const all = [...ring(a, wa, -wa * 0.7), ...ring(b, wb, wb * 0.7)].map(p => p.add(V(q() - 0.5, q() - 0.5, q() - 0.5).multiplyScalar(0.03)));
  return slice(slice(wrap(all), n, n.dot(b) + wb * 0.3), n.clone().negate(), -(n.dot(a) - wa * 0.3));
};
/** A tuft of fur: one spike of stone. */
const tuft = (at: P3, to: P3, w: number) =>
  lump([[at[0] - w, at[1], at[2]], [at[0] + w, at[1] + 0.03, at[2]], [at[0], at[1] + w * 0.7, at[2] + w * 0.6], [at[0], at[1] - w * 0.7, at[2] + w * 0.4], to], 0.02); // prettier-ignore
const PARTS: readonly Part[] = [
  // the skull, the long narrow muzzle with a pale jaw under it, and a dark nose
  { on: 'head', solid: lump([[0.62, 1.5, -2.5], [-0.62, 1.5, -2.5], [0.34, 2.02, -2.5], [-0.34, 2.02, -2.5], [0.48, 1.06, -2.45], [-0.48, 1.06, -2.45], [0.32, 1.68, -3.25], [-0.32, 1.68, -3.25], [0.25, 1.16, -3.2], [-0.25, 1.16, -3.2], [0, 1.65, -1.9]]), count: 4, stones: COAT, stray: 0.25 }, // prettier-ignore
  { on: 'head', solid: lump([[0.29, 1.6, -3.3], [-0.29, 1.6, -3.3], [0.25, 1.32, -3.3], [-0.25, 1.32, -3.3], [0.11, 1.37, -4.12], [-0.11, 1.37, -4.12], [0.09, 1.23, -4.1], [-0.09, 1.23, -4.1]], 0.02), count: 2, stones: COAT, stray: 0.2 }, // prettier-ignore
  { on: 'head', solid: lump([[0.28, 1.3, -3.15], [-0.28, 1.3, -3.15], [0.2, 1.02, -3.05], [-0.2, 1.02, -3.05], [0.08, 1.2, -4.0], [-0.08, 1.2, -4.0], [0, 1.08, -3.8]], 0.02), count: 1, stones: PALE, stray: 0.2 }, // prettier-ignore
  { on: 'head', solid: lump([[0.11, 1.42, -4.08], [-0.11, 1.42, -4.08], [0.09, 1.25, -4.1], [-0.09, 1.25, -4.1], [0, 1.36, -4.27], [0, 1.45, -4.15]], 0.01), count: 1, stones: SOCKS, stray: 0.1 }, // prettier-ignore
  ...sides.flatMap((k): Part[] => [
    { on: k < 0 ? 'earL' : 'earR', solid: lump([[k * 0.1, 1.9, -2.72], [k * 0.62, 1.68, -2.68], [k * 0.4, 1.8, -2.12], [k * 0.2, 1.9, -2.2], [k * 0.52, 2.8, -2.42], [k * 0.46, 2.74, -2.34]], 0.02), count: 2, stones: COAT, stray: 0.2 }, // prettier-ignore
    { on: 'head', solid: tuft([k * 0.5, 1.32, -2.85], [k * 1.12, 0.92, -1.95], 0.27), count: 1, stones: PALE, stray: 0.35 },
    { on: 'head', solid: tuft([k * 0.42, 1.12, -2.8], [k * 0.72, 0.52, -2.05], 0.23), count: 1, stones: PALE, stray: 0.35 },
  ]),
  { on: 'neck', solid: bone(V(0, 0.4, -1.6), V(0, 1.3, -2.35), 0.62, 0.46, 1.2), count: 3, stones: COAT, stray: 0.4 },
  // a deep chest, a waist drawn up as a runner's is, and haunches
  { on: 'chest', solid: lump([[0.34, 0.85, -1.95], [-0.34, 0.85, -1.95], [0, 0.1, -2.3], [0.62, 0.35, -1.4], [-0.62, 0.35, -1.4], [0.26, 0.9, -0.9], [-0.26, 0.9, -0.9], [0, -0.78, -1.35], [0.3, -0.6, -1.1], [-0.3, -0.6, -1.1], [0.42, 0.3, -0.3], [-0.42, 0.3, -0.3], [0, 0.74, -0.3], [0, -0.28, -0.3]]), count: 8, stones: COAT, stray: 0.55 }, // prettier-ignore
  { on: 'loin', solid: lump([[0.4, 0.34, -0.28], [-0.4, 0.34, -0.28], [0, 0.74, -0.28], [0, -0.24, -0.28], [0.37, 0.34, 0.75], [-0.37, 0.34, 0.75], [0, 0.72, 0.75], [0, -0.1, 0.75]]), count: 4, stones: COAT, stray: 0.55 }, // prettier-ignore
  { on: 'pelvis', solid: lump([[0.38, 0.32, 0.78], [-0.38, 0.32, 0.78], [0, 0.74, 0.8], [0, -0.12, 0.8], [0.56, 0.3, 1.5], [-0.56, 0.3, 1.5], [0.2, 0.82, 1.5], [-0.2, 0.82, 1.5], [0, -0.22, 1.55], [0.18, 0.55, 2.15], [-0.18, 0.55, 2.15]]), count: 5, stones: COAT, stray: 0.5 }, // prettier-ignore
  // the ruff at its throat, and a crest of fur down its back
  ...([[0, 0.8, -2.3, 0, -0.35, -2.7, 0.38], [0.36, 0.75, -2.15, 0.62, -0.2, -2.35, 0.32], [-0.36, 0.75, -2.15, -0.62, -0.2, -2.35, 0.32], [0.17, 0.3, -2.2, 0.2, -0.75, -2.25, 0.29], [-0.17, 0.3, -2.2, -0.2, -0.75, -2.25, 0.29]] as const).map(([a, b, c, d, e, f, w]): Part => ({ on: 'chest', solid: tuft([a, b, c], [d, e, f], w), count: 1, stones: PALE, stray: 0.5 })), // prettier-ignore
  ...([['neck', 1.32, -2.0, 1.3, -1.2, 0.27], ['chest', 0.9, -1.5, 1.02, -0.65, 0.27], ['loin', 0.72, -0.2, 0.88, 0.6, 0.22]] as const).map(([on, y, z, y2, z2, w]): Part => ({ on, solid: tuft([0, y, z], [0, y2, z2], w), count: 1, stones: COAT, stray: 0.4 })), // prettier-ignore
  ...LEGS.flatMap((l): Part[] => {
    const [a, b, c, d] = l.rest,
      at = (i: number) => `${l.id}${i}` as LegBone;
    return [
      { on: at(0), solid: bone(a.clone().add(V(0, 0.12, 0)), b, l.hind ? 0.34 : 0.27, 0.17, l.hind ? 1.6 : 1.4), count: 2, stones: COAT, stray: 0.3 },
      { on: at(1), solid: bone(b, c, 0.18, 0.11), count: 1, stones: l.hind ? COAT : SOCKS, stray: 0.2 },
      { on: at(2), solid: bone(c, d, 0.115, 0.1), count: 1, stones: SOCKS, stray: 0.15 },
      { on: at(3), solid: lump([[d.x - 0.13, d.y + 0.1, d.z + 0.1], [d.x + 0.13, d.y + 0.1, d.z + 0.1], [d.x - 0.15, d.y - 0.1, d.z + 0.08], [d.x + 0.15, d.y - 0.1, d.z + 0.08], [d.x - 0.13, d.y - 0.1, d.z - 0.34], [d.x + 0.13, d.y - 0.1, d.z - 0.34], [d.x, d.y + 0.04, d.z - 0.3]], 0.02), count: 1, stones: SOCKS, stray: 0.1 }, // prettier-ignore
    ];
  }),
];

/* ---------- its tails ---------- */
const TAILS = 9,
  LINKS = 9,
  LINK = 0.53,
  /** From the outer ones in, turn and turn about. */
  OUTER = [0, 8, 1, 7, 2, 6, 3, 5, 4];
/** A place a tail can be held in: which way it leans out from straight up, how far it is lifted from straight back (and it
    may go on past up, over the back), and how far it is swept aside. `s` is which tail, -1 to 1 across, and `f` how far along it. */
interface Hold {
  a: number;
  e: number;
  w: number;
}
type TailPose = (o: Hold, s: number, f: number, t: number, beat: number) => void;
const set = (o: Hold, a: number, e: number, w = 0) => {
  o.a = a;
  o.e = e;
  o.w = w;
};
export const TAIL_POSES = {
  /** Hung low and swinging against the hips, as a fox walks. */
  low: (o, s, f, t, beat) => set(o, s * 1.25, -0.62 + 1.15 * f + Math.abs(s) * 0.12, 0.34 * Math.sin(beat - f * 2.1 + s * 0.5) * (0.4 + f)),
  /** Low and wide, tips turned up: how it carries them in flight, where a tail held high would hide what you aim at. */
  rest: (o, s, f, t) => {
    const m = Math.abs(s);
    set(o, Math.sign(s || 1) * (1.45 + 0.12 * Math.sin(t * 1.1 + s * 5)), 0.25 + m * 1.0 - f * 0.15 + 0.12 * Math.sin(t * 1.5 - f * 3 + s * 4), 0);
    o.w = 0.12 * Math.sin(t * 1.2 - f * 2.8 + s * 3);
  },
  /** Spread like a peacock's, tips rolling outward: it is showing off. */
  fan: (o, s, f, t) => set(o, s * 1.42 + 0.05 * Math.sin(t * 1.3 + s * 3), 0.75 + 1.05 * Math.sin(f * 2.2) - 0.35 * f + 0.1 * Math.sin(t * 1.7 - f * 3 + s * 4), 0.1 * Math.sin(t * 1.1 - f * 2.6 + s * 2)),
  /** Out behind at a run, a wave going down each from the spine. */
  stream: (o, s, f, t, beat) => set(o, s * 1.5, 0.3 * (1 - f * 0.5) + 0.3 * Math.sin(beat - f * 3.6 + s * 0.8) * (0.35 + f), 0.16 * Math.sin(t * 3.1 - f * 3 + s * 5)),
  /** One brush, drawn out long: in the air. */
  brush: (o, s, f, t) => set(o, s * 1.6, 0.13 + 0.05 * Math.sin(t * 6 - f * 5 + s * 3), 0.05 * Math.sin(t * 7 - f * 5 + s * 6)),
  /** Sitting: the outer ones come round to its paws, the middle ones stand up behind. */
  curl: (o, s, f, t) => {
    const m = Math.abs(s);
    if (m > 0.55) set(o, Math.sign(s) * (1.62 + 0.1 * m), 0.35 + (1.5 + m * 1.1) * f ** 0.8, 0.05 * Math.sin(t * 1.4 - f * 3 + s * 4));
    else set(o, s * 1.9, 1.05 + 0.7 * Math.sin(f * 2.6) + 0.08 * Math.sin(t * 1.5 - f * 3 + s * 6), 0.16 * Math.sin(t * 0.9 - f * 2.4 + s * 5));
  },
  /** Up and over its back with every tip pointing forward: about to strike. */
  strike: (o, s, f, t) => set(o, s * 0.95, 1.05 + 1.75 * f + 0.06 * Math.sin(t * 9 + s * 7), 0.05 * Math.sin(t * 11 - f * 4 + s * 9)),
  /** Thrown wide and flat to stop itself. */
  flare: (o, s, f, t) => set(o, Math.sign(s || 1) * (1.2 + 0.75 * Math.abs(s)), (0.55 + 0.35 * f) * (0.25 + 0.95 * Math.abs(s)) + 0.08 * Math.sin(t * 9 - f * 4 + s * 5), 0),
  /** Each going its own slow way, like weed in water. */
  drift: (o, s, f, t) => set(o, s * 1.3 + 0.4 * Math.sin(t * 0.8 + s * 4 - f * 1.5), 0.45 + 0.75 * Math.sin(t * 0.9 + s * 7 - f * 2.4) * f + 0.4 * f, 0.5 * Math.sin(t * 0.7 - f * 2.8 + s * 5) * f),
} satisfies Record<string, TailPose>;
export type TailPoseId = keyof typeof TAIL_POSES;
const POSES = Object.keys(TAIL_POSES) as TailPoseId[];

/* ---------- what it is told to do ---------- */
export interface FoxAct {
  /** How it goes, 0 standing, 1 a walk, 2 a trot, 3 a gallop, and how many strides a second (below 0 it backs up). */
  gait: number;
  rate: number;
  /** Off the ground, 0 to 1, and which way it is going there: 1 straight up, -1 straight down. */
  air: number;
  climb: number;
  /** Drawn out long, as in a great leap. */
  long: number;
  /** Whole poses, 0 to 1. */
  sit: number;
  bow: number;
  crouch: number;
  shake: number;
  /** Which way its body lies from the way it is held, its lean, and where its head points from there. */
  yaw: number;
  roll: number;
  lookX: number;
  lookY: number;
  /** All four paws drawn up under it, in the air. */
  tuck: number;
  /** Set as they are, with nothing smoothed: how high it is over its own line, and how far it has gone round in a flip, a
      turn or a roll. */
  hop: number;
  flip: number;
  spin: number;
  over: number;
  /** Ears laid back, 0 to 1. */
  ears: number;
  tail: TailPoseId;
  /** How far its pieces have come apart, how far it has burst into a storm, and how many tail tips are thrown. */
  loose: number;
  storm: number;
  /** Broken right open and held so, 0 to 1: every piece stands off from the rest, and light runs through the gaps. */
  burst: number;
  flung: number;
  /** How many of its tails have gone out, from the outer ones in. */
  lost: number;
}
export const foxAct = (): FoxAct => ({ gait: 0, rate: 0, air: 0, climb: 0, long: 0, sit: 0, bow: 0, crouch: 0, shake: 0, yaw: 0, roll: 0, lookX: 0, lookY: 0, tuck: 0, hop: 0, flip: 0, spin: 0, over: 0, ears: 0, tail: 'fan', loose: 0, storm: 0, burst: 0, flung: 0, lost: 0 }); // prettier-ignore

/** One way of going: how long each paw is down, how far it reaches, how high it lifts, when each lands, and what the back does. */
interface Gait {
  readonly down: number;
  readonly reach: number;
  readonly lift: number;
  readonly beat: Readonly<Record<LegId, number>>;
  readonly arch: number;
  readonly rock: number;
  readonly bob: number;
}
const GAITS: readonly Gait[] = [
  { down: 1, reach: 0, lift: 0, beat: { hl: 0, fl: 0.25, hr: 0.5, fr: 0.75 }, arch: 0, rock: 0, bob: 0 },
  { down: 0.62, reach: 0.72, lift: 0.42, beat: { hl: 0, fl: 0.25, hr: 0.5, fr: 0.75 }, arch: 0.03, rock: 0.02, bob: 0.05 },
  { down: 0.42, reach: 1.0, lift: 0.72, beat: { hl: 0, fr: 0.03, hr: 0.5, fl: 0.53 }, arch: 0.04, rock: 0.02, bob: 0.13 },
  // hind legs together, then the fore ones: it folds up between, and opens out right along its length
  { down: 0.24, reach: 1.85, lift: 1.0, beat: { hl: 0, hr: 0.09, fl: 0.5, fr: 0.62 }, arch: 0.5, rock: 0.17, bob: 0.3 },
];

/* ---------- its leaps ---------- */
/** One way to jump. `u` runs 0 to 1 from the push to the landing, `k` is which side it goes. It sets the pose; the arc is added to it. */
interface Leap {
  /** Seconds in the air, how high it goes, and how often it is picked. */
  readonly time: number;
  readonly high: number;
  readonly often: number;
  readonly pose: (a: FoxAct, u: number, k: number) => void;
}
const ease = (u: number, a: number, b: number) => smooth(a, b, u),
  bump = (u: number) => Math.sin(Math.PI * clamp(u, 0, 1));
export const LEAPS = {
  /** The plain one: stretched out on the way up, paws reaching on the way down. */
  bound: { time: 0.62, high: 2.1, often: 3, pose: (a, u) => {
    a.climb = 1 - 2 * u;
    a.long = 0.55 * bump(u * 1.1);
    a.tail = u < 0.6 ? 'stream' : 'rest';
  } },
  /** Low and long, drawn out like an arrow. */
  reach: { time: 0.95, high: 1.3, often: 2, pose: (a, u) => {
    a.climb = 0.5 - u;
    a.long = ease(u, 0, 0.2) * (1 - ease(u, 0.8, 1));
    a.tail = u < 0.85 ? 'brush' : 'flare';
  } },
  /** As a fox takes a mouse in the snow: straight up, over, and down nose first. */
  pounce: { time: 0.85, high: 3.5, often: 2, pose: (a, u) => {
    a.climb = lerp(1, -1.05, ease(u, 0.12, 0.75));
    a.tuck = bump((u - 0.15) * 1.7) * 0.8;
    a.lookY = -0.55 * ease(u, 0.3, 0.6);
    a.tail = u < 0.3 ? 'brush' : 'strike';
  } },
  /** All four paws off at once, tucked up, tails thrown wide. */
  hop: { time: 0.46, high: 1.5, often: 2, pose: (a, u) => {
    a.climb = 0.25 - 0.4 * u;
    a.tuck = bump(u * 1.05);
    a.tail = 'flare';
  } },
  /** It throws its hips round and flies side on, looking where it goes, and is straight again to land. */
  swing: { time: 0.78, high: 1.9, often: 2, pose: (a, u, k) => {
    const w = bump(u) ** 0.8;
    a.climb = 0.7 - 1.4 * u;
    a.spin = k * 1.05 * w;
    a.over = k * -0.3 * w;
    a.lookX = -k * 0.95 * w;
    a.long = 0.4 * w;
    a.tail = 'stream';
  } },
  /** Once round its own long axis. */
  roll: { time: 0.85, high: 1.8, often: 1, pose: (a, u, k) => {
    a.climb = 0.5 - u;
    a.over = k * TAU * ease(u, 0.08, 0.9);
    a.long = bump(u) * 0.75;
    a.tail = 'brush';
  } },
  /** Head over tails, curled up small. */
  flip: { time: 0.9, high: 3.1, often: 1, pose: (a, u) => {
    a.climb = 0.3 * (1 - 2 * u);
    a.flip = -TAU * ease(u, 0.1, 0.88);
    a.tuck = bump((u - 0.05) * 1.15);
    a.tail = 'curl';
  } },
} satisfies Record<string, Leap>;
export type LeapId = keyof typeof LEAPS;
/** Runs one leap after another, never the same twice over. Between two it is down for a moment, on whatever there is to stand on. */
export class Leaper {
  id: LeapId = 'bound';
  /** Seconds since it last pushed off, below 0 while it is down. */
  t = -0.1;
  k = 1;
  /** Seconds it is down between two leaps. */
  rest = 0.15;
  /** It has just pushed off, or landed: told once. */
  onStep: ((push: boolean) => void) | null = null;
  next(from: readonly LeapId[] = Object.keys(LEAPS) as LeapId[]) {
    const can = from.filter(l => l !== this.id && !(CALM && (l === 'roll' || l === 'flip')));
    let all = 0;
    for (const l of can) all += LEAPS[l].often;
    let r = Math.random() * all;
    for (const l of can) if ((r -= LEAPS[l].often) < 0) return (this.id = l);
    return this.id;
  }
  /** Steps on by `dt` and sets `a`. `slow` stretches the time in the air and `tall` the height of it. */
  run(dt: number, a: FoxAct, slow = 1, tall = 1, from?: readonly LeapId[]) {
    const l: Leap = LEAPS[this.id],
      T = l.time * slow,
      was = this.t;
    this.t += dt;
    if (was < 0 && this.t >= 0) this.onStep?.(true);
    if (this.t >= T) {
      this.t = -this.rest;
      this.k = -this.k;
      this.onStep?.(false);
      this.next(from);
    }
    a.gait = a.rate = 0;
    a.flip = a.spin = a.over = a.tuck = a.long = a.climb = 0;
    if (this.t < 0) {
      // down: it gives, gathers its hind legs, and is already looking for the next one
      a.air = a.hop = 0;
      a.crouch = Math.sin(Math.PI * clamp(-this.t / this.rest, 0, 1)) * 0.9;
      a.tail = 'rest';
      return;
    }
    const m: Leap = LEAPS[this.id],
      u = this.t / (m.time * slow);
    a.air = 1;
    a.crouch = 0;
    a.hop = m.high * tall * 4 * u * (1 - u);
    m.pose(a, u, this.k);
  }
}

/* ---------- the animal ---------- */
interface Piece {
  readonly bone: THREE.Bone;
  readonly on: Joint;
  /** Where it sits from its joint, and which way it goes when it comes loose. */
  readonly seat: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly axis: THREE.Vector3;
  readonly faces: Face[];
  readonly part: Part;
  readonly w: readonly [number, number, number];
  readonly d: THREE.Vector3;
  readonly v: THREE.Vector3;
}
export interface Fox {
  readonly hull: Hull;
  readonly act: (dt: number, t: number, a: FoxAct) => void;
  /** Cracks the air under its paws. */
  readonly print: (big: number) => void;
  readonly leap: Leaper;
  /** Gives it its two echoes of light, for when it is broken open. A fox that never is can do without. */
  readonly cast: () => void;
  /** Its nose, in the group's own space, and the tips of its tails. */
  readonly tip: (n: number, to: THREE.Vector3) => THREE.Vector3;
}
const HUES = [new THREE.Color(1, 1, 1), new THREE.Color(0.06, 0.8, 1), new THREE.Color(1, 0.08, 0.45)];

export const fox = (mats: HullMaterials): Fox => {
  const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  lit.color = (mats.glow as THREE.MeshBasicMaterial).color; // as bright as the ship's light, with a colour at every corner
  const y = new Yard({ ...mats, glow: lit }),
    q = seeded(41),
    bones: THREE.Bone[] = [],
    bone1 = (p: THREE.Vector3) => {
      const b = new THREE.Bone();
      b.position.copy(p);
      y.group.add(b);
      bones.push(b);
      return b;
    },
    pieces: Piece[] = [];
  for (const part of PARTS) {
    const whole = part.solid(q);
    for (const faces of part.count > 1 ? shatter(whole, part.count, V(1, 1, 0.85), q) : [whole]) {
      const home = middle(faces.flatMap(f => f.pts)),
        out = home.clone().sub(REST[part.on]);
      out.z *= 0.3;
      if (out.length() < 0.1) out.set(q() - 0.5, q(), 0);
      pieces.push({ bone: bone1(home), on: part.on, seat: home.clone().sub(REST[part.on]), out: out.normalize(), axis: V(q() - 0.5, q() - 0.5, q() - 0.5).normalize(), faces, part, w: [1 + q() * 2, 1.2 + q() * 2.4, q() * 60], d: V(0, 0, 0), v: V(0, 0, 0) }); // prettier-ignore
    }
  }
  const N = pieces.length,
    CHIPS = 14,
    PRINTS = 6,
    eyes = sides.map(k => ({ k, bone: bone1(V(k * 0.4, 1.6, -2.98)) })),
    prints = Array.from({ length: PRINTS }, () => ({ bone: bone1(V(0, 0, 0)), at: V(0, 0, 0), q: new THREE.Quaternion(), t: 9, big: 1 })),
    chips = Array.from({ length: CHIPS }, () => ({ bone: bone1(V(0, 0, 0)), a: q() * TAU, r: 0.8 + q() * 1.5, z: q(), v: 0.5 + q(), w: (q() - 0.5) * 7 })),
    tails = Array.from({ length: TAILS * LINKS }, (_, i) => ({ bone: bone1(V(0, 0, 0)), n: Math.floor(i / LINKS), j: i % LINKS, at: V(0, 0.8, 2.4), v: V(0, 0, 0), size: 1 }));
  y.pelt(bones, (b, bind) => {
    const stone = new THREE.Color(),
      m = V(0, 0, 0);
    pieces.forEach((s, i) => {
      bind(() => [i, i, 0]);
      b.paint.crisp = 1;
      const c = middle(s.faces.flatMap(f => f.pts)),
        { stones } = s.part;
      s.faces.forEach((f, j) => {
        const mid = middle(f.pts),
          n = f.pts[1].clone().sub(f.pts[0]).cross(f.pts[2].clone().sub(f.pts[0])),
          flip = n.dot(m.subVectors(mid, c)) < 0,
          put = (to: GeoBatch, u: THREE.Vector3, v: THREE.Vector3, w: THREE.Vector3, col: THREE.Color, k?: readonly [number, number, number]) => {
            flip ? to.tri(u, w, v, col) : to.tri(u, v, w, col);
            if (k) [k[0], k[flip ? 2 : 1], k[flip ? 1 : 2]].forEach((g, o) => [0, 1, 2].forEach(h => (to.col[to.col.length - 9 + o * 3 + h] *= g)));
          },
          R = f.pts.length;
        if (!f.cut) {
          stone.setHex(stones[(i * 7 + j) % stones.length]).multiplyScalar(0.85 + q() * 0.3);
          for (let e = 1; e < R - 1; e++) put(b.paint, f.pts[0], f.pts[e], f.pts[e + 1], stone);
          return;
        }
        // a broken face: gold round the rim, and light inside it, one colour of the rainbow by where it is along the body
        const hue = split(mid.z * 1.25 + 0.4, mid.x),
          ring = [0.2, 0.42].map(k => f.pts.map(p => p.clone().lerp(mid, k)));
        stone.setHex(WHITE);
        f.pts.forEach((p, e) => {
          const o = (e + 1) % R,
            [l, h] = ring;
          put(b.gold, p, f.pts[o], l[o], stone);
          put(b.gold, p, l[o], l[e], stone);
          put(b.glow, l[e], l[o], h[o], hue, [1, 1, 0.16]);
          put(b.glow, l[e], h[o], h[e], hue, [1, 0.16, 0.16]);
          put(b.glow, mid, h[e], h[o], hue, [0.02, 0.16, 0.16]);
        });
      });
    });
    eyes.forEach((s, i) => {
      bind(() => [N + i, N + i, 0]);
      const p = s.bone.position,
        at = (x: number, h: number, z: number) => V(p.x + s.k * x, p.y + h, p.z + z);
      facets(b.glow, [at(-0.1, -0.035, -0.26), at(0.09, 0.09, 0.1), at(0.1, 0.0, 0.08), at(-0.03, 0.055, -0.1), at(-0.12, -0.02, 0.05)], [[0, 2, 1], [0, 1, 3], [3, 1, 4], [0, 3, 4], [0, 4, 2], [2, 4, 1]], WHITE); // prettier-ignore
    });
    // where it treads, the air cracks: a star of light with a broken ring round it, in the three colours
    prints.forEach((_, i) => {
      bind(() => [N + 2 + i, N + 2 + i, 0]);
      let r0 = 0.75 + q() * 0.4;
      const first = r0;
      for (let j = 0; j < 9; j++) {
        const w = (j / 9) * TAU + q() * 0.4,
          far = 1 + q() * 0.7,
          r1 = j === 8 ? first : 0.75 + q() * 0.4,
          at = (a: number, r: number) => V(Math.cos(a) * r, 0, Math.sin(a) * r);
        beam(b.glow, at(w, 0.12), at(w + 0.12, far), 0.035, 0.02, Y, HUES[j % 3]);
        if (j % 4 !== 3) beam(b.glow, at((j / 9) * TAU, r0), at(((j + 1) / 9) * TAU, r1), 0.045, 0.02, Y, HUES[(j + 1) % 3]);
        r0 = r1;
      }
    });
    chips.forEach((_, i) => {
      const at = N + 2 + PRINTS + i,
        L = 0.12 + q() * 0.2,
        w = 0.05 + q() * 0.06;
      bind(() => [at, at, 0]);
      facets(i % 3 ? b.paint : b.glow, [V(0, 0, -L), V(w, 0.02, 0), V(-w * 0.6, w, 0.02), V(-w * 0.5, -w, -0.02), V(0.02, 0, L * 0.7)], [[0, 1, 2], [0, 2, 3], [0, 3, 1], [4, 2, 1], [4, 3, 2], [4, 1, 3]], i % 3 ? COAT[i % COAT.length] : WHITE); // prettier-ignore
    });
    tails.forEach((s, i) => {
      const at = N + 2 + PRINTS + CHIPS + i;
      bind(() => [at, at, 0]);
      b.paint.crisp = 1;
      // a tail swells and then comes to a point: dark stone lit from inside, and a white tip, as a fox has
      const f = s.j / (LINKS - 1),
        w = 0.12 + 0.36 * Math.sin(Math.PI * Math.min(1, f * 0.85 + 0.12)),
        L = LINK * 0.8,
        tip = s.j === LINKS - 1,
        col = new THREE.Color().setHSL((0.5 + (s.n / (TAILS - 1)) * 0.46) % 1, 1, 0.56),
        pts = [V(0, 0, -L), V(w, -0.05, -q() * 0.12), V(0, w * 0.6, 0), V(-w, -0.05, q() * 0.12), V(0, -w * 0.6, 0), V((q() - 0.5) * 0.2, 0, tip ? L * 2.6 : L * 1.25)],
        back = [[5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]] as const; // prettier-ignore
      facets(b.paint, pts, [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1]], COAT[(s.n + s.j) % COAT.length]);
      if (tip) for (const [a, c, d] of back) facetsLit(b.glow, pts, a, c, d, HUES[0]);
      else {
        facets(b.paint, pts, back, COAT[(s.n * 3 + s.j) % COAT.length]);
        for (const e of [1, 2, 3, 4]) {
          beam(b.glow, pts[e], pts[5], 0.035 + f * 0.035, 0.035 + f * 0.035, V(0.3, 1, 0), col);
          beam(b.glow, pts[e], pts[(e % 4) + 1], 0.03, 0.03, Z, col);
        }
      }
    });
  });
  for (const k of sides) y.vent(k, 0.2, 0.3, 2.1, 0.001); // it has no engines, but the ship's trail starts from here;
  y.group.scale.setScalar(SIZE);
  y.group.position.y = 0.25;

  /* ---------- how it moves ---------- */
  const J = Object.fromEntries(JOINTS.map(j => [j, { p: REST[j].clone(), q: new THREE.Quaternion() }])) as Record<Joint, { p: THREE.Vector3; q: THREE.Quaternion }>,
    now: FoxAct = foxAct(),
    mix = Object.fromEntries(POSES.map(p => [p, p === 'fan' ? 1 : 0])) as Record<TailPoseId, number>,
    each = Array.from({ length: TAILS }, () => ({ ...mix })),
    root = { p: V(0, 0, 0), q: new THREE.Quaternion() },
    was = new THREE.Matrix4(),
    slid = new THREE.Matrix4(),
    e1 = new THREE.Euler(),
    q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    a1 = V(0, 0, 0),
    a2 = V(0, 0, 0),
    a3 = V(0, 0, 0),
    foot = V(0, 0, 0),
    one: Hold = { a: 0, e: 0, w: 0 },
    sum: Hold = { a: 0, e: 0, w: 0 };
  let phase = 0,
    known = false,
    blink = 2,
    flick = 1,
    flickK = 0,
    turn = 0,
    thrown = 0,
    whip = 0;
  /** Hangs joint `j` from joint `of`, turned by `r` from it. */
  const hang = (j: Joint, of: { p: THREE.Vector3; q: THREE.Quaternion }, from: THREE.Vector3, r: THREE.Quaternion) => {
    J[j].p.copy(REST[j]).sub(from).applyQuaternion(of.q).add(of.p);
    J[j].q.copy(of.q).multiply(r);
  };
  const spin = (x: number, yy: number, z: number) => q1.setFromEuler(e1.set(x, yy, z, 'YXZ'));
  /** Turns bone `j`, which runs to `to` when it stands, so that it runs from where it is to `at`. */
  const aim = (j: LegBone, to: THREE.Vector3, at: THREE.Vector3) => {
    a1.subVectors(to, REST[j]).normalize();
    a2.subVectors(at, J[j].p).normalize();
    J[j].q.setFromUnitVectors(a1, a2);
  };
  const gaitAt = (g: number) => {
    const i = Math.min(GAITS.length - 2, Math.floor(clamp(g, 0, 3)));
    return [GAITS[i], GAITS[i + 1], clamp(g, 0, 3) - i] as const;
  };
  const step = (g: Gait, l: Leg, to: THREE.Vector3) => {
    const f = (((phase - g.beat[l.id]) % 1) + 1) % 1;
    if (g.reach === 0 || f < g.down) return to.set(0, 0, g.reach * lerp(-1, 1, f / g.down)); // down: it is pushed back under the body
    const u = (f - g.down) / (1 - g.down),
      s = u * u * (3 - 2 * u);
    return to.set(0, g.lift * Math.sin(Math.PI * u ** (l.hind ? 0.8 : 1)), g.reach * lerp(1, -1, s));
  };

  const act = (dt: number, t: number, a: FoxAct) => {
    dt = Math.min(dt, 0.05);
    // nothing it does starts or stops at once
    for (const k of ['gait', 'rate', 'yaw', 'roll', 'lookX', 'lookY', 'climb', 'ears', 'loose', 'long', 'sit', 'bow', 'crouch', 'air', 'shake', 'tuck'] as const) now[k] = dt ? damp(now[k], a[k], k === 'air' || k === 'crouch' || k === 'long' || k === 'climb' || k === 'tuck' ? 17 : k === 'sit' || k === 'bow' ? 5 : 8, dt) : now[k];
    now.burst = dt ? damp(now.burst, a.burst, a.burst < now.burst ? 24 : 11, dt) : now.burst; // it bursts open, and slams shut
    const open = now.burst * (CALM ? 0.55 : 1),
      storm = smooth(0, 1, a.storm),
      tumble = clamp(Math.abs(Math.sin(a.flip / 2)) + Math.abs(Math.sin(a.over / 2)), 0, 1); // it can't look ahead while it goes round
    phase += dt * now.rate;
    const [g0, g1, gk] = gaitAt(now.gait),
      go = clamp(now.gait, 0, 1) * (1 - now.air),
      beat = phase * TAU,
      up = now.air,
      arch = lerp(g0.arch, g1.arch, gk) * (1 - up * 0.8),
      rock = lerp(g0.rock, g1.rock, gk) * (1 - up),
      bob = lerp(g0.bob, g1.bob, gk) * (1 - up),
      gallop = clamp(now.gait - 2, 0, 1),
      breath = Math.sin(t * 1.9) * (1 - go) * 0.02,
      // folded up as the hind legs come through, drawn out after they have pushed off
      fold = arch * Math.cos(beat - 0.93 * TAU) - 0.3 * up * now.long + now.sit * 0.3 + now.crouch * 0.18 + up * (1 - now.long) * 0.2 * -now.climb,
      shake = now.shake * Math.sin(t * 34) * 0.3;
    // the whole of it
    root.p.set(0, 0, 0);
    root.p.y = breath + bob * Math.cos(lerp(2, 2, gk) * beat - (gallop > 0.5 ? 0.43 * 2 * TAU : 0.35 * TAU)) - now.crouch * 0.75 - now.sit * 0.42 - now.bow * 0.42 + a.hop;
    root.p.z = now.sit * 0.15;
    const pitch = rock * Math.cos(beat - 0.2 * TAU) + up * now.climb * 0.75 + now.sit * 0.72 - now.bow * 0.42 - now.crouch * 0.06;
    root.q.setFromEuler(e1.set(pitch + a.flip, now.yaw + a.spin, now.roll + a.over + shake * 0.5, 'YXZ'));
    const hips = 0.09 * go * Math.sin(beat) * (1 - gallop),
      side = clamp(now.yaw, -1, 1) * 0.16;
    J.loin.p.copy(REST.loin).applyQuaternion(root.q).add(root.p);
    J.loin.q.copy(root.q);
    hang('pelvis', J.loin, REST.loin, spin(fold, hips - side, shake * 0.8));
    hang('chest', J.loin, REST.loin, spin(-fold * 0.75, -hips * 0.8 + side, -shake));
    // the neck and head make up for the body, so that it keeps its eyes on one thing
    const level = pitch - fold * 0.75,
      low = go * 0.12 + gallop * 0.42 + up * 0.35 + now.crouch * 0.4;
    hang('neck', J.chest, REST.chest, spin(-level * 0.55 - low, now.lookX * 0.45, 0));
    J.head.p.copy(REST.head).sub(REST.neck).applyQuaternion(J.neck.q).add(J.neck.p);
    q2.setFromEuler(e1.set(now.lookY + pitch * 0.12, now.yaw + now.lookX, now.lookX * -0.18 * (1 - go) + shake * 1.6, 'YXZ'));
    J.head.q.copy(J.neck.q).slerp(q2, 0.86 * (1 - tumble));
    // ears: up and turning when it listens, flat when it runs
    if (dt && (flick -= dt) < 0) {
      flick = 0.8 + Math.random() * 3;
      flickK = Math.random() < 0.5 ? -1 : 1;
    }
    flickK *= Math.exp(-dt * 7);
    for (const k of sides) hang(k < 0 ? 'earL' : 'earR', J.head, REST.head, spin(-now.ears * 0.95, k * (0.12 * Math.sin(t * 0.7 + k) + now.ears * -0.25) + (k * flickK > 0 ? k * Math.abs(flickK) * 0.7 : 0), k * -now.ears * 0.2)); // prettier-ignore

    /* its legs reach for the ground, or in the air hold a shape of their own */
    for (const l of LEGS) {
      const [r0, , r2, r3] = l.rest,
        hold = l.hind ? J.pelvis : J.chest,
        id = l.id,
        hip = J[`${id}0`];
      hip.p.copy(r0).sub(REST.loin).applyQuaternion(hold.q).add(hold.p);
      step(g0, l, a1);
      step(g1, l, a2);
      foot.copy(a1).lerp(a2, gk);
      const raised = clamp(foot.y / 0.6, 0, 1);
      foot.add(r3);
      foot.x -= l.k * gallop * 0.12;
      if (now.sit > 0.01) foot.lerp(a1.set(l.k * (l.hind ? 0.62 : 0.3), GROUND + 0.1, l.hind ? 0.42 : -1.02), now.sit);
      if (now.bow > 0.01 && !l.hind) foot.lerp(a1.set(l.k * 0.42, GROUND + 0.1, -2.5), now.bow);
      foot.applyAxisAngle(Y, now.yaw);
      if (up > 0.01) {
        // rising: fore paws tucked, hind legs still stretched from the push. Coming down: fore paws out for the ground, hind ones drawn up
        const u = now.climb * 0.5 + 0.5,
          paddle = Math.sin(t * 5 + l.k + (l.hind ? 2 : 0)) * 0.12;
        l.hind ? a1.set(r3.x, lerp(-1.25, -1.05, u), lerp(1.2, 3.2, u) * (1 - now.long) + now.long * 4.3 + paddle) : a1.set(r3.x, lerp(-1.35, -1.0, u) + now.long * 0.65, lerp(-2.7, -1.5, u) * (1 - now.long) - now.long * 4 + paddle);
        if (l.hind) a1.y += now.long * 0.75;
        if (now.tuck > 0.01) a1.lerp(a2.set(r3.x, l.hind ? -1.05 : -0.95, l.hind ? 0.55 : -1.75), now.tuck);
        a1.applyQuaternion(root.q).add(root.p);
        foot.lerp(a1, up);
      }
      // from the paw up to the wrist or hock, and then the two long bones have to meet it
      const dz = a2.copy(foot).sub(hip.p).applyAxisAngle(Y, -now.yaw).z,
        w = J[`${id}2`],
        paw = J[`${id}3`];
      a3.subVectors(r2, r3);
      const long = a3.length();
      if (l.hind) a3.z += -0.42 * dz * (1 - now.sit) - raised * 0.1 + now.sit * 0.75;
      else a3.z += -0.2 * dz - raised * 0.75;
      if (l.hind) a3.y -= now.sit * 0.62;
      if (up > 0.01) a3.lerp(a1.copy(hip.p).sub(foot).normalize().multiplyScalar(long), up * (0.35 + 0.5 * now.long));
      a3.applyAxisAngle(Y, now.yaw).setLength(long);
      w.p.copy(foot).add(a3);
      const reach = a1.subVectors(w.p, hip.p),
        L = Math.min(reach.length(), (l.a + l.b) * 0.995);
      reach.setLength(L);
      w.p.copy(hip.p).add(reach);
      reach.divideScalar(L);
      const along = (l.a * l.a - l.b * l.b + L * L) / (2 * L),
        out = Math.sqrt(Math.max(0, l.a * l.a - along * along));
      // elbows point back, knees forward
      a2.set(l.k * 0.16, 0, l.hind ? -1 : 1).applyAxisAngle(Y, now.yaw);
      if (up > 0.01) a2.applyQuaternion(q2.identity().slerp(root.q, up));
      a2.addScaledVector(reach, -a2.dot(reach)).normalize();
      const mid = J[`${id}1`];
      mid.p.copy(hip.p).addScaledVector(reach, along).addScaledVector(a2, out);
      paw.p.copy(w.p).sub(a3);
      aim(`${id}0`, l.rest[1], mid.p);
      aim(`${id}1`, r2, w.p);
      aim(`${id}2`, r3, paw.p);
      paw.q.setFromAxisAngle(Y, now.yaw).multiply(q2.setFromAxisAngle(X, -(raised * (l.hind ? 1.0 : 1.35) * (1 - up)) - up * (l.hind ? 1.5 : lerp(0.4, 0.9, now.climb * 0.5 + 0.5)))); // prettier-ignore
    }

    /* its pieces ride on those bones, never quite still */
    const loose = (0.3 + now.loose * 0.9) * (CALM ? 0.4 : 1);
    turn += dt * (3 + storm * 9);
    pieces.forEach((s, i) => {
      const on = J[s.on],
        [w0, w1, w2] = s.w;
      const far = loose * s.part.stray * (0.05 + 0.075 * (0.5 + 0.5 * Math.sin(t * w0 + w2)));
      a1.copy(s.out).multiplyScalar(far);
      a1.x += Math.sin(t * w1 + w2) * loose * s.part.stray * 0.03;
      if (dt) {
        // now and then one slips out of its place and is pulled back in
        if (!CALM && Math.random() < dt * (0.05 + now.loose * 0.35) * s.part.stray) s.v.addScaledVector(s.out, 3.5 + Math.random() * 3);
        const h = dt / 2;
        for (let n = 0; n < 2; n++) {
          s.v.addScaledVector(a2.subVectors(a1, s.d), 160 * h).multiplyScalar(1 / (1 + 13 * h));
          s.d.addScaledVector(s.v, h);
        }
      }
      s.bone.position.copy(s.seat).add(s.d).applyQuaternion(on.q).add(on.p);
      s.bone.quaternion.copy(on.q).multiply(q1.setFromAxisAngle(s.axis, loose * s.part.stray * 0.09 * Math.sin(t * w0 * 0.8 + w2)));
      if (open > 0.01) {
        // broken open: it stands off from the line the body runs along, a wave goes down the gaps from nose to tail, and the whole
        // of it winds and unwinds round that line. The fox is still there to be seen, and no two moments of it are the same
        q2.copy(root.q).invert();
        a1.copy(s.bone.position).sub(root.p).applyQuaternion(q2);
        a2.copy(s.out).applyQuaternion(on.q).applyQuaternion(q2);
        const wave = Math.sin(t * 8.5 + a1.z * 1.25),
          own = Math.sin(t * w0 * 2.4 + w2),
          away = open * (0.5 + 0.3 * wave + 0.16 * own) * (0.55 + s.part.stray),
          r0 = Math.hypot(a1.x, a1.y) || 1,
          wind = open * (0.2 * Math.sin(t * 4.2 + a1.z * 0.8) + 0.1 * own);
        a1.x += (a1.x / r0) * away * 0.75 + a2.x * away;
        a1.y += (a1.y / r0) * away * 0.6 + a2.y * away;
        a1.z = a1.z * (1 + 0.2 * open) + open * 0.16 * Math.sin(t * w1 * 2 + w2 * 2);
        s.bone.position.copy(a1).applyAxisAngle(Z, wind).applyQuaternion(root.q).add(root.p);
        s.bone.quaternion.multiply(q1.setFromAxisAngle(s.axis, open * (0.35 * own + 0.25 * wave)));
      }
      if (storm > 0.02) {
        // a storm of itself: every piece flies round nothing, each on a ring with a tilt of its own
        const b = turn * (0.8 + (w0 - 1) * 0.25) + w2,
          r = 3.1 + (i % 5) * 0.6;
        a1.set(Math.cos(b) * r, 0, Math.sin(b) * r).applyAxisAngle(Z, ((i % 7) / 6 - 0.5) * 2.7).applyAxisAngle(X, ((i % 4) / 3 - 0.5) * 1.5);
        s.bone.position.lerp(a1, storm);
        s.bone.quaternion.multiply(q1.setFromAxisAngle(s.axis, storm * b * 1.5));
      }
    });
    if (dt && (blink -= dt) < 0) blink = 1.6 + Math.random() * 4;
    for (const s of eyes) {
      s.bone.position.set(s.k * 0.4, 1.6, -2.98).sub(REST.head).applyQuaternion(J.head.q).add(J.head.p);
      s.bone.quaternion.copy(J.head.q);
      s.bone.scale.set(1, blink < 0.13 ? 0.12 : 1 - now.ears * 0.25, 1).multiplyScalar(Math.max(0.001, 1 - storm));
    }

    /* nine tails, each held in a place that the rest of it has just come from */
    if (dt) {
      POSES.forEach(p => {
        each.forEach((m, n) => {
          const s = Math.abs(n - (TAILS - 1) / 2) / (TAILS - 1); // the middle one leads and the outer ones follow
          m[p] = damp(m[p], a.tail === p ? 1 : 0, (a.tail === 'strike' || a.tail === 'brush' || a.tail === 'flare' ? 9 : 4.5) * (1 - s * 1.1), dt);
        });
      });
      if (a.flung > thrown) whip = 1;
      thrown = a.flung;
      whip = Math.max(0, whip - dt * 3.2);
    }
    y.group.updateWorldMatrix(true, false);
    // what the world did while it moved: the tails stay behind for a moment, in a turn more than in a dash
    slid.copy(y.group.matrixWorld).invert().multiply(was);
    was.copy(y.group.matrixWorld);
    const jumped = !known || !dt || a1.setFromMatrixPosition(slid).length() > 12;
    known = known || dt > 0;
    for (let n = 0; n < TAILS; n++) {
      const s = (n / (TAILS - 1)) * 2 - 1,
        m = each[n],
        first = n * LINKS;
      let total = 0;
      for (const p of POSES) total += m[p];
      a3.set(s * 0.17, 0.6 - Math.abs(s) * 0.12, 2.12).sub(REST.loin).applyQuaternion(J.pelvis.q).add(J.pelvis.p); // where it is rooted
      foot.copy(a3);
      const mine = whip * Math.max(0, Math.cos((n - 4) * 0.5)) * Math.sin(Math.min(1, whip * 1.3) * Math.PI);
      for (let j = 0; j < LINKS; j++) {
        const f = (j + 0.5) / LINKS,
          L = tails[first + j];
        sum.a = sum.e = sum.w = 0;
        for (const p of POSES) {
          if (m[p] < 0.004) continue;
          TAIL_POSES[p](one, s, f, t, beat);
          const k = m[p] / total;
          sum.a += one.a * k;
          sum.e += one.e * k;
          sum.w += one.w * k;
        }
        sum.e += mine * (0.5 + f * 1.3);
        const se = Math.sin(sum.e);
        a1.set(Math.sin(sum.a) * se, Math.cos(sum.a) * se, Math.cos(sum.e)).applyAxisAngle(Y, sum.w);
        // near its root a tail goes with the hips, and further out it keeps its own idea of up
        q2.setFromAxisAngle(Y, now.yaw).slerp(J.pelvis.q, lerp((0.75 - f * 0.45) * (1 - now.sit * 0.9), 1 - f * 0.3, tumble));
        foot.addScaledVector(a1.applyQuaternion(q2), LINK * (1 + 0.16 * now.long + 0.42 * open));
        if (storm) {
          const w = turn * 0.9 + (n / TAILS) * TAU - f * 1.7;
          a2.copy(foot).lerp(a1.set(Math.cos(w) * f * 5.2, 0.3 + Math.sin(w) * f * 5.2, 0.6), storm);
        } else a2.copy(foot);
        if (jumped) {
          L.at.copy(a2);
          L.v.set(0, 0, 0);
        } else {
          a1.copy(L.at).applyMatrix4(slid).sub(L.at).multiplyScalar(0.36 * f).clampLength(0, 0.36 * f);
          L.at.add(a1);
          const k = lerp(240, 70, f);
          for (let i = 0; i < 2; i++) {
            const h = dt / 2;
            L.v.addScaledVector(a1.subVectors(a2, L.at), k * h).multiplyScalar(1 / (1 + 2 * Math.sqrt(k) * 0.5 * h));
            L.at.addScaledVector(L.v, h);
          }
        }
        // a link is as long as it is, wherever it swings
        const from = j ? tails[first + j - 1].at : a3;
        if (!storm) L.at.sub(from).setLength(LINK * (1 + 0.16 * now.long + 0.42 * open)).add(from);
        if (!storm && up < 0.5) L.at.y = Math.max(L.at.y, GROUND + 0.22 + a.hop); // it lies along the ground
        L.bone.position.copy(from).lerp(L.at, 0.5);
        L.bone.quaternion.setFromUnitVectors(Z, a1.subVectors(L.at, from).normalize());
        if (open > 0.01) {
          // its tails come undone too: link after link, on a coil that runs out to the tip
          const w = t * 7 - j * 0.9 + n * 1.3,
            out = open * (0.1 + 0.32 * f);
          L.bone.position.x += Math.cos(w) * out;
          L.bone.position.y += Math.sin(w) * out;
          L.bone.quaternion.multiply(q1.setFromAxisAngle(Z, open * w * 0.5));
        }
        // the tips it has thrown are gone until they come back
        const gone = (j > LINKS - 4 && a.flung > 0 && [4, 2, 6, 1, 7, 3, 5, 0, 8].indexOf(n) < a.flung) || OUTER.indexOf(n) < a.lost;
        L.size = dt ? damp(L.size, gone ? 0 : 1, gone ? 40 : 9, dt) : L.size;
        L.bone.scale.setScalar(Math.max(0.001, L.size * (1 + 0.07 * Math.sin(t * 5 + n * 3 + j))));
      }
    }
    // its prints stay where it trod, and are left behind
    slid.copy(y.group.matrixWorld).invert();
    y.group.getWorldQuaternion(q2).invert();
    for (const s of prints) {
      s.t += dt;
      s.at.addScaledVector(carry, dt);
      const u = s.t / 0.5;
      // one that is over waits inside the fox: left where it was, it counts as a part of it a long way off, and the menu's lens backs away to fit that in
      if (u < 1) s.bone.position.copy(s.at).applyMatrix4(slid);
      else s.bone.position.set(0, 0, 0);
      s.bone.quaternion.copy(q2).multiply(s.q);
      s.bone.scale.setScalar(u < 1 ? s.big * (0.35 + 1.5 * (1 - (1 - u) ** 3)) : 0.001);
      if (u < 1) s.bone.scale.y = Math.max(0.01, 1 - u);
    }
    chips.forEach(s => {
      s.z = (s.z + dt * s.v * (0.16 + go * 0.3 + now.loose * 0.9 + now.long * 0.7 + open * 1.6)) % 1;
      s.a += dt * s.v * (0.9 + now.loose * 3);
      s.bone.position.set(Math.cos(s.a) * s.r, 0.2 + Math.sin(s.a) * s.r * 0.8, lerp(-3.6, 4.2, s.z)).applyQuaternion(root.q);
      s.bone.rotation.set(t * s.w, t * s.w * 0.7, s.a);
      s.bone.scale.setScalar(Math.max(0.001, Math.sin(Math.PI * s.z) * (0.8 + now.loose * 0.7 + open * 0.9)));
    });
    if (echoes.length) echo(open * (1 - storm), t);
  };

  /* two of light come off it while it is broken open, one to either side, and step about it out of time with one another */
  const echoes: THREE.SkinnedMesh[] = [];
  const twins = [ghost([0.03, 0.42, 0.62], [0.15, 1.7, 2.3]), ghost([0.6, 0.05, 0.32], [2.3, 0.25, 1.25])];
  for (const m of twins) m.uniforms.uThin.value = N + 2 + PRINTS + CHIPS;
  const cast = () => {
    for (const m of [...y.group.children])
      if (m instanceof THREE.SkinnedMesh && m.material !== mats.gold)
        for (const mat of twins) {
          const e = new THREE.SkinnedMesh(m.geometry, mat);
          e.frustumCulled = false;
          e.visible = false;
          e.renderOrder = 2;
          y.group.add(e);
          e.bind(m.skeleton, m.bindMatrix);
          echoes.push(e);
        }
  };
  const echo = (k: number, t: number) => {
    for (const e of echoes) e.visible = k > 0.03;
    const big = a1.setFromMatrixColumn(y.group.matrixWorld, 0).length() / SIZE; // they stand off as the eye sees it, so this has to be told
    twins.forEach((m, i) => {
      const u = m.uniforms,
        beat = Math.floor(t * 9 + i * 0.5),
        h = CALM ? 0 : Math.sin(beat * 12.9898 + i * 5.1) * 0.5;
      u.uOff.value.set((i ? 1 : -1) * k * (1.15 + 0.6 * h), k * 0.5 * h, k * (0.2 - 0.9 * Math.abs(h))).multiplyScalar(big);
      u.uTear.value = CALM ? 0 : k;
      u.uShow.value = k * 0.65;
    });
  };

  let printed = 0;
  const carry = V(0, 0, 0);
  const print = (big: number) => {
    const s = prints[printed++ % PRINTS];
    y.group.updateWorldMatrix(true, false);
    s.at.set(0, GROUND - 0.1 + root.p.y, 0.4).applyMatrix4(y.group.matrixWorld);
    y.group.getWorldQuaternion(s.q).multiply(q1.setFromAxisAngle(X, 0.45)); // tipped up a little, so that it is seen from behind
    s.big = big;
    s.t = 0;
  };

  /* ---------- as a ship's skin, it is told by the flying ---------- */
  const it = foxAct(),
    old = V(0, 0, 0),
    here = V(0, 0, 0),
    vel = V(0, 0, 0),
    turned = new THREE.Quaternion();
  let still = 0,
    ran = 0,
    flare = 0,
    lookT = 0,
    spree = 0,
    leaping = 0,
    dash = false,
    fight = 0,
    met = false;
  const leap = new Leaper(),
    DASHES: readonly LeapId[] = ['reach', 'roll', 'bound'],
    FIGHTS: readonly LeapId[] = ['bound', 'reach', 'hop', 'swing', 'roll']; // the ones that keep the tails out of your aim
  const hull = y.done([0.2, 0.75, -3.6], m => {
    const { dt } = m;
    y.group.getWorldPosition(here);
    if (dt > 0) {
      a1.subVectors(here, old).divideScalar(dt);
      if (!met || a1.length() > 200) a1.set(0, 0, 0);
      met = true;
      carry.copy(a1).multiplyScalar(0.8); // what it stands on in the air goes along with it for a moment, or it would be gone before it is seen
      a1.applyQuaternion(y.group.getWorldQuaternion(turned).invert());
      vel.lerp(a1, 1 - Math.exp(-dt * 9));
      old.copy(here);
    }
    const flat = Math.hypot(vel.x, vel.z),
      p = m.apart,
      pace = m.pace,
      back = vel.z > 4 && vel.z > Math.abs(vel.x) * 1.4;
    still = pace < 0.1 && m.boost < 0.1 && !m.swirl && !m.flung ? still + dt : 0;
    if (ran > 0.55 && pace < ran - 0.25) flare = 0.6; // it pulls up
    ran = pace > ran ? pace : damp(ran, pace, 2.5, dt);
    if (flare > 0) flare -= dt;
    const run = smooth(0.08, 0.24, pace) + smooth(0.24, 0.5, pace) + smooth(0.5, 0.8, pace);
    it.gait = run;
    it.flip = it.spin = it.over = it.hop = it.tuck = 0;
    it.rate = run < 0.02 ? 0 : (run < 1 ? 0.6 + run * 0.6 : run < 2 ? lerp(1.2, 1.75, run - 1) : lerp(1.75, 1.9, run - 2) + p * 0.75) * (back ? -0.8 : 1);
    // it turns its shoulders to where it is going, and keeps its eyes on where you aim
    it.yaw = back || flat < 3 ? 0 : clamp(Math.atan2(-vel.x, Math.max(4, -vel.z)), -0.95, 0.95) * Math.min(1, flat / 20);
    it.roll = clamp(-m.turn * 0.09, -0.25, 0.25);
    it.lookX = -it.yaw * 0.9 + clamp(m.turn * 0.22, -0.5, 0.5);
    it.lookY = 0;
    const climb = clamp(m.rise * 1.6, -1, 1);
    it.air = it.long = it.climb = 0;
    it.ears = clamp(pace * 0.75 + m.boost, 0, 1);
    it.loose = p;
    it.storm = m.swirl;
    it.burst = smooth(0.12, 0.45, m.boost); // for as long as the boost is held
    it.flung = m.flung;
    it.sit = it.bow = it.shake = it.crouch = 0;
    it.tail = m.boost > 0.3 ? 'brush' : flare > 0 ? 'flare' : run > 1.6 ? 'stream' : run > 0.25 ? 'low' : 'rest';
    // at speed it goes from leap to leap: it lands on the air, and pushes off from it again, while the ship flies straight on
    fight = m.flung ? 1.5 : fight - dt;
    leaping = m.swirl || back ? 0 : pace > 0.42 || m.boost > 0.3 ? 1 : pace < 0.3 ? 0 : leaping;
    if (leaping) {
      const boost = m.boost > 0.3;
      if (boost && !dash) {
        // into a boost: whatever it was doing, it goes off in one long reach
        leap.id = 'reach';
        leap.t = Math.min(leap.t, 0) - 0.02;
      }
      dash = boost;
      leap.run(dt, it, boost ? 1.15 : lerp(1.1, 0.95, p), boost ? 0.7 : 1, boost ? DASHES : fight > 0 ? FIGHTS : undefined);
      it.climb = clamp(it.climb + climb * 0.1, -1.3, 1.3);
      it.hop -= 0.7; // the arc runs through the ship's own line, half over it and half under
      if (it.spin || it.over) it.yaw *= 0.4;
      it.lookX -= it.yaw * 0.5;
      if (flare > 0 && !boost) it.tail = 'flare';
    } else {
      dash = false;
      leap.t = -0.06;
      leap.k = it.yaw < 0 ? 1 : -1;
      if (Math.abs(climb) > 0.35) {
        it.air = smooth(0.35, 0.8, Math.abs(climb));
        it.climb = climb * 0.25; // the ship's nose does the rest. Any more and its head is over the crosshair
      }
    }
    if (still > 0 && !m.shown) {
      // hanging still in flight, it sits down and looks about
      it.sit = still > 5 ? 1 : 0;
      it.lookX = still > 5 ? Math.sin(still * 0.6) * 0.5 : 0;
    }
    if (still > 0 && m.shown) {
      // left alone, it does what foxes do
      const c = still % 26;
      if (dt && (lookT -= dt) < 0) {
        lookT = 0.9 + Math.random() * 2;
        spree = (Math.random() - 0.5) * 1.7;
      }
      it.lookX = still > 1.2 ? spree : 0;
      it.lookY = still > 1.2 ? Math.sin(still * 1.3) * 0.12 : 0;
      it.sit = c > 5 && c < 15 ? 1 : 0;
      it.bow = c > 17 && c < 19.4 ? 1 : 0;
      it.shake = c > 20.4 && c < 21.3 ? 1 : 0;
      if (it.bow || it.shake) it.lookX = 0;
      it.tail = c < 5 ? 'fan' : it.sit ? 'curl' : it.bow ? 'strike' : c < 20.4 ? 'low' : c < 23 ? 'fan' : 'drift';
      it.ears = it.bow ? 0.7 : it.shake ? 0.6 : 0;
    }
    act(dt, m.t, it);
  });
  leap.onStep = push => print(push ? 1.5 : 1.05);
  return { hull, act, print, leap, cast, tip: (n, to) => to.copy(tails[(n % TAILS) * LINKS + LINKS - 1].at).applyMatrix4(y.group.matrixWorld) };
};
/** What a wild one is made of: its own of everything, so that nothing done to the ship you fly shows on it. Its edges catch a
    light of their own, or dark stone would be lost against a dark sky. */
export const foxMats = (): HullMaterials & { readonly rim: { value: THREE.Color } } => {
  const film = new THREE.Color(0.93, 0.9, 1),
    rim = { value: new THREE.Color(0.5, 0.34, 0.95) },
    edge = (sh: THREE.WebGLProgramParametersWithUniforms) => {
      sh.uniforms.uRim = rim;
      sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += uRim * (.10 + 1.5 * pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2));');
    };
  return {
    paint: patinaMaterial('metal', { metalness: 0.16, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1.6 }, { wear: 1, dirt: 1, under: 1, chip: 1, tone: [0.66, 0.94] }, edge, 'fox'),
    gold: patinaMaterial('metal', { metalness: 1, envMapIntensity: 1.5 }, { gold: 1, wear: 1, dirt: 0.9 }, null, 'mesh'),
    rim,
    gem: new THREE.MeshStandardMaterial({ color: new THREE.Color(0.48, 0.46, 0.54), emissive: new THREE.Color(0.064, 0.06, 0.07), roughness: 0.05, metalness: 0.72, envMapIntensity: 3 }),
    film: new THREE.MeshStandardMaterial({ color: film, emissive: new THREE.Color(0.2, 0.18, 0.21), vertexColors: true, roughness: 0.18, metalness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.66, depthWrite: false, envMapIntensity: 1.8 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.4, 1.65) }),
  };
};
export const foxRelic = (mats: HullMaterials) => {
  const f = fox(mats);
  f.cast();
  return f.hull;
};
