/* SKYHENGE GUARDIANS / stingers.ts
   How the Spark's stingers look once its gun is upgraded (volts.ts): each level is drawn as the one before it and more, and the shape is what tells
   them apart, also from right behind, which is how they are seen in flight.
     tree   1  the tail splits into two crooked prongs
            2  into four
            3  every prong forks again, and twigs reach out ahead
     blitz  1  a long straight bolt with a ring round it
            2  two sickles of light wheel round that, outside it
            3  and the four wings of a dragonfly, beating
   They open out as they go, or nothing of it would be left to see out where they hit. */
import * as THREE from 'three';
import { TAU, clamp } from './config';
import type { PlayerSkiff } from './entities';
import type { Line } from './kindling';
import type { Bolt } from './types';
import type { Charge } from './volts';

/** Seconds a shape holds before it jumps to another, and that the guns stay lit after a shot. */
const FLICK = 0.045,
  LIT = 0.075;
/** Kept well under what blooms: several strokes this close together would run into one ball of light over the crosshair. */
const SHEATH = [0.05, 0.62, 0.12] as const,
  HEART = [0.42, 1.8, 0.36] as const;
const _p = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _d = new THREE.Vector3();
/** From -1 to 1, the same for the same numbers. */
const odd = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};
type Spot = readonly [back: number, x: number, y: number];

export class Stingers {
  private readonly at = new THREE.Vector3();
  /** Since each of the two guns fired. */
  private readonly since = [9, 9];

  fired(gun: number) {
    this.since[gun] = 0;
  }
  update(dt: number) {
    this.since[0] += dt;
    this.since[1] += dt;
  }
  private square(d: THREE.Vector3) {
    _d.copy(d);
    _u.set(d.z, 0, -d.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _w.crossVectors(d, _u.normalize());
  }
  /** One stroke through these places, a soft one under a bright one. */
  private stroke(r: Line, wide: number, spots: readonly Spot[], thin = 0.25, solid = 1) {
    const n = spots.length - 1;
    for (const heart of [false, true]) {
      r.start(heart ? 1.7 : 2.4);
      spots.forEach(([back, x, y], i) => {
        const p = _p.copy(this.at).addScaledVector(_d, -back).addScaledVector(_u, x).addScaledVector(_w, y),
          [cr, cg, cb] = heart ? HEART : SHEATH;
        r.to(p.x, p.y, p.z, wide * (heart ? 1 : 2.5) * (1 - (1 - thin) * (i / n)), cr, cg, cb, heart ? 0.45 : 0, solid * (heart ? 1 : 0.3));
      });
      r.end();
    }
  }
  /** A crooked way out from the middle: `a` is round the line of flight, `far` out from it and `back` along it. */
  private prong(a: number, far: number, back: number, from: number, seed: number, n = 4): Spot[] {
    const out: Spot[] = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        j = i && i < n ? 0.24 * far : i ? 0.1 * far : 0,
        R = far * k;
      out.push([from + back * k, Math.cos(a) * R + odd(seed, i) * j, Math.sin(a) * R + odd(seed + 5, i) * j]);
    }
    return out;
  }
  bolt(r: Line, b: Bolt, p: THREE.Vector3, d: THREE.Vector3, { way, level }: Charge, reach: number) {
    const age = reach - b.life,
      k = clamp(age / reach, 0, 1),
      size = 0.8 + 0.75 * k,
      seed = Math.floor(age / FLICK) + b.roll * 7;
    this.at.copy(p);
    this.square(d);
    if (way === 'tree') {
      const arms = level > 1 ? 4 : 2;
      this.stroke(r, 0.24 + 0.04 * level, [[-0.6, 0, 0], [0.5, odd(seed, 1) * 0.2, odd(seed, 2) * 0.2], [1.2, 0, 0]], 1);
      for (let i = 0; i < arms; i++) {
        const a = b.roll + (i / arms) * TAU + odd(seed, 30 + i) * 0.3,
          far = size * (level > 1 ? 0.9 + 0.2 * level : 1.35),
          way = this.prong(a, far, 2.4 * size, 1, seed + i * 3);
        this.stroke(r, 0.17 + 0.02 * level, way);
        if (level < 3) continue;
        // from half way out it forks, to either side of where it was going
        const [back, x, y] = way[2];
        for (const side of [-1, 1]) {
          const q = a + side * 0.95;
          this.stroke(r, 0.12, [[back, x, y], [back + 0.5 * size, x + Math.cos(q) * 0.45 * size + odd(seed, 40 + i) * 0.15, y + Math.sin(q) * 0.45 * size], [back + 0.9 * size, x + Math.cos(q) * 1.05 * size, y + Math.sin(q) * 1.05 * size]]);
        }
        this.stroke(r, 0.12, this.prong(a + TAU / 8, size * 0.8, -1.5 * size, -0.4, seed + 60 + i, 3));
      }
      return;
    }
    // one that goes through things: long and dead straight
    this.stroke(r, 0.26 + 0.03 * level, [[-1.8, 0, 0], [0, 0, 0], [3 + level, 0, 0]], 0.2);
    const spin = age * 34 + b.roll,
      ring: Spot[] = [];
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU,
        R = 0.62 * size * (1 + odd(seed, i % 12) * 0.14);
      ring.push([0.4, Math.cos(a) * R, Math.sin(a) * R]);
    }
    this.stroke(r, 0.11, ring, 1);
    if (level > 1)
      for (const side of [-1, 1]) {
        const sickle: Spot[] = [];
        for (let i = 0; i <= 7; i++) {
          const q = i / 7,
            a = spin + q * 2 + (side > 0 ? 0 : Math.PI),
            R = 1.25 * size * (1 + 0.28 * q);
          sickle.push([q * 1.6, Math.cos(a) * R, Math.sin(a) * R]);
        }
        this.stroke(r, 0.18, sickle, 0.1);
      }
    if (level > 2) {
      // held level, as the wings of anything that flies are, and quick. Each is tipped up toward whoever fired, or all four would be seen edge on
      const beat = Math.sin(age * 95 + b.roll) * 0.42;
      for (const side of [-1, 1])
        for (const [fore, long, up] of [[-0.7, 2.1, 0.34], [0.5, 1.7, -0.3]] as const) {
          const L = long * size,
            a = up + beat * (fore < 0 ? 1 : -1),
            c = Math.cos(a) * side,
            s = Math.sin(a),
            wing = ([along, chord]: readonly [number, number]): Spot => [fore + chord * size, c * along * L, s * along * L - chord * 0.75 * size];
          this.stroke(r, 0.13, ([[0, 0], [0.45, -0.34], [0.85, -0.3], [1, 0.02], [0.8, 0.26], [0.4, 0.22], [0, 0.05]] as const).map(wing), 0.8);
        }
    }
  }
  /** Lightning about the guns for a moment after each shot, more of it with each level. */
  guns(r: Line, s: PlayerSkiff, aim: THREE.Vector3, { way, level }: Charge) {
    this.since.forEach((t, i) => {
      if (t > LIT) return;
      const left = 1 - t / LIT;
      this.at.copy(s.muzzle[i]);
      this.square(aim);
      for (let j = 0; j < level; j++) {
        const a = (j / level) * TAU + i * 2 + Math.floor(t / 0.03) * 1.9,
          far = (0.55 + 0.22 * level) * (1.3 - left * 0.5);
        this.stroke(r, 0.1, this.prong(a, way === 'tree' ? far : far * 0.6, way === 'tree' ? -0.7 : -2.2 - 0.5 * level, 0, t * 90 + j, 3), 0.2, left);
      }
    });
  }
}
