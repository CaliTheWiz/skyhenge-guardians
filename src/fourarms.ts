/* SKYHENGE GUARDIANS / fourarms.ts
   The first half of the octopus's fight. It has sunk to its eyes in the middle of the ring and looks on, and four of its arms have come up through the ice round it, each where it is
   to stay, in whatever order one takes them. A crystal of the void holds each. No two of them fight alike:
     whip    leans back, and comes down all its length on whoever is before it. Then it lies there for a moment
     throw   pulls a block out of the sea, lifts it over its head, and throws it ahead of whoever it sees. Shot to pieces in its grip, the block comes down on the arm itself
     coil    has rolled itself up into a ring, with its crystal in the middle, and turns its edge to whoever comes. Somebody has to get in front of it and fly through. It closes
     hunt    stays under the ice, comes after the ship there, and goes for it from right below
   An arm whose crystal is gone is the octopus's own again, with the colours it is meant to have, and goes home. Over where it was the sun comes in (sunpools.ts). */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, smooth, wrapAngle } from './config';
import { THROWN } from './icefield';
import { SEA } from './icelook';
import { TELL } from './tentacles';
import type { Icefield } from './icefield';
import type { Block } from './icework';
import type { PlayerSkiff } from './entities';
import type { Tentacle, Tentacles } from './tentacles';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Way = 'whip' | 'coil' | 'throw' | 'hunt';
/** What each does, and where round the ring, 0 being the way in. */
const WAYS: readonly (readonly [way: Way, round: number])[] = [['whip', -0.7], ['coil', 0.78], ['hunt', 2.4], ['throw', -2.42]];
export const ARM = {
  /** Hits that the crystal on each takes, how large that is, and how far from the middle of the ring they stand. */
  hp: 46,
  size: 2.3,
  from: 186,
  /** How much of an arm there is out here, of what there is to the longest in tentacles.ts. */
  long: 1.24,
  /** What a hit from each costs. */
  slam: 16,
  block: 15,
  grip: 14,
  spike: 15,
  /** Through the ring and into the crystal: how much of it that breaks. */
  ram: 0.36,
} as const;
/** Seconds of each step of what it does. */
const WHIP = { cool: 1.5, wind: 0.95, lock: 0.32, fall: 0.5, lie: 2.3, rise: 0.9 },
  THROW = { cool: 1.0, reach: 0.75, lift: 0.95, aim: 0.55, fling: 0.34 },
  COIL = { open: 3.7, tell: 0.95, shut: 0.9 },
  HUNT = { under: 2.4, up: 4.4 },
  ROCK = 0.3,
  /** How many shots a block in the air takes. */
  ROCKHP = 4,
  PULL = 26;
const UP = V(0, 1, 0);

export interface Limb {
  readonly way: Way;
  readonly slot: number;
  /** Where it stands, or for the one under the ice, where it is. */
  readonly at: THREE.Vector3;
  readonly home: THREE.Vector3;
  readonly mark: SandMark;
  arm: Tentacle | null;
  /** What it is doing, and for how long. */
  step: string;
  t: number;
  /** Seconds since its crystal went, or below 0. */
  free: number;
  /** Out of action for so long: it lies there. */
  dazed: number;
  spin: number;
  /** How tight the ring is that it has made, 0 to 1. */
  grip: number;
  side: number;
  block: Rock | null;
  passed: number;
}
interface Rock {
  readonly block: Block;
  readonly mark: SandMark;
  /** lies in the sea, is held, flies, or is not there. */
  state: 'none' | 'held' | 'flying';
  t: number;
}

export class FourArms {
  readonly limbs: Limb[] = [];
  readonly rocks: Rock[] = [];
  on = false;
  /** How much longer than usual they take between one thing and the next. */
  calm = 1;
  private t = 0;
  /** What is heard and seen of it (octofight.ts). */
  onWind: (l: Limb) => void = () => {};
  onFall: (l: Limb) => void = () => {};
  onGrab: (at: THREE.Vector3) => void = () => {};
  onFling: (at: THREE.Vector3) => void = () => {};
  onLand: (at: THREE.Vector3) => void = () => {};
  onGrip: (at: THREE.Vector3, shut: boolean) => void = () => {};
  onUnder: (at: THREE.Vector3, k: number) => void = () => {};
  onRock: (r: Block, at: THREE.Vector3, v: THREE.Vector3) => void = () => {};
  /** Something of it has met the ship. */
  onHit: (way: THREE.Vector3, much: number, push: number) => void = () => {};
  onRam: (l: Limb) => void = () => {};
  onFreed: (l: Limb) => void = () => {};
  /** One of them has gone home and the sun is in over it. */
  onGone: (l: Limb) => void = () => {};

  constructor(
    private readonly field: Icefield,
    private readonly arms: Tentacles,
  ) {
    const mark = (r: number, role: SandMark['role'], far: number): SandMark => ({ kind: 'sand', role, pos: V(0, -1e4), vel: V(), r2: r ** 2, alive: false, sh: 0, hp: 0, hit: 0, far });
    WAYS.forEach(([way, round], slot) => {
      const at = V(field.ring.x + Math.sin(round) * ARM.from, SEA, field.ring.z + Math.cos(round) * ARM.from);
      this.limbs.push({ way, slot, at: at.clone(), home: at, mark: mark(way === 'coil' ? 9 : 11, 'boss', 420), arm: null, step: '', t: 0, free: -1, dazed: 0, spin: 0, grip: 0, side: slot % 2 ? 1 : -1, block: null, passed: 0 });
    });
    for (let i = 0; i < THROWN; i++) this.rocks.push({ block: field.ice.put('hulk', 0, 0, 0, { size: ROCK, clear: 0.85, loose: true }), mark: mark(12, 'tooth', 300), state: 'none', t: 0 });
    for (const r of this.rocks) r.block.on = false;
  }
  get marks() {
    return [...this.limbs.map(l => l.mark), ...this.rocks.map(r => r.mark)];
  }
  get left() {
    return this.limbs.filter(l => l.free < 0).length;
  }
  /** What there is left of their crystals, of 1. */
  get health() {
    return this.limbs.reduce((n, l) => n + Math.max(0, l.mark.hp), 0) / (ARM.hp * this.limbs.length);
  }
  /** All four are home. */
  get over() {
    return this.limbs.every(l => l.free > GONE);
  }
  /** They come up, all but those that were freed already. */
  begin(kept: readonly number[] = [], worn: readonly number[] = []) {
    this.on = true;
    this.t = 0;
    this.limbs.forEach((l, i) => {
      const done = kept.includes(i);
      l.free = done ? 99 : -1;
      l.mark.hp = done ? 0 : (worn[i] ?? ARM.hp);
      l.mark.hit = 0;
      l.mark.alive = false;
      l.at.copy(l.home);
      Object.assign(l, { arm: null, step: 'wait', t: -0.5 - 0.75 * this.limbs.filter((o, j) => j < i && !kept.includes(j)).length, dazed: 0, spin: 0, grip: 0, block: null, passed: 0 });
    });
  }
  reset() {
    this.on = false;
    for (const l of this.limbs) {
      l.mark.alive = false;
      l.arm = null;
      l.block = null;
    }
    for (const r of this.rocks) this.drop(r);
  }
  private drop(r: Rock) {
    r.state = 'none';
    r.block.on = r.mark.alive = false;
    r.block.broken = false;
    r.block.vel.set(0, 0, 0);
    for (const l of this.limbs) if (l.block === r) l.block = null;
  }

  /* ---------- how each holds itself ---------- */
  private send(l: Limb, at: THREE.Vector3, ship: THREE.Vector3, long: number) {
    const a = this.arms.send('rear', at, UP, _a.subVectors(ship, at).setY(0.001), l.side, 0, long);
    if (!a) return false;
    a.until = Infinity;
    a.heart = l.way === 'hunt' ? 14 : 12;
    l.arm = a;
    const w = (u: number, q: number, s = 2.3) => Math.sin(u * s - q * 5 + l.slot * 2);
    a.will = (q, u, to) => {
      const k = l.t;
      if (l.free >= 0) {
        // it stretches, as if it had been asleep, and waves
        to.lean = 0.10 + 0.55 * q + 0.9 * smooth(0.55, 1, q) * Math.sin(u * 1.1) + 0.10 * w(u, q, 1.6);
        to.turn = 0.5 * Math.sin(u * 0.9 - q * 3);
        return;
      }
      if (l.dazed > 0) {
        to.lean = Math.PI / 2 + 0.05 - 0.25 * smooth(0.5, 0, l.dazed);
        to.turn = 0.28 * Math.sin(u * 7 - q * 9) * q;
        return;
      }
      to.turn = 0.3 * Math.sin(u * 1.7 - q * 3);
      const idle = -0.2 + 0.75 * q + 1.1 * smooth(0.7, 1, q) * (1 + 0.3 * w(u, q)) + 0.12 * w(u, q);
      switch (l.way) {
        case 'whip': {
          const back = -0.55 - 0.7 * smooth(0, 0.7, q) + 2.3 * smooth(0.6, 1, q),
            flat = Math.PI / 2 + 0.05;
          if (l.step === 'wind') to.lean = lerp(idle, back, smooth(0, 0.55, k)) + 0.05 * Math.sin(u * 40) * smooth(0.5, 0.9, k);
          else if (l.step === 'fall') to.lean = lerp(back, flat, clamp(k / WHIP.fall, 0, 1) ** 1.5);
          else if (l.step === 'lie') to.lean = flat;
          else to.lean = l.step === 'rise' ? lerp(flat, idle, smooth(0, WHIP.rise, k)) : idle;
          if (l.step !== 'cool') to.turn *= 0.2;
          break;
        }
        case 'throw': {
          const down = -1.5 - 0.3 * q + 0.9 * smooth(0.8, 1, q),
            held = -0.55 + 0.25 * q - 0.5 * smooth(0.7, 1, q);
          if (l.step === 'reach') to.lean = lerp(idle, down, smooth(0, THROW.reach * 0.8, k));
          else if (l.step === 'lift') to.lean = lerp(down, held, smooth(0, THROW.lift, k));
          else if (l.step === 'aim') to.lean = held - 0.25 * smooth(0, THROW.aim, k);
          else if (l.step === 'fling') to.lean = lerp(held - 0.25, 1.25 + 0.3 * q, clamp(k / THROW.fling, 0, 1) ** 1.3);
          else to.lean = idle;
          if (l.step !== 'cool') to.turn *= 0.3;
          break;
        }
        case 'coil': {
          // up, and then round and round, a little further to the side each time
          const on = smooth(0.24, 0.34, q) * (q - 0.28),
            loops = lerp(1.62, 3.1, l.grip);
          to.lean = Math.max(0, on) * (TAU / 0.72) * loops + 0.03 * w(u, q) + (l.step === 'tell' ? 0.10 * Math.sin(u * 46 + q * 9) * q : 0);
          to.turn = 0.30 * Math.sin(to.lean) * l.side * smooth(0.28, 0.4, q);
          break;
        }
        case 'hunt':
          to.lean = 0.05 + 0.28 * Math.sin(u * 4.4 - q * 6) * q + 0.8 * smooth(0.72, 1, q) + 0.5 * smooth(HUNT.up - 1.2, HUNT.up, k) * q;
          to.turn = 0.8 * q * Math.sin(u * 2.6) + u * 0.6;
      }
    };
    return true;
  }
  /** Where its crystal is. */
  private gem(l: Limb, to: THREE.Vector3) {
    const { p, b } = l.arm!;
    if (l.way !== 'coil') {
      const i = l.arm!.heart;
      return to.copy(p[i]).addScaledVector(b, 11.5 * -l.side);
    }
    // in the middle of what it has rolled itself up to
    to.set(0, 0, 0);
    for (let i = 9; i < 17; i++) to.add(p[i]);
    return to.divideScalar(8);
  }

  /* ---------- every moment ---------- */
  /** `going` is whether anything may start. */
  update(dt: number, ship: PlayerSkiff, going: boolean) {
    if (!this.on) return;
    this.t += dt;
    const p = ship.pos,
      near = this.limbs.filter(l => l.free < 0).sort((a, b) => a.at.distanceToSquared(p) - b.at.distanceToSquared(p))[0];
    for (const l of this.limbs) {
      const m = l.mark;
      m.hit = Math.max(0, m.hit - dt * 5);
      l.passed = Math.max(0, l.passed - dt);
      if (l.free >= 0) {
        this.leave(l, dt, p);
        continue;
      }
      // the one that is nearest has the ship to itself, and the others take their time
      const mine = l === near,
        h = dt * (going ? 1 : 0);
      if (l.step === 'wait') {
        if ((l.t += dt) < 0) continue;
        if (l.way === 'hunt') this.go(l, 'under');
        else if (this.send(l, l.at, p, l.way === 'coil' ? ARM.long * 1.06 : ARM.long)) this.go(l, l.way === 'coil' ? 'open' : 'cool');
        continue;
      }
      if (l.dazed > 0) l.dazed = Math.max(0, l.dazed - dt);
      if (l.way === 'hunt') this.hunt(l, h, ship, mine, going);
      else if (l.arm && l.arm.gone > 0.8) {
        if (l.way === 'whip') this.whip(l, h, ship, mine);
        else if (l.way === 'throw') this.hurl(l, h, ship, mine);
        else this.coil(l, h, ship, going);
      }
      const a = l.arm;
      // what it does to whoever it meets is only ever what was seen coming
      if (a) a.tame = l.dazed > 0 || !(l.step === 'fall' || (l.step === 'fling' && l.t < THROW.fling) || (l.step === 'up' && l.t < TELL + 0.9));
      if (!a || a.t === null || a.gone < 0.35) m.alive = false;
      else {
        this.gem(l, m.pos);
        m.alive = m.pos.y > SEA + 4;
        if (!this.show) m.alive = false;
      }
    }
    for (const r of this.rocks) this.fly(r, dt, ship);
  }
  private go(l: Limb, step: string) {
    l.step = step;
    l.t = 0;
  }
  /** Turns the way it bends toward somewhere, at so much a second. */
  private face(l: Limb, to: THREE.Vector3, rate: number, dt: number) {
    const a = l.arm!,
      want = _b.subVectors(to, a.at).setY(0);
    if (want.lengthSq() < 9) return;
    const now = Math.atan2(a.f.x, a.f.z),
      on = now + clamp(wrapAngle(Math.atan2(want.x, want.z) - now), -rate * dt, rate * dt);
    a.aim(_b.set(Math.sin(on), 0, Math.cos(on)));
  }
  private whip(l: Limb, dt: number, ship: PlayerSkiff, mine: boolean) {
    l.t += dt;
    const far = _a.subVectors(ship.pos, l.at).setY(0).length(),
      ahead = _c.copy(ship.pos).addScaledVector(ship.vel, 0.5);
    if (l.dazed > 0) return void (l.t = 0);
    switch (l.step) {
      case 'cool':
        this.face(l, ship.pos, 2.6, dt);
        if (l.t > WHIP.cool * this.calm * (mine ? 1 : 2.4) && far < 235) {
          this.go(l, 'wind');
          this.onWind(l);
        }
        break;
      case 'wind':
        // it is set a moment before it falls, which is when to get out from under it
        if (l.t < WHIP.wind - WHIP.lock) this.face(l, ahead, 2.9, dt);
        if (l.t > WHIP.wind) {
          this.go(l, 'fall');
          this.onFall(l);
        }
        break;
      case 'fall':
        if (l.t > WHIP.fall + 0.1) this.go(l, 'lie');
        break;
      case 'lie':
        if (l.t > WHIP.lie) this.go(l, 'rise');
        break;
      default:
        if (l.t > WHIP.rise) this.go(l, 'cool');
    }
  }
  private hurl(l: Limb, dt: number, ship: PlayerSkiff, mine: boolean) {
    l.t += dt;
    const a = l.arm!,
      far = ship.pos.distanceTo(l.at),
      r = l.block;
    if (l.dazed > 0) return void (l.t = 0);
    if (r && r.state === 'held') {
      // in the crook of its end
      r.block.at.copy(a.p[18]).addScaledVector(_a.subVectors(a.p[18], a.p[16]).normalize(), 9);
      r.block.at.y = Math.max(r.block.at.y, SEA - 6);
      r.block.q.setFromEuler(_e.set(a.gone * 0.7, a.gone, 0));
      r.block.vel.set(0, 0, 0);
      r.block.set();
    }
    switch (l.step) {
      case 'cool':
        this.face(l, ship.pos, 2, dt);
        if (l.t > THROW.cool * this.calm * (mine ? 1 : 2.6) && far > 46 && far < 460) {
          this.go(l, 'reach');
        }
        break;
      case 'reach':
        if (l.t > THROW.reach) {
          const rock = this.rocks.find(k => k.state === 'none');
          if (!rock) return this.go(l, 'cool');
          l.block = rock;
          rock.state = 'held';
          rock.t = 0;
          rock.block.broken = false;
          rock.block.on = true;
          rock.mark.hp = ROCKHP;
          rock.mark.hit = 0;
          this.onGrab(_c.copy(a.p[18]).setY(SEA));
          this.go(l, 'lift');
        }
        break;
      case 'lift':
        this.face(l, ship.pos, 1.6, dt);
        if (l.t > THROW.lift) this.go(l, 'aim');
        break;
      case 'aim':
        this.face(l, ship.pos, 3, dt);
        if (l.t > THROW.aim) this.go(l, 'fling');
        break;
      default:
        if (r && r.state === 'held' && l.t > THROW.fling * 0.72) {
          const from = r.block.at,
            T = clamp(from.distanceTo(ship.pos) / 125, 0.55, 2.8);
          // ahead of the ship, by as much as it flies until then, and a little short of that
          _c.copy(ship.pos).addScaledVector(ship.vel, T * 0.86);
          _c.y = Math.max(_c.y, SEA + 8);
          r.block.vel.subVectors(_c, from).divideScalar(T);
          r.block.vel.y += 0.5 * PULL * T;
          r.state = 'flying';
          r.t = 0;
          l.block = null;
          this.onFling(from);
        }
        if (l.t > THROW.fling + 0.5) this.go(l, 'cool');
    }
  }
  private fly(r: Rock, dt: number, ship: PlayerSkiff) {
    const { block: b, mark: m } = r;
    m.hit = Math.max(0, m.hit - dt * 5);
    b.glow = 0.5 * m.hit + (r.state === 'held' ? 0.25 : 0);
    if (r.state === 'none') return;
    r.t += dt;
    m.pos.copy(b.mid);
    m.vel.copy(b.vel);
    m.alive = this.show;
    if (r.state !== 'flying') return;
    b.vel.y -= PULL * dt;
    b.at.addScaledVector(b.vel, dt);
    b.q.multiply(_q.setFromEuler(_e.set(2.1 * dt, 1.3 * dt, 0.6 * dt)));
    b.set();
    // a near miss counts as one: it is as large as a house
    if (!ship.dead && !this.field.below && b.far(ship.pos) < 4.5) {
      this.onHit(_a.copy(b.vel).normalize(), ARM.block, 46);
      return this.smash(r);
    }
    if (b.mid.y < SEA + 5 || r.t > 6) {
      this.onLand(_a.copy(b.mid).setY(SEA));
      return this.smash(r);
    }
    // stones, and whatever else there is that does not give way
    let hit = false;
    this.field.ice.about(b.mid, 12, o => {
      if (o !== b && o !== this.arms && o.far(b.mid) < 8) hit = true;
    });
    if (hit && r.t > 0.35) this.smash(r);
  }
  private smash(r: Rock) {
    const holder = this.limbs.find(l => l.block === r);
    this.onRock(r.block, _b.copy(r.block.mid), _c.copy(r.block.vel).multiplyScalar(0.4));
    this.drop(r);
    // (its pieces go on without it)
    r.block.on = false;
    if (!holder) return;
    // right over its own head
    holder.dazed = 3.6;
    this.go(holder, 'cool');
  }
  private coil(l: Limb, dt: number, ship: PlayerSkiff, going: boolean) {
    l.t += dt;
    const a = l.arm!,
      c = this.gem(l, _c),
      axis = _d.copy(a.b),
      off = _a.subVectors(ship.pos, c),
      far = off.length(),
      on = off.dot(axis);
    l.grip = damp(l.grip, l.step === 'shut' ? 1 : 0, l.step === 'shut' ? 11 : 3.2, dt);
    // its edge toward the ship, as long as it is not busy: somebody quick gets round it
    if (l.step === 'open' && far > 34) {
      const edge = _e1.copy(off).setY(0).normalize(),
        f = edge.dot(a.f) >= 0 ? edge : edge.negate();
      this.face(l, _b.copy(a.at).addScaledVector(f, 100), 0.42, dt);
    }
    // through the ring
    if (going && !l.passed && !ship.dead && Math.abs(on) < 9 && off.addScaledVector(axis, -on).length() < 13) {
      l.passed = 1.6;
      l.mark.hit = 1;
      this.onRam(l);
      if (l.free >= 0) return;
      this.go(l, 'open');
      l.t = -0.8;
    }
    switch (l.step) {
      case 'open':
        if (l.t > COIL.open * this.calm && far < 190) {
          this.go(l, 'tell');
          this.onGrip(c, false);
        }
        break;
      case 'tell':
        if (l.t > COIL.tell) {
          this.go(l, 'shut');
          this.onGrip(c, true);
          if (going && far < 30) this.onHit(_b.subVectors(ship.pos, c).normalize(), ARM.grip, 40);
        }
        break;
      default:
        if (l.t > COIL.shut) this.go(l, 'open');
    }
  }
  private trail = 0;
  private hunt(l: Limb, dt: number, ship: PlayerSkiff, mine: boolean, going: boolean) {
    l.t += dt;
    const { ring } = this.field,
      p = ship.pos;
    if (l.step === 'under') {
      // after it, never as fast as it flies, and never in under the octopus or out of the ring
      if (going) {
        _a.copy(p).addScaledVector(ship.vel, 0.55).setY(SEA).sub(l.at);
        const d = _a.length();
        if (d > 1) l.at.addScaledVector(_a.divideScalar(d), Math.min(d, (mine ? 64 : 30) * dt));
        _b.subVectors(l.at, ring).setY(0);
        const r = _b.length();
        l.at.copy(ring).addScaledVector(_b.divideScalar(r || 1), clamp(r, 158, 285));
      }
      if ((this.trail += dt * 9) > 1) {
        this.trail = 0;
        this.onUnder(l.at, smooth(200, 30, Math.hypot(l.at.x - p.x, l.at.z - p.z)));
      }
      if (going && l.t > HUNT.under * this.calm && Math.hypot(l.at.x - p.x, l.at.z - p.z) < 40 && p.y < SEA + 145) this.strike(l, p);
      return;
    }
    const a = l.arm;
    if (!a || a.t === null) {
      l.arm = null;
      return this.go(l, 'under');
    }
    if (l.dazed > 0) l.t = Math.min(l.t, HUNT.up - 0.4);
    else if (l.t > HUNT.up + TELL && a.until === Infinity) a.until = Math.max(0.3, a.gone);
  }
  private strike(l: Limb, p: THREE.Vector3) {
    // it needs ice to come through: over open water it is at the edge of that
    for (const h of this.field.air.u.uPools.value) {
      const x = l.at.x - h.x,
        z = l.at.z - h.y,
        r = Math.hypot(x, z) || 1;
      if (h.z > 0 && r < h.z + 24) l.at.set(h.x + (x / r) * (h.z + 24), SEA, h.y + (z / r) * (h.z + 24));
    }
    // as high as the ship is, and some way past that
    if (this.send(l, l.at, p, clamp((p.y - SEA + 62) / 167, 0.62, ARM.long))) this.go(l, 'up');
  }
  /** Freed: it is seen for a while, and goes. */
  private leave(l: Limb, dt: number, p: THREE.Vector3) {
    const was = l.free;
    l.free += dt;
    l.mark.alive = false;
    const a = l.arm;
    // (once it is home another of them may have it)
    if (a?.t === null) l.arm = null;
    else if (a) {
      a.freed = l.free * 7.5;
      a.tame = true;
      this.face(l, p, 1.2, dt);
      if (l.free > STAYS && a.until === Infinity) a.until = Math.max(0.3, a.gone);
    }
    if (was <= GONE && l.free > GONE) this.onGone(l);
  }

  /* ---------- what is done to them ---------- */
  /** Their crystals are to be seen and hit: not from under the ice. */
  show = true;
  /** True if that was the end of it. */
  hurt(m: SandMark, n: number) {
    const r = this.rocks.find(k => k.mark === m);
    if (r) {
      if (r.state === 'none') return false;
      m.hp -= n;
      m.hit = 1;
      if (m.hp > 0) return false;
      this.smash(r);
      return true;
    }
    const l = this.limbs.find(k => k.mark === m);
    if (!l || l.free >= 0 || m.hp <= 0) return false;
    m.hp -= n * (l.dazed > 0 || l.step === 'lie' ? 1.35 : 1);
    m.hit = 1;
    if (m.hp > 0) return false;
    m.hp = 0;
    l.free = 0;
    m.alive = false;
    if (l.block) this.smash(l.block);
    l.dazed = 0;
    this.onFreed(l);
    return true;
  }
  /** A bomb: blocks go, and the one under the ice is driven up out of it, stunned. */
  blown(at: THREE.Vector3, R: number) {
    for (const r of this.rocks) if (r.state !== 'none' && r.block.far(at) < R) this.smash(r);
    for (const l of this.limbs) if (this.on && l.free < 0 && l.step === 'under' && Math.hypot(l.at.x - at.x, l.at.z - at.z) < R + 26 && at.y < SEA + R + 30) {
      this.strike(l, _a.copy(l.at).setY(SEA + 40));
      l.dazed = 4.5;
    }
  }
}
/** Seconds a freed arm stays, and until the sun is in over where it was. */
const STAYS = 3.1,
  GONE = 4.2;
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e1 = V(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
void rand;
