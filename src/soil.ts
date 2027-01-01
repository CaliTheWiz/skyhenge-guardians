/* SKYHENGE GUARDIANS / soil.ts
   What the awake world is made of where a ship can see it: turf, broken rock, beaches, snow, water you can see the bed through, and the walls of the caves. One shader draws
   all of it, since all of it is one skin (globe.ts). The light on that world is here too, and the chart: how high the ground is everywhere, and what the things that stand on
   it have done to it, so that a tree has shade under it and a waterfall foam at its foot. */
import * as THREE from 'three';
import { GL_BLIGHT } from './blight';
import { clamp } from './config';
import { GL_EDDIES } from './eddies';
import { FACE, GLOBE, GL_CHART } from './globe';
import { grain, swash } from './grain';
import { GL_FOLD } from './orbs';
import { TOUCH_DEVICE } from './touch';
import type { Globe } from './globe';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Lies between every colour there: gold sun, violet sky, and the light from within. `p` and `up` are the world's own. */
export const GL_LIGHT = /* glsl */ `
  uniform vec3 uSun, uWaker, uHome; uniform vec4 uSong, uJoy; uniform float uTime, uWake;
  // how much of the whale's song is going over a place, or of the light from a crystal that has broken
  float sung(vec3 w){ return max(uSong.w < 0. ? 0. : smoothstep(330., 0., abs(length(w - uSong.xyz) - uSong.w)) * smoothstep(3300., 1800., uSong.w), uJoy.w < 0. ? 0. : smoothstep(110., 0., abs(length(w - uJoy.xyz) - uJoy.w)) * smoothstep(750., 300., uJoy.w)); }
  // light on something that faces n, at p, so far under the ground: lit is what the hills leave of the sun there, and open what they leave of the sky
  vec3 lampS(vec3 p, vec3 n, float under, float lit, float open){
    float r = length(p); vec3 up = p / r; float s = dot(up, uSun), day = smoothstep(-.18, .22, s), out1 = smoothstep(26., -4., under);
    vec3 sun = mix(vec3(2.6, .95, .42), vec3(2.7, 1.95, 1.25), smoothstep(0., .5, s)) * max(dot(n, uSun), 0.) * day * lit;
    vec3 sky = mix(vec3(.13, .15, .38), vec3(.30, .34, .66), day) * (.55 + .45 * dot(n, up)) * open;
    // what comes up through the holes: more of it the deeper, and all of it from the middle
    float deep = smoothstep(${(GLOBE.R - 20).toFixed(1)}, ${GLOBE.hollow.toFixed(1)}, r);
    vec3 core = mix(vec3(.62, .42, .95), vec3(1.15, .70, .78), deep * deep) * (.08 + .92 * pow(max(.5 - .5 * dot(n, up), 0.), 2.)) * (.22 + .55 * deep * deep) * smoothstep(-2., 30., under);
    return (sun + sky) * out1 + core * uWake + vec3(.045, .04, .13) * (1. + .6 * smoothstep(0., 60., under));
  }
  vec3 lamp(vec3 p, vec3 n, float under){ return lampS(p, n, under, 1., 1.); }
  // the air between, thin and blue, gold toward the sun
  vec3 aired(vec3 c, vec3 w, float under){
    vec3 d = w - cameraPosition; float far = length(d); vec3 mid = normalize(mix(cameraPosition, w, .7) - uHome); float day = smoothstep(-.25, .3, dot(mid, uSun));
    float k = (1. - exp(-far / 1500.)) * smoothstep(900., 200., length(cameraPosition - uHome) - ${GLOBE.R.toFixed(1)}) * smoothstep(20., -5., under) * .8;
    return mix(c, mix(vec3(.05, .06, .17), mix(vec3(.38, .42, .78), vec3(1.3, .72, .42), pow(max(dot(d / far, uSun), 0.), 5.)), day), k);
  }
`;
/** What grows on open ground, by where it is: teal in the low ground, heather over the hills, gold where it is high and dry. The turf and every blade that stands on it ask here.
    `k` is what is known of the spot: a slow pattern and a finer one, 0 to 1, and how high it is over the water. */
export const GL_TURF = /* glsl */ `
  uniform sampler2D uFolds;
  vec4 folded(vec3 p, vec3 b){ return texture2D(uFolds, p.zy + .37) * b.x + texture2D(uFolds, p.xz) * b.y + texture2D(uFolds, p.xy + .71) * b.z; } // just as lay() does it
  // how far it is heather, and how far it is dry; g is the height of the turf itself at that point, which makes the one end in tufts between the other
  vec2 growth(float big, float mid, float high, float g){
    float k = (big * .72 + mid * .28 - .5) * 2.6 + high * .011 - .30 + (g - .5) * .55;
    return vec2(smoothstep(.34, .52, k), smoothstep(50., 66., high + (mid - .5) * 46. + (g - .5) * 22.));
  }
  vec3 turfed(vec2 k, float mid){
    vec3 low = mix(vec3(.020, .150, .098), vec3(.062, .235, .085), mid), heath = mix(vec3(.082, .054, .180), vec3(.200, .088, .205), mid), dry = mix(vec3(.300, .170, .062), vec3(.360, .235, .115), mid);
    return mix(mix(low, heath, k.x), dry, k.y * .9);
  }
`;

/** The chart of the ground: for every direction its height over GLOBE.R, how much foam lies on the water there, how worn the ground is, and how much shade what stands there gives. */
export class Chart {
  readonly texture: THREE.DataArrayTexture;
  private readonly own = new Float32Array(6 * (FACE + 1) ** 2 * 3);
  constructor(private readonly globe: Globe) {
    this.texture = new THREE.DataArrayTexture(new Uint16Array(6 * (FACE + 1) ** 2 * 4), FACE + 1, FACE + 1, 6);
    this.texture.format = THREE.RGBAFormat;
    this.texture.type = THREE.HalfFloatType;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
  }
  /** Lays foam (0), wear (1) or shade (2) round a place, up to `r` metres off, `k` of it in the middle. */
  mark(what: 0 | 1 | 2, n: THREE.Vector3, r: number, k: number) {
    const { own } = this,
      least = Math.cos(r / GLOBE.R);
    for (let f = 0; f < 6; f++) {
      // where on that face it is, if it can reach it at all
      const s = f % 2 ? -1 : 1,
        [m, a, b] = f < 2 ? [n.x * s, n.y, n.z] : f < 4 ? [n.y * s, n.x, n.z] : [n.z * s, n.x, n.y];
      if (m < 0.3) continue;
      const wide = ((r / GLOBE.R) * 1.8) / m,
        from = (q: number) => clamp(Math.floor((q / m - wide + 1) * 0.5 * FACE), 0, FACE),
        to = (q: number) => clamp(Math.ceil((q / m + wide + 1) * 0.5 * FACE), 0, FACE);
      for (let j = from(b); j <= to(b); j++)
        for (let i = from(a); i <= to(a); i++) {
          const u = (i / FACE) * 2 - 1,
            v = (j / FACE) * 2 - 1,
            c = (m + a * u + b * v) / Math.sqrt(1 + u * u + v * v);
          if (c < least) continue;
          const d = (Math.acos(Math.min(1, c)) * GLOBE.R) / r,
            o = (f * (FACE + 1) ** 2 + j * (FACE + 1) + i) * 3 + what;
          own[o] = Math.min(1, own[o] + k * (1 - d * d) ** 2);
        }
    }
  }
  /** Hands it to the graphics card. */
  *done(): Making<void> {
    const { heights } = this.globe,
      { own } = this,
      to = this.texture.image.data as Uint16Array,
      half = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < heights.length; i++) {
      if (i % 12000 === 11999) yield;
      to[i * 4] = half(heights[i]);
      for (let k = 0; k < 3; k++) to[i * 4 + 1 + k] = own[i * 3 + k] ? half(own[i * 3 + k]) : 0;
    }
    this.texture.needsUpdate = true;
  }
}
/** Lays a grain of grain.ts on from three sides, but only from those that show, and only where it is asked for. xy: how high the surface is there and whether that is an edge or a crevice. */
export const GL_LAY = /* glsl */ `
  vec3 layX, layY; // how far on the next point of the picture is, which has to be asked for before anything is decided
  vec4 laid(sampler2D t, vec3 p, vec3 dx, vec3 dy, vec3 w, float s, float k, inout vec3 lean){
    vec4 o = vec4(0.), c; dx *= s; dy *= s; p *= s;
    if (w.x > .05) { c = textureGrad(t, p.zy + .37, dx.zy, dy.zy); o += c * w.x; lean += k * w.x * vec3(0., c.g - .5, c.r - .5); }
    if (w.y > .05) { c = textureGrad(t, p.xz, dx.xz, dy.xz); o += c * w.y; lean += k * w.y * vec3(c.r - .5, 0., c.g - .5); }
    if (w.z > .05) { c = textureGrad(t, p.xy + .71, dx.xy, dy.xy); o += c * w.z; lean += k * w.z * vec3(c.r - .5, c.g - .5, 0.); }
    return o;
  }
  vec4 lay(sampler2D t, vec3 p, vec3 w, float s, float k, inout vec3 lean){ return laid(t, p, layX, layY, w, s, k, lean); }
  // the same turned another way, for a second size of it that doesn't line up with the first
  vec4 lay2(sampler2D t, vec3 p, vec3 w, float s, float k, inout vec3 lean){ vec3 l = vec3(0.); vec4 o = laid(t, p.zxy, layX.zxy, layY.zxy, w.zxy, s, k, l); lean += l.yzx; return o; }
  vec3 sides(vec3 n){ vec3 w = n * n; w *= w; w *= w; return w / (w.x + w.y + w.z); }
  vec3 leaned(vec3 n, vec3 lean){ return normalize(n - lean + n * dot(lean, n)); }
`;

/** What everything there needs beside the light: the pictures of rock, turf, sand and water. */
export const GRAINS = { uRockG: () => grain('rock'), uTurfG: () => grain('sward'), uSandG: () => grain('sand'), uSwash: swash } as const;

/** The skin of that world. `under` in `own`: how far under the open ground a point is, how far over the water, how open it lies, how much of the sun gets there. */
export function soil(uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: 'attribute vec4 own; varying vec3 vP, vN, vW; varying vec4 vO; void main(){ vP = position; vN = normal; vO = own; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vP, vN, vW; varying vec4 vO; uniform sampler2D uRockG, uTurfG, uSandG, uSwash; uniform samplerCube uHeaps, uNightS; ${GL_LIGHT} ${GL_BLIGHT} ${GL_FOLD} ${GL_TURF} ${GL_CHART} ${GL_LAY} ${GL_EDDIES}
      // what hangs over the water: the sky as it is painted, and the glow of the air along the edge
      vec3 heaven(vec3 d, vec3 up, float s){
        float h = max(dot(d, up), 0.), day = smoothstep(-.2, .3, s), to = max(dot(d, uSun), 0.);
        vec3 c = mix(mix(vec3(.05, .07, .20), vec3(.34, .36, .80), day), mix(vec3(.010, .012, .045), vec3(.030, .040, .150), day), smoothstep(.02, .55, h)), q = textureCube(uNightS, d).rgb;
        q *= q * 6.; c += max(mix(vec3(dot(q, vec3(.3, .5, .2))), q, 1.3), 0.) * 1.1 + vec3(1.15, .52, .22) * day * pow(to, 6.) * .7;
        // and the clouds that hang there
        float a0 = uTime * .004; vec3 k = up * ${GLOBE.R.toFixed(1)}; float s0 = dot(k, d); k += d * (sqrt(s0 * s0 + ${((GLOBE.R + 150) ** 2 - GLOBE.R ** 2).toFixed(1)}) - s0); k.xz = mat2(cos(a0), sin(a0), -sin(a0), cos(a0)) * k.xz; vec4 h0 = textureCube(uHeaps, k);
        return mix(c, mix(vec3(.10, .12, .30), mix(vec3(1.5, .7, .5), vec3(1.05, .92, 1.05), smoothstep(0., .4, s)), day), smoothstep(.62, .90, h0.r * .62 + h0.b * .55) * .8);
      }
      // what of the land stands in the way of a look that comes off the water at p: its colour, and in w how much of it there is
      vec4 across(vec3 p, vec3 d, float s, float lit){
        vec4 o = vec4(0.); float t = 3.; const float p1 = ${GLOBE.R.toFixed(1)}; for (int i = 0; i < ${TOUCH_DEVICE ? 7 : 11}; i++) {
          t *= ${TOUCH_DEVICE ? '1.75' : '1.48'}; vec3 q = p + d * t; float r = length(q); vec4 m = charted(q / r); float wood = smoothstep(.25, .6, m.a) * step(1., m.r - ${GLOBE.sea.toFixed(1)}), in1 = ${GLOBE.R.toFixed(1)} + m.r + wood * 19. - r;
          if (in1 > 0. && m.r > ${(GLOBE.sea - 1).toFixed(1)}) { // trees are only known by their shade, so what is high over the ground is the green of them
            float high = m.r - ${GLOBE.sea.toFixed(1)}, day = smoothstep(-.18, .22, s); vec3 c = mix(mix(vec3(.50, .37, .28), vec3(.045, .17, .085), smoothstep(3., 8., high)), vec3(.20, .15, .15), smoothstep(30., 60., high)); vec3 w = q / r; c = mix(c, mix(vec3(.035, .150, .080), vec3(.42, .14, .15), smoothstep(.45, .7, smoothstep(-.4, .9, sin(w.x * 5. + 1.) + sin(w.z * 6. + 2.) * .8))) * (.55 + .9 * smoothstep(0., 19., r - p1 - m.r)), wood); // (rose where grove.ts has them so)
            float a = smoothstep(0., 2.5 + t * .05, in1) * (1. - o.a); o += vec4(c * (vec3(.22, .24, .46) + vec3(1.9, 1.35, .85) * day * mix(.35, 1., lit)) * a, a); if (o.a > .95) break; }
        }
        return o;
      }
      void main(){
        layX = dFdx(vP); layY = dFdy(vP); vec3 n = normalize(vN), up = normalize(vP), b = sides(n), lean = vec3(0.);
        float far = length(vW - cameraPosition), r = length(vP), under = vO.x, flat1 = dot(n, up), open = smoothstep(16., 3., under), near = smoothstep(420., 60., far);
        vec4 map = charted(up); float high = map.r - ${GLOBE.sea.toFixed(1)};
        vec3 no = vec3(0.); vec4 mid = lay(uFolds, vP, b, .011, 0., no); float slow = dot(mid.gba, vec3(.4, .35, .25));
        vec3 bl = blighted(vP);
        float s0 = dot(vP, uSun), s = dot(up, uSun), dark = smoothstep(.25, -.15, s), by = length(vW - uWaker), wave = max(smoothstep(170., 20., by), sung(vW));
        float tide = high + (mid.b - .5) * 2.6 + (mid.a - .5) * 1.6, wet = open * step(.6, flat1) * (1. - smoothstep(-.25, .15, tide));
        // clouds and hills throw shadows
        float lit = vO.w; if (s0 > 0. && under < 20.) { vec3 sky = normalize(vP + uSun * (sqrt(s0 * s0 - r * r + ${((GLOBE.R + 150) ** 2).toFixed(1)}) - s0)); float a0 = uTime * .004; sky.xz = mat2(cos(a0), sin(a0), -sin(a0), cos(a0)) * sky.xz; vec4 h0 = textureCube(uHeaps, sky); lit *= 1. - .75 * smoothstep(.60, .82, h0.r * .62 + h0.b * .55); }
        lit *= 1. - .78 * map.a; float sky1 = mix(.35, 1.1, vO.z); vec3 o = vec3(0.);

        if (wet < .99) {
          vec4 big = lay(uFolds, vP, b, .0011, 0., no);
          /* rock, turf, sand and snow, each ending where another stands higher than it */
          float cliff = smoothstep(.86, .70, flat1 + (slow - .5) * .22 - map.b * .10), cave = smoothstep(4., 60., under);
          float dry = 1. - bl.x, shore = smoothstep(9.5, 2.5, tide + slow * 5.) * open * smoothstep(.62, .8, flat1), cold = smoothstep(80., 90., high + (slow - .5) * 44.) * open * smoothstep(.55, .72, flat1);
          float bare = max(max(cliff, 1. - open), smoothstep(.35, .75, map.b + (mid.r - .5) * .7) * .85);
          vec3 leanR = vec3(0.), leanT = vec3(0.), leanS = vec3(0.), c = vec3(0.);
          vec2 g = lay(uTurfG, vP, b, 1. / 21., 1.0, leanT).ba; if (far < 420.) g = mix(g, lay2(uTurfG, vP, b, 1. / 8.5, .55 * near, leanT).ba, .42 * near);
          float rocky = smoothstep(-.10, .12, bare - .5 + (.42 - g.x) * .5) ;
          rocky = max(rocky, bl.x * .55);
          if (rocky > .003) {
            vec2 fine = lay(uRockG, vP, b, 1. / 27., 1.55, leanR).ba, wide = lay2(uRockG, vP, b, 1. / 104., 1.15, leanR).ba;
            float edge = (fine.y - .5) * .75 + (wide.y - .5) * .85, h = fine.x * .55 + wide.x * .45;
            // laid down in beds that run level round the world, some hard, some soft and eaten away
            float bed = r * .105 + mid.r * 1.1 + wide.x * .5, f = fract(bed), tone = h13(vec3(floor(bed))), ledge = smoothstep(.0, .10, f) * smoothstep(1., .82, f);
            leanR += up * ((smoothstep(.16, .0, f) - smoothstep(.84, 1., f)) * .42 * cliff);
            vec3 stone = mix(mix(vec3(.150, .108, .150), vec3(.330, .235, .215), tone), vec3(.420, .300, .235), smoothstep(.62, .9, big.b * .6 + tone * .5)) * (.42 + .62 * fine.x + .5 * wide.x) * (1. + clamp(edge, -.6, .7) * 1.5) * mix(.55, 1., ledge);
            stone += vec3(.16, .12, .22) * smoothstep(.12, .5, edge);
            // lichen on what lies open, and it is dark where water runs down it
            stone = mix(stone, vec3(.115, .175, .120) * (.5 + 1.1 * g.x), smoothstep(.45, .8, flat1 + (mid.g - .5) * .8) * open * dry * .6 * (1. - map.b));
            stone *= 1. - .45 * smoothstep(3., .2, tide) * open;
            vec3 deep = mix(vec3(.060, .055, .165), vec3(.205, .140, .300), tone * .5 + slow * .6) * (.40 + .7 * fine.x + .5 * wide.x) * (1. + clamp(edge, -.6, .7) * 1.5) * mix(.7, 1., ledge);
            c = mix(stone, deep, cave);
          }
          vec2 kind = growth(big.g, mid.r, high, g.x); vec3 leaf = turfed(kind, slow) * (.20 + 2.3 * g.x * g.x + .2 * g.x) * 1.35;
          leaf *= 1. - .5 * map.a; // it is dark under trees
          vec3 ground = mix(leaf, vec3(.225, .150, .110) * (.5 + .9 * g.x), smoothstep(.12, .5, map.b + (mid.r - .5) * .5) * .75);
          c = mix(ground, c, rocky); lean = mix(leanT, leanR, rocky);
          if (shore > .003 || cold > .003) {
            vec2 q = lay(uSandG, vP, b, 1. / 19., .75, leanS).ba, q2 = lay2(uSandG, vP, b, 1. / 63., .55, leanS).ba;
            float k = smoothstep(.30, .62, shore + (q.x - g.x * .8) * .35 - cliff * .35);
            // wet where the last wave has been
            float damp1 = smoothstep(2.6, .5, tide - .5 * sin(uTime * .55 + mid.g * 12.));
            vec3 beach = mix(vec3(.560, .400, .300), vec3(.660, .520, .400), slow) * (.40 + .75 * q.x + .40 * q2.x) * (1. + (q.y - .5) * .9) * mix(1., .42, damp1);
            c = mix(c, beach, k); lean = mix(lean, leanS * mix(1., .35, damp1), k);
            float w = smoothstep(.32, .60, cold + (q2.x - .5) * .5 - cliff * .5 * smoothstep(.55, .35, q.x));
            c = mix(c, vec3(.700, .760, .930) * (.80 + .3 * q.x), w); lean = mix(lean, leanS * 1.25, w);
            o += w * vec3(1.6, 1.8, 2.4) * step(.985, h13(floor(vP * 2.2))) * pow(max(dot(leaned(n, leanS * 2.), normalize(uSun - normalize(vW - cameraPosition))), 0.), 14.) * near * lit * 1.5;
          }
          c = mix(c, mix(vec3(.018, .012, .028), vec3(.090, .062, .110), g.x * slow * 2.6), bl.x * .90);
          vec3 nb = leaned(n, lean * mix(.55, 1., near));
          o += c * lampS(vP, nb, under, lit, sky1 * (1. - .35 * map.a));
          // lights that come up by night, and round whoever passes
          float grown = (1. - rocky) * (1. - shore) * open * dry;
          if (grown > .01) {
            vec3 q = vP * .30, i = floor(q), hh = h33(i); float seed = step(.86 - .22 * wave, h13(i + 7.)) * smoothstep(.13, .03, length(fract(q) - .5 - (hh - .5) * .6)) * smoothstep(620., 200., far);
            o += grown * mix(vec3(.25, 1.5, 1.2), vec3(1.9, .55, 1.5), kind.x) * (seed * (.10 + 1.5 * dark + 1.3 * wave) + (.05 * dark + .08 * wave) * g.x);
          }
          if (bl.x + bl.y > .001) { // cracks in what is dead, with the void's light running in to where it comes from, and the wave that brings all of it back
            float crack = smoothstep(.026, .004, abs(mid.g - .5)) * smoothstep(.25, .5, mid.a) + smoothstep(.030, .006, abs(slow - .5)) * .30 * near, run = pow(.5 + .5 * sin(bl.z * .09 + uTime * 2.2 + slow * 5.), 3.);
            o = o * (1. - .5 * bl.x) + bl.x * vec3(2.0, .22, 1.05) * (crack * (.10 + run * .9) * smoothstep(190., 20., bl.z) * smoothstep(2200., 500., far) + .55 * smoothstep(95., 5., bl.z) * smoothstep(300., 1000., far)) + bl.y * bl.y * mix(vec3(.12, .95, .60), vec3(1.2, .80, .25), slow) * (.2 + .7 * g.x); }
          // the walls of the caves hold stars, as the sky does, and a thread of light runs along the beds of the rock
          if (cave > .01) {
            vec3 a = vP * .20, ai = floor(a), ah = h33(ai); float size = .5 + ah.z * ah.z, on = step(.80 - .2 * wave, h13(ai + 11.)) * (smoothstep(.13 * size, .02, length(fract(a) - .5 - (ah - .5) * .6)) + .10 * smoothstep(.2, .0, length(fract(a) - .5 - (ah - .5) * .6))) * smoothstep(700., 200., far);
            vec3 e = vP * .52, ei = floor(e), eh = h33(ei + 5.); on += .55 * step(.80, h13(ei + 3.)) * smoothstep(.18, .03, length(fract(e) - .5 - (eh - .5) * .6)) * smoothstep(240., 60., far);
            o += dry * cave * on * mix(vec3(.5, 1.1, 2.4), vec3(2.6, 1.7, .8), step(.62, ah.x)) * (.65 + .35 * sin(uTime * 1.7 + ah.y * 50.)) * (.8 + 1.5 * wave);
            float part = abs(fract(r * .13 + mid.r * .8 + (g.x - .5) * .12) - .5);
            o += dry * cave * vec3(.30, .55, 1.35) * smoothstep(.482, .5, part) * smoothstep(.45, .7, big.g * .6 + mid.b * .4) * (.35 + 1.3 * wave) * (.7 + .3 * sin(uTime * 1.1 - r * .06));
          }
        }
        if (wet > .01) {
          vec3 d = normalize(vW - cameraPosition), bu = sides(up), leanW = vec3(0.); float day = smoothstep(-.2, .3, s), t = uTime;
          float churn = map.g, deep = max(0., -tide);
          // ripples of three sizes, that run through one another
          vec4 a1 = lay(uSwash, vP + vec3(t * .9, -t * .7, t * .8), bu, 1. / 34., 0., no), a2 = vec4(.5), a3 = ${TOUCH_DEVICE ? 'mid.brga' : 'lay2(uSwash, vP + vec3(-t * 1.3, t * 1.1, t), bu, 1. / 71., 0., no)'};
          if (near > .0) a2 = lay2(uSwash, vP - vec3(t * .8, t * .6, -t * .9), bu, 1. / 13., 0., no);
          // (that picture keeps its ripples in the last two channels)
          vec3 tx = normalize(cross(up, abs(up.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), ty = cross(up, tx);
          vec2 rip = (a1.ba - .5) * .55 + (a3.ba - .5) * .7 + (a2.ab - .5) * .55 * near; rip *= 1. + churn * 1.5;
          leanW = tx * rip.x + ty * rip.y;
          float churn1, crest; vec3 swell = eddied(vP, churn1, crest); // the waves that a ship has made
          vec3 wn = normalize(up + leanW * mix(.10, .34, near) - swell * 2.1); leanW -= swell * 1.2; churn = max(churn, churn1 * .9);
          float face = max(dot(-d, wn), 0.), skim = .03 + .97 * pow(1. - face, 5.), down = max(dot(-d, up), .12);
          // the bed, seen where the light bends to, and less of it the more water lies over it
          vec3 along = d + up * dot(-d, up), bed = vP + along / down * min(deep, 9.) * .55 - up * deep + leanW * deep * .5, lb = vec3(0.);
          vec3 floor1 = vec3(0.);
          if (deep < 8.) {
            vec2 sandy = lay(uSandG, bed, bu, 1. / 19., .7, lb).ba, stony = lay(uRockG, bed, bu, 1. / 27., 1., lb).ba;
            floor1 = mix(vec3(.60, .45, .33) * (.55 + .6 * sandy.x), vec3(.16, .17, .16) * (.4 + 1.1 * stony.x), smoothstep(.45, .62, stony.x * .6 + mid.g * .5));
            float net = near * day * lit > .01 ? min(lay(uSwash, bed + vec3(t * .8, t * .5, -t * .7), bu, 1. / 23., 0., no).g, a2.g + .25) : 0.;
            floor1 *= lampS(vP, leaned(up, lb), 0., lit, 1.) * (1. + 1.6 * net * day * lit * smoothstep(0., 1.5, deep) * near) * .85 * smoothstep(8., 4., deep);
          }
          float way = deep / max(face, .35); vec3 gone = exp(-way * vec3(.42, .105, .075));
          vec3 body = mix(vec3(.012, .150, .185), vec3(.006, .040, .150), smoothstep(2., 12., deep)) * (.16 + 1.15 * day * mix(.45, 1., lit)) + vec3(.02, .16, .20) * dark * .35;
          vec3 w = floor1 * gone + body * (1. - gone);
          // over it lies the sky, with its stars
          vec3 e = reflect(d, wn); e += up * max(0., .06 - dot(e, up)); e = normalize(e);
          vec3 st = e * 38., ai = floor(st), ah = h33(ai); float star = step(.92, h13(ai + 3.)) * smoothstep(.14, .02, length(fract(st) - .5 - (ah - .5) * .6));
          vec3 above = heaven(e, up, s) + mix(vec3(.6, .9, 1.8), vec3(2.2, 1.5, .8), ah.x) * star * (.5 + .5 * sin(t * 2. + ah.y * 40.)) * (.5 + .8 * dark) * smoothstep(600., 150., far);
          // the far shore stands in it upside down
          if (skim > .06 && far < 700.) { vec4 land = across(vP, e, s, lit); land.rgb *= .6 + .75 * a1.a; land *= smoothstep(700., 400., far) * .86; above = above * (1. - land.a) + land.rgb; }
          w = mix(w, above, min(1., skim * 1.15 + .03));
          // so does the ship, dark against the sky, with its fire behind it
          vec3 to1 = uWaker - vW; float at1 = dot(to1, e); if (at1 > 0. && at1 < 60.) { float off1 = length(to1 - e * at1), speed = length(uWent); vec3 tail = to1 - uWent / max(speed, 1.) * 5.; float off2 = length(tail - e * dot(tail, e)), k1 = smoothstep(60., 15., at1);
            w = mix(w, vec3(.05, .045, .07) + .2 * w, smoothstep(4.2, 1.6, off1) * k1 * .7); w += vec3(2.2, 1.35, .6) * (exp(-off2 * off2 * .22) * .6 + exp(-off2 * .30) * .12) * k1 * smoothstep(5., 50., speed); }
          // light comes through the top of a wave, and its far side is in its own shade
          w = w * (1. + clamp(-dot(swell, uSun) * 2.2, -.35, .7)) * (1. - .30 * smoothstep(.0, 1., -crest)) + vec3(.04, .26, .27) * (.15 + day * mix(.4, 1., lit)) * min(max(crest, 0.) * 1.5, .8);
          // the sun lies in it as a road of sparks, each of them on a ripple that leans just so
          float gleam = max(dot(e, uSun), 0.), glint = smoothstep(.56, .80, a2.a * .55 + a1.b * .45) * near;
          w += vec3(3.6, 2.3, 1.15) * lit * smoothstep(-.1, .15, s) * (pow(gleam, 420.) * 1.6 + pow(gleam, 60.) * .11 + pow(gleam, 14.) * glint * .75 + min(length(swell), .5) * pow(gleam, 8.) * .35);
          // foam: lines of it that come in to the shore one after another, and all that a fall throws up
          if (deep < 4.2 || churn > .01) {
          vec4 lace = lay(uSwash, vP + leanW * .8, bu, 1. / 25., 0., no), lace2 = near > .0 ? lay2(uSwash, vP - vec3(t * .2), bu, 1. / 9., 0., no) : lace;
          float roll = fract(deep * .30 + t * .11 + mid.g * 2.2), breaker = smoothstep(.0, .10, roll) * smoothstep(.55, .10, roll) * smoothstep(3.6, .6, deep) * (.45 + .55 * smoothstep(.4, .6, mid.r)), lip = smoothstep(.65, .05, deep + (lace.r - .5) * .5);
          float froth = max(max(breaker * .85, lip), churn * 1.15), foam = smoothstep(.92 - froth * .85, 1.12 - froth * .72, max(lace.g, lace2.g * .85) * .75 + lace.r * .25 + froth * .16);
          w = mix(w, vec3(.93, .97, 1.) * (.10 + .82 * day * mix(.35, 1., lit) + .18 * dark) * (.62 + .5 * lace2.r), foam * .88);
          w += vec3(.1, .7, .8) * sung(vW) * foam * .6;
          }
          w *= mix(vec3(1.), vec3(.22, .10, .20), bl.x * smoothstep(-6., 1., high) + bl.x * .6);
          o = mix(o, w, wet);
        }
        // mist lies in the low ground
        float mist = (1. - exp(-max(far - 120., 0.) / 900.)) * exp(-max(high, 0.) / 18.) * open * mix(.34, .16, wet); o = mix(o, mix(vec3(.05, .09, .22), mix(vec3(1.1, .55, .42), vec3(.42, .56, .92), smoothstep(-.05, .4, s)), smoothstep(-.25, .2, s)), mist);
        gl_FragColor = vec4(aired(o, vW, under), 1.);
      }`,
  });
}
/** For whatever has to know how the ground leans where it stands: the way off it, and how steep that is. */
export function lie(globe: Globe, n: THREE.Vector3, out: THREE.Vector3, far = 0.011) {
  const x = _x.set(-n.y, n.x, 0),
    y = _y;
  if (x.lengthSq() < 1e-6) x.set(1, 0, 0);
  x.normalize();
  y.crossVectors(n, x);
  const h = (a: number, b: number) => globe.height(_n.copy(n).addScaledVector(x, a * far).addScaledVector(y, b * far)),
    u = (h(1, 0) - h(-1, 0)) / (2 * far * GLOBE.R),
    v = (h(0, 1) - h(0, -1)) / (2 * far * GLOBE.R);
  out.copy(n).addScaledVector(x, -u).addScaledVector(y, -v).normalize();
  return Math.hypot(u, v);
}
const _x = V(),
  _y = V(),
  _n = V();
