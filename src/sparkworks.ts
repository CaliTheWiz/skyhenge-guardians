/* SKYHENGE GUARDIANS / sparkworks.ts
   What the Spark wears as it is upgraded (fittings.ts). It is the same ship, opened up by its own lightning:
     swarm  the crystal at the stern, grown out of its claws
     net    the four vanes, broken at their joints into stones that hang in line, with lightning between them
     storm  rods let into the hull
     whole  lightning from the tip of every vane back to the crystal, so that the ship trails a net of its own
   The vanes keep their X and the cut they have on the plain ship, so that it is known at a glance. */
import * as THREE from 'three';
import { TAU } from './config';
import { M, box } from './world';
import { along, arcs, blade, panel, rod, sides } from './yard';
import type { Build, Suit } from './fittings';
import type { Hull, HullMotion } from './types';
import type { Chord, Yard } from './yard';

const WHITE = 0xffffff,
  CREAM = 0xf3e9cf,
  LEAF = 0x2f9a5c,
  PINE = 0x17534a,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  Z = V(0, 0, 1),
  SOLID = ['paint', 'gold'] as const;

/** The crystal at full size, in four claws that stand open round it. */
const crystal: Build = (y, _k, way) => {
  const rides = way === 'cling',
    long = rides ? 2.4 : 1.8;
  y.piece(y.group, b => {
    b.gold.add(new THREE.TorusGeometry(0.42, 0.1, 4, 4), M(0, 0.1, 1.42), WHITE);
    for (let i = 0; i < 4; i++) {
      const c = Math.cos((i * TAU) / 4),
        n = Math.sin((i * TAU) / 4),
        out = V(c * 0.42, n * 0.42, 1);
      // riders have long hooks to hold on with
      blade(b.paint, long, 0.32, 0.19, CREAM, along(V(c * 0.4, 0.1 + n * 0.4, 1.25), out), rides ? -0.3 : 0, 0.35);
      blade(b.gold, long * 1.06, 0.12, 0.25, WHITE, along(V(c * 0.42, 0.1 + n * 0.42, 1.2), out), rides ? -0.3 : 0, 0.35);
    }
  }, SOLID);
  const core = y.hinge(0, 0.1, 2.85),
    young = Array.from({ length: rides ? 0 : 4 }, () => y.hinge(0, 0, 0, core));
  y.piece(core, b => {
    b.gem.add(new THREE.OctahedronGeometry(0.46, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 2.6), WHITE);
    b.glow.add(new THREE.OctahedronGeometry(0.36, 0), M(0, 0, 0.24, 0, 0, Math.PI / 4, 1, 1, 2.3), WHITE);
  }, []);
  for (const g of young) y.piece(g, b => b.glow.add(new THREE.OctahedronGeometry(0.1, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 2.2), WHITE), []);
  return m => {
    core.rotation.z = m.t * (1.2 + m.boost * 6);
    young.forEach((g, i) => {
      const a = (i / young.length) * TAU;
      g.position.set(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0.3 + Math.sin(m.t * 2 + i * 1.6) * 0.3);
    });
  };
};

/** The stones of a vane, from the hull out, and the crystal at its tip. */
const STONES: readonly (readonly Chord[])[] = [
    [[0, -1.2, 0.75, 0.3, 0], [0.8, -0.78, 0.92, 0.26, 0.42]],
    [[1.24, -0.55, 1.05, 0.25, 0.65], [1.92, -0.2, 1.22, 0.22, 0.96]],
    [[2.38, 0.05, 1.4, 0.21, 1.1], [2.7, 0.32, 1.55, 0.2, 1.08]],
  ],
  TIP: Chord = [3.5, 2.2, 2.75, 0.07, 0.56];
const apart: Build = (y, _k, way, n) => {
  const k = n < 2 ? -1 : 1, // they come left before right, and upper before lower
    h = n % 2 ? -1 : 1,
    flip = ([x, a, c, t, u]: Chord): Chord => [x, a, c, t, u * h],
    tip = flip(TIP),
    stones = STONES.map((l, i) => {
      const g = y.hinge();
      y.piece(g, b => {
        const [p, q] = l.map(flip);
        panel(b.paint, k, p, q, i === 2 ? LEAF : CREAM, PINE);
        rod(b.gold, V(k * p[0], p[4], p[1]), V(k * q[0], q[4], q[1]), 0.07, 0.07);
        // the broken faces are capped in gold
        for (const c of [p, q]) {
          const m = c[1] + (c[2] - c[1]) * 0.38;
          rod(b.gold, V(k * c[0], c[4], c[1]), V(k * c[0], c[4] + c[3], m), 0.05, 0.05, 4);
          rod(b.gold, V(k * c[0], c[4] + c[3], m), V(k * c[0], c[4], c[2]), 0.05, 0.05, 4);
        }
        if (i === 1) for (const z of [0.2, 0.5]) b.glow.add(box(0.42, 0.05, 0.06), M(k * 1.6, h * 0.83 + 0.2, z, 0, 0, k * h * 0.4), WHITE);
        if (i < 2) return;
        panel(b.gem, k, q, tip, WHITE, WHITE);
        rod(b.gold, V(k * q[0], q[4], q[1]), V(k * tip[0], tip[4], tip[1]), 0.07, 0.035);
        // the towed net hangs from hooks
        const hook = way === 'tow';
        blade(b.gold, hook ? 1.9 : 1.1, 0.24, 0.13, WHITE, along(V(k * 3.45, tip[4], 2.1), V(k * (hook ? 0.5 : 0.2), -h * 0.3, 0.75)), hook ? -0.3 : 0, 0.3);
      }, SOLID);
      return g;
    }),
    bolt = arcs(
      y,
      y.group,
      [0, 1].flatMap(i =>
        [0.25, 0.8].map(t => {
          const [, p] = STONES[i],
            [q] = STONES[i + 1],
            at = (c: Chord) => V(k * c[0], h * c[4] + 0.08, c[1] + (c[2] - c[1]) * t);
          return [at(p), at(q)] as const;
        }),
      ),
      0.05,
      0.3,
    );
  return m => {
    bolt(m);
    // they ride a little loose, and close up in a boost
    stones.forEach((g, i) => g.position.set(k * i * m.boost * -0.12, Math.sin(m.t * 2.1 + i * 1.7 + n) * 0.03 * i, 0));
  };
};
/** A place on the blade at a vane's tip, as the vane has it, with either net. */
const END = V(3.7, 0.3, 2.75);
/** Lightning between moving places. `ends` puts the two of each gap where they are now. */
const strung = (y: Yard, n: number, thick: number, wild: number, ends: (i: number, p: THREE.Vector3, q: THREE.Vector3) => void) => {
  const p = V(0, 0, 0),
    q = V(0, 0, 0),
    all = Array.from({ length: n }, () => {
      const g = y.hinge();
      return { g, move: arcs(y, g, [[V(0, 0, 0), V(0, 0, 2)]], thick, wild) };
    });
  return (m: HullMotion) =>
    all.forEach(({ g, move }, i) => {
      ends(i, p, q);
      const far = q.sub(p).length();
      g.position.copy(p);
      g.quaternion.setFromUnitVectors(Z, q.divideScalar(far));
      g.scale.z = far / 2; // drawn two long
      move(m);
    });
};
/** Puts `to` at the tip of a vane, in the hull's own space. */
const tipOf = (h: Hull, i: number, to: THREE.Vector3) => {
  const { [i]: g } = h.joints!.wings as THREE.Group[];
  return to.set(i < 2 ? -END.x : END.x, i % 2 ? -END.y : END.y, END.z).multiply(g.scale).applyEuler(g.rotation).add(g.position);
};
/** The gap between the tips of each pair, which is wider now. */
const gap: Build = (y, _k, _way, _n, h) => strung(y, 2, 0.04, 0.12, (i, p, q) => (tipOf(h, i * 2, p), tipOf(h, i * 2 + 1, q)));

/** Gold rods in stone sockets, laid back along the hull, with lightning jumping from one to the next. */
const rods: Build = (y, _k, way) => {
  const tall = way === 'rods',
    ends: THREE.Vector3[][] = [[], []];
  y.piece(y.group, b => {
    sides.forEach((k, s) => {
      for (let i = 0; i < 3; i++) {
        // live wires run low along the flanks; lightning rods stand on the back
        const from = tall ? V(k * 0.2, 0.36, -0.55 + i * 0.62) : V(k * 0.5, 0.06, -1.75 + i * 0.75),
          to = tall ? V(k * 0.3, 0.52 - i * 0.06, 0.85) : V(k * 0.42, 0.05, 1),
          long = tall ? 1.15 - i * 0.12 : 0.95;
        to.normalize();
        blade(b.paint, 0.55, 0.3, 0.26, PINE, along(from, to), 0, 0.5);
        blade(b.gold, long, 0.13, 0.12, WHITE, along(from.clone().addScaledVector(to, 0.1), to), 0, 0.3);
        const end = from.clone().addScaledVector(to, long * 0.98);
        b.glow.add(new THREE.OctahedronGeometry(0.07, 0), M(end.x, end.y, end.z, 0, 0, 0, 1, 1, 1.6), WHITE);
        ends[s].push(end);
      }
    });
  }, SOLID);
  const [l, r] = ends;
  return arcs(y, y.group, tall ? [[l[0], r[0]], [l[1], r[1]], [l[2], r[2]]] : [l, r].flatMap(e => [[e[0], e[1]], [e[1], e[2]]] as const), 0.02, 0.18);
};
/** From every tip back to the crystal. */
const lines: Build = (y, _k, _way, _n, h) => strung(y, 4, 0.02, 0.09, (i, p, q) => (tipOf(h, i, p), q.set(i < 2 ? -0.12 : 0.12, 0.05, 4.0)));

export const OPENED: Suit = {
  surface: 'facet',
  swarm: [['core', crystal]],
  net: [['wings', apart], ['sail', gap]],
  storm: [['head', rods]],
  whole: [['sail', lines]],
  sheds: { net: ['wings', 'sail'] },
};
