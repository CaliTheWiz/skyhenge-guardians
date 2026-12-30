/* SKYHENGE GUARDIANS / wells.ts
   Five old wells out in the free desert, each shut in its own way: pinned by a crystal, under a drift, under two slabs that lean together, capped, and in the great
   hall under a hanging stone. What opens one is always something a ship does anyway: shooting, flying low and fast, going through a gap, a bomb.
   White birds go round over the ones under the sky, because they can smell the water. An open well stays open for good. Water stands up out of
   it, a patch of green grows round it, and one more jet plays in the lake of the oasis, so that is where one sees how many are left. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { GREEN } from './desert';
import { datePalm, palmMaterials } from './flora';
import { LAKE } from './gorge';
import { bird, blades, bloom, grassMaterial, growing } from './oasis';
import { CONES, spot } from './pools';
import { WELLS } from './progress';
import { fill } from './raiders';
import { SUN, TIME } from './textures';
import { carving, gem, gemMaterial } from './titan';
import { SWASH } from './water';
import { Wisp } from './wisp';
import { GeoBatch, M, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { Strata } from './strata';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How each is shut, and where: along and across the line. The first lies in view of where one comes in. */
const SHUT = [
  { how: 'pin', s: -700, a: -43 },
  { how: 'drift', s: -1020, a: 40 },
  { how: 'lean', s: 1530, a: -24 },
  { how: 'cap', s: 3290, a: 28 },
  { how: 'stone', s: 4984, a: -52 },
] as const satisfies { readonly length: typeof WELLS };
/** When each of the slabs is down, in seconds after the well opens, and how long it falls. */
const FALLS = [1.85, 2.15],
  FALLING = 1.8;
type How = (typeof SHUT)[number]['how'];
const R = 8.4, // the mouth
  RISE = 3, // how high its rim stands
  LIT = 46, // how far out it goes green
  LEAN = { foot: 12.7, top: 33, deep: 8, thick: 4.4 }, // the two slabs: how far from the middle their inner faces stand, how high they meet, half of how wide they are
  TILT = Math.atan(LEAN.foot / LEAN.top),
  LONG = Math.hypot(LEAN.foot, LEAN.top),
  HANG = 40, // how high the stone in the hall hangs
  JET = 15; // how high the water stands
const gold = { gold: 1, jitter: 0.1 };

interface Well {
  readonly i: number;
  readonly how: How;
  readonly s: number;
  /** The middle of its mouth. */
  readonly at: THREE.Vector3;
  readonly root: THREE.Group;
  readonly halves: THREE.Group;
  /** What keeps it shut. */
  readonly lock: THREE.Object3D;
  readonly pool: THREE.Object3D;
  readonly jet: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly green: THREE.Object3D[];
  readonly reach: { value: THREE.Vector3 };
  readonly mark: SandMark | null;
  /** 0 shut, 1 as good as open. The drift goes by this. */
  k: number;
  open: boolean;
  /** Seconds since it opened, and since the stone over it was let go or it was flown through. */
  t: number;
  fell: number;
  wet: number;
  /** On which side of the slabs the ship is, and how flat each of them comes to lie on the sand. */
  side: number;
  readonly rest: readonly [number, number];
}

/** A column of water that opens out at the top and comes down round itself. */
const spout = (() => {
  const line: [number, number][] = [[0.8, 0], [0.62, 3], [0.55, 6], [0.62, 9], [0.95, 11.6], [1.7, 13.6], [2.8, 14.7], [4, 14.6], [5.1, 12.9], [5.9, 9.8], [6.5, 5.6], [6.9, 0]];
  return () => new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), 18);
})();
const water = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uSwash: SWASH, uK: { value: 0 }, uDark: { value: 0 } },
    vertexShader: `varying vec2 vU; varying float vFar; uniform float uK, uTime;
      void main(){
        vU = uv; vec3 p = position;
        p.xz *= 1. + .06 * sin(uTime * 7. + position.y * .9 + uv.x * 12.);
        p.y *= uK * (1. + .05 * sin(uTime * 3.1) + .03 * sin(uTime * 7.7 + uv.x * 19.));
        vec4 q = modelViewMatrix * vec4(p, 1.); vFar = -q.z; gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: `varying vec2 vU; varying float vFar; uniform float uTime, uK, uDark; uniform sampler2D uSwash;
      void main(){
        float n = texture2D(uSwash, vec2(vU.x * 2., vU.y * .9 - uTime * .9)).r * .55 + texture2D(uSwash, vec2(vU.x * 5. + .3, vU.y * 2.1 - uTime * 1.5)).r * .45,
          core = smoothstep(.42, .2, vU.y), a = mix(smoothstep(.40, .62, n) * .72, .9, core) * smoothstep(1., .86, vU.y) * smoothstep(3., 12., vFar) * smoothstep(0., .08, uK);
        vec3 c = mix(vec3(.34, .62, .68), vec3(1.05, 1.05, 1.02), smoothstep(.3, .62, n));
        gl_FragColor = vec4(c * (1. - .55 * uDark), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

export class Wells {
  readonly list: Well[] = [];
  readonly marks: SandMark[] = [];
  private on = false;
  /** One jet in the lake for each that is open, and how high it plays. */
  private readonly jets: { o: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; k: number }[] = [];
  private readonly birds: THREE.InstancedMesh;
  private readonly flap = { value: 0 };
  private readonly bow: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private round = 0;
  /** What comes out of the last one with the water, if there is a skin to win by it. */
  private readonly wisp: Wisp;

  /** Which one has just been opened, where, and whether it was the last. */
  onOpen: (i: number, at: THREE.Vector3, all: boolean) => void = () => {};

  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const [bark, frond] = palmMaterials(),
      palm = datePalm(seeded(9)),
      tufts = [blades(1322, 30, 1.9, [0.7, 1.9], 0.1, [0.21, 0.55, 0.25]), blades(1324, 24, 1.7, [0.6, 1.5], 0.08, [0.26, 0.45, 0.22], bloom([0x6f8dff, 0xffc93a, 0xe9ecff], 0.3))],
      jet = spout();
    SHUT.forEach(({ how, s, a }, i) => this.list.push(this.build(i, how, s, a, jet, palm, bark, frond, tufts)));
    for (let i = 0; i < WELLS; i++) {
      const o = new THREE.Mesh(jet, water()),
        hold = new THREE.Group();
      // out of the mounds of white stone in the lake
      o.scale.setScalar(1.15);
      spot(CONES[i][0], CONES[i][1], 1.4, o.position);
      o.renderOrder = 3;
      hold.add(o);
      st.add(hold, LAKE.s0, LAKE.s1);
      this.jets.push({ o, k: 0 });
    }
    this.birds = new THREE.InstancedMesh(...bird(this.flap), 20);
    this.birds.frustumCulled = false;
    this.birds.visible = false;
    // sunlight on all that spray: a bow that stands where it does for any eye, with its middle straight away from the sun
    this.bow = new THREE.Mesh(
      new THREE.RingGeometry(Math.tan(0.665), Math.tan(0.745), 80, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uK: { value: 0 } },
        vertexShader: 'varying vec2 vP; varying float vY; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vY = w.y - cameraPosition.y; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec2 vP; varying float vY; uniform float uK;
          void main(){
            float t = (atan(length(vP)) - .665) / .08;
            vec3 c = clamp(vec3(1.5 - abs(t - 1.) * 3.4, 1.35 - abs(t - .56) * 3.6, 1.4 - abs(t - .16) * 3.8), 0., 1.) + vec3(.35, 0., .45) * smoothstep(.22, 0., t);
            gl_FragColor = vec4(c * uK * smoothstep(0., .16, t) * smoothstep(1., .84, t) * smoothstep(-30., 60., vY), 1.);
          }`,
      }),
    );
    this.bow.frustumCulled = false;
    this.bow.renderOrder = 5;
    this.bow.quaternion.setFromUnitVectors(V(0, 0, 1), SUN);
    this.bow.scale.setScalar(520);
    this.bow.visible = false;
    this.wisp = new Wisp(fx);
    g.root.add(this.birds, this.bow, this.wisp.root);
    this.set(false, []);
  }

  private build(i: number, how: How, s: number, a: number, jetGeo: THREE.BufferGeometry, palm: readonly THREE.BufferGeometry[], bark: THREE.Material, frond: THREE.Material, tufts: readonly THREE.BufferGeometry[]): Well {
    const { g, st } = this,
      p = g.place(s, a, 0, V()),
      c = { ...g.at(s) },
      floor = (x: number, z: number, s1: number, a1: number) => {
        const d = { ...g.at(s1) };
        return d.y + g.rise(d, s1, a1, x, z);
      },
      deep = how === 'stone',
      at = V(p.x, floor(p.x, p.z, s, a), p.z),
      root = new THREE.Group(),
      hold = new THREE.Group(),
      q = seeded(1330 + i),
      solid = (b: GeoBatch, edge = 0.3) => {
        const m = new THREE.Mesh(carveGeometry(b.build(), edge), st.stone);
        m.castShadow = m.receiveShadow = true;
        return m;
      };
    root.position.copy(at);
    root.rotation.y = c.yaw;
    // the rim: two courses of blocks that have settled, a gold band, and four short posts with a dragonfly's eye on each
    const rim = carving(1340 + i);
    rim.round = 0;
    for (const [n, r, y, h, w] of [[16, R + 2.4, 0.5, 2.6, 3.4], [14, R + 1.5, 2.1, 1.8, 2.8]] as const)
      for (let j = 0; j < n; j++) {
        const t = ((j + (n % 4) * 0.12) / n) * TAU;
        rim.add(box((TAU * r) / n - 0.16, h, w), M(Math.cos(t) * r, y + q() * 0.22, Math.sin(t) * r, q() * 0.04, -t + Math.PI / 2, q() * 0.04), j % 3 ? 0xcfae7c : 0xb8966a, { rough: 0.3, jitter: 0.14 });
      }
    rim.add(new THREE.TorusGeometry(R + 0.35, 0.34, 5, 40).rotateX(Math.PI / 2), M(0, RISE + 0.1), 0xffffff, gold);
    for (let j = 0; j < 4; j++) {
      const t = ((j + 0.5) / 4) * TAU;
      rim.add(box(2.2, 6.4, 2.2), M(Math.cos(t) * (R + 4.4), 2.4, Math.sin(t) * (R + 4.4), 0, -t, (q() - 0.5) * 0.16), 0xdcc294, { rough: 0.25 });
      rim.add(new THREE.OctahedronGeometry(1.25, 0), M(Math.cos(t) * (R + 4.4), 6.6, Math.sin(t) * (R + 4.4)), 0xffffff, gold);
    }
    root.add(solid(rim));
    // the lid, in two halves that lie back against the rim when it opens
    const halves = new THREE.Group();
    if (how === 'pin' || how === 'drift' || how === 'lean')
      for (const k of [-1, 1]) {
        const b = carving(1350 + i * 2 + k),
          half = new THREE.Group();
        b.round = 0;
        for (let j = 0; j < 7; j++) {
          const z = -R + ((j + 0.5) * R * 2) / 7,
            w = Math.sqrt(Math.max(1, R * R - z * z)) - 0.2;
          b.add(box(w, 1.1, (R * 2) / 7 - 0.14), M(-k * (R - w / 2), 0, z), j % 2 ? 0xc9a572 : 0xd8bd8c, { rough: 0.2, jitter: 0.1 });
        }
        // half a dragonfly: two wings, and its body along the seam
        for (const [z, turn, long] of [[-1.6, 0.35, 6.2], [1.2, -0.3, 5.2]] as const) b.add(new THREE.OctahedronGeometry(1, 0), M(-k * (R - long * 0.52), 0.6, z, 0, k * turn, 0, long * 0.5, 0.34, 1), 0xffffff, gold);
        b.add(box(0.7, 0.5, 11), M(-k * (R - 0.4), 0.6, 0.6), 0xffffff, gold);
        half.add(solid(b));
        half.position.set(k * R, RISE, 0);
        half.userData.k = k;
        halves.add(half);
      }
    root.add(halves);
    const lock = this.lock(how, i, solid);
    root.add(lock);
    // what comes up in it
    const pool = new THREE.Mesh(new THREE.CircleGeometry(R, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: deep ? 0x0a3a44 : 0x17616a, roughness: 0.08, envMapIntensity: 1.4 })),
      jet = new THREE.Mesh(jetGeo, water());
    jet.material.uniforms.uDark.value = +deep;
    jet.position.y = 1.6;
    jet.renderOrder = 3;
    root.add(pool, jet);
    // and round it
    const reach = { value: V(at.x, at.z, 0) },
      grass = grassMaterial(reach),
      green: THREE.Object3D[] = [],
      put = (n: number, r0: number, r1: number, size: readonly [number, number], y: number) => {
        const out: THREE.Matrix4[] = [];
        for (let j = 0; j < n * 6 && out.length < n; j++) {
          const t = q() * TAU,
            r = lerp(r0, r1, q() ** 1.5),
            u = Math.cos(t) * r,
            w = Math.sin(t) * r,
            o = g.place(s + w, a + u, 0, V()),
            k = lerp(size[0], size[1], q());
          if (Math.abs(a + u) > c.w + 8 || (how === 'lean' && Math.abs(u) > 11 && Math.abs(w) < 12)) continue; // the slabs come down there
          out.push(new THREE.Matrix4().compose(V(o.x, floor(o.x, o.z, s + w, a + u) + y, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((q() - 0.5) * 0.2, q() * TAU, (q() - 0.5) * 0.2)), V(k, k, k)));
        }
        return out;
      },
      many = (geo: THREE.BufferGeometry, mat: THREE.Material, set: THREE.Matrix4[]) => {
        const o = new THREE.InstancedMesh(geo, mat, set.length);
        set.forEach((m, j) => o.setMatrixAt(j, m));
        o.computeBoundingSphere();
        o.receiveShadow = true;
        hold.add(o);
        green.push(o);
        return o;
      };
    if (!deep) {
      const set = put(6, R + 9, 27, [0.8, 1.35], -0.5),
        crown = growing(frond.clone(), reach, true);
      many(palm[0], growing(bark.clone(), reach), set).castShadow = true;
      const o = many(palm[1], crown, set);
      o.castShadow = true;
      o.customDepthMaterial = growing(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), reach, true);
    }
    many(tufts[0], grass, put(64, R + 4.5, 36, [0.8, 1.7], -0.1));
    many(tufts[1], grass, put(46, R + 4.5, 32, [0.9, 1.7], -0.1));
    hold.add(root);
    const outer = new THREE.Group();
    outer.add(hold);
    st.add(outer, s);
    const hit = { pin: [30, 8.5], cap: [60, 4], stone: [70, HANG + 9], drift: null, lean: null }[how],
      mark: SandMark | null = hit && { kind: 'sand', role: 'well', pos: V(at.x, at.y + hit[1], at.z), vel: V(), r2: hit[0], alive: false, sh: 0, hp: 1, hit: 0 };
    if (mark) this.marks.push(mark);
    // each slab falls outward until it meets the sand, wherever that is
    const rest = [-1, 1].map(k => {
      let up = 0;
      for (let d = 6; d < LONG; d += 3) {
        const o = g.place(s, a + k * (LEAN.foot + LEAN.thick + d), 0, V());
        up = Math.max(up, Math.atan2(floor(o.x, o.z, s, a + k * (LEAN.foot + LEAN.thick + d)) - at.y - 1.2, d));
      }
      return Math.PI / 2 - up;
    }) as [number, number];
    return { i, how, s, at, side: 0, rest, root: hold, halves, lock, pool, jet, green, reach, mark, k: 0, open: false, t: 99, fell: -1, wet: 0 };
  }
  /** What keeps one shut. */
  private lock(how: How, i: number, solid: (b: GeoBatch, edge?: number) => THREE.Mesh) {
    const o = new THREE.Group(),
      b = carving(1360 + i);
    b.round = 0;
    if (how === 'pin') {
      const mat = gemMaterial();
      (mat.uniforms.uTint.value as THREE.Color).setRGB(1.5, 0.12, 0.62);
      const spike = new THREE.Mesh(gem(5.2, 6, 1361, 4), mat);
      spike.scale.setScalar(1.55);
      spike.position.y = 9;
      spike.rotation.set(Math.PI + 0.16, 0.4, 0.1);
      o.add(spike);
    } else if (how === 'drift') {
      // a dune with its back to the wind, over all of it but the tops of the posts
      const rings = 9,
        n = 44,
        pos: number[] = [],
        idx: number[] = [];
      for (let r = 0; r <= rings; r++)
        for (let j = 0; j <= n; j++) {
          const t = (j / n) * TAU,
            d = r / rings,
            far = 21 * (1 + 0.16 * Math.cos(t) + 0.06 * Math.sin(3 * t));
          pos.push(Math.cos(t) * far * d, 7.2 * (1 - smooth(0, 1, d)) * (1 + 0.1 * Math.cos(t - 1) * d) - 0.5 * d, Math.sin(t) * far * d);
          if (r && j) {
            const e = r * (n + 1) + j;
            idx.push(e, e - 1, e - n - 1, e - 1, e - n - 2, e - n - 1);
          }
        }
      const dune = new THREE.BufferGeometry();
      dune.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      dune.setIndex(idx);
      dune.computeVertexNormals();
      const m = new THREE.Mesh(this.st.plain(dune), this.st.rock);
      m.receiveShadow = true;
      o.add(m);
    } else if (how === 'lean') {
      // two great slabs, each in three lengths, whose inner faces meet over the middle. Each turns about the outer edge of its foot
      for (const k of [-1, 1]) {
        const slab = new THREE.Group(),
          long = LONG + (k > 0 ? 2.6 : 0); // one lies on the other
        for (let j = 0; j < 3; j++) {
          const c = carving(1370 + j * 2 + (k + 1) / 2),
            y0 = j ? (long * j) / 3 : -4,
            y1 = (long * (j + 1)) / 3,
            piece = new THREE.Group(),
            rough = { rough: 0.35, jitter: 0.12 };
          c.round = 0;
          const wide = 2 * LEAN.deep - j * 1.6,
            tall = y1 - y0 - 0.14;
          for (const [z, w] of [[-0.29, 0.42], [0.21, 0.58]] as const) c.add(box(LEAN.thick - 0.3 * j, tall, wide * w - 0.14), M((-k * LEAN.thick) / 2, tall / 2, wide * z), (j + (z > 0 ? 1 : 0)) % 2 ? 0xcfae7c : 0xbd9a6c, rough);
          c.add(box(LEAN.thick + 0.5, 1.1, wide + 0.5), M((-k * LEAN.thick) / 2, tall - 1.4), 0xffffff, gold);
          // half a dragonfly on both faces of the middle one, as on the lids
          if (j === 1)
            for (const x of [0.12, -LEAN.thick - 0.12]) {
              c.add(box(0.5, 9.5, 0.9), M(k * x, tall / 2 - 0.6), 0xffffff, gold);
              for (const [y, turn, far] of [[8.6, 0.3, 6], [6.2, -0.24, 5]] as const) for (const d of [-1, 1]) c.add(new THREE.OctahedronGeometry(1, 0), M(k * x, y, d * far * 0.55, -d * turn, 0, 0, 0.3, 0.95, far * 0.5), 0xffffff, gold);
            }
          piece.add(solid(c, 0.4));
          piece.position.y = y0;
          piece.userData.y = y0;
          slab.add(piece);
        }
        slab.position.x = k * (LEAN.foot + LEAN.thick);
        slab.userData.k = k;
        o.add(slab);
      }
    } else {
      // one thick slab, split across. Where it is split it glows a little, as anything here does that only a bomb will break
      const rng = seeded(1366 + i);
      for (let j = 0; j < 7; j++) {
        const t = (j / 7) * TAU,
          r = j ? 5 : 0;
        b.add(new THREE.DodecahedronGeometry(4.3, 0), M(j ? Math.cos(t) * r : 0, 0.4 + rng() * 0.5, j ? Math.sin(t) * r : 0, rng() * 0.3, rng() * 6, rng() * 0.3, 1, 0.52, 1), j % 2 ? 0x9a8468 : 0x86725a, { rough: 0.8, jitter: 0.16 });
      }
      const slab = solid(b, 0.5);
      o.add(slab);
      if (how === 'cap') {
        const c = new GeoBatch(seeded(1367), 0);
        for (let j = 0; j < 5; j++) {
          let x = 0,
            z = 0,
            t = (j / 5) * TAU + 0.3;
          for (let e = 0; e < 4; e++) {
            const long = 1.9 + rng() * 0.7;
            t += (rng() - 0.5) * 1.1;
            c.add(box(long + 0.2, 0.5, 0.62 - e * 0.1), M(x + (Math.cos(t) * long) / 2, 2.55 - e * 0.28, z + (Math.sin(t) * long) / 2, 0, -t), 0xffffff);
            x += Math.cos(t) * long;
            z += Math.sin(t) * long;
          }
        }
        const crack = new THREE.Mesh(c.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.6, 1.9, 0.4) }));
        o.add(crack);
      }
      if (how === 'stone') {
        // it hangs by a neck with a pink stone in it
        const h = new GeoBatch(seeded(1368)),
          tooth = new THREE.Group(),
          mat = gemMaterial();
        for (let j = 0; j < 8; j++) {
          const f = j / 8,
            r = 7.4 * (0.1 + 0.9 * f ** 0.7);
          h.add(cyl(7.4 * (0.1 + 0.9 * ((j + 1) / 8) ** 0.7), r, 3.4, 9), M(0, j * 3.2 + 1.6, 0, 0, j * 0.8), 0xb0a4b4, { rough: 1, jitter: 0.12 });
        }
        const body = new THREE.Mesh(this.st.plain(h.build(), 0.9), this.st.rock);
        (mat.uniforms.uTint.value as THREE.Color).setRGB(1.5, 0.12, 0.62);
        const stone = new THREE.Mesh(gem(3.6, 6, 9, 0), mat);
        stone.position.set(0, 9, 6);
        stone.scale.setScalar(1.3);
        const back = stone.clone();
        back.position.z = -6;
        tooth.add(body, stone, back);
        tooth.position.y = HANG;
        o.userData.tooth = tooth;
        // the neck stays up in the roof
        const n = new GeoBatch(seeded(1369));
        for (let j = 0; j < 9; j++) n.add(cyl(5 + j * 0.9, 4.2 + j * 0.9, 6.4, 9), M(0, HANG + 28 + j * 6, 0, 0, j), 0xa99cae, { rough: 1, jitter: 0.12 });
        o.add(new THREE.Mesh(this.st.plain(n.build(), 0.9), this.st.rock), tooth);
        o.userData.slab = slab;
      }
    }
    return o;
  }

  /* ---------- coming and going ---------- */
  /** A light in the shape of the Glasswing comes up out of the water at `at` and flies to the ship. `then` is when it gets there. */
  send(at: THREE.Vector3, then: () => void) {
    this.wisp.begin(at, then);
  }
  /** `open` is which of them have been opened before. */
  set(on: boolean, open: readonly number[]) {
    this.on = on;
    this.wisp.end();
    for (const w of this.list) {
      w.open = on && open.includes(w.i);
      w.k = +w.open;
      w.t = w.open ? 99 : -1;
      w.fell = -1;
      w.wet = 0;
      w.side = 0;
      w.root.visible = on;
      if (w.how === 'lean') this.g.tent = on && !w.open ? { ...LEAN, s: w.s, a: SHUT[w.i].a, at: w.at } : null;
      if (w.mark) {
        w.mark.alive = false;
        w.mark.hp = w.how === 'pin' ? 7 : 1;
      }
      const tooth = w.lock.userData.tooth as THREE.Object3D | undefined;
      if (tooth) tooth.position.y = HANG;
      this.pose(w);
    }
    for (const j of this.jets) j.k = 0;
    this.jets.forEach((j, i) => ((j.k = +(on && i < this.count)), this.play(j)));
    this.birds.visible = on;
    this.bow.visible = false;
    this.bow.material.uniforms.uK.value = 0;
  }
  get count() {
    return this.list.reduce((n, w) => n + +w.open, 0);
  }
  private play(j: Wells['jets'][number]) {
    j.o.visible = j.k > 0.01;
    j.o.material.uniforms.uK.value = j.k;
  }
  /** Everything about one that goes by how far open it is. */
  private pose(w: Well) {
    const up = w.open ? clamp(w.t / 1.1, 0, 1) : 0,
      back = up * up * (3 - 2 * up) * 1.95 + (up >= 1 ? 0.06 * Math.exp(-(w.t - 1.1) * 3) * Math.sin(w.t * 16) : 0);
    for (const h of w.halves.children) h.rotation.z = -(h.userData.k as number) * back;
    w.halves.visible = w.how !== 'drift' || w.k > 0.5;
    const { lock } = w;
    if (w.how === 'drift') {
      lock.visible = w.k < 0.995;
      lock.scale.set(1, Math.max(0.01, 1 - w.k), 1);
      lock.position.y = -1.2 * w.k;
    } else if (w.how === 'lean') {
      // the water throws them apart: slowly at first, and then they come down
      lock.children.forEach((o, i) => {
        const late = w.open ? w.t - FALLS[i] : 0,
          u = clamp(1 + late / FALLING, 0, 1),
          k = o.userData.k as number,
          hit = Math.max(0, late),
          loose = w.open ? smooth(0, 0.35, hit) : 0;
        o.rotation.z = -k * (lerp(-TILT, w.rest[i], w.open ? u ** 2.4 : 0) - (hit > 0 ? 0.05 * Math.exp(-hit * 5) * Math.abs(Math.sin(hit * 11)) : 0));
        // and break where they were joined
        o.children.forEach((p, j) => {
          p.position.y = (p.userData.y as number) + loose * j * 0.9;
          p.position.x = -k * loose * [0.5, -0.4, 0.8][j];
          p.rotation.x = loose * [0.02, -0.05, 0.07][j];
          p.rotation.z = k * loose * [0, 0.035, 0.06][j];
        });
      });
    } else if (w.how === 'pin') lock.visible = !w.open;
    else {
      lock.position.y = w.how === 'cap' ? RISE - 0.6 : 0;
      if (w.how === 'cap') lock.visible = !w.open;
      else {
        (w.lock.userData.slab as THREE.Object3D).position.y = RISE - 0.6;
        (w.lock.userData.slab as THREE.Object3D).visible = (w.lock.userData.tooth as THREE.Object3D).visible = !w.open;
      }
    }
    // first a geyser, and then it settles
    const t = w.t,
      high = w.open ? smooth(0.15, 0.8, t) * (1 + 1.9 * smooth(4.2, 1.2, t)) : 0;
    w.jet.visible = high > 0.01;
    w.jet.material.uniforms.uK.value = high;
    w.pool.position.y = lerp(-0.5, 1.9, w.open ? smooth(0.1, 2.4, t) : 0);
    w.pool.visible = w.open;
    const grown = w.open ? LIT * smooth(0.6, 7, t) : 0;
    w.reach.value.z = grown * 1.25;
    GREEN.value[w.i].set(w.at.x, w.at.z, grown);
    for (const o of w.green) o.visible = grown > 0;
  }

  /* ---------- opening them ---------- */
  /** Something hit what keeps one shut. True if that is done with it. */
  strike(c: SandMark, dmg: number, game: GameManager, bomb: boolean) {
    const w = this.list.find(q => q.mark === c);
    if (!w || w.open || w.fell >= 0) return false;
    c.hit = 1;
    if (w.how === 'cap' && !bomb) {
      // chips fly off it, and that is all
      for (let i = 0; i < 3; i++) this.fx.shard(c.pos.x + rand(-3, 3), c.pos.y, c.pos.z + rand(-3, 3), rand(-12, 12), rand(6, 18), rand(-12, 12), rand(0.4, 0.9), rand(0.2, 0.5), 0.6, 0.48, 0.34);
      return false;
    }
    c.hp -= dmg;
    if (c.hp > 0) return false;
    c.alive = false;
    this.audio.splinter(c.pos.x, c.pos.z);
    for (let k = 0; k < 26; k++) this.fx.spark(c.pos.x, c.pos.y, c.pos.z, rand(-26, 26), rand(-10, 26), rand(-26, 26), rand(0.3, 0.8), rand(0.12, 0.3), ...((w.how === 'cap' ? [3.2, 1.6, 0.5] : [3.6, 0.7, 1.8]) as [number, number, number]), 8, 1);
    if (w.how === 'stone') w.fell = 0;
    else this.free(w, game);
    return true;
  }
  /** It is open, and the water comes. */
  private free(w: Well, game: GameManager) {
    const { x, y, z } = w.at,
      far = game.skiff.pos.distanceTo(w.at),
      n = w.how === 'cap' || w.how === 'stone' ? 60 : 16;
    w.open = true;
    w.k = 1;
    w.t = 0;
    if (w.mark) w.mark.alive = false;
    this.audio.vent(x, z);
    this.audio.splash();
    this.audio.chime(this.count * 2);
    game.rig.shake(clamp(0.9 - far / 160, 0.1, 0.6));
    this.fx.shock(x, y + 3, z, 46, 0.9, 1.6, 2.2, 2.4);
    for (let i = 0; i < n; i++) this.fx.shard(x + rand(-6, 6), y + 4, z + rand(-6, 6), rand(-26, 26), rand(12, 48), rand(-26, 26), rand(1, 2.2), rand(0.5, 1.8), 0.66, 0.52, 0.36);
    for (let i = 0; i < 70; i++) this.fx.puff(x + rand(-4, 4), y + 3, z + rand(-4, 4), rand(-11, 11), rand(12, 62), rand(-11, 11), rand(0.8, 2), rand(1.4, 3.8), 0.9, 0.97, 1);
    this.onOpen(w.i, w.at, this.count === WELLS);
  }

  /* ---------- every frame ---------- */
  update(dt: number, game: GameManager, eye: THREE.Vector3) {
    if (!this.on) return;
    const k = game.skiff,
      flying = game.phase === 'PLAYING' && !k.dead;
    for (const w of this.list) {
      const d = w.at.distanceTo(k.pos);
      if (d > 900) {
        if (w.mark) w.mark.alive = false;
        if (w.open && w.t < 9) {
          w.t += dt;
          this.pose(w);
        }
        continue;
      }
      const high = k.pos.y - w.at.y,
        flat = Math.hypot(k.pos.x - w.at.x, k.pos.z - w.at.z);
      if (w.mark) {
        w.mark.alive = flying && !w.open && w.fell < 0 && d < 330;
        w.mark.hit = Math.max(0, w.mark.hit - dt * 5);
      }
      if (!w.open && flying) this.work(w, dt, game, flat, high);
      if (w.fell >= 0 && !w.open) this.drop(w, dt, game);
      if (w.open) {
        w.t += dt;
        if (w.how === 'lean') FALLS.forEach((at, i) => w.t >= at && w.t - dt < at && this.crash(w, i, game));
        this.shower(w, dt, game, flying && flat < 5.6 && high < JET + 4, d);
      }
      this.pose(w);
    }
    const n = this.count;
    this.jets.forEach((j, i) => {
      const want = +(i < n);
      if (Math.abs(j.k - want) < 0.002) return;
      j.k = damp(j.k, want, 1.4, dt);
      this.play(j);
    });
    this.fly(dt, eye);
    this.wisp.update(dt, k, flying);
    this.shine(dt, eye, n);
  }
  /** The two that are opened by how one flies. */
  private work(w: Well, dt: number, game: GameManager, flat: number, high: number) {
    const k = game.skiff;
    if (w.how === 'drift') {
      if (flat > 27 || high > 19 || k.speed < 34) return;
      w.k = Math.min(1, w.k + dt * 0.62 * (k.speed / 60));
      for (let i = 0; i < 5; i++) {
        const t = rand(TAU),
          r = rand(2, 17);
        this.fx.puff(w.at.x + Math.cos(t) * r, w.at.y + 5 * (1 - w.k), w.at.z + Math.sin(t) * r, k.vel.x * 0.55 + rand(-9, 9), rand(6, 20), k.vel.z * 0.55 + rand(-9, 9), rand(0.7, 1.5), rand(1.6, 4), 0.93, 0.68, 0.39);
      }
      if (Math.random() < dt * 5) this.audio.whoosh(0.35);
      if (w.k >= 1) this.free(w, game);
      return;
    }
    if (w.how !== 'lean') return;
    // water finds its way out under the lid, and drifts up between the slabs
    if (flat < 300 && Math.random() < dt * 9) this.fx.puff(w.at.x + rand(-3, 3), w.at.y + 4, w.at.z + rand(-3, 3), rand(-1.5, 1.5), rand(5, 12), rand(-1.5, 1.5), rand(1, 1.9), rand(0.8, 2), 0.9, 0.97, 1);
    const side = this.g.between(k.pos),
      was = w.side;
    w.side = side;
    if (!side || !was || Math.sign(side) === Math.sign(was)) return;
    this.g.tent = null;
    this.free(w, game);
    // the water takes the ship along
    fill(k, 1);
    k.kick(0.9);
    game.rig.punch(5);
  }
  /** One of the slabs has come down on the sand. */
  private crash(w: Well, i: number, game: GameManager) {
    const o = w.lock.children[i],
      far = game.skiff.pos.distanceTo(w.at);
    this.audio.slam(w.at.x, w.at.z);
    if (i) this.audio.crumble();
    game.rig.shake(clamp(0.8 - far / 220, 0, 0.6));
    o.updateWorldMatrix(true, false);
    for (let j = 0; j < 34; j++) {
      _p.set(rand(-1, 1), rand(2, LONG), rand(-1.2, 1.2) * LEAN.deep).applyMatrix4(o.matrixWorld);
      this.fx.puff(_p.x, _p.y + 1, _p.z, rand(-12, 12), rand(3, 13), rand(-12, 12), rand(0.9, 2), rand(2, 5), 0.93, 0.7, 0.42);
    }
  }
  private drop(w: Well, dt: number, game: GameManager) {
    w.fell += dt;
    const tooth = w.lock.userData.tooth as THREE.Object3D,
      t = Math.max(0, w.fell - 0.35);
    tooth.position.y = HANG - 26 * t * t;
    tooth.position.x = w.fell < 0.35 ? Math.sin(w.fell * 70) * 0.3 : 0;
    if (tooth.position.y > RISE + 1) return;
    this.audio.slam(w.at.x, w.at.z);
    this.audio.crumble();
    this.free(w, game);
  }
  /** Spray where it comes down, and a push for whoever flies through it. */
  private shower(w: Well, dt: number, game: GameManager, inside: boolean, d: number) {
    const { x, y, z } = w.at,
      k = game.skiff;
    if (d < 260 && Math.random() < dt * 14) {
      const t = rand(TAU),
        r = rand(4, 7);
      this.fx.puff(x + Math.cos(t) * r, y + 2.4, z + Math.sin(t) * r, Math.cos(t) * 4, rand(2, 8), Math.sin(t) * 4, rand(0.6, 1.2), rand(0.9, 2), 0.93, 0.97, 1);
    }
    w.wet -= dt;
    if (!inside || w.wet > 0 || w.t < 0.6) return;
    w.wet = 2.5;
    fill(k, 1);
    k.kick(0.9);
    this.audio.splash();
    game.rig.punch(5);
    for (let i = 0; i < 36; i++) this.fx.puff(k.pos.x + rand(-3, 3), k.pos.y + rand(-3, 3), k.pos.z + rand(-3, 3), k.vel.x * 0.5 + rand(-14, 14), rand(-4, 16), k.vel.z * 0.5 + rand(-14, 14), rand(0.4, 0.9), rand(0.7, 1.9), 0.93, 0.98, 1);
  }
  /** Birds round and round over the ones that are shut, and lower and wider over open water. */
  private fly(dt: number, eye: THREE.Vector3) {
    this.flap.value += dt * 5.4;
    this.round += dt * 0.42;
    let n = 0;
    for (const w of this.list) {
      if (w.how === 'stone' || w.at.distanceToSquared(eye) > 1100 * 1100) continue;
      const calm = w.open ? smooth(0, 5, w.t) : 0;
      for (let j = 0; j < 5; j++) {
        const t = this.round * (1 - 0.3 * calm) + w.i * 1.9 + j * 1.13 + 0.2 * Math.sin(this.round * 0.7 + j),
          r = lerp(15 + j * 2.4, 25 + j * 3, calm);
        _p.set(w.at.x + Math.cos(t) * r, w.at.y + lerp(38 + j * 5.5, 21 + j * 2.2, calm) + 2 * Math.sin(this.round * 1.7 + j * 2), w.at.z + Math.sin(t) * r);
        this.birds.setMatrixAt(n++, _m.compose(_p, _o.setFromEuler(_e.set(0, Math.atan2(Math.sin(t), -Math.cos(t)), 0.34)), _s.setScalar(1.25)));
      }
    }
    this.birds.count = n;
    this.birds.instanceMatrix.needsUpdate = true;
  }
  /** Over the oasis, once all five run. */
  private shine(dt: number, eye: THREE.Vector3, n: number) {
    const c = this.g.at(LAKE.s),
      u = this.bow.material.uniforms.uK,
      want = n === WELLS ? 0.34 * smooth(900, 420, Math.hypot(eye.x - c.x, eye.z - c.z)) : 0;
    u.value = damp(u.value as number, want, 0.7, dt);
    this.bow.visible = u.value > 0.004;
    if (this.bow.visible) this.bow.position.copy(eye).addScaledVector(SUN, -520);
  }
}
const _p = V(),
  _s = V(),
  _m = new THREE.Matrix4(),
  _o = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');
