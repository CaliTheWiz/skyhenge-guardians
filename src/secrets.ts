/* SKYHENGE GUARDIANS / secrets.ts
   What there is to find if you turn round before the race and fly all the way back. A camp with a raider who has slept through the
   call to the line: wake him, and there are five in the race. And the ship that raced here first, of stone, sunk in the sand and
   broken open at both ends: whoever flies through it leaves gold behind them. Smoke stands over the one, and the sun falls on the other. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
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
const gold = { gold: 1, jitter: 0.1 };
/** Where the camp is, and where in it: x to the right, z back the way you came. */
const CAMP = { s: -1330, a: 34 } as const,
  SHIP = V(-19, 3.3, -6),
  BED = V(5, 0, 4),
  FIRE = V(-4, 0, 2),
  NEAR = 36, // a ship this close wakes anybody
  HEARD = 24; // and so does a shot
/** How long he takes to come to his senses, run round his fire, and get to his ship and off the ground. */
const UP = { start: 0.45, round: 1.9, there: 2.7, off: 3.5 } as const;
const TONES = [0xb59a72, 0xa88a62, 0xc2a981, 0x9a7f5b];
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
    const b = new GeoBatch(seeded(12), 0),
      at = this.camp,
      put = (q: THREE.BufferGeometry, m: THREE.Matrix4, c: number, o = {}) => b.add(q, at.clone().multiply(m), c, { jitter: 0.1, ...o }),
      cloth = [0x8c1f1c, 0xd8c49a],
      T = M(19, 0, 10, 0, -0.95);
    // a tent of striped cloth, open toward the fire, that sags between its poles
    const n = 10,
      col = new THREE.Color();
    for (const k of [-1, 1])
      for (let i = 0; i < n; i++) {
        const z0 = -9 + (i * 18) / n,
          z1 = z0 + 18 / n,
          top = (z: number) => 12 - 1.3 * Math.sin(((z + 9) / 18) * Math.PI);
        for (let j = 0; j < 4; j++) {
          const p = (z: number, u: number) => V(k * 11 * u, top(z) * (1 - u) - 1.6 * Math.sin(u * Math.PI) + 0.2, z).applyMatrix4(T).applyMatrix4(at),
            u0 = j / 4,
            u1 = (j + 1) / 4;
          col.setHex(cloth[i % 2]).multiplyScalar(0.92 + b.rng() * 0.12);
          const [p0, p1, p2, p3] = [p(z0, u0), p(z1, u0), p(z0, u1), p(z1, u1)];
          b.tri(p0, p2, p1, col);
          b.tri(p1, p2, p3, col);
          b.tri(p0, p1, p2, col);
          b.tri(p1, p3, p2, col);
        }
      }
    for (const z of [-9.4, 9.4]) put(cyl(0.3, 0.4, 15, 6), T.clone().multiply(M(0, 6.6, z)), 0x5a3a20);
    put(cyl(0.22, 0.22, 21, 6), T.clone().multiply(M(0, 12, 0, Math.PI / 2)), 0x5a3a20);
    // his rug and what is left of supper
    put(box(9, 0.3, 13), M(BED.x, 0.15, BED.z, 0, 0.3), 0x14646a);
    put(box(7.6, 0.34, 11.4), M(BED.x, 0.17, BED.z, 0, 0.3), 0xc98a24);
    put(box(6.6, 0.38, 10.2), M(BED.x, 0.19, BED.z, 0, 0.3), 0x14646a);
    for (const [x, z, r] of [[11, -4, 1.5], [13.5, -5.6, 1.9], [10.6, -7.4, 1.2], [-13, 12, 1.7], [-10.4, 13.4, 1.3]] as const) {
      put(new THREE.IcosahedronGeometry(r, 1), M(x, r * 0.9, z, 0, x, 0, 1, 1.15, 1), 0xb5653a);
      put(cyl(r * 0.5, r * 0.34, r * 0.8, 8), M(x, r * 2.1, z), 0xc98a24);
    }
    for (let i = 0; i < 9; i++) {
      const t = (i / 9) * TAU;
      put(new THREE.IcosahedronGeometry(1, 0), M(FIRE.x + Math.cos(t) * 3.1, 0.4, FIRE.z + Math.sin(t) * 3.1, t, t, 0, 1.1, 0.8, 0.9), 0x7d6448);
      if (i < 5) put(cyl(0.34, 0.42, 5, 5), M(FIRE.x, 0.9, FIRE.z, 1.25, t * 1.8, 0), 0x3a2414);
    }
    // the flag of a racer, on a pole that has begun to lean
    put(cyl(0.3, 0.46, 34, 6), M(-9, 16, 13, 0, 0, 0.1), 0x5a3a20);
    put(new THREE.OctahedronGeometry(1.4, 0), M(-10.7, 33.4, 13), 0xf2b640);
    const m = new THREE.Mesh(b.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.7 }));
    m.castShadow = m.receiveShadow = true;
    this.st.add(m, CAMP.s);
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
    game.progress.spare(true); // for good, so that nobody has to come back here after closing the game
    this.audio.startle(this.heart.x, this.heart.z);
    game.find('sleeper');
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
    this.st.own(
      g.main,
      h.s,
      b => {
        const rng = seeded(71),
          put = (q: THREE.BufferGeometry, m: THREE.Matrix4, c = TONES[(rng() * 4) | 0], w: object = { rough: 0.35, jitter: 0.12 }) => b.add(q, at.clone().multiply(m), c, w),
          n = 11,
          step = L / RINGS;
        for (let i = 0; i < RINGS; i++) {
          const z = -h.half + (i + 0.5) * step,
            r = h.r(z) + 1.4;
          for (let j = 0; j < n; j++) {
            const t = -0.12 + ((j + 0.5) / n) * (Math.PI + 0.24),
              edge = i === 0 || i === RINGS - 1;
            // what has fallen in: more of it toward the ends, where it broke
            if (rng() < (edge ? 0.42 : 0.1) && j > 1 && j < n - 2) continue;
            const k = rng() * 0.5;
            put(box(3, ((Math.PI + 0.24) / n) * (r + 1.5), step - 0.5), M(Math.cos(t) * (r + k), Math.sin(t) * (r + k), z, 0, 0, t));
          }
          if (i % 2) continue;
          // its ribs, and the keel that runs over them
          for (let j = 0; j < 12; j++) {
            const t = ((j + 0.5) / 12) * Math.PI;
            put(box(2.4, (Math.PI / 12) * (r + 3.4), 2), M(Math.cos(t) * (r + 2.4), Math.sin(t) * (r + 2.4), z, 0, 0, t), 0xffffff, gold);
          }
        }
        for (let i = 0; i < RINGS; i++) if (i !== 4 && i !== 9) put(box(4.4, 5, step - 0.4), M(0, h.r(-h.half + (i + 0.5) * step) + 5, -h.half + (i + 0.5) * step), 0x8f7550);
        // wings, spread on the sand the way it came down, feather by feather
        for (const k of [-1, 1])
          for (let i = 0; i < 7; i++) {
            const long = 66 - i * 6.6,
              z = -20 + i * 8.6;
            put(new THREE.OctahedronGeometry(1, 0), M(k * (15 + long * 0.42), 10.4 - i * 0.7, z + long * 0.2, 0, k * -0.4, k * -0.26, long * 0.56, 2.6, 6.4));
            put(new THREE.OctahedronGeometry(1, 0), M(k * (15 + long * 0.42), 12 - i * 0.7, z + long * 0.2, 0, k * -0.4, k * -0.26, long * 0.5, 1.7, 1.2), 0xffffff, gold);
          }
        // its head came off and lies ahead of it, looking at the line it was first to cross
        const H = M(-33, 3.4, -h.half - 26, 0.2, 0.35, 0.24, 1.45),
          part = (q: THREE.BufferGeometry, m: THREE.Matrix4, c?: number, w?: object) => put(q, H.clone().multiply(m), c, w);
        part(new THREE.IcosahedronGeometry(9, 1), M(0, 2, 5, 0, 0, 0, 0.8, 0.85, 1.35), 0xc2a981);
        // a hawk's: a beak in three pieces that hooks down, a brow over each eye, and feathers of stone laid back over the crown
        for (const [y, z, tilt, w, l] of [[2.6, -8.6, 0.05, 5, 6], [1.9, -13.4, 0.3, 3.7, 5.4], [-0.7, -17, 0.95, 2.2, 5]] as const) part(new THREE.OctahedronGeometry(1, 0), M(0, y, z, -tilt, 0, 0, w, w * 0.8, l), 0xffffff, gold);
        for (const k of [-1, 1]) {
          part(new THREE.IcosahedronGeometry(1.7, 1), M(k * 6, 4.4, -2.4), 0xffffff, gold);
          part(new THREE.OctahedronGeometry(1, 0), M(k * 5.4, 6.6, -1.6, 0.2, k * -0.35, k * 0.3, 2.2, 1.2, 6));
        }
        for (let i = 0; i < 9; i++) part(new THREE.OctahedronGeometry(1, 0), M(((i % 3) - 1) * 4.6, 8.6 - Math.abs((i % 3) - 1) * 1.8, 2 + ((i / 3) | 0) * 5.4, 0.22, 0, ((i % 3) - 1) * -0.4, 2.7, 1.1, 5.4), i % 2 ? 0xa88a62 : 0xcfae7c);
        // and its tail stands where it fell, with the ring on it that every gate here has had since
        const T = M(34, 0, h.half - 2, 0.1, 0.3, -0.13);
        for (let i = 0; i < 6; i++) put(box(3.6, 9.6, 17 - i * 1.7), T.clone().multiply(M(0, 3 + i * 8.6, i * 2.2, 0.16)));
        for (let i = 0; i < 14; i++) {
          const t = (i / 14) * TAU;
          put(box(3, 4.2, 3.4), T.clone().multiply(M(0, 58 + Math.sin(t) * 9, 13 + Math.cos(t) * 9, -t)), i % 2 ? 0xcfae7c : 0xffffff, i % 2 ? { rough: 0.2 } : gold);
        }
        const p = V(0, 0, 0).applyMatrix4(T).applyMatrix4(at),
          q = V(-33, 0, -h.half - 24).applyMatrix4(at);
        g.blocks.push({ x: p.x, z: p.z, r: 7, top: p.y + 60 }, { x: q.x, z: q.z, r: 14, top: q.y + 19 });
        for (const k of [-1, 1])
          for (let i = 0; i < 6; i++) {
            const w = V(k * (25 + i * 6.5), 0, -4 + i * 4).applyMatrix4(at);
            g.blocks.push({ x: w.x, z: w.z, r: 11 - i, top: w.y + 14 - i * 2 });
          }
      },
      0.5,
    );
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
  /** Everything is asleep again, unless the race is only being run again. `saved`: he has been woken before, and is up. In the `free` desert, if he
      never was, there is a cold camp and nobody in it. */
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
    game.find('racer');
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
