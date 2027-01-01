/* SKYHENGE GUARDIANS / garden.ts
   What makes the awake world a living one: woods with trees as tall as towers, water that falls from the hills, birds in flocks over them, and seeds that glow and drift in
   the air wherever a ship is. The graphics card moves all of it, so that it costs the game nothing. The light on all of that world is here too. */
import * as THREE from 'three';
import { TAU, rand, seeded, smooth } from './config';
import { Cascades } from './cascades';
import { GLOBE } from './globe';
import { CROWN, grove, leafHue } from './grove';
import { petals } from './petals';
import { GL_LIGHT } from './soil';
import { leafSheet } from './leaves';
import { Shed } from './shed';
import { tors } from './tors';
import { TOUCH_DEVICE } from './touch';
import { Verge } from './verge';
import type { Blight } from './blight';
import type { Lump } from './deep';
import type { Globe } from './globe';
import type { Making } from './making';
import type { V3 } from './orbs';
import type { Scatter } from './scatter';
import type { Chart } from './soil';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FLOCKS = 3, // few of them: the sky over so small a world is soon full
  BIRDS = 13;

export class Garden {
  readonly root = new THREE.Group();
  readonly cascades = new Cascades();
  private readonly scattered: Scatter[] = [];
  private verge?: Verge;
  /** The trees, by kind, and what comes off them. */
  private woods: readonly Scatter[] = [];
  readonly shed: Shed;
  private owed = 0;
  constructor(
    private readonly globe: Globe,
    private readonly light: Record<string, THREE.IUniform>,
  ) {
    this.shed = new Shed(light);
    this.root.add(this.shed.mesh);
  }
  /** Where something stands that nothing may grow into. */
  readonly taken: { readonly n: THREE.Vector3; readonly r: number }[] = [];
  *springs(chart: Chart): Making<void> {
    yield* this.cascades.raise(this.root, this.globe, chart, this.light);
  }
  private blight!: Blight;
  *raise(blight: Blight, chart: Chart, lumps: Lump[]): Making<void> {
    const { root, globe, light } = this;
    this.blight = blight;
    const free = (n: THREE.Vector3, pad: number) => !this.cascades.at(n, pad) && !this.taken.some(t => t.n.distanceToSquared(n) < ((t.r + pad) / GLOBE.R) ** 2);
    this.woods = yield* grove(root, globe, blight, chart, light, free);
    this.scattered.push(...this.woods, ...(yield* tors(root, globe, blight, chart, light, lumps, this.cascades.rocks, free)), yield* petals(root, globe, blight, chart, light, free));
    this.verge = new Verge(root, globe, blight, free, { ...light, uLeaves: { value: leafSheet() } });
    this.flocks();
    this.seeds();
  }
  /** Only what can be seen from the lens is drawn. `eye` and `way` are the world's own, and `wide` the cosine of how far to the side it sees. */
  look(eye: THREE.Vector3, way: THREE.Vector3, wide: number) {
    for (const s of this.scattered) s.update(eye, way, wide);
    this.verge?.update(eye, way, wide);
  }
  /** A ship at `p` goes at `vel`, both the world's own. Says how deep it is in the crown of a tree, 0 to 1, and has the leaves fly. */
  brush(dt: number, p: THREE.Vector3, vel: THREE.Vector3) {
    this.shed.update();
    let most = 0,
      hue: V3 | null = null;
    for (const [kind, wide] of CROWN.entries())
      for (const s of this.woods[kind]?.spots ?? []) {
        if (Math.abs(s.at.x - p.x) > 45 || s.at.distanceToSquared(p) > (s.size * 1.1) ** 2 || (s.sore >= 0 && this.blight.sores[s.sore].t < 0)) continue;
        const up = _up.copy(s.at).normalize(),
          y = _off.subVectors(p, s.at).dot(up) / s.size,
          out = _off.addScaledVector(up, -y * s.size).length() / s.size,
          deep = smooth(0.25, 0.42, y) * smooth(1.06, 0.92, y) * smooth(wide * 1.1, wide * 0.7, out);
        if (deep > most) [most, hue] = [deep, leafHue(s.a, s.b)];
      }
    if (!hue || most < 0.05) return 0;
    const speed = vel.length();
    this.owed += dt * most * (16 + speed * 2.2);
    for (; this.owed > 1; this.owed--) {
      const v = () => rand(-1, 1) * (3 + speed * 0.12),
        k = rand(0.25, 0.85),
        back = rand(0, speed * 0.05);
      this.shed.let(p.x - vel.x * 0.05 + rand(-5, 5) - (vel.x / (speed || 1)) * back, p.y - vel.y * 0.05 + rand(-5, 5), p.z - vel.z * 0.05 + rand(-5, 5), vel.x * k + v(), vel.y * k + v(), vel.z * k + v(), hue);
    }
    return most;
  }
  /** Birds of light in flocks, each flock on a wide round of its own over the hills, that open out as a ship comes through. */
  private flocks() {
    const n = FLOCKS * BIRDS,
      g = new THREE.InstancedBufferGeometry(),
      own = new Float32Array(n * 4),
      turn = new Float32Array(n * 4),
      r = seeded(91),
      q = new THREE.Quaternion();
    // two wings and a body, nose to +z
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.1, 0, 0, -0.5, -1, 0, -0.15, 0, 0, 1.1, 1, 0, -0.15, 0, 0, -0.5, -1, 0, -0.15, 0, 0, -0.5, -2.1, 0, -0.9, 1, 0, -0.15, 2.1, 0, -0.9, 0, 0, -0.5, 0, 0, -0.4, -0.35, 0, -1.5, 0.35, 0, -1.5], 3));
    for (let f = 0, i = 0; f < FLOCKS; f++) {
      const way = q.setFromUnitVectors(V(0, 1, 0), V(r() - 0.5, (r() - 0.5) * 1.6, r() - 0.5).normalize()).clone(),
        start = r() * TAU,
        fast = (r() < 0.5 ? -1 : 1) * (0.05 + 0.025 * r());
      for (let b = 0; b < BIRDS; b++, i++) {
        own.set([start - Math.sign(fast) * (Math.abs(b - BIRDS / 2) * 0.012 + r() * 0.03), fast, (b - BIRDS / 2) * 7 + (r() - 0.5) * 9, r()], i * 4);
        turn.set(way.toArray(), i * 4);
      }
    }
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.setAttribute('turn', new THREE.InstancedBufferAttribute(turn, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.light,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 own, turn; varying vec3 vP, vW; varying float vT, vI; uniform vec3 uWaker, uHome; uniform float uTime;
          vec3 by(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
          void main(){
            float a = own.x + own.y * uTime, up1 = ${(GLOBE.R + 122).toFixed(1)} + 14. * sin(uTime * .21 + own.x * 1.7) + 7. * sin(uTime * .9 + own.w * 40.);
            vec3 out1 = by(turn, vec3(cos(a), 0., sin(a))), go = by(turn, vec3(-sin(a), 0., cos(a))) * sign(own.y), side = cross(out1, go), at = normalize(out1 * ${GLOBE.R.toFixed(1)} + side * own.z) * up1;
            vec3 off = at + uHome - uWaker; float near = length(off); at += off / max(near, 1.) * smoothstep(95., 10., near) * 55.;
            float beat = uTime * (6. + own.w * 2.) + own.w * 60., soar = smoothstep(-.3, .5, sin(uTime * .35 + own.w * 9.)); vec3 p = position;
            p.y += abs(p.x) * (sin(beat - abs(p.x) * .8) * mix(.55, .12, soar) + .18);
            float big = 3.4 + 1.6 * own.w; vT = abs(position.x) / 2.1; vI = own.w; vP = at + (side * p.x + out1 * p.y + go * p.z) * big;
            vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying vec3 vP, vW; varying float vT, vI; ${GL_LIGHT} void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); vec3 l = lamp(vP, n, 0.) + lamp(vP, -n, 0.); gl_FragColor = vec4(aired(mix(vec3(.62, .60, .66), vec3(.95, .55, .22), smoothstep(.5, 1., vT)) * l * .8 + mix(vec3(.2, .7, .9), vec3(1.5, .8, .3), vT) * (.12 + .5 * vT * vT), vW, 0.), 1.); }`,
      }),
    );
    m.frustumCulled = false;
    this.root.add(m);
  }
  /** Seeds in the air: a box full of them goes along with whoever looks, and there are none but near the ground. */
  private seeds() {
    const n = TOUCH_DEVICE ? 420 : 800,
      box = 300,
      g = new THREE.InstancedBufferGeometry(),
      own = new Float32Array(n * 4),
      r = seeded(31);
    for (let i = 0; i < own.length; i++) own[i] = r();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.light,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 own; varying vec2 v; varying vec4 vC; uniform vec3 uWaker, uHome, uSun; uniform float uTime;
          void main(){
            vec3 eye = cameraPosition - uHome, p = own.xyz * ${box.toFixed(1)} + vec3(sin(uTime * .31 + own.w * 50.), sin(uTime * .23 + own.x * 50.), cos(uTime * .27 + own.y * 50.)) * 9. + normalize(eye + 1e-3) * uTime * (1. + 2. * own.w);
            p = mod(p - eye + ${(box / 2).toFixed(1)}, ${box.toFixed(1)}) - ${(box / 2).toFixed(1)}; float far = length(p); p += eye; // round whoever looks
            float r = length(p), high = r - ${GLOBE.R.toFixed(1)}, day = smoothstep(-.2, .3, dot(p / r, uSun)); vec3 off = p + uHome - uWaker; p += normalize(off) * smoothstep(40., 5., length(off)) * 14.;
            float k = smoothstep(130., 60., high) * smoothstep(-40., -10., high) * smoothstep(${(box / 2).toFixed(1)}, ${(box / 3).toFixed(1)}, far) * smoothstep(4., 16., far) * (.55 + .45 * sin(uTime * (1. + own.w) + own.z * 60.));
            v = position.xy; vC = vec4(mix(vec3(.5, 2., 1.5), vec3(2.6, 1.5, .6), step(.45, own.w)) * mix(1., .6, day), k);
            vec4 m = modelViewMatrix * vec4(p, 1.); m.xy += position.xy * max(.5 + .5 * own.w, far * .0022); gl_Position = k > .01 ? projectionMatrix * m : vec4(2., 2., 2., 1.); }`,
        fragmentShader: 'varying vec2 v; varying vec4 vC; void main(){ float r = length(v), k = smoothstep(1., .0, r); gl_FragColor = vec4(vC.rgb * (k * k * .6 + smoothstep(.35, .1, r)) * vC.a, 1.); }',
      }),
    );
    m.renderOrder = 3;
    m.frustumCulled = false;
    this.root.add(m);
  }
}
const _up = V(),
  _off = V();
