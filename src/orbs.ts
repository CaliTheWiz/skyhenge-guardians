/* SKYHENGE GUARDIANS / orbs.ts
   What space looks like: worlds you could fall into, their air, and the night behind them. Weather and rock that take a powerful machine
   to draw are painted once, on the way in, onto the six sides of a cube, with the light on them. After that a world costs a phone no more
   than a photograph of it. */
import * as THREE from 'three';
import { BEYOND, GL_BEYOND, GL_SUN } from './afar';
import { GL_NOISE, SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import type { Making } from './making';

export type V3 = readonly [number, number, number];
const v3 = (a: V3) => new THREE.Vector3(...a);
export const GL_FOLD = /* glsl */ `
  vec3 h33(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float gn(vec3 x){
    vec3 i = floor(x), f = fract(x), u = f*f*f*(f*(f*6.-15.)+10.);
    #define G(o) dot(h33(i + o) * 2. - 1., f - o)
    return .5 + .72 * mix(mix(mix(G(vec3(0,0,0)), G(vec3(1,0,0)), u.x), mix(G(vec3(0,1,0)), G(vec3(1,1,0)), u.x), u.y),
                     mix(mix(G(vec3(0,0,1)), G(vec3(1,0,1)), u.x), mix(G(vec3(0,1,1)), G(vec3(1,1,1)), u.x), u.y), u.z);
  }
  float f4(vec3 p){ return gn(p)*.52 + gn(p*2.03+3.1)*.27 + gn(p*4.11+7.7)*.14 + gn(p*8.23+1.9)*.07; }
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
`;
const SEEN = /* glsl */ `varying vec3 vW, vO; void main(){ vO = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const GROUND = /* glsl */ `
  uniform vec3 uSun, uC0, uC1, uC2, uC3, uGlow; uniform float uR, uSeed, uLit; uniform vec4 uStorm[4]; uniform mat3 uTilt; uniform float uSteep, uBand; uniform vec4 uRing; uniform vec3 uAxis;
  varying vec3 vW, vO;
  float ringShade(vec3 w, vec3 c){
    if (uRing.x <= 0.) return 1.;
    float t = dot(c - w, uAxis) / dot(uSun, uAxis); if (t < 0.) return 1.;
    float r = length(w + uSun * t - c); if (r < uRing.x || r > uRing.y) return 1.;
    float k = (r - uRing.x) / (uRing.y - uRing.x);
    return 1. - .75 * smoothstep(0., .05, k) * smoothstep(1., .9, k) * (.35 + .65 * gn(vec3(r / uR * 60., 1., 1.)));
  }
`;
/** Jets of cloud that shear past one another, storms that wind them up, and a low sun raking across it all. */
const GIANT = /* glsl */ `
  float px; vec3 tone;
  vec3 wind(vec3 p){
    for (int i = 0; i < 4; i++) { // each storm turns what is round it, most in the middle
      vec4 s = uStorm[i]; if (s.w <= 0.) continue;
      float d = acos(clamp(dot(p, s.xyz), -1., 1.)) / s.w;
      if (d < 3.) { float a = (6.5 * exp(-d * d * 1.3) + 1.1 * exp(-d * 1.2)) * smoothstep(3., 1.8, d); float c = cos(a), n = sin(a); p = p * c + cross(s.xyz, p) * n + s.xyz * dot(s.xyz, p) * (1. - c); }
    }
    return p;
  }
  float h(vec3 p0){
    vec3 p = wind(p0);
    float jet = sin(p.y * 17. + 2. * gn(p * 2.2)) ;
    p.xz = rot(jet * .09) * p.xz;
    vec3 q = p * vec3(3.4, uBand, 3.4) + uSeed;
    float amp = .62; float pxl = px;
    vec3 w = q;
    w += 1.15 * (vec3(gn(q * .9), gn(q * .9 + 7.), gn(q * .9 + 15.)) - .5);
    w += .62 * (vec3(gn(w * 2.3), gn(w * 2.3 + 5.), gn(w * 2.3 + 11.)) - .5);
    w += .30 * (vec3(gn(w * 5.3), gn(w * 5.3 + 5.), gn(w * 5.3 + 11.)) - .5);
    float a = gn(w), sum = a * .5, fr = 2.1, am = .27;
    float fine = 0.;
    for (int i = 0; i < 4; i++) { // broad curls only: finer ones make it a photograph
      float vis = 1. - smoothstep(.18, .55, fr * 3.6 * pxl); if (vis <= 0.) break;
      float n = gn(w * fr + float(i) * 3.7 + (sum - .4) * 2.2);
      n = i > 1 ? mix(n, 1. - abs(n * 2. - 1.), .45) : n; // finer curls billow
      sum += (n - .5) * am * vis; fine += n * am;
      fr *= 2.07; am *= .54;
    }
    float eye = 0.;
    for (int i = 0; i < 4; i++) { vec4 s = uStorm[i]; if (s.w > 0.) { float d = acos(clamp(dot(p0, s.xyz), -1., 1.)) / s.w; eye += .28 * exp(-pow((d - .42) * 3.2, 2.)) - .42 * exp(-d * d * 26.); } }
    tone = vec3(a, sum + eye, smoothstep(-.6, .9, jet));
    return sum + eye * .8;
  }
  void main(){
    vec3 c = vec3(0.), p = normalize(vO), N = normalize(vW);
    px = length(fwidth(vO)) / length(vO) * .7;
    vec3 t = normalize(cross(p, vec3(.13, .97, .2))), b = cross(p, t);
    float e = max(px * 1.6, 1.2e-4), h0 = h(p); vec3 tn = tone;
    float hx = h(normalize(p + t * e)), hy = h(normalize(p + b * e));
    float steep = uSteep;
    vec3 n = normalize(p - (t * (hx - h0) + b * (hy - h0)) / e * steep);
    n = normalize(uTilt * n);
    float raw = dot(N, uSun), day = smoothstep(-.10, .30, raw);
    float L = max(dot(n, uSun), 0.), k = tn.y;
    vec3 col = mix(uC0, uC1, smoothstep(.16, .42, k)); col = mix(col, uC2, smoothstep(.40, .62, k)); col = mix(col, uC3, smoothstep(.55, .80, k + .16 * (tn.z - .5)));
    col *= .55 + .9 * smoothstep(.15, .7, k);
    float sh = ringShade(vW, c);
    vec3 sunC = mix(vec3(3.8, 1.2, .5), vec3(3.2, 2.45, 1.75), smoothstep(.02, .5, raw));
    vec3 o = col * sunC * L * day * sh * uLit;
    o += (col * .5 + vec3(.022, .026, .06) * smoothstep(.45, .7, k)) * uGlow * (1. - day); // the night side glows a little, like deep water
    gl_FragColor = vec4(sqrt(o / 4.), 1.);
  }
`;
/** Black basalt torn by canyons that go down to the light inside it, craters, and ice on the heights. */
const CRUST = /* glsl */ `
  float px; vec3 tone; uniform float uCrack, uPits;
  float h(vec3 p){
    vec3 q = p * 3.2 + uSeed, w = q + .8 * (vec3(gn(q), gn(q + 7.), gn(q + 15.)) - .5);
    float sum = 0., am = .5, fr = 1.;
    for (int i = 0; i < 6; i++) {
      float vis = 1. - smoothstep(.18, .55, fr * 3.2 * px); if (vis <= 0.) break;
      float n = gn(w * fr + float(i) * 5.1); n = 1. - abs(n * 2. - 1.);
      sum += (n * n - .4) * am * vis; am *= .52; fr *= 2.06;
    }
    float pit = 0.; vec3 d = p * 6.; float ps = 1.;
    for (int i = 0; i < 5; i++) {
      vec3 g = floor(d), f = d - g; vec3 r = h33(g + 3.);
      float R = .16 + .24 * r.x, k = length(f - .5 - .24 * (r - .5)) / R;
      if (r.z > .55) pit += (smoothstep(1., .55, k) * -.9 + exp(-pow((k - 1.02) * 7., 2.)) * .55 + .28 * exp(-k * k * 40.)) * ps * R * 1.4;
      d = d * 2.13 + 5.7; ps *= .52;
    }
    // canyons: where two folds of the same noise meet, twice, the second finer
    vec3 z = p * 2.1 + uSeed * 1.7; z += .55 * (vec3(gn(z * 1.7), gn(z * 1.7 + 4.), gn(z * 1.7 + 9.)) - .5) + .12 * (vec3(gn(z * 7.), gn(z * 7. + 4.), gn(z * 7. + 9.)) - .5);
    float c1 = abs(gn(z) - .5) * 2., c2 = abs(gn(z * 2.7 + 6.) - .5) * 2., c3 = abs(gn(z * 7.7 + 2.) - .5) * 2.;
    float cut = max(smoothstep(.10, .0, c1), max(smoothstep(.09, .0, c2) * smoothstep(.55, .1, c1) * .85, smoothstep(.10, .0, c3) * smoothstep(.30, .05, min(c1, c2)) * .6));
    tone = vec3(sum, cut * uCrack, pit);
    return sum * .9 + pit * uPits * .55 - cut * uCrack * .8;
  }
  void main(){
    vec3 c = vec3(0.), p = normalize(vO), N = normalize(vW);
    px = length(fwidth(vO)) / length(vO) * .7;
    vec3 t = normalize(cross(p, vec3(.13, .97, .2))), b = cross(p, t);
    float e = max(px * 1.5, 1.e-4), h0 = h(p); vec3 tn = tone;
    float hx = h(normalize(p + t * e)), hy = h(normalize(p + b * e));
    vec3 n = normalize(p - (t * (hx - h0) + b * (hy - h0)) / e * .034);
    n = normalize(uTilt * n);
    float raw = dot(N, uSun), day = smoothstep(-.06, .16, raw), L = max(dot(n, uSun), 0.);
    vec3 col = mix(uC0, uC1, smoothstep(-.25, .15, tn.x + (gn(p * 9.) - .5) * .4)); col = mix(col, uC2, smoothstep(.0, .35, tn.x + tn.z * .5)); col = mix(col, uC3, smoothstep(.18, .42, tn.x) * smoothstep(.3, .7, abs(p.y) + gn(p * 5.) * .4));
    float sh = ringShade(vW, c);
    vec3 o = col * mix(vec3(3.8, 1.4, .7), vec3(3.4, 2.5, 1.7), smoothstep(.0, .4, raw)) * L * day * sh * uLit;
    o += col * vec3(.02, .03, .07);
    float hot = smoothstep(.35, 1., tn.y), warm = smoothstep(.0, .6, tn.y);
    o = mix(o, vec3(.0), warm * .5);
    float churn = f4(p * 40. + 2.);
    o += uGlow * (hot * hot * (.4 + 1.9 * smoothstep(.35, .7, churn)) + warm * .10);
    gl_FragColor = vec4(sqrt(o / 4.), 1.);
  }
`;
const NIGHT = /* glsl */ `
        varying vec3 vO; uniform vec3 uBand, uSun;
        ${GL_FOLD}
        vec3 field(vec3 d, float n, float keep, float big){
          vec3 a = abs(d); vec2 uv; float f;
          if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; f = d.x > 0. ? 0. : 1.; } else if (a.y > a.z) { uv = d.xz / a.y; f = d.y > 0. ? 2. : 3.; } else { uv = d.xy / a.z; f = d.z > 0. ? 4. : 5.; }
          uv *= n; vec2 g = floor(uv); vec3 h = h33(vec3(g, f * 17. + n)), k = h33(vec3(g + 40., f * 9. + n));
          vec2 q = fract(uv) - .5 - (h.xy - .5) * .7; float r = length(q) / big;
          float lum = pow(k.x, 9.) * 6. + .35;
          vec3 c = mix(vec3(.55, .75, 1.6), mix(vec3(1.2), vec3(1.6, 1.0, .55), smoothstep(.6, .95, k.y)), smoothstep(.2, .7, k.y));
          return c * lum * step(keep, h.z) * (exp(-r * r * 26.) * 1.5 + .012 / (r * r * 8. + .05) * step(.93, k.x));
        }
        // a star big enough to be drawn: a bright middle and four fine points, like the diamonds cut into the stones
        vec3 jewel(vec3 d, float n, float keep, float size){
          vec3 a = abs(d); vec2 uv; float f;
          if (a.x > a.y && a.x > a.z) { uv = d.yz / a.x; f = d.x > 0. ? 0. : 1.; } else if (a.y > a.z) { uv = d.xz / a.y; f = d.y > 0. ? 2. : 3.; } else { uv = d.xy / a.z; f = d.z > 0. ? 4. : 5.; }
          uv *= n; vec2 g = floor(uv); vec3 h = h33(vec3(g, f * 13. + n + 2.)), k = h33(vec3(g + 21., f * 7. + n));
          vec2 q = abs(fract(uv) - .5 - (h.xy - .5) * .5) / (size * (.5 + .5 * k.x)); float r = length(q);
          float pts = max(0., 1. - r) * .06 / (min(q.x, q.y) + .03);
          return mix(vec3(1.7, 1.15, .6), vec3(.85, .85, 1.7), step(.6, k.y)) * step(keep, h.z) * (pts + 2.6 * smoothstep(.17, .06, r) + .5 * exp(-r * r * 12.));
        }
        // soft steps, as if laid on with a broad brush, each with an edge you can find
        float laid(float v, float n){ v *= n; float i = floor(v), f = v - i; return (i + smoothstep(.12, .88, f)) / n; }
        void main(){
          vec3 d = normalize(vO);
          float lat = dot(d, uBand), sun = max(dot(d, uSun), 0.);
          vec3 w = d * 1.15 + .9 * (vec3(gn(d * 1.3), gn(d * 1.3 + 9.), gn(d * 1.3 + 19.)) - .5);
          w += .34 * (vec3(gn(w * 2.7), gn(w * 2.7 + 5.), gn(w * 2.7 + 11.)) - .5);
          float a = gn(w * 1.7) * .72 + gn(w * 3.6 + 3.) * .28, b = gn(w * 2.4 + a * 1.6 + 7.) * .74 + gn(w * 5.6) * .26,
            arm = exp(-pow((lat + .55 * (a - .5)) * 2.5, 2.)), hair = gn(vec3(w * 3.) + vec3(0., 0., 14. * (a + b)));
          float k = laid(clamp(smoothstep(.36, .8, b) * (.35 + .9 * arm) + (hair - .5) * .16, 0., 1.), 6.);
          vec3 c = vec3(.0045, .0035, .014);
          c = mix(c, vec3(.020, .014, .085), smoothstep(.02, .30, k));
          c = mix(c, vec3(.085, .032, .17), smoothstep(.25, .55, k));
          c = mix(c, vec3(.30, .085, .17), smoothstep(.48, .78, k));
          c = mix(c, vec3(.62, .25, .13), smoothstep(.72, 1.05, k));
          // the far side of it runs to the teal of the runes, and all of it is warmer toward the sun
          c = mix(c, c.zyx * vec3(.25, 1.5, 1.05) + vec3(0., .003, .004) * k, smoothstep(.1, -.7, dot(d, uSun)) * .75);
          c += vec3(.34, .13, .05) * pow(sun, 5.) * (.25 + .75 * laid(a, 5.));
          float murk = laid(smoothstep(.50, .66, gn(w * 2.1 + vec3(5., 0., 2.)) * .8 + hair * .2), 3.);
          c *= 1. - murk * .8;
          vec3 s = field(d, 46., .945, .5) * .7 + field(d, 90., .92, .75) * .3 * (.3 + arm) + jewel(d, 7., .86, .24) + jewel(d, 17., .955, .30) * .7;
          s *= 1. - murk * .9;
          gl_FragColor = vec4(sqrt((c + s) / 6.), 1.);
        }`;
/** Dots painted in one picture of the passage, and how long to wait for a shader before going on without it, in milliseconds. */
const DOTS = 1 << (TOUCH_DEVICE ? 19 : 21),
  PATIENCE = 3000;
/** Paints what a shader shows on the inside of a ball onto a cube, a strip of one side at a time: a phone takes half a second over
    a whole one of these, and nothing on screen moves while it does. */
function* paint(gl: THREE.WebGLRenderer, size: number, mat: THREE.ShaderMaterial, R: number, mips: boolean): Making<THREE.WebGLCubeRenderTarget> {
  const to = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, depthBuffer: false }),
    from = new THREE.Scene(),
    ball = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), mat),
    lens = new THREE.CubeCamera(R * 0.1, R * 2, to),
    strips = Math.ceil((size * size) / DOTS),
    tall = Math.ceil(size / strips);
  to.texture.anisotropy = 4;
  mat.side = THREE.BackSide;
  mat.depthTest = mat.depthWrite = false;
  ball.frustumCulled = false;
  from.add(ball);
  from.updateMatrixWorld();
  lens.coordinateSystem = gl.coordinateSystem;
  lens.updateCoordinateSystem();
  lens.updateMatrixWorld();
  // the shader is asked for first, and given a while to be built before anything waits for it
  const home = gl.getRenderTarget();
  gl.setRenderTarget(to, 0);
  gl.compile(from, lens.children[0] as THREE.Camera);
  gl.setRenderTarget(home);
  const until = performance.now() + PATIENCE;
  do yield 'wait';
  while (performance.now() < until && !(gl.info.programs as unknown as { isReady?: () => boolean }[]).every(p => p.isReady?.() ?? true));
  for (let side = 0; side < 6; side++)
    for (let i = 0; i < strips; i++) {
      const was = gl.getRenderTarget();
      to.scissor.set(0, i * tall, size, tall);
      to.scissorTest = true;
      to.texture.generateMipmaps = mips && side === 5 && i === strips - 1; // once, when all of it is there
      gl.setRenderTarget(to, side);
      gl.render(from, lens.children[side] as THREE.Camera);
      gl.setRenderTarget(was);
      gl.getContext().flush();
      yield 'wait';
    }
  to.scissorTest = false;
  ball.geometry.dispose();
  mat.dispose();
  return to;
}
export interface Look {
  readonly at: THREE.Vector3;
  readonly R: number;
  readonly kind: 'giant' | 'crust';
  /** From the lowest ground to the highest. */
  readonly c: readonly [V3, V3, V3, V3];
  readonly glow?: V3;
  readonly seed: number;
  /** Latitude, longitude and width of up to four storms. */
  readonly storms?: readonly V3[];
  readonly bands?: number;
  readonly steep?: number;
  readonly crack?: number;
  readonly pits?: number;
  readonly lit?: number;
  readonly air: V3;
  readonly dusk: V3;
  /** How high its air goes, as a share of its size. */
  readonly haze: number;
  readonly ring?: readonly [from: number, to: number];
  readonly axis?: V3;
  /** How far down its ground lies, under the height ships fly at, once one of them is near. From afar it fills the whole of the ball. */
  readonly sunk?: number;
}
export type World = ReturnType<typeof world> extends Making<infer W> ? W : never;
/** One world: a painted ball that its weather still moves over, and the air round it. */
export function* world(gl: THREE.WebGLRenderer, o: Look, size: number, time: { value: number }, into: { value: THREE.Vector4 }) {
  const g = new THREE.Group(),
    storms = (o.storms ?? []).map(([lat, lon, w]) => new THREE.Vector4(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon), w));
  while (storms.length < 4) storms.push(new THREE.Vector4(0, 1, 0, 0));
  const skin = yield* paint(
    gl,
    size,
    new THREE.ShaderMaterial({
      uniforms: {
        uSun: { value: SUN },
        uC0: { value: v3(o.c[0]) },
        uC1: { value: v3(o.c[1]) },
        uC2: { value: v3(o.c[2]) },
        uC3: { value: v3(o.c[3]) },
        uGlow: { value: v3(o.glow ?? [0.25, 1.1, 1.5]) },
        uR: { value: o.R },
        uSeed: { value: o.seed },
        uTilt: { value: new THREE.Matrix3() },
        uStorm: { value: storms },
        uSteep: { value: o.steep ?? 0.045 },
        uBand: { value: o.bands ?? 9.5 },
        uCrack: { value: o.crack ?? 0 },
        uPits: { value: o.pits ?? 1 },
        uLit: { value: o.lit ?? 1 },
        uRing: { value: new THREE.Vector4(o.ring?.[0] ?? 0, o.ring?.[1] ?? 0, 0, 0) },
        uAxis: { value: v3(o.axis ?? [0, 1, 0]).normalize() },
      },
      vertexShader: SEEN,
      fragmentShader: `${GL_FOLD}\n${GROUND}\n${o.kind === 'crust' ? CRUST : GIANT}`,
    }),
    o.R,
    true,
  );
  const u = { uSkin: { value: skin.texture }, uC: { value: o.at }, uR: { value: o.R }, uSun: { value: SUN }, uAir: { value: v3(o.air) }, uDusk: { value: v3(o.dusk) }, uH: { value: o.R * o.haze }, uTime: time, uVeil: into, uSunk: { value: 0 }, uGone: { value: 0 } },
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(o.R, ...(o.R > 600 ? [144, 96] : o.R > 300 ? [112, 72] : [64, 40]) as [number, number]),
      new THREE.ShaderMaterial({
        uniforms: u,
        defines: o.kind === 'giant' ? { FLOWS: 1 } : {},
        vertexShader: SEEN,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vO; uniform samplerCube uSkin; uniform vec3 uC, uSun, uAir, uDusk; uniform float uR, uTime; uniform float uSunk, uGone;
          float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
          float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
            return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
          vec3 at(vec3 d, float a){ float c = cos(a), s = sin(a); d.xz = mat2(c, s, -s, c) * d.xz; vec3 t = textureCube(uSkin, d).rgb; return t * t * 4.; }
          void main(){
            vec3 N = normalize(vO), V = cameraPosition - vW; float far = length(V); V /= far;
            #ifdef FLOWS
            // the jets go on sliding past one another: two copies take turns, each fading out before it has been drawn too far
            float jet = sin(N.y * 17.) * .035, p = fract(uTime * .02), q = fract(p + .5);
            vec3 c = mix(at(N, jet * (p - .5)), at(N, jet * (q - .5)), abs(p - .5) * 2.);
            #else
            vec3 c = at(N, 0.);
            #endif
            // close to, there is more to it than was painted
            float near = smoothstep(420., 60., far);
            if (near > 0.) {
              #ifdef FLOWS
              vec3 g = vO * vec3(.045, .11, .045) + uTime * .05; float n = vn3(g + 2. * vn3(g * .6)); n = n * .65 + vn3(g * 3.7) * .35;
              c *= mix(1., .3 + 1.4 * n, near);
              #else
              vec3 g = vO * .11; float n = abs(vn3(g) * 2. - 1.); n = n * .6 + abs(vn3(g * 3.1) * 2. - 1.) * .4;
              c *= mix(1., .3 + 1.6 * n, near);
              #endif
            }
            float s = dot(N, uSun), day = smoothstep(-.22, .25, s), rim = pow(1. - max(dot(N, V), 0.), 3.5);
            vec3 air = mix(uDusk, uAir, smoothstep(.0, .4, s)) * day + uAir * .16 * (1. - day); // even at night its edge can be told from the sky
            c = mix(c, air * .5, clamp(rim * .75 + (1. - exp(-far / (uR * 1.6))) * .12, 0., 1.) * (1. - uSunk)); // close to, there is a whole sky in between: air.ts
            #ifdef FLOWS
            // a storm that is over: its bands slide apart, it tears open first where somebody is looking, and there are flashes in what is left
            if (uGone > 0.) {
              float turn = uGone * 1.6 * sin(N.y * 7.), a = cos(turn), b = sin(turn), beat = floor(uTime * 8.); vec3 q = N; q.xz = mat2(a, b, -b, a) * q.xz;
              float n = vn3(q * vec3(3., 6., 3.) + 2.) * .56 + vn3(q * vec3(8., 15., 8.)) * .29 + vn3(q * 31.) * .15, to = mix(.20, .80, uGone) + .12 * (dot(N, V) - .5);
              if (n < to) discard;
              float edge = smoothstep(to + .13, to, n) * smoothstep(0., .12, uGone);
              c = mix(c, mix(vec3(.16, .22, .55), mix(vec3(2.1, .95, .5), vec3(1.5, 1.35, 1.3), smoothstep(.1, .6, s)), day), edge * .85);
              c += vec3(.45, .65, 1.5) * step(.62, h31(vec3(beat, 3., 7.))) * smoothstep(.56, .78, vn3(q * 3.4 + beat * 3.1)) * smoothstep(.0, .08, uGone) * smoothstep(.8, .4, uGone);
            }
            #endif
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    ),
    air = new THREE.Mesh(
      new THREE.SphereGeometry(o.R * (1 + o.haze * 5), 64, 40),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: SEEN,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vO; uniform vec3 uC, uSun, uAir, uDusk; uniform vec4 uVeil; uniform float uR, uH; uniform float uSunk;
          void main(){
            vec3 ro = cameraPosition - uC, rd = normalize(vW - cameraPosition);
            float b = max(-dot(ro, rd), 0.); vec3 p = ro + rd * b; float r = length(p); // where the line of sight comes lowest
            float s = dot(p / r, uSun), k = exp(-max(r - uR, 0.) / uH) * smoothstep(uR + uH * 5., uR + uH * 3., r);
            float to = pow(max(dot(rd, uSun), 0.), 8.);
            vec3 c = mix(uDusk, uAir, smoothstep(-.05, .4, s)) * smoothstep(-.3, .2, s) * (.7 + 1.1 * to) + uAir * .16 * smoothstep(.1, -.3, s);
            // from inside it, looking up, there is little of it between you and the stars
            k *= mix(.07, 1., exp(-max(dot(rd, ro / length(ro)), 0.) * mix(7., 2.6, uVeil.w)));
            gl_FragColor = vec4(c * k * .8 * (1. - uSunk), 1.);
          }`,
      }),
    );
  g.position.copy(o.at);
  ball.renderOrder = -2;
  air.renderOrder = -1;
  g.add(ball, air);
  return {
    root: g,
    ball,
    skin: skin.texture,
    /** Thins its air, from 1 to 0. */
    thin(k: number) {
      air.visible = k > 0.01;
      u.uAir.value.copy(v3(o.air)).multiplyScalar(k);
      u.uDusk.value.copy(v3(o.dusk)).multiplyScalar(k);
    },
    /** The storm on it is over: from 0 to 1, when nothing of it is left. */
    part(k: number) {
      u.uGone.value = k;
      ball.visible = k < 1;
      if (k > 0) ball.scale.setScalar(1 + 0.07 * k * k);
    },
    /** Lets the ground down, from 0 to 1, as somebody comes in. */
    sink(k: number) {
      u.uSunk.value = k;
      ball.scale.setScalar(1 - (k * (o.sunk ?? 0)) / o.R);
    },
  };
}
/** Heaps of cloud for the decks of air.ts, the same all over: how thick, how thick a step nearer the sun, and a broader pattern to break it up. */
export function* heaps(gl: THREE.WebGLRenderer, size: number) {
  const cube = yield* paint(
    gl,
    size,
    new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN } },
      vertexShader: SEEN,
      fragmentShader: /* glsl */ `
        varying vec3 vO; uniform vec3 uSun; ${GL_FOLD}
        float billow(vec3 p){
          vec3 w = p * 8. + 1.1 * (vec3(gn(p * 6.), gn(p * 6. + 7.), gn(p * 6. + 15.)) - .5);
          float a = gn(w), s = a * .56, k = .25, f = 2.4;
          for (int i = 0; i < 4; i++) { s += (1. - abs(gn(w * f + float(i) * 5.) * 2. - 1.)) * k * (.5 + a); k *= .5; f *= 2.1; }
          return clamp(s * .95 - .06, 0., 1.);
        }
        void main(){
          vec3 p = normalize(vO), t = uSun - p * dot(uSun, p); t /= max(length(t), .15);
          gl_FragColor = vec4(billow(p), billow(normalize(p + t * .009)), f4(p * 3.7 + 9.), 1.);
        }`,
    }),
    10,
    true,
  );
  return cube.texture;
}
/** Half of how wide the sun is out here, in radians, and how many times larger it gets for a ship that has flown right into it. */
const DISC = 0.042;
export const SWELL = 3.2;
/** The dark: far-off stars, cold threads of gas, and dust that shuts the stars out behind it. */
export function* night(gl: THREE.WebGLRenderer, size: number, band: V3, into: { value: THREE.Vector4 }, near: { value: number }, lit: { value: THREE.Vector4 }) {
  const skin = yield* paint(gl, size, new THREE.ShaderMaterial({ uniforms: { uBand: { value: v3(band).normalize() }, uSun: { value: SUN } }, vertexShader: SEEN, fragmentShader: NIGHT }), 10, false),
    dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uSkin: { value: skin.texture }, uSun: { value: SUN }, uVeil: into, uNear: near, uTime: TIME, uLit: lit, ...BEYOND },
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }',
        fragmentShader: /* glsl */ `
          varying vec3 vD; uniform samplerCube uSkin; uniform vec3 uSun; uniform vec4 uVeil, uLit; uniform float uNear, uTime; ${GL_NOISE} ${GL_SUN} ${GL_BEYOND}
          void main(){
            vec3 d = normalize(vD), c = textureCube(uSkin, d).rgb + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
            float r = acos(clamp(dot(d, uSun), -1., 1.));
            // the same sun as over Skyhenge, smaller and sharper with no air before it. Flown toward, it grows, and the eye gets used to it: first a face of light, then one that boils, with fire standing off its edge
            float big = pow(${SWELL.toFixed(1)}, uNear), q = r / (big * ${DISC}); vec3 sun = vec3(0.);
            vec3 x = normalize(cross(vec3(0., 1., 0.), uSun)); vec2 u = vec2(dot(d, x), dot(d, cross(uSun, x))) / (${DISC} * big); float a = atan(u.y, u.x), disc = smoothstep(1., .965, q);
            sun = mix(sunGlow(q, a, uTime) * mix(1., .6, uNear), sunFace(u, uTime) * mix(1.9, 1., uNear), disc) + vec3(1.7, 1.02, .5) * (.03 * (1. + .6 * uNear) / (r + .1) * smoothstep(1.2, 0., r) + .10 * exp(-max(q - 1., 0.) * .9) * (1. - disc));
            if (uNear > .01 && q < 6.) {
              float e = length(u), z = sqrt(max(0., 1. - e * e));
              vec2 b = u * (1.6 - .5 * z); float g = fbm(b * 5. + uTime * .05 + 1.6 * fbm(b * 3. - uTime * .04)), f = vn(vec2(a * 9., e * 3. - uTime * .35)) * .6 + vn(vec2(a * 23. + 7., e * 5. - uTime * .6)) * .4;
              vec3 face = mix(vec3(1.5, .42, .06), vec3(3.4, 2.1, .85), smoothstep(.25, .72, g + .22 * z)) * (.62 + .6 * z);
              vec3 fire = vec3(2.2, .85, .2) * smoothstep(.35, .8, f + .35 * exp(-(e - 1.) * 5.)) * exp(-(e - 1.) * 3.2);
              sun = mix(sun, mix(face, sun * .5 + fire, smoothstep(.97, 1.02, e)), smoothstep(.05, .7, uNear) * smoothstep(6., 3., q));
            }
            // as far as the light has come over it, and in front of that a bright edge
            float at = uLit.w - acos(clamp(dot(d, uLit.xyz), -1., 1.)) + (c.r + c.b) * .5, on = smoothstep(-.02, .45, at); c = c * c * 6.; c = max(mix(vec3(dot(c, vec3(.3, .5, .2))), c, 1.3), 0.) * mix(.024, 1.18, on);
            if (uLit.w > 0. && uLit.w < 4.) c += (c * 5. + vec3(.30, .19, .09)) * smoothstep(-.12, .0, at) * smoothstep(.6, .0, at);
            c = beyond(d, c, uSun, on);
            // deep in a world's air the stars go, and its own colour comes instead
            gl_FragColor = vec4(c * (1. - .85 * uVeil.w) + uVeil.rgb + sun, 1.);
          }`,
      }),
    );
  dome.frustumCulled = false;
  dome.renderOrder = 20;
  return dome;
}
