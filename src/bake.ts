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
import { carver } from './carver';
import { clamp } from './config';
import { Voxels, bakeEdges, carving, shrunk, whole } from './voxels';
import type { Raw, Small } from './voxels';

export { Voxels, bakeEdges };

/** Carving that waits its turn. While it is `open`, `carveGeometry` only leaves the work here, and `aside` says that some may be done elsewhere: see making.ts. */
export const bench: { open: boolean; aside: boolean; readonly jobs: Generator<void, void, void>[] } = { open: false, aside: false, jobs: [] };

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
/** The raw shape, for `carving`. */
const raw = (g: THREE.BufferGeometry, edge: number, fine: number, same: number): Raw => {
  const { position, normal, color } = g.attributes,
    gold = g.userData.gold as Float32Array | undefined;
  return { pos: position.array as Float32Array, normal: normal.array as Float32Array, color: color.array as Float32Array, gold: gold ?? null, edge, fine, same };
};
/** Gives a shape what `carving` came to. Our own copy of it all goes once the graphics card has one, so nothing can read the shape after it has been drawn. */
function dress(g: THREE.BufferGeometry, { faces, paint, looks }: Small) {
  const own = (a: Int8Array | Uint8Array | Int16Array, wide: number, names: readonly string[]) => {
    const held = new THREE.InterleavedBuffer(a, wide).onUpload(drop);
    names.forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(held, 3, i * 3, true)));
  };
  own(faces, 4, ['normal']);
  own(paint, 4, ['color']);
  own(looks, 6, ['aLook', 'aEdge']);
  g.deleteAttribute('uv');
  delete g.userData.gold;
  (g.attributes.position as THREE.BufferAttribute).onUpload(drop);
}
function drop(this: { array: ArrayLike<number> }) {
  this.array = new Float32Array(0);
}
/** The same as `carveSmall` for what is so large that no part of it shades another: only its edges and its gold. */
export function edgeSmall(g: THREE.BufferGeometry, edge: number) {
  const { pos, normal, color, gold } = raw(g, edge, 0, 0);
  dress(g, shrunk(pos, normal, color, null, gold, bakeEdges(pos, edge)));
  return g;
}
/** `carveGeometry` for what fabric.ts draws, of which there is a whole world: it takes less than half the memory, and where the game may go on meanwhile
    it is worked out on the side. */
export function carveSmall<T extends THREE.BufferGeometry>(g: T, edge: number, fine = 34, same = 2): T {
  const it = raw(g, edge, fine, same),
    here = function* (): Generator<void, void, void> {
      dress(g, yield* carving(it));
    };
  if (bench.aside && carver.take(it, made => dress(g, made), () => void bench.jobs.push(here()))) return g;
  if (bench.open) bench.jobs.push(here());
  else whole(here());
  return g;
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
