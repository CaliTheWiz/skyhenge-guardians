/* SKYHENGE GUARDIANS / grove.ts
   The trees of the awake world, as tall as towers: broad ones that hold their leaves out in flat clouds, round ones, narrow ones that let their boughs hang for the snow, and
   willows whose hanging strands carry lights. Under them stand thickets and ferns. All are made of sprays of leaves set round dark cores, like those at home (leaves.ts), each three times over, with fewer
   sprays the further off it is seen from. */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import { Leaves, leafSheet } from './leaves';
import { GLOBE } from './globe';
import { GL_EDDIES } from './eddies';
import { GL_SPOT, Scatter, footing, upright } from './scatter';
import { GL_LIGHT, lie } from './soil';
import { TOUCH_DEVICE } from './touch';
import type { Blight } from './blight';
import type { Globe } from './globe';
import type { Making } from './making';
import type { Spot } from './scatter';
import type { Chart } from './soil';
import type { V3 } from './orbs';
import type { Random } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  UP = V(0, 1, 0),
  /** How high the shapes are while they are made. They come out 1 high. */
  TALL = 20,
  WOOD = new THREE.Color(1, 1, 1),
  grey = (k: number) => new THREE.Color(k, k, k),
  /** What shines by itself is told from the rest by being greener than it is red. */
  LIGHT = new THREE.Color(0.2, 1, 0.2);

/** A limb through some points, thinner toward its end. */
function limb(l: Leaves, pts: readonly THREE.Vector3[], r0: number, r1: number, sides: number) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i],
      b = pts[i + 1],
      d = V().subVectors(b, a),
      long = d.length(),
      r = (k: number) => lerp(r0, r1, k / (pts.length - 1));
    l.core(new THREE.CylinderGeometry(r(i + 1), r(i), long * 1.04, sides, 1, true), new THREE.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(long)), V(1, 1, 1)), WOOD);
  }
}
/** A flat cloud of leaves: sprays that stand round its rim, more that lie over it and lean every way, and a few that hang below. */
function pad(l: Leaves, at: THREE.Vector3, r: number, thick: number, n: number, light: number, q: Random) {
  l.core(new THREE.IcosahedronGeometry(1, 1), new THREE.Matrix4().makeScale(r * 0.7, thick * 0.5, r * 0.7).setPosition(at.x, at.y, at.z), grey(0.4));
  for (let i = 0; i < n; i++) {
    const part = i % 5, // two round the rim, two on top, one underneath
      a = i * 2.39996 + q() * 0.6,
      c = Math.cos(a),
      s = Math.sin(a),
      low = part === 4,
      rim = part < 2,
      out = r * (rim ? 0.62 : low ? 0.35 : 0.5 * Math.sqrt(q())),
      foot = V(at.x + c * out, at.y + thick * (rim ? -0.75 : low ? 0 : 0.2), at.z + s * out),
      up = rim ? V(c * r * 0.36, thick * (1.5 + 0.5 * q()), s * r * 0.36) : low ? V(c * r * 0.6, -thick * 0.75, s * r * 0.6) : V(c * r * 0.5, thick * (0.75 + 0.5 * q()), s * r * 0.5),
      side = V(-s, (q() - 0.5) * 0.7, c).multiplyScalar(r * (rim ? 0.46 : 0.42) * (0.85 + 0.3 * q()));
    l.card('bush', foot, up, side, V(c * (rim ? 1 : 0.5), low ? -0.5 : rim ? 0.55 : 1, s * (rim ? 1 : 0.5)).normalize(), grey(light * (low ? 0.6 : rim ? 0.88 : 1.05) * (0.86 + q() * 0.28)), low ? 0.8 : 0.62);
  }
}
/** Which shapes there are. `fine`: 2 for one that is flown past, 1 for one across a valley, 0 for one on the horizon. */
const SHAPES: readonly ((l: Leaves, q: Random, fine: number) => void)[] = [
  // broad: a trunk that leans and forks, with a flat cloud on every fork
  (l, q, fine) => {
    const lean = q() * TAU,
      fork = V(Math.cos(lean) * 1.3, 8.5, Math.sin(lean) * 1.3),
      sides = fine > 1 ? 7 : 4;
    if (fine > 1) limb(l, [V(0, -1.5, 0), V(0, 0.6, 0)], 1.35, 0.8, 7);
    limb(l, fine > 1 ? [V(0, 0, 0), V(-0.3 * Math.cos(lean), 4, -0.3 * Math.sin(lean)), fork] : [V(0, -1.5, 0), fork], 0.85, 0.55, sides);
    const n = [3, 4, 6][fine];
    for (let i = 0; i < n; i++) {
      const a = lean + i * 2.39996 + q() * 0.6,
        top = i === n - 1,
        out = top ? 1.2 : 4.4 + 2.2 * q(),
        at = V(fork.x + Math.cos(a) * out, top ? 18.4 : 11.4 + (i / n) * 5.6 + q(), fork.z + Math.sin(a) * out);
      if (fine) limb(l, fine > 1 ? [fork, fork.clone().lerp(at, 0.55).add(V(0, -0.7, 0)), at] : [fork, at], 0.42, 0.12, fine > 1 ? 5 : 3);
      pad(l, at, (top ? 5 : 4.3 + 1.3 * q()) * (fine ? 1 : 1.2), 2.1, [5, 10, 25][fine], 0.8 + 0.25 * (at.y / TALL), q);
    }
  },
  // round: heaps of leaves on a bent trunk
  (l, q, fine) => {
    const lx = (q() - 0.5) * 4,
      lz = (q() - 0.5) * 4,
      trunk = new THREE.QuadraticBezierCurve3(V(0, -1.5, 0), V(lx * -0.3, 7, lz * -0.3), V(lx, 14, lz)).getPoints([1, 2, 6][fine]);
    if (fine > 1) limb(l, [V(0, -1.4, 0), V(0, 0.7, 0)], 1.5, 0.85, 7);
    limb(l, trunk, 0.86, 0.3, fine > 1 ? 7 : 4);
    const n = [3, 5, 9][fine];
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + q() * 0.5,
        top = i === n - 1,
        t = i / (n - 1),
        out = top ? 0 : 4.2 * (1 - t * 0.4) + q(),
        at = V(lx * (0.5 + t * 0.5) + Math.cos(a) * out, top ? 16.4 : 8.6 + t * 6.2 + q(), lz * (0.5 + t * 0.5) + Math.sin(a) * out);
      if (fine > 1 && !top) limb(l, [V(lx * 0.3, 6 + t * 4, lz * 0.3), at], 0.34, 0.1, 5);
      l.bush(at.x, at.y - 0.9, at.z, (top ? 3.4 : 2.7 + 0.8 * q()) * [1.35, 1.15, 1][fine], grey(0.72 + 0.3 * t).getHex(THREE.LinearSRGBColorSpace), q, [5, 8, 17][fine]);
    }
  },
  // narrow: tier over tier of boughs that hang at the ends
  (l, q, fine) => {
    limb(l, [V(0, -1.5, 0), V(0, fine ? 18.5 : 8, 0)], 0.62, fine ? 0.1 : 0.4, fine > 1 ? 6 : 4);
    const tiers = [3, 6, 10][fine];
    l.core(new THREE.ConeGeometry(2.1, 15.5, 6), new THREE.Matrix4().makeTranslation(0, 10.6, 0), grey(0.26));
    for (let i = 0; i < tiers; i++) {
      const t = i / tiers,
        r = lerp(5.4, 1.1, t ** 0.85),
        y = lerp(4.2, 17.6, t),
        n = [5, 5, 8][fine];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + i * 1.1 + q() * 0.4,
          c = Math.cos(a),
          s = Math.sin(a),
          long = r * (0.9 + 0.25 * q());
        l.card('cypress', V(c * r * 0.08, y + r * 0.16, s * r * 0.08), V(c * long, -long * (0.30 + 0.16 * q()), s * long), V(-s, (q() - 0.5) * 0.35, c).multiplyScalar(r * [0.72, 0.62, 0.42][fine]), V(c * 0.8, 0.75, s * 0.8).normalize(), grey(lerp(0.72, 1.08, t) * (0.86 + 0.28 * q())), 0.55);
      }
    }
    for (let k = 0; k < (fine ? 3 : 2); k++) l.card('cypress', V(0, 16.4, 0), V(0, 3.7, 0), V(Math.cos(k * 1.05), 0, Math.sin(k * 1.05)).multiplyScalar(0.9), V(Math.sin(k), 0.6, Math.cos(k)).normalize(), grey(1.05), 0.7);
  },
  // willow: a dome with strands that hang from it, and lights in them
  (l, q, fine) => {
    const lean = q() * TAU,
      head = V(Math.cos(lean) * 0.8, 13.6, Math.sin(lean) * 0.8);
    if (fine > 1) limb(l, [V(0, -1.5, 0), V(0, 0.8, 0)], 1.7, 0.95, 8);
    limb(l, fine > 1 ? [V(0, 0, 0), V(-0.6 * Math.cos(lean), 5, -0.6 * Math.sin(lean)), head] : [V(0, -1.5, 0), head], 0.95, 0.5, fine > 1 ? 7 : 4);
    pad(l, V(head.x, 16.2, head.z), 5.4, 3.2, [6, 10, 20][fine], 1, q);
    const n = [6, 12, 30][fine];
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + q() * 0.3,
        c = Math.cos(a),
        s = Math.sin(a),
        out = lerp(3.1, 6.6, ((i * 7) % n) / n),
        y = 17.4 - out * out * 0.075,
        long = (6.5 + 5.5 * q()) * (0.75 + out * 0.045),
        at = V(head.x + c * out, y, head.z + s * out);
      if (fine > 1 && i % 5 === 0) limb(l, [head, V(head.x + c * out * 0.5, y + 0.4, head.z + s * out * 0.5), at], 0.3, 0.07, 4);
      l.card('fringe', at, V(c * long * 0.10, -long, s * long * 0.10), V(-s, 0, c).multiplyScalar([2.7, 1.9, 1.35][fine]), V(c, 0.35, s).normalize(), grey(0.95 * (0.85 + 0.3 * q())), 0.95);
      if (fine && i % 2) for (let k = 0; k < (fine > 1 ? 3 : 1); k++) l.core(new THREE.OctahedronGeometry(fine > 1 ? 0.2 : 0.3, 0), new THREE.Matrix4().makeTranslation(at.x + c * 0.3 + (q() - 0.5) * 1.6, y - long * (0.35 + 0.5 * q()), at.z + s * 0.3 + (q() - 0.5) * 1.6), LIGHT);
    }
  },
  // a thicket, as wide as it is high, with berries that shine
  (l, q, fine) => {
    const n = [2, 3, 5][fine];
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + q(),
        out = i ? 7.5 : 0,
        r = (i ? 5.4 : 8) * (0.9 + 0.3 * q());
      l.bush(Math.cos(a) * out, r * (i ? 0.45 : 0.75), Math.sin(a) * out, r, grey(0.8 + 0.12 * q()).getHex(THREE.LinearSRGBColorSpace), q, [5, 9, 14][fine]);
      if (fine) for (let k = 0; k < fine * 3; k++) {
        const b = q() * TAU,
          y = 0.2 + 0.6 * q(),
          m = Math.sqrt(1 - y * y) * r * 1.02;
        l.core(new THREE.OctahedronGeometry(0.55, 0), new THREE.Matrix4().makeTranslation(Math.cos(a) * out + Math.cos(b) * m, r * (i ? 0.45 : 0.75) + r * (0.3 + y * 0.9), Math.sin(a) * out + Math.sin(b) * m), LIGHT);
      }
    }
  },
  // a fern: fronds that rise from one spot, arch over and hang down at their ends
  (l, q, fine) => {
    const n = [6, 9, 15][fine],
      parts = [1, 2, 3][fine];
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996 + q() * 0.4,
        c = Math.cos(a),
        s = Math.sin(a),
        inner = i / n,
        rise = lerp(0.75, 1.3, inner) + 0.15 * q(),
        long = lerp(19, 15, inner) * (0.85 + 0.3 * q());
      let at = V(c * 0.4, -0.6, s * 0.4);
      for (let k = 0; k < parts; k++) {
        const b = rise - (k / Math.max(1, parts - 1)) * (parts > 1 ? 1.35 : 0) - (parts > 1 ? 0 : 0.35),
          up = V(c * Math.cos(b), Math.sin(b), s * Math.cos(b)).multiplyScalar(long / parts);
        l.card(k === parts - 1 ? 'cypress' : 'bush', at, up.clone().multiplyScalar(1.12), V(-s, 0, c).multiplyScalar([2.6, 2.5, 2.1][fine] * (k === parts - 1 ? 0.95 : 0.8 + 0.25 * k)), V(c * -Math.sin(b), Math.cos(b) + 0.3, s * -Math.sin(b)).normalize(), grey(lerp(0.62, 1.1, (k + 1) / parts) * (0.88 + 0.24 * q())), 0.75);
        at = at.clone().add(up);
      }
    }
  },
];
/** One kind of tree, from the finest to the plainest. */
function* tree(kind: number): Making<THREE.BufferGeometry[]> {
  const all: THREE.BufferGeometry[] = [];
  for (const fine of [2, 1, 0]) {
    const l = new Leaves();
    SHAPES[kind](l, seeded(300 + kind * 7), fine);
    const g = l.build().scale(1 / TALL, 1 / TALL, 1 / TALL),
      n = g.attributes.normal,
      p = _a;
    // the light goes round the tree as a whole as well as round each heap
    for (let i = 0; i < n.count; i++) {
      p.fromBufferAttribute(g.attributes.position, i).setY(p.y - 0.55);
      _b.fromBufferAttribute(n, i);
      if (g.attributes.uv.getY(i) > 0.06) _b.addScaledVector(p.normalize(), 0.45).normalize();
      n.setXYZ(i, _b.x, _b.y, _b.z);
    }
    // Each spray of leaves has a middle, to draw in to where the ship comes through, and a moment of its own to come or go when the tree turns into its next shape.
    // All that is solid does that halfway
    const r = seeded(77 + kind * 3 + fine),
      at = g.attributes.position,
      mid = new Float32Array(n.count * 4),
      box = new THREE.Box3();
    l.starts.forEach((from, k) => {
      const to = l.starts[k + 1] ?? n.count,
        when = g.attributes.uv.getY(from + 2) > 0.06 ? 0.04 + 0.92 * r() : 0.5;
      box.makeEmpty();
      for (let i = from; i < to; i++) box.expandByPoint(p.fromBufferAttribute(at, i));
      box.getCenter(p);
      const tall = box.max.y - box.min.y > 2 * (box.max.x - box.min.x); // (what is long and thin draws in to its axis)
      for (let i = from; i < to; i++) mid.set([p.x, tall ? at.getY(i) : p.y, p.z, when], i * 4);
    });
    g.setAttribute('aMid', new THREE.BufferAttribute(mid, 4));
    all.push(g);
    yield;
  }
  return all;
}
const _a = V(),
  _b = V();
/** What all of them are drawn with. `a` of a spot is its colour, and `b` a number of its own. */
const WOODS: Omit<THREE.ShaderMaterialParameters, 'uniforms'> = {
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec3 color; attribute vec4 aMid; varying vec3 vP, vN, vW, vO, vL; varying vec2 vUv; varying vec3 vK; uniform vec3 uWaker; uniform float uTime; ${GL_SPOT} ${GL_EDDIES}
    void main(){
      spot(); if (sFade.x <= aMid.w || sFade.y > aMid.w) { gl_Position = vec4(2., 2., 2., 1.); return; } // (specks on the picture, as in scatter.ts, would crawl over the leaves)
      vec3 p = position; float dead = sBlight.x, bark = step(uv.y, .06) * step(.9, color.r), light = step(color.r + .3, color.g);
      // one that you fly through never hides the ship: the sprays between it and the lens draw in, each as a whole, and the dark inside of a tree before them
      vec3 seen = (modelMatrix * vec4(sAt + spun(aMid.xyz * sSize, sTurn), 1.)).xyz - cameraPosition, ship = uWaker - cameraPosition; ship *= min(1., 60. / max(length(ship), .01));
      p = mix(aMid.xyz, p, max(bark, smoothstep(0., 11., (uv.y < .06 ? -11. : 0.) + length(seen - ship * clamp(dot(seen, ship) / max(dot(ship, ship), .01), 0., 1.)) - .1 * sSize)));
      p.xz *= 1. + sBlight.y * .2; p.xz *= mix(1., mix(1., .25, dead), 1. - bark); p.y *= 1. - .12 * dead; p.x += .22 * dead * p.y * p.y; // where nothing lives it stands bare and bent
      // It gives in the wind, and bends before the air a ship drives. How fast leaves flutter must never change with how near the ship is: that is counted from when the game
      // began, so the smallest change of it would throw them about. Only how far they go may
      float stir, loose = (1. - bark) * p.y; vec3 bent = gusted(sAt + spun(p * sSize, sTurn), stir) * (1. - dead * .7);
      p.xz += vec2(sin(uTime * .9 + sAt.x * .02 + p.y * 2.), cos(uTime * .7 + sAt.z * .02)) * .012 * p.y * p.y + loose * (.0028 * vec2(sin(uTime * 2.3 + sOwn.y * 30. + p.x * 9.), cos(uTime * 2. + p.z * 9.)) + .011 * stir * vec2(sin(uTime * 10. + sOwn.y * 30. + p.x * 8.), cos(uTime * 9. + p.z * 8.)));
      vP = sAt + spun(p * sSize, sTurn) + (bent - normalize(sAt) * dot(bent, bent) * .3) * sSize * (.55 * p.y * p.y + .45 * loose) * mix(.50, .17, smoothstep(6., 14., sSize)); vN = spun(normal, sTurn); vO = normalize(sAt); vUv = uv; vL = vec3(color.r, bark, light); vK = vec3(sOwn.x, sOwn.y, dead);
      vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = dead > .8 && bark < .5 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    varying vec3 vP, vN, vW, vO, vL; varying vec2 vUv; varying vec3 vK; uniform sampler2D uLeaves, uRockG; ${GL_LIGHT}
    void main(){
      vec3 d = vW - cameraPosition; float far = length(d); d /= far;
      if (vL.y > .5 && vL.x > .9) { // a trunk has nothing to draw in to, so it goes in specks
        vec3 to = uWaker - cameraPosition; float along = dot(d, to), off = length(to - d * along), open = smoothstep(6., 11., far) * (along > 0. && along < 60. ? max(smoothstep(2.8, 5.4, off * min(1., far / along)), smoothstep(along, along + 3., far)) : 1.);
        if (open <= fract(52.9829189 * fract(dot(gl_FragCoord.xy + 7., vec2(.06711056, .00583715))))) discard;
      }
      vec4 leaf = texture2D(uLeaves, vUv, -.5); if (leaf.a < .4 || (vUv.y > .062 && vUv.y < .104)) discard; // (the foot of a card has no holes in it)
      vec3 n = normalize(vN), up = normalize(vO); float s = dot(up, uSun), dark = smoothstep(.25, -.15, s), wake = max(smoothstep(150., 30., length(vW - uWaker)), sung(vW)), k = leaf.r * 1.25 * vL.x;
      if (vUv.y < .06 && vL.x < .8 && vL.z < .5) k = vL.x * (.35 + 1.1 * texture2D(uLeaves, vec2(.262 + .226 * abs(fract(dot(vP, vec3(.071, .043, .062))) * 2. - 1.), .16 + .8 * abs(fract(dot(vP, vec3(.031, .052, -.047))) * 2. - 1.))).r) * (.75 + .75 * max(dot(n, up), 0.)); // the dark inside is leaves too
      vec3 c;
      if (vL.y > .5 && vL.x > .9) { // bark, pale and split into rings
        if (dot(n, d) > 0.) n = -n;
        float split = texture2D(uRockG, vec2(dot(vP, vec3(.05, .03, .04)), dot(vP, up) * .10)).b; c = mix(vec3(.22, .15, .14), vec3(.60, .47, .42), split) * mix(1., .35, vK.z);
      } else {
        // four kinds of leaf, and no two trees quite the same
        vec3 low = mix(vec3(.030, .215, .130), vec3(.115, .330, .085), vK.y), rose = mix(vec3(.62, .13, .27), vec3(.78, .29, .36), vK.y), gold = mix(vec3(.66, .27, .045), vec3(.72, .42, .09), vK.y), blue = mix(vec3(.05, .20, .27), vec3(.13, .29, .31), vK.y);
        c = (vK.x < .5 ? low : vK.x < 1.5 ? rose : vK.x < 2.5 ? gold : blue) * k * (1. + .5 * (k - .6));
      }
      vec3 o = c * lamp(vP, n, 0.);
      // the sun comes through what is thin, and there are lights under the leaves by night
      if (vL.y < .5) o += c * vec3(2.1, 1.6, .7) * (pow(max(dot(d, uSun), 0.), 3.) + .12) * smoothstep(-.1, .25, s) * vL.x;
      if (vL.z > .5) o = mix(vec3(.35, 1.9, 1.5), vec3(2.4, 1.3, .55), step(.5, vK.y)) * (.45 + 1.1 * dark + 1.2 * wake) * (.75 + .25 * sin(uTime * 1.7 + vP.x)) * (1. - vK.z);
      else if (vL.y < .5) o += c * mix(vec3(.2, 1.4, 1.2), vec3(1.6, .8, .5), step(.5, vK.y)) * (.25 * dark + .35 * wake) * k;
      gl_FragColor = vec4(aired(o, vW, 0.), 1.); }`,
};
/** One leaf of a tree that has these for its two numbers: the same four kinds as in there. */
export const leafHue = (a: number, b: number): V3 => {
  const [p, q] = ([[[0.03, 0.215, 0.13], [0.115, 0.33, 0.085]], [[0.62, 0.13, 0.27], [0.78, 0.29, 0.36]], [[0.66, 0.27, 0.045], [0.72, 0.42, 0.09]], [[0.05, 0.2, 0.27], [0.13, 0.29, 0.31]]] as const)[clamp(Math.round(a), 0, 3)];
  return [lerp(p[0], q[0], b), lerp(p[1], q[1], b), lerp(p[2], q[2], b)];
};
/** How wide the crown of each kind of tree is, from its stem out, for one 1 high. */
export const CROWN = [0.36, 0.3, 0.2, 0.36] as const;
/** How the leaves of a tree that stands so high over the water are coloured. */
const hue = (region: number, high: number, q: Random) => {
  const k = region + (q() - 0.5) * 0.5;
  return k < 0.55 ? (high > 34 && q() < 0.7 ? 3 : 0) : q() < clamp(0.5 + (k - 0.8) * 1.5, 0.2, 0.8) ? 1 : 2;
};
/** How thick the woods are somewhere, from below nothing to about 3. */
export const wooded = ({ x, y, z }: THREE.Vector3) => Math.sin(x * 6 + 4) + Math.sin(y * 7 - z * 4 + 1) + Math.sin(z * 8 + x * 5 + 2);
/** Plants them all, and tells the ground where they stand. */
export function* grove(root: THREE.Object3D, globe: Globe, blight: Blight, chart: Chart, light: Record<string, THREE.IUniform>, free: (n: THREE.Vector3, pad: number) => boolean): Making<Scatter[]> {
  const many = TOUCH_DEVICE ? 2300 : 3600,
    r = seeded(4401),
    p = V(),
    off = V(),
    sun = light.uSun.value as THREE.Vector3,
    spots: Spot[][] = SHAPES.map(() => []);
  for (let tries = 0, i = 0; tries < 60000 && i < many; tries++) {
    if (tries % 120 === 119) yield;
    const z = r() * 2 - 1,
      a = r() * TAU,
      k = Math.sqrt(1 - z * z);
    p.set(Math.cos(a) * k, Math.sin(a) * k, z);
    const thick = wooded(p),
      h = globe.height(p),
      high = h - GLOBE.sea;
    if (high < 5 || h > 70 || (thick < 0.45 && r() > 0.03)) continue;
    if (globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r * 1.9) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 14) continue;
    const steep = lie(globe, p, off, 0.013);
    if (steep > 0.62 || !free(p, 4.5)) continue;
    const region = smooth(-0.4, 0.9, Math.sin(p.x * 5 + 1) + Math.sin(p.z * 6 + 2) * 0.8 + (r() - 0.5) * 0.4),
      // willows by the water, narrow ones up the hills, and the rest in between, each in company of its own
      own = Math.sin(p.x * 9 + 2) + Math.sin(p.y * 11 - p.z * 7) + (r() - 0.5) * 1.4,
      kind = high < 17 && r() < 0.55 ? 3 : (h - 26) / 26 + (r() - 0.5) * 0.9 > 0.5 ? 2 : own > 0 ? 0 : 1,
      size = (15 + 25 * r() ** 1.5) * (0.78 + 0.32 * smooth(0.3, 1.6, thick)) * [1, 0.92, 1.12, 0.95][kind];
    // no two so close that they grow through one another
    if (spots.some(l => l.some(s => s.at.distanceToSquared(_b.copy(p).multiplyScalar(s.at.length())) < ((s.size + size) * 0.23) ** 2))) continue;
    spots[kind].push({ at: footing(globe, p).addScaledVector(p, -size * 0.05 * steep), turn: upright(p, r() * TAU, off, 0.08), size, a: kind === 2 ? hue(region * 0.3, h + 14, r) : hue(region, h, r), b: r(), sore: blight.at(p) });
    // its shade is right under it, and lies away from the sun
    chart.mark(2, p, size * 0.5, 0.75);
    const s = p.dot(sun);
    if (s > 0.05) chart.mark(2, _b.copy(p).addScaledVector(sun, (-size * 0.6 * Math.min(1.8, 1 / s)) / GLOBE.R).normalize(), size * 0.52, 0.75);
    i++;
  }
  // what grows lower, under them and where the woods end
  for (let tries = 0, i = 0; tries < 60000 && i < many * 1.3; tries++) {
    if (tries % 150 === 149) yield;
    const z = r() * 2 - 1,
      a = r() * TAU,
      k = Math.sqrt(1 - z * z);
    p.set(Math.cos(a) * k, Math.sin(a) * k, z);
    const thick = wooded(p),
      h = globe.height(p),
      high = h - GLOBE.sea;
    if (high < 6 || h > 76 || (thick < -0.3 && r() > 0.12)) continue;
    if (globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r * 1.5) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 6) continue;
    const steep = lie(globe, p, off, 0.013);
    if (steep > 0.8 || !free(p, 2.5)) continue;
    const region = smooth(-0.4, 0.9, Math.sin(p.x * 5 + 1) + Math.sin(p.z * 6 + 2) * 0.8 + (r() - 0.5) * 0.4),
      kind = Math.sin(p.y * 17 + p.x * 9) + Math.sin(p.z * 14 + 1) + (r() - 0.5) > 0.1 && h < 50 ? 5 : 4,
      size = (kind === 5 ? 3.4 : 2.4) + 4 * r() ** 2;
    spots[kind].push({ at: footing(globe, p).addScaledVector(p, -size * 0.25 * steep), turn: upright(p, r() * TAU, off, 0.8), size, a: hue(region * (r() < 0.6 ? 0.2 : 1), h, r), b: r(), sore: blight.at(p) });
    chart.mark(2, p, size * 1.6, 0.4);
    i++;
  }
  const own = { ...light, uLeaves: { value: leafSheet() } },
    all: Scatter[] = [];
  for (const [i, l] of spots.entries()) {
    const shapes = yield* tree(i);
    all.push(new Scatter(root, l, shapes, i > 3 ? (TOUCH_DEVICE ? [80, 190, 620] : [120, 300, 900]) : TOUCH_DEVICE ? [150, 430, 1400] : [210, 620, 1700], own, WOODS, GLOBE.R));
    yield;
  }
  return all;
}
