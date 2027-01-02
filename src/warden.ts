/* SKYHENGE GUARDIANS / warden.ts
   The Void Titan: a giant's crown, mask and armour with nobody inside but a dark full
   of stars, hands as big as ships, and a cloak torn out of the void. Its heart is the core. The fight crosses the whole map.
   anchors  it hangs over the altar, tied to four pylons in four corners of the world
   sky      cut loose, it flies the rim of the sky islands with its core open
   deep     it falls through the clouds into the canyon and feeds from three pylons there
   last     it climbs back over the altar and throws its wheel wide
   Everything it is about to do shows in its hands first: folded over the heart they mean it can't be hurt, open means shoot. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, len, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { beamMaterial } from './embers';
import { GL_NOISE, TIME, beamPathMaterial } from './textures';
import { carveGeometry } from './bake';
import { REGAL, patinaMaterial } from './patina';
import { Regard } from './regard';
import { EnergyShield } from './entities';
import { Exodus } from './exodus';
import { Hurls } from './hurl';
import { Tethers } from './tethers';

import { BONES, FINGERS, HORN, REGALIA, arc, bone, carving, claw, cloak, crown, gaze, gem, gemMaterial, hornCurl, jaw, mask, palm, plate, smoothed, lump, voidMaterial } from './titan';
import { carved, over } from './runes';
import { WHEEL } from './carvings';
import { GeoBatch, M, PropBatch, cyl, loft } from './world';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { AudioEngine } from './audio';
import type { Den } from './exodus';
import type { PlayerSkiff, SentinelSquad } from './entities';
import type { GameManager } from './main';
import type { Cue, TitanBeam, TitanCore, TitanNode, TitanPhase } from './types';

const _v1 = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _m1 = new THREE.Matrix4();
const oct = () => new THREE.OctahedronGeometry(1, 0);
type Spot = readonly [x: number, y: number, z: number];
/** Over the crater: where it rises, and where it makes its last stand. */
const ALTAR: Spot = [0, 72, -17];
/** Over the islands, before the fight: the middle of what it keeps watch on and how high it hangs there, above the highest you can fly. It keeps on
    the far side of the volcano from you, `off` from the middle and `aside` of the column of heat that would hide it, so that you see it when you
    look in, and drifts there at `pace`. `big` is how much bigger it is up there, or from so far below it would be a doll. */
const WATCH = { x: 0, y: 299, z: -60, off: 205, aside: 0.55, pace: 20, big: 1.9 };
/** Seconds between the things it throws down, with all the crystals still up and with one left. Before each it holds one up for `WIND` seconds. */
const THROWS = [10, 6.5] as const,
  WIND = 1.3;
/** West, north, east, and one down in the canyon. Each has a clear line to the altar, so its tether shows the way. */
const ANCHORS: readonly Spot[] = [
  [-177, 69, 29],
  [20, 102, -228],
  [176, 67, 12],
  [8, -75, 198],
];
/** The lap it flies round the outside of the sky islands. */
const CIRCUIT = { r: 240, y: 170, z: -60 };
/** The stretch of river it falls to, open to the sky. */
const PIT: Spot = [-225, -86, -168];
/** Core health, 0 to 1, at which the sky chase and the canyon fight end. */
const SKY_ENDS = 0.74,
  DEEP_ENDS = 0.48;
/** How fast it comes round, in radians a second: as a rule, and once it has had enough of you at its back. Each of its blows starts from in front
    of it, no further round than `aim`. */
const TURN = { slow: 0.4, whirl: 1.8, aim: 1.25 } as const,
  PATIENCE = 3.6;
/** In the sky it gives way to whoever comes nearer than this, by up to so much. */
const BERTH = { from: 58, full: 30, by: 24 } as const;
const FAN = [0, -0.9, 0.9, -0.35, 0.35]; // sideways spread of each orb in a volley
/** How big its head is, in its own units, where the chest is about ten across. */
const HEAD = 2.75;
/** How its hands are held. Written for the hand on its left (+x) and mirrored for the other: where the palm is, which way it
    is turned (x, then y, then z), and how far the fingers and thumb curl at each joint. */
interface Pose {
  readonly p: Spot;
  readonly r: Spot;
  readonly c: number;
  readonly t: number;
}
const POSES = {
  /** Open at its sides, slowly breathing: the heart is bare. */
  open: { p: [13, -2.4, 3.6], r: [-0.45, -0.45, -0.4], c: 0.36, t: 0.3 },
  /** Folded over the heart. */
  guard: { p: [2.9, -0.9, 6.4], r: [0.1, Math.PI, -0.85], c: 0.34, t: 0.3 },
  /** Either side of the heart, squeezing the light together. */
  gather: { p: [7.2, -0.6, 7], r: [0.35, -1.75, 0], c: 0.42, t: 0.4 },
  /** Thrown wide by a blow. */
  reel: { p: [16, 6.5, -3.5], r: [-0.7, 0.2, -1.05], c: 0.12, t: 0.1 },
  /** Lifted to call something down, then brought down with it. */
  raise: { p: [11, 15.5, 3.5], r: [-0.25, -0.2, -0.12], c: 0.18, t: 0.2 },
  slam: { p: [10.5, -8.5, 8], r: [1.45, 0, -0.1], c: 0.14, t: 0.2 },
  /** Climbing: reaching for the sky. */
  reach: { p: [7.5, 17, 1], r: [0.1, -0.2, 0.12], c: 0.5, t: 0.5 },
  /** Falling fists first. */
  dive: { p: [7.5, -11, 6], r: [2.5, -0.3, 0], c: 1.45, t: 1.1 },
  /** On the move round the sky: trailed behind like wings. */
  trail: { p: [14.5, 0.5, -1.5], r: [-0.7, -0.15, -0.95], c: 0.28, t: 0.25 },
  /** The last stand: high and clawed. */
  loom: { p: [15, 5.5, 5], r: [0.35, -0.5, -0.45], c: 0.62, t: 0.6 },
} satisfies Record<string, Pose>;
interface TitanHand {
  readonly side: number;
  readonly g: THREE.Object3D;
  /** Joints of the four fingers and then the thumb, each from the palm outward. */
  readonly joints: THREE.Object3D[][];
  readonly pos: THREE.Vector3;
  readonly rot: THREE.Quaternion;
  readonly curl: number[];
  readonly arm: Prop[];
}
const _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _q = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _s = new THREE.Vector3();
/** A column of light. */
interface Lance {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  t: number;
  state: 'idle' | 'warn' | 'fire' | 'fade';
}

export class VoidTitan {
  scene: THREE.Scene;
  world: WorldBuilder;
  fx: VFXPool;
  audio: AudioEngine;
  orbs: SentinelSquad;
  home: THREE.Vector3;
  size: number;
  phase: TitanPhase;
  aimV: THREE.Vector3;
  muzzle: THREE.Vector3;
  obs: THREE.MeshStandardMaterial;
  obsProp: THREE.MeshStandardMaterial;
  runeM: THREE.MeshBasicMaterial;
  root: THREE.Group;
  plates: { ring: THREE.Group; m: THREE.Matrix4; s: THREE.Vector3 }[];
  rings: { a: number[]; k: number; R: number; v: number[]; g: THREE.Group }[];
  torso: THREE.Mesh;
  head: THREE.Group;
  jaw: THREE.Mesh;
  /** The light behind the mask, and the dark inside the armour. */
  gazeM: THREE.MeshBasicMaterial;
  voidM!: THREE.ShaderMaterial;
  heartM: THREE.ShaderMaterial;
  heart: THREE.Mesh;
  shell: { m: Prop; side: number; row: number }[];
  pads: Prop[];
  hands: TitanHand[];
  robe: THREE.Mesh;
  /** What stays whole when it shatters: its head, then its hands. */
  private readonly whole: THREE.Object3D[];
  robeU: ReturnType<typeof cloak>['u'];
  /** The way it faces, how wide its jaw hangs, and how hard it is roaring. */
  private yaw = 0;
  private gape = 0;
  private howl = 0;
  private readonly gust = new THREE.Vector3();
  private readonly was = new THREE.Vector3();
  private flow = 0;
  shield: EnergyShield;
  nodes: TitanNode[];
  core: TitanCore;
  targets: (TitanNode | TitanCore)[];
  beams: TitanBeam[];
  /** All of it once it is beaten, on its way into the sealed rings (`dens`, which home.ts hands over). */
  readonly exodus: Exodus;
  dens: readonly Den[] = [];
  /** What it throws down before the fight, how long until the next, and how long since the last. */
  readonly hurls: Hurls;
  /** What ties the crystals of the islands to it up there. */
  readonly tethers: Tethers;
  private next = 0;
  private flung = 9;
  /** 1 while it hangs high over the islands and 0 where it fights, for how big it is. */
  private loom = 0;
  private readonly start = new THREE.Vector3();
  /** Cold light behind it up there, or its black armour would be lost against the dark. */
  private readonly halo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Not all of it is in yet. */
  get fleeing() {
    return this.phase === 'dying' && this.exodus.busy;
  }
  t = 0;
  stagger = 0;
  open = 0;
  fury = 0;
  /** The wheel thrown wide for the last stand, 0 to 1. */
  spread = 0;
  volley = 0;
  shotN = 0;
  shotT = 0;
  beamCd = 0;
  cue!: Cue | null;
  charge = 0;
  readonly lances: Lance[];
  private lanceT = 0;
  /** Bearing on the sky circuit, and what is left of a flight between places. */
  private lap = 0;
  /** Where it thinks you are, how fast it is turning now, and how far it has given way to you. */
  private readonly regard = new Regard([1.2, 3.4], 0.5);
  private spin = 0;
  private readonly room = new THREE.Vector3();
  private route: THREE.Vector3[] = [];
  private readonly drift = new THREE.Vector3();
  private below = false;

  constructor(
    scene: THREE.Scene,
    world: WorldBuilder,
    fx: VFXPool,
    audio: AudioEngine,
    orbs: SentinelSquad,
    bigShields: PropBatch,
    smallShields: PropBatch,
  ) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.audio = audio;
    this.orbs = orbs;
    this.home = new THREE.Vector3(...ALTAR);
    this.size = 2.1;
    this.phase = 'off';
    this.aimV = new THREE.Vector3();
    this.muzzle = new THREE.Vector3();
    const rng = seeded(4242);
    this.obs = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, null, 'mesh');
    this.obsProp = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, null, 'prop'); // same look for instanced parts, so neither kind forces shader re-checks
    this.runeM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.gazeM = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const runeProp = new THREE.MeshBasicMaterial();
    runeProp.color = this.runeM.color; // one colour drives both
    this.root = new THREE.Group();
    this.root.position.copy(this.home);
    this.root.scale.setScalar(this.size);
    scene.add(this.root);
    this.plates = [];
    const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow;
      parent.add(m);
      return m;
    };
    // the wheel behind its shoulders: a sunburst and a broken ring inside it, which swing out round it for the last stand
    this.rings = [
      { R: 14, v: [0.21, 0.34, 0.07] },
      { R: 9.6, v: [-0.34, -0.42, -0.16] },
    ].map((R, k) => {
      const g = new THREE.Group(),
        b = carving(4242 + k, 0.14),
        u = new GeoBatch(rng, 0.14),
        piece = (m: THREE.Matrix4, x: number, y: number, z: number) => this.plates.push({ ring: g, m, s: new THREE.Vector3(x, y, z) });
      this.root.add(g);
      if (!k) {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * TAU + 0.16;
          arc(b, R.R, 2.5, 0.75, a, a + 1.24, REGALIA.plate, { n: 12 });
          arc(b, R.R - 1.1, 0.5, 0.95, a + 0.1, a + 1.14, 0xffffff, { gold: 1, n: 12 });
          for (let q = 0; q < 5; q++) {
            const e = a + 0.3 + q * 0.16;
            for (const s of [0, 1]) carved(u, over(WHEEL[s ? i : 3 - i], 5)[s ? q : 4 - q], M(Math.cos(e) * (R.R + 0.35), Math.sin(e) * (R.R + 0.35), 0, 0, 0, e - Math.PI / 2).multiply(M(0, 0, 0, 0, s * Math.PI)).multiply(M(0, 0, 0.62, 0, 0, 0, 0.66, 0.66, 1)), 0xffffff, 0.3);
          }
          for (let q = 0; q < 3; q++) piece(M(Math.cos(a + 0.2 + q * 0.42) * R.R, Math.sin(a + 0.2 + q * 0.42) * R.R, 0, 0, 0, a + 0.2 + q * 0.42 - Math.PI / 2), 5.4, 2.4, 1.4);
        }
        // rays: a great blade in each gap, and three lesser ones along each crescent
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * TAU + 0.0,
            big = i % 4 === 0,
            L = big ? 8.5 : i % 2 ? 2.6 : 4.2,
            at = M(Math.cos(a) * (R.R + (big ? -2.4 : 1.5)), Math.sin(a) * (R.R + (big ? -2.4 : 1.5)), 0, 0, 0, a - Math.PI / 2);
          plate(b, big ? [[-0.5, 0], [0.5, 0], [0.95, 3.1], [0, L], [-0.95, 3.1]] : [[-0.42, 0], [0.42, 0], [0.5, 0.8], [0, L], [-0.5, 0.8]], at, { deep: 0.42, rim: big ? 0.26 : 0.16, colour: REGALIA.lit });
          plate(b, big ? [[-0.5, 0], [0.5, 0], [0.95, 3.1], [0, L], [-0.95, 3.1]] : [[-0.42, 0], [0.42, 0], [0.5, 0.8], [0, L], [-0.5, 0.8]], at.clone().multiply(M(0, 0, 0, 0, Math.PI)), { deep: 0.42, rim: big ? 0.26 : 0.16, colour: REGALIA.lit });
          if (big) {
            u.add(oct(), at.clone().multiply(M(0, 3.2, 0, 0, 0, 0, 0.26, 1.5, 0.72)), 0xffffff);
            piece(at.clone().multiply(M(0, 3, 0)), 1.8, 7.5, 0.9);
          }
        }
      } else {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * TAU + 0.9;
          arc(b, R.R, 1.3, 0.5, a, a + 1.75, 0xffffff, { gold: 1, n: 14 });
          for (let q = 0; q < 5; q++) {
            const e = a + 0.3 + q * 0.29;
            plate(b, [[-0.3, 0], [0.3, 0], [0, 1.5]], M(Math.cos(e) * (R.R - 0.4), Math.sin(e) * (R.R - 0.4), 0, 0, 0, e + Math.PI / 2), { deep: 0.3, rim: 0.1, colour: REGALIA.lit });
          }
          piece(M(Math.cos(a + 0.5) * R.R, Math.sin(a + 0.5) * R.R, 0, 0, 0, a + 0.5 - Math.PI / 2), 5, 1.2, 0.8);
          piece(M(Math.cos(a + 1.2) * R.R, Math.sin(a + 1.2) * R.R, 0, 0, 0, a + 1.2 - Math.PI / 2), 5, 1.2, 0.8);
        }
      }
      mesh(carveGeometry(b.build(), 0.3), this.obs, g);
      if (!k) mesh(u.build(), this.runeM, g, false);
      return { g, ...R, a: [0, 0, 0], k };
    });
    // the body: a hollow chest of ribs round the heart, a collar, and below the waist a hanging spire like an island's root
    {
      const b = carving(4250, 0.14),
        dark = new GeoBatch(rng, 0.14),
        u = new GeoBatch(rng, 0.14);
      // spine and back
      loft(
        dark,
        [
          { z: -15, w: 0.1, h: 0.1, y: 1.5 },
          { z: -10.5, w: 1.5, h: 1.1, y: 0.9 },
          { z: -6.4, w: 2.7, h: 1.7, y: 0.9 },
          { z: -4.4, w: 3.3, h: 1.7, y: 1.6 },
          { z: 0, w: 4.9, h: 1.5, y: 2.6 },
          { z: 3.4, w: 6.3, h: 1.7, y: 2.2 },
          { z: 5.4, w: 5.4, h: 2.2, y: 1.0 },
          { z: 6.6, w: 2.4, h: 1.7, y: 0.4 },
        ],
        14,
        c => c.setHex(0),
        M(0, 0, 0, -Math.PI / 2),
      );
      // ribs that close round the heart from behind
      for (const s of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const y = 3.1 - i * 1.95,
            w = 4.5 - i * 0.42;
          arc(b, w, 1.05, 0.55, s > 0 ? -2.2 : Math.PI + 0.35, s > 0 ? -0.35 : Math.PI + 2.2, i % 2 ? REGALIA.plate : 0xffffff, {
            gold: i % 2 ? 0 : 1,
            n: 9,
            taper: 0.8,
            mat: M(0, y, -0.1, Math.PI / 2 + 0.12, 0, 0, 1, 0.92, 1),
          });
        }
      // the floor and lintel of the chest
      plate(b, [[-3.4, 0], [3.4, 0], [4.6, 1.5], [2.2, 2.3], [0, 1.6], [-2.2, 2.3], [-4.6, 1.5]], M(0, 4.2, 2.4, 0.5), { deep: 0.7, rim: 0.34, colour: REGALIA.plate });
      plate(b, [[0, -5.4], [1.9, -1.9], [2.9, 0.5], [0, 1.2], [-2.9, 0.5], [-1.9, -1.9]], M(0, -5.4, 2.3, 0.18), { deep: 0.8, rim: 0.36, colour: REGALIA.plate });
      for (const s of [-1, 1]) {
        plate(b, [[-1.1, 0], [1.1, 0], [1.3, -2.4], [0, -6.6], [-1.2, -2.6]], M(s * 2.9, -4.6, 1.5, 0.16, s * 0.75, s * 0.12), { deep: 0.6, rim: 0.28 });
        plate(b, [[-1, 0], [1, 0], [1.1, -2], [0, -5], [-1.1, -2]], M(s * 3.9, -4, -0.6, 0, s * 1.5, s * 0.2), { deep: 0.6, rim: 0.26, colour: REGALIA.plate });
      }
      // a collar of gold spikes round the neck
      for (let i = 0; i < 9; i++) {
        const a = (i / 8 - 0.5) * 3.7 + Math.PI;
        plate(b, [[-0.75, 0], [0.75, 0], [0.5, 2.2], [0, 4.2 - Math.abs(i - 4) * 0.35], [-0.5, 2.2]], M(Math.sin(a) * 3.6, 4.8, Math.cos(a) * 2.5 - 0.6, -0.5, a), { deep: 0.4, rim: 0.24, colour: REGALIA.plate });
      }
      dark.add(lump(1.9, 3.2, 1.7), M(0, 6.6, 0), 0);
      this.voidM = voidMaterial();
      mesh(smoothed(dark), this.voidM, this.root);
      b.add(cyl(1.9, 1.9, 0.5, 7), M(0, 6.7, 0), 0xffffff, { gold: 1 });
      // its sign, cut into the belt and the hanging plates
      u.add(new THREE.TorusGeometry(0.8, 0.12, 4, 16), M(0, -5.6, 3.35, 0.18), 0xffffff);
      u.add(oct(), M(0, -5.6, 3.35, 0.18, 0, 0, 0.26, 0.55, 0.14), 0xffffff);
      u.add(oct(), M(0, -8.2, 2.85, 0.18, 0, 0, 0.16, 1.3, 0.12), 0xffffff);
      for (const s of [-1, 1]) u.add(oct(), M(s * 3.35, -7.1, 2.1, 0.16, s * 0.75, 0, 0.17, 1.4, 0.16), 0xffffff);
      this.torso = mesh(carveGeometry(b.build(), 0.3, 44), this.obs, this.root);
      mesh(u.build(), this.runeM, this.root, false);
    }
    for (let i = 0; i < 14; i++) this.plates.push({ ring: this.root, m: M(rand(-4, 4), rand(-9, 5), rand(-2, 3), rand(3), rand(3), rand(3)), s: new THREE.Vector3(rand(1.6, 3.6), rand(1.6, 3.6), rand(0.9, 1.6)) });
    // the head: a gold mask on dark stone under a crown of spires. The jaw is its own piece, so that it can roar
    this.head = new THREE.Group();
    this.root.add(this.head);
    {
      const b = carving(4260, 0.14),
        j = carving(4261, 0.14),
        u = new GeoBatch(rng, 0.14),
        m = M(0, 0, 0, 0, 0, 0, HEAD);
      const skull = new GeoBatch(rng, 0.14);
      skull.add(lump(1.08, 1.42, 0.98, 3), m.clone().multiply(M(0, 0.24, -0.34)), 0);
      mesh(smoothed(skull), this.voidM, this.head);
      b.add(cyl(1.13, 1.1, 0.26, 10), m.clone().multiply(M(0, 1.22, -0.36, -0.1, 0, 0, 1, 1, 0.92)), 0xffffff, { gold: 1 });
      mask(b, m, true);
      crown(b, m, 9, 3.1, 1.75);
      for (const s of [-1, 1]) {
        // cheek guards swept back like a helmet's wings
        plate(b, [[0, -1.1], [0.5, -0.5], [0.75, 1.1], [0.25, 2.1], [-0.3, 0.9], [-0.35, -0.5]], m.clone().multiply(M(s * 1.12, -0.1, -0.35, -0.2, s * 1.35, 0)), { deep: 0.16, rim: 0.09, colour: REGALIA.plate });
        plate(b, [[-0.2, -0.9], [0.35, -0.6], [0.3, 0.6], [-0.3, 0.8]], m.clone().multiply(M(s * 1.0, -0.6, 0.05, 0, s * 1.0, 0)), { deep: 0.14, rim: 0.08 });
      }
      jaw(j, m);
      gaze(u, m, true);
      mesh(carveGeometry(b.build(), 0.2, 44), this.obs, this.head);
      this.jaw = mesh(carveGeometry(j.build(), 0.2), this.obs, this.head);
      mesh(u.build(), this.gazeM, this.head, false);
    }
    // the heart is the greatest of the crystals, behind six doors that swing back like gates
    this.heartM = gemMaterial();
    this.heart = mesh(gem(1.32, 7, 9, 0), this.heartM, this.root, false);
    this.shell = [];
    {
      const doors = new PropBatch(scene, this.door(), patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7, side: THREE.DoubleSide }, REGAL, null, 'prop'), 6, { shadow: true });
      for (let i = 0; i < 6; i++) this.shell.push({ m: doors.add(this.root), side: i & 1 ? -1 : 1, row: i >> 1 });
    }
    // pauldrons, the stones of its arms, and two hands with every joint of every finger its own piece
    {
      const b = carving(4270, 0.14),
        two = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7, side: THREE.DoubleSide }, REGAL, null, 'prop');
      for (let i = 0; i < 3; i++) {
        const w = 3.9 - i * 0.55;
        plate(b, [[-w * 0.5, -1.6], [w * 0.5, -1.6], [w * 0.62, 0.8], [w * 0.2, 2.3], [-w * 0.2, 2.3], [-w * 0.62, 0.8]].map(([x, y]) => [x, y * 1.15] as const), M(2.2 + i * 0.75, 0.4 - i * 1.25, 0, 0, Math.PI / 2, 0).multiply(M(0, 0, 0, -0.75 + i * 0.32)), { deep: 0.9, rim: 0.4, colour: i % 2 ? REGALIA.stone : REGALIA.plate, bend: v => void (v.z -= v.x * v.x * 0.16) });
      }
      b.add(new THREE.DodecahedronGeometry(2.1, 0), M(0.6, -0.4, 0, 0.3, 0.2, 0, 1.1, 1, 1.1), REGALIA.stone, { jitter: 0.2 });
      for (const [x, z, h] of [[1.7, 0, 5.4], [2.7, 1.3, 3.2], [2.7, -1.3, 3.2]]) {
        b.add(new THREE.ConeGeometry(0.55, h, 4), M(x, 1.2 + h * 0.36, z, z * 0.18, 0, -0.36), 0xffffff, { gold: 1 });
        b.add(cyl(0.7, 0.85, 0.7, 6), M(x - 0.4, 1.0, z, z * 0.18, 0, -0.36), REGALIA.plate);
      }
      const pads = new PropBatch(scene, carveGeometry(b.build(), 0.25), two, 2, { shadow: true });
      this.pads = [-1, 1].map(() => pads.add(this.root));
      const stone = carving(4272, 0.14);
      // a band and two plates riding on the void of the arm
      stone.add(cyl(1.02, 1.06, 0.34, 9), M(0, 0.55, 0), 0xffffff, { gold: 1 });
      stone.add(cyl(0.96, 1.0, 0.24, 9), M(0, -0.7, 0), 0xffffff, { gold: 1 });
      plate(stone, [[-0.45, -0.9], [0.45, -0.9], [0.55, 0.3], [0, 1.2], [-0.55, 0.3]], M(0, -0.1, -0.72, 0, Math.PI), { deep: 0.25, rim: 0.1, colour: REGALIA.stone });
      plate(stone, [[-0.45, -0.9], [0.45, -0.9], [0.55, 0.3], [0, 1.2], [-0.55, 0.3]], M(0, -0.1, 0.72), { deep: 0.25, rim: 0.1, colour: REGALIA.plate });
      const flesh = new GeoBatch(rng, 0.14);
      flesh.add(lump(0.82, 1.9, 0.82), null, 0);
      const limbs = new PropBatch(scene, smoothed(flesh), voidMaterial(), 6),
        arms = new PropBatch(scene, carveGeometry(stone.build(), 0.2), this.obsProp, 6, { shadow: true }),
        pb = carving(4273, 0.14),
        ps = new GeoBatch(rng, 0.14),
        bb = carving(4274, 0.14),
        cb = carving(4275, 0.14);
      palm(pb, ps, M());
      bone(bb, M(), 0.42, 1);
      claw(cb, M(), 0.36, 1);
      const palms = new PropBatch(scene, carveGeometry(pb.build(), 0.2, 40), this.obsProp, 2, { shadow: true }),
        seals = new PropBatch(scene, ps.build(), runeProp, 2),
        bones = new PropBatch(scene, carveGeometry(bb.build(), 0.08), this.obsProp, 18, { shadow: true }),
        claws = new PropBatch(scene, carveGeometry(cb.build(), 0.08), this.obsProp, 10, { shadow: true });
      this.hands = [-1, 1].map((side): TitanHand => {
        const g = new THREE.Object3D(),
          joints: THREE.Object3D[][] = [];
        this.root.add(g);
        g.rotation.order = 'YXZ';
        palms.add(g);
        seals.add(g);
        const roots = [...FINGERS.map((f, i) => ({ x: f.x, y: f.y, z: 0, tilt: -(i - 1.5) * 0.1, bones: BONES.map(l => l * f.len) })), { x: -side * 1.35, y: -0.6, z: 0.15, tilt: side * 0.8, bones: [1.4, 1.15] }];
        for (const r of roots) {
          const chain: THREE.Object3D[] = [];
          let on: THREE.Object3D = g;
          r.bones.forEach((L, k) => {
            const j = new THREE.Object3D();
            on.add(j);
            if (k) j.position.y = r.bones[k - 1];
            else {
              j.position.set(r.x, r.y, r.z);
              j.rotation.z = r.tilt;
            }
            (k < r.bones.length - 1 ? bones : claws).add(j).scale.set(1.05 - k * 0.08, L, 1.05 - k * 0.08);
            chain.push(j);
            on = j;
          });
          joints.push(chain);
        }
        return {
          side,
          g,
          joints,
          pos: new THREE.Vector3(side * 12, 0, 3),
          rot: new THREE.Quaternion(),
          curl: [0.3, 0.3, 0.3, 0.3, 0.3],
          arm: [0, 1, 2].map(() => {
            const a = arms.add(this.root);
            limbs.add(a);
            return a;
          }),
        };
      });
    }
    this.whole = [this.head, ...this.hands.map(d => d.g)];
    // the cloak it tore out of the void
    const { mesh: robe, u: robeU } = cloak();
    this.robe = robe;
    this.robeU = robeU;
    scene.add(robe);
    this.shield = new EnergyShield(bigShields, [0.85, 0.16, 0.5], 12.4);
    this.shield.hide();
    // targets the player can lock: four pylons, then the core
    const pg = carving(4280, 0.14),
      cg = carving(4281, 0.14),
      pu = new GeoBatch(rng, 0.14);
    // an anchor is a crown of its own closed over a crystal: three horns above, three below. Cracked, they burst apart
    for (let i = 0; i < 6; i++) {
      const up = i < 3 ? 1 : -1,
        a = ((i % 3) / 3) * TAU + (up > 0 ? 0 : Math.PI / 3),
        turn = M(0, 0, 0, up > 0 ? 0 : Math.PI, a);
      plate(pg, HORN, turn.clone().multiply(M(0, 0.1, 0.95)), { deep: 0.3, rim: 0.15, colour: i % 2 ? REGALIA.stone : REGALIA.plate, bend: hornCurl });
      if (i % 5) plate(cg, HORN, turn.clone().multiply(M(0, 0.7, 1.75, 0.5, 0, (i % 2 ? 1 : -1) * 0.3)), { deep: 0.3, rim: 0.15, colour: i % 2 ? REGALIA.stone : REGALIA.plate, bend: hornCurl });
    }
    pg.add(new THREE.TorusGeometry(1.62, 0.2, 4, 12), M(0, 0, 0, Math.PI / 2), 0xffffff, { gold: 1 });
    pu.add(new THREE.TorusGeometry(2.05, 0.07, 4, 24), M(0, 0, 0, Math.PI / 2), 0xffffff);
    const pG = carveGeometry(pg.build(), 0.14),
      pU = pu.build(),
      pC = carveGeometry(cg.build(), 0.14),
      hG = gem(1.75, 6, 21, 0).scale(1.12, 1.12, 1.12),
      hM = gemMaterial();
    hM.uniforms.uTint.value.setRGB(3.2, 0.45, 1.35);
    const beamG = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    beamG.rotateX(Math.PI / 2);
    beamG.translate(0, 0, 0.5);
    const beamM = beamMaterial;
    const wholes = new PropBatch(scene, pG, this.obsProp, 4, { shadow: true }),
      splits = new PropBatch(scene, pC, this.obsProp, 4, { shadow: true }),
      hearts = new PropBatch(scene, hG, hM, 4),
      runes = new PropBatch(scene, pU, runeProp, 4);
    this.nodes = Array.from({ length: 4 }, (_, i): TitanNode => {
      const g = new THREE.Object3D(),
        whole = wholes.add(g),
        split = splits.add(g),
        heart = hearts.add(g);
      runes.add(g);
      const tm = beamM(),
        tether = new THREE.Mesh(beamG, tm);
      tether.frustumCulled = false;
      tether.renderOrder = 2;
      scene.add(tether);
      tm.uniforms.uHot.value = 0.55;
      return {
        kind: 'node',
        up: false,
        i,
        g,
        whole,
        split,
        heart,
        cracked: false,
        hold: 0,
        tether,
        tm,
        pos: new THREE.Vector3(),
        alive: false,
        sh: 0,
        hit: 0,
        r2: [34, 21],
        from: new THREE.Vector3(),
        cool: 0,
        shield: new EnergyShield(smallShields, [1.1, 0.2, 0.6], 6),
      };
    });
    this.core = { kind: 'core', pos: this.home, alive: false, hp: 0, sh: 0, hit: 0, r2: [120, 120], rad: 10.8 };
    this.targets = [...this.nodes, this.core];
    // sweeping beams: a scorch path is painted on the ground first, then the cylinder follows it
    const seg = 44;
    this.beams = Array.from({ length: 2 }, (): TitanBeam => {
      const bm = beamM(),
        beam = new THREE.Mesh(beamG, bm);
      beam.frustumCulled = false;
      beam.renderOrder = 2;
      scene.add(beam);
      const g = new THREE.BufferGeometry(),
        uv = [],
        id = [];
      for (let i = 0; i <= seg; i++) {
        uv.push(i / seg, 0, i / seg, 1);
        if (i < seg) id.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(id);
      const pm = beamPathMaterial();
      const path = new THREE.Mesh(g, pm);
      path.frustumCulled = false;
      path.renderOrder = 1;
      scene.add(path);
      return {
        beam,
        bm,
        path,
        pm,
        seg,
        state: 'idle',
        t: 0,
        a0: 0,
        a1: 0,
        R: 40,
        y: 0,
        tip: new THREE.Vector3(),
        way: 1,
        tickT: 0,
      };
    });
    // lances: columns of light that fall on marked spots, or burst up out of the lava
    this.lances = Array.from({ length: 5 }, (): Lance => {
      const mat = beamM(),
        mesh = new THREE.Mesh(beamG, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, mat, from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, state: 'idle' };
    });
    // the finale: every ring plate becomes a tumbling body from this pre-allocated pool
    const db = new GeoBatch(rng, 0.14);
    db.patina = true;
    for (const y of [0, Math.PI]) plate(db, [[-0.5, -0.3], [-0.2, -0.5], [0.34, -0.42], [0.5, 0.05], [0.28, 0.5], [-0.34, 0.42]], M(0, 0, 0, 0, y), { deep: 0.4, rim: 0.12, colour: 0xffffff });
    this.exodus = new Exodus(scene, fx, audio, carveGeometry(db.build(), 0.08), patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, null, 'prop'), this.plates.length, this.whole);
    this.hurls = new Hurls(scene, world, fx, audio);
    this.tethers = new Tethers(scene, fx, audio);
    this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), haloMaterial());
    this.halo.position.z = -8;
    this.halo.scale.setScalar(44);
    this.halo.renderOrder = 1;
    this.root.add(this.halo);
    this.reset();
  }
  /** One door of its chest, hinged at x = 0 and reaching out along +x. Six of them close over the heart. */
  private door() {
    const b = carving(4265, 0.14);
    plate(b, [[0, -0.95], [2.6, -1.05], [3.9, -0.3], [3.9, 0.55], [2.4, 1.0], [0, 0.95]], M(0, 0, 0), { deep: 0.45, rim: 0.24, colour: REGALIA.plate, bend: v => void (v.z += 0.9 - (v.x - 2.2) ** 2 * 0.16) });
    for (const x of [0.9, 1.8]) b.add(oct(), M(x, 0, 1.25, 0, 0, 0, 0.2, 0.46, 0.2), 0xffffff, { gold: 1 });
    b.add(cyl(0.42, 0.42, 1.7, 6), M(0, 0, 0.15), 0xffffff, { gold: 1 });
    return carveGeometry(b.build(), 0.2);
  }
  get active() {
    return this.phase !== 'off' && this.phase !== 'watch' && this.phase !== 'dying';
  }
  /** On its way from one place to another, and out of reach. */
  get moving() {
    return this.phase === 'climb' || this.phase === 'dive' || this.phase === 'rise';
  }
  get nodesLeft() {
    let n = 0;
    for (const c of this.nodes) if (c.up) n++;
    return n;
  }
  /** 0..1 for the HUD bar. */
  get health() {
    return clamp(this.core.hp / CFG.coreHP, 0, 1);
  }
  private hush() {
    if (this.cue) this.cue.stop();
    this.cue = null;
  }
  /** `tied`: what still ties it to the crystals stays, for the last one to be cut as it comes down. */
  reset(tied = false) {
    this.phase = 'off';
    if (!tied) this.tethers.reset();
    this.home.set(...ALTAR);
    this.drift.set(0, 0, 0);
    this.route = [];
    this.below = false;
    this.world.tear = 0;
    this.yaw = this.gape = this.howl = this.flow = this.loom = this.spin = 0;
    this.room.set(0, 0, 0);
    this.flung = 9;
    this.hurls.reset();
    this.gust.set(0, 0, 0);
    this.was.set(...ALTAR);
    this.robe.visible = false;
    this.robeU.uLoose.value = 0;
    this.exodus.end();
    for (const g of this.whole) {
      this.root.add(g);
      g.scale.setScalar(1);
      g.visible = true;
    }
    this.t = this.stagger = this.open = this.fury = this.spread = this.volley = 0;
    this.shotN = this.shotT = this.beamCd = this.lanceT = 0;
    this.hush();
    this.root.visible = false;
    this.grand = 1;
    this.root.scale.setScalar(this.size);
    this.dim(1);
    this.shield.hide();
    this.core.alive = false;
    this.core.hp = CFG.coreHP;
    this.core.hit = 0;
    for (const n of this.nodes) {
      n.alive = n.up = false;
      n.g.visible = n.tether.visible = false;
      n.shield.hide();
    }
    for (const b of this.beams) {
      b.state = 'idle';
      b.beam.visible = b.path.visible = false;
    }
    for (const l of this.lances) {
      l.state = 'idle';
      l.mesh.visible = false;
    }
    for (const r of this.rings) r.a[0] = r.a[1] = r.a[2] = 0;
    this.bearing = null;
  }
  /** It takes its place high over the islands. */
  watch() {
    this.reset();
    this.phase = 'watch';
    this.loom = 1;
    this.next = THROWS[0];
    this.home.set(WATCH.x + Math.sin(WATCH.aside) * WATCH.off, WATCH.y, WATCH.z - Math.cos(WATCH.aside) * WATCH.off); // as from the south, where you come from
    this.was.copy(this.home);
    this.root.visible = this.robe.visible = true;
  }
  /** It comes down from there to fight. */
  summon() {
    if (this.phase !== 'watch') this.watch();
    this.start.copy(this.home);
    this.reset(true);
    this.home.copy(this.start);
    this.was.copy(this.start);
    this.loom = 1;
    this.phase = 'arrive';
    this.root.visible = this.robe.visible = true;
    this.howl = 1;
    this.raise(4, CFG.nodeShield);
    this.audio.roar(true);
  }
  /** For the story before the first run: there it stands, so many times its size, and does nothing but what it is told to. `inn` is how far it
      has come together, `toward` what it faces, and `lit` how much of the light it gives back: next to nothing against the sun. `reset` ends it. */
  stand(dt: number, at: THREE.Vector3, size: number, inn: number, pose: keyof typeof POSES, toward: { readonly pos: THREE.Vector3 }, lit: number) {
    if (!this.root.visible) {
      this.was.copy(at);
      this.bearing = null;
      this.root.visible = this.robe.visible = true;
    }
    this.fury = 1;
    this.pick = pose;
    this.home.copy(at);
    this.grand = size;
    this.dim(lit);
    this.act(dt, toward, inn, false, false);
    this.pick = null;
  }
  /** How many times its size it is there. */
  private grand = 1;
  private dim(lit: number) {
    for (const m of [this.obs, this.obsProp]) {
      m.color.setScalar(lit);
      m.envMapIntensity = 1.7 * lit;
    }
  }
  private pick: keyof typeof POSES | null = null;
  /** Brings up its pylons around it. */
  private raise(count: number, shield: number) {
    for (const n of this.nodes) {
      if (n.i >= count) continue;
      n.up = true;
      n.sh = shield;
      n.hit = n.hold = 0;
      n.cool = 1.5 + n.i * 0.7;
      n.cracked = false;
      n.whole.visible = true;
      n.split.visible = false;
      n.heart.visible = true;
      n.heart.scale.setScalar(0.9);
      n.heart.rotation.set(0, 0, 0);
      n.g.visible = true;
    }
  }
  crackNode(n: TitanNode) {
    n.cracked = true;
    n.whole.visible = false;
    n.split.visible = true;
  }
  /** Returns true when that was the last one. */
  loseNode(n: TitanNode) {
    n.alive = n.up = false;
    n.g.visible = n.tether.visible = false;
    n.shield.hide();
    this.shield.hit(n.pos.x, n.pos.y, n.pos.z);
    this.fx.blast(n.pos.x, n.pos.y, n.pos.z, 0, 0);
    if (this.nodesLeft) return false;
    const h = this.home;
    this.shield.drop();
    this.fx.shock(h.x, h.y, h.z, 60, 0.9, 1.1, 0.4, 0.6, false);
    this.audio.shieldBreak();
    this.audio.roar(true);
    return true;
  }
  /** Moves the fight on. */
  private go(phase: TitanPhase, game: GameManager) {
    this.phase = phase;
    this.t = 0;
    this.stagger = 0;
    this.shotN = 0;
    this.volley = 2;
    this.lanceT = 2.4;
    this.beamCd = 1.6;
    this.hush();
    for (const b of this.beams) this.douse(b);
    this.core.alive = phase === 'sky' || phase === 'last';
    this.howl = 1.5;
    game.titanTurn(phase);
  }
  /** Damage to the core. Each phase ends at its own mark, so none can be skipped. Returns true when it dies. */
  harm(dmg: number) {
    const c = this.core,
      floor = this.phase === 'sky' ? SKY_ENDS : this.phase === 'deep' ? DEEP_ENDS : 0;
    c.hp = Math.max(floor * CFG.coreHP, c.hp - dmg * (this.stagger > 0 ? 2 : 1));
    c.hit = Math.max(c.hit, clamp(dmg * 0.25, 0.25, 1));
    return c.hp <= 0;
  }
  /** A returned orb landed: the rings stall and the core lies open to double damage. */
  stun() {
    const fresh = this.stagger <= 0;
    this.stagger = CFG.stagger;
    this.shotN = 0;
    this.volley = CFG.stagger + 0.9;
    this.hush();
    return fresh;
  }
  die() {
    this.phase = 'dying';
    this.t = 0;
    this.core.alive = false;
    this.hush();
    for (const l of this.lances) l.mesh.visible = false;
    for (const b of this.beams) {
      b.state = 'idle';
      b.beam.visible = b.path.visible = false;
    }
    for (const n of this.nodes) {
      n.alive = n.up = n.g.visible = n.tether.visible = false;
      n.shield.hide();
    }
    this.root.updateMatrixWorld(true);
    for (const g of this.whole) this.scene.attach(g);
    this.gazeM.color.setRGB(0.05, 0.03, 0.06);
    this.exodus.begin(this.home, this.plates.map(({ ring, m, s }) => new THREE.Matrix4().multiplyMatrices(ring.matrixWorld, m).scale(s)), this.dens);
    this.exodus.flare();
    this.root.visible = false;
    this.howl = 0;
  }

  update(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    if (this.phase === 'off') return;
    this.t += dt;
    const h = this.home,
      T = TIME.value;
    this.shield.update(dt);
    this.core.hit = damp(this.core.hit, 0, 9, dt);
    this.stagger = Math.max(0, this.stagger - dt);
    if (this.phase === 'dying') {
      // nothing is left to wear the armour: the cloak is torn off with the rest of the void
      this.exodus.update(dt);
      const l = clamp(this.t / 0.9, 0, 1);
      this.robeU.uLoose.value = l;
      this.robeU.uFlow.value += dt * 5;
      if (l >= 1) this.robe.visible = false;
      if (!this.exodus.on) this.reset();
      return;
    }
    this.hurls.update(dt, skiff, game, live);
    if (this.phase === 'watch') return this.keepWatch(dt, skiff, game, live);
    // arrival: it falls on the altar out of the sky
    const inn = this.phase === 'arrive' ? clamp(this.t / 3.2, 0, 1) : 1;
    if (this.phase === 'arrive') {
      const k = smooth(0, 1, inn);
      h.lerpVectors(this.start, _v1.set(...ALTAR), k);
      this.loom = 1 - k;
    }
    if (this.phase === 'arrive' && this.t >= 3.3) {
      this.shield.raise();
      for (const n of this.nodes) n.from.copy(n.pos);
      this.fx.shock(h.x, h.y - 20, h.z, 90, 1.4, 1.3, 0.35, 0.75);
      this.audio.boom(h.x, h.z);
      game.rig.shake(0.7);
      this.go('anchors', game);
    }
    this.travel(dt, skiff, game);
    const over = this.core.alive || this.moving,
      last = this.phase === 'last',
      want = this.stagger > 0 ? 0.08 : last ? 2.2 : over ? 3 : 1;
    this.spread = damp(this.spread, last ? 1 : 0, 1.4, dt);
    this.fury = damp(this.fury, want, this.stagger > 0 ? 7 : 2.2, dt);
    this.open = damp(this.open, over ? (this.stagger > 0 ? 1.7 : 1) : 0, 5, dt);
    this.act(dt, skiff, inn, over, last);
    if (this.phase === 'arrive') this.tethers.update(dt, game.crystals, this.root, false);
    this.shield.mesh.position.copy(h);
    this.shield.power = 0.8;
    // pylons: anchored far across the map at first, then close about it in the canyon
    const far = this.phase === 'anchors' || this.phase === 'arrive';
    for (const n of this.nodes) {
      n.shield.update(dt);
      if (!n.up) continue;
      const a = T * 0.34 + (n.i * TAU) / (far ? 4 : 3);
      if (this.phase === 'anchors') {
        const k = smooth(0, 1, clamp((this.t - n.i * 0.25) / 2.4, 0, 1)),
          [x, y, z] = ANCHORS[n.i];
        n.pos.set(
          lerp(n.from.x, x, k),
          lerp(n.from.y, y, k) + Math.sin(k * Math.PI) * 26 + Math.sin(T * 1.1 + n.i * 1.7) * 1.6 * k,
          lerp(n.from.z, z, k),
        );
        if (k >= 1 && !n.alive) {
          n.alive = true;
          n.shield.raise();
          this.fx.shock(n.pos.x, n.pos.y, n.pos.z, 34, 0.8, 1.6, 0.4, 0.9, false);
          this.audio.boom(n.pos.x, n.pos.z);
        }
        if (n.alive && live) this.snipe(n, dt, skiff);
      } else {
        n.pos.set(
          h.x + Math.cos(a) * 34,
          h.y + 4 + Math.sin(T * 1.1 + n.i * 2.1) * 9 + (1 - smooth(0.4, 1, inn)) * 60,
          h.z + Math.sin(a) * 34,
        );
        if (this.phase === 'deep' && !n.alive) {
          n.alive = true;
          n.shield.raise();
        }
      }
      n.hit = damp(n.hit, 0, 10, dt);
      n.hold = Math.max(0, n.hold - dt);
      if (n.cracked) {
        n.heart.rotation.y += dt * 11;
        n.heart.rotation.x += dt * 4;
        n.heart.scale.setScalar(1 + Math.sin(T * 22) * 0.14);
      }
      n.g.position.copy(n.pos);
      n.g.rotation.y = T * 1.3;
      n.g.scale.setScalar(1.75 + n.hit * 0.2);
      n.shield.mesh.position.copy(n.pos);
      n.tether.visible = this.phase !== 'arrive';
      this.point(n.tether, n.tm, n.pos, h, (this.phase === 'anchors' ? 1 : 0.35) + n.hit * 0.6, 12);
      n.tm.uniforms.uA.value = 0.5 + n.hit;
    }
    // sweeping beams, wherever it stands still
    const planted = this.phase === 'anchors' || last || (this.phase === 'deep' && !this.core.alive);
    if (planted && live && this.stagger <= 0) {
      if (this.beamCd > dt || this.faces) this.beamCd -= dt;
      const p = skiff.pos,
        same = p.y < CFG.seaY === h.y < CFG.seaY;
      if (this.beamCd <= 0 && same && this.t > 2) {
        const two = last ? this.core.hp < CFG.coreHP * 0.24 : this.nodesLeft <= 2;
        this.sweep(this.beams[0], skiff, 0);
        if (two) this.sweep(this.beams[1], skiff, 1);
        this.beamCd = CFG.beamWarn + CFG.beamFire + (last ? 3.4 : 2.2);
      }
    }
    for (const b of this.beams) this.burn(b, dt, skiff, game, live);
    // lances, once it is on the move
    if (live && !skiff.dead && this.stagger <= 0 && (this.phase === 'sky' || this.phase === 'deep' || last)) {
      this.lanceT -= dt;
      if (this.lanceT <= 0) {
        this.lanceT = this.phase === 'deep' ? 4.2 : 5;
        this.rain(skiff, this.phase === 'sky' ? 3 : last ? 4 : 5);
      }
    }
    for (const l of this.lances) this.fall(l, dt, skiff, game, live);
    // plasma volleys
    this.charge = 0;
    if (this.core.alive && live && !skiff.dead && this.stagger <= 0 && (this.shotN > 0 || h.distanceTo(skiff.pos) < 190)) {
      // it doesn't begin one at a ship it can't see, or that is behind it
      if (this.shotN || this.cue || this.volley - dt > 0.95 || (this.faces && this.world.spots(h, skiff.pos))) this.volley -= dt;
      if (this.volley <= 0.95 && this.shotN === 0 && !this.cue) {
        this.cue = this.audio.charge(0.2, 0, 0.95, true);
      }
      if (this.shotN === 0) this.charge = clamp(1 - this.volley / 0.95, 0, 1);
      if (this.charge > 0 && Math.random() < dt * 70) {
        const a = rand(TAU),
          u = rand(-1, 1);
        this.fx.spark(
          h.x + Math.cos(a) * 15,
          h.y + u * 8,
          h.z + Math.sin(a) * 15,
          -Math.cos(a) * 34,
          -u * 30,
          -Math.sin(a) * 34,
          0.26,
          0.14,
          4,
          1.3,
          0.4,
          0,
          0,
        );
      }
      if (this.volley <= 0) {
        this.shotT -= dt;
        if (this.shotT <= 0) {
          this.shoot(skiff);
          this.shotT = 0.21;
          if (++this.shotN >= (last ? 5 : 4)) {
            this.shotN = 0;
            this.shotT = 0;
            this.volley = last ? 3 : 2.5;
            this.cue = null;
          }
        }
      }
    }
  }
  /** High over the islands, out of reach: it keeps its face to you, and every so often throws something down. */
  private keepWatch(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    const h = this.home,
      p = skiff.pos,
      a = Math.atan2(WATCH.z - p.z, WATCH.x - p.x) + WATCH.aside;
    _v1.set(WATCH.x + Math.cos(a) * WATCH.off, WATCH.y + Math.sin(this.t * 0.4) * 5, WATCH.z + Math.sin(a) * WATCH.off).sub(h);
    this.drift.lerp(_v1.multiplyScalar(0.5).clampLength(0, WATCH.pace), 1 - Math.exp(-0.8 * dt));
    h.addScaledVector(this.drift, dt);
    this.flung += dt;
    const open = live && !skiff.dead && p.y > CFG.seaY + 6;
    if (open || this.next < WIND) this.next -= dt; // one that is held up is thrown, or there would be no telling
    if (this.next < WIND && !open) {
      this.next = WIND + 1;
      this.hurls.drop();
    }
    this.charge = clamp(1 - this.next / WIND, 0, 1);
    this.act(dt, skiff, 1, false, false);
    if (this.tethers.update(dt, game.crystals, this.root, true)) this.howl = 0.7; // it feels that
    if (this.next >= WIND) return;
    if (this.next + dt >= WIND) this.audio.lift(WIND);
    this.hands[0].g.getWorldPosition(_v2).addScaledVector(_v1.set(0, 1, 0), 9);
    this.hurls.hold(_v2, this.charge);
    if (this.next > 0) return;
    this.hurls.cast(skiff);
    this.flung = 0;
    const left = game.crystals.left;
    this.next = lerp(THROWS[1], THROWS[0], clamp((left - 1) / 5, 0, 1)) + rand(-0.8, 0.8);
  }
  /** Moves its body. Of what is worked out here only the way it faces matters to the fight: it strikes at nobody behind it (`faces`). */
  private act(dt: number, skiff: Pick<PlayerSkiff, 'pos'>, inn: number, over: boolean, last: boolean) {
    const h = this.home,
      T = TIME.value,
      dazed = this.stagger > 0;
    // far off it keeps its face to you. In the fight it looks now and then where you have got to, and comes round to there with all its weight
    const fights = this.active && this.phase !== 'arrive';
    if (this.bearing === null) this.regard.set((this.yaw = Math.atan2(skiff.pos.x - h.x, skiff.pos.z - h.z)));
    this.bearing = Math.atan2(skiff.pos.x - h.x, skiff.pos.z - h.z);
    if (fights) {
      const to = wrapAngle(this.regard.look(dt, this.bearing, this.yaw) - this.yaw),
        most = dazed ? 0.12 : this.regard.lost > PATIENCE ? TURN.whirl : TURN.slow;
      this.spin = damp(this.spin, clamp(to * 2.2, -most, most), dazed ? 6 : 3, dt);
      this.yaw += this.spin * dt;
    } else {
      this.yaw += clamp(wrapAngle(this.bearing - this.yaw), -1.5 * dt, 1.5 * dt);
      this.regard.set(this.yaw);
      this.spin = 0;
    }
    const away = Math.hypot(skiff.pos.x - h.x, skiff.pos.z - h.z),
      nod = clamp(Math.atan2(h.y - skiff.pos.y, away + 14), -0.5, 0.5);
    // how it is moving, in its own frame, for the lean of the body and the pull on the cloak
    _w.copy(h).sub(this.was).multiplyScalar(1 / Math.max(dt, 1e-3));
    this.was.copy(h);
    if (_w.lengthSq() > 200 * 200) _w.set(0, 0, 0); // moved there, not flown
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      vx = _w.x * c - _w.z * s,
      vz = _w.x * s + _w.z * c;
    this.gust.x = damp(this.gust.x, clamp(-vx * 0.2 + this.spin * 6, -11, 11), 1.8, dt);
    this.gust.y = damp(this.gust.y, clamp(-_w.y * 0.24, -9, 17), 1.8, dt);
    this.gust.z = damp(this.gust.z, clamp(-vz * 0.2, -11, 5) - 1.5, 1.8, dt);
    this.howl = Math.max(0, this.howl - dt * 0.8);
    const roar = smooth(0, 0.35, this.howl);
    this.root.position.set(
      h.x + (dazed ? Math.sin(T * 41) * 0.22 * this.stagger : 0),
      h.y + Math.sin(T * 0.8) * 0.5,
      h.z,
    );
    this.root.scale.setScalar(this.size * this.grand * (1 + this.loom * WATCH.big));
    this.halo.visible = this.loom > 0.01;
    this.halo.material.uniforms.uK.value = this.loom;
    this.root.rotation.set(nod * 0.55 - this.gust.z * 0.012 - (dazed ? 0.18 : 0) - roar * 0.12, this.yaw, this.gust.x * 0.022, 'YXZ');
    // the head finds you first, and is thrown back by a blow or a roar
    const look = clamp(wrapAngle(this.bearing - this.yaw), -0.7, 0.7);
    this.head.position.set(0, 9.6 + Math.sin(T * 0.8 - 0.5) * 0.14, 1.1);
    this.head.rotation.set(
      damp(this.head.rotation.x, dazed ? -0.5 : nod * 0.5 - roar * 0.42 + this.charge * 0.16, 5, dt),
      damp(this.head.rotation.y, look, 5, dt),
      dazed ? Math.sin(T * 9) * 0.1 : Math.sin(T * 0.5) * 0.04,
    );
    this.gape = damp(this.gape, Math.max(roar, this.charge * 0.7, dazed ? 0.5 : 0), 9, dt);
    this.jaw.rotation.x = this.gape * 0.42;
    this.jaw.position.y = 0.12 - this.gape;
    // the wheel: upright behind its shoulders, until the last stand swings it out wide enough to fly through
    for (const r of this.rings) {
      r.a[2] += r.v[2] * this.fury * dt;
      for (let i = 0; i < 2; i++) r.a[i] += r.v[i] * this.fury * dt;
      // it swings, but never right round: it must not come between you and the heart
      const sway = 0.05 + 0.5 * this.spread;
      r.g.rotation.set(Math.sin(r.a[0] * 1.6 + r.k) * sway, Math.sin(r.a[1] * 1.3 + r.k * 2) * sway, r.a[2]);
      r.g.scale.setScalar(1 + this.spread * [0.62, 0.45][r.k]);
      r.g.position.set(0, 4.5 * (1 - this.spread), (-4.6 - r.k * 0.5) * (1 - this.spread));
    }
    // the heart and the doors over it
    const beat = 0.5 + 0.5 * Math.sin(T * (over ? 9 : 3)),
      ch = this.charge,
      k = ((over ? 0.95 : 0.6) + beat * 0.2 + ch * 0.8 + this.core.hit * 1.2 + (dazed ? 0.5 : 0)) * (1 - 0.7 * this.loom); // nothing to shoot at up there
    this.heartM.uniforms.uTint.value.setRGB(2.3 * k, (dazed ? 0.8 : 0.28 + ch * 0.5) * k, 0.95 * k);
    this.heart.scale.setScalar((0.9 + beat * 0.06 + ch * 0.24 + this.open * 0.1) * 2.35);
    this.heart.position.z = 0.9;
    this.heart.rotation.y += dt * 1.4 * this.fury;
    for (const p of this.shell) {
      const swing = clamp(this.open, 0, 1.7) * (1.55 + p.row * 0.1) + this.core.hit * 0.12;
      p.m.position.set(p.side * 4.35, 2.1 - p.row * 2.15, 1.9);
      p.m.rotation.set(0, p.side * swing, 0);
      p.m.scale.set(-p.side, 1, 1);
    }
    const ru = 1.0 + Math.sin(T * 2.2) * 0.25 + this.core.hit;
    this.runeM.color.setRGB(2.3 * ru, (dazed ? 1.2 : 0.28) * ru, 0.95 * ru);
    this.voidM.uniforms.uFlare.value = this.core.hit + ch + (dazed ? 0.8 : 0);
    const ey = (dazed ? 0.35 + 0.65 * Math.abs(Math.sin(T * 23)) : 0.8 + Math.sin(T * 1.3) * 0.1) * (1 + (roar + ch) * 0.6);
    this.gazeM.color.setRGB(1.0 * ey, 0.78 * ey, 1.75 * ey); // cold, so that the only pink on it is where to shoot
    this.pose(dt, inn, over, last, dazed, roar);
    // the cloak hangs from its shoulders and streams from the way it is going
    this.root.updateMatrixWorld(true);
    this.robe.position.copy(this.root.position);
    this.robe.quaternion.copy(this.root.quaternion);
    this.robe.scale.copy(this.root.scale);
    this.flow += dt * (1 + this.gust.length() * 0.16);
    this.robeU.uFlow.value = this.flow;
    this.robeU.uHurt.value = this.core.hit + (dazed ? 0.4 : 0);
    (this.robeU.uWind.value as THREE.Vector3).copy(this.gust);
  }
  /** Chooses how the hands are held, and carries every joint toward it. */
  private pose(dt: number, inn: number, over: boolean, last: boolean, dazed: boolean, roar: number) {
    const T = TIME.value,
      b = this.beams[0],
      calling = this.lances.some(l => l.state === 'warn'),
      falling = this.lances.some(l => l.state === 'fire');
    for (const [i, hd] of this.hands.entries()) {
      const s = hd.side,
        pointing = b.state === 'warn' || b.state === 'fire' ? (b.way > 0 ? s > 0 : s < 0) : this.beams[1].state === 'fire' || this.beams[1].state === 'warn';
      let P: Pose = last ? POSES.loom : over ? POSES.open : POSES.guard,
        rate = 4.5;
      if (this.pick) ((P = POSES[this.pick]), (rate = this.pick === 'slam' ? 13 : 4));
      else if (this.phase === 'arrive') P = inn < 0.7 ? POSES.dive : inn < 0.97 ? POSES.slam : POSES.guard;
      else if (this.phase === 'watch') ((P = i ? POSES.open : this.flung < 0.6 ? POSES.slam : this.charge > 0 ? POSES.raise : POSES.open), (rate = this.flung < 0.6 ? 14 : 4.5));
      else if (this.phase === 'climb' || this.phase === 'rise') P = POSES.reach;
      else if (this.phase === 'dive') P = this.route.length ? POSES.dive : POSES.trail;
      else if (dazed) ((P = POSES.reel), (rate = 11));
      else if (falling) ((P = POSES.slam), (rate = 13));
      else if (calling) P = POSES.raise;
      else if (this.charge > 0 || this.shotN > 0) ((P = POSES.gather), (rate = 7));
      else if (roar > 0.5) P = POSES.reel;
      else if (this.phase === 'sky') P = POSES.open;
      _p.set(P.p[0] * s, P.p[1], P.p[2]);
      _q.setFromEuler(_e.set(P.r[0], P.r[1] * s, P.r[2] * s));
      let curl: number = P.c,
        point = false;
      if (P === POSES.guard) {
        _p.z += i * 1.3; // one folded over the other
        _p.y += i * 1.1;
      }
      if (pointing && !dazed && P !== POSES.reach && P !== POSES.dive) {
        // it points along the beam, one finger out, and follows it round
        _w.copy(b.tip).sub(this.root.position).applyQuaternion(_q.copy(this.root.quaternion).invert()).normalize();
        _p.set(s * 6.4, 0.6, 2).addScaledVector(_w, 9);
        _u.set(0, -1, 0).addScaledVector(_w, _w.y).normalize();
        _s.crossVectors(_w, _u);
        _q.setFromRotationMatrix(_m1.makeBasis(_s, _w, _u));
        rate = 8;
        point = true;
      }
      const f = 1 - Math.exp(-rate * dt),
        shake = this.charge * 0.16;
      _p.x += Math.sin(T * 0.9 + i * 2.1) * 0.35 + Math.sin(T * 47 + i) * shake;
      _p.y += Math.sin(T * 1.15 + i * 1.3) * 0.5 + Math.cos(T * 53 + i) * shake;
      if (this.shotT > 0.12) _p.z += 2.4; // shoves each shot out
      hd.pos.lerp(_p, f);
      hd.rot.slerp(_q, f);
      hd.g.position.copy(hd.pos);
      hd.g.quaternion.copy(hd.rot);
      hd.g.scale.setScalar(1.3);
      for (let n = 0; n < 5; n++) {
        curl = n === 4 ? P.t : P.c;
        if (point) curl = n === (s > 0 ? 1 : 2) ? 0.04 : n === 4 ? 0.7 : 1.25;
        hd.curl[n] = lerp(hd.curl[n], curl + Math.sin(T * 1.4 + n * 0.7 + i) * 0.05, f);
        hd.joints[n].forEach((j, q) => (j.rotation.x = hd.curl[n] * (n === 4 ? 0.7 : [0.8, 1, 0.75][q])));
      }
      // the arm: three stones strung from the shoulder to the wrist, the middle one hanging like an elbow
      _s.set(s * 9.2, 3.4, -0.4);
      _w.set(0, -3.4, 0).applyQuaternion(hd.rot).multiplyScalar(1.3).add(hd.pos);
      for (const [n, a] of hd.arm.entries()) {
        const u = [0.22, 0.54, 0.86][n];
        a.position.lerpVectors(_s, _w, u);
        a.position.y -= [0.5, 1.5, 0.6][n];
        a.position.x += s * [0.5, 1.2, 0.4][n];
        _u.copy(_w).sub(_s).normalize();
        a.quaternion.setFromUnitVectors(_v2.set(0, 1, 0), _u);
        a.scale.setScalar([1.75, 1.55, 1.35][n]);
      }
      const pad = this.pads[i],
        lift = clamp((hd.pos.y - 2) * 0.03, -0.25, 0.42);
      pad.position.set(s * 6.3, 4 + lift * 3, -0.2);
      pad.rotation.set(0, 0, s * (lift - roar * 0.1));
      pad.scale.set(s, 1, 1);
    }
  }
  private bearing: number | null = null;
  /** You are in front of it, near enough for it to strike at. */
  private get faces() {
    return this.bearing === null || Math.abs(wrapAngle(this.bearing - this.yaw)) < TURN.aim;
  }
  /** First orb of a volley is dead-on; the rest fan around it so running wide is punished and rolling is rewarded. */
  shoot(skiff: PlayerSkiff) {
    const h = this.home,
      off = FAN[this.shotN],
      a = this.orbs.intercept(h, skiff, 0, this.aimV),
      dx = a.x - h.x,
      dz = a.z - h.z,
      L = len(dx, dz) || 1;
    this.muzzle.set(h.x + (dx / L) * 10, h.y, h.z + (dz / L) * 10);
    this.orbs.intercept(this.muzzle, skiff, 0, a);
    a.x += (-dz / L) * off * 9;
    a.z += (dx / L) * off * 9;
    this.orbs.launch(this.muzzle, a, this.core, undefined, 'disc');
    this.audio.toll();
    this.fx.flash(this.muzzle.x, this.muzzle.y, this.muzzle.z, 7, 0.14, 1.7, 0.9, 4.2);
  }
  /** An anchor defends itself, one slow shot at a time. */
  private snipe(n: TitanNode, dt: number, skiff: PlayerSkiff) {
    if (skiff.dead) return;
    n.cool -= dt;
    if (n.cool > 0) return;
    n.cool = 0.5;
    if (n.pos.distanceTo(skiff.pos) > 105 || !this.world.spots(n.pos, skiff.pos)) return;
    n.cool = 3.6;
    this.orbs.intercept(n.pos, skiff, 0, this.aimV);
    this.orbs.launch(n.pos, this.aimV, n, 11, 'shard').v.multiplyScalar(0.8);
    this.audio.splinter(n.pos.x, n.pos.z);
    this.fx.flash(n.pos.x, n.pos.y, n.pos.z, 9, 0.16, 3.5, 2.5, 0.6);
  }
  /** Circles the whole map, dives through the clouds to the canyon, and climbs back to the altar. */
  private travel(dt: number, skiff: PlayerSkiff, game: GameManager) {
    const h = this.home,
      v = this.drift;
    if (this.phase === 'anchors' && !this.nodesLeft) {
      this.go('climb', game);
      this.route = [new THREE.Vector3(0, CIRCUIT.y, ALTAR[2]), new THREE.Vector3(0, CIRCUIT.y, CIRCUIT.z + CIRCUIT.r)];
    } else if (this.phase === 'sky') {
      const done = this.core.hp <= SKY_ENDS * CFG.coreHP + 0.01,
        away = h.distanceTo(skiff.pos);
      if (done) {
        this.lap = Math.atan2(h.z - CIRCUIT.z, h.x);
        this.go('dive', game);
      } else {
        const pace = this.stagger > 0 ? 3 : away > 170 ? 12 : away > 110 ? 22 : 31; // waits for you if you fall behind
        this.lap -= (pace / CIRCUIT.r) * dt;
        _v1.set(
          Math.cos(this.lap) * CIRCUIT.r,
          CIRCUIT.y + Math.sin(this.t * 0.5) * 4,
          CIRCUIT.z + Math.sin(this.lap) * CIRCUIT.r,
        );
        // it doesn't fly over whoever is in its way, or let anybody sit on its chest
        _v2.copy(h).sub(skiff.pos).setLength(BERTH.by * smooth(BERTH.from, BERTH.full, away) * (this.stagger > 0 ? 0 : 1));
        this.room.lerp(_v2, 1 - Math.exp(-1.4 * dt));
        h.lerp(_v1.add(this.room), 1 - Math.exp(-2.5 * dt));
      }
    } else if (this.phase === 'dive' && !this.route.length) {
      const end = Math.atan2(PIT[2] - CIRCUIT.z, PIT[0]),
        off = wrapAngle(end - this.lap);
      if (Math.abs(off) > 0.06) {
        this.lap += Math.sign(off) * Math.min(Math.abs(off), (Math.min(88, 20 + this.t * 40) / CIRCUIT.r) * dt);
        _v1.set(Math.cos(this.lap) * CIRCUIT.r, CIRCUIT.y, CIRCUIT.z + Math.sin(this.lap) * CIRCUIT.r);
        h.lerp(_v1, 1 - Math.exp(-4 * dt));
      } else this.route = [new THREE.Vector3(PIT[0], CIRCUIT.y, PIT[2]), new THREE.Vector3(...PIT)];
    } else if (this.phase === 'deep' && !this.nodesLeft && !this.core.alive) {
      this.core.alive = true;
      this.volley = 1.8;
      for (const b of this.beams) this.douse(b);
    } else if (this.phase === 'deep' && this.core.hp <= DEEP_ENDS * CFG.coreHP + 0.01) {
      this.go('rise', game);
      this.route = [new THREE.Vector3(PIT[0], 186, PIT[2]), new THREE.Vector3(0, 186, ALTAR[2]), new THREE.Vector3(...ALTAR)]; // over the islands and the volcano's rim
    }
    if (!this.route.length) {
      v.set(0, 0, 0);
      return;
    }
    const to = this.route[0];
    _v1.copy(to).sub(h);
    const d = _v1.length(),
      final = this.route.length === 1;
    _v1.setLength(Math.min(78, final ? 5 + d * 1.7 : 78));
    v.lerp(_v1, 1 - Math.exp(-3 * dt));
    h.addScaledVector(v, dt);
    // tearing through the cloud layer
    const below = h.y < CFG.seaY;
    if (below !== this.below) {
      this.below = below;
      this.world.tear = 1;
      this.fx.shock(h.x, CFG.seaY + 2, h.z, 120, 2, 1.6, 0.6, 1.2);
      this.fx.shock(h.x, CFG.seaY + 2, h.z, 70, 1.3, 2.4, 0.8, 1.5);
      this.audio.boom(h.x, h.z);
      game.rig.shake(0.6);
    }
    if (d < (final ? 2.5 : 14)) {
      this.route.shift();
      if (this.route.length) return;
      if (this.phase === 'climb') {
        this.lap = Math.PI / 2;
        this.go('sky', game);
      } else if (this.phase === 'dive') {
        this.raise(3, CFG.nodeShield * 0.35);
        this.go('deep', game);
      } else this.go('last', game);
    }
  }
  /** Marks columns ahead of you and around you. They strike a second later. */
  private rain(skiff: PlayerSkiff, n: number) {
    const w = this.world,
      p = skiff.pos,
      side = rand(TAU);
    for (let i = 0; i < n; i++) {
      const l = this.lances[i],
        a = side + (i / Math.max(1, n - 1)) * TAU,
        R = i ? rand(17, 34) : 0,
        x = p.x + skiff.vel.x * 1.15 + Math.cos(a) * R,
        z = p.z + skiff.vel.z * 1.15 + Math.sin(a) * R,
        lo = Math.max(w.ground(x, z, p.y), CFG.lavaY);
      l.from.set(x, lo, z);
      l.to.set(x, Math.min(w.roof(x, z, p.y), Math.max(lo + 60, p.y + 130)), z);
      l.state = 'warn';
      l.t = 0;
      l.mesh.visible = true;
      this.fx.shock(x, lo + 1, z, 9, 1, 1.8, 0.4, 0.9);
    }
    this.audio.beamWarn(1.05);
  }
  private fall(l: Lance, dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    if (l.state === 'idle') return;
    l.t += dt;
    const u = l.mat.uniforms;
    if (l.state === 'warn') {
      this.point(l.mesh, l.mat, l.from, l.to, 0.35 + 0.25 * Math.sin(l.t * 24));
      u.uHot.value = 0;
      u.uA.value = Math.min(1, l.t * 4);
      if (l.t < 1.1) return;
      l.state = 'fire';
      l.t = 0;
      if (l === this.lances[0]) {
        this.audio.beamFire(0.55);
        game.rig.shake(0.2);
      }
      // the ground breaks where it comes down
      this.fx.shock(l.from.x, l.from.y + 1.2, l.from.z, 20, 0.45, 1.9, 0.5, 1.8);
      for (let i = 0; i < 7; i++) this.fx.shard(l.from.x, l.from.y + 1, l.from.z, rand(-20, 20), rand(12, 34), rand(-20, 20), rand(0.9, 1.5), rand(0.4, 1.1), 0.1, 0.05, 0.22);
      for (let i = 0; i < 18; i++)
        this.fx.spark(
          l.from.x,
          l.from.y + 1,
          l.from.z,
          rand(-22, 22),
          rand(10, 50),
          rand(-22, 22),
          rand(0.4, 1),
          rand(0.12, 0.28),
          4,
          0.8,
          1.6,
          26,
          1,
        );
    } else if (l.state === 'fire') {
      this.point(l.mesh, l.mat, l.from, l.to, 4.6 * smooth(0, 0.08, l.t) + Math.sin(l.t * 60) * 0.2);
      u.uHot.value = 1;
      u.uA.value = clamp(skiff.pos.distanceTo(_v1.set(l.from.x, skiff.pos.y, l.from.z)) / 45, 0.45, 1); // softer up close, so the fight shows through the one you are standing in
      const p = skiff.pos;
      if (live && !skiff.dead && p.y > l.from.y - 2 && p.y < l.to.y && len(p.x - l.from.x, p.z - l.from.z) < 5.6) game.beamHit();
      if (l.t > 0.55) {
        l.state = 'fade';
        l.t = 0;
      }
    } else {
      const k = clamp(l.t / 0.3, 0, 1);
      this.point(l.mesh, l.mat, l.from, l.to, 4.6 * (1 - k) + 0.05);
      u.uA.value = (1 - k) * 0.3;
      if (k >= 1) {
        l.state = 'idle';
        l.mesh.visible = false;
      }
    }
  }
  sweep(b: TitanBeam, skiff: PlayerSkiff, k: number) {
    const h = this.home,
      px = skiff.pos.x + skiff.vel.x * 0.75 - h.x,
      pz = skiff.pos.z + skiff.vel.z * 0.75 - h.z,
      mid = Math.atan2(pz, px),
      R = clamp(len(px, pz) + k * 14, 22, 270),
      half = Math.min(1.05, 46 / R),
      way = (k ? -1 : 1) * (Math.random() < 0.5 ? -1 : 1) * (b.way = k ? this.beams[0].way : 1);
    if (!k) b.way = way;
    b.state = 'warn';
    b.t = 0;
    b.R = R;
    b.y = clamp(skiff.pos.y + skiff.vel.y * 0.75, h.y < CFG.seaY ? CFG.lavaY + 4 : 0, h.y + 70) - 1.4; // a skiff in the air gets its path painted in the air
    b.a0 = mid - half * way;
    b.a1 = mid + half * way;
    b.pm.uniforms.uLen.value = 2 * half * R;
    const p = b.path.geometry.attributes.position.array,
      w = 3;
    for (let i = 0; i <= b.seg; i++) {
      const a = lerp(b.a0, b.a1, i / b.seg),
        c = Math.cos(a),
        s = Math.sin(a);
      for (let e = 0; e < 2; e++) {
        const r = R + (e * 2 - 1) * w,
          x = h.x + c * r,
          z = h.z + s * r,
          o = i * 6 + e * 3;
        p[o] = x;
        p[o + 1] = Math.max(this.world.ground(x, z, b.y + 6) + 0.45, b.y);
        p[o + 2] = z;
      }
    }
    b.path.geometry.attributes.position.needsUpdate = true;
    b.path.visible = b.beam.visible = true;
    if (!k) this.audio.beamWarn(CFG.beamWarn);
  }
  douse(b: TitanBeam) {
    if (b.state !== 'idle') {
      b.state = 'fade';
      b.t = 0;
    }
  }
  point(mesh: THREE.Mesh, mat: THREE.ShaderMaterial, from: THREE.Vector3, to: THREE.Vector3, w: number, trim = 0) {
    _v1.copy(to).sub(from);
    const L = Math.max(0.1, _v1.length() - trim);
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(_v2.set(0, 0, 1), _v1.normalize());
    mesh.scale.set(w, w, L);
    mat.uniforms.uL.value = L;
  }
  /** Puts the beam's tip `k` of the way along its painted path. */
  seek(b: TitanBeam, k: number) {
    const h = this.home,
      a = lerp(b.a0, b.a1, k),
      x = h.x + Math.cos(a) * b.R,
      z = h.z + Math.sin(a) * b.R;
    b.tip.set(x, Math.max(this.world.ground(x, z, b.y + 6) + 0.3, b.y), z);
  }
  burn(b: TitanBeam, dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    if (b.state === 'idle') return;
    b.t += dt;
    const h = this.home,
      u = b.pm.uniforms,
      m = b.bm.uniforms;
    if (b.state === 'warn') {
      const k = clamp(b.t / CFG.beamWarn, 0, 1);
      u.uWarn.value = smooth(0, 0.6, k);
      u.uHead.value = -1;
      u.uA.value = 0.8 + 0.5 * (Math.sin(b.t * (10 + k * 26)) * 0.5 + 0.5) * k;
      this.seek(b, k < 0.6 ? smooth(0, 0.6, k) : 0);
      this.point(b.beam, b.bm, h, b.tip, 0.16);
      m.uHot.value = 0;
      m.uA.value = 0.9;
      if (b.t >= CFG.beamWarn) {
        b.state = 'fire';
        b.t = 0;
        if (b === this.beams[0]) this.audio.beamFire(CFG.beamFire);
      }
    } else if (b.state === 'fire') {
      const k = clamp(b.t / CFG.beamFire, 0, 1);
      this.seek(b, k);
      u.uHead.value = k;
      u.uA.value = 1;
      this.point(b.beam, b.bm, h, b.tip, 1.5 + Math.sin(b.t * 55) * 0.12);
      m.uHot.value = 1;
      m.uA.value = 1;
      const p = b.tip;
      b.tickT += dt * 60;
      while (b.tickT > 1) {
        b.tickT--;
        this.fx.spark(
          p.x,
          p.y,
          p.z,
          rand(-20, 20),
          rand(6, 30),
          rand(-20, 20),
          rand(0.25, 0.7),
          rand(0.08, 0.2),
          4,
          rand(0.6, 2),
          0.8,
          26,
          1,
        );
        if (Math.random() < 0.16)
          this.fx.puff(
            p.x + rand(-2, 2),
            p.y + 0.6,
            p.z + rand(-2, 2),
            rand(-3, 3),
            rand(3, 8),
            rand(-3, 3),
            rand(0.5, 1),
            rand(0.8, 1.7),
            0.42,
            0.28,
            0.4,
          );
      }
      if (b === this.beams[0] && this.fx.lights[0].t > 0.06) this.fx.light(p.x, p.y + 3, p.z, 0xff4f86, 70, 0.3);
      if (live && !skiff.dead) {
        // closest approach of the hull to the beam segment
        _v1.copy(p).sub(h);
        const L2 = _v1.lengthSq();
        _v2.copy(skiff.pos).sub(h);
        const q = clamp(_v2.dot(_v1) / L2, 0, 1);
        _v3.copy(h).addScaledVector(_v1, q);
        if (_v3.distanceTo(skiff.pos) < 3.1) game.beamHit();
      }
      if (k >= 1) {
        b.state = 'fade';
        b.t = 0;
      }
    } else {
      const k = clamp(b.t / 0.5, 0, 1);
      u.uA.value = 1 - k;
      m.uA.value = (1 - k) * (1 - k);
      if (k >= 1) {
        b.state = 'idle';
        b.beam.visible = b.path.visible = false;
      }
    }
  }
}

/** Shafts of violet that turn slowly round a dark middle, like the edge of the sun behind the moon. */
const haloMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uK: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main(){
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      uniform float uTime, uK;
      varying vec2 vP;
      void main(){
        float r = length(vP);
        if (r > 1.) discard;
        float a = uTime * .05 + r * .6, c = cos(a), s = sin(a);
        vec2 d = mat2(c, -s, s, c) * (vP / max(r, .001));
        float ray = vn(d * 5. + uTime * .06) * .6 + vn(d * 13. - uTime * .1) * .4;
        float k = pow(1. - r, 1.7) * (.35 + 1.5 * smoothstep(.35, .8, ray)) + .9 * exp(-pow((r - .47) * 26., 2.)) * (.4 + ray);
        gl_FragColor = vec4(vec3(.50, .24, 1.25) * k * uK * .85, 1.);
      }`,
  });
