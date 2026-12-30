/* SKYHENGE GUARDIANS / statues.ts
   What was carved in the desert, and what died there: the hawk-headed guardians that sit along the way, the parts of the first racer's
   ship, and the bones of something very large. All of it from ruins.ts's shapes, and drawn by fabric.ts. */
import * as THREE from 'three';
import { TAU, lerp, seeded, smooth } from './config';
import { ALONG } from './fabric';
import { GOLD, STONES, V, hewn, limb, turned } from './ruins';
import { inscribe } from './runes';
import { GeoBatch, M } from './world';
import type { Random } from './types';

/** How thick a feather is along its length: narrow where it starts, widest past the middle, and to a point. */
export const vane = (w: number, thin: number) => (t: number) => [w * (0.3 + 0.7 * smooth(0, 0.35, t)) * Math.sqrt(Math.max(0.002, 1 - t ** 5)), thin * (1 - 0.6 * t)] as const;
/** A feather of stone, with a shaft of gold let into it if it is `gilt`. `up` is which way its flat looks. */
export function feather(b: GeoBatch, pts: readonly THREE.Vector3[], w: number, thin: number, up: THREE.Vector3, at: THREE.Matrix4, colour: number, gilt = false, rows = 8, sides = 8) {
  limb(b, pts, vane(w, thin), sides, colour, { at, up, rows, crisp: 24 });
  if (gilt) limb(b, pts.map(p => p.clone().addScaledVector(up, thin * 0.62)), t => [w * 0.13 * (1 - t * 0.8), thin * 0.55], 5, 0xffffff, { at, up, rows: 6, code: 1 });
}
/** The head of a hawk, looking along +z, about 7 across. `at` puts the middle of it in place. */
export function hawk(b: GeoBatch, at: THREE.Matrix4, tone: number, crest = true) {
  const put = (pts: THREE.Vector3[], size: (t: number) => readonly [number, number], colour: number, opt = {}) => limb(b, pts, size, 14, colour, { at, ...opt }),
    egg = (w: number, h: number, a = 0.35, z = 2.45) => (t: number) => [w * Math.sin(a + t * z) ** 0.7, h * Math.sin(a + t * z) ** 0.7] as const;
  // skull, brow and cheeks
  put([V(0, 0.4, -4.6), V(0, 1.2, -1.6), V(0, 0.9, 1.4), V(0, 0.1, 3.6)], egg(3.35, 3.2), tone, { rows: 14 });
  for (const k of [-1, 1]) {
    limb(b, [V(k * 1.2, 2, 3.1), V(k * 2.7, 2.2, 1.7), V(k * 3.3, 1.7, -0.6), V(k * 3.1, 1.1, -2.4)], t => [0.62 - 0.3 * t, 0.62 * Math.sin(0.5 + t * 2.4)], 7, tone, { at, rows: 9 });
    b.add(new THREE.SphereGeometry(0.82, 14, 10), at.clone().multiply(M(k * 2.52, 1.02, 1.5)), 0x20120a, { jitter: 0 });
    b.add(new THREE.TorusGeometry(0.92, 0.2, 7, 20), at.clone().multiply(M(k * 2.72, 1.02, 1.6, 0, k * 1.05)), 0xffffff, GOLD);
    // the mark under a falcon's eye
    limb(b, [V(k * 2.85, 0.2, 1.7), V(k * 3.0, -1.2, 1.5), V(k * 2.6, -2.5, 1.0)], t => [0.34 * (1 - t * 0.8), 0.24], 5, 0xffffff, { at, rows: 5, code: 1 });
    limb(b, [V(k * 3.0, 0.9, 0.7), V(k * 3.32, 0.4, -0.8), V(k * 3.0, -0.5, -2)], t => [0.22, 0.3 * (1 - t * 0.7)], 5, 0xffffff, { at, rows: 5, code: 1 });
  }
  // the beak: a ridge that hooks down over a short lower half
  limb(b, [V(0, 0.9, 2.7), V(0, 0.9, 4.3), V(0, 0.1, 5.9), V(0, -1.7, 6.5)], t => [1.35 * (1 - t) ** 0.8 + 0.06, 1.15 * (1 - t) ** 0.7 + 0.08], 10, 0xffffff, { at, rows: 12, code: 1 });
  limb(b, [V(0, -0.8, 2.6), V(0, -0.9, 4), V(0, -1.05, 5.1)], t => [1.0 * (1 - t) ** 0.8 + 0.05, 0.5 * (1 - t) + 0.05], 8, 0xffffff, { at, rows: 7, code: 1 });
  if (!crest) return;
  // feathers laid back over the crown and down the nape
  for (let row = 0; row < 3; row++)
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.42 + (row % 2 ? 0.2 : 0),
        z = 0.4 - row * 1.7,
        r = 3.25,
        up = V(Math.sin(a), Math.cos(a), 0);
      feather(b, [V(Math.sin(a) * r, 1.1 + Math.cos(a) * r * 0.92, z), V(Math.sin(a) * (r + 0.35), 1.2 + Math.cos(a) * r, z - 1.6), V(Math.sin(a) * (r + 0.1), 0.5 + Math.cos(a) * r, z - 3.6)], 0.86, 0.26, up, at, STONES[(row + i + 6) % 4], i === 0);
    }
}
/** A wing that stands out from a shoulder at `root`, its wrist at `wrist`, fanned from `from` to `to` (0 straight up, half a turn straight down).
    `k` is the side, and `lost` how much of it is gone. */
function fan(b: GeoBatch, at: THREE.Matrix4, k: number, root: THREE.Vector3, wrist: THREE.Vector3, from: number, to: number, long: number, lost: number, q: Random) {
  const up = V(0, 0, 1);
  limb(b, [root, root.clone().lerp(wrist, 0.5).add(V(0, -0.6, 0)), wrist], t => [1.7 - 0.5 * t, 1.3 - 0.3 * t], 10, STONES[2], { at, up, rows: 8 });
  for (const [row, n, l, w, z] of [[0, 9, 1, 1.75, 0], [1, 8, 0.66, 1.5, 0.75], [2, 7, 0.38, 1.25, 1.4]] as const)
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1),
        a = lerp(from, to, u),
        o = root.clone().lerp(wrist, 1 - Math.max(0, u - 0.35) * 1.3),
        far = long * l * (1 - 0.36 * u) * (q() < lost ? 0.25 + q() * 0.3 : 1),
        dir = V(k * Math.sin(a), Math.cos(a), 0),
        p = (t: number) => o.clone().addScaledVector(dir, far * t).add(V(k * 0.9 * t * t * (1 - u), -1.6 * t * t * (1 - u), z - 0.9 * t * t));
      feather(b, [p(0), p(0.5), p(1)], w * (long / 17), 0.42, up, at, STONES[(i + row) % 4], row === 0 && i % 2 === 0);
    }
}
const SKIN = 0xcdb083;
/** A guardian's head, as it sits on its neck. */
export function mask(b: GeoBatch, h: THREE.Matrix4) {
  const skin = SKIN;
  hawk(b, h, skin, false);
  // the cloth on it, in folds that come down over the shoulders, and the sun it carries
  for (const k of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const a = 0.1 + i * 0.3;
      limb(b, [V(k * Math.sin(a) * 3.1, 1 + Math.cos(a) * 3.4, 0.9), V(k * Math.sin(a) * 3.7, 0.9 + Math.cos(a) * 3.8, -2), V(k * (1.4 + i * 0.62), -3.4, -3.8 + i * 0.42), V(k * (1.2 + i * 0.55), -8.6 - (i > 3 ? 1.2 : 0), -2.6 + i * 0.75)], () => [0.62, 0.34], 6, i % 2 ? 0xffffff : 0xb99a68, { at: h, rows: 12, code: i % 2 ? 1 : 0 });
    }
  b.add(turned([[0.3, -0.45], [2.4, -0.45], [2.75, -0.1], [2.75, 0.1], [2.4, 0.45], [0.3, 0.45]], 28).rotateX(TAU / 4), h.clone().multiply(M(0, 6.7, -1.2)), 0xffffff, GOLD);
  for (const k of [-1, 1]) limb(b, [V(k * 0.9, 3.9, -0.8), V(k * 3, 4.9, -1.1), V(k * 3.6, 7.4, -1.2), V(k * 2.7, 9.8, -1.2)], t => [0.55 * (1 - t * 0.8), 0.6 * (1 - t * 0.8)], 8, skin, { at: h, rows: 10 });
}
/** A guardian cut from the rock, sitting on its throne with its hands on its knees and its wings half open. It looks along +z, and is about 45
    high. One that is `broken` has lost its head (`mask`), and part of a wing. */
export function giant(b: GeoBatch, at: THREE.Matrix4, seed: number, broken = false) {
  const q = seeded(seed),
    tone = () => STONES[(q() * 4) | 0],
    skin = SKIN,
    put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number = tone(), o: object = { jitter: 0.04 }) => b.add(g, at.clone().multiply(m), c, o),
    flesh = (pts: THREE.Vector3[], size: (t: number) => readonly [number, number], opt = {}) => limb(b, pts, size, 14, skin, { at, jitter: 0.02, ...opt }),
    along = (keys: readonly (readonly [number, number])[]) => (t: number) => {
      const f = t * (keys.length - 1),
        i = Math.min(keys.length - 2, f | 0),
        u = smooth(0, 1, f - i);
      return [lerp(keys[i][0], keys[i + 1][0], u), lerp(keys[i][1], keys[i + 1][1], u)] as const;
    };
  // the throne: a step, a seat of three courses, a back with a gold lip
  put(hewn(24, 3.6, 29, 0.35, seed), M(0, 0, 1.4));
  put(hewn(21, 1.6, 25, 0.25, seed + 1), M(0, 2.4, 0.4));
  for (let i = 0; i < 3; i++) for (const k of [-1, 1]) put(hewn(9.1, 2.95, 14.4, 0.24, seed + i * 5 + k), M(k * 4.6, 4.7 + i * 2.98, -4 + (i % 2) * 0.12));
  for (let i = 0; i < 4; i++) put(hewn(17.6 - i * 0.5, 3.9, 3.8, 0.28, seed + 40 + i), M(0, 14.9 + i * 3.92, -11.2));
  put(hewn(17, 0.9, 4.5, 0.2, seed + 60), M(0, 29.9, -11.2), 0xffffff, GOLD);
  for (const k of [-1, 1]) {
    // a panel in each side of the seat, for a word
    put(hewn(0.5, 7, 10.6, 0.15, seed + 70 + k), M(k * 9.3, 7.7, -4));
    // legs, feet with their toes, and hands that lie on the knees
    flesh([V(k * 3.5, 14.2, -6), V(k * 4.1, 14.6, 1), V(k * 4.35, 14, 8)], along([[2.9, 2.6], [2.75, 2.5], [2.3, 2.3]]), { rows: 9 });
    flesh([V(k * 4.35, 14.9, 7.4), V(k * 4.4, 11.4, 9.3), V(k * 4.4, 7.4, 8.8), V(k * 4.4, 3.6, 8)], along([[2.1, 1.9], [2.25, 2.2], [1.95, 2.1], [1.3, 1.5]]), { rows: 11, up: V(0, 0, 1) });
    flesh([V(k * 4.4, 4.2, 6.6), V(k * 4.45, 4.2, 9.6), V(k * 4.6, 3.8, 13)], along([[1.35, 1.3], [1.7, 1.25], [1.9, 0.62]]), { rows: 7 });
    for (let i = 0; i < 4; i++) flesh([V(k * 4.6 + (i - 1.5) * 0.92, 3.8, 12.4), V(k * 4.6 + (i - 1.5) * 0.98, 3.75, 14.6)], () => [0.42, 0.42], { rows: 2 });
    put(turned([[1.7, -0.5], [2.1, -0.45], [2.1, 0.45], [1.7, 0.5]], 16), M(k * 4.4, 5.2, 8.35), 0xffffff, GOLD);
    if (broken && k > 0) {
      flesh([V(k * 7.6, 28.2, -5), V(k * 9, 24.4, -4.6), V(k * 9, 22.4, -4)], along([[2.3, 2.3], [2, 2], [1.3, 1.4]]), { rows: 6, up: V(0, 0, 1) });
    } else {
      flesh([V(k * 7.6, 28.2, -5), V(k * 9.1, 23.8, -4.6), V(k * 8.8, 18.8, -2.4)], along([[2.4, 2.4], [2.15, 2.2], [1.7, 1.75]]), { rows: 9, up: V(0, 0, 1) });
      flesh([V(k * 8.8, 18.9, -3.2), V(k * 7.2, 18, 1.8), V(k * 5, 17.1, 6.6)], along([[1.7, 1.75], [1.6, 1.6], [1.1, 1.05]]), { rows: 8 });
      flesh([V(k * 5, 17.1, 6), V(k * 4.6, 16.9, 8), V(k * 4.4, 16.5, 9.4)], along([[1.05, 0.95], [1.65, 0.7], [1.6, 0.6]]), { rows: 5 });
      for (let i = 0; i < 4; i++) flesh([V(k * 4.4 + (i - 1.5) * 0.84, 16.55, 9), V(k * 4.4 + (i - 1.5) * 0.9, 16.2, 10.8), V(k * 4.4 + (i - 1.5) * 0.9, 14.9, 11.4)], () => [0.36, 0.38], { rows: 4 });
      put(turned([[1.2, -0.7], [1.6, -0.6], [1.6, 0.6], [1.2, 0.7]], 14), M(k * 5.7, 17.35, 5.2, 1.4, k * -0.42), 0xffffff, GOLD);
      put(turned([[2, -0.5], [2.5, -0.45], [2.5, 0.45], [2, 0.5]], 16), M(k * 9, 24.4, -4.7, 0.06, 0, k * 0.1), 0xffffff, GOLD);
    }
  }
  // the kilt, pleated, with its gold front
  flesh([V(-6, 14.9, -3), V(0, 16, -2.6), V(6, 14.9, -3)], () => [4.6, 2.2], { rows: 6, up: V(0, 0, 1) });
  for (let i = -3; i <= 3; i++) flesh([V(i * 0.72, 16.4, 3.4), V(i * 0.8, 14.6, 8.4), V(i * 0.86, 5.4, 9.2)], () => [0.44, 0.34], { rows: 6, up: V(0, 0, 1) });
  for (const y of [13.4, 9.6, 5.9]) put(hewn(6.6, 0.75, 0.9, 0.1, y), M(0, y, 9.15), 0xffffff, GOLD);
  // belly, chest and shoulders
  flesh([V(0, 13.6, -6), V(0, 18.4, -5.8), V(0, 23.4, -5.4), V(0, 27.6, -5.6), V(0, 30.6, -5.8)], along([[5, 3.7], [4.2, 3.2], [5.7, 3.9], [6.1, 3.6], [2.6, 2.4]]), { rows: 16, up: V(0, 0, 1) });
  for (const k of [-1, 1]) {
    flesh([V(k * 0.7, 25.4, -2.6), V(k * 3, 25.8, -2.3), V(k * 5.2, 26.4, -3.6)], t => [2.1 * Math.sin(0.5 + t * 2), 1.2 * Math.sin(0.6 + t * 2)], { rows: 7, up: V(0, 1, 0) });
    flesh([V(k * 2, 29.4, -5.6), V(k * 5.8, 29.2, -5.5), V(k * 8.7, 27.6, -5.1)], along([[2, 1.9], [2.6, 2.4], [2.1, 2]]), { rows: 7, up: V(0, 0, 1) });
  }
  put(turned([[4.4, -0.7], [5.1, -0.6], [5.1, 0.6], [4.4, 0.7]], 22), M(0, 17.4, -5.8, 0, 0, 0, 1, 1, 0.78), 0xffffff, GOLD);
  for (let i = 0; i < 4; i++) {
    const [r, y] = [[7.7, 28], [6.5, 29.1], [5.3, 30.1], [4.1, 31]][i];
    put(turned([[r - 1.5, 0.75], [r, -0.35], [r + 0.1, 0.05], [r - 1.3, 1.15]], 30), M(0, y - 0.2, -5.4, 0.16, 0, 0, 1, 1, 0.66), i % 2 ? skin : 0xffffff, i % 2 ? {} : GOLD);
  }
  // wings
  for (const k of [-1, 1]) fan(b, at, k, V(k * 5, 26.4, -8.6), V(k * 12, 32.4, -10.2), 0.3, 2.35, 19, broken && k < 0 ? 0.75 : 0.05, q);
  flesh([V(0, 30, -5.6), V(0, 33.4, -5.2), V(0, broken ? 34.4 : 36, -5)], along([[2.9, 2.7], [2.5, 2.4], [broken ? 1.6 : 2.6, broken ? 1.8 : 2.4]]), { rows: 6, up: V(0, 0, 1) });
  if (!broken) mask(b, at.clone().multiply(M(0, 37.4, -4.4)));
}

/** What is cut in gold on the throne of one that sits at `at`, which is no part of the model they share: a word on each side of its seat, or one across its
    back, for those that sit so deep in the sand that their seats are gone. */
export function titled(b: GeoBatch, at: THREE.Matrix4, words: string | readonly [string, string]) {
  if (typeof words === 'string') return inscribe(b, words, at.clone().multiply(M(0, 22.6, -13.12, 0, Math.PI)), { size: 1.9, room: 15.6, deep: 0.3, extra: GOLD });
  for (const k of [-1, 1]) inscribe(b, words[k > 0 ? 1 : 0], at.clone().multiply(M(k * 9.57, 7.7, -4, 0, (k * TAU) / 4)), { size: 1.7, room: 9.8, deep: 0.27, extra: GOLD });
  return b;
}

/* ---------- bones ---------- */
const IVORY = 0xf0e6cf;
/** One bone of a back: a spool, with a fin on top of it, a wing to each side and two short horns below. It lies along z, `l` long. */
export function vertebra(b: GeoBatch, at: THREE.Matrix4, l: number, r: number, fin: number, q: Random) {
  limb(b, [V(0, 0, -l / 2), V(0, 0, 0), V(0, 0, l / 2)], t => [r * (0.72 + 0.42 * Math.abs(t * 2 - 1) ** 2.2), r * (0.72 + 0.42 * Math.abs(t * 2 - 1) ** 2.2)], 10, IVORY, { at, rows: 7 });
  const tilt = 0.35 + q() * 0.12;
  if (fin) limb(b, [V(0, r * 0.4, 0), V(0, r + fin * 0.5, l * tilt * 0.5), V(0, r + fin, l * tilt)], t => [(0.24 * r + 0.14 * r * (1 - t)) * (1 - t ** 7 * 0.7), l * (0.34 - 0.12 * t) * (1 - t ** 7 * 0.6)], 9, IVORY, { at, rows: 5, up: V(0, 0, 1), code: ALONG.y });
  for (const k of [-1, 1]) {
    limb(b, [V(k * r * 0.4, r * 0.2, 0), V(k * r * 1.4, r * 0.55, l * 0.08), V(k * r * 2.2, r * 0.2, l * 0.2)], t => [l * (0.2 - 0.09 * t) * (1 - t ** 6 * 0.7), r * (0.34 - 0.2 * t) * (1 - t ** 6 * 0.7)], 9, IVORY, { at, rows: 5, code: ALONG.x });
    limb(b, [V(k * r * 0.5, r * 0.7, l * 0.2), V(k * r * 0.6, r * 1.05, l * 0.62)], t => [r * (0.3 - 0.1 * t), r * (0.3 - 0.12 * t)], 6, IVORY, { at, rows: 3 });
  }
}
/** A pair of ribs, from the back down into the sand: `half` apart at the foot and `tall` high. `snapped` says where the right one ends. */
export function ribs(b: GeoBatch, at: THREE.Matrix4, half: number, tall: number, snapped: number, q: Random) {
  for (const k of [-1, 1]) {
    const end = k > 0 ? snapped : 0,
      p = (t: number) => V(k * half * Math.cos(t * 1.54) ** 0.5 * (t < 0.2 ? 0.9 + t * 0.5 : 1 - 0.7 * smooth(0.8, 1, t)), tall * Math.sin(t * 1.5) - 2.6, t * 5),
      pts = Array.from({ length: 8 }, (_, i) => p(lerp(1, end, i / 7))),
      wear = 0.9 + q() * 0.2;
    // flat like a rib, thickest at the back, with a head where it met the spine
    limb(b, pts, t => [(1.25 + 0.35 * Math.sin(t * 2.6)) * wear * (end ? 1 - 0.25 * t : 1), (0.62 + 0.3 * (1 - t)) * wear], 10, IVORY, { at, rows: end ? 12 : 20, up: V(k, 0.4, 0), code: ALONG.y });
    limb(b, [p(1).add(V(0, 0.4, 0)), p(0.94)], t => [1.7 - 0.5 * t, 1.5 - 0.5 * t], 8, IVORY, { at, rows: 3 });
    if (!end) continue;
    const e = p(end);
    for (let i = 0; i < 4; i++) limb(b, [e.clone().add(V((q() - 0.5) * 1.2, 0.3, (q() - 0.5) * 1.6)), e.clone().add(V((q() - 0.5) * 1.6, -0.9 - q() * 1.5, (q() - 0.5) * 2))], t => [0.42 * (1 - t) + 0.03, 0.34 * (1 - t) + 0.03], 5, 0xf0e2c2, { at, rows: 2, code: ALONG.y });
  }
}
/** The skull it had: open where its eyes and its nose were, with a jaw that lies by it. It looks along +z, and is about 30 long. */
export function skull(b: GeoBatch, at: THREE.Matrix4, seed: number) {
  const q = seeded(seed),
    put = (pts: THREE.Vector3[], size: (t: number) => readonly [number, number], opt = {}, colour = IVORY) => limb(b, pts, size, 10, colour, { at, jitter: 0.03, ...opt }),
    taper = (a: number, c: number, d = a, e = c) => (t: number) => [lerp(a, c, t), lerp(d, e, t)] as const;
  // where its brain was, and the bone of its nose
  put([V(0, 4.6, -11), V(0, 6.4, -7.5), V(0, 7.6, -3), V(0, 7.6, 1)], t => [4.4 * Math.sin(0.5 + t * 1.9), 3.5 * Math.sin(0.55 + t * 1.75)], { rows: 12 });
  put([V(0, 8.6, -2), V(0, 7.9, 4), V(0, 5.9, 10), V(0, 4.4, 14.4)], taper(3.1, 1.1, 1.5, 0.7), { rows: 12 });
  put([V(0, 2.2, 1), V(0, 1.9, 8), V(0, 1.7, 15)], taper(3.4, 1.8, 0.7, 0.5), { rows: 6 }, 0x9a7b55);
  for (const k of [-1, 1]) {
    // upper jaw, brow, cheek, and the bar behind the eye
    put([V(k * 4.4, 3.6, -1.4), V(k * 4, 3.4, 4), V(k * 3, 3, 10), V(k * 1.7, 2.8, 15.4), V(k * 0.5, 2.7, 17.4)], t => [(1.5 - 0.5 * t) * (1 - t ** 9 * 0.75), (1.8 - 0.7 * t) * (1 - t ** 9 * 0.75)], { rows: 20 });
    put([V(k * 2, 9.4, -5.5), V(k * 4.8, 9.9, -2.4), V(k * 5.4, 9, 1.2), V(k * 4, 7.4, 4.6), V(k * 2.6, 6.6, 6.6)], t => [1.2 * Math.sin(0.55 + t * 2.2), 1.05 * Math.sin(0.6 + t * 2.1)], { rows: 14 });
    put([V(k * 4.4, 3.4, 2.6), V(k * 6.5, 3.6, -0.8), V(k * 6.5, 3.9, -5), V(k * 4.6, 4.2, -9.4)], t => [0.95 + 0.3 * Math.sin(t * 3), 1.2 - 0.3 * Math.sin(t * 3)], { rows: 12 });
    put([V(k * 5, 9, -2.8), V(k * 6.4, 6.4, -3.2), V(k * 6.4, 4.2, -3)], t => [0.85, 0.75 + 0.2 * t], { rows: 6, up: V(0, 0, 1), code: ALONG.y });
    put([V(k * 3.2, 6.2, 5.6), V(k * 3.6, 4.6, 5.4), V(k * 3.8, 3.4, 5)], () => [1.1, 0.7], { rows: 5, up: V(0, 0, 1), code: ALONG.y });
    put([V(k * 1, 5, 13), V(k * 1.7, 3.8, 14.8), V(k * 1.2, 2.9, 16.6)], () => [0.6, 0.7], { rows: 6 });
    // horns that sweep back, ringed where they grew
    put([V(k * 3.4, 9.4, -5), V(k * 6.4, 13, -8), V(k * 9, 14.6, -13.6), V(k * 9.6, 13, -19.6), V(k * 8.4, 10.4, -23.6)], t => {
      const r = 1.65 * (1 - t) ** 0.75 * (1 + 0.09 * Math.sin(t * 60)) + 0.06;
      return [r, r];
    }, { rows: 34 }, 0xc3a67a);
    put([V(k * 3.2, 7, -8.6), V(k * 5.8, 8, -12), V(k * 6.8, 7, -15.6)], taper(1.1, 0.08), { rows: 8 }, 0xc3a67a);
    const tooth = (o: THREE.Matrix4, x: number, y: number, z: number, l: number, down: number) => limb(b, [V(x, y, z), V(x + k * 0.25, y - down * l * 0.6, z + 0.2), V(x + k * 0.1, y - down * l, z - 0.5)], t => [0.52 * (1 - t) + 0.04, 0.62 * (1 - t) + 0.04], 7, 0xf3e8cc, { at: o, rows: 5, code: ALONG.y });
    for (let i = 0; i < 9; i++) {
      if (q() < 0.18) continue;
      const u = i / 8,
        z = lerp(1.6, 16.2, u);
      tooth(at, k * (4.3 - 3 * u ** 1.5), 2.3, z, i === 7 ? 4 : 1.8 + 1.3 * Math.sin(u * 5) ** 2, 1);
    }
    // the lower jaw came off and lies half under
    const jaw = at.clone().multiply(M(6.5, -2.4, 3.5, 0.03, 0.5, -0.2));
    limb(b, [V(k * 5.4, 3.6, -9.5), V(k * 5.4, 0.6, -8), V(k * 4.6, 0, 0), V(k * 2.8, 0.2, 9), V(k * 0.5, 0.9, 15)], t => [0.85, 1.5 - 0.5 * t], 9, IVORY, { at: jaw, rows: 16 });
    for (let i = 0; i < 8; i++) if (q() > 0.2) tooth(jaw, k * (4.4 - 0.42 * i), 1, 0.4 + i * 1.8, 1.7 + q() * 1.1, -1);
  }
}

/* ---------- the first racer's ship ---------- */
/** Its shell of hewn stone, a vault along z that is open at both ends, with feathers of stone laid over it, ribs of gold inside and out,
    wings that lie spread on the sand, its head ahead of it and its tail standing up. `r` is how wide it is inside, `at` where it lies and
    `tail` where the tail stands in that, with room for a mirror in the ring on top. `floor` is the height of the sand in its own axes. */
export function racer(b: GeoBatch, at: THREE.Matrix4, half: number, r: (z: number) => number, rings: number, tail: THREE.Matrix4, head: THREE.Matrix4, floor: (x: number, z: number) => number) {
  const q = seeded(71),
    n = 14,
    step = (half * 2) / rings,
    wide = Math.PI + 0.3,
    put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number, o: object = { jitter: 0.04 }) => b.add(g, at.clone().multiply(m), c, o),
    tone = () => STONES[(q() * 4) | 0];
  for (let i = 0; i < rings; i++) {
    const z = -half + (i + 0.5) * step,
      R = r(z) + 1.4,
      end = i === 0 || i === rings - 1;
    for (let j = 0; j < n; j++) {
      const t = -0.15 + ((j + 0.5) / n) * wide;
      // what has fallen in: more of it toward the ends, where it broke
      if (q() < (end ? 0.36 : 0.07) && j > 1 && j < n - 2) continue;
      put(hewn(2.6, (wide / n) * (R + 1.2), step - 0.25, 0.22, i * 31 + j), M(Math.cos(t) * R, Math.sin(t) * R, z, 0, 0, t), tone());
      for (const [d, f] of [[0, 0], [0.5, 0.5]] as const) {
        const a = t + (f * wide) / n,
          o = R + 1.25,
          up = V(Math.cos(a), Math.sin(a), 0),
          p = (dz: number, lift: number) => V(Math.cos(a) * (o + lift), Math.sin(a) * (o + lift), z + (d - 0.75) * step + dz);
        feather(b, [p(0, 0.05), p(step * 0.55, 0.75), p(step * 1.15, 0.95)], (wide / n) * R * 0.56, 0.34, up, at, tone(), (i + j) % 5 === 0 && d === 0, 4, 6);
      }
    }
    if (i % 2) continue;
    const arc = (k: number) => Array.from({ length: 13 }, (_, j) => V(Math.cos(-0.1 + (j / 12) * (Math.PI + 0.2)) * k, Math.sin(-0.1 + (j / 12) * (Math.PI + 0.2)) * k, z));
    limb(b, arc(R + 2.5), () => [0.95, 1.05], 8, 0xffffff, { at, rows: 26, up: V(0, 0, 1), code: 1, crisp: 30 });
    limb(b, arc(R + 3.5), () => [0.4, 0.5], 6, STONES[3], { at, rows: 26, up: V(0, 0, 1), crisp: 30 });
  }
  // the crest along its back, two of its blades gone
  for (let i = 0; i < rings; i++) {
    if (i === 4 || i === 9) continue;
    const z = -half + (i + 0.5) * step,
      y = r(z) + 2.8;
    feather(b, [V(0, y - 1.2, z - step * 0.6), V(0, y + 3.2, z), V(0, y + 5 - 0.1 * i, z + step * 0.95)], 2.6, 0.7, V(1, 0, 0), at, tone(), true);
  }
  // each wing: an arm, and three rows of feathers whose points are in the sand
  for (const k of [-1, 1]) {
    const shoulder = V(k * 12.5, 14.5, -27);
    limb(b, [shoulder, V(k * 25, 13, -23), V(k * 40, 9 + 0.4 * floor(k * 40, -12), -12), V(k * 56, floor(k * 56, 6) + 1.2, 6)], t => [2.9 - 1.9 * t, 2.3 - 1.4 * t], 12, STONES[2], { at, rows: 16 });
    for (const t of [0.12, 0.42]) put(turned([[2.4 - t, -0.6], [3.3 - t * 1.6, -0.5], [3.3 - t * 1.6, 0.5], [2.4 - t, 0.6]], 16).rotateZ(TAU / 4), M(k * lerp(13, 52, t), t < 0.3 ? 13.9 : 11, t < 0.3 ? -25 : -17, 0, k * -0.35, 0), 0xffffff, GOLD);
    for (const [row, long, w, lift] of [[0, 1, 5.4, 0], [1, 0.62, 4.6, 1.5], [2, 0.34, 3.9, 2.7]] as const)
      for (let i = 0; i < 8; i++) {
        const l = (64 - i * 5.8) * long,
          z = -21 + i * 7.6,
          a = 0.34 + i * 0.045,
          root = V(k * 14.5, 11.6 - i * 0.55 + lift, z),
          tip = V(root.x + k * Math.cos(a) * l, 0, z + Math.sin(a) * l),
          low = floor(tip.x, tip.z);
        tip.y = row ? Math.max(low + 1.2 + lift, lerp(root.y, low, long * 0.8)) : low - 0.8;
        const mid = root.clone().lerp(tip, 0.5);
        mid.y = Math.max(mid.y + 2.6 * long, floor(mid.x, mid.z) + 1.4 + lift);
        feather(b, [root, mid, tip], w, 0.62, V(0, 1, 0), at, STONES[(i + row * 2) % 4], row === 0, 9);
      }
  }
  // the head, and the neck it broke from
  const h = at.clone().multiply(head);
  hawk(b, h, STONES[2]);
  limb(b, [V(0, 0, -3), V(0, -0.9, -5.4), V(0, -2.2, -7)], t => [2.9 - 0.5 * t, 2.8 - 0.4 * t], 14, STONES[1], { at: h, rows: 5 });
  for (const t of [-4.6, -6]) b.add(new THREE.TorusGeometry(2.75, 0.26, 7, 24), h.clone().multiply(M(0, -0.9 - (-4.6 - t) * 0.8, t, 0.6)), 0xffffff, GOLD);
  // the tail: a shaft, with vanes that stand out from both edges of it, and the ring that every gate here has had since
  const T = at.clone().multiply(tail),
    shaft = [V(0, -5, -2), V(0, 14, 2), V(0, 32, 6.4), V(0, 49.5, 10.8)],
    on = new THREE.CatmullRomCurve3(shaft, false, 'centripetal');
  limb(b, shaft, t => [1.9 - 0.6 * t, 2.7 - 1.1 * t], 12, STONES[2], { at: T, rows: 18, up: V(1, 0, 0) });
  for (const k of [-1, 1])
    for (let i = 0; i < 9; i++) {
      const p = on.getPoint(0.2 + i * 0.075),
        l = 17 - i * 1.15,
        a = 0.62 - i * 0.02,
        d = V(0, Math.cos(a), k * Math.sin(a));
      feather(b, [p, p.clone().addScaledVector(d, l * 0.5).add(V(0.3 * k, 0, k * 0.9)), p.clone().addScaledVector(d, l)], 2.1, 0.5, V(1, 0, 0), T, STONES[(i + (k > 0 ? 2 : 0)) % 4], i % 3 === 0);
    }
  for (const t of [0.24, 0.5, 0.8, 0.96]) {
    const p = on.getPoint(t);
    b.add(turned([[2.2 - t * 0.7, -0.6], [2.75 - t * 0.8, -0.45], [2.75 - t * 0.8, 0.45], [2.2 - t * 0.7, 0.6]], 16), T.clone().multiply(M(p.x, p.y, p.z, 0.22, 0, 0, 0.9, 1, 1.25)), 0xffffff, GOLD);
  }
  const ring = T.clone().multiply(M(0, 58, 13, 0, TAU / 4));
  b.add(new THREE.TorusGeometry(9, 1.5, 12, 48), ring, STONES[0], { jitter: 0.03 });
  for (const z of [-1.2, 1.2]) b.add(new THREE.TorusGeometry(8.5, 0.42, 8, 48), ring.clone().multiply(M(0, 0, z)), 0xffffff, GOLD);
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * TAU;
    b.add(new THREE.ConeGeometry(0.75, i % 3 ? 2 : 4, 4), ring.clone().multiply(M(Math.cos(t) * (i % 3 ? 11.2 : 12), Math.sin(t) * (i % 3 ? 11.2 : 12), 0, 0, 0, t - TAU / 4)), 0xffffff, GOLD);
  }
}
