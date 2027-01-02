/* SKYHENGE GUARDIANS / tentacles.ts
   The octopus's arms, each by itself, long before there is anything more of it to see. One lies under the ice with its end against it, the ice swells and cracks (`TELL`), and then it
   comes through: out of the hole end first, as long as it has room for and thicker all the way, and back down the same way. So it is never lifted or lowered, only pushed out.
   What it does out there is a way for each place along it to lean (`pose`), which it is pulled toward like something heavy: near the ice it obeys, and its end comes after.
   Each way of coming (`Act`) moves like no other one does.
   Ice is solid to them: what is slender breaks, and round what is not they lie (`meet`). */
import * as THREE from 'three';
import { clamp, lerp, rand, smooth } from './config';
import { SEA } from './icelook';
import { ARMS, BONES, LONG, THICK } from './kraken';
import { Icebreak } from './icebreak';
import { Block } from './icework';
import { frail } from './shatter';
import type { Icefield } from './icefield';
import type { Hard } from './icework';
import type { Kraken } from './kraken';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** rear: stands up and bends its end toward whoever comes. lash: stands up, and falls across the way. sweep: lies low over the ice and is swung round. arch: a pair of them meets
    over the way, and closes. spike: shoots straight up out of the way itself, and is gone again. reach: comes out of a wall and gropes. grope: the same under the ice, out of the dark. */
export type Act = 'rear' | 'lash' | 'sweep' | 'arch' | 'spike' | 'reach' | 'grope';
/** Seconds the ice swells before it gives. */
export const TELL = 0.95;
/** How long each is out before it goes back, and how much of it there is, of 1. */
const OUT: Record<Act, readonly [secs: number, long: number]> = { rear: [2.3, 0.72], lash: [1.75, 0.98], sweep: [1.75, 0.98], arch: [2.6, 0.95], spike: [1.15, 0.5], reach: [1.9, 0.66], grope: [2.9, 0.62] },
  /** When, after it came out, the lash begins to fall and when it is down, and the same for the sweep. */
  FALLS = [0.45, 0.95] as const,
  SWINGS = [0.5, 1.15] as const,
  BACK = 1.15,
  /** How far into the ice it reaches, in metres. */
  ROOT = 9,
  SIZE = 0.86,
  L = LONG * SIZE,
  STEP = L / (BONES - 1),
  /** How many shots make one let go. */
  PLUCK = 7;
const fat = (i: number) => SIZE * (THICK * (1 - i / (BONES - 1)) ** 0.78 + 0.7);

export class Tentacle {
  act: Act = 'rear';
  /** Seconds since it was sent, which is before it can be seen by as much as it is late, or null. */
  t: number | null = null;
  readonly at = V();
  /** Out of the ice, the way it bends, and across both. */
  readonly n = V(0, 1, 0);
  readonly f = V();
  readonly b = V();
  side = 1;
  ice: Icebreak | null = null;
  /** What it comes out of, if that is not the sea. */
  host: Hard | null = null;
  /** How much of it there is at the most, and how much of it is out, in metres. */
  most = 0;
  out = 0;
  /** Seconds after it came out when it starts back. */
  until = 0;
  hurt = 0;
  /** One that has a fight of its own to fight (fourarms.ts): how it holds itself is said from there, it stays out until it is sent back, and no shot makes it let go. */
  will: ((q: number, u: number, to: { lean: number; turn: number }) => void) | null = null;
  /** How far the void has gone from it, in bones to both sides of `heart`. */
  freed = 0;
  /** It is not striking at anybody just now, so whoever brushes against it is only turned aside. */
  tame = false;
  heart = 12;
  readonly p = Array.from({ length: BONES }, () => V());
  private readonly was = Array.from({ length: BONES }, () => V());
  readonly up = Array.from({ length: BONES }, () => V(0, 1, 0));
  private readonly lean = new Float32Array(BONES);
  private readonly turn = new Float32Array(BONES);
  private readonly dl = new Float32Array(BONES);
  private readonly dt = new Float32Array(BONES);
  private fell = 0;
  /** How fast each place on it is going. */
  readonly v = Array.from({ length: BONES }, () => V());

  send(act: Act, at: THREE.Vector3, n: THREE.Vector3, f: THREE.Vector3, side: number, late: number, ice: Icebreak | null, long = 1, host: Hard | null = null) {
    this.act = act;
    this.most = L * OUT[act][1] * long;
    this.host = host;
    this.t = -late;
    this.at.copy(at);
    this.n.copy(n).normalize();
    this.side = side;
    this.aim(f);
    this.ice = ice;
    this.until = OUT[act][0];
    this.out = this.hurt = this.fell = this.freed = 0;
    this.will = null;
    this.tame = false;
    for (const a of [this.lean, this.turn, this.dl, this.dt]) a.fill(0);
    for (const v of this.v) v.set(0, 0, 0);
    this.lie(0);
    // (no wall is as flat as the sea)
    ice?.put(at, this.n, act === 'spike' ? 0.62 : act === 'reach' ? 0.74 : 1);
  }
  aim(f: THREE.Vector3) {
    this.f.copy(f).addScaledVector(this.n, -f.dot(this.n));
    if (this.f.lengthSq() < 1e-4) this.f.set(this.n.y, -this.n.x, 0);
    this.f.normalize();
    this.b.crossVectors(this.n, this.f);
  }
  /** Seconds since it came through, or below 0. */
  get gone() {
    return (this.t ?? -9) - (this.ice ? TELL : 0);
  }
  /** How far it should lean at `q` of what is out, from straight out of the ice toward `f`, and how far round. */
  private pose(q: number, u: number, to: { lean: number; turn: number }, far: number) {
    const w = Math.sin(u * 2.3 - q * 5 + this.side);
    to.turn = 0;
    if (this.will) return this.will(q, u, to);
    switch (this.act) {
      case 'rear':
        to.lean = -0.3 + 1.15 * smooth(0.2, 0.75, q) + 1.5 * smooth(0.7, 1, q) * (1 + 0.3 * w) + 0.13 * w;
        to.turn = 0.3 * Math.sin(u * 1.7 - q * 3);
        break;
      case 'lash': {
        const k = clamp((u - FALLS[0]) / (FALLS[1] - FALLS[0]), 0, 1) ** 1.6;
        to.lean = lerp(-0.2 - 0.3 * q + 2.4 * smooth(0.5, 1, q) + 0.1 * w, Math.PI / 2 + 0.06, k);
        to.turn = 0.12 * Math.sin(u * 1.4 - q * 4) * (1 - k);
        break;
      }
      case 'sweep': {
        const k = smooth(SWINGS[0], SWINGS[1], u);
        to.lean = 0.5 + 0.98 * smooth(0, 0.16, q) - 0.5 * smooth(0.82, 1, q) + 0.05 * w;
        to.turn = this.side * lerp(-1.35, 1.5, k);
        break;
      }
      case 'arch':
        to.lean = -0.16 + q * (2.55 + 0.9 * smooth(1.5, 2.3, u)) + 0.07 * w;
        to.turn = 0.16 * Math.sin(u * 1.9 + q * 3) * this.side;
        break;
      case 'spike':
        to.lean = 0.1 + 0.3 * Math.sin(u * 6 - q * 7) * q + 0.9 * smooth(0.7, 1, q);
        to.turn = q * 4.5 * this.side + u * 2.4;
        break;
      case 'reach':
      case 'grope':
        // toward whoever it is after, feeling about, with its end open
        to.lean = far * smooth(0, 0.45, q) + 0.26 * Math.sin(u * 3.1 - q * 6) * smooth(0.1, 0.5, q) - 1.1 * smooth(0.78, 1, q) * Math.cos(u * 2.2);
        to.turn = 0.35 * Math.sin(u * 2.1 - q * 4);
    }
  }
  /** Puts its places where its leanings lead, from the ice outward. What is not out yet is rolled up just behind the hole: laid out
      straight it would come out of the back of whatever it is in. */
  private lie(dt: number, low = -1e9, high = 1e9, hit?: (p: THREE.Vector3, i: number) => void, meet?: Meet) {
    const { p, was, v, up, at, n, f, b, lean, turn } = this,
      hid = L - this.out;
    p.forEach((o, i) => was[i].copy(o));
    _o.copy(at);
    let last = 0;
    for (let i = 0; i < BONES; i++) {
      const m = i * STEP - hid;
      if (m <= 0) {
        p[i].copy(at).addScaledVector(n, -ROOT * (1 - Math.exp(m / ROOT)));
        up[i].copy(f);
        continue;
      }
      const s = Math.sin(lean[i]),
        c = Math.cos(lean[i]);
      _w.copy(f).multiplyScalar(Math.cos(turn[i])).addScaledVector(b, Math.sin(turn[i]));
      _o.addScaledVector(n, c * (m - last)).addScaledVector(_w, s * (m - last));
      last = m;
      // on the ice it lies
      const rest = low + fat(i) * 0.6;
      if (_o.y < rest && m > 24) {
        if (this.was[i].y > rest + 1.5 && hit) hit(_o, i);
        _o.y = rest;
      }
      if (_o.y > high) _o.y = high;
      if (meet && m > 14) meet(this, _o, i, fat(i));
      p[i].copy(_o);
      up[i].copy(n).multiplyScalar(-s).addScaledVector(_w, c);
    }
    if (dt > 0) p.forEach((o, i) => v[i].subVectors(o, was[i]).divideScalar(dt).clampLength(0, 160));
  }
  /** Lets go and goes back where it came from. */
  flee() {
    if (this.t !== null && this.gone < this.until) this.until = Math.max(0.3, this.gone);
  }
  update(dt: number, see: THREE.Vector3, on: { through(t: Tentacle): void; slam(p: THREE.Vector3, n: number): void; back(t: Tentacle): void }, wet: boolean, meet?: Meet) {
    if (this.t === null) return;
    const before = this.gone;
    this.t += dt;
    const u = this.gone,
      { ice } = this;
    if (this.t < 0) return;
    if (u < 0) {
      // it pushes, twice, and then with everything
      const k = this.t / TELL;
      ice?.swell(0.34 * smooth(0.02, 0.2, k) + 0.24 * smooth(0.36, 0.5, k) + 0.42 * smooth(0.72, 1, k) + 0.05 * Math.sin(this.t * 46) * k);
      return;
    }
    if (before < 0) {
      ice?.burst();
      on.through(this);
    }
    const slow = this.act === 'grope' ? 1.9 : this.act === 'spike' ? 9 : 6.5,
      home = clamp((u - this.until) / BACK, 0, 1),
      to = this.most * (1 - Math.exp(-u * slow)) * (1 - home ** 1.5);
    if (this.act === 'grope') {
      // in the dark it feels for whoever comes, and never quite has them: it shrinks back from the lamp
      const near = Math.min(...this.p.map((p, i) => (i * STEP > L - this.out ? p.distanceTo(see) : 1e9)));
      this.out = near < 24 ? Math.max(0, this.out - (24 - near) * 9 * dt) : lerp(to, this.out, Math.exp(-6 * dt));
    } else this.out = to;
    if (u > this.until && before <= this.until) on.back(this);
    if (home > 0.7) ice?.shut();
    if (home >= 1) {
      this.t = null;
      return;
    }
    // whoever it is after
    let far = 0;
    if (!this.will && (this.act === 'rear' || this.act === 'reach' || this.act === 'grope')) {
      _w.subVectors(see, this.at);
      const d = _w.length();
      far = Math.min(1.25, Math.acos(clamp(_w.dot(this.n) / d, -1, 1)));
      _w.addScaledVector(this.n, -_w.dot(this.n));
      if (_w.lengthSq() > 9) this.aim(_w.normalize().lerp(this.f, Math.exp(-2.4 * dt)));
    }
    const steps = Math.ceil(dt / 0.017),
      h = dt / steps,
      hid = L - this.out;
    for (let k = 0; k < steps; k++)
      for (let i = 0; i < BONES; i++) {
        const m = i * STEP - hid;
        // it comes out straight
        if (m <= 0) {
          this.lean[i] = this.turn[i] = this.dl[i] = this.dt[i] = 0;
          if (this.act === 'sweep') this.turn[i] = -1.35 * this.side;
          continue;
        }
        const q = m / Math.max(this.out, 1);
        this.pose(q, u, _to, far);
        // on the way back it only slides
        if (home > 0 && (this.will || this.act !== 'lash')) _to.lean *= 1 - 0.6 * home;
        const pull = lerp(330, 120, q),
          damp = 1.15 * Math.sqrt(pull);
        this.dl[i] += ((_to.lean - this.lean[i]) * pull - this.dl[i] * damp) * h;
        this.dt[i] += ((_to.turn - this.turn[i]) * pull * 0.6 - this.dt[i] * damp) * h;
        this.lean[i] += this.dl[i] * h;
        this.turn[i] += this.dt[i] * h;
      }
    this.lie(dt, wet ? -1e9 : SEA, wet ? SEA - 7 : 1e9, (p, i) => {
      if ((this.will || this.act === 'lash') && i % 3 === 0) on.slam(p, this.fell++);
    }, meet);
  }
  /** Something has hit it at `i`. */
  flinch(i: number) {
    for (let k = Math.max(0, i - 4); k < BONES; k++) this.dl[k] += (k % 2 ? 5 : 8) * (this.hurt % 2 ? 1 : -1);
    if (++this.hurt >= PLUCK && !this.will) this.flee();
  }
}
/** Somewhere on one, `r` thick, is to be at `p`. Moves that to where it can be. */
type Meet = (t: Tentacle, p: THREE.Vector3, i: number, r: number) => void;
const _to = { lean: 0, turn: 0 },
  _o = V(),
  _w = V(),
  _n = V(),
  _q = V(),
  _m = V(),
  UP = V(0, 1, 0);

/** All there are at once. What they are to a ship: one thing that is solid where one of them is. */
export class Tentacles implements Hard {
  readonly vel = V();
  readonly mid = V();
  reach = 0;
  mild = false;
  readonly arms = Array.from({ length: ARMS }, () => new Tentacle());
  readonly breaks: Icebreak[] = [];
  private readonly stars: ReturnType<Icefield['star']>[] = [];
  private wet = false;
  /** One comes through, one has come down on the ice, one begins to go back, and one has been shot. */
  onThrough: (t: Tentacle) => void = () => {};
  onSlam: (p: THREE.Vector3, n: number) => void = () => {};
  onBack: (t: Tentacle) => void = () => {};
  onHurt: (p: THREE.Vector3) => void = () => {};
  /** One goes through the air somewhere, or through ice that can't stand it, or hits some that can. */
  onSwept: (p: THREE.Vector3, r: number, v: THREE.Vector3) => void = () => {};
  onBreak: (b: Block, p: THREE.Vector3, v: THREE.Vector3) => void = () => {};
  onBite: (p: THREE.Vector3, n: THREE.Vector3, v: THREE.Vector3) => void = () => {};
  /** Seconds until it may be told again that ice was hit. */
  private bit = 0;

  constructor(
    private readonly field: Icefield,
    private readonly kraken: Kraken,
  ) {
    const g = Icebreak.shape();
    for (let i = 0; i < 5; i++) {
      this.breaks.push(new Icebreak(g, field.air, i));
      field.root.add(this.breaks[i].mesh);
      this.stars.push(field.star(300 + i * 11));
    }
  }
  /** Whether any of it is out. */
  get seen() {
    return this.arms.some(t => t.t !== null && t.out > 4);
  }
  get busy() {
    return this.arms.some(t => t.t !== null);
  }
  /** All that are out are on their way back. */
  get leaving() {
    return this.arms.every(t => t.t === null || t.gone > t.until);
  }
  /** It is met up there only. Down in the dark they are never near enough. */
  get on() {
    return !this.wet && this.seen;
  }
  /** Sends one: where it comes out, which way that is, which way it bends, and how many seconds from now the ice begins to swell. */
  send(act: Act, at: THREE.Vector3, n: THREE.Vector3, f: THREE.Vector3, side = 1, late = 0, long = 1, host: Hard | null = null) {
    const t = this.arms.find(a => a.t === null);
    if (!t) return null;
    let i = -1;
    if (act !== 'grope') {
      // the one that has been done with for longest
      const free = this.breaks.map((r, k) => k).filter(k => !this.arms.some(a => a.t !== null && a.ice === this.breaks[k]));
      i = free.sort((a, b) => (this.breaks[a].on ? this.breaks[a].t : 1e9) < (this.breaks[b].on ? this.breaks[b].t : 1e9) ? 1 : -1)[0] ?? -1;
      if (i < 0) return null;
    }
    t.send(act, at, n, f, side, late, i < 0 ? null : this.breaks[i], long, host);
    this.wet = act === 'grope';
    if (i >= 0) {
      this.stars[i].mesh.visible = false;
      if (n.y > 0.9) this.stars[i].at(at.x, at.z, 62).set(0, 0);
    }
    return t;
  }
  /** All gone at once. */
  clear() {
    for (const t of this.arms) t.t = null;
    for (const r of this.breaks) r.hide();
    for (const s of this.stars) s.mesh.visible = false;
    this.kraken.lend(0);
  }
  /** Under the ice, or over it: what is on the other side is left there. */
  part(wet: boolean) {
    if (wet !== this.wet) for (const t of this.arms) t.t = null;
    this.wet = wet;
    for (const r of this.breaks) if (wet) r.hide();
    for (const s of this.stars) if (wet) s.mesh.visible = false;
  }
  private readonly meet: Meet = (t, p, i, r) => {
    const v = t.v[i];
    if (i % 2) this.onSwept(p, r, v);
    this.field.ice.about(p, r, b => {
      if (b === this || b === t.host) return;
      const d = b.far(p) - r * 0.85;
      if (d >= 0) return;
      if (b instanceof Block && frail(b)) return this.onBreak(b, p, v);
      p.addScaledVector(b.out(p, _m), -d);
      if (this.wet || this.bit > 0 || v.dot(_m) > -24) return;
      this.bit = 0.1;
      this.onBite(p, _m, v);
    });
  };
  update(dt: number, see: THREE.Vector3) {
    this.bit -= dt;
    const { kraken, breaks, stars } = this;
    for (const t of this.arms) t.update(dt, see, { through: k => this.onThrough(k), slam: (p, n) => this.onSlam(p, n), back: k => this.onBack(k) }, this.wet, this.meet);
    breaks.forEach((r, i) => {
      r.update(dt);
      const s = stars[i],
        t = this.arms.find(a => a.t !== null && a.ice === r);
      if (!s.mesh.visible) return;
      if (!r.on) s.mesh.visible = false;
      else if (t && t.gone < 0) s.set(smooth(0, 0.8, Math.max(0, t.t!) / TELL), (Math.max(0, t.t!) / TELL) ** 2);
      else s.set(1, Math.exp(-r.t * 4), smooth(11, 6, r.t));
    });
    // the ones that are out, as one thing and one picture
    let n = 0;
    this.mid.set(0, 0, 0);
    const first = this.arms.find(t => t.t !== null && t.out > 0);
    if (!first) return void kraken.lend(0);
    kraken.loan(first.at, SIZE);
    for (const t of this.arms) {
      if (t.t === null || t.out <= 0) continue;
      for (let i = 0; i < BONES; i++) kraken.put(n, i, _q.subVectors(t.p[i], first.at).divideScalar(SIZE), t.up[i], smooth(0, 1, t.freed - Math.abs(i - t.heart) + 1));
      this.mid.add(t.at);
      n++;
    }
    kraken.lend(n);
    this.mid.divideScalar(n);
    this.reach = 0;
    for (const t of this.arms) if (t.t !== null && t.out > 0) this.reach = Math.max(this.reach, this.mid.distanceTo(t.at) + t.out + 16);
    if (!kraken.up) kraken.at.copy(first.at);
  }

  /* ---------- what a ship and a shot run into ---------- */
  private hit: Tentacle | null = null;
  private bone = 0;
  far(p: THREE.Vector3) {
    let d = 1e3;
    this.hit = null;
    for (const t of this.arms) {
      if (t.t === null || t.out < 1 || t.at.distanceToSquared(p) > (t.out + 30) ** 2) continue;
      for (let i = Math.max(0, Math.floor((L - t.out) / STEP)); i < BONES - 1; i++) {
        const a = t.p[i],
          b = t.p[i + 1];
        _w.subVectors(b, a);
        const k = clamp(_o.subVectors(p, a).dot(_w) / (_w.lengthSq() || 1), 0, 1),
          e = _o.addScaledVector(_w, -k).length() - fat(i + k);
        if (e >= d) continue;
        d = e;
        this.hit = t;
        this.bone = i;
        _n.copy(_o);
        this.vel.lerpVectors(t.v[i], t.v[i + 1], k);
      }
    }
    this.mild = !!(this.hit as Tentacle | null)?.tame;
    return d;
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    this.far(p);
    return _n.lengthSq() > 1e-6 ? to.copy(_n).normalize() : to.copy(UP);
  }
  /** A shot has ended here. Whether it was on one of them. */
  chip(x: number, y: number, z: number) {
    if (!this.on || this.far(_q.set(x, y, z)) > 3 || !this.hit) return false;
    this.hit.flinch(this.bone);
    this.onHurt(_q);
    return true;
  }
  blown(p: THREE.Vector3, R: number) {
    if (this.on && this.far(p) < R && !this.hit?.will) this.hit?.flee();
  }
  /** Water and snow that run off whatever has just come up. */
  *wetBits(): Generator<THREE.Vector3> {
    for (const t of this.arms) {
      if (t.t === null || t.gone < 0 || t.gone > 1.1 || this.wet) continue;
      for (let k = 0; k < 2; k++) {
        const from = Math.ceil((L - t.out) / STEP),
          i = Math.min(BONES - 1, from + Math.floor(rand(0, BONES - from)));
        yield _q.copy(t.p[i]).add(_w.set(rand(-1, 1), rand(-1, 0.4), rand(-1, 1)).multiplyScalar(fat(i)));
      }
    }
  }
}
