/* SKYHENGE GUARDIANS / oasis.ts
   The hollow between where you arrive in the desert and the line. While the storm blows it is a dry lake with dead palms round it and an old shrine
   in the middle, four stone wings about a lump of the void. Once the desert is free the water comes back, and everything grows outward
   from there: one number, `reach`, says how far that has got, and the ground, the palms, the reeds and the lilies all go by it. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { GREEN, TIDE } from './desert';
import { PALM, datePalm, palmMaterials } from './flora';
import { HULL, LAKE } from './gorge';
import { stack } from './stones';
import { GUST, TIME } from './textures';
import { carving, gem, gemMaterial } from './titan';
import { SWASH } from './water';
import { GeoBatch, M, box, cyl } from './world';
import type { PlayerSkiff } from './entities';
import type { Gorge } from './gorge';
import type { Strata } from './strata';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far out from the shrine it is green in the end, how high the water stands before it comes back, and how long the whole of it takes. */
const WIDE = 262,
  DRY = LAKE.y - 11,
  LONG = 7.5;
/** The rock the water comes from: how far along, how far to the side, how thick and how high over the lake. */
const HEAD = { s: -448, a: 146, r: 27, up: 47 } as const;
const gold = { gold: 1, jitter: 0.1 };

/** What the lens is right on top of thins out, so that nobody is ever blind among the palms. */
const clear = (s: THREE.WebGLProgramParametersWithUniforms) => {
  s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    #ifdef STANDARD
      if (smoothstep(7., 17., length(vViewPosition)) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
    #endif`);
};
/** What a plant's material needs so that it comes up out of the ground when the green gets there. `from` is where in it that starts: a frond
    grows from the top of its palm, and the rest from the foot. */
export const growing = (m: THREE.Material, reach: { value: THREE.Vector3 }, crown = false) => {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    was.call(m, s, r);
    s.uniforms.uReach = reach;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uReach;').replace(
      '#include <project_vertex>',
      `#ifdef USE_INSTANCING
        vec3 root = ${crown ? `position.y > 4.6 ? vec3(${PALM.toArray().map(v => v.toFixed(2)).join(',')}) : vec3(0.)` : 'vec3(0.)'};
        float late = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .11), up = clamp((uReach.z - distance(instanceMatrix[3].xz, uReach.xy)) / 46. - late * .5, 0., 1.);
        transformed = root + (transformed - root) * (up < 1. ? 1. - pow(1. - up, 3.) * cos(up * 7.) : 1.); // a little too far, and back
      #endif
      #include <project_vertex>`,
    );
    clear(s);
  };
  m.customProgramCacheKey = () => `grow${+crown}${was.toString().length}`;
  return m;
};
/** One of a handful of plants as a shape: blades that bow over, and what stands on some of them. */
function blades(seed: number, n: number, wide: number, tall: readonly [number, number], thick: number, hue: readonly [number, number, number], top?: (b: GeoBatch, p: THREE.Vector3, q: () => number) => void) {
  const b = new GeoBatch(seeded(seed), 0),
    q = seeded(seed + 1),
    c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = q() * TAU,
      d = q() ** 0.7 * wide,
      h = lerp(tall[0], tall[1], q()),
      lean = V(Math.cos(a) * d * 0.5 + q() - 0.5, 0, Math.sin(a) * d * 0.5 + q() - 0.5).multiplyScalar(h * 0.16),
      foot = V(Math.cos(a) * d, -0.4, Math.sin(a) * d),
      side = V(Math.cos(a * 7), 0, Math.sin(a * 7)).multiplyScalar(thick),
      mid = foot.clone().addScaledVector(lean, 0.4).add(V(0, h * 0.6, 0)),
      end = foot.clone().add(lean).add(V(0, h, 0));
    c.setHSL(hue[0] + q() * 0.05, hue[1], hue[2] * (0.75 + q() * 0.6));
    b.tri(foot.clone().sub(side), foot.clone().add(side), mid.clone().add(side), c);
    b.tri(foot.clone().sub(side), mid.clone().add(side), mid.clone().sub(side), c);
    c.multiplyScalar(1.35);
    b.tri(mid.clone().sub(side), mid.clone().add(side), end, c);
    if (top && i % 3 === 0) top(b, end, q);
  }
  return b.build();
}

export class Oasis {
  /** Metres from the shrine that it has gone green, and how high the water has come, 0 to 1. */
  reach = 0;
  /** The storm is over, and it is here. */
  on = false;
  /** The middle of it, on the water. */
  readonly mid = V();
  /** Where the water comes down into the lake. */
  readonly foot = V();
  private readonly grown = { value: V(0, 0, 0) };
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly level = { value: DRY };
  private readonly fall: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly pour = { value: 0 };
  /** What the void has shut in between the wings. */
  readonly cage = new THREE.Group();
  private readonly birds: THREE.InstancedMesh;
  private readonly flown = { value: 0 };
  private fled = 0;
  private sprayT = 0;

  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly fx: VFXPool,
  ) {
    g.place(LAKE.s, 0, 0, this.mid).y = LAKE.y;
    this.grown.value.set(this.mid.x, this.mid.z, 0);
    this.water = this.lake();
    this.shrine();
    this.fall = this.spring();
    this.palms();
    this.shore();
    this.birds = this.flock();
    this.set(false);
  }
  /** Where the sand is there, with no water on it. */
  private sand(s: number, a: number) {
    const g = this.g,
      c = { ...g.at(s) },
      p = g.place(s, a, 0, _p);
    return c.y + g.sand(c, s, a, p.x, p.z);
  }
  private add(o: THREE.Object3D, s0: number = LAKE.s0, s1: number = LAKE.s1, reach = 1e4) {
    return this.st.add(o, s0, s1, reach);
  }

  /* ---------- the water ---------- */
  private lake() {
    const g = this.g,
      gap = 7,
      nx = 44,
      nz = Math.round((LAKE.s1 - LAKE.s0) / gap),
      pos: number[] = [],
      bed: number[] = [],
      idx: number[] = [];
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const s = LAKE.s0 + j * gap,
          a = (i / nx - 0.5) * 2 * 150,
          y = this.sand(s, a),
          p = g.place(s, a, 0, _p);
        pos.push(p.x, 0, p.z);
        bed.push(y);
        if (!i || !j) continue;
        const o = j * (nx + 1) + i,
          q = [o, o - 1, o - nx - 1, o - nx - 2];
        if (q.some(k => bed[k] < LAKE.y + 0.6)) idx.push(o, o - 1, o - nx - 1, o - 1, o - nx - 2, o - nx - 1);
      }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3));
    q.setAttribute('aBed', new THREE.Float32BufferAttribute(bed, 1));
    q.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, envMapIntensity: 1.5, transparent: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uSwash: SWASH, uTime: TIME, uLevel: this.level, uPour: { value: this.foot } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBed; uniform float uLevel; varying float vBed; varying vec3 vAt;').replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, uLevel, position.z); vBed = aBed; vAt = transformed;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uSwash; uniform float uTime; uniform vec3 uPour; varying float vBed; varying vec3 vAt; vec3 wave;')
        .replace(
          '#include <color_fragment>',
          `float deep = vAt.y - vBed, t = uTime;
          if (deep < 0.) discard;
          vec2 w = vAt.xz, out2 = w - uPour.xz; float near = length(out2);
          vec4 A = texture2D(uSwash, w / 23. + vec2(t * .012, t * .009)), B = texture2D(uSwash, w.yx / 8.3 + vec2(-t * .021, t * .017)), C = texture2D(uSwash, w / 71. - vec2(t * .004, 0.));
          float calm = smoothstep(.35, .7, C.r), far = exp(-length(vViewPosition) * .006);
          vec2 lean = ((A.ba - .5) * .34 + (B.ab - .5) * .26) * (.35 + .65 * calm) * (.25 + .75 * far);
          // rings that go out from where it comes down
          float ring = sin(near * 1.1 - t * 5.) * exp(-near * .035); lean += out2 / max(near, 1.) * ring * .13;
          wave = normalize(vec3(lean.x, 1., lean.y));
          float k = 1. - exp(-deep * .24);
          vec3 c = mix(vec3(.46, .66, .46), vec3(.05, .42, .42), smoothstep(0., .62, k)); c = mix(c, vec3(.008, .17, .24), smoothstep(.5, .95, k));
          c *= .8 + .4 * B.r;
          c += vec3(.25, .30, .20) * pow(A.g, 3.) * (1. - k) * .8; // light caught on the bed
          float lap = smoothstep(.55 + .25 * sin(t * .9 + C.r * 9.), 0., deep), foam = max(lap * smoothstep(.25, .6, A.r + B.g * .4), smoothstep(30., 3., near) * smoothstep(.28, .62, B.g + A.g * .5 + .3 * exp(-near * .12)));
          diffuseColor.rgb = mix(c, vec3(.93, .96, .95), foam);
          diffuseColor.a = max(smoothstep(0., .55, deep) * mix(.62, .97, k), foam);`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .8, foam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz) * (gl_FrontFacing ? 1. : -1.);');
    };
    const o = new THREE.Mesh(q, m);
    o.receiveShadow = true;
    o.renderOrder = 1;
    o.frustumCulled = false;
    this.add(this.group(o));
    return o;
  }
  /** In a group of its own, as what is added to the course is shown and hidden by where the ship is. */
  private group(...o: THREE.Object3D[]) {
    const q = new THREE.Group();
    q.add(...o);
    return q;
  }
  /** A tower of rock at the side of the lake, and the water that springs from the top of it. */
  private spring() {
    const g = this.g,
      at = g.place(HEAD.s, HEAD.a, 0, V()),
      foot = this.sand(HEAD.s, HEAD.a),
      top = LAKE.y + HEAD.up,
      b = new GeoBatch(seeded(1301)),
      white = [new THREE.Color(0xffffff), new THREE.Color(0xe9dccb), new THREE.Color(0xf6ead8)],
      side = g.place(HEAD.s, HEAD.a - 1, 0, V()).sub(at).setY(0).normalize(), // toward the lake
      along = V(-side.z, 0, side.x);
    b.crisp = 34;
    for (const [u, v, r, h] of [[-2, 0, HEAD.r, 0], [-26, 30, 21, -14], [-20, -31, 24, -8], [-48, 4, 26, 7], [6, 34, 11, -30], [8, -30, 12, -34]] as const) {
      const x = at.x + side.x * u + along.x * v,
        z = at.z + side.z * u + along.z * v;
      stack(b, x, z, foot - 22, top + h, [r * 1.35, r * 1.1, r, r * 0.92, r * 0.8], white, white[2], 40 + Math.round(u + v * 3));
      g.rock({ x, z, r: r * 0.98, top: top + h });
    }
    const rock = new THREE.Mesh(this.st.plain(b.build()), this.st.rock);
    rock.castShadow = rock.receiveShadow = true;
    this.add(rock, LAKE.s0, LAKE.s1);
    // a mouth of carved stone and gold that it comes out of, with a wing to either side
    const c = carving(1302),
      face = V().copy(at).addScaledVector(side, HEAD.r * 0.74),
      yaw = Math.atan2(side.x, side.z),
      put = M(face.x, top - 1, face.z, 0, yaw);
    c.round = 0;
    c.add(box(19, 3, 9), put.clone().multiply(M(0, -2.6, 1)), 0xd9bd8e, { rough: 0.2 });
    for (const k of [-1, 1]) {
      c.add(box(4, 9, 8), put.clone().multiply(M(k * 9.6, 1.6, 0)), 0xcfae7c, { rough: 0.25 });
      c.add(box(4.6, 1.2, 8.6), put.clone().multiply(M(k * 9.6, 6.4, 0)), 0xffffff, gold);
      for (const [turn, long] of [[0.5, 20], [1.02, 16]] as const) c.add(new THREE.OctahedronGeometry(1, 0), put.clone().multiply(M(k * (9 + long * 0.5 * Math.sin(turn)), 7 + long * 0.5 * Math.cos(turn), -1, 0, 0, -k * turn, 2.6, long * 0.56, 0.8)), 0xffffff, gold);
    }
    const cut = new THREE.Mesh(carveGeometry(c.build(), 0.3), this.st.stone);
    cut.castShadow = true;
    this.add(cut, LAKE.s0, LAKE.s1);
    // the water itself: out over the lip, and then down in a curve
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      n = 26,
      m = 8,
      lip = V().copy(face).addScaledVector(side, 5).setY(top - 1);
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        fell = HEAD.up * t ** 1.6 + (t ? 0 : 0),
        out = -7 + 21 * Math.min(1, t * 1.6) ** 0.7;
      for (let j = 0; j <= m; j++) {
        const f = (j / m) * 2 - 1,
          w = 7.6 + 2.6 * t;
        pos.push(lip.x + side.x * (out + (1 - f * f) * 1.2 * t) + along.x * f * w, lip.y + (t < 0.06 ? 0 : -fell) + 0.4, lip.z + side.z * (out + (1 - f * f) * 1.2 * t) + along.z * f * w);
        uv.push(j / m, fell);
        if (!i || !j) continue;
        const o = i * (m + 1) + j;
        idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
      }
    }
    lip.addScaledVector(side, 14);
    this.foot.set(lip.x, LAKE.y, lip.z);
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xffffff });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: TIME, uSwash: SWASH, uPour: this.pour });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; varying float vFar;').replace('#include <begin_vertex>', 'vec3 transformed = position; vF = uv; vFar = distance(cameraPosition, position);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vF; varying float vFar; uniform float uTime, uPour; uniform sampler2D uSwash;').replace(
        '#include <color_fragment>',
        `float fell = vF.y, quick = fell * .021 - uTime * .78; // it is stretched as it gathers pace
        vec4 A = texture2D(uSwash, vec2(vF.x * 1.1, quick * .55)), B = texture2D(uSwash, vec2(vF.x * 2.7 + .3, quick * 1.1));
        float n = A.r * .5 + B.r * .5, torn = smoothstep(4., 46., fell), side = smoothstep(0., .10 + torn * .1, vF.x + (B.r - .5) * (.1 + torn * .3)) * smoothstep(1., .90 - torn * .1, vF.x - (B.r - .5) * (.1 + torn * .3));
        diffuseColor.rgb = mix(vec3(.16, .46, .54), vec3(1.02, 1.02, 1.), smoothstep(.28, .60, n + torn * .12));
        diffuseColor.a = side * mix(.86, .25 + .75 * smoothstep(.36, .58, n), torn) * smoothstep(uPour * 60., uPour * 60. - 8., fell) * (.35 + .65 * smoothstep(4., 16., vFar));`,
      );
    };
    const o = new THREE.Mesh(q, mat);
    o.renderOrder = 2;
    o.frustumCulled = false;
    this.add(this.group(o));
    return o;
  }

  /* ---------- the shrine ---------- */
  /** A round floor on steps, and round it four stone wings as a dragonfly holds them. */
  private shrine() {
    const g = this.g,
      { x, z } = this.mid,
      yaw = g.at(LAKE.s).yaw,
      bed = this.sand(LAKE.s, 0),
      up = LAKE.y + 1.6,
      b = carving(1303),
      at = M(x, 0, z, 0, yaw);
    b.round = 0;
    for (let i = 0; i < 5; i++) b.add(cyl(13 + i * 2.2, 13.6 + i * 2.2, (up - bed) / 5 + 2.4, 28), at.clone().multiply(M(0, up - (i * (up - bed)) / 5 - (up - bed) / 10, 0, 0, i * 0.1)), i % 2 ? 0xc49d6c : 0xd9bd8e, { rough: 0.25, jitter: 0.12 });
    b.add(new THREE.TorusGeometry(11.6, 0.4, 5, 48).rotateX(Math.PI / 2), at.clone().multiply(M(0, up + 0.1)), 0xffffff, gold);
    for (const [k, n] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) {
      // each a long leaf of stone with a gold vein down it and another round its edge, leaning out
      const foot = at.clone().multiply(M(k * (n ? 10 : 9), up - 1, n ? 7.5 : -5.5, n ? 0.16 : -0.16, k * (n ? -0.5 : 0.42), -k * (n ? 0.62 : 0.44))),
        long = n ? 25 : 32;
      b.add(box(5.4, 5, 4.4), foot.clone().multiply(M(0, 1.4)), 0xc49d6c, { rough: 0.3 });
      b.add(box(6, 0.9, 5), foot.clone().multiply(M(0, 4)), 0xffffff, gold);
      for (let i = 0; i < 6; i++) {
        const t0 = i / 6,
          t1 = (i + 1) / 6,
          w = (t: number) => 1.5 + 2.6 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.86)) ** 0.8,
          y = 4 + (long * (t0 + t1)) / 2,
          half = (w(t0) + w(t1)) / 2;
        if (n && k > 0 && i === 5) continue; // the tip of one has gone
        b.add(box(half * 2, long / 6 - 0.16, 1.5 - t0 * 0.6), foot.clone().multiply(M(k * 1.2 * t0 * t0 * 3, y, 0)), i % 2 ? 0xcfae7c : 0xdcc294, { rough: 0.22, jitter: 0.12 });
        b.add(box(0.34, long / 6, 1.9 - t0 * 0.6), foot.clone().multiply(M(k * 1.2 * t0 * t0 * 3, y, 0)), 0xffffff, gold);
        for (const e of [-1, 1]) b.add(box(0.4, long / 6, 1.7 - t0 * 0.6), foot.clone().multiply(M(k * 1.2 * t0 * t0 * 3 + e * half, y, 0, 0, 0, -e * Math.atan((w(t1) - w(t0)) / (long / 6)))), 0xffffff, gold);
      }
      // what a ship runs into is the lower part of it, as a few round posts one over the other
      for (const y of [3, 11, 19]) {
        const p = V(0, y, 0).applyMatrix4(foot);
        g.rock({ x: p.x, z: p.z, r: 2.5, top: p.y + 5 });
      }
    }
    g.rock({ x, z, r: 17, top: up });
    const m = new THREE.Mesh(carveGeometry(b.build(), 0.3), this.st.stone);
    m.castShadow = m.receiveShadow = true;
    this.add(m);
    // the void has it shut in: dark crystal grown up from the floor between the wings
    const q = seeded(1304),
      dark = gemMaterial();
    (dark.uniforms.uTint.value as THREE.Color).setRGB(0.34, 0.22, 0.95);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + q() * 0.4,
        r = i ? 5.4 + q() * 2.4 : 0,
        size = i ? 1.7 + q() * 1.3 : 3.6,
        o = new THREE.Mesh(gem(3.4 + q(), 6, 900 + i, 2), dark);
      o.scale.setScalar(size);
      o.position.set(Math.cos(a) * r, size * 2.4, Math.sin(a) * r);
      o.rotation.set(-Math.sin(a) * 0.35 * Math.min(1, r), q() * 6, Math.cos(a) * 0.35 * Math.min(1, r), 'YXZ');
      o.rotation.set(Math.sin(a) * (r ? 0.4 : 0), 0, -Math.cos(a) * (r ? 0.4 : 0));
      this.cage.add(o);
    }
    this.cage.position.set(x, up, z);
    this.add(this.group(this.cage));
  }

  /* ---------- what grows ---------- */
  /** Bare trunks round the dry lake, which get their crowns back. */
  private palms() {
    const q = seeded(1305),
      [wood, leaf] = datePalm(seeded(9)),
      [bark, frond] = palmMaterials(),
      sets: THREE.Matrix4[][] = [[], [], [], []],
      done: { x: number; z: number }[] = [];
    growing(frond, this.grown, true);
    bark.onBeforeCompile = clear;
    for (let i = 0; i < 1600 && done.length < 96; i++) {
      const s = lerp(LAKE.s0 + 40, LAKE.s1 - 8, q()),
        k = q() < 0.5 ? -1 : 1,
        a = k * (40 + q() ** 1.4 * 110),
        y = this.sand(s, a) - LAKE.y,
        p = this.g.place(s, a, 0, _p);
      // near the water, in groups, clear of the way to the line and of the rock
      if (y < 0.7 || y > 15 - 9 * q() || (Math.abs(a) < 62 && s > -240) || Math.hypot(s - HEAD.s, a - HEAD.a) < 52) continue;
      if (Math.sin(s * 0.05 + k) + Math.sin(a * 0.09 + s * 0.013) < -0.1 || done.some(o => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 42)) continue;
      done.push({ x: p.x, z: p.z });
      const size = 0.95 + q() ** 1.6 * 1.05;
      sets[(k > 0 ? 2 : 0) + +(s > LAKE.s)].push(new THREE.Matrix4().compose(V(p.x, y + LAKE.y - 0.5, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((q() - 0.5) * 0.24, q() * TAU, (q() - 0.5) * 0.24)), V(size, size, size)));
    }
    for (const set of sets)
      for (const [geo, mat] of [[wood, bark], [leaf, frond]] as const) {
        const o = new THREE.InstancedMesh(geo, mat, set.length);
        set.forEach((m, i) => o.setMatrixAt(i, m));
        o.computeBoundingSphere();
        o.castShadow = o.receiveShadow = true;
        if (mat === frond) {
          o.customDepthMaterial = growing(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), this.grown, true);
          this.green.push(o);
        }
        this.add(this.group(o));
      }
  }
  /** Everything that is not to be drawn while it is dry. */
  private readonly green: THREE.Object3D[] = [];
  private shore() {
    const q = seeded(1306),
      soft = () => {
        const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.6, emissive: 0x1c300a, emissiveIntensity: 0.5 });
        m.onBeforeCompile = s => {
          s.uniforms.uTime = TIME;
          s.uniforms.uGust = GUST;
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uGust;').replace('#include <begin_vertex>', `vec3 transformed = position;
            #ifdef USE_INSTANCING
              float ph = instanceMatrix[3].x * .11 + instanceMatrix[3].z * .08;
              transformed.xz += vec2(.75, .66) * max(0., position.y) * (.05 + .12 * uGust) * (1. + sin(uTime * 1.9 + ph) + .4 * sin(uTime * 5.3 + ph * 4.));
            #endif`);
        };
        return growing(m, this.grown);
      },
      bloom = (hex: readonly number[], size: number) => (b: GeoBatch, p: THREE.Vector3, r: () => number) => {
        const c = new THREE.Color(hex[Math.floor(r() * hex.length)]);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU,
            e = (i + 1) / 5 * TAU;
          b.tri(p, p.clone().add(V(Math.cos(a) * size, size * 0.4, Math.sin(a) * size)), p.clone().add(V(Math.cos(e) * size, size * 0.4, Math.sin(e) * size)), c);
        }
      },
      kinds = [
        // reeds that stand in the water, some with a brown head
        { geo: blades(1310, 26, 1.7, [2.4, 5.2], 0.075, [0.2, 0.5, 0.24], (b, p) => void b.add(cyl(0.13, 0.13, 0.9, 5), M(p.x, p.y - 0.2, p.z), 0x5a3517)), n: 210, lo: -1.3, hi: 0.5, size: [0.8, 1.5] },
        { geo: blades(1312, 34, 1.9, [0.7, 1.9], 0.1, [0.21, 0.55, 0.25]), n: 420, lo: 0.2, hi: 13, size: [0.8, 1.9] },
        { geo: blades(1314, 24, 1.7, [0.6, 1.5], 0.08, [0.24, 0.5, 0.22], bloom([0xffc93a, 0xfff3d6, 0xf59a2c], 0.3)), n: 200, lo: 0.5, hi: 15, size: [0.9, 1.8] },
        { geo: blades(1316, 24, 1.7, [0.6, 1.4], 0.08, [0.26, 0.45, 0.22], bloom([0x6f8dff, 0xe9ecff, 0x4a5fe0], 0.28)), n: 150, lo: 0.5, hi: 13, size: [0.9, 1.7] },
      ] as const,
      mat = soft();
    for (const d of kinds) {
      const sets: THREE.Matrix4[][] = [[], [], [], []];
      for (let i = 0, k = 0; i < d.n * 30 && k < d.n; i++) {
        const s = lerp(LAKE.s0 + 20, LAKE.s1, q()),
          a = (q() - 0.5) * 300,
          y = this.sand(s, a) - LAKE.y;
        if (y < d.lo || y > lerp(d.lo, d.hi, q() ** 1.3) || (Math.abs(a) < 30 && s > -230) || Math.hypot(s - HEAD.s, a - HEAD.a) < 30) continue;
        if (Math.sin(s * 0.09 + d.n) + Math.sin(a * 0.12 + s * 0.03 + d.n) < -0.35) continue;
        const p = this.g.place(s, a, 0, _p),
          size = lerp(d.size[0], d.size[1], q());
        k++;
        sets[(a > 0 ? 2 : 0) + +(s > LAKE.s)].push(new THREE.Matrix4().compose(V(p.x, y + LAKE.y - 0.1, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(size, size, size)));
      }
      for (const set of sets) {
        const o = new THREE.InstancedMesh(d.geo, mat, set.length);
        set.forEach((m, i) => o.setMatrixAt(i, m));
        o.computeBoundingSphere();
        o.receiveShadow = true;
        this.green.push(o);
        this.add(this.group(o), LAKE.s0, LAKE.s1, 420);
      }
    }
    // lily pads, each with a piece out of it, and some with a white flower
    const b = new GeoBatch(seeded(1320), 0),
      c = new THREE.Color();
    for (let i = 0; i < 6; i++) {
      const a0 = i * 2.4,
        x = Math.cos(a0) * i * 0.75,
        z = Math.sin(a0) * i * 0.75,
        r = 1.1 + (i % 3) * 0.35;
      for (let j = 0; j < 11; j++) {
        const u = a0 + 0.25 + (j / 11) * (TAU - 0.5),
          v = a0 + 0.25 + ((j + 1) / 11) * (TAU - 0.5);
        c.setHSL(0.27 + (j % 2) * 0.02, 0.5, 0.17 + (j % 2) * 0.05);
        b.tri(V(x, 0.05, z), V(x + Math.cos(v) * r, 0.1, z + Math.sin(v) * r), V(x + Math.cos(u) * r, 0.1, z + Math.sin(u) * r), c);
      }
      if (i % 2) continue;
      for (let j = 0; j < 14; j++) {
        const u = (j / 7) * TAU,
          t = j < 7 ? 0.62 : 0.36,
          h = j < 7 ? 0.42 : 0.66;
        c.set(j < 7 ? 0xf3efe6 : 0xfff6d8);
        b.tri(V(x + Math.cos(u - 0.3) * 0.12, 0.2, z + Math.sin(u - 0.3) * 0.12), V(x + Math.cos(u) * t, 0.12 + h, z + Math.sin(u) * t), V(x + Math.cos(u + 0.3) * 0.12, 0.2, z + Math.sin(u + 0.3) * 0.12), c);
      }
    }
    const pads = new THREE.InstancedMesh(b.build(), growing(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 }), this.grown), 90);
    let k = 0;
    for (let i = 0; i < 6000 && k < 90; i++) {
      const s = lerp(LAKE.s0 + 40, LAKE.s1 - 10, q()),
        a = (q() - 0.5) * 230,
        y = this.sand(s, a) - LAKE.y;
      if (y > -0.7 || y < -5.5 || Math.sin(s * 0.06) + Math.sin(a * 0.07 + 2) < 0.35) continue;
      const p = this.g.place(s, a, 0, _p),
        size = 0.8 + q() * 0.8;
      if (p.distanceTo(_q.copy(this.foot).setY(p.y)) < 40) continue;
      pads.setMatrixAt(k++, new THREE.Matrix4().compose(V(p.x, LAKE.y, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(size, size, size)));
    }
    pads.count = k;
    pads.computeBoundingSphere();
    pads.receiveShadow = true;
    this.green.push(pads);
    this.add(this.group(pads), LAKE.s0, LAKE.s1, 420);
  }
  /** White birds that live on the water. A ship that comes close sends them up. */
  private flock() {
    const q = new THREE.BufferGeometry(),
      // a wing to each side in two parts, a body, a long neck and legs that trail. x is across, z back
      tri = [
        [0, 0, -0.35, 0, 0, 0.35, 1.3, 0, 0.15], [0, 0, -0.35, 1.3, 0, 0.15, 1.3, 0, -0.42], [1.3, 0, -0.42, 1.3, 0, 0.15, 2.7, 0, 0.3],
        [0, 0.1, -0.7, 0.16, 0, 0, -0.16, 0, 0], [0.16, 0, 0, 0, 0.02, 0.9, -0.16, 0, 0], [0.05, 0.04, -0.6, -0.05, 0.04, -0.6, 0, 0.16, -1.75], [0.05, 0, 0.8, -0.05, 0, 0.8, 0, -0.06, 1.8],
      ],
      pos: number[] = [],
      col: number[] = [];
    tri.forEach((t, i) => {
      for (const k of i < 3 ? [1, -1] : [1]) {
        for (let j = 0; j < 9; j += 3) pos.push(t[j] * k, t[j + 1], t[j + 2]);
        for (let j = 0; j < 3; j++) col.push(...(i === 2 ? [0.12, 0.12, 0.14] : i === 6 || (i === 5 && j === 2) ? [0.95, 0.55, 0.16] : [0.96, 0.95, 0.92]));
      }
    });
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    q.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.12 });
    m.onBeforeCompile = s => {
      s.uniforms.uFlap = this.flown;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlap;').replace('#include <begin_vertex>', `vec3 transformed = position;
        float ph = float(gl_InstanceID) * 1.7, out1 = abs(position.x), beat = sin(uFlap * (1. + .13 * sin(ph)) + ph) * smoothstep(-.35, .4, sin(uFlap * .11 + ph * 2.) + .45);
        transformed.y += (out1 * .30 + max(0., out1 - 1.3) * .45) * beat + out1 * .08;`);
    };
    const o = new THREE.InstancedMesh(q, m, 34);
    o.frustumCulled = false;
    this.green.push(o);
    this.add(this.group(o));
    return o;
  }

  /* ---------- every frame ---------- */
  /** As it is before anything has been won, or all of it grown back. */
  set(on: boolean) {
    this.on = on;
    this.reach = on ? WIDE : 0;
    this.cage.visible = !on;
    this.g.lake = on ? LAKE.y : -1e9;
    this.lay();
  }
  /** The void lets go of it, and it begins to grow. */
  wake() {
    this.on = true;
    this.reach = 0.01;
    this.cage.visible = false;
    const { x, y, z } = this.cage.position;
    for (let i = 0; i < 90; i++) this.fx.shard(x + rand(-6, 6), y + rand(2, 18), z + rand(-6, 6), rand(-34, 34), rand(4, 44), rand(-34, 34), rand(1, 2.4), rand(0.6, 2.2), 0.5, 0.36, 1.3);
    this.fx.shock(x, y + 6, z, 90, 1.5, 2.6, 2, 1);
  }
  private lay() {
    const k = clamp(this.reach / WIDE, 0, 1),
      up = smooth(0, 0.55, k);
    this.grown.value.z = this.reach;
    GREEN.value[0].set(this.mid.x, this.mid.z, this.reach * 1.02, 0);
    this.level.value = TIDE.value = lerp(DRY, LAKE.y, up);
    if (this.on) this.g.lake = this.level.value;
    this.water.visible = this.on;
    this.fall.visible = this.on;
    this.pour.value = smooth(0, 0.22, k);
    for (const o of this.green) o.visible = this.on;
  }
  /** `eye` is where the lens is. */
  update(dt: number, k: PlayerSkiff, eye: THREE.Vector3) {
    if (!this.on) return;
    if (this.reach < WIDE) {
      this.reach = Math.min(WIDE, this.reach + (WIDE / LONG) * dt * (0.35 + 1.5 * Math.min(1, this.reach / 60)));
      this.lay();
    }
    if (eye.distanceToSquared(this.mid) > 700 * 700) return;
    this.spray(dt, eye);
    this.fly(dt, k);
  }
  private spray(dt: number, eye: THREE.Vector3) {
    const p = this.foot;
    if (this.pour.value < 0.9 || eye.distanceToSquared(p) > 380 * 380) return;
    this.sprayT += dt * 34;
    while (this.sprayT > 1) {
      this.sprayT--;
      const a = rand(TAU),
        r = rand(0, 8);
      this.fx.puff(p.x + Math.cos(a) * r, p.y + 0.6, p.z + Math.sin(a) * r, Math.cos(a) * rand(2, 9), rand(3, 13), Math.sin(a) * rand(2, 9), rand(0.8, 1.7), rand(1.6, 3.6), 0.94, 0.97, 1);
    }
  }
  private fly(dt: number, k: PlayerSkiff) {
    const near = Math.hypot(k.pos.x - this.mid.x, k.pos.z - this.mid.z) < 130 && k.pos.y < LAKE.y + 40;
    this.fled = damp(this.fled, +near, near ? 1.4 : 0.16, dt);
    this.flown.value += dt * (6 + 7 * this.fled);
    const t = TIME.value,
      full = smooth(0.4, 1, this.reach / WIDE);
    for (let i = 0; i < this.birds.count; i++) {
      // three flocks, each going round in its own wide ring, that open out and climb when somebody comes
      const f = i % 3,
        n = (i / 3) | 0,
        dir = f === 1 ? -1 : 1,
        R = (58 + f * 26 + this.fled * 34) * (1 + 0.18 * Math.sin(t * 0.13 + f * 2)),
        w = 13 / R,
        a = dir * t * w + f * 2.1 - dir * (n * 0.052 + (n % 2) * 0.02),
        y = LAKE.y + 7 + f * 7 + this.fled * (22 + f * 6) + 3 * Math.sin(t * 0.4 + f + n * 0.25) + (n % 3) * 1.3,
        x = this.mid.x + Math.cos(a) * (R + (n % 2 ? 1 : -1) * n * 0.75) + Math.sin(t * 0.09 + f) * 22,
        z = this.mid.z + Math.sin(a) * (R + (n % 2 ? 1 : -1) * n * 0.75);
      _e.set(0, Math.atan2(Math.sin(a) * dir, -Math.cos(a) * dir) + Math.PI * 0, dir * 0.28);
      this.birds.setMatrixAt(i, _m.compose(_p.set(x, y, z), _o.setFromEuler(_e), _s.setScalar(0.85 * full + 0.001)));
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
  /** How deep the water is under a ship, over the lake, or 0. */
  over(p: THREE.Vector3) {
    return this.on && Math.abs(p.y - LAKE.y) < 60 && this.g.lane === this.g.main && this.g.wet(this.g.s, this.g.at(this.g.s).y) > 0 && p.y - this.g.lake < HULL + 4;
  }
}
const _p = V(),
  _q = V(),
  _m = new THREE.Matrix4(),
  _o = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _s = V();
