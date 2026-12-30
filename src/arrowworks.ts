/* SKYHENGE GUARDIANS / arrowworks.ts
   What the Arrow wears as it is upgraded (fittings.ts): still a ship, longer and sharper, in carved stone and gold.
     dive    one great ring engine in place of the two small ones
     boom    four blades in a cross, that shut like shears as the sound barrier comes near
     strike  a long nose
     whole   light down the back and past the ends of the blades
   It is judged from behind, where it is flown from. The skin's own fittings are in sunhawk.ts. */
import * as THREE from 'three';
import { TAU, clamp } from './config';
import { M, box, cyl, loft } from './world';
import { blade, facets, panel, sides, wear } from './yard';
import type { Build, Suit } from './fittings';
import type { GeoBatch } from './world';
import type { Chord, Yard } from './yard';
import type { HullMaterials, HullMotion } from './types';

const WHITE = 0xffffff,
  IVORY = 0xf4e6cb,
  RED = 0xc9281f, // trim only: the stone and the gold are most of it
  SLATE = 0x3a3444,
  STONE = 0xd8ccbd,
  STONE2 = 0xb9aa9a,
  DARK = 0x262130,
  SOLID = ['paint', 'gold'] as const,
  V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Batches = Record<keyof HullMaterials, GeoBatch>;
type Line = readonly (readonly [x: number, z: number])[];

/** A thick plate with bevelled edges, cut to an outline seen from above. `k` mirrors it. */
export function slab(b: GeoBatch, line: Line, k: number, y: number, h: number, hex: number, inset = 0.2, grow = 1) {
  const n = line.length,
    cx = line.reduce((s, p) => s + p[0], 0) / n,
    cz = line.reduce((s, p) => s + p[1], 0) / n,
    ring = (q: number, up: number) => line.map(([x, z]) => V(k * (cx + (x - cx) * q), y + up, cz + (z - cz) * q)),
    pts = [...ring(grow, 0), ...ring(grow * (1 - inset), h), ...ring(grow * (1 - inset), -h * 0.7)],
    faces: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push([i, j, n + i], [j, n + j, n + i], [i, j, 2 * n + i], [j, 2 * n + j, 2 * n + i]);
    if (i > 0 && i < n - 1) faces.push([n, n + i, n + i + 1], [2 * n, 2 * n + i, 2 * n + i + 1]);
  }
  facets(b, pts, faces, hex, 0.04);
}
/** The same in a gold frame, standing on it. */
function plate(b: Batches, line: Line, k: number, y: number, h: number, hex: number, stone = false) {
  slab(b.gold, line, k, y - h * 0.25, h * 0.45, WHITE, 0.06, 1.07);
  if (stone) wear(b.paint, 'stone', () => slab(b.paint, line, k, y, h, hex));
  else slab(b.paint, line, k, y, h, hex);
}
/** Runes cut in a row along +z and lit from inside. */
function runes(b: GeoBatch, n: number, size: number, at: THREE.Matrix4) {
  const put = (x: number, z: number, l: number, turn: number, i: number) =>
    b.add(box(0.12 * size, 0.05, l * size), at.clone().multiply(M(x * size, 0, i * size * 1.7 + z * size, 0, turn, 0)), WHITE);
  for (let i = 0; i < n; i++) {
    put(0, 0, 1.15, 0, i);
    if (i % 3 !== 1) put(0.2, -0.28, 0.55, 0.9, i);
    if (i % 3 !== 0) put(0.2, 0.2, 0.5, -0.8, i);
    if (i % 3 === 1) put(-0.2, -0.1, 0.5, -0.8, i);
  }
}
/** Gold along the front of a wing, thinning out with it. */
function edge(b: GeoBatch, k: number, line: readonly Chord[], thick: number) {
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]].map(([x, z, , , y]) => V(k * x, y, z)),
      d = q.clone().sub(p),
      wide = (c: Chord) => thick * 0.7 * Math.min(1, 0.12 + (c[2] - c[1]) / 1.1);
    b.add(
      cyl(wide(line[i]), wide(line[i - 1]), d.length() + thick * 0.4, 4).rotateX(Math.PI / 2),
      new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), d.clone().normalize())).setPosition(p.add(q).multiplyScalar(0.5)),
      WHITE,
    );
  }
}

/* ---------- the nose ---------- */
/** A long needle with a gold spine and a pair of small red fins. Loaded guns give it four rune-lit barrels, the great arrow a barbed head. */
const nose: Build = (y, _k, way) => {
  const great = way === 'great',
    far = great ? 0.7 : 0,
    barrels: { g: THREE.Group; x: number; up: number }[] = [];
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: -8.0 - far, w: 0.02, h: 0.02, y: 0.03 },
        { z: -6.6 - far, w: 0.17, h: 0.14, y: 0.04, p: 2.4 },
        { z: -4.6, w: 0.34, h: 0.27, y: 0.05, p: 2.6 },
        { z: -2.6, w: 0.56, h: 0.38, y: 0.07, p: 2.6 },
      ],
      12,
      (c, i, j) => c.setHex(i === 0 ? RED : j > 6 && j < 11 ? SLATE : IVORY),
    );
    b.gold.add(box(0.07, 0.07, 4.2), M(0, 0.28, -4.9, 0.045), WHITE);
    // bands of gold where the needle is joined
    for (const [z, r] of [[-3.5, 0.4], [-5.5, 0.27]]) b.gold.add(new THREE.TorusGeometry(r, 0.04, 6, 20), M(0, 0.05, z, 0, 0, 0, 1.12, 0.92, 1), WHITE); // prettier-ignore
    for (const k of sides) {
      plate(b, [[0.3, -3.6], [1.5, -2.5], [1.75, -1.7], [0.5, -2.3]], k, 0.0, 0.1, RED); // prettier-ignore
      b.glow.add(box(0.05, 0.06, 2.6), M(k * 0.3, 0.14, -5.2, 0, k * -0.07), WHITE);
      if (great) {
        plate(b, [[0.04, -8.9], [0.3, -7.7], [0.62, -6.5], [0.2, -6.9], [0.06, -6.8]], k, 0.05, 0.12, STONE, true); // prettier-ignore
        b.glow.add(box(0.05, 0.05, 0.9), M(k * 0.2, 0.17, -7.55, 0, k * 0.2), WHITE);
      }
    }
  }, SOLID);
  if (!great)
    for (const k of sides)
      for (const up of sides) {
        const g = y.hinge(k * 0.36, 0.05 + up * 0.2, -3.5);
        y.piece(g, b => {
          wear(b.paint, 'stone', () => b.paint.add(cyl(0.1, 0.13, 1.3, 6).rotateX(Math.PI / 2), M(0, 0, -0.5), STONE));
          b.gold.add(cyl(0.05, 0.05, 1.5, 6).rotateX(Math.PI / 2), M(0, 0, -1.6), WHITE);
          for (const z of [-1.15, 0.12]) b.gold.add(new THREE.TorusGeometry(0.12, 0.035, 5, 12), M(0, 0, z), WHITE);
          b.glow.add(box(0.04, 0.05, 0.8), M(k * 0.115, 0, -0.5), WHITE);
        }, ['paint']);
        barrels.push({ g, x: k, up });
      }
  return m => {
    for (const { g, x, up } of barrels) {
      const open = m.brink * 0.13; // they stand off from the needle as the guns load
      g.position.set(x * (0.36 + open), 0.05 + up * (0.2 + open), -3.5 - m.brink * 0.3);
    }
  };
};

/* ---------- the blades ---------- */
/** How far the four are shut: a little for any boost, and all the way at the sound barrier. */
const shut = (m: HullMotion) => clamp(m.boost * 0.3 + m.brink * 0.7, 0, 1);
function pose(g: THREE.Object3D, k: number, up: number, m: HullMotion) {
  const q = shut(m);
  g.rotation.set(0, k * -0.2 * q, k * (up * (0.44 - q * 0.36 + Math.sin(m.t * 1.5) * 0.012) + m.steer * k * 0.07));
}
const DAGGER: readonly Chord[] = [
    [0, -0.3, 2.3, 0.24, 0],
    [1.7, 0.75, 2.45, 0.17, 0],
    [2.95, 1.7, 2.75, 0.1, 0],
    [4.2, 3.35, 3.4, 0.01, 0],
  ],
  blades: Build = (y, k, way) => {
    const pair = [1, -1].map(up => {
      const g = y.hinge(k * 0.1, up * 0.08, 0.6),
        lid = y.hinge(0, 0.15, 0.3, g);
      y.piece(g, b => {
        const under = up > 0 ? SLATE : DARK;
        [IVORY, up > 0 ? IVORY : SLATE, up > 0 ? RED : IVORY].forEach((hex, i) => panel(b.paint, k, DAGGER[i], DAGGER[i + 1], hex, under));
        edge(b.gold, k, DAGGER, 0.11);
        // what shows once the lid is up
        for (let i = 0; i < 3; i++) b.glow.add(box(0.9, 0.05, 0.12), M(k * 0.92, 0.2, 0.95 + i * 0.38, 0, k * -0.2), WHITE);
        if (way === 'wake')
          // slots along the back that the wake is torn from
          for (let i = 0; i < 5; i++) {
            const x = 1.45 + i * 0.44;
            b.gold.add(box(0.28, 0.19 - i * 0.02, 0.5), M(k * x, 0.02, 2.24 + i * 0.13), WHITE);
            b.glow.add(box(0.19, 0.09, 0.06), M(k * x, 0.02, 2.5 + i * 0.13), WHITE);
          }
        else {
          // the drum that the ring comes out of
          wear(b.paint, 'stone', () => b.paint.add(cyl(0.42, 0.46, 0.26, 10), M(k * 2.25, 0.08, 1.85), STONE));
          b.gold.add(new THREE.TorusGeometry(0.44, 0.05, 6, 20), M(k * 2.25, 0.2, 1.85, Math.PI / 2), WHITE);
          b.glow.add(new THREE.TorusGeometry(0.27, 0.045, 6, 20), M(k * 2.25, 0.22, 1.85, Math.PI / 2), WHITE);
        }
        b.glow.add(box(0.06, 0.05, 1.5), M(k * 3.1, 0.1, 2.3, 0, k * 0.95), WHITE);
      }, SOLID);
      y.piece(lid, b => {
        plate(b, [[0.35, 0], [1.5, 0.68], [1.5, 1.65], [0.35, 1.6]], k, 0.06, 0.1, STONE, true); // prettier-ignore
        runes(b.glow, 3, 0.34, M(k * 0.52, 0.17, 0.95, 0, k * 1.42));
      }, ['paint']);
      return { up, g, lid };
    });
    y.piece(y.group, b => {
      // the pin that both turn on
      wear(b.paint, 'stone', () => b.paint.add(cyl(0.42, 0.42, 2.3, 8).rotateX(Math.PI / 2), M(k * 0.12, 0, 1.55), STONE2));
      for (const z of [0.5, 1.55, 2.6]) b.gold.add(new THREE.TorusGeometry(0.43, 0.06, 6, 18), M(k * 0.12, 0, z), WHITE);
    }, SOLID);
    return m => {
      for (const { up, g, lid } of pair) {
        pose(g, k, up, m);
        lid.rotation.x = -0.02 - m.brink * 0.26;
      }
    };
  };

/* ---------- the engine ---------- */
/** Carved stones turning round a gold throat, with a fan in it that turns the other way. The stones stand out from the light as the barrier comes near. */
function turbine(y: Yard, R: number, stones: number, long: number, at: THREE.Object3D) {
  const outer = y.hinge(0, 0, 0, at),
    inner = y.hinge(0, 0, 0.12 * R, at),
    w = (TAU * R) / stones;
  y.piece(outer, b => {
    for (let i = 0; i < stones; i++) {
      const a = (i / stones) * TAU,
        put = (r: number) => M(Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a);
      wear(b.paint, 'stone', () => b.paint.add(box(0.3 * R, w * 0.84, 0.82 * R * long), put(R), i % 3 ? STONE : STONE2, { jitter: 0.04 }));
      b.gold.add(box(0.1 * R, w * 0.5, 0.95 * R * long), put(R * 1.13), WHITE);
      b.glow.add(box(0.04, w * 0.14, 0.5 * R * long), put(R * 1.19), WHITE);
    }
  }, ['paint']);
  y.piece(inner, b => {
    b.gold.add(new THREE.TorusGeometry(R * 0.72, R * 0.07, 6, 28), M(), WHITE);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      blade(b.gold, R * 0.62, R * 0.2, R * 0.06, WHITE, M(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7, 0).multiply(new THREE.Matrix4().makeRotationZ(a)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2 + 0.35)));
    }
  }, []);
  y.piece(at, b => {
    for (const s of sides) b.gold.add(new THREE.TorusGeometry(R * (s > 0 ? 0.8 : 0.86), R * 0.075, 6, 28), M(0, 0, s * 0.46 * R * long), WHITE);
    b.gem.add(new THREE.OctahedronGeometry(R * 0.34, 0), M(0, 0, 0, 0, 0, 0, 0.8, 0.8, 1.9), WHITE);
    for (const [r, z] of [[0.7, 0.4], [0.4, 0.3]]) b.glow.add(new THREE.TorusGeometry(R * r, R * 0.042, 6, 32), M(0, 0, z * R), WHITE); // prettier-ignore
    b.glow.add(new THREE.CylinderGeometry(R * 0.87, R * 0.87, R * 0.6 * long, 24, 1, true).rotateX(Math.PI / 2), M(), WHITE);
  }, []);
  return (m: HullMotion) => {
    outer.rotation.z = m.t * (0.7 + m.boost * 2.4);
    inner.rotation.z = -m.t * (1.6 + m.boost * 5);
    outer.scale.set(1 + m.brink * 0.13, 1 + m.brink * 0.13, 1);
  };
}
const engine: Build = (y, _k, way) => {
  const skim = way === 'shave',
    at = y.hinge(0, 0.1, 3.3),
    // to break through, twelve heavy stones and four claws; to skim past rock, a slimmer ring twice as deep, between long runners
    move = skim ? turbine(y, 0.96, 9, 1.6, at) : turbine(y, 1.1, 12, 1.05, at);
  y.piece(y.group, b => {
    loft(
      b.paint,
      [
        { z: 0.8, w: 0.6, h: 0.44, y: 0.1, p: 2.6 },
        { z: 2.4, w: 0.42, h: 0.38, y: 0.12, p: 2.6 },
        { z: 3.0, w: 0.2, h: 0.2, y: 0.12 },
      ],
      12,
      (c, _i, j) => c.setHex(j > 6 && j < 11 ? SLATE : IVORY),
    );
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2,
        put = (r: number, z: number) => M(Math.cos(a) * r, 0.12 + Math.sin(a) * r, z, 0, 0, a - Math.PI / 2),
        hex = i < 2 ? RED : SLATE;
      b.gold.add(box(0.13, 0.8, 0.4), put(0.62, 2.75), WHITE);
      if (skim) {
        blade(b.paint, 4.6, 0.3, 0.14, hex, put(1.24, 1.5), 0.1, 0.5);
        b.glow.add(box(0.05, 0.05, 1.9), put(1.38, 3.4), WHITE);
      } else blade(b.paint, 3.0, 0.42, 0.16, hex, put(0.98, 2.0), 0.42, 0.45);
    }
  }, SOLID);
  return move;
};

/* ---------- all three ---------- */
/** Stone plates down the back with light between them. */
const spine: Build = y => {
  const bones = Array.from({ length: 4 }, (_, i) => {
    const g = y.hinge(0, 0.5 - i * 0.03, 0.1 + i * 0.52);
    y.piece(g, b => {
      for (const k of sides) plate(b, [[0.03, -0.3], [0.3, 0.02], [0.24, 0.42], [0.03, 0.3]], k, 0, 0.13, i % 2 ? STONE2 : STONE, true); // prettier-ignore
      b.gem.add(new THREE.OctahedronGeometry(0.12, 0), M(0, 0.12, 0.05, 0, 0, 0, 0.8, 0.8, 2), WHITE);
    }, []);
    return g;
  });
  return m => bones.forEach((g, i) => (g.position.y = 0.5 - i * 0.03 + Math.max(0, Math.sin(m.t * 3 - i * 0.9)) * 0.03 + m.brink * 0.08));
};
/** Each blade runs on past its end as light. */
const lights: Build = (y, k) => {
  const pair = [1, -1].map(up => {
    const g = y.hinge(k * 0.1, up * 0.08, 0.6);
    y.piece(g, b => {
      panel(b.film, k, [3.4, 2.75, 3.05, 0.03, 0], [4.2, 3.3, 3.8, 0.03, 0], WHITE, WHITE);
      panel(b.film, k, [4.2, 3.3, 3.8, 0.03, 0], [4.8, 4.5, 4.55, 0.01, 0], WHITE, WHITE);
    }, []);
    return { up, g };
  });
  return m => {
    for (const { up, g } of pair) pose(g, k, up, m);
  };
};

export const CROSSED: Suit = {
  surface: 'swift',
  strike: [['head', nose]],
  boom: [['wings', blades]],
  dive: [['tail', engine]],
  whole: [
    ['core', spine],
    ['wings', lights],
  ],
  sheds: { dive: ['sail', 'drives'], boom: ['wings'] },
  vents: { dive: [0.34, 0.12, 3.6, 1.5] },
};
