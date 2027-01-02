/* SKYHENGE GUARDIANS / kraken.ts
   The octopus of Icehenge, taken by the void. Under the ice it is a shadow: it swims hind end first, in strokes, with its arms drawn out behind it and its eyes turned up.
   Before it breaks through nobody sees more of it than its arms, one or a few at a time, which tentacles.ts moves (`lend`). Once it has broken through it is there whole. Its arms are bent in the
   shader along a few points each (`bones`), which are all that is worked out here, so the shadow and the beast are the same shape.
   How it holds them (`pose`) only says where each of those points ought to be. They are heavy, and get there in their own time (`flow`): where they grow they obey, and their ends come after. So
   nothing has to lead from one way of holding them to the next. beast.ts says what it does, and when.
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
export const ARMS = 8,
  BONES = 20,
  /** How long an arm is, and how thick where it begins. */
  LONG = 270,
  THICK = 15;
/** How large it is in its fight, to how it was made. */
export const BULK = 0.62;
/** How it holds its arms: up and out as it stands in the hole it has made, hauling itself over the ice with them, streaming after it as it goes through the air or the water, or wide open. */
export type Pose = 'rise' | 'haul' | 'trail' | 'open';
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
/** What it can look like once it is free, each dark, in between, pale, and its rings. The first is its own; the others are what it takes on from the reef. */
export const TONES = {
  own: [[0.34, 0.016, 0.05], [0.84, 0.085, 0.12], [1, 0.42, 0.36], [0.04, 0.62, 2.3]],
  coral: [[0.16, 0.05, 0.34], [0.52, 0.2, 0.78], [1, 0.62, 0.86], [2.1, 1.5, 0.25]],
  sand: [[0.3, 0.24, 0.16], [0.72, 0.64, 0.48], [0.98, 0.94, 0.8], [0.1, 0.5, 0.56]],
  blue: [[0.01, 0.09, 0.2], [0.03, 0.4, 0.52], [0.5, 0.95, 0.86], [0.5, 1.9, 1.5]],
} as const;
export type Tone = keyof typeof TONES;
/** Black, wet skin with the void's light in its cracks, and violet along every edge. Under that it is another animal: `free` is how much of that there is, and `q` runs over the skin
    in steps as wide as its blue rings. `uSkin`: how much ink covers it, how far it has taken on the look of the ice, how brightly its rings burn, and how hot the sun is on it. */
const GL_SKIN = /* glsl */ `
  uniform sampler2D uPage, uTilt; uniform float uTime, uFury; uniform vec4 uSkin;
  float hS(vec2 p){ p = fract(p * vec2(.1031, .1130) + .117); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.71); }
  // x is the ring, y what is dark about it
  vec2 ringed(vec2 q){ vec2 c = floor(q); float h = hS(c), R = .17 + .13 * fract(h * 7.1); q = fract(q) - .5 - (vec2(h, fract(h * 17.3)) - .5) * .30; float d = abs(length(q * vec2(1., 1. + .25 * h)) - R); return vec2(smoothstep(.060, .018, d), smoothstep(.20, .03, d)) * step(.12, h); }
  // its colours go over from the first four of uTone to the others, from between its eyes outward and in blotches, as far as uShift.w
  uniform vec3 uTone[8]; uniform vec4 uShift;
  vec3 alive(vec4 a, vec4 b, vec3 N, vec3 V, vec3 o, float F, vec2 ring, float under){
    float far = length(o - uShift.xyz) * ${(1 / 130).toFixed(5)} + (a.g - .4) * .5 + (b.r - .5) * .4, k = smoothstep(0., .22, uShift.w * 2.4 - .5 - far), edge = k * (1. - k) * 4.;
    vec3 deep = mix(uTone[0], uTone[4], k), mid = mix(uTone[1], uTone[5], k), pale = mix(uTone[2], uTone[6], k);
    vec3 c = mix(deep, mid, smoothstep(.30, .58, a.r)); c = mix(c, pale, smoothstep(.52, .78, b.r) * .5); c = mix(c, deep * .35, ring.y * .8); c = mix(c, mix(pale, vec3(1., .93, .86), .55), under * .9); c = mix(c, pale * 1.25, edge * .6);
    vec3 l = mix(vec3(.30, .40, .46), vec3(.78, .86, .92), N.y * .5 + .5) + vec3(1.12, .94, .74) * max(dot(N, ${sun}), 0.); c *= l; c += pale * pow(F, 3.) * .26;
    return c + mix(uTone[3], uTone[7], k) * ring.x * (1. - under) * (.75 + .35 * sin(uTime * 1.7 + a.g * 9.) + uSkin.z);
  }
  vec3 skinned(vec4 a, vec4 b, vec3 N, vec3 V, vec3 o, float under, float open, float free, vec2 q, float hot){
    float F = 1. - clamp(dot(N, V), 0., 1.), where = smoothstep(.44, .60, a.r); vec2 ring = ringed(q);
    vec3 c = mix(vec3(.010, .007, .022), vec3(.050, .030, .088), b.r * b.r * 1.7); c = mix(c, vec3(.13, .07, .17), under * .8);
    vec3 up = mix(vec3(.10, .16, .24), vec3(.48, .50, .66), N.y * .5 + .5) * open; c *= .5 + 2.6 * up + vec3(1.5, .7, .4) * max(dot(N, ${sun}), 0.) * open;
    vec3 R = reflect(-V, N); R.y = abs(R.y); c += skyAt(R, 3.) * (.05 + .55 * F * F * F) * open; c += vec3(1.2, .5, .25) * pow(max(dot(R, ${sun}), 0.), 40.) * .5 * open;
    c += vec3(.16, .12, .42) * pow(F, 3.2) * .7;
    float beat = .72 + .28 * sin(uTime * 2.3 + o.y * .05), v = (a.g * 1.1 + b.g * .5 * where) * where * (1. - under); c += vec3(2.9, .30, 1.6) * v * beat * (.85 + uFury) + vec3(.34, .03, .24) * where * smoothstep(.3, .7, b.r) * .35;
    c = mix(c, vec3(.004, .003, .009) + skyAt(R, 2.) * (.03 + .65 * F * F * F) * open + vec3(.20, .12, .46) * pow(F, 3.) * .5, uSkin.x);
    c += vec3(.03, .55, 2.5) * ring.x * (1. - under) * uSkin.z + (vec3(2.6, 1.3, .5) * smoothstep(.45, .75, b.r) + vec3(.9, .42, .2)) * uSkin.w * (.3 + .7 * max(N.y, 0.));
    c *= mix(.55, 1., smoothstep(${(SEA - 2).toFixed(1)}, ${(SEA + 22).toFixed(1)}, o.y));
    // an arm that is about to strike lights up from where it grows to its end
    c += (vec3(3.4, .42, 1.7) * (v * 1.6 + .10 * F) + vec3(.10, .9, 3.2) * ring.x * (1. - under)) * hot;
    if (free > .001) c = mix(c, alive(a, b, N, V, o, F, ring, under), free);
    // the ice behind it, near enough
    if (uSkin.y > .001) { float n = texture2D(uPage, vec2(o.x + o.z * .6, o.y) * .0125).r, g = texture2D(uPage, vec2(o.x - o.z * .4, o.y * 1.3) * .031).g; vec3 ice = mix(vec3(.13, .30, .36), vec3(.74, .80, .86), smoothstep(.30, .62, n + N.y * .34)) * (.72 + .34 * N.y) + vec3(.3, .42, .46) * g * .5; c = mix(c, ice + vec3(.03, .55, 2.5) * ring.x * uSkin.z * .6, uSkin.y * (1. - .30 * F * F)); }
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
    return this.up > 0.15;
  }
  /** It is too far off in the free sea for anybody to see it, and not drawn. */
  away = false;
  /** Shows `n` of its arms and nothing else of it. Where they are is for whoever asked to say, with `put`, in the space of `root`. */
  lend(n: number) {
    this.lent = n;
    if (this.up > 0) {
      // it looks on, sunk to its eyes, while arms of its own are somewhere else
      this.root.visible = true;
      for (const p of [this.parts[0], ...this.eyes]) p.visible = true;
      return this.count(n);
    }
    this.root.visible = n > 0;
    for (const p of [this.parts[0], ...this.eyes]) p.visible = !n;
    this.count(n || ARMS);
  }
  /** Where arms that were lent are counted from, and how large they are. */
  loan(at: THREE.Vector3, size: number) {
    if (this.up > 0) return void this.from.compose(at, _w.identity(), _a.setScalar(size));
    this.root.position.copy(at);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.setScalar(size);
  }
  private readonly from = new THREE.Matrix4();
  /** What is drawn of its arms, in a place of its own. */
  private readonly grasp = new THREE.Group();
  /** 0 is standing, 1 sunk to its eyes with its arms gone. */
  low = 0;
  /** How far the void has gone from it: out from between its eyes, in metres, and along each of its arms, 0 to 1. */
  freed = -20;
  /** Its own size again, which is half of what the void made of it, and on its way through the water, hind end first, along `way`. */
  bulk = 1;
  loose = false;
  /** Swimming: which way its eyes are, as far as the way it goes lets them be. */
  readonly face = V(0, 1, 0);
  readonly way = V(0, 0, -1);
  readonly mine = new Float32Array(ARMS);
  /** Ink on it, how far it looks like the ice, its rings, and the sun on it. */
  readonly skin = new THREE.Vector4();
  /** What an arm is reaching for, in the world, how much of it does, how high it goes over on the way, whether it strikes just now, and how far its end is wound round that, along `way`.
      With `line` it is not after a place but held out some way: `az` round, `el` up, and bent up by `bend` more toward its end, `long` of its whole length. `hot` is how brightly it is lit, and `quick` how promptly it obeys. */
  readonly reaches = Array.from({ length: ARMS }, () => ({ k: 0, to: V(), over: 60, hard: false, hug: 0, way: V(0, 0, -1), line: false, az: 0, el: 0, bend: 0, long: 1, hot: 0, quick: 1 }));
  pose: Pose = 'rise';
  /** How high it is held over the sea, unless it stands where it broke out. */
  high = 0;
  /** Which way its mantle is to point. */
  readonly lean = V(0, 1, 0);
  /** Which way it is to face, or null for whoever it looks at, and how fast it may turn there. Its eyes follow somebody long before the rest of it does. */
  facing: number | null = null;
  spin = 0.5;
  private turning = 0;
  /** Which arms it holds up, like snakes: how far each is, and is to be. */
  readonly lift = new Float32Array(ARMS);
  readonly perk = new Float32Array(ARMS);
  /** How fast it goes: where its arms are set down and which way they stream depend on that. */
  readonly go = V();
  /** It has set an arm down somewhere. */
  onStep: (at: THREE.Vector3, far: number) => void = () => {};
  readonly tilt = V(0, 1, 0);
  private readonly tilting = V();
  /** How far the top of its mantle hangs behind, and how far it is swollen. */
  private readonly soft = new THREE.Vector4(0, 0, 0, 0);
  private readonly softV = V();
  private readonly wasGo = V();
  swell = 0;
  private readonly feet = Array.from({ length: ARMS }, () => ({ at: V(), from: V(), to: V(), t: 1, set: false }));
  /** Where its bones are, in the world, and how fast they go. */
  private readonly x = new Float32Array(BONES * ARMS * 3);
  private readonly dx = new Float32Array(BONES * ARMS * 3);
  /** Which way its suckers look at each bone, in the world. */
  private readonly nx = new Float32Array(BONES * ARMS * 3);
  private limp = true;
  mild = false;
  private count(n: number) {
    this.arms.instanceCount = n;
    this.cups.instanceCount = (this.cupsAll / ARMS) * n;
    this.web.visible = !this.lent;
  }
  private lent = 0;
  private arms!: THREE.InstancedBufferGeometry;
  private cups!: THREE.InstancedBufferGeometry;
  private cupsAll = 0;
  private readonly web = new THREE.Group();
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
  private parts: THREE.Object3D[] = [];
  /** Which way it faces once it is out, and how far it leans that way. */
  yaw = 0;
  private stroke = 0;
  private heading = 0;
  private readonly trail: THREE.Vector3[] = Array.from({ length: 100 }, () => V());
  private readonly data = new Float32Array(BONES * ARMS * 2 * 4);
  private readonly bones = new THREE.DataTexture(this.data, BONES, ARMS * 2, THREE.RGBAFormat, THREE.FloatType);
  private readonly u = { uBones: { value: this.bones as THREE.Texture }, uFury: { value: 0 }, uSkin: { value: this.skin }, uFreed: { value: -20 }, uSoft: { value: this.soft }, uTone: { value: Array.from({ length: 8 }, () => V()) }, uShift: { value: new THREE.Vector4() } };
  /** Where its bones were a moment ago, in the world. */
  private readonly were = new Float32Array(BONES * ARMS * 3);
  private paced = 0;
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
        // (it is open below, where its arms come out, and one can look in there when it swims)
        side: THREE.DoubleSide,
        vertexShader: 'attribute vec2 aIce; varying vec3 vP, vL, vN, vO; varying float vA; uniform vec4 uSoft; void main(){ vec3 p = position; float k = smoothstep(74., 190., p.y); p.xz += uSoft.xy * k * k; p.xz *= 1. - .30 * uSoft.w * smoothstep(34., -44., p.y); p = mix(p, vec3(0., 124., -44.) + (p - vec3(0., 124., -44.)) * vec3(1. + uSoft.z, 1. - uSoft.z * .7, 1. + uSoft.z), smoothstep(70., 110., p.y)); vec4 w = modelMatrix * vec4(p, 1.); vP = position; vL = normal; vN = mat3(modelMatrix) * normal; vO = w.xyz; vA = aIce.x; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vP, vL, vN, vO; varying float vA; uniform float uFreed; ${GL_AIRY} ${GL_SKIN}
          vec4 laid(vec3 w, float s){ return texture2D(uPage, vP.zy * s) * w.x + texture2D(uPage, vP.xz * s + .37) * w.y + texture2D(uPage, vP.xy * s + .71) * w.z; }
          void main(){ vec3 w = pow(abs(vL), vec3(4.)); w /= w.x + w.y + w.z; vec4 a = laid(w, .0105), b = laid(w, .031); vec2 t = (texture2D(uTilt, vP.zy * .031) * w.x + texture2D(uTilt, vP.xy * .031 + .71) * (w.y + w.z)).xy - .5;
            vec3 V = normalize(cameraPosition - vO), N = normalize(vN); if (!gl_FrontFacing) N = -N; N = normalize(N - (normalize(cross(vec3(0., 1., 0.), N) + 1e-4) * t.x + vec3(0., 1., 0.) * t.y) * .9); float free = smoothstep(uFreed + 8., uFreed - 8., length(vP - vec3(0., 92., 26.)) + (a.r - .5) * 40.); vec2 q = w.z > max(w.x, w.y) ? vP.xy : w.x > w.y ? vP.zy + 7.3 : vP.xz + 31.; gl_FragColor = vec4(hazed(skinned(a, b, N, V, vO, 0., .25 + .75 * clamp(vA, 0., 1.), free, q * .062, 0.), vO), 1.); }`,
      });
    this.parts.push(new THREE.Mesh(body.shapes[0], bodyM));
    root.add(this.parts[0]);
    yield;
    // one arm, drawn eight times
    const sheet = (rings: number, sides: number) => {
      const g = tube(rings, sides),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, Math.floor(i / (sides + 1)) / (rings / 2) - 1);
      return g;
    };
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
    this.arms = fine;
    const arms = new THREE.Mesh(
      fine,
      new THREE.ShaderMaterial({
        uniforms,
        side: THREE.DoubleSide,
        vertexShader: `${armed} varying vec3 vN, vO; varying vec2 vU; varying float vC, vF, vH; void main(){ ivec2 at = ivec2(int(position.x * ${BONES - 1}. + .5), int(aArm)); vF = texelFetch(uBones, at, 0).w; vH = texelFetch(uBones, at + ivec2(0, ${ARMS}), 0).w; vec3 n; float c; vec4 w = modelMatrix * vec4(skin(n, c), 1.); vN = mat3(modelMatrix) * n; vO = w.xyz; vU = vec2(position.x * 2.7 + aArm * .31, position.y); vC = c; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN, vO; varying vec2 vU; varying float vC, vF, vH; ${GL_AIRY} ${GL_SKIN}
          void main(){ vec4 a = texture2D(uPage, vU), b = texture2D(uPage, vU * vec2(3., 1.) + .4); vec2 t = texture2D(uTilt, vU * vec2(3., 1.) + .4).xy - .5; vec3 V = normalize(cameraPosition - vO), N = normalize(vN); if (dot(N, V) < 0. && !gl_FrontFacing) N = N; vec3 q = normalize(cross(N, vec3(.3, .9, .2))); N = normalize(N - (q * t.x + cross(N, q) * t.y) * .9);
            gl_FragColor = vec4(hazed(skinned(a, b, N, V, vO, smoothstep(.35, .8, vC), 1., clamp(vF, 0., 1.), vec2(vU.x * 6.5, vU.y * 5.), vH), vO), 1.); }`,
      }),
    );
    arms.frustumCulled = false;
    root.add(this.grasp);
    this.grasp.add(arms);
    // suckers, in two rows, smaller and smaller
    const cup = new THREE.InstancedBufferGeometry(),
      lathe = new THREE.LatheGeometry([[0, 0.2], [0.5, 0.2], [0.76, 0.46], [0.98, 0.5], [1.06, 0.14], [0.9, -0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 14),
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
    this.cups = cup;
    this.cupsAll = cup.instanceCount = on.length / 3;
    const cups = new THREE.Mesh(
      cup,
      new THREE.ShaderMaterial({
        uniforms,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec3 aOn; ${GL_ARM} varying vec3 vN, vO; varying float vR, vF;
          void main(){ vF = texelFetch(uBones, ivec2(int(aOn.y * ${BONES - 1}. + .5), int(aOn.x)), 0).w; vec3 p, T, U, B; framed(aOn.y, aOn.x, p, T, U, B); float r = fat(aOn.y), k = .52 * aOn.z; vec3 n = normalize(U * cos(k) + B * sin(k)), x = T, y = cross(n, T); p += (U * cos(k) * .84 + B * sin(k)) * r; vec3 q = position * r * .40;
            vec4 w = modelMatrix * vec4(p + x * q.x + n * q.y + y * q.z, 1.); vN = mat3(modelMatrix) * (x * normal.x + n * normal.y + y * normal.z); vO = w.xyz; vR = length(position.xz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vN, vO; varying float vR, vF; ${GL_AIRY} uniform float uTime; uniform vec4 uSkin;
          void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; vec3 c = mix(vec3(.03, .012, .05), vec3(.26, .13, .36), smoothstep(.3, .8, vR)) * (.6 + .9 * max(N.y * .5 + .5, 0.)); c += vec3(1.4, .14, .9) * smoothstep(.6, .0, vR) * (.35 + .2 * sin(uTime * 2.3 + vO.y * .05)) + skyAt(reflect(-V, N), 3.) * .10; c *= 1. - .8 * uSkin.x;
            c = mix(c, mix(vec3(.66, .30, .28), vec3(1., .88, .80), smoothstep(.3, .8, vR)) * (.5 + .6 * max(N.y * .5 + .5, 0.)), clamp(vF, 0., 1.)); c = mix(c, vec3(.62, .70, .76) * (.7 + .3 * N.y), uSkin.y * .9);
            gl_FragColor = vec4(hazed(c, vO), 1.); }`,
      }),
    );
    cups.frustumCulled = false;
    this.grasp.add(cups);
    yield;
    // the skin between one arm and the next, and under all of it where they meet, its beak
    const WEB = 0.34,
      web = new THREE.Mesh(
        sheet(18, 10),
        new THREE.ShaderMaterial({
          uniforms,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            attribute float aArm; ${GL_ARM} varying vec3 vN, vU, vO; varying vec2 vP; varying float vF;
            // \`s\` from -1 in the middle over 0 where the arms grow to 1 at its edge, which hangs in an arc; \`v\` from one arm to the next
            vec3 skin(float s, float v, float b, float far, out vec3 U){ vec3 p, q, T, B, W; float k = max(s, 0.) * far * (1. - .5 * sin(v * 3.14159)); framed(k, aArm, p, T, U, B); framed(k, b, q, T, W, B); U = normalize(mix(U, W, v) + 1e-4);
              float in_ = clamp(-s, 0., 1.), arc = sin(v * 3.14159); p = mix(p, q, v); p += U * (fat(k) * .35 - arc * 9. * max(s, 0.)) * (1. - in_); return mix(p, vec3(0., 9., 0.), in_); }
            void main(){ float b = mod(aArm + 1., ${ARMS}.), s = position.x, v = position.y, l = length(through(${WEB}, aArm, 0., vO) - through(${WEB}, b, 0., vN)), far = ${WEB} * clamp(125. / max(l, 1.), .18, 1.); vec3 U, X; float e = .03; vec3 p = skin(s, v, b, far, U), x = skin(s + e, v, b, far, X) - skin(s - e, v, b, far, X), y = skin(s, v + e, b, far, X) - skin(s, v - e, b, far, X);
              vF = texelFetch(uBones, ivec2(2, int(aArm)), 0).w; vec4 w = modelMatrix * vec4(p, 1.); vO = w.xyz; vN = mat3(modelMatrix) * cross(x, y); vU = mat3(modelMatrix) * U; vP = vec2(s, aArm + v); gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: /* glsl */ `
            varying vec3 vN, vU, vO; varying vec2 vP; varying float vF; ${GL_AIRY} ${GL_SKIN}
            void main(){ vec2 q = vec2(vP.x * .55, vP.y * .5); vec4 a = texture2D(uPage, q), b = texture2D(uPage, q * 2.7 + .4); vec3 V = normalize(cameraPosition - vO), N = normalize(vN + 1e-5); if (dot(N, V) < 0.) N = -N; float under = smoothstep(-.1, .35, dot(N, normalize(vU)));
              // folds run from the middle out, and the light comes a little through it
              float fold = sin(vP.y * 25.13 + sin(vP.x * 5.) * 1.3); N = normalize(N + .22 * fold * normalize(cross(N, vec3(.2, 1., .1))));
              vec3 c = skinned(a, b, N, V, vO, under * .8, 1., clamp(vF, 0., 1.), vec2(vP.x * 4., vP.y * 3.), 0.); c += vec3(.16, .03, .17) * (1. - uSkin.x) * smoothstep(.1, 1., vP.x) * (1. - clamp(vF, 0., 1.)); c *= mix(1., .12 + .88 * smoothstep(-.95, -.25, vP.x), under); gl_FragColor = vec4(hazed(c, vO), 1.); }`,
        }),
      ),
      beak = new THREE.Mesh(
        new THREE.ConeGeometry(8.5, 20, 9, 4),
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: 'varying vec3 vN, vO; varying float vY; void main(){ vec3 p = position; p.z += pow(max(-p.y * .05 + .5, 0.), 2.) * -7.; vY = p.y; vec4 w = modelMatrix * vec4(p, 1.); vO = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `varying vec3 vN, vO; varying float vY; ${GL_AIRY} void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO), R = reflect(-V, N); R.y = abs(R.y); gl_FragColor = vec4(hazed(vec3(.02, .014, .03) + skyAt(R, 2.) * (.12 + .5 * pow(1. - max(dot(N, V), 0.), 3.)) + vec3(1.6, .16, .9) * smoothstep(-4., 9., vY), vO), 1.); }`,
        }),
      );
    web.frustumCulled = false;
    beak.rotation.x = Math.PI;
    beak.position.y = 2;
    this.web.add(web, beak);
    this.grasp.add(this.web);
    yield;
    for (const at of EYES) {
      const e = new THREE.Mesh(
        new THREE.SphereGeometry(11.6, 28, 20),
        new THREE.ShaderMaterial({
          uniforms: { ...air.u, uLook: { value: V(0, 0, 1) }, uLids: { value: 1 }, uSkin: u.uSkin, uFreed: u.uFreed, uTone: u.uTone, uShift: u.uShift },
          vertexShader: 'varying vec3 vP, vN, vO; void main(){ vP = normal; vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `
            varying vec3 vP, vN, vO; uniform vec3 uLook; uniform float uLids, uTime, uFreed; uniform vec4 uSkin, uShift; uniform vec3 uTone[8]; uniform sampler2D uPage; ${GL_AIRY}
            void main(){ vec3 f = normalize(uLook), x = normalize(cross(vec3(0., 1., 0.), f)), y = cross(f, x), p = normalize(vP); vec2 q = vec2(dot(p, x), dot(p, y)); float a = acos(clamp(dot(p, f), -1., 1.)), th = atan(q.y, q.x);
              float pu = length(vec2(max(abs(q.x) - .44, 0.), q.y)) - .145, fib = texture2D(uPage, vec2(th / 6.28318 * 3., a * .35)).r; vec3 c = mix(vec3(1.5, .09, .72), vec3(3.9, 1.1, 2.7), smoothstep(.22, .0, pu)) * (.2 + 1.3 * fib * fib * 1.6);
              c = mix(c, mix(vec3(.62, .30, .06), vec3(1.7, 1.15, .42), smoothstep(.30, .0, pu)) * (.35 + 1.2 * fib), smoothstep(20., 50., uFreed)); c = mix(c, vec3(.5, .6, .66), uSkin.y * .85);
              c *= smoothstep(.0, .035, pu) * (1. - smoothstep(.84, .93, a)); float lid = abs(p.y * 1.02) - 1.02 * uLids; if (lid > 0.) c = mix(vec3(.03, .016, .06), mix(uTone[1], uTone[5], smoothstep(.3, .6, uShift.w)) * .7, smoothstep(20., 50., uFreed)) + vec3(.5, .05, .3) * smoothstep(.05, .0, lid) * .6;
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
    this.up = this.spread = this.fury = this.shown = this.low = 0;
    this.whole();
    this.lend(0);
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
  /** What it looks like, free, and how far it has got with that. */
  private tone: Tone = 'own';
  private shift = 1;
  /** Takes on other colours, or goes back to its own, in a few moments, unless it is still busy with the last. */
  blush(tone: Tone) {
    if (tone === this.tone || this.shift < 1) return;
    const { value: all } = this.u.uTone;
    for (let i = 0; i < 4; i++) {
      all[i].fromArray(TONES[this.tone][i]);
      all[i + 4].fromArray(TONES[tone][i]);
    }
    this.tone = tone;
    this.shift = 0;
  }
  private plain() {
    this.tone = 'own';
    this.shift = 1;
    this.u.uTone.value.forEach((v, i) => v.fromArray(TONES.own[i % 4]));
  }
  /** As the void has it, doing nothing. */
  whole() {
    this.plain();
    this.away = false;
    this.freed = -20;
    this.bulk = BULK;
    this.pose = 'rise';
    this.high = this.swell = 0;
    this.facing = null;
    this.sunk = 0;
    this.spin = 0.5;
    this.turning = 0;
    this.lift.fill(0);
    this.perk.fill(0);
    this.go.set(0, 0, 0);
    this.lean.set(0, 1, 0);
    this.tilt.set(0, 1, 0);
    this.tilting.set(0, 0, 0);
    this.limp = true;
    this.loose = false;
    this.face.set(0, 1, 0);
    this.mine.fill(0);
    this.skin.set(0, 0, 0, 0);
    for (const r of this.reaches) {
      r.k = r.hug = r.hot = 0;
      r.hard = r.line = false;
      r.quick = r.long = 1;
    }
  }
  /** Gone under the ice from where it stood, and a shadow again. */
  sink() {
    this.up = this.shown = this.spread = 0;
    this.heading = Math.atan2(-this.go.x, -this.go.z);
    this.vel.copy(this.go).setY(0).clampLength(10, 60);
    this.at.y = SEA - 40;
    this.goal.copy(this.at);
    const d = _a.copy(this.vel).normalize();
    this.trail.forEach((p, i) => p.copy(this.at).addScaledVector(d, -i * 4));
    for (const r of this.reaches) {
      r.k = r.hug = r.hot = 0;
      r.hard = false;
    }
    this.lend(0);
  }
  /** And whole again over it: `high` is where it starts from. */
  rise(pose: Pose, high: number) {
    this.up = 1;
    this.low = 0;
    this.pose = pose;
    this.high = high;
    this.limp = true;
    this.lend(0);
    for (const f of this.feet) f.set = false;
  }
  put(arm: number, i: number, p: THREE.Vector3, up: THREE.Vector3, free = 0) {
    const o = (arm * BONES + i) * 4,
      q = ((ARMS + arm) * BONES + i) * 4;
    p.toArray(this.data, o);
    this.data[o + 3] = free;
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
        this.put(a, i, _p, _b, this.mine[a]);
        _p.addScaledVector(_d, long);
        const bend = u < 0.45 ? -1.9 * (0.75 - 0.35 * Math.max(0, front)) : curl * 1.9 * smooth(0.4, 0.95, u);
        lean += ((bend + 0.55 * Math.sin(w * 1.3 - u * 7)) * (1 - 0.75 * straight)) / (BONES - 1) * 1.55;
        twist += (0.5 * Math.sin(w * 0.8 - u * 4 + a)) / (BONES - 1);
      }
    }
  }
  /** What it does to hang on to itself: its mantle comes after the rest of it, and points where it is told to in its own time. */
  private sway(dt: number) {
    if (dt <= 0) return;
    const { tilt, tilting, soft, softV } = this;
    tilting.addScaledVector(_a.copy(this.lean).normalize().sub(tilt), 40 * dt).multiplyScalar(Math.exp(-8 * dt));
    tilt.addScaledVector(tilting, dt).normalize();
    _a.subVectors(this.go, this.wasGo).multiplyScalar(-0.5);
    this.wasGo.copy(this.go);
    _a.addScaledVector(this.go, -0.55 * dt).applyAxisAngle(UP, -this.yaw);
    softV.x += _a.x * 1.1 - (soft.x * 34 + softV.x * 5) * dt;
    softV.z += _a.z * 1.1 - (soft.y * 34 + softV.z * 5) * dt;
    softV.y += ((this.swell + 0.035 * Math.sin(TIME.value * 2.1) - soft.z) * 46 - softV.y * 7) * dt;
    // its hem is drawn in round its arms while it swims
    soft.w = damp(soft.w, this.loose ? 1 : 0, 3, dt);
    softV.clampLength(0, 400);
    soft.x = clamp(soft.x + softV.x * dt, -60, 60);
    soft.y = clamp(soft.y + softV.z * dt, -60, 60);
    soft.z = clamp(soft.z + softV.y * dt, -0.3, 0.5);
  }
  /** Which way an arm grows, in the world. */
  private outward(a: number, to: THREE.Vector3) {
    const ang = ((a + 0.5) / ARMS) * TAU + Math.PI / 2,
      x = Math.cos(ang),
      z = Math.sin(ang),
      c = Math.cos(this.yaw),
      s = Math.sin(this.yaw);
    return to.set(x * c + z * s, 0, z * c - x * s);
  }
  /** How far round that is. */
  grows(a: number) {
    this.outward(a, _out);
    return Math.atan2(_out.x, _out.z);
  }
  /** Where an arm begins, in the world. */
  private root3(a: number, to: THREE.Vector3) {
    const ang = ((a + 0.5) / ARMS) * TAU + Math.PI / 2;
    return to.set(Math.cos(ang) * 34, -8, Math.sin(ang) * 34).applyMatrix4(this.root.matrixWorld);
  }
  private putWorld(a: number, i: number, p: THREE.Vector3, up: THREE.Vector3) {
    _in.copy(p).applyMatrix4(_back);
    _n.copy(up).transformDirection(_back);
    this.put(a, i, _in, _n, this.mine[a]);
  }
  /** On its arms over the ice. Some of them carry it, each set down somewhere and staying there until it has to be moved, and some are up and look for whoever it is after. */
  private haul(dt: number, t: number, see: THREE.Vector3) {
    const S = this.bulk,
      seg = (LONG / (BONES - 1)) * S,
      wide = 122 * S,
      pace = Math.hypot(this.go.x, this.go.z),
      { feet } = this;
    _back.copy(this.root.matrixWorld).invert();
    for (let a = 0; a < ARMS; a++) {
      const f = feet[a],
        out = this.outward(a, _out),
        lift = smooth(0, 1, this.lift[a]);
      this.root3(a, _from);
      _to.copy(this.at).addScaledVector(out, wide * (1 + 0.1 * ((a * 5) % 3))).addScaledVector(this.go, 0.34).setY(SEA);
      if (!f.set) {
        f.at.copy(_to);
        f.t = 1;
        f.set = true;
      } else if (f.t >= 1) {
        const off = f.at.distanceTo(_to);
        // never two next to each other, unless it is in a great hurry
        if (off > 88 * S || (off > 32 * S && feet[(a + 1) % ARMS].t >= 1 && feet[(a + ARMS - 1) % ARMS].t >= 1)) {
          f.from.copy(f.at);
          f.t = 0;
        }
      }
      let hop = 0;
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / clamp(0.46 - pace * 0.0035, 0.2, 0.46));
        f.to.copy(_to).addScaledVector(this.go, 0.12);
        const k = smooth(0, 1, f.t);
        f.at.lerpVectors(f.from, f.to, k);
        hop = Math.sin(f.t * Math.PI) * 46 * S;
        if (f.t >= 1 && lift < 0.4) this.onStep(f.at, pace);
      }
      // down to where it is set, and its end lies on the ice there, curled
      const F = _foot.copy(f.at).setY(SEA + 5 * S + hop - this.sunk),
        knee = 62 + 10 * Math.sin(t * 1.3 + a * 2.1);
      _c1.copy(_from).addScaledVector(out, 46 * S).setY(_from.y + knee * S);
      _c2.copy(F).addScaledVector(out, -6 * S).setY(F.y + 74 * S);
      const turn = (a % 2 ? 1 : -1) * (0.2 + 0.1 * Math.sin(t * 0.9 + a));
      let az = Math.atan2(out.x, out.z);
      _lie.copy(F);
      // up, like a snake
      _up.copy(_from);
      _way.subVectors(see, _from).setY(0).normalize();
      const at = Math.atan2(_way.x, _way.z),
        from = Math.atan2(out.x, out.z),
        off = clamp(wrapAngle(at - from), -0.95, 0.95);
      for (let i = 0; i < BONES; i++) {
        const u = i / (BONES - 1);
        if (i <= FOOT) {
          const k = i / FOOT,
            v = 1 - k;
          _p.copy(_from).multiplyScalar(v * v * v).addScaledVector(_c1, 3 * v * v * k).addScaledVector(_c2, 3 * v * k * k).addScaledVector(F, k * k * k);
          _q.copy(out).multiplyScalar(-(1 - k)).setY(-0.2 - k);
        } else {
          az += turn * (0.7 + 0.13 * (i - FOOT));
          _lie.x += Math.sin(az) * seg;
          _lie.z += Math.cos(az) * seg;
          _lie.y = Math.max(SEA + 2 - this.sunk, _lie.y - seg * 0.6 * (hop > 0 ? 0.3 : 1)) + (hop > 0 ? hop * 0.1 : Math.max(0, Math.sin(t * 1.9 - i * 0.9 + a)) * 2.4 * S);
          _p.copy(_lie);
          _q.set(0, -1, 0);
        }
        if (lift > 0) {
          const w = t * 1.15 + a * 2.3,
            head = from + off * smooth(0.3, 0.8, u) + 0.34 * Math.sin(w - u * 3.4) * u,
            el = 0.28 + 1.05 * smooth(0.02, 0.38, u) - 2.3 * smooth(0.48, 0.95, u) + 0.24 * Math.sin(w * 1.37 - u * 4.6) * smooth(0, 0.4, u);
          _n.set(Math.sin(head), 0, Math.cos(head));
          _t.copy(_n).multiplyScalar(Math.sin(el)).setY(-Math.cos(el));
          _p.lerp(_up, lift);
          _q.lerp(_t, lift);
          _up.addScaledVector(_n, Math.cos(el) * seg);
          _up.y += Math.sin(el) * seg;
        }
        this.putWorld(a, i, _p, _q);
      }
    }
  }
  /** Through the air, or what it goes through: its arms come after it, close together, or opened like a hand about to shut. */
  private stream(t: number, open: boolean) {
    const S = this.bulk,
      seg = (LONG / (BONES - 1)) * S,
      way = _way.copy(this.go);
    way.y = this.climb;
    if (way.length() < 12) way.set(0, 1, 0);
    way.normalize();
    for (let a = 0; a < ARMS; a++) {
      const out = this.outward(a, _out);
      this.root3(a, _p);
      for (let i = 0; i < BONES; i++) {
        const u = i / (BONES - 1),
          w = 0.22 * Math.sin(t * 5 - u * 6 + a * 1.9) * u;
        if (open) _d.copy(out).multiplyScalar(1.1 - 0.5 * smooth(0.6, 1, u)).addScaledVector(way, 0.5 - 1.15 * smooth(0.1, 0.8, u)).addScaledVector(UP, w);
        else _d.copy(out).multiplyScalar(0.62 * (1 - u) ** 2 + 0.05).addScaledVector(way, -1).addScaledVector(_t.crossVectors(out, way), w);
        _d.normalize();
        _q.copy(out).multiplyScalar(-1);
        this.putWorld(a, i, _p, _q);
        _p.addScaledVector(_d, seg);
      }
    }
  }
  /** How fast it goes up. */
  climb = 0;
  /** How far its arms hang under where the ice was, once there is none to stand on. */
  sunk = 0;
  /** One that is held out some way, bent in a plane that stands upright. */
  private held(a: number) {
    const r = this.reaches[a],
      S = this.bulk,
      seg = (LONG / (BONES - 1)) * S * r.long,
      e = smooth(0, 1, r.k),
      { data } = this;
    this.root3(a, _p);
    this.outward(a, _out);
    const from = Math.atan2(_out.x, _out.z),
      off = wrapAngle(r.az - from);
    for (let i = 0; i < BONES; i++) {
      const u = i / (BONES - 1),
        az = from + off * smooth(0, 0.16 + 0.1 * Math.abs(off), u),
        el = _p.y <= SEA + 4.2 * S ? Math.max(0, r.el + r.bend * u * u) : r.el + r.bend * u * u,
        o = (a * BONES + i) * 4,
        h = o + ARMS * BONES * 4;
      _d.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
      _q.set(Math.sin(az) * Math.sin(el), -Math.cos(el), Math.cos(az) * Math.sin(el));
      _in.copy(_p).applyMatrix4(_back);
      _n.copy(_q).transformDirection(_back);
      for (const [j, c] of (['x', 'y', 'z'] as const).entries()) {
        data[o + j] = lerp(data[o + j], _in[c], e);
        data[h + j] = lerp(data[h + j], _n[c], e);
      }
      _p.addScaledVector(_d, seg);
      if (_p.y < SEA + 4 * S) _p.y = SEA + 4 * S;
    }
  }
  /** Its arms are heavy. Each bone is drawn to where it ought to be, those near its body at once and those at the end late and past it, and no arm gets any longer for that. */
  private flow(dt: number) {
    const { x, dx, data } = this,
      M = this.root.matrixWorld,
      seg = (LONG / (BONES - 1)) * this.bulk,
      steps = Math.max(1, Math.ceil(dt / 0.0085)),
      h = dt / steps,
      dry = this.pose === 'haul' && !this.loose && !this.sunk;
    _back.copy(M).invert();
    for (let a = 0; a < ARMS; a++) {
      const r = this.reaches[a],
        hard = r.k > 0 ? r.quick * smooth(0, 1, r.k) : 0;
      for (let i = 0; i < BONES; i++) {
        const n = (a * BONES + i) * 3,
          o = (a * BONES + i) * 4,
          u = i / (BONES - 1);
        _p.set(data[o], data[o + 1], data[o + 2]).applyMatrix4(M);
        if (this.limp || i < 2 || dt <= 0) {
          if (dt > 0 || this.limp) {
            _p.toArray(x, n);
            dx[n] = dx[n + 1] = dx[n + 2] = 0;
          }
        } else {
          const w = lerp(lerp(24, 8.5, u ** 0.7), lerp(40, 27, u), hard),
            z = lerp(1.15, 1.7, hard) * w;
          for (let s = 0; s < steps; s++)
            for (let j = 0; j < 3; j++) {
              dx[n + j] += ((_p.getComponent(j) - x[n + j]) * w * w - dx[n + j] * z) * h;
              x[n + j] += dx[n + j] * h;
            }
          // as long as it is, and no longer
          const q = n - 3;
          _d.set(x[n] - x[q], x[n + 1] - x[q + 1], x[n + 2] - x[q + 2]);
          const l = _d.length() || 1,
            k = clamp(l, seg * (r.k > 0 && !r.line ? 0.45 : 0.8), seg * 1.05);
          if (this.pose !== 'rise') {
            // and it bends like an arm, in an arc, and never like something with joints
            _d.divideScalar(l);
            _t.set(x[q] - x[q - 3], x[q + 1] - x[q - 2], x[q + 2] - x[q - 1]).normalize();
            const bent = _d.angleTo(_t),
              most = lerp(0.42, 0.72, u);
            if (bent > most) {
              _n.crossVectors(_t, _d);
              if (_n.lengthSq() < 1e-6) _n.crossVectors(_t, Math.abs(_t.y) < 0.8 ? UP : _p.set(1, 0, 0));
              _d.copy(_t).applyAxisAngle(_n.normalize(), most);
            }
            if (bent > most || k !== l)
              for (let j = 0; j < 3; j++) {
                const to = x[q + j] + _d.getComponent(j) * k;
                dx[n + j] += clamp((to - x[n + j]) / dt, -60, 60) * 0.3;
                x[n + j] = to;
              }
          }
          const rest = SEA + (THICK * (1 - u) ** 0.78 + 0.7) * this.bulk * 0.55;
          if (dry && u > 0.2 && x[n + 1] < rest) {
            x[n + 1] = rest;
            if (dx[n + 1] < 0) dx[n + 1] = 0;
          }
        }
        _p.set(x[n], x[n + 1], x[n + 2]).applyMatrix4(_back);
        data[o] = _p.x;
        data[o + 1] = _p.y;
        data[o + 2] = _p.z;
        data[o + ARMS * BONES * 4 + 3] = r.hot * smooth(u - 0.25, u, r.hot * 1.25);
      }
      this.roll(a, dt);
    }
    this.limp = false;
  }
  /** Which way its suckers look: where they are meant to, as far as an arm lets itself be twisted from one bone to the next. */
  private roll(a: number, dt: number) {
    const { x, nx, data } = this,
      M = this.root.matrixWorld,
      soon = this.limp || dt <= 0 ? 1 : 1 - Math.exp(-9 * dt);
    for (let i = 0; i < BONES; i++) {
      const n = (a * BONES + i) * 3,
        h = ((ARMS + a) * BONES + i) * 4,
        c = Math.max(0, i - 1) + a * BONES,
        e = Math.min(BONES - 1, i + 1) + a * BONES;
      _t.set(x[e * 3] - x[c * 3], x[e * 3 + 1] - x[c * 3 + 1], x[e * 3 + 2] - x[c * 3 + 2]).normalize();
      _up.set(data[h], data[h + 1], data[h + 2]).transformDirection(M);
      _n.set(nx[n], nx[n + 1], nx[n + 2]);
      if (this.limp || _n.lengthSq() < 0.5) _n.copy(_up);
      _n.addScaledVector(_t, -_n.dot(_t));
      if (_n.lengthSq() < 1e-4) _n.copy(i ? _c2 : UP).addScaledVector(_t, -(i ? _c2 : UP).dot(_t));
      _n.normalize();
      // (where they are meant to look along the arm there is nothing to go by)
      _up.addScaledVector(_t, -_up.dot(_t));
      const sure = smooth(0.15, 0.6, _up.length());
      if (sure > 0) _n.applyAxisAngle(_t, about(_n, _up, _t) * sure * soon);
      if (i) {
        _c1.copy(_c2).addScaledVector(_t, -_c2.dot(_t)).normalize();
        const off = about(_c1, _n, _t);
        if (Math.abs(off) > 0.3) _n.copy(_c1).applyAxisAngle(_t, 0.3 * Math.sign(off));
      }
      _c2.copy(_n);
      _n.toArray(nx, n);
      _n.transformDirection(_back).toArray(data, h);
    }
  }
  /** Whatever it is in moves on by so much, with all of it. */
  borne(by: THREE.Vector3) {
    this.at.add(by);
    for (const p of [this.x, this.were])
      for (let n = 0; n < p.length; n += 3) {
        p[n] += by.x;
        p[n + 1] += by.y;
        p[n + 2] += by.z;
      }
  }
  /** Swimming: its arms close together behind it, opening and closing with each stroke. In its own space. */
  private trailing(t: number) {
    for (let a = 0; a < ARMS; a++) {
      const ang = ((a + 0.5) / ARMS) * TAU,
        ex = Math.cos(ang),
        ez = Math.sin(ang);
      for (let i = 0; i < BONES; i++) {
        const u = i / (BONES - 1),
          open = 0.5 - 0.5 * Math.cos((((this.stroke - u * 0.3 + 10) % 1) ** 0.7) * TAU),
          r = lerp(36, 14, u) + 58 * open * smooth(0.06, 0.45, u) * (1 - 0.5 * u),
          w = Math.sin(t * 1.9 - u * 5 + a * 1.7) * 13 * u;
        _p.set(ex * r + ez * w, -12 - u * LONG * (0.92 - 0.14 * open), ez * r - ex * w);
        _b.set(-ex, 0, -ez);
        this.put(a, i, _p, _b, this.mine[a]);
      }
    }
  }
  /** An arm that is after something: out of the water, over, and to where that is, as far as it goes. */
  private stretch(a: number, ex: number, ez: number) {
    const { k, to, over } = this.reaches[a],
      { data } = this,
      o = a * BONES * 4,
      e = smooth(0, 1, k);
    _a.set(data[o], data[o + 1], data[o + 2]);
    this.root.worldToLocal(_q.copy(to));
    _b.subVectors(_q, _a);
    const far = _b.length();
    if (far > LONG * 0.96) _q.copy(_a).addScaledVector(_b, (LONG * 0.96) / far);
    // it leaves the water the way it stands, and comes down on what it is after
    _c1.set(_a.x + ex * 50, _a.y + 70 + over * 0.7, _a.z + ez * 50);
    _c2.copy(_q).addScaledVector(_b.setY(0).normalize(), -46).setY(_q.y + over * 0.8);
    _b.cross(UP);
    for (let i = 1; i < BONES; i++) {
      const u = i / (BONES - 1),
        v = 1 - u,
        n = o + i * 4,
        h = (ARMS * BONES + a * BONES + i) * 4;
      for (const [j, c] of (['x', 'y', 'z'] as const).entries()) {
        const at = v * v * v * _a[c] + 3 * v * v * u * _c1[c] + 3 * v * u * u * _c2[c] + u * u * u * _q[c];
        data[n + j] = lerp(data[n + j], at, e);
      }
      // suckers down
      _d.set(data[n] - data[n - 4], data[n + 1] - data[n - 3], data[n + 2] - data[n - 2]).cross(_b).normalize();
      if (_d.y > 0) _d.negate();
      for (let j = 0; j < 3; j++) data[h + j] = lerp(data[h + j], _d.getComponent(j), e);
    }
    if (this.reaches[a].hug > 0) this.wind(a, smooth(0, 1, this.reaches[a].hug) * e);
  }
  /** Its end round what it has got, suckers in: one turn and a half, drawn out a little along the way that looks, so that nothing of it is in front of that. */
  private wind(a: number, e: number) {
    const { to, way } = this.reaches[a],
      { data } = this,
      o = a * BONES * 4,
      turn = TAU * 1.5;
    this.root.worldToLocal(_q.copy(to));
    _way.copy(way).transformDirection(_m.copy(this.root.matrixWorld).invert());
    // it comes from where it grows, and is round that side first
    _n.set(data[o], data[o + 1] + 150, data[o + 2]).sub(_q).addScaledVector(_way, -_n.dot(_way)).normalize();
    _t.crossVectors(_way, _n);
    for (let i = HUG - 3; i < BONES; i++) {
      const n = o + i * 4,
        h = n + ARMS * BONES * 4,
        u = (i - HUG) / (BONES - 1 - HUG),
        ang = Math.max(0, u) * turn,
        c = Math.cos(ang),
        s = Math.sin(ang),
        R = 15 - 5.5 * Math.max(0, u) + (u < 0 ? 34 * u * u * 9 : 0),
        k = e * smooth(HUG - 4, HUG, i);
      for (const [j, q] of (['x', 'y', 'z'] as const).entries()) {
        const out = _n[q] * c + _t[q] * s;
        data[n + j] = lerp(data[n + j], _q[q] + out * R + _way[q] * (-4 + 15 * Math.max(0, u)), k);
        data[h + j] = lerp(data[h + j], -out, k);
      }
    }
  }
  /** One of its arms is knocked back from there on, and swings. */
  knock(a: number, from: number, v: THREE.Vector3) {
    for (let i = Math.max(2, from - 5); i < BONES; i++) {
      const n = (a * BONES + i) * 3,
        k = smooth(from - 6, from, i);
      this.dx[n] += v.x * k;
      this.dx[n + 1] += v.y * k;
      this.dx[n + 2] += v.z * k;
    }
  }
  /** Where one of its bones is, in the world. */
  bone(a: number, i: number, to: THREE.Vector3) {
    const o = (a * BONES + i) * 4;
    return to.set(this.data[o], this.data[o + 1], this.data[o + 2]).applyMatrix4(this.root.matrixWorld);
  }
  /** A spot on its skin, in its own space: in from `from` toward `to`. */
  on3(from: THREE.Vector3, to: THREE.Vector3) {
    const p = from.clone(),
      d = to.clone().sub(from).normalize();
    for (let i = 0; i < 200 && this.body.far(p.x, p.y, p.z) > 0.5; i++) p.addScaledVector(d, 1);
    return { at: p, n: this.body.out(p.x, p.y, p.z, V()) };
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
    if (up) {
      // (arms that were lent and are gone are its own again once it stands up)
      this.root.visible = !this.away;
      const k = smooth(0, 1, this.up),
        low = smooth(0, 1, this.low),
        to = this.facing ?? Math.atan2(see.x - this.at.x, see.z - this.at.z);
      // (it is heavy: it gets under way, and comes to rest)
      this.turning = damp(this.turning, clamp(wrapAngle(to - this.yaw) * 1.5, -this.spin, this.spin), 3.2, dt);
      this.yaw += this.turning * dt;
      this.root.position.set(this.at.x, SEA - 205 * (1 - k) - 52 * low + 9 * Math.sin(Math.min(this.up, 1) * Math.PI) + Math.sin(t * 0.8) * 2.6, this.at.z);
      this.root.rotation.set(0.05 * Math.sin(t * 0.53) + 0.06 * k - 0.52 * low, this.yaw, 0.045 * Math.sin(t * 0.41 + 1), 'YXZ');
      // it breathes
      const b = (1 + 0.02 * Math.sin(t * 1.25)) * this.bulk;
      this.root.scale.set(b, (1 + 0.012 * Math.sin(t * 1.25 + 2)) * this.bulk, b);
      this.sway(dt);
      if (this.pose !== 'rise' && !this.loose) {
        this.root.position.set(this.at.x, SEA + this.high, this.at.z);
        _b.copy(this.tilt);
        _d.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).addScaledVector(_b, -(_b.x * Math.sin(this.yaw) + _b.z * Math.cos(this.yaw))).normalize();
        _m.makeBasis(_a.crossVectors(_b, _d), _b, _d);
        this.root.quaternion.setFromRotationMatrix(_m);
      }
      if (this.loose) {
        this.stroke += dt * (0.42 + 0.006 * this.go.length());
        _b.copy(this.way).normalize();
        _d.copy(this.face).addScaledVector(_b, -_b.dot(this.face)).normalize();
        _m.makeBasis(_a.crossVectors(_b, _d), _b, _d);
        this.root.quaternion.setFromRotationMatrix(_m);
        this.root.position.copy(this.at);
      }
      this.grasp.matrixAutoUpdate = !this.lent;
      if (this.lent) {
        this.root.updateMatrixWorld();
        this.grasp.matrix.copy(this.root.matrixWorld).invert().multiply(this.from);
        this.grasp.matrixWorldNeedsUpdate = true;
      } else {
        this.grasp.position.set(0, 0, 0);
        this.grasp.quaternion.identity();
        this.grasp.scale.setScalar(1);
        this.count(low > 0.97 ? 0 : ARMS);
        this.root.updateMatrixWorld();
        for (let a = 0; a < ARMS; a++) this.lift[a] = damp(this.lift[a], this.perk[a], 2.6, dt);
        if (this.loose) this.trailing(t);
        else if (this.pose === 'rise') this.risen(t, Math.min(this.up, 1 - low * 0.94));
        else {
          this.haul(dt, t, see);
          if (this.pose !== 'haul') this.stream(t, this.pose === 'open');
        }
        for (let a = 0; a < ARMS; a++) {
          if (this.reaches[a].k <= 0) continue;
          if (this.reaches[a].line) this.held(a);
          else this.stretch(a, Math.cos(((a + 0.5) / ARMS) * TAU + Math.PI / 2), Math.sin(((a + 0.5) / ARMS) * TAU + Math.PI / 2));
        }
        this.flow(dt);
      }
      this.root.updateMatrixWorld();
      if (!this.lent) this.pacing(dt);
      this.stare(see, 1 - Math.exp(-3 * dt));
    } else {
      this.grasp.matrixAutoUpdate = true;
      this.grasp.position.set(0, 0, 0);
      this.grasp.quaternion.identity();
      this.grasp.scale.setScalar(1);
      if (!this.lent) {
        this.swim(dt);
        this.under(t);
      }
    }
    this.u.uFury.value = this.fury;
    this.u.uFreed.value = this.freed;
    this.shift = Math.min(1, this.shift + dt / 2.6);
    const eyes = _a.set(0, 92, 26).applyMatrix4(this.root.matrixWorld);
    this.u.uShift.value.set(eyes.x, eyes.y, eyes.z, this.shift);
    this.bones.needsUpdate = true;
    this.air.u.uUnderAt.value.set(this.at.x, this.at.z, up || this.lent ? 0 : this.shown);
  }
  /** How far off its skin is. Leaves the nearest spot in the middle of whatever that belongs to in `_near`, in its own space. */
  private nearest(p: THREE.Vector3) {
    this.root.worldToLocal(_in.copy(p));
    let d = this.body.far(_in.x, _in.y, _in.z);
    this.arm = -1;
    const { data } = this;
    for (let a = 0; a < (this.lent || this.low > 0.97 ? 0 : ARMS); a++)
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
          this.bit = i;
          _near.set(data[o] + bx * k, data[o + 1] + by * k, data[o + 2] + bz * k);
        }
      }
    return d * this.bulk;
  }
  private arm = -1;
  private bit = 0;
  /** How fast each bone goes, for whoever one of them meets. */
  private readonly going = Array.from({ length: ARMS * BONES }, () => V());
  private pacing(dt: number) {
    const { were } = this;
    for (let a = 0; a < ARMS; a++)
      for (let i = 0; i < BONES; i++) {
        const n = a * BONES + i;
        this.bone(a, i, _p);
        const v = this.going[n];
        if (this.paced > 1 && dt > 0 && this.reaches[a].k > 0.05) v.set(_p.x - were[n * 3], _p.y - were[n * 3 + 1], _p.z - were[n * 3 + 2]).divideScalar(dt).clampLength(0, 130);
        else v.set(0, 0, 0);
        _p.toArray(were, n * 3);
      }
    this.paced++;
  }
  far(p: THREE.Vector3) {
    const d = this.nearest(p);
    this.mild = true; // who is struck by it is for beast.ts to say
    if (this.arm < 0 || this.up <= 0 || this.lent) this.vel.set(0, 0, 0);
    else this.vel.copy(this.going[this.arm * BONES + this.bit]);
    return d;
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    this.nearest(p);
    if (this.arm < 0) this.body.out(_in.x, _in.y, _in.z, to);
    else to.subVectors(_in, _near).normalize();
    return to.transformDirection(this.root.matrixWorld);
  }
  private drawn = false;
  /** Draws its shadow. */
  draw(gl: THREE.WebGLRenderer) {
    // (once in any case, far from there: the graphics chip then knows it by the time it is needed)
    if (this.drawn && (this.up > 0 || this.lent || this.shown < 0.01)) return;
    this.drawn = true;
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
/** How far round `t` it is from one to the other. */
const about = (from: THREE.Vector3, to: THREE.Vector3, t: THREE.Vector3) => {
  _turn.crossVectors(from, to);
  return Math.atan2(_turn.dot(t), from.dot(to));
};
/** From which bone on an arm winds round what it has got, and which one is set down. */
const HUG = 12,
  FOOT = 12;
const _turn = V(),
  _back = new THREE.Matrix4(),
  _from = V(),
  _to = V(),
  _out = V(),
  _foot = V(),
  _lie = V(),
  _up = V();
const _c1 = V(),
  _way = V(),
  _n = V(),
  _t = V(),
  _c2 = V(),
  _w = new THREE.Quaternion(),
  _in = V(),
  _near = V(),
  UP = V(0, 1, 0),
  _a = V(),
  _b = V(),
  _d = V(),
  _p = V(),
  _q = V(),
  _m = new THREE.Matrix4();
