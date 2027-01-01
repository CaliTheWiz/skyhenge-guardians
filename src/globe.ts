/* SKYHENGE GUARDIANS / globe.ts
   The shape of the little world under the storm, as plain numbers: hills and terraces, canyons with rivers in them, holes that lead down through it, and the hollow
   in its middle. It is one field of distances on a grid. What is drawn is laid over that field, and what stops a ship, a shot and the lens is read from the same one,
   so that they can't disagree. Everything here is measured from the middle of the world. */
import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from './config';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far out its ground is on the average, its water against that, how wide the hollow in its middle is, and a cell of the grid. */
export const GLOBE = { R: 605, sea: -10, hollow: 215, cell: 13 } as const;
const N = 112, // cells to a side
  HALF = (N * GLOBE.cell) / 2;
/** Places along the side of a face of the map of its heights. */
export const FACE = 128;
/** Reads what soil.ts has laid down for every direction: how high the ground is, and what lies on it. */
export const GL_CHART = /* glsl */ `
  uniform highp sampler2DArray uChart;
  vec4 charted(vec3 p){
    vec3 a = abs(p); vec2 q; float f;
    if (a.x >= a.y && a.x >= a.z) { q = p.yz / a.x; f = p.x > 0. ? 0. : 1.; } else if (a.y >= a.z) { q = p.xz / a.y; f = p.y > 0. ? 2. : 3.; } else { q = p.xy / a.z; f = p.z > 0. ? 4. : 5.; }
    q = (q + 1.) * ${(FACE / 2).toFixed(1)}; vec2 i = floor(q), t = q - i; q = i + t * t * (3. - 2. * t); // round between one place and the next, or the squares show in the water
    return textureLod(uChart, vec3((q + .5) / ${(FACE + 1).toFixed(1)}, f), 0.);
  }
`;

/* ---------- lumps in space, the same every time ---------- */
const PERM = (() => {
  const r = seeded(4127),
    p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [p[i], p[j]] = [p[j], p[i]];
  }
  return Uint8Array.from([...p, ...p]);
})();
const slope = (h: number, x: number, y: number, z: number) => {
    const u = h & 8 ? y : x,
      v = (h & 12) === 0 ? y : (h & 13) === 12 ? x : z;
    return (h & 1 ? -u : u) + (h & 2 ? -v : v);
  },
  ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** From about -1 to 1. */
function lumps(x: number, y: number, z: number) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z),
    a = x - X,
    b = y - Y,
    c = z - Z,
    u = ease(a),
    v = ease(b),
    w = ease(c),
    p = PERM,
    i = X & 255,
    j = Y & 255,
    k = Z & 255,
    A = p[i] + j,
    B = p[i + 1] + j,
    aa = p[A & 255] + k,
    ab = p[(A + 1) & 255] + k,
    ba = p[B & 255] + k,
    bb = p[(B + 1) & 255] + k;
  return lerp(
    lerp(lerp(slope(p[aa & 255], a, b, c), slope(p[ba & 255], a - 1, b, c), u), lerp(slope(p[ab & 255], a, b - 1, c), slope(p[bb & 255], a - 1, b - 1, c), u), v),
    lerp(lerp(slope(p[(aa + 1) & 255], a, b, c - 1), slope(p[(ba + 1) & 255], a - 1, b, c - 1), u), lerp(slope(p[(ab + 1) & 255], a, b - 1, c - 1), slope(p[(bb + 1) & 255], a - 1, b - 1, c - 1), u), v),
    w,
  );
}

/** A way through it: places along its middle, and how wide it is at each. */
export interface Way {
  readonly at: readonly THREE.Vector3[];
  readonly r: readonly number[];
  /** Whether it goes to the hollow in the middle, or only under the ground and up again. */
  readonly deep: boolean;
}
/** Where a way opens in the ground: the way off the ground there, and how wide the hole is. */
export interface Mouth {
  readonly n: THREE.Vector3;
  readonly r: number;
}

export class Globe {
  readonly ways: Way[] = [];
  readonly mouths: Mouth[] = [];
  /** A level clearing near the top, where nothing grows and what hangs straight stands as it should: that is where the way home is. */
  readonly glade = { n: V(0, 1, 0), r: 66 };
  /** Distance to the ground at every corner of the grid, more than nothing in the open and less inside the rock. */
  private readonly field = new Float32Array((N + 1) ** 3);
  /** How high the ground stands over or under GLOBE.R, in every direction. */
  private readonly high = new Float32Array(6 * (FACE + 1) ** 2);

  /** `e1` and `e2` span the way that ships fly round it, and `pole` is straight off that. */
  constructor(
    e1: THREE.Vector3,
    e2: THREE.Vector3,
    pole: THREE.Vector3,
    /** The way to the sun, which the shadows of its hills are worked out from. */
    private readonly sun: THREE.Vector3,
  ) {
    const dir = (a: number, side: number) => V().addScaledVector(e1, Math.cos(a)).addScaledVector(e2, Math.sin(a)).addScaledVector(pole, side).normalize(),
      open = (n: THREE.Vector3, r: number) => this.mouths.push({ n, r });
    // down to the hollow: each winds as it goes, so that nobody sees the light at the end from the top
    for (const [a, side, wind, room] of [[2.35, 0.12, 0.85, 0], [3.75, -0.2, -0.95, 1], [-0.95, 0.25, 0.8, 0], [0.8, 1.5, -0.9, 1], [2.9, -1.7, 0.9, 0]] as const) {
      const n = dir(a, side),
        axis = V().crossVectors(n, dir(a + 1.1, side + 0.7)).normalize(),
        lean = V().crossVectors(axis, n),
        at: THREE.Vector3[] = [],
        r: number[] = [];
      for (let i = 0; i <= 30; i++) {
        const k = i / 30,
          turn = wind * smooth(0.12, 0.95, k),
          far = lerp(GLOBE.R + 40, GLOBE.hollow - 30, k);
        at.push(V().copy(n).applyAxisAngle(axis, turn).applyAxisAngle(lean, 0.16 * Math.sin(k * 7) * smooth(0.1, 0.3, k) * smooth(1, 0.8, k)).multiplyScalar(far));
        r.push(34 + 34 * smooth(0.3, 0.08, k) + 16 * smooth(0.82, 1, k) + (room ? 44 * Math.exp(-(((k - 0.5) / 0.09) ** 2)) : 0));
      }
      this.ways.push({ at, r, deep: true });
      open(n, 66);
    }
    // and under the hills, in at one end and out at the other
    for (const [a, side, b, to, low] of [[1.55, -0.35, 2.05, 0.4, 120], [4.4, 0.35, 5.0, -0.3, 135]] as const) {
      const p = dir(a, side),
        q = dir(b, to),
        at: THREE.Vector3[] = [],
        r: number[] = [];
      for (let i = 0; i <= 26; i++) {
        const k = i / 26,
          s = Math.sin(k * Math.PI);
        at.push(V().copy(p).lerp(q, k).normalize().multiplyScalar(GLOBE.R + 40 - (low + 40) * s ** 0.7));
        r.push(28 + 24 * (1 - smooth(0.05, 0.3, k) * smooth(0.95, 0.7, k)) + 34 * Math.exp(-(((k - 0.5) / 0.12) ** 2)));
      }
      this.ways.push({ at, r, deep: false });
      open(p, 50);
      open(q, 50);
    }
    // as far from every hole as there is near the top
    const n = V();
    let most = -1e9;
    for (let i = 0; i < 300; i++) {
      const y = 1 - (i / 300) * 0.045,
        k = Math.sqrt(1 - y * y);
      n.set(Math.cos(i * 2.39996) * k, y, Math.sin(i * 2.39996) * k);
      const room = Math.min(210, ...this.mouths.map(m => m.n.angleTo(n) * GLOBE.R - m.r)) - i * 0.05;
      if (room > most) [most] = [room, this.glade.n.copy(n)];
    }
  }
  /** All of them, face by face: across x, x, y, y, z and z, row by row along the other two. */
  get heights(): Float32Array {
    return this.high;
  }
  /** How high the ground is that way, worked out from scratch. */
  private rise({ x, y, z }: THREE.Vector3) {
    const wx = x + 0.22 * lumps(x * 2.3 + 9, y * 2.3, z * 2.3),
      wy = y + 0.22 * lumps(x * 2.3, y * 2.3 + 17, z * 2.3),
      wz = z + 0.22 * lumps(x * 2.3, y * 2.3, z * 2.3 + 31),
      land = lumps(wx * 1.9 + 3, wy * 1.9, wz * 1.9) + 0.45 * lumps(wx * 4.1, wy * 4.1 + 5, wz * 4.1),
      // ranges that run on for a way, and seas between the lands
      ridge = (1 - Math.abs(lumps(wx * 2.6 + 20, wy * 2.6, wz * 2.6))) ** 4,
      peak = ridge * smooth(0.02, 0.4, land) * (0.75 + 0.5 * lumps(wx * 6 + 4, wy * 6, wz * 6));
    let h = -3 + 41 * land + 104 * peak + 5 * lumps(x * 13, y * 13, z * 13);
    // broad steps, as if somebody had cut fields into the hills
    const step = 13,
      f = h / step,
      i = Math.floor(f);
    if (h > 0) h = lerp(h, (i + smooth(0.3, 0.7, f - i)) * step, 0.75 * smooth(-0.25, 0.2, lumps(x * 2.7 + 40, y * 2.7, z * 2.7)));
    // canyons, winding from one lake to the next
    const cut = smooth(0.075, 0.03, Math.abs(lumps(wx * 1.45 + 60, wy * 1.45, wz * 1.45)));
    h = lerp(h, -24, cut);
    // a hole has a rim, and no water runs into it
    for (const { n, r } of this.mouths) {
      const d = Math.acos(clamp(n.x * x + n.y * y + n.z * z, -1, 1)) * GLOBE.R;
      if (d < r * 3) h = lerp(h, 10 + 15 * Math.exp(-(((d - r * 1.25) / (r * 0.3)) ** 2)), smooth(r * 2.6, r * 1.5, d));
    }
    // level is level to whoever stands there, not round like the world
    const { n, r } = this.glade,
      d = Math.acos(clamp(n.x * x + n.y * y + n.z * z, -1, 1)) * GLOBE.R;
    if (d < r * 2.1) h = lerp(h, ((GLOBE.R + 24) * n.y) / y - GLOBE.R, smooth(r * 2.1, r, d));
    return Math.min(h, 104);
  }
  /** How high the ground is that way over GLOBE.R. */
  height(p: THREE.Vector3) {
    const { x, y, z } = p,
      a = Math.abs(x),
      b = Math.abs(y),
      c = Math.abs(z),
      face = a >= b && a >= c ? (x > 0 ? 0 : 1) : b >= c ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5,
      m = face < 2 ? a : face < 4 ? b : c,
      u = ((face < 2 ? y : x) / m + 1) * 0.5 * FACE,
      v = ((face < 4 ? z : y) / m + 1) * 0.5 * FACE,
      i = Math.min(FACE - 1, Math.floor(u)),
      j = Math.min(FACE - 1, Math.floor(v)),
      o = face * (FACE + 1) ** 2 + j * (FACE + 1) + i,
      h = this.high;
    return lerp(lerp(h[o], h[o + 1], u - i), lerp(h[o + FACE + 1], h[o + FACE + 2], u - i), v - j);
  }
  /** Works all of it out, with places to stop on the way, and lays a skin over it. */
  *raise(): Making<THREE.BufferGeometry> {
    const { high, field } = this,
      d = V(),
      n1 = N + 1,
      { cell, R, hollow } = GLOBE;
    for (let f = 0, o = 0; f < 6; f++)
      for (let j = 0; j <= FACE; j++) {
        for (let i = 0; i <= FACE; i++) {
          const u = (i / FACE) * 2 - 1,
            v = (j / FACE) * 2 - 1,
            s = f % 2 ? -1 : 1;
          high[o++] = this.rise((f < 2 ? d.set(s, u, v) : f < 4 ? d.set(u, s, v) : d.set(u, v, s)).normalize());
        }
        if (j % 2) yield;
      }
    // the ground, and the hollow
    for (let k = 0, o = 0; k <= N; k++) {
      for (let j = 0; j <= N; j++)
        for (let i = 0; i <= N; i++, o++) {
          d.set(i * cell - HALF, j * cell - HALF, k * cell - HALF);
          const r = d.length();
          field[o] = r < hollow + 40 ? hollow - r + 7 * lumps(d.x * 0.018, d.y * 0.018, d.z * 0.018) : r < R - 90 || r > R + 130 ? (r < R ? Math.max(-90, hollow - r) : 90) : Math.max(hollow - r, r - R - Math.max(this.height(d), GLOBE.sea));
        }
      if (k % 2) yield;
    }
    // the ways through it, each laid into that round its own middle
    const p = V(),
      q = V(),
      line = V();
    for (const w of this.ways) {
      for (let s = 0; s < w.at.length - 1; s++) {
        const a = w.at[s],
          b = w.at[s + 1],
          wide = Math.max(w.r[s], w.r[s + 1]) + cell * 3,
          from = (k: 'x' | 'y' | 'z') => clamp(Math.floor((Math.min(a[k], b[k]) - wide + HALF) / cell), 0, N),
          to = (k: 'x' | 'y' | 'z') => clamp(Math.ceil((Math.max(a[k], b[k]) + wide + HALF) / cell), 0, N);
        line.subVectors(b, a);
        const L = line.lengthSq();
        for (let k = from('z'); k <= to('z'); k++)
          for (let j = from('y'); j <= to('y'); j++)
            for (let i = from('x'); i <= to('x'); i++) {
              p.set(i * cell - HALF, j * cell - HALF, k * cell - HALF);
              const t = clamp(q.subVectors(p, a).dot(line) / L, 0, 1),
                r = lerp(w.r[s], w.r[s + 1], t) + 5 * lumps(p.x * 0.03, p.y * 0.03 + 7, p.z * 0.03),
                out = r - q.addScaledVector(line, -t).length(),
                o = (k * n1 + j) * n1 + i;
              // the two run into one another without an edge
              const g = field[o],
                h = Math.max(0, 14 - Math.abs(g - out)) / 14;
              field[o] = Math.max(g, out) + h * h * 14 * 0.25;
            }
        if (s % 3 === 2) yield;
      }
    }
    return yield* this.skin();
  }
  private at(i: number, j: number, k: number) {
    return this.field[(k * (N + 1) + j) * (N + 1) + i];
  }
  /** How far a point is from the ground: less than nothing inside the rock. */
  depth({ x, y, z }: { readonly x: number; readonly y: number; readonly z: number }) {
    const u = (x + HALF) / GLOBE.cell,
      v = (y + HALF) / GLOBE.cell,
      w = (z + HALF) / GLOBE.cell;
    if (u < 0 || v < 0 || w < 0 || u >= N || v >= N || w >= N) return 90;
    const i = Math.floor(u),
      j = Math.floor(v),
      k = Math.floor(w),
      a = u - i,
      b = v - j;
    return lerp(lerp(lerp(this.at(i, j, k), this.at(i + 1, j, k), a), lerp(this.at(i, j + 1, k), this.at(i + 1, j + 1, k), a), b), lerp(lerp(this.at(i, j, k + 1), this.at(i + 1, j, k + 1), a), lerp(this.at(i, j + 1, k + 1), this.at(i + 1, j + 1, k + 1), a), b), w - k);
  }
  /** The way off the ground there. */
  out(p: THREE.Vector3, to: THREE.Vector3) {
    const e = GLOBE.cell * 0.6,
      { x, y, z } = p,
      d = (a: number, b: number, c: number) => this.depth({ x: x + a, y: y + b, z: z + c });
    return to.set(d(e, 0, 0) - d(-e, 0, 0), d(0, e, 0) - d(0, -e, 0), d(0, 0, e) - d(0, 0, -e)).normalize();
  }
  /** How far a point is into one of the ways or the hollow, from 0 out in the open to 1. */
  within(p: THREE.Vector3) {
    const r = p.length();
    if (r < 1) return 1;
    let k = smooth(-14, -44, r - GLOBE.R - Math.max(GLOBE.sea, this.height(p)));
    for (const m of this.mouths) k = Math.max(k, smooth(m.r * 2.1, m.r * 1.1, Math.acos(clamp(m.n.dot(p) / r, -1, 1)) * r) * smooth(GLOBE.R + 170, GLOBE.R + 80, r));
    return k;
  }
  /** How open the ground lies there, and whether a hill stands between it and the sun. */
  private lies(p: THREE.Vector3, n: THREE.Vector3): [open: number, lit: number] {
    const { sun } = this,
      far = (d: THREE.Vector3, k: number, up: number) => this.depth({ x: p.x + d.x * k + n.x * up, y: p.y + d.y * k + n.y * up, z: p.z + d.z * k + n.z * up });
    let lit = 1;
    if (n.dot(sun) > 0) for (const k of [16, 34, 60, 96, 140]) lit = Math.min(lit, smooth(-5, 5 + k * 0.1, far(sun, k, 5)));
    return [clamp(0.5 * (far(n, 16, 0) / 16) + 0.5 * (far(n, 46, 0) / 46), 0, 1), lit];
  }
  /** One corner for every cell that the ground goes through, as near to it as can be, and a face wherever two corners of the grid lie on either side. */
  private *skin(): Making<THREE.BufferGeometry> {
    const n1 = N + 1,
      { field } = this,
      { cell, R } = GLOBE,
      pos: number[] = [],
      normal: number[] = [],
      /** How far under the open ground it is, how far over the water that ground would be if there were none, how open it lies, and how much of the sun gets there. */
      own: number[] = [],
      idx: number[] = [],
      spot = new Int32Array(N ** 3).fill(-1),
      p = V(),
      n = V();
    for (let k = 0; k < N; k++) {
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const o = (k * n1 + j) * n1 + i;
          let x = 0,
            y = 0,
            z = 0,
            cuts = 0,
            some = 0;
          for (let c = 0; c < 8; c++) some += +(field[o + (c & 1) + ((c >> 1) & 1) * n1 + (c >> 2) * n1 * n1] > 0);
          if (!some || some === 8) continue;
          for (let e = 0; e < 12; e++) {
            const axis = e >> 2,
              a = e & 1,
              b = (e >> 1) & 1,
              f = axis === 0 ? [0, a, b] : axis === 1 ? [a, 0, b] : [a, b, 0],
              u = o + f[0] + f[1] * n1 + f[2] * n1 * n1,
              v = u + (axis === 0 ? 1 : axis === 1 ? n1 : n1 * n1),
              g = field[u],
              h = field[v];
            if (g > 0 === h > 0) continue;
            const t = g / (g - h);
            x += f[0] + (axis === 0 ? t : 0);
            y += f[1] + (axis === 1 ? t : 0);
            z += f[2] + (axis === 2 ? t : 0);
            cuts++;
          }
          spot[(k * N + j) * N + i] = pos.length / 3;
          p.set((i + x / cuts) * cell - HALF, (j + y / cuts) * cell - HALF, (k + z / cuts) * cell - HALF);
          this.out(p, n);
          const h = this.height(p);
          pos.push(p.x, p.y, p.z);
          normal.push(n.x, n.y, n.z);
          own.push(R + Math.max(h, GLOBE.sea) - p.length(), h - GLOBE.sea, ...this.lies(p, n));
        }
      if (k % 2) yield;
    }
    const at = (i: number, j: number, k: number) => spot[(k * N + j) * N + i];
    for (let k = 1; k < N; k++) {
      for (let j = 1; j < N; j++)
        for (let i = 1; i < N; i++) {
          const o = (k * n1 + j) * n1 + i,
            g = field[o] > 0;
          for (let axis = 0; axis < 3; axis++) {
            if (field[o + (axis === 0 ? 1 : axis === 1 ? n1 : n1 * n1)] > 0 === g) continue;
            const q = axis === 0 ? [at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)] : axis === 1 ? [at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)] : [at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k)];
            if (g) idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
            else idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          }
        }
      if (k % 4 === 3) yield;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('own', new THREE.Float32BufferAttribute(own, 4));
    g.setIndex(idx);
    return g;
  }
}
