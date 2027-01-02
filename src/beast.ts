/* SKYHENGE GUARDIANS / beast.ts
   What the octopus of Icehenge does in its fight. It is never in one place for long: it hauls itself over the ice after the ship, goes under, hunts as a shadow there, and bursts out somewhere else.
   Everything it does is a run of its own (`Run`), written down in the order it happens, which goes on by one step each frame. One of them moves all of it (`script`), and arms may have others at the same time.
   The fight has three parts:
     ice    four of its arms carry a crystal of the void. An arm that has struck beside the ship is stuck in the ice for a moment, and its crystal breaks twice as fast then
     deep   it drags the ship down under the ice. Three more crystals stand there in the dark, and it hunts whoever looks for them
     head   the last three are in its head, under its ink. After everything large that it does it has to get its breath back, its ink runs off, and for some seconds they are bare
   And each blow is told in the same order: it lights up and draws back while it follows the ship, it holds still for a moment, and then it strikes where the ship was going. Whoever rolls or
   starts to boost is lost to it for a while (`slip`), so either of them gets one out of anything. Only one thing is on its way at a time. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, smooth, wrapAngle } from './config';
import { THROWN } from './icefield';
import { SEA } from './icelook';
import { DEPTHS } from './icereef';
import { ARMS, BONES, BULK, LONG, THICK } from './kraken';
import type { Breakout } from './breakout';
import type { IceSpikes } from './icespikes';
import type { Icefield } from './icefield';
import type { Block } from './icework';
import type { Inkwork } from './inkwork';
import type { Kraken } from './kraken';
import type { PlayerSkiff } from './entities';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Run = Generator<undefined, void, void>;
export type Part = 'ice' | 'deep' | 'head';
export type Blow = 'slam' | 'sweep' | 'stab' | 'clap' | 'ring' | 'rift' | 'throw' | 'volley' | 'jet' | 'whirl' | 'leap' | 'burst' | 'grab' | 'lunge' | 'night' | 'rush';
export const BEAST = {
  /** Hits that the crystals on its arms, under the ice and in its head take, and how large they are. */
  arm: { hp: 46, size: 2.5 },
  sunk: { hp: 30, size: 3.2 },
  head: { hp: 64, size: 2.9 },
  /** Seconds that its head is bare. */
  bare: 10.5,
  /** What each blow costs. */
  hurt: { slam: 17, sweep: 15, stab: 14, clap: 17, ring: 13, rift: 12, throw: 14, volley: 0, jet: 0, whirl: 15, leap: 20, burst: 20, grab: 0, lunge: 17, night: 0, rush: 0 } as Record<Blow, number>,
  /** What an arm's own crystal takes when that arm is parried. */
  parried: 6,
  squeeze: 5,
  fling: 12,
} as const;
/** The arms that carry a crystal, from the front backward on both sides, and along which bone it sits. */
const CROWNED = [0, 7, 2, 5] as const,
  SEAT = 9;
const S = BULK,
  R = LONG * S * 0.97,
  /** How far from the middle of the ring it goes, and how far its arms do. */
  ROOM = 138,
  STONES = 238,
  /** How high its body is over the ice while it stands on its arms. */
  TALL = 42,
  /** How large the hole is that it breaks, to the first one. */
  GAP = 0.66;
/** Where on its head they sit: seen from in front, in toward the middle of it. */
const SEATS: readonly (readonly [from: THREE.Vector3, to: THREE.Vector3])[] = [
  [V(0, 104, 90), V(0, 94, -20)],
  [V(-70, 122, 60), V(-12, 104, -14)],
  [V(70, 122, 60), V(12, 104, -14)],
];
/** How near the ship it comes for what its arms do. */
const REACH = 126;
/** Seconds from when a blow strikes until it is where the ship is, for those that come all at once. */
const LANDS: Partial<Record<Blow, number>> = { slam: 0.17, sweep: 0.3, stab: 0.11, clap: 0.2, ring: 0.24 };
/** How long before that an arm stops following the ship. */
const BLIND = 0.27;
/** How far behind a ship that has just rolled or boosted it comes down. */
const LOST = 36;
/** What is about to reach the ship: in how many seconds, and how many before that a roll gets one out of it. */
export interface Threat {
  tti: number;
  win: number;
}
interface Rock {
  readonly block: Block;
  state: 'none' | 'held' | 'flying';
  arm: number;
  t: number;
  hp: number;
}

export class Beast {
  on = false;
  part: Part = 'ice';
  readonly arms: SandMark[] = CROWNED.map(() => mark(13, 340));
  readonly sunk: SandMark[] = DEPTHS.map(() => mark(11, 210));
  readonly head: SandMark[] = SEATS.map(() => mark(13, 460));
  /** Which way the ones on its head look. */
  readonly ways = SEATS.map(() => new THREE.Quaternion());
  private readonly sits = CROWNED.map(() => V(0, 1, 0));
  private seats: { at: THREE.Vector3; n: THREE.Vector3 }[] = [];
  readonly rocks: Rock[] = [];
  /** How much longer than usual it waits between blows. */
  calm = 1;
  /** Seconds for which its head is still bare, and whether it has put the light out. */
  open = 0;
  night = false;
  /** The ship is in its grip, for so many seconds, and whether that is the way down, which nothing helps against. */
  held = 0;
  dragged = false;
  /** Its arm that is stuck in the ice. */
  stuck = -1;
  /** Seconds since it has been up. */
  t = 0;
  private script: Run | null = null;
  private readonly blows: { arm: number; run: Run }[] = [];
  private dt = 0;
  private ship!: PlayerSkiff;
  /** Seconds for which it has lost the ship, which rolled or boosted out of its sight. */
  private slip = 0;
  /** On which side of the ship that is which has just lost it: the one it doesn't roll to. */
  private past = 1;
  private dodgeWas = 99;
  /** What is on its way: the blows that have been announced, and the nearest of all there is at this moment. */
  private readonly due: { t: number; blind: number; win: number }[] = [];
  private readonly soon: Threat = { tti: 9, win: 0 };
  private side = 1;
  private tall = 0;
  private slow = 1;
  private readonly nod = V();
  private shaken = false;
  private turn = 0;
  private perkT = 0;
  /** How often it has come up since it went on, so that it does not do that all the time, or never. */
  private stay = 0;
  private bled = 0;
  private readonly was = new Float32Array(ARMS * BONES * 3);
  private seen = false;
  /** One has been cut short: what it had in hand is dropped. */
  onTell: (blow: Blow, at: THREE.Vector3, secs: number) => void = () => {};
  /** It strikes, and it lands. */
  onStrike: (blow: Blow, at: THREE.Vector3) => void = () => {};
  onLand: (blow: Blow, at: THREE.Vector3, from: THREE.Vector3) => void = () => {};
  onHit: (way: THREE.Vector3, much: number, push: number, blow: Blow) => void = () => {};
  /** A blow went by close to somebody who had just got out of its way. */
  onDodged: () => void = () => {};
  /** An arm has come down on a ship in the middle of its roll, and is thrown back. */
  onParry: (at: THREE.Vector3) => void = () => {};
  /** It goes under, comes up, or has let go of its ink, got its breath back or put the light out. */
  onDive: (at: THREE.Vector3) => void = () => {};
  onUp: (at: THREE.Vector3) => void = () => {};
  onBare: () => void = () => {};
  onInk: (dark: boolean) => void = () => {};
  onDawn: () => void = () => {};
  onFlare: (n: number) => void = () => {};
  onPant: () => void = () => {};
  onTrail: (at: THREE.Vector3, v: THREE.Vector3) => void = () => {};
  onRun: (at: THREE.Vector3) => void = () => {};
  onRock: (b: Block, at: THREE.Vector3, v: THREE.Vector3) => void = () => {};
  onGrab: (down: boolean) => void = () => {};
  onSqueeze: (n: number) => void = () => {};
  onLet: (rolled: boolean) => void = () => {};
  onBreak: (part: Part, i: number, at: THREE.Vector3, left: number) => void = () => {};
  onRoar: (k: number) => void = () => {};

  constructor(
    private readonly field: Icefield,
    private readonly kraken: Kraken,
    private readonly ice: Breakout,
    private readonly spikes: IceSpikes,
    private readonly ink: Inkwork,
  ) {
    for (let i = 0; i < THROWN; i++) this.rocks.push({ block: field.ice.put('hulk', 0, 0, 0, { size: 0.26, clear: 0.85, loose: true }), state: 'none', arm: 0, t: 0, hp: 0 });
    for (const r of this.rocks) r.block.on = false;
  }
  private of(part: Part) {
    return part === 'ice' ? this.arms : part === 'deep' ? this.sunk : this.head;
  }
  left(part: Part = this.part) {
    return this.of(part).filter(m => m.hp > 0).length;
  }
  health(part: Part = this.part) {
    const m = this.of(part);
    return m.reduce((n, k) => n + Math.max(0, k.hp), 0) / (m.length * BEAST[part === 'ice' ? 'arm' : part === 'deep' ? 'sunk' : 'head'].hp);
  }
  get marks(): readonly SandMark[] {
    return [...this.arms, ...this.sunk, ...this.head];
  }

  /* ---------- coming and going ---------- */
  /** From the start, or from where it was: `hp` is what was left of each crystal. */
  begin(hp: readonly number[] | null = null) {
    const { kraken: k } = this;
    this.seats = this.seats.length ? this.seats : SEATS.map(([a, b]) => k.on3(a, b));
    this.marks.forEach((m, i) => Object.assign(m, { hp: hp?.[i] ?? (i < 4 ? BEAST.arm.hp : i < 7 ? BEAST.sunk.hp : BEAST.head.hp), hit: 0, alive: false }));
    DEPTHS.forEach(([r, a], i) => {
      const { ring } = this.field,
        m = this.sunk[i];
      m.pos.set(ring.x + Math.sin(a) * r, 0, ring.z + Math.cos(a) * r);
      m.pos.y = (this.field.water?.bed(m.pos.x, m.pos.z) ?? SEA - 60) + 11;
    });
    this.part = this.left('ice') ? 'ice' : this.left('deep') ? 'deep' : 'head';
    this.on = true;
    this.field.tight = true;
    this.cut();
    this.t = this.open = this.stay = this.turn = 0;
    this.night = this.shaken = false;
    CROWNED.forEach((a, i) => (k.mine[a] = this.arms[i].hp > 0 ? 0 : 1));
    k.up = 1;
    k.low = 0;
    k.loose = false;
    if (k.pose === 'rise') {
      k.pose = 'haul';
      k.high = 0;
    }
    this.script = null;
  }
  reset() {
    this.on = false;
    this.cut();
    this.night = this.field.tight = false;
    this.open = 0;
    for (const m of this.marks) m.alive = false;
    this.ink.clear();
    this.spikes.clear();
  }
  /** Whatever it is doing it stops. */
  cut() {
    this.script = null;
    this.blows.length = 0;
    this.stuck = -1;
    this.held = 0;
    this.dragged = this.seen = false;
    this.slow = 1;
    this.tall = 0;
    this.after = false;
    this.postT = 0;
    this.nod.set(0, 0, 0);
    this.kraken.swell = 0;
    for (const r of this.kraken.reaches) {
      r.hard = false;
      r.hot = r.hug = 0;
    }
    for (const r of this.rocks) this.drop(r);
    this.due.length = 0;
    this.soon.tti = 9;
  }
  /** What the ship has to get out of next, or null: for the mark round it, which is the same as the one for shots. */
  get threat(): Threat | null {
    const s = this.ship;
    return !this.on || !s || this.soon.tti > 1.3 || this.held || s.dead || s.safe > 0.05 || s.phased ? null : this.soon;
  }
  /** An arm that has been announced will be there in so many seconds. */
  private warn(blow: Blow, secs: number, win = this.ship.st.rollWindow) {
    this.due.push({ t: secs + LANDS[blow]!, blind: BLIND + LANDS[blow]!, win });
  }
  /** Something that does not follow the ship, so that only a roll in the right moment goes through it. Asked for anew each frame. */
  private comes(tti: number, win = this.ship.st.rollSafe - 0.08) {
    if (tti >= this.soon.tti || tti < 0) return;
    this.soon.tti = tti;
    this.soon.win = win;
  }
  /** The nearest of them all. Whoever has just got out of sight of an arm is not followed by it any more, if it strikes before it has found them again. */
  private near1(dt: number) {
    const { due, soon, ship: s, kraken: k } = this;
    for (let i = due.length - 1; i >= 0; i--) {
      const d = due[i];
      if ((d.t -= dt) < -0.08 || (this.slip > 0 && d.t - this.slip < d.blind)) {
        due.splice(i, 1);
        continue;
      }
      // where the ship is going it has to reach, too
      const x = s.pos.x + s.vel.x * d.t - k.at.x,
        z = s.pos.z + s.vel.z * d.t - k.at.z;
      if (d.t >= soon.tti || Math.hypot(x, z) > R + 22 || s.pos.y > SEA + 165) continue;
      soon.tti = Math.max(0, d.t);
      soon.win = d.win;
    }
  }

  /* ---------- every moment ---------- */
  update(dt: number, ship: PlayerSkiff, going: boolean) {
    const { kraken: k } = this;
    if (!this.on) return;
    this.ship = ship;
    this.dt = dt;
    this.t += dt;
    if (ship.dodgeT < this.dodgeWas) {
      this.slip = 0.62;
      this.past = ship.vel.x * (ship.pos.z - this.kraken.at.z) + ship.vel.z * (this.kraken.at.x - ship.pos.x) > 0 ? -1 : 1;
    }
    else this.slip = Math.max(0, this.slip - dt);
    this.dodgeWas = ship.dodgeT;
    for (const m of this.marks) m.hit = Math.max(0, m.hit - dt * 5);
    for (const r of k.reaches) if (!this.blows.some(b => k.reaches[b.arm] === r)) this.ease(r, dt);
    this.soon.tti = 9;
    if (k.up > 0 && !k.loose) this.mind(dt);
    if (going) {
      this.script ??= this.main();
      if (this.script.next().done) this.script = this.main();
      for (let i = this.blows.length - 1; i >= 0; i--) {
        const b = this.blows[i];
        if (b?.run.next().done) this.blows.splice(this.blows.indexOf(b), 1);
      }
    } else if (ship.dead && this.held) this.let(true);
    this.ink.update(dt, ship, _a.copy(k.at).setY(SEA + k.high + 70));
    for (const r of this.rocks) this.fly(r, dt);
    this.look(dt);
    this.near1(dt);
    this.touch();
    this.seat();
  }
  private ease(r: Kraken['reaches'][number], dt: number) {
    r.k = Math.max(0, r.k - dt * 1.9);
    r.hot = Math.max(0, r.hot - dt * 3);
    r.hug = Math.max(0, r.hug - dt * 4);
    r.hard = false;
  }
  /** Its skin: under ink unless that has run off, black in the night it has made. */
  private look(dt: number) {
    const { kraken: k, open, night } = this,
      head = this.part === 'head';
    k.skin.x = damp(k.skin.x, open > 0 ? 0 : night ? 1 : head ? 0.86 : 0.1, open > 0 ? 7 : 2.4, dt);
    k.skin.y = damp(k.skin.y, 0, 4, dt);
    k.skin.w = damp(k.skin.w, open > 0 ? 0.14 : 0, 6, dt);
    k.skin.z = damp(k.skin.z, this.rings + (night ? 0.5 : 0.08), this.rings > 1 ? 30 : 7, dt);
    k.fury = damp(k.fury, open > 0 ? 1 : 0.4 + 0.25 * (4 - this.left('ice')) * 0.25, 4, dt);
    k.lids = damp(k.lids, open > 0 ? 0.5 : 1, 5, dt);
  }
  /** How brightly all of its rings burn, for what it does with all of itself. */
  private rings = 0;
  /** Where its crystals are, and which can be got at. */
  private seat() {
    const { kraken: k, field } = this,
      up = k.up > 0 && !k.loose && !field.below && k.high > -20;
    this.arms.forEach((m, i) => {
      const a = CROWNED[i];
      k.bone(a, SEAT, m.pos);
      k.bone(a, SEAT + 1, _a).sub(m.pos).normalize();
      // wherever the arm turns, it is on the side that looks at the ship
      _b.subVectors(this.ship.pos, m.pos).normalize().addScaledVector(UP, 0.35);
      _b.addScaledVector(_a, -_b.dot(_a)).normalize();
      this.sits[i].lerp(_b, 1 - Math.exp(-5 * this.dt)).normalize();
      m.pos.addScaledVector(this.sits[i], THICK * (1 - SEAT / BONES) ** 0.78 * S + 2.4);
      m.alive = m.hp > 0 && this.on && up && m.pos.y > SEA - 2;
    });
    this.sunk.forEach(m => (m.alive = m.hp > 0 && this.part === 'deep' && field.below));
    this.head.forEach((m, i) => {
      const s = this.seats[i];
      m.pos.copy(s.at).addScaledVector(s.n, 6).applyMatrix4(k.root.matrixWorld);
      this.ways[i].setFromUnitVectors(UP, _a.copy(s.n).transformDirection(k.root.matrixWorld));
      m.alive = m.hp > 0 && this.part === 'head' && this.open > 0 && up;
    });
  }

  /* ---------- who is hit ---------- */
  private hit(blow: Blow, way: THREE.Vector3, push = 46) {
    const s = this.ship;
    if (s.dead || s.safe > 0 || s.phased || this.held) return false;
    this.onHit(way, BEAST.hurt[blow], push, blow);
    return true;
  }
  /** Every arm that strikes, and whatever it went through between the last moment and this one. */
  private touch() {
    const { kraken: k, ship: s, was } = this,
      p = s.pos;
    for (const b of this.blows) {
      const r = k.reaches[b.arm];
      for (let i = 2; r.hard && this.seen && i < BONES; i++) {
        const o = (b.arm * BONES + i) * 3;
        k.bone(b.arm, i, _c);
        k.bone(b.arm, i - 1, _d);
        _a.set(was[o], was[o + 1], was[o + 2]);
        _b.set(was[o - 3], was[o - 2], was[o - 1]);
        if (Math.min(_c.distanceToSquared(p), _a.distanceToSquared(p)) > (40 + _a.distanceTo(_c)) ** 2) continue;
        let best = 1e9;
        for (let n = 0; n <= 12; n++) {
          _e.lerpVectors(_a, _c, n / 12);
          _f.lerpVectors(_b, _d, n / 12).sub(_e);
          const q = clamp(_g.subVectors(p, _e).dot(_f) / (_f.lengthSq() || 1), 0, 1);
          best = Math.min(best, _g.addScaledVector(_f, -q).length());
        }
        if (best > THICK * S * (1 - i / BONES) ** 0.78 + (s.parryT > 0 ? 13 : 6)) continue;
        _g.subVectors(_c, _a);
        if (_g.lengthSq() < 0.01) _g.subVectors(p, k.at);
        if (s.parryT > 0) {
          // on a ship in the middle of its roll it is thrown back, as a shot is
          r.hard = false;
          k.knock(b.arm, i, _g.setLength(-190).setY(70));
          this.dodgedT = this.t;
          this.balked = true;
          this.onParry(_e.copy(p).lerp(_c, 0.4));
          const m = CROWNED.indexOf(b.arm as 0);
          if (m >= 0) this.hurt(this.arms[m], BEAST.parried);
        } else if (this.hit(this.doing, _g.setY(_g.y * 0.3).normalize())) r.hard = false;
        else if (s.dodgeT < 1) this.dodge();
        break;
      }
    }
    for (let a = 0; a < ARMS; a++) for (let i = 0; i < BONES; i++) k.bone(a, i, _a).toArray(was, (a * BONES + i) * 3);
    this.seen = k.up > 0;
  }
  private doing: Blow = 'slam';
  private dodgedT = -9;
  /** An arm has just been parried: that breaks what it does with all of them. */
  private balked = false;
  private dodge() {
    if (this.t - this.dodgedT < 1.2) return;
    this.dodgedT = this.t;
    this.onDodged();
  }
  /** Whether the ship will be there, so many seconds from now. */
  private over(at: THREE.Vector3, r: number, high: number, secs: number) {
    const { pos: p, vel: v } = this.ship;
    return Math.hypot(p.x + v.x * secs - at.x, p.z + v.z * secs - at.z) < r && p.y + v.y * secs < SEA + high;
  }
  /** Something round that goes off at a place. */
  private blast(blow: Blow, at: THREE.Vector3, r: number, high: number, push = 70) {
    const p = this.ship.pos,
      d = Math.hypot(p.x - at.x, p.z - at.z);
    if (d < r && p.y < SEA + high && p.y > SEA - 30) return this.hit(blow, _a.set(p.x - at.x, d * 0.5 + 1, p.z - at.z).normalize(), push);
    if (d < r + 45 && this.ship.dodgeT < 1.4) this.dodge();
    return false;
  }

  /* ---------- what comes after what ---------- */
  private *main(): Run {
    const { field } = this;
    if (this.shaken) {
      this.shaken = false;
      yield* this.recoil();
    }
    if (this.part === 'ice' && !this.left('ice')) this.part = 'deep';
    if (this.part === 'deep' && !this.left('deep')) {
      yield* this.emerge();
      this.part = 'head';
    }
    if (this.part === 'deep') return yield* this.deep();
    // whoever goes down there of their own accord is hunted there too
    if (field.below) return yield* this.below();
    if (this.kraken.up <= 0 || this.kraken.loose) yield* this.burst();
    yield* this.part === 'ice' ? this.onIce() : this.last();
  }
  private *onIce(): Run {
    const freed = 4 - this.left('ice');
    if (this.t < 2) yield* this.rest(1.6);
    if (++this.stay > 3 + (freed ? 0 : 1)) {
      this.stay = 0;
      yield* this.hunt(freed > 1);
      return;
    }
    yield* this.rest([2.1, 1.8, 1.5, 1.3][freed]);
    // what it can do gets more with each arm it loses
    const close: readonly (() => Run)[] = [
        () => this.slam(),
        () => this.sweep(),
        () => this.stabs(freed > 1 ? 3 : 2),
        () => this.volley(),
        ...(freed > 0 ? [() => this.clap(), () => this.ring()] : []),
        ...(freed > 1 ? [() => this.rift(2), () => this.slams(2)] : []),
        ...(freed > 2 ? [() => this.jet(), () => this.slams(3)] : []),
      ],
      long: readonly (() => Run)[] = [() => this.volley(), () => this.heave(), () => this.rift(1 + Math.min(2, freed)), ...(freed > 1 ? [() => this.jet()] : [])],
      n = this.turn++;
    // every third comes from where it is. For the others it has to get to the ship first, and if it doesn't it is one of those after all
    if (n % 3 !== 2) yield* this.close();
    if (n % 3 === 2 || this.away() > R - 4) yield* long[((n / 3) | 0) % long.length]();
    else yield* close[(n - ((n / 3) | 0)) % close.length]();
    this.leave();
  }
  /** Its head: three parts, each of which ends with something large that leaves it out of breath. */
  private *last(): Run {
    const broke = 3 - this.left('head'),
      far = () => this.away() > R - 4,
      one = function* (this: Beast, a: () => Run, b: () => Run): Run {
        if (a !== b) yield* this.close();
        yield* (far() ? b : a)();
        this.leave();
        yield* this.rest([1.9, 1.6, 1.3][broke]);
      }.bind(this);
    if (broke === 0) {
      yield* one(() => this.stabs(3), () => this.heave());
      yield* this.volley();
      yield* this.rest(1.2);
      yield* one(() => this.slams(2), () => this.rift(3));
      yield* this.leap(false);
    } else if (broke === 1) {
      yield* this.jet();
      yield* this.rest(1);
      yield* one(() => this.clap(), () => this.rift(3));
      yield* this.blackout(3);
    } else {
      yield* one(() => this.whirl(), () => this.volley());
      yield* this.leap(true);
      yield* this.hunt(true);
      yield* one(() => this.grab(), () => this.rift(3));
      yield* this.blackout(2);
    }
    yield* this.tired();
  }
  private away() {
    const p = this.ship.pos,
      { at } = this.kraken;
    return Math.hypot(p.x - at.x, p.z - at.z);
  }
  /** `each` may end it early by saying so. */
  private *for(secs: number, each: (k: number, t: number) => unknown = () => {}): Run {
    for (let t = 0; t < secs; ) {
      t += this.dt;
      if (each(Math.min(1, t / secs), t) === true) return;
      yield;
    }
  }
  /** About its own ways, for a while. */
  private *rest(secs: number): Run {
    // (at its back one has more time)
    secs *= this.calm * (this.behind() > 1.7 ? 1.5 : 1);
    yield* this.for(secs, () => this.walk());
  }
  /** On its arms over the ice, hauling itself on in pulls. `pace` is how fast it may be. Left to itself it keeps away from the ship and goes about its own ways (`post`), and only while it is `after` it does it come close. */
  private walk(pace = 42) {
    const { kraken: k, dt, ship, field } = this,
      p = ship.pos,
      { ring } = field,
      far = this.away(),
      // (and nobody runs off in the middle of a blow)
      on = this.after || this.blows.length > 0;
    k.pose = 'haul';
    k.climb = 0;
    if (on) {
      const a = Math.atan2(k.at.x - p.x, k.at.z - p.z) + this.side * 0.35;
      _a.set(p.x + Math.sin(a) * REACH, 0, p.z + Math.cos(a) * REACH).sub(ring).setY(0);
      _a.clampLength(0, ROOM).add(ring);
    } else {
      if ((this.postT -= dt) < 0 || Math.hypot(p.x - this.post.x, p.z - this.post.z) < 120) this.settle();
      _a.copy(this.post);
      if (pace > 20 && far < 130) pace = Math.max(pace, 62);
    }
    _a.sub(k.at).setY(0);
    const d = _a.length(),
      v = (on ? lerp(pace, Math.max(pace, 78), smooth(170, 230, far)) : pace) * smooth(2, 46, d) * (0.72 + 0.4 * Math.sin(this.t * 3.4)) * this.slow;
    _a.multiplyScalar(v / Math.max(d, 1));
    k.go.x = damp(k.go.x, _a.x, 2.6, dt);
    k.go.z = damp(k.go.z, _a.z, 2.6, dt);
    k.at.addScaledVector(k.go, dt);
    _b.subVectors(k.at, ring).setY(0);
    if (_b.length() > ROOM) k.at.copy(ring).add(_b.setLength(ROOM)).setY(SEA);
    k.high = damp(k.high, TALL + this.tall + 4 * Math.sin(this.t * 3.4 + 1) * smooth(0, 30, k.go.length()) + 3 * Math.sin(this.t * 1.3), 4, dt);
    k.lean.copy(UP).addScaledVector(k.go, 0.006).add(this.nod);
    this.perks(dt);
  }
  /** It is going for the ship. */
  private after = false;
  private readonly post = V();
  private postT = 0;
  /** Somewhere else to be: far from the ship, and not past it. */
  private settle() {
    const { kraken: k, ship } = this,
      { ring } = this.field,
      p = ship.pos;
    this.postT = rand(3.5, 7);
    let best = -1e9;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + rand(0.5),
        r = rand(50, ROOM);
      _b.set(ring.x + Math.sin(a) * r, SEA, ring.z + Math.cos(a) * r);
      const n = Math.min(250, Math.hypot(_b.x - p.x, _b.z - p.z)) - 0.3 * _b.distanceTo(k.at) - (_c.addVectors(_b, k.at).multiplyScalar(0.5).sub(p).setY(0).length() < 90 ? 120 : 0) + rand(0, 40);
      if (n > best) {
        best = n;
        this.post.copy(_b);
      }
    }
  }
  /** Which way the ship is from it, and how far round from where it faces. */
  private bearing() {
    return Math.atan2(this.ship.pos.x - this.kraken.at.x, this.ship.pos.z - this.kraken.at.z);
  }
  private behind() {
    return Math.abs(wrapAngle(this.bearing() - this.kraken.yaw));
  }
  /** When it next looks where the ship is, and how long it has had it at its back. */
  private lookT = 0;
  private backT = 0;
  /** It doesn't turn with the ship. Now and then it looks where that has got to and turns there, in its own time, or where it is going itself; somebody at its back it notices after a while. */
  private mind(dt: number) {
    const { kraken: k } = this;
    k.facing ??= k.yaw;
    this.backT = this.open <= 0 && this.behind() > 1.7 ? this.backT + dt : 0;
    this.lookT -= dt;
    if (this.lookT > 0 && this.backT < this.slowly) return;
    const back = this.backT > 0;
    this.lookT = rand(3, 8);
    this.slowly = rand(3, 5.5);
    this.backT = 0;
    k.spin = back ? rand(0.5, 0.95) : rand(0.18, 0.6);
    k.facing = !back && !this.after && k.go.length() > 15 && Math.random() < 0.35 ? Math.atan2(k.go.x, k.go.z) : this.bearing() + rand(-0.45, 0.45);
  }
  private slowly = 3;
  /** It turns to the ship, for what it can only do in front of itself. */
  private front(spin = 1.3) {
    const { kraken: k } = this;
    k.facing = this.bearing();
    k.spin = spin;
    this.lookT = Math.max(this.lookT, 1.5);
    this.backT = 0;
  }
  /** It closes in: it ducks, its rings light up, and then it comes, as fast as it can for a moment. Whoever is quick is not caught up with. */
  private *close(): Run {
    const { kraken: k } = this;
    if (this.away() < REACH + 15) return void (this.after = true);
    this.onTell('rush', k.at, 0.55);
    // (it runs to any side as well as forward, and only now and then turns to the ship for it)
    const turn = Math.random() < 0.35,
      way = this.bearing();
    yield* this.for(0.55, q => {
      if (turn) this.front(1.1);
      this.tall = -20 * smooth(0, 0.7, q);
      this.rings = 1.3 * q;
      this.nod.set(Math.sin(way), 0, Math.cos(way)).multiplyScalar(-0.25 * q);
      this.walk(6);
    });
    this.after = true;
    yield* this.for(2.1, (q, t) => {
      if (turn) this.front(0.8);
      this.tall = -12 * (1 - q);
      this.rings = 1.3 * (1 - q);
      this.nod.multiplyScalar(Math.exp(-5 * this.dt));
      this.walk(104);
      return t > 0.3 && this.away() < REACH + 12;
    });
    this.tall = this.rings = 0;
  }
  /** And lets one be again. */
  private leave() {
    this.after = false;
    this.settle();
  }
  /** Two or three of its arms are up and look for the ship: the ones that are nearest to it, and not always the same. */
  private perks(dt: number) {
    const { kraken: k } = this;
    if ((this.perkT -= dt) > 0) return;
    this.perkT = rand(1.6, 3);
    const a = [0, 7, 1, 6, 2, 5, 3, 4].map(i => ({ i, by: this.off(i) - (CROWNED.some((c, n) => c === i && this.arms[n].hp > 0) ? 0.9 : 0) + rand(0, 0.5) })).sort((x, y) => x.by - y.by);
    k.perk.fill(0);
    for (const { i } of a.slice(0, this.night ? 4 : 3)) k.perk[i] = 1;
  }
  /** How far round from where the ship is an arm grows. */
  private off(a: number) {
    const { kraken: k, ship } = this;
    return Math.abs(wrapAngle(Math.atan2(ship.pos.x - k.at.x, ship.pos.z - k.at.z) - k.grows(a)));
  }

  /* ---------- its arms ---------- */
  /** The arm that is best for it, and which has nothing else to do. Those that are free again strike at nobody. */
  private pick(crowned = 0.8) {
    const { kraken: k } = this;
    let best = -1,
      least = 1e9;
    for (let a = 0; a < ARMS; a++) {
      if (k.mine[a] > 0 || this.blows.some(b => b.arm === a) || k.reaches[a].k > 0.3) continue;
      const n = this.off(a) - (CROWNED.some((c, i) => c === a && this.arms[i].hp > 0) ? crowned : 0) + rand(0, 0.35);
      if (n < least) [best, least] = [a, n];
    }
    return best;
  }
  private also(arm: number, run: Run) {
    if (arm >= 0) this.blows.push({ arm, run });
  }
  private *while(on: () => boolean): Run {
    while (on()) {
      this.walk(20);
      yield;
    }
  }
  /** Follows where the ship will be in `ahead` seconds, as long as `on`. If it has just lost it, it goes for where that is no longer. */
  private track(aim: THREE.Vector3, ahead: number, rate: number, on = true) {
    const s = this.ship;
    if (this.slip > 0) {
      // (beside it as seen from the octopus, as an arm lies all the way from there to where it comes down)
      _h.set(s.pos.z - this.kraken.at.z, 0, this.kraken.at.x - s.pos.x).setLength(LOST * this.past).add(s.pos);
      return void aim.lerp(_h, 1 - Math.exp(-16 * this.dt));
    }
    if (on) aim.lerp(_h.copy(s.pos).addScaledVector(s.vel, ahead), 1 - Math.exp(-rate * this.dt));
  }
  /** Which way an arm has to be held so that it comes down on `q`. It first goes out the way it grows, and turns from there (`held` in kraken.ts), which puts it a little to that side. */
  private toward(a: number, q: THREE.Vector3) {
    const k = this.kraken;
    k.bone(a, 0, _h);
    const az = Math.atan2(q.x - _h.x, q.z - _h.z),
      off = wrapAngle(az - k.grows(a)),
      turn = R * (0.08 + 0.05 * Math.abs(off));
    return az + Math.atan2(turn * Math.sin(off), Math.max(60, Math.hypot(q.x - _h.x, q.z - _h.z) - turn));
  }
  private room(a: number, az: number) {
    return roomFor(this.kraken, a, az, this.field.ring);
  }
  private arm(a: number, line: boolean) {
    const r = this.kraken.reaches[a];
    r.line = line;
    r.quick = 0.7;
    r.long = 1;
    r.hug = 0;
    r.hard = false;
    return r;
  }
  private *slam(a = this.pick(1), wind = 1.15, late = 0): Run {
    this.also(a, this.slammed(a, wind, late));
    yield* this.while(() => this.blows.length > 0);
  }
  private *slams(n: number): Run {
    for (let i = 0; i < n; i++) {
      const a = this.pick();
      this.also(a, this.slammed(a, 1.1, 0, i === n - 1));
      for (let t = 0; t < 0.85; t += this.dt) {
        this.walk(24);
        yield;
      }
    }
    yield* this.while(() => this.blows.length > 0);
  }
  /** Up over the ship, and down on it with all of its length. */
  private *slammed(a: number, wind: number, late = 0, stay = true): Run {
    const { kraken: k, ship } = this;
    if (late) yield* this.for(late);
    const r = this.arm(a, true),
      aim = ship.pos.clone();
    r.az = this.toward(a, aim);
    this.onTell('slam', k.at, wind);
    this.warn('slam', wind);
    yield* this.for(wind, (q, t) => {
      const on = t < wind - 0.27;
      this.track(aim, wind - t + 0.16, 8, on);
      r.az += clamp(wrapAngle(this.toward(a, aim) - r.az), -2.8 * this.dt, 2.8 * this.dt);
      r.long = this.room(a, r.az);
      r.k = Math.min(1, t / 0.45);
      r.el = lerp(0.5, 1.28, 1 - (1 - q) ** 2);
      r.bend = lerp(-0.5, 0.95, smooth(0.2, 1, q));
      r.hot = on ? 0.2 + 0.7 * q : 1.9;
      this.slow = 1 - 0.7 * q;
      this.nod.set(-Math.sin(r.az), 0, -Math.cos(r.az)).multiplyScalar(0.28 * q);
    });
    this.onStrike('slam', ship.pos);
    this.doing = 'slam';
    r.hard = true;
    r.quick = 1.8;
    yield* this.for(0.25, q => {
      // (to where it has aimed, however it is moving itself)
      r.az += clamp(wrapAngle(this.toward(a, aim) - r.az), -2.8 * this.dt, 2.8 * this.dt);
      r.el = lerp(1.28, -0.62, q ** 1.7);
      r.bend = lerp(0.95, 0.42, q);
      this.nod.set(Math.sin(r.az), 0, Math.cos(r.az)).multiplyScalar(0.3 * q);
    });
    const from = k.bone(a, 4, V()).setY(SEA),
      to = k.bone(a, 0, V()).setY(SEA);
    to.x += Math.sin(r.az) * R * r.long;
    to.z += Math.cos(r.az) * R * r.long;
    this.spikes.row(from, to, 15, 0.1);
    this.onLand('slam', to, from);
    // (its end comes down a little after the rest of it)
    yield* this.for(0.2);
    r.hard = false;
    // it is stuck there, by its suckers
    const mine = CROWNED.indexOf(a as 0),
      crown = mine >= 0 && this.arms[mine].hp > 0;
    if (crown) this.stuck = a;
    yield* this.for(stay ? (crown ? 2.5 : 1) : 0.7, (q, t) => {
      r.hot = Math.max(0, 1.2 - t * 2);
      r.bend = 0.4 + 0.16 * Math.sin(t * 13) * smooth(0.3, 1, q);
      this.nod.multiplyScalar(Math.exp(-2 * this.dt));
    });
    if (this.stuck === a) this.stuck = -1;
    this.slow = 1;
  }
  /** Low over the ice, or as high as the ship is, and round. */
  private *sweep(): Run {
    const a = this.pick(0);
    this.also(a, this.swept(a));
    yield* this.while(() => this.blows.length > 0);
  }
  private *swept(a: number): Run {
    const { kraken: k, ship } = this;
    if (a < 0) return;
    const r = this.arm(a, true),
      aim = ship.pos.clone(),
      side = Math.random() < 0.5 ? -1 : 1,
      wind = 1.05;
    let az = this.toward(a, aim),
      lost = 0;
    r.az = az;
    this.onTell('sweep', k.at, wind);
    this.warn('sweep', wind);
    const high = () => {
      k.bone(a, 0, _h);
      // over whoever it has lost, or under them if they are high up already
      return Math.atan2(clamp(aim.y, SEA + 7, SEA + 130) - _h.y, Math.max(40, Math.hypot(aim.x - _h.x, aim.z - _h.z))) + lost * (aim.y > SEA + 60 ? -0.42 : 0.42);
    };
    yield* this.for(wind, (q, t) => {
      const on = t < wind - 0.24;
      this.track(aim, 0.3, 8, on);
      if (this.slip > 0) lost = Math.min(1, lost + this.dt * 9);
      else if (on) lost = Math.max(0, lost - this.dt * 4);
      az = this.toward(a, aim);
      r.az = az - side * 1.3 * smooth(0, 0.75, q);
      r.el = high() + 0.1 * q;
      r.bend = 0.35 * Math.sin(q * 3);
      r.k = Math.min(1, t / 0.5);
      r.hot = on ? 0.2 + 0.7 * q : 1.9;
      this.slow = 1 - 0.6 * q;
      this.nod.set(Math.cos(az), 0, -Math.sin(az)).multiplyScalar(-side * 0.25 * q);
    });
    this.onStrike('sweep', ship.pos);
    this.doing = 'sweep';
    r.hard = true;
    r.quick = 1.5;
    const el = high();
    yield* this.for(0.66, q => {
      r.az = az + side * lerp(-1.3, 1.45, smooth(0, 1, q) * 0.5 + q * 0.5);
      r.el = el;
      r.bend = 0.05;
      this.nod.multiplyScalar(Math.exp(-5 * this.dt));
      for (const i of [13, 19]) this.onTrail(k.bone(a, i, _h), _a.set(Math.cos(r.az), 0.1, -Math.sin(r.az)).multiplyScalar(side * 60));
    });
    r.hard = false;
    this.slow = 1;
    yield* this.for(0.3);
  }
  /** Coiled up, and then straight through where the ship was going. */
  private *stabs(n: number): Run {
    for (let i = 0; i < n; i++) {
      const a = this.pick(0.2);
      this.also(a, this.stabbed(a, i ? 0.85 : 1.05));
      for (let t = 0; t < (i ? 0.72 : 0.9); t += this.dt) {
        this.walk(34);
        yield;
      }
    }
    yield* this.while(() => this.blows.length > 0);
  }
  private *stabbed(a: number, wind: number): Run {
    const { kraken: k, ship } = this;
    if (a < 0) return;
    const r = this.arm(a, false),
      aim = ship.pos.clone(),
      base = V();
    k.bone(a, BONES - 1, r.to);
    this.onTell('stab', k.at, wind);
    this.warn('stab', wind);
    const back = (q: number) => {
      k.bone(a, 0, base);
      const az = this.toward(a, aim);
      return _b.copy(base).add(_c.set(Math.sin(az), 0, Math.cos(az)).multiplyScalar(lerp(70, 34, q))).setY(base.y + lerp(50, 74, q));
    };
    yield* this.for(wind, (q, t) => {
      const on = t < wind - 0.22;
      this.track(aim, wind - t + 0.1, 10, on);
      r.over = lerp(60, 130, q);
      r.to.lerp(back(smooth(0.3, 1, q)), 1 - Math.exp(-7 * this.dt));
      r.k = Math.min(1, t / 0.4);
      r.hot = on ? 0.2 + 0.7 * q : 1.9;
    });
    this.onStrike('stab', ship.pos);
    this.doing = 'stab';
    r.hard = true;
    r.quick = 2;
    const from = r.to.clone(),
      to = _b.subVectors(aim, base).setLength(Math.min(R, aim.distanceTo(base) + 26)).add(base).clone();
    to.y = Math.max(to.y, SEA + 5);
    yield* this.for(0.15, q => {
      r.to.lerpVectors(from, to, q ** 1.4);
      r.over = lerp(130, 4, q);
    });
    if (to.y < SEA + 16) {
      for (let i = 0; i < 7; i++) this.spikes.add(to.x + rand(-12, 12), to.z + rand(-12, 12), rand(9, 18), rand(0, 0.08), rand(-0.4, 0.4), rand(-0.4, 0.4));
      this.onLand('stab', to, base);
    }
    yield* this.for(0.12);
    r.hard = false;
    yield* this.for(0.22);
  }
  /** Two of them, from both sides, shut on the ship. */
  private *clap(): Run {
    const { kraken: k, ship } = this,
      a = this.pick(0);
    if (a < 0) return;
    this.blows.push({ arm: a, run: this.for(0.01) });
    const b = this.pick(0);
    this.blows.length = 0;
    if (b < 0) return yield* this.slam();
    const pair = [a, b].sort((x, y) => wrapAngle(k.grows(x) - k.grows(y))),
      aim = ship.pos.clone(),
      wind = 1.25,
      arms = pair.map(i => this.arm(i, true));
    let lost = 0;
    for (const i of pair) this.also(i, this.for(wind + 0.75));
    this.onTell('clap', k.at, wind);
    this.warn('clap', wind);
    const set = (wide: number, lift: number) =>
      arms.forEach((r, i) => {
        k.bone(pair[i], 0, _h);
        r.az = Math.atan2(aim.x - _h.x, aim.z - _h.z) + (i ? 1 : -1) * wide;
        r.el = Math.atan2(clamp(aim.y, SEA + 8, SEA + 130) - _h.y, Math.max(40, Math.hypot(aim.x - _h.x, aim.z - _h.z))) + lift + lost * (aim.y > SEA + 60 ? -0.42 : 0.42);
        r.long = this.room(pair[i], r.az);
      });
    yield* this.for(wind, (q, t) => {
      const on = t < wind - 0.25;
      this.track(aim, wind - t + 0.2, 8, on);
      if (this.slip > 0) lost = Math.min(1, lost + this.dt * 9);
      else if (on) lost = Math.max(0, lost - this.dt * 4);
      set(1.25 * smooth(0, 0.7, q), 0.16 * q);
      for (const r of arms) {
        r.k = Math.min(1, t / 0.5);
        r.bend = 0.3 * q;
        r.hot = on ? 0.2 + 0.7 * q : 1.9;
      }
      this.nod.set(Math.sin(arms[0].az + 1.2), 0, Math.cos(arms[0].az + 1.2)).multiplyScalar(-0.22 * q);
      this.walk(18);
    });
    this.onStrike('clap', aim);
    this.doing = 'clap';
    for (const r of arms) {
      r.hard = true;
      r.quick = 1.8;
    }
    yield* this.for(0.26, q => set(lerp(1.25, -0.16, q ** 1.5), 0));
    aim.y += lost * 60;
    this.onLand('clap', aim, k.at);
    yield* this.for(0.16);
    for (const r of arms) r.hard = false;
    this.nod.set(0, 0, 0);
    yield* this.for(0.35, () => this.walk(18));
  }
  /** Both of those in front come down at once, and the ice goes up in a ring that runs outward. */
  private *ring(): Run {
    const { kraken: k, ship } = this,
      pair = [0, 7].map(a => (k.mine[a] > 0 ? (a ? 6 : 1) : a)),
      arms = pair.map(a => this.arm(a, true)),
      wind = 1.3;
    for (const a of pair) this.also(a, this.for(wind + 1.1));
    this.onTell('ring', k.at, wind);
    this.warn('ring', wind, ship.st.rollSafe - 0.08);
    yield* this.for(wind, (q, t) => {
      const az = Math.atan2(ship.pos.x - k.at.x, ship.pos.z - k.at.z);
      arms.forEach((r, i) => {
        r.az = az + (i ? -0.5 : 0.5);
        r.el = lerp(0.6, 1.42, smooth(0, 0.8, q));
        r.bend = -0.5 + 1.2 * q;
        r.k = Math.min(1, t / 0.5);
        r.hot = t < wind - 0.25 ? 0.2 + 0.7 * q : 1.9;
      });
      this.rings = 0.9 * q;
      this.tall = 34 * smooth(0, 0.9, q);
      this.walk(14);
    });
    this.onStrike('ring', k.at);
    this.doing = 'slam';
    for (const r of arms) {
      r.hard = true;
      r.quick = 1.8;
    }
    this.tall = -22;
    yield* this.for(0.24, q => {
      for (const r of arms) {
        r.el = lerp(1.42, -0.5, q ** 1.6);
        r.bend = lerp(0.7, 0.4, q);
      }
      this.walk(0);
      k.high = damp(k.high, TALL - 22, 14, this.dt);
    });
    this.rings = 0;
    for (const r of arms) r.hard = false;
    const c = k.at.clone().setY(SEA);
    this.onLand('ring', c, c);
    yield* this.wave(c, 46, 265);
    this.tall = 0;
  }
  /** What goes out from it then: over it, or through it in a roll. */
  private *wave(c: THREE.Vector3, from: number, to: number): Run {
    const pace = 96,
      p = this.ship.pos;
    this.spikes.ring(c, from, to, pace, 21);
    // one roll is enough for a blow and what it throws up
    let hit = this.ship.dodgeT < 1 && Math.hypot(p.x - c.x, p.z - c.z) < from + 50;
    yield* this.for((to - from) / pace, (_, t) => {
      const d = Math.hypot(p.x - c.x, p.z - c.z),
        { vel } = this.ship;
      if (!hit && p.y < SEA + 24) this.comes((d - from - pace * t - 9) / Math.max(20, pace - ((p.x - c.x) * vel.x + (p.z - c.z) * vel.z) / Math.max(d, 1)));
      if (!hit && Math.abs(d - from - pace * t) < 9 && p.y < SEA + 20 && p.y > SEA - 2) {
        hit = true;
        if (!this.hit('ring', _a.set(p.x - c.x, d * 0.6, p.z - c.z).normalize()) && this.ship.dodgeT < 1) this.dodge();
      }
      if (t > 0.35) this.walk(30);
      else this.walk(0);
    });
  }
  /** It strikes the ice, and points of it run after the ship. */
  private *rift(n: number): Run {
    const { kraken: k, ship } = this,
      a = this.pick(0.1);
    if (a < 0) return;
    const r = this.arm(a, true),
      wind = 0.95;
    this.also(a, this.for(wind + 0.9));
    this.onTell('rift', k.at, wind);
    yield* this.for(wind, (q, t) => {
      r.az = this.toward(a, ship.pos);
      r.el = lerp(0.3, 1.15, q);
      r.bend = -2.2 * q;
      r.long = 0.8;
      r.k = Math.min(1, t / 0.4);
      r.hot = t < wind - 0.25 ? 0.2 + 0.7 * q : 1.9;
      this.walk(20);
    });
    this.onStrike('rift', k.at);
    r.quick = 1.8;
    yield* this.for(0.18, q => {
      r.el = lerp(1.15, -0.7, q ** 1.5);
      r.bend = lerp(-2.2, 0.3, q);
      this.walk(10);
    });
    const from = k.bone(a, 12, V()).setY(SEA);
    this.onLand('rift', from, from);
    const runs = Array.from({ length: n }, (_, i) => this.chase(from, (i - (n - 1) / 2) * 0.75));
    let on = true;
    while (on) {
      on = false;
      for (const q of runs) if (!q.next().done) on = true;
      this.walk(32);
      yield;
    }
  }
  private *chase(from: THREE.Vector3, off: number): Run {
    const p = this.ship.pos,
      h = from.clone(),
      { ring } = this.field;
    let az = Math.atan2(p.x - h.x, p.z - h.z) + off,
      gone = 0,
      hit = false;
    for (let t = 0; t < 3; t += this.dt) {
      const pace = 78 + 16 * t,
        to = _h.copy(p).addScaledVector(this.ship.vel, 0.35);
      if (!this.slip) az += clamp(wrapAngle(Math.atan2(to.x - h.x, to.z - h.z) - az), -1.05 * this.dt, 1.05 * this.dt);
      h.x += Math.sin(az) * pace * this.dt;
      h.z += Math.cos(az) * pace * this.dt;
      if (Math.hypot(h.x - ring.x, h.z - ring.z) > STONES + 40) return;
      for (gone += pace * this.dt; gone > 6.5; gone -= 6.5) {
        this.spikes.add(h.x + rand(-3, 3), h.z + rand(-3, 3), rand(20, 30), 0.02, Math.sin(az) * 0.35 + rand(-0.15, 0.15), Math.cos(az) * 0.35 + rand(-0.15, 0.15));
        for (const k of [-1, 1]) this.spikes.add(h.x + Math.cos(az) * k * rand(6, 10), h.z - Math.sin(az) * k * rand(6, 10), rand(8, 15), 0.05, Math.cos(az) * k * 0.5, -Math.sin(az) * k * 0.5);
        this.onRun(h);
      }
      const d = Math.hypot(p.x - h.x, p.z - h.z),
        near = (Math.sin(az) * (pace * (p.x - h.x)) + Math.cos(az) * (pace * (p.z - h.z))) / Math.max(d, 1) - ((p.x - h.x) * this.ship.vel.x + (p.z - h.z) * this.ship.vel.z) / Math.max(d, 1);
      if (!hit && p.y < SEA + 31 && near > 12) this.comes((d - 11) / near);
      if (!hit && d < 11 && p.y < SEA + 27 && p.y > SEA - 2) {
        hit = true;
        if (!this.hit('rift', _a.set(Math.sin(az), 0.7, Math.cos(az)).normalize()) && this.ship.dodgeT < 1) this.dodge();
      }
      yield;
    }
  }
  /** It pulls a block out of the ice, holds it up, and throws it at where the ship will be. */
  private *heave(): Run {
    const { kraken: k, ship } = this,
      a = this.pick(0.1),
      rock = this.rocks.find(r => r.state === 'none');
    if (a < 0 || !rock) return yield* this.volley();
    const r = this.arm(a, false),
      az = this.toward(a, ship.pos) + 0.5,
      down = k.bone(a, 0, V()).add(_a.set(Math.sin(az) * 92, 0, Math.cos(az) * 92)).setY(SEA + 4),
      up = V();
    this.also(a, this.for(3.1));
    k.bone(a, BONES - 1, r.to);
    yield* this.for(0.6, (q, t) => {
      r.to.lerp(down, 1 - Math.exp(-9 * this.dt));
      r.over = 80;
      r.k = Math.min(1, t / 0.35);
      this.walk(8);
    });
    Object.assign(rock, { state: 'held', arm: a, t: 0, hp: 9 });
    rock.block.broken = false;
    rock.block.on = true;
    rock.block.glow = 0.6;
    this.onTell('throw', down, 1.5);
    const over = (q: number) => up.copy(k.at).add(_b.set(Math.sin(az), 0, Math.cos(az)).multiplyScalar(lerp(70, 30, q))).setY(SEA + k.high + lerp(70, 128, q));
    yield* this.for(1.5, (q, t) => {
      r.to.lerp(over(smooth(0, 0.8, q)), 1 - Math.exp(-5 * this.dt));
      r.over = 40;
      r.hot = t > 1.25 ? 1.9 : 0.2 + 0.6 * q;
      this.nod.set(Math.sin(az), 0, Math.cos(az)).multiplyScalar(-0.3 * q);
      this.walk(8);
    });
    if (rock.state === 'held') {
      const T = clamp(this.away() / 150, 0.75, 1.7),
        aim = _c.copy(ship.pos).addScaledVector(ship.vel, this.slip ? 0 : T * 0.9);
      rock.state = 'flying';
      rock.t = 0;
      rock.block.vel.subVectors(aim, rock.block.at).divideScalar(T);
      rock.block.vel.y += (FALL * T) / 2;
      this.onStrike('throw', rock.block.at);
    }
    r.quick = 1.6;
    yield* this.for(0.3, q => {
      r.to.lerp(_a.copy(ship.pos).sub(k.at).setLength(150).add(k.at), q * 0.5);
      this.nod.multiplyScalar(0.9);
      this.walk(8);
    });
    this.nod.set(0, 0, 0);
    yield* this.for(0.5, () => this.walk());
  }
  private fly(r: Rock, dt: number) {
    if (r.state === 'none') return;
    const b = r.block,
      p = this.ship.pos;
    r.t += dt;
    if (r.state === 'held') {
      this.kraken.bone(r.arm, BONES - 2, _a);
      b.at.lerp(_a, r.t < 0.1 ? 1 : 1 - Math.exp(-30 * dt));
      b.q.setFromEuler(_r.set(0.4, this.t * 0.7, 0.3));
      b.vel.set(0, 0, 0);
    } else {
      b.vel.y -= FALL * dt;
      b.at.addScaledVector(b.vel, dt);
      b.q.setFromEuler(_r.set(this.t * 2.6, this.t * 1.9, 0));
    }
    b.set();
    if (r.state !== 'flying') return;
    _a.subVectors(p, b.at);
    const gap = _a.length(),
      near = _b.subVectors(b.vel, this.ship.vel).dot(_a) / Math.max(gap, 1);
    if (near > 30 && _b.length() * 0.93 < near) this.comes((gap - 14) / near);
    if (b.far(p) < 5.5) {
      this.hit('throw', _a.copy(b.vel).normalize());
      this.smash(r);
    } else if (b.at.y < SEA + 4) {
      for (let i = 0; i < 9; i++) this.spikes.add(b.at.x + rand(-16, 16), b.at.z + rand(-16, 16), rand(8, 17), rand(0, 0.1), rand(-0.4, 0.4), rand(-0.4, 0.4));
      this.onLand('throw', b.at, b.at);
      this.smash(r);
    }
  }
  private smash(r: Rock) {
    this.onRock(r.block, _b.copy(r.block.mid), _c.copy(r.block.vel).multiplyScalar(0.4));
    this.drop(r);
  }
  private drop(r: Rock) {
    r.state = 'none';
    r.block.on = false;
    r.block.vel.set(0, 0, 0);
  }

  /* ---------- its ink ---------- */
  /** Where its ink comes out: under its eyes. */
  private spout(to: THREE.Vector3) {
    return to.set(0, 34, 52).applyMatrix4(this.kraken.root.matrixWorld);
  }
  private *volley(): Run {
    const { kraken: k, ship } = this;
    for (let n = this.left('ice') > 2 && this.part === 'ice' ? 1 : 2; n > 0; n--) {
      const wind = 1.1;
      this.onTell('volley', k.at, wind);
      yield* this.for(wind, q => {
        this.front();
        k.swell = 0.34 * q + 0.03 * Math.sin(q * 50) * q;
        this.rings = 0.7 * q;
        this.nod.subVectors(k.at, ship.pos).setY(0).normalize().multiplyScalar(0.35 * q);
        this.walk(16);
      });
      k.swell = -0.25;
      this.rings = 0;
      const from = this.spout(V()),
        T = clamp(1.15 + this.away() / 260, 1.3, 2),
        mid = this.slip ? ship.pos.clone() : ship.pos.clone().addScaledVector(ship.vel, T * 0.95),
        side = _a.subVectors(mid, k.at).setY(0).normalize().applyAxisAngle(UP, Math.PI / 2).clone();
      this.onStrike('volley', from);
      // one at where the ship will be, and the others round that, so that going straight on or stopping are both wrong
      for (const [x, y, late] of [[0, 0, 0], [34, 6, 0.1], [-34, 6, 0.1], [68, -4, 0.25], [-68, -4, 0.25]] as const) this.ink.lob(from, _b.copy(mid).addScaledVector(side, x).setY(Math.max(SEA + 8, mid.y + y)), T + late);
      yield* this.for(0.55, () => {
        k.swell = damp(k.swell, 0, 6, this.dt);
        this.nod.multiplyScalar(0.9);
        this.walk(30);
      });
    }
    this.nod.set(0, 0, 0);
    yield* this.for(0.5, () => this.walk());
  }
  /** A stream that comes round after the ship, but not as fast as one that boosts. */
  private *jet(): Run {
    const { kraken: k, ship } = this,
      wind = 1.15,
      side = Math.random() < 0.5 ? -1 : 1;
    this.onTell('jet', k.at, wind);
    yield* this.for(wind, q => {
      this.front();
      k.swell = 0.4 * q + 0.04 * Math.sin(q * 60) * q;
      this.rings = q;
      this.nod.subVectors(k.at, ship.pos).setY(0).normalize().multiplyScalar(0.4 * q);
      this.walk(10);
    });
    const from = this.spout(V()),
      turn = V(),
      want = V();
    turn.subVectors(ship.pos, from).normalize().applyAxisAngle(UP, side * 0.55);
    this.onStrike('jet', from);
    yield* this.for(2.5, q => {
      this.spout(from);
      this.front(0.7);
      const T = from.distanceTo(ship.pos) / JET;
      if (!this.slip) want.copy(ship.pos).addScaledVector(ship.vel, T * 0.55).addScaledVector(UP, 8 * T * T).sub(from).normalize();
      const a = turn.angleTo(want);
      if (a > 1e-3) turn.lerp(want, Math.min(1, (0.62 * this.dt) / a)).normalize();
      for (let i = 0; i < 2; i++) this.ink.jet(_a.copy(from).addScaledVector(turn, i * JET * this.dt * 0.5), _b.copy(turn).multiplyScalar(JET).add(_c.set(rand(-9, 9), rand(-9, 9), rand(-9, 9))), rand(1.6, 4.2));
      k.swell = lerp(0.4, -0.28, q);
      this.rings = 1 - q;
      this.nod.copy(turn).setY(0).multiplyScalar(-0.2);
      this.walk(8);
    });
    this.nod.set(0, 0, 0);
    this.rings = 0;
    yield* this.for(0.7, () => {
      k.swell = damp(k.swell, 0, 4, this.dt);
      this.walk();
    });
  }
  /** It puts the light out. First one sees it coming: it rears up, and ink goes up out of it like a fountain. Then it is dark and quiet, and its rings show twice before each blow. And then it is day again. */
  private *blackout(n: number): Run {
    const { kraken: k } = this;
    this.onTell('night', k.at, 2.3);
    k.perk.fill(1);
    yield* this.for(2.3, (q, t) => {
      k.swell = 0.5 * smooth(0, 0.45, q) - 0.6 * smooth(0.45, 1, q);
      this.rings = 1.2 * q;
      this.tall = 36 * smooth(0, 0.5, q);
      this.nod.subVectors(k.at, this.ship.pos).setY(0).normalize().multiplyScalar(0.3 * q);
      if (t > 0.9) {
        _a.set(0, 190, -70).applyMatrix4(k.root.matrixWorld);
        for (let i = 0; i < 2; i++) this.ink.jet(_a, _b.set(rand(-34, 34), rand(95, 150), rand(-34, 34)), rand(5, 9), true);
      }
      if (t > 1.5 && !this.night) {
        this.night = true;
        this.onInk(true);
      }
      this.walk(6);
    });
    this.rings = this.tall = 0;
    this.nod.set(0, 0, 0);
    yield* this.for(1.3, () => {
      k.swell = damp(k.swell, 0, 4, this.dt);
      this.walk(64);
    });
    for (let i = 0; i < n; i++) {
      // round one in the dark, and then there it is
      yield* this.for(1 * this.calm, () => this.walk(70));
      for (let f = 0; f < 2; f++) {
        this.onFlare(f);
        yield* this.for(0.34, q => {
          this.rings = 2.6 * (1 - q);
          this.walk(20);
        });
      }
      this.rings = 0.4;
      if (this.away() > R) yield* this.leap(false);
      else if (i % 3 === 0) yield* this.sweep();
      else if (i % 3 === 1) yield* this.stabs(2);
      else yield* this.slam();
      this.rings = 0;
    }
    this.night = false;
    this.onDawn();
  }
  /** Out of breath, sunk down on its arms, its ink running off it. */
  private *tired(): Run {
    const { kraken: k, ship } = this;
    this.open = BEAST.bare;
    this.night = false;
    // it has turned to the ship with the last of its breath, and stays like that
    this.front(1.5);
    this.lookT = BEAST.bare;
    this.onBare();
    let pant = 0;
    while (this.open > 0) {
      this.open -= this.dt;
      if ((pant -= this.dt) < 0) {
        pant = 1.15;
        this.onPant();
      }
      this.walk(0);
      k.perk.fill(0);
      k.high = damp(k.high, 20, 5, this.dt);
      k.swell = 0.13 * Math.sin((pant / 1.15) * TAU);
      this.nod.subVectors(ship.pos, k.at).setY(0).normalize().multiplyScalar(0.34);
      yield;
    }
    this.open = 0;
    k.swell = 0;
    this.nod.set(0, 0, 0);
    this.onInk(false);
    this.onRoar(0.8);
    yield* this.for(0.7, () => this.walk(20));
  }

  /* ---------- with all of itself ---------- */
  /** Arms out like spokes, round and round, and after the ship. Low: one gets over it. */
  private *whirl(): Run {
    const { kraken: k, ship } = this,
      use = Array.from({ length: ARMS }, (_, a) => a),
      wind = 1.3;
    for (const a of use) {
      this.arm(a, true);
      this.also(a, this.for(wind + 4.4));
    }
    this.onTell('whirl', k.at, wind);
    let spin = 0;
    const turn = Math.random() < 0.5 ? -1 : 1,
      set = (pace: number, lift: number) => {
        spin += pace * turn * this.dt;
        for (const a of use) {
          const r = k.reaches[a];
          r.az = (a / ARMS) * TAU + spin;
          r.el = lift;
          r.bend = 0.12 + 0.1 * Math.sin(this.t * 4 + a);
          r.long = 0.86;
        }
      };
    yield* this.for(wind, (q, t) => {
      set(-0.9 * q, 0.5 - 0.35 * q);
      for (const a of use) {
        k.reaches[a].k = Math.min(1, t / 0.7);
        k.reaches[a].hot = t < wind - 0.25 ? 0.15 + 0.6 * q : 1.6;
      }
      this.rings = q;
      this.walk(6);
    });
    this.doing = 'whirl';
    this.onStrike('whirl', k.at);
    for (const a of use) k.reaches[a].quick = 1.3;
    let whip = 0;
    this.balked = false;
    yield* this.for(3.6, (q, t) => {
      // (one of eight is always about to be there, and whoever rolls between them makes it stop)
      const near = t > 0.25 && this.away() < R * 0.9 && ship.pos.y < SEA + 74;
      if (this.balked || (near && this.slip > 0)) return true;
      if (near) this.comes(0.24);
      set(2.9 * smooth(0, 0.12, q) * smooth(1, 0.86, q), -0.06);
      if (t > 0.3 && (t - 0.3) % 0.9 < 0.05) for (const a of use) k.reaches[a].hard = true;
      // after the ship, and through the middle of where that is
      this.walk(0);
      k.high = damp(k.high, 30, 4, this.dt);
      _a.subVectors(ship.pos, k.at).setY(0);
      _a.setLength(Math.min(46, _a.length()));
      k.go.x = damp(k.go.x, _a.x, 2, this.dt);
      k.go.z = damp(k.go.z, _a.z, 2, this.dt);
      if ((whip += this.dt) > 0.24) {
        whip = 0;
        this.onTrail(k.bone(Math.floor(rand(0, 8)), 18, _h), _b.set(0, 8, 0));
      }
    });
    this.rings = 0;
    for (const a of use) k.reaches[a].hard = false;
    yield* this.for(0.8, () => {
      set(0.3, 0);
      this.walk(0);
    });
  }
  /** It gathers itself, and comes down where the ship will be. `through` is whether the ice holds. */
  private *leap(through: boolean): Run {
    const { kraken: k, ship, field } = this;
    this.onTell('leap', k.at, 0.85);
    yield* this.for(0.85, q => {
      this.tall = -30 * smooth(0, 0.8, q);
      this.rings = q;
      k.swell = 0.2 * q;
      this.walk(0);
    });
    this.tall = this.rings = k.swell = 0;
    const from = k.at.clone(),
      to = ship.pos.clone(),
      T = 1.55,
      low = k.high;
    if (!this.slip) to.addScaledVector(ship.vel, 0.95);
    to.sub(field.ring).setY(0).clampLength(0, ROOM + 20).add(field.ring).setY(SEA);
    this.onStrike('leap', from);
    yield* this.for(T, q => {
      // it still turns a little toward whoever it is after, until half way
      if (q < 0.42 && !this.slip) to.lerp(_a.copy(ship.pos).addScaledVector(ship.vel, 0.7).sub(field.ring).setY(0).clampLength(0, ROOM + 20).add(field.ring).setY(SEA), 1 - Math.exp(-2.2 * this.dt));
      const h = lerp(low, through ? 0 : 30, q) + 4 * 84 * q * (1 - q);
      k.go.subVectors(to, from).divideScalar(T);
      k.at.lerpVectors(from, to, q);
      k.climb = (4 * 84 * (1 - 2 * q)) / T;
      k.high = h;
      k.pose = q < 0.5 ? 'trail' : 'open';
      k.lean.copy(UP).addScaledVector(k.go, q < 0.5 ? 0.006 : -0.003);
      this.ice.tell(to, through ? GAP : 0.5, 0.15 + 0.8 * smooth(0.1, 1, q));
      if (this.over(to, 62, 84, T * (1 - q))) this.comes(T * (1 - q));
    });
    k.go.multiplyScalar(0.2);
    this.blast('leap', to, 58, 78);
    this.onLand('leap', to, from);
    if (through) {
      this.ice.blow();
      return yield* this.under(0.35);
    }
    this.ice.still();
    this.spikes.ring(to, 34, 60, 120, 24);
    k.pose = 'haul';
    for (let a = 0; a < ARMS; a++) k.perk[a] = 0;
    yield* this.for(0.25, () => {
      this.tall = -24;
      this.walk(0);
      k.high = damp(k.high, TALL - 26, 12, this.dt);
    });
    this.tall = 0;
    yield* this.wave(to, 62, 190);
  }
  /** Under the ice from where it stands. */
  private *dive(): Run {
    const { kraken: k } = this;
    this.ice.tell(k.at, GAP, 0.1);
    yield* this.for(0.55, q => {
      this.ice.tell(k.at, GAP, 0.2 + 0.8 * q);
      this.tall = 26 * q;
      this.walk(0);
    });
    this.tall = 0;
    this.ice.blow();
    yield* this.under(0.9);
  }
  private *under(secs: number): Run {
    const { kraken: k } = this,
      from = k.high;
    this.onDive(k.at);
    k.pose = 'open';
    yield* this.for(secs, q => {
      k.high = lerp(from, -215, q * q * 0.75 + 0.25 * q);
      k.climb = -240;
      k.go.multiplyScalar(0.96);
      k.at.addScaledVector(k.go, this.dt);
      k.lean.copy(UP);
    });
    k.sink();
    this.ice.shut(0.5);
  }
  /** Gone under, after the ship as a shadow, and out again right under it. Once it is angry it makes as if to, first. */
  private *hunt(feint: boolean): Run {
    if (this.kraken.up > 0) yield* this.dive();
    yield* this.prowl(rand(1.9, 2.8));
    if (feint && Math.random() < 0.75) {
      const at = this.spot(V(), 0.5);
      this.onTell('burst', at, 0.8);
      yield* this.for(0.8, q => {
        this.ice.tell(at, 0.4, 0.55 * q);
        this.shade(at, 90);
      });
      this.ice.still();
      yield* this.prowl(0.9);
    }
    yield* this.burst();
  }
  /** Where the ship will be, as far as it can come up there. */
  private spot(to: THREE.Vector3, ahead: number, far = ROOM + 26) {
    const { ring } = this.field,
      s = this.ship;
    return to.copy(s.pos).addScaledVector(s.vel, ahead).sub(ring).setY(0).clampLength(0, far).add(ring).setY(SEA);
  }
  private shade(at: THREE.Vector3, pace: number) {
    const { kraken: k } = this;
    k.goal.copy(at).setY(SEA - 40);
    k.pace = pace;
    k.shown = damp(k.shown, 1, 4, this.dt);
    k.lids = 1;
  }
  private *prowl(secs: number): Run {
    const at = V();
    let a = rand(TAU);
    yield* this.for(secs, q => {
      a += this.dt * 1.5 * this.side;
      this.spot(at, 0.5).add(_a.set(Math.sin(a), 0, Math.cos(a)).multiplyScalar(lerp(90, 30, q)));
      this.shade(at, 120);
    });
  }
  private *burst(): Run {
    const { kraken: k } = this,
      wind = 1.6,
      at = this.spot(V(), 0.3);
    this.onTell('burst', at, wind);
    yield* this.for(wind, (q, t) => {
      if (t < wind - 0.75 && !this.slip) at.lerp(this.spot(_b, wind - t), 1 - Math.exp(-3.4 * this.dt));
      this.ice.tell(at, GAP, q);
      this.shade(at, 170);
      k.spread = smooth(0.35, 1, q);
      if (this.over(at, 50, 116, wind - t)) this.comes(wind - t);
    });
    yield* this.out(at);
  }
  private *out(at: THREE.Vector3): Run {
    const { kraken: k } = this;
    k.at.copy(at).setY(SEA);
    k.go.set(0, 0, 0);
    k.yaw = Math.atan2(this.ship.pos.x - at.x, this.ship.pos.z - at.z);
    k.rise('trail', -150);
    k.climb = 300;
    this.ice.blow();
    this.onUp(at);
    this.blast('burst', at, 46, 110, 95);
    yield* this.for(0.62, q => {
      k.high = lerp(-150, 112, 1 - (1 - q) ** 2.1);
      k.climb = 300 * (1 - q) + 1;
      k.lean.copy(UP);
    });
    k.pose = 'open';
    yield* this.for(0.62, q => {
      k.high = lerp(112, 26, q ** 1.9);
      k.climb = -200 * q - 12;
    });
    k.pose = 'haul';
    k.perk.fill(0);
    this.perkT = 1;
    this.onLand('leap', k.at, k.at);
    this.onRoar(0.6);
    this.ice.shut(4);
    yield* this.for(0.6, () => this.walk(8));
  }
  /** A crystal has gone: it throws itself about, and then it is off under the ice. */
  private *recoil(): Run {
    const { kraken: k } = this;
    if (k.up <= 0 || k.loose) return;
    this.night = false;
    k.perk.fill(1);
    this.onRoar(1);
    yield* this.for(1.25, (q, t) => {
      this.tall = 30 * Math.sin(q * Math.PI);
      k.swell = 0.25 * Math.sin(t * 11) * (1 - q);
      this.nod.set(Math.sin(t * 7), 0, Math.cos(t * 9)).multiplyScalar(0.5 * (1 - q));
      this.walk(20);
    });
    this.nod.set(0, 0, 0);
    this.tall = 0;
    this.stay = 0;
    if (this.part === 'ice' && this.left('ice')) yield* this.hunt(false);
  }

  /* ---------- its grip ---------- */
  private *grab(): Run {
    const { kraken: k, ship } = this,
      a = this.pick(-1);
    if (a < 0) return;
    const r = this.arm(a, false);
    this.also(a, this.for(1e3));
    k.bone(a, BONES - 1, r.to);
    this.onTell('grab', k.at, 0.9);
    for (let t = 0; t < 4; t += this.dt) {
      r.k = Math.min(1, t / 0.5);
      r.over = 46;
      r.hot = 0.5 + 0.5 * Math.sin(t * 14);
      _b.subVectors(ship.pos, r.to);
      const d = _b.length(),
        pace = (t < 0.9 ? 60 : 50 + 22 * smooth(0.9, 2.4, t)) * (this.slip ? 0.15 : 1);
      // whoever is gone just when it reaches out is gone
      if (this.slip > 0 && t > 0.5) break;
      if (d > 1) r.to.addScaledVector(_b.divideScalar(d), Math.min(d, pace * this.dt));
      if (this.away() < R + 20) this.comes(Math.max(0.9 - t, (d - 9) / Math.max(pace, 30)), ship.st.rollWindow);
      if (t > 0.9 && d < 9 && !ship.phased && ship.safe <= 0 && !ship.dead && this.away() < R + 10) {
        this.held = 0.001;
        break;
      }
      this.walk(36);
      yield;
    }
    if (this.held) {
      this.bled = 0.6;
      this.onGrab(false);
      while (this.held) {
        this.held += this.dt;
        _b.set(0, 74, 126).applyMatrix4(k.root.matrixWorld);
        _b.y = Math.max(_b.y, SEA + 26) + Math.sin(this.held * 9) * 1.6;
        r.to.lerp(_b, 1 - Math.exp(-2.6 * this.dt));
        r.hug = Math.min(1, r.hug + this.dt * 3.2);
        r.way.set(-Math.sin(ship.yaw), 0, -Math.cos(ship.yaw));
        if ((this.bled -= this.dt) < 0) {
          this.bled = 0.75;
          this.onSqueeze(BEAST.squeeze);
        }
        ship.pos.copy(r.to);
        ship.vel.set(0, 0, 0);
        this.walk(0);
        if (this.held > 4.6) this.let(false);
        yield;
      }
    }
    this.blows.length = 0;
    yield* this.for(1.4, () => this.walk());
  }
  /** Out of its grip: because the ship rolled, or because it has had enough and throws it. */
  let(rolled: boolean) {
    if (!this.held || this.dragged) return false;
    this.held = 0;
    this.onLet(rolled);
    return true;
  }

  /* ---------- under the ice ---------- */
  private *deep(): Run {
    const { kraken: k, field } = this;
    if (!this.took) {
      this.took = true;
      yield* this.drag();
      return;
    }
    if (field.below) return yield* this.below();
    // whoever has come up to get warm is not left alone for long
    if (k.loose || k.up > 0) k.sink();
    k.loose = false;
    yield* this.prowl(2.4);
    if (field.below) return;
    const from = k.at.clone().setY(SEA);
    this.onTell('rift', from, 0.7);
    yield* this.for(0.7, () => this.shade(from, 20));
    this.onLand('rift', from, from);
    yield* this.chase(from, 0);
  }
  /** The ship has been down there with it once. */
  took = false;
  /** It comes up round the ship, shuts on it, and takes it down. */
  private *drag(): Run {
    const { kraken: k, ship, field } = this,
      at = V();
    if (!field.below) {
      if (k.up > 0) yield* this.dive();
      yield* this.prowl(2);
      this.onTell('burst', this.spot(at, 0, STONES - 30), 1.7);
      yield* this.for(1.7, q => {
        at.lerp(this.spot(_b, 0.35, STONES - 30), q > 0.85 ? 0 : 1 - Math.exp(-7 * this.dt));
        this.ice.tell(at, 0.72, q);
        this.shade(at, 190);
        k.spread = smooth(0.3, 1, q);
      });
      k.at.copy(at);
      k.yaw = Math.atan2(ship.pos.x - at.x, ship.pos.z - at.z);
      k.rise('open', -190);
      k.climb = -60;
      this.ice.blow(1);
      this.onUp(at);
      // its arms come up all round, and it shuts on whoever is in the middle of them, or as good as
      this.held = 0.001;
      this.dragged = true;
      this.onGrab(true);
      const from = ship.pos.clone();
      yield* this.for(1, q => {
        k.high = lerp(-190, -74, 1 - (1 - q) ** 2);
        k.climb = lerp(-60, -260, q);
        this.take(_a.copy(from).lerp(_b.set(at.x, SEA + 42, at.z), smooth(0, 1, q)));
      });
      yield* this.for(1.25, q => {
        k.high = lerp(-74, -170, q ** 1.6);
        this.take(_a.set(at.x, lerp(SEA + 42, SEA - 36, q ** 1.3), at.z));
      });
      this.held = 0;
      this.dragged = false;
      this.onLet(true);
      this.ice.shut(3);
    }
    this.swims(SEA - 46);
    yield* this.go(_c.subVectors(k.at, ship.pos).setY(0).addScaledVector(_d.set(rand(-1, 1), 0, rand(-1, 1)), 20).normalize().multiplyScalar(210).add(k.at).clone(), 88, 2);
  }
  private take(p: THREE.Vector3) {
    const s = this.ship;
    this.held += this.dt;
    s.pos.copy(p);
    s.vel.set(0, 0, 0);
    s.safe = Math.max(s.safe, 0.3);
  }
  private swims(y: number) {
    const { kraken: k } = this;
    if (!k.loose) {
      k.rise('trail', 0);
      k.loose = true;
      k.at.y = y;
      k.way.set(0, 0, -1);
    }
  }
  /** Through the water to somewhere. It swims hind end first, as they do. */
  private *go(to: THREE.Vector3, pace: number, most: number): Run {
    yield* this.for(most, () => this.swim(to, pace));
  }
  private swim(to: THREE.Vector3, pace: number, face = false) {
    const { kraken: k, field, dt, ship } = this,
      { ring } = field,
      bed = Math.max(field.water!.bed(k.at.x, k.at.z), field.water!.bed(k.at.x + k.go.x * 0.5, k.at.z + k.go.z * 0.5)) + 24;
    _a.copy(to).sub(ring).setY(0).clampLength(0, STONES + 20).add(ring).setY(clamp(to.y, Math.min(bed, SEA - 28), SEA - 26)).sub(k.at);
    const d = _a.length();
    _a.multiplyScalar((pace * smooth(0, 30, d)) / Math.max(d, 1));
    k.go.lerp(_a, 1 - Math.exp(-2.1 * dt));
    k.at.addScaledVector(k.go, dt);
    if (k.go.length() > 3) k.way.lerp(_b.copy(k.go).normalize().multiplyScalar(face ? -1 : 1), 1 - Math.exp(-3 * dt)).normalize();
    k.face.lerp(_b.subVectors(ship.pos, k.at).normalize().add(_c.set(0, 0.3, 0)), 1 - Math.exp(-3 * dt)).normalize();
  }
  /** In the dark round whoever is down there. Its eyes and its rings show before it comes. */
  private *below(): Run {
    const { kraken: k, ship, field } = this,
      to = V(),
      gone = 3 - this.left('deep');
    this.swims(SEA - 50);
    let a = Math.atan2(k.at.x - ship.pos.x, k.at.z - ship.pos.z);
    const secs = (this.part === 'deep' ? [5, 4, 3][gone] : 4) * this.calm;
    yield* this.for(secs, q => {
      // it works its way round to where one looks
      const see = Math.atan2(-Math.sin(ship.yaw), -Math.cos(ship.yaw));
      a += clamp(wrapAngle(see + this.side * 0.5 - a), -0.8 * this.dt, 0.8 * this.dt);
      to.set(ship.pos.x + Math.sin(a) * lerp(175, 120, q), SEA - 44, ship.pos.z + Math.cos(a) * lerp(175, 120, q));
      this.swim(to, 74);
    });
    if (!field.below) return;
    const wind = 1.35,
      aim = ship.pos.clone();
    this.onTell('lunge', k.at, wind);
    yield* this.for(wind, (q, t) => {
      this.rings = 1.4 + 1.4 * Math.max(0, Math.sin(t * 14));
      k.swell = 0.3 * q;
      if (t < wind - 0.28) this.track(aim, 0.75, 6);
      _a.subVectors(k.at, aim).setY(0).normalize().multiplyScalar(96).add(aim);
      this.swim(to.copy(_a).setY(clamp(aim.y, SEA - 56, SEA - 28)), 40, true);
      k.way.lerp(_b.subVectors(k.at, aim).normalize(), 1 - Math.exp(-5 * this.dt)).normalize();
    });
    this.onStrike('lunge', k.at);
    const dir = _d.subVectors(aim, k.at).normalize().clone(),
      far = k.at.clone().addScaledVector(dir, 330);
    k.swell = -0.2;
    let hit = false,
      spew = 0;
    yield* this.for(2.3, (q, t) => {
      this.swim(far, 128 * smooth(1, 0.55, q), t < 1.3);
      this.rings = 1.5 * (1 - q);
      const d = k.at.distanceTo(ship.pos);
      if (!hit) this.comes((d - 30) / 128);
      if (!hit && d < 30 && t > 0.15) {
        hit = true;
        if (!this.hit('lunge', dir, 60) && ship.dodgeT < 1.2) this.dodge();
      }
      if (t > 0.35 && (spew -= this.dt) < 0 && t < 1.5) {
        spew = 0.34;
        this.ink.cloud(_a.copy(k.at).addScaledVector(dir, -50), 0.9);
      }
    });
    if (!hit && ship.dodgeT < 2.4 && k.at.distanceTo(ship.pos) < 200) this.dodge();
    k.swell = 0;
    this.rings = 0;
    this.side = -this.side;
  }
  /** The last of them down there is gone: up it goes, through the ice, and that stays open. */
  private *emerge(): Run {
    const { kraken: k, ship, field } = this;
    if (k.loose && k.up > 0) {
      this.onRoar(1);
      const at = V(ship.pos.x - Math.sin(ship.yaw) * 90, SEA, ship.pos.z - Math.cos(ship.yaw) * 90).sub(field.ring).setY(0).clampLength(0, ROOM).add(field.ring).setY(SEA);
      this.onTell('burst', at, 2);
      yield* this.for(2, q => {
        this.swim(_c.copy(at).setY(SEA - 30).clone(), 120);
        this.ice.tell(at, 0.8, q);
      });
      k.loose = false;
      yield* this.out(at);
    } else {
      this.onRoar(0.8);
      yield* this.burst();
    }
    this.ice.shut(1e9);
    // it waits by its hole for whoever is still down there
    while (field.below) {
      this.walk(22);
      yield;
    }
    this.ice.shut(2);
    yield* this.rest(1.2);
  }

  /* ---------- what is done to it ---------- */
  /** A shot has ended somewhere: what it holds over its head can be shot to pieces there. */
  chip(x: number, y: number, z: number) {
    const r = this.rocks.find(q => q.state !== 'none' && q.block.far(_a.set(x, y, z)) < 3);
    if (!r) return false;
    if (--r.hp <= 0) this.smash(r);
    return true;
  }
  blown(at: THREE.Vector3, far: number) {
    this.ink.blown(at, far);
    for (const r of this.rocks) if (r.state !== 'none' && r.block.far(at) < far) this.smash(r);
  }
  hurt(m: SandMark, n: number) {
    const part: Part = this.arms.includes(m) ? 'ice' : this.sunk.includes(m) ? 'deep' : 'head',
      i = this.of(part).indexOf(m);
    if (i < 0 || m.hp <= 0 || !m.alive) return false;
    m.hp -= n * (part === 'ice' && this.stuck === CROWNED[i] ? 2 : 1);
    m.hit = 1;
    if (m.hp > 0) return false;
    m.hp = 0;
    m.alive = false;
    const left = this.left(part);
    if (part === 'ice') this.kraken.mine[CROWNED[i]] = 1;
    this.night = false;
    if (part === 'deep' && left) {
      this.onBreak(part, i, m.pos, left);
      return true;
    }
    this.cut();
    this.open = this.rings = 0;
    this.ice.hush();
    this.shaken = true;
    this.onBreak(part, i, m.pos, left);
    return true;
  }
}
/** How much of an arm there is room for some way, before the stones. */
export const roomFor = (k: Kraken, a: number, az: number, ring: THREE.Vector3) => {
  k.bone(a, 0, _h).sub(ring);
  const b = _h.x * Math.sin(az) + _h.z * Math.cos(az),
    c = _h.x ** 2 + _h.z ** 2 - STONES ** 2;
  return clamp((-b + Math.sqrt(Math.max(0, b * b - c))) / R, 0.55, 1);
};
function mark(r: number, far: number): SandMark {
  return { kind: 'sand', role: 'boss', pos: V(0, -1e4), vel: V(), r2: r ** 2, alive: false, sh: 0, hp: 0, hit: 0, far };
}
const FALL = 46,
  JET = 190,
  UP = V(0, 1, 0),
  _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _f = V(),
  _g = V(),
  _h = V(),
  _r = new THREE.Euler();
