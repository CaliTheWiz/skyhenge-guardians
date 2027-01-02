/* SKYHENGE GUARDIANS / funnel.ts
   The Halo's boost as it is upgraded in the forge. Two paths, one in use at a time, each level with all of the one before. All of it is in front:
     cannon  1  whoever the tunnel meets is sucked in, runs down it round and round, and is fired out of its far end
             2  fired at the next enemy, and it costs both of them dear
             3  two more tunnels open beside it
     front   1  a wall of wind rolls ahead of the ship: shots stop at it and whoever it meets is shoved off
             2  it grows for as long as the boost is held, and carries along whoever it meets
             3  let go, it rolls on by itself over everybody ahead
   The plain tunnel is in winds.ts, which asks this at the places where it matters. ways.ts owns one of these and tells it which level is in use. */
import * as THREE from 'three';
import { damp, lerp, rand, smooth } from './config';
import { boss } from './gloom';
import { Gust, JADE, PIPE, STORM } from './vapour';
import { light } from './winds';
import type { GameManager } from './main';
import type { Level } from './upgrades';
import type { Target } from './types';
import type { Tube } from './winds';

export const FUNNEL = {
  // the cannon
  pace: 150, // metres a second down the tunnel
  enters: 3,
  out: 88, // and as they leave it
  crash: 11,
  aims: 90, // metres from its mouth that it finds somebody to fire them at
  shot: 165,
  hit: 13, // what it costs each of the two
  hitBoss: 7,
  beside: 9,
  apart: 0.3, // radians from the middle one to one at its side
  // the wall
  ahead: 22, // metres from the ship
  wide: [16, 16, 16],
  grown: [16, 30, 30], // by level, after this long
  grows: 1.7,
  shove: 56,
  shoveHit: 5,
  bite: 1.1, // for whoever it carries, this often
  gap: 0.3,
  // let go
  rolls: 92,
  lasts: 1.9,
  ends: 46, // metres across from its middle by then
  rollHit: 13,
  rollBoss: 8,
} as const;

/** Which path is in use, and how far. */
export interface Piped {
  readonly way: 'cannon' | 'front';
  readonly level: Level;
}
/** Somebody in a tunnel. */
interface Round {
  readonly c: Target;
  readonly tube: Tube;
  on: number;
  a: number;
}
/** Somebody fired at somebody. */
interface Shot {
  readonly c: Target;
  readonly t: Target;
  age: number;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, -1),
  /** The tunnel behind a wall, which is not to hide it. */
  DIM = [0.8, 0.9, 0.9] as const;

export class Funnel {
  private arm: Piped | null = null;
  private readonly inside: Round[] = [];
  private readonly shots: Shot[] = [];
  /** The wall ahead: how long it has been held, and whom it has shoved or carries. */
  private held = 0;
  private biteT = 0;
  private readonly met = new Set<Target>();
  private readonly load = new Map<Target, THREE.Vector3>();
  /** And let go: where it is, which way it rolls, and for how long it has. */
  private readonly roll = { p: new THREE.Vector3(), d: new THREE.Vector3(0, 0, -1), age: 9, from: 12 };
  private readonly rolled = new Set<Target>();
  private readonly wall: Gust;
  private readonly wave: Gust;
  private shown = 0;
  private readonly face = new THREE.Vector3(0, 0, -1);
  private clock = 0;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.wall = new Gust(scene, 'front', 0);
    this.wave = new Gust(scene, 'front', 1);
  }
  fit(arm: Piped | null) {
    if (arm?.way !== this.arm?.way || arm?.level !== this.arm?.level) this.clear();
    this.arm = arm;
  }
  get on() {
    const g = this.game;
    return g.below || g.skiff.st.drive !== 'gale' ? null : this.arm;
  }
  private level(way: Piped['way']) {
    return this.on?.way === way ? this.on.level : 0;
  }
  clear() {
    this.inside.length = this.shots.length = 0;
    this.met.clear();
    this.load.clear();
    this.rolled.clear();
    this.held = this.shown = 0;
    this.roll.age = 9;
    this.wall.shown = this.wave.shown = false;
  }

  /* ---------- the cannon ---------- */
  get barrels() {
    return this.level('cannon') > 2;
  }
  /** How the tunnel `i` looks, and where beside the ship it begins. */
  dress(t: Tube, i: number) {
    const gun = this.level('cannon'),
      wall = this.level('front');
    t.might = gun;
    t.rifled = gun ? gun + 1 : 0;
    t.tint = wall ? DIM : STORM[gun];
    t.wide = i ? 0.55 : 1;
    t.aside = i === 0 ? 0 : i === 1 ? -FUNNEL.beside : FUNNEL.beside;
  }
  /** Which way the tunnel `i` runs, in `o`: 0 is the middle one. */
  along(i: number, o: THREE.Vector3) {
    o.copy(this.game.rig.aim);
    if (i) o.applyAxisAngle(Y, i === 1 ? FUNNEL.apart : -FUNNEL.apart);
    return o;
  }
  /** Somebody is in the way of a tunnel. True if they went in. */
  swallow(c: Target, tube: Tube, i: number) {
    if (!this.level('cannon') || !light(c)) return false;
    const s = this.game.skiff,
      on = Math.max(FUNNEL.enters, _a.subVectors(c.pos, s.pos).dot(tube.aim));
    this.inside.push({ c, tube, on, a: rand(6.28) + i });
    this.game.winds.hurt(c, _b.copy(tube.aim), 3);
    this.game.audio.swallows(c.pos.x, c.pos.z);
    return true;
  }
  private fire(r: Round) {
    const g = this.game,
      { c } = r,
      dir = _d.copy(r.tube.aim),
      hard = FUNNEL.crash;
    g.audio.fires(c.pos.x, c.pos.z);
    g.winds.burst(c.pos, dir, 7, 0.4, 20);
    for (let i = 0; i < 12; i++) g.fx.spark(c.pos.x, c.pos.y, c.pos.z, dir.x * rand(30, 90) + rand(-14, 14), dir.y * rand(30, 90) + rand(-14, 14), dir.z * rand(30, 90) + rand(-14, 14), rand(0.2, 0.45), rand(0.1, 0.18), 2.6, 1.9, 0.7, 0, 2);
    if (this.level('cannon') > 1) {
      // the one its flight would end at anyway, and bosses before all others
      let best: Target | null = null,
        most = -1e9;
      for (const t of g.targets) {
        if (t === c || !t.alive || t.kind === 'gong' || (t.kind === 'seal' && !g.tunnel.fair(t)) || this.inside.some(o => o.c === t) || this.shots.some(o => o.c === t)) continue;
        const d = _a.subVectors(t.pos, c.pos).length() - (t.kind === 'core' ? t.rad : 0),
          on = _a.normalize().dot(dir);
        if (d > FUNNEL.aims || on < 0.2 || !g.world.sight(c.pos, t.pos)) continue;
        const k = on * 60 - d + (boss(t) ? 60 : 0);
        if (k > most) ((most = k), (best = t));
      }
      if (best) {
        this.shots.push({ c, t: best, age: 0 });
        return;
      }
    }
    g.winds.knock(c, dir, FUNNEL.out, hard, hard * 0.5);
  }
  private run(dt: number) {
    const g = this.game,
      { inside, shots } = this;
    for (let i = inside.length - 1; i >= 0; i--) {
      const r = inside[i],
        { c, tube } = r;
      if (!c.alive || !light(c)) {
        inside.splice(i, 1);
        continue;
      }
      c.held = Math.max(c.held, 0.08);
      r.on += FUNNEL.pace * dt;
      r.a += dt * 11;
      // the boost let go: whoever is still in it leaves from where they are
      if (!tube.long || r.on >= tube.long - 3) {
        inside.splice(i, 1);
        this.fire(r);
        continue;
      }
      const R = (PIPE.wide + r.on * PIPE.more) * 0.5 * tube.wide;
      _a.set(Math.cos(r.a) * R, Math.sin(r.a) * R, -r.on).applyQuaternion(_q.setFromUnitVectors(Z, tube.aim)).addScaledVector(_b.set(-tube.aim.z, 0, tube.aim.x), tube.aside).add(g.skiff.pos);
      c.pos.lerp(_a, 1 - Math.exp(-26 * dt));
    }
    for (let i = shots.length - 1; i >= 0; i--) {
      const o = shots[i],
        { c, t } = o;
      if (!c.alive || !t.alive || (o.age += dt) > 1.2) {
        shots.splice(i, 1);
        if (c.alive) g.winds.knock(c, _a.copy(t.pos).sub(c.pos).normalize(), FUNNEL.out, FUNNEL.crash, FUNNEL.crash * 0.5);
        continue;
      }
      if (light(c)) c.held = Math.max(c.held, 0.08);
      _a.subVectors(t.pos, c.pos);
      const d = _a.length() - (t.kind === 'core' ? t.rad * 0.7 : 0);
      _a.normalize();
      if (Math.random() < dt * 50) g.fx.puff(c.pos.x, c.pos.y, c.pos.z, _a.x * 30, _a.y * 30, _a.z * 30, rand(0.25, 0.45), rand(1, 1.9), 0.9, 0.95, 0.92);
      if (d > Math.sqrt(g.reachOf(t)) + 1 + FUNNEL.shot * dt) {
        c.pos.addScaledVector(_a, FUNNEL.shot * dt);
        continue;
      }
      shots.splice(i, 1);
      const way = _a.clone();
      g.winds.burst(c.pos, way, 9, 0.45);
      g.winds.crash(c, c.pos, { v: _b.copy(way).multiplyScalar(60), crash: FUNNEL.hit });
      g.winds.knock(t, way, 60);
      g.winds.hurt(t, way, boss(t) ? FUNNEL.hitBoss : FUNNEL.hit);
    }
  }

  /* ---------- the wall ---------- */
  private stop(p: THREE.Vector3, d: THREE.Vector3, R: number, thick: number) {
    const g = this.game;
    for (const o of g.drones.orbs.items) {
      if (o.life <= 0 || o.back || o.held !== null) continue;
      const on = _a.subVectors(o.p, p).dot(d);
      if (Math.abs(on) < thick && _a.addScaledVector(d, -on).length() < R) g.drones.fizz(o);
    }
  }
  /** Whoever `f` is called for is met by a wall at `p` that faces `d`, `R` to its rim. `_a` is then how far to the side of its middle they are. */
  private meets(p: THREE.Vector3, d: THREE.Vector3, R: number, thick: number, f: (c: Target) => void) {
    const g = this.game;
    for (const c of [...g.targets]) {
      if (!c.alive || c.kind === 'gong' || (c.kind === 'seal' && !g.tunnel.fair(c))) continue;
      const size = c.kind === 'core' ? c.rad : Math.sqrt(g.reachOf(c)),
        on = _a.subVectors(c.pos, p).dot(d);
      if (Math.abs(on) < thick + size && _a.addScaledVector(d, -on).length() < R + size * 0.5) f(c);
    }
  }
  private get radius() {
    const lv = this.level('front');
    return lv ? lerp(FUNNEL.wide[lv - 1], FUNNEL.grown[lv - 1], smooth(0, FUNNEL.grows, this.held)) : 0;
  }
  private push(dt: number, on: boolean) {
    const g = this.game,
      s = g.skiff,
      lv = this.level('front');
    if (!on || !lv) {
      if (this.held > 0.25 && lv > 2 && !s.dead) this.letGo();
      for (const c of this.load.keys()) if (c.alive) g.winds.knock(c, this.face, FUNNEL.shove, FUNNEL.crash, 4);
      this.load.clear();
      this.met.clear();
      this.held = 0;
      return;
    }
    if (!this.held) g.audio.frontRises();
    this.held += dt;
    const d = this.face.copy(g.rig.aim),
      R = this.radius,
      p = _d.copy(s.pos).addScaledVector(d, FUNNEL.ahead * smooth(0, 0.25, this.held) + R * 0.3);
    this.stop(p, d, R, 7);
    this.meets(p, d, R, 6, c => {
      const fresh = !this.met.has(c);
      this.met.add(c);
      if (fresh) {
        const side = _a.clone();
        g.winds.hurt(c, _b.copy(d), FUNNEL.shoveHit);
        g.audio.ringHit(c.pos.x, c.pos.z);
        if (lv > 1 && light(c) && c.alive) this.load.set(c, side);
        else g.winds.knock(c, _b.copy(side).multiplyScalar(0.05).add(d).normalize(), FUNNEL.shove);
      }
    });
    if (!this.load.size) return;
    const bite = (this.biteT -= dt) <= 0;
    if (bite) this.biteT = FUNNEL.gap;
    for (const [c, side] of this.load) {
      if (!c.alive || !light(c)) {
        this.load.delete(c);
        continue;
      }
      c.held = Math.max(c.held, 0.08);
      side.addScaledVector(d, -side.dot(d)).clampLength(0, R * 0.85);
      _a.copy(p).addScaledVector(d, 2).add(side);
      if (!g.world.solid(_a.x, _a.y, _a.z)) c.pos.lerp(_a, 1 - Math.exp(-16 * dt));
      if (bite) g.winds.hurt(c, d, FUNNEL.bite);
    }
  }
  private letGo() {
    const g = this.game,
      o = this.roll;
    o.d.copy(this.face);
    o.from = this.radius;
    o.p.copy(g.skiff.pos).addScaledVector(o.d, FUNNEL.ahead + o.from * 0.3);
    o.age = 0;
    this.rolled.clear();
    g.audio.frontRolls();
    g.rig.punch(6);
    g.rig.shake(0.18);
  }
  private tumble(dt: number) {
    const o = this.roll;
    if (o.age >= FUNNEL.lasts) return;
    const g = this.game;
    o.age += dt;
    o.p.addScaledVector(o.d, FUNNEL.rolls * dt);
    const R = this.wide;
    this.stop(o.p, o.d, R, 8);
    this.meets(o.p, o.d, R, 7, c => {
      if (this.rolled.has(c)) return;
      this.rolled.add(c);
      const way = _b.copy(_a).multiplyScalar(0.02).addScaledVector(Y, 0.15).add(o.d).normalize().clone();
      g.winds.knock(c, way, 74, FUNNEL.crash, 4);
      g.winds.hurt(c, way, boss(c) ? FUNNEL.rollBoss : FUNNEL.rollHit);
      g.winds.burst(c.pos, way, 6, 0.4, 20);
      g.audio.ringHit(c.pos.x, c.pos.z);
    });
  }
  private get wide() {
    const o = this.roll;
    return lerp(o.from, Math.max(o.from, FUNNEL.ends), smooth(0, FUNNEL.lasts * 0.8, o.age));
  }

  /** One slice of the world. `on` while the boost runs. */
  step(dt: number, on: boolean) {
    if (this.inside.length || this.shots.length) this.run(dt);
    this.push(dt, on);
    this.tumble(dt);
  }
  paint(dt: number, ahead: number) {
    this.clock += dt;
    const g = this.game,
      s = g.skiff,
      lv = this.level('front'),
      up = lv > 0 && this.held > 0 && !s.dead;
    this.shown = damp(this.shown, up ? 1 : 0, up ? 10 : lv > 2 ? 30 : 7, dt);
    this.wall.shown = this.shown > 0.03;
    if (this.wall.shown) {
      const R = Math.max(FUNNEL.wide[0], this.radius);
      _a.copy(s.view).addScaledVector(this.face, FUNNEL.ahead * smooth(0, 0.25, this.held || 1) + R * 0.3);
      this.wall.put(_a, _q.setFromUnitVectors(Z, this.face), R * lerp(0.6, 1, this.shown));
      this.wall.set(this.clock, this.shown);
      this.wall.might = lv;
      this.wall.tint(STORM[lv]);
      this.wall.glow(JADE);
    }
    const o = this.roll;
    this.wave.shown = o.age < FUNNEL.lasts;
    if (this.wave.shown) {
      this.wave.put(_a.copy(o.p).addScaledVector(o.d, FUNNEL.rolls * ahead), _q.setFromUnitVectors(Z, o.d), this.wide);
      this.wave.set(this.clock * 1.3, smooth(FUNNEL.lasts, FUNNEL.lasts * 0.55, o.age) * 0.95);
      this.wave.might = 3;
      this.wave.tint(STORM[3]);
      this.wave.glow(JADE);
      if (dt)
        for (let i = 0; i < 3; i++) {
          const a = rand(6.283),
            r = this.wide * rand(0.85, 1.1);
          _b.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(_q).add(o.p);
          g.fx.puff(_b.x, _b.y, _b.z, o.d.x * 50, o.d.y * 50, o.d.z * 50, rand(0.4, 0.8), rand(1.6, 3.2), 0.92, 0.96, 0.93);
        }
    }
  }
}
