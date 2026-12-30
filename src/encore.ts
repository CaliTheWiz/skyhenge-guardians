/* SKYHENGE GUARDIANS / encore.ts
   What Skyhenge is begun again from, once it is won: a great shard of the Titan's crystal, driven into the rock where the Sun Gate stood, with four carved
   stones set round it and a small eclipse shut up in its head. Fly up to it and it asks; say yes and the sky goes dark. It leads to no other place, so it is no portal and
   looks like none. The rules live in GameManager. */
import * as THREE from 'three';
import { TAU, lerp, rand, seeded, smooth } from './config';
import { AGAIN } from './layout';
import { carved } from './runes';
import { ENCORE } from './carvings';
import { TIME } from './textures';
import { gem, gemMaterial } from './titan';
import { GeoBatch, M, box } from './world';
import type { VFXPool, WorldBuilder } from './world';
import type { Collider } from './types';

/** All of it is measured from the ground in the middle, faces +z, to where you come in, and is drawn `size` times as big (layout.ts). */
const HIGH = 21, // of the shard, from its middle to either point
  WIDE = 5.6,
  UP = 14.5, // its middle, so that the lower point is well down in the rock
  DOWN = 2.5, // how deep the stones are set
  /** The eclipse in its head: how big the dark is, and where its middle is, between the shard's own middle and the upper point. */
  DARK = 1.35,
  SUN = 0.47,
  /** How near you fly for it to ask, and how far off you have to go before it will ask again, in metres. It is close by the shard, so that flying through the
      crater doesn't bring the question up. */
  REACH = 28,
  CLEAR = 45,
  /** How far round it is kept free of what else is put here. */
  ROOM = 60,
  TONES = [0xc2b3a1, 0xb4a596, 0xa99a8c, 0xbcab95],
  GOLD = 0xe0a356;
/** The stones: where each one stands, how tall and wide it is, how it leans, which way it is turned, and its place from left to right as you face them. All four lean in to the shard. */
const STONES = [
  { x: -13, z: 6, tall: 25, wide: 5.2, lean: 0.1, turn: 0.35, says: 1 },
  { x: 13.5, z: 5, tall: 20, wide: 5, lean: -0.13, turn: -0.4, says: 2 },
  { x: -16.5, z: -8, tall: 17, wide: 4.4, lean: 0.16, turn: 0.6, says: 0 },
  { x: 16, z: -9, tall: 24, wide: 4.8, lean: -0.08, turn: -0.5, says: 3 },
] as const;

const S = AGAIN.size;

type Mason = (b: GeoBatch) => [THREE.BufferGeometry, THREE.Material];

/** A piece of stone whose head and foot differ in size. */
const block = (w0: number, d0: number, w1: number, d1: number, y0: number, y1: number, shift = 0) => {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 2, 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) + 0.5;
    p.setXYZ(i, p.getX(i) * lerp(w0, w1, k) + shift * k, lerp(y0, y1, k), p.getZ(i) * lerp(d0, d1, k));
  }
  return g;
};
/** One standing stone, torn out of the ground: courses that narrow as they rise, runes down its face, a band of gold, and a rough foot. */
const stele = (b: GeoBatch, light: GeoBatch, tall: number, wide: number, says: readonly [front: string, back: string], m: THREE.Matrix4) => {
  const { rng } = b,
    deep = wide * 0.62,
    at = (k: number) => lerp(1, 0.66, k), // how wide it still is, by how far up
    cuts = [0.16, 0.36, 0.56, 0.62, 0.8, 0.95],
    y = (k: number) => (k - 0.5) * tall,
    tone = () => TONES[Math.floor(rng() * TONES.length)];
  b.add(block(wide * 1.16, deep * 1.2, wide * 1.04, deep * 1.05, y(0), y(0.15)), m, tone(), { rough: 0.9, sharp: 40 });
  for (let i = 0; i < cuts.length - 1; i++) {
    const [k0, k1] = [cuts[i], cuts[i + 1]],
      band = i === 2,
      w = band ? 1.07 : 1;
    b.add(block(wide * at(k0) * w, deep * at(k0) * w, wide * at(k1) * w, deep * at(k1) * w, y(k0) + 0.06, y(k1) - 0.06), m, band ? GOLD : tone(), band ? { gold: 1, rough: 0.05 } : { rough: 0.2, moss: 0.1 });
  }
  // its head is broken off at a slant
  b.add(block(wide * at(0.95), deep * at(0.95), wide * 0.3, deep * 0.5, y(0.95), y(1.04), wide * 0.14), m, tone(), { rough: 0.5, sharp: 40 });
  const size = Math.min(wide * 0.27, tall * 0.05);
  [0.3, 0.46, 0.7, 0.86].forEach((k, i) => {
    for (const f of [0, 1]) carved(light, says[f][3 - i], m.clone().multiply(M(0, 0, 0, 0, f * Math.PI)).multiply(M(0, y(k), (deep * at(k)) / 2 + 0.07, 0, 0, 0, size, size, 1)), 0xffffff);
  });
};
/** The eclipse, shut up in the head of the shard: a small dark sun and the light that streams off its edge. It is drawn where it would be seen through each facet, which bends the
    view a little its own way, so it lies deep in the crystal, breaks at the edges and never reaches past them. */
const eclipse = () => {
  const uniforms = { uSun: { value: new THREE.Vector3() }, uBig: { value: DARK * S }, uLit: { value: 1 } };
  return {
    uniforms,
    head: /* glsl */ `uniform vec3 uSun; // where it is
      uniform float uBig, uLit; // how big the dark is, and how bright the light`,
    body: /* glsl */ `
        vec3 look = normalize(v - n * sign(dot(n, -v)) * .1), to = uSun - vW, side = normalize(cross(look, vec3(0., 1., 0.)));
        vec3 miss = look * dot(to, look) - to;
        vec2 q = vec2(dot(miss, side), dot(miss, cross(side, look))) / uBig, d = q / max(length(q), .001);
        float r = length(q), off = max(r - 1., 0.), disc = 1. - smoothstep(.94, 1.03, r), near = smoothstep(9., 5., length(to) / uBig);
        // tongues of it, never the same length, that turn slowly
        float a = uTime * .05, tongue = smoothstep(.25, .8, vn(mat2(cos(a), -sin(a), sin(a), cos(a)) * d * 2.6 + 3.));
        vec3 sun = mix(vec3(1.5, .72, .28), vec3(.8, .16, .26), smoothstep(.05, 1.1, off)) * exp(-off * mix(3.4, 1.5, tongue)) * (.45 + tongue);
        sun += vec3(2., 1.35, .8) * exp(-abs(r - 1.06) * 14.);
        vec2 bead = q - vec2(.7, .76);
        sun += vec3(3.4, 2.4, 1.7) * exp(-dot(bead, bead) * 24.);
        c = mix(c, vec3(.012, .004, .03), near * max(disc, .8 * exp(-off * .8)));
        c += sun * (1. - disc) * near * uLit;`,
  };
};

export class Encore {
  readonly at = new THREE.Vector3(AGAIN.x, AGAIN.y, AGAIN.z);
  readonly spot = new THREE.Group();
  /** What stops a ship: the stones and the shard. */
  readonly posts: Collider[] = [];
  private readonly shard: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly sun = eclipse();
  /** Where that is, from the ground in the middle. */
  private readonly head = new THREE.Vector3(0, HIGH * SUN, 0);
  private readonly floor: number;
  private away = true;
  /** How far it is there, where it comes up during a run that is turning into home. */
  private up = 1;
  /** Seconds since it was met, while the sky goes dark. */
  private called = -1;
  constructor(
    root: THREE.Object3D,
    world: WorldBuilder,
    mason: Mason,
    private readonly fx: VFXPool,
  ) {
    const { spot } = this;
    this.floor = world.ground(AGAIN.x, AGAIN.z, AGAIN.y);
    spot.position.set(AGAIN.x, this.floor, AGAIN.z);
    spot.scale.setScalar(S);
    root.add(spot);
    // the shard, and what came up out of the rock round it when it struck
    const q = seeded(290),
      cut = new GeoBatch(seeded(289)),
      up = new THREE.Vector3(0, 1, 0),
      way = new THREE.Vector3();
    const stands = M(0, UP, 0, 0.07, 0.5, -0.12);
    this.head.applyMatrix4(stands).multiplyScalar(S);
    cut.add(gem(HIGH / WIDE, 6, 41, 0), stands.scale(new THREE.Vector3(WIDE, WIDE, WIDE)), 0xffffff, { jitter: 0 });
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + q() * 0.4,
        size = 0.8 + q() * 1.3,
        off = 5 + q() * 3.2;
      way.set(Math.cos(a) * 0.75, 1, Math.sin(a) * 0.75).normalize();
      cut.add(gem(2.6, 5 + (i % 2), 42 + (i % 3), 0), new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * off, size * 0.8, Math.sin(a) * off), new THREE.Quaternion().setFromUnitVectors(up, way), new THREE.Vector3(size, size * (0.9 + q() * 0.7), size)), 0xffffff, { jitter: 0 });
    }
    this.shard = new THREE.Mesh(cut.build(), gemMaterial(this.sun));
    spot.add(this.shard);
    const b = new GeoBatch(seeded(270)),
      light = new GeoBatch(seeded(280)),
      post = (x: number, z: number, r: number, low: number, top: number) => this.posts.push({ x: AGAIN.x + x * S, z: AGAIN.z + z * S, r: r * S, low: this.floor + low * S, top: this.floor + top * S, nm: 0, mono: false });
    b.patina = true;
    light.lit = false;
    STONES.forEach((s, i) => {
      const at = M(s.x, 0, s.z, 0, 0, -s.lean).multiply(M(0, s.tall / 2 - DOWN, 0, 0, s.turn));
      stele(b, light, s.tall, s.wide, [ENCORE.front[s.says], ENCORE.back[3 - s.says]], at);
      for (const k of [0, 0.5]) post(s.x + Math.sin(s.lean) * (k + 0.25) * s.tall, s.z, s.wide * 0.55, k * s.tall - DOWN * 2, (k + 0.5) * s.tall - DOWN);
    });
    post(0, 0, WIDE * 0.9, -4, UP + HIGH - 6);
    // slabs of the rock itself, heaved up and thrown outward
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * TAU + q() * 0.35,
        off = 6.5 + q() * 4,
        size = 1.3 + q() * 1.9;
      b.add(box(size * 1.5, size * 0.6, size * 1.2), M(Math.cos(a) * off, size * 0.1, Math.sin(a) * off, 0, -a).multiply(M(0, 0, 0, q() - 0.5, 0, 0.35 + q() * 0.6)), TONES[i % 4], { rough: 0.5, sharp: 40, moss: 0.3 });
    }
    const stood = new THREE.Mesh(...mason(b));
    stood.castShadow = stood.receiveShadow = true;
    spot.add(stood, new THREE.Mesh(light.build(), world.glyphMat));
    this.rise(1);
    this.update(0, this.at);
  }
  /** You are home again, and it waits for you to come. */
  wake() {
    this.away = true;
    this.called = -1;
  }
  /** It breaks up through the rock, and its light is there once it is whole. */
  rise(k: number) {
    this.up = k;
    this.spot.visible = k > 0;
    this.spot.position.y = this.floor - (1 - smooth(0, 1, k)) * 70;
    this.sun.uniforms.uSun.value.copy(this.spot.position).add(this.head);
  }
  /** Whether something here would stand in its way. */
  near(p: THREE.Vector3) {
    return this.at.distanceTo(p) < ROOM;
  }
  /** True once each time you fly up to it. */
  met(p: THREE.Vector3) {
    const d = Math.hypot(p.x - this.at.x, (p.y - this.at.y) * 0.85, p.z - this.at.z);
    if (d > CLEAR) this.away = true;
    if (!this.away || d > REACH || this.up < 1) return false;
    this.away = false;
    return true;
  }
  /** You said yes: it flares up. */
  call() {
    this.called = 0;
  }
  update(dt: number, ship: THREE.Vector3) {
    const t = TIME.value,
      { shard, sun, at } = this;
    if (this.called >= 0) this.called += dt;
    const flare = this.called < 0 ? 0 : smooth(0, 0.9, this.called),
      beat = 0.5 + 0.5 * Math.sin(t * 1.3);
    (shard.material.uniforms.uTint.value as THREE.Color).setRGB(0.42, 0.2, 1.2).multiplyScalar(0.36 + 0.1 * beat + flare * 0.3);
    sun.uniforms.uLit.value = smooth(0.7, 1, this.up) * (0.9 + 0.1 * beat) + flare * 0.6;
    // embers of the void are drawn up off the point of it
    if (this.up < 1 || Math.random() > dt * 16 || at.distanceToSquared(ship) > 260 * 260) return;
    const a = rand(TAU),
      r = rand(4, 18);
    this.fx.spark(at.x + Math.cos(a) * r, this.floor + rand(1, 6), at.z + Math.sin(a) * r, -Math.cos(a) * r * 0.25, rand(6, 13), -Math.sin(a) * r * 0.25, rand(1.2, 2.4), rand(0.2, 0.42), 1, 0.5, 2.6, 1, 0.4);
  }
}
