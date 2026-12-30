/* SKYHENGE GUARDIANS / spindles.ts
   What spins the void's webs: spindles of carved stone with a whorl of six gold hooks and its light in the middle. They work in pairs. Two of them draw a thread between them ahead of a
   ship, and sweep it back across its way like a scythe: over it, under it, or shoot one of them and it snaps. One that is left alone throws its whorl out on the thread, and pulls it back. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, rand, smooth } from './config';
import { REGAL, patinaMaterial } from './patina';
import { REGALIA, carving, gem, gemMaterial, plate } from './titan';
import { M, PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Ribbons } from './salvo';
import type { SandMark } from './types';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const SPINDLE = { n: 10, hp: 4, thread: 12, whorl: 12, ahead: 105, apart: 34, draw: 0.95, sweep: 1.25, turn: 2.4, wind: 0.8, cast: 1.5, reach: 125 } as const;
type Mood = 'come' | 'draw' | 'sweep' | 'turn' | 'wind' | 'cast';
interface Spindle {
  readonly mark: SandMark;
  readonly staff: Prop;
  readonly whorl: Prop;
  readonly core: Prop;
  /** The other end of its thread. */
  mate: Spindle | null;
  /** Which end it is: the first one leads. */
  first: boolean;
  mood: Mood;
  t: number;
  /** Seconds before it joins in. */
  wait: number;
  /** Which way across the pair lies, and how far off it is on its way in. */
  turn: number;
  spin: number;
  readonly from: THREE.Vector3;
  readonly way: THREE.Vector3;
  readonly drift: THREE.Vector3;
  /** Where its whorl is. */
  readonly out: THREE.Vector3;
}
const _a = V(),
  _b = V(),
  _c = V(),
  _x = V(),
  _y = V(),
  _q = new THREE.Quaternion(),
  Y = V(0, 1, 0);

export class Spindles {
  readonly list: Spindle[] = [];
  readonly marks: SandMark[] = [];
  beaten = 0;
  /** The way the ship has been going, smoothed, and two ways across that. */
  private readonly way = V(0, 0, -1);
  private readonly x = V(1, 0, 0);
  private readonly y = V(0, 1, 0);
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  /** Keeps a point off whatever is solid in there. */
  keep: (p: THREE.Vector3) => void = () => {};

  constructor(
    root: THREE.Object3D,
    private readonly audio: AudioEngine,
  ) {
    const stone = patinaMaterial('obsidian', { envMapIntensity: 1.8 }, REGAL, null, 'prop'),
      gilt = { gold: 1, jitter: 0.1 },
      b = carving(131);
    // the staff: long and thin, drawn to a point at either end, bound with gold
    for (const k of [0, 1, 2, 3]) plate(b, [[-0.75, -1.6], [0, -7.5], [0.75, -1.6], [0.95, 0.8], [0.3, 6.4], [0, 8.2], [-0.3, 6.4], [-0.95, 0.8]], M(0, 0, 0, 0, (k * Math.PI) / 4), { deep: 0.42, rim: 0.2, colour: k % 2 ? REGALIA.plate : REGALIA.lit });
    for (const [y, r] of [[3.4, 0.95], [4.6, 0.75], [-3.2, 0.9]]) b.add(new THREE.TorusGeometry(r, 0.2, 6, 14), M(0, y, 0, Math.PI / 2), 0xffffff, gilt);
    const w = carving(132);
    // the whorl: a hub, and six hooks swept back the way it turns
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU,
        at = new THREE.Matrix4().makeRotationY(a).multiply(M(0, 0, 0, Math.PI / 2));
      plate(w, [[-0.8, 1.7], [0.9, 1.5], [1.25, 3.2], [0.6, 4.7], [-1.1, 5.9], [-3, 6.1], [-1.2, 5], [-0.5, 3.6]], at, { deep: 0.36, rim: 0.24, colour: i % 2 ? REGALIA.lit : REGALIA.plate });
      w.add(new THREE.ConeGeometry(0.2, 1.7, 5), new THREE.Matrix4().makeRotationY(a).multiply(M(-2.9, 0, 6, 0, 0, Math.PI / 2 + 0.2)), 0xffffff, gilt);
    }
    w.add(new THREE.TorusGeometry(1.95, 0.42, 8, 26), M(0, 0, 0, Math.PI / 2), 0xffffff, gilt);
    const batch = (g: THREE.BufferGeometry, m: THREE.Material, tint = false) => new PropBatch(root, g, m, SPINDLE.n, { tint, still: false }),
      staffs = batch(carveGeometry(b.build(), 0.08), stone),
      whorls = batch(carveGeometry(w.build(), 0.08), stone),
      stones = batch(gem(1.5), gemMaterial(), true);
    for (let i = 0; i < SPINDLE.n; i++) {
      const mark: SandMark = { kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: 90, alive: false, sh: 0, hp: 0, hit: 0 };
      this.list.push({ mark, staff: staffs.add(), whorl: whorls.add(), core: stones.add(), mate: null, first: false, mood: 'come', t: 0, wait: 0, turn: 0, spin: rand(TAU), from: V(), way: V(0, 0, 1), drift: V(), out: V() });
      this.marks.push(mark);
    }
    this.begin();
  }
  begin() {
    for (const q of this.list) this.hide(q);
  }
  private hide(q: Spindle) {
    q.mark.alive = q.staff.visible = q.whorl.visible = q.core.visible = false;
    if (q.mate) q.mate.mate = null;
    q.mate = null;
  }
  get left() {
    return this.marks.filter(m => m.alive).length;
  }
  /** So many come out of the walls at these places, two and two on a thread, and one by itself if there is one over. */
  send(from: readonly THREE.Vector3[]) {
    const idle = this.list.filter(q => !q.mark.alive);
    let last: Spindle | null = null;
    from.forEach((p, i) => {
      const q = idle[i];
      if (!q) return;
      Object.assign(q, { mood: 'come', t: 0, wait: (i >> 1) * 1.1, first: !(i % 2), mate: null, turn: rand(TAU) });
      Object.assign(q.mark, { hp: SPINDLE.hp, hit: 0, alive: true });
      q.from.copy(p);
      q.mark.pos.copy(p);
      q.out.copy(p);
      q.staff.visible = q.whorl.visible = q.core.visible = true;
      if (i % 2 && last) {
        q.mate = last;
        last.mate = q;
        q.turn = last.turn;
      }
      last = q;
    });
    this.audio.unspool();
  }
  /** Where it belongs before the ship, `far` ahead: its end of the pair, or its own place. */
  private post(q: Spindle, s: PlayerSkiff, far: number, i: number, to: THREE.Vector3) {
    const apart = (q.mate ? SPINDLE.apart : 24) * (q.first ? 1 : -1),
      a = q.turn + (q.mate ? 0 : i * 1.3);
    return to.copy(s.pos).addScaledVector(this.way, far).addScaledVector(this.x, Math.cos(a) * apart).addScaledVector(this.y, Math.sin(a) * apart);
  }
  private mood(q: Spindle, m: Mood) {
    q.mood = m;
    q.t = 0;
    if (q.mate && q.first) this.mood(q.mate, m);
  }
  update(dt: number, s: PlayerSkiff, playing: boolean) {
    if (!dt || !this.left) return;
    if (s.vel.lengthSq() > 25) this.way.lerp(_a.copy(s.vel).normalize(), 1 - Math.exp(-2.6 * dt)).normalize();
    this.x.addScaledVector(this.way, -this.x.dot(this.way)).normalize();
    if (this.x.lengthSq() < 0.5) this.x.set(1, 0, 0);
    this.y.crossVectors(this.x, this.way).normalize();
    const busy = this.list.some(q => q.mark.alive && (q.mood === 'draw' || q.mood === 'sweep')),
      alone = this.list.some(q => q.mark.alive && (q.mood === 'wind' || q.mood === 'cast'));
    this.list.forEach((q, i) => q.mark.alive && this.fly(q, i, dt, s, playing && !s.dead, busy, alone));
    if (playing && !s.dead && !s.phased) for (const q of this.list) if (q.mark.alive && q.mate && q.first && q.mood === 'sweep') this.cut(q, q.mate, s);
  }
  private fly(q: Spindle, i: number, dt: number, s: PlayerSkiff, on: boolean, busy: boolean, alone: boolean) {
    const p = q.mark.pos,
      was = _c.copy(p),
      { ahead, draw, sweep, turn, wind, cast, reach } = SPINDLE;
    if ((q.wait -= dt) > 0) return this.show(q, dt, 0);
    q.t += dt;
    q.mark.hit = Math.max(0, q.mark.hit - dt * 5);
    let hum = 0.3;
    if (q.mood === 'come' || q.mood === 'turn') {
      // to its place before the ship: hard to shake off, but in no hurry
      const bob = Math.sin(q.t * 1.7 + i) * 7,
        to = this.post(q, s, ahead + bob + (i >> 1) * 16, i, _a),
        k = q.mood === 'come' ? smooth(0, 2, q.t) : smooth(0, turn, q.t);
      this.keep(to);
      p.addScaledVector(s.vel, dt * k).lerp(to, 1 - Math.exp(-(0.5 + 3.2 * k) * dt));
      const ready = p.distanceTo(to) < 26 && q.t > (q.mood === 'come' ? 1.6 : turn);
      if (on && ready && q.mate && q.first && !busy && q.mate.wait <= 0) {
        // laid along the turn the ship is in, if it is in one: a thread across that would miss whoever goes round and round
        _b.copy(s.vel).normalize().sub(this.way);
        const u = _b.dot(this.x),
          w = _b.dot(this.y);
        q.turn = q.mate.turn = Math.hypot(u, w) > 0.03 ? Math.atan2(w, u) + rand(-0.4, 0.4) : rand(TAU);
        this.mood(q, 'draw');
        this.audio.drawThread(draw, p.x, p.z);
      } else if (on && ready && !q.mate && !alone && Math.random() < dt * 1.6) {
        this.mood(q, 'wind');
        this.audio.windUp(wind, p.x, p.z);
      }
    } else if (q.mood === 'draw') {
      this.post(q, s, ahead, i, _a);
      p.addScaledVector(s.vel, dt).lerp(_a, 1 - Math.exp(-6 * dt));
      hum = 1;
      if (q.t > draw && (q.first || !q.mate)) {
        // from the middle of the thread at the ship, which may have been turning all this while
        _b.copy(s.pos).sub(q.mate ? _x.addVectors(p, q.mate.mark.pos).multiplyScalar(0.5) : p).normalize();
        for (const o of [q, q.mate]) if (o) {
          o.way.copy(_b);
          this.along(o, s.vel, o.drift);
        }
        this.mood(q, 'sweep');
        this.audio.scythe(p.x, p.z);
      }
    } else if (q.mood === 'sweep') {
      // straight back past the ship, which has got this far to be over it or under it
      q.drift.lerp(this.along(q, s.vel, _a), 1 - Math.exp(-2.4 * dt));
      p.addScaledVector(q.drift, dt).addScaledVector(q.way, (55 + 105 * smooth(0, 0.5, q.t)) * dt);
      hum = 1;
      if (q.t > sweep) this.mood(q, 'turn');
    } else if (q.mood === 'wind') {
      this.post(q, s, 82, i, _a);
      p.addScaledVector(s.vel, dt).lerp(_a, 1 - Math.exp(-4 * dt));
      hum = 1 + q.t;
      if (q.t > wind) {
        q.way.copy(s.pos).addScaledVector(s.vel, 0.12).sub(p).normalize();
        q.drift.copy(s.vel);
        this.mood(q, 'cast');
        this.audio.windUp(0, p.x, p.z);
      }
    } else {
      // the whorl goes out along the thread, stands there spinning, and comes back
      q.drift.lerp(s.vel, 1 - Math.exp(-1.1 * dt));
      p.addScaledVector(q.drift, dt);
      hum = 2.4;
      const u = q.t / cast;
      q.out.copy(p).addScaledVector(q.way, reach * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.7);
      if (on && !s.phased && q.out.distanceToSquared(s.pos) < 8.5 ** 2) this.onHurt(_b.subVectors(s.pos, q.out).normalize(), SPINDLE.whorl);
      if (u >= 1) this.mood(q, 'turn');
    }
    this.keep(p);
    if (q.mood !== 'cast') q.out.copy(p);
    q.mark.vel.subVectors(p, was).divideScalar(dt);
    this.show(q, dt, hum);
  }
  /** What a sweep takes along of the way a ship goes: all of it in the plane the thread cuts, and little of it out of that, which is the way to dodge. */
  private along(q: Spindle, vel: THREE.Vector3, to: THREE.Vector3) {
    to.copy(vel);
    if (!q.mate) return to;
    _x.subVectors(q.mate.mark.pos, q.mark.pos).cross(q.way).normalize();
    return to.addScaledVector(_x, -0.65 * to.dot(_x));
  }
  /** The thread between two of them, across the ship. */
  private cut(q: Spindle, o: Spindle, s: PlayerSkiff) {
    const a = q.mark.pos,
      ab = _a.subVectors(o.mark.pos, a),
      k = clamp(_b.subVectors(s.pos, a).dot(ab) / ab.lengthSq(), 0, 1),
      off = _b.subVectors(s.pos, _c.copy(a).addScaledVector(ab, k));
    if (off.lengthSq() < 4.6 ** 2) this.onHurt(off.addScaledVector(q.way, 3).normalize(), SPINDLE.thread);
  }
  private show(q: Spindle, dt: number, hum: number) {
    const { staff, whorl, core, mark } = q,
      open = q.wait > 0 ? 0.01 : 1;
    q.spin += dt * (2 + 9 * hum);
    // it stands across its thread, or lies along what it throws
    if (q.mood === 'wind' || q.mood === 'cast') _y.subVectors(this.way, _x.copy(this.way).multiplyScalar(2)).normalize();
    else if (q.mate) _y.subVectors(q.mate.mark.pos, mark.pos).cross(this.way).normalize();
    else _y.copy(this.y);
    if (_y.lengthSq() > 0.5) staff.quaternion.slerp(_q.setFromUnitVectors(Y, _y), 1 - Math.exp(-7 * dt));
    staff.position.copy(mark.pos);
    whorl.position.copy(q.out);
    core.position.copy(q.out);
    whorl.quaternion.copy(staff.quaternion).multiply(_q.setFromAxisAngle(Y, q.spin));
    core.quaternion.copy(whorl.quaternion);
    const k = 1.45 * open * smooth(0, 0.6, q.t + (q.mood === 'come' ? 0 : 9));
    staff.scale.setScalar(damp(staff.scale.x, k, 9, dt));
    whorl.scale.setScalar(staff.scale.x * (1 + mark.hit * 0.15));
    core.scale.setScalar(staff.scale.x * 1.7);
    const lit = 1 + hum * 0.5 + mark.hit * 2;
    core.tint.setRGB(2.4 * lit, 0.35 * lit + mark.hit, 1.1 * lit + mark.hit);
  }
  /** True if that was the end of it. */
  hurt(m: SandMark, dmg: number) {
    const q = this.list.find(k => k.mark === m);
    if (!q || !m.alive) return false;
    m.hp -= dmg;
    m.hit = 1;
    if (m.hp > 0) return false;
    const { mate } = q;
    if (mate) {
      // the thread snaps, and the other end of it is thrown back
      if (q.mood === 'draw' || q.mood === 'sweep') this.audio.stitchSnap(m.pos.x, m.pos.z, 1);
      mate.first = true;
    }
    this.hide(q);
    if (mate) this.mood(mate, 'turn');
    this.beaten++;
    return true;
  }
  trails(r: Ribbons) {
    for (const q of this.list) {
      if (!q.mark.alive || q.wait > 0) continue;
      const a = q.mark.pos;
      if (q.mate && q.first) {
        const b = q.mate.mark.pos,
          tight = q.mood === 'draw' ? smooth(0, SPINDLE.draw, q.t) : q.mood === 'sweep' ? 1 : 0,
          flick = q.mood === 'draw' && q.t > SPINDLE.draw * 0.6 ? 0.6 + 0.4 * Math.sin(q.t * 70) : 1,
          n = 16;
        // slack it hangs and wavers, drawn it is a straight bright line
        r.start();
        for (let i = 0; i <= n; i++) {
          const f = i / n,
            sag = Math.sin(Math.PI * f) * (1 - tight);
          _a.lerpVectors(a, b, f).addScaledVector(this.y, -9 * sag + Math.sin(f * 14 + q.t * 9) * 1.2 * sag).addScaledVector(this.way, Math.sin(f * 9 - q.t * 7) * 1.6 * sag);
          r.to(_a.x, _a.y, _a.z, 0.16 + 0.62 * tight, 2.4 + tight, 0.4 + 0.5 * tight, 1.3 + 0.3 * tight, 0.3 + 0.7 * tight, (0.3 + 0.7 * tight) * flick);
        }
        r.end();
        if (q.mood === 'sweep')
          // what it leaves in the air behind it
          for (let j = 1; j < 5; j++) {
            r.start();
            for (let i = 0; i <= 6; i++) {
              _a.lerpVectors(a, b, i / 6).addScaledVector(q.way, -j * 5);
              r.to(_a.x, _a.y, _a.z, 0.4, 2, 0.3, 1, 0, 0.32 - j * 0.06);
            }
            r.end();
          }
      } else if (q.mood === 'cast' || q.mood === 'wind') {
        const k = q.mood === 'wind' ? smooth(0, SPINDLE.wind, q.t) : 1;
        r.start();
        for (let i = 0; i <= 10; i++) {
          const f = i / 10;
          if (q.mood === 'cast') _a.lerpVectors(a, q.out, f);
          else _a.copy(a).addScaledVector(this.x, Math.cos(f * TAU + q.t * 14) * 7 * k).addScaledVector(this.y, Math.sin(f * TAU + q.t * 14) * 7 * k);
          r.to(_a.x, _a.y, _a.z, 0.3 + 0.2 * k, 2.8, 0.7, 1.2, 0.8, k * (q.mood === 'wind' ? f : 0.9));
        }
        r.end();
      }
    }
  }
}
