/* SKYHENGE GUARDIANS / rubble.ts
   What flies about in the scorpion's den besides the scorpion. Rock that its charges shake loose from the roof: dust pours down where a
   piece is about to come, all the way to the ground, so it can be seen from any height. And the void's poison, which its sting throws
   in strings of drops: each bursts into a cloud that hangs in the air for a while and shuts that part of the den. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { FUME, FUMES } from './fumes';
import { GL_NOISE, TIME } from './textures';
import { GeoBatch, M } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { PlayerSkiff } from './entities';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ROCKS = 28,
  DROPS = 22,
  LONG = 118, // of the dust that pours before a rock
  FALL = 92, // metres a second, each second
  STAY = 5; // seconds a cloud hangs
/** How a hit is dealt: how much, and which way it throws the ship. */
export type Hurt = (n: number, x: number, z: number) => boolean;

interface Rock {
  /** Waiting for its turn, pouring dust, on its way, or lying where it fell. */
  state: 'none' | 'wait' | 'pour' | 'fly' | 'rest';
  t: number;
  wait: number;
  r: number;
  /** It was thrown, and comes with no dust. */
  thrown: boolean;
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly turn: THREE.Euler;
  readonly spin: THREE.Vector3;
}
export class Rubble {
  private readonly rocks: Rock[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly dust: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly grow: THREE.InstancedBufferAttribute;

  constructor(
    private readonly g: Gorge,
    rock: THREE.Material,
    plain: (q: THREE.BufferGeometry, cave?: number) => THREE.BufferGeometry,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const b = new GeoBatch(seeded(8));
    b.add(new THREE.IcosahedronGeometry(1, 1), M(0, 0, 0, 0, 0, 0, 1, 0.84, 0.92), 0xffffff, { rough: 0.5, jitter: 0.16 });
    b.add(new THREE.IcosahedronGeometry(0.6, 0), M(0.5, 0.5, 0.2), 0xffffff, { rough: 0.3, jitter: 0.16 });
    b.add(new THREE.IcosahedronGeometry(0.55, 0), M(-0.5, -0.3, 0.45), 0xffffff, { rough: 0.3, jitter: 0.16 });
    this.mesh = new THREE.InstancedMesh(plain(b.build(), 0.35), rock, ROCKS);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    const q = new THREE.CylinderGeometry(0.8, 1, 1, 14, 6, true).translate(0, 0.5, 0);
    this.grow = new THREE.InstancedBufferAttribute(new Float32Array(ROCKS), 1);
    q.setAttribute('aK', this.grow);
    this.dust = new THREE.InstancedMesh(
      q,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: 'attribute float aK; varying vec2 vU; varying float vR, vK; void main(){ vU = uv; vK = aK; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vR = abs(dot(normalize(normalMatrix * mat3(instanceMatrix) * vec3(normal.x, 0., normal.z)), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; varying float vR, vK; uniform float uTime; ${GL_NOISE}
          void main(){ float n = vn(vec2(vU.x * 14., vU.y * 3. + uTime * 4.)) * .6 + vn(vec2(vU.x * 34., vU.y * 6. + uTime * 7.)) * .4;
          float run = smoothstep(1. - vK * 1.9, 1.25 - vK * 1.9, vU.y); // it comes down from the top
          gl_FragColor = vec4(mix(vec3(.95, .58, .24), vec3(1.5, 1.0, .5), n), smoothstep(.2, .95, n) * run * vR * vR * smoothstep(0., .1, vU.y) * smoothstep(1., .85, vU.y) * .75); }`,
      }),
      ROCKS,
    );
    for (const m of [this.mesh, this.dust]) {
      m.frustumCulled = false;
      m.visible = false;
      g.root.add(m);
    }
    for (let i = 0; i < ROCKS; i++) this.rocks.push({ state: 'none', t: 0, wait: 0, r: 1, thrown: false, p: V(), v: V(), turn: new THREE.Euler(), spin: V() });
  }
  clear() {
    for (const o of this.rocks) o.state = 'none';
    this.mesh.visible = this.dust.visible = false;
  }
  private free() {
    return this.rocks.find(o => o.state === 'none') ?? this.rocks.find(o => o.state === 'rest');
  }
  /** Shakes a piece loose from the roof over a place in the den, `wait` seconds from now. */
  drop(x: number, z: number, wait: number, r = rand(4.5, 8)) {
    const o = this.free(),
      d = this.g.den;
    if (!o) return;
    const far = d.far(x, z),
      k = far > d.r - 14 ? (d.r - 14) / far : 1;
    o.state = 'wait';
    o.t = 0;
    o.wait = wait;
    o.r = r;
    o.thrown = false;
    o.p.set(d.x + (x - d.x) * k, 0, d.z + (z - d.z) * k);
    o.p.y = d.top(o.p.x, o.p.z) + r;
    o.v.set(0, 0, 0);
    this.roll(o);
  }
  /** Throws a lump at a place, to get there in `t` seconds. */
  hurl(from: THREE.Vector3, to: THREE.Vector3, t: number, r = 3.2) {
    const o = this.free();
    if (!o) return;
    o.state = 'fly';
    o.t = 0;
    o.r = r;
    o.thrown = true;
    o.p.copy(from);
    o.v.copy(to).sub(from).multiplyScalar(1 / t);
    o.v.y += 0.5 * 34 * t;
    this.roll(o);
  }
  private roll(o: Rock) {
    o.turn.set(rand(TAU), rand(TAU), 0);
    o.spin.set(rand(-3, 3), rand(-2, 2), rand(-3, 3));
  }
  update(dt: number, k: PlayerSkiff, hurt: Hurt) {
    let any = false,
      pours = false;
    this.rocks.forEach((o, i) => {
      if (o.state === 'none') {
        this.mesh.setMatrixAt(i, _none);
        this.dust.setMatrixAt(i, _none);
        return;
      }
      any = true;
      o.t += dt;
      let size = o.r,
        pour = 0;
      if (o.state === 'wait') {
        size = 0;
        if (o.t > o.wait) {
          o.state = 'pour';
          o.t = 0;
          this.audio.burrow(o.p.x, o.p.z, 0.8);
        }
      } else if (o.state === 'pour') {
        pour = smooth(0, 0.8, o.t);
        size = o.r * smooth(0.2, 0.7, o.t);
        o.turn.x += Math.sin(o.t * 50) * 0.02; // it works itself loose
        if (o.t > 0.95) {
          o.state = 'fly';
          o.t = 0;
          o.v.y = -8;
        }
      } else if (o.state === 'fly') {
        o.v.y -= (o.thrown ? 34 : FALL) * dt;
        o.p.addScaledVector(o.v, dt);
        o.turn.x += o.spin.x * dt;
        o.turn.y += o.spin.y * dt;
        o.turn.z += o.spin.z * dt;
        pour = o.thrown ? 0 : 1 - smooth(0.2, 0.9, o.t);
        if (Math.random() < dt * 40) this.fx.puff(o.p.x + rand(-2, 2), o.p.y + o.r, o.p.z + rand(-2, 2), 0, -4, 0, rand(0.4, 0.9), rand(1, 2.4), 0.8, 0.55, 0.32);
        if (!k.phased && o.p.distanceToSquared(k.pos) < (o.r + 2) ** 2) {
          const dx = k.pos.x - o.p.x,
            dz = k.pos.z - o.p.z,
            d = Math.hypot(dx, dz) || 1;
          if (hurt(o.thrown ? 9 : 14, dx / d, dz / d)) k.vel.set(k.vel.x * 0.5 + (dx / d) * 24, Math.min(k.vel.y, -14), k.vel.z * 0.5 + (dz / d) * 24);
          this.smash(o);
          o.state = 'none';
          return;
        }
        const low = this.g.height(o.p.x, o.p.z);
        if (o.p.y < low + o.r * 0.35 || o.t > 6) {
          this.land(o, low);
          if (o.thrown) o.state = 'none';
          else {
            o.state = 'rest';
            o.t = 0;
            o.p.y = low + o.r * 0.35;
          }
        }
      } else {
        // the sand takes it
        size = o.r;
        o.p.y -= dt * o.r * 0.55 * smooth(2.4, 3.4, o.t);
        if (o.t > 6) o.state = 'none';
      }
      this.mesh.setMatrixAt(i, _m.compose(o.p, _q.setFromEuler(o.turn), _s.setScalar(size || 1e-4)));
      if (pour > 0.01) {
        pours = true;
        const d = this.g.den,
          low = d.floor(o.p.x, o.p.z);
        this.dust.setMatrixAt(i, _m.compose(_p.set(o.p.x, low, o.p.z), _q.identity(), _s.set(o.r * 1.05, Math.min(LONG, d.top(o.p.x, o.p.z) - low + 4), o.r * 1.05)));
      } else this.dust.setMatrixAt(i, _none);
      this.grow.setX(i, pour);
    });
    this.mesh.visible = any;
    this.dust.visible = pours;
    if (!any) return;
    this.mesh.instanceMatrix.needsUpdate = this.dust.instanceMatrix.needsUpdate = this.grow.needsUpdate = true;
  }
  private smash(o: Rock) {
    const p = o.p;
    this.audio.slam(p.x, p.z);
    for (let i = 0; i < 16; i++) this.fx.shard(p.x + rand(-o.r, o.r) * 0.5, p.y, p.z + rand(-o.r, o.r) * 0.5, rand(-22, 22), rand(-4, 20), rand(-22, 22), rand(0.7, 1.5), rand(0.5, 1.6), 0.6, 0.4, 0.26);
  }
  private land(o: Rock, low: number) {
    const { x, z } = o.p,
      n = o.thrown ? 8 : 20;
    if (!o.thrown) this.audio.slam(x, z);
    else this.audio.burst(x, z);
    this.fx.shock(x, low + 1, z, o.r * 4, 0.45, 1.1, 0.75, 0.42);
    for (let i = 0; i < n; i++) {
      const a = rand(TAU);
      this.fx.puff(x + Math.cos(a) * o.r, low + 1, z + Math.sin(a) * o.r, Math.cos(a) * rand(6, 20), rand(3, 16), Math.sin(a) * rand(6, 20), rand(0.6, 1.3), rand(1.4, 3.2), 0.8, 0.55, 0.32);
      if (i % 2) this.fx.shard(x, low + 1, z, Math.cos(a) * rand(6, 24), rand(6, 24), Math.sin(a) * rand(6, 24), rand(0.8, 1.6), rand(0.4, 1.3), 0.6, 0.4, 0.26);
    }
  }
}

interface Drop {
  /** On its way, or a cloud. */
  state: 'none' | 'fly' | 'hang';
  t: number;
  /** Seconds until it bursts. */
  fuse: number;
  r: number;
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
}
export class Venom {
  private readonly drops: Drop[] = [];
  private readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly how: THREE.InstancedBufferAttribute;
  private lastT = 0;

  constructor(
    g: Gorge,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const q = new THREE.IcosahedronGeometry(1, 4);
    // how solid it is, how far it has thinned out, and a number of its own
    this.how = new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 3), 3);
    q.setAttribute('aHow', this.how);
    this.mesh = new THREE.InstancedMesh(
      q,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: TIME, uFume: FUME },
        vertexShader: `attribute vec3 aHow; varying vec3 vN, vV, vP, vHow; uniform float uTime; ${GL_NOISE}
          void main(){ vHow = aHow; vec3 n = position; float w = (1. - aHow.x) * .22 * (vn(n.xy * 2.6 + aHow.z * 9. + uTime * .5) + vn(n.zy * 2.6 - uTime * .4) - 1.);
          vec4 w4 = instanceMatrix * vec4(position * (1. + w), 1.); vP = position * 2.2 + aHow.z * 7.; vN = normalize(mat3(instanceMatrix) * position); vV = w4.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w4; }`,
        // thick in the middle like smoke, dark as the void inside, and burning at the edges of the darkness
        fragmentShader: `varying vec3 vN, vV, vP, vHow; uniform float uTime; ${FUMES}
          void main(){ float f = clamp(-dot(normalize(vN), normalize(vV)), 0., 1.), n = fume(vP.xy * .9 + vec2(uTime * .22, vP.z)) * .6 + fume(vP.yz * 1.5 - vec2(uTime * .3, vP.x)) * .4;
          float body = smoothstep(.0, .75, f + (n - .5) * .9), gone = smoothstep(vHow.y * 1.2 - .25, vHow.y * 1.2 + .05, n);
          float heart = smoothstep(.45, .95, f + (n - .5) * .7), vein = thread(vP.xy * .8 + n * .7 - vec2(uTime * .16, vP.z)) * (.4 + n);
          vec3 c = mix(vec3(.42, 1.35, .10), vec3(.035, .01, .07), heart) + vec3(.55, 1.6, .12) * vein * (.35 + .5 * f);
          vec3 wet = mix(vec3(.05, .015, .08), vec3(.8, 2.3, .22), pow(1. - f, 1.6)) + vec3(1.4, 2.4, 1.) * pow(f, 18.);
          gl_FragColor = vec4(mix(c, wet, vHow.x), mix(body * gone * .74, 1., vHow.x)); }`,
      }),
      DROPS,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    g.root.add(this.mesh);
    for (let i = 0; i < DROPS; i++) this.drops.push({ state: 'none', t: 0, fuse: 1, r: 1, p: V(), v: V() });
  }
  clear() {
    for (const o of this.drops) o.state = 'none';
    this.mesh.visible = false;
  }
  /** One drop, which bursts after `fuse` seconds. */
  spit(from: THREE.Vector3, to: THREE.Vector3, speed: number) {
    const o = this.drops.find(q => q.state === 'none') ?? this.drops.reduce((p, q) => (q.t > p.t ? q : p));
    const far = from.distanceTo(to);
    o.state = 'fly';
    o.t = 0;
    o.fuse = clamp(far / speed, 0.25, 1.8);
    o.r = rand(9, 12.5);
    o.p.copy(from);
    o.v.copy(to).sub(from).multiplyScalar(1 / o.fuse);
  }
  update(dt: number, k: PlayerSkiff, hurt: Hurt) {
    let any = false;
    this.lastT -= dt;
    this.drops.forEach((o, i) => {
      if (o.state === 'none') {
        this.mesh.setMatrixAt(i, _none);
        return;
      }
      any = true;
      o.t += dt;
      const p = o.p,
        near = p.distanceTo(k.pos);
      let r = 1.9,
        wet = 1,
        thin = 0;
      if (o.state === 'fly') {
        p.addScaledVector(o.v, dt);
        r = 1.9 + 0.25 * Math.sin(o.t * 30);
        if (Math.random() < 0.7) this.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), o.v.x * 0.15, o.v.y * 0.15 - 4, o.v.z * 0.15, rand(0.3, 0.7), rand(0.12, 0.26), 0.7, 2, 0.2, 14, 1);
        const hit = near < 4 && !k.phased;
        if (hit) hurt(9, Math.sign(o.v.x) || 1, 0);
        if (hit || o.t > o.fuse) {
          o.state = 'hang';
          o.t = 0;
          o.v.multiplyScalar(0.12);
          this.audio.splat();
          this.fx.shock(p.x, p.y, p.z, o.r * 1.7, 0.35, 0.7, 1.9, 0.2, false);
          for (let j = 0; j < 12; j++) this.fx.spark(p.x, p.y, p.z, rand(-24, 24), rand(-20, 20), rand(-24, 24), rand(0.3, 0.8), rand(0.14, 0.3), 0.7, 2.1, 0.2, 16, 1.4);
        }
      } else {
        const born = smooth(0, 0.4, o.t);
        o.v.multiplyScalar(Math.exp(-1.6 * dt));
        p.addScaledVector(o.v, dt);
        p.y -= dt * 0.9; // heavier than air
        r = lerp(1.9, o.r, born) * (1 + 0.03 * Math.sin(o.t * 2 + i));
        wet = 1 - smooth(0, 0.25, o.t);
        thin = smooth(STAY - 1.3, STAY, o.t);
        if (o.t > 0.25 && thin < 0.6 && near < r * 0.86 && this.lastT < 0 && !k.phased) {
          this.lastT = 0.7;
          hurt(7, 0, 0);
          this.audio.sizzle();
        }
        if (o.t > STAY) o.state = 'none';
      }
      this.mesh.setMatrixAt(i, _m.compose(p, _q.identity(), _s.setScalar(r)));
      this.how.setXYZ(i, wet, thin, i * 0.37);
    });
    this.mesh.visible = any;
    if (any) this.mesh.instanceMatrix.needsUpdate = this.how.needsUpdate = true;
  }
}
const _none = new THREE.Matrix4().makeScale(0, 0, 0),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _p = V(),
  _s = V();
