/* SKYHENGE GUARDIANS / sunhawk.ts
   What the Redtail, the Arrow's skin, wears as it is upgraded (fittings.ts): the hawk is crowned, with gold armour, feathers of light and a
   tail that streams out behind it.
     strike  the head
     boom    the wings
     dive    the tail and the talons
     whole   a sun and a second pair of wings, once all three are there
   It is judged from behind, where it is flown from, and nothing here rises into the crosshair. */
import * as THREE from 'three';
import { TAU, lerp } from './config';
import { all, feather, toward } from './redtail';
import { M, box } from './world';
import { blade, sides } from './yard';
import type { Build, Suit } from './fittings';
import type { HullMotion } from './types';

const WHITE = 0xffffff,
  IVORY = 0xf4e6cb,
  CORAL = 0xe0603f,
  TEAL = 0x1f6f78,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SOLID = ['paint', 'gold'] as const;

/** A mask of gold and a crown of blades. */
const crown: Build = (y, _k, way) => {
  const crest = y.hinge(0, 0.42, -0.35);
  y.piece(y.group, b => {
    for (const k of sides) {
      // it runs from the beak over the brow and out past the back of the head
      feather(b.gold, 1.7, 0.3, toward(V(k * 0.1, 0.34, -1.14), V(k * 0.32, 0.12, 1)), all(WHITE), 0, 0.12);
      feather(b.gold, 1.5, 0.26, toward(V(k * 0.3, 0.02, -1.12), V(k * 0.26, -0.08, 1)), all(WHITE), 0, 0.1);
      feather(b.paint, 1.35, 0.24, toward(V(k * 0.34, 0.2, -0.95), V(k * 0.36, 0.05, 1)), all(CORAL), 0, 0.1);
      b.glow.add(new THREE.OctahedronGeometry(0.11, 0), M(k * 0.44, 0.17, -0.84, 0, k * 0.25, 0, 0.6, 1, 2.1), WHITE);
      // and a line of fire that trails from the eye
      b.glow.add(new THREE.ConeGeometry(0.045, 0.85, 4).rotateX(Math.PI / 2), toward(V(k * 0.5, 0.2, -0.4), V(k * 0.28, 0.12, 1)), WHITE);
    }
    // the collar: a sun with gold and coral rays, laid back over the shoulders
    for (let i = 0; i < 11; i++) {
      const a = (-0.16 + (i / 10) * 1.32) * Math.PI,
        c = Math.cos(a),
        s = Math.sin(a);
      feather(i % 2 ? b.paint : b.gold, i % 2 ? 0.95 : 1.3, 0.3, toward(V(c * 0.42, 0.02 + s * 0.4, 0.05), V(c * 0.62, s * 0.4, 1)), all(i % 2 ? CORAL : WHITE), 0.03, 0.07);
    }
  }, SOLID);
  y.piece(crest, b => {
    for (let i = -3; i <= 3; i++) {
      const off = Math.abs(i),
        L = [1.75, 1.6, 1.35, 1.0][off] * (way === 'great' ? 1.12 : 1);
      feather(off % 2 ? b.paint : b.gold, L, 0.24, toward(V(i * 0.09, -off * 0.05, 0), V(i * 0.17, 0.5 - off * 0.09, 1)), all(off % 2 ? CORAL : WHITE), -0.12, 0.08);
      if (!off || (way === 'loaded' && off === 2)) b.gem.add(new THREE.OctahedronGeometry(0.09, 0), M(i * 0.2, 0.34 - off * 0.1, 0.62, 0, 0, 0, 0.8, 0.8, 1.6), WHITE);
    }
  }, SOLID);
  return m => {
    crest.rotation.set(m.boost * 0.3 + Math.sin(m.t * 2.1) * 0.02, 0, 0);
  };
};
/** Gold over the shoulder... */
const pauldron: Build = (y, k) => {
  y.piece(y.group, b => {
    for (let i = 0; i < 3; i++) feather(i === 1 ? b.paint : b.gold, 1.35 - i * 0.22, 0.72 - i * 0.14, M(k * (0.12 + i * 0.12), 0.2 + i * 0.07, -0.62 + i * 0.06, -0.05, k * (0.3 + i * 0.12)), all(i === 1 ? CORAL : WHITE), 0.05, 0.1);
    b.gem.add(new THREE.IcosahedronGeometry(0.13, 0), M(k * 0.3, 0.42, -0.3, 0, 0, 0, 1, 0.7, 1.2), WHITE);
  }, SOLID);
};
/** ...down the forearm... */
const vambrace: Build = (y, k) => {
  y.piece(y.group, b => {
    for (let i = 0; i < 4; i++) feather(b.gold, 0.95, 0.44, M(k * (0.16 + i * 0.36), 0.17, -0.42 - i * 0.07, -0.05, k * (0.5 + i * 0.06)), all(WHITE), 0.05, 0.08);
    for (let i = 0; i < 3; i++) b.glow.add(new THREE.OctahedronGeometry(0.06, 0), M(k * (0.36 + i * 0.36), 0.25, -0.24 - i * 0.07, 0, k * 0.5, 0, 1, 0.6, 2.4), WHITE);
  }, ['gold']);
};
/** ...and past the hand's own feathers, longer ones on gold quills, lit at the tips. */
const sunbeams: Build = (y, k, way) => {
  const wake = way === 'wake',
    rays = Array.from({ length: 6 }, (_, i) => {
      const g = y.hinge(k * i * 0.03, 0.05 - i * 0.014, -i * 0.03);
      y.piece(g, b => {
        const L = (wake ? [3.0, 3.45, 3.8, 3.9, 3.7, 3.2] : [2.8, 3.1, 3.3, 3.4, 3.3, 3.0])[i];
        feather(b.paint, L, wake ? 0.4 : 0.52, M(0, 0, 0.3), [IVORY, IVORY, IVORY, CORAL, CORAL, TEAL, TEAL], 0.04, 0.05);
        feather(b.gold, L * 0.8, 0.12, M(0, 0.05, 0.3), all(WHITE), 0.03, 0.05);
        b.glow.add(new THREE.OctahedronGeometry(0.05, 0), M(0, 0.06, 0.3 + L * 0.72, 0, 0, 0, 0.7, 0.5, 7), WHITE);
      }, []);
      return g;
    });
  y.piece(y.group, b => {
    for (let i = 0; i < 4; i++) feather(b.gold, 0.85, 0.32, M(0, 0.13, -0.1, 0, k * (0.5 + i * 0.27)), all(WHITE), 0.03, 0.07);
  }, ['gold']);
  return m => {
    const open = lerp(1, 0.42, m.boost) + m.drift * 0.08;
    rays.forEach((g, i) => g.rotation.set(-0.05 + Math.sin(m.t * 5.3 + i * 0.9) * 0.02, k * (0.42 + (i / 5) * 1.06) * open, 0));
  };
};
/** Three long plumes that stream out behind the tail and wave as they go, and talons of gold. */
const streamers: Build = (y, _k, way) => {
  const JOINTS = 6,
    STEP = 0.78,
    chains = [-1, 0, 1].map(s => {
      const list: THREE.Bone[] = [];
      for (let i = 0; i < JOINTS; i++) {
        const o = new THREE.Bone();
        o.position.set(i ? 0 : s * 0.2, i ? 0 : 0.06, i ? STEP : 0.5);
        (i ? list[i - 1] : y.group).add(o);
        list.push(o);
      }
      return { s, list };
    });
  y.pelt(chains.flatMap(c => c.list), (b, bind) => {
    chains.forEach(({ s }, n) => {
      const from = n * JOINTS,
        x = s * 0.2;
      bind(p => {
        const q = Math.max(0, Math.min(JOINTS - 1.001, (p.z - 0.5) / STEP)),
          i = Math.floor(q);
        return [from + i, from + i + 1, q - i];
      });
      const L = STEP * (JOINTS - 1) * (s ? 0.88 : 1);
      for (let i = 0; i < 10; i++) b.gold.add(box(0.06 - i * 0.004, 0.05, L / 10 + 0.02), M(x, 0.06, 0.5 + ((i + 0.5) * L) / 10), WHITE); // the quill, in lengths short enough to bend
      for (let i = 0; i < 8; i++) {
        // barbs that lie back along it, shorter toward the end
        const z = 0.55 + (i * L) / 9.5,
          k2 = 1 - i / 13;
        for (const k of sides) feather(b.paint, 0.95 * k2, 0.24 * k2, M(x, 0.05, z, 0, k * 0.34), i % 3 === 2 ? all(CORAL) : i % 3 ? all(IVORY) : all(TEAL), 0.02, 0.03);
      }
      // it ends in an eye, as a peacock's does
      const z = 0.5 + L;
      feather(b.gold, 1.25, 0.56, M(x, 0.05, z - 0.45), all(WHITE), 0, 0.05);
      feather(b.paint, 0.9, 0.36, M(x, 0.1, z - 0.36), all(way === 'shave' ? TEAL : CORAL), 0, 0.05);
      b.glow.add(new THREE.OctahedronGeometry(0.1, 0), M(x, 0.16, z, 0, 0, 0, 0.8, 0.4, 1.7), WHITE);
    });
  }, ['paint']);
  let w = 0;
  return m => {
    w += m.dt * (2.6 + m.pace * 3 + m.boost * 5); // counted up a frame at a time, so a change of speed can't make it jump
    for (const { s, list } of chains)
      list.forEach((o, i) => {
        const loose = (0.05 + i * 0.022) * (1 - m.boost * 0.55);
        o.rotation.set(Math.sin(w - i * 0.8 + s) * loose - (i ? 0 : 0.06) - m.rise * 0.05, (i ? 0 : s * (0.26 - m.boost * 0.18)) + Math.sin(w * 0.7 - i * 0.7 + s * 1.4) * loose * 0.9 - m.steer * 0.07, 0);
      });
  };
};
const talons: Build = y => {
  y.piece(y.group, b => {
    for (const k of sides) {
      feather(b.gold, 1.0, 0.34, toward(V(k * 0.28, -0.2, 0.8), V(k * 0.05, -0.12, 1)), all(WHITE), 0, 0.12);
      for (let i = -1; i <= 1; i++) b.gold.add(new THREE.ConeGeometry(0.075, 0.68, 6).rotateX(Math.PI / 2), toward(V(k * 0.26 + i * 0.1, -0.3, 1.95), V(i * 0.3, -0.5, 1)), WHITE);
    }
  }, []);
};
/** All of it: a second pair of wings, made of light, and a sun behind the shoulders. */
const sun: Build = y => {
  const ring = y.hinge(0, 0.52, 0.35);
  y.piece(ring, b => {
    b.gold.add(new THREE.TorusGeometry(0.86, 0.035, 5, 36), M(), WHITE);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU,
        far = i % 3 ? 0.98 : 1.06;
      if (i % 3) b.glow.add(box(0.05, 0.13, 0.05), M(Math.cos(a) * far, Math.sin(a) * far, 0, 0, 0, a - Math.PI / 2), WHITE);
      else b.gold.add(new THREE.ConeGeometry(0.06, 0.34, 4), M(Math.cos(a) * far, Math.sin(a) * far, 0, 0, 0, a - Math.PI / 2), WHITE);
    }
  }, []);
  const wings = sides.map(k => {
    const g = y.hinge(k * 0.36, 0.42, -0.1),
      rays = Array.from({ length: 5 }, (_, i) => {
        const f = y.hinge(k * i * 0.07, i * 0.02, -i * 0.04, g);
        y.piece(f, b => {
          blade(b.film, [2.3, 2.75, 3.05, 3.1, 2.8][i], 0.22, 0.02, WHITE, M(0, 0, 0.35), 0.08, 0.72);
          feather(b.gold, 1.9, 0.16, M(0, 0.03, 0.1), all(WHITE), 0.02, 0.05);
        }, []);
        return f;
      });
    return { k, g, rays };
  });
  return (m: HullMotion) => {
    ring.rotation.z = m.t * 0.35 + m.boost * m.t * 0.4;
    ring.rotation.x = -0.1;
    const beat = Math.sin(m.t * 2.2);
    for (const { k, g, rays } of wings) {
      g.rotation.set(0, k * m.boost * -0.45, k * (0.46 + beat * 0.09 + m.steer * k * 0.12 - m.boost * 0.26));
      rays.forEach((f, i) => (f.rotation.y = k * (0.34 + i * 0.27) * lerp(1, 0.42, m.boost)));
    }
  };
};
export const SUNHAWK: Suit = {
  surface: 'plume',
  strike: [['head', crown]],
  boom: [
    ['arms', pauldron],
    ['fores', vambrace],
    ['hands', sunbeams],
  ],
  dive: [
    ['tail', streamers],
    ['core', talons],
  ],
  whole: [['core', sun]],
};
