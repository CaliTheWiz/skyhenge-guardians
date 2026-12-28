/* SKYHENGE GUARDIANS / shard.ts
   The Shard: a craft of black stone that was smashed and never stopped breaking. It is really cut: each part of the hull is one
   solid, split along random planes, so the pieces fit exactly when it slams shut and at no other time. Every piece is a weight
   on a spring of its own. They bob, turn, trade places and lag behind the turns; whole slices of the ship jump sideways and back,
   leaving an echo where they were; splinters blow through it and light arcs from piece to piece. Nothing here plays an animation
   twice.
   A hull faces -z. It is one skin over many bones, a bone to a piece, so all of it is drawn in five calls. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, seeded, smooth } from './config';
import { box } from './world';
import { Yard, facets, sides } from './yard';
import type { GeoBatch } from './world';
import type { Hull, HullMaterials } from './types';

const WHITE = 0xffffff,
  SIZE = 0.9,
  SPLINTERS = 26,
  ARCS = 11,
  ECHOES = 9,
  CALM = matchMedia('(prefers-reduced-motion: reduce)').matches,
  FRONT = new THREE.Vector3(0, 0, 1),
  SIDE = new THREE.Vector3(1, 0, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A square bar from `a` to `c`, `w` across and `h` tall, standing along `up`. */
export const beam = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, w: number, h: number, up = V(0, 1, 0), col: THREE.ColorRepresentation = WHITE) => {
  const z = c.clone().sub(a),
    L = z.length();
  z.divideScalar(L);
  const x = up.clone().cross(z).normalize();
  to.add(box(w, h, L * 1.03), new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a.clone().add(c).multiplyScalar(0.5)), col, { jitter: 0.05 });
};

/* ---------- breaking a solid ---------- */
/** A convex solid. `cut` marks the faces that breaking made. */
export type Face = { readonly pts: THREE.Vector3[]; readonly cut: boolean };
/** The smallest convex solid round some points. No four of them may lie in one plane. */
export const wrap = (pts: readonly THREE.Vector3[]): Face[] => {
  const out: Face[] = [],
    n = new THREE.Vector3();
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++)
      for (let k = j + 1; k < pts.length; k++) {
        n.crossVectors(pts[j].clone().sub(pts[i]), pts[k].clone().sub(pts[i]));
        let over = false,
          under = false;
        for (let q = 0; q < pts.length && !(over && under); q++) {
          if (q === i || q === j || q === k) continue;
          pts[q].clone().sub(pts[i]).dot(n) > 0 ? (over = true) : (under = true);
        }
        if (over !== under) out.push({ pts: [pts[i], pts[j], pts[k]], cut: false });
      }
  return out;
};
/** What is left of a solid behind a plane, with the new face closed over. */
export const slice = (faces: readonly Face[], n: THREE.Vector3, d: number): Face[] => {
  const out: Face[] = [],
    rim: THREE.Vector3[] = [];
  for (const f of faces) {
    const pts: THREE.Vector3[] = [];
    f.pts.forEach((p, i) => {
      const q = f.pts[(i + 1) % f.pts.length],
        a = p.dot(n) - d,
        b = q.dot(n) - d;
      if (a <= 0) pts.push(p);
      if (a <= 0 !== b <= 0) {
        const x = p.clone().lerp(q, a / (a - b));
        pts.push(x);
        rim.push(x);
      }
    });
    if (pts.length > 2) out.push({ pts, cut: f.cut });
  }
  if (rim.length > 2) {
    const c = middle(rim),
      u = rim[0].clone().sub(c).normalize(),
      w = n.clone().cross(u).normalize(),
      turn = (p: THREE.Vector3) => Math.atan2(p.clone().sub(c).dot(w), p.clone().sub(c).dot(u)),
      round = rim.sort((p, q) => turn(p) - turn(q)).filter((p, i, a) => p.distanceTo(a[(i + 1) % a.length]) > 1e-3);
    if (round.length > 2) out.push({ pts: round, cut: true });
  }
  return out;
};
export const middle = (pts: readonly THREE.Vector3[]) => pts.reduce((t, p) => t.addScaledVector(p, 1 / pts.length), V(0, 0, 0));
/** Breaks a solid into about `count` pieces: each keeps what lies nearest to its own point. `grain` below 1 makes them longer that way. */
export const shatter = (solid: readonly Face[], count: number, grain: THREE.Vector3, q: () => number): Face[][] => {
  const all = solid.flatMap(f => f.pts),
    size = new THREE.Box3().setFromPoints(all),
    c = middle(all),
    inside = (p: THREE.Vector3) =>
      solid.every(f => {
        const n = f.pts[1].clone().sub(f.pts[0]).cross(f.pts[2].clone().sub(f.pts[0]));
        return n.dot(p.clone().sub(f.pts[0])) * n.dot(c.clone().sub(f.pts[0])) > 0;
      }),
    seeds: THREE.Vector3[] = [];
  for (let i = 0; i < 4000 && seeds.length < count; i++) {
    const p = V(lerp(size.min.x, size.max.x, q()), lerp(size.min.y, size.max.y, q()), lerp(size.min.z, size.max.z, q()));
    if (inside(p) && seeds.every(s => s.clone().sub(p).multiply(grain).length() > 0.42)) seeds.push(p);
  }
  return seeds
    .map(a => {
      let left: Face[] = [...solid];
      for (const b of seeds) {
        if (a === b) continue;
        const n = b.clone().sub(a).multiply(grain).multiply(grain),
          d = a.clone().add(b).multiplyScalar(0.5).dot(n),
          L = n.length();
        left = slice(left, n.divideScalar(L), d / L - 0.022);
      }
      return left;
    })
    .filter(f => f.length > 3 && new THREE.Box3().setFromPoints(f.flatMap(x => x.pts)).getSize(V(0, 0, 0)).length() > 0.45);
};

/* ---------- the parts, whole ---------- */
/** Points with a little unevenness, so that it looks struck from stone and no four lie flat. */
export const rough = (pts: readonly (readonly [number, number, number])[], q: () => number, by = 0.05) => pts.map(([x, y, z]) => V(x + (q() - 0.5) * by, y + (q() - 0.5) * by, z + (q() - 0.5) * by));
const hull = (q: () => number) => {
  const ring = (z: number, w: number, h: number, y = 0) => Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * TAU) * w, y + Math.sin((i / 6) * TAU) * h, z] as const);
  return wrap(rough([[0, -0.1, -5.8], ...ring(-2.2, 0.62, 0.42), ...ring(0.9, 1.08, 0.8, 0.08), ...ring(2.9, 0.62, 0.5, 0.2)], q));
};
/** A wing rises to a shoulder and then hooks down and forward, like a talon. `k` is its side. */
const inner = (k: number) => (q: () => number) =>
  wrap(rough([[k * 0.8, 0.1, -1.5], [k * 0.8, 0.2, 2.2], [k * 2.7, 0.95, -0.7], [k * 2.9, 0.95, 2.4], [k * 0.9, 0.45, 0.5], [k * 0.9, -0.12, 0.5], [k * 2.6, 1.12, 0.7], [k * 2.6, 0.76, 0.7]], q)); // prettier-ignore
const outer = (k: number) => (q: () => number) =>
  wrap(rough([[k * 2.75, 0.98, -1.2], [k * 2.95, 0.95, 2.6], [k * 4.5, -0.55, -2.9], [k * 4.1, -0.25, 0.9], [k * 2.9, 1.12, 0.6], [k * 2.8, 0.78, 0.6], [k * 4.05, 0.1, -0.9]], q)); // prettier-ignore
const fin = (q: () => number) => wrap(rough([[0, 0.7, 0.3], [0, 0.6, 2.7], [0.1, 2.5, 2.9], [-0.1, 2.25, 3.9], [0.16, 1.1, 1.7], [-0.16, 1.1, 1.7]], q)); // prettier-ignore

/** A part of a ship before it was broken. Pieces with the same `kind` may trade places. */
interface Part {
  readonly solid: (q: () => number) => Face[];
  readonly count: number;
  readonly kind: number;
  readonly grain: THREE.Vector3;
  /** How far its pieces stray, against the rest. */
  readonly stray?: number;
  /** Winds round the long axis as it falls. */
  readonly winds?: boolean;
  /** It runs: the joint it swings from and where in the stride it is. */
  readonly limb?: { readonly from: THREE.Vector3; readonly beat: number };
}
const CRAFT: readonly Part[] = [
  { solid: hull, count: 15, kind: 0, grain: V(1.1, 1.3, 0.5), winds: true },
  ...sides.flatMap(k => [
    { solid: inner(k), count: 5, kind: 1, grain: V(1, 0.4, 0.55) },
    { solid: outer(k), count: 6, kind: 2, grain: V(0.9, 0.5, 0.6) },
  ]),
  { solid: fin, count: 4, kind: 1, grain: V(0.4, 1, 0.6) },
];
/** Ninetail, its skin: a fox of midnight stone, broken the same way, running on nothing. Each of its nine tails is one colour of the
    light, with a white tip. The head holds together best, or there is no fox to see. */
const lump = (pts: readonly (readonly [number, number, number])[]) => (q: () => number) => wrap(rough(pts, q));
const leg = (k: number, z: number, beat: number, kind: number, hind: boolean): Part => ({
  solid: lump([[k * 0.42, 0.35, z - 0.4], [k * 0.42, 0.3, z + 0.45], [k * 0.75, 0.15, z], [k * 0.3, 0, z], [k * 0.62, -0.9, z + (hind ? 0.5 : -0.15)], [k * 0.38, -0.95, z + (hind ? 0.65 : 0.1)], [k * 0.52, -1.75, z + (hind ? -0.1 : -0.5)], [k * 0.42, -1.65, z + (hind ? 0.2 : -0.15)]]), // prettier-ignore
  count: 4,
  kind,
  grain: V(1, 0.7, 1),
  stray: 0.4,
  limb: { from: V(k * 0.5, 0.2, z), beat },
});
const FOX: readonly Part[] = [
  // the head: a wedge with a long muzzle, and ears that stand up tall
  { solid: lump([[0.1, 0.62, -5], [-0.1, 0.62, -5], [0, 0.48, -4.95], [0.72, 1.02, -3.5], [-0.72, 1.02, -3.5], [0.4, 1.5, -3.35], [-0.4, 1.5, -3.35], [0.5, 0.55, -3.2], [-0.5, 0.55, -3.2], [0, 1.25, -2.75], [0, 0.5, -2.8]]), count: 6, kind: 0, grain: V(1, 1, 0.8), stray: 0.28 }, // prettier-ignore
  ...sides.map((k): Part => ({ solid: lump([[k * 0.15, 1.35, -3.3], [k * 0.72, 1.1, -3.2], [k * 0.45, 1.3, -2.95], [k * 0.7, 2.75, -2.9]]), count: 2, kind: 3, grain: V(1, 0.6, 1), stray: 0.3 })), // prettier-ignore
  // chest and haunches
  { solid: lump([[0.35, 1.0, -3], [-0.35, 1.0, -3], [0, 0.45, -3], [0.72, 0.55, -1.7], [-0.72, 0.55, -1.7], [0.3, 1.12, -1.5], [-0.3, 1.12, -1.5], [0, -0.35, -1.7], [0.48, 0.45, 0.3], [-0.48, 0.45, 0.3], [0, 0.95, 0.3], [0, -0.05, 0.3]]), count: 10, kind: 1, grain: V(1, 1, 0.7), stray: 0.6 }, // prettier-ignore
  { solid: lump([[0.45, 0.45, 0.35], [-0.45, 0.45, 0.35], [0, 0.95, 0.35], [0, -0.05, 0.35], [0.7, 0.5, 1.6], [-0.7, 0.5, 1.6], [0, 1.15, 1.5], [0, -0.1, 1.5], [0.2, 0.75, 2.5], [-0.2, 0.72, 2.5]]), count: 7, kind: 1, grain: V(1, 1, 0.7), stray: 0.6 }, // prettier-ignore
  ...sides.flatMap((k, i) => [leg(k, -1.8, i * 0.9, 4 + i, false), leg(k, 1.45, 2.9 + i * 0.7, 6 + i, true)]),
];
/** Tails: how many, and how many shards long. */
const TAILS = 9,
  LINKS = 9;

/* ---------- one piece ---------- */
interface Piece {
  readonly bone: THREE.Bone;
  /** Where it fits. */
  readonly home: THREE.Vector3;
  /** Away from the middle of the ship. */
  readonly out: THREE.Vector3;
  readonly axis: THREE.Vector3;
  /** Pieces of a kind may trade places. */
  readonly kind: number;
  readonly faces: Face[];
  /** Nothing about two pieces is alike: how fast each bobs, how stiff its spring is, how far it strays. */
  readonly w: readonly [number, number, number, number];
  readonly stiff: number;
  readonly stray: number;
  readonly part: Part;
  readonly at: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Thrown sideways with its slice of the ship. */
  readonly jump: THREE.Vector3;
  a: number;
  av: number;
  seat: number;
  /** Its turn to be thrown by the gun (-1 for never), and its size, which is nothing while it is out. */
  lent: number;
  size: number;
}
/** White light goes in and comes out of every break split, as it does from a prism: red at the bow, violet at the stern. */
export const split = (z: number, x: number) => new THREE.Color().setHSL((((z + 5.8) / 9.6) * 0.86 + Math.abs(x) * 0.05 + 1) % 1, 1, 0.56),
  HUES = [new THREE.Color(1, 1, 1), new THREE.Color(0.06, 0.8, 1), new THREE.Color(1, 0.08, 0.45)];

/** One face of a solid round the origin, turned outward. */
export const facetsLit = (to: GeoBatch, pts: readonly THREE.Vector3[], a: number, c: number, d: number, col: THREE.Color) => {
  const n = pts[c].clone().sub(pts[a]).cross(pts[d].clone().sub(pts[a]));
  n.dot(pts[a].clone().add(pts[c]).add(pts[d])) > 0 ? to.tri(pts[a], pts[c], pts[d], col) : to.tri(pts[a], pts[d], pts[c], col);
};
/** Whatever these parts are, broken, in these stones. */
const broken =
  (parts: readonly Part[], stones: readonly number[], tailed = false) =>
  (mats: HullMaterials): Hull => {
    // its own light, as bright as the ship's but with a colour at every corner
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    lit.color = (mats.glow as THREE.MeshBasicMaterial).color;
    const y = new Yard({ ...mats, glow: lit }),
      q = seeded(23),
      bones: THREE.Bone[] = [],
      bone = (p: THREE.Vector3) => {
        const b = new THREE.Bone();
        b.position.copy(p);
        y.group.add(b);
        bones.push(b);
        return b;
      },
      pieces: Piece[] = [];
    for (const part of parts)
      for (const faces of shatter(part.solid(q), part.count, part.grain, q)) {
        const home = middle(faces.flatMap(f => f.pts)),
          out = V(home.x, home.y - 0.1, home.z * 0.12);
        if (out.length() < 0.2) out.set(q() - 0.5, q() - 0.5, 0);
        pieces.push({
          bone: bone(home),
          home,
          out: out.normalize(),
          axis: V(q() - 0.5, q() - 0.5, q() - 0.5).normalize(),
          kind: part.kind,
          part,
          faces,
          w: [1.1 + q() * 2.4, 0.9 + q() * 2.2, 1.3 + q() * 2.6, q() * 60],
          stiff: 0.55 + q() * 1.1,
          stray: (0.6 + q() * 0.9) * (part.stray ?? 1),
          at: home.clone(),
          v: V(0, 0, 0),
          jump: V(0, 0, 0),
          a: 0,
          av: 0,
          seat: pieces.length,
          lent: -1,
          size: 1,
        });
      }
    const N = pieces.length;
    pieces.filter(s => s.kind).sort((a, b) => b.home.lengthSq() - a.home.lengthSq()).slice(0, CFG.pieces).forEach((s, i) => (s.lent = i));
    // splinters that blow through it, light that arcs across it, what is left where a slice was, and the break in the middle
    const chips = Array.from({ length: SPLINTERS }, () => ({ bone: bone(V(0, 0, 0)), r: 0.9 + q() * 2.6, a: q() * TAU, z: q(), v: 0.5 + q(), s: 0.5 + q() * 0.9, w: (q() - 0.5) * 9 })),
      arcs = Array.from({ length: ARCS }, () => ({ bone: bone(V(0, 0, 0)), a: 0, b: 1, t: 0, w: 1 })),
      big = pieces.map((_, i) => i).sort((a, b) => pieces[b].faces.length - pieces[a].faces.length),
      echoes = big.slice(0, ECHOES).map(of => ({ bone: bone(pieces[of].home), of, t: q() * 0.2, on: 0 })),
      tails = Array.from({ length: tailed ? TAILS * LINKS : 0 }, (_, i) => ({ bone: bone(V(0, 0, 0)), n: Math.floor(i / LINKS), j: i % LINKS, at: V(0, 0.8, 2.4), v: V(0, 0, 0), jump: 0 })),
      rifts = [0, 1, 2].map(i => bone(V(0, 0.05, [-2, 0.2, 1.9][i])));
    y.pelt(bones, (b, bind) => {
      const stone = new THREE.Color(),
        m = V(0, 0, 0);
      pieces.forEach((s, i) => {
        bind(() => [i, i, 0]);
        b.paint.crisp = 1;
        const c = middle(s.faces.flatMap(f => f.pts));
        s.faces.forEach((f, j) => {
          const mid = middle(f.pts),
            n = f.pts[1].clone().sub(f.pts[0]).cross(f.pts[2].clone().sub(f.pts[0])),
            flip = n.dot(m.subVectors(mid, c)) < 0,
            put = (to: GeoBatch, u: THREE.Vector3, v: THREE.Vector3, w: THREE.Vector3, col: THREE.Color, k?: readonly [number, number, number]) => {
              flip ? to.tri(u, w, v, col) : to.tri(u, v, w, col);
              if (k) [k[0], k[flip ? 2 : 1], k[flip ? 1 : 2]].forEach((v, n) => [0, 1, 2].forEach(c => (to.col[to.col.length - 9 + n * 3 + c] *= v)));
            },
            R = f.pts.length;
          if (!f.cut) {
            stone.setHex(stones[(i * 7 + j) % stones.length]).multiplyScalar(0.8 + q() * 0.4);
            for (let e = 1; e < R - 1; e++) put(b.paint, f.pts[0], f.pts[e], f.pts[e + 1], stone);
            return;
          }
          // a broken face: gold round the rim, and light inside it
          const hue = split(mid.z - 1.2 + q() * 1.6, mid.x),
            lit = f.pts.map(p => p.clone().lerp(mid, 0.2));
          stone.setHex(WHITE);
          f.pts.forEach((p, e) => {
            const p2 = f.pts[(e + 1) % R];
            put(b.gold, p, p2, lit[(e + 1) % R], stone);
            put(b.gold, p, lit[(e + 1) % R], lit[e], stone);
            // molten at the rim, and black by the middle
            const p3 = f.pts.map(u => u.clone().lerp(mid, 0.42)),
              ring = (u: THREE.Vector3, v: THREE.Vector3, w: THREE.Vector3, ku: number, kv: number, kw: number) =>
                put(b.glow, u, v, w, hue, [ku, kv, kw]);
            ring(lit[e], lit[(e + 1) % R], p3[(e + 1) % R], 1, 1, 0.16);
            ring(lit[e], p3[(e + 1) % R], p3[e], 1, 0.16, 0.16);
            ring(mid, p3[e], p3[(e + 1) % R], 0.02, 0.16, 0.16);
          });
        });
      });
      chips.forEach((s, i) => {
        bind(() => [N + i, N + i, 0]);
        const L = 0.16 + q() * 0.3,
          w = 0.05 + q() * 0.09;
        facets(i % 3 ? b.paint : b.glow, [V(0, 0, -L), V(w, 0.02, 0), V(-w * 0.6, w, 0.02), V(-w * 0.5, -w, -0.02), V(0.02, 0, L * 0.7)], [[0, 1, 2], [0, 2, 3], [0, 3, 1], [4, 2, 1], [4, 3, 2], [4, 1, 3]], i % 3 ? stones[i % stones.length] : WHITE); // prettier-ignore
      });
      arcs.forEach((_, i) => {
        const at = N + SPLINTERS + i;
        bind(() => [at, at, 0]);
        // crooked, one long, and stretched between two pieces
        const pts = Array.from({ length: 6 }, (_, j) => V(j % 5 ? (q() - 0.5) * 2.2 : 0, j % 5 ? (q() - 0.5) * 2.2 : 0, j / 5 - 0.5));
        for (let j = 0; j < 5; j++) {
          const t = 0.16,
            [a, c] = [pts[j], pts[j + 1]],
            col = HUES[i % 3];
          for (const [x, z] of [[t, 0], [0, t]]) {
            const o = V(x, z, 0);
            for (const s of sides) (s > 0 ? b.glow.tri(a.clone().add(o), a.clone().sub(o), c, col) : b.glow.tri(c, a.clone().sub(o), a.clone().add(o), col));
            for (const s of sides) (s > 0 ? b.glow.tri(c.clone().add(o), c.clone().sub(o), a, col) : b.glow.tri(a, c.clone().sub(o), c.clone().add(o), col));
          }
        }
      });
      echoes.forEach((e, i) => {
        const at = N + SPLINTERS + ARCS + i;
        bind(() => [at, at, 0]);
        // only its edges, in one end of the split light or the other
        for (const f of pieces[e.of].faces)
          if (f.cut)
            f.pts.forEach((p, j) => {
              const w = f.pts[(j + 1) % f.pts.length],
                o = middle(f.pts).sub(p).setLength(0.045),
                c = HUES[1 + (i % 2)];
              for (const [u, v, x] of [[p, w, p.clone().add(o)], [w, p, p.clone().add(o)], [w, w.clone().add(o), p.clone().add(o)], [w.clone().add(o), w, p.clone().add(o)]]) b.glow.tri(u, v, x, c); // prettier-ignore
            });
      });
      tails.forEach((s, i) => {
        const at = N + SPLINTERS + ARCS + ECHOES + i;
        bind(() => [at, at, 0]);
        b.paint.crisp = 1;
        // a tail swells and then comes to a point: dark stone lit from inside, and a white tip, as a fox has
        const f = s.j / (LINKS - 1),
          w = 0.12 + 0.34 * Math.sin(Math.PI * Math.min(1, f * 0.85 + 0.12)),
          L = 0.42,
          tip = s.j === LINKS - 1,
          col = new THREE.Color().setHSL((0.5 + (s.n / (TAILS - 1)) * 0.46) % 1, 1, 0.56),
          pts = [V(0, 0, -L), V(w, -0.05, -q() * 0.12), V(0, w * 0.5, 0), V(-w, -0.05, q() * 0.12), V(0, -w * 0.5, 0), V((q() - 0.5) * 0.2, 0, tip ? L * 2.8 : L * 1.25)],
          back = [[5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]] as const; // prettier-ignore
        facets(b.paint, pts, [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1]], stones[(s.n + s.j) % stones.length]);
        if (tip) for (const [a, c, d] of back) facetsLit(b.glow, pts, a, c, d, HUES[0]);
        else {
          facets(b.paint, pts, back, stones[(s.n * 3 + s.j) % stones.length]);
          // a line of light down every edge that faces back
          for (const e of [1, 2, 3, 4]) beam(b.glow, pts[e], pts[5], 0.035 + f * 0.035, 0.035 + f * 0.035, V(0.3, 1, 0), col);
          for (const e of [1, 2, 3, 4]) beam(b.glow, pts[e], pts[(e % 4) + 1], 0.03, 0.03, FRONT, col);
        }
      });
      rifts.forEach((r, i) => {
        const at = N + SPLINTERS + ARCS + ECHOES + tails.length + i,
          p = r.position;
        bind(() => [at, at, 0]);
        // a jagged star, long fore and aft
        const pts = Array.from({ length: 10 }, (_, j) => {
          const a = (j / 10) * TAU,
            d = (j % 2 ? 0.16 : 0.5) * (0.7 + q() * 0.6);
          return V(Math.cos(a) * d, Math.sin(a) * d, (q() - 0.5) * 0.4).add(p);
        });
        for (const end of sides) pts.forEach((u, j) => {
          const w = pts[(j + 1) % 10],
            tip = V(0, 0, end * [1.3, 1.6, 1.1][i]).add(p);
          end > 0 ? b.glow.tri(tip, u, w, HUES[0]) : b.glow.tri(tip, w, u, HUES[0]);
        });
      });
    });
    for (const k of sides) y.vent(k, 0.26, 0.15, 2.4, 0.9);
    y.group.scale.setScalar(SIZE);
    y.group.position.y = 0.15;

    /* ---------- how it moves ---------- */
    /** Slices of the ship that have jumped: everything between two planes, thrown along them. */
    const slips = [0, 1, 2].map(i => ({ n: V(0, 1, 0), lo: 0, hi: 0, d: V(0, 0, 0), t: 0, wait: 0.3 + i * 0.5 })),
      to = V(0, 0, 0),
      off = V(0, 0, 0),
      face = new THREE.Quaternion();
    let turn = 0,
      whirl = 0,
      trade = 0.4,
      whole = 0, // while it has just slammed shut, and every piece is where it belongs
      was = 0,
      stormed = false,
      last = 0,
      sideWas = 0;
    const R = Math.random;
    return y.done([0.25, 0.1, -4.6 * SIZE], m => {
      const dt = Math.min(m.dt, 0.05),
        p = m.apart,
        b = clamp(m.boost, 0, 1),
        burst = smooth(0, 1, m.swirl),
        t = m.t;
      if (dt > 0) last = t;
      if ((was > 0.35 && p < 0.35 && p < was) || (stormed && !burst)) whole = 0.34;
      was = p;
      stormed = burst > 0.5;
      whole = Math.max(0, whole - dt);
      const tight = whole > 0 ? 1 : 0,
        // it heaves even when still: never quite shut, never the same gap for long
        heave = 0.72 + 0.3 * Math.sin(t * 1.15) + 0.2 * Math.sin(t * 2.7 + 1),
        loose = (1 - tight) * lerp(heave, 1.75, p) * (CALM ? 0.5 : 1);
      turn += dt * (3 + burst * 9);
      whirl += dt * (p * 3.4 + b * 5) * (1 - tight);
      if (p < 0.2) whirl += (Math.round(whirl / TAU) * TAU - whirl) * Math.min(1, dt * 7);
      // pieces trade places. When it slams shut they all go home
      if (tight) pieces.forEach((s, i) => (s.seat = i));
      else if ((trade -= dt) < 0) {
        trade = lerp(0.34, 0.12, p) * (0.5 + R()) * (CALM ? 4 : 1);
        const i = Math.floor(R() * N),
          j = Math.floor(R() * N);
        if (i !== j && pieces[i].kind === pieces[j].kind) {
          [pieces[i].seat, pieces[j].seat] = [pieces[j].seat, pieces[i].seat];
          for (const k of [i, j]) {
            pieces[k].v.addScaledVector(pieces[k].out, 5 + R() * 6);
            pieces[k].av += (R() - 0.5) * 16;
          }
        }
      }
      for (const s of slips) {
        s.t -= dt;
        if ((s.wait -= dt) > 0 || tight || CALM || !dt) continue;
        s.wait = lerp(0.75, 0.3, p) * (0.35 + R() * 1.5);
        s.t = 0.05 + R() * 0.13;
        const a = (R() - 0.5) * 1.5 + (R() < 0.35 ? Math.PI / 2 : 0);
        s.n.set(Math.sin(a), Math.cos(a), (R() - 0.5) * 0.7).normalize();
        s.lo = (R() - 0.5) * 3 - 0.3;
        s.hi = s.lo + 0.5 + R() * 1.6;
        s.d.set(Math.cos(a), -Math.sin(a), (R() - 0.5) * 1.2).multiplyScalar((R() < 0.5 ? -1 : 1) * (0.35 + R() * 0.75));
        for (const g of pieces) {
          const h = g.home.dot(s.n);
          if (h > s.lo && h < s.hi) g.jump.copy(s.d);
        }
      }
      const slipping = slips.some(s => s.t > 0),
        shove = dt ? clamp((m.side - sideWas) / dt, -6, 6) : 0;
      sideWas = m.side;
      const cw = Math.cos(whirl),
        sw = Math.sin(whirl);
      pieces.forEach((s, i) => {
        const home = pieces[s.seat].home,
          out = pieces[s.seat].out,
          [w0, w1, w2, w3] = s.w,
          wave = 0.5 + 0.5 * Math.sin(home.z * 1.3 - t * (3.2 + p * 6)),
          far = loose * s.stray * (0.16 + 0.34 * wave);
        off.set(Math.sin(t * w0 + w3) + 0.6 * Math.sin(t * w1 * 2.3 + w3 * 2), Math.sin(t * w1 + w3 * 3) + 0.6 * Math.sin(t * w2 * 1.9 + w3), Math.sin(t * w2 + w3 * 5) * 1.4);
        to.copy(home).addScaledVector(out, far).addScaledVector(off, loose * s.stray * 0.13);
        const tail = clamp((home.z + 5) / 8, 0, 1);
        to.z += p * (1 - tight) * (tail * tail * 2.6 * s.stray + 0.4); // it streams out behind as it falls
        to.x *= 1 - b * 0.45;
        to.y *= 1 - b * 0.3;
        to.z *= 1 + b * 0.35;
        // falling, it winds round its own long axis, the middle fastest
        const hold = s.part.winds;
        const run = s.part.limb;
        let stride = 0;
        if (run) {
          // a gallop: fore and hind legs reach and gather, and lie back in a boost
          stride = Math.sin(t * (4.5 + p * 7) + run.beat) * (0.3 + p * 0.45) * (1 - b) - b * 1.1;
          to.sub(run.from).applyAxisAngle(SIDE, stride).add(run.from);
        }
        if (hold) to.set(to.x * cw - to.y * sw, to.x * sw + to.y * cw, to.z);
        else if (!run) to.y += Math.sin(t * 7 + home.x * 1.1 + home.z) * (tailed ? 0.12 : 0.32) * p;
        let k = lerp(95, 46, p) * s.stiff,
          ease = 0.34;
        if (tight) [k, ease] = [1500, 0.75];
        if (burst > 0.02) {
          // a storm of itself: every piece flies round nothing, each on a ring with a tilt of its own
          const a = turn * (0.8 + s.stiff * 0.4) + w3,
            r = 3.3 + (i % 5) * 0.62;
          off.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyAxisAngle(FRONT, ((i % 7) / 6 - 0.5) * 2.7).applyAxisAngle(SIDE, ((i % 4) / 3 - 0.5) * 1.5);
          to.lerp(off, burst);
          [k, ease] = [460, 0.75];
        }
        const out8 = s.lent >= 0 && s.lent < m.flung; // thrown, and not back yet
        if (!out8 && s.size < 0.02 && dt) s.at.copy(to).addScaledVector(out, 3.2); // it comes in from outside
        s.size = out8 ? 0 : Math.min(1, s.size + dt * 9);
        if (dt) {
          s.v.x -= (shove * 2.2 + m.turn * tail * 9) * s.stray * dt;
          s.v.z += m.push * 26 * s.stray * dt;
          s.v.y -= m.rise * 6 * s.stray * dt;
          const damp = 2 * Math.sqrt(k) * ease;
          for (let n = 0; n < 3; n++) {
            const h = dt / 3;
            s.v.addScaledVector(off.subVectors(to, s.at), k * h).multiplyScalar(1 / (1 + damp * h));
            s.at.addScaledVector(s.v, h);
            const want = loose * (0.42 * Math.sin(t * w1 * 0.8 + w3) + p * 0.7 * Math.sin(t * w0 + w3 * 2));
            s.av = (s.av + (want - s.a) * k * 0.6 * h) / (1 + damp * 0.8 * h);
            s.a += s.av * h;
          }
          if (burst > 0.3) s.a = ((s.a + dt * (9 + w0 * 5)) % TAU) - (s.a > Math.PI ? TAU : 0);
          if (!slipping || tight) s.jump.multiplyScalar(Math.exp(-dt * (tight ? 60 : 24)));
        } else if (!last) s.at.copy(s.home);
        s.bone.position.copy(s.at).add(s.jump);
        s.bone.quaternion.setFromAxisAngle(s.axis, s.a);
        if (stride) s.bone.quaternion.premultiply(face.setFromAxisAngle(SIDE, stride));
        if (hold && whirl) s.bone.quaternion.premultiply(face.setFromAxisAngle(FRONT, whirl));
        s.bone.scale.setScalar(Math.max(0.001, s.size));
      });
      // nine tails fan out behind, each a string of shards that chases the one before it
      for (const s of tails) {
        const f = (s.j + 1) / LINKS,
          a = ((s.n - (TAILS - 1) / 2) / (TAILS - 1)) * lerp(2.9, 1.5, Math.max(p * 0.7, b)), // the fan closes with speed
          sway = Math.sin(t * (1.7 + p * 2.6) - f * 3.4 + s.n * 0.9) * f * (0.75 - b * 0.4),
          lift = Math.cos(t * 1.3 - f * 2.6 + s.n * 1.7) * f * 0.35,
          reach = f * lerp(3.7, 4.9, p) * (1 + b * 0.3),
          up = Math.sin(f * 1.9) * lerp(2.5, 1.3, Math.max(p, b));
        to.set(Math.sin(a) * (up + 0.35 * f) * 1.25 + sway * Math.cos(a), 0.75 + Math.cos(a) * up + lift - sway * Math.sin(a) * 0.6, 2.3 + reach * (0.45 + 0.55 * f));
        if (tight) to.x *= 0.6;
        if (burst) {
          // in the storm they whip round it like the spokes of a wheel
          const w = turn * 0.9 + (s.n / TAILS) * TAU - f * 1.7;
          to.lerp(off.set(Math.cos(w) * f * 5.2, 0.3 + Math.sin(w) * f * 5.2, 0.6), burst);
        }
        if (dt) {
          s.v.x -= (shove * 3 + m.turn * 16 * f) * f * dt;
          s.v.y -= m.rise * 12 * f * dt;
          const k = lerp(130, 42, f);
          for (let n = 0; n < 2; n++) {
            const h = dt / 2;
            s.v.addScaledVector(off.subVectors(to, s.at), k * h).multiplyScalar(1 / (1 + 2 * Math.sqrt(k) * 0.45 * h));
            s.at.addScaledVector(s.v, h);
          }
          if (!CALM && !tight && R() < dt * 0.35) s.jump = (R() - 0.5) * 1.6;
          s.jump *= Math.exp(-dt * 16);
        } else if (!last) s.at.copy(to);
        s.bone.position.copy(s.at);
        s.bone.position.x += s.jump;
      }
      for (let i = 0; i < tails.length; i++) {
        const s = tails[i],
          far = s.j === LINKS - 1;
        off.subVectors(far ? s.at : tails[i + 1].at, far ? tails[i - 1].at : s.at);
        s.bone.quaternion.setFromUnitVectors(FRONT, off.normalize());
        s.bone.scale.setScalar(1 + 0.12 * Math.sin(t * 5 + i));
      }
      // splinters blow through it from bow to stern, winding round
      chips.forEach(s => {
        s.z += (dt * s.v * (0.22 + p * 1.1 + b * 0.8)) / 1;
        s.a += dt * s.v * (1.1 + p * 3.5);
        if (s.z > 1) s.z -= 1;
        const r = s.r * (0.75 + 0.3 * Math.sin(t * s.v * 2 + s.w)) * (1 + p * 0.15) * (1 - b * 0.4);
        s.bone.position.set(Math.cos(s.a) * r * 1.25, Math.sin(s.a) * r * 0.75 + 0.2, lerp(-4.2, 4.6 + p * 3, s.z));
        s.bone.rotation.set(t * s.w, t * s.w * 0.7, s.a);
        s.bone.scale.setScalar(Math.max(0.001, Math.sin(Math.PI * s.z) * s.s * (tight ? 0.4 : 1.4)));
      });
      // light jumps between pieces that are near each other
      for (const s of arcs) {
        if ((s.t -= dt) < 0) {
          s.t = 0.05 + R() * 0.16;
          s.a = Math.floor(R() * N);
          let near = 9;
          for (let n = 0; n < 7; n++) {
            const j = Math.floor(R() * N),
              d = pieces[j].bone.position.distanceTo(pieces[s.a].bone.position);
            if (j !== s.a && d < near && d > 0.8) [near, s.b] = [d, j];
          }
          s.w = near > 3.4 ? 0 : 0.05 + R() * 0.09;
        }
        const u = pieces[s.a].bone.position,
          w = pieces[s.b].bone.position;
        s.bone.position.copy(u).add(w).multiplyScalar(0.5);
        s.bone.quaternion.setFromUnitVectors(FRONT, off.subVectors(w, u).normalize());
        const fat = Math.max(0.0001, s.w * (tight ? 0 : 1) * (0.6 + 0.8 * R()));
        s.bone.scale.set(fat, fat, u.distanceTo(w));
      }
      // an echo stays where a piece was a moment ago
      for (const e of echoes) {
        const s = pieces[e.of];
        e.on = s.jump.lengthSq() > 0.02 ? 1 : Math.max(0, e.on - dt * 5);
        if ((e.t -= dt) < 0) {
          e.t = 0.07 + R() * 0.09;
          e.bone.position.copy(s.at).addScaledVector(s.jump, -0.5);
          e.bone.quaternion.copy(s.bone.quaternion);
        }
        e.bone.scale.setScalar(Math.max(0.001, Math.max(e.on, p * 0.9, burst) * (1 - tight) * pieces[e.of].size));
      }
      rifts.forEach((r, i) => {
        const f = 0.8 + 0.3 * Math.sin(t * (13 + i * 5)) + 0.25 * Math.sin(t * (31 + i * 7));
        r.rotation.z = t * (i % 2 ? -1.7 : 1.3) + whirl;
        r.scale.set((0.75 + loose * 0.6) * f, (0.75 + loose * 0.6) * f, 1 + b * 0.8);
        if (tight) r.scale.set(1.5, 1.5, 1.2);
        r.scale.multiplyScalar(tailed ? 0.5 : 1 + burst * 0.7); // the fox's would hide its legs
      });
    });
  };
export const shardCraft = broken(CRAFT, [0x1c1826, 0x2a2138, 0x16202c, 0x33202e, 0x453a52]);
export const shardRelic = broken(FOX, [0x2b2a4a, 0x35305c, 0x232845, 0x40376a, 0x5a4f86], true);
