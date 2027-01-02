/* SKYHENGE GUARDIANS / sailer.ts
   The Halo: a slim keel of carved stone that carries a standing crescent, open at the top, with a cloth sail hung in it.
   Everything it does is done with wind, so the sail is what moves. It swings to the side it flies to and cracks across when that
   changes, bellies out at speed, is thrown back to catch shots, and two streamers from the horns show which way the ship has been going.
   It faces -z, like every hull. */
import * as THREE from 'three';
import { TAU, damp, lerp } from './config';
import { M, box, loft } from './world';
import { Yard, blade, facets, mottled, rod, sides, wear } from './yard';
import { Cloth, painted, sailcloth } from './cloth';
import type { Hull, HullMaterials } from './types';

const WHITE = 0xffffff,
  PEARL = 0xf4eee2,
  STONE = 0xcfc4b2,
  INK = 0x1f4f5c,
  GOLD = 0xd8a848,
  STONES = 15;
/** The crescent: how far its stones stand from its middle, and half the gap at the top in radians. */
export const ROUND = 2.75,
  GAP = 0.74;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Where on the circle a share `u` of the way from the left horn to the right one is, and how thick the crescent is there. */
export const at = (u: number) => -Math.PI / 2 + (u - 0.5) * (TAU - GAP * 2),
  thick = (u: number) => 0.1 + 0.62 * Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.85);

/** The sail: cream that runs down into jade, seamed in gold, with the moon in its phases across it. */
const pattern = () =>
  painted(1024, 512, c => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#fff3cf');
    g.addColorStop(0.45, '#cfeccb');
    g.addColorStop(1, '#58b39a');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i <= 10; i++) {
      c.strokeStyle = '#b6822f';
      c.lineWidth = i === 5 ? 12 : 7;
      c.beginPath();
      c.moveTo(i * 102.4, 0);
      c.lineTo(i * 102.4, 512);
      c.stroke();
    }
    c.fillStyle = '#c98a2c';
    c.fillRect(0, 0, 1024, 17);
    for (let i = 0; i < 9; i++) {
      const x = (1024 * (i + 1)) / 10,
        r = 30 - Math.abs(i - 4) * 3,
        disc = (X: number, hue: string) => {
          c.beginPath();
          c.arc(X, 150, r, 0, TAU);
          c.fillStyle = hue;
          c.fill();
        };
      c.save();
      disc(x, '#1f5f66');
      c.clip();
      disc(x + (i - 4) * r * 0.55, '#fff6d8');
      c.restore();
      c.strokeStyle = '#c98a2c';
      c.lineWidth = 5;
      c.beginPath();
      c.arc(x, 150, r, 0, TAU);
      c.stroke();
    }
    c.fillStyle = 'rgba(31,95,102,.5)';
    for (const y of [243, 260]) c.fillRect(0, y, 1024, 5);
  });
const ribbon = () =>
  painted(64, 256, c => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#fff0c4');
    g.addColorStop(0.4, '#8fdcb8');
    g.addColorStop(1, '#2f8f98');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 256);
    c.fillStyle = '#c98a2c';
    c.fillRect(0, 0, 7, 256);
    c.fillRect(57, 0, 7, 256);
  });

export function sailer(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'orbit');
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -5.4, w: 0.03, h: 0.04, y: 0.34 },
        { z: -4.4, w: 0.16, h: 0.2, y: 0.2, drop: 1.3 },
        { z: -3.0, w: 0.36, h: 0.36, y: 0.08, drop: 1.6 },
        { z: -1.2, w: 0.56, h: 0.44, y: 0, drop: 1.8 },
        { z: 0.6, w: 0.56, h: 0.44, y: 0, drop: 1.7 },
        { z: 2.0, w: 0.4, h: 0.4, y: 0.1, drop: 1.4 },
        { z: 3.0, w: 0.2, h: 0.3, y: 0.3 },
        { z: 3.3, w: 0.05, h: 0.16, y: 0.42 },
      ],
      18,
      mottled((_, a) => (a > 0.56 && a < 0.94 ? INK : a > 0.5 || a < 0.02 ? GOLD : PEARL)),
    );
    // a deck in three steps, a stone of light on it, and the long bowsprit
    for (let i = 0; i < 3; i++) b.paint.add(box(0.5 - i * 0.12, 0.14, 2.1 - i * 0.55), M(0, 0.42 + i * 0.13, -1.1 - i * 0.12), i % 2 ? INK : STONE);
    b.gem.add(new THREE.IcosahedronGeometry(0.3, 1), M(0, 0.84, -1.35, 0, 0, 0, 0.62, 0.55, 1.5), WHITE);
    rod(b.gold, V(0, 0.28, -4.7), V(0, 0.9, -7), 0.09, 0.02, 7);
    for (const k of sides) {
      b.gold.add(box(0.05, 0.06, 5.2), M(k * 0.5, 0.2, -0.7, 0, k * -0.02), WHITE);
      b.glow.add(box(0.03, 0.05, 2.4), M(k * 0.575, -0.06, -0.4), WHITE);
      // two rudders, set like a swallow's tail
      blade(b.paint, 2, 0.66, 0.1, INK, M(k * 0.2, 0.3, 2.2, -0.16, k * 0.42, k * 0.5), 0.14, 0.4);
      blade(b.gold, 2.15, 0.16, 0.06, WHITE, M(k * 0.2, 0.36, 2.15, -0.16, k * 0.46, k * 0.5), 0.14, 0.4);
      y.vent(k, 0.26, 0.24, 2.9, 0.62);
    }
  });
  const moon = y.hinge(0, 1.55, 0.5);
  y.piece(moon, b => {
    for (let i = 0; i < STONES; i++) {
      const u0 = (i + 0.06) / STONES,
        u1 = (i + 0.94) / STONES,
        pts: THREE.Vector3[] = [];
      for (const u of [u0, u1]) {
        const a = at(u),
          t = thick(u),
          out = ROUND + t * 0.62,
          inn = ROUND - t * 0.42,
          d = 0.16 + t * 0.34;
        for (const [r, z] of [[inn, -d], [out, -d * 0.8], [out, d * 0.8], [inn, d]]) pts.push(V(Math.cos(a) * r, Math.sin(a) * r, z)); // prettier-ignore
      }
      wear(b.paint, 'stone', () =>
        facets(b.paint, pts, [[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]], i % 7 ? (i % 2 ? PEARL : STONE) : INK, 0.05), // prettier-ignore
      );
      const u = (u0 + u1) / 2,
        a = at(u),
        t = thick(u),
        r = ROUND + t * 0.08;
      if (i % 2 && t > 0.2) for (const z of sides) b.glow.add(box(0.05, t * 0.5, 0.03), M(Math.cos(a) * r, Math.sin(a) * r, z * (0.15 + t * 0.33), 0, 0, a + Math.PI / 2), WHITE);
    }
    // the gold rail the sail is laced to, and a horn at either end
    for (let i = 0, p: THREE.Vector3 | null = null; i <= 44; i++) {
      const a = at(i / 44),
        r = ROUND - thick(i / 44) * 0.46,
        c = V(Math.cos(a) * r, Math.sin(a) * r, 0);
      if (p) rod(b.gold, p, c, 0.055, 0.055, 6);
      p = c;
    }
    for (const k of [0, 1]) {
      const a = at(k),
        q = at(k ? 1.07 : -0.07),
        h = V(Math.cos(a) * ROUND, Math.sin(a) * ROUND, 0);
      rod(b.gold, h, V(Math.cos(q) * (ROUND - 0.1), Math.sin(q) * (ROUND - 0.1), 0.12), 0.13, 0.015, 7);
      b.gem.add(new THREE.OctahedronGeometry(0.17, 0), M(h.x, h.y, 0), WHITE);
    }
  });
  const sail = new Cloth(30, 10, sailcloth(pattern(), 1.1), moon),
    silk = sailcloth(ribbon()),
    tails = sides.map(k => ({ k, cloth: new Cloth(2, 30, silk, y.group, false), horn: V(Math.cos(at(k > 0 ? 1.05 : -0.05)) * ROUND, Math.sin(at(k > 0 ? 1.05 : -0.05)) * ROUND, 0.1) })),
    h = V(0, 0, 0);
  // the sail's own state: how full it is, which side it stands on and how fast it swings there, and a clock that runs with the wind
  let fill = 1,
    stand = 0,
    swing = 0,
    lean = 0,
    tip = 0,
    wind = 0;
  const hull = y.done([0, 0.3, -5], m => {
    fill = m.dt ? damp(fill, m.sail, 11, m.dt) : m.sail;
    swing += ((m.tack - stand) * 150 - swing * 10) * m.dt; // it goes past and comes back, as a boom does
    stand += swing * m.dt;
    lean = damp(lean, m.turn * 0.3 - m.side * 0.75, 5, m.dt);
    tip = damp(tip, m.pace * 0.1 + m.boost * 0.34, 4, m.dt);
    wind += m.dt * (1 + m.pace + m.boost * 2);
    moon.rotation.set(0.1 - tip * 0.9 + m.rise * 0.1, stand * -0.5, lean * 0.3 + Math.sin(m.t * 1.3) * 0.03);
    const edge = 0.25 + (0.62 + 0.1 * Math.sin(m.t * 0.9)) * 0.5,
      belly = fill * (1.25 + 0.18 * Math.sin(wind * 3.1) + m.boost * 0.35),
      loose = (1.4 - Math.min(1.2, Math.abs(fill)) * 0.6) * 0.05;
    sail.lay((s, t, o) => {
      // from the free edge (t = 0) down to the rim (t = 1)
      const u = 0.1 + 0.8 * s,
        a = at(u),
        r = ROUND - thick(u) * 0.48,
        x = Math.cos(a) * r,
        Y = Math.sin(a) * r,
        out = Math.abs(s - 0.5) * 2,
        full = Math.sin(Math.min(1, (1 - t) * 1.1) * Math.PI * 0.62) * (1 - out ** 3);
      o.x = lerp(x * (0.95 + 0.05 * out), x, t);
      o.y = lerp(lerp(-edge, Y, out ** 2.6) + 0.12 * fill * (1 - out * out), Y, t) + Math.sin(wind * 5 + s * 12) * 0.035 * (1 - t) * (1 - out);
      o.z = -belly * full - 0.1 * Math.abs(Math.sin(s * 10 * Math.PI)) * full * fill + Math.sin(wind * 7 - t * 5 + s * 9) * loose * full + (stand * -0.5 + lean * 0.3) * (s - 0.5) * full;
    });
    moon.updateMatrix();
    for (const { k, cloth, horn } of tails) {
      h.copy(horn).applyMatrix4(moon.matrix);
      const long = 5.5 + m.pace * 1.5 + m.boost * 2.5;
      cloth.lay((s, t, o) => {
        const w = wind * 4.2 - t * 7 + k,
          amp = t * (0.95 - m.boost * 0.4),
          twist = Math.sin(w * 0.6 + 1) * 1.2 * t + k * 0.5,
          wide = (s - 0.5) * 0.52 * (1 - t * 0.75) * Math.min(1, t * 9 + 0.25);
        o.set(
          h.x + Math.sin(w) * amp * 0.5 + k * t * 0.5 + lean * t * t * 3.2 + Math.cos(twist) * wide,
          h.y - t * 1.2 + Math.cos(w * 0.8) * amp * 0.45 + Math.sin(twist) * wide - m.rise * t * t * 2,
          h.z + t * long,
        );
      });
    }
  });
  // its outline is the sail's as well
  return { ...hull, holo: [...hull.holo, [sail.mesh.geometry.clone(), sail.mesh.matrixWorld.clone()]], joints: { core: moon, tail: y.group, sail: sail.mesh } };
}
