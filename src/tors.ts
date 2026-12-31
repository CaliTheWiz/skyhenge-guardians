/* SKYHENGE GUARDIANS / tors.ts
   The loose rock of the awake world: boulders that came down off the cliffs and lie at their feet and along the beaches, tors on the bare hilltops, and stacks that stand
   in the sea. All are of the same stone as the ground they lie on, with moss on what faces the sky. */
import * as THREE from 'three';
import { TAU, lerp, seeded, smooth } from './config';
import { GLOBE } from './globe';
import { wooded } from './grove';
import { GL_FADED, GL_SPOT, Scatter, footing, upright } from './scatter';
import { GL_LAY, GL_LIGHT, lie } from './soil';
import { boulder, stack } from './stones';
import { TOUCH_DEVICE } from './touch';
import { GeoBatch } from './world';
import type { Blight } from './blight';
import type { Lump } from './deep';
import type { Globe } from './globe';
import type { Making } from './making';
import type { Spot } from './scatter';
import type { Chart } from './soil';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  /** How large they are while they are made: the ledges of a stack are so many metres high. */
  S = 26,
  UNIT = new THREE.Matrix4().makeScale(S, S, S),
  /** Tones that the shader makes its own rock of: what broke lately, and what has lain open. */
  FRESH = [0.55, 0.75, 0.95].map(k => new THREE.Color(k, 0, 0)),
  ASH = new THREE.Color(1, 0, 0);
type Shape = (b: GeoBatch, fine: number) => void;
const stone = (b: GeoBatch, seed: number, x: number, y: number, z: number, r: number, flat: number, fine: number) => b.add(boulder(seed, 11, [1, 2, 3][fine], 0.045), new THREE.Matrix4().makeRotationY(seed).scale(V(r, r * flat, r * 0.86)).setPosition(x, y, z).premultiply(UNIT), 0xffffff, { jitter: 0.12 }),
  pile = (b: GeoBatch, seed: number, x: number, z: number, h: number, r: number, thin: number) => stack(b, x * S, z * S, -0.25 * S, h * S, [r * 1.25, r, r * lerp(0.95, 0.75, thin), r * lerp(0.7, 0.2, thin)].map(k => k * S), FRESH, ASH, seed);
/** Each about 1 high, and as deep in the ground as that leans. */
const SHAPES: readonly Shape[] = [
  // boulders that lie together
  (b, fine) => {
    stone(b, 21, 0, 0.36, 0, 0.72, 0.86, fine);
    stone(b, 34, 0.86, 0.14, 0.3, 0.42, 0.8, fine);
    if (fine) stone(b, 47, -0.5, 0.1, 0.66, 0.34, 0.75, fine);
    if (fine > 1) for (const [i, [x, z, r]] of ([[1.25, -0.35, 0.16], [0.35, 1.02, 0.18], [-0.95, 0.1, 0.13], [-0.3, -0.92, 0.2], [1.5, 0.42, 0.11]] as const).entries()) stone(b, 60 + i, x, 0.02, z, r, 0.8, 0);
  },
  // slabs piled up by the weather
  (b, fine) => {
    for (const [i, [x, y, z, r, f]] of ([[0, 0.1, 0, 0.62, 0.36], [0.06, 0.42, 0.04, 0.5, 0.36], [-0.05, 0.68, 0, 0.42, 0.38], [0.05, 0.9, -0.03, 0.26, 0.45], [0.75, 0.05, 0.25, 0.3, 0.5]] as const).entries()) if (fine || i < 4) stone(b, 80 + i * 13, x, y, z, r, f, Math.max(0, fine - (i > 3 ? 1 : 0)));
    if (fine > 1) for (const [i, [x, z, r]] of ([[-0.7, 0.4, 0.14], [0.2, 0.85, 0.12], [-0.45, -0.66, 0.17]] as const).entries()) stone(b, 160 + i, x, 0, z, r, 0.8, 0);
  },
  // teeth of rock, broken along their joints
  (b, fine) => {
    pile(b, 7, 0, 0, 1, 0.2, 1);
    pile(b, 19, 0.24, 0.1, 0.62, 0.17, 1);
    if (fine) pile(b, 23, -0.2, 0.16, 0.44, 0.15, 0.8);
    if (fine) pile(b, 31, 0.06, -0.24, 0.3, 0.16, 0.6);
    if (fine > 1) for (const [i, [x, z, r]] of ([[0.5, 0.35, 0.07], [-0.42, -0.2, 0.09], [0.2, 0.46, 0.06], [-0.3, 0.42, 0.07]] as const).entries()) stone(b, 190 + i, x, -0.01, z, r, 0.8, 0);
  },
];
const shape = (kind: number, fine: number) => {
  const b = new GeoBatch(seeded(40 + kind));
  SHAPES[kind](b, fine);
  return b.build().scale(1 / S, 1 / S, 1 / S);
};
const ROCK: Omit<THREE.ShaderMaterialParameters, 'uniforms'> = {
  vertexShader: /* glsl */ `
    attribute vec3 color; varying vec3 vP, vN, vW, vG; varying vec4 vK; ${GL_SPOT}
    void main(){ spot(); vP = sAt + spun(position * sSize, sTurn); vN = spun(normal, sTurn); vG = normal; vK = vec4(color.r, position.y * sSize, sOwn.x, sBlight.x); vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  // the same rock as soil.ts has, laid down in the same beds
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vW, vG; varying vec4 vK; uniform sampler2D uRockG, uTurfG, uFolds; ${GL_FADED} ${GL_LIGHT} ${GL_LAY}
    void main(){
      faded(); layX = dFdx(vP); layY = dFdy(vP); vec3 n = normalize(vN), up = normalize(vP), b = sides(n), lean = vec3(0.), no = vec3(0.); float r = length(vP), far = length(vW - cameraPosition), flat1 = dot(n, up), s = dot(up, uSun);
      vec4 mid = lay(uFolds, vP, b, .013, 0., no); vec2 fine = lay(uRockG, vP, b, 1. / 21., 1.7, lean).ba, wide = lay2(uRockG, vP, b, 1. / 74., 1.1, lean).ba, g = lay(uTurfG, vP, b, 1. / 14., 0., no).ba;
      float edge = (fine.y - .5) * .8 + (wide.y - .5) * .8, bed = r * .21 + mid.r * 1.1, f = fract(bed), tone = fract(sin(floor(bed) * 12.9898) * 43758.5453), sea = vK.z;
      vec3 c = mix(mix(vec3(.160, .116, .155), vec3(.340, .245, .220), tone), vec3(.420, .300, .235), smoothstep(.5, .8, mid.b)) * (.42 + .65 * fine.x + .5 * wide.x) * (1. + clamp(edge, -.6, .7) * 1.6) * mix(.8, 1.12, vK.x) * mix(.72, 1., smoothstep(0., .08, f));
      c += vec3(.16, .12, .22) * smoothstep(.12, .5, edge);
      float moss = smoothstep(.42, .72, flat1 + (mid.g - .5) * .7 + (g.x - .5) * .5) * (1. - vK.w) * (1. - .8 * sea);
      c = mix(c, mix(vec3(.030, .165, .085), vec3(.130, .240, .070), mid.g) * (.25 + 1.7 * g.x * g.x + .3 * g.x), moss * .92);
      // dark and wet as far up as the sea reaches, and with the ground's own colour at its foot elsewhere
      float over = r - ${(GLOBE.R + GLOBE.sea).toFixed(1)}; c *= mix(1., mix(.38, 1., smoothstep(1., 4.5, over + mid.r * 2.)), sea); c *= mix(smoothstep(-1.5, 3.5, vK.y) * .5 + .5, 1., sea);
      c = mix(c, vec3(.05, .035, .06) * (.4 + g.x), vK.w * .85);
      vec3 nb = leaned(n, mix(lean, no, moss * .7)), o = c * lampS(vP, nb, 0., 1., mix(.45, 1., smoothstep(-.5, .5, flat1 + .25 * edge)));
      o += moss * vec3(.10, .75, .60) * (.03 * smoothstep(.25, -.15, s) + .06 * max(smoothstep(150., 20., length(vW - uWaker)), sung(vW))) * g.x;
      gl_FragColor = vec4(aired(o, vW, 0.), 1.); }`,
};
/** Lays them all out. What a ship could run into goes to `lumps`, in the world's own measure. */
export function* tors(root: THREE.Object3D, globe: Globe, blight: Blight, chart: Chart, light: Record<string, THREE.IUniform>, lumps: Lump[], more: readonly Spot[], free: (n: THREE.Vector3, pad: number) => boolean): Making<Scatter[]> {
  const many = TOUCH_DEVICE ? 1100 : 1700,
    q = seeded(5150),
    p = V(),
    off = V(),
    spots: Spot[][] = SHAPES.map((_, i) => (i ? [] : [...more]));
  for (let tries = 0, i = 0; tries < 90000 && i < many; tries++) {
    if (tries % 150 === 149) yield;
    const z = q() * 2 - 1,
      a = q() * TAU,
      k = Math.sqrt(1 - z * z);
    p.set(Math.cos(a) * k, Math.sin(a) * k, z);
    const h = globe.height(p),
      high = h - GLOBE.sea;
    if (high < -11 || globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r * 1.6) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 16 || !free(p, 3)) continue;
    const steep = lie(globe, p, off, 0.016),
      rich = Math.sin(p.x * 13 + 1) + Math.sin(p.y * 15 - p.z * 9) + Math.sin(p.z * 12 + p.x * 8);
    let kind = q() < 0.72 ? 0 : 1,
      size: number,
      sea = 0;
    if (high < -2) {
      // stacks in the sea, a few to a place
      if (rich < 1.5 || steep > 0.7) continue;
      kind = 2;
      sea = 1;
      size = -high + 7 + 21 * q() ** 2;
    } else if (high < 7) {
      if (rich < 0.3) continue;
      sea = 1;
      size = 1.6 + 5.5 * q() ** 3;
    } else if (steep > 0.55) {
      if (steep > 1.05 || q() < 0.35) continue;
      size = 2.5 + 7 * q() ** 2;
    } else {
      // tors where the hills are bare, and here and there a stone in the grass
      const tor = high > 46 && rich > 1.1 && wooded(p) < 0.2;
      if (!tor && (rich < 0.2 || q() < 0.72)) continue;
      if (tor) kind = q() < 0.45 ? 2 : q() < 0.7 ? 1 : 0;
      size = tor ? 6 + 15 * q() ** 1.6 : 1.4 + 3.6 * q() ** 2;
    }
    const at = footing(globe, p).addScaledVector(p, -size * (0.06 + 0.22 * Math.min(1, steep))),
      turn = upright(p, q() * TAU, off, kind === 2 ? 0.1 : 0.75);
    spots[kind].push({ at, turn, size, a: sea, b: q(), sore: blight.at(p) });
    if (size > 5) chart.mark(high < 1 ? 0 : 1, p, size * 0.85 + 4, high < 1 ? 0.5 : 0.7);
    if (size > 5) chart.mark(2, p, size * 0.8, 0.6);
    const wide = [0.62, 0.55, 0.24][kind],
      top = at.length() + size - GLOBE.R - Math.max(h, GLOBE.sea);
    if (top > 10) for (let y = wide * 0.7; y < 0.95; y += wide * 1.1) lumps.push({ at: V(0, y * size, 0).applyQuaternion(turn).add(at), r: size * wide * lerp(1, kind === 2 ? 0.45 : 0.85, smooth(0.2, 1, y)) });
    i++;
  }
  const all: Scatter[] = [];
  for (const [i, l] of spots.entries()) {
    const g: THREE.BufferGeometry[] = [];
    for (const fine of [2, 1, 0]) {
      g.push(shape(i, fine));
      yield;
    }
    all.push(new Scatter(root, l, g, TOUCH_DEVICE ? [90, 300, 1300] : [140, 460, 1600], light, ROCK, GLOBE.R));
    yield;
  }
  return all;
}
