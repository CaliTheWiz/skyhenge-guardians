/* SKYHENGE GUARDIANS / aerie.ts
   The great room at the end of the tunnels, right under the volcano: a lake of lava, light falling in from above, a hawk of stone as high as the
   room with its wings round half of it, and under the light the nest it watches over. burrow.ts has the room's shape; this is what is in it. */
import * as THREE from 'three';
import { ROOM, STANDS, wallAt } from './burrow';
import { AIR, Carver, FLARE, GL_AIR } from './carver';
import type { LightAt } from './carver';
import { TAU, clamp, hash2, lerp, seeded, smooth } from './config';
import { CRUST, GL_LAVA } from './lava';
import { GL_NOISE, TIME } from './textures';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  C = (hex: number) => new THREE.Color(hex);
const IVORY = 0xefe0c2,
  BONE = 0xd9c4a0,
  SAND = 0xb99c7a,
  TEAL = 0x1c5a63,
  CORAL = 0xc4583a,
  GOLD = 0xe0a356;
/** Where the light comes in, and the foot of the great hawk against the north wall. */
const SKY = { y: -200 },
  FOOT = ROOM.lava;

/** Light on a corner in the room: gold from above, cool where that doesn't get to, and the lava from below. */
export const hallLight: LightAt = (x, y, z, nx, ny, nz) => {
  const dx = ROOM.x - x,
    dy = SKY.y - y,
    dz = ROOM.z - z,
    d = Math.hypot(dx, dy, dz) || 1,
    q = Math.hypot(dx, dz),
    k = Math.max(0, ((dx * nx + dy * ny + dz * nz) / d + 0.18) / 1.18) ** 1.3,
    // what stands in the light itself, and what only gets some of it off the walls
    beam = 0.62 * smooth(26, 12, q) * Math.max(0, ny),
    sun = k * (2.7 / (1 + (d / 92) ** 2)) + beam,
    sky = 0.5 + 0.5 * ny,
    // and what the walls give back, on whatever faces the middle of the room
    back = 0.2 * Math.max(0, (dx * nx + dz * nz) / (q || 1)) * smooth(ROOM.lava, ROOM.lava + 60, y),
    high = y - ROOM.lava,
    lava = 0.92 * Math.exp(-high / 27) * clamp(0.58 - 0.5 * ny, 0, 1.1) + 0.07 * clamp(0.5 - ny * 0.6, 0, 1);
  return [0.045 + sun + back + sky * 0.045, 0.06 + sun * 0.82 + back * 0.86 + sky * 0.1, 0.095 + sun * 0.54 + back * 0.72 + sky * 0.145, lava];
};

/* ---------------------------------------------------------------- the hawk of stone */
/** From the wall's own measure to the room: `u` metres round it from the middle of the north side, `v` up from the lava, `w` out into the room. */
const onWall = (p: THREE.Vector3) => {
  const y = FOOT + p.y,
    r = wallAt(y) + 5.5 - p.z,
    a = p.x / 66;
  return p.set(ROOM.x + Math.sin(a) * r, y, ROOM.z - Math.cos(a) * r);
};
const VANE = [
  [0, 0.42],
  [0.1, 0.74],
  [0.25, 0.94],
  [0.45, 1],
  [0.62, 0.95],
  [0.76, 0.8],
  [0.87, 0.55],
  [0.95, 0.27],
  [1, 0],
] as const;
interface Look {
  readonly body: number;
  readonly tip?: number;
  /** Where its other colour starts, as a share of its length. */
  readonly from?: number;
  readonly spine?: boolean;
  /** How much of it lies under others at its root. */
  readonly under?: number;
  readonly tilt?: number;
  readonly rise?: number;
}
/** One feather of the great hawk, from `at` along `way` in the plane of the wall, `out` metres off it. A ridge runs down it, in gold on the long ones. */
function plume(b: Carver, at: THREE.Vector3, way: THREE.Vector3, long: number, wide: number, face: THREE.Vector3, { body, tip = body, from = 0.7, spine = false, under = 0.75, tilt = 0.16, rise = 0 }: Look) {
  const d = way.clone().normalize(),
    side = V().crossVectors(d, face).normalize(),
    up = V().crossVectors(side, d).normalize(),
    thick = wide * 0.15,
    tone = 0.93 + hash2(at.x * 3.1 + long, at.y) * 0.12,
    main = C(body).multiplyScalar(tone),
    end = C(tip).multiplyScalar(tone),
    // across: edge, flat, ridge, flat, edge
    row = (s: number, w: number) =>
      [-1, -0.42, 0, 0.42, 1].map(q =>
        at
          .clone()
          .addScaledVector(d, long * s)
          .addScaledVector(side, (q * w * wide) / 2)
          .addScaledVector(up, thick * (1 - s * 0.5) * [0, 0.62, 1, 0.62, 0][Math.round(q === 0 ? 2 : q < 0 ? (q < -0.5 ? 0 : 1) : q > 0.5 ? 4 : 3)] + q * w * wide * tilt * 0.5 + rise * s * s),
      );
  for (let i = 0; i < VANE.length - 1; i++) {
    const [s, w] = VANE[i],
      [s2, w2] = VANE[i + 1],
      A = row(s, w),
      B = row(s2, w2),
      c = (s + s2) / 2 > from ? end : main,
      open = (q: number) => 1 - under * smooth(0.5, 0, q);
    for (let j = 0; j < 4; j++) {
      const [o, o2] = [open(s), open(s2)];
      b.tri(A[j], A[j + 1], B[j + 1], c, [{ open: o }, { open: o }, { open: o2 }]);
      b.tri(A[j], B[j + 1], B[j], c, [{ open: o }, { open: o2 }, { open: o2 }]);
    }
  }
  if (!spine) return;
  const g = C(GOLD),
    rib = (s: number) => {
      const m = at.clone().addScaledVector(d, long * s).addScaledVector(up, thick * (1 - s * 0.5) + rise * s * s),
        w = wide * 0.055 * (1 - s * 0.7);
      return [m.clone().addScaledVector(side, -w).addScaledVector(up, -0.05), m.clone().addScaledVector(up, w * 1.3), m.clone().addScaledVector(side, w).addScaledVector(up, -0.05)];
    };
  for (let i = 0; i < 6; i++) {
    const A = rib(0.12 + i * 0.14),
      B = rib(0.12 + (i + 1) * 0.14);
    for (const j of [0, 1]) b.quad(A[j], A[j + 1], B[j + 1], B[j], g, { gold: 1, open: lerp(0.35, 1, i / 5) });
  }
}
/** A round bar along a line of points, thick by `r`. */
function bar(b: Carver, line: readonly THREE.Vector3[], r: (k: number) => number, hex: number, gold = 0, sides = 7) {
  const side = V(),
    up = V(0, 0, 1),
    way = V(),
    rows = line.map((p, i) => {
      way.subVectors(line[Math.min(i + 1, line.length - 1)], line[Math.max(i - 1, 0)]).normalize();
      side.crossVectors(way, up).normalize();
      if (side.lengthSq() < 0.1) side.set(1, 0, 0);
      const u = V().crossVectors(side, way),
        q = r(i / (line.length - 1));
      return Array.from({ length: sides }, (_, j) => p.clone().addScaledVector(side, Math.cos((j / sides) * TAU) * q).addScaledVector(u, Math.sin((j / sides) * TAU) * q));
    });
  b.sheet(rows, C(hex), { gold }, true);
}
/** How the head is held, and where its eyes are in it. */
const NOD = new THREE.Matrix4().makeRotationX(0.3).setPosition(0, 86, 11.5),
  EYE = (k: number) => V(k * 4.75, 0.7, 8.6).applyMatrix4(NOD);
function* hawk(b: Carver): Making<void> {
  b.place = onWall;
  const OUT = V(0, 0, 1);
  /* the wings: an arm that rises from the shoulder and bends at the wrist, three rows of feathers hung from it */
  const arm = new THREE.QuadraticBezierCurve3(V(6, 71, 9), V(27, 104, 7), V(53, 90, 4.5));
  for (const k of [-1, 1]) {
    const on = (t: number, w = 0) => {
        const p = arm.getPoint(t);
        return V(p.x * k, p.y, p.z + w);
      },
      hang = (t: number, spread: number) => {
        const a = lerp(-1.5, -0.42, t ** 1.25) + spread;
        return V(Math.cos(a) * k, Math.sin(a), -0.05);
      },
      N = 21;
    for (let i = 0; i < N; i++) {
      const t = 0.04 + (i / (N - 1)) * 0.96,
        long = lerp(37, 50, smooth(0, 0.75, t)) * lerp(1, 0.86, smooth(0.85, 1, t));
      plume(b, on(t, -4 + (i % 2) * 0.5 + t * 1.2), hang(t, 0), long, lerp(6.2, 7.6, t), OUT, { body: i % 2 ? BONE : IVORY, tip: i % 3 === 1 ? TEAL : i % 2 ? BONE : IVORY, from: 0.74, spine: true, tilt: 0.2 * k, under: 0.82 });
    }
    yield;
    for (let i = 0; i < 17; i++) {
      const t = 0.03 + (i / 16) * 0.95;
      plume(b, on(t, -1.9 + (i % 2) * 0.35), hang(t, 0.02), lerp(20, 25, t), lerp(6, 6.8, t), OUT, { body: i % 2 ? SAND : BONE, tip: CORAL, from: 0.7, tilt: 0.18 * k, under: 0.8 });
    }
    for (let i = 0; i < 19; i++) {
      const t = 0.02 + (i / 18) * 0.96;
      plume(b, on(t, 0.1 + (i % 2) * 0.3), hang(t, 0.05), lerp(10.5, 13, t), 5, OUT, { body: IVORY, tilt: 0.16 * k, under: 0.7 });
    }
    yield;
    // small ones over the arm, and the arm's edge in gold
    for (let i = 0; i < 24; i++) {
      const t = 0.01 + (i / 23) * 0.97;
      plume(b, on(t, 1.6 + (i % 2) * 0.2).add(V(0, 1.2)), hang(t, 0.08), 6, 3.8, OUT, { body: i % 2 ? BONE : IVORY, under: 0.4 });
    }
    bar(b, Array.from({ length: 22 }, (_, i) => on(i / 21, 1.4).add(V(0, 1.4))), q => lerp(2.3, 1.25, q), GOLD, 1);
    // the claw at the bend
    plume(b, on(0.98, 1.5), V(0.75 * k, 0.75, 0.2), 9, 3.2, OUT, { body: GOLD, under: 0 });
    yield;
  }
  /* a sun behind its head */
  const head = V(0, 86, 0);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TAU,
      big = i % 2 === 0;
    if (Math.sin(a) < -0.5) continue;
    plume(b, head.clone().add(V(Math.cos(a) * 14.5, Math.sin(a) * 14.5, 1.2)), V(Math.cos(a), Math.sin(a), 0), big ? 11 : 6.5, big ? 2.4 : 1.7, OUT, { body: GOLD, under: 0 });
  }
  const gild = { gold: 1 };
  b.sheet(
    [12.2, 13, 14.6, 15.4].map((r, i) => Array.from({ length: 49 }, (_, j) => head.clone().add(V(Math.cos((j / 48) * TAU) * r, Math.sin((j / 48) * TAU) * r, [1, 2.8, 2.8, 1][i])))).reverse(),
    C(GOLD),
    gild,
  );
  yield;
  /* the body: half a column that swells at the breast, tiled with feathers */
  const wide = (v: number) => (v < 52 ? lerp(8.5, 13.6, smooth(16, 50, v)) : lerp(13.6, 7.6, smooth(54, 80, v))),
    deep = (v: number) => (v < 54 ? lerp(8, 15, smooth(16, 52, v)) : lerp(15, 9.5, smooth(56, 80, v))),
    skin = (a: number, v: number, off = 0) => V(Math.sin(a) * (wide(v) + off), v, Math.cos(a) * (deep(v) + off) + 1.5);
  b.sheet(
    Array.from({ length: 17 }, (_, i) => Array.from({ length: 15 }, (_, j) => skin(lerp(-1.75, 1.75, j / 14), 14 + i * 4.2))),
    C(BONE),
    { open: 0.35 },
  );
  for (let r = 0; r < 15; r++) {
    const v = 80 - r * 4,
      n = 9 + (r % 2);
    for (let i = 0; i < n; i++) {
      const a = lerp(-1.5, 1.5, (i + 0.5) / n),
        at = skin(a, v, 0.5),
        to = skin(a, v - 6, 0.9);
      plume(b, at, to.clone().sub(at), 8.4, 5.1, V(Math.sin(a) * deep(v), 0.12, Math.cos(a) * wide(v)).normalize(), { body: (r + i) % 2 ? IVORY : BONE, tip: r % 4 === 2 ? GOLD : r % 4 === 0 ? CORAL : IVORY, from: 0.76, under: 0.55 });
    }
    if (r % 5 === 4) yield;
  }
  /* the tail, down into the lava */
  for (let i = -4; i <= 4; i++) plume(b, V(i * 1.7, 27, 3.4 - Math.abs(i) * 0.6), V(i * 0.085, -1, 0.02), 33 - Math.abs(i) * 1.6, 6.4, OUT, { body: i % 2 ? BONE : IVORY, tip: i % 2 ? TEAL : IVORY, spine: true, tilt: i * 0.03 });
  /* its feet, round the edge of a stone that stands out of the wall */
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, hex: number, gold = 0) => {
    const g = new THREE.BoxGeometry(w, h, d, 6, 1, 1);
    b.solid(g, new THREE.Matrix4().makeTranslation(x, y, z), hex, { gold, open: 0.9 });
  };
  block(0, 11.5, 9, 40, 5, 22, BONE);
  block(0, 14.4, 9.4, 42, 1.2, 23, GOLD, 1);
  block(0, 4, 7, 34, 10, 18, SAND);
  for (const k of [-1, 1]) {
    bar(b, [V(k * 7.5, 30, 9), V(k * 8, 23, 12), V(k * 8, 17, 13)], q => lerp(4, 2.2, q), GOLD, 1);
    for (const t of [-1, 0, 1]) bar(b, [V(k * 8, 17.5, 13), V(k * 8 + t * 3, 18.6, 17), V(k * 8 + t * 4.6, 17, 20.5), V(k * 8 + t * 5, 12.5, 22)], q => lerp(2, 0.25, q ** 1.4), GOLD, 1);
  }
  yield;
  /* the head, bent to look down at whoever comes in */
  const of = (x: number, y: number, z: number) => V(x, y, z).applyMatrix4(NOD),
    to = (x: number, y: number, z: number) => V(x, y, z).transformDirection(NOD),
    skull = (a: number, z: number, off = 0) => {
      const r = Math.sqrt(Math.max(0, 1 - ((z - 0.2) / 11) ** 2)),
        front = smooth(2, 10, z);
      return of(Math.cos(a) * (7 * r + off), Math.sin(a) * (6.6 * r + off) * (Math.sin(a) > 0 ? lerp(1, 0.72, front) : lerp(1, 0.9, front)), z);
    };
  b.sheet(
    Array.from({ length: 13 }, (_, i) => Array.from({ length: 18 }, (_, j) => skull((j / 18) * TAU, lerp(-9, 10.8, i / 12)))),
    C(BONE),
    { open: 0.55 },
    true,
  );
  // feathers swept back from the beak, row over row
  for (const [z, n, long, wide] of [
    [-5, 15, 10, 4.6],
    [-1.5, 15, 8.6, 4.2],
    [2, 14, 7.6, 3.6],
    [5.2, 12, 6.6, 3],
    [7.8, 9, 5.4, 2.6],
    [9.6, 7, 4.4, 2.6],
  ]) for (let i = 0; i < n; i++) {
    const a = ((i + (n % 2 ? 0.5 : 0)) / n) * TAU,
      at = skull(a, z, 0.2),
      away = to(Math.cos(a), Math.sin(a), 0);
    plume(b, at, to(Math.cos(a) * 0.34, Math.sin(a) * 0.3 + (Math.sin(a) < -0.2 ? -0.7 : 0.05), -1), long, wide, away, { body: (i + n) % 2 ? BONE : IVORY, tip: z === 2 ? CORAL : IVORY, from: 0.72, under: 0.4 });
  }
  yield;
  // the beak: deep at the root, over and down to a point
  const beak: [number, number, number, number][] = [
    [6.6, 0.2, 3.9, 4.0],
    [10.4, 0.7, 3.2, 3.9],
    [13.4, 0.4, 2.5, 3.5],
    [16.2, -1.3, 1.8, 2.9],
    [17.9, -4.3, 1.15, 2.0],
    [18.1, -7.4, 0.6, 1.1],
    [17.5, -10, 0.08, 0.14],
  ];
  b.sheet(
    beak.map(([z, y, w, h], i) => Array.from({ length: 12 }, (_, j) => {
      const a = (j / 12) * TAU,
        bend = i < 2 ? 0 : (i - 1) * 0.36;
      return of(Math.cos(a) * w * (Math.sin(a) > 0 ? 0.8 : 1), y + Math.sin(a) * h * Math.cos(bend), z + Math.sin(a) * h * Math.sin(bend));
    })).reverse(),
    C(GOLD),
    gild,
    true,
  );
  // and what it shuts on
  b.sheet(
    [[6, -3.4, 3.4, 2.2], [10, -3.2, 2.6, 1.7], [13.4, -3.4, 1.5, 1], [15.4, -4, 0.1, 0.1]].map(([z, y, w, h]) => Array.from({ length: 10 }, (_, j) => of(Math.cos((j / 10) * TAU) * w, y + Math.sin((j / 10) * TAU) * h, z))).reverse(),
    C(0xc08a48),
    { gold: 0.7 },
    true,
  );
  for (const k of [-1, 1]) {
    // a dark socket, and the brow over it, which is most of a hawk's look
    b.sheet(
      [0, 1.1, 2.3].map((r, i) => Array.from({ length: 12 }, (_, j) => {
        const a = (j / 12) * TAU;
        return EYE(k).add(to(0, 0, 0)).add(to(k * 0.62, 0, 0.78).multiplyScalar([-0.5, 0.1, -0.5][i])).add(to(0.78, 0, -k * 0.62).multiplyScalar(Math.cos(a) * r)).add(to(0, 1, 0).multiplyScalar(Math.sin(a) * r));
      })),
      C(0x3a2622),
      { open: 0.5 },
      true,
    );
    bar(b, [of(k * 1.1, 1.9, 12.6), of(k * 3.6, 2.5, 11), of(k * 6.4, 3.6, 7.2), of(k * 8.6, 4.8, 1.5), of(k * 9.2, 5.6, -3)], q => lerp(1.5, 0.25, q ** 1.5), GOLD, 1);
    // and the ruff
    for (let i = 0; i < 6; i++) plume(b, of(k * (6.4 - i * 1.1), -3.2 - i * 0.7, 1.5 + i * 0.6), to(k * (0.6 - i * 0.11), -1, 0.05), 10.5, 4.4, to(k * 0.55, 0.1, 0.8), { body: i % 2 ? BONE : IVORY, tip: GOLD, from: 0.8, under: 0.4 });
  }
  yield;
}
const EYES = [-1, 1].map(k => onWall(EYE(k)));

/* ---------------------------------------------------------------- the rest of the room */
function* furniture(b: Carver): Making<void> {
  const rng = seeded(907);
  b.place = p => p;
  /* ribs from the wall up to a ring round the way the light comes in */
  const N = 12;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * TAU,
      north = Math.abs(Math.atan2(Math.cos(a), -Math.sin(a))), // 0 behind the hawk
      foot = north < 1.45 ? -243 : ROOM.lava - 3,
      S = 26,
      rows = Array.from({ length: S + 1 }, (_, j) => {
        const y = lerp(foot, -216.6, smooth(0, 1, j / S) * 0.35 + (j / S) * 0.65),
          r = wallAt(Math.min(y, -216)) + 8,
          w = 2.4,
          d = 7,
          at = (across: number, inn: number) => V(ROOM.x + Math.cos(a) * (r - inn) - Math.sin(a) * across, y - inn * smooth(-262, -216, y) * 0.9, ROOM.z + Math.sin(a) * (r - inn) + Math.cos(a) * across);
        return [at(w, 0), at(w, d * 0.75), at(w * 0.45, d), at(-w * 0.45, d), at(-w, d * 0.75), at(-w, 0)];
      });
    for (let j = 0; j < S; j++) for (let q = 0; q < 5; q++) b.quad(rows[j][q + 1], rows[j][q], rows[j + 1][q], rows[j + 1][q + 1], C(j % 4 === 3 ? SAND : BONE).multiplyScalar(0.92 + rng() * 0.12), { gold: q === 2 ? 1 : 0, open: q === 0 || q === 4 ? 0.7 : 1 });
  }
  yield;
  const ring = (r: number, y: number, w: number, h: number, n: number, hex: number, gold = 0, gap = 0.03) => {
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) * (TAU / n);
      b.solid(new THREE.BoxGeometry(w, h, ((TAU * r) / n) * (1 - gap)), new THREE.Matrix4().makeRotationY(-a).setPosition(ROOM.x + Math.cos(a) * r, y, ROOM.z + Math.sin(a) * r), hex, { gold });
    }
  };
  ring(23, -217.5, 4.5, 5, 24, BONE);
  ring(21.2, -219.6, 2, 2.2, 24, GOLD, 1, 0);
  yield;
  /* the door: a round arch of great stones with gold let into it */
  const door = ROOM.z + wallAt(-281) + 1.5;
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.5) / 18) * TAU,
      big = i === 4 || i === 13;
    if (i === 4) continue;
    for (const [r, w, h, d, hex, gold] of [
      [17.6, big ? 7 : 5.4, ((TAU * 17.6) / 18) * 0.97, 7, i % 2 ? BONE : IVORY, 0],
      [15.3, 1, ((TAU * 15.3) / 18) * 1.01, 7.6, GOLD, 1],
      [20.2, 0.9, ((TAU * 20.2) / 18) * 0.99, 5, GOLD, 1],
    ])
      b.solid(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeRotationZ(a).setPosition(ROOM.x + Math.cos(a) * r, -281 + Math.sin(a) * r, door), hex, { gold });
  }
  yield;
  /* basalt that stands out of the lake, in bundles */
  for (const [x, z, r, top] of STANDS.slice(2)) {
    const n = Math.round(r * 2.6);
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.3) / n) * r * 0.86,
        a = i * 2.4,
        w = r * 0.3 * (0.85 + rng() * 0.3),
        h = top - q * q * 0.35 - rng() * r * 0.9 * (i ? 1 : 0),
        tall = h - ROOM.lava + 4;
      b.solid(new THREE.CylinderGeometry(w, w * 1.04, tall, 6), new THREE.Matrix4().makeRotationY(rng() * 3).setPosition(x + Math.cos(a) * q, h - tall / 2, z + Math.sin(a) * q), 0x6b5a5c, { wild: 0.8 }, 0.16);
    }
  }
  yield;
  /* the nest: a stepped stone under the light, and a ring of spikes laid like twigs, some of them gold */
  const [cx, cz, cr, top] = STANDS[1],
    drum = (r: number, y0: number, y1: number, hex: number, n = 24, gold = 0) => b.solid(new THREE.CylinderGeometry(r, r * 1.03, y1 - y0, n), new THREE.Matrix4().makeTranslation(cx, (y0 + y1) / 2, cz), hex, { gold }, 0.05);
  drum(cr * 1.18, ROOM.lava - 3, top - 13, SAND, 16);
  drum(cr * 1.02, top - 13, top - 7, BONE);
  drum(cr * 1.06, top - 7, top - 6, GOLD, 24, 1);
  drum(cr * 0.8, top - 6, top - 2.6, IVORY);
  for (let i = 0; i < 150; i++) {
    const a = rng() * TAU,
      lift = rng(),
      r = lerp(5.6, 11.5, Math.sqrt(rng())) * lerp(0.92, 1.12, lift),
      y = top - 4 + lerp(0, 5.4, lift) * smooth(4, 10, r),
      yaw = a + Math.PI / 2 + (rng() - 0.5) * 1.15,
      way = V(Math.cos(yaw), (rng() - 0.42) * 0.55, Math.sin(yaw)).normalize(),
      long = lerp(7, 14, rng()),
      m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), way)).setPosition(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r),
      gold = i % 4 === 0;
    b.solid(new THREE.ConeGeometry(gold ? 0.36 : 0.5, long, 5), m, gold ? GOLD : [IVORY, BONE, 0x6e5346][i % 3], { gold: +gold, open: 0.5 + 0.5 * lift }, 0.1);
  }
  yield;
  /* what it shed: long feathers of stone lying in the nest */
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    plume(b, V(cx + Math.cos(a) * 1.5, top - 1.6 + i * 0.05, cz + Math.sin(a) * 1.5), V(Math.cos(a), 0.2, Math.sin(a)), 6.5, 2, V(0, 1, 0), { body: i % 3 ? IVORY : CORAL, tip: i % 2 ? TEAL : IVORY, under: 0.2, spine: true });
  }
}

/* ---------------------------------------------------------------- what moves */
const FLOW = /* glsl */ `
  uniform float uTime; varying vec2 vF; varying float vEdge; varying vec3 vP;
  ${GL_NOISE}
  ${GL_LAVA}
  ${GL_AIR}
`;
/** Lava pouring over an edge. `aFlow` is where a point is in it: across and along, in metres. */
export const pourMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uCrust: CRUST, ...AIR },
    vertexShader: `attribute vec3 aFlow; varying vec2 vF; varying float vEdge; varying vec3 vP; void main(){ vF=aFlow.xy; vEdge=aFlow.z; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      ${FLOW}
      void main(){
        float t = uTime * 7.;
        float rag = vn(vec2(vF.x * .55, vF.y * .11 - t * .11)) * .6 + vn(vec2(vF.x * 1.7 + 4., vF.y * .3 - t * .3)) * .4;
        if (vEdge + rag * .55 < .42) discard;
        vec3 c = lavaAt(vec2(vF.x * 1.5, vF.y * .42 - t * .42), .34, 0.) * 1.15;
        c = mix(c, vec3(2.1, .85, .12), smoothstep(.62, .82, rag) * .65);
        c *= mix(.5, 1., smoothstep(.42, .75, vEdge + rag * .55));
        c *= mix(vec3(1.), vec3(.92, .6, .62), smoothstep(-165., -135., vP.y)); // by daylight it has the red of the canyon's
        gl_FragColor = vec4(inAir(c, distance(cameraPosition, vP)), 1.);
      }
    `,
  });
/** Lava that lies in the rooms and tunnels: the same as the canyon's, in this place's own haze. */
export const lakeMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uCrust: CRUST, ...AIR },
    vertexShader: `varying vec2 vF; varying float vEdge; varying vec3 vP; void main(){ vF=position.xz; vEdge=1.; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `${FLOW} void main(){ gl_FragColor = vec4(inAir(lavaAt(vF, .06, 0.), distance(cameraPosition, vP)), 1.); }`,
  });
/** The light that falls in, with dust in it. */
function shaft() {
  const g = new THREE.CylinderGeometry(17, 27, SKY.y + 12 - (ROOM.lava + 1), 48, 1, true).translate(ROOM.x, (SKY.y + 12 + ROOM.lava + 1) / 2, ROOM.z),
    m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        uniforms: { uTime: TIME, uFlare: FLARE },
        vertexShader: `varying vec3 vP, vN; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uFlare; varying vec3 vP, vN;
          ${GL_NOISE}
          void main(){
            // how much of the shaft the eye looks through here: most in the middle, nothing at its edge
            vec3 d = normalize(vP - cameraPosition), n = normalize(vN);
            vec2 e = normalize(d.xz), r = vP.xz - vec2(${ROOM.x.toFixed(1)}, ${ROOM.z.toFixed(1)});
            float R = length(r), thick = abs(dot(e, r / R));
            float a = atan(r.y, r.x), h = (vP.y - ${ROOM.lava.toFixed(1)}) / ${(SKY.y - ROOM.lava).toFixed(1)};
            float streak = vn(vec2(a * 5. + uTime * .03, h * 1.2 + uTime * .02)) * .6 + vn(vec2(a * 13. - uTime * .05, h * 2. + 7.)) * .4;
            float k = thick * thick * mix(.35, 1.25, streak) * mix(.10, 1., smoothstep(0., .95, h));
            gl_FragColor = vec4(vec3(.62, .44, .21) * k * (.62 + uFlare * 1.3), 1.);
          }
        `,
      }),
    );
  m.renderOrder = 4;
  return m;
}
/** Dust and small feathers that go round in the light and slowly up. */
function motes() {
  const n = 420,
    q = new Float32Array(n * 4),
    p = new Float32Array(n * 3),
    rng = seeded(77);
  for (let i = 0; i < n; i++) q.set([Math.sqrt(rng()) * (i % 3 ? 24 : 58), rng() * TAU, rng(), rng()], i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(q, 4));
  g.boundingSphere = new THREE.Sphere(V(ROOM.x, ROOM.y, ROOM.z), 100);
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: TIME, uFlare: FLARE, uTall: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform float uTime, uFlare; varying float vA;
        void main(){
          float up = fract(aSeed.z + uTime * (.006 + .012 * aSeed.w)), a = aSeed.y + uTime * (.05 + .10 * aSeed.w);
          float r = aSeed.x * (1.1 - .35 * up) + sin(uTime * .4 + aSeed.y * 9.) * 1.5;
          vec4 mv = viewMatrix * vec4(${ROOM.x.toFixed(1)} + cos(a) * r, mix(${(ROOM.lava + 3).toFixed(1)}, -212., up), ${ROOM.z.toFixed(1)} + sin(a) * r, 1.);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(0., .08, up) * smoothstep(1., .85, up) * (.45 + .55 * sin(uTime * (1. + aSeed.w * 2.) + aSeed.y * 20.)) * smoothstep(2., 9., -mv.z);
          gl_PointSize = clamp(projectionMatrix[1][1] * 150. * (.5 + aSeed.w) / -mv.z, 1.5, 7.) ;
        }
      `,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(1.5, 1.05, .5) * smoothstep(1., .1, d) * vA * .8, 1.); }`,
    }),
  );
  m.frustumCulled = true;
  m.renderOrder = 5;
  return m;
}
/** Two falls of lava between the ribs, left and right of the way in. */
const POURS = [
  { a: 0.32, y: -272, w: 11 },
  { a: Math.PI - 0.32, y: -272, w: 11 },
] as const;
function pours() {
  const pos: number[] = [],
    flow: number[] = [],
    idx: number[] = [];
  for (const { a, y, w } of POURS) {
    const N = 14,
      M = 8,
      from = pos.length / 3;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= M; j++) {
        const t = i / N,
          h = lerp(y, ROOM.lava - 1, t),
          s = (j / M - 0.5) * w * lerp(0.8, 1.25, t),
          r = wallAt(h) + 5 - 2.4 * Math.sqrt(t) - 1.6 * smooth(0, 0.08, t) - 1.2 * (1 - (2 * (j / M) - 1) ** 2);
        pos.push(ROOM.x + Math.cos(a) * r - Math.sin(a) * s, h, ROOM.z + Math.sin(a) * r + Math.cos(a) * s);
        flow.push(s, y - h, Math.min(1, (1 - Math.abs(2 * (j / M) - 1)) * 2.2));
      }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const o = from + i * (M + 1) + j;
        idx.push(o, o + 1, o + M + 2, o, o + M + 2, o + M + 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
  g.setIndex(idx);
  return g;
}

/** A band of runes round the wall, but for where the wings and the door are. */
function runes() {
  const pos: number[] = [],
    rng = seeded(31),
    put = (a: number, y: number, w: number, h: number) => {
      const r = wallAt(y) + 1.6,
        at = (s: number, v: number) => [ROOM.x + Math.cos(a) * r - Math.sin(a) * s, y + v, ROOM.z + Math.sin(a) * r + Math.cos(a) * s],
        [p, q, c, d] = [at(-w, -h), at(w, -h), at(w, h), at(-w, h)];
      pos.push(...p, ...q, ...c, ...p, ...c, ...d);
    };
  for (let i = 0; i < 90; i++) {
    const a = -0.12 + ((i + 0.5) / 90) * (Math.PI + 0.24);
    if (Math.abs(a - Math.PI / 2) < 0.4) continue;
    const y = -262,
      kind = (rng() * 4) | 0;
    put(a, y, 0.16, 1.9);
    if (kind !== 1) put(a + 0.012, y + (kind ? 1.2 : -0.4), 0.7, 0.16);
    if (kind > 1) put(a + 0.021, y - 0.6, 0.16, 1.1);
    if (i % 6 === 0) for (const e of [-1, 1]) put(a, y + e * 3.1, 0.34, 0.34);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16, 0.72, 0.64), fog: false, side: THREE.DoubleSide }));
}
/** Everything in the room but its walls. */
export function* furnish(stone: THREE.Material, pour: THREE.Material, lake: THREE.Material): Making<THREE.Object3D[]> {
  const a = new Carver(hallLight, 1),
    b = new Carver(hallLight, 1);
  yield* hawk(a);
  const statue = new THREE.Mesh(a.build(), stone);
  yield;
  yield* furniture(b);
  const rest = new THREE.Mesh(b.build(), stone);
  yield;
  const eyes = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.86, 0.1), fog: false })),
    ball = EYES.map(p => new THREE.OctahedronGeometry(1.15, 2).translate(p.x, p.y, p.z).toNonIndexed().attributes.position.array as Float32Array),
    both = new Float32Array(ball[0].length * 2);
  both.set(ball[0]);
  both.set(ball[1], ball[0].length);
  eyes.geometry.setAttribute('position', new THREE.BufferAttribute(both, 3));
  return [statue, rest, eyes, runes(), new THREE.Mesh(new THREE.CircleGeometry(ROOM.r + 9, 40).rotateX(-Math.PI / 2).translate(ROOM.x, ROOM.lava, ROOM.z), lake), new THREE.Mesh(pours(), pour), shaft(), motes()];
}
