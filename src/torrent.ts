/* SKYHENGE GUARDIANS / torrent.ts
   The Dragon's fire as a ship breathes it, seen from behind the one it comes out of.
     Torrent  a river of fire that runs away from the nose: as thick near you as far off, so it closes in on the crosshair as any road does.
              It winds as it goes, is white at the nose, gold and then red further on, and opens into a ring of smoke and fire at its far end
   The Dragon's own (dragonfire.ts) is made to be seen from the side. The same shape from behind is a flat flower: a cone that opens from
   beside the lens covers the same piece of the screen all the way down. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, smooth } from './config';
import { Blaze } from './dragonfire';

const Y = new THREE.Vector3(0, 1, 0),
  X = new THREE.Vector3(1, 0, 0),
  _p = new THREE.Vector3(),
  _dir = new THREE.Vector3(),
  _side = new THREE.Vector3(),
  _up = new THREE.Vector3(),
  _out = new THREE.Vector3();
/** Bends in it. */
const NODES = 20;
/** Strands of it that wind round each other. */
const STRANDS = 3;

export class Torrent {
  private readonly dirs = Array.from({ length: NODES }, () => new THREE.Vector3(0, 0, 1));
  private readonly mouth = new THREE.Vector3();
  /** Its billows. Whoever holds it may throw more of the same fire with them. */
  readonly blaze: Blaze;
  private on = false;
  /** How far the front has got, and seconds since it was let go. */
  private to = 0;
  private t = 0;
  private pace = 100;
  private reach = 100;
  private owed = 0;
  private stopAt = Infinity;
  private readonly wall = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene, clear: readonly [number, number], many: number) {
    this.blaze = new Blaze(scene, many, clear, true);
  }
  start(d: THREE.Vector3, reach: number, pace: number) {
    for (const q of this.dirs) q.copy(d);
    this.to = this.owed = this.t = 0;
    this.on = true;
    this.pace = pace;
    this.reach = reach;
    this.stopAt = Infinity;
    for (let i = 0; i < 9; i++) this.ride(0, true);
  }
  get live() {
    return this.on;
  }
  /** Which way it runs, this far from the nose: it lags behind a nose that is turning. */
  aim(d: number) {
    return this.dirs[Math.round(clamp(d / this.reach, 0, 1) * (NODES - 1))];
  }
  /** Where it runs into something, in metres from the nose, and which way that faces. `Infinity` when the way is clear. */
  meets(d: number, face?: THREE.Vector3) {
    this.stopAt = d;
    this.wall.copy(face ?? Y);
  }
  stop() {
    this.on = false;
  }
  clear() {
    this.on = false;
    this.blaze.clear();
  }
  /** Metres from the middle of it to its edge, this far down it. */
  wide(d: number) {
    return 0.7 + 5.2 * (1 - Math.exp(-d / 11)) + d * 0.09 + 9 * smooth(0.65, 1, d / this.reach) ** 2;
  }
  /** A tongue of it that reaches out for `p`, from `d` metres down. */
  lick(p: THREE.Vector3, d: number) {
    this.at(d);
    _out.subVectors(p, _p);
    const far = _out.length() || 1,
      life = 0.42;
    _out.divideScalar(far);
    for (let i = 0; i < 2; i++) {
      const k = rand(0.15, 0.7),
        v = ((1 - k) * far * 3) / (1 - Math.exp(-3 * life));
      this.blaze.add(_p.x + _out.x * far * k, _p.y + _out.y * far * k, _p.z + _out.z * far * k, _out.x * v, _out.y * v, _out.z * v, life, 1.6, rand(3, 4.4), 1.25);
    }
  }
  /** The middle of it `d` metres down, in `_p`, and the way it runs there, in `_dir`. */
  private at(d: number) {
    const k = clamp(d / this.reach, 0, 1) * (NODES - 1),
      i = Math.min(NODES - 2, Math.floor(k));
    _dir.lerpVectors(this.dirs[i], this.dirs[i + 1], k - i).normalize();
    _p.copy(this.mouth).addScaledVector(_dir, d);
  }
  private ride(d: number, front = false) {
    const b = this.blaze.next(),
      core = !front && Math.random() < 0.38;
    b.d = d;
    b.front = front;
    // the strands start one after another round the nose, which is what is seen to wind
    b.turn = front ? rand(TAU) : (Math.floor(rand(STRANDS)) / STRANDS) * TAU + this.t * 5 + rand(-0.5, 0.5);
    b.out = core ? rand(0.35) : front ? Math.sqrt(rand(1)) : rand(0.6, 1);
    b.quit = this.reach * (core || front ? 1 : Math.random() < 0.3 ? rand(0.2, 0.7) : rand(0.85, 1));
    b.heat = core ? 1.15 : rand(0.8, 1.02);
    b.size = 0.5;
  }
  update(dt: number, mouth: THREE.Vector3, d: THREE.Vector3) {
    this.t += dt;
    this.to = Math.min(this.reach, this.to + dt * this.pace);
    if (this.on) {
      const k = 1 - Math.exp((-dt * this.pace * (NODES - 1)) / this.reach);
      for (let i = NODES - 1; i > 0; i--) this.dirs[i].lerp(this.dirs[i - 1], k);
      this.dirs[0].copy(d);
      this.mouth.copy(mouth);
      const gap = this.reach / 86 / Math.max(0.5, this.blaze.share);
      for (this.owed += dt * this.pace; this.owed > gap; this.owed -= gap) this.ride(rand(gap));
    }
    for (const b of this.blaze.all) {
      if (b.d < 0 || b.t >= 1) continue;
      const u = b.d / this.reach,
        go = this.pace * (b.front ? 1 : 1 - 0.4 * u);
      b.d = b.front ? Math.max(0, this.to - b.out * 9) : b.d + go * dt;
      this.at(b.d);
      const wide = this.wide(b.d);
      _side.crossVectors(_dir, Math.abs(_dir.y) > 0.9 ? X : Y).normalize();
      _up.crossVectors(_side, _dir);
      b.turn += dt * 5.5 * (1 - 0.6 * u);
      _out.copy(_side).multiplyScalar(Math.cos(b.turn)).addScaledVector(_up, Math.sin(b.turn));
      _p.addScaledVector(_out, wide * b.out * 0.8);
      b.x = _p.x;
      b.y = _p.y;
      b.z = _p.z;
      b.vx = _dir.x * go;
      b.vy = _dir.y * go;
      b.vz = _dir.z * go;
      // lit from the middle of the stream, and a little from the nose it comes from
      _side.copy(_out).multiplyScalar(0.35 + 0.65 * b.out).addScaledVector(_dir, 0.35);
      b.ox = _side.x;
      b.oy = _side.y;
      b.oz = _side.z;
      b.size = wide * lerp(0.7, 0.6, b.out) * (b.front ? 1.25 : 1) * Math.min(1, 0.35 + b.d / 14);
      b.t = 0.62 * u;
      const hit = b.d >= this.stopAt;
      if (!hit && b.d < b.quit) continue;
      // loose: it rolls off to its own side and burns out into smoke there, or runs along what it has struck
      b.d = -1;
      const off = hit ? go * rand(0.14, 0.34) : wide * rand(1, 1.8) + 4;
      _p.copy(_dir).multiplyScalar(go * (hit ? 0.08 : 0.3)).addScaledVector(_out, off);
      if (hit) _p.addScaledVector(this.wall, rand(3, 9) - _p.dot(this.wall));
      b.vx = _p.x;
      b.vy = _p.y;
      b.vz = _p.z;
      b.big = b.size * rand(1.5, 2.2) + 1;
      b.rate = (1 - b.t) / rand(0.8, hit ? 1.3 : 1.9);
    }
    this.blaze.update(dt);
  }
}
