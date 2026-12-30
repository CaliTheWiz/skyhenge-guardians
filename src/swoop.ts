/* SKYHENGE GUARDIANS / swoop.ts
   The Arrow's bomb as it is upgraded: two ways to go, each with three levels, and none of them looks or works like the one before.
     flock   1  every seeker goes for an enemy of its own, and flies on to another once that is beaten
             2  those with nobody to hit stay up, circle the ship as swallows of gold, and dive at whatever comes close
             3  they are hawks: they dive at whatever the ship shoots at and come back, three times each
     strike  1  a rope of them hits the same place one after another, each harder than the last
             2  two ropes, one round each side: they tie the target down and drag in who stands near it
             3  and a great hawk of fire comes down between them, stands on it while they strike, and throws back whatever is left
   It leaves the ship as the plain bomb does and is worked out from where that opens (`open`). What a held one will hit is in caught.ts, and has
   to say the same as this. What it is all made of is featherwork.ts and kindling.ts. */
import * as THREE from 'three';
import { CFG, LOCK, TAU, clamp, lerp, rand, smooth, wider } from './config';
import { BRAID, PETALS, PLUME, PUNCH } from './featherwork';
import { EMBER, GOLD, ball } from './kindling';
import type { SentinelDrone } from './entities';
import type { Shape } from './featherwork';
import type { Foe } from './foes';
import type { Kindling, Line, Pose } from './kindling';
import type { GameManager } from './main';
import type { Bomb, Target } from './types';

export interface Talon {
  readonly way: 'flock' | 'strike';
  readonly level: 1 | 2 | 3;
}

export const SWOOP = {
  // the flock
  hawks: [8, 1], // how many, and how many more for each step of the bomb's size
  hit: 4,
  core: 6, // the same on the Void Titan's heart
  goes: 3, // enemies one of them can beat before it is spent, and times a hawk strikes
  form: 0.32, // seconds they fly in a V before they part
  pace: 112,
  give: 3.4, // seconds after one enemy before one gives up
  next: 90, // metres to the next enemy it takes on
  stay: [12, 18], // seconds that swallows and hawks stay up
  near: 62, // how close an enemy has to come to the ship
  far: 135, // and to be shot at for hawks to go for it...
  wide: 0.1, // ...this near to the crosshair, in radians
  beat: 0.11, // seconds between two of them leaving the ring
  // the strike, by level
  rush: [112, 138, 150], // metres a second that a rope flies at
  gap: 5, // metres from one to the next in the rope
  first: 3, // what the first of them does...
  more: 0.43, // ...and how much more each one after it...
  most: 6.5, // ...up to this
  felt: [1, 1.15, 1.3], // what a boss feels of a full one, however many ropes it is shared out between
  burst: [7, 11, 15], // metres round it that the last one reaches
  draw: [0, 20, 26], // metres from which the ropes drag others in...
  close: 4.5, // ...to this far from the middle
  back: 36, // metres from which the great hawk throws everything back
  push: 58,
} as const;

/** How many leave the ship from a bomb of size `n`. */
export const brood = (arm: Talon, n: number) => (arm.way === 'flock' && arm.level === 3 ? SWOOP.hawks[0] + SWOOP.hawks[1] * n : CFG.missiles + CFG.missilesMore * n);
/** How far from the one it is thrown at everything is hit, for the way that goes for a single one. */
export const reach = (level: number, n: number) => SWOOP.burst[level - 1] * wider(n);
/** And how far from it others are dragged in, and so hit too. */
export const drawn = (level: number, n: number) => SWOOP.draw[level - 1] * wider(n);
/** Those light enough to be dragged and tied down. */
export const light = (c: Target): c is SentinelDrone | Foe => c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'brute';

type Mode = 'fan' | 'hunt' | 'ring' | 'back' | 'leave';
const PATH = 13;
interface Bird {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Which way is up for it: it leans into its turns. */
  readonly up: THREE.Vector3;
  mode: Mode;
  shape: Shape;
  t: Target | null;
  /** Seconds in this mode, and what it has left of staying up. */
  age: number;
  stay: number;
  slot: number;
  /** Its place in the V it leaves in. */
  readonly place: THREE.Vector3;
  left: number;
  /** What a boss feels of it, against what a small enemy does. */
  heavy: number;
  live: boolean;
  own: number;
  big: number;
  readonly trail: Float32Array;
  n: number;
  fade: number;
}
interface Rope {
  /** Where its head has been, oldest first, and how far along each of those places is. */
  readonly path: { p: THREE.Vector3; at: number }[];
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Which side it bows out to. */
  readonly side: number;
  /** How many of it have struck, and metres the first one would have come by now. */
  hits: number;
  gone: number;
  /** Where the head stopped, once it has something to strike. */
  end: number;
}
interface Strike {
  readonly level: 1 | 2 | 3;
  readonly n: number;
  /** How many there are in each rope. */
  readonly all: number;
  readonly ropes: Rope[];
  t: Target | null;
  /** The one spot. */
  readonly at: THREE.Vector3;
  age: number;
  /** Seconds since the first rope got there, and since the last of them struck, or -1. */
  tied: number;
  done: number;
  /** A shackle was broken. */
  spent: boolean;
  /** Who is tied down, the target first if it can be. */
  haul: (SentinelDrone | Foe)[];
  hawk: Hawk | null;
  readonly own: number;
}
interface Hawk {
  readonly from: THREE.Vector3;
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** The way the ship was looking, level with the ground. */
  readonly on: THREE.Vector3;
  readonly look: THREE.Vector3;
  /** How much of the way it has come, 0 to 1. */
  u: number;
  readonly path: THREE.Vector3[];
}

const V = () => new THREE.Vector3();
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _u = V(),
  _w = V(),
  _s = V(),
  _p = V(),
  _q = new THREE.Quaternion(),
  _turn = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  X = new THREE.Vector3(1, 0, 0),
  Z = new THREE.Vector3(0, 0, 1),
  UP = new THREE.Vector3(0, 1, 0);

export class Swoop {
  /** What the bomb is. Null is the plain one. */
  arm: Talon | null = null;
  private readonly birds: Bird[] = [];
  private readonly strikes: Strike[] = [];
  /** Who is being blown away, and how fast. */
  private readonly gusts: { readonly c: SentinelDrone | Foe; readonly v: THREE.Vector3; t: number }[] = [];
  private t = 0;
  private beatT = 0;
  /** The one gathering at the nose, or null. */
  private held: { readonly p: THREE.Vector3; readonly q: THREE.Quaternion; k: number; n: number; a: number } | null = null;

  constructor(
    private readonly game: GameManager,
    private readonly kin: Kindling,
  ) {}
  /** Makes what a bomb of this kind is drawn with, the first time a ship has it. */
  fit(arm: Talon | null) {
    this.arm = arm;
    if (!arm) return;
    this.kin.light();
    while (this.birds.length < 46)
      this.birds.push({ p: V(), v: V(), up: V(), mode: 'fan', shape: 'fin', t: null, age: 0, stay: 0, slot: 0, place: V(), left: 0, heavy: 1, live: false, own: (this.birds.length * 0.618) % 1, big: 1, trail: new Float32Array(PATH * 3), n: 0, fade: 0 });
    for (const s of arm.way === 'flock' ? ([['fin'], ['fin', 'dart'], ['hawk']] as const)[arm.level - 1] : ([['fin'], ['fin'], ['fin', 'hawk']] as const)[arm.level - 1]) this.kin.mesh(s);
    this.kin.mesh('quill');
  }
  /** The bomb this ship throws now, or null for the plain one. The tutorial is flown plain. */
  get on(): Talon | null {
    const g = this.game;
    return this.arm && !g.below && g.skiff.st.bomb === 'swarm' ? this.arm : null;
  }
  clear() {
    for (const b of this.birds) {
      b.live = false;
      b.n = b.fade = 0;
    }
    this.strikes.length = this.gusts.length = 0;
    this.held = null;
  }

  /* ---------- whom to go for ---------- */
  /** Whether one goes for this without being told to. */
  private fair(c: Target) {
    return c.alive && c.kind !== 'gong' && c.kind !== 'fox' && c.kind !== 'seal' && !('turned' in c && c.turned > 0);
  }
  /** Whether those already on their way are not enough for it. */
  private open_(c: Target) {
    if (c.kind !== 'drone' && c.kind !== 'flanker' && c.kind !== 'turret' && c.kind !== 'brute') return true;
    let n = 0;
    for (const b of this.birds) if (b.live && b.t === c && (b.mode === 'hunt' || b.mode === 'fan')) n++;
    return n * SWOOP.hit < c.hp + Math.max(0, c.sh);
  }
  /** The nearest that wants another, within `far` of `p`. */
  private prey(p: THREE.Vector3, far: number, but: Target | null = null, seen = false) {
    const g = this.game;
    let best: Target | null = null,
      d = far * far;
    for (const c of g.targets) {
      if (c === but || !this.fair(c)) continue;
      const q = c.pos.distanceToSquared(p);
      if (q < d && this.open_(c) && (!seen || g.world.sight(p, c.pos))) ((d = q), (best = c));
    }
    return best;
  }
  private bite(c: Target, p: THREE.Vector3, d: THREE.Vector3, hit: number) {
    const g = this.game;
    g.shotDir.copy(d);
    g.asBomb(() => g.smite(c, p.x, p.y, p.z, -d.x, -d.z, hit));
    for (const q of g.bay.barrels) if (q.alive && q.p.distanceTo(p) < 5) g.bay.light(q, 0.05);
    for (const h of g.bay.shells) if (h.hp > 0 && h.p.distanceTo(p) < 6) g.chip(h, 3);
  }

  /* ---------- the bomb opens ---------- */
  open(b: Bomb): boolean {
    const g = this.game,
      arm = this.on;
    if (!arm) return false;
    const { n } = b,
      dir = _d.copy(b.v).normalize().clone(),
      locked = b.home && b.t?.alive ? b.t : null,
      all = brood(arm, n);
    // everything it was shown to hit, or everything ahead
    let prey: Target[] = locked ? [locked, ...b.prey.filter(c => c.alive && c !== locked)] : [];
    if (!locked) {
      const ahead = (c: Target) => _a.copy(c.pos).sub(b.p).normalize().dot(dir);
      prey = g.targets.filter(c => c.alive && !('turned' in c && c.turned > 0) && c.pos.distanceTo(b.p) < 120 && ahead(c) > (arm.way === 'flock' ? 0.2 : 0.8));
      prey.sort((p, q) => (arm.way === 'flock' ? p.pos.distanceTo(b.p) - q.pos.distanceTo(b.p) : ahead(q) - ahead(p)));
      if (g.lock?.alive) prey = [g.lock, ...prey.filter(c => c !== g.lock)];
    }
    g.fx.flash(b.p.x, b.p.y, b.p.z, 3.4 * wider(n), 0.12, 2.6, 0.8, 0.35);
    this.kin.open(PUNCH, b.p, dir, 3 * wider(n), 0.3, 0.2, g.skiff.vel);
    this.kin.grit(b.p, dir, 14 + n * 3, 52, 0.6);
    if (arm.way === 'flock') this.release(arm.level, b.p, dir, prey, all, n);
    else this.cast(arm.level, b.p, dir, prey[0] ?? null, all, n);
    g.audio.unleashed(arm.way, arm.level, all);
    g.bay.douse(b);
    return true;
  }

  private side = 1;
  /** A rope leaves in a high bow, to one side and then the other: straight ahead, all that could be seen of it is its end. Two close in like a pair
      of claws, and leave the middle clear. */
  private cast(level: 1 | 2 | 3, p: THREE.Vector3, dir: THREE.Vector3, t: Target | null, all: number, n: number) {
    const g = this.game,
      sides = level === 1 ? [(this.side = -this.side)] : [-1, 1],
      out = _a.set(-dir.z, 0, dir.x).normalize().clone();
    this.strikes.push({
      level,
      n,
      all,
      ropes: sides.map(side => ({
        path: [{ p: p.clone(), at: 0 }],
        p: p.clone(),
        v: dir.clone().multiplyScalar(level === 1 ? 58 : 78).addScaledVector(out, side * (level === 1 ? 52 : 74)).addScaledVector(UP, level === 1 ? 44 : 30),
        side,
        hits: 0,
        gone: 0,
        end: -1,
      })),
      t,
      at: t ? t.pos.clone() : p.clone().addScaledVector(dir, Math.max(12, g.world.span(p, dir, 70) - 1)),
      age: 0,
      tied: -1,
      done: -1,
      spent: false,
      haul: [],
      hawk: level === 3 ? { from: p.clone(), p: p.clone(), v: dir.clone().multiplyScalar(60), on: V().set(dir.x, 0, dir.z).normalize(), look: dir.clone(), u: 0, path: [] } : null,
      own: rand(),
    });
  }

  /* ---------- the flock ---------- */
  private release(level: number, p: THREE.Vector3, dir: THREE.Vector3, prey: readonly Target[], all: number, n: number) {
    _u.set(-dir.z, 0, dir.x).normalize();
    _w.crossVectors(_u, dir);
    const total = CFG.missiles + CFG.missilesMore * n;
    for (let i = 0; i < all; i++) {
      const b = this.birds.find(o => !o.live) ?? this.birds.reduce((a, o) => (o.age > a.age ? o : a)),
        out = Math.ceil(i / 2),
        gap = Math.min(level === 3 ? 3 : 1.75, 28 / all); // however many there are, it fits the screen
      b.p.copy(p);
      b.v.copy(dir).multiplyScalar(74);
      b.up.copy(UP);
      // the arms of the V. It opens above the line of the shot, clear of the crosshair
      b.place.copy(_u).multiplyScalar((i % 2 ? 1 : -1) * out * gap).addScaledVector(dir, -out * 1.2).addScaledVector(_w, 2.2 + out * 0.75);
      Object.assign(b, { mode: 'fan', shape: level === 3 ? 'hawk' : 'fin', t: prey.length ? prey[i % prey.length] : null, age: 0, stay: level > 1 ? SWOOP.stay[level - 2] : 0, slot: i, left: SWOOP.goes, heavy: level === 3 ? total / (all * SWOOP.goes) : 1, live: true, big: 1 + n * 0.05, n: 0, fade: 1 });
    }
  }
  private to(b: Bird, mode: Mode, t: Target | null = null) {
    b.mode = mode;
    b.age = 0;
    b.t = t;
  }
  /** What one does once it has nobody to go for: another close by, or up round the ship, or it is over. */
  private onward(b: Bird) {
    const near = b.left > 0 ? this.prey(b.p, SWOOP.next) : null;
    if (near) this.to(b, 'hunt', near);
    else if (b.stay > 0 && b.left > 0) this.to(b, 'back');
    else this.to(b, 'leave');
  }
  private steer(b: Bird, goal: THREE.Vector3, pace: number, hard: number, dt: number) {
    _a.copy(goal).sub(b.p).normalize().multiplyScalar(pace);
    _b.copy(b.v);
    b.v.lerp(_a, 1 - Math.exp(-hard * dt));
    // it leans the way it turns
    _b.sub(b.v).multiplyScalar(-0.5);
    b.up.lerp(_b.addScaledVector(UP, 1.2).normalize(), 1 - Math.exp(-9 * dt)).normalize();
  }
  private fly(b: Bird, dt: number, up: number) {
    const g = this.game,
      s = g.skiff,
      { world: w } = g;
    b.age += dt;
    if (b.mode === 'ring') {
      // it keeps to its place round the ship, however fast that goes
      this.seat(b.slot, up, _p);
      _b.copy(b.p);
      b.p.addScaledVector(s.vel, dt).lerp(_p, 1 - Math.exp(-7 * dt));
      _c.copy(b.p).sub(_b).divideScalar(Math.max(dt, 1e-4));
      b.v.copy(_c);
      if ((b.stay -= dt) <= 0) this.to(b, 'leave');
      return;
    }
    if (b.mode === 'back') {
      this.seat(b.slot, up, _p);
      const D = _p.distanceTo(b.p);
      this.steer(b, _p, Math.max(SWOOP.pace * 0.8, s.speed + 30), 1.5 + b.age * 7, dt);
      b.p.addScaledVector(b.v, dt);
      b.stay -= dt * 0.3;
      if (D < 7 || b.age > 3) {
        this.turnGold(b);
        this.to(b, 'ring');
      }
      return;
    }
    if (b.mode === 'leave') {
      const still = b.stay > 0 || b.shape !== 'fin';
      b.v.addScaledVector(UP, still ? 130 * dt : 0).multiplyScalar(Math.exp(-1.2 * dt));
      b.p.addScaledVector(b.v, dt);
      if (b.age > (still ? 0.7 : 0.35)) {
        b.live = false;
        if (!still) this.kin.burn(b.p, _a.copy(b.v).normalize(), 2, 14, 0.9, 0.3);
      }
      return;
    }
    if (b.mode === 'fan') {
      // out of the pod and into the V, and one after another out of that
      const k = b.age / SWOOP.form;
      b.p.addScaledVector(b.v, dt).addScaledVector(b.place, (smooth(0, 1, k) - smooth(0, 1, k - dt / SWOOP.form)) * 1);
      if (b.age > SWOOP.form + b.slot * 0.016) {
        if (b.t?.alive) {
          b.v.addScaledVector(b.place, 6); // it peels off to its own side
          this.to(b, 'hunt', b.t);
        } else this.onward(b);
      }
      return;
    }
    // after someone
    const c = b.t;
    if (!c?.alive || b.age > SWOOP.give) return b.age > SWOOP.give && c?.alive ? this.to(b, b.stay > 0 ? 'back' : 'leave') : this.onward(b);
    this.steer(b, c.pos, SWOOP.pace, 2.4 + b.age * 8, dt);
    b.p.addScaledVector(b.v, dt);
    if (b.p.distanceToSquared(c.pos) < g.reachOf(c) + 5) return this.strike(b, c);
    if (w.solid(b.p.x, b.p.y, b.p.z) || w.inGate(b.p.x, b.p.y, b.p.z)) {
      if (b.shape !== 'fin') {
        b.v.reflect(UP).setY(Math.abs(b.v.y) + 30);
        return this.to(b, 'back');
      }
      this.pop(b);
    }
  }
  /** It reached the one it was after. */
  private strike(b: Bird, c: Target) {
    const g = this.game,
      hawk = b.shape === 'hawk',
      d = _d.copy(b.v).normalize(),
      { x, z } = b.p,
      boss = c.kind === 'core' || c.kind === 'part' || c.kind === 'node' || c.kind === 'sand';
    this.bite(c, b.p, d, (c.kind === 'core' ? SWOOP.core : SWOOP.hit) * (boss ? b.heavy : 1));
    b.left--;
    if (hawk) {
      // it rakes and is past: feathers fly, and it swings up and away for another go
      this.kin.open(PETALS, b.p, null, 2.6, 0.3, 0);
      this.kin.burn(b.p, d, 3, 26, 1.1, 0.34);
      this.kin.grit(b.p, d, 10, 48, 0.5);
      this.kin.shed(b.p, 2, 14);
      g.bay.salvo.split(b.p, d, 6, 0.3, 4);
      g.audio.raked(x, z, b.left);
      _a.set(-d.z, 0, d.x).multiplyScalar((b.slot % 2 ? 1 : -1) * 26);
      b.v.copy(d).multiplyScalar(46).add(_a).setY(Math.max(18, b.v.y * 0.3 + 34));
      this.to(b, b.left > 0 && b.stay > 0 ? 'back' : 'leave');
      return;
    }
    if (c.alive || !b.left || c.kind === 'part') return this.pop(b); // breaking a shackle spends it: each is a chapter of the fight
    // beaten: on to the next, out of the middle of the wreck
    this.kin.open(PUNCH, b.p, d, 3, 0.3, 0.25);
    this.kin.burn(b.p, d, 3, 34, 1.2, 0.36);
    this.kin.grit(b.p, d, 8, 50, 0.4);
    g.audio.seeker(x, z);
    b.v.addScaledVector(UP, 24);
    this.onward(b);
  }
  /** One goes off where it is. */
  private pop(b: Bird) {
    const g = this.game,
      gold = b.shape === 'dart',
      d = _d.copy(b.v).normalize(),
      { x, y, z } = b.p;
    b.live = false;
    g.fx.flash(x, y, z, 2.4, 0.1, 2.4, gold ? 1.5 : 0.8, 0.35);
    this.kin.open(gold ? PUNCH : PETALS, b.p, gold ? _c.copy(d).add(UP) : null, gold ? 3 : 3.4, 0.32, 0.12);
    this.kin.burn(b.p, d, gold ? 1 : 3, 16, 1.2, 0.36);
    this.kin.grit(b.p, d, gold ? 16 : 9, gold ? 52 : 34, 0.8);
    this.kin.chips(b.p, d, gold ? 6 : 3, 26);
    if (!gold) this.kin.shed(b.p, 1);
    g.audio.seeker(x, z);
  }
  /** Up round the ship, a seeker spreads wings of gold. */
  private turnGold(b: Bird) {
    if (b.shape !== 'fin') return;
    b.shape = 'dart';
    this.kin.grit(b.p, UP, 7, 14, 1);
    this.kin.open(PUNCH, b.p, null, 1.3, 0.28, 0.1, this.game.skiff.vel);
    this.game.audio.perched(1 + (b.slot % 12));
  }
  /** Place `i` of `n` on the ring: wide and low, lower still on the far side, so that the crosshair is always clear. */
  private seat(i: number, n: number, out: THREE.Vector3) {
    const g = this.game,
      cam = g.camera,
      near = cam.position.distanceTo(g.skiff.pos),
      wide = clamp(near * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 0.8, 4.4, 9.5), // as far out as the screen shows
      a = this.t * 1.25 + (i / Math.max(1, n)) * TAU,
      s = Math.sin(a);
    _s.copy(g.rig.sight()).setY(0).normalize();
    return out
      .copy(g.skiff.pos)
      .addScaledVector(_s, s * 5.4)
      .add(_w.set(-_s.z, 0, _s.x).multiplyScalar(Math.cos(a) * wide))
      .setY(g.skiff.pos.y - 1.7 - 1.5 * Math.max(0, s) + 0.4 * Math.sin(this.t * 2.6 + i * 1.9));
  }
  /** What the ship shoots at: whatever the guns have hold of, or is nearest to the crosshair, further off than they can hold on to. */
  private shot() {
    const g = this.game;
    if (g.lock?.alive) return g.lock;
    let best: Target | null = null,
      near = Math.cos(SWOOP.wide);
    for (const c of g.targets) {
      if (!this.fair(c)) continue;
      const D = _a.copy(c.pos).sub(g.rig.eye).length(),
        k = _a.dot(g.rig.sight()) / D;
      if (k > near && D < SWOOP.far && g.world.sight(g.skiff.pos, c.pos)) ((near = k), (best = c));
    }
    return best;
  }
  /** Sends those in the ring after whatever is close, and hawks after what the ship shoots at. */
  private call(dt: number, up: readonly Bird[]) {
    const g = this.game,
      s = g.skiff;
    if ((this.beatT -= dt) > 0 || !up.length || s.dead) return;
    this.beatT = SWOOP.beat;
    const shot = g.inp.fire && up.some(o => o.shape === 'hawk') ? this.shot() : null;
    let c: Target | null = null,
      b: Bird | undefined;
    if (shot && this.open_(shot)) ((c = shot), (b = up.find(o => o.shape === 'hawk')));
    if (!b) c = this.prey(s.pos, SWOOP.near, null, true);
    if (!c) return;
    b ??= up.reduce((a, o) => (o.p.distanceToSquared(c.pos) < a.p.distanceToSquared(c.pos) ? o : a));
    b.v.copy(s.vel).addScaledVector(UP, 34).addScaledVector(_a.copy(b.p).sub(s.pos).setY(0).normalize(), 30);
    this.to(b, 'hunt', c);
    this.kin.burn(b.p, UP, 1, 10, 0.7, 0.25, s.vel);
    g.audio.stooped(b.p.x, b.p.z, b.shape === 'hawk');
  }

  /* ---------- the strike ---------- */
  /** Where along it something is that has come `at` metres. */
  private along(r: Rope, at: number, out: THREE.Vector3) {
    const { path } = r;
    let i = path.length - 1;
    while (i > 0 && path[i - 1].at > at) i--;
    if (!i) return out.copy(path[0].p);
    const a = path[i - 1],
      b = path[i];
    return out.lerpVectors(a.p, b.p, clamp((at - a.at) / Math.max(1e-3, b.at - a.at), 0, 1));
  }
  /** False once all of it is over. */
  private press(s: Strike, dt: number): boolean {
    s.age += dt;
    if (s.t && !s.t.alive && s.done < 0) this.next(s);
    // who is tied down stays where it was caught
    if (s.t && !(s.tied >= 0 && s.level > 1 && light(s.t))) s.at.copy(s.t.pos);
    if (s.tied >= 0) s.tied += dt;
    if (s.done >= 0) s.done += dt;
    else {
      for (const r of [...s.ropes]) {
        if (r.end >= 0) this.runIn(s, r, dt);
        else if (!this.bend(s, r, dt)) s.ropes.splice(s.ropes.indexOf(r), 1);
        if (s.done >= 0) break;
      }
      this.drag(s, dt);
      if (!s.ropes.length && !s.hawk) return false; // all of it met rock
    }
    if (s.hawk) this.come(s, s.hawk, dt);
    return s.done < (s.hawk ? 1.05 : 0.4);
  }
  /** A rope on its way. False if it runs into rock. */
  private bend(s: Strike, r: Rope, dt: number): boolean {
    const g = this.game,
      w = g.world,
      head = r.path[r.path.length - 1],
      a = _a.copy(s.at).sub(r.p).normalize().multiplyScalar(SWOOP.rush[s.level - 1]);
    r.v.lerp(a, 1 - Math.exp(-(0.4 + s.age * s.age * 26) * dt));
    r.p.addScaledVector(r.v, dt);
    head.p.copy(r.p);
    const from = r.path[r.path.length - 2];
    if (from) head.at = from.at + from.p.distanceTo(r.p);
    r.gone = head.at + r.hits * SWOOP.gap;
    if (!from || head.at - from.at > 2.2) r.path.push({ p: r.p.clone(), at: head.at });
    while (r.path.length > 3 && r.path[1].at < r.gone - (s.all + 1) * SWOOP.gap) r.path.shift();
    const rock = w.solid(r.p.x, r.p.y, r.p.z) || w.inGate(r.p.x, r.p.y, r.p.z);
    if (r.p.distanceToSquared(s.at) < (s.t ? g.reachOf(s.t) : 7) + 5 || (rock && !s.t)) {
      r.end = head.at;
      if (s.tied < 0) this.tie(s);
    } else if (rock || s.age > 2.6) {
      this.fray(r);
      return false;
    }
    return true;
  }
  /** The head is where it strikes, and the rest runs in after it. */
  private runIn(s: Strike, r: Rope, dt: number) {
    const head = r.path[r.path.length - 1];
    r.gone += Math.max(SWOOP.rush[s.level - 1], (s.all * SWOOP.gap) / 0.75) * dt;
    head.p.copy(s.at).addScaledVector(_a.copy(r.v).normalize(), s.t ? -Math.sqrt(this.game.reachOf(s.t)) * 0.8 : 0);
    while (s.done < 0 && r.end >= 0 && r.hits < s.all && r.gone - r.hits * SWOOP.gap >= r.end) {
      this.knock(s, r, head.p);
      if (s.t && !s.t.alive) this.next(s);
    }
  }
  /** The first of them is there. Two ropes tie down what they hit and take hold of whoever stands near. */
  private tie(s: Strike) {
    const g = this.game;
    s.tied = 0;
    s.haul = [];
    if (s.level === 1) return;
    if (s.t && light(s.t)) s.haul.push(s.t);
    const far = drawn(s.level, s.n),
      near = g.targets.filter((c): c is SentinelDrone | Foe => c !== s.t && light(c) && this.fair(c) && c.pos.distanceTo(s.at) < far && g.world.sight(s.at, c.pos));
    s.haul.push(...near.sort((a, b) => a.pos.distanceToSquared(s.at) - b.pos.distanceToSquared(s.at)).slice(0, 11));
    g.audio.tied(s.at.x, s.at.z, s.haul.length);
  }
  private drag(s: Strike, dt: number) {
    s.haul.forEach((c, i) => {
      if (!c.alive) return;
      if (c.kind === 'drone') c.held = Math.max(c.held, 0.3); // and it loses the shot it was about to fire
      const D = _a.copy(c.pos).sub(s.at).length(),
        to = c === s.t && !i ? 0 : SWOOP.close;
      if (D < to) return;
      _p.copy(s.at).addScaledVector(_a.divideScalar(D || 1), lerp(to, D, Math.exp(-11 * dt)));
      if (!this.game.world.solid(_p.x, _p.y - 2, _p.z)) c.pos.copy(_p);
    });
  }
  /** What it struck is beaten. Whoever was dragged in is next, then whoever is near, and with nobody left it ends there. */
  private next(s: Strike) {
    const was = s.t;
    if (was?.kind === 'part') s.spent = true; // each is a chapter of the fight
    if (s.tied < 0) {
      s.t = this.prey(s.at, SWOOP.next, was);
      return;
    }
    s.t = s.haul.find(c => c.alive) ?? null;
    if (s.t) return;
    const to = s.spent || s.level === 3 ? null : this.prey(s.at, SWOOP.next, was);
    if (!to) {
      if (s.level > 1) this.end(s);
      else {
        s.ropes.forEach(r => this.fray(r));
        s.ropes.length = 0;
      }
      return;
    }
    s.t = to;
    s.tied = -1;
    s.age = 0.3;
    for (const r of s.ropes) {
      if (r.end < 0 || r.hits >= s.all) continue;
      const head = r.path[r.path.length - 1];
      r.end = -1;
      r.p.copy(head.p);
      r.path.push({ p: head.p.clone(), at: head.at + 0.01 });
      r.v.addScaledVector(UP, 40);
    }
    s.at.copy(to.pos);
  }
  /** One more of them lands on the same spot. */
  private knock(s: Strike, r: Rope, p: THREE.Vector3) {
    const g = this.game,
      c = s.t,
      i = r.hits++,
      k = Math.min(1, i / 9),
      d = _d.copy(r.v).normalize(),
      hit = Math.min(SWOOP.most, SWOOP.first + SWOOP.more * i);
    _p.copy(p);
    if (c?.alive) {
      // a boss feels them as one rope, and a little more
      const boss = light(c) ? 1 : (c.kind === 'core' ? 1.4 : lerp(1, SWOOP.felt[s.level - 1], s.n / CFG.bombSizes)) / (s.level === 1 ? 1 : 2);
      this.bite(c, _p, d, hit * boss);
    }
    // small, or eight of them one on top of another would hide what they hit
    this.kin.open(PUNCH, _p, _c.copy(d).multiplyScalar(-1), 1.8 + 1.7 * k, 0.24, 0.35);
    this.kin.burn(_p, _c, s.level === 1 ? 2 : 1, 20 + 16 * k, 0.8 + 0.5 * k, 0.28);
    this.kin.grit(_p, _c, 7 + 6 * k, 46, 0.6);
    if (i % 2) this.kin.chips(_p, _c, 2, 26);
    if (r === s.ropes[0]) g.audio.hammered(_p.x, _p.z, i);
    g.rig.shake(0.05 + 0.08 * k);
    if (s.ropes.every(o => o.hits >= s.all)) this.end(s); // and the last one sets it all off
  }
  private end(s: Strike) {
    if (s.done >= 0) return;
    const g = this.game,
      { at, n, level, t: c } = s,
      R = reach(level, n),
      big = wider(n);
    s.done = 0;
    if (s.tied < 0) s.tied = 0;
    for (const o of [...g.targets]) if (o.alive && (o !== c || (level > 1 && light(o))) && !(s.spent && o.kind === 'part') && (o.pos.distanceTo(at) < R || s.haul.includes(o as Foe))) g.blastHit(o, false, at, 0, n);
    _p.copy(at);
    _c.copy(s.ropes[0]?.v ?? UP).normalize().multiplyScalar(-1);
    g.hitstop = Math.max(g.hitstop, CFG.hitstop * (level === 1 ? 1 : 1.2 + n * 0.12));
    if (level === 1) {
      this.kin.open(PETALS, _p, null, 6, 0.46, 0);
      this.kin.open(PUNCH, _p, null, 6.5, 0.42, 0.08);
      this.kin.burn(_p, _c, 7, 30, 2.1, 0.5);
      this.kin.shed(_p, 6, 20);
      g.bay.salvo.split(_p, _c, 10, 0.5, 9);
      g.fx.flash(_p.x, _p.y, _p.z, 5, 0.14, 2.6, 1.1, 0.4);
      g.audio.bombBurst(_p.x, _p.z, 'swarm', n);
      return;
    }
    const floor = g.world.ground(at.x, at.z, at.y + 2);
    for (const q of g.bay.barrels) if (q.alive && q.p.distanceTo(at) < R) g.bay.light(q, 0.06);
    for (const h of g.bay.shells) if (h.hp > 0 && h.p.distanceTo(at) < R) g.chip(h, 99);
    g.land?.blown?.(at, R);
    g.wave(at, 1.1 + n * 0.1);
    g.rig.shake(0.4 + n * 0.05);
    g.fx.light(at.x, at.y + 2, at.z, 0xffa040, 560, 0.5);
    g.fx.flash(at.x, at.y, at.z, 4 * big, 0.1, 2.5, 1.1, 0.4);
    if (at.y - floor < R) g.fx.shock(at.x, Math.max(floor + 0.6, at.y - 1), at.z, R * 1.5, 0.5, 1.1, 0.45, 0.16);
    this.kin.open(PETALS, at, null, R * 0.75, 0.52, 0);
    this.kin.open(PUNCH, at, null, R * 0.8, 0.46, 0.08);
    this.kin.grit(at, UP, 24, 60, 0.9);
    this.kin.chips(at, UP, 10, 40);
    this.kin.shed(at, level === 3 ? 14 : 8, level === 3 ? 34 : 24);
    if (level === 2) {
      // the ropes fly apart the way they came
      for (const r of [-1, 1]) for (let i = 0; i < 5; i++) this.kin.burn(at, _a.set(g.rig.sight().z * -r, 0, g.rig.sight().x * r).addScaledVector(ball(_b), 0.4).addScaledVector(UP, 0.25), 1, 48, 2.4, 0.5);
      g.bay.salvo.split(at, UP, R, 0.8, 12);
    } else {
      // it opens its wings, and everything round it is thrown back
      const far = SWOOP.back * big;
      for (const q of g.drones.orbs.items) if (q.life > 0 && !q.back && q.p.distanceTo(at) < far) g.drones.fizz(q);
      for (const q of g.targets) {
        if (!q.alive || q === c || !light(q)) continue;
        const D = _a.copy(q.pos).sub(at).length();
        if (D > far || D < 0.5) continue;
        if (q.kind === 'drone') q.held = Math.max(q.held, 0.6);
        this.gusts.push({ c: q, v: _a.divideScalar(D).multiplyScalar(SWOOP.push * (1.15 - D / far)).add(_b.set(0, 9, 0)).clone(), t: 0.6 });
      }
      this.kin.open(PUNCH, at, UP, far * 0.62, 0.6, 0.05);
      this.kin.open(PUNCH, at, null, far * 0.4, 0.5, 0.05);
      const { on } = s.hawk!;
      _u.set(-on.z, 0, on.x);
      for (let i = 0; i < 16; i++) this.kin.burn(at, _a.copy(_u).multiplyScalar((i % 2 ? 1 : -1) * rand(0.6, 1)).addScaledVector(UP, rand(0.1, 0.8)), 1, 46, 3.2, 0.6);
    }
    g.audio.landed(at.x, at.z, level === 3, n);
  }
  /** What is left of a rope has nobody to hit. */
  private fray(r: Rope) {
    const d = _d.copy(r.v).normalize(),
      { p } = r.path[r.path.length - 1];
    this.kin.burn(p, _c.copy(d).multiplyScalar(-1), 5, 22, 1.5, 0.4);
    this.kin.open(PUNCH, p, d, 3.6, 0.32, 0.2);
    this.kin.grit(p, _c, 16, 44, 0.9);
    this.game.audio.seeker(p.x, p.z);
  }
  /** The great hawk goes over the top between the two ropes, and gets there when they do. */
  private come(s: Strike, o: Hawk, dt: number) {
    _b.copy(o.p);
    if (s.tied < 0) {
      const all = Math.max(1, o.from.distanceTo(s.at));
      let D = all;
      for (const r of s.ropes) D = Math.min(D, r.p.distanceTo(s.at));
      o.u = Math.max(o.u, s.ropes.length ? 1 - D / all : o.u + dt * 2.5);
      const { u } = o;
      o.p.lerpVectors(o.from, s.at, u).addScaledVector(UP, 4 * u * (1 - u) * (5 + all * 0.2));
      if (u >= 1) (this.tie(s), this.end(s)); // both ropes met rock on the way
    } else if (s.done < 0) o.p.lerp(s.at, 1 - Math.exp(-24 * dt));
    else {
      // it beats its wings twice and is away
      const go = smooth(0.02, 0.4, s.done);
      o.p.addScaledVector(o.on, 26 * go * dt).addScaledVector(UP, (4 + 62 * go) * dt);
    }
    o.v.copy(o.p).sub(_b).divideScalar(Math.max(dt, 1e-4));
    o.path.unshift(o.p.clone());
    if (o.path.length > 26) o.path.pop();
  }

  /* ---------- every step ---------- */
  /** In the game's own fixed steps. */
  step(dt: number) {
    if (!this.birds.length) return;
    this.t += dt;
    const up = this.birds.filter(b => b.live && b.stay > 0 && b.left > 0);
    up.forEach((b, i) => b.mode !== 'fan' && (b.slot = i));
    for (const b of this.birds) if (b.live) this.fly(b, dt, up.length);
    this.call(dt, up.filter(b => b.live && b.mode === 'ring' && b.age > 0.15));
    for (let i = this.strikes.length - 1; i >= 0; i--) if (!this.press(this.strikes[i], dt)) this.strikes.splice(i, 1);
    for (let i = this.gusts.length - 1; i >= 0; i--) {
      const { c, v } = this.gusts[i],
        p = _p.copy(c.pos).addScaledVector(v, dt),
        out = (this.gusts[i].t -= dt) <= 0 || !c.alive || this.game.world.solid(p.x, p.y - 2, p.z);
      if (!out) c.pos.copy(p);
      v.multiplyScalar(Math.exp(-3 * dt));
      if (out) this.gusts.splice(i, 1);
    }
  }
  /** What comes off them as they fly. */
  update(dt: number) {
    const g = this.game,
      often = (n: number) => Math.random() < n * dt;
    for (const b of this.birds) {
      if (!b.live) {
        b.fade = Math.max(0, b.fade - dt * 5);
        continue;
      }
      if (b.p.distanceToSquared(g.rig.eye) < 160) continue;
      const { x, y, z } = b.p,
        ink = b.shape === 'dart' ? GOLD : EMBER,
        up = b.mode === 'ring';
      if (often(up ? 6 : 40)) g.fx.spark(x, y, z, b.v.x * 0.2 + rand(-4, 4), b.v.y * 0.2 + rand(-4, 2), b.v.z * 0.2 + rand(-4, 4), rand(0.25, 0.6), rand(0.07, 0.14), ink[0], ink[1], ink[2], 8, 1.8);
      if (b.shape !== 'dart' && often(up ? 0 : 16)) this.kin.blaze.add(x, y, z, b.v.x * 0.15 + rand(-2, 2), b.v.y * 0.15 + rand(-2, 2), b.v.z * 0.15 + rand(-2, 2), rand(0.22, 0.4), 0.3, rand(0.6, 1), 1);
    }
    for (const s of this.strikes) {
      const o = s.hawk;
      if (!o) continue;
      const { x, y, z } = o.p;
      if (s.tied < 0 && s.age > 0.2) for (let i = 0; i < 2; i++) this.kin.blaze.add(x + rand(-1, 1), y + rand(-1, 1), z + rand(-1, 1), o.v.x * 0.1 + rand(-5, 5), o.v.y * 0.1 + rand(-3, 5), o.v.z * 0.1 + rand(-5, 5), rand(0.25, 0.5), 0.7, 2.4 * rand(0.7, 1.2), 1.1);
      if (s.tied >= 0 && s.done < 0.8)
        for (let i = 0; i < 2; i++) {
          // fire off the ends of its wings
          this.tip(s, o, Math.random() < 0.5 ? 1 : -1, rand(1.6, 3.5), _p);
          this.kin.blaze.add(_p.x, _p.y, _p.z, rand(-5, 5), rand(-12, 3), rand(-5, 5), rand(0.3, 0.55), 0.8, rand(1.6, 2.8), 1);
          g.fx.spark(_p.x, _p.y, _p.z, rand(-9, 9), rand(-14, 2), rand(-9, 9), rand(0.4, 0.9), rand(0.1, 0.2), EMBER[0], EMBER[1], EMBER[2], 14, 1);
        }
    }
  }

  /* ---------- what it looks like ---------- */
  /** The bomb gathering in front of the nose. True if this draws it. */
  hold(p: THREE.Vector3, q: THREE.Quaternion, k: number, n: number, a: number): boolean {
    if (!this.on) return false;
    this.held ??= { p: V(), q: new THREE.Quaternion(), k, n, a };
    this.held.p.copy(p);
    this.held.q.copy(q);
    Object.assign(this.held, { k, n, a });
    return true;
  }
  letGo() {
    this.held = null;
  }
  private nose() {
    const h = this.held,
      arm = this.on;
    if (!h || !arm) return;
    const { k, n, a } = h,
      kin = this.kin,
      at = (x: number, y: number, z: number) => _p.set(x, y, z).applyQuaternion(h.q).add(h.p),
      many = n + 3;
    if (arm.way === 'flock' && arm.level < 3)
      for (let i = 0; i < many; i++) {
        const out = Math.ceil(i / 2) * (i % 2 ? 1 : -1),
          t = a * 2.4 + (i / many) * TAU;
        if (arm.level === 1) {
          at(out * (0.42 + 0.12 * k), Math.abs(out) * 0.1 + Math.sin(a * 6 + i) * 0.03, -Math.abs(out) * 0.42);
          kin.put('fin', _p, h.q, 0.24 + 0.14 * k, 0.4 + 0.6 * k, 0, i * 0.17);
        } else {
          at(Math.cos(t) * (0.75 + 0.55 * k), Math.sin(t) * (0.75 + 0.55 * k), 0);
          kin.put('dart', _p, _q.copy(h.q).multiply(_turn.setFromAxisAngle(Z, t - Math.PI / 2)), 0.26 + 0.14 * k, 0.4 + 0.6 * k, 0, i * 0.17);
        }
      }
    else if (arm.way === 'flock')
      for (let i = 0; i < many; i++) {
        // hawks go round it level, one behind the other
        const t = a * 3 + (i / many) * TAU,
          R = 0.9 + 0.7 * k;
        at(Math.cos(t) * R, Math.sin(a * 3 + i * 2) * 0.12, Math.sin(t) * R);
        _q.copy(h.q).multiply(_turn.setFromAxisAngle(UP, -t)).multiply(_turn.setFromAxisAngle(Z, -0.35));
        kin.put('hawk', _p, _q, 0.17 + 0.07 * k, 0.4 + 0.5 * k, 0, i * 0.17, 1, this.wings(a * 15 + i * 2));
      }
    else {
      // the rope, wound small: one, two that turn against each other, and those with the great hawk over them
      const two = arm.level > 1;
      for (const s of two ? [-1, 1] : [0])
        for (let i = 0; i < many; i++) {
          const t = (a * 7 + (i / 3) * TAU) * (s || 1),
            R = 0.3 + 0.1 * k;
          at(s * (0.62 + 0.3 * k) + Math.cos(t) * R, Math.sin(t) * R - (arm.level === 3 ? 0.25 : 0), (many / 2 - i) * 0.34);
          kin.put('fin', _p, _q.copy(h.q).multiply(_turn.setFromAxisAngle(Z, t)), 0.24 + 0.1 * k, 0.4 + 0.6 * k, 0, i * 0.17);
        }
      if (arm.level < 3) return;
      const beat = Math.sin(a * 6) * 0.14 * k;
      kin.put('hawk', at(0, 0.5, 0), h.q, 0.26 + 0.2 * k, 0.5 + 0.5 * k, 0, 0.4, 1, [0.25 + beat, 0.2 + beat, 1 - k, 0]);
    }
  }
  /** Wings that beat: the stroke starts at the shoulder and runs out to the hand. */
  private wings(t: number, fold = 0.06): Pose {
    return [0.12 + Math.sin(t) * 0.62, Math.sin(t - 0.95) * 0.55, fold, 0];
  }
  /** How the great hawk holds itself now. */
  private pose(s: Strike, o: Hawk): Pose {
    if (s.tied < 0) {
      // wings open, then folded, and its feet put forward at the last
      const f = smooth(0.35, 0.6, o.u),
        w = this.wings(s.age * 14, 0.04);
      return [lerp(w[0], 0.12, f), lerp(w[1], 0, f), lerp(w[2], 1, f), smooth(0.72, 0.95, o.u) * 0.7];
    }
    // it stands on it with open wings until the ropes are done
    const a = s.done < 0 ? Math.min(s.tied, 0.42) : 0.42 + s.done,
      open = 1 - (1 - clamp(a / 0.13, 0, 1)) ** 3,
      beat = a <= 0.42 ? 0 : Math.sin((a - 0.42) * 12.5);
    return [lerp(0.95, 0.28, smooth(0.1, 0.45, a)) - beat * 0.62, lerp(0.35, 0.16, smooth(0.1, 0.5, a)) - Math.sin(Math.max(0, a - 0.5) * 12.5) * 0.45, 1 - open, 1 - smooth(0.5, 0.85, a)];
  }
  private readonly bigQ = new THREE.Quaternion();
  private size(s: Strike) {
    return 3.6 * (1 + s.n * 0.07) * lerp(0.16, 1, smooth(0, 0.42, s.age));
  }
  /** Turns the great hawk the way it goes, and once it strikes stands it up on its prey, its back to the ship. */
  private stand(s: Strike, o: Hawk) {
    if (s.tied < 0) o.look.copy(o.v).normalize();
    _a.copy(o.look);
    if (s.tied >= 0) _a.lerp(_b.copy(o.on).multiplyScalar(0.55).addScaledVector(UP, 0.83), smooth(0, 0.12, s.tied)).normalize();
    this.face(_a, _b.copy(UP).addScaledVector(o.on, -0.6), this.bigQ);
  }
  /** A place out along one of its wings, `side` 1 or -1. */
  private tip(s: Strike, o: Hawk, side: number, far: number, out: THREE.Vector3) {
    const [arm, hand, fold] = this.pose(s, o),
      up = Math.sin(arm + hand * 0.6) * far * (1 - fold * 0.8);
    return out.set(side * (0.4 + far * Math.cos(arm) * (1 - fold * 0.85)), 0.1 + up, 0.4 - far * (0.1 + fold * 0.7)).multiplyScalar(this.size(s)).applyQuaternion(this.bigQ).add(o.p);
  }
  private face(d: THREE.Vector3, up: THREE.Vector3, out: THREE.Quaternion) {
    _c.crossVectors(up, d);
    if (_c.lengthSq() < 1e-5) _c.copy(X);
    _c.normalize();
    _w.crossVectors(d, _c);
    return out.setFromRotationMatrix(_m.makeBasis(_c, _w, d));
  }
  /** Lays out everything for the picture. `ahead` is the unspent part of a step. */
  draw(ahead: number) {
    if (!this.birds.length) return;
    this.nose();
    const { eye } = this.game.rig,
      kin = this.kin;
    for (const b of this.birds) {
      if (!b.live) {
        if (b.n) b.n--;
        continue;
      }
      _p.copy(b.p).addScaledVector(b.v, ahead);
      const l = b.trail;
      if (b.mode === 'fan' && b.age < SWOOP.form * 0.62) b.n = 0; // no trail until it is in its place, or together they are one blaze
      else if (!b.n || (_p.x - l[0]) ** 2 + (_p.y - l[1]) ** 2 + (_p.z - l[2]) ** 2 > (b.mode === 'ring' ? 0.5 : 3)) {
        l.copyWithin(3, 0, (PATH - 1) * 3);
        _p.toArray(l, 0);
        b.n = Math.min(b.n + 1, PATH);
      }
      const off = _p.distanceTo(eye),
        near = 0.5 + 0.5 * smooth(9, 30, off),
        up = b.mode === 'ring',
        burnt = b.mode === 'leave' ? Math.max(0.01, b.age / (b.stay > 0 || b.shape !== 'fin' ? 0.7 : 0.35)) : 0;
      // in the ring it faces the way it goes round, not the way the ship goes
      _a.copy(b.v);
      if (up) _a.addScaledVector(this.game.skiff.vel, -0.85);
      if (_a.lengthSq() < 1) _a.copy(this.game.rig.sight());
      _a.normalize();
      this.face(_a, up ? _b.copy(this.game.skiff.pos).sub(b.p).setY(0).normalize().multiplyScalar(0.5).add(UP) : b.up, _q);
      if (b.shape === 'fin') kin.put('fin', _p, _q.multiply(_turn.setFromAxisAngle(Z, b.age * 7 + b.own * 6)), 1.3 * near, 0.7, burnt, b.own);
      else if (b.shape === 'dart') kin.put('dart', _p, _q, (up ? 0.5 : 1.15 * near) * b.big, up ? 0.35 : 1, burnt, b.own);
      else {
        // from far off it is drawn larger, or its wings could not be told
        const dive = b.mode === 'hunt' ? smooth(0.12, 0.3, b.age) : 0;
        kin.put('hawk', _p, _q, (up ? 0.36 : clamp(off / 62, 0.62, 1.1)) * b.big, up ? 0.3 : 0.75, burnt, b.own, 1, dive > 0.02 ? [0.15, 0.1, dive * 0.72, dive * 0.8] : this.wings((this.t + b.own) * (up ? 9 : 16)));
      }
    }
    for (const s of this.strikes) {
      if (s.done < 0)
        for (const r of s.ropes)
          for (let i = r.hits; i < s.all; i++) {
            const at = r.gone - i * SWOOP.gap;
            if (at < 0) break;
            this.along(r, at, _p);
            this.along(r, at + 1.5, _a);
            if (_a.distanceToSquared(_p) < 0.01) _a.copy(_p).add(r.v);
            _a.sub(_p).normalize();
            // each rides the outside of its own cord
            this.face(_a, UP, _q).multiply(_turn.setFromAxisAngle(Z, (at * 0.5 + i * 2.1) * r.side));
            _p.add(_b.set(0, 0.55, 0).applyQuaternion(_q));
            kin.put('fin', _p, _q, (0.55 + 0.45 * smooth(9, 32, _p.distanceTo(eye))) * (1 + s.n * 0.04) * (s.level === 1 ? 1 : 1.15), 0.9, 0, (i * 0.37) % 1);
          }
      const o = s.hawk;
      if (!o) continue;
      this.stand(s, o);
      kin.put('hawk', _p.copy(o.p).addScaledVector(o.v, ahead), this.bigQ, this.size(s), s.tied < 0 ? 0.7 : 1, smooth(0.45, 1.05, s.done), s.own, 1, this.pose(s, o));
    }
    this.bands();
  }
  /** How much is left of a trail at this place on it: close to the ship it would be a crooked line across the view. */
  private thin(l: Float32Array, i: number) {
    const { eye } = this.game.rig;
    return smooth(16, 42, Math.hypot(l[i * 3] - eye.x, l[i * 3 + 1] - eye.y, l[i * 3 + 2] - eye.z));
  }
  private bands() {
    const S = this.kin.streams;
    for (const b of this.birds) {
      if (b.n < 3 || b.fade <= 0 || b.shape === 'dart' || b.mode === 'ring') continue;
      const l = b.trail,
        hawk = b.shape === 'hawk';
      // a seeker leaves one feather of fire, a hawk one from the end of each wing
      for (const s of hawk ? [-1, 1] : [0]) {
        S.start(PLUME, b.own * 16 + s);
        for (let i = 0; i < b.n; i++) {
          const k = 1 - i / b.n,
            j = Math.min(i + 1, b.n - 1) * 3,
            h = Math.max(0, i - 1) * 3;
          _a.set(l[h + 2] - l[j + 2], 0, l[j] - l[h]).normalize();
          const w = s * 1.25 * b.big;
          S.to(l[i * 3] + _a.x * w, l[i * 3 + 1] + (hawk ? 0.3 : 0), l[i * 3 + 2] + _a.z * w, (hawk ? 0.42 : 0.62) * Math.min(1, 0.35 + i * 0.3) * (0.35 + 0.65 * k), k * k, k ** 0.8 * b.fade * this.thin(l, i));
        }
        S.end();
      }
    }
    for (const s of this.strikes) {
      const thick = (1.15 + s.n * 0.06) * (s.level === 1 ? 1 : 1.2);
      if (s.done < 0)
        for (const r of s.ropes) {
          const head = Math.min(r.gone - r.hits * SWOOP.gap, r.path[r.path.length - 1].at),
            tail = Math.max(0, r.gone - (s.all + 1.5) * SWOOP.gap),
            N = Math.max(2, Math.ceil((head - tail) / 1.7));
          if (r.hits >= s.all) continue;
          S.start(BRAID, 0.42);
          for (let i = 0; i <= N; i++) {
            const k = 1 - i / N;
            this.along(r, lerp(tail, head, k), _p); // from the head back, so that it stays put along the way it came
            S.to(_p.x, _p.y, _p.z, thick * Math.min(1, 0.4 + i * 0.3), k, smooth(0, 0.3, k));
          }
          S.end();
        }
      if (s.level > 1 && s.tied >= 0 && s.done < 0.25) this.knot(s, thick);
      const o = s.hawk;
      if (!o || o.path.length < 3) continue;
      const left = s.tied < 0 ? 1 : 1 - s.tied / 0.35;
      if (left <= 0) continue;
      // off the ends of both its wings
      for (const w of [-1, 1]) {
        S.start(PLUME, w * 3 + 5);
        o.path.forEach((p, i) => {
          const k = Math.max(0, 1 - i / 15),
            far = w * this.size(s) * 0.55;
          S.to(p.x - o.on.z * far, p.y, p.z + o.on.x * far, 1.3 * (0.35 + 0.65 * k), k, k * left * smooth(16, 42, p.distanceTo(this.game.rig.eye)));
        });
        S.end();
      }
    }
  }
  /** The ropes pulled tight round what they caught: two loops, one across the other, and a strand out to everybody they drag in. */
  private knot(s: Strike, thick: number) {
    const S = this.kin.streams,
      { eye } = this.game.rig,
      shut = 1 - (1 - Math.min(1, s.tied / 0.24)) ** 3,
      off = Math.max(0, s.done) / 0.25,
      R = lerp(drawn(s.level, s.n) * 0.5, Math.max(3.4, s.t ? Math.sqrt(this.game.reachOf(s.t)) + 1.4 : 0), shut) + off * 9,
      N = 26;
    _s.copy(eye).sub(s.at).normalize();
    _u.crossVectors(UP, _s).normalize(); // across the view
    for (const w of [-1, 1]) {
      // each leans over to its own side, and toward the eye, or it would be a line
      _w.copy(UP).addScaledVector(_u, w * 0.62).normalize();
      _b.copy(_s).multiplyScalar(0.9).addScaledVector(_w, -0.42).normalize();
      _c.crossVectors(_w, _s).normalize();
      _d.crossVectors(_c, _b).normalize();
      S.start(BRAID, 0.42 + w);
      for (let i = 0; i <= N; i++) {
        const a = w * ((i / N) * TAU + this.t * 7);
        _p.copy(s.at).addScaledVector(_c, Math.cos(a) * R).addScaledVector(_d, Math.sin(a) * R * 0.42);
        S.to(_p.x, _p.y, _p.z, thick * 0.62, 1, (0.35 + 0.65 * shut) * (1 - off));
      }
      S.end();
    }
    if (s.done >= 0) return;
    s.haul.forEach((c, i) => {
      if (!c.alive || c === s.t) return;
      S.start(PLUME, i * 3.1);
      for (let j = 0; j <= 6; j++) {
        const k = j / 6;
        _p.lerpVectors(c.pos, s.at, k).addScaledVector(UP, Math.sin(k * Math.PI) * 1.6);
        S.to(_p.x, _p.y, _p.z, 0.5 + 0.25 * k, 0.5 + 0.5 * k, 0.9);
      }
      S.end();
    });
  }
  /** The thin bright lines among it, which go with everybody's. */
  trails(r: Line) {
    for (const b of this.birds) {
      if (b.n < 3 || b.fade <= 0) continue;
      const gold = b.shape === 'dart',
        ink = gold ? GOLD : EMBER,
        ring = b.mode === 'ring';
      if (!gold && !ring) continue;
      const l = b.trail;
      r.start(2);
      for (let i = 0; i < b.n; i++) {
        const k = 1 - i / b.n;
        r.to(l[i * 3], l[i * 3 + 1], l[i * 3 + 2], (ring ? 0.1 : 0.34) * (0.3 + 0.7 * k), ink[0] * 0.8, ink[1] * 0.8, ink[2], 0.7 * k * k, (ring ? 0.5 : this.thin(l, i)) * k * b.fade);
      }
      r.end();
    }
  }
}
/** The most that are marked at once by a bomb that goes for many. */
export const marks = (arm: Talon, n: number) => Math.min(LOCK.marks, brood(arm, n));
