/* SKYHENGE GUARDIANS / comet.ts
   What comes by among the stars now and then once the whale is free: a comet, somewhere else each time, with runes in it. It is seen far off first, comes past, and goes round the worlds
   for as long as anybody is after it. Whoever flies at it is taken along bit by bit, and in its tail all the way, so that there it lies still and can be flown about in. What is inside is shut
   in ice: it sheds lumps of that at whoever is behind it, and lights too, a word at a time. The ice comes off slab by slab, and then the stone in it opens. What it looks like is in iceheart.ts
   and comettail.ts, what it pays in upgrades.ts, and docs/starhenge.md says why it goes the way it does. */
import * as THREE from 'three';
import { STARS } from './carvings';
import { LONG, Tail, wide } from './comettail';
import { TAU, clamp, damp, lerp, rand, smooth } from './config';
import { Glyphs, ICE, IceHeart, LIGHTS, LUMPS, Lumps, SLABS, STONE } from './iceheart';
import type { Berth } from './comettail';
import type { Lump } from './iceheart';
import type { PlayerSkiff } from './entities';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Seconds until one comes: after coming in, and after the last. */
const FIRST = [35, 55] as const,
  AGAIN = [150, 230] as const,
  /** How far off it is when it is first seen, how near it comes by, how far from the great world it goes round, and how long it stays with nobody after it. */
  FROM = 5800,
  BY = 420,
  ROUND = 2150,
  STAYS = 190,
  /** m/s: far off, as it comes by, going round, held back for whoever is headed for it, and with somebody in its tail. */
  PACE = { far: 340, by: 215, round: 108, wait: 88, ridden: 124 } as const,
  /** The tightest it turns, in metres. */
  TIGHT = 820,
  /** What it can take: each slab of ice, and the stone. */
  HP = { slab: 21, heart: 64 } as const,
  /** From how far off it can be aimed at, as a gun's own reach is told there. */
  FAR = 205,
  /** How far out it takes along whoever is headed for it from behind, and from how near altogether. */
  TAKES = [1500, 850] as const,
  /** Seconds from the crack that says so to the lump itself. */
  TELL = 0.75,
  HURTS = 8,
  /** m/s it blows back, close to. */
  WIND = 62;
/** How it sheds, one after another. */
const SHEDS = ['handful', 'ring', 'handful', 'row'] as const;
type Mood = 'away' | 'come' | 'round' | 'open' | 'leave';
/** Something it had better go round: where, how wide, and how much of that nobody can see through. */
export interface Shoal {
  readonly at: THREE.Vector3;
  readonly r: number;
  readonly solid: number;
}
interface Loose extends Lump, Berth {
  /** How fast it goes back along the tail, and to the sides. */
  v: number;
  va: number;
  vb: number;
  hp: number;
  readonly turn: THREE.Vector3;
  big: number;
  t: number;
  /** It has been by the ship, near enough to be heard. */
  past: boolean;
}
interface Wish extends Berth {
  readonly at: THREE.Vector3;
  rune: string;
  size: number;
  k: number;
  t: number;
  /** Drawn to the ship: seconds of that. */
  drawn: number;
  /** Which word it is of, and how many there are in that. */
  word: number;
  of: number;
}
/** What the world does about it: all that needs more than the comet itself. */
export interface CometHears {
  /** Seen for the first time, at its nearest, and gone again. */
  come(at: THREE.Vector3): void;
  by(at: THREE.Vector3): void;
  /** The ship is in its tail, or out of it again. */
  ride(on: boolean): void;
  tell(at: THREE.Vector3): void;
  /** A lump of ice meets the ship from that way, breaks, or goes by. */
  hit(way: THREE.Vector3, much: number): void;
  burst(at: THREE.Vector3, r: number, vel: THREE.Vector3): void;
  close(at: THREE.Vector3): void;
  /** A light is taken: the nth of its word, and whether that was all of it. */
  wish(at: THREE.Vector3, n: number, all: boolean): void;
  slab(at: THREE.Vector3, left: number, vel: THREE.Vector3): void;
  /** The stone breaks open, and then what was in it comes out, a handful at a time. */
  open(at: THREE.Vector3, vel: THREE.Vector3): void;
  pour(at: THREE.Vector3): void;
  /** Whatever it fired goes along too. */
  tow(by: THREE.Vector3): void;
}

export class Comet {
  readonly root = new THREE.Group();
  readonly tail = new Tail();
  readonly heart = new IceHeart();
  private readonly ice = new Lumps(this.heart.u);
  private readonly lights = new Glyphs();
  mood: Mood = 'away';
  /** Seconds in that, and seconds until the next one. */
  private at = 0;
  rest = 60;
  private on = false;
  readonly pos = V();
  readonly way = V(0, 0, 1);
  speed = 0;
  /** Which way round the great world it goes. */
  private readonly axis = V(0, 1, 0);
  private readonly turned = new THREE.Quaternion();
  private readonly vel = V();
  /** How brightly it is there at all. */
  private lit = 0;
  /** Where the ship is in its tail, how far it is taken along, from 0 to 1, and whether it is in there. */
  readonly berth: Berth = { d: 9999, a: 0, b: 0, r: 9999 };
  took = 0;
  /** How fast it makes its way up the tail, in m/s. */
  private gains = 0;
  private wasAt = 0;
  riding = false;
  /** Seconds of that, this time, and ever. */
  rode = 0;
  /** Something to head for, for whoever points that way. */
  goal: THREE.Vector3 | null = null;
  private readonly aimed = V();
  private readonly loose: Loose[] = [];
  private readonly wishes: Wish[] = [];
  private hurl = 3;
  /** Which way it sheds next, and seconds until the lump that comes after a ring of them. */
  private turnOf = 0;
  private late = -1;
  private told = -1;
  private wishT = 5;
  private words = 0;
  private taken = new Map<number, number>();
  private bared = 0;
  private poured = 0;
  private near = false;
  readonly slabs: readonly SandMark[];
  readonly stone: SandMark;
  readonly marks: readonly SandMark[];

  constructor(
    private readonly mid: THREE.Vector3,
    private readonly shoals: () => readonly Shoal[],
    private readonly hears: CometHears,
  ) {
    const mark = (r: number): SandMark => ({ kind: 'sand', role: 'boss', pos: V(0, -1e5, 0), vel: V(), r2: r * r, alive: false, sh: 0, hp: 0, hit: 0, far: FAR });
    this.slabs = Array.from({ length: SLABS }, () => mark(14));
    this.stone = mark(STONE + 2);
    this.marks = [...this.slabs, this.stone];
    this.root.add(this.tail.root, this.heart.root, this.ice.root, this.lights.mesh);
    this.root.visible = false;
  }
  /** Whether there can be one now, and that there is none yet. */
  begin(on: boolean) {
    this.on = on;
    this.rest = rand(...FIRST);
    this.gone();
  }
  private gone() {
    this.let(0);
    this.mood = 'away';
    this.root.visible = this.riding = this.near = false;
    this.took = this.lit = this.speed = this.rode = 0;
    this.goal = null;
    this.loose.length = this.wishes.length = 0;
    for (const m of this.marks) m.alive = false;
    this.berth.d = this.berth.r = 9999;
  }
  /** One comes, from somewhere before that eye: never through a world, and where it can be seen. `slant` is how far to a side the picture reaches, in radians. */
  come(eye: THREE.Vector3, look: THREE.Quaternion, slant: number, from = FROM) {
    this.gone();
    const best = V();
    let most = -Infinity,
      hand = 1;
    for (let i = 0; i < 72; i++) {
      // in the picture if there is room for it there, and if not, wherever there is
      const wide = i > 55,
        side = i % 2 ? 1 : -1,
        a = side * (wide ? rand(0.3, 1.5) : slant * rand(0.45, 0.8)),
        b = wide ? rand(-0.4, 1.3) : rand(0.08, 0.3),
        go = _a.set(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)).applyQuaternion(look);
      let room = Infinity;
      for (const o of this.shoals()) {
        const to = _b.subVectors(o.at, eye),
          along = clamp(to.dot(go), 0, from);
        room = Math.min(room, to.distanceTo(_c.copy(go).multiplyScalar(along)) - o.solid);
      }
      // a clear way is what counts. Which of those it takes is left to chance
      room = Math.min(room, 0) + rand(0, 90) - (wide ? 400 : 0);
      if (room > most) [most, hand] = [room, side, best.copy(go)];
    }
    this.pos.copy(eye).addScaledVector(best, from);
    this.way.copy(best).negate();
    // it goes across what is seen, so that its tail is a stroke over the sky and not a point
    this.way.applyAxisAngle(_a.set(0, 1, 0).applyQuaternion(look), rand(0.75, 0.95) * -hand).normalize();
    this.tail.begin(this.pos, this.way);
    this.mood = 'come';
    this.at = 0;
    this.speed = PACE.far;
    this.turned.random();
    this.root.visible = true;
    const { u, state } = this.heart;
    u.uBare.value = u.uOpen.value = u.uHit.value = u.uGold.value = 0;
    for (const s of state) s.set(0, 0, 0);
    for (const m of this.slabs) m.hp = HP.slab;
    this.stone.hp = HP.heart;
    this.hurl = 3.4;
    this.turnOf = 0;
    this.late = -1;
    this.told = -1;
    this.wishT = 2.5;
    this.words = this.bared = this.poured = 0;
    this.taken.clear();
    this.hears.come(this.pos);
  }
  /** `left` are the seconds until the next. */
  private away() {
    this.gone();
    this.rest = rand(...AGAIN);
  }
  get left() {
    return this.slabs.filter(m => m.hp > 0).length;
  }

  /** `clear` is whether the ship is out where it could see one. Returns how far the ship was taken along. */
  update(dt: number, s: PlayerSkiff, clear: boolean, look: THREE.Quaternion, slant: number) {
    if (!this.on) return;
    if (this.mood === 'away') {
      if ((this.rest -= clear ? dt : dt * 0.25) < 0 && clear) this.come(s.pos, look, slant);
      return;
    }
    this.at += dt;
    this.steer(dt, s);
    this.carry(dt, s);
    this.crack(dt, s);
    this.shed(dt, s);
    this.wish(dt, s);
    this.show(dt, s);
  }

  /** Where it goes. It turns slowly, and looks far ahead. */
  private steer(dt: number, s: PlayerSkiff) {
    const { pos, way, mood, mid } = this,
      off = pos.distanceTo(s.pos),
      want = _w.copy(way),
      out = _r.subVectors(pos, mid),
      far = out.length();
    out.divideScalar(far || 1);
    if (mood === 'come') {
      // past the ship, on the side it is on already
      const to = _a.subVectors(s.pos, pos),
        ahead = to.dot(way),
        side = _b.copy(way).multiplyScalar(ahead).sub(to);
      if (side.lengthSq() < 1) side.set(0, 1, 0).cross(way);
      want.copy(to).addScaledVector(side.normalize(), BY + Math.max(0, ahead - 1300) * 0.6);
      // and over the head of whoever is near the ground of the great world, or that would hide it
      _b.subVectors(s.pos, mid);
      const low = smooth(3000, 1200, _b.length());
      want.addScaledVector(_b.normalize(), low * (650 + 0.35 * Math.max(0, ahead))).normalize();
      if (ahead < 900 || this.at > 40) {
        this.mood = 'round';
        this.at = 0;
        this.axis.crossVectors(out, way);
        if (this.axis.lengthSq() < 0.04) this.axis.set(0, 1, 0);
        this.axis.normalize();
      }
    } else if (mood === 'leave') want.copy(way).addScaledVector(out, 0.8).normalize();
    else {
      const high = pos.distanceTo(mid) * out.dot(this.axis);
      want.crossVectors(this.axis, out).normalize().addScaledVector(out, clamp((ROUND - far) / 800, -0.9, 0.9)).addScaledVector(this.axis, -clamp(high / 1400, -0.5, 0.5)).normalize();
    }
    // round whatever is in the way of that
    for (const o of this.shoals()) {
      const to = _a.subVectors(o.at, pos),
        d = to.length(),
        ahead = clamp(to.dot(way), 0, 2600),
        miss = _b.copy(way).multiplyScalar(ahead).sub(to),
        m = miss.length();
      if (d > 3400 || m > o.r) continue;
      if (m < 1) miss.copy(this.axis);
      want.addScaledVector(miss.normalize(), 2.4 * smooth(o.r, o.r * 0.55, m) * smooth(3400, 1200, d));
    }
    want.normalize();
    // it goes by fast, and only after that does it settle down to be caught up with
    const { by, round, ridden, wait } = PACE,
      fresh = mood === 'round' ? smooth(11, 3, this.at) : 1,
      pace =
        mood === 'come' ? lerp(by, PACE.far, smooth(1500, 4600, off)) : mood === 'leave' ? lerp(this.speed, 420, 1) : this.riding ? ridden : lerp(this.goal ? wait : lerp(round, 135, smooth(2200, 4500, off)), by, fresh);
    this.speed = damp(this.speed, pace, mood === 'come' ? 1.2 : 0.5, dt);
    const turn = Math.acos(clamp(way.dot(want), -1, 1));
    if (turn > 1e-4) {
      _a.crossVectors(way, want);
      if (_a.lengthSq() < 1e-8) _a.copy(this.axis);
      // it comes round softly, as something heavy does
      way.applyAxisAngle(_a.normalize(), Math.min(turn, 1) * Math.min(1, (this.speed / TIGHT) * dt)).normalize();
    }
    if (mood === 'round' && !this.riding && this.at > STAYS && off > 700) {
      this.mood = 'leave';
      this.at = 0;
    }
    if (mood === 'round' && this.riding) this.at = clamp(this.at, 11, STAYS - 45);
    if (mood === 'leave' && off > 9500) this.away();
    if (!this.near && off < 950 && this.mood !== 'away') {
      this.near = true;
      this.hears.by(pos);
    }
  }

  /** The ship goes along: not at all from far off, and in the tail wholly, wherever that bends to. */
  private carry(dt: number, s: PlayerSkiff) {
    const { berth, pos, way, tail, mood } = this,
      speed = s.vel.length() || 1,
      was = _p.copy(pos);
    if (pos.distanceTo(s.pos) < 3200) tail.find(s.pos, berth);
    else berth.d = berth.r = 9999;
    const { d, a, b, r } = berth;
    this.gains = this.riding && dt > 0 ? damp(this.gains, clamp((this.wasAt - d) / dt, 0, 90), 6, dt) : 0;
    this.wasAt = d;
    if (d < 9000) tail.at(d, a, b, _o, _t);
    pos.addScaledVector(way, this.speed * dt);
    tail.go(pos, way);
    if (s.dead) {
      this.let(0);
      return;
    }
    const here = r / wide(Math.max(0, d)),
      along = s.vel.dot(_t) / speed;
    // into it from any side, as long as it is flown along and not across
    if (!this.riding && d > -90 && d < 1700 && here < 1.15 && along > 0.2 && mood !== 'leave' && !(mood === 'open' && this.at > 3)) {
      this.riding = true;
      this.rode = 0;
      this.hurl = Math.max(this.hurl, 2.6);
      this.hears.ride(true);
    }
    if (this.riding && (d < -210 || d > 2100 || here > 2 || mood === 'leave' || mood === 'away')) this.let();
    if (this.riding) this.rode += dt;
    // headed for it, or for what it trails
    const off = pos.distanceTo(s.pos);
    this.goal = null;
    let aim = 0;
    if (off < 6000 && mood !== 'open' && mood !== 'leave') {
      for (const back of [0, 260, 620, 1100]) {
        const k = _a.subVectors(tail.at(back, 0, 0, _b), s.pos).normalize().dot(s.vel) / speed;
        if (k > aim) {
          aim = k;
          this.aimed.copy(_b);
        }
      }
      if (aim > 0.9 && speed > 12) this.goal = this.aimed;
    }
    this.took = damp(this.took, this.riding ? 1 : this.goal && d > -40 ? smooth(TAKES[0], TAKES[1], this.aimed.distanceTo(s.pos)) * (mood === 'round' ? smooth(4, 10, this.at) : 0) : 0, this.riding ? 0.5 + this.rode * 1.2 : 1.6, dt);
    if (this.took < 0.002 || d > 9000) return;
    // straight along with it from outside, and round its bends from inside
    const k = this.took,
      inside = smooth(2.6, 1.4, here) * smooth(-420, -120, d) * smooth(2400, 1900, d);
    tail.at(d, a, b, _a, _b);
    const by = _a.sub(_o).multiplyScalar(inside).addScaledVector(_c.subVectors(pos, was), 1 - inside).multiplyScalar(k);
    s.pos.add(by);
    for (const t of s.trails) t.carry(by);
    this.hears.tow(by);
    if (inside > 0) {
      this.bend.identity().slerp(_q.setFromUnitVectors(_t, _b), inside * k);
      s.vel.applyQuaternion(this.bend);
    } else this.bend.identity();
    if (this.riding) {
      s.boost = Math.min(s.st.cell, s.boost + dt * 0.12);
      // its breath blows whoever comes too close, or waits before it, back into the tail
      const breath = _c.copy(_b).multiplyScalar(-WIND * smooth(105, 45, Math.hypot(Math.max(d, 0), r)) * smooth(-220, -60, d) * dt);
      s.pos.add(breath);
      for (const t of s.trails) t.carry(breath);
    }
    // nobody flies through it
    const to = _a.subVectors(s.pos, pos),
      least = (this.left ? ICE : STONE) + 5,
      from = to.length();
    if (mood !== 'open' && from < least) {
      to.divideScalar(from || 1);
      s.pos.addScaledVector(to, least - from);
      const into = -s.vel.dot(to);
      if (into > 0) {
        s.vel.addScaledVector(to, into * 1.25);
        if (into > 14) this.hears.hit(to, 0);
      }
    }
  }
  /** How the way has turned since the last time, for the view of whoever is in it. */
  readonly bend = new THREE.Quaternion();
  /** It lets go of the ship. */
  private let(k = this.took) {
    if (this.riding) this.hears.ride(false);
    this.riding = false;
    this.took = k;
  }

  /** Its slabs and its stone, as things to be shot at. It turns whole ones to whoever is behind it, or they would have to wait. */
  private crack(dt: number, s: PlayerSkiff) {
    const { heart, pos, turned, slabs, stone, vel, took, mood } = this,
      { u, state } = heart,
      eye = _e.subVectors(s.pos, pos),
      far = eye.length();
    eye.divideScalar(far || 1);
    vel.copy(this.way).multiplyScalar(this.speed);
    let best = -2;
    const to = _f;
    slabs.forEach((m, i) => {
      if (m.hp <= 0) return;
      const k = _a.copy(heart.slabs[i]).applyQuaternion(turned).dot(eye);
      if (k > best) {
        best = k;
        to.copy(_a);
      }
    });
    const slow = far < 1200 ? smooth(0.35, 0.8, best) : 1;
    if (best > -2 && slow < 1) {
      _a.crossVectors(to, eye);
      if (_a.lengthSq() < 1e-4) _a.set(0, 1, 0);
      turned.premultiply(_q.setFromAxisAngle(_a.normalize(), 0.75 * (1 - slow) * dt));
    }
    turned.premultiply(_q.setFromAxisAngle(_a.set(0.42, 0.86, 0.29).normalize(), (this.left ? 0.16 : 0.24) * dt)).normalize();
    const there = this.lit > 0.4 && far < 1300 && mood !== 'open' && mood !== 'leave' && !s.dead;
    slabs.forEach((m, i) => {
      const st = state[i];
      st.z = Math.max(0, st.z - dt * 5);
      m.hit = st.z;
      _a.copy(heart.slabs[i]).applyQuaternion(turned);
      m.pos.copy(pos).addScaledVector(_a, ICE - 7);
      m.vel.copy(vel).multiplyScalar(1 - took);
      m.alive = there && m.hp > 0 && _a.dot(eye) > 0.12;
    });
    stone.pos.copy(pos);
    stone.vel.copy(vel).multiplyScalar(1 - took);
    this.bared = this.left ? 0 : this.bared + dt;
    stone.alive = there && stone.hp > 0 && this.bared > 0.5;
    u.uHit.value = stone.hit = Math.max(0, stone.hit - dt * 5);
    u.uBare.value = damp(u.uBare.value, this.left ? 0.35 * (1 - this.left / SLABS) : 0.6 + 0.6 * (1 - stone.hp / HP.heart), 2, dt);
    if (mood !== 'open') return;
    u.uOpen.value += dt * (this.at < 0.5 ? 0.9 : 1.05);
    u.uGold.value = smooth(0, 0.5, this.at);
    if (this.poured < 3 && this.at > 0.15 + this.poured * 0.45) {
      this.poured++;
      this.hears.pour(pos);
    }
    if (this.at > 5.5 && this.riding) this.let();
    if (this.at > 11) this.away();
  }
  hurt(c: SandMark, dmg: number) {
    if (!c.alive || c.hp <= 0) return false;
    c.hp -= dmg;
    c.hit = 1;
    const i = this.slabs.indexOf(c);
    if (i >= 0) {
      const s = this.heart.state[i];
      s.y = clamp(1 - c.hp / HP.slab, 0, 1);
      s.z = 1;
      if (c.hp > 0) return false;
      s.x = 1;
      c.alive = false;
      this.hears.slab(c.pos, this.left, this.vel);
      // it goes to pieces, and they go back past whoever broke it
      const { d, a, b } = this.tail.find(c.pos, _berth);
      for (let n = 0; n < 4; n++) this.throw(d + 4, a + rand(-9, 9), b + rand(-9, 9), rand(2.2, 4.2), rand(58, 84), rand(-16, 16), rand(-16, 16));
      this.hurl = Math.max(this.hurl, 1.8);
      return true;
    }
    if (c.hp > 0) return false;
    c.alive = false;
    this.mood = 'open';
    this.at = 0;
    this.told = -1;
    this.goal = null;
    this.hears.open(this.pos, this.vel);
    for (let k = 0; k < 2; k++) this.word(k * 34, 9);
    return true;
  }

  private throw(d: number, a: number, b: number, big: number, v: number, va = 0, vb = 0) {
    if (this.loose.length >= LUMPS) this.loose.shift();
    this.loose.push({ at: V(), q: new THREE.Quaternion().random(), way: V(), turn: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.6, 2.4)), r: big, big, d, a, b, v, va, vb, hp: big > 5 ? 3 : 2, t: 0, past: false });
  }
  /** It cracks, and a moment after that lumps of it come back through the tail, one of them always at the ship. */
  private shed(dt: number, s: PlayerSkiff) {
    const { tail, berth, loose, mood } = this,
      done = 1 - this.left / SLABS;
    if (mood === 'round' && this.riding && berth.d > 40) {
      this.hurl -= dt;
      if (this.late > 0 && (this.late -= dt) <= 0) {
        const v = clamp(berth.d / 2, 60, 100),
          t = (Math.max(60, berth.d) - 14) / (v + this.gains);
        this.throw(14, berth.a * 0.16, berth.b * 0.16, 6, v, (berth.a * 0.84) / t, (berth.b * 0.84) / t);
      }
      if (this.told < 0 && this.hurl < TELL) {
        this.told = 0;
        this.hears.tell(this.pos);
      }
      if (this.hurl < 0) {
        this.told = -1;
        this.hurl = rand(3.6, 4.6) - 1.5 * done;
        const n = 4 + Math.round(3 * done),
          far = Math.max(60, berth.d),
          v = clamp(far / 2.1, 56, 96),
          t = (far - 14) / (v + this.gains),
          kind = SHEDS[this.turnOf++ % SHEDS.length];
        if (kind !== 'handful') {
          // a ring of them, with room for whoever stays in the middle of it until the next one comes, or a row right across, to be got over or under
          const lean = rand(TAU),
            all = kind === 'ring' ? 10 : 9;
          for (let i = 0; i < all; i++) {
            const A = kind === 'ring' ? lean + (i / all) * TAU : lean,
              R = kind === 'ring' ? 27 : (i - (all - 1) / 2) * 17,
              a = berth.a + Math.cos(A) * R,
              b = berth.b + Math.sin(A) * R;
            this.throw(14, a * 0.16, b * 0.16, rand(4, 5.4), v, (a * 0.84) / t, (b * 0.84) / t);
          }
          this.late = kind === 'ring' ? 0.95 : -1;
          return;
        }
        for (let i = 0; i < n; i++) {
          // where the ship is now: whoever moves is missed by it
          const A = rand(TAU),
            R = i ? wide(far) * Math.sqrt(rand(0.02, 0.6)) : 0,
            a = clamp(i ? Math.cos(A) * R : berth.a, -130, 130),
            b = clamp(i ? Math.sin(A) * R : berth.b, -130, 130),
            a0 = a * 0.16,
            b0 = b * 0.16,
            late = i ? rand(0, 0.7) : 0;
          this.throw(14 - late * v, a0, b0, i ? rand(3.2, 7.5) : rand(4.6, 6.6), v * (i ? rand(0.92, 1.12) : 1), (a - a0) / t, (b - b0) / t);
        }
      }
    }
    if (!loose.length) return;
    const bolts = this.bolts?.() ?? [];
    for (let i = loose.length - 1; i >= 0; i--) {
      const l = loose[i];
      l.t += dt;
      l.d += l.v * dt;
      l.a += l.va * dt;
      l.b += l.vb * dt;
      l.r = l.big * smooth(-6, 26, l.d) * smooth(LONG, LONG * 0.6, l.d);
      tail.at(l.d, l.a, l.b, l.at, _t);
      const { x, y } = l.turn;
      l.q.premultiply(_q.setFromAxisAngle(_b.set(x, y, 0.4).normalize(), l.turn.length() * dt));
      // seen from the tail it goes back, whatever it does out there
      l.way.copy(_t).negate();
      if (l.d > LONG * 0.95) {
        loose.splice(i, 1);
        continue;
      }
      const near = l.at.distanceTo(s.pos);
      let burst = false;
      if (l.r > 1) {
        for (const q of bolts)
          if (q.life > 0 && q.p.distanceToSquared(l.at) < (l.r + 2.6) ** 2) {
            q.life = 1e-6; // spent
            l.hp -= q.dmg;
            if (l.hp <= 0) burst = true;
          }
        if (!burst && !s.dead && !s.phased && near < l.r * 0.92 + 1.7) {
          burst = true;
          this.hears.hit(_b.subVectors(s.pos, l.at).normalize(), l.big > 3 ? HURTS : HURTS - 3);
        }
      }
      if (burst) {
        this.hears.burst(l.at, l.r, _c.copy(this.vel).addScaledVector(l.way, l.v * 0.5));
        loose.splice(i, 1);
      } else if (!l.past && l.d > berth.d) {
        l.past = true;
        if (near < 26 + l.r && this.riding) this.hears.close(l.at);
      }
    }
  }
  /** What shots there are in the air: those break ice. */
  bolts: (() => readonly { life: number; readonly p: THREE.Vector3; readonly dmg: number }[]) | null = null;

  /** A word of lights, that winds back through the tail. */
  private word(d: number, r = 0) {
    const { berth } = this,
      word = STARS.wishes[this.words % STARS.wishes.length],
      lean = rand(TAU),
      spin = Math.random() < 0.5 ? 1 : -1,
      id = ++this.words,
      from = clamp(berth.d, 80, 900),
      R = r || clamp(wide(from) * 0.4, 14, 40),
      // near where the ship is, not on top of it
      a = r ? 0 : clamp(berth.a * 0.6, -50, 50),
      b = r ? 0 : clamp(berth.b * 0.6, -50, 50);
    [...word].forEach((rune, n) => {
      if (rune === ' ' || this.wishes.length >= LIGHTS) return;
      const A = lean + spin * n * 0.85;
      this.wishes.push({ at: V(), rune, size: 4.2, k: 0, t: 0, d: d - n * 17, a: a + Math.cos(A) * R, b: b + Math.sin(A) * R, r: R, drawn: 0, word: id, of: word.trim().length });
    });
    this.taken.set(id, 0);
  }
  private wish(dt: number, s: PlayerSkiff) {
    const { wishes, tail, berth } = this;
    if (this.mood === 'round' && this.riding && berth.d > 30 && this.words < 4 && (this.wishT -= dt) < 0) {
      this.wishT = rand(8, 11);
      this.word(10);
    }
    for (let i = wishes.length - 1; i >= 0; i--) {
      const l = wishes[i];
      l.t += dt;
      if (l.drawn) {
        l.drawn += dt;
        l.at.lerp(s.pos, 1 - Math.exp(-(7 + l.drawn * 30) * dt));
        l.size = 4.2 * smooth(0.5, 0.05, l.drawn);
        if (l.at.distanceTo(s.pos) < 5 || l.drawn > 0.5) {
          const n = (this.taken.get(l.word) ?? 0) + 1;
          this.taken.set(l.word, n);
          wishes.splice(i, 1);
          this.hears.wish(s.pos, n - 1, n === l.of);
        }
        continue;
      }
      // it opens out from the head as it goes
      l.d += 34 * dt;
      const k = smooth(-10, 90, l.d);
      tail.at(l.d, l.a * k, l.b * k, l.at);
      l.k = smooth(0, 30, l.d) * smooth(1900, 1300, l.d) * (this.mood === 'open' ? smooth(10, 7, this.at) : 1);
      if (l.d > 1900) wishes.splice(i, 1);
      else if (l.d > 20 && !s.dead && l.at.distanceTo(s.pos) < 19) l.drawn = 0.001;
    }
  }

  private show(dt: number, s: PlayerSkiff) {
    const { heart, tail, mood, pos } = this;
    if (mood === 'away') return;
    this.lit = damp(this.lit, mood === 'open' ? smooth(11, 6, this.at) : mood === 'leave' ? smooth(9500, 6500, pos.distanceTo(s.pos)) : 1, mood === 'come' ? 1.6 : 4, dt);
    const { u } = heart,
      here = this.berth.r / wide(Math.max(0, this.berth.d)),
      inside = this.berth.d < 2600 ? smooth(1.25, 0.7, here) * smooth(-140, 20, this.berth.d) : 0;
    this.within = damp(this.within, inside, 4, dt);
    u.uOn.value = this.lit * (mood === 'open' ? 1 + 2.4 * smooth(0.8, 0.05, this.at) - 0.5 * smooth(0.5, 3, this.at) : 1);
    u.uNear.value = this.within;
    tail.show(this.lit, this.within, u.uGold.value);
    heart.put(pos, this.turned);
    this.ice.show(this.loose);
    this.lights.show(this.wishes);
  }
  within = 0;
}
const _a = V(),
  _b = V(),
  _c = V(),
  _e = V(),
  _f = V(),
  _o = V(),
  _p = V(),
  _r = V(),
  _t = V(0, 0, 1),
  _w = V(),
  _q = new THREE.Quaternion(),
  _berth: Berth = { d: 0, a: 0, b: 0, r: 0 };
