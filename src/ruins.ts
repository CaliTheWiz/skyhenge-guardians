/* SKYHENGE GUARDIANS / ruins.ts
   The shapes that everything standing in the desert is made from: hewn blocks with broken corners, turned columns, limbs that bend and
   taper, cloth, and the sand that lies against the foot of it all. Then the large things themselves: pyramids and the ships that came
   down. They are made to be flown up to, all the way round. */
import * as THREE from 'three';
import { TAU, clamp, fbm, hash2, lerp, seeded, smooth } from './config';
import { ALONG } from './fabric';
import { GUST, TIME } from './textures';
import { speck } from './grain';
import { breach, line } from './robbed';
import { GeoBatch, M, box } from './world';
import type { Random } from './types';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const STONES = [0xc9a877, 0xbf9866, 0xd4b586, 0xb58c5e] as const;
export const GOLD = { gold: 1, jitter: 0.06 } as const;
/** How high the ground is somewhere. */
export type Ground = (x: number, z: number) => number;

/** While `on`, all that is made here has fewer corners: the shape that stands in for a thing while it is far off (strata.ts, `twice`). */
export const rough = { on: false };
/** A batch for what fabric.ts draws. */
export function quarry(seed: number) {
  const b = new GeoBatch(seeded(seed), 0);
  b.patina = true;
  b.crisp = 40;
  return b;
}
const _c = new THREE.Color();
/** Two triangles, seen from the side that a, b, c, d run against the clock on. */
export function quad(b: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, e: THREE.Vector3, colour: THREE.Color, code = 0) {
  b.tri(a, c, d, colour, code);
  b.tri(a, d, e, colour, code);
}

/** A block with its edges taken off, `v` wide, and more of it gone at some corners. Its middle is at the middle. */
export function hewn(w: number, h: number, d: number, v = Math.min(w, h, d) * 0.07, seed = 0, chips = 0.35): THREE.BufferGeometry {
  if (rough.on) return box(w, h, d).toNonIndexed();
  const pos: number[] = [],
    half = [w / 2, h / 2, d / 2],
    // each corner is cut to its own depth
    bite = Array.from({ length: 8 }, (_, i) => v * (hash2(seed * 3.7 + i, i * 1.9 + seed) < chips ? 1.8 + 3.2 * hash2(i, seed + 5) : 0.7 + 0.6 * hash2(seed, i))),
    most = Math.min(w, h, d) * 0.4,
    /** The point of a corner that lies on the face across `axis`. */
    at = (i: number, axis: number) => {
      const o = V(),
        k = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1],
        c = Math.min(most, bite[i]);
      for (let a = 0; a < 3; a++) o.setComponent(a, k[a] * (half[a] - (a === axis ? 0 : c)));
      return o;
    },
    tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      // whichever way round shows it from outside
      const out = _n.crossVectors(_a.subVectors(b, a), _b.subVectors(c, a)).dot(_a.copy(a).add(b).add(c)) > 0;
      for (const p of out ? [a, b, c] : [a, c, b]) pos.push(p.x, p.y, p.z);
    };
  for (let axis = 0; axis < 3; axis++) {
    const [p, q] = [1 << ((axis + 1) % 3), 1 << ((axis + 2) % 3)];
    for (const on of [0, 1 << axis]) {
      const [a, b, c, e] = [on, on | p, on | p | q, on | q].map(i => at(i, axis));
      tri(a, b, c);
      tri(a, c, e);
    }
    // the edges that run along this axis
    const [y, z] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const k of [0, p, q, p | q]) {
      const [i, j] = [k, k | (1 << axis)],
        [a, b, c, e] = [at(i, y), at(j, y), at(j, z), at(i, z)];
      tri(a, b, c);
      tri(a, c, e);
    }
  }
  for (let i = 0; i < 8; i++) tri(at(i, 0), at(i, 1), at(i, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
const _a = V(),
  _b = V(),
  _n = V();

/** Something round that is turned: rings of (radius, height), with `n` corners, and fluted that many deep if `flute` says so. */
export function turned(rows: readonly (readonly [r: number, y: number])[], n: number, flute = 0) {
  if (rough.on) (n = Math.max(6, Math.ceil(n * 0.5))), (flute = 0);
  const pos: number[] = [],
    ring = ([r, y]: readonly [number, number]) => Array.from({ length: n }, (_, j) => V(Math.cos((j / n) * TAU) * r * (j % 2 ? 1 - flute : 1), y, Math.sin((j / n) * TAU) * r * (j % 2 ? 1 - flute : 1))),
    put = (...q: THREE.Vector3[]) => q.forEach(p => pos.push(p.x, p.y, p.z)),
    [foot, head] = [V(0, rows[0][1], 0), V(0, rows[rows.length - 1][1], 0)];
  let a = ring(rows[0]);
  for (let j = 0; j < n; j++) put(foot, a[j], a[(j + 1) % n]);
  for (let i = 1; i < rows.length; i++) {
    const q = ring(rows[i]);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      put(a[j], q[j], a[k]);
      put(a[k], q[j], q[k]);
    }
    a = q;
  }
  for (let j = 0; j < n; j++) put(head, a[(j + 1) % n], a[j]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Something that runs through points and tapers as it goes: a rib, a horn, a spar, a rope. `size` says how thick it is there, across and the
    other way, `n` how many sides it has. The way its fibres run is `code`. */
export function limb(b: GeoBatch, pts: readonly THREE.Vector3[], size: (t: number) => readonly [number, number], n: number, colour: THREE.ColorRepresentation, { code = 0, rows = pts.length * 3, up = V(0, 1, 0), crisp = 70, at = null as THREE.Matrix4 | null, jitter = 0.05 } = {}) {
  if (rough.on) (n = Math.max(4, Math.ceil(n * 0.5))), (rows = Math.max(2, Math.ceil(rows * 0.45)));
  const curve = new THREE.CatmullRomCurve3(pts as THREE.Vector3[], false, 'centripetal'),
    was = b.crisp,
    c = new THREE.Color(colour),
    side = V(),
    ring = (t: number) => {
      const p = curve.getPoint(t),
        d = curve.getTangent(t);
      side.crossVectors(up, d);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      const top = V().crossVectors(d, side).normalize(),
        [w, h] = size(t);
      return Array.from({ length: n }, (_, j) => {
        const a = ((j + 0.5) / n) * TAU,
          q = p.clone().addScaledVector(side, Math.cos(a) * w).addScaledVector(top, Math.sin(a) * h);
        return at ? q.applyMatrix4(at) : q;
      });
    };
  b.crisp = crisp;
  let a = ring(0);
  const end = (r: THREE.Vector3[], flip: boolean) => {
    for (let j = 1; j + 1 < n; j++) flip ? b.tri(r[0], r[j + 1], r[j], c, code) : b.tri(r[0], r[j], r[j + 1], c, code);
  };
  end(a, true);
  for (let i = 1; i <= rows; i++) {
    const q = ring(i / rows);
    _c.copy(c).multiplyScalar(1 + (b.rng() - 0.5) * 2 * jitter);
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      b.tri(a[j], a[k], q[j], _c, code);
      b.tri(a[k], q[k], q[j], _c, code);
    }
    a = q;
  }
  end(a, false);
  b.crisp = was;
  return b;
}
/** A thin line from one place to another, that hangs in the middle. */
export const rope = (b: GeoBatch, from: THREE.Vector3, to: THREE.Vector3, sag = 0, r = 0.09, colour = 0x8a6b45) =>
  limb(b, sag ? [from, from.clone().lerp(to, 0.5).add(V(0, -sag, 0)), to] : [from, to], () => [r, r], 4, colour, { rows: sag ? 6 : 1, code: Math.abs(to.y - from.y) > Math.hypot(to.x - from.x, to.z - from.z) ? ALONG.y : ALONG.z });

/** How far something has to go down so that none of its feet are less than `deep` in the ground. `m` is where it stands. */
export function settle(feet: readonly THREE.Vector3[], m: THREE.Matrix4, ground: Ground, deep: number) {
  let drop = -Infinity;
  for (const f of feet) {
    _a.copy(f).applyMatrix4(m);
    drop = Math.max(drop, _a.y + deep - ground(_a.x, _a.z));
  }
  return drop;
}
/** Where something lies on the ground and leans the way it does: at x, z, turned by `yaw`, `wide` across and `long` along. */
export function laid(x: number, z: number, yaw: number, wide: number, long: number, ground: Ground, size = 1) {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)],
    pitch = Math.atan2(ground(x - s * long, z - c * long) - ground(x + s * long, z + c * long), long * 2),
    roll = Math.atan2(ground(x + c * wide, z - s * wide) - ground(x - c * wide, z + s * wide), wide * 2);
  return M(x, ground(x, z), z, pitch, yaw, roll, size);
}
/** Sand that has blown up against something. `loop` goes round its foot, against the clock seen from above, `tall` is how high it lies there and
    `wide` how far out it runs. It goes under the ground at both edges, so that it never shows one. */
export function drift(loop: readonly THREE.Vector3[], ground: Ground, tall: (p: THREE.Vector3, out: THREE.Vector3, i: number) => number, wide: number, closed = true) {
  const pos: number[] = [],
    idx: number[] = [],
    n = loop.length,
    steps = [-0.22, 0, 0.12, 0.28, 0.5, 0.75, 1];
  for (let i = 0; i < n; i++) {
    const p = loop[i],
      a = loop[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
      q = loop[closed ? (i + 1) % n : Math.min(n - 1, i + 1)],
      out = V(q.z - a.z, 0, -(q.x - a.x)).normalize().multiplyScalar(-1),
      h = tall(p, out, i),
      far = wide * (0.7 + 0.6 * fbm(p.x * 0.06, p.z * 0.06));
    for (const t of steps) {
      const x = p.x + out.x * far * t,
        z = p.z + out.z * far * t,
        k = 1 - clamp(t, 0, 1);
      pos.push(x, ground(x, z) + h * k * k * (0.75 + 0.5 * fbm(x * 0.11 + 5, z * 0.11)) - 0.5 * smooth(0.55, 1, t) - (t === 1 ? 0.9 : 0), z);
    }
    if (i || closed)
      for (let j = 0; j + 1 < steps.length; j++) {
        const o = i * steps.length + j,
          w = ((i + n - 1) % n) * steps.length + j;
        idx.push(w, w + 1, o, o, w + 1, o + 1);
      }
  }
  return upward(pos, idx);
}
/** The way the wind has always blown there. What it carries lies deepest on that side of a thing. */
export const lee = (x: number, z: number) => Math.max(0, x * 0.75 + z * 0.66);
/** The same as one round heap, for what is not a wall: under a hull, about a rib. `m` is where it lies, `a` and `b` how far it reaches across
    and along, and it is `tall` a little way in from its edge. */
export function heap(m: THREE.Matrix4, a: number, b: number, tall: number, ground: Ground, n = 26) {
  const pos: number[] = [],
    idx: number[] = [],
    rows = 6,
    mid = V().setFromMatrixPosition(m);
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j < n; j++) {
      const r = i / rows,
        t = (j / n) * TAU,
        p = V(Math.cos(t) * a * r, 0, Math.sin(t) * b * r).applyMatrix4(m),
        far = Math.hypot(p.x - mid.x, p.z - mid.z) || 1,
        h = tall * (0.7 + 0.9 * lee((p.x - mid.x) / far, (p.z - mid.z) / far) * r) * (0.7 + 0.6 * fbm(p.x * 0.11 + 5, p.z * 0.11));
      pos.push(p.x, ground(p.x, p.z) + h * smooth(1, 0.35, r) - 0.5 * smooth(0.6, 1, r) - (i === rows ? 0.8 : 0), p.z);
      if (!i) continue;
      const o = (i - 1) * n,
        k = (j + 1) % n;
      idx.push(o + j, o + k, o + n + j, o + k, o + n + k, o + n + j);
    }
  return upward(pos, idx);
}
/** A shape whose upper side is the one that shows, whichever way round it was put together. */
function upward(pos: number[], idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  let up = 0;
  for (let i = 1; i < g.attributes.normal.array.length; i += 3) up += g.attributes.normal.array[i];
  if (up < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}
/** Blocks that have come off something and lie about its foot, each sunk in and at its own slant. */
export function rubble(b: GeoBatch, spots: readonly (readonly [x: number, z: number])[], ground: Ground, size: number, q: Random, tones: readonly number[] = STONES) {
  for (const [x, z] of spots) {
    const s = size * (0.35 + q() ** 2 * 0.95),
      [w, h, d] = [s * (1 + q() * 0.7), s * (0.7 + q() * 0.3), s * (0.9 + q() * 0.4)];
    b.add(hewn(w, h, d, s * 0.08, q() * 99, 0.6), M(x, ground(x, z) + h * (0.02 + q() * 0.22), z, (q() - 0.5) * 0.8, q() * TAU, (q() - 0.5) * 0.8), tones[(q() * tones.length) | 0], { jitter: 0.04 });
  }
}

/* ---------- pyramids ---------- */
export interface Pyramid {
  readonly x: number;
  readonly z: number;
  /** Which way its door looks. */
  readonly turn: number;
  /** Half as wide as it is at the foot, and how much higher than that it is. */
  readonly half: number;
  readonly steep: number;
  /** How much of it still has its smooth white coat, from the top down, and how much of the top has fallen, 0 to 1. */
  readonly coat: number;
  readonly fallen: number;
  readonly seed: number;
  /** Robbers have been in it, from the back (robbed.ts). */
  readonly robbed?: boolean;
}
/** A pyramid of courses of hewn blocks. It is carried down on every side until the ground covers its foot, so that on a slope one side is
    higher than another and none of it hangs. Gives back what stops a ship: round things, and how high each reaches. */
export function pyramid(b: GeoBatch, o: Pyramid, ground: Ground) {
  const q = seeded(o.seed),
    [C, S] = [Math.cos(o.turn), Math.sin(o.turn)],
    /** From the pyramid's own axes to the world's. The door is at +z. */
    out = (x: number, y: number, z: number) => V(o.x + x * C + z * S, y, o.z - x * S + z * C),
    level = [0, 1, 2, 3].reduce((n, k) => n + ground(o.x + Math.cos(o.turn + (k * TAU) / 4) * o.half * 0.8, o.z + Math.sin(o.turn + (k * TAU) / 4) * o.half * 0.8), 0) / 4,
    apex = level + o.half * o.steep,
    wide = (y: number) => (apex - y) / o.steep;
  // down from there until its edge is under the ground everywhere
  let foot = level;
  for (let k = 0; k < 24; k++) {
    let bare = false;
    const w = wide(foot);
    for (let i = 0; i < 16 && !bare; i++) for (const [x, z] of [[(i / 8 - 1) * w, w], [(i / 8 - 1) * w, -w], [w, (i / 8 - 1) * w], [-w, (i / 8 - 1) * w]]) {
      const p = out(x, 0, z);
      bare ||= ground(p.x, p.z) < foot + 1;
    }
    if (!bare) break;
    foot -= 2;
  }
  const top = apex - Math.max(8, (apex - level) * o.fallen),
    white = new THREE.Color(0xe6d6b8),
    tone = STONES.map(c => new THREE.Color(c)),
    colour = new THREE.Color(),
    stops: { x: number; z: number; r: number; top: number }[] = [],
    courses: { y: number; h: number }[] = [];
  let y = foot,
    n = 0;
  while (y < top - 1.2) {
    const h = Math.min(top - y, lerp(5, 3.1, clamp((y - level) / (apex - level), 0, 1)) * (0.88 + 0.24 * q())),
      w = wide(y),
      w1 = wide(y + h),
      high = (y - level) / (apex - level),
      last = y + h >= top - 1.2;
    courses.push({ y, h });
    for (let side = 0; side < 4; side++) {
      const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side],
        /** `u` along the face, `d` out from the middle. */
        at = (u: number, yy: number, d: number) => out(u * c + d * s, yy, d * c - u * s),
        many = Math.max(1, Math.round((w * 2) / (h * 1.75))),
        cuts = Array.from({ length: many + 1 }, (_, i) => (i === 0 ? -w : i === many ? w : -w + ((i + (n % 2 ? 0.25 : -0.25) + (q() - 0.5) * 0.22) / many) * w * 2));
      for (let i = 0; i < many; i++) {
        let [u0, u1] = [cuts[i], cuts[i + 1]];
        if (o.robbed && side === 2) {
          const [e0, e1] = [-breach(y - level, n, 0), breach(y - level, n, 1)];
          if (e1 && u0 < e0) u1 = Math.min(u1, e0);
          else if (e1 && u1 > e1) u0 = Math.max(u0, e1);
          else if (e1) continue;
        }
        const mid = (u0 + u1) / 2,
          end = i === 0 || i === many - 1,
          p = at(mid, y, w);
        if (ground(p.x, p.z) > y + h + 1.5) continue; // under the sand
        const ragged = fbm(mid * 0.05 + side * 7 + o.seed, y * 0.06) - 0.5,
          coated = o.coat > 0 && high > 1 - o.coat + ragged * 0.55,
          gone = !end && !coated && q() < 0.045 + (last ? 0.5 : high > (top - level) / (apex - level) - 0.12 && o.fallen > 0 ? 0.28 : 0),
          v = coated ? 0.1 : 0.22 + q() * 0.2,
          d0 = w - (gone ? h * 0.9 : 0) + (end || coated || gone ? 0 : (q() - 0.5) * 0.7),
          d1 = coated ? w1 + (d0 - w) : d0 - q() * 0.25,
          bite = () => (coated ? v : q() < 0.24 ? v + q() * 1.3 : v),
          [e0, e1, e2, e3] = [bite(), bite(), bite(), bite()],
          // the frame of the front, down in the joint, and the front itself inside that
          // the coat's corners lean in with it
          [t0, t1] = coated ? [Math.max(u0, -w1), Math.min(u1, w1)] : [u0, u1],
          F = [at(u0, y, d0 - v), at(u1, y, d0 - v), at(t1, y + h, d1 - v), at(t0, y + h, d1 - v)],
          G = [at(u0 + e0, y + e0, d0), at(u1 - e1, y + e1, d0), at(t1 - e2, y + h - e2, d1), at(t0 + e3, y + h - e3, d1)];
        colour.copy(coated ? white : tone[(q() * 4) | 0]).multiplyScalar(0.9 + q() * 0.2);
        quad(b, G[0], G[1], G[2], G[3], colour);
        for (let k = 0; k < 4; k++) {
          quad(b, F[k], F[(k + 1) % 4], G[(k + 1) % 4], G[k], colour);
          if (coated) continue;
          const o = b.gold.length - 6; // dark down in the joint
          b.gold[o] = b.gold[o + 1] = b.gold[o + 3] = -1;
        }
        // what one could stand on, back as far as the next course
        const back = coated ? w1 - 1 : w1 - h * 1.4;
        if (!coated || last || ragged < 0.1) quad(b, F[3], F[2], at(clamp(u1, -back, back), y + h, back), at(clamp(u0, -back, back), y + h, back), colour);
        if (gone) {
          // the sides of the gap that it left
          quad(b, at(u0, y, w - 0.3), at(u0, y, d0 - v), at(u0, y + h, d0 - v), at(u0, y + h, w - 0.3), colour);
          quad(b, at(u1, y, d0 - v), at(u1, y, w - 0.3), at(u1, y + h, w - 0.3), at(u1, y + h, d0 - v), colour);
          quad(b, at(u0, y + 0.02, w), at(u1, y + 0.02, w), at(u1, y + 0.02, d0 - v), at(u0, y + 0.02, d0 - v), colour);
        }
      }
    }
    if (last || (o.fallen > 0 && top - y < 14)) quad(b, out(-w1, y + h - 0.05, w1), out(w1, y + h - 0.05, w1), out(w1, y + h - 0.05, -w1), out(-w1, y + h - 0.05, -w1), tone[n % 4]);
    y += h;
    n++;
  }
  if (!o.fallen) {
    // the capstone is gold
    const w = wide(y) + 0.25,
      gold = new THREE.Color(0xffffff);
    for (let side = 0; side < 4; side++) {
      const t = (side * TAU) / 4 + TAU / 8,
        r = w * 1.42;
      b.tri(out(Math.sin(t - TAU / 4) * r, y, Math.cos(t - TAU / 4) * r), out(Math.sin(t) * r, y, Math.cos(t) * r), out(0, apex, 0), gold, 1);
    }
  } else {
    const q2 = seeded(o.seed + 9);
    for (let i = 0; i < 9; i++) {
      const w = wide(y),
        p = out((q2() - 0.5) * w * 1.7, 0, (q2() - 0.5) * w * 1.7),
        s = 2 + q2() * 3;
      b.add(hewn(s * 1.5, s, s * 1.2, 0.3, i * 7), M(p.x, y + s * 0.32, p.z, (q2() - 0.5) * 0.5, q2() * TAU, (q2() - 0.5) * 0.5), STONES[i % 4], { jitter: 0.05 });
    }
  }
  if (o.robbed) line(b, { ...o, level, apex }, courses, out, wide, seeded(o.seed + 21));
  // square, so round things: one that fills it and one toward each corner
  for (let k = 0; k < 7; k++) {
    const y0 = lerp(level - 6, top, k / 7),
      w = wide(y0),
      t = lerp(level - 6, top, (k + 1) / 7);
    stops.push({ x: o.x, z: o.z, r: w, top: t });
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const p = out(i * w * 0.62, 0, j * w * 0.62);
      stops.push({ x: p.x, z: p.z, r: w * 0.45, top: t });
    }
  }
  door();
  return { stops, foot, level, apex: top, wide, out };

  /** The way in: a front that stands out from the slope, with a winged sun over an opening that goes back into the dark. */
  function door() {
    const base = (() => {
        const p = out(0, 0, wide(level) + 3);
        return ground(p.x, p.z);
      })(),
      z = wide(base) + 1.5,
      k = o.half / 62,
      at = M(0, 0, 0, 0, 0, 0).setPosition(o.x, 0, o.z).multiply(new THREE.Matrix4().makeRotationY(o.turn)).multiply(M(0, base, z, 0, 0, 0, k)),
      put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number, opt = {}) => b.add(g, at.clone().multiply(m), c, { jitter: 0.04, ...opt }),
      r = seeded(o.seed + 3);
    for (const e of [-1, 1]) {
      // the walls either side, course by course, leaning back a little
      for (let i = 0; i < 6; i++) {
        const [w, h] = [7.4 - i * 0.18, 3.1];
        put(hewn(w, h, 17, 0.25, i * 3 + e + o.seed), M(e * (4 + w / 2), i * 3.12 - 1.2, -7.6 - i * 0.1), STONES[(i + (e > 0 ? 1 : 0)) % 4]);
      }
      // a guard's post, a needle of stone with a gold tip, well sunk
      put(hewn(4.6, 3, 4.6, 0.3, e + 40), M(e * 17, 0.1, 5), STONES[1]);
      put(new THREE.CylinderGeometry(1.05, 1.6, 19, 4).rotateY(TAU / 8), M(e * 17, 10.6, 5), STONES[2]);
      put(new THREE.ConeGeometry(1.06, 2.3, 4).rotateY(TAU / 8), M(e * 17, 21.2, 5), 0xffffff, GOLD);
      put(box(2.7, 0.34, 2.7), M(e * 17, 4.6, 5), 0xffffff, GOLD);
      for (const [j, l] of [[0, 8.6], [1, 7], [2, 5.4]] as const) put(hewn(l, 0.62, 0.5, 0.08, j), M(e * (1.9 + l / 2), 20.1 + j * 0.86 + 0.4, 1.5, 0, 0, e * (0.1 + j * 0.05)), 0xffffff, GOLD);
    }
    put(hewn(17.6, 3.4, 17, 0.3, o.seed + 1), M(0, 18.2, -7.8), STONES[2]);
    put(hewn(20.4, 1.5, 18, 0.35, o.seed + 2), M(0, 22.9, -7.9), STONES[0]);
    put(turned([[0.2, -0.5], [1.7, -0.5], [2, -0.15], [2, 0.15], [1.7, 0.5], [0.2, 0.5]], 20).rotateX(TAU / 4), M(0, 20.8, 1.3), 0xffffff, GOLD);
    put(hewn(22.6, 1.1, 1.2, 0.2, 5), M(0, 16.3, 1.2), 0xffffff, GOLD);
    // inside: floor, roof and a back wall that no light gets to
    const dark = 0x1c120c;
    put(box(9, 0.5, 15), M(0, -0.2, -7), 0x6b5138);
    put(box(9, 17, 0.6), M(0, 8, -14.6), dark);
    // steps up to it
    for (let i = 0; i < 6; i++) put(hewn(11 + i * 1.1, 1, 2.2, 0.12, i + o.seed), M(0, -0.35 - i * 0.62, 1.4 + i * 1.7), STONES[i % 4]);
    for (let i = 0; i < 5; i++) {
      const p = V((r() - 0.5) * 34, 0, 5 + r() * 14).applyMatrix4(at);
      rubble(b, [[p.x, p.z]], ground, 3.4 * k, r);
    }
  }
}

/* ---------- the ships that came down ---------- */
/** How long half of one is, and how wide and deep. */
const HULL = { half: 32, beam: 9.6, deep: 12.5 } as const;
/** Half as wide as it is, how high its rail and how low its keel are, `u` from the stern (-1) to the bow (1). */
const lines = (u: number) => {
  const f = Math.max(0, u),
    a = Math.max(0, -u);
  return { w: HULL.beam * Math.max(0, 1 - f ** 2.7) ** 0.72 * (1 - 0.42 * a ** 2.6), rail: 5.2 + 6.4 * f ** 2.3 + 4.6 * a ** 2.4, keel: -HULL.deep * 0.58 + 9.6 * f ** 4.2 + 3.4 * a ** 3 };
};
/** The skin of one: `t` from the keel to the rail, and `k` which side. */
const skin = (u: number, t: number, k: number, off = 0) => {
  const l = lines(u),
    a = t * (Math.PI / 2);
  return V(k * (Math.max(0, l.w) + off) * Math.sin(a) ** 0.72, l.keel + (l.rail - l.keel) * (1 - Math.cos(a)) ** 0.86 - off * Math.cos(a), u * HULL.half);
};
const WOODS = [0x7a4d2a, 0x8a5a33, 0x694023, 0x956741];
/** One part of a ship, from `u0` to `u1`, built in its own axes: the bow at +z, the rail at about 5. `torn` says which end it broke at. */
function part(b: GeoBatch, u0: number, u1: number, torn: 1 | -1, q: Random) {
  const n = 22,
    strakes = 12,
    step = 2 / n,
    frames = Math.ceil((u1 - u0) / step),
    c = new THREE.Color(),
    jag = (t: number, k: number) => 0.13 * hash2(Math.floor(t * strakes) * 3.1 + 7, k * 5.3) + 0.05 * hash2(Math.floor(t * strakes), k),
    ends = (t: number, k: number): [number, number] => [u0 + (torn < 0 ? jag(t, k) : 0), u1 - (torn > 0 ? jag(t, k) : 0)];
  b.crisp = 34;
  // planks, each lying over the one below it
  for (const k of [-1, 1])
    for (let i = 0; i < strakes; i++) {
      const [t0, t1] = [i / strakes, (i + 1.1) / strakes],
        [from, to] = ends((i + 0.5) / strakes, k);
      let u = from,
        long = 0.12 + q() * 0.25;
      while (u < to - 1e-3) {
        const end = Math.min(to, u + long),
          lost = i > 4 && i < strakes - 1 && q() < 0.13;
        long = 0.24 + q() * 0.2;
        if (!lost) {
          const many = Math.max(1, Math.round((end - u) / step)),
            spring = q() < 0.1 ? 0.55 : 0, // one that has come away at its end
            row = (j: number) => {
              const at = lerp(u + 0.004, end - 0.004, j / many),
                lift = spring * (j / many) ** 3;
              return [skin(at, t0, k, 0.42 + lift), skin(at, t1, k, 0.2 + lift), skin(at, t1, k, 0), skin(at, t0, k, 0.1 + lift)];
            };
          c.setHex(WOODS[(q() * 4) | 0]).multiplyScalar(0.8 + q() * 0.4);
          let a = row(0);
          const face = (p: THREE.Vector3, r: THREE.Vector3, s: THREE.Vector3, t: THREE.Vector3) => (k > 0 ? quad(b, p, r, s, t, c, ALONG.z) : quad(b, p, t, s, r, c, ALONG.z));
          face(a[0], a[1], a[2], a[3]);
          for (let j = 1; j <= many; j++) {
            const r = row(j);
            for (let e = 0; e < 4; e++) face(a[e], r[e], r[(e + 1) % 4], a[(e + 1) % 4]);
            a = r;
          }
          face(a[0], a[3], a[2], a[1]);
        }
        u = end;
      }
    }
  // frames: bent timbers that the planks were nailed to, some standing up past what is left of them
  for (let i = 0; i <= frames; i++) {
    const u = Math.min(u1, u0 + i * step) * 0.995;
    if (lines(u).w < 1) continue;
    for (const k of [-1, 1]) {
      const top = 1 + (q() < 0.4 ? 0.05 : 0.0) - (q() < 0.15 ? 0.2 : 0);
      limb(b, Array.from({ length: 7 }, (_, j) => skin(u, (j / 6) * top, k, -0.32)), () => [0.27, 0.42], 4, 0x55351d, { rows: 9, up: V(0, 0, 1), crisp: 30, code: ALONG.y });
    }
  }
  // keel, and the post it runs up into at the bow
  const spine = Array.from({ length: 9 }, (_, i) => V(0, lines(lerp(u0, u1, i / 8)).keel - 0.35, lerp(u0, u1, i / 8) * HULL.half));
  limb(b, spine, () => [0.5, 0.75], 4, 0x4c2f1a, { rows: 14, crisp: 30, code: ALONG.z });
  // rails, with a line of gold under each
  for (const k of [-1, 1]) {
    const [from, to] = ends(0.97, k),
      run = (t: number, off: number, up: number) => Array.from({ length: 9 }, (_, i) => skin(lerp(from, to, i / 8), t, k, off).add(V(0, up, 0)));
    limb(b, run(1, 0.12, 0.25), () => [0.62, 0.26], 4, 0x6d4526, { rows: 16, crisp: 30, code: ALONG.z });
    limb(b, run(0.93, 0.42, 0), () => [0.16, 0.34], 6, 0xffffff, { rows: 16, code: 1 });
    limb(b, run(0.7, 0.4, 0), () => [0.3, 0.34], 4, 0x5d3a20, { rows: 16, crisp: 30, code: ALONG.z });
  }
  // the deck, on beams, with boards missing
  const high = (u: number) => lines(u).rail - 2.7;
  for (let i = 1; i < frames; i++) {
    const u = u0 + i * step,
      w = lines(u).w - 0.7;
    if (w > 1.6) b.add(box(w * 2, 0.5, 0.45), M(0, high(u) - 0.42, u * HULL.half), 0x5a3920, { jitter: 0.08, gold: ALONG.x });
  }
  for (let x = -8; x <= 8; x += 1.06) {
    let u = u0 + q() * 0.14;
    while (u < u1 - 0.04) {
      const end = Math.min(u1 - (torn > 0 ? q() * 0.1 : 0), u + 0.2 + q() * 0.22),
        w = Math.min(lines(u).w, lines(end).w) - 0.6;
      if (Math.abs(x) + 0.5 < w && q() > 0.2) {
        const [y0, y1] = [high(u), high(end)],
          l = (end - u) * HULL.half - 0.1;
        b.add(box(0.98, 0.2, l), M(x, (y0 + y1) / 2, ((u + end) / 2) * HULL.half, -Math.atan2(y1 - y0, l) + (q() < 0.12 ? 0.1 : 0), 0, (q() - 0.5) * 0.05), WOODS[(q() * 4) | 0], { jitter: 0.1, gold: ALONG.z });
      }
      u = end + 0.004;
    }
  }
}
/** The bow, with the head of the bird that it was named for. */
function fore(b: GeoBatch, q: Random) {
  part(b, 0.06, 1, -1, q);
  // the stem sweeps up and over into a neck
  const tip = lines(1),
    z = HULL.half,
    at = (y: number, d: number) => V(0, tip.rail + y, z + d);
  limb(b, [at(-13.4, -8), at(-7.6, -1.6), at(-2, 0.7), at(3, 1.2), at(7, 0.4), at(9.8, 0.9), at(10.8, 3)], t => [0.62 + 0.5 * smooth(0.55, 1, t), 1.05 + 0.35 * Math.sin(t * 3)], 8, 0x6b4325, { rows: 22, code: ALONG.y });
  for (const [y, d, r] of [[3, 1.2, 1.15], [5.2, 0.85, 1.2], [7, 0.4, 1.28]]) b.add(new THREE.TorusGeometry(r, 0.2, 6, 14).scale(0.8, 1.15, 1).rotateX(TAU / 4), M(0, tip.rail + y, z + d), 0xffffff, GOLD);
  // a long skull, a hooked beak, a crest laid back
  limb(b, [at(10.9, 1.6), at(11.5, 3.2), at(11.2, 5.2), at(10.2, 6.9)], t => [1.25 * Math.sin(0.55 + t * 2.1) + 0.12, 1.45 * Math.sin(0.6 + t * 2.1) + 0.1], 10, 0x7a4d2a, { rows: 12 });
  limb(b, [at(10.9, 5.6), at(10.7, 7.4), at(9.6, 8.8), at(8.3, 9)], t => [0.62 * (1 - t) + 0.05, 0.8 * (1 - t) + 0.06], 8, 0xffffff, { rows: 10, code: 1 });
  for (const k of [-1, 1]) {
    b.add(new THREE.SphereGeometry(0.44, 10, 8), M(k * 1.06, tip.rail + 11.7, z + 4), 0xffffff, GOLD);
    for (let i = 0; i < 4; i++) limb(b, [V(k * 0.5, tip.rail + 11.9 - i * 0.3, z + 2.6), V(k * (0.9 + i * 0.2), tip.rail + 13.6 - i * 0.7, z - 0.2 - i * 0.2), V(k * (1 + i * 0.4), tip.rail + 13.9 - i * 1.3, z - 3 - i * 0.2)], t => [0.12, 0.42 * (1 - t) + 0.05], 5, 0xffffff, { rows: 6, code: 1 });
    // carved feathers down its shoulders
    for (let i = 0; i < 7; i++) {
      const u = 0.93 - i * 0.045,
        p = skin(u, 0.86, k, 0.5),
        r = skin(u - 0.1, 0.7 - i * 0.012, k, 0.46);
      limb(b, [p, p.clone().lerp(r, 0.5).addScaledVector(V(k, 0.4, 0), 0.24), r], t => [0.1, 0.52 * Math.sin(0.5 + t * 2.4)], 6, 0xffffff, { rows: 6, code: 1 });
    }
  }
  // the foremast, snapped, and what still holds it
  const y = lines(0.42).rail - 2.8;
  limb(b, [V(0, y - 5, 13.4), V(0.2, y + 4, 13.2), V(0.5, y + 11, 12.8)], t => [0.95 - 0.2 * t, 0.95 - 0.2 * t], 10, 0x6d4627, { rows: 8, code: ALONG.y });
  for (let i = 0; i < 6; i++) limb(b, [V(0.5 + Math.cos(i) * 0.4, y + 10.6, 12.8 + Math.sin(i) * 0.4), V(0.6 + Math.cos(i) * 0.6, y + 12 + q() * 2.2, 12.8 + Math.sin(i) * 0.6)], t => [0.26 * (1 - t) + 0.02, 0.2 * (1 - t) + 0.02], 4, 0xa8784a, { rows: 2, code: ALONG.y });
  for (const h of [1.2, 7]) b.add(new THREE.CylinderGeometry(1.08, 1.12, 0.6, 12), M(0.1 + h * 0.03, y + h, 13.2), 0xffffff, GOLD);
}
/** The stern, with its cabin, the mast that still stands and what drove it: a ring of gold. `canvas` takes the sail. */
function aft(b: GeoBatch, q: Random) {
  part(b, -1, 0.02, 1, q);
  const u = -1,
    l = lines(u),
    z = -HULL.half;
  // the flat of the stern: boards, a frame of gold, and two windows with a lattice
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11,
      p = skin(u, t, 1);
    b.add(box(Math.max(0.6, p.x * 2 + 0.3), (l.rail - l.keel) / 11 + 0.35, 0.4), M(0, p.y, z - 0.16 - (i % 2) * 0.08), WOODS[i % 4], { jitter: 0.1, gold: ALONG.x });
  }
  const deck = l.rail - 2.7;
  // the cabin: posts, walls of boards, a roof that has half fallen in
  for (const k of [-1, 1]) {
    for (const d of [0.6, 5, 9.4]) b.add(hewn(0.8, 7.4, 0.8, 0.12, d), M(k * (lines(-1 + d / 32).w - 1), deck + 3.2, z + d), 0x5d3a20, { gold: ALONG.y, jitter: 0.06 });
    for (let i = 0; i < 6; i++) {
      if (k > 0 && i === 3) continue;
      const w = lines(-0.86).w - 1;
      b.add(box(0.24, 0.98, 9.2), M(k * w, deck + 0.5 + i * 1.06, z + 4.9, 0, k * -0.12, 0), WOODS[(i + 1) % 4], { gold: ALONG.z, jitter: 0.1 });
    }
    for (const x of [1.9]) {
      b.add(new THREE.TorusGeometry(1.35, 0.26, 8, 20), M(k * x, deck + 0.4, z - 0.55), 0xffffff, GOLD);
      b.add(new THREE.CircleGeometry(1.3, 20).rotateY(Math.PI), M(k * x, deck + 0.4, z - 0.5), 0x120b08);
      for (const r of [0, TAU / 4]) b.add(box(2.5, 0.14, 0.14), M(k * x, deck + 0.4, z - 0.58, 0, 0, r + 0.4), 0xffffff, GOLD);
    }
  }
  for (let i = 0; i < 9; i++) {
    if (i === 5 || i === 6) continue;
    const d = 0.4 + i * 1.15;
    b.add(box((lines(-1 + d / 32).w - 0.4) * 2, 0.24, 1.08), M(0, deck + 7.1 + (i === 4 || i === 7 ? -0.5 : 0), z + d, 0, (q() - 0.5) * 0.06, i === 4 ? 0.16 : i === 7 ? -0.12 : 0), WOODS[i % 4], { gold: ALONG.x, jitter: 0.1 });
  }
  b.add(hewn((l.w - 0.2) * 2, 0.6, 0.8, 0.12, 3), M(0, deck + 7.3, z - 0.3), 0xffffff, GOLD);
  // the ring: what is left of its fire is cold
  const ring = M(0, deck + 13.4, z - 0.6, 0.12);
  b.add(new THREE.TorusGeometry(5, 0.55, 10, 44), ring, 0xffffff, GOLD);
  b.add(new THREE.TorusGeometry(3.9, 0.24, 8, 36), ring, 0xffffff, GOLD);
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * TAU;
    if (i === 7) continue;
    b.add(new THREE.ConeGeometry(0.42, i % 3 ? 1.5 : 2.6, 5), ring.clone().multiply(M(Math.cos(t) * (i % 3 ? 6.1 : 6.6), Math.sin(t) * (i % 3 ? 6.1 : 6.6), 0, 0, 0, t - TAU / 4)), 0xffffff, GOLD);
  }
  for (const k of [-1, 1]) limb(b, [V(k * 3, deck + 6.8, z + 0.4), V(k * 4.6, deck + 8.4, z - 0.2), V(k * 4.2, deck + 10.6, z - 0.7)], () => [0.4, 0.5], 6, 0x5d3a20, { rows: 6, code: ALONG.y });
  // the mast, leaning, with a top to stand in, its yard hanging from one end
  const y = lines(-0.32).rail - 2.8,
    foot = V(0, y - 5, -10),
    head = V(2.6, y + 31, -13.4),
    up = (t: number) => foot.clone().lerp(head, t).add(V(Math.sin(t * 3) * 0.5, 0, 0));
  limb(b, [0, 0.25, 0.5, 0.75, 1].map(up), t => [1.05 - 0.6 * t, 1.05 - 0.6 * t], 10, 0x6d4627, { rows: 14, code: ALONG.y });
  for (const t of [0.22, 0.45, 0.68]) b.add(new THREE.CylinderGeometry(1.22 - t * 0.6, 1.26 - t * 0.6, 0.6, 12), new THREE.Matrix4().setPosition(up(t)), 0xffffff, GOLD);
  b.add(new THREE.SphereGeometry(0.8, 10, 8), new THREE.Matrix4().setPosition(head), 0xffffff, GOLD);
  const nest = up(0.76);
  b.add(turned([[0.6, -0.4], [2, 0], [2.3, 1.4], [2.5, 1.5], [2.5, 1.8], [2.1, 1.8], [1.8, 0.3], [0.4, 0.2]], 12), new THREE.Matrix4().setPosition(nest), 0x7a4d2a, { gold: ALONG.y });
  const yard = up(0.64),
    [near, far] = [yard.clone().add(V(-9.6, 3.6, 0.9)), yard.clone().add(V(8.4, -3.2, 1.2))];
  limb(b, [near, yard.clone().add(V(0, 0.1, 1.2)), far], t => [0.24 + 0.36 * Math.sin(t * Math.PI), 0.24 + 0.36 * Math.sin(t * Math.PI)], 8, 0x74492a, { rows: 10, code: ALONG.x });
  // ropes, two of them loose
  for (const k of [-1, 1]) for (let i = 0; i < 4; i++) rope(b, up(0.74), skin(-0.52 + i * 0.09, 1, k), i === 2 && k > 0 ? 6 : 0.5 + i * 0.2);
  rope(b, near, skin(-0.7, 1, -1), 2.2);
  rope(b, up(0.95), near, 0.4);
  rope(b, up(0.95), far, 0.4);
  return { near, far };
}
/** A wing: an arm, and fingers that spread from it, with the cloth between them in rags. `k` says which side. */
function wing(b: GeoBatch, k: number, lift: number) {
  const root = skin(-0.18, 0.9, k),
    elbow = root.clone().add(V(k * 11, 5 + lift * 7, -1)),
    hand = elbow.clone().add(V(k * 7, 3 + lift * 9, 1.5)),
    tips: THREE.Vector3[] = [];
  limb(b, [root, elbow, hand], t => [0.85 - 0.4 * t, 0.95 - 0.45 * t], 8, 0x6b4325, { rows: 12, code: ALONG.x });
  for (const p of [elbow, hand]) b.add(new THREE.SphereGeometry(0.95, 12, 8), new THREE.Matrix4().setPosition(p), 0xffffff, GOLD);
  for (let i = 0; i < 6; i++) {
    const from = i < 2 ? elbow : hand,
      a = 0.35 + i * 0.36,
      long = [13, 16, 19, 20, 18, 14][i],
      tip = from.clone().add(V(k * Math.sin(a) * long * 0.72, (lift * 0.85 + 0.15) * Math.sin(a) * long * 0.6 - 1.5, -Math.cos(a) * long + (i > 3 ? 1 : 0)));
    limb(b, [from, from.clone().lerp(tip, 0.55).add(V(0, 1.5, 0)), tip], t => [0.32 - 0.24 * t, 0.36 - 0.27 * t], 6, 0x7f5330, { rows: 9, code: Math.sin(a) > 0.75 ? ALONG.x : ALONG.z });
    tips.push(from, tip);
  }
  return tips;
}
/** Everything of a wreck that is wood or gold, in two parts, and what was cloth. Each part has its own axes; the bow is at +z. */
export function wreck(seed: number) {
  const q = seeded(seed),
    [bow, stern, sails] = [quarry(seed + 1), quarry(seed + 2), { bow: [] as THREE.BufferGeometry[], stern: [] as THREE.BufferGeometry[] }];
  fore(bow, q);
  const { near, far } = aft(stern, q);
  sails.stern.push(rag([near, far], V(1.5, -17, 2.5), 2.2, 14, 10, seed));
  for (const [k, lift] of [[1, 1], [-1, 0.25]] as const) {
    const t = wing(stern, k, lift);
    for (let i = 0; i + 3 < t.length; i += 2) sails.stern.push(web(t[i], t[i + 1], t[i + 2], t[i + 3], seed + i));
  }
  return { bow: bow.build(), stern: stern.build(), sails };
}
/** The points under one that have to be in the sand. */
export const keel = (u0: number, u1: number) => Array.from({ length: 7 }, (_, i) => V(0, lines(lerp(u0, u1, i / 6)).keel, lerp(u0, u1, i / 6) * HULL.half));
/** Two lines of points along its bilges, which should not hang clear of a slope either. */
export const bilges = (u0: number, u1: number) => [-1, 1].flatMap(k => Array.from({ length: 5 }, (_, i) => skin(lerp(u0, u1, i / 4), 0.5, k)));

/* ---------- cloth ---------- */
export const sheet = (nx: number, ny: number, at: (u: number, v: number) => THREE.Vector3, seed: number, loose: (u: number, v: number) => number) => {
  const pos: number[] = [],
    uv: number[] = [],
    free: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const [u, v] = [i / nx, j / ny],
        p = at(u, v);
      pos.push(p.x, p.y, p.z);
      uv.push(u + seed, v);
      free.push(loose(u, v));
      if (i && j) {
        const o = j * (nx + 1) + i;
        idx.push(o - nx - 2, o - 1, o - nx - 1, o - nx - 1, o - 1, o);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFree', new THREE.Float32BufferAttribute(free, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
/** A sail that hangs from a yard, from one point to another, down by `down`, and bellies out by `full`. */
export const rag = ([a, b]: readonly [THREE.Vector3, THREE.Vector3], down: THREE.Vector3, full: number, nx: number, ny: number, seed: number) =>
  sheet(nx, ny, (u, v) => a.clone().lerp(b, 0.05 + u * 0.9).addScaledVector(down, v).add(V(0, -0.5 - 0.35 * Math.sin(u * TAU * 3) * v, full * Math.sin(v * 2.4) * (0.55 + 0.45 * Math.sin(u * Math.PI)) + 0.45 * Math.sin(u * 19) * v)), seed % 7, (_, v) => v);
/** The cloth between two fingers of a wing, tied along both and torn at the open end. */
export const web = (a: THREE.Vector3, a1: THREE.Vector3, b: THREE.Vector3, b1: THREE.Vector3, seed: number) =>
  sheet(6, 10, (u, v) => {
    const p = a.clone().lerp(a1, v * 0.97),
      q = b.clone().lerp(b1, v * 0.97),
      arch = Math.sin(v * 2.2) * 1.4;
    return p.lerp(q, u).add(V(0, arch - 1.6 * Math.sin(u * Math.PI) * v, 0));
  }, seed % 7, (u, v) => Math.sin(u * Math.PI) * v);
/** A sheet with a colour for each part of it, for weave(). `size` is how large its threads are drawn. */
export function dyed(nx: number, ny: number, f: (u: number, v: number) => THREE.Vector3, dye: (u: number, v: number) => number, loose: (u: number, v: number) => number, size: number) {
  const g = sheet(nx, ny, f, 0, loose).toNonIndexed(),
    uv = g.attributes.uv,
    col = new Float32Array(uv.count * 3);
  for (let i = 0; i < uv.count; i += 3) {
    const [u, v] = [0, 1].map(k => (uv.array[i * 2 + k] + uv.array[i * 2 + 2 + k] + uv.array[i * 2 + 4 + k]) / 3);
    for (let k = 0; k < 3; k++) _c.setHex(dye(u, v)).toArray(col, (i + k) * 3);
  }
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size, uv.getY(i) * size);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
let woven: THREE.MeshStandardMaterial | null = null;
/** Cloth in good repair: a tent, a rug. Its colours are the mesh's own, and it moves a little where `aFree` says it is loose. */
export function weave() {
  if (woven) return woven;
  woven = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.7 });
  woven.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: TIME, uGust: GUST, uSpeck: { value: speck() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFree; uniform float uTime, uGust; varying vec2 vQ;').replace(
      '#include <begin_vertex>',
      'vec3 transformed = position; vQ = uv; transformed += normal * aFree * (sin(uTime * 2.3 + position.x * .4 + position.z * .5) * .22 + sin(uTime * 6.1 + position.z * 1.3) * .07) * (1. + 2. * uGust);',
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vQ; uniform sampler2D uSpeck; float vn(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(uSpeck, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float near = exp(-length(vViewPosition) * .035), thread = sin(vQ.x * 44.) * sin(vQ.y * 44.), worn = vn(vQ * .9) * .6 + vn(vQ * 3.1) * .4;
        diffuseColor.rgb *= (.70 + .42 * worn) * (1. + .16 * thread * near) * (.93 + .14 * vn(vQ * vec2(9., 2.)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .42, .24), smoothstep(.5, .85, vn(vQ * .55 + 7.)) * .35);
        diffuseColor.rgb *= gl_FrontFacing ? 1. : .8;`,
      );
  };
  woven.customProgramCacheKey = () => 'weave';
  return woven;
}
let canvas: THREE.MeshStandardMaterial | null = null;
/** Old sailcloth: seams, stains, a bird that was painted on it, and more holes the further it is from what holds it. */
export function sailcloth() {
  if (canvas) return canvas;
  canvas = new THREE.MeshStandardMaterial({ color: 0xcbb087, side: THREE.DoubleSide, roughness: 0.95, envMapIntensity: 0.7 });
  canvas.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: TIME, uGust: GUST, uSpeck: { value: speck() } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFree; uniform float uTime, uGust; varying vec2 vQ; varying float vFree;').replace(
      '#include <begin_vertex>',
      `vec3 transformed = position; vQ = uv; vFree = aFree;
      transformed += normal * aFree * (sin(uTime * 2.1 + position.x * .5 + position.y * .6) * .34 + sin(uTime * 5.3 + position.z * 1.1 - position.y * .9) * .14) * (1. + 2. * uGust);`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vQ; varying float vFree; uniform sampler2D uSpeck; float vn(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(uSpeck, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float slit = vn(vec2(vQ.x * 13., vQ.y * 2.6 + 3.)) * .55 + vn(vec2(vQ.x * 31., vQ.y * 7.)) * .3 + vn(vQ * 70.) * .15, hole = slit - .24 - .36 * vFree * vFree;
        if (hole < 0.) discard;
        float u = fract(vQ.x), seam = smoothstep(.06, .0, abs(fract(u * 6.) - .5)), stain = vn(vec2(vQ.x * 4., vQ.y * 3.)) * .6 + vn(vec2(vQ.x * 11., vQ.y * 5.)) * .4;
        vec2 q = vec2(u - .5, vQ.y - .42); q.x = abs(q.x);
        float bird = max(smoothstep(.05, .03, abs(q.y + .05 - q.x * .5 + q.x * q.x * 1.4) - .05 * (1. - q.x * 2.6)) * step(q.x, .36), smoothstep(.035, .02, q.x) * step(abs(q.y), .16));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .075, .045), bird * (.35 + .5 * stain));
        diffuseColor.rgb *= (.55 + .65 * stain) * (1. - .3 * seam) * (.86 + .28 * vn(vec2(vQ.x * 260., vQ.y * 200.)));
        diffuseColor.rgb *= mix(.55, 1., smoothstep(0., .06, hole)); // the frayed edge is dark
        diffuseColor.rgb *= gl_FrontFacing ? 1. : .72;`,
      );
  };
  canvas.customProgramCacheKey = () => 'sailcloth';
  return canvas;
}
