/* SKYHENGE WARRIORS / tide.ts
   The Tide and its relic skin, the Inkfin.
     Tide    a pressure ship: a stone bell flying point first, fins at the point, and behind its mouth a pusher plate
             on three struts. Each stroke of the engine slams the plate back, and it rides home while the ship coasts.
     Inkfin  only a skin: a squid, with arms and tentacles that have no joints in them and bend all the way down. A
             squid swims point first with its arms behind it, so what the chase camera sees is what trails.
   Also here: the small tools for building a hull out of rods, sheets and spokes, which drafts.ts shares.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp } from './config';
import { GeoBatch, M, box, loft } from './world';
import { Yard, facets, mottled, panel, sides } from './yard';
import { canopy } from './crafts';
import type { Hull, HullMaterials } from './types';

export type Batches = Record<keyof HullMaterials, GeoBatch>;
export type Shade = readonly (keyof HullMaterials)[];
export const STONE = 0xe4d8ca,
  STONE2 = 0xcfc0b0,
  WHITE = 0xffffff,
  BODY_ONLY: Shade = ['paint'],
  NONE: Shade = [],
  _Z = new THREE.Vector3(0, 0, 1);
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A place, with +z turned to point along `d`. */
export const toward = (p: THREE.Vector3, d: THREE.Vector3) =>
  new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, d.clone().normalize())).setPosition(p);
/** A bar from `a` to `c`, `r0` thick at `a` and `r1` at `c`. */
export const rod = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1: number, hex: number, n = 6) => {
  const d = c.clone().sub(a);
  to.add(new THREE.CylinderGeometry(r1, r0, d.length(), n).rotateX(Math.PI / 2), toward(a.clone().add(c).multiplyScalar(0.5), d), hex);
};
/** A thin sheet between three corners, solid on both faces. */
export const sheet = (to: GeoBatch, p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, hex: number, thick = 0.022) => {
  const n = new THREE.Vector3().crossVectors(q.clone().sub(p), r.clone().sub(p)).normalize().multiplyScalar(thick),
    pts = [p, q, r].flatMap(v => [v.clone().add(n), v.clone().sub(n)]);
  facets(to, pts, [[0, 2, 4], [1, 3, 5], [0, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 5], [4, 5, 0], [5, 0, 1]], hex, 0.05); // prettier-ignore
};
const SOFT = ['paint', 'gold', 'glow'] as const;
/** Where a limb grows from: `a` is which way round the middle it sits, `L` its length and `K` how finely it bends. */
type Root = { readonly a: number; readonly at: THREE.Vector3; readonly L: number; readonly K: number };
/** How a limb is bent at `u` along it (0 at the root, 1 at the tip): `to[0]` leans it away from the middle, `to[1]` round it. */
type Bend = (i: number, u: number, to: [number, number]) => void;
/** Limbs with no joints in them. Each is `fill`ed lying straight along +z from nothing, as any piece is, and from then on
    `bend` lays it along a curve afresh every frame. However many limbs there are they make three meshes, one per material,
    where a chain of hinges makes three per link. Only where the corners are is rewritten: the stone's shading works the
    faces out from that for itself. */
function limbs(y: Yard, mats: HullMaterials, roots: readonly Root[], fill: (b: Batches, i: number) => void) {
  const hold = y.hinge(),
    spans: number[][] = [],
    rest: Float32Array[] = [];
  y.piece(hold, b => {
    roots.forEach((_, i) => {
      const from = SOFT.map(k => b[k].pos.length);
      fill(b, i);
      spans.push(SOFT.flatMap((k, q) => [from[q], b[k].pos.length]));
    });
    for (const k of SOFT) rest.push(Float32Array.from(b[k].pos));
  }, BODY_ONLY);
  const live = SOFT.map(k => {
      const m = hold.children.find(c => (c as THREE.Mesh).material === mats[k]) as THREE.Mesh | undefined;
      if (m) m.frustumCulled = false; // it no longer knows how far it reaches
      return m ? (m.geometry.attributes.position as THREE.BufferAttribute) : null;
    }),
    // the curve, as places along it with the way it runs (T) and the limb's own right (X) and back (Y) at each
    spine = new Float32Array((Math.max(...roots.map(r => r.K)) + 1) * 9),
    to: [number, number] = [0, 0];
  return (bend: Bend) => {
    roots.forEach((r, i) => {
      const { K, L } = r,
        ds = L / K,
        ca = Math.cos(r.a),
        sa = Math.sin(r.a);
      let px = r.at.x,
        py = r.at.y,
        pz = r.at.z;
      for (let n = 0; n <= K; n++) {
        bend(i, n / K, to);
        const cp = Math.cos(to[0]),
          sp = Math.sin(to[0]),
          cy = Math.cos(to[1]),
          sy = Math.sin(to[1]),
          tx = ca * sp * cy - sa * sy,
          ty = sa * sp * cy + ca * sy,
          tz = cp * cy,
          // straight out from the middle, leant with the limb, then squared up against the way the limb runs
          ox = ca * cp,
          oy = sa * cp,
          oz = -sp;
        let xx = oy * tz - oz * ty,
          xy = oz * tx - ox * tz,
          xz = ox * ty - oy * tx;
        const len = Math.hypot(xx, xy, xz) || 1;
        xx /= len;
        xy /= len;
        xz /= len;
        const o = n * 9;
        spine[o] = px;
        spine[o + 1] = py;
        spine[o + 2] = pz;
        spine[o + 3] = xx;
        spine[o + 4] = xy;
        spine[o + 5] = xz;
        spine[o + 6] = ty * xz - tz * xy;
        spine[o + 7] = tz * xx - tx * xz;
        spine[o + 8] = tx * xy - ty * xx;
        px += tx * ds;
        py += ty * ds;
        pz += tz * ds;
      }
      live.forEach((p, q) => {
        if (!p) return;
        const src = rest[q],
          out = p.array as Float32Array;
        for (let v = spans[i][q * 2]; v < spans[i][q * 2 + 1]; v += 3) {
          const f = src[v + 2] / ds,
            n = Math.min(K - 1, Math.max(0, Math.floor(f))),
            t = f - n,
            o = n * 9,
            x = src[v],
            yy = src[v + 1];
          for (let c = 0; c < 3; c++)
            out[v + c] =
              lerp(spine[o + c], spine[o + 9 + c], t) +
              lerp(spine[o + 3 + c], spine[o + 12 + c], t) * x +
              lerp(spine[o + 6 + c], spine[o + 15 + c], t) * yy;
        }
        p.needsUpdate = true;
      });
    });
  };
}
/** A hinge on the rim of a circle whose +y points away from the middle, so that turning it about x splays what it holds. */
export const spoke = (y: Yard, a: number, rx: number, ry: number, h: number, z: number, parent?: THREE.Object3D) => {
  const g = y.hinge(Math.cos(a) * rx, h + Math.sin(a) * ry, z, parent);
  g.rotation.z = a - Math.PI / 2;
  return g;
};

const ease = (t: number) => t * t * (3 - 2 * t),
  /** How far through its stroke the engine is at this point in its beat: it goes all at once in the first fifth, and takes
      the rest to drift open. */
  squeeze = (phase: number) => {
    const s = phase / TAU - Math.floor(phase / TAU);
    return s < 0.2 ? ease(s / 0.2) : s < 0.28 ? 1 : 1 - ease((s - 0.28) / 0.72);
  };
const WINE = 0x8c2f4e,
  ROSE = 0xc9627a,
  INK = 0x2b1d3a,
  BLUSH = 0xf3dfd2;

export function tideCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats);
  y.piece(y.group, b => {
    // the hull is one fluted bell, point first, and the whole back of it is the engine
    loft(
      b.paint,
      [
        { z: -4.1, w: 0.04, h: 0.04, y: 0.1 },
        { z: -3.4, w: 0.25, h: 0.24, y: 0.1, p: 2.2 },
        { z: -2.3, w: 0.52, h: 0.5, y: 0.1, p: 2.2 },
        { z: -1.0, w: 0.76, h: 0.73, y: 0.1, p: 2.2 },
        { z: 0.1, w: 0.94, h: 0.9, y: 0.1, p: 2.2 },
        { z: 0.72, w: 1.08, h: 1.04, y: 0.1, p: 2.2 },
        { z: 0.84, w: 0.9, h: 0.86, y: 0.1 },
        { z: 0.3, w: 0.56, h: 0.54, y: 0.1 },
      ],
      16,
      mottled((i, a) => (i >= 6 || i === 0 ? INK : i === 4 ? BLUSH : a > 0.56 && a < 0.96 ? BLUSH : Math.round(a * 16) % 4 === 2 ? ROSE : WINE)),
    );
    canopy(b.gem, b.gold, 0.6, -2.9, -1.1, 0.3, 0.3);
    b.gold.add(new THREE.ConeGeometry(0.1, 0.8, 5), M(0, 0.1, -4.2, -Math.PI / 2), WHITE);
    b.gold.add(new THREE.TorusGeometry(1.08, 0.07, 5, 26), M(0, 0.1, 0.74, 0, 0, 0, 1, 0.965, 1), WHITE);
    b.gold.add(new THREE.TorusGeometry(0.78, 0.045, 5, 22), M(0, 0.1, -0.9, 0, 0, 0, 1, 0.96, 1), WHITE);
    // gold ribs down the bell, the way a lantern is leaded
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU,
        at = (r: number, z: number) => V(Math.cos(a) * r * 1.04, 0.1 + Math.sin(a) * r, z);
      rod(b.gold, at(0.78, -0.9), at(1.09, 0.72), 0.035, 0.045, WHITE, 5);
    }
    for (const k of sides) {
      b.glow.add(box(0.05, 0.05, 1.5), M(k * 0.62, 0.42, -1.7, 0.02, k * -0.17), WHITE);
      y.vent(k, 0.04, 0.1, 0.62, 0.95);
    }
    // the core sits in the throat of the bell
    b.gem.add(new THREE.OctahedronGeometry(0.26, 0), M(0, 0.1, 0.5, 0, 0, 0, 1, 1, 1.7), WHITE);
    b.gold.add(new THREE.TorusGeometry(0.58, 0.05, 5, 16), M(0, 0.1, 0.6), WHITE);
  });
  // its only wings are at the point: two fins that make an arrowhead of it
  const fins = sides.map(k => {
    const g = y.hinge(k * 0.22, 0.1, -2.9);
    y.piece(g, b => {
      panel(b.paint, k, [0, -0.9, 1.35, 0.14, 0], [1.3, 0.0, 1.2, 0.08, 0.03], WINE, BLUSH);
      panel(b.paint, k, [1.3, 0.0, 1.2, 0.08, 0.03], [2.45, 1.15, 1.42, 0.02, 0.07], INK, BLUSH);
      rod(b.gold, V(0, 0.03, -0.9), V(k * 1.3, 0.06, 0.0), 0.05, 0.04, WHITE, 5);
      rod(b.gold, V(k * 1.3, 0.06, 0.0), V(k * 2.45, 0.09, 1.15), 0.04, 0.025, WHITE, 5);
      b.glow.add(box(1.1, 0.04, 0.06), M(k * 0.8, 0.13, 0.7, 0, k * -0.1), WHITE);
    });
    return { k, g };
  });
  // a collar of rune stones turns round the widest part of the bell
  const collar = y.hinge(0, 0.1, 0.22);
  y.piece(collar, b => {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU,
        at = (r: number, z: number) => M(Math.cos(a) * r, Math.sin(a) * r * 0.96, z, 0, 0, a);
      b.paint.add(box(0.2, 0.52, 0.46), at(1.1, 0), i % 2 ? STONE : STONE2, { jitter: 0.05 });
      b.glow.add(box(0.03, 0.3, 0.07), at(1.21, 0), WHITE);
    }
  });
  // the engine: a stone pusher plate behind the mouth of the bell, on three gold struts that slide in the bell's throat.
  // It is the widest thing on the ship and the part the chase camera looks at
  const plate = y.hinge(0, 0.1, 0.5);
  y.piece(plate, b => {
    b.paint.add(new THREE.CylinderGeometry(1.16, 0.96, 0.2, 12), M(0, 0, 1.0, Math.PI / 2), STONE, { jitter: 0.04 });
    b.paint.add(new THREE.CylinderGeometry(0.5, 0.66, 0.26, 8), M(0, 0, 0.82, Math.PI / 2), WINE);
    b.gold.add(new THREE.TorusGeometry(1.14, 0.07, 5, 28), M(0, 0, 1.08), WHITE);
    b.glow.add(new THREE.TorusGeometry(0.72, 0.05, 4, 22), M(0, 0, 1.12), WHITE);
    b.gem.add(new THREE.OctahedronGeometry(0.2, 0), M(0, 0, 1.14, 0, 0, 0, 1, 1, 0.5), WHITE);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2;
      rod(b.gold, V(Math.cos(a) * 0.46, Math.sin(a) * 0.46, -0.5), V(Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.92), 0.06, 0.06, WHITE, 6);
    }
    // runes cut round the face of the plate
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * TAU;
      b.glow.add(box(0.05, 0.22, 0.03), M(Math.cos(a) * 0.94, Math.sin(a) * 0.94, 1.11, 0, 0, a + Math.PI / 2), WHITE);
    }
  });
  let w = 0,
    wound = 0;
  return y.done([0.3, 0.05, -3.5], m => {
    // In flight the ship says where its engine is in its beat, so the plate is thrown back on the very stroke that
    // pushes the ship. Left to itself, for a picture, it keeps its own time
    w = m.beat ?? w + m.dt * (1.5 + m.pace * 3 + m.boost * 4);
    wound += m.dt * (0.4 + m.pace * 1.6 + m.boost * 4);
    // the stroke: the plate is slammed back, then rides home. Building pressure for a launch draws it in hard against the
    // bell and swells the collar; the launch throws it right out
    const fill = m.fill ?? 0,
      kick = squeeze(w) * (1 - fill);
    collar.rotation.z = wound;
    collar.scale.setScalar(1 + kick * 0.04 + fill * 0.14);
    plate.position.z = 0.5 + kick * 0.5 - fill * 0.34 + clamp(m.boost, 0, 1) * 0.45;
    for (const f of fins) f.g.rotation.z = f.k * (0.05 + Math.sin(w * 0.5 + 1) * 0.04 + m.steer * f.k * 0.16 - m.rise * 0.1);
  });
}

export function tideRelic(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    /** How wide the mantle is at z, near enough, for setting things into its skin. */
    girth = (z: number) => 0.76 * Math.sin(clamp((z + 4.0) / 4.6, 0, 1) * Math.PI) ** 0.7;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -4.05, w: 0.04, h: 0.04, y: 0.1 },
        { z: -3.5, w: 0.24, h: 0.2, y: 0.1 },
        { z: -2.5, w: 0.54, h: 0.44, y: 0.12 },
        { z: -1.2, w: 0.76, h: 0.6, y: 0.14, drop: 0.9 },
        { z: -0.1, w: 0.74, h: 0.6, y: 0.12, drop: 0.9 },
        { z: 0.42, w: 0.64, h: 0.52, y: 0.1 },
        { z: 0.56, w: 0.4, h: 0.32, y: 0.08 },
      ],
      16,
      (c, i, j) =>
        c
          .setHex(j > 8 && j < 15 ? BLUSH : i === 0 ? INK : hash2(i * 3.1 + 2, j * 1.7) > 0.6 ? ROSE : WINE)
          .multiplyScalar(0.94 + hash2(i, j) * 0.12),
    );
    // the head, with an eye on each side as big as a shield
    loft(
      b.paint,
      [
        { z: 0.4, w: 0.34, h: 0.28, y: 0.06 },
        { z: 0.85, w: 0.5, h: 0.38, y: 0.06 },
        { z: 1.3, w: 0.48, h: 0.38, y: 0.06 },
        { z: 1.65, w: 0.3, h: 0.28, y: 0.06 },
      ],
      12,
      (c, i, j) => c.setHex(j > 6 && j < 11 ? BLUSH : i === 1 ? ROSE : WINE).multiplyScalar(0.94 + hash2(i + 20, j) * 0.12),
    );
    b.gold.add(new THREE.TorusGeometry(0.66, 0.045, 5, 20), M(0, 0.1, 0.44, 0, 0, 0, 1, 0.82, 1), WHITE);
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.3, 1), M(k * 0.42, 0.12, 1.08, 0, 0, 0, 0.7, 1, 1.1), WHITE);
      b.gold.add(new THREE.TorusGeometry(0.3, 0.05, 5, 14), M(k * 0.5, 0.12, 1.08, 0, (k * Math.PI) / 2, 0, 1.1, 1, 1), WHITE);
      b.glow.add(box(0.04, 0.26, 0.09), M(k * 0.635, 0.12, 1.08), WHITE);
      // lights set into its flanks, in two rows
      for (let i = 0; i < 7; i++)
        for (const row of [0.5, -0.12]) {
          const z = -3.3 + i * 0.55 + (row > 0 ? 0 : 0.27),
            r = girth(z) * 1.0,
            size = 0.05 + hash2(i, row * 9 + k) * 0.04;
          b.glow.add(
            new THREE.OctahedronGeometry(size, 0),
            M(k * Math.cos(row) * r, 0.12 + Math.sin(row) * r * 0.8, z, 0, 0, k * (row - Math.PI / 2), 1, 0.5, 1.6),
            WHITE,
          );
        }
      y.vent(k, 0.13, -0.26, 0.62, 0.8);
    }
    b.gold.add(new THREE.TorusGeometry(0.26, 0.05, 5, 12), M(0, -0.26, 0.6, 0.2, 0, 0, 1.2, 0.7, 1), WHITE);
  });
  // fins that ripple, in two lengths
  const fins = sides.map(k => {
    const g = y.hinge(k * 0.2, 0.12, -2.95),
      tip = y.hinge(k * 0.85, 0.02, 0, g);
    y.piece(g, b => {
      panel(b.paint, k, [0, -0.95, 1.0, 0.11, 0], [0.85, -0.5, 0.95, 0.06, 0.02], WINE, BLUSH);
      b.glow.add(box(0.5, 0.03, 0.05), M(k * 0.45, 0.09, 0.1, 0, k * 0.3), WHITE);
    }, BODY_ONLY);
    y.piece(tip, b => panel(b.paint, k, [0, -0.5, 0.95, 0.06, 0], [0.75, 0.15, 0.6, 0.015, 0.0], ROSE, BLUSH), BODY_ONLY);
    return { k, g, tip };
  });
  // Eight arms and two tentacles with no joints in them: see `limbs`.
  const ARM = 2.7,
    WHIP = 4.4,
    thick = (u: number) => 0.155 * (1 - u * 0.86),
    roots: Root[] = [
      ...Array.from({ length: 8 }, (_, i) => {
        const a = ((i + 0.5) / 8) * TAU;
        return { a, at: V(Math.cos(a) * 0.2, 0.06 + Math.sin(a) * 0.17, 1.6), L: ARM, K: 18 };
      }),
      ...sides.map(k => ({ a: k > 0 ? 0 : Math.PI, at: V(k * 0.3, 0.06, 1.5), L: WHIP, K: 28 })),
    ],
    soft = limbs(y, mats, roots, (b, i) => {
      if (i < 8) {
        loft(
          b.paint,
          Array.from({ length: 15 }, (_, n) => ({ z: (ARM * n) / 14 - (n ? 0 : 0.05), w: thick(n / 14), h: thick(n / 14) * 0.9 })),
          7,
          // pale down the inside, banded down the back
          (c, n, j) => c.setHex(j > 3 ? BLUSH : (n + i) % 2 ? WINE : ROSE).multiplyScalar(0.94 + hash2(n + i * 7, j) * 0.12),
        );
        // suckers down the inside, in gold
        for (let q = 0; q < 10; q++) {
          const u = (q + 0.6) / 10.6;
          b.gold.add(new THREE.OctahedronGeometry(0.052 * (1 - u * 0.55), 0), M(0, -thick(u) * 0.86, ARM * u), WHITE);
        }
        b.glow.add(new THREE.OctahedronGeometry(0.06, 0), M(0, 0, ARM + 0.04, 0, 0, 0, 1, 1, 2), WHITE);
        return;
      }
      // a tentacle: a long thin stalk, then a flat club
      const stalk = Array.from({ length: 19 }, (_, n) => ({ z: (WHIP * 0.78 * n) / 18, w: 0.078 - n * 0.0012, h: 0.074 - n * 0.0012 })),
        club = [
          { z: WHIP * 0.83, w: 0.2, h: 0.06 },
          { z: WHIP * 0.88, w: 0.25, h: 0.055 },
          { z: WHIP * 0.93, w: 0.21, h: 0.045 },
          { z: WHIP * 0.97, w: 0.12, h: 0.035 },
          { z: WHIP, w: 0.025, h: 0.02 },
        ];
      loft(b.paint, [...stalk, ...club], 6, (c, n, j) =>
        c.setHex(n > 17 ? (j > 2 ? BLUSH : ROSE) : n % 2 ? INK : WINE).multiplyScalar(0.94 + hash2(n, j + i) * 0.12),
      );
      for (let q = 0; q < 5; q++) {
        const z = WHIP * (0.82 + q * 0.034);
        b.glow.add(new THREE.OctahedronGeometry(0.05, 0), M(0, -0.07, z), WHITE);
        for (const k of sides) b.gold.add(new THREE.OctahedronGeometry(0.035, 0), M(k * 0.1, -0.06, z + 0.07), WHITE);
      }
    }),
    kink = roots.map((_, i) => Math.sin(i * 2.4) * 0.3);
  // What trails behind a ship hangs toward the camera and off the foot of the screen, and here that is the part worth
  // watching. So the whole animal sits well forward of where the ship is.
  y.group.position.z = -1.5;
  let w = 0;
  return y.done([0.3, 0.05, -5], m => {
    w = m.beat ?? w + m.dt * (1.5 + m.pace * 3 + m.boost * 4);
    const tuck = Math.max(clamp(m.boost, 0, 1) * 0.85, m.fill ?? 0);
    // Everything below is told by `w` and never by the clock, in whole multiples, so the motion comes round to exactly where
    // it began. Each point along a limb does what the point before it did a moment earlier, which is what makes it flow.
    soft((i, u, to) => {
      const r = roots[i],
        lean = -m.steer * 0.35 * u,
        nod = -m.rise * 0.2 * u;
      if (i < 8) {
        const c = lerp(squeeze(w - 1.9 * u + kink[i]), 1, tuck);
        to[0] = lerp(1.2 - 2.0 * u, 0.1 - 0.26 * u, c) + Math.sin(2 * w - 6 * u + i * 0.8) * 0.17 * u;
        to[1] = Math.sin(w - 4.5 * u + i * 2.1) * 0.24 * u + Math.sin(3 * w - 7 * u + i * 1.3) * 0.07 * u;
      } else {
        const c = lerp(squeeze(w - 2.6 * u), 1, tuck);
        to[0] = lerp(0.6 - 0.95 * u, 0.05, c) + Math.sin(2 * w - 7 * u + i) * 0.22 * (0.2 + u);
        to[1] = Math.sin(w - 5 * u + i * 1.5) * 0.3 * (0.15 + u * 0.85);
      }
      to[0] += lean * Math.cos(r.a) + nod * Math.sin(r.a);
      to[1] += -lean * Math.sin(r.a) + nod * Math.cos(r.a);
    });
    for (const f of fins) {
      f.g.rotation.z = f.k * (Math.sin(w * 2) * 0.2 + m.steer * f.k * 0.16 - m.rise * 0.1);
      f.tip.rotation.z = f.k * Math.sin(w * 2 - 1.1) * 0.36;
    }
  });
}
