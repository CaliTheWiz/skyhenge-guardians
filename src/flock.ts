/* SKYHENGE GUARDIANS / flock.ts
   Something to fight at home: three of the Void Titan's fliers, cut in stone and asleep on broken columns. Flying up to them wakes them. The stone
   bursts off and they go for you as they would in a run, and once all are down they sit there again. Their shots cost nothing, as nothing does at
   home. They are the enemies of foes.ts and the sentinel of entities.ts; what is here is where they sleep and when they are up. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, rand, seeded, smooth } from './config';
import { FLOCK } from './layout';
import { carved } from './runes';
import { TIME } from './textures';
import { arc, crown, gaze, jaw, mask, plate } from './titan';
import { GeoBatch, M, PropBatch, cyl } from './world';
import type { AudioEngine } from './audio';
import type { SentinelDrone } from './entities';
import type { Foe, FoePack } from './foes';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { Collider } from './types';

const STONE = 0xb4a596,
  PALE = 0xc9bba9,
  GOLD = 0xe0a356,
  /** How big all of it is, and each of them on its column. */
  BIG = 1.25,
  SIZE = 1.55,
  REACH = 15, // how near you fly to wake them, and how far off you have to go before they will wake again
  CLEAR = 26,
  LEASH = 200, // so far off, for so many seconds, and they give up and go back to sleep
  BORED = 3,
  REST = 3.5; // seconds from the last one down until they sit there again
/** Each column: how tall it is and who sits on it. They stand in a ring and look outward, so that there is a face to see from every side. */
const SEATS = [
  { tall: 7.4, who: 'flanker' },
  { tall: 10.2, who: 'sentinel' },
  { tall: 5.4, who: 'flanker' },
] as const;

interface Sleeper {
  readonly mesh: THREE.Mesh;
  readonly eyes: Prop;
  /** The middle of it, which is where it comes out of the stone. */
  readonly heart: THREE.Vector3;
  readonly who: (typeof SEATS)[number]['who'];
  /** The one that is up instead of it. */
  up: Foe | SentinelDrone | null;
  /** How far it is back in its place, 0 to 1. */
  k: number;
}

export class Flock {
  /** The middle of its foot. */
  readonly at: THREE.Vector3;
  readonly post: Collider;
  readonly sleepers: Sleeper[] = [];
  /** `asleep` until you come, then one after another they wake, are `up` until the last is down, and there is a `rest` before they are back. */
  state: 'asleep' | 'waking' | 'up' | 'rest' = 'asleep';
  private t = 0;
  private away = true;
  private far = 0;
  private readonly runes: Prop[] = [];
  private readonly spot = new THREE.Group();
  /** What the flankers circle while you are out of their reach, and what the sentinel does. */
  private readonly over: THREE.Vector3;
  private readonly beat: { readonly pos: THREE.Vector3 };

  constructor(
    scene: THREE.Scene,
    root: THREE.Group,
    world: WorldBuilder,
    stone: (b: GeoBatch) => [THREE.BufferGeometry, THREE.Material],
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const { x, z, turn } = FLOCK,
      { spot } = this,
      y = world.ground(x, z, 90),
      b = new GeoBatch(seeded(81)),
      glow = new THREE.MeshBasicMaterial();
    this.at = new THREE.Vector3(x, y, z);
    this.over = new THREE.Vector3(x, y + 26, z);
    this.beat = { pos: new THREE.Vector3(x, y + 18, z) }; // over the tops of the old stones
    spot.position.copy(this.at);
    spot.rotation.y = turn;
    spot.scale.setScalar(BIG);
    root.add(spot);
    b.patina = true;
    // two round steps, sunk far enough for the slope, and the three columns
    b.add(cyl(5.7, 6.1, 5, 12), M(0, -1.4), STONE, { rough: 0.22, moss: 0.5 }).add(cyl(4.7, 4.9, 1, 12), M(0, 1.5), STONE, { rough: 0.14, moss: 0.3 }).add(cyl(4.96, 4.96, 0.22, 12), M(0, 1.2), GOLD, { gold: 1 });
    const marks = [0, 1, 2].map(n => new PropBatch(scene, carved(new GeoBatch(seeded(82)), n, M(), 0xffffff).build(), glow, SEATS.length, { tint: true })),
      stones: THREE.Material[] = [];
    SEATS.forEach(({ tall }, i) => {
      const seat = M(0, 0, 0, 0, (i / 3) * TAU).multiply(M(0, 1.8, 2.7));
      b.add(cyl(1.3, 1.62, tall, 8), seat.clone().multiply(M(0, tall / 2)), STONE, { rough: 0.16, moss: 0.25, ao: 0.3 });
      b.add(cyl(1.95, 1.4, 0.8, 8), seat.clone().multiply(M(0, tall)), STONE, { rough: 0.12 }).add(cyl(1.72, 1.72, 0.26, 8), seat.clone().multiply(M(0, tall - 0.55)), GOLD, { gold: 1 });
      const rune = marks[i].add(spot);
      M(0, 0, 0, 0, (i / 3) * TAU).multiply(M(0, 1.8 + tall * 0.56, 2.7 + 1.42, -0.06, 0, 0, 1.15, 1.15, 1)).decompose(rune.position, rune.quaternion, rune.scale);
      this.runes.push(rune);
    });
    const rock = new THREE.Mesh(...stone(b));
    rock.castShadow = rock.receiveShadow = true;
    spot.add(rock);
    stones.push(rock.material as THREE.Material);
    const shapes = { flanker: this.flanker(), sentinel: this.sentinel() },
      looks = {
        flanker: { geo: carveGeometry(shapes.flanker[0].build(), 0.08), eyes: new PropBatch(scene, shapes.flanker[1].build(), glow, 2, { tint: true }) },
        sentinel: { geo: carveGeometry(shapes.sentinel[0].build(), 0.08), eyes: new PropBatch(scene, shapes.sentinel[1].build(), glow, 1, { tint: true }) },
      };
    spot.updateMatrixWorld(true);
    SEATS.forEach(({ tall, who }, i) => {
      const mesh = new THREE.Mesh(looks[who].geo, stones[0]),
        eyes = looks[who].eyes.add(mesh);
      mesh.castShadow = mesh.receiveShadow = true;
      M(0, 0, 0, 0, (i / 3) * TAU).multiply(M(0, 1.8 + tall + 0.4, 2.7)).decompose(mesh.position, mesh.quaternion, mesh.scale);
      mesh.scale.setScalar(SIZE);
      spot.add(mesh);
      this.sleepers.push({ mesh, eyes, who, heart: mesh.position.clone().add(new THREE.Vector3(0, 2 * SIZE, 0)).applyMatrix4(spot.matrixWorld), up: null, k: 1 });
    });
    this.post = { x, z, r: 4.6 * BIG, low: y - 6, top: y + 16 * BIG, nm: 0, mono: false };
    this.light();
  }
  /** A flanker with its wings folded round it: the mask over a mantle of long feathers. Its feet are at the origin. Returns the stone and the light. */
  private flanker(): [GeoBatch, GeoBatch] {
    const b = new GeoBatch(seeded(83)),
      u = new GeoBatch(seeded(84)),
      face = M(0, 2.75, 0.42, 0.16);
    b.patina = true;
    u.lit = false;
    b.add(cyl(0.62, 0.8, 2.6, 8), M(0, 1.3, 0), STONE, { rough: 0.08 });
    b.add(new THREE.DodecahedronGeometry(0.95, 1), M(0, 2.8, -0.2), STONE, { rough: 0.05 });
    mask(b, face);
    jaw(b, face);
    crown(b, M(0, 2.6, 0.2, -0.45), 5, 1.7, 1.05);
    gaze(u, face);
    // the feathers of each wing overlap from the breast round to the back, the longest at the front
    for (const s of [1, -1])
      for (let i = 0; i < 4; i++) {
        const L = 3 - i * 0.28;
        plate(b, [[-0.42, 0.1], [-0.5, -L * 0.5], [0, -L], [0.5, -L * 0.5], [0.42, 0.1]], M(0, 2.45 - i * 0.04, 0, 0, s * (0.5 + i * 0.66)).multiply(M(0, 0, 0.98 - i * 0.05, -0.1, 0, s * 0.1)), { deep: 0.16, rim: 0.09, colour: i % 2 ? STONE : PALE });
      }
    for (const s of [1, -1]) b.add(new THREE.OctahedronGeometry(1, 0), M(s * 0.95, 2.35, 0.25, 0, 0, 0, 0.36, 0.5, 0.5), GOLD, { gold: 1 });
    return [b, u];
  }
  /** The sentinel, shut: its eye in the ring, the broken wheel behind it, on a short stem. */
  private sentinel(): [GeoBatch, GeoBatch] {
    const b = new GeoBatch(seeded(85)),
      u = new GeoBatch(seeded(86));
    b.patina = true;
    u.lit = false;
    b.add(cyl(0.4, 0.85, 1.3, 8), M(0, 0.6), STONE, { rough: 0.08 }).add(cyl(0.62, 0.62, 0.18, 8), M(0, 1.05), GOLD, { gold: 1 });
    b.add(new THREE.IcosahedronGeometry(1.1, 2), M(0, 2.15), STONE, { rough: 0.04 });
    b.add(new THREE.TorusGeometry(0.72, 0.18, 6, 16), M(0, 2.15, 0.86), GOLD, { gold: 1 });
    // lids over the eye, with a slit of light between them
    for (const s of [1, -1]) plate(b, s > 0 ? [[-0.62, 0.07], [0.62, 0.07], [0.42, 0.5], [-0.42, 0.5]] : [[-0.62, -0.07], [-0.42, -0.5], [0.42, -0.5], [0.62, -0.07]], M(0, 2.15, 0.98), { deep: 0.16, rim: 0.06, colour: PALE });
    u.add(new THREE.OctahedronGeometry(1, 0), M(0, 2.15, 1.0, 0, 0, 0, 0.6, 0.1, 0.08), 0xffffff);
    crown(b, M(0, 1.7, -0.1, -0.12), 5, 1.4, 0.95);
    for (let i = 0; i < 3; i++) arc(b, 1.75, 0.32, 0.16, (i / 3) * TAU + 0.35, (i / 3) * TAU + 2.05, GOLD, { gold: 1, n: 8, mat: M(0, 2.15, -0.6) });
    // the four blades, folded down its sides
    for (const s of [1, -1]) for (const i of [0, 1]) plate(b, [[-0.3, 0.3], [-0.36, -0.7], [0, -1.9], [0.36, -0.7], [0.3, 0.3]], M(0, 2.1, 0, 0, s * (1.15 + i * 0.85)).multiply(M(0, 0, 1.12, -0.12)), { deep: 0.14, rim: 0.08, colour: i ? STONE : PALE });
    return [b, u];
  }
  /** You are home again: all of them are in their places, whatever went on before. */
  wake() {
    this.state = 'asleep';
    this.away = true;
    this.far = this.t = 0;
    for (const s of this.sleepers) {
      s.up = null;
      this.set(s, 1);
    }
  }
  /** How far it is out of the ground, where it comes up during a run that is turning into home. */
  rise(k: number) {
    this.spot.visible = k > 0;
    this.spot.position.y = this.at.y - (1 - smooth(0, 1, k)) * 24 * BIG;
    this.standing = k === 1;
  }
  private standing = true;
  private set(s: Sleeper, k: number) {
    s.k = k;
    s.mesh.visible = k > 0;
    s.mesh.scale.setScalar(SIZE * (0.2 + 0.8 * smooth(0, 1, k)));
  }
  private light(near = 0) {
    const t = TIME.value;
    this.runes.forEach((q, i) => {
      const k = this.state === 'asleep' ? 0.55 + 0.35 * Math.sin(t * 1.3 + i * 2.1) + near * 1.2 : 0.06;
      q.tint.setRGB(1.25 * k, 0.5 * k, 2.4 * k);
    });
    // the pink that says shoot here is barely lit until they are the ones to shoot
    const k = this.state === 'waking' ? 1.5 : 0.14 + 0.05 * Math.sin(t * 1.3) + near * 0.5;
    for (const s of this.sleepers) s.eyes.tint.setRGB(2.3 * k, 0.28 * k, 0.95 * k);
  }
  private burst({ heart: p }: Sleeper) {
    for (let i = 0; i < 30; i++) {
      const a = rand(TAU),
        e = rand(-0.6, 1),
        c = Math.sqrt(1 - e * e),
        v = rand(8, 24),
        g = rand(0.42, 0.62);
      this.fx.shard(p.x + Math.cos(a) * c * 1.4, p.y + e * 2, p.z + Math.sin(a) * c * 1.4, Math.cos(a) * c * v, e * v + 4, Math.sin(a) * c * v, rand(0.7, 1.4), rand(0.3, 0.85), g, g * 0.9, g * 0.8);
      if (i % 2) this.fx.puff(p.x, p.y + rand(-2, 2), p.z, Math.cos(a) * v * 0.4, rand(0, 4), Math.sin(a) * v * 0.4, rand(0.6, 1.2), rand(0.8, 1.8), 0.62, 0.55, 0.48);
    }
  }
  /** Those that are up, for the game to keep in check. */
  get flying() {
    return this.sleepers.map(s => s.up).filter(q => !!q?.alive) as (Foe | SentinelDrone)[];
  }
  /** `keen`: somebody is flying, and could wake them. */
  update(dt: number, ship: THREE.Vector3, foes: FoePack, sentinel: SentinelDrone, keen: boolean) {
    const { at, fx } = this,
      d = Math.hypot(ship.x - at.x, ship.z - at.z),
      level = ship.y > at.y - 5 && ship.y < at.y + 32;
    this.t += dt;
    if (d > CLEAR || !level) this.away = true;
    if (this.state === 'asleep') {
      if (keen && this.away && this.standing && level && d < REACH) {
        this.state = 'waking';
        this.t = 0;
        this.audio.crumble();
      }
    } else if (this.state === 'waking') {
      this.sleepers.forEach((s, i) => {
        if (!s.k || this.t < 0.25 + i * 0.5) return;
        this.set(s, 0);
        this.burst(s);
        if (s.who === 'flanker') s.up = foes.practise(s.heart, this.over);
        else {
          sentinel.reset(this.beat);
          sentinel.pos.copy(s.heart);
          s.up = sentinel;
          this.audio.summon(s.heart.x, s.heart.z);
        }
      });
      if (this.sleepers.every(s => !s.k)) this.state = 'up';
    } else if (this.state === 'up') {
      this.far = at.distanceTo(ship) > LEASH ? this.far + dt : 0;
      if (this.far > BORED) {
        for (const q of this.flying) {
          fx.flash(q.pos.x, q.pos.y, q.pos.z, 7, 0.3, 1.2, 0.5, 2.2);
          if (q.kind === 'drone') q.fall();
          else foes.dismiss(q);
        }
      }
      if (!this.flying.length) {
        this.state = 'rest';
        this.far = this.t = 0;
      }
    } else {
      this.sleepers.forEach((s, i) => {
        const k = Math.min(1, Math.max(0, (this.t - REST - i * 0.35) / 0.8));
        if (k > 0 && !s.k) for (let n = 0; n < 10; n++) fx.puff(s.heart.x, s.heart.y - 2.6, s.heart.z, rand(-5, 5), rand(0, 4), rand(-5, 5), rand(0.6, 1.1), rand(0.7, 1.5), 0.62, 0.55, 0.48);
        if (k !== s.k) this.set(s, k);
      });
      if (this.sleepers.every(s => s.k === 1)) {
        this.state = 'asleep';
        this.away = d > CLEAR; // whoever is still beside them flies off first
      }
    }
    this.light(this.state === 'asleep' ? 1 - smooth(REACH, 70, d) : 0);
  }
}
