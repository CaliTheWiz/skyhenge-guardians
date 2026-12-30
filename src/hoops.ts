/* SKYHENGE GUARDIANS / hoops.ts
   What gives you speed in the desert: old sun rings, half sunk in the sand, with a skin of whirling sand in each. They mark the quickest
   way through the race. The hole in the middle is clear, so that what is behind it can always be seen through it, and what counts as
   through is wider than the stone. */
import * as THREE from 'three';
import { TAU, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { GILDED, patinaMaterial } from './patina';
import { BLOW, GL_NOISE, GL_SKY, GL_STORM, MURK, STORM, TIME } from './textures';
import { carving } from './titan';
import { M, PropBatch, box, cyl } from './world';
import type { Prop, VFXPool } from './world';

/** The middle of the stone, and how near the middle of a ring you have to pass. */
const R = 8.8;
export const REACH = 11;
const FLASH = 0.6, // seconds it is lit up for once it is caught
  TURN = (TAU * 2) / 7; // and how far it turns then: it looks the same again after that, for one that comes back

export interface Hoop {
  readonly stone: Prop;
  readonly sand: Prop;
  /** Seconds since it was caught, or -1. */
  t: number;
}

export class Hoops {
  private readonly stones: PropBatch;
  private readonly sands: PropBatch;
  constructor(
    scene: THREE.Object3D,
    private readonly fx: VFXPool,
    max: number,
  ) {
    const b = carving(41, 0.5),
      rng = seeded(42),
      at = (a: number, r: number, z = 0) => M(Math.cos(a) * r, Math.sin(a) * r, z, 0, 0, a);
    b.round = 0;
    const n = 14;
    for (let i = 0; i < n; i++) {
      // worn blocks, no two alike, with a turquoise let into every other one
      const a = ((i + 0.5) / n) * TAU,
        tall = 1.7 + rng() * 0.5;
      b.add(box(tall, (R * TAU) / n - 0.22, 2 + rng() * 0.4), at(a, R + 0.35 + rng() * 0.15), i % 2 ? 0xd9b27a : 0xc4935c, { rough: 0.16, jitter: 0.1 });
      if (i % 2) for (const z of [-1, 1]) b.add(cyl(0.34, 0.5, 0.3, 6).rotateX((z * Math.PI) / 2), at(a, R + 0.4, z * 1.2), 0x35c9bd, { rough: 0 });
    }
    // a gold lip inside, and the rays of a sun outside, long and short, swept back as if by the wind of what goes through
    for (let i = 0; i < 28; i++) b.add(box(0.42, (R * TAU) / 28, 2.7), at((i / 28) * TAU, R - 0.72), 0xffffff, { gold: 1 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        long = i % 2 ? 2.1 : 3.5;
      b.add(cyl(0.02, 0.62, long, 4).rotateZ(-Math.PI / 2), at(a, R + 1.1 + long / 2).multiply(M(0, 0, 0.5, 0, -0.5)), 0xffffff, { gold: 1 });
    }
    this.stones = new PropBatch(scene, carveGeometry(b.build(), 0.14), patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 1 }, GILDED, null, 'prop'), max, { shadow: true });
    this.sands = new PropBatch(
      scene,
      new THREE.RingGeometry(R * 0.36, R - 0.6, 40, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uStorm: STORM, uBlow: BLOW, uMurk: MURK },
        vertexShader: 'attribute vec2 aK; varying vec2 vP, vK; varying vec3 vW; void main(){ vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.); vW = at.xyz - cameraPosition; vP = position.xy / ' + R.toFixed(1) + '; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 vP, vK; varying vec3 vW; uniform float uTime; ${GL_SKY} ${GL_STORM} ${GL_NOISE}
          float vw(vec2 p){ return mix(vn(p), vn(p - vec2(24., 0.)), smoothstep(20., 24., p.x)); } // the two ends of the turn meet
          void main(){ float r = length(vP), a = atan(vP.y, vP.x) / 6.28318; a = a - uTime * .35 - r * .55; // wound in towards the middle
          float n = vw(vec2(fract(a) * 24., r * 5. - uTime * 1.6 + vK.y * 9.)), rim = smoothstep(.38, .93, r);
          gl_FragColor = vec4(mix(vec3(1.5, .72, .2), vec3(2.6, 1.8, .8), n * rim) * rim * rim * (.12 + n) * vK.x, 1.);
          if (uStorm.w + uBlow.z > .001) gl_FragColor.rgb *= stormAt(normalize(vW), length(vW), uTime).a; }`,
      }),
      max,
      { data: { aK: 2 }, order: 2, still: true },
    );
  }
  add(): Hoop {
    const stone = this.stones.add(),
      sand = this.sands.add(stone);
    sand.data.aK.set([1, rand(1)]);
    return { stone, sand, t: -1 };
  }
  /** Caught: its sand goes with you. */
  take(h: Hoop, vel: THREE.Vector3) {
    h.t = 0;
    const o = h.stone;
    o.updateMatrixWorld();
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU,
        x = Math.cos(a),
        y = Math.sin(a),
        p = _p.set(x * R * 0.85, y * R * 0.85, 0).applyMatrix4(o.matrixWorld),
        q = _q.set(-x * 6 - y * 22, -y * 6 + x * 22, 0).transformDirection(o.matrixWorld).multiplyScalar(18);
      if (i % 2) this.fx.puff(p.x, p.y, p.z, q.x * 0.5 + vel.x * 0.55, q.y * 0.5 + vel.y * 0.5, q.z * 0.5 + vel.z * 0.55, rand(0.35, 0.7), rand(0.6, 1.3), 1, 0.72, 0.4);
      else this.fx.spark(p.x, p.y, p.z, q.x + vel.x * 0.8, q.y + vel.y * 0.8, q.z + vel.z * 0.8, rand(0.3, 0.6), 0.15, 3.2, 1.9, 0.5, 0, 1);
    }
  }
  /** `spin` is how it stands when nothing has touched it. */
  update(h: Hoop, dt: number, spin: number) {
    if (h.t >= 0) h.t += dt;
    const lit = h.t < 0 ? 0 : 1 - smooth(0, FLASH, h.t);
    h.stone.rotation.z = spin + (h.t < 0 ? 0 : lerp(0, TURN, smooth(0, 0.9, h.t)));
    h.sand.data.aK[0] = h.t < 0 ? 1 : 3 * lit;
  }
}
const _p = new THREE.Vector3(),
  _q = new THREE.Vector3();
