/* SKYHENGE GUARDIANS / icework.ts
   What the ice of Icehenge is cut from.
     Mould   one shape of ice: a formula for how far any point is from its skin, sampled once on a grid. The same grid gives the triangles that are drawn, in three
             degrees of detail, and answers what a ship runs into, so the two can't differ
     Block   a mould put somewhere, turned, at some size. Those that move are only moved
     Ice     all the blocks of the place: draws them, and says how near the nearest ice is */
import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from './config';
import { PropBatch } from './world';
import type { Making } from './making';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---- noise, the same for every mould ---- */
const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const noise = (x: number, y: number, z: number) => {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    f = x - i,
    g = y - j,
    h = z - k,
    u = f * f * (3 - 2 * f),
    v = g * g * (3 - 2 * g),
    w = h * h * (3 - 2 * h),
    a = (c: number, d: number) => lerp(hash(i, j + c, k + d), hash(i + 1, j + c, k + d), u);
  return lerp(lerp(a(0, 0), a(1, 0), v), lerp(a(0, 1), a(1, 1), v), w);
};
/** Ice breaks in flat pieces: each spot belongs to the nearest of many seeds, and each seed has tilted its own piece some way. */
const chips = (x: number, y: number, z: number, size: number) => {
  const X = x / size,
    Y = y / (size * 1.5),
    Z = z / size,
    i = Math.floor(X - 0.5),
    j = Math.floor(Y - 0.5),
    k = Math.floor(Z - 0.5);
  let best = 9,
    h = 0;
  for (let c = 0; c < 8; c++) {
    const a = i + (c & 1),
      b = j + ((c >> 1) & 1),
      d = k + (c >> 2),
      dx = X - a - 0.2 - 0.6 * hash(a, b, d),
      dy = Y - b - 0.2 - 0.6 * hash(a + 57, b, d),
      dz = Z - d - 0.2 - 0.6 * hash(a, b + 91, d),
      q = dx * dx + dy * dy + dz * dz;
    if (q >= best) continue;
    best = q;
    h = (dx * (hash(a, b, d + 33) - 0.5) + dy * (hash(a + 7, b + 5, d) - 0.5) + dz * (hash(a, b + 3, d + 71) - 0.5)) * 2.1 + (hash(a + 19, b, d + 5) - 0.5) * 0.34;
  }
  return h * size * 0.42;
};
/** Chipped large and small, with ledges one over the other. Only worked out near the skin, as it takes long. */
const rough = (d: number, x: number, y: number, z: number, big = 1) => {
  if (d > 13 || d < -13) return d;
  const step = (y * 0.06 + noise(x * 0.02, 7, z * 0.02) * 3 + noise(x * 0.07, y * 0.05, z * 0.07)) % 1;
  return d + (chips(x, y, z, 24) + chips(x + 40, y + 11, z, 11) * 0.8 + (step < 0.84 ? step * 1.5 : (1 - step) * 7.9) + (noise(x * 0.03, y * 0.03, z * 0.03) - 0.5) * 3) * big;
};

export type Fn = (x: number, y: number, z: number) => number;
/** A crystal: flat faces all round a stretched ball. */
export const crystal = (seed: number, c: readonly number[], r: readonly number[], n = 15, lean = [0, 0]): Fn => {
  const q = seeded(seed * 7919 + 13),
    planes: [number, number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n + (q() - 0.5) * 0.3,
      a = i * 2.39996 + (q() - 0.5) * 0.9,
      h = Math.sqrt(Math.max(0, 1 - y * y)),
      d = V(h * Math.cos(a), clamp(y, -1, 1), h * Math.sin(a)).normalize();
    planes.push([d.x, d.y, d.z, Math.hypot(d.x * r[0], d.y * r[1], d.z * r[2]) * (0.8 + q() * 0.22)]);
  }
  return (x, y, z) => {
    const Y = y - c[1],
      X = x - c[0] - lean[0] * Y,
      Z = z - c[2] - lean[1] * Y;
    let d = -1e9;
    for (const p of planes) {
      const e = X * p[0] + Y * p[1] + Z * p[2] - p[3];
      if (e > d) d = e;
    }
    return d;
  };
};
/** A blade: six sides, drawn out to a point `tall` up, leaning. */
const blade = (x0: number, z0: number, r: number, tall: number, lx: number, lz: number, turn: number): Fn => {
  const s = Array.from({ length: 6 }, (_, i) => [Math.cos(turn + (i * Math.PI) / 3 + (i % 2) * 0.16), Math.sin(turn + (i * Math.PI) / 3 + (i % 2) * 0.16)]);
  return (x, y, z) => {
    const X = x - x0 - lx * y,
      Z = z - z0 - lz * y,
      w = y > tall * 0.62 ? r * ((tall - y) / (tall * 0.38)) : r * (0.84 + 0.16 * smooth(0, tall * 0.62, y));
    let d = -1e9;
    for (const [c, k] of s) d = Math.max(d, X * c + Z * k - w);
    return d * 0.86;
  };
};
const any =
  (...fs: Fn[]): Fn =>
  (x, y, z) => {
    let d = 1e9;
    for (const f of fs) d = Math.min(d, f(x, y, z));
    return d;
  };
/** How far a point is from an outline, less than nothing inside it. */
const outline = (line: readonly (readonly [number, number])[]) => (x: number, y: number) => {
  let d = 1e9,
    s = 1;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [ax, ay] = line[i],
      [bx, by] = line[j],
      ex = bx - ax,
      ey = by - ay,
      wx = x - ax,
      wy = y - ay,
      t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1),
      dx = wx - ex * t,
      dy = wy - ey * t;
    d = Math.min(d, dx * dx + dy * dy);
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) s = -s;
  }
  return Math.sqrt(d) * s;
};
/** A breaker seen from its end. It rolls toward +x, and there is room for a ship under its lip. */
const BREAKER: readonly (readonly [number, number])[] = [[-88, -9], [-70, 3], [-50, 15], [-30, 33], [-12, 50], [8, 62], [26, 66], [44, 61], [56, 50], [61, 37], [58, 31], [53, 38], [43, 47], [29, 52], [13, 48], [1, 38], [-6, 24], [-6, 12], [0, 3], [14, -3], [20, -9]];
/** The middle of the hollow in it, and how far that is free all round, in metres at size 1. */
export const HOLLOW = { x: 27, y: 25, r: 20 } as const;
/** The way through a gate: half its width, its sill, its height over that, and how thick the ice is there. */
export const WINDOW = { wide: 36, low: 10, tall: 62, deep: 17 } as const;

export type MouldId = 'tower' | 'spire' | 'stack' | 'berg' | 'hulk' | 'arch' | 'wave' | 'blades' | 'slab' | 'fang' | 'ridge' | 'crag' | 'gate' | 'rubble' | 'pillar';
export interface Cut {
  /** Two corners of the box it is in, in metres. */
  readonly lo: readonly [number, number, number];
  readonly hi: readonly [number, number, number];
  /** How fine it is sampled. */
  readonly cell: number;
  readonly f: Fn;
}
/** A wall of crystals side by side, higher and lower. */
const wall = (seed: number, half: number, tall: number, deep: number, n: number): Fn => {
  const q = seeded(seed),
    all = Array.from({ length: n }, (_, i) => {
      const x = lerp(-half, half, (i + 0.5) / n) + (q() - 0.5) * 14,
        h = tall * (0.72 + 0.4 * q());
      return { x, r: half / n + 16, f: crystal(seed + i, [x, h * 0.34, (q() - 0.5) * deep * 0.5], [half / n + 15, h * 0.72, deep * (0.7 + 0.35 * q())], 17, [(q() - 0.5) * 0.14, (q() - 0.5) * 0.2]) };
    });
  return (x, y, z) => {
    let d = 1e9;
    for (const c of all) if (Math.abs(x - c.x) < c.r + 26) d = Math.min(d, c.f(x, y, z));
    return d;
  };
};
const CUTS: Record<MouldId, () => Cut> = {
  tower: () => {
    const f = any(crystal(1, [0, 30, 0], [22, 52, 20], 17), crystal(2, [7, 66, 3], [15, 46, 15], 15, [0.12, 0.05]), crystal(3, [-9, 52, -5], [13, 38, 12], 13, [-0.14, 0]), crystal(4, [3, 8, 8], [30, 18, 26], 13));
    return { lo: [-42, -6, -40], hi: [42, 124, 42], cell: 3, f: (x, y, z) => rough(f(x, y, z), x, y, z, 0.8) };
  },
  spire: () => {
    const f = any(crystal(11, [0, 40, 0], [13, 66, 12], 14, [0.1, 0.04]), crystal(12, [-8, 22, 6], [12, 36, 11], 13, [-0.2, 0.1]), crystal(13, [9, 12, -6], [13, 24, 13], 12, [0.2, -0.2]));
    return { lo: [-34, -6, -32], hi: [40, 114, 34], cell: 2.9, f: (x, y, z) => rough(f(x, y, z), x + 40, y, z, 0.5) };
  },
  // a tower that is narrow where it stands, as the sea has been at it
  stack: () => {
    const f = any(crystal(21, [2, 62, 0], [25, 34, 23], 17), crystal(22, [-4, 88, 4], [16, 26, 15], 14, [0.1, 0]), crystal(23, [0, 24, 0], [12, 40, 12], 12), crystal(24, [0, 0, 0], [26, 12, 26], 14));
    return { lo: [-38, -6, -36], hi: [40, 124, 38], cell: 3, f: (x, y, z) => rough(f(x, y, z), x, y + 30, z + 9, 0.7) };
  },
  berg: () => {
    const f = any(crystal(31, [0, 14, 0], [62, 34, 44], 19, [0.25, 0]), crystal(32, [26, 30, -6], [30, 34, 27], 15, [0.3, 0.1]), crystal(33, [-34, 10, 12], [32, 24, 30], 14, [-0.2, 0.1]));
    return { lo: [-88, -6, -60], hi: [90, 72, 62], cell: 4, f: (x, y, z) => rough(f(x, y, z), x, y, z + 70) };
  },
  hulk: () => {
    const f = any(crystal(41, [0, 26, 0], [46, 54, 40], 19, [-0.16, 0.1]), crystal(42, [-20, 58, 8], [25, 38, 24], 15, [-0.24, 0]), crystal(43, [30, 18, -10], [28, 34, 30], 15, [0.1, 0]));
    return { lo: [-78, -6, -58], hi: [70, 108, 60], cell: 4, f: (x, y, z) => rough(f(x, y, z), x + 9, y, z) };
  },
  arch: () => {
    const q = seeded(5),
      fangs = Array.from({ length: 11 }, (_, i) => ({ x: lerp(-25, 25, i / 10) + (q() - 0.5) * 4, z: (q() - 0.5) * 18, l: 5 + q() * 11, r: 1.7 + q() * 1.5 })),
      feet = any(crystal(51, [-48, 6, 0], [25, 26, 27], 14), crystal(52, [49, 4, 3], [27, 22, 25], 14));
    return {
      lo: [-82, -6, -36],
      hi: [84, 88, 36],
      cell: 3.2,
      f: (x, y, z) => {
        const a = Math.atan2(y - 4, x),
          r = Math.hypot(x, (y - 4) * 0.92),
          fat = 12 + 5 * Math.cos(a * 2 + 0.4) + 3 * noise(a * 3, 1, 2),
          flat = Math.max(Math.abs(r - 50) - fat, Math.abs(z + 5 * Math.sin(a * 2)) - 15 - 5 * noise(a * 4, 5, 5));
        let d = Math.min(flat, feet(x, y, z));
        // what hangs from it, which there is room to fly under
        for (const g of fangs) {
          const top = 4 + Math.sqrt(Math.max(0, 41 * 41 - g.x * g.x)) / 0.92,
            k = (top - y) / g.l;
          if (k > -1 && k < 1.2) d = Math.min(d, Math.hypot(x - g.x, z - g.z) - g.r * (1 - k));
        }
        return r < 37 && y > 6 ? d : rough(d, x, y, z + 20, 0.6);
      },
    };
  },
  wave: () => {
    const line = outline(BREAKER),
      L = 92;
    return {
      lo: [-98, -6, -104],
      hi: [72, 78, 104],
      cell: 3.4,
      f: (x, y, z) => {
        // it was running down toward both ends when it froze
        const e = 0.46 + 0.54 * Math.sqrt(Math.max(0, 1 - (z / (L + 9)) ** 4)),
          lip = Math.exp(-(((x - 54) / 15) ** 2)) * smooth(18, 40, y),
          drip = lip * 9 * noise(z * 0.19, 3, 1) * (0.4 + noise(z * 0.6, 8, 1)),
          bend = 9 * Math.sin(z * 0.022 + 0.6),
          d = line((x - bend) / e, (y + drip) / e) * e,
          flow = (noise(x * 0.05, y * 0.05, z * 0.016) - 0.5) * 6 + Math.sin(y * 0.5 + 3 * noise(z * 0.03, y * 0.05, 4)) * 0.5;
        return Math.max(d + flow * smooth(0, 20, Math.abs(z) < L ? 20 : 20 - (Math.abs(z) - L) * 2), Math.abs(z) - L - 7 * noise(x * 0.09, y * 0.09, 3));
      },
    };
  },
  blades: () => {
    const q = seeded(9),
      f = any(
        blade(0, 0, 8.5, 62, 0.05, -0.03, 0.3),
        ...Array.from({ length: 8 }, (_, i) => {
          const a = i * 0.785 + q() * 0.5,
            r = 9 + q() * 5,
            tall = 24 + q() * 24;
          return blade(Math.cos(a) * r, Math.sin(a) * r, 4.4 + q() * 2.4, tall, Math.cos(a) * 0.36, Math.sin(a) * 0.36, q() * 3);
        }),
      );
    return { lo: [-36, -8, -36], hi: [36, 66, 36], cell: 2.1, f };
  },
  slab: () => {
    const f = crystal(61, [0, 0, 0], [36, 30, 33], 19);
    return { lo: [-42, -9, -40], hi: [42, 9, 40], cell: 2.2, f: (x, y, z) => Math.max(f(x, y, z), Math.abs(y) - 4.6) + (noise(x * 0.14, y * 0.14, z * 0.14) - 0.5) * 2.4 };
  },
  fang: () => {
    const f = any(blade(0, 0, 4.6, 40, 0.02, 0.03, 0), blade(5, 2, 3, 24, 0.03, 0, 1), blade(-4.6, -2, 3.2, 29, -0.03, 0, 2), blade(1, -5, 2.6, 19, 0, -0.04, 0.6));
    return { lo: [-14, -4, -14], hi: [14, 44, 14], cell: 1.35, f: (x, y, z) => f(x, y, z) + (noise(x * 0.3, y * 0.13, z * 0.3) - 0.5) * 1.5 };
  },
  ridge: () => {
    const f = wall(71, 84, 142, 34, 6);
    return { lo: [-116, -6, -54], hi: [116, 190, 54], cell: 5, f: (x, y, z) => rough(f(x, y, z), x, y, z, 1.2) };
  },
  crag: () => {
    const f = wall(81, 64, 96, 26, 5);
    return { lo: [-96, -6, -46], hi: [96, 130, 46], cell: 4.2, f: (x, y, z) => rough(f(x, y, z), x, y, z + 31, 1) };
  },
  gate: () => {
    const f = wall(91, 84, 140, 30, 6),
      over = crystal(97, [0, 112, 0], [66, 46, 27], 17),
      // the way through it: eight sides, like a stone that has been set
      { wide: w, low, tall } = WINDOW,
      cut = tall * 0.2;
    return {
      lo: [-116, -6, -54],
      hi: [116, 190, 54],
      cell: 4.2,
      f: (x, y, z) => {
        const X = Math.abs(x) - w,
          Y = Math.abs(y - low - tall / 2) - tall / 2,
          hole = Math.max(X, Y, (X + Y + cut) * 0.707);
        return Math.max(rough(Math.min(f(x, y, z), over(x, y, z)), x, y, z, 1.1), -hole);
      },
    };
  },
  rubble: () => {
    const q = seeded(101),
      f = any(...Array.from({ length: 9 }, (_, i) => crystal(102 + i, [(q() - 0.5) * 40, 1 + q() * 3, (q() - 0.5) * 30], [5 + q() * 8, 4 + q() * 9, 5 + q() * 7], 12, [(q() - 0.5) * 0.9, (q() - 0.5) * 0.9])));
    return { lo: [-36, -5, -30], hi: [36, 20, 30], cell: 2.1, f: (x, y, z) => f(x, y, z) + (noise(x * 0.16, y * 0.16, z * 0.16) - 0.5) * 1.8 };
  },
  // one that will fall over, so its foot is clean
  pillar: () => {
    const f = any(crystal(121, [0, 48, 0], [15, 66, 14], 16), crystal(122, [3, 92, 0], [18, 22, 17], 15));
    return { lo: [-30, -10, -28], hi: [32, 122, 30], cell: 2.9, f: (x, y, z) => rough(f(x, y, z), x, y, z + 50, 0.6) };
  },
};

/** A point of the shape is hidden in so far as there is ice near it in front. */
const REACHES = [3, 8, 18, 34];
export class Mould {
  /** How far from its foot any of it is. */
  readonly reach: number;
  readonly mid = V();
  readonly shapes: THREE.BufferGeometry[] = [];
  private readonly n: [number, number, number];
  private readonly grid: Float32Array;
  private constructor(
    readonly id: string,
    private readonly cut: Cut,
  ) {
    const { lo, hi, cell } = cut;
    this.n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell / 4) * 4 + 1) as [number, number, number];
    this.grid = new Float32Array(this.n[0] * this.n[1] * this.n[2]);
    this.mid.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    this.reach = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  }
  static *cast(id: MouldId | Cut, steps = [1, 2, 4]): Making<Mould> {
    const cut = typeof id === 'string' ? CUTS[id]() : id,
      m = new Mould(typeof id === 'string' ? id : '', cut),
      { lo, cell, f } = cut,
      [nx, ny, nz] = m.n;
    for (let k = 0, o = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) m.grid[o++] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
      if (k % 3 === 2) yield;
    }
    for (const step of steps) {
      m.shapes.push(m.skin(step));
      yield;
    }
    return m;
  }
  /** How far a point is from its skin, less than nothing inside. Past the box it is in this is only a guess, but never too much. */
  far(x: number, y: number, z: number) {
    const { lo, cell } = this.cut,
      [nx, ny, nz] = this.n,
      g = this.grid,
      u = (x - lo[0]) / cell,
      v = (y - lo[1]) / cell,
      w = (z - lo[2]) / cell,
      a = clamp(u, 0, nx - 1.001),
      b = clamp(v, 0, ny - 1.001),
      c = clamp(w, 0, nz - 1.001),
      i = a | 0,
      j = b | 0,
      k = c | 0,
      fx = a - i,
      fy = b - j,
      fz = c - k,
      o = i + nx * (j + ny * k),
      p = nx * ny,
      row = (q: number) => lerp(g[q], g[q + 1], fx),
      d = lerp(lerp(row(o), row(o + nx), fy), lerp(row(o + p), row(o + p + nx), fy), fz);
    return u === a && v === b && w === c ? d : Math.hypot(u - a, v - b, w - c) * cell + Math.max(0, d);
  }
  /** Which way is out. */
  out(x: number, y: number, z: number, to: THREE.Vector3) {
    const e = this.cut.cell * 0.7;
    to.set(this.far(x + e, y, z) - this.far(x - e, y, z), this.far(x, y + e, z) - this.far(x, y - e, z), this.far(x, y, z + e) - this.far(x, y, z - e));
    return to.lengthSq() > 1e-9 ? to.normalize() : to.set(0, 1, 0);
  }
  /** Its skin in triangles: a corner in each cell that the skin goes through, and a face across each edge that it cuts. */
  private skin(step: number) {
    const { lo, cell, f } = this.cut,
      cut = new Float32Array(72),
      [X, Y, Z] = this.n.map(q => (q - 1) / step + 1),
      [NX, NY] = this.n,
      g = this.grid,
      at = (i: number, j: number, k: number) => g[(i + NX * (j + NY * k)) * step],
      pos: number[] = [],
      look: number[] = [],
      nor: number[] = [],
      idx: number[] = [],
      cells = new Int32Array((X - 1) * (Y - 1) * (Z - 1)).fill(-1),
      id = (i: number, j: number, k: number) => i + (X - 1) * (j + (Y - 1) * k),
      v = new Float32Array(8),
      n = V();
    for (let k = 0; k < Z - 1; k++)
      for (let j = 0; j < Y - 1; j++)
        for (let i = 0; i < X - 1; i++) {
          let inside = 0;
          for (let c = 0; c < 8; c++) {
            v[c] = at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2));
            if (v[c] < 0) inside++;
          }
          if (!inside || inside === 8) continue;
          // where the skin crosses the edges of this cell, and which way it faces there
          const s = cell * step,
            X0 = lo[0] + i * s,
            Y0 = lo[1] + j * s,
            Z0 = lo[2] + k * s;
          let m = 0,
            px = 0,
            py = 0,
            pz = 0;
          n.set(0, 0, 0);
          for (let a = 0; a < 8; a++)
            for (let b = 1; b < 8; b <<= 1) {
              if (a & b || v[a] < 0 === v[a | b] < 0) continue;
              const ax = X0 + (a & 1) * s,
                ay = Y0 + ((a >> 1) & 1) * s,
                az = Z0 + (a >> 2) * s;
              let t = v[a] / (v[a] - v[a | b]);
              if (step > 1) {
                // a long edge is looked at more closely
                let t0 = 0,
                  t1 = 1;
                for (let h = 0; h < 4; h++) {
                  const e = this.far(ax + (b === 1 ? t * s : 0), ay + (b === 2 ? t * s : 0), az + (b === 4 ? t * s : 0));
                  if (e < 0 === v[a] < 0) t0 = t;
                  else t1 = t;
                  t = (t0 + t1) / 2;
                }
              }
              const x = ax + (b === 1 ? t * s : 0),
                y = ay + (b === 2 ? t * s : 0),
                z = az + (b === 4 ? t * s : 0),
                d = f(x, y, z),
                E = 0.3;
              let nx = f(x + E, y, z) - d,
                ny = f(x, y + E, z) - d,
                nz = f(x, y, z + E) - d;
              const l = Math.hypot(nx, ny, nz) || 1;
              nx /= l;
              ny /= l;
              nz /= l;
              cut[m * 6] = x;
              cut[m * 6 + 1] = y;
              cut[m * 6 + 2] = z;
              cut[m * 6 + 3] = nx;
              cut[m * 6 + 4] = ny;
              cut[m * 6 + 5] = nz;
              px += x;
              py += y;
              pz += z;
              n.x += nx;
              n.y += ny;
              n.z += nz;
              m++;
            }
          px /= m;
          py /= m;
          pz /= m;
          // and the corner is where those faces meet, so that an edge is an edge
          for (let h = 0; h < 7; h++) {
            let dx = 0,
              dy = 0,
              dz = 0;
            for (let q = 0; q < m * 6; q += 6) {
              const e = (cut[q] - px) * cut[q + 3] + (cut[q + 1] - py) * cut[q + 4] + (cut[q + 2] - pz) * cut[q + 5];
              dx += e * cut[q + 3];
              dy += e * cut[q + 4];
              dz += e * cut[q + 5];
            }
            px = clamp(px + (dx / m) * 1.3, X0, X0 + s);
            py = clamp(py + (dy / m) * 1.3, Y0, Y0 + s);
            pz = clamp(pz + (dz / m) * 1.3, Z0, Z0 + s);
          }
          cells[id(i, j, k)] = pos.length / 3;
          pos.push(px, py, pz);
          if (n.lengthSq() > 1e-6) n.normalize();
          else this.out(px, py, pz, n);
          nor.push(n.x, n.y, n.z);
          let open = 0;
          for (const h of REACHES) open += clamp(Math.min(this.far(px + n.x * h, py + n.y * h, pz + n.z * h), py + n.y * h + 2) / h, 0, 1);
          // and how much light comes through from behind: little where there is a lot of ice
          let thick = 0;
          for (const h of [4, 9, 17]) thick += clamp(-this.far(px - n.x * h, py - n.y * h, pz - n.z * h) / h, 0, 1);
          look.push(Math.round((open / REACHES.length) * 255), Math.round((1 - thick / 3) * 255));
        }
    const face = (a: number, b: number, c: number, d: number, turn: boolean) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (turn) idx.push(a, c, b, a, d, c);
      else idx.push(a, b, c, a, c, d);
    };
    for (let k = 0; k < Z - 1; k++)
      for (let j = 0; j < Y - 1; j++)
        for (let i = 0; i < X - 1; i++) {
          const q = at(i, j, k) < 0;
          if (j && k && q !== at(i + 1, j, k) < 0) face(cells[id(i, j - 1, k - 1)], cells[id(i, j, k - 1)], cells[id(i, j, k)], cells[id(i, j - 1, k)], !q);
          if (i && k && q !== at(i, j + 1, k) < 0) face(cells[id(i - 1, j, k - 1)], cells[id(i - 1, j, k)], cells[id(i, j, k)], cells[id(i, j, k - 1)], !q);
          if (i && j && q !== at(i, j, k + 1) < 0) face(cells[id(i - 1, j - 1, k)], cells[id(i, j - 1, k)], cells[id(i, j, k)], cells[id(i - 1, j, k)], !q);
        }
    // chipping leaves crumbs in the air, which go: whatever hangs together in only a few faces
    const root = Int32Array.from({ length: pos.length / 3 }, (_, i) => i),
      of = (i: number) => {
        while (root[i] !== i) i = root[i] = root[root[i]];
        return i;
      },
      many = new Map<number, number>();
    for (let i = 0; i < idx.length; i += 3) {
      root[of(idx[i])] = of(idx[i + 1]);
      root[of(idx[i])] = of(idx[i + 2]);
    }
    for (let i = 0; i < idx.length; i += 3) many.set(of(idx[i]), (many.get(of(idx[i])) ?? 0) + 1);
    const most = Math.max(...many.values()),
      kept: number[] = [];
    for (let i = 0; i < idx.length; i += 3) if (many.get(of(idx[i]))! > most * 0.06) kept.push(idx[i], idx[i + 1], idx[i + 2]);
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    o.setAttribute('aIce', new THREE.BufferAttribute(new Uint8Array(look), 2, true));
    o.setIndex(kept);
    return o;
  }
}

/** Anything that can be run into. */
export interface Hard {
  readonly on: boolean;
  readonly mid: THREE.Vector3;
  readonly reach: number;
  readonly vel: THREE.Vector3;
  /** It is alive, and means nobody harm just now: whoever brushes against it is turned aside, and no more than that. Told by `far`. */
  readonly mild?: boolean;
  /** How far off it is, and which way is out. */
  far(p: THREE.Vector3): number;
  out(p: THREE.Vector3, to: THREE.Vector3): THREE.Vector3;
}
/** One piece of ice. Move `at` and `q`, then `set()`. */
export class Block implements Hard {
  readonly at = V();
  readonly q = new THREE.Quaternion();
  /** How it is moving, for whoever it hits. */
  readonly vel = V();
  /** The middle of it, and how far it goes from there. */
  readonly mid = V();
  reach = 0;
  /** It is there: seen and met. Something may have gone through it, and then it is not, whatever else it was about to do. */
  get on() {
    return this.there && !this.broken;
  }
  set on(on) {
    this.there = on;
  }
  private there = true;
  broken = false;
  /** How clear it is, from white to deep blue, and how much light is in it. */
  clear = 0.5;
  glow = 0;
  private readonly back = new THREE.Quaternion();
  constructor(
    readonly mould: Mould,
    readonly props: readonly Prop[],
    public size: number,
  ) {
    this.set();
  }
  set() {
    this.back.copy(this.q).invert();
    this.mid.copy(this.mould.mid).multiplyScalar(this.size).applyQuaternion(this.q).add(this.at);
    this.reach = this.mould.reach * this.size;
  }
  inside(p: THREE.Vector3, to: THREE.Vector3) {
    return to.copy(p).sub(this.at).applyQuaternion(this.back).divideScalar(this.size);
  }
  /** From one of its own places to where that is. */
  world(p: THREE.Vector3) {
    return p.multiplyScalar(this.size).applyQuaternion(this.q).add(this.at);
  }
  far(p: THREE.Vector3) {
    this.inside(p, _l);
    return this.mould.far(_l.x, _l.y, _l.z) * this.size;
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    this.inside(p, _l);
    return this.mould.out(_l.x, _l.y, _l.z, to).applyQuaternion(this.q);
  }
}
const _l = V();

/** How far off each degree of detail begins, in metres, for a block of 60 m. */
const LEVELS = [0, 115, 330] as const,
  /** Blocks are kept by where they are along z, in strips this wide. */
  STRIP = 160,
  EDGE = 60; // and every strip knows of what comes this near to it
export class Ice {
  readonly blocks: Block[] = [];
  private readonly strips = new Map<number, Block[]>();
  /** Those that move are asked each time. */
  private readonly loose: Block[] = [];
  private readonly batches = new Map<MouldId, PropBatch[]>();
  constructor(
    private readonly root: THREE.Object3D,
    private readonly moulds: ReadonlyMap<MouldId, Mould>,
    private readonly mat: THREE.Material,
  ) {}
  /** Has room made for so many of each. */
  *room(need: ReadonlyMap<MouldId, number>): Making<void> {
    for (const [id, n] of need) {
      this.batches.set(
        id,
        this.moulds.get(id)!.shapes.map(g => new PropBatch(this.root, g, this.mat, n, { data: { aHow: 4 }, still: true })),
      );
      yield;
    }
  }
  put(id: MouldId, x: number, y: number, z: number, { yaw = 0, pitch = 0, roll = 0, size = 1, clear = 0.5, loose = false } = {}) {
    const b = new Block(this.moulds.get(id)!, this.batches.get(id)!.map(q => q.add()), size);
    for (const p of b.props) p.visible = false; // until it is known to be near enough
    b.at.set(x, y, z);
    b.q.setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
    b.clear = clear;
    b.set();
    this.blocks.push(b);
    if (id === 'wave') this.waves.push(b);
    if (loose) this.loose.push(b);
    else
      for (let i = Math.floor((b.mid.z - b.reach - EDGE) / STRIP); i <= Math.floor((b.mid.z + b.reach + EDGE) / STRIP); i++) {
        if (!this.strips.has(i)) this.strips.set(i, []);
        this.strips.get(i)!.push(b);
      }
    return b;
  }
  /** Shows what is near enough, in as much detail as that takes. In the dark, `dim`, less will do. */
  update(eye: THREE.Vector3, sight: number, dim = 0) {
    for (const b of this.blocks) {
      const d = b.mid.distanceTo(eye) - b.reach,
        k = d * (60 / Math.max(30, b.reach)),
        level = !b.on || d > sight ? -1 : k > LEVELS[2] ? 2 : k > LEVELS[1] - 90 * dim ? 1 : 0;
      b.props.forEach((p, i) => {
        p.visible = i === level;
        if (i !== level) return;
        p.position.copy(b.at);
        p.quaternion.copy(b.q);
        p.scale.setScalar(b.size);
        const q = p.data.aHow;
        q[0] = b.clear;
        q[1] = b.glow;
        q[2] = (b.at.x * 0.013 + b.at.z * 0.007) % 1;
        q[3] = b.size;
      });
    }
  }
  /** Goes over every block that could be within `r` of a point. */
  about(p: THREE.Vector3, r: number, each: (b: Hard) => void) {
    const look = (b: Hard) => {
      if (b.on && b.mid.distanceToSquared(p) < (b.reach + r) ** 2) each(b);
    };
    this.strips.get(Math.floor(p.z / STRIP))?.forEach(look);
    this.loose.forEach(look);
    this.more.forEach(look);
  }
  /** What is solid there and is not ice. */
  readonly more: Hard[] = [];
  /** The frozen waves. */
  readonly waves: Block[] = [];
  /** How near the nearest ice is, up to `r`. */
  gap(p: THREE.Vector3, r: number) {
    let d = r;
    this.about(p, r, b => (d = Math.min(d, b.far(p))));
    return d;
  }
}
