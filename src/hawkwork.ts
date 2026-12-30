/* SKYHENGE GUARDIANS / hawkwork.ts
   What the Arrow wears as it is upgraded (fittings.ts). The craft is turned bit by bit into a hawk built as a machine: metal feathers
   on hinges, a helm with a beak, talons that fold away. The Redtail, which is a hawk already, is crowned instead: gold armour,
   feathers of light, and a tail that streams out behind it.
     strike  the head
     boom    the wings
     dive    the tail and the talons
     whole   light, once all three are there
   Both are judged from behind, where they are flown from, and nothing here rises into the crosshair. */
import * as THREE from 'three';
import { TAU, lerp } from './config';
import { all, feather, toward } from './redtail';
import { M, box, cyl, loft } from './world';
import { blade, sides, wear } from './yard';
import type { Build, Suit } from './fittings';
import type { GeoBatch } from './world';
import type { HullMaterials, HullMotion } from './types';

const WHITE = 0xffffff,
  IVORY = 0xf4e6cb,
  CORAL = 0xe0603f,
  TEAL = 0x1f6f78,
  STEEL = 0x3b464e, // what shows between the plates
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Batches = Record<keyof HullMaterials, GeoBatch>;
const SOLID = ['paint', 'gold'] as const;

/* ---------- the machine ---------- */
/** A metal feather from the origin back along +z: a flat plate with a square root and a cut tip, a gold spine that stands proud of
    it, a socket it turns in, and a line of light beside the spine. */
function plate(b: Batches, L: number, W: number, hex: number, tip: number, lit = true) {
  feather(b.paint, L, W, M(0, 0, 0.1), [hex, hex, hex, hex, tip, tip, tip], 0.05, 0.05);
  b.gold.add(box(0.05, 0.06, L * 0.74), M(0, 0.045, L * 0.4), WHITE);
  wear(b.paint, 'forge', () => b.paint.add(cyl(0.1, 0.1, 0.16, 6), M(0, 0, 0.05), STEEL));
  if (lit) for (const k of sides) b.glow.add(box(0.022, 0.02, L * 0.34), M(k * W * 0.17, 0.045, L * 0.36, 0, k * 0.06), WHITE);
}
/** A rod sliding in a sleeve, from one place to another. */
function piston(b: Batches, a: THREE.Vector3, c: THREE.Vector3, r: number) {
  const d = c.clone().sub(a),
    L = d.length();
  wear(b.paint, 'forge', () => b.paint.add(new THREE.CylinderGeometry(r, r, L * 0.55, 7).rotateX(Math.PI / 2), toward(a.clone().addScaledVector(d, 0.28), d), STEEL));
  b.gold.add(new THREE.CylinderGeometry(r * 0.5, r * 0.5, L, 6).rotateX(Math.PI / 2), toward(a.clone().addScaledVector(d, 0.5), d), WHITE);
}

/** The helm: a hawk's head in plates over the nose, that looks where the ship is turning. */
const helm: Build = (y, _k, way) => {
  const head = y.hinge(0, 0.1, -2.75),
    crest = y.hinge(0, 0.36, -0.5, head);
  head.scale.setScalar(1.22);
  y.piece(head, b => {
    // skull, with a steel jaw under it
    loft(
      b.paint,
      [
        { z: -1.9, w: 0.2, h: 0.2, y: 0.06 },
        { z: -1.6, w: 0.42, h: 0.34, y: 0.08, p: 2.6 },
        { z: -1.05, w: 0.56, h: 0.45, y: 0.12, p: 2.8 },
        { z: -0.4, w: 0.6, h: 0.46, y: 0.1, p: 2.8 },
        { z: 0.15, w: 0.5, h: 0.36, y: 0.06, p: 2.6 },
      ],
      14,
      (c, i, j) => c.setHex(j > 7 && j < 13 ? STEEL : i === 1 ? CORAL : IVORY),
    );
    // the beak, thick at the root and turned straight down at the end
    loft(
      b.gold,
      [
        { z: -2.42, w: 0.04, h: 0.08, y: -0.2 },
        { z: -2.34, w: 0.1, h: 0.17, y: -0.07 },
        { z: -2.14, w: 0.17, h: 0.21, y: 0.03 },
        { z: -1.8, w: 0.27, h: 0.25, y: 0.08 },
      ],
      8,
      c => c.setHex(WHITE),
    );
    b.gold.add(new THREE.ConeGeometry(0.09, 0.4, 5), M(0, -0.32, -2.34, Math.PI + 0.14), WHITE);
    for (const k of sides) {
      // the eye, a slit of light in a dark socket
      wear(b.paint, 'forge', () => blade(b.paint, 0.78, 0.3, 0.12, STEEL, M(k * 0.44, 0.19, -1.72, 0, k * 0.2, k * 1.35), 0, 0.42));
      b.glow.add(new THREE.OctahedronGeometry(0.11, 0), M(k * 0.55, 0.2, -1.42, 0, k * 0.2, 0, 0.5, 0.62, 1.9), WHITE);
      // where the beak opens
      wear(b.paint, 'forge', () => b.paint.add(box(0.03, 0.035, 0.62), M(k * 0.225, -0.02, -2.02, -0.14, k * 0.2, 0), STEEL));
      // brow and cheek
      blade(b.gold, 1.55, 0.3, 0.13, WHITE, M(k * 0.3, 0.3, -1.95, -0.12, k * 0.2, k * -0.45), 0.05, 0.4);
      blade(b.gold, 1.0, 0.18, 0.1, WHITE, M(k * 0.4, 0.4, -1.5, -0.2, k * 0.24, k * -0.45), 0.05, 0.4);
      blade(b.paint, 1.35, 0.42, 0.09, TEAL, M(k * 0.5, 0.0, -1.35, 0, k * 0.16, k * 1.25));
      blade(b.gold, 1.0, 0.15, 0.07, WHITE, M(k * 0.55, -0.12, -1.2, 0, k * 0.2, k * 1.25));
      // the collar: plates that overlap round the neck and stand off it
      for (let i = 0; i < 4; i++) {
        const a = -0.45 + i * 0.52;
        blade(b.paint, 1.05, 0.46, 0.06, i % 2 ? CORAL : IVORY, M(k * Math.cos(a) * 0.52, 0.06 + Math.sin(a) * 0.4, -0.3, Math.sin(a) * -0.2, k * Math.cos(a) * 0.24, k * (Math.PI / 2 - a) * -1));
      }
      if (way === 'loaded')
        // what the dive builds up is held here: three glowing cells down each side of the neck
        for (let i = 0; i < 3; i++) {
          b.gem.add(new THREE.OctahedronGeometry(0.16, 0), M(k * 0.7, 0.12, 0.2 + i * 0.42, 0, 0, 0, 0.7, 0.9, 1.3), WHITE);
          b.gold.add(new THREE.TorusGeometry(0.17, 0.035, 5, 10), M(k * 0.68, 0.12, 0.2 + i * 0.42, 0, Math.PI / 2), WHITE);
        }
    }
  }, SOLID);
  y.piece(crest, b => {
    // swept straight back, so that from behind it is a fan and not a wall
    for (let i = -2; i <= 2; i++) {
      const off = Math.abs(i),
        L = (way === 'great' ? [2.1, 1.6, 1.15] : [1.6, 1.45, 1.15])[off];
      blade(b.paint, L, 0.26, 0.07, off % 2 ? CORAL : IVORY, toward(V(i * 0.11, 0.05 - off * 0.06, -0.55), V(i * 0.15, 0.42 - off * 0.1, 1)));
      blade(b.gold, L * 0.72, 0.07, 0.1, WHITE, toward(V(i * 0.11, 0.09 - off * 0.06, -0.55), V(i * 0.15, 0.45 - off * 0.1, 1)));
    }
  }, SOLID);
  return m => {
    head.rotation.set(m.rise * 0.08, -m.steer * 0.16, -m.steer * 0.1);
    crest.rotation.x = m.boost * 0.24 - Math.max(0, m.push) * 0.06; // laid flat in a dive
  };
};

/** Pinions: metal feathers along the whole wing, and a hand of long ones at its end that shuts in a dive. */
const pinions: Build = (y, k, way) => {
  const wake = way === 'wake',
    hand = y.hinge(k * 2.55, 0.12, 0.35),
    long = Array.from({ length: 6 }, (_, i) => {
      const g = y.hinge(k * i * 0.13, 0.05 - i * 0.012, i * 0.13, hand);
      y.piece(g, b => plate(b, (wake ? [2.3, 2.6, 2.85, 2.95, 2.8, 2.4] : [2.1, 2.3, 2.45, 2.5, 2.4, 2.1])[i], 0.46, i % 2 ? IVORY : 0xe7d3ae, i > 3 ? CORAL : TEAL, i % 2 === 0), ['paint']);
      return g;
    }),
    short = Array.from({ length: 5 }, (_, i) => {
      const g = y.hinge(k * (0.5 + i * 0.44), 0.09 + i * 0.01, 0.55 + i * 0.12);
      y.piece(g, b => plate(b, 1.75 + i * 0.07, 0.5, i % 2 ? IVORY : 0xe7d3ae, TEAL, i % 2 === 1), ['paint']);
      return g;
    });
  y.piece(y.group, b => {
    // coverts: two rows of coral scales that hide the hinges
    for (let i = 0; i < 6; i++) blade(b.paint, 1.0, 0.5, 0.06, CORAL, M(k * (0.42 + i * 0.42), 0.17 + i * 0.006, -0.2 + i * 0.2, -0.04, k * 0.1));
    for (let i = 0; i < 5; i++) blade(b.paint, 0.7, 0.42, 0.05, IVORY, M(k * (0.6 + i * 0.42), 0.21, -0.36 + i * 0.2, -0.04, k * 0.1));
    // the shoulder: three plates over one another, and the ram that drives the wing
    for (let i = 0; i < 3; i++) blade(b.paint, 1.7 - i * 0.3, 0.86 - i * 0.18, 0.13, i === 1 ? TEAL : IVORY, M(k * (0.16 + i * 0.05), 0.24 + i * 0.08, -1.0 + i * 0.1, -0.03, k * 0.14, k * -0.16));
    b.gold.add(new THREE.TorusGeometry(0.24, 0.06, 6, 14), M(k * 0.24, 0.46, -0.35, Math.PI / 2), WHITE);
    b.gem.add(new THREE.OctahedronGeometry(0.18, 0), M(k * 0.24, 0.48, -0.35, 0, 0, 0, 1, 0.7, 1), WHITE);
    piston(b, V(k * 0.35, 0.3, 0.25), V(k * 1.75, 0.24, 0.35), 0.075);
    // the wrist
    wear(b.paint, 'forge', () => b.paint.add(cyl(0.2, 0.2, 0.26, 9), M(k * 2.6, 0.12, 0.42), STEEL));
    b.gold.add(new THREE.TorusGeometry(0.2, 0.05, 5, 12), M(k * 2.6, 0.27, 0.42, Math.PI / 2), WHITE);
    if (!wake)
      // the drum the ring comes from
      for (let i = 0; i < 5; i++) b.glow.add(box(0.06, 0.05, 0.2), M(k * 2.6 + Math.cos((i / 5) * TAU) * 0.3, 0.28, 0.42 + Math.sin((i / 5) * TAU) * 0.3, 0, -(i / 5) * TAU), WHITE);
  }, SOLID);
  return m => {
    const open = lerp(1, 0.16, m.boost) + Math.abs(m.steer) * 0.08 + m.drift * 0.1;
    hand.rotation.set(0, k * m.boost * -0.1, k * (0.1 + m.steer * k * 0.1 + Math.sin(m.t * 1.7 - 0.5) * 0.02));
    long.forEach((g, i) => (g.rotation.y = k * (0.14 + (i / 5) * 1.12) * open + Math.sin(m.t * 2.3 + i) * 0.01));
    short.forEach((g, i) => g.rotation.set(-0.03 - Math.max(0, -m.push) * 0.3, k * (0.04 + i * 0.035) * open, 0)); // they rise to brake
  };
};

/** The tail fan between the drives, and the talons under them. */
const fan: Build = (y, _k, way) => {
  const N = 7,
    root = y.hinge(0, 0.12, 2.25),
    vanes = Array.from({ length: N }, (_, i) => {
      const off = Math.abs(i - 3),
        g = y.hinge((i - 3) * 0.07, 0.03 - off * 0.02, 0, root);
      y.piece(g, b => plate(b, (way === 'through' ? 1.95 : 2.25) + off * 0.12, 0.5, off % 2 ? CORAL : IVORY, off > 2 ? IVORY : off % 2 ? TEAL : CORAL, off % 2 === 0), ['paint']);
      return g;
    }),
    feet = sides.map(k => {
      const g = y.hinge(k * 0.4, -0.3, 0.3);
      y.piece(g, b => {
        wear(b.paint, 'forge', () => b.paint.add(cyl(0.1, 0.13, 0.7, 7), M(0, -0.3, 0), STEEL));
        blade(b.paint, 0.75, 0.32, 0.1, IVORY, M(0, 0.0, -0.13, Math.PI / 2));
        for (const x of [-1, 0, 1]) b.gold.add(new THREE.ConeGeometry(0.075, 0.62, 6).rotateX(-Math.PI / 2), toward(V(x * 0.12, -0.72, x ? -0.22 : -0.28), V(-x * 0.3, 0.45, 1)), WHITE);
        b.gold.add(new THREE.ConeGeometry(0.07, 0.5, 6).rotateX(Math.PI / 2), toward(V(0, -0.72, 0.24), V(0, -0.45, 1)), WHITE);
      }, ['paint']);
      return g;
    });
  y.piece(root, b => {
    wear(b.paint, 'forge', () => b.paint.add(cyl(0.3, 0.3, 0.2, 10), M(0, 0, 0.02), STEEL));
    b.gold.add(new THREE.TorusGeometry(0.3, 0.05, 5, 14), M(0, 0.12, 0.02, Math.PI / 2), WHITE);
    for (let i = -1; i <= 1; i++) blade(b.paint, 0.9, 0.44, 0.08, i ? TEAL : IVORY, M(i * 0.2, 0.12, -0.2, -0.05, i * 0.3));
  }, SOLID);
  return m => {
    const spread = 0.23 + Math.abs(m.steer) * 0.05 + Math.max(0, -m.push) * 0.08 - m.boost * 0.15;
    root.rotation.set(0.1 + m.rise * 0.14 - Math.max(0, -m.push) * 0.25, m.steer * 0.16, m.steer * -0.3);
    vanes.forEach((g, i) => (g.rotation.y = (i - 3) * spread));
    for (const g of feet) g.rotation.x = -0.75 - m.boost * 0.62 - m.pace * 0.1 + Math.sin(m.t * 1.3) * 0.02; // drawn up behind, and shut away in a dive
  };
};

/** Awake: a row of lit bones down the back, and feathers of light past the ends of the metal ones. */
const spine: Build = y => {
  const bones = Array.from({ length: 5 }, (_, i) => {
    const g = y.hinge(0, 0.62 - i * 0.05, -0.1 + i * 0.5);
    y.piece(g, b => {
      for (const k of sides) {
        blade(b.gold, 0.62, 0.24, 0.12, WHITE, M(k * 0.2, 0, 0, 0.12, k * 0.75, k * -0.5));
        b.glow.add(box(0.05, 0.06, 0.32), M(k * 0.3, -0.02, 0.06, 0, k * 0.3), WHITE);
      }
      b.gem.add(new THREE.OctahedronGeometry(0.15, 0), M(0, 0.02, 0.06, 0, 0, 0, 0.8, 0.8, 1.5), WHITE);
    }, []);
    return g;
  });
  return m => bones.forEach((g, i) => g.scale.setScalar(1 + Math.max(0, Math.sin(m.t * 4 - i * 0.9)) * 0.1 * (1 + m.boost)));
};
const auroral: Build = (y, k) => {
  const hand = y.hinge(k * 2.75, 0.14, 0.6),
    rays = Array.from({ length: 5 }, (_, i) => {
      const g = y.hinge(k * i * 0.13, 0.02, i * 0.1, hand);
      y.piece(g, b => {
        blade(b.film, [2.9, 3.3, 3.5, 3.4, 3.0][i], 0.2, 0.02, WHITE, M(0, 0, 0.3), 0.06, 0.72);
        b.gold.add(box(0.04, 0.04, 2.2), M(0, 0.03, 1.4), WHITE);
      }, []);
      return g;
    });
  return m => {
    const open = lerp(1, 0.14, m.boost);
    rays.forEach((g, i) => (g.rotation.y = k * (0.26 + (i / 4) * 0.98) * open + Math.sin(m.t * 2.6 + i * 0.7) * 0.02));
  };
};
export const HAWK: Suit = {
  surface: 'swift',
  strike: [['head', helm]],
  boom: [['wings', pinions]],
  dive: [['tail', fan]],
  whole: [
    ['core', spine],
    ['wings', auroral],
  ],
};

/* ---------- the crowned hawk ---------- */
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
