/* SKYHENGE GUARDIANS / prowl.ts
   The Shadow's boost as it is upgraded in the forge. Two paths, one in use at a time, each level with all of the one before. That nothing can
   touch the ship while it boosts is in every Shadow (entities.ts), and all of this comes on top.
     silent  1  the ship is out of sight for as long as it boosts and a moment longer
             2  everyone ahead gets a thin cut meanwhile, one after the other, and the cuts burst open as the boost ends
             3  and each of them tears on across the sky, through everyone near it
     pack    1  the ship's own shadow races ahead of it and strikes whoever is in the way
             2  whoever that beats gets up as a shadow and runs along
             3  the one in front is a manta with wide wings, and as the boost ends they all charge into what the ship aims at
   Whatever a boost does is ahead of the ship: what lies behind it is never in the picture. umbra.ts draws it, ways.ts owns one of these. */
import * as THREE from 'three';
import { clamp, rand, smooth } from './config';
import { boss } from './gloom';
import { FIGURE, MANTA, SLIT, TEAR } from './umbra';
import type { GameManager } from './main';
import type { Umbra } from './umbra';
import type { Level } from './upgrades';
import type { Target } from './types';
import type { Veil } from './veil';

/** Which path is in use, and how far. */
export interface Stalk {
  readonly way: 'silent' | 'pack';
  readonly level: Level;
}
export const PROWL = {
  // out of sight
  stay: 1.5, // seconds after the boost
  // cuts
  first: 0.1, // seconds into the boost, and from one cut to the next
  every: 0.09,
  most: 5,
  far: 135,
  fan: 0.5, // radians round the crosshair
  after: 0.07, // seconds after the boost that the first one bursts, and between one and the next
  apart: 0.035,
  burst: 11,
  across: 7, // metres to either side of a tear that it reaches...
  torn: 8, // ...and what those there get
  // the pack
  out: 34, // metres ahead of the ship that the first one runs
  reach: 105, // how far ahead of the ship they go for somebody, and how far to the side
  wide: 26,
  pace: 230,
  gap: 0.14, // seconds from one blow to the next
  hit: 8,
  hitToo: 5, // the others'
  others: 6,
  up: 0.3, // seconds one takes to get up
  on: 0.75, // seconds they run on after the boost
  // the charge
  least: 0.25, // seconds of boost it takes
  rush: 290,
  round: 14,
  blow: 22, // the manta's, and what each of the others adds
  more: 8,
  // the most that all of one boost does to a boss, and to a shackle, which is well short of breaking one
  boss: 0.5,
  core: 26,
  part: 6,
  again: 2.5, // seconds before a new boost counts as one
} as const;
interface Cut {
  readonly c: Target;
  readonly slant: number;
  t: number;
}
interface Runner {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  readonly own: number;
  readonly first: boolean;
  age: number;
  cool: number;
  /** Whom it goes for, and how long it has been drawn out along its way. */
  on: Target | null;
  fast: number;
  readonly met: Map<Target, number>;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _r = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);

export class Prowl {
  private arm: Stalk | null = null;
  readonly cuts: Cut[] = [];
  readonly pack: Runner[] = [];
  private was = false;
  /** Seconds into this boost, or since the last one, and to the next cut. */
  private t = 0;
  private cutT = 0;
  /** Seconds the pack goes on for, or below 0 while the ship boosts, and where it is charging. */
  private left = -1;
  private charge: { on: Target | null; at: THREE.Vector3; t: number; hit: boolean } | null = null;
  private purse = { core: 0, part: 0, t: 99 };
  private quiet = 0;

  constructor(
    private readonly game: GameManager,
    private readonly umbra: Umbra,
    private readonly veil: Veil,
  ) {}
  fit(arm: Stalk | null) {
    if (arm?.way !== this.arm?.way || arm?.level !== this.arm?.level) this.clear();
    this.arm = arm;
  }
  get on() {
    const g = this.game;
    return g.below || g.skiff.st.drive !== 'phase' ? null : this.arm;
  }
  private level(way: Stalk['way']) {
    return this.on?.way === way ? this.on.level : 0;
  }
  clear() {
    this.cuts.length = this.pack.length = this.t = 0;
    this.was = false;
    this.charge = null;
    this.purse = { core: 0, part: 0, t: 99 };
  }
  private open(c: Target) {
    return c.alive && c.kind !== 'gong' && c.kind !== 'fox' && c.kind !== 'seal' && !('turned' in c && c.turned > 0);
  }
  /** Hurts one, along `d`. A boss gets only so much from one boost. */
  private hurt(c: Target, dmg: number, d: THREE.Vector3) {
    const g = this.game,
      { purse } = this,
      { x, y, z } = c.pos;
    if (!this.open(c)) return;
    if (boss(c)) {
      const kind = c.kind === 'part' ? 'part' : 'core';
      dmg = Math.min(dmg * PROWL.boss, PROWL[kind] - purse[kind]);
      if (dmg <= 0) return;
      purse[kind] += dmg;
    }
    g.shotDir.copy(d);
    g.smite(c, x, y, z, -d.x, -d.z, dmg);
  }
  private hush(gap: number) {
    if (this.quiet > 0) return false;
    this.quiet = gap;
    return true;
  }
  /** Far off things are drawn larger than they are, or on a phone they would be specks. */
  private near(p: THREE.Vector3) {
    return clamp(p.distanceTo(this.game.rig.eye) / 42, 1, 2.4);
  }

  /* ---------- out of sight ---------- */
  /** The next one ahead that has no cut yet, the nearest to the crosshair and to the ship first. */
  private next() {
    const g = this.game,
      { pos } = g.skiff,
      { aim } = g.rig;
    let best: Target | null = null,
      least = 1e9;
    for (const c of g.targets) {
      if (!this.open(c) || this.cuts.some(q => q.c === c)) continue;
      const D = _a.copy(c.pos).sub(pos).length();
      if (D > PROWL.far || D < 3) continue;
      const off = Math.acos(clamp(_a.dot(aim) / D, -1, 1));
      if (off > PROWL.fan) continue;
      const q = D * (1 + off * 1.5);
      if (q < least && g.world.sight(pos, c.pos)) ((least = q), (best = c));
    }
    return best;
  }
  private cut(dt: number) {
    if ((this.cutT -= dt) > 0 || this.cuts.length >= PROWL.most) return;
    const c = this.next();
    if (!c) return;
    this.cutT = PROWL.every;
    this.cuts.push({ c, slant: (this.cuts.length % 2 ? -1 : 1) * rand(0.35, 1.15), t: 0 });
    this.umbra.embers(c.pos, UP, 4, 14);
    this.game.audio.nicked(c.pos.x, c.pos.z, this.cuts.length);
  }
  /** The boost is over, and all of them go. */
  private burst() {
    const g = this.game,
      wide = this.level('silent') > 2,
      all = this.cuts.splice(0).filter(q => q.c.alive);
    if (!all.length) return;
    g.audio.parts(all.length, wide);
    g.rig.punch(wide ? 6 : 3);
    const own = new Set(all.map(q => q.c));
    all.forEach((q, i) =>
      g.bay.later(PROWL.after + i * PROWL.apart, () => {
        if (q.c.alive) this.split(q, wide, own);
      }),
    );
  }
  private split({ c, slant }: Cut, wide: boolean, own: Set<Target>) {
    const g = this.game,
      p = c.pos.clone(),
      { eye } = g.rig,
      R = Math.sqrt(g.reachOf(c));
    _d.copy(p).sub(eye).normalize();
    _r.crossVectors(_d, UP).normalize();
    _u.crossVectors(_r, _d);
    const along = new THREE.Vector3().addScaledVector(_r, Math.sin(slant)).addScaledVector(_u, Math.cos(slant));
    this.umbra.claw(p, clamp(R * 1.7, 3.5, 8) * this.near(p), 1, slant, 0.42);
    this.umbra.hole(p, clamp(R * 1.1, 2.4, 5) * this.near(p) * 0.8, 0.42);
    this.umbra.embers(p, along, 18, 42);
    g.rig.shake(0.08);
    if (wide) {
      // it goes on along the cut to both sides, right across the picture
      const L = clamp(p.distanceTo(eye) * 0.75, 26, 85),
        a = p.clone().addScaledVector(along, -L),
        b = p.clone().addScaledVector(along, L);
      this.umbra.open(TEAR, p, a, 1.2, 0.5, { rise: 0.06, hold: 0.25 });
      this.umbra.open(TEAR, p, b, 1.2, 0.5, { rise: 0.06, hold: 0.25 });
      for (const o of [...g.targets]) {
        if (own.has(o) || !this.open(o)) continue;
        const k = clamp(_a.copy(o.pos).sub(p).dot(along), -L, L);
        if (_b.copy(p).addScaledVector(along, k).distanceTo(o.pos) - Math.sqrt(g.reachOf(o)) > PROWL.across || !g.world.sight(p, o.pos)) continue;
        own.add(o); // no more than one of them each
        this.umbra.claw(o.pos, 3.4 * this.near(o.pos), 1, slant, 0.36);
        this.umbra.embers(o.pos, along, 8, 30);
        this.hurt(o, PROWL.torn, along);
      }
      for (const q of g.drones.orbs.items) if (q.life > 0 && !q.back && q.held === null && _b.copy(p).addScaledVector(along, clamp(_a.copy(q.p).sub(p).dot(along), -L, L)).distanceTo(q.p) < PROWL.across) g.drones.fizz(q);
    }
    this.hurt(c, PROWL.burst, along);
  }

  /* ---------- the pack ---------- */
  private runner(p: THREE.Vector3, first: boolean): Runner {
    return { p, d: this.game.rig.aim.clone().normalize(), own: rand(40), first, age: 0, cool: first ? 0.12 : PROWL.up, on: null, fast: 0, met: new Map() };
  }
  /** Where each runs when there is nobody to go for: the first ahead of the ship, the rest to both sides, and nobody over the crosshair. */
  private post(q: Runner, rank: number) {
    const g = this.game,
      s = g.skiff,
      room = clamp(g.camera.aspect, 0.5, 1.6),
      { aim } = g.rig;
    _r.set(-aim.z, 0, aim.x).normalize();
    if (q.first) return _b.copy(s.pos).addScaledVector(aim, PROWL.out).addScaledVector(_r, Math.sin(q.age * 2.7) * 3 * room).addScaledVector(UP, -3.4 + Math.sin(q.age * 3.9) * 0.6);
    const side = rank % 2 ? 1 : -1,
      row = rank >> 1;
    _b.copy(s.pos).addScaledVector(aim, 22 - row * 3).addScaledVector(_r, side * (6 + room * 9 + row * (1 + room * 3)));
    _b.y += -0.5 + row * 2.6 + Math.abs(Math.sin(q.age * 6 + q.own)) * 0.9; // it bounds along
    return _b;
  }
  /** Somebody in the way, whom it has been to the fewest times and the others are not at. */
  private prey(q: Runner) {
    const g = this.game,
      { pos } = g.skiff,
      { aim } = g.rig;
    let best: Target | null = null,
      least = 1e9;
    for (const c of g.targets) {
      if (!this.open(c)) continue;
      const on = _a.copy(c.pos).sub(pos).dot(aim);
      if (on < 4 || on > PROWL.reach || _a.addScaledVector(aim, -on).length() - Math.sqrt(g.reachOf(c)) > PROWL.wide * (0.35 + (0.65 * on) / PROWL.reach)) continue;
      const w = on + (q.met.get(c) ?? 0) * 150 + (this.pack.some(o => o !== q && o.on === c) ? 60 : 0) + (boss(c) || c.kind === 'crystal' || c.kind === 'node' ? 40 : 0);
      if (w < least && g.world.sight(pos, c.pos)) ((least = w), (best = c));
    }
    return best;
  }
  private run(q: Runner, rank: number, dt: number) {
    const g = this.game,
      s = g.skiff;
    q.age += dt;
    q.cool -= dt;
    if (this.charge) return this.rush(q, dt);
    if (!q.on?.alive) q.on = null;
    if (!q.on && q.cool <= 0) q.on = this.prey(q);
    if (q.on) {
      const c = q.on,
        R = Math.sqrt(g.reachOf(c));
      _d.copy(c.pos).sub(q.p);
      const D = _d.length(),
        step = PROWL.pace * Math.min(1, 0.4 + q.fast * 5) * dt;
      _d.divideScalar(Math.max(D, 0.1));
      q.d.lerp(_d, 1 - Math.exp(-16 * dt)).normalize();
      q.fast += dt;
      q.p.addScaledVector(_d, Math.min(step, D)).addScaledVector(s.vel, dt * 0.5);
      if (D <= step + R * 0.6 + 1.5) this.blow(q, c);
      return;
    }
    q.fast = 0;
    if (this.left >= 0) q.p.addScaledVector(q.d.lerp(g.rig.aim, 0.1).normalize(), 120 * dt); // the boost is over, and they run on
    else {
      this.post(q, rank);
      _a.copy(_b).sub(q.p);
      q.p.addScaledVector(s.vel, dt).lerp(_b, 1 - Math.exp(-(q.first ? 7 : 8) * dt));
      q.d.lerp(_d.copy(g.rig.aim).addScaledVector(_a, 0.02), 1 - Math.exp(-8 * dt)).normalize();
    }
  }
  private blow(q: Runner, c: Target) {
    const g = this.game,
      lv = this.level('pack'),
      p = c.pos.clone(),
      d = q.d.clone(),
      big = q.first && lv > 2;
    q.met.set(c, (q.met.get(c) ?? 0) + 1);
    q.on = null;
    q.cool = PROWL.gap;
    this.umbra.claw(p, clamp(Math.sqrt(g.reachOf(c)) * 1.6, 3, 6.5) * this.near(p) * (big ? 1.35 : 1), big ? 2 : 1, rand(-1, 1), 0.34);
    this.umbra.embers(p, d, q.first ? 16 : 7, 40);
    if (this.hush(0.05)) g.audio.clawed(p.x, p.z, big);
    this.hurt(c, q.first ? PROWL.hit : PROWL.hitToo, d);
    if (!c.alive) this.join(p);
  }
  /** Whoever they beat gets up and runs along. */
  private join(p: THREE.Vector3) {
    if (this.level('pack') < 2 || this.pack.length > PROWL.others) return;
    this.pack.push(this.runner(p.clone(), false));
    this.umbra.hole(p, 3, 0.45);
    if (this.hush(0.08)) this.game.audio.shadeUp(p.x, p.z);
  }
  /** The boost is over, and with the wide wings they all go for one place. */
  private loose() {
    const g = this.game,
      s = g.skiff;
    this.left = PROWL.on;
    if (this.level('pack') < 3 || this.t < PROWL.least) return;
    const c = g.lock?.alive && this.open(g.lock) && g.lock.pos.distanceTo(s.pos) < 170 ? g.lock : null,
      { aim } = g.rig;
    this.charge = { on: c, at: c ? c.pos.clone() : s.pos.clone().addScaledVector(aim, Math.max(20, g.world.span(s.pos, aim, 95))), t: 0, hit: false };
    g.audio.charges(this.pack.length);
    g.rig.punch(5);
  }
  private rush(q: Runner, dt: number) {
    const o = this.charge!,
      to = o.on?.alive ? o.at.copy(o.on.pos) : o.at;
    _d.copy(to).sub(q.p);
    const D = _d.length(),
      step = PROWL.rush * Math.min(1, 0.45 + o.t * 5) * dt;
    _d.divideScalar(Math.max(D, 0.1));
    q.d.lerp(_d, 1 - Math.exp(-18 * dt)).normalize();
    q.fast += dt;
    if (D > step + 2) return void q.p.addScaledVector(_d, step);
    // it is there
    q.p.copy(to);
    q.age = -1;
    this.crash(q, to.clone());
  }
  private crash(q: Runner, p: THREE.Vector3) {
    const g = this.game,
      o = this.charge!,
      big = q.first,
      d = q.d.clone(),
      N = this.near(p);
    this.umbra.claw(p, (big ? 9 : 4.5) * N, big ? 3 : 1, big ? 0.6 : rand(-1.2, 1.2), big ? 0.5 : 0.36);
    this.umbra.embers(p, d, big ? 40 : 10, 60);
    g.audio.clawed(p.x, p.z, big);
    if (big) {
      this.umbra.hole(p, 4.4 * N, 0.42, 1.2);
      g.rig.shake(clamp(0.5 - p.distanceTo(g.skiff.pos) / 300, 0.12, 0.4));
      for (const c of [...g.targets]) if (c === o.on || (c.kind !== 'part' && c.pos.distanceTo(p) - Math.sqrt(g.reachOf(c)) < PROWL.round)) this.hurt(c, PROWL.blow, d);
      for (const b of g.drones.orbs.items) if (b.life > 0 && !b.back && b.held === null && b.p.distanceTo(p) < PROWL.round) g.drones.fizz(b);
    } else {
      const c = o.on?.alive ? o.on : g.ways.shades.foe(p, PROWL.round);
      if (c) this.hurt(c, PROWL.more, d);
    }
  }

  /* ---------- every frame ---------- */
  private begin() {
    const g = this.game,
      s = g.skiff,
      { aim } = g.rig;
    this.t = 0;
    if (this.purse.t > PROWL.again) this.purse = { core: 0, part: 0, t: 0 };
    if (this.level('silent')) {
      this.cutT = PROWL.first;
      // the air opens ahead of it, and it slips through
      _a.copy(s.pos).addScaledVector(aim, 30);
      this.umbra.open(SLIT, _b.copy(_a).addScaledVector(UP, -8), _a.addScaledVector(UP, 8), 2.4, 0.45, { rise: 0.08, hold: 0.3, v: _d.copy(s.vel).multiplyScalar(0.6) });
      g.audio.slips();
    }
    if (this.level('pack')) {
      this.charge = null;
      this.left = -1;
      // it leaps out of the ship. Those still running from the last one fall in again
      const old = this.pack.find(q => q.first);
      if (!old) {
        const p = s.pos.clone().addScaledVector(aim, 6);
        this.pack.unshift(this.runner(p, true));
        this.umbra.embers(p, aim, 16, 40);
      }
      g.audio.runsOut(this.level('pack') > 2);
    }
  }
  update(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    this.quiet -= dt;
    this.purse.t += dt;
    if (!this.on || s.dead) {
      if (this.was || this.pack.length || this.cuts.length) this.clear();
      return;
    }
    if (!playing) return;
    const go = s.boosting;
    if (go && !this.was) this.begin();
    this.t += dt;
    if (this.level('silent')) {
      if (go) {
        this.veil.hold(PROWL.stay);
        if (this.level('silent') > 1) this.cut(dt);
      } else if (this.was) this.burst();
      for (const q of this.cuts) q.t += dt;
    } else {
      if (!go && this.was) this.loose();
      if (this.charge) this.charge.t += dt;
      this.pack.forEach((q, i) => this.run(q, i - 1, dt));
      if (this.left >= 0) this.left -= dt;
      const over = !go && this.left < 0;
      for (let i = this.pack.length - 1; i >= 0; i--) if (this.pack[i].age < 0 || over) this.pack.splice(i, 1);
      if (!this.pack.length) this.charge = null;
    }
    this.was = go;
  }
  /** One picture, while the umbra is drawn. */
  draw() {
    const { umbra } = this,
      { eye } = this.game.rig;
    for (const { c, slant, t } of this.cuts) {
      if (!c.alive) continue;
      // hair-thin, and as long as whoever wears it is wide, and more
      const L = clamp(Math.sqrt(this.game.reachOf(c)) * 2, 4.4, 8) * this.near(c.pos) * smooth(0, 0.07, t);
      _d.copy(c.pos).sub(eye).normalize();
      _r.crossVectors(_d, UP).normalize();
      _u.crossVectors(_r, _d);
      _w.copy(_r).multiplyScalar(Math.sin(slant)).addScaledVector(_u, Math.cos(slant));
      _b.copy(c.pos).addScaledVector(_d, -2.5);
      umbra.put(SLIT, _a.copy(_b).addScaledVector(_w, -L), _b.addScaledVector(_w, L), 0.6 * this.near(c.pos), 1, slant * 9, 2.2 + 2 * Math.exp(-t * 12));
    }
    const lv = this.level('pack');
    for (const q of this.pack) {
      const on = smooth(0, q.first ? 0.16 : PROWL.up, q.age) * (this.left >= 0 && !this.charge ? smooth(0, 0.35, this.left) : 1),
        N = this.near(q.p);
      _d.copy(q.p).sub(eye).normalize();
      _w.copy(UP).addScaledVector(q.d, 0.5).normalize();
      if (q.fast > 0) umbra.put(TEAR, _a.copy(q.p).addScaledVector(q.d, -Math.min(q.first ? 20 : 12, q.fast * 120)), q.p, q.first ? 1.8 : 1.2, 0.85 * on, q.own);
      if (q.first && lv > 2) {
        // leaning into the way it goes, with its back to the ship behind it
        _r.crossVectors(_d, UP).normalize();
        _w.copy(UP).addScaledVector(_r, clamp(q.d.dot(_r) * 1.3, -0.8, 0.8)).normalize();
        const S = 6.6 * N * (0.45 + 0.55 * smooth(0, 0.3, q.age));
        umbra.put(MANTA, _a.copy(q.p).addScaledVector(_w, -S * 0.72), _b.copy(q.p).addScaledVector(_w, S * 0.72), S * 1.25, on, q.own, 1.25, 1, 0);
      } else if (q.first) umbra.twin(q.p, q.d, _w.copy(_d).negate().addScaledVector(UP, 0.8), 1.7 * N, on, 2.1, q.own);
      else {
        const S = 3.4 * N;
        umbra.put(FIGURE, _a.copy(q.p).addScaledVector(_w, -S), _b.copy(q.p).addScaledVector(_w, S), S * 0.78, on, q.own, 1.6, 3, 0);
      }
    }
  }
}
