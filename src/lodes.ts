/* SKYHENGE GUARDIANS / lodes.ts
   What is in the caves of the awake world: sprays of crystal that grow out of the walls and light up as a ship goes by, blue near the ground, violet further down and gold
   round its heart, and stone that dripped down from the roofs and up from the floors. */
import * as THREE from 'three';
import { TAU, lerp, seeded } from './config';
import { GLOBE } from './globe';
import { GL_FADED, GL_SPOT, Scatter, upright } from './scatter';
import { GL_LAY, GL_LIGHT } from './soil';
import { TOUCH_DEVICE } from './touch';
import type { Globe } from './globe';
import type { Making } from './making';
import type { Spot } from './scatter';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0);

/** Six-sided crystals that spread from one root, the longest 1. `own`: how far up its own crystal a corner is, a number for that crystal, and how far to the edge of a face. */
function spray(kind: number, fine: number) {
  const q = seeded(500 + kind * 11),
    pos: number[] = [],
    nor: number[] = [],
    own: number[] = [],
    n = [3, 6, 11][fine],
    a = V(),
    b = V(),
    face = (p: readonly THREE.Vector3[], o: readonly (readonly [number, number])[], id: number) => {
      const f = a.subVectors(p[1], p[0]).cross(b.subVectors(p[2], p[0])).normalize();
      p.forEach((v, i) => {
        pos.push(v.x, v.y, v.z);
        nor.push(f.x, f.y, f.z);
        own.push(o[i][0], id, o[i][1]);
      });
    };
  for (let i = 0; i < n; i++) {
    const t = i / 11,
      turn = i * 2.39996 + q() * 0.7,
      lean = i ? 0.25 + 0.75 * Math.sqrt(t) + 0.2 * q() : 0.08,
      way = V(Math.sin(lean) * Math.cos(turn), Math.cos(lean), Math.sin(lean) * Math.sin(turn)),
      long = (i ? lerp(0.82, 0.24, t) * (0.8 + 0.35 * q()) : 1) * (kind && i === 1 ? 1.15 : 1),
      r = (i ? lerp(0.155, 0.07, t) : 0.18) * (kind ? 0.8 : 1) * [1.25, 1.1, 1][fine],
      x = V().crossVectors(way, Math.abs(way.y) < 0.9 ? UP : V(1)).normalize(),
      y = V().crossVectors(way, x),
      root = V(way.x, 0, way.z).multiplyScalar(0.12).addScaledVector(way, -0.14),
      // no crystal has six sides alike, and none ends in the middle
      wide = Array.from({ length: 6 }, () => 0.8 + 0.4 * q()),
      sharp = r * (0.9 + 0.8 * q()),
      ring = (k: number, h: number, s: number, cut = 0) => {
        const g = ((k % 6) / 6) * TAU;
        return root.clone().addScaledVector(way, h + cut * Math.cos(g + turn)).addScaledVector(x, Math.cos(g) * r * wide[k % 6] * s).addScaledVector(y, Math.sin(g) * r * wide[k % 6] * s);
      },
      tip = root.clone().addScaledVector(way, long).addScaledVector(x, r * 0.35 * (q() - 0.5)).addScaledVector(y, r * 0.35 * (q() - 0.5)),
      top = 1 - sharp / long,
      id = q();
    for (let k = 0; k < 6; k++) {
      const [p0, p1, p2, p3] = [ring(k, 0, 0.9), ring(k + 1, 0, 0.9), ring(k, long - sharp, 1, r * 0.35), ring(k + 1, long - sharp, 1, r * 0.35)];
      face([p0, p1, p2], [[0, 0], [0, 1], [top, 0]], id);
      face([p1, p3, p2], [[0, 1], [top, 1], [top, 0]], id);
      face([p2, p3, tip], [[top, 0], [top, 1], [1, 0.5]], id);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('own', new THREE.Float32BufferAttribute(own, 3));
  return g;
}
/** Dripstone, 1 long from its root to its point: rings of it, each where the drip stood still for a while. */
function drip(kind: number, fine: number) {
  const q = seeded(560 + kind * 7),
    all: THREE.BufferGeometry[] = [],
    one = (x: number, z: number, h: number, r: number) => {
      const rows = [3, 6, 12][fine],
        pts = Array.from({ length: rows + 1 }, (_, i) => {
          const t = i / rows;
          return new THREE.Vector2(Math.max(0.002, r * ((1 - t) ** 1.7 * 0.95 + 0.55 * (1 - t) ** 9 + 0.05 * (1 - t) + 0.10 * Math.sin(t * 26 + kind * 2 + x * 9) * (1 - t) * (fine ? 1 : 0))), t * h - 0.06);
        });
      all.push(new THREE.LatheGeometry(pts, [5, 7, 10][fine]).rotateY(q() * TAU).translate(x, 0, z).toNonIndexed());
    };
  one(0, 0, 1, 0.3);
  one(0.36, 0.12, 0.6, 0.23);
  if (fine) one(-0.22, 0.34, 0.72, 0.21);
  if (fine) one(-0.32, -0.24, 0.42, 0.2);
  if (fine > 1) one(0.16, -0.44, 0.27, 0.15);
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal'] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(all.flatMap(o => [...o.attributes[k].array]), 3));
  return g;
}
const CRYSTAL: Omit<THREE.ShaderMaterialParameters, 'uniforms'> = {
  vertexShader: `attribute vec3 own; varying vec3 vP, vN, vW, vL; varying vec2 vK; ${GL_SPOT} void main(){ spot(); vP = sAt + spun(position * sSize, sTurn); vN = spun(normal, sTurn); vL = own; vK = sOwn.xy; vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vW, vL; varying vec2 vK; uniform sampler2D uFolds; ${GL_FADED} ${GL_LIGHT}
    void main(){
      faded(); vec3 n = normalize(vN), d = vW - cameraPosition; float far = length(d); d /= far; if (dot(n, d) > 0.) n = -n;
      float r = length(vP), deep = smoothstep(${GLOBE.R.toFixed(1)}, ${GLOBE.hollow.toFixed(1)}, r), by = smoothstep(140., 20., length(vW - uWaker)), wake = max(by * by, sung(vW)), h = vL.x, near = smoothstep(260., 60., far);
      vec3 cold = mix(vec3(.05, .42, .95), vec3(.10, .80, .85), vL.y), odd = mix(vec3(.50, .12, .95), vec3(.92, .22, .80), vL.y), hue = mix(mix(cold, odd, step(.62, vK.y)), mix(vec3(1.25, .58, .12), vec3(1.2, .80, .34), vL.y), smoothstep(.45, .9, deep + (vK.y - .5) * .3));
      // what is seen in it lies behind its face: clouds and cracks, that shift as you pass, and more light the deeper that goes
      vec3 in1 = refract(d, n, .7), q = vP + in1 * 1.6, q2 = vP + in1 * 4.; float cloud = texture2D(uFolds, q.xy * .10 + q.z * .07).g, vein = smoothstep(.06, .0, abs(texture2D(uFolds, q2.zy * .045 + q2.x * .06).b - .5)) * near, band = .5 + .5 * sin(h * 34. + vL.y * 20.);
      float face = abs(dot(n, d)), rim = pow(1. - face, 3.), edge = smoothstep(.10, .0, min(vL.z, 1. - vL.z)) * near, foot = smoothstep(.0, .35, h);
      vec3 to = -normalize(vP), l1 = normalize(vec3(.4, .8, .3)); vec3 e = reflect(d, n); float gleam = pow(max(dot(e, to), 0.), 24.) * mix(.35, 1.4, deep) + pow(max(dot(e, l1), 0.), 40.) * .6 + pow(max(dot(e, normalize(uWaker - vW)), 0.), 30.) * by;
      float side = .5 + .5 * dot(n, l1); vec3 c = hue * (.03 + .16 * cloud * foot + .34 * side * side * side) + hue * lamp(vP, n, 40.) * .6;
      c += (hue * (.30 + .55 * wake) + mix(hue, vec3(1.), .5) * .55 * h * h * h * h) * (h * h * .9 + cloud * .35) * foot + mix(hue, vec3(1.), .35) * (rim * .55 + edge * (.14 + .3 * wake) + vein * (.16 + .5 * wake) * foot) + mix(hue, vec3(1.), .7) * gleam;
      c *= mix(.45, 1., foot) * (1. - .12 * band * (1. - h));
      gl_FragColor = vec4(c, 1.); }`,
};
const STONE: Omit<THREE.ShaderMaterialParameters, 'uniforms'> = {
  vertexShader: `varying vec3 vP, vN, vW; varying float vH; ${GL_SPOT} void main(){ spot(); vP = sAt + spun(position * sSize, sTurn); vN = spun(normal, sTurn); vH = position.y; vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vW; varying float vH; uniform sampler2D uRockG; ${GL_FADED} ${GL_LIGHT} ${GL_LAY}
    void main(){
      faded(); layX = dFdx(vP); layY = dFdy(vP); vec3 n = normalize(vN), b = sides(n), lean = vec3(0.), d = normalize(vW - cameraPosition); vec2 g = lay(uRockG, vP, b, 1. / 15., 1.1, lean).ba; float wave = max(smoothstep(140., 20., length(vW - uWaker)), sung(vW));
      vec3 c = mix(vec3(.13, .10, .27), vec3(.42, .30, .50), g.x) * (1. + (g.y - .5) * 1.4) * mix(.75, 1.25, vH), nb = leaned(n, lean); c = c * lamp(vP, nb, 40.) * 1.5;
      c += vec3(.16, .13, .42) * pow(1. - abs(dot(nb, d)), 2.5) * .8;
      // wet, and it catches whatever light goes by
      c += (vec3(.35, .55, 1.1) * pow(max(dot(reflect(d, nb), normalize(uWaker - vW)), 0.), 18.) * wave + vec3(.9, .6, .8) * pow(max(dot(reflect(d, nb), -normalize(vP)), 0.), 14.) * .35) + vec3(.10, .30, .65) * smoothstep(.75, 1., vH) * (.25 + 1.2 * wave);
      gl_FragColor = vec4(c, 1.); }`,
};
/** Sets them in the walls. `skin` is the ground itself, whose corners say how deep under it they are. */
export function* lodes(root: THREE.Object3D, globe: Globe, skin: THREE.BufferGeometry, light: Record<string, THREE.IUniform>): Making<Scatter[]> {
  const { position: pos, normal: nor, own } = skin.attributes,
    r = seeded(733),
    many = TOUCH_DEVICE ? 800 : 1200,
    glass: Spot[][] = [[], []],
    stone: Spot[][] = [[], []],
    n = V(),
    up = V(),
    p = V();
  for (let tries = 0; tries < 70000 && glass[0].length + glass[1].length < many; tries++) {
    if (tries % 1500 === 1499) yield;
    const j = (r() * pos.count) | 0;
    if (own.getX(j) < 14) continue;
    p.fromBufferAttribute(pos, j);
    n.fromBufferAttribute(nor, j);
    up.copy(p).normalize();
    const rich = Math.sin(p.x * 0.021) + Math.sin(p.y * 0.024 + 1) + Math.sin(p.z * 0.019 + 2),
      core = p.length() < 270,
      plumb = n.dot(up);
    if (rich < 0.6) {
      // roofs and floors that nothing shines on have dripstone, which hangs and stands straight whatever the rock does
      if (core || Math.abs(plumb) < 0.6 || rich > 0.4 || stone[0].length + stone[1].length > many * 0.6) continue;
      const size = (plumb < 0 ? 7 : 5) + 6 * r() ** 2;
      stone[r() < 0.5 ? 0 : 1].push({ at: p.clone().addScaledVector(n, -0.8), turn: upright(plumb < 0 ? up.clone().negate() : up, r() * TAU), size, a: 0, b: r(), sore: -1 });
      continue;
    }
    // a whole bed of it: the largest in the middle, and smaller ones round that
    const big = (core ? 15 : 8) + (core ? 30 : 12) * r() ** 2,
      more = 2 + ((r() * 5) | 0);
    for (let i = 0; i < more; i++) {
      const size = i ? big * (0.25 + 0.4 * r()) : big;
      if (i) {
        p.fromBufferAttribute(pos, j).add(up.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(big * (0.35 + 0.75 * r())));
        for (let k = 0; k < 3; k++) p.addScaledVector(globe.out(p, n), -globe.depth(p));
        globe.out(p, n);
      }
      n.add(up.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.6)).normalize();
      glass[r() < 0.5 ? 0 : 1].push({ at: p.clone().addScaledVector(n, -size * 0.03 - 0.6), turn: upright(n, r() * TAU), size, a: 0, b: r(), sore: -1 });
    }
  }
  const steps = TOUCH_DEVICE ? [90, 260, 900] : [140, 380, 1200],
    all: Scatter[] = [];
  for (const k of [0, 1]) {
    all.push(new Scatter(root, glass[k], [2, 1, 0].map(f => spray(k, f)), steps, light, CRYSTAL, 0));
    yield;
    all.push(new Scatter(root, stone[k], [2, 1, 0].map(f => drip(k, f)), steps, light, STONE, 0));
    yield;
  }
  return all;
}
