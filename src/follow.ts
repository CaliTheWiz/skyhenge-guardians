/* SKYHENGE GUARDIANS / follow.ts
   Springs, for bodies that have to move like something alive: whatever is on one gathers into a move, swings a little past
   the end of it and settles. */
import * as THREE from 'three';

/** A direction on a spring. */
export interface Swing {
  q: THREE.Quaternion;
  w: THREE.Vector3;
}
export const swing = (): Swing => ({ q: new THREE.Quaternion(), w: new THREE.Vector3() });
const _e = new THREE.Quaternion(),
  _d = new THREE.Quaternion(),
  _r = new THREE.Vector3();
/** Pulls a direction toward another for one short step. `most` is the furthest it may ever be left behind. */
export const pull = (s: Swing, to: THREE.Quaternion, k: number, ease: number, h: number, most = 9) => {
  _e.copy(s.q).invert().premultiply(to);
  if (_e.w < 0) _e.set(-_e.x, -_e.y, -_e.z, -_e.w);
  const half = Math.acos(Math.min(1, _e.w)),
    sin = Math.sin(half);
  _r.set(_e.x, _e.y, _e.z).multiplyScalar(sin > 1e-5 ? (2 * half) / sin : 2);
  s.w.addScaledVector(_r, k * k * h).multiplyScalar(1 / (1 + 2 * ease * k * h));
  const turn = s.w.length() * h;
  if (turn > 1e-7) s.q.premultiply(_d.setFromAxisAngle(_r.copy(s.w).normalize(), turn)).normalize();
  const gap = s.q.angleTo(to);
  if (gap > most) s.q.slerp(to, 1 - most / gap);
};

/** A number on a spring: `k` is how quickly it answers and `ease` how little it overshoots (1 not at all). */
export class Spring {
  v = 0;
  constructor(
    readonly k: number,
    readonly ease = 1,
    public x = 0,
  ) {}
  to(want: number, dt: number) {
    const { k } = this,
      n = Math.max(1, Math.ceil(dt * 90)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v = (this.v + k * k * (want - this.x) * h) / (1 + 2 * this.ease * k * h);
      this.x += this.v * h;
    }
    return this.x;
  }
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
}
/** An angle on a spring. It goes round the short way, and never turns faster than `most` radians a second. */
export class Turn extends Spring {
  constructor(
    k: number,
    ease = 1,
    public most = 9,
  ) {
    super(k, ease);
  }
  override to(want: number, dt: number) {
    const gap = Math.atan2(Math.sin(want - this.x), Math.cos(want - this.x)),
      reach = (2 * this.ease * this.most) / this.k;
    super.to(this.x + Math.max(-reach, Math.min(reach, gap)), dt);
    return this.x;
  }
}
/** A place on a spring. */
export class Drift {
  readonly x = new THREE.Vector3();
  readonly v = new THREE.Vector3();
  constructor(
    readonly k: number,
    readonly ease = 1,
  ) {}
  to(want: THREE.Vector3, dt: number) {
    const { k } = this,
      n = Math.max(1, Math.ceil(dt * 90)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v.addScaledVector(_r.subVectors(want, this.x), k * k * h).multiplyScalar(1 / (1 + 2 * this.ease * k * h));
      this.x.addScaledVector(this.v, h);
    }
    return this.x;
  }
  set(x: THREE.Vector3) {
    this.x.copy(x);
    this.v.set(0, 0, 0);
  }
}
