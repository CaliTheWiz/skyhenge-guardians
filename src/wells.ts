/* SKYHENGE GUARDIANS / wells.ts
   Five wells on the open way to the den, each with a crystal of the void rammed down its throat. Break the crystal and the water behind it comes out, high
   at first, then over the rim and down into the hollow round it, and what was dry sand is an oasis for good. The shape of the ground and of the pool is
   hollows.ts's, and the pools are pools.ts's, which the sand and the water are drawn by. Nothing green is drawn round a well that is still shut. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { GREEN } from './desert';
import { datePalm, palmMaterials } from './flora';
import { HOLLOWS, LAIN, WELL, bowl, brim } from './hollows';
import { blades, bloom, grassMaterial, growing, lakeMaterial } from './oasis';
import { LUSH, TARNS, layTarns } from './pools';
import { STIR } from './keepers';
import { fill } from './raiders';
import { boulder } from './stones';
import { TIME } from './textures';
import { carving, gem, gemMaterial } from './titan';
import { SWASH } from './water';
import { GeoBatch, M, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { Keepers, Kind, Post } from './keepers';
import type { GameManager } from './main';
import type { Making } from './making';
import type { Strata } from './strata';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const R = 8.2, // the mouth
  FOOT = 1.2, // how high the stone it stands on is over the water
  LIT = 98, // how far out it goes green
  JET = 17, // how high the water stands once it has settled
  HARD = 15; // what a crystal takes
/** In seconds after a crystal breaks: the water is over the rim, the pool fills, it goes green, and all of it is done. */
const OVER = [0.7, 2.1],
  POOL = [1, 8],
  GROW = [3, 11],
  ALL = 12;
const gold = { gold: 1, jitter: 0.1 };
/** The flowers of each. */
const HUES = [
  [0xffc93a, 0xfff3d6, 0xf59a2c],
  [0x6f8dff, 0xe9ecff, 0x4a5fe0],
  [0xff4f7a, 0xffd9e0, 0xe0325e],
  [0xc58bff, 0xf1e2ff, 0x8a5be0],
  [0xffffff, 0xffe9a8, 0xff8a5c],
] as const satisfies { readonly length: typeof HOLLOWS.length };
/** Who keeps each while its crystal stands, no two in a row the same. */
const KEPT = ['scorpion', 'scarab', 'cobra', 'scorpion', 'scarab'] as const satisfies { readonly length: typeof HOLLOWS.length } & readonly Kind[];
/** How near a ship is when they are sent there, and how far off when they are taken away, to be whole again the next time. */
const COME = 420,
  LEAVE = 560;

type Wet = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
interface Well {
  readonly i: number;
  /** The middle of its mouth, on the water. */
  readonly at: THREE.Vector3;
  /** Drawn from far off, from nearer, and what is only there once it is open. */
  readonly far: THREE.Group;
  readonly near: THREE.Group;
  readonly green: THREE.Object3D[];
  /** The crystal: two lots of spikes that go first, and the middle of it. */
  readonly spikes: THREE.Object3D[];
  readonly glass: THREE.ShaderMaterial;
  readonly jet: Wet;
  readonly skirt: Wet;
  readonly top: THREE.Object3D;
  readonly reach: { value: THREE.Vector3 };
  readonly mark: SandMark;
  /** What its guards go by, and whether they are there. */
  readonly post: Post;
  kept: boolean;
  open: boolean;
  /** Seconds since it opened, or below 0. */
  t: number;
  wet: number;
}

/** A column of water that opens out at the top and comes down round itself. */
const SPOUT: readonly (readonly [r: number, y: number])[] = [[1.5, 0], [1.1, 3], [0.95, 6], [1.05, 9], [1.5, 11.8], [2.5, 14.2], [4, 15.8], [5.6, 15.6], [7, 13.2], [8, 9.2], [8.6, 5], [8.9, 1]];
/** And how it goes over the rim and down. */
const SKIRT: readonly (readonly [r: number, y: number])[] = [[6.4, 5.3], [8.4, 5.5], [10.4, 5.4], [11.6, 4.7], [12.6, 3.3], [13.3, 1.6], [13.8, -0.4]];
const turned = (line: readonly (readonly [number, number])[], round: number) => new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), round);
/** `falls`: it comes down over an edge, and isn't thrown up. */
const water = (falls: boolean) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    defines: falls ? { FALLS: '' } : {},
    uniforms: { uTime: TIME, uSwash: SWASH, uK: { value: 0 } },
    vertexShader: `varying vec2 vU; varying float vFar; uniform float uK, uTime;
      void main(){
        vU = uv; vec3 p = position;
        #ifdef FALLS
          p.xz *= 1. + .03 * sin(uv.x * 44. + uTime * 2.) * smoothstep(.3, 1., uv.y);
        #else
          p.xz *= 1. + .06 * sin(uTime * 7. + position.y * .9 + uv.x * 12.);
          p.y *= uK * (1. + .05 * sin(uTime * 3.1) + .03 * sin(uTime * 7.7 + uv.x * 19.));
        #endif
        vec4 q = modelViewMatrix * vec4(p, 1.); vFar = -q.z; gl_Position = projectionMatrix * q;
      }`,
    fragmentShader: `varying vec2 vU; varying float vFar; uniform float uTime, uK; uniform sampler2D uSwash;
      void main(){
        #ifdef FALLS
          float n = texture2D(uSwash, vec2(vU.x * 6., vU.y * .5 - uTime * .55)).r * .55 + texture2D(uSwash, vec2(vU.x * 15. + .3, vU.y * 1.1 - uTime * .95)).r * .45,
            a = mix(.72, .42 + .58 * smoothstep(.28, .66, n), smoothstep(.35, .7, vU.y)) * smoothstep(0., .12, vU.y) * smoothstep(uK * 1.15, uK * 1.15 - .15, vU.y) * smoothstep(2., 9., vFar);
          vec3 c = mix(vec3(.16, .50, .54), vec3(1.03, 1.04, 1.02), smoothstep(.26, .74, n + .2 * smoothstep(.4, 1., vU.y)));
        #else
          float n = texture2D(uSwash, vec2(vU.x * 2., vU.y * .9 - uTime * .9)).r * .55 + texture2D(uSwash, vec2(vU.x * 5. + .3, vU.y * 2.1 - uTime * 1.5)).r * .45,
            core = smoothstep(.42, .2, vU.y), a = mix(.16 + smoothstep(.34, .70, n) * .66, .94, core) * smoothstep(1., .86, vU.y) * smoothstep(3., 12., vFar) * smoothstep(0., .08, uK);
          vec3 c = mix(vec3(.46, .72, .76), vec3(1.05, 1.05, 1.02), max(core, smoothstep(.26, .62, n)));
        #endif
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

export class Wells {
  readonly list: Well[] = [];
  readonly marks: SandMark[] = [];
  private on = false;
  /** What a crystal comes to: pieces of it that ride up on the water. */
  private readonly bits: THREE.InstancedMesh;
  private readonly fly = Array.from({ length: 22 }, () => ({ at: V(), v: V(), spin: V(), size: 0 }));
  private bitT = 9;
  private bitY = 0;
  /** Which one has just been opened, where, and whether it was the last. */
  onOpen: (i: number, at: THREE.Vector3, all: boolean) => void = () => {};

  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly guards: Keepers,
  ) {
    this.bits = new THREE.InstancedMesh(gem(2.3, 5, 1401, 0), gemMaterial(), this.fly.length);
    tint(this.bits.material as THREE.ShaderMaterial, 0);
    this.bits.frustumCulled = false;
    this.bits.visible = false;
    g.root.add(this.bits);
  }
  /** Builds them, with places to stop on the way. */
  *raise(): Making<void> {
    const { st } = this;
    yield* layTarns();
    const [bark, frond] = palmMaterials(),
      made = {
        palm: datePalm(seeded(9)),
        bark,
        frond,
        reeds: blades(1410, 22, 1.7, [2.2, 4.6], 0.08, [0.2, 0.5, 0.24], (b, p) => void b.add(cyl(0.13, 0.13, 0.9, 5), M(p.x, p.y - 0.2, p.z), 0x5a3517)),
        grass: blades(1412, 30, 1.9, [0.7, 1.9], 0.1, [0.21, 0.55, 0.25]),
        stone: st.plain(boulder(1414, 13, 3)),
        lake: lakeMaterial({ value: 0 }),
        jet: turned(SPOUT, 20),
        skirt: turned(SKIRT, 56),
        ...this.masonry(),
      };
    yield;
    for (let i = 0; i < HOLLOWS.length; i++) {
      yield* this.build(i, made);
      yield;
    }
    this.set(false, []);
  }
  /** The well itself, and the crystal in it as three lots of spikes: all five share them. */
  private masonry() {
    const q = seeded(1330),
      b = carving(1340);
    b.round = 0;
    // three broad steps that it stands on, out of the water
    for (const [n, r, y, h, w] of [[22, 13.2, -1.1, 2.6, 3], [18, 11.4, 0, 2.4, 3.2]] as const)
      for (let j = 0; j < n; j++) {
        const t = ((j + (n % 4) * 0.12) / n) * TAU;
        b.add(box((TAU * r) / n - 0.14, h, w), M(Math.cos(t) * r, y + q() * 0.18, Math.sin(t) * r, q() * 0.04, -t + Math.PI / 2, q() * 0.03), j % 3 ? 0xc6a676 : 0xb08e62, { rough: 0.3, jitter: 0.14 });
      }
    // the rim: two courses of blocks that have settled, a gold band, and four short posts with a dragonfly's eye on each
    for (const [n, r, y, h, w] of [[16, R + 2, 1.7, 2.6, 2.6], [14, R + 1.3, 3.4, 1.8, 2.4]] as const)
      for (let j = 0; j < n; j++) {
        const t = ((j + (n % 4) * 0.12) / n) * TAU;
        b.add(box((TAU * r) / n - 0.16, h, w), M(Math.cos(t) * r, y + q() * 0.2, Math.sin(t) * r, q() * 0.04, -t + Math.PI / 2, q() * 0.04), j % 3 ? 0xd2b27f : 0xb8966a, { rough: 0.3, jitter: 0.14 });
      }
    b.add(new THREE.TorusGeometry(R + 0.4, 0.36, 5, 40).rotateX(Math.PI / 2), M(0, FOOT + 3.2), 0xffffff, gold);
    for (let j = 0; j < 4; j++) {
      const t = ((j + 0.5) / 4) * TAU,
        x = Math.cos(t) * 14.4,
        z = Math.sin(t) * 14.4;
      b.add(box(2.4, 10, 2.4), M(x, 2.6, z, 0, -t, (q() - 0.5) * 0.12), 0xdcc294, { rough: 0.25 });
      b.add(box(3.1, 0.7, 3.1), M(x, 6.9, z, 0, -t), 0xffffff, gold);
      b.add(new THREE.OctahedronGeometry(1.35, 0), M(x, 8.9, z), 0xffffff, gold);
    }
    // the crystal has grown out of it to all sides
    const lots = [new GeoBatch(seeded(1362)), new GeoBatch(seeded(1363)), new GeoBatch(seeded(1364))],
      white = new THREE.Color(1, 1, 1),
      spike = (k: number, seed: number, r: number, tall: number, x: number, y: number, z: number, out: number, way: number) =>
        lots[k].add(gem(tall / r, 6, seed, 0).scale(r, r, r), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(Math.sin(way), 0, -Math.cos(way)), out), V(1, 1, 1)), white);
    spike(2, 1365, 6, 19, 0, 4.5, 0, 0.1, 0.8);
    spike(2, 1366, 3.6, 13.5, 3, 5, 2.4, 0.36, 0.7);
    spike(2, 1367, 3.2, 12, -3.4, 4.6, -1.4, 0.44, 3.5);
    for (let j = 0; j < 9; j++) {
      const way = (j / 9) * TAU + 0.35 * (q() - 0.5),
        k = j % 2,
        big = 1.5 + 1.1 * q();
      spike(k, 1370 + j, big, big * (3.6 + q()), Math.cos(way) * 7.2, FOOT + 2.8 + q(), Math.sin(way) * 7.2, 0.75 + 0.4 * q(), way);
    }
    for (let j = 0; j < 14; j++) {
      const way = q() * TAU,
        r = 10.5 + q() * 5;
      spike(j % 2, 1390 + j, 0.7 + 0.5 * q(), 2.6 + 2 * q(), Math.cos(way) * r, r > 12 ? 0.4 : 1.8, Math.sin(way) * r, 0.5 * q(), way);
    }
    return { rim: carveGeometry(b.build(), 0.3), lots: lots.map(l => l.build()) };
  }
  private *build(
    i: number,
    kit: { readonly [K in 'jet' | 'skirt' | 'reeds' | 'grass' | 'stone' | 'rim']: THREE.BufferGeometry } & { readonly palm: readonly THREE.BufferGeometry[]; readonly lots: readonly THREE.BufferGeometry[]; readonly bark: THREE.Material; readonly frond: THREE.Material; readonly lake: THREE.Material },
  ): Making<void> {
    const { st } = this,
      { x: X, y: Y, z: Z } = LAIN[i],
      at = V(X, Y, Z),
      q = seeded(1430 + i),
      far = new THREE.Group(),
      near = new THREE.Group(),
      green: THREE.Object3D[] = [],
      r = HOLLOWS[i].r,
      lie = (x: number, z: number) => bowl(i, x, z),
      solid = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = true;
        return m;
      };
    // the ground, in rings that are closer together where the pool is
    const rings = [0];
    for (let d = 0; d < r; ) rings.push((d = Math.min(r, d + (d < 76 ? 3 : 5))));
    rings.push(r + 9);
    const round = 96,
      pos: number[] = [],
      idx: number[] = [];
    for (const [n, d] of rings.entries()) {
      if (n % 9 === 8) yield;
      for (let j = 0; j < round; j++) {
        const a = (j / round) * TAU,
          x = X + Math.cos(a) * d,
          z = Z + Math.sin(a) * d;
        pos.push(x, d > r ? this.g.wild(x, z) - 2.5 : lie(x, z), z); // the last lies under what the rest is drawn with
        if (!n) continue;
        const o = n * round + j,
          p = n * round + ((j + 1) % round);
        if (n > 1) idx.push(o - round, p - round, o);
        idx.push(p - round, p, o);
      }
    }
    const land = new THREE.BufferGeometry();
    land.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    land.setIndex(idx);
    land.computeVertexNormals();
    const m = new THREE.Mesh(st.plain(land), st.rock);
    m.receiveShadow = true;
    far.add(m);
    yield;
    // the well and what is in it
    const top = new THREE.Group(),
      glass = gemMaterial();
    top.position.copy(at);
    top.rotation.y = q() * TAU;
    top.add(solid(kit.rim, st.stone));
    const spikes = kit.lots.map(geo => new THREE.Mesh(geo, glass)),
      jet: Wet = new THREE.Mesh(kit.jet, water(false)),
      skirt: Wet = new THREE.Mesh(kit.skirt, water(true)),
      pool = new THREE.Mesh(new THREE.CircleGeometry(R, 30).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x17616a, roughness: 0.08, envMapIntensity: 1.4 }));
    pool.position.y = WELL.rim - 0.5;
    jet.position.y = WELL.rim - 0.6;
    jet.renderOrder = skirt.renderOrder = 3;
    top.add(...spikes, jet, skirt, pool);
    green.push(pool);
    far.add(top);
    // the water, as a sheet over wherever there may be any
    const wide = Math.max(...HOLLOWS[i].lobes.map(([a, b, c]) => Math.hypot(a, b) + c)) + 8,
      step = 5,
      sheet: number[] = [];
    for (let u = -wide; u < wide; u += step)
      for (let v = -wide; v < wide; v += step)
        if (brim(i, X + u + step / 2, Z + v + step / 2) < step) for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) sheet.push(X + u + a * step, Y, Z + v + b * step);
    const flat = new THREE.BufferGeometry();
    flat.setAttribute('position', new THREE.Float32BufferAttribute(sheet, 3));
    flat.setAttribute('normal', new THREE.Float32BufferAttribute(sheet.map((_, j) => +(j % 3 === 1)), 3));
    const lake = new THREE.Mesh(flat, kit.lake);
    lake.receiveShadow = true;
    lake.renderOrder = 1;
    far.add(lake);
    green.push(lake);
    yield;
    // what stands and grows round it. `lo` and `hi`: metres from the water, once there is any
    const reach = { value: V(X, Z, 0) },
      grass = grassMaterial(reach),
      put = (n: number, lo: number, hi: number, size: readonly [number, number], sink: number, bunch: number, apart = 0) => {
        const out: THREE.Matrix4[] = [],
          done: [number, number][] = [];
        for (let j = 0; j < n * 60 && out.length < n; j++) {
          const x = X + lerp(-92, 92, q()),
            z = Z + lerp(-92, 92, q()),
            d = brim(i, x, z),
            k = lerp(size[0], size[1], q() ** 1.4);
          if (d < lo || d > lerp(lo, hi, q() ** 1.5) || Math.hypot(x - X, z - Z) < 18) continue;
          if (Math.sin(x * 0.09 + i) + Math.sin(z * 0.11 + x * 0.02 + i * 2) < bunch) continue; // in groups, and with the view open between them
          if (apart && done.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < apart * apart)) continue;
          done.push([x, z]);
          out.push(new THREE.Matrix4().compose(V(x, lie(x, z) - sink, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((q() - 0.5) * 0.22, q() * TAU, (q() - 0.5) * 0.22)), V(k, k, k)));
        }
        return out;
      },
      many = (to: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, set: THREE.Matrix4[], grows = true) => {
        const o = new THREE.InstancedMesh(geo, mat, set.length);
        set.forEach((e, j) => o.setMatrixAt(j, e));
        o.computeBoundingSphere();
        o.receiveShadow = true;
        to.add(o);
        if (grows) green.push(o);
        return o;
      };
    const palms = put([20, 26, 16, 24, 30][i], 3, 34, [0.9, 1.75], 0.5, -0.2, 5.5);
    many(far, kit.palm[0], growing(kit.bark.clone(), reach), palms).castShadow = true;
    const crowns = many(far, kit.palm[1], growing(kit.frond.clone(), reach, true), palms);
    crowns.castShadow = true;
    crowns.customDepthMaterial = growing(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), reach, true);
    yield;
    many(far, kit.stone, st.rock, put(13, -1.5, 30, [0.8, 3], 0.3, -0.9, 6), false).castShadow = true;
    many(near, kit.reeds, grass, put(54, -2.4, 1, [0.8, 1.4], 0.1, -0.3));
    many(near, kit.grass, grass, put(190, 0.8, 42, [0.8, 1.9], 0.1, -0.7));
    yield;
    many(near, blades(1450 + i, 24, 1.7, [0.6, 1.5], 0.08, [0.25, 0.48, 0.22], bloom(HUES[i], 0.34)), grass, put(120, 1.5, 36, [0.9, 1.9], 0.1, -0.2));
    this.g.root.add(far, near);
    const mark: SandMark = { kind: 'sand', role: 'well', pos: V(X, Y + 11, Z), vel: V(), r2: 90, alive: false, sh: 0, hp: HARD, hit: 0 };
    this.marks.push(mark);
    this.list.push({ i, at, far, near, green, spikes, glass, jet, skirt, top, reach, mark, post: { at: V(X, lie(X + 30, Z), Z), heart: mark.pos, wide: 21, under: lie }, kept: false, open: false, t: -1, wet: 0 });
  }

  /* ---------- coming and going ---------- */
  /** `open` is which of them have been opened before. */
  set(on: boolean, open: readonly number[]) {
    this.on = on;
    this.bits.visible = false;
    this.bitT = 9;
    for (const w of this.list) {
      w.open = on && open.includes(w.i);
      w.t = w.open ? 99 : -1;
      w.wet = 0;
      w.mark.alive = false;
      w.mark.hp = HARD;
      w.mark.hit = 0;
      w.far.visible = on;
      w.near.visible = false;
      this.pose(w);
    }
    this.rest();
  }
  /** Whatever keeps the crystals is asleep again, and whole. */
  rest() {
    for (const w of this.list) {
      if (w.kept) this.guards.send(KEPT[w.i], null);
      w.kept = false;
    }
  }
  /** Along the way to the den, a place from which the nearest to one is seen and nothing of it wakes. */
  short(p: THREE.Vector3) {
    const near = this.list.reduce((a, b) => (b.at.distanceToSquared(p) < a.at.distanceToSquared(p) ? b : a));
    return HOLLOWS[near.i].s - STIR - 70;
  }
  /** The one with something awake and after the ship, if there is one. */
  get beset() {
    return this.list.find(w => w.kept && !w.open && this.guards.bands[KEPT[w.i]].guards.some(o => o.up > 0 && o.dead < 0));
  }
  get count() {
    return this.list.reduce((n, w) => n + +w.open, 0);
  }
  /** Everything about one that goes by how long it has been open. */
  private pose(w: Well) {
    const { t, i } = w,
      hp = w.mark.hp / HARD,
      // it stands three times as high at first, falls back, and settles
      high = w.open ? smooth(0.1, 0.75, t) * (1 + 2.3 * smooth(5.4, 1.8, t)) : 0,
      grown = w.open ? LIT * smooth(GROW[0], GROW[1], t) : 0;
    w.spikes.forEach((o, k) => (o.visible = !w.open && hp > [0.66, 0.33, 0][k]));
    tint(w.glass, w.mark.hit);
    w.jet.visible = high > 0.01;
    w.jet.scale.set(1 + 0.35 * smooth(1, 2.6, high), JET / 15.8, 1 + 0.35 * smooth(1, 2.6, high));
    w.jet.material.uniforms.uK.value = high;
    const over = w.open ? smooth(OVER[0], OVER[1], t) : 0;
    w.skirt.visible = over > 0;
    w.skirt.material.uniforms.uK.value = over;
    TARNS.value[i].z = w.open ? clamp((t - POOL[0]) / (POOL[1] - POOL[0]), 0, 1) ** 0.8 : 0;
    TARNS.value[i].w = w.open ? smooth(GROW[0], GROW[0] + 0.8, t) * smooth(GROW[1], GROW[1] - 2.5, t) : 0;
    LUSH.value[i] = grown * 1.1;
    GREEN.value[i].set(w.at.x, w.at.z, grown);
    w.reach.value.z = grown * 1.5;
    for (const o of w.green) o.visible = w.open;
  }

  /* ---------- opening them ---------- */
  /** Something hit a crystal. True if that is done with it. */
  strike(c: SandMark, dmg: number, game: GameManager) {
    const w = this.list.find(q => q.mark === c);
    if (!w || w.open) return false;
    const was = w.mark.hp / HARD;
    c.hit = 1;
    c.hp -= dmg;
    const now = c.hp / HARD;
    for (const [k, at] of [0.66, 0.33].entries()) if (was > at && now <= at && now > 0) this.crack(w, k, game);
    if (c.hp > 0) return false;
    this.free(w, game);
    return true;
  }
  /** Some of the spikes go, and water finds its way out where they were. */
  private crack(w: Well, k: number, game: GameManager) {
    const { x, y, z } = w.at;
    this.audio.splinter(x, z);
    game.rig.shake(0.12);
    for (let i = 0; i < 16; i++) {
      const a = rand(TAU);
      this.fx.spark(x + Math.cos(a) * 9, y + 6, z + Math.sin(a) * 9, Math.cos(a) * rand(6, 26), rand(4, 24), Math.sin(a) * rand(6, 26), rand(0.4, 0.9), rand(0.14, 0.34), 3.4, 0.5, 1.7, 9, 1);
    }
    for (let i = 0; i < 26; i++) {
      const a = k * 1.7 + (i % 3) * 2.1 + rand(-0.12, 0.12);
      this.fx.puff(x + Math.cos(a) * 8, y + 5, z + Math.sin(a) * 8, Math.cos(a) * rand(8, 20), rand(12, 34), Math.sin(a) * rand(8, 20), rand(0.6, 1.3), rand(0.7, 1.8), 0.9, 0.97, 1);
    }
  }
  /** The crystal is gone, and the water comes. */
  private free(w: Well, game: GameManager) {
    const { x, y, z } = w.at,
      away = game.skiff.pos.distanceTo(w.at);
    w.open = true;
    w.t = 0;
    w.mark.alive = false;
    if (w.kept) this.guards.scatter(KEPT[w.i]);
    this.audio.splinter(x, z);
    this.audio.vent(x, z);
    this.audio.flood(x, z);
    game.rig.shake(clamp(1 - away / 200, 0.15, 0.7));
    this.fx.shock(x, y + 6, z, 60, 1.1, 2.4, 1.2, 2.6);
    for (let i = 0; i < 40; i++) this.fx.spark(x + rand(-4, 4), y + rand(5, 18), z + rand(-4, 4), rand(-34, 34), rand(-6, 38), rand(-34, 34), rand(0.4, 1.1), rand(0.16, 0.42), 3.6, 0.7, 1.9, 9, 1);
    for (let i = 0; i < 80; i++) this.fx.puff(x + rand(-5, 5), y + 6, z + rand(-5, 5), rand(-13, 13), rand(16, 78), rand(-13, 13), rand(0.9, 2.2), rand(1.6, 4.4), 0.9, 0.97, 1);
    this.bitT = 0;
    this.bitY = y;
    this.bits.visible = true;
    for (const [i, b] of this.fly.entries()) {
      const a = rand(TAU);
      b.at.set(x + Math.cos(a) * rand(0, 5), y + rand(5, 17), z + Math.sin(a) * rand(0, 5));
      b.v.set(Math.cos(a) * rand(5, 22), rand(24, 56), Math.sin(a) * rand(5, 22));
      b.spin.set(rand(-7, 7), rand(-7, 7), rand(-7, 7));
      b.size = i < 5 ? rand(1.5, 2.4) : rand(0.4, 1.2);
    }
    this.onOpen(w.i, w.at, this.count === this.list.length);
  }

  /* ---------- every frame ---------- */
  update(dt: number, game: GameManager, eye: THREE.Vector3) {
    if (!this.on) return;
    const k = game.skiff,
      flying = game.phase === 'PLAYING' && !k.dead;
    for (const w of this.list) {
      const d = w.at.distanceTo(eye),
        flat = Math.hypot(k.pos.x - w.at.x, k.pos.z - w.at.z),
        high = k.pos.y - w.at.y;
      w.near.visible = w.open && d < 430;
      w.mark.alive = flying && !w.open && d < 420;
      if (!w.open) this.keep(w, dt, game);
      const hit = w.mark.hit;
      w.mark.hit = Math.max(0, hit - dt * 5);
      if (w.open && w.t < 90) {
        const was = w.t;
        w.t += dt;
        [GROW[0], 3.9, 4.8, 5.7, 6.7, 7.8].forEach((at, i) => was < at && w.t >= at && this.audio.bloom(i));
        if (w.t > ALL) w.t = 99;
        this.rain(w, dt);
        this.pose(w);
      } else if (hit) this.pose(w);
      if (d > 500) continue;
      if (!w.open) this.seep(w, dt);
      else this.shower(w, dt, k, game, flying && flat < 6 && high > 2 && high < JET + 6, d);
      // nobody flies through the crystal
      const wide = 9.5 * smooth(25, 12, high);
      if (!w.open && flat < wide && flat > 0.1) {
        const nx = (k.pos.x - w.at.x) / flat,
          nz = (k.pos.z - w.at.z) / flat,
          into = k.vel.x * nx + k.vel.z * nz;
        k.pos.x = w.at.x + nx * wide;
        k.pos.z = w.at.z + nz * wide;
        if (into < 0) {
          k.vel.x -= nx * into;
          k.vel.z -= nz * into;
        }
      }
    }
    if (this.bitT < 4) this.tumble(dt);
  }
  private keep(w: Well, dt: number, game: GameManager) {
    const d = w.at.distanceTo(game.skiff.pos),
      kind = KEPT[w.i];
    if (w.kept ? d > LEAVE : d < COME) {
      w.kept = !w.kept;
      this.guards.send(kind, w.kept ? w.post : null);
    }
    if (w.kept) this.guards.tend(kind, dt, game, d < STIR, true);
  }
  /** While it is shut there is water behind it that wants out: it hisses past the crystal. */
  private seep(w: Well, dt: number) {
    if (Math.random() > dt * 11) return;
    const a = Math.floor(rand(5)) * 1.26 + rand(-0.1, 0.1) + w.i;
    this.fx.puff(w.at.x + Math.cos(a) * 8, w.at.y + 5.4, w.at.z + Math.sin(a) * 8, Math.cos(a) * rand(1, 6), rand(5, 14), Math.sin(a) * rand(1, 6), rand(0.6, 1.3), rand(0.5, 1.5), 0.92, 0.97, 1);
  }
  /** All that went up comes down again, over the whole hollow. */
  private rain(w: Well, dt: number) {
    const k = smooth(1, 2, w.t) * smooth(7, 5, w.t);
    for (let n = k * dt * 130; n > Math.random(); n--) {
      const a = rand(TAU),
        r = 34 * Math.sqrt(rand(1));
      this.fx.puff(w.at.x + Math.cos(a) * r, w.at.y + rand(14, 46), w.at.z + Math.sin(a) * r, Math.cos(a) * 4, rand(-26, -10), Math.sin(a) * 4, rand(0.6, 1.2), rand(0.5, 1.3), 0.93, 0.98, 1);
    }
  }
  private tumble(dt: number) {
    const t = (this.bitT += dt);
    this.fly.forEach((b, i) => {
      b.v.y -= 34 * dt;
      b.at.addScaledVector(b.v, dt);
      if (b.at.y < this.bitY + 0.2 && b.v.y < 0) {
        if (b.size) for (let n = 0; n < 5; n++) this.fx.puff(b.at.x, this.bitY + 0.6, b.at.z, rand(-5, 5), rand(4, 13), rand(-5, 5), rand(0.4, 0.8), rand(0.5, 1.2), 0.92, 0.97, 1);
        b.size = 0;
      }
      _o.setFromEuler(_e.set(b.spin.x * t, b.spin.y * t, b.spin.z * t));
      this.bits.setMatrixAt(i, _m.compose(b.at, _o, _s.setScalar(b.size)));
    });
    this.bits.instanceMatrix.needsUpdate = true;
    if (t >= 4) this.bits.visible = false;
  }
  /** Spray where it comes down, and a push for whoever flies through it. */
  private shower(w: Well, dt: number, k: GameManager['skiff'], game: GameManager, within: boolean, d: number) {
    const { x, y, z } = w.at;
    if (d < 300 && Math.random() < dt * 24) {
      const t = rand(TAU),
        r = Math.random() < 0.5 ? rand(6, 9) : rand(13, 15);
      this.fx.puff(x + Math.cos(t) * r, y + (r > 10 ? 0.6 : WELL.rim + 0.6), z + Math.sin(t) * r, Math.cos(t) * 4, rand(2, 8), Math.sin(t) * 4, rand(0.6, 1.2), rand(0.9, 2.2), 0.93, 0.97, 1);
    }
    w.wet = Math.max(0, w.wet - dt);
    if (!within || w.t < 1) return;
    if (!w.wet) {
      this.audio.splash();
      k.kick(0.8);
      game.rig.punch(4);
      for (let i = 0; i < 30; i++) this.fx.puff(k.pos.x + rand(-3, 3), k.pos.y + rand(-2, 3), k.pos.z + rand(-3, 3), k.vel.x * 0.6 + rand(-15, 15), rand(2, 18), k.vel.z * 0.6 + rand(-15, 15), rand(0.4, 0.9), rand(0.6, 1.7), 0.92, 0.98, 1);
    }
    w.wet = 1.2;
    fill(k, 1);
  }
}
/** The void's own colour, and white for a moment where it is hit. */
const tint = (m: THREE.ShaderMaterial, hit: number) => (m.uniforms.uTint.value as THREE.Color).setRGB(1.5 + hit * 1.6, 0.12 + hit * 1.2, 0.62 + hit * 1.4);
const _s = V(),
  _m = new THREE.Matrix4(),
  _o = new THREE.Quaternion(),
  _e = new THREE.Euler();
