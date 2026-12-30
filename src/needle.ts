/* SKYHENGE GUARDIANS / needle.ts
   The Needle and its relic skin, the Rubythroat.
     Needle      a sewing needle that flies: a slim hull behind a gold point, an eye of carved stone standing at the stern
                 with a spindle of light in it, and stone wings that sweep back
     Rubythroat  only a skin: a hummingbird, which hangs nose up when it hovers and beats its wings fast but plainly:
                 solid feathers, never streaks or a blur
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { clamp, hash2 } from './config';
import { strokes } from './runes';
import { HULLS } from './carvings';
import { M, box, loft } from './world';
import { Yard, blade, mottled, panel, sides } from './yard';
import { canopy } from './crafts';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';
import type { Chord } from './yard';

type Batches = Record<keyof HullMaterials, GeoBatch>;
const WHITE = 0xffffff,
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
  RUBY = 0xc7284a,
  STONE = 0xe4d8ca,
  STONE2 = 0xcfc0b0;
/** One wing in two parts, both solid: an arm that beats at the shoulder, and a hand of long feathers hinged at the wrist, which
    trails the arm so the whole wing bends through its stroke. Its root is buried in the body, so no joint shows. */
function hummerWing(y: Yard, k: number, parent: THREE.Object3D, at: readonly [number, number, number]) {
  const SWEEP = 0.3,
    WRIST = 1.0,
    arm = y.hinge(k * at[0], at[1], at[2], parent),
    hand = y.hinge(0, 0, WRIST, arm);
  arm.rotation.order = 'YXZ';
  y.piece(arm, b => {
    blade(b.paint, 1.3, 0.6, 0.12, DEEP, M(0, 0, -0.15), 0, 0.5);
    for (let i = 0; i < 4; i++) blade(b.paint, 0.95 - i * 0.04, 0.36, 0.05, i % 2 ? DEEP : TURQ, M(0, -0.012 * i, 0.12 + i * 0.27, 0, -k * (1.15 - i * 0.1)), 0.04, 0.5);
    blade(b.gold, 1.15, 0.1, 0.08, WHITE, M(k * 0.14, 0.05, 0), 0.02, 0.4);
  }, ['paint']);
  y.piece(hand, b => {
    for (let i = 0; i < 6; i++)
      blade(b.paint, 1.75 - i * 0.14, 0.36, 0.05, i % 2 ? DEEP : TURQ, M(-k * i * 0.05, -0.012 * i, -0.1, 0, -k * (0.02 + i * 0.16)), 0.06, 0.5);
    blade(b.gold, 0.9, 0.08, 0.06, WHITE, M(k * 0.12, 0.04, -0.05), 0.02, 0.25);
  }, ['paint']);
  return {
    k,
    /** `up` is how far above level the arm is and `bend` how far the hand lifts past it, in radians; `twist` turns the leading edge down. */
    set: (up: number, bend: number, back: number, twist: number) => {
      arm.rotation.set(-up, k * (Math.PI / 2 - SWEEP - back), k * twist);
      hand.rotation.set(-bend, 0, k * twist * 0.6);
    },
  };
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

/** A wing from root to tip: how far out, leading edge, trailing edge, thickness and height. Every chord lies behind the one
    before, so the wing sweeps back all the way out and ends in a point that faces aft. */
const WING: readonly Chord[] = [
  [0, -1.15, 0.75, 0.2, 0],
  [0.95, -0.42, 1.0, 0.16, 0.16],
  [1.9, 0.62, 1.55, 0.11, 0.56],
  [2.6, 1.75, 2.25, 0.06, 1.12],
  [2.95, 2.85, 2.95, 0.015, 1.68],
];
/** The rim of the eye, seen from behind: `q` runs from the foot at 0 to the crown at 1. */
const rim = (q: number) => ({ x: 0.54 * Math.sin(Math.PI * q ** 0.82) ** 0.8, y: -0.6 + 2.35 * q });

export function needleCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'weave'),
    hull = y.hinge(0, 0, 0);
  y.piece(hull, b => {
    // a keel of dark lacquer with a carved stone deck, drawn out to nothing at the bow
    loft(
      b.paint,
      [
        { z: -2.3, w: 0.13, h: 0.13, y: 0.1, p: 2 },
        { z: -1.7, w: 0.3, h: 0.27, y: 0.1, p: 2.4 },
        { z: -0.6, w: 0.46, h: 0.4, y: 0.07, p: 2.8, drop: 0.9 },
        { z: 0.5, w: 0.42, h: 0.36, y: 0.04, p: 3 },
        { z: 1.35, w: 0.26, h: 0.26, y: -0.02, p: 3 },
        { z: 1.75, w: 0.14, h: 0.16, y: -0.12, p: 3 },
      ],
      16,
      mottled((i, a) => (a > 0.54 && a < 0.98 ? DEEP : i === 0 ? RUBY : i === 2 ? PEARL : TURQ)),
    );
    canopy(b.gem, b.gold, 0.4, -1.65, -0.2, 0.29, 0.32);
    // the needle: longer than the rest of the ship
    rod(b.gold, V(0, 0.1, -2.1), V(0, 0.06, -5.0), 0.1, 0.012, WHITE, 8);
    for (const [z, r] of [[-2.25, 0.17], [-2.5, 0.14], [-2.75, 0.12]]) b.gold.add(new THREE.TorusGeometry(r, 0.035, 4, 12), M(0, 0.1, z), WHITE); // prettier-ignore
    // stone blocks down the spine between the canopy and the eye, with light in the joints
    for (let i = 0; i < 4; i++) {
      b.paint.add(box(0.34 - i * 0.04, 0.2, 0.3), M(0, 0.43 - i * 0.07, 0.05 + i * 0.36, 0.18), i % 2 ? STONE2 : STONE, { jitter: 0.04 });
      if (i < 3) b.glow.add(box(0.2 - i * 0.03, 0.16, 0.05), M(0, 0.4 - i * 0.07, 0.23 + i * 0.36, 0.18), WHITE);
    }
    for (const k of sides) {
      rod(b.gold, V(k * 0.12, 0.12, -2.25), V(k * 0.46, 0.13, -0.6), 0.03, 0.045, WHITE, 5);
      rod(b.gold, V(k * 0.46, 0.13, -0.6), V(k * 0.24, 0.05, 1.4), 0.045, 0.04, WHITE, 5);
    }
  });
  // the eye of the needle, standing at the stern and raked back: an arch of carved stone inside and out of gold
  const eye = y.hinge(0, 0.26, 1.72, hull);
  eye.rotation.x = 0.42;
  y.piece(eye, b => {
    const N = 8;
    for (const k of sides) {
      for (let i = 0; i < N; i++) {
        const a = rim(i / N),
          c = rim((i + 1) / N),
          dx = c.x - a.x,
          dy = c.y - a.y,
          L = Math.hypot(dx, dy),
          at = (out: number, z = 0) => M(k * ((a.x + c.x) / 2 + (out * dy) / L), (a.y + c.y) / 2 - (out * dx) / L, z, 0, 0, k * -Math.atan2(dx, dy));
        b.paint.add(box(0.2, L * 0.94, 0.4), at(0.06), i === 3 ? RUBY : i % 2 ? 0xb9bccb : 0xd9dbe6, { jitter: 0.03 });
        b.gold.add(box(0.04, L * 1.06, 0.3), at(-0.05), WHITE);
        b.gold.add(box(0.04, L * 1.06, 0.16), at(0.17), WHITE);
        if (i === 1 || i === 5) b.glow.add(box(0.06, L * 0.55, 0.05), at(0.06, 0.2), WHITE);
      }
    }
    blade(b.gold, 0.5, 0.22, 0.14, WHITE, toward(V(0, 1.68, 0), V(0, 1, 0.1)), 0, 0.3); // the crown
    blade(b.gold, 0.4, 0.2, 0.14, WHITE, toward(V(0, -0.52, 0), V(0, -1, 0.35)), 0, 0.3); // and the foot
    for (const s of sides) rod(b.gold, V(0, 0.35 + s * 1.15, 0), V(0, 0.35 + s * 0.55, 0), 0.05, 0.03, WHITE, 5);
  });
  // where another ship has an engine, a spindle of light turns in the eye
  const spindle = y.hinge(0, 0.35, 0, eye);
  y.piece(spindle, b => {
    b.gem.add(new THREE.OctahedronGeometry(0.24, 0), M(0, 0, 0, 0, 0, 0, 1, 2.4, 1), WHITE);
    b.glow.add(new THREE.OctahedronGeometry(0.19, 0), M(0, 0, 0, 0, Math.PI / 4, 0, 1, 2.1, 1), WHITE);
    for (const h of [-0.2, 0, 0.2]) b.gold.add(new THREE.TorusGeometry(0.24 - Math.abs(h) * 0.35, 0.025, 4, 10), M(0, h, 0, Math.PI / 2), WHITE);
  });
  for (const k of sides) y.vent(k, 0.13, -0.02, 1.95, 0.5, hull);

  const wings = sides.map(k => {
    const g = y.hinge(k * 0.34, 0.02, -0.25, hull),
      edge = (c: Chord, z: number, up = 0) => V(k * c[0], c[4] + up, z);
    y.piece(g, b => {
      for (let i = 0; i < 4; i++) {
        const p = WING[i],
          q = WING[i + 1];
        panel(b.paint, k, p, q, i === 0 ? PEARL : i === 1 ? STONE : i === 2 ? TURQ : RUBY, DEEP);
        rod(b.gold, edge(p, p[1]), edge(q, q[1]), 0.06 - i * 0.01, 0.05 - i * 0.012, WHITE, 5);
        if (i) {
          const m = p[1] + (p[2] - p[1]) * 0.38; // gold in the joints between the stones
          rod(b.gold, edge(p, p[1]), edge(p, m, p[3] + 0.01), 0.035, 0.035, WHITE, 4);
          rod(b.gold, edge(p, m, p[3] + 0.01), edge(p, p[2]), 0.035, 0.03, WHITE, 4);
        }
      }
      // runes cut in the two inner stones
      const on = (x: number, z: number) => {
        const i = x < WING[1][0] ? 0 : 1,
          f = (x - WING[i][0]) / (WING[i + 1][0] - WING[i][0]),
          mix = (n: 1 | 2 | 3 | 4) => WING[i][n] + (WING[i + 1][n] - WING[i][n]) * f,
          m = mix(1) + (mix(2) - mix(1)) * 0.38;
        return V(k * x, mix(4) + mix(3) * (1 - clamp((z - m) / (mix(2) - m), 0, 1)) + 0.012, z);
      };
      const cut = (x0: number, z0: number, x1: number, z1: number) => rod(b.glow, on(x0, z0), on(x1, z1), 0.032, 0.032, WHITE, 4);
      for (const [i, x, z] of [[0, 0.56, 0.24], [1, 1.36, 0.76]])
        for (const [x0, y0, x1, y1] of strokes(HULLS.needle[k > 0 ? 2 + i : 1 - i])) cut(x + k * x0 * 0.2, z - y0 * 0.2, x + k * x1 * 0.2, z - y1 * 0.2);
    });
    return { k, g };
  });
  return y.done([0.0, 0.06, -4.9], m => {
    spindle.rotation.y += m.dt * (1.5 + m.pace * 4 + m.boost * 14);
    for (const w of wings) {
      const lean = m.steer * w.k;
      w.g.rotation.set(m.rise * 0.05, w.k * -(m.boost * 0.28 + m.pace * 0.05), w.k * (0.03 + Math.sin(m.t * 1.6) * 0.012 + lean * 0.1 - m.rise * 0.05));
    }
  });
}

export function needleRelic(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'plume'),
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
  const wings = sides.map(k => hummerWing(y, k, core, [0.34, 0.3, -0.45]));
  const tail = fanTail(y, core, [0, 0.02, 1.25], 7, (b, i, off) => {
    const L = 1.25 + off * 0.2; // forked: the outer feathers are the long ones
    blade(b.paint, L, 0.34, 0.045, i % 2 ? DEEP : TURQ, M(), 0, 0.62);
    blade(b.paint, 0.42, 0.28, 0.04, PEARL, M(0, 0.012, L - 0.36), 0, 0.5);
  });
  let w = 0;
  return y.done([0.0, 0.2, -4.2], m => {
    // eight to eleven beats a second. Any faster and a screen shows too few poses of each beat, so the wings look slow, or
    // frozen. On a slow frame it steps at most a third of a beat, which keeps them going up and down at any frame rate
    w += Math.min(m.dt * (52 + m.pace * 8 + m.boost * 10), 2.2);
    const pace = clamp(m.pace + m.boost, 0, 1),
      tip = 0.42 * (1 - pace) + m.rise * 0.14;
    core.rotation.x = tip;
    core.rotation.z = m.steer * -0.12;
    head.rotation.set(-tip * 0.85 + Math.sin(m.t * 0.9) * 0.02, m.steer * -0.3 - m.turn * 0.05, 0); // the head stays level, as a bird's does
    // the hand follows a third of a beat behind the arm, and the leading edge dips on the way down and lifts on the way up
    for (const g of wings) g.set(0.22 + Math.sin(w) * 0.62, Math.sin(w - 1.1) * 0.42, pace * 0.3, Math.cos(w) * 0.32);
    tail(0.2 - pace * 0.09 + Math.abs(m.steer) * 0.07 + m.drift * 0.07, 0.12 + (1 - pace) * 0.25 + m.rise * 0.1, m.steer * 0.3);
  });
}
