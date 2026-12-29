/* SKYHENGE GUARDIANS / air.ts
   What a world wears over it. A ball with a picture on it is a floor however good the picture is, so there is nothing to land on in the
   great one: broken decks of cloud, one under another, with towers standing out of them and the deep a long way below. The decks are
   shells painted once (orbs.ts). What rushes past is a handful of soft puffs that are always round the lens, wherever that is. */
import * as THREE from 'three';
import { TAU, clamp, damp, seeded, smooth } from './config';
import { folds } from './stream';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import type { Orb } from './orbit';
import type { V3 } from './orbs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export interface Weather {
  readonly orb: Orb;
  /** How high its air reaches. */
  readonly top: number;
  /** Cloud with the sun on it, cloud without, and by night. */
  readonly lit: V3;
  readonly shade: V3;
  readonly night: V3;
  /** Its air by day and where the sun is low. */
  readonly air: V3;
  readonly dusk: V3;
  /** Decks of cloud: how high, how much of the sky each leaves open, and how thick it is. */
  readonly decks: readonly { readonly at: number; readonly open: number; readonly thick: number; readonly turn: number }[];
  /** Between which heights the puffs hang. */
  readonly puffs: readonly [number, number];
}
const GL_LIT = /* glsl */ `
  uniform vec3 uSun, uLit, uShade, uNight, uAir, uDusk;
  // cloud, l of it lit, at a place where the sun stands s high, seen from far off through the air
  vec3 cloud(float l, float s, float far){
    float day = smoothstep(-.28, .22, s), low = smoothstep(.45, .0, abs(s - .02));
    vec3 lit = mix(uLit, uDusk * 1.15, low * .75), c = mix(uShade, lit, l) * day + uNight * (.35 + .9 * l) * (1. - day);
    vec3 air = mix(uDusk, uAir, smoothstep(.0, .4, s)) * .55 * day + uAir * .10 * (1. - day);
    return mix(c, air, 1. - exp(-far / 1100.));
  }
`;
const tones = (w: Weather) => ({ uSun: { value: SUN }, uLit: { value: V(...w.lit) }, uShade: { value: V(...w.shade) }, uNight: { value: V(...w.night) }, uAir: { value: V(...w.air) }, uDusk: { value: V(...w.dusk) } });

/** One world's decks of cloud. */
class Decks {
  readonly root = new THREE.Group();
  private readonly mats: { mat: THREE.ShaderMaterial; at: number }[] = [];
  constructor(
    readonly w: Weather,
    puff: THREE.Texture,
    cloth: THREE.Texture,
  ) {
    const { orb } = w;
    w.decks.forEach(({ at, open, thick, turn }, i) => {
      const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { ...tones(w), uPuff: { value: puff }, uFolds: { value: cloth }, uTime: TIME, uCut: { value: new THREE.Vector3(open, thick, turn) }, uFade: { value: 1 } },
          vertexShader: 'varying vec3 vW, vO; void main(){ vO = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `
            varying vec3 vW, vO; uniform samplerCube uPuff; uniform sampler2D uFolds; uniform vec3 uCut; uniform float uTime, uFade; ${GL_LIT}
            vec3 turn(vec3 d, float a){ float c = cos(a), s = sin(a); d.xz = mat2(c, s, -s, c) * d.xz; return d; }
            void main(){
              vec3 N = normalize(vO); float far = length(cameraPosition - vW);
              vec4 a = textureCube(uPuff, turn(N, uCut.z + uTime * .0011)), b = textureCube(uPuff, turn(N.yzx, uCut.z * 2. - uTime * .0007));
              float d = a.r * .72 + b.b * .42 - .07, near = smoothstep(420., 60., far), n = .5;
              if (near > 0.) { // close to, there is more to it than was painted
                vec3 e = abs(N); vec2 q = e.y > max(e.x, e.z) ? vO.xz : e.x > e.z ? vO.yz : vO.xy;
                vec4 f = texture2D(uFolds, q * .0021 + uTime * .002); n = f.g * .3 + f.b * .4 + f.a * .3; d += (n - .5) * .42 * near;
              }
              float k = smoothstep(uCut.x, uCut.x + .17, d);
              k *= uCut.y * uFade * smoothstep(10., 70., far);
              if (k < .004) discard;
              float l = clamp(.42 + (a.r - a.g) * 6.5 + (d - uCut.x) * .9 + (n - .5) * .8 * near, 0., 1.);
              gl_FragColor = vec4(cloud(l, dot(N, uSun), far), k);
            }`,
        }),
        m = new THREE.Mesh(new THREE.SphereGeometry(orb.R + at, orb.R > 600 ? 128 : 96, orb.R > 600 ? 80 : 60), mat);
      m.renderOrder = i ? 1 : 0;
      this.mats.push({ mat, at });
      this.root.add(m);
    });
    this.root.position.copy(orb.at);
  }
  /** `high` is how far up the lens is. From afar the painting alone will do, and as a deck is crossed it is no more than a line. */
  update(high: number) {
    const near = smooth(1500, 700, high);
    this.root.visible = near > 0;
    for (const { mat, at } of this.mats) mat.uniforms.uFade.value = near * smooth(0, 9, Math.abs(high - at));
  }
}

export class Airs {
  readonly root = new THREE.Group();
  /** How deep in a world's air the lens is, 0 to 1, and how hot the ship is from coming in fast. */
  deep = 0;
  heat = 0;
  /** What the sky behind everything takes from that: its colour here, and how much of it. */
  readonly veil = { value: new THREE.Vector4() };
  private readonly decks: Decks[];
  private readonly u;
  private readonly glow = { uHeat: { value: 0 }, uTime: TIME, uFolds: { value: null as THREE.Texture | null } };
  private readonly shell: THREE.Mesh;
  private was = Infinity;
  private at: Weather;

  constructor(
    readonly weathers: readonly Weather[],
    puff: THREE.Texture,
    /** Where towers of cloud stand in the first world: the foot of each, and how big it is. */
    towers: readonly { readonly foot: THREE.Vector3; readonly size: number }[],
  ) {
    this.at = weathers[0];
    const cloth = (this.glow.uFolds.value = folds());
    this.decks = weathers.map(w => new Decks(w, puff, cloth));
    for (const d of this.decks) this.root.add(d.root);
    this.u = { ...tones(this.at), uFolds: { value: cloth }, uC: { value: V() }, uR: { value: new THREE.Vector4() }, uIn: { value: 0 } };
    this.root.add(this.puffs(towers));
    this.shell = this.bow();
    this.root.add(this.shell);
  }
  private puffs(towers: readonly { readonly foot: THREE.Vector3; readonly size: number }[]) {
    const r = seeded(19),
      loose = TOUCH_DEVICE ? 54 : 90,
      C = 320,
      at: number[] = [],
      own: number[] = [],
      add = (p: THREE.Vector3, size: number, fixed: number) => {
        at.push(p.x, p.y, p.z, size);
        own.push(r() * TAU, r(), r(), fixed);
      };
    for (let i = 0; i < loose; i++) add(V(r() * C, r() * C, r() * C), 12 + 22 * r() ** 2, 0);
    const c = this.weathers[0].orb.at,
      p = V(),
      up = V(),
      x = V(),
      z = V();
    for (const { foot, size } of towers) {
      up.subVectors(foot, c).normalize();
      x.crossVectors(up, V(0.3, 1, 0.2)).normalize();
      z.crossVectors(x, up);
      const n = 8;
      for (let i = 0; i < n; i++) {
        // wide at the foot, heaped to one side, and smaller toward the top
        const h = i / (n - 1),
          a = r() * TAU,
          d = size * (0.75 - 0.6 * h) * Math.sqrt(r());
        p.copy(foot).addScaledVector(up, size * (h * 1.25 - 0.1)).addScaledVector(x, Math.cos(a) * d).addScaledVector(z, Math.sin(a) * d);
        add(p, size * (0.72 - 0.36 * h) * (0.85 + 0.3 * r()), 1);
      }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(new Float32Array(own), 4));
    g.instanceCount = at.length / 4;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: /* glsl */ `
          attribute vec4 aAt, aOwn; varying vec2 v, vQ; varying vec4 vK; uniform vec3 uC, uSun; uniform vec4 uR; uniform float uIn; varying vec3 vS;
          void main(){
            vec3 p = aAt.xyz; float k = 1.;
            if (aOwn.w < .5) { p = mod(p - cameraPosition, ${C}.) - ${C / 2}. + cameraPosition; }
            vec3 o = p - uC; float r = length(o), high = r - uR.x, far = length(p - cameraPosition), size = aAt.w;
            if (aOwn.w < .5) k = uIn * smoothstep(uR.y - 12., uR.y + 6., high) * smoothstep(uR.z, uR.z * .55, high) * smoothstep(${C / 2}., ${C / 2 - 60}., far) * smoothstep(size * .7, size * 2.4, far) * (.35 + .4 * aOwn.y);
            else k = uR.w * smoothstep(size * .5, size * 1.9, far) * smoothstep(1500., 900., far) * .95;
            float c = cos(aOwn.x), s = sin(aOwn.x);
            v = position.xy; vQ = position.xy * .2 + aOwn.yz * 7.;
            vec2 q = mat2(c, s, -s, c) * position.xy;
            vec4 m = viewMatrix * vec4(p, 1.); m.xy += q * size * (k > .01 ? 1. : 0.);
            // the sun, as the turned puff sees it
            vec3 l = mat3(viewMatrix) * uSun; vS = vec3(mat2(c, -s, s, c) * l.xy, l.z);
            vK = vec4(k, dot(o / r, uSun), far, 0.);
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 v, vQ; varying vec4 vK; varying vec3 vS; uniform sampler2D uFolds; ${GL_LIT}
          void main(){
            float r = length(v); if (r > 1.) discard;
            vec4 f = texture2D(uFolds, vQ); float n = f.r * .3 + f.g * .34 + f.b * .24 + f.a * .12;
            float d = (1. - r) * .8 + (n - .5) * 2.1 + .06, a = smoothstep(.12, .55, d) * vK.x * smoothstep(1., .8, r);
            if (a < .004) discard;
            vec3 N = normalize(vec3(v + (f.gb - .5) * .9, .55 + .5 * (1. - r)));
            gl_FragColor = vec4(cloud(clamp(.42 + .6 * dot(N, vS) + (n - .5) * .7, 0., 1.), vK.y, vK.z), a);
          }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 2;
    return m;
  }
  /** Air that glows where the ship pushes into it. */
  private bow() {
    const line = Array.from({ length: 15 }, (_, i) => new THREE.Vector2(Math.sqrt(i / 14), 6 - 13 * (i / 14) ** 1.3)),
      m = new THREE.Mesh(
        new THREE.LatheGeometry(line, 36).rotateX(Math.PI / 2).scale(7.4, 2.7, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: this.glow,
          vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.); vF = abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); gl_Position = projectionMatrix * m; }',
          fragmentShader: /* glsl */ `
            varying vec2 vU; varying float vF; uniform float uHeat, uTime; uniform sampler2D uFolds;
            void main(){
              float u = vU.x, y = vU.y, n = texture2D(uFolds, vec2(u * 2., y * .5 - uTime * 1.9)).g * .6 + texture2D(uFolds, vec2(u * 3., y * .8 - uTime * 3.1)).b * .4;
              float k = pow(1. - vF, 1.6) * smoothstep(1., .3, y) * smoothstep(.0, .1, y) * .5 * smoothstep(.25, .75, n + .35 * uHeat);
              gl_FragColor = vec4(mix(vec3(2.4, .5, .12), vec3(3., 1.7, .7), n * smoothstep(.6, .1, y)) * k * uHeat, 1.);
            }`,
        }),
      );
    m.frustumCulled = false;
    m.renderOrder = 4;
    return m;
  }
  /** True for the moment the ship meets a world's air at speed. */
  update(dt: number, lens: THREE.Vector3, ship: THREE.Vector3, vel: THREE.Vector3, up: THREE.Vector3) {
    let best = Infinity;
    this.weathers.forEach((w, i) => {
      const high = lens.distanceTo(w.orb.at) - w.orb.R;
      this.decks[i].update(high);
      if (high / w.top < best) {
        best = high / w.top;
        this.at = w;
      }
    });
    const { at: w, u } = this,
      s = _a.subVectors(lens, w.orb.at).normalize().dot(SUN),
      day = smooth(-0.25, 0.25, s);
    this.deep = smooth(1, 0.12, best);
    u.uC.value.copy(w.orb.at);
    u.uR.value.set(w.orb.R, w.puffs[0], w.puffs[1], w === this.weathers[0] ? smooth(1500, 900, best * w.top) : 0);
    u.uIn.value = smooth(1, 0.5, best);
    for (const [k, v] of [['uLit', w.lit], ['uShade', w.shade], ['uNight', w.night], ['uAir', w.air], ['uDusk', w.dusk]] as const) u[k].value.set(...v);
    const low = smooth(0.4, 0, Math.abs(s)) * 0.7;
    this.veil.value.set(0, 0, 0, this.deep * (0.25 + 0.45 * day));
    [w.air, w.dusk].forEach((c, i) => {
      const k = (i ? low : 1 - low) * day * 0.1 * this.deep;
      this.veil.value.x += c[0] * k;
      this.veil.value.y += c[1] * k;
      this.veil.value.z += c[2] * k;
    });
    // hot where the air begins, and only at speed; it cools a little after
    const high = ship.distanceTo(w.orb.at) - w.orb.R,
      speed = vel.length(),
      to = smooth(w.top * 1.25, w.top * 0.8, high) * smooth(w.top * 0.12, w.top * 0.4, high) * smooth(60, 130, speed),
      met = this.was >= w.top && high < w.top && speed > 60;
    this.was = high;
    this.heat = damp(this.heat, to, to > this.heat ? 6 : 2.2, dt);
    this.glow.uHeat.value = clamp(this.heat * 1.1, 0, 1);
    this.shell.visible = this.heat > 0.02;
    if (this.shell.visible) {
      this.shell.position.copy(ship);
      _a.copy(vel).normalize();
      _x.crossVectors(up, _a).normalize();
      this.shell.quaternion.setFromRotationMatrix(_m.makeBasis(_x, _y.crossVectors(_a, _x), _a));
    }
    return met;
  }
  begin() {
    this.was = 0;
    this.heat = this.deep = 0;
  }
}
const _a = V(),
  _x = V(),
  _y = V(),
  _m = new THREE.Matrix4();
