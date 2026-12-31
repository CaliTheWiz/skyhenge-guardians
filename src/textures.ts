/* SKYHENGE GUARDIANS / textures.ts
   Procedural PBR maps painted on offscreen canvases, and every custom GLSL material in the game. */
import * as THREE from 'three';
import { BANKS, GL_OPEN, GL_PLANET, OPEN, PLANET } from './planet';
import { CFG, HEAT_AT, MELT, PALETTE, clamp, hash2, seeded, smooth } from './config';
import { GL_GRAIN, grain } from './grain';
import type { Uniforms, SurfaceKind, SurfaceSpec } from './types';

/* ---------- uniforms shared by every shader ---------- */
export const TIME = { value: 0 }; // simulation clock: freezes with the game
export const ECL = { value: 0 }; // 0 golden hour, 1 eclipse
export const DEEP = { value: 0 }; // 0 above the clouds, 1 in the canyon
/** The gap a ship has torn in the clouds: a line from x, z to x, z, and how far from it the edge is. */
export const CLOUD_CUT = { line: { value: new THREE.Vector4() }, r: { value: -9 } };
export const HEAT = { value: 0 }; // how hot the air is at the lens: 0 just under the clouds, 1 over the lava
export const GUST = { value: 0 }; // how hard the desert wind blows just now, 0 to 1
export const RISE = { value: 0 }; // metres the canyon's ash and embers have climbed so far
export const SUN = new THREE.Vector3(-0.52, 0.27, -0.81).normalize();

/* =====================================================================
   PROCEDURAL SURFACES
   Each 256 px canvas packs height in red and roughness in green, so one
   upload serves both bumpMap (reads .r) and roughnessMap (reads .g).
   ===================================================================== */
const SIZE = 256;

/** Adds one octave of tileable gradient (Perlin) noise to a grid that covers the tile, SIZE by SIZE. */
function perlin(grid: Float64Array, period: number, seed: number, gain: number, SIZE: number) {
  const r = seeded(seed),
    n = period * period,
    gx = new Float32Array(n),
    gy = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }
  // what goes by the column is the same in every row, and by the row in every column
  const low = new Uint16Array(SIZE),
    high = new Uint16Array(SIZE),
    part = new Float64Array(SIZE),
    ease = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    const x = (i / SIZE) * period,
      f = x - Math.floor(x);
    low[i] = Math.floor(x);
    high[i] = low[i] + 1 === period ? 0 : low[i] + 1;
    part[i] = f;
    ease[i] = f * f * f * (f * (f * 6 - 15) + 10);
  }
  for (let j = 0, o = 0; j < SIZE; j++) {
    const y0 = low[j] * period,
      y1 = high[j] * period,
      fy = part[j],
      sy = ease[j];
    for (let i = 0; i < SIZE; i++, o++) {
      const x0 = low[i],
        x1 = high[i],
        fx = part[i],
        sx = ease[i],
        a = gx[y0 + x0] * fx + gy[y0 + x0] * fy,
        b = gx[y0 + x1] * (fx - 1) + gy[y0 + x1] * fy,
        c = gx[y1 + x0] * fx + gy[y1 + x0] * (fy - 1),
        d = gx[y1 + x1] * (fx - 1) + gy[y1 + x1] * (fy - 1),
        top = a + (b - a) * sx;
      grid[o] += (top + (c + (d - c) * sx - top) * sy) * gain;
    }
  }
}
/** Fractal sum of tileable octaves, remapped to roughly 0..1. It is worked out for the whole tile at once, which is many times quicker than point
    by point, so it may only be asked for points of the tile's own grid: whole pixels, from 0 up to but not including 1. */
export function octaves(period: number, count: number, seed: number, gain = 0.5, size = SIZE) {
  const grid = new Float64Array(size * size);
  let a = 1,
    t = 0;
  for (let i = 0; i < count; i++) {
    perlin(grid, period << i, seed + i * 17, a, size);
    t += a;
    a *= gain;
  }
  for (let i = 0; i < grid.length; i++) grid[i] = clamp((grid[i] / t) * 1.5 + 0.5, 0, 1);
  return (u: number, v: number) => grid[v * size * size + u * size];
}

type Painter = (u: number, v: number) => [height: number, roughness: number];
/** Painters return [height, roughness] for a point on the tile. */
const PAINT: Record<SurfaceKind, () => Painter> = {
  stone() {
    // weathered blocks: soft swell, pores, hairline cracks
    const swell = octaves(4, 6, 11, 0.62),
      pore = octaves(24, 2, 23),
      vein = octaves(3, 5, 37, 0.62),
      gate = octaves(4, 2, 41);
    return (u: number, v: number) => {
      const crack = smooth(0.014, 0, Math.abs(vein(u, v) - 0.5)) * smooth(0.46, 0.62, gate(u, v)),
        pit = smooth(0.6, 0.74, pore(u, v));
      return [swell(u, v) * 0.85 + 0.12 - crack * 0.42 - pit * 0.24, 0.78 + swell(v, u) * 0.16 + pit * 0.1];
    };
  },
  cliff() {
    // stratified sediment: warped, stepped beds with crumbly edges
    const warp = octaves(3, 4, 51),
      grain = octaves(12, 4, 67),
      chip = octaves(8, 3, 83);
    return (u: number, v: number) => {
      const b = (v + (warp(u, v) - 0.5) * 0.16) * 9,
        f = b - Math.floor(b),
        bed = hash2(((Math.floor(b) % 9) + 9) % 9, 3),
        lip = smooth(0, 0.16, f) * smooth(1, 0.78, f);
      return [bed * 0.34 + lip * 0.34 + grain(u, v) * 0.3 - smooth(0.62, 0.72, chip(u, v)) * 0.2, 0.84 + grain(v, u) * 0.14];
    };
  },
  turf() {
    const clump = octaves(7, 5, 101),
      root = octaves(30, 2, 113);
    return (u: number, v: number) => [clump(u, v) * 0.75 + root(u, v) * 0.25, 0.9 + clump(v, u) * 0.1];
  },
  metal() {
    // brushed plating: long scratches, panel seams, rivets
    const r = seeded(131),
      rows = Float32Array.from({ length: SIZE }, () => r()),
      brush = octaves(6, 3, 149),
      wear = octaves(4, 4, 163);
    return (u: number, v: number) => {
      const y = Math.floor(v * SIZE) % SIZE,
        line = rows[y] * 0.6 + rows[(y * 7 + 3) % SIZE] * 0.4,
        fleck = brush(u * 1, (v * 8) % 1);
      const pu = Math.min((u * 2) % 1, 1 - ((u * 2) % 1)),
        pv = Math.min((v * 3 + (u > 0.5 ? 0.5 : 0)) % 1, 1 - ((v * 3 + (u > 0.5 ? 0.5 : 0)) % 1)),
        seam = Math.max(smooth(0.016, 0.004, pu), smooth(0.024, 0.006, pv)),
        rivet = smooth(0.03, 0.018, Math.hypot(pu - 0.06, (pv - 0.09) * 0.67));
      return [
        0.55 + line * 0.1 + fleck * 0.06 - seam * 0.5 + rivet * 0.35,
        clamp(0.26 + line * 0.16 + smooth(0.52, 0.78, wear(u, v)) * 0.3 + seam * 0.3, 0, 1),
      ];
    };
  },
  obsidian() {
    // conchoidal glass: rippled shells with polished faces
    const shell = octaves(3, 3, 181),
      fine = octaves(14, 3, 197);
    return (u: number, v: number) => {
      const s = shell(u, v),
        wave = 0.5 + 0.5 * Math.sin(s * 62);
      return [s * 0.55 + wave * 0.16 + fine(u, v) * 0.16, clamp(0.08 + fine(v, u) * 0.2 + smooth(0.72, 1, wave) * 0.14, 0, 1)];
    };
  },
  cloth() {
    const fold = octaves(4, 3, 211);
    return (u: number, v: number) => {
      const w = 0.5 + 0.25 * Math.sin(u * Math.PI * 2 * 64) + 0.25 * Math.sin(v * Math.PI * 2 * 64);
      return [w * 0.6 + fold(u, v) * 0.4, 0.86];
    };
  },
};
/** scale: tiles per world unit. bump: relief in world units. tone: how far height darkens or lifts the base colour. */
export const SURFACE: Record<SurfaceKind, SurfaceSpec> = {
  stone: { scale: 0.16, bump: 0.34, tone: [0.7, 1.2], metalness: 0 },
  cliff: { scale: 0.075, bump: 0.95, tone: [0.6, 1.26], metalness: 0 },
  turf: { scale: 0.11, bump: 0.4, tone: [0.72, 1.22], metalness: 0 },
  metal: { scale: 0.42, bump: 0.035, tone: [0.8, 1.1], metalness: 0.28 },
  obsidian: { scale: 0.3, bump: 0.1, tone: [0.7, 1.35], metalness: 0.42 },
  cloth: { scale: 1, bump: 0.02, tone: [0.82, 1.1], metalness: 0 },
};
const atlas: Partial<Record<SurfaceKind, THREE.CanvasTexture>> = {};
export function surfaceTexture(kind: SurfaceKind): THREE.CanvasTexture {
  const ready = atlas[kind];
  if (ready) return ready;
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas is unavailable');
  const img = ctx.createImageData(SIZE, SIZE),
    f = PAINT[kind](),
    d = img.data;
  for (let y = 0, o = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++, o += 4) {
      const [h, r] = f(x / SIZE, y / SIZE);
      d[o] = clamp(h, 0, 1) * 255;
      d[o + 1] = clamp(r, 0, 1) * 255;
      d[o + 2] = d[o];
      d[o + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  return (atlas[kind] = t);
}
/** Screen-door dissolve for anything that crowds the lens. */
export const lensFade = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <map_fragment>',
    `
      float lens = smoothstep(4.0, 9.0, length(vViewPosition));
      if (lens < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
    `,
  );
};

/* =====================================================================
   SKY + DIRECTION-AWARE FOG
   Fog takes the sky colour behind each pixel, so distant islands melt
   into the dome with no seam. fogColor.r carries the eclipse amount.
   ===================================================================== */
const rgb = (c: readonly number[]) => `vec3(${c.map(v => v.toFixed(4)).join(',')})`;
export const GL_SKY = /* glsl */ `
  const vec3 SUN_DIR = ${rgb(SUN.toArray())};
  // the desert's: the same sky in its own colours
  vec3 sandBase(vec3 d){
    float h = max(d.y, 0.0), s = dot(normalize(d.xz + 1e-5), normalize(SUN_DIR.xz)) * .5 + .5, a = max(dot(d, SUN_DIR), 0.);
    s *= s;
    vec3 c = mix(mix(${rgb(PALETTE.desert.horizonFar)}, ${rgb(PALETTE.desert.horizonSun)}, s), mix(${rgb(PALETTE.desert.midFar)}, ${rgb(PALETTE.desert.midSun)}, s), smoothstep(0., .34, h));
    return mix(c, ${rgb(PALETTE.desert.zenith)}, smoothstep(.2, .85, h)) + vec3(1., .62, .26) * (pow(a, 5.) * .16 + pow(a, 30.) * .24);
  }
  // and when the storm is gone
  vec3 freeBase(vec3 d){
    float h = max(d.y, 0.0), s = dot(normalize(d.xz + 1e-5), normalize(SUN_DIR.xz)) * .5 + .5, a = max(dot(d, SUN_DIR), 0.);
    s *= s;
    vec3 c = mix(mix(${rgb(PALETTE.freed.horizonFar)}, ${rgb(PALETTE.freed.horizonSun)}, s), mix(${rgb(PALETTE.freed.midFar)}, ${rgb(PALETTE.freed.midSun)}, s), smoothstep(0., .24, h));
    return mix(c, ${rgb(PALETTE.freed.zenith)}, smoothstep(.14, .8, h)) + vec3(1., .66, .32) * (pow(a, 8.) * .07 + pow(a, 60.) * .16);
  }
  float sandHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float sandNoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(sandHash(i), sandHash(i+vec2(1,0)), f.x), mix(sandHash(i+vec2(0,1)), sandHash(i+vec2(1,1)), f.x), f.y);
  }
  // the night over the fox's wood, which the haze there is told of by a 2
  vec3 woodSky(vec3 d, float a){
    float h = max(d.y, 0.);
    vec3 c = mix(vec3(.066,.058,.185), vec3(.028,.030,.115), smoothstep(0., .3, h));
    c = mix(c, vec3(.007,.012,.058), smoothstep(.2, .8, h));
    return c + vec3(.15,.062,.15) * pow(a, 3.) * .55 + vec3(.34,.17,.17) * pow(a, 18.) * .5;
  }
  // e is how far the eclipse has got. Below nothing it means the desert, and from -1 to -2 how far under it
  vec3 skyBase(vec3 d, float e){
    if (e < 0.) return mix(sandBase(d), mix(vec3(.030,.030,.075), vec3(.075,.105,.170), smoothstep(-.5,.5,d.y)), clamp(-1. - e, 0., 1.));
    float h = max(d.y, 0.0);
    float s = dot(normalize(d.xz + 1e-5), normalize(SUN_DIR.xz)) * .5 + .5;
    float s2 = s * s;
    vec3 hor = mix(${rgb(PALETTE.golden.horizonFar)}, ${rgb(PALETTE.golden.horizonSun)}, s2);
    vec3 mid = mix(${rgb(PALETTE.golden.midFar)}, ${rgb(PALETTE.golden.midSun)}, s2);
    vec3 zen = ${rgb(PALETTE.golden.zenith)};
    vec3 c = mix(hor, mid, smoothstep(0., .26, h));
    c = mix(c, zen, smoothstep(.14, .82, h));
    float a = max(dot(d, SUN_DIR), 0.);
    c += vec3(1., .47, .17) * (pow(a, 7.) * .20 + pow(a, 48.) * .16);
    if (e <= 0.) return c;
    if (e > 1.5) return woodSky(d, a);
    vec3 k = mix(mix(${rgb(PALETTE.eclipse.horizonFar)}, ${rgb(PALETTE.eclipse.horizonSun)}, s2*s2), mix(${rgb(PALETTE.eclipse.midFar)}, ${rgb(PALETTE.eclipse.midSun)}, s2), smoothstep(0., .24, h));
    k = mix(k, ${rgb(PALETTE.eclipse.zenith)}, smoothstep(.12, .70, h)) + vec3(.42,.20,.46) * (pow(a, 9.) * .10 + pow(a, 60.) * .16);
    return mix(c, k, e);
  }
`;
/** Haze under the clouds. It is cool violet up where the air is clear of the lava, and burns orange down beside it: `h` is
    how hot the air is, and `heatAt` says so for a height (the same as `heatAt` in config.ts). */
export const GL_DEEP = /* glsl */ `
  float heatAt(float y){ return 1. - smoothstep(${HEAT_AT[1].toFixed(1)}, ${HEAT_AT[0].toFixed(1)}, y); }
  vec3 deepBase(vec3 d, float e, float h){
    vec3 c = mix(mix(vec3(.15,.070,.115), vec3(.62,.190,.045), h), mix(vec3(.105,.074,.185), vec3(.66,.215,.055), h), smoothstep(-.35,.05,d.y));
    c = mix(c, mix(vec3(.060,.052,.145), vec3(.30,.095,.085), h), smoothstep(.05,.6+h*.2,d.y));
    return mix(c, mix(c*vec3(.75,.5,.9), c*vec3(.72,.62,.80) + vec3(.012,.006,.05), h), e);
  }
`;
/** A storm in the desert's air (gust.ts), which everything that has fog on it is seen through: which way it rolls, where its front is that
    way, and how much of it there is. Then which way its sand streams, how thick it is whatever the place, and how high the ground is.
    Arrays of this kind are handed on as they are when uniforms are copied, so every material reads these two. */
export const STORM = { value: new Float32Array([0, 1, 0, 0]) },
  BLOW = { value: new Float32Array([1, 0, 0, 0]) },
  /** How little light gets into it, 0 to 1 (the second is no storm at all, but how far the planet under home shows: see planet.ts). The great storm is dark inside, where a gust is pale. */
  MURK = { value: new Float32Array([0, 0]) };
/** How thick it is where the ship is, 0 to 1. No rays of the sun get in there. */
export const VEIL = { value: 0 };
/** How far it is from the front of it to its back. Neither is an edge: it comes up over some eighty metres and thins out over twice that. */
export const DEEP_STORM = 150;
/** Sand in the air between the lens and a spot `len` metres off along `dir`: its colour, and how much it hides. There is no surface to it
    anywhere: what is in the way is added up along the line of sight, in three stretches, each with its own streaks going by. */
export const GL_STORM = /* glsl */ `
  uniform vec4 uStorm, uBlow;
  uniform vec2 uMurk;
  float stormSum(float x, float soft){ x = abs(x) / soft; return soft * (x + log(1. + exp(-2. * x))); }
  float stormStreak(vec3 p, float t){
    float u = dot(p.xz, uBlow.xy), v = dot(p.xz, vec2(-uBlow.y, uBlow.x)), y = p.y + 5. * sandNoise(vec2(u * .021 - t * 1.1, v * .02));
    return smoothstep(.22, .78, sandNoise(vec2(u * .011 - t * .8, y * .17 + v * .04)) * .56 + sandNoise(vec2(u * .031 - t * 2.4, y * .62 - v * .12)) * .30 + sandNoise(vec2(u * .06 - t * 4.8, y * 1.9 + v * .3)) * .14);
  }
  vec4 stormAt(vec3 dir, float len, float t){
    float far = min(min(len, 460.), max(uBlow.w + 150. - cameraPosition.y, 12.) / max(dir.y, .02)), x = dot(cameraPosition.xz, uStorm.xy) - uStorm.z, on = dot(dir.xz, uStorm.xy);
    vec3 col = vec3(0.);
    float seen = 1., from = 0.;
    for (int i = 0; i < 3; i++) {
      float to = min(far, i == 0 ? 20. : i == 1 ? 66. : 460.), long_ = to - from;
      if (long_ <= 0.) break;
      float a = x + on * from, b = x + on * to, w = b - a;
      if (abs(w) < .5) { a -= .5; b += .5; w = b - a; }
      float thick = (stormSum(b + ${DEEP_STORM.toFixed(1)}, 78.) - stormSum(a + ${DEEP_STORM.toFixed(1)}, 78.) - stormSum(b, 38.) + stormSum(a, 38.)) / (2. * w) * uStorm.w + uBlow.z;
      float n = stormStreak(cameraPosition + dir * (from + min(long_, i == 2 ? 70. : long_) * .5), t), k = exp(-long_ * thick * .052 * (.62 + 1.1 * n * n));
      // pale where it is thick and the light gets in from above, brown underneath
      vec3 c = mix(vec3(.36, .255, .15), vec3(.90, .69, .43), clamp(n * .78 + .12 + dir.y * .30, 0., 1.));
      c = mix(c, c * c * vec3(.62, .55, .5) + vec3(.03, .015, .005), uMurk.x);
      col += seen * (1. - k) * c;
      seen *= k;
      from = to;
    }
    col += (1. - seen) * vec3(.34, .22, .10) * pow(max(dot(dir, SUN_DIR), 0.), 5.) * .5;
    return vec4(col, seen);
  }
`;
export const GL_NOISE = /* glsl */ `
  float h21(vec2 p){
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float vn(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p){
    return vn(p)*.52 + vn(p*2.07+3.1)*.27 + vn(p*4.13+7.7)*.14 + vn(p*8.3+1.9)*.07;
  }
`;

Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: `#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif`,
  fog_vertex: `#ifdef USE_FOG\n vFogRay = mvPosition.xyz * mat3(viewMatrix);\n#endif`,
  fog_pars_fragment: `
    #ifdef USE_FOG
    uniform vec3 fogColor;
    varying vec3 vFogRay;
    uniform float fogDensity;
    ${GL_SKY}
    ${GL_DEEP}
    ${GL_STORM}
    #endif
  `,
  fog_fragment: `
    #ifdef USE_FOG
    float fogD = length(vFogRay);
    float fogFactor = 1.0 - exp(-fogDensity * fogDensity * fogD * fogD);
    // everything under the clouds sits in their shade, warmed from below by the rivers. fogColor.g is how deep the lens is, and .b how cold
    // it is down there all the same, where there is neither desert nor wood
    float fogOwn = fogColor.r < 0. || fogColor.r > 1.5 ? 0. : clamp(-fogColor.b, 0., 1.); // under nothing: a room with light of its own (aerie.ts)
    float fogY = vFogRay.y + cameraPosition.y, warm = fogColor.r < 0. || fogColor.r > 1.5 ? 1. : 1. - max(fogColor.b, 0.), shade = smoothstep(${(CFG.seaY + 4).toFixed(1)}, ${(CFG.seaY - 24).toFixed(1)}, fogY);
    gl_FragColor.rgb *= mix(vec3(1.), mix(vec3(.38,.32,.52), vec3(1.02,.50,.53), heatAt(fogY)*warm), shade * (1. - fogOwn));
    vec3 fogDir = vFogRay / max(fogD, 1e-4);
    vec3 fogTone = skyBase(fogDir, fogColor.r);
    // with the planet behind it, what lies lower than the lens has the planet's haze over it and not the horizon's
    if (uMurk.y > 0.) fogTone = mix(fogTone, vec3(.60,.44,.52), smoothstep(-.02, -.12, fogDir.y) * .75 * uMurk.y * (1. - fogColor.g) * (1. - fogColor.r));
    if (fogColor.r < 0.) {
      // the desert's haze is sand, and comes over in clouds. fogColor.b is the time there
      vec3 at = vFogRay + cameraPosition;
      vec2 drift = at.xz - vec2(.75, .66) * fogColor.b * 34.;
      float billow = sandNoise(drift * .0085 + at.y * .011) * .6 + sandNoise(drift * .027 - at.y * .02 + 7.) * .4, open = clamp(2. + fogColor.r, 0., 1.);
      float fair = clamp(-fogColor.g, 0., 1.); // the storm is over: less than nothing under the clouds, which are not there
      fogTone = mix(fogTone, freeBase(fogDir), fair * open);
      billow = mix(.5, billow, open * (1. - .8 * fair));
      fogFactor = 1. - exp(-fogDensity * fogDensity * fogD * fogD * (.35 + 1.5 * billow * billow * 1.6));
      fogTone *= 1. + (billow - .5) * .5 * exp(-fogD * .003) * open;
    }
    float fogDeep = max(fogColor.g, shade*.75);
    if (fogDeep > 0.) fogTone = mix(fogTone, deepBase(fogDir, fogColor.r, (heatAt(cameraPosition.y) + heatAt(fogY)) * .5 * warm), fogDeep);
    fogTone = mix(fogTone, vec3(.215,.155,.15), fogOwn);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogTone, fogFactor);
    if (uStorm.w + uBlow.z > .001) {
      vec4 storm = stormAt(fogDir, fogD, fogColor.b);
      gl_FragColor.rgb = gl_FragColor.rgb * storm.a + storm.rgb;
    }
    #endif
  `,
});
for (const { uniforms } of [...Object.values(THREE.ShaderLib), { uniforms: THREE.UniformsLib.fog as Record<string, THREE.IUniform> }]) if (uniforms.fogColor) Object.assign(uniforms, { uStorm: STORM, uBlow: BLOW, uMurk: MURK });

export const skyMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: TIME, uEcl: ECL, uDeep: DEEP, uHot: HEAT, uSun: { value: 1 }, uSand: { value: 0 }, uFair: { value: 0 }, ...PLANET, uStorm: STORM, uBlow: BLOW, uMurk: MURK },
    vertexShader: `
      varying vec3 vD;
      void main(){
        vD = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      ${GL_SKY}
      ${GL_DEEP}
      ${GL_STORM}
      ${GL_NOISE}
      uniform float uTime, uSun, uEcl, uDeep, uHot, uSand, uFair;
      varying vec3 vD;
      ${GL_PLANET}
      float vn3(vec3 p){ float i = floor(p.z), f = p.z - i; f = f*f*(3.-2.*f); return mix(vn(p.xy + i * 37.17), vn(p.xy + (i + 1.) * 37.17), f); }
      /** The desert's sky: a bank of sand that stands all round, dunes in front of it, and torn clouds of more sand racing over. */
      vec3 storm(vec3 d, float a){
        vec3 c = sandBase(d);
        float t = uTime, h = d.y, glow = pow(a, 3.);
        vec3 w = vec3(.75, 0., .66), round = normalize(vec3(d.x, 0., d.z) + 1e-5);
        // overhead, along the wind, and fast
        if (h > .02) {
          vec2 p = d.xz / (h + .13), q = vec2(dot(p, vec2(.75, .66)), dot(p, vec2(.66, -.75)));
          float warp = vn(q * .7 - vec2(t * .10, 0.));
          float n = vn(vec2(q.x * .75 - t * .22, q.y * 1.9 + warp * 1.6)) * .5 + vn(vec2(q.x * 1.7 - t * .42, q.y * 4.6 + warp * 2.2)) * .3 + vn(vec2(q.x * 3.4 - t * .8, q.y * 11.)) * .2;
          vec3 body = mix(vec3(.27, .185, .135), vec3(.92, .60, .32), smoothstep(.3, .74, n)) * (.72 + .75 * glow);
          c = mix(c, body, smoothstep(.02, .26, h) * .86);
          c = mix(c, vec3(.60, .62, .56) + glow * vec3(.6, .36, .1), smoothstep(.40, .22, n) * smoothstep(.3, .75, h) * .5); // a rag of clear sky
        }
        // the bank: heads of cloud piled on each other, lit from the sun's side
        vec3 s = round * 3.1 - w * t * .035 + vec3(0., 0., h * 1.7);
        float top = .13 + .30 * vn3(s) + .10 * vn3(s * 2.7 + 4.);
        if (h < top + .06 && h > -.05) {
          vec3 q = vec3(round.x * 5.2, round.z * 5.2, h * 9.) - vec3(w.x, w.z, .35) * t * .10;
          float n = vn3(q) * .52 + vn3(q * 2.1 + 3.) * .29 + vn3(q * 4.6 + 9.) * .19, up = vn3(q + vec3(0., 0., .55)) * .52 + vn3(q * 2.1 + 3. + vec3(0., 0., .7)) * .29;
          float lit = clamp((n - up) * 1.7 + .32 + glow * .5, 0., 1.);
          vec3 body = mix(vec3(.33, .205, .125), vec3(.98, .64, .34), lit) * (.8 + .5 * glow);
          float k = smoothstep(top + .05, top - .03, h + (n - .5) * .16) * smoothstep(-.02, .10, h);
          c = mix(c, body, k * .85);
        }
        // now and then the bank lights up from inside, and sometimes the bolt shows
        float beat = floor(t / 4.3), age = t - beat * 4.3, side = (h21(vec2(beat, 7.)) - .5) * 2.4;
        vec2 far = vec2(dot(round.xz, vec2(-sin(side), -cos(side))), dot(round.xz, vec2(cos(side), -sin(side))));
        if (far.x > .5 && h < .6 && h21(vec2(beat, 3.)) > .35) {
          float flash = exp(-age * 5.) * (.45 + .55 * step(.5, fract(age * 7. + .2))) + .8 * exp(-abs(age - .42) * 16.);
          c += vec3(1., .78, .52) * flash * exp(-far.y * far.y * 9.) * smoothstep(.55, .0, h) * .42;
          float path = (vn(vec2(h * 26., beat)) - .5) * .10 + (vn(vec2(h * 90., beat + 5.)) - .5) * .03, arm = path + (h - .2) * -.7 + (vn(vec2(h * 60., beat + 9.)) - .5) * .05;
          float bolt = .0011 / (abs(far.y - path) + .0009) + step(h, .2) * step(.06, h) * .0006 / (abs(far.y - arm) + .0008);
          c += vec3(1.5, 1.2, .85) * bolt * flash * step(.5, h21(vec2(beat, 11.))) * smoothstep(.36, .30, h) * smoothstep(-.02, .02, h);
        }
        // the furthest dunes
        for (int i = 0; i < 3; i++) {
          float f = float(i), ridge = (.105 - f * .03) * (.35 + 1.1 * vn3(round * (2.3 + f * 1.5) + f * 11.)) + .012 * vn3(round * 17. + f * 5.);
          vec3 tone = sandBase(normalize(vec3(d.x, .02, d.z))) * (.93 - f * .035);
          c = mix(c, tone, smoothstep(ridge + .0035, ridge - .0035, h) * .9);
        }
        return c;
      }
      /** The same sky once the storm has gone: high thin cloud, a few white heads low down, and the same furthest dunes. */
      vec3 fair(vec3 d, float a){
        vec3 c = freeBase(d);
        float t = uTime, h = d.y;
        vec3 round = normalize(vec3(d.x, 0., d.z) + 1e-5);
        if (h > .02) {
          vec2 p = d.xz / (h + .2), q = vec2(dot(p, vec2(.75, .66)), dot(p, vec2(.66, -.75)));
          float n = fbm(vec2(q.x * .8 - t * .008, q.y * 2.6 + vn(q * .9) * 1.3)), comb = vn(vec2(q.x * 2.2, q.y * 15. + n * 4.));
          c = mix(c, vec3(.94, .92, .88) + vec3(.2, .1, .02) * pow(a, 4.), smoothstep(.46, .82, n + comb * .1) * smoothstep(.03, .3, h) * .62);
        }
        if (h > -.02 && h < .34) {
          vec3 q = vec3(round.x * 4.6, round.z * 4.6, h * 11.) + vec3(t * .006, 0., 0.);
          float n = vn3(q) * .55 + vn3(q * 2.2 + 3.) * .29 + vn3(q * 4.8 + 9.) * .16, up = vn3(q + vec3(0., 0., .6)) * .55 + vn3(q * 2.2 + 3. + vec3(0., 0., .8)) * .29;
          float k = smoothstep(.50, .64, n - abs(h - .10) * 1.5) * smoothstep(.02, .08, h);
          c = mix(c, mix(vec3(.62, .60, .66), vec3(1.16, 1.02, .88), clamp((n - up) * 1.7 + .3 + .4 * a, 0., 1.)), k * .8);
        }
        for (int i = 0; i < 3; i++) {
          float f = float(i), ridge = (.105 - f * .03) * (.35 + 1.1 * vn3(round * (2.3 + f * 1.5) + f * 11.)) + .012 * vn3(round * 17. + f * 5.);
          vec3 tone = mix(freeBase(normalize(vec3(d.x, .02, d.z))), vec3(.80, .56, .36), .16 + f * .16);
          c = mix(c, tone, smoothstep(ridge + .003, ridge - .003, h) * .95);
        }
        return c;
      }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyBase(d, uSand > .5 ? -1. : uEcl);
        float a = max(dot(d, SUN_DIR), 0.);
        if (d.y > 0. && uSand < .5) {
          vec2 p = d.xz / (d.y + .16);
          float w = fbm(p * vec2(1.1, 2.6) + uTime * .006 + fbm(p * 2.) * .9);
          float cl = smoothstep(.50, .80, w) * smoothstep(0., .16, d.y) * smoothstep(1.1, .3, d.y);
          vec3 lit = mix(vec3(.78,.44,.48), vec3(1.25,.74,.42), pow(a, 3.) * .7 + .25);
          lit = mix(lit, mix(vec3(.07,.05,.17), vec3(.46,.11,.26), pow(a, 3.)), uEcl);
          c = mix(c, lit, cl * .62);
        }
        if (uSand > .5) {
          if (uFair < 1.) c = storm(d, a);
          if (uFair > 0.) c = mix(c, fair(d, a), smoothstep(-.35, .35, uFair * 1.7 - .85 + d.y * .5)); // it opens overhead first
        }
        if (uBelow > 0. && uDeep < 1.) c = planet(d, c, a);
        // sun disc: its own little shader with limb shading, drifting granulation, haze bars and a turning corona
        vec3 sx = normalize(cross(vec3(0.,1.,0.), SUN_DIR)), sy = cross(SUN_DIR, sx);
        vec2 q = vec2(dot(d, sx), dot(d, sy)) / .086;
        float sr = length(q), sa = atan(q.y, q.x);
        if (a > .5) {
          float disc = 1. - smoothstep(.965, 1., sr);
          float limb = sqrt(max(1. - sr*sr, 0.));
          vec3 body = mix(vec3(1.7,.44,.18), vec3(2.7,1.62,.62), smoothstep(-.9, .8, q.y)) * (.60 + .46*limb);
          body *= .88 + .24*fbm(q*3.2 + vec2(uTime*.05, -uTime*.03));
          float bars = smoothstep(.50, .60, fbm(vec2(q.x*.55 + uTime*.018, q.y*4.6))) * smoothstep(.55, -.75, q.y);
          body = mix(body, vec3(.92,.42,.25), bars*.8);
          float rays = .55 + .45*vn(vec2(sa*5. + uTime*.07, 3.)) * vn(vec2(sa*11. - uTime*.05, 9.));
          vec3 cor = vec3(.80,.36,.12) * exp(-max(sr-1., 0.)*1.9) * rays * .62 + vec3(1.2,.62,.22) * exp(-abs(sr-1.)*22.) * .5;
          if (uSand > .5) { body = mix(mix(c, vec3(1.9, 1.38, .82), .55 + .3 * limb), vec3(2.1, 1.75, 1.2), uFair); cor *= .5; } // all that the storm lets through
          c += uSun * mix(cor * (1.-uEcl), vec3(0.), disc);
          c = mix(c, body, disc * uSun);
          // the moon slides across; at totality only the streaming corona and one bead of light remain
          float moon = 1. - smoothstep(.99, 1.03, length(q - vec2(.93,.42)*(1.-uEcl)*2.7));
          c = mix(c, vec3(.010,.007,.026), moon * smoothstep(0., .04, uEcl) * uSun);
          float tot = smoothstep(.72, 1., uEcl) * uSun;
          float stream = .35 + .9*vn(vec2(sa*3. + uTime*.05, 1.))*vn(vec2(sa*8. - uTime*.04, 5.));
          c += tot * step(1., sr) * (vec3(.62,.42,.72)*exp(-(sr-1.)*1.15)*stream + vec3(1.5,1.05,1.4)*exp(-(sr-1.)*16.));
          c += tot * vec3(4.2,3.1,3.) * exp(-dot(q-vec2(.74,.70), q-vec2(.74,.70))*38.);
        }
        if (uEcl > .01 && d.y > .03) {
          vec3 g = d*190., gi = floor(g);
          float st = h21(gi.xy + gi.z*7.13);
          c += vec3(.85,.88,1.1)*step(.9955, st)*smoothstep(.42,.05,length(fract(g)-.5))*uEcl*(.7+.5*sin(uTime*2.3+st*999.))*smoothstep(.03,.35,d.y)*1.3;
        }
        c = mix(c, deepBase(d, uEcl, uHot), uDeep*smoothstep(.75,.3,d.y)); // under the clouds only the light straight up gets through
        if (uStorm.w + uBlow.z > .001) {
          vec4 near = stormAt(d, 1e5, mod(uTime, 3600.));
          c = c * near.a + near.rgb;
        }
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });

/** Leaves out the cloud in the gap a ship has torn, and says how close to its edge a point is. */
const GL_CUT = `
  uniform vec4 uCut;
  uniform float uCutR;
  float cutAt(vec2 q){
    if(uCutR<=-2.1) return 0.;
    vec2 s=uCut.zw-uCut.xy, o=q-uCut.xy;
    float e=length(o-s*clamp(dot(o,s)/max(dot(s,s),.01),0.,1.))-uCutR;
    if(e>6.) return 0.;
    e+=(vn(q*.45+uTime*.5)-.5)*2.6+(vn(q*1.5-uTime*.4)-.5)*1.1+(vn(q*4.5+uTime*.3)-.5)*.5; // ragged, down to threads
    if(e<0.) discard;
    return smoothstep(3.4,0.,e);
  }
`;
/* =====================================================================
   CLOUD SEA
   ===================================================================== */
/** Displaced vapour layer, seen from both sides. At home it ends in torn edges, past which the planet shows (planet.ts). `feet` are where the waterfalls land: rings run out from them. `roots` are vec3(x, z, radius) where an island pierces it: those rings get swell and
    foam. `wells` are openings over the wind columns, where the layer funnels down and tears away. */
export function cloudSeaMaterial(roots: THREE.Vector3[], wells: THREE.Vector3[], feet: THREE.Vector2[]) {
  const holes = `
    ${GL_OPEN}
    float well(vec2 q){
      float e = openAt(q);
      for (int i = 0; i < ${wells.length}; i++) e = min(e, length(q-uWell[i].xy) - uWell[i].z);
      return e;
    }
  `;
  const wave = `
    float sea(vec2 q){
      float t = uTime;
      vec2 w = q + vec2(sin(q.y*.021+t*.12), cos(q.x*.019-t*.1))*9.;
      // the grid is coarse far out, and short waves on it turn into spikes and ruled strips: out there the swell is long and low
      float far = smoothstep(380., 640., length(q-vec2(0.,${CFG.middle.toFixed(1)}))), roll = 0.;
      if (far > 0.) roll = vn(q*.0065+vec2(t*.012,-t*.009))*6. + vn(q*.013-t*.015)*2.5 - 4.5;
      if (far >= 1.) return roll;
      float n = vn(w*.030+vec2(t*.05,-t*.03));
      n = 1.-abs(n*2.-1.);
      return mix(n*n*7.5 + sin(w.x*.045+t*.5)*1.3 + sin(w.y*.06-t*.42)*1.1 + vn(w*.11+t*.12)*2.4 - 5., roll, far);
    }
    float shore(vec2 q, out float lap){
      float f = 0.;
      lap = 0.;
      float wob = (vn(q*.13+uTime*.16)-.5)*8.;
      for (int i = 0; i < ${roots.length}; i++) {
        float e = length(q-uIsl[i].xy) - uIsl[i].z + wob;
        float b = smoothstep(13.,0.,e);
        if (b > f) {
          f = b;
          lap = e;
        }
      }
      return f;
    }
  `;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    envMapIntensity: 0.6,
    side: THREE.DoubleSide,
  });
  mat.onBeforeCompile = (s: THREE.WebGLProgramParametersWithUniforms) => {
    s.uniforms.uTime = TIME;
    s.uniforms.uIsl = { value: roots };
    s.uniforms.uWell = { value: wells };
    Object.assign(s.uniforms, OPEN);
    s.uniforms.uFoot = { value: feet };
    s.uniforms.uCut = CLOUD_CUT.line;
    s.uniforms.uCutR = CLOUD_CUT.r;
    s.vertexShader =
      `
        uniform float uTime;
        uniform vec3 uIsl[${roots.length}];
        uniform vec3 uWell[${wells.length}];
        uniform vec2 uFoot[${feet.length}];
        varying float vH,vFoot;
        varying vec2 vW;
        ${GL_NOISE}
        ${wave}
        ${holes}
      ` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
          vec3 transformed = position;
          vW = position.xz;
          float lp;
          float sh = shore(position.xz, lp);
          vH = sea(position.xz) + sh*(2.2 + sin(lp*.6+uTime*1.4)*1.1);
          vFoot = 0.;
          for (int i = 0; i < ${feet.length}; i++) { // water lands here: the swell is beaten flat and rings run outward
            float e = length(position.xz-uFoot[i]), k = smoothstep(26.,5.,e);
            vH = mix(vH, sin(e*.52-uTime*4.2)*1.5*smoothstep(0.,8.,e) + .6, k*.85);
            vFoot = max(vFoot, k);
          }
          float we = well(position.xz);
          float calm = smoothstep(0.,16.,we), lip = 7.*smoothstep(15.,-3.,we);
          transformed.y += vH * calm - lip;
          // which way the swell faces here, from its height a few steps to either side
          vec2 dx = vec2(4.,0.), dz = vec2(0.,4.);
          float swell = calm*(1.-vFoot*.85);
          vNormal = normalize(normalMatrix*vec3(
            (sea(position.xz-dx) - sea(position.xz+dx))*swell + 7.*(smoothstep(15.,-3.,well(position.xz+dx)) - smoothstep(15.,-3.,well(position.xz-dx))),
            8.,
            (sea(position.xz-dz) - sea(position.xz+dz))*swell + 7.*(smoothstep(15.,-3.,well(position.xz+dz)) - smoothstep(15.,-3.,well(position.xz-dz)))
          ));
        `,
      );
    s.fragmentShader =
      `
        uniform float uTime;
        uniform vec3 uIsl[${roots.length}];
        uniform vec3 uWell[${wells.length}];
        varying float vH,vFoot;
        varying vec2 vW;
        ${GL_NOISE}
        ${wave}
        ${holes}
        ${GL_CUT}
      ` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
            float we = well(vW) + (vn(vW*.16+uTime*.12)-.5)*9. + (vn(vW*.6-uTime*.3)-.5)*3.;
            if (we < 0.) discard;
            float torn = max(smoothstep(7.,0.,we), cutAt(vW)*.8);
            float k = smoothstep(-5.,5.5,vH);
            diffuseColor.rgb = mix(vec3(.42,.36,.64), vec3(1.,.88,.82), k);
            float lap;
            float sh = shore(vW, lap);
            float lace = vn(vW*.42+vec2(uTime*.22,-uTime*.15))*.6 + vn(vW*1.05-uTime*.2)*.4;
            float foam = sh*smoothstep(.50,.62, lace*.55 + (.5+.5*sin(lap*.95+uTime*1.7))*.38 + sh*.22); // breakers lapping outward from the rock
            foam = max(foam, smoothstep(1.6,4.6,vH)*smoothstep(.50,.60,lace)*.85);
            foam = max(foam, vFoot*smoothstep(.62,.40, lace + (1.-vFoot)*.35)); // churned white under the falls
            foam = clamp(foam + torn*.7, 0., 1.); // whitecaps on the tallest waves
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.,.97,.93), foam);
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
            totalEmissiveRadiance += mix(vec3(.085,.06,.16), vec3(.20,.11,.09), k) + vec3(.22,.17,.15)*foam;
            totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.035,.018,.075)*(.5+k) + vec3(.10,.045,.12)*foam, fogColor.r);
            if (!gl_FrontFacing) {
              // from the canyon: a low ceiling, lit in patches by the rivers and glowing around the openings
              diffuseColor.rgb *= .30;
              totalEmissiveRadiance = vec3(.030,.020,.055) + vec3(.13,.038,.018)*(1.-k) + vec3(.62,.42,.30)*torn*(1.-fogColor.r*.6);
            }
            vec3 seaN = normalize((vec4(normal, 0.)*viewMatrix).xyz);
            vec3 seaR = reflect(normalize(vFogRay), normalize(seaN + vec3(0.,1.1,0.)));
            float path = max(dot(seaR, SUN_DIR), 0.);
            totalEmissiveRadiance += mix(vec3(1.9,.86,.30), vec3(.95,.36,.70), fogColor.r)*(pow(path, 26.)*.55 + pow(path, 160.)*1.6*step(.52, lace))*(gl_FrontFacing ? 1. : 0.); // glitter road under the sun
          `,
        )
        .replace(
          '#include <fog_fragment>',
          `
            #include <fog_fragment>
            // long before the sea runs out it has turned into the sky behind it, in drifts and not along a line
            float rim = length(vW-vec2(0.,${CFG.middle.toFixed(1)})) + (vn(vW*.006+uTime*.006)-.5)*260. + (vn(vW*.021-uTime*.01)-.5)*90.;
            vec3 beyond = mix(skyBase(fogDir, fogColor.r), deepBase(fogDir, fogColor.r, heatAt(cameraPosition.y)), fogColor.g); // the dome's own colour there
            gl_FragColor.rgb = mix(gl_FragColor.rgb, beyond, smoothstep(${MELT[0].toFixed(1)}, ${MELT[1].toFixed(1)}, rim) * (1. - uBelow));
          `,
        );
  };
  mat.customProgramCacheKey = () => 'cloud-sea';
  return mat;
}
/** Soft-lit cumulus billows that sit half sunk in the sea. */
export function billowMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (s: THREE.WebGLProgramParametersWithUniforms) => {
    s.uniforms.uTime = TIME;
    Object.assign(s.uniforms, OPEN);
    s.uniforms.uCut = CLOUD_CUT.line;
    s.uniforms.uCutR = CLOUD_CUT.r;
    s.uniforms.uGrain = { value: grain('puff') };
    s.vertexShader =
      `uniform float uTime; varying float vK, vFar; varying vec4 vIn;\n${GL_NOISE}\n${GL_OPEN}\n` +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
          vec3 transformed = position;
          vec2 id = instanceMatrix[3].xz;
          vec2 at = position.y*1.7+id*.37+uTime*.05;
          float puff = .86 + .30*vn(position.xz*2.1+at);
          transformed *= puff;
          if (uBelow > 0.) transformed *= max(smoothstep(-46., -6., openAt(id)), step(.70, vn(id*.011+3.)) * smoothstep(570., 530., length(id-vec2(0.,${CFG.middle.toFixed(1)}))) * uBelow) * (1. - uBelow * smoothstep(${(BANKS - 50).toFixed(1)}, ${BANKS.toFixed(1)}, length(id-vec2(0.,${CFG.middle.toFixed(1)})))); // only heaps with cloud under them stay, and a few that hang alone. None as far out as BANKS: those are not drawn at all then
          // which way it faces: straight out, leaning away from where it swells
          vec2 lean = .30*(vec2(vn((position.xz+vec2(.2,0.))*2.1+at), vn((position.xz+vec2(0.,.2))*2.1+at)) - vn(position.xz*2.1+at))/(.2*puff);
          vec3 out1 = position - vec3(lean.x, 0., lean.y);
          mat3 turn = mat3(instanceMatrix);
          out1 /= vec3(dot(turn[0],turn[0]), dot(turn[1],turn[1]), dot(turn[2],turn[2]));
          vNormal = normalize(normalMatrix*(turn*out1));
          transformed.y += sin(uTime*.25+id.x)*.05;
          vK = position.y;
          vIn = vec4(id.x, instanceMatrix[3].y, id.y, 1./length(turn[0]));
          vFar = smoothstep(540., 700., length(id-vec2(0.,${CFG.middle.toFixed(1)}))); // one of the banks round the horizon
        `,
      );
    s.fragmentShader =
      `uniform float uTime; varying float vK, vFar; varying vec4 vIn;\n${GL_NOISE}\n${GL_CUT}\n${GL_GRAIN}\n` +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          `
            // lumps on the lumps, as big as the billow they are on
            vec3 swell = (vec4(normal, 0.) * viewMatrix).xyz, lean = vec3(0.), in1 = (vFogRay + cameraPosition - vIn.xyz) * vIn.w;
            in1.y *= 1.7;
            vec2 lump = grainAt(in1 + vIn.xzx * .013 + vec3(0., -uTime * .006, 0.), swell, .52, lean, 1.7);
            // seen edge on it is nothing but wisps, so its outline is ragged and never shows the corners of what it is drawn on
            float rim = dot(swell, -normalize(vFogRay)), wisp = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
            float under = smoothstep(.35, -.45, swell.y); // no sun gets under there to pick the lumps out, so they carry their own shade
            if (rim < .05 + (.46 + .34 * under) * (1. - lump.x) + .10 * under + (wisp - .5) * .10) discard;
            swell = normalize(swell - lean + swell * dot(lean, swell));
            normal = normalize((viewMatrix * vec4(swell, 0.)).xyz);
            diffuseColor.rgb *= mix(vec3(.74, .70, .86), vec3(1.06), smoothstep(.12, .62, lump.x)) * (.94 + .3 * (lump.y - .5));
          `,
        )
        .replace(
          '#include <color_fragment>',
          `
            diffuseColor.rgb = mix(vec3(.55,.45,.68), vec3(1.,.93,.88), smoothstep(-.3,.75,vK));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.,.97,.93), cutAt(vFogRay.xz+cameraPosition.xz));
          `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
            totalEmissiveRadiance += mix(vec3(.10,.07,.16), vec3(.20,.12,.10), smoothstep(-.3,.8,vK));
            totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(.03,.015,.06), fogColor.r);
          `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
            outgoingLight *= mix(vec3(1.), mix(vec3(.46, .38, .60), vec3(1.16, 1.08, 1.06), smoothstep(.20, 1., lump.x)) * (.62 + .55 * smoothstep(-.9, .5, swell.y + swell.x * .6)), under);
            outgoingLight += vec3(.20, .06, .02) * under * lump.x * smoothstep(.1, 1., -swell.y); // the lava's light from below
            #include <opaque_fragment>
          `,
        )
        .replace(
          '#include <fog_fragment>',
          `
            #include <fog_fragment>
            // the banks stand in haze: no line where they meet the sea, and thinner air toward their tops
            if (vFar > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, skyBase(fogDir, fogColor.r), vFar*mix(.95, .30, smoothstep(${(CFG.seaY - 4).toFixed(1)}, ${(CFG.seaY + 58).toFixed(1)}, fogY)));
          `,
        );
  };
  mat.customProgramCacheKey = () => 'billow';
  return mat;
}
/* =====================================================================
   ENERGY SHIELDS, BEAMS, PLASMA, HOLOGRAM
   ===================================================================== */
/** Geodesic sphere whose triangles carry barycentrics: the border between the two nearest corners draws perfect hexagons with no UV seam. */
export const shieldGeometry = (detail: number) => {
  const g = new THREE.IcosahedronGeometry(1, detail),
    p = g.attributes.position,
    n = p.count,
    bary = new Float32Array(n * 3),
    seed = new Float32Array(n * 3),
    id = (i: number) => hash2(Math.round(p.getX(i) * 90) + 3, Math.round(p.getY(i) * 90) + Math.round(p.getZ(i) * 90) * 1.37);
  for (let i = 0; i < n; i += 3) {
    const a = id(i),
      b = id(i + 1),
      c = id(i + 2);
    for (let k = 0; k < 3; k++) {
      bary[(i + k) * 3 + k] = 1;
      seed.set([a, b, c], (i + k) * 3);
    }
  }
  g.setAttribute('aBary', new THREE.BufferAttribute(bary, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  return g;
};
/** Fresnel rim, hex lattice, and ripples that spread from up to four world-space impacts. */
export const shieldMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME },
    vertexShader: `
      attribute vec3 aBary, aSeed;
      attribute vec4 aTint, aImp0, aImp1, aImp2, aImp3; // rgb + power, then direction + time of the last four hits
      varying vec3 vB, vS, vDir, vN, vV;
      varying vec4 vTint, vI0, vI1, vI2, vI3;
      void main(){
        vTint=aTint;
        vI0=aImp0; vI1=aImp1; vI2=aImp2; vI3=aImp3;
        vB=aBary;
        vS=aSeed;
        vDir=position;
        mat3 I=mat3(instanceMatrix);
        vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);
        vN=normalMatrix*(I*(position/vec3(dot(I[0],I[0]),dot(I[1],I[1]),dot(I[2],I[2]))));
        vV=-m.xyz;
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vB,vS,vDir,vN,vV;
      varying vec4 vTint,vI0,vI1,vI2,vI3;
      void main(){
        vec3 uC=vTint.rgb;
        float uPower=vTint.a;
        vec4 uImp[4];
        uImp[0]=vI0; uImp[1]=vI1; uImp[2]=vI2; uImp[3]=vI3;
        float hi=max(vB.x,max(vB.y,vB.z)), lo=min(vB.x,min(vB.y,vB.z)), mid=1.-hi-lo;
        float edge=1.-smoothstep(.02,.13,hi-mid);
        float id = hi==vB.x ? vS.x : hi==vB.y ? vS.y : vS.z;
        vec3 dir=normalize(vDir);
        float fres=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.6);
        float hot=0., ring=0.;
        for(int i=0;i<4;i++){
          float age=uTime-uImp[i].w;
          if(age<0.||age>1.4) continue;
          float ang=acos(clamp(dot(dir,uImp[i].xyz),-1.,1.));
          hot+=exp(-ang*ang*16.)*exp(-age*6.5)*3.2;
          float w=(ang-age*3.4)*6.5;
          ring+=exp(-w*w)*exp(-age*2.6)*1.5;
        }
        float cell=smoothstep(.72,1.,sin(uTime*1.6+id*40.)*.5+.5)*.16;
        float scan=smoothstep(.92,1.,sin(dir.y*7.-uTime*2.2))*.10;
        float v=fres*.80 + edge*(.035+fres*.65+cell+scan+hot*.8+ring*1.5) + hot + ring*(.18+id*.45) + cell*fres;
        gl_FragColor=vec4(mix(uC,vec3(1.9,1.8,1.7),clamp(hot*.45,0.,.8))*v*uPower,1.);
      }
    `,
  });
/** Drone sightline: a wide dashed wash that tightens into a white-hot thread as it locks. */
export const sightlineMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uK: { value: 0 }, uLock: { value: 0 }, uL: { value: 1 } },
    vertexShader: `
      varying float vZ;
      varying vec3 vN,vV;
      void main(){
        vZ=position.z;
        vec4 m=modelViewMatrix*vec4(position,1.);
        vN=normalMatrix*vec3(position.xy,0.);
        vV=-m.xyz;
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform float uTime,uK,uLock,uL;
      varying float vZ;
      varying vec3 vN,vV;
      void main(){
        float f=abs(dot(normalize(vN),normalize(vV)));
        float dash=.55+.45*smoothstep(.2,.5,abs(fract(vZ*uL*.16-uTime*(1.+uK*3.5))-.5)*2.);
        vec3 c=mix(vec3(1.5,.50,.12),vec3(3.6,.75,.22),uK);
        c=mix(c,vec3(4.2,2.8,2.),uLock);
        gl_FragColor=vec4(c*mix(pow(f,.6)*.16,pow(f,1.5),uK)*mix(dash,1.,uLock)*(.35+uK*.75),1.);
      }
    `,
  });
/** Ground path the beam will follow: chevrons first, then a burn that chases uHead. */
export const beamPathMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -5,
    uniforms: { uTime: TIME, uWarn: { value: 0 }, uHead: { value: -1 }, uLen: { value: 1 }, uA: { value: 1 } },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform float uTime,uWarn,uHead,uLen,uA;
      varying vec2 v;
      void main(){
        float x=abs(v.y*2.-1.);
        float edge=smoothstep(.80,.92,x)*smoothstep(1.,.96,x);
        float ch=smoothstep(.5,.62,fract(v.x*uLen*.16+x*.42-uTime*2.6));
        float shown=step(v.x,uWarn*1.02);
        vec3 c=vec3(1.15,.14,.28)*(edge*.9+ch*.34*max(1.-x,0.)+.05)*shown*step(uHead,v.x);
        float burn=step(v.x,uHead)*exp(-(uHead-v.x)*7.);
        c+=mix(vec3(2.4,.35,.2),vec3(3.2,1.9,1.4),burn)*burn*pow(max(1.-x,0.),1.5)*.6;
        gl_FragColor=vec4(c*uA,1.);
      }
    `,
  });
/** Wireframe hologram, for the decoy a blink leaves behind: cyan light added to the picture. Needs an aBary attribute. */
export const hologramMaterial = (uniforms: Uniforms) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { ...uniforms },
    vertexShader: `
      attribute vec3 aBary;
      varying vec3 vB,vN,vV;
      varying float vY;
      void main(){
        vB=aBary;
        vec4 m=modelViewMatrix*vec4(position,1.);
        vY=(modelMatrix*vec4(position,1.)).y;
        vN=normalMatrix*normal;
        vV=-m.xyz;
        gl_Position=projectionMatrix*m;
      }
    `,
    fragmentShader: `
      uniform float uTime,uA;
      varying vec3 vB,vN,vV;
      varying float vY;
      void main(){
        vec3 w=fwidth(vB);
        vec3 e=smoothstep(vec3(0.),w*1.3,vB);
        float line=1.-min(e.x,min(e.y,e.z));
        float f=pow(max(1.-abs(dot(normalize(vN),normalize(vV))),0.),2.);
        float scan=.72+.28*sin(vY*16.-uTime*7.);
        float k=(f*.62+line*.60+.05)*scan*uA;
        gl_FragColor=vec4(vec3(.07,.6,.74)*k,1.);
      }
    `,
  });

/* =====================================================================
   WIND COLUMNS
   ===================================================================== */
/** How rising air comes to its end: it opens out, sways, and tears into wisps that let go at different heights, so there is no edge
    to see. `up` is 0 where it starts to come apart and 1 at the tip of the highest wisp, `a` the angle round it, `h` metres up. */
export const GL_FRAY_SHAPE = /* glsl */ `
  float opened(float up){ up=clamp(up,0.,1.2); return .95*up*up; }
  vec2 swayed(float up, float h, float seed){ up=clamp(up,0.,1.2); return vec2(sin(uTime*.7+h*.031+seed*2.1),cos(uTime*.55+h*.027+seed*3.7))*.34*up*up; }
`;
export const GL_FRAY = /* glsl */ `
  float frayed(float up, float a, float h){
    vec2 q=vec2(cos(a),sin(a));
    float n=vn(vec2(q.x*2.1+3.,h*.045-uTime*1.1+q.y*2.1))*.62+vn(vec2(q.x*5.+q.y*3.+11.,h*.13-uTime*2.3+q.y*4.))*.38;
    float e=up*1.02-.34;
    return smoothstep(e,e+.34,n)*smoothstep(1.,.55,up);
  }
`;
/** Rising air: threads winding up an open cylinder, with a pulse travelling upward. `blow` is how bright it is, and `tip` how far up it
    reaches, as a share of the whole. */
export const draftMaterial = (blow: { value: number }, tip: { value: number }) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uEcl: ECL, uBlow: blow, uTip: tip },
    vertexShader: `
      uniform float uTime,uTip;
      varying vec3 vW,vN,vV;
      varying float vK;
      ${GL_FRAY_SHAPE}
      void main(){
        vec3 q=position;
        float up=(position.y-uTip*.64)/max(uTip*.36,.01), h=position.y*length(instanceMatrix[1].xyz);
        q.xz=q.xz*(1.+opened(up))+swayed(up,h,instanceMatrix[3].x);
        vec4 w=instanceMatrix*vec4(q,1.);
        vW=w.xyz;
        vK=position.y;
        vN=normalize(vec3(position.x,0.,position.z));
        vV=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }
    `,
    fragmentShader: `
      uniform float uTime,uEcl,uBlow,uTip;
      varying vec3 vW,vN,vV;
      varying float vK;
      ${GL_NOISE}
      ${GL_FRAY}
      void main(){
        float d=length(vV), a=atan(vN.z,vN.x)/6.28318+.5;
        // Ribbons of wind winding up the column: so many round it, each with a comet or two climbing it at its own pace. They
        // are counted in whole numbers round the column, so nothing shows where the angle wraps.
        float k=0.;
        for(int i=0;i<3;i++){
          float n=i==0?3.:i==1?5.:7., f=float(i);
          float s=a*n+vW.y*(i==0?.062:i==1?.085:.15)+sin(vW.y*.06+uTime*.6+f*2.)*.25;
          float id=mod(floor(s),n), r=h21(vec2(id,f*7.+3.));
          float w=(i==0?.26:i==1?.12:.06)*(.6+.4*sin(vW.y*.11+r*40.))+d*n*.00004;
          float up=fract(vW.y*(.013+r*.006)-uTime*(.34+f*.12+r*.16)+r*9.);
          float tail=up*up*smoothstep(1.,.86,up);
          k+=smoothstep(w,0.,abs(fract(s)-.5))*tail*(i==0?.26:i==1?.4:.5);
        }
        // seen edge on a tube shows a hard bright line. Air has no edge, so it thins out there instead
        float face=abs(dot(vN, normalize(vec3(vV.x,0.,vV.z))));
        // from far off the ribbons on the near and far side would cross into a lattice, so only the near ones are drawn there
        float far=smoothstep(40.,110.,d);
        if(!gl_FrontFacing) k*=1.-far;
        float haze=vn(vec2(cos(a*6.28318)*1.6+5.,vW.y*.028-uTime*.45+sin(a*6.28318)*1.6));
        k=k*smoothstep(0.,mix(.45,.85,far),face)*(1.+far*.7)+face*face*face*mix(.035,.085,far)*(.35+1.1*haze); // and what fills it drifts, or it looks like glass
        k*=smoothstep(0.,.06,vK)*frayed((vK-uTip*.64)/max(uTip*.36,.01),a*6.28318,vW.y)*smoothstep(3.,16.,d)*exp(-d*.0026)*uBlow;
        gl_FragColor=vec4(mix(vec3(.55,1.5,1.45), vec3(1.2,.75,1.9), uEcl)*k, 1.);
      }
    `,
  });
