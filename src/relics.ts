/* SKYHENGE GUARDIANS / relics.ts
   The second skin of each skiff, earned by beating the Void Titan in it: relics of whoever raised the islands.
     Arrow   Redtail    a hawk whose carved feathers are spikes (redtail.ts)
     Hammer  Ringback   a stone sea turtle that rows with its flippers and carries a henge on its shell
     Shadow  Nightfin   a ray that ripples through the air
     Halo    Starscale  a dragon of the night sky that swims, with a pearl and a moon in orbit (starscale.ts)
     Spark   Glasswing  a dragonfly with wings of stained glass (glasswing.ts)
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp } from './config';
import { GeoBatch, M, box, loft } from './world';
import { layerOf } from './hulls';
import { Yard, blade, facets, mottled, panel, sides, toward } from './yard';
import { glasswing } from './glasswing';
import { needleRelic } from './needle';
import { foxRelic } from './fox';
import { redtail } from './redtail';
import { starscale } from './starscale';
import type { ChassisId, Hull, HullMaterials } from './types';
import type { Chord, Paint } from './yard';

/* ---------- Ringback ---------- */
/** A sea turtle of carved stone that carries a henge on its back. It is built so that something is always moving where the
    player looks, which is from behind and above: the fore flippers row in long slow strokes that run out to their tips,
    the hind ones paddle and steer, the tail sways, and the trilithons ride round the crystal on its shell. Charging, it
    pulls its head in under the shell and lays its flippers back, and the stones lean out as their ring spins up. */
function ringback(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'scute'),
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
        b.paint.hide = layerOf('stone');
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

  // Both rhythms are counted up a frame at a time, never the clock times a rate that changes (see docs/traps.md).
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

/* ---------- Nightfin ---------- */
function nightfin(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'ray'),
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
  // once the Shadow began to glide, because a glide is eight seconds of speed changing.
  let w = 0;
  const whole = y.done([0.34, -0.06, -3.9], m => {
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
  const [l, r] = wings.map(w => w.joints);
  return { ...whole, joints: { core: y.group, wings: [l[0], r[0]], fores: [l[1], r[1]], hands: [l[2], r[2]], arms: tail } };
}

export const RELICS: Record<ChassisId, (m: HullMaterials) => Hull> = {
  interceptor: redtail,
  vanguard: ringback,
  phantom: nightfin,
  orrery: starscale,
  dragonfly: glasswing,
  needle: needleRelic,
  shard: foxRelic,
};
