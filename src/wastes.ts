/* SKYHENGE GUARDIANS / wastes.ts
   What stands in the desert that the race goes through: the stands at both ends, giants of stone, banners, wrecks, bones, mesas and
   pyramids far out, rope bridges in the canyons, palms, cactus and
   brush, and light coming down into the cavern. None of it is in the way, but for
   the bones and wrecks, which gorge.ts knows about. The tornadoes are here too: a few on the course,
   which throw a ship forward, and many more out in the storm. */
import * as THREE from 'three';
import { TAU, clamp, fbm, hash2, lerp, seeded, smooth } from './config';
import { edgeSmall } from './bake';
import { ALONG, fabric } from './fabric';
import { plume } from './secrets';
import { FLARES, lamp, obelisk, post, stand } from './masonry';
import { ENTRY, GATE, GRID_A, GRID_ON, MOUTH, RIBS, RIB_GAP, ROOF, SEAM, SKYLIGHT, START, WRECKS } from './gorge';
import { brush, clump, datePalm, leafMaterial, palmMaterials, saguaro } from './flora';
import { BLOW, GL_NOISE, GL_SKY, GL_STORM, GUST, MURK, STORM, TIME } from './textures';
import { grain } from './grain';
import { GOLD, STONES, bilges, drift, dyed, heap, hewn, keel, laid, lee, limb, pyramid, quarry, rope, rubble, sailcloth, settle, turned, weave, wreck } from './ruins';
import { THRONES } from './carvings';
import { ribs, skull, titled, vertebra } from './statues';
import { boulder } from './stones';
import { Robbed } from './robbed';
import { GeoBatch, M, box, cyl } from './world';
import { LEFT } from './remnants';
import type { Gorge, When } from './gorge';
import type { Making } from './making';
import type { Pyramid as Tomb } from './ruins';
import type { Cut, Strata } from './strata';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The pyramid that is hollow (robbed.ts), in metres along the course. */
const HOLLOW = 8060;
/** Tornadoes on the course: where, and how far to each side of the middle they wander. */
const DEVILS: readonly (readonly [s: number, a: number, swing: number])[] = [
  [880, 4, 24],
  [6070, 0, 18],
  [7560, 0, 26],
  [8130, -6, 26],
  [-650, -118, 14], // one to try before the race: well to the left, so that the dry oasis can be seen from where one comes in
];
/** The guardians of stone: where, how large, and whether the head has come off. */
const GIANTS: readonly (readonly [s: number, a: number, size: number, broken?: number])[] = [
  [208, 74, 1.25],
  [208, -74, 1.25],
  [1660, 56, 1.5],
  [1660, -56, 1.5, 1],
  [3000, 72, 1.1, 1],
  [4700, 58, 1.35],
  [4700, -58, 1.35, 1],
  [6170, 44, 1],
  [6170, -44, 1],
  [7540, -72, 1.3],
  [GATE - 12, 66, 1.4],
  [GATE - 12, -66, 1.4],
];
/** From where to where there are steps for a crowd. */
const STANDS = [
  [20, 150],
  [GATE - 190, GATE - 30],
] as const;
/** How wide the sweep of one is that throws a ship, and how high up it still does. */
export const WHIRL = { r: 17, tall: 80 } as const;
export interface Devil {
  readonly s: number;
  a: number;
  readonly mid: number;
  readonly swing: number;
  /** Seconds until it can throw somebody again. */
  rest: number;
}

export class Wastes {
  readonly devils: Devil[] = DEVILS.map(([s, a, swing]) => ({ s, a, mid: a, swing, rest: 0 }));
  private twisters!: THREE.InstancedMesh;
  /** The ones out in the storm, which nobody gets to. */
  private readonly far: { x: number; y: number; z: number; size: number }[] = [];
  /** Where a banner hangs, and how big it is. */
  private readonly flags: { m: THREE.Matrix4; c: number; gone?: boolean }[] = [];
  /** All of them, those first that are left once the course is buried, and how many that is. */
  private hung!: THREE.InstancedMesh;
  private left = 0;
  private readonly fires: THREE.Matrix4[] = [];
  /** Things set down by the stretch, and the two shapes each has. */
  private readonly sets: { o: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
  /** The storm is over, and there are no tornadoes in it. */
  calm = false;
  /** How hard the ground is shaking the banners, 0 to 1. */
  readonly gale = { value: 0 };

  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
  ) {}
  /** Where the largest things stand, chosen before anything else is set down, so that nothing grows through them. */
  private readonly sites: { x: number; z: number; r: number; when: When }[] = [];
  private sited(x: number, z: number, pad = 0, now: When = 'race') {
    return this.sites.some(q => (q.when === 'both' || q.when === now) && (q.x - x) ** 2 + (q.z - z) ** 2 < (q.r + pad) ** 2);
  }
  /** Builds all of it, with places to stop on the way. */
  *raise(): Making<void> {
    this.survey();
    for (const [from, to] of STANDS) yield* this.stands(from, to);
    for (const what of [this.giants, this.markers, this.masts, this.bones]) {
      what.call(this);
      yield;
    }
    yield* this.wrecks();
    yield* this.mesas();
    yield* this.pyramids();
    yield* this.litter();
    for (const what of [this.palms, this.bridges, this.shafts, this.hoard, this.avenue, this.scatter]) {
      what.call(this);
      yield;
    }
    this.twisters = this.whirl();
    this.cloth();
    this.flames();
  }
  /** Wherever you are on open ground, and whichever way you look, there is one somewhere. */
  private scatter() {
    const q = seeded(313),
      p = V();
    for (let s = -1700, k = 1; s < this.g.long; s += 210, k = -k)
      for (const far of [330 + q() * 160, 560 + q() * 160]) {
        this.g.place(s + q() * 120, k * far * (far > 520 ? -1 : 1), 0, p);
        if (this.g.clear(p.x, p.z, 190)) this.far.push({ x: p.x, y: this.g.land(p.x, p.z) - 20, z: p.z, size: 1.3 + q() * 0.9 });
      }
  }
  private flag(s: number, a: number, b: number, size: number, c: number) {
    this.flags.push({ m: this.st.frame(s).multiply(M(a, b, 0, 0, a > 0 ? -0.5 : 0.5, 0, size)), c, gone: s > SEAM });
  }

  /** Steps full of people, once, either side of the grid and of the gate. */
  private *stands(from: number, to: number): Making<void> {
    const g = this.g,
      long = 31.6,
      all = Array.from({ length: Math.ceil((to - from) / 32) }, (_, n) => from + n * 32),
      // they all go down as far as the lowest ground under any of them
      low = Math.min(...all.flatMap(s => [-1, 1].flatMap(k => [-1, 0, 1].flatMap(i => [3, 23, 47].map(d => this.st.foot(this.st.frame(s), s)(k * (g.at(s).w + d), (i * long) / 2)))))) - 1.2,
      made = new Map<number, Cut>();
    for (const [n, s] of all.entries()) {
      yield;
      // one block of steps, turned about for the other side, and two more for the ends of the row
      for (const k of [-1, 1]) {
        const end = k * (n ? (n + 1 < all.length ? 0 : -1) : 1);
        let cut = made.get(end);
        if (!cut) made.set(end, (cut = this.st.cut(from + end, b => stand(b, M(), 1, 0, long, low, seeded(from + 9), end ? [end] : []), 0.4)));
        this.st.put(cut, this.st.frame(s).multiply(M(k * (g.at(s).w + 3), 0, 0, 0, k > 0 ? 0 : Math.PI)), 'stone', s);
      }
      const wood = quarry(s),
        at = this.st.frame(s),
        w = g.at(s).w;
      if (n % 2)
        this.st.own(g.main, s + 0.3, (b, at, far) => {
          const rng = seeded(s + 9);
          for (const k of [-1, 1]) this.brazier(b, at, s, k * (w - 4), 8 + rng() * 4, this.st.foot(at, s), far);
        });
      for (const k of [-1, 1]) {
        this.pole(wood, at, k * (w + 6), 3, -8, 21);
        this.flag(s + 8, k * (w + 6), 22.6, 1.25, n % 3);
        // cloth that keeps the sun off the upper seats, from the beam behind them to two poles
        const [x0, x1] = [k * (w + 37), k * (w + 17)];
        for (const z of [-1, 1]) this.pole(wood, at, x1, 6, z * 14.6, 23.4);
        const q = dyed(18, 10, (u, v) => V(lerp(x0, x1, v), lerp(42.4, 28.6, v) - 3.4 * Math.sin(v * Math.PI) * (0.75 + 0.25 * Math.cos(u * TAU)) - 1.5 * Math.sin(u * Math.PI) * v, (u - 0.5) * 29.2), (u, v) => (v > 0.92 ? 0xc98a24 : Math.floor(u * 9) % 2 ? 0xe6d4ab : n % 2 ? 0x14646a : 0x8c1f1c), (u, v) => Math.sin(v * Math.PI) * 1.6 + Math.sin(u * Math.PI) * v, 12),
          o = new THREE.Mesh(q.applyMatrix4(at), weave());
        o.castShadow = o.receiveShadow = true;
        this.st.add(o, s);
      }
      this.st.wear(wood.build(), 'wood', 0.12, s);
    }
  }
  /** A pole of a flag, standing at a height `y`, with a point of gold. */
  private pole(b: GeoBatch, at: THREE.Matrix4, a: number, y: number, z: number, tall: number) {
    limb(b, [V(a, y - 1, z), V(a + 0.08, y + tall / 2, z), V(a, y + tall, z)], t => [0.36 - 0.13 * t, 0.36 - 0.13 * t], 8, 0x7a5230, { at, rows: 5, code: ALONG.y });
    b.add(turned([[0.2, -0.5], [0.42, -0.35], [0.3, 0], [0.62, 0.5], [0.5, 1.1], [0.06, 2.4]], 10), at.clone().multiply(M(a, y + tall, z)), 0xffffff, GOLD);
    for (const h of [0.3, 0.62]) b.add(turned([[0.36, -0.25], [0.46, -0.15], [0.46, 0.15], [0.36, 0.25]], 10), at.clone().multiply(M(a, y + tall * h, z)), 0xffffff, GOLD);
  }
  private brazier(b: GeoBatch, at: THREE.Matrix4, s: number, a: number, z: number, low: (x: number, z: number) => number, far: boolean) {
    const y = low(a, z);
    lamp(b, at.clone().multiply(M(a, y, z)), seeded(s));
    if (!far) this.fires.push(this.st.frame(s).multiply(M(a, y + 9.6, z)));
  }
  private giants() {
    const g = this.g,
      p = V();
    for (const [s, a, size, broken] of GIANTS) {
      const ground = (x: number, z: number) => g.ground(x, z, s),
        at = this.st.frame(s).multiply(M(a, 0, 0, 0, (a > 0 ? -1 : 1) * 0.45, 0, size));
      // its step goes down until all four corners of it are in the ground
      at.elements[13] = 0;
      at.elements[13] -= settle([[-12, -13], [12, -13], [-12, 15], [12, 15]].map(([x, z]) => V(x, -1.2, z)), at, ground, 0.3);
      const cave = s > ROOF.s0 && s < ROOF.s1;
      this.st.guardian(broken ? 'broken' : 'whole', at, s, cave);
      this.st.own(g.main, s + 0.3, b => titled(b, at, THRONES.sides));
      if (!broken) continue;
      // its head rolled a little way and came to rest on one cheek
      const k = a > 0 ? -1 : 1;
      p.set(k * 15, 0, 20).applyMatrix4(at);
      this.st.guardian('head', at.clone().multiply(M(k * 15, (ground(p.x, p.z) - at.elements[13]) / size + 2.2, 20, -0.25, k * 0.9, k * 1.15)), s, cave);
    }
  }
  /** Where the tall stones stand, and on which side. */
  private posts() {
    const out: [number, 1 | -1][] = [];
    for (let s = 420, k: 1 | -1 = 1; s < GATE - 240; s += 130, k = -k as 1 | -1) {
      const c = this.g.at(s);
      if (c.run >= c.h * 1.6 && !this.g.main.barriers.some(w => Math.abs(w.s - s) < 16)) out.push([s, k]);
    }
    return out;
  }
  /** Tall stones that show the way over the open ground, and flags where it turns. */
  private markers() {
    const g = this.g;
    for (const [s, k] of this.posts()) {
      const c = { ...g.at(s) },
        a = k * (c.w + 9);
      const wood = quarry(s);
      this.st.own(g.main, s + 0.7, (b, at, far) => {
        const low = this.st.foot(at, s),
          rng = seeded(s);
        // the wind has pushed every one of them a little
        obelisk(b, at.clone().multiply(M(a, Math.min(...[-3, 3].flatMap(x => [-3, 3].map(z => low(a + x, z)))) + 0.4, 0, (rng() - 0.5) * 0.07, rng() * 0.5, (rng() - 0.5) * 0.09)), 24, rng);
        if (!far) for (const j of [-1, 0, 1]) {
          const q = -k * (c.w + 5 + j * 1.2),
            y = low(q, j * 22);
          this.pole(wood, at, q, y, j * 22, 15);
          this.flag(s - j * 22, q, y + 14.2, 0.9, (j + 1) % 3);
        }
      });
      this.st.wear(wood.build(), 'wood', 0.12, s);
    }
  }
  /** What tells the gateway at the start from any other ruin a long way off: masts higher than its pylons with long flags on them, cloth that hangs from its beam, and the fires. */
  private masts() {
    const s = ENTRY.s,
      wood = quarry(s + 11),
      at = this.st.frame(s),
      low = this.st.foot(at, s);
    for (const k of [-1, 1]) {
      for (const [i, out] of [4, 12.5].entries()) {
        const a = k * (ENTRY.half + out),
          y = low(a, 8);
        limb(wood, [V(a, y - 1, 8), V(a + 0.1, 34, 7.6), V(a, 66 - i * 5, 7.2)], t => [0.85 - 0.45 * t, 0.85 - 0.45 * t], 10, 0x7a5230, { at, rows: 6, code: ALONG.y });
        for (const h of [14, 28, 42]) wood.add(turned([[0.8, -0.5], [1, -0.35], [1, 0.35], [0.8, 0.5]], 12), at.clone().multiply(M(a, h, 7.8)), 0xffffff, GOLD);
        wood.add(turned([[0.4, -1], [0.9, -0.7], [0.6, 0], [1.3, 1], [1, 2.2], [0.1, 5]], 12), at.clone().multiply(M(a, 66 - i * 5, 7.2)), 0xffffff, GOLD);
        this.flags.push({ m: at.clone().multiply(M(a, 65 - i * 5, 7.2, 0, k > 0 ? -0.3 : 0.3, 0, 2.1)), c: i ? 2 : k > 0 ? 1 : 0 });
      }
      for (const [i, a] of [16, 25].entries()) this.flags.push({ m: at.clone().multiply(M(k * a - 3.6, ENTRY.under + 0.2, 0, 0, 0, 0, 1.7)), c: (i + (k > 0 ? 1 : 0)) % 2 });
    }
    this.st.wear(wood.build(), 'wood', 0.12, s, s, false, 'both');
  }
  /** Banners on both sides of the way to the line. They begin where the sand does, past the last of the green round the pools. */
  private avenue() {
    for (let s = -180, n = 4; s < 0; s += 60, n++) {
      const c = { ...this.g.at(s) },
        wide = Math.min(c.w * 0.72, 62);
      const wood = quarry(s + 7);
      this.st.own(this.g.main, s + 0.4, (b, at, far) => {
        const low = this.st.foot(at, s);
        for (const k of [-1, 1]) {
          const y = low(k * wide, 0);
          b.add(post([[2.4, -2], [2.4, 0.7], [1.9, 0.9], [1.9, 1.7], [1.3, 2.4]], 0.2), at.clone().multiply(M(k * wide, y, 0, 0, 0.4)), STONES[n % 4], { jitter: 0.05 });
          b.add(post([[1.35, 2.35], [1.45, 2.5], [1.45, 2.8], [1.2, 2.95]], 0.15), at.clone().multiply(M(k * wide, y, 0, 0, 0.4)), 0xffffff, GOLD);
          if (far) continue;
          this.pole(wood, at, k * wide, y + 2, 0, 21);
          this.flag(s, k * wide, y + 22, 1.5, n % 3);
        }
      });
      this.st.wear(wood.build(), 'wood', 0.12, s);
    }
  }
  /** Something very large died here, more than once: its ribs, the back that held them, and what broke off it: its neck and skull on one
      side and its tail on the other. */
  private bones() {
    const g = this.g;
    for (const r of RIBS) {
      const b = quarry(r.s),
        q = seeded(r.s + 1),
        ground = (x: number, z: number) => g.ground(x, z, r.s),
        // the back runs well over whoever flies through, higher than what stops a ship at its sides
        tall = r.tall * 1.32,
        big = (i: number) => 1 - Math.abs(i - r.n * 0.4) * 0.028,
        p = V(),
        /** Where the back is, `u` ribs along it. */
        back = (u: number) => g.place(r.s + u * RIB_GAP - 4.4, 0, tall * big(clamp(u, 0, r.n - 1)) - 0.7, V()),
        /** One that has come down, at a place on the sand. */
        fallen = (s: number, a: number, size: number) => {
          g.place(s, a, 0, p);
          vertebra(b, laid(p.x, p.z, q() * TAU, 3, 3, ground).multiply(M(0, size * 0.7, 0, 0, 0, 0.9 + q() * 0.7)), 5 * size, 1.9 * size, 3.4 * size, q);
        };
      if (r.s > SEAM) for (let i = 0; i < r.n; i++) for (const k of [-1, 1]) g.rock({ ...((o = g.place(r.s + i * RIB_GAP, k * r.half, 0, V())) => ({ x: o.x, z: o.z, top: o.y + r.tall * 0.55 }))(), r: 1.5 }, 'free');
      for (let i = 0; i < r.n; i++) ribs(b, this.st.frame(r.s + i * RIB_GAP), r.half, tall * big(i), i === 2 ? 0.52 : 0, q);
      const each = 1 / 3;
      for (let u = -2 / 3; u < r.n - 0.3; u += each) {
        const [o, to] = [back(u), back(u + each)],
          d = to.clone().sub(o),
          l = d.length(),
          m = new THREE.Matrix4().lookAt(o, to, V(0, 1, 0));
        m.setPosition(o.addScaledVector(d, 0.5));
        vertebra(b, m, Math.min(5, l) * 0.94, 1.9, 4.6 * (0.8 + 0.4 * Math.sin((Math.max(0, u) / r.n) * Math.PI)), q);
      }
      // the neck and the tail broke off and lie in the sand on either side, so that the way in and the way out are open
      for (let i = 0; i < 6; i++) fallen(r.s - 6 - i * 5.4, r.half + 4 + i * 1.5 + q() * 2, 0.95 - i * 0.05);
      for (let i = 0; i < 8; i++) fallen(r.s + (r.n - 1) * RIB_GAP + 4 + i * 3.6, -r.half - 3 - i * 2.4 - q() * 2, 0.9 - i * 0.08);
      this.st.wear(b.build(), 'bone', 0.25, r.s - 46, r.s + r.n * RIB_GAP, false, 'both');
      const h = quarry(r.s + 2),
        c = g.place(r.s - 46, r.half + 13, 0, V()),
        yaw = g.at(r.s - 46).yaw + 0.5;
      // sunk to its teeth, on one cheek
      skull(h, laid(c.x, c.z, yaw, 8, 14, ground, 1.3).multiply(M(0, -0.7, 0, -0.04, 0, 0.12)), r.s);
      this.st.wear(h.build(), 'bone', 0.2, r.s - 46, r.s - 46, false, 'both');
      this.st.sand(heap(M(c.x, 0, c.z, 0, yaw), 12, 19, 1.3, ground, 20), r.s - 46, r.s - 46, 'both');
    }
  }
  /** Sky ships that raced here before and are still here, broken in two, with what is left of their sails. Each half is laid along the ground
      that is there and let down until its keel is well in the sand from end to end. */
  private *wrecks(): Making<void> {
    const g = this.g;
    for (const [s, a, turn] of WRECKS) {
      const seed = Math.round(s),
        q = seeded(seed),
        ground = (x: number, z: number) => g.ground(x, z, s),
        made = wreck(seed),
        mid = g.place(s, a, 0, V()),
        yaw = g.at(s).yaw + turn,
        /** Lies a part down: how far its middle is from the wreck's along the hull and across it, which way it has slewed round and rolled. */
        lay = (along: number, over: number, slew: number, roll: number, ends: readonly [number, number]) => {
          const y = yaw + slew,
            x = mid.x + Math.sin(yaw) * along + Math.cos(yaw) * over,
            z = mid.z + Math.cos(yaw) * along - Math.sin(yaw) * over,
            [fx, fz] = [Math.sin(y) * 15, Math.cos(y) * 15],
            pitch = Math.atan2(ground(x - fx, z - fz) - ground(x + fx, z + fz), 30),
            lean = Math.atan2(ground(x + Math.cos(y) * 8, z - Math.sin(y) * 8) - ground(x - Math.cos(y) * 8, z + Math.sin(y) * 8), 16),
            m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, y, roll + lean * 0.45, 'YXZ')).setPosition(x, ground(x, z), z).multiply(M(0, 0, -16 * (ends[0] + ends[1])));
          const bow = Math.min(ends[1], 0.72); // the stem sweeps up out of the sand
          m.elements[13] -= Math.max(settle(keel(ends[0], bow), m, ground, 2.6), settle(bilges(ends[0], bow), m, ground, 0.2));
          return m;
        },
        halves = [
          [made.stern, made.sails.stern, lay(-14, 0, 0, 0.24, [-1, 0.02]), [-1, -0.02] as readonly [number, number]],
          [made.bow, made.sails.bow, lay(19, 3.5, 0.36, -0.3, [0.06, 1]), [0.1, 0.94] as readonly [number, number]],
        ] as const;
      yield;
      const b = quarry(seed + 5);
      for (const [geo, sails, m, ends] of halves) {
        const o = this.st.wear(geo, 'wood', 0.32, s, s, false, 'both');
        o.applyMatrix4(m);
        yield;
        for (const c of sails) {
          const o = new THREE.Mesh(c, sailcloth());
          o.applyMatrix4(m);
          o.castShadow = o.receiveShadow = true;
          this.st.add(o, s, s, undefined, 'both');
        }
        const flat = M(m.elements[12] + m.elements[8] * 16 * (ends[0] + ends[1]), 0, m.elements[14] + m.elements[10] * 16 * (ends[0] + ends[1]), 0, Math.atan2(m.elements[8], m.elements[10]));
        // in the race gorge.ts stands a post there
        g.rock({ x: flat.elements[12], z: flat.elements[14], r: 11, top: ground(flat.elements[12], flat.elements[14]) + 14 }, 'free');
        this.st.sand(heap(flat, 17, 25, 2.2, ground), s, s, 'both');
        yield;
      }
      // timbers and spars that were thrown clear
      for (let i = 0; i < 16; i++) {
        const t = q() * TAU,
          d = 9 + q() * 25,
          x = mid.x + Math.cos(t) * d,
          z = mid.z + Math.sin(t) * d,
          l = 2.5 + q() * 6;
        b.add(box(0.95, 0.3, l), M(x, ground(x, z) + 0.12 + q() * 0.25, z, (q() - 0.5) * 0.35, q() * TAU, (q() - 0.5) * 0.7), [0x7a4d2a, 0x8a5a33, 0x694023][i % 3], { jitter: 0.1 });
      }
      this.st.wear(b.build(), 'wood', 0.2, s, s, false, 'both');
      yield;
    }
  }
  /** Tables of banded rock out on the plain. Each is a stack of worn beds with scree round its foot. */
  private *mesas(): Making<void> {
    const g = this.g,
      rng = seeded(909),
      done: [number, number, number][] = [],
      make = (x: number, z: number, r: number, tall: number, s: number) => {
        const n = 40,
          y0 = g.land(x, z) - 8,
          rows: [number, number][] = [[1.55, 0], [1.26, 0.12], [1.1, 0.2], [1.01, 0.25], [1, 0.41], [0.95, 0.43], [0.96, 0.6], [1, 0.62], [0.97, 0.74], [0.91, 0.76], [0.92, 0.93], [0.87, 1], [0.45, 1.02], [0, 1.03]],
          pos: number[] = [],
          idx: number[] = [],
          seed = rng() * 50,
          ribs = 7 + (Math.floor(seed) % 5);
        rows.forEach(([f, h], i) => {
          for (let j = 0; j < n; j++) {
            const t = (j / n) * TAU,
              // buttresses that stand out by their own amount at each ledge, with a gully between one and the next
              rib = (j / n) * ribs + 0.35 * Math.sin(t * 3 + seed) + ribs,
              k = Math.floor(rib) % ribs,
              gully = smooth(0.2, 0, Math.min(rib - Math.floor(rib), 1 - rib + Math.floor(rib))),
              cliff = smooth(0.14, 0.24, h) * smooth(1.015, 0.98, h),
              w = r * f * (0.82 + 0.5 * fbm(Math.cos(t) * 1.6 + seed, Math.sin(t) * 1.6 + h * 0.5) + cliff * (0.16 * (hash2(k * 5 + Math.floor(h * 4.6), seed) - 0.6) - 0.1 * gully));
            const px = x + Math.cos(t) * w,
              pz = z + Math.sin(t) * w * 0.86;
            // its foot goes down into the sand wherever that is, or on the side of a dune it would stick out over nothing
            pos.push(px, i < 2 ? Math.min(y0 + (tall + 8) * h, Math.min(g.land(px, pz), g.bed(px, pz)) - (i ? 1 : 16)) : y0 + (tall + 8) * h, pz);
            if (!i) continue;
            const o = (i - 1) * n + j,
              q = (i - 1) * n + ((j + 1) % n);
            idx.push(o, o + n, q, q, o + n, q + n);
          }
        });
        const q = new THREE.BufferGeometry();
        q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        q.setIndex(idx);
        q.computeVertexNormals();
        const m = new THREE.Mesh(this.st.plain(q), this.st.rock);
        m.receiveShadow = true;
        this.st.add(m, s - 250, s + 100, undefined, 'both');
      },
      p = V();
    let many = 0;
    for (const s of [...rows(60, g.long, 62), ...rows(-1700, 0, 62)]) {
      if (++many % 6 === 0) yield;
      const c = { ...g.at(s) };
      if (c.run < c.h * 1.4 && !(s > 5950 && s < 6250)) continue;
      for (const k of [-1, 1]) {
        const far = c.w + c.run + 60 + rng() ** 1.5 * 420,
          r = 14 + rng() * 20 + far * 0.09,
          tall = 26 + rng() * 60 + far * 0.12;
        g.place(s, k * far, 0, p);
        if (!g.clear(p.x, p.z, r * 1.6 + 8) || g.taken(p.x, p.z, r * 1.5) || done.some(([x, z, q]) => (x - p.x) ** 2 + (z - p.z) ** 2 < (q + r) ** 2 * 1.3)) continue;
        done.push([p.x, p.z, r]);
        if (this.sited(p.x, p.z, r * 1.35)) {
          rng(); // what it would have been shaped by, and its place stays empty, so that all the others are where they were
          continue;
        }
        make(p.x, p.z, r, tall, s);
        g.rock({ x: p.x, z: p.z, r: r * 1.12, top: g.land(p.x, p.z) + tall });
        g.rock({ x: p.x, z: p.z, r: r * 1.3, top: g.land(p.x, p.z) + tall * 0.2 });
      }
    }
  }
  private readonly tombs: (Tomb & { readonly s: number })[] = [];
  /** Finds places for the pyramids and marks what must be left free round the wrecks. A pyramid goes where the ground is flattest, not far
      from where it is wanted, and its door looks at the race. */
  private survey() {
    const g = this.g,
      p = V();
    for (const [s, a] of WRECKS) {
      g.place(s, a, 0, p);
      this.sites.push({ x: p.x, z: p.z, r: 40, when: 'both' });
    }
    // what else was built, or lies there: a circle or a few of them for each
    const keep = (s: number, a: number, r: number, when: When = s > SEAM ? 'race' : 'both') => {
      g.place(s, a, 0, p);
      this.sites.push({ x: p.x, z: p.z, r, when });
    };
    for (const [s, a, size] of GIANTS) keep(s, a, 17 * size);
    for (const r of RIBS) keep(r.s - 46, r.half + 13, 17, 'both');
    for (const r of RIBS) for (let i = -1; i <= r.n; i++) keep(r.s + i * RIB_GAP, 0, r.half + 2, 'both'); // nothing lies in the way through
    for (const [s, a, r] of LEFT) keep(s, a, r, 'free');
    for (const [from, to] of STANDS) for (let s = from; s < to; s += 32) for (const k of [-1, 1]) for (const d of [8, 26, 40]) keep(s, k * (g.at(s).w + d), 19);
    for (let s = -180; s < 0; s += 60) for (const k of [-1, 1]) keep(s, k * Math.min(g.at(s).w * 0.72, 62), 5);
    for (const [s, k] of this.posts()) keep(s, k * (g.at(s).w + 9), 7);
    for (const w of g.main.barriers) if (w.arch) for (const k of [-1, 1]) keep(w.s, k * (w.arch + 3), 9);
    for (const w of g.main.barriers) if (!w.arch) for (let a = -g.at(w.s).w; a <= g.at(w.s).w; a += 9) keep(w.s, a, 8);
    for (const q of g.main.pillars) if (q.kind === 'column') keep(q.s, q.a, q.r * 1.5 + 3);
    for (const k of [-1, 1]) for (const d of [26, 40, 54]) keep(GATE, k * d, 11);
    for (const a of [-20, -8, 8, 20]) keep(GATE, a, 7);
    for (const k of [-1, 1]) keep(ENTRY.s, k * (ENTRY.half + 8), 14);
    for (const a of [0, ...GRID_A]) keep(START + GRID_ON - (a ? 0 : 9), a, 9);
    keep(-1330, 42, 24);
    const h = g.hulk;
    for (const [z, x, r] of [[0, 0, 44], [30, 0, 30], [-30, 0, 30], [0, 40, 26], [0, -40, 26], [72, -33, 24], [-46, 34, 14]]) keep(h.s + z, h.a + x, r);
    for (const [s, a, size, coat, fallen] of [
      [760, -330, 1, 0.42, 0],
      [1330, 340, 1.3, 0, 0.2],
      [3620, 330, 1.1, 0.2, 0],
      [HOLLOW, -350, 1.35, 0.6, 0],
      [8560, 300, 1, 0, 0.42],
    ] as const) {
      const half = 60 * size;
      let best: { x: number; z: number; s: number; v: number } | null = null;
      for (let i = -4; i <= 4; i++)
        for (let j = -2; j <= 3; j++) {
          const s1 = s + i * 24;
          g.place(s1, a + Math.sign(a) * j * 24, 0, p);
          if (!g.clear(p.x, p.z, half * 1.25) || g.taken(p.x, p.z, half * 1.4) || this.sited(p.x, p.z, half * 1.6)) continue;
          let [low, high] = [Infinity, -Infinity];
          for (let k = 0; k < 12; k++) {
            const y = g.ground(p.x + Math.cos((k / 12) * TAU) * half, p.z + Math.sin((k / 12) * TAU) * half, s1);
            low = Math.min(low, y);
            high = Math.max(high, y);
          }
          const v = high - low + Math.hypot(i, j) * 0.8;
          if (!best || v < best.v) best = { x: p.x, z: p.z, s: s1, v };
        }
      if (!best) continue;
      const c = g.at(best.s);
      this.tombs.push({ x: best.x, z: best.z, s: best.s, turn: Math.atan2(c.x - best.x, c.z - best.z), half, steep: 1.2, coat, fallen, seed: Math.round(s), robbed: s === HOLLOW });
      this.sites.push({ x: best.x, z: best.z, r: half * 1.42, when: 'both' });
    }
  }
  private *pyramids(): Making<void> {
    const g = this.g;
    for (const o of this.tombs) {
      const b = quarry(o.seed),
        q = seeded(o.seed + 1),
        ground = (x: number, z: number) => g.ground(x, z, o.s),
        made = pyramid(b, o, ground);
      if (o.robbed) g.robbed = new Robbed({ ...o, level: made.level, apex: made.level + o.half * o.steep });
      else for (const stop of made.stops) g.rock(stop);
      // what has come down lies about the foot, most of it under the side that has lost the most
      const spots = Array.from({ length: 46 }, () => {
        const side = (q() * 4) | 0,
          u = (q() * 2 - 1) * o.half * 1.1,
          d = o.half * (1.0 + q() ** 2 * 0.3) + 2,
          p = side % 2 ? made.out(side > 1 ? d : -d, 0, u) : made.out(u, 0, side ? d : -d);
        return [p.x, p.z, o.robbed && !side && Math.abs(u) < 24] as const; // the way in is free
      }).filter(([x, z, shut]) => !shut && g.clear(x, z, 6)).map(([x, z]) => [x, z] as const);
      rubble(b, spots, ground, 5.4, q);
      yield;
      const geo = b.build();
      yield;
      edgeSmall(geo, 0.55);
      const m = new THREE.Mesh(geo, fabric('stone'));
      m.receiveShadow = true;
      m.castShadow = !!o.robbed; // it has an inside, and that is dark
      this.st.add(m, o.s - 200, o.s + 100, undefined, 'both');
      yield;
      // sand up against every side of it, where that side meets the ground
      const loop: THREE.Vector3[] = [];
      for (let side = 0; side < 4; side++)
        for (let i = 0; i < 12; i++) {
          const u = (i / 12) * 2 - 1;
          let w = o.half;
          for (let k = 0; k < 6; k++) {
            const p = side === 0 ? made.out(u * w, 0, w) : side === 1 ? made.out(w, 0, -u * w) : side === 2 ? made.out(-u * w, 0, -w) : made.out(-w, 0, u * w);
            w = lerp(w, made.wide(ground(p.x, p.z)), 0.7);
          }
          loop.push(side === 0 ? made.out(u * w, 0, w) : side === 1 ? made.out(w, 0, -u * w) : side === 2 ? made.out(-u * w, 0, -w) : made.out(-w, 0, u * w));
        }
      this.st.sand(drift(loop, ground, (p, out, i) => ((i > 3 && i < 9) || (o.robbed && i > 27 && i < 33) ? 0 : 3 + 7 * fbm(p.x * 0.03, p.z * 0.03) * (0.4 + lee(out.x, out.z))), 26), o.s - 200, o.s + 100, 'both');
      yield;
    }
  }
  /** Boulders, cactus and brush. Each kind is one shape, set down many times, a stretch to a mesh. */
  private *litter(): Making<void> {
    const g = this.g,
      rng = seeded(606),
      /** An outcrop: slabs that lean the way the beds under them do, with what has come off them round the foot. */
      crag = (fine: boolean) => {
        const b = new GeoBatch(seeded(15));
        [[0, 0, 5.4, 2.6], [2.6, 0.8, 3.6, 2.1], [-2.4, -0.9, 4.2, 1.9], [0.9, 2.4, 2.4, 2], [-1.2, 2, 1.7, 1.6], [4.4, -0.6, 1.8, 1.5]].forEach(([x, z, h, w], i) =>
          b.add(boulder(21 + i, 11, (h > 3 ? 1 : 0) + (fine ? 1 : 0)), M(x, h * 0.3, z, 0.12, x * 0.7, 0.26, w * 1.2, h * 1.2, w), 0xffffff, { jitter: 0.08, sharp: fine ? 30 : 60 }),
        );
        return this.st.plain(b.build());
      },
      stone = (fine: boolean) => this.st.plain(new GeoBatch(seeded(5)).add(boulder(9, 10, fine ? 2 : 1), M(0, 0.25, 0, 0, 0, 0, 1.45, 1.05, 1.25), 0xffffff, { jitter: 0.08, sharp: fine ? 32 : 60 }).build()),
      [near, far] = [true, false].map(k => ({ stone: stone(k), crag: crag(k), tall: saguaro(31, 3, k), lone: saguaro(47, 1, k), clump: clump(12, k), brush: brush(8, k) }));
    yield;
    const stiff = leafMaterial(0.006),
      soft = leafMaterial(0.13),
      rock = this.st.rock,
      /** Shape from close by and from far off, how many to a stretch, how near the middle, how far out, smallest and largest, and whether it stands in a canyon as well. */
      kinds = [
        { k: 'stone' as const, mat: rock, n: 64, from: 0.55, to: 2.4, small: 0.5, large: 5, tight: true, cast: false, reach: 520 },
        { k: 'crag' as const, mat: rock, n: 14, from: 1.05, to: 3, small: 0.7, large: 2.6, tight: false, cast: true, reach: 800, hard: true },
        { k: 'tall' as const, mat: stiff, n: 13, from: 0.96, to: 2.7, small: 0.8, large: 1.5, tight: false, cast: true, reach: 640 },
        { k: 'lone' as const, mat: stiff, n: 8, from: 0.96, to: 2.5, small: 0.6, large: 1.2, tight: false, cast: true, reach: 640 },
        { k: 'clump' as const, mat: stiff, n: 22, from: 0.75, to: 2.1, small: 0.7, large: 1.7, tight: true, cast: false, reach: 380 },
        { k: 'brush' as const, mat: soft, n: 90, from: 0.2, to: 2.2, small: 0.7, large: 1.7, tight: true, cast: false, reach: 330 },
        // and out over the dunes past the banks
        { k: 'crag' as const, mat: rock, n: 12, from: 2.6, to: 6, small: 1, large: 3, tight: false, cast: false, reach: 640, hard: true },
        { k: 'tall' as const, mat: stiff, n: 16, from: 2.6, to: 6, small: 0.8, large: 1.6, tight: false, cast: false, reach: 520 },
        { k: 'brush' as const, mat: soft, n: 60, from: 2.1, to: 5.6, small: 0.8, large: 2, tight: false, cast: false, reach: 330 },
      ],
      p = V(),
      m = new THREE.Matrix4(),
      turn = new THREE.Quaternion();
    for (const from of [...rows(0, g.long - 60, 260), ...rows(-1780, 0, 260)]) {
      if ((from > ROOF.s0 - 120 && from < ROOF.s1 - 40) || from > MOUTH.s0 - 30) continue;
      yield;
      for (const d of kinds) {
        const o = new THREE.InstancedMesh(far[d.k], d.mat, d.n);
        let k = 0;
        for (let i = 0; i < d.n; i++) {
          const s = from + rng() * 260,
            c = { ...g.at(s) },
            open = c.run > c.h,
            side = rng() < 0.5 ? -1 : 1,
            [u, v] = [rng(), rng()],
            a = side * c.w * (open ? d.from + (d.to - d.from) * u : 0.84 + 0.18 * u),
            size = d.small + (d.large - d.small) * (d.n > 60 && d.mat === rock ? v ** 4 : v ** 1.6) * (open ? 1 : 0.6);
          if ((!open && !d.tight) || (s > PIT0 && s < ROOF.s1 + 30) || s > MOUTH.s0 - 24) continue;
          g.place(s, a, g.main.bank(c, a) - 0.3, p);
          if (g.taken(p.x, p.z)) continue;
          if (Math.abs(a) > c.w + c.run) {
            if (!g.clear(p.x, p.z, 4)) continue; // over the edge into another part of the course
            p.y = Math.max(g.land(p.x, p.z), g.bed(p.x, p.z)) - 0.4;
          }
          if (this.sited(p.x, p.z, 'hard' in d ? 4 + size * 3 : 0)) {
            rng();
            rng();
            continue;
          }
          if ('hard' in d) {
            // one that is half inside a mesa would only make a corner to get caught in
            if (g.strewn(p.x, p.z).some(q => (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (q.r + size * 4) ** 2)) continue;
            g.rock({ x: p.x, z: p.z, r: size * 3.7, top: p.y + size * 5.6 });
            p.y -= size * 0.6; // set into the sand, or on a slope its lower side would stand clear of it
          }
          turn.setFromAxisAngle(V(0, 1), rng() * TAU);
          m.compose(p, turn, V(size, size * (0.8 + rng() * 0.4), size));
          o.setMatrixAt(k++, m);
        }
        if (!k) continue;
        o.count = k;
        o.computeBoundingSphere();
        o.receiveShadow = true;
        o.castShadow = d.cast;
        this.st.add(o, from, from + 260, d.reach);
        if (d.from < 2) this.sets.push({ o, near: near[d.k], far: far[d.k] }); // nobody gets near the ones out over the dunes
      }
    }
    // the open sand that lies over the course once the desert is free, which can be flown over from side to side
    const lone = [
      { k: 'stone' as const, mat: rock, n: 44, small: 0.5, large: 4, reach: 460 },
      { k: 'crag' as const, mat: rock, n: 9, small: 0.8, large: 3, cast: true, reach: 800, hard: true },
      { k: 'tall' as const, mat: stiff, n: 7, small: 0.8, large: 1.5, cast: true, reach: 640 },
      { k: 'lone' as const, mat: stiff, n: 5, small: 0.6, large: 1.2, cast: true, reach: 640 },
      { k: 'clump' as const, mat: stiff, n: 12, small: 0.7, large: 1.7, reach: 340 },
      { k: 'brush' as const, mat: soft, n: 70, small: 0.7, large: 1.9, reach: 300 },
    ];
    for (const from of rows(SEAM + 20, g.long + 500, 260)) {
      yield;
      for (const d of lone) {
        const o = new THREE.InstancedMesh(far[d.k], d.mat, d.n);
        let k = 0;
        for (let i = 0; i < d.n; i++) {
          const s = from + rng() * 260,
            [u, v, side] = [rng(), rng(), rng() < 0.5 ? -1 : 1],
            size = d.small + (d.large - d.small) * (d.k === 'stone' ? v ** 4 : v ** 1.6);
          if (s < g.long - 120) g.place(s, side * 430 * u ** 1.3, 0, p);
          else {
            // all round the den
            const t = rng() * TAU,
              e = SKYLIGHT.r + 60 + 360 * u;
            p.set(g.den.x + Math.cos(t) * e, 0, g.den.z + Math.sin(t) * e);
          }
          if (g.littered(p.x, p.z, d.k === 'crag' ? size * 4 : 1) || this.sited(p.x, p.z, 'hard' in d ? 4 + size * 3 : 0, 'free')) continue;
          p.y = g.wild(p.x, p.z) - 0.3;
          if ('hard' in d) {
            g.rock({ x: p.x, z: p.z, r: size * 3.7, top: p.y + size * 5.6 }, 'free');
            p.y -= size * 0.6;
          }
          turn.setFromAxisAngle(V(0, 1), rng() * TAU);
          m.compose(p, turn, V(size, size * (0.8 + rng() * 0.4), size));
          o.setMatrixAt(k++, m);
        }
        if (!k) continue;
        o.count = k;
        o.computeBoundingSphere();
        o.receiveShadow = true;
        o.castShadow = !!d.cast;
        this.st.add(o, Math.min(from, g.long), Math.min(from + 260, g.long), d.reach, 'free');
        this.sets.push({ o, near: near[d.k], far: far[d.k] });
      }
    }
  }
  /** Date palms and green grass, where there is still some water down below. */
  private palms() {
    const q = seeded(9),
      mats = palmMaterials(),
      geos = datePalm(q),
      fine = datePalm(seeded(9), true),
      m = new THREE.Matrix4(),
      p = V();
    for (const [s, k, n] of [
      [270, 1, 10],
      [350, -1, 8],
      [1590, 1, 9],
      [2930, -1, 12],
      [2980, 1, 7],
      [7480, 1, 12],
      [7600, -1, 9],
      [8560, 1, 8],
      [8590, -1, 8],
    ] as const) {
      const spots = Array.from({ length: n }, () => {
        // tried again while it would grow through what is built there
        for (let i = 0; i < 12; i++) {
          const at = s + (q() - 0.5) * (70 + i * 12),
            c0 = { ...this.g.at(at) },
            a = k * (c0.w + 6 + q() * (40 + i * 6));
          this.g.place(at, a, 0, p);
          p.y = this.g.ground(p.x, p.z, at) - 0.4;
          if (!this.sited(p.x, p.z, 2)) break;
        }
        return m.clone().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(1, 1, 1).multiplyScalar(0.95 + q() * 0.7));
      });
      geos.forEach((g, i) => {
        const o = new THREE.InstancedMesh(g, mats[i], n);
        spots.forEach((x, j) => o.setMatrixAt(j, x));
        o.computeBoundingSphere();
        o.castShadow = o.receiveShadow = true;
        this.st.add(o, s);
        this.sets.push({ o, near: fine[i], far: g });
      });
    }
  }
  /** Rope bridges between the canyon's walls, high over the race, with rags hung along them. */
  private bridges() {
    for (const [s, b0] of [
      [2010, 44],
      [2190, 50],
      [2580, 40],
      [6500, 48],
      [6630, 54],
      [6850, 46],
      [7100, 52],
      [7260, 40],
    ] as const) {
      const c = { ...this.g.at(s) },
        b = quarry(s),
        W = this.g.wide(c, b0) + 5,
        n = 22,
        y = (t: number) => b0 - 7 * (1 - (t * 2 - 1) ** 2),
        at = this.st.frame(s);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          tilt = Math.atan2(y((i + 1) / n) - y(i / n), (W * 2) / n);
        for (const f of [0.25, 0.75]) if ((i * 2 + (f > 0.5 ? 1 : 0)) % 13 !== 8) b.add(hewn(W / n - 0.22, 0.3, 4 + b.rng() * 0.6, 0.06, i + f), at.clone().multiply(M(-W + (W * 2 * (i + f)) / n, y((i + f) / n), (b.rng() - 0.5) * 0.3, 0, (b.rng() - 0.5) * 0.08, tilt)), i % 2 ? 0x8a5f38 : 0x744c28, { jitter: 0.1 });
        for (const z of [-2, 2]) {
          const p = (u: number, h: number) => V(-W + W * 2 * u, y(u) + h, z).applyMatrix4(at);
          for (const h of [2.6, 0.1]) rope(b, p(i / n, h), p((i + 1) / n, h), 0, h > 1 ? 0.13 : 0.1);
          if (i % 2) rope(b, p(t, 2.6), p(t + 0.004, 0.1), 0, 0.07);
        }
        if (i % 3 === 1) this.flags.push({ m: at.clone().multiply(M(-W + W * 2 * t, y(t) - 1.4, 2.2, 0, 0, 0, 0.5)), c: i % 4, gone: true });
      }
      this.st.wear(b.build(), 'wood', 0.1, s);
    }
  }
  /** Daylight that comes down through the cavern's roof. */
  private shafts() {
    const g = new GeoBatch(null, 0);
    g.lit = false;
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    for (const [s, a, r] of [
      [4080, -12, 9],
      [4150, 14, 7],
      [4360, -10, 8],
      [4600, 6, 7],
      [4780, 20, 13],
      [4840, -26, 15],
      [4900, 8, 11],
      [5110, -8, 8],
      [5340, 6, 7],
      [5480, -6, 8],
      [5620, 0, 10],
    ] as const) {
      const c = { ...this.g.at(s) },
        n = 14;
      for (let j = 0; j <= n; j++) {
        const t = (j / n) * TAU;
        for (const [b, w, lean] of [
          [c.h + 6, 0.5, 0],
          [0, 1.25, -14],
        ]) {
          const p = this.g.place(s + Math.sin(t) * r * w, a + lean + Math.cos(t) * r * w, b, V());
          pos.push(p.x, p.y, p.z);
          uv.push(j / n, b ? 1 : 0);
        }
        if (j) {
          const o = pos.length / 3;
          idx.push(o - 4, o - 3, o - 2, o - 2, o - 3, o - 1);
        }
      }
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    q.computeVertexNormals();
    this.st.add(
      new THREE.Mesh(
        q,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: TIME },
          vertexShader: 'varying vec2 vU; varying float vR, vD; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
          fragmentShader: `varying vec2 vU; varying float vR, vD; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 16., vU.y * 2. + uTime * .25)); gl_FragColor = vec4(vec3(1.2, .82, .46) * vR * vR * (.10 + .26 * vU.y) * (.5 + n) * smoothstep(6., 40., vD) * exp(-vD * .003), 1.); }`,
        }),
      ),
      ROOF.s0,
      5700,
    );
  }
  /** What the hidden way hides. */
  private hoard() {
    const L = this.g.ways[1];
    for (let s = 170; s < L.long - 130; s += 58)
      this.st.own(L, s, (b, at) => {
        const rng = seeded(s);
        for (const k of [-1, 1]) {
          // coins in drifts, with cups and jars and bars of gold half under them
          for (let i = 0; i < 3; i++) {
            const [x, z, r] = [k * (10 + rng() * 4), rng() * 14 - 7, 2 + rng() * 1.6];
            b.add(turned([[r, -0.6], [r * 0.86, 0.3], [r * 0.6, r * 0.34], [r * 0.3, r * 0.5], [0.2, r * 0.54]], 14, 0.08), at.clone().multiply(M(x, 0, z, 0, rng() * 3)), 0xffffff, GOLD);
            for (let j = 0; j < 9; j++) {
              const t = rng() * TAU,
                d = r * (0.5 + rng() * 0.8);
              b.add(cyl(0.32, 0.32, 0.1, 8), at.clone().multiply(M(x + Math.cos(t) * d, Math.max(0.1, r * 0.5 * (1 - d / r)) + 0.1, z + Math.sin(t) * d, rng() * 1.4, 0, rng() * 1.4)), 0xffffff, GOLD);
            }
            b.add(hewn(1.7, 0.5, 0.7, 0.12, i), at.clone().multiply(M(x + rng() - 0.5, r * 0.5, z, rng() * 0.6, rng() * 3, 0.3)), 0xffffff, GOLD);
          }
          b.add(turned([[0.3, -0.2], [0.7, 0], [1.2, 1.1], [1.1, 1.9], [0.5, 2.5], [0.5, 3], [0.75, 3.2], [0.6, 3.25]], 14), at.clone().multiply(M(k * 10, 0.1, 9, 0.1, 0, k * 0.2)), STONES[1], { jitter: 0.05 });
          b.add(turned([[0.5, 0], [0.5, 0.15], [0.14, 0.35], [0.14, 1], [0.7, 1.6], [0.8, 2.3], [0.7, 2.3]], 12), at.clone().multiply(M(k * 9.2, 0.1, 6.4)), 0xffffff, GOLD);
          obelisk(b, at.clone().multiply(M(k * 13, 0, -9, 0, 0, k * 0.08)), 11, rng);
        }
      });
  }

  /* ---------- what moves ---------- */
  private cloth() {
    const g = new THREE.PlaneGeometry(4, 7, 4, 8).translate(2.1, -3.5, 0),
      p = g.attributes.position,
      hues = [0x8c1f1c, 0x14646a, 0xc98a24, 0xcdb68c].map(c => new THREE.Color(c));
    // a swallow's tail
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -6.9) p.setY(i, -7 + 1.7 * (1 - Math.abs(p.getX(i) - 2.1) / 2));
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.6 });
    mat.onBeforeCompile = s => {
      s.uniforms.uTime = TIME;
      s.uniforms.uGale = this.gale;
      s.uniforms.uGust = GUST;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime, uGale, uGust; varying vec2 vQ;')
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = position; vQ = position.xy; float ph = instanceMatrix[3].x * .37 + instanceMatrix[3].z * .21, loose = (position.x * .16 - position.y * .13);
          transformed.z += (sin(uTime * 5.2 + position.x * 1.3 + position.y * .7 + ph) * .55 + sin(uTime * 3.1 + position.y * .9 + ph) * .6) * loose * (.8 + uGust + uGale); transformed.xz += sin(uTime * vec2(31., 37.) + ph) * uGale * .5;
          transformed.x += -position.y * (.12 + .3 * uGust) * (1. + .6 * sin(uTime * 2.3 + ph));`,
        );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vQ;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 q = vQ - vec2(2.1, -3.); float hem = max(step(1.72, abs(q.x)), step(2.72, q.y)), body = step(abs(q.x), .16) * step(abs(q.y), 1.5), wing = 0.;
          for (int i = 0; i < 2; i++) { vec2 w = vec2(abs(q.x) - .75, q.y - (i == 0 ? .75 : .1) - abs(q.x) * (i == 0 ? .25 : -.2)); wing = max(wing, step(w.x * w.x / .5 + w.y * w.y / .045, 1.)); }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .68, .25), max(hem, max(body, wing)) * step(.02, 1.));
          diffuseColor.rgb *= gl_FrontFacing ? 1. : .8;`,
        );
    };
    this.flags.sort((p, q) => +!!p.gone - +!!q.gone);
    this.left = this.flags.filter(q => !q.gone).length;
    const o = (this.hung = new THREE.InstancedMesh(g, mat, this.flags.length));
    this.flags.forEach(({ m, c }, i) => {
      o.setMatrixAt(i, m);
      o.setColorAt(i, hues[c]);
    });
    o.frustumCulled = false;
    this.st.add(o, -1e5, 1e5);
  }
  private flames() {
    const { size, a, y } = FLARES,
      // the two on the gateway are large, and burn on once the course is gone
      high = [-1, 1].map(k => this.st.frame(ENTRY.s).multiply(M(k * a, y, 0, 0, 0, 0, size * 1.7))),
      g = new THREE.ConeGeometry(1.7, 5.4, 9, 5, true).translate(0, 0.6, 0),
      mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: TIME },
          vertexShader: 'varying vec2 vU; uniform float uTime; varying float vP; void main(){ vU = uv; vP = instanceMatrix[3].z; vec3 p = position; p.x += sin(uTime * 7. + vP + uv.y * 4.) * .3 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.); }',
          fragmentShader: `varying vec2 vU; varying float vP; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 7. + vP, vU.y * 3. - uTime * 3.)); gl_FragColor = vec4(mix(vec3(2.6, 1.3, .3), vec3(2., .3, .05), vU.y) * smoothstep(vU.y * .9, vU.y * .9 + .35, n) * (1. - vU.y), 1.); }`,
        }),
      light = (all: readonly THREE.Matrix4[], from: number, to: number, when: When, look = mat) => {
        const o = new THREE.InstancedMesh(g, look, Math.max(1, all.length));
        all.forEach((m, i) => o.setMatrixAt(i, m));
        o.frustumCulled = false;
        this.st.add(o, from, to, undefined, when);
      };
    light(this.fires, 0, GATE, 'race');
    // against a bright sky added light is nothing, so these two cover what is behind them, and smoke stands over them
    const solid = mat.clone();
    solid.uniforms.uTime = TIME;
    solid.blending = THREE.NormalBlending;
    solid.fragmentShader = mat.fragmentShader.replace(/gl_FragColor = .*$/, 'float k = smoothstep(vU.y * .8, vU.y * .8 + .3, n + .1) * smoothstep(1., .8, vU.y); gl_FragColor = vec4(mix(vec3(3.4, 1.9, .5), vec3(1.9, .34, .04), smoothstep(.0, .75, vU.y + .25 - n * .4)), k); }');
    light(high, ENTRY.s, ENTRY.s, 'both', solid);
    for (const m of high) {
      const o = plume();
      o.position.setFromMatrixPosition(m).y += 6;
      o.renderOrder = 4;
      this.st.add(new THREE.Group().add(o), ENTRY.s, ENTRY.s, undefined, 'both');
    }
  }
  /** A tornado: a funnel inside another, that sways and widens as it goes up into the cloud, and the sand thrown up round its foot. */
  private whirl() {
    const n = 28,
      pos: number[] = [],
      uv: number[] = [],
      nor: number[] = [],
      idx: number[] = [],
      shell = (rows: number, kind: number, at: (t: number) => readonly [r: number, y: number]) => {
        for (let i = 0; i <= rows; i++) {
          const t = i / rows,
            [r, y] = at(t),
            [r1, y1] = at(t + 0.01),
            l = Math.hypot(r1 - r, y1 - y) || 1;
          for (let j = 0; j <= n; j++) {
            const c = Math.cos((j / n) * TAU),
              e = Math.sin((j / n) * TAU);
            pos.push(c * r, y, e * r);
            nor.push((c * (y1 - y)) / l, -(r1 - r) / l, (e * (y1 - y)) / l);
            uv.push(j / n + kind * 0.37, t + kind * 2);
            if (!i || !j) continue;
            const o = pos.length / 3 - 1;
            idx.push(o - n - 2, o - n - 1, o - 1, o - 1, o - n - 1, o);
          }
        }
      };
    shell(16, 0, t => [5 + 7 * Math.exp(-t * 16) + 46 * t ** 1.7, t * 165 - 4]);
    shell(9, 1, t => [3 + 30 * t ** 1.6, t * 165 - 4]);
    shell(4, 2, t => [7 + 26 * t, 17 * t ** 1.5 - 3]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const o = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: TIME, uPuff: { value: grain('puff') }, uStorm: STORM, uBlow: BLOW, uMurk: MURK },
        vertexShader: `varying vec2 vU; varying float vR, vD, vS; varying vec3 vN, vV; uniform float uTime;
          void main(){
            vU = uv; vec3 at = instanceMatrix[3].xyz; float big = length(instanceMatrix[1].xyz), ph = at.x * .013 + at.z * .017, h = max(0., position.y);
            vec3 p = position; p.xz += (vec2(sin(uTime * .5 + h * .021 + ph), cos(uTime * .41 + h * .026 + ph * 2.)) * 15. + vec2(.75, .66) * 13.) * smoothstep(0., 165., h);
            vec4 w = instanceMatrix * vec4(p, 1.);
            vS = ph; vN = normalize(mat3(instanceMatrix) * normal); vV = w.xyz - cameraPosition; vD = length(vV);
            vR = abs(dot(vN, vV)) / max(vD, 1e-3);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: `varying vec2 vU; varying float vR, vD, vS; varying vec3 vN, vV; uniform float uTime; uniform sampler2D uPuff; ${GL_SKY} ${GL_STORM}
          void main(){
            float kind = floor(vU.y * .5 + .001), t = vU.y - kind * 2., spin = uTime * (kind > .5 ? .62 : .42) + vS;
            // sand drawn out into long threads that wind up it, heaped into thicker rolls. The picture tiles, so it meets itself where the two sides join
            vec4 roll = texture2D(uPuff, vec2((vU.x + spin * .5 + t * .7) * 2., t * 2.6 - uTime * .16)), thread = texture2D(uPuff, vec2((vU.x + spin + t * 1.9) * 3., t * 1.1 - uTime * .30)), dust = texture2D(uPuff, vec2((vU.x + spin * 1.4 + t * 1.2) * 7., t * 9. - uTime * .9));
            float d = roll.b * .46 + thread.b * .30 + dust.b * .34, thick = vR + (d - .52) * .85;
            float a = smoothstep(.10, .52, thick) * (.55 + .45 * smoothstep(.25, .6, d));
            a *= kind > 1.5 ? smoothstep(1., .15, t + (.5 - dust.b) * .5) * .75 : smoothstep(1., .60, t + (.5 - roll.b) * .35);
            a *= smoothstep(8., 34., vD);
            vec3 dir = vV / vD, side = normalize(vN) , round1 = normalize(vec3(-side.z, 0., side.x));
            side = normalize(side - round1 * (roll.r - .5) * 1.5 - vec3(0., 1., 0.) * (roll.g - .5) * 1.5 - round1 * (dust.r - .5) * .7);
            float sun = dot(side, SUN_DIR) * .5 + .5;
            vec3 c = mix(vec3(.15, .078, .042), vec3(.92, .56, .27), clamp(sun * .85 + (d - .5) * 1.5 - .24, 0., 1.));
            float haze = 1. - exp(-vD * vD * 1.9e-6);
            if (uStorm.w + uBlow.z > .001) a *= stormAt(dir, vD, uTime).a;
            gl_FragColor = vec4(mix(c, sandBase(dir), haze * .8), a * (1. - .35 * haze));
          }`,
      }),
      DEVILS.length + this.far.length,
    );
    o.frustumCulled = false;
    o.renderOrder = 4;
    this.st.add(o, -1e5, 1e5);
    return o;
  }
  reset() {
    for (const d of this.devils) d.rest = 0;
  }
  update(dt: number, eye: THREE.Vector3) {
    this.hung.count = this.g.buried ? this.left : this.flags.length;
    for (const { o, near, far } of this.sets) if (o.visible) o.geometry = o.boundingSphere!.center.distanceTo(eye) - o.boundingSphere!.radius * 0.5 < 55 ? near : far;
    const t = TIME.value,
      seen: { x: number; y: number; z: number; size: number; d: number }[] = [],
      see = (x: number, y: number, z: number, size: number) => {
        const d = Math.hypot(x - eye.x, z - eye.z);
        if (d < 900) seen.push({ x, y, z, size, d });
      };
    this.twisters.visible = !this.calm;
    if (this.calm) return;
    this.devils.forEach((d, i) => {
      d.rest -= dt;
      d.a = d.mid + Math.sin(t * 0.55 + i * 2.1) * d.swing;
      this.g.place(d.s, d.a, 0, _p);
      see(_p.x, this.g.sandAt(d.s, d.a), _p.z, 1);
    });
    this.far.forEach((d, i) => see(d.x + Math.sin(t * 0.07 + i) * 60, d.y, d.z + Math.cos(t * 0.09 + i * 2) * 60, d.size));
    seen.sort((p, q) => q.d - p.d); // the furthest first, since each is seen through the ones in front
    seen.forEach((q, i) => this.twisters.setMatrixAt(i, _m.makeScale(q.size, q.size, q.size).setPosition(q.x, q.y, q.z)));
    this.twisters.count = seen.length;
    this.twisters.instanceMatrix.needsUpdate = true;
  }
}
/** Every `gap` metres from one place to another. */
const rows = (from: number, to: number, gap: number) => Array.from({ length: Math.ceil((to - from) / gap) }, (_, i) => from + i * gap);
const PIT0 = 3780;
const _p = V(),
  _m = new THREE.Matrix4();
