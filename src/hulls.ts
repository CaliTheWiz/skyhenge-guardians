/* SKYHENGE GUARDIANS / hulls.ts
   What ships, enemies and bosses are made of, seen from close by. Every hull has a surface of its own, cut deep enough to be seen
   from behind the ship on a phone. Like the ground's (grain.ts) they are painted once, tile, and hold more than a colour:
     red, green  which way the surface leans at that spot, across and along
     blue        how high it stands: hollows are dark and dirty, high edges bright
     alpha       where something else is let into it: gold wire in a ship's lacquer, cold light in the Titan's stone
   They are the layers of one texture, so that a hull may be made of several and still be one draw. Which one a corner wears is
   the attribute `aHide`, set by `GeoBatch.hide`. A layer is only painted when something that wears it is first drawn.
   Across is mirrored about the middle of the tile and about its edge, so a pattern comes out the same on both sides of a ship. */
import * as THREE from 'three';
import { clamp, hash2, smooth } from './config';
import { cells } from './grain';
import { octaves } from './textures';

const N = 384;
/** The order is the layer each has in the texture. */
const NAMES = ['worn', 'gilt', 'beaten', 'glass', 'stone', 'swift', 'forge', 'dusk', 'orbit', 'facet', 'weave', 'break', 'plume', 'scute', 'ray', 'scale', 'chitin', 'marble'] as const;
export type Hide = (typeof NAMES)[number];
/** What a painter says of a point: how high it stands and how much is let into it. Whole faces that lean set `tip` as well. */
const at = { h: 0, a: 0, x: 0, y: 0 };
type Painter = (u: number, v: number) => void;
/** A groove or a wire: 1 on the line, 0 from `w` away. */
const line = (d: number, w: number) => smooth(w, w * 0.45, Math.abs(d));
const frac = (x: number) => x - Math.floor(x);
const TAU = Math.PI * 2;
/** How far across, 0 at both edges and 0.5 in the middle: what makes both sides of a ship alike. */
const fold = (u: number) => Math.min(u, 1 - u);
const field = (period: number, count: number, seed: number, gain = 0.5) => {
  const f = octaves(period, count, seed, gain, N);
  const spot = (x: number) => (Math.round(frac(x) * N) % N) / N; // it only knows whole pixels
  return (u: number, v: number) => f(spot(u), spot(v));
};
/** Rows of overlapping tongues that point aft, as feathers and scales do. Says where in one a point is: x from -1 to 1 across, y from 0
    at the root to 1 at the tip, and which it is. `tip` is how pointed they are. */
function shingles(nx: number, ny: number, long: number, tip: number) {
  const o = { x: 0, y: 0, id: 0, over: 0 };
  return (u: number, v: number) => {
    const row = Math.floor(v * ny);
    for (let r = Math.ceil(long); r >= 0; r--) {
      // the row furthest forward lies on top
      const j = row - r,
        c = u * nx + (((j % 2) + 2) % 2) * 0.5,
        i = Math.floor(c),
        x = (c - i - 0.5) * 2,
        y = (v * ny - j) / long;
      if (y > 1 || Math.abs(x) > Math.pow(Math.max(0, 1 - y), tip) * 1.25) continue;
      o.x = x;
      o.y = y;
      o.id = hash2(((i % nx) + nx) % nx, ((j % ny) + ny) % ny);
      o.over = Math.min(1 - y, (Math.pow(Math.max(0, 1 - y), tip) * 1.25 - Math.abs(x)) * 0.7);
      return o;
    }
    o.x = o.y = o.over = 0;
    o.id = 0.5;
    return o;
  };
}
/** One turn of a running key, the border cut round old temples. */
const KEY = ['111110', '100010', '101110', '101000', '101111'];
const key = (x: number, y: number) => (y < 0 || y >= 1 ? 0 : +KEY[Math.floor(y * 5)][Math.floor(frac(x) * 6)]);

const PAINT: Record<Hide, () => Painter> = {
  /** Plain worked metal. Also the slow noise that breaks up wear and grime on all the others. */
  worn() {
    const wide = field(4, 5, 811, 0.62),
      grit = field(40, 2, 813);
    return (u, v) => {
      at.h = 0.2 + wide(u, v) * 0.5 + grit(u, v) * 0.2;
    };
  },
  /** Beaten gold: shallow dents from the hammer, and scrolls cut into it like those on old brooches. */
  gilt() {
    const dent = cells(12, 12, 101),
      scroll = cells(4, 4, 103),
      wear = field(5, 4, 827);
    return (u, v) => {
      const d = dent(u, v),
        s = scroll(u, v),
        r = Math.hypot(s.dx, s.dy),
        a = Math.atan2(s.dy, s.dx) / TAU,
        turn = hash2(s.id, 3) > 0.5 ? 1 : -1,
        coil = frac(r * 5.2 + a * turn + hash2(s.id, 5)) - 0.5,
        on = smooth(0.03, 0.08, s.edge) * smooth(0.1, 0.16, r) * (hash2(s.id, 7) > 0.45 ? 1 : 0.12);
      at.h = 0.56 + Math.min(d.dx * d.dx + d.dy * d.dy, 0.6) * 0.26 + (wear(u, v) - 0.5) * 0.2 - line(coil, 0.17) * on * 0.22 + smooth(0.13, 0.08, r) * 0.16 - line(s.edge - 0.035, 0.03) * 0.1;
    };
  },
  /** The gold on ships: the same dents, rubbed smooth, with a line scribed here and there. */
  beaten() {
    const dent = cells(10, 10, 107),
      wear = field(4, 5, 829, 0.6);
    return (u, v) => {
      const d = dent(u, v);
      at.h = 0.6 + Math.min(d.dx * d.dx + d.dy * d.dy, 0.6) * 0.34 + (wear(u, v) - 0.5) * 0.24 - line(fold(u) - 0.25, 0.007) * 0.2;
    };
  },
  /** The Titan's black glass: struck off in shells, each rippled round the blow. Light shows through the cracks. */
  glass() {
    const big = cells(3, 3, 107),
      mid = cells(7, 7, 109),
      wx = field(4, 4, 831, 0.55),
      wy = field(4, 4, 833, 0.55),
      gate = field(3, 3, 839);
    return (u, v) => {
      const x = u + (wx(u, v) - 0.5) * 0.15,
        y = v + (wy(u, v) - 0.5) * 0.15,
        A = big(x, y),
        a = A.id,
        split = A.edge,
        ax = A.dx,
        ay = A.dy,
        B = mid(x, y),
        ring = Math.sqrt((B.dx + 0.5) ** 2 + (B.dy + 0.3) ** 2);
      at.h = 0.5 + (hash2(B.id, 3) - 0.5) * 0.24 + Math.sin(ring * 26) * 0.055 + smooth(0, 0.3, B.edge) * 0.12 - line(split, 0.06) * 0.42;
      at.x = (hash2(B.id, 5) - 0.5) * 0.4 + (hash2(a, 7) - 0.5) * 0.2 + ax * 0.12;
      at.y = (hash2(B.id, 9) - 0.5) * 0.4 + (hash2(a, 11) - 0.5) * 0.2 + ay * 0.12;
      at.a = line(split, 0.05) * smooth(0.42, 0.6, gate(u, v));
    };
  },
  /** Pale stone dressed with a chisel: short strokes that change their slant from patch to patch, chips and pores. */
  stone() {
    const patch = cells(5, 5, 113),
      grain = field(9, 4, 841, 0.6),
      chip = field(7, 3, 843),
      jog = field(6, 3, 847);
    return (u, v) => {
      const P = patch(u, v),
        a = (hash2(P.id, 3) - 0.5) * 1.5 + 0.8,
        s = frac((u * Math.cos(a) + v * Math.sin(a)) * 15 + jog(u, v) * 2.4),
        cut = s < 0.25 ? s * 4 : 1 - (s - 0.25) / 0.75;
      at.h = 0.6 + cut * 0.15 + (grain(u, v) - 0.5) * 0.26 - smooth(0.66, 0.74, chip(u, v)) * 0.16 - line(P.edge, 0.05) * 0.1;
    };
  },
  /** Arrow: long plates swept back to a point, each lapped over the next, gold wire along every other one. */
  swift() {
    const lac = field(4, 5, 851, 0.6),
      chip = cells(3, 3, 853);
    return (u, v) => {
      const m = fold(u),
        c = v * 3 - m * 3 + 2,
        f = frac(c),
        d = Math.min(f, 1 - f),
        n = Math.floor(c) % 3,
        pin = Math.hypot((f - 0.13) * 0.62, (frac(m * 12) - 0.5) * 0.17);
      at.h = 0.6 + f * 0.1 + (lac(u, v) - 0.5) * 0.16 + (hash2(chip(u, v).id, 3) - 0.5) * 0.05 - line(d, 0.022) * 0.5 - line(m - 0.25, 0.007) * 0.4 + smooth(0.026, 0.014, pin) * 0.3;
      at.a = Math.max(line(f - 0.27, 0.026), n ? 0 : line(f - 0.36, 0.014));
      at.h += at.a * 0.16 - (line(f - 0.62, 0.014) + line(f - 0.68, 0.014)) * 0.16;
    };
  },
  /** Hammer: thick square plates, beaten and riveted, with a running key let into every other row. */
  forge() {
    const dent = cells(13, 13, 127),
      rust = field(6, 4, 857);
    return (u, v) => {
      const m = fold(u) * 2,
        r = frac(v * 2),
        d = dent(u, v),
        px = Math.min(m, 1 - m),
        py = Math.min(r, 1 - r) * 0.5,
        rim = Math.min(px, py),
        band = r > 0.34 && r < 0.66 && v < 0.5,
        pin = Math.hypot(px - 0.09, py - 0.075);
      at.h = 0.3 + smooth(0.012, 0.045, rim) * 0.34 + Math.min(0.6, d.dx * d.dx + d.dy * d.dy) * 0.2 + (rust(u, v) - 0.5) * 0.16 + smooth(0.042, 0.02, pin) * 0.34;
      if (band && rim > 0.05) {
        at.a = key(m * 3, (r - 0.36) / 0.28);
        at.h = 0.3 + at.a * 0.4;
      }
    };
  },
  /** Shadow: folded steel, its layers drawn out along the ship like smoke in a slow wind, with a thread of silver here and there. */
  dusk() {
    const bend = field(3, 3, 859, 0.45),
      gate = field(2, 2, 861);
    return (u, v) => {
      const m = fold(u),
        w = bend(m * 2, v) * 2.6 + m * 20,
        f = frac(w),
        // two long folds that sweep back from the middle
        p = frac(v + m * 1.6),
        n = Math.floor(w);
      at.h = 0.5 + smooth(0, 0.8, f) * 0.2 - smooth(0.86, 1, f) * 0.2 + (hash2(n, 3) - 0.5) * 0.12 - line(Math.min(p, 1 - p), 0.016) * 0.4;
      at.a = Math.max(line(f - 0.86, 0.09) * (hash2(n, 7) > 0.72 ? 1 : 0) * smooth(0.36, 0.5, gate(m * 2, v)), line(p - 0.05, 0.01));
    };
  },
  /** Halo: glazed white, cut with the rings of a sky chart, gold in the wide ones and at each star. */
  orbit() {
    const glaze = field(3, 5, 867, 0.55),
      crack = cells(9, 9, 869),
      star = (r: number, a: number, s: number) => ({ x: Math.sin(a) * r, y: Math.cos(a) * r, s }),
      stars = [star(0.42, 0.9, 0.028), star(0.2, 2.2, 0.024), star(0, 0, 0.04)];
    return (u, v) => {
      let cut = 0,
        dot = 0,
        wire = 0;
      for (const [cx, cy, k] of [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0],
        [1, 1, 0],
        [0.5, 0.5, 1],
      ]) {
        const dx = Math.abs(u - cx),
          dy = v - cy,
          r = Math.hypot(dx, dy);
        if (r > 0.5) continue;
        for (const q of [0.12, 0.31, 0.335]) cut = Math.max(cut, line(r - q, 0.007));
        wire = Math.max(wire, line(r - 0.42, 0.011), line(r - 0.2, 0.009) * k);
        // ticks between the outer rings, and stars that ride on them
        if (r > 0.31 && r < 0.335) cut = Math.max(cut, line(frac((Math.atan2(dx, dy) / TAU) * 40) - 0.5, 0.14));
        for (const o of stars) if (Math.abs(dx - o.x) < o.s && Math.abs(dy - o.y) < o.s) dot = Math.max(dot, smooth(o.s, o.s * 0.75, Math.hypot(dx - o.x, dy - o.y)));
      }
      at.a = Math.max(wire, dot);
      at.h = 0.68 + (glaze(u, v) - 0.5) * 0.2 - line(crack(u, v).edge, 0.03) * 0.09 - cut * 0.46 + at.a * 0.14;
    };
  },
  /** Spark: cut like a gem, in flat facets that each catch the light alone, with a crooked line of gold running through. */
  facet() {
    const big = cells(5, 5, 131);
    return (u, v) => {
      const m = fold(u),
        c = big(m, v),
        zig = 0.25 + (Math.abs(frac(v * 5) - 0.5) - 0.25) * 0.22;
      at.x = (hash2(c.id, 5) - 0.5) * 0.62 * (u < 0.5 ? 1 : -1);
      at.y = (hash2(c.id, 7) - 0.5) * 0.62;
      at.h = 0.5 + (hash2(c.id, 9) - 0.5) * 0.34 + line(c.edge, 0.07) * 0.24;
      at.a = line(m - zig, 0.017);
    };
  },
  /** Needle: cloth of lacquered cord, over and under, with two rows of gold stitches. */
  weave() {
    return (u, v) => {
      const a = (u + v) * 9,
        b = (u - v) * 9,
        i = Math.floor(a),
        j = Math.floor(b),
        over = (((i + j) % 2) + 2) % 2 === 0,
        p = frac(over ? a : b) - 0.5,
        q = frac(over ? b : a) - 0.5,
        m = Math.abs(fold(u) - 0.25),
        s = frac(v * 7);
      at.h = 0.26 + Math.sqrt(Math.max(0, 0.25 - p * p)) * 0.8 * (1 - q * q * 1.6) + Math.sin((p + q) * 20) * 0.03;
      if (m < 0.05) {
        // a flat hem for the stitches to lie on
        const st = smooth(0.4, 0.34, Math.abs(s - 0.5)) * smooth(0.022, 0.014, m);
        at.a = st;
        at.h = 0.42 + st * 0.4 - line(m - 0.05, 0.01) * 0.3;
      }
    };
  },
  /** Shard: broken stone, all sharp planes. */
  break() {
    const big = cells(4, 4, 137),
      mid = cells(9, 9, 139),
      grit = field(24, 3, 877);
    return (u, v) => {
      const A = big(u, v),
        a = A.id,
        e = A.edge,
        B = mid(u, v);
      at.x = (hash2(a, 3) - 0.5) * 0.5 + (hash2(B.id, 5) - 0.5) * 0.42;
      at.y = (hash2(a, 7) - 0.5) * 0.5 + (hash2(B.id, 9) - 0.5) * 0.42;
      at.h = 0.46 + (hash2(a, 11) - 0.5) * 0.3 + (hash2(B.id, 13) - 0.5) * 0.2 + (grit(u, v) - 0.5) * 0.14 - line(e, 0.05) * 0.3;
    };
  },
  /** Redtail: feathers, each with a shaft and barbs that run out from it. */
  plume() {
    const lay = shingles(5, 6, 1.9, 0.5);
    return (u, v) => {
      const s = lay(u, v),
        x = Math.abs(s.x),
        barb = Math.sin((s.y * 9 - x * 3.4) * TAU);
      at.h = 0.32 + s.y * 0.24 + (1 - x) * 0.14 + barb * 0.07 + line(s.x, 0.12) * 0.24 - smooth(0.09, 0, s.over) * 0.26 + (s.id - 0.5) * 0.1;
    };
  },
  /** Ringback: shell plates, ringed with the years they grew, moss in the joints. */
  scute() {
    const plate = cells(4, 4, 149),
      warp = field(6, 4, 883),
      pit = field(20, 2, 887);
    return (u, v) => {
      const c = plate(fold(u) + (warp(u, v) - 0.5) * 0.02, v),
        e = c.edge,
        ring = frac(e * 7 + (warp(v, u) - 0.5) * 0.7);
      at.h = 0.24 + smooth(0.02, 0.14, e) * 0.3 + (ring < 0.75 ? ring * 0.22 : (1 - ring) * 0.66) + (pit(u, v) - 0.5) * 0.12 + e * 0.12;
    };
  },
  /** Nightfin: hide like fine sand, with pale rings on it that glow. */
  ray() {
    const bead = cells(26, 26, 151),
      spot = cells(5, 5, 157),
      swell = field(3, 3, 881);
    return (u, v) => {
      const b = bead(u, v),
        s = spot(fold(u), v),
        r = Math.hypot(s.dx, s.dy),
        size = 0.16 + hash2(s.id, 3) * 0.2,
        d = b.dx * b.dx + b.dy * b.dy;
      at.a = hash2(s.id, 7) > 0.35 ? Math.max(line(r - size, 0.075), smooth(0.09, 0.05, r)) : 0;
      at.h = 0.4 + Math.max(0, 0.34 - d) * 0.6 + (swell(u, v) - 0.5) * 0.16 + at.a * 0.1;
    };
  },
  /** Starscale and the Sky Dragon's kin: keeled scales. */
  scale() {
    const lay = shingles(8, 10, 1.7, 0.45);
    return (u, v) => {
      const s = lay(u, v),
        x = Math.abs(s.x);
      at.h = 0.3 + s.y * 0.3 + (1 - x) * 0.16 + line(s.x, 0.16) * 0.12 - smooth(0.13, 0, s.over) * 0.28 + (s.id - 0.5) * 0.14;
      at.a = line(s.over - 0.13, 0.05) * smooth(0.55, 0.8, s.id);
    };
  },
  /** Glasswing: an insect's shell, ridged along its length and pitted between. */
  chitin() {
    const pit = cells(16, 16, 163),
      wx = field(3, 3, 907);
    return (u, v) => {
      const m = fold(u),
        w = m * 8 + (wx(u, v) - 0.5) * 0.8,
        f = frac(w),
        p = pit(u, v),
        d = Math.sqrt(p.dx * p.dx + p.dy * p.dy),
        seg = frac(v * 3);
      at.h = 0.34 + Math.sin(f * Math.PI) * 0.34 - smooth(0.34, 0.16, d) * 0.24 - line(Math.min(seg, 1 - seg), 0.03) * 0.3;
      at.a = line(Math.min(seg, 1 - seg) - 0.06, 0.02);
    };
  },
  /** The Sky Dragon's collar, horns and claws: pale stone with veins of gold. */
  marble() {
    const vein = field(3, 5, 911, 0.6),
      thin = field(5, 5, 919, 0.6),
      grit = field(16, 3, 929);
    return (u, v) => {
      at.a = Math.max(line(vein(u, v) - 0.5, 0.022), line(thin(u, v) - 0.52, 0.009) * 0.8);
      at.h = 0.62 + (grit(u, v) - 0.5) * 0.18 + (vein(u, v) - 0.5) * 0.2 - at.a * 0.12;
    };
  },
};
/** How steep the painters' slopes count for each. Folded steel wants little, or it looks like corduroy. */
const LEAN: Partial<Record<Hide, number>> = {
  gilt: 5,
  dusk: 5,
  orbit: 6,
  facet: 3,
  glass: 5,
  plume: 5,
  scale: 5,
  scute: 5,
};

let sheet: THREE.DataArrayTexture | null = null;
const done = new Set<Hide>();
const book = () => {
  if (sheet) return sheet;
  sheet = new THREE.DataArrayTexture(new Uint8Array(N * N * 4 * NAMES.length).fill(128), N, N, NAMES.length);
  sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping;
  sheet.magFilter = THREE.LinearFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 4;
  return sheet;
};
/** Which layer a surface is. */
export const layerOf = (kind: Hide) => NAMES.indexOf(kind);
/** Paints the layers a shape wears, if nothing has needed them yet: a ship's own when it is first flown, so that loading pays for one. */
export function paintHides(g: THREE.BufferGeometry) {
  const worn = g.attributes.aHide?.array;
  if (worn) for (const n of new Set(worn as Float32Array)) paintHide(NAMES[Math.round(n)]);
}
export function paintHide(kind: Hide) {
  if (done.has(kind)) return;
  const w = begun?.kind === kind ? begun.job : job(kind);
  while (!w.next().done);
}
/** The one being painted a few rows at a time, if any. */
let begun: { kind: Hide; job: Generator<void, void> } | null = null;
/** Paints a little more of whatever is still to be done, while the player is looking at a menu: then a ship is ready by the time it is
    picked. Says whether there is any left. */
export function paintAhead() {
  if (!begun || done.has(begun.kind)) {
    const kind = NAMES.find(k => !done.has(k));
    if (!kind) return false;
    begun = { kind, job: job(kind) };
  }
  begun.job.next();
  return true;
}
/** Paints one, and stops for breath every few rows. */
function* job(kind: Hide): Generator<void, void> {
  const layer = layerOf(kind),
    t = book(),
    to = t.image.data as Uint8Array,
    paint = PAINT[kind](),
    k = LEAN[kind] ?? 6,
    h = new Float32Array(N * N),
    rest = new Float32Array(N * N * 3);
  for (let y = 0, o = 0; y < N; y++) {
    if (y % 32 === 0) yield;
    for (let x = 0; x < N; x++, o++) {
      at.a = at.x = at.y = 0;
      paint(x / N, y / N);
      h[o] = at.h;
      rest[o * 3] = at.a;
      rest[o * 3 + 1] = at.x;
      rest[o * 3 + 2] = at.y;
    }
  }
  yield;
  const from = layer * N * N * 4;
  for (let y = 0, o = 0; y < N; y++)
    for (let x = 0; x < N; x++, o++) {
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)],
        dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x],
        i = from + o * 4;
      to[i] = clamp(0.5 + clamp(dx * k * 0.25, -0.38, 0.38) + rest[o * 3 + 1], 0, 1) * 255;
      to[i + 1] = clamp(0.5 + clamp(dy * k * 0.25, -0.38, 0.38) + rest[o * 3 + 2], 0, 1) * 255;
      to[i + 2] = clamp(h[o], 0, 1) * 255;
      to[i + 3] = clamp(rest[o * 3], 0, 1) * 255;
    }
  done.add(kind);
  t.addLayerUpdate(layer);
  t.needsUpdate = true;
}
/** The texture they are all layers of. `worn` is always in it. */
export const hides = () => (paintHide('worn'), paintHide('gilt'), book());
export const GILT = NAMES.indexOf('gilt');
