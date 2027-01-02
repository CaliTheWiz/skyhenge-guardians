/* SKYHENGE GUARDIANS / icerings.ts
   Rings for the fight with the octopus, over the ice and under it: whoever flies through one is mended a little, gets some boost back and is thrown on. Each is a wreath of blocks of the same stone as the
   great ring round them, with nothing that holds them but the light in the middle. So they give way: an arm that is swung through one pushes the blocks apart, and they come together again behind it. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, damp, rand, seeded, smooth } from './config';
import { GL_AIRY, aired } from './icelook';
import { CARVED, patinaMaterial } from './patina';
import { TIME } from './textures';
import { GeoBatch, M, PropBatch, box, cyl } from './world';
import type { PlayerSkiff } from './entities';
import type { Air } from './icelook';
import type { Prop } from './world';

/** How wide it is inside, how near its middle counts as through it, of how many blocks it is, and how many seconds it takes until it has its light back. */
const R = 15,
  REACH = 19,
  BLOCKS = 12,
  BACK = 11;
export const GIFT = { hull: 0.16, boost: 0.5, kick: 0.8 } as const;

interface Ring {
  readonly at: THREE.Vector3;
  readonly q: THREE.Quaternion;
  readonly blocks: { prop: Prop; off: THREE.Vector3; v: THREE.Vector3 }[];
  readonly light: Prop;
  /** Seconds since it came up, or below 0 until it does, and since it was used. */
  age: number;
  t: number;
  lit: number;
  /** Which side of it the ship was on. */
  side: number;
}

export class IceRings {
  readonly all: Ring[] = [];
  readonly root = new THREE.Group();
  /** Somebody has gone through one, and how much they needed it, 0 to 1. */
  onPass: (at: THREE.Vector3, q: THREE.Quaternion) => void = () => {};
  /** The blocks of one begin to come up, or an arm has gone through it. */
  onRise: (at: THREE.Vector3) => void = () => {};
  onPart: (at: THREE.Vector3) => void = () => {};
  private parted = 0;

  constructor(
    private readonly air: Air,
    private readonly n: number,
  ) {}
  raise(to: THREE.Object3D) {
    const { root, n, air } = this,
      r = seeded(611),
      b = new GeoBatch(seeded(612), 0.05),
      half = (Math.PI / BLOCKS) * R;
    b.patina = true;
    // one block, its middle at the origin and the middle of the ring toward -x
    b.add(box(4.6, half * 2 - 1, 5.4), null, CARVED.stone[1], { rough: 0.3, jitter: 0.08 });
    b.add(box(0.8, half * 2 - 0.4, 6.2), M(-2.5, 0, 0), 0xffffff, { gold: 1, jitter: 0.1 });
    for (const z of [-1, 1]) b.add(cyl(0.9, 1.2, 0.5, 6).rotateX((z * Math.PI) / 2), M(0.2, 0, z * 2.8), 0xffffff, { gold: 1 });
    b.add(cyl(0.05, 1.5, 5.6, 4).rotateZ(-Math.PI / 2), M(4.8, 0, 0), CARVED.stone[0], { rough: 0.2, jitter: 0.1 });
    const stones = new PropBatch(root, carveGeometry(b.build(), 0.35), patinaMaterial('stone', { envMapIntensity: 1.2 }, { wear: 1, dirt: 0.3, gild: 1 }, aired(air, 1), 'iced-ring'), n * BLOCKS, { still: false }),
      lights = new PropBatch(root, new THREE.CircleGeometry(R, 48), lightMaterial(air.u), n, { data: { aK: 2 }, order: 4, still: false });
    for (let i = 0; i < n; i++) {
      const light = lights.add();
      light.data.aK.set([0, r()]);
      this.all.push({ at: new THREE.Vector3(), q: new THREE.Quaternion(), blocks: Array.from({ length: BLOCKS }, () => ({ prop: stones.add(), off: new THREE.Vector3(), v: new THREE.Vector3() })), light, age: -1, t: 99, lit: 0, side: 0 });
    }
    root.visible = false;
    to.add(root);
  }
  /** Sets them out: where each stands, and which way one goes through it. They come up one after another. */
  set(where: readonly (readonly [at: THREE.Vector3, yaw: number])[], at = 0) {
    this.root.visible = true;
    this.all.forEach((g, i) => {
      const w = where[i];
      g.age = w ? at - i * 0.16 : -1e9;
      g.t = 99;
      g.lit = g.side = 0;
      if (!w) return;
      g.at.copy(w[0]);
      g.q.setFromEuler(_e.set(0, w[1], 0));
      for (const b of g.blocks) {
        b.off.set(0, 0, 0);
        b.v.set(0, 0, 0);
      }
    });
  }
  hide() {
    this.root.visible = false;
  }
  get on() {
    return this.root.visible;
  }
  /** `below` is whether one is under the ice: those on the other side are left alone. `gaps` gives how far a place is from whatever moves about there, and which way out of that is. */
  update(dt: number, ship: PlayerSkiff, playing: boolean, here: (at: THREE.Vector3) => boolean, push: (p: THREE.Vector3, far: number, to: THREE.Vector3) => number, near: (at: THREE.Vector3) => boolean) {
    if (!this.on) return;
    this.parted = Math.max(0, this.parted - dt);
    const t = TIME.value;
    this.all.forEach((g, n) => {
      const was = g.age;
      g.age += dt;
      const shown = g.age >= 0 && here(g.at);
      g.light.visible = shown;
      for (const b of g.blocks) b.prop.visible = shown;
      if (!shown) return void (g.side = 0);
      if (was < 0) this.onRise(g.at);
      g.t += dt;
      const fresh = g.t > BACK,
        up = smooth(0.9, 1.6, g.age);
      g.lit = damp(g.lit, fresh ? up : 0, fresh ? 2 : 11, dt);
      g.light.data.aK[0] = g.lit + 2 * smooth(0.3, 0, g.t);
      g.light.position.copy(g.at);
      g.light.quaternion.copy(g.q);
      g.light.scale.setScalar(0.3 + 0.7 * Math.max(g.lit, smooth(0.5, 0, g.t)));
      const busy = near(g.at),
        // flung round as somebody goes through, and slowly round all the time
        spin = t * 0.16 + n + 2.6 * (1 - Math.exp(-3 * Math.min(g.t, 9))) * (g.t < 99 ? 1 : 0),
        wide = R + 2.9 + 3.4 * Math.exp(-3.2 * g.t) * Math.sin(Math.min(g.t * 9, Math.PI)) + 0.25 * Math.sin(t * 1.6 + n * 2);
      let far = 0;
      g.blocks.forEach((b, i) => {
        const a = (i / BLOCKS) * TAU + spin,
          // out of the ice one by one, past where they belong, and back
          k = smooth(i * 0.045, i * 0.045 + 0.75, g.age),
          over = Math.sin(Math.min(1, g.age / 1.3) * Math.PI) * 5;
        _p.set(Math.cos(a) * wide, Math.sin(a) * wide, 0).applyQuaternion(g.q).add(g.at);
        _p.y -= (1 - k) * 90 - over * k;
        b.v.addScaledVector(b.off, -30 * dt).multiplyScalar(Math.exp(-4.4 * dt));
        if (busy) {
          _a.copy(_p).add(b.off);
          const d = push(_a, 7, _b);
          if (d < 7) b.v.addScaledVector(_b, (7 - d) * 46 * dt);
        }
        b.v.clampLength(0, 130);
        b.off.addScaledVector(b.v, dt).clampLength(0, 46);
        far = Math.max(far, b.off.length());
        b.prop.position.copy(_p).add(b.off);
        b.prop.quaternion.copy(g.q).multiply(_q.setFromAxisAngle(Z, a));
        if (b.off.lengthSq() > 1) b.prop.quaternion.multiply(_q.setFromAxisAngle(_b.set(Math.sin(i * 3), Math.cos(i * 5), 0.4).normalize(), b.off.length() * 0.06));
        b.prop.scale.setScalar(0.2 + 0.8 * k);
      });
      if (far > 11 && !this.parted) {
        this.parted = 1.1;
        this.onPart(g.at);
      }
      if (!playing) return;
      _p.subVectors(ship.pos, g.at).applyQuaternion(_q.copy(g.q).invert());
      const side = Math.sign(_p.z) || 1,
        from = g.side;
      g.side = Math.abs(_p.z) < 60 ? side : 0;
      if (!from || from === side || !g.side || Math.hypot(_p.x, _p.y) > REACH || !fresh || up < 1) return;
      g.t = 0;
      const { st } = ship;
      ship.hull = Math.min(st.hull, ship.hull + st.hull * GIFT.hull);
      ship.boost = Math.min(st.cell, ship.boost + st.cell * GIFT.boost);
      ship.kick(GIFT.kick);
      this.onPass(g.at, g.q);
    });
  }
}
/** Sparks go out along the rim of one: where they start, and which way they fly. */
export const rim = (at: THREE.Vector3, q: THREE.Quaternion, a: number, p: THREE.Vector3, v: THREE.Vector3) => {
  p.set(Math.cos(a) * R, Math.sin(a) * R, 0).applyQuaternion(q);
  v.copy(p).multiplyScalar(0.9).addScaledVector(_b.set(-Math.sin(a), Math.cos(a), 0).applyQuaternion(q), rand(8, 20));
  p.add(at);
};
const _p = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  Z = new THREE.Vector3(0, 0, 1);

/** The light in one: the sea as it was, turning, with sun on it. It is thick at the rim and clear in the middle. */
const lightMaterial = (u: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { ...u, uTime: TIME },
    vertexShader: `attribute vec2 aK; varying vec2 v, vK; varying vec3 vO; varying float vD; void main(){ v = position.xy / ${R.toFixed(1)}; vK = aK; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vO = w.xyz; vec4 m = viewMatrix * w; vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `
      varying vec2 v, vK; varying vec3 vO; varying float vD; ${GL_AIRY} uniform float uTime;
      void main(){
        float r = length(v), a = atan(v.y, v.x), t = uTime + vK.y * 9., rim = smoothstep(.42, 1., r);
        // arms of water that are wound in toward the middle
        float turn = a * 3. + r * 5.5 - t * 2.6, swirl = pow(.5 + .5 * sin(turn + sin(r * 11. + t) * .7), 3.), fine = pow(.5 + .5 * sin(a * 7. - r * 9. + t * 3.3 + sin(a * 4. - t) * .9), 6.);
        vec3 c = vec3(.05, 1.05, .95) * rim * rim * .55 + mix(vec3(.10, 1.5, 1.25), vec3(1.6, 2.5, 1.7), fine) * (swirl * .8 + fine * .5) * rim * (1. - .55 * smoothstep(.9, 1., r)) + vec3(.9, 2.2, 1.6) * smoothstep(.90, 1., r) * .8 ;
        gl_FragColor = vec4(c * mix(hazed(vec3(1.), vO) - hazed(vec3(0.), vO), vec3(1.), .3) * vK.x * smoothstep(4., 34., vD), 1.);
      }`,
  });
