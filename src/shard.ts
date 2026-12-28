/* SKYHENGE GUARDIANS / shard.ts
   The Shard: a black ship that was broken, and is held together by the light inside it. The hull is four slanted cuts of one long
   crystal, the wings are three slabs each and the fin is two, with gold along every broken edge and a long heart of light down the
   middle. No piece touches another. They drift apart as it falls, draw out into a line behind the nose while it boosts, and swing
   round to the front as a disc of mirrors for its Space move.
   A hull faces -z. Moving pieces are their own groups and are driven by `flex`. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { M, box } from './world';
import { Yard, blade, facets, sides } from './yard';
import { canopy } from './crafts';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials, RGB } from './types';

const WHITE = 0xffffff,
  SIZE = 0.88, // drawn larger than it flies
  FRONT = new THREE.Vector3(0, 0, 1);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A square bar from `a` to `c`, `w` across and `h` tall, standing along `up`. */
const beam = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, w: number, h: number, up = V(0, 1, 0)) => {
  const z = c.clone().sub(a),
    L = z.length();
  z.divideScalar(L);
  const x = up.clone().cross(z).normalize();
  to.add(box(w, h, L * 1.03), new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a.clone().add(c).multiplyScalar(0.5)), WHITE, { jitter: 0.05 });
};

/** One piece: where it sits when whole, how far it drifts when apart, how it turns as it does, and its own small sway. */
interface Bit {
  readonly g: THREE.Group;
  readonly at: THREE.Vector3;
  readonly far: THREE.Vector3;
  readonly spin: THREE.Vector3;
  readonly w: number;
}
/** How thick the crystal the hull was cut from is, from bow to stern. */
const girth = (z: number) => (z < -1.2 ? 0.95 * Math.sin(Math.min(1, (z + 5.2) / 4) * 1.5) ** 0.85 : z < 1 ? 0.95 : 0.95 - (z - 1) * 0.2);
/** The four cuts: from z, to z, and how far each break slants. */
const CUTS: readonly (readonly [z0: number, z1: number, slant0: number, slant1: number])[] = [
  [-5.2, -2.75, 0, 0.5],
  [-2.45, -0.35, 0.5, -0.4],
  [-0.02, 1.45, -0.4, 0.45],
  [1.8, 2.9, 0.45, 0],
];
const DRIFT: readonly RGB[] = [
  [0.3, 0.5, -2.6],
  [-0.7, 0.9, -0.9],
  [0.6, -0.8, 0.7],
  [-0.2, 0.3, 2.2],
];

/** The same broken ship in another stone: `dark` for the faces and `pale` for the ones that catch the light. */
const broken =
  (dark: number, pale: number) =>
  (mats: HullMaterials): Hull => {
    const y = new Yard(mats),
      q = seeded(9),
      bits: Bit[] = [],
      bit = (at: THREE.Vector3, far: THREE.Vector3, fill: Parameters<Yard['piece']>[1]) => {
        const g = y.hinge(at.x, at.y, at.z);
        y.piece(g, fill, ['paint']);
        bits.push({ g, at, far, spin: V(q() - 0.5, q() - 0.5, (q() - 0.5) * 1.6), w: q() * 6 });
        return g;
      };
    // the hull in four cuts. Each break slants, shows light, and leaves a gap
    let stern: THREE.Object3D = y.group;
    CUTS.forEach(([z0, z1, s0, s1], n) => {
      const mid = (z0 + z1) / 2,
        N = 6,
        ring = (z: number, slant: number) =>
          Array.from({ length: N }, (_, j) => {
            const a = ((j + 0.5) / N) * TAU,
              r = Math.max(girth(z), 0.02),
              up = Math.sin(a) * r * 0.86;
            return V(Math.cos(a) * r, up, z - mid + up * slant);
          });
      stern = bit(V(0, 0, mid), V(...DRIFT[n]), b => {
        const bow = ring(z0, s0),
          aft = ring(z1, s1),
          pts = [...bow, ...aft],
          side = (j: number) => [[j, (j + 1) % N, j + N], [(j + 1) % N, ((j + 1) % N) + N, j + N]] as [number, number, number][]; // prettier-ignore
        facets(b.paint, pts, [0, 2, 3, 4, 5].flatMap(side), dark);
        facets(b.paint, pts, side(1), pale);
        for (const [end, face] of [[bow, -1], [aft, 1]] as const) {
          const first = face < 0 ? 0 : N;
          facets(b.paint, pts, [1, 2, 3, 4].map(j => [first, first + j, first + j + 1] as const), dark);
          if (n + (face > 0 ? 1 : 0) === 0) continue; // the point of the bow
          const c = end.reduce((t, v) => t.add(v), V(0, 0, 0)).divideScalar(N);
          end.forEach((u, j) => beam(b.gold, u, end[(j + 1) % N], 0.09, 0.09));
          const lit = end.map(v => v.clone().sub(c).multiplyScalar(0.72).add(c).add(V(0, 0, face * 0.03))),
            white = new THREE.Color(WHITE),
            m = c.clone().add(V(0, 0, face * 0.03));
          lit.forEach((u, j) => (face > 0 ? b.glow.tri(m, u, lit[(j + 1) % N], white) : b.glow.tri(m, lit[(j + 1) % N], u, white)));
        }
        if (n === 1) canopy(b.gem, b.gold, 0.62, -1.0, 0.9, 0.4, 0.42);
      });
    });
    for (const k of sides) y.vent(k, 0.2, 0, 0.6, 1, stern);
    // wings that droop, each snapped into three slabs
    for (const k of sides)
      for (let i = 0; i < 3; i++) {
        const out = 1.57 + i * 1.05;
        bit(V(k * out, 0.35 - (out - 1.22) * 0.62, 0.15 + i * 0.85), V(k * (0.5 + i * 0.7), [1.1, -0.9, 1.3][i], [-0.7, 0.9, -0.4][i]), b => {
          const lean = M(0, 0, 0, 0, 0, k * -0.555),
            L = 1.7 - i * 0.42,
            thick = 0.13 - i * 0.025,
            up = V(0, 1, 0).applyMatrix4(lean),
            rim = [V(-0.42 * k, 0, -L), V(0.42 * k, 0, -L + 0.62), V(0.42 * k, 0, L * 0.95), V(-0.42 * k, 0, L * 0.8)].map(v => v.applyMatrix4(lean)),
            pts = [...rim.map(v => v.clone().addScaledVector(up, thick)), ...rim.map(v => v.clone().addScaledVector(up, -thick))],
            run = (a: number, c: number, to: GeoBatch, w: number, h: number) => beam(to, rim[a].clone().lerp(rim[c], 0.06), rim[c].clone().lerp(rim[a], 0.06), w, h, up);
          facets(b.paint, pts, [[0, 1, 2], [0, 2, 3]], i === 1 ? pale : dark); // prettier-ignore
          facets(b.paint, pts, [[4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap(j => [[j, (j + 1) % 4, j + 4], [(j + 1) % 4, ((j + 1) % 4) + 4, j + 4]] as [number, number, number][])], dark); // prettier-ignore
          run(0, 1, b.gold, 0.12, thick * 2.6);
          run(2, 3, b.gold, 0.06, thick * 1.1);
          run(3, 0, b.glow, 0.1, 0.12);
          if (i < 2) run(1, 2, b.glow, 0.1, 0.12);
        });
      }
    // a tall fin in two pieces
    for (const i of [0, 1])
      bit(V(0, 1.25 + i * 0.95, 1.5 + i * 0.75), V([0.8, -0.9][i], 0.9 + i * 0.8, [-0.5, 1.2][i]), b => {
        blade(b.paint, 2 - i * 0.6, 0.8 - i * 0.25, 0.12, i ? pale : dark, M(0, 0, -0.9 + i * 0.3, -0.45, 0, Math.PI / 2), 0, 0.45);
        beam(b.gold, V(0, -0.42 + i * 0.1, -0.9 + i * 0.3), V(0, 0.42 - i * 0.05, 0.3), 0.1, 0.1);
        beam(b.glow, V(0, -0.44, -0.2), V(0, -0.36 + i * 0.05, 0.75), 0.09, 0.07);
      });
    // what holds it together
    const heart = y.hinge(0, 0, 0);
    y.piece(heart, b => b.glow.add(new THREE.OctahedronGeometry(0.34), M(0, 0, -0.2, 0, 0, 0, 1, 1, 7.5), WHITE), []);
    // the glass of its mirror, which is only there while the pieces hold it
    const glass = y.hinge(0, 0, -5.3);
    y.piece(glass, b => {
      const rim = Array.from({ length: 6 }, (_, i) => V(Math.cos((i / 6) * TAU) * 2.2, Math.sin((i / 6) * TAU) * 2.2, 0));
      rim.forEach((u, i) => {
        const w = rim[(i + 1) % 6];
        facets(b.gem, [V(0, 0, 0.16), V(0, 0, -0.16), u, w], [[0, 2, 3], [1, 3, 2]], WHITE); // prettier-ignore
        beam(b.glow, u, w, 0.08, 0.08, FRONT);
      });
    }, []);
    y.group.scale.setScalar(SIZE);
    y.group.position.y = 0.15;
    const to = new THREE.Vector3(),
      out = new THREE.Vector3(),
      flat = new THREE.Matrix4(),
      face = new THREE.Quaternion();
    let turn = 0;
    return y.done([0.25, 0.15, -4.4 * SIZE], m => {
      const p = m.apart,
        line = p * clamp(m.boost, 0, 1), // boosting, the pieces fall into line behind the nose
        shut = smooth(0, 1, m.guard);
      turn += m.dt * (2 + shut * 5);
      bits.forEach((s, i) => {
        const idle = Math.sin(m.t * 1.4 + s.w) * 0.025,
          wide = (1 + p * 0.22) * (1 - line * 0.5);
        s.g.position.set(s.at.x * wide + s.far.x * 0.75 * p * (1 - line), s.at.y * wide + s.far.y * 0.75 * p * (1 - line) + idle, s.at.z * (1 + line * 0.45) + s.far.z * 0.6 * p);
        s.g.rotation.set(s.spin.x * p * 0.6, s.spin.y * p * 0.5, s.spin.z * p * 0.8 + (i > 3 && i < 10 ? m.steer * -0.12 : 0));
        if (!shut) return;
        // the mirror: every piece swings round to the front and lies flat, end out from the middle, like petals
        const a = turn + (((i * 5) % bits.length) / bits.length) * TAU;
        s.g.position.lerp(to.set(Math.cos(a) * 2.4, Math.sin(a) * 2.4, -5.4 - (i % 3) * 0.12), shut);
        flat.makeBasis(out.set(Math.sin(a), -Math.cos(a), 0), FRONT, to.set(Math.cos(a), Math.sin(a), 0));
        s.g.quaternion.slerp(face.setFromRotationMatrix(flat), shut);
      });
      glass.visible = shut > 0.02;
      glass.scale.setScalar(Math.max(shut, 0.01));
      glass.rotation.z = -turn * 0.5;
      heart.rotation.z = m.t * 0.8;
      heart.scale.set(1 + p * 0.35, 1 + p * 0.35, (1 + line * 0.5) * (1 - shut * 0.55));
    });
  };
export const shardCraft = broken(0x23202a, 0x4a4350);
/** Stands in until the Shard has a creature skin of its own: the same ship in white stone. */
export const shardRelic = broken(0xd9d3cb, 0xf4efe6);
