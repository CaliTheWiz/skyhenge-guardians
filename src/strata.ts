/* SKYHENGE GUARDIANS / strata.ts
   What the way in to Sandhenge is made of: sand, banded rock, the cavern under it, the walls and gates people built, and the parts
   of all that which come loose. gorge.ts says where everything is, and nothing here decides what a ship can touch. */
import * as THREE from 'three';
import { carveSmall } from './bake';
import { TAU, clamp, fbm, lerp, rand, seeded, smooth } from './config';
import { desertMaterial } from './desert';
import { GL_PART, PATH } from './furrows';
import { own } from './hollows';
import { BEAM, CRACKS, DROP, FINE, GATE, GRID, LOG, MOUTH, PIT, ROOF, SEAM, SHAFT, SKYLIGHT, START, TILE, UNDER, FALL, lot, roofed as covered, crestward } from './gorge';
import { fabric } from './fabric';
import { GILDED, patinaMaterial } from './patina';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, gem, gemMaterial } from './titan';
import { HALL, SHOPS } from './carvings';
import { over } from './runes';
import { arch, column, gateway, hoop, mass, sign, sun, wall } from './masonry';
import { GOLD, hewn, limb, quarry, rough } from './ruins';
import { giant, mask, vane } from './statues';
import { Geode, cluster, crystalMaterial, drip } from './geodes';
import { boulder } from './stones';
import { GeoBatch, M, box, cyl, weld } from './world';
import type { Drop, Gorge, Lane, Log, When } from './gorge';
import type { Fabric } from './fabric';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SEE = { back: 900, on: 900, round: 960 } as const; // metres of the line worth drawing, behind the ship and ahead, and of the desert in every direction. The storm hides the rest
const TONES = [0xcfae7c, 0xc49d6c, 0xd9bd8e, 0xb98f60];
/** Sand pouring over an edge: where, which side, how wide. */
const FALLS: readonly (readonly [s: number, side: 1 | -1, wide: number])[] = [
  [1850, 1, 26],
  [2060, -1, 34],
  [2300, 1, 30],
  [2460, -1, 34],
  [2690, 1, 26],
  [4090, -1, 30],
  [4700, -1, 40],
  [4980, 1, 40],
  [5470, 1, 26],
  [6420, 1, 30],
  [6620, -1, 30],
  [6980, 1, 30],
  [7250, -1, 30],
];
interface Glow {
  readonly at: THREE.Vector3;
  readonly c: readonly [number, number, number];
  readonly r: number;
}
/** What a crystal can be. Pink is left out: pink means shoot here. */
const HUES: readonly (readonly [number, number, number])[] = [
  [0.25, 1.5, 1.7],
  [2.1, 1.05, 0.22],
  [0.5, 0.75, 2.2],
];

/** Something with much on it: the shape for close to, and the one for far off. */
export interface Cut {
  readonly near: THREE.BufferGeometry;
  readonly far: THREE.BufferGeometry;
}

export class Strata {
  readonly rock = this.rockMaterial();
  readonly stone = patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 0.9 }, GILDED, null, 'mesh');
  /** The ring that starts the race. */
  spot!: THREE.Group;
  /** The pink stones that can be shot: on the teeth of the roof that hang until then. */
  readonly gems: { readonly o: THREE.Mesh; readonly mat: THREE.ShaderMaterial; readonly drop: Drop; hit: number }[] = [];
  /** Seconds since the ground gave way, or below 0. */
  pitT = -1;
  onPit: (x: number, y: number, z: number) => void = () => {};
  private readonly parts: { readonly o: THREE.Object3D; readonly s0: number; readonly s1: number; readonly reach: number; readonly when: When }[] = [];
  private readonly glows: Glow[] = [];
  private readonly logs: { l: Log; o: THREE.Object3D }[] = [];
  private readonly teeth: { d: Drop; o: THREE.Object3D }[] = [];
  private slabs!: THREE.InstancedMesh;
  private readonly plates: { at: THREE.Vector3; yaw: number; wait: number; spin: THREE.Vector3 }[] = [];
  /** The two halves of the door in the first shortcut, and seconds since it began to open, or below 0. */
  private readonly leaves: THREE.Object3D[] = [];
  private doorT = -1;
  private readonly crackU = { uAt: { value: 0 }, uTime: TIME };
  /** The desert away from the line, in squares. */
  private readonly squares: { readonly o: THREE.Object3D; readonly x: number; readonly z: number; when: When }[] = [];
  /** What the den's roof is cut by: the hole it always had, and the one there is once the desert is free. */
  private readonly skylight: { roof: THREE.BufferGeometry; cuts: readonly [THREE.BufferAttribute, THREE.BufferAttribute]; sky: THREE.Mesh } = null!;

  constructor(private readonly g: Gorge) {}
  /** Builds all of it, with places to stop on the way. */
  *raise(): Making<void> {
    const { g } = this;
    yield* this.crystals();
    yield* this.ground(g.main);
    for (const w of g.ways) yield* this.ground(w);
    this.crust();
    yield;
    this.brow();
    yield;
    yield* this.hollow();
    yield* this.desert();
    yield* this.masonry(g.main);
    for (const w of g.ways) yield* this.masonry(w);
    for (const what of [() => this.temple(g.ways[0]), this.columns, this.tooth, this.sandfalls, this.cracks, this.pit, this.wind, this.gate]) {
      what.call(this);
      yield;
    }
  }
  /** Adds something that is only drawn while the ship is near that part of the line. */
  /** `reach` is how far off it can still be made out through the storm. `when` it is there: with the course, once that is buried, or always, which is what
      everything before `SEAM` and in the den is. */
  add(o: THREE.Object3D, s0: number, s1 = s0, reach = 1e4, when: When = s0 < SEAM - 20 || s0 >= this.g.long ? 'both' : 'race') {
    this.g.root.add(o);
    this.parts.push({ o, s0, s1, reach, when });
    return o;
  }
  /** Axes at a point of a line: x to the right, y up from the floor, z back the way you came. */
  frame(s: number, L: Lane = this.g.main) {
    const c = L.at(s);
    return M(c.x, c.y, c.z, 0, c.yaw);
  }
  /** Where something on a line is, counted along the main one. */
  private range(L: Lane, s: number): [number, number] {
    return L === this.g.main ? [s, s] : [L.from, L.to];
  }

  /* ---------- sand and rock ---------- */
  private rockMaterial() {
    return desertMaterial(() => this.g.mounds);
  }
  /** Readies a shape for the rock's shader when nothing glows on it. `cave` is how much of the cavern's cold it has. */
  plain(q: THREE.BufferGeometry, cave = 0) {
    const n = q.attributes.position.count,
      a = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) a[i * 4 + 3] = cave;
    q.setAttribute('aGlow', new THREE.BufferAttribute(a, 4));
    if (!q.attributes.color) q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return q;
  }
  /** The same for what stands in the dark, with the light of the crystals near it. */
  private lit(q: THREE.BufferGeometry, cave: number) {
    this.plain(q, cave);
    q.computeBoundingSphere();
    const p = q.attributes.position,
      n = q.attributes.normal,
      g = q.attributes.aGlow,
      { center, radius } = q.boundingSphere!,
      near = this.glows.filter(o => o.at.distanceTo(center) < o.r + radius),
      at = V(),
      to = V();
    for (let i = 0; i < p.count; i++) {
      const c = [0, 0, 0];
      at.fromBufferAttribute(p, i);
      for (const o of near) {
        const far = to.subVectors(o.at, at).length();
        if (far > o.r) continue;
        const k = (1 - far / o.r) ** 2 * 1.25 * (0.55 + 0.45 * ((to.x * n.getX(i) + to.y * n.getY(i) + to.z * n.getZ(i)) / Math.max(far, 0.1)));
        for (let u = 0; u < 3; u++) c[u] += o.c[u] * k;
      }
      g.setXYZ(i, c[0] + 0.05, c[1] + 0.045, c[2] + 0.06);
    }
    return q;
  }
  /** One line's floor, sides, roof, and the desert beyond the sides. */
  private *ground(L: Lane): Making<void> {
    const main = L === this.g.main,
      every = 7,
      rows = Math.ceil((L.long - L.s0) / every) + 1,
      half: (readonly [f: number, out: number])[] = [
        [0.02, 0.4],
        [0.1, 0.9],
        [0.24, 1.2],
        [0.27, 4],
        [0.46, 4.4],
        [0.5, 7],
        [0.7, 7.6],
        [0.73, 10.4],
        [0.92, 11],
        [1, 13.5],
      ],
      floor = main ? [-0.96, -0.82, -0.66, -0.5, -0.33, -0.16, 0, 0.16, 0.33, 0.5, 0.66, 0.82, 0.96] : [-0.96, -0.72, -0.4, 0, 0.4, 0.72, 0.96],
      beyond = main ? [20, 52, 104, 170] : [],
      cols = (half.length + beyond.length) * 2 + floor.length,
      over = [-1, -0.8, -0.55, -0.28, 0, 0.28, 0.55, 0.8, 1],
      wide = cols + over.length,
      pos: number[] = [],
      col: number[] = [],
      out: number[] = [], // for each point: how much of it is under rock
      idx: number[][] = [],
      cuts: number[] = [],
      per = 24,
      other = main ? this.g.ways : [this.g.main],
      _p = V(),
      /** How far a point is from the inside of the other line where the two meet, and below 0 in it. The shader cuts along 0, so
          that the edge of a mouth is a clean one. */
      mouth = (x: number, y: number, z: number, s: number, floor: boolean) => {
        let d = 20;
        if (main && floor) return d; // the main line's own floor is never cut, and the other's runs in under its edge
        for (const o of other) {
          const guess = main ? (s < (o.from + o.to) / 2 ? s - o.from : o.long - (o.to - s)) : s < L.long / 2 ? L.from + s : L.to - (L.long - s);
          if (main && (guess < -20 || guess > o.long + 20 || (guess > 260 && guess < o.long - 260))) continue;
          if (!main && s > 260 && s < L.long - 260) continue;
          const u = o.along(x, z, guess),
            c = o.at(u),
            a = Math.abs(o.side(x, z, c)),
            b = y - c.y;
          if (main && (u < 4 || u > o.long - 4)) continue;
          d = Math.min(d, Math.max(a - o.wide(c, b) + (floor ? 11 : 0), b - c.h));
        }
        return Math.max(d, -20);
      };
    for (let i = 0; i < rows; i++) {
      if (i % 24 === 23) yield;
      const s = Math.min(L.long, L.s0 + i * every),
        c = { ...L.at(s) },
        turn = main ? (L.at(s + 24).yaw - L.at(s - 24).yaw) / 48 : 0,
        end = main ? s - L.s0 : 1e3, // at the back it climbs over a dune that shuts the view
        lift = 66 * smooth(265, 95, end) - 96 * smooth(70, 0, end),
        steep = smooth(2.4, 1, c.run / c.h),
        // the first shortcut starts and ends in daylight
        dark = L === this.g.ways[0] ? smooth(FALL, FALL + 90, s) * smooth(L.long - 80, L.long - 170, s) : c.cave * (main && s > MOUTH.s0 - 100 ? smooth(MOUTH.s0 - 20, MOUTH.s0 + 90, s) : smooth(ROOF.s0 - 60, ROOF.s0 + 70, main ? s : 5000) * smooth(ROOF.s1 + 10, ROOF.s1 - 120, main ? s : 5000)),
        shade = lerp(1, 0.62, dark),
        put = (a: number, b: number, q: number, floor = false) => {
          _p.set(c.x + Math.cos(c.yaw) * a, c.y + b + lift, c.z - Math.sin(c.yaw) * a);
          pos.push(_p.x, _p.y, _p.z);
          const k = q * shade;
          col.push(k, k * lerp(0.94, 1, k), k * lerp(0.92, 1, k));
          out.push(dark);
          cuts.push(!main || (s > 1700 && s < 5700) ? mouth(_p.x, _p.y, _p.z, s, floor) : 20);
        },
        ends: [number, number][] = [],
        side = (k: 1 | -1) => {
          const up = half.map(([f, o], j) => {
            const b = steep > 0.5 ? f * c.h : c.h * smooth(0, 1, f),
              bumps = fbm(s * 0.045 + k * 31, b * 0.07 + 7) * 7 + fbm(s * 0.16 + k * 9, b * 0.2) * 2.2, // only outward, so that nothing you see is in the way
              flat = lerp(c.w + c.run * f, L.wide(c, b), steep);
            return [k * (flat + (o + bumps) * smooth(0, 0.12, f) * steep * (main ? 1 : 0.4)), b, lerp(0.62, 1.08, smooth(0, 0.8, f)) * lerp(1, j % 2 ? 1 : 0.9, steep) + (1 - steep) * 0.3 * (1 - f)] as const;
          });
          const last = up[up.length - 1][0],
            inner = Math.sign(turn) === -k ? 0.8 / Math.max(1e-4, Math.abs(turn)) - Math.abs(last) : 1e4;
          ends.push([last, c.h]);
          return [
            ...up,
            ...beyond.map((d, j) => {
              const e = Math.min(d, Math.max(4 + j * 2, inner - (beyond.length - 1 - j) * 10)), // the last of it goes under the sheet at a slant, not down a step
                a = last + k * e,
                x = c.x + Math.cos(c.yaw) * a,
                z = c.z - Math.sin(c.yaw) * a;
              return [a, lerp(c.h + 3 * fbm(s * 0.02, k * 4 + j), this.g.land(x, z) - c.y - lift, crestward(e, c.run / c.h)) - (j === beyond.length - 1 ? 6 : 0), 1] as const;
            }),
          ];
        },
        left = side(-1).reverse(),
        mid = floor.map(f => [f * c.w, -0.15 - 0.75 * fbm(s * 0.05 + f * 3, f * 4 + 2) + steep * Math.abs(f) ** 9 * 1.6, lerp(1, lerp(1, 0.7, steep), Math.abs(f) ** 3)] as const);
      for (const [a, b, q] of left) put(a, b, q);
      for (const [a, b, q] of mid) put(a, main ? b : b - 0.3, q, true);
      for (const [a, b, q] of side(1)) put(a, b, q);
      // the roof, held up by the two walls
      for (const u of over) {
        const a = u < 0 ? -u * ends[0][0] : u * ends[1][0];
        put(a, c.h + (1 - u * u) * (3 + 7 * fbm(s * 0.05, a * 0.05 + 3)) + (Math.abs(u) < 1 ? 2.4 * fbm(s * 0.2, a * 0.17) : 0), 0.7);
      }
      if (!i) continue;
      const part = (idx[((i - 1) / per) | 0] ??= []),
        roofed = !main || (covered(s - every) && (s <= ROOF.s1 || s > MOUTH.s0)),
        quad = (o: number, down: boolean) => {
          const p = o + wide;
          if (cuts[o] <= 0 && cuts[o + 1] <= 0 && cuts[p] <= 0 && cuts[p + 1] <= 0) return;
          if (down) part.push(o, p, o + 1, o + 1, p, p + 1);
          else part.push(o, o + 1, p, o + 1, p + 1, p);
        };
      for (let j = 0; j < cols - 1; j++) {
        const far = j < beyond.length || j >= cols - 1 - beyond.length;
        if (far && main && ((s > ROOF.s0 - 2 && s < ROOF.s1 - 40) || s > MOUTH.s0 + 8)) continue;
        quad((i - 1) * wide + j, false);
      }
      if (roofed) for (let j = 0; j < over.length - 1; j++) quad((i - 1) * wide + cols + j, true);
    }
    // the desert beyond must not lie across another part of the line
    if (main) {
      const cut = new Uint8Array(pos.length / 3);
      for (let i = 0; i < rows; i++) {
        if (i % 100 === 0) yield;
        for (let j = 0; j < cols; j++) {
          if (j >= beyond.length && j < cols - beyond.length) continue;
          const o = i * wide + j;
          const s = Math.min(L.long, L.s0 + i * every),
            c = L.at(s);
          if (this.g.crosses(pos[o * 3], pos[o * 3 + 2], s, c.w + c.run)) cut[o] = 1;
        }
      }
      for (const part of idx) {
        let n = 0;
        for (let i = 0; i < part.length; i += 3) if (!cut[part[i]] && !cut[part[i + 1]] && !cut[part[i + 2]]) for (let k = 0; k < 3; k++) part[n++] = part[i + k];
        part.length = n;
      }
    }
    yield;
    // light that the crystals throw on the rock round them
    const glow = new Float32Array((pos.length / 3) * 4),
      near = [...this.glows];
    for (let i = 0; i < out.length; i++) {
      glow[i * 4 + 3] = out[i];
      if (!out[i]) continue;
      for (const q of near) {
        const d2 = (q.at.x - pos[i * 3]) ** 2 + (q.at.y - pos[i * 3 + 1]) ** 2 + (q.at.z - pos[i * 3 + 2]) ** 2;
        if (d2 > q.r * q.r) continue;
        const k = (1 - Math.sqrt(d2) / q.r) ** 2 * 1.25;
        for (let j = 0; j < 3; j++) glow[i * 4 + j] += q.c[j] * k;
      }
    }
    yield;
    const whole = new THREE.BufferGeometry();
    whole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    whole.setIndex(idx.flat());
    yield;
    whole.computeVertexNormals();
    // out there it takes the light just as the sheet under everything does, or where one goes under the other there is a jagged line
    if (main) {
      const nor = whole.attributes.normal;
      for (let i = 0; i < rows; i++) {
        if (i % 100 === 0) yield;
        for (let j = 0; j < cols; j++) {
          const d = beyond.length - 1 - Math.min(j, cols - 1 - j);
          if (d < 0) continue;
          const o = i * wide + j,
            far = beyond[d],
            [x, z] = [pos[o * 3], pos[o * 3 + 2]],
            nx = (this.g.land(x - GRID, z) - this.g.land(x + GRID, z)) / (2 * GRID),
            nz = (this.g.land(x, z - GRID) - this.g.land(x, z + GRID)) / (2 * GRID),
            k = smooth(20, 104, far),
            n = V(nor.getX(o), nor.getY(o), nor.getZ(o)).lerp(V(nx, 1, nz).normalize(), k).normalize();
          nor.setXYZ(o, n.x, n.y, n.z);
        }
      }
    }
    yield;
    whole.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    whole.setAttribute('aGlow', new THREE.BufferAttribute(glow, 4));
    whole.setAttribute('aCut', new THREE.Float32BufferAttribute(cuts, 1));
    for (const [n, part] of idx.entries()) {
      if (!part.length) continue;
      const m = new THREE.Mesh(this.piece(whole, part), this.rock),
        s0 = L.s0 + n * per * every;
      m.receiveShadow = true;
      if (main) this.add(m, s0, s0 + per * every);
      else this.add(m, L.from, L.to);
      if (n % 3 === 2) yield;
    }
  }
  /** Some of a shape's triangles as a shape of their own, so that what is round a bend or behind is skipped. */
  private piece(whole: THREE.BufferGeometry, faces: number[]) {
    const q = new THREE.BufferGeometry(),
      used = new Map<number, number>(),
      order: number[] = [],
      own = faces.map(i => {
        let k = used.get(i);
        if (k === undefined) {
          used.set(i, (k = order.length));
          order.push(i);
        }
        return k;
      });
    for (const name of ['position', 'normal', 'color', 'aGlow', 'aCut']) {
      const { array: all, itemSize: n } = whole.attributes[name],
        part = new Float32Array(order.length * n);
      order.forEach((i, j) => part.set((all as Float32Array).subarray(i * n, i * n + n), j * n));
      q.setAttribute(name, new THREE.BufferAttribute(part, n));
    }
    q.setIndex(own);
    return q;
  }
  /** The desert goes on over the cavern: what you see past the hole as you come up to it. */
  private crust() {
    const { x, z, yaw } = { ...this.g.at(ROOF.s0) },
      n = 25,
      q = new THREE.PlaneGeometry(420, 240, n - 1, 30).rotateX(-Math.PI / 2).translate(0, 0, -120),
      p = q.attributes.position;
    q.applyMatrix4(M(x, 0, z, 0, yaw));
    // level over the roof, and only past that down or up to the ground all round, which lies deep under the cavern as far as its first bend
    const on = Array.from({ length: p.count }, (_, i) => 240 - ((i / n) | 0) * 8);
    for (let i = 0; i < p.count; i++) p.setY(i, lerp(60 - 0.8 * fbm(i * 0.4, 3), this.g.bed(p.getX(i), p.getZ(i)) - 0.6, smooth(136, 192, on[i])));
    const keep: number[] = [],
      ix = q.index!;
    for (let i = 0; i < ix.count; i += 3) {
      let ok = true;
      for (let k = 0; k < 3; k++) if (on[ix.getX(i + k)] > 60 && !this.g.clear(p.getX(ix.getX(i + k)), p.getZ(ix.getX(i + k)), 4)) ok = false;
      if (ok) for (let k = 0; k < 3; k++) keep.push(ix.getX(i + k));
    }
    q.setIndex(keep);
    q.computeVertexNormals();
    const m = new THREE.Mesh(this.plain(q), this.rock);
    m.receiveShadow = true;
    this.add(m, ROOF.s0 - 200, ROOF.s0 + 10);
    // the broken edge of it
    const b = new GeoBatch(seeded(61)),
      rng = seeded(62),
      at = M(x, 0, z, 0, yaw);
    for (let i = 0; i < 34; i++) {
      const a = (i - 16.5) * 4.4;
      b.add(box(5.4, 9 + rng() * 5, 8 + rng() * 7), at.clone().multiply(M(a, 54.5 - rng() * 2, -2 - rng() * 2, rng() * 0.2 - 0.1, rng() * 0.5, rng() * 0.2 - 0.1)), 0xffffff, { rough: 1.4, jitter: 0.1 });
    }
    this.add(new THREE.Mesh(this.plain(b.build()), this.rock), ROOF.s0 - 200, ROOF.s0);
  }

  /** The rock over the way down to the scorpion's den: a face of great broken stones, with the dark under them. */
  private brow() {
    const b = new GeoBatch(seeded(63)),
      rng = seeded(64),
      at = this.frame(MOUTH.s0),
      { h, w, run } = { ...this.g.at(MOUTH.s0) },
      half = w + run;
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 17; i++) {
        const u = ((i + (j % 2) * 0.5) / 16) * 2 - 1,
          x = u * (half + 34 - j * 5),
          arch = Math.abs(x) < half ? 7 * (1 - (x / half) ** 2) : -Math.min(h + 6, (Math.abs(x) - half) * 2.4),
          y = h + 3 + arch + j * 9;
        if (j && y > h + 46 - 22 * u * u) continue;
        for (let k = y; k > (Math.abs(x) < half + 2 ? y - 1 : 0); k -= 13) b.add(new THREE.IcosahedronGeometry(1, 1), at.clone().multiply(M(x, k, 3 - j * 6 + rng() * 5, rng() * 0.5, rng() * 6, rng() * 0.5, 9 + rng() * 5, 7 + rng() * 3, 9 + rng() * 5)), 0xffffff, { rough: 1.5, jitter: 0.08 });
      }
    // long teeth hang from the edge
    for (let i = 0; i < 15; i++) {
      const u = ((i + 0.5) / 15) * 2 - 1,
        long = 7 + rng() * 9 + 6 * u * u;
      b.add(cyl(3 + rng() * 1.6, 0.1, long, 7), at.clone().multiply(M(u * half * 0.95, h + 5 * (1 - u * u) - long / 2 + 3, -2 + rng() * 5, 0, rng() * 6)), 0xffffff, { rough: 0.9, jitter: 0.1 });
    }
    const m = new THREE.Mesh(this.plain(b.build()), this.rock);
    m.castShadow = m.receiveShadow = true;
    this.add(m, MOUTH.s0, MOUTH.s0);
  }
  /** Where the light in the den comes in, over its middle: how wide the hole is. */
  private static readonly HOLE = 21;
  /** The den: its floor, its side and its roof, with what glows in it baked in as in the rest of the rock. */
  private *hollow(): Making<void> {
    const d = this.g.den,
      n = 96,
      group = new THREE.Group(),
      near = this.glows.filter(q => d.far(q.at.x, q.at.z) < d.r + 30),
      make = (rows: number, at: (i: number, a: number, out: THREE.Vector3) => number, cut: (p: THREE.Vector3) => number, flip: boolean) => {
        const pos: number[] = [],
          col: number[] = [],
          glow: number[] = [],
          cuts: number[] = [],
          idx: number[] = [],
          p = V();
        for (let i = 0; i <= rows; i++)
          for (let j = 0; j <= n; j++) {
            const k = at(i, ((j % n) / n) * TAU, p);
            pos.push(p.x, p.y, p.z);
            col.push(k, k * 0.97, k * 0.95);
            cuts.push(cut(p));
            const c = [0, 0, 0];
            for (const q of near) {
              const far = q.at.distanceTo(p);
              if (far < q.r) for (let u = 0; u < 3; u++) c[u] += q.c[u] * (1 - far / q.r) ** 2 * 1.25;
            }
            // and the day that falls in through the roof
            const day = 0.55 * Math.exp(-((d.far(p.x, p.z) / 46) ** 2));
            glow.push(c[0] + day * 1.5, c[1] + day * 1.05, c[2] + day * 0.6, 1 - day * 0.8);
            if (!i || !j) continue;
            const o = i * (n + 1) + j;
            if (flip) idx.push(o - n - 2, o - n - 1, o - 1, o - 1, o - n - 1, o);
            else idx.push(o - n - 2, o - 1, o - n - 1, o - 1, o, o - n - 1);
          }
        const q = new THREE.BufferGeometry();
        q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        q.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 4));
        q.setAttribute('aCut', new THREE.Float32BufferAttribute(cuts, 1));
        q.setIndex(idx);
        q.computeVertexNormals();
        // where it closes on itself the light has to agree
        const nor = q.attributes.normal;
        for (let i = 0; i <= rows; i++) {
          const a = i * (n + 1),
            v = V(nor.getX(a) + nor.getX(a + n), nor.getY(a) + nor.getY(a + n), nor.getZ(a) + nor.getZ(a + n)).normalize();
          for (const k of [a, a + n]) nor.setXYZ(k, v.x, v.y, v.z);
        }
        const m = new THREE.Mesh(q, this.rock);
        m.receiveShadow = true;
        group.add(m);
        return q;
      },
      mouth = (p: THREE.Vector3) => {
        const { w, h, run } = this.g.at(this.g.long),
          C = Math.cos(d.yaw),
          S = Math.sin(d.yaw),
          a = Math.abs((p.x - d.x) * C - (p.z - d.z) * S),
          on = (p.x - d.x) * S + (p.z - d.z) * C;
        return on < 0 ? 20 : Math.max(a - w - run * clamp((p.y - d.y) / h, 0, 1), p.y - d.y - h - 1);
      };
    make(44, (i, a, p) => {
      const r = (d.r + 3) * (i / 44) ** 0.9;
      p.set(d.x + Math.cos(a) * r, 0, d.z + Math.sin(a) * r);
      p.y = d.floor(p.x, p.z);
      return lerp(1.02, 0.7, i / 44);
    }, () => 20, true);
    yield;
    make(13, (i, a, p) => {
      const f = i / 13,
        bump = 6 * fbm(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + f * 2.4) + 2.4 * fbm(Math.cos(a) * 15, Math.sin(a) * 15 + f * 6),
        r = d.r + bump * smooth(0, 0.15, f) * (0.35 + 0.65 * smooth(8, 20, mouth(p.set(d.x + Math.cos(a) * d.r, d.y + 20, d.z + Math.sin(a) * d.r))));
      p.set(d.x + Math.cos(a) * r, d.y - 6 + (d.wall + 14) * f, d.z + Math.sin(a) * r);
      return lerp(0.66, 0.92, f);
    }, mouth, true);
    yield;
    const roof = make(26, (i, a, p) => {
      const f = 1 - i / 26,
        r = (d.r + 11) * f ** 0.8; // past the furthest back that the wall goes, or one looks out between the two
      p.set(d.x + Math.cos(a) * r, 0, d.z + Math.sin(a) * r);
      p.y = d.top(p.x, p.z) + 7 * fbm(p.x * 0.05, p.z * 0.05 + 4) + (i ? 0 : -4);
      return 0.72;
    }, p => d.far(p.x, p.z) - Strata.HOLE - 3 * fbm(p.x * 0.2, p.z * 0.2), true);
    this.add(group, this.g.long, this.g.long);
    // once the desert is free most of the middle has come down, and that is the way in from above
    const at = roof.attributes.position,
      wide = new THREE.BufferAttribute(Float32Array.from({ length: at.count }, (_, i) => d.far(at.getX(i), at.getZ(i)) - SKYLIGHT.r + 1), 1);
    // the day outside, seen through the hole, and what of it comes down
    const sky = new THREE.Mesh(new THREE.CircleGeometry(Strata.HOLE + 9, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.08, 0.66), fog: false }));
    sky.position.set(d.x, d.y + d.h + 9, d.z);
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(Strata.HOLE - 3, Strata.HOLE + 20, d.h + 8, 40, 1, true).translate(0, (d.h + 8) / 2, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME },
        vertexShader: 'varying vec2 vU; varying float vR, vD; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; varying float vR, vD; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 18., vU.y * 2. + uTime * .2)); gl_FragColor = vec4(vec3(1.2, .82, .46) * vR * vR * vR * (.05 + .24 * vU.y) * smoothstep(0., .12, vU.y) * (.5 + n) * smoothstep(6., 50., vD), 1.); }`,
      }),
    );
    shaft.position.set(d.x, d.y, d.z);
    this.add(sky, this.g.long, this.g.long, undefined, 'race');
    Object.assign(this, { skylight: { roof, cuts: [roof.attributes.aCut, wide], sky } });
    this.add(shaft, this.g.long, this.g.long);
    // teeth in the roof, stumps and old bones at the foot of the sides
    const rng = seeded(92),
      stone: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 74; i++) {
      const a = rng() * TAU,
        r = d.r * (0.36 + 0.6 * rng() ** 0.7), // none in the middle, where the roof opens
        x = d.x + Math.cos(a) * r,
        z = d.z + Math.sin(a) * r,
        long = 7 + rng() * 17;
      if (r < SKYLIGHT.r + 4) continue;
      stone.push(drip(long + 4, long * 0.22, i, false, 9, 8).applyMatrix4(M(x, d.top(x, z) + 3 - long, z, 0, rng() * 6)));
    }
    yield;
    for (let i = 0; i < 40; i++) {
      const a = rng() * TAU,
        r = d.r - 2 - rng() * 7,
        x = d.x + Math.cos(a) * r,
        z = d.z + Math.sin(a) * r,
        long = 5 + rng() * 15;
      if (d.door(x, z) > 0 || this.glows.some(q => Math.hypot(q.at.x - x, q.at.z - z) < 11)) continue;
      stone.push(drip(long + 1.5, long * 0.27, i + 100, true, 12, 10).applyMatrix4(M(x, d.floor(x, z) - 1.5, z, 0, rng() * 6)));
    }
    yield;
    this.add(new THREE.Mesh(this.lit(weld(stone.map(q => [q] as const)), 0.9), this.rock), this.g.long, this.g.long);
  }

  /** The desert in every direction, as far as anybody can see through the storm: one sheet under everything, in squares. */
  private *desert(): Making<void> {
    const g = this.g,
      gap = GRID,
      n = 14,
      side = gap * n,
      y = (i: number, j: number) => g.corner(i, j),
      want = new Map<string, [number, number]>();
    for (const q of g.middle)
      for (let u = -3; u <= 3; u++)
        for (let v = -3; v <= 3; v++) {
          const i = Math.floor(q.x / side) + u,
            j = Math.floor(q.z / side) + v;
          want.set(`${i} ${j}`, [i, j]);
        }
    let many = 0;
    for (const [I, J] of want.values()) {
      if (++many % 8 === 0) yield;
      const pos: number[] = [],
        nor: number[] = [],
        idx: number[] = [],
        open: boolean[] = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const a = I * n + i,
            b = J * n + j,
            nx = (y(a - 1, b) - y(a + 1, b)) / (2 * gap),
            nz = (y(a, b - 1) - y(a, b + 1)) / (2 * gap),
            l = Math.hypot(nx, 1, nz);
          pos.push(a * gap, y(a, b), b * gap);
          nor.push(nx / l, 1 / l, nz / l);
          open.push(g.holed(a * gap, b * gap));
        }
      const put = (p: number, q: number, r: number) => {
        if (!open[p] && !open[q] && !open[r]) idx.push(p, q, r);
      };
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const o = j * (n + 1) + i;
          put(o, o + n + 1, o + 1);
          put(o + 1, o + n + 1, o + n + 2);
        }
      if (!idx.length) continue;
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      q.setIndex(idx);
      const m = new THREE.Mesh(this.plain(q), this.rock);
      m.receiveShadow = true;
      g.root.add(m);
      this.squares.push({ o: m, x: (I + 0.5) * side, z: (J + 0.5) * side, when: 'both' });
    }
  }

  /** The same where the course was, for when that is buried: finer, since one flies low over it, and with nothing left open but the way down into the den.
      Last of all, because what stands about says where the ground has to stay as it is. */
  *sands(): Making<void> {
    const g = this.g,
      n = TILE,
      side = FINE * n,
      want = new Map<string, [number, number]>(),
      d = g.den;
    for (let s = SEAM - 40; s <= g.long + 400; s += 60) {
      const p = s < g.long ? g.place(s, 0, 0, _v) : _v.set(d.x + Math.cos(s) * 300, 0, d.z + Math.sin(s) * 300);
      for (const u of [-1, 0, 1])
        for (const v of [-1, 0, 1]) {
          const i = Math.floor((p.x + u * 380) / side),
            j = Math.floor((p.z + v * 380) / side);
          want.set(`${i} ${j}`, [i, j]);
        }
    }
    const had = new Map(this.squares.map(q => [`${Math.floor(q.x / side)} ${Math.floor(q.z / side)}`, q]));
    for (const [key, [I, J]] of want) {
      yield;
      const pos: number[] = [],
        nor: number[] = [],
        idx: number[] = [],
        open: boolean[] = [];
      for (let j = 0; j <= n; j++)
        for (let i = 0; i <= n; i++) {
          const a = I * n + i,
            b = J * n + j,
            nx = (g.heap(a - 1, b) - g.heap(a + 1, b)) / (2 * FINE),
            nz = (g.heap(a, b - 1) - g.heap(a, b + 1)) / (2 * FINE),
            l = Math.hypot(nx, 1, nz),
            [x, z] = [a * FINE, b * FINE];
          pos.push(x, g.wild(x, z) - (own(x, z) ? 5 : 0), z);
          nor.push(nx / l, 1 / l, nz / l);
          open.push(this.kept(x, z) || d.far(x, z) < SKYLIGHT.r + 10);
        }
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const o = j * (n + 1) + i;
          for (const [p, q, r] of [
            [o, o + n + 1, o + 1],
            [o + 1, o + n + 1, o + n + 2],
          ])
            if (!open[p] && !open[q] && !open[r]) idx.push(p, q, r);
        }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      q.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      q.setIndex(idx);
      const m = new THREE.Mesh(this.plain(q), this.rock),
        old = had.get(key);
      m.receiveShadow = true;
      g.root.add(m);
      if (old) this.split(old, side);
      this.squares.push({ o: m, x: (I + 0.5) * side, z: (J + 0.5) * side, when: 'free' });
    }
    yield;
    this.rim();
  }
  /** Whether the course is still there to be seen at a spot once the rest of it is buried. */
  private kept(x: number, z: number) {
    const { s, far } = this.g.near(x, z);
    return s < SEAM - 30 && far < 200;
  }
  /** A piece of the sheet where the free sand takes its place. What of it lies beside the kept part of the course stays, as the free sand
      leaves that open and the course's own ground does not reach all the way across it, on the inside of a bend least. */
  private split(old: { readonly o: THREE.Object3D; readonly x: number; readonly z: number; when: When }, side: number) {
    const whole = (old.o as THREE.Mesh).geometry,
      p = whole.attributes.position,
      idx = whole.index!.array,
      stays: number[] = [],
      goes: number[] = [];
    for (let i = 0; i < idx.length; i += 3) {
      const t = [idx[i], idx[i + 1], idx[i + 2]];
      (t.some(k => this.kept(p.getX(k), p.getZ(k))) ? stays : goes).push(...t);
    }
    old.when = 'race';
    if (!stays.length) return;
    if (!goes.length) {
      old.when = 'both';
      return;
    }
    const q = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(whole.attributes)) q.setAttribute(name, a);
    q.setIndex(stays);
    whole.setIndex(goes);
    const m = new THREE.Mesh(q, this.rock);
    m.receiveShadow = true;
    this.g.root.add(m);
    this.squares.push({ o: m, x: old.x, z: old.z, when: 'both' });
  }
  /** Round the hole in the den's roof: the sand comes up to it, and under that is the broken edge of the rock. */
  private rim() {
    const d = this.g.den,
      { r, lip } = SKYLIGHT,
      n = 72,
      under = d.y + d.dome(r) - 3,
      /** From out on the sand in over the edge and down: how far from the middle, and how high, or on the sand if there is no saying. */
      rows: readonly (readonly [number, number | null])[] = [[r + 32, null], [r + 20, null], [r + 9, null], [r + 3, null], [r - 0.5, under + lip * 1.05], [r + 0.5, under + lip * 0.7], [r - 1, under + lip * 0.35], [r + 2, under]],
      pos: number[] = [],
      idx: number[] = [];
    rows.forEach(([far, y], i) => {
      for (let j = 0; j <= n; j++) {
        const a = ((j % n) / n) * TAU,
          k = far + (i > 2 ? 3.4 * (fbm(Math.cos(a) * 4 + 5, Math.sin(a) * 4 + i * 0.7) - 0.4) : 0),
          x = d.x + Math.cos(a) * k,
          z = d.z + Math.sin(a) * k;
        pos.push(x, (y ?? this.g.wild(x, z) + (i ? 0.25 : -0.7)) + (i > 3 ? 1.6 * (fbm(a * 5 + i, 3) - 0.5) : 0), z);
        if (!i || !j) continue;
        const o = i * (n + 1) + j;
        idx.push(o - n - 2, o - 1, o - n - 1, o - 1, o, o - n - 1);
      }
    });
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setIndex(idx);
    q.computeVertexNormals();
    const m = new THREE.Mesh(this.plain(q), this.rock);
    m.receiveShadow = true;
    this.add(m, this.g.long, this.g.long, undefined, 'free');
  }
  /** Buries the course under the sand, or lays it bare again. */
  bury(on: boolean) {
    this.g.buried = on;
    this.skylight.roof.setAttribute('aCut', this.skylight.cuts[+on]);
  }

  /* ---------- the cavern ---------- */
  /** Crystals along the foot of the cavern's walls and in its roof. Their light is baked into the rock. */
  private *crystals(): Making<void> {
    const rng = seeded(1207),
      // gathered by the stretch they stand in, a mesh to a stretch
      held = new Map<string, { g: Geode; range: [number, number]; roots: THREE.BufferGeometry[] }>(),
      put = (L: Lane, s: number, a: number, b: number, size: number, hue: number, down = false) => {
        const [s0, s1] = this.range(L, s);
        crystal(L.place(s, a, b, V()), L === this.g.main ? [Math.floor(s / 90) * 90, Math.floor(s / 90) * 90 + 90] : [s0, s1], `${L.from} ${Math.floor(s / 90)}`, Math.round(s * 3 + a), size, hue, down);
      },
      crystal = (at: THREE.Vector3, range: [number, number], key: string, seed: number, size: number, hue: number, down: boolean) => {
        let h = held.get(key);
        if (!h) held.set(key, (h = { g: new Geode(), range, roots: [] }));
        const q = seeded(seed + 7);
        cluster(h.g, at, size, HUES[hue], down ? -1 : 1, q);
        // the broken rock that they grew out of
        for (let i = 0; i < 4; i++) {
          const r = size * (i ? 0.16 + q() * 0.13 : 0.36),
            t = i * 2.1 + q();
          h.roots.push(boulder(seed + i, 9, 1).applyMatrix4(M(at.x + Math.cos(t) * size * (i ? 0.38 : 0), at.y + (down ? 0.4 : -0.4) * r, at.z + Math.sin(t) * size * (i ? 0.38 : 0), q(), q() * 6, q(), r, r * (i ? 0.8 : 0.6), r)));
          h.roots[h.roots.length - 1].computeVertexNormals();
        }
        this.glows.push({ at, c: HUES[hue], r: 16 + size * 2.4 });
      };
    for (let s = ROOF.s0 + 70, k = 0; s < ROOF.s1 - 40; s += 30, k++) {
      if (k % 12 === 11) yield;
      const c = { ...this.g.at(s) },
        side = k % 2 ? 1 : -1,
        hue = s > 4720 && s < 4990 ? (k % 3 ? 1 : 0) : k % 5 === 3 ? 2 : k % 7 === 5 ? 1 : 0;
      put(this.g.main, s, side * (c.w - 1 + rng() * 2), rng() * 2 - 1, 5 + rng() * 6, hue);
      if (k % 3 === 1) put(this.g.main, s + 12, -side * c.w * rng() * 0.7, c.h + 2, 5 + rng() * 5, hue, true);
      if (k % 4 === 2) put(this.g.main, s + 7, -side * (c.w + 4), 12 + rng() * 12, 4 + rng() * 4, (hue + 2) % 3);
    }
    yield;
    // the way down to the den, and all round that
    const d = this.g.den;
    for (let s = MOUTH.s0 + 90, k = 0; s < this.g.long - 20; s += 38, k++) put(this.g.main, s, (k % 2 ? 1 : -1) * (this.g.at(s).w - 1), 0, 4 + rng() * 5, k % 4 === 3 ? 2 : 0);
    for (let i = 0; i < 26; i++) {
      const a = ((i + rng() * 0.6) / 26) * TAU,
        x = d.x + Math.cos(a) * (d.r - 6),
        z = d.z + Math.sin(a) * (d.r - 6);
      if (d.door(x, z) > 0) continue;
      crystal(V(x, d.floor(x, z) - 0.5, z), [this.g.long, this.g.long], `den ${(i / 7) | 0}`, i, 9 + rng() * 11, i % 5 === 2 ? 1 : i % 3 === 1 ? 2 : 0, false);
    }
    const [one, two] = this.g.ways;
    for (let s = 110; s < two.long - 100; s += 30) put(two, s, (s % 60 ? 1 : -1) * 14, rng() * 5, 4 + rng() * 4, 1);
    yield;
    for (const { g, range, roots } of held.values()) {
      this.add(new THREE.Mesh(g.build(), crystalMaterial()), ...range);
      this.add(new THREE.Mesh(this.lit(weld(roots.map(q => [q] as const)), 0.9), this.rock), ...range);
    }
    yield;
    // lamps in the temple: no crystals, only their light
    for (let s = 150; s < one.long - 110; s += 36) for (const k of [-1, 1]) this.glows.push({ at: one.place(s, k * 12, 12, V()), c: HUES[1], r: 26 });
  }
  /** Things that give light and take none. */
  readonly shine = new THREE.MeshBasicMaterial({ vertexColors: true });
  private tooth() {
    for (const d of this.g.drops) {
      const root = new THREE.Group(),
        m = new THREE.Mesh(this.plain(drip(DROP.long + 2.4, DROP.r * 1.05, d.s, false, 20, 20).translate(0, -2.4, 0), 0.9), this.rock);
      root.add(m);
      if (d.gem) this.jewel(root, M(0, 15, 0), 3.4, d);
      this.add(root, d.s);
      this.teeth.push({ d, o: root });
    }
    // teeth and stumps that stay where they are
    const rng = seeded(77);
    for (let from = ROOF.s0 + 40; from < ROOF.s1 - 60; from += 120) {
      const stone: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 26; i++) {
        const s = from + rng() * 118,
          c = { ...this.g.at(s) },
          hang = i % 3 > 0,
          a = hang ? (rng() * 2 - 1) * c.w : (i % 2 ? 1 : -1) * (c.w - 1 - rng() * 3),
          long = hang ? 4 + rng() * 9 : 3 + rng() * 7;
        stone.push(drip(long + 1, long * 0.24, s, !hang, 8, 7).applyMatrix4(this.frame(s).multiply(M(a, hang ? c.h + 4 - long : -1, 0, 0, rng() * 6))));
      }
      this.add(new THREE.Mesh(this.lit(weld(stone.map(q => [q] as const)), 0.9), this.rock), from, from + 120);
    }
  }
  /** A pink stone to shoot, set in gold. */
  private jewel(on: THREE.Object3D, m: THREE.Matrix4, size: number, drop: Drop) {
    const mat = gemMaterial(),
      o = new THREE.Mesh(gem(size, 6, 9, 0), mat);
    (mat.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink);
    o.applyMatrix4(m);
    on.add(o);
    this.gems.push({ o, mat, drop, hit: 0 });
  }

  /* ---------- what was built ---------- */
  /** One carved thing, standing at a place on a line. `build` is called twice (see `twice`), so whatever chance it needs starts afresh in it, and what it does besides building waits for `far`
      to be off. */
  own(L: Lane, s: number, build: (b: GeoBatch, at: THREE.Matrix4, far: boolean) => void, edge = 0.4, reach = 0, when?: When, sight?: number) {
    const [s0, s1] = this.range(L, s),
      main = L === this.g.main;
    return this.twice(Math.round(s), (b, far) => build(b, this.frame(s, L), far), 'stone', edge, s0, s1 + reach, when !== 'free' && (main ? s > ROOF.s0 && s < ROOF.s1 : L === this.g.ways[1]), when, sight);
  }
  /** The same for what is large and has much on it: made a second time with fewer corners, for when it is far off. `build` has to make the same both times. */
  twice(seed: number, build: (b: GeoBatch, far: boolean) => void, kind: Fabric, edge: number, s0: number, s1 = s0, cave = false, when?: When, sight?: number) {
    return this.put(this.cut(seed, build, edge), null, kind, s0, s1, cave, when, sight);
  }
  /** Makes the two shapes, for `put`. What stands in many places is only made once. */
  cut(seed: number, build: (b: GeoBatch, far: boolean) => void, edge: number): Cut {
    const [near, far] = [false, true].map(on => {
      const b = quarry(seed);
      rough.on = on;
      build(b, on);
      rough.on = false;
      return b.build();
    });
    carveSmall(near, edge);
    carveSmall(far, edge, 26, 1);
    return { near, far };
  }
  /** Stands one of those somewhere. */
  put({ near, far }: Cut, at: THREE.Matrix4 | null, kind: Fabric, s0: number, s1 = s0, cave = false, when?: When, sight?: number) {
    const o = new THREE.Mesh(near, fabric(kind, cave)),
      ball = near.boundingSphere!.clone();
    far.boundingSphere = near.boundingSphere;
    if (at) {
      o.applyMatrix4(at);
      ball.applyMatrix4(at);
    }
    o.castShadow = o.receiveShadow = true;
    this.add(o, s0, s1, sight, when);
    this.grand.push({ o, near, far, ball });
    return o;
  }
  private readonly grand: (Cut & { o: THREE.Mesh; ball: THREE.Sphere })[] = [];
  private readonly seated = new Map<string, Cut>();
  /** Seats a guardian of stone (statues.ts) somewhere, or lays down the `head` of one that lost it. All are cut from the same three models; the grain of the stone
      goes by where it is, so no two look alike. */
  guardian(what: 'whole' | 'broken' | 'head', at: THREE.Matrix4, s: number, cave = false, when?: When, sight?: number) {
    let cut = this.seated.get(what);
    if (!cut) {
      const own = M();
      this.seated.set(what, (cut = this.cut(208, b => (what === 'head' ? mask(b, own) : giant(b, own, 208, what === 'broken')), 0.4)));
    }
    return this.put(cut, at, 'stone', s, s, cave, when, sight);
  }
  /** How high the ground is round what stands at `s` on the main line, in the axes of `at`. */
  foot(at: THREE.Matrix4, s: number) {
    return (x: number, z: number) => {
      _v.set(x, 0, z).applyMatrix4(at);
      return this.g.ground(_v.x, _v.z, s) - at.elements[13];
    };
  }
  /** Adds something made of timber, stone or bone (fabric.ts), with the shade in its corners and the wear on its edges, `edge` metres wide. */
  wear(q: THREE.BufferGeometry, kind: Fabric, edge: number, s0: number, s1 = s0, cave = false, when?: When, sight?: number) {
    const m = new THREE.Mesh(carveSmall(q, edge), fabric(kind, cave));
    m.castShadow = m.receiveShadow = true;
    return this.add(m, s0, s1, sight, when) as THREE.Mesh;
  }
  /** Adds sand that lies on the ground there, of the same make as the ground. */
  sand(q: THREE.BufferGeometry, s0: number, s1 = s0, when?: When) {
    const m = new THREE.Mesh(this.plain(q), this.rock);
    m.receiveShadow = true;
    return this.add(m, s0, s1, undefined, when);
  }
  private *masonry(L: Lane): Making<void> {
    const main = L === this.g.main;
    for (const w of L.barriers) {
      if (w.door) continue;
      yield;
      const c = { ...L.at(w.s) };
      this.own(L, w.s, (b, at) => {
        if (w.arch) return arch(b, at, w.arch, w.deep, UNDER, BEAM, seeded(w.s));
        wall(b, at, w, c.run > c.h ? c.w + c.run : L.wide(c, 50) + (main ? 9 : 4), w.tall ?? c.h + (c.cave ? 6 : 2), seeded(w.s));
      });
    }
    // standing columns, a few to a mesh, and what the wind has left of the rock
    const built = L.pillars.filter(p => p.kind === 'column'),
      wild = (['spire', 'tooth'] as const).flatMap(kind => {
        const all = L.pillars.filter(p => p.kind === kind);
        return Array.from({ length: Math.ceil(all.length / 3) }, (_, i) => all.slice(i * 3, i * 3 + 3));
      });
    for (let i = 0; i < built.length; i += 4) {
      yield;
      const some = built.slice(i, i + 4);
      this.own(L, some[0].s + 0.4, b => {
        const q = seeded(some[0].s);
        for (const { s, a, r, tall } of some) {
          const at = L.place(s, a, 0, V());
          at.y = main && r < 5 ? L.at(s).y : at.y;
          column(b, M(at.x, at.y, at.z, 0, L.at(s).yaw), r, tall, q);
        }
      }, 0.4, 170);
    }
    for (const [i, some] of wild.entries()) {
      yield;
      const b = new GeoBatch(seeded(i + 40));
      for (const { s, a, r, tall, kind } of some) {
        const at = L.place(s, a, -2.5, V()),
          n = kind === 'spire' ? 22 : 12,
          m = 14,
          // a needle is waisted, with a cap of harder rock; a tooth only narrows
          wide = (f: number) => (kind === 'spire' ? r * (1.5 - 0.95 * smooth(0, 0.16, f) - 0.1 * Math.sin(f * 5) + 0.42 * smooth(0.72, 0.84, f) - 0.75 * smooth(0.93, 1, f) ** 2 + 0.07 * Math.sin(f * 41 + s)) : r * (1.25 - 1.12 * f ** 1.2)),
          at3 = (i: number, j: number) => {
            const f = i / n,
              t = ((j % m) / m) * TAU,
              w = i === n ? 0.01 : Math.max(0.05, wide(f)) * (0.86 + 0.34 * fbm(Math.cos(t) * 1.3 + s, Math.sin(t) * 1.3 + f * 4));
            return V(at.x + Math.cos(t) * w + Math.sin(f * 5 + s) * r * 0.16, at.y + (tall + 2.5) * f, at.z + Math.sin(t) * w + Math.cos(f * 4 + s) * r * 0.16);
          },
          tone = new THREE.Color(kind === 'spire' ? 0xffffff : 0xa99db0);
        for (let i = 0; i < n; i++)
          for (let j = 0; j < m; j++) {
            const p = [at3(i, j), at3(i + 1, j), at3(i, j + 1), at3(i + 1, j + 1)];
            b.tri(p[0], p[1], p[2], tone);
            b.tri(p[2], p[1], p[3], tone);
          }
      }
      const m = new THREE.Mesh(this.plain(b.build(), some[0].kind === 'tooth' ? 0.9 : 0), this.rock);
      m.castShadow = m.receiveShadow = true;
      this.add(m, some[0].s, some[some.length - 1].s);
    }
    if (!main) return;
    // fronts of old buildings cut into the walls
    for (const [from, to] of [
      [1800, 1930],
      [2380, 2500],
      [6480, 6540],
      [7080, 7130],
    ])
      for (let s = from; s <= to; s += 60) {
        yield;
        this.own(L, s + 0.8, (b, at) => {
          const rng = seeded(s),
            tone = () => TONES[(rng() * 4) | 0];
          for (const k of [-1, 1]) {
            const c = { ...L.at(s) },
              x = (y: number) => k * (L.wide(c, y) + 2.4),
              tall = 30 + rng() * 14,
              name = SHOPS[(s / 10 + (k > 0 ? 1 : 0)) % SHOPS.length],
              put = (g: THREE.BufferGeometry, m: THREE.Matrix4, colour: number = tone(), o: object = { jitter: 0.05 }) => b.add(g, at.clone().multiply(m), colour, o);
            if (k < 0 && s > 1770 && s < 1940) continue; // the door is there
            for (let i = -2; i <= 2; i++) if (i) column(b, at.clone().multiply(M(x(tall / 2), 0, i * 7.4, 0, 0, k * -0.06)), 1.7, tall + 1, rng);
            // the beam they carry, with signs along it, and a roof that stands out over that
            for (let i = 0; i < 4; i++) {
              put(hewn(7, 3.6, 9, 0.24, i), M(x(tall) + k * 1.6, tall + 2.8, (i - 1.5) * 9.1));
              put(hewn(8.4, 1.4, 9.4, 0.24, i + 9), M(x(tall) + k * 1.2, tall + 5.4, (i - 1.5) * 9.5));
              if (i < 3) put(hewn(6, 4.2, 9.6, 0.3, i + 20), M(x(tall + 8) + k * 1.8, tall + 8.2, (i - 1) * 9.7));
            }
            for (let i = 0; i < 7; i++) sign(b, at.clone().multiply(M(x(tall) - k * 1.96, tall + 2.8, k * (i - 3) * 5, 0, (-k * TAU) / 4)), 2.9, over(name, 7)[i]);
            // the door, which was walled up, between two posts of gold, and who looks out over it
            for (let i = 0; i < 4; i++) put(hewn(1.6, 3.9, 6.6, 0.2, i + 30), M(x(9) + k * 1.6, 2 + i * 4, 0), 0x8d6a46);
            for (const j of [-1, 1]) for (let i = 0; i < 4; i++) put(hewn(2.2, 3.95, 1.3, 0.14, i + 40), M(x(9) + k * 1.2, 2 + i * 4, j * 3.9), 0xffffff, GOLD);
            put(hewn(2.6, 1.6, 10.6, 0.2, 50), M(x(9) + k * 1.2, 16.8, 0), 0xffffff, GOLD);
            sun(b, at.clone().multiply(M(x(22) - k * 0.5, 22, 0, 0, (-k * TAU) / 4)), 2.1, 7);
            for (let i = 0; i < 3; i++) put(hewn(1.5 * (3 - i), 0.8, 12 - i * 1.6, 0.14, i + 60), M(x(1) - k * (1.5 * (3 - i)) / 2 + k * 1.6, 0.3 + i * 0.8, 0));
          }
        });
      }
  }
  /** The way through the mesa: its front, with a dragonfly in gold over the door, the door, and the hall behind it. */
  private temple(L: Lane) {
    const rng = seeded(515),
      tone = () => TONES[(rng() * 4) | 0],
      W = 15.6,
      H = 24;
    this.own(L, FALL, (b, at) => {
      const rng = seeded(515),
        tone = () => TONES[(rng() * 4) | 0];
      const put = (g: THREE.BufferGeometry, m: THREE.Matrix4, o: object, colour = tone()) => b.add(g, at.clone().multiply(m), colour, o);
      for (let i = 0; i < 5; i++) {
        // steps back and up from the opening
        const x0 = W + i * 5,
          top = H + 10 + i * 5,
          z = [-7 + i * 0.1, 7 - i * 2.2] as const;
        mass(b, at, [-x0 - 5, -x0], [-2, top], z, rng, { long: 5 });
        if (i < 3) mass(b, at, [x0, x0 + 5], [-2, top], z, rng, { long: 5 });
        mass(b, at, [-W - 9 - i * 2, W + 5 + i * 2], [H + 0.4 + i * 5, H + 5.5 + i * 5], z, rng, { course: 5, long: 8 });
        // each step has an edge that stands out
        for (let q = 0, n = 5; q < n; q++) put(hewn((W * 2 + 14 + i * 4) / n - 0.08, 0.9, 1, 0.16, q + i * 7), M(-2 + ((q + 0.5) / n - 0.5) * (W * 2 + 14 + i * 4), H + 5.6 + i * 5, z[1] + 0.2), { jitter: 0.05 }, TONES[2]);
      }
      for (const k of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          put(hewn(1.4, (H + 1) / 6 - 0.05, 15.6, 0.14, i), M(k * (W + 0.4), ((i + 0.5) * (H + 1)) / 6 - 0.5, 0.4), GOLD, 0xffffff);
          if (k < 0 || i < 5) sign(b, at.clone().multiply(M(k * (W + 3.6), 2.4 + i * 4.2, 7.1)), 3.4, over(HALL.door[k > 0 ? 1 : 0], 6)[5 - i]);
        }
        // and on into the rock, or there is a gap to look in through
        for (let i = 0; i < 4; i++) mass(b, at, k > 0 ? [W + 1.5, W + 8.5] : [-W - 8.5, -W - 1.5], [-2, H + 6], [-14.1 - i * 8, -6 - i * 8], rng, { long: 7 });
      }
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) put(hewn((W * 2 + 14) / 4 - 0.08, 6, 8.1, 0.24, i * 4 + j), M(((j - 1.5) * (W * 2 + 14)) / 4, H + 4, -10 - i * 8), { jitter: 0.05 });
      for (let i = 0; i < 4; i++) put(hewn((W * 2 + 2) / 4 - 0.05, 1.4, 15.6, 0.14, i + 70), M(((i - 1.5) * (W * 2 + 2)) / 4, H + 0.8, 0.4), GOLD, 0xffffff);
      // the dragonfly: eyes, a long body in rings, and two pairs of wings with veins of stone
      const body = [V(0, H + 23, 8.8), V(0, H + 16, 9), V(0, H + 7.4, 8.4)];
      limb(b, body, t => {
        const r = (1.9 - 1.25 * t) * (1 + 0.12 * Math.sin(t * 44)) * (t < 0.3 ? 1.15 : 1);
        return [r, r * 0.9];
      }, 14, 0xffffff, { at, rows: 40, code: 1 });
      for (const k of [-1, 1]) {
        put(new THREE.IcosahedronGeometry(1.25, 2), M(k * 1.15, H + 23.8, 9.2), GOLD, 0xffffff);
        for (const [y, tilt, long] of [
          [19.6, 0.24, 16],
          [16.6, -0.22, 13.6],
        ]) {
          const a = V(k * 1.4, H + y, 8.7),
            e = V(k * long, H + y + tilt * long, 7.9),
            mid = a.clone().lerp(e, 0.5).add(V(0, 0.9 * Math.sign(tilt), 0.3));
          limb(b, [a, mid, e], vane(2.1, 0.4), 10, 0xffffff, { at, up: V(0, 0, 1), rows: 14, code: 1, crisp: 26 });
          for (const o of [-0.8, 0, 0.8]) limb(b, [a, mid, e].map((p, i) => V(p.x * [1, 1, 0.9][i], p.y + o * [0.2, 1, 0.5][i], p.z + [0.3, 0.4, 0.2][i])), t => [0.14 * (1 - t * 0.6), 0.16], 5, 0x8d6a46, { at, up: V(0, 0, 1), rows: 8 });
        }
      }
    });
    const door = L.barriers[0];
    // what it is let into fills the hall from side to side, so that there is nothing to see past it
    this.own(L, door.s, (b, at) => {
      const rng = seeded(516),
        tone = () => TONES[(rng() * 4) | 0];
      const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, o: object, colour = tone()) => b.add(g, at.clone().multiply(M(x, y, z)), colour, o);
      for (const k of [-1, 1]) {
        mass(b, at, k > 0 ? [W - 1.4, W + 10.6] : [-W - 10.6, 1.4 - W], [-2.6, H + 9.4], [-4.2, 4.2], rng, { course: 4, long: 6 });
        for (let i = 0; i < 6; i++) put(hewn(1.1, (H + 2) / 6 - 0.05, 9.6, 0.12, i), k * (W - 1.2), ((i + 0.5) * (H + 2)) / 6 - 1.4, 0, GOLD, 0xffffff);
      }
      for (let i = 0; i < 4; i++) put(hewn(10.1, 14, 8.4, 0.3, i), (i - 1.5) * 10.2, H + 6.4, 0, { jitter: 0.05 });
      for (let i = 0; i < 3; i++) put(hewn((W * 2 - 1) / 3 - 0.05, 1.1, 9.6, 0.12, i + 8), ((i - 1) * (W * 2 - 1)) / 3, H - 0.4, 0, GOLD, 0xffffff);
    });
    // two leaves with a sun across them, which comes apart in the middle
    const o = new THREE.Group();
    for (const k of [-1, 1]) {
      const b = quarry(128 + k),
        leaf = new THREE.Group();
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) b.add(hewn(W / 3 - 0.06, H / 5 - 0.06, 3.6 + rng() * 0.4, 0.18, i * 5 + j), M(k * (W / 3) * (i + 0.5), (H / 5) * (j + 0.5), 0), tone(), { jitter: 0.05 });
      // half of the sun each, with its rays, and signs over and under it
      b.add(new THREE.TorusGeometry(5.6, 0.62, 10, 28, Math.PI).rotateZ((-k * Math.PI) / 2), M(0, 11, 2.3), 0xffffff, GOLD);
      b.add(new THREE.TorusGeometry(4.5, 0.24, 8, 28, Math.PI).rotateZ((-k * Math.PI) / 2), M(0, 11, 2.3), 0xffffff, GOLD);
      b.add(new THREE.CylinderGeometry(2.7, 3.5, 1.3, 20, 1, false, k > 0 ? 0 : Math.PI, Math.PI).rotateX(Math.PI / 2), M(0, 11, 2.5), 0xffffff, GOLD);
      for (let i = 0; i < 6; i++) {
        const t = ((i + 0.5) / 6 - 0.5) * Math.PI + (k < 0 ? Math.PI : 0),
          d = (r: number) => V(Math.cos(t) * r, 11 + Math.sin(t) * r, 2);
        limb(b, [d(6.4), d(8.6), d(i % 2 ? 10 : 12)], vane(0.75, 0.5), 6, 0xffffff, { up: V(0, 0, 1), rows: 6, code: 1, crisp: 30 });
      }
      for (const y of [2.4, 21.6]) for (let i = 0; i < 3; i++) sign(b, M(k * (W / 3) * (i + 0.5), y, 2.02), 3.2, HALL.leaves[y > 9 ? 0 : 1][k > 0 ? 3 + i : 2 - i]);
      const m = new THREE.Mesh(carveSmall(b.build(), 0.3), fabric('stone', false, true));
      m.castShadow = m.receiveShadow = true;
      leaf.add(m);
      o.add(leaf);
      this.leaves.push(leaf);
    }
    o.applyMatrix4(this.frame(door.s, L));
    this.add(o, L.from, L.to);
    // ribs of stone and a line of lamps inside
    const lamps = new GeoBatch(seeded(3), 0);
    lamps.lit = false;
    for (let s = 162, n = 0; s < L.long - 110; s += 36, n++) {
      const word = HALL.ribs[n % HALL.ribs.length];
      this.own(L, s, (q, at) => {
        for (let i = 0; i < 3; i++) q.add(hewn((W * 2) / 3 - 0.06, 2.6, 3.4, 0.2, i), at.clone().multiply(M(((i - 1) * W * 2) / 3, H - 0.6, 0)), TONES[i], { jitter: 0.05 });
        for (const k of [-1, 0, 1]) sign(q, at.clone().multiply(M(k * 9, H - 0.6, 1.74)), 2.1, word[k + 1]);
        for (const k of [-1, 1]) q.add(hewn(1.2, 1.2, 3.8, 0.12, k), at.clone().multiply(M(k * 5, H - 2.2, 0)), 0xffffff, GOLD);
      });
      for (const k of [-1, 1]) lamps.add(new THREE.OctahedronGeometry(0.9, 0), this.frame(s, L).multiply(M(k * 12.6, 12, 0, 0, 0, 0, 1, 1.7, 1)), new THREE.Color(3, 1.6, 0.4), { jitter: 0.2 });
    }
    this.add(new THREE.Mesh(lamps.build(), this.shine), L.from, L.to);
  }
  private columns() {
    const rng = seeded(99);
    for (const l of this.g.logs) {
      const b = quarry(l.s),
        root = new THREE.Group();
      column(b, M(), LOG.r, l.long, rng);
      const m = new THREE.Mesh(carveSmall(b.build(), 0.3), fabric('stone', false, true)),
        at = new THREE.Group();
      m.castShadow = m.receiveShadow = true;
      root.add(m);
      at.applyMatrix4(this.frame(l.s).multiply(M(l.foot, 0, 0)));
      at.add(root);
      this.add(at, l.s);
      this.logs.push({ l, o: root });
    }
  }
  private poured: (readonly [s: number, side: 1 | -1, wide: number])[] = [];
  /** From the world to the frame of the first shortcut. */
  private readonly sill = new THREE.Matrix4();
  /** Whether sand is falling on something there. `s` is about how far along the course that is. */
  pours(p: THREE.Vector3, s: number) {
    if (Math.abs(_f.copy(p).applyMatrix4(this.sill).z) < 7 && Math.abs(_f.x) < 16 && _f.y < 25 && _f.y > -2) return true;
    for (const [q, side, wide] of this.poured) {
      if (Math.abs(q - s) > 260) continue;
      const at = this.g.main.along(p.x, p.z, q);
      if (Math.abs(at - q) > wide / 2) continue;
      const c = this.g.at(at),
        b = p.y - c.y,
        off = side * this.g.main.side(p.x, p.z, c) - this.g.wide(c, b);
      if (off > -4.5 && off < 9 && b < c.h) return true;
    }
    return false;
  }
  private sandfalls() {
    const two = this.g.ways[1];
    // the hidden way in: where the second shortcut leaves through the wall
    let s = two.from + 60;
    for (let u = 40; u < 200; u += 4) {
      const p = two.place(u, 0, 5, V()),
        q = this.g.main.along(p.x, p.z, two.from + u),
        c = this.g.at(q);
      if (Math.abs(this.g.main.side(p.x, p.z, c)) > this.g.wide(c, 5) + 2) {
        s = q;
        break;
      }
    }
    this.poured = [...FALLS, [s, 1, 74]];
    this.sill.copy(this.frame(FALL, this.g.ways[0])).invert();
    const list = this.poured,
      mat = (light: number) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME, ...PATH },
          vertexShader: 'attribute float aEdge; varying vec2 vU; varying float vF, vE; varying vec3 vP; void main(){ vU = uv; vP = position; vE = aEdge; vec4 p = modelViewMatrix * vec4(position, 1.); vF = exp(-pow(length(p.xyz) * .0021, 2.)); gl_Position = projectionMatrix * p; }',
          fragmentShader: `varying vec2 vU; varying float vF, vE; varying vec3 vP; uniform float uTime; ${GL_NOISE} ${GL_PART}
          void main(){ float n = vn(vec2(vU.x * 9., vU.y * .5 + uTime * 1.5)) * .45 + vn(vec2(vU.x * 27., vU.y * 1.1 + uTime * 2.7)) * .35 + vn(vec2(vU.x * 70., vU.y * 2.6 + uTime * 4.4)) * .2, e = smoothstep(.12, .62, n + .3 * vn(vec2(vU.x * 1.6, 4.)) - .75 * pow(vE, 3.));
          vec2 cut = parted(vP); // it is heaped up at the edge of where a ship has gone through
          gl_FragColor = vec4(mix(mix(vec3(.62, .35, .14), vec3(1.05, .74, .40), n), vec3(1.12, .84, .50), cut.y * .7) * ${light.toFixed(2)}, max(e * .86, cut.y * .8 * step(.1, e)) * vF * (1. - cut.x)); }`,
        }),
      mats = [mat(1), mat(0.5)],
      dim = mat(0.82); // it stands in the shade of its frame
    for (const [q0, side, wide] of list) {
      const pos: number[] = [],
        uv: number[] = [],
        edge: number[] = [],
        idx: number[] = [],
        n = 8,
        deep = q0 > ROOF.s0 && q0 < ROOF.s1;
      for (let i = 0; i <= n; i++) {
        const q = q0 + (i / n - 0.5) * wide,
          c = { ...this.g.at(q) };
        for (const [j, f] of [1.01, 0.96, 0.6, 0].entries()) {
          const b = f * c.h,
            p = this.g.place(q, side * (this.g.wide(c, b) + [9, 1, -1.6, -3][j]), b, V());
          pos.push(p.x, p.y, p.z);
          uv.push((i / n) * (wide / 10), f * c.h * 0.1);
          edge.push(Math.abs(i / n - 0.5) * 2);
          if (i && j) {
            const k = i * 4 + j;
            idx.push(k - 5, k - 4, k - 1, k - 1, k - 4, k);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
      g.setIndex(idx);
      this.add(new THREE.Mesh(g, mats[+deep]), q0);
    }
    // over the mouth of the first, inside its frame, and two deep: this one has to hide what is behind it
    const one = this.g.ways[0];
    for (const z of [4, -3]) {
      const g = new THREE.PlaneGeometry(31.6, 25).translate(0, 11.5, z),
        n = g.attributes.uv;
      for (let i = 0; i < n.count; i++) n.setXY(i, n.getX(i) * 3.16 + z, n.getY(i) * 2.5);
      g.setAttribute('aEdge', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
      this.add(new THREE.Mesh(g.applyMatrix4(this.frame(FALL, one)), dim), one.from, one.to);
    }
  }

  /* ---------- the ground gives way ---------- */
  /** Splits in the sand that open just ahead of the ship, wider and wider toward the hole. */
  private cracks() {
    const rng = seeded(31),
      pos: number[] = [],
      off: number[] = [],
      idx: number[] = [],
      _p = V();
    for (let i = 0; i < 34; i++) {
      let s = lerp(CRACKS.s0, CRACKS.s1 - 60, (i / 34) ** 0.7),
        a = (rng() * 2 - 1) * this.g.at(s).w * 0.9,
        turn = (rng() - 0.5) * 1.4;
      const n = 18 + ((rng() * 18) | 0),
        fat = lerp(0.9, 4, (i / 34) ** 1.5) * (0.6 + rng() * 0.8);
      for (let j = 0; j <= n; j++) {
        const w = fat * Math.sin((Math.PI * (j + 0.3)) / (n + 0.6)) * (0.45 + 1.1 * rng()),
          o = pos.length / 3,
          c = this.g.at(s),
          yaw = c.yaw - turn;
        for (const k of [-1, 0, 1]) {
          this.g.place(s, a, 0.22, _p);
          pos.push(_p.x, _p.y, _p.z);
          off.push(Math.cos(yaw) * w * k, -Math.sin(yaw) * w * k, s, k);
        }
        if (j) for (const k of [0, 1]) idx.push(o + k - 3, o + k - 2, o + k, o + k - 2, o + k + 1, o + k);
        turn = clamp(turn * 0.8 + (rng() - 0.5) * 2.4, -1.25, 1.25);
        const step = 2.5 + rng() * 5;
        s += Math.cos(turn) * step;
        a += Math.sin(turn) * step;
        if (s > PIT.s0 + 4) break;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.crackU,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        vertexShader: `attribute vec4 aOff; uniform float uAt; varying float vK, vS, vD;
          void main(){ float open = smoothstep(300., 120., aOff.z - uAt); vK = abs(aOff.w); vS = aOff.z; vec4 p = modelViewMatrix * vec4(position + vec3(aOff.x, 0., aOff.y) * open, 1.); vD = length(p.xyz); gl_Position = projectionMatrix * p; }`,
        fragmentShader: `uniform float uTime; varying float vK, vS, vD;
          void main(){ float deep = smoothstep(1., .55, vK), beat = .75 + .25 * sin(uTime * 5. - vS * .05); vec3 c = mix(vec3(.30, .12, .05), vec3(.05, .012, .06), deep) + vec3(.75, .16, 1.15) * smoothstep(.3, 0., vK) * beat * .8;
          gl_FragColor = vec4(mix(c, vec3(.9, .6, .34), 1. - exp(-pow(vD * .0021, 2.))), 1.); }`,
      }),
    );
    this.add(m, CRACKS.s0, CRACKS.s1);
  }
  /** Plates of the desert floor over the hole. They go down one after another as you come up to it. */
  private pit() {
    const rng = seeded(71),
      b = new GeoBatch(seeded(72)),
      nx = 9,
      nz = 8;
    b.add(new THREE.BoxGeometry(1, 1, 1, 3, 2, 3), null, 0xffffff, { rough: 0.12, jitter: 0.1 });
    this.slabs = new THREE.InstancedMesh(this.plain(b.build()), this.rock, nx * nz);
    this.slabs.receiveShadow = true;
    this.slabs.frustumCulled = false;
    for (let i = 0; i < nx * nz; i++) {
      const x = i % nx,
        z = (i / nx) | 0,
        s = lerp(PIT.s0 - 6, PIT.s1, (z + 0.5) / nz),
        c = { ...this.g.at(s) },
        a = ((x + 0.5) / nx - 0.5) * 122;
      this.plates.push({
        at: this.g.place(s, a, 58.6 - c.y, V()),
        yaw: c.yaw,
        wait: 0.15 + 0.9 * lot(s, x) + Math.abs(x - 4) * 0.12 + (nz - z) * 0.05,
        spin: V(rng() * 2 - 1, rng() - 0.5, rng() * 2 - 1),
      });
    }
    this.add(this.slabs, PIT.s0, PIT.s1);
    this.lay();
  }
  private lay() {
    const t = this.pitT;
    this.plates.forEach((p, i) => {
      const k = Math.max(0, t - p.wait);
      _m.compose(_v.copy(p.at).setY(p.at.y - 34 * k * k - (t > 0 ? Math.min(1, t * 2) * 0.8 : 0)), _q.setFromEuler(_e.set(p.spin.x * k * 1.4, p.yaw + p.spin.y * k, p.spin.z * k * 1.4)), _s.set(k > 3 ? 0 : 13.9, 4, 18.6));
      this.slabs.setMatrixAt(i, _m);
    });
    this.slabs.instanceMatrix.needsUpdate = true;
  }
  /** Air you can see, going up the shaft. */
  private wind() {
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      n = 16;
    for (let i = 0; i <= 20; i++) {
      const s = lerp(SHAFT.s0, SHAFT.s1, i / 20),
        c = { ...this.g.at(s) };
      for (let j = 0; j <= n; j++) {
        const a = (j / n) * TAU,
          p = this.g.place(s, Math.cos(a) * c.w * 0.72, 17 + Math.sin(a) * 14, V());
        pos.push(p.x, p.y, p.z);
        uv.push(j / n, i / 20);
        if (i && j) {
          const o = i * (n + 1) + j;
          idx.push(o - n - 2, o - n - 1, o - 1, o - 1, o - n - 1, o);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 vU; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 34., vU.y * 5. - uTime * 2.4)); gl_FragColor = vec4(vec3(1., .78, .45) * smoothstep(.72, .95, n) * .5 * smoothstep(0., .1, vU.y) * smoothstep(1., .8, vU.y), 1.); }`,
      }),
    );
    this.add(m, SHAFT.s0, SHAFT.s1);
  }

  /* ---------- the sky's edge and the gate ---------- */
  /** The gate at the end, a light over it that can be seen from far off. */
  private gate() {
    const R = 25,
      up = 23;
    this.own(this.g.main, GATE, (b, at) => {
      const y = this.foot(at, GATE);
      gateway(b, at, R, up, Math.min(-2, ...[-1, 1].flatMap(k => [28, 40, 57].map(x => y(k * x, 0) - 1.5))), seeded(77));
    });
    const light = (top: number, power: string) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME },
          vertexShader: 'varying vec2 vU; varying float vR; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
          fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * ${top.toFixed(1)} - uTime * .9)); gl_FragColor = vec4(vec3(2.2, 1.45, .55) * ${power} * (.55 + .7 * n), 1.); }`,
        }),
      c = { ...this.g.at(GATE) },
      beam = new THREE.Mesh(new THREE.CylinderGeometry(13, 9, 460, 24, 1, true), light(14, 'vR * vR * .5 * (1. - vU.y)')),
      veil = new THREE.Mesh(new THREE.CircleGeometry(R - 3, 48), light(3, '.13'));
    beam.position.set(c.x, 280, c.z);
    veil.position.set(c.x, c.y + up, c.z);
    veil.rotation.y = c.yaw;
    this.add(beam, GATE - 700, GATE);
    this.add(veil, GATE);
    // the ring that starts it stands on the line, under a light that can be seen from where you arrive
    const ring = quarry(78),
      q = (this.spot = new THREE.Group());
    hoop(ring, M(), 12, 3.2);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(10.6, 40), light(3, '.4')),
      ray = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 300, 20, 1, true), light(14, 'vR * vR * .85 * (1. - vU.y)'));
    ray.position.y = 160;
    q.add(new THREE.Mesh(carveSmall(ring.build(), 0.25), fabric('stone', false, true)), lens, ray);
    q.scale.setScalar(0.86);
    q.rotation.y = this.g.at(START).yaw;
    this.g.root.add(q);
    this.sink(1);
  }
  /** How far the ring on the line has gone down into the sand, 0 to 1. */
  sink(k: number) {
    this.g.place(START, 0, 11 - 34 * k * k, this.spot.position);
    this.spot.visible = k < 1;
    for (const o of this.spot.children.slice(1)) o.visible = !k; // the light goes out at once, or it would be in your eyes
  }

  /* ---------- every frame ---------- */
  reset() {
    this.pitT = -1;
    this.lay();
    this.doorT = -1;
    this.slide();
    for (const q of this.gems) {
      q.hit = 0;
      q.o.visible = true;
    }
    for (const t of this.teeth) t.o.visible = true;
  }
  /** Somebody is coming in: the door draws apart into the walls, and is out of the way at once for whoever is flying at it. */
  open() {
    this.doorT = 0;
    const door = this.g.door as { holes: unknown };
    door.holes = [{ a0: -999, a1: 999, b0: -9, b1: 999 }];
  }
  private slide() {
    this.leaves.forEach((o, i) => (o.position.x = (i ? 1 : -1) * 15.2 * smooth(0, 0.42, this.doorT)));
  }
  update(dt: number, eye: THREE.Vector3) {
    const g = this.g,
      s = g.s,
      now = g.buried ? 'free' : 'race',
      thin = clamp((START - s) / 170, 0.12, 1);
    this.spot.children[2].scale.set(thin, 1, thin);
    for (const p of this.parts) p.o.visible = (p.when === 'both' || p.when === now) && p.s1 > s - Math.min(p.reach, SEE.back) && p.s0 < s + Math.min(p.reach, SEE.on);
    for (const { o, near, far, ball } of this.grand) if (o.visible) o.geometry = ball.center.distanceTo(eye) - ball.radius > (o.geometry === near ? 62 : 55) ? far : near;
    for (const q of this.squares) q.o.visible = (q.when === 'both' || q.when === now) && Math.hypot(q.x - eye.x, q.z - eye.z) < SEE.round;
    if (this.doorT >= 0 && this.doorT < 1) {
      this.doorT += dt;
      this.slide();
    }
    for (const { l, o } of this.logs) o.rotation.z = l.tilt * l.side;
    for (const { d, o } of this.teeth) {
      const shake = d.t >= 0 && d.t < 0.25 ? 0.25 : 0;
      g.place(d.s, d.a + rand(-shake, shake), d.b, o.position);
    }
    for (const q of this.gems) {
      q.hit = Math.max(0, q.hit - dt * 6);
      (q.mat.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink).multiplyScalar(1 + q.hit * 2);
      q.o.visible = q.drop.t < 0;
    }
    this.crackU.uAt.value = s;
    if (this.pitT < 0 ? !g.held && s > PIT.s0 - 190 && s < PIT.s1 : this.pitT < 6) {
      if (this.pitT < 0) {
        this.pitT = 0;
        const p = g.place(PIT.s0 + 40, 0, 50, _v);
        this.onPit(p.x, 58, p.z);
      }
      this.pitT += dt;
      this.lay();
    }
  }
}
const _f = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _v = V(),
  _s = V();
