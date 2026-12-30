/* SKYHENGE GUARDIANS / bake.ts
   Light that is worked out once, while the game loads, so that nothing here costs a frame.
     Voxels       a coarse block model of some geometry, used to ask "how much sky can this point see?"
     bakeEdges    finds the sharp outside edges of a mesh, so the shader can wear them
     bakeIsle     one island seen from above: where the ground is shut in, how high it is, how much light it throws back
                  up, and how much rune glow reaches each spot
     packIsles    every island's map side by side in one texture
   Everything is plain arithmetic on typed arrays. patina.ts holds the shader that reads the results. */
import * as THREE from 'three';
import { paintHides } from './hulls';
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
const whole = <T>(work: Generator<void, T, void>): T => {
  for (;;) {
    const at = work.next();
    if (at.done) return at.value;
  }
};
/** Carving that waits its turn. While it is `open`, `carveGeometry` only leaves the work here: see making.ts. */
export const bench: { open: boolean; readonly jobs: Generator<void, void, void>[] } = { open: false, jobs: [] };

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
  shade(px: number, py: number, pz: number, nx: number, ny: number, nz: number, turn = 0, reach = STEPS.length) {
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
    for (let r = 0; r < RAYS; r++) {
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
    return sum / RAYS;
  }
  /** Shade for every corner of a triangle soup, measured a little in from the corner so neighbouring faces don't count twice. */
  shadeMesh(pos: ArrayLike<number>, at?: THREE.Matrix4, reach = STEPS.length) {
    return whole(this.shading(pos, at, reach));
  }
  /** The same, with places to stop on the way. */
  *shading(pos: ArrayLike<number>, at?: THREE.Matrix4, reach = STEPS.length): Generator<void, Float32Array<ArrayBuffer>, void> {
    const out = new Float32Array(pos.length / 3),
      e = at?.elements,
      p = new Float64Array(9),
      // the two triangles of a flat face meet at two corners, and each of those would be measured twice: a corner already
      // measured for a face pointing the same way hands its answer on. A third of the work, for carved blocks.
      seen = new Map<number, number>(),
      grain = 16 / this.cell;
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
        seen.set(k, (out[i / 3 + q] = this.shade(x, y, z, nx, ny, nz, hash2(x * 7.1 + z * 3.3, y * 5.7) * 6.283, reach)));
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

/** Adds the two attributes patina.ts reads. `shade` and `gold` are one number per corner, `glow` likewise. */
export function dressGeometry(
  g: THREE.BufferGeometry,
  { edge = 0, shade = null, gold = null, glow = null }: { edge?: number; shade?: ArrayLike<number> | null; gold?: ArrayLike<number> | null; glow?: ArrayLike<number> | null },
) {
  const pos = g.attributes.position.array,
    n = pos.length / 3,
    look = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    look[i * 3] = shade ? shade[i] : 0;
    look[i * 3 + 1] = gold ? gold[i] : 0;
    look[i * 3 + 2] = glow ? glow[i] : 0;
  }
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 3));
  if (edge) g.setAttribute('aEdge', new THREE.BufferAttribute(bakeEdges(pos, edge), 3));
  return g;
}
/** Creases and worn edges for one small model, from its own shape alone: what enemies, shells and props get. `edge` is how
    far wear reaches into a face, in the model's own units. Light from something close by can be left in `userData.glow`, a number for each corner. */
export function carveGeometry<T extends THREE.BufferGeometry>(g: T, edge: number, fine = 34): T {
  const work = carve(g, edge, fine);
  if (bench.open) bench.jobs.push(work);
  else whole(work);
  return g;
}
function* carve(g: THREE.BufferGeometry, edge: number, fine: number): Generator<void, void, void> {
  const pos = g.attributes.position.array;
  g.computeBoundingBox();
  const size = g.boundingBox!.getSize(new THREE.Vector3()),
    v = Voxels.around(pos, Math.max(size.x, size.y, size.z) / fine);
  v.addTriangles(pos);
  yield;
  paintHides(g);
  yield;
  const shade = yield* v.shading(pos);
  yield;
  dressGeometry(g, { edge, shade, gold: g.userData.gold as ArrayLike<number> | undefined, glow: g.userData.glow as ArrayLike<number> | undefined });
}
/** How much light each corner of `pos` gets from a set of small glowing pieces, by distance alone. */
export function glowOn(pos: ArrayLike<number>, lamps: ArrayLike<number>, reach: number) {
  const out = new Float32Array(pos.length / 3);
  if (!lamps.length) return out;
  // one lamp per glowing triangle, at its middle, as strong as its area
  const L: number[] = [];
  for (let i = 0; i + 8 < lamps.length; i += 9) {
    const ux = lamps[i + 3] - lamps[i],
      uy = lamps[i + 4] - lamps[i + 1],
      uz = lamps[i + 5] - lamps[i + 2],
      vx = lamps[i + 6] - lamps[i],
      vy = lamps[i + 7] - lamps[i + 1],
      vz = lamps[i + 8] - lamps[i + 2];
    L.push(
      (lamps[i] + lamps[i + 3] + lamps[i + 6]) / 3,
      (lamps[i + 1] + lamps[i + 4] + lamps[i + 7]) / 3,
      (lamps[i + 2] + lamps[i + 5] + lamps[i + 8]) / 3,
      Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2,
    );
  }
  const r2 = reach * reach;
  for (let i = 0; i < out.length; i++) {
    let sum = 0;
    for (let q = 0; q < L.length; q += 4) {
      const d2 = (pos[i * 3] - L[q]) ** 2 + (pos[i * 3 + 1] - L[q + 1]) ** 2 + (pos[i * 3 + 2] - L[q + 2]) ** 2;
      if (d2 < r2) sum += (L[q + 3] / (d2 + r2 * 0.02)) * (1 - d2 / r2) ** 2;
    }
    out[i] = clamp(sum * 0.5, 0, 1);
  }
  return out;
}

/** [1 2 1] blur of part of a 3D block of numbers along one axis, in place. `n` cells along the axis, `step` apart; `lines`
    lists where each line starts. */
function blur(d: Float32Array, tmp: Float32Array, n: number, step: number, starts: Int32Array) {
  for (let q = 0; q < starts.length; q++) {
    const s = starts[q];
    for (let i = 0; i < n; i++) tmp[i] = d[s + i * step];
    d[s] = (tmp[0] * 3 + tmp[1]) * 0.25;
    for (let i = 1; i < n - 1; i++) d[s + i * step] = (tmp[i - 1] + tmp[i] * 2 + tmp[i + 1]) * 0.25;
    d[s + (n - 1) * step] = (tmp[n - 2] + tmp[n - 1] * 3) * 0.25;
  }
}
const range = (n: number, f: (i: number) => number) => Int32Array.from({ length: n }, (_, i) => f(i));

export interface IsleInput {
  /** Centre and half width of the square of ground to cover. */
  x: number;
  z: number;
  half: number;
  /** The lowest ground and how far it rises, which is what the map's height channel spans. */
  ground: readonly [low: number, range: number];
  /** Top of the ground, or -Infinity past the island's edge. */
  top: (x: number, z: number) => number;
  /** Everything standing on the island, as triangle soups. */
  solids: ArrayLike<number>[];
  /** Glowing rune strokes, as a triangle soup. */
  runes: ArrayLike<number>;
}
/** One island's baked map, `n` texels a side, four bytes a texel:
    red    how open the ground is to the sky (255 in the open, low under and beside whatever stands on it)
    green  ground height across `ground`, from 8 up; 0 means no island here
    blue   how much open ground lies around, which is how much light comes back up off it
    alpha  rune glow reaching this spot, square-rooted so the faint end keeps its detail */
export interface IsleMap {
  n: number;
  x0: number;
  z0: number;
  width: number;
  ground: readonly [low: number, range: number];
  data: Uint8Array;
  /** The canyon floor: here alpha is the glow of the lava rivers, not of runes. */
  lava?: boolean;
}
/** Metres a texel. Contact shadows are soft, so this can be coarse. */
const TEXEL = 0.8;

/** Walks points spread over each triangle of a soup, about `gap` apart. */
function overTriangles(pos: ArrayLike<number>, gap: number, visit: (x: number, y: number, z: number) => void) {
  for (let i = 0; i + 8 < pos.length; i += 9) {
    const ax = pos[i],
      ay = pos[i + 1],
      az = pos[i + 2],
      ux = pos[i + 3] - ax,
      uy = pos[i + 4] - ay,
      uz = pos[i + 5] - az,
      vx = pos[i + 6] - ax,
      vy = pos[i + 7] - ay,
      vz = pos[i + 8] - az,
      n = Math.max(1, Math.ceil(Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)) / gap));
    for (let a = 0; a <= n; a++)
      for (let b = 0; a + b <= n; b++) visit(ax + (ux * a + vx * b) / n, ay + (uy * a + vy * b) / n, az + (uz * a + vz * b) / n);
  }
}
/** Spreads a square map of numbers wide and soft, working at a quarter of its size because nothing that soft needs more. */
function spread(src: Float32Array, n: number, passes: number, tmp: Float32Array) {
  const Q = Math.max(2, n >> 2),
    k = n / Q,
    wide = new Float32Array(Q * Q),
    hits = new Float32Array(Q * Q),
    rows = range(Q, j => j * Q),
    cols = range(Q, i => i),
    out = new Float32Array(n * n);
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o++) {
      const q = Math.min(Q - 1, (j / k) | 0) * Q + Math.min(Q - 1, (i / k) | 0);
      wide[q] += src[o];
      hits[q]++;
    }
  for (let q = 0; q < Q * Q; q++) wide[q] /= hits[q] || 1;
  for (let pass = 0; pass < passes; pass++) {
    blur(wide, tmp, Q, 1, rows);
    blur(wide, tmp, Q, Q, cols);
  }
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o++) {
      const u = clamp((i + 0.5) / k - 0.5, 0, Q - 1.001),
        w = clamp((j + 0.5) / k - 0.5, 0, Q - 1.001),
        a = (w | 0) * Q + (u | 0),
        fu = u - (u | 0),
        fw = w - (w | 0);
      out[o] = (wide[a] * (1 - fu) + wide[a + 1] * fu) * (1 - fw) + (wide[a + Q] * (1 - fu) + wide[a + Q + 1] * fu) * fw;
    }
  return out;
}

/** Bakes one island's map. Nothing here casts a ray: contact shade is the footprint of whatever stands on the ground,
    spread outward, which is all a soft shadow under a column or a tree needs. */
export function bakeIsle(spec: IsleInput): IsleMap {
  const n = Math.min(224, Math.max(24, Math.ceil((spec.half * 2) / TEXEL))),
    width = spec.half * 2,
    px = width / n,
    x0 = spec.x - spec.half,
    z0 = spec.z - spec.half,
    [g0, gh] = spec.ground,
    height = new Float32Array(n * n).fill(-Infinity),
    near = new Float32Array(n * n),
    over = new Float32Array(n * n),
    glow = new Float32Array(n * n),
    tmp = new Float32Array(Math.max(n, 64)),
    rows = range(n, j => j * n),
    cols = range(n, i => i);
  // the ground is smooth, so its height is read at every other texel and shared with the three beside it
  for (let j = 0; j < n; j += 2)
    for (let i = 0; i < n; i += 2) {
      const y = spec.top(x0 + Math.min(i + 1, n - 0.5) * px, z0 + Math.min(j + 1, n - 0.5) * px),
        o = j * n + i;
      height[o] = y;
      if (i + 1 < n) height[o + 1] = y;
      if (j + 1 < n) {
        height[o + n] = y;
        if (i + 1 < n) height[o + n + 1] = y;
      }
    }
  // footprints: what touches the ground near its foot gives a tight dark ring; anything overhead adds a wide faint one
  for (const s of spec.solids)
    overTriangles(s, px * 0.9, (x, y, z) => {
      const i = Math.floor((x - x0) / px),
        j = Math.floor((z - z0) / px);
      if (i < 0 || j < 0 || i >= n || j >= n) return;
      const o = j * n + i,
        up = y - height[o];
      if (!(up > -2)) return;
      over[o] = 1;
      if (up < 3.4) near[o] = 1;
    });
  for (let pass = 0; pass < 2; pass++) {
    blur(near, tmp, n, 1, rows);
    blur(near, tmp, n, n, cols);
  }
  const loom = spread(over, n, 4, tmp),
    open = new Float32Array(n * n);
  for (let o = 0; o < n * n; o++) {
    near[o] = clamp(near[o] * 0.7 + loom[o] * 1.1, 0, 0.92);
    open[o] = height[o] > -1e8 ? 1 - near[o] : 0;
  }
  const back = spread(open, n, 2, tmp);
  // every rune stroke is a small lamp, as strong as its area
  const R = spec.runes;
  for (let i = 0; i + 8 < R.length; i += 9) {
    const ux = R[i + 3] - R[i],
      uy = R[i + 4] - R[i + 1],
      uz = R[i + 5] - R[i + 2],
      vx = R[i + 6] - R[i],
      vy = R[i + 7] - R[i + 1],
      vz = R[i + 8] - R[i + 2],
      ci = Math.floor(((R[i] + R[i + 3] + R[i + 6]) / 3 - x0) / px),
      cj = Math.floor(((R[i + 2] + R[i + 5] + R[i + 8]) / 3 - z0) / px);
    if (ci < 0 || cj < 0 || ci >= n || cj >= n) continue;
    glow[cj * n + ci] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  if (R.length)
    for (let pass = 0; pass < 4; pass++) {
      blur(glow, tmp, n, 1, rows);
      blur(glow, tmp, n, n, cols);
    }
  const data = new Uint8Array(n * n * 4);
  for (let o = 0; o < n * n; o++) {
    const on = height[o] > -1e8;
    data[o * 4] = (1 - near[o]) * 255;
    data[o * 4 + 1] = on ? 8 + clamp((height[o] - g0) / gh, 0, 1) * 247 : 0;
    data[o * 4 + 2] = clamp(back[o], 0, 1) * 255;
    data[o * 4 + 3] = clamp(Math.sqrt(glow[o] * 0.5), 0, 1) * 255;
  }
  return { n, x0, z0, width, ground: spec.ground, data };
}
/** The canyon floor as one more map, straight from its grid of heights (`n` a side, `width` metres across, centred on x 0 and
    z `midZ`). Hollows are shaded by how far they sit below the ground around them, and alpha holds the glow of the lava. */
export function bakeFloor(bed: ArrayLike<number>, n: number, width: number, midZ: number, lava: number, top: number): IsleMap {
  const cell = width / (n - 1),
    h = Float32Array.from(bed, y => Math.max(y, lava)),
    around = Float32Array.from(h),
    glow = Float32Array.from(bed, y => (y < lava + 0.5 ? 1 : 0)),
    tmp = new Float32Array(n),
    rows = range(n, j => j * n),
    cols = range(n, i => i),
    data = new Uint8Array(n * n * 4);
  for (let pass = 0; pass < 3; pass++) {
    blur(around, tmp, n, 1, rows);
    blur(around, tmp, n, n, cols);
    blur(glow, tmp, n, 1, rows);
    blur(glow, tmp, n, n, cols);
  }
  for (let o = 0; o < n * n; o++) {
    data[o * 4] = (1 - clamp((around[o] - h[o]) / 16, 0, 0.8)) * 255;
    data[o * 4 + 1] = 8 + clamp((h[o] - lava) / (top - lava), 0, 1) * 247;
    data[o * 4 + 3] = Math.sqrt(Math.min(glow[o] * 1.6, 1)) * 255;
  }
  // a texel is centred on each point of the grid
  return { n, x0: -width / 2 - cell / 2, z0: midZ - width / 2 - cell / 2, width: width + cell, ground: [lava, top - lava], data, lava: true };
}
/** Ground height at a spot on a baked island, to the nearest step of its height channel, or -Infinity off the island. */
export function heightAt(m: IsleMap, x: number, z: number) {
  const i = Math.floor(((x - m.x0) / m.width) * m.n),
    j = Math.floor(((z - m.z0) / m.width) * m.n);
  if (i < 0 || j < 0 || i >= m.n || j >= m.n) return -Infinity;
  const g = m.data[(j * m.n + i) * 4 + 1];
  return g ? m.ground[0] + ((g - 8) / 247) * m.ground[1] : -Infinity;
}
/** How open the ground is at a spot on a baked island, 0 to 1: for things that are placed, like grass, not drawn with the
    patina shader. */
export function openAt(m: IsleMap, x: number, z: number) {
  const i = Math.floor(((x - m.x0) / m.width) * m.n),
    j = Math.floor(((z - m.z0) / m.width) * m.n);
  return i < 0 || j < 0 || i >= m.n || j >= m.n ? 1 : m.data[(j * m.n + i) * 4] / 255;
}

/** Every island's map in one square texture, and where each one went: `rects[i]` is the corner and the side of island i's
    map, as fractions of the texture. */
export function packIsles(maps: readonly IsleMap[]) {
  const order = maps.map((_, i) => i).sort((a, b) => maps[b].n - maps[a].n),
    place = new Array<[number, number]>(maps.length);
  let size = 256;
  for (; ; size += 128) {
    let x = 0,
      y = 0,
      row = 0,
      fits = true;
    for (const i of order) {
      const n = maps[i].n;
      if (x + n > size) {
        x = 0;
        y += row;
        row = 0;
      }
      if (y + n > size) {
        fits = false;
        break;
      }
      place[i] = [x, y];
      x += n;
      row = Math.max(row, n);
    }
    if (fits) break;
  }
  // empty space reads as open ground with no island under it
  const data = new Uint8Array(size * size * 4);
  for (let o = 0; o < data.length; o += 4) data[o] = 255;
  maps.forEach((m, i) => {
    const [px, py] = place[i];
    for (let j = 0; j < m.n; j++) data.set(m.data.subarray(j * m.n * 4, (j + 1) * m.n * 4), ((py + j) * size + px) * 4);
  });
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, rects: maps.map((m, i) => [place[i][0] / size, place[i][1] / size, m.n / size] as const) };
}
