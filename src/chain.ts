/* SKYHENGE GUARDIANS / chain.ts
   The Spark's Dart as chain lightning. With an enemy near the crosshair the ship does not hop: it goes to that enemy as a bolt, strikes it and has its Dart
   back at once, so it can go on to the next. Every strike in a row is harder than the last, and when the row ends it ends in a thunderclap round the ship.
   An enemy's shot can be darted at too, and is ridden back to whoever fired it, and the same enemy can be struck again and again.
   All of that is in every Spark: what it can be given is in volts.ts, dynamo.ts and tracer.ts, and the bomb's changes what a strike does.
   With nothing to go to, or pulling back, the Dart is the plain hop it always was. ways.ts owns one of these. */
import * as THREE from 'three';
import { TAU, clamp, rand } from './config';
import type { GameManager } from './main';
import type { PlasmaOrb, Target } from './types';

export const BOLT = {
  far: 60, // metres it will go to the first...
  farther: 75, // ...and to each one after that
  sight: 0.2, // how far off the crosshair the first may be, in radians,
  sightThumb: 0.32, // with a thumb or a stick,
  sightNext: 0.85, // and each one after that
  pace: 300, // metres a second
  gives: 0.5, // seconds at most, if what it is after runs
  off: 12, // metres short of what it struck, so that the rest of the crowd is still in view
  window: 1.5, // seconds the row stays open
  again: 2.2, // seconds before the same one can be struck again
  hit: 6,
  more: 2, // for each strike before it
  most: 18,
  bossHit: 0.6,
  partMost: 30, // what one row does to the Dragon's shackles, all told: short of breaking one
  // the thunderclap
  clapFrom: 2, // strikes in a row
  clapHit: 3, // for each of them
  clapFar: 12,
  clapMore: 2.2,
  clapWide: 32,
  clapBoss: 20,
  // ridden
  riderNear: 0.26,
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  /** The big ones, which stand through a strike. They don't give the Dart back, or a boss could be struck without end. */
  big = (c: Target) => c.kind === 'core' || c.kind === 'part' || c.kind === 'node' || c.kind === 'crystal' || c.kind === 'fox' || c.kind === 'gong' || (c.kind === 'sand' && c.role === 'boss');

export class Chain {
  /** What the ship is on its way to: an enemy, or a shot and through it whoever fired it. */
  private to: Target | null = null;
  private orb: PlasmaOrb | null = null;
  private going = 0;
  private readonly from = new THREE.Vector3();
  /** Strikes in this row, and the seconds until it ends by itself. */
  row = 0;
  private openT = 0;
  private readonly struck = new Map<Target, number>();
  /** What this row may still do to a shackle. */
  private part: number = BOLT.partMost;
  private hintT = 0;
  private hopped = false;

  constructor(private readonly game: GameManager) {}
  reset() {
    this.to = this.orb = null;
    this.row = this.openT = this.going = 0;
    this.struck.clear();
  }
  private get mine() {
    return !this.game.below && this.game.skiff.st.trick === 'dart';
  }
  get flying() {
    return this.going > 0;
  }
  private reach(c: Target) {
    return Math.sqrt(this.game.reachOf(c));
  }

  /* ---------- picking ---------- */
  /** How far off the crosshair a place is, or nothing if it is too far off, too far away or behind something. */
  private off(p: THREE.Vector3, wide: number, r: number) {
    const g = this.game,
      { pos } = g.skiff,
      far = p.distanceTo(pos) - r;
    if (far < 3 || far > (this.openT > 0 ? BOLT.farther : BOLT.far)) return null;
    _d.copy(p).sub(g.rig.eye);
    const D = _d.length(),
      a = Math.acos(clamp(_d.dot(g.rig.sight()) / D, -1, 1)) - r / D;
    return a < wide ? Math.max(a, 0) * 60 + far * 0.25 : null;
  }
  /** What a Dart would go to now. */
  private next(): Target | null {
    const g = this.game,
      wide = this.openT > 0 ? BOLT.sightNext : g.touch.on || g.pad.on ? BOLT.sightThumb : BOLT.sight;
    let best: Target | null = null,
      least = 1e9;
    for (const c of g.targets) {
      if (!c.alive || c.kind === 'seal' || ('turned' in c && c.turned > 0)) continue;
      const q = this.off(c.pos, wide, this.reach(c));
      // what the crosshair is already on comes first, and in a row whoever has not been struck: only with nobody else in view does it go back
      if (q === null) continue;
      const k = q - (c === g.lock ? 8 : 0) + (this.struck.has(c) ? 100 : 0) + (big(c) ? 6 : 0);
      if (k < least && g.world.spots(g.skiff.pos, c.pos)) ((least = k), (best = c));
    }
    return best;
  }
  /** The shot nearest the crosshair whose sender is still there. */
  private shot(): PlasmaOrb | null {
    const g = this.game;
    let best: PlasmaOrb | null = null,
      least = 1e9;
    for (const o of g.drones.orbs.items) {
      if (o.life <= 0 || o.back || o.held !== null || !o.src?.alive || this.struck.has(o.src) || o.src.pos.distanceTo(g.skiff.pos) > 130) continue;
      const q = this.off(o.p, BOLT.riderNear, 0.5);
      if (q !== null && q < least && g.world.spots(g.skiff.pos, o.src.pos)) ((least = q), (best = o));
    }
    return best;
  }

  /* ---------- going ---------- */
  /** The Dart was pressed. True if there was something to go to. */
  go(back: boolean) {
    const g = this.game,
      s = g.skiff;
    if (!this.mine || this.going > 0 || back || g.world.dunes?.gorge.racing) return this.miss();
    this.orb = this.shot();
    this.to = this.orb?.src ?? this.next();
    if (!this.to) return this.miss();
    this.going = BOLT.gives;
    this.from.copy(s.pos);
    this.hopped = false;
    g.audio.boltGo(this.row);
    // four pinwheels where it stood, as with the hop, and a flash that folds shut
    g.fx.flash(s.pos.x, s.pos.y, s.pos.z, 4, 0.12, 1.4, 3, 0.8);
    g.bay.salvo.shed(s.pos.clone(), 3.4, 5);
    g.rig.punch(4);
    return true;
  }
  /** It only hops. In the middle of a row that ends it. */
  private miss() {
    if (this.mine && this.openT > 0) this.hopped = true;
    return false;
  }
  /** Every step of the flight, after the ship's own: it is carried straight there. */
  carry(dt: number) {
    if (this.going <= 0) return;
    const g = this.game,
      s = g.skiff,
      { to } = this;
    this.going -= dt;
    s.safe = Math.max(s.safe, 0.3);
    if (!to || !this.mine || s.dead || (!to.alive && !this.orb)) {
      this.going = 0;
      this.to = this.orb = null;
      return;
    }
    const at = this.orb ? this.orb.p : to.pos,
      stop = this.orb ? 1 : this.reach(to) + BOLT.off,
      d = _d.copy(at).sub(s.pos),
      far = d.length(),
      step = BOLT.pace * dt;
    d.divideScalar(Math.max(far, 0.01));
    if (far - stop > step && this.going > 0) {
      s.pos.addScaledVector(d, step);
      s.vel.copy(d).multiplyScalar(70);
      return;
    }
    s.pos.addScaledVector(d, Math.max(0, far - stop));
    if (this.orb) {
      // on to whoever fired it, on the same breath
      const { x, y, z } = this.orb.p;
      g.fx.flash(x, y, z, 3.4, 0.12, 1.6, 3.2, 1);
      g.bay.salvo.leap(this.from, this.orb.p.clone());
      this.from.copy(this.orb.p);
      g.drones.fizz(this.orb);
      this.orb = null;
      this.going = BOLT.gives;
      if (to.alive) return;
    }
    this.going = 0;
    this.to = null;
    if (far - stop <= step + 1 && to.alive) this.strike(to, d.clone());
  }

  /* ---------- striking ---------- */
  /** What a blow comes to on this one. */
  private weigh(c: Target, dmg: number, most = 1e9) {
    if (c.kind !== 'part') return big(c) ? Math.min(most, dmg * BOLT.bossHit) : dmg;
    const n = Math.min(this.part, dmg * BOLT.bossHit);
    this.part -= n;
    return n;
  }
  private hit(c: Target, dmg: number, dir: THREE.Vector3) {
    const g = this.game,
      { x, y, z } = c.pos,
      r = this.reach(c) * 0.7;
    g.shotDir.copy(dir);
    g.smite(c, x - dir.x * r, y - dir.y * r, z - dir.z * r, -dir.x, -dir.z, this.weigh(c, dmg));
  }
  private strike(c: Target, d: THREE.Vector3) {
    const g = this.game,
      s = g.skiff,
      p = c.pos.clone(),
      dmg = Math.min(BOLT.most, BOLT.hit + BOLT.more * this.row);
    if (!this.row) this.part = BOLT.partMost;
    this.row++;
    this.openT = BOLT.window;
    this.struck.set(c, BOLT.again);
    g.bay.salvo.leap(this.from, p);
    g.bay.salvo.shed(p, 4 + this.row * 0.5, 5 + this.row);
    g.fx.flash(p.x, p.y, p.z, 6 + this.row, 0.16, 1.5, 3.2, 0.9);
    g.audio.boltHit(p.x, p.z, this.row);
    g.rig.punch(3 + Math.min(this.row, 6) * 0.7);
    g.rig.shake(0.1 + Math.min(this.row, 6) * 0.03);
    // it stops short and springs back a little, so that whatever is left of the crowd is still ahead
    s.vel.copy(d).multiplyScalar(-26);
    s.vel.y += 6;
    if (!big(c)) s.tricks = Math.min(s.st.tricks, s.tricks + 1);
    s.rollCd = 0.08;
    this.hit(c, dmg, d);
    g.ways.dynamo.dashed(c, p, d);
  }
  /* ---------- the end of a row ---------- */
  private end() {
    const g = this.game,
      n = this.row;
    this.row = this.openT = 0;
    this.hopped = false;
    if (n >= BOLT.clapFrom) this.clap(g.skiff.pos.clone(), n);
  }
  /** Thunder: a flat star of lightning that jumps out all round, with a ring of air behind it. */
  private clap(p: THREE.Vector3, n: number) {
    const g = this.game,
      R = Math.min(BOLT.clapWide, BOLT.clapFar + BOLT.clapMore * n),
      { salvo } = g.bay,
      turn = rand(TAU),
      arms = 5 + Math.min(n, 4);
    for (let i = 0; i < arms; i++) {
      const a = turn + (i / arms) * TAU + rand(-0.14, 0.14),
        far = R * rand(0.8, 1.05);
      salvo[i % 3 ? 'jolt' : 'leap'](_a.set(p.x + Math.cos(a) * 9, p.y - 3, p.z + Math.sin(a) * 9).clone(), new THREE.Vector3(p.x + Math.cos(a) * far, p.y + rand(-9, -3), p.z + Math.sin(a) * far));
    }
    g.fx.shock(p.x, p.y - 4, p.z, R, 0.42, 0.45, 1.05, 0.3);
    g.audio.thunderclap(p.x, p.z, n);
    g.rig.shake(0.22 + 0.04 * Math.min(n, 8));
    for (const c of [...g.targets]) {
      if (!c.alive || c.kind === 'gong' || c.kind === 'seal' || c.pos.distanceTo(p) - this.reach(c) > R) continue;
      const dir = _b.copy(c.pos).sub(p).normalize(),
        { x, y, z } = c.pos;
      g.shotDir.copy(dir);
      g.smite(c, x, y, z, -dir.x, -dir.z, this.weigh(c, BOLT.clapHit * n, BOLT.clapBoss));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && o.p.distanceTo(p) < R) g.drones.fizz(o);
  }
  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    if (!this.mine || s.dead) {
      if (this.row || this.going > 0) this.reset();
      return;
    }
    for (const [c, t] of this.struck)
      if (t > dt) this.struck.set(c, t - dt);
      else this.struck.delete(c);
    if (!playing || this.going > 0) return;
    if (this.openT > 0 && ((this.openT -= dt) <= 0 || this.hopped)) return this.end();
    // arcs on what a Dart would go to, so that it can be seen before it is pressed. In a row they are thicker
    this.hintT -= dt;
    if (this.hintT > 0 || s.tricks <= 0 || g.world.dunes?.gorge.racing) return;
    const on = this.openT > 0;
    this.hintT = on ? 0.09 : 0.16;
    const c = this.next();
    if (c) g.bay.salvo.crackle(c.pos, Math.min(this.reach(c), 5) + 0.6, on ? 3 : 1, on ? 0.14 : 0.18);
  }
}
