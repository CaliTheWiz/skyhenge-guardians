/* SKYHENGE GUARDIANS / stormwing.ts
   What Glasswing, the Spark's skin, wears as it is upgraded (fittings.ts): the dragonfly grown to its greatest, with six wings, a
   crown of horns and a lantern at the end of its tail.
     dart   the long body and its end
     chain  the third pair of wings
     clap   the head
     whole  panes of glass that stream after it
   It is judged from behind, where it is flown from, and nothing here rises into the crosshair. */
import * as THREE from 'three';
import { TAU, lerp } from './config';
import { glassWing } from './glasswing';
import { M, box } from './world';
import { along, arcs, blade, rod, sides } from './yard';
import type { Build, Suit } from './fittings';

const WHITE = 0xffffff,
  JADE = 0x2f9a6a,
  NIGHT = 0x123a5c,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  SOLID = ['paint', 'gold'] as const;

/** Gold barbs down both sides of every ring of the body, each with a light on it, and a lantern of glass in claws where it ends. */
const spines: Build = (y, _k, way, n) => {
  const f = n / 9;
  y.piece(y.group, b => {
    for (const k of sides) {
      const long = lerp(0.35, 0.95, Math.sin(f * Math.PI * 0.8)),
        from = V(k * 0.2, 0.06, 0.1),
        to = V(k * 0.9, 0.3, 0.8).normalize();
      blade(b.gold, long, 0.13, 0.1, WHITE, along(from, to), -0.12, 0.2);
      b.glow.add(new THREE.OctahedronGeometry(0.045, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 1.6).premultiply(along(from.addScaledVector(to, long * 0.55), to)), WHITE);
    }
  }, []);
  if (n < 9) return;
  const lamp = y.hinge(0, 0, 1.15),
    motes = Array.from({ length: way === 'fork' ? 6 : 3 }, () => y.hinge(0, 0, 0, lamp));
  y.piece(lamp, b => {
    b.film.add(new THREE.OctahedronGeometry(0.44, 0), M(0, 0, 0.2, 0, 0, 0, 1, 1, 1.9), WHITE);
    b.glow.add(new THREE.OctahedronGeometry(0.2, 0), M(0, 0, 0.2, 0, 0, Math.PI / 4, 1, 1, 1.9), WHITE);
  }, []);
  y.piece(y.group, b => {
    for (let i = 0; i < 4; i++) {
      const a = ((i + 0.5) * TAU) / 4,
        c = Math.cos(a),
        s = Math.sin(a);
      // riders have long hooks to hold on with
      blade(b.gold, way === 'static' ? 2.2 : 1.5, 0.15, 0.12, WHITE, along(V(c * 0.2, s * 0.2, 0.3), V(c * 0.42, s * 0.42, 1)), way === 'static' ? -0.35 : -0.12, 0.35);
    }
  }, ['gold']);
  for (const g of motes) y.piece(g, b => b.glow.add(new THREE.OctahedronGeometry(0.1, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 1.8), WHITE), []);
  return m => {
    lamp.rotation.z = m.t * (1 + m.boost * 4);
    motes.forEach((g, i) => {
      const a = m.t * 1.6 + (i / motes.length) * TAU;
      g.position.set(Math.cos(a) * 0.85, Math.sin(a) * 0.85, Math.sin(m.t * 2.3 + i * 2) * 0.4);
    });
  };
};
/** A third pair of wings behind the other two, held back and beating slower, and gold over all six shoulders. */
const third: Build = (y, _k, way) => {
  const long = way === 'rebound',
    wings = sides.map(k => ({ k, j: glassWing(y, k, long ? { L: 5.0, chord: 1.15, belly: 0.66, root: 0.24 } : { L: 4.4, chord: 1.9, belly: 0.5, root: 0.4 }, [0.26, 0.56, 0.0], 13) }));
  y.piece(y.group, b => {
    for (const k of sides)
      for (const [z, s] of [[-1.55, 1], [-0.85, 1.1], [-0.15, 1]]) {
        blade(b.gold, 1.05 * s, 0.5, 0.17, WHITE, along(V(k * 0.24, 0.86, z), V(k * 0.9, 0.12, 0.75)), 0.05, 0.4);
        blade(b.paint, 0.8 * s, 0.32, 0.17, JADE, along(V(k * 0.27, 0.93, z + 0.04), V(k * 0.9, 0.14, 0.75)), 0.05, 0.4);
        b.gem.add(new THREE.OctahedronGeometry(0.1, 0), M(k * 0.36, 1.02, z + 0.1, 0, k * 0.8, 0, 1, 0.8, 1.7), WHITE);
      }
  }, SOLID);
  let w = 0;
  return m => {
    w += Math.min(m.dt * (15 + m.pace * 4 + m.boost * 7), 1.4);
    for (const { k, j } of wings) {
      j[0].rotation.order = 'ZYX';
      j[0].rotation.set(0.42 + Math.cos(w) * 0.1, k * -(0.62 + m.boost * 0.3 - m.steer * k * 0.08), k * (-0.1 + Math.sin(w) * 0.2 + m.steer * k * 0.12));
      j[1].rotation.set(Math.cos(w - 0.6) * 0.08, 0, k * Math.sin(w - 0.9) * 0.12);
      j[2].rotation.set(Math.cos(w - 1.1) * 0.1, 0, k * Math.sin(w - 1.7) * 0.18);
    }
  };
};
/** A mask, and a crown of gold horns laid back over the shoulders with lightning jumping across. */
const crown: Build = (y, _k, way) => {
  const rods = way === 'toll',
    horn = (k: number, i: number) => ({ from: V(k * (0.16 + i * 0.2), 0.42 - i * 0.12, -0.3), to: V(k * (0.3 + i * 0.34), rods ? 0.62 - i * 0.14 : 0.36 - i * 0.12, 1) });
  y.piece(y.group, b => {
    for (const k of sides) {
      for (let i = 0; i < 3; i++) {
        const { from, to } = horn(k, i),
          long = (rods ? [2.0, 1.7, 1.3] : [1.5, 1.7, 1.5])[i];
        blade(b.gold, long, 0.17, 0.12, WHITE, along(from, to), rods ? -0.16 : 0.1, 0.18);
        blade(b.paint, long * 0.42, 0.23, 0.17, NIGHT, along(from.clone().add(V(0, 0, -0.06)), to), 0, 0.5);
      }
      blade(b.gold, 0.95, 0.3, 0.12, WHITE, along(V(k * 0.1, 0.32, -0.95), V(k * 0.42, 0.2, 1)), 0.05, 0.4);
      blade(b.paint, 0.8, 0.2, 0.12, NIGHT, along(V(k * 0.12, 0.37, -0.85), V(k * 0.42, 0.2, 1)), 0.05, 0.4);
      rod(b.gold, V(k * 0.7, -0.1, -0.5), V(k * 0.34, -0.36, -0.95), 0.06, 0.02);
    }
    blade(b.gold, 1.1, 0.22, 0.16, WHITE, along(V(0, 0.34, -0.95), V(0, 0.3, 1)), 0, 0.4);
    b.glow.add(new THREE.OctahedronGeometry(0.1, 0), M(0, 0.5, -0.6, 0.3, 0, 0, 1, 1, 2), WHITE);
  }, SOLID);
  const end = (k: number, i: number, far: number) => {
    const { from, to } = horn(k, i);
    return from.clone().addScaledVector(to.normalize(), far);
  };
  return arcs(y, y.group, [[end(-1, 0, 1.6), end(1, 0, 1.6)], ...sides.map(k => [end(k, 0, 1.3), end(k, 2, 1.2)] as const)], 0.022, 0.14);
};
/** Two strings of glass panes in gold that trail after it on the wind, each pane with nothing to hold it. */
const strings: Build = y => {
  const N = 7,
    all = sides.flatMap(k =>
      Array.from({ length: N }, (_, i) => {
        const g = y.hinge(),
          s = 1 - i * 0.09;
        y.piece(g, b => {
          b.film.add(new THREE.OctahedronGeometry(0.34 * s, 0), M(0, 0, 0, 0, 0, 0, 0.75, 0.16, 1.5), WHITE);
          for (const x of sides) for (const z of sides) rod(b.gold, V(x * 0.26 * s, 0, 0), V(0, 0, z * 0.52 * s), 0.024, 0.024, 4);
          b.glow.add(box(0.03, 0.04, 0.3 * s), M(0, 0.03, 0), WHITE);
        }, []);
        return { k, i, g };
      }),
    );
  let w = 0;
  return m => {
    w += m.dt * (2.4 + m.pace * 2.5 + m.boost * 4);
    for (const { k, i, g } of all) {
      const wave = Math.sin(w - i * 0.75 + k),
        out = 0.95 + i * 0.13 - m.boost * i * 0.09;
      g.position.set(k * out - m.steer * i * i * 0.035 + wave * 0.05 * i, 0.3 - i * 0.05 + Math.cos(w * 0.8 - i * 0.7) * 0.05 * i, 1.0 + i * (0.8 + m.boost * 0.14));
      g.rotation.set(Math.cos(w - i * 0.75) * 0.2, -m.steer * 0.08 * i + wave * 0.15, k * 0.5 + wave * 0.4);
    }
  };
};

export const STORMWING: Suit = {
  surface: 'chitin',
  dart: [['arms', spines]],
  chain: [['core', third]],
  clap: [['head', crown]],
  whole: [['core', strings]],
};
