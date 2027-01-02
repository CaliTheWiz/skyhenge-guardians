/* SKYHENGE GUARDIANS / icelook.ts
   How Icehenge looks: a blizzard that never lets up under a low white sky, and a reef frozen into what blows through it. And what one sees under the ice, which is next to nothing (`drowned`).
     Air      what every surface there shares: the sky in one small picture, the haze that is that same sky, and a page of cracks and frost
     iceMaterial, seaMaterial, paneMaterial, starMaterial, flakeMaterial, domeMaterial
   The sky is painted once. Everything that reflects it or fades into it reads that picture, so there is no seam between them. */
import * as THREE from 'three';
import { GL_TRACK, TRACK } from './furrows';
import { SUN, TIME } from './textures';
import type { Making } from './making';
import type { ShaderPatch } from './types';

/** How high the sea is. Far over the clouds of the rest of the map, so that there is room to go down under it. */
export const SEA = 240;
/** How many hidden eyes, arms and so on the shadow under the ice is drawn from: metres across of the picture of it. */
export const SHADE = 460;

const sun = `vec3(${SUN.toArray().map(v => v.toFixed(5)).join(',')})`;
/** A whole number of steps goes once round the page, so that it can be laid side by side. */
const GL_TILE = /* glsl */ `
  float hT(vec2 p, float n){ p = mod(p, n); p = fract(p * vec2(.1031, .1130) + .117); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.71); }
  float nT(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hT(i, n), hT(i + vec2(1, 0), n), f.x), mix(hT(i + vec2(0, 1), n), hT(i + vec2(1, 1), n), f.x), f.y); }
  float fT(vec2 uv, float n, int o){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 7; i++) { if (i >= o) break; s += a * nT(uv * n + float(i) * 7.3, n); t += a; n *= 2.; a *= .55; } return s / t; }
  // how far it is to the nearest wall between two cells
  float wT(vec2 uv, float n){ vec2 p = uv * n, i = floor(p), f = p - i, near = vec2(0.); float d = 9.;
    for (int k = 0; k < 9; k++) { vec2 g = vec2(float(k % 3) - 1., float(k / 3) - 1.), c = i + g, r = g + vec2(hT(c, n), hT(c + 17.3, n)) - f; float q = dot(r, r); if (q < d) { d = q; near = r; } }
    d = 9.; for (int k = 0; k < 25; k++) { vec2 g = vec2(float(k % 5) - 2., float(k / 5) - 2.), c = i + g, r = g + vec2(hT(c, n), hT(c + 17.3, n)) - f; if (dot(r - near, r - near) > 1e-5) d = min(d, dot(.5 * (r + near), normalize(r - near))); } return d; }
`;
/** What the sky is, painted into a round picture with the top of it in the middle: one ceiling of storm cloud, white where it is thin, with the day somewhere behind it. */
const GL_STORM = /* glsl */ `
  float hI(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float nI(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hI(i), hI(i + vec3(1, 0, 0)), f.x), mix(hI(i + vec3(0, 1, 0)), hI(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hI(i + vec3(0, 0, 1)), hI(i + vec3(1, 0, 1)), f.x), mix(hI(i + vec3(0, 1, 1)), hI(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fI(vec3 p, int o){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 6; i++) { if (i >= o) break; s += a * nI(p); t += a; p = p * 2.03 + 5.1; a *= .52; } return s / t; }
  const vec3 TO = ${sun};
  vec3 stormy(vec3 d){
    float h = max(d.y, 0.), a = max(dot(d, TO), 0.); vec2 p = d.xz / (h + .20); // a ceiling, that comes down toward the far edge
    vec3 q = vec3(p * vec2(.50, .72), 1.7);
    vec2 w = vec2(fI(q + 3.1, 4), fI(q + 11.7, 4)) - .5; w += (vec2(fI(q * 2.1 + vec3(w * 3., 4.), 3), fI(q * 2.1 + vec3(w * 3., 9.), 3)) - .5) * .5;
    float n = fI(vec3(p * vec2(.85, 1.25) + w * 1.5, 5.), 6), m = fI(vec3(p * vec2(.85, 1.25) + w * 1.5 + normalize(TO.xz) * .26, 5.), 5), lit = clamp((n - m) * 3. + .5, 0., 1.);
    vec3 c = mix(vec3(.20, .235, .29), vec3(.62, .675, .74), clamp(smoothstep(.62, .34, n) * .75 + lit * .42 - .10, 0., 1.)); c *= mix(1., .80, smoothstep(.25, .95, h));
    c = mix(vec3(.56, .615, .675), c, smoothstep(.02, .36, h + (n - .5) * .16));
    return c + vec3(.24, .22, .18) * pow(a, 6.) * (.25 + .75 * smoothstep(.6, .36, n));
  }
`;
/** What the fight and the thaw change for everything there. `uFree`: how far the sky has come free, how black the octopus has made it, and how wide the light of day is on the water.
    `uPools`: where the sun comes down through the ink on a patch of open water, how wide that is, and how much light there is in it. In the end they are as wide as the sea. */
const GL_FREE = /* glsl */ `
  uniform vec4 uFree, uPools[4]; const vec3 TOSUN = ${sun}, SHAFT = vec3(-.19, 1., -.29);
  vec3 sunny(vec3 d){ float h = max(d.y, 0.), a = max(dot(d, TOSUN), 0.); vec3 c = mix(vec3(.60, .80, .86), vec3(.07, .30, .62), pow(smoothstep(0., .8, h), .65)); c = mix(c, vec3(1.02, .78, .56), .62 * pow(a, 5.) * (1. - .5 * h)); return c + vec3(1.1, .78, .45) * pow(a, 40.) * .7; }
  float shaft(vec3 p, int i){ vec4 h = uPools[i]; if (h.z <= 0.) return 0.; vec2 q = p.xz - h.xy - SHAFT.xz * (p.y - ${SEA.toFixed(1)}); return smoothstep(h.z * 1.35, h.z * .75, length(q)) * h.w; }
  // it is as black as the inside of the beast: what is near the ship, what stands in the sun, and what has a light of its own
  vec3 inked(vec3 c, vec3 p, vec3 ship){ float lit = .018 + .62 * exp(-length(p - ship) * .034); for (int i = 0; i < 4; i++) lit += shaft(p, i); vec3 own = max(c - 1.15, 0.) * 1.15; return mix(c, min(c, vec3(1.15)) * vec3(.86, .88, 1.) * min(lit, 1.) + own, uFree.y); }
`;
/** Down in the water, which is nearly black: what there is of a thing by the ship's lamp and under a hole, and the ink before it, `b` being how thick that is there.
    `uHoles` are the two nearest cracks: where, how wide, and how far open (half is as broken as it gets before it goes), `uLure` whether a crystal is down there. */
const GL_DROWN = /* glsl */ `
  uniform vec4 uDeep, uHoles[2]; uniform vec3 uLamp, uLampAt; ${GL_FREE}
  // and once it is free, it is as clear as the air
  vec3 clear(vec3 c, vec3 p){
    vec3 v = p - cameraPosition; float l = length(v); v /= max(l, .01); float deep = max(${SEA.toFixed(1)} - p.y, 0.), cam = max(${SEA.toFixed(1)} - cameraPosition.y, 0.), lit = smoothstep(75., 12., length(p - uLampAt));
    // red is the first to go, but the ship brings its own light
    c = min(c, vec3(1.5)) * exp(-(deep * .8 + l * .45) * vec3(.0185, .0052, .0026) * (1. - .75 * lit));
    vec3 far = mix(vec3(.006, .075, .21), vec3(.04, .43, .62), smoothstep(-.55, .75, v.y)) * mix(.28, 1., exp(-cam * .0125)) + vec3(.20, .27, .20) * pow(max(dot(v, TOSUN), 0.), 5.) * exp(-cam * .02);
    return mix(c, far, 1. - exp(-l * .0040 - l * l * .0000045));
  }
  vec3 drowned(vec3 c, vec3 p, float b){
    vec3 was = c, v = p - cameraPosition, d = p - uLampAt; float l = length(v), m = length(d), cone = smoothstep(.66, .965, dot(uLamp, d / max(m, .01))); v /= max(l, .01);
    float lamp = (cone * 2.1 + .5 * smoothstep(40., 4., m)) * exp(-m * .0125) + .045, hole = 0.; for (int i = 0; i < 2; i++) hole += smoothstep(.55, 1., uHoles[i].w) * exp(-length(p.xz - uHoles[i].xy) / 27.) * exp(-max(${SEA.toFixed(1)} - p.y, 0.) / 38.);
    vec3 own = max(c - 1.15, 0.); c = min(c, vec3(1.15)) * (vec3(.66, .90, 1.) * lamp + vec3(.42, .78, .86) * hole) + own;
    vec3 ink = (vec3(.0030, .0105, .0155) + vec3(.011, .034, .040) * max(v.y, 0.) * max(v.y, 0.) + vec3(.020, .034, .037) * pow(max(dot(uLamp, v), 0.), 9.)) * (1.45 - 1.1 * b); c = mix(c, ink, 1. - exp(-l * (.0040 + .0165 * b)));
    // daylight that comes down through a hole: how near to the middle of it one looks past
    for (int i = 0; i < 2; i++) { if (uHoles[i].w < .56) continue; vec2 h = uHoles[i].xy - cameraPosition.xz; float t = clamp(dot(h, v.xz) / max(dot(v.xz, v.xz), .0004), 0., l), d = length(h - v.xz * t), y = ${SEA.toFixed(1)} - cameraPosition.y - v.y * t; c += vec3(.050, .125, .140) * smoothstep(.55, 1., uHoles[i].w) * exp(-d * d / 190.) * exp(-max(y, 0.) / 26.) * exp(-t * .0085) * (1.1 - .7 * b); }
    return uFree.x > 0. ? mix(c, clear(was, p), uFree.x) : c;
  }
  // ice that is cracked through already: spokes that wander, and rings between them
  float crazed(vec2 q, float R, sampler2D page){ float r = length(q); if (r > R * 1.5) return 0.; float n = texture2D(page, q * .021).r - .5, a = (atan(q.y, q.x) / 6.28318 + .5) * 15. + n * 3.4, c = fract(sin(floor(mod(a, 15.)) * 91.7) * 4375.5); float d = abs(fract(a) - .5) * r * 6.28318 / 15., k = smoothstep(.55, .05, d) * smoothstep(R * (.75 + .7 * c), R * (.55 + .7 * c), r), g = abs(fract((r + n * 9.) / 5.2) - .5) * 5.2; return clamp(k + smoothstep(.42, .05, g) * smoothstep(R * 1.02, R * .5, r) * step(.34, fract(c * 7.)) * .8, 0., 1.); }
`;
/** Where in the picture of the sky a direction is, and the haze. `skyAt(d, lod)` reads it softer the higher `lod`. The haze is snow on the wind: it comes in sheets, one thicker than
    the other, that cross whatever is behind them. `uWind` is how far they have been blown, how hard it blows, and how much ink there is overhead. */
export const GL_AIRY = /* glsl */ `
  uniform sampler2D uSky, uDrift; uniform float uHaze; uniform vec4 uWind; ${GL_DROWN}
  vec3 skyAt(vec3 d, float lod){ d.y = max(abs(d.y), .0); vec3 c = textureLod(uSky, d.xz / (1. + d.y) * .5 + .5, lod).rgb; c = mix(c, c * vec3(.24, .17, .34), uWind.w * (.55 + .45 * smoothstep(.0, .5, d.y))); return uFree.x > 0. ? mix(c, sunny(d), uFree.x) : c; }
  float sheets(vec3 p){ vec2 q = vec2(p.x + p.y * .5, p.z * .6 + p.y * .8); return textureLod(uDrift, (q - uWind.xy) * .0037, 2.).r * .62 + textureLod(uDrift, (q - uWind.xy * 1.45) * vec2(.0101, .0083) + .4, 2.).r * .38; }
  vec3 hazed(vec3 c, vec3 p){
    if (uDeep.x > .5) return drowned(c, p, smoothstep(.36, .64, textureLod(uDrift, p.xz * .0052 + vec2(p.y * .0071, uDeep.y), 1.).r));
    vec3 v = p - cameraPosition; float l = length(v); v /= l; float g = smoothstep(.34, .66, sheets(p) * .5 + sheets(cameraPosition + v * min(l * .5, 90.)) * .5), k = l * uHaze * mix(mix(.66, 1.42, g * uWind.z + .4 * (1. - uWind.z)), .17, uFree.x); k = 1. - exp(-k * k * sqrt(k)); v.y = max(v.y, .03);
    c = mix(c, skyAt(normalize(v), 4.) * mix(.92 + .16 * g, 1., uFree.x), k); return uFree.y > 0. ? inked(c, p, uLampAt) : c; }
`;
/** Puts the air of this place before something lit, and snow and frost on it if it has stood there for long. */
export const aired =
  (air: Air, frost = 0): ShaderPatch =>
  sh => {
    Object.assign(sh.uniforms, { uSky: air.u.uSky, uDrift: air.u.uDrift, uWind: air.u.uWind, uDeep: air.u.uDeep, uHoles: air.u.uHoles, uLamp: air.u.uLamp, uLampAt: air.u.uLampAt, uFree: air.u.uFree, uPools: air.u.uPools, uHaze: air.u.uHaze, uPage: air.u.uPage });
    sh.fragmentShader = `${GL_AIRY}\nuniform sampler2D uPage;\n${sh.fragmentShader.replace(
      '#include <fog_fragment>',
      `${
        frost
          ? `{
        #ifdef FLAT_SHADED
        vec3 fN = normalize(cross(dFdx(vPatW), dFdy(vPatW)));
        #else
        vec3 fN = inverseTransformDirection(normalize(vNormal), viewMatrix);
        #endif
        vec3 fA = abs(fN); float fr = texture2D(uPage, vPatW.xz * .021).r * fA.y + texture2D(uPage, vPatW.zy * .021).r * fA.x + texture2D(uPage, vPatW.xy * .021).r * fA.z; fr /= fA.x + fA.y + fA.z;
        float sn = smoothstep(.30, .70, fN.y + (fr - .5) * .9), ho = smoothstep(.50, .66, fr + smoothstep(${(SEA + 26).toFixed(1)}, ${SEA.toFixed(1)}, vPatW.y) * .34) * .62; gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.30, .43, .55) * (.55 + .6 * fr), ho * ${frost.toFixed(2)}); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.58, .64, .76), sn * ${frost.toFixed(2)}); }`
          : ''
      } gl_FragColor.rgb = hazed(gl_FragColor.rgb, vPatW);`,
    )}`;
  };
/** What `deep` metres of clear water make of a colour, looked at from the air. */
const GL_TINT = 'vec3 tinted(vec3 c, float deep){ return c * exp(-deep * vec3(.125, .024, .017)) + vec3(.0, .115, .245) * (1. - exp(-deep * .042)); }';
/** What is under the ice, seen from above it: `sunk` gives a thing there its light, what there is of it, and the colour of the water before it. `woken` is how near a low ship is. */
const GL_SUNK = /* glsl */ `
  ${GL_TINT}
  const vec3 DEEP = vec3(.006, .070, .105);
  float dimmed(vec3 o){ vec3 v = o - cameraPosition; float d = max(${SEA.toFixed(1)} - o.y, 0.); return exp(-d / clamp(-normalize(v).y, .30, 1.) * mix(.017, .0085, uFree.x)); }
  float woken(vec3 o){ return smoothstep(44., 6., length(o.xz - uShip.xz)) * smoothstep(46., 6., uShip.y - ${SEA.toFixed(1)}) * uShip.w; }
  vec3 sunk(vec3 c, vec3 o, vec3 n, vec3 glow){
    if (uFree.x > .99) {
      float deep = max(${SEA.toFixed(1)} - o.y, 0.), w = texture2D(uPage, o.xz * .021 + uTime * .008).r - texture2D(uPage, o.xz * .027 - uTime * .007).r, net = smoothstep(.085, .0, abs(w)) * max(n.y * .8 + .2, 0.) * exp(-deep * .022);
      c *= mix(vec3(.26, .42, .56), vec3(.80, .98, 1.02), n.y * .5 + .5) * mix(.35, 1., exp(-deep * .016)) + vec3(1.05, .98, .74) * max(dot(n, TOSUN) * .7 + .3, 0.) * exp(-deep * .014) * .62 + vec3(1.15, 1.10, .85) * net; c += glow;
      return uDeep.x > .5 ? clear(c, o) : tinted(c, deep * (.55 + .45 / clamp(-normalize(o - cameraPosition).y, .35, 1.)));
    }
    if (uDeep.x > .5) { float f = texture2D(uPage, o.xz * .09 + o.y * .05).r; c = mix(mix(vec3(dot(c, vec3(.33))), c, .5) * .8, vec3(.62, .76, .82), smoothstep(.25, .85, n.y + (f - .5) * 1.2) * .72); return drowned(c * (.55 + .6 * max(dot(n, normalize(uLampAt - o)), 0.)), o, smoothstep(.36, .64, textureLod(uPage, o.xz * .0052 + vec2(o.y * .0071, uDeep.y), 1.).r)); }
    float a = texture2D(uPage, o.xz * .016 + uTime * .006).r - texture2D(uPage, o.xz * .016 * 1.3 - uTime * .005).r, net = smoothstep(.10, .0, abs(a)) * max(n.y, 0.);
    vec3 l = mix(vec3(.10, .22, .30), vec3(.95, 1.25, 1.25), n.y * .5 + .5) + vec3(.35, .60, .60) * net;
    return mix(mix(DEEP, vec3(.020, .36, .42), uFree.x), c * mix(l, l * vec3(1.15, 1.08, .92) + vec3(.12), uFree.x) + glow * 1.5, dimmed(o));
  }
`;
export const GL_BELOW = `uniform sampler2D uPage; uniform float uTime; uniform vec4 uShip; ${GL_DROWN} ${GL_SUNK}`;
/** The same for what stands in the free sea with its head out: over the water it has the sun on it, and where the two meet it is wet and has foam about it. */
export const GL_SHORE = /* glsl */ `
  uniform sampler2D uPage; uniform float uTime; uniform vec4 uShip; ${GL_AIRY} ${GL_SUNK}
  vec3 shored(vec3 c, vec3 o, vec3 n, vec3 glow){
    float h = o.y - ${SEA.toFixed(1)}; if (h < -2. || uDeep.x > .5 || uFree.x < .5) return sunk(c, o, n, glow);
    float w = texture2D(uPage, o.xz * .031 + uTime * .01).r, lap = .5 + .35 * sin(uTime * .8 + o.x * .05 + o.z * .07) + (w - .5) * 2.4; vec3 a = c * mix(.55, 1., smoothstep(lap, lap + 1.6, h));
    a *= mix(vec3(.30, .38, .44), vec3(.62, .72, .80), n.y * .5 + .5) + vec3(1.30, .98, .64) * max(dot(n, TOSUN), 0.) + vec3(.20, .16, .10) * max(n.y, 0.); a = mix(a, vec3(.92, .97, .96), smoothstep(.75, .1, abs(h - lap)) * .75 * smoothstep(.9, .2, smoothstep(.86, .97, n.y) * smoothstep(.62, .46, texture2D(uPage, o.xz * .083 - uTime * .013).r)));
    a = hazed(a + glow, o); return h > 0. ? a : mix(sunk(c, o, n, glow), a, h * .5 + 1.);
  }
`;
const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export class Air {
  readonly sky: THREE.WebGLRenderTarget;
  readonly page: THREE.WebGLRenderTarget;
  /** Which way the page slopes, to light it by: lumps and cracks in red and green, fine frost in blue and alpha. */
  readonly tilt: THREE.WebGLRenderTarget;
  /** What lies under the ice: how dark in red, its eyes in green. kraken.ts draws it. */
  readonly under: THREE.WebGLRenderTarget;
  readonly u: {
    uTime: { value: number };
    uSky: { value: THREE.Texture };
    uPage: { value: THREE.Texture };
    uTilt: { value: THREE.Texture };
    uHaze: { value: number };
    /** The page again, for the sheets of snow. */
    uDrift: { value: THREE.Texture };
    uWind: { value: THREE.Vector4 };
    /** Whether the lens is under the ice, and how far the ink there has drifted. */
    uDeep: { value: THREE.Vector4 };
    /** The hole that the octopus has broken last: where, and how wide. */
    uGap: { value: THREE.Vector4 };
    uHoles: { value: [THREE.Vector4, THREE.Vector4] };
    uLure: { value: THREE.Vector2 };
    uLamp: { value: THREE.Vector3 };
    uLampAt: { value: THREE.Vector3 };
    uUnder: { value: THREE.Texture };
    /** The middle of that picture in the world, and how much of a shadow there is. */
    uUnderAt: { value: THREE.Vector3 };
    /** Where the ship is, for its own light and shade on the ice, and how near. */
    uShip: { value: THREE.Vector4 };
    /** How free it all is, and the patches of sun on open water: see GL_FREE. */
    uFree: { value: THREE.Vector4 };
    uPools: { value: [THREE.Vector4, THREE.Vector4, THREE.Vector4, THREE.Vector4] };
    /** The free reef from above: how deep it is in red, and how much of it is reef in green; and where that picture lies. lagoon.ts fills both in. */
    uChart: { value: THREE.Texture | null };
    uChartAt: { value: THREE.Vector4 };
  };
  /** The light of it, for metal. */
  env: THREE.Texture | null = null;
  /** And once the sun is out. */
  warm: THREE.Texture | null = null;
  constructor() {
    const like = (size: number, type: THREE.TextureDataType, wrap: THREE.Wrapping) =>
      new THREE.WebGLRenderTarget(size, size, { type, wrapS: wrap, wrapT: wrap, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.sky = like(1024, THREE.HalfFloatType, THREE.ClampToEdgeWrapping);
    this.page = like(1024, THREE.UnsignedByteType, THREE.RepeatWrapping);
    this.page.texture.anisotropy = 4;
    this.tilt = like(1024, THREE.UnsignedByteType, THREE.RepeatWrapping);
    this.under = like(256, THREE.UnsignedByteType, THREE.ClampToEdgeWrapping);
    this.u = {
      uTime: TIME,
      uSky: { value: this.sky.texture },
      uPage: { value: this.page.texture },
      uTilt: { value: this.tilt.texture },
      uHaze: { value: 0.0027 },
      uDrift: { value: this.page.texture },
      uWind: { value: new THREE.Vector4(0, 0, 1, 0) },
      uDeep: { value: new THREE.Vector4(0, 0, 0, 0) },
      uGap: { value: new THREE.Vector4(0, 0, 0, 0) },
      uHoles: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
      uLure: { value: new THREE.Vector2(0, 0) },
      uLamp: { value: new THREE.Vector3(0, 0, -1) },
      uLampAt: { value: new THREE.Vector3(0, -1e4, 0) },
      uUnder: { value: this.under.texture },
      uUnderAt: { value: new THREE.Vector3(0, 0, 0) },
      uShip: { value: new THREE.Vector4(0, 0, 0, 0) },
      uFree: { value: new THREE.Vector4(0, 0, 0, 0) },
      uPools: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
      uChart: { value: null },
      uChartAt: { value: new THREE.Vector4() },
    };
  }
  /** Paints both pictures, a strip at a time. */
  *paint(gl: THREE.WebGLRenderer): Making<void> {
    const cam = new THREE.Camera(),
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)),
      sc = new THREE.Scene();
    quad.frustumCulled = false;
    sc.add(quad);
    const { page } = this;
    const job = function* (rt: THREE.WebGLRenderTarget, fragmentShader: string): Making<void> {
      const mat = new THREE.ShaderMaterial({ uniforms: { uPage: { value: rt === page ? null : page.texture } }, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false }),
        n = 8;
      quad.material = mat;
      rt.scissorTest = true;
      for (let i = 0; i < n; i++) {
        const was = gl.getRenderTarget(),
          auto = gl.autoClear;
        rt.scissor.set(0, (rt.height / n) * i, rt.width, rt.height / n);
        rt.texture.generateMipmaps = i === n - 1;
        gl.autoClear = false;
        gl.setRenderTarget(rt);
        gl.render(sc, cam);
        gl.setRenderTarget(was);
        gl.autoClear = auto;
        yield 'wait';
      }
      rt.scissorTest = false;
      mat.dispose();
    };
    yield* job(this.sky, `varying vec2 vUv; ${GL_STORM} void main(){ vec2 q = vUv * 2. - 1.; float r = dot(q, q); r = min(r, 1.); vec3 d = vec3(2. * q, 1. - r) / (1. + r); gl_FragColor = vec4(stormy(normalize(d.xzy)), 1.); }`);
    // red: lumps. green: cracks. blue: frost, as fine as grains. alpha: long veins
    yield* job(
      this.page,
      `varying vec2 vUv; ${GL_TILE} void main(){
        float n = fT(vUv, 5., 7), m = fT(vUv + .37, 9., 5); vec2 w = vUv + (vec2(m, fT(vUv + .71, 9., 5)) - .5) * .045;
        float a = wT(w, 4.), b = wT(w + .31, 11.), c = wT(w + .17, 27.), q = fT(vUv + .5, 5., 4), on = smoothstep(.47, .62, q), cr = max(max(smoothstep(.006 + .022 * fT(vUv + .2, 7., 3), .0, a) * smoothstep(.34, .54, fT(vUv + .83, 6., 3)), smoothstep(.030, .0, b) * .55 * on), smoothstep(.04, .0, c) * .30 * smoothstep(.56, .68, q));
        float fr = fT(vUv, 64., 4), ve = abs(fT(w * vec2(1., 1.) + .13, 4., 6) - .5); gl_FragColor = vec4(n, cr, fr, smoothstep(.035, .0, ve));
      }`,
    );
    yield* job(
      this.tilt,
      `varying vec2 vUv; uniform sampler2D uPage; float h(vec2 o){ vec4 t = texture2D(uPage, vUv + o / 1024.); return t.r * 9. - t.g * .55; } float g(vec2 o){ return texture2D(uPage, vUv + o / 1024.).b; }
        void main(){ gl_FragColor = vec4(vec2(h(vec2(1.5, 0.)) - h(vec2(-1.5, 0.)), h(vec2(0., 1.5)) - h(vec2(0., -1.5))) * 1.6 + .5, vec2(g(vec2(1., 0.)) - g(vec2(-1., 0.)), g(vec2(0., 1.)) - g(vec2(0., -1.))) * 1.4 + .5); }`,
    );
    quad.geometry.dispose();
  }
  /** The light that metal and stone there throw back. All in one go, so it waits until nothing on the screen is moving. */
  reflect(gl: THREE.WebGLRenderer, free = false) {
    const had = free ? this.warm : this.env;
    if (had) return had;
    const was = this.u.uFree.value.x;
    this.u.uFree.value.x = +free;
    const pm = new THREE.PMREMGenerator(gl),
      sc = new THREE.Scene(),
      d = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), domeMaterial(this, false));
    d.frustumCulled = false;
    sc.add(d);
    const made = pm.fromScene(sc, 0.02, 0.1, 100).texture;
    this[free ? 'warm' : 'env'] = made;
    this.u.uFree.value.x = was;
    pm.dispose();
    return made;
  }
}

/** The sky. Its cloud drives over, and once the octopus is out its ink spreads through it from there (`uWind.w`). */
export const domeMaterial = (air: Air, sea = true) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: air.u,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform float uTime; uniform sampler2D uPage; ${GL_AIRY}
      void main(){
        vec3 d = normalize(vD); if (uDeep.x > .5) { gl_FragColor = vec4(drowned(vec3(0.), cameraPosition + d * 900., .6), 1.); return; } if (d.y < 0.) { d.y = 0.; d = normalize(d); }
        vec2 q = d.xz / (1. + d.y) * .5 + .5, fl = (texture2D(uPage, q * 1.7).rg - vec2(.5, .1)) * .05 + vec2(-.05, .10); float a = fract(uTime * .05), b = fract(a + .5), h = smoothstep(.0, .25, d.y);
        vec3 c = mix(textureLod(uSky, q + fl * (a - .5) * h, 0.).rgb, textureLod(uSky, q + fl * (b - .5) * h, 0.).rgb, abs(a * 2. - 1.));
        // rags of it, lower down and faster
        vec2 p = d.xz / (d.y + .16); float r = texture2D(uPage, p * .085 - uWind.xy * .00035).r * .6 + texture2D(uPage, p * .23 - uWind.xy * .0009).r * .4; c = mix(c, vec3(.60, .655, .71), smoothstep(.50, .74, r) * .55 * smoothstep(.02, .2, d.y));
        // ink, in the folds of it, with the void's own light along its edges
        float i = uWind.w; if (i > 0.) { float n = texture2D(uPage, p * .062 + uTime * .0016).r * .7 + texture2D(uPage, p * .19 - uTime * .002).r * .3, on = smoothstep(.16, .0, n - i * .78) * smoothstep(.0, .14, d.y); 
          // it rolls like a storm, lit from below by the void, whose light runs through it in veins
          vec2 g = p * .11 + vec2(.0016, .0007) * uTime; g += (texture2D(uPage, g * .55 - uTime * .0011).rg - vec2(.5, .1)) * .30; float m = texture2D(uPage, g).r, lit = clamp((m - texture2D(uPage, g + vec2(.018, .012)).r) * 5. + .45, 0., 1.), low = smoothstep(.75, .03, d.y);
          float beat = .5 + .5 * sin(uTime * .7 + m * 14.), vein = texture2D(uPage, g * 1.35 + .21).a * smoothstep(.44, .66, m) * (.25 + .75 * beat * beat);
          vec3 ink = mix(vec3(.010, .005, .022), vec3(.15, .055, .25), smoothstep(.30, .68, m) * (.30 + .70 * lit)) * (.55 + .75 * low) + vec3(.34, .05, .30) * lit * lit * low * .22 + vec3(1.0, .12, .72) * vein * .42;
          c = mix(c * (1. - .55 * i), ink, on); c += vec3(1.1, .10, .62) * smoothstep(.05, .0, abs(n - i * .78 - .05)) * .35 * i * smoothstep(.02, .2, d.y); }
        // where the sun has come through that
        float lump = smoothstep(.35, .65, r);
        for (int j = 0; j < 4; j++) { vec4 h = uPools[j]; if (h.z <= 0. || uFree.x > .99) continue; vec3 to = normalize(vec3(h.x, ${SEA.toFixed(1)}, h.y) + SHAFT * 900. - cameraPosition); float k = max(dot(d, to), 0.); 
          // a hole that the sun has burnt in it, with torn edges that glow, and rags of it drifting across
          float tear = texture2D(uPage, p * .55 + uTime * .006).r * .6 + texture2D(uPage, p * 1.5 - uTime * .004).r * .4, hole = smoothstep(.9915, .9990, k + (tear - .5) * .016);
          c += (mix(vec3(.95, .42, .16), vec3(1.35, 1.12, .78), smoothstep(.45, 1., hole)) * hole * (.55 + .9 * smoothstep(.35, .6, tear)) + vec3(.50, .34, .26) * pow(k, 60.) * (.45 + .9 * lump)) * h.w * (1. - uFree.x); }
        // it goes up in rags, and behind it there is the day
        if (uFree.x > 0.) { float n = texture2D(uPage, p * .045 + .3).r * .65 + texture2D(uPage, p * .15 - uTime * .0012).r * .35, on = smoothstep(n - .06, n + .10, uFree.x * 1.25 - .12), cu = smoothstep(.50, .70, texture2D(uPage, p * .11 + uTime * .0006).r * .62 + texture2D(uPage, p * .34 + uTime * .0011).r * .38) * smoothstep(.015, .12, d.y) * smoothstep(1., .35, d.y); vec3 s = sunny(d); s = mix(s, mix(vec3(.72, .80, .88), vec3(1.10, 1.0, .90), smoothstep(.1, .9, max(dot(d, TOSUN), 0.) * .7 + .3)), cu * .72); s += vec3(3.2, 2.5, 1.6) * smoothstep(.99935, .99965, max(dot(d, TOSUN), 0.)); c = mix(c, s, on); }
        if (uFree.y > 0.) c = mix(c, vec3(.004, .003, .010) + c * .012, uFree.y);
        gl_FragColor = vec4(${sea ? 'c' : 'vD.y < 0. ? vec3(.10, .15, .18) : c'}, 1.);
      }`,
  });

/* ---- ice ---- */
export const GL_ICE = /* glsl */ `
  uniform sampler2D uPage, uTilt; uniform float uTime; uniform vec4 uShip;
  // the page laid on from three sides
  vec4 laid(vec3 p, vec3 w, float s){ return texture2D(uPage, p.zy * s) * w.x + texture2D(uPage, p.xz * s + .37) * w.y + texture2D(uPage, p.xy * s + .71) * w.z; }
  // what was alive there, under its glaze: brain coral in folds, polyps close together, sponge. Each block has two colours of its own
  const vec3 LEE = vec3(-.62, .05, -.78);
  vec3 tone(float h){ h = fract(h) * 5.; return h < 1. ? vec3(.50, .15, .19) : h < 2. ? vec3(.50, .29, .09) : h < 3. ? vec3(.27, .13, .36) : h < 4. ? vec3(.07, .32, .30) : vec3(.48, .42, .30); }
  vec3 reefed(vec3 p, vec3 w, float by, out float fold){
    float n = laid(p, w, .0115).r, m = laid(p + 40., w, .017).r, f = laid(p, w, .047).b; float line = abs(fract(n * 17. + m * 5.) - .5) * 2., pit = smoothstep(.30, .66, laid(p + 9., w, .13).r);
    float kind = smoothstep(.40, .52, laid(p + 77., w, .0047).r); fold = mix(smoothstep(.10, .80, line), pit, kind); vec3 c = mix(tone(by), tone(by * 3.7 + .31), smoothstep(.42, .60, m)); return c * (.36 + .90 * fold) * (.8 + .4 * f);
  }
  // n faces out, p is the spot in the ice's own space and o in the world, open how much sky it sees, thin how little ice is behind it, clear how clean it is
  vec3 iced(vec3 p, vec3 n, vec3 ln, vec3 lv, mat3 turned, vec3 o, float open, float thin, float clear, float glow, float own){
    vec3 w = pow(abs(ln), vec3(4.)); w /= w.x + w.y + w.z;
    vec3 V = normalize(cameraPosition - o); float near = smoothstep(420., 60., length(cameraPosition - o));
    vec4 a = laid(p, w, .0125), b = laid(p, w, .052);
    // lumps, by how the page changes along the surface
    vec4 tx = texture2D(uTilt, p.zy * .03) - .5, ty = texture2D(uTilt, p.xz * .03 + .37) - .5, tz = texture2D(uTilt, p.xy * .03 + .71) - .5; vec2 bx = tx.xy + tx.zw * .35, by = ty.xy + ty.zw * .35, bz = tz.xy + tz.zw * .35;
    vec3 g = vec3(0., bx.y, bx.x) * w.x + vec3(by.x, 0., by.y) * w.y + vec3(bz.x, bz.y, 0.) * w.z; vec3 N = normalize(n - turned * g * 1.5 * mix(.45, 1., near));
    float nv = clamp(dot(N, V), 0., 1.), F = pow(1. - nv, 4.);
    // what is inside it, seen past its skin: cracks at two depths, which slide as one goes by
    vec3 r = lv / max(.35, abs(dot(lv, ln))); float in1 = laid(p + r * 3., w, .021).g, in2 = laid(p + r * 8.5 + 30., w, .0135).a;
    float top = smoothstep(.30, .62, N.y + (a.r - .5) * .8 + (b.r - .5) * .35 + .08), blown = smoothstep(.30, .95, dot(N, LEE) + (a.r - .5) * 1.3 + (b.r - .5) * .7) * smoothstep(2., 1., clear), rime = clamp(smoothstep(.52, .76, a.r * .55 + b.r * .5 + thin * .10 - clear * .16) * .8 + blown, 0., 1.);
    float facet = dot(n, normalize(vec3(-.55, .45, .35))) * .5 + .5; vec3 deep = mix(vec3(.014, .045, .066), vec3(.090, .255, .305), clamp(smoothstep(.25, .8, a.r) * .22 + thin * .40 + facet * facet * .62 - .08, 0., 1.));
    float fold; vec3 coral = reefed(p + r * 1.6, w, own, fold); float bare = smoothstep(.36, .52, a.r * .55 + b.r * .25 + .10 - thin * .10 - clear * .10); deep = mix(deep, coral, bare * .88);
    vec3 c = deep * (.38 + .62 * open) + vec3(.20, .42, .50) * (in1 * .42 * smoothstep(.34, .62, a.r + .06) + in2 * .30) * (.3 + .7 * open) * (1. - rime * .7);
    // the light from behind: day, from no one place
    float back = pow(max(dot(-V, ${sun}), 0.), 3.); c += thin * (vec3(.10, .30, .34) * .5 + vec3(.30, .36, .36) * back * .5) * (.35 + .65 * open) * (1. - bare * .6);
    vec3 amb = mix(vec3(.20, .26, .31), vec3(.70, .76, .82), smoothstep(-.75, .95, N.y)) * (.14 + .86 * open);
    float s = max(dot(N, ${sun}), 0.); vec3 light = amb + vec3(.34, .33, .30) * s * open;
    vec3 snow = vec3(.90, .94, 1.) * light * (.86 + .3 * b.b);
    c = mix(c, snow * vec3(.86, .94, 1.), rime * .78);
    c = mix(c, snow * 1.14, top);
    float crack = b.g * (1. - top) * (.25 + .75 * near) * smoothstep(.40, .58, a.b); c = mix(c, vec3(.62, .84, .92) * light * 1.25, crack * .55);
    vec3 R = reflect(-V, N); R.y = abs(R.y); float gloss = (1. - top) * (1. - rime * .75);
    c += skyAt(R, 2.5) * (.05 + .95 * F) * gloss * .85 * (.3 + .7 * open);
    c += vec3(.16, .62, .78) * glow * (.35 + .65 * in1 + F);
    // the ship's own light on it
    float sh = length(uShip.xyz - o); c += vec3(.95, .80, .55) * (.5 + .5 * dot(N, normalize(uShip.xyz - o))) * uShip.w * smoothstep(26., 2., sh) * .20;
    return c;
  }
`;
export const iceMaterial = (air: Air) => {
  const m = new THREE.ShaderMaterial({
    uniforms: air.u,
    vertexShader: /* glsl */ `
      attribute vec2 aIce; attribute vec4 aHow; varying vec3 vP, vL, vN, vO, vV; varying vec2 vI; varying vec4 vH; varying mat3 vT;
      void main(){
        mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); mat3 r = mat3(m) / aHow.w; vP = position * aHow.w + aHow.z * 311.; vL = normal; vN = r * normal; vO = w.xyz; vV = (vO - cameraPosition) * r; vI = aIce; vH = aHow; vT = r;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vL, vN, vO, vV; varying vec2 vI; varying vec4 vH; varying mat3 vT; ${GL_AIRY} ${GL_ICE}
      void main(){
        float sea = smoothstep(${(SEA - 1).toFixed(1)}, ${(SEA + 16).toFixed(1)}, vO.y);
        vec3 fn = normalize(cross(dFdx(vO), dFdy(vO))); fn *= sign(dot(fn, cameraPosition - vO)); vec3 sn = normalize(vN); fn = normalize(mix(sn, fn, .8 * smoothstep(-.2, .5, dot(fn, sn))));
        vec3 c = iced(vP, fn, normalize(vL), normalize(vV), vT, vO, clamp(vI.x, 0., 1.) * mix(.55, 1., sea), clamp(vI.y, 0., 1.), vH.x, vH.y, vH.z);
        if (vO.y < ${SEA.toFixed(1)} && uDeep.x < .5) c = mix(vec3(.006, .070, .105), c * .8 + vec3(.0, .05, .06), exp((vO.y - ${SEA.toFixed(1)}) / clamp(normalize(cameraPosition - vO).y, .22, 1.) * .05));
        gl_FragColor = vec4(hazed(c, vO), 1.);
      }`,
  });
  m.userData.holds = true;
  return m;
};

/* ---- the sea ---- */
/** How far the middle of the way is from x = 0 at some z. The same sum as `middle` in icefield.ts. */
export const GL_WAY = (from: string, sum: string) => `float wayX(float z){ float s = ${from} - z; return ${sum}; }`;
export const seaMaterial = (air: Air, way: string, arena: THREE.Vector3, ring: THREE.Vector3) =>
  new THREE.ShaderMaterial({
    // it lets the reef through where the ice is clear, and is drawn before anything else one can see through
    transparent: true,
    uniforms: { ...air.u, ...TRACK, uArena: { value: arena }, uRing: { value: ring }, uGone: { value: 0 } },
    vertexShader: 'varying vec3 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vO; uniform sampler2D uUnder; uniform vec2 uLure; uniform vec3 uUnderAt, uArena, uRing; uniform float uGone; ${GL_AIRY} ${GL_TRACK} uniform sampler2D uPage, uTilt, uChart; uniform float uTime; uniform vec4 uShip, uChartAt; ${GL_TINT} ${way}
      float hB(vec2 p){ p = fract(p * vec2(.1031, .1130) + .117); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.71); }
      // the free sea over the reef: it has its colour from how deep it is there, and breaks where the reef comes up
      vec4 lagoon(vec2 p, vec3 v, float far){
        float t = uTime * .022, near = smoothstep(1100., 40., far); vec2 w1 = texture2D(uTilt, p * .0093 + vec2(t, t * .6)).xy - .5, w2 = texture2D(uTilt, p * vec2(.041, .033) - vec2(t * 1.9, t * 1.2)).xy - .5; vec3 N = normalize(vec3((w1 * .55 + w2 * .60) * (.22 + .78 * near), 1.).xzy);
        vec2 at = vec2(p.x - uChartAt.x, uChartAt.y - p.y) * uChartAt.zw; vec3 ch = texture2D(uChart, at + N.xz * .0012).rgb; float y = ch.r * 64. - 56., deep = max(-y, 0.) + .4, a = texture2D(uPage, p * .027 + vec2(t, 0.)).r, b = texture2D(uPage, p * .071 - vec2(0., t * 1.4)).r, r = texture2D(uPage, p * .0127).r, q = texture2D(uPage, p * .047).r;
        vec3 bed = mix(vec3(.96, .90, .70), mix(vec3(.30, .27, .15), vec3(.52, .36, .30), smoothstep(.45, .58, r)) * (.55 + .9 * q), smoothstep(.30, .55, ch.g + (q - .5) * .5)); bed += vec3(.5, .5, .36) * smoothstep(.09, .0, abs(a - b)) * exp(-deep * .07) * near;
        // at a glance it is not looked down into, but through more water
        float c = max(dot(-v, N), 0.), F = .02 + .62 * pow(1. - c, 5.); vec3 R = reflect(v, N); R.y = abs(R.y); vec3 k = mix(tinted(bed, deep * (.8 + .35 * (1. - c))), skyAt(R, 1.5), F); k += vec3(2.3, 1.75, 1.15) * pow(max(dot(R, TOSUN), 0.), 220.);
        // surf: along the edge, in lines that come in from outside, and white all over where there is hardly any water
        float run = fract(deep * .30 + uTime * .11 + (r - .5) * 2.2), line = smoothstep(.55, .95, run) * smoothstep(1., .97, run), rag = smoothstep(.40, .62, a * .6 + b * .5); float foam = ch.g * (smoothstep(3.4, 1.1, deep) * line * (.25 + .75 * rag) + smoothstep(1.1, .4, deep) * smoothstep(.46, .62, a * .6 + b * .5) * .85) + (1. - ch.g) * smoothstep(1.7, .5, deep) * smoothstep(.25, .8, line + rag * .5) * .8; foam = clamp(foam, 0., 1.); k = mix(k, vec3(.93, .98, .97), foam);
        float see = (1. - F) * smoothstep(430., 130., far) * (1. - foam * .9) * .96 * smoothstep(54., 34., deep); return vec4(k, see);
      }
      // open water, and how much of what lies in it comes through
      vec4 water(vec2 p, vec3 v, float far){
        if (uFree.x > .99) return lagoon(p, v, far);
        float t = uTime * .022, near = smoothstep(1400., 60., far); vec2 w1 = texture2D(uTilt, p * .0093 + vec2(t, t * .6)).xy - .5, w2 = texture2D(uTilt, p * vec2(.041, .033) - vec2(t * 1.9, t * 1.2)).xy - .5; vec3 N = normalize(vec3((w1 * .75 + w2 * .55) * (.30 + .70 * near), 1.).xzy);
        float c = max(dot(-v, N), 0.), F = .03 + .90 * pow(1. - c, 5.); vec3 R = reflect(v, N); R.y = abs(R.y); float reef = texture2D(uPage, p * .0019 + .4).r, cr = texture2D(uPage, p * .027 + vec2(t, 0.)).r * .5 + texture2D(uPage, p * .071 - vec2(0., t * 1.4)).r * .5;
        vec3 day = mix(vec3(.010, .25, .34), vec3(.06, .56, .58), smoothstep(.34, .66, reef)), deep = mix(vec3(.006, .060, .085), day, max(uFree.x, .35)); deep += vec3(.04, .14, .12) * smoothstep(.1, .6, cr) * uFree.x;
        vec3 k = mix(deep, skyAt(R, 1.5), F); k += vec3(1.9, 1.45, .95) * pow(max(dot(R, TOSUN), 0.), 180.) * uFree.x + vec3(.55, .62, .60) * smoothstep(.60, .72, cr) * .35; float see = .93 * (1. - F) * smoothstep(620., 200., far) * (1. - .4 * smoothstep(.60, .72, cr)); return vec4(k, see);
      }
      void main(){
        vec2 p = vO.xz; vec3 v = vO - cameraPosition; float far = length(v); v /= far; float cosV = max(-v.y, .001), near = smoothstep(700., 80., far);
        // where the octopus has come up it is broken to pieces, which have jammed
        float rag = (texture2D(uPage, p * .013).r - .5) * 34., hole = uGone > 0. ? smoothstep(uGone, uGone - 5., length(p - uArena.xz) + rag) : 0.; vec2 track = trackAt(p);
        float wet = 0., rim = 0.; for (int i = 0; i < 4; i++) { vec4 h = uPools[i]; if (h.z <= 0.) continue; float e = h.z - length(p - h.xy) - rag * min(1., h.z / 60.) * .5; wet = max(wet, smoothstep(0., 2.5, e)); rim = max(rim, smoothstep(-16., -1., e)); }
        if (wet > .995) { vec4 w = water(p, v, far); w.rgb += vec3(.5, .55, .5) * clamp(track.y, 0., 1.) * .5; float s = length(p - uShip.xz), hi = uShip.y - vO.y; w.rgb *= 1. - .35 * smoothstep(7. + hi * .22, 1., s) * smoothstep(60., 4., hi) * uShip.w; gl_FragColor = vec4(hazed(w.rgb, vO), 1. - w.a); return; }
        vec4 a = texture2D(uPage, p * .0017), b = texture2D(uPage, p * .0071 + .3), d = texture2D(uPage, p * .031);
        // swept clean along the way and all over the ring, and under drifts to both sides
        float off = abs(p.x - wayX(p.y)) / 120., open = max(1. - smoothstep(.45, 1.9, off), smoothstep(430., 250., length(p - uRing.xz)));
        float drift = a.r * .62 + b.r * .38, snow = smoothstep(.405, .47, drift + (d.r - .5) * .16 + (1. - open) * .16 - open * .02) * (1. - hole);
        // through the ice: each layer of cracks deeper than the last
        vec2 r = v.xz / max(cosV, .22); float fine = mix(.4, 1., near);
        float k0 = texture2D(uPage, p * .019).g, k1 = texture2D(uPage, (p + r * 2.2) * .0113 + .2).g, k2 = texture2D(uPage, (p + r * 6.) * .0067 + .6).g, k3 = texture2D(uPage, (p + r * 11.) * .0127 + .8).a;
        // air that froze on its way up: flat bubbles, one over the other
        float bub = 0., some = smoothstep(.47, .60, texture2D(uPage, p * .0083 + .55).r) * smoothstep(170., 30., far);
        if (some > .01) for (int i = 0; i < 3; i++) { float e = float(i); vec2 q = (p + r * (.5 + e * 1.3)) * .21, c = floor(q); float h = hB(c); vec2 m = q - c - .5 - (vec2(h, fract(h * 17.3)) - .5) * .34; float R = (.10 + .26 * fract(h * 7.7)) * (1. - e * .13) * step(.42, fract(h * 31.)), l = length(m); bub = max(bub, (smoothstep(R, R - .05, l) * .5 + smoothstep(.05, .0, abs(l - R + .03)) * .5) * step(.05, R) * (1. - e * .2)); }
        bub *= some;
        float swell = texture2D(uPage, (p + r * 30.) * .0016 + uTime * .0011).r, lit = smoothstep(.30, .74, swell);
        vec3 deep = mix(vec3(.012, .060, .080), vec3(.040, .19, .215), lit);
        // and the one that swims down there
        vec2 q = (p + r * 15. - uUnderAt.xy) / ${SHADE.toFixed(1)}; vec4 un = max(abs(q.x), abs(q.y)) < .5 ? textureLod(uUnder, q + .5, 1.2) * smoothstep(.5, .42, max(abs(q.x), abs(q.y))) : vec4(0.);
        float dark = clamp(un.r * uUnderAt.z, 0., 1.); deep = mix(deep, vec3(.004, .006, .020), dark * .96);
        vec3 ice = deep + vec3(.13, .33, .37) * (k2 * .34 + k3 * .20) * (1. - dark * .75) + vec3(.34, .60, .66) * k1 * .34 * (1. - dark * .5) + vec3(.5, .7, .75) * bub * .5;
        ice += vec3(2.0, .16, 1.05) * un.g * uUnderAt.z;
        { float w1 = texture2D(uPage, p * .043).g, w2 = texture2D(uPage, p * .101 + .4).g; ice += vec3(.62, .80, .86) * (w1 + w2 * .6) * smoothstep(.08, .5, track.y) * .8; }
        ice = mix(ice, vec3(.52, .72, .80) * .62, k0 * .5 * fine);
        { float w3 = texture2D(uPage, p * .0061 + .11).g, w4 = texture2D(uPage, p * .037 + .6).g; ice = mix(ice, vec3(.66, .77, .82), clamp(w3 * .9 + w4 * .55, 0., .85)); }
        vec4 tl = texture2D(uTilt, p * .019) - .5; vec3 N = normalize(vec3(tl.x * .09 + tl.z * .03, 1., tl.y * .09 + tl.w * .03)); vec3 R = reflect(v, N); R.y = abs(R.y);
        float F = .03 + .97 * pow(1. - cosV, 5.); ice = mix(ice, skyAt(R, 1.5), clamp(F, 0., .82));
        // frost has dulled it, in flowers and blooms: nowhere is it a mirror, and nowhere water
        float fro = clamp(smoothstep(.36, .62, texture2D(uPage, p * .0131 + .2).r) * .55 + smoothstep(.45, .7, d.b) * .22 + .10, 0., .8); ice = mix(ice, vec3(.46, .54, .59) * (.72 + .5 * d.b), fro * (1. - dark * .5));
        // how much of the reef comes through: where the ice is black and clear, near enough to look down into it
        float see = (.66 + .32 * smoothstep(.36, .56, texture2D(uPage, p * .0049 + .17).r)) * smoothstep(400., 230., far) * (1. - clamp(F * 1.5, 0., 1.)) * (1. - dark * .97) * (1. - k0 * .6) * (1. - k1 * .4) * (1. - bub * .7) * (1. - fro * .85);
        // drifts: lit from the sky, with their edges blown sharp on one side, and ploughed up where a ship went through
        float n2 = texture2D(uPage, p * .0071 + .3 + vec2(.0035, .0055)).r, rip = texture2D(uPage, p * vec2(.011, .034)).r, cut = trackAt(p + vec2(.9, .7)).x - track.x, slope = clamp(.5 + (b.r - n2) * 3.2 - cut * .9 + (texture2D(uPage, vec2(p.x * .79 + p.y * .61, (p.y * .79 - p.x * .61) * .22) * .05).r - texture2D(uPage, vec2(p.x * .79 + p.y * .61 + .9, (p.y * .79 - p.x * .61) * .22) * .05).r) * 5. * near, 0., 1.);
        vec3 white = mix(vec3(.34, .395, .465), vec3(.74, .79, .84), slope * .75 + (rip - .5) * .5) * (.9 + .2 * d.b) * (1. - dark * .42) * (1. + clamp(track.x, -1., .5) * .35);
        vec3 c = mix(ice, white, snow);
        // snow on the move, in long low snakes that the wind drives over all of it
        { vec2 w = vec2(p.x * .9 - p.y * .32, p.y * .95 + p.x * .3), m = vec2((texture2D(uPage, w * .0021 + uTime * .004).r - .5) * 70., 0.); float s1 = texture2D(uPage, (w + m) * vec2(.0135, .0017) - vec2(0., uTime * .16)).r, s2 = texture2D(uPage, (w + m * 1.4) * vec2(.039, .0052) - vec2(.3, uTime * .34)).r;
          float run = smoothstep(.44, .68, s1 * .62 + s2 * .42) * (.55 + .45 * smoothstep(.40, .62, a.r)); c = mix(c, vec3(.68, .735, .79) * (.9 + .25 * s2), run * .62); see *= 1. - run * .8; }
        see *= 1. - snow;
        // slabs on slabs, tilted every way, with the dark between them
        if (hole > 0.) {
          vec2 g = p * .052; vec2 o = floor(g); float d1 = 9., d2 = 9.; vec2 who = vec2(0.); for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 e = o + vec2(float(i), float(j)), m = e + vec2(hB(e), hB(e + 41.)) * .9 - g; float l = dot(m, m); if (l < d1) { d2 = d1; d1 = l; who = e; } else if (l < d2) d2 = l; }
          float gap = sqrt(d2) - sqrt(d1), h = hB(who + 7.), h2 = hB(who + 19.); vec3 W = normalize(vec3((vec2(h, h2) - .5) * .7 + (tl.xy) * .4, 1.).xzy); float l = clamp(dot(W, normalize(vec3(-.4, .8, .45))), 0., 1.);
          vec3 slab = mix(vec3(.10, .25, .30), vec3(.60, .68, .74), smoothstep(.25, .8, d.r * .5 + h * .6)) * (.35 + .8 * l) * (.8 + .4 * d.b) + vec3(.3, .5, .55) * d.g * .5; slab = mix(slab * .22, slab, smoothstep(.02, .13, gap)); c = mix(c, slab, hole); see *= 1. - hole;
        }
        // where it is cracked through: swept clean, dark below, and white along the cracks. And once it is open, water, with a broken edge
        for (int i = 0; i < 2; i++) { vec4 h = uHoles[i]; vec2 q = p - h.xy; float r = length(q); if (h.z <= 0. || r > h.z * 1.7) continue;
          float w = (texture2D(uPage, p * .045).r - .5) * 7., on = smoothstep(.55, 1., h.w), in1 = smoothstep(h.z, h.z - 1.6, r + w), web = crazed(q, h.z, uPage), hurt = min(h.w * 2., 1.), thin = smoothstep(h.z * 1.5, h.z * .8, r + w);
          vec3 pink = i == 0 ? vec3(uLure.x) : vec3(uLure.y); pink *= vec3(1.5, .12, .85) * (.55 + .45 * sin(uTime * 2.2)) * smoothstep(h.z * 1.1, 0., r);
          vec3 shut = mix(vec3(.010, .050, .064) + pink * .34, vec3(.80, .90, .94), clamp(web * (.62 + .5 * hurt) + .05 * hurt, 0., 1.)) + vec3(.14, .18, .19) * smoothstep(.55, .72, texture2D(uPage, p * .061).r);
          float t = uTime * .05; vec4 w1 = texture2D(uTilt, p * .023 + vec2(t, t * .7)) - .5, w2 = texture2D(uTilt, p * vec2(.057, .041) - vec2(t * .8, t * 1.3)) - .5; vec3 W = normalize(vec3(w1.xy * .9 + w2.xy * .7, 1.).xzy), Q = reflect(v, W); Q.y = abs(Q.y); float Fw = .05 + .9 * pow(1. - max(dot(-v, W), 0.), 5.), rim = in1 * smoothstep(h.z - 1.5, h.z + 1.5, r + w + 3.);
          vec3 wat = vec3(.004, .022, .030) + pink * .30 + skyAt(Q, 1.) * Fw + vec3(.55, .66, .70) * smoothstep(.2, .9, rim) + vec3(.45, .55, .58) * smoothstep(.62, .74, texture2D(uPage, p * .05 + vec2(uTime * .012, 0.)).r);
          c = mix(c, shut, thin * (1. - on)); c = mix(c, mix(vec3(.52, .62, .67) * (.6 + .6 * d.b), wat, in1), on * smoothstep(h.z * 1.25, h.z * 1.05, r + w)); see = mix(see, .55 * in1 * (1. - Fw) * (1. - rim), max(thin * (1. - on), on * in1)); }
        if (rim > 0.) { c = mix(c, vec3(.72, .84, .88) * (.7 + .5 * d.b), rim * .8); see *= 1. - rim; if (wet > 0.) { vec4 w = water(p, v, far); c = mix(c, w.rgb, wet); see = mix(see, w.a, wet); } }
        // the ship: its shade, and its light
        float s = length(p - uShip.xz), hi = uShip.y - vO.y; c *= 1. - .5 * smoothstep(7. + hi * .22, 1., s) * smoothstep(60., 4., hi) * uShip.w; c += vec3(.9, .75, .5) * smoothstep(34., 0., s) * smoothstep(34., 2., hi) * .05 * uShip.w;
        gl_FragColor = vec4(hazed(c, vO), 1. - clamp(see, 0., .95));
      }`,
  });

/* ---- a pane across a gate, grown there by the crystals that are set in it ---- */
export const paneMaterial = (air: Air, holds: THREE.Vector4[]) =>
  new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { ...air.u, uBreak: { value: -1 }, uWay: { value: 1 }, uHold: { value: holds }, uHit: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: /* glsl */ `
      attribute vec3 aMid; attribute float aBy; varying vec3 vP, vO, vN; varying float vBy, vGone; uniform float uBreak, uWay;
      mat3 turn(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y-a.z*s, o*a.z*a.x+a.y*s, o*a.x*a.y+a.z*s, o*a.y*a.y+c, o*a.y*a.z-a.x*s, o*a.z*a.x-a.y*s, o*a.y*a.z+a.x*s, o*a.z*a.z+c); }
      void main(){
        vec3 p = position, n = normal; float t = max(uBreak - length(aMid.xy - vec2(0., 30.)) * .004, 0.); vGone = 0.;
        if (t > 0.) {
          vec3 ax = normalize(vec3(fract(aBy * 7.1) - .5, fract(aBy * 13.7) - .5, fract(aBy * 5.3) - .5) + .01); mat3 m = turn(ax, t * (1.2 + 4. * fract(aBy * 31.)));
          p = m * (p - aMid) + aMid; n = m * n;
          vec3 v = vec3((aMid.x) * (.7 + fract(aBy * 3.3)), (aMid.y - 32.) * .8 + 9. * fract(aBy * 17.), uWay * (26. + 70. * fract(aBy * 23.))); p += v * (1. - exp(-t * 1.7)) / 1.7; p.y -= 13. * t * t; vGone = smoothstep(1.9, 3.1, t);
        }
        vec4 w = modelMatrix * vec4(p, 1.); vP = position; vO = w.xyz; vN = mat3(modelMatrix) * n; vBy = aBy; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vO, vN; varying float vBy, vGone; ${GL_AIRY} uniform sampler2D uPage; uniform float uTime, uBreak; uniform vec4 uHold[3], uHit;
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; float F = pow(1. - clamp(dot(N, V), 0., 1.), 4.);
        vec4 a = texture2D(uPage, vP.xy * .011), b = texture2D(uPage, vP.xy * .037 + .4); float side = smoothstep(.5, .9, abs(normalize(vN).z));
        vec3 c = mix(vec3(.05, .25, .32), vec3(.22, .52, .60), a.r) + vec3(.40, .65, .70) * (b.g * .5 + a.g * .35); float al = .50 + .28 * smoothstep(.4, .7, a.r) + b.g * .3;
        // the void's frost runs out from each crystal along the cracks, and pales when that is gone
        float pink = 0., edge = 0.; for (int i = 0; i < 3; i++) { vec4 h = uHold[i]; if (h.w <= 0.) continue; float d = length(vP.xy - h.xy), run = smoothstep(62., 6., d + (b.r - .5) * 26.); pink += h.z * run * (.06 + max(b.g, a.a * .8) * 1.7) * (.72 + .28 * sin(uTime * 3.1 - d * .22)); edge += h.z * smoothstep(13., 4., d); }
        c += vec3(2.5, .25, 1.25) * pink * .62 + vec3(1.6, .2, .9) * edge * .25; al += pink * .4;
        // and where one has just been broken, it cracks white
        float cr = smoothstep(uHit.z + 2., uHit.z - 10., length(vP.xy - uHit.xy)) * uHit.w; c += vec3(.8, .95, 1.) * cr * (b.g * 1.3 + a.g);
        vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, skyAt(R, 2.), .10 + .75 * F); c += vec3(.35, .6, .68) * (1. - side) * .8; if (uBreak > 0.) c += vec3(.5, .8, .9) * exp(-uBreak * 3.) * .9;
        gl_FragColor = vec4(hazed(c, vO), clamp(al + F * .3 + (1. - side), 0., 1.) * (1. - vGone));
      }`,
  });

/** A star of cracks in the sea, where something has hit it from below. `uAge` is how far it has got, from 0 to 1, `uHot` how near it is to breaking. */
export const starMaterial = (air: Air, by: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...air.u, uAge: { value: 0 }, uHot: { value: 0 }, uBy: { value: by }, uFade: { value: 1 } },
    vertexShader: 'varying vec2 v; varying vec3 vO; void main(){ v = position.xz; vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 v; varying vec3 vO; uniform sampler2D uPage; uniform float uTime, uAge, uHot, uBy, uFade; ${GL_AIRY}
      float h1(float x){ return fract(sin(x * 91.7 + uBy * 7.3) * 4375.5); }
      void main(){
        float r = length(v); if (r > 1. || uAge <= 0.) discard; float a = atan(v.y, v.x) / 6.28318 + .5, n = texture2D(uPage, v * .22 + uBy).r, l = 0.;
        // spokes that wander, and fork further out, with rings between them
        for (int i = 0; i < 2; i++) { float m = i == 0 ? 11. : 23., q = a * m + (n - .5) * (1.6 + r * 2.6) + uBy * 3., c = floor(q), to = (.45 + .55 * h1(mod(c, m))) * uAge; float d = abs(fract(q) - .5) * r * 6.28 / m; l = max(l, smoothstep(.016 * (1.3 - r), .0, d) * step(r, to) * (i == 0 ? 1. : step(.34, r) * .7)); }
        float rg = r + (n - .5) * .16; l = max(l, smoothstep(.010, .0, abs(fract(rg * 4.) - .5) / 4.) * step(r, uAge * .7) * step(.42, texture2D(uPage, v * .4 + .3).r) * .8);
        float pulse = uHot * (.6 + .4 * sin(uTime * 30.)), heart = smoothstep(.55 * uAge, 0., r);
        vec3 c = mix(vec3(.62, .84, .92) * .85, vec3(.75, 1.5, 1.8), pulse) * l; float al = l * .9 + heart * heart * .5 * max(uHot, .15);
        c = mix(c, vec3(.005, .012, .03), (1. - l) * step(.001, heart)); gl_FragColor = vec4(hazed(c, vO), al * uFade);
      }`,
  });

/** The wind: metres a second, from ahead and to the left. */
export const BLOW = new THREE.Vector3(34, -7, 46);
/** Snow, in a box that goes with the lens. It is drawn out along the way it goes by, which is mostly the wind's. `uVel` is how it moves against the lens. */
export function flakes(air: Air, n: number) {
  const g = new THREE.InstancedBufferGeometry(),
    at = new Float32Array(n * 4),
    u = { ...air.u, uSpeck: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uBlown: { value: new THREE.Vector3() }, uMuch: { value: 1 } };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  let s = 7;
  for (let i = 0; i < at.length; i++) at[i] = (s = (s * 16807) % 2147483647) / 2147483647;
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4));
  g.instanceCount = n;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: /* glsl */ `
        attribute vec4 aAt; uniform vec3 uCam, uVel, uBlown; uniform float uTime, uMuch, uSpeck; varying vec2 v; varying float vK;
        void main(){
          vec3 box = vec3(150., 90., 150.), p = aAt.xyz * box + uBlown; p += vec3(sin(uTime * (1.7 + aAt.w) + aAt.y * 40.), sin(uTime * 1.3 + aAt.x * 50.) * .6, 0.) * 1.9; p = mod(p - uCam + box * .5, box) - box * .5; vec3 w = p + uCam;
          vec4 a = viewMatrix * vec4(w, 1.), b = viewMatrix * vec4(w - uVel * .022, 1.); vec2 d = b.xy / max(-b.z, .1) - a.xy / max(-a.z, .1); float l = length(d) * -a.z; d = l > 1e-4 ? normalize(d) : vec2(0., 1.);
          bool cloud = aAt.z > .982 && uSpeck < .5; float s = cloud ? 5. + 6. * aAt.w : .06 + .15 * aAt.w * aAt.w * aAt.w; if (cloud) l = min(l * 2., 9.); vec2 q = d * position.y * (s + min(l, 5.) * .5) + vec2(-d.y, d.x) * position.x * s; a.xy += q; v = position.xy; float far = -a.z; vK = step(aAt.w, uMuch) * smoothstep(3., 9., far) * smoothstep(75., 30., far) * (.35 + .5 * aAt.w); if (cloud) vK = .13 * smoothstep(8., 26., far) * smoothstep(75., 45., far); gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: 'varying vec2 v; varying float vK; uniform float uSpeck; void main(){ float r = dot(v, v); if (r > 1.) discard; gl_FragColor = vec4(mix(vec3(.86, .90, .94), vec3(.10, .17, .19), uSpeck), vK * (1. - r)); }',
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 30;
  return { mesh: m, u };
}
