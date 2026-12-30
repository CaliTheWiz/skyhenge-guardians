/* SKYHENGE GUARDIANS / crafts.ts
   Three of the skiffs as they leave the yard: lacquered hulls, gold seams, a sealed canopy of aether glass, and ring drives cut
   from rune stone where another ship would have engines.
     Arrow   a sloop with sabre wings that sweep back
     Shadow  a dark delta with wingtips that float free
     Halo    a long hull through a turning stone ring
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { TAU } from './config';
import { carved } from './runes';
import { HULLS } from './carvings';
import { M, box, cyl, loft } from './world';
import { Yard, blade, mottled, panel, sides, wear } from './yard';
import { hammerCraft } from './hammer';
import { needleCraft } from './needle';
import { shardCraft } from './shard';
import { sparkCraft } from './spark';
import type { GeoBatch } from './world';
import type { ChassisId, Hull, HullMaterials } from './types';

const STONE = 0xe4d8ca,
  STONE2 = 0xcfc0b0;

/** A sealed teardrop of aether glass, framed in gold. */
export function canopy(gem: GeoBatch, gold: GeoBatch, y: number, z0: number, z1: number, w: number, h: number) {
  const L = z1 - z0,
    at = (q: number) => z0 + L * q;
  loft(
    gem,
    [
      { z: at(0), w: w * 0.1, h: h * 0.08, y },
      { z: at(0.26), w: w * 0.8, h: h * 0.74, y },
      { z: at(0.5), w, h, y },
      { z: at(0.78), w: w * 0.66, h: h * 0.7, y },
      { z: at(1), w: w * 0.1, h: h * 0.12, y },
    ],
    10,
    c => c.setHex(0xffffff),
  );
  // two hoops and a spine
  for (const [q, s] of [
    [0.3, 0.88],
    [0.64, 0.92],
  ])
    gold.add(new THREE.TorusGeometry(1, 0.045, 5, 14, Math.PI), M(0, y, at(q), 0, 0, 0, w * s * 1.06, h * s * 1.07, 1), 0xffffff);
  gold.add(
    new THREE.TorusGeometry(1, 0.03, 4, 18),
    M(0, y + 0.02, (z0 + z1) / 2, Math.PI / 2, 0, 0, w * 1.02, L * 0.5, 1),
    0xffffff,
  );
}
/** A drive: rune stones turning round a gold throat, with aether running out of the middle. */
export function ringDrive(y: Yard, k: number, x: number, h: number, z: number, size: number, accent: number, parent: THREE.Object3D = y.group) {
  const spin = y.hinge(k * x, h, z, parent);
  spin.scale.setScalar(size);
  y.piece(spin, b => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      wear(b.paint, 'stone', () => b.paint.add(box(0.2, 0.44, 0.62), M(Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0, 0, 0, a), i % 3 ? STONE : accent, { jitter: 0.05 }));
      // on the outside of it, with its head to the bow
      carved(b.glow, HULLS.drive[5 - i], M(Math.cos(a) * 0.67, Math.sin(a) * 0.67, 0, 0, 0, a).multiply(M(0, 0, 0, 0, Math.PI / 2, Math.PI / 2, 0.17, 0.17, 1)), 0xffffff, 0.03);
    }
  });
  y.piece(parent, b => {
    b.gold.add(new THREE.TorusGeometry(0.4 * size, 0.06 * size, 5, 16), M(k * x, h, z + 0.3 * size), 0xffffff);
    b.gold.add(new THREE.TorusGeometry(0.42 * size, 0.045 * size, 5, 16), M(k * x, h, z - 0.32 * size), 0xffffff);
    b.gem.add(new THREE.OctahedronGeometry(0.3 * size, 0), M(k * x, h, z - 0.1 * size, 0, 0, 0, 0.8, 0.8, 2), 0xffffff);
  });
  y.vent(k, x, h, z + 0.3 * size, size);
  return spin;
}

/* ---------- Arrow ---------- */
function arrowCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'swift'),
    IVORY = 0xf4e6cb,
    RED = 0xc9281f,
    SLATE = 0x3a3444;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -4.9, w: 0.04, h: 0.04, y: 0.02 },
        { z: -3.9, w: 0.24, h: 0.17, y: 0.04, p: 2.4 },
        { z: -2.5, w: 0.5, h: 0.34, y: 0.07, p: 2.5, drop: 0.8 },
        { z: -1.0, w: 0.68, h: 0.46, y: 0.08, p: 2.6, drop: 0.8 },
        { z: 0.7, w: 0.64, h: 0.44, y: 0.09, p: 2.6, drop: 0.8 },
        { z: 2.0, w: 0.36, h: 0.3, y: 0.14 },
        { z: 2.7, w: 0.08, h: 0.12, y: 0.18 },
      ],
      16,
      mottled((i, a) => (a > 0.55 && a < 0.97 ? SLATE : a > 0.22 && a < 0.28 && i > 0 ? RED : IVORY)),
    );
    canopy(b.gem, b.gold, 0.4, -2.3, 0.1, 0.34, 0.34);
    for (const k of sides) {
      b.gold.add(box(0.05, 0.05, 5.0), M(k * 0.6, 0.14, -0.9, 0, k * 0.07, 0), 0xffffff);
      b.glow.add(box(0.04, 0.05, 1.9), M(k * 0.55, 0.32, 0.6, 0, k * -0.05, 0), 0xffffff);
      blade(b.gold, 1.15, 0.36, 0.06, 0xffffff, M(k * 0.3, 0.04, -3.1, 0, k * 1.05, 0)); // canards
      b.gold.add(cyl(0.06, 0.06, 0.9, 5), M(k * 0.84, 0.0, 1.62, 0, 0, Math.PI / 2), 0xffffff);
    }
    b.paint.add(box(0.16, 0.2, 1.0), M(0, 0.48, 0.9, 0.06), RED);
  });
  // a raked dorsal sail on a gold mast, which comes off with the drives for a greater engine (arrowworks.ts)
  const sail = y.hinge();
  y.piece(sail, b => {
    blade(b.film, 2.3, 1.05, 0.03, 0xffffff, M(0, 0.5, 0.75, -0.52, 0, Math.PI / 2), 0, 0.55);
    blade(b.gold, 2.7, 0.12, 0.08, 0xffffff, M(0, 0.42, 0.55, -0.72), 0, 0.2);
  });
  const stern = y.hinge(),
    drives = sides.map(k => ringDrive(y, k, 1.18, 0.0, 1.62, 0.8, RED, stern)),
    wings = sides.map(k => {
      const g = y.hinge(k * 0.52, 0.1, -0.5);
      y.piece(g, b => {
        panel(b.paint, k, [0, -0.9, 1.2, 0.17, 0], [1.35, -0.45, 0.95, 0.11, 0.05], IVORY, SLATE);
        panel(b.paint, k, [1.35, -0.45, 0.95, 0.11, 0.05], [2.75, 0.75, 1.55, 0.06, 0.12], IVORY, SLATE);
        panel(b.paint, k, [2.75, 0.75, 1.55, 0.06, 0.12], [3.3, 1.55, 2.05, 0.037, 0.17], IVORY, SLATE);
        panel(b.paint, k, [3.3, 1.55, 2.05, 0.037, 0.17], [3.85, 2.35, 2.55, 0.015, 0.22], RED, SLATE);
        for (let i = 0; i < 4; i++)
          blade(
            b.film,
            1.45 - i * 0.16,
            0.7,
            0.02,
            0xffffff,
            M(k * (0.72 + i * 0.58), 0.02 + i * 0.022, 0.3 + i * 0.3, 0, k * 0.16),
            0.02,
            0.4,
          ); // slotted flaps of aether
        // gold leading edge in three stretches, a rune line across
        const edge = (x0: number, z0: number, h0: number, x1: number, z1: number, h1: number) =>
          b.gold.add(
            box(Math.hypot(x1 - x0, z1 - z0), 0.07, 0.07),
            M((k * (x0 + x1)) / 2, (h0 + h1) / 2, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), k * (x1 - x0)), 0),
            0xffffff,
          );
        edge(0, -0.9, 0, 1.35, -0.45, 0.05);
        edge(1.35, -0.45, 0.05, 2.75, 0.75, 0.12);
        edge(2.75, 0.75, 0.12, 3.85, 2.35, 0.22);
        for (let i = 0; i < 3; i++)
          b.glow.add(
            box(0.06, 0.04, 0.6 - i * 0.12),
            M(k * (0.95 + i * 0.45), 0.17 - i * 0.02, 0.28 + i * 0.26, 0, k * 0.3),
            0xffffff,
          );
      });
      return { k, g };
    });
  const hull = y.done([0.44, -0.04, -3.6], m => {
    drives.forEach((d, i) => (d.rotation.z = (i ? 1 : -1) * m.t * (1.4 + m.boost * 5)));
    for (const w of wings) {
      const lean = m.steer * w.k;
      w.g.rotation.y = w.k * (0.1 - m.boost * 0.42 + m.drift * 0.12); // sweeps back into a dart
      w.g.rotation.z = w.k * (0.07 + lean * 0.1 - m.rise * 0.05 + Math.sin(m.t * 1.7) * 0.012);
    }
  });
  return { ...hull, joints: { wings: wings.map(w => w.g), sail, drives: stern } };
}

/* ---------- Shadow ---------- */
function shadowCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'dusk'),
    NIGHT = 0x453b70,
    DEEP = 0x29224c,
    PALE = 0x9c8bd0;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -4.5, w: 0.05, h: 0.03, y: 0.02, p: 2 },
        { z: -3.2, w: 0.36, h: 0.18, y: 0.04, p: 2 },
        { z: -1.4, w: 0.74, h: 0.36, y: 0.07, p: 2, drop: 0.7 },
        { z: 0.4, w: 0.82, h: 0.38, y: 0.08, p: 2, drop: 0.7 },
        { z: 1.9, w: 0.5, h: 0.24, y: 0.08, p: 2.2 },
      ],
      16,
      mottled((i, a) => (a > 0.55 && a < 0.97 ? PALE : i % 2 ? NIGHT : DEEP)),
    );
    canopy(b.gem, b.gold, 0.3, -2.7, 0.0, 0.32, 0.24);
    for (const k of sides) {
      b.gold.add(new THREE.TorusGeometry(0.3, 0.05, 5, 12), M(k * 0.66, 0.06, 1.72, 0, 0, 0, 1.25, 0.72, 1), 0xffffff);
      y.vent(k, 0.66, 0.06, 1.72, 0.78);
      blade(b.paint, 1.9, 0.5, 0.09, NIGHT, M(k * 0.34, 0.16, 1.3, -0.42, k * 0.34, k * -0.7), 0.1);
      blade(b.gold, 1.0, 0.16, 0.06, 0xffffff, M(k * 0.36, 0.24, 1.45, -0.42, k * 0.34, k * -0.7));
    }
  });
  // the wings are apart from the body, since an upgrade takes their place
  const sail = y.hinge();
  y.piece(sail, b => {
    for (const k of sides) {
      panel(b.paint, k, [0.3, -3.0, 1.5, 0.2, 0.02], [1.5, -0.95, 1.75, 0.13, 0.0], NIGHT, PALE);
      panel(b.paint, k, [1.5, -0.95, 1.75, 0.13, 0.0], [2.75, 0.95, 1.95, 0.05, -0.08], DEEP, PALE);
      const edge = (x0: number, z0: number, x1: number, z1: number, h: number, to: GeoBatch, r: number) =>
        to.add(
          box(Math.hypot(x1 - x0, z1 - z0), r, r),
          M((k * (x0 + x1)) / 2, h, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), k * (x1 - x0)), 0),
          0xffffff,
        );
      edge(0.3, -3.0, 1.5, -0.95, 0.03, b.glow, 0.06);
      edge(1.5, -0.95, 2.75, 0.95, -0.03, b.glow, 0.06);
      edge(0.3, 1.5, 1.5, 1.75, 0.02, b.gold, 0.07);
      edge(1.5, 1.75, 2.75, 1.95, -0.03, b.gold, 0.07);
      // gold inlay, vents set flat into the back, forked tail
      edge(0.75, -1.5, 1.85, 1.0, 0.14, b.gold, 0.05);
      for (let i = 0; i < 3; i++)
        b.glow.add(box(0.36, 0.04, 0.06), M(k * (1.05 + i * 0.2), 0.16 - i * 0.02, -0.05 + i * 0.4, 0, k * 0.4), 0xffffff);
    }
  });
  // the wingtips have come loose and keep station on their own
  const tips = sides.map(k => {
    const g = y.hinge(k * 3.05, -0.08, 1.3);
    y.piece(g, b => {
      panel(b.paint, k, [0, -0.35, 0.95, 0.07, 0], [1.15, 1.3, 1.75, 0.015, -0.05], NIGHT, PALE);
      b.glow.add(box(0.05, 0.1, 1.15), M(k * -0.03, 0, 0.3), 0xffffff);
      b.gem.add(new THREE.OctahedronGeometry(0.13, 0), M(k * 0.32, 0.1, 0.55, 0, 0, 0, 1, 0.7, 1.8), 0xffffff);
    });
    return { k, g };
  });
  const whole = y.done([0.3, -0.06, -4.0], m => {
    for (const s of tips) {
      const lean = m.steer * s.k;
      s.g.position.set(
        s.k * (3.05 + m.boost * -0.18 + m.drift * 0.3),
        -0.08 + Math.sin(m.t * 1.6 + s.k) * 0.09 - lean * 0.22 - m.rise * 0.16,
        1.3 + m.pace * 0.14 + m.boost * 0.42,
      );
      s.g.rotation.set(m.rise * 0.2, 0, s.k * (0.1 + lean * -0.2 + m.drift * 0.4));
    }
  });
  return { ...whole, joints: { core: y.group, sail, wings: tips.map(t => t.g) } };
}

/* ---------- Halo ---------- */
function haloCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'orbit'),
    PEARL = 0xf0ebe4,
    NAVY = 0x2f3d78;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -4.6, w: 0.05, h: 0.05, y: 0.1 },
        { z: -3.7, w: 0.27, h: 0.24, y: 0.1 },
        { z: -2.3, w: 0.52, h: 0.48, y: 0.1 },
        { z: -0.7, w: 0.6, h: 0.56, y: 0.1 },
        { z: 0.9, w: 0.46, h: 0.44, y: 0.1 },
        { z: 2.4, w: 0.26, h: 0.26, y: 0.1 },
        { z: 3.0, w: 0.06, h: 0.06, y: 0.1 },
      ],
      16,
      mottled((i, a) => (i === 0 || i === 4 ? NAVY : a > 0.58 && a < 0.94 ? NAVY : PEARL)),
    );
    canopy(b.gem, b.gold, 0.42, -2.7, -0.7, 0.36, 0.36);
    for (const z of [-3.1, -0.45, 1.35])
      b.gold.add(new THREE.TorusGeometry(z === -3.1 ? 0.41 : z > 0 ? 0.42 : 0.62, 0.05, 5, 18), M(0, 0.1, z), 0xffffff);
    // spokes hold the ring's gold race, and the stones ride on that
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * TAU) / 3;
      blade(
        b.gold,
        2.05,
        0.4,
        0.07,
        0xffffff,
        M(Math.cos(a) * 0.3, 0.1 + Math.sin(a) * 0.3, 0.55).multiply(
          new THREE.Matrix4().makeRotationFromQuaternion(
            new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.cos(a), Math.sin(a), 0)),
          ),
        ),
        0,
        0.2,
      );
    }
    b.gold.add(new THREE.TorusGeometry(2.28, 0.06, 5, 52), M(0, 0.1, 0.55), 0xffffff);
    for (const k of sides) {
      blade(b.paint, 1.7, 0.5, 0.07, NAVY, M(k * 0.36, 0.06, 1.5, 0, k * 0.5, 0)); // tail planes
      b.glow.add(box(0.05, 0.05, 1.5), M(k * 0.55, 0.2, -1.4, 0, k * -0.02), 0xffffff);
      b.gold.add(new THREE.TorusGeometry(0.24, 0.05, 5, 12), M(k * 0.62, 0.0, 1.5), 0xffffff);
      b.gold.add(cyl(0.05, 0.05, 0.4, 5), M(k * 0.46, 0.02, 1.42, 0, 0, Math.PI / 2), 0xffffff);
      y.vent(k, 0.62, 0.0, 1.5, 0.74);
    }
  });
  const ring = y.hinge(0, 0.1, 0.55);
  y.piece(ring, b => {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU,
        big = i % 5 === 0,
        at = (r: number, z: number) => M(Math.cos(a) * r, Math.sin(a) * r, z, 0, 0, a);
      wear(b.paint, 'stone', () => b.paint.add(box(big ? 0.5 : 0.32, big ? 0.9 : 1.22, big ? 0.7 : 0.5), at(2.6, 0), big ? NAVY : i % 2 ? STONE : STONE2, { jitter: 0.05 }));
      if (big) b.gold.add(box(0.56, 0.3, 0.76), at(2.6, 0), 0xffffff);
      for (const z of sides) b.glow.add(box(0.07, big ? 0.6 : 0.5, 0.03), at(2.6, z * (big ? 0.37 : 0.26)), 0xffffff);
    }
  });
  let wound = 0;
  return y.done([0.16, 0.0, -4.0], m => {
    wound += m.dt * (0.35 + m.pace * 1.3 + m.boost * 3.6);
    ring.rotation.z = wound;
    ring.scale.setScalar(1 + m.boost * 0.07);
  });
}

export const CRAFTS: Record<ChassisId, (m: HullMaterials) => Hull> = {
  interceptor: arrowCraft,
  vanguard: hammerCraft,
  phantom: shadowCraft,
  orrery: haloCraft,
  dragonfly: sparkCraft,
  needle: needleCraft,
  shard: shardCraft,
};
