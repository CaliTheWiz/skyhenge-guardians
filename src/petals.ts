/* SKYHENGE GUARDIANS / petals.ts
   The glass flowers of the awake world, as high as houses: two rings of cupped petals on a bent stalk with blades at its foot. They are shut by day and half open by night,
   and open wide for whoever passes. */
import * as THREE from 'three';
import { TAU, seeded, smooth } from './config';
import { GL_EDDIES } from './eddies';
import { GLOBE } from './globe';
import { GL_FADED, GL_SPOT, Scatter, footing, upright } from './scatter';
import { GL_LIGHT, lie } from './soil';
import { TOUCH_DEVICE } from './touch';
import type { Blight } from './blight';
import type { Globe } from './globe';
import type { Making } from './making';
import type { Spot } from './scatter';
import type { Chart } from './soil';

/** One flower with a stalk 1 high. `part`: which way that petal points, how far out along it, how far to its side from -1 to 1, and what it is: 0 the stalk, 1 a petal of the
    outer ring, 2 of the inner, 3 a blade at the foot, 4 what stands in its heart. The shader bends all of it into shape. */
function flower(fine: number) {
  const pos: number[] = [],
    part: number[] = [],
    put = (p: readonly [number, number, number], q: readonly [number, number, number, number]) => {
      pos.push(...p);
      part.push(...q);
    },
    sides = [3, 4, 6][fine],
    rows = [1, 3, 6][fine];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < sides; i++) {
      const c = (di: number, dj: number) => {
        const y = (j + dj) / rows,
          a = ((i + di) / sides) * TAU,
          r = 0.05 - 0.026 * y + 0.03 * (1 - y) ** 6 + 0.022 * smooth(0.86, 1, y);
        put([Math.cos(a) * r, y * 1.02, Math.sin(a) * r], [a, y, 0, 0]);
      };
      for (const [x, y] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]] as const) c(x, y);
    }
  const leaf = (a: number, kind: number, along: number, over: number) => {
    for (let j = 0; j < along; j++)
      for (let i = 0; i < over; i++) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]] as const) put([0, 0, 0], [a, (j + y) / along, ((i + x) / over) * 2 - 1, kind]);
  };
  const [long, over] = [[2, 1], [3, 2], [6, 4]][fine];
  for (let i = 0; i < 6; i++) leaf((i / 6) * TAU, 1, long, over);
  if (fine) for (let i = 0; i < 5; i++) leaf(((i + 0.5) / 5) * TAU, 2, long - 1, over);
  if (fine) for (let i = 0; i < 3; i++) leaf((i / 3) * TAU + 0.5, 3, long, 2);
  if (fine > 1) for (let i = 0; i < 7; i++) leaf((i / 7) * TAU, 4, 2, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 4));
  return g;
}
const GLASS: Omit<THREE.ShaderMaterialParameters, 'uniforms'> = {
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 part; varying vec3 vP, vN, vW; varying vec4 vL, vK; uniform vec3 uWaker, uSun; uniform vec4 uSong; uniform float uTime; ${GL_SPOT} ${GL_EDDIES}
    void main(){
      spot(); vec3 foot = sAt + uHome; float s = dot(normalize(sAt), uSun), by = length(foot - uWaker), kind = part.w, a = part.x, o = part.y, w = part.z;
      float open = clamp(mix(.22, .58, smoothstep(.2, -.2, s)) + max(smoothstep(190., 60., by), uSong.w < 0. ? 0. : smoothstep(330., 0., abs(length(foot - uSong.xyz) - uSong.w))), 0., 1.) + .03 * sin(uTime * 1.1 + sAt.x);
      open = open * (1. - sBlight.x) + sBlight.y * .4;
      vec3 p = position, n = vec3(cos(a), .1, sin(a));
      if (kind > .5) {
        // how it rises where it starts, how much that turns down along it, how long and how wide it is, and how hollow
        vec4 q = kind < 1.5 ? vec4(mix(1.52, .62, open), mix(-.15, 1.25, open), .74, .185) : kind < 2.5 ? vec4(mix(1.55, 1.02, open), mix(-.2, .95, open), .56, .15) : kind < 3.5 ? vec4(1.25, 1.7, .62, .075) : vec4(mix(1.55, 1.2, open), .5, .30, .012);
        float t = q.x - q.y * o, m = q.x - q.y * o * .5, l = q.z * o, wide = q.w * (kind > 3.5 ? 1. + 1.4 * step(.9, o) : pow(max(sin(3.14159 * pow(clamp(o * .93 + .05, 0., 1.), .78)), 0.), .8)) * mix(.62, 1., open), hollow = kind < 2.5 ? .55 : .3;
        vec3 r1 = vec3(cos(a), 0., sin(a)), side = vec3(-sin(a), 0., cos(a)); vec3 face = vec3(0., cos(t), 0.) - r1 * sin(t);
        p = r1 * ((kind > 2.5 && kind < 3.5 ? .03 : .035) + l * cos(m)) + vec3(0., (kind > 2.5 && kind < 3.5 ? 0. : 1.) + l * sin(m), 0.) + side * w * wide + face * w * w * wide * hollow;
        p += face * wide * .10 * sin(o * 9. + a * 3.) * w; // no petal is quite flat
        n = normalize(face - side * w * hollow * 1.6);
      }
      p *= 1. - .9 * sBlight.x * step(.5, kind); float up1 = max(p.y, 0.), lean = sOwn.y * 40.;
      p.xz += vec2(cos(lean), sin(lean)) * .13 * up1 * up1 + vec2(sin(uTime * .8 + sAt.z), cos(uTime * .7 + sAt.x)) * .022 * up1 * up1; p.y -= .02 * up1 * up1; if (kind < .5) p.xz += vec2(sin(lean), -cos(lean)) * .05 * sin(up1 * 3.14159);
      float stir; vec3 bent = gusted(sAt + spun(p * sSize, sTurn), stir); // it nods, and its petals with it
      vP = sAt + spun(p * sSize, sTurn) + (bent * (1. + .25 * stir * sin(uTime * 9. + a * 2. + sOwn.y * 40.)) - normalize(sAt) * dot(bent, bent) * .25) * sSize * .34 * up1 * up1; vN = spun(n, sTurn); vL = vec4(o, w, kind, open); vK = vec4(sOwn.xy, sBlight.x, 0.);
      vec4 g = modelMatrix * vec4(vP, 1.); vW = g.xyz; gl_Position = projectionMatrix * viewMatrix * g; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vW; varying vec4 vL, vK; ${GL_FADED} ${GL_LIGHT}
    void main(){
      faded(); vec3 d = vW - cameraPosition; float far = length(d); d /= far; if (smoothstep(4., 13., far) <= fract(52.9829189 * fract(dot(gl_FragCoord.xy + 7., vec2(.06711056, .00583715))))) discard;
      vec3 n = normalize(vN), up = normalize(vP); float in1 = dot(n, d) > 0. ? 0. : 1.; if (in1 < .5) n = -n;
      float o = vL.x, w = abs(vL.y), kind = vL.z, open = vL.w, s = dot(up, uSun), dark = smoothstep(.25, -.15, s), k = vK.y; vec3 li = lamp(vP, n, 0.), c, e = vec3(0.);
      vec3 root = vK.x < .5 ? mix(vec3(.02, .34, .52), vec3(.10, .14, .60), k) : mix(vec3(.62, .05, .36), vec3(.74, .16, .07), k), tip = vK.x < .5 ? mix(vec3(.34, .92, .84), vec3(.42, .66, 1.), k) : mix(vec3(1., .52, .80), vec3(1., .74, .36), k);
      if (kind < .5 || (kind > 2.5 && kind < 3.5)) { // stalk and blades: green glass, darker at the foot
        float rib = kind < .5 ? .5 + .5 * sin(vL.x * 60.) : smoothstep(.0, .14, w); c = mix(vec3(.05, .17, .15), vec3(.16, .40, .27), o) * mix(.65, 1.1, rib); c = mix(c, root, .35 * smoothstep(.75, 1., o) * step(kind, .5));
        c = c * li + c * vec3(.9, 1.1, .5) * pow(max(dot(d, uSun), 0.), 3.) * smoothstep(-.1, .2, s);
      } else if (kind > 3.5) c = mix(root, vec3(1.7, 1.15, .45), smoothstep(.3, 1., o)) * (.35 + .5 * li + (.5 + .9 * dark) * open);
      else {
        // veins run out from the middle rib, and the edge is thinner and paler
        float fan = abs(fract(w * 2.6 + o * 3.2) - .5), vein = max(smoothstep(.10, .02, fan) * smoothstep(1., .5, w) * .6, smoothstep(.07, .015, w)) * smoothstep(420., 90., far), rim = pow(1. - abs(dot(n, d)), 2.5), thin = smoothstep(.62, 1., w) * .6 + smoothstep(.7, 1., o) * .5;
        c = mix(root, tip, clamp(o * .8 + thin * .5 + k * .1, 0., 1.)); c *= 1. - vein * .42;
        float gleam = pow(max(dot(reflect(d, n), uSun), 0.), 26.) * smoothstep(-.1, .2, s);
        e = c * (.10 + .55 * dark + .35 * open * (1. - o)) + tip * rim * mix(.16, .55, dark) + vec3(1.3, .8, .36) * pow(1. - o, 3.) * open * in1 * mix(.35, .8, dark) + vec3(2.2, 1.7, 1.2) * gleam * .7;
        e += c * vec3(1.5, 1.2, .9) * pow(max(dot(d, uSun), 0.), 3.) * smoothstep(-.1, .2, s); // the sun comes through it
        c = c * li * .85;
      }
      c = mix(c + e, vec3(.02, .014, .026), vK.z * .9);
      gl_FragColor = vec4(aired(c, vW, 0.), 1.); }`,
};
export function* petals(root: THREE.Object3D, globe: Globe, blight: Blight, chart: Chart, light: Record<string, THREE.IUniform>, free: (n: THREE.Vector3, pad: number) => boolean): Making<Scatter> {
  const many = TOUCH_DEVICE ? 800 : 1300,
    r = seeded(601),
    p = new THREE.Vector3(),
    off = new THREE.Vector3(),
    spots: Spot[] = [];
  for (let tries = 0; tries < 60000 && spots.length < many; tries++) {
    if (tries % 200 === 199) yield;
    const z = r() * 2 - 1,
      a = r() * TAU,
      k = Math.sqrt(1 - z * z);
    p.set(Math.cos(a) * k, Math.sin(a) * k, z);
    // thick here, none there
    const thick = Math.sin(p.x * 7 + 1) + Math.sin(p.y * 8 + p.z * 5) + Math.sin(p.z * 9 - p.x * 4),
      h = globe.height(p);
    if (h < GLOBE.sea + 6 || h > 84 || (thick < 0.9 && r() > 0.04)) continue;
    if (globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r * 1.5) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 10 || !free(p, 4)) continue;
    const steep = lie(globe, p, off, 0.013),
      size = 5 + 15 * r() ** 2.2;
    if (steep > 0.75 || spots.some(s => s.at.distanceToSquared(off.copy(p).multiplyScalar(s.at.length())) < ((s.size + size) * 0.34) ** 2)) continue;
    const warm = Math.sin(p.x * 3 + 2) + Math.sin(p.y * 4) + (r() - 0.5) * 0.8 > 0 ? 0 : 1;
    spots.push({ at: footing(globe, p).addScaledVector(p, -0.3 - size * 0.05 * steep), turn: upright(p, r() * TAU), size, a: warm, b: r(), sore: blight.at(p) });
    chart.mark(2, p, size * 0.8, 0.45);
  }
  yield;
  return new Scatter(root, spots, [flower(2), flower(1), flower(0)], TOUCH_DEVICE ? [80, 240, 900] : [120, 360, 1200], light, GLASS, GLOBE.R);
}
