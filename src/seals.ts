/* SKYHENGE GUARDIANS / seals.ts
   Whether a great ring at home is open, told from across the sky without a word.
     Seals   the void's thorns, which have grown shut over a ring that is sealed, and the light that pours out round one that is open
   A sealed ring is black, with everything on it gone out. An open one is the brightest thing on its side of the sky. The sheet
   between them, plates of black glass or the view of a world, is in portals.ts. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { GATE, TAU, damp, rand, seeded, smooth } from './config';
import { REGAL, patinaMaterial } from './patina';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, carving } from './titan';
import { PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { Prop, VFXPool } from './world';

/** How far out the light round an open ring reaches, in ring radii. */
const REACH = 2.5;
/** Seconds the thorns shake, with light coming through between them, before they burst. */
const STRAIN = 1.3;
/** The Titan's own black glass, but with hardly any light left in its cracks: a thorn is there to be dark. */
const THORN = { ...REGAL, hide: { deep: 1.15, rough: [0.6, 0.18], glow: [0.13, 0.05, 0.36] } } as const;
export interface Seal {
  readonly spot: THREE.Object3D;
  readonly thorns: Prop | null;
  readonly glow: Prop;
  readonly light: readonly [r: number, g: number, b: number];
  /** How far the light is up. */
  k: number;
  open: boolean;
  /** Seconds until it bursts open, or 0. */
  wait: number;
}

/** One thorn: a crooked splinter of black glass from its root `a` to its point `b`. */
const thorn = (a: THREE.Vector3, b: THREE.Vector3, wide: number, rng: () => number) => {
  const long = a.distanceTo(b),
    g = new THREE.CylinderGeometry(0.02, wide, long, 5, 4).translate(0, long / 2, 0),
    p = g.attributes.position,
    lean = (rng() - 0.5) * wide * 1.6,
    turn = rng() * TAU;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / long,
      kink = Math.sin(k * Math.PI) * lean + (k > 0.4 && k < 0.6 ? wide * 0.22 : 0);
    p.setXYZ(i, p.getX(i) + Math.cos(turn) * kink, p.getY(i), p.getZ(i) * 0.72 + Math.sin(turn) * kink);
  }
  return g.applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1)));
};

/** What the light is drawn on: a flat ring in the plane of the stones, and a bell on either side of it for what pours out along the way
    through. `aAlong` is how far down the bell a corner is, or -1 on the flat ring. */
const shine = () => {
  const { R } = GATE,
    n = 40,
    pos: number[] = [],
    along: number[] = [],
    index: number[] = [],
    strip = (r0: number, z0: number, k0: number, r1: number, z1: number, k1: number) => {
      const from = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const c = Math.cos((i / n) * TAU),
          s = Math.sin((i / n) * TAU);
        pos.push(c * r0, s * r0, z0, c * r1, s * r1, z1);
        along.push(k0, k1);
        if (i < n) index.push(from + i * 2, from + i * 2 + 1, from + i * 2 + 2, from + i * 2 + 2, from + i * 2 + 1, from + i * 2 + 3);
      }
    };
  strip(R * 0.86, 0, -1, R * REACH, 0, -1);
  for (const k of [-1, 1]) strip(R * 0.88, k * 2, 0, R * 1.18, k * 46, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(index);
  return g;
};

export class Seals {
  private readonly list: Seal[] = [];
  private readonly thorns: PropBatch;
  private readonly glows: PropBatch;
  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    many: number,
  ) {
    const b = carving(171),
      q = seeded(172),
      { R } = GATE,
      at = (a: number, r: number, z: number) => new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z);
    for (const face of [-1, 1]) {
      // they grow in from the stone, past each other, and leave no way through
      for (let i = 0; i < 13; i++) {
        const a = ((i + q() * 0.7) / 13) * TAU + face * 0.12,
          long = i % 3 ? 0.62 + q() * 0.3 : 1.12 + q() * 0.4;
        b.add(thorn(at(a, R * 1.02, face * (1 + q() * 1.6)), at(a + (q() - 0.5) * 0.9, R * (1 - long), face * (1.2 + q() * 4.4)), 1.5 + q() * 1.1, q), null, REGALIA.deep, { jitter: 0.3 });
      }
      // and out over it, so that its outline is broken as well
      for (let i = 0; i < 9; i++) {
        const a = ((i + q() * 0.8) / 9) * TAU + 0.2;
        if (Math.sin(a) < -0.75) continue; // it stands on the ground there
        b.add(thorn(at(a, R * 0.92, face * 2.4), at(a + (q() - 0.5) * 0.5, R * (1.25 + q() * 0.28), face * (2.6 + q() * 4)), 1 + q() * 0.8, q), null, REGALIA.deep, { jitter: 0.3 });
      }
    }
    this.thorns = new PropBatch(scene, carveGeometry(b.build(), 0.2), patinaMaterial('obsidian', { envMapIntensity: 1.1 }, THORN, null, 'prop'), many, { shadow: true });
    this.glows = new PropBatch(
      scene,
      shine(),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME },
        vertexShader: /* glsl */ `
          attribute vec4 aLight;
          attribute float aAlong;
          varying vec2 vP;
          varying float vA;
          flat varying vec4 vL;
          varying float vFar;
          void main(){
            vP = position.xy / ${GATE.R.toFixed(1)};
            vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
            vFar = length(p.xyz);
            vL = aLight;
            vA = aAlong;
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: /* glsl */ `
          ${GL_NOISE}
          uniform float uTime;
          varying vec2 vP;
          varying float vFar, vA;
          flat varying vec4 vL;
          void main(){
            float r = length(vP), out_ = max(r - 1., 0.), t = uTime;
            vec2 d = vP / r;
            if (vA >= 0.) {
              // shafts of it, always on their way out
              float a = atan(d.y, d.x), b = a * 7. + sin(t * .3) * .6;
              float ray = smoothstep(.35, .85, vn(vec2(b, t * .25))) * .7 + smoothstep(.5, .9, vn(vec2(b * 3.1 + 9., t * .5))) * .5;
              float run = .6 + .8 * smoothstep(.45, .8, vn(vec2(a * 5., vA * 5. - t * 2.2)));
              float k = ray * run * (1. - vA) * (1. - vA) * smoothstep(0., .04, vA);
              gl_FragColor = vec4(vL.rgb * k * vL.a * .55 * smoothstep(8., 60., vFar), 1.);
              return;
            }
            // tongues of it lick out past the stone, and turn slowly
            float a = t * .12 - r * .5, c = cos(a), s = sin(a);
            vec2 q = mat2(c, -s, s, c) * d;
            float lick = vn(q * 3.4 + vec2(0., -t * .35)) * .6 + vn(q * 9. - t * .5) * .4;
            float body = exp(-out_ * mix(5.2, 2.1, smoothstep(.3, .75, lick)));
            // and every so often a ring of light leaves it
            float w = 0.;
            for (int i = 0; i < 2; i++) {
              float p = fract(t * .17 + float(i) * .5);
              w += exp(-pow((r - .95 - p * 1.3) * 16., 2.)) * (1. - p) * (1. - p) * smoothstep(0., .08, p);
            }
            float k = (body * (.55 + 1.35 * lick) + w * 1.1) * smoothstep(${REACH.toFixed(1)}, 1.5, r) * smoothstep(.86, 1., r);
            // from close by the ring itself is enough
            gl_FragColor = vec4(vL.rgb * k * vL.a * mix(.28, 1.6, smoothstep(35., 210., vFar)), 1.);
          }`,
      }),
      many,
      { order: 3, data: { aLight: 4 } },
    );
  }
  /** `bare`: a ring that is never sealed, so it needs no thorns. */
  hang(spot: THREE.Object3D, light: Seal['light'], bare = false): Seal {
    const s: Seal = { spot, thorns: bare ? null : this.thorns.add(spot), glow: this.glows.add(spot), light, k: 0, open: bare, wait: 0 };
    this.list.push(s);
    return s;
  }
  /** Open or sealed, and nothing to be seen of how it came to be. */
  set(s: Seal, open: boolean) {
    s.open = open;
    s.wait = 0;
    s.k = open ? 1 : 0;
    this.show(s);
  }
  /** It has just been won: in a moment, once you have had time to look round, the thorns burst off it. */
  release(s: Seal, after: number) {
    this.set(s, false);
    s.wait = after + STRAIN;
  }
  private show(s: Seal) {
    if (s.thorns) s.thorns.visible = !s.open;
    s.glow.visible = s.k > 0.01;
    s.glow.data.aLight.set([...s.light, s.k]);
  }
  /** How hard the thorns shake: 0 while nothing is happening, 1 as they burst. */
  strain(s: Seal) {
    return s.wait > 0 ? smooth(STRAIN, 0, s.wait) : 0;
  }
  update(dt: number) {
    for (const s of this.list) {
      if (s.wait > 0) {
        const was = s.wait;
        s.wait = Math.max(0, s.wait - dt);
        const k = this.strain(s),
          { x, z } = s.spot.position;
        if (was > STRAIN && s.wait <= STRAIN) this.audio.splinter(x, z);
        s.thorns?.position.set(rand(-1, 1) * k * 0.35, rand(-1, 1) * k * 0.35, 0);
        s.thorns?.scale.setScalar(1 + 0.05 * k);
        if (!s.wait) this.burst(s);
      }
      s.k = damp(s.k, s.open ? 1 : 0, 1.8, dt);
      this.show(s);
    }
  }
  private burst(s: Seal) {
    const { fx } = this,
      { x, y, z } = s.spot.position,
      size = s.spot.scale.x,
      [r, g, b] = s.light;
    s.open = true;
    s.thorns?.position.set(0, 0, 0);
    s.thorns?.scale.setScalar(1);
    for (let i = 0; i < 90; i++) {
      const a = rand(TAU),
        from = GATE.R * Math.sqrt(rand(1)) * size,
        nx = Math.sin(s.spot.rotation.y),
        nz = Math.cos(s.spot.rotation.y),
        side = Math.cos(a) * from,
        out = rand(-0.4, 1) * rand(18, 52);
      const px = x + nz * side,
        py = y + Math.sin(a) * from,
        pz = z - nx * side,
        away = rand(4, 22);
      fx.shard(px, py, pz, nx * out + nz * Math.cos(a) * away, Math.sin(a) * away + 9, nz * out - nx * Math.cos(a) * away, rand(1.3, 2.6), rand(0.6, 2) * size, 0.08, 0.06, 0.13);
      if (i % 2) fx.spark(px, py, pz, nx * out * 1.4, rand(-6, 16), nz * out * 1.4, rand(0.7, 1.6), rand(0.3, 0.7), r * 1.6, g * 1.6, b * 1.6, 3, 1);
    }
    fx.flash(x, y, z, 46 * size, 0.5, r, g, b);
    this.audio.crack(x, z);
    this.audio.toll();
  }
}
