/* SKYHENGE WARRIORS / relics.ts
   The second skin of each skiff, earned by beating the Aether Warden in it: relics of whoever raised the islands.
     Arrow   (Kestrel)    Redtail    a falcon of layered stone feathers
     Hammer  (Scarab)     Ringback   a stone sea turtle that rows with its flippers and carries a henge on its shell
     Shadow  (Manta)      Nightfin   a ray that ripples through the air
     Halo    (Orrery)     Starscale  a jointed dragon of the night sky that swims, with a pearl and a moon in orbit
     Spark   (Dragonfly)  Glasswing  four aether wings on a jointed body
   The names in brackets are the ones the ships were built under, and the ones the comments below still use.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp } from './config';
import { GeoBatch, M, box, cyl, loft } from './world';
import { Yard, blade, facets, mottled, panel, sides } from './yard';
import { needleRelic } from './needle';
import type { ChassisId, Hull, HullMaterials, HullMotion } from './types';
import type { Chord, Paint } from './yard';

/* ---------- Kestrel ---------- */
function kestrel(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    IVORY = 0xf4e6cb,
    CORAL = 0xe0603f,
    TEAL = 0x1f6f78,
    INK = 0x2d2a4a;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -4.0, w: 0.16, h: 0.2, y: 0.16 },
        { z: -3.5, w: 0.46, h: 0.44, y: 0.2, p: 2.2 },
        { z: -2.7, w: 0.52, h: 0.46, y: 0.2, p: 2.2 },
        { z: -1.9, w: 0.6, h: 0.46, y: 0.14, p: 2.3 },
        { z: -0.8, w: 0.95, h: 0.6, y: 0.06, p: 2.4, drop: 0.85 },
        { z: 0.6, w: 0.86, h: 0.54, y: 0.06, p: 2.4, drop: 0.8 },
        { z: 1.9, w: 0.46, h: 0.34, y: 0.12 },
        { z: 2.6, w: 0.18, h: 0.16, y: 0.14 },
      ],
      16,
      mottled((i, a) => (a > 0.56 && a < 0.96 ? TEAL : (i === 0 || i === 1) && a > 0.12 && a < 0.42 ? CORAL : IVORY)),
    );
    // hooked beak and brow
    b.gold.add(new THREE.ConeGeometry(0.25, 0.72, 5), M(0, 0.1, -4.12, -1.85), 0xffffff);
    b.gold.add(new THREE.ConeGeometry(0.13, 0.46, 5), M(0, -0.1, -4.42, -2.75), 0xffffff);
    for (const k of sides) {
      blade(b.gold, 1.7, 0.24, 0.1, 0xffffff, M(k * 0.34, 0.44, -3.75, 0, k * 0.1, 0));
      b.glow.add(new THREE.OctahedronGeometry(0.13, 0), M(k * 0.42, 0.3, -3.5, 0, k * -0.3, 0, 0.6, 0.7, 1.7), 0xffffff);
      b.glow.add(box(0.05, 0.05, 1.5), M(k * 0.7, 0.42, -0.4, 0.05, k * 0.14, 0), 0xffffff);
      b.gold.add(new THREE.TorusGeometry(0.34, 0.07, 5, 12), M(k * 0.56, 0.02, 1.75), 0xffffff);
      y.vent(k, 0.56, 0.02, 1.8, 1);
    }
    // the core, sealed under a faceted crest
    loft(
      b.gem,
      [
        { z: -2.0, w: 0.05, h: 0.05, y: 0.55 },
        { z: -1.3, w: 0.36, h: 0.36, y: 0.56 },
        { z: -0.4, w: 0.42, h: 0.42, y: 0.56 },
        { z: 0.7, w: 0.06, h: 0.08, y: 0.6 },
      ],
      8,
      c => c.setHex(0xffffff),
    );
    b.gold.add(new THREE.TorusGeometry(0.5, 0.05, 5, 16), M(0, 0.55, -0.62, Math.PI / 2, 0, 0, 0.95, 2.5, 1), 0xffffff);
    // a crest of short feathers down the back
    for (let i = 0; i < 4; i++)
      blade(b.paint, 1.15 - i * 0.12, 0.34, 0.08, i % 2 ? IVORY : CORAL, M(0, 0.62 - i * 0.05, 0.35 + i * 0.42, 0.42));
  });
  const wings = sides.map(k => {
    const arm = y.hinge(k * 0.72, 0.18, -0.9);
    y.piece(arm, b => {
      panel(b.paint, k, [0, -0.5, 1.1, 0.24, 0], [1.75, 0.15, 1.25, 0.15, 0.12], IVORY, TEAL);
      b.gold.add(cyl(0.07, 0.1, 1.95, 6), M(k * 0.88, 0.07, -0.16, 0, k * -0.36, Math.PI / 2 - k * 0.07), 0xffffff);
      b.glow.add(box(1.5, 0.05, 0.07), M(k * 0.9, 0.15, 0.62, 0, k * -0.05, k * 0.05), 0xffffff);
      for (let i = 0; i < 4; i++) {
        const x = 0.2 + i * 0.46;
        blade(
          b.paint,
          1.9 + i * 0.12,
          0.62,
          0.06,
          i % 2 ? 0xe7d3ae : IVORY,
          M(k * x, 0.03 + i * 0.02, 0.6, 0, k * (0.06 + i * 0.07)),
        );
        blade(b.paint, 1.15, 0.5, 0.05, CORAL, M(k * (x + 0.05), 0.12 + i * 0.02, 0.42, 0, k * (0.06 + i * 0.07)));
      }
    });
    const hand = y.hinge(k * 1.72, 0.12, 0.35, arm);
    y.piece(hand, b => {
      b.gold.add(new THREE.OctahedronGeometry(0.2, 0), M(0, 0.02, -0.1), 0xffffff);
      for (let i = 0; i < 6; i++) {
        const a = k * (0.38 + i * 0.2);
        blade(b.paint, 2.15 + i * 0.13, 0.46, 0.06, i % 2 ? 0xe7d3ae : IVORY, M(0, i * 0.028, 0, 0, a), 0.12);
        blade(
          b.paint,
          0.7,
          0.24,
          0.045,
          i === 5 ? CORAL : TEAL,
          M(Math.sin(a) * (1.46 + i * 0.13), 0.07 + i * 0.028, Math.cos(a) * (1.46 + i * 0.13), 0, a),
          0.03,
        );
        if (i % 2) b.glow.add(box(0.04, 0.03, 1.0), M(Math.sin(a) * 0.8, 0.09 + i * 0.03, Math.cos(a) * 0.8, 0, a), 0xffffff);
      }
      blade(b.gold, 2.5, 0.2, 0.09, 0xffffff, M(0, 0.03, -0.1, 0, k * 1.5), 0.14, 0.2);
    });
    return { k, arm, hand };
  });
  const tail = y.hinge(0, 0.14, 2.1);
  y.piece(tail, b => {
    for (const k of sides)
      for (let i = 0; i < 3; i++)
        blade(
          b.paint,
          1.5 + i * 0.42,
          0.46,
          0.06,
          i === 2 ? CORAL : IVORY,
          M(k * (0.08 + i * 0.12), i * -0.025, 0, 0, k * (0.1 + i * 0.2)),
        );
    b.paint.add(box(0.2, 0.16, 0.5), M(0, 0.02, 0.1), INK);
  });
  return y.done([0.62, 0.0, -3.4], m => {
    const beat = Math.sin(m.t * 2.4) * 0.05 * (1 - m.boost);
    for (const w of wings) {
      const lean = m.steer * w.k;
      w.arm.rotation.z = w.k * (0.2 + beat + lean * 0.16 - m.boost * 0.3);
      w.arm.rotation.y = w.k * (m.boost * 0.24 - m.rise * 0.1);
      w.hand.rotation.y = w.k * (-0.12 - m.boost * 0.5 + lean * 0.14 + m.drift * 0.25); // folds back into a stoop
      w.hand.rotation.z = w.k * (0.1 + beat * 1.6 - m.boost * 0.06);
    }
    tail.rotation.set(-m.rise * 0.22, m.steer * 0.3, m.steer * -0.3);
    tail.scale.x = 1 - m.boost * 0.3 + m.drift * 0.45;
  });
}

/* ---------- Scarab ---------- */
/** A sea turtle of carved stone that carries a henge on its back. It is built so that something is always moving where the
    player looks, which is from behind and above: the fore flippers row in long slow strokes that run out to their tips,
    the hind ones paddle and steer, the tail sways, and the trilithons ride round the crystal on its shell. Charging, it
    pulls its head in under the shell and lays its flippers back, and the stones lean out as their ring spins up. */
function scarab(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    JADE = 0x38907a,
    DEEP = 0x1c4b4c,
    BONE = 0xd9ceb4,
    BONE2 = 0xc2b592,
    SLAB = 0xc4ccc6,
    SLAB2 = 0xa3afaa,
    LICHEN = 0x6f8f6c,
    TURF = 0x5d8f45,
    CX = 0.15,
    CY = 0.05,
    RX = 1.8,
    RY = 0.84,
    RZ = 2.3,
    TOP = CY + RY,
    PAINT = ['paint'] as const,
    NONE = [] as const;
  /* A point on the shell. `a` runs round from the tail, `e` up from the rim to the crown, and `out` lifts it off the
     surface. The shell is broad at the shoulders and narrow at the tail, and below the rim it flares into a skirt. */
  const shell = (a: number, e: number, out = 0, s = 1) => {
    const flat = e < 0 ? 1 - e * 0.5 : Math.cos(e),
      up = e < 0 ? Math.sin(e) * 0.8 : Math.sin(e),
      x = RX * (1 - 0.12 * Math.cos(a)) * flat * Math.sin(a),
      h = RY * up,
      z = RZ * flat * Math.cos(a),
      n = new THREE.Vector3(x / RX ** 2, Math.max(h, 0) / RY ** 2 + 0.02, z / RZ ** 2).normalize();
    return new THREE.Vector3(x * s, CY + h * s, CX + z * s).addScaledVector(n, out);
  };
  /* One plate of the shell between two bearings and two heights: a slab with bevelled sides, bent over the curve of the
     shell so that the gold underneath only shows in the seams between plates. */
  const scute = (b: GeoBatch, a0: number, a1: number, e0: number, e1: number, hex: number, lift: number, cuts: number) => {
    const am = (a0 + a1) / 2,
      em = (e0 + e1) / 2,
      seam = 0.03 / Math.max(0.4, Math.cos(em)),
      pts: THREE.Vector3[] = [],
      faces: [number, number, number][] = [],
      quad = (p: number, q: number, r: number, s: number) => faces.push([p, q, r], [p, r, s]);
    // five points for each cut across the plate: foot and head on the shell, and three along the top
    for (let i = 0; i <= cuts; i++) {
      const a = lerp(a0 + seam, a1 - seam, i / cuts),
        at = lerp(am, a, 0.84);
      pts.push(
        shell(a, e0 + 0.03, -0.05),
        shell(at, lerp(e0, e1, 0.14), lift),
        shell(at, em, lift * 1.2),
        shell(at, lerp(e0, e1, 0.86), lift),
        shell(a, e1 - 0.03, -0.05),
      );
    }
    for (let i = 0; i < cuts; i++) {
      const p = i * 5,
        q = p + 5;
      for (let j = 0; j < 4; j++) quad(p + j, q + j, q + j + 1, p + j + 1);
    }
    for (const p of [0, cuts * 5]) faces.push([p, p + 1, p + 2], [p, p + 2, p + 4], [p + 4, p + 2, p + 3]);
    facets(b, pts, faces, hex, 0.07);
  };

  const body = y.hinge();
  y.piece(body, b => {
    // the gold the plates are set in
    const A = 24,
      E = [-0.02, 0.3, 0.62, 0.94, 1.22],
      under: THREE.Vector3[] = [],
      skin: [number, number, number][] = [];
    for (let i = 0; i < A; i++) for (const e of E) under.push(shell((i / A) * TAU, e, -0.03, 0.97));
    for (let i = 0; i < A; i++)
      for (let j = 0; j < E.length - 1; j++) {
        const p = i * E.length + j,
          q = ((i + 1) % A) * E.length + j;
        skin.push([p, q, q + 1], [p, q + 1, p + 1]);
      }
    facets(b.gold, under, skin, 0xffffff, 0);
    // eighteen plates round the rim, lifted into an arch over the neck, and two rings of nine above them, laid like bricks
    for (let i = 0; i < 18; i++) {
      const a = ((i + 0.5) / 18) * TAU,
        arch = Math.max(0, -Math.cos(a)) ** 10 * 0.34;
      scute(b.paint, a - TAU / 36, a + TAU / 36, -0.16 + arch, 0.3 + arch * 0.25, i % 2 ? SLAB2 : SLAB, 0.05, 1);
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU,
        arch = Math.max(0, -Math.cos(a + TAU / 18)) ** 10 * 0.085;
      scute(b.paint, a, a + TAU / 9, 0.3 + arch, 0.67, i % 2 ? SLAB : SLAB2, 0.07, 2);
      scute(b.paint, a + TAU / 18, a + TAU / 6, 0.67, 1.0, LICHEN, 0.06, 2);
      // a rune cut into each of the lower nine, no two the same
      const at = shell(a + TAU / 18, 0.47, 0.1),
        n = shell(a + TAU / 18, 0.47, 1.1).sub(at),
        face = toward(at.x, at.y, at.z, n.x, n.y, n.z),
        bar = (x: number, h: number, w: number, d: number) => b.glow.add(box(w, d, 0.04), face.clone().multiply(M(x, h, 0)), 0xffffff);
      bar(0, 0, 0.06, 0.34);
      bar(i % 3 ? 0.1 : -0.1, 0.14 - (i % 2) * 0.28, 0.24, 0.06);
      if (i % 3 !== 1) bar(i % 2 ? -0.12 : 0.12, (i % 3) * 0.05 - 0.04, 0.06, 0.2);
    }
    // the belly
    loft(
      b.paint,
      [-0.95, -0.8, -0.45, 0, 0.45, 0.8, 0.95].map(c => {
        const r = Math.sqrt(1 - c * c);
        return { z: CX + RZ * c * 0.95, w: RX * (1 - 0.12 * c) * r * 0.94, h: 0.34 * r + 0.05, y: -0.03, p: 2.3 };
      }),
      16,
      mottled((i, a) => (a > 0.5 ? ((i + Math.round(a * 16)) % 3 ? BONE : BONE2) : DEEP)),
    );
    // the crown of the shell: a turfed mound in a gold kerb, where the henge stands
    b.paint.add(new THREE.CylinderGeometry(0.92, 1.03, 0.2, 14), M(0, TOP - 0.05, CX, 0, 0, 0, 1, 1, 1.22), TURF, { jitter: 0.1 });
    b.gold.add(new THREE.TorusGeometry(1.01, 0.045, 5, 22).rotateX(Math.PI / 2), M(0, TOP - 0.12, CX, 0, 0, 0, 1, 1, 1.22), 0xffffff);
    b.paint.add(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 6), M(0, TOP + 0.08, CX), SLAB2);
    b.glow.add(new THREE.TorusGeometry(0.36, 0.018, 4, 18).rotateX(Math.PI / 2), M(0, TOP + 0.06, CX), 0xffffff);
    for (const k of sides) {
      // the ram: gold tusks along the front of the rim, either side of the neck
      for (let i = 0; i < 3; i++) {
        const a = Math.PI + k * (0.24 + i * 0.3),
          p = shell(a, 0.02, 0.02),
          d = shell(a, -0.02, 1).sub(p);
        blade(b.gold, 0.62 - i * 0.1, 0.3, 0.13, 0xffffff, toward(p.x, p.y, p.z, d.x, d.y - 0.1, d.z), 0.08);
      }
      // where the aether runs out, under the back of the rim
      b.gold.add(new THREE.TorusGeometry(0.3, 0.06, 5, 12), M(k * 0.52, -0.16, 2.18), 0xffffff);
      y.vent(k, 0.52, -0.16, 2.22, 0.8, body);
    }
  });

  /* ---- the henge: five trilithons riding round a crystal ---- */
  const ring = y.hinge(0, TOP + 0.05, CX, body),
    STONES = 5,
    stones = Array.from({ length: STONES }, (_, i) => {
      const a = (i / STONES) * TAU,
        g = y.hinge(Math.sin(a) * 0.74, 0, Math.cos(a) * 0.74, ring);
      g.rotation.order = 'YXZ';
      g.rotation.y = a;
      y.piece(g, b => {
        for (const s of sides) {
          b.paint.add(box(0.2, 0.76, 0.17), M(s * 0.25, 0.38, 0, 0, s * 0.06 * (i % 2 ? 1 : -1), s * 0.03), i % 2 ? SLAB : SLAB2, { jitter: 0.05 });
          b.glow.add(box(0.04, 0.34 - (i % 3) * 0.06, 0.02), M(s * 0.25, 0.36 + (i % 2) * 0.06, 0.09), 0xffffff);
        }
        b.paint.add(box(0.76, 0.15, 0.22), M(0, 0.83, 0, 0, 0, i % 2 ? 0.02 : -0.02), SLAB, { jitter: 0.05 });
      }, PAINT);
      return g;
    }),
    core = y.hinge(0, TOP + 0.62, CX, body);
  y.piece(core, b => {
    b.gem.add(new THREE.OctahedronGeometry(0.2, 0), M(0, 0, 0, 0, 0, 0, 1, 1.7, 1), 0xffffff);
    b.glow.add(new THREE.OctahedronGeometry(0.09, 0), M(0, 0, 0, 0, 0.6, 0, 1, 1.7, 1), 0xffffff);
    b.gold.add(new THREE.TorusGeometry(0.27, 0.02, 4, 14).rotateX(Math.PI / 2), M(0, 0, 0, 0.3, 0, 0.2), 0xffffff);
  }, NONE);

  /* ---- neck and head: scales picked out a facet at a time ---- */
  const scaly = (seed: number): Paint => (c, i, j) => {
      const h = hash2(i * 3.7 + seed, j * 1.3 + seed * 2);
      c.setHex(j > 7 ? BONE : h > 0.5 ? BONE2 : h > 0.2 ? JADE : DEEP).multiplyScalar(0.94 + hash2(j, i + seed) * 0.12);
    },
    neck: THREE.Group[] = [];
  let hold: THREE.Object3D = y.hinge(0, -0.12, -1.72, body);
  const reach = hold;
  for (let i = 0; i < 2; i++) {
    const j = y.hinge(0, 0, i ? -0.44 : 0, hold);
    y.piece(j, b => {
      loft(
        b.paint,
        [
          { z: 0.12, w: 0.3 - i * 0.03, h: 0.26 - i * 0.02 },
          { z: -0.05, w: 0.39 - i * 0.04, h: 0.33 - i * 0.03, p: 2.2 },
          { z: -0.4, w: 0.36 - i * 0.04, h: 0.3 - i * 0.03, p: 2.2 },
          { z: -0.54, w: 0.27 - i * 0.03, h: 0.23 - i * 0.02 },
        ],
        16,
        scaly(i + 1),
      );
    }, PAINT);
    neck.push(j);
    hold = j;
  }
  const head = y.hinge(0, 0, -0.44, hold);
  y.piece(head, b => {
    loft(
      b.paint,
      [
        { z: 0.16, w: 0.28, h: 0.24 },
        { z: -0.1, w: 0.5, h: 0.4, y: 0.05, p: 2.5, drop: 0.55 },
        { z: -0.62, w: 0.49, h: 0.38, y: 0.05, p: 2.5, drop: 0.5 },
        { z: -0.98, w: 0.36, h: 0.29, y: 0.01, p: 2.4, drop: 0.45 },
        { z: -1.22, w: 0.17, h: 0.14, y: -0.05 },
      ],
      16,
      scaly(5),
    );
    // a hooked gold beak, and a rune stone set in its brow
    blade(b.gold, 0.5, 0.36, 0.16, 0xffffff, toward(0, 0.02, -1.08, 0, -0.55, -1), -0.06, 0.45);
    b.glow.add(new THREE.OctahedronGeometry(0.09, 0), M(0, 0.44, -0.38, 0, 0, 0, 1, 0.5, 1.9), 0xffffff);
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.15, 1), M(k * 0.43, 0.14, -0.66, 0, 0, 0, 0.6, 1, 1.25), 0xffffff);
      b.glow.add(new THREE.OctahedronGeometry(0.06, 0), M(k * 0.5, 0.14, -0.68, 0, 0, 0, 0.6, 1, 1.4), 0xffffff);
      blade(b.gold, 0.7, 0.2, 0.09, 0xffffff, toward(k * 0.36, 0.33, -0.95, k * 0.26, 0.1, 1), 0.05);
    }
  }, PAINT);
  const jaw = y.hinge(0, -0.1, -0.1, head);
  y.piece(jaw, b => {
    loft(
      b.paint,
      [
        { z: 0.1, w: 0.22, h: 0.08, y: -0.04 },
        { z: -0.1, w: 0.42, h: 0.1, y: -0.05, p: 2.4 },
        { z: -0.58, w: 0.39, h: 0.09, y: -0.05, p: 2.4 },
        { z: -1.0, w: 0.14, h: 0.05, y: -0.04 },
      ],
      10,
      (c, i, j) => c.setHex(BONE).multiplyScalar(0.92 + hash2(i + 3, j) * 0.12),
    );
  }, NONE);

  /* ---- flippers ---- */
  /* Each is a run of stretches hinged end to end, so that a stroke can run out along it to the tip. */
  const flipper = (k: number, root: THREE.Group, chords: readonly Chord[], claw: boolean) => {
    const joints: THREE.Group[] = [];
    let parent: THREE.Object3D = root,
      ox = 0;
    for (let i = 0; i < chords.length - 1; i++) {
      const a = chords[i],
        c = chords[i + 1],
        j = y.hinge(k * (a[0] - ox), 0, 0, parent),
        rel = (q: Chord, f: number): Chord => [lerp(a[0], c[0], f) - a[0], lerp(a[1], c[1], f), lerp(a[2], c[2], f), lerp(a[3], c[3], f), q[4]];
      y.piece(j, b => {
        // two bands to a stretch, so the flipper is striped like the rest of its hide
        const p = rel(a, 0),
          m = rel(a, 0.5),
          q = rel(a, 1);
        panel(b.paint, k, p, m, i % 2 ? JADE : DEEP, BONE);
        panel(b.paint, k, m, q, i % 2 ? DEEP : JADE, BONE2);
        // a gold leading edge, and pale scales along the ridge
        const L = Math.hypot(q[0], q[1] - p[1]);
        b.gold.add(box(L, 0.07, 0.07), M((k * q[0]) / 2, 0.02, (p[1] + q[1]) / 2 + 0.02, 0, Math.atan2(-(q[1] - p[1]), k * q[0]), 0), 0xffffff);
        for (let n = 0; n < 3; n++) {
          const f = (n + 0.5) / 3,
            r = lerp(p[3], q[3], f);
          b.paint.add(
            new THREE.CylinderGeometry(r * 0.9, r * 1.3, 0.05, 6),
            M(k * q[0] * f, r * 0.82, lerp(lerp(p[1], p[2], 0.42), lerp(q[1], q[2], 0.42), f)),
            BONE2,
          );
        }
        if (claw && i === 1) blade(b.gold, 0.5, 0.16, 0.08, 0xffffff, M(k * q[0] * 0.2, 0, p[1] + 0.1, 0, Math.PI - k * 0.7), 0.04);
      }, PAINT);
      joints.push(j);
      parent = j;
      ox = a[0];
    }
    return { k, root, joints };
  };
  const FORE: Chord[] = [
      [0, -0.52, 0.5, 0.2, 0],
      [1.0, -0.5, 0.74, 0.16, 0],
      [1.95, 0.04, 1.2, 0.1, 0],
      [2.85, 1.05, 1.5, 0.03, 0],
    ],
    HIND: Chord[] = [
      [0, -0.3, 0.36, 0.16, 0],
      [0.8, -0.42, 0.52, 0.11, 0],
      [1.55, -0.08, 0.4, 0.03, 0],
    ],
    fore = sides.map(k => flipper(k, y.hinge(k * 1.2, -0.14, -1.42, body), FORE, true)),
    hind = sides.map(k => flipper(k, y.hinge(k * 0.95, -0.14, 1.5, body), HIND, false));

  /* ---- tail ---- */
  const tail: THREE.Group[] = [];
  hold = body;
  for (let i = 0; i < 3; i++) {
    const j = y.hinge(0, i ? 0 : -0.1, i ? 0.42 : 2.2, hold),
      r = 0.2 - i * 0.05;
    y.piece(j, b => {
      blade(b.paint, 0.62, r * 2.4, r, i % 2 ? JADE : DEEP, M(0, 0, -0.08), 0, 0.3);
      if (i === 2) b.glow.add(new THREE.OctahedronGeometry(0.07, 0), M(0, 0, 0.5, 0, 0, 0, 1, 1, 2), 0xffffff);
      else b.gold.add(new THREE.TorusGeometry(r * 1.02, 0.03, 4, 8), M(0, 0, 0.14), 0xffffff);
    }, NONE);
    tail.push(j);
    hold = j;
  }

  // Both rhythms are counted up a frame at a time, never the clock times a rate that changes (see Traps in AGENTS.md).
  let row = 0,
    spin = 0;
  return y.done([0.62, 0.08, -2.5], m => {
    const tuck = clamp(m.boost, 0, 1),
      deep = (0.8 + m.pace * 0.35) * (1 - tuck * 0.7),
      // steering right is a negative `steer`, and so is turning right: the head goes with them and the tail trails behind
      turn = m.steer * 0.2 + m.turn * 0.06;
    row += m.dt * (1.25 + m.pace * 1.4 + tuck * 1.5);
    spin += m.dt * (0.3 + m.pace * 0.5 + tuck * 5);
    // the pull down is quicker than the reach back up, the way a turtle rows
    const ph = row + 0.4 * Math.sin(row);
    // the whole animal rises on each pull
    body.position.y = -Math.sin(ph - 0.3) * 0.07 * deep;
    body.rotation.set(Math.cos(ph - 0.3) * 0.025 * deep, 0, m.steer * 0.05);
    for (const f of fore)
      f.joints.forEach((j, i) => {
        const at = ph - i * 0.75;
        j.rotation.set(
          Math.cos(at) * [0.24, 0.12, 0.1][i] * deep,
          i ? -f.k * tuck * 0.16 : -f.k * (0.1 - Math.sin(ph - 0.6) * 0.14 * deep + m.pace * 0.1 + tuck * 0.95),
          f.k * (Math.sin(at) * [0.28, 0.26, 0.3][i] * deep + [-0.1, 0.05, 0.08][i] + m.steer * f.k * 0.09 - m.rise * 0.05 + tuck * (i ? 0 : 0.1)),
        );
      });
    // the hind pair paddle in turn, and both swing over to steer
    for (const f of hind)
      f.joints.forEach((j, i) => {
        const at = ph * 1 + f.k * 1.3 - i * 0.8;
        j.rotation.set(
          i ? 0 : Math.cos(at) * 0.12 * deep,
          i ? 0 : -f.k * (1.0 + tuck * 0.42) + m.steer * 0.34 + m.turn * 0.05,
          f.k * (Math.sin(at) * (i ? 0.24 : 0.16) * deep - (i ? 0 : 0.1)),
        );
      });
    tail.forEach((j, i) =>
      j.rotation.set(
        -0.06 + Math.sin(ph - i * 0.6) * 0.06 + m.rise * 0.06,
        Math.sin(m.t * 1.9 - i * 0.7) * 0.17 + m.steer * 0.2 + m.turn * 0.04,
        0,
      ),
    );
    // the head looks into a turn and nods against the stroke; charging, the neck draws back under the shell
    reach.position.z = -1.72 + tuck * 0.95;
    neck.forEach((j, i) =>
      j.rotation.set(0.09 - i * 0.02 + m.rise * 0.06 + Math.sin(ph + 0.8 - i * 0.4) * 0.03 * deep - tuck * 0.05, turn * 0.5 + Math.sin(m.t * 0.6 + i) * 0.03 * (1 - tuck), turn * 0.25),
    );
    head.rotation.set(-0.12 + m.rise * 0.05 + Math.sin(ph + 0.2) * 0.04 * deep, turn * 0.8 + Math.sin(m.t * 0.6 + 2) * 0.05 * (1 - tuck), turn * 0.4);
    jaw.rotation.x = -(0.03 + Math.max(0, Math.sin(m.t * 0.8)) * 0.06) * (1 - tuck);
    // the henge turns slowly, each trilithon riding a little above the turf; charging, they lean out as the ring spins up
    ring.rotation.y = spin;
    stones.forEach((g, i) => {
      g.position.y = 0.02 + m.pace * 0.05 + tuck * 0.08 + Math.sin(m.t * 1.5 + i * 2.5) * 0.025;
      g.rotation.x = tuck * 0.5 + Math.sin(m.t * 1.1 + i * 1.7) * 0.025;
    });
    core.position.y = TOP + 0.62 + Math.sin(m.t * 1.6) * 0.05 + tuck * 0.12;
    core.rotation.y = m.t * 0.5 - spin * 1.6;
    core.scale.setScalar(1 + tuck * 0.4);
  });
}

/* ---------- Manta ---------- */
function manta(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    NIGHT = 0x4a4078,
    DEEP = 0x2b2450,
    PALE = 0xb9a8e6;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -3.3, w: 0.42, h: 0.1, y: 0.0, p: 2.6 },
        { z: -2.8, w: 0.86, h: 0.24, y: 0.02, p: 2.5 },
        { z: -1.6, w: 1.12, h: 0.42, y: 0.06, p: 2.2, drop: 0.7 },
        { z: -0.2, w: 1.12, h: 0.46, y: 0.07, p: 2.1, drop: 0.7 },
        { z: 1.2, w: 0.72, h: 0.34, y: 0.06, p: 2.1, drop: 0.8 },
        { z: 2.3, w: 0.26, h: 0.2, y: 0.08 },
      ],
      16,
      mottled((i, a) => (a > 0.54 && a < 0.98 ? PALE : i % 2 ? NIGHT : DEEP)),
    );
    // a long sealed blister of aether, flush with the back
    loft(
      b.gem,
      [
        { z: -2.5, w: 0.05, h: 0.03, y: 0.26 },
        { z: -1.7, w: 0.34, h: 0.24, y: 0.36 },
        { z: -0.5, w: 0.36, h: 0.26, y: 0.42 },
        { z: 1.1, w: 0.04, h: 0.03, y: 0.38 },
      ],
      8,
      c => c.setHex(0xffffff),
    );
    for (const k of sides) {
      // the two curled horns that steer its food, or here, its aim
      blade(b.paint, 1.25, 0.42, 0.12, NIGHT, M(k * 0.72, 0.0, -2.7, 0, Math.PI - k * 0.12), -0.1);
      blade(b.gold, 0.95, 0.24, 0.09, 0xffffff, M(k * 0.86, -0.05, -3.6, 0, Math.PI + k * 0.34), 0.12);
      b.glow.add(new THREE.OctahedronGeometry(0.12, 0), M(k * 0.92, 0.12, -2.35, 0, 0, 0, 0.7, 0.6, 2), 0xffffff);
      b.gold.add(box(0.06, 0.05, 3.1), M(k * 0.46, 0.4, -0.7, 0.02, k * 0.05), 0xffffff);
      // gill slits
      for (let i = 0; i < 4; i++)
        b.glow.add(box(0.34, 0.04, 0.06), M(k * 0.82, 0.38 - i * 0.012, -0.9 + i * 0.3, 0, k * 0.35, k * -0.35), 0xffffff);
      y.vent(k, 0.62, 0.04, 1.5, 0.8);
      b.gold.add(new THREE.TorusGeometry(0.28, 0.05, 5, 12), M(k * 0.62, 0.04, 1.45), 0xffffff);
      blade(b.paint, 1.1, 0.3, 0.08, DEEP, M(k * 0.3, 0.2, 1.5, 0.3, k * 0.3, k * -0.5), 0.3);
    }
  });
  // each wing is three stretches that pass a wave along to the tip
  const chords: Chord[] = [
      [0, -2.2, 1.35, 0.3, 0],
      [1.25, -1.35, 1.6, 0.2, 0.02],
      [2.4, -0.05, 1.75, 0.12, 0.04],
      [3.6, 1.55, 2.15, 0.03, 0.06],
    ],
    wings = sides.map(k => {
      const joints: THREE.Group[] = [];
      let parent: THREE.Object3D = y.group,
        ox = 0;
      for (let i = 0; i < 3; i++) {
        const a = chords[i],
          c = chords[i + 1],
          j = y.hinge(k * (i ? a[0] - ox : 0.62), i ? 0 : 0.05, 0, parent),
          rel = (q: Chord): Chord => [q[0] - a[0], q[1], q[2], q[3], q[4]];
        y.piece(j, b => {
          const p = rel(a),
            q = rel(c);
          panel(b.paint, k, p, q, i === 1 ? DEEP : NIGHT, PALE);
          // glowing leading edge, gold trailing edge
          const edge = (z0: number, z1: number, h: number, to: GeoBatch, r: number) => {
            const L = Math.hypot(q[0], z1 - z0);
            to.add(box(L, r, r), M((k * q[0]) / 2, h, (z0 + z1) / 2, 0, Math.atan2(-(z1 - z0), k * q[0]), 0), 0xffffff);
          };
          edge(p[1], q[1], 0.03, b.glow, 0.075);
          edge(p[2], q[2], 0.02, b.gold, 0.06);
          for (let n = 0; n < 3 - i; n++)
            b.glow.add(
              new THREE.CylinderGeometry(0.1 - n * 0.02, 0.1 - n * 0.02, 0.04, 6),
              M(k * (0.35 + n * 0.28), p[3] * 0.86 - n * 0.02, lerp(p[1], p[2], 0.45) + n * 0.4),
              0xffffff,
            );
        });
        joints.push(j);
        parent = j;
        ox = a[0];
      }
      return { k, joints };
    });
  const tail: THREE.Group[] = [];
  let hold: THREE.Object3D = y.group;
  for (let i = 0; i < 6; i++) {
    const j = y.hinge(0, i ? 0 : 0.08, i ? 0.66 : 2.15, hold),
      r = 0.17 - i * 0.022;
    y.piece(j, b => {
      blade(b.paint, 0.9, r * 2.4, r, i % 2 ? NIGHT : DEEP, M(0, 0, 0), 0, 0.3);
      if (i === 5) blade(b.glow, 0.9, 0.3, 0.12, 0xffffff, M(0, 0, 0.5));
      else if (i % 2) b.gold.add(new THREE.TorusGeometry(r * 1.05, 0.03, 4, 8), M(0, 0, 0.28), 0xffffff);
    });
    tail.push(j);
    hold = j;
  }
  // The beat is counted up frame by frame. It used to be the clock times a rate that follows speed, so any change of speed
  // threw the wings to a new place in their stroke, further the longer the game had been open. That showed as a flutter
  // once the Manta began to glide, because a glide is eight seconds of speed changing.
  let w = 0;
  return y.done([0.34, -0.06, -3.9], m => {
    const deep = 0.16 + m.pace * 0.1 + m.boost * 0.08;
    w += m.dt * (2.1 + m.pace * 1.3 + m.boost * 2);
    for (const s of wings)
      s.joints.forEach((j, i) => {
        j.rotation.z =
          s.k * (Math.sin(w - i * 0.95) * deep * (0.5 + i * 0.42) + (i ? 0.05 : -0.03) + m.steer * s.k * 0.09 - m.rise * 0.06);
      });
    tail.forEach((j, i) =>
      j.rotation.set(
        Math.sin(w * 0.9 - i * 0.6) * 0.07 + m.rise * 0.05,
        Math.sin(m.t * 1.7 - i * 0.5) * 0.09 + m.steer * -0.14 - m.turn * 0.03,
        0,
      ),
    );
  });
}

/* ---------- Orrery ---------- */
const _Z = new THREE.Vector3(0, 0, 1);
/** A place, with +z turned to point along `x, y, z`: for horns, manes, legs and anything else that points somewhere. */
const toward = (px: number, py: number, pz: number, x: number, y: number, z: number) =>
  new THREE.Matrix4()
    .makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, new THREE.Vector3(x, y, z).normalize()))
    .setPosition(px, py, pz);
type Batches = Record<keyof HullMaterials, GeoBatch>;
/** A dragon of the night sky, carved in jointed plates so that it can swim. Its chest is the root: the neck runs forward
    from there and the body back, every plate a hinge on the one before. It carries the Orrery's orbits with it: a pearl
    and a small moon circle its chest. */
function orrery(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    NIGHT = 0x1a2150,
    DUSK = 0x3a4680,
    MARBLE = 0xefe6da,
    BONE = 0xdccfc0,
    EMBER = 0xe0835a,
    // it is some sixty moving pieces, so only its plates throw a shadow
    BODY_ONLY = ['paint'] as const,
    NONE = [] as const;
  /* One plate of the body between z0 (the head end) and z1 (the tail end). The head end tucks under the plate before
     it and the tail end flares into a lip, the way scales lie. */
  const plate = (b: Batches, z0: number, z1: number, r0: number, r1: number, n: number, stars: boolean) => {
    const mid = (z0 + z1) / 2,
      L = z1 - z0;
    loft(
      b.paint,
      [
        { z: z0 - 0.12, w: r0 * 0.84, h: r0 * 0.82 },
        { z: mid, w: (r0 + r1) * 0.5, h: (r0 + r1) * 0.49 },
        { z: z1 - 0.04, w: r1 * 1.07, h: r1 * 1.04 },
        { z: z1 + 0.07, w: r1 * 0.84, h: r1 * 0.82 },
      ],
      12,
      (c, i, j) =>
        c
          .setHex(j > 6 && j < 11 ? ((n + i) % 2 ? MARBLE : BONE) : i === 2 ? DUSK : j > 0 && j < 5 ? NIGHT : n % 2 ? DUSK : NIGHT)
          .multiplyScalar(0.94 + hash2(n * 7 + i, j) * 0.12),
    );
    // the ridge down its back, on every other plate, long enough to lie over the next
    if (!stars) return blade(b.gold, 0.7 + r1 * 1.9, 0.12 + r1 * 0.3, 0.05, 0xffffff, toward(0, r0 * 0.72, z0 + L * 0.1, 0, 0.42, 1), 0.16);
    // stars set into its flanks, a few to a plate, no two plates alike
    for (const k of sides)
      for (let q = 0; q < 3; q++) {
        const h = hash2(n * 3.1 + q, k * 5 + 9),
          a = 0.15 + hash2(n + q * 2.3, k) * 0.85,
          z = z0 + L * (0.15 + 0.7 * hash2(q + 1, n * 1.7 + k)),
          r = lerp(r0, r1, (z - z0) / L) * 1.02,
          size = 0.02 + h * h * 0.045;
        b.glow.add(new THREE.OctahedronGeometry(size, 0), M(k * Math.cos(a) * r, Math.sin(a) * r * 0.98, z, 0, 0, k * (a - Math.PI / 2), 1, 0.5, 1.5), 0xffffff);
      }
  };
  /** A leg held back against the body, the way a dragon flies. */
  const leg = (b: Batches, k: number, r: number, z: number, s: number) => {
    const hip = new THREE.Vector3(k * r * 0.72, -r * 0.42, z),
      d1 = new THREE.Vector3(k * 0.55, -0.5, 0.67).normalize(),
      knee = hip.clone().addScaledVector(d1, 0.62 * s),
      d2 = new THREE.Vector3(k * 0.12, -0.12, 1).normalize(),
      foot = knee.clone().addScaledVector(d2, 0.55 * s);
    blade(b.paint, 0.74 * s, 0.34 * s, 0.17 * s, DUSK, toward(hip.x, hip.y, hip.z, d1.x, d1.y, d1.z), 0, 0.5);
    blade(b.paint, 0.66 * s, 0.22 * s, 0.11 * s, NIGHT, toward(knee.x, knee.y, knee.z, d2.x, d2.y, d2.z), 0, 0.4);
    for (let i = -1; i <= 1; i++)
      blade(b.gold, 0.34 * s, 0.07 * s, 0.05 * s, 0xffffff, toward(foot.x, foot.y, foot.z, k * 0.1 + i * 0.42, -0.5, 0.8), -0.1 * s);
  };

  /* ---- chest ---- */
  const chest = y.hinge(0, 0.1, -1.25);
  y.piece(chest, b => {
    plate(b, -0.3, 0.3, 0.45, 0.5, 0, true);
    for (const k of sides) leg(b, k, 0.48, -0.05, 0.9);
    b.gold.add(new THREE.TorusGeometry(0.47, 0.045, 5, 16), M(0, 0, -0.26), 0xffffff);
  }, BODY_ONLY);

  /* ---- neck and head ---- */
  const neck: THREE.Group[] = [];
  let hold: THREE.Object3D = chest;
  const NECK = [0.45, 0.4, 0.36, 0.33];
  for (let i = 0; i < 3; i++) {
    const j = y.hinge(0, 0, i ? -0.5 : -0.3, hold);
    y.piece(j, b => plate(b, -0.5, 0, NECK[i + 1], NECK[i], 20 + i, i === 1), BODY_ONLY);
    neck.push(j);
    hold = j;
  }
  const head = y.hinge(0, 0, -0.5, hold);
  y.piece(head, b => {
    loft(
      b.paint,
      [
        { z: -1.52, w: 0.07, h: 0.06, y: -0.02 },
        { z: -1.38, w: 0.25, h: 0.2, y: 0, p: 2.3, drop: 0.4 },
        { z: -1.02, w: 0.22, h: 0.19, y: -0.03, p: 2.3, drop: 0.4 },
        { z: -0.62, w: 0.33, h: 0.28, y: 0.01, p: 2.2, drop: 0.5 },
        { z: -0.28, w: 0.45, h: 0.39, y: 0.06, p: 2.2, drop: 0.7 },
        { z: 0.02, w: 0.37, h: 0.34, y: 0.02 },
        { z: 0.2, w: 0.2, h: 0.2 },
      ],
      12,
      (c, i, j) => c.setHex(j > 6 && j < 11 ? MARBLE : j > 0 && j < 5 ? NIGHT : DUSK).multiplyScalar(0.94 + hash2(i, j + 40) * 0.12),
    );
    // a star on its brow
    b.glow.add(new THREE.OctahedronGeometry(0.1, 0), M(0, 0.44, -0.45, 0, 0, 0, 0.9, 0.45, 1.9), 0xffffff);
    // the mane: a ruff of gold and night-blue blades swept back over the neck
    for (let i = 0; i < 9; i++) {
      const a = (-0.35 + (i / 8) * 1.7) * Math.PI,
        up = Math.sin(a) > 0.3 ? 1 : 0.7;
      blade(
        i % 2 ? b.paint : b.gold,
        (i % 2 ? 1.15 : 1.6) * up,
        0.3,
        0.08,
        i % 2 ? DUSK : 0xffffff,
        toward(Math.cos(a) * 0.28, 0.04 + Math.sin(a) * 0.26, -0.02, Math.cos(a) * 0.62, Math.sin(a) * 0.62 + 0.12, 1),
        0.16,
      );
    }
    for (const k of sides) {
      // eyes under heavy gold brows
      b.gem.add(new THREE.IcosahedronGeometry(0.13, 1), M(k * 0.37, 0.22, -0.48, 0, 0, 0, 0.6, 1, 1.4), 0xffffff);
      b.glow.add(new THREE.OctahedronGeometry(0.06, 0), M(k * 0.44, 0.22, -0.5, 0, 0, 0, 0.6, 1, 1.5), 0xffffff);
      blade(b.gold, 0.95, 0.2, 0.1, 0xffffff, toward(k * 0.3, 0.38, -0.8, k * 0.28, 0.2, 1), 0.08);
      b.glow.add(new THREE.OctahedronGeometry(0.035, 0), M(k * 0.13, 0.16, -1.4), 0xffffff);
      // antlers: a long beam with two tines
      const root = new THREE.Vector3(k * 0.2, 0.36, -0.12),
        beam = new THREE.Vector3(k * 0.36, 0.72, 0.6).normalize(),
        at = (f: number) => root.clone().addScaledVector(beam, 1.65 * f);
      blade(b.gold, 1.65, 0.15, 0.1, 0xffffff, toward(root.x, root.y, root.z, beam.x, beam.y, beam.z), 0.1, 0.25);
      const t1 = at(0.36),
        t2 = at(0.66);
      blade(b.gold, 0.6, 0.1, 0.07, 0xffffff, toward(t1.x, t1.y, t1.z, k * 0.7, 0.7, -0.15), 0.06, 0.25);
      blade(b.gold, 0.5, 0.09, 0.06, 0xffffff, toward(t2.x, t2.y, t2.z, k * -0.2, 1, 0.2), 0.05, 0.25);
      // cheek frills you can see the sky through
      for (let i = 0; i < 3; i++)
        blade(b.film, 1.05 - i * 0.2, 0.42, 0.02, 0xffffff, toward(k * 0.36, -0.06 + i * 0.1, -0.2, k * (0.95 - i * 0.2), -0.35 + i * 0.4, 0.8), 0.1, 0.5);
      // teeth
      b.paint.add(new THREE.ConeGeometry(0.045, 0.24, 4), M(k * 0.17, -0.17, -1.26, Math.PI), MARBLE);
      for (let i = 0; i < 3; i++) b.paint.add(new THREE.ConeGeometry(0.03, 0.12, 4), M(k * (0.19 + i * 0.03), -0.15, -1.05 + i * 0.18, Math.PI), MARBLE);
    }
  }, ['paint', 'gold']);
  const jaw = y.hinge(0, -0.12, -0.3, head);
  y.piece(jaw, b => {
    loft(
      b.paint,
      [
        { z: -1.14, w: 0.05, h: 0.04, y: -0.04 },
        { z: -1.02, w: 0.19, h: 0.07, y: -0.04, p: 2.4 },
        { z: -0.56, w: 0.25, h: 0.09, y: -0.05, p: 2.4 },
        { z: -0.1, w: 0.31, h: 0.13, y: -0.05 },
        { z: 0.12, w: 0.15, h: 0.08, y: -0.03 },
      ],
      8,
      (c, i, j) => c.setHex(j > 3 ? MARBLE : DUSK).multiplyScalar(0.94 + hash2(i + 9, j) * 0.12),
    );
    // the light it breathes sits on its tongue
    b.glow.add(box(0.16, 0.03, 0.75), M(0, 0.05, -0.56), 0xffffff);
    for (const k of sides) b.paint.add(new THREE.ConeGeometry(0.035, 0.18, 4), M(k * 0.15, 0.1, -0.94), MARBLE);
    // beard
    for (let i = -1; i <= 1; i++) blade(b.gold, 0.75 - Math.abs(i) * 0.2, 0.12, 0.06, 0xffffff, toward(i * 0.1, -0.13, -0.66, i * 0.3, -0.75, 0.7), -0.12);
  }, NONE);
  // two long whiskers of light
  const whiskers = sides.map(k => {
    const links: THREE.Group[] = [];
    let on: THREE.Object3D = head;
    for (let i = 0; i < 3; i++) {
      const j = y.hinge(i ? 0 : k * 0.22, i ? 0 : -0.02, i ? 0.74 : -1.3, on),
        r = 0.05 - i * 0.014;
      y.piece(j, b => b.glow.add(new THREE.CylinderGeometry(r - 0.014, r, 0.76, 5).rotateX(Math.PI / 2), M(0, 0, 0.37), 0xffffff));
      links.push(j);
      on = j;
    }
    return { k, links };
  });

  /* ---- shoulder fins: two ribbons, each in two lengths so that the far half trails ---- */
  const fins = sides.map(k => {
    const g = y.hinge(k * 0.38, 0.12, -0.1, chest),
      d = new THREE.Vector3(k * 0.82, 0.1, 0.56).normalize(),
      far = y.hinge(d.x * 1.2, d.y * 1.2, d.z * 1.2, g);
    y.piece(g, b => {
      blade(b.film, 1.5, 0.62, 0.025, 0xffffff, toward(0, 0, 0, d.x, d.y, d.z), 0.1, 0.6);
      blade(b.film, 1.15, 0.5, 0.025, 0xd8e4ff, toward(0, -0.05, 0.1, k * 0.5, -0.1, 0.86), 0.2, 0.55);
      blade(b.gold, 1.25, 0.1, 0.07, 0xffffff, toward(0, 0.02, 0, d.x, d.y, d.z), 0.08, 0.2);
    }, NONE);
    y.piece(far, b => {
      for (let i = 0; i < 3; i++)
        blade(b.film, 1.7 - i * 0.35, 0.5 - i * 0.06, 0.02, i === 1 ? 0xd8e4ff : 0xffffff, toward(0, 0, 0, k * (0.62 - i * 0.26), 0.06 - i * 0.1, 0.8), 0.3, 0.45);
    }, NONE);
    return { k, g, far };
  });

  /* ---- body and tail ---- */
  const BODY = 15,
    girth = (i: number) => 0.5 * Math.pow(1 - i / (BODY + 1.2), 0.85) + 0.035,
    span = (i: number) => 0.4 - i * 0.005,
    body: THREE.Group[] = [];
  hold = chest;
  for (let i = 0; i < BODY; i++) {
    const j = y.hinge(0, 0, i ? span(i - 1) : 0.3, hold),
      L = span(i);
    y.piece(j, b => {
      plate(b, 0, L, girth(i), girth(i + 1), i + 1, i % 2 === 0);
      if (i === 6) {
        for (const k of sides) {
          leg(b, k, girth(i), 0.08, 0.72);
          blade(b.film, 1.1, 0.42, 0.02, 0xffffff, toward(k * girth(i) * 0.8, 0.05, 0.2, k * 0.62, 0.05, 0.78), 0.2, 0.55);
        }
      }
    }, BODY_ONLY);
    body.push(j);
    hold = j;
  }
  // the tail ends like a comet
  const tip = y.hinge(0, 0, span(BODY - 1), hold);
  y.piece(tip, b => {
    for (let i = 0; i < 5; i++) {
      const a = ((i - 2) / 2) * 0.62;
      blade(b.film, 1.3 - Math.abs(i - 2) * 0.2, 0.4, 0.02, i % 2 ? 0xd8e4ff : 0xffffff, toward(0, 0, 0, Math.sin(a) * 0.9, i % 2 ? 0.16 : -0.1, 1), 0.2, 0.5);
    }
    for (const k of sides) blade(b.gold, 0.95, 0.13, 0.06, 0xffffff, toward(0, 0, -0.05, k * 0.5, 0.05, 1), 0.1);
    b.glow.add(new THREE.OctahedronGeometry(0.11, 0), M(0, 0, 0.12, 0, 0, 0, 1, 1, 2.2), 0xffffff);
  }, NONE);
  for (const k of sides) y.vent(k, 0.1, 0, 0.2, 0.6, tip);

  /* ---- what circles it: a pearl with a tail of light, and a moon, each on a path marked out in stars ---- */
  const orbit = (R: number, beads: number, fill: (b: Batches) => void) => {
    const tilt = y.hinge(0, 0, 0, chest),
      spin = y.hinge(0, 0, 0, tilt);
    y.piece(spin, b => {
      for (let i = 0; i < beads; i++) {
        const a = (i / beads) * TAU;
        if (a > 0.3 && a < TAU - 0.12) b.glow.add(new THREE.OctahedronGeometry(i % 4 ? 0.022 : 0.04, 0), M(Math.cos(a) * R, Math.sin(a) * R, 0), 0xffffff);
      }
      fill(b);
    }, NONE);
    return { tilt, spin };
  };
  const pearl = orbit(2.05, 40, b => {
      b.gem.add(new THREE.IcosahedronGeometry(0.3, 1), M(2.05, 0, 0), 0xffffff);
      b.gold.add(new THREE.TorusGeometry(0.4, 0.028, 4, 20), M(2.05, 0, 0, 1.2, 0.3, 0), 0xffffff);
      for (let i = 0; i < 3; i++)
        blade(b.film, 1.1 - i * 0.22, 0.34, 0.03, 0xffffff, toward(2.05, -0.1, 0, (i - 1) * 0.3, -1, (i - 1) * 0.2), 0.12, 0.4);
    }),
    moon = orbit(1.42, 28, b => {
      b.paint.add(new THREE.IcosahedronGeometry(0.17, 1), M(1.42, 0, 0), MARBLE);
      b.paint.add(new THREE.IcosahedronGeometry(0.11, 1), M(-1.42 * Math.cos(0.9), 1.42 * Math.sin(0.9), 0), EMBER);
    });

  const lagY = new Float32Array(BODY),
    lagX = new Float32Array(BODY);
  let swim = 0,
    wound = 0;
  const flex = (m: HullMotion) => {
    swim += m.dt * (m.pace * 2.4 + m.boost * 4.5);
    wound += m.dt * (0.5 + m.pace * 2.2 + m.boost * 5);
    const ph = m.t * 1.7 + swim,
      turn = m.steer * -0.15 - m.turn * 0.05,
      lift = m.rise * 0.09,
      follow = Math.min(1, m.dt * 9),
      reach = 1 - m.boost * 0.45; // it straightens out when it surges
    // the head leads: it looks into a turn at once, and the neck holds it high
    neck.forEach((j, i) =>
      j.rotation.set(
        [0.2, 0.17, 0.02][i] + lift * 0.9 + Math.sin(ph * 0.5 - i * 0.5) * 0.02,
        turn * 0.55 + Math.sin(ph - 0.6 + i * 0.5) * 0.045 * reach,
        turn * -0.3,
      ),
    );
    head.rotation.set(-0.36 + lift * 0.5 + Math.sin(ph * 0.5 + 1) * 0.03, turn * 0.6 - Math.sin(ph + 0.9) * 0.06 * reach, turn * -0.5);
    jaw.rotation.x = -0.1 - Math.max(0, Math.sin(m.t * 0.9)) * 0.06 - m.boost * 0.42;
    // the turn runs down the body a plate at a time, on top of the wave it swims with
    let inY = turn,
      inX = lift;
    body.forEach((j, i) => {
      lagY[i] += (inY - lagY[i]) * follow;
      lagX[i] += (inX - lagX[i]) * follow;
      inY = lagY[i];
      inX = lagX[i];
      const f = i / (BODY - 1),
        amp = (0.1 + f * 0.22) * reach;
      j.rotation.set(
        (i < 5 ? 0 : i < 10 ? -0.03 : -0.045) + lagX[i] + Math.sin(ph * 0.55 - i * 0.34 + 2) * (0.05 + f * 0.1) * reach,
        lagY[i] * 1.3 + Math.sin(ph - i * 0.42) * amp,
        Math.cos(ph - i * 0.42) * 0.05,
      );
    });
    tip.rotation.set(Math.sin(ph * 0.55 - 3) * 0.2, lagY[BODY - 1] * 2 + Math.sin(ph - BODY * 0.42) * 0.3, 0);
    for (const w of whiskers)
      w.links.forEach((j, i) =>
        j.rotation.set(
          (i ? 0.06 : -0.08) + Math.sin(ph * 0.8 - i * 0.9 + w.k) * 0.1 + lift,
          w.k * (i ? -0.2 : 0.62) * (1 - m.pace * 0.25 - m.boost * 0.3) + Math.sin(ph * 1.3 - i * 1.1 + w.k * 2) * 0.13 + turn * (i + 1) * 0.6,
          0,
        ),
      );
    for (const f of fins) {
      f.far.rotation.set(Math.sin(ph * 0.8 + f.k - 1.1) * 0.16, f.k * Math.sin(ph * 0.8 - 1.3) * 0.22 + turn * 1.2, f.k * Math.sin(ph * 0.8 - 1.1) * 0.3 * reach);
      f.g.rotation.set(
        Math.sin(ph * 0.8 + f.k) * 0.08 + m.rise * 0.2,
        f.k * (-0.32 * m.pace - 0.3 * m.boost) + turn * 0.6,
        f.k * (0.1 + Math.sin(ph * 0.8) * 0.2 * reach) + turn * -0.8,
      );
    }
    pearl.tilt.rotation.set(0.28 + Math.sin(m.t * 0.6) * 0.06 + m.rise * 0.2, 0.3 + turn * 1.4, 0);
    pearl.spin.rotation.z = wound * 0.6;
    moon.tilt.rotation.set(-0.42 + Math.sin(m.t * 0.5) * 0.08, -0.32 + turn, 0);
    moon.spin.rotation.z = -wound * 1.15;
    pearl.spin.scale.setScalar(1 + m.boost * 0.1);
  };
  // it breathes its beam, so the gun is wherever its mouth comes to rest
  flex({ t: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, dt: 0 });
  y.group.updateMatrixWorld(true);
  const mouth = new THREE.Vector3(0, -0.08, -1.45).applyMatrix4(head.matrixWorld);
  return y.done([0.05, mouth.y, mouth.z], flex);
}

/* ---------- Dragonfly ---------- */
function dragonfly(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    MOSS = 0x2f7a4d,
    DEEP = 0x174444,
    SAND = 0xe8d9b0;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -3.35, w: 0.22, h: 0.22, y: 0.0 },
        { z: -3.0, w: 0.48, h: 0.42, y: 0.04 },
        { z: -2.45, w: 0.36, h: 0.32, y: 0.06 },
        { z: -2.1, w: 0.62, h: 0.58, y: 0.12, p: 2.4 },
        { z: -1.1, w: 0.84, h: 0.78, y: 0.16, p: 2.4, drop: 0.85 },
        { z: -0.2, w: 0.72, h: 0.62, y: 0.12, p: 2.3 },
        { z: 0.35, w: 0.36, h: 0.34, y: 0.08 },
      ],
      16,
      mottled((i, a) => (a > 0.56 && a < 0.96 ? SAND : i === 3 || i === 5 ? DEEP : MOSS)),
    );
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.44, 1), M(k * 0.4, 0.18, -3.1, 0, 0, 0, 0.95, 1.05, 1.15), 0xffffff);
      b.gold.add(new THREE.TorusGeometry(0.44, 0.05, 5, 14), M(k * 0.36, 0.16, -2.84, 0, k * 0.5, 0), 0xffffff);
      blade(b.gold, 0.8, 0.12, 0.05, 0xffffff, M(k * 0.16, -0.12, -3.3, 0.2, Math.PI - k * 0.24)); // jaws
      b.glow.add(box(0.05, 0.05, 1.3), M(k * 0.56, 0.66, -1.05, 0.02, k * 0.1), 0xffffff);
      b.gold.add(box(0.1, 0.12, 1.6), M(k * 0.3, 0.84, -1.05, 0.03), 0xffffff);
      for (let i = 0; i < 3; i++)
        blade(b.gold, 1.05, 0.13, 0.07, 0xffffff, M(k * 0.42, -0.42, -1.9 + i * 0.55, 0.42, k * (0.55 - i * 0.14)), -0.15);
      b.gold.add(new THREE.TorusGeometry(0.24, 0.05, 5, 10), M(k * 0.52, 0.0, 0.12), 0xffffff);
      y.vent(k, 0.52, 0.0, 0.16, 0.72);
    }
    // the core sits in the hump between the wings
    b.gem.add(new THREE.IcosahedronGeometry(0.4, 1), M(0, 0.86, -1.05, 0, 0, 0, 0.72, 0.6, 1.9), 0xffffff);
  });
  const wings = sides.flatMap(k =>
    [0, 1].map(n => {
      const g = y.hinge(k * 0.42, 0.74, n ? -0.55 : -1.55);
      y.piece(g, b => {
        const L = n ? 3.7 : 4.1,
          at = M(0, 0, 0, 0, (k * Math.PI) / 2);
        blade(b.film, L, n ? 1.35 : 1.05, 0.025, n ? 0xd9ffd0 : 0xffffff, at, 0.1, 0.66);
        // gold vein along the leading edge, cross veins, and a bright cell near the tip
        b.gold.add(cyl(0.025, 0.07, L * 0.95, 5), M((k * L) / 2, 0.05, n ? -0.32 : -0.26, 0, 0, (k * -Math.PI) / 2), 0xffffff);
        for (let i = 0; i < 4; i++)
          b.gold.add(box(0.03, 0.03, 0.42 + i * 0.13), M(k * L * (0.22 + i * 0.15), 0.05, 0.05), 0xffffff);
        b.glow.add(box(0.42, 0.05, 0.13), M(k * L * 0.86, 0.1, -0.16), 0xffffff);
      });
      return { k, n, g };
    }),
  );
  const tail: THREE.Group[] = [];
  let hold: THREE.Object3D = y.group;
  for (let i = 0; i < 7; i++) {
    const j = y.hinge(0, i ? 0 : 0.1, i ? 0.72 : 0.3, hold),
      r = 0.27 - i * 0.014 + (i > 4 ? 0.05 : 0);
    y.piece(j, b => {
      b.paint.add(new THREE.CylinderGeometry(r * 0.86, r, 0.68, 8).rotateX(Math.PI / 2), M(0, 0, 0.34), i % 2 ? DEEP : MOSS, {
        jitter: 0.08,
      });
      b.gold.add(new THREE.TorusGeometry(r, 0.035, 4, 10), M(0, 0, 0.02), 0xffffff);
      if (i % 2 === 0) b.glow.add(box(0.05, 0.05, 0.4), M(0, r * 0.94, 0.34), 0xffffff);
      if (i === 6) {
        for (const k of sides) blade(b.gold, 0.9, 0.16, 0.06, 0xffffff, M(k * 0.1, 0, 0.6, 0, k * 0.34));
        b.glow.add(new THREE.OctahedronGeometry(0.15, 0), M(0, 0, 0.86, 0, 0, 0, 1, 1, 2), 0xffffff);
      }
    });
    tail.push(j);
    hold = j;
  }
  return y.done([0.3, -0.1, -3.7], m => {
    const flick = 0.09 + m.boost * 0.1;
    for (const w of wings) {
      const beat = Math.sin(m.t * 58 + w.n * 1.9) * flick;
      w.g.rotation.set(
        m.rise * 0.2,
        w.k * (w.n ? 0.2 - m.boost * -0.34 : -0.16 + m.boost * 0.3) * -1,
        w.k * ((w.n ? -0.02 : 0.27) + beat + m.steer * w.k * 0.12),
      );
    }
    tail.forEach((j, i) =>
      j.rotation.set(
        (i ? -0.035 : -0.04) + Math.sin(m.t * 1.8 - i * 0.5) * 0.02 + m.rise * 0.07 + m.boost * 0.035,
        m.steer * -0.09 - m.turn * 0.025 + Math.sin(m.t * 1.3 - i * 0.4) * 0.02,
        0,
      ),
    );
  });
}

export const RELICS: Record<ChassisId, (m: HullMaterials) => Hull> = {
  interceptor: kestrel,
  vanguard: scarab,
  phantom: manta,
  orrery,
  dragonfly,
  needle: needleRelic,
};
