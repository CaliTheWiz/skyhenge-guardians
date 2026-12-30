/* SKYHENGE GUARDIANS / secrets.ts
   What there is to find if you turn round before the race and fly all the way back. A camp with a raider who has slept through the
   call to the line: wake him, and there are five in the race. And the ship that raced here first, of stone, sunk in the sand and
   broken open at both ends: whoever flies through it leaves gold behind them. Smoke stands over the one, and the sun falls on the other. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { ALONG } from './fabric';
import { GOLD, drift, heap, hewn, lee, limb, quarry, rope, sheet, turned, weave } from './ruins';
import { racer } from './statues';
import { boulder } from './stones';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, gem, gemMaterial, lump, smoothed, voidMaterial } from './titan';
import { GeoBatch, M, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { Raiders } from './raiders';
import type { Strata } from './strata';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where the camp is, and where in it: x to the right, z back the way you came. */
const CAMP = { s: -1330, a: 34 } as const,
  SHIP = V(-19, 3.3, -6),
  BED = V(5, 0, 4),
  FIRE = V(-4, 0, 2),
  NEAR = 36, // a ship this close wakes anybody
  HEARD = 24; // and so does a shot
/** How long he takes to come to his senses, run round his fire, and get to his ship and off the ground. */
const UP = { start: 0.45, round: 1.9, there: 2.7, off: 3.5 } as const;
const RINGS = 13;
/** Where the sun that falls on the old ship comes from. Steeper than the sun itself, or it would lie along the ground. */
const FALL = V(-0.5, 1, -0.3).normalize();
/** The mirror flashes for this long, this many seconds apart, while a ship comes toward it at no less than this speed. */
const FLASH = { long: 1.05, first: 0.5, gap: [3.4, 5.2], toward: 9 } as const;

/** A ray of sun through a gap in the clouds: soft at its edges and at both ends, and full of drifting dust. */
const sunray = () =>
  new THREE.Mesh(
    new THREE.CylinderGeometry(20, 44, 330, 28, 1, true).translate(0, 150, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: TIME, uK: { value: 1 } },
      vertexShader: 'varying vec2 vU; varying float vR, vD; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vD = length(p.xyz); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
      fragmentShader: `varying vec2 vU; varying float vR, vD; uniform float uTime, uK; ${GL_NOISE} void main(){ float a = vU.x * 40., n = vn(vec2(a + uTime * .1, vU.y * 1.2 + uTime * .04)) * .6 + vn(vec2(a * 2.3 - uTime * .16, vU.y * 5. + uTime * .1)) * .4; float k = smoothstep(.0, .95, vR) * vR * (.45 + .8 * n) * smoothstep(.02, .3, vU.y) * smoothstep(1., .55, vU.y) * smoothstep(20., 120., vD); gl_FragColor = vec4(vec3(1.5, 1.02, .5) * k * uK * .58, 1.); }`,
    }),
  );
/** The sun in a mirror: a hot point with four long thin arms and four short ones. */
const star = () =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uTurn: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader:
        'varying vec2 vP; uniform float uK, uTurn; float arms(vec2 p, float w){ vec2 q = abs(p); vec2 g = w * w / (w * w + q * q); return g.y * exp(-q.x * 4.5) + g.x * exp(-q.y * 4.5); } void main(){ float r = length(vP), c = cos(uTurn), s = sin(uTurn), d = .7071; vec2 p = mat2(c, s, -s, c) * vP, q = mat2(d, d, -d, d) * p; float e = max(0., 1. - r); float a = arms(p, .011) * 1.5 * e + arms(q, .008) * max(0., 1. - r * 1.9) + .05 * e * e * e / (r * r * 6. + .03); gl_FragColor = vec4(vec3(2.6, 2.05, 1.25) * a * uK, 1.); }',
    }),
  );

export class Secrets {
  /** Seconds since he woke, or below 0 while he sleeps. */
  private woke = -1;
  /** Whether the ship's trail is gold now. */
  gilt = false;
  private litT = -1;
  private was = 0;
  private snoreT = 0;
  private emberT = 0;
  private readonly him = new THREE.Group();
  private readonly limbs: THREE.Object3D[] = [];
  private readonly eye = gemMaterial();
  private readonly zeds: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly bang: THREE.Mesh;
  private readonly ribs: THREE.InstancedMesh;
  private readonly camp: THREE.Matrix4;
  private readonly heart = V();
  private readonly mirror = new THREE.Group();
  /** His fire and its smoke. */
  private readonly hearth: THREE.Object3D[] = [];
  private readonly ray = sunray();
  private readonly glint = star();
  /** Seconds until the mirror catches the sun again, and since it last did. */
  private flashIn: number = FLASH.first;
  private flashT = 9;
  /** Whether a shot that isn't a bolt has gone off near the camp since the last frame. */
  private noise = false;
  /** Nobody ever came back to the camp. */
  private cold = false;

  constructor(
    private readonly g: Gorge,
    private readonly st: Strata,
    private readonly raiders: Raiders,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const c = CAMP;
    this.camp = st.frame(c.s).multiply(M(c.a, 0, 0));
    this.heart.setFromMatrixPosition(this.camp);
    raiders.camp = { s: c.s - SHIP.z, a: c.a + SHIP.x, b: SHIP.y };
    this.tent();
    this.sleeper();
    // three letters that drift up while he sleeps, and the mark over his head when he wakes
    const z = new GeoBatch(seeded(1), 0),
      bang = new GeoBatch(seeded(1), 0);
    for (const y of [-0.9, 0.9]) z.add(box(2, 0.42, 0.42), M(0, y, 0), 0xffffff);
    z.add(box(2.4, 0.42, 0.42), M(0, 0, 0, 0, 0, 0.76), 0xffffff);
    bang.add(new THREE.ConeGeometry(0.62, 2.8, 5), M(0, 1.7, 0, Math.PI), 0xffffff);
    bang.add(new THREE.OctahedronGeometry(0.55, 0), M(0, -0.5, 0), 0xffffff);
    const zg = z.build();
    for (let i = 0; i < 3; i++) {
      const o = new THREE.Mesh(zg, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      o.material.color.setRGB(2.2, 1.6, 0.6);
      g.root.add(o);
      this.zeds.push(o);
    }
    this.bang = new THREE.Mesh(bang.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.4) }));
    g.root.add(this.him, this.bang);
    this.ribs = this.hulk();
  }

  /* ---------- the camp ---------- */
  private tent() {
    const at = this.camp,
      q = seeded(12),
      wood = quarry(12),
      clay = quarry(13),
      sit = (x: number, z: number) => {
        const p = V(x, 0, z).applyMatrix4(at);
        return this.g.ground(p.x, p.z, CAMP.s) - at.elements[13];
      },
      put = (b: GeoBatch, g: THREE.BufferGeometry, m: THREE.Matrix4, c: number, o = {}) => b.add(g, at.clone().multiply(m), c, { jitter: 0.06, ...o }),
      T = M(19, sit(19, 10), 10, 0, -0.95),
      W = at.clone().multiply(T),
      pole = (b: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r: number, m = at) => limb(b, [a, a.clone().lerp(c, 0.5).add(V(0.12, 0, 0.1)), c], t => [r * (1.15 - 0.35 * t), r * (1.15 - 0.35 * t)], 8, 0x7a5230, { at: m, rows: 5, code: Math.abs(c.y - a.y) > 3 ? ALONG.y : ALONG.z }),
      hue = new THREE.Color(),
      /** Cloth, `at` in the axes of `m`, with a colour for each part of it. */
      cloth = (m: THREE.Matrix4, nx: number, ny: number, f: (u: number, v: number) => THREE.Vector3, dye: (u: number, v: number) => number, loose: (u: number, v: number) => number, size: number) => {
        const g = sheet(nx, ny, f, 0, loose).toNonIndexed(),
          uv = g.attributes.uv,
          col = new Float32Array(uv.count * 3);
        for (let i = 0; i < uv.count; i += 3) {
          const [u, v] = [0, 1].map(k => (uv.array[i * 2 + k] + uv.array[i * 2 + 2 + k] + uv.array[i * 2 + 4 + k]) / 3);
          for (let k = 0; k < 3; k++) hue.setHex(dye(u, v)).toArray(col, (i + k) * 3);
        }
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * size, uv.getY(i) * size);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.applyMatrix4(m);
        const o = new THREE.Mesh(g, weave());
        o.castShadow = o.receiveShadow = true;
        this.st.add(o, CAMP.s);
      };
    // a tent of striped cloth, open toward the fire, that sags between its poles, with one flap thrown back
    const ridge = (z: number) => 12 - 1.3 * Math.sin(((z + 9) / 18) * Math.PI),
      red = 0xa3261d,
      cream = 0xe6d4ab,
      foot = (x: number, z: number) => {
        _q.set(x, 0, z).applyMatrix4(W);
        return this.g.ground(_q.x, _q.z, CAMP.s) - W.elements[13] + 0.1;
      };
    for (const k of [-1, 1]) {
      cloth(W, 30, 14, (u, v) => {
        const z = -9.6 + u * 19.2,
          peg = 0.5 + 0.5 * Math.cos(u * TAU * 3), // pulled down where it is pegged, slack between
          y = lerp(ridge(z), foot(k * 11, z) + 0.7 * (1 - peg), v) - 1.6 * Math.sin(v * Math.PI) - 0.28 * Math.sin(v * Math.PI) * Math.cos(u * TAU * 3);
        return V(k * 11 * v * (0.96 + 0.04 * peg), y + 0.2, z);
      }, (u, v) => (v > 0.93 ? 0xc98a24 : Math.floor(u * 10) % 2 ? cream : red), (_, v) => Math.sin(v * Math.PI) * 0.8, 9);
      // the back, and a flap at the front
      cloth(W, 8, 10, (u, v) => {
        const x = k * 11 * v * u;
        return V(x, lerp(ridge(9), lerp(foot(0, 9), foot(k * 11, 9), u), v) - 1.4 * Math.sin(v * Math.PI) * u + 0.2, 9 + 0.7 * Math.sin(v * Math.PI) * Math.sin(u * 9));
      }, (_, v) => (v > 0.92 ? 0xc98a24 : cream), (u, v) => Math.sin(u * Math.PI) * v, 6);
      if (k > 0) cloth(W, 6, 10, (u, v) => V(k * 11 * v * (0.62 + 0.38 * u), lerp(ridge(-9), foot(k * 9, -9), v) - 1.3 * Math.sin(v * Math.PI) + 0.2, -9.4 - 1.6 * Math.sin(v * Math.PI) * (1 - u)), () => red, (u, v) => (1 - u) * v, 5);
    }
    for (const z of [-9.6, 9.6]) {
      pole(wood, V(0.4, foot(0, z) - 1.4, z), V(-0.2, 13.8, z), 0.36, W);
      put(wood, new THREE.SphereGeometry(0.55, 10, 8), T.clone().multiply(M(-0.2, 14, z)), 0xffffff, GOLD);
      // guy ropes, each to a peg that is hammered in
      for (const k of [-1, 1]) {
        const peg = V(k * 8.5, foot(k * 8.5, z * 1.7), z * 1.7);
        rope(wood, V(-0.2, 13, z).applyMatrix4(W), peg.clone().add(V(0, 0.5, 0)).applyMatrix4(W), 0.3, 0.09);
        pole(wood, peg.clone().add(V(k * -0.1, -0.8, 0)), peg.clone().add(V(k * 0.35, 1.1, 0)), 0.17, W);
      }
    }
    limb(wood, [V(0, 12.1, -10.8), V(0, 11.2, 0), V(0, 12.1, 10.8)], () => [0.24, 0.24], 8, 0x7a5230, { at: W, rows: 8 });
    // a lantern on the ridge, a chest, a roll of blankets
    rope(wood, V(0, 11.9, -8.6).applyMatrix4(W), V(0, 9.6, -8.6).applyMatrix4(W), 0, 0.06);
    put(wood, turned([[0.3, -1.1], [0.75, -1], [0.75, -0.8], [0.5, -0.7], [0.5, 0.4], [0.75, 0.5], [0.3, 1]], 10), T.clone().multiply(M(0, 8.7, -8.6)), 0xffffff, GOLD);
    for (let i = 0; i < 4; i++) put(wood, hewn(4.4, 0.62, 2.8, 0.08, i), T.clone().multiply(M(4.6, foot(4.6, 4) + 0.3 + i * 0.64, 4, 0, 0.2)), [0x7a4d2a, 0x8a5a33][i % 2], { gold: ALONG.x });
    put(wood, hewn(4.7, 0.5, 3.1, 0.12, 7), T.clone().multiply(M(4.6, foot(4.6, 4) + 2.9, 4, 0, 0.2)), 0x694023, { gold: ALONG.x });
    for (const x of [-1.5, 1.5]) put(wood, hewn(0.4, 3.1, 3.2, 0.06, x), T.clone().multiply(M(4.6 + x, foot(4.6, 4) + 1.6, 4 - x * 0.2, 0, 0.2)), 0xffffff, GOLD);
    // his rug, with a border and a bird of the race on it, and a fringe
    const R = M(BED.x, 0, BED.z, 0, 0.3);
    cloth(at.clone().multiply(R), 26, 34, (u, v) => {
      const [x, z] = [(u - 0.5) * 9.4, (v - 0.5) * 13.6];
      _q.set(x, 0, z).applyMatrix4(R);
      return V(x, sit(_q.x, _q.z) + 0.16 + 0.05 * Math.sin(u * 17 + v * 5), z);
    }, (u, v) => {
      const e = Math.min(u, 1 - u) * 9.4,
        f = Math.min(v, 1 - v) * 13.6,
        d = Math.min(e, f),
        x = Math.abs(u - 0.5),
        y = v - 0.5;
      if (f < 0.4) return Math.floor(u * 26) % 2 ? 0xe6d4ab : 0xb9a076;
      if (d < 0.9) return 0x0f5259;
      if (d < 1.4) return 0xd09a34;
      if (d < 2.2) return (Math.floor(u * 13) + Math.floor(v * 17)) % 2 ? 0x8f231b : 0xe6d4ab;
      return x < 0.03 || Math.abs(y - x * 0.7 + 0.06) < 0.035 || Math.abs(y - x * 0.5 + 0.14) < 0.03 ? 0xd09a34 : 0x155f66;
    }, () => 0, 5);
    // jars: a foot, a belly with a painted band, a neck and a lip, and two ears
    for (const [x, z, r] of [[11, -4, 1.5], [13.5, -5.6, 1.9], [10.6, -7.4, 1.2], [-13, 12, 1.7], [-10.4, 13.4, 1.3]] as const) {
      const m = M(x, sit(x, z) - 0.15, z, (q() - 0.5) * 0.14, x, (q() - 0.5) * 0.14, r);
      put(clay, turned([[0.42, 0], [0.5, 0.06], [0.46, 0.2], [0.78, 0.6], [0.98, 1.1], [0.94, 1.5], [0.66, 1.86], [0.4, 2.05], [0.36, 2.35], [0.52, 2.5], [0.5, 2.58], [0.3, 2.56], [0.28, 2.3]], 18), m, 0xb4623a, { jitter: 0.02, sharp: 50 });
      put(clay, turned([[0.9, 1.18], [0.99, 1.16], [0.985, 1.36], [0.9, 1.38]], 18), m, 0xf0dcb0, { jitter: 0.02 });
      for (const k of [-1, 1]) limb(clay, [V(k * 0.4, 2.3, 0), V(k * 0.86, 2.2, 0), V(k * 0.78, 1.66, 0)], () => [0.09, 0.09], 6, 0xa5562f, { at: at.clone().multiply(m), rows: 5 });
    }
    // the fire: stones round it, logs that lean together, a pot hung over it from three sticks
    for (let i = 0; i < 11; i++) {
      const t = (i / 11) * TAU,
        [x, z] = [FIRE.x + Math.cos(t) * 3.2, FIRE.z + Math.sin(t) * 3.2],
        s = 0.8 + q() * 0.5;
      put(clay, boulder(i + 3, 8, 2), M(x, sit(x, z) + 0.2 * s, z, t, t, 0, s, s * 0.75, s), 0x9a7d5c, { jitter: 0.05 });
    }
    for (let i = 0; i < 6; i++) {
      const t = i * 1.05 + 0.3,
        o = sit(FIRE.x, FIRE.z);
      pole(wood, V(FIRE.x + Math.cos(t) * 2.5, o, FIRE.z + Math.sin(t) * 2.5), V(FIRE.x - Math.cos(t) * 0.35, o + 2.1, FIRE.z - Math.sin(t) * 0.35), 0.4);
    }
    const hang = V(FIRE.x, sit(FIRE.x, FIRE.z) + 8.4, FIRE.z);
    for (let i = 0; i < 3; i++) {
      const t = i * (TAU / 3) + 0.5,
        [x, z] = [FIRE.x + Math.cos(t) * 4.6, FIRE.z + Math.sin(t) * 4.6];
      pole(wood, V(x, sit(x, z) - 0.5, z), hang.clone().add(V(-Math.cos(t) * 0.4, 0.7, -Math.sin(t) * 0.4)), 0.2);
    }
    rope(wood, hang.clone().applyMatrix4(at), hang.clone().add(V(0, -2.4, 0)).applyMatrix4(at), 0, 0.07);
    put(clay, turned([[0.3, 0], [1, 0.25], [1.25, 0.9], [1.05, 1.5], [1.2, 1.7], [1.1, 1.75], [0.9, 1.5]], 16), M(hang.x, hang.y - 4, hang.z), 0x3a2c25, { jitter: 0.03 });
    // the flag of a racer, on a pole that has begun to lean, wedged with stones
    const f0 = V(-9, sit(-9, 13) - 1.5, 13);
    limb(wood, [f0, V(-9.8, 16, 13), V(-10.7, 33, 13)], t => [0.5 - 0.24 * t, 0.5 - 0.24 * t], 8, 0x7a5230, { at, rows: 8, code: ALONG.y });
    put(wood, new THREE.ConeGeometry(0.8, 2.6, 6), M(-10.75, 34, 13), 0xffffff, GOLD);
    for (let i = 0; i < 6; i++) put(clay, boulder(i + 40, 8, 1), M(-9 + Math.cos(i * 1.05) * 1.1, sit(-9, 13) + 0.2, 13 + Math.sin(i * 1.05) * 1.1, i, i, 0, 0.8), 0x9a7d5c);
    cloth(at, 14, 8, (u, v) => V(-10.6 + u * 0.4 + 8.4 * u * (1 - 0.12 * v), 31.6 - v * 5.6 * (1 - 0.55 * u) - 1.1 * u - 0.5 * Math.sin(u * 7), 13 + 0.9 * Math.sin(u * 6 + v)), (u, v) => (Math.min(v, 1 - v) < 0.13 ? 0xd09a34 : Math.abs(v - 0.5) < 0.14 && u < 0.7 ? 0xe6d4ab : red), u => u * 2.2, 5);
    this.st.wear(wood.build(), 'wood', 0.14, CAMP.s);
    this.st.wear(clay.build(), 'stone', 0.1, CAMP.s);
    const w = V(19, 0, 10).applyMatrix4(at);
    this.g.blocks.push({ x: w.x, z: w.z, r: 8, top: w.y + 11 });
    // the fire, and its smoke, which leans with the wind and can be seen from where you arrive
    const f = V(FIRE.x, 0, FIRE.z).applyMatrix4(at),
      glow = new THREE.Mesh(
        new THREE.ConeGeometry(2.3, 7.4, 10, 5, true).translate(0, 3.4, 0),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: TIME },
          vertexShader: 'varying vec2 vU; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.x += sin(uTime * 7. + uv.y * 4.) * .4 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
          fragmentShader: `varying vec2 vU; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 7., vU.y * 3. - uTime * 3.)); gl_FragColor = vec4(mix(vec3(2.6, 1.3, .3), vec3(2., .3, .05), vU.y) * smoothstep(vU.y * .9, vU.y * .9 + .35, n) * (1. - vU.y), 1.); }`,
        }),
      ),
      smoke = new THREE.Mesh(
        new THREE.CylinderGeometry(11, 1.3, 130, 14, 18, true).translate(0, 68, 0),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME },
          vertexShader:
            'varying vec2 vU; varying float vR, vD; uniform float uTime; void main(){ vU = uv; float h = max(position.y, 0.); vec3 p = position; p.x += h * h * .0034 + sin(uTime * .8 - h * .06) * h * .06; p.z += sin(uTime * .6 - h * .045) * h * .05; vec4 q = modelViewMatrix * vec4(p, 1.); vD = length(q.xyz); vR = abs(dot(normalize(normalMatrix * normal), normalize(-q.xyz))); gl_Position = projectionMatrix * q; }',
          fragmentShader: `varying vec2 vU; varying float vR, vD; uniform float uTime; ${GL_NOISE} void main(){ float u = abs(vU.x * 2. - 1.), n = vn(vec2(u * 5., vU.y * 9. - uTime * .5)) * .65 + vn(vec2(u * 13., vU.y * 24. - uTime * 1.1)) * .35; float a = smoothstep(.12, .7, n + .16) * smoothstep(.05, .8, vR) * (1. - smoothstep(.35, 1., vU.y)) * smoothstep(8., 40., vD); gl_FragColor = vec4(mix(vec3(.2, .115, .06), vec3(.62, .43, .28), n), a * .8); }`,
        }),
      );
    glow.position.copy(f);
    smoke.position.copy(f).setY(f.y + 3);
    smoke.renderOrder = 4;
    for (const o of [glow, smoke]) {
      this.st.add(new THREE.Group().add(o), CAMP.s);
      this.hearth.push(o);
    }
  }
  /** The raider himself: a hood, a cloak and one pink eye. He stands on his own feet with his face along +z. */
  private sleeper() {
    const shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }),
      b = new GeoBatch(seeded(3), 0),
      f = new GeoBatch(seeded(2), 0),
      limb = (x: number, y: number, long: number, w: number, c: number) => {
        const q = new GeoBatch(seeded(4), 0),
          o = new THREE.Group();
        q.add(cyl(w, w * 0.7, long, 6), M(0, -long / 2, 0), c);
        q.add(new THREE.IcosahedronGeometry(w * 1.25, 1), M(0, -long, w * 0.4), 0xf2b640);
        const m = new THREE.Mesh(q.build(), shell);
        m.castShadow = true;
        o.add(m);
        o.position.set(x, y, 0);
        this.limbs.push(o);
        this.him.add(o);
      };
    f.add(lump(0.8, 0.8, 0.5), M(0, 4.7, 0.5), 0);
    b.add(cyl(0.75, 1.35, 2.7, 8), M(0, 2.7, 0), REGALIA.plate);
    b.add(cyl(1.42, 1.42, 0.3, 8), M(0, 1.5, 0), 0xf2b640);
    b.add(lump(1.05, 1.1, 1.05), M(0, 4.7, 0), REGALIA.stone);
    b.add(new THREE.ConeGeometry(1.2, 2.6, 7), M(0, 5.9, -0.7, -0.75), REGALIA.lit); // the end of the hood, which flops back
    b.add(new THREE.TorusGeometry(0.86, 0.16, 6, 14), M(0, 4.7, 0.62), 0xf2b640);
    const body = new THREE.Mesh(b.build(), shell),
      face = new THREE.Mesh(smoothed(f), voidMaterial()),
      eye = new THREE.Mesh(gem(0.6, 6, 9, 0), this.eye);
    eye.position.set(0, 4.7, 1.05);
    eye.rotation.z = Math.PI / 2;
    body.castShadow = true;
    limb(-1.15, 3.7, 2, 0.32, REGALIA.lit);
    limb(1.15, 3.7, 2, 0.32, REGALIA.lit);
    limb(-0.55, 1.6, 1.5, 0.4, REGALIA.stone);
    limb(0.55, 1.6, 1.5, 0.4, REGALIA.stone);
    this.him.add(body, face, eye);
  }
  /** How he lies, runs and flaps. */
  private pose(dt: number, game: GameManager) {
    const o = this.him,
      t = this.woke,
      T = TIME.value,
      at = _p,
      put = (yaw: number) => {
        o.position.copy(at).applyMatrix4(this.camp);
        o.rotation.set(0, this.g.at(CAMP.s).yaw + yaw, 0, 'YXZ');
      };
    o.visible = t < UP.there && this.near;
    this.bang.visible = t >= 0 && t < 1.3 && this.near;
    for (const z of this.zeds) z.visible = t < 0 && this.near;
    if (!this.near) return;
    const e = this.eye.uniforms.uTint.value as THREE.Color;
    if (t < 0) {
      // on his back, with his chest going up and down
      const breath = Math.sin(T * 1.7);
      at.copy(BED).add(_q.set(0, 1.5, 3.4));
      put(0.3);
      o.rotation.x = -Math.PI / 2;
      o.scale.set(1, 1, 1 + breath * 0.07);
      this.limbs.forEach((l, i) => l.rotation.set(0, 0, [-0.7, 0.9, -0.2, 0.25][i]));
      e.setRGB(...REGALIA.pink).multiplyScalar(0.12);
      this.zeds.forEach((z, i) => {
        const u = (T * 0.24 + i / 3) % 1;
        z.position.copy(BED).add(_q.set(1.5 + Math.sin(u * 7 + i) * 1.2 + u * 4, 3.5 + u * 15, -2.6)).applyMatrix4(this.camp);
        z.quaternion.copy(game.rig.cam.quaternion);
        z.scale.setScalar(0.5 + u * 0.95);
        z.material.opacity = smooth(0, 0.15, u) * smooth(1, 0.6, u);
      });
      return;
    }
    e.setRGB(...REGALIA.pink).multiplyScalar(1.4);
    o.scale.setScalar(1);
    const run = t > UP.start;
    if (!run) {
      // bolt upright, and off the ground with it
      const u = t / UP.start;
      at.copy(BED).setY(Math.sin(u * Math.PI) * 5);
      put(Math.PI);
      o.rotation.x = lerp(-Math.PI / 2, 0, smooth(0, 0.5, u));
    } else if (t < UP.round) {
      const u = (t - UP.start) / (UP.round - UP.start),
        a = Math.atan2(BED.z - FIRE.z, BED.x - FIRE.x) - u * TAU * 0.82,
        r = lerp(Math.hypot(BED.x - FIRE.x, BED.z - FIRE.z), 7, Math.min(1, u * 3));
      at.set(FIRE.x + Math.cos(a) * r, Math.abs(Math.sin(t * 17)) * 0.7, FIRE.z + Math.sin(a) * r);
      put(Math.atan2(Math.sin(a), -Math.cos(a)));
    } else {
      const u = (t - UP.round) / (UP.there - UP.round),
        a = Math.atan2(BED.z - FIRE.z, BED.x - FIRE.x) - TAU * 0.82;
      at.set(FIRE.x + Math.cos(a) * 7, 0, FIRE.z + Math.sin(a) * 7).lerp(_q.copy(SHIP).setY(0), u);
      at.y = Math.abs(Math.sin(t * 17)) * 0.7 + smooth(0.72, 1, u) * 5;
      put(Math.atan2(SHIP.x - FIRE.x, SHIP.z - FIRE.z));
    }
    const w = Math.sin(t * 19);
    this.limbs.forEach((l, i) => l.rotation.set(i < 2 ? 0.3 * w * (i ? 1 : -1) : run ? w * (i > 2 ? 1.1 : -1.1) : 0, 0, i < 2 ? (i ? 1 : -1) * (2.5 + Math.sin(t * 27 + i) * 0.35) : 0));
    this.bang.position.copy(o.position).y += 9.5 + Math.sin(t * 20) * 0.3;
    this.bang.quaternion.copy(game.rig.cam.quaternion);
    this.bang.scale.setScalar(smooth(0, 0.12, t) * 1.2);
    if (run && Math.random() < dt * 30) this.fx.puff(o.position.x, o.position.y + 0.4, o.position.z, rand(-3, 3), rand(1, 4), rand(-3, 3), rand(0.4, 0.8), rand(0.6, 1.2), 0.9, 0.64, 0.38);
  }
  private near = false;
  private wake(game: GameManager) {
    this.woke = 0;
    this.audio.startle(this.heart.x, this.heart.z);
  }

  /* ---------- the first racer ---------- */
  /** Its hull lies along the course, and what is left of it is a vault with sand for a floor. */
  private hulk() {
    const g = this.g,
      h = g.hulk,
      L = h.half * 2,
      at = this.st.frame(h.s).multiply(M(h.a, 0, 0, 0, h.turn)),
      o = V().setFromMatrixPosition(at);
    h.x = o.x;
    h.y = o.y;
    h.z = o.z;
    h.yaw = g.at(h.s).yaw + h.turn;
    const ground = (x: number, z: number) => g.ground(x, z, h.s),
      floor = (x: number, z: number) => {
        _q.set(x, 0, z).applyMatrix4(at);
        return ground(_q.x, _q.z) - at.elements[13];
      },
      b = quarry(71),
      // its head came off and lies ahead of it on one cheek, looking at the line it was first to cross
      [hx, hz] = [-33, -h.half - 26],
      head = M(hx, floor(hx, hz) + 7.4, hz, -0.12, Math.PI + 0.35, 0.3, 3.7),
      // and its tail stands where it fell
      tail = M(34, 0, h.half - 2, 0.1, 0.3, -0.13);
    racer(b, at, h.half, h.r, RINGS, tail, head, floor);
    this.st.wear(b.build(), 'stone', 0.4, h.s);
    // sand against its foot, down both sides and round what lies apart from it
    for (const k of [-1, 1]) {
      const line = Array.from({ length: 24 }, (_, i) => {
        const z = (k * (i / 23 - 0.5) * 2) * (h.half - 1);
        return V(k * (h.r(z) + 3), 0, z).applyMatrix4(at);
      });
      this.st.sand(drift(line, ground, (p, out, i) => (1.2 + 3 * lee(out.x, out.z)) * smooth(0, 4, i) * smooth(23, 19, i), 13, false), h.s);
    }
    this.st.sand(heap(at.clone().multiply(M(hx, 0, hz)), 17, 21, 2.2, ground), h.s);
    this.st.sand(heap(at.clone().multiply(M(34, 0, h.half - 3)), 9, 11, 2, ground), h.s);
    const p = V(0, 0, 0).applyMatrix4(tail).applyMatrix4(at),
      q = V(-33, 0, -h.half - 24).applyMatrix4(at);
    g.blocks.push({ x: p.x, z: p.z, r: 7, top: p.y + 60 }, { x: q.x, z: q.z, r: 14, top: q.y + 19 });
    for (const k of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const w = V(k * (25 + i * 6.5), 0, -4 + i * 4).applyMatrix4(at);
        g.blocks.push({ x: w.x, z: w.z, r: 11 - i, top: w.y + 14 - i * 2 });
      }
    // the mirror in the ring on its tail, the sun that falls on it, and the runes along its ribs, which wake as somebody flies through
    const disc = new THREE.Mesh(
        new THREE.LatheGeometry([[0, 0.9], [3.2, 0.7], [5.2, 0.2], [5.6, 0.6], [6.2, 0.4], [6.2, -0.4], [0, -0.5]].map(q => new THREE.Vector2(q[0], q[1])), 28).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xffd48a, metalness: 1, roughness: 0.16, envMapIntensity: 1.5, side: THREE.DoubleSide }),
      ),
      ribs = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.022, 5, 30, Math.PI), new THREE.MeshBasicMaterial(), RINGS),
      m = new THREE.Matrix4();
    this.mirror.add(disc);
    this.mirror.position.copy(V(0, 58, 13).applyMatrix4(M(34, 0, h.half - 2, 0.1, 0.3, -0.13)).applyMatrix4(at));
    this.mirror.rotation.y = h.yaw;
    // it comes down at a slant out of a gap in the clouds, wide and soft, on the hull and its tail alike
    const ray = this.ray;
    ray.position.copy(o).add(_p.set(this.mirror.position.x - o.x, 0, this.mirror.position.z - o.z).multiplyScalar(0.55));
    ray.quaternion.setFromUnitVectors(_p.set(0, 1, 0), FALL);
    ray.renderOrder = 4;
    this.glint.renderOrder = 6;
    this.glint.visible = false;
    for (let i = 0; i < RINGS; i++) {
      const z = -h.half + (i + 1) * (L / (RINGS + 1)),
        r = h.r(z) - 0.2;
      ribs.setMatrixAt(i, m.copy(at).multiply(M(0, 0, z, 0, 0, 0, r, r, r)));
      ribs.setColorAt(i, _c.setRGB(0.6, 0.36, 0.1));
    }
    ribs.computeBoundingSphere();
    this.st.add(this.mirror, h.s);
    this.st.add(ray, h.s);
    this.g.root.add(this.glint);
    this.st.add(ribs, h.s);
    return ribs;
  }

  /* ---------- every frame ---------- */
  /** Everything is asleep again, unless the race is only being run again. `saved`: he was up before the storm came, and lives here now that the desert is `free`. If he
      wasn't, there is a cold camp and nobody in it. */
  reset(again: boolean, saved = false, free = false) {
    if (!again || this.cold || this.woke < UP.off) this.woke = -1;
    this.cold = free && !saved;
    if (saved) this.woke = 99;
    this.raiders.woken = this.woke >= 0;
    if (free) this.woke = 99;
    this.hearth.forEach(o => (o.visible = !free || saved));
    if (!again) this.gilt = false;
    if (!this.gilt) this.litT = -1;
    this.was = 0;
    this.flashIn = FLASH.first;
    this.flashT = 9;
    this.glow();
  }
  /** Something went off there, and could be heard this far. */
  hear(p: THREE.Vector3, far: number = HEARD) {
    if (p.distanceToSquared(this.heart) < far * far) this.noise = true;
  }
  /** The mirror swings in the wind, and now and then throws the sun at whoever is flying toward it. */
  private shine(dt: number, game: GameManager) {
    const T = TIME.value,
      k = game.skiff,
      m = this.mirror,
      o = this.glint,
      eye = game.rig.cam.position,
      to = _p.copy(m.position).sub(k.pos),
      toward = k.dead ? 0 : k.vel.dot(to) / Math.max(1, to.length());
    m.children[0].rotation.set(0.12 * Math.sin(T * 0.9), 0.3 * Math.sin(T * 0.63), 0);
    // the gap in the clouds drifts, so the ray comes and goes, and is never quite gone
    this.ray.material.uniforms.uK.value = 0.62 + 0.26 * Math.sin(T * 0.31) + 0.12 * Math.sin(T * 0.83 + 1);
    this.flashT += dt;
    if (toward > FLASH.toward && (this.flashIn -= dt) < 0) {
      this.flashT = 0;
      this.flashIn = rand(...FLASH.gap);
    }
    const u = this.flashT / FLASH.long,
      far = _p.copy(m.position).sub(eye).length(),
      v = u < 1 ? smooth(0, 0.22, u) * smooth(1, 0.4, u) * smooth(24, 80, far) : 0;
    o.visible = v > 0.01;
    if (!o.visible) return;
    o.position.copy(m.position).addScaledVector(_p, -9 / far); // just in front of the stone it hangs in
    o.quaternion.copy(game.rig.cam.quaternion);
    o.scale.setScalar(clamp(far * 0.17, 20, 130) * (0.55 + 0.45 * v));
    o.material.uniforms.uK.value = v;
    o.material.uniforms.uTurn.value = 0.35 + u * 0.5;
  }
  private glow() {
    const h = this.g.hulk;
    for (let i = 0; i < RINGS; i++) {
      const z = -h.half + (i + 1) * ((h.half * 2) / (RINGS + 1)),
        k = this.litT < 0 ? 0 : smooth(0, 0.25, this.litT - Math.abs(z) / 90),
        beat = 1 + 0.18 * Math.sin(TIME.value * 3 - i * 0.6);
      this.ribs.setColorAt(i, _c.setRGB(lerp(0.6, 3.4, k) * beat, lerp(0.36, 2.1, k) * beat, lerp(0.1, 0.55, k) * beat));
    }
    if (this.ribs.instanceColor) this.ribs.instanceColor.needsUpdate = true;
  }
  update(dt: number, game: GameManager, early: boolean) {
    const g = this.g,
      k = game.skiff,
      R = this.raiders;
    this.near = g.s < -640;
    if (this.woke >= 0 && this.woke < 99) {
      this.woke += dt;
      const p = R.late.mark.pos;
      if (this.woke > UP.there && this.woke < UP.off) for (let i = 0; i < 2; i++) this.fx.puff(p.x + rand(-4, 4), p.y - 2, p.z + rand(-4, 4), rand(-9, 9), rand(1, 7), rand(-9, 9), rand(0.5, 1), rand(1, 2.2), 0.9, 0.64, 0.38);
      R.rattle = smooth(UP.there, UP.off, this.woke) * +(this.woke < UP.off);
      if (this.woke >= UP.off && !R.woken) {
        R.woken = true;
        this.woke = 99;
        this.audio.sputter(p.x, p.z);
        this.fx.shock(p.x, p.y - 2, p.z, 20, 0.5, 2, 1.4, 0.6, false);
      }
    }
    if (this.near) {
      if (early && this.woke < 0) {
        const c = this.heart,
          loud = (p: THREE.Vector3, r: number) => p.distanceToSquared(c) < r * r;
        if (loud(k.pos, NEAR) || game.bolts.pool.items.some(b => b.life > 0 && loud(b.p, HEARD)) || game.bay.bombs.items.some(b => b.life > 0 && loud(b.p, HEARD * 1.6)) || this.noise) this.wake(game);
        else if ((this.snoreT -= dt) < 0) {
          this.snoreT = 3.7; // with the rise and fall of his chest
          this.audio.snore(c.x, c.z);
        }
      }
    }
    this.noise = false;
    this.shine(dt, game);
    this.pose(dt, game);
    // through the old ship, first him and then whoever saw it
    const h = g.hulk;
    if (R.woken && !R.gilt && R.late.s > h.s) {
      const { pos: p, vel: v } = R.late.mark;
      R.gilt = true;
      if (!this.gilt) this.litT = 0;
      this.shower(p, v);
      this.audio.fanfare(this.audio.place(p.x, p.z));
    }
    const dx = k.pos.x - h.x,
      dz = k.pos.z - h.z,
      u = dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw),
      v = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw),
      inside = Math.abs(u) < h.half && Math.hypot(v, k.pos.y - h.y) < h.r(u);
    if (inside && this.was * u < 0 && !this.gilt) this.bless(game);
    this.was = inside ? u : 0;
    if (this.litT >= 0) this.litT += dt;
    if (this.near) this.glow();
    // gold comes off the wing tips and hangs in the air like sparks over a fire
    if (this.gilt && !k.dead && k.speed > 12) {
      this.emberT += dt * 34;
      while (this.emberT > 1) {
        this.emberT--;
        const w = k.vent[(Math.random() * 2) | 0];
        this.fx.spark(w.x + rand(-0.4, 0.4), w.y + rand(-0.4, 0.4), w.z + rand(-0.4, 0.4), k.vel.x * 0.4 + rand(-4, 4), k.vel.y * 0.4 + rand(1, 7), k.vel.z * 0.4 + rand(-4, 4), rand(0.4, 1), rand(0.05, 0.1), 3, rand(1.1, 1.7), 0.25, -3, 1);
      }
    }
  }
  private bless(game: GameManager) {
    const k = game.skiff,
      p = k.pos;
    this.litT = 0;
    this.gilt = true;
    k.gild();
    this.audio.fanfare();
    game.rig.punch(6);
    k.kick(1);
    this.shower(p, k.vel);
  }
  /** What comes down off the ribs on whoever goes through. */
  private shower(p: THREE.Vector3, v: THREE.Vector3) {
    this.fx.shock(p.x, p.y, p.z, 18, 0.5, 3, 1.9, 0.5, false);
    for (let i = 0; i < 70; i++) {
      const a = rand(TAU);
      this.fx.spark(p.x + Math.cos(a) * 10, p.y + Math.sin(a) * 8, p.z, v.x * 0.9 + Math.cos(a) * -9, v.y + Math.sin(a) * -9, v.z * 0.9, rand(0.6, 1.5), rand(0.1, 0.28), 3.4, 2, 0.5, 0, 0.6);
    }
  }
}
const _p = V(),
  _q = V(),
  _c = new THREE.Color();
