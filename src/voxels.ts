/* SKYHENGE GUARDIANS / voxels.ts
   What can be worked out about a shape from its triangles alone: how much sky every corner of it sees, and where its sharp edges are. All of it is
   plain arithmetic on lists of numbers, so it can also be done on the side, away from the game (carver.worker.ts). */
import type * as THREE from 'three';
import { clamp, hash2 } from './config';
import { CRISP, spots } from './smooth';

/* ---------- a fixed fan of directions over a hemisphere, more of them near the pole ---------- */
const RAYS = 14,
  FAN = new Float32Array(RAYS * 3);
for (let i = 0; i < RAYS; i++) {
  const u = (i + 0.5) / RAYS,
    a = i * 2.39996323, // golden angle
    z = Math.sqrt(1 - u * 0.92), // cosine weighted, kept off the horizon
    r = Math.sqrt(1 - z * z);
  FAN.set([Math.cos(a) * r, Math.sin(a) * r, z], i * 3);
}
/** How far along a ray each sample sits, in cells. They spread out, because distant blockers matter less. */
const STEPS = [0.8, 1.6, 2.5, 3.6, 5, 6.8, 9, 12];

/** How many numbers of a triangle soup are shaded in one go, where there are pictures to be drawn in between. */
const PIECE = 9 * 700;
/** Does all of some work that could have been done in pieces. */
export const whole = <T>(work: Generator<void, T, void>): T => {
  for (;;) {
    const at = work.next();
    if (at.done) return at.value;
  }
};
/** A block model. Cells are cubes of `cell` metres; a cell is solid or it is not. */
export class Voxels {
  readonly data: Uint8Array;
  /** Which columns addTriangles has touched: the footprint of whatever stands on the ground. */
  readonly foot: Uint8Array;
  private readonly nxy: number;
  private readonly inv: number;
  constructor(
    readonly x0: number,
    readonly y0: number,
    readonly z0: number,
    readonly cell: number,
    readonly nx: number,
    readonly ny: number,
    readonly nz: number,
  ) {
    this.data = new Uint8Array(nx * ny * nz);
    this.foot = new Uint8Array(nx * nz);
    this.nxy = nx * ny;
    this.inv = 1 / cell;
  }
  /** A grid that just holds a set of points, with `pad` cells of air around them. */
  static around(pos: ArrayLike<number>, cell: number, pad = 3) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i++) {
      const k = i % 3;
      if (pos[i] < b[k]) b[k] = pos[i];
      if (pos[i] > b[k + 3]) b[k + 3] = pos[i];
    }
    const n = (k: number) => Math.ceil((b[k + 3] - b[k]) / cell) + pad * 2 + 1;
    return new Voxels(b[0] - pad * cell, b[1] - pad * cell, b[2] - pad * cell, cell, n(0), n(1), n(2));
  }
  /** Fills each column from three metres under the ground up to it. `top` gives the ground, or -Infinity where there is none. */
  floor(top: (x: number, z: number) => number) {
    const { nx, ny, nz, cell } = this;
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const t = top(this.x0 + (i + 0.5) * cell, this.z0 + (k + 0.5) * cell);
        if (!(t > -1e8)) continue;
        const j1 = Math.min(ny - 1, Math.floor((t - this.y0) / cell - 0.5)),
          j0 = Math.max(0, Math.floor((t - 3 - this.y0) / cell));
        for (let j = j0; j <= j1; j++) this.data[i + j * nx + k * this.nxy] = 1;
      }
  }
  /** Marks the cells a triangle soup passes through. Shells are enough: rays only ever arrive from outside. */
  addTriangles(pos: ArrayLike<number>, at?: THREE.Matrix4) {
    const e = at?.elements,
      p = new Float64Array(9),
      { data, foot, x0, y0, z0, inv, nx, ny, nz, nxy } = this,
      h = this.cell * 0.5;
    for (let i = 0; i + 8 < pos.length; i += 9) {
      for (let q = 0; q < 9; q += 3) {
        const x = pos[i + q],
          y = pos[i + q + 1],
          z = pos[i + q + 2];
        if (e) {
          p[q] = e[0] * x + e[4] * y + e[8] * z + e[12];
          p[q + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          p[q + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        } else {
          p[q] = x;
          p[q + 1] = y;
          p[q + 2] = z;
        }
      }
      const ux = p[3] - p[0],
        uy = p[4] - p[1],
        uz = p[5] - p[2],
        vx = p[6] - p[0],
        vy = p[7] - p[1],
        vz = p[8] - p[2],
        wx = vx - ux,
        wy = vy - uy,
        wz = vz - uz,
        n = Math.max(1, Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz)) / h));
      for (let a = 0; a <= n; a++)
        for (let b = 0; a + b <= n; b++) {
          const s = a / n,
            t = b / n,
            q = Math.floor((p[0] + ux * s + vx * t - x0) * inv),
            j = Math.floor((p[1] + uy * s + vy * t - y0) * inv),
            k = Math.floor((p[2] + uz * s + vz * t - z0) * inv);
          if (q < 0 || j < 0 || k < 0 || q >= nx || j >= ny || k >= nz) continue;
          data[q + j * nx + k * nxy] = 1;
          foot[q + k * nx] = 1;
        }
    }
  }
  /** How shut in a surface point is, 0 open sky to 1 buried: the share of a fan of rays around its normal that soon hit
      something. Each ray may first climb out of the surface it starts on. `turn` spins the fan so neighbours don't match. */
  shade(px: number, py: number, pz: number, nx: number, ny: number, nz: number, turn = 0, reach = STEPS.length, skip = 1) {
    // any two axes square to the normal
    const s = nz < 0 ? -1 : 1,
      a = -1 / (s + nz),
      b = nx * ny * a,
      tx = 1 + s * nx * nx * a,
      ty = s * b,
      tz = -s * nx,
      bx = b,
      by = s + ny * ny * a,
      bz = -ny,
      c = Math.cos(turn),
      k = Math.sin(turn),
      { data, x0, y0, z0, cell, inv, nx: wide, ny: tall, nz: deep, nxy } = this,
      far = STEPS[reach - 1] * cell;
    let sum = 0;
    for (let r = skip >> 1; r < RAYS; r += skip) {
      const fx = FAN[r * 3] * c - FAN[r * 3 + 1] * k,
        fy = FAN[r * 3] * k + FAN[r * 3 + 1] * c,
        fz = FAN[r * 3 + 2],
        dx = tx * fx + bx * fy + nx * fz,
        dy = ty * fx + by * fy + ny * fz,
        dz = tz * fx + bz * fy + nz * fz;
      let out = false;
      for (let q = 0; q < reach; q++) {
        // the cell it is in, looked up right here: this runs a few million times while the game loads
        const d = STEPS[q] * cell,
          i = Math.floor((px + dx * d - x0) * inv),
          j = Math.floor((py + dy * d - y0) * inv),
          l = Math.floor((pz + dz * d - z0) * inv);
        if (i < 0 || j < 0 || l < 0 || i >= wide || j >= tall || l >= deep) break;
        if (!data[i + j * wide + l * nxy]) out = true;
        else if (out || q > 1) {
          sum += 1 - (d / far) * 0.85;
          break;
        }
      }
    }
    return (sum * skip) / RAYS;
  }
  /** Shade for every corner of a triangle soup, measured a little in from the corner so neighbouring faces don't count twice. */
  shadeMesh(pos: ArrayLike<number>, at?: THREE.Matrix4, reach = STEPS.length) {
    return whole(this.shading(pos, at, reach));
  }
  /** The same, with places to stop on the way. `same` is how finely places are told apart, in parts of a cell: what is made of thousands of blocks with
      their edges taken off has many corners within one cell that see the same. */
  *shading(pos: ArrayLike<number>, at?: THREE.Matrix4, reach = STEPS.length, same = 16, skip = 1): Generator<void, Float32Array<ArrayBuffer>, void> {
    const out = new Float32Array(pos.length / 3),
      e = at?.elements,
      p = new Float64Array(9),
      // the two triangles of a flat face meet at two corners, and each of those would be measured twice: a corner already
      // measured for a face pointing the same way hands its answer on. A third of the work, for carved blocks.
      seen = new Map<number, number>(),
      grain = same / this.cell;
    for (let i = 0; i + 8 < pos.length; i += 9) {
      if (i % PIECE === PIECE - 9) yield;
      for (let q = 0; q < 9; q += 3) {
        const x = pos[i + q],
          y = pos[i + q + 1],
          z = pos[i + q + 2];
        if (e) {
          p[q] = e[0] * x + e[4] * y + e[8] * z + e[12];
          p[q + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          p[q + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        } else {
          p[q] = x;
          p[q + 1] = y;
          p[q + 2] = z;
        }
      }
      const ux = p[3] - p[0],
        uy = p[4] - p[1],
        uz = p[5] - p[2],
        vx = p[6] - p[0],
        vy = p[7] - p[1],
        vz = p[8] - p[2];
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz);
      if (L < 1e-9) continue;
      nx /= L;
      ny /= L;
      nz /= L;
      const cx = (p[0] + p[3] + p[6]) / 3,
        cy = (p[1] + p[4] + p[7]) / 3,
        cz = (p[2] + p[5] + p[8]) / 3,
        lift = this.cell * 0.3;
      for (let q = 0; q < 3; q++) {
        const x = p[q * 3] + (cx - p[q * 3]) * 0.14 + nx * lift,
          y = p[q * 3 + 1] + (cy - p[q * 3 + 1]) * 0.14 + ny * lift,
          z = p[q * 3 + 2] + (cz - p[q * 3 + 2]) * 0.14 + nz * lift;
        const k =
            ((Math.round((p[q * 3] - this.x0) * grain) * 16384 + Math.round((p[q * 3 + 1] - this.y0) * grain)) * 16384 + Math.round((p[q * 3 + 2] - this.z0) * grain)) * 128 +
            Math.round(nx * 2 + 2) * 25 +
            Math.round(ny * 2 + 2) * 5 +
            Math.round(nz * 2 + 2),
          known = seen.get(k);
        if (known !== undefined) {
          out[i / 3 + q] = known;
          continue;
        }
        seen.set(k, (out[i / 3 + q] = this.shade(x, y, z, nx, ny, nz, hash2(x * 7.1 + z * 3.3, y * 5.7) * 6.283, reach, skip)));
      }
    }
    return out;
  }
}

/** Finds the sharp outside edges of a triangle soup. Returns three numbers per corner, one for each edge of its triangle
    (the edge opposite corner 0, 1, 2): 1 on a sharp edge, falling to 0 `width` metres into the face, and 0 everywhere on
    faces whose edge is not sharp. So a mesh without the attribute reads as "no edges", which is the safe default. */
export function bakeEdges(pos: ArrayLike<number>, width: number, sharp = CRISP) {
  const tris = pos.length / 9,
    out = new Float32Array(tris * 9),
    nrm = new Float32Array(tris * 3),
    mid = new Float32Array(tris * 3),
    edges = new Map<number, number>(),
    { id, many } = spots(pos),
    limit = Math.cos((sharp * Math.PI) / 180);
  const flag = (t: number, e: number) => {
    // distance from the opposite corner to this edge is the triangle's height over it
    const a = t * 9 + ((e + 1) % 3) * 3,
      b = t * 9 + ((e + 2) % 3) * 3,
      c = t * 9 + e * 3,
      ex = pos[b] - pos[a],
      ey = pos[b + 1] - pos[a + 1],
      ez = pos[b + 2] - pos[a + 2],
      cx = pos[c] - pos[a],
      cy = pos[c + 1] - pos[a + 1],
      cz = pos[c + 2] - pos[a + 2],
      L = Math.hypot(ex, ey, ez) || 1,
      h = Math.hypot(cy * ez - cz * ey, cz * ex - cx * ez, cx * ey - cy * ex) / L;
    for (let q = 0; q < 3; q++) out[t * 9 + q * 3 + e] = q === e ? 1 - h / width : 1;
  };
  for (let t = 0; t < tris; t++) {
    const i = t * 9,
      ux = pos[i + 3] - pos[i],
      uy = pos[i + 4] - pos[i + 1],
      uz = pos[i + 5] - pos[i + 2],
      vx = pos[i + 6] - pos[i],
      vy = pos[i + 7] - pos[i + 1],
      vz = pos[i + 8] - pos[i + 2],
      x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx,
      L = Math.hypot(x, y, z) || 1;
    nrm.set([x / L, y / L, z / L], t * 3);
    mid.set([(pos[i] + pos[i + 3] + pos[i + 6]) / 3, (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3], t * 3);
  }
  for (let t = 0; t < tris; t++)
    for (let e = 0; e < 3; e++) {
      const a = id[t * 3 + ((e + 1) % 3)],
        b = id[t * 3 + ((e + 2) % 3)],
        k = a < b ? a * many + b : b * many + a,
        other = edges.get(k);
      if (other === undefined) {
        edges.set(k, t * 3 + e);
        continue;
      }
      edges.delete(k);
      const o = (other / 3) | 0,
        dot = nrm[t * 3] * nrm[o * 3] + nrm[t * 3 + 1] * nrm[o * 3 + 1] + nrm[t * 3 + 2] * nrm[o * 3 + 2],
        // the neighbour's middle lies behind this face on an outside corner, in front of it in a crease
        side =
          (mid[o * 3] - mid[t * 3]) * nrm[t * 3] + (mid[o * 3 + 1] - mid[t * 3 + 1]) * nrm[t * 3 + 1] + (mid[o * 3 + 2] - mid[t * 3 + 2]) * nrm[t * 3 + 2];
      if (dot > limit || side > 0) continue;
      flag(t, e);
      flag(o, other % 3);
    }
  // an edge with nothing on the other side is the rim of a thin sheet: a blade, a fin, a banner
  for (const v of edges.values()) flag((v / 3) | 0, v % 3);
  return out;
}

/** A shape as it comes from a batch, and how it is to be carved: see `carveGeometry`. */
export interface Raw {
  readonly pos: Float32Array;
  readonly normal: Float32Array;
  readonly color: Float32Array;
  readonly gold: Float32Array | null;
  readonly edge: number;
  readonly fine: number;
  readonly same: number;
}
/** What the graphics card gets of it besides where its corners are: a byte for each number of the way they face and of their colours, four to a corner, and two
    bytes for each of their look and their edges, six to a corner. The shader takes those `LOOKS` and `EDGES` times larger. */
export interface Small {
  readonly faces: Int8Array<ArrayBuffer>;
  readonly paint: Uint8Array<ArrayBuffer>;
  readonly looks: Int16Array<ArrayBuffer>;
}
export const LOOKS = 2,
  EDGES = 24;
/** Shade, gold and edges for a shape of which there is a whole world (fabric.ts), in less than half the memory. Half as many rays do for that. */
export function* carving({ pos, normal, color, gold, edge, fine, same }: Raw): Generator<void, Small, void> {
  const low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const k = i % 3;
    if (pos[i] < low[k]) low[k] = pos[i];
    if (pos[i] > high[k]) high[k] = pos[i];
  }
  const v = Voxels.around(pos, Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / fine);
  v.addTriangles(pos);
  yield;
  const shade = yield* v.shading(pos, undefined, undefined, same, 2);
  yield;
  return shrunk(pos, normal, color, shade, gold, bakeEdges(pos, edge));
}
export function shrunk(pos: Float32Array, normal: ArrayLike<number>, color: ArrayLike<number>, shade: ArrayLike<number> | null, gold: ArrayLike<number> | null, rim: ArrayLike<number>): Small {
  const n = pos.length / 3,
    faces = new Int8Array(n * 4),
    paint = new Uint8Array(n * 4),
    looks = new Int16Array(n * 6),
    [l, e] = [32767 / LOOKS, 32767 / EDGES];
  for (let i = 0, v = 0; i < n; i++) {
    if (shade) looks[i * 6] = shade[i] * l;
    if (gold) looks[i * 6 + 1] = clamp(gold[i], -LOOKS, LOOKS) * l;
    for (let k = 0; k < 3; k++, v++) {
      faces[i * 4 + k] = normal[v] * 127;
      paint[i * 4 + k] = Math.min(color[v], 1) * 255 + 0.5;
      looks[i * 6 + 3 + k] = Math.max(rim[v], -EDGES) * e;
    }
  }
  return { faces, paint, looks };
}
