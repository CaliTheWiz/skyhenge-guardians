/* SKYHENGE GUARDIANS / shades.ts
   What every Shadow makes of its enemies, before anything is bought for it. Its Blink leaves them shooting at a decoy. While that is out, or the
   ship is hidden in any other way, whatever it beats gets up again as a shade and fights on its side for a while, and the decoy fires a Lance
   of its own with each of the ship's. gloom.ts takes over what gets up once the forge has taught the gun to do it every time.
   What they are drawn with is umbra.ts. ways.ts owns one of these. */
import * as THREE from 'three';
import { clamp, rand, smooth } from './config';
import { boss } from './gloom';
import { FIGURE, TEAR } from './umbra';
import type { Umbra } from './umbra';
import type { GameManager } from './main';
import type { Target } from './types';

export const DARK = {
  most: 2,
  grace: 0.6, // seconds after the ship is seen again in which what it beats still rises
  after: 0.35, // seconds until it does
  up: 0.6, // and that it takes
  lasts: 8,
  gap: 1.1, // seconds between two of its shots
  hit: 2,
  far: 95, // metres it will go for something to fight
  near: 34, // and how close it has to be to shoot
  pace: 62,
  tall: 4, // half its height
  bossHit: 0.5, // share of any of this that a boss takes
  decoyHit: 0.6, // of the ship's own Lance
  clear: 16, // metres past the camera that a Lance from behind it is first seen, or it would fill the picture
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _r = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
interface Shade {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly size: number;
  readonly own: number;
  age: number;
  life: number;
  cool: number;
  on: Target | null;
}
/** One of the enemies that fly about, which are gone for before crystals and rocks are. */
const soldier = (c: Target) => c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'turret' || c.kind === 'brute' || c.kind === 'sand';

export class Shades {
  /** Those that are up, oldest first. */
  readonly out: Shade[] = [];
  /** Seconds since the enemies last lost the ship. */
  private seen = 9;

  constructor(
    private readonly game: GameManager,
    private readonly umbra: Umbra,
  ) {}
  reset() {
    this.out.length = 0;
    this.seen = 9;
  }
  private get mine() {
    return !this.game.below && this.game.skiff.st.trick === 'blink';
  }

  /** The Lance goes off, charged this far, and the decoy fires with it. */
  fired(k: number, power: number, aim: THREE.Vector3) {
    const g = this.game,
      s = g.skiff;
    if (!this.mine || s.lureT <= 0) return;
    const to = g.lock?.alive ? g.lock.pos.clone() : s.pos.clone().addScaledVector(aim, 110);
    this.beam(s.lure, to, 0.7 * k, power * DARK.decoyHit);
    s.decoy.lookAt(_a.copy(s.lure).multiplyScalar(2).sub(to)); // a hull faces the other way from what lookAt turns
    g.audio.shadeShot(s.lure.x, s.lure.z, true);
  }
  /** A thin Lance from a friend. It hits the first enemy on the line, and rock stops it. */
  private beam(from: THREE.Vector3, to: THREE.Vector3, k: number, dmg: number) {
    const g = this.game,
      d = _f.copy(to).sub(from),
      far = d.length() + 6;
    d.normalize();
    const L = g.world.span(from, d, far);
    let hit: Target | null = null,
      at = L;
    for (const c of g.targets) {
      if (!c.alive || c.kind === 'gong') continue;
      const t = clamp(_a.copy(c.pos).sub(from).dot(d), 0, L);
      if (t < at && _a.copy(from).addScaledVector(d, t).distanceTo(c.pos) < Math.sqrt(g.reachOf(c)) + 0.8) ((hit = c), (at = t));
    }
    const end = from.clone().addScaledVector(d, at);
    const past = _a.copy(g.rig.eye).sub(from).dot(d),
      start = from.clone().addScaledVector(d, past > 0 ? Math.min(at * 0.8, past + DARK.clear) : 0);
    this.umbra.open(TEAR, start, end, 0.4 + k * 0.5, 0.28, { hold: 0.15 });
    g.bay.salvo.ray(start, end, k * 0.7);
    if (!hit) return;
    this.umbra.embers(end, d, 5, 22);
    g.shotDir.copy(d);
    g.smite(hit, end.x, end.y, end.z, -d.x, -d.z, dmg * (boss(hit) ? DARK.bossHit : 1));
  }

  /* ---------- what rises ---------- */
  /** Something was beaten there. */
  fell(c: Target) {
    const g = this.game,
      { gloom, veil } = g.ways;
    if (!this.mine || gloom.fell(c)) return;
    if (!(veil.dark || g.skiff.lureT > 0 || this.seen < DARK.grace) || c.pos.distanceTo(g.skiff.pos) > 150) return;
    const at = c.pos.clone(),
      size = c.kind === 'brute' ? 1.3 : 1;
    g.bay.later(DARK.after, () => this.rise(at, size));
  }
  private rise(at: THREE.Vector3, size: number) {
    const g = this.game;
    if (!this.mine || g.skiff.dead) return;
    if (this.out.length >= DARK.most) this.fade(this.out[0]);
    this.out.push({ p: at.clone().addScaledVector(UP, -1.5), v: new THREE.Vector3(0, 9, 0), size, own: rand(40), age: 0, life: DARK.lasts, cool: 0.2, on: null });
    g.audio.shadeUp(at.x, at.z);
    this.umbra.hole(at, size * 2.2, 0.45);
    this.umbra.embers(at, UP, 14, 16);
  }
  private fade(q: Shade) {
    this.umbra.embers(q.p, UP, 12, 10);
    this.out.splice(this.out.indexOf(q), 1);
  }
  /** The nearest thing to `p` worth fighting, but for `not`. Enemies come before what does not move, and those that `met` counts the fewest
      times before the rest. */
  foe(p: THREE.Vector3, far: number, not: Target | null = null, met?: ReadonlyMap<Target, number>) {
    let best: Target | null = null,
      d = met ? 1e9 : far;
    for (const c of this.game.targets) {
      if (!c.alive || (met && c.pos.distanceTo(p) > far) || c === not || c.kind === 'gong' || c.kind === 'fox' || c.kind === 'seal') continue;
      const q = c.pos.distanceTo(p) * (soldier(c) ? 1 : 1.8) + (met?.get(c) ?? 0) * far;
      if (q < d) ((d = q), (best = c));
    }
    return best;
  }
  private fly(q: Shade, dt: number, rank: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    q.age += dt;
    q.life -= dt;
    q.cool -= dt;
    if (q.life <= 0) return this.fade(q);
    if (q.age < DARK.up) {
      q.p.addScaledVector(q.v, dt);
      return;
    }
    if (!q.on?.alive) q.on = this.foe(q.p, DARK.far);
    if (!q.on) {
      // nobody to fight: on one side of the ship each, and ahead of it
      _a.copy(s.pos).addScaledVector(_r, (rank % 2 ? 1 : -1) * (4 + 5.6 * clamp(g.camera.aspect, 0.5, 1.6))).addScaledVector(g.rig.aim, 12);
      _a.y += Math.sin(q.age * 2.1 + q.own) * 0.6;
      q.p.addScaledVector(s.vel, dt).lerp(_a, 1 - Math.exp(-4 * dt));
      q.v.copy(s.vel);
      return;
    }
    // it circles whatever it has picked, and shoots at it
    const a = q.age * 1.3 + q.own;
    _a.set(Math.cos(a) * 17, 4 + Math.sin(a * 1.7) * 3, Math.sin(a) * 17).add(q.on.pos).sub(q.p);
    const D = _a.length();
    q.v.lerp(_a.multiplyScalar(Math.min(DARK.pace, D * 3) / Math.max(D, 0.1)), 1 - Math.exp(-4 * dt));
    q.p.addScaledVector(q.v, dt);
    if (!playing || q.cool > 0 || q.p.distanceTo(q.on.pos) > DARK.near) return;
    q.cool = DARK.gap;
    this.beam(q.p, q.on.pos, 0.3, DARK.hit);
    g.audio.shadeShot(q.p.x, q.p.z, false);
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    if (!this.mine || s.dead) return this.reset();
    this.seen = g.ways.veil.dark || s.lureT > 0 ? 0 : this.seen + dt;
    if (!this.out.length) return;
    _f.copy(g.rig.aim).normalize();
    _r.set(-_f.z, 0, _f.x).normalize().applyAxisAngle(_f, s.over);
    for (const [i, q] of [...this.out].entries()) this.fly(q, dt, i, playing);
  }
  /** One picture, while the umbra is drawn. */
  draw() {
    for (const q of this.out) {
      const up = smooth(0, DARK.up, q.age),
        S = DARK.tall * q.size * (0.5 + 0.5 * up);
      this.umbra.put(FIGURE, _a.copy(q.p).addScaledVector(UP, -S), _b.copy(q.p).addScaledVector(UP, S), S * 0.78, up * smooth(0, 0.5, q.life), q.own, 0.9, 3, 1 - smooth(0.7, 1.3, q.age));
    }
  }
}
