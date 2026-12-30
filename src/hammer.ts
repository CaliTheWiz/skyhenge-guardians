/* SKYHENGE GUARDIANS / hammer.ts
   The Hammer: a hovercraft built like the tool. A stone hammerhead lies across the bow, wider than anything behind it, and a
   short lacquered haft runs back to one square furnace under a lintel. It is drawn for the camera behind it: no wings and no
   ring drives, only corners, with six trip-hammers on the deck that pound faster as it picks up speed.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { clamp } from './config';
import { M, box, loft } from './world';
import { Yard, mottled, sides } from './yard';
import { canopy } from './crafts';
import type { Hull, HullMaterials } from './types';

const WHITE = 0xffffff,
  STONE = 0xe4d8ca,
  STONE2 = 0xcfc0b0,
  AMBER = 0xe87d16,
  RUST = 0xa04a18,
  BASALT = 0x3b3540;
/** Rise and fall of a trip-hammer over one turn of its cam: a slow lift, a short hang, then it drops. */
const cam = (turn: number) => {
  const q = turn - Math.floor(turn);
  if (q < 0.55) return 0.5 - 0.5 * Math.cos((q / 0.55) * Math.PI);
  return q < 0.72 ? 1 : 1 - ((q - 0.72) / 0.28) ** 2;
};

export function hammerCraft(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'forge'),
    deck = y.hinge(0, 0, 0.3);
  deck.scale.setScalar(0.9); // the long head only just fits across an upright phone's menu
  y.piece(deck, b => {
    // the haft
    loft(
      b.paint,
      [
        { z: -1.9, w: 0.7, h: 0.5, y: 0.1, p: 4 },
        { z: -1.2, w: 0.86, h: 0.66, y: 0.1, p: 4.4 },
        { z: 0.2, w: 0.82, h: 0.62, y: 0.06, p: 4.4 },
        { z: 1.5, w: 0.74, h: 0.5, y: 0.0, p: 5 },
      ],
      16,
      mottled((i, a) => (a > 0.56 && a < 0.96 ? BASALT : i === 1 ? AMBER : RUST)),
    );
    canopy(b.gem, b.gold, 0.74, -1.55, 0.15, 0.48, 0.34);
    // a stepped plinth to float on, with light along its seam
    b.paint.add(box(3.5, 0.3, 3.1), M(0, -0.56, -0.05), STONE2, { jitter: 0.05 });
    b.paint.add(box(2.7, 0.28, 2.5), M(0, -0.86, -0.05), BASALT, { jitter: 0.05 });
    b.glow.add(box(3.0, 0.07, 2.7), M(0, -0.74, -0.05), WHITE);
    for (const k of sides) {
      b.gold.add(box(0.09, 0.09, 3.16), M(k * 1.74, -0.41, -0.05), WHITE);
      // the bed the trip-hammers stand in
      b.paint.add(box(0.66, 0.44, 2.9), M(k * 1.24, -0.2, -0.05), BASALT, { jitter: 0.05 });
      b.gold.add(box(0.07, 0.07, 1.1), M(k * 0.4, 0.66, 0.75, 0.09), WHITE);
    }
    // the furnace: two uprights and a lintel round one square mouth, kept low so the deck and the head show over it
    b.paint.add(box(1.5, 0.9, 0.16), M(0, 0, 1.5), BASALT);
    for (const k of sides) {
      b.paint.add(box(0.42, 1.12, 0.56), M(k * 0.86, -0.02, 1.72, 0, 0, k * 0.05), STONE, { jitter: 0.04 });
      b.gold.add(box(0.48, 0.1, 0.62), M(k * 0.88, -0.44, 1.72, 0, 0, k * 0.05), WHITE);
      b.gold.add(box(0.07, 0.86, 0.1), M(k * 0.63, 0, 1.98), WHITE);
      b.glow.add(box(0.06, 0.5, 0.05), M(k * 0.86, 0, 2.01, 0, 0, k * 0.05), WHITE);
      y.vent(k, 0.27, 0, 1.75, 0.85, deck);
    }
    b.paint.add(box(2.24, 0.3, 0.66), M(0, 0.62, 1.7), STONE, { jitter: 0.04 });
    b.gold.add(box(0.34, 0.37, 0.73), M(0, 0.62, 1.7), WHITE);
    for (const h of [-0.44, 0.44]) b.gold.add(box(1.3, 0.08, 0.1), M(0, h, 1.98), WHITE);
    for (const h of [-0.26, 0, 0.26]) b.glow.add(box(1.1, 0.14, 0.05), M(0, h, 1.59), WHITE);
  });
  // the head, square and flared at both ends, carried across the bow
  const head = y.hinge(0, 0.12, -2.55, deck);
  y.piece(head, b => {
    const across = M(0, 0, 0, 0, Math.PI / 2, 0);
    loft(
      b.paint,
      [
        { z: -2.42, w: 0.86, h: 0.84, p: 6 },
        { z: -1.7, w: 0.8, h: 0.78, p: 6 },
        { z: -1.05, w: 0.62, h: 0.62, p: 5 },
        { z: 1.05, w: 0.62, h: 0.62, p: 5 },
        { z: 1.7, w: 0.8, h: 0.78, p: 6 },
        { z: 2.42, w: 0.86, h: 0.84, p: 6 },
      ],
      16,
      mottled(i => (i === 2 ? AMBER : i % 2 ? STONE2 : STONE)),
      across,
    );
    for (const k of sides) {
      // striking faces, banded in gold
      b.paint.add(box(0.5, 1.94, 1.98), M(k * 2.64, 0, 0), BASALT, { jitter: 0.05 });
      b.paint.add(box(0.2, 1.5, 1.54), M(k * 2.94, 0, 0), STONE2, { jitter: 0.05 });
      b.gold.add(box(0.14, 2.04, 2.08), M(k * 2.42, 0, 0), WHITE);
      b.gold.add(box(0.1, 2.0, 2.04), M(k * 2.84, 0, 0), WHITE);
      b.gold.add(box(0.16, 1.42, 1.42), M(k * 1.05, 0, 0), WHITE);
      // runes cut in the back and the front of it
      for (const s of sides) {
        const face = (x: number, h: number, w: number, tall: number) => b.glow.add(box(w, tall, 0.05), M(k * x, h, s * 0.83), WHITE);
        face(1.92, 0.42, 0.74, 0.1);
        face(1.68, 0.0, 0.1, 0.84);
        face(2.16, 0.1, 0.1, 0.62);
      }
      // gun ports
      b.gold.add(box(0.5, 0.5, 0.3), M(k * 1.15, -0.02, -0.7), WHITE);
      b.glow.add(box(0.26, 0.26, 0.04), M(k * 1.15, -0.02, -0.87), WHITE);
    }
    // the ram
    b.gold.add(new THREE.ConeGeometry(0.86, 0.9, 4).rotateY(Math.PI / 4), M(0, 0, -1.0, -Math.PI / 2, 0, 0), WHITE);
    b.gold.add(box(1.36, 0.14, 1.34), M(0, 0.58, 0), WHITE);
  });
  // slats across the furnace mouth: shut they glow at the seams, open they show the fire
  const slats = [-0.26, 0, 0.26].map(h => {
    const g = y.hinge(0, h + 0.12, 1.9, deck);
    y.piece(g, b => {
      b.paint.add(box(1.16, 0.23, 0.1), M(0, -0.12, 0), BASALT, { jitter: 0.04 });
      b.gold.add(box(1.16, 0.04, 0.13), M(0, -0.24, 0), WHITE);
    }, ['paint']);
    return g;
  });
  const hammers = sides.flatMap(k =>
    [-1.0, -0.1, 0.8].map((z, i) => {
      const g = y.hinge(k * 1.24, 0, z, deck);
      y.piece(g, b => {
        b.gold.add(box(0.24, 1.0, 0.3), M(0, 0, 0), WHITE);
        b.paint.add(box(0.5, 0.42, 0.7), M(0, 0.62, 0), i === 1 ? RUST : AMBER, { jitter: 0.04 });
        b.gold.add(box(0.56, 0.1, 0.76), M(0, 0.46, 0), WHITE);
      }, ['paint']);
      return { g, turn: i / 3 + (k > 0 ? 1 / 6 : 0) };
    }),
  );
  // slabs that hang off the sides and hold the air in; they lift as it charges
  const skirts = sides.map(k => {
    const g = y.hinge(k * 1.78, -0.42, -0.05, deck);
    y.piece(g, b => {
      for (const s of sides) {
        b.paint.add(box(0.32, 0.6, 1.5), M(k * 0.16, -0.22, s * 0.78, 0, 0, k * 0.28), s > 0 ? STONE : STONE2, { jitter: 0.05 });
        b.glow.add(box(0.05, 0.3, 0.09), M(k * 0.33, -0.18, s * 0.78, 0, 0, k * 0.28), WHITE);
      }
      b.gold.add(box(0.38, 0.09, 3.12), M(k * 0.23, -0.48, 0, 0, 0, k * 0.28), WHITE);
    });
    return { k, g };
  });
  let beat = 0;
  return y.done([1.15, 0.1, -3.2], m => {
    const open = clamp(m.pace * 0.6 + m.boost, 0, 1);
    beat += m.dt * (0.45 + m.pace * 1.35 + m.boost * 0.9);
    for (const h of hammers) h.g.position.y = -0.1 + cam(beat + h.turn) * 0.55;
    for (const s of slats) s.rotation.x = -open * 1.15;
    for (const s of skirts) s.g.rotation.z = s.k * (0.06 + m.boost * 0.45 + m.steer * s.k * 0.16);
    head.position.z = -2.55 - m.boost * 0.32;
    head.rotation.set(0, m.steer * -0.07, m.steer * -0.06);
  });
}
