/* SKYHENGE GUARDIANS / masonry.ts
   What people built along the race through the desert, stone by stone: columns, obelisks, arches, walls, the stands and the great gate,
   with the winged sun and the signs in gold that are on all of it. Each is laid into a batch in axes of its own: x to the right, y up and
   z back the way a racer comes. gorge.ts knows how wide they are, and nothing here may stand out into an opening. */
import * as THREE from 'three';
import { TAU, clamp, fbm, lerp, smooth } from './config';
import { GOLD, STONES, V, hewn, limb, rough, turned } from './ruins';
import { carved, over } from './runes';
import { hawk, vane } from './statues';
import { APPROACH, ENTRANCE, FINISH, LINTELS, POSTS, SLIT, WAYSTONES } from './carvings';
import { ENTRY, FINAL } from './gorge';
import { M, box } from './world';
import type { Barrier } from './gorge';
import type { GeoBatch } from './world';
import type { Random } from './types';

const tone = (q: Random) => STONES[(q() * 4) | 0];
const plain = { jitter: 0.05 };
/** Rows of a square block with its corners taken off, turned like a lathe would: how far out its sides are, and how high. */
export function post(rows: readonly (readonly [w: number, y: number])[], v = 0.3) {
  const pos: number[] = [],
    ring = ([w, y]: readonly [number, number]) => {
      const c = Math.max(0.02, w - Math.min(v, w * 0.4));
      return [[w, -c], [w, c], [c, w], [-c, w], [-w, c], [-w, -c], [-c, -w], [c, -w]].map(([x, z]) => V(x, y, z));
    },
    put = (...q: THREE.Vector3[]) => q.forEach(p => pos.push(p.x, p.y, p.z)),
    end = (r: THREE.Vector3[], up: boolean) => {
      for (let j = 1; j < 7; j++) up ? put(r[0], r[j + 1], r[j]) : put(r[0], r[j], r[j + 1]);
    };
  let a = ring(rows[0]);
  end(a, false);
  for (const row of rows.slice(1)) {
    const q = ring(row);
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      put(a[j], q[j], a[k]);
      put(a[k], q[j], q[k]);
    }
    a = q;
  }
  end(a, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
/** A block bent round a ring: x is how far out from `r`, y the way round, z along its axis. */
function bent(g: THREE.BufferGeometry, r: number, a: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [d, t] = [r + p.getX(i), a + p.getY(i) / r];
    p.setXY(i, Math.cos(t) * d, Math.sin(t) * d);
  }
  return g;
}

/** One rune in gold, `size` high, on a face that `m` lies in, looking out along z. From far off it is a stud. */
export function sign(b: GeoBatch, m: THREE.Matrix4, size: number, rune = ' ', deep = size * 0.12) {
  if (rune === ' ') return;
  if (rough.on) b.add(box(size * 0.5, size * 0.5, size * 0.12), m.clone().multiply(M(0, 0, 0, 0, 0, TAU / 8)), 0xffffff, GOLD);
  else carved(b, rune, m.clone().multiply(M(0, 0, 0, 0, 0, 0, size / 2.8, size / 2.8, 1)), 0xffffff, deep, GOLD);
}
/** A sun with wings, `span` from its middle to their tips. */
export function sun(b: GeoBatch, m: THREE.Matrix4, r: number, span: number) {
  const disc = m.clone().multiply(new THREE.Matrix4().makeRotationX(TAU / 4));
  b.add(turned([[r, -0.12 * r], [r, 0.18 * r], [r * 0.86, 0.3 * r], [r * 0.72, 0.18 * r], [r * 0.66, 0.2 * r], [r * 0.3, 0.42 * r]], 24), disc, 0xffffff, GOLD);
  for (const k of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const far = r + (span - r) * (1 - i * 0.13),
        y = r * (0.62 - i * 0.24);
      limb(b, [V(k * r * 0.7, y, 0), V(k * lerp(r, far, 0.5), y + r * (0.16 - i * 0.05), 0.02 * r), V(k * far, y - r * (0.1 + i * 0.07), 0)], vane(r * 0.16, r * 0.11), 6, 0xffffff, { at: m, up: V(0, 0, 1), rows: 5, code: 1, crisp: 30 });
    }
}

/** Courses of hewn blocks that fill a box, whose joints never stand over each other. */
export function mass(b: GeoBatch, at: THREE.Matrix4, [x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], q: Random, { course = 4.2, long = 6.5, along = 'x' as 'x' | 'z' } = {}) {
  const rows = Math.max(1, Math.round((y1 - y0) / course)),
    h = (y1 - y0) / rows,
    [u0, u1, v0, v1] = along === 'x' ? [x0, x1, z0, z1] : [z0, z1, x0, x1],
    n = Math.max(1, Math.round((u1 - u0) / long)),
    w = (u1 - u0) / n;
  for (let j = 0; j < rows; j++)
    for (let i = j % 2 && n > 1 ? -0.5 : 0; i < n; i++) {
      const [a, c] = [Math.max(u0, u0 + i * w), Math.min(u1, u0 + (i + 1) * w)],
        out = (q() - 0.5) * 0.24,
        l = c - a - 0.07,
        d = v1 - v0 + out;
      b.add(along === 'x' ? hewn(l, h - 0.06, d, 0.16, i * 7 + j, 0.25) : hewn(d, h - 0.06, l, 0.16, i * 7 + j, 0.25), at.clone().multiply(along === 'x' ? M((a + c) / 2, y0 + (j + 0.5) * h, (v0 + v1) / 2) : M((v0 + v1) / 2, y0 + (j + 0.5) * h, (a + c) / 2)), tone(q), plain);
    }
}

/** A column of drums, cut with flutes, that opens at the top like a flower. If it is `broken` it ends that high up. */
export function column(b: GeoBatch, at: THREE.Matrix4, r: number, tall: number, q: Random, broken = Infinity) {
  const put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(q), o: object = plain) => b.add(g, at.clone().multiply(m), c, o),
    big = r > 2,
    cap = r * 1.5,
    foot = r * 0.62,
    n = big ? 20 : 12,
    y1 = tall - cap,
    hue = tone(q),
    drums = Math.max(2, Math.round((y1 - foot) / (r * (big ? 1.9 : 3.4)))),
    h = (y1 - foot) / drums,
    slim = (y: number) => 1 - 0.14 * ((y - foot) / (y1 - foot)) ** 1.6;
  put(post([[r * 1.42, -1.2], [r * 1.42, foot * 0.5]], r * 0.12), M());
  put(turned([[r * 1.2, foot * 0.5], [r * 1.32, foot * 0.62], [r * 1.32, foot * 0.8], [r * 1.18, foot], [r * 0.9, foot * 1.02]], n), M());
  for (let i = 0; i < drums; i++) {
    const [a, c] = [foot + i * h, foot + (i + 1) * h],
      [ra, rc] = [r * slim(a), r * slim(c)],
      e = Math.min(0.16, h * 0.06);
    if (c > broken) {
      // the last of it is split from one side to the other
      if (a < broken) for (let j = 0; j < 3; j++) put(hewn(r * (0.9 - 0.2 * j), h * (0.9 - 0.25 * j), r * 1.1, r * 0.2, i + j, 0.8), M((j - 1) * r * 0.55, a + h * (0.4 - 0.12 * j), (q() - 0.5) * r * 0.5, 0, q(), (q() - 0.5) * 0.2), hue);
      return;
    }
    put(turned([[ra * 0.95, a + 0.02], [ra, a + e], [rc, c - e], [rc * 0.95, c - 0.02]], n, big ? 0.07 : 0.05), M((q() - 0.5) * 0.05 * r, 0, (q() - 0.5) * 0.05 * r), q() < 0.2 ? tone(q) : hue);
  }
  const top = r * slim(y1);
  for (const [y, l] of big ? [[foot + h, 0.5], [y1 - h, 0.5], [y1 - 0.4, 0.8]] : [[y1 - 0.2, 0.5]]) put(turned([[r * slim(y), y - l], [r * slim(y) + 0.3, y - l * 0.8], [r * slim(y) + 0.3, y + l * 0.8], [r * slim(y), y + l]], n), M(), 0xffffff, GOLD);
  put(turned([[top * 0.9, y1], [top * 0.98, y1 + cap * 0.12], [top * 1.08, y1 + cap * 0.4], [top * 1.36, y1 + cap * 0.68], [top * 1.66, y1 + cap * 0.78], [top * 1.6, y1 + cap * 0.82]], n), M());
  for (let i = 0, m = big ? 12 : 6; i < m; i++) {
    const t = (i / m) * TAU,
      d = (o: number, y: number) => V(Math.cos(t) * top * o, y1 + cap * y, Math.sin(t) * top * o);
    limb(b, [d(1.02, 0.02), d(1.14, 0.4), d(1.44, 0.68), d(1.76, 0.74)], vane((top * 2.1) / m, top * 0.07), big ? 6 : 4, i % 2 ? STONES[2] : 0xffffff, { at, up: V(Math.cos(t), 0.2, Math.sin(t)), rows: big ? 6 : 4, code: i % 2 ? 0 : 1, crisp: 30 });
  }
  put(post([[top * 1.3, tall - cap * 0.2], [top * 1.36, tall - cap * 0.16], [top * 1.36, tall]], 0.12 * r), M());
}

/** A tall stone that shows the way: three blocks on two steps, a word down each of its sides, and a point of gold.
    One that has sunk is `bare` from that part of its height up. */
export function obelisk(b: GeoBatch, at: THREE.Matrix4, tall: number, q: Random, bare = 0) {
  const w = tall * 0.082,
    y0 = tall * 0.12,
    y1 = tall * 0.88,
    wide = (y: number) => lerp(w, w * 0.62, (y - y0) / (y1 - y0)),
    lean = Math.atan2(w * 0.38, y1 - y0),
    put = (g: THREE.BufferGeometry, c: number = tone(q), o: object = plain) => b.add(g, at, c, o);
  put(post([[w * 1.9, -2.4], [w * 1.9, y0 * 0.4]], 0.22));
  put(post([[w * 1.5, y0 * 0.4], [w * 1.5, y0 * 0.72], [w * 1.15, y0]], 0.2));
  const cuts = [y0, lerp(y0, y1, 0.36 + q() * 0.06), lerp(y0, y1, 0.7 + q() * 0.05), y1];
  for (let i = 0; i < 3; i++) put(post([[wide(cuts[i]) - 0.07, cuts[i] + 0.02], [wide(cuts[i]), cuts[i] + 0.12], [wide(cuts[i + 1]), cuts[i + 1] - 0.12], [wide(cuts[i + 1]) - 0.07, cuts[i + 1] - 0.02]], 0.16));
  put(post([[w * 0.7, y1 - 0.1], [w * 0.74, y1 + 0.1], [w * 0.74, y1 + 0.5], [w * 0.64, y1 + 0.6]], 0.1), 0xffffff, GOLD);
  put(post([[w * 0.62, y1 + 0.6], [0.05, tall + w * 0.5]], 0.1), 0xffffff, GOLD);
  // a word down each side, no lower than what the sand has left bare of it
  const foot = Math.max(y0 + w * 0.4, tall * bare),
    head = y1 - w * 0.2;
  WAYSTONES[(q() * WAYSTONES.length) | 0].split(' ').forEach((word, f) => {
    const step = Math.min((head - foot) / word.length, w * 1.5);
    [...word].forEach((c, i) => {
      const y = head - (i + 0.5) * step;
      sign(b, at.clone().multiply(M(0, 0, 0, 0, (f * TAU) / 4)).multiply(M(0, y, wide(y) + 0.02, -lean)), Math.min(step * 0.88, wide(y) * 1.5), c);
    });
  });
}

/** A lamp of the race: a bowl of gold on three legs, on a stone. Its fire is 9.6 up. */
export function lamp(b: GeoBatch, at: THREE.Matrix4, q: Random) {
  b.add(post([[1.9, -2], [1.9, 0.5], [1.5, 0.8], [1.5, 1.3]], 0.2), at, tone(q), plain);
  for (let i = 0; i < 3; i++) {
    const t = (i / 3) * TAU,
      d = (o: number, y: number) => V(Math.cos(t) * o, y, Math.sin(t) * o);
    limb(b, [d(1.3, 1.2), d(0.75, 3.4), d(0.8, 5.2), d(1.7, 6.6)], u => [0.2 - 0.05 * u, 0.2 - 0.05 * u], 7, 0xffffff, { at, rows: 9, code: 1 });
  }
  b.add(turned([[0.55, 3.2], [0.85, 3.3], [0.85, 3.5], [0.55, 3.6]], 14), at, 0xffffff, GOLD);
  b.add(turned([[0.3, 5.5], [1.2, 5.8], [2.1, 6.6], [2.5, 7.6], [2.75, 7.7], [2.75, 7.95], [2.4, 7.9], [1.9, 7]], 20), at, 0xffffff, GOLD);
}

/** A drum of a column that has come down, its axis along z. */
export function drum(b: GeoBatch, at: THREE.Matrix4, r: number, long: number, q: Random) {
  b.add(turned([[r * 0.94, -long / 2], [r, -long / 2 + 0.16], [r, long / 2 - 0.16], [r * 0.94, long / 2]], 24, 0.07).rotateX(TAU / 4), at, tone(q), plain);
}
/** An arch over the race: posts of hewn blocks and a beam across them, with the sun on both faces of it. With one side `down`, the beam
    has slid off there and taken the top of the post with it. `posts` are the words down them, left and right, on the near face and on the far one. */
export function arch(b: GeoBatch, at: THREE.Matrix4, half: number, deep: number, under: number, beam: number, q: Random, down = 0, posts: readonly (readonly [string, string])[] = POSTS.whole) {
  const x = half + 3,
    put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(q), o: object = plain) => b.add(g, at.clone().multiply(m), c, o),
    D = deep + 1.4;
  for (const k of [-1, 1]) {
    put(hewn(7, 4, D + 1.4, 0.3, k), M(k * (x + 0.1), 0, 0));
    for (let i = 0; i < 5; i++) {
      const h = (under - 4) / 5,
        w = 6.2 - i * 0.16;
      if (k === down && i > 3) continue;
      // one long block, then two short ones
      for (const j of i % 2 ? [-1, 1] : [0]) put(hewn(j ? w / 2 - 0.05 : w, h - 0.07, D - i * 0.12, 0.2, i * 5 + k + j), M(k * x + (j * w) / 4 + (q() - 0.5) * 0.1, 2 + (i + 0.5) * h, 0, 0, (q() - 0.5) * 0.03));
      for (const z of [-1, 1]) if (i % 2 === 0) sign(b, at.clone().multiply(M(k * x, 2 + (i + 0.5) * h, z * (D / 2 - i * 0.06 + 0.03), 0, z > 0 ? 0 : Math.PI)), 3, posts[z > 0 ? 0 : 1]?.[k * z > 0 ? 1 : 0][2 - i / 2]);
    }
    if (k === down) continue;
    put(hewn(6.6, 1, D + 0.6, 0.12, k), M(k * x, under - 1.5, 0), 0xffffff, GOLD);
    put(hewn(6.9, 1.1, D + 1.2, 0.2, k + 8), M(k * (x + 0.1), under - 0.5, 0));
  }
  const L = x * 2 + 8,
    n = Math.max(3, Math.round(L / 10)),
    off = (u: number) => !!down && u * down > x * 0.12;
  for (let i = 0; i < n; i++) if (!off(-L / 2 + (L * (i + 0.5)) / n)) put(hewn(L / n - 0.1, beam + q() * 0.2, D, 0.24, i), M(-L / 2 + (L * (i + 0.5)) / n, under + beam / 2, 0));
  const m = Math.max(3, Math.round(L / 7));
  for (let i = 0; i < m; i++) if ((i % 5 !== 3 || q() < 0.5) && !off(-L / 2 + (L * (i + 0.7)) / m)) put(hewn(L / m - 0.09, 1.7, D + 1.8, 0.24, i + 30), M(-L / 2 + (L * (i + 0.5)) / m, under + beam + 0.9, 0, 0, 0, (q() - 0.5) * 0.012));
  if (down) return;
  for (const z of [-1, 1]) {
    const f = at.clone().multiply(M(0, under + beam / 2 + 0.1, z * (D / 2 + 0.1), 0, z > 0 ? 0 : Math.PI));
    sun(b, f, beam * 0.52, Math.min(half * 0.62, 15));
    for (const k of [-1, 1]) put(box(L - 0.6, 0.34, 0.3), M(0, under + beam / 2 + k * (beam / 2 - 0.4), z * (D / 2 + 0.05)), 0xffffff, GOLD);
  }
}

/** A wall across the way, with blocks everywhere but in its openings. `X` is how far it goes to either side and `top` how high.
    One that is only so tall is a ruin, worn down from its top and its ends. */
export function wall(b: GeoBatch, at: THREE.Matrix4, w: Barrier, X: number, top: number, q: Random) {
  const cap = (v: number, lo: number, hi: number) => clamp(v, lo, hi),
    ys = [-2, top, ...w.holes.flatMap(h => [cap(h.b0, -2, top), cap(h.b1, -2, top)])].sort((p, r) => p - r),
    put = (g: THREE.BufferGeometry, x: number, y: number, z: number, o: object = plain, colour: number = tone(q)) => b.add(g, at.clone().multiply(M(x, y, z)), colour, o);
  for (let j = 0, n = 0; j + 1 < ys.length; j++) {
    const dy = ys[j + 1] - ys[j];
    if (dy < 0.05) continue;
    for (let i = 0, ny = Math.max(1, Math.round(dy / 4.6)); i < ny; i++, n++) {
      const y = ys[j] + (dy * (i + 0.5)) / ny,
        gaps = w.holes.filter(h => y > h.b0 && y < h.b1 && h.a1 > -X && h.a0 < X).sort((p, r) => p.a0 - r.a0),
        ends = [-X, ...gaps.flatMap(h => [cap(h.a0, -X, X), cap(h.a1, -X, X)]), X],
        trim = n % 4 === 3 && top > 18;
      for (let k = 0; k < ends.length; k += 2)
        for (let x = ends[k], m = 0; x < ends[k + 1] - 0.05; m++) {
          let long = x === ends[k] && n % 2 ? 4.6 : 7.6 + q() * 2.6;
          if (ends[k + 1] - x - long < 3) long = ends[k + 1] - x;
          const mid = x + long / 2,
            worn = w.tall ? w.tall - 1 - 13 * smooth(0.5, 1, Math.abs(mid) / X) * (0.4 + fbm(mid * 0.09 + w.s, 2)) : 1e9,
            near = gaps.some(h => mid > h.a0 - 8 && mid < h.a1 + 8);
          x += long;
          if (y > worn && !near) continue;
          put(hewn(long - 0.09, dy / ny - 0.07, w.deep + (trim ? 1.1 : q() * 0.45), 0.2, n * 9 + m, w.tall ? 0.5 : 0.3), mid, y, 0);
        }
    }
  }
  for (const h of w.holes) {
    if (h.b1 > 900) continue;
    const t = h.slit ? 0.9 : 0.8,
      d = w.deep + 1.7,
      lo = Math.max(h.b0, 0),
      rows = Math.max(2, Math.round((h.b1 - lo) / 5)),
      step = (h.b1 - lo) / rows;
    for (const x of [h.a0 - t / 2, h.a1 + t / 2])
      if (Math.abs(x) < X)
        for (let i = 0; i < rows; i++) {
          put(hewn(t, step - 0.06, d - (i % 2) * 0.3, 0.12, i), x, lo + (i + 0.5) * step, 0, h.slit ? GOLD : plain, h.slit ? 0xffffff : STONES[i % 4]);
        }
    const long = h.a1 - h.a0 + t * 2 + 0.8,
      n = Math.max(1, Math.round(long / 9));
    for (const y of h.b0 > 0 ? [h.b0 - t / 2, h.b1 + t / 2] : [h.b1 + t / 2])
      for (let i = 0; i < n; i++) put(hewn(long / n - (n > 1 ? 0.06 : 0), t, d + 0.3, 0.12, i + 3), (h.a0 + h.a1) / 2 - long / 2 + ((i + 0.5) * long) / n, y, 0, h.slit ? GOLD : plain, h.slit ? 0xffffff : STONES[(i + 1) % 4]);
    // signs up both sides of the narrow way, for whoever is quick enough to roll through it
    if (h.slit && h.b1 - lo > 12)
      for (const z of [-1, 1])
        for (const x of [h.a0 - 3, h.a1 + 3])
          for (let i = 0; i < 4; i++)
            if (Math.abs(x) < X - 2 && !w.holes.some(o => x > o.a0 - 1.6 && x < o.a1 + 1.6)) sign(b, at.clone().multiply(M(x, lo + 5 + i * 5, z * (w.deep / 2 + 0.2), 0, z > 0 ? 0 : Math.PI)), 2.7, SLIT[(x > h.a0 ? 1 : -1) * z > 0 ? 1 : 0][3 - i], 1); // clear of the courses that stand out
  }
}

/** Steps for a crowd along one side of the race, whose lowest is at `x`, on side `k`, with a colonnade behind the last of them. They are
    `long` metres from end to end and go down to `low`, in the ground. `ends` are those that no other block stands against. */
export function stand(b: GeoBatch, at: THREE.Matrix4, k: number, x: number, long: number, low: number, q: Random, ends: readonly number[] = [-1, 1]) {
  const put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(q), o: object = plain) => b.add(g, at.clone().multiply(m), c, o),
    H = (i: number) => 2.4 + i * 3.1;
  for (let i = 0; i < 6; i++) {
    const [a, y] = [x + i * 6, H(i)];
    // what is behind the seats, a little further in than they are
    put(box(6, y - 2.8 - low, long - 1.2), M(k * (a + 0.4), (y - 2.8 + low) / 2, 0), 0x9a7a52);
    for (let j = 0; j < 4; j++) {
      const z = ((j + 0.5) / 4 - 0.5) * long + (i % 2 ? 0.8 : 0);
      put(hewn(6.3, 2.9, long / 4 - 0.1, 0.2, i * 4 + j, 0.3), M(k * a, y - 1.5, z, 0, 0, (q() - 0.5) * 0.012));
    }
    // a seat with a lip to it, and steps up through the middle
    put(hewn(2.4, 0.55, long - 0.3, 0.14, i), M(k * (a + 1.7), y + 0.2, 0), STONES[2]);
    if (i < 5) for (let j = 0; j < 2; j++) put(hewn(1.6, 0.9 * (j + 1) + 0.6, 4, 0.1, i + j), M(k * (a + 0.6 + j * 1.4), y + 0.45 * (j + 1) - 0.1, 0), STONES[1]);
    for (const z of ends) mass(b, at.clone().multiply(M(k * a, 0, z * (long / 2 - 0.5))), [-3.1, 3.1], [low, y - 2.95], [-0.5, 0.5], q, { course: 3.1, long: 3.1 });
  }
  // the edge of the race: a low wall with a rail of gold
  mass(b, at, k > 0 ? [x - 3.3, x - 2] : [-x + 2, -x + 3.3], [low, 3.2], [-long / 2, long / 2], q, { course: 2.6, long: 7.5, along: 'z' });
  put(hewn(1.9, 0.6, long, 0.16, 5), M(k * (x - 2.6), 3.5, 0), 0xffffff, GOLD);
  const out = x + 37,
    floor = H(5);
  mass(b, at, k > 0 ? [out - 4, out + 4] : [-out - 4, -out + 4], [low, floor - 0.6], [-long / 2, long / 2], q, { course: 3.8, long: 7.8, along: 'z' });
  for (let j = 0; j < 4; j++) put(hewn(9, 1.2, long / 4 - 0.08, 0.2, j + 60), M(k * out, floor, ((j + 0.5) / 4 - 0.5) * long));
  for (const z of [-0.38, 0, 0.38]) column(b, at.clone().multiply(M(k * out, floor + 0.6, z * long)), 1.7, 22, q);
  for (let j = 0; j < 4; j++) put(hewn(5.4, 3, long / 4 - 0.08, 0.2, j + 70), M(k * out, floor + 24.1, ((j + 0.5) / 4 - 0.5) * long));
  const line = LINTELS[(q() * LINTELS.length) | 0];
  for (const side of [-1, 1]) {
    put(box(0.3, 0.5, long - 0.4), M(k * out + side * 2.75, floor + 24.9, 0), 0xffffff, GOLD);
    for (let j = 0; j < 7; j++) sign(b, at.clone().multiply(M(k * out + side * 2.74, floor + 23.8, -side * ((j + 0.5) / 7 - 0.5) * long, 0, (side * TAU) / 4)), 1.9, over(line, 7)[j]);
  }
  for (let j = 0; j < 5; j++) put(hewn(7.4, 1.1, long / 5 - 0.08, 0.2, j + 80), M(k * out, floor + 26.2, ((j + 0.5) / 5 - 0.5) * long));
}

/** A tower beside the gate: courses that lean in a little, a band of gold and a cornice that stands out, unless that has come down. */
export function tower(b: GeoBatch, at: THREE.Matrix4, w: number, tall: number, low: number, q: Random, words: readonly [string, string], bare = false) {
  const rows = Math.round((tall - low) / 4.6),
    h = (tall - low) / rows,
    wide = (y: number) => w * (1 - 0.13 * ((y - low) / (tall - low)));
  for (let j = 0; j < rows; j++) {
    const y = low + (j + 0.5) * h,
      a = wide(y);
    for (const i of [-1, 1]) b.add(j % 2 ? hewn(a / 2 - 0.05, h - 0.07, a, 0.22, j + i) : hewn(a, h - 0.07, a / 2 - 0.05, 0.22, j + i), at.clone().multiply(j % 2 ? M((i * a) / 4, y, 0) : M(0, y, (i * a) / 4)), tone(q), plain);
  }
  const t = wide(tall) / 2;
  if (!bare) b.add(post([[t + 0.2, tall - 0.2], [t + 0.35, tall], [t + 0.35, tall + 0.8], [t + 0.1, tall + 1]], 0.2), at, 0xffffff, GOLD);
  if (!bare) b.add(post([[t, tall + 1], [t + 0.25, tall + 1.8], [t + 1.2, tall + 3], [t + 1.3, tall + 3.8], [t + 0.8, tall + 3.9]], 0.3), at, STONES[2], plain);
  for (let f = 0; f < 4; f++) {
    const turn = at.clone().multiply(M(0, 0, 0, 0, (f * TAU) / 4));
    // the same word to either side of the front one, and its own at the back
    [...words[f === 2 ? 1 : 0]].forEach((c, i) => sign(b, turn.clone().multiply(M(0, tall - 5 - i * 6.2, wide(tall - 5 - i * 6.2) / 2 + 0.05, -0.06)), w * 0.42, c));
  }
}

/** Dark and pale tiles in turn, `n` across and `rows` deep, each `w` wide, in the plane that `m` lies in. */
function chequer(b: GeoBatch, m: THREE.Matrix4, n: number, rows: number, w: number, thick: number) {
  for (let i = 0; i < n; i++)
    for (let j = 0; j < rows; j++) b.add(thick > 1 ? hewn(w - 0.06, w - 0.06, thick, 0.1, i * 5 + j, 0.2) : box(w - 0.05, w - 0.05, thick), m.clone().multiply(M((i + 0.5 - n / 2) * w, (j + 0.5 - rows / 2) * w, 0)), (i + j) % 2 ? 0x3a2a22 : 0xf0dcb4, plain);
}
/** The arch of the finish over a line of dark and pale stone, let into a wall between two rows of towers. A `ruin` has lost one half of it and the top of a
    tower, and has no line. */
export function gateway(b: GeoBatch, at: THREE.Matrix4, low: number, q: Random, ruin = false) {
  const { up, half } = FINAL,
    r = half + 3,
    n = 17,
    top = 48.4,
    mid = at.clone().multiply(M(0, up, 0)),
    ring = FINISH[ruin ? 'ruin' : 'whole'],
    line = APPROACH[ruin ? 'ruin' : 'whole'],
    put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(q), o: object = plain) => b.add(g, at.clone().multiply(m), c, o);
  // from the foot on the right over the top to the one on the left
  for (let i = ruin ? 8 : 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI,
      big = i % 2 ? 1 : 1.12;
    b.add(bent(hewn(6.4 * big, (Math.PI * r) / n - 0.12, 7 * big, 0.34, i, 0.35), r, a), mid, i % 2 ? STONES[1] : STONES[2], plain);
    if (!(i % 2)) for (const z of [-1, 1]) sign(b, mid.clone().multiply(M(Math.cos(a) * r, Math.sin(a) * r, z * 3.98, 0, z > 0 ? 0 : Math.PI, z > 0 ? a - TAU / 4 : TAU / 4 - a)), 3.4, z > 0 ? ring[0][(16 - i) / 2] : ring[1][i / 2]);
  }
  for (const k of [-1, 1]) {
    // what it stands on
    const tall = ruin && k > 0 ? up - 8 : up,
      rows = Math.round((tall - low) / 4.4),
      h = (tall - low) / rows;
    for (let j = 0; j < rows; j++) put(hewn(6.4, h - 0.07, j % 2 ? 7 : 7.6, 0.26, j + k), M(k * r, low + (j + 0.5) * h, 0));
    // and the wall over its shoulders, as far as the towers
    for (let j = 0; j < 6; j++) {
      const s = (top - up) / 6,
        y = (j + 0.5) * s,
        x0 = Math.sqrt(Math.max(0, (r + 2.6) ** 2 - y * y));
      if (x0 > 32 || (ruin && (k > 0 || j > 4))) continue;
      const m = Math.max(1, Math.round((34 - x0) / 6));
      for (let i = 0; i < m; i++) put(hewn((34 - x0) / m - 0.07, s - 0.07, 5.6, 0.22, i * 3 + j, 0.3), M(k * (x0 + ((34 - x0) * (i + 0.5)) / m), up + y, 0));
    }
  }
  const from = ruin ? (Math.PI * 8) / n : 0;
  for (const z of [-3.6, 3.6]) for (const [R, w] of [[half + 0.1, 0.5], [r + 3.3, 0.34]] as const) b.add(new THREE.TorusGeometry(R, w, 8, 44, Math.PI - from).rotateZ(from), mid.clone().multiply(M(0, 0, z)), 0xffffff, GOLD);
  if (!ruin) {
    // over it the same dark and pale stones as in the line below, a cornice, and a sun with its rays that stands free against the sky
    for (let i = 0; i < 9; i++) put(hewn(58 / 9 - 0.08, 4, 7.2, 0.24, i + 40), M((i - 4) * (58 / 9), top + 2, 0));
    for (const z of [-1, 1]) {
      chequer(b, at.clone().multiply(M(0, top + 2, z * 3.7)), 34, 2, 1.65, 0.3);
      sun(b, mid.clone().multiply(M(0, r - 0.2, z * 4.3, 0, z > 0 ? 0 : Math.PI)), 2.7, 13);
    }
    for (let i = 0; i < 8; i++) put(hewn(58 / 8 - 0.08, 1.5, 9.4, 0.24, i + 60), M((i - 3.5) * (58 / 8), top + 4.8, 0));
    const high = at.clone().multiply(M(0, top + 11.6, 0));
    put(hewn(7, 2.4, 4.4, 0.2, 9), M(0, top + 6.6, 0));
    b.add(turned([[4.2, -0.8], [4.6, -0.5], [4.6, 0.5], [4.2, 0.8], [3.4, 0.6], [2.8, 1.1]], 26).rotateX(TAU / 4), high, 0xffffff, GOLD);
    b.add(turned([[2.8, 0.6], [2.8, 1.1], [0.1, 1.5]], 18).rotateX(-TAU / 4), high, 0xffffff, GOLD);
    for (let i = 0; i < 11; i++) {
      const a = ((i - 0.5) / 10) * Math.PI;
      b.add(new THREE.ConeGeometry(i % 2 ? 0.95 : 0.7, i % 2 ? 5.6 : 3.6, 4).translate(0, i % 2 ? 2.6 : 1.7, 0), high.clone().multiply(M(Math.cos(a) * 4.8, Math.sin(a) * 4.8, 0, 0, 0, a - TAU / 4)), 0xffffff, GOLD);
    }
    chequer(b, at.clone().multiply(M(0, -0.5, 0, -TAU / 4)), 16, 3, 3.05, 1.8);
    for (const z of [-1, 1]) put(box(49, 1.7, 0.5), M(0, -0.45, z * 4.9), 0xffffff, GOLD);
  }
  for (const k of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const T = at.clone().multiply(M(k * (33 + i * 9.6), 0, i * -2)),
        short = ruin && k > 0 && !i,
        tall = 53 - i * 13 - (short ? 17 : 0);
      tower(b, T, 9.4, tall, low, q, [line[0][k > 0 ? 3 + i : 2 - i], line[1][k < 0 ? 3 + i : 2 - i]], short);
      if (i === 1 && !(ruin && k > 0)) hawk(b, T.clone().multiply(M(0, tall + 6.6, 0, 0, k * -0.25, 0, 1.25)), STONES[2]);
    }
}

/** The gateway that leads onto the line: a pylon on either side, broad at the foot, with a bowl of fire on it, and a beam across them with the sun on it. */
export function entrance(b: GeoBatch, at: THREE.Matrix4, low: number, q: Random) {
  const { half, under } = ENTRY,
    put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(q), o: object = plain) => b.add(g, at.clone().multiply(m), c, o),
    tall = 47,
    rows = Math.round((tall - low) / 4.6),
    h = (tall - low) / rows;
  for (const k of [-1, 1]) {
    const x = k * (half + 8),
      thin = (y: number) => 1 - 0.2 * ((y - low) / (tall - low)),
      deep = (y: number) => 11 * thin(y);
    for (let j = 0; j < rows; j++) {
      const y = low + (j + 0.5) * h,
        w = 16 * thin(y),
        n = j % 2 ? 2 : 3;
      for (let i = 0; i < n; i++) put(hewn(w / n - 0.07, h - 0.07, deep(y) + (q() - 0.5) * 0.2, 0.26, j * 3 + i, 0.3), M(x + ((i + 0.5) / n - 0.5) * w, y, 0));
    }
    // a roll of gold up each corner and round the top, and a cornice that stands out over it
    const [w0, w1] = [8 * thin(0), 8 * thin(tall)];
    for (const i of [-1, 1]) for (const z of [-1, 1]) limb(b, [V(x + i * w0, 0, (z * deep(0)) / 2), V(x + (i * (w0 + w1)) / 2, tall / 2, (z * deep(tall / 2)) / 2), V(x + i * w1, tall, (z * deep(tall)) / 2)], () => [0.42, 0.42], 8, 0xffffff, { at, rows: 2, code: 1 });
    put(box(w1 * 2 + 1.2, 0.9, deep(tall) + 1.2), M(x, tall + 0.4, 0), 0xffffff, GOLD);
    for (const [j, out] of [0.4, 2.2].entries()) for (const i of [-1, 1]) put(hewn(w1 + out / 2 - 0.05, 1.7, deep(tall) + out, 0.24, i + j), M(x + (i * (w1 + out / 2)) / 2, tall + 1.7 + j * 1.7, 0));
    lamp(b, at.clone().multiply(M(x, tall + 5.8, 0, 0, 0, 0, FLARE)), q);
    for (const z of [-1, 1])
      [...ENTRANCE[z > 0 ? 0 : 1][k * z > 0 ? 1 : 0]].forEach((c, i) => {
        const y = 39 - i * 7;
        sign(b, at.clone().multiply(M(x, y, z * (deep(y) / 2 + 0.16), z * -0.024, z > 0 ? 0 : Math.PI)), 5, c);
      });
  }
  const L = half * 2 + 3;
  for (let i = 0; i < 7; i++) put(hewn(L / 7 - 0.09, 7.4, 7.4, 0.3, i + 20), M((i - 3) * (L / 7), under + 3.8, 0));
  for (let i = 0; i < 9; i++) put(hewn(L / 9 - 0.08, 1.8, 9.4, 0.26, i + 50), M((i - 4) * (L / 9), under + 8.5, 0));
  for (const z of [-1, 1]) {
    sun(b, at.clone().multiply(M(0, under + 4, z * 3.8, 0, z > 0 ? 0 : Math.PI)), 4, 25);
    for (const y of [0.5, 7.2]) put(box(L - 0.4, 0.45, 0.35), M(0, under + y, z * 3.75), 0xffffff, GOLD);
  }
}
/** How large the bowls on the pylons are, and where their fire is over the ground. */
const FLARE = 1.9;
export const FLARES = { size: FLARE, a: ENTRY.half + 8, y: 47 + 5.8 + 9.6 * FLARE } as const;

/** Where one of those who race waits: two steps of stone with a rim of gold, and a short post at each corner ahead. */
export function berth(b: GeoBatch, at: THREE.Matrix4, q: Random) {
  const put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(q), o: object = plain) => b.add(g, at.clone().multiply(m), c, o);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    put(hewn(5, 2, 7, 0.2, x + z * 3), M(x * 2.53, -0.5, z * 3.53));
    put(hewn(4.1, 0.6, 6.1, 0.14, x + z * 5), M(x * 2.08, 0.8, z * 3.08), STONES[2]);
  }
  for (const x of [-1, 1]) put(box(0.35, 0.35, 12.6), M(x * 4.3, 0.75, 0), 0xffffff, GOLD);
  for (const z of [-1, 1]) put(box(8.9, 0.35, 0.35), M(0, 0.75, z * 6.3), 0xffffff, GOLD);
  for (const x of [-1, 1]) {
    put(post([[0.75, -1.5], [0.75, 2.4], [0.6, 2.6]], 0.14), M(x * 5.2, 0, -7));
    put(post([[0.78, 2.6], [0.78, 3], [0.05, 4.3]], 0.12), M(x * 5.2, 0, -7), 0xffffff, GOLD);
  }
}
