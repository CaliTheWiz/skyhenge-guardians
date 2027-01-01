/* SKYHENGE GUARDIANS / icelook.ts
   How Icehenge looks: void ink over all of the sky with a dull sun behind it, a pale band of cold light under its edge, and ice.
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
/** What the sky is, painted into a round picture with the top of it in the middle. */
const GL_INK = /* glsl */ `
  float hI(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float nI(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(hI(i), hI(i + vec3(1, 0, 0)), f.x), mix(hI(i + vec3(0, 1, 0)), hI(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hI(i + vec3(0, 0, 1)), hI(i + vec3(1, 0, 1)), f.x), mix(hI(i + vec3(0, 1, 1)), hI(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fI(vec3 p, int o){ float s = 0., a = .5, t = 0.; for (int i = 0; i < 6; i++) { if (i >= o) break; s += a * nI(p); t += a; p = p * 2.03 + 5.1; a *= .52; } return s / t; }
  const vec3 TO = ${sun};
  vec3 cold(vec3 d){
    float h = max(d.y, 0.), s = dot(normalize(d.xz + 1e-5), normalize(TO.xz)) * .5 + .5;
    vec3 c = mix(vec3(.27, .40, .50), vec3(.56, .60, .62), s * s);
    return mix(c, vec3(.10, .10, .26), smoothstep(.0, .22, h)) + vec3(.55, .30, .14) * pow(max(dot(d, TO), 0.), 9.) * .45;
  }
  vec3 inked(vec3 d){
    vec3 c = cold(d); float h = max(d.y, 0.), a = max(dot(d, TO), 0.);
    vec2 p = d.xz / (h + .17); // a ceiling, that comes down toward the far edge of the sea
    vec3 q = vec3(p * .62, 1.7);
    vec2 w = vec2(fI(q + 3.1, 4), fI(q + 11.7, 4)) - .5; w += (vec2(fI(q * 2.1 + vec3(w * 3., 4.), 3), fI(q * 2.1 + vec3(w * 3., 9.), 3)) - .5) * .5;
    float n = fI(vec3(p * 1.15 + w * 1.5, 5.), 6), m = fI(vec3(p * 1.15 + w * 1.5 + normalize(TO.xz) * .30, 5.), 5);
    float thick = smoothstep(.16, .52, n + smoothstep(.02, .30, h) * .34 - .14), lit = clamp((n - m) * 3.2 + .34, 0., 1.);
    vec3 ink = mix(vec3(.010, .005, .026), vec3(.115, .046, .185), lit * lit); ink += (vec3(.34, .075, .05) * pow(a, 7.) * .30 + vec3(.95, .30, .08) * pow(a, 60.) * .55) * (.15 + lit * 1.2);
    ink += vec3(.50, .05, .34) * smoothstep(.030, .0, abs(n - .52)) * smoothstep(.35, .6, fI(vec3(p * .5, 20.), 3)) * .16; // the void's own light, in its folds
    return mix(c, ink, thick * smoothstep(.015, .11, h));
  }
`;
/** Where in the picture of the sky a direction is, and the haze. `skyAt(d, lod)` reads it softer the higher `lod`. */
export const GL_AIRY = /* glsl */ `
  uniform sampler2D uSky; uniform float uHaze;
  vec3 skyAt(vec3 d, float lod){ d.y = max(abs(d.y), .0); return textureLod(uSky, d.xz / (1. + d.y) * .5 + .5, lod).rgb; }
  vec3 hazed(vec3 c, vec3 p){ vec3 v = p - cameraPosition; float l = length(v); v /= l; float k = l * uHaze; k = 1. - exp(-k * k * sqrt(k)); v.y = max(v.y, .012); return mix(c, skyAt(normalize(v), 3.5), k); }
`;
/** Puts the air of this place before something lit, and snow and frost on it if it has stood there for long. */
export const aired =
  (air: Air, frost = 0): ShaderPatch =>
  sh => {
    Object.assign(sh.uniforms, { uSky: air.u.uSky, uHaze: air.u.uHaze, uPage: air.u.uPage });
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
/** What is under the ice, seen from above it: `sunk` gives a thing there its light, what there is of it, and the colour of the water before it. `woken` is how near a low ship is. */
export const GL_BELOW = /* glsl */ `
  uniform sampler2D uPage; uniform float uTime; uniform vec4 uShip;
  const vec3 DEEP = vec3(.006, .070, .105);
  float dimmed(vec3 o){ vec3 v = o - cameraPosition; float d = max(${SEA.toFixed(1)} - o.y, 0.); return exp(-d / clamp(-normalize(v).y, .30, 1.) * .017); }
  float woken(vec3 o){ return smoothstep(44., 6., length(o.xz - uShip.xz)) * smoothstep(46., 6., uShip.y - ${SEA.toFixed(1)}) * uShip.w; }
  vec3 sunk(vec3 c, vec3 o, vec3 n, vec3 glow){
    float a = texture2D(uPage, o.xz * .016 + uTime * .006).r - texture2D(uPage, o.xz * .016 * 1.3 - uTime * .005).r, net = smoothstep(.10, .0, abs(a)) * max(n.y, 0.);
    vec3 l = mix(vec3(.10, .22, .30), vec3(.95, 1.25, 1.25), n.y * .5 + .5) + vec3(.35, .60, .60) * net;
    return mix(DEEP, c * l + glow * 1.5, dimmed(o));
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
    uUnder: { value: THREE.Texture };
    /** The middle of that picture in the world, and how much of a shadow there is. */
    uUnderAt: { value: THREE.Vector3 };
    /** Where the ship is, for its own light and shade on the ice, and how near. */
    uShip: { value: THREE.Vector4 };
  };
  /** The light of it, for metal. */
  env: THREE.Texture | null = null;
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
      uHaze: { value: 0.00072 },
      uUnder: { value: this.under.texture },
      uUnderAt: { value: new THREE.Vector3(0, 0, 0) },
      uShip: { value: new THREE.Vector4(0, 0, 0, 0) },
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
    yield* job(this.sky, `varying vec2 vUv; ${GL_INK} void main(){ vec2 q = vUv * 2. - 1.; float r = dot(q, q); r = min(r, 1.); vec3 d = vec3(2. * q, 1. - r) / (1. + r); gl_FragColor = vec4(inked(normalize(d.xzy)), 1.); }`);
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
  reflect(gl: THREE.WebGLRenderer) {
    if (this.env) return this.env;
    const pm = new THREE.PMREMGenerator(gl),
      sc = new THREE.Scene(),
      d = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), domeMaterial(this, false));
    d.frustumCulled = false;
    sc.add(d);
    this.env = pm.fromScene(sc, 0.02, 0.1, 100).texture;
    pm.dispose();
    return this.env;
  }
}

/** The sky. The ink in it creeps, and a dull sun hangs behind. */
export const domeMaterial = (air: Air, sea = true) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { ...air.u, uSun: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.); gl_Position = p.xyww; }',
    fragmentShader: /* glsl */ `
      varying vec3 vD; uniform float uTime, uSun; uniform sampler2D uPage; ${GL_AIRY}
      void main(){
        vec3 d = normalize(vD); if (d.y < 0.) { d.y = 0.; d = normalize(d); }
        vec2 q = d.xz / (1. + d.y) * .5 + .5, fl = (texture2D(uPage, q * 1.7).rg - vec2(.5, .1)) * .05; float a = fract(uTime * .012), b = fract(a + .5), h = smoothstep(.02, .2, d.y);
        vec3 c = mix(textureLod(uSky, q + fl * (a - .5) * h, 0.).rgb, textureLod(uSky, q + fl * (b - .5) * h, 0.).rgb, abs(a * 2. - 1.));
        // curtains of cold light, out past the edge of the ink and wherever it is thin
        float thin = smoothstep(.20, .05, dot(c, vec3(.3, .4, .3))) * .55 + smoothstep(.30, .06, d.y) * .8, az = atan(d.x, -d.z); vec3 au = vec3(0.);
        for (int i = 0; i < 2; i++) { float e = float(i), bend = (texture2D(uPage, vec2(az * .16 + e * .37, uTime * .0035 + e * .5)).r - .5) * .55, y0 = .10 + e * .10 + bend * .5, up = d.y - y0, ray = texture2D(uPage, vec2(az * 1.27 + bend * 2. + e * .2, uTime * .006 + e)).r; float k = smoothstep(.0, .022, up) * exp(-up * (9. - 3. * e)) * smoothstep(.34, .66, ray) * smoothstep(.36, .60, texture2D(uPage, vec2(az * .32 - uTime * .004, e * .41 + .2)).r);
          au += mix(vec3(.10, .95, .62), vec3(.62, .18, .95), smoothstep(.02, .22, up)) * k; }
        c += au * thin * 1.05;
        float s = acos(clamp(dot(d, ${sun}), -1., 1.)) / .062, e = fwidth(s), v = texture2D(uPage, q * 5. + uTime * .0015).r; // dull enough to look at
        vec3 disc = mix(vec3(1.25, .50, .13), vec3(.62, .17, .07), smoothstep(.2, 1., s)) * (.72 + .6 * v); float k = smoothstep(1. + e, 1. - e, s) * uSun;
        c = mix(c, disc, k * smoothstep(.75, .36, v) * .95 + k * .05) + vec3(.55, .17, .05) * exp(-max(s - 1., 0.) * 1.5) * .30 * uSun;
        gl_FragColor = vec4(${sea ? 'c' : 'vD.y < 0. ? vec3(.05, .12, .16) : c'}, 1.);
      }`,
  });

/* ---- ice ---- */
const GL_ICE = /* glsl */ `
  uniform sampler2D uPage, uTilt; uniform float uTime; uniform vec4 uShip;
  // the page laid on from three sides
  vec4 laid(vec3 p, vec3 w, float s){ return texture2D(uPage, p.zy * s) * w.x + texture2D(uPage, p.xz * s + .37) * w.y + texture2D(uPage, p.xy * s + .71) * w.z; }
  // n faces out, p is the spot in the ice's own space and o in the world, open how much sky it sees, thin how little ice is behind it, clear how clean it is
  vec3 iced(vec3 p, vec3 n, vec3 ln, vec3 lv, mat3 turned, vec3 o, float open, float thin, float clear, float glow){
    vec3 w = pow(abs(ln), vec3(4.)); w /= w.x + w.y + w.z;
    vec3 V = normalize(cameraPosition - o); float near = smoothstep(420., 60., length(cameraPosition - o));
    vec4 a = laid(p, w, .0125), b = laid(p, w, .052);
    // lumps, by how the page changes along the surface
    vec4 tx = texture2D(uTilt, p.zy * .03) - .5, ty = texture2D(uTilt, p.xz * .03 + .37) - .5, tz = texture2D(uTilt, p.xy * .03 + .71) - .5; vec2 bx = tx.xy + tx.zw * .35, by = ty.xy + ty.zw * .35, bz = tz.xy + tz.zw * .35;
    vec3 g = vec3(0., bx.y, bx.x) * w.x + vec3(by.x, 0., by.y) * w.y + vec3(bz.x, bz.y, 0.) * w.z; vec3 N = normalize(n - turned * g * 1.5 * mix(.45, 1., near));
    float nv = clamp(dot(N, V), 0., 1.), F = pow(1. - nv, 4.);
    // what is inside it, seen past its skin: cracks at two depths, which slide as one goes by
    vec3 r = lv / max(.35, abs(dot(lv, ln))); float in1 = laid(p + r * 3., w, .021).g, in2 = laid(p + r * 8.5 + 30., w, .0135).a;
    float top = smoothstep(.30, .62, N.y + (a.r - .5) * .8 + (b.r - .5) * .35 + .08), rime = smoothstep(.50, .74, a.r * .55 + b.r * .5 + thin * .10 - clear * .16);
    float facet = dot(n, normalize(vec3(-.55, .45, .35))) * .5 + .5; vec3 deep = mix(vec3(.004, .034, .085), vec3(.055, .31, .41), clamp(smoothstep(.25, .8, a.r) * .22 + thin * .40 + facet * facet * .62 - .08, 0., 1.));
    vec3 c = deep * (.38 + .62 * open) + vec3(.20, .42, .50) * (in1 * .42 * smoothstep(.34, .62, a.r + .06) + in2 * .30) * (.3 + .7 * open) * (1. - rime * .7);
    // the light from behind: the sun's, dull as it is, and the pale edge of the sky
    float back = pow(max(dot(-V, ${sun}), 0.), 3.); c += thin * (vec3(.10, .34, .40) * .55 + vec3(.95, .42, .20) * back * .55) * (.35 + .65 * open);
    vec3 amb = mix(vec3(.10, .22, .30), mix(vec3(.30, .35, .52), vec3(.44, .52, .62), clamp(1. - abs(N.y), 0., 1.)), clamp(N.y * .5 + .62, 0., 1.)) * (.18 + .82 * open);
    float s = max(dot(N, ${sun}), 0.); vec3 light = amb + vec3(.95, .50, .30) * s * .42 * open;
    vec3 snow = vec3(.80, .88, 1.) * light * (.86 + .3 * b.b);
    c = mix(c, snow * vec3(.72, .86, .95), rime * .62);
    c = mix(c, snow * 1.14, top);
    float crack = b.g * (1. - top) * (.25 + .75 * near) * smoothstep(.40, .58, a.b); c = mix(c, vec3(.62, .84, .92) * light * 1.25, crack * .55);
    vec3 R = reflect(-V, N); R.y = abs(R.y); float gloss = (1. - top) * (1. - rime * .75);
    c += skyAt(R, 2.5) * (.05 + .95 * F) * gloss * .85 * (.3 + .7 * open);
    { vec3 R2 = reflect(-V, normalize(mix(n, N, .35))); c += vec3(1.5, .62, .28) * (pow(max(dot(R2, ${sun}), 0.), 60.) * .55 + pow(max(dot(R2, ${sun}), 0.), 9.) * .10) * gloss * open; }
    c += vec3(.16, .62, .78) * glow * (.35 + .65 * in1 + F);
    // the ship's own light on it
    float sh = length(uShip.xyz - o); c += vec3(.95, .80, .55) * (.5 + .5 * dot(N, normalize(uShip.xyz - o))) * uShip.w * smoothstep(26., 2., sh) * .16;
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
        vec3 c = iced(vP, fn, normalize(vL), normalize(vV), vT, vO, clamp(vI.x, 0., 1.) * mix(.55, 1., sea), clamp(vI.y, 0., 1.), vH.x, vH.y);
        if (vO.y < ${SEA.toFixed(1)}) c = mix(vec3(.006, .070, .105), c * .8 + vec3(.0, .05, .06), exp((vO.y - ${SEA.toFixed(1)}) / clamp(normalize(cameraPosition - vO).y, .22, 1.) * .05));
        gl_FragColor = vec4(hazed(c, vO), 1.);
      }`,
  });
  m.userData.holds = true;
  return m;
};

/* ---- the sea ---- */
/** How far the middle of the way is from x = 0 at some z. The same sum as `middle` in icefield.ts. */
export const GL_WAY = (from: string, sum: string) => `float wayX(float z){ float s = ${from} - z; return ${sum}; }`;
/** Where the sea is open: the middle of each lead, half its length and half its width. Something large comes up for air there, and the reef shows through the water. */
export const LEADS = 5;
export const seaMaterial = (air: Air, way: string, arena: THREE.Vector3, leads: THREE.Vector4[]) =>
  new THREE.ShaderMaterial({
    // it lets the reef through where the ice is clear, and is drawn before anything else one can see through
    transparent: true,
    uniforms: { ...air.u, ...TRACK, uArena: { value: arena }, uGone: { value: 0 }, uLead: { value: leads } },
    vertexShader: 'varying vec3 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vO; uniform sampler2D uUnder; uniform vec3 uUnderAt, uArena; uniform float uGone; uniform vec4 uLead[${LEADS}]; ${GL_AIRY} ${GL_TRACK} uniform sampler2D uPage, uTilt; uniform float uTime; uniform vec4 uShip; ${way}
      float hB(vec2 p){ p = fract(p * vec2(.1031, .1130) + .117); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.71); }
      void main(){
        vec2 p = vO.xz; vec3 v = vO - cameraPosition; float far = length(v); v /= far; float cosV = max(-v.y, .001), near = smoothstep(700., 80., far);
        // open water where the octopus has come up, and in the leads
        float rag = (texture2D(uPage, p * .013).r - .5) * 34., hole = uGone > 0. ? smoothstep(uGone, uGone - 5., length(p - uArena.xz) + rag) : 0., lead = 0.;
        float edge = 1e3; for (int i = 0; i < ${LEADS}; i++) { vec2 q = p - uLead[i].xy; q.y -= clamp(q.y, -uLead[i].z, uLead[i].z); edge = min(edge, length(q) - uLead[i].w); }
        if (edge < 24.) lead = smoothstep(0., -2.2, edge + rag * .9 + (texture2D(uPage, p * .061).r - .5) * 9.);
        float wet = max(hole, lead); vec2 track = trackAt(p);
        vec4 a = texture2D(uPage, p * .0017), b = texture2D(uPage, p * .0071 + .3), d = texture2D(uPage, p * .031);
        // swept clean along the way and all over the ring, and under drifts to both sides
        float off = abs(p.x - wayX(p.y)) / 120., open = max(1. - smoothstep(.45, 1.9, off), smoothstep(430., 250., length(p - uArena.xz)));
        float drift = a.r * .62 + b.r * .38, snow = smoothstep(.50, .64, drift + .02 + (1. - open) * .13 - open * .085) * (1. - wet);
        // through the ice: each layer of cracks deeper than the last
        vec2 r = v.xz / max(cosV, .22); float fine = mix(.4, 1., near);
        float k0 = texture2D(uPage, p * .019).g, k1 = texture2D(uPage, (p + r * 2.2) * .0113 + .2).g, k2 = texture2D(uPage, (p + r * 6.) * .0067 + .6).g, k3 = texture2D(uPage, (p + r * 11.) * .0127 + .8).a;
        // air that froze on its way up: flat bubbles, one over the other
        float bub = 0., some = smoothstep(.47, .60, texture2D(uPage, p * .0083 + .55).r) * smoothstep(170., 30., far);
        if (some > .01) for (int i = 0; i < 3; i++) { float e = float(i); vec2 q = (p + r * (.5 + e * 1.3)) * .21, c = floor(q); float h = hB(c); vec2 m = q - c - .5 - (vec2(h, fract(h * 17.3)) - .5) * .34; float R = (.10 + .26 * fract(h * 7.7)) * (1. - e * .13) * step(.42, fract(h * 31.)), l = length(m); bub = max(bub, (smoothstep(R, R - .05, l) * .5 + smoothstep(.05, .0, abs(l - R + .03)) * .5) * step(.05, R) * (1. - e * .2)); }
        bub *= some;
        float swell = texture2D(uPage, (p + r * 30.) * .0016 + uTime * .0011).r, lit = smoothstep(.30, .74, swell);
        vec3 deep = mix(vec3(.010, .095, .125), vec3(.035, .30, .33), lit);
        // and the one that swims down there
        vec2 q = (p + r * 15. - uUnderAt.xy) / ${SHADE.toFixed(1)}; vec4 un = max(abs(q.x), abs(q.y)) < .5 ? textureLod(uUnder, q + .5, 1.2) * smoothstep(.5, .42, max(abs(q.x), abs(q.y))) : vec4(0.);
        float dark = clamp(un.r * uUnderAt.z, 0., 1.); deep = mix(deep, vec3(.004, .006, .020), dark * .96);
        // what has been stirred shines for a moment: a low ship leaves a trail of light in the sea under it
        float stir = track.y * (.35 + .65 * texture2D(uPage, (p + r * 3.) * .045 - uTime * .01).r) * (1. - lead); deep += vec3(.05, .95, 1.05) * stir * 1.1;
        vec3 ice = deep + vec3(.13, .33, .37) * (k2 * .34 + k3 * .20) * (1. - dark * .75) * (1. + stir * 5.) + vec3(.34, .60, .66) * k1 * .34 * (1. - dark * .5) * (1. + stir * 3.) + vec3(.5, .7, .75) * bub * .5;
        ice += vec3(2.0, .16, 1.05) * un.g * uUnderAt.z;
        ice = mix(ice, vec3(.52, .72, .80) * .62, k0 * .5 * fine);
        vec4 tl = texture2D(uTilt, p * .019) - .5; vec3 N = normalize(vec3(tl.x * .09 + tl.z * .03, 1., tl.y * .09 + tl.w * .03)); vec3 R = reflect(v, N); R.y = abs(R.y);
        float F = .03 + .97 * pow(1. - cosV, 5.); ice = mix(ice, skyAt(R, 1.5), clamp(F, 0., .82)) + vec3(1.3, .52, .22) * pow(max(dot(R, ${sun}), 0.), 160.) * .8;
        // how much of the reef comes through: where the ice is black and clear, near enough to look down into it
        float see = (.66 + .32 * smoothstep(.36, .56, texture2D(uPage, p * .0049 + .17).r)) * smoothstep(400., 230., far) * (1. - clamp(F * 1.5, 0., 1.)) * (1. - dark * .97) * (1. - k0 * .6) * (1. - k1 * .4) * (1. - bub * .7) * (1. - stir * .35);
        // drifts: lit from the sky, with their edges blown sharp on one side, and ploughed up where a ship went through
        float n2 = texture2D(uPage, p * .0071 + .3 + vec2(.0035, .0055)).r, rip = texture2D(uPage, p * vec2(.011, .034)).r, cut = trackAt(p + vec2(.9, .7)).x - track.x, slope = clamp(.5 + (b.r - n2) * 3.2 - cut * .9, 0., 1.);
        vec3 white = mix(vec3(.25, .30, .47), vec3(.50, .58, .70), slope * .75 + (rip - .5) * .5) * (.9 + .2 * d.b) * (1. - dark * .42) * (1. + clamp(track.x, -1., .5) * .35); white += vec3(.35, .15, .07) * pow(max(dot(v, ${sun}), 0.), 4.) * .5;
        // grains that catch the light, each for as long as one looks at it from just there
        if (far < 90. && snow > .1) { vec2 g = floor(p * 5.); float h = hB(g); white += vec3(1.2, 1.3, 1.5) * step(.985, h) * smoothstep(.93, 1., sin(h * 900. + dot(v, vec3(61., 40., 53.)) + uTime * .4)) * smoothstep(90., 15., far); }
        vec3 c = mix(ice, white, snow);
        // snow on the move, in long low snakes that the wind drives over all of it
        { vec2 w = vec2(p.x * .9 - p.y * .32, p.y * .95 + p.x * .3), m = vec2((texture2D(uPage, w * .0021 + uTime * .004).r - .5) * 70., 0.); float s1 = texture2D(uPage, (w + m) * vec2(.0135, .0017) - vec2(0., uTime * .060)).r, s2 = texture2D(uPage, (w + m * 1.4) * vec2(.039, .0052) - vec2(.3, uTime * .135)).r;
          float run = smoothstep(.52, .74, s1 * .62 + s2 * .42) * (.35 + .65 * smoothstep(.40, .62, a.r)) * (1. - wet); c = mix(c, vec3(.50, .58, .70) * (.9 + .25 * s2), run * .62); see *= 1. - run * .8; }
        see *= 1. - snow;
        // black water, moving
        if (wet > 0.) {
          float t = uTime * .05; vec4 w1 = texture2D(uTilt, p * .017 + vec2(t, t * .7)) - .5, w2 = texture2D(uTilt, p * vec2(.043, .031) - vec2(t * .8, t * 1.3)) - .5; vec3 W = normalize(vec3((w1.xy * .9 + w2.xy * .6 + w2.zw * .25) * (.10 + .90 * near * near), 1.).xzy), Q = reflect(v, W); Q.y = abs(Q.y);
          float Fw = .06 + .9 * pow(1. - max(dot(-v, W), 0.), 5.); c = mix(c, mix(vec3(.004, .016, .028), vec3(.003, .035, .055), lead) * (1. - dark * .9) + skyAt(Q, 1.) * Fw * 1.25 + vec3(1.5, .55, .2) * pow(max(dot(Q, ${sun}), 0.), 90.) * .9 + vec3(2., .16, 1.05) * un.g * uUnderAt.z * lead, wet);
          c += vec3(.35, .6, .66) * smoothstep(.0, .5, wet) * smoothstep(1., .5, wet) * .6;
          // brash ice, that rides up and down in it
          if (lead > 0.) { vec2 o = p * .135 + vec2(sin(t * 3. + p.y * .05), cos(t * 2.6 + p.x * .05)) * .12, e = floor(o); float h = hB(e + 3.), k = hB(e + 9.), R = .16 + .22 * k; vec2 m = o - e - .5 - (vec2(h, k) - .5) * .2; float side = 1.2566 - .2 * step(.5, k), an = mod(atan(m.y, m.x * (1. + .5 * h)) + h * 9., side) - side * .5, l = length(m * vec2(1. + .5 * h, 1.)) * cos(an); float on = step(.55, h) * smoothstep(.30, .52, texture2D(uPage, p * .0091 + .4).r) * lead; c = mix(c, vec3(.34, .44, .56) * (.75 + .5 * d.b + .7 * smoothstep(R - .07, R, l)), on * smoothstep(R, R - .03, l)); wet *= 1. - on * smoothstep(R, R - .03, l); }
          float foam = smoothstep(.25, .75, track.y * (.5 + texture2D(uPage, p * .09 + uTime * .02).r)) * lead; c = mix(c, vec3(.66, .80, .86), foam * .8);
          see = mix(see, .78 * lead * smoothstep(400., 230., far) * (1. - clamp(Fw * 1.3, 0., 1.)) * (1. - dark * .97) * (1. - foam * .8), wet);
        }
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

/** Snow, in a box that goes with the lens. It is drawn out along the way it goes by. */
export function flakes(air: Air, n: number) {
  const g = new THREE.InstancedBufferGeometry(),
    at = new Float32Array(n * 4),
    u = { ...air.u, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uBlown: { value: new THREE.Vector3() }, uMuch: { value: 1 } };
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
        attribute vec4 aAt; uniform vec3 uCam, uVel, uBlown; uniform float uTime, uMuch; varying vec2 v; varying float vK;
        void main(){
          vec3 box = vec3(150., 90., 150.), p = aAt.xyz * box + uBlown; p.x += sin(uTime * (.7 + aAt.w) + aAt.y * 40.) * 1.6; p = mod(p - uCam + box * .5, box) - box * .5; vec3 w = p + uCam;
          vec4 a = viewMatrix * vec4(w, 1.), b = viewMatrix * vec4(w - uVel * .016, 1.); vec2 d = b.xy / max(-b.z, .1) - a.xy / max(-a.z, .1); float l = length(d) * -a.z; d = l > 1e-4 ? normalize(d) : vec2(0., 1.);
          float s = .07 + .09 * aAt.w * aAt.w; vec2 q = d * position.y * (s + min(l, 5.) * .5) + vec2(-d.y, d.x) * position.x * s; a.xy += q; v = position.xy; float far = -a.z; vK = step(aAt.w, uMuch) * smoothstep(3., 9., far) * smoothstep(75., 40., far) * s / (s + min(l, 5.) * .35) * 1.5; gl_Position = projectionMatrix * a;
        }`,
      fragmentShader: 'varying vec2 v; varying float vK; void main(){ float r = dot(v, v); if (r > 1.) discard; gl_FragColor = vec4(vec3(.62, .72, .84), min(vK, .85) * (1. - r)); }',
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 30;
  return { mesh: m, u };
}
