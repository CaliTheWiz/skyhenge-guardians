/* SKYHENGE WARRIORS / needle.ts
   The Needle and its relic skin, the Rubythroat.
     Needle      a tiny skiff behind a gold needle longer than itself, on short wings swept forward that shiver
     Rubythroat  only a skin: a hummingbird, which hangs nose up when it hovers, with wings that sweep up and down so
                 fast they are drawn as a spread of ghosts
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { clamp, hash2, lerp } from './config';
import { M, box, loft } from './world';
import { Yard, blade, mottled, panel, sides } from './yard';
import { canopy, ringDrive } from './crafts';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';
import type { Chord } from './yard';

type Batches = Record<keyof HullMaterials, GeoBatch>;
type Shade = readonly (keyof HullMaterials)[];
const WHITE = 0xffffff,
  NONE: Shade = [],
  _Z = new THREE.Vector3(0, 0, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A place, with +z turned to point along `d`. */
const toward = (p: THREE.Vector3, d: THREE.Vector3) =>
  new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, d.clone().normalize())).setPosition(p);
/** A bar from `a` to `c`, `r0` thick at `a` and `r1` at `c`. */
const rod = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number, hex: number, n = 6) => {
  const d = c.clone().sub(a);
  to.add(new THREE.CylinderGeometry(r1, r0, d.length(), n).rotateX(Math.PI / 2), toward(a.clone().add(c).multiplyScalar(0.5), d), hex);
};

const TURQ = 0x18a4b6,
  DEEP = 0x124a70,
  PEARL = 0xf4eee3,
  RUBY = 0xc7284a;
/** The lowest and highest the wing goes, in radians above level. */
const GHOSTS = [-0.55, 1.05];

/** A shoulder with one wing that beats under it and the ghosts of where that wing has just been. */
function hummerWing(y: Yard, k: number, parent: THREE.Object3D, at: readonly [number, number, number], feather: (b: Batches) => void) {
  const SWEEP = 0.3,
    shoulder = y.hinge(k * at[0], at[1], at[2], parent),
    beat = y.hinge(0, 0, 0, shoulder);
  beat.rotation.order = 'YXZ';
  y.piece(shoulder, b => {
    const ry = k * (Math.PI / 2 - SWEEP);
    // streaks where the wing has just been, and the arc its tip draws
    for (let i = 0; i < 9; i++) {
      const g = lerp(GHOSTS[0], GHOSTS[1], i / 8);
      blade(b.film, 2.0 + hash2(i, 3) * 0.6, 0.15 + hash2(i, 7) * 0.12, 0.012, WHITE, M(0, 0, 0, -g, ry), 0, 0.6);
    }
    for (let i = 0; i < 14; i++) {
      const g = lerp(GHOSTS[0], GHOSTS[1], (i + 0.5) / 14);
      b.glow.add(box(0.025, 2.62 * ((GHOSTS[1] - GHOSTS[0]) / 14) * 0.7, 0.025), M(0, 0, 0, -g, ry).multiply(M(0, 0, 2.62)), WHITE);
    }
    b.gold.add(new THREE.OctahedronGeometry(0.14, 0), M(0, 0, 0), WHITE);
  }, NONE);
  y.piece(beat, feather, ['paint']);
  /** `g` is how far above level the wing is, in radians. */
  return { k, set: (g: number, back: number) => beat.rotation.set(-g, k * (Math.PI / 2 - SWEEP - back), 0) };
}
/** A tail of feathers that opens and shuts like a hand of cards. */
function fanTail(y: Yard, parent: THREE.Object3D, at: readonly [number, number, number], n: number, fill: (b: Batches, i: number, off: number) => void) {
  const fan = y.hinge(at[0], at[1], at[2], parent),
    mid = (n - 1) / 2,
    feathers = Array.from({ length: n }, (_, i) => {
      const g = y.hinge(0, -Math.abs(i - mid) * 0.02, 0, fan);
      y.piece(g, b => fill(b, i, Math.abs(i - mid)), ['paint']);
      return g;
    });
  return (spread: number, dip: number, yaw: number) => {
    fan.rotation.set(dip, yaw, 0);
    feathers.forEach((g, i) => (g.rotation.y = (i - mid) * spread));
  };
}

export function needleCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    SHOULDER = [0.66, 0.2, -0.3] as const;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -1.9, w: 0.08, h: 0.08, y: 0.12 },
        { z: -1.5, w: 0.3, h: 0.28, y: 0.12, p: 2.2 },
        { z: -0.6, w: 0.5, h: 0.46, y: 0.08, p: 2.3, drop: 0.9 },
        { z: 0.3, w: 0.46, h: 0.4, y: 0.06, p: 2.3 },
        { z: 1.2, w: 0.28, h: 0.24, y: 0.08 },
        { z: 1.9, w: 0.08, h: 0.08, y: 0.1 },
      ],
      16,
      mottled((i, a) => (a > 0.56 && a < 0.96 ? PEARL : i === 0 || i === 3 ? DEEP : TURQ)),
    );
    canopy(b.gem, b.gold, 0.44, -1.75, -0.45, 0.3, 0.3);
    // the needle: longer than the rest of the ship
    rod(b.gold, V(0, 0.11, -1.8), V(0, 0.06, -4.7), 0.085, 0.012, WHITE);
    rod(b.paint, V(0, 0.12, -1.7), V(0, 0.1, -2.5), 0.14, 0.085, DEEP);
    for (const z of [-1.85, -2.5]) b.gold.add(new THREE.TorusGeometry(z < -2 ? 0.09 : 0.14, 0.03, 4, 10), M(0, 0.11, z), WHITE);
    // a lens of ruby glass under the nose
    loft(
      b.gem,
      [
        { z: -1.65, w: 0.05, h: 0.04, y: -0.08 },
        { z: -1.25, w: 0.26, h: 0.17, y: -0.14 },
        { z: -0.6, w: 0.32, h: 0.2, y: -0.25 },
        { z: -0.1, w: 0.06, h: 0.05, y: -0.32 },
      ],
      8,
      c => c.setHex(WHITE),
    );
    b.gold.add(new THREE.TorusGeometry(0.5, 0.035, 4, 16), M(0, -0.2, -0.85, Math.PI / 2 - 0.16, 0, 0, 0.62, 1.6, 1), WHITE);
    b.gold.add(box(0.06, 0.06, 1.9), M(0, 0.5, 0.75, 0.1), WHITE);
    for (const k of sides) {
      b.glow.add(box(0.04, 0.04, 0.9), M(k * 0.4, 0.28, 0.6, 0, k * 0.14), WHITE);
      // a small swept tailplane, and two fins leaning out above it
      panel(b.paint, k, [0.1, 0.95, 1.95, 0.07, 0.1], [1.0, 1.75, 2.25, 0.02, 0.13], TURQ, PEARL);
      rod(b.gold, V(k * 0.1, 0.12, 0.95), V(k * 1.0, 0.15, 1.75), 0.035, 0.02, WHITE, 5);
      blade(b.paint, 1.15, 0.5, 0.06, DEEP, toward(V(k * 0.16, 0.2, 1.0), V(k * 0.5, 0.75, 0.7)), 0, 0.42);
      blade(b.gold, 1.2, 0.1, 0.06, WHITE, toward(V(k * 0.15, 0.2, 0.94), V(k * 0.5, 0.75, 0.7)), 0, 0.3);
    }
  });
  // a small drive at each shoulder, and the wing is hung on it
  const drives = sides.map(k => ringDrive(y, k, SHOULDER[0], SHOULDER[1], SHOULDER[2] + 0.35, 0.5, RUBY)),
    wings = sides.map(k => {
      const mount = y.hinge(k * SHOULDER[0], SHOULDER[1], SHOULDER[2]),
        g = y.hinge(0, 0, 0, mount),
        A: Chord = [0.2, -0.35, 0.6, 0.12, 0],
        B: Chord = [1.35, -1.15, -0.15, 0.07, 0],
        C: Chord = [2.4, -2.1, -1.55, 0.02, 0];
      // the wings sweep forward. They are made to shiver, and the air is drawn where they have just been
      y.piece(mount, b => {
        for (const up of [-0.2, 0.2]) {
          const far = V(k * C[0] * Math.cos(up), C[0] * Math.sin(up), (C[1] + C[2]) / 2 + 0.1),
            near = V(k * 0.5, 0, 0.05);
          blade(b.film, far.clone().sub(near).length(), 0.7, 0.012, WHITE, toward(near, far.clone().sub(near)), 0, 0.42);
        }
      }, NONE);
      y.piece(g, b => {
        panel(b.paint, k, A, B, TURQ, PEARL);
        panel(b.paint, k, B, C, DEEP, PEARL);
        rod(b.gold, V(k * A[0], 0.03, A[1]), V(k * B[0], 0.03, B[1]), 0.045, 0.035, WHITE, 5);
        rod(b.gold, V(k * B[0], 0.03, B[1]), V(k * C[0], 0.03, C[1]), 0.035, 0.015, WHITE, 5);
        b.glow.add(box(1.0, 0.04, 0.05), M(k * 0.95, 0.09, -0.3, 0, k * 0.62), WHITE);
        b.gem.add(new THREE.OctahedronGeometry(0.09, 0), M(k * C[0], 0.02, (C[1] + C[2]) / 2, 0, 0, 0, 1, 0.7, 2), WHITE);
      });
      return { k, g };
    });
  let w = 0;
  return y.done([0.0, 0.07, -4.6], m => {
    w += m.dt * (34 + m.pace * 12 + m.boost * 22);
    drives.forEach((d, i) => (d.rotation.z = (i ? 1 : -1) * m.t * (3 + m.boost * 8)));
    for (const s of wings) {
      const lean = m.steer * s.k;
      s.g.rotation.set(0, -s.k * m.boost * 0.3, s.k * (0.04 + Math.sin(w + s.k * 0.3) * 0.17 + lean * 0.12 - m.rise * 0.06));
    }
  });
}

export function needleRelic(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    core = y.hinge(0, 0, 0);
  y.piece(core, b => {
    loft(
      b.paint,
      [
        { z: -1.0, w: 0.26, h: 0.26, y: 0.2 },
        { z: -0.5, w: 0.5, h: 0.48, y: 0.12 },
        { z: 0.3, w: 0.48, h: 0.42, y: 0.04, drop: 0.9 },
        { z: 1.05, w: 0.27, h: 0.22, y: 0.0 },
        { z: 1.5, w: 0.1, h: 0.1, y: 0.0 },
      ],
      14,
      (c, i, j) => c.setHex(j > 7 && j < 13 ? PEARL : hash2(i * 2.3, j * 1.9) > 0.66 ? DEEP : TURQ).multiplyScalar(0.94 + hash2(i, j) * 0.12),
    );
    // the gorget: rows of small ruby scales down the throat, with light between them
    for (let r = 0; r < 4; r++)
      for (let q = -2; q <= 2; q++) {
        if (r === 3 && Math.abs(q) === 2) continue;
        const at = V(q * 0.12, 0.0 - r * 0.085 - Math.abs(q) * 0.03, -0.92 + r * 0.24 + Math.abs(q) * 0.05);
        blade(b.paint, 0.36, 0.22, 0.05, (r + q) % 2 ? RUBY : 0xe04a5e, toward(at, V(q * 0.22, -0.75, 1)), -0.04, 0.45);
        if ((r + q) % 2 === 0) b.glow.add(new THREE.OctahedronGeometry(0.03, 0), M(at.x, at.y - 0.09, at.z + 0.16), WHITE);
      }
    // back feathers lying over each other
    for (let i = 0; i < 4; i++) blade(b.paint, 0.8, 0.5, 0.06, i % 2 ? DEEP : TURQ, toward(V(0, 0.56 - i * 0.07, -0.55 + i * 0.36), V(0, 0.1, 1)), -0.05, 0.4);
    for (const k of sides) {
      for (let q = 0; q < 3; q++) blade(b.gold, 0.3, 0.05, 0.04, WHITE, toward(V(k * 0.14, -0.36, 0.75), V(k * (q - 1) * 0.3, -0.3, 1)), -0.08);
      y.vent(k, 0.12, -0.02, 1.4, 0.45, core);
    }
  }, ['paint']);
  const head = y.hinge(0, 0.34, -1.0, core);
  y.piece(head, b => {
    loft(
      b.paint,
      [
        { z: -0.66, w: 0.07, h: 0.07, y: -0.02 },
        { z: -0.5, w: 0.24, h: 0.22, y: 0.0 },
        { z: -0.15, w: 0.36, h: 0.34, y: 0.04 },
        { z: 0.25, w: 0.32, h: 0.3, y: 0.02 },
        { z: 0.5, w: 0.16, h: 0.16, y: -0.04 },
      ],
      12,
      (c, i, j) => c.setHex(j > 7 && j < 11 ? RUBY : i === 0 ? DEEP : TURQ).multiplyScalar(0.94 + hash2(i + 3, j) * 0.12),
    );
    // a beak as long as the bird, with the faintest droop
    rod(b.gold, V(0, -0.02, -0.58), V(0, -0.06, -2.0), 0.065, 0.035, WHITE);
    rod(b.gold, V(0, -0.06, -2.0), V(0, -0.16, -3.3), 0.035, 0.01, WHITE);
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.1, 1), M(k * 0.29, 0.1, -0.22), WHITE);
      b.gold.add(new THREE.TorusGeometry(0.11, 0.025, 4, 10), M(k * 0.31, 0.1, -0.22, 0, (k * Math.PI) / 2), WHITE);
      b.glow.add(new THREE.OctahedronGeometry(0.035, 0), M(k * 0.3, 0.2, -0.05, 0, 0, 0, 1, 0.6, 2.4), WHITE);
    }
  }, ['paint', 'gold']);
  const wings = sides.map(k =>
    hummerWing(y, k, core, [0.44, 0.32, -0.45], b => {
      // a short arm, then long feathers that fan back from it
      blade(b.paint, 1.0, 0.5, 0.09, DEEP, M(), 0, 0.5);
      for (let i = 0; i < 5; i++)
        blade(b.paint, 2.5 - i * 0.32, 0.36, 0.045, i % 2 ? DEEP : TURQ, M(-k * i * 0.07, -0.012 * i, 0.12, 0, -k * (0.03 + i * 0.12)), 0.08, 0.5);
      blade(b.gold, 1.3, 0.1, 0.06, WHITE, M(k * 0.1, 0.04, 0), 0.02, 0.25);
    }),
  );
  const tail = fanTail(y, core, [0, 0.02, 1.25], 7, (b, i, off) => {
    const L = 1.25 + off * 0.2; // forked: the outer feathers are the long ones
    blade(b.paint, L, 0.34, 0.045, i % 2 ? DEEP : TURQ, M(), 0, 0.62);
    blade(b.paint, 0.42, 0.28, 0.04, PEARL, M(0, 0.012, L - 0.36), 0, 0.5);
  });
  let w = 0;
  return y.done([0.0, 0.2, -4.2], m => {
    w += m.dt * (34 + m.pace * 12 + m.boost * 22);
    const pace = clamp(m.pace + m.boost, 0, 1),
      tip = 0.42 * (1 - pace) + m.rise * 0.14;
    core.rotation.x = tip;
    core.rotation.z = m.steer * -0.12;
    head.rotation.set(-tip * 0.85 + Math.sin(m.t * 0.9) * 0.02, m.steer * -0.3 - m.turn * 0.05, 0); // the head stays level, as a bird's does
    for (const g of wings) g.set(0.25 + Math.sin(w + g.k * 0.2) * 0.72, pace * 0.3);
    tail(0.2 - pace * 0.09 + Math.abs(m.steer) * 0.07 + m.drift * 0.07, 0.12 + (1 - pace) * 0.25 - m.rise * 0.2, m.steer * 0.3);
  });
}
