/* SKYHENGE GUARDIANS / abysswing.ts
   What Nightfin, the Shadow's skin, wears as it is upgraded (fittings.ts): the manta grown to its greatest, the size of a small sky of its own.
     hide   the wings: long points swept back, and a fringe of rays down their back edge
     turn   the head: great horns, a mask and a row of spines down the back
     rise   its young, swimming beside it, and three tails with barbs
     whole  a second pair of wings that beats against the first
   It is judged from behind, where it is flown from, and nothing here rises into the crosshair. */
import * as THREE from 'three';
import { lerp } from './config';
import { M } from './world';
import { along, blade, panel, rod, sides } from './yard';
import type { Build, Suit } from './fittings';
import type { Chord, Yard } from './yard';

const WHITE = 0xffffff,
  NIGHT = 0x4a4078,
  DEEP = 0x2b2450,
  INK = 0x1b1538,
  PALE = 0xb9a8e6,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  SOLID = ['paint', 'gold'] as const;

/** A stretch of wing with a lit front edge and a gold back one. `rays` are the dark fingers that run on past it. */
const span = (y: Yard, at: THREE.Object3D, k: number, p: Chord, q: Chord, rays: number, long: (f: number) => number, top = NIGHT) =>
  y.piece(at, b => {
    const on = (f: number, t: number, up = 0) => V(k * lerp(p[0], q[0], f), lerp(p[4], q[4], f) + up, lerp(lerp(p[1], p[2], t), lerp(q[1], q[2], t), f));
    if (q[1] - p[1] || q[2] - p[2]) panel(b.paint, k, p, q, top, PALE);
    rod(b.glow, on(0, 0), on(1, 0), 0.05, 0.03, 4);
    for (let i = 0; i < rays; i++) {
      const f = (i + 0.5) / rays,
        L = long(f) * (i % 2 ? 0.8 : 1),
        way = V(k * (0.06 + f * 0.16), -0.02, 1);
      blade(b.paint, L, 0.44, 0.07, i % 2 ? DEEP : INK, along(on(f, 0.86), way), 0.03, 0.3);
      rod(b.gold, on(f, 0.8, 0.05), on(f, 0.86, 0.06).addScaledVector(way, L * 0.5), 0.032, 0.008, 4);
      b.glow.add(new THREE.OctahedronGeometry(0.045, 0), M(0, 0, 0, 0, 0, 0, 1, 0.6, 3).premultiply(along(on(f, 0.86, 0.05).addScaledVector(way, L * 0.72), way)), WHITE);
    }
  }, []);

/* ---------- the wings ---------- */
/** The point goes on as far again, and hooks back. */
const points: Build = (y, k, way) => {
  const far = way === 'double' ? 1.1 : 0.9,
    tip = y.hinge(k * 1.05, 0.05, 1.3);
  y.piece(tip, b => {
    const C: readonly Chord[] = [[0, -0.32, 0.78, 0.09, 0], [0.62 * far, 0.72, 1.6, 0.07, 0.05], [1.1 * far, 2.1, 2.75, 0.05, 0.16], [1.2 * far, 3.9 * far, 4.05 * far, 0.01, 0.34]];
    for (let i = 0; i < 3; i++) {
      const [p, q] = [C[i], C[i + 1]];
      panel(b.paint, k, p, q, i % 2 ? NIGHT : DEEP, PALE);
      rod(b.glow, V(k * p[0], p[4], p[1]), V(k * q[0], q[4], q[1]), 0.06 - i * 0.014, 0.046 - i * 0.014, 4);
      rod(b.gold, V(k * p[0], p[4], p[2]), V(k * q[0], q[4], q[2]), 0.045 - i * 0.01, 0.035 - i * 0.01, 4);
    }
    // gold where the old point ended
    for (const c of [0, 1]) blade(b.gold, 0.9 - c * 0.2, 0.26, 0.16, WHITE, along(V(k * (0.05 + c * 0.3), 0.04, -0.3 + c * 0.34), V(k * 0.5, 0, 1)), 0.02, 0.35);
  }, ['paint']);
  return m => {
    tip.rotation.set(0, k * -m.boost * 0.16, k * (Math.sin(m.t * 2.3 + 0.6) * 0.09 + 0.06 - m.rise * 0.05));
  };
};
const fringe =
  (from: number): Build =>
  (y, k) => {
    // as in relics.ts: the wing's own stretches, from the shoulder and from the bend
    const [p, q]: Chord[] = from ? [[0, -1.35, 1.6, 0.2, 0.02], [1.15, -0.05, 1.75, 0.12, 0.04]] : [[0.1, -2.2, 1.35, 0.3, 0], [1.25, -1.35, 1.6, 0.2, 0.02]];
    y.piece(y.group, b => {
      for (let i = 0; i < 4; i++) {
        const f = (i + 0.5) / 4,
          x = lerp(p[0], q[0], f),
          z = lerp(p[2], q[2], f),
          L = (from ? lerp(2.1, 1.3, f) : lerp(1.5, 2.1, f)) * (i % 2 ? 0.82 : 1),
          way = V(k * (0.05 + (from + f) * 0.1), 0, 1);
        blade(b.paint, L, 0.5, 0.08, i % 2 ? DEEP : INK, along(V(k * x, 0.02, z - 0.25), way), 0.04, 0.3);
        rod(b.gold, V(k * x, 0.09, z - 0.3), V(k * x, 0.07, z - 0.2).addScaledVector(way.normalize(), L * 0.5), 0.035, 0.008, 4);
        b.glow.add(new THREE.OctahedronGeometry(0.05, 0), M(0, 0, 0, 0, 0, 0, 1, 0.6, 3).premultiply(along(V(k * x, 0.08, z - 0.2).addScaledVector(way, L * 0.68), way)), WHITE);
      }
      // plates of gold laid along the front edge
      for (let i = 0; i < 3; i++) {
        const f = (i + 0.2) / 3;
        blade(b.gold, 0.85, 0.34, 0.16, WHITE, along(V(k * lerp(p[0], q[0], f), 0.05, lerp(p[1], q[1], f) - 0.04), V(k * (q[0] - p[0]), 0, q[1] - p[1])), 0, 0.4);
      }
    }, SOLID);
  };

/* ---------- the head ---------- */
const crown: Build = (y, _k, way) => {
  const feud = way === 'feud';
  y.piece(y.group, b => {
    for (const k of sides) {
      // the horns it steers with, grown long and hooked in
      const line = [V(k * 0.78, 0.02, -2.9), V(k * 1.22, -0.02, -3.9), V(k * 1.28, -0.02, -4.9), V(k * 0.9, 0.02, -5.7), V(k * 0.46, 0.06, -6.05)];
      for (let i = 0; i < 4; i++) {
        rod(b.paint, line[i], line[i + 1], 0.2 - i * 0.045, 0.155 - i * 0.045, 6);
        rod(b.glow, line[i].clone().add(V(0, 0.17 - i * 0.04, 0)), line[i + 1].clone().add(V(0, 0.13 - i * 0.04, 0)), 0.03, 0.03, 4);
        b.gold.add(new THREE.TorusGeometry(0.19 - i * 0.045, 0.045, 5, 10), along(line[i], line[i + 1].clone().sub(line[i])), WHITE);
      }
      if (feud) blade(b.gold, 1.5, 0.24, 0.12, WHITE, along(line[1], V(k * 0.55, 0.05, -1)), 0, 0.3);
      // a mask over both eyes
      blade(b.gold, 1.7, 0.5, 0.14, WHITE, along(V(k * 0.5, 0.2, -3.05), V(k * 0.34, 0.16, 1)), 0.03, 0.4);
      blade(b.gold, 1.2, 0.3, 0.12, WHITE, along(V(k * 0.86, 0.08, -2.75), V(k * 0.55, 0.06, 1)), 0.03, 0.4);
      for (let i = 0; i < 2; i++) b.glow.add(new THREE.OctahedronGeometry(0.11 - i * 0.03, 0), M(k * (0.72 + i * 0.24), 0.26 - i * 0.06, -2.5 + i * 0.32, 0, k * 0.4, 0, 0.8, 0.7, 2.2), WHITE);
      // spines laid back in two rows
      for (let i = 0; i < 5; i++) {
        const s = 1 - Math.abs(i - 1.5) * 0.14;
        blade(i % 2 ? b.paint : b.gold, 1.35 * s, 0.24, 0.12, i % 2 ? NIGHT : WHITE, along(V(k * (0.42 - i * 0.045), 0.42 - i * 0.02, -1.7 + i * 0.68), V(k * 0.24, 0.42, 1)), -0.12, 0.25);
      }
    }
  }, SOLID);
};

/* ---------- what follows it ---------- */
/** One of its young: the same animal, small, in dark stone with lit edges. */
const calf = (y: Yard, at: THREE.Object3D, s: number) => {
  const wings = sides.map(k => {
    const g = y.hinge(k * 0.12 * s, 0, 0, at);
    y.piece(g, b => {
      const C: readonly Chord[] = [[0, -0.55 * s, 0.4 * s, 0.09 * s, 0], [0.5 * s, -0.12 * s, 0.42 * s, 0.05 * s, 0.01], [1.05 * s, 0.55 * s, 0.7 * s, 0.01, 0.03]];
      for (let i = 0; i < 2; i++) {
        panel(b.paint, k, C[i], C[i + 1], i ? DEEP : NIGHT, PALE);
        rod(b.glow, V(k * C[i][0], C[i][4], C[i][1]), V(k * C[i + 1][0], C[i + 1][4], C[i + 1][1]), 0.028, 0.02, 4);
        rod(b.gold, V(k * C[i][0], C[i][4], C[i][2]), V(k * C[i + 1][0], C[i + 1][4], C[i + 1][2]), 0.022, 0.016, 4);
      }
    }, []);
    return { k, g };
  });
  y.piece(at, b => {
    blade(b.paint, 1.25 * s, 0.34 * s, 0.16 * s, NIGHT, along(V(0, 0, -0.62 * s), V(0, 0, 1)), 0, 0.4);
    blade(b.gold, 1.5 * s, 0.07 * s, 0.06 * s, WHITE, along(V(0, 0.02, 0.35 * s), V(0, 0, 1)), 0, 0.3);
    for (const k of sides) blade(b.paint, 0.4 * s, 0.12 * s, 0.06 * s, DEEP, along(V(k * 0.14 * s, 0, -0.5 * s), V(k * 0.12, 0, -1)), 0, 0.3);
  }, []);
  return wings;
};
const young: Build = (y, _k, way) => {
  const many = way === 'guard' ? [[2.0, 0.1, 3.4, 0.85], [3.1, 0.35, 4.5, 0.68]] : [[2.4, 0.2, 3.9, 1.1]],
    all = sides.flatMap(k =>
      many.map(([x, h, z, s], i) => {
        const g = y.hinge();
        return { k, x, h, z, i, g, wings: calf(y, g, s) };
      }),
    );
  y.piece(y.group, b => {
    for (const k of sides) blade(b.gold, 1.1, 0.3, 0.12, WHITE, along(V(k * 0.24, 0.2, 1.5), V(k * 0.3, 0.12, 1)), 0.05, 0.35);
  }, ['gold']);
  let w = 0;
  return m => {
    w += m.dt * (3 + m.pace * 2 + m.boost * 3);
    for (const { k, x, h, z, i, g, wings } of all) {
      const p = w * 0.4 + i * 1.7 + k;
      g.position.set(k * (x - m.boost * 0.4) + Math.sin(p) * 0.18 - m.steer * 0.4 * (i + 1), h + Math.cos(p * 1.3) * 0.16 - m.rise * 0.3 - m.steer * k * 0.25, z + Math.sin(p * 0.7) * 0.2 + m.boost * 0.3);
      g.rotation.set(m.rise * 0.2 + Math.sin(p * 1.3) * 0.08, m.steer * -0.12, m.steer * -0.3 + Math.sin(p) * 0.06);
      for (const q of wings) q.g.rotation.z = q.k * (Math.sin(w + i * 1.1 + k) * 0.36 + 0.06);
    }
  };
};
/** Barbs down the tail, and one great one at its end. */
const barbs: Build = (y, _k, way, n) => {
  y.piece(y.group, b => {
    for (const k of sides) {
      blade(b.gold, 0.62 + n * 0.05, 0.16, 0.09, WHITE, along(V(k * 0.08, 0.05, 0.12), V(k * 0.55, 0.12, 1)), 0, 0.3);
      if (n === 5) blade(b.gold, way === 'wraith' ? 2.4 : 1.8, 0.3, 0.12, WHITE, along(V(k * 0.06, 0, 0.55), V(k * 0.34, 0, 1)), 0, 0.42);
    }
    if (n === 5) blade(b.glow, way === 'wraith' ? 2.3 : 1.7, 0.16, 0.1, WHITE, along(V(0, 0.02, 0.6), V(0, 0, 1)), 0, 0.4);
  }, []);
};

/* ---------- all of it ---------- */
const second: Build = y => {
  const wings = sides.map(k => {
    const a = y.hinge(k * 0.42, 0.12, 1.15),
      c = y.hinge(k * 1.3, 0.04, 0.55, a);
    span(y, a, k, [0, -0.5, 0.75, 0.16, 0], [1.3, 0.35, 1.3, 0.09, 0.04], 3, f => lerp(1.1, 1.5, f), DEEP);
    span(y, c, k, [0, -0.2, 0.75, 0.09, 0], [1.35, 1.45, 1.75, 0.01, 0.12], 2, f => lerp(1.3, 0.8, f));
    return { k, a, c };
  });
  let w = 0;
  return m => {
    w += m.dt * (2.1 + m.pace * 1.3 + m.boost * 2); // in time with the first pair, and against it
    for (const { k, a, c } of wings) {
      a.rotation.set(0.1, k * m.boost * -0.18, k * (0.22 + Math.sin(w + 2.6) * 0.17 + m.steer * k * 0.1));
      c.rotation.z = k * (0.12 + Math.sin(w + 1.6) * 0.2);
    }
  };
};

export const ABYSSWING: Suit = {
  surface: 'ray',
  hide: [['hands', points], ['wings', fringe(0)], ['fores', fringe(1)]],
  turn: [['core', crown]],
  rise: [['core', young], ['arms', barbs]],
  whole: [['core', second]],
};
