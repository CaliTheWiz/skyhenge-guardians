/* SKYHENGE GUARDIANS / shore.ts
   The first picture of the opening: the edge of a pool in the desert on its last evening, and the void coming up through it. It is only as
   much of an oasis as the lens sees, made of the same sand, palms and reeds as the real one, so that the desert need not be built for it.
   `front` is the whole of it: how far from the middle of the pool the void has got by a given moment. The water, the sand, what grows and
   the crystals all go by that one number, so nothing is ever ahead of the rest. */
import * as THREE from 'three';
import { TAU, clamp, fbm, hash2, lerp, rand, seeded, smooth } from './config';
import { desertMaterial } from './desert';
import { datePalm, palmMaterials } from './flora';
import { MOUNDS } from './gorge';
import { bird, blades, bloom } from './oasis';
import { boulder, stack } from './stones';
import { GL_NOISE, GUST, SUN, TIME } from './textures';
import { GL_VOID, gem, gemMaterial } from './titan';
import { SWASH } from './water';
import { GeoBatch, M, cyl } from './world';
import type { GameManager } from './main';
import type { Act } from './prelude';
import type { WorldBuilder } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _p = V(),
  _q = V();

/** Where it stands, far from everything else. All that follows is in metres from there: x to the right, y up from the water, z toward the lens. */
const AT = V(0, 60, 6000),
  /** What the pool is made of, in round pieces that run together: x, z and how wide. */
  WET: readonly (readonly [x: number, z: number, r: number])[] = [
    [0, -20, 15],
    [-15, -27, 12],
    [15, -33, 13],
    [4, -44, 11],
    [31, -44, 9],
    [-31, -37, 7],
  ],
  SOFT = 6,
  /** The spot in the pool where it comes up. */
  EYE = { x: 0, z: -16.5 },
  BUBBLES = 14;
/** When things happen, in seconds. */
export const SHORE = {
  /** The first bubbles, the void in the water, the edge of the pool, and the end. */
  stir: 1.5,
  taint: 2.5,
  brim: 4.7,
  /** The lens turns and runs. */
  flee: 4.45,
  /** The crystal that comes up under the lens. */
  shut: 7.35,
  end: 7.7,
} as const;
const BANK = 16;
/** How far the void has got: slowly over the water, and then faster and faster over the land. */
const front = (t: number) => (t < SHORE.taint ? 0 : t < SHORE.brim ? BANK * ((t - SHORE.taint) / (SHORE.brim - SHORE.taint)) ** 1.6 : BANK * (1 + 0.73 * (t - SHORE.brim) + 0.6 * (t - SHORE.brim) ** 2));
/** When it gets as far as that. */
const when = (r: number) => (r < BANK ? SHORE.taint + (SHORE.brim - SHORE.taint) * (r / BANK) ** (1 / 1.6) : SHORE.brim + (Math.sqrt(0.73 ** 2 + 2.4 * (r / BANK - 1)) - 0.73) / 1.2);
/** How far from the middle of the pool the lens is as it goes back, and when it is that far. */
const flight = (t: number) => { const u = Math.max(0, t - SHORE.flee); return 12.9 + 5 * u + 9.4 * u * u; },
  left = (d: number) => SHORE.flee + (Math.sqrt(25 + 37.6 * Math.max(0, d - 12.9)) - 5) / 18.8;
/** It doesn't come as a ring but in tongues: how much further ahead it is in some directions. The longest one comes for the lens. */
const tongue = (a: number) => 1 + 0.2 * Math.sin(a * 3 + 3.1) + 0.13 * Math.sin(a * 7 - 9.4) + 0.08 * Math.sin(a * 13 + 0.6);
const GL_TAKEN = `
  uniform float uFront;
  /** Metres that the void has gone on past a spot, below 0 where it has yet to come. */
  float taken(vec2 p){
    vec2 d = p - vec2(${EYE.x.toFixed(1)}, ${EYE.z.toFixed(1)}); float a = atan(d.y, d.x);
    return uFront * (1. + .2 * sin(a * 3. + 3.1) + .13 * sin(a * 7. - 9.4) + .08 * sin(a * 13. + .6)) - length(d);
  }`;
/** Metres to the edge of the water, below 0 in it. As in pools.ts, for this one. */
const edge = (x: number, z: number) => {
  let q = 0;
  for (const [bx, bz, r] of WET) q += Math.exp((r - Math.hypot(x - bx, z - bz)) / SOFT);
  return -SOFT * Math.log(q + 1e-9) + 1.9 * Math.sin(x * 0.13 + 1.7 * Math.sin(z * 0.07)) + 1.1 * Math.sin(z * 0.23 + x * 0.05);
};
/** How high the sand is: a bed under the water, a low bank, and dunes further off, but none where the lens goes back. */
const sand = (x: number, z: number) => {
  const d = edge(x, z);
  if (d < 0) return -Math.min(3.4, -d * 0.4);
  const out = Math.hypot(x, z - clamp(z, -30, 130)),
    lie = fbm(x * 0.011 + 3, z * 0.011 + 8),
    run = x * 0.021 + z * 0.034 + lie * 2.6,
    crest = run - Math.floor(run);
  return (
    0.85 * (1 - Math.exp(-d * 0.2)) +
    (fbm(x * 0.06 + 20, z * 0.06) - 0.42) * 1.5 * smooth(2, 14, d) +
    // each is long on the side the wind comes from, and steep behind
    (smooth(0, 0.72, crest) * smooth(1, 0.72, crest) * 15 + lie * 16) * smooth(26, 150, out)
  );
};

export class Shore implements Act {
  readonly long = SHORE.end;
  readonly root = new THREE.Group();
  private readonly front = { value: 0 };
  private readonly clock = { value: 0 };
  private readonly boil = { value: 0 };
  private readonly bubbles = { value: Array.from({ length: BUBBLES }, () => new THREE.Vector4(0, 0, 1, 0)) };
  private readonly flap = { value: 0 };
  private readonly birds: THREE.InstancedMesh;
  /** Every crystal: when it comes up, and where. In the order they come. */
  private readonly grown: { t: number; x: number; y: number; z: number; size: number }[] = [];
  private next = 0;
  /** One at a time is enough to hear. */
  private heard = 0;
  private readonly slab: THREE.Mesh;

  constructor(private readonly world: WorldBuilder) {
    const { root } = this;
    root.position.copy(AT);
    root.visible = false;
    root.add(this.ground(), this.water(), ...this.plants(), this.crystals());
    root.add((this.birds = this.flock()));
    root.add((this.slab = this.shutter()));
    world.scene.add(root);
  }

  /* ---------- what is there ---------- */
  private ground() {
    const pos: number[] = [],
      idx: number[] = [],
      rings = 92,
      around = 132,
      at = (i: number) => (i < 40 ? i * 1.15 : 46 + ((1.075 ** (i - 40) - 1) / 0.075) * 1.3);
    // in rings round the pool, close together where the lens goes
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j < around; j++) {
        const a = (j / around) * TAU,
          x = Math.cos(a) * at(i),
          z = -14 + Math.sin(a) * at(i);
        pos.push(x, sand(x, z), z);
        if (!i) continue;
        const o = i * around + j,
          n = i * around + ((j + 1) % around);
        idx.push(o, o - around, n, n, o - around, n - around);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = this.earth(),
      floor = new THREE.Mesh(this.plain(g), m),
      b = new GeoBatch(seeded(2201)),
      tones = [0xffffff, 0xe9dccb, 0xf6ead8].map(c => new THREE.Color(c)),
      all = new THREE.Group();
    // table mountains a long way off, and a few stones on the bank
    b.crisp = 34;
    for (const [x, z, r, h] of [[-190, -330, 46, 92], [-262, -300, 34, 64], [-70, -470, 40, 78], [118, -420, 52, 104], [205, -350, 38, 70], [330, -240, 50, 88], [-360, -150, 44, 84]] as const)
      stack(b, x, z, -10, h, [r * 1.5, r * 1.15, r * 1.02, r, r * 0.95], tones, tones[2], 60 + Math.round(x));
    const rock = b.build();
    for (const o of [floor, new THREE.Mesh(this.plain(rock), m)]) {
      o.castShadow = o !== floor;
      o.receiveShadow = true;
      all.add(o);
    }
    const lumps = [boulder(2202, 9, 3), boulder(2203, 8, 3)];
    for (const [i, [x, z, s]] of ([[-11.5, -7.2, 2.1], [-14, -9.5, 1.2], [13.5, -13, 1.7], [22, -20.5, 2.6], [-23, -20, 1.9], [-6.2, -3.6, 0.6], [17, -14.4, 0.8], [9, 6, 1.4], [-13, 16, 2.4], [16, 28, 2]] as const).entries()) {
      const o = new THREE.Mesh(this.plain(lumps[i % 2]), m);
      // it is painted by where its corners are, so they are moved and not the stone
      o.geometry = lumps[i % 2].clone().applyMatrix4(M(x, sand(x, z) + s * 0.25, z, i, i * 2, 0, s, s * 0.7, s));
      this.plain(o.geometry);
      o.castShadow = o.receiveShadow = true;
      all.add(o);
    }
    return all;
  }
  /** Readies a shape for the desert's own material. */
  private plain(g: THREE.BufferGeometry) {
    const n = g.attributes.position.count;
    g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  }
  /** The desert's sand and rock, with the void creeping over it. */
  private earth() {
    const m = desertMaterial(() => Array.from({ length: MOUNDS }, () => new THREE.Vector4(0, 0, 1, 0))),
      was = m.onBeforeCompile,
      blobs = Array.from({ length: 16 }, (_, i) => (WET[i] ? V(...WET[i]) : V(1e6, 1e6, 1)));
    m.onBeforeCompile = (s, r) => {
      was.call(m, s, r);
      Object.assign(s.uniforms, { uBlobs: { value: blobs }, uPools: { value: V(0, -30, 50) }, uFill: { value: 1 }, uGreen: { value: Array.from({ length: 6 }, () => V()) }, uGrown: { value: V(0, -30, 400) }, uFront: this.front });
      s.fragmentShader = s.fragmentShader
        .replace('/** Smooth noise', `${GL_TAKEN}\n/** Smooth noise`)
        .replace(
          'diffuseColor.rgb = mix(rock, sand, isSand) * vColor.rgb;',
          `diffuseColor.rgb = mix(rock, sand, isSand) * vColor.rgb;
          vec3 burnt = vec3(0.);
          float took = taken(flat2);
          if (took > -4. && uFront > 0.) {
            float n = vn(flat2 * .5) * .55 + vn(flat2 * 1.7) * .3 + vn(flat2 * 5.1) * .15, reach = 3. + uFront * .05;
            float lies = took + (n - .5) * reach * 1.6;
            // the ground cracks, and what is under it shows
            float w1 = vn(flat2 * .19 + 1.4 * vn(flat2 * .43)) - .5, w2 = vn(flat2 * .62 + 5. + vn(flat2 * 1.3)) - .5, px = length(fwidth(flat2)) * .7;
            w1 = abs(w1) / max(length(vec2(dFdx(w1), dFdy(w1))), 1e-5) * px; w2 = abs(w2) / max(length(vec2(dFdx(w2), dFdy(w2))), 1e-5) * px; // in metres, or a flat spot would be one wide blot
            float vein = smoothstep(.10 + far * .004, .0, w1) + .7 * smoothstep(.05 + far * .001, .0, w2) * close;
            float in1 = smoothstep(0., .5 + reach * .25, lies);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.008, .007, .036) * (.5 + 1.2 * n), in1 * .96);
            burnt = in1 * vec3(.010, .004, .034) + in1 * vein * vec3(.95, .16, 1.9) * (.7 + .5 * sin(uTime * 3. - took * .5)) + vec3(.55, .18, 2.) * exp(-lies * lies / (.02 * reach * reach)) * 1.2;
          }`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += burnt;');
    };
    m.customProgramCacheKey = () => 'shore';
    return m;
  }
  private water() {
    const pos: number[] = [],
      idx: number[] = [],
      rings = 78,
      around = 132;
    for (let i = 0; i <= rings; i++)
      for (let j = 0; j < around; j++) {
        const a = (j / around) * TAU,
          r = i < 50 ? i * 0.34 : 17 + (i - 50) * 1.35;
        pos.push(EYE.x + Math.cos(a) * r, 0, EYE.z + Math.sin(a) * r);
        if (!i) continue;
        const o = i * around + j,
          n = i * around + ((j + 1) % around);
        idx.push(o, o - around, n, n, o - around, n - around);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3));
    g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, envMapIntensity: 1.4, transparent: true }),
      blobs = WET.map(b => V(...b)),
      lift = `
        uniform vec4 uBub[${BUBBLES}]; uniform float uBoil, uTime;
        /** How high the water stands: bubbles with skin over them, and all of it heaving where it comes up. */
        float lift(vec2 p){
          float h = 0.; vec2 e = p - vec2(${EYE.x.toFixed(1)}, ${EYE.z.toFixed(1)}); float d = length(e);
          for (int i = 0; i < ${BUBBLES}; i++) { vec4 b = uBub[i]; vec2 q = (p - b.xy) / b.z; float k = dot(q, q); k = max(0., 1. - k * k * .8 - k * .2); h = max(h, k * sqrt(k) * b.z * b.w); }
          float in1 = exp(-d * d * .016);
          h += uBoil * in1 * (.28 * sin(e.x * 1.7 + uTime * 5.) * sin(e.y * 1.5 - uTime * 4.3) + .16 * sin(e.x * 3.9 - uTime * 8. + e.y * 2.1) + .35);
          return h + uBoil * .11 * sin(d * 1.5 - uTime * 7.) * exp(-d * .07);
        }`;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uSwash: SWASH, uTime: TIME, uBub: this.bubbles, uBoil: this.boil, uFront: this.front, uWet: { value: blobs } });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vAt; ${lift}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += lift(position.xz); vAt = position;');
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uSwash; uniform vec3 uWet[${WET.length}]; varying vec3 vAt; vec3 wave; ${lift} ${GL_NOISE} ${GL_VOID} ${GL_TAKEN}
          float edgeAt(vec2 p){
            float q = 1e-9;
            for (int i = 0; i < ${WET.length}; i++) q += exp((uWet[i].z - distance(p, uWet[i].xy)) / ${SOFT.toFixed(1)});
            return -${SOFT.toFixed(1)} * log(q) + 1.9 * sin(p.x * .13 + 1.7 * sin(p.y * .07)) + 1.1 * sin(p.y * .23 + p.x * .05);
          }`,
        )
        .replace(
          '#include <color_fragment>',
          `vec2 w = vAt.xz; float deep = min(-edgeAt(w) * .42, 6.), t = uTime;
          if (deep < 0.) discard;
          vec4 A = texture2D(uSwash, w / 23. + vec2(t * .012, t * .009)), B = texture2D(uSwash, w.yx / 8.3 + vec2(-t * .021, t * .017)), C = texture2D(uSwash, w / 71. - vec2(t * .004, 0.));
          float calm = smoothstep(.35, .7, C.r), far = exp(-length(vViewPosition) * .006), eps = .09, h0 = lift(w);
          vec2 lean = ((A.ba - .5) * .34 + (B.ab - .5) * .26) * (.35 + .65 * calm) * (.25 + .75 * far);
          lean -= vec2(lift(w + vec2(eps, 0.)) - h0, lift(w + vec2(0., eps)) - h0) / eps * .9;
          wave = normalize(vec3(lean.x, 1., lean.y));
          float k = 1. - exp(-deep * .36);
          vec3 c = mix(vec3(.36, .70, .62), vec3(.04, .46, .56), smoothstep(0., .55, k)); c = mix(c, vec3(.008, .20, .36), smoothstep(.55, 1., k));
          c = mix(c, vec3(.34, .80, .84), clamp(h0 * .75, 0., .6)); // light gets through what stands up out of it
          c *= .8 + .4 * B.r;
          c += vec3(.25, .32, .24) * pow(A.g, 3.) * (1. - k) * .8;
          float lap = smoothstep(.55 + .25 * sin(t * .9 + C.r * 9.), 0., deep), foam = max(lap * smoothstep(.25, .6, A.r + B.g * .4), smoothstep(.12, .5, uBoil * exp(-dot(w - vec2(0., ${EYE.z.toFixed(1)}), w - vec2(0., ${EYE.z.toFixed(1)})) * .03) * (B.g + A.g * .4)) * .8);
          // the void in it: it runs out in curls, thin as oil at its edge, and a long way down inside
          vec2 e = w - vec2(${EYE.x.toFixed(1)}, ${EYE.z.toFixed(1)}); float d = length(e), turn = 2.6 / (1. + d * .16) + t * .5 / (1. + d * .12), cs = cos(turn), sn = sin(turn);
          vec2 q = mat2(cs, sn, -sn, cs) * e;
          float curl = fbm(q * .19 + 3.) + .35 * (fbm(q * .55 - t * .12) - .5), took = taken(w) + (curl - .5) * (5. + uFront * .45);
          float in1 = uFront > 0. ? smoothstep(0., .7, took) : 0.;
          // metres to its edge: it is a line, however fast or slowly it runs out there
          float line = took / max(length(vec2(dFdx(took), dFdy(took))), 1e-4) * length(fwidth(w)) * .7;
          vec3 burnt = vec3(0.);
          if (in1 > 0. || took > -3.) {
            vec3 v = normalize((vec4(-vViewPosition, 0.) * viewMatrix).xyz), r = refract(v, wave, .75);
            float oil = clamp(dot(-v, wave), 0., 1.), film = curl * 5. + oil * 3.4 + h0 * 1.2 + t * .25;
            vec3 sheen = .5 + .5 * cos(6.2832 * (film * .5 + vec3(.0, .28, .55)));
            sheen = mix(sheen, vec3(.35, .12, .9), .45) * (.01 + .20 * pow(1. - oil, 3.));
            float vein = smoothstep(.012, .0, abs(fbm(q * .30 + curl * 1.1 + 7.) - .5)) + .35 * smoothstep(.012, .0, abs(fbm(q * .75 - t * .1) - .5));
            burnt = in1 * (voidSky(r, w * .015, t) * .55 + sheen + vein * vec3(1.15, .10, .95) * (.6 + .4 * sin(t * 4. - d * .8))) + (uFront > 0. ? vec3(.7, .24, 2.3) * (exp(-line * line * 60.) + .25 * exp(-abs(line) * 2.4)) : vec3(0.));
          }
          c = mix(c, vec3(.004, .003, .012), in1); foam *= 1. - in1;
          diffuseColor.rgb = mix(c, vec3(.93, .96, .95), foam);
          diffuseColor.a = max(max(smoothstep(0., .55, deep) * mix(.62, .97, k), foam), in1 * smoothstep(0., .3, deep));`,
        )
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += burnt;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .8, foam);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz);');
    };
    const o = new THREE.Mesh(g, m);
    o.receiveShadow = true;
    o.renderOrder = 1;
    o.frustumCulled = false;
    return o;
  }
  /** What grows, which goes black and shrinks together as the void gets to it. `wind` is how far the wind bends it, by its height. */
  private living(m: THREE.MeshStandardMaterial, wind: number, shrink: number) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: TIME, uGust: GUST, uFront: this.front });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime, uGust; varying float vTook; ${GL_TAKEN}`).replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; vec3 root = instanceMatrix[3].xyz;
        vTook = uFront > 0. ? taken(root.xz) - position.y * .25 : -99.;
        float ill = smoothstep(0., 6., vTook), ph = root.x * .11 + root.z * .08;
        transformed.xz += vec2(.75, .66) * max(0., position.y) * ${wind.toFixed(3)} * (1. + sin(uTime * 1.9 + ph) + .4 * sin(uTime * 5.3 + ph * 4.) + ill * 1.5 * sin(uTime * 21. + ph * 9.));
        transformed *= vec3(1. - ill * ${(shrink * 0.6).toFixed(2)}, 1. - ill * ${shrink.toFixed(2)}, 1. - ill * ${(shrink * 0.6).toFixed(2)});`,
      );
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTook;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat ill = smoothstep(-.5, 2., vTook); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.022, .012, .05), ill * .95);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = totalEmissiveRadiance * (1. - ill) + vec3(.7, .22, 2.2) * exp(-vTook * vTook * .35) * .3;');
    };
    m.customProgramCacheKey = () => `shore${wind}${shrink}`;
    return m;
  }
  private plants() {
    const out: THREE.Object3D[] = [],
      q = seeded(2210),
      put = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shade: boolean) => {
        const o = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach((m, i) => o.setMatrixAt(i, m));
        o.frustumCulled = false;
        o.castShadow = shade;
        o.receiveShadow = true;
        out.push(o);
      },
      stand = (x: number, z: number, size: number, turn = q() * TAU, tip = 0.12) => M(x, sand(x, z) - 0.15, z, (q() - 0.5) * tip, turn, (q() - 0.5) * tip, size, size, size),
      [wood, leaf] = datePalm(seeded(9)),
      [bark, frond] = palmMaterials() as THREE.MeshStandardMaterial[],
      // in groups on either side of the picture, and across the water
      palms = ([[-15.5, -3.5, 1.05, 0.3], [-19.5, -8, 1.3, 1.2], [-24, -4, 0.95, 2.4], [19, -11, 1.25, 3.2], [24, -7, 1.02, 4.1], [27, -14.5, 1.4, 2.7], [-36, -24, 1.35, 5], [-41, -31, 1.1, 0.6], [-14, -46, 1.2, 1.4], [-20, -50, 1.45, 2.1], [-9, -58, 1.15, 0.2], [18, -56, 1.3, 3.6], [25, -60, 1.5, 4.4], [43, -40, 1.25, 1.9], [47, -47, 1.05, 5.4]] as const).map(([x, z, s, a]) => stand(x, z, s, a));
    put(wood, this.living(bark, 0, 0.12), palms, true);
    frond.color.setRGB(1.5, 1.8, 1.25); // the sun is behind them and comes through
    put(leaf, this.living(frond, 0.0035, 0.2), palms, true);
    const kinds = [
        { geo: blades(1310, 26, 1.5, [1.7, 3.9], 0.055, [0.2, 0.5, 0.24], (b, p) => void b.add(cyl(0.12, 0.12, 0.8, 6), M(p.x, p.y - 0.2, p.z), 0x5a3517)), n: 46, lo: -1.7, hi: 0.9, size: [0.75, 1.25] },
        { geo: blades(1312, 34, 1.9, [0.5, 1.4], 0.07, [0.23, 0.6, 0.27]), n: 190, lo: 0.4, hi: 17, size: [0.7, 1.4] },
        { geo: blades(1314, 24, 1.6, [0.4, 1.1], 0.06, [0.24, 0.55, 0.25], bloom([0xffc93a, 0xfff3d6, 0xf59a2c], 0.2)), n: 60, lo: 1.2, hi: 15, size: [0.8, 1.4] },
        { geo: blades(1316, 24, 1.6, [0.4, 1], 0.06, [0.26, 0.5, 0.25], bloom([0x6f8dff, 0xe9ecff, 0x4a5fe0], 0.19)), n: 60, lo: 1.2, hi: 13, size: [0.8, 1.4] },
      ] as const,
      grass = this.living(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, envMapIntensity: 0.6, emissive: 0x1c300a, emissiveIntensity: 0.5 }), 0.05, 0.55);
    for (const d of kinds) {
      const list: THREE.Matrix4[] = [];
      for (let i = 0; i < d.n * 60 && list.length < d.n; i++) {
        const x = (q() - 0.5) * 110,
          z = 12 - q() * 78,
          e = edge(x, z);
        if (e < d.lo || e > lerp(d.lo, d.hi, q() ** 1.5) || (Math.abs(x) < 6.5 && z > -9)) continue; // the lens stands there
        if (Math.sin(x * 0.21 + d.n) + Math.sin(z * 0.26 + d.n) < -0.35) continue;
        list.push(stand(x, z, lerp(d.size[0], d.size[1], q())));
      }
      // and some that the lens looks out between
      if (d.lo < 0) for (const [x, z, s] of [[-5.4, -3.2, 0.95], [-7.6, -4.6, 1.15], [6.9, -5.2, 1.05], [9.2, -7, 1.2]] as const) list.push(stand(x, z, s));
      put(d.geo, grass, list, false);
    }
    // lily pads, each with a piece out of it, and some with a white flower
    const b = new GeoBatch(seeded(2221), 0),
      c = new THREE.Color();
    for (let j = 0; j < 14; j++) {
      const [u, v] = [j, j + 1].map(k => 0.25 + (k / 14) * (TAU - 0.5));
      c.setHSL(0.27 + (j % 2) * 0.02, 0.55, 0.15 + (j % 2) * 0.04);
      b.tri(V(0, 0.03), V(Math.cos(v), 0.06, Math.sin(v)), V(Math.cos(u), 0.06, Math.sin(u)), c);
    }
    const pad = b.build();
    for (const [rows, h, r] of [[0, 0.36, 0.42], [1, 0.5, 0.3], [2, 0.56, 0.16]] as const)
      for (let j = 0; j < 9; j++) {
        const u = (j / 9) * TAU + rows * 0.35,
          at = (k: number, up: number, out: number) => V(Math.cos(u + k) * out, up, Math.sin(u + k) * out);
        c.set(rows > 1 ? 0xffe9b0 : 0xf6f1ea);
        b.tri(at(-0.32, 0.1, 0.1), at(0, h, r), at(0.32, 0.1, 0.1), c);
      }
    const float = this.living(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.04 }), 0, 0.5),
      at = [[-2.9, -5.6, 0.75], [-4.3, -6.4, 0.95], [-3.4, -7.5, 0.7], [4.4, -7.2, 0.9], [5.7, -8.1, 0.7], [-6.4, -8.8, 1], [6.6, -10, 1.05], [-9.4, -11, 0.9], [9.6, -12, 1.1], [-12, -15, 1.2], [13, -17, 1.2]] as const,
      lily = b.build();
    for (const flower of [false, true]) put(flower ? lily : pad, float, at.filter((_, i) => (i % 3 === 1) === flower).map(([x, z, s]) => M(x, 0.02, z, 0, q() * TAU, 0, s, s, s)), false);
    return out;
  }
  /** They sit on the water, and are the first to know. */
  private flock() {
    const o = new THREE.InstancedMesh(...bird(this.flap), 7);
    o.frustumCulled = false;
    return o;
  }

  /* ---------- the crystals ---------- */
  private crystals() {
    const q = seeded(2230),
      geo = gem(2.3, 6, 31, 0).translate(0, 1.35, 0),
      list: { m: THREE.Matrix4; t: number }[] = [],
      up = V(0, 1),
      grow = (x: number, z: number, size: number, lean: number, late = 0) => {
        const dx = x - EYE.x,
          dz = z - EYE.z,
          r = Math.hypot(dx, dz) || 1,
          // none comes up through the lens: those in its way come after it has gone by
          t = Math.max(when(r / tongue(Math.atan2(dz, dx))), Math.abs(x) < 3.2 + size * 1.5 && dz > 8 ? left(r + 4 + size * 2.6) : 0) + late,
          y = Math.max(sand(x, z), -0.5) - size * 0.2;
        // they lean the way it is going
        _q.set((dx / r) * lean + (q() - 0.5) * 0.7, 1, (dz / r) * lean + (q() - 0.5) * 0.7).normalize();
        list.push({ m: new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromUnitVectors(up, _q).multiply(new THREE.Quaternion().setFromAxisAngle(up, q() * TAU)), V(size * (0.55 + q() * 0.3), size * (0.9 + q() * 0.6), size * (0.55 + q() * 0.3))), t });
        this.grown.push({ t, x, y, z, size });
      };
    // all along the edge of the water
    for (let i = 0; i < 5200 && list.length < 210; i++) {
      const x = (q() - 0.5) * 100,
        z = -30 + (q() - 0.5) * 70,
        e = edge(x, z);
      if (e > -1.4 && e < 2.6 && (Math.abs(x) > 2.6 || z < -12)) grow(x, z, 0.5 + q() ** 2 * 2.3, 0.55, q() * 0.15);
    }
    // in streams over the sand, bigger the further they have come. One runs straight at the lens, and it goes back between two more
    for (const [a, wide, many] of [[90, 7, 110], [66, 9, 70], [114, 9, 70], [45, 10, 44], [135, 10, 44], [20, 14, 40], [160, 14, 40], [205, 16, 34], [250, 18, 34], [292, 18, 34], [335, 16, 34]] as const)
      for (let i = 0; i < many; i++) {
        const u = (i + q()) / many,
          far = 16 + 116 * u ** 1.4,
          k = (a / 180) * Math.PI + Math.sin(far * 0.05 + a) * 0.1,
          side = (q() - 0.5) * wide * (0.6 + u * 1.4),
          x = EYE.x + Math.cos(k) * far - Math.sin(k) * side,
          z = EYE.z + Math.sin(k) * far + Math.cos(k) * side;
        if (edge(x, z) < 1) continue;
        const thin = a === 90 ? 0.55 : 1; // what comes up behind the lens must not hide the rest
        grow(x, z, (0.7 + q() ** 1.6 * 2.1) * (1 + far * 0.012) * thin, 0.9, q() * 0.1);
      }
    // and at the last whole hills of it, against the sky
    for (let i = 0; i < 34; i++) {
      const a = Math.PI + q() * Math.PI,
        far = 50 + q() * 45;
      grow(Math.cos(a) * far, EYE.z + Math.sin(a) * far, 5 + q() ** 2 * 15, 0.35, q() * 0.3);
    }
    const mat = this.stone(),
      born = new Float32Array(list.length);
    mat.uniforms.uNow = this.clock;
    mat.vertexShader = 'attribute float aBorn; uniform float uNow;\n' + mat.vertexShader.replace(
      'vec4 p = vec4(position, 1.);',
      `vec4 p = vec4(position, 1.);
      float up = clamp((uNow - aBorn) / .34, 0., 1.);
      p.xyz *= up <= 0. ? 0. : 1. - pow(1. - up, 3.) * cos(up * 6.5); // a little too far, and back`,
    );
    const o = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((c, i) => {
      o.setMatrixAt(i, c.m);
      born[i] = c.t;
    });
    geo.setAttribute('aBorn', new THREE.InstancedBufferAttribute(born, 1));
    o.frustumCulled = false;
    this.grown.sort((a, b) => a.t - b.t);
    return o;
  }
  /** The void's own crystal, darker than elsewhere because it stands in the sun here, and with the sun on it. It is worked out from where it is in
      this place and not in the world: so far out, what a facet's tilt is read from would be too coarse. */
  private stone() {
    const m = gemMaterial();
    m.uniforms.uTint.value.setRGB(0.3, 0.13, 0.92);
    m.uniforms.uAir = this.air;
    m.vertexShader = m.vertexShader.replace('vW = w.xyz;', `vW = w.xyz - vec3(${AT.toArray().map(v => v.toFixed(1)).join(',')});`);
    m.fragmentShader = m.fragmentShader
      .replace('void main(){', 'uniform vec4 uAir;\nvoid main(){')
      .replaceAll('cameraPosition', `(cameraPosition - vec3(${AT.toArray().map(v => v.toFixed(1)).join(',')}))`)
      .replace(
        'gl_FragColor = vec4(c, 1.);',
        `if (dot(n, v) > 0.) n = -n;
        vec3 sun = vec3(${SUN.toArray().map(v => v.toFixed(3)).join(',')}); float lit = max(0., dot(n, sun));
        c = c * (.42 + .75 * lit) + vec3(1.5, 1.05, .6) * pow(max(0., dot(reflect(v, n), sun)), 24.) * uAir.a;
        c = mix(uAir.rgb, c, exp(-distance(vW, cameraPosition - vec3(${AT.toArray().map(v => v.toFixed(1)).join(',')})) * .0026));
        gl_FragColor = vec4(c, 1.);`,
      );
    return m;
  }
  /** What the air does to things far off, and how much sun there still is. */
  private readonly air = { value: new THREE.Vector4(0.86, 0.72, 0.5, 1) };
  /** The last one, which comes up in front of the lens and shuts the picture. */
  private shutter() {
    const o = new THREE.Mesh(gem(2.4, 5, 44, 2), this.stone());
    o.frustumCulled = false;
    return o;
  }

  /* ---------- every frame ---------- */
  show(on: boolean) {
    this.root.visible = on;
    this.next = this.heard = 0;
    this.world.desert(on);
    if (on) {
      this.world.dome.visible = true;
      this.world.cavern(0, 1);
      this.world.sun.shadow.autoUpdate = true;
    }
  }
  /** `t` is all it goes by. `dt` is only for what flies off. */
  run(t: number, dt: number, game: GameManager) {
    const { fx, audio } = game,
      past = (at: number) => t >= at && t - dt < at && dt > 0;
    if (t <= dt && dt) audio.evening(SHORE.taint + 0.6);
    if (past(SHORE.stir - 0.2)) audio.brew(SHORE.brim - SHORE.stir + 0.6);
    if (past(SHORE.taint)) audio.warp(SHORE.brim - SHORE.taint + 0.4);
    if (past(SHORE.brim - 0.2)) audio.chase(SHORE.shut - SHORE.brim + 0.2);
    if (past(SHORE.shut)) audio.shutOut();
    // the ground shakes as it gives way
    if (t > SHORE.brim) game.rig.hold(0.3 + 0.2 * smooth(SHORE.brim, SHORE.shut, t));
    if (past(SHORE.shut)) game.rig.shake(0.9);
    const
      R = (this.front.value = front(t));
    this.clock.value = t;
    this.boil.value = smooth(SHORE.stir, SHORE.taint + 0.5, t) * (1 - 0.45 * smooth(SHORE.brim, SHORE.brim + 1.5, t));
    this.air.value.w = 1 - 0.8 * smooth(SHORE.brim + 0.7, SHORE.end, t);
    GUST.value = 0.12 + 0.9 * smooth(SHORE.brim, SHORE.end, t);
    // the storm that hangs over the desert from now on comes with it
    this.world.cavern(0, 1 - 0.85 * smooth(SHORE.brim + 0.7, SHORE.end, t));
    // no light but the sun's own and the sky's. It keeps a map, though: without one every surface would need another shader
    this.world.scene.environment = this.world.env[0];
    this.world.scene.environmentIntensity = 0;
    // each bubble swells, bursts, and comes again somewhere else
    this.bubbles.value.forEach((b, i) => {
      const long = 0.42 + hash2(i, 3) * 0.5,
        from = SHORE.stir + hash2(i, 5) * 1.3,
        n = Math.floor((t - from) / long),
        k = (t - from) / long - n;
      if (t < from) return void (b.w = 0);
      const a = hash2(i, n + 11) * TAU,
        far = Math.sqrt(hash2(i, n + 17)) * lerp(3, 10, smooth(SHORE.stir, SHORE.brim, t));
      b.set(EYE.x + Math.cos(a) * far, EYE.z - 1.5 + Math.sin(a) * far * 0.75, lerp(0.4, 2.1, hash2(i, n + 23) ** 1.4) * lerp(0.6, 1.2, smooth(SHORE.stir, SHORE.brim, t)) * (0.5 + 0.5 * k), smooth(0, 0.75, k) * 0.85 * smooth(1, 0.93, k));
      if (k * long + 1e-6 < dt && n > 0) this.pop(game, b.x, b.y, b.z, R > far);
    });
    // where they come up they throw the sand about
    for (let i = 0; this.next < this.grown.length && this.grown[this.next].t <= t; this.next++) {
      const c = this.grown[this.next];
      if (!dt || ++i > 7) continue;
      if (this.heard < t) {
        this.heard = t + 0.055;
        const away = Math.hypot(c.x, c.z + 4 - flight(t) + 12.9);
        audio.sprout(c.size, clamp(14 / (away + 6), 0.12, 1), clamp(c.x / (6 + away), -0.8, 0.8));
      }
      const [x, y, z] = [AT.x + c.x, AT.y + c.y + 0.4, AT.z + c.z];
      for (let j = 0; j < 3; j++) fx.puff(x, y, z, rand(-3, 3), rand(2, 7), rand(-3, 3), rand(0.5, 1.1), rand(0.8, 1.8) * c.size, 0.62, 0.45, 0.3);
      for (let j = 0; j < 2; j++) fx.shard(x, y, z, rand(-7, 7), rand(5, 14), rand(-7, 7), rand(0.6, 1.2), rand(0.1, 0.3) * c.size, 0.4, 0.2, 1);
    }
    // the birds are gone before anything is to be seen
    const fled = Math.max(0, t - SHORE.stir - 0.25);
    this.flap.value = t * 13;
    for (let i = 0; i < 7; i++) {
      const go = Math.max(0, fled - i * 0.09),
        a = -0.75 + i * 0.13;
      this.birds.setMatrixAt(i, M(-9 + i * 2.3 + Math.sin(i * 5) * 1.6 + Math.sin(a) * go * 15, 0.35 + go ** 1.25 * 5.2, -31 - Math.sin(i * 3) * 4 - Math.cos(a) * go * 15, 0, -a, 0, go ? 0.62 : 0.001, 0.62, 0.62));
    }
    this.birds.instanceMatrix.needsUpdate = true;
    // and the last crystal
    this.lens(t, _p, _q, 1);
    const k = smooth(SHORE.shut - 0.12, SHORE.end - 0.05, t);
    this.slab.visible = k > 0;
    _q.sub(_p).setLength(7);
    this.slab.position.copy(_p).sub(AT).add(_q).add(V(0.6, lerp(-19, -1.5, k), 0));
    this.slab.rotation.set(0.12, 0.5, -0.1);
    this.slab.scale.set(6.4, 8.4, 6.4);
  }
  private pop(game: GameManager, x: number, z: number, r: number, foul: boolean) {
    const { fx } = game;
    game.audio.plop(r, clamp(x / 9, -0.7, 0.7));
    for (let i = 0; i < 5 + r * 6; i++) {
      const a = rand(TAU),
        out = rand(0.4, 2.6) * r;
      if (foul) fx.spark(AT.x + x + Math.cos(a) * r * 0.7, AT.y + 0.3, AT.z + z + Math.sin(a) * r * 0.7, Math.cos(a) * out, rand(3, 7.5), Math.sin(a) * out, rand(0.5, 1), rand(0.05, 0.13), 1.2, 0.3, 2.6, 12, 0.6);
      else fx.spark(AT.x + x + Math.cos(a) * r * 0.7, AT.y + 0.3, AT.z + z + Math.sin(a) * r * 0.7, Math.cos(a) * out, rand(2.5, 6), Math.sin(a) * out, rand(0.4, 0.8), rand(0.04, 0.1), 0.8, 1.05, 1.1, 12, 0.6);
    }
  }
  /** Low over the water, in among the reeds; it leans in to see, and then goes back faster and faster with the crystals after it. */
  lens(t: number, eye: THREE.Vector3, look: THREE.Vector3, wide: number) {
    const tall = smooth(1.1, 0.6, wide),
      drawn = smooth(0, SHORE.brim - 0.3, t),
      flee = Math.max(0, t - SHORE.flee),
      back = flight(t) - 12.9,
      up = smooth(0, 2.6, flee);
    eye.set((2.6 - 3.4 * drawn) * (1 - 0.7 * tall) + 0.8 * Math.sin(t * 0.7) + Math.sin(back * 0.04) * 1.2, 1.15 + 0.5 * drawn + 4.6 * up, -0.4 - 2.2 * tall - (3.2 - 2.2 * tall) * drawn + back);
    eye.x += 0.05 * Math.sin(t * 2.9) + 0.03 * Math.sin(t * 7.3);
    eye.y += 0.04 * Math.sin(t * 3.7 + 1) + 0.02 * Math.sin(t * 8.1);
    // first over the water to the dunes and the sky, then at what is the matter in it
    const to = smooth(SHORE.stir - 0.2, SHORE.taint + 0.4, t) * (1 - 0.75 * smooth(0, 1.6, flee));
    look.set(lerp(-5 - 13 * tall, 0, to), lerp(6.4, 0.2, to) + tall * 1.2 * (1 - to), lerp(-44, -20, to));
    eye.add(AT);
    look.add(AT);
    return { left: 1, fov: lerp(lerp(50, 62, up), lerp(66, 76, up), tall) };
  }
}
