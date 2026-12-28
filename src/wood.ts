/* SKYHENGE GUARDIANS / wood.ts
   The broken wood: a red autumn forest at night, cracked into pieces that hang under a broken moon. It is built the first time
   somebody flies in, far from everything else there is, and while you are in it the rest of the world is put away. */
import * as THREE from 'three';
import { TAU, clamp, fbm, lerp, seeded, smooth } from './config';
import { WOOD } from './layout';
import { beam } from './shard';
import { GL_NOISE, GL_SKY, SUN, TIME, lensFade } from './textures';
import { GeoBatch, M } from './world';
import type { Collider, Hoop, EnergyRing, Tree } from './types';
import type { WorldBuilder } from './world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  HUES = [new THREE.Color(0.2, 1.5, 2.1), new THREE.Color(2.0, 0.4, 1.7), new THREE.Color(1.7, 1.6, 2.0)],
  REDS = [0xd8432a, 0xe8692c, 0xb52a34, 0xf0913a],
  NEAR = 4, // kinds of tree made to be looked at close by. The rest are only ever far off
  LOW = 0.55, // where along its underside a piece is broken off
  _m = new THREE.Matrix4();

/** The pieces with a level top, which can be flown round and stood on: x, z, height, radius, trees. The first is the clearing. */
const FLAT: readonly (readonly [x: number, z: number, y: number, r: number, trees: number])[] = [
  [0, 0, 0, WOOD.clearing, 12],
  [104, 12, 24, 23, 7],
  [74, -86, -18, 27, 10],
  [-6, -112, 34, 24, 8],
  [-92, -66, 4, 28, 11],
  [-106, 34, 40, 22, 7],
  [-46, 104, -10, 26, 9],
  [122, -58, 68, 15, 4],
  [-44, -34, 74, 14, 4],
];
/** The rest of it, thrown about beyond reach: place, size, trees, and how it lies. */
const THROWN: readonly (readonly [x: number, y: number, z: number, r: number, trees: number, tip: number, turn: number, lean: number])[] = [
  [-230, -30, -120, 46, 17, 0.3, 0.6, -0.5],
  [215, 40, -150, 40, 15, 0.2, 0.2, 0.9],
  [-60, 120, -235, 34, 12, 2.7, 0.3, 0.25],
  [120, -70, -230, 44, 16, 0.1, 1, -0.2],
  [240, -20, 60, 42, 15, -0.2, 2, -0.45],
  [-245, 70, 60, 38, 14, 0.4, 1.4, 0.8],
  [-150, -60, 190, 44, 15, -0.3, 0.7, 0.3],
  [120, 30, 235, 40, 14, -0.35, 2.4, -0.6],
  [-20, 100, 230, 28, 9, 2.6, 0.5, 0.3],
  [170, 150, -40, 24, 7, 2.9, 1.2, -0.4],
  [-180, 160, -60, 26, 8, -2.6, 0.2, 0.5],
  [-20, -90, -40, 40, 12, 0.15, 1.1, 0.12],
];

/** The outline of a piece: straight edges between corners set evenly round it, some further out than others. */
interface Slab {
  readonly rim: readonly THREE.Vector2[];
  readonly r: number;
  readonly deep: number;
  readonly seed: number;
}
interface Piece extends Slab {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}
const slab = (seed: number, r: number, deep: number, wob = 0.5): Slab => {
  const q = seeded(seed),
    n = 7 + Math.floor(q() * 3);
  return { r, deep, seed, rim: Array.from({ length: n }, (_, i) => new THREE.Vector2(Math.cos((i / n) * TAU), Math.sin((i / n) * TAU)).multiplyScalar(r * (1 + (q() - 0.5) * wob))) };
};
/** How far it is to the edge, going one way from the middle. */
const reach = ({ rim }: Slab, a: number) => {
  const n = rim.length,
    i = Math.floor(((a / TAU + 1) % 1) * n) % n,
    p = rim[i],
    q = rim[(i + 1) % n],
    c = Math.cos(a),
    s = Math.sin(a);
  return (p.x * q.y - p.y * q.x) / (c * (q.y - p.y) - s * (q.x - p.x));
};
const roll = (s: Slab, x: number, z: number, out: number) => 3.2 * (fbm(x * 0.07 + s.seed, z * 0.07) - 0.45) * smooth(1, 0.7, out),
  under = (s: Slab, out: number) => (out > LOW ? -s.deep * 0.8 * ((1 - out) / (1 - LOW)) : -s.deep * lerp(1.7, 0.8, out / LOW));

/** A branch or a trunk through some points, thinner toward its end. */
function limb(b: GeoBatch, pts: readonly THREE.Vector3[], w0: number, w1: number, n: number, colour: number) {
  const c = new THREE.Color(colour),
    X = V(1, 0, 0),
    rings = pts.map((p, i) => {
      const d = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(),
        x = X.clone().addScaledVector(d, -X.dot(d)).normalize(),
        z = d.clone().cross(x),
        w = lerp(w0, w1, i / (pts.length - 1));
      return Array.from({ length: n }, (_, j) => p.clone().addScaledVector(x, Math.cos((j / n) * TAU) * w).addScaledVector(z, -Math.sin((j / n) * TAU) * w));
    });
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      b.tri(rings[i][j], rings[i][k], rings[i + 1][k], c);
      b.tri(rings[i][j], rings[i + 1][k], rings[i + 1][j], c);
    }
}
/** One tree, pale and bent, with its leaves in heaps. */
function tree(seed: number, fine: boolean) {
  const b = new GeoBatch(seeded(seed)),
    c = new THREE.Color(),
    q = seeded(seed + 40),
    h = 14 + q() * 7,
    lx = (q() - 0.5) * 5,
    lz = (q() - 0.5) * 5,
    trunk = new THREE.QuadraticBezierCurve3(V(0, -1, 0), V(lx * -0.2, h * 0.5, lz * -0.2), V(lx, h, lz)).getPoints(6);
  limb(b, trunk, 0.72, 0.16, fine ? 6 : 3, 0xd9cfd0);
  for (let i = 0; i < 7; i++) {
    const from = trunk[2 + Math.floor(i * 0.7)],
      a = i * 2.4 + q(),
      L = (3.6 + q() * 3) * (1.1 - i * 0.09),
      to = V(from.x + Math.cos(a) * L, from.y + L * 0.55, from.z + Math.sin(a) * L);
    if (fine) limb(b, [from, from.clone().lerp(to, 0.5).add(V(0, -0.3, 0)), to], 0.24, 0.06, 4, 0xcabfc4);
    for (let k = 0; k < 2; k++) {
      // a dark heart, and leaves standing out of it every way
      const R = 1.6 + q() * 1.2,
        o = V(to.x + (q() - 0.5) * 2.6, to.y + (q() - 0.2) * 1.8, to.z + (q() - 0.5) * 2.6),
        hue = Math.floor(q() * 4);
      b.add(new THREE.IcosahedronGeometry(R * (fine ? 0.74 : 1), 0), M(o.x, o.y, o.z, q() * 3, q() * 3, 0, 1, 0.62, 1), fine ? 0x7d1f22 : REDS[hue], { rough: R * 0.3, jitter: 0.24 });
      for (let n = 0; fine && n < 46; n++) {
        const y = 1 - (2 * (n + 0.5)) / 46,
          w = n * 2.4 + q(),
          ring = Math.sqrt(1 - y * y),
          d = V(Math.cos(w) * ring, y * 0.66, Math.sin(w) * ring),
          p = o.clone().addScaledVector(d, R * (0.62 + q() * 0.42)),
          side = V(q() - 0.5, q() - 0.5, q() - 0.5).cross(d).normalize().multiplyScalar(0.42 + q() * 0.3);
        c.setHex(REDS[(hue + (q() < 0.3 ? 1 : 0)) % 4]).multiplyScalar(0.72 + 0.5 * q() * (1 + y * 0.5));
        b.tri(p.clone().add(side), p.clone().addScaledVector(d, 1.1 + q() * 0.6).add(V(0, -0.25, 0)), p.clone().sub(side), c);
      }
    }
  }
  return b.build();
}

export class Wood {
  on = false;
  /** Everything here that can be stood on, the clearing first. */
  readonly pieces: readonly Piece[];
  private readonly root = new THREE.Group();
  private readonly moon = new THREE.Group();
  private readonly drift: { value: THREE.Vector3 } = { value: V(0, 0, 0) };
  private readonly stones: Collider[] = [];
  private readonly trees: Tree[] = [];
  /** What was put away to make room for it. */
  private away: THREE.Object3D[] = [];
  private kept: { colliders: Collider[]; trees: Tree[]; rings: EnergyRing[]; hoops: Hoop[] } | null = null;

  constructor(private readonly world: WorldBuilder) {
    const { scene } = world;
    this.pieces = FLAT.map(([x, z, y, r], i) => ({ ...slab(i * 7 + 4, r, r * (i ? 0.45 : 0.34), i ? 0.5 : 0.3), x: WOOD.x + x, y: WOOD.y + y, z: WOOD.z + z }));
    const kinds = [3, 8, 13, 21, 3, 21].map((n, i) => tree(n, i < NEAR)),
      grown: THREE.Matrix4[][] = kinds.map(() => []),
      q = seeded(77);
    const grow = (at: THREE.Matrix4, s: Slab, many: number, clear: number, spot?: Piece) => {
      for (let i = 0, t = 0; i < many && t < 300; t++) {
        const a = q() * TAU,
          out = lerp(clear, 0.86, Math.sqrt(q())),
          d = out * reach(s, a),
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          size = 0.75 + q() * 0.5;
        if (spot && this.trees.some(o => Math.hypot(o.x - spot.x - x, o.z - spot.z - z) < 6.5)) continue;
        i++;
        const y = roll(s, x, z, out) - 0.3;
        grown[spot ? Math.floor(q() * NEAR) : NEAR + Math.floor(q() * (kinds.length - NEAR))].push(at.clone().multiply(M(x, y, z, 0, q() * TAU, 0, size)));
        if (spot) this.trees.push({ x: spot.x + x, z: spot.z + z, r: 3.4 * size, low: spot.y + y + 7 * size, top: spot.y + y + 23 * size, cool: 0, leaf: [2.4, 0.62, 0.16] });
      }
    };
    /* ---------- the land ---------- */
    const land = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }),
      glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const lay = (s: Slab, at: THREE.Matrix4, fine: boolean) => {
      const [g, e] = this.ground0(s, fine);
      const m = new THREE.Mesh(g, land),
        l = new THREE.Mesh(e, glow);
      for (const o of [m, l]) {
        o.applyMatrix4(at);
        o.matrixAutoUpdate = false;
        o.updateMatrix();
        this.root.add(o);
      }
      m.castShadow = m.receiveShadow = fine;
    };
    this.pieces.forEach((p, i) => {
      const at = M(p.x, p.y, p.z);
      lay(p, at, true);
      grow(at, p, FLAT[i][4], i ? 0.42 : 0.74, p);
    });
    THROWN.forEach(([x, y, z, r, trees, tip, turn, lean], i) => {
      const s = slab(i * 5 + 91, r, r * 0.5, 0.7),
        at = M(WOOD.x + x, WOOD.y + y, WOOD.z + z, tip, turn, lean);
      lay(s, at, false);
      grow(at, s, trees, 0.1);
    });
    const wood = this.leafy();
    kinds.forEach((g, i) => {
      const m = new THREE.InstancedMesh(g, wood, grown[i].length);
      grown[i].forEach((at, k) => m.setMatrixAt(k, at));
      m.castShadow = i < NEAR;
      m.frustumCulled = false; // they are all round you
      this.root.add(m);
    });
    this.ring();
    this.slivers(q);
    this.fall();
    this.sky();
    this.root.visible = false;
    scene.add(this.root);
  }
  /** One piece of ground: grass and fallen leaves on top, clean breaks for sides, and light in the edges it was broken along. */
  private ground0(s: Slab, fine: boolean) {
    const q = seeded(s.seed + 1),
      b = new GeoBatch(q),
      e = new GeoBatch(q),
      c = new THREE.Color(),
      red = new THREE.Color(0xa85236),
      K = fine ? 7 : 3,
      n = s.rim.length,
      N = n * (fine ? 6 : 2),
      P = (k: number, i: number) => {
        const a = (i / N) * TAU,
          d = (k / K) * reach(s, a),
          x = Math.cos(a) * d,
          z = Math.sin(a) * d;
        return V(x, roll(s, x, z, k / K), z);
      };
    for (let k = 0; k < K; k++)
      for (let i = 0; i < N; i++) {
        const [a, d, f, g] = [P(k, i), P(k + 1, i), P(k + 1, i + 1), P(k, i + 1)];
        for (const t of k ? [[a, f, d], [a, g, f]] : [[a, f, d]]) {
          c.setHex(0x467478).lerp(red, clamp((fbm(t[1].x * 0.11 + s.seed, t[1].z * 0.11) - 0.4) * 4, 0, 1)).multiplyScalar(0.8 + 0.4 * q());
          b.tri(t[0], t[1], t[2], c);
        }
      }
    const low = s.rim.map(p => V(p.x * LOW * (0.85 + q() * 0.3), -s.deep * (0.65 + q() * 0.3), p.y * LOW * (0.85 + q() * 0.3))),
      tip = V((q() - 0.5) * s.r * 0.3, -s.deep * 1.7, (q() - 0.5) * s.r * 0.3),
      top = s.rim.map(p => V(p.x, 0, p.y));
    b.crisp = 1;
    e.lit = false;
    top.forEach((p, i) => {
      const j = (i + 1) % n;
      for (const t of [[p, top[j], low[i]], [top[j], low[j], low[i]], [low[i], low[j], tip]]) {
        c.setHex(0x5a5280).multiplyScalar(0.7 + 0.6 * q());
        b.tri(t[0], t[1], t[2], c);
      }
      const w = s.r * 0.006 + 0.09;
      beam(e, p, top[j], w, w, V(0, 1, 0), HUES[i % 3]);
      beam(e, p, low[i], w * 0.7, w * 0.7, V(0.3, 0, 1), HUES[(i + 1) % 3]);
    });
    if (fine) {
      for (let i = 0; i < s.r * 30; i++) {
        const a = q() * TAU,
          out = Math.sqrt(q()) * 0.97,
          d = out * reach(s, a),
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          y = roll(s, x, z, out),
          w = q() * TAU;
        if (i % 3) {
          // a blade of grass
          const h = 0.7 + q() * 1.5;
          c.setHex([0x4f8f86, 0x6fae9a, 0xc06a3a, 0x3f7280][Math.floor(q() * 4)]);
          b.tri(V(x - Math.cos(w) * 0.15, y - 0.1, z - Math.sin(w) * 0.15), V(x + Math.cos(w) * 0.15, y - 0.1, z + Math.sin(w) * 0.15), V(x + (q() - 0.5) * h, y + h, z + (q() - 0.5) * h), c);
        } else {
          // a fallen leaf
          c.setHex(REDS[Math.floor(q() * 4)]).multiplyScalar(0.9);
          const at = (k: number, r: number) => V(x + Math.cos(w + k) * r, y + 0.12 + q() * 0.2, z + Math.sin(w + k) * r);
          b.tri(at(0, 0.7), at(4.2, 0.45), at(2.1, 0.45), c);
        }
      }
    }
    return [b.build(), e.build()];
  }
  /** Bark and leaves in one: the leaves stir, and hold some light of their own. */
  private leafy() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      lensFade(sh); // so that a tree you fly past never fills the picture
      sh.uniforms.uTime = TIME;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.x += sin(uTime * 1.1 + instanceMatrix[3].x + position.y * .3) * .012 * max(0., position.y);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vColor.rgb * clamp((vColor.r - vColor.g * 1.7) * 2.4, 0., 1.) * .3;`);
    };
    return m;
  }
  /** The stones in the clearing: a ring of them leaning every way, and a gate. */
  private ring() {
    const q = seeded(5),
      b = new GeoBatch(q),
      e = new GeoBatch(q),
      [home] = this.pieces,
      tone = new THREE.Color(0xa79db0);
    e.lit = false;
    const stone = (x: number, z: number, h: number, w: number, yaw: number, lean: number) => {
      const y = roll(home, x, z, Math.hypot(x, z) / reach(home, Math.atan2(z, x))) - 0.6,
        at = M(x, y, z, lean, yaw, (q() - 0.5) * 0.14),
        g = new THREE.BoxGeometry(w * 2, h, w * 1.3, 3, 5, 2).translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * lerp(1.08, 0.8, p.getY(i) / h)).setZ(i, p.getZ(i) * lerp(1.1, 0.78, p.getY(i) / h));
      b.add(g, at, tone, { rough: 0.7, jitter: 0.1, sharp: 30 });
      // three marks down its face, broken like the rest of the place
      const cut = new GeoBatch(q);
      cut.lit = false;
      for (let k = 0; k < 4; k++) {
        const v = h * (0.32 + k * 0.14),
          s = w * 0.42;
        beam(cut, V(-s, v, w * 0.72), V(q() * s, v + s * (q() - 0.3), w * 0.72), 0.16, 0.1, V(0, 0, 1), HUES[k % 3]);
        beam(cut, V(s, v + 0.3, w * 0.7), V(q() * s, v - s * q(), w * 0.7), 0.14, 0.1, V(0, 0, 1), HUES[k % 3]);
      }
      e.add(cut.build(), at, 0xffffff, { jitter: 0 });
      this.stones.push({ x: home.x + x, z: home.z + z, r: w * 1.05, low: home.y - 4, top: home.y + y + h - 0.4, nm: 0, mono: false });
    };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.35;
      if (i === 2) continue; // it is let in by one gap
      stone(Math.cos(a) * 27, Math.sin(a) * 27, 7 + q() * 6, 1.6 + q() * 0.5, Math.PI / 2 - a + Math.PI, (q() - 0.5) * 0.4);
    }
    const mine = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      s = new THREE.Mesh(b.build(), mine),
      l = new THREE.Mesh(e.build(), new THREE.MeshBasicMaterial({ vertexColors: true }));
    s.castShadow = s.receiveShadow = true;
    for (const o of [s, l]) {
      o.position.set(home.x, home.y, home.z);
      this.root.add(o);
    }
  }
  /** Splinters of it, adrift. */
  private slivers(q: () => number) {
    const N = 170,
      m = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x4d4678, emissive: 0x5a66d8, emissiveIntensity: 0.16, roughness: 0.3 }), N);
    for (let i = 0; i < N; i++) {
      const a = q() * TAU,
        d = 60 + q() * 190,
        s = 0.4 + q() ** 3 * 3.6;
      m.setMatrixAt(i, M(WOOD.x + Math.cos(a) * d, WOOD.y - 50 + q() * 170, WOOD.z + Math.sin(a) * d, q() * 6, q() * 6, q() * 6, s, s * (0.4 + q()), s));
    }
    m.frustumCulled = false;
    this.root.add(m);
  }
  /** Leaves coming down all round you, for ever. */
  private fall() {
    const N = 520,
      g = new THREE.BufferGeometry(),
      q = seeded(9),
      seed = new Float32Array(N * 4).map(() => q());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, 1.4, 0.2, 1, 0, 0, -1, 0, 0, 1, 0, 0, 0, -1.2, 0.2], 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uCam: this.drift },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform vec3 uCam; attribute vec4 aSeed; varying vec3 vC;
          void main() {
            vec3 B = vec3(130., 80., 130.);
            float t = uTime * (.8 + aSeed.w * .5);
            vec3 p = aSeed.xyz * B + vec3(sin(t + aSeed.x * 40.) * 3. + uTime * 1.6, -uTime * (1.6 + aSeed.w * 1.8), cos(t * .8 + aSeed.z * 40.) * 3.);
            p = mod(p - uCam, B) - B * .5;
            float a = t * 1.9 + aSeed.y * 50., b = t * 1.3 + aSeed.x * 50.;
            vec3 q = position * (.15 + .22 * aSeed.w);
            q.yz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.yz;
            q.xz = mat2(cos(b), sin(b), -sin(b), cos(b)) * q.xz;
            float d = length(p);
            q *= smoothstep(4., 9., d) * smoothstep(62., 48., d);
            vC = mix(vec3(.55, .07, .04), vec3(1.05, .38, .09), aSeed.w) * (.55 + .5 * abs(sin(a + b)));
            gl_Position = projectionMatrix * viewMatrix * vec4(uCam + p + q, 1.);
          }`,
        fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }',
      }),
      N,
    );
    for (let i = 0; i < N; i++) m.setMatrixAt(i, _m.identity());
    m.frustumCulled = false;
    this.root.add(m);
  }
  /** A night with cracks in it: each piece of the sky shows the stars from a little to one side. And the moon, in pieces too. */
  private sky() {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { uTime: TIME },
        vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww; }',
        fragmentShader: /* glsl */ `
          uniform float uTime; varying vec3 vD;
          ${GL_SKY}
          ${GL_NOISE}
          void main() {
            vec3 v = normalize(vD);
            vec2 p = vec2(atan(v.x, -v.z), asin(clamp(v.y, -1., 1.))) * 1.55, id = vec2(0.);
            float a1 = 9., a2 = 9.;
            for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
              vec2 k = floor(p) + vec2(i, j), o = k + vec2(h21(k + 3.1), h21(k + 7.7));
              float d = length(p - o);
              if (d < a1) { a2 = a1; a1 = d; id = k; } else if (d < a2) a2 = d;
            }
            vec3 w = normalize(v + (vec3(h21(id + 1.), h21(id + 2.), h21(id + 5.)) - .5) * .34);
            float m = max(dot(w, SUN_DIR), 0.);
            vec3 c = woodSky(w, m);
            c *= .8 + .45 * h21(id + 9.);
            vec2 s = vec2(atan(w.x, -w.z), asin(clamp(w.y, -1., 1.))) * 46., k = floor(s), f = fract(s) - .5;
            float h = h21(k);
            if (h > .8) c += vec3(.9, .95, 1.3) * smoothstep(.10, .0, length(f - (vec2(h21(k + 3.1), h21(k + 7.7)) - .5) * .6)) * (.3 + 1.6 * pow(h21(k + 5.), 5.)) * smoothstep(-.1, .2, v.y);
            // the cracks themselves, white where they are widest, and coming apart in two colours
            float e = (a2 - a1) / (.25 + .6 * vn(v.xy * 5. + v.z * 3.));
            vec3 split = vec3(smoothstep(.012, .0, abs(e - .016)), smoothstep(.012, .0, e), smoothstep(.012, .0, abs(e - .006)));
            c += (split * vec3(.8, .4, 1.) * .55 + smoothstep(.011, .0, e) * vec3(.6, .7, 1.)) * (.25 + .75 * pow(max(dot(v, SUN_DIR), 0.), 2.)) * (.3 + .7 * h21(id + 4.)) * smoothstep(-.35, .15, v.y);
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = 20;
    // the moon: a disc broken along straight lines, whose pieces never drifted far
    const R = 260,
      q = seeded(5);
    let bits: THREE.Vector2[][] = [Array.from({ length: 56 }, (_, i) => new THREE.Vector2(Math.cos((i / 56) * TAU), Math.sin((i / 56) * TAU)).multiplyScalar(R))];
    const area = (b: THREE.Vector2[]) => Math.abs(b.reduce((s, p, i) => s + p.cross(b[(i + 1) % b.length]), 0) / 2),
      middle = (b: THREE.Vector2[]) => b.reduce((s, p) => s.add(p), new THREE.Vector2()).divideScalar(b.length);
    while (bits.length < 19) {
      bits = bits.sort((a, b) => area(b) - area(a));
      const b = bits.shift()!,
        c = middle(b),
        a = q() * TAU,
        side = (p: THREE.Vector2) => Math.cos(a) * (p.y - c.y) - Math.sin(a) * (p.x - c.x),
        L: THREE.Vector2[] = [],
        N: THREE.Vector2[] = [];
      b.forEach((p, i) => {
        const r = b[(i + 1) % b.length],
          s = side(p),
          t = side(r);
        (s >= 0 ? L : N).push(p);
        if (s * t < 0) {
          const x = p.clone().lerp(r, s / (s - t));
          L.push(x);
          N.push(x.clone());
        }
      });
      bits.push(L, N);
    }
    const skin = (c: THREE.Vector2) =>
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { c: { value: c } },
        vertexShader: 'uniform vec2 c; varying vec2 p; varying vec3 n; void main() { p = position.xy + c; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 p; varying vec3 n;
          ${GL_NOISE}
          void main() {
            vec2 u = p / ${R.toFixed(1)};
            vec3 col = mix(vec3(.60, .44, .34), vec3(1., .86, .66), smoothstep(.3, .65, vn(u * 3. + 4.) * .6 + vn(u * 7.) * .3 + vn(u * 19.) * .1)) * .9;
            col *= .92 + .18 * sqrt(max(0., 1. - dot(u, u)));
            if (abs(n.z) < .5) col = vec3(.5, .7, 1.4);
            gl_FragColor = vec4(col, 1.);
          }`,
      });
    for (const b of bits) {
      const c = middle(b),
        m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(b.map(p => p.clone().sub(c).multiplyScalar(0.985))), { depth: R * 0.05, bevelEnabled: false }), skin(c));
      m.position.set(c.x * 1.16 + (q() - 0.5) * R * 0.05, c.y * 1.16 + (q() - 0.5) * R * 0.05, (q() - 0.5) * R * 0.3);
      m.rotation.set((q() - 0.5) * 0.5, (q() - 0.5) * 0.5, (q() - 0.5) * 0.14);
      m.frustumCulled = false;
      this.moon.add(m);
    }
    this.moon.lookAt(SUN.clone().negate());
    this.root.add(dome, this.moon);
  }

  /* ---- the solid shape of it, as `ground`, `roof` and `solid` have it for the world outside ---- */
  private over(p: Piece, x: number, z: number) {
    const dx = x - p.x,
      dz = z - p.z,
      d = Math.hypot(dx, dz);
    return d > p.r * 1.3 ? 9 : d < 0.01 ? 0 : d / reach(p, Math.atan2(dz, dx));
  }
  private topOf(p: Piece, x: number, z: number, out: number) {
    return p.y + roll(p, x - p.x, z - p.z, out);
  }
  ground(x: number, z: number, y: number) {
    let h: number = WOOD.low;
    for (const p of this.pieces) {
      const out = this.over(p, x, z);
      if (out >= 1) continue;
      const top = this.topOf(p, x, z, out);
      if (top > h && y > Math.max(top - 9, (top + p.y + under(p, out)) / 2)) h = top;
    }
    return h;
  }
  roof(x: number, z: number, y: number) {
    let h = Infinity;
    for (const p of this.pieces) {
      const out = this.over(p, x, z);
      if (out >= 1) continue;
      const low = p.y + under(p, out);
      if (low < h && y < (low + this.topOf(p, x, z, out)) / 2) h = low;
    }
    return h;
  }
  solid(x: number, y: number, z: number) {
    return this.pieces.some(p => {
      if (y > p.y + 3 || y < p.y - p.deep * 1.75) return false;
      const out = this.over(p, x, z);
      return out < 1 && y < this.topOf(p, x, z, out) && y > p.y + under(p, out);
    });
  }

  /* ---- going in and coming out ---- */
  begin() {
    if (this.on) return;
    const w = this.world;
    this.on = true;
    this.away = w.outside.filter(o => o.visible);
    for (const o of this.away) o.visible = false;
    this.root.visible = true;
    this.kept = { colliders: w.colliders, trees: w.trees, rings: w.rings, hoops: w.hoops };
    w.colliders = this.stones;
    w.trees = this.trees;
    w.rings = [];
    w.hoops = [];
    for (const c of this.stones) c.nm = 0;
    this.light();
  }
  /** Moonlight, with the red of the leaves thrown back up. The hour is the eclipse's, so the haze and everything that glows go with the sky. */
  light() {
    const w = this.world;
    w.setEclipse(1);
    w.sun.color.set(0xffe2c4);
    w.sun.intensity = 3.1;
    w.hemi.color.set(0x98a2ff);
    w.hemi.groundColor.set(0x7a3428);
    w.hemi.intensity = 1.5;
    w.rim.color.set(0xffb8dc);
    w.rim.intensity = 2;
    w.fog.color.r = 2;
    w.haze = 0.0036;
    w.scene.environmentIntensity = 1.5;
  }
  end() {
    if (!this.on || !this.kept) return;
    const w = this.world;
    this.on = false;
    Object.assign(w, this.kept);
    this.kept = null;
    for (const o of this.away) o.visible = true;
    this.away = [];
    this.root.visible = false;
    w.setEclipse(0);
  }
  /** Keeps the moon and the leaves with the lens. */
  follow(cam: THREE.Vector3) {
    this.drift.value.copy(cam);
    this.moon.position.copy(cam).addScaledVector(SUN, 1000);
  }
}
