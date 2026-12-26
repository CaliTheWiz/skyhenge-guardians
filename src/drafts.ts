/* SKYHENGE WARRIORS / drafts.ts
   Three ships that are not in the game yet, built as shapes to look at before anyone decides how they fly:
     Squid        an arrowhead: fins at the point, and a bell behind whose mouth is a crown of petals that pulses
     Bat          a gull wing that climbs to a knuckle and droops from it, sawtoothed behind, and folds
     Hummingbird  a tiny racer behind a gold needle, on short wings swept forward that shiver
   Each comes as the craft and as the creature that would be its relic skin. The craft is a ship first: the owner asked
   for normal spacecraft that only hint at the animal. Ears, limbs, feathers and tentacles belong to the skins. Nothing here can be picked or flown: only test
   builds can see these, through `window.drafts`, and `tests/drafts.mjs` takes their pictures.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp } from './config';
import { GeoBatch, M, box, loft } from './world';
import { Yard, blade, facets, mottled, panel, sides } from './yard';
import { canopy, ringDrive } from './crafts';
import type { Hull, HullMaterials, RGB } from './types';
import type { Chord } from './yard';

type Batches = Record<keyof HullMaterials, GeoBatch>;
type Shade = readonly (keyof HullMaterials)[];
const STONE = 0xe4d8ca,
  STONE2 = 0xcfc0b0,
  WHITE = 0xffffff,
  BODY_ONLY: Shade = ['paint'],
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
/** A thin sheet between three corners, solid on both faces. */
const sheet = (to: GeoBatch, p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, hex: number, thick = 0.022) => {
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
const spoke = (y: Yard, a: number, rx: number, ry: number, h: number, z: number, parent?: THREE.Object3D) => {
  const g = y.hinge(Math.cos(a) * rx, h + Math.sin(a) * ry, z, parent);
  g.rotation.z = a - Math.PI / 2;
  return g;
};

/* =====================================================================
   SQUID
   A squid swims point first with its arms behind it, so what the player sees from the chase camera is the arms.
   ===================================================================== */
const WINE = 0x8c2f4e,
  ROSE = 0xc9627a,
  INK = 0x2b1d3a,
  BLUSH = 0xf3dfd2;

function squidCraft(mats: HullMaterials): Hull {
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
  // the mouth of the bell is a crown of eight stone petals, which open and shut as the engine pulses
  const petals = Array.from({ length: 8 }, (_, i) => {
    const a = ((i + 0.5) / 8) * TAU,
      g = y.hinge(0, 0, 0, spoke(y, a, 1.03, 0.99, 0.1, 0.72));
    y.piece(g, b => {
      blade(b.paint, 1.6, 0.78, 0.1, i % 2 ? WINE : STONE, M(), 0, 0.34);
      blade(b.gold, 1.66, 0.17, 0.14, WHITE, M(0, 0.02, -0.05), 0, 0.25);
      b.glow.add(box(0.06, 0.03, 0.7), M(0, -0.07, 0.62), WHITE);
    });
    return g;
  });
  let w = 0,
    wound = 0;
  return y.done([0.3, 0.05, -3.5], m => {
    w += m.dt * (1.5 + m.pace * 3 + m.boost * 4);
    wound += m.dt * (0.4 + m.pace * 1.6 + m.boost * 4);
    // the stroke: the crown snaps shut, then drifts open again
    const s = Math.sin(w),
      shut = s > 0 ? s * s : 0,
      open = lerp(0.36 - shut * 0.52, -0.2, clamp(m.boost, 0, 1) * 0.7);
    collar.rotation.z = wound;
    collar.scale.setScalar(1 - shut * 0.04);
    petals.forEach((g, i) => (g.rotation.x = -open + Math.sin(w - i * 0.8) * 0.02));
    for (const f of fins) f.g.rotation.z = f.k * (0.05 + Math.sin(w * 0.5 + 1) * 0.04 + m.steer * f.k * 0.16 - m.rise * 0.1);
  });
}

function squidRelic(mats: HullMaterials): Hull {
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
    ease = (t: number) => t * t * (3 - 2 * t),
    /** How shut the arms are at this point in the beat: they snap shut in a fifth of it and take the rest to drift open. */
    squeeze = (phase: number) => {
      const s = phase / TAU - Math.floor(phase / TAU);
      return s < 0.2 ? ease(s / 0.2) : s < 0.28 ? 1 : 1 - ease((s - 0.28) / 0.72);
    },
    kink = roots.map((_, i) => Math.sin(i * 2.4) * 0.3);
  // What trails behind a ship hangs toward the camera and off the foot of the screen, and here that is the part worth
  // watching. So the whole animal sits well forward of where the ship is.
  y.group.position.z = -1.5;
  let w = 0;
  return y.done([0.3, 0.05, -5], m => {
    w += m.dt * (1.5 + m.pace * 3 + m.boost * 4);
    const tuck = clamp(m.boost, 0, 1) * 0.85;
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

/* =====================================================================
   BAT
   The Manta is flat, smooth and dark. This arches: the wings climb to a wrist and droop to their tips. On the craft that
   is a gull wing with an engine at the knuckle. On the creature every finger of the wing is its own hinge, so the wing
   closes like a fan.
   ===================================================================== */
const UMBER = 0x5b4238,
  SOOT = 0x2c2329,
  BONE = 0xe8dbc6,
  RUST = 0xb44d2e,
  TAN = 0xc99c6c;
const PHI = [-0.1, 0.42, 0.95, 1.5],
  REACH = [1.3, 2.4, 2.1, 1.8],
  DROOP = 0.42;

function batWing(y: Yard, k: number, at: readonly [number, number, number]) {
  const shoulder = y.hinge(k * at[0], at[1], at[2]),
    W = V(k * 1.7, 0.56, -0.45),
    wrist = y.hinge(W.x, W.y, W.z, shoulder),
    // where the wing meets the body at the back, and where the last finger's tip rests, both as the shoulder sees them
    rear = V(k * -0.2, -0.3, 2.5),
    last = V(
      W.x + k * REACH[3] * Math.cos(PHI[3]) * Math.cos(DROOP),
      W.y - REACH[3] * Math.cos(PHI[3]) * Math.sin(DROOP),
      W.z + REACH[3] * Math.sin(PHI[3]),
    ),
    web = (b: Batches, p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, n: number) =>
      sheet(b.paint, p, q, r, n % 2 ? SOOT : 0x3a2c33);
  y.piece(shoulder, b => {
    const o = V(0, 0, 0);
    // upper arm back to an elbow, forearm out to the wrist
    const elbow = V(k * 0.8, 0.12, 0.4);
    rod(b.paint, o, elbow, 0.13, 0.09, UMBER);
    rod(b.paint, elbow, W, 0.09, 0.06, UMBER);
    b.gold.add(new THREE.OctahedronGeometry(0.1, 0), M(elbow.x, elbow.y, elbow.z), WHITE);
    web(b, o, elbow, W, 1);
    web(b, o, elbow, rear, 0);
    web(b, elbow, W, rear, 1);
    // the last stretch of sail, from the wrist and the hindmost finger back to the body
    const mid = last.clone().lerp(rear, 0.5).lerp(W, 0.22);
    web(b, W, last, mid, 0);
    web(b, W, mid, rear, 1);
  }, BODY_ONLY);
  y.piece(wrist, b => {
    b.gold.add(new THREE.OctahedronGeometry(0.14, 0), M(0, 0, 0), WHITE);
    blade(b.gold, 0.7, 0.14, 0.08, WHITE, toward(V(0, 0.02, 0), V(k * 0.25, 0.35, -1)), -0.2, 0.3); // the thumb, a hook
  }, NONE);
  const fingers = PHI.map((phi, i) => {
    const g = y.hinge(0, 0, 0, wrist),
      L = REACH[i];
    y.piece(g, b => {
      const tip = V(k * L, 0, 0);
      rod(b.paint, V(0, 0, 0), tip.clone().multiplyScalar(0.55), 0.06, 0.045, i % 2 ? TAN : BONE, 5);
      rod(b.paint, tip.clone().multiplyScalar(0.55), tip, 0.045, 0.02, i % 2 ? TAN : BONE, 5);
      b.gold.add(new THREE.OctahedronGeometry(0.06, 0), M(tip.x * 0.55, 0, 0), WHITE);
      blade(b.gold, 0.3, 0.07, 0.05, WHITE, toward(tip, V(k, -0.5, 0.2)), -0.1);
      if (i === 3) return;
      // the sail between this finger and the next goes with this one, so a closing wing lays its sails over each other
      const d = PHI[i + 1] - phi,
        far = V(k * REACH[i + 1] * Math.cos(d), 0, REACH[i + 1] * Math.sin(d)),
        Lm = (L + REACH[i + 1]) * 0.42,
        mid = V(k * Lm * Math.cos(d / 2), -0.1, Lm * Math.sin(d / 2));
      web(b, V(0, 0, 0), tip, mid, i);
      web(b, V(0, 0, 0), mid, far, i + 1);
    }, BODY_ONLY);
    return g;
  });
  /** `up` lifts the arm, `sag` lets the hand hang, `fold` closes the fan, `sweep` lays the whole wing back, and `billow`
      lifts each finger a little more than the one in front of it, as the sail fills. */
  const set = (up: number, sag: number, fold: number, sweep: number, billow = 0) => {
    shoulder.rotation.set(0, -k * sweep, k * up);
    wrist.rotation.set(0, -k * fold * 0.3, -k * (DROOP + sag));
    fingers.forEach((g, i) => g.rotation.set(0, -k * lerp(PHI[i], PHI[3] - (3 - i) * 0.07, fold), k * billow * i));
  };
  return { k, set };
}

function batCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats),
    KNUCKLE = [2.1, 0.78, -0.6] as const;
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -3.7, w: 0.05, h: 0.05, y: 0.0 },
        { z: -2.9, w: 0.32, h: 0.25, y: 0.03, p: 2.3 },
        { z: -1.5, w: 0.64, h: 0.45, y: 0.08, p: 2.5, drop: 0.8 },
        { z: 0.0, w: 0.72, h: 0.5, y: 0.1, p: 2.5, drop: 0.8 },
        { z: 1.4, w: 0.48, h: 0.36, y: 0.1, p: 2.3 },
        { z: 2.4, w: 0.2, h: 0.18, y: 0.1 },
        { z: 2.85, w: 0.05, h: 0.06, y: 0.1 },
      ],
      16,
      mottled((i, a) => (a > 0.56 && a < 0.96 ? BONE : i === 0 || (a > 0.2 && a < 0.3) ? RUST : i % 2 ? UMBER : SOOT)),
    );
    canopy(b.gem, b.gold, 0.46, -2.6, -0.8, 0.34, 0.28);
    b.gold.add(box(0.07, 0.07, 3.0), M(0, 0.6, 0.6, -0.03), WHITE);
    for (const k of sides) {
      // the inner wing climbs forward from the hull to a knuckle, where the engine hangs
      const root: Chord = [0.5, -1.5, 1.6, 0.2, 0.1],
        knee: Chord = [KNUCKLE[0], -1.9, 0.7, 0.15, KNUCKLE[1]];
      panel(b.paint, k, root, knee, UMBER, BONE);
      rod(b.gold, V(k * root[0], root[4] + 0.03, root[1]), V(k * knee[0], knee[4] + 0.03, knee[1]), 0.06, 0.05, WHITE, 5);
      b.glow.add(box(1.2, 0.04, 0.06), M(k * 1.3, 0.56, -0.4, 0, k * 0.2, k * 0.4), WHITE);
      blade(b.paint, 1.25, 0.6, 0.06, RUST, M(k * 1.3, 0.42, 0.85, 0.1, k * 0.2, k * 0.4), -0.05, 0.4); // one tooth on the trailing edge
      // two fins lean out over the tail
      blade(b.paint, 1.9, 0.8, 0.08, SOOT, toward(V(k * 0.26, 0.3, 1.35), V(k * 0.62, 0.8, 0.62)), 0, 0.42);
      blade(b.gold, 2.0, 0.15, 0.08, WHITE, toward(V(k * 0.24, 0.3, 1.25), V(k * 0.62, 0.8, 0.62)), 0, 0.3);
      b.glow.add(box(0.05, 0.05, 1.6), M(k * 0.66, 0.3, -1.0, 0, k * -0.06), WHITE);
    }
  });
  const drives = sides.map(k => ringDrive(y, k, KNUCKLE[0], KNUCKLE[1] - 0.06, 0.62, 0.8, RUST)),
    // the outer wing hangs from the knuckle on a hinge, so the whole wing folds
    hands = sides.map(k => {
      const g = y.hinge(k * KNUCKLE[0], KNUCKLE[1], KNUCKLE[2]);
      y.piece(g, b => {
        const A: Chord = [0, -1.3, 1.3, 0.15, 0],
          B: Chord = [1.25, -0.55, 1.0, 0.09, 0],
          C: Chord = [2.55, 0.95, 1.5, 0.02, 0];
        panel(b.paint, k, A, B, SOOT, BONE);
        panel(b.paint, k, B, C, UMBER, BONE);
        rod(b.gold, V(0, 0.03, A[1]), V(k * B[0], 0.03, B[1]), 0.05, 0.04, WHITE, 5);
        rod(b.gold, V(k * B[0], 0.03, B[1]), V(k * C[0], 0.03, C[1]), 0.04, 0.02, WHITE, 5);
        // a sawtooth trailing edge: three long teeth, each tipped in gold
        for (let i = 0; i < 3; i++) {
          const x = 0.45 + i * 0.75,
            z = lerp(1.2, 1.3, i / 2) - 0.45,
            len = 1.35 - i * 0.12;
          blade(b.paint, len, 0.62, 0.06, i % 2 ? SOOT : RUST, M(k * x, -0.01, z, 0, k * (0.12 + i * 0.14)), -0.04, 0.4);
          blade(b.gold, 0.5, 0.14, 0.05, WHITE, M(k * (x + Math.sin(0.12 + i * 0.14) * (len - 0.45)), 0, z + len - 0.48, 0, k * (0.12 + i * 0.14)), -0.03);
        }
        b.glow.add(box(1.5, 0.04, 0.06), M(k * 1.0, 0.1, 0.25, 0, k * -0.55), WHITE);
      });
      return { k, g };
    });
  let w = 0;
  return y.done([KNUCKLE[0], KNUCKLE[1], -2.5], m => {
    w += m.dt * (1.3 + m.pace * 1.1);
    const fold = clamp(m.boost, 0, 1);
    drives.forEach((d, i) => (d.rotation.z = (i ? 1 : -1) * m.t * (1.2 + m.boost * 5)));
    for (const h of hands) {
      const lean = m.steer * h.k;
      // the outer wings droop, and tuck down and back when it surges
      h.g.rotation.set(0, -h.k * (fold * 0.5 + m.drift * 0.12), -h.k * (0.4 + Math.sin(w) * 0.05 + fold * 0.8 - lean * 0.14 + m.rise * 0.08));
    }
  });
}

function batRelic(mats: HullMaterials): Hull {
  const y = new Yard(mats);
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -1.6, w: 0.26, h: 0.26, y: 0.14 },
        { z: -1.1, w: 0.6, h: 0.56, y: 0.12 },
        { z: -0.2, w: 0.7, h: 0.6, y: 0.1, drop: 0.9 },
        { z: 0.9, w: 0.5, h: 0.42, y: 0.06 },
        { z: 1.9, w: 0.22, h: 0.2, y: 0.02 },
        { z: 2.3, w: 0.06, h: 0.06, y: 0.02 },
      ],
      14,
      (c, i, j) => c.setHex(j > 7 && j < 13 ? TAN : (i + j) % 3 ? UMBER : 0x4a352f).multiplyScalar(0.92 + hash2(i, j) * 0.16),
    );
    // a ruff of fur round the neck, and tufts down the back
    for (let i = 0; i < 11; i++) {
      const a = (-0.3 + (i / 10) * 1.6) * Math.PI;
      blade(
        b.paint,
        i % 2 ? 0.9 : 1.2,
        0.34,
        0.1,
        Math.sin(a) < -0.1 ? TAN : i % 2 ? 0x4a352f : UMBER,
        toward(V(Math.cos(a) * 0.36, 0.14 + Math.sin(a) * 0.34, -1.25), V(Math.cos(a) * 0.7, Math.sin(a) * 0.7 + 0.1, 1)),
        0.14,
      );
    }
    for (let i = 0; i < 4; i++) blade(b.paint, 0.85 - i * 0.1, 0.3, 0.1, i % 2 ? UMBER : 0x4a352f, toward(V(0, 0.62 - i * 0.07, -0.5 + i * 0.5), V(0, 0.45, 1)), 0.1);
    for (const k of sides) {
      // legs laid back, each with a foot of gold hooks, and a sail between them
      const hip = V(k * 0.3, -0.1, 1.5),
        foot = V(k * 0.62, -0.28, 2.75);
      rod(b.paint, hip, foot, 0.12, 0.06, UMBER);
      for (let q = -1; q <= 1; q++) blade(b.gold, 0.42, 0.08, 0.06, WHITE, toward(foot, V(k * 0.15 + q * 0.4, -0.6, 0.7)), -0.14);
      sheet(b.paint, V(0, 0.0, 1.7), foot, V(0, -0.05, 2.9), SOOT);
      b.glow.add(box(0.05, 0.05, 0.9), M(k * 0.62, 0.3, -0.3, 0, k * -0.06), WHITE);
      y.vent(k, 0.14, -0.02, 2.2, 0.7);
    }
  });
  const head = y.hinge(0, 0.22, -1.5);
  y.piece(head, b => {
    loft(
      b.paint,
      [
        { z: -1.12, w: 0.1, h: 0.09, y: -0.04 },
        { z: -0.95, w: 0.24, h: 0.2, y: -0.02, p: 2.3 },
        { z: -0.5, w: 0.42, h: 0.38, y: 0.06 },
        { z: 0.0, w: 0.42, h: 0.38, y: 0.04 },
        { z: 0.3, w: 0.2, h: 0.2, y: 0.0 },
      ],
      12,
      (c, i, j) => c.setHex(j > 6 && j < 11 ? TAN : i === 0 ? SOOT : UMBER).multiplyScalar(0.93 + hash2(i + 7, j) * 0.14),
    );
    // the leaf on its nose
    blade(b.gold, 0.62, 0.36, 0.05, WHITE, toward(V(0, 0.08, -1.02), V(0, 1, -0.35)), 0, 0.5);
    for (const k of sides) {
      // ears as long as its head, pale inside
      const foot = V(k * 0.24, 0.3, -0.2),
        up = V(k * 0.52, 1, 0.1);
      blade(b.paint, 1.7, 0.8, 0.1, UMBER, toward(foot, up), 0, 0.44);
      blade(b.paint, 1.32, 0.46, 0.04, TAN, toward(V(foot.x, foot.y + 0.08, foot.z - 0.1), up), 0, 0.44);
      blade(b.glow, 0.8, 0.07, 0.02, WHITE, toward(V(foot.x, foot.y + 0.3, foot.z - 0.14), up), 0, 0.5);
      b.gem.add(new THREE.IcosahedronGeometry(0.1, 1), M(k * 0.27, 0.2, -0.72), WHITE);
      b.glow.add(new THREE.OctahedronGeometry(0.05, 0), M(k * 0.33, 0.21, -0.76), WHITE);
      b.paint.add(new THREE.ConeGeometry(0.045, 0.26, 4), M(k * 0.12, -0.2, -0.95, Math.PI), BONE);
      b.paint.add(new THREE.ConeGeometry(0.03, 0.14, 4), M(k * 0.2, -0.2, -0.8, Math.PI), BONE);
    }
  }, ['paint', 'gold']);
  const wings = sides.map(k => batWing(y, k, [0.5, 0.36, -0.85]));
  let w = 0;
  return y.done([0.3, 0.1, -2.5], m => {
    w += m.dt * (3.8 + m.pace * 2.5 + m.boost * 3);
    // A bat never beats twice alike. The beat runs early and late, deep and shallow, over a phrase of six, and all of it
    // is told by `w` so that the phrase comes round to where it began.
    const fold = clamp(m.boost, 0, 1) * 0.8,
      beat = w + 0.55 * Math.sin(w / 3 + 0.4) + 0.3 * Math.sin(w / 2 + 1.3),
      reach = (0.8 + 0.2 * Math.sin(w / 3 + 2.2) + 0.13 * Math.sin(w / 2)) * (1 - fold * 0.7);
    for (const g of wings) {
      // the two wings a hair apart, and the down stroke quicker than the way back up
      const t = beat + g.k * 0.1 * Math.sin(w / 3),
        a = t - 0.3 * Math.sin(t),
        up = Math.sin(a),
        rising = Math.cos(a),
        lean = m.steer * g.k;
      // Down: arm first, hand trailing above it, fan wide, reaching forward. Up: hand hanging, fan half shut, drawn back.
      g.set(
        0.14 + up * 0.8 * reach + lean * 0.14 - m.rise * 0.08,
        rising * 0.55 * reach,
        Math.max(fold, Math.max(0, rising) ** 0.8 * 0.62 * reach) + Math.min(0, rising) * 0.12 * reach,
        fold * 0.5 + m.pace * 0.1 + m.drift * 0.1 + rising * 0.24 * reach,
        -Math.cos(a - 0.5) * 0.09 * reach,
      );
    }
    // the body is thrown up by each stroke and sinks between them
    const lift = Math.sin(beat - 0.3 * Math.sin(beat) + 0.5) * reach;
    y.group.position.y = -lift * 0.16;
    y.group.rotation.x = Math.cos(beat) * 0.05 * reach;
    head.rotation.set(-0.12 + m.rise * 0.2 - Math.cos(beat) * 0.06 * reach, m.steer * -0.3 - m.turn * 0.06, m.steer * 0.12);
  });
}

/* =====================================================================
   HUMMINGBIRD
   The Dragonfly is four flat fans round a pod. This is a fraction of the size and carries a needle longer than itself.
   The craft's wings sweep forward and shiver. The creature hangs nose up when it hovers, and its wings sweep up and down
   so fast they are drawn as a spread of ghosts.
   ===================================================================== */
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

function hummerCraft(mats: HullMaterials): Hull {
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

function hummerRelic(mats: HullMaterials): Hull {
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

/** `glow` is the colour of the ship's light, as CHASSIS_CONFIGS would hold it. `beat` is how fast its rhythm runs while it
    hovers, in radians a second, so that a picture can be taken at a chosen point in its stroke. */
export type Draft = { readonly name: string; readonly glow: RGB; readonly beat: number; readonly make: (m: HullMaterials) => Hull };
export const DRAFTS: Record<string, Draft> = {
  squid: { name: 'Squid', glow: [2.7, 0.5, 1.9], beat: 1.5, make: squidCraft },
  squidRelic: { name: 'Squid, creature skin', glow: [2.7, 0.5, 1.9], beat: 1.5, make: squidRelic },
  bat: { name: 'Bat', glow: [3.1, 0.42, 0.26], beat: 1.3, make: batCraft },
  batRelic: { name: 'Bat, creature skin', glow: [3.1, 0.42, 0.26], beat: 3.8, make: batRelic },
  hummer: { name: 'Hummingbird', glow: [2.9, 2.2, 0.55], beat: 34, make: hummerCraft },
  hummerRelic: { name: 'Hummingbird, creature skin', glow: [2.9, 2.2, 0.55], beat: 34, make: hummerRelic },
};
