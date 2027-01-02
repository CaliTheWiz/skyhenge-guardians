/* SKYHENGE GUARDIANS / captive.ts
   The Spark's creature in the scorpion's den. Ten tails of stone have come up out of the sand round it and closed over its head, and a hoop of gold holds
   them there. Five crystals of the void lock the hoop, one for each of the wells, and each is gone once its well is open. Nothing a ship does moves any of it.
   With all five open the tails let go as soon as somebody is there to see it, and it flies slowly round the den until a ship comes up to it (joining.ts). */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { CHASSIS_CONFIGS, TAU, clamp, lerp, rand, smooth } from './config';
import { Joining } from './joining';
import type { Manner } from './joining';
import { GILDED, patinaMaterial } from './patina';
import { carving, gem, gemMaterial } from './titan';
import { M, PropBatch, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Den } from './gorge';
import type { GameManager } from './main';
import type { Hull, HullMotion } from './types';
import type { Prop, VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MANY = 5,
  LINKS = 9, // in one tail
  LONG = 4.7, // metres from one to the next
  FEET = 15, // how far out they come up
  HOOP = 21.5, // the round of gold that ties them, and how high it is
  HIGH = 9.5,
  TURN = 0.2,
  UP = 14, // how high it hangs in there
  SIZE = 2.5, // how much larger it is than on a ship
  SEEN = 150, // metres at which somebody is there to see them open
  LET = 2.6, // seconds they take
  ROUND = { wide: 84, pace: 17 } as const; // the way it flies: metres from the middle, and metres a second
const gold = { gold: 1, jitter: 0.1 };
/** How it comes to a ship: not in one sweep but in darts, and between two of them it hangs there on its wings. */
const DARTS = 7,
  MANNER: Partial<Manner> = {
    time: 4.8,
    turns: 2.6,
    wide: 7.4,
    span: 5.2,
    beat: 1.7,
    curl: 1.3,
    fold: 4,
    still: true,
    hue: [0.3, 1, 0.34],
    trail: [0xc2e88c, 0x178463],
    gait: k => k + (0.93 * Math.sin(TAU * DARTS * k)) / (TAU * DARTS),
    // it leans into a dart and lays its wings back in it, and folds them away for the dive
    pose(m, k, dive) {
      const dart = dive ? 1 : 0.5 + 0.5 * Math.cos(TAU * DARTS * k);
      m.boost = 0.2 + 1.3 * dart + 1.2 * dive;
      m.steer *= 0.35 + 0.9 * dart;
    },
  };

/** The ship whose skin it is. */
export const HELD = 'dragonfly';

export class Captive {
  private readonly root = new THREE.Group();
  private readonly links: Prop[] = [];
  private readonly stings: Prop[] = [];
  private readonly locks: Prop[] = [];
  private readonly band: THREE.Mesh;
  private hull: Hull | null = null;
  private readonly joining: Joining;
  /** Seconds since the tails began to let go, or below 0 while they hold. */
  private t = -1;
  private clock = 0;
  private open = 0;
  /** It is there, in them or out of them. */
  private there = false;
  private bumpT = 2;
  /** Seconds it has been flying round. */
  private away = 0;
  private readonly bump = V();
  private readonly motion: HullMotion = { t: 0, dt: 0, pace: 0.6, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, sail: 1, tack: 0, brink: 0, shown: true };
  /** A ship has come up to it. */
  onTake: () => void = () => {};

  constructor(
    private readonly den: Den,
    private readonly parent: THREE.Object3D,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly game: GameManager,
  ) {
    this.joining = new Joining(game);
    const look = { color: new THREE.Color(1.75, 1.5, 1.3), metalness: 0.04, envMapIntensity: 1.2 }, // it is dark down there
      stone = patinaMaterial('stone', look, GILDED, null, 'prop'),
      b = carving(1501),
      ring = carving(1502),
      sting = carving(1503);
    b.round = 0;
    // one link: a plate that swells and is gripped by the next one, with a keel of two thorns down its back and a gold collar
    b.add(cyl(1.75, 1.05, LONG * 0.45, 8), M(0, LONG * 0.22), 0xb98f5c, { rough: 0.2, jitter: 0.12 });
    b.add(cyl(1.15, 1.75, LONG * 0.42, 8), M(0, LONG * 0.65), 0xd9b37c, { rough: 0.2, jitter: 0.12 });
    b.add(new THREE.ConeGeometry(0.62, 2.9, 4), M(2.05, LONG * 0.66, 0, 0, 0, -0.75), 0xf0dcb0, { jitter: 0.1 });
    b.add(new THREE.ConeGeometry(0.4, 1.6, 4), M(1.75, LONG * 0.3, 0, 0, 0, -0.95), 0xe8d0a0, { jitter: 0.1 });
    for (const k of [-1, 1]) b.add(box(1.5, LONG * 0.5, 0.42), M(0.1, LONG * 0.45, k * 1.5, k * -0.06), 0xc79f69, { rough: 0.2, jitter: 0.1 });
    b.add(new THREE.TorusGeometry(1.22, 0.24, 5, 12).rotateX(Math.PI / 2), M(0, LONG * 0.9), 0xffffff, gold);
    sting.round = 0;
    sting.add(cyl(1.2, 0.8, 1.5, 7), M(0, 0.6), 0xd9b37c, { rough: 0.15, jitter: 0.1 });
    sting.add(new THREE.ConeGeometry(1.15, 5.4, 7), M(0, 3.9), 0xffffff, gold);
    const links = new PropBatch(game.scene, carveGeometry(b.build(), 0.12), stone, MANY * 2 * LINKS, { shadow: true }),
      stings = new PropBatch(game.scene, carveGeometry(sting.build(), 0.12), stone, MANY * 2, { shadow: true }),
      locks = new PropBatch(game.scene, gem(3.4, 6, 1503, 4), gemMaterial(), MANY, { tint: true });
    for (let i = 0; i < MANY * 2 * LINKS; i++) this.links.push(links.add(this.root));
    for (let i = 0; i < MANY * 2; i++) this.stings.push(stings.add(this.root));
    for (let i = 0; i < MANY; i++) {
      const s = locks.add(this.root),
        a = (i / MANY) * TAU + TURN;
      s.tint.setRGB(0.8, 0.34, 1.25);
      s.position.set(Math.cos(a) * (HOOP + 1.4), HIGH, Math.sin(a) * (HOOP + 1.4));
      s.rotation.set(0, i * 1.3, 0);
      this.locks.push(s);
    }
    // a hoop round all of them, half way up
    ring.round = 0;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      ring.add(box(0.7, 1.1, (TAU * HOOP) / 24 + 0.2), M(Math.cos(a) * HOOP, 0, Math.sin(a) * HOOP, 0, -a), 0xffffff, gold);
    }
    this.band = new THREE.Mesh(carveGeometry(ring.build(), 0.1), patinaMaterial('stone', look, GILDED, null, 'mesh'));
    this.band.castShadow = true;
    this.root.add(this.band);
    den.put(0, 0, 0, this.root.position);
    this.root.visible = false;
    parent.add(this.root);
  }
  /** The creature, made if it isn't yet. */
  ready() {
    if (this.hull) return this.hull;
    const h = (this.hull = this.game.skiff.twin(HELD)); // its own, not the ship's: somebody may be flying that one
    h.group.visible = false;
    this.parent.add(h.group);
    return h;
  }
  /** As it is for whoever comes in. `wells` are the ones that are open, and `won` is that this save has the skin: then it is long gone. */
  set(on: boolean, wells: readonly number[], won: boolean) {
    this.joining.stop();
    this.root.visible = on;
    this.there = on && !won;
    this.t = on && won ? 99 : -1;
    this.away = 0;
    this.lit(wells);
    if (this.there) this.ready();
    if (this.hull) {
      this.hull.group.visible = false;
      this.hull.group.scale.setScalar(SIZE);
    }
    this.pose();
  }
  /** Says which wells are open by now. */
  lit(wells: readonly number[]) {
    this.open = new Set(wells.filter(i => i < MANY)).size;
    this.locks.forEach((s, i) => (s.visible = this.t < 0 && !wells.includes(i)));
  }
  /** Every link where it is: closed over the top, or fallen open like a flower. */
  private pose() {
    const { t } = this;
    for (let i = 0; i < MANY * 2; i++) {
      const slim = i % 2,
        a = (i / (MANY * 2)) * TAU + TURN,
        late = t - (i % 5) * 0.09,
        u = t < 0 ? 0 : clamp(late / LET, 0, 1),
        // they give all at once and are heavy when they land
        k = u ** 2.2 + (late > LET ? 0.03 * Math.exp(-(late - LET) * 3) * Math.sin((late - LET) * 13) : 0),
        size = slim ? 0.6 : 1,
        quake = t >= 0 && t < 0.5 ? 0.02 * Math.sin(t * 90 + i) : 0;
      _x.set(Math.cos(a), 0, Math.sin(a));
      _z.set(-Math.sin(a), 0, Math.cos(a));
      _p.copy(_x).multiplyScalar(FEET);
      _p.y = -1.2;
      let lean = lerp(0.62, 0.72, k) + quake;
      for (let j = 0; j < LINKS; j++) {
        const thick = size * lerp(1.15, 0.6, j / (LINKS - 1));
        _y.set(_x.x * Math.sin(lean), Math.cos(lean), _x.z * Math.sin(lean));
        _u.crossVectors(_y, _z);
        const p = this.links[i * LINKS + j];
        p.position.copy(_p);
        p.quaternion.setFromRotationMatrix(_m.makeBasis(_u, _y, _z));
        p.scale.set(thick, slim ? 0.9 : 1, thick);
        _p.addScaledVector(_y, LONG * (slim ? 0.9 : 1) * 0.94);
        lean -= lerp(j < 2 ? 0.2 : slim ? 0.27 : 0.335, j < 3 ? -0.2 : 0.09, k);
      }
      const s = this.stings[i];
      s.position.copy(_p);
      s.quaternion.setFromUnitVectors(_u.set(0, 1, 0), _y);
      s.scale.setScalar(slim ? 0.45 : 0.75);
    }
    const down = t < 0 ? 0 : clamp(t / 0.9, 0, 1);
    this.band.position.y = lerp(HIGH, 0.4, down * down);
  }
  update(dt: number, flying: boolean, inside: boolean) {
    if (!this.root.visible) return;
    const ship = this.game.skiff;
    // also when nothing is on: its trails take a moment to go out
    if (this.joining.update(dt)) this.there = this.hull!.group.visible = false;
    this.clock += dt;
    const { den, hull } = this,
      near = flying && inside && den.far(ship.pos.x, ship.pos.z) < SEEN;
    if (this.t < 0 && this.there && this.open === MANY && near) {
      this.t = 0;
      this.audio.crumble();
    }
    if (this.t >= 0 && this.t < 20) {
      const was = this.t;
      this.t += dt;
      const { x, y, z } = this.root.position;
      if (was < 0.9 && this.t >= 0.9) this.audio.slam(x, z);
      if (was < LET && this.t >= LET) {
        this.audio.slam(x, z);
        for (let i = 0; i < 70; i++) {
          const a = rand(TAU),
            r = rand(18, 42);
          this.fx.puff(x + Math.cos(a) * r, y + 1, z + Math.sin(a) * r, Math.cos(a) * rand(2, 14), rand(2, 11), Math.sin(a) * rand(2, 14), rand(0.8, 1.9), rand(1.6, 4), 0.93, 0.7, 0.42);
        }
      }
      if (this.t < LET + 2) this.pose();
    }
    if (this.t < 1) this.stand(ship);
    if (!this.there || !hull || this.joining.on) return;
    const b = hull.group;
    b.visible = inside || den.far(ship.pos.x, ship.pos.z) < 420;
    if (!b.visible) return;
    if (this.t < 1.2) this.flutter(dt, b);
    else this.roam(b, dt, ship, flying && inside);
    this.motion.t = this.clock;
    this.motion.dt = dt;
    this.motion.pace = this.t < 0 ? 0.35 : 0.75;
    hull.flex(this.motion);
  }
  /** It hangs in the middle of them, turns, and every so often tries one side of its cage. */
  private flutter(dt: number, b: THREE.Object3D) {
    const t = this.clock;
    if ((this.bumpT -= dt) < 0) {
      this.bumpT = rand(1.6, 3.6);
      const a = rand(TAU);
      this.bump.set(Math.cos(a) * 6, rand(-1, 2.2), Math.sin(a) * 6);
    }
    const k = Math.exp(-(((3 - this.bumpT) / 0.4 - 2) ** 2));
    _p.set(Math.sin(t * 0.9) * 1.2, UP + Math.sin(t * 1.7) * 0.8, Math.cos(t * 0.7) * 1.2).addScaledVector(this.bump, k);
    b.position.copy(this.root.position).add(_p);
    _o.setFromEuler(_e.set(0.12 + 0.1 * Math.sin(t * 1.1), t * 0.55 + Math.sin(t * 0.8) * 0.9, 0.16 * Math.sin(t * 2.3)));
    b.quaternion.slerp(_o, 1 - Math.exp(-5 * dt));
  }
  /** Up out of it, and round the den, until a ship comes to it. */
  private roam(b: THREE.Object3D, dt: number, ship: PlayerSkiff, may: boolean) {
    const s = (this.away += dt),
      out = smooth(0, 7, s),
      a = 0.8 + (s * ROUND.pace) / ROUND.wide,
      r = lerp(2, ROUND.wide + 9 * Math.sin(s * 0.23), out);
    _p.set(Math.cos(a) * r, UP + (24 + 9 * Math.sin(s * 0.37)) * smooth(0, 3.4, s) + 1.2 * Math.sin(s * 2.1), Math.sin(a) * r).add(this.root.position);
    const go = _u.subVectors(_p, b.position);
    if (go.lengthSq() > 1e-5) b.quaternion.slerp(_o.setFromRotationMatrix(_m.lookAt(_none, go, _y.set(0, 1, 0))).multiply(_r.setFromAxisAngle(_z.set(0, 0, 1), -0.3 * out)), 1 - Math.exp(-3 * dt));
    b.position.copy(_p);
    b.scale.setScalar(SIZE * (1 + 0.35 * out));
    const [cr, cg, cb] = CHASSIS_CONFIGS.dragonfly.glow;
    if (Math.random() < 0.5) this.fx.spark(_p.x + rand(-4, 4), _p.y + rand(-1, 1), _p.z + rand(-4, 4), rand(-2, 2), rand(-2, 2), rand(-2, 2), rand(0.8, 2), rand(0.1, 0.24), cr, cg, cb, 0, 0.6);
    if (s < 1.6 || !may || !this.joining.near(b.position)) return;
    this.joining.begin(this.hull!, HELD, MANNER);
    this.onTake();
  }
  /** Nobody flies into the cage. */
  private stand(k: PlayerSkiff) {
    const { pos: p, vel: v } = k,
      c = this.root.position,
      dx = p.x - c.x,
      dz = p.z - c.z,
      d = Math.hypot(dx, dz) || 1,
      // it is a dome, and a ship that comes down on it from the hole slides off
      wide = 29 * Math.sqrt(clamp(1 - ((p.y - c.y - 8) / 32) ** 2, 0, 1));
    if (p.y < c.y - 5 || d > wide) return;
    const nx = dx / d,
      nz = dz / d,
      into = v.x * nx + v.z * nz;
    p.x = c.x + nx * wide;
    p.z = c.z + nz * wide;
    if (into >= 0) return;
    v.x -= nx * into;
    v.z -= nz * into;
  }
  /** Shots stop at it while it is shut. */
  solid(x: number, y: number, z: number) {
    const c = this.root.position;
    return this.root.visible && this.t < 0.6 && y < c.y + 32 && (x - c.x) ** 2 + (z - c.z) ** 2 < 20 * 20;
  }
}
const _none = V(),
  _p = V(),
  _u = V(),
  _x = V(),
  _y = V(),
  _z = V(),
  _m = new THREE.Matrix4(),
  _o = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');
