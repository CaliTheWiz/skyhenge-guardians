/* SKYHENGE GUARDIANS / mothcourt.ts
   What Leafwing, the Halo's skin, turns into as it is upgraded (fittings.ts). Nothing is hung on it: the worn old machine is mended and built
   out, one part of itself after another.
     first   its great wings are made whole: longer, with windows cut in them and set in gold in place of the holes, and a saw of gold along the front
     second  so are the hind wings, as broad fans, and its two tails turn into wide double sickles
     third   armour: a collar of leaf-shaped plates round its body, that stands out as it cruises and lies back in a boost, and a crest of blades
   and with them it takes fire: the leaf goes dark, and light runs out from its shoulders along every vein. */
import * as THREE from 'three';
import { TAU, damp, seeded } from './config';
import { frame, onRib } from './leafwork';
import { TAIL, limbsOf, wing } from './moth';
import { GeoBatch } from './world';
import { along, blade, rod } from './yard';
import type { Plan, Sway } from './leafwork';
import type { Build, Suit } from './fittings';

const WHITE = 0xffffff,
  GILT = 0xf0bd55,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const GREAT: Plan = {
  ribs: [
    [[1.98, -2.7], [7.02, -2.97], [7.74, 2.88]],
    [[2.16, -1.98], [5.94, -1.89], [6.39, 2.7]],
    [[1.98, -1.35], [4.77, -0.9], [5.31, 2.34]],
    [[1.71, -0.72], [3.78, 0.0], [4.41, 2.52]],
    [[1.35, -0.18], [2.88, 0.63], [3.51, 2.61]],
    [[0.99, 0.18], [2.07, 1.08], [2.61, 2.61]],
    [[0.63, 0.45], [1.35, 1.26], [1.71, 2.34]],
  ], // prettier-ignore
  worn: false,
  embers: [[0.1, 0.56, 1.8, 0.6, -0.05], [0.3, 0.86, 0.8, 0.45, 1.2]], // prettier-ignore
  seed: 12,
  torn: 0.07,
};
const BROAD: Plan = {
  ribs: [
    [[1.72, 0.0], [4.04, 0.52], [4.73, 2.75]],
    [[1.38, 0.43], [3.18, 1.38], [3.96, 3.61]],
    [[0.95, 0.77], [2.15, 1.98], [2.84, 4.04]],
    [[0.52, 0.86], [1.2, 2.24], [1.63, 4.21]],
    [[0.17, 0.77], [0.43, 1.89], [0.52, 3.44]],
  ], // prettier-ignore
  worn: false,
  embers: [[0.1, 0.8, 0.9, 0.4, 0.9], [0.9, 0.7, 1.1, 0.4, 1.4]], // prettier-ignore
  seed: 24,
  torn: 0.08,
};
const SICKLE: Plan = { ...TAIL, ribs: [[[-1.0, 2.0], [5.4, 2.2], [0.9, 6.0]], [[-1.0, 1.95], [4.0, 2.4], [1.5, 4.8]], [[-1.0, 1.9], [2.4, 2.4], [0.9, 3.5]]], worn: false, seed: 32, torn: 0.05 }; // prettier-ignore

const great = (p: Plan, of: (h: NonNullable<ReturnType<typeof limbsOf>>, n: number) => Sway, heavy: number, gold: boolean, extra?: (b: GeoBatch) => void): Build => (y, k, n, h) => {
  const limbs = limbsOf(h);
  if (!limbs) return;
  const u = of(limbs, n);
  y.group.add(wing(p, u, k, gold, heavy));
  if (!extra) return;
  const b = new GeoBatch(seeded(3));
  extra(b);
  y.group.add(frame(b, u, k));
};
/** A saw of gold along the front edge, longest in the middle. */
const saw = (b: GeoBatch) => {
  for (let i = 0; i < 13; i++) {
    const s = 0.24 + i * 0.056;
    blade(b, 0.75 * Math.sin(((i + 1.5) / 15) * Math.PI) + 0.2, 0.24, 0.09, GILT, onRib(GREAT, s, 0, 0.03, 0.62), 0.05, 0.3);
  }
};
const hooks = (b: GeoBatch) => {
  for (const s of [0.5, 0.58, 0.66, 0.74]) blade(b, 0.62, 0.2, 0.08, GILT, onRib(SICKLE, s, 0, 0.02, 0.6), 0.03, 0.3);
};

/** A collar of armour: leaf-shaped plates in two rows round a ring of its body, edged with gold. They stand out as it cruises and lie back
    along it in a boost. */
const collar: Build = y => {
  const g = y.hinge(0, 0, 0.15),
    many = 11,
    R = 0.56,
    long = 1.45;
  y.piece(g, b => {
    for (const row of [0, 1])
      for (let j = 0; j < many; j++) {
        const a = ((j + row * 0.5) / many) * TAU + Math.PI / 2,
          d = V(Math.cos(a), Math.sin(a), 0),
          L = long * (row ? 0.8 : 1) * (1 + 0.14 * Math.sin(a)),
          at = along(d.clone().multiplyScalar(R * (row ? 1.02 : 0.94)).setZ(row ? 0.16 : 0), V(d.x, d.y, row ? 1.15 : 0.8)).multiply(new THREE.Matrix4().makeRotationZ(a - Math.PI / 2)),
          wide = ((TAU * R) / many) * 1.5;
        blade(b.gold, L * 1.07, wide * 1.18, 0.05, WHITE, at, -0.03, 0.5);
        blade(b.paint, L, wide, 0.1, row ? 0xe0702a : [0x86b43c, 0xc4c44a][j % 2], at, 0.02, 0.5);
        if (!row) rod(b.glow, V(0, 0.07, 0.1).applyMatrix4(at), V(0, 0.07, L * 0.86).applyMatrix4(at), 0.02, 0.01, 4);
      }
  }, ['paint']);
  let shut = 0;
  return m => {
    shut = damp(shut, m.boost, 6, m.dt);
    const open = 1 - shut * 0.42 + 0.035 * Math.sin(m.t * 1.25);
    g.scale.set(open, open, 1 + shut * 0.5);
  };
};
const crest: Build = y => {
  const fans = [-2, -1, 0, 1, 2].map(i => {
    const g = y.hinge(i * 0.09, 0.26, 0.02);
    y.piece(g, b => {
      const long = 1.35 - Math.abs(i) * 0.22;
      blade(b.gold, long, 0.2, 0.08, WHITE, along(V(), V(i * 0.22, 0.62, 1)), 0.08, 0.4);
      blade(b.paint, long * 0.72, 0.28, 0.07, 0x85521f, along(V(0, -0.03, 0), V(i * 0.24, 0.5, 1)), 0.05, 0.45);
    }, []);
    return { g, i };
  });
  return m => {
    for (const { g, i } of fans) g.rotation.set(m.boost * 0.35 + 0.04 * Math.sin(m.t * 1.6 + i), i * 0.08 * (1 - m.boost), 0);
  };
};
/** The fire itself belongs to the wings, whichever it has on: this keeps it lit. */
const fire: Build = (_y, _k, _n, h) => () => {
  const limbs = limbsOf(h);
  if (limbs) limbs.lit = 1;
};
const swell: Build = (_y, _k, _n, h) => () => {
  const limbs = limbsOf(h);
  if (limbs) limbs.hung = BROAD;
};

export const MOTHCOURT: Suit = {
  surface: 'worn',
  first: [['wings', great(GREAT, l => l.fore, 1.25, true, saw)]],
  second: [['fores', great(BROAD, l => l.hind, 1.15, true)], ['arms', great(SICKLE, (l, n) => l.tails[n], 0.8, false, hooks)], ['core', swell]], // prettier-ignore
  third: [['hands', collar], ['head', crest]], // prettier-ignore
  whole: [['core', fire]],
  sheds: { first: ['wings'], second: ['fores', 'arms'] },
};
