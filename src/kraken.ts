/* SKYHENGE GUARDIANS / kraken.ts
   The octopus of Icehenge, taken by the void. Under the ice it is a shadow: it swims hind end first, in strokes, with its arms drawn out behind it and its eyes turned up.
   Out of the ice it shows only some of itself (`hold`): a head in the snow, a few arms, or one that comes down. Once it has broken through it is there whole. Its arms are bent in the shader along a few points each (`bones`), which are all that is worked out here, so the shadow and the
   beast are the same shape.
   Its own space is upright: the mantle up along y, the eyes toward z. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, smooth, wrapAngle } from './config';
import { GL_AIRY, SEA, SHADE } from './icelook';
import { Mould, noise } from './icework';
import { SUN, TIME } from './textures';
import type { Air } from './icelook';
import type { Fn, Hard } from './icework';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ARMS = 8,
  BONES = 20,
  /** How long an arm is, and how thick where it begins. */
  LONG = 270,
  THICK = 15;
const sun = `vec3(${SUN.toArray().map(v => v.toFixed(5)).join(',')})`;

/** A spot on an arm: `s` along it from 0 to 1, `a` round it. `uBones` has a row of middles for each arm, and above those a row of which way its suckers face. */
const GL_ARM = /* glsl */ `
  uniform sampler2D uBones;
  vec3 bone(float i, float arm, float row){ return texelFetch(uBones, ivec2(int(clamp(i, 0., ${BONES - 1}.)), int(arm) + int(row) * ${ARMS}), 0).xyz; }
  vec3 through(float s, float arm, float row, out vec3 way){
    float q = s * ${BONES - 1}., i = min(floor(q), ${BONES - 2}.), t = q - i; vec3 a = bone(i - 1., arm, row), b = bone(i, arm, row), c = bone(i + 1., arm, row), d = bone(i + 2., arm, row);
    if (i < .5) a = b * 2. - c; vec3 m = (c - a) * .5, n = (d - b) * .5; float t2 = t * t, t3 = t2 * t; way = (6. * t2 - 6. * t) * (b - c) + (3. * t2 - 4. * t + 1.) * m + (3. * t2 - 2. * t) * n;
    return (2. * t3 - 3. * t2 + 1.) * b + (t3 - 2. * t2 + t) * m + (3. * t2 - 2. * t3) * c + (t3 - t2) * n;
  }
  float fat(float s){ return ${THICK.toFixed(1)} * pow(max(1. - s, 0.), .78) * (1. - .05 * sin(s * 40.)) + .7; }
  void framed(float s, float arm, out vec3 p, out vec3 T, out vec3 U, out vec3 B){ vec3 w, x; p = through(s, arm, 0., w); U = through(s, arm, 1., x); T = normalize(w + 1e-5); U = normalize(U - T * dot(U, T) + 1e-5); B = cross(T, U); }
`;
/** Black, wet skin with the void's light in its cracks, and violet along every edge. */
const GL_SKIN = /* glsl */ `
  uniform sampler2D uPage, uTilt; uniform float uTime, uFury; uniform vec4 uShip;
  vec3 skinned(vec4 a, vec4 b, vec3 N, vec3 V, vec3 o, float under, float open){
    float F = 1. - clamp(dot(N, V), 0., 1.), where = smoothstep(.44, .60, a.r);
    vec3 c = mix(vec3(.010, .007, .022), vec3(.050, .030, .088), b.r * b.r * 1.7); c = mix(c, vec3(.13, .07, .17), under * .8);
    vec3 up = mix(vec3(.10, .16, .24), vec3(.48, .50, .66), N.y * .5 + .5) * open; c *= .5 + 2.6 * up + vec3(1.5, .7, .4) * max(dot(N, ${sun}), 0.) * open;
    vec3 R = reflect(-V, N); R.y = abs(R.y); c += skyAt(R, 3.) * (.05 + .55 * F * F * F) * open; c += vec3(1.2, .5, .25) * pow(max(dot(R, ${sun}), 0.), 40.) * .5 * open;
    c += vec3(.16, .12, .42) * pow(F, 3.2) * .7;
    float beat = .72 + .28 * sin(uTime * 2.3 + o.y * .05), v = (a.g * 1.1 + b.g * .5 * where) * where * (1. - under); c += vec3(2.9, .30, 1.6) * v * beat * (.85 + uFury) + vec3(.34, .03, .24) * where * smoothstep(.3, .7, b.r) * .35;
    c *= mix(.55, 1., smoothstep(${(SEA - 2).toFixed(1)}, ${(SEA + 22).toFixed(1)}, o.y));
    return c;
  }
`;
const flat = (vertexShader: string, uniforms: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: 'void main(){ gl_FragColor = vec4(1., 0., 0., 1.); }', side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });

/** The head, which all of it hangs from. */
const head = (): { lo: [number, number, number]; hi: [number, number, number]; cell: number; f: Fn } => {
  type Cone = [number, number, number, number, number, number, number, number, number];
  // from, to, how thick at each, and how softly it runs into the rest
  const parts: Cone[] = [
    [0, -46, 0, 0, 18, 2, 74, 40, 20],
    [0, 18, 2, 0, 48, 0, 40, 32, 16],
    [0, 48, 0, 0, 70, -6, 32, 33, 16],
    [0, 70, -6, 0, 100, -26, 33, 43, 18],
    [0, 100, -26, 3, 132, -50, 43, 45, 18],
    [3, 132, -50, 7, 160, -78, 45, 30, 18],
    [7, 160, -78, 10, 178, -100, 30, 12, 14],
  ];
  for (const k of [-1, 1]) {
    parts.push([25 * k, 62, 22, 25 * k, 62.1, 22, 15, 15, 9], [20 * k, 80, 16, 37 * k, 108, 16, 8, 1.5, 8], [30 * k, 70, 10, 54 * k, 84, 4, 6, 1.2, 7], [11 * k, 90, 10, 18 * k, 116, 8, 6, 1.2, 7]);
    // folds that run down from the head into the arms
    parts.push([18 * k, 46, 20, 44 * k, -10, 40, 9, 14, 12], [30 * k, 50, 2, 62 * k, -10, 10, 9, 14, 12], [24 * k, 50, -18, 46 * k, -10, -42, 9, 14, 12]);
  }
  const f: Fn = (x, y, z) => {
    let d = 1e3;
    for (const [ax, ay, az, bx, by, bz, r1, r2, k] of parts) {
      const ex = bx - ax,
        ey = by - ay,
        ez = bz - az,
        t = clamp(((x - ax) * ex + (y - ay) * ey + (z - az) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1),
        e = Math.hypot(x - ax - ex * t, y - ay - ey * t, z - az - ez * t) - lerp(r1, r2, t),
        h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    if (d < 12 && d > -12) d += (noise(x * 0.06, y * 0.06, z * 0.06) - 0.5) * 6 + (noise(x * 0.17, y * 0.17, z * 0.17) - 0.5) * 2.4;
    for (const k of [-1, 1]) d = Math.max(d, 13.2 - Math.hypot(x - 26 * k, y - 62, z - 27.5));
    return d;
  };
  return { lo: [-84, -44, -124], hi: [84, 190, 78], cell: 3.1, f };
};
export const EYES = [V(-25.6, 62, 24.5), V(25.6, 62, 24.5)] as const;

export class Kraken implements Hard {
  /** What is seen once it is out. */
  readonly root = new THREE.Group();
  /** Where it is, and where it is going while it is under the ice. */
  readonly at = V();
  readonly vel = V();
  /** What can be flown into, once it is out. */
  readonly mid = V();
  readonly reach = 300;
  get on() {
    return this.up > 0.15 || (this.as === 'strike' && this.rise > 0.4);
  }
  /** Shows some of it: where (its foot, on the sea or on the bed), which way it looks, how large. `rise` then brings it up. */
  hold(as: 'whole' | 'arms' | 'strike', at: THREE.Vector3, face: number, size = 1) {
    this.as = as;
    this.stand.copy(at);
    this.face = face;
    this.size = size;
    this.rise = this.swing = this.shown = 0;
    for (const p of this.parts) p.visible = as === 'whole';
    for (const e of this.eyes) e.visible = as === 'whole';
  }
  hide() {
    this.as = 'shadow';
    this.rise = this.shown = 0;
    this.vel.set(0, 0, 0);
    this.root.visible = false;
    for (const p of [...this.parts, ...this.eyes]) p.visible = true;
  }
  private body!: Mould;
  readonly goal = V();
  /** How fast it may go. */
  pace = 90;
  /** 0 is under the ice, 1 all the way out. */
  up = 0;
  /** 0 is swimming, 1 lying in wait with its arms spread. */
  spread = 0;
  /** How open its eyes are, and how hard the light in its skin beats. */
  lids = 1;
  fury = 0;
  /** How much of a shadow there is. */
  shown = 0;
  /** What of it shows over the ice, or down in the water, while it is not out yet: nothing, its head far off in the snow, only arms, or one arm that comes down across the
      way (`swing`: 0 is straight up, 1 flat on the ice). `hold` says where. */
  as: 'shadow' | 'whole' | 'arms' | 'strike' = 'shadow';
  readonly stand = V();
  face = 0;
  size = 1;
  rise = 0;
  swing = 0;
  private parts: THREE.Object3D[] = [];
  /** Which way it faces once it is out, and how far it leans that way. */
  yaw = 0;
  private stroke = 0;
  private heading = 0;
  private readonly trail: THREE.Vector3[] = Array.from({ length: 100 }, () => V());
  private readonly data = new Float32Array(BONES * ARMS * 2 * 4);
  private readonly bones = new THREE.DataTexture(this.data, BONES, ARMS * 2, THREE.RGBAFormat, THREE.FloatType);
  private readonly u = { uBones: { value: this.bones as THREE.Texture }, uFury: { value: 0 } };
  /** What its shadow is drawn from. */
  private readonly below = new THREE.Scene();
  private readonly over = new THREE.OrthographicCamera(-SHADE / 2, SHADE / 2, SHADE / 2, -SHADE / 2, 1, 900);
  private readonly lie = new THREE.Group();
  private readonly gleam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly eyes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly look = V(0, 0, 1);

  constructor(private readonly air: Air) {
    this.root.visible = false;
  }
  *raise(): Making<void> {
    const { air, u, root } = this,
      body = (this.body = yield* Mould.cast(head(), [1])),
      uniforms = { ...air.u, ...u },
      bodyM = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: 'attribute vec2 aIce; varying vec3 vP, vL, vN, vO; varying float vA; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vP = position; vL = normal; vN = mat3(modelMatrix) * normal; vO = w.xyz; vA = aIce.x; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vP, vL, vN, vO; varying float vA; ${GL_AIRY} ${GL_SKIN}
          vec4 laid(vec3 w, float s){ return texture2D(uPage, vP.zy * s) * w.x + texture2D(uPage, vP.xz * s + .37) * w.y + texture2D(uPage, vP.xy * s + .71) * w.z; }
          void main(){ vec3 w = pow(abs(vL), vec3(4.)); w /= w.x + w.y + w.z; vec4 a = laid(w, .0105), b = laid(w, .031); vec2 t = (texture2D(uTilt, vP.zy * .031) * w.x + texture2D(uTilt, vP.xy * .031 + .71) * (w.y + w.z)).xy - .5;
            vec3 V = normalize(cameraPosition - vO), N = normalize(vN); N = normalize(N - (normalize(cross(vec3(0., 1., 0.), N) + 1e-4) * t.x + vec3(0., 1., 0.) * t.y) * .9); gl_FragColor = vec4(hazed(skinned(a, b, N, V, vO, 0., .25 + .75 * clamp(vA, 0., 1.)), vO), 1.); }`,
      });
    this.parts.push(new THREE.Mesh(body.shapes[0], bodyM));
    root.add(this.parts[0]);
    yield;
    // one arm, drawn eight times
    const tube = (rings: number, sides: number) => {
        const g = new THREE.InstancedBufferGeometry(),
          p: number[] = [],
          idx: number[] = [];
        for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) p.push((i / rings) ** 0.92, j / sides, 0);
        for (let i = 0; i < rings; i++)
          for (let j = 0; j < sides; j++) {
            const a = i * (sides + 1) + j,
              b = a + sides + 1;
            idx.push(a, b, a + 1, a + 1, b, b + 1);
          }
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute('aArm', new THREE.InstancedBufferAttribute(new Float32Array(ARMS).map((_, i) => i), 1));
        g.setIndex(idx);
        g.instanceCount = ARMS;
        return g;
      },
      armed = /* glsl */ `attribute float aArm; ${GL_ARM} vec3 skin(out vec3 n, out float und){ float a = position.y * ${TAU.toFixed(6)}, c = cos(a), q = sin(a), r = fat(position.x); vec3 p, T, U, B; framed(position.x, aArm, p, T, U, B); n = normalize(U * c * (c > 0. ? 1.15 : 1.) + B * q); und = c; return p + (U * c * (c > 0. ? .84 : 1.) + B * q * 1.04) * r; }`,
      fine = tube(84, 16);
    const arms = new THREE.Mesh(
      fine,
      new THREE.ShaderMaterial({
        uniforms,
        side: THREE.DoubleSide,
        vertexShader: `${armed} varying vec3 vN, vO; varying vec2 vU; varying float vC; void main(){ vec3 n; float c; vec4 w = modelMatrix * vec4(skin(n, c), 1.); vN = mat3(modelMatrix) * n; vO = w.xyz; vU = vec2(position.x * 2.7 + aArm * .31, position.y); vC = c; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN, vO; varying vec2 vU; varying float vC; ${GL_AIRY} ${GL_SKIN}
          void main(){ vec4 a = texture2D(uPage, vU), b = texture2D(uPage, vU * vec2(3., 1.) + .4); vec2 t = texture2D(uTilt, vU * vec2(3., 1.) + .4).xy - .5; vec3 V = normalize(cameraPosition - vO), N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = N; vec3 q = normalize(cross(N, vec3(.3, .9, .2))); N = normalize(N - (q * t.x + cross(N, q) * t.y) * .9);
            gl_FragColor = vec4(hazed(skinned(a, b, N, V, vO, smoothstep(.35, .8, vC), 1.), vO), 1.); }`,
      }),
    );
    arms.frustumCulled = false;
    root.add(arms);
    // suckers, in two rows, smaller and smaller
    const cup = new THREE.InstancedBufferGeometry(),
      lathe = new THREE.LatheGeometry([[0.2, 0.02], [0.55, 0.06], [0.8, 0.42], [1, 0.46], [1.06, 0.1], [0.9, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 10),
      on: number[] = [];
    cup.setAttribute('position', lathe.attributes.position);
    cup.setAttribute('normal', lathe.attributes.normal);
    cup.setIndex(lathe.index);
    for (let i = 0; i < ARMS; i++)
      for (const k of [-1, 1]) {
        let s = 0.2 + (k > 0 ? 0.012 : 0);
        while (s < 0.975) {
          on.push(i, s, k);
          s += Math.max(0.0075, ((THICK * (1 - s) ** 0.78 + 0.7) * 0.86) / LONG);
        }
      }
    cup.setAttribute('aOn', new THREE.InstancedBufferAttribute(new Float32Array(on), 3));
    cup.instanceCount = on.length / 3;
    const cups = new THREE.Mesh(
      cup,
      new THREE.ShaderMaterial({
        uniforms,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec3 aOn; ${GL_ARM} varying vec3 vN, vO; varying float vR;
          void main(){ vec3 p, T, U, B; framed(aOn.y, aOn.x, p, T, U, B); float r = fat(aOn.y), k = .52 * aOn.z; vec3 n = normalize(U * cos(k) + B * sin(k)), x = T, y = cross(n, T); p += (U * cos(k) * .84 + B * sin(k)) * r; vec3 q = position * r * .40;
            vec4 w = modelMatrix * vec4(p + x * q.x + n * q.y + y * q.z, 1.); vN = mat3(modelMatrix) * (x * normal.x + n * normal.y + y * normal.z); vO = w.xyz; vR = length(position.xz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN, vO; varying float vR; ${GL_AIRY} uniform float uTime;
          void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; vec3 c = mix(vec3(.03, .012, .05), vec3(.26, .13, .36), smoothstep(.3, .8, vR)) * (.6 + .9 * max(N.y * .5 + .5, 0.)); c += vec3(1.4, .14, .9) * smoothstep(.6, .0, vR) * (.35 + .2 * sin(uTime * 2.3 + vO.y * .05)) + skyAt(reflect(-V, N), 3.) * .10;
            gl_FragColor = vec4(hazed(c, vO), 1.); }`,
      }),
    );
    cups.frustumCulled = false;
    root.add(cups);
    yield;
    for (const at of EYES) {
      const e = new THREE.Mesh(
        new THREE.SphereGeometry(11.6, 28, 20),
        new THREE.ShaderMaterial({
          uniforms: { ...air.u, uLook: { value: V(0, 0, 1) }, uLids: { value: 1 } },
          vertexShader: 'varying vec3 vP, vN, vO; void main(){ vP = normal; vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `
            varying vec3 vP, vN, vO; uniform vec3 uLook; uniform float uLids, uTime; uniform sampler2D uPage; ${GL_AIRY}
            void main(){ vec3 f = normalize(uLook), x = normalize(cross(vec3(0., 1., 0.), f)), y = cross(f, x), p = normalize(vP); vec2 q = vec2(dot(p, x), dot(p, y)); float a = acos(clamp(dot(p, f), -1., 1.)), th = atan(q.y, q.x);
              float pu = length(vec2(max(abs(q.x) - .44, 0.), q.y)) - .145, fib = texture2D(uPage, vec2(th / 6.28318 * 3., a * .35)).r; vec3 c = mix(vec3(1.5, .09, .72), vec3(3.9, 1.1, 2.7), smoothstep(.22, .0, pu)) * (.2 + 1.3 * fib * fib * 1.6);
              c *= smoothstep(.0, .035, pu) * (1. - smoothstep(.84, .93, a)); float lid = abs(p.y * 1.02) - 1.02 * uLids; if (lid > 0.) c = vec3(.03, .016, .06) + vec3(.5, .05, .3) * smoothstep(.05, .0, lid) * .6;
              vec3 N = normalize(vN), V = normalize(cameraPosition - vO), R = reflect(-V, N); R.y = abs(R.y); c += skyAt(R, 1.) * (.04 + .5 * pow(1. - max(dot(N, V), 0.), 4.)) + vec3(1.6, .8, .5) * pow(max(dot(R, ${sun}), 0.), 120.); gl_FragColor = vec4(hazed(c, vO), 1.); }`,
        }),
      );
      e.position.copy(at);
      this.eyes.push(e);
      root.add(e);
    }
    // its shadow
    const dark = new THREE.Mesh(body.shapes[0], flat('void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', {})),
      darkArms = new THREE.Mesh(tube(44, 6), flat(`${armed} void main(){ vec3 n; float c; gl_Position = projectionMatrix * modelViewMatrix * vec4(skin(n, c), 1.); }`, u));
    dark.frustumCulled = darkArms.frustumCulled = false;
    this.lie.add(dark);
    for (const at of EYES) {
      const g = new THREE.Mesh(
        new THREE.CircleGeometry(23, 24),
        new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 } }, vertexShader: 'varying vec2 v; void main(){ v = position.xy / 23.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float uK; void main(){ float r = length(v), bar = smoothstep(.06, .26, length(vec2(max(abs(v.x) - .34, 0.), v.y * 1.5))); gl_FragColor = vec4(0., pow(max(1. - r, 0.), 1.3) * 1.25 * (.25 + .75 * bar) * uK * smoothstep(uK + .2, uK - .1, abs(v.y)), 0., 1.); }' }),
      );
      g.position.copy(at).add(V(0, 0, 14));
      g.renderOrder = 2;
      g.frustumCulled = false;
      this.gleam.push(g);
      this.lie.add(g);
    }
    this.below.add(this.lie, darkArms);
    this.over.up.set(0, 0, -1);
    this.bones.needsUpdate = true;
  }
  /** Puts it under the ice somewhere, headed some way (0 is toward -z). */
  float(at: THREE.Vector3, yaw: number) {
    this.at.copy(at).setY(SEA - 40);
    this.goal.copy(this.at);
    this.heading = yaw;
    this.vel.set(-Math.sin(yaw) * 40, 0, -Math.cos(yaw) * 40);
    this.trail.forEach((p, i) => p.copy(this.at).add(_a.set(Math.sin(yaw) * i * 4, 0, Math.cos(yaw) * i * 4)));
    this.up = this.spread = this.fury = 0;
    this.hide();
    this.lids = 1;
  }
  /** On its way to `goal`, in strokes: its arms open, and then sweep together and drive it on. */
  private swim(dt: number) {
    const to = _a.subVectors(this.goal, this.at).setY(0),
      far = to.length(),
      want = Math.min(this.pace, far * 1.1);
    this.stroke += dt * (0.42 + this.pace * 0.0035);
    const drive = 0.55 + 0.9 * smooth(0.35, 0.55, this.stroke % 1) * smooth(1.05, 0.6, this.stroke % 1);
    if (far > 6) {
      const turn = wrapAngle(Math.atan2(-to.x, -to.z) - this.heading);
      this.heading += clamp(turn * 2.4, -2.2, 2.2) * dt * smooth(4, 60, far);
    }
    const v = damp(this.vel.length(), want * drive, 2.2, dt);
    this.vel.set(-Math.sin(this.heading) * v, 0, -Math.cos(this.heading) * v);
    // and it drifts sideways to where it means to be, which at speed is not seen
    this.at.addScaledVector(this.vel, dt).addScaledVector(to, 0.35 * dt);
    while (this.trail[0].distanceTo(this.at) > 4) {
      const p = this.trail.pop()!;
      p.copy(this.trail[0]).add(_b.subVectors(this.at, this.trail[0]).setLength(4));
      this.trail.unshift(p);
    }
  }
  private put(arm: number, i: number, p: THREE.Vector3, up: THREE.Vector3) {
    const o = (arm * BONES + i) * 4,
      q = ((ARMS + arm) * BONES + i) * 4;
    p.toArray(this.data, o);
    up.toArray(this.data, q);
  }
  /** Behind it as it swims, or spread out all round while it waits. In the world. */
  private under(t: number) {
    const open = 0.5 - 0.5 * Math.cos(((this.stroke % 1) ** 0.7) * TAU),
      k = smooth(0, 1, this.spread),
      fx = -Math.sin(this.heading),
      fz = -Math.cos(this.heading);
    for (let a = 0; a < ARMS; a++) {
      const side = (a - 3.5) / 3.5,
        ang = ((a + 0.5) / ARMS) * TAU;
      for (let i = 0; i < BONES; i++) {
        const u = i / (BONES - 1),
          d = u * LONG;
        // along the way it has come, which bends it round every corner
        const j = Math.min(98, d / 4 + 4),
          n = Math.floor(j);
        _p.lerpVectors(this.trail[n], this.trail[n + 1], j - n);
        _d.subVectors(this.trail[Math.max(0, n - 2)], this.trail[Math.min(99, n + 2)]).normalize();
        const lag = 0.5 - 0.5 * Math.cos((((this.stroke - u * 0.32 + 10) % 1) ** 0.7) * TAU),
          wide = side * (26 + 62 * lag * smooth(0, 0.35, u) * (1 - u * 0.35)) + Math.sin(d * 0.035 - t * 2.6 + a * 1.7) * 9 * u;
        _p.x += -_d.z * wide;
        _p.z += _d.x * wide;
        if (k > 0) {
          const r = 24 + d * 0.72,
            w = ang + this.heading + Math.sin(t * 0.5 + a) * 0.16 * u + u * u * (a % 2 ? 1.5 : -1.3) + Math.sin(d * 0.022 - t * 0.9 + a * 2) * 0.13 * u;
          _q.set(this.at.x + Math.cos(w) * r, _p.y, this.at.z + Math.sin(w) * r);
          _p.lerp(_q, k);
        }
        _p.y = SEA - 60;
        this.put(a, i, _p, UP);
      }
    }
    void open;
    this.lie.position.copy(this.at).setY(SEA - 90);
    // hind end first, on its back, with its eyes up
    _m.makeBasis(_a.set(-fz, 0, fx), _b.set(fx, 0, fz), _d.set(0, 1, 0));
    this.lie.quaternion.setFromRotationMatrix(_m);
    this.lie.position.addScaledVector(_b, 10 - 70 * k);
    this.gleam.forEach(g => (g.material.uniforms.uK.value = this.lids));
  }
  /** Standing out of the sea. In its own space. */
  private risen(t: number, k = this.up) {
    for (let a = 0; a < ARMS; a++) {
      const ang = ((a + 0.5) / ARMS) * TAU + Math.PI / 2, // none right in front
        front = Math.cos(ang - Math.PI / 2), // 1 toward the one it looks at
        ex = Math.cos(ang),
        ez = Math.sin(ang),
        late = clamp(k * 1.5 - 0.06 * ((a * 3) % ARMS), 0, 1),
        long = (LONG / (BONES - 1)) * (0.25 + 0.75 * smooth(0, 1, late)),
        w = t * 0.62 + a * 1.9;
      _p.set(ex * 34, -70 + 62 * smooth(0, 0.6, late), ez * 34);
      // out first, then up, and its end rolled in: the ones in front stay low and wide
      let lean = 0.95 + 0.5 * Math.max(0, front) + Math.sin(w) * 0.1,
        twist = 0;
      const curl = (a % 3 === 0 ? -1 : 1) * (2.3 + 0.9 * Math.sin(w * 0.7 + 1)),
        straight = 1 - late;
      for (let i = 0; i < BONES; i++) {
        const u = i / (BONES - 1),
          side = Math.sin(lean),
          c = Math.cos(twist),
          s = Math.sin(twist);
        _d.set((ex * c - ez * s) * side, Math.cos(lean), (ez * c + ex * s) * side);
        // the suckers are on the inside of the curl
        _b.set((ex * c - ez * s) * Math.cos(lean), -side, (ez * c + ex * s) * Math.cos(lean)).multiplyScalar(curl > 0 ? 1 : -1);
        this.put(a, i, _p, _b);
        _p.addScaledVector(_d, long);
        const bend = u < 0.45 ? -1.9 * (0.75 - 0.35 * Math.max(0, front)) : curl * 1.9 * smooth(0.4, 0.95, u);
        lean += ((bend + 0.55 * Math.sin(w * 1.3 - u * 7)) * (1 - 0.75 * straight)) / (BONES - 1) * 1.55;
        twist += (0.5 * Math.sin(w * 0.8 - u * 4 + a)) / (BONES - 1);
      }
    }
  }
  /** One arm stands up out of the sea, and comes down along +z of its own space. The others stay below. */
  private struck(t: number) {
    const long = LONG / (BONES - 1);
    for (let a = 0; a < ARMS; a++) {
      _p.set(0, a ? -160 : -34, 0);
      for (let i = 0; i < BONES; i++) {
        const u = i / (BONES - 1),
          // its end hangs back as it swings, and rolls in while it waits
          k = clamp(this.swing * 1.25 - u * 0.25 * (1 - this.swing), 0, 1),
          lean = lerp(-0.16 - 0.25 * u + 2.5 * smooth(0.5, 1, u) + 0.12 * Math.sin(t * 2.1 - u * 5), Math.PI / 2 + 0.05 - 0.2 * smooth(0.06, 0, u), k * k * (3 - 2 * k)),
          side = 0.1 * Math.sin(t * 1.4 - u * 4) * (1 - k);
        _d.set(side, Math.cos(lean), Math.sin(lean)).normalize();
        _b.set(0, -Math.sin(lean), Math.cos(lean));
        this.put(a, i, _p, _b);
        if (!a) _p.addScaledVector(_d, long);
      }
    }
  }
  /** Some of it, where `hold` has put it. */
  private held(t: number, see: THREE.Vector3) {
    const { root, stand, size, as } = this,
      k = smooth(0, 1, this.rise),
      deep = as === 'whole' ? 205 : as === 'arms' ? 215 : 190;
    root.visible = this.rise > 0;
    this.at.copy(stand);
    this.mid.copy(stand).setY(stand.y + 60);
    root.position.set(stand.x, stand.y - (as === 'arms' ? 92 * size : 0) - deep * size * (1 - k), stand.z);
    root.rotation.set(0.05 * Math.sin(t * 0.53), this.face, 0.045 * Math.sin(t * 0.41 + 1), 'YXZ');
    root.scale.setScalar(size);
    if (as === 'strike') {
      root.rotation.set(0, this.face, 0);
      this.struck(t);
    } else this.risen(t, as === 'arms' ? 1 : 0.8 + 0.2 * k);
    root.updateMatrixWorld();
    this.stare(see, 1);
  }
  private stare(see: THREE.Vector3, k: number) {
    this.eyes.forEach(e => {
      _a.copy(see);
      e.worldToLocal(_a).normalize();
      _a.z = Math.max(_a.z, 0.55);
      this.look.lerp(_a.normalize(), k).normalize();
      e.material.uniforms.uLook.value.copy(this.look);
      e.material.uniforms.uLids.value = this.lids;
    });
  }
  update(dt: number, see: THREE.Vector3) {
    const t = TIME.value,
      up = this.up > 0;
    this.mid.copy(this.at).setY(SEA + 40);
    if (!up && this.as !== 'shadow') this.held(t, see);
    else if (up) {
      this.root.visible = true;
      const k = smooth(0, 1, this.up),
        to = Math.atan2(see.x - this.at.x, see.z - this.at.z);
      this.yaw += clamp(wrapAngle(to - this.yaw) * 0.9, -0.5, 0.5) * dt;
      this.root.position.set(this.at.x, SEA - 205 * (1 - k) + 9 * Math.sin(Math.min(this.up, 1) * Math.PI) + Math.sin(t * 0.8) * 2.6, this.at.z);
      this.root.rotation.set(0.05 * Math.sin(t * 0.53) + 0.06 * k, this.yaw, 0.045 * Math.sin(t * 0.41 + 1), 'YXZ');
      // it breathes
      const b = 1 + 0.02 * Math.sin(t * 1.25);
      this.root.scale.set(b, 1 + 0.012 * Math.sin(t * 1.25 + 2), b);
      this.risen(t);
      this.root.updateMatrixWorld();
      this.stare(see, 1 - Math.exp(-3 * dt));
    } else {
      this.swim(dt);
      this.under(t);
    }
    this.u.uFury.value = this.fury;
    this.bones.needsUpdate = true;
    this.air.u.uUnderAt.value.set(this.at.x, this.at.z, up || this.as !== 'shadow' ? 0 : this.shown);
  }
  /** How far off its skin is. Leaves the nearest spot in the middle of whatever that belongs to in `_near`, in its own space. */
  private nearest(p: THREE.Vector3) {
    this.root.worldToLocal(_in.copy(p));
    let d = this.as === 'strike' && !this.up ? 1e3 : this.body.far(_in.x, _in.y, _in.z);
    this.arm = -1;
    const { data } = this;
    for (let a = 0; a < ARMS; a++)
      for (let i = 0; i < BONES - 1; i++) {
        const o = (a * BONES + i) * 4,
          bx = data[o + 4] - data[o],
          by = data[o + 5] - data[o + 1],
          bz = data[o + 6] - data[o + 2],
          k = clamp(((_in.x - data[o]) * bx + (_in.y - data[o + 1]) * by + (_in.z - data[o + 2]) * bz) / (bx * bx + by * by + bz * bz || 1), 0, 1),
          e = Math.hypot(_in.x - data[o] - bx * k, _in.y - data[o + 1] - by * k, _in.z - data[o + 2] - bz * k) - THICK * Math.max(0, 1 - (i + k) / (BONES - 1)) ** 0.78 - 0.7;
        if (e < d) {
          d = e;
          this.arm = a;
          _near.set(data[o] + bx * k, data[o + 1] + by * k, data[o + 2] + bz * k);
        }
      }
    return d;
  }
  private arm = -1;
  far(p: THREE.Vector3) {
    return this.nearest(p) * (this.up > 0 ? 1 : this.size);
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    this.nearest(p);
    if (this.arm < 0) this.body.out(_in.x, _in.y, _in.z, to);
    else to.subVectors(_in, _near).normalize();
    return to.transformDirection(this.root.matrixWorld);
  }
  /** Draws its shadow. */
  draw(gl: THREE.WebGLRenderer) {
    if (this.up > 0 || this.shown < 0.01) return;
    const was = gl.getRenderTarget(),
      { over } = this;
    over.position.set(this.at.x, SEA + 300, this.at.z);
    over.lookAt(this.at.x, SEA, this.at.z);
    // (so that up in the picture is toward +z, as the ice reads it)
    over.top = -SHADE / 2;
    over.bottom = SHADE / 2;
    over.updateProjectionMatrix();
    over.updateMatrixWorld();
    gl.setRenderTarget(this.air.under);
    gl.setClearColor(0, 0);
    gl.clear();
    gl.render(this.below, over);
    gl.setRenderTarget(was);
  }
}
const _in = V(),
  _near = V(),
  UP = V(0, 1, 0),
  _a = V(),
  _b = V(),
  _d = V(),
  _p = V(),
  _q = V(),
  _m = new THREE.Matrix4();
