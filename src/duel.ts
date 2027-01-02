/* SKYHENGE GUARDIANS / duel.ts
   The octopus itself, once its four arms are its own again. Ink covers all of it, and through that nothing gets at the three crystals that the void has set in its head. It comes
   after the ship, though, and the sun is in over four places now: where that falls on it the ink burns off, and for some seconds it can be hurt. Each crystal that goes makes
   it hide harder: first it blacks out the whole sky, so that there is nothing to be seen but the rings on its skin, then it also takes on the look of the ice, and in the end it grabs.
     slam    an arm goes up over the ship and comes down on it
     sweep   one goes round, as high as the ship is
     grab    one comes after it, and holds it up before its eye, until that rolls out of its grip */
import * as THREE from 'three';
import { clamp, damp, rand, smooth } from './config';
import { ARMS, BONES } from './kraken';
import { SEA } from './icelook';
import type { Icefield } from './icefield';
import type { Kraken } from './kraken';
import type { PlayerSkiff } from './entities';
import type { SunPools } from './sunpools';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const DUEL = {
  /** Hits each of its crystals takes, and how large they are. */
  hp: 62,
  size: 3.1,
  /** Seconds the sun needs, and how long it is without its ink then. */
  burn: 1.1,
  open: 7.5,
  /** Seconds of night after the first and the second crystal. */
  night: 11,
  slam: 17,
  sweep: 15,
  squeeze: 5,
  throw: 12,
} as const;
type Blow = 'slam' | 'sweep' | 'grab';
/** What it does in each of its three parts, and how long it waits in between. */
const TURNS: readonly { readonly wait: number; readonly blows: readonly Blow[] }[] = [
  { wait: 1.7, blows: ['slam', 'slam', 'sweep'] },
  { wait: 1.35, blows: ['sweep', 'slam', 'slam', 'sweep'] },
  { wait: 1.15, blows: ['grab', 'slam', 'sweep', 'slam'] },
];
/** How far from the middle of the ring it goes, so that no arm of it is ever in the stones, and how far it can strike: from itself, and from there. */
const ROOM = 112,
  REACH = 262,
  INNER = 226;
/** Where on its head they sit: seen from in front, in toward the middle of it. */
const SEATS: readonly (readonly [from: THREE.Vector3, to: THREE.Vector3])[] = [
  [V(0, 104, 90), V(0, 94, -20)],
  [V(-70, 122, 60), V(-12, 104, -14)],
  [V(70, 122, 60), V(12, 104, -14)],
];
interface Swing {
  readonly blow: Blow;
  readonly arm: number;
  t: number;
  /** Where it goes, and where it has got to. */
  readonly to: THREE.Vector3;
  side: number;
  /** Shots that it has taken. */
  hurt: number;
}

export class Duel {
  readonly marks: SandMark[] = SEATS.map(() => ({ kind: 'sand', role: 'boss', pos: V(0, -1e4), vel: V(), r2: 13 ** 2, alive: false, sh: 0, hp: 0, hit: 0, far: 460 }));
  private seats: { at: THREE.Vector3; n: THREE.Vector3 }[] = [];
  /** Which way each of them looks. */
  readonly ways = SEATS.map(() => new THREE.Quaternion());
  on = false;
  /** How much longer than usual it waits between blows. */
  calm = 1;
  /** Seconds left without ink, and of night, and of looking like the ice. */
  open = 0;
  night = 0;
  hidden = 0;
  private burning = 0;
  /** The longer it has had its ink on, the further the sun reaches, so that nobody has to work it out. */
  private since = 0;
  private wait = 0;
  private turn = 0;
  private swing: Swing | null = null;
  private sneak = 0;
  /** The ship is in its grip, for so many seconds. */
  held = 0;
  private bled = 0;
  /** How long it has been up. */
  private t = 0;
  private shy = 0;
  onBurn: (at: THREE.Vector3, k: number) => void = () => {};
  onBare: () => void = () => {};
  onInk: (dark: boolean) => void = () => {};
  onHide: () => void = () => {};
  onWind: (at: THREE.Vector3, blow: Blow) => void = () => {};
  onBlow: (at: THREE.Vector3, blow: Blow) => void = () => {};
  onGrab: () => void = () => {};
  onSqueeze: (n: number) => void = () => {};
  /** It lets go: because the ship rolled, or because it has had enough and throws it. */
  onLet: (rolled: boolean) => void = () => {};
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};

  constructor(
    private readonly field: Icefield,
    private readonly kraken: Kraken,
    private readonly pools: SunPools,
  ) {}
  get left() {
    return this.marks.filter(m => m.hp > 0).length;
  }
  get health() {
    return this.marks.reduce((n, m) => n + Math.max(0, m.hp), 0) / (DUEL.hp * this.marks.length);
  }
  private get part() {
    return clamp(this.marks.length - this.left, 0, 2);
  }
  begin(kept = 0) {
    this.seats = this.seats.length ? this.seats : SEATS.map(([a, b]) => this.kraken.on3(a, b));
    this.on = true;
    this.marks.forEach((m, i) => Object.assign(m, { hp: i < kept ? 0 : DUEL.hp, hit: 0, alive: false }));
    this.open = this.night = this.hidden = this.burning = this.held = this.t = this.shy = 0;
    this.sneak = 8;
    this.wait = 3.4;
    this.swing = null;
    this.kraken.skin.set(0, 0, 0, 0);
  }
  reset() {
    this.on = false;
    this.open = this.night = this.hidden = this.held = 0;
    this.swing = null;
    for (const m of this.marks) m.alive = false;
    for (const r of this.kraken.reaches) r.k = r.hug = 0;
  }
  /** Ink over everything again, and for a while there is no day either. */
  private ink(dark: boolean) {
    const at = this.pools.lit(this.kraken.at.x, this.kraken.at.z, 90);
    if (at) this.pools.cover(this.pools.all.indexOf(at), 15);
    this.open = this.burning = 0;
    this.shy = 3.2;
    if (dark) this.night = DUEL.night;
    this.wait = 1.4;
    this.onInk(dark);
  }

  /* ---------- every moment ---------- */
  update(dt: number, ship: PlayerSkiff, going: boolean) {
    const { kraken: k, marks } = this;
    if (!this.on) return;
    this.t += dt;
    const p = ship.pos;
    for (const m of marks) m.hit = Math.max(0, m.hit - dt * 5);
    // up out of the water, its own arms under it
    k.low = damp(k.low, this.open > 0 ? 0.42 : 0, this.open > 0 ? 5 : 1.9, dt);
    k.fury = damp(k.fury, this.open > 0 ? 1 : 0.35, 4, dt);
    if (going) {
      if (this.open > 0) {
        if ((this.open -= dt) <= 0) this.ink(false);
      } else {
        this.roam(dt, p);
        this.burn(dt);
        this.hide(dt);
        this.fight(dt, ship);
      }
      this.night = Math.max(0, this.night - dt);
    }
    if (this.swing && (this.open > 0 || !going)) this.drop(dt);
    const dark = this.night > 0;
    k.skin.x = damp(k.skin.x, this.open > 0 ? 0 : 0.94, this.open > 0 ? 6 : 2.4, dt);
    k.skin.y = damp(k.skin.y, this.hidden > 0 ? 1 : 0, this.hidden > 0 ? 1.6 : 5, dt);
    const flash = this.swing && this.swing.t < 0.9 ? 1 : 0;
    k.skin.z = damp(k.skin.z, (dark ? 1.15 : 0.1) + flash * (this.hidden > 0 || dark ? 1.1 : 0.25), 7, dt);
    k.skin.w = damp(k.skin.w, this.burning > 0 ? 0.9 * smooth(0, DUEL.burn, this.burning) : this.open > 0 ? 0.16 : 0, 6, dt);
    // where its crystals are, which only matter while there is no ink on them
    marks.forEach((m, i) => {
      const s = this.seats[i];
      m.pos.copy(s.at).addScaledVector(s.n, 6).applyMatrix4(k.root.matrixWorld);
      this.ways[i].setFromUnitVectors(UP, _a.copy(s.n).transformDirection(k.root.matrixWorld));
      m.alive = m.hp > 0 && this.open > 0 && !this.field.below;
    });
  }
  /** After the ship, with all its weight, but never far out of the ring. */
  private roam(dt: number, p: THREE.Vector3) {
    const { ring } = this.field,
      at = this.kraken.at;
    this.shy = Math.max(0, this.shy - dt);
    // round whoever it is after, and not only up to them: so it is on the move all the time, and sooner or later there is sun in its way
    _a.copy(this.shy > 0 ? ring : p).setY(at.y);
    if (!this.shy) _a.add(_b.set(Math.sin(this.t * 0.27), 0, Math.cos(this.t * 0.27)).multiplyScalar(146));
    _a.sub(at);
    // as large as it is, all of it is only to be seen from some way off
    const close = Math.hypot(p.x - at.x, p.z - at.z);
    if (!this.shy && close < 128) _a.set(at.x - p.x, 0, at.z - p.z).setLength(44 + 128 - close);
    const d = _a.length(),
      stand = 4,
      v = (this.shy > 0 ? 62 : this.hidden > 0 ? 42 : 34) * smooth(stand, stand + 40, d) * smooth(0, 3, this.t);
    if (d > 1) at.addScaledVector(_a.divideScalar(d), v * dt);
    _b.subVectors(at, ring).setY(0);
    const r = _b.length();
    if (r > ROOM) at.copy(ring).addScaledVector(_b.divideScalar(r), ROOM).setY(at.y);
  }
  private burn(dt: number) {
    const { at } = this.kraken,
      pool = this.shy > 0 || this.t < 4 ? null : this.pools.lit(at.x, at.z, 84 + Math.min(60, this.since));
    this.since += dt * 1.1;
    if (!pool) return void (this.burning = Math.max(0, this.burning - dt * 1.5));
    this.burning += dt;
    this.onBurn(pool.at, this.burning / DUEL.burn);
    if (this.burning < DUEL.burn) return;
    this.burning = this.since = 0;
    this.open = DUEL.open;
    this.hidden = 0;
    if (this.held) this.let(true);
    this.onBare();
  }
  private hide(dt: number) {
    this.hidden = Math.max(0, this.hidden - dt);
    if (!this.part || this.swing || this.night > DUEL.night - 3 || (this.sneak -= dt) > 0) return;
    this.sneak = 15;
    this.hidden = 6.5;
    this.onHide();
  }
  /** One arm at a time: the one that is nearest to where it is needed. */
  private fight(dt: number, ship: PlayerSkiff) {
    const { kraken: k } = this,
      p = ship.pos,
      far = Math.hypot(p.x - k.at.x, p.z - k.at.z);
    if (!this.swing) {
      for (const r of k.reaches) {
        r.k = Math.max(0, r.k - dt * 1.5);
        r.hug = Math.max(0, r.hug - dt * 4);
      }
      if (ship.dead || (this.wait -= dt) > 0 || far > REACH) return;
      const { blows } = TURNS[this.part],
        blow = blows[this.turn++ % blows.length];
      let arm = 0,
        best = 1e9;
      for (let a = 0; a < ARMS; a++) {
        if (k.reaches[a].k > 0.05) continue;
        const d = k.bone(a, 4, _a).distanceTo(p) + rand(0, 20);
        if (d < best) [arm, best] = [a, d];
      }
      this.swing = { blow, arm, t: 0, to: k.bone(arm, BONES - 1, V()), side: Math.random() < 0.5 ? 1 : -1, hurt: 0 };
      this.onWind(p, blow);
      return;
    }
    const s = this.swing,
      r = k.reaches[s.arm],
      t = (s.t += dt),
      ahead = _a.copy(p).addScaledVector(ship.vel, 0.45);
    switch (s.blow) {
      case 'slam': {
        r.over = 70;
        r.k = smooth(0, 0.7, t) * smooth(2.9, 2.1, t);
        if (t < 0.85) s.to.lerp(ahead.setY(Math.min(p.y + 74, SEA + 205)), 1 - Math.exp(-7 * dt));
        else {
          // straight down, from where it was held
          const was = s.to.y;
          s.to.y = Math.max(SEA + 2, s.to.y - (60 + 820 * (t - 0.85)) * dt);
          if (was > SEA + 2 && s.to.y <= SEA + 2) this.onBlow(s.to, 'slam');
        }
        if (t > 2.9) this.done();
        break;
      }
      case 'sweep': {
        const a = Math.atan2(p.x - k.at.x, p.z - k.at.z);
        r.over = 26;
        r.k = smooth(0, 0.75, t) * smooth(2.7, 2, t);
        if (t < 0.9) this.round = a - s.side * 1.5;
        else this.round += s.side * 3.1 * dt * smooth(0.9, 1.15, t) * smooth(2.1, 1.9, t);
        if (t < 0.9) this.high = clamp(p.y, SEA + 9, SEA + 120);
        if (t - dt < 0.9 && t >= 0.9) this.onBlow(s.to, 'sweep');
        const R = clamp(far + 22, 90, 235);
        _b.set(k.at.x + Math.sin(this.round) * R, this.high, k.at.z + Math.cos(this.round) * R);
        s.to.lerp(_b, 1 - Math.exp(-(t < 0.9 ? 6 : 22) * dt));
        if (t > 2.7) this.done();
        break;
      }
      default: {
        r.over = 40;
        r.k = smooth(0, 0.7, t);
        if (this.held) {
          this.hold(dt, ship, s);
          break;
        }
        const pace = 34 + 44 * smooth(0.6, 2, t);
        _b.subVectors(p, s.to);
        const d = _b.length();
        if (d > 1) s.to.addScaledVector(_b.divideScalar(d), Math.min(d, pace * dt * (t < 0.6 ? 2.5 : 1)));
        if (t > 0.6 && d < 9 && far < REACH && !ship.phased && ship.safe <= 0 && !ship.dead) {
          this.held = 0.001;
          this.bled = 0.55;
          this.onGrab();
        } else if (t > 4.2 || s.hurt > 9) this.done();
      }
    }
    r.hard = (s.blow === 'slam' && t > 0.85 && t < 1.5) || (s.blow === 'sweep' && t > 0.9 && t < 2.1);
    const { ring } = this.field,
      out = Math.hypot(s.to.x - ring.x, s.to.z - ring.z);
    if (out > INNER && !this.held) {
      s.to.x = ring.x + ((s.to.x - ring.x) * INNER) / out;
      s.to.z = ring.z + ((s.to.z - ring.z) * INNER) / out;
    }
    r.to.copy(s.to);
  }
  private round = 0;
  private high = 0;
  /** In front of its eye, and there it squeezes. */
  private hold(dt: number, ship: PlayerSkiff, s: Swing) {
    const { kraken: k } = this;
    this.held += dt;
    _b.set(0, 74, 112).applyMatrix4(k.root.matrixWorld);
    _b.y = Math.max(_b.y, SEA + 26) + Math.sin(this.held * 9) * 1.6;
    s.to.lerp(_b, 1 - Math.exp(-2.6 * dt));
    const r = k.reaches[s.arm];
    r.hug = Math.min(1, r.hug + dt * 3.2);
    r.way.set(-Math.sin(ship.yaw), 0, -Math.cos(ship.yaw));
    if ((this.bled -= dt) < 0) {
      this.bled = 0.75;
      this.onSqueeze(DUEL.squeeze);
    }
    ship.pos.copy(s.to);
    ship.vel.set(0, 0, 0);
    if (this.held > 4.6) this.let(false);
  }
  /** Out of its grip. */
  let(rolled: boolean) {
    if (!this.held) return false;
    this.held = 0;
    this.onLet(rolled);
    this.done();
    this.wait = rolled ? 2.6 : 2;
    return true;
  }
  private done() {
    for (const r of this.kraken.reaches) r.hard = false;
    this.swing = null;
    this.wait = TURNS[this.part].wait * rand(0.85, 1.2) * this.calm * (this.night > 0 ? 1.25 : 1);
  }
  private drop(dt: number) {
    for (const r of this.kraken.reaches) {
      r.k = Math.max(0, r.k - dt * 2);
      r.hug = Math.max(0, r.hug - dt * 4);
      r.hard = false;
    }
    if (this.held) this.let(true);
    this.swing = null;
  }

  /* ---------- what is done to it ---------- */
  /** A shot has met it somewhere. */
  chip() {
    if (this.swing?.blow === 'grab') this.swing.hurt++;
  }
  hurt(m: SandMark, n: number) {
    if (!this.marks.includes(m) || m.hp <= 0 || this.open <= 0) return false;
    m.hp -= n;
    m.hit = 1;
    if (m.hp > 0) return false;
    m.hp = 0;
    m.alive = false;
    const { left } = this;
    this.onBreak(m.pos, left);
    if (left) this.ink(true);
    else this.open = this.night = 0;
    return true;
  }
}
const UP = V(0, 1, 0),
  _a = V(),
  _b = V();
