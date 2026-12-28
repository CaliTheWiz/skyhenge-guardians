/* SKYHENGE GUARDIANS / foxfire.ts
   Foxes made of light: the echoes that split off the Ninetail in a boost, the ones it throws, the bite each of them ends in,
   and the great one that its bomb calls down. The bones are in fox.ts. */
import * as THREE from 'three';
import { TAU, clamp, lerp, smooth } from './config';
import { TIME } from './textures';
import { SPLIT } from './salvo';
import type { Ribbons } from './salvo';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Laid over the picture, so that it shows against a bright sky as well as a dark one. */
const LAID = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

export interface Ghost extends THREE.ShaderMaterial {
  readonly uniforms: { uTime: { value: number }; uIn: { value: THREE.Color }; uRim: { value: THREE.Color }; uOff: { value: THREE.Vector3 }; uTear: { value: number }; uShow: { value: number }; uThin: { value: number }; uBody: { value: number } };
}
/** What a fox of light is made of: hardly there where you look straight at it, and bright round its edges. `uOff` moves it from
    where it is, as the eye sees it, and `uTear` slides it about in slices. */
export const ghost = (inside: readonly number[], rim: readonly number[]) =>
  new THREE.ShaderMaterial({
    ...LAID,
    uniforms: {
      uTime: TIME,
      uIn: { value: new THREE.Color(...(inside as [number, number, number])) },
      uRim: { value: new THREE.Color(...(rim as [number, number, number])) },
      uOff: { value: new THREE.Vector3() },
      uTear: { value: 0 },
      uShow: { value: 1 },
      uBody: { value: 0.06 }, // how much of it there is where you look straight at it
      uThin: { value: 1e6 }, // the bones from here on, its tails, are fainter: seen from behind they would hide the rest
    },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec3 uOff;
      uniform float uTear, uTime, uThin;
      varying vec3 vN, vV;
      varying float vCut, vFaint;
      float h1(float n){ return fract(sin(n * 91.7) * 4375.85); }
      void main(){
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vN = normalize(normalMatrix * objectNormal);
        vec4 m = modelViewMatrix * vec4(transformed, 1.);
        vFaint = 1.;
        #ifdef USE_SKINNING
          vFaint = skinIndex.x >= uThin ? .22 : 1.;
        #endif
        float band = floor(transformed.y * 1.7 + transformed.z * .5 + 40.), beat = floor(uTime * 11.);
        vCut = h1(band + beat * 7.);
        m.xyz += uOff * (1. + uTear * (vCut - .5) * 1.6);
        vV = normalize(-m.xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uIn, uRim;
      uniform float uShow, uTear, uBody;
      varying vec3 vN, vV;
      varying float vCut, vFaint;
      void main(){
        float f = 1. - abs(dot(normalize(vN), normalize(vV))), e = pow(f, 1.7);
        float a = (uBody + (.68 - uBody * .4) * e) * uShow * vFaint * (1. - uTear * .55 * step(.72, vCut));
        gl_FragColor = vec4((uIn * .55 + uRim * e * 1.5) * a, a * .6);
      }`,
  }) as Ghost;

/* ---------- the ones it throws ---------- */
type P3 = readonly [number, number, number];
/** A little running fox, nose along +z: only what shows at a gallop. `aLeg` is how far down a leg a corner is, and which leg.
    Its tails are ribbons, drawn by `brush`. */
export const KIT = () => {
  const at: number[] = [],
    leg: number[] = [],
    solid = (pts: readonly P3[], faces: readonly (readonly [number, number, number])[], which = 0) => {
      const m = new THREE.Vector3();
      for (const p of pts) m.add(new THREE.Vector3(...p).divideScalar(pts.length));
      for (const f of faces) {
        const [a, b, c] = f.map(i => new THREE.Vector3(...pts[i])),
          n = b.clone().sub(a).cross(c.clone().sub(a)),
          out = n.dot(a.clone().sub(m)) >= 0;
        for (const p of out ? [a, b, c] : [a, c, b]) at.push(p.x, p.y, p.z), leg.push(which ? clamp(-0.02 - p.y, 0, 1) : 0, which);
      }
    },
    /** A solid drawn through rings of four. */
    loft = (rings: readonly (readonly [z: number, y: number, w: number, h: number])[]) => {
      const pts = rings.flatMap(([z, y, w, h]): P3[] => [[0, y + h, z], [w, y, z], [0, y - h, z], [-w, y, z]]);
      rings.slice(1).forEach((_, i) => solid(pts.slice(i * 4, i * 4 + 8), [0, 1, 2, 3].flatMap(k => [[k, (k + 1) % 4, 4 + k], [(k + 1) % 4, 4 + ((k + 1) % 4), 4 + k]] as [number, number, number][])));
    };
  loft([[-0.95, 0.06, 0.03, 0.03], [-0.7, 0.05, 0.2, 0.24], [-0.1, 0.06, 0.15, 0.19], [0.5, 0.04, 0.22, 0.3], [0.85, 0.26, 0.13, 0.17]]);
  loft([[0.78, 0.36, 0.12, 0.14], [1.0, 0.4, 0.22, 0.18], [1.22, 0.34, 0.12, 0.1], [1.62, 0.27, 0.03, 0.03]]);
  for (const k of [-1, 1]) {
    solid([[k * 0.06, 0.52, 0.92], [k * 0.22, 0.46, 0.94], [k * 0.13, 0.5, 1.06], [k * 0.2, 0.86, 0.86]], [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]]);
    for (const [z, w] of [[-0.62, 0.13], [0.5, 0.1]]) solid([[k * 0.13, 0.1, z - w], [k * 0.13, 0.1, z + w], [k * 0.22, 0.05, z], [k * 0.13, -0.82, z + 0.03]], [[0, 1, 2], [0, 1, 3], [1, 2, 3], [2, 0, 3]], z > 0 ? 2 + k * 0.4 : -2 + k * 0.4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aLeg', new THREE.Float32BufferAttribute(leg, 2));
  g.computeVertexNormals();
  return g;
};
/** Deep colour inside and light at the edges, so that they show against a bright sky, and at a dead run. */
export const kitMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME },
    vertexShader: /* glsl */ `
      attribute vec2 aLeg;
      uniform float uTime;
      varying vec3 vN, vV, vTint;
      void main(){
        float ph = uTime * 27. + float(gl_InstanceID) * 2.3, fore = step(0., aLeg.y);
        vec3 p = position;
        // they gallop: hind legs and fore legs swing against one another, and the back folds and opens between
        float a = sin(ph + fore * 2.7 + fract(abs(aLeg.y)) * .9) * 1.05 * aLeg.x;
        p.z += sin(a) * .85 * aLeg.x;
        p.y += (1. - cos(a)) * .7 * aLeg.x;
        p.y += cos(ph) * .13 * (1. - p.z * p.z * .9);
        p.z *= 1. + .1 * sin(ph);
        vTint = vec3(1.);
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #endif
        vec4 m = modelViewMatrix * instanceMatrix * vec4(p, 1.);
        vN = normalMatrix * mat3(instanceMatrix) * normal;
        vV = -m.xyz;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vV, vTint;
      void main(){
        float f = 1. - abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(mix(vec3(.05, .02, .14), vTint, .1 + .95 * smoothstep(.4, .85, f)) + vec3(1.1) * smoothstep(.82, 1., f), 1.);
      }`,
  });

/** One of its tails as a brush of fire from `p` back along `-d`: thin at the root, full, and then a white tip. `turn` is which way
    it hangs off and `t` moves it. */
const _s = new THREE.Vector3(),
  _u = new THREE.Vector3();
export const brush = (r: Ribbons, p: THREE.Vector3, d: THREE.Vector3, long: number, wide: number, turn: number, t: number, tint: readonly number[], lit = 1) => {
  _s.set(d.z, 0, -d.x);
  if (_s.lengthSq() < 1e-4) _s.set(1, 0, 0);
  _s.normalize();
  _u.crossVectors(d, _s);
  const cx = Math.cos(turn),
    cy = Math.sin(turn),
    N = 9;
  r.start(1.7);
  for (let i = 0; i <= N; i++) {
    const f = i / N,
      out = (0.28 * f + 0.2 * f * Math.sin(t * 17 - f * 5 + turn * 2)) * long,
      side = 0.16 * f * Math.sin(t * 13 - f * 6 + turn) * long,
      x = cx * out - cy * side,
      y = cy * out + cx * side,
      k = -f * long,
      tip = smooth(0.62, 0.9, f),
      fat = Math.sin(Math.PI * Math.min(1, f * 0.8 + 0.1)) ** 1.3;
    r.to(p.x + d.x * k + _s.x * x + _u.x * y, p.y + d.y * k + _s.y * x + _u.y * y, p.z + d.z * k + _s.z * x + _u.z * y, wide * (0.25 + fat), lerp(tint[0], 1.25, tip), lerp(tint[1], 1.2, tip), lerp(tint[2], 1.35, tip), 0.15 + 0.55 * tip, lit * (1 - f * 0.35));
  }
  r.end();
};

/* ---------- the bite ---------- */
/** One row of teeth round a long muzzle, open at the back: a line of light with fangs down from it, the two long ones forward. */
const JAW = () => {
  const at: number[] = [],
    tint: number[] = [],
    tri = (a: P3, b: P3, c: P3, x: number, y: number, z: number) => {
      at.push(...a, ...b, ...c);
      tint.push(x, y, z);
    },
    on = (a: number, out: number, y: number): P3 => [Math.sin(a) * 0.62 * out, y, Math.cos(a) * 1.15 * out - 0.15],
    N = 11,
    span = 2.05,
    far0 = (i: number) => Math.abs(i - (N - 1) / 2);
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N - 0.5) * 2 * span,
      w = (span / N) * (far0(i) === 2 ? 0.8 : 0.6),
      far = far0(i),
      long = far === 1 || far === 2 ? (far === 2 ? 1.15 : 0.42) : far < 1 ? 0.36 : 0.66 - far * 0.06,
      l = on(a - w, 1.04, 0.06),
      r = on(a + w, 1.04, 0.06),
      inn = on(a, 0.8, 0.05),
      tip = on(a, 0.96, -long);
    tri(l, r, tip, 0.45, 0.45, 1);
    tri(r, inn, tip, 0.2, 0.2, 0.8);
    tri(inn, l, tip, 0.2, 0.2, 0.8);
    // the gum
    const l2 = on(a - span / N, 1.1, 0.12),
      r2 = on(a + span / N, 1.1, 0.12),
      l3 = on(a - span / N, 1.05, 0.02),
      r3 = on(a + span / N, 1.05, 0.02);
    tri(l3, r3, r2, 0.25, 0.25, 0);
    tri(l3, r2, l2, 0.25, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aLit', new THREE.Float32BufferAttribute(tint, 1));
  return g;
};
interface Bite {
  readonly p: THREE.Vector3;
  readonly q: THREE.Quaternion;
  r: number;
  t: number;
  /** Seconds from the first sight of it to the snap, and to the end. */
  shut: number;
  dur: number;
  tint: readonly number[];
}
/** Nine tails that close round a place like a bud, and burst open again. */
interface Bud {
  readonly p: THREE.Vector3;
  R: number;
  t: number;
  /** Seconds until they slam shut, and how long that takes. */
  T: number;
  shut: number;
  turn: number;
}
const BITES = 14,
  AFTER = 0.42;
export class Foxfire {
  private readonly jaws: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly show: THREE.InstancedBufferAttribute;
  private readonly bites: Bite[] = Array.from({ length: BITES }, () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), r: 1, t: 9, shut: 0.1, dur: 0.3, tint: SPLIT[0] }));
  private next = 0;
  private buds: Bud[] = [];
  private t = 0;
  constructor(scene: THREE.Scene) {
    const g = JAW();
    this.show = new THREE.InstancedBufferAttribute(new Float32Array(BITES * 2), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aShow', this.show);
    this.jaws = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute float aLit, aShow;
          varying float vLit, vShow;
          varying vec3 vTint;
          void main(){
            vLit = aLit;
            vShow = aShow;
            vTint = instanceColor;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
          }`,
        fragmentShader: /* glsl */ `
          varying float vLit, vShow;
          varying vec3 vTint;
          void main(){
            vec3 c = mix(vTint * .55, vec3(1.15, 1.1, 1.25), smoothstep(.1, .8, vLit));
            float a = vShow * (.55 + .45 * vLit);
            gl_FragColor = vec4(c * a, a * .92);
          }`,
      }),
      BITES * 2,
    );
    this.jaws.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BITES * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.jaws.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.jaws.frustumCulled = false;
    this.jaws.visible = false;
    this.jaws.renderOrder = 4;
    scene.add(this.jaws);
  }
  /** Jaws of light close on `p`. They are turned side on to `d`, the way you are looking, or you would see only the back of them. */
  bite(p: THREE.Vector3, d: THREE.Vector3, r: number, tint: readonly number[]) {
    this.snap(p, Math.atan2(d.x, d.z) + (Math.random() < 0.5 ? -1 : 1) * (1.15 + Math.random() * 0.5), r, tint, 0.085, 0.3, 1);
  }
  /** Jaws that point along `yaw`, and close in `shut` seconds. */
  snap(p: THREE.Vector3, yaw: number, r: number, tint: readonly number[], shut: number, dur: number, tilt = 0) {
    const b = this.bites[this.next++ % BITES];
    b.p.copy(p);
    b.q.setFromEuler(_e.set(0.15 + (Math.random() - 0.5) * 0.7 * tilt, yaw, (Math.random() - 0.5) * 0.9 * tilt, 'YXZ'));
    b.r = r;
    b.t = 0;
    b.shut = shut;
    b.dur = dur;
    b.tint = tint;
  }
  /** Nine tails come up out of a place and close round it, `T` seconds from now. */
  bud(p: THREE.Vector3, R: number, T: number, shut: number) {
    this.buds.push({ p: p.clone(), R, t: 0, T, shut, turn: Math.random() * TAU });
  }
  clear() {
    this.buds.length = 0;
    for (const b of this.bites) b.t = 9;
  }
  update(dt: number) {
    this.t += dt;
    this.buds = this.buds.filter(b => (b.t += dt) < b.T + AFTER);
    let any = false;
    const m = this.jaws,
      c = m.instanceColor!;
    this.bites.forEach((b, i) => {
      b.t += dt;
      const live = b.t < b.dur;
      any ||= live;
      const k = clamp(b.t / b.shut, 0, 1),
        open = 1.05 * (1 - k * k * k), // they hang open for a moment, and then there is no seeing them close
        after = clamp((b.t - b.shut) / (b.dur - b.shut), 0, 1),
        big = b.r * (0.55 + 0.45 * smooth(0, 0.5, k)) * (1 + 0.16 * after);
      for (let j = 0; j < 2; j++) {
        // hinged at the back, one over the other, the lower one a little inside
        _x.makeRotationX((j ? 1 : -1) * open);
        _m.compose(b.p, b.q, _v.setScalar(live ? big : 0)).multiply(_y.makeTranslation(0, j ? -0.24 : 0.24, -0.55)).multiply(_x).multiply(_y.makeTranslation(0, 0, 0.55));
        if (j) _m.multiply(_y.makeScale(0.88, -0.9, 0.95));
        _m.toArray(m.instanceMatrix.array, (i * 2 + j) * 16);
        this.show.array[i * 2 + j] = live ? (0.35 + 0.65 * k) * (1 - after * after) : 0;
        c.setXYZ(i * 2 + j, b.tint[0], b.tint[1], b.tint[2]);
      }
    });
    m.visible = any;
    if (!any) return;
    m.instanceMatrix.needsUpdate = c.needsUpdate = this.show.needsUpdate = true;
  }
  /** Nine tails of fire flung round `p` in a ring as wide as `R`, each at a height of its own. `lit` brings them up and takes them away. */
  whirl(r: Ribbons, p: THREE.Vector3, R: number, t: number, lit: number, many = 9) {
    const N = 16;
    for (let n = 0; n < many; n++) {
      const hue = n / Math.max(1, many - 1),
        a0 = (n / many) * TAU + t * (CALM ? 2 : 6.2) * (n % 2 ? 1 : 0.82),
        h = Math.sin(n * 2.4) * 0.42 + 0.12 * Math.sin(t * 3 + n * 1.7),
        tip = (f: number) => smooth(0.6, 0.95, f);
      r.start(3.4);
      for (let i = 0; i <= N; i++) {
        const f = i / N,
          a = a0 - f * (1.25 + 0.3 * Math.sin(n * 1.9)),
          w = R * (0.62 + 0.42 * f ** 0.7 + 0.05 * Math.sin(t * 11 - f * 7 + n)),
          fat = R * 0.17 * (0.1 + Math.sin(Math.PI * Math.min(1, f * 0.82 + 0.05)) ** 1.5);
        r.to(p.x + Math.cos(a) * w, p.y + R * (h * (0.3 + 0.7 * f) + 0.05 * Math.sin(t * 9 - f * 6 + n)), p.z - Math.sin(a) * w, fat, lerp(lerp(0.1, 1.7, hue), 1.4, tip(f)), lerp(lerp(0.75, 0.16, hue), 1.3, tip(f)), lerp(lerp(1.7, 0.95, hue), 1.5, tip(f)), 0.12 + 0.55 * tip(f), lit * (0.9 - 0.3 * f));
      }
      r.end();
    }
  }
  /** The nine tails, drawn with everything else that is a line. */
  trails(r: Ribbons) {
    for (const b of this.buds) {
      const after = clamp((b.t - b.T) / AFTER, 0, 1),
        up = 1 - (1 - clamp(b.t / 0.3, 0, 1)) ** 3,
        fall = after ? 0 : smooth(b.T - b.shut, b.T, b.t) ** 2,
        R = b.R * (after ? 0.35 + 1.25 * (1 - (1 - after) ** 3) : (0.9 + 0.06 * Math.sin(b.t * 9)) * (1 - fall * 0.65)),
        lit = after ? 1 - after ** 1.5 : 1,
        N = 15;
      for (let n = 0; n < 9; n++) {
        const hue = n / 8,
          tint = [lerp(0.05, 1.7, hue), lerp(0.75, 0.12, hue), lerp(1.7, 0.95, hue)];
        {
          r.start(5);
          for (let i = 0; i <= N; i++) {
            // up from under it, out, and over the top, winding as they go: burst open, they are thrown straight out
            const f = (i / N) * up,
              a = b.turn + (n / 9) * TAU + (CALM ? 0.6 : 2.6) * b.t + f * (after ? 0.5 : 1.5) + 0.12 * Math.sin(b.t * 12 - f * 7 + n),
              round = (0.7 + 0.16 * (n % 3)) * Math.PI, // no two reach as far over
              h = after ? -0.25 + f * (0.5 + 0.35 * Math.sin(n * 2.4)) : -Math.cos(f * round),
              w = (after ? f * 1.25 : Math.sin(f * round) * (1 + 0.12 * Math.sin(b.t * 10 + n * 2))) * R,
              tip = smooth(0.72, 0.96, f / Math.max(up, 0.01)),
              fat = b.R * (after ? 0.2 * (1 - after) : 0.24) * (0.12 + Math.sin(Math.PI * Math.min(1, (i / N) * 0.8 + 0.04)) ** 2);
            r.to(b.p.x + Math.cos(a) * w, b.p.y + h * R, b.p.z + Math.sin(a) * w, fat, lerp(tint[0], 1.5, tip), lerp(tint[1], 1.4, tip), lerp(tint[2], 1.6, tip), 0.12 + 0.6 * tip, lit * 0.85);
          }
          r.end();
        }
      }
    }
  }
}
const _e = new THREE.Euler(),
  _m = new THREE.Matrix4(),
  _x = new THREE.Matrix4(),
  _y = new THREE.Matrix4(),
  _v = new THREE.Vector3();
