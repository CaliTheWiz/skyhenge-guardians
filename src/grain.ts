/* SKYHENGE GUARDIANS / grain.ts
   What ground and rock look like from close by, painted once while the game loads. Each picture tiles, and holds more than a colour:
     red, green  which way the surface leans at that spot, across and up
     blue        how high it stands
     alpha       whether it is a crevice (dark), open face (middle) or a broken edge (light)
   The shaders lay it on from three sides at once, by where in the world a point is. So it never stretches on a slope, and it runs
   on from one triangle to the next, which is what hides that a cliff is made of them. */
import * as THREE from 'three';
import { clamp, hash2, lerp, seeded, smooth } from './config';
import { octaves } from './textures';

const N = 512;
type Heights = (u: number, v: number) => number;
/** Which way the face at the point just asked for leans, beside what its height says: whole faces lean too little for that to show. */
const tip = { x: 0, y: 0 };

/** Cracked cells that tile: how far a point is from the nearest crack, and which cell it is in. */
export function cells(nx: number, ny: number, seed: number) {
  const px = new Float32Array(nx * ny),
    py = new Float32Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) {
    px[i] = 0.12 + 0.76 * hash2(i, seed);
    py[i] = 0.12 + 0.76 * hash2(seed, i + 0.5);
  }
  const out = { edge: 0, id: 0, dx: 0, dy: 0 };
  return (u: number, v: number) => {
    const x = (u - Math.floor(u)) * nx,
      y = (v - Math.floor(v)) * ny,
      i = Math.floor(x),
      j = Math.floor(y);
    let a = 9,
      b = 9;
    for (let q = -1; q < 2; q++)
      for (let p = -1, row = (j + q < 0 ? ny - 1 : j + q === ny ? 0 : j + q) * nx; p < 2; p++) {
        const k = (i + p < 0 ? nx - 1 : i + p === nx ? 0 : i + p) + row,
          dx = x - i - p - px[k],
          dy = y - j - q - py[k],
          d = dx * dx + dy * dy;
        if (d < a) {
          b = a;
          a = d;
          out.id = k;
          out.dx = dx;
          out.dy = dy;
        } else if (d < b) b = d;
      }
    out.edge = Math.sqrt(b) - Math.sqrt(a);
    return out;
  };
}

/** A chance value for each of `n` cells, worked out beforehand: there are a few hundred cells and a quarter of a million points. */
const deal = (n: number, seed: number) => Float64Array.from({ length: n }, (_, i) => hash2(i, seed));

/** Rock broken along its joints: blocks whose faces lean this way and that and stand proud of each other, smaller ones broken out of
    them, ledges, and grit. Mostly planes and steps, with few cracks: too many dark lines and it looks like leather. */
const rock = (): Heights => {
  const wx = octaves(4, 2, 301, 0.5, N),
    wy = octaves(4, 2, 307, 0.5, N),
    rag = octaves(18, 3, 317, 0.6, N),
    grit = octaves(20, 4, 311, 0.62, N),
    swell = octaves(2, 4, 313, 0.55, N),
    big = cells(5, 4, 17),
    mid = cells(11, 9, 29),
    small = cells(27, 21, 37),
    [a3, a5, a6, a51, a57] = [3, 5, 6, 51, 57].map(k => deal(20, k)),
    [b13, b19, b20, b31, b53, b59] = [13, 19, 20, 31, 53, 59].map(k => deal(99, k)),
    [c41, c43, c44, c55, c61] = [41, 43, 44, 55, 61].map(k => deal(567, k)),
    shelf = Float64Array.from({ length: 20 }, (_, i) => hash2(i * 1.31, 2)),
    lean = (x: number, y: number, dx: number, dy: number) => (x - 0.5) * dx * 1.5 + (y - 0.72) * dy * 1.5;
  return (u, v) => {
    const r = (rag(u, v) - 0.5) * 0.022,
      x = u + (wx(u, v) - 0.5) * 0.07 + r,
      y = v + (wy(u, v) - 0.5) * 0.06 - r,
      A = big(x, y),
      a = a3[A.id] + lean(a5[A.id], a6[A.id], A.dx, A.dy),
      split = smooth(0.07, 0, A.edge),
      B = mid(x, y),
      b = b13[B.id] + lean(b19[B.id], b20[B.id], B.dx, B.dy),
      crack = smooth(0.07, 0, B.edge) * smooth(0.45, 0.8, b31[B.id]),
      C = small(x, y),
      c = c41[C.id] + lean(c43[C.id], c44[C.id], C.dx, C.dy),
      worn = smooth(0.35, 0.65, swell(u, v)), // here it is broken small, there it is whole
      bed = y * 6 + shelf[A.id],
      f = bed - Math.floor(bed);
    tip.x = (a51[A.id] - 0.5) * 0.34 + (b53[B.id] - 0.5) * 0.36 + (c55[C.id] - 0.5) * lerp(0.08, 0.3, worn);
    tip.y = (a57[A.id] - 0.6) * 0.34 + (b59[B.id] - 0.6) * 0.36 + (c61[C.id] - 0.6) * lerp(0.08, 0.3, worn);
    return (
      0.12 + a * 0.3 + b * 0.24 + c * lerp(0.03, 0.13, worn) + (swell(u, v) - 0.5) * 0.22 + (grit(u, v) - 0.5) * lerp(0.1, 0.2, worn) - split * 0.12 - crack * 0.1 - smooth(0.1, 0, f) * 0.05
    );
  };
};
/** Turf from above: tussocks whose blades fall outward from the middle, thick in some places and thin in others, where earth shows. */
const sward = (): Heights => {
  const lie = octaves(4, 4, 401, 0.55, N),
    blade = octaves(48, 2, 409, 0.7, N),
    wx = octaves(9, 3, 419, 0.55, N),
    tuft = cells(17, 17, 43),
    under = cells(29, 29, 47),
    spin = deal(841, 3),
    size = deal(289, 11);
  const crown = (c: { dx: number; dy: number; id: number }, many: number) => {
    const r = Math.sqrt(c.dx * c.dx + c.dy * c.dy),
      a = Math.atan2(c.dy, c.dx),
      leaf = 0.5 + 0.5 * Math.sin(a * many + spin[c.id] * 6 + r * 5 + 1.7 * Math.sin(a * 3 + spin[c.id] * 40) + 1.1 * Math.sin(a * 5 - spin[c.id] * 25));
    return Math.max(0, 1 - r * (1 + 0.55 * leaf)) * (0.62 + 0.38 * (1 - leaf));
  };
  return (u, v) => {
    const w = (wx(u, v) - 0.5) * 0.045,
      T = tuft(u + w, v - w),
      thick = smooth(0.3, 0.6, lie(u, v) + (spin[T.id] - 0.5) * 0.22),
      top = crown(T, 19) * (0.65 + 0.35 * size[T.id]),
      low = crown(under(u - w, v + w), 13) * 0.62;
    tip.x = tip.y = 0;
    return 0.16 + (0.18 + 0.82 * thick) * (0.1 + 0.72 * Math.max(top, low)) + (blade(u, v) - 0.5) * 0.14;
  };
};
/** Wind ripples: long crests across the wind, gentle on the side it comes from and steep on the other, that wander, fade out and fork. */
const sand = (): Heights => {
  const bend = octaves(2, 2, 601, 0.4, N),
    wave = octaves(5, 2, 607, 0.5, N),
    calm = octaves(3, 4, 613, 0.55, N),
    grit = octaves(40, 3, 617, 0.8, N);
  return (u, v) => {
    // two sets of waves that nearly agree: where they cancel, one crest runs into the next, as real ones do
    const w = (bend(u, v) - 0.5) * 2.1 + (wave(u, v) - 0.5) * 0.55,
      a = (v * 16 + w) * Math.PI * 2,
      b = (v * 18 + u * 2 + w * 1.3 + (wave(v, u) - 0.5) * 0.9) * Math.PI * 2,
      x = Math.cos(a) + 0.8 * Math.cos(b),
      y = Math.sin(a) + 0.8 * Math.sin(b),
      f = Math.atan2(y, x) / (Math.PI * 2) + 0.5,
      up = f < 0.7 ? smooth(0, 0.7, f) : 1 - smooth(0.7, 1, f);
    tip.x = tip.y = 0;
    return 0.2 + up * lerp(0.14, 0.52, smooth(0.3, 0.66, calm(u, v))) * clamp(Math.hypot(x, y) * 1.1, 0, 1) + (grit(u, v) - 0.5) * 0.09 + (bend(v, u) - 0.5) * 0.2;
  };
};
/** Heads of cloud: round lumps heaped on round lumps, with narrow folds between them. */
const puff = (): Heights => {
  const a = cells(4, 4, 71),
    b = cells(9, 9, 73),
    c = cells(20, 20, 79),
    wx = octaves(5, 3, 709, 0.5, N),
    wy = octaves(5, 3, 719, 0.5, N),
    round = (q: { dx: number; dy: number }) => Math.max(0, 1 - (q.dx * q.dx + q.dy * q.dy) * 1.35);
  return (u, v) => {
    const x = u + (wx(u, v) - 0.5) * 0.09,
      y = v + (wy(u, v) - 0.5) * 0.09,
      h = round(a(x, y)) * 0.5 + round(b(x, y)) * 0.32 + round(c(x, y)) * 0.18;
    tip.x = tip.y = 0;
    return 0.06 + h * 0.9;
  };
};
/** `lean` is how steep the steepest slope is that the picture can hold, in heights a pixel. */
const KINDS = { rock: { of: rock, lean: 6 }, sward: { of: sward, lean: 5 }, sand: { of: sand, lean: 5 }, puff: { of: puff, lean: 9 } };
export type Grain = keyof typeof KINDS;
const done: Partial<Record<Grain, THREE.DataTexture>> = {};
export function grain(kind: Grain): THREE.DataTexture {
  const ready = done[kind];
  if (ready) return ready;
  const { of, lean } = KINDS[kind],
    at = of(),
    h = new Float32Array(N * N),
    tips = new Float32Array(N * N * 2);
  for (let y = 0, o = 0; y < N; y++)
    for (let x = 0; x < N; x++, o++) {
      h[o] = at(x / N, y / N);
      tips[o * 2] = tip.x;
      tips[o * 2 + 1] = tip.y;
    }
  // the ground round a point, on average: what stands over it is an edge, what lies under it a crevice
  const mean = Float32Array.from(h),
    line = new Float32Array(N),
    R = 5;
  for (const [step, next] of [[1, N], [N, 1]])
    for (let j = 0; j < N; j++) {
      const s = j * next;
      let sum = 0;
      for (let i = -R; i <= R; i++) sum += mean[s + ((i + N) % N) * step];
      for (let i = 0; i < N; i++) {
        line[i] = sum / (R * 2 + 1);
        sum += mean[s + ((i + R + 1) % N) * step] - mean[s + ((i - R + N) % N) * step];
      }
      for (let i = 0; i < N; i++) mean[s + i * step] = line[i];
    }
  const data = new Uint8Array(N * N * 4);
  for (let y = 0, o = 0; y < N; y++)
    for (let x = 0; x < N; x++, o++) {
      const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)],
        dy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
      data[o * 4] = clamp(0.5 + clamp(dx * lean * 0.5, -0.3, 0.3) + tips[o * 2], 0, 1) * 255;
      data[o * 4 + 1] = clamp(0.5 + clamp(dy * lean * 0.5, -0.3, 0.3) + tips[o * 2 + 1], 0, 1) * 255;
      data[o * 4 + 2] = clamp(h[o], 0, 1) * 255;
      data[o * 4 + 3] = clamp(0.5 + (h[o] - mean[o]) * 3.4, 0, 1) * 255;
    }
  return (done[kind] = tile(data, N));
}
function tile(data: Uint8Array, n: number) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  t.needsUpdate = true;
  return t;
}
/** Lays a grain on from three sides. `p` is where in the world, `n` which way the surface faces, `s` tiles a metre. Gives height and edge in xy,
    and in `lean` which way the surface tips there. */
export const GL_GRAIN = /* glsl */ `
  uniform sampler2D uGrain;
  vec2 grainAt(vec3 p, vec3 n, float s, inout vec3 lean, float k){
    vec3 w = n * n; w *= w; w /= w.x + w.y + w.z;
    vec4 a = texture2D(uGrain, p.zy * s + .37), b = texture2D(uGrain, p.xz * s), c = texture2D(uGrain, p.xy * s + .71);
    lean += k * (vec3(0., a.g - .5, a.r - .5) * w.x + vec3(b.r - .5, 0., b.g - .5) * w.y + vec3(c.r - .5, c.g - .5, 0.) * w.z);
    return a.ba * w.x + b.ba * w.y + c.ba * w.z;
  }
`;
/** The same for a shader that only does it on part of what it draws, where the picture's size on screen has to be worked out beforehand. */
export const GL_GRAIN_AT = /* glsl */ `
  uniform sampler2D uGrain;
  vec2 grainAt(vec3 p, vec3 n, vec3 px, vec3 py, float s, inout vec3 lean, float k){
    vec3 w = n * n; w *= w; w /= w.x + w.y + w.z; p *= s; px *= s; py *= s;
    vec4 a = textureGrad(uGrain, p.zy + .37, px.zy, py.zy), b = textureGrad(uGrain, p.xz, px.xz, py.xz), c = textureGrad(uGrain, p.xy + .71, px.xy, py.xy);
    lean += k * (vec3(0., a.g - .5, a.r - .5) * w.x + vec3(b.r - .5, 0., b.g - .5) * w.y + vec3(c.r - .5, c.g - .5, 0.) * w.z);
    return a.ba * w.x + b.ba * w.y + c.ba * w.z;
  }
`;

let skin: THREE.DataTexture | null = null;
/** The crust on the lava: red is how far a point is from the nearest crack, green the light on its ropes, blue a slow swell. */
export function crust(): THREE.DataTexture {
  if (skin) return skin;
  const n = 256,
    wx = octaves(4, 3, 501, 0.5, n),
    wy = octaves(4, 3, 503, 0.5, n),
    rag = octaves(20, 3, 509, 0.6, n),
    slow = octaves(3, 3, 521, 0.5, n),
    plate = cells(6, 5, 61),
    high = new Float32Array(n * n),
    data = new Uint8Array(n * n * 4);
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o++) {
      const u = x / n,
        v = y / n,
        c = plate(u + (wx(u, v) - 0.5) * 0.16 + (rag(u, v) - 0.5) * 0.035, v + (wy(u, v) - 0.5) * 0.16 + (rag(v, u) - 0.5) * 0.035),
        a = hash2(c.id, 5) * 6.28,
        // ropes lie across the way a plate was pushed, bowed out in the middle
        along = c.dx * Math.cos(a) + c.dy * Math.sin(a),
        across = c.dy * Math.cos(a) - c.dx * Math.sin(a);
      high[o] = 0.5 * Math.sin((along + across * across * 0.9 + (wx(v, u) - 0.5) * 0.9) * 26) * smooth(0.03, 0.2, c.edge) + rag(u, v) * 1.1 + smooth(0, 0.12, c.edge) * 0.8;
      data[o * 4] = clamp(c.edge, 0, 1) * 255;
      data[o * 4 + 2] = slow(u, v) * 255;
      data[o * 4 + 3] = 255;
    }
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o++) data[o * 4 + 1] = clamp(0.5 + (high[y * n + ((x + 1) % n)] - high[((y + 1) % n) * n + x]) * 0.7, 0, 1) * 255;
  return (skin = tile(data, n));
}

let dots: THREE.DataTexture | null = null;
/** 256 x 256 chance values, which a shader blends into smooth noise. */
export function speck(): THREE.DataTexture {
  if (dots) return dots;
  const n = 256,
    data = new Uint8Array(n * n),
    rng = seeded(701);
  for (let i = 0; i < data.length; i++) data[i] = rng() * 256;
  dots = new THREE.DataTexture(data, n, n, THREE.RedFormat);
  dots.wrapS = dots.wrapT = THREE.RepeatWrapping;
  dots.magFilter = dots.minFilter = THREE.LinearFilter;
  dots.needsUpdate = true;
  return dots;
}

let wash: THREE.DataTexture | null = null;
/** Water: red is threads of it falling, long up and down; green the web of foam that lies on it; blue and alpha which way its ripples lean. */
export function swash(): THREE.DataTexture {
  if (wash) return wash;
  const n = 256,
    broad = octaves(3, 3, 601, 0.6, n),
    fine = octaves(6, 3, 607, 0.6, n),
    wx = octaves(4, 3, 611, 0.5, n),
    wy = octaves(4, 3, 613, 0.5, n),
    chop = octaves(6, 4, 617, 0.5, n),
    [web, small] = [cells(7, 7, 67), cells(15, 15, 71)],
    data = new Uint8Array(n * n * 4),
    ridge = (x: number, y: number) => 1 - Math.abs(chop(((x + n) % n) / n, ((y + n) % n) / n) * 2 - 1);
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o += 4) {
      const u = x / n,
        v = y / n,
        bx = (wx(u, v) - 0.5) * 0.2,
        by = (wy(u, v) - 0.5) * 0.2,
        lane = broad(((x * 5) % n) / n, v) * 0.6 + fine(((x * 9) % n) / n, ((y * 2) % n) / n) * 0.4,
        foam = Math.max(smooth(0.2, 0.02, web(u + bx, v + by).edge), smooth(0.24, 0.02, small(u + bx * 1.4, v + by * 1.4).edge) * 0.6) * (0.45 + 0.75 * broad(v, u));
      data[o] = clamp((lane - 0.5) * 1.7 + 0.5, 0, 1) * 255;
      data[o + 1] = clamp(foam, 0, 1) * 255;
      data[o + 2] = clamp(0.5 + (ridge(x - 1, y) - ridge(x + 1, y)) * 2.2, 0, 1) * 255;
      data[o + 3] = clamp(0.5 + (ridge(x, y - 1) - ridge(x, y + 1)) * 2.2, 0, 1) * 255;
    }
  wash = tile(data, n);
  wash.anisotropy = 4; // it is mostly seen from low down
  return wash;
}
