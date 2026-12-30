/* SKYHENGE GUARDIANS / grotto.ts
   What there is to see along the tunnels under the lava, and the light in them. The rock itself is made in warren.ts, out of the shape in burrow.ts.
     lamps, glow   where light comes from down there, and how much of it gets to a corner
     dress         teeth of rock on the roofs and floors, basalt on the sides of the caverns, lava that falls down their walls, and the arches: somebody
                   built those, along the ways that lead to the great room and no others, and they are less broken the nearer they are to it */
import * as THREE from 'three';
import { ENDS, WALLS, WAYS_OF, lavaAt, noise, out, spotOf, wayOf } from './burrow';
import type { PlaceId, Way } from './burrow';
import { Carver } from './carver';
import type { LightAt } from './carver';
import { CFG, TAU, clamp, hash2, lerp, seeded, smooth } from './config';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export interface Lamp {
  readonly p: THREE.Vector3;
  readonly way: Way;
  readonly c: readonly [number, number, number, number];
}
export const joined = (a: Way, b: Way) => a === b || [a.from, a.to].some(p => p && (p === b.from || p === b.to));
/** Lava that falls down the wall of a cavern: where, which way from its middle, how wide, and which way there it lights. Never where a way goes off, or it
    would hang across it. */
const FALLS: readonly (readonly [at: PlaceId, deg: number, wide: number, from: PlaceId, to: PlaceId])[] = [
  ['a', 342, 5, 'm3', 'a'],
  ['b', 14, 6.5, 'm6', 'b'],
  ['c', 217, 4.5, 'm9', 'c'],
  ['d', 150, 5.5, 'w3', 'd'],
  ['e', 259, 5, 'w5', 'e'],
  ['f', 184, 6, 'w7', 'f'],
  ['hall', 66, 6.5, 'm13', 'hall'],
  ['hall', 122, 5.5, 'w11', 'hall'],
];
export function lamps(): Lamp[] {
  const list: Lamp[] = [];
  for (const [i, w] of WAYS_OF.entries()) {
    if (!w.from) continue;
    const n = Math.max(2, Math.round(w.long / (w.lava ? 8 : 15)));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n,
        side = hash2(i, k) > 0.5 ? 1 : -1,
        dx = (w.b.x - w.a.x) / w.long,
        dz = (w.b.z - w.a.z) / w.long,
        off = w.lava ? (hash2(k, i) - 0.5) * 6 : side * 9;
      list.push({ p: V(lerp(w.a.x, w.b.x, t) - dz * off, lerp(w.fa, w.fb, t) + (w.lava ? 1.4 : 3 + hash2(i, k + 9) * 7), lerp(w.a.z, w.b.z, t) + dx * off), way: w, c: w.lava ? [0, 0, 0, 0.62] : [0, 0, 0, 0.34] });
    }
    // where a way ends there is something that shines, and the light of the great room comes out of its door
    if (ENDS.includes(w.to!)) list.push({ p: V(w.b.x, w.b.y, w.b.z), way: w, c: [0.25, 0.85, 0.78, 0] });
    if (w.to === 'sill') for (const [t, k] of [[0.9, 1.3], [0.2, 0.8]]) list.push({ p: V(lerp(w.a.x, w.b.x, t), w.a.y + 5, lerp(w.a.z, w.b.z, t)), way: w, c: [k, k * 0.76, k * 0.45, 0.1] });
  }
  for (const [at, deg, wide, from, to] of FALLS) {
    const s = spotOf(at),
      a = (deg / 360) * TAU;
    for (const h of [-0.35, 0.25]) list.push({ p: V(s.x + Math.cos(a) * (s.r - 3), s.y + h * s.r, s.z + Math.sin(a) * (s.r - 3)), way: wayOf(from, to), c: [0, 0, 0, 0.13 * wide] });
  }
  // the arches still hold some warmth, so that they are seen against the dark behind them
  for (const [from, to, t, whole] of ARCHES) {
    const w = wayOf(from, to),
      on = t + (w.long * t > 7 ? -5 : 5) / w.long;
    list.push({ p: V(lerp(w.a.x, w.b.x, on), lerp(w.a.y, w.b.y, on) - 2, lerp(w.a.z, w.b.z, on)), way: w, c: [0.75 * whole, 0.52 * whole, 0.27 * whole, 0.08] });
  }
  // what presses on the walls shines through them on both sides
  for (const [from, to, t] of WALLS) {
    const w = wayOf(from, to);
    list.push({ p: V(lerp(w.a.x, w.b.x, t), lerp(w.a.y, w.b.y, t), lerp(w.a.z, w.b.z, t)), way: w, c: [0, 0, 0, 0.5] });
  }
  return list;
}
/** The light on a corner of rock that faces (nx, ny, nz), `open` as it is to what is round it: red, green and blue, and what comes off lava. */
export function glow(x: number, y: number, z: number, nx: number, ny: number, nz: number, lit: readonly Lamp[], ways: readonly Way[], open = 1): [number, number, number, number] {
  let r = 0.052 * open,
    g = 0.032 * open,
    b = 0.042 * open,
    l = 0;
  for (const { p, c } of lit) {
    const dx = p.x - x,
      dy = p.y - y,
      dz = p.z - z,
      d = Math.hypot(dx, dy, dz);
    if (d > 46) continue;
    const k = (Math.max(0, ((dx * nx + dy * ny + dz * nz) / (d || 1) + 0.4) / 1.4) / (1 + (d / 8) ** 2)) * smooth(46, 34, d);
    if (k < 0.004) continue;
    // rock between the two keeps it off
    if (d > 13 && [0.35, 0.65].some(t => out(x + nx * 2 + dx * t, y + ny * 2 + dy * t, z + nz * 2 + dz * t, ways) > 1.5)) continue;
    r += c[0] * k;
    g += c[1] * k;
    b += c[2] * k;
    l += c[3] * k;
  }
  return [r, g, b, l];
}

/** The arches: the way they stand in, how far along it, and how much of them there still is. */
const ARCHES: readonly (readonly [from: PlaceId, to: PlaceId, at: number, whole: number])[] = [
  ['m2', 'm3', 0.6, 0.45],
  ['a', 'm4', 0.82, 0.5],
  ['m5', 'm6', 0.5, 0.55],
  ['b', 'm7', 0.36, 0.6],
  ['m7', 'm8', 0.55, 0.6],
  ['m9', 'c', 0.4, 0.68],
  ['c', 'm10', 0.6, 0.74],
  ['m10', 'm11', 0.7, 0.8],
  ['m12', 'm13', 0.5, 0.9],
  ['m13', 'hall', 0.35, 1],
  ['w2', 'w3', 0.6, 0.45],
  ['d', 'w4', 0.7, 0.5],
  ['w5', 'e', 0.35, 0.55],
  ['e', 'w6', 0.34, 0.6],
  ['w6', 'w7', 0.55, 0.62],
  ['w7', 'f', 0.5, 0.68],
  ['f', 'w8', 0.9, 0.76],
  ['w8', 'w9', 0.6, 0.8],
  ['w10', 'w11', 0.5, 0.92],
  ['w11', 'hall', 0.35, 1],
];
/** How far it is from a point to the rock in a direction. */
function reach(p: THREE.Vector3, d: THREE.Vector3, ways: readonly Way[], most = 40) {
  let s = 0;
  for (let i = 0; i < 24 && s < most; i++) {
    const o = -out(p.x + d.x * s, p.y + d.y * s, p.z + d.z * s, ways);
    if (o < 0.12) break;
    s += Math.max(0.1, o * 0.9);
  }
  return s;
}
/** All of it, a piece at a time. */
export function* dress(all: readonly Lamp[], rock: THREE.Material, pour: THREE.Material): Generator<THREE.Mesh | null> {
  /** Everything within a few metres of a way is lit by what is near that way. */
  const near = (w: Way) => {
      const mid = V((w.a.x + w.b.x) / 2, (w.a.y + w.b.y) / 2, (w.a.z + w.b.z) / 2),
        ways = WAYS_OF.filter(o => joined(o, w)),
        lit = all.filter(l => joined(l.way, w) && l.p.distanceTo(mid) < w.long / 2 + 60),
        light: LightAt = (x, y, z, nx, ny, nz) => glow(x, y, z, nx, ny, nz, lit, ways);
      return { ways, light };
    },
    gates = WALLS.map(([from, to, t]) => {
      const { a, b } = wayOf(from, to);
      return V(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
    }),
    at = new THREE.Matrix4(),
    turn = new THREE.Quaternion(),
    up = V(0, 1, 0);
  for (const [i, w] of WAYS_OF.entries()) {
    if (!w.from || Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z) < 1) continue;
    const { ways, light } = near(w),
      b = new Carver(light, 0),
      rng = seeded(i * 71 + 5),
      A = V(w.a.x, w.a.y, w.a.z),
      B = V(w.b.x, w.b.y, w.b.z),
      dir = V().subVectors(B, A).normalize(),
      side = V().crossVectors(dir, up).normalize(),
      p = V(),
      d = V();
    // teeth, in patches: long ones down from the roof, short and blunt ones on the floor
    for (let t = 0; t < 1; t += 2.2 / w.long) {
      const patch = noise(t * w.long * 0.09 + i * 5, i, 2);
      if (patch < 0.5) continue;
      const wide = Math.max(8, lerp(w.a.r, w.b.r, t < 0.5 ? smooth(0, 0.3, t) * 0.5 : 1 - smooth(1, 0.7, t) * 0.5)),
        s = (rng() - 0.5) * 1.7 * wide,
        down = rng() > 0.3;
      p.lerpVectors(A, B, t).addScaledVector(side, s);
      if (out(p.x, p.y, p.z, ways) > -1) continue;
      d.set(0, down ? 1 : -1, 0);
      const far = reach(p, d, ways),
        long = Math.min(far * 0.55, down ? 1.6 + 6 * rng() ** 2 * patch * 2 : 0.8 + 2.4 * rng()) * (far > 14 ? 1.35 : 1),
        thick = 0.32 + 0.13 * long + 0.25 * rng();
      if (!down) {
        const l = lavaAt(p.x, p.y, p.z, ways);
        if (l.d < 0 && p.y - far < l.y + 0.4) continue; // it would stand in lava
      }
      const sunk = 4.4;
      // none through the roof into the canyon, and none before a wall, which is to be seen whole
      if (down && (p.y + far + sunk > CFG.lavaY - 3 || gates.some(q => q.distanceTo(p) < 26))) continue;
      // it widens where it comes out of the rock, and goes well into that
      const
        g = new THREE.ConeGeometry(thick, long + sunk, 8, 7),
        q = g.attributes.position;
      for (let v = 0; v < q.count; v++) {
        const y = q.getY(v),
          k = (1 + 0.7 * (noise(q.getX(v) * 1.4 + i, y * 0.8 + t * 90, q.getZ(v) * 1.4) - 0.5)) * (0.8 + 0.75 * smooth(0.15 * long, -0.5 * (long + sunk), y) ** 2);
        q.setXYZ(v, q.getX(v) * k, y, q.getZ(v) * k);
      }
      at.compose(V(p.x, p.y + (down ? 1 : -1) * (far + (sunk - long) / 2), p.z), turn.setFromEuler(new THREE.Euler((down ? Math.PI : 0) + (rng() - 0.5) * 0.16, rng() * TAU, (rng() - 0.5) * 0.16)), V(1, 1, 1));
      b.solid(g, at, 0x8a6a62, { wild: 0.55 }, 0.12);
      yield null;
    }
    // basalt that stands along the sides of the wide places
    for (const [s, e] of [[w.a, 0], [w.b, 1]] as const) {
      if (s.r < 15 || hash2(i, e) < 0.35) continue;
      for (let k = 0; k < 11; k++) {
        const a = hash2(i, 7 + e) * TAU + (k - 5) * 0.13,
          from = V(s.x, s.y - s.r * 0.35, s.z),
          far = reach(from, d.set(Math.cos(a), 0, Math.sin(a)), ways);
        if (far > s.r * 1.12) continue; // a way goes off here
        const q = from.addScaledVector(d, far - 0.6 - (k % 2) * 1.5),
          low = s.y - s.r * 0.66,
          tall = 4 + 13 * hash2(k, i + 3) * (1 - Math.abs(k - 5) / 7);
        at.compose(V(q.x, low + tall / 2 - 1, q.z), turn.setFromEuler(new THREE.Euler((rng() - 0.5) * 0.09, a + rng(), (rng() - 0.5) * 0.09)), V(1, 1, 1));
        b.solid(new THREE.CylinderGeometry(1.35, 1.45, tall + 2, 6, Math.ceil(tall / 3)), at, k % 3 ? 0x3d3a45 : 0x4a4650, { wild: 0.45 }, 0.16);
        yield null;
      }
    }
    // the arch, if there is one
    const arch = ARCHES.find(([from, to]) => w.from === from && w.to === to);
    if (arch) {
      const [, , t, whole] = arch,
        mid = V().lerpVectors(A, B, t),
        over = V().crossVectors(side, dir).normalize(),
        N = 13;
      for (let k = 0; k < N; k++) {
        const a = lerp(-0.42, Math.PI + 0.42, (k + 0.5) / N),
          there = rng() < whole || k === 0 || k === N - 1;
        d.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
        const far = reach(mid, d, ways, 24);
        if (!there) {
          if (rng() > 0.5) continue;
          // it lies where it fell
          const f = V(mid.x, mid.y, mid.z).addScaledVector(side, (rng() - 0.5) * 11).addScaledVector(dir, (rng() - 0.5) * 9),
            floor = reach(f, V(0, -1, 0), ways);
          at.compose(V(f.x, f.y - floor + 0.4, f.z), turn.setFromEuler(new THREE.Euler(rng() * 3, rng() * 3, rng() * 3)), V(1, 1, 1));
          b.solid(new THREE.BoxGeometry(3, 2, 2.8), at, 0xa88f78, { wild: 0.25 }, 0.12);
          continue;
        }
        const wide = ((Math.PI + 0.84) / N) * (far - 0.4) * 0.97,
          X = V().crossVectors(d, dir).normalize(),
          key = k === (N - 1) / 2,
          deep = key ? 3.4 : 2.8,
          slip = (rng() - 0.5) * 0.5 * (1.4 - whole),
          put = (r: number, x: number, y: number, z: number, hex: number, gold = 0) => {
            at.makeBasis(X, d, dir).setPosition(mid.x + d.x * r + dir.x * slip, mid.y + d.y * r + dir.y * slip, mid.z + d.z * r + dir.z * slip);
            b.solid(new THREE.BoxGeometry(x, y, z), at, hex, { gold, wild: 0.12 }, gold ? 0.04 : 0.13);
          };
        put(far - 0.1, wide, key ? 3.2 : 2.3, deep, key ? 0xd2b793 : k % 2 ? 0xb89d80 : 0xa88f78);
        // a line of gold let into the inside of it, where nobody has prised it out
        if (key || rng() < whole * 0.9) put(far - (key ? 1.75 : 1.3), wide * (key ? 0.5 : 0.94), 0.16, 0.7, 0xd9a441, 1);
        yield null;
      }
    }
    if (!b.size) yield null;
    else yield new THREE.Mesh(b.build(), rock);
  }
  // lava that comes out of a crack high up and runs down the wall
  for (const [id, deg, wide] of FALLS) {
    const s = spotOf(id),
      a = (deg / 360) * TAU,
      ways = WAYS_OF.filter(w => w.from === id || w.to === id),
      pos: number[] = [],
      flow: number[] = [],
      idx: number[] = [],
      N = 14,
      M = 8,
      top = s.y + s.r * 0.62,
      low = s.y - s.r * 0.72;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= M; j++) {
        const h = lerp(top, low, i / N),
          off = (j / M - 0.5) * wide * lerp(0.7, 1.3, i / N) + 0.8 * (noise(h * 0.2, deg, 3) - 0.5),
          b = a + off / s.r,
          d = V(Math.cos(b), 0, Math.sin(b)),
          far = reach(V(s.x, h, s.z), d, ways, s.r * 1.3) - 0.2 - 0.9 * (1 - (2 * (j / M) - 1) ** 2) - 1.2 * (i / N) ** 2;
        pos.push(s.x + d.x * far, h, s.z + d.z * far);
        flow.push(off, top - h, Math.min(1, (1 - Math.abs(2 * (j / M) - 1)) * 2.2) * clamp((i / N) * 9, 0, 1));
        if (i && j) {
          const o = i * (M + 1) + j;
          idx.push(o - M - 2, o - M - 1, o, o - M - 2, o, o - 1);
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    yield new THREE.Mesh(g, pour);
  }
}
