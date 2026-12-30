/* SKYHENGE GUARDIANS / engrave.ts
   Letters cut into stone rather than laid on it. Each stroke is a groove with sloping sides that meet at the bottom, as a chisel leaves it, and
   where strokes cross the deeper one wins, so the corners are clean. It is all worked out on the flat face of a stone, once, as the
   mesh is made: a face with holes in it, and the sides of the grooves below. */
import * as THREE from 'three';
import { clamp, lerp } from './config';
import { dressGeometry } from './bake';
import { strokes } from './runes';
import { GeoBatch } from './world';

type Spot = readonly [x: number, y: number];
/** What lies within a straight line: x * a + y * b <= c, with a and b one long together. */
type Side = readonly [a: number, b: number, c: number];
/** A shape with no hollows, its corners going round to the left. */
type Shape = readonly Spot[];

/** How steep the sides of a groove are, how wide a stroke is, and how deep the worn lip along its edge goes, on a rune 3 high. */
const STEEP = 1.4,
  STROKE = 0.34,
  LIP = 0.035;

const within = (p: Shape, [a, b, c]: Side): Shape => {
  const out: Spot[] = [];
  p.forEach((q, i) => {
    const r = p[(i + 1) % p.length],
      d = c - a * q[0] - b * q[1],
      e = c - a * r[0] - b * r[1];
    if (d >= 0) out.push(q);
    if (d * e < 0) out.push([lerp(q[0], r[0], d / (d - e)), lerp(q[1], r[1], d / (d - e))]);
  });
  return out;
};
const area = (p: Shape) => p.reduce((s, q, i) => s + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0) / 2;
/** How far a shape reaches to the left, to the right, down and up. */
const reach = (p: Shape) => {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of p) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return [x0, x1, y0, y1] as const;
};
type Reach = ReturnType<typeof reach>;
/** Most shapes do not come near each other, and this says so quickly. */
const meet = (p: Reach, q: Reach) => p[1] > q[0] && q[1] > p[0] && p[3] > q[2] && q[3] > p[2];
/** What is left of some shapes once everything within all of `sides` is taken out. */
const without = (shapes: readonly Shape[], sides: readonly Side[]) =>
  shapes.flatMap(p => {
    if (area(p) < 1e-6) return [];
    if (area(sides.reduce(within, p)) < 1e-6) return [p];
    const out: Shape[] = [];
    let rest = p;
    for (const s of sides) {
      const [a, b, c] = s,
        piece = within(rest, [-a, -b, -c]);
      if (area(piece) > 1e-6) out.push(piece);
      rest = within(rest, s);
    }
    return out;
  });
/** The line through two points, with what is to the left of it within. */
const side = (p: Spot, q: Spot): Side => {
  const x = q[0] - p[0],
    y = q[1] - p[1],
    L = Math.hypot(x, y);
  return [y / L, -x / L, (y * p[0] - x * p[1]) / L];
};
const around = (p: Shape) => p.map((q, i) => side(q, p[(i + 1) % p.length]));

/** The outline of every stroke of a rune about `x`, `y`: none of them quite straight or quite as wide at one end as at the other. */
const cuts = (rune: string, x: number, y: number, size: number, rng: () => number): Shape[] =>
  rune === ' '
    ? []
    : strokes(rune).map(([x0, y0, x1, y1]) => {
        const off = () => (rng() - 0.5) * 0.05,
          long = Math.hypot(x1 - x0, y1 - y0),
          at = (u: number, v: number): Spot => [x + u * size, y + v * size];
        if (long < 0.3) {
          const r = 0.27 + off() / 2,
            my = (y0 + y1) / 2;
          return [at(x0 + r, my + off()), at(x0 + off(), my + r), at(x0 - r, my + off()), at(x0 + off(), my - r)];
        }
        const u = (x1 - x0) / long,
          v = (y1 - y0) / long,
          w = [STROKE / 2 + off() / 3, STROKE / 2 + off() / 3],
          more = STROKE * 0.32,
          [ax, ay, bx, by] = [x0 - u * more + off(), y0 - v * more + off(), x1 + u * more + off(), y1 + v * more + off()];
        return [at(ax + v * w[0], ay - u * w[0]), at(bx + v * w[1], by - u * w[1]), at(bx - v * w[1], by + u * w[1]), at(ax - v * w[0], ay + u * w[0])];
      });

/** Where the light on a carved face comes from: high up and a little to the left, which is how a cut shows best. It is painted in, since the
    places these stand in have next to no light of their own. A flat face gets 1. */
const LAMP = [-0.42, 0.8, 0.5] as const;
const light = (x: number, y: number, z: number) => clamp((0.06 + Math.max(0, x * LAMP[0] + y * LAMP[1] + z * LAMP[2]) / Math.hypot(x, y, z)) / (0.06 + LAMP[2]), 0, 1.75);

export interface Slab {
  /** The outline of the face, in metres on the plane z = 0. It may have no hollows. */
  readonly face: Shape;
  readonly runes: readonly { rune: string; x: number; y: number }[];
  /** Plain grooves: from where to where, and how wide. */
  readonly lines: readonly (readonly [Spot, Spot, number])[];
  /** Where it has cracked: by way of which points, widest at the first. */
  readonly cracks: readonly (readonly Spot[])[];
  /** How big a rune is: 1 is 3 high. */
  readonly size: number;
  readonly colour: THREE.ColorRepresentation;
}
/** A great slab dressed smooth in front and broken off rough all round, with what it says cut into it, read from in front of it (+z). */
export function engraved({ face, runes, lines, cracks, size, colour }: Slab, at: THREE.Matrix4, rng: () => number) {
  const b = new GeoBatch(rng),
    shade: number[] = [],
    edge: number[] = [],
    own = new THREE.Color(colour),
    c = new THREE.Color();
  b.patina = true;
  b.crisp = 1;
  /** `lit` is how much of the lamp it gets, `dark` how little of any other light, `worn` how rubbed it is. */
  const tri = (t: readonly THREE.Vector3[], lit: number, dark: (z: number) => number, worn = 0) => {
      const [p, q, r] = t.map(v => v.clone().applyMatrix4(at));
      b.tri(p, q, r, c.copy(own).multiplyScalar(lit));
      for (const v of t) {
        shade.push(dark(v.z));
        edge.push(worn, worn, worn);
      }
    },
    lay = (p: Shape, z: (q: Spot) => number, lit: number, dark: (z: number) => number, worn = 0) => {
      if (area(p) < 1e-7) return;
      const v = p.map(q => new THREE.Vector3(q[0], q[1], z(q)));
      for (let i = 1; i < v.length - 1; i++) tri([v[0], v[i], v[i + 1]], lit, dark, worn);
    },
    open = () => 0;

  // a crack never runs straight for long, and is a hair at its end
  const veins = cracks.flatMap(way => {
      const all = way.flatMap((p, i) => {
        const q = way[i + 1];
        if (!q) return [p];
        const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.6));
        return Array.from({ length: n }, (_, k): Spot => [lerp(p[0], q[0], k / n) + (rng() - 0.5) * 0.24, lerp(p[1], q[1], k / n) + (rng() - 0.5) * 0.24]);
      });
      return all.slice(1).map((q, i) => [all[i], q, lerp(0.16, 0.05, i / all.length)] as const);
    }),
    marks = [
      ...runes.flatMap(r => cuts(r.rune, r.x, r.y, size, rng)),
      ...[...lines, ...veins].map(([[x0, y0], [x1, y1], w]): Shape => {
        const long = Math.hypot(x1 - x0, y1 - y0),
          u = ((x1 - x0) / long) * (w / 2),
          v = ((y1 - y0) / long) * (w / 2);
        // each goes half its width on past its ends, which closes the bends of a crack
        return [[x0 - u + v, y0 - v - u], [x1 + u + v, y1 + v - u], [x1 + u - v, y1 + v + u], [x0 - u - v, y0 - v + u]];
      }),
    ],
    grooves = marks.map(around),
    spans = marks.map(reach),
    rim = 0.09,
    rims = around(face);
  let flat: Shape[] = [rims.reduce<Shape>((p, [x, y, k]) => within(p, [x, y, k - rim]), face)];
  grooves.forEach((g, i) => (flat = flat.flatMap(p => (meet(reach(p), spans[i]) ? without([p], g) : [p]))));
  for (const p of flat) lay(p, () => 0, light(0, 0, 1), open);
  for (const s of rims) {
    const near = rims.reduce<Shape>((p, o) => (o === s ? p : within(p, [o[0] - s[0], o[1] - s[1], o[2] - s[2]])), within(face, [-s[0], -s[1], rim - s[2]]));
    lay(near, q => -(rim - s[2] + s[0] * q[0] + s[1] * q[1]) * 1.6, light(s[0] * 1.6, s[1] * 1.6, 1), open, 0.8);
  }
  // each side of each groove, but only where no other groove goes deeper
  const lip = LIP * size;
  grooves.forEach((g, i) =>
    g.forEach((s, j) => {
      const down = (q: Spot) => (s[0] * q[0] + s[1] * q[1] - s[2]) * STEEP,
        lit = light(-s[0] * STEEP, -s[1] * STEEP, 1);
      let all: Shape[] = [g.reduce<Shape>((r, o, k) => within(r, k === j ? o : [o[0] - s[0], o[1] - s[1], o[2] - s[2]]), face)];
      grooves.forEach((o, k) => {
        if (k !== i && meet(spans[i], spans[k])) all = without(all, o.map(e => [e[0] - s[0], e[1] - s[1], e[2] - s[2] - (k < i ? 0 : 1e-7)] as const));
      });
      for (const p of all) {
        lay(within(p, [-s[0], -s[1], lip - s[2]]), down, lit, open, 1);
        lay(within(p, [s[0], s[1], s[2] - lip]), down, lit * 0.8, z => clamp(0.25 - z * 2.2, 0, 0.9));
      }
    }),
  );
  // where it was broken out of the mountain: rough facets falling away behind the face
  const hoop: Spot[] = face.flatMap((p, i) => {
      const q = face[(i + 1) % face.length],
        n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.3));
      return Array.from({ length: n }, (_, k): Spot => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]);
    }),
    rings = [[-0.02, -0.14, 0], [0.5, -0.35, 0.5], [1.2, -1.3, 1], [1.9, -4.5, 1]].map(([far, z, loose]) =>
      hoop.map((p, i) => {
        const a = hoop[(i + hoop.length - 1) % hoop.length],
          d = hoop[(i + 1) % hoop.length],
          [x, y] = side(a, d),
          k = far + (rng() - 0.5) * loose;
        return new THREE.Vector3(p[0] + x * k, p[1] + y * k, z + (rng() - 0.5) * loose);
      }),
    ),
    n = new THREE.Vector3(),
    e = new THREE.Vector3();
  for (let r = 1; r < rings.length; r++)
    hoop.forEach((_, i) => {
      const k = (i + 1) % hoop.length,
        [p, q, u, v] = [rings[r - 1][i], rings[r - 1][k], rings[r][i], rings[r][k]];
      for (const t of rng() < 0.5 ? [[p, u, q], [q, u, v]] : [[p, u, v], [p, v, q]]) {
        n.subVectors(t[1], t[0]).cross(e.subVectors(t[2], t[0]));
        tri(t, light(n.x, n.y, n.z) * (0.72 + rng() * 0.2), z => clamp(-z * 0.2, 0, 0.8));
      }
    });
  const g = b.build();
  dressGeometry(g, { shade, gold: g.userData.gold as ArrayLike<number> });
  g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(edge), 3));
  return g;
}
