/* SKYHENGE GUARDIANS / scoops.ts
   The Halo's gun as it is upgraded in the forge. Two paths, one in use at a time, each level with all of the one before:
     scoop    1  a pair of rings carries off whoever it hits, and smashes them into what stops it or hurls them on when it gives out
              2  it grows with each one it has, and draws in whoever is near its way
              3  a storm rolls inside it. Where it ends, or meets what it can't carry, that bursts and throws everybody apart
     squeeze  1  one ring of a pair stays on whoever it hits, holds them and tightens
              2  the third on one enemy snaps shut with a bang
              3  and that throws new rings round everyone near
   The plain gun is in winds.ts, which asks this at the places where it matters. ways.ts owns one of these and tells it which level is in use. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, smooth } from './config';
import { boss } from './gloom';
import { DUST, GOLD, Gust, JADE, STORM } from './vapour';
import { light } from './winds';
import type { GameManager } from './main';
import type { Level } from './upgrades';
import type { Target } from './types';
import type { Pair } from './winds';

export const SCOOP = {
  // carried off
  most: [3, 6, 9], // how many one pair takes along, by level
  longer: 0.16, // seconds further that it flies for each
  grows: 1.2, // times as wide with each
  widest: 2.3,
  draws: 15, // metres from its rim
  pull: 46, // metres a second
  crash: 10, // what it costs them to be smashed or hurled, which a plain hit does for 7
  hurl: 60,
  // the storm in it
  blast: 13,
  blastMore: 1.4, // metres for each it carries
  blastHit: 8,
  blastBoss: 0.35, // share of it that a boss takes
  // squeezed
  stays: 2.1, // seconds
  gap: 0.3,
  bite: 0.9, // each of those, for each ring
  biteBoss: 0.35,
  snap: 15, // what the third does
  snapBoss: 0.4,
  snapWide: 9, // metres from it that the bang reaches
  snapNear: 6,
  throws: 4, // new rings
  far: 65,
} as const;

/** Which path is in use, and how far. */
export interface Rolled {
  readonly way: 'scoop' | 'squeeze';
  readonly level: Level;
}
/** The rings on one enemy. */
interface Cuff {
  readonly c: Target;
  n: number;
  left: number;
  age: number;
  biteT: number;
  /** How far the newest has closed. */
  shut: number;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _t = new THREE.Quaternion(),
  Z = new THREE.Vector3(0, 0, -1);

export class Scoops {
  private arm: Rolled | null = null;
  private readonly crew = new Map<Pair, { readonly c: Target; a: number }[]>();
  private readonly balls: readonly Gust[];
  private readonly bands: readonly Gust[];
  private readonly cuffs: Cuff[] = [];
  private clock = 0;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.balls = Array.from({ length: 4 }, (_, i) => new Gust(scene, 'eye', i));
    this.bands = Array.from({ length: 12 }, (_, i) => new Gust(scene, 'ring', i * 0.7, 14));
  }
  fit(arm: Rolled | null) {
    if (arm?.way !== this.arm?.way || arm?.level !== this.arm?.level) this.clear();
    this.arm = arm;
  }
  get on() {
    const g = this.game;
    return g.below || g.skiff.st.gun !== 'ring' ? null : this.arm;
  }
  private level(way: Rolled['way']) {
    return this.on?.way === way ? this.on.level : 0;
  }
  clear() {
    this.crew.clear();
    this.cuffs.length = 0;
    for (const m of [...this.balls, ...this.bands]) m.shown = false;
  }

  /* ---------- a pair on its way ---------- */
  /** How a pair that is just let go looks. */
  dress(q: Pair) {
    const scoop = this.level('scoop'),
      squeeze = this.level('squeeze');
    q.might = scoop || squeeze;
    q.glow = scoop === 1 ? JADE : GOLD;
    q.make = scoop ? 1 : squeeze ? 2 : 0;
    q.tint = (squeeze ? DUST : STORM)[q.might];
    if (scoop) q.big = 1 + 0.12 * scoop;
  }
  /** It keeps hold of whom it hits, so they are not to be knocked away as well. */
  holds(c: Target) {
    return !!this.on && light(c);
  }
  met(q: Pair, c: Target, u: THREE.Vector3) {
    const g = this.game,
      scoop = this.level('scoop');
    if (this.level('squeeze')) {
      if (c.alive && c.kind !== 'gong' && c.kind !== 'seal') this.cuff(c);
      if (--q.left <= 0) g.winds.stop(q);
      return;
    }
    if (!scoop) return;
    if (!light(c)) {
      if (scoop > 2) {
        this.ends(q, u, false);
        g.winds.stop(q);
      }
      return;
    }
    const crew = this.crew.get(q) ?? [];
    if (!c.alive || crew.length >= SCOOP.most[scoop - 1]) return;
    this.crew.set(q, crew);
    crew.push({ c, a: rand(TAU) });
    q.life += SCOOP.longer;
    if (scoop > 1) q.big = Math.min(SCOOP.widest, q.big * SCOOP.grows);
    g.audio.scoops(c.pos.x, c.pos.z, crew.length);
  }
  /** Takes along whom it has, round and round inside it, and draws in who is near. */
  carry(q: Pair, u: THREE.Vector3, R: number, dt: number) {
    const scoop = this.level('scoop'),
      g = this.game;
    if (!scoop) return;
    const crew = this.crew.get(q);
    _q.setFromUnitVectors(Z, u);
    if (crew)
      for (let i = crew.length - 1; i >= 0; i--) {
        const { c } = crew[i];
        if (!c.alive || !light(c)) {
          crew.splice(i, 1);
          continue;
        }
        c.held = Math.max(c.held, 0.08);
        const a = (crew[i].a += dt * 9),
          r = Math.min(R, 3 + R * 0.4) * (crew.length > 1 ? 0.8 : 0.35);
        _a.set(Math.cos(a) * r, Math.sin(a) * r, -1 - (i % 3)).applyQuaternion(_q).add(q.p);
        c.pos.lerp(_a, 1 - Math.exp(-22 * dt));
      }
    if (scoop < 2) return;
    for (const c of g.targets) {
      if (!c.alive || !light(c) || q.met.has(c)) continue;
      const on = _a.subVectors(q.p, c.pos).dot(u);
      if (Math.abs(on) > 26 || _a.length() > R + SCOOP.draws + Math.abs(on)) continue;
      c.held = Math.max(c.held, 0.05);
      _b.copy(c.pos).addScaledVector(_a.addScaledVector(u, -on).normalize(), SCOOP.pull * dt * (c.kind === 'brute' ? 0.5 : 1));
      if (!g.world.solid(_b.x, _b.y, _b.z)) c.pos.copy(_b);
      if (Math.random() < dt * 24) g.fx.spark(c.pos.x, c.pos.y, c.pos.z, _a.x * 40 + u.x * 50, _a.y * 40 + u.y * 50, _a.z * 40 + u.z * 50, 0.24, 0.09, 1.6, 2.1, 1.8, 0, 1);
    }
  }
  /** It is over: it has met rock, or blown itself out. */
  ends(q: Pair, u: THREE.Vector3, rock: boolean) {
    const g = this.game,
      w = g.winds,
      scoop = this.level('scoop'),
      crew = (this.crew.get(q) ?? []).filter(o => o.c.alive);
    this.crew.delete(q);
    if (!scoop) return;
    for (const { c } of crew) {
      const crash = SCOOP.crash * g.might('gun', c);
      if (rock) w.crash(c, c.pos, { v: _a.copy(u).multiplyScalar(50), crash });
      else {
        _a.copy(c.pos).sub(q.p);
        _a.addScaledVector(u, -_a.dot(u)).normalize();
        w.knock(c, scoop > 2 ? _a.addScaledVector(u, 0.4).normalize() : _a.multiplyScalar(0.35).add(u).normalize(), SCOOP.hurl, crash, crash * 0.7);
      }
    }
    if (scoop < 3) return;
    const R = SCOOP.blast + SCOOP.blastMore * crew.length,
      p = q.p.clone();
    for (const c of [...g.targets]) {
      if (!c.alive || c.kind === 'gong' || crew.some(o => o.c === c) || (c.kind === 'seal' && !g.tunnel.fair(c))) continue;
      const d = _a.subVectors(c.pos, p).length() - (c.kind === 'core' ? c.rad : Math.sqrt(g.reachOf(c)));
      if (d > R) continue;
      _a.normalize();
      w.knock(c, _a, 48, SCOOP.crash);
      w.hurt(c, _a.clone(), SCOOP.blastHit * (boss(c) ? SCOOP.blastBoss : 1) * g.might('gun', c));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && o.p.distanceTo(p) < R) g.drones.fizz(o);
    w.burst(p, u, R * 0.75, 0.55);
    w.burst(p, _b.set(u.z * 0.6, 0.8, -u.x * 0.6).normalize(), R * 0.5, 0.45);
    g.fx.flash(p.x, p.y, p.z, 5, 0.12, 1.3, 2.2, 1.7);
    g.audio.stormBursts(p.x, p.z);
    g.rig.shake(clamp(0.24 - p.distanceTo(g.skiff.pos) / 500, 0.05, 0.2));
    for (let i = 0; i < 12; i++) g.fx.puff(p.x, p.y, p.z, rand(-1, 1) * 30, rand(-1, 1) * 24, rand(-1, 1) * 30, rand(0.4, 0.8), rand(1.2, 2.6), 0.9, 0.95, 0.92);
  }
  gone(q: Pair) {
    this.crew.delete(q);
  }

  /* ---------- squeezed ---------- */
  private cuff(c: Target) {
    const g = this.game;
    let o = this.cuffs.find(k => k.c === c);
    if (!o) this.cuffs.push((o = { c, n: 0, left: 0, age: 0, biteT: SCOOP.gap, shut: 0 }));
    o.n = Math.min(3, o.n + 1);
    o.left = SCOOP.stays;
    o.shut = 0;
    g.audio.tightens(c.pos.x, c.pos.z, o.n);
    if (o.n === 3 && this.level('squeeze') > 1) this.snap(o);
  }
  private snap(o: Cuff) {
    const g = this.game,
      { c } = o,
      p = c.pos.clone(),
      size = c.kind === 'core' ? c.rad : Math.sqrt(g.reachOf(c));
    o.left = o.n = 0;
    _a.copy(p).sub(g.skiff.pos).normalize();
    g.winds.hurt(c, _a.clone(), SCOOP.snap * (boss(c) ? SCOOP.snapBoss : 1) * g.might('gun', c));
    for (const q of [...g.targets])
      if (q !== c && q.alive && !boss(q) && q.kind !== 'gong' && q.pos.distanceTo(p) - Math.sqrt(g.reachOf(q)) < SCOOP.snapWide) g.winds.hurt(q, _a.copy(q.pos).sub(p).normalize().clone(), SCOOP.snapNear * g.might('gun', q));
    g.audio.snaps(p.x, p.z);
    g.winds.burst(p, _a.copy(p).sub(g.skiff.pos).normalize(), 6 + size, 0.45);
    g.winds.burst(p, _b.set(0, 1, 0), 4.5 + size, 0.4);
    g.fx.flash(p.x, p.y, p.z, 5, 0.12, 2.8, 1.8, 0.7);
    for (let i = 0; i < 26; i++) {
      _a.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(18, 52));
      g.fx.spark(p.x, p.y, p.z, _a.x, _a.y, _a.z, rand(0.25, 0.6), rand(0.1, 0.22), 2.9, 1.8, 0.6, 5, 2);
    }
    if (this.level('squeeze') < 3) return;
    const near = g.targets.filter(q => q.alive && q !== c && q.kind !== 'gong' && !(q.kind === 'seal' && !g.tunnel.fair(q)) && q.pos.distanceTo(p) < SCOOP.far).sort((a, b) => a.pos.distanceToSquared(p) - b.pos.distanceToSquared(p));
    for (const q of near.slice(0, SCOOP.throws)) g.winds.lone(p, q, [c]);
  }
  update(dt: number, playing: boolean) {
    const g = this.game;
    this.clock += dt;
    for (let i = this.cuffs.length - 1; i >= 0; i--) {
      const o = this.cuffs[i];
      o.left -= dt;
      o.age += dt;
      o.shut = Math.min(1, o.shut + dt * 3);
      if (!o.c.alive || o.left <= 0) {
        this.cuffs.splice(i, 1);
        continue;
      }
      if (light(o.c)) o.c.held = Math.max(o.c.held, 0.06);
      if (!playing || (o.biteT -= dt) > 0) continue;
      o.biteT = SCOOP.gap;
      const { x, y, z } = o.c.pos;
      g.shotDir.set(0, -1, 0);
      g.smite(o.c, x, y, z, 0, 0, SCOOP.bite * o.n * (boss(o.c) ? SCOOP.biteBoss : 1) * g.might('gun', o.c));
    }
  }
  /** Everything in its place for the picture. */
  paint(pairs: readonly Pair[], ahead: number) {
    const scoop = this.level('scoop');
    let n = 0;
    for (const q of pairs) {
      const crew = this.crew.get(q)?.length ?? 0;
      if (q.life <= 0 || q.spent >= 0 || (scoop < 3 && !crew) || n >= this.balls.length) continue;
      const m = this.balls[n++],
        R = this.game.winds.radius(q);
      m.shown = true;
      _a.copy(q.v).normalize();
      _q.setFromUnitVectors(Z, _a).multiply(_t.setFromAxisAngle(Z, q.age * 3));
      m.put(_a.copy(q.p).addScaledVector(q.v, ahead), _q, R * (scoop > 2 ? 0.85 : 0.6) * smooth(0, 0.15, q.age));
      m.set(this.clock + n * 3, (scoop > 2 ? 0.95 : 0.55) * smooth(q.life, q.life - 0.1, q.age));
      m.might = scoop;
      m.glow(scoop > 2 ? GOLD : JADE);
      m.tint(STORM[scoop]);
    }
    for (; n < this.balls.length; n++) this.balls[n].shown = false;
    let k = 0;
    for (const o of this.cuffs) {
      const size = o.c.kind === 'core' ? o.c.rad * 1.1 : Math.sqrt(this.game.reachOf(o.c)) * 0.95;
      for (let i = 0; i < o.n && k < this.bands.length; i++) {
        const m = this.bands[k++],
          shut = i === o.n - 1 ? smooth(0, 1, o.shut) : 1;
        m.shown = true;
        // each lies another way round, and all of them turn
        _q.setFromAxisAngle(_a.set(Math.cos(i * 2.1), Math.sin(i * 2.1), 0.3).normalize(), 1.25 + i * 0.5 + Math.sin(o.age * 2 + i) * 0.25).premultiply(_t.setFromAxisAngle(_b.set(0, 1, 0), o.age * (i % 2 ? -1.7 : 1.4)));
        m.put(o.c.pos, _q, size * lerp(1.9, 1.05, shut) * (1 + 0.05 * Math.sin(o.age * 21)));
        m.set(this.clock + i, smooth(0, 0.3, o.left) * 0.95);
        m.might = o.n;
        m.make = 2;
        m.tint(DUST[o.n]);
      }
    }
    for (; k < this.bands.length; k++) this.bands[k].shown = false;
  }
}
