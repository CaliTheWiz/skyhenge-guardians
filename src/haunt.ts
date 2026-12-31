/* SKYHENGE GUARDIANS / haunt.ts
   The Shadow's bomb as it is upgraded in the forge. Two paths, one in use at a time, each level with all of the one before. The Vortex draws in
   and goes off just as it does without them, at the same moment, and all of this comes on top.
     own   1  it rips the shadow off everyone it has hold of, and each goes for whoever cast it
           2  one that has won goes for the next enemy
           3  as the Vortex shuts, a giant stands up out of it, made of all that are done, and claws at what the ship aims at
     bait  1  the bomb looks like the ship. Enemies aim at it and are drawn in from further off, while the ship itself is out of sight
           2  they shoot at it from all sides, and hit each other
           3  shadows of the ship dart out of it and strike whoever stayed away
   What it is drawn with is umbra.ts. ways.ts owns one of these. */
import * as THREE from 'three';
import { CFG, clamp, rand, smooth, wider } from './config';
import { boss } from './gloom';
import { FIGURE, GIANT, TEAR } from './umbra';
import type { Bomb } from './types';
import type { Line } from './kindling';
import type { GameManager } from './main';
import type { Umbra } from './umbra';
import type { Level } from './upgrades';
import type { Veil } from './veil';
import type { Target } from './types';

/** Which path is in use, and how far. */
export interface Spell {
  readonly way: 'own' | 'bait';
  readonly level: Level;
}
export const HAUNT = {
  // shadows torn loose
  most: 8,
  first: 0.05, // seconds after it opens, and between one and the next
  apart: 0.045,
  loose: 0.28, // seconds one takes to come free
  hit: 4,
  beat: 0.3, // seconds between two cuts
  dash: 0.09, // seconds that one takes
  cuts: 6, // that one owner gets, and anybody after that
  again: 2,
  next: 3, // how many more it goes for
  pace: 130,
  far: 110,
  tall: 3.6,
  // the giant
  stands: 0.35, // seconds it takes to stand up
  gap: 0.75, // between two of its blows
  blows: 5, // and one more for each step of the bomb's size
  wide: 13,
  blow: 11,
  reach: 170,
  // the bait
  pull: 1.45,
  after: 1.1, // seconds the ship stays hidden once it has gone off
  fireEvery: 0.11,
  fireFar: 80,
  fire: 4,
  firePace: 150,
  out: 0.2, // seconds until the first shadow of the ship leaves it, and between one and the next
  outGap: 0.07,
  darts: 6,
  dartFar: 170,
  dartPace: 210,
  dart: 8,
  // the most that all of one bomb does to a boss, and to a shackle, which is well short of breaking one
  boss: 0.5,
  core: 40,
  part: 8,
} as const;
type Mode = 'loose' | 'cut' | 'fly' | 'melt';
interface Torn {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Where a cut starts and ends, how long it has been going, and seconds to the next one. */
  readonly a: THREE.Vector3;
  readonly b: THREE.Vector3;
  t: number;
  cool: number;
  on: Target | null;
  mode: Mode;
  cuts: number;
  left: number;
  age: number;
  fade: number;
  readonly purse: Purse;
  /** Whom it has been to, and how often. */
  readonly met: Map<Target, number>;
  readonly own: number;
}
/** What one bomb has done to bosses. */
interface Purse {
  core: number;
  part: number;
}
interface Giant {
  readonly p: THREE.Vector3;
  readonly a: THREE.Vector3;
  readonly b: THREE.Vector3;
  size: number;
  grown: number;
  age: number;
  t: number;
  cool: number;
  blows: number;
  side: number;
  gone: number;
  on: Target | null;
  readonly met: Map<Target, number>;
  readonly purse: Purse;
}
interface Bait {
  readonly b: Bomb;
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly n: number;
  /** Seconds since it opened, or below 0 on the way. */
  open: number;
  shut: number;
  fireT: number;
  out: Target[];
  sent: number;
  readonly purse: Purse;
}
interface Dart {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly from: THREE.Vector3;
  readonly on: Target;
  age: number;
  readonly own: number;
  readonly purse: Purse;
}
interface Stray {
  readonly from: THREE.Vector3;
  readonly to: Target;
  readonly at: THREE.Vector3;
  t: number;
  readonly sec: number;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0),
  /** The ones that cast a shadow, and can be drawn in or shoot. */
  small = (c: Target) => c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'turret' || c.kind === 'brute';

export class Haunt {
  private arm: Spell | null = null;
  readonly torn: Torn[] = [];
  giant: Giant | null = null;
  readonly baits: Bait[] = [];
  readonly flying: Dart[] = [];
  private readonly strays: Stray[] = [];
  private purse: Purse = { core: 0, part: 0 };
  private quiet = 0;

  constructor(
    private readonly game: GameManager,
    private readonly umbra: Umbra,
    private readonly veil: Veil,
  ) {}
  fit(arm: Spell | null) {
    if (arm?.way !== this.arm?.way || arm?.level !== this.arm?.level) this.clear();
    this.arm = arm;
  }
  get on() {
    const g = this.game;
    return g.below || g.skiff.st.bomb !== 'well' ? null : this.arm;
  }
  private level(way: Spell['way']) {
    return this.on?.way === way ? this.on.level : 0;
  }
  clear() {
    this.torn.length = this.baits.length = this.flying.length = this.strays.length = 0;
    this.giant = null;
  }
  /** How much further the Vortex draws. */
  get pull() {
    return this.level('bait') ? HAUNT.pull : 1;
  }
  /** Whom the shadows of the ship go for out of a bomb at `at`: whoever is out of its reach, the nearest of them first. */
  darts(at: THREE.Vector3, n: number): Target[] {
    if (this.level('bait') < 3) return [];
    const g = this.game,
      R = CFG.wellFar * wider(n) * HAUNT.pull;
    return g.targets
      .filter(c => {
        if (!c.alive || c.kind === 'gong' || c.kind === 'fox' || c.kind === 'seal') return false;
        const D = c.pos.distanceTo(at) - Math.sqrt(g.reachOf(c));
        return D < HAUNT.dartFar && (D > R || c.kind === 'turret' || !small(c));
      })
      .sort((p, q) => +small(q) - +small(p) || p.pos.distanceToSquared(at) - q.pos.distanceToSquared(at))
      .slice(0, HAUNT.darts + n);
  }
  /** Hurts one, along `d`. A boss gets only so much from one bomb. */
  private hurt(c: Target, dmg: number, d: THREE.Vector3, purse: Purse) {
    const g = this.game,
      { x, y, z } = c.pos;
    if (!c.alive || c.kind === 'gong') return;
    if (boss(c)) {
      const kind = c.kind === 'part' ? 'part' : 'core',
        left = HAUNT[kind] - purse[kind];
      dmg = Math.min(dmg * HAUNT.boss, left);
      if (dmg <= 0) return;
      purse[kind] += dmg;
    }
    g.shotDir.copy(d);
    g.asBomb(() => g.smite(c, x, y, z, -d.x, -d.z, dmg));
  }
  private hush(gap: number) {
    if (this.quiet > 0) return false;
    this.quiet = gap;
    return true;
  }

  /* ---------- what the Vortex does ---------- */
  /** It has landed and begins to draw in. */
  opened(b: Bomb) {
    const g = this.game;
    this.purse = { core: 0, part: 0 };
    if (this.level('own')) {
      const R = CFG.wellFar * wider(b.n),
        { purse } = this;
      g.targets
        .filter(c => c.alive && small(c) && !('turned' in c && c.turned > 0) && c.pos.distanceTo(b.p) < R)
        .sort((p, q) => p.pos.distanceToSquared(b.p) - q.pos.distanceToSquared(b.p))
        .slice(0, HAUNT.most)
        .forEach((c, i) => g.bay.later(HAUNT.first + i * HAUNT.apart, () => this.rip(c, purse)));
    }
    const o = this.baits.find(q => q.b === b);
    if (o) {
      o.open = 0;
      o.p.copy(b.p);
      o.out = this.darts(b.p, b.n);
    }
  }
  /** It goes off. */
  shut(p: THREE.Vector3, n: number) {
    if (this.level('own') > 2) {
      // it is made of them all, but whoever still has somebody to go for does that first, and only then runs into it
      const size = Math.min(12, 7.5 + this.torn.length * 0.6 + n * 0.5);
      if (this.giant) {
        this.giant.blows += HAUNT.blows + n;
        this.giant.size = Math.max(this.giant.size, size);
      } else {
        const at = p.clone();
        this.giant = { p: at, a: at.clone(), b: at.clone(), size, grown: 0, age: 0, t: -1, cool: HAUNT.stands, blows: HAUNT.blows + n, side: 1, gone: 0, on: null, met: new Map(), purse: this.purse };
      }
      this.umbra.hole(p, size * 0.8, 0.6);
      this.game.audio.towers(p.x, p.z);
    }
  }

  /* ---------- their own shadows ---------- */
  private rip(c: Target, purse: Purse) {
    const g = this.game;
    if (!c.alive || !this.level('own')) return;
    const p = c.pos.clone(),
      side = _d.copy(p).sub(g.rig.eye).setY(0).normalize().set(-_d.z, 0, _d.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1);
    this.torn.push({ p, v: side.clone().multiplyScalar(17).add(_a.set(0, 14, 0)), a: p.clone(), b: p.clone(), t: -1, cool: 0, on: c, mode: 'loose', cuts: HAUNT.cuts, left: this.level('own') > 1 ? HAUNT.next : 0, age: 0, fade: 1, purse, met: new Map([[c, 1]]), own: rand(40) });
    this.umbra.hole(p, 2.6, 0.35);
    this.umbra.embers(p, UP, 8, 20);
    if (this.hush(0.06)) g.audio.tornLoose(p.x, p.z);
  }
  private stepTorn(q: Torn, dt: number) {
    const g = this.game;
    q.age += dt;
    if (q.mode === 'melt') {
      const o = this.giant;
      if (!o) q.fade -= dt * 3;
      else {
        q.p.lerp(_a.copy(o.p).addScaledVector(UP, -o.size * 0.4), 1 - Math.exp(-9 * dt));
        q.fade -= dt * 2.6;
      }
      return;
    }
    if (q.mode === 'loose') {
      // it is dragged out of its owner, and holds on to it by a thread until it comes free
      q.p.addScaledVector(q.v, dt);
      q.v.multiplyScalar(Math.exp(-2.5 * dt));
      if (q.age > HAUNT.loose) q.mode = 'cut';
      return;
    }
    if (q.t >= 0) {
      const was = q.t;
      q.t += dt;
      const k = Math.min(1, q.t / HAUNT.dash);
      if (q.on?.alive) q.b.add(_a.copy(q.on.pos).sub(q.v)), q.v.copy(q.on.pos); // the cut goes along with whoever is being cut
      q.p.lerpVectors(q.a, q.b, k);
      if (was < HAUNT.dash / 2 && q.t >= HAUNT.dash / 2 && q.on?.alive) {
        const c = q.on;
        _d.copy(q.b).sub(q.a).normalize();
        this.umbra.claw(c.pos, clamp(Math.sqrt(g.reachOf(c)) * 1.5, 3, 6.5) * this.near(c.pos), 1, rand(-1.1, 1.1), 0.3);
        this.umbra.embers(c.pos, _d, 6, 26);
        if (this.hush(0.05)) g.audio.clawed(c.pos.x, c.pos.z, false);
        this.hurt(c, HAUNT.hit, _d.clone(), q.purse);
        q.cuts--;
      }
      if (k >= 1) {
        q.t = -1;
        q.cool = HAUNT.beat - HAUNT.dash;
      }
      return;
    }
    q.cool -= dt;
    if (!q.on?.alive || q.cuts <= 0) {
      // it has won, or has done what it could
      // somebody new if there is anybody, or the same one again
      q.on = q.left > 0 ? g.ways.shades.foe(q.p, HAUNT.far, null, false, q.met) : null;
      if (!q.on) {
        if (this.giant && this.level('own') > 2) q.mode = 'melt';
        else q.fade -= dt * 2.2;
        return;
      }
      q.left--;
      q.met.set(q.on, (q.met.get(q.on) ?? 0) + 1);
      q.cuts = HAUNT.again;
      q.mode = 'fly';
    }
    const c = q.on,
      near = Math.sqrt(g.reachOf(c)) + 5;
    _a.copy(q.p).sub(c.pos);
    const D = _a.length();
    _a.divideScalar(Math.max(D, 0.1));
    if (D > near + 3) {
      // toward it, and round to where it cuts from
      q.p.addScaledVector(_a, -Math.min(D - near, Math.max(HAUNT.pace, D * 3) * dt));
      return;
    }
    q.mode = 'cut';
    if (q.cool > 0) return;
    q.t = 0;
    q.a.copy(q.p);
    q.v.copy(c.pos);
    q.b.copy(c.pos).addScaledVector(_a, -near);
    q.b.y = c.pos.y + rand(0, 4);
  }
  private stepGiant(o: Giant, dt: number) {
    const g = this.game;
    o.age += dt;
    o.grown = smooth(0, HAUNT.stands, o.age);
    if (o.t >= 0) {
      const was = o.t;
      o.t += dt;
      o.p.lerpVectors(o.a, o.b, smooth(0, 1, Math.min(1, o.t / 0.16)));
      if (was < 0.09 && o.t >= 0.09) this.smash(o);
      if (o.t >= 0.16) o.t = -1;
      return;
    }
    o.cool -= dt;
    if (o.blows <= 0) {
      if ((o.gone += dt * 1.8) >= 1) this.giant = null;
      return;
    }
    const aimed = g.lock?.alive && g.lock.kind !== 'gong' && g.lock.pos.distanceTo(o.p) < HAUNT.reach ? g.lock : null;
    if (aimed || !o.on?.alive) o.on = aimed ?? g.ways.shades.foe(o.p, HAUNT.reach, null, false, o.met);
    const c = o.on;
    if (!c) {
      if (o.cool < -2.5) o.blows = 0;
      return;
    }
    // it stands beside whoever is next, leaning over them, and the way to the crosshair stays open
    _d.copy(c.pos).sub(g.rig.eye).setY(0).normalize();
    _a.set(-_d.z, 0, _d.x);
    // at the edge of the picture always on the inner side, where it can be seen
    const off = _a.dot(g.rig.aim) / Math.max(0.1, Math.hypot(g.rig.aim.x, g.rig.aim.z));
    if (Math.abs(off) > 0.12) o.side = Math.sign(off);
    _a.multiplyScalar(o.side * (o.size * 0.75 + 6)).add(c.pos).addScaledVector(_d, 4);
    _a.y += o.size * 0.35;
    o.p.lerp(_a, 1 - Math.exp(-(o.age < 1 ? 13 : 9) * dt));
    if (o.cool > 0) return;
    o.t = 0;
    o.cool = HAUNT.gap - 0.16;
    o.blows--;
    o.a.copy(o.p);
    o.b.copy(c.pos).lerp(o.p, -0.45);
    o.b.y = o.p.y;
    o.side *= -1;
  }
  /** Three claws through all who stand there. */
  private smash(o: Giant) {
    const g = this.game,
      c = o.on;
    if (!c) return;
    const at = c.pos.clone();
    o.met.set(c, (o.met.get(c) ?? 0) + 1);
    o.on = null; // and then the next, unless the ship aims at this one
    this.umbra.claw(at, Math.max(HAUNT.wide * 0.85, at.distanceTo(g.rig.eye) * 0.12), 3, o.side * 0.7, 0.42);
    _d.copy(o.b).sub(o.a).normalize();
    this.umbra.embers(at, _d, 34, 60);
    g.audio.clawed(at.x, at.z, true);
    g.rig.shake(clamp(0.5 - at.distanceTo(g.skiff.pos) / 260, 0.12, 0.4));
    const d = _d.clone();
    for (const q of [...g.targets]) if (q === c || (q.kind !== 'part' && q.pos.distanceTo(at) - Math.sqrt(g.reachOf(q)) < HAUNT.wide)) this.hurt(q, HAUNT.blow, d, o.purse);
    for (const q of g.drones.orbs.items) if (q.life > 0 && !q.back && q.held === null && q.p.distanceTo(at) < HAUNT.wide) g.drones.fizz(q);
  }

  /* ---------- the bait ---------- */
  private lure(o: Bait, dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      lv = this.level('bait');
    if (o.shut > 0) {
      o.shut -= dt * 3;
      return;
    }
    if (o.b.life <= 0 || o.b.kind !== 'well') {
      // it has gone off, or was put out
      o.shut = 1;
      if (o.open >= 0) this.veil.hold(HAUNT.after);
      return;
    }
    o.p.copy(o.b.p);
    if (o.b.v.lengthSq() > 1) o.d.copy(o.b.v).normalize();
    this.veil.hold(0.2);
    // this is where they think the ship is
    s.mark.copy(o.p);
    s.markV.copy(o.b.v);
    if (o.open < 0) return;
    o.open += dt;
    // it turns on the spot, as somebody would who is surrounded
    o.d.applyAxisAngle(UP, dt * 4.4);
    this.umbra.embers(o.p, _d.copy(o.d).negate(), 1, 26);
    if (!playing) return;
    if (lv > 1 && (o.fireT -= dt) <= 0) {
      o.fireT = HAUNT.fireEvery;
      this.cross(o.p);
    }
    while (lv > 2 && o.out.length && o.sent < HAUNT.darts + o.n && o.open > HAUNT.out + o.sent * HAUNT.outGap) {
      const c = o.out[o.sent % o.out.length];
      o.sent++;
      if (!c.alive) continue;
      this.flying.push({ p: o.p.clone(), d: _d.copy(c.pos).sub(o.p).normalize().clone(), from: o.p.clone(), on: c, age: 0, own: rand(40), purse: this.purse });
      g.audio.dartsOut(o.p.x, o.p.z, o.sent);
    }
  }
  /** One of them shoots at the bait. The shot goes through it, and into somebody on the other side. */
  private cross(p: THREE.Vector3) {
    const g = this.game,
      near = g.targets.filter(c => c.alive && small(c) && c.pos.distanceTo(p) < HAUNT.fireFar);
    if (near.length < 2) return;
    const by = near[Math.floor(rand(near.length))];
    _d.copy(p).sub(by.pos).normalize();
    // whoever is most nearly behind it
    let to: Target | null = null,
      best = -2;
    for (const c of near) {
      const k = c === by ? -3 : _a.copy(c.pos).sub(by.pos).normalize().dot(_d) + rand(0.5);
      if (k > best) ((best = k), (to = c));
    }
    if (!to) return;
    const from = by.pos.clone();
    g.fx.flash(from.x, from.y, from.z, 3.4, 0.12, 2.6, 1, 0.3);
    if (this.hush(0.09)) g.audio.plasma(clamp(1 - from.distanceTo(g.skiff.pos) / 160, 0.2, 0.7), 0);
    this.strays.push({ from, to, at: from.clone(), t: 0, sec: from.distanceTo(to.pos) / HAUNT.firePace });
  }
  private strike(o: Dart, dt: number) {
    const g = this.game;
    o.age += dt;
    _d.copy(o.on.pos).sub(o.p);
    const D = _d.length(),
      step = HAUNT.dartPace * Math.min(1, 0.3 + o.age * 4) * dt;
    _d.divideScalar(Math.max(D, 0.1));
    o.d.lerp(_d, 1 - Math.exp(-14 * dt)).normalize();
    if (o.on.alive && D > step + Math.sqrt(g.reachOf(o.on)) * 0.5 && o.age < 2) {
      o.p.addScaledVector(_d, step);
      return true;
    }
    this.umbra.claw(o.p, 4.5 * this.near(o.p), 1, rand(-1, 1), 0.34);
    this.umbra.hole(o.p, 3.4, 0.4);
    this.umbra.embers(o.p, o.d, 16, 40);
    if (this.hush(0.05)) g.audio.clawed(o.p.x, o.p.z, false);
    this.hurt(o.on, HAUNT.dart, o.d.clone(), o.purse);
    return false;
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game;
    this.quiet -= dt;
    g.bay.ball = this.level('bait') ? 0.4 : 1;
    if (!this.on || g.skiff.dead) {
      if (this.torn.length || this.giant || this.baits.length || this.flying.length || this.strays.length) this.clear();
      return;
    }
    if (this.level('bait'))
      for (const b of g.bay.bombs.items)
        if (b.kind === 'well' && b.life > 0 && !this.baits.some(o => o.b === b && !o.shut))
          this.baits.push({ b, p: b.p.clone(), d: g.rig.aim.clone().normalize(), n: b.n, open: b.well > 0 ? 0 : -1, shut: 0, fireT: 0.1, out: [], sent: 0, purse: this.purse });
    this.drop(this.baits, o => (this.lure(o, dt, playing), o.shut >= 0 && (o.shut > 0 || o.b.life > 0)));
    this.drop(this.torn, q => (this.stepTorn(q, dt), q.fade > 0));
    if (this.giant && playing) this.stepGiant(this.giant, dt);
    this.drop(this.flying, o => this.strike(o, dt));
    this.drop(this.strays, o => {
      o.t += dt;
      o.at.lerpVectors(o.from, o.to.pos, Math.min(1, o.t / o.sec));
      if (o.t < o.sec) return true;
      if (o.to.alive) {
        g.fx.hit(o.at.x, o.at.y, o.at.z, 0, 0, 3.6, 1.5, 0.4);
        this.hurt(o.to, HAUNT.fire, _d.copy(o.to.pos).sub(o.from).normalize().clone(), this.purse);
      }
      return false;
    });
  }
  private drop<T>(l: T[], keep: (o: T) => boolean) {
    for (let i = l.length - 1; i >= 0; i--) if (!keep(l[i])) l.splice(i, 1);
  }
  /** Far off things are drawn larger than they are, or on a phone they would be specks. */
  private near(p: THREE.Vector3) {
    return clamp(p.distanceTo(this.game.rig.eye) / 42, 1, 2.4);
  }
  /** One picture, while the umbra is drawn. */
  draw() {
    const { umbra } = this,
      { eye } = this.game.rig;
    for (const q of this.torn) {
      const up = smooth(0, HAUNT.loose, q.age),
        S = HAUNT.tall * this.near(q.p) * (0.5 + 0.5 * up);
      _w.copy(UP);
      if (q.t >= 0 || q.mode === 'fly') {
        // on the move it is drawn out along its way
        _d.copy(q.t >= 0 ? q.b : (q.on?.pos ?? q.p)).sub(q.t >= 0 ? q.a : q.p).normalize();
        _w.multiplyScalar(0.55).add(_d).normalize();
        umbra.put(TEAR, _a.copy(q.p).addScaledVector(_d, -9), q.p, 1.3, 0.8 * q.fade, q.own);
      }
      if (q.mode === 'loose' && q.on) umbra.put(TEAR, q.on.pos, q.p, 1.5 * (1.2 - up), 1, q.own, 1.3);
      umbra.put(FIGURE, _a.copy(q.p).addScaledVector(_w, -S), _b.copy(q.p).addScaledVector(_w, S), S * 0.78, up * Math.max(0, q.fade), q.own, 0.95, 3, q.t >= 0 ? 0 : 1);
    }
    const o = this.giant;
    if (o) {
      const S = Math.max(o.size, o.p.distanceTo(eye) * 0.15) * (0.35 + 0.65 * o.grown),
        on = Math.max(0, o.grown * (1 - o.gone));
      _w.copy(UP);
      if (o.t >= 0) _w.addScaledVector(_d.copy(o.b).sub(o.a).normalize(), 0.75).normalize();
      // its arms go up before a blow and come down with it
      const arms = o.t >= 0 ? 1 - smooth(0.04, 0.14, o.t) : smooth(0.4, 0.08, o.cool);
      umbra.put(GIANT, _a.copy(o.p).addScaledVector(_w, -S), _b.copy(o.p).addScaledVector(_w, S), S * 1.45, on, 11, 1.1, arms, 1.4);
    }
    for (const q of this.baits) {
      const on = q.shut > 0 ? q.shut : 1,
        S = 1.35 * this.near(q.p) * (q.open < 0 ? 1 : 1 + 0.4 * smooth(0, 0.3, q.open));
      // it flies round the black ball in a tight bank, with its back to you, so that it can be told for the ship from anywhere
      _w.copy(eye).sub(q.p).normalize().addScaledVector(UP, 0.7);
      _a.copy(q.p);
      if (q.open >= 0) _a.addScaledVector(_b.crossVectors(q.d, UP).normalize(), -2.6 * S).addScaledVector(UP, 1.5);
      umbra.twin(_a, q.d, _w, S, on, 1.7, 4);
    }
    for (const q of this.flying) {
      umbra.twin(q.p, q.d, _w.copy(eye).sub(q.p).normalize().addScaledVector(UP, 0.7), 0.7 * this.near(q.p), Math.min(1, q.age * 9), 1.6, q.own);
      umbra.put(TEAR, _a.copy(q.p).addScaledVector(q.d, -Math.min(26, q.p.distanceTo(q.from))), q.p, 1.9, 0.9, q.own, 1.2);
    }
  }
  /** The enemies' own shots, going wide. */
  trails(r: Line) {
    for (const o of this.strays) {
      _d.copy(o.to.pos).sub(o.from).normalize();
      const L = Math.min(8 * this.near(o.at), o.at.distanceTo(o.from));
      for (const [wide, hot, solid] of [[1.3, 0, 0.6], [0.55, 1, 1]] as const) {
        r.start(2);
        for (let i = 0; i <= 4; i++) {
          const k = i / 4;
          r.to(o.at.x - _d.x * L * (1 - k), o.at.y - _d.y * L * (1 - k), o.at.z - _d.z * L * (1 - k), wide * (0.15 + 0.85 * k), 3.4, 1.3 + hot, 0.35 + hot * 0.7, hot, solid * k);
        }
        r.end();
      }
    }
  }
}
