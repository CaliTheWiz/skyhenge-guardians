/* SKYHENGE GUARDIANS / smooth.ts
   Rounds the light on a shape without touching the shape. Every model here is a loose pile of triangles, and lit as one each
   triangle shows as a flat plate. Where triangles meet at a gentle angle, the ways they face are averaged at the shared corner,
   so the light runs on across the join. Where they meet at a steep one, each keeps its own, and the edge stays cut. */

/** Edges steeper than this, in degrees, stay crisp. It lies between a column of seven sides or more, which is meant to be
    round, and one of six, which is a cut crystal or a basalt prism. */
export const CRISP = 52;
export const crisp = (degrees: number) => Math.cos((degrees * Math.PI) / 180);
const PLAIN = crisp(CRISP);

/** Gives corners that lie on the same spot the same number, from 0 up. Spots are 2 mm wide, coarser for something huge. */
export function spots(pos: ArrayLike<number>) {
  const n = pos.length / 3,
    id = new Uint32Array(n),
    low = [Infinity, Infinity, Infinity],
    high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    const k = i % 3;
    if (pos[i] < low[k]) low[k] = pos[i];
    if (pos[i] > high[k]) high[k] = pos[i];
  }
  const grain = 1 / Math.max(0.002, Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 65000);
  // a table of our own: the built-in one took most of the time on the big islands
  let size = 16;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1),
    xs = new Uint16Array(n),
    ys = new Uint16Array(n),
    zs = new Uint16Array(n);
  let many = 0;
  for (let v = 0; v < n; v++) {
    const x = Math.round((pos[v * 3] - low[0]) * grain),
      y = Math.round((pos[v * 3 + 1] - low[1]) * grain),
      z = Math.round((pos[v * 3 + 2] - low[2]) * grain);
    let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791);
    h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) {
      const s = table[h];
      if (s < 0) {
        table[h] = many;
        xs[many] = x;
        ys[many] = y;
        zs[many] = z;
        id[v] = many++;
        break;
      }
      if (xs[s] === x && ys[s] === y && zs[s] === z) {
        id[v] = s;
        break;
      }
      h = (h + 1) & (size - 1);
    }
  }
  return { id, many };
}

/** Works out which way each corner of a triangle soup faces. `cut` holds the cosine of each triangle's own limit, where it has
    one; between two triangles the stricter counts. With `col`, the small random difference in brightness from one triangle to
    the next is evened out over the same corners, or every plate would still show; two different colours stay two. */
export function soften(pos: ArrayLike<number>, cut: ArrayLike<number> | null = null, col: Float32Array | null = null) {
  const n = pos.length / 3,
    out = new Float32Array(n * 3),
    face = new Float32Array(n), // one unit normal per triangle, n / 3 of them
    pull = new Float32Array(n), // how much each corner's triangle counts there: by its size and by its angle at that corner
    { id, many } = spots(pos),
    first = new Uint32Array(many + 1),
    list = new Uint32Array(n);
  for (let t = 0; t < n; t += 3) {
    const i = t * 3,
      ax = pos[i + 3] - pos[i],
      ay = pos[i + 4] - pos[i + 1],
      az = pos[i + 5] - pos[i + 2],
      bx = pos[i + 6] - pos[i],
      by = pos[i + 7] - pos[i + 1],
      bz = pos[i + 8] - pos[i + 2],
      x = ay * bz - az * by,
      y = az * bx - ax * bz,
      z = ax * by - ay * bx,
      L = Math.sqrt(x * x + y * y + z * z),
      a = Math.atan2(L, ax * bx + ay * by + az * bz),
      b = Math.atan2(L, ax * (ax - bx) + ay * (ay - by) + az * (az - bz));
    if (!(L > 0)) continue; // no size, so it faces nowhere
    face[t] = x / L;
    face[t + 1] = y / L;
    face[t + 2] = z / L;
    pull[t] = L * a;
    pull[t + 1] = L * b;
    pull[t + 2] = L * Math.max(0, Math.PI - a - b);
  }
  for (let v = 0; v < n; v++) first[id[v] + 1]++;
  for (let s = 0; s < many; s++) first[s + 1] += first[s];
  const next = first.slice();
  for (let v = 0; v < n; v++) list[next[id[v]]++] = v;
  const was = col ? col.slice() : null;
  for (let s = 0; s < many; s++)
    for (let p = first[s]; p < first[s + 1]; p++) {
      const v = list[p],
        t = v - (v % 3),
        fx = face[t],
        fy = face[t + 1],
        fz = face[t + 2],
        mine = cut ? cut[t / 3] : PLAIN;
      let x = 0,
        y = 0,
        z = 0,
        tone = 0,
        parts = 0;
      const lit = was ? was[v * 3] + was[v * 3 + 1] + was[v * 3 + 2] : 0;
      for (let q = first[s]; q < first[s + 1]; q++) {
        const o = list[q],
          u = o - (o % 3),
          lim = cut ? Math.max(mine, cut[u / 3]) : mine;
        if (o !== v && face[u] * fx + face[u + 1] * fy + face[u + 2] * fz < lim) continue;
        x += face[u] * pull[o];
        y += face[u + 1] * pull[o];
        z += face[u + 2] * pull[o];
        if (!was || !(lit > 0)) continue;
        const glow = was[o * 3] + was[o * 3 + 1] + was[o * 3 + 2],
          k = glow / lit;
        // the same paint, a shade lighter or darker
        if (k > 0.7 && k < 1.43 && Math.abs(was[o * 3] - was[v * 3] * k) + Math.abs(was[o * 3 + 2] - was[v * 3 + 2] * k) < glow * 0.012) {
          tone += k;
          parts++;
        }
      }
      const L = Math.sqrt(x * x + y * y + z * z);
      out[v * 3] = L > 0 ? x / L : fx;
      out[v * 3 + 1] = L > 0 ? y / L : L === 0 && !fx && !fz && !fy ? 1 : fy;
      out[v * 3 + 2] = L > 0 ? z / L : fz;
      if (col && was && parts > 1) for (let k = 0; k < 3; k++) col[v * 3 + k] = was[v * 3 + k] * (tone / parts);
    }
  return out;
}

/** What a batch holds before it becomes a shape: three corners to a triangle, each with its place, colour and whatever else. */
export interface Soup {
  pos: Float32Array;
  normal: Float32Array;
  /** Anything else kept for each corner, with how many numbers it takes: a new corner gets the mean of its neighbours'. */
  rest: { data: Float32Array; size: number }[];
}
/** How far an edge must bow out, as a part of its length, to be worth another corner on something seen close by. */
export const BOW = 0.02;
/** Rounds the outline of a softened shape. An edge that belongs to a curve is split in the middle, and the new corner is moved
    out to where the curve would be, judged by the way the shape faces at both its ends. Flat plates and straight edges are
    left whole, so only what is round costs more. A crisp edge that runs round a curve, like the rim of a drum, bows out as
    well: its new corner goes where the surfaces on both its sides would meet. */
export function roundOut({ pos, normal, rest }: Soup, bow = BOW): Soup {
  const n = pos.length / 3,
    { id, many } = spots(pos),
    // for each edge: how many triangles meet there, and what the first two of them make of it (a unit direction and how far out)
    edges = new Map<number, { sides: number; say: number[] }>(),
    keyOf = (a: number, b: number) => (id[a] < id[b] ? id[a] * many + id[b] : id[b] * many + id[a]);
  for (let v = 0; v < n; v++) {
    const w = v % 3 === 2 ? v - 2 : v + 1,
      k = keyOf(v, w);
    let e = edges.get(k);
    if (!e) edges.set(k, (e = { sides: 0, say: [] }));
    if (++e.sides > 2) continue;
    const dx = pos[w * 3] - pos[v * 3],
      dy = pos[w * 3 + 1] - pos[v * 3 + 1],
      dz = pos[w * 3 + 2] - pos[v * 3 + 2],
      // a circle's arc through both ends rises an eighth of the chord times the turn between them
      a = dx * normal[v * 3] + dy * normal[v * 3 + 1] + dz * normal[v * 3 + 2],
      b = dx * normal[w * 3] + dy * normal[w * 3 + 1] + dz * normal[w * 3 + 2];
    let x = normal[v * 3] + normal[w * 3],
      y = normal[v * 3 + 1] + normal[w * 3 + 1],
      z = normal[v * 3 + 2] + normal[w * 3 + 2];
    const L = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= L;
    y /= L;
    z /= L;
    e.say.push(x, y, z, (b - a) / 8);
  }
  const moved = new Map<number, [number, number, number] | null>();
  for (const [k, { sides, say }] of edges) {
    if (sides !== 2) {
      moved.set(k, null); // the rim of a sheet, or a place where more than two plates meet: leave it be
      continue;
    }
    const [ax, ay, az, a, bx, by, bz, b] = say,
      c = ax * bx + ay * by + az * bz;
    let p = a,
      q = b;
    if (c > 0.995) p = q = (a + b) / 4;
    else if (c > -0.8) {
      // the shortest way to a point that is out by `a` on one side and by `b` on the other
      const d = 1 - c * c;
      p = (a - b * c) / d;
      q = (b - a * c) / d;
    } else p = q = 0; // the edge of a blade
    moved.set(k, [ax * p + bx * q, ay * p + by * q, az * p + bz * q]);
  }
  const from: number[] = [], // for each new corner, the two old ones it lies between: the same one twice for an old corner
    shift: number[] = [];
  const corner = (v: number, w: number, at: readonly number[] | null) => {
    from.push(v, w);
    shift.push(at ? at[0] : 0, at ? at[1] : 0, at ? at[2] : 0);
  };
  const split = (v: number, w: number) => {
    const m = moved.get(keyOf(v, w));
    if (!m) return null;
    const far = Math.hypot(m[0], m[1], m[2]),
      long = Math.hypot(pos[w * 3] - pos[v * 3], pos[w * 3 + 1] - pos[v * 3 + 1], pos[w * 3 + 2] - pos[v * 3 + 2]);
    if (!(far > long * bow)) return null;
    const k = Math.min(1, (long * 0.16) / far);
    return [m[0] * k, m[1] * k, m[2] * k];
  };
  for (let t = 0; t < n; t += 3) {
    const v = [t, t + 1, t + 2],
      m = [split(t, t + 1), split(t + 1, t + 2), split(t + 2, t)],
      count = (m[0] ? 1 : 0) + (m[1] ? 1 : 0) + (m[2] ? 1 : 0),
      old = (i: number) => corner(v[i % 3], v[i % 3], null),
      mid = (i: number) => corner(v[i % 3], v[(i + 1) % 3], m[i % 3]);
    if (!count) (old(0), old(1), old(2));
    else if (count === 3) {
      for (let i = 0; i < 3; i++) (old(i), mid(i), mid(i + 2));
      (mid(0), mid(1), mid(2));
    } else if (count === 1) {
      const i = m.findIndex(Boolean);
      (old(i), mid(i), old(i + 2));
      (mid(i), old(i + 1), old(i + 2));
    } else {
      const i = m.findIndex(q => !q); // the edge that stays whole
      (mid(i + 1), old(i + 2), mid(i + 2));
      (old(i), old(i + 1), mid(i + 1));
      (old(i), mid(i + 1), mid(i + 2));
    }
  }
  const N = from.length / 2,
    mean = (data: ArrayLike<number>, size: number) => {
      const to = new Float32Array(N * size);
      for (let i = 0; i < N; i++) for (let k = 0; k < size; k++) to[i * size + k] = (data[from[i * 2] * size + k] + data[from[i * 2 + 1] * size + k]) / 2;
      return to;
    },
    at = mean(pos, 3),
    facing = mean(normal, 3);
  for (let i = 0; i < N * 3; i++) at[i] += shift[i];
  for (let i = 0; i < N * 3; i += 3) {
    const L = Math.hypot(facing[i], facing[i + 1], facing[i + 2]) || 1;
    for (let k = 0; k < 3; k++) facing[i + k] /= L;
  }
  return { pos: at, normal: facing, rest: rest.map(r => ({ data: mean(r.data, r.size), size: r.size })) };
}
