/* SKYHENGE GUARDIANS / oasis.ts
   The hollow between where you arrive in the desert and the line. While the storm blows there are beds of dry clay in it with dead palms round them, and
   an old ring of standing stones. Once the desert is free the pools fill again (pools.ts), and it goes green round
   them, outward from the ruin: one number, `reach`, says how far that has got, and the ground, the palms, the reeds and the lilies all go by it.
   They are small pools with sand between them. An oasis is small, and the sand is what makes it one. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { GROWN } from './desert';
import { PALM, datePalm, palmMaterials } from './flora';
import { HULL, LAKE } from './gorge';
import { ALL, BLOBS, FILL, GL_POOLS, POOLS, about, lay, shore } from './pools';
import { stack } from './stones';
import { GUST, TIME } from './textures';
import { carving } from './titan';
import { SWASH } from './water';
import { GeoBatch, M, box, cyl } from './world';
import type { PlayerSkiff } from './entities';
import type { Gorge } from './gorge';
import type { Strata } from './strata';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far out from the ruin it can be green in the end, and how long the whole of it takes. */
const WIDE = 190,
  LONG = 6.5;
/** The pools, in round pieces that run together: along, across and how wide. The big one lies in front of the ruin, the one on the right is under the
    fall and its stream runs over to the first, and the rest are only small. */
const WET: readonly (readonly [s: number, a: number, r: number])[] = [
  [-406, 2, 18],
  [-420, 17, 13],
  [-394, -15, 13],
  [-424, -6, 11],
  [-447, 78, 13],
  [-440, 67, 8],
  [-436, 55, 3.6],
  [-434, 46, 3.2],
  [-431, 37, 3.4],
  [-427, 29, 4.5],
  [-472, -52, 11],
  [-463, -62, 8],
  [-268, 52, 10],
  [-259, 61, 7],
  [-310, -62, 7],
];
/** The rock the water comes from: how far along, how far to the side, how thick and how high over the lake. */
const HEAD = { s: -448, a: 124, r: 27, up: 47 } as const;
/** How high each stone of the ruin still is, going round, and which of them carry one across to the next. */
const TALL = [17.2, 17.2, 6.5, 0, 4, 17.2, 17.2, 9.5, 17.2, 17.2] as const,
  ACROSS = [0, 5, 8] as const;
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
/** What grass and flowers are drawn with: they bend in the wind, and come up as the green reaches them. */
export const grassMaterial = (reach: { value: THREE.Vector3 }) => {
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
  return growing(m, reach);
};
/** A white bird of the water, and what it is drawn with. `flap` is how far on its wings are. */
export const bird = (flap: { value: number }): [THREE.BufferGeometry, THREE.Material] => {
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
    s.uniforms.uFlap = flap;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFlap;').replace('#include <begin_vertex>', `vec3 transformed = position;
      float ph = float(gl_InstanceID) * 1.7, out1 = abs(position.x), beat = sin(uFlap * (1. + .13 * sin(ph)) + ph) * smoothstep(-.35, .4, sin(uFlap * .11 + ph * 2.) + .45);
      transformed.y += (out1 * .30 + max(0., out1 - 1.3) * .45) * beat + out1 * .08;`);
  };
  return [q, m];
};
/** One of a handful of plants as a shape: blades that bow over, and what stands on some of them. */
export function blades(seed: number, n: number, wide: number, tall: readonly [number, number], thick: number, hue: readonly [number, number, number], top?: (b: GeoBatch, p: THREE.Vector3, q: () => number) => void) {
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

/** A flower on the end of a blade. */
export const bloom = (hex: readonly number[], size: number) => (b: GeoBatch, p: THREE.Vector3, r: () => number) => {
  const c = new THREE.Color(hex[Math.floor(r() * hex.length)]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU,
      e = (i + 1) / 5 * TAU;
    b.tri(p, p.clone().add(V(Math.cos(a) * size, size * 0.4, Math.sin(a) * size)), p.clone().add(V(Math.cos(e) * size, size * 0.4, Math.sin(e) * size)), c);
  }
};

export class Oasis {
  /** Metres from the ruin that it has gone green, and how high the water has come, 0 to 1. */
  reach = 0;
  /** The storm is over, and it is here. */
  on = false;
  /** The middle of it, on the water. */
  readonly mid = V();
  /** Where the water comes down into the lake. */
  readonly foot = V();
  /** How high the pools lie. */
  readonly y: number;
  private readonly grown = { value: V(0, 0, 0) };
  private readonly water: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly fall: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly pour = { value: 0 };
  private readonly birds: THREE.InstancedMesh;
  private readonly flown = { value: 0 };
  private fled = 0;
  /** How far round each flock is. */
  private readonly round = [0, 0, 0];
  private sprayT = 0;

  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly fx: VFXPool,
  ) {
    this.y = g.place(LAKE.s, 0, 0, this.mid).y -= 0.08;
    lay(WET.map(([s, a, r]) => ({ x: g.place(s, a, 0, _p).x, z: _p.z, r })));
    this.grown.value.set(this.mid.x, this.mid.z, 0);
    this.water = this.lake();
    this.ruin();
    this.fall = this.spring();
    this.palms();
    this.shore();
    this.birds = this.flock();
    this.set(false);
  }
  /** Where the sand is there. */
  private sand(s: number, a: number) {
    const g = this.g,
      c = { ...g.at(s) },
      p = g.place(s, a, 0, _p);
    return c.y + g.rise(c, s, a, p.x, p.z);
  }
  /** Along and across the line, for a spot in the hollow, where that is straight. */
  private where(p: { x: number; z: number }): [number, number] {
    const c = this.g.at(LAKE.s),
      dx = p.x - c.x,
      dz = p.z - c.z;
    return [LAKE.s - dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw), dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)];
  }
  private add(o: THREE.Object3D, s0: number = LAKE.s0, s1: number = LAKE.s1, reach = 1e4) {
    return this.st.add(o, s0, s1, reach);
  }

  /* ---------- the water ---------- */
  private lake() {
    // a flat sheet over each place where there is any, cut to shape by the shader
    const pos: number[] = [];
    for (const b of BLOBS.value) {
      if (b.x > 1e5) continue;
      const r = b.z + 14;
      for (const [i, k] of [[-1, -1], [-1, 1], [1, -1], [1, -1], [-1, 1], [1, 1]]) pos.push(b.x + i * r, this.y, b.y + k * r);
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3));
    const m = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, envMapIntensity: 1.5, transparent: true });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { ...POOLS, uSwash: SWASH, uTime: TIME, uPour: { value: this.foot } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', 'vec3 transformed = position; vAt = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D uSwash; uniform float uTime; uniform vec3 uPour; varying vec3 vAt; vec3 wave; ${GL_POOLS}`)
        .replace(
          '#include <color_fragment>',
          `float edge = shoreAt(vAt.xz) + (1. - uFill) * 26., deep = min(-edge * .42, 6.), t = uTime;
          if (deep < 0.) discard;
          vec2 w = vAt.xz, out2 = w - uPour.xz; float near = length(out2);
          vec4 A = texture2D(uSwash, w / 23. + vec2(t * .012, t * .009)), B = texture2D(uSwash, w.yx / 8.3 + vec2(-t * .021, t * .017)), C = texture2D(uSwash, w / 71. - vec2(t * .004, 0.));
          float calm = smoothstep(.35, .7, C.r), far = exp(-length(vViewPosition) * .006);
          vec2 lean = ((A.ba - .5) * .34 + (B.ab - .5) * .26) * (.35 + .65 * calm) * (.25 + .75 * far);
          // rings that go out from where it comes down
          float ring = sin(near * 1.1 - t * 5.) * exp(-near * .035); lean += out2 / max(near, 1.) * ring * .13;
          wave = normalize(vec3(lean.x, 1., lean.y));
          float k = 1. - exp(-deep * .36);
          vec3 c = mix(vec3(.46, .66, .46), vec3(.05, .42, .42), smoothstep(0., .62, k)); c = mix(c, vec3(.008, .17, .24), smoothstep(.5, .95, k));
          c *= .8 + .4 * B.r;
          c += vec3(.25, .30, .20) * pow(A.g, 3.) * (1. - k) * .8; // light caught on the bed
          float lap = smoothstep(.55 + .25 * sin(t * .9 + C.r * 9.), 0., deep), foam = max(lap * smoothstep(.25, .6, A.r + B.g * .4), smoothstep(17., 3., near) * smoothstep(.28, .62, B.g + A.g * .5 + .3 * exp(-near * .12)));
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
      top = this.y + HEAD.up,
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
    this.foot.set(lip.x, this.y, lip.z);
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

  /* ---------- the ruin ---------- */
  /** An old ring of standing stones on a round floor, with the basin in the middle that the water comes up in. Some still carry the stones across their
      tops, some have broken off, and one top has come down. */
  private ruin() {
    const g = this.g,
      { x, z } = this.mid,
      yaw = g.at(LAKE.s).yaw,
      bed = this.sand(LAKE.s, 0),
      up = this.y + 1.6,
      b = carving(1303),
      q = seeded(1304),
      at = M(x, 0, z, 0, yaw),
      R = 13.4,
      n = TALL.length,
      on = (i: number, y: number, r = R, tip = 0) => at.clone().multiply(M(Math.sin((i / n) * TAU) * r, up + y, Math.cos((i / n) * TAU) * r, 0, (i / n) * TAU, 0)).multiply(M(0, 0, 0, 0, 0, tip));
    b.round = 0;
    for (let i = 0; i < 5; i++) b.add(cyl(13 + i * 2.2, 13.6 + i * 2.2, (up - bed) / 5 + 2.4, 28), at.clone().multiply(M(0, up - (i * (up - bed)) / 5 - (up - bed) / 10, 0, 0, i * 0.1)), i % 2 ? 0xc49d6c : 0xd9bd8e, { rough: 0.25, jitter: 0.12 });
    // the basin
    b.add(new THREE.TorusGeometry(5.4, 0.95, 6, 28).rotateX(Math.PI / 2), at.clone().multiply(M(0, up + 0.5)), 0xd9bd8e, { rough: 0.2 });
    b.add(new THREE.TorusGeometry(5.4, 0.3, 5, 40).rotateX(Math.PI / 2), at.clone().multiply(M(0, up + 1.45)), 0xffffff, gold);
    TALL.forEach((h, i) => {
      if (!h) return;
      const lean = (q() - 0.5) * 0.05,
        w = 4 + q() * 0.7,
        parts = Math.max(1, Math.round(h / 5));
      b.add(box(w + 1.5, 1.5, 4.6), on(i, 0.6), 0xc49d6c, { rough: 0.3 });
      for (let j = 0; j < parts; j++) {
        const t = j / parts;
        b.add(box(w - t * 0.7 + (q() - 0.5) * 0.3, h / parts - 0.12, 3.2 - t * 0.4), on(i, 1.3 + (h * (j + 0.5)) / parts, R, lean), j % 2 ? 0xcfae7c : 0xdcc294, { rough: h > 15 ? 0.22 : 0.34, jitter: 0.12 });
      }
      b.add(box(w + 0.35, 0.6, 3.5), on(i, 3.4, R, lean), 0xffffff, gold);
      if (h > 15) b.add(box(w + 0.1, 0.5, 3.3), on(i, h - 0.6, R, lean), 0xffffff, gold);
      const p = V(0, 0, 0).applyMatrix4(on(i, 0));
      g.rock({ x: p.x, z: p.z, r: 2.5, top: up + h + 1 });
    });
    const reach = 2 * R * Math.sin(Math.PI / n) + 4.6;
    for (const i of ACROSS) {
      b.add(box(reach, 2.9, 4), on(i + 0.5, 18.7, R * Math.cos(Math.PI / n)), 0xd6b888, { rough: 0.24, jitter: 0.1 });
      b.add(box(reach + 0.3, 0.45, 4.3), on(i + 0.5, 19.4, R * Math.cos(Math.PI / n)), 0xffffff, gold);
      for (const k of [0.2, 0.5, 0.8]) {
        const p = V(0, 0, 0).applyMatrix4(on(i + k, 0));
        g.rock({ x: p.x, z: p.z, r: 1.6, top: up + 20.6 }); // too narrow between them for any ship
      }
    }
    // the one that came down, broken in two against the steps
    for (const [k, a, r, tip] of [[0, 0.5, 18.2, 0.3], [1, -0.9, 22.4, 0.12]] as const)
      b.add(box(k ? 4.6 : 6.6, 2.9, 4), at.clone().multiply(M(Math.sin((3.6 / n) * TAU + k * 0.12) * r, up - 0.4 - k * 1.5, Math.cos((3.6 / n) * TAU + k * 0.12) * r, 0, a, tip)), 0xc9a878, { rough: 0.34 });
    g.rock({ x, z, r: 17, top: up });
    const m = new THREE.Mesh(carveGeometry(b.build(), 0.3), this.st.stone);
    m.castShadow = m.receiveShadow = true;
    this.add(m);
    this.basin.position.set(x, up + 1.1, z);
    this.add(this.basin);
  }
  /** What stands in the basin once it is running again. */
  private readonly basin = new THREE.Mesh(new THREE.CircleGeometry(4.9, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c86a8, roughness: 0.08, metalness: 0, envMapIntensity: 1.3 }));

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
    for (let i = 0; i < 1600 && done.length < 62; i++) {
      const p = about(q, 24),
        d = shore(p.x, p.z),
        [at, a] = this.where(p);
      // by the water, in groups, clear of the way to the line, of the ruin and of the rock
      if (d < 1.6 || d > 5 + 17 * q() ** 1.6 || Math.abs(a) < 19 || Math.hypot(p.x - this.mid.x, p.z - this.mid.z) < 32 || Math.hypot(at - HEAD.s, a - HEAD.a) < 36) continue;
      if (Math.sin(at * 0.07) + Math.sin(a * 0.09 + at * 0.013) < -0.5 || done.some(o => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 24)) continue;
      const y = this.sand(at, a),
        s = at,
        k = a;
      done.push({ x: p.x, z: p.z });
      const size = 0.95 + q() ** 1.6 * 1.05;
      sets[(k > 0 ? 2 : 0) + +(s > LAKE.s)].push(new THREE.Matrix4().compose(V(p.x, y - 0.5, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((q() - 0.5) * 0.24, q() * TAU, (q() - 0.5) * 0.24)), V(size, size, size)));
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
      kinds = [
        // reeds that stand in the water, some with a brown head
        { geo: blades(1310, 26, 1.7, [2.4, 5.2], 0.075, [0.2, 0.5, 0.24], (b, p) => void b.add(cyl(0.13, 0.13, 0.9, 5), M(p.x, p.y - 0.2, p.z), 0x5a3517)), n: 120, lo: -2.6, hi: 1.2, size: [0.8, 1.5] },
        { geo: blades(1312, 34, 1.9, [0.7, 1.9], 0.1, [0.21, 0.55, 0.25]), n: 330, lo: 0.6, hi: 21, size: [0.8, 1.9] },
        { geo: blades(1314, 24, 1.7, [0.6, 1.5], 0.08, [0.24, 0.5, 0.22], bloom([0xffc93a, 0xfff3d6, 0xf59a2c], 0.3)), n: 130, lo: 1.5, hi: 20, size: [0.9, 1.8] },
        { geo: blades(1316, 24, 1.7, [0.6, 1.4], 0.08, [0.26, 0.45, 0.22], bloom([0x6f8dff, 0xe9ecff, 0x4a5fe0], 0.28)), n: 100, lo: 1.5, hi: 17, size: [0.9, 1.7] },
      ] as const,
      mat = grassMaterial(this.grown);
    for (const d of kinds) {
      const sets: THREE.Matrix4[][] = [[], [], [], []];
      for (let i = 0, k = 0; i < d.n * 30 && k < d.n; i++) {
        const p = about(q, 20),
          d0 = shore(p.x, p.z),
          [s, a] = this.where(p);
        if (d0 < d.lo || d0 > lerp(d.lo, d.hi, q() ** 1.5) || Math.hypot(p.x - this.mid.x, p.z - this.mid.z) < 23 || Math.hypot(s - HEAD.s, a - HEAD.a) < 28) continue;
        if (Math.sin(s * 0.13 + d.n) + Math.sin(a * 0.16 + s * 0.03 + d.n) < -0.5) continue;
        const y = this.sand(s, a),
          size = lerp(d.size[0], d.size[1], q());
        k++;
        sets[(a > 0 ? 2 : 0) + +(s > LAKE.s)].push(new THREE.Matrix4().compose(V(p.x, y - 0.1, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(size, size, size)));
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
    const pads = new THREE.InstancedMesh(b.build(), growing(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 }), this.grown), 34);
    let k = 0;
    for (let i = 0; i < 6000 && k < 34; i++) {
      const p = about(q, 4),
        d = shore(p.x, p.z);
      if (d > -2.2 || d < -10 || Math.sin(p.x * 0.11) + Math.sin(p.z * 0.13 + 2) < 0.1 || Math.hypot(p.x - this.foot.x, p.z - this.foot.z) < 15 || Math.hypot(p.x - this.mid.x, p.z - this.mid.z) < 26) continue;
      const size = 0.6 + q() * 0.6;
      pads.setMatrixAt(k++, new THREE.Matrix4().compose(V(p.x, this.y, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(size, size, size)));
    }
    pads.count = k;
    pads.computeBoundingSphere();
    pads.receiveShadow = true;
    this.green.push(pads);
    this.add(this.group(pads), LAKE.s0, LAKE.s1, 420);
  }
  /** White birds that live on the water. A ship that comes close sends them up. */
  private flock() {
    const o = new THREE.InstancedMesh(...bird(this.flown), 21);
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
    this.lay();
  }
  /** The water breaks through the floor of the ruin again, and it begins to grow. */
  wake() {
    this.on = true;
    this.reach = 0.01;
    const { x, z } = this.mid,
      y = this.y + 3;
    for (let i = 0; i < 40; i++) this.fx.shard(x + rand(-4, 4), y, z + rand(-4, 4), rand(-22, 22), rand(12, 44), rand(-22, 22), rand(1, 2.2), rand(0.4, 1.4), 0.66, 0.52, 0.36);
    for (let i = 0; i < 110; i++) this.fx.puff(x + rand(-4, 4), y + rand(0, 4), z + rand(-4, 4), rand(-10, 10), rand(14, 66), rand(-10, 10), rand(0.9, 2.2), rand(1.4, 4), 0.9, 0.97, 1);
    this.fx.shock(x, y, z, 90, 1.5, 1.6, 2.2, 2.4);
  }
  private lay() {
    const k = clamp(this.reach / WIDE, 0, 1),
      up = smooth(0, 0.55, k);
    this.grown.value.z = this.reach;
    GROWN.value.set(this.mid.x, this.mid.z, this.on ? this.reach * 1.1 : 0);
    FILL.value = this.on ? up : 0;
    this.water.visible = this.on;
    this.basin.visible = this.on;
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
    const near = Math.hypot(k.pos.x - ALL.value.x, k.pos.z - ALL.value.y) < 85 && k.pos.y < this.y + 40;
    this.fled = damp(this.fled, +near, near ? 1.4 : 0.16, dt);
    this.flown.value += dt * (6 + 7 * this.fled);
    const t = TIME.value,
      full = smooth(0.4, 1, this.reach / WIDE);
    for (let i = 0; i < this.birds.count; i++) {
      // three flocks, each going round in its own wide ring, that open out and climb when somebody comes
      const f = i % 3,
        n = (i / 3) | 0,
        dir = f === 1 ? -1 : 1,
        R = (30 + f * 15 + this.fled * 30) * (1 + 0.18 * Math.sin(t * 0.13 + f * 2)),
        a = (this.round[f] += i < 3 ? (dir * dt * 13) / R : 0) + f * 2.1 - dir * (n * 0.052 + (n % 2) * 0.02),
        y = this.y + 7 + f * 7 + this.fled * (20 + f * 6) + 3 * Math.sin(t * 0.4 + f + n * 0.25) + (n % 3) * 1.3,
        x = ALL.value.x + Math.cos(a) * (R + (n % 2 ? 1 : -1) * n * 0.75) + Math.sin(t * 0.09 + f) * 12,
        z = ALL.value.y + Math.sin(a) * (R + (n % 2 ? 1 : -1) * n * 0.75);
      _e.set(0, Math.atan2(Math.sin(a) * dir, -Math.cos(a) * dir), dir * 0.28);
      this.birds.setMatrixAt(i, _m.compose(_p.set(x, y, z), _o.setFromEuler(_e), _s.setScalar(0.85 * full + 0.001)));
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
  /** Whether there is water under a ship. */
  over(p: THREE.Vector3) {
    return this.on && Math.hypot(p.x - ALL.value.x, p.z - ALL.value.y) < ALL.value.z && shore(p.x, p.z) < 0 && p.y - this.y < HULL + 9;
  }
}
const _p = V(),
  _m = new THREE.Matrix4(),
  _o = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _s = V();
