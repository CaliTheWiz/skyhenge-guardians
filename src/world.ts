/* SKYHENGE GUARDIANS / world.ts
   The archipelago and everything ambient in it, plus the pre-allocated effect pools. */
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG, CHASSIS_CONFIGS, GATE, PALETTE, TAU, clamp, damp, fbm, hash2, lerp, heatAt, noise2, rand, seeded, smooth, wrapAngle, len } from './config';
import {
  DEEP,
  GUST,
  HEAT,
  RISE,
  ECL,
  GL_NOISE,
  GL_DEEP,
  GL_SKY,
  MURK,
  SUN,
  SURFACE,
  TIME,
  billowMaterial,
  cloudSeaMaterial,
  lensFade,
  draftMaterial,
  skyMaterial,
} from './textures';
import { FUME, FUMES } from './fumes';
import { flashMaterial, shardMaterial, shardShape, shockMaterial, smokeMaterial, splinter } from './embers';
import { lavaMaterial } from './lava';
import { Leaves, leafSheet, leafy, sprayAt } from './leaves';
import { GILT } from './hulls';
import { CRISP, crisp, roundOut, soften } from './smooth';
import { boulder, stack } from './stones';
import type { Soup } from './smooth';
import { Falls, Plumes } from './elements';
import { pool, waterSprings } from './springs';
import { GL_SEEP_BY, SAND, SEEPED, bareAt, drained, drift, drifts, seepOn, seepSpot, seeping } from './seep';
import type { Plume } from './elements';
import type { Turn } from './dawn';
import { Peak } from './peak';
import { Volcano, torn } from './volcano';
import { Fizz, Vents, wisps } from './vents';
import { Curtain, banks, sill } from './edges';
import { BANKS } from './planet';
import type { Afar } from './afar';
import type { Planet } from './planet';
import { Cave } from './cave';
import { Warren } from './warren';
import { MOUTHS } from './burrow';
import { carved, inscribe, over, sides } from './runes';
import * as CUT from './carvings';
import { buildMoorings, moorage, paved } from './moorings';
import type { Realm } from './lands';
import type { Sandhenge } from './sand';
import { Voxels, bakeFloor, bakeIsle, carveGeometry, dressGeometry, heightAt, openAt, packIsles } from './bake';
import type { IsleMap } from './bake';
import { CARVED, PATINA, lightIsles, lightNear, patinaMaterial } from './patina';
import { BARRELS, CANYON, CLEARINGS, CRACK, CRYSTALS, DRAFT, FLEET, FORGE, GONE, HUSHED, ISLANDS, ISLETS, LAIRS, LAPS, LAWNS, LINKS, MOUTH, PORCH, PORTALS, PRIMER, RIM_ROCK, ROOSTS, RUNS, SHELLS, SPANS, START_Z, SUN_GATE, TURRETS, VENTS, WOOD, moored, onLap, riverA, riverB, seedOf, shoreAt } from './layout';
import type {
  BatchOptions,
  Bolt,
  ChassisConfig,
  Collider,
  Draft,
  EnergyRing,
  Hoop,
  Island,
  LaserGate,
  Part,
  ParticlePool,
  PoolableEntity,
  PropOptions,
  RGB,
  Random,
  ScenerySlot,
  Section,
  Soul,
  Target,
  Tree,
  Waterfall,
} from './types';
import { clear, patches, sees, shades, tiles } from './sight';
import { Fire } from './salvo';
import type { Ribbons } from './salvo';
import type { Deep } from './deep';
import type { Wood } from './wood';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { GameManager } from './main';

/* ---------- scratch objects, reused so the frame loop allocates nothing ---------- */
export const _v1 = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _v4 = new THREE.Vector3(),
  _v5 = new THREE.Vector3();
export const _q1 = new THREE.Quaternion(),
  _q2 = new THREE.Quaternion(),
  _m1 = new THREE.Matrix4(),
  _e1 = new THREE.Euler();
export const UP = new THREE.Vector3(0, 1, 0);
/** Integrates angular velocity into a quaternion without allocating. */
export const spinQuat = (q: THREE.Quaternion, wx: number, wy: number, wz: number, dt: number) => {
  const hx = wx * dt * 0.5,
    hy = wy * dt * 0.5,
    hz = wz * dt * 0.5,
    { x, y, z, w } = q;
  return q
    .set(x + hx * w + hy * z - hz * y, y + hy * w + hz * x - hx * z, z + hz * w + hx * y - hy * x, w - hx * x - hy * y - hz * z)
    .normalize();
};

/* =====================================================================
   GEOMETRY TOOLKIT
   ===================================================================== */
export const _c1 = new THREE.Color(),
  _c2 = new THREE.Color();
/** Box-projects UVs triangle by triangle along the dominant axis, so tiling maps never stretch down a wall. */
export function planarUV(g: THREE.BufferGeometry, scale: number, along = false) {
  const p = g.attributes.position.array,
    uv = new Float32Array((p.length / 3) * 2),
    a = _v1,
    b = _v2;
  for (let i = 0, o = 0; i < p.length; i += 9, o += 6) {
    a.set(p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]);
    b.set(p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]);
    a.cross(b);
    const x = Math.abs(a.x),
      y = Math.abs(a.y),
      z = Math.abs(a.z),
      side = x > y && x > z,
      U = side ? (along ? 1 : 2) : 0,
      V = (y >= x && y >= z) || (side && along) ? 2 : 1;
    for (let k = 0; k < 3; k++) {
      uv[o + k * 2] = p[i + k * 3 + U] * scale;
      uv[o + k * 2 + 1] = p[i + k * 3 + V] * scale;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** Collects many small primitives into one vertex-coloured mesh. Light runs smoothly over it, but for its steep edges (smooth.ts). */
export class GeoBatch {
  pos: number[];
  col: number[];
  rng: Random;
  scale: number;
  /** Set for meshes drawn with the patina shader: shade and moss then come from the bake, not from these vertex colours,
      and `gold` records which corners are gold. Random numbers are still drawn exactly as before, so the map doesn't shift. */
  patina = false;
  gold: number[] = [];
  /** How steep an edge must be to stay crisp, in degrees, for what is added from now on. */
  crisp = CRISP;
  /** Rounds the outline as well as the light: how far an edge must bow out to be split, as a part of its length, or 0 to leave
      the outline alone. Not for ground, which has to stay where ships and shots expect it. */
  round = 0;
  /** Which surface of hulls.ts what is added from now on wears, for meshes drawn with one, or -1 for none. Gold wears `gilt`. */
  hide = -1;
  private readonly hides: number[] = [];
  /** Lays the pattern along the ship on its flanks as well as on its back. */
  along = false;
  /** Whether light falls on it. What only glows needs no smoothing, and there are thousands of runes. */
  lit = true;
  private readonly cut: number[] = [];

  constructor(rng: Random | null, scale = SURFACE.stone.scale) {
    this.pos = [];
    this.col = [];
    this.rng = rng || Math.random;
    this.scale = scale;
  }
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, gold = 0) {
    this.pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) this.col.push(color.r, color.g, color.b);
    if (this.patina) this.gold.push(gold, gold, gold);
    this.cut.push(crisp(this.crisp));
    if (this.hide >= 0) this.wears(gold);
  }
  add(
    geo: THREE.BufferGeometry,
    mat: THREE.Matrix4 | null,
    color: THREE.ColorRepresentation,
    { rough = 0, ao = 0, jitter = 0.07, moss = 0, gold = 0, sharp = this.crisp }: BatchOptions = {},
  ) {
    if (this.patina) ao = 0;
    const cut = crisp(sharp);
    const g = geo.index ? geo.toNonIndexed() : geo,
      p = g.attributes.position;
    g.computeBoundingBox();
    const size = g.boundingBox ?? new THREE.Box3(),
      y0 = size.min.y,
      yh = Math.max(size.max.y - y0, 1e-4);
    const V = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      K = [0, 0, 0];
    const base = new THREE.Color(color),
      mossC = new THREE.Color(0x8d8a3f),
      n = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = V[k].fromBufferAttribute(p, i + k);
        K[k] = 1 - ao * (1 - clamp((v.y - y0) / yh, 0, 1));
        if (mat) v.applyMatrix4(mat);
        if (rough) {
          // same point -> same offset, so no cracks
          const a = Math.round(v.x * 40),
            b = Math.round(v.y * 40),
            c = Math.round(v.z * 40);
          v.x += (hash2(a + c * 1.7, b) - 0.5) * rough;
          v.y += (hash2(b + a, c) - 0.5) * rough;
          v.z += (hash2(c, a + b * 2.3) - 0.5) * rough;
        }
      }
      n.crossVectors(_v1.subVectors(V[1], V[0]), _v2.subVectors(V[2], V[0])).normalize();
      const t = 1 + (this.rng() - 0.5) * 2 * jitter;
      _c1.copy(base);
      if (moss && n.y > 0.55) {
        const m = moss * (0.5 + this.rng() * 0.5);
        if (!this.patina) _c1.lerp(mossC, m);
      }
      for (let k = 0; k < 3; k++) {
        this.pos.push(V[k].x, V[k].y, V[k].z);
        this.col.push(_c1.r * t * K[k], _c1.g * t * K[k], _c1.b * t * K[k]);
      }
      if (this.patina) this.gold.push(gold, gold, gold);
      this.cut.push(cut);
      if (this.hide >= 0) this.wears(gold);
    }
    return this;
  }
  private wears(gold: number) {
    const n = gold ? GILT : this.hide;
    this.hides.push(n, n, n);
  }
  build(wire?: boolean) {
    const g = new THREE.BufferGeometry(),
      pos = new Float32Array(this.pos),
      col = new Float32Array(this.col),
      rest = [{ data: col, size: 3 }];
    if (wire) {
      const b = new Float32Array(pos.length);
      for (let i = 0; i < b.length; i += 9) b[i] = b[i + 4] = b[i + 8] = 1;
      rest.push({ data: b, size: 3 });
    }
    if (this.hides.length) rest.push({ data: new Float32Array(this.hides), size: 1 });
    if (this.patina) rest.push({ data: new Float32Array(this.gold), size: 1 });
    let soup: Soup = { pos, normal: this.lit ? soften(pos, this.cut, col) : new Float32Array(pos.length), rest };
    if (this.round) soup = roundOut(soup, this.round);
    g.setAttribute('position', new THREE.BufferAttribute(soup.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(soup.normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(soup.rest[0].data, 3));
    if (wire) g.setAttribute('aBary', new THREE.BufferAttribute(soup.rest[1].data, 3));
    if (this.hides.length) g.setAttribute('aHide', new THREE.BufferAttribute(soup.rest[wire ? 2 : 1].data, 1));
    planarUV(g, this.scale, this.along);
    g.computeBoundingSphere();
    if (this.patina) g.userData.gold = soup.rest[soup.rest.length - 1].data;
    this.pos.length = this.col.length = this.gold.length = this.cut.length = this.hides.length = 0;
    return g;
  }
}
/** Welds geometries that share a material into one, each with its own placement, so they cost one draw. */
export function weld(parts: readonly Part[], names = ['position', 'normal']) {
  const g = new THREE.BufferGeometry(),
    flat = parts.map(([geo, at]) => {
      const q = geo.index ? geo.toNonIndexed() : geo.clone();
      if (at) q.applyMatrix4(at);
      return q;
    });
  for (const k of names) {
    const size = flat[0].attributes[k].itemSize,
      a = new Float32Array(flat.reduce((s, q) => s + q.attributes[k].count, 0) * size);
    let o = 0;
    for (const q of flat) {
      a.set(q.attributes[k].array, o);
      o += q.attributes[k].array.length;
    }
    g.setAttribute(k, new THREE.BufferAttribute(a, size));
  }
  return g;
}

/* =====================================================================
   BATCHING
   ===================================================================== */
/** Says which island a piece of scenery stands on (-1 for none), so the patina shader reads that island's baked map. */
export const isleOf = (g: THREE.BufferGeometry, i: number) =>
  g.setAttribute('aIsle', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1));
/** Whether home has put away what does not belong there. */
const HUSH = { on: false };
/** Fixed scenery sharing one material: a single multi-draw that still skips whatever is off screen. */
export function staticBatch(scene: THREE.Scene, geos: THREE.BufferGeometry[], mat: THREE.Material, shadow: boolean) {
  const m = new THREE.BatchedMesh(
    geos.length,
    geos.reduce((s, g) => s + g.attributes.position.count, 0),
    0,
    mat,
  );
  const reach = geos.map(g => {
    m.setMatrixAt(m.addInstance(m.addGeometry(g)), _m1.identity());
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    return { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2, r: len(max.x - min.x, max.z - min.z) / 2, lo: min.y, hi: max.y };
  });
  m.castShadow = m.receiveShadow = !!shadow;
  m.frustumCulled = false; // pieces are culled one by one inside the batch
  const own = { draw: m.onBeforeRender, shade: m.onBeforeShadow };
  // whatever the clouds shut off is skipped in the picture, but still throws its shadow
  m.onBeforeShadow = function (...a) {
    reach.forEach((q, i) => m.setVisibleAt(i, true));
    own.shade.apply(m, a);
  };
  m.onBeforeRender = function (...a) {
    reach.forEach((q, i) => m.setVisibleAt(i, clear(q.x, q.z, q.r, q.lo, q.hi)));
    own.draw.apply(m, a);
  };
  scene.add(m);
  return m;
}
/** The part of a piece of scenery that is over a height. */
const above = (g: THREE.BufferGeometry, y0: number) => hew(g, (_x, y) => +(y > y0)).reduce((best, q) => (q.attributes.position.getY(0) + q.attributes.position.getY(1) + q.attributes.position.getY(2) > y0 * 3 ? q : best));
/** Cuts a piece of scenery up by which block the middle of each face is in. */
function hew(g: THREE.BufferGeometry, block: (x: number, y: number, z: number) => number | string) {
  const cells = new Map<number | string, number[]>(),
    { count, array: p } = g.attributes.position;
  for (let i = 0; i < count; i += 3) {
    const q = i * 3,
      key = block((p[q] + p[q + 3] + p[q + 6]) / 3, (p[q + 1] + p[q + 4] + p[q + 7]) / 3, (p[q + 2] + p[q + 5] + p[q + 8]) / 3),
      list = cells.get(key);
    if (list) list.push(i);
    else cells.set(key, [i]);
  }
  return [...cells.values()].map(list => {
    const piece = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(g.attributes)) {
      const w = a.itemSize * 3,
        from = a.array,
        to = new (from.constructor as Float32ArrayConstructor)(list.length * w);
      list.forEach((i, j) => {
        for (let k = 0; k < w; k++) to[j * w + k] = from[i * a.itemSize + k];
      });
      piece.setAttribute(k, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
    }
    return piece;
  });
}
/** Cuts big pieces of scenery into blocks, so that the ones out of the picture can be skipped. */
function quarry(geos: readonly THREE.BufferGeometry[], side: number) {
  return geos.flatMap(g => {
    g.computeBoundingSphere();
    const n = g.attributes.position.count;
    if (g.index || n < 1800 || g.boundingSphere!.radius < side * 0.75) return [g];
    return hew(g, (x, _y, z) => Math.floor(x / side) + ',' + Math.floor(z / side));
  });
}
/** Sends only the part of a list that is in use to the graphics chip. */
const fresh = (a: THREE.InstancedBufferAttribute, n: number) => {
  a.clearUpdateRanges();
  a.addUpdateRange(0, n * a.itemSize);
  a.needsUpdate = true;
};
/** Whether a material's shader leaves the shape it is given where it is. */
const holds = (m: THREE.Material) => !!m.userData.holds || (m instanceof THREE.MeshBasicMaterial && m.onBeforeCompile === THREE.Material.prototype.onBeforeCompile);
/** One prop: moves like any Object3D, plus a colour and the shader values its batch uploads. */
export class Prop extends THREE.Object3D {
  tint: THREE.Color;
  data: Record<string, Float32Array>;

  constructor(sizes: Record<string, number>) {
    super();
    this.tint = new THREE.Color();
    this.data = {};
    for (const k in sizes) this.data[k] = new Float32Array(sizes[k]);
  }
}
/** Moving props sharing one shape and material. Each prop is a plain Object3D the game moves as usual;
    sync() copies the visible ones into a single instanced draw. `tint` and `data` carry per-prop shader values. */
export class PropBatch {
  nodes: Prop[];
  sizes: Record<string, number>;
  data: [string, THREE.InstancedBufferAttribute, number][];
  mesh: THREE.InstancedMesh;
  /** The shape's own reach, for batches whose shader leaves it where it is. Only those can be skipped when out of sight. */
  private readonly ball: THREE.Sphere | null = null;
  private readonly aside: Prop[] = [];
  private seen = 0;
  private all = 0;

  static readonly all = new Set<PropBatch>();
  constructor(
    scene: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    max: number,
    { shadow = false, order = 0, tint = false, data = {}, still = holds(mat), own = false }: PropOptions = {},
  ) {
    this.nodes = [];
    this.sizes = data;
    this.data = [];
    const keys = Object.keys(data),
      g = keys.length && !own ? geo.clone() : geo;
    for (const k of keys) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * data[k]), data[k]).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      this.data.push([k, a, data[k]]);
    }
    const m = (this.mesh = new THREE.InstancedMesh(g, mat, max));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (tint) tintsOf(m).setUsage(THREE.DynamicDrawUsage);
    m.castShadow = m.receiveShadow = shadow;
    m.frustumCulled = false;
    m.renderOrder = order;
    if (still) {
      g.computeBoundingSphere();
      this.ball = g.boundingSphere;
    }
    // props in the picture come first in the list, then those that only throw a shadow into it
    m.onBeforeShadow = () => void (m.count = this.all);
    m.onBeforeRender = () => void (m.count = this.seen);
    scene.add(m);
    PropBatch.all.add(this);
  }
  /** Adds a prop, optionally under a parent it should follow. */
  add(parent: THREE.Object3D | null = null) {
    const n = new Prop(this.sizes);
    if (parent) parent.add(n);
    this.nodes.push(n);
    return n;
  }
  sync() {
    const m = this.mesh,
      ball = this.ball;
    let n = 0;
    this.aside.length = 0;
    for (const o of this.nodes) {
      let up: THREE.Object3D | null = o;
      while (up && up.visible) up = up.parent;
      if (up) continue; // it or something it hangs from is hidden
      o.updateWorldMatrix(true, false);
      if (ball) {
        const r = ball.radius * o.matrixWorld.getMaxScaleOnAxis();
        _v1.copy(ball.center).applyMatrix4(o.matrixWorld);
        if (!sees(_v1, r)) {
          if (m.castShadow && shades(_v1, r)) this.aside.push(o);
          continue;
        }
      }
      this.put(o, n++);
    }
    this.seen = n;
    for (const o of this.aside) this.put(o, n++);
    this.all = n;
    m.visible = n > 0;
    if (!n) return;
    m.count = n;
    fresh(m.instanceMatrix, n);
    if (m.instanceColor) fresh(m.instanceColor, n);
    for (const [, a] of this.data) fresh(a, n);
  }
  private put(o: Prop, n: number) {
    const m = this.mesh;
    o.matrixWorld.toArray(m.instanceMatrix.array, n * 16);
    if (m.instanceColor) o.tint.toArray(m.instanceColor.array, n * 3);
    for (const [k, a, size] of this.data) a.array.set(o.data[k], n * size);
  }
  /** Readies one copy whether or not it can be seen, so that its first real appearance costs nothing. */
  prime() {
    this.mesh.count = this.seen = this.all = 1;
  }
  static syncAll() {
    for (const b of PropBatch.all) b.sync();
  }
}

/** Frees everything a scene object holds on the GPU: geometry, materials, every texture they reference
    (procedural CanvasTextures included), instance buffers and shadow maps. Safe on shared resources, since disposing twice does nothing. */
export function disposeObject(obj: THREE.Object3D): void {
  const texture = (v: unknown) => {
      if (v instanceof THREE.Texture) v.dispose();
    },
    material = (m: THREE.Material) => {
      for (const v of Object.values(m)) texture(v);
      if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) texture(u.value);
      m.dispose();
    };
  obj.traverse(o => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) material(m);
    }
    if (o instanceof THREE.InstancedMesh || o instanceof THREE.BatchedMesh || o instanceof THREE.Light) o.dispose();
  });
  obj.removeFromParent();
  obj.clear();
}

/** Per-instance colours of a mesh, created white on first use. */
export function tintsOf(m: THREE.InstancedMesh): THREE.InstancedBufferAttribute {
  return (m.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3));
}
/** Fixed set of reusable objects. claim() hands out slots in turn, so the oldest is recycled when all are busy. */
export class ObjectPool<T extends PoolableEntity> {
  readonly items: readonly T[];
  private head = 0;
  constructor(
    readonly size: number,
    make: () => T,
  ) {
    this.items = Array.from({ length: size }, make);
  }
  /** Slot that the next claim() will use. */
  get next() {
    return this.head;
  }
  claim(): T {
    const it = this.items[this.head];
    this.head = (this.head + 1) % this.size;
    return it;
  }
  clear(): void {
    for (const it of this.items) it.life = 0;
  }
}

export const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(sx, sy, sz),
  );
/** Moves the numbers the map is dealt from on by `n`, for something that used to take as many: everything after it would stand somewhere else. */
const dealt = (rng: Random, n: number) => {
  while (n-- > 0) rng();
};
/** Adds to a batch without taking any of the numbers the map is dealt from. */
const apart = (b: GeoBatch, put: () => void) => {
  const was = b.rng;
  b.rng = seeded(b.pos.length);
  put();
  b.rng = was;
};
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (t: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(t, b, h, n);
/** Skins cross-sections {z,w,h,y,p,drop} into a closed hull; p is the superellipse exponent. The sections may run either way
    along z, and `mat` may mirror them: the outside is always the side that shows. */
export function loft(
  batch: GeoBatch,
  sections: readonly Section[],
  n: number,
  colour: (c: THREE.Color, i: number, j: number) => void,
  mat?: THREE.Matrix4,
) {
  const rings = sections.map(s =>
    Array.from({ length: n }, (_, j) => {
      const a = ((j + 0.5) / n) * TAU,
        c = Math.cos(a),
        k = Math.sin(a),
        e = 2 / (s.p || 2);
      const v = new THREE.Vector3(
        (s.x || 0) + s.w * Math.sign(c) * Math.abs(c) ** e,
        (s.y || 0) + s.h * (k < 0 ? s.drop || 1 : 1) * Math.sign(k) * Math.abs(k) ** e,
        s.z,
      );
      return mat ? v.applyMatrix4(mat) : v;
    }),
  );
  const c = new THREE.Color(),
    back = sections[sections.length - 1].z < sections[0].z !== (mat ? mat.determinant() < 0 : false),
    tri = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => (back ? batch.tri(p, r, q, c) : batch.tri(p, q, r, c));
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const a = rings[i][j],
        b = rings[i][(j + 1) % n],
        q = rings[i + 1][(j + 1) % n],
        d = rings[i + 1][j];
      colour(c, i, j);
      tri(a, b, d);
      tri(b, q, d);
    }
  for (const flip of [true, false]) {
    const ring = flip ? rings[0] : rings[rings.length - 1];
    const m = ring.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / n);
    colour(c, flip ? 0 : rings.length - 2, 0);
    for (let j = 0; j < n; j++) {
      const a = ring[j],
        b = ring[(j + 1) % n];
      if (flip) tri(m, b, a);
      else tri(m, a, b);
    }
  }
}

/* =====================================================================
   WORLD BUILDER
   ===================================================================== */
export const STONE = [0xe3cdab, 0xd9bf9c, 0xcdb394, 0xead8ba];
/** The canyon floor is one square height map: samples per side, metres across, and the depths it plays between. */
const FLOOR = { n: 137, size: 1040, bed: -116, river: -137, rim: -46 };
/** How far out the volcano's side is, for what hangs in the air beside it. */
const FLANK = 116;

/** The Sun Gate as something to fly into. */
const ARCH: readonly Hoop[] = [{ x: SUN_GATE.x, y: SUN_GATE.y, z: SUN_GATE.z, nx: 0, nz: 1, size: 1 }];
export class WorldBuilder {
  scene: THREE.Scene;
  rng: () => number;
  colliders: Collider[];
  trees: Tree[];
  falls: Waterfall[];
  /** Where the waterfalls land on the clouds. */
  private readonly feet: THREE.Vector2[] = [];
  water!: Falls;
  plumes!: Plumes;
  private curtain!: Curtain;
  /** The heaps of cloud that only show from one side of the cloud layer. */
  private readonly rimmed: { mesh: THREE.Object3D; bank: boolean; x: number; z: number; r: number; lo: number; hi: number }[] = [];
  /** The shape of the volcano in the middle, and the volcano itself with the vent up through it. */
  readonly peak = new Peak();
  airways: Volcano | null = null;
  /** The five vents round it. */
  chimneys: Vents | null = null;
  /** How strong the wind over them looks. */
  readonly draftU = { value: 1 };
  /** How far up it reaches, as a share of the whole. Not the same as how bright it is: at home it is faint, but as tall. */
  readonly draftTip = { value: 1 };
  /** What home is the top of, seen past the edge of the clouds. */
  planet!: Planet;
  /** Starhenge's world in the sky. */
  afar!: Afar;
  /** The part of the cloud sea that is all beyond that edge. */
  private readonly outer: THREE.Mesh[] = [];
  /** The lava tunnel a first flight comes out of. Nothing while the map is laid out, like the vents. */
  cave: Cave | null = null;
  /** The tunnels under the canyon's lava, which are only there at home. */
  warren: Warren | null = null;
  /** The desert, once it has been made. */
  dunes: Sandhenge | null = null;
  /** Any other world that answers for itself what is solid there (`Realm`), while a ship is in it. */
  realm: Realm | null = null;
  /** The fox's wood, once somebody has been there. While it is `on` it is all the world there is. */
  wood: Wood | null = null;
  /** Space, once somebody has been there. While it is `on`, it too is all there is. */
  deep: Deep | null = null;
  /** The part of the canyon's rock that fills the tunnel's mouth while nobody is in it, as corners and colours. */
  readonly doorway: { pos: number[]; col: number[] } = { pos: [], col: [] };
  /** Everything drawn that belongs to the world above and the canyon. */
  readonly outside: THREE.Object3D[] = [];
  rings: EnergyRing[];
  /** Spots to leave clear: x, z, radius, and the height of the surface they are on. */
  keepouts: [number, number, number, number][];
  readonly islands: Island[];
  /** The ones that are there (see GONE). */
  private land: readonly Island[] = [];
  /** Sand has drifted over the ground of the islands that have any (seep.ts). Not until the map is laid out, which goes by the ground under it. */
  private drifted = false;
  /** The island that was dealt where the one with the ships is now, and that one, which only takes its place once the map is laid out: everything else on it goes
      by the old one, and would move. */
  private dealt: Island | null = null;
  private fleet!: { readonly isl: Island; readonly hits: Collider[]; readonly trees: Tree[] };
  /** What stood on the islands that are not there. */
  private readonly loose = new Set<Collider | Tree>();
  readonly drafts: Draft[];
  /** What is seen of the wind over the vents. */
  private winds!: { readonly tubes: THREE.InstancedMesh; readonly fizz: Fizz };
  /** Where the Dragon lands and climbs. */
  readonly roosts: Collider[] = [];
  /** The heaps of cloud a ship can reach: x, y, z, half their width and half their height. */
  private readonly heaps: [x: number, y: number, z: number, wide: number, tall: number][] = [];
  /** Openings in the cloud layer: x, z, radius. */
  readonly wells: THREE.Vector3[];
  private readonly wellR: number[];
  /** 0 while the clouds are sealed, 1 once they have torn open. */
  open = 1;
  opening = 1;
  /** Set to 1 when something huge falls through the clouds: tears a hole that stays open. */
  tear = 0;
  /** Straight corridors along the canyon's rivers: x, z, bearing, and the floor level inside. Nothing is built in them. */
  readonly lanes: [x: number, z: number, yaw: number, level: number][] = [];
  readonly bed = new Float32Array(FLOOR.n * FLOOR.n);
  /** The island being built, so the ruin kit knows which surface it stands on. Null means the canyon floor. */
  private on: Island | null = null;
  turfMat: THREE.MeshStandardMaterial;
  cliffMat: THREE.MeshStandardMaterial;
  leafMat: THREE.MeshStandardMaterial;
  glyphMat: THREE.MeshBasicMaterial;
  ruinMat: THREE.MeshStandardMaterial;
  still: Record<ScenerySlot, THREE.BufferGeometry[]>;
  /** Each island's baked light, in the order of `islands`, and all of them packed into one texture. */
  readonly maps: IsleMap[] = [];
  lightMap!: THREE.Texture;
  /** Milliseconds the baking took, for the loading-time check. */
  bakeMs = 0;
  /** What every patina material shares. Here so the look test can switch one layer off and show what it adds. */
  readonly patina = PATINA;
  skyMat!: THREE.ShaderMaterial;
  dome!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  envTargets!: THREE.WebGLRenderTarget[];
  env!: THREE.CubeTexture<unknown>[];
  sun!: THREE.DirectionalLight;
  hemi!: THREE.HemisphereLight;
  rim!: THREE.DirectionalLight;
  sunQ!: THREE.Quaternion;
  sunQi!: THREE.Quaternion;
  gate!: { x: number; y: number; z: number };
  gates!: LaserGate[];
  ringStones!: PropBatch;
  /** Grass and banners, in patches. */
  private readonly lawns: THREE.InstancedMesh[] = [];
  private flock!: THREE.Object3D;
  grassU!: { uSk: { value: THREE.Vector4 }; uWave: { value: THREE.Vector4 } };
  dustU!: { uTime: { value: number }; uRise: { value: number }; uDeep: { value: number }; uEcl: { value: number }; uCam: { value: THREE.Vector3 }; uVel: { value: THREE.Vector3 } };

  readonly fog = new THREE.FogExp2(0x000000, 0.002);
  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const before = scene.children.length;
    this.rng = seeded(20417);
    this.colliders = [];
    this.trees = [];
    this.falls = [];
    this.rings = [];
    this.keepouts = [];
    this.islands = ISLANDS.map(([x, z, R, base, rise, depth, kind, hole], i) => {
      const seed = seedOf(i),
        rim = Float32Array.from({ length: 257 }, (_, k) => shoreAt(i, (k / 256) * TAU));
      return { x, z, R, base, rise, depth, kind, hole, seed, reach: Math.max(...rim) ** 2, rim, seep: seepOn(i) };
    });
    this.land = this.islands;
    this.planLanes();
    this.carve();
    this.drafts = [{ x: DRAFT.x, z: DRAFT.z, r: DRAFT.r, y0: -4, y1: DRAFT.top }, ...VENTS.map(([x, z, r, y1]) => ({ x, z, r, y0: Math.max(this.floor(x, z), CFG.lavaY) - 1, y1 }))];
    // the clouds are open inside the volcano and over the other vents, and nowhere else
    this.wells = [new THREE.Vector3(DRAFT.x, DRAFT.z, DRAFT.r + 6.5), ...VENTS.map(([x, z]) => new THREE.Vector3(x, z, 27))];
    this.wellR = this.wells.map(w => w.z);
    this.wells.push(new THREE.Vector3(-225, -168, -60)); // where the Void Titan falls through
    this.sky();
    this.lights();
    this.planRings();
    for (const [x, z, , roam, under, fly] of CRYSTALS) if (fly === undefined) this.keep(x, z, roam + 9, under);
    for (const [x, z, r] of [[DRAFT.x, DRAFT.z, 24] as const, ...CLEARINGS]) for (const isl of this.islands) this.keep(x, z, r, isl.base + 30);
    for (const [x, z, r] of VENTS) this.keep(x, z, r + 5, -90);
    for (const [x, z, under] of TURRETS) this.keep(x, z, 4, under);
    for (const [x, z, under] of BARRELS) this.keep(x, z, 6, under);
    for (const [x, z, under] of SHELLS) this.keep(x, z, 5, under);
    this.planHazards();
    this.planFalls();
    this.gates = this.gates.filter((_, i) => i === 1 || i === 2); // two are something to meet; the streams were laid out round four
    for (const [x, z, r] of [
      [0, 180, 15],
      [0, 146, 10],
      [0, 38, 16],
      [0, -72, 20],
    ])
      this.keep(x, z, r, 40);
    // every island and the canyon wear the same patina materials: three compiled shaders between them
    const ground = { dirt: 0.55, bare: true },
      crag = { ...ground, tone: [0.62, 1.3] as [number, number], grain: { of: 'rock', span: 26, deep: 1.5 } as const },
      lawn = { ...ground, tone: [0.6, 1.3] as [number, number], grain: { of: 'sward', span: 17, deep: 0.8 } as const };
    this.turfMat = patinaMaterial('turf', {}, lawn, seeping, 'still');
    this.turfMat.userData.holds = true; // it only paints
    this.cliffMat = patinaMaterial('cliff', {}, crag, torn, 'still-torn');
    this.cliffMat.userData.holds = true; // it only adds light
    this.leafMat = patinaMaterial('turf', { map: leafSheet(), alphaTest: 0.38, side: THREE.DoubleSide, bumpScale: 0 }, { dirt: 0.2, bare: true, tone: [0.92, 1.06] }, sh => (leafy(sh), drained(sh)), 'leaf');
    this.leafMat.userData.holds = true; // it only cuts holes
    this.glyphMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 2.1, 1.85) });
    this.leafMat.name = 'leaf';
    this.ruinMat = patinaMaterial('stone', {}, { wear: 1, moss: 1, dirt: 1 }, lensFade, 'fade'); // ruins dissolve when they get between the lens and the skiff
    this.still = { turf: [], cliff: [], ruin: [], leaf: [], glyph: [] }; // finished scenery, waiting to be batched by material
    this.islands.forEach((isl, i) => {
      this.on = isl;
      const from = { turf: this.still.turf.length, cliff: this.still.cliff.length, ruin: this.still.ruin.length, leaf: this.still.leaf.length, glyph: this.still.glyph.length };
      this.terrain(isl);
      this.ruins(isl, i);
      this.strew(isl);
      if (i === FLEET.isle) {
        this.maps.push(this.moor(isl, from));
        return;
      }
      // How many numbers the first island takes hangs on every crooked stone of it. The rest of the map is dealt from a fixed place
      // on, so that changing the middle (its crater, its kerb) moves nothing anywhere else.
      if (!i) this.rng = seeded(20417 + 15207 * 0x6d2b79f5);
      const t0 = performance.now();
      this.maps.push(this.bakeIsland(isl, i, from));
      this.bakeMs += performance.now() - t0;
      // the volcano holds the first one from below
      if (!i) for (let k = from.cliff; k < this.still.cliff.length; k++) this.still.cliff[k] = above(this.still.cliff[k], -9);
    });
    this.on = null;
    const t0 = performance.now();
    this.maps.push(bakeFloor(this.bed, FLOOR.n, FLOOR.size, CFG.middle, CFG.lavaY, FLOOR.rim + 6)); // the canyon floor is the last map
    const packed = packIsles(this.maps);
    this.lightMap = packed.texture;
    lightIsles(this.maps, packed.texture, packed.rects);
    this.bakeMs += performance.now() - t0;
    this.canyon();
    this.grass();
    this.backdrop();
    this.cloudSea();
    this.berth();
    this.waterfalls();
    const smoke = this.vents();
    const flanks: THREE.BufferGeometry[] = [],
      airways = new Volcano(this.scene, this.peak, this.still, flanks, (x, z, r, top, low) => this.collide(x, z, r, top, low));
    this.banners(airways.staffs);
    this.wind();
    const chimneys = new Vents(this.scene, this.drafts.slice(1), (x, z) => this.floor(x, z), this.still.cliff, this.still.ruin);
    staticBatch(scene, flanks.flatMap(g => hew(g, (x, y, z) => Math.floor(Math.atan2(z - DRAFT.z, x - DRAFT.x) / (TAU / 8)) + (y < CFG.seaY - 2 ? 100 : 0))), airways.rock, true);
    const mine = scene.children.length,
      cave = new Cave(this),
      made = new Set(scene.children.slice(mine));
    // whatever belongs to no island is the canyon's, and reads the canyon floor's map
    for (const k of ['turf', 'cliff', 'ruin', 'leaf'] as const) for (const g of this.still[k]) if (!g.attributes.aIsle) isleOf(g, this.islands.length);
    for (const g of this.still.ruin) if (!g.attributes.aLook) dressGeometry(g, { edge: 0.3, gold: g.userData.gold }); // banner poles
    const isle = (g: THREE.BufferGeometry) => g.attributes.aIsle.getX(0),
      here = (g: THREE.BufferGeometry) => !GONE.includes(isle(g));
    staticBatch(scene, quarry(this.still.turf.filter(here), 90), this.turfMat, true);
    staticBatch(scene, quarry(this.still.cliff.filter(here), 90), this.cliffMat, true);
    const [arch, arches] = this.arch;
    staticBatch(scene, this.still.ruin.filter(g => here(g) && g !== arch), this.ruinMat, true);
    staticBatch(scene, quarry(this.still.leaf.filter(here), 90), this.leafMat, true);
    const stood = new THREE.Mesh(arch, this.ruinMat);
    stood.castShadow = stood.receiveShadow = true;
    this.gateway.add(stood, new THREE.Mesh(arches, this.glyphMat));
    scene.add(this.gateway);
    staticBatch(scene, this.still.glyph, this.glyphMat, false);
    this.still = { turf: [], cliff: [], ruin: [], leaf: [], glyph: [] };
    this.plumes = new Plumes(this.scene, [...smoke, ...airways.steam]);
    this.dust();
    this.birds();
    this.land = this.islands.filter(isl => !this.gone(isl));
    this.colliders.splice(0, Infinity, ...this.colliders.filter(c => !this.loose.has(c)));
    this.trees.splice(0, Infinity, ...this.trees.filter(t => !this.loose.has(t)));
    this.colliders.push(...this.strewn);
    this.drifted = true;
    this.airways = airways;
    this.chimneys = chimneys;
    this.cave = cave;
    this.warren = new Warren(this);
    this.outside = scene.children.slice(before).filter(o => !made.has(o) && !(o instanceof THREE.Light));
  }

  /* ---- the solid shape of the world, shared by the meshes and the physics ---- */
  radiusAt(isl: Island, ang: number) {
    const k = ((ang / TAU) % 1) * 256,
      q = k < 0 ? k + 256 : k,
      i = q | 0;
    return lerp(isl.rim[i], isl.rim[i + 1], q - i);
  }
  /** How far out a point is, from 0 in the middle to 1 at the rim. */
  private outAt(isl: Island, dx: number, dz: number, d2: number) {
    return Math.sqrt(d2) / this.radiusAt(isl, Math.atan2(dz, dx));
  }
  private topAt(isl: Island, x: number, z: number, out: number, d: number) {
    if (isl.shape) return isl.base + isl.shape(x, z, out);
    const t = isl.kind === 'shelf' ? smooth(1, 0.7, out) : smooth(1, 0.42, out);
    return (
      isl.base +
      isl.rise * t +
      (fbm(x * 0.055 + 40, z * 0.055 + 40) - 0.5) * 3.6 * t +
      (isl.hole ? smooth(isl.hole + 7, isl.hole, d) * 0.8 : 0) +
      (this.drifted && isl.seep ? drift(isl.seep, x, z) : 0)
    );
  }
  private bellyAt(isl: Island, out: number) {
    return isl.base - isl.depth * (1 - out ** 1.61) ** 1.15 - 0.6;
  }
  /** Top surface of one island, or its rim height past the edge. */
  islandHeight(isl: Island, x: number, z: number) {
    const dx = x - isl.x,
      dz = z - isl.z,
      d2 = dx * dx + dz * dz;
    return this.topAt(isl, x, z, Math.min(this.outAt(isl, dx, dz, d2), 1), Math.sqrt(d2));
  }
  /** Height of the canyon floor, on the same triangles that are drawn. */
  floor(x: number, z: number) {
    if (this.dunes?.has(z)) return this.dunes.height(x, z);
    if (this.realm?.on) return this.realm.floor(x, z);
    if (this.deep?.on) return -1e5;
    if (this.wood?.on) return WOOD.low;
    if (this.cave?.has(z)) return this.cave.floor(x, z);
    return Math.max(this.bedAt(x, z), CFG.lavaY, this.chimneys ? this.chimneys.height(x, z) : -Infinity);
  }
  /** How deep the lava is at a point: zero or less on dry rock, and deeper the further it is from any shore. */
  lavaDepth(x: number, z: number) {
    const deep = CFG.lavaY - this.bedAt(x, z),
      d = len(x - DRAFT.x, z - DRAFT.z);
    return d > 150 ? deep : Math.min(deep, (d - this.peak.foot(x, z, CFG.lavaY)) * 0.6);
  }
  /** The rock itself, which lies under the lava where there is some. */
  private bedAt(x: number, z: number) {
    const { n, size } = FLOOR,
      u = clamp((x / size + 0.5) * (n - 1), 0, n - 1.001),
      v = clamp(((z - CFG.middle) / size + 0.5) * (n - 1), 0, n - 1.001),
      i = u | 0,
      j = v | 0,
      fu = u - i,
      fv = v - j,
      o = j * n + i,
      b = this.bed,
      h =
        fu + fv < 1
          ? b[o] + (b[o + 1] - b[o]) * fu + (b[o + n] - b[o]) * fv
          : b[o + n + 1] + (b[o + n] - b[o + n + 1]) * (1 - fu) + (b[o + 1] - b[o + n + 1]) * (1 - fv);
    return h;
  }
  /** The surface below a point: the highest one it is above, or has only just sunk into. Several can be stacked over the same spot. */
  ground(x: number, z: number, y: number) {
    if (this.realm?.on) return this.realm.floor(x, z);
    if (this.deep?.on) return -1e5;
    if (this.wood?.on) return this.wood.ground(x, z, y);
    let h = this.floor(x, z);
    if (this.cave?.has(z) || this.dunes?.has(z)) return h;
    if (this.warren?.has(x, y, z)) return this.warren.floor(x, y, z);
    const rock = this.peak.height(x, z);
    // where the mountain bulges out over its foot, the height read between the two is in the open air, so there has to be rock just under it
    if (rock > h && y > rock - 3 && this.peak.gap(x, rock - 1, z) < 2.5) h = rock;
    for (const isl of this.land) {
      const dx = x - isl.x,
        dz = z - isl.z,
        d2 = dx * dx + dz * dz;
      if (d2 >= isl.reach || d2 < isl.hole * isl.hole) continue; // most calls stop here for nearly every island
      const out = this.outAt(isl, dx, dz, d2);
      if (out >= 1) continue;
      const top = this.topAt(isl, x, z, out, Math.sqrt(d2));
      if (top <= h || (y < top && (y < top - (isl.hole ? 4 : 9) || y < (top + this.bellyAt(isl, out)) / 2))) continue;
      h = top;
    }
    return h;
  }
  /** The underside above a point, or Infinity under open sky. */
  roof(x: number, z: number, y: number) {
    if (this.realm?.on || this.deep?.on) return Infinity;
    if (this.wood?.on) return this.wood.roof(x, z, y);
    if (this.cave?.has(z)) return this.cave.roof(x, z);
    if (this.warren?.has(x, y, z)) return this.warren.roof(x, y, z);
    if (this.dunes?.has(z)) return this.dunes.gorge.roof(x, z);
    let h = Infinity;
    for (const isl of this.land) {
      if (isl.hole && isl.kind === 'mid') continue; // the volcano is under that one
      const dx = x - isl.x,
        dz = z - isl.z,
        d2 = dx * dx + dz * dz;
      if (y > isl.base + isl.rise + 3 || d2 >= isl.reach || d2 < isl.hole * isl.hole) continue;
      const out = this.outAt(isl, dx, dz, d2);
      if (out >= 1) continue;
      const low = this.bellyAt(isl, out);
      if (low < h && y < (low + this.topAt(isl, x, z, out, Math.sqrt(d2))) / 2) h = low;
    }
    return h;
  }
  /** True inside rock. */
  solid(x: number, y: number, z: number) {
    if (this.realm?.on) return this.realm.solid(x, y, z);
    if (this.deep?.on) return this.deep.orbit.solid(x, y, z);
    if (this.wood?.on) return this.wood.solid(x, y, z);
    if (this.cave?.has(z)) return this.cave.solid(x, y, z);
    if (this.warren?.has(x, y, z)) return this.warren.solid(x, y, z);
    if (this.dunes?.has(z)) return this.dunes.gorge.solid(x, y, z);
    if (y < CFG.seaY && y < this.floor(x, z)) return true;
    if (this.peak.has(x, y, z) && this.peak.gap(x, y, z) < 0) return true;
    for (const isl of this.land) {
      const dx = x - isl.x,
        dz = z - isl.z,
        d2 = dx * dx + dz * dz;
      if (y > isl.base + isl.rise + 3 || y < isl.base - isl.depth - 1 || d2 >= isl.reach || d2 < isl.hole * isl.hole) continue;
      const out = this.outAt(isl, dx, dz, d2);
      if (out < 1 && y > this.bellyAt(isl, out) && y < this.topAt(isl, x, z, out, Math.sqrt(d2))) return true;
    }
    return false;
  }
  /** True if nothing solid lies between two points. */
  sight(a: THREE.Vector3, b: THREE.Vector3, step = 7) {
    const n = Math.ceil(a.distanceTo(b) / step);
    for (let i = 1; i < n; i++) {
      const k = i / n;
      if (this.solid(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k))) return false;
    }
    return true;
  }
  /** Whether an enemy at `a` can see a ship at `b`. Looks closely enough not to miss the thin rim of an island, and the clouds hide
      whoever is on the other side of them, but for their openings. */
  spots(a: THREE.Vector3, b: THREE.Vector3) {
    const over = a.y - CFG.seaY,
      under = b.y - CFG.seaY;
    if (over * under < 0 && Math.min(Math.abs(over), Math.abs(under)) > 8 && !this.wood?.on && !this.dunes?.on && !this.realm?.on) {
      const k = over / (over - under),
        x = lerp(a.x, b.x, k),
        z = lerp(a.z, b.z, k);
      if (!this.wells.some(w => len(w.x - x, w.y - z) < w.z)) return false;
    }
    return !this.hoops.some(h => h.shut && barred(h, a, b)) && this.sight(a, b, 2);
  }
  /** Metres from a point to the first rock or pillar along a direction, up to `far`. */
  span(p: THREE.Vector3, d: THREE.Vector3, far: number) {
    for (let s = 3; s < far; s += 2.5) {
      const x = p.x + d.x * s,
        y = p.y + d.y * s,
        z = p.z + d.z * s;
      if (this.solid(x, y, z) || this.inGate(x, y, z)) return s;
      if (s > 5)
        for (const c of this.colliders) if (y < c.top && y > c.low && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return s;
    }
    return far;
  }
  /** Shuts the clouds at once, or starts them opening. */
  seal(shut: boolean, now = false) {
    this.opening = shut ? 0 : 1;
    if (shut || now) {
      this.part(this.opening);
      this.airways?.set(!shut);
      this.chimneys?.set(!shut);
    }
  }
  private part(k: number) {
    this.open = k;
    this.draftU.value = k * (HUSH.on ? 0.65 : 1); // at home they are fainter
    this.draftTip.value = k;
    this.wellR.forEach((r, i) => (this.wells[i].z = r * k - 60 * (1 - k)));
  }
  /** The highest you can fly: just under the clouds until they open. */
  get lid() {
    if (this.dunes?.on) return this.dunes.lid;
    if (this.realm?.on) return this.realm.lid;
    if (this.deep?.on) return 1e6;
    if (this.wood?.on) return WOOD.lid;
    return this.open > 0.5 ? CFG.ceiling : CFG.lid;
  }
  /** Strength of the rising air at a point, 0 to 1, fading at a column's edge and top. Over the crater it blows once the volcano has gone
      off; inside the mountain it is the stream that carries a ship (Volcano.hold). Over the other vents it blows once each is open, and
      above the clouds it is wind, which waits for them. */
  draftAt(x: number, y: number, z: number) {
    if (this.wood?.on || this.deep?.on || this.realm?.on) return 0;
    if (this.cave?.has(z)) return this.cave.draftAt(x, y, z);
    if (this.warren?.has(x, y, z)) return this.warren.draftAt(x, y, z);
    if (this.dunes?.has(z)) return this.dunes.gorge.air(x, y, z);
    for (let i = 0; i < this.drafts.length; i++) {
      const d = this.drafts[i],
        q = len(x - d.x, z - d.z),
        top = !i && this.airways ? this.airways.top : HUSH.on && i === HUSHED.vent + 1 ? HUSHED.top : d.y1;
      if (q >= d.r || y < d.y0 || y > top) continue;
      if (i && y > CFG.seaY ? this.open < 0.6 : (i ? this.chimneys?.list[i - 1] : this.airways?.mouth)!.blow < 0.35) return 0;
      return smooth(d.r, d.r * 0.7, q) * smooth(top, top - 18, y);
    }
    return 0;
  }
  /** The open vent whose rising air a point is in or right beside: just over the crater, or under the clouds. */
  ventAt(x: number, y: number, z: number) {
    if (this.wood?.on || this.deep?.on || this.realm?.on) return null;
    if (this.cave?.has(z)) return this.cave.ventAt(x, y, z);
    if (this.warren?.has(x, y, z)) return null;
    if (this.dunes?.has(z)) return null;
    const v = this.airways?.mouth;
    if (v && v.blow > 0.35 && y > v.y - 6 && y < Math.min(34, this.airways!.top) && len(x - v.x, z - v.z) < v.r * 1.3) return v;
    if (y > CFG.seaY) return null;
    return this.chimneys?.list.find(q => q.blow > 0.35 && y > q.y - 2 && len(x - q.x, z - q.z) < q.r * 1.5) ?? null;
  }
  /** Height to build at: the island in hand, or the canyon floor. */
  private lay(x: number, z: number) {
    return this.on ? this.islandHeight(this.on, x, z) : this.floor(x, z);
  }
  keep(x: number, z: number, r: number, under: number) {
    this.keepouts.push([x, z, r, this.ground(x, z, under)]);
  }
  free(x: number, z: number, r: number) {
    const y = this.lay(x, z),
      near = (h: number) => Math.abs(h - y) < 26;
    for (const k of this.keepouts) if (near(k[3]) && len(k[0] - x, k[1] - z) < k[2] + Math.max(r, -1)) return false;
    for (const c of this.colliders) if (near(c.low) && len(c.x - x, c.z - z) < c.r + r + 4.6) return false;
    for (const t of this.trees) if (near(t.low) && len(t.x - x, t.z - z) < 2.4 + Math.max(r, 0)) return false;
    return true;
  }
  /** An upright solid cylinder standing on the surface being built on. */
  collide(x: number, z: number, r: number, top: number, low = this.lay(x, z) - 3) {
    const c: Collider = { x, z, r, low, top, nm: 0, mono: false };
    this.colliders.push(c);
    return c;
  }

  planLanes() {
    const step = 4;
    for (const z of RUNS.a)
      this.lanes.push([riverA(z), z, Math.atan2(riverA(z + step) - riverA(z - step), step * 2), FLOOR.river]);
    for (const x of RUNS.b)
      this.lanes.push([x, riverB(x), Math.atan2(step * 2, riverB(x + step) - riverB(x - step)), FLOOR.river]);
  }
  /** 1 inside a lane, falling to 0 a few metres outside it. `pad` widens it. */
  private inLane([x0, z0, yaw]: [number, number, number, number], x: number, z: number, pad = 0) {
    const dx = x - x0,
      dz = z - z0,
      S = Math.sin(yaw),
      C = Math.cos(yaw);
    return smooth(25 + pad, 13 + pad, Math.abs(dx * C - dz * S)) * smooth(62 + pad, 46 + pad, Math.abs(dx * S + dz * C));
  }
  /** Shapes the canyon: a sea of lava from wall to wall, with the ground under the three shelves standing out of it, because the
      caverns there are built to it, a couple of islets, and walls that close it all in under the clouds. */
  carve() {
    const { n, size, bed, river, rim } = FLOOR,
      shelves = this.islands.filter(i => i.kind === 'shelf');
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1) - 0.5) * size,
          z = (j / (n - 1) - 0.5) * size + CFG.middle;
        const ragged = (fbm(x * 0.05 + 11, z * 0.05 + 2) - 0.5) * 16,
          shore = (fbm(x * 0.09, z * 0.09 + 3) - 0.5) * 9;
        let open = 1;
        for (const s of shelves) open = Math.min(open, smooth(s.R * 0.84, s.R * 1.04, len(x - s.x, z - s.z) + ragged));
        let h = bed + (fbm(x * 0.013 + 5, z * 0.013) - 0.5) * 30 + (fbm(x * 0.05 + 7, z * 0.05) - 0.5) * 9;
        h = lerp(h, Math.round(h / 7) * 7, lerp(0.6, 0.82, open));
        const a = Math.abs(x - riverA(z)) * 0.9,
          b = Math.abs(z - riverB(x)) * 0.9,
          out = len(x, z - CFG.middle);
        const ground = h;
        h = lerp(h, river, Math.max(smooth(34, 13, a), smooth(30, 11, b), open));
        for (const [ix, iz, r] of ISLETS) h = lerp(h, CFG.lavaY + 4, smooth(r + 7, r - 2, len(x - ix, z - iz) + shore));
        for (const l of this.lanes) h = lerp(h, l[3], this.inLane(l, x, z));
        // a crystal stands under each skylight, so neither a river nor a ring's lane may take the ground from there
        for (const s of shelves) if (s.hole) h = lerp(h, ground, smooth(s.hole + 7, s.hole - 5, len(x - s.x, z - s.z) + shore));
        const r = out + (fbm(x * 0.02, z * 0.02 + 8) - 0.5) * 90;
        h = Math.min(lerp(h, rim, smooth(CFG.bounds - 25, CFG.bounds + 85, r)), rim);
        // lava runs out of the tunnel's mouth, and the wall stands straight up over it
        if (z < MOUTH.z) h = Math.min(h, lerp(h, CFG.lavaY - 2.5, smooth(MOUTH.w + 16, MOUTH.w + 4, Math.abs(x - MOUTH.x)) * smooth(MOUTH.z - 110, MOUTH.z - 60, z)));
        this.bed[j * n + i] = h;
      }
  }
  /** Splits a piece of the wall until its parts lie inside or outside the tunnel's mouth, and keeps the two apart. */
  private cut(b: GeoBatch, u: THREE.Vector3, v: THREE.Vector3, w: THREE.Vector3, c: THREE.Color, deep: number) {
    if (deep) {
      const p = u.clone().add(v).multiplyScalar(0.5),
        q = v.clone().add(w).multiplyScalar(0.5),
        r = w.clone().add(u).multiplyScalar(0.5);
      this.cut(b, u, p, r, c, deep - 1);
      this.cut(b, p, v, q, c, deep - 1);
      this.cut(b, r, q, w, c, deep - 1);
      this.cut(b, p, q, r, c, deep - 1);
      return;
    }
    const x = (u.x + v.x + w.x) / 3 - MOUTH.x,
      y = (u.y + v.y + w.y) / 3 - MOUTH.y;
    if ((Math.abs(x) / (MOUTH.w + 1)) ** 2.5 + (Math.abs(y) / (MOUTH.h + 1)) ** 2.5 > 1) return b.tri(u, v, w, c);
    for (const p of [u, v, w]) {
      this.doorway.pos.push(p.x, p.y, p.z);
      this.doorway.col.push(c.r, c.g, c.b);
    }
  }
  /** The canyon floor, its rivers, freestanding rock towers, and the pillars that hold up the shelves. */
  canyon() {
    // the canyon draws from a generator of its own, and the shared one is moved on by as many numbers as the canyon used
    // to take from it, so that reshaping the floor leaves every island's grass, clouds and birds where they were
    const shared = this.rng;
    this.rng = seeded(9041);
    const { n, size } = FLOOR,
      rng = this.rng,
      cell = size / (n - 1),
      at = (i: number, j: number) =>
        new THREE.Vector3((i / (n - 1) - 0.5) * size, this.bed[j * n + i], (j / (n - 1) - 0.5) * size + CFG.middle),
      basalt = new THREE.Color(0x4c4048),
      ledge = new THREE.Color(0x857273),
      scorched = new THREE.Color(0x7c4530),
      c = new THREE.Color(),
      nrm = new THREE.Vector3(),
      // all of it in one piece: the light is only smoothed within a piece, and cut into squares it had a straight seam down the
      // walls. What is off screen is still skipped, because quarry() cuts it up afterwards
      ground = new GeoBatch(rng, SURFACE.cliff.scale);
    for (let j = 0; j < n - 1; j++)
      for (let i = 0; i < n - 1; i++) {
        const p = at(i, j),
          q = at(i + 1, j),
          r = at(i, j + 1),
          s = at(i + 1, j + 1);
        for (const [u, v, w] of [
          [p, r, q],
          [q, r, s],
        ].map(t => t.map(o => o.clone()))) {
          if (Math.max(u.y, v.y, w.y) < CFG.lavaY - 3) continue; // nobody can see it down there
          // nor must it hang into the shafts that go down through the lava
          for (const o of [u, v, w]) if (MOUTHS.some(m => len(o.x - m.x, o.z - m.z) < 40)) o.y = Math.max(o.y, CFG.lavaY - 2);
          nrm.crossVectors(_v1.subVectors(v, u), _v2.subVectors(w, u)).normalize();
          const y = (u.y + v.y + w.y) / 3;
          c.copy(basalt).lerp(ledge, smooth(0.86, 0.99, nrm.y) * 0.7);
          c.lerp(scorched, smooth(CFG.lavaY + 9, CFG.lavaY, y) * 0.75);
          c.multiplyScalar(1 + (rng() - 0.5) * 0.2);
          if ([u, v, w].every(o => len(o.x, o.z - CFG.middle) > RIM_ROCK)) continue; // under the clouds, and at home these end not far beyond
          if (Math.abs(y + 100) < 40 && Math.max(u.z, v.z, w.z) > MOUTH.z && Math.min(u.z, v.z, w.z) < MOUTH.z && Math.abs(u.x - MOUTH.x) < MOUTH.w + 12) this.cut(ground, u, v, w, c, 4);
          else ground.tri(u, v, w, c);
        }
      }
    this.still.cliff.push(ground.build());
    const lava = new THREE.Mesh(new THREE.CircleGeometry(RIM_ROCK - cell, 48), lavaMaterial());
    lava.rotation.x = -Math.PI / 2;
    lava.position.set(0, CFG.lavaY, CFG.middle);
    this.scene.add(lava);
    const b = new GeoBatch(rng, SURFACE.cliff.scale),
      drums = new GeoBatch(rng), // what a ship, a shot and the Dragon's claws meet: rough drums, in place of all that broken rock
      crags = new GeoBatch(seeded(4417), SURFACE.cliff.scale),
      tones = [0x5b4a50, 0x4a3c45, 0x67544f, 0x53474c].map(k => new THREE.Color(k)),
      ash = new THREE.Color(0x8b7a7a),
      rock = [0x7d6272, 0x8d6e74, 0x6a5266],
      tower = (x: number, z: number, r: number, foot: number, top: number, waist: number) => {
        // three rough drums, narrowest in the middle
        const h = top - foot,
          from = drums.pos.length,
          rs = [r * 1.35, r, r * waist, r * 1.12];
        for (let k = 0; k < 3; k++)
          drums.add(cyl(rs[k + 1], rs[k], h / 3 + 0.4, 9), M(x, foot + (h * (k + 0.5)) / 3, z, 0, rng() * 6), rock[(rng() * 3) | 0], {
            rough: r * 0.3,
            jitter: 0.12,
            ao: k ? 0 : 0.35,
          });
        this.collide(x, z, r * 1.08, top, foot - 6).faces = drums.pos.slice(from);
        stack(crags, x, z, foot, top, rs, tones, ash, Math.round(x * 3 + z * 7) & 1023);
      };
    for (const isl of this.islands) {
      if (isl.kind !== 'shelf') continue;
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * TAU + isl.seed,
          out = 0.62 + rng() * 0.16,
          d = this.radiusAt(isl, a) * out,
          x = isl.x + Math.cos(a) * d,
          z = isl.z + Math.sin(a) * d;
        if (
          this.floor(x, z) < CFG.lavaY + 3 ||
          this.lanes.some(q => this.inLane(q, x, z, 7) > 0)
        )
          continue;
        tower(x, z, 4 + rng() * 2.5, this.floor(x, z) - 3, this.bellyAt(isl, out) + 2, 0.72);
      }
    }
    const ruin = new GeoBatch(rng),
      glyph = new GeoBatch(rng),
      /** Open lava, this far clear of everything that matters: what there is to fight, the ways up, the rings and the roosts. */
      clear = (x: number, z: number, pad: number) =>
        this.floor(x, z) <= CFG.lavaY &&
        this.lavaDepth(x, z) > 4 &&
        this.roof(x, z, -112) > -50 &&
        !this.lanes.some(q => this.inLane(q, x, z, pad) > 0) &&
        len(x - DRAFT.x, z - DRAFT.z) > 137 + pad &&
        !VENTS.some(q => len(q[0] - x, q[1] - z) < q[2] + pad + 22) &&
        !ROOSTS.some(q => len(q[0] - x, q[1] - z) < q[2] + pad + 38) &&
        this.free(x, z, pad);
    glyph.lit = false;
    ruin.patina = true;
    for (const q of ROOSTS) this.roost(b, ruin, glyph, q);
    // a few slender stacks for cover, far enough apart that you always see lava between them
    for (let k = 0, made: [number, number][] = []; k < 900 && made.length < 10; k++) {
      const a = rng() * TAU,
        d = 70 + rng() * 200,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d + CFG.middle,
        r = 3.8 + rng() * 2.6;
      if (!clear(x, z, r + 5) || made.some(q => len(q[0] - x, q[1] - z) < 62)) continue;
      made.push([x, z]);
      tower(x, z, r, CFG.lavaY - 7, CFG.lavaY + 18 + rng() * 26, 0.7);
    }
    // crags along the foot of the walls, behind everything
    for (let k = 0; k < 20; k++) {
      const a = ((k + rng() * 0.7) / 20) * TAU,
        d = CFG.bounds - 6 + rng() * 26,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d + CFG.middle,
        y = Math.max(this.floor(x, z), CFG.lavaY);
      if (y < -92) tower(x, z, 9 + rng() * 9, y - 7, y + 26 + rng() * 38, 0.8);
    }
    this.still.cliff.push(b.build(), crags.build());
    // what was built down here, before the lava rose: a ring of rune stones, standing in it now
    for (let k = 0; k < 9; k++)
      for (let d = 268; d < 312; d += 6) {
        const a = (k / 9) * TAU + 0.15,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d + CFG.middle;
        if (!clear(x, z, 5)) continue;
        this.monolith(ruin, glyph, x, z, 26 + rng() * 12, 3.3 + rng() * 0.8, true);
        break;
      }
    this.still.ruin.push(ruin.build());
    this.still.glyph.push(glyph.build());
    this.rng = shared;
    for (let k = 0; k < 42480; k++) shared();
  }

  /** One of the Dragon's roosts: a crag of basalt columns standing in the lava, capped with a great disc of cut stone, gold round its
      edge and runes under that. The top is flat, so that every claw has something to stand on. */
  private roost(b: GeoBatch, ruin: GeoBatch, glyph: GeoBatch, [x, z, r, tall]: (typeof ROOSTS)[number]) {
    const rng = this.rng,
      top = CFG.lavaY + tall,
      foot = CFG.lavaY - 7,
      cap = top - 4.6,
      broad = tall < 30,
      from = b.pos.length,
      cut = ruin.pos.length,
      rock = [0x5b4a50, 0x67544f, 0x4a3c45],
      // the core, out from the middle at each height
      rows: [y: number, r: number][] = broad
        ? [[foot, r * 1.05], [cap + 0.4, r * 0.95]]
        : [[foot, r * 1.1], [CFG.lavaY + tall * 0.45, r * 0.96], [cap + 0.4, r * 1.02]];
    for (let k = 0; k < rows.length - 1; k++) {
      const [y0, r0] = rows[k],
        [y1, r1] = rows[k + 1];
      b.add(cyl(r1, r0, y1 - y0 + 0.4, 13), M(x, (y0 + y1) / 2, z, 0, rng() * 6), rock[k], { rough: 1.4, jitter: 0.12 });
    }
    // columns of basalt packed round it, as lava leaves when it cools slowly: broken off at different heights. The tall
    // ones stand up sheer, because it climbs with its belly to the rock
    const prism = new THREE.CylinderGeometry(1, 1.04, 1, 6, 1, true).toNonIndexed(),
      lid = new THREE.CircleGeometry(1, 6, Math.PI / 2).rotateX(-Math.PI / 2).translate(0, 0.5, 0).toNonIndexed();
    for (const [ring, n] of (broad ? [[1.03, 19], [1.2, 13]] : [[0.98, 17], [1.26, 13], [1.52, 8]]).entries()) {
      const [out, many] = n,
        turn = rng() * 6;
      for (let k = 0; k < many; k++) {
        const a = turn + ((k + rng() * 0.35) / many) * TAU,
          d = out * r,
          w = broad ? 3.6 + rng() * 1.6 : (ring ? 3.8 : 3.1) + rng() * 0.9,
          up = broad ? (ring ? 0.12 + rng() * 0.3 : 0.4 + rng() * 0.32) : [0.8 + rng() * 0.12, 0.08 + rng() * 0.16, 0.03 + rng() * 0.08][ring],
          h = tall * up - (foot - CFG.lavaY),
          at = M(x + Math.sin(a) * d, foot + h / 2, z + Math.cos(a) * d, (rng() - 0.5) * 0.05, a, (rng() - 0.5) * 0.05, w, h, w),
          tone = rock[(rng() * 3) | 0];
        b.add(prism, at, tone, { jitter: 0.1 });
        b.add(lid, at, tone, { jitter: 0.05 });
      }
    }
    const spin = rng() * 6;
    ruin.add(cyl(r * 1.07, r * 0.98, 2.5, 16), M(x, cap + 1.2, z, 0, spin), 0xcdb394, { rough: 0.25, moss: 0.3 });
    ruin.add(cyl(r * 1.1, r * 1.1, 0.8, 16), M(x, cap + 2.8, z, 0, spin), 0xe0a356, { gold: 1 });
    ruin.add(cyl(r * 1.03, r * 1.07, 1.4, 16), M(x, cap + 3.9, z, 0, spin), 0xd9bf9c, { rough: 0.12, moss: 0.2 });
    const c = this.collide(x, z, r * 1.08, top, foot - 6);
    c.faces = [...b.pos.slice(from), ...ruin.pos.slice(cut)];
    this.roosts.push(c);
    // inlaid in the top: a ring of gold, and a ring of runes inside it
    ruin.add(new THREE.RingGeometry(r * 0.8, r * 0.87, 16).rotateX(-Math.PI / 2), M(x, top + 0.05, z, 0, spin), 0xe0a356, { gold: 1 });
    ruin.add(new THREE.RingGeometry(r * 0.3, r * 0.34, 16).rotateX(-Math.PI / 2), M(x, top + 0.05, z, 0, spin), 0xe0a356, { gold: 1 });
    dealt(glyph.rng, 768);
    apart(glyph, () => {
      const top_ = over(CUT.ROOST.top, CUT.ROOST.top.length + 2);
      [...top_].forEach((c, k) => carved(glyph, c, M(x, top + 0.05, z, 0, spin + (k / top_.length) * TAU).multiply(M(0, 0, r * 0.57, -Math.PI / 2, 0, 0, r * 0.075, r * 0.075, 1)), 0xffffff, 0.2));
      // round the lip, along its flats, which lean back: twice, so that there is a whole one from every side
      const line = `${CUT.ROOST.edge}  `.repeat(2),
        n = 16,
        out = r * 1.05 * Math.cos(Math.PI / n),
        flat = r * 1.05 * Math.sin(Math.PI / n) * 2;
      [...line].forEach((c, k) => {
        const at = (k / line.length) * n,
          i = Math.floor(at);
        carved(glyph, c, M(x, cap + 3.9, z, 0, spin + ((i + 0.5) / n) * TAU).multiply(M((at - i - 0.5) * flat, 0, out + 0.05, -Math.atan((r * 0.04) / 1.4), 0, 0, 0.42, 0.42, 1)), 0xffffff, 0.3);
      });
    });
  }

  sky() {
    this.skyMat = skyMaterial();
    const geo = new THREE.SphereGeometry(10, 48, 32);
    this.dome = new THREE.Mesh(geo, this.skyMat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 20; // after everything solid, so it is only worked out where nothing stands in front
    this.scene.add(this.dome);
    this.scene.fog = this.fog;
  }
  environment(renderer: THREE.WebGLRenderer) {
    // image-based light from our own sky, one map per mood
    this.envTargets = [];
    this.env = [];
    for (const e of [0, 1]) {
      ECL.value = e;
      this.reflect(renderer);
    }
    this.setEclipse(0);
  }
  /** Adds the desert's reflections, the first time it is needed: in the storm, and after it. */
  desertLight(renderer: THREE.WebGLRenderer) {
    const u = this.skyMat.uniforms;
    u.uSand.value = 1;
    for (const k of [0, 1]) {
      u.uFair.value = k;
      this.reflect(renderer);
    }
    u.uSand.value = u.uFair.value = 0;
  }
  /** Keeps a map of the light the dome sheds as it is now. */
  private reflect(renderer: THREE.WebGLRenderer) {
    const pm = new THREE.PMREMGenerator(renderer),
      sc = new THREE.Scene(),
      d = new THREE.Mesh(this.dome.geometry, this.skyMat);
    d.frustumCulled = false;
    sc.add(d);
    this.skyMat.uniforms.uSun.value = 0;
    const rt = pm.fromScene(sc, 0.02, 0.1, 100);
    this.envTargets.push(rt);
    this.env.push(rt.texture);
    this.skyMat.uniforms.uSun.value = 1;
    pm.dispose();
  }
  /** The desert's light and sky, or Skyhenge's again. */
  desert(on: boolean) {
    this.skyMat.uniforms.uSand.value = +on;
    this.fair = this.under = this.shadow = 0;
    if (!on) return this.setEclipse(0);
    ECL.value = 0;
    this.air();
  }
  /** How far the storm over the desert has blown away for good, 0 to 1, and how far under the desert the lens is: down there the sun goes,
      and what light there is comes cold from the rock. */
  fair = 0;
  private under = 0;
  /** How much a wall of sand stands in the sun, 0 to 1. */
  private shadow = 0;
  cavern(k: number, fair = 0, shadow = 0) {
    if (this.under === k && this.fair === fair && this.shadow === shadow) return;
    this.under = k;
    this.shadow = shadow;
    this.fair = fair;
    this.air();
  }
  private air() {
    const a = PALETTE.desert,
      b = PALETTE.freed,
      { under: k, fair: e } = this,
      mix = (light: THREE.Color, q: 'sun' | 'sky' | 'ground' | 'rim') => light.lerpColors(_c1.set(a[q]), _c2.set(b[q]), e),
      n = (q: 'fog' | 'sunPower' | 'bounce' | 'rimPower' | 'reflect') => lerp(a[q], b[q], e);
    this.skyMat.uniforms.uFair.value = e;
    this.fog.color.r = -1 - k;
    this.haze = lerp(n('fog'), 0.0034, k);
    mix(this.sun.color, 'sun');
    this.sun.intensity = n('sunPower') * (1 - 0.86 * k) * (1 - 0.72 * this.shadow);
    mix(this.hemi.color, 'sky').lerp(_c1.set(0x8fc4e8), k);
    mix(this.hemi.groundColor, 'ground').lerp(_c1.set(0x6a4c86), k);
    this.hemi.intensity = lerp(n('bounce'), 1.15, k) * (1 - 0.3 * this.shadow);
    mix(this.rim.color, 'rim');
    this.rim.intensity = n('rimPower') * (1 - 0.5 * this.shadow);
    PATINA.uPatSun.value.copy(this.sun.color).multiply(_c2.setRGB(0.6, 0.42, 0.24)).multiplyScalar(n('sunPower') * 0.6); // sunlight, as sand sends it back
    PATINA.uPatRune.value.setRGB(...a.rune);
    this.scene.environment = this.env[e > 0.5 ? 3 : 2];
    this.scene.environmentIntensity = n('reflect') * (1 - 0.45 * k) * (1 - 0.35 * this.shadow);
  }
  /** One dial for the whole mood: dome, fog, sun, sky bounce, rim, reflections and rune colour all come from PALETTE. */
  setEclipse(e: number) {
    ECL.value = e;
    const a = PALETTE.golden,
      b = PALETTE.eclipse,
      f = this.fog,
      mix = (light: THREE.Color, k: 'sun' | 'sky' | 'ground' | 'rim') => light.lerpColors(_c1.set(a[k]), _c2.set(b[k]), e),
      n = (k: 'fog' | 'sunPower' | 'bounce' | 'rimPower' | 'reflect') => lerp(a[k], b[k], e);
    f.color.r = f.color.b = e;
    this.haze = n('fog');
    mix(this.sun.color, 'sun');
    this.sun.intensity = n('sunPower');
    mix(this.hemi.color, 'sky');
    mix(this.hemi.groundColor, 'ground');
    this.hemi.intensity = n('bounce');
    mix(this.rim.color, 'rim');
    this.rim.intensity = n('rimPower');
    if (this.glyphMat)
      this.glyphMat.color.setRGB(lerp(a.rune[0], b.rune[0], e), lerp(a.rune[1], b.rune[1], e), lerp(a.rune[2], b.rune[2], e));
    // the baked light is colourless: what the ground throws back and what the runes shed follow the mood
    PATINA.uPatSun.value.copy(this.sun.color).multiply(_c2.setRGB(0.5, 0.42, 0.25)).multiplyScalar(this.sun.intensity * 0.6); // sunlight, as turf sends it back
    PATINA.uPatRune.value.setRGB(lerp(a.rune[0], b.rune[0], e), lerp(a.rune[1], b.rune[1], e), lerp(a.rune[2], b.rune[2], e)).multiplyScalar(lerp(1.7, 0.95, e)); // eclipse runes are already fierce: at full strength they paint whole obelisks
    const map = this.env[e > 0.5 ? 1 : 0];
    if (this.scene.environment !== map) this.scene.environment = map;
    this.scene.environmentIntensity = n('reflect') * (1 - 0.75 * Math.exp(-(((e - 0.5) * 8) ** 2))); // dips while the reflection map swaps
  }
  haze = 0.002;
  /** How much of the rivers' warmth is kept out, 0 to 1: the vault is cold until its ship is awake. */
  chill = 0;
  /** Called every frame with the lens position: how far under the clouds it is decides the haze and the light on the dome. */
  dive(y: number) {
    const k = smooth(CFG.seaY + 9, CFG.seaY - 9, y);
    DEEP.value = this.fog.color.g = k;
    const sand = this.fog.color.r < 0;
    if (sand) {
      this.fog.color.b = TIME.value % 3600;
      this.fog.color.g = -this.fair;
    } else this.fog.color.b = this.chill;
    this.planet.dive(k);
    MURK.value[1] = this.planet.open;
    this.fog.density = lerp(this.haze * (1 - 0.44 * this.planet.open), 0.0042, k) * (sand ? 0.88 + 0.34 * GUST.value : 1);
    HEAT.value = heatAt(y) * (1 - Math.min(Math.abs(this.chill), 1));
    PATINA.uPatCold.value = Math.max(this.chill, 0);
  }
  /** Home, where nothing is a course to fly: the speed rings, the turning gates and the hanging rocks are put away. What can't be
      seen can't be flown into either. The place itself is the same, and all of it is back for a run. */
  calm(on: boolean) {
    if (on === HUSH.on) return;
    HUSH.on = on;
    for (const r of this.rings) for (const p of [r.stone, r.glow, r.disc]) if (p) p.visible = !on;
    for (const g of this.gates) for (const p of [g.ring, g.rot]) if (p) p.visible = !on;
    this.airways?.thin(on);
    this.hush(+on);
    this.part(this.open);
  }
  /** How far the Sun Gate has gone down into the clouds, from 0 to 1. At home it is gone: what Skyhenge is begun again from hangs in its place. From the moment it
      begins to sink it can't be flown into. */
  fell(k: number) {
    const [sun] = ARCH;
    this.gateway.visible = k < 1;
    this.gateway.position.y = -80 * k * k;
    if (this.stands === !k) return;
    this.stands = !k;
    this.colliders.splice(0, Infinity, ...this.colliders.filter(c => !this.sockets.includes(c)));
    this.hoops.splice(0, Infinity, ...this.hoops.filter(h => h !== sun));
    if (k) return;
    this.colliders.push(...this.sockets);
    this.hoops.unshift(sun);
  }
  /** Draws the wind in front of the ships' island down to how high it goes at home: 0 as in a run, 1 all the way. */
  private hush(k: number) {
    const i = HUSHED.vent;
    this.gale(i, lerp(VENTS[i][3], HUSHED.top, smooth(0, 1, k)));
  }
  /** The same calm, but come over a run while you fly in it. None of it does anything from the first moment on; what there is to be seen of
      it goes as each thing's turn comes, and `gone` is told where. */
  settle(gone: (at: { readonly x: number; readonly y: number; readonly z: number; readonly nx: number; readonly nz: number }, R: number) => void): Turn[] {
    if (HUSH.on) return [];
    HUSH.on = true;
    this.part(this.open);
    const fade = (at: EnergyRing | LaserGate, R: number, all: readonly (Prop | null)[]): Turn => {
      const parts = all.filter(p => p !== null),
        size = parts.map(p => p.scale.x);
      let told = false;
      return {
        x: at.x,
        z: at.z,
        long: 0.7,
        go(k) {
          if (!told && k < 1) gone(at, R);
          told = true;
          // it opens a little, and is drawn in to nothing
          parts.forEach((p, i) => {
            p.scale.setScalar(size[i] * (k < 1 ? Math.max(0.01, 1 + 0.5 * k - 1.5 * k ** 3) : 1));
            p.visible = k < 1;
          });
        },
      };
    };
    return [
      ...this.rings.map(r => fade(r, r.R, [r.stone, r.glow, r.disc])),
      ...this.gates.map(g => fade(g, 8.6, [g.ring, g.rot])),
      ...(this.airways?.drop() ?? []),
      { x: VENTS[HUSHED.vent][0], z: VENTS[HUSHED.vent][1], long: 2.4, go: k => this.hush(k) },
    ];
  }
  /** An island the map was dealt with that is not there. */
  private gone(isl: Island) {
    return isl === this.dealt || GONE.some(k => isl === this.islands[k]);
  }
  /** Home has put the rest away. */
  get calmed() {
    return HUSH.on;
  }
  /** Keeps a share of the grass. The blades were scattered at random, so any share of a patch is spread all over it. */
  mow(share: number) {
    for (const m of this.lawns) if (m.userData.blades) m.count = Math.ceil(m.userData.blades * share);
  }
  /** Skips the dressing that the clouds shut off. The rest of what is out of sight sorts itself out (see sight.ts). */
  hide() {
    if (this.dunes?.on || this.deep?.on || this.wood?.on || this.realm?.on) return; // none of it is there, and it must not come back: a piece of the clouds did, far off among the stars
    for (const m of this.lawns) {
      const { center: c, radius: r } = m.boundingSphere!;
      m.visible = clear(c.x, c.z, r, c.y - r, c.y + r);
    }
    this.curtain.hide();
    const { open } = this.planet;
    for (const q of this.rimmed) q.mesh.visible = !(q.bank && open === 1) && clear(q.x, q.z, q.r, q.lo, q.hi);
    for (const m of this.outer) m.visible = open < 1;
    this.water.sheets.visible = this.flock.visible = clear(0, CFG.middle, 400, 0, 200);
  }
  /** How deep in cloud a point is, 0 to 1: in the layer, or in one of the heaps that stand out of it. */
  cloudAt(p: THREE.Vector3) {
    if (p.y < CFG.seaY - 40 || p.y > CFG.seaY + 45 || this.realm?.on || this.wood?.on || this.deep?.on || this.cave?.has(p.z) || this.dunes?.has(p.z)) return 0;
    let k = Math.exp(-(((p.y - CFG.seaY) / 5) ** 2));
    for (const w of this.wells) k = Math.min(k, smooth(w.z - 7, w.z + 6, len(p.x - w.x, p.z - w.y)));
    for (const [x, y, z, wide, tall] of this.heaps) {
      const dx = p.x - x,
        dz = p.z - z,
        q = (dx * dx + dz * dz) / (wide * wide);
      if (q < 1) k = Math.max(k, smooth(1, 0.55, q + ((p.y - y) / tall) ** 2));
    }
    return k;
  }
  lights() {
    const s = (this.sun = new THREE.DirectionalLight(PALETTE.golden.sun, PALETTE.golden.sunPower));
    s.castShadow = true;
    s.shadow.mapSize.set(2048, 2048);
    const c = s.shadow.camera;
    c.left = c.bottom = -78;
    c.right = c.top = 78;
    c.near = 1;
    c.far = 420;
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.09;
    s.shadow.radius = 2.2;
    this.hemi = new THREE.HemisphereLight(0x8fa8ff, 0xb07a6a, 1.15);
    this.rim = new THREE.DirectionalLight(PALETTE.golden.rim, PALETTE.golden.rimPower);
    this.scene.add(s, s.target, this.hemi, this.rim, this.rim.target);
    this.sunQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(SUN, new THREE.Vector3(), UP));
    this.sunQi = this.sunQ.clone().invert();
  }
  followSun(p: THREE.Vector3, fx: number, fz: number) {
    // shadow box tracks the skiff, snapped to texels so edges don't crawl
    const texel = 156 / this.sun.shadow.mapSize.x;
    _v1.set(p.x + fx * 34, p.y - 8, p.z + fz * 34).applyQuaternion(this.sunQi);
    _v1.x = Math.round(_v1.x / texel) * texel;
    _v1.y = Math.round(_v1.y / texel) * texel;
    _v1.applyQuaternion(this.sunQ);
    this.sun.target.position.copy(_v1);
    this.sun.position.copy(_v1).addScaledVector(SUN, 210);
  }

  /** Cool light that always sits behind the scene as the lens sees it, so every silhouette gets a bright edge against the fog. */
  followRim(cam: THREE.Camera) {
    const m = cam.matrixWorld.elements,
      x = -m[8],
      z = -m[10],
      L = len(x, z) || 1;
    this.rim.target.position.copy(cam.position);
    this.rim.position.set(
      cam.position.x + (x / L) * 60 + (z / L) * 26,
      cam.position.y + 34,
      cam.position.z + (z / L) * 60 - (x / L) * 26,
    );
  }

  /** Throws away the island that was just dealt for the ships, all that was made `from` there on, and builds the real one from numbers of its own. */
  private moor(dealt: Island, from: Record<'turf' | 'cliff' | 'ruin' | 'leaf' | 'glyph', number>) {
    for (const k of ['turf', 'cliff', 'ruin', 'leaf', 'glyph'] as const) this.still[k].length = from[k];
    this.rims.pop();
    const own = [this.rng, this.colliders, this.trees] as const,
      isl = moorage(dealt);
    this.dealt = dealt;
    this.on = isl;
    this.rng = seeded(7301);
    this.colliders = [];
    this.trees = [];
    this.terrain(isl);
    const words = buildMoorings(this, isl, this.still),
      map = this.bakeIsland(isl, FLEET.isle, from);
    this.still.glyph.push(words); // after the light is worked out, or theirs falls on the stones they stand on and drowns them
    this.fleet = { isl, hits: this.colliders, trees: this.trees };
    [this.rng, this.colliders, this.trees] = own;
    return map;
  }
  /** What stood on the map before that. */
  private before: [Collider[], Tree[]] = [[], []];
  /** Puts the ships' island where it belongs, with what stands on it. */
  private berth() {
    const { isl, hits, trees } = this.fleet,
      here = (q: { x: number; z: number; low: number }) => Math.abs(q.low - isl.base) < 14 && len(q.x - this.dealt!.x, q.z - this.dealt!.z) < this.dealt!.R * 1.2;
    this.before = [[...this.colliders], [...this.trees]];
    this.colliders.splice(0, Infinity, ...this.colliders.filter(c => !here(c)), ...hits);
    this.trees.splice(0, Infinity, ...this.trees.filter(t => !here(t)), ...trees);
    this.islands[FLEET.isle] = isl;
  }
  terrain(isl: Island) {
    const rng = this.rng,
      b = new GeoBatch(rng, SURFACE.turf.scale),
      u = new GeoBatch(rng, SURFACE.cliff.scale),
      seg = isl.shape ? 96 : isl.R > 30 ? 60 : 40,
      rings = isl.shape ? 30 : isl.R > 30 ? 17 : 11,
      cx = isl.x,
      cz = isl.z;
    const top = Array.from({ length: rings + 1 }, (_, i) =>
      Array.from({ length: seg }, (_, j) => {
        const a = ((j + (i % 2) * 0.5) / seg) * TAU,
          r = lerp(isl.hole, this.radiusAt(isl, a), Math.min((i / rings) ** 0.86, 0.9995));
        const x = cx + Math.cos(a) * r,
          z = cz + Math.sin(a) * r;
        return new THREE.Vector3(x, this.islandHeight(isl, x, z), z);
      }),
    );
    const depth = isl.depth,
      under = isl.R > 30 ? 9 : 6;
    const bot = Array.from({ length: under + 1 }, (_, i) =>
      Array.from({ length: seg }, (_, j) => {
        if (i === 0) return top[rings][j];
        const a = ((j + (rings % 2) * 0.5) / seg) * TAU,
          t = i / under,
          n = fbm(Math.cos(a) * 3.4 + isl.seed * 2, Math.sin(a) * 3.4 + t * 2.2);
        const r = Math.max(this.radiusAt(isl, a) * (1 - t) ** 0.62 * (0.8 + n * 0.42) + 0.3, isl.hole);
        return new THREE.Vector3(
          cx + Math.cos(a) * r,
          isl.base - depth * t ** 1.15 * (0.75 + n * 0.5) - 0.6,
          cz + Math.sin(a) * r,
        );
      }),
    );
    if (isl.hole) for (let k = 1; k <= 5; k++) bot.push(bot[under].map((p, j) => p.clone().lerp(top[0][j], k / 5))); // the shaft wall, back up to the rim
    const [, , , ro, de] = WorldBuilder.TURF[isl.kind],
      rock = new THREE.Color(ro),
      deep = new THREE.Color(de);
    const c = new THREE.Color(),
      n = new THREE.Vector3(),
      m = new THREE.Vector3();
    const face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, isTop: boolean) => {
      n.crossVectors(_v1.subVectors(q, p), _v2.subVectors(r, p)).normalize();
      m.copy(p)
        .add(q)
        .add(r)
        .multiplyScalar(1 / 3);
      if (isTop) this.turfColour(isl, m.x, m.y, m.z, n.y, c);
      else c.copy(rock).lerp(deep, smooth(isl.base - 1.5, isl.base - 1.5 - depth * 0.75, m.y));
      c.multiplyScalar(1 + (rng() - 0.5) * 0.16);
      (isTop ? b : u).tri(p, q, r, c);
    };
    const skin = (rows: THREE.Vector3[][], isTop: boolean) => {
      for (let i = 0; i < rows.length - 1; i++)
        for (let j = 0; j < seg; j++) {
          const k = (j + 1) % seg,
            a = rows[i],
            d = rows[i + 1];
          if (isTop && i % 2) {
            face(a[j], a[k], d[k], isTop);
            face(a[j], d[k], d[j], isTop);
          } else {
            face(a[j], a[k], d[j], isTop);
            face(a[k], d[k], d[j], isTop);
          }
        }
    };
    skin(top, true);
    skin(bot, false);
    this.still[isl.kind === 'shelf' ? 'cliff' : 'turf'].push(b.build());
    this.still.cliff.push(u.build());
    if (isl.kind === 'shelf' || isl.base < 4) return;
    this.rims.push({ isl, row: top[rings] });
  }
  /** Where each island's top ends, for the grass that hangs there once it is known where the waterfalls run off. */
  private rims: { isl: Island; row: THREE.Vector3[] }[] = [];
  /** Grass hangs over the edges all the way round, so that no one can see that an edge is a row of straight lines. It stops at both sides of
      a waterfall: the water runs close over the rim, and what stands up there would show through it. */
  private hangGrass() {
    const c = new THREE.Color();
    for (const { isl, row } of this.rims) {
      const fringe = new Leaves(),
        q = seeded(isl.seed * 977 + 5),
        seg = row.length,
        falls = this.falls.filter(f => f.isl === isl),
        WET = 3.15; // half the width of the water at the lip, and a little over
      for (let j = 0; j < seg; j++)
        for (let k = 0; k < 2; k++) {
          const p = row[j],
            e = row[(j + 1) % seg],
            at = p.clone().lerp(e, (k + 0.25 + q() * 0.5) / 2),
            out = new THREE.Vector3(at.x - isl.x, 0, at.z - isl.z).normalize(),
            along = _v1.subVectors(e, p).multiplyScalar(0.34 + q() * 0.12).clone(),
            wide = along.length(),
            [long, drop, light] = [0.5 + q() * 0.4, -1.6 - q() * 2.2, 0.8 + q() * 0.35];
          this.turfColour(isl, at.x + out.x * -5, isl.base + 4, at.z + out.z * -5, 1, c);
          let dry = true;
          for (const f of falls) {
            const side = (at.z - isl.z) * f.c - (at.x - isl.x) * f.s,
              off = Math.abs(side);
            if ((at.x - isl.x) * f.c + (at.z - isl.z) * f.s < 0 || off - wide > WET) continue;
            // only as much of it as is beside the water
            const left = (off + wide - WET) / 2;
            if (left < 0.25) {
              dry = false;
              break;
            }
            at.addScaledVector(_v2.set(-f.s, 0, f.c), Math.sign(side) * (WET + left - off));
            along.multiplyScalar(left / wide);
          }
          if (dry) fringe.card('fringe', at.addScaledVector(out, 0.12).add(_v2.set(0, 0.5, 0)), out.clone().multiplyScalar(long).setY(drop), along, _v2.set(out.x, 0.8, out.z).normalize(), c.multiplyScalar(light), 1);
        }
      this.still.leaf.push(isleOf(fringe.build(), this.islands.indexOf(isl)));
    }
    this.rims = [];
  }
  /** Colour of an island's top at a point, as terrain() paints it. `up` is how level the ground is there. */
  private turfColour(isl: Island, x: number, y: number, z: number, up: number, c: THREE.Color) {
    const [ga, gb, sa] = WorldBuilder.TURF[isl.kind];
    c.setHex(ga).lerp(_c2.setHex(gb), smooth(0.32, 0.68, fbm(x * 0.045 + 9, z * 0.045)));
    return c.lerp(
      _c2.setHex(sa),
      Math.max(smooth(isl.base + 3.4, isl.base + 1, y) * (isl.kind === 'mid' ? 1 : 0.6), smooth(0.93, 0.82, up)),
    );
  }
  /** Grass, grass, sand, rock and deep rock for each kind of island. */
  private static readonly TURF = {
    mid: [0x9aa04a, 0x5f8a4c, 0xb9a656, 0x9c7768, 0x54456b],
    sky: [0xb9b26a, 0x7fa07a, 0xe6d3b4, 0xb09aa8, 0x6d6396],
    shelf: [0x8d6e74, 0x745a6c, 0x9a7470, 0x7d6272, 0x5a4058],
  };
  /** Bakes one island's light from the scenery just built on it (everything in `still` from `from` on), and marks that
      scenery as belonging to island `i`. */
  private bakeIsland(isl: Island, i: number, from: Record<'turf' | 'cliff' | 'ruin' | 'leaf' | 'glyph', number>) {
    const since = (k: keyof typeof from) => this.still[k].slice(from[k]),
      ruin = since('ruin'),
      solids = [...ruin, ...since('leaf')].map(g => g.attributes.position.array as Float32Array),
      top = (x: number, z: number) => {
        const dx = x - isl.x,
          dz = z - isl.z,
          d2 = dx * dx + dz * dz;
        if (d2 >= isl.reach || d2 < isl.hole * isl.hole) return -Infinity;
        const out = this.outAt(isl, dx, dz, d2);
        return out < 1 ? this.topAt(isl, x, z, out, Math.sqrt(d2)) : -Infinity;
      },
      map = bakeIsle({
        x: isl.x,
        z: isl.z,
        half: Math.sqrt(isl.reach) + 4,
        ground: [isl.base - 2, isl.rise + 8],
        top,
        solids,
        runes: since('glyph').flatMap(g => Array.from(g.attributes.position.array)),
      });
    if (ruin.length) {
      // creases and joints: a block model of what stands here, with the ground under it
      const all = new Float32Array(solids.reduce((n, p) => n + p.length, 0));
      let o = 0;
      for (const p of solids) {
        all.set(p, o);
        o += p.length;
      }
      const blocks = Voxels.around(all, 0.6);
      blocks.floor((x, z) => heightAt(map, x, z));
      blocks.addTriangles(all);
      for (const g of ruin) dressGeometry(g, { edge: 0.6, shade: blocks.shadeMesh(g.attributes.position.array, undefined, 5), gold: g.userData.gold });
    }
    for (const k of ['turf', 'cliff', 'ruin', 'leaf'] as const) for (const g of since(k)) isleOf(g, i);
    return map;
  }
  /** Points everything that moves at the island under the player. Called every frame. */
  lightAt(p: THREE.Vector3) {
    lightNear(p.x, p.y, p.z);
  }

  /* ---- ruin kit ---- */
  stone() {
    return CARVED.stone[(this.rng() * STONE.length) | 0];
  }
  column(b: GeoBatch, x: number, z: number, h: number, r: number, broken: boolean) {
    const y = this.lay(x, z) - 0.5,
      o = { rough: 0.1, ao: 0.3, moss: 0.55 };
    b.add(box(r * 3.5, 0.9, r * 3.5), M(x, y + 0.45, z), this.stone(), o);
    b.add(box(r * 2.9, 0.6, r * 2.9), M(x, y + 1.2, z), this.stone(), o);
    let at = y + 1.5;
    const drums = Math.max(2, Math.round(h / 2.6));
    for (let i = 0; i < drums; i++) {
      const dh = h / drums,
        k = 1 - (0.16 * i) / drums,
        last = broken && i === drums - 1;
      b.add(
        cyl(r * (k - 0.02), r * k, dh * 0.97, 10),
        M(
          x + (this.rng() - 0.5) * 0.16,
          at + dh / 2,
          z + (this.rng() - 0.5) * 0.16,
          last ? 0.09 : 0,
          this.rng() * 6,
          last ? 0.1 : 0,
        ),
        this.stone(),
        { rough: last ? 0.5 : 0.1, ao: i ? 0.08 : 0.3, moss: 0.5 },
      );
      at += dh;
    }
    if (!broken) {
      b.add(cyl(r * 1.45, r * 0.84, 0.9, 10), M(x, at + 0.4, z), this.stone(), { ...o, gold: 1 }); // a gilded capital, where the patina shader draws it
      b.add(box(r * 3.1, 0.55, r * 3.1), M(x, at + 1.05, z), this.stone(), o);
    } else {
      const a = this.rng() * TAU,
        d = r * 3 + 1.4,
        fx = x + Math.cos(a) * d,
        fz = z + Math.sin(a) * d;
      b.add(cyl(r * 0.85, r * 0.85, 2, 10), M(fx, this.lay(fx, fz) + r * 0.55, fz, 0, a, Math.PI / 2), this.stone(), {
        rough: 0.2,
        ao: 0.25,
        moss: 0.5,
      });
    }
    this.collide(x, z, r * 1.35, at + 1);
    return at + 1.3;
  }
  /** How many tall stones have been put up, so that they don't all say the same. */
  private told = 0;
  monolith(b: GeoBatch, g: GeoBatch, x: number, z: number, h: number, r: number, dark = false) {
    const y = this.lay(x, z) - 0.6,
      spin = this.rng() * TAU,
      o = { rough: 0.16, ao: 0.28, moss: 0.6 };
    for (let i = 0; i < 3; i++) {
      const w = r * (3.5 - i * 0.62);
      b.add(box(w, 0.8, w), M(x, y + 0.4 + i * 0.75, z, 0, spin), this.stone(), o);
    }
    const lean = (this.rng() - 0.5) * 0.07,
      mat = M(x, y + 2.1 + h / 2, z, lean, spin, lean);
    b.add(cyl(r * 0.78, r * 1.12, h, 4), mat.clone().multiply(M(0, 0, 0, 0, Math.PI / 4)), dark ? 0x2b2c50 : 0xbfa58c, {
      rough: 0.3,
      ao: 0.35,
    });
    b.add(
      cyl(0.02, r * 0.78, r * 0.9, 4),
      mat.clone().multiply(M(0, h / 2 + r * 0.45, 0, 0, Math.PI / 4)),
      dark ? 0x5a4a80 : 0xcab096,
      {
        rough: 0.1,
        gold: 1, // and a gilded tip
      },
    );
    // what it says: a word down every face
    for (let s = 0; s < 4; s++) {
      let yy = -h * 0.3;
      while (yy < h * 0.36) {
        const len = 0.8 + this.rng() * 1.1;
        this.rng();
        const kind = this.rng();
        dealt(g.rng, kind >= 0.3 && kind < 0.55 ? 24 : 36);
        yy += len + 0.75;
      }
    }
    const lines = CUT.TALL[dark ? (y < -60 ? 'deep' : 'high') : 'low'],
      words = lines[this.told++ % lines.length].split(' '),
      most = Math.max(...words.map(w => w.length)),
      size = Math.min(r * 0.34, (h * 0.68) / (most * 3.05));
    apart(g, () => {
      for (let s = 0; s < 4; s++)
        inscribe(g, words[s], mat.clone().multiply(M(0, 0, 0, 0, (s * Math.PI) / 2)).multiply(M(0, h * 0.02, 0.946 * r * 0.7071 + 0.06, -Math.atan((0.34 * r * 0.7071) / h))), { size, down: true, deep: 0.36, extra: { jitter: 0.3 } });
    });
    this.collide(x, z, r * 1.25, y + h + 3);
    this.colliders[this.colliders.length - 1].mono = true;
  }
  cypress(into: Leaves | null, x: number, z: number, h: number) {
    const y = this.lay(x, z) - 0.2,
      r = h * 0.13,
      tint = [0x3f6b4c, 0x4c7750, 0x35604c, 0x6b7f45][(this.rng() * 4) | 0],
      q = seeded(Math.round(x * 31 + z * 57));
    for (let k = 93; k > 0; k--) this.rng(); // what it took when it was turned on a lathe: the rest of the map is dealt from the same numbers
    if (into) {
      into.cypress(x, y, z, h, tint, q);
      for (let k = 0; k < 2; k++) {
        const a = q() * TAU,
          d = 0.9 + q() * 1.3;
        into.bush(x + Math.cos(a) * d, this.lay(x + Math.cos(a) * d, z + Math.sin(a) * d) - 0.1, z + Math.sin(a) * d, 0.55 + q() * 0.55, [0x6f8f45, 0x5a8248, 0x8a9a4a][(q() * 3) | 0], q, 11);
      }
    }
    this.trees.push({ x, z, low: y, top: y + h, r: r * 0.8, cool: 0 });
  }
  spot(isl: Island, rmin: number, rmax: number, clear: number) {
    // rejection-sample a clear place on an island
    for (let i = 0; i < 40; i++) {
      const a = this.rng() * TAU,
        r = this.radiusAt(isl, a) * lerp(rmin, rmax, this.rng()),
        x = isl.x + Math.cos(a) * r,
        z = isl.z + Math.sin(a) * r;
      if (this.free(x, z, clear)) return [x, z];
    }
    return null;
  }
  ruins(isl: Island, i: number) {
    const b = new GeoBatch(this.rng),
      g = new GeoBatch(this.rng),
      leaf = new Leaves(),
      rubble = new GeoBatch(seeded(3000 + i), SURFACE.cliff.scale),
      rng = this.rng,
      sky = isl.kind === 'sky',
      shelf = isl.kind === 'shelf',
      big = i === 0;
    b.patina = true;
    g.lit = false;
    // the Sun Gate is a piece of its own, as it only stands there during a run
    const [arch, arches] = [new GeoBatch(this.rng), new GeoBatch(this.rng)];
    arch.patina = true;
    arches.lit = false;
    if (big) {
      this.sunGate(arch, arches);
      this.shaftRim(b, g, isl);
    }
    // colonnade arc with a surviving lintel or two
    const a0 = [2.45, 2.7, 2.2, 0.3, 2.9, -0.2, 1.5, 0.4, 0][i] ?? rng() * TAU,
      rad = isl.R * (big ? 0.66 : 0.56),
      n = big ? 9 : sky ? (isl.R > 28 ? 5 : 3) : 6;
    // what stands in the way of a portal is thrown away. It is made first all the same: the rest of the map is dealt from the
    // same numbers, and must not move with it
    const from = { stones: this.colliders.length, trees: this.trees.length },
      spare = new GeoBatch(this.rng),
      dark = new GeoBatch(this.rng),
      pebble = new GeoBatch(this.rng),
      shut: Collider[] = [],
      felled: Tree[] = [];
    let gone = 0;
    let prev = null;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k - n / 2) * (big ? 0.2 : 0.3),
        x = isl.x + Math.cos(a) * rad,
        z = isl.z + Math.sin(a) * rad;
      if (!this.free(x, z, 0)) {
        prev = null;
        continue;
      }
      const broken = rng() < 0.42,
        off = this.inTheWay(i, x, z, 2.5),
        topY = this.column(off ? spare : b, x, z, broken ? 2.5 + rng() * 4 : 9, 0.95, broken);
      if (off) shut.push(this.colliders[this.colliders.length - 1]);
      if (prev && !broken && Math.abs(topY - prev[1]) < 2.4) {
        const dx = x - prev[0],
          dz = z - prev[2],
          L = len(dx, dz);
        (off || this.inTheWay(i, prev[0], prev[2], 2.5) ? spare : b).add(
          box(L + 1.6, 1.3, 2.1),
          M(
            (x + prev[0]) / 2,
            (topY + prev[1]) / 2 + 0.5,
            (z + prev[2]) / 2,
            0,
            -Math.atan2(dz, dx),
            Math.atan2(topY - prev[1], L),
          ),
          this.stone(),
          { rough: 0.16, moss: 0.8 },
        );
      }
      prev = broken ? null : [x, topY, z];
    }
    for (let k = 0, m = big ? 5 : i === 1 ? 1 : sky ? (isl.R > 28 ? 6 : 2) : 3; k < m; k++) {
      const s = this.spot(isl, big ? 0.42 : 0.34, 0.8, sky ? 1 : 3);
      if (!s) continue;
      const off = this.inTheWay(i, s[0], s[1], 3.5);
      this.monolith(off ? spare : b, off ? dark : g, s[0], s[1], sky ? 15 + rng() * (isl.R > 28 ? 22 : 11) : 9 + rng() * 7, 2 + rng() * 0.6, sky || shelf); // the sky islands carry the tall dark spires
      if (off) shut.push(this.colliders[this.colliders.length - 1]);
      if (off) gone++;
    }
    for (let k = 0, m = big ? 26 : shelf ? 0 : sky ? 4 : 13; k < m; k++) {
      const s = this.spot(isl, 0.5, 0.9, -2.6);
      if (!s) continue;
      const off = this.inTheWay(i, s[0], s[1], 2) || this.inLair(s[0], s[1], 3);
      this.cypress(off ? null : leaf, s[0], s[1], 6 + rng() * 6.5);
      if (off) felled.push(this.trees[this.trees.length - 1]);
    }
    for (let k = 0, m = big ? 44 : sky ? 7 : 20; k < m; k++) {
      const a = rng() * TAU,
        r = this.radiusAt(isl, a) * (0.25 + rng() * 0.68) + isl.hole * 0.3,
        x = isl.x + Math.cos(a) * r,
        z = isl.z + Math.sin(a) * r,
        s = 0.35 + rng() * 0.95;
      const [ax, ay] = [rng() * 6, rng() * 6],
        hue = shelf ? 0x8d6e74 : rng() < 0.5 ? 0xbd9c86 : this.stone();
      // the numbers are dealt as they were to the plain twelve-sided stones these were at first, so that nothing else moves
      pebble.add(new THREE.DodecahedronGeometry(s, 0), M(x, this.lay(x, z) + s * 0.15, z, ax, ay, 0, 1, 0.7, 1), hue, { rough: 0.2, moss: 0.6 });
      rubble.add(boulder((k % 5) + 2, 9, s > 1.15 ? 2 : s > 0.4 ? 1 : 0), M(x, this.lay(x, z) + s * 0.1, z, ax, ay, 0, s * 1.12, s * 0.95, s * 1.12), hue, { sharp: 40 });
    }
    for (const c of shut) this.colliders.splice(this.colliders.indexOf(c), 1);
    for (const t of felled) this.trees.splice(this.trees.indexOf(t), 1);
    if (gone && i) this.flank(isl, i, b, g, gone, sky);
    const loose = GONE.includes(i),
      stones = b.build(),
      carved = g.pos.length > 0, // asked first, as building empties it
      marks = g.build();
    if (loose) for (const c of this.colliders.slice(from.stones)) this.loose.add(c);
    if (loose) for (const t of this.trees.slice(from.trees)) this.loose.add(t);
    this.still.ruin.push(stones);
    if (big) {
      this.arch = [arch.build(), arches.build()];
      this.still.ruin.push(this.arch[0]);
    }
    if (!leaf.empty) this.still.leaf.push(leaf.build());
    if (rubble.pos.length) this.still.cliff.push(rubble.build());
    if (carved && !loose) this.still.glyph.push(marks);
  }
  /** What of a world has come to lie on the island its ring stands on: a sheet of sand or snow over the old ground, and stones half buried in that. */
  private strew(isl: Island) {
    const { seep } = isl;
    if (!seep || !drifts(seep)) return;
    const [long, wide] = seep.reach,
      b = new GeoBatch(seeded(5100 + seep.door), SURFACE.turf.scale),
      c = new THREE.Color(),
      ROWS = 20,
      N = 56,
      at = (i: number, j: number) => {
        const a = ((j + (i % 2) * 0.5) / N) * TAU,
          k = (i / ROWS) * 1.12,
          [x, z] = seepSpot(seep, [Math.cos(a) * long * k, Math.sin(a) * wide * k]);
        return new THREE.Vector3(x, this.islandHeight(isl, x, z) + drift(seep, x, z) + lerp(0.05, -0.5, smooth(0.86, 1.1, k)), z); // it ends under the grass
      },
      rows = Array.from({ length: ROWS + 1 }, (_, i) => Array.from({ length: N }, (_, j) => at(i, j))),
      face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => {
        this.turfColour(isl, (p.x + q.x + r.x) / 3, isl.base + 4, (p.z + q.z + r.z) / 3, 1, c);
        b.tri(p, q, r, c);
      };
    b.crisp = 180;
    for (let i = 0; i < ROWS; i++)
      for (let j = 0; j < N; j++) {
        const k = (j + 1) % N,
          [a, d] = [rows[i], rows[i + 1]];
        // seen from above, out and then round is the same way round as on the island's own top
        if (i % 2) (face(a[j], d[k], a[k]), face(a[j], d[j], d[k]));
        else (face(a[j], d[j], a[k]), face(a[k], d[j], d[k]));
      }
    this.still.turf.push(b.build());
    if (seep.kind !== SAND) return;
    // a column that leans out of the sand, one that has gone down in it, and the head of a third
    const s = new GeoBatch(seeded(5200 + seep.door)),
      tones = CARVED.stone,
      put = (out: number, side: number, up: number, lean: number, turn: number) => {
        const [x, z] = seepSpot(seep, [out, side]);
        return M(x, this.islandHeight(isl, x, z) + drift(seep, x, z) + up, z, 0, turn).multiply(M(0, 0, 0, 0, 0, lean));
      },
      shaft = (m: THREE.Matrix4, r: number, drums: number, head: boolean) => {
        for (let i = 0; i < drums; i++) s.add(cyl(r * (0.98 - i * 0.03), r * (1 - i * 0.03), 1.95, 12), m.clone().multiply(M((i % 2 ? 0.05 : -0.05) * r, i * 2, 0, 0, i * 1.3)), tones[i % 4], { rough: 0.08, moss: 0 });
        if (!head) return;
        s.add(cyl(r * 1.5, r * 0.86, 0.9, 12), m.clone().multiply(M(0, drums * 2 - 0.55)), tones[0], { rough: 0.06, gold: 1 });
        s.add(box(r * 3.2, 0.6, r * 3.2), m.clone().multiply(M(0, drums * 2 + 0.15)), tones[1], { rough: 0.1 });
      },
      yaw = Math.atan2(isl.x - PORCH.x, isl.z - PORCH.z);
    s.patina = true;
    shaft(put(12.5, -17, -1.6, -0.34, yaw), 1.15, 5, true);
    shaft(put(20.5, -8.5, 0.1, Math.PI / 2 + 0.12, yaw + 0.7), 1, 3, false);
    shaft(put(-13, -17.5, -1.2, 0.2, yaw + 2), 1.05, 3, false);
    shaft(put(24.5, 6.5, -0.15, Math.PI / 2 - 0.2, yaw - 0.9), 1.1, 1, false);
    this.still.ruin.push(s.build());
    for (const [out, side, r, tall] of [[13, -17.6, 1.7, 8.2], [-13, -17.5, 1.5, 4.4]]) {
      const [x, z] = seepSpot(seep, [out, side]),
        y = this.islandHeight(isl, x, z);
      this.strewn.push({ x, z, r, low: y - 3, top: y + tall, nm: 0, mono: false });
    }
  }
  /** What of that a ship can run into. The rest of the map is laid out before anybody is told of it, so that none of it moves. */
  private readonly strewn: Collider[] = [];
  /** The ground of the island a ring stands on, whatever else is over or under it. */
  ringGround(door: number, x: number, z: number) {
    return this.islandHeight(this.islands[PORTALS[door].isle], x, z);
  }
  /** Whether something this wide would stand where the Dragon lies: its body and folded wings, its neck and its tail. */
  private inLair(x: number, z: number, r: number) {
    return [...LAIRS, ...LAWNS].some(([X, Z, yaw]) => {
      const dx = x - X,
        dz = z - Z,
        along = dx * Math.sin(yaw) + dz * Math.cos(yaw),
        side = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
      return along > -52 - r && along < 38 + r && side < (Math.abs(along + 5) < 22 ? 14 : 4) + r;
    });
  }
  /** Whether something this wide would stand in the way of island `i`'s portal, from either side of it, or in its ring. Round the
      forge, the tutorial's obelisk and the way into the fox's wood it is whatever would stand close by. */
  private inTheWay(i: number, x: number, z: number, r: number) {
    const p = PORTALS.find(q => q.isle === i),
      isl = this.islands[i];
    if (i === CRACK.isle) return len(x - CRACK.x, z - CRACK.z) < CRACK.clear + r;
    if (i === PRIMER.isle || i === FORGE.isle) return len(x - isl.x, z - isl.z) < (i === FORGE.isle ? FORGE.clear : 17) + r;
    if (!p) return false;
    const a = i ? Math.atan2(PORCH.x - isl.x, PORCH.z - isl.z) : 0,
      dx = x - isl.x,
      dz = z - (i ? isl.z : this.gate.z),
      side = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)),
      across = Math.abs(dx * Math.cos(a) - dz * Math.sin(a));
    return across < 17 * p.size + r || (side < 5.5 * p.size + r && across < 24 * p.size + r);
  }
  /** The tall stones that stood in a portal's way, set up again on either side of its back. */
  private flank(isl: Island, i: number, b: GeoBatch, g: GeoBatch, count: number, sky: boolean) {
    const own = [this.rng, b.rng, g.rng] as const,
      rng = (this.rng = b.rng = g.rng = seeded(700 + i)),
      back = Math.atan2(isl.z - PORCH.z, isl.x - PORCH.x);
    for (const [turn, far] of [[1.1, 0.84], [-1.1, 0.84], [0.85, 0.86], [-0.85, 0.86], [1.25, 0.68], [-1.25, 0.68]]) {
      const x = isl.x + Math.cos(back + turn) * isl.R * far,
        z = isl.z + Math.sin(back + turn) * isl.R * far,
        y = this.lay(x, z);
      if (!count || this.inTheWay(i, x, z, 2.5) || this.colliders.some(c => Math.abs(c.low - y) < 26 && len(c.x - x, c.z - z) < c.r + 5)) continue;
      this.monolith(b, g, x, z, sky ? 15 + rng() * 11 : 9 + rng() * 7, 2 + rng() * 0.4, sky);
      count--;
    }
    [this.rng, b.rng, g.rng] = own;
  }
  /** A worn kerb of carved blocks around the mouth of the shaft. */
  shaftRim(b: GeoBatch, g: GeoBatch, isl: Island) {
    const n = 18,
      R = isl.hole + 1.5;
    for (let k = 0; k < n; k++) {
      if (k % 6 === 4) continue; // a few have fallen in
      const a = ((k + 0.5) / n) * TAU,
        x = isl.x + Math.cos(a) * R,
        z = isl.z + Math.sin(a) * R,
        tall = k % 3 === 0,
        h = tall ? 2.7 : 1.4,
        y = this.lay(x, z) - 0.5,
        at = M(x, y + h / 2, z, 0, -a + Math.PI / 2 + ((k % 4) - 1.5) * 0.03);
      b.add(box(((TAU * R) / n) * 0.9, h, 2.4), at, this.stone(), { rough: 0.22, ao: 0.3, moss: 0.6 });
      dealt(g.rng, 24);
      const words = CUT.SHAFT.split(' '),
        nth = (from: number) => ((from + 18) % 18) - Math.floor(((from + 18) % 18) / 6);
      apart(g, () => {
        for (const s of [0, 1]) inscribe(g, words[s ? nth(k - 5) : nth(3 - k)], at.clone().multiply(M(0, 0, 0, 0, s * Math.PI)).multiply(M(0, tall ? 0.35 : 0.2, 1.26)), { size: tall ? 0.52 : 0.32, room: ((TAU * R) / n) * 0.8, deep: 0.3 });
      });
    }
  }
  gateRing!: EnergyRing;
  /** The Sun Gate as you see it, its two feet, and whether it is there to be flown into. */
  private readonly gateway = new THREE.Group();
  private arch!: readonly [stone: THREE.BufferGeometry, runes: THREE.BufferGeometry];
  private readonly sockets: Collider[] = [];
  private stands = true;
  /** The great rings you can fly into, the Sun Gate first: where, which way each faces, and its size beside the Sun Gate. */
  hoops: Hoop[] = [];
  sunGate(b: GeoBatch, g: GeoBatch) {
    // the landmark: a colossal broken ring you can fly through, stood in the break in the volcano's rim at the back
    const R = 21,
      { y: cy, z } = SUN_GATE,
      n = 30,
      line = sides(CUT.GATE, 25, 7);
    this.gate = { x: 0, y: cy, z };
    this.hoops.push(...ARCH);
    for (let i = 0; i < n; i++) {
      if (i >= 5 && i <= 9) continue; // the crown is missing
      const a = ((i + 0.5) / n) * TAU,
        w = ((TAU * R) / n) * 0.95,
        d = i % 5 === 0 ? 6.4 : 5.2,
        off = i === 4 ? -0.12 : i === 10 ? 0.12 : 0;
      b.add(
        box(w, i % 5 === 0 ? 5.6 : 4.6, d),
        M(Math.cos(a) * R, cy + Math.sin(a) * R, z, 0, 0, a - Math.PI / 2 + off),
        this.stone(),
        { rough: 0.28, ao: 0.1, jitter: 0.05, moss: 0.5 },
      );
      dealt(g.rng, 24);
      apart(g, () => {
        for (const s of [0, 1]) carved(g, line[s ? (34 - i) % 30 : (i + 20) % 30], M(Math.cos(a) * R, cy + Math.sin(a) * R, z, 0, 0, a + Math.PI / 2 + off).multiply(M(0, 0, 0, 0, s * Math.PI)).multiply(M(0, 0, d / 2 + 0.08, 0, 0, 0, 1.05, 1.05, 1)), 0xffffff, 0.4);
      });
    }
    for (const s of [-1, 1]) {
      const foot = Math.max(this.peak.height(s * 18.5, z), -10);
      b.add(box(9, 7, 10), M(s * 18.5, foot - 1.4, z), this.stone(), { rough: 0.3, ao: 0.3, moss: 0.7 });
      b.add(box(6.5, 3, 8), M(s * 19, foot + 3, z), this.stone(), { rough: 0.3, moss: 0.5 });
      this.collide(s * 18.5, z, 4.4, foot + 6, foot - 5); // the ring above it has its own test
      this.sockets.push(this.colliders[this.colliders.length - 1]);
    }
  }

  /* ---- energy rings ---- */
  addRing(x: number, y: number, z: number, yaw: number, R: number, { gate = false, climb = false } = {}) {
    const ring: EnergyRing = {
      x,
      y,
      z,
      yaw,
      R,
      gate,
      climb,
      nx: Math.sin(yaw),
      nz: Math.cos(yaw),
      cool: 0,
      side: 0,
      pulse: 0,
      disc: null,
      stone: null,
      glow: null,
    };
    this.rings.push(ring);
    return ring;
  }
  planRings() {
    for (const lap of LAPS)
      lap.at.forEach((_, i) => {
        const [x, y, z] = onLap(lap, i),
          end = lap.at.length - 1,
          [ax, , az] = onLap(lap, lap.loop ? i - 1 : Math.max(0, i - 1)),
          [bx, , bz] = onLap(lap, lap.loop ? i + 1 : Math.min(end, i + 1));
        this.addRing(x, y, z, Math.atan2(bx - ax, bz - az), 7.4, { climb: !lap.loop });
      });
    for (const [i, j] of SPANS) {
      const a = this.islands[i],
        b = this.islands[j],
        dx = b.x - a.x,
        dz = b.z - a.z,
        L = len(dx, dz),
        t = Math.atan2(dz, dx),
        m = (this.radiusAt(a, t) + (L - this.radiusAt(b, t + Math.PI))) / 2 / L;
      // between islands at very different heights it rides higher, so the line through it clears the upper one
      this.addRing(a.x + dx * m, lerp(a.base, b.base, 0.5) + 6 + Math.max(0, Math.abs(a.base - b.base) - 14), a.z + dz * m, Math.atan2(dx, dz), 7.4);
    }
    this.gateRing = this.addRing(SUN_GATE.x, SUN_GATE.y, SUN_GATE.z, 0, 18, { gate: true });
  }
  planHazards() {
    this.gates = [];
    for (const [i, j, w] of [
      [2, 0, 1.05],
      [3, 0, -1.2],
      [4, 0, 1.3],
      [7, 0, -1.1],
    ]) {
      const a = this.islands[i],
        b = this.islands[j],
        dx = b.x - a.x,
        dz = b.z - a.z,
        L = len(dx, dz),
        t = Math.atan2(dz, dx),
        m = (this.radiusAt(a, t) + L - FLANK) / 2 / L;
      const x = a.x + dx * m,
        z = a.z + dz * m;
      const yaw = Math.atan2(dx, dz) + Math.PI / 2; // between the volcano and another island, across the way round it
      this.gates.push({
        x,
        z,
        y: lerp(a.base, b.base, m) + 6,
        yaw,
        spin: w,
        nx: Math.sin(yaw),
        nz: Math.cos(yaw),
        ang: 0,
        side: 0,
        hit: false,
        cross: false,
        ring: null,
        rot: null,
      });
    }
  }
  /** Inside the stone of a great ring, the Sun Gate's or a portal's, or in the glass of one that is shut. `pad` narrows the test. */
  inGate(x: number, y: number, z: number, pad = 1.3) {
    for (const h of this.hoops) {
      const dx = x - h.x,
        dz = z - h.z,
        dy = (y - h.y) / h.size,
        across = (dx * h.nz - dz * h.nx) / h.size;
      const deep = Math.abs(dx * h.nx + dz * h.nz) / h.size;
      if (deep > GATE.depth - pad) continue;
      if (h.shut && deep < 1.1 && len(across, dy) < GATE.R) return true;
      if (Math.abs(len(across, dy) - GATE.R) < GATE.half - pad && !(dy > 0 && Math.abs(across) < dy * GATE.crown)) return true;
    }
    return false;
  }
  /** Each island gets a stream on whichever side is furthest from the flight lanes. */
  planFalls() {
    this.islands.forEach((isl, i) => {
      if (isl.kind === 'shelf' || (isl.kind === 'sky' && i % 2)) return;
      const lanes: number[] = [];
      for (const [a, b] of LINKS)
        if (a === i || b === i) {
          const o = this.islands[a === i ? b : a];
          lanes.push(Math.atan2(o.z - isl.z, o.x - isl.x));
        }
      if (!lanes.length) lanes.push(0);
      for (const g of this.gates)
        if (len(g.x - isl.x, g.z - isl.z) < isl.R + 30) lanes.push(Math.atan2(g.z - isl.z, g.x - isl.x));
      const score = (a: number) => Math.min(...lanes.map(l => Math.abs(wrapAngle(a - l)))),
        picks: number[] = [];
      for (let n = 0; n < (i === 0 ? 2 : 1); n++) {
        let best = 0,
          bs = -1;
        for (let k = 0; k < 48; k++) {
          const a = (k / 48) * TAU,
            q = Math.min(score(a), ...picks.map(p => Math.abs(wrapAngle(a - p)) * 0.5));
          if (q > bs) {
            bs = q;
            best = a;
          }
        }
        picks.push(best);
      }
      for (const a of picks) {
        const R = this.radiusAt(isl, a),
          c = Math.cos(a),
          s = Math.sin(a);
        const drop = isl.base - CFG.seaY + 4; // every one of them reaches the clouds, and ends just under the top of them
        this.falls.push({ isl, a, R, c, s, x: isl.x + c * (R + 5), y: CFG.seaY, z: isl.z + s * (R + 5), drop });
        this.feet.push(new THREE.Vector2());
        for (let k = 0.55; k < 1; k += 0.14) this.keep(isl.x + c * R * k, isl.z + s * R * k, 3.2, isl.base + 20);
      }
    });
  }
  buildRings() {
    const b = new GeoBatch(this.rng),
      n = 16;
    b.patina = true;
    for (let i = 0; i < n; i++) {
      if (i === 6) continue;
      const a = ((i + 0.5) / n) * TAU,
        big = i % 4 === 0;
      b.add(
        box(((TAU * 8.6) / n) * 0.88, big ? 2.2 : 1.5, big ? 2.2 : 1.6),
        M(Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0, 0, 0, a - Math.PI / 2 + ((i % 3) - 1) * 0.04),
        this.stone(),
        { rough: 0.16, moss: 0.3 },
      );
    }
    // gold bands round the big stones and a gold line round the inside of the rest; a rune on both faces of each small one.
    // These draw their numbers from elsewhere, so that they don't move the map
    const seed = b.rng,
      runes = new GeoBatch(seeded(89)),
      READ = [1, 2, 3, 5, 7, 9, 10, 11, 13, 14, 15]; // the stones that have one, in the order they are read from behind
    runes.lit = false;
    b.rng = seeded(88);
    for (let i = 0; i < n; i++) {
      if (i === 6) continue;
      const a = ((i + 0.5) / n) * TAU,
        big = i % 4 === 0,
        at = M(Math.cos(a) * 8.6, Math.sin(a) * 8.6, 0, 0, 0, a - Math.PI / 2 + ((i % 3) - 1) * 0.04),
        wide = ((TAU * 8.6) / n) * 0.88;
      if (big) for (const s of [-1, 1]) b.add(box(0.34, 2.36, 2.36), at.clone().multiply(M(s * 0.86, 0, 0)), 0xe0a356, { gold: 1 });
      else b.add(box(wide * 0.96, 0.16, 1.76), at.clone().multiply(M(0, -0.62, 0)), 0xe0a356, { gold: 1 });
      if (big) b.add(cyl(0.3, 0.5, 0.3, 4), at.clone().multiply(M(0, 0, 1.12, Math.PI / 2, 0, 0)), 0xe0a356, { gold: 1 }).add(cyl(0.5, 0.3, 0.3, 4), at.clone().multiply(M(0, 0, -1.12, Math.PI / 2, 0, 0)), 0xe0a356, { gold: 1 });
      else
        for (const s of [0, 1]) {
          const at_ = s ? READ.indexOf(i) : READ.length - 1 - READ.indexOf(i);
          carved(runes, CUT.RING.replaceAll(' ', '')[s ? at_ : (at_ + READ.length - 3) % READ.length], at.clone().multiply(M(0, 0, 0, 0, s * Math.PI)).multiply(M(0, 0.12, 0.84, 0, 0, 0, 0.44, 0.44, 1)), 0xffffff);
        }
    }
    b.rng = seed;
    const n1 = this.rings.length,
      stone = (this.ringStones = new PropBatch(
        this.scene,
        carveGeometry(b.build(), 0.3),
        patinaMaterial('stone', {}, { wear: 1, moss: 0.6, dirt: 1 }, lensFade, 'fade'),
        n1 + this.gates.length,
        { shadow: true, tint: true },
      )),
      glow = new PropBatch(this.scene, weld([[new THREE.TorusGeometry(7.35, 0.13, 6, 56)], [runes.build()]]), new THREE.MeshBasicMaterial(), n1, {
        tint: true,
      }),
      disc = new PropBatch(
        this.scene,
        new THREE.CircleGeometry(7.3, 48),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: TIME },
          vertexShader: `
          attribute vec2 aState;
          varying vec2 vP,vS;
          varying float vF,vN;
          void main(){
            vP = uv*2.-1.;
            vS = aState;
            vec4 m = modelViewMatrix*instanceMatrix*vec4(position,1.);
            vF = exp(-dot(m.xyz,m.xyz)*.000012);
            vN = mix(.12, 1., smoothstep(5., 24., -m.z)); // you fly through it as it flares, and must see where you come out
            gl_Position = projectionMatrix*m;
          }
        `,
          fragmentShader: `
          ${GL_NOISE}
          uniform float uTime;
          varying vec2 vS;
          varying vec2 vP;
          varying float vF,vN;
          void main(){
            float uOn = vS.x, uPulse = vS.y, r = length(vP), a = atan(vP.y,vP.x);
            float w = fbm(vec2(a*1.6+uTime*.5, r*4.-uTime*1.4)) ;
            float rim = smoothstep(.55,1.,r);
            float v = rim*rim*(.20+w*.65) + smoothstep(.62,.8,w)*.10*r;
            v += uPulse*(1.-abs(r-(1.-uPulse))*3.)*.9*step(0.,1.-abs(r-(1.-uPulse))*3.);
            vec3 c = mix(vec3(.25,1.25,1.1), vec3(1.9,1.35,.6), uPulse);
            gl_FragColor = vec4(c*v*uOn*vF*mix(1.,vN,uPulse), 1.);
          }
        `,
        }),
        n1,
        { data: { aState: 2 } }, // glow level, pass-through pulse
      );
    for (const r of this.rings) {
      const grp = new THREE.Object3D();
      grp.position.set(r.x, r.y, r.z);
      grp.rotation.y = r.yaw;
      r.disc = disc.add(grp);
      r.disc.scale.setScalar(r.R / 7.4);
      r.disc.data.aState[0] = 1;
      if (!r.gate) {
        r.stone = stone.add(grp);
        r.glow = glow.add(grp);
      }
    }
  }

  /* ---- instanced dressing ---- */
  grass() {
    const N = 13000,
      geo = new THREE.BufferGeometry(),
      p = [],
      rng = this.rng;
    const uv: number[] = [];
    // two cards that cross, each with a tuft of blades cut out of it
    for (const [a, h] of [[0.4, 1.25], [2, 1]])
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const w = (u - 0.5) * 1.7;
        p.push(Math.cos(a) * w, v * h, Math.sin(a) * w + v * 0.18);
        uv.push(...sprayAt('grass', u, v));
      }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: leafSheet(), alphaTest: 0.42 });
    this.grassU = { uSk: { value: new THREE.Vector4(0, 0, 0, 0) }, uWave: { value: new THREE.Vector4(0, 0, 0, 0) } };
    mat.onBeforeCompile = (s: THREE.WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, this.grassU, { uTime: TIME, uSeep: SEEPED });
      s.vertexShader =
        `uniform float uTime; uniform vec4 uSk, uWave; varying float vTip; varying vec2 vSeep; varying vec3 vTint;\n${GL_SEEP_BY}` +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
            #include <begin_vertex>
            vTip = position.y;
            vSeep = seepBy(instanceMatrix[3].xyz, vTint);
            float gp = instanceMatrix[3].x*.16 + instanceMatrix[3].z*.12;
            transformed.x += position.y*(sin(uTime*1.7+gp)*.20+sin(uTime*3.9+gp*2.3)*.06)*(1.-vSeep.y);
            vec2 aw = instanceMatrix[3].xz - uSk.xy;
            float ad = length(aw), bend = (1.-smoothstep(1.,6.5,ad))*uSk.z; // flattened by the skiff's downwash
            vec2 sw = instanceMatrix[3].xz - uWave.xy;
            float sd = length(sw), ring = exp(-pow((sd-uWave.z)*.28,2.))*uWave.w; // and by passing shockwaves
            vec3 push = vec3(aw/max(ad,.1)*bend + sw/max(sd,.1)*ring*1.5, 0.).xzy;
            push = normalize(push*mat3(instanceMatrix)+1e-5)*length(push);
            transformed.xz += push.xz*position.y*1.1;
            transformed.y *= 1.-min(length(push),1.)*.45;
          `,
        );
      s.fragmentShader =
        'varying float vTip; varying vec2 vSeep; varying vec3 vTint;\n' +
        s.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>\n diffuseColor.rgb *= 1.35 * (.5 + vTip*.6);
             float lum = dot(diffuseColor.rgb, vec3(.35, .5, .15));
             diffuseColor.rgb = mix(diffuseColor.rgb, lum * mix(vTint, vec3(.62, .52, .74), vSeep.y), vSeep.x * .85);`)
          .replace(
            '#include <normal_fragment_begin>',
            'vec3 normal = normalize((viewMatrix * vec4(0.,1.,0.,0.)).xyz); vec3 nonPerturbedNormal = normal;',
          );
    };
    const mesh = new THREE.InstancedMesh(geo, mat, N),
      tones = [0xb0ac52, 0x8aa04e, 0x6f974f, 0xc7b660, 0x7fa65a],
      bloom = [0xfff0d8, 0xff9c8a, 0xffd27a];
    let n = 0,
      dealt = 0,
      tries = 0;
    while (dealt < N && tries++ < 90000) {
      const u = rng(),
        isl = this.islands[u < 0.3 ? 0 : u < 0.84 ? 1 + ((rng() * 8) | 0) : 9 + ((rng() * 10) | 0)],
        a = rng() * TAU,
        r = this.radiusAt(isl, a) * Math.sqrt(rng()) * 0.84,
        x = isl.x + Math.cos(a) * r,
        z = isl.z + Math.sin(a) * r;
      if (noise2(x * 0.11, z * 0.11) < 0.36 || r < isl.hole + 4) continue;
      const y = this.islandHeight(isl, x, z);
      if (y < isl.base + 3.2) continue;
      const s = 0.5 + rng() * 0.42;
      mesh.setMatrixAt(n, M(x, y - 0.06, z, 0, rng() * TAU, 0, s, s * (0.8 + rng() * 0.5), s));
      // grass in a contact shadow is as dark as the ground it grows from
      mesh.setColorAt(
        n,
        _c1.setHex(rng() < 0.09 ? bloom[(rng() * 3) | 0] : tones[(rng() * 5) | 0]).multiplyScalar(0.25 + 0.75 * openAt(this.maps[this.islands.indexOf(isl)], x, z)),
      );
      dealt++;
      // none in the sand, and less of it round about
      const bare = isl.seep ? bareAt(isl.seep, x, z) : 0;
      if (bare) mesh.setMatrixAt(n, M(x, y - 0.06, z, 0, x, 0, s * (1 - bare * 0.5)));
      if (!this.gone(isl) && bare < 0.85) n++;
    }
    // the ships' island has blades of its own, where it isn't paved
    const { isl } = this.fleet,
      own = seeded(7302);
    for (let k = 0; k < 2600 && n < N; k++) {
      const a = own() * TAU,
        r = this.radiusAt(isl, a) * Math.sqrt(own()) * 0.93,
        x = isl.x + Math.cos(a) * r,
        z = isl.z + Math.sin(a) * r,
        s = 0.5 + own() * 0.42,
        turn = own() * TAU,
        hue = own() < 0.09 ? bloom[(own() * 3) | 0] : tones[(own() * 5) | 0];
      if (noise2(x * 0.11, z * 0.11) < 0.36 || paved(x, z)) continue;
      mesh.setMatrixAt(n, M(x, this.islandHeight(isl, x, z) - 0.06, z, 0, turn, 0, s, s * (0.8 + own() * 0.5), s));
      mesh.setColorAt(n++, _c1.setHex(hue).multiplyScalar(0.25 + 0.75 * openAt(this.maps[FLEET.isle], x, z)));
    }
    mesh.count = n;
    mesh.receiveShadow = true;
    // in patches 110 m across, one island's never mixed with another's above or below it
    const lawns = patches(mesh, (x, y, z) => Math.floor(x / 110) + 100 * Math.floor(z / 110) + 1e4 * Math.floor(y / 60), 2);
    for (const m of lawns) m.userData.blades = m.count;
    this.lawns.push(...lawns);
    this.scene.add(...lawns);
  }
  backdrop() {
    // far isles for depth and silhouette
    const b = new GeoBatch(this.rng, 0.035),
      far = new GeoBatch(seeded(2601), SURFACE.cliff.scale),
      rng = this.rng,
      c = new THREE.Color(),
      [rock, deep, grass] = [0x8b7078, 0x54456b, 0x7d8a4c].map(k => new THREE.Color(k)),
      V = [0, 1, 2].map(() => new THREE.Vector3());
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rng() * 0.25,
        d = 470 + rng() * 300,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d + CFG.middle,
        y = -10 + rng() * (i % 3 ? 70 : 210),
        r = 18 + rng() * 36;
      b.add(new THREE.ConeGeometry(r, r * 1.7, 11, 3), M(x, y - r * 0.85, z, Math.PI, rng() * 6), 0x7a6070, {
        rough: r * 0.26,
        jitter: 0.1,
      });
      b.add(cyl(r * 0.86, r * 1.02, r * 0.16, 11), M(x, y + r * 0.06, z, 0, rng() * 6), 0x8f9550, { rough: r * 0.1 });
      // those two only take their numbers now. What is seen is one torn-off piece of rock, flat on top where the grass is
      const lump = boulder(60 + i, 12, 4).attributes.position;
      for (let q = 0; q < lump.count; q += 3) {
        V.forEach((v, j) => {
          v.fromBufferAttribute(lump, q + j);
          const wide = v.y > 0 ? 1.1 : 1.1 - 0.45 * v.y * v.y;
          v.set(x + v.x * r * wide, y + (v.y > 0 ? Math.min(v.y, 0.09) : v.y * 1.75) * r, z + v.z * r * wide);
        });
        const mid = (V[0].y + V[1].y + V[2].y) / 3;
        far.tri(V[0], V[1], V[2], mid > y + r * 0.05 ? grass : c.copy(rock).lerp(deep, clamp((y - mid) / (r * 1.5), 0, 1)));
      }
      for (let k = 0; k < 5; k++) {
        const h = 7 + rng() * 24,
          px = x + (rng() - 0.5) * r,
          pz = z + (rng() - 0.5) * r;
        far.add(
          k < 2 ? box(r * 0.13, h, r * 0.13) : cyl(0.1, r * 0.08, h * 0.6, 6),
          M(px, y + (k < 2 ? h : h * 0.6) / 2, pz),
          k < 2 ? 0xd2b795 : 0x4c7050,
          { ao: 0.2 },
        );
        for (let n = k < 2 ? 12 : 24; n > 0; n--) rng();
      }
    }
    this.scene.add(new THREE.Mesh(far.build(), this.cliffMat));
  }
  cloudSea() {
    // the sea itself: a warped grid (dense near the arena) with layered wave displacement
    const g = new THREE.PlaneGeometry(2, 2, 190, 190);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const w = (v: number) => Math.sign(v) * (Math.abs(v) * 400 + Math.abs(v) ** 5 * 1000);
      p.setXYZ(i, w(p.getX(i)) + (hash2(i, 1) - 0.5) * 1.6, 0, w(p.getZ(i)) + (hash2(i, 2) - 0.5) * 1.6);
    }
    // where each island's root pierces the cloud layer: that ring gets swell and foam
    const roots = this.islands
      .filter(isl => isl.kind === 'mid' && isl.base - isl.depth < CFG.seaY - 1)
      .map(isl => {
        const t = clamp(((isl.base - 0.6 - CFG.seaY) / isl.depth) ** (1 / 1.15), 0, 0.97);
        return new THREE.Vector3(isl.x, isl.z, isl.R * 0.98 * (1 - t) ** 0.62 * 1.01);
      });
    roots[0].z = 106; // where the volcano comes through
    const vapour = cloudSeaMaterial(roots, this.wells, this.feet);
    // the grid in two: what lies past everything that is left of the sea once the planet shows is skipped then
    const all = Array.from(g.index!.array),
      past = (i: number) => len(p.getX(i), p.getZ(i) - CFG.middle) > 830,
      half = (far: boolean) => {
        const list: number[] = [];
        for (let i = 0; i < all.length; i += 3) if (all.slice(i, i + 3).every(past) === far) list.push(all[i], all[i + 1], all[i + 2]);
        const part = new THREE.BufferGeometry();
        for (const k in g.attributes) part.setAttribute(k, g.attributes[k]);
        return part.setIndex(list);
      };
    for (const [far, tile] of [...tiles(half(false), 6, 700, 12).map(t => [false, t] as const), ...tiles(half(true), 2, 700, 12).map(t => [true, t] as const)]) {
      const sea = new THREE.Mesh(tile, vapour);
      sea.position.y = CFG.seaY;
      sea.renderOrder = 10; // after everything solid but the sky: it is costly, and islands and canyon hide much of it
      sea.receiveShadow = true;
      this.scene.add(sea);
      if (far) this.outer.push(sea);
    }
    // billows: soft-lit puffs half sunk in the sea
    const N = 460,
      rng = this.rng,
      edge = [...banks(), ...sill((x, z) => this.floor(x, z))],
      // its corners are shared, because working out where each one goes and which way it faces is most of what a billow costs
      ball = mergeVertices(new THREE.IcosahedronGeometry(1, 2).deleteAttribute('uv')),
      puff = new THREE.InstancedMesh(ball, billowMaterial(), N + edge.length);
    let i = 0;
    for (let c = 0; i < N && c < 900; c++) {
      const far = c % 3 === 0,
        a = rng() * TAU,
        d = far ? 430 + rng() * 420 : 60 + rng() * 360,
        cx = Math.cos(a) * d,
        cz = Math.sin(a) * d + CFG.middle,
        S = far ? 30 + rng() * 38 : 9 + rng() * 8;
      if ([...roots, ...this.wells].some(q => len(q.x - cx, q.y - cz) < q.z + S * 1.6 + 8)) continue;
      for (let k = 0; k < 5 && i < N; k++) {
        const s = S * (1 - k * 0.13),
          o = S * 1.15;
        puff.setMatrixAt(
          i++,
          M(
            cx + (rng() - 0.5) * 2 * o,
            CFG.seaY - 2 + (far ? k * 3 : 0),
            cz + (rng() - 0.5) * 2 * o,
            0,
            rng() * 6,
            0,
            s,
            s * (far ? 0.62 : 0.5),
            s,
          ),
        );
      }
    }
    for (const [x, y, z, wide, tall, turn] of edge) puff.setMatrixAt(i++, M(x, y, z, 0, turn, 0, wide, tall, wide));
    puff.count = i;
    for (let k = 0; k < i; k++) {
      puff.getMatrixAt(k, _m1);
      const e = _m1.elements,
        wide = Math.hypot(e[0], e[1], e[2]);
      if (len(e[12], e[14] - CFG.middle) - wide < CFG.bounds + 15) this.heaps.push([e[12], e[13], e[14], wide, Math.abs(e[5])]);
    }
    puff.receiveShadow = true;
    puff.renderOrder = 5;
    const slice = (x: number, z: number) => Math.floor((Math.atan2(z - CFG.middle, x) / TAU + 0.5) * 14),
      heaps = patches(
        puff,
        (x, y, z) => {
          const d = len(x, z - CFG.middle);
          return slice(x, z) + (y < CFG.seaY - 10 ? 200 : d > BANKS ? 300 : d > 428 ? 100 : 0); // the canyon's sill, the horizon's banks, the rest far and near
        },
        4,
      );
    // under one roof, so that the lava tunnel can switch all of it off while each part still comes and goes by itself
    const shore = new THREE.Group();
    this.scene.add(shore);
    shore.add(...heaps);
    // the sill never rises out of the cloud layer. The banks do reach below it, and from right under the clouds their feet show over
    // the canyon's walls
    for (const mesh of heaps) {
      const { center: c, radius } = mesh.boundingSphere!,
        out = len(c.x, c.z - CFG.middle),
        far = out > 560,
        low = c.y < CFG.seaY - 10;
      if (low || far) this.rimmed.push({ mesh, bank: !low && out > BANKS, x: c.x, z: c.z, r: radius, lo: low ? CFG.lavaY : c.y - radius, hi: low ? CFG.seaY - 14 : CFG.ceiling });
    }
    this.curtain = new Curtain(shore, (x, z) => this.floor(x, z));
  }
  waterfalls() {
    // the sheets of water are drawn in elements.ts. These draws are what the old spray took from the shared generator
    for (let k = this.falls.length * 18; k > 0; k--) this.rng();
    // none runs off the island in the crater, and one that would come down on the volcano or in an opening runs off its island on
    // another side, the nearest that is clear. It is turned here, not in planFalls, because the keepouts there decide where everything
    // else on the map goes
    const near = (f: Waterfall, low: number) => Math.abs(low - f.isl.base) < 14,
      clear = (f: Waterfall, a: number) => {
        const c = Math.cos(a),
          s = Math.sin(a),
          R = this.radiusAt(f.isl, a),
          x = f.isl.x + c * (R + 5),
          z = f.isl.z + s * (R + 5);
        if (this.wells.some(w => w.z > 0 && len(w.x - x, w.y - z) < w.z + 9)) return null;
        for (let k = 0.5; k < 1.02; k += 0.06) {
          const px = f.isl.x + c * R * k,
            pz = f.isl.z + s * R * k;
          if (this.colliders.some(q => near(f, q.low) && len(q.x - px, q.z - pz) < q.r + 3) || this.trees.some(t => near(f, t.low) && len(t.x - px, t.z - pz) < 3.5)) return null;
        }
        return { ...f, a, R, c, s, x, z };
      },
      turned = (f: Waterfall, most: number, good: (g: Waterfall) => boolean) => {
        for (let k = 1; k < most; k++) for (const way of [1, -1]) {
          const g = clear(f, f.a + (way * k * Math.PI) / 60);
          if (g && good(g)) return g;
        }
        return f;
      };
    this.falls = this.falls
      .map(f => {
        if (f.isl !== this.dealt) return f;
        // the ships' island is another one now, and its water runs off to the left of the ships as you come in
        const isl = this.islands[FLEET.isle],
          [x, z] = moored(10, -44),
          a = Math.atan2(z - isl.z, x - isl.x);
        return clear({ ...f, isl }, a) ?? { ...f, isl };
      })
      .filter(f => f.isl !== this.islands[0])
      .map(f => (len(DRAFT.x - f.x, DRAFT.z - f.z) > 134 && !this.wells.some(w => w.z > 0 && len(w.x - f.x, w.y - f.z) < w.z) ? f : turned(f, 60, () => true)))
      .filter(f => !this.gone(f.isl))
      // each needs room for the pool it runs out of, and is turned a little if there is none
      .map(f => {
        const g = this.poolOf(f).r > 1.8 ? f : turned(f, 12, q => this.poolOf(q).r > 1.8);
        return { ...g, pool: this.poolOf(g) };
      })
      // where the volcano is in the way whichever side it runs off, it comes down on its flank
      .map(f => {
        const y = this.peak.height(f.x, f.z);
        return y > CFG.seaY ? { ...f, y, drop: f.isl.base - y + 3 } : f;
      });
    const wells = this.islands.flatMap((isl, isle) => {
      const { seep } = isl;
      if (!seep?.pool) return [];
      const [out, side, r] = seep.pool,
        [x, z] = seepSpot(seep, [out, side]),
        [X, Z] = seepSpot(seep, [out + 4, side - 1.5]); // it brims over toward the front
      return [{ pool: pool(x, z, r, Math.atan2(Z - z, X - x), (px, pz) => this.islandHeight(isl, px, pz)), isle }];
    });
    waterSprings(this.scene, this.still, [...this.falls.map(f => ({ pool: f.pool!, isle: this.islands.indexOf(f.isl) })), ...wells]);
    this.hangGrass();
    this.feet.forEach((q, i) => (this.falls[i] ? q.set(this.falls[i].x, this.falls[i].z) : q.set(1e4, 1e4)));
    this.water = new Falls(this.scene, this.falls, (isl, x, z) => this.islandHeight(isl, x, z));
  }
  /** The pool a waterfall runs out of: somewhere on its way to the edge, where there is the most room between the stones, the trees and
      whatever there is to collect. */
  private poolOf({ isl, a, c, s, R }: Waterfall) {
    const near = (y: number) => Math.abs(y - isl.base) < 14,
      busy = [
        ...this.colliders.filter(q => near(q.low)).map(q => [q.x, q.z, q.r] as const),
        ...this.trees.filter(t => near(t.low)).map(t => [t.x, t.z, 0.9] as const),
        ...BARRELS.map(([x, z]) => [x, z, 3] as const),
        ...SHELLS.map(([x, z]) => [x, z, 3.2] as const),
        ...CRYSTALS.map(([x, z]) => [x, z, 6] as const),
        ...[...LAIRS, ...LAWNS.slice(1)].map(([x, z]) => [x, z, 9] as const),
      ];
    let best = [0, 0, 1.5],
      from = 0.5;
    // among the ships it comes up past the last of the paved ways, and runs under none of them
    if (isl === this.islands[FLEET.isle]) for (let k = 0.5; k < 0.8; k += 0.01) if (paved(isl.x + c * R * (k - 0.09), isl.z + s * R * (k - 0.09))) from = k;
    for (let k = from; k < 0.84; k += 0.02) {
      const x = isl.x + c * R * k,
        z = isl.z + s * R * k,
        r = Math.min(isl.R > 30 ? 3 : 2.3, R * (1 - k) - 2.4, ...busy.map(q => len(q[0] - x, q[1] - z) - q[2] - 1.2)),
        worth = r - Math.abs(k - 0.62) * 2;
      if (r > 1.4 && (!best[1] || worth > best[0])) best = [worth, k, r];
    }
    const k = best[1] || Math.max(from, 0.62);
    return pool(isl.x + c * R * k, isl.z + s * R * k, best[2], a, (x, z) => this.islandHeight(isl, x, z));
  }
  /** Vents out in the lava and along its edge, clear of the roosts, the ring lanes, the wind columns, the shelves and everything there is to fight. */
  vents() {
    const rng = seeded(5150),
      list: Plume[] = [],
      put = (kind: 0 | 1, want: number, apart: number, clear: number) => {
        for (let k = 0, made = 0; k < 2600 && made < want; k++) {
          const a = rng() * TAU,
            d = Math.sqrt(rng()) * (CFG.bounds - 30),
            x = Math.cos(a) * d,
            z = Math.sin(a) * d + CFG.middle,
            deep = this.lavaDepth(x, z);
          if (deep < -2.5 || this.roof(x, z, -112) < Infinity || ROOSTS.some(q => len(q[0] - x, q[1] - z) < q[2] + 34)) continue;
          if (this.colliders.some(c => c.low < CFG.seaY - 20 && len(c.x - x, c.z - z) < c.r + 11)) continue;
          if (this.lanes.some(q => this.inLane(q, x, z, clear * 0.5) > 0) || len(x - DRAFT.x, z - DRAFT.z) < 138 + clear || VENTS.some(q => len(q[0] - x, q[1] - z) < q[2] + clear + 6)) continue;
          if (CRYSTALS.slice(0, CANYON).some(q => len(q[0] - x, q[1] - z) < 30 + clear) || TURRETS.some(q => q[2] < 0 && len(q[0] - x, q[1] - z) < 14 + clear)) continue;
          if (len(riverA(START_Z) - x, START_Z - z) < 80 || list.some(q => len(q.x - x, q.z - z) < (q.kind === kind ? apart : 24))) continue;
          made++;
          list.push({ x, y: this.floor(x, z) - 0.5, z, kind, tall: kind ? 62 + rng() * 14 : 24 + rng() * 14, wide: kind ? 7 + rng() * 2.5 : 4.4 + rng() * 2 });
        }
      };
    put(1, 9, 95, 12);
    put(0, 26, 40, 5);
    return list;
  }
  /** Cloth on poles, rippled by the same wind as the grass, each in the two colours of one of the ships. The great ones hang on stones round
      the volcano's rim. */
  banners(staffs: Volcano['staffs']) {
    const poles = new GeoBatch(this.rng, SURFACE.metal.scale),
      spots: [x: number, z: number, turn: number, ground: number, ship: number][] = [];
    let ship = 0;
    const now = [this.colliders, this.trees] as const;
    this.islands.forEach((here, i) => {
      // on the ships' island they are dealt as if the old one stood there, and put up on either side of the way in
      const moved = i === FLEET.isle,
        isl = moved ? this.dealt! : here;
      this.on = isl;
      [this.colliders, this.trees] = moved ? this.before : now;
      for (let n = 0; n < (i ? (isl.kind === 'mid' ? 2 : 1) : 4); n++) {
        const s = this.spot(isl, 0.45, 0.82, 0.4);
        if (!s) continue;
        const turn = this.rng() * TAU;
        if (this.inTheWay(i, s[0], s[1], 2)) continue;
        if (moved) {
          const [x, z] = moored(3, n ? 14 : -14);
          spots.push([x, z, turn, this.islandHeight(here, x, z), ship]);
        } else if (!GONE.includes(i)) spots.push([s[0], s[1], turn, this.lay(s[0], s[1]), ship]);
        ship++;
      }
    });
    this.on = null;
    const dye = Object.values(CHASSIS_CONFIGS).flatMap(c => c.trail.craft.map(hex => new THREE.Color(hex))),
      ships = dye.length / 2,
      H = 4.8,
      geo = new THREE.PlaneGeometry(1.7, H, 6, 14);
    geo.translate(0.98, -H / 2, 0);
    const mat = patinaMaterial(
      'cloth',
      { side: THREE.DoubleSide, flatShading: false, vertexColors: false },
      { wear: 0, dirt: 0.5 },
      s => {
        s.uniforms.uTime = TIME;
        s.uniforms.uDye = { value: dye };
        s.fragmentShader = 'varying vec3 vDyeA, vDyeB;\n' + s.fragmentShader;
        // the colour given to each copy is only the number of its ship
        s.vertexShader =
          `uniform float uTime; uniform vec3 uDye[${dye.length}]; varying vec3 vDyeA, vDyeB;\n` +
          s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = vec3(1.); int ship = int(instanceColor.r+.5)*2; vDyeA = uDye[ship]; vDyeB = uDye[ship+1];').replace(
            '#include <begin_vertex>',
            `
              vec3 transformed = position;
              float hang = clamp(-position.y/${H.toFixed(1)},0.,1.), out1 = position.x, ph = instanceMatrix[3].x*.31+instanceMatrix[3].z*.23, gust = .65+.35*sin(uTime*.7+ph);
              transformed.z += (sin(uTime*3.1-hang*4.6-out1*1.7+ph)*.34 + sin(uTime*5.3-hang*8.+ph*2.)*.11)*hang*gust + hang*hang*1.15*gust;
              transformed.y += hang*hang*.34*gust;
            `,
          );
        s.fragmentShader = s.fragmentShader.replace(
          '#include <color_fragment>',
          `
            #include <color_fragment>
            float point = .34-.20*(1.-abs(vBumpMapUv.x*2.-1.)); // the second colour hangs below, cut to a point
            diffuseColor.rgb *= mix(vDyeB, vDyeA, smoothstep(point-.006,point+.006,vBumpMapUv.y));
            vec2 em = (vBumpMapUv-vec2(.5,.60))*vec2(1.7,${H.toFixed(1)});
            float ring = smoothstep(.05,.02,abs(length(em)-.46)) + smoothstep(.20,.17,abs(em.x)+abs(em.y));
            float hem = smoothstep(.055,.045,vBumpMapUv.y) + smoothstep(.016,.009,abs(vBumpMapUv.y-point));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.,.86,.55), clamp(ring+hem,0.,1.)*.9);
          `,
        );
      },
      'banner',
    );
    const mesh = new THREE.InstancedMesh(geo, mat, spots.length),
      great = new THREE.InstancedMesh(geo, mat, staffs.length); // on the volcano's rim, and there at home too
    spots.forEach(([x, z, a, ground, ship], i) => {
      const y = ground - 0.3,
        h = 8.2;
      poles.add(cyl(0.1, 0.16, h, 6), M(x, y + h / 2, z), 0x8d6a4a);
      poles.add(
        cyl(0.07, 0.07, 2.3, 6),
        M(x + Math.cos(a) * 1.0, y + h - 0.35, z - Math.sin(a) * 1.0, 0, a, Math.PI / 2),
        0xe0a356,
      );
      poles.add(new THREE.OctahedronGeometry(0.26, 0), M(x, y + h + 0.2, z), 0xe0a356);
      mesh.setMatrixAt(i, M(x, y + h - 0.42, z, 0, a));
      mesh.setColorAt(i, _c1.setRGB(ship % ships, 0, 0));
    });
    staffs.forEach(({ at, ship }, i) => {
      great.setMatrixAt(i, at.clone().multiply(M(-0.98 * 3.4, 0, 0, 0, 0, 0, 3.4, 3.7, 1.6)));
      great.setColorAt(i, _c1.setRGB(ship % ships, 0, 0));
    });
    mesh.receiveShadow = great.receiveShadow = true;
    this.still.ruin.push(poles.build());
    const near = (x: number, y: number, z: number) => Math.floor(x / 140) + 100 * Math.floor(z / 140) + 1e4 * Math.floor(y / 60),
      flags = patches(mesh, near, 3);
    flags.push(...patches(great, near, 3));
    this.lawns.push(...flags);
    this.scene.add(...flags);
  }
  /** The wind over the five vents, from just under the clouds. What rises in the canyon is drawn by vents.ts, and what comes out of the
      crater by volcano.ts. */
  wind() {
    const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 24, true);
    geo.translate(0, 0.5, 0);
    const m = new THREE.InstancedMesh(geo, draftMaterial(this.draftU, this.draftTip), VENTS.length);
    this.winds = { tubes: m, fizz: new Fizz(this.scene, VENTS.map(([x, z, r]) => ({ x, z, r, from: 0, to: 0 })), this.draftU) };
    VENTS.forEach((v, i) => this.gale(i, v[3]));
    m.frustumCulled = false;
    m.renderOrder = 2;
    this.scene.add(m);
  }
  /** Draws the wind over one vent as high as it carries a ship, and its last wisps on over that. */
  private gale(i: number, top: number) {
    const [x, z, r] = VENTS[i],
      y0 = CFG.seaY - 16,
      tip = top + wisps(top - y0),
      { tubes, fizz } = this.winds;
    tubes.setMatrixAt(i, M(x, y0, z, 0, 0, 0, r, tip - y0, r));
    tubes.instanceMatrix.needsUpdate = true;
    fizz.reach(i, lerp(y0, top, 0.6), tip);
  }
  dust() {
    // pollen above the clouds; below them ash, and embers climbing off the lava, thicker, brighter and bigger the lower you
    // are. It wraps around the camera in the vertex shader, zero CPU cost
    const N = 620,
      geo = new THREE.OctahedronGeometry(1, 0),
      seed = new Float32Array(N * 4);
    for (let i = 0; i < N * 4; i++) seed[i] = this.rng();
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.dustU = { uTime: TIME, uRise: RISE, uDeep: DEEP, uEcl: ECL, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() } };
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.dustU,
      vertexShader: `
        uniform float uTime,uRise,uDeep;
        uniform vec3 uCam,uVel;
        attribute vec4 aSeed;
        varying float vA,vHot;
        ${GL_DEEP}
        varying vec3 vDir;
        void main(){
          vec3 B = vec3(96.,34.,96.);
          vec3 p = aSeed.xyz*B + vec3(uTime*(1.4+aSeed.w*1.6), sin(uTime*.6+aSeed.w*40.)*1.3 + uRise*(.5+aSeed.w)*step(.5,uDeep), -uTime*.9);
          p = mod(p-uCam, B) - B*.5;
          float d = length(p);
          float sp = length(uVel);
          float hot = heatAt(uCam.y+p.y);
          vHot = hot*uDeep;
          float sz = (.028+.06*aSeed.w*aSeed.w)*(1.+vHot*.9);
          vec3 q = position*sz;
          if (sp > 1.) {
            vec3 n = uVel/sp;
            float st = clamp((sp-38.)*.07, 0., 2.2);
            q += n*dot(position,n)*st;
          }
          vA = smoothstep(48.,26.,length(p.xz))*smoothstep(mix(1.5,7.,uDeep),mix(5.,15.,uDeep),d)*(.5+.5*sin(uTime*(1.+aSeed.w*2.)+aSeed.x*50.))*mix(1., .12+hot*hot*1.6, uDeep);
          vDir = p;
          gl_Position = projectionMatrix*viewMatrix*vec4(uCam+p+q, 1.);
        }
      `,
      fragmentShader: `
        ${GL_SKY}
        uniform float uEcl,uDeep;
        varying float vA,vHot;
        varying vec3 vDir;
        void main(){
          float s = max(dot(normalize(vDir),SUN_DIR),0.);
          gl_FragColor = vec4(mix(vec3(1.5,1.02,.55), vec3(1.1,.45,1.5), uEcl)*vA*(.35+s*s*1.3), 1.);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(.55,.42,.55), vec3(3.2,.95,.16), vHot)*vA, uDeep);
        }
      `,
    });
    const m = new THREE.InstancedMesh(geo, mat, N);
    for (let i = 0; i < N; i++) m.setMatrixAt(i, _m1.identity());
    m.frustumCulled = false;
    this.scene.add(m);
  }
  birds() {
    const N = 24,
      geo = new THREE.BufferGeometry();
    // it flies toward -z. A body with a head and a fan of a tail, and wings of an arm, a hand and five spread feathers
    const p: number[] = [],
      col: number[] = [],
      put = (c: THREE.Color, ...at: number[]) => {
        p.push(...at);
        for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
      },
      [dark, mid, pale] = [0x3a2c4a, 0x6b5470, 0xe6cdbd].map(k => new THREE.Color(k));
    for (const k of [-1, 1]) {
      put(mid, 0, 0.13, -0.5, k * 0.14, 0, -0.1, 0, 0.12, 0.55); // back
      put(pale, 0, -0.12, -0.3, 0, -0.02, 0.6, k * 0.14, 0, -0.1); // belly
      put(pale, 0, 0.13, -0.5, 0, 0, -0.86, k * 0.1, 0.02, -0.42); // head
      put(dark, 0, 0.1, 0.45, k * 0.3, 0.02, 1.02, 0, 0.02, 1.1); // tail
      put(mid, k * 0.1, 0.03, -0.28, k * 1, 0.05, -0.42, k * 0.1, 0.03, 0.3); // arm
      put(mid, k * 1, 0.05, -0.42, k * 0.95, 0.03, 0.22, k * 0.1, 0.03, 0.3);
      put(dark, k * 1, 0.05, -0.42, k * 1.62, 0.04, -0.2, k * 0.95, 0.03, 0.22); // hand
      for (let j = 0; j < 5; j++) {
        const t = j / 4;
        put(dark, k * lerp(1.5, 0.98, t), 0.04, lerp(-0.26, 0.02, t), k * lerp(2.35, 1.25, t), 0.05, lerp(0.12, 0.66, t), k * lerp(1.36, 0.84, t), 0.03, lerp(-0.12, 0.14, t));
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.uniforms.uTime = TIME;
      s.vertexShader =
        'uniform float uTime;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
            vec3 transformed = position;
            vec4 I = instanceMatrix[3];
            // a few beats, then a glide. The hand follows the arm a little late, and the whole bird leans into its turn
            float beat = uTime*(5.+fract(I.x)*3.)+I.z, wing = abs(position.x), work = .25+.75*smoothstep(-.35,.35,sin(uTime*.7+I.x*2.3));
            transformed.y += wing*(.16+sin(beat)*.42*work) + max(wing-.95,0.)*(sin(beat-1.1)*.75*work-.10);
            transformed.x *= 1.-.10*work*(.5+.5*cos(beat));
            transformed.y -= position.x*.32;
            float a = uTime*.09+fract(I.x*.37)*1.1+floor(mod(I.z,3.))*2.1;
            float R = 62.+fract(I.z*.61)*46.;
            float c=cos(a), n=sin(a);
            vec2 f = normalize(vec2(-n, c*1.4)); // the way it is going round. Its head, at -z, points along that
            transformed.xz = mat2(-f.y,f.x,-f.x,-f.y)*transformed.xz;
            transformed += vec3(c*R, sin(uTime*.3+I.x)*3., n*R*1.4-20.);
          `,
        );
    };
    const m = new THREE.InstancedMesh(geo, mat, N);
    for (let i = 0; i < N; i++) m.setMatrixAt(i, M((this.rng() - 0.5) * 26, 27 + this.rng() * 18, (this.rng() - 0.5) * 26));
    m.frustumCulled = false;
    this.scene.add((this.flock = m));
  }

  update(dt: number) {
    RISE.value += dt * 4.5;
    this.planet.update(dt);
    this.afar.update(dt);
    if (this.open !== this.opening) this.part(Math.min(1, this.open + dt / 2.6));
    const hole = this.wells[this.wells.length - 1];
    hole.z = this.tear ? damp(hole.z, 46, 2.2, dt) : -60;
    for (const t of this.trees) if (t.cool > 0) t.cool -= dt;
    for (const r of this.rings) {
      r.cool = Math.max(0, r.cool - dt);
      r.pulse = Math.max(0, r.pulse - dt * 1.5);
      const on = r.gate && ECL.value > 0.3 ? 0 : r.cool > 0 ? 0.12 : 1;
      if (!r.disc) continue;
      const s = r.disc.data.aState,
        k = (s[0] = damp(s[0], Math.max(on, r.pulse), 6, dt));
      s[1] = r.pulse;
      if (r.glow) r.glow.tint.setRGB(lerp(0.5 * k, 2.2, r.pulse), lerp(2.3 * k, 1.4, r.pulse), lerp(2 * k, 0.5, r.pulse));
      if (r.stone && r.glow) r.glow.rotation.z = r.stone.rotation.z += dt * (0.12 + r.pulse * 2.6); // the runes are part of the glow
    }
  }
}

/** Whether the glass of a ring lies between two points. */
const barred = (h: Hoop, a: THREE.Vector3, b: THREE.Vector3) => {
  const p = (a.x - h.x) * h.nx + (a.z - h.z) * h.nz,
    q = (b.x - h.x) * h.nx + (b.z - h.z) * h.nz;
  if (p * q >= 0) return false;
  const k = p / (p - q);
  return len(lerp(a.x, b.x, k) - h.x, lerp(a.y, b.y, k) - h.y, lerp(a.z, b.z, k) - h.z) < GATE.R * h.size;
};

/* =====================================================================
   HAZARDS: laser gates
   ===================================================================== */
export class Hazards {
  world: WorldBuilder;
  fx: VFXPool;
  audio: AudioEngine;

  constructor(scene: THREE.Scene, world: WorldBuilder, fx: VFXPool, audio: AudioEngine) {
    this.world = world;
    this.fx = fx;
    this.audio = audio;
    const rng = seeded(909);
    const haloM = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME },
        vertexShader: `
          varying vec3 vP;
          varying float vD;
          void main(){
            vP=position;
            vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);
            vD=length(m.xyz);
            gl_Position=projectionMatrix*m;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vP;
          varying float vD;
          void main(){
            float r=length(vP.xy), a=atan(vP.y,vP.x);
            float s=mod(a*2.+6.2832,6.2832)/6.2832;
            float t=pow(s,7.)*smoothstep(9.3,8.,r)*smoothstep(.6,2.,r);
            gl_FragColor=vec4(vec3(1.7,.42,.12)*t*exp(-vD*.004),1.);
          }
        `,
      }),
      count = world.gates.length,
      halos = new PropBatch(scene, new THREE.CircleGeometry(9.3, 48), haloM, count),
      beams = new PropBatch(
        scene,
        weld([[new THREE.CylinderGeometry(0.17, 0.17, 18.4, 8)], [new THREE.OctahedronGeometry(0.95, 0)]]),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.8, 0.22) }),
        count,
      );
    for (const g of world.gates) {
      const grp = new THREE.Object3D(),
        ring = world.ringStones.add(grp);
      grp.position.set(g.x, g.y, g.z);
      grp.rotation.y = g.yaw;
      ring.scale.setScalar(1.18);
      ring.tint.setRGB(0.3, 0.2, 0.3); // burnt black, so nobody mistakes one for a speed ring
      g.rot = beams.add(grp);
      const halo = halos.add(g.rot);
      halo.rotation.z = Math.PI / 2;
      if (g.spin < 0) halo.rotation.set(0, Math.PI, Math.PI / 2);
      g.ring = ring;
      g.ang = rng() * 3;
    }
    this.reset();
  }
  reset() {
    for (const g of this.world.gates) {
      g.side = 0;
      g.hit = g.cross = false;
    }
  }
  update(dt: number) {
    for (const g of this.world.gates) {
      g.ang += g.spin * dt;
      if (g.rot) g.rot.rotation.z = g.ang;
      if (g.ring) g.ring.rotation.z -= g.spin * dt * 0.12;
    }
  }
  /** Skiff vs gates. Works on the side-of-plane sign, so nothing is missed at speed. */
  contacts(skiff: PlayerSkiff, game: GameManager) {
    if (HUSH.on) return;
    const p = skiff.pos;
    for (const g of this.world.gates) {
      const dx = p.x - g.x,
        dz = p.z - g.z,
        side = dx * g.nx + dz * g.nz,
        lat = dx * g.nz - dz * g.nx,
        dy = p.y - g.y,
        near = Math.abs(side) < 8 && len(lat, dy) < 9.4;
      if (near && Math.abs(side) < 1.7 && !g.hit) {
        if (Math.abs(lat * Math.cos(g.ang) + dy * Math.sin(g.ang)) < 1.35) {
          g.hit = true;
          game.gateHit(g);
        }
      }
      if (near && g.side && Math.sign(side) !== Math.sign(g.side)) g.cross = true;
      if (g.cross && Math.abs(side) > 1.7) {
        g.cross = false;
        if (!g.hit) game.gateClear(g);
      }
      if (!near) {
        g.hit = false;
        g.cross = false;
      }
      g.side = near ? side || 0.01 : 0;
    }
  }
}

/* =====================================================================
   EFFECT POOLS (everything is allocated once at load and recycled)
   ===================================================================== */
/** Owns every short-lived thing on screen: sparks, puffs, debris, shockwaves, flashes, bolts, ether orbs and wind streaks. */
export class VFXPool {
  world: WorldBuilder;
  density: number;
  owed: number;
  /** Where the camera was last frame, for effects that have to turn toward it. */
  readonly eye = new THREE.Vector3();
  sparks: { n: number; head: number; d: Float32Array<ArrayBuffer>; k: number };
  sparkM: THREE.InstancedMesh;
  puffs: { n: number; head: number; d: Float32Array<ArrayBuffer>; k: number };
  puffM: THREE.InstancedMesh;
  shards: { n: number; head: number; d: Float32Array<ArrayBuffer>; k: number };
  shardM: THREE.InstancedMesh;
  shocks: {
    m: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;
    t: number;
    dur: number;
    size: number;
    c: THREE.Color;
    flat: boolean;
  }[];
  shockHead: number;
  flashes: { m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; t: number; dur: number; size: number; c: THREE.Color }[];
  flashHead: number;
  lights: { l: THREE.PointLight; t: number; dur: number; p: number }[];
  lightHead: number;
  bolts: BoltPool;
  souls: SoulPool;
  /** Flames and smoke for everything the enemies do. The player's bombs have their own, so neither can use up the other's. */
  readonly fire: Fire;
  windU!: { uScroll: { value: number }; uPower: { value: number } };
  windM!: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene, world: WorldBuilder) {
    this.world = world;
    const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow?: boolean) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      tintsOf(m).setUsage(THREE.DynamicDrawUsage);
      m.instanceMatrix.array.fill(0);
      m.frustumCulled = false;
      m.castShadow = !!shadow;
      scene.add(m);
      return m;
    };
    this.density = 1; // share of requested particles that are actually made; lowered on phones that can't keep up
    this.owed = 0;
    const pool = (n: number, k: number) => ({ n, head: 0, d: new Float32Array(n * k), k });
    // sparks: x y z vx vy vz life max size grav drag
    this.sparks = pool(720, 11);
    this.sparkM = inst(splinter(), new THREE.MeshBasicMaterial({ fog: false, vertexColors: true }), 720);
    // puffs: x y z vx vy vz life max size
    this.puffs = pool(170, 9);
    this.puffM = inst(new THREE.PlaneGeometry(2, 2), smokeMaterial(), 170);
    // shards: x y z vx vy vz life max size qx qy qz qw wx wy wz
    this.shards = pool(260, 16);
    this.shardM = inst(shardShape(), shardMaterial(), 260, true);
    // shock rings and flash billboards
    const sgeo = new THREE.RingGeometry(0.55, 1, 64, 1);
    this.shocks = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(
        sgeo,
        shockMaterial(),
      );
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
      return { m, t: 1, dur: 1, size: 1, c: new THREE.Color(), flat: true };
    });
    this.shockHead = 0;
    const pg = new THREE.PlaneGeometry(2, 2);
    this.flashes = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(pg, flashMaterial());
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
      return { m, t: 1, dur: 1, size: 1, c: new THREE.Color() };
    });
    this.flashHead = 0;
    this.lights = Array.from({ length: 2 }, () => {
      const l = new THREE.PointLight(0xffffff, 0, 70, 1.6);
      scene.add(l);
      return { l, t: 1, dur: 1, p: 0 };
    });
    this.lightHead = 0;
    this.fire = new Fire(scene, 130, 24);
    this.windStreaks(scene);
    this.bolts = new BoltPool(scene);
    this.bolts.fx = this;
    this.souls = new SoulPool(scene, this);
  }
  /** Speed lines: thin streaks in view space that rush past the lens. One instanced draw, no per-frame CPU work. */
  windStreaks(scene: THREE.Scene) {
    const N = 72,
      g = new THREE.PlaneGeometry(1, 1),
      seed = new Float32Array(N * 4).map(() => Math.random());
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.windU = { uScroll: { value: 0 }, uPower: { value: 0 } };
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.windU,
        vertexShader: `
          uniform float uScroll,uPower;
          attribute vec4 aSeed;
          varying float vA;
          varying vec2 vP;
          void main(){
            float a=aSeed.x*6.2832, R=5.5+aSeed.y*9.;
            float z=-mix(74.,2.,fract(aSeed.z+uScroll*(.7+aSeed.w*.6)));
            vec2 c=vec2(cos(a),sin(a));
            vec3 o=vec3(c*R,z);
            vec2 t=vec2(-c.y,c.x);
            vec3 p=o+vec3(t*position.x*(.022+aSeed.w*.03),0.)+vec3(0.,0.,position.y*(4.+uPower*13.));
            vP=position.xy;
            vA=uPower*smoothstep(-74.,-48.,z)*smoothstep(-2.,-9.,z)*(.35+.65*aSeed.w);
            gl_Position=projectionMatrix*vec4(p,1.);
          }
        `,
        fragmentShader: `
          varying float vA;
          varying vec2 vP;
          void main(){
            float e=(1.-abs(vP.x)*2.)*(1.-pow(abs(vP.y)*2.,2.));
            gl_FragColor=vec4(vec3(.95,.92,1.)*max(e,0.)*vA*.5,1.);
          }
        `,
      }),
      N,
    );
    for (let i = 0; i < N; i++) m.setMatrixAt(i, _m1.identity());
    m.frustumCulled = false;
    m.renderOrder = 6;
    scene.add(m);
    this.windM = m;
  }
  wind(power: number, speed: number, dt: number) {
    this.windU.uPower.value = damp(this.windU.uPower.value, power, 6, dt);
    this.windM.visible = this.windU.uPower.value > 0.004;
    this.windU.uScroll.value = (this.windU.uScroll.value + (speed * dt) / 72) % 1000;
  }
  /** Drops an even share of particles when density is below 1. */
  skip() {
    if (this.density >= 1) return false;
    this.owed += this.density;
    if (this.owed < 1) return true;
    this.owed--;
    return false;
  }
  slot(p: ParticlePool) {
    const i = p.head;
    p.head = (p.head + 1) % p.n;
    return i;
  }
  spark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    r: number,
    g: number,
    b: number,
    grav = 14,
    drag = 1.6,
  ) {
    if (this.skip()) return;
    const i = this.slot(this.sparks),
      d = this.sparks.d,
      o = i * 11;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = vx;
    d[o + 4] = vy;
    d[o + 5] = vz;
    d[o + 6] = d[o + 7] = life;
    d[o + 8] = size;
    d[o + 9] = grav;
    d[o + 10] = drag;
    const tint = tintsOf(this.sparkM),
      c = tint.array;
    c[i * 3] = r;
    c[i * 3 + 1] = g;
    c[i * 3 + 2] = b;
    tint.needsUpdate = true;
  }
  puff(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    r: number,
    g: number,
    b: number,
  ) {
    if (this.skip()) return;
    const i = this.slot(this.puffs),
      d = this.puffs.d,
      o = i * 9;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = vx;
    d[o + 4] = vy;
    d[o + 5] = vz;
    d[o + 6] = d[o + 7] = life;
    d[o + 8] = size;
    const tint = tintsOf(this.puffM),
      c = tint.array;
    c[i * 3] = r;
    c[i * 3 + 1] = g;
    c[i * 3 + 2] = b;
    tint.needsUpdate = true;
  }
  shard(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    r: number,
    g: number,
    b: number,
  ) {
    if (this.skip()) return;
    const i = this.slot(this.shards),
      d = this.shards.d,
      o = i * 16;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = vx;
    d[o + 4] = vy;
    d[o + 5] = vz;
    d[o + 6] = d[o + 7] = life;
    d[o + 8] = size;
    _q1.setFromEuler(_e1.set(rand(6), rand(6), rand(6)));
    d[o + 9] = _q1.x;
    d[o + 10] = _q1.y;
    d[o + 11] = _q1.z;
    d[o + 12] = _q1.w;
    d[o + 13] = rand(-9, 9);
    d[o + 14] = rand(-9, 9);
    d[o + 15] = rand(-9, 9);
    const tint = tintsOf(this.shardM),
      c = tint.array;
    c[i * 3] = r;
    c[i * 3 + 1] = g;
    c[i * 3 + 2] = b;
    tint.needsUpdate = true;
  }
  shock(x: number, y: number, z: number, size: number, dur: number, r: number, g: number, b: number, flat = true) {
    const s = this.shocks[this.shockHead++ % this.shocks.length];
    s.t = 0;
    s.dur = dur;
    s.size = size;
    s.c.setRGB(r, g, b);
    s.flat = flat;
    s.m.position.set(x, y, z);
    s.m.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
  }
  flash(x: number, y: number, z: number, size: number, dur: number, r: number, g: number, b: number) {
    const s = this.flashes[this.flashHead++ % this.flashes.length];
    s.t = 0;
    s.dur = dur;
    s.size = size;
    s.c.setRGB(r, g, b);
    s.m.position.set(x, y, z);
  }
  light(x: number, y: number, z: number, color: THREE.ColorRepresentation, power: number, dur: number) {
    const s = this.lights[this.lightHead++ % 2];
    s.t = 0;
    s.dur = dur;
    s.p = power;
    s.l.color.set(color);
    s.l.position.set(x, y, z);
  }

  /** Stage one: a hit splits the shell. A handful of plates fly off along the shot and the core shows. */
  crack(x: number, y: number, z: number, dir: THREE.Vector3, r = 0.9, g = 0.14, b = 0.34) {
    for (let i = 0; i < 9; i++)
      this.shard(
        x + rand(-1, 1),
        y + rand(-2, 2),
        z + rand(-1, 1),
        dir.x * rand(4, 20) + rand(-11, 11),
        rand(3, 15),
        dir.z * rand(4, 20) + rand(-11, 11),
        rand(1, 1.9),
        rand(0.3, 0.8),
        i % 3 ? 0.1 : r,
        i % 3 ? 0.07 : g,
        i % 3 ? 0.16 : b,
      );
    for (let i = 0; i < 34; i++)
      this.spark(
        x - dir.x * 2,
        y - dir.y * 2,
        z - dir.z * 2,
        -dir.x * rand(6, 30) + rand(-16, 16),
        rand(-6, 22),
        -dir.z * rand(6, 30) + rand(-16, 16),
        rand(0.2, 0.7),
        rand(0.06, 0.16),
        4,
        rand(0.4, 2),
        1.3,
        14,
        2.2,
      );
    this.shock(x, y, z, 7.5, 0.24, 2, 0.7, 1.1, false);
    this.flash(x, y, z, 6, 0.12, 2, 0.8, 1.1);
  }
  /** Stage two: the burst. `dir` is the direction the killing shot was travelling, and most of the debris leaves with it. */
  shatter(x: number, y: number, z: number, vx: number, vz: number, dir?: THREE.Vector3) {
    const d = dir || _v3.set(0, 0, 0),
      k = dir ? 1 : 0;
    for (let i = 0; i < 30; i++) {
      const a = rand(TAU),
        u = rand(-0.5, 1),
        s = rand(6, 19),
        h = Math.sqrt(1 - u * u * 0.8),
        hot = Math.random() < 0.28,
        t = k * rand(8, 46) * (i % 4 ? 1 : 0.15);
      this.shard(
        x + Math.cos(a) * h * 1.6,
        y + u * 3,
        z + Math.sin(a) * h * 1.6,
        Math.cos(a) * h * s + d.x * t + vx * 0.2,
        u * s * 0.8 + 6 + d.y * t * 0.5,
        Math.sin(a) * h * s + d.z * t + vz * 0.2,
        rand(1.5, 2.8),
        rand(0.4, 1.25),
        hot ? 0.9 : 0.1,
        hot ? 0.1 : 0.07,
        hot ? 0.34 : 0.16,
      );
    }
    for (let i = 0; i < 104; i++) {
      const a = rand(TAU),
        u = rand(-1, 1),
        h = Math.sqrt(1 - u * u),
        s = rand(10, 42),
        q = Math.random(),
        t = k * (i % 3 ? rand(14, 72) : 0);
      this.spark(
        x,
        y,
        z,
        Math.cos(a) * h * s + d.x * t,
        u * s + 4 + d.y * t,
        Math.sin(a) * h * s + d.z * t,
        rand(0.35, 1.05),
        rand(0.07, 0.2),
        q < 0.6 ? 4.2 : 3.6,
        q < 0.6 ? 0.55 : 2.1,
        q < 0.6 ? 1.5 : 0.8,
        12,
        2.4,
      );
    }
    for (let i = 0; i < 14; i++) {
      const a = rand(TAU),
        s = rand(9, 22);
      this.puff(
        x + Math.cos(a) * 1.5,
        y + rand(-2, 2),
        z + Math.sin(a) * 1.5,
        Math.cos(a) * s + d.x * 14 * k,
        rand(1, 9),
        Math.sin(a) * s + d.z * 14 * k,
        rand(0.6, 1.3),
        rand(0.8, 1.9),
        0.34,
        0.22,
        0.4,
      );
    }
    this.shock(x, y - 1.5, z, 24, 0.55, 2.4, 0.7, 1.1);
    this.shock(x, y, z, 11, 0.34, 3, 2, 1.4, false);
    this.flash(x, y, z, 13, 0.22, 2.6, 1.1, 1.5);
    this.light(x, y + 2, z, 0xff5f8f, 420, 0.45);
  }
  blast(x: number, y: number, z: number, vx: number, vz: number, quiet?: boolean) {
    // drone wreck
    for (let i = 0; i < 13; i++) {
      const a = rand(TAU),
        v = rand(8, 24);
      this.shard(
        x,
        y,
        z,
        Math.cos(a) * v + vx,
        rand(3, 17),
        Math.sin(a) * v + vz,
        rand(1.2, 2.2),
        rand(0.3, 0.85),
        i % 4 ? 0.1 : 1.1,
        i % 4 ? 0.07 : 0.35,
        i % 4 ? 0.16 : 0.08,
      );
    }
    for (let i = 0; i < 64; i++) {
      const a = rand(TAU),
        u = rand(-1, 1),
        h = Math.sqrt(1 - u * u),
        v = rand(10, 50);
      this.spark(
        x,
        y,
        z,
        Math.cos(a) * h * v,
        u * v + 3,
        Math.sin(a) * h * v,
        rand(0.3, 0.9),
        rand(0.07, 0.18),
        4,
        i % 3 ? 1.3 : 2.6,
        i % 3 ? 0.35 : 1.3,
        13,
        2.4,
      );
    }
    for (let i = 0; i < 8; i++)
      this.puff(x, y, z, rand(-14, 14), rand(-3, 9), rand(-14, 14), rand(0.5, 1.1), rand(0.7, 1.6), 0.42, 0.26, 0.3);
    for (let i = 0; i < 5; i++) this.fire.add(x + rand(-1, 1), y + rand(-1, 1), z + rand(-1, 1), rand(-9, 9) + vx, rand(0, 10), rand(-9, 9) + vz, rand(0.4, 0.75), 0.7, rand(1.8, 3.2), 0.95);
    if (quiet) return;
    this.shock(x, y, z, 10, 0.34, 3, 1.4, 0.5, false);
    this.shock(x, y - 1, z, 15, 0.45, 2.2, 0.8, 0.3);
    this.flash(x, y, z, 11, 0.2, 2.8, 1.4, 0.6);
    this.light(x, y, z, 0xff8a3f, 320, 0.4);
  }
  hit(x: number, y: number, z: number, nx: number, nz: number, r = 3.4, g = 2.2, b = 1.1) {
    for (let i = 0; i < 9; i++)
      this.spark(
        x,
        y,
        z,
        nx * 12 + rand(-12, 12),
        rand(-3, 13),
        nz * 12 + rand(-12, 12),
        rand(0.15, 0.42),
        rand(0.05, 0.11),
        r,
        g,
        b,
      );
    this.flash(x, y, z, 2.4, 0.1, r * 0.5, g * 0.5, b * 0.5);
  }
  clear() {
    this.bolts.clear();
    this.souls.clear();
    this.windU.uPower.value = 0;
    this.sparks.d.fill(0);
    this.puffs.d.fill(0);
    this.shards.d.fill(0);
    for (const l of [this.shocks, this.flashes, this.lights]) for (const s of l) s.t = s.dur;
  }

  update(dt: number, cam: THREE.Camera) {
    this.fire.share = this.density;
    this.fire.update(dt);
    this.eye.copy(cam.position);
    {
      const { d, n } = this.sparks,
        m = this.sparkM.instanceMatrix.array;
      let live = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 11,
          j = i * 16;
        if (d[o + 6] <= 0) {
          if (m[j + 15]) {
            for (let q = 0; q < 16; q++) m[j + q] = 0;
          }
          continue;
        }
        live++;
        d[o + 6] -= dt;
        const k = Math.exp(-d[o + 10] * dt);
        d[o + 3] *= k;
        d[o + 4] = d[o + 4] * k - d[o + 9] * dt;
        d[o + 5] *= k;
        d[o] += d[o + 3] * dt;
        d[o + 1] += d[o + 4] * dt;
        d[o + 2] += d[o + 5] * dt;
        const s = d[o + 8] * clamp((d[o + 6] / d[o + 7]) * 1.6, 0, 1);
        let vx = d[o + 3],
          vy = d[o + 4],
          vz = d[o + 5];
        const v = len(vx, vy, vz);
        if (v < 1e-4) {
          // standing still it is a round mote. Without this it had no direction to be drawn along, and was not drawn at all
          vx = vz = 0;
          vy = 1;
        } else {
          vx /= v;
          vy /= v;
          vz /= v;
        }
        const L = s * (1 + v * 0.13);
        let ax = vz,
          az = -vx,
          al = len(ax, az);
        if (al < 1e-3) {
          ax = 1;
          az = 0;
          al = 1;
        }
        ax /= al;
        az /= al;
        const bx = vy * az,
          by = vz * ax - vx * az,
          bz = -vy * ax; // orthonormal basis along velocity
        m[j] = ax * s;
        m[j + 1] = 0;
        m[j + 2] = az * s;
        m[j + 4] = bx * s;
        m[j + 5] = by * s;
        m[j + 6] = bz * s;
        m[j + 8] = vx * L;
        m[j + 9] = vy * L;
        m[j + 10] = vz * L;
        m[j + 12] = d[o];
        m[j + 13] = d[o + 1];
        m[j + 14] = d[o + 2];
        m[j + 15] = 1;
      }
      this.sparkM.visible = live > 0;
      this.sparkM.instanceMatrix.needsUpdate = true;
    }
    {
      const { d, n } = this.puffs,
        m = this.puffM.instanceMatrix.array;
      let live = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 9,
          j = i * 16;
        if (d[o + 6] <= 0) {
          m[j] = m[j + 5] = m[j + 10] = m[j + 15] = 0;
          continue;
        }
        live++;
        d[o + 6] -= dt;
        const k = Math.exp(-2.2 * dt);
        d[o + 3] *= k;
        d[o + 4] *= k;
        d[o + 5] *= k;
        d[o] += d[o + 3] * dt;
        d[o + 1] += d[o + 4] * dt;
        d[o + 2] += d[o + 5] * dt;
        const t = 1 - clamp(d[o + 6] / d[o + 7], 0, 1),
          s = d[o + 8] * (0.4 + 1.25 * (1 - (1 - t) ** 3));
        m[j] = s;
        m[j + 5] = t + 0.001; // how old it is: smoke is drawn as a card, and a card needs only one size
        m[j + 10] = s;
        m[j + 12] = d[o];
        m[j + 13] = d[o + 1];
        m[j + 14] = d[o + 2];
        m[j + 15] = 1;
      }
      this.puffM.visible = live > 0;
      this.puffM.instanceMatrix.needsUpdate = true;
    }
    {
      const { d, n } = this.shards,
        m = this.shardM.instanceMatrix.array;
      let live = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 16;
        if (d[o + 6] <= 0) {
          if (m[o + 15]) for (let q = 0; q < 16; q++) m[o + q] = 0;
          continue;
        }
        live++;
        d[o + 6] -= dt;
        d[o + 4] -= 24 * dt;
        d[o] += d[o + 3] * dt;
        d[o + 1] += d[o + 4] * dt;
        d[o + 2] += d[o + 5] * dt;
        if (d[o + 4] < 0) {
          const g = this.world.ground(d[o], d[o + 2], d[o + 1] + 1);
          if (d[o + 1] < g + 0.3 && d[o + 1] > g - 2.5) {
            d[o + 1] = g + 0.3;
            d[o + 4] *= -0.42;
            d[o + 3] *= 0.7;
            d[o + 5] *= 0.7;
            d[o + 13] *= 0.6;
            d[o + 14] *= 0.6;
            d[o + 15] *= 0.6;
          }
        }
        spinQuat(_q1.set(d[o + 9], d[o + 10], d[o + 11], d[o + 12]), d[o + 13], d[o + 14], d[o + 15], dt);
        d[o + 9] = _q1.x;
        d[o + 10] = _q1.y;
        d[o + 11] = _q1.z;
        d[o + 12] = _q1.w;
        const s = d[o + 8] * clamp(d[o + 6] / 0.5, 0, 1);
        _m1.compose(_v1.set(d[o], d[o + 1], d[o + 2]), _q1, _v2.set(s, s, s)).toArray(m, o);
      }
      this.shardM.visible = live > 0;
      this.shardM.instanceMatrix.needsUpdate = true;
    }
    for (const s of this.shocks) {
      s.t = Math.min(s.t + dt, s.dur);
      const t = s.t / s.dur,
        e = 1 - (1 - t) ** 3;
      s.m.visible = t < 1; // idle rings cost nothing
      if (t >= 1) continue;
      s.m.scale.setScalar(s.size * e + 0.01);
      s.m.material.uniforms.uC.value.copy(s.c).multiplyScalar((1 - t) ** 1.6);
      s.m.material.uniforms.uT.value = t;
      if (!s.flat) s.m.quaternion.copy(cam.quaternion);
    }
    for (const s of this.flashes) {
      s.t = Math.min(s.t + dt, s.dur);
      const t = s.t / s.dur;
      s.m.visible = t < 1;
      if (t >= 1) continue;
      s.m.scale.setScalar(s.size * (0.6 + t * 0.5));
      s.m.material.uniforms.uC.value.copy(s.c).multiplyScalar((1 - t) ** 1.5);
      s.m.material.uniforms.uT.value = t;
    }
    for (const s of this.lights) {
      s.t = Math.min(s.t + dt, s.dur);
      s.l.intensity = s.p * (1 - s.t / s.dur) ** 2;
    }
  }
}

/** Metres after which the pattern in a trail repeats, so that the count of them can start again. */
const LAP = 16 / 0.011;
/** What a ship leaves in the air: a ribbon in two colours that turns to face the camera and lives in one fixed buffer. Each point
    of it remembers how solid, how bright and how wide it was when it was laid. */
export class Ribbon {
  n: number;
  w: number;
  p: Float32Array<ArrayBuffer>;
  c: Float32Array<ArrayBuffer>;
  clock: number;
  g: THREE.BufferGeometry;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene, n: number, width: number, middle: THREE.Color, edge: THREE.Color) {
    this.n = n;
    this.w = width;
    this.p = new Float32Array(n * 3);
    this.c = new Float32Array(n * 4);
    this.clock = 0;
    const g = (this.g = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx);
    const side = new Float32Array(n * 2).map((_, i) => (i % 2) * 2 - 1);
    g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending, // laid over the picture: only added to it, every colour turns white against the sky
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uC: { value: middle }, uE: { value: edge }, uFume: FUME },
        vertexShader: `
          attribute vec3 aLook;
          attribute float aSide;
          varying vec3 vL;
          varying float vS;
          void main(){
            vL=aLook;
            vL.x*=smoothstep(1.5,9.,-(viewMatrix*vec4(position,1.)).z); // thins out close to the lens, where it would cover the fight
            vS=aSide;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
          }
        `,
        fragmentShader: `
          uniform vec3 uC,uE;
          varying vec3 vL;
          varying float vS;
          ${FUMES}
          void main(){
            // spun out of threads that run along it. Where it is thin they part, and you see between them
            float n=fume(vec2(vS*2.3+vL.z*.033,vL.z*.11)), s=min(1.,abs(vS)*(.74+n*.6));
            float a=vL.x*(1.-s*s*s)*mix(smoothstep(.2,.62,n+vL.x*.55),1.,vL.x*vL.x);
            vec3 c=mix(uC,uE,smoothstep(.22,.62,s+(n-.5)*.35))*(.62+n*.8);
            c+=(uC*.6+.1)*pow(1.-s,5.); // a bright thread down the middle
            gl_FragColor=vec4(c*vL.y*a,a*.9);
          }
        `,
      }),
    );
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  /** Takes all of it along, with something the ship is riding on. */
  carry({ x, y, z }: THREE.Vector3) {
    for (let i = 0; i < this.n; i++) {
      this.p[i * 3] += x;
      this.p[i * 3 + 1] += y;
      this.p[i * 3 + 2] += z;
    }
  }
  reset(v: THREE.Vector3) {
    for (let i = 0; i < this.n; i++) {
      this.p[i * 3] = v.x;
      this.p[i * 3 + 1] = v.y;
      this.p[i * 3 + 2] = v.z;
      this.c[i * 4] = 0;
    }
  }
  update(dt: number, v: THREE.Vector3, solid: number, bright: number, wide: number, cam: THREE.Vector3) {
    const { p, c, n } = this;
    this.clock += dt;
    while (this.clock > 1 / 60) {
      this.clock -= 1 / 60;
      p.copyWithin(3, 0, (n - 1) * 3);
      c.copyWithin(4, 0, (n - 1) * 4);
    }
    c[3] = c[7] + len(v.x - p[3], v.y - p[4], v.z - p[5]); // how far the ship has come, so what is drawn along it stays where it was laid
    if (c[3] > 2 * LAP) for (let i = 0; i < n; i++) c[i * 4 + 3] -= LAP;
    p[0] = v.x;
    p[1] = v.y;
    p[2] = v.z;
    c[0] = solid;
    c[1] = bright;
    c[2] = wide;
    const P = this.g.attributes.position.array,
      C = this.g.attributes.aLook.array;
    for (let i = 0; i < n; i++) {
      const o = i * 3,
        q = Math.min(i + 1, n - 1) * 3,
        s = Math.max(i - 1, 0) * 3;
      _v1.set(p[s] - p[q], p[s + 1] - p[q + 1], p[s + 2] - p[q + 2]);
      _v2.set(cam.x - p[o], cam.y - p[o + 1], cam.z - p[o + 2]);
      const t = 1 - i / (n - 1),
        w = this.w * c[i * 4 + 2] * (0.3 + 0.7 * t) * Math.min(1, 0.25 + i * 0.2);
      _v3.crossVectors(_v1, _v2);
      const L = _v3.length();
      L > 1e-5 ? _v3.multiplyScalar(w / L) : _v3.set(0, 0, 0);
      for (let k = 0; k < 2; k++) {
        const e = k * 2 - 1,
          u = i * 6 + k * 3,
          h = i * 6 + k * 3;
        P[u] = p[o] + _v3.x * e;
        P[u + 1] = p[o + 1] + _v3.y * e;
        P[u + 2] = p[o + 2] + _v3.z * e;
        C[h] = c[i * 4] * t * (2 - t);
        C[h + 1] = c[i * 4 + 1];
        C[h + 2] = c[i * 4 + 3];
      }
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.aLook.needsUpdate = true;
  }
}

const HOT: RGB = [4.2, 2.7, 0.7]; // bolts in overdrive
/** The three cannons that fire bolts each fire a different thing: the Arrow a long bolt, the Hammer lumps of shot that
    tumble and shed embers, the Spark flat barbed darts. A new cannon gets a new shape here. */
type Gun = ChassisConfig['gun'];
const BOLT_SHAPES: Partial<Record<Gun, () => THREE.BufferGeometry>> = {
  pulse: () => new THREE.IcosahedronGeometry(1, 1).scale(0.13, 0.13, 1.7),
  scatter: () => new THREE.DodecahedronGeometry(0.3, 0),
  // a needle: a long thin spike with an open eye at its tail
  stitch: () =>
    weld(
      [
        [new THREE.OctahedronGeometry(1, 0).scale(0.075, 0.075, 1.9)],
        [new THREE.TorusGeometry(0.3, 0.06, 4, 12).rotateY(Math.PI / 2).scale(1, 0.75, 1.5).translate(0, 0, -2.1)],
      ],
      ['position'],
    ),
  sting: () => {
    // a flat arrowhead with two barbs swept back from the point
    const g = new THREE.BufferGeometry(),
      v = [0, 0, 0.9, 0.42, 0, -0.5, 0, 0, -0.15, 0, 0, 0.9, 0, 0, -0.15, -0.42, 0, -0.5, 0, 0, 0.9, 0, 0.16, -0.3, 0, 0, -0.15, 0, 0, 0.9, 0, 0, -0.15, 0, -0.16, -0.3];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    return g;
  },
};
export class BoltPool {
  readonly pool: ObjectPool<Bolt>;
  /** One batch for each shape. They share the pool, so slot `i` is drawn in one of them and empty in the rest. */
  readonly ms: Partial<Record<Gun, THREE.InstancedMesh>> = {};
  fx: VFXPool | null = null;
  /** Draws the stingers of an upgraded gun, or says no and leaves it to the plain look. `head` is how large their points are. */
  dress: ((r: Ribbons, b: Bolt, p: THREE.Vector3, d: THREE.Vector3) => boolean) | null = null;
  head = 1.25;
  /** The two lines the Needle whirls in its Space move: above 0 while they are out, their middle and their ends. */
  readonly thread: THREE.InstancedMesh;
  sling = 0;
  readonly hub = new THREE.Vector3();
  readonly ends = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(scene: THREE.Scene) {
    this.pool = new ObjectPool<Bolt>(110, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      life: 0,
      t: null,
      dmg: 1,
      w: 1,
      l: 1,
      gun: 'pulse',
      roll: 0,
      quill: null,
    }));
    for (const k of Object.keys(BOLT_SHAPES) as Gun[]) {
      const m = (this.ms[k] = new THREE.InstancedMesh(
        BOLT_SHAPES[k]!(),
        new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false, side: THREE.DoubleSide }),
        this.pool.size + 2, // two over, for the ends of the Needle's lines
      ));
      tintsOf(m);
      m.instanceMatrix.array.fill(0);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }
    this.thread = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 0.4), fog: false, transparent: true, opacity: 0.7, depthWrite: false }),
      2,
    );
    this.thread.frustumCulled = false;
    this.thread.visible = false;
    scene.add(this.thread);
  }
  fire(p: THREE.Vector3, dir: THREE.Vector3, extra: number, target: Target | null, st: ChassisConfig, hot: boolean) {
    const i = this.pool.next,
      b = this.pool.claim();
    b.p.copy(p);
    b.v.copy(dir).multiplyScalar(CFG.boltSpeed + extra);
    b.life = st.reach;
    b.t = target;
    b.dmg = st.dmg;
    b.w = st.bolt[0];
    b.l = st.bolt[1];
    b.gun = this.ms[st.gun] ? st.gun : 'pulse';
    b.roll = rand(TAU);
    b.quill = null;
    const c = this.ms[b.gun]!.instanceColor!.array,
      t = hot ? HOT : st.tint;
    c[i * 3] = t[0];
    c[i * 3 + 1] = t[1];
    c[i * 3 + 2] = t[2];
    this.ms[b.gun]!.instanceColor!.needsUpdate = true;
    return b;
  }
  clear() {
    this.pool.clear();
  }
  /** What follows each bolt, as ribbons of light: a tail wound with two strands behind the Arrow's, a flame behind the
      Hammer's shot that cools as it goes, a crooked little spark behind the Spark's darts. */
  trails(r: Ribbons, ahead: number) {
    for (let at = 0; at < this.pool.items.length; at++) {
      const b = this.pool.items[at];
      if (b.life <= 0 || b.gun === 'stitch' || b.quill) continue;
      const p = _v3.copy(b.p).addScaledVector(b.v, ahead),
        d = _v1.copy(b.v).normalize();
      if (b.gun === 'scatter') {
        const hot = clamp(b.life / 0.24, 0, 1); // white hot at the muzzle, dull red by the time it is spent
        r.start(1.7);
        for (let i = 0; i <= 3; i++) {
          const k = i * 2.1 * (0.5 + hot * 0.5);
          r.to(p.x - d.x * k, p.y - d.y * k, p.z - d.z * k, 1.05 - i * 0.2, 1.7 + hot * 0.7, 0.14 + hot * 0.7, 0.01 + hot * 0.1, hot * 0.6, 1 - i * 0.12);
        }
        r.end();
      } else if (b.gun === 'sting') {
        if (this.dress?.(r, b, p, d)) continue;
        r.start(1.7);
        for (let i = 0; i <= 5; i++) {
          const k = 0.4 + i * 0.75,
            j = i ? 0.55 : 0;
          r.to(p.x - d.x * k + rand(-j, j), p.y - d.y * k + rand(-j, j), p.z - d.z * k + rand(-j, j), 0.42 - i * 0.04, 0.6, 2.6, 0.35, 0.8, 1 - i * 0.15);
        }
        r.end();
      } else {
        const l = this.ms.pulse!.instanceColor!.array,
          o = at * 3,
          R = l[o] * 0.4,
          G = l[o + 1] * 0.4,
          B = l[o + 2] * 0.4;
        r.start(1.7);
        for (let i = 0; i <= 3; i++) {
          const k = i * 2 - 1.7;
          r.to(p.x - d.x * k, p.y - d.y * k, p.z - d.z * k, 0.6 - i * 0.08, R, G, B, 1 - i * 0.3, 1 - i * 0.25);
        }
        r.end();
        const u = _v2.set(d.z, 0, -d.x).normalize(),
          v = _v4.crossVectors(d, u);
        for (const side of [0, Math.PI]) {
          r.start(1.7);
          for (let i = 0; i <= 7; i++) {
            const k = i * 0.75 - 0.6,
              a = side + b.roll + i * 0.8 - b.life * 40,
              w = 0.75 * Math.sin(((i + 0.6) / 7.6) * Math.PI);
            r.to(p.x - d.x * k + (u.x * Math.cos(a) + v.x * Math.sin(a)) * w, p.y - d.y * k + (u.y * Math.cos(a) + v.y * Math.sin(a)) * w, p.z - d.z * k + (u.z * Math.cos(a) + v.z * Math.sin(a)) * w, 0.15, R * 0.3, G * 0.75, B, 0.4, 0.95);
          }
          r.end();
        }
      }
    }
  }
  /** `ahead` is the unspent part of a physics step, so bolts glide between fixed ticks. */
  draw(ahead = 0) {
    const live: Partial<Record<Gun, number>> = {};
    for (const k in this.ms) this.ms[k as Gun]!.instanceMatrix.array.fill(0);
    for (let i = 0; i < this.pool.size; i++) {
      const b = this.pool.items[i];
      if (b.life <= 0 || b.quill) continue;
      live[b.gun] = 1;
      _v3.copy(b.p).addScaledVector(b.v, ahead);
      if (b.gun === 'scatter') {
        // shot tumbles, and sheds an ember now and then
        _q1.setFromAxisAngle(_v1.set(Math.cos(b.roll), Math.sin(b.roll), 0), b.life * 40 + b.roll);
        _v2.setScalar(1);
        if (this.fx && Math.random() < 0.25) this.fx.spark(_v3.x, _v3.y, _v3.z, rand(-2, 2), rand(-2, 2), rand(-2, 2), rand(0.25, 0.5), 0.07, 3.6, 1.6, 0.4, 16, 1);
      } else {
        _q1.setFromUnitVectors(_v2.set(0, 0, 1), _v1.copy(b.v).normalize());
        if (b.gun === 'sting') _v2.setScalar(this.head), _q1.multiply(_q2.setFromAxisAngle(_v1.set(0, 0, 1), b.roll));
        else if (b.gun === 'stitch') {
          _v2.setScalar(1.8);
          const n = b.v.length() * 0.012;
          if (this.fx) for (let k = 1; k < 4; k++) this.fx.spark(_v3.x - _v1.x * n * k, _v3.y - _v1.y * n * k, _v3.z - _v1.z * n * k, 0, 0, 0, 0.09, 0.13, 3, 2, 0.45, 0, 0);
        }
        else _v2.set(b.w, b.w, b.l);
      }
      _m1.compose(_v3, _q1, _v2).toArray(this.ms[b.gun]!.instanceMatrix.array, i * 16);
    }
    if (this.sling > 0) {
      const m = this.ms.stitch!;
      live.stitch = 1;
      this.ends.forEach((e, i) => {
        const far = _v1.copy(e).sub(this.hub).length() || 1;
        _q1.setFromUnitVectors(_v4.set(0, 0, 1), _v1.divideScalar(far));
        _m1.compose(this.hub, _q1, _v4.set(0.12, 0.12, far)).toArray(this.thread.instanceMatrix.array, i * 16);
        _m1.compose(e, _q1, _v4.setScalar(1.3)).toArray(m.instanceMatrix.array, (this.pool.size + i) * 16);
        m.instanceColor!.setXYZ(this.pool.size + i, 3.4, 2.6, 0.7);
      });
      m.instanceColor!.needsUpdate = true;
    }
    for (const k in this.ms) {
      const m = this.ms[k as Gun]!;
      m.visible = !!live[k as Gun];
      m.instanceMatrix.needsUpdate = true;
    }
    this.thread.visible = this.sling > 0;
    this.thread.instanceMatrix.needsUpdate = true;
  }
}

/* =====================================================================
   ETHER ORBS (magnetic pickups)
   ===================================================================== */
export class SoulPool {
  fx: VFXPool;
  readonly pool: ObjectPool<Soul>;
  readonly tints: THREE.InstancedBufferAttribute;
  m: THREE.InstancedMesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;

  constructor(scene: THREE.Scene, fx: VFXPool) {
    this.fx = fx;
    this.pool = new ObjectPool<Soul>(20, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: 0,
      life: 0,
      rich: false,
      swirl: 1,
      e: 0,
    }));
    this.m = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.62, 1),
      new THREE.MeshBasicMaterial({ fog: false }),
      this.pool.size,
    );
    this.tints = tintsOf(this.m);
    this.m.instanceMatrix.array.fill(0);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.m.frustumCulled = false;
    scene.add(this.m);
  }
  clear() {
    this.pool.clear();
  }
  spawn(p: THREE.Vector3, rich: boolean) {
    const i = this.pool.next,
      s = this.pool.claim();
    s.p.copy(p);
    const a = rand(TAU);
    s.v.set(Math.cos(a) * 9, 17, Math.sin(a) * 9);
    s.t = 0;
    s.life = 1;
    s.rich = rich;
    s.swirl = Math.random() < 0.5 ? -1 : 1;
    s.e = 0;
    const c = this.tints.array;
    c[i * 3] = rich ? 0.9 : 3;
    c[i * 3 + 1] = rich ? 3.2 : 2;
    c[i * 3 + 2] = rich ? 2.8 : 0.7;
    this.tints.needsUpdate = true;
  }
  update(dt: number, skiff: PlayerSkiff, onTake: (o: Soul) => void) {
    const m = this.m.instanceMatrix.array,
      c = this.tints.array;
    let live = 0;
    for (let i = 0; i < this.pool.size; i++) {
      const s = this.pool.items[i],
        j = i * 16;
      if (s.life <= 0) {
        m.fill(0, j, j + 16);
        continue;
      }
      live++;
      s.t += dt;
      _v1.copy(skiff.pos).sub(s.p);
      const D = _v1.length();
      if (D < 3.2 && s.t > 0.25 && !skiff.dead) {
        s.life = 0;
        m.fill(0, j, j + 16);
        onTake(s);
        continue;
      }
      // hang for a beat, then a pull that keeps growing; the sideways term bends the path into an arc
      const pull = smooth(0.28, 1.1, s.t),
        sp = 24 + 150 * pull * pull + s.t * 26;
      _v1.multiplyScalar(1 / (D || 1));
      _v2.set(-_v1.z, 0.25, _v1.x).multiplyScalar(s.swirl * clamp(D / 38, 0, 1) * 0.85);
      _v1.add(_v2).normalize().multiplyScalar(sp);
      s.v.lerp(_v1, 1 - Math.exp(-(0.4 + pull * 9) * dt));
      s.p.addScaledVector(s.v, dt);
      _e1.set(s.t * 5, s.t * 7, 0);
      _q1.setFromEuler(_e1);
      // one that passes right by the camera is drawn smaller, or its glow floods the whole picture
      const k = Math.min(1, s.t * 6) * (1 + Math.sin(s.t * 16) * 0.14) * (0.12 + 0.88 * smooth(3, 22, s.p.distanceTo(this.fx.eye)));
      _m1.compose(s.p, _q1, _v2.set(k, k, k)).toArray(m, j);
      s.e += dt * 75;
      while (s.e > 1) {
        s.e--;
        this.fx.spark(
          s.p.x,
          s.p.y,
          s.p.z,
          s.v.x * 0.08 + rand(-1.5, 1.5),
          s.v.y * 0.08 + rand(-1.5, 1.5),
          s.v.z * 0.08 + rand(-1.5, 1.5),
          rand(0.3, 0.7),
          rand(0.08, 0.17),
          c[i * 3],
          c[i * 3 + 1],
          c[i * 3 + 2],
          0,
          1,
        );
      }
    }
    this.m.visible = live > 0;
    this.m.instanceMatrix.needsUpdate = true;
  }
}
