/* SKYHENGE GUARDIANS / redtail.ts
   Redtail, the Arrow's relic skin: a hawk whose carved feathers are spikes. Only a skin: nothing here changes how the ship
   flies, shoots or gets hit.
   It is built to be seen from behind and above, so the tail is a wide fan edged in coral that faces the player, and
   each wing is three joints and seven loose fingers, so a stroke starts at the shoulder and runs out to the tips.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { clamp, hash2, lerp } from './config';
import { inscribe } from './runes';
import { HULLS } from './carvings';
import { M, box, loft } from './world';
import { Yard, panel, sides } from './yard';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';

const WHITE = 0xffffff,
  IVORY = 0xf4e6cb,
  BONE = 0xe7d3ae,
  CORAL = 0xe0603f,
  TEAL = 0x1f6f78,
  _Z = new THREE.Vector3(0, 0, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A place, with +z turned to point along `d`. */
export const toward = (p: THREE.Vector3, d: THREE.Vector3) =>
  new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, d.clone().normalize())).setPosition(p);

/** How wide a feather is along its length, and where its colour may change. */
const VANE = [
    [0, 0.45],
    [0.18, 0.88],
    [0.34, 1],
    [0.5, 0.84],
    [0.66, 0.6],
    [0.78, 0.4],
    [0.91, 0.16],
    [1, 0],
  ] as const,
  _c = new THREE.Color();
/** One carved feather from the origin back along +z: a ridge down the middle, widest a third of the way along and drawn out from there to a spike, and bands of
    colour across it. `inks` gives the seven bands from root to tip. */
export function feather(b: GeoBatch, L: number, W: number, at: THREE.Matrix4, inks: readonly number[], droop = 0, thick = 0.05) {
  const rows = VANE.map(([s, w]) => {
    const y = -droop * s * s,
      z = L * s;
    return [V((-W / 2) * w, y, z), V(0, y + thick * (1 - s * 0.7), z), V((W / 2) * w, y, z)].map(p => p.applyMatrix4(at));
  });
  for (let i = 0; i < rows.length - 1; i++) {
    const [a, r, c] = rows[i],
      [a2, r2, c2] = rows[i + 1];
    _c.setHex(inks[i]).multiplyScalar(0.95 + hash2(i + L * 9, W * 31) * 0.1);
    b.tri(a, a2, r, _c);
    b.tri(r, a2, r2, _c);
    _c.multiplyScalar(0.88); // the far side of the ridge, so the ridge reads at a distance
    b.tri(r, r2, c, _c);
    b.tri(c, r2, c2, _c);
    b.tri(a, c, a2, _c);
    b.tri(c, c2, a2, _c);
  }
}
export const all = (n: number) => [n, n, n, n, n, n, n],
  // ivory all over, every other feather a shade darker so they can be told apart, with coral coverts and teal tips
  plain = (i: number) => all(i % 2 ? BONE : IVORY),
  tipped = (i: number, tip: number) => [...plain(i).slice(0, 5), tip, tip];

export function redtail(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'plume'),
    core = y.hinge(0, 0, 0);
  /* ---- body ---- */
  y.piece(core, b => {
    loft(
      b.paint,
      [
        { z: -2.05, w: 0.34, h: 0.34, y: 0.3 },
        { z: -1.6, w: 0.56, h: 0.52, y: 0.22 },
        { z: -0.8, w: 0.74, h: 0.62, y: 0.1, drop: 1.05 },
        { z: 0.1, w: 0.68, h: 0.54, y: 0.08 },
        { z: 1.0, w: 0.46, h: 0.36, y: 0.1 },
        { z: 1.8, w: 0.26, h: 0.18, y: 0.12 },
        { z: 2.2, w: 0.1, h: 0.08, y: 0.12 },
      ],
      16,
      (c, i, j) => c.setHex(j > 8 && j < 15 ? TEAL : IVORY).multiplyScalar(0.94 + hash2(i, j) * 0.12),
    );
    // the back: rows of short feathers lying over each other like tiles
    for (let r = 0; r < 9; r++) {
      const z = -1.75 + r * 0.42,
        wide = [0.4, 0.58, 0.68, 0.7, 0.64, 0.54, 0.42, 0.32, 0.24][r],
        top = [0.74, 0.76, 0.73, 0.67, 0.6, 0.53, 0.45, 0.37, 0.3][r];
      for (let q = -2; q <= 2; q++) {
        const x = (q / 2) * wide + (r % 2 ? 0.07 : -0.07) * (Math.abs(q) < 2 ? 1 : 0);
        feather(b.paint, 0.78, 0.4, toward(V(x, top - (x * x) / 1.1, z), V(x * 0.05, -0.15, 1)), (r + q) % 3 ? plain(r + q) : tipped(r, CORAL), 0.05);
      }
    }
    // a crest of raised spikes down the back
    for (let i = 0; i < 5; i++) feather(b.paint, 1.1 - i * 0.08, 0.32, toward(V(0, 0.76 - i * 0.075, -0.55 + i * 0.46), V(0, 0.36, 1)), all(i % 2 ? IVORY : CORAL), 0, 0.09);
    // runes down the spine, where the player looks
    for (const k of sides) inscribe(b.glow, HULLS.spine[+(k > 0)], M(k * 0.26, 0.69, -0.44, 0.17, 0, k * -0.3).multiply(M(0, 0, 0, -Math.PI / 2)), { size: 0.135, down: true, deep: 0.07 });
    // feet of gold, tucked up under the tail
    for (const k of sides) {
      b.gold.add(new THREE.CylinderGeometry(0.06, 0.09, 0.8, 6).rotateX(Math.PI / 2), M(k * 0.24, -0.24, 1.25, -0.1), WHITE);
      for (let i = -1; i <= 1; i++) b.gold.add(new THREE.ConeGeometry(0.05, 0.42, 5).rotateX(Math.PI / 2), toward(V(k * 0.24 + i * 0.06, -0.24, 1.75), V(i * 0.4, -0.35, 1)), WHITE);
    }
  }, ['paint']);

  /* ---- head ---- */
  const head = y.hinge(0, 0.36, -1.85, core);
  y.piece(head, b => {
    loft(
      b.paint,
      [
        { z: -1.16, w: 0.12, h: 0.13, y: 0.02 },
        { z: -0.98, w: 0.29, h: 0.27, y: 0.05 },
        { z: -0.62, w: 0.42, h: 0.37, y: 0.1 },
        { z: -0.2, w: 0.45, h: 0.4, y: 0.08 },
        { z: 0.25, w: 0.4, h: 0.38, y: -0.02 },
        { z: 0.6, w: 0.22, h: 0.24, y: -0.06 },
      ],
      14,
      (c, i, j) => c.setHex(j > 7 && j < 13 ? TEAL : i < 3 && j > 0 && j < 6 ? CORAL : IVORY).multiplyScalar(0.94 + hash2(i + 5, j) * 0.12),
    );
    // the hooked beak: thick at the root, and its tip turned straight down
    loft(
      b.gold,
      [
        { z: -1.62, w: 0.03, h: 0.05, y: -0.2 },
        { z: -1.56, w: 0.07, h: 0.13, y: -0.1 },
        { z: -1.4, w: 0.12, h: 0.16, y: 0.0 },
        { z: -1.1, w: 0.18, h: 0.18, y: 0.04 },
      ],
      8,
      c => c.setHex(WHITE),
    );
    b.gold.add(new THREE.ConeGeometry(0.06, 0.26, 5), M(0, -0.28, -1.57, Math.PI + 0.12), WHITE);
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.12, 1), M(k * 0.35, 0.17, -0.8, 0, 0, 0, 0.7, 1, 1.15), WHITE);
      b.glow.add(new THREE.OctahedronGeometry(0.06, 0), M(k * 0.43, 0.17, -0.82, 0, 0, 0, 0.5, 1, 1.4), WHITE);
      // the brow that gives a hawk its glare
      feather(b.gold, 0.8, 0.2, toward(V(k * 0.24, 0.32, -1.08), V(k * 0.22, 0.1, 1)), all(WHITE), 0, 0.09);
    }
    // the ruff, which hides the joint of the neck however the head turns
    for (let i = 0; i < 9; i++) {
      const a = (-0.12 + (i / 8) * 1.24) * Math.PI;
      feather(b.paint, 0.95, 0.38, toward(V(Math.cos(a) * 0.34, 0.02 + Math.sin(a) * 0.33, -0.08), V(Math.cos(a) * 0.26, Math.sin(a) * 0.24 - 0.02, 1)), i % 2 ? tipped(0, CORAL) : plain(1), 0.04);
    }
  }, ['paint', 'gold']);

  /* ---- wings: arm, forearm, hand and seven fingers ---- */
  const wings = sides.map(k => {
    const arm = y.hinge(k * 0.46, 0.34, -0.85, core),
      fore = y.hinge(k * 1.15, 0, 0.12, arm),
      hand = y.hinge(k * 1.4, 0, -0.34, fore);
    y.piece(arm, b => {
      panel(b.paint, k, [-0.1, -0.42, 0.5, 0.17, 0], [1.2, -0.22, 0.5, 0.13, 0], IVORY, TEAL);
      for (let i = 0; i < 3; i++) feather(b.paint, 2.05 - i * 0.06, 0.76, M(k * (0.16 + i * 0.43), -0.02 - i * 0.012, 0.2, 0, k * (0.04 + 0.05 * i)), tipped(i, TEAL), 0.1);
      for (let i = 0; i < 3; i++) feather(b.paint, 1.25, 0.6, M(k * (0.12 + i * 0.44), 0.06, 0.08, -0.03, k * 0.04 * i), all(CORAL), 0.05);
      for (let i = 0; i < 4; i++) feather(b.paint, 0.62, 0.42, M(k * (0.0 + i * 0.34), 0.13, -0.2, -0.05, k * 0.05 * i), plain(i), 0.05);
    }, ['paint']);
    y.piece(fore, b => {
      panel(b.paint, k, [-0.08, -0.34, 0.38, 0.14, 0], [1.42, -0.62, -0.06, 0.1, 0], IVORY, TEAL);
      const lead = V(k * 0.02, 0.05, -0.36),
        end = V(k * 1.46, 0.04, -0.64),
        d = end.clone().sub(lead);
      b.gold.add(new THREE.CylinderGeometry(0.07, 0.085, d.length(), 6).rotateX(Math.PI / 2), toward(lead.clone().add(end).multiplyScalar(0.5), d), WHITE);
      b.glow.add(box(0.045, 0.04, 1.1), toward(V(k * 0.72, 0.165, -0.26), d), WHITE);
      for (let i = 0; i < 4; i++) feather(b.paint, 2.0 + i * 0.09, 0.74, M(k * (0.1 + i * 0.4), -0.03 - i * 0.012, 0.11 - i * 0.085, 0, k * (0.18 + i * 0.1)), tipped(i, TEAL), 0.1);
      for (let i = 0; i < 4; i++) feather(b.paint, 1.25, 0.6, M(k * (0.08 + i * 0.4), 0.05, 0.02 - i * 0.085, -0.03, k * (0.16 + i * 0.08)), all(CORAL), 0.05);
      for (let i = 0; i < 5; i++) feather(b.paint, 0.55, 0.38, M(k * (0.08 + i * 0.3), 0.11, -0.2 - i * 0.06, -0.05, k * (0.14 + i * 0.05)), plain(i), 0.04);
    }, ['paint']);
    y.piece(hand, b => {
      b.paint.add(new THREE.IcosahedronGeometry(0.2, 1), M(0, 0, -0.05, 0, 0, 0, 1, 0.6, 1.5), IVORY);
      // the thumb feather, in gold, and a short row that covers the roots of the fingers
      feather(b.gold, 0.85, 0.2, M(k * 0.02, 0.09, -0.24, 0, k * 1.32), all(WHITE), 0, 0.07);
      for (let i = 0; i < 6; i++) feather(b.paint, 0.95, 0.38, M(0, 0.07 - i * 0.004, -0.04, 0, k * (0.42 + i * 0.17)), all(i % 2 ? BONE : CORAL), 0.04);
    }, ['paint']);
    const fingers = Array.from({ length: 7 }, (_, i) => {
      const g = y.hinge(k * i * 0.03, 0.03 - i * 0.016, -i * 0.03, hand);
      g.rotation.order = 'YXZ';
      y.piece(g, b => {
        feather(b.paint, [2.15, 2.35, 2.55, 2.7, 2.8, 2.75, 2.55][i], 0.46 - i * 0.02, M(), tipped(i, i > 4 ? CORAL : TEAL), 0.06);
        if (i > 1 && i < 6) b.glow.add(box(0.03, 0.03, 0.5), M(0, 0.05, 0.95), WHITE);
      }, ['paint']);
      return g;
    });
    return { k, arm, fore, hand, fingers };
  });

  /* ---- the tail ---- */
  const N = 7,
    MID = (N - 1) / 2,
    tail = y.hinge(0, 0.15, 1.4, core),
    fan = Array.from({ length: N }, (_, i) => {
      const off = Math.abs(i - MID),
        g = y.hinge(0, -off * 0.022, off * -0.03, tail);
      y.piece(g, b => {
        feather(b.paint, 1.85 + off * 0.24, 0.52, M(), off > 2 ? tipped(i, IVORY).map((c, s) => (s < 5 ? CORAL : c)) : tipped(i, CORAL), 0.08, 0.06);
        if (off < 3 && off % 2 === 0) b.glow.add(box(0.035, 0.03, 0.55), M(0, 0.055, 1.05), WHITE);
      }, ['paint']);
      return g;
    });
  // the wake starts at the end of the tail: started any nearer, it hides the tail
  for (const k of sides) y.vent(k, 0, 0, 1.85, 0.5, fan[MID + k]);
  y.piece(tail, b => {
    for (let q = -2; q <= 2; q++) feather(b.paint, 0.95, 0.42, M(q * 0.1, 0.08 - Math.abs(q) * 0.02, -0.18, 0, q * 0.17), plain(q + 2), 0.05);
  }, ['paint']);

  let w = 0,
    spell = 0,
    work = 1;
  const hull = y.done([0.62, 0.0, -3.4], m => {
    const pace = clamp(m.pace, 0, 1),
      dive = m.boost,
      go = 1 - dive;
    // a hawk rows for a few strokes and then sails. Hanging still or climbing, it has to keep rowing
    spell += m.dt * 1.35;
    const want = go * clamp(Math.max(1 - pace * 1.4, 0.5 + Math.sin(spell) * 1.1, m.rise * 2.2), 0.2, 1);
    work += (want - work) * Math.min(1, m.dt * 3);
    // counted up a frame at a time, never clock times rate, so a change of speed can't make the wings jump
    w += m.dt * (6.2 + pace * 1.8 + m.rise * 1.2);
    const A = 0.5 * work,
      up = Math.max(0, Math.cos(w)) * work; // the upstroke, when a bird half shuts its wing to slip it through the air
    core.position.y = -Math.sin(w - 0.3) * 0.13 * work;
    core.rotation.set((1 - pace) * 0.12 + m.rise * 0.1, 0, 0);
    head.rotation.set(-core.rotation.x * 0.9 + Math.sin(w) * 0.03 * work + m.rise * 0.12, m.steer * -0.38 - m.turn * 0.06 + Math.sin(m.t * 0.7) * 0.05 * (1 - Math.abs(m.steer)), m.steer * -0.16);
    for (const { k, arm, fore, hand, fingers } of wings) {
      const lean = m.steer * k,
        ripple = Math.sin(m.t * 3.1 + k) * 0.03;
      arm.rotation.set(0, k * (up * -0.12 - dive * 0.62), k * (0.16 + Math.sin(w) * A + lean * 0.2 - dive * 0.12));
      fore.rotation.set(0, k * (up * 0.16 + dive * 0.5), k * (-0.05 + Math.sin(w - 0.75) * A * 0.62 + lean * 0.06 + ripple));
      hand.rotation.set(0, k * (-0.02 - up * 0.42 - dive * 0.95 + m.drift * 0.12), k * (0.02 + Math.sin(w - 1.5) * A * 0.85 + lean * 0.12 + ripple));
      const open = lerp(1, 0.42, dive) * (1 - up * 0.22) + m.drift * 0.08;
      fingers.forEach((g, i) => {
        const f = i / 6;
        // the tips give under load: they bend up as the wing is driven down
        g.rotation.set(-(0.03 + f * 0.16) * go - Math.sin(w - 2.2 - f * 0.5) * -0.16 * f * work + Math.sin(m.t * 5.3 + i * 0.9) * 0.02 * (0.4 + f), k * (0.3 + f * 1.22) * open, 0);
      });
    }
    // the tail is the rudder: it opens to brake and hover, shuts to dive, and tilts into every turn
    const spread = 0.2 + (1 - pace) * 0.06 + Math.abs(m.steer) * 0.05 + m.drift * 0.08 + up * 0.012 - dive * 0.11;
    tail.rotation.set(0.2 + (1 - pace) * 0.08 + m.rise * 0.12 + Math.sin(w - 1.1) * 0.09 * work - dive * 0.14, m.steer * 0.3 + Math.sin(m.t * 1.1) * 0.04, m.steer * -0.5 + Math.sin(m.t * 0.83) * 0.06);
    fan.forEach((g, i) => (g.rotation.y = (i - MID) * Math.max(spread, 0.09)));
  });
  return { ...hull, joints: { core, head, tail, arms: wings.map(q => q.arm), fores: wings.map(q => q.fore), hands: wings.map(q => q.hand) } };
}
