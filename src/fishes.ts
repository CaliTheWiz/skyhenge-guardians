/* SKYHENGE GUARDIANS / fishes.ts
   Who lives in the free reef (lagoon.ts). Twenty-one kinds, each with a body, a coat and ways of its own: clouds that stand over the corals and dart into them, schools that stream along the wall, a slow
   whirl of barracudas over the round hole, sharks on their rounds, a whale shark out in the blue, clownfish that never leave their anemone, and over the water dolphins that leap beside a ship and
   flying fish that burst out of the sea before one.
   Where a school is and where it turns is worked out here. Every fish in it finds its own place and beats its own tail in the vertex shader, so a hundred of them cost no more than one.
   They have a place to be: one that is left behind turns up again further on, where its kind belongs and out of sight. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { START } from './icefield';
import { GL_SHORE, SEA } from './icelook';
import { Coral, jelly } from './icereef';
import { HOLE, LAGOON, brow, reefy, sand } from './lagoon';
import type { Air } from './icelook';
import type { Block } from './icework';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How a coat is painted: see the fragment shader. */
const COATS = ['plain', 'stripe', 'bands', 'lines', 'scales', 'spots', 'shark', 'clown', 'blocks'] as const;
/** How a school keeps together. `cloud` stands over a place, `stream` swims as a ribbon, `whirl` goes round and round, `lone` is each by itself, `leap` and `skim` leave the water. */
const WAYS = ['cloud', 'stream', 'whirl', 'lone', 'leap', 'skim'] as const;
/** Where a kind belongs. */
type Where = 'reef' | 'sand' | 'open' | 'wall' | 'hole' | 'home' | 'top';
interface Body {
  /** How high and how wide for its length of 1, how far forward it is highest (0 to 1), and how blunt its face is. */
  readonly high: number;
  readonly wide: number;
  readonly fore?: number;
  readonly blunt?: number;
  /** Its tail: how long and how high, and how deep it is forked. */
  readonly tail: readonly [long: number, high: number, fork: number];
  /** Fins along the back and under it: from where to where, how high, and how far they sweep back. */
  readonly back?: readonly [from: number, to: number, high: number, sweep: number];
  readonly under?: readonly [from: number, to: number, high: number, sweep: number];
  /** Fins at the sides, and how far they reach. */
  readonly side?: number;
  /** Its tail lies flat and beats up and down. */
  readonly flat?: boolean;
  readonly fine?: boolean;
}
interface Kind {
  readonly id: string;
  readonly long: number;
  readonly body: Body;
  readonly coat: (typeof COATS)[number];
  readonly hues: readonly [number, number, number];
  readonly way: (typeof WAYS)[number];
  readonly where: Where;
  /** How many schools, and how many fish in each. */
  readonly many: readonly [schools: number, fish: number];
  /** How far a school spreads: across, up and down, and along. */
  readonly span: readonly [number, number, number];
  /** How far over the floor it likes to be, and how fast it swims, and flees. */
  readonly lift: number;
  readonly pace: readonly [number, number];
}
const KINDS: readonly Kind[] = [
  { id: 'fusilier', long: 2.1, body: { high: 0.25, wide: 0.13, tail: [0.24, 0.3, 0.8], back: [0.25, 0.75, 0.07, 0.1], side: 0.14 }, coat: 'stripe', hues: [0x1878e0, 0xffd820, 0xe8f4ff], way: 'stream', where: 'reef', many: [3, 80], span: [9, 4, 34], lift: 12, pace: [13, 46] },
  { id: 'anthias', long: 1.25, body: { high: 0.33, wide: 0.15, tail: [0.3, 0.34, 0.85], back: [0.2, 0.75, 0.16, 0.12], under: [0.5, 0.75, 0.12, 0.1], side: 0.16 }, coat: 'plain', hues: [0xff6a1c, 0xffb0a8, 0xe83cb0], way: 'cloud', where: 'reef', many: [7, 48], span: [15, 5, 15], lift: 6, pace: [3, 20] },
  { id: 'chromis', long: 1.05, body: { high: 0.44, wide: 0.17, tail: [0.24, 0.3, 0.6], back: [0.2, 0.75, 0.11, 0.1], under: [0.45, 0.75, 0.1, 0.1] }, coat: 'plain', hues: [0x30d8c8, 0xc0fff0, 0x40a8f0], way: 'cloud', where: 'reef', many: [6, 48], span: [11, 3.4, 11], lift: 4.5, pace: [3, 22] },
  { id: 'sergeant', long: 1.5, body: { high: 0.56, wide: 0.18, tail: [0.22, 0.34, 0.5], back: [0.18, 0.78, 0.13, 0.12], under: [0.45, 0.78, 0.12, 0.12], side: 0.16 }, coat: 'bands', hues: [0xffe040, 0x14161c, 0xe8f4f0], way: 'cloud', where: 'reef', many: [4, 30], span: [12, 5, 12], lift: 7, pace: [4, 24] },
  { id: 'tang', long: 2.2, body: { high: 0.56, wide: 0.13, tail: [0.2, 0.36, 0.35], back: [0.15, 0.85, 0.1, 0.05], under: [0.35, 0.85, 0.09, 0.05], side: 0.16 }, coat: 'blocks', hues: [0x1040e8, 0x080c20, 0xffd400], way: 'stream', where: 'reef', many: [4, 20], span: [7, 3, 13], lift: 5, pace: [8, 32] },
  { id: 'surgeon', long: 2, body: { high: 0.6, wide: 0.13, tail: [0.18, 0.34, 0.2], back: [0.12, 0.86, 0.12, 0.05], under: [0.3, 0.86, 0.11, 0.05], side: 0.16 }, coat: 'plain', hues: [0xffe000, 0xfff26c, 0xffd000], way: 'cloud', where: 'reef', many: [4, 20], span: [10, 4, 10], lift: 4, pace: [6, 26] },
  { id: 'butterfly', long: 1.9, body: { high: 0.74, wide: 0.12, fore: 0.5, tail: [0.14, 0.28, 0], back: [0.2, 0.9, 0.14, 0.08], under: [0.4, 0.9, 0.13, 0.08], side: 0.14 }, coat: 'bands', hues: [0xfff6dc, 0x20160c, 0xffc818], way: 'cloud', where: 'reef', many: [7, 5], span: [6, 2.4, 6], lift: 4, pace: [5, 22] },
  { id: 'idol', long: 2.4, body: { high: 0.72, wide: 0.12, fore: 0.45, tail: [0.14, 0.3, 0.2], back: [0.3, 0.52, 0.95, 0.75], under: [0.45, 0.85, 0.2, 0.15], side: 0.14 }, coat: 'blocks', hues: [0xfffbe8, 0x10100c, 0xffd21c], way: 'cloud', where: 'reef', many: [6, 4], span: [6, 2.4, 6], lift: 5, pace: [6, 22] },
  { id: 'angel', long: 3.1, body: { high: 0.64, wide: 0.17, tail: [0.18, 0.36, 0.05], back: [0.2, 0.92, 0.12, 0.16], under: [0.45, 0.92, 0.12, 0.16], side: 0.18 }, coat: 'lines', hues: [0x1a30b0, 0xffd838, 0xff9a10], way: 'cloud', where: 'reef', many: [6, 2], span: [7, 2, 7], lift: 5, pace: [5, 20] },
  { id: 'parrot', long: 4.4, body: { high: 0.4, wide: 0.2, fore: 0.32, blunt: 0.7, tail: [0.18, 0.32, 0.1], back: [0.2, 0.85, 0.08, 0.05], under: [0.55, 0.85, 0.07, 0.05], side: 0.2 }, coat: 'scales', hues: [0x14b8b0, 0xff6aa8, 0xffe070], way: 'stream', where: 'reef', many: [5, 7], span: [9, 2, 14], lift: 4.5, pace: [8, 26] },
  { id: 'snapper', long: 2.5, body: { high: 0.36, wide: 0.17, tail: [0.2, 0.3, 0.4], back: [0.2, 0.8, 0.11, 0.06], under: [0.58, 0.8, 0.09, 0.08], side: 0.18 }, coat: 'stripe', hues: [0xffd81c, 0x58b8ff, 0xfffbe0], way: 'cloud', where: 'sand', many: [4, 34], span: [14, 5, 14], lift: 7, pace: [4, 26] },
  { id: 'grouper', long: 9, body: { high: 0.38, wide: 0.26, fore: 0.36, blunt: 0.55, tail: [0.16, 0.28, 0], back: [0.22, 0.85, 0.09, 0.05], under: [0.6, 0.82, 0.08, 0.06], side: 0.18, fine: true }, coat: 'spots', hues: [0x6c5a44, 0xd8c8a0, 0x2c2418], way: 'lone', where: 'reef', many: [2, 1], span: [0, 0, 0], lift: 7, pace: [4, 20] },
  { id: 'wrasse', long: 8, body: { high: 0.42, wide: 0.2, fore: 0.34, blunt: 0.9, tail: [0.16, 0.3, 0], back: [0.25, 0.88, 0.08, 0.08], under: [0.5, 0.88, 0.07, 0.08], side: 0.2, fine: true }, coat: 'scales', hues: [0x1c8c9c, 0x70e0c8, 0x3058b0], way: 'lone', where: 'reef', many: [2, 1], span: [0, 0, 0], lift: 8, pace: [7, 26] },
  { id: 'trevally', long: 4, body: { high: 0.4, wide: 0.15, fore: 0.35, blunt: 0.4, tail: [0.26, 0.44, 0.85], back: [0.35, 0.8, 0.12, 0.1], under: [0.45, 0.8, 0.11, 0.1], side: 0.22 }, coat: 'plain', hues: [0x7890a4, 0xf4fbff, 0x2c3c50], way: 'stream', where: 'wall', many: [5, 14], span: [12, 6, 24], lift: 30, pace: [20, 60] },
  { id: 'barracuda', long: 4.6, body: { high: 0.13, wide: 0.1, fore: 0.5, tail: [0.16, 0.24, 0.75], back: [0.68, 0.8, 0.08, 0.05], under: [0.68, 0.8, 0.07, 0.05], side: 0.07 }, coat: 'bands', hues: [0xb8ccd8, 0x4c6070, 0xf4fcff], way: 'whirl', where: 'hole', many: [1, 130], span: [52, 46, 0], lift: 60, pace: [0, 0] },
  { id: 'jack', long: 3, body: { high: 0.36, wide: 0.14, fore: 0.35, blunt: 0.35, tail: [0.24, 0.4, 0.85], back: [0.4, 0.82, 0.1, 0.1], under: [0.45, 0.82, 0.1, 0.1], side: 0.2 }, coat: 'plain', hues: [0x8ca8b8, 0xf0fbff, 0xffe070], way: 'whirl', where: 'open', many: [1, 130], span: [19, 15, 0], lift: 26, pace: [5, 14] },
  { id: 'clown', long: 1.05, body: { high: 0.42, wide: 0.2, tail: [0.18, 0.28, 0], back: [0.2, 0.8, 0.12, 0.05], under: [0.55, 0.8, 0.1, 0.05], side: 0.2 }, coat: 'clown', hues: [0xff6410, 0xfffaf0, 0x100804], way: 'cloud', where: 'home', many: [10, 5], span: [2.2, 1.1, 2.2], lift: 3, pace: [0, 0] },
  { id: 'shark', long: 13, body: { high: 0.17, wide: 0.15, fore: 0.36, tail: [0.22, 0.34, 0.5], back: [0.4, 0.55, 0.15, 0.1], under: [0.72, 0.8, 0.05, 0.05], side: 0.24, fine: true }, coat: 'shark', hues: [0x5c6c74, 0xf0f4f0, 0x0c1014], way: 'lone', where: 'wall', many: [6, 1], span: [0, 0, 0], lift: 14, pace: [13, 34] },
  { id: 'giant', long: 62, body: { high: 0.19, wide: 0.2, fore: 0.3, blunt: 0.55, tail: [0.2, 0.32, 0.45], back: [0.52, 0.64, 0.09, 0.08], under: [0.72, 0.78, 0.04, 0.04], side: 0.2, fine: true }, coat: 'spots', hues: [0x2c4a64, 0xe8f6ff, 0xd8e4e8], way: 'lone', where: 'open', many: [1, 1], span: [0, 0, 0], lift: 45, pace: [9, 12] },
  { id: 'dolphin', long: 9, body: { high: 0.2, wide: 0.18, fore: 0.38, blunt: 0.25, tail: [0.13, 0.34, 0.5], back: [0.42, 0.6, 0.12, 0.12], side: 0.16, flat: true, fine: true }, coat: 'shark', hues: [0x5c7488, 0xf0f6f8, 0x4c6070], way: 'leap', where: 'top', many: [1, 5], span: [24, 0, 20], lift: 0, pace: [36, 60] },
  { id: 'flier', long: 2.8, body: { high: 0.17, wide: 0.13, tail: [0.24, 0.3, 0.8], side: 0.5 }, coat: 'plain', hues: [0x2c6cc8, 0xf0fbff, 0xb8ecff], way: 'skim', where: 'top', many: [3, 34], span: [17, 0, 24], lift: 0, pace: [44, 44] },
];

/** A fish that looks along -z and is 1 long. `aTip` is 1 out on its fins and nought on its body. */
function shape(b: Body, small: boolean) {
  const c = new Coral(),
    N = b.fine ? 11 : small ? 4 : 6,
    R = b.fine ? 10 : small ? 4 : 6,
    fore = b.fore ?? 0.4,
    /** Half as high as it is there, `t` going from its nose to where its tail starts. */
    half = (from: number) => {
      const t = Math.max(from, 0);
      const u = t < fore ? t / fore : 1 - (t - fore) / (1 - fore),
        face = lerp(0.62, 0.34, b.blunt ?? 0);
      return (t < fore ? Math.sin((u * Math.PI) / 2) ** (2 * face) : 0.16 + 0.84 * smooth(0, 1, u) ** 0.8) * 0.5;
    },
    z = (t: number) => -0.5 + t * (1 - b.tail[0]),
    rows = Array.from({ length: N + 1 }, (_, j) => {
      const t = Math.max(0.004, (j / N) ** 1.15),
        h = half(t);
      return Array.from({ length: R + 1 }, (_, i) => {
        const a = (i / R) * TAU,
          x = Math.sin(a),
          y = Math.cos(a);
        return c.put(V(x * h * b.wide, y * h * b.high, z(t)), V(x / b.wide, y / b.high, (half(t + 0.02) - half(t - 0.02)) * -18).normalize(), 0);
      });
    });
  for (let j = 0; j < N; j++) for (let i = 0; i < R; i++) c.face(rows[j][i], rows[j + 1][i], rows[j][i + 1], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i + 1]);
  const end = c.put(V(0, 0, z(1) + 0.01), V(0, 0, 1), 0);
  for (let i = 0; i < R; i++) c.face(rows[N][i], end, rows[N][i + 1]);
  // its tail, upright or flat
  const [tl, th, fork] = b.tail,
    at = (y: number, w: number, tip: number) => c.put(b.flat ? V(y, 0, w) : V(0, y, w), b.flat ? V(0, 1) : V(1, 0.2).normalize(), tip),
    root = [at(0.05 * b.high, z(1) - 0.03, 0), at(-0.05 * b.high, z(1) - 0.03, 0)],
    mid = at(0, 0.5 - tl * fork * 0.72, 0.9),
    ends = [at(th / 2, 0.5, 1), at(-th / 2, 0.5, 1)];
  c.face(root[0], ends[0], mid, root[0], mid, root[1], root[1], mid, ends[1]);
  // along its back and its belly
  for (const [f, k] of [[b.back, 1], [b.under, -1]] as const) {
    if (!f) continue;
    const [from, to, high, sweep] = f,
      n = high > 0.5 || small || to - from < 0.2 ? 2 : 4;
    let was: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        t = lerp(from, to, u),
        foot = half(t) * b.high * 0.85 * k,
        h = high * (n === 2 ? (i === 1 ? 1 : i ? 0.12 : 0.05) : Math.sin(0.5 + u * 2.3)),
        on = [c.put(V(0, foot, z(t)), V(1, 0.3 * k).normalize(), 0.3), c.put(V(0, foot + h * k, z(t) + sweep * (n === 2 ? (i === 1 ? 1 : 0.6) : 1)), V(1, 0.3 * k).normalize(), 1)];
      if (i) c.face(was[0], was[1], on[0], on[0], was[1], on[1]);
      was = on;
    }
  }
  if (b.side)
    for (const k of [-1, 1]) {
      const x = half(0.34) * b.wide * 0.9,
        y = -0.18 * b.high,
        n = V(0.3 * k, 1, 0).normalize(),
        p = (dx: number, dy: number, t: number, tip: number) => c.put(V(k * (x + dx * b.side!), y + dy * b.side!, z(t)), n, tip);
      c.face(p(0, 0, 0.3, 0.2), p(1, -0.25, 0.46, 1), p(0.72, -0.25, 0.53, 1), p(0, 0, 0.3, 0.2), p(0.72, -0.25, 0.53, 1), p(0, 0, 0.42, 0.2));
    }
  return c.build();
}

/** A hollow where jellies gather. */
const BASIN = { x: 610, s: 7230 } as const;
const MOST = 10; // schools of a kind, as the shader has room for them
interface School {
  readonly at: THREE.Vector3;
  readonly way: THREE.Vector3;
  readonly to: THREE.Vector3;
  wait: number;
  scare: number;
  /** How long it has been out of the water, for those that leave it; below nought it is not there. */
  t: number;
}
interface Stock {
  readonly kind: Kind;
  readonly mesh: THREE.InstancedMesh;
  readonly schools: School[];
  readonly at: THREE.Vector4[];
  readonly go: THREE.Vector4[];
}

export class Fishes {
  readonly root = new THREE.Group();
  private readonly all: Stock[] = [];
  private readonly q = seeded(90210);
  /** Something has gone into the water, or come out of it. */
  onSplash: (at: THREE.Vector3, size: number) => void = () => {};

  /** Rock that they swim round. */
  private rocks: readonly Block[] = [];

  constructor(private readonly air: Air) {}
  *raise(rocks: readonly Block[]): Making<void> {
    this.rocks = rocks;
    for (const kind of KINDS) {
      const [schools, fish] = kind.many,
        n = schools * fish,
        by = new Float32Array(n * 4),
        who = new Float32Array(n),
        q = seeded(kind.id.length * 77 + n);
      // every school has the same places in it, so that those in the picture can be drawn and the rest left out
      for (let i = fish; i < n; i++) who[i] = Math.floor(i / fish);
      for (let i = 0; i < fish; i++) {
        // thicker in the middle than at the edges
        const r = () => (q() + q() - 1) * 1.2;
        by.set(kind.way === 'whirl' ? [q() * 2 - 1, (i / n) * 2 - 1, q() * 2 - 1, q()] : [r(), r(), r(), q()], i * 4);
      }
      for (let i = 1; i < schools; i++) by.copyWithin(i * fish * 4, 0, fish * 4);
      const g = shape(kind.body, kind.long < 2.2 && fish > 20),
        at = Array.from({ length: MOST }, () => new THREE.Vector4(0, -1e4, 0, 0)),
        go = Array.from({ length: MOST }, () => new THREE.Vector4(0, 0, -1, 0));
      g.setAttribute('aBy', new THREE.InstancedBufferAttribute(by, 4));
      g.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 1));
      const mesh = new THREE.InstancedMesh(g, this.skin(kind, at, go), n);
      mesh.frustumCulled = false;
      this.root.add(mesh);
      this.all.push({ kind, mesh, at, go, schools: Array.from({ length: schools }, () => ({ at: V(0, -1e4), way: V(0, 0, -1), to: V(), wait: 0, scare: 0, t: -1 })) });
      yield;
    }
    this.root.add(this.bloom());
  }
  /** Jellies, which drift where the water stands still: down the round hole, and in a hollow among the reefs. */
  private bloom() {
    const q = seeded(404),
      g = jelly(),
      n = 64,
      by = new Float32Array(n * 4),
      m = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: this.air.u,
          vertexShader: /* glsl */ `
            attribute float aTip; attribute vec4 aBy; uniform float uTime; varying vec3 vO, vN; varying float vT, vB;
            void main(){ float t = uTime * (1.3 + aBy.y * .6) + aBy.x * 30., beat = sin(t) * .5 + .5; vec3 p = position; p.xz *= 1. - .24 * beat * smoothstep(.9, -.1, p.y); p.y *= 1. + .16 * beat; p.xz += vec2(sin(t * .8 - aTip * 4.), cos(t * .7 - aTip * 3.4)) * aTip * .34;
              vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); w.xyz += vec3(sin(uTime * .11 + aBy.x * 9.) * 8., sin(t - .9) * .7 + sin(uTime * .07 + aBy.y * 20.) * 6., cos(uTime * .09 + aBy.y * 7.) * 8.); vO = w.xyz; vN = mat3(instanceMatrix) * normal; vT = aTip; vB = aBy.z; gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: /* glsl */ `
            varying vec3 vO, vN; varying float vT, vB; ${GL_SHORE}
            void main(){ vec3 V = normalize(cameraPosition - vO); float e = 1. - abs(dot(normalize(vN), V)); vec3 c = mix(vec3(.72, .90, 1.), vec3(1., .45, .80), vB); float a = vT > .0 ? .55 * (1. - vT) : .16 + .62 * e * e; gl_FragColor = vec4(shored(c, vO, vec3(0., 1., 0.), c * .35), a); }`,
        }),
        n,
      ),
      o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const down = i < 40,
        a = q() * TAU,
        r = Math.sqrt(q()) * (down ? HOLE.r * 0.66 : 75),
        x = (down ? HOLE.x : BASIN.x) + Math.sin(a) * r,
        z = START - (down ? HOLE.s : BASIN.s) + Math.cos(a) * r;
      o.position.set(x, down ? SEA - 20 - q() * 125 : Math.max(sand(x, z) + 7, SEA - 8 - q() * 22), z);
      o.rotation.set((q() - 0.5) * 0.5, q() * TAU, (q() - 0.5) * 0.5);
      o.scale.setScalar(1.6 + q() * q() * 4);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      by.set([q(), q(), q() < 0.5 ? q() * 0.25 : 1 - q() * 0.25, 0], i * 4);
    }
    g.setAttribute('aBy', new THREE.InstancedBufferAttribute(by, 4));
    m.renderOrder = 5;
    m.computeBoundingSphere();
    return m;
  }
  private skin(k: Kind, at: THREE.Vector4[], go: THREE.Vector4[]) {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        ...this.air.u,
        uAt: { value: at },
        uGo: { value: go },
        uHue: { value: k.hues.map(h => new THREE.Color(h)) },
        uSpan: { value: new THREE.Vector4(...k.span, k.long * (k.long < 5 && k.way !== 'skim' ? 1.4 : 1)) },
        uHow: { value: new THREE.Vector4(WAYS.indexOf(k.way), COATS.indexOf(k.coat), +!!k.body.flat, k.body.high) },
      },
      vertexShader: /* glsl */ `
        attribute float aTip, aWho; attribute vec4 aBy; uniform vec4 uAt[${MOST}], uGo[${MOST}], uSpan, uHow; uniform float uTime; uniform vec3 uLampAt; varying vec3 vO, vN, vP; varying float vT, vB;
        void main(){
          int i = int(aWho + .5); vec4 at = uAt[i], go = uGo[i], by = aBy; float id = floor(at.w / 4.); by.xz *= vec2(mod(id, 2.) < .5 ? 1. : -1., mod(id, 4.) < 1.5 ? 1. : -1.); float w = by.w, big = uSpan.w * (.78 + .44 * fract(w * 7.3)), way = uHow.x, t = uTime + id * 3.7, scare = at.w - id * 4.; vec3 f = normalize(go.xyz), c; if (uSpan.x <= 0.) big = uSpan.w * (.85 + .3 * fract(id * .37));
          vec3 side = normalize(vec3(-f.z, 0., f.x) + vec3(1e-5, 0., 0.));
          if (way < .5) { // stands over its place, and each looks where it likes, into the current for the most part
            c = by.xyz * uSpan.xyz * (1. - .35 * scare); c += vec3(sin(t * .7 + w * 40.), .5 * sin(t * .9 + w * 71.), cos(t * .6 + w * 53.)) * uSpan.xyz * .16; c.y -= scare * uSpan.y * .8; float a = sin(t * .31 + w * 60.) * 1.1 + (w - .5) * 1.2; f = normalize(f + side * a * (1. - scare) + vec3(0., .25 * sin(t * .8 + w * 31.), 0.) + vec3(by.x, -.2, by.z) * scare * 1.6);
          } else if (way < 1.5) { // one behind the other, in a ribbon that winds
            float z = by.z * uSpan.z, s = sin(z * .11 - t * .9) * uSpan.x * .55; c = side * (by.x * uSpan.x * (1. + 1.2 * scare) + s) + vec3(0., by.y * uSpan.y + sin(z * .07 - t * .6) * uSpan.y * .5, 0.) + f * z; f = normalize(f + side * -cos(z * .11 - t * .9) * uSpan.x * .06 + vec3(by.x, by.y, by.z) * scare * .7);
          } else if (way < 2.5) { // round and round, in a tower that is narrow in the middle
            float y = by.y, r = uSpan.x * (.62 + .38 * y * y) * (.84 + .22 * by.z) * (1. + .35 * scare), a = by.x * 3.1416 + t * (.9 + .5 * scare) * 9. / (r + 8.) + y * 1.3; c = vec3(cos(a) * r, y * uSpan.y + sin(t * .4 + a) * 1.6, sin(a) * r); f = normalize(vec3(-sin(a), .10 * cos(t * .4 + a), cos(a)));
          } else if (way < 3.5) { c = vec3(0.);
          } else if (way < 4.5) { // over the water and under it again, and deeper down for those that come or go
            float u = fract(t * .42 + w * 3.7), l = .46, a = (u - l * .5) / (l * .5), y = u < l ? (1. - a * a) * 7.5 : -6. * sin((u - l) / (1. - l) * 3.1416); c = side * by.x * uSpan.x + vec3(0., y - 1.5 - 17. * scare, 0.) + f * by.z * uSpan.z; f = normalize(f + vec3(0., u < l ? -a * .75 : -cos((u - l) / (1. - l) * 3.1416) * .8, 0.));
          } else { // out of the sea in one burst, on spread fins, and back
            float u = (go.w - abs(by.z) * .55) / (1.9 + w * .9); c = side * by.x * uSpan.x * (1. + .6 * u) + f * by.z * uSpan.z + vec3(0., u > 0. && u < 1. ? (1.2 + 4.2 * w) * sin(3.1416 * u) - .4 : -400., 0.); f = normalize(f + vec3(0., cos(3.1416 * clamp(u, 0., 1.)) * .22, 0.) + side * by.x * .25); }
          if (way < 3.5) big *= smoothstep(0., 1.6, go.w); // one that has only just turned up comes out of the blue bit by bit
          if (way < 2.5) { vec3 see = uLampAt - cameraPosition, m = at.xyz + c - cameraPosition; float on = clamp(dot(m, see) / max(dot(see, see), .01), 0., .8); big *= smoothstep(.5, 1.5, length(m - see * on) / uSpan.w); } // and none is in the way of the lens
          side = normalize(vec3(-f.z, 0., f.x) + vec3(1e-5, 0., 0.)); vec3 up = cross(side, f);
          vec3 p = position, n = normal; float beat = t * (way > 3.5 ? 9. : 26. / (uSpan.w + 1.6) * (1. + .8 * scare)) + w * 40., k = (p.z + .42) * (p.z + .42), b = sin(beat - p.z * 4.6) * (.055 + .16 * k) * (way > 4.5 ? .2 : 1.);
          if (uHow.z > .5) p.y += b; else p.x += b;
          vec3 o = at.xyz + c + (side * p.x + up * p.y - f * p.z) * big; if (way < 3.5) { float over = o.y - ${(SEA - 1.2).toFixed(1)}; if (over > 0.) o.y -= over; }
          vO = o; vN = side * n.x + up * n.y - f * n.z; vP = position; vT = aTip; vB = w; gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN, vP; varying float vT, vB; uniform vec3 uHue[3]; uniform vec4 uHow; ${GL_SHORE}
        void main(){
          vec3 N = normalize(vN), a = uHue[0], b = uHue[1], d = uHue[2], c = a; if (!gl_FrontFacing) N = -N; float coat = uHow.y, y = vP.y / uHow.w * 2., z = vP.z + .5, tail = smoothstep(.74, .82, z), e = .02;
          vec4 t = texture2D(uPage, vP.zy * vec2(.9, 1.1) + vB); float shine = .7 + .6 * t.r;
          if (coat < .5) c = mix(mix(b, a, smoothstep(-.45, .25, y)), d, max(tail, step(.6, vT)) * .75);
          else if (coat < 1.5) { c = mix(d, a, smoothstep(-.5, -.1, y)); c = mix(c, b, smoothstep(.17, .11, abs(y - .22)) + tail * .9); }
          else if (coat < 2.5) { float s = abs(fract(z * 6.2 + .1) - .5); c = mix(c, d, smoothstep(.1, -.5, y)); c = mix(c, b, smoothstep(.17, .23, s) * smoothstep(.92, .86, z)); c = mix(c, a, tail * .7); }
          else if (coat < 3.5) { float s = sin((y * 3. + z * 3.4) * 7.); c = mix(a, b, smoothstep(.1, .5, s) * step(.24, z)); c = mix(c, vec3(.02, .03, .10), smoothstep(.06, .03, abs(z - .17))); c = mix(c, d, tail); }
          else if (coat < 4.5) { vec2 q = vP.zy * vec2(34., 30.); q.x += step(1., mod(q.y, 2.)) * .5; float s = length(fract(q) - .5); c = mix(a, d, smoothstep(.3, .0, abs(y + .2)) * .35); c = mix(c, b, smoothstep(.30, .46, s) * .75 * smoothstep(.12, .22, z)); c = mix(c, b, smoothstep(.16, .10, z) * .6 + max(tail, step(.6, vT)) * .55); }
          else if (coat < 5.5) { vec2 q = vP.zy * vec2(30., 34.); vec2 g = floor(q); float h = fract(sin(dot(g, vec2(12.9, 78.2))) * 437.5); float s = length(fract(q) - .5 - (vec2(h, fract(h * 9.)) - .5) * .4); c = mix(mix(d, a, smoothstep(-.5, -.1, y)), b, smoothstep(.24 + .1 * h, .15, s) * smoothstep(-.6, -.2, y) * .9); }
          else if (coat < 6.5) { c = mix(b, a, smoothstep(-.22, .06, y + (t.r - .5) * .2)); c = mix(c, d, step(.9, vT) * .0 + smoothstep(.72, .98, vT) * .9); }
          else if (coat < 7.5) { float s = min(min(abs(z - .26), abs(z - .52)), abs(z - .76)); c = mix(a, d, smoothstep(.075, .06, s)); c = mix(c, b, smoothstep(.055, .045, s)); c = mix(c, d, step(.86, vT) * .8); }
          else { float s = smoothstep(.0, .05, sin(z * 9. + y * .7 + 1.9)); c = mix(a, b, s * smoothstep(.1, .16, z) * step(vT, .7)); c = mix(c, d, tail + smoothstep(.07, .03, abs(z - .6)) * .8); }
          // an eye
          vec2 ey = vec2((z - .13) * 1., (y - .22) * uHow.w * .5); float r = length(ey) / (uHow.x > 2.5 && uHow.x < 3.5 ? .016 : .030); if (vT < .1 && r < 1.) c = mix(vec3(.01), vec3(1.), smoothstep(.6, .8, r) * .9);
          c *= shine; vec3 V = normalize(cameraPosition - vO); float F = pow(1. - abs(dot(N, V)), 3.); c += vec3(.25, .4, .45) * F * .5;
          gl_FragColor = vec4(shored(c, vO, N, c * .10), 1.);
        }`,
    });
  }
  reset() {
    for (const s of this.all) for (const h of s.schools) h.at.set(0, -1e4, 0);
  }
  /** Whether a kind belongs in a place. */
  private fits(where: Where, x: number, z: number) {
    const s = START - z,
      deep = SEA - sand(x, z);
    if (s < LAGOON.from - 60 || s > LAGOON.to + 200 || Math.abs(x) > 960) return false;
    switch (where) {
      case 'reef':
        return deep > 7 && deep < 75 && reefy(x, z) > 0.45;
      case 'sand':
        return deep > 12 && deep < 60;
      case 'wall':
        return deep > 34 && Math.abs(x - brow(s)) < 190;
      case 'open':
        return deep > 55;
      default:
        return true;
    }
  }
  /** Looks for a place for a school, somewhere round the lens but not right before it. */
  private settle(k: Kind, h: School, eye: THREE.Vector3, way: THREE.Vector3, first: boolean) {
    const { q } = this;
    if (k.where === 'hole') {
      if (Math.hypot(eye.x - HOLE.x, eye.z - START + HOLE.s) > 230) return false;
      h.at.set(HOLE.x, SEA - k.lift, START - HOLE.s);
      h.t = 9;
      return true;
    }
    for (let i = 0; i < 7; i++) {
      const a = Math.atan2(way.x, way.z) + (q() - 0.5) * (first ? TAU : 3.4),
        r = first ? 30 + q() * 150 : 95 + q() * 90,
        x = eye.x + Math.sin(a) * r,
        z = eye.z + Math.cos(a) * r;
      if (!this.fits(k.where, x, z)) continue;
      h.at.set(x, this.height(k, x, z), z);
      if (this.rocks.some(b => b.mid.distanceTo(h.at) < b.reach + room(k) && b.far(h.at) < room(k))) continue;
      h.to.copy(h.at);
      h.way.set(q() - 0.5, 0, q() - 0.5).normalize();
      h.wait = q() * 2;
      h.scare = 0;
      h.t = first ? 1 : 0;
      return true;
    }
    h.at.set(eye.x, -1e4, eye.z);
    h.wait = 0.7 + q();
    return false;
  }
  private height(k: Kind, x: number, z: number) {
    const bed = sand(x, z);
    return clamp(bed + k.lift * (0.7 + 0.6 * this.q()), bed + 3, Math.max(bed + 3, SEA - 3 - k.span[1] * 0.6));
  }
  update(dt: number, lens: THREE.PerspectiveCamera, way: THREE.Vector3, ship: THREE.Vector3, speed: THREE.Vector3, homes: readonly THREE.Vector3[], first: boolean) {
    const { q } = this,
      pace = speed.length(),
      eye = lens.position;
    _view.setFromProjectionMatrix(_m.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse));
    for (const { kind: k, schools, at, go, mesh } of this.all) {
      let n = 0;
      // how far its fish are from the middle of a school, at most
      _ball.radius = 1.5 * Math.hypot(...k.span) + 2 * k.long + 8;
      schools.forEach((h, i) => {
        if (k.where === 'home') {
          const o = homes[i];
          if (!o || !_view.intersectsSphere(_ball.set(o, _ball.radius))) return;
          // a family goes by where its home is, as the list of those is a new one every few metres
          const id = Math.abs(Math.round(o.x * 7 + o.z * 13)) % 64;
          at[n].set(o.x, o.y + k.lift, o.z, smooth(24, 9, o.distanceTo(ship)) + id * 4);
          go[n++].set(Math.sin(id * 2.1), 0, Math.cos(id * 2.1), 9);
          return;
        }
        if (k.where === 'top') this.over(dt, k, h, eye, ship, speed, pace);
        else this.swim(dt, k, h, eye, way, ship, pace, first, q);
        if (h.at.y < 0 || h.at.distanceToSquared(eye) > 420 ** 2 || !_view.intersectsSphere(_ball.set(h.at, _ball.radius))) return;
        at[n].set(h.at.x, h.at.y, h.at.z, h.scare + i * 4);
        go[n++].set(h.way.x, h.way.y, h.way.z, h.t);
      });
      mesh.visible = n > 0;
      mesh.count = n * k.many[1];
    }
  }
  private swim(dt: number, k: Kind, h: School, eye: THREE.Vector3, way: THREE.Vector3, ship: THREE.Vector3, pace: number, first: boolean, q: () => number) {
    h.wait -= dt;
    h.t += dt;
    if (h.at.y < 0 || h.at.distanceToSquared(eye) > (k.long > 30 ? 340 : 210) ** 2) {
      if (first || h.wait < 0 || h.at.y > 0) if (!this.settle(k, h, eye, way, first)) return;
    }
    const off = _a.subVectors(h.at, ship),
      d = off.length(),
      big = k.way === 'lone',
      reach = (big ? 14 : 20) + Math.max(k.span[0], k.long) * 0.8,
      run = k.id === 'giant' ? 0 : smooth(reach, reach * 0.4, d) * smooth(2, 26, pace);
    h.scare = damp(h.scare, run, run > h.scare ? 8 : 0.7, dt);
    if (k.way === 'whirl' && k.where === 'hole') return;
    if (run > 0.25) {
      h.to.copy(h.at).addScaledVector(off.setY(off.y * 0.3).normalize(), 70);
      h.wait = 1.5;
    } else if (h.wait < 0 || h.at.distanceToSquared(h.to) < 64) {
      // on to somewhere near that suits it too
      h.wait = 5 + q() * 8;
      const far = k.way === 'cloud' ? 26 : 130;
      for (let i = 0; i < 5; i++) {
        const a = Math.atan2(h.way.x, h.way.z) + (q() - 0.5) * (1 + i * 1.3),
          x = h.at.x + Math.sin(a) * far,
          z = h.at.z + Math.cos(a) * far;
        if (!this.fits(k.where, x, z)) continue;
        h.to.set(x, this.height(k, x, z), z);
        break;
      }
    }
    _a.subVectors(h.to, h.at);
    // never into the rock that is before it
    const bed = Math.max(sand(h.at.x, h.at.z), sand(h.at.x + h.way.x * 24, h.at.z + h.way.z * 24)),
      least = bed + 2.5 + k.span[1] * 0.45 + k.long * k.body.high * 0.6,
      go = lerp(...k.pace, h.scare);
    if (_a.lengthSq() > 4) h.way.lerp(_a.normalize(), 1 - Math.exp(-dt * (k.way === 'cloud' ? 1.5 : 0.7 + h.scare * 2.4))).normalize();
    h.way.y = clamp(h.way.y, -0.45, 0.45);
    h.at.addScaledVector(h.way, go * dt);
    if (h.at.y < least) h.at.y = damp(h.at.y, least, 2.5, dt);
    h.at.y = Math.min(h.at.y, SEA - 2.5 - k.span[1] * 0.4);
    // round whatever stands there
    const wide = room(k);
    for (const b of this.rocks) {
      if (b.mid.distanceToSquared(h.at) > (b.reach + wide) ** 2) continue;
      const far = b.far(h.at);
      if (far > wide) continue;
      b.out(h.at, _a);
      h.at.addScaledVector(_a, Math.min(wide - far, (go + 4) * 1.3 * dt));
      h.way.addScaledVector(_a, dt * 4).normalize();
    }
  }
  /** Those that come out of the water keep a ship company that is low over it. */
  private over(dt: number, k: Kind, h: School, eye: THREE.Vector3, ship: THREE.Vector3, speed: THREE.Vector3, pace: number) {
    const { q } = this,
      high = ship.y - SEA,
      deep = SEA - sand(h.at.x, h.at.z);
    h.wait -= dt;
    _b.copy(speed).setY(0);
    if (k.way === 'skim') {
      h.t = h.at.y > 0 ? h.t + dt : -1;
      if (h.t > 3.6) h.at.y = -1e4;
      if (h.at.y > 0) return void h.at.addScaledVector(h.way, k.pace[0] * dt * smooth(3.4, 2.4, h.t));
      if (h.wait > 0 || high < 0 || high > 26 || pace < 24) return;
      _b.normalize();
      const r = 34 + pace * 0.75,
        x = ship.x + _b.x * r + (q() - 0.5) * 40,
        z = ship.z + _b.z * r + (q() - 0.5) * 40;
      h.wait = 2.5 + q() * 5;
      if (SEA - sand(x, z) < 4) return;
      h.at.set(x, SEA, z);
      h.way.copy(_b).applyAxisAngle(UP, (q() - 0.5) * 1.1);
      h.t = 0;
      for (let i = 0; i < 4; i++) this.onSplash(_a.copy(h.at).add(_c.set(rand(-12, 12), 0, rand(-12, 12))), 0.35);
      return;
    }
    // dolphins: they come from the side, run along, and turn off where it is shallow or the ship goes away
    if (h.at.y < 0 || h.at.distanceToSquared(eye) > 380 ** 2) {
      h.at.y = -1e4;
      if (h.wait > 0 || high < 0 || high > 70) return;
      h.wait = 1;
      const a = q() * TAU;
      h.at.set(ship.x + Math.sin(a) * 210, SEA, ship.z + Math.cos(a) * 210);
      if (SEA - sand(h.at.x, h.at.z) < 16) return void (h.at.y = -1e4);
      h.way.subVectors(ship, h.at).setY(0).normalize();
      h.t = 0;
      h.scare = 1;
    }
    h.t += dt;
    if (h.wait < 0) {
      h.wait = 1.2;
      // beside the ship, a little before it
      h.to.copy(ship).addScaledVector(_b, 1.1).add(_a.set(h.way.z, 0, -h.way.x).multiplyScalar(((h.t * 0.05) | 0) % 2 ? 34 : -34));
      if (high > 90 || high < -8 || h.t > 50) h.to.copy(h.at).addScaledVector(h.way, 200);
      for (let i = 0; i < 6; i++) {
        _a.subVectors(h.to, h.at).setY(0).normalize();
        if (SEA - sand(h.at.x + _a.x * 60, h.at.z + _a.z * 60) > 12) break;
        h.to.copy(h.at).addScaledVector(_a.applyAxisAngle(UP, (i % 2 ? 1 : -1) * (0.6 + i * 0.4)), 120);
      }
    }
    _a.subVectors(h.to, h.at).setY(0);
    const far = _a.length();
    h.way.lerp(_a.normalize(), 1 - Math.exp(-1.1 * dt)).setY(0).normalize();
    h.at.addScaledVector(h.way, clamp(pace * 0.9 + (far - 30) * 0.3, k.pace[0], k.pace[1]) * dt);
    h.at.y = SEA;
    // they come up out of the deep and go down again
    h.scare = clamp(h.scare + (deep < 9 || h.t > 70 ? dt : -dt) * 1.1, 0, 1);
    if (h.scare === 1 && h.t > 2) h.at.y = -1e4;
    // where each of them goes in and comes out: as the shader has it
    if (h.scare > 0.05) return;
    const all = this.all.find(s => s.kind === k)!,
      by = all.mesh.geometry.attributes.aBy,
      t = this.air.u.uTime.value;
    for (let i = 0; i < k.many[1]; i++) {
      const w = by.getW(i) * 3.7,
        u = (t * 0.42 + w) % 1,
        was = ((t - dt) * 0.42 + w + 1) % 1;
      if (u < was || (was < 0.46 && u >= 0.46)) this.onSplash(_a.copy(h.at).addScaledVector(h.way, by.getZ(i) * k.span[2] + 4).addScaledVector(_c.set(-h.way.z, 0, h.way.x), by.getX(i) * k.span[0]), 1);
    }
  }
}
/** How much room a school keeps to rock. */
const room = (k: Kind) => 1 + k.long * (k.way === 'lone' ? 0.33 : 0.5) + (k.way === 'cloud' ? 0.2 : 0.55) * k.span[0];
const UP = V(0, 1, 0),
  _a = V(),
  _b = V(),
  _c = V(),
  _m = new THREE.Matrix4(),
  _view = new THREE.Frustum(),
  _ball = new THREE.Sphere();
