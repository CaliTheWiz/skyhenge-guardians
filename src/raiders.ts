/* SKYHENGE GUARDIANS / raiders.ts
   What is in the canyon with you: three raiders to race to the gate, and swarms that come down out of the storm.
   A raider ahead of you drops burrs in your way, and one beside you leans off and then slams across. Shoot one enough, or roll as
   it slams, and it spins out; the third time it is wrecked. A swarm flies in formation and then dives, one after another. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { GATE, LAST, START, THICK } from './gorge';
import { REGAL, patinaMaterial } from './patina';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, arc, carving, gem, gemMaterial, lump, plate, smoothed, voidMaterial } from './titan';
import { GeoBatch, M, PropBatch, Ribbon, cyl } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { PlayerSkiff } from './entities';
import type { SandMark } from './types';
import type { Prop, VFXPool } from './world';

/** What a raider can take, how long it is out of it, and how often before it is out of it for good.
    Each of them flies a race of its own, whatever you do. `plan` is how fast it wants to go from so many metres on. The first is good
    between the rocks, the second goes off like a rocket and pays for it, and the third takes its time and comes in like a storm at the end. So you meet
    them in different places, and what you win on them you keep. One that is behind its plan, because it was hit or has been fighting, makes
    up for it by `press` metres a second at most, which is a long time for the few hundred metres that being spun out costs.
    All of that is worth 97 seconds to the gate. `fit` is how much of it they are up to: somebody with one thumb on a phone and somebody
    with a mouse can be half a minute apart, and nobody would want to race either for the other. It is settled before the start, by how
    fast you were the last time, and nothing you do in a race changes it. */
const RAIDER = { hp: 20, spin: 2.6, slow: 12, wind: 0.62, lives: 3, press: 5, fit: [0.6, 1.04], thumb: 0.8, plain: 0.93, r2: 24 } as const,
  PLAN: readonly (readonly (readonly [from: number, speed: number])[])[] = [
    [[0, 91], [1600, 97], [3900, 86], [6200, 84]],
    [[0, 110], [2300, 89], [5200, 81], [7600, 79]],
    [[0, 83], [3400, 88], [6000, 98], [7500, 104]],
    [[0, 100], [7300, 74]], // he would be the best of them, if his engine let him
  ];
const SLAM = { near: 24, tell: 0.6, run: 0.5, hit: 6, tall: 80, rest: [3.4, 5.5] } as const;
const BURR = { from: 6000, n: 14, life: 9, r: 3.5, rest: [2.6, 4.2] } as const;
const SWARM = { n: 40, tell: 0.5, r: 3.3, r2: 11, hp: 2 } as const;
export type WaveKind = 'vee' | 'ring' | 'stream' | 'wall';
/** Where along the canyon each swarm is met. The first quarter of a minute is only racing. */
const WAVES: readonly (readonly [s: number, kind: WaveKind])[] = [
  [2340, 'vee'],
  [2790, 'stream'],
  [4500, 'ring'],
  [5230, 'stream'],
  [6240, 'wall'],
  [6880, 'ring'],
  [8400, 'stream'],
];

/** How the one who overslept gets to the line: metres along, to the side and up, with the old hull and its axis put in between by the constructor. He goes
    over the ruin and between the rocks at the hollow. `calm` is his speed up to the middle of the hull, slow enough to be watched going in, `gold`
    from there on, and `late` if the others are lining up already. */
const DASH = { calm: 62, gold: 105, late: 135, lift: 9, end: [START - 70, -26, 3], over: [[-640, 2, 16], [-215, 0, 16]] } as const;
/** Once somebody else has won, the others come in at `v`, no more than `gap` seconds behind each other, through the gate at `lanes`, and miss the
    turn into the side of the mesa past it: `into` is a spot inside that rock. The one who overslept is always last, and the only one who brakes. */
const RUSH = {
  v: 112,
  gap: [0.5, 0.6],
  last: [0.8, 1.4],
  lanes: [[11, 31], [14, 19], [8, 12], [-12, 17]],
  into: [[8935, 200, 62], [8935, 188, 48], [8935, 212, 76]],
  stay: [GATE + 82, -26, 15],
} as const;
/** How far short of the gate he stops until everybody else is through. */
const SHY = 40;
/** Where he may be found in the free desert: figures of eight over the oasis, clear of its cliffs, its arch and the scorpion. */
const EIGHT = { s: [-465, 150], a: [-25, 95], b: [43, 8], pace: 0.25, from: [90, 0, 88] } as const;
/** The gold of the first racer, the same as the ship gets (`gild` in entities.ts), and where on his wings it comes off. */
const GILT = [0xffc13a, 0xd06a10] as const,
  TIP = [4.4, 0.4, -1.8] as const;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V(),
  _g = { a: 0, b: 0 },
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  UP = V(0, 1, 0);

/** Puts back a share of the boost. The Shadow gets less: nothing can touch it while it boosts, walls included. */
export const fill = (s: PlayerSkiff, share: number) => void (s.boost = Math.min(s.st.cell, s.boost + s.st.cell * share * (s.st.drive === 'phase' ? 0.45 : 1)));

export class Raider {
  /** Which way it is heading while nobody races. */
  turn = 0;
  s = 0;
  a = 0;
  b = 9;
  v = 0;
  hp = 0;
  left = 0;
  /** How long it has been on its way up, once it is through the gate. */
  away = 0;
  /** Seconds spinning, or below 0. */
  spinT = -1;
  wrecked = false;
  /** Seconds it took to the gate, once it is there. */
  done = 0;
  slamT = -1;
  slamDir = 1;
  slamRest = 0;
  dropRest = 0;
  /** How deep in a gust's storm it is, 0 to 1. That slows it as it does the ship. */
  sand = 0;
  /** How far it would be by its plan, and how long it is still getting over a spin. */
  due = 0;
  sore = 0;
  lean = 0;
  hit = 0;
  readonly mark: SandMark = { kind: 'sand', role: 'raider', pos: V(), vel: V(), r2: RAIDER.r2, alive: false, sh: 0, hp: 0, hit: 0 };
  constructor(
    readonly i: number,
    readonly root: THREE.Group,
    readonly flame: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>,
    readonly gem: THREE.ShaderMaterial,
  ) {}
}
let fit = 1;
/** How fast its plan has it going where it is. */
const pace = (r: Raider, s = r.s) => {
  const p = PLAN[r.i];
  let v = p[0][1];
  for (const [from, speed] of p) v = lerp(v, speed, smooth(from - 150, from + 250, s));
  return (v + smooth(330, 60, s) * 14) * fit;
};
interface Mite {
  readonly mark: SandMark;
  readonly body: Prop;
  readonly wings: readonly [Prop, Prop];
  wave: Wave | null;
  j: number;
  s: number;
  a: number;
  b: number;
  /** Seconds in formation, then seconds since it folded its wings to dive (below 0 before). */
  t: number;
  dive: number;
  va: number;
  vb: number;
}
interface Wave {
  readonly kind: WaveKind;
  n: number;
  fallen: number;
  t: number;
}

export class Raiders {
  readonly list: Raider[];
  readonly marks: SandMark[] = [];
  private readonly mites: Mite[] = [];
  private readonly burrs: { o: Prop; s: number; a: number; b: number; t: number }[] = [];
  private next = 0;
  private buzzT = 0;
  /** How good they have to be, once somebody has raced them. */
  private match = 0;
  /** After a race: how far you came and how long that took. One that was lost makes them a little easier than you were, whatever happened in it. */
  learn(s: number, t: number, short = false) {
    const you = s / Math.max(t, 1) / (GATE / 97),
      won = s >= GATE,
      was = fit;
    fit = clamp(you * 0.96, ...RAIDER.fit);
    if (!won) fit = Math.min(was * 0.97, short || t < 30 ? 9 : fit);
    this.match = fit = clamp(fit, ...RAIDER.fit);
  }
  /** Swarms finished off, whole. */
  cleared = 0;

  constructor(
    private readonly gorge: Gorge,
    scene: THREE.Scene,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const obs = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7, side: THREE.DoubleSide }, REGAL, null, 'mesh'),
      flesh = voidMaterial();
    this.list = [0, 1, 2, 3].map(i => this.build(i, obs, flesh));
    for (const r of this.list) {
      gorge.root.add(r.root);
      this.marks.push(r.mark);
    }
    const hues = GILT.map(c => new THREE.Color(c));
    this.ribbons = [0, 1].map(() => new Ribbon(scene, 60, 0.6, hues[0], hues[1]));
    for (const o of this.ribbons) {
      gorge.root.add(o.mesh); // so that it goes when the desert does
      o.mesh.visible = false;
    }
    // the swarm: a wedge of black shell, a pink eye, and two pairs of long wings
    const shell = carving(91),
      wing = new GeoBatch(seeded(5)),
      glass = new THREE.Color(1.5, 0.7, 2.1);
    plate(shell, [[-0.5, -1.4], [0.5, -1.4], [0.75, 0], [0, 1.9], [-0.75, 0]], M(0, 0.25, 0, Math.PI / 2 - 0.12), { deep: 0.5, rim: 0.2, colour: REGALIA.lit });
    plate(shell, [[-0.4, -2.6], [0.4, -2.6], [0.55, 0], [-0.55, 0]], M(0, 0, -0.9, Math.PI / 2 + 0.25), { deep: 0.4, rim: 0.12, colour: REGALIA.plate });
    for (const k of [-1, 1]) shell.add(new THREE.ConeGeometry(0.16, 1.7, 4), M(k * 0.35, 0.1, 2, Math.PI / 2, k * 0.3), 0xffffff, { gold: 1 });
    wing.lit = false;
    for (const [z, long, sweep] of [[0.4, 3.9, 0.5], [-0.5, 3.1, -0.9]] as const) {
      wing.tri(V(0.2, 0.3, z + 0.35), V(long, 0.5, z + sweep), V(0.2, 0.3, z - 0.45), glass);
      wing.tri(V(long, 0.5, z + sweep), V(long * 0.8, 0.45, z + sweep - 0.8), V(0.2, 0.3, z - 0.45), glass);
    }
    const eye = new GeoBatch(seeded(6));
    eye.lit = false;
    const bodies = new PropBatch(scene, carveGeometry(shell.build(), 0.08), patinaMaterial('obsidian', { envMapIntensity: 2 }, REGAL, null, 'prop'), SWARM.n, { shadow: true }),
      wings = new PropBatch(scene, wing.build(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.62, depthWrite: false }), SWARM.n * 2),
      eyes = new PropBatch(scene, new THREE.IcosahedronGeometry(0.62, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 1.9) }), SWARM.n);
    for (let i = 0; i < SWARM.n; i++) {
      const body = bodies.add(),
        pair = [wings.add(body), wings.add(body)] as const,
        e = eyes.add(body);
      e.position.set(0, 0.2, 1.75);
      pair[1].scale.x = -1;
      body.visible = false;
      const mark: SandMark = { kind: 'sand', role: 'mite', pos: V(), vel: V(), r2: SWARM.r2, alive: false, sh: 0, hp: 0, hit: 0 };
      this.marks.push(mark);
      this.mites.push({ mark, body, wings: pair, wave: null, j: 0, s: 0, a: 0, b: 0, t: 0, dive: -1, va: 0, vb: 0 });
    }
    // a burr: a black ball of spikes with fire inside
    const spikes = new GeoBatch(seeded(8), 0),
      turn = new THREE.Quaternion();
    spikes.add(new THREE.IcosahedronGeometry(1.1, 1), null, 0x2a1838, { jitter: 0.4 });
    const p = new THREE.IcosahedronGeometry(1, 0).attributes.position,
      seen = new Set<string>();
    for (let i = 0; i < p.count; i++) {
      const d = V().fromBufferAttribute(p, i),
        key = d.toArray().map(v => v.toFixed(1)).join();
      if (seen.has(key)) continue;
      seen.add(key);
      spikes.add(new THREE.ConeGeometry(0.34, 2.6, 4), new THREE.Matrix4().compose(d.clone().multiplyScalar(1.9), turn.setFromUnitVectors(UP, d), V(1, 1, 1)), 0xffb052, { jitter: 0.2 });
    }
    const burrs = new PropBatch(scene, spikes.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5, emissive: 0x9a2cff, emissiveIntensity: 0.55 }), BURR.n, { shadow: true });
    for (let i = 0; i < BURR.n; i++) {
      const o = burrs.add();
      o.visible = false;
      this.burrs.push({ o, s: 0, a: 0, b: 0, t: 0 });
    }
  }

  /** Three hulls that can't be mixed up: a jackal with tall ears, a broad horned beetle, and a hooded snake. They face along +z. */
  private build(i: number, obs: THREE.Material, flesh: THREE.Material) {
    const b = carving(40 + i),
      f = new GeoBatch(seeded(9 + i), 0),
      gilt = { gold: 1, jitter: 0.1 },
      side = (put: (k: 1 | -1) => void) => (put(-1), put(1));
    if (i === 0) {
      f.add(lump(0.8, 0.75, 3), M(0, 0, 0), 0);
      plate(b, [[-0.75, -1.5], [0.75, -1.5], [0.55, 1], [0.18, 3.4], [-0.18, 3.4], [-0.55, 1]], M(0, 0.55, 0.8, Math.PI / 2 + 0.1), { deep: 0.45, rim: 0.2, colour: REGALIA.lit });
      side(k => {
        plate(b, [[-0.5, 0], [0.5, 0], [0.42, 1.8], [0, 3.6], [-0.42, 1.8]], M(k * 0.7, 0.7, -0.9, -0.55, 0, k * -0.22), { deep: 0.25, rim: 0.16, colour: REGALIA.plate }); // ears
        plate(b, [[-0.4, 0], [0.5, 0], [0.3, 3.6], [-0.1, 4.4], [-0.35, 2.4]], M(k * 0.8, -0.2, 0.3, Math.PI / 2 - 0.1, 0, k * -1.05), { deep: 0.2, rim: 0.14, colour: REGALIA.lit }); // blades swept forward
        b.add(new THREE.ConeGeometry(0.2, 2.6, 4), M(k * 3.3, -0.3, 2.9, Math.PI / 2), 0xffffff, gilt);
      });
    } else if (i === 1) {
      f.add(lump(1.8, 1, 2.3), M(0, 0, -0.2), 0);
      for (let j = 0; j < 4; j++) side(k => plate(b, [[-0.9, -0.8], [0.9, -0.8], [1.1, 0.5], [0, 1.1], [-1.1, 0.5]], M(k * 1.15, 1 - Math.abs(j - 1.5) * 0.14, 1.5 - j * 1.1, -Math.PI / 2 + 0.1, k * 0.5, 0), { deep: 0.4, rim: 0.2, colour: j % 2 ? REGALIA.plate : REGALIA.lit }));
      side(k => {
        arc(b, 1.7, 0.6, 0.35, k > 0 ? -0.2 : Math.PI - 1.4, k > 0 ? 1.4 : Math.PI + 0.2, 0xffffff, { gold: 1, n: 8, taper: 0.9, mat: M(0, 0, 2, Math.PI / 2) }); // horns that nearly meet
        plate(b, [[-0.7, 0], [0.7, 0], [0.8, 1.6], [0, 2.5], [-0.8, 1.6]], M(k * 1.6, 0.1, -0.4, Math.PI / 2, 0, k * -1.5), { deep: 0.4, rim: 0.2, colour: REGALIA.stone });
      });
    } else if (i === 3) {
      // the one who overslept: an old vulture with a bald neck, odd wings and his bedding tied on behind
      f.add(lump(0.95, 0.9, 2.3), M(0, 0, -0.2), 0);
      plate(b, [[-1, -1.6], [1, -1.6], [1.15, 0.6], [0, 1.9], [-1.15, 0.6]], M(0, 0.75, -0.2, Math.PI / 2 - 0.08), { deep: 0.6, rim: 0.2, colour: REGALIA.plate });
      for (let j = 0; j < 9; j++) plate(b, [[-0.34, 0], [0.34, 0], [0.4, 0.7], [0, 1.25], [-0.4, 0.7]], M(0, 0.35, 1.5, 0, 0, (j / 9) * TAU).multiply(M(0, 0.55, 0, -0.5)), { deep: 0.16, rim: 0.1, colour: j % 2 ? 0xd9c59a : 0xb8a27a }); // the ruff
      b.add(cyl(0.3, 0.42, 1.9, 7), M(0, 0.35, 2.4, Math.PI / 2 + 0.25), REGALIA.stone, { jitter: 0.1 });
      b.add(new THREE.IcosahedronGeometry(0.6, 1), M(0, 0.1, 3.4), REGALIA.lit);
      b.add(new THREE.ConeGeometry(0.34, 1.7, 5), M(0, -0.25, 4.3, Math.PI / 2 + 0.5), 0xffffff, gilt);
      side(k => {
        // one wing is his own, and the other has been mended with whatever was lying about
        for (let j = 0; j < 5; j++) if (k < 0 || j !== 2) plate(b, [[-0.42, 0], [0.42, 0], [0.5, 2.4], [0, 3.6 - j * 0.3], [-0.5, 2.4]], M(k * 0.9, 0.2, 0.9 - j * 0.62, Math.PI / 2 - 0.08, 0, k * (-1.05 - j * 0.17)), { deep: 0.2, rim: 0.12, colour: k > 0 ? [0xb06a3c, 0xcfae7c, 0, 0x8c4a2e, 0xcfae7c][j] : j % 2 ? REGALIA.plate : REGALIA.lit });
      });
      b.add(cyl(0.55, 0.55, 2.6, 9), M(0, 1.45, -1.4, 0, 0, Math.PI / 2), 0x9c2f26, { jitter: 0.12 });
      for (const x of [-0.8, 0.8]) b.add(cyl(0.6, 0.6, 0.18, 9), M(x, 1.45, -1.4, 0, 0, Math.PI / 2), 0xffffff, gilt);
      b.add(new THREE.IcosahedronGeometry(0.42, 1), M(0.95, 0.9, -2.5), 0xb5653a);
    } else {
      f.add(lump(0.6, 0.6, 3.4), M(0, 0, -0.4), 0);
      for (let j = -2; j <= 2; j++) plate(b, [[-0.42, 0], [0.42, 0], [0.6, 1.4], [0, 2.7], [-0.6, 1.4]], M(j * 0.18, 0.1, 1.5, -0.35, 0, -j * 0.52), { deep: 0.22, rim: 0.15, colour: j % 2 ? REGALIA.plate : REGALIA.lit }); // the hood
      b.add(new THREE.OctahedronGeometry(0.6, 0), M(0, 0.1, 3.2, 0, 0, 0, 0.8, 0.7, 1.9), 0xffffff, gilt);
      for (let j = 0; j < 4; j++) plate(b, [[-0.6, -0.5], [0.6, -0.5], [0.7, 0.3], [0, 0.8], [-0.7, 0.3]], M(0, 0.5, 0.4 - j * 0.95, -Math.PI / 2 + 0.15, 0, 0, 1 - j * 0.12), { deep: 0.3, rim: 0.15, colour: j % 2 ? REGALIA.lit : REGALIA.stone });
      side(k => plate(b, [[-0.3, 0], [0.4, 0], [0.15, 3], [-0.25, 2]], M(k * 0.4, -0.2, -1.8, Math.PI / 2 + 0.2, 0, k * -1.9), { deep: 0.18, rim: 0.12, colour: REGALIA.plate }));
    }
    const root = new THREE.Group(),
      glow = gemMaterial(),
      heart = new THREE.Mesh(gem(0.95, 6, 5 + i, 0), glow),
      hull = new THREE.Mesh(carveGeometry(b.build(), 0.12), obs),
      hues: [number, number, number][] = [
        [2.6, 0.9, 0.3],
        [0.7, 0.5, 3],
        [0.25, 1.1, 0.6],
        [2.3, 1.7, 0.35],
      ],
      flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.75, 6, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: TIME, uC: { value: new THREE.Color(...hues[i]) }, uK: { value: 1 } },
          vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: `varying vec2 vU; uniform float uTime, uK; uniform vec3 uC; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 8., vU.y * 4. + uTime * 13.)); gl_FragColor = vec4(uC * pow(clamp(1. - vU.y, 0., 1.), 1.4) * (.5 + n) * uK * .55, 1.); }`,
        }),
      );
    (glow.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink);
    hull.castShadow = true;
    heart.rotation.x = -Math.PI / 2;
    heart.position.set(0, 0.35, -2.5);
    flame.position.set(0, 0, -2.6);
    root.add(hull, new THREE.Mesh(smoothed(f), flesh), heart, flame);
    root.scale.setScalar(1.35);
    root.rotation.order = 'YXZ';
    return new Raider(i, root, flame, glow);
  }

  /** Two ribbons of gold behind the one who overslept, once he has been through the old hull. */
  private readonly ribbons: readonly Ribbon[];
  gilt = false;
  /** The race has been won, and they come in after you. */
  private ended = false;
  /** Seconds since he came home to the free desert, or below 0 if he isn't there. */
  private homeT = -1;
  /** The fourth, who sleeps at his camp until somebody wakes him: see secrets.ts. */
  get late() {
    return this.list[3];
  }
  woken = false;
  camp = { s: 0, a: 0, b: 0 };
  /** How hard his ship shakes on its way up, 0 to 1. */
  rattle = 0;
  /** Seconds until his engine catches again: it dies on him just as the others go. */
  private stall = 0;
  private proud = 0;
  /** How many there are to race. */
  get many() {
    return this.woken ? 4 : 3;
  }
  /** Out over the stands, before anybody has lined up. */
  loose = false;
  /** Startled: they climb out of the way of what has just gone by under them. */
  shy = 0;
  /** Whether anybody has slammed yet. The first who may comes alongside to do it, so that the fight begins with something you see. */
  private bold = false;
  private flown = 0;
  private readonly post0 = { s: 0, a: 0, b: 0 };
  /** Where one belongs before the race: in its place on the line, or somewhere on the loop they fly over it. */
  private wait(i: number) {
    const o = this.post0;
    if (this.loose) {
      const u = this.flown * 0.62 + i * 2.1 + 0.4 * Math.sin(this.flown * 0.3 + i);
      o.s = Math.cos(u) * 105 - 20;
      o.a = Math.sin(u) * 46;
      o.b = 30 + i * 5 + Math.sin(u * 2) * 8 + this.shy * 26;
    } else {
      o.s = START + 12;
      o.a = [-13, 13, 24, -26][i];
      o.b = 8 + Math.sin(TIME.value * 2.3 + i) * 0.5;
    }
    return o;
  }
  /** `thumb`: on a phone, for whoever hasn't raced them yet. */
  reset(loose = false, thumb = false) {
    this.loose = loose;
    fit = this.match || (thumb ? RAIDER.thumb : RAIDER.plain);
    this.shy = 0;
    this.homeT = -1;
    this.ended = this.bold = false;
    this.next = this.cleared = 0;
    this.stall = 2.1;
    this.proud = this.rattle = 0;
    this.list.forEach((r, i) => {
      Object.assign(r, i < 3 ? this.wait(i) : this.woken ? { s: DASH.end[0], a: DASH.end[1], b: DASH.end[2] } : this.camp);
      r.turn = this.gorge.at(START).yaw;
      r.v = 0;
      r.hp = RAIDER.hp;
      r.left = RAIDER.lives;
      r.spinT = r.slamT = -1;
      r.done = r.lean = r.hit = r.away = r.sand = r.sore = 0;
      r.due = r.s;
      r.wrecked = false;
      r.slamRest = i < 3 ? 12.5 + i * 1.5 : 1e9; // he has enough to do as it is
      r.dropRest = i < 3 ? 16 + i * 1.8 : 1e9;
      r.mark.alive = false; // nobody can be shot before the start
      r.root.visible = true;
    });
    // whoever is on the line has been through the hull on his way there
    this.gilt = this.woken;
    for (const o of this.ribbons) {
      o.mesh.visible = false;
      o.reset(this.gorge.place(this.late.s, this.late.a, this.late.b, _a));
    }
    for (const m of this.mites) this.drop(m);
    for (const b of this.burrs) b.o.visible = false;
  }
  /** The race is over: what is left of the swarms goes back up into the storm. */
  calm() {
    for (const m of this.mites) this.drop(m);
    for (const b of this.burrs) b.o.visible = false;
  }
  end() {
    for (const m of this.marks) m.alive = false;
    for (const m of this.mites) this.drop(m);
    for (const b of this.burrs) b.o.visible = false;
  }

  /* ---------- the raiders ---------- */
  /** One is out of it for a moment, or for good. `luck` when it was no doing of yours. */
  spin(r: Raider, game: GameManager, luck = false) {
    if (r.spinT >= 0 || r.wrecked) return;
    const p = r.mark.pos,
      s = game.skiff;
    if (r.i < 3) r.left--; // the one who overslept always gets there in the end
    r.slamT = -1;
    if (r.left <= 0) {
      r.wrecked = true;
      r.mark.alive = r.root.visible = false;
      this.fx.blast(p.x, p.y, p.z, r.mark.vel.x * 0.4, r.mark.vel.z * 0.4);
      this.fx.shock(p.x, p.y, p.z, 30, 0.6, 2.6, 0.9, 2.4, false);
      this.audio.boom(p.x, p.z);
      if (!luck) game.hud.call('WRECKED', 'hot');
    } else {
      r.spinT = 0;
      r.hp = RAIDER.hp;
      this.fx.flash(p.x, p.y, p.z, 12, 0.25, 3, 1, 2.6);
      this.audio.spinOut(p.x, p.z);
      if (!luck) game.hud.call('SPUN OUT', 'parry');
    }
    if (luck) return;
    game.rig.shake(0.3);
    fill(s, 1);
    s.kick(0.6);
  }
  /** From his camp to the line without a look at anybody, through the old hull on the way. There he waits, and when the others line up his engine dies. */
  private dash(r: Raider, dt: number) {
    const h = this.gorge.hulk,
      { s: s1, a: a1, b: b1 } = this.camp,
      tilt = Math.tan(h.turn),
      way: readonly (readonly [s: number, a: number, b: number])[] = [
        [s1, a1, b1 + DASH.lift],
        ...[-1, 1].map(k => [h.s + k * (h.half + 5), h.a - k * (h.half + 5) * tilt, 9] as const),
        ...DASH.over,
        DASH.end,
      ],
      [end, , low] = DASH.end;
    r.v = damp(r.v, this.loose ? (r.s < h.s ? DASH.calm : DASH.gold) : DASH.late, 2.6, dt);
    r.s = Math.min(end, r.s + Math.min(r.v, (end - r.s) * 1.6 + 1) * dt);
    if (r.s >= end) {
      r.v = 0;
      r.a = DASH.end[1];
      r.b = low + (this.loose ? 0.4 * Math.sin(TIME.value * 2.3) : 0.12 * Math.sin(this.flown * 31));
      return;
    }
    const i = Math.max(1, way.findIndex(q => q[0] > r.s)),
      [p, q] = [way[i - 1], way[i]],
      u = smooth(p[0], q[0], r.s);
    // straight down the middle of the hull, and in long curves everywhere else
    r.a = lerp(p[1], q[1], i === 2 ? (r.s - p[0]) / (q[0] - p[0]) : u);
    r.b = lerp(p[2], q[2], u);
  }
  /** The gold he leaves behind him. */
  private streak(r: Raider, dt: number) {
    const on = this.gilt && !r.wrecked,
      v = r.mark.vel,
      fast = Math.hypot(v.x, v.y, v.z),
      far = r.mark.pos.distanceTo(this.fx.eye); // from afar it is laid wider, or nobody would see it
    this.ribbons.forEach((o, i) => {
      o.mesh.visible = on;
      if (!on) return;
      const p = _a.set(TIP[0] * (i ? 1 : -1), TIP[1], TIP[2]).applyQuaternion(r.root.quaternion).add(r.root.position);
      o.update(dt, p, r.root.visible ? 0.9 * smooth(6, 44, fast) : 0, 1.3, Math.max(1.9, far / 60), this.fx.eye);
      if (r.root.visible && fast > 12 && Math.random() < dt * 17) this.fx.spark(p.x, p.y, p.z, v.x * 0.4 + rand(-4, 4), v.y * 0.4 + rand(1, 7), v.z * 0.4 + rand(-4, 4), rand(0.4, 1), rand(0.06, 0.14), 3, rand(1.1, 1.7), 0.25, -3, 1);
    });
  }
  /** You have won. Whoever is far behind is brought up while nobody looks that way, so that it doesn't take long. Gives whether there is anybody to wait for. */
  finish() {
    this.ended = true;
    const by = (r: Raider) => (GATE - r.s) / RUSH.v + (r.i === 3 ? 1e6 : 0),
      left = this.list.filter(r => !r.wrecked && r.i < this.many).sort((p, q) => by(p) - by(q));
    let t: number = RUSH.gap[0];
    for (const r of left) {
      const own = (GATE - r.s) / RUSH.v;
      t = r.i === 3 ? clamp(own, t + RUSH.last[0], t + RUSH.last[1]) : Math.min(Math.max(own, 0), t + RUSH.gap[1]);
      r.s = GATE - t * RUSH.v;
      r.v = RUSH.v;
      r.spinT = r.slamT = -1;
      r.turn = this.gorge.at(r.s).yaw;
      r.mark.alive = false;
      if (r.i === 3) this.lift(r);
    }
    return left.length > 0;
  }
  /** Whether they are all in, and whether any of them is still to hit the wall. */
  get settled() {
    return !this.rushing && (!this.woken || this.late.s > RUSH.stay[0] - 3);
  }
  get rushing() {
    return this.list.some(r => r.i < 3 && !r.wrecked);
  }
  /** Only he is left, and waits past the gate. */
  park() {
    this.ended = true;
    const r = this.late;
    [r.s, r.a, r.b] = RUSH.stay;
    r.v = 0;
    this.lift(r);
  }
  /** Somewhere else all at once, without a streak from there to here. */
  private lift(r: Raider) {
    this.gorge.place(r.s, r.a, r.b, r.mark.pos);
    r.mark.vel.set(0, 0, 0);
    for (const o of this.ribbons) o.reset(r.mark.pos);
  }
  /** In through the gate, and then into the wall, or to a stop. */
  private rush(r: Raider, dt: number, game: GameManager) {
    const g = this.gorge,
      p = r.mark.pos,
      [la, lb] = RUSH.lanes[r.i];
    if (r.i === 3) {
      const [s, a, b] = RUSH.stay,
        u = smooth(GATE + 8, s, r.s);
      r.v = Math.min(RUSH.v, Math.max(0, s - r.s) * 2.4);
      r.s += r.v * dt;
      r.a = damp(r.a, lerp(la, a, u), 4, dt);
      r.b = damp(r.b, lerp(lb, b, u) + 0.5 * Math.sin(TIME.value * 2.3), 4, dt);
      return;
    }
    const [s, a, b] = RUSH.into[r.i],
      u = Math.max(0, (r.s - GATE) / (s - GATE)),
      steep = (2 * u * (a - la)) / (s - GATE);
    r.s += (r.v * dt) / Math.hypot(1, steep);
    r.a = u ? lerp(la, a, u * u) : damp(r.a, la, 5, dt);
    r.b = u ? lerp(lb, b, u) : damp(r.b, lb, 5, dt);
    if (u < 0.6 || (u < 1 && !g.solid(p.x, p.y, p.z))) return;
    // and that was that
    const v = r.mark.vel;
    r.wrecked = true;
    r.root.visible = false;
    this.fx.blast(p.x, p.y, p.z, v.x * -0.2, v.z * -0.2);
    // big enough to be seen from the gate, a quarter of a kilometre off: a ball of fire, rock out of the wall, and smoke that stands there for a while
    const back = Math.hypot(v.x, v.z) || 1,
      bx = -v.x / back,
      bz = -v.z / back;
    this.fx.flash(p.x + bx * 8, p.y, p.z + bz * 8, 90, 0.5, 3.4, 1.7, 0.7);
    this.fx.shock(p.x + bx * 4, p.y, p.z + bz * 4, 85, 0.8, 3.4, 1.5, 0.5, false);
    for (let i = 0; i < 34; i++) this.fx.puff(p.x + bx * 6 + rand(-9, 9), p.y + rand(-9, 9), p.z + bz * 6 + rand(-9, 9), bx * rand(4, 34) + rand(-22, 22), rand(-12, 24), bz * rand(4, 34) + rand(-22, 22), rand(0.5, 1.1), rand(6, 13), 3.2, rand(0.9, 1.6), 0.28);
    for (let i = 0; i < 26; i++) this.fx.puff(p.x + bx * 9 + rand(-10, 10), p.y + rand(-8, 12), p.z + bz * 9 + rand(-10, 10), bx * rand(2, 12) + rand(-6, 6), rand(6, 20), bz * rand(2, 12) + rand(-6, 6), rand(2, 3.6), rand(7, 14), 0.16, 0.1, 0.09);
    for (let i = 0; i < 40; i++) this.fx.spark(p.x, p.y, p.z, bx * rand(10, 70) + rand(-40, 40), rand(-20, 55), bz * rand(10, 70) + rand(-40, 40), rand(0.8, 1.8), rand(0.6, 1.3), 3.6, 1.8, 0.5, 16, 0.6);
    for (let i = 0; i < 18; i++) this.fx.shard(p.x, p.y, p.z, bx * rand(8, 40) + rand(-24, 24), rand(4, 34), bz * rand(8, 40) + rand(-24, 24), rand(1.4, 2.6), rand(2, 5), 0.62, 0.32, 0.17);
    this.audio.boom(p.x, p.z);
    game.rig.shake(0.3);
  }
  /** Home in the free desert, in out of the storm if `fresh`. */
  settle(fresh: boolean) {
    const r = this.late;
    r.wrecked = false;
    this.gilt = r.root.visible = true;
    this.homeT = fresh ? 0 : 99;
    this.eight(r);
    this.lift(r);
  }
  /** Where his figure of eight has him now. */
  private eight(r: Raider) {
    const t = this.homeT,
      u = t * EIGHT.pace,
      { s, a, b, from } = EIGHT,
      come = smooth(0, 8.5, t),
      show = 60 * (1 - smooth(9, 17, t)); // the first time he turns in front of whoever has just come out of the den, not under them
    r.s = lerp(from[0], s[0] + show - s[1] * Math.sin(u), come);
    r.a = lerp(from[1], a[0] + a[1] * Math.sin(2 * u - 0.9), come);
    r.b = lerp(from[2], b[0] + b[1] * Math.sin(u * 1.7), smooth(6.5, 13, t)); // over the arch, and only then down
  }
  /** What is left of them once the desert is free. */
  live(dt: number) {
    if (this.homeT < 0) return;
    const r = this.late;
    this.homeT += dt;
    this.eight(r);
    this.carry(r, dt, false);
    // now and then he can't help himself
    const roll = smooth(0, 1.2, (this.homeT % 17) - 9);
    r.root.rotation.z += roll * TAU;
    this.streak(r, dt);
  }
  /** Smoke from an engine that will not start. */
  private cough(r: Raider, dt: number) {
    const p = r.mark.pos;
    if (Math.random() < dt * 22) this.fx.puff(p.x + rand(-1, 1), p.y + 1, p.z + rand(-1, 1), rand(-2, 2), rand(3, 8), rand(-2, 2), rand(0.7, 1.3), rand(0.8, 1.7), 0.16, 0.13, 0.16);
  }
  private drive(r: Raider, dt: number, game: GameManager, racing: boolean) {
    const g = this.gorge,
      k = game.skiff,
      gap = r.s - g.s,
      c = g.at(r.s);
    r.hit = damp(r.hit, 0, 8, dt);
    r.mark.hit = r.hit;
    if (this.ended) {
      this.rush(r, dt, game);
      if (r.wrecked) return;
    } else if (!racing) {
      if (r.i === 3) {
        this.dash(r, dt);
        if (!this.loose && r.s > START - 90) this.cough(r, dt);
      } else {
        const o = this.wait(r.i);
        r.v = 0;
        r.s = damp(r.s, o.s, 2.6, dt);
        r.a = damp(r.a, o.a, 2.6, dt);
        r.b = damp(r.b, o.b, 2.6, dt);
      }
     } else if (r.i === 3 && this.stall > 0) {
      this.stall -= dt;
      r.v = this.stall > 0 ? 0 : 60;
      this.cough(r, dt);
    } else if (r.spinT >= 0) {
      r.spinT += dt;
      r.v = damp(r.v, RAIDER.slow, 2.6, dt);
      if (r.spinT > RAIDER.spin) {
        r.spinT = -1;
        r.sore = 3; // and it takes its time to get going again
      }
      const p = r.mark.pos;
      this.fx.puff(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), 0, rand(1, 5), 0, rand(0.5, 1), rand(0.7, 1.5), 0.2, 0.12, 0.28);
    } else {
      // the nearest one that is ready to comes alongside, but it never waits for you or hurries after you
      const first = !this.bold && r.slamRest <= 0 && !g.aside && Math.abs(gap) < 45 && !this.list.some(q => !q.wrecked && q.spinT < 0 && q.slamRest <= 0 && Math.abs(q.s - g.s) < Math.abs(gap)),
        // toward the end the one who overslept drops back behind everybody
        flag = r.i === 3 && this.list.some(q => q.i < 3 && !q.wrecked && q.s < r.s + 40) ? lerp(1, 0.6, smooth(GATE - 2400, GATE - 1200, r.s)) : 1,
        want = (pace(r) + clamp((r.due - r.s) * 0.05, -3, RAIDER.press)) * (1 - THICK * r.sand) * flag;
      r.v = damp(r.v, want, r.sore > 0 ? RAIDER.wind : r.sand ? 6 : 2.2, dt);
      r.sore -= dt;
      g.guide(r.s + r.v * 0.35, r.i, _g);
      if (r.i === 3) {
        // he gets past you, looks round to see whether you noticed, and that is as long as it lasts
        _g.a += Math.sin(this.flown * 2.7) * 7;
        _g.b += Math.sin(this.flown * 3.9) * 2.4;
        this.proud = gap > 8 && gap < 90 ? this.proud + dt : 0;
        if (this.proud > 2.6) {
          this.proud = 0;
          r.spinT = 0;
          this.audio.sputter(r.mark.pos.x, r.mark.pos.z);
        }
      }
      if (first) _g.a = g.a + (Math.sign(r.a - g.a) || 1) * 15;
      let pull = 3.2;
      const da = g.a - r.a;
      // two hulls can't be in one place, and one between you and the lens would fill the picture: behind you, they keep well out
      const out = 8 + 13 * smooth(4, -4, gap);
      if (gap < 7 && gap > -38 && r.slamT < 0 && Math.abs(_g.a - g.a) < out) {
        const k = -Math.sign(da || 1),
          room = g.wide(c, r.b) - 3.4;
        _g.a = Math.abs(g.a + k * out) < room ? g.a + k * out : k * room;
        pull = 5;
      }
      // beside you: it leans off, and then across
      r.slamRest -= dt;
      if (r.slamT < 0 && r.slamRest <= 0 && gap > -9 && gap < 22 && Math.abs(da) < SLAM.near && Math.abs(da) > 3 && g.b < SLAM.tall && !game.skiff.dead && !g.aside) {
        r.slamT = 0;
        this.bold = true;
        r.slamDir = Math.sign(da);
        this.audio.slamTell(r.mark.pos.x, r.mark.pos.z);
      }
      if (r.slamT >= 0) {
        r.slamT += dt;
        const p = r.mark.pos;
        if (r.slamT < SLAM.tell) {
          _g.a = r.a - r.slamDir * 7;
          _g.b = Math.min(g.b, SLAM.tall);
          pull = 5;
          r.v = damp(r.v, k.speed + clamp(-gap * 3, -38, 25), 6, dt); // it keeps level with you
          this.fx.spark(p.x, p.y, p.z, rand(-9, 9), rand(-3, 9), rand(-9, 9), 0.35, 0.14, 3.4, 1.5, 0.4, 0, 0.5);
        } else {
          const go = r.slamDir * 58 * dt;
          r.a += go;
          _g.a = r.a;
          _g.b = Math.min(g.b, SLAM.tall);
          r.v = damp(r.v, k.speed + clamp(-gap * 3, -20, 20), 8, dt);
          for (let i = 0; i < 3; i++) this.fx.spark(p.x + rand(-2, 2), p.y + rand(-1, 1), p.z + rand(-2, 2), 0, 0, 0, 0.3, 0.2, 3.4, 1.5, 0.4, 0, 0);
          if (!g.aside && Math.abs(gap) < 6 && Math.hypot(g.a - r.a, g.b - r.b) < SLAM.hit) this.met(r, game);
          if (r.slamT > SLAM.tell + SLAM.run) r.slamT = -1;
        }
        if (r.slamT < 0) r.slamRest = this.breath(r);
      }
      const w = g.wide(c, r.b) - 3.4;
      r.lean = damp(r.lean, clamp((_g.a - r.a) * 0.13, -1.1, 1.1), 7, dt);
      r.a = clamp(damp(r.a, _g.a, pull, dt), -w, w);
      r.b = damp(r.b, _g.b, pull, dt);
      // ahead of you: it leaves something behind
      r.dropRest -= dt;
      if (r.dropRest <= 0 && r.s > BURR.from && gap > 20 && gap < 120 && !g.aside) {
        r.dropRest = rand(...BURR.rest);
        const o = this.burrs.find(q => !q.o.visible);
        if (o) {
          o.o.visible = true;
          o.t = 0;
          o.s = r.s - 4;
          o.a = r.a;
          o.b = r.b;
          this.audio.burr(r.mark.pos.x, r.mark.pos.z);
        }
      }
    }
    if (racing && !this.ended && !(r.i === 3 && this.stall > 0)) r.due += pace(r, r.due) * (1 - THICK * r.sand) * dt;
    if (racing && !this.ended) {
      if (r.i === 3 && r.s > GATE - SHY - 80) {
        // whatever happened out there, everybody else is in before him
        r.v = Math.min(r.v, Math.max(0, GATE - SHY - r.s) * 1.6);
        if (r.v < 12) this.cough(r, dt);
      }
      r.s = Math.min(r.s + r.v * dt, LAST - 40 - r.i * 9);
    }
    // through the gate, and up into the storm: what is out there is not theirs to fight
    if (r.s > GATE + 60 && !this.ended) r.away += dt * 1.1;
    this.carry(r, dt, racing && !this.ended);
  }
  /** Puts it where it has got to. `along`: with its nose down the course, and otherwise the way it flies. */
  private carry(r: Raider, dt: number, along: boolean) {
    const g = this.gorge,
      at = r.mark.pos,
      wx = at.x,
      wy = at.y,
      wz = at.z;
    g.place(r.s, r.a, r.b + r.away * r.away * 22, at);
    if (r.away > 2.6) r.mark.alive = false;
    if (dt > 0) r.mark.vel.set(at.x - wx, at.y - wy, at.z - wz).multiplyScalar(1 / dt);
    if (r.mark.vel.lengthSq() > 2e4) r.mark.vel.set(0, 0, 0);
    const o = r.root,
      q = g.at(r.s);
    if (!along) {
      const v = r.mark.vel,
        quick = Math.hypot(v.x, v.z) > 13,
        // at a stop he looks at whoever is about, and on the line down the course
        eye = this.fx.eye,
        to = quick ? wrapAngle(Math.atan2(v.x, v.z) - Math.PI) : this.ended ? wrapAngle(Math.atan2(eye.x - at.x, eye.z - at.z) - Math.PI) : q.yaw,
        off = wrapAngle(to - r.turn);
      r.turn += off * (1 - Math.exp(-(quick ? 6 : 2.5) * dt));
      r.lean = damp(r.lean, quick ? clamp(off * -5, -0.9, 0.9) : 0, 5, dt);
    }
    o.position.copy(at);
    o.visible = !r.wrecked && r.away < 2.6 && at.distanceToSquared(this.fx.eye) > 90;
    o.rotation.set(-Math.atan(q.slope) * 0.7 + r.hit * 0.1, (along ? q.yaw : r.turn) + Math.PI - r.lean * 0.45 + (r.spinT >= 0 ? r.spinT * 11 : 0), r.lean + (r.spinT >= 0 ? r.spinT * 6 : 0));
    const quickly = r.mark.vel.lengthSq() > 900;
    r.flame.material.uniforms.uK.value = along || quickly ? (r.spinT >= 0 ? 0.15 : 0.9 + Math.max(r.v, quickly ? 45 : 0) / 90) : 0.5 + 0.3 * Math.sin(TIME.value * 9 + r.i * 2);
    r.flame.scale.z = along || quickly ? 0.35 + Math.max(r.v, quickly ? 45 : 0) / 130 : this.loose ? 1 : 0.5;
    (r.gem.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink).multiplyScalar(1 + r.hit * 2);
  }
  /** How long one waits before it slams again. They are in no hurry at first, and in more of one the nearer the gate is. */
  private breath(r: Raider) {
    return rand(...SLAM.rest) * lerp(1.9, 1, smooth(1500, 7500, r.s));
  }
  /** It slams into you, or into your roll. */
  private met(r: Raider, game: GameManager) {
    const s = game.skiff,
      g = this.gorge;
    r.slamT = -1;
    r.slamRest = this.breath(r);
    if (s.safe > 0 || s.plated) {
      r.left = Math.min(r.left, 2);
      this.spin(r, game);
      return;
    }
    const c = g.at(g.s),
      x = Math.cos(c.yaw) * r.slamDir,
      z = -Math.sin(c.yaw) * r.slamDir;
    s.vel.multiplyScalar(0.72);
    s.vel.x += x * 34;
    s.vel.z += z * 34;
    s.damage(8, x, z);
    this.audio.slam(r.mark.pos.x, r.mark.pos.z);
    r.a -= r.slamDir * 4;
  }

  /* ---------- the swarms ---------- */
  private drop(m: Mite) {
    m.wave = null;
    m.mark.alive = m.body.visible = false;
  }
  private call(kind: WaveKind) {
    const n = { vee: 9, ring: 8, stream: 10, wall: 13 }[kind],
      w: Wave = { kind, n: 0, fallen: 0, t: 0 };
    for (let j = 0; j < n; j++) {
      const m = this.mites.find(q => !q.wave);
      if (!m) break;
      w.n++;
      m.wave = w;
      m.j = j;
      m.t = m.va = m.vb = 0;
      m.dive = -1;
      m.mark.hp = SWARM.hp;
      m.mark.alive = m.body.visible = true;
      m.s = this.gorge.s + (kind === 'vee' ? 270 : kind === 'wall' ? 300 : kind === 'ring' ? 120 : -30 - j * 9);
      const [a, b] = this.post(m);
      m.a = a;
      m.b = b + 44;
    }
    this.audio.swarm();
  }
  /** Where in the formation it belongs. */
  private post(m: Mite): readonly [number, number] {
    const j = m.j,
      c = this.gorge.at(clamp(m.s, 0, this.gorge.long)),
      t = m.wave!.t,
      w = Math.min(c.w, 34);
    switch (m.wave!.kind) {
      case 'vee': {
        const k = j - 4;
        return [k * Math.min(5, (w - 7) / 4), 11 + Math.abs(k) * 2.6];
      }
      case 'ring': {
        const u = (j / 8) * TAU + t * 1.5,
          r = Math.min(12, w * 0.5);
        return [Math.cos(u) * r, 16 + Math.sin(u) * 9];
      }
      case 'stream':
        return [Math.sin(t * 1.9 - j * 0.34) * (w * 0.62), 15 + Math.sin(t * 2.7 - j * 0.34) * 6];
      default: {
        // five across and three high, with two left out: there is always a way through
        const q = j < 6 ? j : j + 1,
          x = q % 5,
          y = (q / 5) | 0;
        return [(x - 2) * Math.min(8.5, (w - 5) / 2) + Math.sin(t * 1.3) * 4, 7 + y * 7.5];
      }
    }
  }
  private fly(m: Mite, dt: number, game: GameManager) {
    const g = this.gorge,
      k = game.skiff,
      w = m.wave!,
      pace = Math.max(k.fwd, 20),
      gap = m.s - g.s;
    m.t += dt;
    let speed = 0;
    if (m.dive < 0) {
      const [a, b] = this.post(m),
        come = w.kind === 'stream' ? 0.5 : 1.6;
      m.a = damp(m.a, a, 6, dt);
      m.b = damp(m.b, b, come + smooth(0, 1, m.t) * 3, dt);
      if (w.kind === 'vee') {
        speed = -14;
        if (gap < 135 + m.j * 5) m.dive = 0;
      } else if (w.kind === 'wall') {
        speed = -10;
        if (gap < -10) return this.drop(m);
      } else if (w.kind === 'ring') {
        speed = pace + clamp((74 - gap) * 2, -60, 60);
        if (w.t > 3.4 + m.j * 0.62) m.dive = 0;
      } else {
        speed = pace + (gap < 70 + m.j * 5 ? 34 : -4);
        if (w.t > 3.6 + m.j * 0.5) m.dive = 0;
      }
      if (m.dive === 0) this.audio.dive(m.mark.pos.x, m.mark.pos.z);
    } else {
      // wings fold, and then it comes straight for where you will be. It can turn a little, not enough to follow a dodge
      const p = m.mark.pos;
      m.dive += dt;
      if (m.dive < SWARM.tell) {
        speed = pace * (w.kind === 'vee' ? 0.2 : 1);
        m.va = (g.a - m.a) * 0.9;
        m.vb = (g.b - m.b) * 0.9;
      } else {
        speed = Math.min(-8, pace - 72);
        const t = Math.max(0.25, gap / Math.max(20, pace - speed));
        m.va = damp(m.va, clamp((g.a - m.a) / t, -34, 34), gap > 34 ? 5 : 0, dt);
        m.vb = damp(m.vb, clamp((g.b - m.b) / t, -34, 34), gap > 34 ? 5 : 0, dt);
        m.a += m.va * dt;
        m.b = Math.max(2.5, m.b + m.vb * dt);
        this.fx.spark(p.x, p.y, p.z, 0, 0, 0, 0.32, 0.16, 2, 0.6, 3.2, 0, 0);
        if (gap < -12) return this.drop(m);
      }
    }
    m.s += speed * dt;
    if (m.s < 4 || m.s > g.long - 6) return this.drop(m);
    const at = m.mark.pos,
      c = g.at(m.s),
      yaw = c.yaw;
    if (c.cave > 0.5) m.b = Math.min(m.b, c.h - 5);
    _a.copy(at);
    g.place(m.s, m.a, m.b, at);
    if (m.t > dt && dt > 0) m.mark.vel.copy(at).sub(_a).multiplyScalar(1 / dt);
    else m.mark.vel.set(0, 0, 0);
    m.mark.hit = damp(m.mark.hit, 0, 9, dt);
    // facing you, wings beating, and folded back along the body in a dive
    const fold = m.dive < 0 ? 0 : smooth(0, SWARM.tell, m.dive),
      beat = Math.sin(TIME.value * 34 + m.j * 1.7) * 0.75 * (1 - fold) + 0.15,
      o = m.body;
    o.position.copy(at);
    _e.set(clamp(-m.vb * 0.03, -0.6, 0.6), yaw + clamp(m.va * 0.02, -0.5, 0.5), fold ? m.dive * 5 : Math.sin(TIME.value * 3 + m.j) * 0.3, 'YXZ');
    o.quaternion.setFromEuler(_e);
    o.scale.setScalar(1.15 + m.mark.hit * 0.3 + (m.dive >= 0 && m.dive < SWARM.tell ? 0.25 : 0));
    m.wings.forEach((q, i) => {
      _e.set(0, fold * (i ? -1.25 : 1.25), (i ? -1 : 1) * beat);
      q.quaternion.copy(_q.setFromEuler(_e));
    });
    // contact
    if (!g.aside && Math.abs(m.s - g.s) < SWARM.r && Math.hypot(m.a - g.a, m.b - g.b) < SWARM.r) {
      const safe = k.safe > 0 || k.plated;
      this.burst(m, game, safe);
      if (!safe) {
        k.vel.multiplyScalar(0.8);
        k.damage(5, 0, 0);
      }
    }
  }
  /** One is gone. The last of a swarm pays for all of them. */
  private burst(m: Mite, game: GameManager, won: boolean) {
    const p = m.mark.pos,
      v = m.mark.vel,
      w = m.wave!,
      s = game.skiff;
    for (let i = 0; i < 14; i++) this.fx.spark(p.x, p.y, p.z, v.x * 0.5 + rand(-20, 20), v.y * 0.5 + rand(-16, 20), v.z * 0.5 + rand(-20, 20), rand(0.25, 0.6), rand(0.1, 0.24), 2.2, 0.7, 3, 6, 1);
    for (let i = 0; i < 4; i++) this.fx.shard(p.x, p.y, p.z, v.x * 0.5 + rand(-14, 14), rand(2, 14), v.z * 0.5 + rand(-14, 14), rand(0.5, 1), rand(0.3, 0.7), 0.12, 0.07, 0.17);
    this.fx.flash(p.x, p.y, p.z, 6, 0.14, 2, 0.8, 2.8);
    this.audio.crack(p.x, p.z);
    this.drop(m);
    if (!won) return;
    fill(s, 0.12);
    if (++w.fallen < w.n) return;
    this.cleared++;
    game.hud.call('SWARM CLEARED', 'hot');
    this.audio.chime(5);
    fill(s, 1);
    s.kick(1);
  }

  /** Something here is shot. True if that finished it. */
  strike(c: SandMark, dmg: number, game: GameManager) {
    c.hit = 1;
    const r = this.list.find(q => q.mark === c);
    if (r) {
      r.hit = 1;
      if (r.spinT >= 0) return false;
      r.hp -= dmg;
      if (r.hp > 0) return false;
      this.spin(r, game);
      return true;
    }
    c.hp -= dmg;
    const m = this.mites.find(q => q.mark === c);
    if (c.hp > 0 || !m?.wave) return false;
    this.burst(m, game, true);
    return true;
  }
  /** In the hollow of air behind a raider: 0 to 1. */
  get tow() {
    let k = 0;
    const g = this.gorge;
    if (g.aside) return 0;
    for (const r of this.list) if (!r.wrecked && r.spinT < 0) k = Math.max(k, smooth(4, 9, r.s - g.s) * smooth(48, 34, r.s - g.s) * smooth(6.5, 3, Math.hypot(r.a - g.a, r.b - g.b)));
    return k;
  }

  update(dt: number, game: GameManager, racing: boolean, over: boolean) {
    this.flown += dt;
    const g = this.gorge,
      k = game.skiff;
    for (const r of this.list) {
      if (r.i < 3 || this.woken) {
        if (!r.wrecked) this.drive(r, dt, game, racing);
        if (r.i === 3) this.streak(r, dt);
        continue;
      }
      // asleep, with his ship on the sand beside him
      const o = r.root,
        c = g.at(this.camp.s),
        q = this.rattle;
      g.place(this.camp.s, this.camp.a, this.camp.b + q * DASH.lift, r.mark.pos);
      r.b = this.camp.b + q * DASH.lift;
      o.visible = g.s < -500;
      o.position.copy(r.mark.pos);
      o.rotation.set(-0.05 - q * 0.2 * Math.sin(TIME.value * 13), (r.turn = c.yaw) + Math.PI, 0.12 + q * 0.4 * Math.sin(TIME.value * 17));
      r.flame.material.uniforms.uK.value = q * (0.4 + Math.random());
      r.flame.scale.z = 0.1 + q;
    }
    if (racing && !over && this.next < WAVES.length && g.s > WAVES[this.next][0]) {
      const [, kind] = WAVES[this.next++];
      if (!g.aside) this.call(kind);
    }
    const waves = new Set<Wave>();
    let near = 1e9;
    for (const m of this.mites) {
      if (!m.wave) continue;
      waves.add(m.wave);
      near = Math.min(near, Math.abs(m.s - g.s));
      this.fly(m, dt, game);
    }
    for (const w of waves) w.t += dt;
    if ((this.buzzT -= dt) < 0 && near < 110) {
      this.buzzT = 0.16;
      this.audio.wings(1 - near / 110);
    }
    for (const b of this.burrs) {
      if (!b.o.visible) continue;
      b.t += dt;
      if (b.t > BURR.life || b.s < g.s - 14) {
        b.o.visible = false;
        continue;
      }
      g.place(b.s, b.a, b.b + Math.sin(b.t * 2.4) * 0.6, b.o.position);
      b.o.rotation.set(b.t * 1.7, b.t * 2.3, 0);
      const pulse = smooth(0, 0.45, b.t) * (1.05 + 0.16 * Math.sin(b.t * 11));
      b.o.scale.setScalar(pulse);
      if (Math.random() < dt * 14) this.fx.spark(b.o.position.x + rand(-2, 2), b.o.position.y + rand(-2, 2), b.o.position.z + rand(-2, 2), 0, rand(1, 5), 0, 0.5, 0.12, 2.4, 0.8, 3, -4, 1);
      if (g.aside || Math.abs(b.s - g.s) > BURR.r || Math.hypot(b.a - g.a, b.b - g.b) > BURR.r) continue;
      b.o.visible = false;
      const p = b.o.position;
      this.fx.shock(p.x, p.y, p.z, 16, 0.4, 2.4, 0.8, 3, false);
      for (let i = 0; i < 22; i++) this.fx.spark(p.x, p.y, p.z, rand(-30, 30), rand(-20, 30), rand(-30, 30), rand(0.3, 0.7), rand(0.1, 0.26), 2.4, 0.8, 3, 8, 1);
      this.audio.burst(p.x, p.z);
      if (k.safe > 0 || k.plated || k.phased) continue;
      k.vel.multiplyScalar(lerp(0.45, 0.6, Math.random()));
      k.damage(8, 0, 0);
    }
  }
}
