/* SKYHENGE GUARDIANS / course.ts
   A way through the air, settled before it sets off: one curve with no corners in it, from where it is to where it means to be.
   Many are drawn at random, the one with the most room and the gentlest bends is taken, and it is flown to its end. Nothing on
   the way can change its mind, so it can't hang about between two places or turn in on itself. */
import * as THREE from 'three';
import { clamp } from './config';

/** How far apart the marks are along a course. */
const MARK = 2,
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _was = new THREE.Vector3(),
  _way = new THREE.Vector3();

/** A point on a cubic B-spline: `u` runs from 0 to one for each stretch between the second control point and the last but one. */
const spline = (c: readonly THREE.Vector3[], u: number, out: THREE.Vector3) => {
  const i = Math.min(c.length - 4, Math.floor(u)),
    t = u - i,
    s = 1 - t,
    t2 = t * t,
    t3 = t2 * t;
  return out
    .set(0, 0, 0)
    .addScaledVector(c[i], (s * s * s) / 6)
    .addScaledVector(c[i + 1], (3 * t3 - 6 * t2 + 4) / 6)
    .addScaledVector(c[i + 2], (-3 * t3 + 3 * t2 + 3 * t + 1) / 6)
    .addScaledVector(c[i + 3], t3 / 6);
};

export class Course {
  /** How long it is, and how far along it has got. */
  long = 0;
  s = 0;
  private n = 0;
  private pts = new Float32Array(900);

  /** Lays it along control points. It passes through the second and the last but one, if the points either side of those are as
      far from them one way as the other. */
  lay(c: readonly THREE.Vector3[]) {
    const last = c.length - 3;
    this.n = this.s = 0;
    const put = (p: THREE.Vector3) => {
      if ((this.n + 1) * 3 > this.pts.length) {
        const more = new Float32Array(this.pts.length * 2);
        more.set(this.pts);
        this.pts = more;
      }
      p.toArray(this.pts, this.n++ * 3);
    };
    put(spline(c, 0, _was));
    let left = MARK;
    for (let i = 0; i < last; i++) {
      const steps = Math.max(6, Math.ceil(c[i + 1].distanceTo(c[i + 2]) / 0.7));
      for (let k = 1; k <= steps; k++) {
        spline(c, Math.min(i + k / steps, last - 1e-6), _a);
        let d = _was.distanceTo(_a);
        while (d >= left) {
          put(_was.lerp(_a, left / d));
          d -= left;
          left = MARK;
        }
        left -= d;
        _was.copy(_a);
      }
    }
    this.long = (this.n - 1) * MARK;
    return this;
  }
  /** Where it is, a distance along. Past either end it runs straight on. */
  at(s: number, out: THREE.Vector3) {
    const q = s / MARK,
      i = clamp(Math.floor(q), 0, this.n - 2);
    out.fromArray(this.pts, i * 3);
    return out.lerp(_c.fromArray(this.pts, i * 3 + 3), q - i);
  }
  /** Which way it runs there. */
  way(s: number, out: THREE.Vector3) {
    this.at(s + 2.5, out);
    return out.sub(this.at(s - 2.5, _b)).normalize();
  }
  get left() {
    return this.long - this.s;
  }
}

/** How good a course would be, before it is laid: less is better. `room` says how much open air there is round a point. The ends
    are let off, since those are where it leaves rock or lava and comes back to it. */
export const judge = (c: readonly THREE.Vector3[], room: (x: number, y: number, z: number) => number, over = Infinity) => {
  const last = c.length - 3;
  let cost = 0,
    far = 0,
    turn = 0;
  spline(c, 0, _was);
  _way.set(0, 0, 0);
  for (let i = 0; i < last; i++) {
    const steps = Math.max(1, Math.round(c[i + 1].distanceTo(c[i + 2]) / 10));
    for (let k = 1; k <= steps; k++) {
      spline(c, Math.min(i + k / steps, last - 1e-6), _a);
      _b.subVectors(_a, _was);
      const d = _b.length() || 1e-3;
      _b.multiplyScalar(1 / d);
      far += d;
      if (_way.lengthSq()) {
        // tighter than it can turn without folding up is ruled out; anything gentler is only liked a little better
        const bend = _way.angleTo(_b);
        turn += bend;
        cost += Math.max(0, bend / d - 0.034) * 2200 + Math.max(0, bend / d - 0.02) * 200;
      }
      if (i > 0 && i < last - 1) {
        const r = room(_a.x, _a.y, _a.z);
        cost += Math.max(0, 17 - r) * 7 + Math.max(0, 34 - r) * 0.35;
        // it flies level when it can, rather than like a switchback
        cost += Math.max(0, Math.abs(_b.y) - 0.45) * 14;
      }
      if (cost > over) return Infinity;
      _way.copy(_b);
      _was.copy(_a);
    }
  }
  return cost + Math.max(0, turn - 4.2) * 40 + far * 0.03;
};
