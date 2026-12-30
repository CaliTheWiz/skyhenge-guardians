/* SKYHENGE GUARDIANS / glasswing.ts
   Glasswing, the Spark's relic skin: a dragonfly with wings of stained glass. Only a skin: nothing here changes how the ship
   flies, shoots or gets hit.
   Each wing is a net of gold veins with a pane of coloured glass in every cell, cut in three lengths so it bends as it
   beats. The two pairs beat against each other, as a dragonfly's do. The body is a chain of ten rings that swings and curls.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { hash2, lerp } from './config';
import { M, box, loft } from './world';
import { Yard, blade, sides } from './yard';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';

const WHITE = 0xffffff,
  PINE = 0x12564f,
  NIGHT = 0x123a5c,
  JADE = 0x2f9a6a,
  AMBER = 0xe8a53a,
  AQUA = 0x27a5b8,
  _Z = new THREE.Vector3(0, 0, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const toward = (p: THREE.Vector3, d: THREE.Vector3) =>
  new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, d.clone().normalize())).setPosition(p);
/** A thin three-sided bar: the lead between two panes. */
const vein = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1 = r0, n = 3) => {
  const d = c.clone().sub(a);
  to.add(new THREE.CylinderGeometry(r1, r0, d.length(), n, 1, n < 4).rotateX(Math.PI / 2), toward(a.clone().add(c).multiplyScalar(0.5), d), WHITE);
};

/** The shape of a wing seen from above, for `s` from the root (0) to the tip (1). */
export interface Plan {
  L: number;
  chord: number;
  /** Where it is widest. */
  belly: number;
  root: number;
}
const FORE: Plan = { L: 4.15, chord: 1.12, belly: 0.62, root: 0.2 },
  HIND: Plan = { L: 3.85, chord: 1.6, belly: 0.36, root: 0.34 };
const edges = (p: Plan, s: number): [number, number] => {
  const t = Math.max(0, (s - 0.78) / 0.22),
    lead = -0.14 - Math.sin(s * Math.PI) * 0.07 + t * t * 0.34,
    q = s < p.belly ? s / p.belly : (s - p.belly) / (1 - p.belly),
    wide = s < p.belly ? lerp(p.root, 1, Math.sin((q * Math.PI) / 2)) : Math.sqrt(Math.max(0, 1 - q ** 2.6));
  return [lead, Math.max(lead, -0.14 + p.chord * wide)];
};
/** Where a wing is hinged, as parts of its length. */
const CUTS = [0, 0.3, 0.63, 1],
  /** How far in from the leading edge the net begins: in front of it runs a strip of long panes. */
  STRIP = 0.17,
  // the glow of the ship tints its glass, so this takes the tint out again and lets each pane have a colour of its own
  TINT = [0.445, 1, 0.37],
  GLASS = [0xf0a02c, 0xd6d93a, 0x4fd35c, 0x16c7a2, 0x149fd8, 0x2f62d8].map(h => new THREE.Color(h)),
  ROSE = new THREE.Color(0xe8487a);
type Spot = readonly [x: number, z: number];
/** What is left of a shape on the near side of the line halfway from `a` to `c`: cut by every neighbour in turn, a shape
    becomes the cell of a net. */
const nearer = (shape: readonly Spot[], a: Spot, c: Spot): Spot[] => {
  const side = (p: Spot) => (p[0] - (a[0] + c[0]) / 2) * (c[0] - a[0]) + (p[1] - (a[1] + c[1]) / 2) * (c[1] - a[1]);
  return shape.flatMap((p, i) => {
    const q = shape[(i + 1) % shape.length],
      u = side(p),
      v = side(q),
      cut: Spot = [lerp(p[0], q[0], u / (u - v)), lerp(p[1], q[1], u / (u - v))];
    return u <= 0 ? (v > 0 ? [p, cut] : [p]) : v <= 0 ? [cut] : [];
  });
};

/** One wing on hinge `at`, in three lengths. Returns their joints, root first. */
export function glassWing(y: Yard, k: number, plan: Plan, at: readonly [number, number, number], seed: number) {
  const c = new THREE.Color(),
    joints: THREE.Group[] = [];
  let hold = y.group,
    from = 0;
  for (let j = 0; j < 3; j++) {
    const s0 = CUTS[j],
      s1 = CUTS[j + 1],
      x0 = s0 * plan.L,
      g = j ? y.hinge(k * (x0 - from), 0, 0, hold) : y.hinge(k * at[0], at[1], at[2]);
    g.rotation.order = 'ZYX'; // twist about the wing's own length first, then sweep, then beat
    from = x0;
    const spot = (s: number, f: number): Spot => {
        const [l, t] = edges(plan, s);
        return [s * plan.L - x0, lerp(l, t, f)];
      },
      P = (p: Spot, up = 0) => V(k * p[0], up, p[1]);
    y.piece(g, b => {
      /** One pane, raised a little in the middle like a cut stone, so its facets catch the light one after another. */
      const pane = (shape: readonly Spot[], h: number) => {
        const mx = shape.reduce((n, p) => n + p[0], 0) / shape.length,
          mz = shape.reduce((n, p) => n + p[1], 0) / shape.length,
          // amber at the root, through green, to deep blue at the tips and the trailing edge, with a rose pane here and there
          hue = Math.min(GLASS.length - 1.01, Math.max(0, ((mx + x0) / plan.L) * 4.6 + mz * 0.9 - 0.5 + (h - 0.5) * 1.6)),
          n = Math.floor(hue);
        c.copy(GLASS[n]).lerp(GLASS[n + 1], hue - n);
        if (h > 0.93) c.copy(ROSE);
        c.multiplyScalar(0.85 + ((h * 7) % 1) * 0.5);
        c.setRGB(c.r / TINT[0], c.g / TINT[1], c.b / TINT[2]);
        shape.forEach((p, i) => b.film.tri(P(p), P(shape[(i + 1) % shape.length]), P([mx, mz], 0.05), c));
      };
      const steps = Array.from({ length: 7 }, (_, i) => lerp(s0, s1, i / 6)),
        front = steps.map(s => spot(s, 0)),
        inner = steps.map(s => spot(s, STRIP)),
        back = steps.map(s => spot(s, 1));
      // the strip along the leading edge
      for (let i = 0; i < 6; i += 2) {
        const cell = [front[i], front[i + 1], front[i + 2], inner[i + 2], inner[i + 1], inner[i]];
        if (j === 2 && i === 2) {
          // the spot every dragonfly has near the tip, burning
          c.setHex(WHITE);
          for (const up of [0.03, -0.03])
            for (let q = 1; q < 5; q++) {
              b.glow.tri(P(cell[0], up), P(cell[q], up), P(cell[q + 1], up), c);
              b.glow.tri(P(cell[0], up), P(cell[q + 1], up), P(cell[q], up), c);
            }
        } else pane(cell, hash2(i + seed, j * 3.1));
        if (i) vein(b.gold, P(front[i]), P(inner[i]), 0.02);
      }
      for (let i = 0; i < 6; i++) {
        vein(b.gold, P(front[i]), P(front[i + 1]), lerp(0.075, 0.03, steps[i]), lerp(0.075, 0.03, steps[i + 1]), 5);
        vein(b.gold, P(inner[i]), P(inner[i + 1]), 0.024);
        vein(b.gold, P(back[i]), P(back[i + 1]), 0.026);
      }
      // the net: seeds scattered over the rest, closer together toward the trailing edge, each with the cell nearest to it
      const field = [...inner, ...back.slice(0, j === 2 ? 6 : 7).reverse()],
        seeds: Spot[] = [];
      for (let u = 0; u < 5; u++) {
        const rows = u % 2 ? 3 : 4;
        for (let r = 0; r < rows; r++) {
          const s = lerp(s0, s1, (u + 0.5 + (hash2(u * 3.3 + seed, r * 7.1 + j) - 0.5) * 0.6) / 5),
            f = 1 - ((rows - r - 0.5 + (hash2(u + seed * 2.7, r * 3.9 + j * 5) - 0.5) * 0.5) / rows) ** 1.15;
          seeds.push(spot(s, lerp(STRIP, 1, f)));
        }
      }
      seeds.forEach((a, i) => {
        let shape = field;
        for (const o of seeds) if (o !== a) shape = nearer(shape, a, o);
        if (shape.length < 3) return;
        pane(shape, hash2(i * 3.7 + seed, j * 5.3 + 1));
        shape.forEach((p, n) => {
          // an edge as far from this seed as from a later one is a vein between two panes; draw it once
          const q = shape[(n + 1) % shape.length],
            m: Spot = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
            far = (e: Spot) => Math.hypot(e[0] - m[0], e[1] - m[1]);
          if (seeds.some((o, t) => t > i && Math.abs(far(o) - far(a)) < 1e-4)) vein(b.gold, P(p), P(q), 0.018);
        });
      });
      if (j) vein(b.gold, P(inner[0]), P(back[0]), 0.024);
    }, ['film']);
    joints.push(g);
    hold = g;
  }
  return joints;
}

export function glasswing(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'chitin');
  /* ---- thorax ---- */
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -2.05, w: 0.2, h: 0.2, y: 0.12 },
        { z: -1.8, w: 0.42, h: 0.42, y: 0.16 },
        { z: -1.2, w: 0.62, h: 0.68, y: 0.2, p: 2.2 },
        { z: -0.5, w: 0.58, h: 0.66, y: 0.2, p: 2.2 },
        { z: 0.1, w: 0.36, h: 0.4, y: 0.16 },
        { z: 0.4, w: 0.2, h: 0.22, y: 0.12 },
      ],
      16,
      (c, i, j) => c.setHex(j > 1 && j < 6 ? PINE : j > 9 && j < 14 ? AQUA : JADE).multiplyScalar(0.94 + hash2(i, j) * 0.12),
    );
    for (const k of sides) {
      b.gold.add(box(0.09, 0.1, 1.25), M(k * 0.26, 0.86, -0.85, 0.03, k * 0.06), WHITE);
      b.glow.add(box(0.05, 0.05, 0.9), M(k * 0.52, 0.55, -0.85, 0, k * 0.04), WHITE);
      // slanted stripes down the flanks, the mark of a hawker dragonfly
      for (const z of [-1.5, -0.8]) blade(b.paint, 1.05, 0.26, 0.05, AMBER, toward(V(k * 0.56, 0.6, z + 0.35), V(k * 0.03, -1, -0.45)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)), 0, 0.5);
      // legs folded into a basket under the chest
      for (let i = 0; i < 3; i++) {
        const hip = V(k * 0.32, -0.32, -1.5 + i * 0.42),
          knee = V(k * (0.72 - i * 0.06), -0.72, -1.55 + i * 0.6),
          foot = V(k * 0.24, -1.0, -1.25 + i * 0.72);
        vein(b.gold, hip, knee, 0.05, 0.04, 5);
        vein(b.gold, knee, foot, 0.04, 0.015, 5);
      }
    }
    // the core, set in the back between the wings
    b.gem.add(new THREE.IcosahedronGeometry(0.3, 1), M(0, 0.86, -0.85, 0, 0, 0, 0.6, 0.55, 1.9), WHITE);
  }, ['paint']);

  /* ---- head: nearly all eyes ---- */
  const head = y.hinge(0, 0.16, -2.0);
  y.piece(head, b => {
    b.paint.add(new THREE.IcosahedronGeometry(0.36, 1), M(0, -0.04, -0.34, 0, 0, 0, 1, 0.95, 0.95), JADE);
    b.paint.add(new THREE.IcosahedronGeometry(0.2, 1), M(0, -0.16, -0.66, 0, 0, 0, 1.2, 0.8, 0.8), AMBER);
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.46, 2), M(k * 0.36, 0.1, -0.4, 0, k * -0.3, k * 0.35, 0.85, 1.05, 1.1), WHITE);
      b.gold.add(new THREE.TorusGeometry(0.43, 0.045, 5, 16), M(k * 0.33, 0.06, -0.2, 0, k * 0.55), WHITE);
      blade(b.gold, 0.42, 0.12, 0.06, WHITE, toward(V(k * 0.12, -0.24, -0.72), V(k * -0.1, -0.35, -1)), 0);
      vein(b.gold, V(k * 0.1, 0.3, -0.68), V(k * 0.34, 0.62, -1.1), 0.025, 0.01);
    }
  }, ['paint', 'gem']);

  const wings = sides.flatMap(k => [
    { k, n: 0, j: glassWing(y, k, FORE, [0.3, 0.74, -1.3], 1) },
    { k, n: 1, j: glassWing(y, k, HIND, [0.3, 0.68, -0.6], 7) },
  ]);

  /* ---- the long body ---- */
  const RINGS = 10,
    girth = (i: number) => [0.27, 0.3, 0.25, 0.2, 0.18, 0.18, 0.19, 0.23, 0.26, 0.22, 0.1][i],
    LONG = 0.43,
    tail: THREE.Group[] = [];
  let hold: THREE.Object3D = y.group;
  for (let i = 0; i < RINGS; i++) {
    const j = y.hinge(0, i ? 0 : 0.12, i ? LONG : 0.3, hold),
      r0 = girth(i),
      r1 = girth(i + 1);
    y.piece(j, b => {
      loft(
        b.paint,
        [
          { z: -0.06, w: r0 * 0.8, h: r0 * 0.8 },
          { z: 0.06, w: r0, h: r0 },
          { z: LONG * 0.55, w: (r0 + r1) * 0.48, h: (r0 + r1) * 0.48 },
          { z: LONG, w: r1 * 1.02, h: r1 * 1.02 },
          { z: LONG + 0.05, w: r1 * 0.8, h: r1 * 0.8 },
        ],
        10,
        (c, s, q) => c.setHex(s === 1 ? (i % 2 ? AQUA : JADE) : q > 5 && q < 9 ? AQUA : i % 2 ? NIGHT : PINE).multiplyScalar(0.94 + hash2(i * 5 + s, q) * 0.12),
      );
      b.gold.add(new THREE.TorusGeometry(r1 * 1.02, 0.03, 4, 10), M(0, 0, LONG), WHITE);
      if (i % 2 === 0) for (const k of sides) b.glow.add(box(0.04, 0.04, LONG * 0.6), M(k * r0 * 0.5, r0 * 0.86, LONG * 0.5, 0, 0, k * -0.5), WHITE);
      if (i === RINGS - 1) {
        // the claspers, and a light between them
        for (const k of sides) blade(b.gold, 0.7, 0.17, 0.06, WHITE, M(k * 0.06, 0.02, LONG, 0, k * 0.3), 0.08);
        b.glow.add(new THREE.OctahedronGeometry(0.12, 0), M(0, 0, LONG + 0.16, 0, 0, 0, 1, 1, 1.8), WHITE);
        for (const k of sides) y.vent(k, 0.08, 0, LONG + 0.1, 0.55, j);
      }
    }, ['paint']);
    tail.push(j);
    hold = j;
  }

  const lagY = new Float32Array(RINGS),
    lagX = new Float32Array(RINGS);
  let w = 0,
    swim = 0;
  const whole = y.done([0.3, -0.1, -3.7], m => {
    // as quick as a screen can show and still show a wing: see the Rubythroat. A slow frame steps at most a third of a beat
    w += Math.min(m.dt * (40 + m.pace * 7 + m.boost * 9), 2.2);
    swim += m.dt * (2.1 + m.pace * 1.6 + m.boost * 3);
    const slack = 1 - m.boost * 0.35;
    for (const { k, n, j } of wings) {
      const ph = w + n * 2.5, // the hind pair is most of a half beat behind, so the four are never all up or all down
        lean = m.steer * k,
        reach = (n ? 0.4 : 0.44) * slack;
      j[0].rotation.set(
        (n ? 0.34 : 0.46) + Math.cos(ph) * 0.2 + m.rise * 0.12, // held with the leading edge high, so the glass faces the player
        k * -((n ? 0.3 : 0.02) + m.boost * (n ? 0.42 : 0.5) + lean * -0.1),
        k * ((n ? 0.06 : 0.26) + Math.sin(ph) * reach + lean * 0.14),
      );
      j[1].rotation.set(Math.cos(ph - 0.5) * 0.1, 0, k * Math.sin(ph - 0.9) * 0.17);
      j[2].rotation.set(Math.cos(ph - 1) * 0.14, 0, k * Math.sin(ph - 1.6) * 0.24);
    }
    head.rotation.set(m.rise * 0.2 + Math.sin(m.t * 0.8) * 0.05, m.steer * -0.4 - m.turn * 0.07 + Math.sin(m.t * 0.57) * 0.09, m.steer * -0.25 + Math.sin(m.t * 0.9) * 0.08);
    // a turn runs down the body ring by ring, on top of the slow curl it always has
    const follow = Math.min(1, m.dt * 14);
    let inY = m.steer * -0.13 - m.turn * 0.035,
      inX = m.rise * 0.07;
    tail.forEach((g, i) => {
      lagY[i] += (inY - lagY[i]) * follow;
      lagX[i] += (inX - lagX[i]) * follow;
      inY = lagY[i];
      inX = lagX[i];
      const f = i / (RINGS - 1);
      g.rotation.set(
        (i < 3 ? 0.05 : -0.03) * slack + lagX[i] + Math.sin(swim - i * 0.45) * (0.025 + f * 0.05) * slack,
        lagY[i] + Math.sin(swim * 0.77 - i * 0.4 + 1) * (0.03 + f * 0.07) * slack,
        0,
      );
    });
  });
  return { ...whole, joints: { core: y.group, head, tail: tail[RINGS - 1], arms: tail } };
}
