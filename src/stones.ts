/* SKYHENGE GUARDIANS / stones.ts
   Shapes of natural rock: broken along joints and ledges, never a drum or a ball with a bit of noise on it. grain.ts paints what is too small
   to be modelled. */
import * as THREE from 'three';
import { TAU, clamp, fbm, hash2, lerp, seeded, smooth } from './config';
import type { GeoBatch } from './world';

/** A pillar of rock from `foot` to `top`, broken into ledges and buttresses. `wide` is its radius at each of a few heights, evenly spread. */
export function stack(b: GeoBatch, x: number, z: number, foot: number, top: number, wide: readonly number[], tones: readonly THREE.Color[], ash: THREE.Color, seed: number) {
  const h = top - foot,
    mean = wide.reduce((a, r) => a + r, 0) / wide.length,
    ribs = Math.round(clamp(6 + mean * 0.35, 6, 10)),
    around = ribs * 3,
    tall = clamp(mean * 0.95, 3.4, 9), // a ledge
    up = Math.max(4, Math.round((h / tall) * 2.4)),
    turn = hash2(seed, 1) * TAU,
    c = new THREE.Color(),
    rib = (j: number) => Math.floor(((j + around) % around) / 3),
    /** Which ledge a height is on in one rib, and how far up it: they don't line up from one rib to the next. */
    ledge = (k: number, y: number) => y / tall + hash2(k, seed + 2),
    rows = Array.from({ length: up + 1 }, (_, i) =>
      Array.from({ length: around }, (_, j) => {
        const t = i / up,
          k = rib(j),
          part = (j % 3) - 1,
          a = turn + ((k + 0.5 + part * 0.36 + (hash2(k, seed + 5) - 0.5) * 0.25) / ribs) * TAU,
          y = t * h,
          l = ledge(k, y),
          f = l - Math.floor(l),
          q = t * (wide.length - 1),
          w = Math.min(wide.length - 2, Math.floor(q)),
          base = lerp(wide[w], wide[w + 1], smooth(0, 1, q - w)),
          // each block stands out by its own amount, and leans back a little toward the ledge on top of it
          out = (hash2(k * 7 + Math.floor(l), seed + 9) - 0.55) * 0.3 - smooth(0.72, 1, f) * 0.1,
          r = base * (1 + out - (part ? 0.045 : 0)) + (fbm(Math.cos(a) * 2 + seed, y * 0.3 + Math.sin(a) * 2) - 0.5) * mean * 0.14,
          low = i === up ? hash2(k, seed + 13) * Math.min(tall * 0.8, h * 0.12) : 0; // the top has not broken off level
        return new THREE.Vector3(x + Math.cos(a) * r, foot + y - low, z + Math.sin(a) * r);
      }),
    ),
    paint = (k: number, y: number, flat: boolean) => c.copy(tones[Math.floor(hash2(k * 7 + Math.floor(ledge(k, y - foot)), seed + 21) * tones.length)]).lerp(ash, flat ? 0.75 : 0);
  for (let i = 0; i < up; i++)
    for (let j = 0; j < around; j++) {
      const n = (j + 1) % around,
        [p, q, r, s] = [rows[i][j], rows[i][n], rows[i + 1][j], rows[i + 1][n]],
        hue = paint(rib(j), (p.y + r.y) / 2, false);
      b.tri(p, r, q, hue);
      b.tri(q, r, s, hue);
    }
  const mid = new THREE.Vector3(x, top - Math.min(tall * 0.3, h * 0.05), z),
    last = rows[up];
  for (let j = 0; j < around; j++) b.tri(last[j], mid, last[(j + 1) % around], paint(rib(j), top, true));
}

/** A broken boulder about 1 across from the middle out: a ball split along `cuts` flat joints, whose edges have weathered round by
    `worn`. `detail` 2 is plenty for a small stone, 4 for one a ship flies past. */
export function boulder(seed: number, cuts: number, detail: number, worn = 0.05) {
  const rng = seeded(seed),
    g = new THREE.IcosahedronGeometry(1, detail),
    p = g.attributes.position,
    v = new THREE.Vector3(),
    // joints spread evenly all round, each cut in to its own depth
    joints = Array.from({ length: cuts }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / cuts,
        a = i * 2.4 + rng() * 1.1,
        r = Math.sqrt(1 - y * y);
      return { n: new THREE.Vector3(Math.cos(a) * r, y + (rng() - 0.5) * 0.3, Math.sin(a) * r).normalize(), far: 0.62 + rng() * 0.3 };
    });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // the nearest joint on the way out wins, blended where two are close
    let sum = Math.exp(-1.08 / worn);
    for (const { n, far } of joints) {
      const k = v.dot(n);
      if (k > 0.05) sum += Math.exp(-far / k / worn);
    }
    const r = -worn * Math.log(sum) + (fbm(v.x * 3 + seed, v.y * 3 + v.z * 2.3) - 0.5) * 0.16;
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  return g;
}
