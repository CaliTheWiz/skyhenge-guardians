/* SKYHENGE GUARDIANS / primer.ts
   The obelisk at home that plays the tutorial again: black stone with lava in its runes, like the tunnels it leads back to.
   It has an island to itself. Flying up to it asks whether to start the lessons; the rules live in GameManager. */
import * as THREE from 'three';
import { TAU, rand, seeded, smooth } from './config';
import { PRIMER } from './layout';
import { carved } from './runes';
import { TIME } from './textures';
import { GeoBatch, M, PropBatch, box, cyl } from './world';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { Collider } from './types';

const TALL = 36,
  WIDE = 5, // from the middle to a corner, at the foot
  REACH = 11, // how near you fly for it to ask, and how far off you have to go before it will ask again
  CLEAR = 24,
  BASALT = 0x3b2f3d,
  GOLD = 0xe0a356,
  /** Runes up each face, and rocks afloat round it. */
  RUNGS = 4,
  ROCKS = 7;

export class Primer {
  /** The middle of its foot. */
  readonly at: THREE.Vector3;
  readonly post: Collider;
  private readonly runes: Prop[] = [];
  private readonly rocks: Prop[] = [];
  private readonly pool: Prop;
  private away = true;
  private readonly spot = new THREE.Group();
  /** How far it is out of the ground, where it comes up during a run that is turning into home. */
  private up = 1;

  constructor(
    scene: THREE.Scene,
    root: THREE.Group,
    world: WorldBuilder,
    stone: (b: GeoBatch) => [THREE.BufferGeometry, THREE.Material],
    private readonly fx: VFXPool,
  ) {
    const isl = world.islands[PRIMER.isle],
      { spot } = this,
      b = new GeoBatch(seeded(69)),
      glow = new THREE.MeshBasicMaterial(),
      put = <T extends THREE.Object3D>(o: T, m: THREE.Matrix4) => (m.decompose(o.position, o.quaternion, o.scale), o);
    this.at = new THREE.Vector3(isl.x, world.ground(isl.x, isl.z, isl.base + 40), isl.z);
    spot.position.copy(this.at);
    spot.rotation.y = PRIMER.turn;
    root.add(spot);
    b.patina = true;
    // a round step with lava lying in it, broken where the lava runs over
    for (let i = 0; i < 14; i++) if (i % 5 !== 3) b.add(box(3.5, 2.2, 2.2), M(0, 0.2, 0, 0, (i / 14) * TAU).multiply(M(0, 0, 8.6)), BASALT, { rough: 0.3, moss: 0.1 });
    b.add(box(8.4, 2.4, 8.4), M(0, 0.6), BASALT, { rough: 0.22 }).add(box(7.6, 0.4, 7.6), M(0, 1.9), GOLD, { gold: 1 });
    b.add(cyl(WIDE * 0.68, WIDE, TALL, 4), M(0, 1.8 + TALL / 2, 0, 0, Math.PI / 4), BASALT, { rough: 0.3, ao: 0.35 });
    b.add(cyl(WIDE * 0.74, WIDE * 0.74, 0.7, 4), M(0, 1.8 + TALL, 0, 0, Math.PI / 4), GOLD, { gold: 1 });
    b.add(cyl(0.02, WIDE * 0.68, 4.8, 4), M(0, 4.5 + TALL, 0, 0, Math.PI / 4), BASALT, { rough: 0.12 });
    const rock = new THREE.Mesh(...stone(b));
    rock.castShadow = rock.receiveShadow = true;
    spot.add(rock);
    this.pool = new PropBatch(scene, new THREE.CircleGeometry(7.9, 28).rotateX(-Math.PI / 2), glow, 1, { tint: true }).add(spot);
    this.pool.position.y = 0.75;
    // one rune over another on every face, each a little smaller than the last
    const marks = [0, 1, 2].map(n => new PropBatch(scene, carved(new GeoBatch(seeded(70)), n, M(), 0xffffff).build(), glow, RUNGS * 4, { tint: true }));
    for (let face = 0; face < 4; face++)
      for (let i = 0; i < RUNGS; i++) {
        const up = (i + 0.62) / (RUNGS + 0.2),
          out = WIDE * (1 - 0.32 * up) * Math.SQRT1_2 + 0.03,
          size = 1.65 - up * 0.5;
        this.runes.push(put(marks[(i + face) % 3].add(spot), M(0, 0, 0, 0, (face * TAU) / 4).multiply(M(0, 1.8 + up * TALL, out, -0.03, 0, 0, size, size, 1))));
      }
    const stones = new PropBatch(scene, ...stone(new GeoBatch(seeded(73)).add(new THREE.DodecahedronGeometry(1, 0), null, BASALT, { rough: 0.3 })), ROCKS, { shadow: true });
    for (let i = 0; i < ROCKS; i++) this.rocks.push(stones.add(spot));
    this.post = { x: this.at.x, z: this.at.z, r: WIDE * 0.86, low: this.at.y - 6, top: this.at.y + TALL + 5, nm: 0, mono: false };
  }
  /** Where the sign and the eye find it. */
  get heart() {
    return this.at.y + TALL * 0.5;
  }
  /** You are home again, and it waits for you to come. */
  wake() {
    this.away = true;
  }
  rise(k: number) {
    this.up = k;
    this.spot.visible = k > 0;
    this.spot.position.y = this.at.y - (1 - smooth(0, 1, k)) * (TALL + 12);
  }
  /** Whether something here would stand in the way of flying up to it. */
  near(p: THREE.Vector3) {
    return Math.hypot(p.x - this.at.x, p.z - this.at.z) < 20 && Math.abs(p.y - this.heart) < TALL;
  }
  /** True once each time you fly up to it. */
  met(p: THREE.Vector3) {
    const d = Math.hypot(p.x - this.at.x, p.z - this.at.z),
      level = p.y > this.at.y - 4 && p.y < this.at.y + TALL + 8;
    if (d > CLEAR || !level) this.away = true;
    if (!this.away || !level || d > REACH || this.up < 1) return false;
    this.away = false;
    return true;
  }
  update(dt: number, ship: THREE.Vector3) {
    const t = TIME.value,
      { at, fx } = this;
    // the light climbs from rune to rune, over and over
    this.runes.forEach((q, i) => {
      const k = 0.55 + 1.1 * Math.max(0, Math.sin(t * 2.2 - (i % RUNGS) * 0.9)) ** 3;
      q.tint.setRGB(3.2 * k, 1.05 * k, 0.24 * k);
    });
    const hot = 1 + 0.16 * Math.sin(t * 1.7);
    this.pool.tint.setRGB(2.4 * hot, 0.62 * hot, 0.13);
    this.rocks.forEach((q, i) => {
      const a = (i / ROCKS) * TAU + t * 0.22,
        r = 7.6 + (i % 3) * 0.9;
      q.position.set(Math.cos(a) * r, 9 + ((i * 5) % 7) * 2.1 + Math.sin(t * 0.9 + i * 2) * 0.8, Math.sin(a) * r);
      q.rotation.set(t * 0.3 + i, t * 0.2 + i * 2, 0);
      q.scale.setScalar(0.6 + (i % 4) * 0.2);
    });
    if (at.distanceToSquared(ship) < 170 * 170 && Math.random() < dt * 30) {
      const a = rand(TAU),
        r = rand(5.4, 7.6);
      fx.spark(at.x + Math.cos(a) * r, at.y + 1, at.z + Math.sin(a) * r, rand(-1, 1), rand(5, 13), rand(-1, 1), rand(1, 2.2), rand(0.12, 0.3), 3.6, rand(0.8, 1.7), 0.2, -2, 0.6);
    }
  }
}
