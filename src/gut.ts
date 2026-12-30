/* SKYHENGE GUARDIANS / gut.ts
   What the inside of the Void Whale is made of, wherever in it a ship is: tubes of flesh that anything can be measured against, how they are lit, and their skin.
   The hall is in belly.ts, the room with the heart in heart.ts, and the way out of the top of it in shaft.ts. */
import * as THREE from 'three';
import { TAU, clamp } from './config';
import { folds } from './stream';
import { TIME } from './textures';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where the heart is, how large that and the room round it are, and which way out of there is up. Far from every world, which nobody sees from in here. */
export const HEART = { at: V(0, 9020, 3740), R: 92 } as const,
  ROOM = 440,
  UP = V(0, 0.8, -0.6);
/** How much of the room is gone once it has shut round the ship. */
export const SHUTS = 0.6;
const v3 = (v: THREE.Vector3) => `vec3(${v.toArray().map(q => q.toFixed(4)).join(',')})`;

/** Everything in here goes by these. */
export const flows = () => ({
  uTime: TIME,
  /** Seconds, for the squeezes that run down the hall. */
  uBreath: { value: 0 },
  uShip: { value: V() },
  uGlow: { value: HEART.at.clone() },
  uBeat: { value: 0 },
  /** Beats there have been: what runs along the vessels goes by it. */
  uPulse: { value: 0 },
  /** 0 while the void holds the heart, 1 once it is free. */
  uFree: { value: 0 },
  uFolds: { value: folds() },
  /** How far the light of the heart reaches, and how far anything can be seen. */
  uReach: { value: 430 },
  uFar: { value: 380 },
  /** How far the room has shut, 0 to 1. */
  uClench: { value: 0 },
});
export type Flows = ReturnType<typeof flows>;

/** What everything in here is lit by: the ship, the glow of the heart from far down, and the stars that drift about. */
export const GL_LIGHT = /* glsl */ `
  uniform vec3 uShip, uGlow; uniform float uTime, uBeat, uFree, uReach, uFar; uniform sampler2D uFolds;
  vec3 lit(vec3 p, vec3 n, vec3 V, vec3 c, float gloss){
    vec3 a = uShip - p; float d = length(a); a /= d; vec3 b = uGlow - p; float e = length(b); b /= e;
    vec3 o = c * (vec3(.05, .04, .13) + vec3(2.6, 1.6, 1.1) * max(dot(n, a), 0.) / (1. + d * d / 1300.) + mix(vec3(1.1, .3, .9), vec3(3., 1.7, .6), uFree) * (.7 + .6 * uBeat) * (max(dot(n, b), 0.) * .8 + .2) * exp(-e / uReach));
    o += (vec3(1.3, .9, .8) * pow(max(dot(reflect(-V, n), a), 0.), 26.) / (1. + d * d / 2600.) + vec3(1., .5, .6) * pow(max(dot(reflect(-V, n), b), 0.), 18.) * exp(-e / uReach) * .6) * gloss;
    return o;
  }
  // it is lost in the dark after a while, and not quite dark either
  vec3 deep(vec3 c, vec3 p){ return mix(mix(vec3(.022, .009, .05), vec3(.1, .055, .05), uFree), c, exp(-distance(p, cameraPosition) / uFar)); }
`;
/** The room shuts from below and from all sides, and is drawn out to the way up like the neck of a bottle. */
export const GL_CLENCH = /* glsl */ `
  uniform float uClench;
  vec3 clench(vec3 w, float t){ vec3 d = w - ${v3(HEART.at)}; float l = max(length(d), 1e-3), k = uClench * ${SHUTS.toFixed(2)} * smoothstep(.985, .1, dot(d / l, ${v3(UP)})) * smoothstep(80., 260., l) * smoothstep(620., 470., l); return w - d * k * (1. + .05 * sin(l * .045 - t * 9.)); }
`;
/** The same for whatever is not drawn: how far off the heart the wall is that way. */
export const wall = (way: THREE.Vector3, shut: number) => ROOM * (1 - shut * SHUTS * (1 - clamp((way.dot(UP) - 0.1) / 0.885, 0, 1)));

/** A place on the middle line of a tube, with which way it goes on, and two ways across. */
export interface Spot {
  readonly p: THREE.Vector3;
  readonly t: THREE.Vector3;
  readonly x: THREE.Vector3;
  readonly y: THREE.Vector3;
}
/** Where something is in a tube: how far along, how far off the middle each way, and altogether. */
export interface In {
  i: number;
  s: number;
  x: number;
  y: number;
  r: number;
}
/** Corners of a skin, as they are added up: where they are, the middle of the tube there, and how far along and round it that is. */
export class Skin {
  readonly pos: number[] = [];
  readonly mid: number[] = [];
  readonly own: number[] = [];
  readonly idx: number[] = [];
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(this.mid, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(this.own, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}
/** A tube along a bent line, `wide` metres wide wherever it is asked. */
export class Gut {
  readonly long: number;
  readonly step: number;
  readonly spots: readonly Spot[];
  constructor(
    line: readonly THREE.Vector3[],
    readonly n: number,
    readonly wide: (s: number) => number,
  ) {
    const c = new THREE.CatmullRomCurve3([...line]);
    this.long = c.getLength();
    this.step = this.long / n;
    this.spots = Array.from({ length: n + 1 }, (_, i) => {
      const t = c.getTangentAt(i / n).normalize(),
        x = V().crossVectors(t, Math.abs(t.y) > 0.95 ? V(0, 0, -1) : V(0, 1, 0)).normalize();
      return { p: c.getPointAt(i / n), t, x, y: V().crossVectors(x, t).normalize() };
    });
  }
  /** The place in it that is so far along, and so far off the middle. */
  spot(s: number, x: number, y: number, to: THREE.Vector3) {
    const k = clamp(s / this.step, 0, this.n - 1e-3),
      i = Math.floor(k),
      f = k - i,
      a = this.spots[i],
      b = this.spots[i + 1];
    return to.lerpVectors(a.p, b.p, f).addScaledVector(a.x, x * (1 - f)).addScaledVector(b.x, x * f).addScaledVector(a.y, y * (1 - f)).addScaledVector(b.y, y * f);
  }
  at(s: number) {
    return this.spots[clamp(Math.round(s / this.step), 0, this.n)];
  }
  /** Where a point is in it, looked for from `from` on, a step at a time. */
  find(p: THREE.Vector3, from: number, to: In) {
    const { spots, n, step } = this;
    let i = clamp(Math.round(from / step), 0, n);
    while (i < n && p.distanceToSquared(spots[i + 1].p) < p.distanceToSquared(spots[i].p)) i++;
    while (i > 0 && p.distanceToSquared(spots[i - 1].p) < p.distanceToSquared(spots[i].p)) i--;
    const a = spots[i];
    _d.subVectors(p, a.p);
    to.i = i;
    to.s = i * step + _d.dot(a.t);
    to.x = _d.dot(a.x);
    to.y = _d.dot(a.y);
    to.r = Math.hypot(to.x, to.y);
    return to;
  }
  /** Its skin, `around` corners round, with `rough` more or less of its width at each place. */
  skin(around: number, rough: (s: number, a: number) => number, out = new Skin(), end = this.long) {
    const first = out.pos.length / 3,
      n = Math.ceil(end / this.step),
      p = V();
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= around; j++) {
        const s = i * this.step,
          a = (j / around) * TAU,
          R = rough(s, a);
        this.spot(s, Math.cos(a) * R, Math.sin(a) * R, p);
        out.pos.push(p.x, p.y, p.z);
        this.spot(s, 0, 0, p);
        out.mid.push(p.x, p.y, p.z);
        out.own.push(s, a);
        if (i === n || j === around) continue;
        const k = first + i * (around + 1) + j;
        out.idx.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    return out;
  }
}
const _d = V();

/** Flesh with starlight in its veins. `press` is a function `vec3 press(out float k)` that says where a corner is by now, and how hard it is squeezed there. `more` is done to its colour `o` at the end, with whatever of its own it needs declared in `head`. */
export const flesh = (own: Record<string, THREE.IUniform>, press: string, more = '', head = '') =>
  new THREE.ShaderMaterial({
    uniforms: own,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aMid; attribute vec2 aOwn; uniform float uTime; ${press} varying vec3 vW, vN; varying vec2 vO; varying float vK; void main(){ float k; vec3 p = press(k); vW = p; vN = normal; vO = aOwn; vK = k; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vO; varying float vK; ${GL_LIGHT} ${head}
      void main(){
        vec3 V = normalize(cameraPosition - vW), n = normalize(vN); n *= sign(dot(n, V) + 1e-4);
        vec2 u = vec2(vO.x, vO.y * 58.); vec4 a = texture2D(uFolds, u * vec2(.004, .009)), b = texture2D(uFolds, u * vec2(.021, .034)), c = texture2D(uFolds, u * .11);
        float h = a.g * .5 + b.g * .35 + c.b * .15, hh = h * 13. + c.a * 1.6;
        vec3 T = normalize(dFdx(vW)), B = cross(n, T); vec2 l = clamp(vec2(dFdx(hh), dFdy(hh)) / max(vec2(length(dFdx(vW)), length(dFdy(vW))), 1e-3), -.9, .9); vec3 m = normalize(n - (T * l.x + B * l.y) * .8);
        vec3 skin = mix(vec3(.07, .022, .1), vec3(.32, .08, .17), smoothstep(.3, .7, h)); skin = mix(skin, vec3(.05, .05, .2), smoothstep(.55, .75, a.b) * .7);
        vec3 o = lit(vW, m, V, skin, .8 + vK);
        // starlight runs in its veins, down toward the heart, and with every breath
        float vein = abs(a.b + b.b * .35 - .67), w = fwidth(vein) * 1.4, run = pow(.5 + .5 * sin(vO.x * .035 - uTime * 3. + a.g * 7.), 3.);
        vec3 star = mix(vec3(1.5, .5, 1.5), vec3(2.6, 1.6, .6), max(uFree, .35 + .65 * run));
        o += star * (smoothstep(.012 + w, .003, vein) * (.12 + .7 * run) + exp(-vein * 26.) * .07 * run) * (.4 + .6 * uBeat);
        ${more}
        gl_FragColor = vec4(deep(o, vW), 1.);
      }`,
  });

/** One pair of ribs, 1 to the wall: from the spine over the top down either side, thinner and thinner, and open below. */
export function rib(stout: number) {
  const pos: number[] = [],
    idx: number[] = [],
    along = 44,
    round = 10;
  for (const side of [-1, 1])
    for (let i = 0; i <= along; i++) {
      const u = i / along,
        a = Math.PI / 2 - side * u * 2.55,
        thick = (0.1 * (1 - u) ** 0.6 + 0.022) * stout,
        // knuckled at the spine, and it leans back as it comes down
        lean = 0.34 * stout * Math.sin(u * 2.6);
      for (let j = 0; j <= round; j++) {
        const b = (j / round) * TAU,
          R = 1.0 - thick * 0.55 + Math.cos(b) * thick * (1 + 0.5 * Math.exp(-u * 26));
        pos.push(Math.cos(a) * R, Math.sin(a) * R, Math.sin(b) * thick * 1.5 - lean);
        if (i === along || j === round) continue;
        const o = (side < 0 ? 0 : (along + 1) * (round + 1)) + i * (round + 1) + j;
        if (side < 0) idx.push(o, o + 1, o + round + 1, o + 1, o + round + 2, o + round + 1);
        else idx.push(o, o + round + 1, o + 1, o + 1, o + round + 1, o + round + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Bone, with gold bands, that the void has crept up. */
export const bone = (own: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    uniforms: own,
    vertexShader: `uniform float uTime; ${GL_CLENCH} varying vec3 vW, vN, vO; varying float vS; void main(){ vS = length(instanceMatrix[0].xyz) / 62.; vec4 w = instanceMatrix * vec4(position, 1.); w.xyz = clench(w.xyz, uTime); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vO = position; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vO; varying float vS; ${GL_LIGHT}
      void main(){
        vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float big = max(1., floor(vS + .5)), a = atan(vO.x, vO.y) * 26. * big, z = vO.z * big; vec4 q = texture2D(uFolds, vec2(a * .05, z * 2.2 + length(vO.xy) * 2.)), w = texture2D(uFolds, vec2(a * .16, z * 9.));
        vec3 c = mix(mix(vec3(.2, .14, .2), vec3(.44, .34, .32), smoothstep(2., 5., vS)), vec3(.74, .6, .46), smoothstep(.25, .65, q.g * .6 + w.b * .4)); float gold = smoothstep(.10, .07, abs(fract(a * .125) - .5)) * smoothstep(.02, .035, abs(fract(a * .125) - .5)); c = mix(c, vec3(.9, .52, .14), gold);
        vec3 o = lit(vW, normalize(n + (w.rgb - .5) * .5), V, c, .5 + gold) + c * vec3(.16, .1, .24) + vec3(2.4, 1.3, .4) * gold * (.12 + .3 * uBeat);
        // the void has crept up them too
        float grown = q.b * .55 + w.a * .3 + .15 * q.a + .16 * smoothstep(.9, .2, vO.y * .5 + .5) - .08; o = mix(o, vec3(.02, .01, .035) * (1. + w.g) + vec3(.9, .16, 1.1) * smoothstep(.035, .0, abs(grown - .55)) * .5, smoothstep(.54, .6, grown) * (1. - uFree) * .92);
        gl_FragColor = vec4(deep(o, vW), 1.);
      }`,
  });
