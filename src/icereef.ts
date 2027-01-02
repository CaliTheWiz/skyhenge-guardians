/* SKYHENGE GUARDIANS / icereef.ts
   What lies under the frozen sea: the reef that it was. Heads of rock as high as houses with corals on them, pale and asleep, shoals that keep together and scatter when something large
   goes over, and jellies with a light of their own, all of which hide once the octopus has company down there. It is really down there, and the sea's ice is let through where it is clear (`see` in icelook.ts), so it slides past
   below like anything else that is further away. Corals and jellies light up under a ship that comes low. Only what is near is drawn: further off one sees no more than the sky in the ice. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, seeded, smooth } from './config';
import { RING, along, spot } from './icefield';
import { GL_BELOW, GL_SHORE, SEA } from './icelook';
import { noise } from './icework';
import type { Air } from './icelook';
import type { Making } from './making';
import type { Random } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far down the rock stands, and how far off any of it is drawn: behind the lens, and before it. */
const BED = -84,
  BACK = 90,
  AHEAD = 350;

/** Where three crystals stand under the ring: how far from its middle and which way. Each is on a rock of its own (beast.ts). */
export const DEPTHS: readonly (readonly [r: number, a: number])[] = [
  [118, 0.5],
  [132, 2.75],
  [126, 4.75],
];
/** Solids of few sides, with how near the tip each corner is (`aTip`), which is what glows. */
class Coral {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly tip: number[] = [];
  private readonly idx: number[] = [];
  put(p: THREE.Vector3, n: THREE.Vector3, tip: number) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    return this.tip.push(tip) - 1;
  }
  face(...i: number[]) {
    this.idx.push(...i);
  }
  limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, t0: number, t1: number, n = 5, cap = true) {
    const on = b.clone().sub(a).normalize(),
      u = (Math.abs(on.y) > 0.9 ? V(1) : V(0, 1)).cross(on).normalize(),
      v = on.clone().cross(u),
      at: number[] = [];
    for (let i = 0; i <= n; i++) {
      const k = (i / n) * TAU,
        d = u.clone().multiplyScalar(Math.cos(k)).addScaledVector(v, Math.sin(k));
      at.push(this.put(a.clone().addScaledVector(d, r0), d, t0), this.put(b.clone().addScaledVector(d, r1), d, t1));
    }
    for (let i = 0; i < n; i++) this.face(at[i * 2], at[i * 2 + 2], at[i * 2 + 1], at[i * 2 + 1], at[i * 2 + 2], at[i * 2 + 3]);
    if (!cap) return;
    const c = this.put(b.clone().addScaledVector(on, r1 * 0.7), on, t1);
    for (let i = 0; i < n; i++) this.face(at[i * 2 + 1], at[i * 2 + 3], c);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aTip', new THREE.Float32BufferAttribute(this.tip, 1));
    g.setIndex(this.idx);
    return g;
  }
}
/** Antlers. */
export function staghorn(q: Random, n = 5, fat = 1) {
  const c = new Coral();
  const grow = (from: THREE.Vector3, way: THREE.Vector3, r: number, long: number, deep: number) => {
    const to = from.clone().addScaledVector(way, long);
    c.limb(from, to, r, r * 0.72, 1 - (deep + 1) / 4, 1 - deep / 4, n, deep === 0);
    if (!deep) return;
    for (let i = 0; i < (deep === 3 ? 3 : 2); i++) {
      const a = q() * TAU;
      grow(to, way.clone().add(V(Math.cos(a) * 0.75, 0.25, Math.sin(a) * 0.75)).normalize(), r * 0.72, long * (0.7 + q() * 0.25), deep - 1);
    }
  };
  for (let i = 0; i < 3; i++) grow(V(Math.cos(i * 2.1) * 0.5, -0.4, Math.sin(i * 2.1) * 0.5), V(Math.cos(i * 2.1) * 0.6, 1, Math.sin(i * 2.1) * 0.6).normalize(), 0.3 * fat, 1.7, 3);
  return c.build();
}
/** A table: a stem, and plates with a frayed edge. */
function table(q: Random) {
  const c = new Coral();
  c.limb(V(0, -0.5), V(0.1, 2.4), 0.7, 0.45, 0, 0.2, 7, false);
  for (const [y, R, x] of [[2.4, 3.6, 0.1], [1.3, 2, 1.1]] as const) {
    const N = 22,
      rim = Array.from({ length: N }, () => 0.82 + q() * 0.3);
    for (const side of [1, -1]) {
      const at: number[][] = [0, 0.35, 0.7, 1].map(k =>
        Array.from({ length: N + 1 }, (_, i) => {
          const a = (i / N) * TAU,
            r = R * k * lerp(1, rim[i % N], k);
          return c.put(V(x + Math.cos(a) * r, y + k * k * 0.7 * (0.7 + 0.4 * Math.sin(a * 3)) + (side > 0 ? 0.1 : -0.18) * (1 - k * 0.8), Math.sin(a) * r), V(-Math.cos(a) * 0.3 * side, side, -Math.sin(a) * 0.3 * side).normalize(), k ** 5);
        }),
      );
      for (let j = 0; j < 3; j++) for (let i = 0; i < N; i++) side > 0 ? c.face(at[j][i], at[j][i + 1], at[j + 1][i], at[j + 1][i], at[j][i + 1], at[j + 1][i + 1]) : c.face(at[j][i], at[j + 1][i], at[j][i + 1], at[j + 1][i], at[j + 1][i + 1], at[j][i + 1]);
    }
  }
  return c.build();
}
/** A fan of fine branches, all in one plane. */
export function fan(q: Random, n = 3, fat = 1) {
  const c = new Coral();
  const grow = (x: number, y: number, a: number, long: number, deep: number) => {
    const u = x + Math.sin(a) * long,
      v = y + Math.cos(a) * long;
    c.limb(V(x, y, 0), V(u, v, 0), (0.05 + deep * 0.045) * fat, (0.04 + deep * 0.035) * fat, 1 - (deep + 1) / 5, 1 - deep / 5, n, deep === 0);
    if (deep) for (const k of [-1, 1]) grow(u, v, a + k * (0.3 + q() * 0.28), long * (0.74 + q() * 0.18), deep - 1);
  };
  for (const a of [-0.5, 0, 0.5]) grow(0, -0.3, a, 1.5, 4);
  return c.build();
}
/** Pipes, open at the top. */
function pipes(q: Random) {
  const c = new Coral();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      r = 0.5 * Math.sqrt(i),
      from = V(Math.cos(a) * r, -0.5, Math.sin(a) * r),
      to = from.clone().add(V(Math.cos(a) * r * 0.5, 2.2 + q() * 2.2, Math.sin(a) * r * 0.5));
    c.limb(from, to, 0.3, 0.46, 0, 1, 7, false);
    c.limb(to, to.clone().lerp(from, 0.35), 0.4, 0.2, 0.7, 0, 7, false);
  }
  return c.build();
}
/** A brain: round, with folds. */
function brain() {
  const g = new THREE.IcosahedronGeometry(1, 5),
    p = g.attributes.position,
    tip = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const v = V().fromBufferAttribute(p, i),
      n = noise(v.x * 2.6 + 5, v.y * 2.6, v.z * 2.6),
      f = Math.abs(Math.sin(n * 17));
    tip[i] = f * 0.5;
    v.multiplyScalar(1.5 + 0.16 * f);
    p.setXYZ(i, v.x, Math.max(-0.5, v.y * 0.86), v.z);
  }
  g.setAttribute('aTip', new THREE.BufferAttribute(tip, 1));
  g.computeVertexNormals();
  return g;
}
/** How high the rock is, `u` being how far from its middle as a share of the whole, in shares of its own height. */
const rise = (x: number, z: number, u: number) => Math.max(0, 1 - u * u) ** 0.7 * (0.62 + 0.62 * noise(x * 3.1 + 9, 2.2, z * 3.1)) - 0.06;
export function head() {
  const c = new Coral(),
    A = 30,
    R = 10,
    at = Array.from({ length: R + 1 }, (_, j) =>
      Array.from({ length: A + 1 }, (_, i) => {
        const a = ((i % A) / A) * TAU,
          u = (j / R) ** 0.8,
          x = Math.cos(a) * u,
          z = Math.sin(a) * u;
        return c.put(V(x, rise(x, z, u), z), V(0, 1), 0);
      }),
    );
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) c.face(at[j][i], at[j][i + 1], at[j + 1][i], at[j + 1][i], at[j][i + 1], at[j + 1][i + 1]);
  const g = c.build();
  g.computeVertexNormals();
  return g;
}
/** A fish that looks along -z, 1 long. */
function fish() {
  const c = new Coral(),
    up = (y: number, z: number, t: number, n: THREE.Vector3) => c.put(V(0, y, z), n, t);
  for (const k of [-1, 1]) {
    const n = V(k, 0.3, 0).normalize(),
      mid = c.put(V(0.11 * k, 0, -0.12), n, 0.2),
      rim = [[0, -0.5], [0.17, -0.28], [0.25, 0], [0.13, 0.28], [0.03, 0.4], [-0.03, 0.4], [-0.12, 0.28], [-0.22, 0], [-0.15, -0.28]].map(([y, z]) => up(y, z, 0, n));
    rim.forEach((r, i) => (k > 0 ? c.face(mid, r, rim[(i + 1) % rim.length]) : c.face(mid, rim[(i + 1) % rim.length], r)));
    const t = [up(0, 0.36, 0.5, n), up(0.22, 0.66, 1, n), up(0, 0.56, 1, n), up(-0.22, 0.66, 1, n)];
    k > 0 ? c.face(t[0], t[1], t[2], t[0], t[2], t[3]) : c.face(t[0], t[2], t[1], t[0], t[3], t[2]);
  }
  return c.build();
}
/** A bell with its threads. Tip is how far down a thread. */
function jelly() {
  const c = new Coral(),
    N = 12,
    rows = [0, 0.4, 0.75, 1, 1.05].map((u, j) => Array.from({ length: N + 1 }, (_, i) => {
      const a = (i / N) * TAU,
        d = V(Math.cos(a) * u, Math.sqrt(Math.max(0, 1 - Math.min(1, u) ** 2)) * 0.8 - (j === 4 ? 0.2 : 0), Math.sin(a) * u);
      return c.put(d, V(d.x, d.y + 0.2, d.z).normalize(), 0);
    }));
  for (let j = 0; j < 4; j++) for (let i = 0; i < N; i++) c.face(rows[j][i], rows[j][i + 1], rows[j + 1][i], rows[j + 1][i], rows[j][i + 1], rows[j + 1][i + 1]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      r = i % 2 ? 0.85 : 0.35,
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      w = 0.05;
    let last = [c.put(V(x - w, -0.1, z), V(0, 0, 1), 0.02), c.put(V(x + w, -0.1, z), V(0, 0, 1), 0.02)];
    for (let j = 1; j <= 5; j++) {
      const y = -0.1 - j * (i % 2 ? 0.62 : 0.4),
        k = w * (1 - j / 6),
        next = [c.put(V(x - k, y, z), V(0, 0, 1), j / 5), c.put(V(x + k, y, z), V(0, 0, 1), j / 5)];
      c.face(last[0], last[1], next[0], next[0], last[1], next[1]);
      last = next;
    }
  }
  return c.build();
}

const TONES = [0xe0707c, 0xf0a05a, 0x6fd0bc, 0xa584e0, 0xe8dcae, 0xe86aa4, 0x86b4f0].map(h => new THREE.Color(h));
/** All of one kind, in the order of the way: which of them are near is looked up, and only those are handed over. */
interface Kind {
  readonly mesh: THREE.InstancedMesh;
  readonly tone: THREE.InstancedBufferAttribute;
  readonly all: { readonly s: number; readonly m: THREE.Matrix4; readonly c: THREE.Color; readonly by: number }[];
}
interface Shoal {
  readonly at: THREE.Vector3;
  readonly way: THREE.Vector3;
  readonly to: THREE.Vector3;
  wait: number;
  scare: number;
}
const SHOALS = 7,
  EACH = 42,
  JELLIES = 64;

export class IceReef {
  readonly root = new THREE.Group();
  private readonly kinds: Kind[] = [];
  private readonly shoals: Shoal[] = Array.from({ length: SHOALS }, () => ({ at: V(0, -1e4), way: V(0, 0, -1), to: V(), wait: 0, scare: 0 }));
  private readonly u = { uAt: { value: Array.from({ length: SHOALS }, () => new THREE.Vector4()) }, uGo: { value: Array.from({ length: SHOALS }, () => new THREE.Vector4()) } };
  private from = -1e9;
  private side = 0;
  private bed!: THREE.Mesh;
  private readonly life: THREE.Object3D[] = [];
  /** The heads of rock: where each is, how wide and how high, and how it is turned. */
  private readonly heads: { s: number; x: number; z: number; r: number; h: number; c: number; n: number; y?: number }[] = [];
  private readonly q = seeded(5150);
  /** How high the sand is in the free reef, once there is one (lagoon.ts), and that everybody is out there and may look any way. */
  private sand: ((x: number, z: number) => number) | null = null;
  out = false;

  constructor(private readonly air: Air) {}
  *raise(): Making<void> {
    const q = seeded(2024),
      made = [head(), staghorn(q), table(q), fan(q), pipes(q), brain()];
    yield;
    made.forEach((g, i) => {
      const n = i ? 190 : 70,
        tone = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4),
        mesh = new THREE.InstancedMesh(g, this.skin(i === 0), n);
      g.setAttribute('aTone', tone);
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
      this.kinds.push({ mesh, tone, all: [] });
    });
    const o = new THREE.Object3D();
    const rocks: [s: number, a: number, r: number, h: number][] = [];
    for (let s = -40, k = 1; s < RING.s - 190; s += 46 + q() * 34, k = -k) rocks.push([s, k * (18 + q() * 72), 17 + q() * 21, 34 + q() * 32]); // where the ice is swept clean: to both sides of the middle in turn, and now and then right under it
    // and a whole garden of them under the ring, with room between them for something large
    for (const [r, a] of DEPTHS) rocks.push([RING.s - Math.cos(a) * r, Math.sin(a) * r, 31, 40]);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4,
        r = 40 + Math.sqrt(i / 26) * 245,
        at = [RING.s - Math.cos(a) * r, Math.sin(a) * r] as const;
      if (DEPTHS.some(([d, b]) => Math.hypot(RING.s - Math.cos(b) * d - at[0], Math.sin(b) * d - at[1]) < 62)) continue;
      rocks.push([...at, 15 + q() * 19, 18 + q() * 30]);
    }
    for (const [s, a, r, h] of rocks) {
      const turn = q() * TAU,
        p = spot(s, a, BED);
      o.position.copy(p);
      o.rotation.set(0, turn, 0);
      o.scale.set(r, h, r);
      o.updateMatrix();
      this.kinds[0].all.push({ s, m: o.matrix.clone(), c: new THREE.Color(0xaab4a4), by: q() });
      this.heads.push({ s, x: p.x, z: p.z, r, h, c: Math.cos(turn), n: Math.sin(turn) });
      const main = (q() * TONES.length) | 0;
      for (let i = 0, n = 7 + q() * 7; i < n; i++) {
        const b = q() * TAU,
          u = Math.sqrt(q()) * 0.8,
          x = Math.cos(b) * u,
          z = Math.sin(b) * u,
          kind = 1 + ((q() * 5) | 0),
          size = (kind === 5 ? 1.1 : 1.25) * (0.8 + q() * 0.9);
        o.position.set(x, rise(x, z, u), z).applyMatrix4(this.kinds[0].all.at(-1)!.m);
        // nothing grows into the ice
        const room = SEA - 2.2 - o.position.y;
        o.scale.setScalar(Math.min(size, room / 6));
        o.rotation.set((q() - 0.5) * 0.4 + z * 0.3, q() * TAU, (q() - 0.5) * 0.4 - x * 0.3);
        o.updateMatrix();
        this.kinds[kind].all.push({ s, m: o.matrix.clone(), c: TONES[q() < 0.6 ? main : (q() * TONES.length) | 0], by: q() });
      }
    }
    yield;
    this.root.add((this.life[0] = this.swarm()), (this.life[1] = this.bloom(q)));
    yield;
    this.root.add((this.bed = this.floor()));
  }
  /** The rest of it, past the ring, where the sea is shallow and the sun gets down to it: `spots` says where a head stands, how wide and how high. */
  grow(sand: (x: number, z: number) => number, spots: readonly (readonly [x: number, z: number, r: number, h: number])[]) {
    const q = seeded(61),
      o = new THREE.Object3D();
    this.sand = sand;
    for (const [x, z, r, h] of spots) {
      const turn = q() * TAU,
        s = along(z),
        y = sand(x, z) - 3 - SEA;
      o.position.set(x, SEA + y, z);
      o.rotation.set(0, turn, 0);
      o.scale.set(r, h, r);
      o.updateMatrix();
      const m = o.matrix.clone();
      this.kinds[0].all.push({ s, m, c: new THREE.Color(0xc4bea4), by: q() });
      this.heads.push({ s, x, z, r, h, c: Math.cos(turn), n: Math.sin(turn), y });
      const main = (q() * TONES.length) | 0;
      for (let i = 0, n = 8 + r * 0.32; i < n; i++) {
        const b = q() * TAU,
          u = Math.sqrt(q()) * 0.92,
          cx = Math.cos(b) * u,
          cz = Math.sin(b) * u,
          kind = 1 + ((q() * 5) | 0);
        o.position.set(cx, rise(cx, cz, u), cz).applyMatrix4(m);
        const room = SEA - 1.4 - o.position.y;
        if (room < 2) continue;
        o.scale.setScalar(Math.min(1.5 + q() * 1.6, room / 5));
        o.rotation.set((q() - 0.5) * 0.4, q() * TAU, (q() - 0.5) * 0.4);
        o.updateMatrix();
        this.kinds[kind].all.push({ s, m: o.matrix.clone(), c: TONES[q() < 0.55 ? main : (q() * TONES.length) | 0], by: q() });
      }
    }
  }
  /** What the light down there does to a thing is the same for all of them: see `sunk`. */
  private skin(rock: boolean) {
    return new THREE.ShaderMaterial({
      uniforms: this.air.u,
      vertexShader: /* glsl */ `
        attribute float aTip; attribute vec4 aTone; varying vec3 vO, vN; varying vec4 vC; varying float vT; uniform float uTime;
        void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); w.x += sin(uTime * .7 + w.z * .1 + aTone.a * 6.) * aTip * .22; vO = w.xyz; vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vC = aTone; vT = aTip; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN; varying vec4 vC; varying float vT; ${GL_SHORE}
        void main(){ float g = texture2D(uPage, vO.xz * .05 + vO.y * .03).r; vec3 c = vC.rgb * (.55 + .7 * g);
          ${rock ? 'c = mix(c, vec3(.40, .20, .26), smoothstep(.5, .7, texture2D(uPage, vO.xz * .017).r) * .7);' : 'c = mix(c, vec3(.92, .95, .9), vT * mix(.35, .10, uFree.x));'}
          float by = woken(vO); gl_FragColor = vec4(shored(c, vO, normalize(vN), vC.rgb * (${rock ? '.0' : '.05 + .95 * vT'}) * by * mix(1., .10, uFree.x)), 1.); }`,
    });
  }
  private floor() {
    const m = new THREE.Mesh(
      new THREE.CircleGeometry(620, 24).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: this.air.u,
        vertexShader: 'varying vec3 vO; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vO; ${GL_BELOW} void main(){ float s = texture2D(uPage, vO.xz * .0021).r, w = texture2D(uPage, vO.xz * vec2(.011, .004) + s * .1).r; gl_FragColor = vec4(sunk(mix(vec3(.10, .15, .15), vec3(.30, .33, .27), w) * (.5 + s), vO, vec3(0., 1., 0.), vec3(0.)), 1.); }`,
      }),
    );
    m.frustumCulled = false;
    m.position.y = SEA + BED - 1;
    return m;
  }
  /** Shoals. Where each is goes in from here, and every fish finds its own place in it. */
  private swarm() {
    const q = seeded(88),
      n = SHOALS * EACH,
      g = fish(),
      by = new Float32Array(n * 4),
      who = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      by.set([q() * 2 - 1, q() * 2 - 1, q() * 2 - 1, q()], i * 4);
      who[i] = Math.floor(i / EACH);
    }
    g.setAttribute('aBy', new THREE.InstancedBufferAttribute(by, 4));
    g.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 1));
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { ...this.air.u, ...this.u },
        vertexShader: /* glsl */ `
          attribute float aTip, aWho; attribute vec4 aBy; uniform vec4 uAt[${SHOALS}], uGo[${SHOALS}]; uniform float uTime; varying vec3 vO, vN, vC; varying float vT;
          void main(){
            int i = int(aWho + .5); vec4 at = uAt[i], go = uGo[i]; float t = uTime * (1.1 + aBy.w * .5), wide = mix(1., 3.1, at.w);
            vec3 f = normalize(vec3(go.x, 0., go.z) + vec3(aBy.x, 0., aBy.z) * at.w * 1.6), r = vec3(-f.z, 0., f.x);
            vec3 c = vec3(aBy.x * 7., aBy.y * 2.2, aBy.z * 7.); c += vec3(sin(t + aBy.w * 20.), .35 * sin(t * 1.3 + aBy.x * 9.), cos(t * .9 + aBy.w * 31.)) * 1.3; c *= vec3(wide, 1., wide);
            float big = 1.5 + aBy.w * 1.1; vec3 p = position * big; p.x += sin(uTime * (9. + at.w * 9.) + aBy.w * 40. + position.z * 4.) * .16 * (position.z + .5) * big;
            vec3 o = at.xyz + c + r * p.x + vec3(0., p.y, 0.) - f * p.z; o.y = min(o.y, ${(SEA - 2).toFixed(1)}); vO = o; vN = r * normal.x + vec3(0., normal.y, 0.); vT = aTip;
            float k = mod(aWho, 3.); vC = k < .5 ? vec3(1., .62, .22) : k < 1.5 ? vec3(.55, .82, 1.) : vec3(1., .86, .45); gl_Position = projectionMatrix * viewMatrix * vec4(o, 1.);
          }`,
        fragmentShader: `varying vec3 vO, vN, vC; varying float vT; ${GL_BELOW} void main(){ gl_FragColor = vec4(sunk(mix(vC, vec3(.95), step(.45, fract(vT * 2.)) * .4), vO, normalize(vN), vC * (.10 + .5 * woken(vO))), 1.); }`,
      }),
      n,
    );
    m.frustumCulled = false;
    return m;
  }
  /** Jellies, hanging in the dark along the whole way. They never leave their place by much. */
  private bloom(q: Random) {
    const g = jelly(),
      by = new Float32Array(JELLIES * 4),
      m = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: this.air.u,
          vertexShader: /* glsl */ `
            attribute float aTip; attribute vec4 aBy; uniform float uTime; varying vec3 vO, vN; varying float vT, vB;
            void main(){ float t = uTime * (1.5 + aBy.y * .8) + aBy.x * 30., beat = sin(t) * .5 + .5; vec3 p = position; float in1 = 1. - .24 * beat * smoothstep(.9, -.1, p.y); p.xz *= in1; p.y *= 1. + .16 * beat; p.xz += vec2(sin(t * .8 - aTip * 4.), cos(t * .7 - aTip * 3.4)) * aTip * .34;
              vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); w.xyz += vec3(sin(uTime * .13 + aBy.x * 9.) * 7., sin(t - .9) * .5, cos(uTime * .11 + aBy.y * 7.) * 7.); vO = w.xyz; vN = mat3(instanceMatrix) * normal; vT = aTip; vB = aBy.z; gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: /* glsl */ `
            varying vec3 vO, vN; varying float vT, vB; ${GL_BELOW}
            void main(){ vec3 V = normalize(cameraPosition - vO); float e = 1. - abs(dot(normalize(vN), V)); vec3 c = mix(vec3(.16, .85, .95), vec3(1., .30, .85), vB); float a = vT > .0 ? .5 * (1. - vT) : .12 + .7 * e * e; gl_FragColor = vec4(c * a * (.5 + 2.2 * woken(vO)) * dimmed(vO), 1.); }`,
        }),
        JELLIES,
      ),
      o = new THREE.Object3D();
    for (let i = 0; i < JELLIES; i++) {
      // in small groups
      const s = 60 + Math.floor(i / 4) * ((RING.s - 400) / (JELLIES / 4)) + q() * 34,
        a = Math.sin(Math.floor(i / 4) * 2.4) * 62 + (q() - 0.5) * 44;
      spot(s, a, -5.5 - q() * 9, o.position);
      o.rotation.set((q() - 0.5) * 0.5, q() * TAU, (q() - 0.5) * 0.5);
      o.scale.setScalar(1.3 + q() * 1.5);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      by.set([q(), q(), q() < 0.5 ? q() * 0.25 : 1 - q() * 0.25, q()], i * 4);
    }
    g.setAttribute('aBy', new THREE.InstancedBufferAttribute(by, 4));
    m.frustumCulled = false;
    m.renderOrder = -6; // ahead of the sea, which lies over them
    return m;
  }

  /** What swims here has gone into hiding once somebody is down there with the octopus. */
  hush(on: boolean) {
    for (const o of this.life) o.visible = !on || this.out;
  }
  /** Its own flat bed is not needed where there is sand (lagoon.ts). */
  bare(on: boolean) {
    this.bed.visible = !on;
  }
  /** How high the bed is somewhere. */
  ground(x: number, z: number) {
    const s = along(z);
    let y = this.sand && (this.out || s > RING.s + 260) ? this.sand(x, z) - SEA : BED;
    for (const h of this.heads) {
      if (Math.abs(h.s - s) > h.r) continue;
      const dx = (x - h.x) / h.r,
        dz = (z - h.z) / h.r,
        u = Math.hypot(dx, dz);
      if (u < 1) y = Math.max(y, (h.y ?? BED) + h.h * rise(dx * h.c - dz * h.n, dx * h.n + dz * h.c, u));
    }
    return SEA + y;
  }
  reset() {
    this.from = -1e9;
    for (const h of this.shoals) h.at.set(0, -1e4, 0);
  }
  /** `ship` is what goes over it, and `dark` what swims between it and the ice: both scare what lives there. */
  update(dt: number, ship: THREE.Vector3, low: number, dark: THREE.Vector3) {
    const s = along(ship.z);
    this.bed.position.x = ship.x;
    this.bed.position.z = ship.z;
    const { out } = this;
    if (Math.abs(s - this.from) > 24 || (out && Math.abs(ship.x - this.side) > 24)) {
      this.from = s;
      this.side = ship.x;
      for (const k of this.kinds) {
        let n = 0;
        for (const c of k.all) {
          if (c.s < s - (out ? 420 : s > RING.s - 340 ? 330 : BACK) || c.s > s + (out ? 420 : AHEAD) || (out && Math.abs(c.m.elements[12] - ship.x) > 420)) continue;
          if (n >= k.tone.count) break;
          k.mesh.setMatrixAt(n, c.m);
          k.tone.setXYZW(n++, c.c.r, c.c.g, c.c.b, c.by);
        }
        k.mesh.count = n;
        k.mesh.instanceMatrix.needsUpdate = k.tone.needsUpdate = true;
      }
    }
    this.shoals.forEach((h, i) => {
      const off = h.at.z - ship.z,
        { q } = this;
      if (h.at.y < 0 || off > 130 || off < -520) {
        // it was left behind: another one, further on
        const on = h.at.y < 0 ? 60 + i * 55 : 300 + q() * 120;
        spot(s + on, (q() - 0.5) * 150 + (out ? ship.x : 0), -4.5 - q() * 6, h.at);
        h.wait = 0;
        h.scare = 0;
      }
      if ((h.wait -= dt) < 0) {
        h.wait = 2.5 + q() * 4;
        const a = q() * TAU;
        h.to.copy(h.at).add(_a.set(Math.cos(a) * 46, 0, Math.sin(a) * 46));
        if (!out) h.to.x = clamp(h.to.x, spot(along(h.at.z), 0, 0, _b).x - 90, _b.x + 90);
        h.to.y = SEA - 4.5 - q() * 7;
      }
      let run = 0;
      for (const [p, r, k] of [[ship, 34, low], [dark, 74, 1]] as const) {
        const d = _a.subVectors(h.at, p).setY(0),
          near = smooth(r, r * 0.35, d.length()) * k;
        if (near > run) {
          run = near;
          h.to.copy(h.at).addScaledVector(d.normalize(), 60);
          h.wait = 1.4;
        }
      }
      h.scare = damp(h.scare, run, run > h.scare ? 9 : 0.8, dt);
      _a.subVectors(h.to, h.at);
      if (_a.lengthSq() > 9) h.way.lerp(_a.normalize(), 1 - Math.exp(-dt * (1.2 + h.scare * 6))).normalize();
      h.at.addScaledVector(h.way, dt * (6 + 34 * h.scare));
      h.at.y = clamp(h.at.y, SEA - 13, SEA - 4);
      this.u.uAt.value[i].set(h.at.x, h.at.y, h.at.z, h.scare);
      this.u.uGo.value[i].set(h.way.x, 0, h.way.z, 0);
    });
  }
}
const _a = V(),
  _b = V();
