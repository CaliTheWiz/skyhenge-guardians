/* SKYHENGE GUARDIANS / scorpion.ts
   The Void Scorpion itself, all of it, once the desert is free of its crystals. It has three parts. It runs, just under the sand, with
   five crystals standing out of its back to be shot off, down into a den under the desert. There it comes up. And it fights, with what
   you have left it: claws for whoever comes near, a tail that comes down on whoever does not, poison, and its own weight.
   Nothing gets through its shell. Every attack that misses leaves it open for a moment, and that is when a crystal can be seen and
   broken: first on both claws, then on the sting, and at the end the heart under its back plates, which only a wall can knock open.
   None of that is the scorpion's own. The void has grown over it as black glass, and what loses its crystal is itself again (`Coat`). With
   the heart gone the last of the shell comes off, and it lives on at the pools (`living`, and scorpionday.ts).
   Where it stands is x and z in the world. Its own axes are x to its left, y up and z the way it faces. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { MOUTH } from './gorge';
import { broad } from './hulls';
import { REGAL, patinaMaterial } from './patina';
import { Regard } from './regard';
import { Rubble, Venom } from './rubble';
import { ScorpionDay } from './scorpionday';
import { crag, shore } from './pools';
import { TIME } from './textures';
import { REGALIA, carving, crown, gaze, gem, gemMaterial, lump, mask, plate, smoothed, sweep, voidMaterial } from './titan';
import { GeoBatch, M } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LINKS = 20,
  THIGH = 25,
  SHIN = 33,
  ARM = 21,
  FORE = 23,
  DEEP = { run: 9.5, flee: 20, gone: 90 }, // how far its feet are under the sand
  BODY = [13.5, 9.5, 27] as const; // half as wide, as high and as long as the hard part of it, for shots and ships
/** The crystals on its back, front first: where along it, and how high. */
const SHARDS: readonly (readonly [z: number, y: number, size: number])[] = [
  [9.5, 25.4, 3],
  [2, 26.6, 3.5],
  [-6, 26, 3.4],
  [-13.5, 24, 3],
  [-20.5, 21.4, 2.6],
];
/** What each can take. */
const HP = { shard: 25, claw: 48, sting: 90, heart: 150 } as const;
/** How far from the middle of the den it settles down once it is free. */
const NOOK = 98;
/** Seconds into each of its moves: when it strikes, how long it is open after that, and when it is done. */
const CLAW = { tell: 0.7, hit: 0.92, stay: 3, end: 3.6, reach: 60 },
  STAB = { lock: 0.8, tell: 1.05, hit: 1.4, stay: 4, end: 4.6, reach: 118 },
  SPRAY = { tell: 1.15, end: 2.75, rest: 3.5, n: 10 },
  CHARGE = { tell: 1.15, speed: 92, stun: 4.4, last: 6, up: 0.8 },
  STOMP = { tell: 0.75, wave: 1.2, end: 1.9, far: 78, high: 15 };
/** Before the great blow of an arm or of the tail there is a quick one, or two, that come straight back. How long that takes, from when it
    has learned to. */
const FEINT = 0.9,
  JAB = 0.56;
/** How fast it comes round on its feet, in radians a second: as a rule, when it means to strike, and when it has had you behind it for `patience` seconds.
    It strikes at nobody further round than `aim`. */
const TURN = { slow: 0.7, keen: 1.05, whirl: 2.2, aim: 1.15, patience: 2.6 } as const;
/** Between two blows it keeps this far from you, in metres. For a claw or the tail it runs in at you, until it is near enough or has run long enough. */
const ROOM = { least: 84, most: 118, back: 34, rush: 68, claw: 50, stab: 80, last: 1.5 } as const;
/** How it digs itself out, in seconds: the sand heaves, one claw comes through and then the other, it hauls itself up in three pulls, the tail whips clear, it shakes
    itself and stretches, and is done. `lies` is how deep it is before that, with nothing of it to be seen. */
const DIG = { claws: [0.9, 1.7], hauls: [2.7, 3.5, 4.3], tail: 3.3, shake: 5.1, stretch: 5.5, end: 7.3, lies: 25 } as const;
/** How far it lets itself down to rest, with its belly on the ground and its legs drawn up. Any further and it would lie in the rock. */
const LOW = 3;
/** Its body bends in two places, just behind the head and in front of the tail: how far along it, and how high. */
const NECK = [12, 14] as const,
  RUMP = [12, -10] as const;
type Spring = [at: number, going: number];
type Move = 'walk' | 'claw' | 'stab' | 'spray' | 'charge' | 'dazed' | 'stomp';
export type ScorpionMode = 'gone' | 'rear' | 'run' | 'flee' | 'ring' | 'wait' | 'rise' | 'fight' | 'freeing' | 'freed' | 'free';

interface Foot {
  /** Where it stands in the world, where it is going, and how far through the step it is. */
  readonly at: THREE.Vector3;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  t: number;
  /** It never puts a foot down in quite the same place twice. */
  dx: number;
  dz: number;
}

/** What some of it wears: black glass over stars while the void has it, honey-coloured stone over warm flesh when it is its own. The change runs over
    it like something burning off. */
interface Coat {
  readonly stone: THREE.Material;
  readonly flesh: THREE.ShaderMaterial;
  readonly free: { value: number };
  readonly light: THREE.Color;
}
const HELD = [0.62, 0.34, 2.1] as const, // the light in the cracks of its shell
  OWN = [0.1, 1.05, 0.9] as const;
function coat(): Coat {
  const free = { value: 0 },
    flesh = voidMaterial(),
    stone = patinaMaterial(
      'obsidian',
      { metalness: 0.5, envMapIntensity: 1.7, side: THREE.DoubleSide },
      REGAL,
      sh => {
        sh.uniforms.uFree = free;
        sh.fragmentShader =
          'uniform float uFree;\n' +
          sh.fragmentShader
            .replace(
              '  vec3 patLook = clamp(vLook',
              `  float scN = patNoise(vHide.xy * 1.7) * .7 + patNoise(vHide.xy * 5.3) * .3, scFree = smoothstep(0., .05, uFree * 1.1 - scN - .02),
    scOld = dot(diffuseColor.rgb, vec3(.3, .4, .3));
  vec3 scOwn = mix(mix(vec3(.20, .062, .017), vec3(.60, .29, .095), smoothstep(.008, .05, scOld)), vec3(.86, .60, .31), smoothstep(.055, .13, scOld));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(scOwn, diffuseColor.rgb, smoothstep(.3, .5, scOld)), scFree);
  totalEmissiveRadiance += vec3(3.6, 1.5, .32) * exp(-abs(uFree * 1.1 - scN) * 30.) * step(.002, uFree) * step(uFree, .998);
  vec3 patLook = clamp(vLook`,
            )
            .replace('#include <lights_physical_fragment>', 'metalnessFactor *= 1. - .85 * scFree * (1. - patGold);\n#include <lights_physical_fragment>');
      },
      'sting',
    );
  stone.userData.holds = true; // it only changes colour
  flesh.uniforms.uFree = free;
  flesh.fragmentShader = flesh.fragmentShader
    .replace('uniform float uTime, uFlare;', 'uniform float uTime, uFlare, uFree;')
    .replace('gl_FragColor =', 'c = mix(c, vec3(.34, .115, .035) * (.55 + .45 * n.y) + vec3(.30, .13, .04) * rim, uFree);\n        gl_FragColor =');
  return { stone, flesh, free, light: (stone.userData.patina as { uHideGlow: { value: THREE.Color } }).uHideGlow.value };
}

export class Scorpion {
  mode: ScorpionMode = 'gone';
  move: Move = 'walk';
  /** Seconds in this mode, and in this move. */
  t = 0;
  mt = 0;
  readonly pos = V();
  yaw = 0;
  readonly rubble: Rubble;
  readonly venom: Venom;
  readonly marks: readonly SandMark[];
  /** How far along the line it was when it began to run. */
  private off = 0;
  /** How long the fight has taken. */
  took = 0;
  readonly root = new THREE.Group();
  private readonly trunk = new THREE.Group();
  /** Its head, and the hind end that the tail grows out of. Both hang on the trunk. */
  private readonly neck = new THREE.Group();
  private readonly rump = new THREE.Group();
  private readonly shards: { o: THREE.Mesh; mat: THREE.ShaderMaterial; mark: SandMark; grown: number }[] = [];
  private readonly claws: { arm: THREE.Mesh; fore: THREE.Mesh; hand: THREE.Group; thumb: THREE.Group; gem: THREE.Mesh; mat: THREE.ShaderMaterial; mark: SandMark; wrist: THREE.Vector3; want: THREE.Vector3; dir: THREE.Vector3; open: number }[] = [];
  private readonly thighs: THREE.InstancedMesh;
  private readonly shins: THREE.InstancedMesh;
  private readonly tail: THREE.InstancedMesh;
  private readonly barb = new THREE.Group();
  private readonly bulb: { o: THREE.Mesh; mat: THREE.ShaderMaterial; mark: SandMark };
  private readonly heart: { o: THREE.Mesh; mat: THREE.ShaderMaterial; mark: SandMark };
  private readonly lids: THREE.Group[] = [];
  /** Each arm has one, then the tail, then all the rest of it. */
  private readonly coats = [coat(), coat(), coat(), coat()] as const;
  /** What it does with its days once it is free. */
  readonly day: ScorpionDay;
  /** What grows where the crystals stood on its back. */
  private readonly blooms: THREE.Mesh[] = [];
  /** How much it minds whoever is near, how long it has, and how long it has had enough of that. */
  private heed = 0;
  private heedT = 0;
  /** Something has hit it: it hides behind its claws for this long. */
  private shy = 0;
  private prod = false;
  /** Seconds since it last came up out of the sand, and how far on it is with that, or below 0. */
  private upT = 0;
  private digT = -1;
  private readonly eyes: THREE.MeshBasicMaterial;
  private readonly curve = new THREE.CubicBezierCurve3(V(), V(), V(), V());
  /** Where the tail wants its three points, in its own axes. */
  private readonly bend = [V(0, 34, -50), V(0, 74, -34), V(0, 60, 6)] as const;
  private readonly feet: Foot[] = Array.from({ length: 8 }, () => ({ at: V(), from: V(), to: V(), t: 1, dx: 0, dz: 0 }));
  private depth: number = DEEP.gone;
  private lean = 0;
  private lids01 = 0;
  /** Everything about it that gives. Weight goes to and fro over its feet, the head turns, the hind end follows, and the tail comes last. */
  private readonly give = { x: [0, 0], y: [0, 0], z: [0, 0], pitch: [0, 0], roll: [0, 0], neck: [0, 0], nod: [0, 0], rump: [0, 0], hoist: [0, 0], wx: [0, 0], wy: [0, 0], wz: [0, 0], sting: [0, 0] } satisfies Record<string, Spring>;
  /** How far it throws its weight forward now, in the middle of an attack. */
  private lunge = 0;
  /** How tight the tail is drawn, 0..1. In a thrust it is, or its own swaying would carry the sting past what it aims at. */
  private taut = 0;
  private yaw0 = 0;
  private pace0 = 0;
  /** Strokes of its arms and strides of its legs, counted while it goes through the sand. */
  private strokes = 0;
  private strides = 0;
  private slip = 0;
  private going = false;
  private burstT = 0;
  private way = 1;
  /** Where it thinks you are, and how long it still runs in at you. */
  private readonly regard = new Regard([0.5, 1.9], 0.35);
  private rushT = 0;
  private rushTo: 'claw' | 'stab' = 'claw';
  private dig = 0;
  private itch = 0;
  private readonly snapT = [1, 2.2];
  /** Along the way out of the desert, and across it. */
  private s = 0;
  private a = 0;
  private pace = 0;
  private rate = 0;
  private was = 0;
  private swim = 0;
  private purr = 0;
  private throwT = 0;
  private volley = 0;
  private turn = 0;
  /** The spot an attack is meant for, in the world, and whether it has hit. */
  private readonly aim = V();
  private side = 0;
  private spent = false;
  /** The ship has dodged this one, by a boost or its Space move. */
  private lost = false;
  private shot = 0;
  private restT = 0;
  private last: Move = 'walk';
  private chain = 0;
  private waveR = -1;
  private stepT = 0;
  private swell = 0;
  private pingT = 0;

  constructor(
    private readonly g: Gorge,
    rock: THREE.Material,
    plain: (q: THREE.BufferGeometry, cave?: number) => THREE.BufferGeometry,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    this.rubble = new Rubble(g, rock, plain, fx, audio);
    this.venom = new Venom(g, fx, audio);
    this.day = new ScorpionDay();
    const [, , rear, main] = this.coats,
      hard = (b: GeoBatch, of: Coat = main, edge = 0.5) => {
        const m = new THREE.Mesh(carveGeometry(broad(b.build()), edge), of.stone);
        m.castShadow = true;
        return m;
      },
      soft = (b: GeoBatch, of: Coat = main) => new THREE.Mesh(smoothed(b), of.flesh),
      jewel = (size: number, seed: number) => {
        const mat = gemMaterial();
        return { mat, o: new THREE.Mesh(gem(1.9, 6, seed, 3).scale(size, size, size), mat) };
      },
      mark = (r2: number): SandMark => ({ kind: 'sand', role: 'boss', pos: V(), vel: V(), r2, alive: false, sh: 0, hp: 1, hit: 0 });
    const petals = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });
    this.eyes = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 4), side: THREE.DoubleSide });

    /* ---------- the trunk: plate over plate, on a body of the void ---------- */
    const b = carving(230),
      bn = carving(230),
      br = carving(230),
      f = new GeoBatch(seeded(4)),
      fn = new GeoBatch(seeded(4)),
      e = new GeoBatch(seeded(5));
    e.lit = false;
    f.add(lump(11.6, 7.6, 25, 4), M(0, 13.6, -2), 0xffffff);
    fn.add(lump(8.4, 6.2, 11, 3), M(0, 13.4, 17), 0xffffff);
    const back: readonly (readonly [z: number, w: number, h: number])[] = [[21, 8.6, 6.2], [14, 11.6, 8.3], [7, 13.2, 9.6], [0, 13.9, 10.2], [-7, 13.4, 9.7], [-13.5, 11.8, 8.5], [-19.5, 9.4, 7], [-25, 7, 5.6], [-30, 5.2, 4.4]];
    for (let i = back.length - 1; i > 0; i--) {
      // drawn from the tail forward: the front edge of each goes in under the one before it
      const [z0, w0, h0] = back[i - 1],
        [z1, w1, h1] = back[i],
        o = i === 1 ? bn : i > 5 ? br : b;
      scute(o, z0 + 1.4, z1 - 0.8, w0 * 0.93, w1 * 1.07 + 0.5, h0 * 0.95, h1 * 1.1 + 0.5, 13, i % 2 ? REGALIA.plate : REGALIA.lit);
      for (const k of [-1, 1]) {
        // a horn from each shoulder of it, and a smaller one below
        const tall = 7.4 - Math.abs(i - 3.2) * 0.75,
          x = k * w1 * 0.62;
        plate(o, [[-1.9, 0], [1.9, 0], [1.1, tall * 0.55], [0, tall], [-1.1, tall * 0.55]], M(x, 13 + h1 * 0.86, z1 + 2.6, -0.62, 0, k * -0.42), { deep: 0.9, rim: 0.42, colour: i % 2 ? REGALIA.lit : REGALIA.plate });
        plate(o, [[-1.3, 0], [1.3, 0], [0, tall * 0.7]], M(k * w1 * 1.02, 13 + h1 * 0.1, z1 + 2.4, -0.7, 0, k * -1.25), { deep: 0.7, rim: 0.3, colour: REGALIA.stone });
      }
    }
    // the head: a shield, a gold face under it, a crown on the edge of that, and two fangs
    scute(bn, 27, 18.6, 5.6, 9.4, 3.8, 7, 13.4, REGALIA.lit);
    const face = M(0, 13.6, 24.6, 0.12, 0, 0, 5.2);
    mask(bn, face);
    gaze(e, face);
    crown(bn, M(0, 14.6, 23.4, -0.2, 0, 0, 5), 9, 2.2, 1.3);
    for (const k of [-1, 1]) {
      sweep(bn, [[k * 2.4, 9.6, 24], [k * 4.2, 7.6, 29], [k * 3.4, 6, 34], [k * 0.8, 5.4, 35.6]], [1.7, 2, 1.3, 0.06], 8, 0xffffff, 1);
      // two small eyes to a side as well, under the brow
      for (let i = 0; i < 2; i++) e.add(new THREE.OctahedronGeometry(1, 1), M(k * (6.2 + i * 1.6), 16.4 - i * 0.6, 22.6 - i * 2.6, 0, 0, 0, 0.6, 0.8, 0.6), 0xffffff);
    }
    // gold round the foot of every crystal it carries
    for (const [z, y, size] of SHARDS)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3;
        (z < -10 ? br : b).add(new THREE.ConeGeometry(0.62, size * 1.5, 5), M(Math.cos(a) * size * 0.95, y - size * 1.05, z + Math.sin(a) * size * 0.95, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35), 0xffffff, { gold: 1 });
      }
    const hang = (g: THREE.Group, [y, z]: readonly [number, number], ...parts: THREE.Mesh[]) => {
      g.position.set(0, y, z);
      for (const m of parts) m.position.set(0, -y, -z);
      g.add(...parts);
      this.trunk.add(g);
    };
    this.trunk.add(hard(b), soft(f));
    hang(this.neck, NECK, hard(bn), soft(fn), new THREE.Mesh(e.build(), this.eyes));
    hang(this.rump, RUMP, hard(br));
    SHARDS.forEach(([z, y, size], i) => {
      const q = jewel(size, 11 + i);
      q.o.position.set(0, y, z);
      q.o.rotation.set(-0.16 + 0.1 * (i % 3), i * 0.9, (i % 2 ? 1 : -1) * 0.1);
      if (z < -10) {
        q.o.position.set(0, y - RUMP[0], z - RUMP[1]);
        this.rump.add(q.o);
      } else this.trunk.add(q.o);
      this.shards.push({ ...q, mark: mark(34), grown: 0 });
    });
    // the heart, under two plates that shut over it like doors
    const h = jewel(4.6, 31);
    h.o.position.set(0, 24, -2);
    h.o.rotation.x = Math.PI / 2 - 0.1;
    this.trunk.add(h.o);
    this.heart = { ...h, mark: mark(80) };
    for (const k of [-1, 1]) {
      const q = carving(240 + k),
        lid = new THREE.Group();
      plate(q, [[-8.6, -0.2], [8.6, -0.2], [9.6, 3.4], [6.2, 7.4], [-6.2, 7.4], [-9.6, 3.4]], M(0, 0, 0, -Math.PI / 2 + 0.12, 0, 0).premultiply(M(0, 0, 0, 0, (k * -Math.PI) / 2)), { deep: 1.1, rim: 0.7, colour: REGALIA.lit });
      lid.position.set(k * 7.6, 22.6, -2);
      lid.add(hard(q));
      this.lids.push(lid);
      this.trunk.add(lid);
    }

    // and what comes up in those places when it is free: a rosette of leaves round one pale flower
    SHARDS.forEach(([z, y, size], i) => {
      const q = new GeoBatch(seeded(50 + i)),
        leaf = (n: number, long: number, wide: number, tip: number, colour: number, turn: number) => {
          for (let j = 0; j < n; j++) q.add(new THREE.OctahedronGeometry(1, 0), M(0, 0, 0, 0, (j / n) * TAU + turn, 0).multiply(M(0, long * 0.42 * Math.sin(tip), long * 0.5, -tip, 0, 0)).multiply(_m.makeScale(wide, 0.3, long * 0.5)), colour, { jitter: 0.12 });
        };
      leaf(9, size * 1.5, 0.75, 0.35, 0x5f8a4a, 0);
      leaf(7, size * 1.25, 0.7, 0.75, 0x7da35a, 0.3);
      leaf(10, size * 0.95, 0.5, 0.95, 0xfff3dc, 0.1);
      leaf(7, size * 0.6, 0.4, 1.2, 0xffd98a, 0.4);
      const m = new THREE.Mesh(q.build(), petals),
        rear = z < -10;
      m.position.set(0, y - size * 0.62 - (rear ? RUMP[0] : 0), z - (rear ? RUMP[1] : 0));
      m.visible = false;
      this.blooms.push(m);
      (rear ? this.rump : this.trunk).add(m);
    });

    /* ---------- legs, arms and claws ---------- */
    const th = carving(231),
      sh = carving(232);
    sweep(th, [[0, 0, 0], [0, 0.5, 8], [0, 0.2, 18], [0, 0, THIGH]], [2.7, 3.5, 2.6, 2.3], 9, REGALIA.plate);
    sweep(th, [[0, 0, 3.4], [0, 0.4, 5.4]], [3.4, 3.7], 9, 0xffffff, 1);
    th.add(new THREE.IcosahedronGeometry(3.3, 1), M(0, 0, THIGH), 0xffffff, { gold: 1 });
    for (const [z, s] of [[9, 1], [15.5, 0.8]]) plate(th, [[-1.5 * s, 0], [1.5 * s, 0], [0, 5.4 * s]], M(0, 2.6, z, 0.5), { deep: 0.8, rim: 0.32, colour: REGALIA.lit });
    sweep(sh, [[0, 0, 0], [0, 0.9, 7], [0, 0.4, 18], [0, 0, SHIN]], [2.1, 2.5, 1.6, 0.08], 8, REGALIA.stone);
    sweep(sh, [[0, 0.3, 19.6], [0, 0.1, 26], [0, 0, SHIN]], [1.72, 1.24, 0.1], 8, 0xffffff, 1);
    plate(sh, [[-1.1, 0], [1.1, 0], [0, 4.4]], M(0, 2, 5, 0.6), { deep: 0.6, rim: 0.26, colour: REGALIA.plate });
    this.thighs = new THREE.InstancedMesh(carveGeometry(broad(th.build()), 0.3), main.stone, 8);
    this.shins = new THREE.InstancedMesh(carveGeometry(broad(sh.build()), 0.3), main.stone, 8);
    for (const m of [this.thighs, this.shins]) {
      m.frustumCulled = false;
      m.castShadow = true;
    }
    for (const k of [1, -1]) {
      const of = this.coats[k > 0 ? 0 : 1],
        a1 = carving(233),
        a2 = carving(234),
        hb = carving(235),
        hf = new GeoBatch(seeded(6)),
        tb = carving(236),
        hand = new THREE.Group(),
        thumb = new THREE.Group();
      sweep(a1, [[0, 0, 0], [0, 0.6, 9], [0, 0, ARM]], [3, 3.8, 3], 9, REGALIA.stone);
      a1.add(new THREE.IcosahedronGeometry(4, 1), M(0, 0, ARM), 0xffffff, { gold: 1 });
      plate(a1, [[-2.2, 0], [2.2, 0], [0, 6]], M(0, 3, 9, 0.5), { deep: 0.9, rim: 0.4, colour: REGALIA.lit });
      sweep(a2, [[0, 0, 0], [0, 0.8, 9], [0, 0.4, FORE]], [3, 4.6, 3.8], 9, REGALIA.plate);
      sweep(a2, [[0, 0.7, 14], [0, 0.6, 16.6]], [4.7, 4.6], 9, 0xffffff, 1);
      for (const z of [6, 12]) plate(a2, [[-1.8, 0], [1.8, 0], [0, 5.4]], M(k * 3.2, 2.6, z, 0.5, 0, k * -0.8), { deep: 0.8, rim: 0.36, colour: REGALIA.lit });
      // the hand: a great plated palm with one finger that is part of it, on the outside, and one that shuts against that
      sweep(hb, [[0, 0, -1], [k * 1, 0.6, 6], [k * 2, 0.6, 14]], [4.4, 8, 6.4], 11, REGALIA.lit);
      sweep(hb, [[k * 4.4, 0.6, 12], [k * 7.4, 0.6, 21], [k * 5.4, 0.2, 31], [k * 0.4, -0.4, 38]], [5, 4.6, 2.9, 0.08], 10, REGALIA.plate);
      for (let i = 0; i < 5; i++) hb.add(new THREE.ConeGeometry(0.95 - i * 0.1, 3.4, 5), M(k * (3.6 + Math.sin(i * 0.8) * 0.8 - i * 0.55), 0.3, 18 + i * 3.6, 0, 0, k * 1.5), 0xffffff, { gold: 1 });
      sweep(hb, [[k * 0.3, 0.3, 1.8], [k * 0.5, 0.4, 4.2]], [6.4, 7.6], 11, 0xffffff, 1);
      for (let i = 0; i < 4; i++) plate(hb, [[-2.1, 0], [2.1, 0], [0.9, 3.4], [0, 6.2], [-0.9, 3.4]], M(k * (6.4 + i * 1.3 - i * i * 0.36), 4.4 - i * 0.7, 7 + i * 6.4, 0.7, 0, k * -0.75), { deep: 1, rim: 0.45, colour: i % 2 ? REGALIA.plate : REGALIA.lit });
      hf.add(lump(6.6, 6.2, 8, 3), M(k * 0.6, 0.4, 9), 0xffffff);
      sweep(tb, [[0, 0, 0], [k * -3.6, 0.2, 8], [k * -2.4, 0, 17], [k * 1.8, -0.4, 24.6]], [3.9, 3.7, 2.3, 0.06], 10, 0xffffff, 1);
      for (let i = 0; i < 3; i++) tb.add(new THREE.ConeGeometry(0.8, 2.8, 5), M(k * (0.2 + i * 0.5), 0.1, 6 + i * 4.4, 0, 0, k * -1.5), REGALIA.stone);
      thumb.position.set(k * -3.6, 0, 11);
      thumb.add(hard(tb, of));
      const q = jewel(3.6, 21 + k);
      q.o.position.set(k * 0.4, 8.2, 7.4);
      hand.add(hard(hb, of), soft(hf, of), thumb, q.o);
      const c = { arm: hard(a1, of), fore: hard(a2, of), hand, thumb, gem: q.o, mat: q.mat, mark: mark(64), wrist: V(k * 24, 14, 42), want: V(k * 24, 14, 42), dir: V(k * -0.2, 0, 1), open: 0.3 };
      this.claws.push(c);
      this.root.add(c.arm, c.fore, c.hand);
    }

    /* ---------- the tail ---------- */
    const l = carving(237);
    sweep(l, [[0, 0, -0.8], [0, 0, 0], [0, 0, 0.8]], [0.9, 1.06, 0.8], 11, REGALIA.plate);
    sweep(l, [[0, 0, -0.88], [0, 0, -0.44]], [1.17, 1.06], 11, 0xffffff, 1);
    plate(l, [[-0.42, 0], [0.42, 0], [0, 1.2]], M(0, 0.86, 0, -0.5), { deep: 0.3, rim: 0.1, colour: REGALIA.lit });
    this.tail = new THREE.InstancedMesh(carveGeometry(l.build(), 0.12), rear.stone, LINKS);
    this.tail.frustumCulled = false;
    this.tail.castShadow = true;
    const st = carving(238),
      sf = new GeoBatch(seeded(7));
    sweep(st, [[0, 0, -2], [0, 0.6, 4], [0, -0.6, 10], [0, -4.4, 15.4], [0, -11.4, 17.4]], [3.4, 5.2, 4.2, 2.2, 0.06], 12, 0xffffff, 1);
    for (const k of [-1, 1]) plate(st, [[-1.8, 0], [1.8, 0], [0, 6.4]], M(k * 4.2, 1, 3, -0.4, 0, k * -1.1), { deep: 0.8, rim: 0.36, colour: REGALIA.lit });
    sf.add(lump(5.4, 5, 6.4, 3), M(0, 1.4, 3.4), 0xffffff);
    const q = jewel(3.7, 41);
    q.o.position.set(0, 7.2, 3.6);
    this.bulb = { ...q, mark: mark(70) };
    this.barb.add(hard(st, rear), soft(sf, rear), q.o);

    this.root.add(this.trunk, this.thighs, this.shins, this.tail, this.barb);
    // it is big, and often close: drawn first, it spares the rock behind it from being worked out for nothing
    this.root.traverse(o => {
      if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent) o.renderOrder = -1;
    });
    this.root.visible = false;
    g.root.add(this.root);
    this.marks = [...this.shards.map(o => o.mark), ...this.claws.map(o => o.mark), this.bulb.mark, this.heart.mark];
    this.reset();
  }

  /* ---------- what others ask ---------- */
  /** Crystals still on its back. */
  get left() {
    return this.shards.filter(o => o.mark.hp > 0).length;
  }
  get many() {
    return this.shards.length;
  }
  /** How many of them it has laid bare. */
  get ripe() {
    return this.shards.filter(o => o.mark.alive).length;
  }
  /** Whether a crystal on its back can be broken yet. One at a time they come up through its shell, the hindmost first and the last just
      before it goes underground, so that the chase lasts as long as the way does and there is always one more ahead. */
  private ripens(i: number) {
    return this.mode === 'ring' || this.s >= lerp(this.off, MOUTH.s0 - 40, (SHARDS.length - 1 - i) / (SHARDS.length - 1));
  }
  /** Parts it can still lose in the fight: both claws, the sting and the heart. */
  get parts() {
    return this.claws.filter(o => o.mark.hp > 0).length + +(this.bulb.mark.hp > 0) + +(this.heart.mark.hp > 0);
  }
  /** The parts that come off before the heart does. */
  private get limbs() {
    return [...this.claws.map(o => o.mark), this.bulb.mark];
  }
  /** Which of them it has lost. */
  get broken() {
    return this.limbs.flatMap((m, i) => (m.hp > 0 ? [] : i));
  }
  /** What is left of it, 0 to 1. */
  get health() {
    const all = [...this.claws.map(o => o.mark), this.bulb.mark, this.heart.mark];
    return all.reduce((n, m) => n + Math.max(0, m.hp), 0) / (HP.claw * 2 + HP.sting + HP.heart);
  }
  /** Some crystal in it can be broken now. */
  get bare() {
    return this.mode === 'fight' && (this.claws.some(o => o.mark.alive) || this.bulb.mark.alive || this.heart.mark.alive);
  }
  get fighting() {
    return this.mode === 'rise' || this.mode === 'fight' || this.mode === 'freeing';
  }
  /** The next thing to break. */
  get goal(): 'claws' | 'sting' | 'heart' {
    return this.claws.some(o => o.mark.hp > 0) ? 'claws' : this.bulb.mark.hp > 0 ? 'sting' : 'heart';
  }
  /** How long it lies dazed, open to all. Longer for the heart, which only the charge lays bare. */
  private get stun() {
    return this.goal === 'heart' ? CHARGE.last : CHARGE.stun;
  }

  /* ---------- coming and going ---------- */
  private turnTo(m: ScorpionMode) {
    this.mode = m;
    this.t = 0;
  }
  private go(m: Move) {
    this.last = this.move === 'walk' ? this.last : this.move;
    this.move = m;
    this.mt = 0;
    this.spent = this.lost = false;
    this.shot = this.rushT = 0;
  }
  reset() {
    this.turnTo('gone');
    this.go('walk');
    this.last = 'walk';
    this.depth = DEEP.gone;
    this.took = this.lean = this.lids01 = this.pace = this.rate = this.volley = this.chain = this.turn = this.swell = this.slip = this.dig = this.lunge = 0;
    for (const q of Object.values(this.give)) q[0] = q[1] = 0;
    this.waveR = -1;
    this.heed = this.heedT = this.shy = 0;
    this.digT = -1;
    for (const c of this.coats) c.free.value = 0;
    this.root.visible = this.shutting = false;
    this.trunk.rotation.set(0, 0, 0);
    for (const o of this.shards) this.fresh(o.mark, HP.shard);
    for (const o of this.claws) this.fresh(o.mark, HP.claw);
    this.fresh(this.bulb.mark, HP.sting);
    this.fresh(this.heart.mark, HP.heart);
    this.rubble.clear();
    this.venom.clear();
    this.g.den.shut = 0;
    this.g.bulk = null;
  }
  private fresh(m: SandMark, hp: number) {
    m.hp = hp;
    m.hit = 0;
    m.alive = false;
    m.vel.set(0, 0, 0);
  }
  /** Comes up in front of whoever has just broken the last of the crystals, wherever they are looking. */
  wake(game: GameManager) {
    const k = game.skiff,
      g = this.g,
      S = Math.sin(game.rig.yaw),
      C = Math.cos(game.rig.yaw),
      x = k.pos.x - S * 140,
      z = k.pos.z - C * 140;
    this.s = clamp(g.main.along(x, z, g.s), g.s - 90, g.last - 100);
    this.a = clamp(g.main.side(x, z, g.at(this.s)), -150, 150);
    this.was = g.s;
    this.off = this.s;
    this.turnTo('rear');
    this.throwT = 3;
    this.root.visible = true;
    g.place(this.s, this.a, 0, this.pos);
    this.pos.y = g.height(this.pos.x, this.pos.z);
    // side on at first, so that all of its back can be seen
    this.yaw = game.rig.yaw + Math.PI / 2 + (this.a > 0 ? 0 : Math.PI);
    this.g.bulk = (px, py, pz) => this.within(px, py, pz, 0.9) < 1;
    this.audio.burrow(this.pos.x, this.pos.z, 1.6);
    this.audio.crumble();
  }
  /** Straight to the fight, for whoever comes back to it, and for tests. `broken` is what it has already lost, as `broken` below has it. */
  corner(broken: readonly number[] = []) {
    const d = this.g.den;
    for (const o of this.shards) o.mark.hp = 0;
    for (const i of broken) this.limbs[i].hp = 0;
    this.pos.set(d.x, d.y, d.z);
    this.yaw = d.yaw;
    this.turnTo('wait');
    this.root.visible = true;
    this.depth = DEEP.gone;
    this.g.bulk = (px, py, pz) => this.within(px, py, pz, 0.9) < 1;
  }
  /** After somebody has been knocked out: it keeps every scratch it had, and takes a breath. */
  spare() {
    this.rubble.clear();
    this.venom.clear();
    this.waveR = -1;
    this.go('walk');
    this.restT = 3;
  }

  /* ---------- its own axes ---------- */
  private out(v: THREE.Vector3) {
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      { x, z } = v;
    v.set(this.pos.x + C * x + S * z, this.root.position.y + v.y, this.pos.z - S * x + C * z);
    return v;
  }
  private into(v: THREE.Vector3) {
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      x = v.x - this.pos.x,
      z = v.z - this.pos.z;
    v.set(C * x - S * z, v.y - this.root.position.y, S * x + C * z);
    return v;
  }
  /** How far out of the hard part of its body a point is: 1 is on it. */
  private within(x: number, y: number, z: number, size = 1) {
    const p = this.into(_w.set(x, y, z));
    return Math.sqrt((p.x / (BODY[0] * size)) ** 2 + ((p.y - 13.5) / (BODY[1] * size)) ** 2 + (p.z / (BODY[2] * size)) ** 2);
  }

  /* ---------- being shot ---------- */
  strike(c: SandMark, dmg: number, game: GameManager) {
    c.hp -= dmg;
    c.hit = 1;
    if (this.pingT <= 0) {
      this.pingT = 0.08;
      this.audio.tick();
    }
    if (c.hp > 0) return false;
    c.alive = false;
    const p = c.pos,
      i = this.shards.findIndex(o => o.mark === c),
      big = i < 0;
    this.fx.flash(p.x, p.y, p.z, big ? 20 : 13, 0.3, 2.1, 0.55, 1.5);
    this.fx.shock(p.x, p.y, p.z, big ? 60 : 34, 0.8, 2.6, 0.7, 1.9, false);
    for (let n = 0; n < (big ? 60 : 30); n++) this.fx.shard(p.x + rand(-3, 3), p.y + rand(-3, 3), p.z + rand(-3, 3), rand(-30, 30), rand(4, 34), rand(-30, 30), rand(0.9, 2.2), rand(0.4, 1.7), 1.5, 0.3, 0.95);
    for (let n = 0; n < 34; n++) this.fx.spark(p.x, p.y, p.z, rand(-34, 34), rand(-8, 36), rand(-34, 34), rand(0.4, 1.2), rand(0.12, 0.3), 3.4, 0.8, 2.2, 6, 0.8);
    this.audio.boom(p.x, p.z);
    this.audio.chime(big ? 2 : 5 - this.left);
    game.rig.shake(big ? 0.6 : 0.35);
    const k = game.skiff;
    k.boost = Math.min(k.st.cell, k.boost + k.st.cell * 0.5);
    if (!big) {
      const n = this.left;
      if (n) game.hud.call(n === 1 ? 'ONE LEFT' : `${n} LEFT`, 'hot');
      else this.bolt(game);
      return true;
    }
    // the shell comes off that part of it, and you get a moment
    k.hull = Math.min(k.st.hull, k.hull + k.st.hull * 0.4);
    this.audio.shriek();
    const claw = this.claws.find(o => o.mark === c);
    if (claw) {
      this.wreck(claw.wrist, 44);
      game.hud.call(this.goal === 'claws' ? 'CLAW FREED' : 'BOTH CLAWS FREED', 'hot');
    } else if (c === this.bulb.mark) {
      this.wreck(this.curve.v3, 50);
      game.hud.call('STINGER FREED', 'hot');
    } else return this.loose(game);
    this.go('walk');
    this.restT = 1.6;
    return true;
  }
  /** Pieces of the void's shell come down where `at` is, in its own axes. */
  private wreck(at: THREE.Vector3, n: number) {
    const p = this.out(_a.copy(at));
    for (let i = 0; i < n; i++) {
      const gold = i % 3 === 0;
      this.fx.shard(p.x + rand(-7, 7), p.y + rand(-5, 5), p.z + rand(-7, 7), rand(-26, 26), rand(2, 30), rand(-26, 26), rand(1.2, 2.6), rand(1, 3), gold ? 1.6 : 0.16, gold ? 1 : 0.1, gold ? 0.3 : 0.24);
    }
    this.audio.crumble();
  }
  /** Its back is bare: it goes to ground and makes for home. */
  private bolt(game: GameManager) {
    game.hud.call('ITS BACK IS BARE', 'hot');
    this.audio.roar(true);
    if (this.mode === 'ring' || this.g.inside) {
      this.turnTo('wait');
      return;
    }
    this.turnTo('flee');
  }
  private loose(game: GameManager) {
    this.turnTo('freeing');
    this.go('dazed');
    this.audio.roar(true);
    this.venom.clear();
    this.rubble.clear();
    game.hud.call('SCORPION FREED', 'hot');
    return true;
  }
  /** Deals a hit to the ship, unless it is somewhere that nothing can touch it. */
  private readonly hurt = (n: number, x: number, z: number) => {
    const k = this.game!.skiff;
    if (k.phased || k.safe > 0 || k.plated || k.dead) return false;
    if (!k.damage(n, x, z)) return false;
    this.game!.rig.shake(0.5);
    return true;
  };
  private game: GameManager | null = null;

  /* ---------- every frame ---------- */
  update(dt: number, game: GameManager) {
    this.game = game;
    this.pingT -= dt;
    if (this.mode === 'gone') return;
    this.t += dt;
    this.mt += dt;
    for (const m of this.marks) m.hit = damp(m.hit, 0, 8, dt);
    this.lunge = this.dig = 0;
    if (this.mode === 'rear' || this.mode === 'run' || this.mode === 'flee') this.running(dt, game);
    else if (this.mode === 'ring') this.ringing(dt, game);
    else if (this.mode === 'wait') this.waiting(dt, game);
    else if (this.mode === 'rise') this.rising(dt, game);
    else if (this.mode === 'fight') this.fighting1(dt, game);
    else if (this.mode === 'freeing') this.freeing(dt, game);
    else if (this.mode === 'freed') this.staying(dt, game);
    else if (this.mode === 'free') this.living(dt, game);
    this.shut(dt);
    this.pose(dt);
    if (this.root.visible && this.depth < 40) this.push(game);
    this.rubble.update(dt, game.skiff, this.hurt);
    this.venom.update(dt, game.skiff, this.hurt);
  }
  /** Sand thrown up round a place. */
  private dust(x: number, z: number, r: number, n: number, up: number) {
    const y = this.g.height(x, z);
    for (let i = 0; i < n; i++) {
      const q = rand(TAU),
        d = Math.sqrt(Math.random()) * r,
        c = Math.cos(q),
        s = Math.sin(q);
      this.fx.puff(x + c * d, y + rand(0, 2), z + s * d, c * rand(3, 16), rand(up * 0.3, up), s * rand(3, 16), rand(0.6, 1.4), rand(1.6, 3.8), 0.86, 0.58, 0.32);
      if (i % 3 === 0) this.fx.shard(x + c * d, y + 1, z + s * d, c * rand(4, 20), rand(up * 0.5, up * 1.4), s * rand(4, 20), rand(0.8, 1.6), rand(0.4, 1.4), 0.8, 0.52, 0.28);
    }
  }
  /** The sand stands up over what swims under it. */
  private heave(up: number, h: number) {
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      put = (i: number, z: number, r: number, k: number) => this.g.mounds[i].set(this.pos.x + S * z, this.pos.z + C * z, r, k * up);
    put(0, 12, 36, h);
    put(1, -16, 34, h * 0.75);
  }
  private sound(dt: number, k: number) {
    if ((this.purr += dt) < 0.34) return;
    this.purr = 0;
    this.audio.burrow(this.pos.x, this.pos.z, k);
  }
  /** Down the desert and into the ground, always a little ahead. It waits for whoever falls behind. */
  private running(dt: number, game: GameManager) {
    const g = this.g,
      k = game.skiff,
      flee = this.mode === 'flee',
      gap = this.s - g.s;
    if (dt > 0) this.rate = damp(this.rate, clamp((g.s - this.was) / dt, -40, 130), 3, dt);
    this.was = g.s;
    this.depth = damp(this.depth, flee ? DEEP.flee : DEEP.run - (this.mode === 'rear' ? 6 * smooth(0.4, 1.1, this.t) * smooth(2.6, 1.9, this.t) : 0), this.mode === 'rear' ? 3.4 : 2, dt);
    this.heave(smooth(60, 24, this.depth), flee ? 9 : 6.5);
    const { x, z } = this.pos;
    if (this.mode === 'rear') {
      this.dust(x + rand(-20, 20), z + rand(-20, 20), 16, 3, 26);
      this.swing(0, dt);
      if (this.t > 0.7 && this.t - dt <= 0.7) {
        this.audio.roar(true);
      }
      game.rig.hold(0.22 * smooth(0, 0.6, this.t) * smooth(2.4, 1.4, this.t));
      if (this.t > 2.3) this.turnTo('run');
      return;
    }
    const want = flee ? 95 : 62,
      far = gap > 150 && this.rate < 25;
    this.pace = damp(this.pace, far ? 4 : clamp(this.rate + (want - gap) * 1.1, 16, 128), 2.6, dt);
    this.swim += dt;
    const c = { ...g.at(this.s) },
      to = Math.sin(this.swim * 0.75) * c.w * 0.55 * smooth(g.long - 60, g.long - 320, this.s),
      side = clamp((to - this.a) * 0.9, -60, 60);
    this.a += side * dt;
    this.s += this.pace * dt;
    g.place(this.s, this.a, 0, this.pos);
    this.pos.y = g.main.at(this.s).y + (Math.abs(this.a) > c.w ? g.main.bank(c, this.a) : 0);
    const head = c.yaw + Math.PI - Math.atan2(side, Math.max(20, this.pace)) + Math.cos(TAU * (this.strokes - 0.36)) * 0.09,
      by = wrapAngle(head - this.yaw);
    this.yaw += by * (1 - Math.exp(-3.6 * dt));
    this.trail(dt);
    for (let i = 0; i < (this.pace > 25 ? 3 : 1); i++) this.dust(this.pos.x + rand(-14, 14), this.pos.z + rand(-14, 14), 7, 1, flee ? 30 : 20);
    this.sound(dt, 1);
    if (this.s >= g.long - 1) {
      this.turnTo(flee ? 'wait' : 'ring');
      return;
    }
    if (!flee) this.fling(dt, game, k.pos.distanceTo(this.pos));
  }
  /** The tail flicks lumps of what is under the sand back over its shoulder, to where you are going to be. */
  private fling(dt: number, game: GameManager, far: number) {
    const k = game.skiff;
    this.throwT -= dt;
    if (this.throwT < 0.55 && this.throwT > 0) this.bend[2].y += 90 * dt * (0.55 - this.throwT); // it draws back
    if (this.throwT > 0 || far > 170 || far < 24) return;
    if (!this.volley) {
      this.volley = Math.min(3, 1 + ((5 - this.left) >> 1) + +(Math.random() < 0.4));
      this.audio.hurl();
    }
    const from = this.out(_a.copy(this.curve.v3)),
      t = clamp(far / 95, 0.75, 1.3);
    _b.copy(k.pos).addScaledVector(k.vel, t * 0.96);
    _b.x += rand(-4, 4) * this.volley;
    _b.y += rand(-2, 3);
    _b.z += rand(-4, 4) * this.volley;
    this.rubble.hurl(from, _b, t, rand(2.6, 3.8));
    this.give.wz[1] += 190; // and the whole tail goes with it
    this.give.sting[1] += 14;
    this.throwT = --this.volley ? 0.24 : rand(2.4, 3.6);
  }
  /** Round and round under the floor of its den, for as long as there is a crystal left on it. */
  private ringing(dt: number, game: GameManager) {
    const d = this.g.den,
      p = this.pos,
      r = Math.hypot(p.x - d.x, p.z - d.z) || 1;
    this.depth = damp(this.depth, DEEP.run, 2, dt);
    this.pace = damp(this.pace, 46, 1.5, dt);
    // out to its ring, then round it
    const at = Math.atan2(p.x - d.x, p.z - d.z),
      head = at + Math.PI / 2 + clamp((r - 88) * 0.03, -1, 1.2),
      by = wrapAngle(head - this.yaw);
    this.yaw += clamp(by * 2, -1.1, 1.1) * dt;
    p.x += Math.sin(this.yaw) * this.pace * dt;
    p.z += Math.cos(this.yaw) * this.pace * dt;
    p.y = d.floor(p.x, p.z);
    this.heave(1, 6.5);
    this.trail(dt);
    for (let i = 0; i < 2; i++) this.dust(p.x + rand(-14, 14), p.z + rand(-14, 14), 7, 1, 20);
    this.sound(dt, 1);
    if (this.g.inside) this.fling(dt, game, game.skiff.pos.distanceTo(p));
  }
  private waiting(dt: number, game: GameManager) {
    const d = this.g.den,
      p = this.pos;
    this.depth = damp(this.depth, DEEP.gone, 1.6, dt);
    this.swing(0, dt);
    this.heave(smooth(60, 24, this.depth), 6);
    if (this.depth < 70) return;
    p.set(d.x, d.y, d.z);
    this.root.visible = false;
    // it lets you get well in
    if (!this.g.inside || d.far(game.skiff.pos.x, game.skiff.pos.z) > d.r - 38 || this.t < 1.6) return;
    this.turnTo('rise');
    this.yaw = Math.atan2(game.skiff.pos.x - p.x, game.skiff.pos.z - p.z);
    this.audio.crumble();
  }
  /** Out of the ground in the middle of the den, and the storm fills the way back with sand (squall.ts). */
  private rising(dt: number, game: GameManager) {
    const p = this.pos,
      k = game.skiff,
      t = this.t,
      far = smooth(190, 40, k.pos.distanceTo(p));
    p.y = this.g.den.floor(p.x, p.z);
    if (t < 1.35) {
      this.g.mounds[0].set(p.x, p.z, 46, 11 * smooth(0, 1.3, t));
      this.dust(p.x, p.z, 34, 4, 14 + 16 * t);
      this.sound(dt, 1.3);
      game.rig.hold(0.2 * smooth(0, 1.2, t));
      this.depth = 60;
      const by = Math.atan2(k.pos.x - p.x, k.pos.z - p.z);
      this.yaw += wrapAngle(by - this.yaw) * (1 - Math.exp(-3 * dt));
      return;
    }
    if (t - dt < 1.35) {
      this.root.visible = true;
      this.plant();
      this.dust(p.x, p.z, 30, 110, 62);
      this.fx.shock(p.x, p.y + 2, p.z, 120, 0.9, 2.2, 1.4, 0.7);
      this.audio.slam(p.x, p.z);
      this.audio.roar(true);
      game.rig.shake(0.7);
      game.boss('The Void Scorpion');
      // nobody is left standing over it
      const dx = k.pos.x - p.x,
        dz = k.pos.z - p.z,
        d = Math.hypot(dx, dz) || 1;
      if (d < 46) k.vel.addScaledVector(_a.set(dx / d, 0.35, dz / d), 70);
    }
    this.g.mounds[0].w = damp(this.g.mounds[0].w, 0, 5, dt);
    this.g.mounds[1].w = 0;
    // up, and down on its feet
    const u = t - 1.35;
    this.depth = u < 0.55 ? lerp(46, -13, smooth(0, 1, u / 0.55)) : lerp(-13, 0, clamp((u - 0.55) / 0.35, 0, 1) ** 2);
    if (u >= 0.9 && u - dt < 0.9) {
      this.audio.slam(p.x, p.z);
      this.dust(p.x, p.z, 44, 50, 26);
      this.fx.shock(p.x, p.y + 1, p.z, 150, 0.8, 1.6, 1.1, 0.6);
      game.rig.shake(0.4 + 0.3 * far);
      this.shutting = true;
      this.audio.crumble();
    }
    this.guard(dt, 1.2);
    for (const c of this.claws) c.open = damp(c.open, 1, 8, dt);
    this.swing(Math.sin(t * 5) * 10, dt);
    this.face(k.pos, 1.4, dt);
    if (t < 4) return;
    this.turnTo('fight');
    this.go('walk');
    this.restT = 0.5;
  }
  private shutting = false;
  private shut(dt: number) {
    const d = this.g.den;
    d.shut = clamp(d.shut + (this.shutting ? dt / 1.4 : -dt / 2.5), 0, 1);
  }

  /* ---------- the fight ---------- */
  private face(to: THREE.Vector3, quick: number, dt: number) {
    return this.head(Math.atan2(to.x - this.pos.x, to.z - this.pos.z), quick, dt);
  }
  private head(yaw: number, quick: number, dt: number) {
    const by = wrapAngle(yaw - this.yaw);
    this.turn = damp(this.turn, clamp(by * 2.4, -quick, quick), 6, dt);
    this.yaw += this.turn * dt;
    return Math.abs(by);
  }
  private step(fwd: number, dt: number, side = 0) {
    const p = this.pos,
      d = this.g.den;
    p.x += (Math.sin(this.yaw) * fwd + Math.cos(this.yaw) * side) * dt;
    p.z += (Math.cos(this.yaw) * fwd - Math.sin(this.yaw) * side) * dt;
    const far = d.far(p.x, p.z),
      most = d.r - 46;
    if (far > most) {
      p.x = d.x + ((p.x - d.x) / far) * most;
      p.z = d.z + ((p.z - d.z) / far) * most;
    }
    p.y = d.floor(p.x, p.z);
    return far > most;
  }
  /** Both claws up in front of it, one a little ahead of the other, feeling for you. They go where you go, and now and then one snaps. */
  private guard(dt: number, k = 1) {
    const T = TIME.value,
      at = this.into(_e.copy(this.game!.skiff.pos)),
      to = clamp(Math.atan2(at.x, at.z), -0.8, 0.8),
      up = clamp((at.y - 16) * 0.32, -4, 15);
    for (const [i, c] of this.claws.entries()) {
      const e = i ? -1 : 1,
        dead = c.mark.hp <= 0,
        go = Math.sin(T * 1.15 + i * Math.PI),
        lag = Math.sin(T * 1.9 + i * 2.1);
      if (dead) {
        this.hang(c, e, dt);
        continue;
      }
      _c.set(e * (25 + 5 * k) + to * 9 + 3.5 * lag, 14 + up + 4 * go + 9 * (k - 1), 35 + 7 * go - Math.abs(to) * 4);
      this.reach(c, _c, _d.set(e * -0.26 + to * 0.7 + 0.12 * lag, 0.1 * k + up * 0.03 + 0.1 * go, 1), 5, dt);
      // open, open, shut
      if ((this.snapT[i] -= dt) < 0) this.snapT[i] = rand(1.1, 3.4);
      c.open = damp(c.open, this.snapT[i] < 0.09 ? 0 : this.snapT[i] < 0.5 ? 1.15 : 0.35 + 0.18 * Math.sin(T * 2.3 + i), this.snapT[i] < 0.09 ? 40 : 7, dt);
    }
  }
  /** An arm the void has lost: it will have no part in this any more, and lies where it is dragged. */
  private hang(c: (typeof this.claws)[number], e: number, dt: number) {
    const T = TIME.value;
    this.reach(c, _c.set(e * (27 + Math.sin(T * 1.3 + e)), 8.6, 25), _d.set(e * 0.42, -0.07, 1), 4, dt);
    c.open = damp(c.open, 0.12, 3, dt);
  }
  private reach(c: (typeof this.claws)[number], to: THREE.Vector3, dir: THREE.Vector3, quick: number, dt: number) {
    const k = 1 - Math.exp(-quick * dt);
    c.wrist.lerp(to, k);
    c.dir.lerp(dir.normalize(), k).normalize();
  }
  /** The tail over its back. */
  private swing(sway: number, dt: number, quick = 4) {
    const [a, b, c] = this.bend,
      T = TIME.value,
      k = 1 - Math.exp(-quick * dt),
      w = sway + Math.sin(T * 1.6) * 5,
      limp = this.bulb.mark.hp <= 0 && this.mode === 'fight';
    a.lerp(_c.set(w * 0.3, 36, -52), k);
    b.lerp(_c.set(w * 0.9, limp ? 62 : 76, -38), k);
    c.lerp(_c.set(w * 1.2, (limp ? 40 : 58) + Math.sin(T * 1.1) * 3, limp ? -30 : 4), k);
  }
  /** Running, it carries the tail low and out to one side, now this one and now that, so that its back can be seen from behind. */
  private trail(dt: number) {
    const [a, b, c] = this.bend,
      T = TIME.value,
      k = 1 - Math.exp(-2.4 * dt);
    if (Math.abs(Math.sin(T * 0.45)) > 0.3) this.over = Math.sign(Math.sin(T * 0.45));
    const e = this.over,
      w = (lag: number) => Math.sin(TAU * this.strokes - lag);
    a.lerp(_c.set(e * 26 + 5 * w(0.4), 17, -54), k);
    b.lerp(_c.set(e * 62 + 11 * w(1.3), 30 + 3 * w(0), -50), k);
    c.lerp(_c.set(e * 50 + 16 * w(2.3), 40 + 7 * w(1.6), -6), k);
  }
  private over = 1;
  private fighting1(dt: number, game: GameManager) {
    const k = game.skiff,
      p = this.pos;
    this.took += dt;
    this.depth = damp(this.depth, this.move === 'walk' ? 0 : this.depth, 6, dt);
    this.lids01 = damp(this.lids01, this.move === 'dazed' && this.goal === 'heart' && this.mt > 0.25 && this.mt < this.stun ? 1 : 0, 9, dt);
    this.lean = damp(this.lean, 0, 5, dt);
    this.g.mounds[0].w = damp(this.g.mounds[0].w, 0, 4, dt);
    this.g.mounds[1].w = damp(this.g.mounds[1].w, 0, 4, dt);
    this.wave(dt, game);
    if (this.move !== 'walk' && this.move !== 'charge') this.pace = damp(this.pace, 0, 9, dt);
    const far = Math.hypot(k.pos.x - p.x, k.pos.z - p.z);
    switch (this.move) {
      case 'walk':
        this.walking(dt, game, far);
        break;
      case 'claw':
        this.clawing(dt, game);
        break;
      case 'stab':
        this.stabbing(dt, game);
        break;
      case 'spray':
        this.spraying(dt, game);
        break;
      case 'charge':
        this.charging(dt, game);
        break;
      case 'stomp':
        this.stomping(dt, game);
        break;
      case 'dazed':
        this.dazed(dt);
    }
    // what can be shot now
    const caught = (this.move === 'stab' && this.mt > STAB.hit && this.mt < STAB.stay) || (this.move === 'dazed' && this.mt < this.stun),
      claws = this.goal === 'claws';
    this.claws.forEach((c, i) => (c.mark.alive = c.mark.hp > 0 && (caught || (this.move === 'claw' && this.side === i && this.mt > CLAW.hit && this.mt < CLAW.stay))));
    this.bulb.mark.alive = !claws && this.bulb.mark.hp > 0 && (caught || (this.move === 'spray' && this.mt > 0.15 && this.mt < SPRAY.end));
    this.heart.mark.alive = this.goal === 'heart' && this.lids01 > 0.35;
  }
  /** Turns to you and comes on, until it is time for the next thing. */
  private walking(dt: number, game: GameManager, far: number) {
    const k = game.skiff,
      you = Math.atan2(k.pos.x - this.pos.x, k.pos.z - this.pos.z),
      by = Math.abs(wrapAngle(you - this.yaw)),
      rush = this.rushT > 0,
      keen = rush || (this.restT < 0.35 && by > TURN.aim * 0.7),
      want = this.regard.look(dt, you, this.yaw, keen);
    this.head(want, this.regard.lost > TURN.patience ? TURN.whirl : keen ? TURN.keen : TURN.slow, dt);
    // in short bursts, as they all do: a few quick steps on or to the side, and dead still to feel where you are
    if ((this.burstT -= dt) < 0) {
      this.going = !this.going;
      this.burstT = this.going ? rand(0.5, 1.1) : rand(0.22, 0.5);
      if (this.going && Math.random() < 0.4) this.way = -this.way;
    }
    const go = +this.going;
    this.pace = damp(this.pace, rush ? ROOM.rush * smooth(1.2, 0.5, by) : by > 1.4 ? 0 : go * (far > ROOM.most ? 26 : far < ROOM.least ? -ROOM.back : 0), 8, dt);
    this.slip = damp(this.slip, rush ? 0 : go * this.way * 19, 8, dt);
    this.step(this.pace, dt, this.slip);
    this.guard(dt);
    this.swing(clamp(this.turn * 14, -14, 14), dt);
    if (rush) {
      if (k.dead) return void (this.rushT = 0);
      if ((this.rushT -= dt) > 0 && far > ROOM[this.rushTo]) return;
      this.rushT = 0;
      // whoever outran its claws gets the tail instead
      return this.begin(this.rushTo === 'claw' && far < ROOM.claw + 8 && k.pos.y - this.pos.y < 62 && by < TURN.aim ? 'claw' : 'stab', game);
    }
    if ((this.restT -= dt) > 0 || k.dead) return;
    const goal = this.goal,
      low = k.pos.y - this.pos.y < 62,
      near = low && this.last !== 'claw' && (far < 58 || Math.random() < 0.5);
    let to: Move;
    // it has to have you in front of it. Only its whole weight, coming down, reaches whoever is under its tail
    if (by > TURN.aim) return goal !== 'claws' && far < 44 && low && this.last !== 'stomp' ? this.begin('stomp', game) : undefined;
    if (far > ROOM.most + 8 && goal !== 'heart') return; // it comes nearer first
    if (goal === 'claws') {
      const spit = this.parts < 4;
      to = near ? 'claw' : spit && this.last !== 'spray' && Math.random() < 0.45 ? 'spray' : far < 58 && low && this.last === 'stab' ? 'claw' : 'stab';
    } else if (goal === 'sting') {
      const n = this.chain++ % 4;
      to = far < 40 && low && this.last !== 'stomp' ? 'stomp' : n === 1 ? 'charge' : n === 3 ? 'spray' : 'stab';
    } else to = far < 44 && low && this.last !== 'stomp' && Math.random() < 0.6 ? 'stomp' : 'charge';
    if ((to === 'claw' || to === 'stab') && far > ROOM[to] + 4) {
      this.rushTo = to;
      this.rushT = ROOM.last;
      this.audio.lockOn(this.pos.x, this.pos.z);
      return;
    }
    this.begin(to, game);
  }
  private begin(to: Move, game: GameManager) {
    const k = game.skiff;
    this.go(to);
    this.audio.lockOn(this.pos.x, this.pos.z);
    this.slip = 0;
    if (to === 'claw') {
      // the one on your side, if it still has that
      const x = this.into(_a.copy(k.pos)).x;
      this.side = x > 0 ? 0 : 1;
      if (this.claws[this.side].mark.hp <= 0) this.side = 1 - this.side;
      else if (this.claws[1 - this.side].mark.hp > 0) this.mt = -FEINT;
    } else if (to === 'stab' && this.parts < 4) this.mt = -JAB * 2;
  }
  /** Where the ship will be. */
  private lead(game: GameManager, t: number, out: THREE.Vector3) {
    return out.copy(game.skiff.pos).addScaledVector(game.skiff.vel, t);
  }
  /** Draws one claw back, wide open, and snatches. What it does not catch, it drives into the ground. */
  private clawing(dt: number, game: GameManager) {
    const t = this.mt,
      e = this.side ? -1 : 1,
      c = this.claws[this.side],
      k = game.skiff,
      o = this.claws[1 - this.side];
    this.swing(e * -12, dt);
    this.lunge = t < CLAW.tell ? -7 * smooth(0, 0.5, t) : t < CLAW.stay ? 11 : 0;
    if (t < 0) return this.feint(dt, game, o, -e);
    if (t < CLAW.tell) {
      this.face(k.pos, 1.3, dt);
      this.reach(c, _c.set(e * 36, 40, 12), _d.set(e * 0.25, 0.75, 0.6), 7, dt);
      c.open = damp(c.open, 1.25, 9, dt);
      this.lead(game, 0.24, this.aim);
      this.lean = damp(this.lean, -0.12, 6, dt);
      const w = this.out(_a.copy(c.wrist).addScaledVector(c.dir, 16));
      if (Math.random() < dt * 60) this.fx.spark(w.x, w.y, w.z, rand(-12, 12), rand(-8, 14), rand(-12, 12), 0.35, 0.2, 1.6, 1, 3.4, 0, 1);
    } else if (t < CLAW.hit + 0.06) {
      if (t - dt < CLAW.tell) this.audio.whoosh(1);
      // the hand itself goes to where you are
      const at = this.into(_a.copy(this.aim)),
        base = _b.set(e * 10, 14, 18 + this.give.z[0]),
        dir = _d.copy(at).sub(base).normalize();
      _c.copy(at).addScaledVector(dir, -17).sub(base).clampLength(10, ARM + FORE - 1).add(base);
      this.reach(c, _c, dir, 26, dt);
      c.open = damp(c.open, t > CLAW.hit - 0.06 ? 0 : 1.2, 30, dt);
      this.lean = damp(this.lean, 0.12, 12, dt);
      const palm = this.out(_b.copy(c.wrist).addScaledVector(c.dir, 19));
      for (let i = 0; i < 3; i++) this.fx.spark(palm.x + rand(-5, 5), palm.y + rand(-5, 5), palm.z + rand(-5, 5), 0, 0, 0, 0.25, 0.24, 1.4, 0.9, 3, 0, 1);
      if (!this.spent && t > CLAW.hit - 0.08 && palm.distanceTo(k.pos) < 13) {
        this.spent = true;
        const dx = k.pos.x - this.pos.x,
          dz = k.pos.z - this.pos.z,
          d = Math.hypot(dx, dz) || 1;
        if (this.hurt(20, dx / d, dz / d)) k.vel.set((dx / d) * 62, 20, (dz / d) * 62);
        this.audio.slam(palm.x, palm.z);
      }
    } else if (t < CLAW.stay) {
      // stuck
      const at = this.into(_a.copy(this.aim)),
        d = clamp(Math.hypot(at.x, at.z), 40, 62),
        q = Math.atan2(at.x, at.z);
      _c.set(Math.sin(q) * (d - 14), 17, Math.cos(q) * (d - 14));
      _d.set(Math.sin(q) * 0.62, -0.75, Math.cos(q) * 0.62);
      const land = t < CLAW.hit + 0.2;
      this.reach(c, _c, _d, land ? 14 : 10, dt);
      if (!land) c.wrist.x += Math.sin(t * 26) * 9 * dt * smooth(1.2, 1.6, t); // it pulls at it
      c.open = damp(c.open, 0.1, 9, dt);
      this.lean = damp(this.lean, 0.1, 5, dt);
      if (t >= CLAW.hit + 0.2 && t - dt < CLAW.hit + 0.2) {
        const w = this.out(_b.copy(c.wrist).addScaledVector(c.dir, 24));
        this.audio.slam(w.x, w.z);
        this.dust(w.x, w.z, 10, 40, 36);
        this.fx.shock(w.x, this.pos.y + 1, w.z, 34, 0.45, 1.7, 1.1, 0.5);
        game.rig.shake(0.35);
      }
      if (Math.random() < dt * 14) {
        const w = this.out(_b.copy(c.wrist).addScaledVector(c.dir, 24));
        this.dust(w.x, w.z, 6, 1, 14);
      }
    } else {
      this.guard(dt);
      if (t > CLAW.end) this.rest(0.5, 0.9);
      return;
    }
    // the other one stays up
    const i = 1 - this.side;
    this.reach(o, _c.set((i ? -1 : 1) * 27, 13, 30), _d.set((i ? 1 : -1) * 0.2, 0, 1), 5, dt);
  }
  /** First the other claw, quick and short: it snaps at where you are and is back before the great one comes. */
  private feint(dt: number, game: GameManager, c: (typeof this.claws)[number], e: number) {
    const u = this.mt + FEINT,
      k = game.skiff,
      o = this.claws[this.side];
    this.face(k.pos, 1.3, dt);
    this.reach(o, _c.set(-e * 32, 24, 22), _d.set(-e * 0.2, 0.4, 0.8), 5, dt);
    o.open = damp(o.open, 0.9, 6, dt);
    if (u < 0.42) {
      this.reach(c, _c.set(e * 32, 26, 14), _d.set(e * 0.1, 0.35, 0.9), 10, dt);
      c.open = damp(c.open, 1.2, 12, dt);
      if (u < 0.28) this.lead(game, 0, this.aim);
      return;
    }
    if (u - dt < 0.42) {
      this.audio.whoosh(0.5);
      this.give.neck[1] += e * 1.6;
    }
    this.lunge = u < 0.64 ? 9 : 0;
    const base = _b.set(e * 10, 14, 18 + this.give.z[0]),
      dir = _d.copy(this.into(_a.copy(this.aim))).sub(base),
      far = clamp(dir.length() - 18, 12, ARM + FORE - 1),
      out = u < 0.62;
    dir.normalize();
    this.reach(c, _c.copy(base).addScaledVector(dir, out ? far : far * 0.55), dir, out ? 26 : 9, dt);
    c.open = damp(c.open, u > 0.52 && u < 0.72 ? 0 : 0.8, 34, dt);
    const palm = this.out(_b.copy(c.wrist).addScaledVector(c.dir, 19));
    if (!this.spent && u > 0.5 && u < 0.64 && palm.distanceTo(k.pos) < 11) {
      this.spent = true;
      const dx = k.pos.x - this.pos.x,
        dz = k.pos.z - this.pos.z,
        d = Math.hypot(dx, dz) || 1;
      if (this.hurt(10, dx / d, dz / d)) k.vel.set((dx / d) * 44, 12, (dz / d) * 44);
    }
    if (this.mt + dt >= 0) this.spent = false;
  }
  /** Once the tail is up, a boost or a Space move throws it off: it comes down behind the ship, and not where that has got to since. Whoever
      flies on as before is where it was going to strike. `since` is how long that has counted, `t` how long until it strikes. */
  private miss(k: GameManager['skiff'], since: number, t: number, dt: number) {
    if (!this.lost && k.dodgeT > since) return;
    this.lost = this.spent = true;
    if (t > -0.06) this.aim.lerp(k.astern(Math.max(0, t), _b), 1 - Math.exp(-20 * dt));
  }
  /** Two quick ones with the sting before the great one. Out over its head and back round underneath, in a ring, and its body goes with them. */
  private jab(dt: number, game: GameManager) {
    const u = this.mt + JAB * 2,
      k = game.skiff,
      v = (u % JAB) / JAB,
      was = ((u - dt) % JAB) / JAB,
      [a, b, c] = this.bend;
    this.face(k.pos, 1.3, dt);
    this.guard(dt);
    if (v < 0.5) {
      const q = 1 - Math.exp(-13 * dt);
      this.lunge = -5;
      a.lerp(_c.set(0, 44, -62), q);
      b.lerp(_c.set(0, 88, -58), q);
      c.lerp(_c.set(0, 74, -20), q);
      this.spent = this.lost = false;
      if (v < 0.22) this.lead(game, 0, this.aim); // where you are, and not where you will be: these are for whoever hangs still
      else this.miss(k, u, 0.62 * JAB - v * JAB, dt);
      return;
    }
    if (was < 0.5) {
      this.audio.whoosh(0.6);
      this.give.pitch[1] += 1.1;
    }
    if (v < 0.76) this.miss(k, u, 0.62 * JAB - v * JAB, dt);
    const at = this.into(_a.copy(this.aim)),
      r = clamp(Math.hypot(at.x, at.z), 34, STAB.reach - 34),
      q = Math.atan2(at.x, at.z),
      x = Math.sin(q) * r,
      z = Math.cos(q) * r,
      y = clamp(at.y, 14, 70);
    this.lunge = v < 0.76 ? 12 : 0;
    if (v < 0.76) {
      const f = 1 - Math.exp(-30 * dt);
      this.taut = 1;
      a.lerp(_c.set(x * 0.12, 58, -46), f);
      b.lerp(_c.set(x * 0.6, Math.max(60, y + 26), z * 0.6), f);
      c.lerp(_c.set(x, y, z), f);
      this.curve.getPoint(1, _d);
      const tip = this.out(_c.copy(_d));
      if (v > 0.56 && !this.spent && tip.distanceTo(k.pos) < 9) {
        this.spent = true;
        const dx = k.pos.x - this.pos.x,
          dz = k.pos.z - this.pos.z,
          d = Math.hypot(dx, dz) || 1;
        if (this.hurt(10, dx / d, dz / d)) k.vel.set((dx / d) * 40, 4, (dz / d) * 40);
      }
    } else {
      const f = 1 - Math.exp(-14 * dt);
      a.lerp(_c.set(0, 40, -58), f);
      b.lerp(_c.set(x * 0.3, 66, -30), f);
      c.lerp(_c.set(x * 0.4, 34, 14), f); // back low, over its own head
    }
    if (this.mt + dt >= 0) this.spent = false;
  }
  /** The tail goes back, marks a place, and comes down through where you are going to be into the ground. */
  private stabbing(dt: number, game: GameManager) {
    const t = this.mt,
      k = game.skiff,
      [a, b, c] = this.bend,
      held = 1 - smooth(STAB.stay, STAB.end, t),
      d = this.g.den;
    if (t < 0) return this.jab(dt, game);
    // it leans back from the blow, throws itself after it, and then hauls
    this.lunge = t < STAB.tell ? -9 * smooth(0, 0.6, t) : t < STAB.hit + 0.35 ? 13 : t < STAB.stay ? -5 + 7 * Math.sin(t * 7) : 0;
    if (t < STAB.tell) {
      this.face(k.pos, 0.9, dt);
      this.guard(dt);
      const ease = 1 - Math.exp(-6 * dt),
        x = Math.sin(t * 34) * 1.6 * smooth(0.5, 1, t);
      a.lerp(_c.set(0, 46, -66), ease);
      b.lerp(_c.set(x, 98, -62), ease);
      c.lerp(_c.set(x, 86, -14), ease);
      if (t < STAB.lock && !this.lost) this.lead(game, STAB.hit - 0.12 - STAB.lock, this.aim);
      this.miss(k, t - 0.35, STAB.hit - 0.12 - t, dt);
      // a ring of sand jumps where it will come down
      const y = this.g.height(this.aim.x, this.aim.z);
      this.g.mounds[2].set(this.aim.x, this.aim.z, 15, 3.4 * smooth(0.3, 1, t));
      for (let i = 0; i < 2; i++) {
        const q = rand(TAU);
        this.fx.puff(this.aim.x + Math.cos(q) * 10, y + 1, this.aim.z + Math.sin(q) * 10, 0, rand(8, 26), 0, rand(0.3, 0.7), rand(1, 2.2), 0.95, 0.68, 0.36);
      }
    } else if (held > 0) {
      if (t - dt < STAB.tell) this.audio.whoosh(1);
      if (t < STAB.hit) this.miss(k, t - 0.35, STAB.hit - 0.12 - t, dt);
      const go = clamp((t - STAB.tell) / (STAB.hit - STAB.tell), 0, 1),
        fall = clamp(dt / Math.max(dt, lerp(STAB.tell, STAB.hit, 0.7) - t), 0, 1), // it can be seen on its way
        at = this.into(_a.set(this.aim.x, 0, this.aim.z));
      // no further than it reaches, and not through itself
      const r = clamp(Math.hypot(at.x, at.z), 34, STAB.reach - 30),
        q = Math.atan2(at.x, at.z),
        x = Math.sin(q) * r,
        z = Math.cos(q) * r,
        through = this.into(_b.copy(this.aim)),
        ease = held < 1 ? 5 * dt : go < 1 ? clamp(dt / Math.max(dt, STAB.hit - t), 0, 1) : 0.5;
      if (held < 1) this.swing(0, dt);
      else {
        a.lerp(_c.set(x * 0.12, 60, -52 + z * 0.1), ease);
        b.lerp(_c.set(x * 0.72, go < 0.7 ? Math.max(58, through.y + 26) : 56, z * 0.72), ease);
        c.lerp(_c.set(x, go < 0.7 ? Math.max(12, through.y) : 13, z), go < 0.7 ? fall : ease);
      }
      if (go > 0.2 && t < STAB.hit + 0.12 && !this.spent) {
        // all of it that comes down hits
        this.curve.getPoint(1, _d);
        const tip = this.out(_c.copy(_d));
        for (let i = 0; i < 4; i++) {
          const w = _b.copy(tip);
          w.y -= i * 5;
          if (w.distanceTo(k.pos) > 9.5) continue;
          this.spent = true;
          const dx = k.pos.x - this.pos.x,
            dz = k.pos.z - this.pos.z,
            f = Math.hypot(dx, dz) || 1;
          if (this.hurt(20, dx / f, dz / f)) k.vel.set((dx / f) * 40, -10, (dz / f) * 40);
          break;
        }
      }
      if (t >= STAB.hit && t - dt < STAB.hit) {
        const w = this.out(_b.set(x, 0, z));
        this.audio.slam(w.x, w.z);
        this.dust(w.x, w.z, 11, 56, 44);
        this.fx.shock(w.x, d.floor(w.x, w.z) + 1, w.z, 44, 0.5, 1.9, 1.2, 0.5);
        game.rig.shake(w.distanceTo(k.pos) < 70 ? 0.5 : 0.28);
        this.audio.stagger();
      }
      this.g.mounds[2].w = damp(this.g.mounds[2].w, t < STAB.hit ? 3 : -2.4 * held, 12, dt);
      if (t > STAB.hit && held === 1) {
        // it hauls at the sting with its claws in the sand
        const pull = Math.sin(t * 9) * smooth(STAB.hit + 0.4, STAB.hit + 1, t);
        this.lean = damp(this.lean, 0.08 + pull * 0.05, 8, dt);
        this.claws.forEach((o, i) => {
          const e = i ? -1 : 1;
          if (o.mark.hp <= 0) return this.hang(o, e, dt);
          this.reach(o, _c.set(e * 31, 15 + pull * 1.5, 30), _d.set(e * 0.3, -0.62, 0.8), 7, dt);
          o.open = damp(o.open, 0.6 + 0.3 * pull, 6, dt);
        });
        if (Math.random() < dt * 20) this.dust(this.aim.x, this.aim.z, 7, 1, 16);
      }
    }
    if (t > STAB.end) {
      this.g.mounds[2].w = 0;
      this.rest(0.4, 0.9);
    }
  }
  /** The sting swells with it, and then it swings it across where you are flying. */
  private spraying(dt: number, game: GameManager) {
    const t = this.mt,
      k = game.skiff,
      [a, b, c] = this.bend,
      ease = 1 - Math.exp(-6 * dt);
    this.face(k.pos, 0.7, dt);
    this.guard(dt);
    this.swell = damp(this.swell, t < SPRAY.end ? smooth(0, SPRAY.tell, t) : 0, 8, dt);
    const u = clamp((t - SPRAY.tell) / (SPRAY.end - SPRAY.tell), 0, 1),
      e = this.side ? -1 : 1,
      fan = t < SPRAY.tell || t > SPRAY.end ? 0 : lerp(-1, 1, u) * e;
    a.lerp(_c.set(0, 42, -54), ease);
    b.lerp(_c.set(fan * 14, 92, -40), ease);
    c.lerp(_c.set(fan * 24, 74, t < SPRAY.tell ? -8 : 10), ease);
    const tip = this.barb.localToWorld(_a.set(0, -10, 17));
    if (t < SPRAY.tell) {
      for (let i = 0; i < 2; i++) {
        _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(11);
        this.fx.spark(tip.x + _b.x, tip.y + _b.y, tip.z + _b.z, _b.x * -3, _b.y * -3, _b.z * -3, 0.32, 0.2, 0.8, 2.3, 0.2, 0, 0);
      }
      if (t - dt < 0.05) this.side = Math.random() < 0.5 ? 0 : 1;
    } else if (t < SPRAY.end && this.shot < u * SPRAY.n) {
      this.shot++;
      // a string of it across your way: the gaps are where the string has not got to yet
      const far = tip.distanceTo(k.pos),
        time = clamp(far / 112, 0.3, 1.5);
      this.lead(game, time * 0.9, _b);
      _d.copy(_b).sub(tip).normalize();
      const x = _d.z,
        z = -_d.x,
        off = Math.min(1, Math.abs(fan) * 3), // the middle of the string is aimed true, or it would now and then go by whoever stays put
        w = fan * 46 + rand(-4, 4) * off;
      _b.x += x * w;
      _b.z += z * w;
      _b.y += Math.sin(this.shot * 1.9) * 10 * off;
      const d = this.g.den,
        low = d.floor(_b.x, _b.z) + 9;
      _b.y = clamp(_b.y, low, d.top(_b.x, _b.z) - 16);
      this.venom.spit(tip, _b, 112);
      this.audio.spit();
      // each one kicks
      this.give.wz[1] -= 70;
      this.give.wy[1] += 40;
      this.give.sting[1] -= 9;
      this.give.pitch[1] += 0.25;
      this.give.hoist[1] -= 0.8;
    }
    if (t > SPRAY.rest) this.rest(0.4, 0.8);
  }
  /** Head down, straight at you and on until something stops it. The something is the side of the den. */
  private charging(dt: number, game: GameManager) {
    const t = this.mt,
      k = game.skiff,
      p = this.pos;
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1;
      if (c.mark.hp <= 0) return this.hang(c, e, dt);
      this.reach(c, _c.set(e * 30, 20, 26), _d.set(e * 0.3, 0.2, 1), 6, dt);
    });
    this.swing(Math.sin(t * 16) * 8, dt, 7);
    if (t < CHARGE.tell) {
      // it paws the ground, and does not take its eyes off you until the last moment
      const quick = t < CHARGE.tell - 0.2 ? 2 : 0;
      this.face(k.pos, quick, dt);
      this.lean = damp(this.lean, 0.16, 6, dt);
      this.pace = -10 * smooth(0, 0.3, t) * smooth(CHARGE.tell, CHARGE.tell - 0.3, t);
      this.step(this.pace, dt);
      const e = Math.random() < 0.5 ? -1 : 1,
        w = this.out(_a.set(e * 18, 0, -16));
      if (Math.random() < dt * 20) this.dust(w.x, w.z, 6, 2, 24);
      this.dig = 1; // both front pairs of legs throw the sand out behind it
      this.lunge = -8 * smooth(0.2, 0.9, t);
      if (t - dt < 0.1 && t >= 0.1) this.audio.shriek();
      return;
    }
    this.pace = damp(this.pace, CHARGE.speed, 5, dt);
    this.lean = damp(this.lean, 0.1, 6, dt);
    const wall = this.step(this.pace, dt);
    for (let i = 0; i < 3; i++) {
      const w = this.out(_a.set(rand(-26, 26), 0, rand(-30, 20)));
      this.dust(w.x, w.z, 4, 1, 20);
    }
    game.rig.hold(0.16 * smooth(150, 40, k.pos.distanceTo(p)));
    if (!this.spent) {
      const at = this.into(_a.copy(k.pos));
      if (Math.abs(at.x) < 27 && at.z > -26 && at.z < 40 && at.y < 34) {
        this.spent = true;
        const e = Math.sign(at.x) || 1,
          C = Math.cos(this.yaw),
          S = Math.sin(this.yaw);
        if (this.hurt(24, C * e, -S * e)) k.vel.set(C * e * 55 + S * 20, 34, -S * e * 55 + C * 20);
        this.audio.slam(p.x, p.z);
      }
    }
    // it has to be on its way out to be stopped by the side
    if (!wall && t < 5) return;
    const w = this.out(_a.set(0, 14, 42));
    this.audio.slam(w.x, w.z);
    this.audio.boom(w.x, w.z);
    this.audio.crumble();
    game.rig.shake(0.75);
    this.fx.shock(w.x, w.y, w.z, 90, 0.8, 1.9, 1.3, 0.7, false);
    for (let i = 0; i < 60; i++) this.fx.shard(w.x + rand(-16, 16), w.y + rand(-10, 26), w.z + rand(-16, 16), rand(-30, 30), rand(0, 34), rand(-30, 30), rand(1, 2.4), rand(0.8, 3), 0.6, 0.38, 0.24);
    for (let i = 0; i < 40; i++) this.fx.puff(w.x + rand(-20, 20), w.y + rand(-12, 26), w.z + rand(-20, 20), rand(-20, 20), rand(-4, 20), rand(-20, 20), rand(0.8, 1.8), rand(2.4, 5), 0.78, 0.54, 0.32);
    this.shake(game, this.goal === 'heart' ? 15 : 10);
    this.audio.stagger();
    this.go('dazed');
  }
  /** Brings the roof down: some of it anywhere, and some of it where you are going. */
  private shake(game: GameManager, n: number) {
    const d = this.g.den,
      p = this.pos;
    for (let i = 0; i < n; i++) {
      const wait = 0.15 + (i / n) * 3;
      if (i % 3) {
        const a = rand(TAU),
          r = Math.sqrt(Math.random()) * (d.r - 20);
        this.rubble.drop(d.x + Math.sin(a) * r, d.z + Math.cos(a) * r, wait);
      } else {
        // round the place that anybody would shoot at it from
        const a = this.yaw + Math.PI + rand(-1.2, 1.2),
          r = rand(38, 78);
        this.rubble.drop(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, wait);
      }
    }
    this.lead(game, 2.1, _b);
    this.rubble.drop(_b.x, _b.z, 0);
  }
  /** It has knocked itself silly. */
  private dazed(dt: number) {
    const t = this.mt,
      T = TIME.value,
      down = smooth(0, 0.35, t) * smooth(this.stun + CHARGE.up, this.stun, t);
    this.pace = 0;
    if (Math.random() < dt * 3.5 * down) {
      this.give.roll[1] += rand(-0.7, 0.7);
      this.give.neck[1] += rand(-1.6, 1.6);
      this.give.sting[1] += rand(-9, 9);
    }
    this.depth = damp(this.depth, 5.5 * down, 9, dt);
    this.lean = damp(this.lean, 0.13 * down + 0.02 * Math.sin(T * 5), 8, dt);
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1;
      this.reach(c, _c.set(e * 33, 7 + 5 * (1 - down), 20), _d.set(e * 0.6, -0.1, 0.8), 6, dt);
      c.open = damp(c.open, 0.6, 5, dt);
    });
    // the tail hangs down beside it, with the sting where it can be got at
    const [a, b, c] = this.bend,
      k = 1 - Math.exp(-5 * dt);
    if (down > 0.5) {
      a.lerp(_c.set(10, 38, -52), k);
      b.lerp(_c.set(40, 52, -52), k);
      c.lerp(_c.set(50 + Math.sin(T * 2) * 3, 21, -28), k);
    } else this.swing(0, dt);
    if (Math.random() < dt * 9) {
      const q = this.out(_a.set(rand(-9, 9), 26, rand(6, 24)));
      this.fx.spark(q.x, q.y, q.z, rand(-8, 8), rand(2, 9), rand(-8, 8), rand(0.5, 1), 0.2, 2, 1.6, 3.4, -2, 1);
    }
    if (t > this.stun + CHARGE.up) this.rest(0.5, 0.9);
  }
  /** Rears up and comes down with all of its weight. The sand goes out from it in a wave, and only the air over that is safe. */
  private stomping(dt: number, game: GameManager) {
    const t = this.mt,
      up = t < STOMP.tell;
    // its arms go up and wide, as they do to look big, and come down with it
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1;
      if (c.mark.hp <= 0) return this.hang(c, e, dt);
      this.reach(c, up ? _c.set(e * 36, 40, 18) : _c.set(e * 30, 12, 40), _d.set(e * (up ? 0.35 : -0.1), up ? 0.9 : -0.35, up ? 0.5 : 1), up ? 7 : 20, dt);
      c.open = damp(c.open, up ? 1.25 : 0.1, up ? 8 : 26, dt);
    });
    this.lunge = up ? -7 : 5;
    this.swing(0, dt);
    if (t < STOMP.tell) {
      this.face(game.skiff.pos, 1, dt);
      this.lean = damp(this.lean, -0.34, 7, dt);
      this.depth = damp(this.depth, -7, 6, dt);
    } else {
      this.lean = damp(this.lean, 0.08, 16, dt);
      this.depth = damp(this.depth, 0, 18, dt);
      if (t - dt < STOMP.tell) {
        const p = this.pos;
        this.waveR = 24;
        this.spent = false;
        this.audio.slam(p.x, p.z);
        game.rig.shake(0.5);
        this.fx.shock(p.x, p.y + 2, p.z, STOMP.far * 2, STOMP.wave, 2, 1.3, 0.6);
        this.dust(p.x, p.z, 30, 40, 30);
      }
      if (t > STOMP.end) this.rest(0.3, 0.7);
    }
  }
  private wave(dt: number, game: GameManager) {
    if (this.waveR < 0) return;
    const p = this.pos,
      k = game.skiff,
      d = this.g.den;
    this.waveR += (STOMP.far / STOMP.wave) * dt;
    for (let i = 0; i < 9; i++) {
      const a = rand(TAU),
        x = p.x + Math.sin(a) * this.waveR,
        z = p.z + Math.cos(a) * this.waveR;
      if (d.has(x, z)) this.fx.puff(x, d.floor(x, z) + 1, z, Math.sin(a) * 30, rand(10, 30), Math.cos(a) * 30, rand(0.35, 0.8), rand(2, 4.4), 0.95, 0.68, 0.38);
    }
    const dx = k.pos.x - p.x,
      dz = k.pos.z - p.z,
      far = Math.hypot(dx, dz) || 1;
    if (Math.abs(far - this.waveR) < 7 && k.pos.y - d.floor(k.pos.x, k.pos.z) < STOMP.high && this.hurt(12, dx / far, dz / far)) k.vel.set((dx / far) * 44, 34, (dz / far) * 44);
    if (this.waveR > STOMP.far) this.waveR = -1;
  }
  private rest(a: number, b: number) {
    this.go('walk');
    this.regard.set(this.yaw);
    this.restT = rand(a, b) + 0.5;
    this.swell = 0;
  }
  /** The void lets go of it. The black shell bursts off, plate after plate, and what was in it goes up through the roof; then it lies there. And then
      it opens its eyes, shakes the last of that off, and stands up as what it is. */
  private freeing(dt: number, game: GameManager) {
    const t = this.t,
      p = this.pos,
      flat = smooth(2.4, 3, t) * smooth(4.7, 4.1, t),
      tall = smooth(4.5, 5.2, t) * smooth(7.6, 6.6, t);
    this.lids01 = damp(this.lids01, t < 2.4 ? 1 : 0, t < 2.4 ? 9 : 3, dt);
    this.lean = damp(this.lean, -0.2 * smooth(0, 0.8, t) * smooth(3, 2.2, t) + 0.14 * flat - 0.1 * tall, 4, dt);
    this.depth = t < 2.4 ? -5 * smooth(0, 0.9, t) : lerp(-5 * smooth(2.9, 2.4, t), 7.5, flat);
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1;
      this.reach(c, _c.set(e * (36 - 4 * tall), lerp(26, 8, smooth(2.2, 3, t)) + 22 * tall, 12 + 12 * tall), _d.set(e * (0.6 - 0.5 * tall), lerp(0.6, -0.06, smooth(2.2, 3, t)) + 0.7 * tall, 0.6), 5, dt);
      c.open = damp(c.open, tall > 0.5 ? 0.6 + 0.6 * Math.sin(t * 9 + i * 2) : t < 2.4 ? 1.1 : 0.2, 9, dt);
    });
    if (flat > 0.4) {
      const k = 1 - Math.exp(-5 * dt);
      this.bend[0].lerp(_c.set(14, 26, -54), k);
      this.bend[1].lerp(_c.set(46, 30, -52), k);
      this.bend[2].lerp(_c.set(54, 17, -18), k);
    } else this.swing(Math.sin(t * 9) * 22 * smooth(3, 2, t), dt, t < 3 ? 7 : 4);
    if (t < 3.1 && Math.random() < dt * 40) {
      const q = this.out(_a.set(rand(-9, 9), rand(16, 25), rand(-26, 22)));
      this.fx.spark(q.x, q.y, q.z, rand(-6, 6), rand(26, 70), rand(-6, 6), rand(0.9, 1.8), rand(0.2, 0.5), 1.6, 0.8, 3.2, -10, 0.6);
      this.fx.puff(q.x, q.y, q.z, rand(-5, 5), rand(14, 34), rand(-5, 5), rand(0.7, 1.4), rand(2, 4), 0.1, 0.05, 0.2);
    }
    for (const at of [0.5, 1.1, 1.6, 2.1, 2.5]) {
      if (t < at || t - dt >= at) continue;
      const q = _b.set(rand(-9, 9), 20, 22 - at * 18);
      this.wreck(q, 34);
      this.out(q);
      this.fx.flash(q.x, q.y, q.z, 16, 0.3, 1.8, 1.1, 3);
      this.audio.boom(q.x, q.z);
      game.rig.shake(0.35);
    }
    if (t >= 3 && t - dt < 3) {
      this.audio.slam(p.x, p.z);
      this.dust(p.x, p.z, 44, 80, 34);
      this.fx.shock(p.x, p.y + 2, p.z, 180, 1.2, 2.6, 1.8, 0.7);
      game.rig.shake(0.6);
    }
    if (t >= 4.2 && t - dt < 4.2) this.shudder(1);
    if (t <= 7.6) return;
    this.turnTo('freed');
    // out of the middle, which is wanted for something else, to the side it is nearest to
    const d = this.g.den,
      dx = p.x - d.x,
      dz = p.z - d.z,
      k = game.skiff.pos,
      its = Math.atan2(k.x - d.x, k.z - d.z),
      out = Math.hypot(dx, dz) > 12 ? Math.atan2(dx, dz) : its + 2,
      by = wrapAngle(out - its),
      a = Math.abs(by) < 1.1 ? its + 1.1 * (by < 0 ? -1 : 1) : out; // but not on top of the ship
    this.nook.set(d.x + Math.sin(a) * NOOK, 0, d.z + Math.cos(a) * NOOK);
    this.g.bulk = (x, y, z) => this.felt(x, y, z);
  }
  /** Where in the den it settles down. */
  private readonly nook = new THREE.Vector3();
  /** Free, and still in the den: it goes to one side of it and lies down in the light, and looks at whoever is there. */
  private staying(dt: number, game: GameManager) {
    const p = this.pos,
      k = game.skiff,
      near = k.pos.distanceTo(p) < 130 && k.speed < 80;
    this.fright(dt);
    let go = 0,
      deep = 0;
    if (this.shy > 0) {
      deep = LOW;
      this.cower(dt);
    } else if (this.t < 26 && Math.hypot(this.nook.x - p.x, this.nook.z - p.z) > 9) {
      const off = this.face(this.nook, 1, dt);
      go = off < 0.8 ? 1 : 0;
      this.ease(dt);
    } else {
      // whoever is there first, and otherwise the light in the middle
      const off = this.face(near ? k.pos : _a.set(this.g.den.x, 0, this.g.den.z), 0.7, dt),
        turn = this.t % 21;
      this.heed = damp(this.heed, +near, 3, dt);
      if (near && off < 1.2 && turn < 9) {
        this.guard(dt, 1.35);
        this.swing(12 * Math.sin(TIME.value * 2.1), dt, 3);
      } else if (turn < 14) this.groom(dt);
      else {
        deep = LOW;
        this.doze(dt);
      }
    }
    this.depth = damp(this.depth, deep, 2.4, dt);
    this.lean = damp(this.lean, 0, 3, dt);
    this.amble(go, dt);
    p.y = damp(p.y, this.g.den.floor(p.x, p.z), 5, dt);
  }
  /** Shakes itself, and whatever lay on it goes flying. */
  private shudder(k: number) {
    this.give.roll[1] += 2.6 * k;
    this.give.rump[1] -= 3 * k;
    this.give.neck[1] += 2.4 * k;
    this.give.sting[1] += 12 * k;
    this.audio.tread(this.pos.x, this.pos.z, 2);
    for (let i = 0; i < 60 * k; i++) {
      const q = this.out(_a.set(rand(-15, 15), rand(14, 26), rand(-30, 26)));
      this.fx.puff(q.x, q.y, q.z, rand(-18, 18), rand(2, 16), rand(-18, 18), rand(0.6, 1.4), rand(1.2, 2.8), 0.9, 0.64, 0.38);
    }
  }

  /* ---------- its own life ---------- */
  /** At the pools, once the desert is free. `under` leaves it in the sand there until it is called `up`. */
  settle(under = false) {
    this.reset();
    this.shutting = true; // what the storm filled stays filled
    this.g.den.shut = 1;
    for (const m of this.marks) m.hp = 0;
    this.day.begin(this.pos);
    this.pos.y = this.ground(this.pos.x, this.pos.z);
    this.yaw = this.yaw0 = this.g.at(this.g.main.along(this.pos.x, this.pos.z, -385)).yaw + 0.5; // toward whoever comes in
    this.turnTo('free');
    this.upT = under ? -1e9 : 60;
    this.depth = under ? DEEP.gone : 0;
    this.root.visible = !under;
    this.plant();
    this.g.bulk = (x, y, z) => this.felt(x, y, z);
  }
  /** Something is where it is. If that isn't the ship itself, it was shot at. */
  private felt(x: number, y: number, z: number) {
    if (!this.root.visible || this.within(x, y, z, 0.96) >= 1) return false;
    const k = this.game?.skiff;
    if (k && k.pos.distanceToSquared(_h.set(x, y, z)) > 200) this.prod = true;
    return true;
  }
  private fright(dt: number) {
    if (this.prod) {
      this.prod = false;
      if (this.shy <= 0) {
        this.audio.stagger();
        this.give.z[1] -= 26;
      }
      this.shy = 3.2;
    }
    this.shy -= dt;
  }
  private amble(go: number, dt: number) {
    const p = this.pos;
    this.pace = damp(this.pace, go * 21, 7, dt);
    this.slip = damp(this.slip, 0, 6, dt);
    p.x += Math.sin(this.yaw) * this.pace * dt;
    p.z += Math.cos(this.yaw) * this.pace * dt;
  }
  /** On its way somewhere: birds get out of its way. */
  get afoot() {
    return this.mode === 'free' && this.about && this.pace > 5;
  }
  /** Whether it is out where it can be seen. */
  get about() {
    return this.upT >= 0;
  }
  /** It digs itself out, from right down in the sand. */
  up() {
    this.upT = this.digT = 0;
    this.root.visible = true;
    this.depth = DIG.lies;
    this.plant();
    // folded up small
    for (const [i, c] of this.claws.entries()) {
      c.wrist.set(i ? -12 : 12, -25, 20);
      c.dir.set(0, -1, 0.1).normalize();
      c.open = 0;
    }
    this.bend[0].set(0, 15, -40);
    this.bend[1].set(-12, 14, -38);
    this.bend[2].set(-14, 13, -26);
  }
  /** Sand that goes up in big soft heaps, as it does round something of this size. */
  private plume(x: number, z: number, r: number, n: number, up: number) {
    const y = this.g.height(x, z);
    for (let i = 0; i < n; i++) {
      const q = rand(TAU),
        d = Math.sqrt(Math.random()) * r,
        c = Math.cos(q),
        s = Math.sin(q);
      this.fx.puff(x + c * d, y + rand(0, 3), z + s * d, c * rand(2, 11), rand(up * 0.35, up), s * rand(2, 11), rand(0.9, 1.9), rand(3.6, 7.5), 0.93, 0.68, 0.4);
      if (i % 2) this.fx.shard(x + c * d, y + 2, z + s * d, c * rand(3, 16), rand(up * 0.7, up * 1.7), s * rand(3, 16), rand(1, 1.9), rand(0.5, 1.7), 0.8, 0.52, 0.28);
    }
  }
  /** Something moves under there, 0 to 1: the sand trembles, lifts a little and runs off. */
  stir(k: number, dt: number) {
    const { x, z } = this.pos;
    this.g.mounds[0].set(x, z, 40, k * (3.4 + 0.5 * Math.sin(this.t * 23) + 0.9 * Math.sin(this.t * 3.1)));
    if (Math.random() < dt * 9 * k) this.dust(x + rand(-20, 20), z + rand(-20, 20), 7, 1, 9);
    if (k > 0.5) this.sound(dt, 0.6);
  }
  /** Out of the sand by its own strength, one part after another. */
  private unearth(dt: number) {
    const was = this.digT,
      t = (this.digT += dt),
      p = this.pos,
      now = (at: number) => was < at && t >= at,
      k = 1 - Math.exp(-9 * dt);
    // the sand goes up with it, and runs down again as it comes through
    this.g.mounds[0].set(p.x, p.z, 40, (4 + 8 * smooth(0, DIG.claws[0], t) + 0.5 * Math.sin(t * 29) * smooth(DIG.hauls[2], DIG.hauls[0], t)) * smooth(DIG.shake, DIG.hauls[0], t));
    if (t < DIG.shake && Math.random() < dt * 22) this.plume(p.x + rand(-30, 30), p.z + rand(-32, 32), 5, 1, 9 + 6 * smooth(0, 2, t));
    if (t < DIG.hauls[2]) this.sound(dt, 1);
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1,
        on = t - DIG.claws[i];
      if (on < 0) return;
      if (now(DIG.claws[i] + 0.06)) {
        const q = this.out(_a.set(e * 22, 0, 24));
        this.plume(q.x, q.z, 7, 16, 34);
        this.audio.crack(q.x, q.z);
      }
      if (on < 0.62) {
        // straight up through it, wide open
        this.reach(c, _c.set(e * 22, this.depth + 17, 24), _d.set(e * 0.15, 1, 0.12), 13, dt);
        c.open = damp(c.open, on > 0.34 ? 1.25 : 0.1, 12, dt);
      } else if (t < DIG.shake) {
        // down on the sand, and it pulls. The one that has nothing to do yet waits for the other
        this.reach(c, _c.set(e * (27 + 3 * smooth(DIG.hauls[0], DIG.hauls[2], t)), this.depth + 5, 20), _d.set(e * 0.5, -0.3, 1), 15, dt);
        c.open = damp(c.open, 0.7, 9, dt);
        if (now(DIG.claws[i] + 0.8)) {
          const q = this.out(_a.set(e * 32, 0, 32));
          this.plume(q.x, q.z, 9, 9, 14);
          this.audio.tread(q.x, q.z, 3);
        }
      }
    });
    for (const [i, at] of DIG.hauls.entries()) {
      if (!now(at)) continue;
      // it rocks from side to side to get free, and tips back with every pull
      this.give.roll[1] += (i % 2 ? -1 : 1) * 2.4;
      this.give.pitch[1] -= 1.5;
      this.give.nod[1] -= 2;
      this.plume(p.x, p.z, 32, 24, 20 + 4 * i);
      this.audio.burrow(p.x, p.z, 1.4);
      this.audio.tread(p.x, p.z, 2);
    }
    const [a, b, c] = DIG.hauls,
      deep = lerp(lerp(lerp(DIG.lies, 15, smooth(a, a + 0.6, t)), 6, smooth(b, b + 0.6, t)), 0, smooth(c, c + 0.65, t));
    this.depth = lerp(this.depth, Math.min(this.depth, deep), k);
    this.dig = +(t > a + 0.4 && t < c + 0.4);
    if (now(DIG.tail)) {
      const q = this.out(_a.set(-6, 0, -44));
      this.plume(q.x, q.z, 9, 18, 40);
      this.give.wx[1] += 90;
      this.give.sting[1] += 14;
      this.audio.crack(q.x, q.z);
    }
    if (t > DIG.tail) this.swing(16 * Math.sin((t - DIG.tail) * 3) * smooth(DIG.end, DIG.tail, t), dt, 7);
    if (now(DIG.shake)) {
      this.shudder(1.4);
      this.plume(p.x, p.z, 30, 18, 16);
    }
    if (t > DIG.stretch - 0.3) {
      // into the sun with all of it: claws wide, tail as high as it goes
      const up = smooth(DIG.stretch - 0.3, DIG.stretch + 0.4, t) * smooth(DIG.end, DIG.end - 0.6, t);
      this.claws.forEach((c, i) => {
        const e = i ? -1 : 1;
        this.reach(c, _c.set(e * (25 + 9 * up), 13 + 22 * up, 32 - 4 * up), _d.set(e * (0.75 * up - 0.24), 0.05 + 0.85 * up, 1 - 0.3 * up), 7, dt);
        c.open = damp(c.open, 0.3 + 0.95 * up, 8, dt);
      });
      this.lean = damp(this.lean, -0.1 * up, 5, dt);
      this.bend[1].y += 9 * up * k;
      this.bend[2].y += 16 * up * k;
    }
    if (t < DIG.end) return;
    this.digT = -1;
    this.g.mounds[0].w = 0;
  }
  private living(dt: number, game: GameManager) {
    if (!this.about) return;
    const { day: d, pos: p } = this,
      k = game.skiff,
      far = k.pos.distanceTo(p),
      playing = game.phase === 'PLAYING';
    this.upT += dt;
    this.root.visible = this.fx.eye.distanceToSquared(p) < 900 * 900; // its legs and tail would be drawn from anywhere, even behind the lens
    // who is that? It has a look at whoever stays about, until it has seen enough
    const by = playing && far < 125 && k.speed < 75;
    this.fright(dt);
    if (by && this.heedT < 9) this.heedT += dt;
    else if (this.heedT > 0) this.heedT = this.heedT >= 9 && this.heedT < 22 ? this.heedT + dt : 0;
    const look = by && this.heedT > 0.3 && this.heedT < 9;
    this.heed = damp(this.heed, +look, 3, dt);
    p.y = damp(p.y, this.ground(p.x, p.z), 5, dt); // the sand it heaves up itself does not lift it
    if (this.digT >= 0) {
      this.unearth(dt);
      this.turn = damp(this.turn, 0, 4, dt);
      this.amble(0, dt);
      return;
    }
    let deep = 0,
      go = 0;
    if (this.shy > 0) {
      deep = LOW;
      this.cower(dt);
    } else if (look && d.now !== 'walk') {
      // on its way it only turns its head, or somebody who flies along with it would never see it go anywhere
      this.face(k.pos, 0.9, dt);
      this.guard(dt, 1.35);
      this.swing(12 * Math.sin(TIME.value * 2.1), dt, 3);
    } else {
      if ((d.left -= dt) < 0) {
        d.next(p);
      }
      if (d.now === 'walk') go = this.stroll(dt);
      else if (d.now === 'drink') {
        const w = d.water,
          at = this.out(_a.set(0, 0, 40)),
          wet = shore(at.x, at.z);
        this.face(w, 0.6, dt);
        if (wet > 0) {
          go = Math.min(1, wet / 12) * 0.8 + 0.1;
          this.ease(dt);
        } else this.sip(dt);
      } else if (d.now === 'groom') this.groom(dt);
      else {
        deep = LOW;
        this.doze(dt);
      }
    }
    this.lean = damp(this.lean, d.now === 'drink' && !look ? 0.07 : 0, 3, dt);
    this.depth = damp(this.depth, deep, 2.4, dt);
    if (!go && !look) this.turn = damp(this.turn, 0, 4, dt);
    this.amble(go, dt);
  }
  /** How high the ground is at the oasis, wherever the ship may be: `height` looks from there, and from far off it finds another part of the desert. */
  ground(x: number, z: number) {
    return Math.max(this.g.ground(x, z, -385), crag(x, z));
  }
  /** On to the next place, a few quick steps at a time. How fast. */
  private stroll(dt: number) {
    const d = this.day,
      p = this.pos,
      off = this.face(d.to, 0.8, dt),
      to = Math.hypot(d.to.x - p.x, d.to.z - p.z);
    this.ease(dt);
    if (to < 14) {
      d.there(p);
      return 0;
    }
    if ((this.burstT -= dt) < 0) {
      this.going = !this.going;
      this.burstT = this.going ? rand(2, 4.5) : rand(0.3, 0.8);
    }
    return this.going && off < 0.9 ? 1 : 0;
  }
  /** On its way, or just standing: claws half out in front of it, tail over its back. */
  private ease(dt: number) {
    const T = TIME.value;
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1,
        w = Math.sin(T * 1.4 + i * 2.4);
      this.reach(c, _c.set(e * 25, 13 + 2 * w, 32 + 3 * w), _d.set(e * -0.24, 0.04 + 0.05 * w, 1), 4, dt);
      c.open = damp(c.open, 0.3 + 0.2 * w, 4, dt);
    });
    this.swing(clamp(this.turn * 14, -12, 12), dt, 2.6);
  }
  /** Flat on the warm sand, with its tail laid round it to one side, as they rest. */
  private doze(dt: number) {
    const T = TIME.value,
      k = 1 - Math.exp(-2 * dt),
      sand = Math.min(this.depth, 14);
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1;
      this.reach(c, _c.set(e * 22, 8 + sand * 0.3, 32), _d.set(e * -0.42, -0.05, 1), 3, dt);
      c.open = damp(c.open, 0.1 + 0.06 * Math.sin(T * 0.9 + i), 2, dt);
    });
    this.bend[0].lerp(_c.set(-20, 17 + sand, -56), k);
    this.bend[1].lerp(_c.set(-58, 13 + sand, -50), k);
    this.bend[2].lerp(_c.set(-52, 12 + sand + Math.sin(T * 0.8), -10), k);
  }
  /** One claw and then the other is drawn through its mouth. */
  private groom(dt: number) {
    const T = TIME.value,
      one = Math.sin(T * 0.9) > 0 ? 0 : 1;
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1,
        w = Math.sin(T * 4.6);
      if (i === one) this.reach(c, _c.set(e * (17 + 2 * w), 13 + w, 52 - 4 * w), _d.set(e * -0.5, -0.06, -0.8), 3.4, dt);
      else this.reach(c, _c.set(e * 26, 9, 30), _d.set(e * -0.2, -0.04, 1), 3, dt);
      c.open = damp(c.open, i === one ? 0.5 + 0.4 * w : 0.15, 6, dt);
    });
    this.swing(4, dt, 2);
    // in the lake it is a wash
    if (this.mode !== 'free' || Math.random() > dt * 14) return;
    const q = this.out(_a.copy(this.claws[one].wrist));
    if (shore(q.x, q.z) < 0) this.fx.puff(q.x + rand(-5, 5), this.pos.y + rand(3, 12), q.z + rand(-5, 5), rand(-5, 5), rand(1, 8), rand(-5, 5), rand(0.4, 0.8), rand(0.5, 1.2), 0.9, 0.97, 1);
  }
  /** Its head goes down to the water, and its claws stand in it. */
  private sip(dt: number) {
    const T = TIME.value;
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1,
        w = Math.sin(T * 1.7 + i * 2);
      this.reach(c, _c.set(e * 27, 9 + w, 38), _d.set(e * -0.3, -0.16 + 0.05 * w, 1), 3, dt);
      c.open = damp(c.open, 0.35 + 0.3 * w, 5, dt);
    });
    this.give.nod[1] += 3.4 * Math.max(0, Math.sin(T * 2.4)) * dt;
    this.swing(5 * Math.sin(T * 0.7), dt, 2);
    if (Math.random() < dt * 5) {
      const q = this.out(_a.set(rand(-4, 4), 0, 38));
      this.fx.puff(q.x, this.pos.y + 1, q.z, rand(-4, 4), rand(2, 7), rand(-4, 4), rand(0.4, 0.8), rand(0.5, 1.1), 0.9, 0.97, 1);
    }
  }
  /** Behind its claws, low down, until that is over. */
  private cower(dt: number) {
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1;
      this.reach(c, _c.set(e * 21, 19, 39), _d.set(e * -0.92, 0.22, 0.12), 9, dt);
      c.open = damp(c.open, 0, 9, dt);
    });
    const k = 1 - Math.exp(-6 * dt);
    this.bend[0].lerp(_c.set(0, 34, -48), k);
    this.bend[1].lerp(_c.set(0, 52, -34), k);
    this.bend[2].lerp(_c.set(0, 40, 0), k);
  }
  /** Nobody flies through it. */
  private push(game: GameManager) {
    const k = game.skiff;
    if (k.phased) return;
    const f = this.within(k.pos.x, k.pos.y, k.pos.z, 1.16);
    if (f >= 1 || f < 0.05) return;
    const p = this.into(_a.copy(k.pos)),
      n = _b.set(p.x / BODY[0] ** 2, (p.y - 13.5) / BODY[1] ** 2, p.z / BODY[2] ** 2).normalize();
    p.x /= f;
    p.y = 13.5 + (p.y - 13.5) / f;
    p.z /= f;
    this.out(p);
    k.pos.lerp(p, 0.5);
    const S = Math.sin(this.yaw),
      C = Math.cos(this.yaw),
      x = C * n.x + S * n.z,
      z = -S * n.x + C * n.z,
      into = k.vel.x * x + k.vel.y * n.y + k.vel.z * z;
    if (into < 0) k.vel.addScaledVector(_c.set(x, n.y, z), -into * 1.3);
  }

  /* ---------- setting every joint ---------- */
  /** Every foot where it belongs. */
  private plant() {
    this.feet.forEach((f, i) => {
      this.home(i, f.at);
      f.t = 1;
    });
  }
  private home(i: number, out: THREE.Vector3) {
    const e = i < 4 ? 1 : -1,
      j = i % 4;
    // where rock or a steep bank is beside it, it goes past with the legs on that side drawn in
    for (const wide of [1, 0.7, 0.45]) {
      this.out(out.set(e * [31, 40, 40, 32][j] * wide + this.feet[i].dx, 0, [27, 9, -11, -31][j] + this.feet[i].dz));
      if (this.mode !== 'free' || this.ground(out.x, out.z) < this.pos.y + 8) break;
    }
    out.y = this.foot(out.x, out.z);
    return out;
  }
  /** How high the ground is that it stands on. In the pools it wades. */
  private foot(x: number, z: number) {
    const { den } = this.g;
    if (den.has(x, z)) return den.floor(x, z);
    return this.mode === 'free' ? Math.min(this.ground(x, z), this.pos.y + 14) + this.g.swell(x, z) - 3 * smooth(0, -4, shore(x, z)) : this.pos.y; // it doesn't climb the rock beside it
  }
  private pose(dt: number) {
    const R = this.root;
    R.position.set(this.pos.x, this.pos.y - this.depth, this.pos.z);
    R.rotation.y = this.yaw;
    if (!R.visible) return;
    const T = TIME.value,
      swim = !this.fighting && this.mode !== 'free' && this.mode !== 'freed',
      tr = this.trunk;
    this.alive(dt, swim);
    if (swim) this.haul(dt);
    this.legs(dt, swim);
    const pin = this.pin,
      { give } = this;
    for (const [i, c] of this.claws.entries()) {
      const e = i ? -1 : 1,
        from = _a.set(e * 9.5, 13.4 - NECK[0], 17 - NECK[1]).applyMatrix4(this.neck.matrix).applyMatrix4(tr.matrix),
        to = _b.copy(c.wrist);
      if (!swim) to.add(_c.set(Math.sin(T * 3.1 + i * 4), Math.sin(T * 2.3 + i * 2), Math.sin(T * 2.7 + i)).multiplyScalar(0.9 * (1 - 0.7 * pin)));
      const elbow = bent(from, to, ARM, FORE, _c.set(e * 0.8, 0.75, -0.2), _d);
      span(c.arm, from, elbow, ARM);
      span(c.fore, elbow, to, FORE);
      c.hand.position.copy(to);
      c.hand.quaternion.copy(towards(c.dir, _up));
      c.thumb.rotation.y = e * -0.62 * c.open;
      this.shine(c.mat, c.mark, i);
      c.gem.scale.setScalar(this.size(c.mark));
      c.gem.getWorldPosition(c.mark.pos);
    }
    // the tail
    const q = this.curve,
      [b1, b2, b3] = this.bend;
    q.v0.set(0, 14 - RUMP[0], -29 - RUMP[1]).applyMatrix4(this.rump.matrix).applyMatrix4(tr.matrix);
    // it is never still, and its end is always last to know which way the rest went. Stuck in the ground, it is as good as nailed down
    const whip = _e.set(give.wx[0], give.wy[0], give.wz[0]).multiplyScalar((1 - pin) * (1 - this.taut));
    this.taut = damp(this.taut, 0, 9, dt);
    q.v1.copy(b1).addScaledVector(whip, 0.25);
    q.v2.copy(b2).addScaledVector(whip, 0.7);
    q.v3.copy(b3).add(whip);
    q.updateArcLengths();
    const long = q.getLength() / LINKS / 1.45;
    for (let i = 0; i < LINKS; i++) {
      const u = (i + 0.4) / LINKS;
      q.getPointAt(u, _a);
      q.getTangentAt(u, _b);
      _a.x += (swim ? 2.6 : 1.9) * Math.sin(u * 6 - T * (swim ? 5.4 : 3.6)) * 4 * u * (1 - u) * (1 - 0.5 * pin); // a slow wave runs out along it
      const r = lerp(5.6, 3, u);
      this.tail.setMatrixAt(i, _m.compose(_a, towards(_b.normalize(), _back), _s.set(r, r, long)));
    }
    this.tail.instanceMatrix.needsUpdate = true;
    q.getPointAt(1, this.barb.position);
    q.getTangentAt(1, _b);
    // the sting hangs down from the end of it
    this.barb.quaternion.copy(towards(_b.normalize(), _back)).multiply(_t.setFromAxisAngle(_x.set(1, 0, 0), give.sting[0] * (1 - pin)));
    this.barb.scale.setScalar(1.12 + 0.16 * this.swell);
    this.shine(this.bulb.mat, this.bulb.mark, 3);
    this.bulb.o.scale.setScalar(this.size(this.bulb.mark));
    this.barb.updateMatrixWorld(true);
    this.bulb.o.getWorldPosition(this.bulb.mark.pos);
    // its back
    const chased = this.mode === 'rear' || this.mode === 'run' || this.mode === 'ring';
    this.shards.forEach((o, i) => {
      o.o.visible = o.mark.hp > 0;
      const was = o.mark.alive;
      o.mark.alive = chased && o.mark.hp > 0 && (this.mode !== 'rear' || this.t > 1) && this.ripens(i);
      if (o.mark.alive && !was) this.bared(o.mark.pos);
      this.shine(o.mat, o.mark, i);
      // it grows out of its back, a little too far, and settles
      o.grown = o.mark.alive ? damp(o.grown, 1, 7, dt) : 0;
      o.o.scale.setScalar(lerp(0.42, 1, o.grown) + 0.35 * Math.sin(o.grown * Math.PI) + 0.12 * o.mark.hit);
      this.follow(o.o, o.mark, dt);
    });
    const beat = Math.max(0, Math.sin(T * 5)) ** 3;
    this.heart.o.visible = this.heart.mark.hp > 0 && !chased && this.mode !== 'flee';
    this.shine(this.heart.mat, this.heart.mark, 2);
    this.heart.o.scale.setScalar((0.55 + 0.45 * this.lids01) * (1 + 0.1 * beat + 0.12 * this.heart.mark.hit));
    this.heart.o.position.y = 20.5 + 6.5 * this.lids01;
    this.heart.o.getWorldPosition(this.heart.mark.pos);
    this.lids.forEach((l, i) => {
      const e = i ? 1 : -1;
      l.visible = !chased && this.mode !== 'flee';
      l.rotation.z = e * (-0.12 - 1.9 * this.lids01);
    });
    this.wear(dt);
    const wild = this.mode === 'fight' && (this.move === 'charge' || this.mt < 0.4) ? 1.7 : this.move === 'dazed' ? 0.35 : 1;
    const own = this.mode === 'free' || this.mode === 'freed' ? 1 : this.mode === 'freeing' ? smooth(3.7, 4.5, this.t) : 0,
      shut = this.mode === 'freeing' ? smooth(0.6, 1.6, this.t) : 0; // they go out, and then somebody else looks out of them
    if (own) this.eyes.color.setRGB(0.35 * own, 2.5 * own, 2.2 * own);
    else this.eyes.color.setRGB(2.2, 1.5, 4).multiplyScalar(wild * (1 - 0.97 * shut));
  }
  /** Which of it is its own by now. */
  private wear(dt: number) {
    const all = this.mode === 'free' || this.mode === 'freed',
      hit = Math.max(...this.marks.map(m => m.hit)) * 0.6;
    this.coats.forEach((c, i) => {
      const own = i < 2 ? this.claws[i].mark.hp <= 0 : i === 2 ? this.bulb.mark.hp <= 0 : false;
      if (all) c.free.value = 1;
      else if (i === 3) c.free.value = this.mode === 'freeing' ? smooth(0.5, 2.9, this.t) : 0;
      else c.free.value = this.fighting && own ? Math.min(1, c.free.value + dt / 1.5) : 0;
      const k = c.free.value;
      c.light.setRGB(lerp(HELD[0], OWN[0], k), lerp(HELD[1], OWN[1], k), lerp(HELD[2], OWN[2], k));
      c.flesh.uniforms.uFlare.value = hit * (1 - k);
    });
    const full = this.mode === 'free' ? smooth(2, 5, this.upT) : 0;
    this.blooms.forEach((o, i) => {
      o.visible = full > 0;
      const k = smooth(i * 0.12, i * 0.12 + 0.5, full);
      o.scale.set(k, k, k).multiplyScalar(1 + 0.03 * Math.sin(TIME.value * 1.6 + i));
    });
  }
  /** Where a crystal is, and how fast it is going, so that shots can be led. */
  private follow(o: THREE.Object3D, m: SandMark, dt: number) {
    _a.copy(m.pos);
    o.getWorldPosition(m.pos);
    if (dt > 0) m.vel.lerp(_b.copy(m.pos).sub(_a).multiplyScalar(1 / dt), 0.3);
    if (m.vel.lengthSq() > 3e4) m.vel.set(0, 0, 0);
  }
  /** The next crystal has come up. */
  private bared(p: THREE.Vector3) {
    this.audio.chime(5 - this.left);
    for (let n = 0; n < 24; n++) this.fx.spark(p.x, p.y, p.z, rand(-20, 20), rand(0, 26), rand(-20, 20), rand(0.3, 0.8), rand(0.12, 0.26), 3.4, 0.8, 2.2, 6, 0.8);
    for (let n = 0; n < 10; n++) this.fx.shard(p.x, p.y, p.z, rand(-14, 14), rand(4, 22), rand(-14, 14), rand(0.6, 1.2), rand(0.4, 1.1), 0.16, 0.1, 0.24);
  }
  private size(m: SandMark) {
    return m.hp <= 0 ? 1e-4 : (m.alive ? 1.12 + 0.07 * Math.sin(TIME.value * 9) : 0.72) + 0.14 * m.hit;
  }
  /** Pink only while it can be broken. Shut in, a crystal is as dark as the rest of it. */
  private shine(mat: THREE.ShaderMaterial, m: SandMark, i: number, always = false) {
    const c = mat.uniforms.uTint.value as THREE.Color;
    if (m.alive || always) c.setRGB(...REGALIA.pink).multiplyScalar(1.05 + 0.2 * Math.sin(TIME.value * 7 + i) + m.hit * 1.8);
    else c.setRGB(0.3, 0.16, 0.62);
  }
  /** How firmly the end of its tail is held where an attack has put it. */
  private get pin() {
    const t = this.mt;
    return this.mode === 'fight' ? (this.move === 'stab' ? smooth(STAB.tell - 0.1, STAB.tell, t) * smooth(STAB.end, STAB.stay, t) : 0) : this.mode === 'freeing' ? 0.5 * smooth(3.4, 2.6, this.t) : 0;
  }
  /** Everything it does without meaning to. A scorpion is all shell, and what moves is where that is joined: it rocks over its feet, breathes,
      looks about with its whole front end, and what is behind comes after. */
  private alive(dt: number, swim: boolean) {
    const T = TIME.value,
      q = this.give,
      h = Math.max(dt, 1e-3),
      r = clamp(wrapAngle(this.yaw - this.yaw0) / h, -3, 3),
      a = clamp((this.pace - this.pace0) / h, -160, 160),
      tr = this.trunk;
    this.yaw0 = this.yaw;
    this.pace0 = this.pace;
    let x = 0,
      y = 0,
      z = this.lunge,
      pitch = clamp(-a * 0.0009, -0.09, 0.09),
      roll = -r * 0.06,
      neck = 0,
      nod = 0,
      rump = -r * 0.16;
    if (swim) {
      // one arm reaches while the other pulls: it rolls off the one in the air, looks along it, and bends round the one in the sand
      const w = (at: number) => Math.cos(TAU * (this.strokes - at)),
        surge = Math.cos(2 * TAU * (this.strokes - 0.7));
      x = 2.4 * w(0.7);
      y = 0.9 * surge;
      z += 3 * surge;
      pitch -= 0.05 * surge;
      roll += 0.12 * w(0.22);
      neck = 0.24 * w(0.36);
      nod = -0.05 + 0.08 * surge;
      rump -= 0.2 * w(0.5);
    } else {
      const k = this.game!.skiff,
        at = this.into(_a.copy(k.pos)),
        out = this.mode === 'free' || this.mode === 'freed' ? this.heed : this.mode === 'freeing' ? smooth(4, 4.8, this.t) : this.move === 'dazed' ? 0 : 1,
        run = this.move === 'charge' && this.mt > CHARGE.tell ? 1 : 0;
      let up = 0;
      this.feet.forEach((f, i) => (up += f.t < 1 ? (i < 4 ? -1 : 1) : 0)); // its weight goes over the feet that are down
      x = 2 * Math.sin(T * 0.83) + Math.sin(T * 1.9 + 1) + 1.6 * up;
      y = 0.9 * Math.sin(T * 1.7) - 0.4 * Math.abs(up) + run * 1.8 * Math.sin(T * 19);
      z += 1.5 * Math.sin(T * 1.13 + 2);
      pitch += 0.022 * Math.sin(T * 1.31) + run * 0.06 * Math.sin(T * 19 + 1);
      roll += 0.03 * Math.sin(T * 0.83 + 0.6);
      neck = out * clamp(Math.atan2(at.x, at.z), -0.3, 0.3) + 0.05 * Math.sin(T * 1.47);
      nod = out * clamp(-(at.y - 20) * 0.004, -0.2, 0.08) + 0.03 * Math.sin(T * 2.1);
      rump += 0.08 * Math.sin(T * 1.07) + run * 0.12 * Math.sin(T * 9.5);
    }
    if (Math.random() < dt * 1.4) {
      // a twitch
      q.neck[1] += rand(-0.7, 0.7);
      q.sting[1] += rand(-6, 6);
      q.wx[1] += rand(-34, 34);
      q.roll[1] += rand(-0.2, 0.2);
    }
    spring(q.x, x, 1.5, 0.55, dt);
    spring(q.y, y, 2.1, 0.4, dt);
    spring(q.z, z, 2, 0.5, dt);
    spring(q.pitch, pitch, 1.9, 0.42, dt);
    spring(q.roll, roll, 1.7, 0.45, dt);
    spring(q.neck, neck, 1.8, 0.5, dt);
    spring(q.nod, nod, 1.8, 0.5, dt);
    spring(q.rump, rump, 1.3, 0.35, dt);
    spring(q.hoist, -0.7 * q.pitch[0] + 0.03 * Math.sin(T * 1.7 + 2), 1.6, 0.4, dt);
    spring(q.wx, swim ? -r * 6 : -r * 11 + 6 * Math.sin(T * 1.21 - 1), 1, 0.3, dt);
    spring(q.wy, 4 * Math.sin(T * 1.63), 1.2, 0.3, dt);
    spring(q.wz, clamp(-a * 0.1, -9, 9) + (swim ? 0 : 6 * Math.sin(T * 0.97 + 1) - this.lunge * 0.5), 1.1, 0.3, dt);
    spring(q.sting, 0.16 * Math.sin(T * 2.2), 2.4, 0.25, dt);
    tr.position.set(q.x[0], q.y[0], q.z[0]);
    tr.rotation.set(this.lean + q.pitch[0], 0, q.roll[0]);
    this.neck.rotation.set(q.nod[0], q.neck[0], 0);
    this.rump.rotation.set(-q.hoist[0], q.rump[0], 0);
    for (const o of [tr, this.neck, this.rump]) o.updateMatrix();
  }
  /** Under the sand but for its back, it drags itself along by its arms, one after the other: up out of the sand and over, down as far ahead
      as it goes, and then all of it past that hand. */
  private haul(dt: number) {
    const was = this.strokes;
    this.strokes += dt * clamp(this.pace * 0.0105, 0.5, 1.15);
    const sand = Math.min(this.depth, 23),
      q = 1 - Math.exp(-22 * dt);
    this.claws.forEach((c, i) => {
      const e = i ? -1 : 1,
        u = (this.strokes + i / 2) % 1,
        u0 = (was + i / 2) % 1;
      if (u < 0.42) {
        const k = smooth(0, 0.42, u);
        _c.set(e * lerp(37, 21, k), sand + 4 + 19 * Math.sin(k * Math.PI) ** 0.8, lerp(4, 52, k));
        _d.set(e * lerp(0.5, -0.1, k), lerp(0.35, -0.5, k), lerp(0.5, 1, k));
      } else {
        const k = (u - 0.42) / 0.58;
        _c.set(e * (21 + 16 * k + 5 * Math.sin(k * Math.PI)), sand + lerp(-1, 1.5, k) - 3 * Math.sin(k * Math.PI), lerp(52, 4, k ** 0.9));
        _d.set(e * lerp(-0.1, 0.5, k), lerp(-0.7, -0.3, k), lerp(0.8, 1, k));
      }
      c.wrist.lerp(_c, q);
      c.dir.lerp(_d.normalize(), q).normalize();
      c.open = damp(c.open, u < 0.36 ? 1 : 0.15, 14, dt);
      if (this.depth > 16) return;
      const w = this.out(_a.copy(c.wrist).addScaledVector(c.dir, 16));
      if (u0 < 0.42 && u >= 0.42) {
        this.dust(w.x, w.z, 7, 12, 34);
        this.audio.tread(w.x, w.z, 2);
      } else if (u > 0.42 && Math.random() < dt * 34) this.dust(w.x, w.z, 4, 1, 15);
      else if (u < 0.2 && Math.random() < dt * 40) this.fx.puff(w.x + rand(-4, 4), w.y + rand(-4, 2), w.z + rand(-4, 4), rand(-4, 4), rand(-8, 2), rand(-4, 4), rand(0.5, 0.9), rand(1, 2), 0.88, 0.62, 0.36); // it runs off the arm
    });
  }
  /** And its legs walk through it: each a little after the one behind, and the two sides turn about. */
  private wade(dt: number) {
    const on = this.depth < 24,
      sand = this.depth;
    this.thighs.visible = this.shins.visible = on;
    this.strides += dt * clamp(this.pace / 34, 0.9, 2.9);
    if (!on) return;
    for (let i = 0; i < 8; i++) {
      const e = i < 4 ? 1 : -1,
        j = i % 4,
        u = (this.strides + j * 0.42 + (e < 0 ? 0.5 : 0)) % 1,
        down = u < 0.6,
        k = down ? u / 0.6 : (u - 0.6) / 0.4,
        z = down ? lerp(12, -12, k) : lerp(-12, 12, smooth(0, 1, k)),
        foot = _c.set(e * ([32, 40, 40, 33][j] + (down ? 0 : 3 * Math.sin(k * Math.PI))), sand - 2.5 + (down ? 0 : 13 * Math.sin(k * Math.PI)), [27, 9, -11, -31][j] + z),
        hip = _b.set(e * 9.5, 12, 11 - j * 7.6).applyMatrix4(this.trunk.matrix);
      this.bone(i, hip, foot, _d.set(e * 1.3, 1, 0)); // knees out wide, so that its back can be seen between them
      if (Math.random() < dt * (down && k < 0.3 ? 16 : 2)) {
        const w = this.out(foot);
        this.fx.puff(w.x, w.y + 2, w.z, rand(-6, 6), rand(6, 18), rand(-6, 6), rand(0.4, 0.8), rand(1, 2.2), 0.86, 0.6, 0.34);
      }
    }
    this.thighs.instanceMatrix.needsUpdate = this.shins.instanceMatrix.needsUpdate = true;
  }
  /** One leg, from the hip to the foot, with its knee toward `way`. */
  private bone(i: number, hip: THREE.Vector3, foot: THREE.Vector3, way: THREE.Vector3) {
    const j = i % 4,
      knee = bent(hip, foot, THIGH, SHIN, way, _e);
    _f.copy(knee).sub(hip);
    this.thighs.setMatrixAt(i, _m.compose(hip, towards(_g.copy(_f).normalize(), _up), _s.set(1 - j * 0.03, 1 - j * 0.03, _f.length() / THIGH)));
    _f.copy(foot).sub(knee);
    this.shins.setMatrixAt(i, _m.compose(knee, towards(_g.copy(_f).normalize(), _up), _s.set(1, 1, _f.length() / SHIN)));
  }
  private legs(dt: number, swim: boolean) {
    if (swim) return this.wade(dt);
    this.thighs.visible = this.shins.visible = this.mode !== 'free' || this.depth < 20;
    const loose = this.mode === 'rise' && this.depth < 0 ? 1 : this.mode === 'freeing' ? 0.4 * smooth(3, 2.4, this.t) : 0;
    const busy = (i: number) => this.feet[i].t < 1;
    let landed = false;
    this.feet.forEach((f, i) => {
      const e = i < 4 ? 1 : -1,
        j = i % 4,
        home = this.home(i, _a);
      // a leg steps while the ones beside it and across from it stand
      if (f.t >= 1) {
        const off = f.at.distanceTo(home);
        if (off > 60) f.at.copy(home);
        else if (off > 5 && (off > 26 || !(busy((i + 4) % 8) || (j > 0 && busy(i - 1)) || (j < 3 && busy(i + 1))))) {
          f.t = 0;
          f.from.copy(f.at);
          f.dx = rand(-2.6, 2.6);
          f.dz = rand(-2.6, 2.6);
        }
      }
      if (this.dig && j < 2) {
        // the front ones dig: down in front, back under it, up and round again
        const u = (TIME.value * 2.5 + j * 0.5 + (e < 0 ? 0.25 : 0)) % 1,
          pull = u < 0.45;
        f.t = 1;
        this.out(f.at.set(e * [27, 33][j], 0, [27, 9][j] + (pull ? lerp(13, -9, u / 0.45) : lerp(-9, 13, smooth(0.45, 1, u)))));
        f.at.y = this.foot(f.at.x, f.at.z) + (pull ? -1.5 : 11 * Math.sin(((u - 0.45) / 0.55) * Math.PI));
        if (pull && Math.random() < dt * 40) this.fx.puff(f.at.x, f.at.y + 2, f.at.z, -Math.sin(this.yaw) * rand(26, 60) + rand(-8, 8), rand(10, 30), -Math.cos(this.yaw) * rand(26, 60) + rand(-8, 8), rand(0.5, 1), rand(1.6, 3.2), 0.86, 0.58, 0.32);
      }
      if (f.t < 1) {
        // it lands ahead of where it belongs by as much as the body will have gone on
        f.t = Math.min(1, f.t + dt * (5 + Math.hypot(this.pace, this.slip) * 0.07));
        f.to.copy(home);
        f.to.x += (Math.sin(this.yaw) * this.pace + Math.cos(this.yaw) * this.slip) * 0.15;
        f.to.z += (Math.cos(this.yaw) * this.pace - Math.sin(this.yaw) * this.slip) * 0.15;
        if (this.mode === 'free' && this.ground(f.to.x, f.to.z) > this.pos.y + 8) f.to.copy(home); // but not up the rock beside it, which can start within that bit
        f.at.lerpVectors(f.from, f.to, smooth(0, 1, f.t)).y += Math.sin(f.t * Math.PI) * (7 + 3 * Math.abs(f.dx));
        if (f.t >= 1) {
          landed = true;
          this.give.y[1] -= 2.2;
          this.give.roll[1] += e * 0.05;
          if (this.mode === 'free' && shore(f.at.x, f.at.z) < 0) for (let n = 0; n < 10; n++) this.fx.puff(f.at.x, f.at.y + 3, f.at.z, rand(-9, 9), rand(6, 17), rand(-9, 9), rand(0.4, 0.8), rand(0.7, 1.5), 0.9, 0.97, 1);
          else          if (Math.hypot(this.pace, this.slip) > 4) this.fx.puff(f.at.x, f.at.y + 1, f.at.z, rand(-5, 5), rand(3, 9), rand(-5, 5), rand(0.5, 0.9), rand(1.4, 2.6), 0.86, 0.6, 0.34);
        }
      }
      const hip = _b.set(e * 9.5, 12, 11 - j * 7.6).applyMatrix4(this.trunk.matrix),
        foot = this.into(_c.copy(f.at));
      if (loose) foot.lerp(_d.set(e * [30, 38, 38, 30][j], -9 + Math.sin(TIME.value * 14 + i) * 4, [24, 8, -10, -28][j]), loose);
      const dug = this.mode === 'free' ? smooth(7, 17, this.depth) : 0; // half under the sand it folds them down beside it
      foot.y -= 9 * dug;
      this.bone(i, hip, foot, _d.set(e * lerp(0.35, 2.4, dug), lerp(1, 0.3, dug), 0));
    });
    // it cannot leave its feet alone
    if ((this.itch -= dt) < 0) {
      this.itch = rand(0.25, 0.9);
      const f = this.feet[Math.floor(Math.random() * 8)];
      if (!this.feet.some(o => o.t < 1)) {
        f.t = 0;
        f.from.copy(f.at);
        f.dx = rand(-4, 4);
        f.dz = rand(-4, 4);
      }
    }
    this.stepT -= dt;
    if (landed && this.stepT < 0) {
      this.stepT = 0.13;
      this.audio.tread(this.pos.x, this.pos.z);
    }
    this.thighs.instanceMatrix.needsUpdate = this.shins.instanceMatrix.needsUpdate = true;
  }
}

/** One plate of its back: an arch from one side to the other, whose hind edge flares out over the next in a lip of gold. */
function scute(b: GeoBatch, z0: number, z1: number, w0: number, w1: number, h0: number, h1: number, y: number, colour: number) {
  const n = 18,
    c = new THREE.Color(colour),
    dark = new THREE.Color(REGALIA.stone),
    white = new THREE.Color(0xffffff),
    at = (i: number, z: number, w: number, h: number) => {
      const a = ((i / n) * 2 - 1) * 1.86,
        keel = 1.1 * Math.exp(-a * a * 9) + 0.5 * Math.exp(-((Math.abs(a) - 0.95) ** 2) * 26);
      return V(Math.sin(a) * w, y + Math.cos(a) * h + keel, z + 0.9 * Math.cos(a * 3.2) * (z < z0 ? 1 : 0));
    },
    long = z0 - z1,
    row = [
      [z0, w0, h0, 0],
      [z0 - long * 0.4, lerp(w0, w1, 0.62), lerp(h0, h1, 0.62), 0],
      [z0 - long * 0.78, lerp(w0, w1, 0.93), lerp(h0, h1, 0.93), 0],
      [z1 + 0.5, w1 * 1.035, h1 * 1.04, 1],
      [z1, w1 * 1.03, h1 * 1.035, 1],
      [z1 + 0.2, w1 * 0.96, h1 * 0.95, 1],
    ] as const;
  for (let k = 0; k + 1 < row.length; k++) {
    const [za, wa, ha] = row[k],
      [zb, wb, hb, g] = row[k + 1];
    for (let i = 0; i < n; i++) {
      const p = at(i, za, wa, ha),
        q = at(i + 1, za, wa, ha),
        r = at(i, zb, wb, hb),
        s = at(i + 1, zb, wb, hb),
        side = Math.abs((i + 0.5) / n - 0.5) > 0.36,
        t = g ? white : side ? dark : c;
      b.tri(p, r, q, t, g);
      b.tri(q, r, s, t, g);
    }
  }
}
/** The turn that takes z to `dir`, with y as near to `up` as it will go. */
function towards(dir: THREE.Vector3, up: THREE.Vector3) {
  _x.crossVectors(up, dir);
  if (_x.lengthSq() < 1e-5) _x.set(1, 0, 0);
  _x.normalize();
  _y.crossVectors(dir, _x);
  return _q.setFromRotationMatrix(_r.makeBasis(_x, _y, dir));
}
/** The joint between two bones that go from `a` to `b`, bent toward `way`. Pulls `b` in if it is out of reach. */
function bent(a: THREE.Vector3, b: THREE.Vector3, one: number, two: number, way: THREE.Vector3, out: THREE.Vector3) {
  const d = _h.copy(b).sub(a),
    far = clamp(d.length(), Math.abs(one - two) + 1, one + two - 0.5);
  d.normalize();
  const on = (one * one - two * two + far * far) / (2 * far),
    off = Math.sqrt(Math.max(0, one * one - on * on));
  way.addScaledVector(d, -way.dot(d)).normalize();
  return out.copy(a).addScaledVector(d, on).addScaledVector(way, off);
}
/** Pulls `q` toward `to`, `hz` times a second to and fro. With `ease` under 1 it goes too far and comes back. */
function spring(q: number[], to: number, hz: number, ease: number, dt: number) {
  const w = TAU * hz,
    n = Math.ceil(dt / 0.02);
  for (let i = 0; i < n; i++) {
    q[1] += (w * w * (to - q[0]) - 2 * ease * w * q[1]) * (dt / n);
    q[0] += q[1] * (dt / n);
  }
}
function span(o: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, long: number) {
  const d = _h.copy(b).sub(a),
    l = d.length();
  o.position.copy(a);
  o.quaternion.copy(towards(d.multiplyScalar(1 / (l || 1)), _up));
  o.scale.set(1, 1, l / long);
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _f = V(),
  _g = V(),
  _h = V(),
  _w = V(),
  _x = V(),
  _y = V(),
  _s = V(),
  _up = V(0, 1, 0),
  _back = V(0, 0.35, -1).normalize(),
  _q = new THREE.Quaternion(),
  _t = new THREE.Quaternion(),
  _r = new THREE.Matrix4(),
  _m = new THREE.Matrix4();
