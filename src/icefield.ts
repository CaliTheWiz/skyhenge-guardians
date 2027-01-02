/* SKYHENGE GUARDIANS / icefield.ts
   The course over the frozen sea, as a place: where its ice stands, which of it moves, what a ship runs into, and the three gates that the void's crystals hold shut.
   Everything that moves there moves because of what swims underneath, and says so first: cracks run out over the sea where something is about to come up, and what is
   about to fall shakes. `onBlow` and its like tell icehenge.ts, which makes the noise and sends the shadow there.
   Along the course a place is `s` metres on, `a` to the right of the middle, and some way over the sea. It runs toward -z. */
import * as THREE from 'three';
import { clamp, damp, lerp, seeded, smooth } from './config';
import { Air, BLOW, SEA, flakes, GL_WAY, domeMaterial, iceMaterial, paneMaterial, seaMaterial, starMaterial } from './icelook';
import { Ice, Mould, WINDOW } from './icework';
import type { Block, Hard, MouldId } from './icework';
import type { PlayerSkiff } from './entities';
import type { Realm } from './lands';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** z where it begins, where along it the ring of stones is, and how wide that is. */
export const START = -2400,
  RING = { s: 5520, r: 290 } as const;
/** How far to the right of x = 0 the middle of the course is. GLSL has the same sum (`WAY`). */
export const middle = (s: number) => {
  const k = smooth(200, 900, s) * smooth(5300, 4500, s);
  return k * (86 * Math.sin(s / 610) + 38 * Math.sin(s / 263 + 1));
};
const WAY = 'smoothstep(200., 900., s) * smoothstep(5300., 4500., s) * (86. * sin(s / 610.) + 38. * sin(s / 263. + 1.))';
export const along = (z: number) => START - z;
export const spot = (s: number, a: number, y: number, to = V()) => to.set(middle(s) + a, SEA + y, START - s);

/** The ice never comes up further than this over the sea, and past the ship's own ceiling there is ink. */
export const LID = 158;
const SIGHT = 760, // past that there is only snow in the air
  SIDE = 250, // how far to the side of the middle a ship may go before the wind turns it back
  HULL = 2.5,
  /** Seconds from the first crack to what comes through. */
  TELL = 1.25;
/** What stands where: which shape, how far along, how far to the right, turned how far, how large, and how clear. */
type Stand = readonly [id: MouldId, s: number, a: number, yaw: number, size: number, clear?: number];
const Q = Math.PI / 2;
const STANDS: readonly Stand[] = [
  // the open sea, and a way in
  ['berg', 250, -190, 0.4, 1],
  ['hulk', 360, 210, 2, 1.1],
  ['rubble', 300, 74, 0.7, 1],
  ['rubble', 455, -62, 2.2, 1.2],
  ['arch', 600, 6, 0.06, 1.35, 0.7],
  ['tower', 610, -130, 1, 1],
  ['tower', 585, 148, 4, 0.9],
  // waves that froze as they broke, to either side in turn: one can fly through the hollow under each lip
  ['wave', 790, -44, 0, 1, 0.9],
  ['spire', 800, 104, 1.2, 1],
  ['stack', 905, 20, 0.5, 0.9],
  ['wave', 1010, 52, Math.PI, 1.06, 0.9],
  ['hulk', 1000, -130, 0.8, 1],
  ['spire', 1138, -66, 2.4, 0.8],
  ['wave', 1225, -52, 0.05, 1.2, 0.9],
  ['tower', 1235, 92, 3.1, 1],
  ['arch', 1365, 12, -0.1, 1.2, 0.8],
  ['wave', 1415, 120, Math.PI, 0.95, 0.9],
  // the open floes past the first gate
  ['tower', 1745, -82, 0.3, 1],
  ['stack', 1830, 66, 1.7, 1],
  ['hulk', 1985, -118, 2.6, 1],
  ['spire', 2050, 26, 0.2, 1.1],
  ['rubble', 2085, -40, 1.2, 1],
  ['berg', 2205, 130, 1.1, 0.95],
  ['tower', 2325, -32, 2.2, 1],
  ['stack', 2445, 82, 0.9, 0.95],
  ['arch', 2498, -16, 0.12, 1.1, 0.8],
  ['spire', 2585, 84, 2.8, 1],
  ['stack', 2700, 44, 4.4, 1.05],
  ['tower', 2760, -90, 5, 1],
  // between the walls
  ['arch', 3085, 4, 0.05, 1.15, 0.8],
  ['spire', 3400, -12, 1, 0.75],
  ['arch', 3770, -8, -0.06, 1.2, 0.8],
  ['stack', 3895, -34, 2, 0.8],
  ['stack', 3930, 46, 3, 0.8],
  ['arch', 4095, 10, 0.08, 1.1, 0.8],
  // thin ice, and the great wave over it (icewave.ts)
  ['stack', 4690, -128, 1, 1],
  ['berg', 4420, -150, 0.5, 0.9],
  ['tower', 4965, -140, 0.5, 1],
];
/** Gates, and where in each pane its crystals sit. */
export const GATES: readonly { readonly s: number; readonly holds: readonly (readonly [x: number, y: number])[] }[] = [
  { s: 1570, holds: [[0, 41]] },
  { s: 2890, holds: [[-19, 32], [19, 52]] },
  { s: 4215, holds: [[-21, 55], [21, 55], [0, 25]] },
];
/** What hangs and stands down in the water (icedeep.ts), and how many of each at the most. */
export const BELOW: readonly (readonly [MouldId, number])[] = [['fang', 300], ['spire', 46], ['ridge', 9]];
/** Blades that break out of the sea, or a floe that is thrown up on edge. Without a side they come up where the ship is headed. */
type Heave = readonly [s: number, a: number | null, kind: 'blades' | 'slab', size: number];
const HEAVES: readonly Heave[] = [
  [1700, 8, 'slab', 1],
  [1795, null, 'blades', 0.8],
  [1905, -30, 'blades', 1],
  [1918, 44, 'slab', 1],
  [2135, null, 'blades', 0.95],
  [2240, 30, 'blades', 1.1],
  [2262, -34, 'blades', 0.9],
  [2400, null, 'slab', 1.2],
  [2440, 6, 'blades', 1.1],
  [2745, -14, 'slab', 1.15],
  [3250, 0, 'blades', 0.8],
  [4330, null, 'blades', 1],
  [4405, -46, 'slab', 1.2],
  [4430, -30, 'blades', 1.2],
  [4520, null, 'blades', 1.1],
  [4580, 20, 'slab', 1.4],
  [4700, -60, 'blades', 1.1],
  [4740, null, 'blades', 1.2],
  [4845, 20, 'blades', 1.3],
  [4850, -36, 'slab', 1.2],
  [4950, null, 'blades', 1.2],
];
/** What hangs over the way and comes down: how far along, to the side, how high its root is. */
const FALLS: readonly (readonly [s: number, a: number, y: number, size: number])[] = [
  [1362, -12, 64, 0.85],
  [1368, 32, 58, 0.7],
  [2556, -46, 58, 0.8],
  [2562, -16, 60, 0.9],
  [3082, 16, 61, 0.9],
  [3088, -14, 62, 0.8],
  [3768, 8, 63, 1],
  [3773, -26, 60, 0.8],
  [4092, -4, 58, 1],
  [4098, 26, 56, 0.75],
];
/** Towers that come down across the way: from which side. */
const TOPPLES: readonly (readonly [s: number, a: number, size: number])[] = [
  [3345, -74, 1],
  [3480, 76, 1.05],
  [3850, -78, 1.05],
];
/** Two blocks that open and shut: how far along, how long they take, and where in that they start. */
const JAWS: readonly (readonly [s: number, secs: number, at: number])[] = [
  [3195, 5.2, 0],
  [3600, 4.8, 0.2],
  [3680, 4.8, 0.7],
  [4010, 4.6, 0.4],
];

/** Where the great wave stands, which takes up all of the right side. */
const waved = (s: number) => s > 4240 && s < 5190;

/** A star of cracks. */
class Star {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(root: THREE.Object3D, geo: THREE.BufferGeometry, air: Air, by: number) {
    this.mesh = new THREE.Mesh(geo, starMaterial(air, by));
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    root.add(this.mesh);
  }
  at(x: number, z: number, r: number) {
    this.mesh.position.set(x, SEA + 0.12, z);
    this.mesh.scale.set(r, 1, r);
    this.mesh.visible = true;
    return this.set(0, 0);
  }
  set(age: number, hot: number, fade = 1) {
    const u = this.mesh.material.uniforms;
    u.uAge.value = age;
    u.uHot.value = hot;
    u.uFade.value = fade;
    return this;
  }
}
interface Rise {
  readonly of: Heave;
  readonly block: Block;
  readonly star: Star;
  readonly to: THREE.Vector3;
  /** Seconds since the first crack, or below 0. */
  t: number;
}
interface Drop {
  readonly of: (typeof FALLS)[number];
  readonly block: Block;
  t: number;
  v: number;
}
interface Topple {
  readonly of: (typeof TOPPLES)[number];
  readonly block: Block;
  t: number;
  /** How far over, in radians, and how fast that goes. */
  lean: number;
  w: number;
}
interface Jaw {
  readonly of: (typeof JAWS)[number];
  readonly blocks: readonly [Block, Block];
  t: number;
  gap: number;
}
export interface Gate {
  readonly s: number;
  readonly at: THREE.Vector3;
  readonly pane: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly holds: THREE.Vector4[];
  /** Seconds since it broke, or below 0. */
  broke: number;
}
/** How many blades stand round the hole that the octopus leaves. */
export const TEETH = 15;
/** How many pieces of ice there are for it to throw. */
export const THROWN = 3;
/** How long a rising block of each kind is under the sea, and where its foot ends up. */
const DEEP = { blades: 72, slab: 26 } as const;

export class Icefield implements Realm {
  on = false;
  lid = SEA + LID;
  readonly root = new THREE.Group();
  readonly air = new Air();
  readonly ring = spot(RING.s, 0, 0);
  ice!: Ice;
  gates: Gate[] = [];
  readonly rises: Rise[] = [];
  readonly drops: Drop[] = [];
  readonly topples: Topple[] = [];
  readonly jaws: Jaw[] = [];
  sea!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private dome!: THREE.Mesh;
  private snow!: ReturnType<typeof flakes>;
  private starGeo!: THREE.BufferGeometry;
  /** Something is about to come up, or has; something falls, or has landed; a tower groans, and lies; two blocks meet. */
  onTell: (at: THREE.Vector3, secs: number) => void = () => {};
  onBlow: (at: THREE.Vector3, size: number, kind: Heave[2]) => void = () => {};
  onLoose: (at: THREE.Vector3) => void = () => {};
  onLand: (at: THREE.Vector3, size: number) => void = () => {};
  onGroan: (at: THREE.Vector3) => void = () => {};
  onCrash: (at: THREE.Vector3, size: number) => void = () => {};
  onClap: (at: THREE.Vector3) => void = () => {};
  /** Ice that was on its way somewhere has hit the ship, `n` being the way it throws it. */
  onStruck: (n: THREE.Vector3, hard: number) => void = () => {};
  /** A shot of the ship's has ended on ice. */
  onChip: (x: number, y: number, z: number) => void = () => {};
  /** The ship is under the ice. And what is known of the water there (icedeep.ts). */
  below = false;
  water: { hole(x: number, z: number, more?: number): boolean; near(x: number, z: number, more: number): THREE.Vector3 | null; bed(x: number, z: number): number; readonly side: number } | null = null;
  /** It has gone through a hole. */
  onThrough: (down: boolean) => void = () => {};
  /** Whether the sea is open somewhere, `more` metres past the edge of that or so: where the sun has come down on it, and in the end all over. */
  melted(x: number, z: number, more = 0) {
    if (this.gapWide > 12 && Math.hypot(this.gap.x - x, this.gap.z - z) < this.gapWide - 6 + more) return true;
    return this.air.u.uPools.value.some(h => h.z > 0 && Math.hypot(h.x - x, h.y - z) < h.z - 4 + more);
  }
  /** All of it is, and how far that goes: from past the first stones of the ring to the far end of the reef. */
  thawed: { readonly from: number; readonly to: number; readonly wide: number } | null = null;
  /** The ship is in the hollow of the wave, where the sea holds it up. */
  riding = false;
  /** The middle of what the octopus has broken up, which goes along with it. */
  readonly arena = this.ring.clone();
  /** A hole that it has broken and that is still open, and how wide that is: one can go through there as well. */
  readonly gap = this.ring.clone();
  gapWide = 0;
  /** While it is out nobody gets any further away from it than the stones. */
  tight = false;
  /** What stops a shot and breaks, and nothing else. */
  brittle: { solid(x: number, y: number, z: number): boolean } | null = null;
  /** How near the closest ice is to the ship, for the wind in one's ears. */
  near = 99;
  /** Where the ship is along it, and how fast it is getting on. */
  s = 0;
  private pace = 0;
  /** How hard it blows just now, 0 to 1. */
  gust = 0.5;

  *raise(gl: THREE.WebGLRenderer): Making<void> {
    this.root.visible = false;
    yield* this.air.paint(gl);
    const ids: MouldId[] = ['tower', 'spire', 'stack', 'berg', 'hulk', 'arch', 'wave', 'blades', 'slab', 'fang', 'ridge', 'crag', 'gate', 'rubble', 'pillar'],
      moulds = new Map<MouldId, Mould>();
    for (const id of ids) {
      moulds.set(id, yield* Mould.cast(id));
      yield;
    }
    this.ice = new Ice(this.root, moulds, iceMaterial(this.air));
    const stands = [...STANDS, ...this.scenery()],
      need = new Map<MouldId, number>();
    for (const [id] of stands) need.set(id, (need.get(id) ?? 0) + 1);
    const more = (id: MouldId, n: number) => need.set(id, (need.get(id) ?? 0) + n);
    for (const h of HEAVES) more(h[2], 1);
    more('blades', TEETH); // and round where the octopus comes up
    more('fang', FALLS.length);
    more('pillar', TOPPLES.length);
    more('hulk', JAWS.length * 2 + THROWN);
    more('gate', GATES.length);
    for (const [id, n] of BELOW) more(id, n);
    yield* this.ice.room(need);
    for (const [id, s, a, yaw, size, clear = 0.45] of stands) {
      const p = spot(s, a, 0, _p);
      this.ice.put(id, p.x, p.y, p.z, { yaw, size, clear });
    }
    yield;
    // what moves
    this.starGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Q);
    for (const [i, of] of HEAVES.entries()) this.rises.push({ of, block: this.ice.put(of[2], 0, 0, 0, { size: of[3], clear: 0.95, loose: true }), star: this.star(i), to: V(), t: -1 });
    for (const of of FALLS) this.drops.push({ of, block: this.ice.put('fang', 0, 0, 0, { size: of[3], clear: 0.9, loose: true }), t: -1, v: 0 });
    for (const of of TOPPLES) this.topples.push({ of, block: this.ice.put('pillar', 0, 0, 0, { size: of[2], clear: 0.6, loose: true }), t: -1, lean: 0, w: 0 });
    for (const of of JAWS)
      this.jaws.push({ of, t: 0, gap: 99, blocks: [-1, 1].map(k => this.ice.put('hulk', 0, 0, 0, { yaw: k > 0 ? 2.5 : -0.5, size: 1, clear: 0.55, loose: true })) as [Block, Block] });
    yield;
    yield* this.hangPanes();
    // the sea goes on past where anything can be seen of it
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Q), seaMaterial(this.air, GL_WAY(START.toFixed(1), WAY), this.arena, this.ring));
    this.sea.position.y = SEA;
    this.sea.frustumCulled = false;
    this.sea.renderOrder = -5; // before anything else one can see through
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 24), domeMaterial(this.air));
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 20;
    this.snow = flakes(this.air, 2200);
    this.root.add(this.sea, this.dome, this.snow.mesh);
  }
  star(by: number) {
    return new Star(this.root, this.starGeo, this.air, by);
  }
  /** What there is to see to both sides and past the end. None of it is in anybody's way. */
  private scenery(): Stand[] {
    const q = seeded(4242),
      out: Stand[] = [];
    // the walls: long crags end to end, with a little room between, so that the sea shows
    for (let s = 2985; s < 4190; s += 152) for (const k of [-1, 1]) out.push(['crag', s + (k > 0 ? 40 : 0), k * (122 + q() * 22), k * Q + (q() - 0.5) * 0.24, 0.94 + q() * 0.22, 0.5]);
    for (let s = 3050; s < 4150; s += 210) for (const k of [-1, 1]) out.push(['ridge', s + q() * 60, k * (236 + q() * 30), k * Q + (q() - 0.5) * 0.3, 0.9 + q() * 0.25, 0.4]);
    // the gates stand in walls that go from one side of the sea to the other
    for (const g of GATES) for (const k of [-1, 1]) for (const n of [1, 2, 3]) out.push(['ridge', g.s + (q() - 0.5) * 24 - n * 10, k * (n * 176 - 6), (q() - 0.5) * 0.3, 1 + q() * 0.14, 0.45]);
    const big: MouldId[] = ['berg', 'hulk', 'tower', 'spire', 'stack', 'berg', 'hulk', 'ridge'];
    for (let s = -520; s < 5900; s += 62) {
      const walled = s > 2900 && s < 4230,
        k = q() < 0.5 ? -1 : 1,
        from = walled ? 350 : 285,
        a = k * (from + q() * q() * 640);
      if (GATES.some(g => Math.abs(g.s - s) < 70) || Math.hypot(s - RING.s, a) < RING.r + 130 || (k > 0 && waved(s))) continue;
      out.push([big[(q() * big.length) | 0], s, a, q() * 6.28, 0.9 + q() * 0.9 + Math.abs(a) * 0.0007, 0.25 + q() * 0.4]);
    }
    // small stuff along the way, flat enough to fly over
    for (let s = 130; s < 5000; s += 74) {
      const a = (q() - 0.5) * 260;
      if (GATES.some(g => Math.abs(g.s - s) < 60) || Math.abs(a) < 26 || (a > 0 && waved(s))) continue;
      out.push(['rubble', s, a, q() * 6.28, 0.5 + q() * 0.7, 0.8]);
    }
    // behind where one comes in, and all round the ring
    for (let i = -4; i <= 4; i++) if (i) out.push(['hulk', -300 - q() * 160 + Math.abs(i) * 20, i * 130, q() * 6, 1.3 + q() * 0.5, 0.4]);
    for (let i = 0; i < 22; i++) {
      const t = (i / 22) * 6.283 + 0.14,
        r = RING.r + 190 + q() * 90;
      if (Math.cos(t) < -0.86) continue; // the way in
      out.push([i % 3 ? 'ridge' : 'hulk', RING.s + Math.cos(t) * r, Math.sin(t) * r, -t + Q * (i % 3 ? 1 : 0) + (q() - 0.5) * 0.3 + Q, 1 + q() * 0.45, 0.45]);
    }
    return out;
  }
  /** A pane is broken into its pieces from the first, and only held together until its crystals are gone. */
  private *hangPanes(): Making<void> {
    const q = seeded(77),
      { wide, low, tall, deep } = WINDOW,
      W = wide + 3,
      lo = low - 3,
      hi = low + tall + 3,
      seeds: [number, number][] = [];
    for (let i = 0; i < 64; i++) {
      // small where the crystals were, large toward the frame
      const u = ((i % 8) + 0.5 + (q() - 0.5) * 0.9) / 4 - 1,
        v = (Math.floor(i / 8) + 0.5 + (q() - 0.5) * 0.9) / 4 - 1;
      seeds.push([W * u * (0.55 + 0.45 * Math.abs(u)), lerp(lo, hi, 0.5 + 0.5 * v * (0.55 + 0.45 * Math.abs(v)))]);
    }
    const pos: number[] = [],
      nor: number[] = [],
      mid: number[] = [],
      by: number[] = [],
      half = deep * 0.07;
    seeds.forEach(([sx, sy], i) => {
      // each piece is what is nearer to its seed than to any other
      let poly: [number, number][] = [[-W, lo], [W, lo], [W, hi], [-W, hi]];
      for (const [tx, ty] of seeds) {
        if (tx === sx && ty === sy) continue;
        const nx = tx - sx,
          ny = ty - sy,
          c = (tx * tx + ty * ty - sx * sx - sy * sy) / 2,
          next: [number, number][] = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k],
            b = poly[(k + 1) % poly.length],
            da = a[0] * nx + a[1] * ny - c,
            db = b[0] * nx + b[1] * ny - c;
          if (da <= 0) next.push(a);
          if (da < 0 !== db < 0) next.push([lerp(a[0], b[0], da / (da - db)), lerp(a[1], b[1], da / (da - db))]);
        }
        poly = next;
      }
      const r = q(),
        put = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
          pos.push(x, y, z);
          nor.push(nx, ny, nz);
          mid.push(sx, sy, 0);
          by.push(r);
        },
        thick = half * (0.75 + 0.5 * q());
      for (let k = 1; k < poly.length - 1; k++)
        for (const f of [1, -1]) for (const v of f > 0 ? [poly[0], poly[k], poly[k + 1]] : [poly[0], poly[k + 1], poly[k]]) put(v[0], v[1], f * thick + (i % 3) * 0.3, (q() - 0.5) * 0.1, (q() - 0.5) * 0.1, f);
      poly.forEach((a, k) => {
        const b = poly[(k + 1) % poly.length],
          nx = b[1] - a[1],
          ny = a[0] - b[0],
          l = Math.hypot(nx, ny) || 1;
        for (const [v, z] of [[a, 1], [a, -1], [b, 1], [b, 1], [a, -1], [b, -1]] as const) put(v[0], v[1], z * thick + (i % 3) * 0.3, nx / l, ny / l, 0);
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
    g.setAttribute('aBy', new THREE.Float32BufferAttribute(by, 1));
    yield;
    for (const { s, holds } of GATES) {
      const at = spot(s, 0, 0),
        put = [0, 1, 2].map(i => (holds[i] ? new THREE.Vector4(holds[i][0], holds[i][1], 1, 1) : new THREE.Vector4(0, 0, 0, 0))),
        pane = new THREE.Mesh(g, paneMaterial(this.air, put));
      this.ice.put('gate', at.x, at.y, at.z, { clear: 0.5 });
      pane.position.copy(at);
      pane.frustumCulled = false;
      pane.renderOrder = 5;
      this.root.add(pane);
      this.gates.push({ s, at, pane, holds: put, broke: -1 });
    }
  }

  /* ---------- coming and going ---------- */
  /** All of it whole, and nothing under way. What is behind `from` has happened already. */
  reset(from = 0) {
    for (const r of this.rises) {
      r.t = -1;
      r.block.on = r.star.mesh.visible = false;
      r.block.vel.set(0, 0, 0);
    }
    for (const d of this.drops) {
      d.t = -1;
      d.v = 0;
      d.block.on = d.of[0] > from;
      this.hang(d);
    }
    for (const t of this.topples) {
      t.t = -1;
      t.lean = t.w = 0;
      this.lean(t);
      t.block.vel.set(0, 0, 0);
    }
    this.jaws.forEach(j => (j.t = j.of[2] * j.of[1]));
    for (const g of this.gates) {
      g.broke = g.s < from ? 99 : -1;
      g.pane.visible = g.broke < 0;
      const u = g.pane.material.uniforms;
      u.uBreak.value = -1;
      u.uHit.value.w = 0;
      for (const h of g.holds) h.z = h.w;
    }
    this.sea.material.uniforms.uGone.value = 0;
    this.arena.copy(this.ring);
    this.s = from;
  }
  private hang(d: Drop) {
    const [s, a, y, size] = d.of,
      b = d.block;
    spot(s, a, y, b.at);
    b.q.setFromAxisAngle(X, Math.PI);
    b.size = size;
    b.vel.set(0, 0, 0);
    b.set();
  }
  private lean(t: Topple) {
    const [s, a, size] = t.of,
      b = t.block;
    spot(s, a, -2, b.at);
    b.size = size;
    // over its own edge, toward the middle of the way
    b.q.setFromAxisAngle(Z, Math.sign(a) * t.lean);
    b.set();
  }
  /** The ice round the ring and past it goes under, `k` being how much of that is done: each block when it is its turn, shaking first. */
  sink(k: number) {
    if (!this.going.length)
      for (const b of this.ice.blocks) if (b.on) this.going.push({ b, y: b.at.y, far: b.mid.distanceTo(this.ring) });
    for (const g of this.going) {
      const u = clamp((k * 1900 - g.far) / 500, 0, 1);
      if (!u || !g.b.on) continue;
      if (u >= 1) {
        g.b.on = false;
        continue;
      }
      g.b.at.y = g.y - 150 * u * u * g.b.size + Math.sin(u * 190) * 0.5 * (1 - u);
      g.b.vel.set(0, 0, 0);
      g.b.set();
    }
  }
  /** And it stands again, for whoever has it all over. */
  freeze() {
    for (const g of this.going) {
      g.b.on = true;
      g.b.at.y = g.y;
      g.b.set();
    }
    this.going.length = 0;
  }
  private readonly going: { b: Block; y: number; far: number }[] = [];
  /** The last crystal of a gate has gone. */
  open(i: number) {
    const g = this.gates[i];
    if (g.broke >= 0) return;
    g.broke = 0;
  }

  /* ---------- every moment ---------- */
  /** `going` is whether anything may start. */
  update(dt: number, ship: PlayerSkiff, eye: THREE.Vector3, going: boolean) {
    const p = ship.pos,
      u = this.air.u;
    this.s = along(p.z);
    this.pace = damp(this.pace, -ship.vel.z, 3, dt);
    u.uShip.value.set(p.x, p.y, p.z, ship.dead ? 0 : 1);
    this.dome.position.copy(eye);
    this.sea.position.x = eye.x;
    this.sea.position.z = eye.z;
    const f = this.snow.u;
    f.uCam.value.copy(eye);
    // it comes in gusts
    const t = u.uTime.value,
      gust = (this.gust = 0.5 + 0.3 * Math.sin(t * 0.31) + 0.2 * Math.sin(t * 0.83 + 2)),
      w = u.uWind.value;
    _p.copy(BLOW).multiplyScalar(0.72 + 0.56 * gust);
    u.uDeep.value.set(+(eye.y < SEA - 0.6), t * 0.0021, 0, 0);
    f.uSpeck.value = u.uDeep.value.x;
    // it stops once the sun is out, and there is none to be seen in the dark
    f.uMuch.value = (1 - u.uFree.value.x) * (1 - 0.8 * u.uFree.value.y);
    this.snow.mesh.visible = f.uMuch.value > 0.01;
    // down in the water nothing blows
    if (u.uDeep.value.x) _p.multiplyScalar(0.022);
    f.uVel.value.copy(ship.vel).sub(_p);
    f.uBlown.value.addScaledVector(_p, dt);
    w.x += _p.x * dt;
    w.y += _p.z * dt;
    w.z = 0.55 + 0.45 * gust;
    for (const r of this.rises) this.rise(r, dt, ship, going);
    for (const d of this.drops) this.fall(d, dt, going);
    for (const t of this.topples) this.topple(t, dt, going);
    for (const j of this.jaws) this.chew(j, dt);
    for (const g of this.gates) {
      const q = g.pane.material.uniforms;
      if (q.uHit.value.w > 0) q.uHit.value.z = Math.min(90, q.uHit.value.z + dt * 130);
      if (g.broke < 0 || g.broke > 5) {
        g.pane.visible = g.broke < 0 && g.s - this.s < SIGHT && g.s - this.s > -200 && !this.below;
        continue;
      }
      g.broke += dt;
      q.uBreak.value = g.broke;
      q.uWay.value = -0.35; // on and away from whoever broke it, but slowly enough to be flown through
    }
    this.ice.update(eye, u.uDeep.value.x ? 210 : SIGHT, +this.below);
  }
  private rise(r: Rise, dt: number, ship: PlayerSkiff, going: boolean) {
    const [s, a, kind, size] = r.of,
      b = r.block,
      ahead = s - this.s;
    if (r.t < 0) {
      // near enough that it is seen coming, and far enough to be dodged at any speed
      if (!going || ahead < 40 || ahead > Math.max(95, this.pace * (TELL + 0.75) + 18)) return;
      r.t = 0;
      const side = a ?? clamp(ship.pos.x + ship.vel.x * 0.9 - middle(s), -70, 70);
      spot(s, side, 0, r.to);
      r.star.at(r.to.x, r.to.z, 38 * size);
      this.onTell(r.to, TELL);
    }
    r.t += dt;
    const k = r.t / TELL;
    if (k < 1) return void r.star.set(smooth(0, 0.8, k), k * k);
    const u = r.t - TELL,
      up = u < 0.2 ? smooth(-0.2, 0.2, u) * 2 - 1 : 1,
      over = 1 + 0.14 * Math.sin(Math.min(u * 9, Math.PI)) * Math.exp(-u * 3),
      was = b.at.y;
    if (b.broken) return void r.star.set(1, 0, smooth(6, 2, u));
    if (!b.on && u < 1) {
      b.on = true;
      b.size = size;
      b.glow = 1;
      b.q.setFromEuler(_e.set(0, r.to.x, 0));
      this.onBlow(r.to, size, kind);
    }
    // a floe on its edge does not stand for long, so that it never shuts the way for good
    const gone = kind === 'slab' ? smooth(4.5, 8.5, u) : 0,
      y = lerp(-DEEP[kind], kind === 'slab' ? 13 : 0, clamp(up, 0, 1)) * size + (over - 1) * 40 - gone * 95 * size;
    if (gone >= 1) return void (b.on = r.star.mesh.visible = false);
    b.at.set(r.to.x, SEA + y, r.to.z);
    if (kind === 'slab') b.q.setFromEuler(_e.set(-0.96 * clamp(up, 0, 1) + 0.12 * (over - 1) * 8, (r.to.x * 0.07) % 0.9, 0.12, 'YXZ'));
    b.vel.set(0, u < 0.34 && dt > 0 ? Math.max(0, (b.at.y - was) / dt) : 0, 0);
    b.glow = Math.exp(-u * 1.6);
    b.set();
    r.star.set(1, Math.exp(-u * 5), 1);
  }
  private fall(d: Drop, dt: number, going: boolean) {
    const b = d.block;
    if (!b.on) return;
    if (d.t < 0) {
      const ahead = d.of[0] - this.s;
      if (!going || ahead < 0 || ahead > Math.max(70, this.pace * 2.1)) return;
      d.t = 0;
      this.onLoose(b.at);
    }
    d.t += dt;
    const shake = d.t < 0.55 ? smooth(0, 0.5, d.t) : 0;
    b.q.setFromEuler(_e.set(Math.PI + Math.sin(d.t * 53) * 0.03 * shake, 0, Math.sin(d.t * 47) * 0.035 * shake));
    if (d.t > 0.55) {
      d.v += 62 * dt;
      b.at.y -= d.v * dt;
      b.vel.set(0, -d.v, 0);
      if (b.at.y < SEA + 28 * d.of[3]) {
        // its point is in the sea
        b.on = false;
        b.vel.set(0, 0, 0);
        this.onLand(_p.set(b.at.x, SEA, b.at.z), d.of[3]);
      }
    }
    b.set();
  }
  private topple(t: Topple, dt: number, going: boolean) {
    const [s, a, size] = t.of;
    if (t.block.broken) return;
    if (t.t < 0) {
      const ahead = s - this.s;
      if (!going || ahead < 0 || ahead > Math.max(130, this.pace * 2.9)) return;
      t.t = 0;
      this.onGroan(t.block.at);
    }
    if (t.lean >= 1.5 && !t.w) return void t.block.vel.set(0, 0, 0);
    t.t += dt;
    if (t.t < 0.7) t.lean = 0.05 * smooth(0, 0.7, t.t) + Math.sin(t.t * 44) * 0.004;
    else {
      t.w += (0.5 + 2.6 * Math.sin(t.lean)) * dt;
      t.lean += t.w * dt;
      if (t.lean > 1.5) {
        t.lean = 1.5;
        t.w = t.w > 0.5 ? -t.w * 0.07 : 0;
        if (t.w) this.onCrash(spot(s, a - Math.sign(a) * 60 * size, 0, _p), size);
      }
    }
    // as its middle goes
    t.block.vel.set(-Math.sign(a) * t.w * 30, -t.w * 50 * Math.sin(t.lean), 0);
    this.lean(t);
  }
  private chew(j: Jaw, dt: number) {
    const [s, secs] = j.of,
      far = Math.abs(s - this.s) > 900;
    if (far) return;
    const was = j.gap;
    j.t = (j.t + dt) % secs;
    const k = j.t / secs,
      // shut fast, hold, and grind open
      shut = k < 0.16 ? (k / 0.16) ** 2.4 : k < 0.3 ? 1 : 1 - smooth(0.3, 0.72, k);
    j.gap = lerp(96, 20, shut);
    if (was > 20.5 && j.gap <= 20.5) this.onClap(spot(s, 0, 10, _p));
    j.blocks.forEach((b, i) => {
      const e = i ? 1 : -1;
      spot(s, e * (52 + j.gap / 2), -2, b.at);
      b.vel.set(dt > 0 && dt < 0.1 ? clamp((e * (j.gap - was)) / 2 / dt, -90, 90) : 0, 0, 0);
      b.set();
    });
  }

  /* ---------- what is solid (Realm) ---------- */
  floor(x: number, z: number) {
    return this.below && this.water ? this.water.bed(x, z) : SEA;
  }
  chip(x: number, y: number, z: number) {
    this.onChip(x, y, z);
  }
  solid(x: number, y: number, z: number) {
    if ((this.below || this.thawed) && this.water) {
      if (this.below && y > SEA - 2.2 && !this.water.hole(x, z)) return true;
      if (y < this.water.bed(x, z)) return true;
    } else if (y < SEA && !this.water?.hole(x, z)) return true;
    _s.set(x, y, z);
    return this.shut(_s, 0) || this.ice.gap(_s, 0.01) < 0 || !!this.brittle?.solid(x, y, z);
  }
  /** Whether a pane that is whole is there. */
  private shut(p: THREE.Vector3, r: number) {
    return this.gates.some(g => g.broke < 0 && Math.abs(p.z - g.at.z) < 3.4 + r && Math.abs(p.x - g.at.x) < WINDOW.wide + 4 && p.y < SEA + WINDOW.low + WINDOW.tall + 4);
  }
  /** Keeps the lens out of the ice. */
  lens(p: THREE.Vector3, ship: THREE.Vector3) {
    // on the ship's own side of the ice
    const bed = this.below && this.water ? this.water : null;
    // where the floor behind a ship comes up to the sea there is only room nearer to it
    if (bed) for (let k = 0; k < 9 && bed.bed(p.x, p.z) + 1.6 > SEA - 3; k++) p.lerp(ship, 0.2);
    const lo = bed ? bed.bed(p.x, p.z) + 1.6 : SEA + 1.4,
      hi = bed ? Math.max(lo, SEA - 3) : Infinity;
    for (let i = 0; i < 4; i++) {
      let d = 1.6,
        hit: Hard | null = null;
      this.ice.about(p, 2, b => {
        const e = b.far(p);
        if (e < d) [d, hit] = [e, b];
      });
      // in a corner there is no way out but closer to the ship, which is never in the ice itself
      if (i === 3 && hit) for (let k = 0; k < 9 && this.ice.gap(p, 1) < 0.8; k++) p.lerp(ship, 0.2);
      if (!hit || i === 3) break;
      p.addScaledVector((hit as Hard).out(p, _n), 1.6 - d);
      p.y = clamp(p.y, lo, hi);
    }
    p.y = clamp(p.y, lo, hi);
  }
  hold(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel,
      pace = v.length();
    // the wind over the ice is behind everybody, and a slow ship gets more of it
    k.ease = (this.thawed && !this.riding ? k.st.cruise : 36 + 0.3 * k.st.cruise) / k.st.cruise;
    if (this.water && !k.dead) this.pass(k);
    if (this.below) return this.dive(k, dt);
    // the sea: a cushion, as over any ground. Over a hole there is none
    const free = !this.riding && !!this.water?.hole(p.x, p.z),
      land = this.thawed && this.water ? Math.max(this.water.bed(p.x, p.z), this.water.bed(p.x + v.x * 0.25, p.z + v.z * 0.25)) : -1e9;
    if (land > SEA - 4) this.ashore(k, land, dt);
    const low = SEA + 2.4 + Math.sin(this.air.u.uTime.value * 2.1) * 0.12,
      gap = p.y - low - v.y * 0.12;
    if (gap < 0 && !free) v.y = damp(v.y, Math.max(v.y, Math.min(-gap * 7, 40)), 15, dt);
    if (p.y < SEA + 1.1 && !free) {
      p.y = SEA + 1.1;
      if (v.y < 0) v.y = 0;
    }
    // overhead the ink gets thick, and lets nobody further up
    const over = p.y - (this.lid - 26);
    if (over > 0) {
      if (v.y > 0) v.y *= Math.exp(-over * 0.16 * dt * 4);
      p.y = Math.min(p.y, this.lid);
      v.y -= over * 1.5 * dt;
    }
    // to the sides, and behind where one came in, the wind turns round
    if (this.thawed) {
      this.within(k, this.thawed, dt);
      if (!k.phased) this.bump(k, dt, pace);
      return Math.max(SEA, land);
    }
    const s = along(p.z),
      round = s > RING.s - 360,
      cx = round ? this.ring.x : middle(s),
      off = p.x - cx,
      rim = this.tight ? -14 : 105,
      wide = round ? RING.r + rim : SIDE,
      push = (Math.abs(off) - wide) * 2.2;
    if (push > 0) v.x -= Math.sign(off) * Math.min(push, 90) * dt * 3;
    if (s < -140) v.z -= Math.min(90, (-140 - s) * 2.2) * dt * 3;
    if (s > RING.s + RING.r + rim - 10) v.z += Math.min(90, (s - RING.s - RING.r - rim + 10) * 2.2) * dt * 3;
    if (this.tight && s > RING.s - RING.r - 130 && s < RING.s - RING.r - 20) v.z -= Math.min(90, (RING.s - RING.r - 20 - s) * 2.2) * dt * 3;
    if (k.phased) return SEA;
    this.barred(k);
    this.bump(k, dt, pace);
    return SEA;
  }
  /** Sand and rock that stand out of the free sea hold a ship up, like any ground. */
  private ashore(k: PlayerSkiff, land: number, dt: number) {
    const p = k.pos,
      v = k.vel,
      low = land + 3,
      gap = p.y - low - v.y * 0.12;
    if (gap < 0) v.y = damp(v.y, Math.max(v.y, Math.min(-gap * 7, 60)), 15, dt);
    const here = this.water!.bed(p.x, p.z) + 1.6;
    if (p.y < here) {
      p.y = here;
      if (v.y < 0) v.y = 0;
    }
  }
  /** The wind turns everybody round at the edges of it. */
  private within(k: PlayerSkiff, { from, to, wide }: { readonly from: number; readonly to: number; readonly wide: number }, dt: number) {
    const s = along(k.pos.z),
      off = k.pos.x - this.ring.x,
      push = (Math.abs(off) - wide) * 2.2;
    if (push > 0) k.vel.x -= Math.sign(off) * Math.min(push, 90) * dt * 3;
    if (s < from) k.vel.z -= Math.min(90, (from - s) * 2.2) * dt * 3;
    if (s > to) k.vel.z += Math.min(90, (s - to) * 2.2) * dt * 3;
  }
  /** Down through a hole, or up. */
  private pass(k: PlayerSkiff) {
    const { x, y, z } = k.pos,
      down = !this.below && !this.riding && y < SEA - 0.5;
    if (!down && !(this.below && y > SEA + 0.4)) return;
    // whoever is knocked into the ice where there is no hole stays on their side of it
    if (!this.water!.hole(x, z, 5)) return void (k.pos.y = down ? SEA + 1.1 : SEA - 4.2);
    this.below = down;
    // it takes some of its way with it, whatever it does to the spray
    k.vel.y = down ? Math.min(k.vel.y, -16) : Math.max(k.vel.y, 20);
    this.onThrough(down);
  }
  /** In the water: heavier, slower, and shut in between the ice and the reef. */
  private dive(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel,
      water = this.water!,
      pace = v.length();
    k.ease = (this.thawed ? 34 + 0.35 * k.st.cruise : 30 + 0.18 * k.st.cruise) / k.st.cruise;
    v.multiplyScalar(Math.exp(-0.22 * dt));
    const top = SEA - 4.2,
      over = p.y - top + v.y * 0.1;
    // whoever turns up toward a hole from below is drawn to the middle of it and let up
    const out = (k.nose > 0.12 || v.y > 3) && p.y > SEA - 30 ? water.near(p.x, p.z, 16) : null;
    if (out) {
      v.x = damp(v.x, clamp((out.x - p.x) * 1.6, -26, 26), 2.6, dt);
      v.z = damp(v.z, clamp((out.z - p.z) * 1.6, -26, 26), 2.6, dt);
      if (water.hole(p.x, p.z)) v.y = Math.min(Math.max(v.y, 34), v.y + 70 * dt);
    }
    if (!water.hole(p.x, p.z)) {
      if (over > 0) v.y = damp(v.y, Math.min(v.y, -over * 7), 14, dt);
      if (p.y > SEA - 3) {
        p.y = SEA - 3;
        if (v.y > 0) v.y = 0;
      }
    }
    const bed = water.bed(p.x, p.z),
      on = Math.max(bed, water.bed(p.x + v.x * 0.2, p.z + v.z * 0.2), water.bed(p.x + v.x * 0.4, p.z + v.z * 0.4) - 2) + 4,
      low = p.y - on;
    if (low < 0) v.y = damp(v.y, Math.max(v.y, Math.min(-low * 6, 46)), 12, dt);
    if (p.y < bed + 2) {
      p.y = bed + 2;
      if (v.y < 0) v.y = 0;
    }
    const s = along(p.z),
      off = p.x - middle(s),
      // (round the octopus there is more room)
      push = (Math.abs(off) - (s > RING.s - 300 ? RING.r : water.side)) * 2.4;
    if (this.thawed) this.within(k, this.thawed, dt);
    else if (push > 0) v.x -= Math.sign(off) * Math.min(push, 90) * dt * 3;
    if (s < 60) v.z -= Math.min(90, (60 - s) * 2) * dt * 3;
    if (!this.thawed && s > RING.s + RING.r) v.z += Math.min(90, (s - RING.s - RING.r) * 2.2) * dt * 3;
    if (!k.phased) this.bump(k, dt, pace);
    // the sea is shut under every gate, broken or not
    for (const g of this.gates) {
      const d = p.z - g.at.z;
      if (Math.abs(d) > 16) continue;
      const e = Math.sign(d) || 1;
      p.z = g.at.z + e * 16;
      k.repel(0, 0, e, 0.3);
    }
    return bed;
  }
  /** A pane that is whole lets nobody through. */
  private barred(k: PlayerSkiff) {
    const p = k.pos;
    for (const g of this.gates) {
      const d = p.z - g.at.z;
      if (g.broke >= 0 || Math.abs(d) > 7.5 || Math.abs(p.x - g.at.x) > WINDOW.wide + 2 || p.y > SEA + WINDOW.low + WINDOW.tall + 2) continue;
      const e = Math.sign(d) || 1;
      p.z = g.at.z + e * 7.5;
      k.repel(0, 0, e, 0.3);
    }
  }
  /** Out of whatever it has run into. */
  private bump(k: PlayerSkiff, dt: number, pace: number) {
    const p = k.pos,
      v = k.vel;
    let close = 99;
    this.ice.about(p, 30, b => {
      let d = b.far(p);
      close = Math.min(close, d);
      if (d > HULL) {
        // one that would only be clipped pushes a ship aside a little before it is there
        if (pace < 14 || d > 24) return;
        _t.copy(p).addScaledVector(v, 0.22);
        const e = b.far(_t);
        if (e > 4.5) return;
        b.out(_t, _n);
        _n.addScaledVector(v, -_n.dot(v) / (pace * pace));
        if (_n.lengthSq() > 0.09) v.addScaledVector(_n, (4.5 - Math.max(e, -2)) * 5.5 * dt);
        return;
      }
      b.out(p, _n);
      const thrown = b.vel.dot(_n);
      p.addScaledVector(_n, HULL - d);
      if (b.mild) {
        const into = v.dot(_n) - clamp(thrown, 0, 26);
        if (into < 0) v.addScaledVector(_n, -into * Math.min(1, 14 * dt + 0.25));
        return;
      }
      if (thrown > 9) {
        // it is the ice that came to the ship
        v.addScaledVector(_n, Math.max(0, Math.min(thrown, 60) * 0.8 + 8 - v.dot(_n)));
        this.onStruck(_n, thrown);
        return;
      }
      k.repel(_n.x, _n.y, _n.z, 0.3);
      d = b.far(p);
      if (d < HULL) p.addScaledVector(_n, HULL - d);
      if (!this.below && p.y < SEA + 1.1 && !this.water?.hole(p.x, p.z)) p.y = SEA + 1.1;
    });
    this.near = close;
  }
}
const _p = V(),
  _s = V(),
  _t = V(),
  _n = V(),
  _e = new THREE.Euler(),
  X = V(1, 0, 0),
  Z = V(0, 0, 1);
