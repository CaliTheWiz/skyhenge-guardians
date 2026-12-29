/* SKYHENGE GUARDIANS / fumes.ts
   What fire, smoke, sparks and light are torn out of: one small tiling picture that every effect reads, painted once.
     red         flame: lumps within lumps, with sharp bright creases where two tongues meet
     green       threads: a net of thin crooked lines, for lightning, cracks and beams
     blue, alpha which way the side of a billow of smoke leans, so that smoke can be lit
   Reading it costs a phone far less than working noise out for every pixel, and has more in it. */
import * as THREE from "three";
import { clamp } from "./config";
import { cells } from "./grain";
import { octaves } from "./textures";

const N = 256;
/** Cells of noise across the picture. */
const ACROSS = 16;
/** The uniform, the same one for every material: `uniforms: { uFume: FUME }`, with `FUMES` in the shader. */
export const FUME: { value: THREE.Texture | null } = { value: null };
/** `fume(p)` is noise from 0 to 1 with lumps about one unit across, and `thread(p)` is 1 on the lines of the net. Both repeat every 16. */
export const FUMES = /* glsl */ `
  uniform sampler2D uFume;
  float fume(vec2 p){ return texture2D(uFume,p*${(1 / ACROSS).toFixed(5)}).r; }
  float thread(vec2 p){ return texture2D(uFume,p*${(1 / ACROSS).toFixed(5)}).g; }
  vec2 billow(vec2 p){ return texture2D(uFume,p*${(1 / ACROSS).toFixed(5)}).ba*2.-1.; }`;

/** Paints it. Called once, before anything that uses it is drawn. */
export function brew() {
  if (FUME.value) return;
  const soft = octaves(ACROSS, 4, 1301, 0.55, N),
    fold = octaves(ACROSS / 2, 5, 1303, 0.55, N),
    net = octaves(ACROSS / 2, 5, 1307, 0.6, N),
    big = cells(5, 5, 1311),
    small = cells(12, 12, 1313),
    px = new Uint8Array(N * N * 4),
    h = new Float32Array(N * N);
  for (let y = 0, i = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      const u = x / N,
        v = y / N,
        crease = Math.min(1, Math.abs(fold(u, v) * 2 - 1) * 2.1),
        line = 1 - Math.min(1, Math.abs(net(u, v) * 2 - 1) * 5);
      px[i * 4] = clamp(soft(u, v) * 0.55 + crease * 0.45, 0, 1) * 255;
      px[i * 4 + 1] = line * line * 255;
      const a = big(u, v),
        A = a.dx * a.dx + a.dy * a.dy,
        b = small(u, v);
      h[i] =
        Math.sqrt(Math.max(0, 1 - A * 1.5)) * 0.8 +
        Math.sqrt(Math.max(0, 1 - (b.dx * b.dx + b.dy * b.dy) * 1.5)) * 0.3 +
        soft(v, u) * 0.12;
    }
  for (let y = 0, i = 0; y < N; y++)
    for (let x = 0; x < N; x++, i++) {
      px[i * 4 + 2] =
        clamp(
          0.5 - (h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)]) * 4,
          0,
          1,
        ) * 255;
      px[i * 4 + 3] =
        clamp(
          0.5 - (h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]) * 4,
          0,
          1,
        ) * 255;
    }
  const t = (FUME.value = new THREE.DataTexture(px, N, N));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
}
