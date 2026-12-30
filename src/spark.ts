/* SKYHENGE GUARDIANS / spark.ts
   The Spark: a lightning rod that flies. A slim faceted hull, cut like a gem, carries four sabre vanes set in an X. The tips of
   each pair curl toward each other, and lightning jumps the gap between them. At the stern a crystal hangs in four gold claws,
   where another ship would have an engine.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { clamp, seeded } from './config';
import { inscribe, strokes } from './runes';
import { HULLS } from './carvings';
import { M, box, loft } from './world';
import { Yard, blade, panel, sides } from './yard';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';
import type { Chord } from './yard';

const WHITE = 0xffffff,
  CREAM = 0xf3e9cf,
  LEAF = 0x2f9a5c,
  PINE = 0x17534a,
  _Z = new THREE.Vector3(0, 0, 1),
  _Y = new THREE.Vector3(0, 1, 0),
  CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A place, with +z turned to point along `d`. */
const toward = (p: THREE.Vector3, d: THREE.Vector3) =>
  new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, d.clone().normalize())).setPosition(p);
/** A bar from `a` to `c`, `r0` thick at `a` and `r1` at `c`. */
const rod = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number, n = 5) => {
  const d = c.clone().sub(a);
  to.add(new THREE.CylinderGeometry(r1, r0, d.length(), n).rotateX(Math.PI / 2), toward(a.clone().add(c).multiplyScalar(0.5), d), WHITE);
};

/** A vane from root to tip: how far out, leading edge, trailing edge, thickness, and how far it stands away from its pair. It
    goes out straight, turns a corner at the third chord, and reaches back toward its pair. */
const VANE: readonly Chord[] = [
  [0, -1.2, 0.55, 0.26, 0],
  [1.5, -0.4, 0.74, 0.19, 0.78],
  [1.78, -0.14, 0.86, 0.18, 0.8],
  [2.62, 1.35, 1.8, 0.07, 0.42],
];

export function sparkCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'facet'),
    rand = seeded(41),
    hull = y.hinge(0, 0.1, 0);
  hull.scale.setScalar(0.95);
  y.piece(hull, b => {
    // four long facets that meet in a ridge along the back, the keel and both sides
    loft(
      b.paint,
      [
        { z: -4.3, w: 0.03, h: 0.03, p: 1.15 },
        { z: -2.9, w: 0.3, h: 0.25, p: 1.15 },
        { z: -1.3, w: 0.62, h: 0.52, p: 1.2 },
        { z: 0.1, w: 0.6, h: 0.52, p: 1.2 },
        { z: 1.1, w: 0.4, h: 0.38, p: 1.25 },
        { z: 1.5, w: 0.26, h: 0.26, p: 1.3 },
      ],
      16,
      (c, i, j) => c.setHex(i === 0 ? LEAF : j < 8 ? (i === 4 ? PINE : CREAM) : PINE),
    );
    // the canopy is one more cut in the stone
    loft(
      b.gem,
      [
        { z: -2.75, w: 0.04, h: 0.04, y: 0.24, p: 1.2 },
        { z: -1.75, w: 0.27, h: 0.32, y: 0.32, p: 1.2 },
        { z: -0.75, w: 0.27, h: 0.3, y: 0.4, p: 1.2 },
        { z: 0.15, w: 0.04, h: 0.04, y: 0.48, p: 1.2 },
      ],
      8,
      c => c.setHex(WHITE),
    );
    for (const k of sides) {
      rod(b.gold, V(k * 0.02, 0.27, -2.8), V(k * 0.3, 0.33, -1.7), 0.02, 0.035);
      rod(b.gold, V(k * 0.3, 0.33, -1.7), V(k * 0.02, 0.5, 0.2), 0.035, 0.03);
      // gold along the side ridges
      rod(b.gold, V(k * 0.03, 0, -4.2), V(k * 0.3, 0, -2.9), 0.02, 0.035);
      rod(b.gold, V(k * 0.3, 0, -2.9), V(k * 0.62, 0, -1.3), 0.035, 0.05);
      rod(b.gold, V(k * 0.62, 0, -1.3), V(k * 0.6, 0, 0.1), 0.05, 0.05);
      rod(b.gold, V(k * 0.6, 0, 0.1), V(k * 0.28, 0, 1.45), 0.05, 0.05);
      // runes cut in the flanks behind the canopy
      inscribe(b.glow, HULLS.flanks[+(k > 0)], M(k * 0.24, 0.36, 0.77, 0.1, 0, k * -0.8).multiply(M(0, 0, 0, -Math.PI / 2)), { size: 0.115, down: true, deep: 0.03 });
    }
    // a band where the nose begins
    b.gold.add(new THREE.TorusGeometry(1, 0.1, 4, 4), M(0, 0, -2.88, 0, 0, 0, 0.32, 0.27, 0.6), WHITE);
    rod(b.gold, V(0, 0.5, 0.15), V(0, 0.28, 1.45), 0.045, 0.045);
    // a stone block where each vane is let into the hull
    for (const k of sides)
      for (const h of sides) b.paint.add(box(0.34, 0.3, 1.5), M(k * 0.42, h * 0.27, -0.3, 0, k * 0.04, k * h * 0.6), h > 0 ? CREAM : PINE, { jitter: 0.04 });
    // a square gold collar at the stern, with a tooth at each corner to hold the crystal
    b.gold.add(new THREE.TorusGeometry(0.36, 0.085, 4, 4), M(0, 0, 1.46), WHITE);
    for (let i = 0; i < 4; i++) {
      const c = Math.cos((i * Math.PI) / 2),
        n = Math.sin((i * Math.PI) / 2);
      blade(b.gold, 0.75, 0.17, 0.1, WHITE, toward(V(c * 0.38, n * 0.38, 1.4), V(c * -0.12, n * -0.12, 0.75)), 0, 0.25);
    }
  });
  const core = y.hinge(0, 0, 1.85, hull);
  y.piece(core, b => {
    b.gem.add(new THREE.OctahedronGeometry(0.29, 0), M(0, 0, 0, 0, 0, 0, 1, 1, 2.9), WHITE);
    b.glow.add(new THREE.OctahedronGeometry(0.23, 0), M(0, 0, 0.14, 0, 0, Math.PI / 4, 1, 1, 2.6), WHITE);
  });

  const vanes = sides.flatMap(k =>
    ([1, -1] as const).map(h => {
      const size = h > 0 ? 1 : 0.88,
        g = y.hinge(k * 0.36, h * 0.2, h > 0 ? -0.1 : 0.05, hull),
        curve = VANE.map(([x, l, t, d, a]): Chord => [x, l, t, d, a * h]);
      g.scale.setScalar(size);
      y.piece(g, b => {
        for (let i = 0; i < 3; i++) {
          const p = curve[i],
            q = curve[i + 1];
          if (i < 2) panel(b.paint, k, p, q, i ? LEAF : CREAM, PINE);
          else panel(b.gem, k, p, q, WHITE, WHITE); // past the corner the vane is all crystal
          rod(b.gold, V(k * p[0], p[4], p[1]), V(k * q[0], q[4], q[1]), i < 2 ? 0.055 : 0.05, i < 2 ? 0.055 : 0.03);
        }
        // one long pane of aether glass behind the vane
        for (const [x0, h0, z0, x1, h1, z1, w] of [
          [0.3, 0.17, 0.5, 1.6, 0.8, 0.7, 0.4],
          [1.6, 0.8, 0.7, 2.6, 0.43, 1.68, 0.36],
        ])
          panel(b.film, k, [x0, z0, z0 + w, 0.02, h * h0], [x1, z1, z1 + w, 0.02, h * h1], WHITE, WHITE);
        // it is laid in three stones: gold in the joints, a rune cut in the middle one, a thicker band at the corner
        const on = (x: number, z: number, up = 0) => V(k * x, h * (0.52 * x + up), z); // a point over the vane's flat
        for (const [x, l, m, t] of [
          [0.62, -0.84, -0.14, 0.62],
          [1.14, -0.56, 0.0, 0.68],
        ]) {
          rod(b.gold, on(x, l, 0.01), on(x, m, 0.21), 0.03, 0.03, 4);
          rod(b.gold, on(x, m, 0.21), on(x, t, 0.01), 0.03, 0.03, 4);
        }
        rod(b.gold, V(k * 1.5, h * 0.8, -0.4), V(k * 1.5, h * 0.98, 0.04), 0.05, 0.05, 4);
        rod(b.gold, V(k * 1.5, h * 0.98, 0.04), V(k * 1.5, h * 0.8, 1.05), 0.05, 0.05, 4);
        const cut = (x0: number, z0: number, x1: number, z1: number) => rod(b.glow, on(x0, z0, 0.21 - z0 * 0.22), on(x1, z1, 0.21 - z1 * 0.22), 0.035, 0.035, 4);
        // read from behind, left to right and the upper two first; the under side is seen from under
        for (const [x0, y0, x1, y1] of strokes(HULLS.vanes[(h > 0 ? 0 : 2) + +(k > 0)])) cut(0.89 + k * x0 * 0.2, 0.2 - y0 * 0.18, 0.89 + k * x1 * 0.2, 0.2 - y1 * 0.18);
        // the electrode
        const tip = curve[3];
        blade(b.gold, 0.85, 0.2, 0.11, WHITE, toward(V(k * (tip[0] - 0.06), tip[4], tip[1] - 0.05), V(k * 0.2, -h * 0.3, 0.75)), 0, 0.3);
      });
      if (h > 0) y.vent(k, 2.6, 0.42, 1.8, 0.4, g);
      return { k, h, g, tip: V(k * 2.75, h * 0.11, 2.05).multiplyScalar(size) };
    }),
  );
  // three jagged bolts for each gap, a unit long. One shows at a time, and the next takes its place
  const arcs = sides.map(k => {
    const g = y.hinge(0, 0, 0, hull),
      forks = [0, 1, 2].map(n => {
        const f = y.hinge(0, 0, 0, g);
        y.piece(f, b => {
          let a = V(0, 0, 0);
          for (let i = 1; i <= 7; i++) {
            const amp = i === 7 ? 0 : 0.13,
              c = V((rand() - 0.5) * 2 * amp, i / 7, (rand() - 0.5) * 2 * amp);
            rod(b.glow, a, c, 0.032, 0.032, 3);
            if (i === 3 + n) rod(b.glow, c, c.clone().add(V(0.16, 0.14, 0.12)), 0.026, 0.004, 3);
            a = c;
          }
        });
        return f;
      });
    return { k, g, forks, up: vanes.find(v => v.k === k && v.h > 0)!, low: vanes.find(v => v.k === k && v.h < 0)!, next: 0, on: 0 };
  });
  const p = new THREE.Vector3(),
    q = new THREE.Vector3();
  let turn = 0;
  return y.done([0.3, -0.05, -3.4], m => {
    turn += m.dt * (1.2 + m.pace * 2 + m.boost * 7);
    core.rotation.z = turn;
    const open = 0.06 - m.pace * 0.03 - m.boost * 0.1;
    for (const v of vanes) {
      const lean = m.steer * v.k;
      v.g.rotation.set(
        m.rise * 0.12,
        v.k * -(m.boost * 0.34 + m.pace * 0.06) + m.drift * v.h * 0.1,
        v.k * v.h * (open + Math.sin(m.t * 1.5 + v.h) * 0.015 + v.h * lean * 0.14),
      );
      v.g.updateMatrix();
    }
    for (const a of arcs) {
      p.copy(a.low.tip).applyEuler(a.low.g.rotation).add(a.low.g.position);
      q.copy(a.up.tip).applyEuler(a.up.g.rotation).add(a.up.g.position).sub(p);
      const gap = q.length();
      a.g.position.copy(p);
      a.g.quaternion.setFromUnitVectors(_Y, q.divideScalar(gap));
      a.g.scale.set(1, gap, 1);
      a.next -= m.dt;
      if (a.next <= 0) {
        a.next = CALM ? 1.6 : 0.07 + Math.random() * 0.09 * (1 - clamp(m.boost, 0, 1) * 0.5);
        a.on = (a.on + 1) % 3;
        a.forks.forEach((f, i) => {
          f.visible = i === a.on;
          f.rotation.y = Math.random() * 6.28;
        });
      }
    }
  });
}
