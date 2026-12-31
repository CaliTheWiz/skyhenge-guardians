/* SKYHENGE GUARDIANS / altar.ts
   What stands round the ring that leads home (homeward.ts), wherever that is: a piece of home itself, come through the ring.
     Altar      a round floor the ring stands on, obelisks, columns, two trilithons, cypresses and flowers, and turf that has spread from the ring
                over the world's own ground until it gives out in tufts
     Bed        what it lies on there: the ground of that world, or, where there is only air, a rock torn out of it
   There is one for the whole game, as there is one ring. Every stone is a copy of one of a few, set down on the ground where the altar comes to lie, so going
   somewhere else only moves them. The way through the ring is kept clear to the front and the back. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { ALTAR as SAYS } from './carvings';
import { TAU, clamp, fbm, lerp, rand, seeded, smooth } from './config';
import { Leaves, leafSheet, leafy } from './leaves';
import { paver } from './obelisk';
import { CARVED, patinaMaterial } from './patina';
import { LOOKS } from './portals';
import { inscribe } from './runes';
import { boulder } from './stones';
import { GeoBatch, M, box, cyl } from './world';
import type { ShaderPatch } from './types';
import type { VFXPool } from './world';

/** What an altar lies on. */
export interface Bed {
  /** The colour of that world's own ground: the grass is dry with it where it gives out, and a torn-out rock is made of it. */
  readonly soil: number;
  /** How high the ground is at a spot of the world, or null where nothing may stand. Without this it lies on a rock of its own in the air. */
  readonly ground?: (x: number, z: number) => number | null;
  /** Whether there is only room for the ring and what stands close by it. */
  readonly small?: boolean;
}

/** From the middle of the ring down to the floor, and to the ground the floor lies on. */
const FLOOR = 17.7;
export const FOOT = FLOOR + 1.5;
/** How far the turf reaches to the sides, and to the front and the back. */
const SIDE = 47,
  AHEAD = 54;
/** How big a rock is that has only the ring on it, next to the other. */
const TIGHT = 0.62;
/** How far the middle of a ship is kept from stone. */
const HULL = 2.6;
const TURF = [0x8f9a4c, 0x6f8f4c, 0xb5ab58, 0x84a45c],
  GREEN = [0x4c7750, 0x3f6b4c, 0x6b7f45],
  BLOOM = [0xfff0d8, 0xff9c8a, 0xffd27a, 0xc9a6ff];

/** Where a copy stands: across, along the way through, turned how far, how big, and how far it leans. */
type Spot = readonly [x: number, z: number, turn?: number, size?: number, lean?: number];
interface Kind {
  readonly mesh: THREE.InstancedMesh;
  readonly spots: readonly Spot[];
  /** What is cut into it, in the same places. */
  readonly runes?: THREE.InstancedMesh;
  /** How far it is sunk, and whether it lies along the ground instead of standing straight. */
  readonly deep: number;
  readonly flat: boolean;
  /** What of it stops a ship: how far to the side, how wide, and how high. */
  readonly solid: readonly (readonly [number, number, number])[];
}

/** The outline of a torn-out rock, 0 at the middle and 1 at its edge. */
const rim = (x: number, z: number) => Math.hypot(x / SIDE, z / AHEAD) / (0.9 + 0.2 * fbm(Math.atan2(z, x) * 1.9 + 9, 4.2));

export class Altar {
  readonly root = new THREE.Group();
  /** What comes up out of the ground, and what spreads over it. */
  private readonly stones = new THREE.Group();
  private readonly kinds: Kind[] = [];
  private turf!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private rock!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private motes!: THREE.InstancedMesh;
  private readonly u = { uGrow: { value: 1 }, uSoil: { value: new THREE.Color() }, uRoom: { value: 1 }, uRing: { value: new THREE.Vector3() }, uHome: { value: new THREE.Vector3() } };
  /** What a ship is kept out of: x, z, how wide, and from where up to where, all from the middle of the ring. */
  private readonly solid: [number, number, number, number, number][] = [];
  private bed: Bed | null = null;
  private readonly at = new THREE.Vector3();
  private yaw = 0;
  /** What is left of building it, or null once it is all there. */
  private work: Generator<void, void> | null = this.raise();

  constructor(scene: THREE.Scene) {
    this.root.visible = false;
    scene.add(this.root);
  }
  /** Builds the next piece of it. True if there is more to do, false if that was the last, and null once there is nothing left. The menu does this while nobody waits. */
  step() {
    if (!this.work) return null;
    if (!this.work.next().done) return true;
    this.work = null;
    return false;
  }
  private *raise(): Generator<void, void> {
    /** The evening at home shines out of the ring on all of it, which in a dark world is what one sees it by. */
    const shone: ShaderPatch = sh => {
        Object.assign(sh.uniforms, { uRing: this.u.uRing, uHome: this.u.uHome });
        sh.fragmentShader = 'uniform vec3 uRing, uHome;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 q = vPatW - uRing; totalEmissiveRadiance += diffuseColor.rgb * uHome / (1. + dot(q, q) * .0014); }');
      },
      stone = patinaMaterial('stone', {}, { wear: 1, dirt: 0.8, moss: 0.45 }, shone, 'altar-stone'),
      leaf = patinaMaterial('turf', { map: leafSheet(), alphaTest: 0.38, side: THREE.DoubleSide, bumpScale: 0 }, { dirt: 0.2, bare: true, tone: [0.92, 1.06] }, sh => (leafy(sh), shone(sh)), 'altar-leaf'),
      [er, eg, eb] = LOOKS.home.edge,
      light = new THREE.MeshBasicMaterial({ color: new THREE.Color(er, eg, eb).multiplyScalar(1.5), fog: false }),
      q = seeded(907);
    leaf.name = 'leaf';
    const kind = (g: THREE.BufferGeometry, m: THREE.Material, spots: readonly Spot[], { runes, deep = 0.4, flat = false, shade = true, solid = [] }: { runes?: THREE.BufferGeometry; deep?: number; flat?: boolean; shade?: boolean; solid?: Kind['solid'] } = {}) => {
      const hang = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
          const o = new THREE.InstancedMesh(geo, mat, spots.length);
          o.frustumCulled = false;
          o.renderOrder = 2; // after the turf, which is drawn a little nearer than it lies
          this.stones.add(o);
          return o;
        },
        mesh = hang(g, m);
      mesh.castShadow = shade;
      mesh.receiveShadow = true;
      this.kinds.push({ mesh, spots, runes: runes && hang(runes, light), deep, flat, solid });
    };
    const mason = (seed: number) => Object.assign(new GeoBatch(seeded(seed)), { patina: true }),
      cutter = (seed: number) => Object.assign(new GeoBatch(seeded(seed)), { lit: false }),
      tone = (i: number) => CARVED.stone[i % CARVED.stone.length],
      GOLD = 0xf2c069;

    // the floor: three rounds of dressed stone, a line of gold, and a saying cut round it
    {
      const b = mason(1),
        l = cutter(2);
      b.add(cyl(18.6, 20.4, 9, 40), M(0, -6.6), CARVED.stone[3], { rough: 0.15 });
      ([[14.6, 18.4, 26, -1.05], [10.4, 14.4, 20, -0.5], [4.4, 10.2, 13, 0]] as const).forEach(([r0, r1, n, y], k) => {
        for (let i = 0; i < n; i++) b.add(paver(r0, r1, ((i + 0.5 * k) / n) * TAU, (TAU / n) * 0.965, y - 1.1, y - (q() < 0.2 ? 0.16 : 0.03 * q())), null, tone(i * 7 + k), { rough: 0.06 });
        b.add(new THREE.TorusGeometry(r1 + 0.02, 0.13, 5, 60).rotateX(Math.PI / 2), M(0, y - 0.09), GOLD, { gold: 1 });
      });
      b.add(cyl(4.3, 4.3, 1, 26), M(0, -0.52), GOLD, { gold: 1 });
      b.add(cyl(3.7, 3.7, 1.04, 26), M(0, -0.5), tone(1));
      const say = SAYS.floor;
      for (let i = 0; i < say.length; i++) {
        const a = (-i / say.length) * TAU;
        inscribe(l, say[i], M(Math.sin(a) * 12.4, -0.44, Math.cos(a) * 12.4, 0, a).multiply(M(0, 0, 0, -Math.PI / 2)), { size: 0.62, deep: 0.1 });
      }
      kind(carveGeometry(b.build(), 0.25, 28), stone, [[0, 0]], { runes: l.build(), deep: -FOOT });
    }
    yield;
    // obelisks to either side of it
    {
      const b = mason(3),
        l = cutter(4),
        h = 17;
      for (let i = 0; i < 3; i++) b.add(box(6.2 - i * 1.15, 1.5, 6.2 - i * 1.15), M(0, i * 1.25 - 0.1), tone(i), { rough: 0.12 });
      b.add(cyl(1.25, 1.95, h, 4), M(0, 3 + h / 2, 0, 0, Math.PI / 4), tone(0), { rough: 0.12 });
      for (const [y, r] of [[3.6, 1.98], [h + 2.4, 1.36]] as const) b.add(cyl(r, r * 1.02, 0.5, 4), M(0, y, 0, 0, Math.PI / 4), GOLD, { gold: 1 });
      b.add(cyl(0.03, 1.3, 2.3, 4), M(0, h + 4.1, 0, 0, Math.PI / 4), GOLD, { gold: 1 });
      SAYS.tall.split(' ').forEach((w, s) => inscribe(l, w, M(0, 0, 0, 0, (s * Math.PI) / 2).multiply(M(0, 3 + h * 0.5, 1.6 * 0.7071 + 0.05, -Math.atan((0.7 * 0.7071) / h))), { size: 0.62, room: h * 0.78, down: true, deep: 0.2 }));
      kind(carveGeometry(b.build(), 0.25, 40), stone, [[25.5, 8, -0.3], [-25.5, 8, 0.3, 1.06, 0.03]], { runes: l.build(), solid: [[0, 2, 22]] });
    }
    yield;
    // columns, whole and broken
    const drums = (seed: number, h: number, whole: boolean) => {
      const b = mason(seed),
        n = Math.round(h / 2.4);
      b.add(box(4.2, 1.2, 4.2), M(0, 0.4), tone(1), { rough: 0.1 }).add(box(3.4, 0.7, 3.4), M(0, 1.35), tone(2), { rough: 0.1 });
      for (let i = 0; i < n; i++) b.add(cyl(1.18 - i * 0.03, 1.2 - i * 0.03, (h / n) * 0.97, 12), M((q() - 0.5) * 0.18, 1.7 + ((i + 0.5) * h) / n, (q() - 0.5) * 0.18, !whole && i === n - 1 ? 0.13 : 0, q() * 6), tone(i), { rough: !whole && i === n - 1 ? 0.5 : 0.08 });
      if (whole) b.add(cyl(1.7, 1, 1, 12), M(0, h + 2.1), GOLD, { gold: 1 }).add(box(3.7, 0.7, 3.7), M(0, h + 2.9), tone(0), { rough: 0.1 });
      return carveGeometry(b.build(), 0.25, 34);
    };
    kind(drums(5, 13, true), stone, [[23.5, -12.5, 0.4, 1, 0.05], [-23.5, -13, 0.2], [39, -19, 1.1, 0.9]], { solid: [[0, 1.6, 16]] });
    yield;
    kind(drums(6, 5.5, false), stone, [[-33, 19, 0.7], [30, 27, 0.2, 0.9], [-27, -24, 2, 0.8]], { solid: [[0, 1.6, 7]] });
    {
      const b = mason(7);
      for (let i = 0; i < 3; i++) b.add(cyl(1.12, 1.16, 2.5, 12), M(i * 2.9 - 2.9 + (i === 2 ? 0.7 : 0), 0.95, i === 2 ? 0.8 : 0, 0, i === 2 ? 0.35 : 0, 0).multiply(M(0, 0, 0, 0, 0, Math.PI / 2)), tone(i), { rough: 0.16 });
      kind(carveGeometry(b.build(), 0.25, 30), stone, [[-29, 28, 0.5], [35, 17, 2.2, 0.9]], { flat: true, deep: 0.25 });
    }
    yield;
    // two gates of the henge, looking in
    {
      const b = mason(8),
        l = cutter(9);
      for (const k of [-1, 1]) b.add(box(3.1, 14, 3.3), M(k * 4, 6, 0, 0, k * 0.05, k * 0.012), tone(k + 1), { rough: 0.35 });
      b.add(box(12.6, 2.7, 3.7), M(0.15, 14.4, 0, 0, 0, 0.012), tone(3), { rough: 0.3 });
      b.add(box(12.8, 0.3, 3.85), M(0.15, 13.2, 0, 0, 0, 0.012), GOLD, { gold: 1 });
      for (const s of [0, 1]) inscribe(l, SAYS.gate[s], M(0.15, 14.55, 0, 0, s * Math.PI, 0.012 * (s ? -1 : 1)).multiply(M(0, 0, 1.92)), { size: 0.5, room: 11, deep: 0.16 });
      kind(carveGeometry(b.build(), 0.4, 34), stone, [[37.5, -3, -Math.PI / 2 - 0.15, 1.05], [-38, 1, Math.PI / 2 + 0.1, 1, 0.02]], { runes: l.build(), deep: 0.8, solid: [[4, 1.9, 15], [-4, 1.9, 15]] });
    }
    yield;
    // rough stones out where the grass gives out, and the broken way that leads up to the floor from both sides
    {
      const g = boulder(41, 9, 3).scale(1.5, 2.6, 1.1),
        b = mason(10);
      b.add(g, null, tone(3), { rough: 0.05 });
      const out: Spot[] = [];
      for (let i = 0; i < 17; i++) {
        const a = i * 2.39996 + 0.4,
          x = Math.sin(a) * (27 + q() * 17),
          z = Math.cos(a) * (24 + q() * 24);
        if (Math.abs(x) > 14) out.push([x, z, q() * TAU, 0.35 + q() * 0.75, (q() - 0.5) * 0.5]);
      }
      kind(carveGeometry(b.build(), 0.2, 26), stone, out, { deep: 0.5 });
      yield;
      const s = mason(11);
      s.add(box(3.1, 0.8, 2.6), null, tone(1), { rough: 0.22 });
      const way: Spot[] = [];
      for (const side of [-1, 1])
        for (let i = 0; i < 11; i++)
          for (const k of [-1, 0, 1]) if (q() > (i - 3) * 0.09 && !(k && i > 7)) way.push([k * 3.3 + (q() - 0.5) * 0.7, side * (20.5 + i * 2.95 + (q() - 0.5) * 0.7), (q() - 0.5) * 0.16, 0.86 + q() * 0.18]);
      kind(carveGeometry(s.build(), 0.18, 20), stone, way, { flat: true, deep: 0.06, shade: false });
    }
    yield;
    // what grows: cypresses, bushes, and grass with flowers in it
    {
      const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
        l = new Leaves();
      l.cypress(0, 0, 0, 14, GREEN[0], seeded(21));
      kind(l.build(), leaf, [[31, -17, 0, 1.05], [-31.5, -18, 1, 1.2], [26.5, 19, 2, 0.8], [-26, 20.5, 3, 0.72], [40, 9, 4, 0.95], [-41, 13, 5, 1.05], [-35.5, -22, 6, 0.75], [34.5, -24, 0.5, 0.85], [33, 33, 1.5, 0.6], [-24.5, -2.5, 2.5, 0.62]], { deep: 0.3 });
      l.bush(0, 0.2, 0, 1.5, 0x6f8f45, seeded(22), 16);
      l.bush(1.6, 0, 0.7, 1.05, 0x8a9a4a, seeded(23), 12);
      const near: Spot[] = [];
      for (let i = 0; i < 34; i++) {
        const a = i * 2.39996,
          r = lerp(21.5, 45, q() ** 1.3),
          x = Math.sin(a) * r;
        if (Math.abs(x) > 8) near.push([x, Math.cos(a) * r * 1.05, q() * TAU, 0.6 + q() * 0.9]);
      }
      kind(l.build(), leaf, near, { deep: 0.35 });
      yield;
      const c = new THREE.Color();
      for (let i = 0; i < 9; i++) {
        const a = q() * TAU,
          x = (q() - 0.5) * 2.6,
          z = (q() - 0.5) * 2.6,
          h = 0.8 + q() * 0.7;
        l.card('grass', v(x, -0.1, z), v((q() - 0.5) * 0.5, h, (q() - 0.5) * 0.5), v(Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8), v(0, 1, 0.2).normalize(), c.setHex(TURF[i % 4]), 0.55);
      }
      for (let i = 0; i < 4; i++) {
        const x = (q() - 0.5) * 3,
          z = (q() - 0.5) * 3;
        l.core(new THREE.OctahedronGeometry(0.13 + q() * 0.08, 0), M(x, 0.65 + q() * 0.5, z, 0, q() * 3), c.setHex(BLOOM[i % BLOOM.length]).multiplyScalar(1.3));
      }
      const tufts: Spot[] = [];
      for (let i = 0; i < 230; i++) {
        const a = i * 2.39996,
          r = 0.42 + 0.56 * Math.sqrt((i + 0.5) / 230) + (q() - 0.5) * 0.06,
          x = Math.sin(a) * r * SIDE,
          z = Math.cos(a) * r * AHEAD;
        if (Math.hypot(x, z) > 20 && !(Math.abs(x) < 5.4 && Math.abs(z) < 46)) tufts.push([x, z, q() * TAU, 0.8 + q() * 0.8]);
      }
      kind(l.build(), leaf, tufts, { deep: 0.4, flat: true, shade: false });
    }

    yield;
    // the turf, which lies over the ground of the world as if poured out of the ring
    {
      const n = 72,
        rows = 24,
        flat: number[] = [],
        idx: number[] = [];
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= n; j++) {
          const r = (0.3 + 0.7 * (i / rows)) * 1.06,
            a = (j / n) * TAU;
          flat.push(Math.sin(a) * r * SIDE, 0, Math.cos(a) * r * AHEAD);
          const o = flat.length / 3 - 1;
          if (i && j) idx.push(o - n - 2, o - 1, o, o - n - 2, o, o - n - 1);
        }
      const g = new THREE.BufferGeometry(),
        c = new THREE.Color(),
        c2 = new THREE.Color(),
        col: number[] = [];
      for (let i = 0; i < flat.length; i += 3) {
        const k = fbm(flat[i] * 0.09 + 5, flat[i + 2] * 0.09);
        c.setHex(TURF[1]).lerp(c2.setHex(k > 0.5 ? TURF[2] : TURF[3]), clamp(Math.abs(k - 0.5) * 4, 0, 1));
        col.push(c.r, c.g, c.b);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(flat.length), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      const m = patinaMaterial(
        'turf',
        { blending: THREE.CustomBlending, depthWrite: false },
        { dirt: 0.55, bare: true, tone: [0.6, 1.3], grain: { of: 'sward', span: 17, deep: 0.8 } },
        sh => {
          Object.assign(sh.uniforms, this.u);
          shone(sh);
          sh.vertexShader =
            'varying vec2 vAt;\n' +
            // it lies on the ground, wherever that is drawn a little higher than it is
            sh.vertexShader.replace('vPatIsle = vec4(', 'vAt = position.xz; { vec4 q = mvPosition; q.xyz *= 1. - .01 - .35 / max(length(q.xyz), 4.); gl_Position = projectionMatrix * q; }\n vPatIsle = vec4(');
          sh.fragmentShader =
            'varying vec2 vAt; uniform float uGrow, uRoom; uniform vec3 uSoil;\n' +
            sh.fragmentShader.replace(
              '// --- baked light:',
              `{
                float out_ = length(vAt / (vec2(${SIDE.toFixed(1)}, ${AHEAD.toFixed(1)}) * uRoom));
                float big = patNoise(vAt * .085 + 3.) * .6 + patNoise(vAt * .21 + 9.) * .4, tuft = patNoise(vAt * .9) * .5 + patNoise(vAt * 2.6) * .5;
                float edge = uGrow * (.70 + .42 * big) - out_ + (tuft - .5) * .16;
                if (edge < 0.) discard;
                // dry where it gives out, bare where feet and wind have worn it
                float dry = smoothstep(.26, .03, edge), worn = smoothstep(.58, .72, patNoise(vAt * .16 + 21.) * .7 + tuft * .3) * .7;
                diffuseColor.rgb = mix(diffuseColor.rgb, uSoil * vec3(.92, .95, .72) * (.75 + .5 * tuft), max(dry * .72, worn * .55));
                diffuseColor.a = smoothstep(0., .07, edge);
              }
              // --- baked light:`,
            );
        },
        'altar',
      );
      this.turf = new THREE.Mesh(g, m);
      this.turf.renderOrder = 1;
      this.turf.receiveShadow = true;
      this.turf.frustumCulled = false;
      this.turf.userData.flat = Float32Array.from(flat);
    }
    yield;
    // the rock it lies on where there is no ground: flat on top, torn off below
    {
      const n = 60,
        pos: number[] = [],
        idx: number[] = [],
        col: number[] = [],
        rows = [0.0, 0.3, 0.55, 0.75, 0.88, 0.96, 1.0, 0.985, 0.93, 0.86, 0.74, 0.6, 0.44, 0.28, 0.13, 0.0],
        down = [0, 0, 0, 0, 0, 0, 1.2, 4, 8, 13, 19, 27, 35, 43, 50, 55];
      rows.forEach((r, i) => {
        for (let j = 0; j <= n; j++) {
          const a = (j / n) * TAU,
            s = Math.sin(a),
            c = Math.cos(a),
            far = 1 / rim(s * SIDE, c * AHEAD),
            rag = i > 6 ? 1 + (fbm(a * 3.1 + 30 + s, down[i] * 0.09) - 0.5) * 0.5 : 1,
            x = s * SIDE * far * r * rag,
            z = c * AHEAD * far * r * rag;
          pos.push(x, i < 6 ? this.top(x, z) : this.top(s * SIDE * far * 0.97, c * AHEAD * far * 0.97) - down[i] * (0.8 + 0.5 * fbm(a * 2.2 + 3, 8)), z);
          // laid down in bands
          const k = i < 6 ? 1.02 : 0.62 + 0.42 * fbm(3, down[i] * 0.31 + a * 0.12) + 0.12 * (fbm(a * 6, down[i] * 0.2) - 0.5);
          col.push(k, k, k);
          const o = pos.length / 3 - 1;
          if (i && j) idx.push(o - n - 2, o - 1, o, o - n - 2, o, o - n - 1);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setIndex(idx);
      const f = g.toNonIndexed(); // broken rock, so every face is its own
      f.computeVertexNormals();
      this.rock = new THREE.Mesh(f, patinaMaterial('cliff', {}, { dirt: 0.55, bare: true, tone: [0.62, 1.3], grain: { of: 'rock', span: 26, deep: 1.5 } }, shone, 'altar-rock'));
      this.rock.castShadow = this.rock.receiveShadow = true;
    }
    yield;
    // small pieces of home adrift over it, grass and all
    {
      const b = mason(12),
        torn = boulder(77, 11, 3),
        p = torn.attributes.position;
      // flat on top and drawn out below, as if pulled out of the ground
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i),
          k = y < 0 ? 1 + y * 0.62 : 1;
        p.setXYZ(i, p.getX(i) * k, y < 0 ? y * 1.5 : Math.min(y, 0.12), p.getZ(i) * k * 0.92);
      }
      b.add(torn, null, 0xc4a08c, { rough: 0.06 });
      b.add(new THREE.SphereGeometry(0.95, 14, 5, 0, TAU, 0, Math.PI / 2).scale(1, 0.34, 0.93).translate(0, 0.02, 0), null, TURF[1], { rough: 0.13, jitter: 0.2 });
      this.motes = new THREE.InstancedMesh(carveGeometry(b.build(), 0.1, 24), stone, DRIFT.length);
      this.motes.castShadow = true;
      this.motes.frustumCulled = false;
    }
    this.root.add(this.stones, this.turf, this.rock, this.motes);
  }
  /** How high the top of a torn-out rock is at a spot, from the middle of the ring. */
  private top(x: number, z: number, size = 1) {
    const r = rim(x, z),
      out = smooth(0.42, 0.8, r);
    return -FOOT + (out * (fbm(x * 0.06 + 2, z * 0.06 + 7) - 0.42) * 5 - smooth(0.86, 1, r) * 2.2) * size;
  }
  /** Lies down round a ring that stands there. */
  lie(bed: Bed, at: THREE.Vector3, yaw: number) {
    while (this.step());
    this.bed = bed;
    this.at.copy(at);
    this.yaw = yaw;
    const { root, turf, rock, u, solid } = this,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      size = bed.small ? TIGHT : 1,
      low = (x: number, z: number): number | null => {
        if (!bed.ground) return rim(x / size, z / size) > 0.985 ? null : this.top(x / size, z / size, size);
        const y = bed.ground(at.x + x * c + z * s, at.z - x * s + z * c);
        return y === null ? null : y - at.y;
      };
    root.position.copy(at);
    root.rotation.y = yaw;
    rock.visible = !bed.ground;
    rock.scale.setScalar(size);
    rock.position.y = FOOT * (size - 1);
    u.uRing.value.copy(at);
    rock.material.color.setHex(bed.soil);
    u.uSoil.value.setHex(bed.soil);
    u.uRoom.value = size;
    // the turf
    const flat = turf.userData.flat as Float32Array,
      p = turf.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = flat[i * 3] * size,
        z = flat[i * 3 + 2] * size;
      p.setXYZ(i, x, (low(x, z) ?? -FOOT) + 0.4, z);
    }
    p.needsUpdate = true;
    turf.geometry.computeVertexNormals();
    // and all that stands on it
    solid.length = 0;
    for (const { mesh, spots, runes, deep, flat: lies, solid: hard } of this.kinds) {
      spots.forEach(([x, z, turn = 0, big = 1, lean = 0], i) => {
        const y = deep === -FOOT ? -FLOOR : low(x, z),
          off = y === null || Math.abs(y + FOOT) > 11 || Math.hypot(x, z) > (bed.small ? 29 : 99);
        if (off) _m.makeScale(0, 0, 0);
        else {
          _m.compose(_p.set(x, deep === -FOOT ? y : y - deep, z), _q.setFromEuler(_e.set(0, turn, lean)), _s.setScalar(big));
          for (const [by, r, tall] of hard) solid.push([x + Math.cos(turn) * by * big, z - Math.sin(turn) * by * big, r * big, y - 2, y + tall * big]);
          if (lies) {
            _n.set((low(x - 1, z) ?? y) - (low(x + 1, z) ?? y), 2, (low(x, z - 1) ?? y) - (low(x, z + 1) ?? y)).normalize();
            _m.compose(_p, _q.premultiply(_t.setFromUnitVectors(_up, _n)), _s);
          }
        }
        mesh.setMatrixAt(i, _m);
        runes?.setMatrixAt(i, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (runes) runes.instanceMatrix.needsUpdate = true;
    }
    this.motes.count = bed.small ? 3 : DRIFT.length;
  }
  /** Stone stops a ship: it slides off what stands here, and off the rock all of it lies on. */
  keep(k: { readonly pos: THREE.Vector3; readonly vel: THREE.Vector3 }) {
    const { bed, at, yaw, root } = this;
    if (!bed || !root.visible || Math.abs(this.stones.position.y) > 1) return;
    const { pos: p, vel: v } = k,
      dx = p.x - at.x,
      dz = p.z - at.z,
      y = p.y - at.y;
    if (dx * dx + dz * dz > 70 * 70 || y > 12 || y < -90) return;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    let x = dx * c - dz * s,
      z = dx * s + dz * c;
    /** Out along that way, and no further in. */
    const off = (nx: number, ny: number, nz: number, by: number) => {
      const wx = nx * c + nz * s,
        wz = nz * c - nx * s,
        into = v.x * wx + v.y * ny + v.z * wz;
      p.x += wx * by;
      p.y += ny * by;
      p.z += wz * by;
      if (into < 0) (v.x -= wx * into), (v.y -= ny * into), (v.z -= wz * into);
      x += nx * by;
      z += nz * by;
    };
    for (const [sx, sz, r, low, top] of this.solid) {
      const d = Math.hypot(x - sx, z - sz) || 1e-3;
      if (d < r + HULL && y > low - HULL && y < top + HULL) off((x - sx) / d, 0, (z - sz) / d, r + HULL - d);
    }
    if (Math.hypot(x, z) < 18.5 && y < -FLOOR + HULL) off(0, 1, 0, Math.min(HULL - FLOOR - y, 1.5));
    if (bed.ground) return;
    const size = bed.small ? TIGHT : 1,
      r = rim(x / size, z / size);
    if (r >= 1.04) return;
    const over = this.top(x / size, z / size, size) + HULL - y,
      under = y + FOOT + 55 * size * (1 - r) + HULL + 3,
      d = Math.hypot(x, z) || 1,
      out = (1.04 - r) * 44 * size;
    if (over <= 0 || under <= 0) return;
    if (over < under && over < out + 6) off(0, 1, 0, Math.min(over, 2.5));
    else if (under < out) off(0, -1, 0, Math.min(under, 2.5));
    else off(x / d, 0, z / d, Math.min(out, 2.5));
  }
  hide() {
    this.root.visible = false;
  }
  /** `up` is how far the ring has come up, 0 to 1. */
  update(dt: number, up: number, t: number, near: number, fx: VFXPool) {
    const { root, bed, at, yaw } = this;
    root.visible = !!bed && up > 0;
    if (!bed || !root.visible) return;
    const grown = 1 - (1 - up) ** 3;
    // out of the ground where there is one, and out of nothing where there is none
    root.scale.setScalar(bed.ground ? 1 : 0.2 + 0.8 * grown);
    this.stones.position.y = bed.ground ? (grown - 1) * 26 : 0;
    this.u.uGrow.value = bed.ground ? up : 1;
    for (const { mesh } of this.kinds) if (!mesh.castShadow) mesh.visible = near < 520; // grass and paving are nothing but specks from further off
    this.u.uHome.value.set(0.62, 0.5, 0.52).multiplyScalar(grown * (bed.ground ? 1 : 1.9)); // those in the air hang where it is dark
    DRIFT.forEach(([x, y, z, r], i) => {
      _m.compose(_p.set(x, y + Math.sin(t * 0.5 + i * 1.9) * 0.7, z), _q.setFromEuler(_e.set(Math.sin(t * 0.31 + i) * 0.07, t * 0.05 * (i % 2 ? 1 : -1) + i * 2, Math.cos(t * 0.27 + i) * 0.07)), _s.setScalar(r * grown));
      this.motes.setMatrixAt(i, _m);
    });
    this.motes.instanceMatrix.needsUpdate = true;
    // petals on the air, in the colours that flower at home
    if (near < 260 && Math.random() < dt * 14 * up) {
      const a = rand(TAU),
        r = rand(12, 40) * (bed.small ? TIGHT : 1),
        x = Math.sin(a) * r,
        z = Math.cos(a) * r,
        c = Math.cos(yaw),
        s = Math.sin(yaw),
        k = _c.setHex(BLOOM[(Math.random() * BLOOM.length) | 0]);
      fx.spark(at.x + x * c + z * s, at.y - rand(4, 17), at.z - x * s + z * c, rand(-2, 2), rand(0.6, 2.4), rand(-2, 2), rand(1.8, 3.2), rand(0.1, 0.17), k.r * 1.4, k.g * 1.4, k.b * 1.4, 0, 0.3);
    }
  }
}
/** Where the small pieces drift, and how big they are. */
const DRIFT: readonly (readonly [number, number, number, number])[] = [[-27, 6, -9, 2.4], [25.5, 11, -7, 1.7], [-22.5, 14, 6, 1.2], [36, 7, 16, 3.1], [-42, 3, -12, 3.4], [31, 16, -26, 2.2], [-34, 13, 24, 1.8]];
const _m = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _n = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _t = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _up = new THREE.Vector3(0, 1, 0),
  _c = new THREE.Color();
