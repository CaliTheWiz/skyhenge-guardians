/* SKYHENGE GUARDIANS / captive.ts
   The Spark's creature in the scorpion's den. Ten tails of stone have come up out of the sand round it and closed over its head, five of them with a crystal of the
   void for a sting: one for each of the wells, and as dark as the well's own once that is open. Nothing a ship does moves them. With all five open they
   let go as soon as somebody is there to see it, and it flies slowly round the den until a ship comes up to it (joining.ts). */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { CHASSIS_CONFIGS, TAU, clamp, lerp, rand, smooth } from './config';
import { Joining } from './joining';
import { GILDED, patinaMaterial } from './patina';
import { carving, gem, gemMaterial } from './titan';
import { M, PropBatch, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Den } from './gorge';
import type { Hull, HullMotion } from './types';
import type { Prop, VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const MANY = 5,
  LINKS = 9, // in one tail
  LONG = 3.5, // metres from one to the next
  FEET = 12.5, // how far out they come up
  UP = 11.5, // how high it hangs in there
  SIZE = 1.7, // how much larger it is than on a ship
  SEEN = 150, // metres at which somebody is there to see them open
  LET = 2.6, // seconds they take
  ROUND = { wide: 104, pace: 17 } as const; // the way it flies: metres from the middle, and metres a second
const gold = { gold: 1, jitter: 0.1 };

export class Captive {
  private readonly root = new THREE.Group();
  private readonly links: Prop[] = [];
  private readonly stings: Prop[] = [];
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
  private readonly motion: HullMotion = { t: 0, dt: 0, pace: 0.6, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, shown: true };
  /** A ship has come up to it, and it is inside that. */
  onTake: () => void = () => {};
  onJoin: () => void = () => {};

  constructor(
    private readonly den: Den,
    private readonly parent: THREE.Object3D,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    /** Makes the creature. Its own, not the ship's: somebody may be flying that one. */
    private readonly make: () => Hull,
  ) {
    this.joining = new Joining(fx);
    const stone = patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 0.9 }, GILDED, null, 'prop'),
      b = carving(1501),
      ring = carving(1502);
    b.round = 0;
    // one link: a barrel, narrower where the next one sits on it, with a ridge down its back and a gold band
    b.add(cyl(1.02, 1.3, LONG * 0.9, 8), M(0, LONG * 0.45), 0xc9a572, { rough: 0.25, jitter: 0.12 });
    b.add(box(0.7, LONG * 0.8, 0.8), M(1.15, LONG * 0.44, 0, 0, 0, 0.08), 0xe0c897, { rough: 0.2, jitter: 0.1 });
    b.add(new THREE.ConeGeometry(0.42, 1.9, 4), M(1.75, LONG * 0.78, 0, 0, 0, -0.95), 0xe8d5ab, { jitter: 0.1 });
    for (const k of [-1, 1]) b.add(box(1, LONG * 0.62, 0.34), M(0.1, LONG * 0.42, k * 1.12, k * -0.07), 0xa98354, { rough: 0.2, jitter: 0.1 });
    b.add(new THREE.TorusGeometry(1.2, 0.17, 5, 14).rotateX(Math.PI / 2), M(0, LONG * 0.9), 0xffffff, gold);
    const links = new PropBatch(this.root, carveGeometry(b.build(), 0.12), stone, MANY * 2 * LINKS, { shadow: true, still: false }),
      stings = new PropBatch(this.root, gem(2.6, 6, 1503, 3), gemMaterial(), MANY, { tint: true });
    for (let i = 0; i < MANY * 2 * LINKS; i++) this.links.push(links.add());
    for (let i = 0; i < MANY; i++) this.stings.push(stings.add());
    // a hoop round all of them, half way up
    ring.round = 0;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU;
      ring.add(box(0.8, 1.5, (TAU * 17) / 20 + 0.2), M(Math.cos(a) * 17, 0, Math.sin(a) * 17, 0, -a), 0xffffff, gold);
    }
    this.band = new THREE.Mesh(carveGeometry(ring.build(), 0.1), patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 0.9 }, GILDED, null, 'mesh'));
    this.band.castShadow = true;
    this.root.add(this.band);
    den.put(0, 0, 0, this.root.position);
    this.root.visible = false;
    parent.add(this.root);
  }
  /** The creature, made if it isn't yet. */
  ready() {
    if (this.hull) return this.hull;
    const h = (this.hull = this.make());
    h.dress();
    for (const p of h.pods) p.fm.uniforms.uL.value = 0; // it isn't under way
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
    this.stings.forEach((s, i) => (s.visible = this.t < 0 && !wells.includes(i)));
  }
  /** Every link where it is: closed over the top, or fallen open like a flower. */
  private pose() {
    const { t } = this;
    for (let i = 0; i < MANY * 2; i++) {
      const slim = i % 2,
        a = (i / (MANY * 2)) * TAU + 0.2,
        late = t - (i % 5) * 0.09,
        u = t < 0 ? 0 : clamp(late / LET, 0, 1),
        // they give all at once and are heavy when they land
        k = u ** 2.2 + (late > LET ? 0.03 * Math.exp(-(late - LET) * 3) * Math.sin((late - LET) * 13) : 0),
        size = slim ? 0.62 : 1,
        quake = t >= 0 && t < 0.5 ? 0.02 * Math.sin(t * 90 + i) : 0;
      _x.set(Math.cos(a), 0, Math.sin(a));
      _z.set(-Math.sin(a), 0, Math.cos(a));
      _p.copy(_x).multiplyScalar(FEET);
      _p.y = -1.2;
      let lean = lerp(0.62, 0.72, k) + quake;
      for (let j = 0; j < LINKS; j++) {
        const thick = size * lerp(1.15, 0.5, j / (LINKS - 1));
        _y.set(_x.x * Math.sin(lean), Math.cos(lean), _x.z * Math.sin(lean));
        _u.crossVectors(_y, _z);
        const p = this.links[i * LINKS + j];
        p.position.copy(_p);
        p.quaternion.setFromRotationMatrix(_m.makeBasis(_u, _y, _z));
        p.scale.set(thick, slim ? 0.9 : 1, thick);
        _p.addScaledVector(_y, LONG * (slim ? 0.9 : 1) * 0.94);
        lean -= lerp(slim ? 0.3 : 0.285, j < 3 ? -0.2 : 0.09, k);
      }
      if (slim) continue;
      const s = this.stings[i / 2];
      s.position.copy(_p).addScaledVector(_y, 0.6);
      s.quaternion.setFromUnitVectors(_u.set(0, 1, 0), _y);
      s.scale.setScalar(0.95);
    }
    const down = t < 0 ? 0 : clamp(t / 0.9, 0, 1);
    this.band.position.y = lerp(8.2, 0.5, down * down);
    this.band.scale.setScalar(1);
  }
  update(dt: number, ship: PlayerSkiff, flying: boolean, inside: boolean) {
    if (!this.root.visible) return;
    this.clock += dt;
    const { den, hull } = this,
      near = flying && inside && den.far(ship.pos.x, ship.pos.z) < SEEN;
    if (this.t < 0 && this.there && this.open === MANY && near) {
      this.t = 0;
      this.stings.forEach(s => (s.visible = false));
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
    if (!this.there || !hull) return;
    const b = hull.group;
    b.visible = inside || den.far(ship.pos.x, ship.pos.z) < 420;
    if (!b.visible && !this.joining.on) return;
    if (this.joining.on) {
      if (this.joining.update(dt, ship.pos, ship.vel)) {
        this.there = b.visible = false;
        this.onJoin();
      }
    } else if (this.t < 1.2) this.flutter(dt, b);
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
      this.bump.set(Math.cos(a) * 4.2, rand(-1, 2.2), Math.sin(a) * 4.2);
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
    if (s < 1.6 || !may || !this.joining.near(b, ship.pos)) return;
    this.joining.begin(b, ship.pos, ship.vel);
    this.audio.whoosh(0.7);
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
      wide = 21 * Math.sqrt(clamp(1 - ((p.y - c.y - 6) / 24) ** 2, 0, 1));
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
    return this.root.visible && this.t < 0.6 && y < c.y + 26 && (x - c.x) ** 2 + (z - c.z) ** 2 < 14 * 14;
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
