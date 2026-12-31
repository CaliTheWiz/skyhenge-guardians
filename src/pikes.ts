/* SKYHENGE GUARDIANS / pikes.ts
   What hunts in the rivers of stars: long stone fish that run ahead of you in threes. One at a time they turn, open their jaws, and dart
   down the line they have drawn to you. Get off that line, roll and it breaks its teeth on you, or shoot it before it goes. `School` is what all of them
   are and do, and `Pikes` those of the rivers. The ones that keep a crystal are in guards.ts. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { clamp, damp, rand, seeded, smooth } from './config';
import { REGAL, patinaMaterial } from './patina';
import { REGALIA, carving, lump, plate, voidMaterial } from './titan';
import { GeoBatch, M, PropBatch } from './world';
import type { Orbit } from './orbit';
import type { PlayerSkiff } from './entities';
import type { Ribbons } from './salvo';
import type { SandMark } from './types';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const PIKE = { n: 3, hp: 5, hurt: 12, ahead: 95, aim: 0.95, dart: 0.95, pace: 185, rest: 5 } as const;
export type Mood = 'run' | 'aim' | 'dart' | 'back' | 'spin' | 'gone';
export interface Pike {
  readonly mark: SandMark;
  readonly body: Prop;
  readonly jaws: readonly [Prop, Prop];
  readonly tail: Prop;
  readonly eyes: Prop;
  mood: Mood;
  /** Seconds in this mood. */
  t: number;
  /** Metres along the way round, and how far off its middle. */
  s: number;
  a: number;
  b: number;
  gape: number;
  readonly dir: THREE.Vector3;
  /** What it moved with when it set off, so that a ship that flies straight on is met. */
  readonly drift: THREE.Vector3;
  readonly was: THREE.Vector3[];
}
const _p = V(),
  _d = V(),
  _u = V(),
  _m = new THREE.Matrix4(),
  O = V();

export abstract class School {
  readonly list: Pike[] = [];
  readonly marks: SandMark[] = [];
  /** How many have been shot. */
  beaten = 0;
  /** One opens its jaws, one darts, one hits the ship. */
  onAim: (at: THREE.Vector3) => void = () => {};
  onDart: (at: THREE.Vector3) => void = () => {};
  onBite: (p: THREE.Vector3, way: THREE.Vector3) => boolean = () => false;
  /** `size` is how large they are, `r2` how wide of one a shot may be, squared, and `shine` how much light their stone gives back. */
  constructor(
    scene: THREE.Object3D,
    n: number,
    private readonly size: number,
    r2: number,
    shine = 1.6,
  ) {
    const stone = patinaMaterial('obsidian', { envMapIntensity: shine }, REGAL, null, 'prop'),
      b = carving(61),
      gilt = { gold: 1, jitter: 0.1 },
      side = (put: (k: 1 | -1) => void) => (put(-1), put(1));
    // it faces along +z: a narrow head, plates down its back like shingles, and gold blades for fins
    plate(b, [[-0.7, -2], [0.7, -2], [0.95, 0], [0.5, 2.6], [0.16, 4.2], [-0.16, 4.2], [-0.5, 2.6], [-0.95, 0]], M(0, 0.35, 1.2, Math.PI / 2 - 0.05), { deep: 0.6, rim: 0.2, colour: REGALIA.lit });
    for (let j = 0; j < 5; j++) plate(b, [[-1 + j * 0.13, -0.9], [1 - j * 0.13, -0.9], [0.85 - j * 0.12, 0.7], [0, 1.2], [-0.85 + j * 0.12, 0.7]], M(0, 0.62 - j * 0.07, -0.4 - j * 1.25, Math.PI / 2 - 0.2), { deep: 0.5, rim: 0.18, colour: j % 2 ? REGALIA.plate : REGALIA.lit });
    plate(b, [[-1.4, 0], [1.3, 0], [-0.7, 2.6], [-1.5, 1.7]], M(0, 0.9, -2.2, 0, Math.PI / 2), { deep: 0.14, rim: 0.2, colour: REGALIA.plate });
    side(k => {
      plate(b, [[-0.7, 0], [0.7, 0], [0.3, 2.4], [-1, 3.4]], M(k * 0.7, 0, 0.6, Math.PI / 2 + 0.15, 0, k * -1.35), { deep: 0.16, rim: 0.22, colour: REGALIA.lit });
      b.add(new THREE.ConeGeometry(0.16, 2.2, 4), M(k * 0.55, 0.75, 2.4, Math.PI / 2 - 0.12, 0, k * 0.1), 0xffffff, gilt);
    });
    const flesh = new GeoBatch(seeded(5), 0);
    flesh.add(lump(0.85, 0.8, 4.6), M(0, 0, -1.6), 0);
    const jaw = carving(62);
    plate(jaw, [[-0.62, 0], [0.62, 0], [0.5, 2], [0.12, 3.9], [-0.12, 3.9], [-0.5, 2]], M(0, 0, 0, Math.PI / 2), { deep: 0.35, rim: 0.16, colour: REGALIA.plate });
    for (let j = 0; j < 4; j++) side(k => jaw.add(new THREE.ConeGeometry(0.13, 0.8, 4), M(k * (0.5 - j * 0.1), -0.45, 1 + j * 0.8, Math.PI), 0xffffff, gilt));
    const fin = carving(63);
    side(k => plate(fin, [[-0.35, 0], [0.45, 0], [0.9, 1.6], [0.7, 3.2], [0, 1.6]], M(0, 0, 0, k > 0 ? 0 : Math.PI, k > 0 ? Math.PI / 2 : -Math.PI / 2, 0), { deep: 0.13, rim: 0.2, colour: REGALIA.lit }));
    const batch = (g: THREE.BufferGeometry, m: THREE.Material, k = 1) => new PropBatch(scene, g, m, n * k),
      bodies = batch(carveGeometry(b.build(), 0.08), stone),
      fleshes = batch(flesh.build(), voidMaterial()),
      jaws = batch(carveGeometry(jaw.build(), 0.08), stone, 2),
      tails = batch(carveGeometry(fin.build(), 0.08), stone),
      glow = new THREE.SphereGeometry(0.3, 8, 6),
      eyes = batch(
        (() => {
          const pair = new GeoBatch(seeded(2), 0);
          pair.lit = false;
          for (const k of [-1, 1]) pair.add(glow, M(k * 0.72, 0.42, 3.1, 0, 0, 0, 0.7, 0.7, 1.7), 0xffffff);
          return pair.build();
        })(),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 1.9) }),
      );
    for (let i = 0; i < n; i++) {
      const body = bodies.add(),
        mark: SandMark = { kind: 'sand', role: 'boss', pos: V(), vel: V(), r2, alive: false, sh: 0, hp: 0, hit: 0 },
        q: Pike = { mark, body, jaws: [jaws.add(body), jaws.add(body)], tail: tails.add(body), eyes: eyes.add(body), mood: 'gone', t: 0, s: 0, a: 0, b: 0, gape: 0, dir: V(0, 0, 1), drift: V(), was: Array.from({ length: 22 }, () => V()) };
      fleshes.add(body);
      body.visible = false;
      body.scale.setScalar(size);
      q.jaws[0].position.set(0, 0.15, 2.2);
      q.jaws[1].position.set(0, -0.1, 2.2);
      q.jaws[1].rotation.z = Math.PI;
      q.tail.position.set(0, 0, -6);
      this.list.push(q);
      this.marks.push(mark);
    }
  }
  begin() {
    for (const q of this.list) this.hide(q);
    this.beaten = 0;
  }
  protected hide(q: Pike) {
    q.mood = 'gone';
    q.mark.alive = q.body.visible = false;
  }
  get left() {
    return this.list.filter(q => q.mark.alive).length;
  }
  protected mood(q: Pike, m: Mood) {
    q.mood = m;
    q.t = 0;
  }
  /** Whether one of them has its jaws open. */
  protected get busy() {
    return this.list.some(q => q.mark.alive && (q.mood === 'aim' || q.mood === 'dart'));
  }
  /** Which way its back is, there. */
  protected abstract off(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  /** Where it belongs when it is after nobody, `k` being how far it is back there, from 0 to 1. */
  protected abstract home(q: Pike, i: number, dt: number, s: PlayerSkiff, k: number): void;
  /** It goes on from where it is. */
  protected abstract resume(q: Pike): void;
  /** Keeps it out of whatever is solid there. */
  protected abstract keep(p: THREE.Vector3): void;
  /** `tow` is how far something else has taken the ship along since the last time: whatever is after the ship goes with it. */
  protected swim(q: Pike, i: number, dt: number, s: PlayerSkiff, tow: THREE.Vector3 | null = null) {
    const m = q.mark,
      p = m.pos,
      was = _p.copy(p).clone();
    q.t += dt;
    q.body.visible = true;
    if (tow && (q.mood === 'aim' || q.mood === 'dart' || q.mood === 'spin')) p.add(tow);
    m.hit = Math.max(0, m.hit - dt);
    const t = q.t,
      open = q.mood === 'aim' ? smooth(0, 0.35, t) : q.mood === 'dart' ? 1 : 0;
    q.gape = damp(q.gape, open, 14, dt);
    if (q.mood === 'run' || q.mood === 'back') {
      this.home(q, i, dt, s, q.mood === 'back' ? smooth(0, 2.2, t) : 1);
      if (q.mood === 'back' && t > 2.2) this.mood(q, 'run');
      q.dir.lerp(_d.subVectors(p, was).normalize(), 1 - Math.exp(-8 * dt)).normalize();
    } else if (q.mood === 'aim') {
      // it keeps with the ship and turns to face it
      p.addScaledVector(s.vel, dt);
      _d.subVectors(s.pos, p);
      const far = _d.length();
      _d.divideScalar(far || 1);
      p.addScaledVector(_d, (far - 75) * 0.9 * dt);
      q.dir.lerp(_d, 1 - Math.exp(-7 * dt)).normalize();
      if (t > PIKE.aim) {
        this.mood(q, 'dart');
        q.dir.copy(_d);
        q.drift.copy(s.vel);
        this.onDart(p);
      }
    } else if (q.mood === 'dart') {
      q.drift.lerp(s.vel, 1 - Math.exp(-1.6 * dt)); // round a world it bends with you a little, but not enough to follow a dodge
      p.addScaledVector(q.drift, dt).addScaledVector(q.dir, 145 * smooth(0, 0.12, t) * dt);
      if (p.distanceToSquared(s.pos) < Math.min(46, 24 * this.size)) {
        if (s.parryT > 0) {
          this.hurt(m, 3);
          if (m.alive) this.mood(q, 'spin');
        } else if (this.onBite(p, q.dir)) this.mood(q, 'back');
      } else if (t > PIKE.dart) this.mood(q, 'back');
      if (q.mood !== 'dart') this.resume(q);
    } else if (q.mood === 'spin') {
      p.addScaledVector(s.vel, dt * Math.exp(-t * 0.6));
      if (t > 1.8) {
        this.resume(q);
        this.mood(q, 'back');
      }
    }
    this.keep(p);
    m.vel.subVectors(p, was).divideScalar(dt);
    // drawn
    const b = q.body;
    b.position.copy(p);
    this.off(p, _u);
    b.quaternion.setFromRotationMatrix(_m.lookAt(q.dir, O, _u));
    if (q.mood === 'spin') b.rotateX(t * 9).rotateZ(t * 5);
    else b.rotateY(Math.sin(t * 9 + i * 2) * 0.09).rotateZ(q.mood === 'dart' ? t * 11 : clamp(-q.a * 0.02, -0.5, 0.5));
    q.jaws[0].rotation.x = -q.gape * 0.5;
    q.jaws[1].rotation.x = q.gape * 0.62;
    q.tail.rotation.y = Math.sin(t * (q.mood === 'dart' ? 30 : 12) + i) * 0.55;
    q.was.pop();
    q.was.unshift(b.localToWorld(V(0, 0, -5)));
  }
  /** True if that was the end of it. */
  hurt(m: SandMark, dmg: number) {
    const q = this.list.find(k => k.mark === m);
    if (!q || !m.alive) return false;
    m.hp -= dmg;
    m.hit = 0.12;
    if (m.hp > 0) return false;
    this.hide(q);
    this.beaten++;
    return true;
  }
  trails(r: Ribbons, s: PlayerSkiff) {
    for (const q of this.list) {
      if (!q.mark.alive) continue;
      const hot = q.mood === 'dart' ? 1 : 0.25;
      r.start();
      q.was.forEach((p, i) => {
        const k = 1 - i / q.was.length;
        r.to(p.x, p.y, p.z, 0.25 + hot * 0.7 * k, 1.5 * k + hot, 0.3 * k, 1.1 * k + hot * 0.8, hot * 0.8, k * (0.35 + hot * 0.6));
      });
      r.end();
      if (q.mood !== 'aim') continue;
      // the line it is about to come down, drawn from its jaws
      const k = clamp(q.t / PIKE.aim, 0, 1),
        flick = k > 0.75 ? 0.6 + 0.4 * Math.sin(q.t * 60) : 1;
      r.start();
      for (let i = 0; i <= 8; i++) {
        _p.lerpVectors(q.mark.pos, s.pos, (i / 8) * smooth(0, 0.5, k) * 0.95);
        r.to(_p.x, _p.y, _p.z, 0.16 + 0.2 * k, 2.6, 0.4, 1.2, 0.5, (0.2 + 0.6 * k) * flick * (1 - (i / 8) * 0.5));
      }
      r.end();
    }
  }
}

export class Pikes extends School {
  /** Seconds until the next three, and until one of them turns. */
  private wait = 3;
  private turnT = 3;
  private readonly loop: THREE.Vector3[];
  private readonly step: number;
  readonly long: number;
  /** How far round the ship is. */
  private here = 0;
  /** `way` leads once round both worlds and back to its start. */
  constructor(
    scene: THREE.Object3D,
    way: THREE.Vector3[],
    private readonly orbit: Orbit,
  ) {
    super(scene, PIKE.n, 1.25, 34);
    const c = new THREE.CatmullRomCurve3(way, true, 'centripetal');
    c.arcLengthDivisions = 1200;
    this.long = c.getLength();
    this.loop = c.getSpacedPoints(700).slice(0, 700);
    this.step = this.long / 700;
  }
  override begin() {
    super.begin();
    this.wait = 4;
  }
  /** Where on the way round something is nearest to, in metres from its start. */
  private along(p: THREE.Vector3) {
    let k = 0,
      best = Infinity;
    this.loop.forEach((q, i) => {
      const d = q.distanceToSquared(p);
      if (d < best) {
        best = d;
        k = i;
      }
    });
    return k * this.step;
  }
  private place(s: number, out: THREE.Vector3) {
    const n = this.loop.length,
      f = ((s / this.step) % n) + n,
      i = Math.floor(f);
    return out.lerpVectors(this.loop[i % n], this.loop[(i + 1) % n], f - i);
  }
  private spot(q: Pike, s: number, out: THREE.Vector3) {
    this.place(s, out);
    _d.copy(this.place(s + 8, _p)).sub(out).normalize();
    this.off(out, _u);
    return out.addScaledVector(_p.crossVectors(_d, _u), q.a).addScaledVector(_u, q.b);
  }
  /** Away from the nearest world. */
  protected off(p: THREE.Vector3, out: THREE.Vector3) {
    const o = this.orbit.near;
    return o ? out.subVectors(p, o.at).normalize() : out.set(0, 1, 0);
  }
  update(dt: number, s: PlayerSkiff, playing: boolean) {
    if (!dt) return;
    const here = (this.here = this.along(s.pos));
    if (!this.left) {
      if (playing && (this.wait -= dt) <= 0) {
        this.wait = PIKE.rest;
        this.turnT = 2.6;
        this.list.forEach((q, i) => {
          this.mood(q, 'run');
          q.s = here + 230 + i * 26;
          q.mark.hp = PIKE.hp;
          q.mark.alive = q.body.visible = true;
          this.spot(q, q.s, q.mark.pos);
          for (const w of q.was) w.copy(q.mark.pos);
        });
      }
    } else if (playing && !this.busy) {
      this.turnT -= dt;
      const can = this.list.filter(q => q.mark.alive && q.mood === 'run' && q.mark.pos.distanceTo(s.pos) < 190);
      if (this.turnT <= 0 && can.length) {
        const q = can[(Math.random() * can.length) | 0];
        this.mood(q, 'aim');
        this.onAim(q.mark.pos);
        this.turnT = rand(1.6, 2.8);
      }
    }
    this.list.forEach((q, i) => q.mark.alive && this.swim(q, i, dt, s));
  }
  protected home(q: Pike, i: number, dt: number, s: PlayerSkiff, k: number) {
    const p = q.mark.pos,
      { here } = this;
    // ahead of the ship, eased off when it falls behind and hurrying when it closes, but never so fast that it can't be caught
    const n = this.long,
      gap = ((((q.s - here) % n) + n * 1.5) % n) - n / 2,
      most = clamp(s.speed * 0.98 + (PIKE.ahead + i * 14 - gap) * 0.9, 45, PIKE.pace);
    q.s += most * dt;
    if (gap > 700 || gap < -160) q.s = here + 420 + i * 30; // it has gone round, and comes from in front
    const w = q.s * 0.021 + i * 2.1;
    q.a = damp(q.a, Math.sin(w) * 15, 2, dt);
    q.b = damp(q.b, Math.cos(w * 1.3) * 9 + 4, 2, dt);
    p.lerp(this.spot(q, q.s, V()), 1 - Math.exp(-(1 + 11 * k) * dt));
  }
  protected resume(q: Pike) {
    q.s = this.along(q.mark.pos);
  }
  protected keep(p: THREE.Vector3) {
    const o = this.orbit.near;
    if (!o) return;
    const d = p.distanceTo(o.at);
    if (d < o.R + 12) p.sub(o.at).setLength(o.R + 12).add(o.at);
  }
}
