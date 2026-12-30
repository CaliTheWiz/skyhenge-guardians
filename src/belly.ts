/* SKYHENGE GUARDIANS / belly.ts
   Inside the Void Whale. It is larger in there than it can be: a hall of ribs that runs down to its heart, dark, and lit by the stars it has eaten. All of it breathes.
   A squeeze runs down the hall in front of the ship or behind it, ribs and all, and the void has spun its webs between them with one hole in each. At the end of it is the heart,
   as large as a small moon, with a crust of the void round it that five crystals hold on, and thorns that shoot out of that wherever a ship is about to be. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { folds } from './stream';
import { TIME } from './textures';
import { gem, gemMaterial } from './titan';
import { PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Orb } from './orbit';
import type { SandMark } from './types';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where it all is: far from every world, which nobody sees from in here. */
const AT = V(0, 9000, 6000);
const line = new THREE.CatmullRomCurve3([V(0, 0, 60), V(0, 0, -60), V(46, -34, -300), V(-74, -6, -580), V(34, 58, -860), V(-10, 26, -1130), V(0, 20, -1330)].map(p => p.add(AT)));
/** How finely it is measured, how long it is, and what is where along it. */
const N = 260,
  LONG = line.getLength(),
  STEP = LONG / N,
  HALL = LONG - 130, // from here on it is the chamber
  RIBS = 21,
  EVERY = (HALL - 40) / RIBS;
/** The chamber: how large, and what is in the middle of it. */
const ROOM = 262;
export const HEART: Orb = { at: line.getPointAt(1).add(V(0, 0, -ROOM + 40)), R: 74, reach: 118 };
/** Breath: seconds from one squeeze to the next, how fast it runs down the hall, and how much of the room it takes. */
const BREATH = { every: 3.4, pace: 150, takes: 0.5 } as const,
  HURTS = { rib: 8, web: 14, thorn: 14 } as const,
  HP = 26,
  CRYSTALS = [V(0, 1, 0.25), V(0.95, 0.1, 0.35), V(-0.8, -0.15, 0.62), V(0.3, -0.75, -0.6), V(-0.35, 0.35, -0.9)].map(v => v.normalize()),
  THORN = { warn: 0.85, out: 0.14, stays: 0.9, long: 105, wide: 5 } as const;
interface Spot {
  readonly p: THREE.Vector3;
  readonly t: THREE.Vector3;
  readonly x: THREE.Vector3;
  readonly y: THREE.Vector3;
}
const spots: Spot[] = Array.from({ length: N + 1 }, (_, i) => {
  const p = line.getPointAt(i / N),
    t = line.getTangentAt(i / N).normalize(),
    x = V().crossVectors(t, V(0, 1, 0)).normalize();
  return { p, t, x, y: V().crossVectors(x, t).normalize() };
});
/** How wide the hall is at rest. */
const wide = (s: number) => 62 + 26 * smooth(70, -40, s) + 20 * smooth(HALL - 90, HALL + 20, s);
const squeeze = (s: number, t: number) => BREATH.takes * Math.max(0, Math.sin(((t - s / BREATH.pace) / BREATH.every) * TAU)) ** 3 * smooth(-20, 120, s) * smooth(HALL + 10, HALL - 70, s);
const GL_SQUEEZE = /* glsl */ `
  uniform float uBreath;
  float squeeze(float s){ return ${BREATH.takes.toFixed(2)} * pow(max(0., sin((uBreath - s / ${BREATH.pace.toFixed(1)}) / ${BREATH.every.toFixed(2)} * ${TAU.toFixed(5)})), 3.) * smoothstep(-20., 120., s) * smoothstep(${(HALL + 10).toFixed(1)}, ${(HALL - 70).toFixed(1)}, s); }
`;
/** What everything in here is lit by: the ship, the glow of the heart from far down, and the stars that drift about. */
const GL_LIGHT = /* glsl */ `
  uniform vec3 uShip, uGlow; uniform float uTime, uBeat, uFree; uniform sampler2D uFolds;
  vec3 lit(vec3 p, vec3 n, vec3 V, vec3 c, float gloss){
    vec3 a = uShip - p; float d = length(a); a /= d; vec3 b = uGlow - p; float e = length(b); b /= e;
    vec3 o = c * (vec3(.05, .04, .13) + vec3(2.6, 1.6, 1.1) * max(dot(n, a), 0.) / (1. + d * d / 1300.) + mix(vec3(1.1, .3, .9), vec3(3., 1.7, .6), uFree) * (.7 + .6 * uBeat) * (max(dot(n, b), 0.) * .8 + .2) * exp(-e / 430.));
    o += (vec3(1.3, .9, .8) * pow(max(dot(reflect(-V, n), a), 0.), 26.) / (1. + d * d / 2600.) + vec3(1., .5, .6) * pow(max(dot(reflect(-V, n), b), 0.), 18.) * exp(-e / 500.) * .6) * gloss;
    return o;
  }
  // it is lost in the dark after a while, and not quite dark either
  vec3 deep(vec3 c, vec3 p){ return mix(mix(vec3(.022, .009, .05), vec3(.1, .055, .05), uFree), c, exp(-distance(p, cameraPosition) / 380.)); }
`;

interface Web {
  readonly mesh: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  readonly s: number;
  readonly hole: THREE.Vector2;
  torn: number;
}
interface Thorn {
  readonly way: THREE.Vector3;
  t: number;
}
export interface Lamp {
  readonly at: THREE.Vector3;
  readonly home: THREE.Vector3;
  out: number;
}

export class Belly {
  readonly root = new THREE.Group();
  readonly marks: SandMark[];
  on = false;
  left = CRYSTALS.length;
  /** Seconds since the heart came free, below 0 until then. */
  free = -1;
  /** How far down the hall the ship is. */
  s = 0;
  private t = 0;
  private beat = 0;
  private readonly own = {
    uTime: TIME,
    uBreath: { value: 0 },
    uShip: { value: V() },
    uGlow: { value: HEART.at.clone() },
    uBeat: { value: 0 },
    uFree: { value: 0 },
    uFolds: { value: folds() },
    uGone: { value: CRYSTALS.map(() => 0) },
  };
  private readonly ribs: THREE.InstancedMesh;
  private readonly webs: Web[];
  private readonly gems: Prop[];
  private readonly thorns: Thorn[] = Array.from({ length: 16 }, () => ({ way: V(0, 1, 0), t: -1 }));
  private readonly spikes: THREE.InstancedMesh;
  private readonly thornT = new THREE.InstancedBufferAttribute(new Float32Array(16), 1);
  private nextThorn = 3;
  /** Stars it has eaten, to fly through. */
  readonly lamps: Lamp[] = [];
  private readonly lampAt: THREE.InstancedBufferAttribute;
  /** Black, or gold: what is over the picture on the way in and out. */
  private readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  onStar: (at: THREE.Vector3) => void = () => {};
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};

  constructor(private readonly audio: AudioEngine) {
    this.root.visible = false;
    const wall = new THREE.Mesh(this.hall(), this.flesh(false));
    wall.frustumCulled = false;
    const room = new THREE.Mesh(this.room(), this.flesh(true));
    room.frustumCulled = false;
    this.ribs = new THREE.InstancedMesh(rib(1), this.bone(), RIBS);
    this.ribs.frustumCulled = false;
    const great = new THREE.InstancedMesh(rib(0.3), this.ribs.material, 13);
    great.frustumCulled = false;
    this.root.add(wall, room, this.ribs, great);
    // the great ribs of the chamber, round the way to the middle like the staves of a barrel
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion();
    for (let i = 0; i < 13; i++) great.setMatrixAt(i, m.compose(HEART.at, q.setFromEuler(new THREE.Euler(0, Math.PI * (0.5 + (i + 2) / 16), 0)), V(ROOM * 0.99, ROOM * 0.99, ROOM * 0.99)));
    const r = seeded(19);
    this.webs = [3, 6, 9, 11, 14, 16, 18].map((k, i) => {
      const a = [0.6, 2.6, 4.4, 1.5, 5.6, 3.4, 0.2][i],
        hole = new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(17 + 10 * r()),
        s = 40 + (k + 0.5) * EVERY,
        mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), webMaterial(this.own, hole, i));
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      this.root.add(mesh);
      return { mesh, s, hole, torn: 0 };
    });
    // the way through is marked by stars that have been caught on their way down: from one hole to the next
    const holes = [{ s: 20, x: 0, y: 0 }, ...this.webs.map(w => ({ s: w.s, x: w.hole.x, y: w.hole.y })), { s: HALL + 30, x: 0, y: 0 }];
    for (let i = 0; i + 1 < holes.length; i++) {
      const [a, b] = [holes[i], holes[i + 1]];
      for (let k = 0; k < 4; k++) {
        const f = (k + 0.5) / 4,
          at = this.spot(lerp(a.s, b.s, f), lerp(a.x, b.x, smooth(0, 1, f)), lerp(a.y, b.y, smooth(0, 1, f)), V());
        this.lamps.push({ at, home: at.clone(), out: 0 });
      }
    }
    const loose = 130,
      stars = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry),
      where = new Float32Array((this.lamps.length + loose) * 4);
    this.lamps.forEach((l, i) => where.set([l.at.x, l.at.y, l.at.z, 6.5], i * 4));
    for (let i = 0; i < loose; i++) {
      const p = V(),
        a = r() * TAU;
      if (i < 70) {
        const s = r() * HALL;
        this.spot(s, Math.cos(a) * wide(s) * (0.55 + 0.35 * r()), Math.sin(a) * wide(s) * (0.55 + 0.35 * r()), p);
      } else p.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(ROOM * (0.62 + 0.33 * r())).add(HEART.at);
      where.set([p.x, p.y, p.z, -(1 + 3.4 * r() ** 3)], (this.lamps.length + i) * 4);
    }
    this.lampAt = new THREE.InstancedBufferAttribute(where, 4);
    stars.setAttribute('aAt', this.lampAt);
    stars.instanceCount = this.lamps.length + loose;
    const sky = new THREE.Mesh(stars, starMaterial());
    sky.frustumCulled = false;
    sky.renderOrder = 5;
    this.root.add(sky, this.heart());
    const gems = new PropBatch(this.root, gem(2.2, 6, 11, 5), gemMaterial(), CRYSTALS.length, { tint: true, still: false });
    this.gems = CRYSTALS.map(() => gems.add());
    this.marks = CRYSTALS.map(c => ({ kind: 'sand', role: 'boss', pos: c.clone().multiplyScalar(HEART.R + 16).add(HEART.at), vel: V(), r2: 15 * 15, alive: false, sh: 0, hp: 0, hit: 0 }));
    const spike = new THREE.ConeGeometry(1, 1, 7, 6).translate(0, 0.5, 0);
    spike.setAttribute('aT', this.thornT);
    this.spikes = new THREE.InstancedMesh(spike, this.spike(), this.thorns.length);
    this.spikes.frustumCulled = false;
    this.root.add(this.spikes);
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector4(0, 0, 0, 1) } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec4 uC; void main(){ gl_FragColor = uC; }' }),
    );
    this.shade.frustumCulled = false;
    this.shade.renderOrder = 99;
    this.root.add(this.shade);
  }
  /** A place in the hall: so far down it, and so far off the middle. */
  spot(s: number, x: number, y: number, to: THREE.Vector3) {
    const k = clamp(s / STEP, 0, N - 1e-3),
      i = Math.floor(k),
      f = k - i,
      a = spots[i],
      b = spots[i + 1];
    return to.lerpVectors(a.p, b.p, f).addScaledVector(a.x, x * (1 - f)).addScaledVector(b.x, x * f).addScaledVector(a.y, y * (1 - f)).addScaledVector(b.y, y * f);
  }

  /* ---- what it is made of ---- */
  private hall() {
    const around = 56,
      n = Math.ceil((LONG - 14) / STEP),
      pos: number[] = [],
      mid: number[] = [],
      own: number[] = [],
      idx: number[] = [],
      p = V();
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= around; j++) {
        const s = i * STEP,
          a = (j / around) * TAU,
          // between the ribs it bulges, and it is pleated all the way along
          R = wide(s) * (1 + 0.07 * Math.sin(a * 9 + Math.sin(s * 0.013) * 2) + 0.05 * Math.sin(a * 4 - s * 0.021)) + 7 * Math.abs(Math.sin(((s - 40) / EVERY) * Math.PI)) + 4;
        this.spot(s, Math.cos(a) * R, Math.sin(a) * R, p);
        pos.push(p.x, p.y, p.z);
        this.spot(s, 0, 0, p);
        mid.push(p.x, p.y, p.z);
        own.push(s, a);
        if (i === n || j === around) continue;
        const k = i * (around + 1) + j;
        idx.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
    g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  private room() {
    const g = new THREE.SphereGeometry(ROOM, 72, 48),
      p = g.attributes.position as THREE.BufferAttribute,
      n = p.count,
      mid = new Float32Array(n * 3),
      own = new Float32Array(n * 2),
      v = V(),
      door = spots[N].t.clone().negate();
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const a = Math.atan2(v.z, v.x),
        k = ROOM * (1 + 0.05 * Math.abs(Math.sin(a * 16)) + 0.02 * Math.sin(v.y * 14));
      own.set([HALL + 200 + v.y * 120, a * 3], i * 2);
      p.setXYZ(i, v.x * k + HEART.at.x, v.y * k + HEART.at.y, v.z * k + HEART.at.z);
      mid.set([HEART.at.x, HEART.at.y, HEART.at.z], i * 3);
    }
    g.setAttribute('aMid', new THREE.BufferAttribute(mid, 3));
    g.setAttribute('aOwn', new THREE.BufferAttribute(own, 2));
    // the way in
    const idx: number[] = [],
      old = g.index!;
    for (let i = 0; i < old.count; i += 3) {
      const t = [0, 1, 2].map(k => old.getX(i + k));
      if (t.some(k => v.fromBufferAttribute(p, k).sub(HEART.at).normalize().dot(door) > 0.955)) continue;
      idx.push(...t);
    }
    g.setIndex(idx);
    return g;
  }
  private flesh(room: boolean) {
    return new THREE.ShaderMaterial({
      uniforms: this.own,
      side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aMid; attribute vec2 aOwn; ${GL_SQUEEZE} varying vec3 vW, vN; varying vec2 vO; varying float vK; void main(){ float k = squeeze(aOwn.x); vec3 p = mix(position, aMid, k); vW = p; vN = normal; vO = aOwn; vK = k; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; varying vec2 vO; varying float vK; ${GL_LIGHT}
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
          ${room ? `// the far walls are half a sky\n          vec2 q = vec2(vO.y * 22., vO.x * .22), id = floor(q); float r = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5); vec2 e = fract(q) - .5 - (vec2(fract(r * 7.), fract(r * 13.)) - .5) * .7; o += mix(vec3(.9, 1.1, 2.4), vec3(2.6, 1.8, .8), fract(r * 5.)) * smoothstep(.1, .0, length(e)) * step(.72, r) * (.6 + .4 * sin(uTime * 2. + r * 40.));` : ''}
          gl_FragColor = vec4(deep(o, vW), 1.);
        }`,
    });
  }
  private bone() {
    return new THREE.ShaderMaterial({
      uniforms: this.own,
      vertexShader: 'varying vec3 vW, vN, vO; varying float vS; void main(){ vS = length(instanceMatrix[0].xyz) / 62.; vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vO = position; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN, vO; varying float vS; ${GL_LIGHT}
        void main(){
          vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float big = max(1., floor(vS + .5)), a = atan(vO.x, vO.y) * 26. * big, z = vO.z * big; vec4 q = texture2D(uFolds, vec2(a * .05, z * 2.2 + length(vO.xy) * 2.)), w = texture2D(uFolds, vec2(a * .16, z * 9.));
          vec3 c = mix(vec3(.2, .14, .2), vec3(.74, .6, .46), smoothstep(.25, .65, q.g * .6 + w.b * .4)); float gold = smoothstep(.10, .07, abs(fract(a * .125) - .5)) * smoothstep(.02, .035, abs(fract(a * .125) - .5)); c = mix(c, vec3(.9, .52, .14), gold);
          vec3 o = lit(vW, normalize(n + (w.rgb - .5) * .5), V, c, .5 + gold) + c * vec3(.16, .1, .24) + vec3(2.4, 1.3, .4) * gold * (.12 + .3 * uBeat);
          // the void has crept up them too
          float grown = q.b * .55 + w.a * .3 + .15 * q.a + .16 * smoothstep(.9, .2, vO.y * .5 + .5) - .08; o = mix(o, vec3(.02, .01, .035) * (1. + w.g) + vec3(.9, .16, 1.1) * smoothstep(.035, .0, abs(grown - .55)) * .5, smoothstep(.54, .6, grown) * (1. - uFree) * .92);
          gl_FragColor = vec4(deep(o, vW), 1.);
        }`,
    });
  }
  private spike() {
    return new THREE.ShaderMaterial({
      uniforms: this.own,
      vertexShader: 'attribute float aT; varying float vT, vY; varying vec3 vW, vN; void main(){ vec4 w = instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vT = aT; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying float vT, vY; varying vec3 vW, vN; ${GL_LIGHT} void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); float warn = smoothstep(0., ${THORN.warn.toFixed(2)}, vT) * step(vT, ${THORN.warn.toFixed(2)}); vec3 o = lit(vW, n, V, vec3(.05, .03, .08), 1.6) + vec3(1.1, .3, 1.8) * pow(1. - abs(dot(n, V)), 3.) * .8 + vec3(3.4, .5, 1.7) * (warn * (.5 + .5 * sin(vT * 40.)) + .5 * exp(-vY * 9.)); gl_FragColor = vec4(deep(o, vW), 1.); }`,
    });
  }
  /** The heart, and the crust round it in pieces, each held by the crystal nearest to it. */
  private heart() {
    const g = new THREE.Group(),
      core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(HEART.R - 9, 24),
        new THREE.ShaderMaterial({
          uniforms: this.own,
          vertexShader: 'uniform float uBeat, uTime; varying vec3 vW, vN, vP; void main(){ vec3 n = normalize(position); float lobe = sin(n.x * 4. + 1.) * sin(n.y * 3.) * .05 + abs(n.x) * -.04; vec3 p = position * (1. + lobe + uBeat * .07 * (1. + .5 * sin(n.y * 5. + uTime * 3.))); vP = n; vN = n; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `varying vec3 vW, vN, vP; uniform float uBeat, uTime, uFree; uniform sampler2D uFolds;
            void main(){ vec3 V = normalize(cameraPosition - vW); vec2 u = vec2(atan(vP.z, vP.x) * .5, vP.y * .9); vec4 a = texture2D(uFolds, u * .6 + vec2(0., uTime * .02)), b = texture2D(uFolds, u * 2.2 - vec2(uTime * .04, 0.)); float h = a.g * .6 + b.b * .4, f = max(dot(vN, V), 0.);
              vec3 c = mix(vec3(.7, .12, .05), vec3(2.7, 1.35, .35), smoothstep(.3, .66, h)); c = mix(c, vec3(4.2, 3.2, 1.9), smoothstep(.62, .8, h + uBeat * .12)); c *= .55 + .5 * f + uBeat * .7 + uFree * .6; c += vec3(2.2, 1., .3) * pow(1. - f, 2.) * .7; gl_FragColor = vec4(c, 1.); }`,
        }),
      ),
      shell = new THREE.IcosahedronGeometry(HEART.R, 5).toNonIndexed(),
      p = shell.attributes.position,
      n = p.count,
      mid = new Float32Array(n * 3),
      own = new Float32Array(n * 2),
      a = V(),
      r = seeded(3),
      // broken into plates: every small face belongs to the nearest of these
      cells = Array.from({ length: 110 }, () => V(r() - 0.5, r() - 0.5, r() - 0.5).normalize());
    const lift = cells.map(() => 1 + r() * 0.055),
      holder = cells.map(c => CRYSTALS.reduce((q, k, i) => (k.dot(c) > CRYSTALS[q].dot(c) ? i : q), 0));
    for (let i = 0; i < n; i += 3) {
      a.set(0, 0, 0);
      for (let k = 0; k < 3; k++) a.add(V().fromBufferAttribute(p, i + k));
      a.normalize();
      const c = cells.reduce((q, k, j) => (k.dot(a) > cells[q].dot(a) ? j : q), 0);
      for (let k = 0; k < 3; k++) {
        const v = V().fromBufferAttribute(p, i + k).multiplyScalar(lift[c]);
        p.setXYZ(i + k, v.x, v.y, v.z);
        mid.set([cells[c].x, cells[c].y, cells[c].z], (i + k) * 3);
        own.set([holder[c], r() * 0 + (c * 0.618) % 1], (i + k) * 2);
      }
    }
    shell.computeVertexNormals();
    shell.setAttribute('aMid', new THREE.BufferAttribute(mid, 3));
    shell.setAttribute('aOwn', new THREE.BufferAttribute(own, 2));
    const crust = new THREE.Mesh(
      shell,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `attribute vec3 aMid; attribute vec2 aOwn; uniform float uGone[${CRYSTALS.length}]; uniform float uBeat; varying vec3 vW, vN, vP; varying float vR, vG;
          void main(){ float g = max(0., uGone[int(aOwn.x + .5)] - aOwn.y * .35), k = exp(-g * .9); vec3 c = aMid * ${HEART.R.toFixed(1)}, p = c + (position - c) * smoothstep(2., .5, g); float a = g * (2. + aOwn.y * 5.), s = sin(a), d = cos(a); vec3 x = normalize(cross(aMid, vec3(.3, 1., .2))), q = p - c;
            q = q * d + cross(x, q) * s + x * dot(x, q) * (1. - d); p = c + q + aMid * (uBeat * 2.5 + (60. + 120. * aOwn.y) * (1. - k)); vP = position; vR = aOwn.y; vG = g; vN = normal * d + cross(x, normal) * s; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying vec3 vW, vN, vP; varying float vR, vG; ${GL_LIGHT} void main(){ vec3 V = normalize(cameraPosition - vW), n = normalize(vN); n *= sign(dot(n, V) + 1e-4); vec4 a = texture2D(uFolds, vP.xy * .02 + vP.z * .013), b = texture2D(uFolds, vP.yz * .07); vec3 m = normalize(n + (vec3(a.g, b.b, a.a) - .5) * .5);
          vec3 o = lit(vW, m, V, mix(vec3(.05, .03, .085), vec3(.11, .07, .17), vR), 1.8) * .6 + vec3(.4, .2, 1.1) * pow(1. - max(dot(n, V), 0.), 4.) * .6; float cr = abs(a.b - .5); o += mix(vec3(1.6, .25, 1.5), vec3(3., 1.5, .5), uBeat) * (smoothstep(.024, .004, cr) * (.7 + 1.6 * uBeat) + exp(-cr * 16.) * .3 * uBeat) + vec3(3., 1.5, .6) * smoothstep(0., .1, vG) * exp(-vG * 6.); gl_FragColor = vec4(deep(o, vW), 1.); }`,
      }),
    );
    crust.frustumCulled = false;
    g.add(core, crust);
    g.position.copy(HEART.at);
    return g;
  }

  /* ---- what goes on in there ---- */
  /** In at the top of the hall. The ship is put there, going down it. */
  enter(s: PlayerSkiff) {
    this.on = this.root.visible = true;
    this.t = this.beat = 0;
    this.left = CRYSTALS.length;
    this.free = -1;
    this.nextThorn = 2;
    this.own.uGone.value.fill(0);
    this.own.uFree.value = 0;
    for (const w of this.webs) w.torn = 0;
    for (const l of this.lamps) l.out = 0;
    for (const h of this.thorns) h.t = -1;
    this.marks.forEach(m => Object.assign(m, { hp: HP, hit: 0, alive: true }));
    this.s = 24;
    this.spot(this.s, 0, 0, s.pos);
    s.mark.copy(s.pos);
    this.update(0, s, false);
  }
  /** Where the hall opens into the chamber, for whoever has got that far already. */
  door(to: THREE.Vector3) {
    this.s = LONG;
    return to.copy(spots[N].p).addScaledVector(spots[N].t, 40);
  }
  /** Which way is down the hall from where a ship comes in. */
  get way() {
    return spots[6].t;
  }
  leave() {
    this.on = this.root.visible = false;
    for (const m of this.marks) m.alive = false;
  }
  get health() {
    return this.marks.reduce((a, m) => a + Math.max(0, m.hp), 0) / (HP * CRYSTALS.length);
  }
  /** Keeps the lens off the walls. */
  lens(at: THREE.Vector3) {
    if (this.s >= HALL - 30) {
      const d = _x.subVectors(at, HEART.at).length();
      if (d < HEART.R + 6) at.copy(HEART.at).addScaledVector(_x, (HEART.R + 6) / d);
      return;
    }
    let best = 0,
      near = Infinity;
    const i = clamp(Math.round(this.s / STEP), 0, N);
    for (let k = Math.max(0, i - 12); k <= Math.min(N, i + 2); k++) {
      const d = at.distanceToSquared(spots[k].p);
      if (d < near) [near, best] = [d, k];
    }
    const a = spots[best],
      room = wide(best * STEP) * (1 - squeeze(best * STEP, this.t)) - 5;
    _d.subVectors(at, a.p);
    const x = _d.dot(a.x),
      y = _d.dot(a.y),
      r = Math.hypot(x, y);
    if (r > room) at.addScaledVector(a.x, x * (room / r - 1)).addScaledVector(a.y, y * (room / r - 1));
  }
  hurt(c: SandMark, dmg: number) {
    const i = this.marks.indexOf(c);
    if (i < 0 || !c.alive) return false;
    c.hp -= dmg;
    c.hit = 1;
    if (c.hp > 0) return false;
    c.alive = false;
    this.left--;
    this.own.uGone.value[i] = 1e-3;
    if (!this.left) this.free = 0;
    this.onBreak(c.pos, this.left);
    return true;
  }
  update(dt: number, ship: PlayerSkiff, playing: boolean) {
    this.t += dt;
    const { own, t } = this,
      p = ship.pos,
      home = p.distanceTo(HEART.at) < ROOM * 1.02;
    own.uBreath.value = t;
    own.uShip.value.copy(p);
    // the heart beats twice and rests, faster as it comes free
    const pace = this.free >= 0 ? 0.7 : 1.5 - 0.12 * (CRYSTALS.length - this.left),
      was = this.beat;
    this.beat += dt / pace;
    if (Math.floor(this.beat) !== Math.floor(was)) this.audio.heartbeat(clamp(1.3 - p.distanceTo(HEART.at) / 1500, 0.25, 1));
    const f = this.beat % 1;
    own.uBeat.value = Math.exp(-((f - 0.06) ** 2) * 260) + 0.7 * Math.exp(-((f - 0.26) ** 2) * 200);
    if (this.free >= 0) this.free += dt;
    own.uFree.value = this.free < 0 ? 0 : smooth(0, 1.6, this.free);
    own.uGone.value.forEach((g, i) => g > 0 && (own.uGone.value[i] = g + dt));
    const m = _m,
      ribs = this.ribs;
    for (let i = 0; i < RIBS; i++) {
      const s = 40 + (i + 1) * EVERY,
        k = wide(s) * (1 - squeeze(s, t)) * 0.985,
        a = spots[Math.min(N, Math.round(s / STEP))];
      ribs.setMatrixAt(i, m.makeBasis(_x.copy(a.x).multiplyScalar(k), _y.copy(a.y).multiplyScalar(k), _z.copy(a.t).multiplyScalar(-46)).setPosition(a.p));
    }
    ribs.instanceMatrix.needsUpdate = true;
    for (const w of this.webs) {
      const k = wide(w.s) * 1.04 * (1 - squeeze(w.s, t)),
        a = spots[Math.round(w.s / STEP)],
        u = w.mesh.material.uniforms;
      w.mesh.matrixAutoUpdate = false;
      w.mesh.matrixWorldNeedsUpdate = true;
      w.mesh.matrix.makeBasis(_x.copy(a.x).multiplyScalar(k), _y.copy(a.y).multiplyScalar(k), _z.copy(a.t).negate()).setPosition(a.p);
      u.uWide.value = k;
      if (w.torn) w.torn += dt;
      u.uTorn.value = w.torn;
      w.mesh.visible = w.torn < 1.4;
    }
    this.lamps.forEach((l, i) => {
      l.out = Math.max(0, l.out - dt);
      l.at.copy(l.home).addScaledVector(_y.set(0, 1, 0), Math.sin(t * 1.3 + i) * 1.6);
      this.lampAt.setXYZW(i, l.at.x, l.at.y, l.at.z, l.out ? 0 : 6.5);
    });
    this.lampAt.needsUpdate = true;
    this.marks.forEach((c, i) => {
      const g = this.gems[i];
      c.hit = Math.max(0, c.hit - dt * 5);
      g.visible = c.hp > 0;
      const bump = 1 + own.uBeat.value * 0.03;
      c.pos.copy(CRYSTALS[i]).multiplyScalar((HEART.R + 8) * bump).add(HEART.at);
      g.position.copy(c.pos);
      g.quaternion.setFromUnitVectors(_y.set(0, 1, 0), CRYSTALS[i]);
      g.scale.setScalar(5.6 * (1 + 0.14 * c.hit));
      const k = (0.8 + 0.4 * own.uBeat.value) * (1 + 1.6 * c.hit);
      g.tint.setRGB(3 * k, 0.55 * k, 1.9 * k);
    });
    this.prick(dt, ship, playing && home);
    const dark = smooth(0.9, 0.1, t);
    this.shade.material.uniforms.uC.value.set(0, 0, 0, dark);
    this.shade.visible = dark > 0;
    if (!playing || ship.dead) return;
    const lamp = this.lamps.find(l => !l.out && l.at.distanceToSquared(p) < 13 * 13);
    if (lamp) {
      lamp.out = 99;
      this.onStar(lamp.at);
    }
    if (home && this.s > HALL - 30) {
      // the walls of the chamber
      const d = _x.subVectors(p, HEART.at).length();
      if (d > ROOM - 16 && _x.dot(spots[N].t) > -d * 0.94) this.slide(ship, _x.divideScalar(-d), d - ROOM + 16);
      if (d < ROOM - 40) this.s = LONG;
      for (const c of this.marks) {
        const e = c.hp > 0 ? _y.subVectors(p, c.pos).length() : 99;
        if (e < 13) this.slide(ship, _y.divideScalar(e || 1), 13 - e);
      }
      return;
    }
    this.held(ship);
  }
  private held(ship: PlayerSkiff) {
    // how far down it is: from where it was, a step at a time
    const p = ship.pos;
    let i = clamp(Math.round(this.s / STEP), 0, N);
    while (i < N && p.distanceToSquared(spots[i + 1].p) < p.distanceToSquared(spots[i].p)) i++;
    while (i > 0 && p.distanceToSquared(spots[i - 1].p) < p.distanceToSquared(spots[i].p)) i--;
    const a = spots[i],
      from = this.s;
    _d.subVectors(p, a.p);
    const s = i * STEP + _d.dot(a.t),
      x = _d.dot(a.x),
      y = _d.dot(a.y),
      r = Math.hypot(x, y) || 1;
    this.s = s;
    const pinch = 1 - squeeze(s, this.t),
      off = _x.copy(a.x).multiplyScalar(-x / r).addScaledVector(a.y, -y / r);
    // a rib stands out from the wall
    const k = (s - 40) / EVERY,
      nearRib = Math.abs(k - Math.round(k)) * EVERY < 5 && k > 0.5 && k < RIBS + 0.5,
      room = wide(s) * pinch - (nearRib ? 9 : 3);
    if (r > room) {
      if (nearRib && ship.vel.dot(off) < -14 && !ship.phased) this.onHurt(off, HURTS.rib);
      this.slide(ship, off, r - room);
    }
    if (s < 12) this.slide(ship, a.t, 12 - s);
    for (const w of this.webs)
      if (!w.torn && from < w.s && s >= w.s) {
        const at = w.mesh.material.uniforms.uWide.value / wide(w.s);
        if (Math.hypot(x - w.hole.x * at, y - w.hole.y * at) < HOLE * Math.max(0.62, at) + 1.5) this.audio.pierce();
        else {
          w.torn = 1e-3;
          this.audio.rend();
          if (!ship.phased) this.onHurt(_y.copy(a.t).negate(), HURTS.web);
        }
      }
  }
  /** Off a wall without losing any speed. */
  private slide(ship: PlayerSkiff, off: THREE.Vector3, by: number) {
    ship.pos.addScaledVector(off, by);
    const into = -ship.vel.dot(off),
      speed = ship.vel.length();
    if (into > 0) ship.vel.addScaledVector(off, into + 1).setLength(speed * 0.995);
  }
  /** Thorns out of the crust, where the ship is about to be. */
  private prick(dt: number, ship: PlayerSkiff, on: boolean) {
    if (on && this.free < 0 && (this.nextThorn -= dt) < 0) {
      const hard = CRYSTALS.length - this.left;
      this.nextThorn = rand(1.5, 2.1) - hard * 0.16;
      _d.copy(ship.pos).addScaledVector(ship.vel, THORN.warn + 0.25).sub(HEART.at).normalize();
      _x.crossVectors(_d, ship.vel).normalize();
      const many = 2 + hard;
      for (let i = 0; i < many; i++) {
        const h = this.thorns.find(q => q.t < 0);
        if (!h) break;
        const side = many === 1 ? 0 : (i - (many - 1) / 2) * 0.36;
        h.way.copy(_d).applyAxisAngle(_z.copy(ship.vel).normalize(), side).applyAxisAngle(_x, rand(-0.1, 0.12) + (i % 2) * 0.16);
        h.t = -i * 0.07 + 0.001;
        if (h.t < 0) h.t = 0;
      }
      this.audio.spitThorn(0);
    }
    this.thorns.forEach((h, i) => {
      const end = THORN.warn + THORN.stays + 0.35;
      if (h.t >= 0 && (h.t += dt) > end) h.t = -1;
      const u = h.t - THORN.warn,
        long = h.t < 0 ? 0 : u < 0 ? 9 * smooth(0, 0.3, h.t) : lerp(9, THORN.long, smooth(0, THORN.out, u)) * smooth(THORN.stays + 0.35, THORN.stays, u);
      if (h.t >= 0 && u >= 0 && u - dt < 0) this.audio.spitThorn(1);
      const wide = THORN.wide * (long > 0 ? 1 : 0);
      _q.setFromUnitVectors(_y.set(0, 1, 0), h.way);
      this.spikes.setMatrixAt(i, _m.compose(_x.copy(h.way).multiplyScalar(HEART.R - 6).add(HEART.at), _q, _z.set(wide || 1e-3, long || 1e-3, wide || 1e-3)));
      this.thornT.setX(i, Math.max(0, h.t));
      if (!on || long < 20) return;
      _d.subVectors(ship.pos, HEART.at);
      const along = _d.dot(h.way) - HEART.R + 6;
      if (along < 0 || along > long || ship.phased) return;
      const off = _d.addScaledVector(h.way, -_d.dot(h.way)),
        d = off.length();
      if (d < wide * (1 - along / long) + 3.2) this.onHurt(off.divideScalar(d || 1), HURTS.thorn);
    });
    this.spikes.instanceMatrix.needsUpdate = true;
    this.thornT.needsUpdate = true;
  }
}
const _x = V(),
  _y = V(),
  _z = V(),
  _d = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
/** How wide the hole in a web is, from its middle. */
const HOLE = 19;

/** One pair of ribs, 1 to the wall: from the spine over the top down either side, thinner and thinner, and open below. */
function rib(stout: number) {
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
/** The void's web across the hall: black strands drawn tight round one hole, with light along every one of them. */
const webMaterial = (own: Record<string, THREE.IUniform>, hole: THREE.Vector2, seed: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { ...own, uHole: { value: hole }, uWide: { value: 1 }, uTorn: { value: 0 } },
    vertexShader: 'varying vec2 v; varying vec3 vW; uniform float uWide; void main(){ v = position.xy * uWide; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 v; varying vec3 vW; uniform vec2 uHole; uniform float uWide, uTorn; ${GL_LIGHT}
      void main(){
        vec2 q = v - uHole * min(1., uWide / 60.); float a = atan(q.y, q.x), n = texture2D(uFolds, vec2(a * .8 + ${(seed * 0.37).toFixed(2)}, .3)).g, r = length(q), R = ${HOLE.toFixed(1)} * max(.62, min(1., uWide / 60.)) + 1.5 + (n - .4) * 3. + uTorn * 90.;
        float gone = r - R; if (gone < 0.) discard;
        float ray = abs(fract(a * 4.775 + sin(r * .06) * .25) - .5) * r * 1.3, sag = fract(a * 4.775 + sin(r * .06) * .25) - .5, ring = abs(fract(pow(r, .72) * .42 + sag * sag * 1.1) - .5) * 9., w = fwidth(r) * 1.5;
        float strand = max(smoothstep(1.1 + w, .35, ray), smoothstep(.8 + w, .2, ring)), film = texture2D(uFolds, v * .02 + uTime * .01).g;
        float edge = smoothstep(2.6 + w, .0, gone), glint = max(edge, strand * (.18 + .5 * smoothstep(.5, .7, film)));
        vec3 o = vec3(.012, .006, .024) + mix(vec3(.75, .16, 1.5), vec3(3.6, 2.1, .8), edge) * glint;
        gl_FragColor = vec4(deep(o, vW), max(strand, max(edge, .72 + .2 * film)) * smoothstep(1.3, .2, uTorn));
      }`,
  });
/** Stars: those that lead the way have a ring round them, and the rest only drift. */
const starMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME },
    vertexShader: 'attribute vec4 aAt; varying vec2 v; varying float vLead, vNear; void main(){ v = position.xy; vLead = step(0., aAt.w); vec4 m = viewMatrix * vec4(aAt.xyz, 1.); float far = -m.z; vNear = smoothstep(8., 34., far); m.xy += position.xy * abs(aAt.w) * clamp(far / 260., 1., 2.2); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying vec2 v; varying float vLead, vNear; uniform float uTime; void main(){ float r = length(v); if (r > 1.) discard; float a = abs(v.x) + abs(v.y), k = exp(-a * a * 26.) * 3.5 + vLead * smoothstep(.05, .0, abs(r - .62 - .05 * sin(uTime * 4.))) * .9 + exp(-r * 5.) * .4 * (1. - r); gl_FragColor = vec4(vec3(1.7, 1.05, .38) * k * vNear, 1.); }',
  });
