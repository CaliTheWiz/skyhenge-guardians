/* SKYHENGE GUARDIANS / sand.ts
   Sandhenge: a desert of long dunes, an old well, and a river that goes where the ship goes.
   It stands far to the south of everything else, like the lava tunnel, and `has` hands every question about solid ground over to
   it while you are there. The whole river is one small picture, painted from above: how near water each spot is, which way it runs
   there, and when it came. The ground is drawn from that picture, the rules read it, and nothing else has to be kept in step. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, fbm, lerp, rand, seeded, smooth } from './config';
import { REGAL, patinaMaterial } from './patina';
import { Scorpion } from './scorpion';
import { tiles } from './sight';
import { GL_NOISE, TIME } from './textures';
import { carving } from './titan';
import { GeoBatch, M, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { GameManager } from './main';
import type { PlayerSkiff } from './entities';
import type { VFXPool, WorldBuilder } from './world';
import type { Collider, SandMark } from './types';

/** Where the middle of the desert is, how far from it you can fly, and how high. */
export const DESERT = { z: 3000, R: 205, lid: 78 } as const;
const SOUTH = 2000; // everything past this belongs to it
/** The picture of the river: points along each side, and metres to a point. */
const N = 256,
  CELL = 2,
  HALF = (N * CELL) / 2;
/** How far from the middle of the river its picture reaches, and how wide the water is either way. */
const REACH = 24,
  WIDE = 5.4;
/** A point is water when this near, and damp when this near: 1 is the middle of the river. */
const WATER = 1 - WIDE / REACH,
  DAMP = 0.7;
const BEAT = 1.5; // seconds to one step of the clock the picture keeps
const NEVER = 255; // this spot will not turn green
export const DRAW = {
  low: 17, // fly lower than this over water and it follows you...
  high: 27, // ...until you have been higher than this...
  slack: 0.8, // ...for this many seconds
  ahead: 21, // metres its front stays in front of the ship at full speed
  bridge: 30, // this near a part drawn earlier, it closes the gap by itself if that shuts something in
  young: 70, // but only onto a part at least this many metres back along the river
  wide: 1500, // the most cells of 4 by 4 metres a ring can shut in
};
const WELL = { x: 0, z: 92, r: 9 } as const;
/** Where you come in, looking at the well. */
const DOOR = { x: 0, z: 172, y: 17 } as const;
/** Two standing stones and one across them, half buried: x, z, height, half the gap, turn. */
const ARCHES: readonly (readonly [x: number, z: number, tall: number, gap: number, turn: number])[] = [
  [-128, 40, 34, 10, 0.5],
  [120, -30, 38, 11, -0.6],
  [-70, -150, 42, 12, 0.2],
  [60, -178, 36, 10, -0.2],
  [-172, -70, 30, 9, 1.2],
  [150, 96, 30, 9, -1.1],
];
/** The ground near you: squares along each side, and half its width. */
const GRID = { n: 224, half: 326 } as const;
const TUFTS = 4200,
  PALMS = 44;

/** Height of the bare dunes, from the middle of the desert: a long gentle back and a steeper face. */
function dune(x: number, z: number) {
  const u = x * 0.0065 + z * 0.0118 + 0.9 * fbm(x * 0.006 + 2, z * 0.007 + 3),
    s = u - Math.floor(u),
    k = 1 - Math.sqrt((1 - (s < 0.68 ? s / 0.68 : (1 - s) / 0.32)) ** 2 + 0.014),
    r = Math.hypot(x, z),
    tall = 13 * (0.4 + 1.1 * fbm(x * 0.006 + 9, z * 0.007)) * lerp(0.35, 1, smooth(14, 60, Math.hypot(x - WELL.x, z - WELL.z)));
  return tall * Math.max(0, k) ** 2 + 1.2 * fbm(x * 0.05, z * 0.045) + 34 * smooth(DESERT.R + 15, 320, r) * (0.5 + fbm(x * 0.011, z * 0.011));
}
interface Way {
  x: number;
  z: number;
  /** Metres along the river. */
  s: number;
}

export class Sandhenge {
  on = false;
  readonly root = new THREE.Group();
  readonly well: SandMark;
  readonly lid = DESERT.lid;
  readonly middle = DESERT.z;
  readonly bounds = DESERT.R;
  readonly boss: Scorpion;
  /** The river is behind the ship now. */
  leading = false;
  /** Metres of river drawn since you came. */
  long = 0;
  /** What has been done so far: 0 the well is shut, 1 it is open, 2 the river has been led, 3 the scorpion is about. */
  step = 0;
  private readonly map = new Uint8Array(N * N * 4);
  private readonly tex: THREE.DataTexture;
  private readonly u = {
    uRiver: { value: null as THREE.Texture | null },
    uTime: TIME,
    uNow: { value: 0 },
    /** The hump over what swims under the sand: x, z, how high, how fiercely it glows. */
    uHump: { value: new THREE.Vector4() },
    /** Mud being churned: x, z, how much. */
    uChurn: { value: new THREE.Vector3() },
  };
  private readonly bed = new Float32Array((GRID.n + 1) ** 2);
  private now = 0;
  private dirty = false;
  private readonly head = new THREE.Vector2();
  private readonly way: Way[] = [];
  private bridge: Way | null = null;
  private highT = 0;
  private lookT = 0;
  private mudT = 0;
  private mud: { i: number; at: number }[] = [];
  private pool = 0;
  private readonly jet: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private jetUp = 0;
  private readonly cap: THREE.Mesh;
  private readonly posts: Collider[] = [];
  private away: THREE.Object3D[] = [];
  private readonly tufts: THREE.InstancedMesh;
  private readonly palms: THREE.InstancedMesh[];
  private readonly groves: { x: number; z: number }[] = [];
  private tuftN = 0;
  private palmN = 0;
  private palmAt = 0;
  private wispT = 0;
  private sprayT = 0;
  private readonly mark = new Uint8Array((N / 2) ** 2);

  constructor(
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    this.tex = new THREE.DataTexture(this.map, N, N, THREE.RGBAFormat);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.u.uRiver.value = this.tex;
    this.root.position.z = DESERT.z;
    this.root.visible = false;
    this.ground();
    this.stones();
    [this.jet, this.cap] = this.spout();
    this.tufts = this.grass();
    this.palms = this.trees();
    this.well = { kind: 'sand', role: 'lid', pos: new THREE.Vector3(WELL.x, this.height(WELL.x, WELL.z + DESERT.z) + 5.4, WELL.z + DESERT.z), r2: 62, alive: false, sh: 0, hp: 0, hit: 0 };
    this.boss = new Scorpion(this, fx, audio);
    world.scene.add(this.root);
  }

  /* ---------- solid ground ---------- */
  has(z: number) {
    return this.on && z > SOUTH;
  }
  /** Height of the sand, on the same triangles that are drawn. */
  height(x: number, z: number) {
    const u = clamp((x / GRID.half + 1) * 0.5 * GRID.n, 0, GRID.n - 0.001),
      v = clamp(((z - DESERT.z) / GRID.half + 1) * 0.5 * GRID.n, 0, GRID.n - 0.001),
      i = u | 0,
      j = v | 0,
      fu = u - i,
      fv = v - j,
      w = GRID.n + 1,
      o = j * w + i,
      b = this.bed;
    return fu + fv < 1 ? b[o] + (b[o + 1] - b[o]) * fu + (b[o + w] - b[o]) * fv : b[o + w + 1] + (b[o + w] - b[o + w + 1]) * (1 - fu) + (b[o + 1] - b[o + w + 1]) * (1 - fv);
  }

  /* ---------- what it is made of ---------- */
  private ground() {
    const { n, half } = GRID,
      g = new THREE.PlaneGeometry(half * 2, half * 2, n, n).rotateX(-Math.PI / 2),
      p = g.attributes.position,
      far = new THREE.RingGeometry(300, 1500, 90, 9).rotateX(-Math.PI / 2),
      q = far.attributes.position,
      m = this.sandMaterial();
    for (let i = 0; i < p.count; i++) p.setY(i, (this.bed[i] = dune(p.getX(i), p.getZ(i))));
    g.computeVertexNormals();
    for (const t of tiles(g, 7, half, 14)) {
      const o = new THREE.Mesh(t, m);
      o.receiveShadow = true;
      this.root.add(o);
    }
    // dunes past the edge, for the eye alone: lower where the near ones end, so that no seam shows
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i),
        z = q.getZ(i),
        r = Math.hypot(x, z);
      q.setY(i, r < 318 ? -6 : 14 + 60 * fbm(x * 0.004 + 5, z * 0.004) * smooth(300, 900, r) + 16 * Math.sin(r * 0.03 + x * 0.004));
    }
    far.computeVertexNormals();
    this.root.add(new THREE.Mesh(far, m));
  }
  private sandMaterial() {
    const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.9 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.u);
      const f = (v: number) => v.toFixed(3);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uRiver; uniform vec4 uHump;
          varying vec2 vXZ;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 toH = position.xz - uHump.xy;
          float hump = uHump.z * exp(-dot(toH, toH) / 150.);
          vec3 objectNormal = normalize(normal + vec3(toH.x, 0., toH.y) * hump / 75.);`,
        )
        .replace(
          '#include <begin_vertex>',
          `vXZ = position.xz;
          float wetV = texture2D(uRiver, position.xz / ${f(HALF * 2)} + .5).b;
          vec3 transformed = position + vec3(0., hump - 1.5 * smoothstep(${f(WATER - 0.1)}, ${f(WATER + 0.1)}, wetV), 0.);`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uRiver; uniform vec4 uHump; uniform vec3 uChurn; uniform float uTime, uNow;
          varying vec2 vXZ;
          ${GL_NOISE}
          float sWater, sWet;
          vec3 sWave;`,
        )
        .replace(
          '#include <color_fragment>',
          `vec4 rv = texture2D(uRiver, vXZ / ${f(HALF * 2)} + .5);
          float far = length(vViewPosition), close = exp(-far * .012);
          float big = vn(vXZ * .05) * .65 + vn(vXZ * .13 + 3.) * .35, mid = vn(vXZ * .31) * .6 + vn(vXZ * .83 + 5.) * .4, ripple = sin(vXZ.y * 1.5 + vXZ.x * .5 + vn(vXZ * .09) * 9.);
          vec3 sand = vec3(.78, .47, .205) * (.86 + .28 * big) * (1. + .10 * ripple * close + .10 * (mid - .5));
          float d = (1. - rv.b) * ${f(REACH)} + (mid - .5) * 2.6 * step(.02, rv.b);
          sWater = smoothstep(${f(WIDE + 0.5)}, ${f(WIDE - 0.5)}, d);
          sWet = smoothstep(10.5, 6.2, d);
          float churn = uChurn.z * exp(-dot(vXZ - uChurn.xy, vXZ - uChurn.xy) / 700.);
          sand = mix(sand, vec3(.20, .108, .052) * (.65 + .7 * mid), sWet * .92);
          // what grows: nothing at first, then a thin green edge that spreads out from the water
          float age = uNow - rv.a * ${f(255 * BEAT)}, green = smoothstep(1., 7., age) * smoothstep(8. + 11. * smoothstep(2., 12., age), 6., d + (mid - .5) * 6.) * step(.02, rv.b);
          sand = mix(sand, mix(vec3(.10, .23, .045), vec3(.30, .43, .09), mid), green * .94);
          // the water runs the way it was drawn: two copies of the same ripples slide along it, and one fades as the other starts again
          sWave = vec3(0., 1., 0.);
          vec3 water = vec3(0.);
          if (sWater > 0. || churn > .01) { // most of what you see is dry, and costs none of this
          vec2 run = rv.rg * 2. - 1.;
          float ph = fract(uTime * .55), ph2 = fract(uTime * .55 + .5), k = abs(ph * 2. - 1.);
          vec2 a1 = vXZ - run * ph * 9., a2 = vXZ - run * ph2 * 9. + 31.;
          float w1 = mix(fbm(a1 * .42), fbm(a2 * .42), k), w2 = mix(vn(a1 * 1.15 + 9.), vn(a2 * 1.15 + 9.), k);
          sWave = vec3((w1 - .5) * .55 + (w2 - .5) * .28, 1., (w2 - .5) * .4 - (w1 - .5) * .35);
          sWave += vec3(0., 0., sin(length(vXZ - uChurn.xy) * 1.1 - uTime * 7.) * .35) * churn;
          water = mix(vec3(.012, .115, .165), vec3(.045, .34, .36), smoothstep(1.5, ${f(WIDE)}, d));
          float foam = smoothstep(${f(WIDE - 1.7)}, ${f(WIDE - 0.2)}, d + (w1 - .5) * 2.4) * .75 + smoothstep(.60, .74, w1) * .5;
          water = mix(water, vec3(.82, .93, .92), clamp(foam, 0., .9));
          }
          diffuseColor.rgb = mix(sand, water, sWater);`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(1., .52, sWet), .13, sWater);')
        .replace(
          '#include <normal_fragment_maps>',
          `normal = normalize(mix(normal, (viewMatrix * vec4(normalize(sWave), 0.)).xyz, max(sWater, churn * .8)));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `vec2 toHump = vXZ - uHump.xy;
          float glow = uHump.w * exp(-dot(toHump, toHump) / 190.) * (1. - sWet);
          if (glow > .01) totalEmissiveRadiance += vec3(1.7, .3, 2.6) * glow * (1. - smoothstep(0., .045, abs(fbm(vXZ * .2) - .5)));`,
        );
    };
    return m;
  }
  private stones() {
    const b = carving(61);
    b.round = 0;
    for (const [x, z, tall, gap, turn] of ARCHES) {
      const y = dune(x, z) - 5,
        c = Math.cos(turn),
        s = Math.sin(turn),
        w = gap * 0.42;
      for (const k of [-1, 1]) {
        const px = x + c * k * gap,
          pz = z - s * k * gap;
        b.add(new THREE.BoxGeometry(w * 1.9, tall, w * 2, 1, 4, 1), M(px, y + tall / 2, pz, 0, turn), 0xcfae7c, { rough: 0.5, jitter: 0.12 });
        this.posts.push({ x: px, z: pz + DESERT.z, r: w * 1.15, low: y, top: y + tall + gap * 0.7, nm: 0, mono: false });
      }
      b.add(new THREE.BoxGeometry(gap * 3, gap * 0.66, w * 2.3, 5, 1, 1), M(x, y + tall + gap * 0.3, z, 0, turn, 0.015), 0xcfae7c, { rough: 0.5, jitter: 0.12 });
    }
    // the well's ring of stones
    const y = dune(WELL.x, WELL.z);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      b.add(box(4.4, 6.5 + (i % 3) * 0.8, 3), M(WELL.x + Math.cos(a) * WELL.r, y + 1, WELL.z + Math.sin(a) * WELL.r, 0, Math.PI / 2 - a), 0xd6b684, { rough: 0.3, jitter: 0.14 });
      if (i % 3 === 0) b.add(box(1.5, 1.5, 3.4), M(WELL.x + Math.cos(a) * WELL.r, y + 5, WELL.z + Math.sin(a) * WELL.r, 0, Math.PI / 2 - a), 0xffffff, { gold: 1 });
    }
    const m = new THREE.Mesh(carveGeometry(b.build(), 0.4), this.stone());
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
  }
  private stone() {
    return patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 0.9 }, REGAL, null, 'mesh');
  }
  private spout(): [THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>, THREE.Mesh] {
    const y = dune(WELL.x, WELL.z),
      b = carving(62);
    b.add(cyl(7.4, 8, 2.4, 10), null, 0xb99768, { rough: 0.25, jitter: 0.12 });
    b.add(new THREE.TorusGeometry(5.2, 0.42, 5, 20).rotateX(Math.PI / 2), M(0, 1.25), 0xffffff, { gold: 1 });
    b.add(cyl(1.2, 2, 1.6, 6), M(0, 1.6), 0xffffff, { gold: 1 });
    const cap = new THREE.Mesh(carveGeometry(b.build(), 0.3), this.stone());
    cap.position.set(WELL.x, y + 4.6, WELL.z);
    cap.castShadow = true;
    const jet = new THREE.Mesh(
      new THREE.CylinderGeometry(6.4, 3, 1, 30, 1, true).translate(0, 0.5, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uUp: { value: 0 } },
        vertexShader: 'varying vec2 vU; varying float vR; void main(){ vU=uv; vec4 p=modelViewMatrix*vec4(position,1.); vR=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }',
        fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime,uUp; ${GL_NOISE}
          void main(){ float n=fbm(vec2(vU.x*22.,vU.y*5.-uTime*3.4)), a=(.22+.6*vR)*(.25+1.1*n)*smoothstep(1.,.72,vU.y)*uUp; gl_FragColor=vec4(mix(vec3(.30,.62,.68),vec3(.95,1.02,1.),n),clamp(a,0.,.9)); }`,
      }),
    );
    jet.position.set(WELL.x, y, WELL.z);
    jet.scale.set(1, 34, 1);
    this.root.add(cap, jet);
    return [jet, cap];
  }
  /** Blades and palms are set down along the banks as the river is drawn, and grow by themselves from the moment written on each. */
  private growing(params: THREE.MeshStandardMaterialParameters, wait: string) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, ...params });
    m.onBeforeCompile = s => {
      s.uniforms.uNow = this.u.uNow;
      s.uniforms.uTime = TIME;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBorn; uniform float uNow, uTime;')
        .replace(
          '#include <begin_vertex>',
          `float t = max(0., uNow - aBorn), g = 1. - exp(-t * ${wait}) * cos(t * 5.);
          vec3 transformed = position * max(0., g);
          transformed.x += sin(uTime * 1.6 + instanceMatrix[3].x * .3) * position.y * position.y * .006;`,
        );
    };
    return m;
  }
  private planted(g: THREE.BufferGeometry, m: THREE.Material, n: number) {
    g.setAttribute('aBorn', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    const o = new THREE.InstancedMesh(g, m, n);
    o.count = 0;
    o.frustumCulled = false;
    this.root.add(o);
    return o;
  }
  private grass() {
    const b = new GeoBatch(seeded(6)),
      q = seeded(16),
      c = new THREE.Color();
    for (let j = 0; j < 6; j++) {
      const a = q() * TAU,
        h = 1.1 + q() * 1.7,
        e = 0.3 + q() * 0.9;
      c.setHSL(0.21 + q() * 0.08, 0.62, 0.2 + q() * 0.16);
      b.tri(new THREE.Vector3(-Math.sin(a) * 0.17, -0.2, Math.cos(a) * 0.17), new THREE.Vector3(Math.sin(a) * 0.17, -0.2, -Math.cos(a) * 0.17), new THREE.Vector3(Math.cos(a) * e, h, Math.sin(a) * e), c);
    }
    return this.planted(b.build(), this.growing({ emissive: 0x1c3206, emissiveIntensity: 0.5 }, '1.1'), TUFTS);
  }
  private trees() {
    const wood = new GeoBatch(seeded(3)),
      leaf = new GeoBatch(seeded(4)),
      q = seeded(9),
      c = new THREE.Color(),
      top = new THREE.Vector3(1.9, 12, 0.4);
    for (let i = 0; i < 6; i++) {
      const a = i / 6;
      wood.add(cyl(0.6 - a * 0.26, 0.68 - a * 0.26, 2.3, 7), M(1.9 * a * a + 0.12, a * 12 + 1, 0.4 * a * a, 0, 0, -0.32 * a), 0x7a5230, { jitter: 0.15 });
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + q() * 0.3,
        L = 5.4 + q() * 1.8,
        up = 1.4 + q() * 1.5,
        at = (u: number, side: number, wide: number) =>
          new THREE.Vector3(top.x + Math.cos(a) * L * u - Math.sin(a) * side * wide, top.y + up * Math.sin(u * 2.2) - 3.6 * u ** 3 - wide * 0.45 * Math.abs(side), top.z + Math.sin(a) * L * u + Math.cos(a) * side * wide);
      c.setHSL(0.25 + q() * 0.05, 0.6, 0.22 + q() * 0.1);
      for (let j = 0; j < 6; j++) {
        const u = j / 6,
          v = (j + 1) / 6,
          w0 = Math.sin(Math.PI * (0.1 + u * 0.9)),
          w1 = Math.sin(Math.PI * (0.1 + v * 0.9));
        for (const s of [-1, 1]) {
          leaf.tri(at(u, 0, w0), at(v, 0, w1), at(v, s, w1), c);
          leaf.tri(at(u, 0, w0), at(v, s, w1), at(u, s, w0), c);
        }
      }
    }
    return [wood, leaf].map((b, i) => {
      const m = this.planted(b.build(), this.growing(i ? { emissive: 0x18300a, emissiveIntensity: 0.6 } : {}, '1.9'), PALMS);
      m.castShadow = true;
      return m;
    });
  }

  /* ---------- the picture of the river ---------- */
  private cell(v: number) {
    return Math.floor((v + HALF) / CELL);
  }
  /** How near water a spot is: 1 in the middle of the river, 0 more than `REACH` away. In the world, not from the middle of the desert. */
  near(x: number, z: number) {
    const i = this.cell(x),
      j = this.cell(z - DESERT.z);
    return i < 0 || j < 0 || i >= N || j >= N ? 0 : this.map[(j * N + i) * 4 + 2] / 255;
  }
  wet(x: number, z: number) {
    return this.near(x, z) > WATER - 0.03;
  }
  /** Sets every point within `r` of a spot, given how far it is. */
  private brush(x: number, z: number, r: number, set: (o: number, d: number) => void) {
    const i0 = Math.max(0, this.cell(x - r)),
      i1 = Math.min(N - 1, this.cell(x + r)),
      j0 = Math.max(0, this.cell(z - r)),
      j1 = Math.min(N - 1, this.cell(z + r));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const d = Math.hypot((i + 0.5) * CELL - HALF - x, (j + 0.5) * CELL - HALF - z);
        if (d < r) set((j * N + i) * 4, d);
      }
    this.dirty = true;
  }
  private get beat() {
    return Math.min(250, Math.ceil(this.now / BEAT));
  }
  /** Water at a spot, running along (dx, dz). `wide` is how much wider than the river. All three from the middle of the desert. */
  private pour(x: number, z: number, dx: number, dz: number, wide = 0) {
    const m = this.map,
      t = this.beat;
    this.brush(x, z, REACH + wide, (o, d) => {
      const near = 255 * clamp(1 - (d - wide) / REACH, 0, 1);
      if (near > m[o + 2]) {
        m[o] = (dx * 0.5 + 0.5) * 255;
        m[o + 1] = (dz * 0.5 + 0.5) * 255;
        m[o + 2] = near;
      }
      if (d < REACH - 4 + wide && m[o + 3] === NEVER) m[o + 3] = t;
    });
  }
  /** Dries a round patch: the river is cut there. In the world. */
  dry(x: number, z: number, r: number) {
    const m = this.map;
    this.brush(x, z - DESERT.z, r + 6, (o, d) => {
      m[o + 2] = Math.min(m[o + 2], 255 * lerp(0.36, 1, smooth(r - 3, r + 6, d)));
      if (d < r) m[o + 3] = NEVER;
    });
    for (let i = this.way.length - 1; i >= 0; i--) if (Math.hypot(this.way[i].x - x, this.way[i].z + DESERT.z - z) < r) this.way.splice(i, 1);
    this.wither((px, pz) => Math.hypot(px - x, pz + DESERT.z - z) < r);
  }
  /** What grew in some places is gone. From the middle of the desert. */
  private wither(where: (x: number, z: number) => boolean) {
    for (const [m, n] of [[this.tufts, this.tufts.count], ...this.palms.map(p => [p, p.count] as const)] as (readonly [THREE.InstancedMesh, number])[]) {
      const a = m.geometry.attributes.aBorn as THREE.InstancedBufferAttribute,
        at = m.instanceMatrix.array;
      let any = false;
      for (let i = 0; i < n; i++) if (a.array[i] < 1e6 && where(at[i * 16 + 12], at[i * 16 + 14])) ((a.array[i] = 1e6), (any = true));
      if (any) a.needsUpdate = true;
    }
    for (const g of this.groves) if (where(g.x, g.z)) g.x = 1e6;
  }
  /** The ring a stuck scorpion was in dries up all at once. In the world. */
  drain(x: number, z: number) {
    // out from it in every direction to the far bank of the first water met
    let r = 14;
    for (let i = 0; i < 24; i++) {
      const c = Math.cos((i / 24) * TAU),
        s = Math.sin((i / 24) * TAU);
      let d = 4;
      while (d < 80 && !this.wet(x + c * d, z + s * d)) d += 2;
      while (d < 90 && this.wet(x + c * d, z + s * d)) d += 2;
      if (d < 80) r = Math.max(r, d);
    }
    this.mud.length = 0;
    this.dry(x, z, Math.min(r + 4, 70));
  }
  /** Lets go of the river. */
  drop() {
    this.leading = false;
    this.bridge = null;
  }
  private plant(x: number, z: number, dx: number, dz: number, many: number) {
    for (let k = 0; k < many; k++) {
      const s = Math.random() < 0.5 ? -1 : 1,
        out = WIDE + 0.8 + Math.random() ** 1.6 * 10,
        px = x - dz * s * out + rand(-1, 1),
        pz = z + dx * s * out + rand(-1, 1);
      if (this.near(px, pz + DESERT.z) > WATER - 0.02) continue;
      const i = this.tuftN++ % TUFTS;
      this.set(this.tufts, i, M(px, dune(px, pz), pz, 0, rand(TAU), 0, rand(0.65, 1.25)), this.now + rand(0.8, 2.4) + out * 0.22);
      this.tufts.count = Math.min(TUFTS, this.tuftN);
    }
    if (this.long < this.palmAt) return;
    this.palmAt = this.long + rand(13, 26);
    // on the outside of a bend, and never by the scorpion, so that no trunk stands between it and you
    const back = this.way[Math.max(0, this.way.length - 9)],
      b = this.boss,
      s = back && Math.abs((x - back.x) * dz - (z - back.z) * dx) > 1.5 ? Math.sign((x - back.x) * dz - (z - back.z) * dx) : Math.random() < 0.5 ? -1 : 1,
      out = rand(11, 18);
    if (b.catchable && Math.hypot(b.pos.x - x, b.pos.z - DESERT.z - z) < 24) return;
    this.palm(x + dz * s * out, z - dx * s * out);
  }
  private palm(x: number, z: number) {
    if (this.near(x, z + DESERT.z) > 0.72 || this.groves.some(g => Math.hypot(g.x - x, g.z - z) < 7)) return;
    const i = this.palmN++ % PALMS,
      at = M(x, dune(x, z) - 0.5, z, 0, rand(TAU), 0, rand(0.8, 1.3));
    this.groves[i] = { x, z };
    for (const m of this.palms) {
      this.set(m, i, at, this.now + rand(2.5, 4.5));
      m.count = Math.min(PALMS, this.palmN);
    }
  }
  private set(m: THREE.InstancedMesh, i: number, at: THREE.Matrix4, born: number) {
    m.setMatrixAt(i, at);
    const a = m.geometry.attributes.aBorn as THREE.InstancedBufferAttribute;
    a.array[i] = born;
    m.instanceMatrix.addUpdateRange(i * 16, 16);
    a.addUpdateRange(i, 1);
    m.instanceMatrix.needsUpdate = a.needsUpdate = true;
  }

  /* ---------- the ring ---------- */
  /** The dry cells shut in with a spot, or nothing if it can get out. `gap` is a stretch still to be drawn that counts as water. */
  private shutIn(x: number, z: number, gap: { ax: number; az: number; bx: number; bz: number } | null) {
    const n = N / 2,
      side = CELL * 2,
      m = this.map,
      seen = this.mark,
      wall = (i: number, j: number) => {
        const o = (j * 2 * N + i * 2) * 4,
          lim = (WATER - 0.05) * 255;
        if (m[o + 2] > lim || m[o + 6] > lim || m[o + N * 4 + 2] > lim || m[o + N * 4 + 6] > lim) return true;
        if (!gap) return false;
        const px = (i + 0.5) * side - HALF - gap.ax,
          pz = (j + 0.5) * side - HALF - gap.az,
          dx = gap.bx - gap.ax,
          dz = gap.bz - gap.az,
          t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz || 1), 0, 1);
        return Math.hypot(px - dx * t, pz - dz * t) < side * 0.9;
      };
    seen.fill(0);
    const i0 = Math.floor((x + HALF) / side),
      j0 = Math.floor((z - DESERT.z + HALF) / side);
    if (i0 < 1 || j0 < 1 || i0 >= n - 1 || j0 >= n - 1) return null;
    // it may be half over the water as the ring shuts: start from the nearest dry cell beside it
    let from = -1;
    for (let r = 0; r < 4 && from < 0; r++)
      for (let j = j0 - r; j <= j0 + r && from < 0; j++) for (let i = i0 - r; i <= i0 + r && from < 0; i++) if (i > 0 && j > 0 && i < n - 1 && j < n - 1 && !wall(i, j)) from = j * n + i;
    if (from < 0) return null;
    const list = [from];
    seen[from] = 1;
    for (let q = 0; q < list.length; q++) {
      if (list.length > DRAW.wide) return null;
      const i = list[q] % n,
        j = (list[q] / n) | 0;
      for (const [a, b] of [
        [i + 1, j],
        [i - 1, j],
        [i, j + 1],
        [i, j - 1],
      ]) {
        if (a < 1 || b < 1 || a >= n - 1 || b >= n - 1) return null;
        const o = b * n + a;
        if (seen[o] || wall(a, b)) continue;
        seen[o] = 1;
        list.push(o);
      }
    }
    return list.length > 6 ? list : null;
  }
  /** Looks whether the scorpion has been shut in, and closes a small gap that would do it. */
  private lookRing() {
    const b = this.boss;
    if (!b.catchable) return;
    const all = this.shutIn(b.pos.x, b.pos.z, null);
    if (all) return this.close(all);
    if (this.bridge) return;
    const h = this.head,
      s = this.long;
    let best: Way | null = null,
      far = DRAW.bridge;
    for (const w of this.way) {
      if (s - w.s < DRAW.young) break;
      const d = Math.hypot(w.x - h.x, w.z - h.y);
      if (d < far) [best, far] = [w, d];
    }
    if (best && this.shutIn(b.pos.x, b.pos.z, { ax: h.x, az: h.y, bx: best.x, bz: best.z })) this.bridge = best;
  }
  /** The ring is shut: water soaks in from the river to the middle, and all of it turns to mud. */
  private close(cells: number[]) {
    const n = N / 2,
      b = this.boss.pos,
      at = cells.map(c => {
        const x = ((c % n) + 0.5) * CELL * 2 - HALF,
          z = (((c / n) | 0) + 0.5) * CELL * 2 - HALF;
        return { i: c, d: Math.hypot(x - b.x, z + DESERT.z - b.z) };
      }),
      most = Math.max(...at.map(q => q.d));
    this.mud = at.map(q => ({ i: q.i, at: (1 - q.d / most) * 0.7 })).sort((p, q) => p.at - q.at);
    this.mudT = 0;
    this.pool = 0;
    // nothing is left standing in the mud
    const set = new Set(cells);
    this.wither((x, z) => set.has(Math.floor((z + HALF) / CELL / 2) * n + Math.floor((x + HALF) / CELL / 2)));
    this.boss.stick(cells.reduce((s, c) => s + (((c % n) + 0.5) * CELL * 2 - HALF), 0) / cells.length, cells.reduce((s, c) => s + ((((c / n) | 0) + 0.5) * CELL * 2 - HALF), 0) / cells.length + DESERT.z);
  }
  private soak(dt: number) {
    if (!this.mud.length) return;
    this.mudT += dt;
    const n = N / 2;
    while (this.mud.length && this.mud[0].at < this.mudT) {
      const { i } = this.mud.shift()!,
        o = (((i / n) | 0) * 2 * N + (i % n) * 2) * 4;
      for (const k of [0, 4, N * 4, N * 4 + 4]) if (this.map[o + k + 2] < DAMP * 255) this.map[o + k + 2] = DAMP * 255;
      this.dirty = true;
    }
  }
  /** It is beaten: a lake fills the place it stood. */
  flood() {
    this.pool = 0.01;
  }

  /* ---------- coming and going ---------- */
  begin(k: PlayerSkiff) {
    if (!this.on) this.world.colliders.push(...this.posts);
    this.on = this.root.visible = true;
    for (let i = 0; i < this.map.length; i += 4) {
      this.map[i] = this.map[i + 1] = 127;
      this.map[i + 2] = 0;
      this.map[i + 3] = NEVER;
    }
    this.dirty = true;
    this.now = this.long = this.step = this.jetUp = this.highT = this.lookT = this.pool = 0;
    this.leading = false;
    this.way.length = this.mud.length = this.groves.length = 0;
    this.bridge = null;
    this.tuftN = this.palmN = this.palmAt = 0;
    for (const m of [this.tufts, ...this.palms]) m.count = 0;
    this.well.alive = this.cap.visible = true;
    this.well.hp = 6;
    this.u.uHump.value.set(0, 0, 0, 0);
    this.u.uChurn.value.set(0, 0, 0);
    this.boss.reset();
    k.reset(DOOR.x, DOOR.z + DESERT.z, 0);
    k.pos.y = k.mark.y = this.height(DOOR.x, DOOR.z + DESERT.z) + DOOR.y;
    // nothing of the rest of the world can be seen from here
    if (!this.away.length) this.away = this.world.outside.filter(o => o.visible && o !== this.world.dome);
    for (const o of this.away) o.visible = false;
    this.world.desert(true);
  }
  end() {
    if (!this.on) return;
    this.on = this.root.visible = false;
    this.world.colliders.splice(0, Infinity, ...this.world.colliders.filter(c => !this.posts.includes(c)));
    this.well.alive = false;
    this.boss.end();
    for (const o of this.away) o.visible = true;
    this.away.length = 0;
    this.world.desert(false);
  }
  /** The line at the top of the screen: always the next thing to do. */
  sign() {
    const b = this.boss;
    if (this.step === 0) return 'Shoot the old well open';
    if (b.state === 'gone') return 'The water is back. Fly on, or restart from the pause screen';
    if (b.state === 'stuck') return 'It is stuck. Shoot the crystal on its back';
    if (b.state === 'dying') return '';
    if (!this.leading) return this.step < 2 ? 'Fly through the water, then stay low' : 'Fly low over the water to pick it up';
    if (this.step < 3) return 'Stay low and the river goes where you go';
    return 'Draw a ring of water around the scorpion';
  }
  /** Whether a target is worth aiming at now. */
  open(c: SandMark) {
    return c.role === 'lid' || this.boss.state === 'stuck';
  }
  /** Something is hit. Returns true when that breaks it. */
  strike(c: SandMark, dmg: number) {
    if (c.role === 'scorpion') return this.boss.strike(dmg);
    c.hp -= dmg;
    c.hit = 1;
    this.audio.thud(0.4);
    if (c.hp > 0) return false;
    c.alive = this.cap.visible = false;
    this.step = 1;
    const { x, y, z } = c.pos;
    for (let i = 0; i < 34; i++) {
      const a = rand(TAU),
        r = rand(1, 7);
      this.fx.shard(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * rand(4, 22), rand(8, 34), Math.sin(a) * rand(4, 22), rand(1, 2), rand(0.4, 1.3), 0.7, 0.55, 0.36);
    }
    this.fx.shock(x, y + 2, z, 26, 0.6, 0.9, 1.6, 1.7);
    this.audio.crumble();
    this.audio.splash();
    for (let a = 0; a < 5; a++) this.pour(WELL.x + Math.cos((a / 5) * TAU) * 4, WELL.z + Math.sin((a / 5) * TAU) * 4, Math.cos((a / 5) * TAU), Math.sin((a / 5) * TAU), 7);
    for (let i = 0; i < 90; i++) {
      const a = rand(TAU);
      this.plant(WELL.x + Math.cos(a) * 9, WELL.z + Math.sin(a) * 9, -Math.sin(a), Math.cos(a), 1);
    }
    this.way.push({ x: WELL.x, z: WELL.z, s: 0 });
    return true;
  }

  /* ---------- once a frame ---------- */
  update(dt: number, game: GameManager) {
    if (!this.on) return;
    const s = game.skiff;
    this.now += dt;
    this.u.uNow.value = this.now;
    this.well.hit = damp(this.well.hit, 0, 6, dt);
    this.cap.position.y = this.well.pos.y - 0.8 + Math.sin(this.now * 40) * this.well.hit * 0.12;
    this.jetUp = damp(this.jetUp, this.step ? 1 : 0, 2.2, dt);
    this.jet.visible = this.jetUp > 0.02;
    this.jet.scale.y = 34 * this.jetUp;
    this.jet.material.uniforms.uUp.value = this.jetUp;
    if (this.step) this.spring(dt);
    if (!s.dead) {
      this.follow(dt, s);
      this.run(dt, s);
    }
    this.soak(dt);
    this.fill(dt);
    this.boss.update(dt, game);
    this.u.uHump.value.copy(this.boss.hump);
    this.u.uChurn.value.set(this.boss.pos.x, this.boss.pos.z - DESERT.z, this.boss.churn);
    if (this.step === 2 && this.long > 130) {
      this.step = 3;
      this.boss.wake(s.pos, s.yaw);
    }
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 0.1;
      this.lookRing();
      if (this.leading || this.pool) this.wither((x, z) => this.near(x, z + DESERT.z) > WATER); // the river has come over it
    }
    // wisps of sand blowing off the crests
    this.wispT += dt * 16;
    while (this.wispT > 1) {
      this.wispT--;
      const x = s.pos.x + rand(-70, 70),
        z = s.pos.z + rand(-70, 70),
        y = this.height(x, z);
      if (y > this.height(x + 7, z + 3) + 0.6 && !this.wet(x, z)) this.fx.puff(x, y + 0.4, z, rand(9, 15), rand(0.4, 1.6), rand(3, 6), rand(0.8, 1.5), rand(0.5, 1.1), 0.9, 0.64, 0.38);
    }
    if (this.dirty) {
      this.dirty = false;
      this.tex.needsUpdate = true;
    }
  }
  /** Drops falling back from the top of the jet. */
  private spring(dt: number) {
    this.sprayT += dt * 45;
    const y = this.jet.position.y;
    while (this.sprayT > 1) {
      this.sprayT--;
      const a = rand(TAU);
      this.fx.spark(WELL.x + Math.cos(a) * 3, y + 30 * this.jetUp, WELL.z + DESERT.z + Math.sin(a) * 3, Math.cos(a) * rand(3, 9), rand(4, 12), Math.sin(a) * rand(3, 9), rand(0.9, 1.9), rand(0.07, 0.17), 0.75, 0.95, 1, 18, 0.4);
    }
  }
  /** Whether the water comes with the ship, and where it still has to go. */
  private follow(dt: number, s: PlayerSkiff) {
    const p = s.pos,
      x = p.x,
      z = p.z - DESERT.z,
      up = p.y - this.height(p.x, p.z);
    if (!this.step) return;
    if (!this.leading) {
      const inJet = Math.hypot(x - WELL.x, z - WELL.z) < 11 && up < 36;
      if (!inJet && (up > DRAW.low || !this.wet(p.x, p.z))) return;
      this.leading = true;
      this.highT = 0;
      this.bridge = null;
        this.head.set(inJet ? WELL.x : x, inJet ? WELL.z : z);
      this.audio.splash();
      s.wet = 1;
      for (let i = 0; i < 26; i++) {
        const a = rand(TAU);
        this.fx.spark(p.x + Math.cos(a) * 2, p.y - 1, p.z + Math.sin(a) * 2, s.vel.x * 0.7 + Math.cos(a) * 9, rand(3, 13), s.vel.z * 0.7 + Math.sin(a) * 9, rand(0.5, 1), rand(0.05, 0.12), 0.75, 0.95, 1.05, 22, 0.6);
      }
      return;
    }
    this.highT = up > DRAW.high ? this.highT + dt : 0;
    if (this.highT > DRAW.slack) {
      this.leading = false;
        this.audio.vapour(false);
      return;
    }
  }
  /** The front of the river goes where the ship goes. */
  private run(dt: number, s: PlayerSkiff) {
    const h = this.head,
      b = this.bridge;
    if (b) {
      // shooting across the last gap
      const d = Math.hypot(b.x - h.x, b.z - h.y);
      this.flow(b.x, b.z, Math.min(d, 95 * dt));
      if (d < 2) {
        this.bridge = null;
            h.set(s.pos.x, s.pos.z - DESERT.z);
        this.leading = this.leading && this.wet(s.pos.x, s.pos.z);
      }
      return;
    }
    if (!this.leading) return;
    // it races a little in front of the nose, where you can see it turn as you turn
    const fast = Math.hypot(s.vel.x, s.vel.z),
      out = Math.min(DRAW.ahead, fast * 0.38) / (fast || 1),
      tx = s.pos.x + s.vel.x * out,
      tz = s.pos.z - DESERT.z + s.vel.z * out,
      gap = Math.hypot(tx - h.x, tz - h.y);
    if (gap > 1.4) this.flow(tx, tz, Math.min(gap, 170 * dt));
    if (this.step === 1 && this.long > 30) this.step = 2;
    // a white, tumbling front
    const y = this.height(h.x, h.y + DESERT.z),
      wild = clamp(s.speed / 50, 0, 1.3);
    for (let n = wild * dt * 110 + Math.random(); n > 1; n--) {
      const a = rand(TAU),
        r = rand(0, 4.5),
        x = h.x + Math.cos(a) * r,
        z = h.y + DESERT.z + Math.sin(a) * r;
      this.fx.puff(x, y + rand(0.2, 1.4), z, s.vel.x * 0.4 + rand(-3, 3), rand(1, 5), s.vel.z * 0.4 + rand(-3, 3), rand(0.25, 0.55), rand(0.3, 0.8), 0.9, 0.97, 0.98);
      for (let i = 0; i < 2; i++) this.fx.spark(x, y + 1, z, s.vel.x * rand(0.4, 0.8) + rand(-7, 7), rand(5, 13), s.vel.z * rand(0.4, 0.8) + rand(-7, 7), rand(0.4, 0.9), rand(0.05, 0.13), 0.8, 0.98, 1.05, 22, 0.5);
    }
  }
  /** Moves the front `go` metres toward a spot, pouring as it goes. */
  private flow(x: number, z: number, go: number) {
    const h = this.head,
      d = Math.hypot(x - h.x, z - h.y);
    if (d < 1e-3) return;
    const dx = (x - h.x) / d,
      dz = (z - h.y) / d;
    for (let left = go; left > 0; left -= 1.6) {
      const k = Math.min(1.6, left);
      h.x += dx * k;
      h.y += dz * k;
      this.long += k;
      this.pour(h.x, h.y, dx, dz, 0.5 * Math.sin(this.long * 0.13));
      if (Math.random() < k * 0.8) this.plant(h.x, h.y, dx, dz, 5);
      const last = this.way[this.way.length - 1];
      if (!last || this.long - last.s > 3) this.way.push({ x: h.x, z: h.y, s: this.long });
    }
  }
  /** The nearest part of the river to a spot that was drawn in the last `back` metres, not counting the very front. */
  lately(x: number, z: number, back: number) {
    let best: Way | null = null,
      far = 1e9;
    for (let i = this.way.length - 1; i >= 0; i--) {
      const w = this.way[i];
      if (this.long - w.s > back) break;
      const d = Math.hypot(w.x - x, w.z + DESERT.z - z);
      if (d < far && this.long - w.s > 26) [best, far] = [w, d];
    }
    return best;
  }
  private fill(dt: number) {
    if (!this.pool || this.pool > 34) return;
    const b = this.boss.pos,
      was = this.pool;
    this.pool = Math.min(34.1, this.pool + dt * 13);
    this.pour(b.x, b.z - DESERT.z, 0, 0.3, this.pool);
    if (Math.floor(was / 4) === Math.floor(this.pool / 4)) return;
    for (let i = 0; i < 40; i++) {
      const a = rand(TAU),
        r = this.pool + rand(0, 4);
      this.plant(b.x + Math.cos(a) * r, b.z - DESERT.z + Math.sin(a) * r, -Math.sin(a), Math.cos(a), 1);
    }
    if (this.pool > 28)
      for (let i = 0; i < 4; i++) {
        const a = rand(TAU);
        this.palm(b.x + Math.cos(a) * (this.pool + 15), b.z - DESERT.z + Math.sin(a) * (this.pool + 15));
      }
  }
  /** How loud the water is where the ship is, 0 to 1. */
  loud(p: THREE.Vector3) {
    return smooth(0.1, 0.95, this.near(p.x, p.z)) * smooth(40, 8, p.y - this.height(p.x, p.z));
  }
  /** Keeps a spot inside the desert, a little way in from its edge. */
  inside(v: THREE.Vector3, pad: number) {
    const r = Math.hypot(v.x, v.z - DESERT.z),
      most = DESERT.R - pad;
    if (r > most) {
      v.x *= most / r;
      v.z = DESERT.z + ((v.z - DESERT.z) * most) / r;
    }
    return v;
  }
}
