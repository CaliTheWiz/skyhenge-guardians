/* SKYHENGE GUARDIANS / wood.ts
   The broken wood: a red autumn forest at night, cracked into pieces that hang under a broken moon. It is built the first time
   somebody flies in, far from everything else there is, and while you are in it the rest of the world is put away. */
import * as THREE from 'three';
import { TAU, fbm, lerp, seeded, smooth } from './config';
import { WOOD } from './layout';
import { GL_GRAIN, grain } from './grain';
import { Leaves, leafSheet, leafy } from './leaves';
import { beam } from './shard';
import { GL_NOISE, GL_SKY, SUN, TIME } from './textures';
import { carved } from './runes';
import { CLEARING } from './carvings';
import { GeoBatch, M } from './world';
import type { Making } from './making';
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
    leaves = new Leaves(),
    q = seeded(seed + 40),
    h = 14 + q() * 7,
    lx = (q() - 0.5) * 5,
    lz = (q() - 0.5) * 5,
    trunk = new THREE.QuadraticBezierCurve3(V(0, -1, 0), V(lx * -0.2, h * 0.5, lz * -0.2), V(lx, h, lz)).getPoints(fine ? 8 : 4),
    heaps: (readonly [at: THREE.Vector3, r: number, hue: number])[] = [];
  // it flares where it goes into the ground
  limb(b, [V(0, -1.2, 0), V(0, 0.4, 0)], 1.35, 0.78, fine ? 8 : 3, 0xd9cfd0);
  limb(b, trunk, 0.8, 0.16, fine ? 8 : 3, 0xd9cfd0);
  for (let i = 0; i < 7; i++) {
    const from = trunk[Math.min(trunk.length - 1, Math.round((0.34 + i * 0.1) * (trunk.length - 1)))],
      a = i * 2.4 + q(),
      L = (3.6 + q() * 3) * (1.1 - i * 0.09),
      to = V(from.x + Math.cos(a) * L, from.y + L * 0.55, from.z + Math.sin(a) * L);
    if (fine) limb(b, [from, from.clone().lerp(to, 0.5).add(V(0, -0.3, 0)), to], 0.26, 0.06, 5, 0xcabfc4);
    heaps.push([V(to.x + (q() - 0.5) * 2, to.y + (q() - 0.3) * 1.6, to.z + (q() - 0.5) * 2), 2.3 + q() * 1.1, Math.floor(q() * 4)]);
    if (i % 2) heaps.push([V(to.x + (q() - 0.5) * 5, to.y + 0.6 + q() * 1.8, to.z + (q() - 0.5) * 5), 1.7 + q(), Math.floor(q() * 4)]);
  }
  heaps.push([trunk[trunk.length - 1].clone().add(V(0, 0.6, 0)), 2.6 + q(), Math.floor(q() * 4)]);
  leaves.core(b.build(), _m.identity(), new THREE.Color(0.95, 0.86, 0.9));
  for (const [p, r, hue] of heaps) leaves.bush(p.x, p.y - r * 0.3, p.z, r, REDS[hue], q, fine ? 20 : 8);
  return leaves.build();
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
    this.pieces = FLAT.map(([x, z, y, r], i) => ({ ...slab(i * 7 + 4, r, r * (i ? 0.45 : 0.34), i ? 0.5 : 0.3), x: WOOD.x + x, y: WOOD.y + y, z: WOOD.z + z }));
  }
  /** Builds all of it, with places to stop on the way. */
  *raise(): Making<void> {
    const { scene } = this.world,
      kinds: THREE.BufferGeometry[] = [];
    for (const n of [3, 8, 13, 21, 3, 21]) {
      kinds.push(tree(n, kinds.length < NEAR));
      yield;
    }
    const grown: THREE.Matrix4[][] = kinds.map(() => []),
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
    const land = this.earth(true),
      litter = this.leafy(),
      glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const lay = (s: Slab, at: THREE.Matrix4, fine: boolean) => {
      const [g, e, f] = this.ground0(s, fine);
      const m = new THREE.Mesh(g, land),
        l = new THREE.Mesh(e, glow);
      for (const o of f ? [m, l, new THREE.Mesh(f, litter)] : [m, l]) {
        o.applyMatrix4(at);
        o.matrixAutoUpdate = false;
        o.updateMatrix();
        this.root.add(o);
      }
      m.castShadow = m.receiveShadow = fine;
    };
    for (const [i, p] of this.pieces.entries()) {
      const at = M(p.x, p.y, p.z);
      lay(p, at, true);
      grow(at, p, FLAT[i][4], i ? 0.42 : 0.74, p);
      yield;
    }
    for (const [i, [x, y, z, r, trees, tip, turn, lean]] of THROWN.entries()) {
      const s = slab(i * 5 + 91, r, r * 0.5, 0.7),
        at = M(WOOD.x + x, WOOD.y + y, WOOD.z + z, tip, turn, lean);
      lay(s, at, false);
      grow(at, s, trees, 0.1);
      yield;
    }
    const wood = this.leafy();
    kinds.forEach((g, i) => {
      const m = new THREE.InstancedMesh(g, wood, grown[i].length);
      grown[i].forEach((at, k) => m.setMatrixAt(k, at));
      m.castShadow = i < NEAR;
      m.frustumCulled = false; // they are all round you
      this.root.add(m);
    });
    yield;
    this.ring();
    yield;
    this.slivers(q);
    this.fall();
    yield;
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
          b.tri(t[0], t[1], t[2], c.setHex(0xffffff));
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
        c.setHex(0x6a5f92).multiplyScalar(0.85 + 0.3 * q());
        b.tri(t[0], t[1], t[2], c);
      }
      const w = s.r * 0.006 + 0.09;
      beam(e, p, top[j], w, w, V(0, 1, 0), HUES[i % 3]);
      beam(e, p, low[i], w * 0.7, w * 0.7, V(0.3, 0, 1), HUES[(i + 1) % 3]);
    });
    if (!fine) return [b.build(), e.build()];
    const f = new Leaves(),
      up = V(0, 1, 0);
    for (let i = 0; i < s.r * 17; i++) {
      const a = q() * TAU,
        out = Math.sqrt(q()) * 0.97,
        d = out * reach(s, a),
        x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        y = roll(s, x, z, out),
        w = q() * TAU,
        [cw, sw] = [Math.cos(w), Math.sin(w)];
      if (i % 3) {
        // a tuft of grass
        const h = 0.9 + q() * 1.5;
        c.setHex([0x4f8f86, 0x6fae9a, 0xb8683c, 0x3f7280][Math.floor(q() * 4)]);
        f.card('grass', V(x, y - 0.15, z), V((q() - 0.5) * h * 0.7, h, (q() - 0.5) * h * 0.7), V(cw, 0, sw).multiplyScalar(0.5 + h * 0.32), up, c, 0.5);
      } else {
        // leaves lying in a drift
        const r = 0.9 + q() * 1.1,
          tip = () => (q() - 0.5) * 0.5;
        c.setHex(REDS[Math.floor(q() * 4)]).multiplyScalar(0.8 + q() * 0.3);
        f.card('bush', V(x - cw * r, y + 0.16, z - sw * r), V(cw * r * 2, tip(), sw * r * 2), V(-sw * r * 0.8, tip() * 0.5, cw * r * 0.8), up, c, 1);
      }
    }
    return [b.build(), e.build(), f.build()];
  }
  /** Ground and rock. `turf`: whatever faces up is grass with red leaves trodden into it, and only the breaks are rock. */
  private earth(turf: boolean) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: turf ? THREE.DoubleSide : THREE.FrontSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.uGrain = { value: grain('rock') };
      sh.uniforms.uTurf = { value: grain('sward') };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vAt, vUpN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xyz; vUpN = normalize(mat3(modelMatrix) * normal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAt, vUpN; uniform sampler2D uTurf;\n${GL_NOISE}\n${GL_GRAIN}`)
        .replace(
          '#include <color_fragment>',
          `
          vec3 upN = normalize(vUpN) * (gl_FrontFacing ? 1. : -1.), leans = vec3(0.);
          vec2 fine = grainAt(vAt, upN, 1. / 13., leans, 1.5), wide = grainAt(vAt.zxy, upN.zxy, 1. / 47., leans, .9);
          // clean breaks catch the light along their edges, and what is violet in them comes through
          float edge = (fine.y - .5) * .7 + (wide.y - .5) * .8;
          vec3 ground = vColor.rgb * (.5 + .55 * fine.x + .45 * wide.x) * (1. + clamp(edge, -.6, .7) * 1.4) + vec3(.10, .12, .30) * smoothstep(.12, .5, edge);
          float grassy = ${turf ? 'smoothstep(.45, .62, vUpN.y)' : '0.'};
          if (grassy > 0.) {
            vec4 a = texture2D(uTurf, vAt.xz / 6.5), b = texture2D(uTurf, vAt.zx / 17. + .3);
            float red = smoothstep(.40, .62, vn(vAt.xz * .11) * .7 + vn(vAt.xz * .45) * .3 + (a.b - .5) * .25), h = a.b * .6 + b.b * .4;
            vec3 turf = mix(vec3(.052, .165, .175), vec3(.37, .078, .032), red) * (.35 + 1.5 * h * h);
            ground = mix(ground, turf, grassy);
            leans = mix(leans, vec3(a.r + b.g - 1., 0., a.g + b.r - 1.) * 1.3, grassy);
          }
          diffuseColor.rgb = ground;`,
        )
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(normalize(upN - leans + upN * dot(leans, upN)), 0.)).xyz), nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => `wood-earth-${turf}`;
    return m;
  }
  /** Bark, leaves and grass in one: what is red holds some light of its own, and the trees stir. */
  private leafy() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, map: leafSheet(true), alphaTest: 0.38 });
    m.onBeforeCompile = sh => {
      leafy(sh); // so that a tree you fly past never fills the picture
      sh.uniforms.uTime = TIME;
      sh.uniforms.uBark = { value: grain('rock') };
      sh.vertexShader = 'uniform float uTime; varying vec3 vOn;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vOn = position;
        #ifdef USE_INSTANCING
          transformed.x += sin(uTime * 1.1 + instanceMatrix[3].x + position.y * .3) * .012 * max(0., position.y);
        #endif`);
      sh.fragmentShader = 'uniform sampler2D uBark; varying vec3 vOn;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `
        if (vMapUv.y < .06) { // bark: pale, and split into rings
          float k = texture2D(uBark, vec2(atan(vOn.x, vOn.z) * .16, vOn.y * .11)).b;
          diffuseColor.rgb *= mix(vec3(.34, .26, .38), vec3(1.12), smoothstep(.22, .55, k));
        }
        totalEmissiveRadiance += diffuseColor.rgb * clamp((vColor.r - vColor.g * 1.7) * 2.4, 0., 1.) * .34;`);
    };
    return m;
  }
  /** The stones in the clearing: a ring of them leaning every way, and a gate. */
  private ring() {
    const q = seeded(5),
      b = new GeoBatch(q),
      e = new GeoBatch(seeded(8)),
      [home] = this.pieces,
      tone = new THREE.Color(0xa79db0);
    e.lit = false;
    const stone = (x: number, z: number, h: number, w: number, yaw: number, lean: number, word: string) => {
      const y = roll(home, x, z, Math.hypot(x, z) / reach(home, Math.atan2(z, x))) - 0.6,
        at = M(x, y, z, lean, yaw, (q() - 0.5) * 0.14),
        g = new THREE.BoxGeometry(w * 2, h, w * 1.3, 4, 8, 3).translate(0, h / 2, 0);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * lerp(1.08, 0.8, p.getY(i) / h)).setZ(i, p.getZ(i) * lerp(1.1, 0.78, p.getY(i) / h));
      b.add(g, at, tone, { rough: 0.7, jitter: 0.1, sharp: 30 });
      // a word down its face, in the wood's own colours
      const slope = Math.atan((w * 0.208) / h),
        size = Math.min(w * 0.36, (h * 0.74) / (word.length * 3.05)),
        face = at.clone().multiply(M(0, h * 0.53, w * 0.6 + 0.16, -slope));
      [...word].forEach((c, k) => carved(e, c, face.clone().multiply(M(0, ((word.length - 1) / 2 - k) * 3.05 * size, 0, 0, 0, 0, size, size, 1)), HUES[k % 3], 0.5));
      for (let k = 0; k < 208; k++) q(); // what it took before: the other stones are dealt from the same numbers
      this.stones.push({ x: home.x + x, z: home.z + z, r: w * 1.05, low: home.y - 4, top: home.y + y + h - 0.4, nm: 0, mono: false });
    };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.35;
      if (i === 2) continue; // it is let in by one gap
      stone(Math.cos(a) * 27, Math.sin(a) * 27, 7 + q() * 6, 1.6 + q() * 0.5, Math.PI / 2 - a + Math.PI, (q() - 0.5) * 0.4, CLEARING[(i + 6) % 9]);
    }
    const mine = this.earth(false),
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
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1.4, -1.4, 0, 1.4, -1.4, 0, 0, 0, 0.3, 1.4, -1.4, 0, 1.4, 1.4, 0, 0, 0, 0.3, 1.4, 1.4, 0, -1.4, 1.4, 0, 0, 0, 0.3, -1.4, 1.4, 0, -1.4, -1.4, 0, 0, 0, 0.3], 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    const m = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uCam: this.drift },
        vertexShader: /* glsl */ `
          uniform float uTime; uniform vec3 uCam; attribute vec4 aSeed; varying vec3 vC; varying vec2 vP;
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
            vP = position.xy;
            vC = mix(vec3(.55, .07, .04), vec3(1.05, .38, .09), aSeed.w) * (.55 + .5 * abs(sin(a + b)));
            gl_Position = projectionMatrix * viewMatrix * vec4(uCam + p + q, 1.);
          }`,
        // five points, cut out of a square
        fragmentShader: 'varying vec3 vC; varying vec2 vP; void main() { float a = atan(vP.x, vP.y), k = abs(fract(a * .955 + .5) - .5) * 2.; if (length(vP) > (1.4 - 1.05 * k) * (.78 + .22 * cos(a)) || abs(a) > 2.75) discard; gl_FragColor = vec4(vC * (.75 + .35 * step(0., vP.x)), 1.); }',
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
