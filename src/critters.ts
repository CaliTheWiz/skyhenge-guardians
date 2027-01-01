/* SKYHENGE GUARDIANS / critters.ts
   The small life of the oasis, once the desert is free. Butterflies go from flower to flower, golden scarabs dart over the water, gnats dance in the light, and the graphics
   card moves all of those by itself. Egrets wade in the shallows, a herd of gazelles grazes on the sand, lizards lie on it and fish leap out of the lake: those know
   when a ship is coming, and get out of its way. None of it can be hit or lost. It is there to be flown past. */
import * as THREE from 'three';
import { clamp, damp, lerp, rand, seeded, smooth, TAU, wrapAngle } from './config';
import { GL_WASH, WASH } from './furrows';
import { level, shore, spot } from './pools';
import { TIME } from './textures';
import type { AudioEngine } from './audio';
import type { Furrows } from './furrows';
import type { PlayerSkiff } from './entities';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Tri = readonly (readonly [number, number, number])[];
/** What a part of an animal does when it moves: nothing, a wing, a leg, the neck or the tail. */
export const BODY = 0,
  WING = 1,
  LEG = 2,
  NECK = 3,
  TAIL = 4;

/** Puts an animal together from a few plain solids. It looks along -z. */
export class Kit {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly part: number[] = [];
  /** Which part all that comes next belongs to, what that turns round, and how far on in a step it is. */
  kind = BODY;
  y = 0;
  z = 0;
  beat = 0;
  as(kind: number, y = 0, z = 0, beat = 0) {
    Object.assign(this, { kind, y, z, beat });
    return this;
  }
  /** `round` are the normals, where it is not to look flat. */
  tri(t: Tri, hex: number, round?: readonly THREE.Vector3[]) {
    const [a, b, c] = t.map(p => V(...p)),
      n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(),
      k = new THREE.Color(hex);
    for (const [i, p] of [a, b, c].entries()) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(...(round ? round[i] : n).toArray());
      this.col.push(k.r, k.g, k.b);
      this.part.push(this.kind, this.y, this.z, this.beat);
    }
    return this;
  }
  /** A limb from a to b, `r0` thick at one end and `r1` at the other, with `n` sides. */
  limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, hex: number, n = 5, under = hex) {
    const on = b.clone().sub(a).normalize(),
      x = Math.abs(on.x) > 0.9 ? V(0, 1) : V(1, 0),
      u = x.cross(on).normalize(),
      v = on.clone().cross(u),
      at = (p: THREE.Vector3, r: number, i: number) => {
        const k = (i / n) * TAU + 0.3;
        return p.clone().addScaledVector(u, Math.cos(k) * r).addScaledVector(v, Math.sin(k) * r).toArray();
      },
      out = (i: number) => at(V(), 1, i);
    for (let i = 0; i < n; i++) {
      const p = [at(a, r0, i), at(a, r0, i + 1), at(b, r1, i), at(b, r1, i + 1)],
        o0 = V(...out(i)),
        o1 = V(...out(i + 1)),
        c = o0.y + o1.y < -0.9 ? under : hex;
      this.tri([p[0], p[1], p[3]], c, [o0, o1, o1]).tri([p[0], p[3], p[2]], c, [o0, o1, o0]);
      this.tri([a.toArray(), p[1], p[0]], hex).tri([b.toArray(), p[2], p[3]], hex);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(),
      put = (name: string, a: number[], n: number) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    put('position', this.pos, 3);
    put('normal', this.nor, 3);
    put('color', this.col, 3);
    put('aPart', this.part, 4);
    return g;
  }
}
const TURN = 'vec2 turned(vec2 q, float a){ float c = cos(a), s = sin(a); return vec2(q.x * c - q.y * s, q.x * s + q.y * c); }';
/** Moves what is drawn with `m`: `glsl` works on `transformed`, and has the part of the animal, the time and, if it wants one, `aDo` for each of them. */
export function moved<T extends THREE.Material>(m: T, own: Record<string, THREE.IUniform>, glsl: string, head = '') {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, WASH, own, { uTime: TIME });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aPart; uniform float uTime; ${TURN} ${head}`).replace('#include <begin_vertex>', `vec3 transformed = position; ${glsl}`);
  };
  m.customProgramCacheKey = () => glsl + head; // or three.js would take them all for the same one
  return m;
}

/* ---------- the ones that move by themselves ---------- */
/** Where a small flier is: it goes from one spot near its home to the next, and stays a moment at each. A ship that comes by blows it aside. */
const ROAM = /* glsl */ `
  ${GL_WASH}
  attribute vec4 aSeed; uniform float uFull; varying vec3 vTone;
  vec3 perch(float n){ vec3 r = fract(sin(vec3(n, n + 7.1, n + 13.7) * vec3(12.98, 78.23, 37.71) + aSeed.w * 91.7) * 43758.5453) - .5; return r * vec3(2., 1., 2.) * aSeed.x + vec3(0., aSeed.y, 0.); }
  vec3 roam(float t){ float n = floor(t), f = fract(t); f = smoothstep(.0, STAY, f); return mix(perch(n), perch(n + 1.), f) + vec3(sin(t * 9. + aSeed.w * 40.), 0., cos(t * 7.3 + aSeed.w * 9.)) * WOBBLE; }
`;
const FLIT = /* glsl */ `
  float ph = aSeed.w * 63., t = uTime * aSeed.z + ph; vec3 here = roam(t), on = roam(t + .04) - here;
  float l = length(on.xz); vec2 d = l > .001 ? on.xz / l : vec2(sin(ph), cos(ph));
  FLAP
  transformed = vec3(transformed.x * -d.y - transformed.z * d.x, transformed.y, transformed.x * d.x - transformed.z * d.y) * uFull;
  transformed += here;
  { vec3 off = modelMatrix[3].xyz + instanceMatrix[3].xyz + here - uWash.xyz; float r2 = dot(off, off); transformed += off / sqrt(r2 + .1) * 11. * exp(-r2 / 210.) * min(1., uWash.w * 1.6); }
  vTone = aTone;
`;
interface Herd {
  readonly mesh: THREE.InstancedMesh;
  readonly how: THREE.InstancedBufferAttribute;
}
interface Egret {
  readonly home: THREE.Vector3;
  readonly yaw: number;
  /** Seconds since it took off, or below 0 while it stands, and which way round it goes. */
  t: number;
  way: number;
  turn: number;
  wide: number;
  high: number;
}
interface Runner {
  readonly pos: THREE.Vector3;
  readonly to: THREE.Vector3;
  yaw: number;
  /** How fast, how far it has run, and for how long it still waits before it goes. */
  v: number;
  run: number;
  wait: number;
}
const ALOFT = 9.5, // seconds that an egret stays up
  SIGHT = 52,
  FLEE = 64,
  FAST = 34;
/** Where the gazelles graze: on the sand in front of the oasis and beside it. From each of these they run to the next. */
const MEADOWS: readonly (readonly [x: number, u: number])[] = [[-66, -196], [58, -214], [-20, -262]];

export class Critters {
  private readonly root = new THREE.Group();
  private readonly full = { value: 0 };
  private readonly egrets: Egret[] = [];
  private readonly flock: Herd;
  private readonly herd: Runner[] = [];
  private readonly deer: Herd;
  private meadow = 0;
  private readonly lizards: Runner[] = [];
  private readonly crawl: Herd;
  private readonly fish: { t: number; long: number; from: THREE.Vector3; vx: number; vz: number; up: number }[] = [];
  private readonly shoal: Herd;
  private leapT = 2;

  constructor(
    private readonly ground: (x: number, z: number) => number,
    /** Whether something would be in the way there. */
    private readonly kept: (x: number, z: number, pad: number) => boolean,
    private readonly mid: THREE.Vector3,
    private readonly fx: VFXPool,
  ) {
    const q = seeded(1410);
    this.fliers(q);
    this.flock = this.wade(q);
    this.deer = this.graze(q);
    this.crawl = this.bask(q);
    this.shoal = this.swim();
  }
  /** Where all of it is drawn from. */
  get all() {
    return this.root;
  }
  private any(q: () => number, x0: number, x1: number, u0: number, u1: number) {
    return spot(lerp(x0, x1, q()), lerp(u0, u1, q()), 0, V());
  }
  private many(g: THREE.BufferGeometry, m: THREE.Material, n: number, casts?: THREE.Material): Herd {
    const mesh = new THREE.InstancedMesh(g, m, n),
      how = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute('aDo', how);
    how.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    if (casts) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = casts;
    }
    this.root.add(mesh);
    return { mesh, how };
  }

  /* ---------- insects ---------- */
  private fliers(q: () => number) {
    const wing = new Kit();
    // a butterfly: two wings to each side
    for (const k of [1, -1]) {
      const lay = (t: Tri, hex: number) => wing.as(WING).tri(k > 0 ? t : [t[0], t[2], t[1]], hex);
      lay([[0.04 * k, 0, 0.08], [0.72 * k, 0, -0.62], [0.86 * k, 0, -0.1]], 0xffffff);
      lay([[0.04 * k, 0, 0.08], [0.86 * k, 0, -0.1], [0.6 * k, 0, 0.12]], 0xffffff);
      lay([[0.04 * k, 0, 0.08], [0.6 * k, 0, 0.12], [0.5 * k, 0, 0.62]], 0xdddddd);
      lay([[0.72 * k, 0.004, -0.62], [0.94 * k, 0.004, -0.5], [0.86 * k, 0.004, -0.1]], 0x181008);
      lay([[0.5 * k, 0.004, 0.62], [0.66 * k, 0.004, 0.44], [0.6 * k, 0.004, 0.12]], 0x181008);
    }
    wing.as(BODY).limb(V(0, 0.02, -0.32), V(0, 0, 0.42), 0.06, 0.02, 0x20140c, 4);
    const tones = [0xffb52e, 0xff7a3c, 0x4fd6e0, 0xf4f0e2, 0x5a7dff, 0xffe07a].map(h => new THREE.Color(h));
    this.swarm(q, wing.build(), 64, 'butterfly', () => tones[Math.floor(q() * tones.length)], [4.5, 2.4, 0.2, 0.08], [0.9, 9], 'transformed.xy = aPart.x > .5 ? turned(transformed.xy, sign(position.x) * (.45 + .95 * sin(uTime * 13. + ph * 3.) * (.35 + .65 * step(.02, l)))) : transformed.xy;', { stay: 0.72, wobble: 0.5 }, 0.85);
    // a scarab of gold with its wing cases up, and the wings a blur under them
    const bug = new Kit();
    bug.limb(V(0, 0, -0.1), V(0, 0, -0.62), 0.3, 0.16, 0xffffff, 6).limb(V(0, 0, 0.5), V(0, 0, -0.1), 0.1, 0.32, 0x9a8a60, 6).limb(V(0, -0.05, -0.62), V(0, -0.02, -0.84), 0.14, 0.05, 0x6a5630, 5);
    for (const k of [1, -1]) {
      const lay = (t: Tri, hex: number) => bug.tri(k > 0 ? t : [t[0], t[2], t[1]], hex);
      bug.as(BODY);
      lay([[0.04 * k, 0.26, -0.12], [0.62 * k, 0.6, -0.02], [0.26 * k, 0.5, 0.56]], 0xffffff);
      lay([[0.04 * k, 0.26, -0.12], [0.26 * k, 0.5, 0.56], [0.06 * k, 0.34, 0.4]], 0xe8e8e8);
      bug.as(WING);
      lay([[0.06 * k, 0.12, 0], [1.15 * k, 0.12, -0.1], [1.0 * k, 0.12, 0.36]], 0xbfe8e6);
    }
    const metal = [0xffc23c, 0xffd86a, 0x2ec8bc, 0xf2a62a].map(h => new THREE.Color(h));
    this.swarm(q, bug.build(), 34, 'scarab', () => metal[Math.floor(q() * metal.length)], [9, 2.6, 0.42, 0.1], [-9, 4], 'if (aPart.x > .5) transformed.xy = turned(transformed.xy, sign(position.x) * .8 * sin(uTime * 74. + ph)); transformed.y += .12 * sin(uTime * 5. + ph);', { stay: 0.34, wobble: 0.14 }, 0.75, true);
    // gnats that dance in columns over the edge of the water, with the light in them
    const pos: number[] = [],
      own: number[] = [];
    for (let i = 0; i < 16; i++) {
      const p = this.edge(q, -4, 5, 5);
      if (!p) continue;
      for (let j = 0; j < 34; j++) {
        pos.push(p.x, p.y + 1.6, p.z);
        own.push(q(), q(), q(), i);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 4));
    const cloud = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uFull: this.full, ...WASH },
        vertexShader: `attribute vec4 aOwn; uniform float uTime, uFull; uniform vec4 uWash; varying float vA;
        void main(){
          float t = uTime * (.8 + aOwn.x) + aOwn.y * 40.;
          vec3 p = position + vec3(sin(t * 1.9 + aOwn.z * 6.) * 1.5 + sin(t * 4.7) * .4, 1.9 + (aOwn.z * 2. - 1.) * 1.7 + sin(t * 3.1 + aOwn.x * 9.) * .6, cos(t * 1.6 + aOwn.y * 6.) * 1.5 + cos(t * 5.3) * .4);
          vec3 off = p - uWash.xyz; float r2 = dot(off, off); p += off / sqrt(r2 + .1) * 12. * exp(-r2 / 200.) * min(1., uWash.w * 1.6);
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vA = uFull * (.45 + .55 * sin(t * 11.)) * smoothstep(150., 60., -q.z) * smoothstep(3., 8., -q.z);
          gl_PointSize = clamp(130. / -q.z, 1.5, 7.);
          gl_Position = projectionMatrix * q;
        }`,
        fragmentShader: 'varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1. || vA < .02) discard; gl_FragColor = vec4(vec3(1.1, .92, .55) * (1. - d * d) * vA * .8, 1.); }',
      }),
    );
    cloud.frustumCulled = false;
    cloud.renderOrder = 3;
    this.root.add(cloud);
  }
  /** A spot between so and so many metres from the water, or nothing if there is none to be had. */
  private edge(q: () => number, lo: number, hi: number, pad: number, tries = 400) {
    for (let i = 0; i < tries; i++) {
      const p = this.any(q, -215, 200, -145, 140),
        d = shore(p.x, p.z);
      if (d < lo || d > hi || this.kept(p.x, p.z, pad)) continue;
      p.y = d < 0 ? level(p.x, p.z) : this.ground(p.x, p.z);
      return p;
    }
    return null;
  }
  /** `n` of them, each with a home between `at` metres from the water: how far they go from it, how high up, how often on, and how much that differs. */
  private swarm(q: () => number, g: THREE.BufferGeometry, n: number, name: string, tone: () => THREE.Color, [wide, high, often, more]: readonly [number, number, number, number], at: readonly [number, number], flap: string, how: { stay: number; wobble: number }, size: number, metal = false) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: metal ? 0.28 : 0.7, metalness: metal ? 0.75 : 0, emissive: 0xffffff, emissiveIntensity: metal ? 0.16 : 0.2 });
    moved(mat, { uFull: this.full }, FLIT.replace('FLAP', flap), `attribute vec3 aTone; ${ROAM.replace('STAY', how.stay.toFixed(2)).replace('WOBBLE', how.wobble.toFixed(2))}`);
    const first = mat.onBeforeCompile;
    mat.onBeforeCompile = (s, r) => {
      first.call(mat, s, r);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTone;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTone;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;');
    };
    mat.customProgramCacheKey = () => name;
    const seed = new Float32Array(n * 4),
      hue = new Float32Array(n * 3),
      o = new THREE.InstancedMesh(g, mat, n);
    let k = 0;
    for (; k < n; k++) {
      const p = this.edge(q, at[0], at[1], 2);
      if (!p) break;
      o.setMatrixAt(k, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
      seed.set([wide * lerp(0.6, 1.3, q()), high * lerp(0.8, 1.6, q()), often + more * (q() * 2 - 1), q()], k * 4);
      tone().toArray(hue, k * 3);
    }
    g.scale(size, size, size);
    o.count = k;
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.setAttribute('aTone', new THREE.InstancedBufferAttribute(hue, 3));
    o.frustumCulled = false;
    this.root.add(o);
  }

  /* ---------- egrets ---------- */
  private wade(q: () => number) {
    const b = new Kit(),
      white = 0xf7f4ec,
      grey = 0xd8d6d0,
      gold = 0xf0a030,
      dark = 0x2a2620;
    // its body, and the tail that ends it
    b.limb(V(0, 2.1, -0.55), V(0, 2.0, 0.35), 0.2, 0.34, white, 6, grey).limb(V(0, 2.0, 0.35), V(0, 1.86, 1.15), 0.34, 0.07, white, 6, grey);
    for (const [i, x] of [-0.14, 0.14].entries()) {
      b.as(LEG, 1.8, 0.25, i * 3.1).limb(V(x, 1.85, 0.25), V(x, 0.95, 0.38), 0.07, 0.05, dark, 4).limb(V(x, 0.95, 0.38), V(x, 0, 0.22), 0.05, 0.05, dark, 4);
      b.tri([[x, 0.04, -0.12], [x - 0.12, 0.02, 0.24], [x + 0.12, 0.02, 0.24]], dark);
    }
    b.as(NECK, 2.15, -0.45).limb(V(0, 2.1, -0.45), V(0, 2.65, -0.92), 0.16, 0.1, white).limb(V(0, 2.62, -0.92), V(0, 3.35, -0.66), 0.1, 0.075, white).limb(V(0, 3.3, -0.6), V(0, 3.42, -0.98), 0.12, 0.1, white).limb(V(0, 3.41, -0.96), V(0, 3.24, -1.62), 0.07, 0.01, gold, 4);
    for (const k of [1, -1]) {
      const lay = (t: Tri, hex: number) => b.as(WING, 2.15, 0).tri(k > 0 ? t : [t[0], t[2], t[1]], hex);
      lay([[0.14 * k, 2.2, -0.5], [1.5 * k, 2.2, -0.62], [1.4 * k, 2.2, 0.35]], white);
      lay([[0.14 * k, 2.2, -0.5], [1.4 * k, 2.2, 0.35], [0.14 * k, 2.2, 0.5]], white);
      lay([[1.5 * k, 2.2, -0.62], [3.1 * k, 2.2, 0.1], [1.4 * k, 2.2, 0.35]], grey);
    }
    // aDo: how much it flies, how fast it beats, and a number of its own
    const move = `
        float fly = aDo.x, own = aDo.z, kind = aPart.x; vec2 pivot = aPart.yz;
        if (kind == 1.) {
          float s = sign(position.x), a = abs(position.x), hand = max(0., a - 1.4), beat = sin(aDo.y), late = sin(aDo.y - .7);
          vec3 spread = vec3(s * (a - (1. - cos(beat * .7)) * a * .25), 2.2 + a * .52 * beat + hand * .55 * late, position.z);
          vec3 shut = vec3(s * (.25 + a * .03), 2.3 - a * .10 - max(0., position.z) * .1, -.35 + a * .46 + position.z * .3);
          transformed = mix(shut, spread, fly);
        } else if (kind == 2.) transformed.yz = turned(transformed.yz - pivot, -1.42 * fly) + pivot;
        else if (kind == 3.) {
          float dip = smoothstep(.55, .85, sin(uTime * .42 + own * 40.)) * (1. - fly), look = .22 * sin(uTime * .7 + own * 17.) * (1. - fly);
          transformed.yz = turned(transformed.yz - pivot, -1.02 * fly - 2.0 * dip * (.75 + .25 * sin(uTime * 5. + own))) + pivot;
          transformed.xz = turned(transformed.xz - vec2(0., pivot.y), look) + vec2(0., pivot.y);
        }
        transformed.y += fly * .18 * -sin(aDo.y);`,
      m = moved(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.1 }), {}, move, 'attribute vec4 aDo;');
    // in twos and threes, in water that they can stand in
    for (let i = 0; i < 90 && this.egrets.length < 17; i++) {
      const p = this.edge(q, -2.2, -0.7, 4, 200);
      if (!p || Math.hypot(p.x - this.mid.x, p.z - this.mid.z) < 52) continue;
      for (let j = 0; j < 1 + Math.floor(q() * 3); j++) {
        const x = p.x + (q() - 0.5) * 12 * +(j > 0),
          z = p.z + (q() - 0.5) * 12 * +(j > 0),
          d = shore(x, z);
        if (d > 0.5 || d < -4 || this.kept(x, z, 2) || this.egrets.some(e => Math.hypot(e.home.x - x, e.home.z - z) < 3.4)) continue;
        this.egrets.push({ home: V(x, Math.max(level(x, z) - 1.1, this.ground(x, z)) - 0.05, z), yaw: q() * TAU, t: -1, way: 1, turn: 0, wide: 30, high: 14 });
      }
    }
    return this.many(b.build(), m, this.egrets.length, moved(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), {}, move, 'attribute vec4 aDo;'));
  }
  private beat(dt: number, k: PlayerSkiff, audio: AudioEngine, beast: THREE.Vector3 | null) {
    const { mesh, how } = this.flock;
    let up = 0,
      from = k.pos;
    for (const [i, e] of this.egrets.entries()) {
      const trod = !!beast && Math.hypot(e.home.x - beast.x, e.home.z - beast.z) < 48,
        who = trod ? beast : k.pos,
        dx = e.home.x - who.x,
        dz = e.home.z - who.z,
        off = Math.hypot(dx, dz),
        scared = trod || (!k.dead && off < SIGHT && k.pos.y - e.home.y < 34 && k.speed > 12);
      if (e.t < 0) {
        // one after the other, the nearest first
        if (e.t > -1) e.t += dt * 2.4;
        else if (scared) e.t = -1 + dt + Math.max(0, 0.7 - off / 40) * 0.5;
        if (e.t >= 0) {
          up++;
          e.t = 0;
          from = e.home;
          // away from whatever it is, and round to one side
          e.turn = Math.atan2(dx, dz) + rand(-0.5, 0.5);
          e.way = Math.random() < 0.5 ? 1 : -1;
          e.wide = rand(26, 44);
          e.high = rand(12, 24);
          this.fx.puff(e.home.x, e.home.y + 0.4, e.home.z, rand(-3, 3), rand(2, 5), rand(-3, 3), 0.5, 1, 0.92, 0.97, 1);
        }
      } else {
        e.t += dt / ALOFT;
        // not down again where somebody is
        if (e.t > 0.78 && scared) e.t = 0.78;
        if (e.t >= 1) e.t = -1;
      }
      const t = Math.max(0, e.t),
        a = t * t * (3 - 2 * t) * TAU,
        fly = smooth(0, 0.05, t) * smooth(1, 0.965, t),
        // a round that begins and ends at its place
        fx = Math.sin(e.turn),
        fz = Math.cos(e.turn),
        out = (1 - Math.cos(a)) * e.wide,
        side = Math.sin(a) * e.wide * e.way,
        x = e.home.x + fx * out + fz * side,
        z = e.home.z + fz * out - fx * side,
        y = e.home.y + smooth(0, 0.3, t) * smooth(1, 0.62, t) * (e.high + 2 * Math.sin(t * 30 + i)),
        go = Math.atan2(-(fx * Math.sin(a) + fz * Math.cos(a) * e.way), -(fz * Math.sin(a) - fx * Math.cos(a) * e.way)),
        yaw = e.yaw + wrapAngle(go - e.yaw) * fly;
      _e.set(fly * 0.35 * (smooth(0.3, 0.02, t) - smooth(0.6, 0.95, t)), yaw, -e.way * 0.3 * fly * Math.sin(t * Math.PI));
      mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.setScalar(0.92 * this.full.value + 0.001)));
      const beat = how.getY(i) + dt * lerp(13, 7.5, smooth(0, 0.3, t));
      how.setXYZ(i, fly, t > 0 ? beat % TAU : 0, (i * 0.37) % 1);
    }
    if (up) audio.flush(from.x, from.z, up);
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
  }

  /* ---------- gazelles and lizards ---------- */
  private graze(q: () => number) {
    const b = new Kit(),
      coat = 0xb3834f,
      pale = 0xf4e6cc,
      dark = 0x4a2f1c;
    b.limb(V(0, 2.02, -1.12), V(0, 1.94, -0.6), 0.2, 0.39, coat, 9, pale).limb(V(0, 1.94, -0.6), V(0, 1.95, 0.35), 0.39, 0.33, coat, 9, pale).limb(V(0, 1.95, 0.35), V(0, 2.0, 0.8), 0.33, 0.35, coat, 9, pale).limb(V(0, 2.0, 0.8), V(0, 2.04, 1.08), 0.35, 0.14, pale, 9);
    for (const k of [1, -1]) b.tri([[0.37 * k, 1.86, -0.62], [0.36 * k, 1.78, 0.5], [0.35 * k, 1.9, 0.55]], dark); // the band along its side
    for (const [i, [x, z]] of ([[-0.2, -0.8], [0.2, -0.8], [-0.2, 0.82], [0.2, 0.82]] as const).entries())
      b.as(LEG, 1.75, z, [0, 0.5, 2.7, 3.2][i]).limb(V(x, 1.85, z), V(x, 0.95, z + (z > 0 ? 0.16 : 0.02)), 0.17, 0.07, coat, 5).limb(V(x, 0.95, z + (z > 0 ? 0.16 : 0.02)), V(x, 0, z), 0.06, 0.05, pale, 4);
    b.as(NECK, 2.05, -0.85).limb(V(0, 2.0, -0.85), V(0, 2.95, -1.32), 0.24, 0.13, coat, 6, pale).limb(V(0, 2.98, -1.24), V(0, 2.82, -1.92), 0.17, 0.07, coat, 6, pale);
    for (const x of [-0.08, 0.08]) {
      b.limb(V(x, 3.08, -1.28), V(x * 2.4, 3.5, -1.1), 0.045, 0.035, dark, 4).limb(V(x * 2.4, 3.5, -1.1), V(x * 2.1, 3.86, -1.2), 0.035, 0.008, dark, 4);
      b.tri([[x * 1.4, 3.04, -1.22], [x * 4.6, 3.22, -1.1], [x * 2.2, 2.96, -1.12]], coat).tri([[x * 1.4, 3.04, -1.22], [x * 2.2, 2.96, -1.12], [x * 4.6, 3.22, -1.1]], pale);
    }
    b.as(TAIL, 2.05, 0.95).limb(V(0, 2.08, 0.95), V(0, 1.7, 1.2), 0.08, 0.03, dark, 4);
    // aDo: how far on in its stride, how fast, a number of its own
    const move = `
        float gait = aDo.x, quick = aDo.y, own = aDo.z, kind = aPart.x; vec2 pivot = aPart.yz;
        if (kind == 2.) { float swing = sin(gait + aPart.w) * quick * 1.05; transformed.yz = turned(transformed.yz - pivot, swing) + pivot; float knee = max(0., -cos(gait + aPart.w)) * quick; transformed.y += knee * .5 * smoothstep(1.2, 0., position.y); }
        else if (kind == 3.) {
          float eat = smoothstep(-.2, .15, sin(uTime * .23 + own * 40.)) * (1. - min(1., quick * 3.));
          transformed.yz = turned(transformed.yz - pivot, -2.1 * eat + .15 * quick * sin(gait) - .35 * quick) + pivot;
          transformed.xz = turned(transformed.xz - vec2(0., pivot.y), .5 * sin(uTime * .5 + own * 9.) * (1. - eat) * (1. - quick)) + vec2(0., pivot.y);
        } else if (kind == 4.) transformed.xz += vec2(sin(uTime * 9. + own * 30.) * .14 * (position.y < 2. ? 1. : 0.), 0.);`,
      m = moved(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }), {}, move, 'attribute vec4 aDo;'),
      n = 9;
    for (let i = 0; i < n; i++) {
      const p = this.stand(i, 0, V());
      this.herd.push({ pos: p, to: p.clone(), yaw: q() * TAU, v: 0, run: q() * 9, wait: 0 });
    }
    return this.many(b.build(), m, n, moved(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), {}, move, 'attribute vec4 aDo;'));
  }
  /** Where the i-th of them stands on a meadow. */
  private stand(i: number, meadow: number, out: THREE.Vector3) {
    const [x, u] = MEADOWS[meadow],
      a = i * 2.4 + meadow,
      r = 3 + 3.6 * Math.sqrt(i);
    spot(x + Math.cos(a) * r * 1.4, u + Math.sin(a) * r, 0, out);
    out.y = this.ground(out.x, out.z);
    return out;
  }
  private bound(dt: number, k: PlayerSkiff) {
    const [mx, mu] = MEADOWS[this.meadow],
      c = spot(mx, mu, 0, _p);
    if (!k.dead && k.speed > 12 && Math.hypot(c.x - k.pos.x, c.z - k.pos.z) < FLEE && this.herd.every(h => h.v < 1)) {
      // to whichever of the others is not where the ship is headed
      const ahead = (m: number) => {
        const p = spot(MEADOWS[m][0], MEADOWS[m][1], 0, _w);
        return Math.hypot(p.x - k.pos.x - k.vel.x * 1.5, p.z - k.pos.z - k.vel.z * 1.5);
      };
      const [a, b] = [1, 2].map(i => (this.meadow + i) % MEADOWS.length);
      this.meadow = ahead(a) > ahead(b) ? a : b;
      for (const [i, h] of this.herd.entries()) {
        this.stand(i, this.meadow, h.to);
        h.wait = rand(0, 0.45);
      }
    }
    this.scurry(dt, this.herd, this.deer, FAST, 6.2, 1.5, 1.12);
  }
  /** Runs all of them to where they want to be. `stride` is how many metres a step takes, and `hop` how high they come off the ground. */
  private scurry(dt: number, all: Runner[], { mesh, how }: Herd, fast: number, stride: number, hop: number, size: number) {
    for (const [i, h] of all.entries()) {
      h.wait -= dt;
      const dx = h.to.x - h.pos.x,
        dz = h.to.z - h.pos.z,
        far = Math.hypot(dx, dz);
      h.v = damp(h.v, h.wait > 0 || far < 0.6 ? 0 : Math.min(fast * (0.86 + 0.05 * (i % 4)), 2 + far * 2.2), 5, dt);
      if (h.v > 0.3) {
        h.yaw += clamp(wrapAngle(Math.atan2(-dx, -dz) - h.yaw), -6 * dt, 6 * dt);
        const go = Math.min(far, h.v * dt);
        h.pos.x -= Math.sin(h.yaw) * go;
        h.pos.z -= Math.cos(h.yaw) * go;
        h.run += (go / stride) * TAU;
        h.pos.y = this.ground(h.pos.x, h.pos.z);
        if (hop > 1 && h.v > 16 && Math.random() < dt * 9) this.fx.puff(h.pos.x, h.pos.y + 0.3, h.pos.z, rand(-3, 3), rand(1, 4), rand(-3, 3), rand(0.4, 0.8), rand(0.6, 1.3), 0.95, 0.72, 0.44);
      }
      const quick = clamp(h.v / fast, 0, 1);
      _e.set(-Math.sin(h.run) * 0.16 * quick * +(hop > 1), h.yaw, 0);
      mesh.setMatrixAt(i, _m.compose(_p.set(h.pos.x, h.pos.y + Math.max(0, Math.sin(h.run + 0.8)) * hop * quick, h.pos.z), _q.setFromEuler(_e), _s.setScalar(size * this.full.value + 0.001)));
      how.setXYZ(i, h.run % TAU, quick, (i * 0.37) % 1);
    }
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
  }
  private bask(q: () => number) {
    const b = new Kit(),
      teal = 0x2f9c8e,
      sand = 0xd9a254;
    b.limb(V(0, 0.2, -0.55), V(0, 0.22, 0.1), 0.15, 0.2, teal, 6, sand).limb(V(0, 0.22, 0.1), V(0, 0.18, 0.6), 0.2, 0.1, sand, 6).limb(V(0, 0.24, -0.5), V(0, 0.24, -0.95), 0.16, 0.08, teal, 6);
    b.as(TAIL, 0, 0.6).limb(V(0, 0.18, 0.6), V(0, 0.1, 1.3), 0.1, 0.05, sand, 5).limb(V(0, 0.1, 1.3), V(0, 0.08, 2.1), 0.05, 0.01, teal, 4);
    for (const [i, [x, z]] of ([[-1, -0.4], [1, -0.4], [-1, 0.45], [1, 0.45]] as const).entries()) b.as(LEG, 0.2, z, [0, 3.1, 3.1, 0][i]).limb(V(x * 0.12, 0.2, z), V(x * 0.5, 0.22, z - 0.05), 0.07, 0.05, sand, 4).limb(V(x * 0.5, 0.22, z - 0.05), V(x * 0.6, 0, z - 0.2), 0.05, 0.03, sand, 4);
    const m = moved(
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
        {},
        `float gait = aDo.x, quick = aDo.y; if (aPart.x == 2.) transformed.z += sin(gait + aPart.w) * .22 * quick;
        transformed.x += sin(gait - position.z * 2.2) * (.05 + .16 * smoothstep(.0, 2., position.z)) * quick + sin(uTime * 1.3 + aDo.z * 40.) * .10 * smoothstep(.8, 2., position.z);
        transformed.y += (1. - quick) * .06 * max(0., sin(uTime * 3.1 + aDo.z * 60.)) * smoothstep(.3, -.6, position.z);`,
        'attribute vec4 aDo;',
      ),
      n = 16;
    for (let i = 0; i < 4000 && this.lizards.length < n; i++) {
      const p = this.any(q, -190, 190, -175, 120);
      if (shore(p.x, p.z) < 5 || this.kept(p.x, p.z, 0)) continue;
      p.y = this.ground(p.x, p.z);
      if (this.slope(p.x, p.z) > 0.5) continue;
      this.lizards.push({ pos: p, to: p.clone(), yaw: q() * TAU, v: 0, run: 0, wait: 0 });
    }
    return this.many(b.build(), m, this.lizards.length);
  }
  private slope(x: number, z: number) {
    const y = this.ground(x, z);
    return Math.max(Math.abs(this.ground(x + 2, z) - y), Math.abs(this.ground(x, z + 2) - y)) / 2;
  }
  private dart(dt: number, k: PlayerSkiff) {
    for (const h of this.lizards) {
      const dx = h.pos.x - k.pos.x,
        dz = h.pos.z - k.pos.z,
        off = Math.hypot(dx, dz);
      if (h.v > 0.5 || off > 34 || k.speed < 12 || k.pos.y - h.pos.y > 22 || k.dead) continue;
      // aside, and a few metres are enough. It stays where it is rather than run into something
      for (let i = 0; i < 4; i++) {
        const a = Math.atan2(dx, dz) + rand(-1.2, 1.2) * (1 + i),
          r = rand(7, 14),
          x = h.pos.x + Math.sin(a) * r,
          z = h.pos.z + Math.cos(a) * r;
        if (shore(x, z) < 3 || this.slope(x, z) > 0.7 || Math.abs(this.ground(x, z) - h.pos.y) > 4) continue;
        h.to.set(x, 0, z);
        h.wait = rand(0, 0.12);
        break;
      }
    }
    this.scurry(dt, this.lizards, this.crawl, 15, 1.7, 0, 1.15);
  }

  /* ---------- fish ---------- */
  private swim() {
    const b = new Kit(),
      back = 0x2a8f96,
      belly = 0xffc861;
    b.limb(V(0, 0, -1.15), V(0, 0, -0.35), 0.06, 0.34, back, 6, belly).limb(V(0, 0, -0.35), V(0, 0, 0.75), 0.34, 0.1, back, 6, belly);
    b.as(TAIL, 0, 0.6).tri([[0, 0, 0.65], [0, 0.55, 1.35], [0, 0, 1.08]], belly).tri([[0, 0, 0.65], [0, 0, 1.08], [0, -0.5, 1.3]], belly);
    b.as(BODY).tri([[0, 0.3, -0.35], [0, 0.72, 0.15], [0, 0.24, 0.4]], belly);
    const m = moved(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.22, metalness: 0.5, emissive: 0x204030, emissiveIntensity: 0.35 }), {}, 'transformed.x += sin(uTime * 26. - position.z * 2.6 + aDo.z * 9.) * .20 * smoothstep(-.8, 1.2, position.z);', 'attribute vec4 aDo;');
    for (let i = 0; i < 5; i++) this.fish.push({ t: 9, long: 1, from: V(), vx: 0, vz: 0, up: 0 });
    return this.many(b.build(), m, this.fish.length);
  }
  private leap(dt: number, k: PlayerSkiff, furrows: Furrows, audio: AudioEngine) {
    const { mesh, how } = this.shoal;
    // one now and then, and more of them when a ship goes low over their heads
    if ((this.leapT -= dt * (1 + 5 * furrows.low * +(shore(k.pos.x, k.pos.z) < 0))) < 0) {
      this.leapT = rand(1.6, 4.4);
      const f = this.fish.find(q => q.t > q.long + 0.2),
        flat = Math.hypot(k.vel.x, k.vel.z) || 1;
      for (let i = 0; f && i < 12; i++) {
        const far = rand(26, 80),
          side = rand(-26, 26),
          x = k.pos.x + (k.vel.x * far - k.vel.z * side) / flat,
          z = k.pos.z + (k.vel.z * far + k.vel.x * side) / flat,
          a = rand(TAU),
          v = rand(5, 8);
        f.up = rand(9, 12.5);
        f.long = (2 * f.up) / 17;
        f.vx = Math.sin(a) * v;
        f.vz = Math.cos(a) * v;
        if (shore(x, z) > -5 || shore(x + f.vx * f.long, z + f.vz * f.long) > -4) continue;
        f.from.set(x, level(x, z), z);
        f.t = 0;
        this.plop(f.from, furrows, audio, 0.5);
        break;
      }
    }
    for (const [i, f] of this.fish.entries()) {
      const was = f.t < f.long;
      f.t += dt;
      const t = Math.min(f.t, f.long),
        x = f.from.x + f.vx * t,
        z = f.from.z + f.vz * t,
        y = f.from.y - 0.4 + f.up * t - 8.5 * t * t,
        vy = f.up - 17 * t;
      if (was && f.t >= f.long) this.plop(_w.set(x, f.from.y, z), furrows, audio, 1);
      _e.set(Math.atan2(vy, Math.hypot(f.vx, f.vz)), Math.atan2(-f.vx, -f.vz), 0);
      mesh.setMatrixAt(i, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.setScalar(f.t < f.long ? 1.25 : 0)));
      how.setXYZ(i, 0, 0, i * 0.3);
    }
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
  }
  private plop(p: THREE.Vector3, furrows: Furrows, audio: AudioEngine, k: number) {
    furrows.hole(p, k, 1.5, true);
    for (let i = 0; i < 9 * k + 3; i++) this.fx.puff(p.x + rand(-0.4, 0.4), p.y + 0.2, p.z + rand(-0.4, 0.4), rand(-3, 3), rand(3, 9) * (0.5 + 0.5 * k), rand(-3, 3), rand(0.3, 0.6), rand(0.25, 0.6), 0.92, 0.98, 1);
    audio.splish(p.x, p.z, k);
  }

  /** `grown` is how far the oasis has come back, 0 to 1. */
  update(dt: number, k: PlayerSkiff, grown: number, furrows: Furrows, audio: AudioEngine, beast: THREE.Vector3 | null) {
    this.full.value = smooth(0.55, 1, grown);
    this.root.visible = this.full.value > 0;
    if (!this.root.visible) return;
    this.beat(dt, k, audio, beast);
    this.bound(dt, k);
    this.dart(dt, k);
    this.leap(dt, k, furrows, audio);
  }
}
const _p = V(),
  _w = V(),
  _s = V(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');
