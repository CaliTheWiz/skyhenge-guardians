/* SKYHENGE GUARDIANS / oasis.ts
   The hollow between where you arrive in the desert and the line. A horseshoe of rock stands round it, with ledges, basins and a flat rock in the middle, all
   of it bone dry while the storm blows. Once the desert is free the springs in the rock run again: the water comes down from ledge to ledge and fills the pools
   (pools.ts says where all of that is), and it goes green, outward from the middle: one number, `reach`, says how far that has got, and the ground, the palms,
   the reeds and the lilies all go by it. */
import * as THREE from 'three';
import { TAU, clamp, damp, fbm, lerp, rand, seeded, smooth } from './config';
import { Daybreak } from './daybreak';
import { FRONT, GROWN } from './desert';
import { GL_PART, GL_TRACK, GL_WASH, PATH, TRACK, WASH } from './furrows';
import { PALM, datePalm, palmMaterials } from './flora';
import { HULL, LAKE } from './gorge';
import { BRIDGE, FALLS, FILL, GL_POOLS, ISLE, LAID, POOLS, WATER, crag, edgeOf, level, shore, spot } from './pools';
import { boulder } from './stones';
import { GUST, TIME } from './textures';
import { SWASH } from './water';
import { GeoBatch, M, cyl } from './world';
import { Critters } from './critters';
import { trodden } from './scorpionday';
import type { AudioEngine } from './audio';
import type { Furrows } from './furrows';
import type { PlayerSkiff } from './entities';
import type { Gorge } from './gorge';
import type { Strata } from './strata';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far out from the middle it can be green in the end. */
const WIDE = 260;
/** Seconds, from when the light breaks through: the water comes down, the pools fill, and it goes green, each before the last is over. */
const POUR = [0.3, 3.6],
  RISE = [1.5, 5.6],
  GROW = [2.2, 7.6],
  ALL = 9;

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
    Object.assign(s.uniforms, WASH, { uTime: TIME });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uReach; ${s.vertexShader.includes('float uTime') ? '' : 'uniform float uTime;'} ${GL_WASH}`).replace(
      '#include <project_vertex>',
      `#ifdef USE_INSTANCING
        vec3 root = ${crown ? `position.y > 4.6 ? vec3(${PALM.toArray().map(v => v.toFixed(2)).join(',')}) : vec3(0.)` : 'vec3(0.)'};
        float late = fract(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .11), up = clamp((uReach.z - distance(instanceMatrix[3].xz, uReach.xy)) / 46. - late * .5, 0., 1.);
        transformed = root + (transformed - root) * (up < 1. ? 1. - pow(1. - up, 3.) * cos(up * 7.) : 1.); // a little too far, and back
        transformed += washed(instanceMatrix, max(0., position.y - ${crown ? '4.' : '0.'}) * ${crown ? '.42' : '.62'}, uTime); // and out of the way of a ship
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

/** What the water of a pool is drawn with, whichever it is: poolAt cuts it to shape. `foot`: how high the lowest at the oasis lies. */
export const lakeMaterial = (foot: { value: number }) => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.07, metalness: 0, envMapIntensity: 1.5, transparent: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { ...POOLS, ...TRACK, uSwash: SWASH, uTime: TIME, uFoot: foot });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', 'vec3 transformed = position; vAt = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uSwash; uniform float uTime, uFoot; varying vec3 vAt; vec3 wave; ${GL_POOLS} ${GL_TRACK}`)
      .replace(
        '#include <color_fragment>',
        `vec4 pool = poolAt(vAt.xz);
        // the high ones are full first, and run over into the ones below
        float full = smoothstep(0., 1., gFill * 1.7 - .7 * (1. - clamp((vAt.y - uFoot) / 34., 0., 1.))), edge = pool.x + (gWell > 0. ? gLeft : (1. - full) * 26.), deep = min(-edge * .42, 6.), t = uTime, near = pool.y;
        if (deep < 0.) discard;
        vec2 w = vAt.xz;
        vec4 A = texture2D(uSwash, w / 23. + vec2(t * .012, t * .009)), B = texture2D(uSwash, w.yx / 8.3 + vec2(-t * .021, t * .017)), C = texture2D(uSwash, w / 71. - vec2(t * .004, 0.));
        float calm = smoothstep(.35, .7, C.r), far = exp(-length(vViewPosition) * .006);
        vec2 lean = ((A.ba - .5) * .34 + (B.ab - .5) * .26) * (.35 + .65 * calm) * (.25 + .75 * far);
        // rings that go out from where it comes down
        vec2 e = vec2(1.6, 0.), out2 = -vec2(poolAt(w + e.xy).y - poolAt(w - e.xy).y, poolAt(w + e.yx).y - poolAt(w - e.yx).y);
        lean += out2 / max(length(out2), .02) * sin(log(max(near, .004)) * -5. - t * 5.) * smoothstep(.01, .2, near) * .16;
        // and what a ship leaves behind it
        float wake = trackAt(w).g; lean -= vec2(trackAt(w + e.xy).g - trackAt(w - e.xy).g, trackAt(w + e.yx).g - trackAt(w - e.yx).g) * .55;
        wave = normalize(vec3(lean.x, 1., lean.y));
        float k = 1. - exp(-deep * .36);
        vec3 c = mix(vec3(.52, .74, .58), vec3(.05, .50, .50), smoothstep(0., .62, k)); c = mix(c, vec3(.010, .20, .29), smoothstep(.5, .95, k));
        c = mix(c, mix(vec3(.62, .90, .86), vec3(.10, .62, .70), smoothstep(0., .7, k)), pool.z * .8); // paler and bluer over white stone
        c *= .8 + .4 * B.r;
        c += vec3(.25, .30, .20) * pow(A.g, 3.) * (1. - k) * .8; // light caught on the bed
        float lap = smoothstep(.55 + .25 * sin(t * .9 + C.r * 9.), 0., deep), foam = max(lap * smoothstep(.25, .6, A.r + B.g * .4), smoothstep(.16, .62, near) * smoothstep(.28, .62, B.g + A.g * .5 + .3 * near));
        foam = max(foam, smoothstep(.10, .85, wake) * smoothstep(.30, .66, B.g + A.g * .5 + wake * .55));
        diffuseColor.rgb = mix(c, vec3(.93, .96, .95), foam);
        diffuseColor.a = max(smoothstep(0., .55, deep) * mix(.62, .97, k), foam);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .8, foam);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz) * (gl_FrontFacing ? 1. : -1.);');
  };
  m.side = THREE.DoubleSide;
  return m;
};

export class Oasis {
  /** Metres from the middle that it has gone green. */
  reach = 0;
  /** The storm is over, and it is here. */
  on = false;
  /** The flat rock in the middle, on top. */
  readonly mid = V();
  /** How high the lowest water lies. */
  readonly y: number;
  private readonly grown = { value: V(0, 0, 0) };
  private readonly pour = { value: 0 };
  /** Seconds since the light broke through, and all of them once it is over. */
  private t = 0;
  private readonly day = new Daybreak();
  /** The falls whose water is down. */
  private readonly landed = new Set<number>();
  private readonly foot = { value: 0 };
  private moteT = 0;
  /** Everything that is not to be drawn while it is dry. */
  private readonly green: THREE.Object3D[] = [];
  private readonly birds: THREE.InstancedMesh;
  private readonly critters: Critters;
  /** The fall that the ship is in. */
  private under = -1;
  private readonly flown = { value: 0 };
  private fled = 0;
  /** How far round each flock is. */
  private readonly round = [0, 0, 0];
  private sprayT = 0;

  /** pools.ts has to have worked it all out first. */
  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly fx: VFXPool,
  ) {
    this.y = spot(0, 0, 0, this.mid).y;
    this.mid.y += ISLE.y;
    this.grown.value.set(this.mid.x, this.mid.z, 0);
    this.rock();
    this.bridge();
    this.boulders();
    this.lakes();
    this.falls();
    this.palms();
    this.shore();
    this.birds = this.flock();
    this.critters = new Critters((x, z) => this.ground(x, z), (x, z, pad) => this.kept(x, z, pad), this.mid, fx);
    const life = this.group(this.critters.all);
    this.green.push(life);
    this.add(life, 460);
    this.day.mesh.position.copy(this.mid);
    this.add(this.group(this.day.mesh));
    this.set(false);
  }
  /** Where the ground is there: sand, or the rock on it. */
  private ground(x: number, z: number) {
    const p = _at.set(x, 0, z).sub(this.mid),
      s = LAKE.s - p.z,
      c = { ...this.g.at(s) };
    return c.y + this.g.rise(c, s, p.x, x, z);
  }
  /** How steep it is there: metres up over the next two. */
  private steep(x: number, z: number) {
    const y = this.ground(x, z);
    return Math.max(...[[2, 0], [-2, 0], [0, 2], [0, -2]].map(([a, b]) => Math.abs(this.ground(x + a, z + b) - y)));
  }
  private add(o: THREE.Object3D, reach = 1e4) {
    return this.st.add(o, LAKE.s0, LAKE.s1, reach);
  }
  /** In a group of its own, as what is added to the course is shown and hidden by where the ship is. */
  private group(...o: THREE.Object3D[]) {
    const q = new THREE.Group();
    q.add(...o);
    return q;
  }

  /* ---------- the rock ---------- */
  /** All of the rock that stands on the sand, in three parts. */
  private rock() {
    const { x0, u0, nx, nu, step } = LAID,
      p = V();
    for (const [i0, i1] of [[0, 96], [96, 196], [196, nx - 1]]) {
      const at = new Int32Array(nx * nu).fill(-1),
        pos: number[] = [],
        idx: number[] = [],
        lies = new Uint8Array(nx * nu),
        put = (i: number, j: number) => {
          const o = j * nx + i;
          if (at[o] < 0) {
            spot(x0 + i * step, u0 + j * step, 0, p);
            at[o] = pos.length / 3;
            pos.push(p.x, crag(p.x, p.z), p.z);
          }
          return at[o];
        };
      for (let j = 1; j < nu - 1; j++)
        for (let i = i0; i <= i1; i++) {
          spot(x0 + i * step, u0 + j * step, 0, p);
          const h = crag(p.x, p.z);
          lies[j * nx + i] = +(h > this.y - 4 && h > this.g.sandAt(LAKE.s + u0 + j * step, x0 + i * step) - 1.6);
        }
      for (let j = 1; j < nu - 2; j++)
        for (let i = i0; i < i1; i++) {
          const o = j * nx + i;
          if (!(lies[o] || lies[o + 1] || lies[o + nx] || lies[o + nx + 1])) continue;
          const [a, b, c, d] = [put(i, j), put(i + 1, j), put(i, j + 1), put(i + 1, j + 1)],
            y = (n: number) => pos[n * 3 + 1];
          // split along the shorter way, or a cliff that runs at a slant has teeth
          if (Math.abs(y(a) - y(d)) < Math.abs(y(b) - y(c))) idx.push(a, b, d, a, d, c);
          else idx.push(a, b, c, b, d, c);
        }
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      q.setIndex(idx);
      q.computeVertexNormals();
      const m = new THREE.Mesh(this.st.plain(q), this.st.rock);
      m.castShadow = m.receiveShadow = true;
      this.add(m);
    }
  }
  /** A bridge of rock at the back that the wind has left standing. */
  private bridge() {
    const { x0, x1, u, under, thick } = BRIDGE,
      n = 34,
      m = 18,
      pos: number[] = [],
      idx: number[] = [],
      p = V(),
      path = (t: number) => {
        const k = 2 * t - 1,
          low = thick * 0.5 * (1 + 0.95 * k * k * k * k);
        return { x: lerp(x0 - 6, x1 + 6, t), y: under + thick * 0.5 - 8.5 * k * k + 1.2 * Math.sin(t * 9), low, wide: 8.5 + 4.5 * k * k };
      };
    for (let i = 0; i <= n; i++) {
      const q = path(i / n);
      for (let j = 0; j <= m; j++) {
        const a = ((j % m) / m) * TAU,
          c = Math.cos(a),
          s = Math.sin(a),
          // squarish, flat on top, and stepped where the beds are
          sq = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.55,
          y = s * q.low * sq * (s > 0 ? 0.86 : 1),
          bed = 0.12 * Math.sin((q.y + y) * 1.5) + 0.34 * (fbm((q.x + c * 9) * 0.11 + 4, (y + s * 5) * 0.16 + c * 3) - 0.5);
        spot(q.x, u + c * q.wide * sq * (1 + bed), q.y + y * (1 + 0.4 * bed), p);
        pos.push(p.x, p.y, p.z);
        if (!i || !j) continue;
        const o = i * (m + 1) + j;
        idx.push(o, o - m - 1, o - 1, o - 1, o - m - 1, o - m - 2);
      }
      if (i % 3 === 1) {
        spot(q.x, u, q.y, p);
        this.g.balls.push({ x: p.x, y: p.y, z: p.z, r: q.low + 1 });
      }
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setIndex(idx);
    q.computeVertexNormals();
    const o = new THREE.Mesh(this.st.plain(q), this.st.rock);
    o.castShadow = o.receiveShadow = true;
    this.add(o);
  }
  /** What has come off the faces, and lies at their feet and in the shallows. */
  private boulders() {
    const q = seeded(1303),
      kinds = [boulder(41, 13, 3), boulder(43, 11, 3), boulder(47, 15, 3)].map(b => this.st.plain(b)),
      sets: THREE.Matrix4[][] = [[], [], []];
    for (let i = 0, n = 0; i < 5000 && n < 150; i++) {
      const { x, z } = this.any(q),
        near = shore(x, z),
        big = n % 7 === 0;
      if (Math.hypot(x - this.mid.x, z - this.mid.z) < ISLE.r + 9 || near < -5 || near > 30) continue;
      const u = LAKE.s - (z - this.mid.z),
        y = this.ground(x, z),
        high = Math.max(...[0, 1, 2, 3].map(k => this.ground(x + Math.cos(k * 1.57) * 9, z + Math.sin(k * 1.57) * 9))) - y;
      if ((high < 5 && q() > 0.2) || high > 22 || this.steep(x, z) > 1.6 || (Math.abs(x - this.mid.x) < 24 && u > LAKE.s + 60) || FALLS.some(f => Math.hypot(f.x - x + this.mid.x, f.u - u + LAKE.s) < f.w * 0.5 + 6)) continue;
      const r = big ? 3 + q() * 2.6 : 0.8 + q() ** 2 * 2.2;
      n++;
      sets[n % 3].push(new THREE.Matrix4().compose(V(x, y + r * 0.25, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(q() * 0.5, q() * TAU, q() * 0.5)), V(r * (0.9 + q() * 0.4), r * (0.7 + q() * 0.3), r)));
      if (r > 2) this.g.rock({ x, z, r: r * 0.9, top: y + r });
    }
    kinds.forEach((geo, i) => {
      const o = new THREE.InstancedMesh(geo, this.st.rock, sets[i].length);
      sets[i].forEach((m, j) => o.setMatrixAt(j, m));
      o.computeBoundingSphere();
      o.castShadow = o.receiveShadow = true;
      this.add(o);
    });
  }
  /** A spot anywhere at the oasis. */
  private any(q: () => number) {
    return spot(lerp(-205, 185, q()), lerp(-140, 150, q()), 0, V());
  }

  /* ---------- the water ---------- */
  private lakes() {
    // a sheet over each place where there is any, cut to shape by the shader
    const pos: number[] = [],
      p = V(),
      step = 5;
    for (const w of WATER) {
      const lo = (k: 0 | 1) => Math.min(...w.blobs.map(b => b[k] - b[2])) - 8,
        hi = (k: 0 | 1) => Math.max(...w.blobs.map(b => b[k] + b[2])) + 8;
      for (let x = lo(0); x < hi(0); x += step)
        for (let u = lo(1); u < hi(1); u += step) {
          if (edgeOf(w, x + step / 2, u + step / 2) > step * 0.72 + 0.8) continue;
          for (const [i, k] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) {
            spot(x + i * step, u + k * step, w.y, p);
            pos.push(p.x, p.y, p.z);
          }
        }
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3));
    const m = lakeMaterial(this.foot);
    const o = new THREE.Mesh(q, m);
    o.receiveShadow = true;
    o.renderOrder = 1;
    o.frustumCulled = false;
    this.green.push(o);
    this.add(this.group(o));
  }
  /** Where the water comes over an edge or straight out of the rock, and down in a curve. */
  private falls() {
    const pos: number[] = [],
      uv: number[] = [],
      how: number[] = [],
      idx: number[] = [],
      p = V();
    for (const f of FALLS) {
      const n = Math.max(8, Math.round((f.y0 - f.y1) / 2)),
        m = Math.max(5, Math.round(f.w / 1.6)),
        drop = f.y0 - f.y1 + 0.3,
        c = Math.cos(f.to),
        s = Math.sin(f.to),
        from = pos.length / 3;
      for (let i = -2; i <= n; i++) {
        const t = Math.max(0, i) / n,
          fell = drop * t * t,
          out = i < 0 ? i * 1.3 : 0.4 + (1.6 + 1.5 * Math.sqrt(drop)) * t;
        for (let j = 0; j <= m; j++) {
          const k = (j / m) * 2 - 1,
            // it goes over in tongues, and no two of them reach as far
            lump = 0.55 * Math.sin(k * f.w * 0.7 + f.x) + 0.35 * Math.sin(k * f.w * 1.9 + f.u),
            o = out + (i > 0 ? lump * t * 1.4 : 0),
            side = k * f.w * 0.5 * (f.spring ? 0.55 + 0.6 * t : 0.94 + 0.12 * t);
          spot(f.x + c * o - s * side, f.u + s * o + c * side, f.y0 + (i < 0 ? 0.03 : 0.04) - fell, p);
          pos.push(p.x, p.y, p.z);
          uv.push(k * 0.5 + 0.5, i < 0 ? i * 1.3 : fell + out * 0.4);
          how.push(f.w, drop, f.y0);
          if (i === -2 || !j) continue;
          const e = from + (i + 2) * (m + 1) + j;
          idx.push(e, e - 1, e - m - 1, e - 1, e - m - 2, e - m - 1);
        }
      }
    }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 3));
    q.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xffffff });
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: TIME, uSwash: SWASH, uPour: this.pour, ...PATH });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aHow; varying vec2 vF; varying vec3 vHow, vP; varying float vFar;')
        .replace('#include <begin_vertex>', 'vec3 transformed = position; vP = position; vF = uv; vHow = aHow; vFar = distance(cameraPosition, position);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vF; varying vec3 vHow, vP; varying float vFar; uniform float uTime, uPour; uniform sampler2D uSwash; ${GL_PART}`).replace(
        '#include <color_fragment>',
        `float fell = vF.y, wide = vF.x * vHow.x + vHow.z * 3.7, down = max(fell, 0.), quick = sqrt(down + 1.) * .42 - uTime * 1.05; // it is stretched as it gathers pace
        vec4 A = texture2D(uSwash, vec2(wide * .062, quick * .5)), B = texture2D(uSwash, vec2(wide * .17 + .3, quick * .95)), C = texture2D(uSwash, vec2(wide * .023, quick * .12));
        float n = A.r * .45 + B.r * .4 + C.r * .15, torn = smoothstep(2., 34., down), rim = 1.1 / vHow.x, fray = (B.r - .5) * (rim + torn * .3),
          side = smoothstep(0., rim * 1.6 + torn * .08, vF.x + fray) * smoothstep(1., 1. - rim * 1.6 - torn * .08, vF.x - fray);
        // clear and blue where it bends over the edge, white further down
        diffuseColor.rgb = mix(vec3(.12, .48, .52), vec3(1.0, 1.01, .99), smoothstep(.30, .60, n + smoothstep(0., 9., down) * .12));
        float when = (uPour * 1.9 - (1. - vHow.z / 62.) * .9) * (vHow.y + 9.);
        diffuseColor.a = side * mix(.80, .22 + .78 * smoothstep(.36, .60, n), smoothstep(0., 12., down)) * smoothstep(-2.6, -.6, fell) * smoothstep(when, when - 5., fell) * (.35 + .65 * smoothstep(4., 16., vFar));
        vec2 cut = parted(vP); // where a ship has gone through
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.05), cut.y * .8); diffuseColor.a = max(diffuseColor.a, cut.y * side * .8) * (1. - cut.x);`,
      );
    };
    const o = new THREE.Mesh(q, mat);
    o.renderOrder = 2;
    o.frustumCulled = false;
    this.green.push(o);
    this.add(this.group(o));
  }

  /* ---------- what grows ---------- */
  /** Whether something that stands up would be in the way there: on the flat rock, on the way under the bridge, or in front of falling water. */
  private kept(x: number, z: number, pad: number) {
    const a = x - this.mid.x,
      u = this.mid.z - z;
    return Math.hypot(a, u) < ISLE.r + 4 + pad || (Math.abs(a) < 18 + pad && u > 40) || FALLS.some(f => Math.hypot(a - f.x - Math.cos(f.to) * 6, u - f.u - Math.sin(f.to) * 6) < f.w * 0.5 + 2 + pad);
  }
  /** Bare trunks round the dry pools, which get their crowns back. */
  private palms() {
    const q = seeded(1305),
      [wood, leaf] = datePalm(seeded(9)),
      [bark, frond] = palmMaterials(),
      sets: THREE.Matrix4[][] = [[], [], [], []],
      done: { x: number; z: number }[] = [];
    let n = 0;
    growing(frond, this.grown, true);
    bark.onBeforeCompile = clear;
    for (let i = 0; i < 9000 && n < 96; i++) {
      const p = this.any(q),
        d = shore(p.x, p.z),
        a = p.x - this.mid.x,
        u = this.mid.z - p.z;
      // by the water, in groups, and with the view open for whoever comes in
      if (u < -58 && Math.abs(a) < 130 && q() > 0.16) continue;
      if (d < 1.8 || d > 5 + 16 * q() ** 1.6 || Math.hypot(a, u) < ISLE.r + 16 || this.kept(p.x, p.z, 2) || this.steep(p.x, p.z) > 1.1) continue;
      if (Math.sin(u * 0.07) + Math.sin(a * 0.09 + u * 0.013) < -0.4 || done.some(o => (o.x - p.x) ** 2 + (o.z - p.z) ** 2 < 24)) continue;
      const y = this.ground(p.x, p.z);
      done.push({ x: p.x, z: p.z });
      const size = (0.95 + q() ** 1.6 * 1.05) * (y > this.y + 8 ? 0.8 : 1),
        lean = [(q() - 0.5) * 0.24, q() * TAU, (q() - 0.5) * 0.24] as const;
      if (trodden(a, u) < 24) continue; // the scorpion comes through there
      n++;
      sets[(a > 0 ? 2 : 0) + +(u > 0)].push(new THREE.Matrix4().compose(V(p.x, y - 0.5, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...lean)), V(size, size, size)));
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
  private shore() {
    const q = seeded(1306),
      kinds = [
        // reeds that stand in the water, some with a brown head
        { geo: blades(1310, 26, 1.7, [2.4, 5.2], 0.075, [0.2, 0.5, 0.24], (b, p) => void b.add(cyl(0.13, 0.13, 0.9, 5), M(p.x, p.y - 0.2, p.z), 0x5a3517)), n: 210, lo: -2.6, hi: 1.2, size: [0.8, 1.5] },
        { geo: blades(1312, 34, 1.9, [0.7, 1.9], 0.1, [0.21, 0.55, 0.25]), n: 560, lo: 0.6, hi: 21, size: [0.8, 1.9] },
        { geo: blades(1314, 24, 1.7, [0.6, 1.5], 0.08, [0.24, 0.5, 0.22], bloom([0xffc93a, 0xfff3d6, 0xf59a2c], 0.3)), n: 210, lo: 1.5, hi: 20, size: [0.9, 1.8] },
        { geo: blades(1316, 24, 1.7, [0.6, 1.4], 0.08, [0.26, 0.45, 0.22], bloom([0x6f8dff, 0xe9ecff, 0x4a5fe0], 0.28)), n: 170, lo: 1.5, hi: 17, size: [0.9, 1.7] },
      ] as const,
      mat = grassMaterial(this.grown);
    for (const d of kinds) {
      const sets: THREE.Matrix4[][] = [[], [], [], []];
      for (let i = 0, k = 0; i < d.n * 60 && k < d.n; i++) {
        const p = this.any(q),
          d0 = shore(p.x, p.z),
          a = p.x - this.mid.x,
          s = this.mid.z - p.z;
        if (d0 < d.lo || d0 > lerp(d.lo, d.hi, q() ** 1.5) || Math.hypot(a, s) < ISLE.r - 9 || this.steep(p.x, p.z) > 1.5) continue;
        if (Math.sin(s * 0.13 + d.n) + Math.sin(a * 0.16 + s * 0.03 + d.n) < -0.5) continue;
        const y = this.ground(p.x, p.z),
          size = lerp(d.size[0], d.size[1], q());
        k++;
        sets[(a > 0 ? 2 : 0) + +(s > 0)].push(new THREE.Matrix4().compose(V(p.x, y - 0.1, p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(size, size, size)));
      }
      for (const set of sets) {
        const o = new THREE.InstancedMesh(d.geo, mat, set.length);
        set.forEach((m, i) => o.setMatrixAt(i, m));
        o.computeBoundingSphere();
        o.receiveShadow = true;
        this.green.push(o);
        this.add(this.group(o), 420);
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
    const pads = new THREE.InstancedMesh(b.build(), growing(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 }), this.grown), 60);
    let k = 0;
    for (let i = 0; i < 9000 && k < 60; i++) {
      const p = this.any(q),
        d = shore(p.x, p.z);
      if (d > -2.2 || d < -10 || Math.sin(p.x * 0.11) + Math.sin(p.z * 0.13 + 2) < 0.1 || this.kept(p.x, p.z, 5)) continue;
      const size = 0.6 + q() * 0.6;
      pads.setMatrixAt(k++, new THREE.Matrix4().compose(V(p.x, level(p.x, p.z), p.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1), q() * TAU), V(size, size, size)));
    }
    pads.count = k;
    pads.computeBoundingSphere();
    pads.receiveShadow = true;
    this.green.push(pads);
    this.add(this.group(pads), 420);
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
    this.t = on ? ALL : 0;
    this.lay();
  }
  /** The sun comes through, the springs break out of the rock again, and it begins to grow. */
  wake() {
    this.on = true;
    this.t = 0;
    this.reach = 0.01;
    this.landed.clear();
    for (const f of FALLS) {
      if (!f.spring && !(f.x === -177)) continue;
      const { x, y, z } = spot(f.x, f.u, f.y0, _at),
        c = Math.cos(f.to),
        s = -Math.sin(f.to);
      for (let i = 0; i < 16; i++) this.fx.shard(x, y, z, c * rand(6, 34) + rand(-9, 9), rand(2, 22), s * rand(6, 34) + rand(-9, 9), rand(1, 2.2), rand(0.4, 1.4), 0.66, 0.52, 0.36);
      for (let i = 0; i < 50; i++) this.fx.puff(x, y + rand(-1, 2), z, c * rand(6, 40) + rand(-8, 8), rand(-4, 16), s * rand(6, 40) + rand(-8, 8), rand(0.9, 2.2), rand(1.4, 4), 0.9, 0.97, 1);
    }
    this.fx.shock(this.mid.x, this.mid.y, this.mid.z, 130, 1.8, 2.4, 1.7, 0.8);
  }
  private lay() {
    const { t } = this;
    this.foot.value = this.y;
    this.grown.value.z = this.reach;
    GROWN.value.set(this.mid.x, this.mid.z, this.on ? this.reach * 1.1 : 0);
    FILL.value = this.on ? smooth(RISE[0], RISE[1], t) : 0;
    this.pour.value = clamp((t - POUR[0]) / (POUR[1] - POUR[0]), 0, 1);
    FRONT.value = this.on ? smooth(GROW[0], GROW[0] + 0.8, t) * smooth(WIDE * 0.8, WIDE * 0.45, this.reach) : 0;
    this.day.at(this.on && t < ALL ? t : 0);
    for (const o of this.green) o.visible = this.on;
  }
  /** `eye` is where the lens is, and `beast` where something large goes through it on foot. */
  update(dt: number, k: PlayerSkiff, eye: THREE.Vector3, furrows: Furrows, audio: AudioEngine, beast: THREE.Vector3 | null = null) {
    if (!this.on) return;
    if (this.t < ALL) {
      const was = this.t;
      this.t = Math.min(ALL, this.t + dt);
      this.reach = Math.max(0.01, WIDE * clamp((this.t - GROW[0]) / (GROW[1] - GROW[0]), 0, 1) ** 1.35);
      this.lay();
      this.come(dt, audio);
      for (const [i, at] of [2.3, 2.9, 3.5, 4.1, 4.8, 5.6].entries()) if (was < at && this.t >= at) audio.bloom(i);
    }
    if (eye.distanceToSquared(this.mid) > 700 * 700) return;
    this.spray(dt, eye);
    this.fly(dt, k);
    this.critters.update(dt, k, this.reach / WIDE, furrows, audio, beast);
    this.drench(k, audio);
  }
  /** While it all comes back: spray where the water has got to on its way down, a burst of it where it lands, and gold dust where it is just going green. */
  private come(dt: number, audio: AudioEngine) {
    FALLS.forEach((f, i) => {
      const drop = f.y0 - f.y1,
        // as in the shader of the falls
        at = (this.pour.value * 1.9 - (1 - f.y0 / 62) * 0.9) * (drop + 9);
      if (at < 1 || this.landed.has(i)) return;
      const down = at >= drop,
        t = Math.sqrt(Math.min(1, at / drop)),
        out = 0.4 + (1.6 + 1.5 * Math.sqrt(drop)) * t,
        c = Math.cos(f.to),
        s = Math.sin(f.to);
      if (down) this.landed.add(i);
      for (let n = down ? Math.min(12, 3 + drop * 0.3) : +(Math.random() < dt * 26); n > 0; n--) {
        const side = rand(-0.5, 0.5) * f.w,
          p = spot(f.x + c * out - s * side, f.u + s * out + c * side, f.y0 - drop * t * t + 0.5, _at),
          k = down ? 1 : 0.35;
        this.fx.puff(p.x, p.y, p.z, c * rand(2, 14) * k + rand(-5, 5), rand(2, 17) * k, -s * rand(2, 14) * k + rand(-5, 5), rand(0.7, 1.4), rand(1, 2.6), 0.94, 0.98, 1);
      }
      if (down && drop > 15) audio.flood(spot(f.x, f.u, 0, _at).x, _at.z);
    });
    if (!FRONT.value) return;
    this.moteT += dt * 90 * FRONT.value;
    while (this.moteT > 1) {
      this.moteT--;
      const a = rand(TAU),
        r = this.reach * 1.05 + rand(-14, 3),
        x = this.mid.x + Math.cos(a) * r,
        z = this.mid.z + Math.sin(a) * r;
      this.fx.spark(x, Math.max(this.ground(x, z), this.y) + rand(0.5, 3), z, rand(-3, 3), rand(5, 13), rand(-3, 3), rand(1, 2.3), rand(0.16, 0.42), 2.6, 1.8, 0.6, -1, 0.7);
    }
  }
  /** Through falling water: a slap, and it bursts off the hull to all sides. */
  private drench(k: PlayerSkiff, audio: AudioEngine) {
    const p = k.pos,
      x = p.x - this.mid.x,
      u = this.mid.z - p.z,
      was = this.under;
    this.under = k.dead ? -1 : FALLS.findIndex(f => {
      const y = p.y - this.y,
        c = Math.cos(f.to),
        s = Math.sin(f.to),
        on = (x - f.x) * c + (u - f.u) * s;
      return y < f.y0 + 2 && y > f.y1 - 2 && Math.abs((u - f.u) * c - (x - f.x) * s) < f.w * 0.5 + 1.5 && on > -4 && on < 6 + 1.5 * Math.sqrt(f.y0 - f.y1);
    });
    if (this.under < 0) return;
    const first = was !== this.under;
    if (first) audio.splash();
    for (let i = first ? 26 : 3; i > 0; i--) this.fx.puff(p.x + rand(-4, 4), p.y + rand(0, 2.5), p.z + rand(-4, 4), k.vel.x * 0.75 + rand(-16, 16), rand(2, 16), k.vel.z * 0.75 + rand(-16, 16), rand(0.3, 0.75), rand(0.3, 1.1), 0.92, 0.98, 1);
  }
  /** How loud the falls are at a spot, 0 to 1. */
  roar(p: THREE.Vector3) {
    let k = 0;
    if (this.on) for (const f of FALLS) k = Math.max(k, Math.min(1, 0.3 + (f.y0 - f.y1) / 40) * smooth(130, 12, Math.hypot(p.x - this.mid.x - f.x, this.mid.z - p.z - f.u)));
    return k * this.pour.value;
  }
  /** Mist where it comes down: more of it the further it falls. */
  private spray(dt: number, eye: THREE.Vector3) {
    if (this.pour.value < 0.9 || eye.distanceToSquared(this.mid) > 480 * 480) return;
    this.sprayT += dt * 74;
    while (this.sprayT > 1) {
      this.sprayT--;
      const f = FALLS[(rand(1) ** 1.4 * FALLS.length) | 0],
        drop = f.y0 - f.y1,
        k = Math.min(1, drop / 26),
        out = 2 + 1.5 * Math.sqrt(drop) + rand(-1, 2),
        side = rand(-0.5, 0.5) * f.w,
        c = Math.cos(f.to),
        s = Math.sin(f.to),
        p = spot(f.x + c * out - s * side, f.u + s * out + c * side, f.y1 + 0.5, _at);
      this.fx.puff(p.x, p.y, p.z, c * rand(0, 5) + rand(-3, 3), rand(1.5, 4 + 9 * k), -s * rand(0, 5) + rand(-3, 3), rand(0.7, 1 + 0.7 * k), rand(0.7, 1.4 + 2.4 * k), 0.94, 0.97, 1);
    }
  }
  private fly(dt: number, k: PlayerSkiff) {
    const near = Math.hypot(k.pos.x - this.mid.x, k.pos.z - this.mid.z) < 110 && k.pos.y < this.y + 40;
    this.fled = damp(this.fled, +near, near ? 1.4 : 0.16, dt);
    this.flown.value += dt * (6 + 7 * this.fled);
    const t = TIME.value,
      full = smooth(4, ALL, this.t); // they come in from far off, over the rock at the back
    for (let i = 0; i < this.birds.count; i++) {
      // three flocks, each going round in its own wide ring, that open out and climb when somebody comes
      const f = i % 3,
        n = (i / 3) | 0,
        dir = f === 1 ? -1 : 1,
        R = (58 + f * 16 + this.fled * 30) * (1 + 0.18 * Math.sin(t * 0.13 + f * 2)) + 420 * (1 - full) ** 2,
        a = (this.round[f] += i < 3 ? (dir * dt * (13 + 30 * (1 - full))) / R : 0) + f * 2.1 - dir * (n * 0.052 + (n % 2) * 0.02),
        y = this.y + 7 + f * 7 + 70 * (1 - full) + this.fled * (20 + f * 6) + 3 * Math.sin(t * 0.4 + f + n * 0.25) + (n % 3) * 1.3,
        x = this.mid.x + Math.cos(a) * (R + (n % 2 ? 1 : -1) * n * 0.75) + Math.sin(t * 0.09 + f) * 12,
        z = this.mid.z + Math.sin(a) * (R + (n % 2 ? 1 : -1) * n * 0.75);
      _e.set(0, Math.atan2(Math.sin(a) * dir, -Math.cos(a) * dir), dir * -0.28); // head first, and leaning into the turn
      this.birds.setMatrixAt(i, _m.compose(_p.set(x, y, z), _o.setFromEuler(_e), _s.setScalar(this.t < 4 ? 0 : 0.85)));
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
  /** Whether there is water under a ship. */
  over(p: THREE.Vector3) {
    return this.on && shore(p.x, p.z) < 0 && p.y - level(p.x, p.z) < HULL + 9;
  }
}
const _at = V(),
  _p = V(),
  _m = new THREE.Matrix4(),
  _o = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  _s = V();
