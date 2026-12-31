/* SKYHENGE GUARDIANS / tracer.ts
   The Spark's boost as it is upgraded: two ways to go, each with three levels. The trail that burns and stops shots stays as it is (main.ts),
   and all of this is what comes on top.
     zigzag  1  every sharp turn in a boost sets off a burst of lightning at the corner
             2  and a bolt goes straight on, the way the ship was heading
             3  and the ship flashes ahead as lightning the way it is heading now, on four wings, through whoever is there, and bursts out of it again
     fuse    1  when a boost ends, lightning runs up the whole trail and bursts where the ship is
             2  and shoots on out of its nose at what it aims at, the harder the longer the trail
             3  and four wings snap open as it goes, and it forks into everybody ahead
   It is all drawn by levin.ts. */
import * as THREE from 'three';
import { TAU, clamp, rand } from './config';
import { big, wings } from './levin';
import type { Levin } from './levin';
import type { Line } from './kindling';
import type { GameManager } from './main';
import type { Target } from './types';

export interface Trace {
  readonly way: 'zigzag' | 'fuse';
  readonly level: 1 | 2 | 3;
}
export const TRACER = {
  // corners
  turn: 0.6, // radians that the ship has to turn...
  within: 0.3, // ...in this many seconds
  pace: 26, // metres a second it has to be doing, before and after
  rest: 0.45, // seconds from one corner to the next
  burst: 5,
  round: 17, // metres
  on: 6, // what the bolt that goes straight on does...
  far: 130, // ...and how far that is
  bend: 0.24, // radians it will bend, to somebody nearly in its way
  beside: 4, // metres to either side of it that it reaches
  flash: 26, // metres that the ship is carried
  speed: 290,
  through: 7,
  // the trail
  apart: 3.5, // metres from one point of it to the next
  lasts: 3.6, // seconds it stays good for
  least: 22, // metres of it that are worth lighting
  full: 120, // and those that make the most of it
  run: 0.2, // seconds the lightning takes, however long the trail
  near: 11, // metres to either side
  lit: [6, 12], // what it does to those, for the shortest trail and the longest
  out: [6, 18], // the same for the bolt out of the nose
  fan: 0.6, // radians to each side that it forks into...
  forks: 6, // ...this many more...
  share: 0.55, // ...for this much of it
  // big things take less, and a shackle next to nothing
  big: 0.5,
  part: 0.15,
} as const;
/** Seconds a stroke takes to get where it goes. */
const REACH = 0.05;

const _a = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _s = new THREE.Vector3();

export class Tracer {
  arm: Trace | null = null;
  private t = 0;
  /** Which way the ship was going, and when, for a third of a second back. */
  private readonly past: { t: number; d: THREE.Vector3 }[] = [];
  private restT = 0;
  /** Metres that a flash has left, the way it goes, and who it went through. */
  private left = 0;
  private readonly dir = new THREE.Vector3();
  private readonly met = new Set<Target>();
  /** Where the boost has been, oldest first. */
  private readonly path: { p: THREE.Vector3; t: number }[] = [];
  private was = false;
  /** Lightning on its way up the trail: how far it has got along its points, and how strong it is, 0 to 1. */
  private fuse: { path: THREE.Vector3[]; at: number; k: number; hit: Set<Target>; level: number } | null = null;
  /** The wings, and how much of their time is left, 1 to 0. How bright they are is worked out from that. */
  private readonly wings = wings();
  private spread = 0;

  constructor(
    private readonly game: GameManager,
    private readonly levin: Levin,
  ) {}
  fit(arm: Trace | null) {
    this.arm = arm;
    this.clear();
  }
  /** How this ship boosts now, or null for the plain way. The tutorial is flown plain. */
  get on(): Trace | null {
    const g = this.game;
    return this.arm && !g.below && g.skiff.st.drive === 'wake' ? this.arm : null;
  }
  clear() {
    this.past.length = this.path.length = this.left = this.spread = this.restT = 0;
    this.was = false;
    this.fuse = null;
  }
  private hurt(c: Target, dmg: number, d: THREE.Vector3) {
    const { x, y, z } = c.pos,
      g = this.game;
    g.shotDir.copy(d);
    g.smite(c, x, y, z, -d.x, -d.z, dmg * (c.kind === 'part' ? TRACER.part : big(c) ? TRACER.big : 1));
  }
  /** The same once lightning has got to it, or it would burst before anything is seen to touch it. */
  private then(c: Target, dmg: number, d: THREE.Vector3, sec = REACH) {
    const on = d.clone();
    this.game.bay.later(sec, () => {
      if (!c.alive) return;
      this.levin.shower(c.pos, 8, 20);
      this.hurt(c, dmg, on);
    });
  }
  /** Everybody within `r` of the line from `a` to `b` who is not in `but`. */
  private along(a: THREE.Vector3, b: THREE.Vector3, r: number, but: Set<Target>) {
    _d.copy(b).sub(a);
    const L = Math.max(_d.length(), 0.01);
    _d.divideScalar(L);
    return this.game.targets.filter(c => this.levin.open(c) && !but.has(c) && _a.copy(a).addScaledVector(_d, clamp(_s.copy(c.pos).sub(a).dot(_d), 0, L)).distanceTo(c.pos) - this.levin.reach(c) < r);
  }

  /* ---------- corners ---------- */
  /** A star of lightning that stands there, flat on to the lens. */
  private star(at: THREE.Vector3, arms: number, far: number) {
    _s.copy(at).sub(this.game.rig.eye).normalize();
    _u.set(-_s.z, 0, _s.x).normalize();
    _w.crossVectors(_u, _s);
    const from = rand(TAU);
    for (let i = 0; i < arms; i++) {
      const a = from + (i / arms) * TAU,
        R = far * rand(0.5, 0.95);
      this.levin.strike({ from: at, to: at.clone().addScaledVector(_u, Math.cos(a) * R).addScaledVector(_w, Math.sin(a) * R).addScaledVector(_s, rand(0, 8)), wide: 0.75, glow: 0.55, life: rand(0.4, 0.62), stray: 0.14, forks: 2, run: 0.05, point: true });
    }
  }
  private corner(old: THREE.Vector3, level: number) {
    const g = this.game,
      p = g.skiff.pos.clone(),
      at = p.clone().addScaledVector(old, g.world.span(p, old, 11) - 1), // a little further on, or the ship and its own trail would hide it
      hit = new Set<Target>();
    this.restT = TRACER.rest;
    this.star(at, 8 + level, TRACER.round);
    this.levin.shower(at, 18, 30);
    g.fx.flash(at.x, at.y, at.z, 3, 0.1, 1, 2.8, 0.7);
    g.audio.cornered(level);
    for (const c of g.targets.filter(c => this.levin.open(c) && c.pos.distanceTo(p) - this.levin.reach(c) < TRACER.round)) {
      hit.add(c);
      this.levin.strike({ from: at, to: c.pos, wide: 0.6, life: 0.4, stray: 0.1, forks: 2, run: 0.04 });
      this.then(c, TRACER.burst, _s.copy(c.pos).sub(p).normalize());
    }
    if (level > 1) this.straight(p, old, hit);
    if (level < 3 || g.world.dunes?.gorge.racing) return;
    // the way it is steered, which it has only half turned to yet
    const now = this.dir.copy(g.skiff.heading(g.inp));
    this.left = Math.max(0, g.world.span(p, now, TRACER.flash + 8) - 8) * (g.bay.salvo.calm ? 0.5 : 1);
    this.met.clear();
    if (this.left > 4) {
      const to = p.clone().addScaledVector(now, this.left + 14);
      this.levin.strike({ from: p, to, wide: 0.7, glow: 0.6, life: 0.4, stray: 0.05, forks: 3, run: 0.05, point: true });
      g.rig.punch(5);
      this.spread = 1;
    }
  }
  /** What goes on the way the ship was heading. */
  private straight(p: THREE.Vector3, old: THREE.Vector3, hit: Set<Target>) {
    const g = this.game,
      d = old.clone();
    let least: number = TRACER.bend;
    for (const c of g.targets) {
      if (!this.levin.open(c) || hit.has(c)) continue;
      const D = _s.copy(c.pos).sub(p).length(),
        a = Math.acos(clamp(_s.dot(old) / Math.max(D, 1), -1, 1));
      if (D < TRACER.far && a < least && g.world.sight(p, c.pos)) ((least = a), d.copy(_s).normalize());
    }
    const L = g.world.span(p, d, TRACER.far),
      to = p.clone().addScaledVector(d, L);
    this.levin.strike({ from: p.clone().addScaledVector(d, 3), to, wide: 0.95, life: 0.5, stray: 0.05, forks: 4, run: REACH, point: true });
    for (const c of this.along(p, to, TRACER.beside, hit)) {
      this.then(c, TRACER.on, d);
    }
  }
  /** In the game's own fixed steps, after the ship's: a flash carries it. */
  carry(dt: number) {
    if (this.left <= 0) return;
    const g = this.game,
      s = g.skiff,
      step = Math.min(this.left, TRACER.speed * dt);
    if (s.dead || this.on?.way !== 'zigzag') return void (this.left = 0);
    const from = s.pos.clone();
    s.pos.addScaledVector(this.dir, step);
    s.safe = Math.max(s.safe, 0.25);
    this.left -= step;
    // and it comes out of it in a burst like the one it went in by
    if (this.left <= 0) this.star(s.pos.clone().addScaledVector(g.rig.sight(), 9), 7, TRACER.round * 0.8);
    for (const c of this.along(from, s.pos, 5, this.met)) {
      this.met.add(c);
      // it goes up once the ship is out on the other side, or that would be all there is to see
      this.levin.burst(c.pos, 4, 8);
      this.then(c, TRACER.through, this.dir, 0.16);
    }
  }
  private zigzag(level: number) {
    const s = this.game.skiff,
      v = s.vel.length();
    if (!s.boosting || s.dead || v < TRACER.pace || this.left > 0) {
      this.past.length = 0;
      return;
    }
    const now = s.vel.clone().divideScalar(v);
    this.past.push({ t: this.t, d: now });
    while (this.t - this.past[0].t > TRACER.within) this.past.shift();
    if (this.restT > 0) return;
    const old = this.past[0].d;
    if (Math.acos(clamp(old.dot(now), -1, 1)) < TRACER.turn) return;
    this.corner(old.clone(), level);
    this.past.length = 0;
  }

  /* ---------- the trail ---------- */
  private trail(level: number) {
    const g = this.game,
      s = g.skiff,
      { path } = this;
    while (path.length && this.t - path[0].t > TRACER.lasts) path.shift();
    if (s.boosting && !s.dead) {
      const last = path.at(-1);
      if (last && last.p.distanceTo(s.pos) > 60) path.length = 0; // it was carried somewhere else
      if (!last || last.p.distanceTo(s.pos) > TRACER.apart) path.push({ p: s.pos.clone(), t: this.t });
    } else if (this.was && !s.dead) this.light(level);
    this.was = s.boosting;
  }
  private light(level: number) {
    const all = this.path.map(q => q.p),
      long = (all.length - 1) * TRACER.apart;
    this.path.length = 0;
    if (long < TRACER.least) return;
    this.fuse = { path: all, at: 0, k: clamp((long - TRACER.least) / (TRACER.full - TRACER.least), 0, 1), hit: new Set(), level };
    this.game.audio.fuseLit(this.fuse.k);
  }
  private burn(dt: number) {
    const o = this.fuse!,
      g = this.game,
      s = g.skiff,
      end = o.path.length - 1,
      from = o.at;
    o.at = Math.min(end, o.at + (end * dt) / TRACER.run);
    const [i, j] = [Math.floor(from), Math.floor(o.at)];
    if (j > i || o.at >= end) {
      const a = o.path[i],
        b = o.at >= end ? s.pos : o.path[j];
      this.levin.strike({ from: a, to: b, wide: 0.6 + o.k * 0.3, glow: 0.6, life: 0.4, stray: 0.05, forks: 1 });
      for (const c of this.along(a, b, TRACER.near, o.hit)) {
        o.hit.add(c);
        this.levin.strike({ from: a.clone().lerp(b, 0.5), to: c.pos, wide: 0.5, life: 0.32, stray: 0.12, forks: 2, run: 0.03 });
        this.levin.shower(c.pos, 8, 18);
        this.hurt(c, TRACER.lit[0] + (TRACER.lit[1] - TRACER.lit[0]) * o.k, _s.copy(c.pos).sub(a).normalize().clone());
      }
      for (const q of g.drones.orbs.items) if (q.life > 0 && !q.back && q.held === null && (q.p.distanceTo(a) < TRACER.near || q.p.distanceTo(b) < TRACER.near)) g.drones.fizz(q);
    }
    if (o.at < end) return;
    this.fuse = null;
    this.levin.burst(s.pos, 6, 9, 0.2, 0.3);
    g.audio.fuseBlown(o.k, o.level);
    g.rig.shake(0.1 + o.k * 0.12);
    if (o.level > 1) this.nose(o.k, o.level);
  }
  /** Out of the front of the ship. */
  private nose(k: number, level: number) {
    const g = this.game,
      s = g.skiff,
      dmg = TRACER.out[0] + (TRACER.out[1] - TRACER.out[0]) * k,
      look = g.rig.sight().clone(),
      p = s.pos.clone().addScaledVector(look, 9),
      lock = g.lock?.alive && g.lock.kind !== 'seal' && g.lock.pos.distanceTo(p) < 150 ? g.lock : null,
      d = lock ? lock.pos.clone().sub(p).normalize() : look,
      to = p.clone().addScaledVector(d, lock ? lock.pos.distanceTo(p) + 12 : g.world.span(p, d, 140)),
      hit = new Set<Target>();
    this.levin.strike({ from: p, to, wide: 0.5 + k * 0.35, glow: 0.4, life: 0.42, stray: 0.04, forks: 4, run: REACH, point: true });
    g.rig.punch(3 + k * 3);
    if (lock) {
      hit.add(lock);
      this.levin.burst(lock.pos, 4, 9);
      this.then(lock, dmg, d);
    }
    for (const c of this.along(p, to, TRACER.beside, hit)) {
      hit.add(c);
      this.then(c, dmg, d);
    }
    if (level < 3) return;
    this.spread = 1;
    const ahead = g.targets.filter(c => this.levin.open(c) && !hit.has(c) && c.pos.distanceTo(p) < 120 && Math.acos(clamp(_s.copy(c.pos).sub(p).normalize().dot(look), -1, 1)) < TRACER.fan && g.world.sight(p, c.pos));
    ahead.sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p));
    for (const c of ahead.slice(0, TRACER.forks)) {
      this.levin.strike({ from: p, to: c.pos, wide: 0.34 + k * 0.16, glow: 0.25, life: 0.38, stray: 0.09, forks: 2, run: REACH });
      this.then(c, dmg * TRACER.share, _s.copy(c.pos).sub(p).normalize());
    }
    // the rest of it goes on into the air
    for (let i = ahead.length; i < 4; i++) {
      _a.set(-look.z, 0, look.x).multiplyScalar((i % 2 ? 1 : -1) * rand(0.25, 0.55)).add(look).normalize();
      this.levin.strike({ from: p, to: p.clone().addScaledVector(_a, rand(40, 65)), wide: 0.3, glow: 0.3, life: 0.3, stray: 0.09, forks: 2, run: REACH, point: true });
    }
  }

  /* ---------- every frame ---------- */
  update(dt: number) {
    this.t += dt;
    this.restT -= dt;
    const { on } = this;
    if (on?.way === 'zigzag') this.zigzag(on.level);
    else if (on) this.trail(on.level);
    if (this.fuse) this.burn(dt);
    this.spread = Math.max(0, this.spread - dt / 0.8);
  }
  fly() {
    if (this.spread > 0) this.levin.wear(this.wings, Math.min(1, this.spread * 1.6));
  }
  /** The trail as something that can be lit: one thin live thread. */
  trails(r: Line) {
    const { path } = this;
    if (path.length < 3) return;
    r.start(1.6);
    const n = path.length;
    path.forEach(({ p, t }, i) => {
      const old = clamp((this.t - t) / TRACER.lasts, 0, 1),
        jag = this.game.bay.salvo.calm ? 0 : 0.35;
      r.to(p.x + rand(-jag, jag), p.y + rand(-jag, jag), p.z + rand(-jag, jag), 0.16, 0.5, 2.3, 0.45, 1, (1 - old) * 0.8 * clamp((n - i) / 4, 0, 1));
    });
    r.end();
  }
}
