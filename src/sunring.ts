/* SKYHENGE GUARDIANS / sunring.ts
   The gold ring that a world is begun again from, once it is won: old stone and gold by turns, a skin of light you can see through, and a shaft
   of light that rises out of it. It is no portal, as it leads to no other place: what lies behind it is the very world you are in.
     sunring   the ring itself, the same in every world but for its stone. The desert's stands on its starting line (strata.ts)
     Encore    the one at home, for Skyhenge. The rules live in GameManager */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, rand, smooth } from './config';
import { AGAIN } from './layout';
import { GILDED, patinaMaterial } from './patina';
import { GL_NOISE, TIME } from './textures';
import { carving } from './titan';
import { M, box, cyl } from './world';
import type { GeoBatch, VFXPool } from './world';

/** Light that hangs in the air and streams upward. `top` is how fine it is from bottom to top, `power` how strong, in the shader's own terms: `vU` where on it, `vR` how
    squarely you look at it. */
export const shine = (top: number, power: string) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME },
    vertexShader: 'varying vec2 vU; varying float vR; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
    fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * ${top.toFixed(1)} - uTime * .9)); gl_FragColor = vec4(vec3(2.2, 1.45, .55) * ${power} * (.55 + .7 * n), 1.); }`,
  });
/** The ring, 12 m to the middle of its stone, and then its light: what hangs in it, and the shaft. `lit` is how strong each of those is, which goes by how bright the sky
    behind them is, and `more` carves what is a world's own. */
export function sunring(stone: THREE.Material, seed: number, [gold, rock]: readonly [number, number], edge: number, lit: readonly [lens: number, ray: number], more?: (b: GeoBatch) => void) {
  const b = carving(seed),
    all = new THREE.Group(),
    lens = new THREE.Mesh(new THREE.CircleGeometry(10.6, 40), shine(3, lit[0].toFixed(2))),
    ray = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 300, 20, 1, true), shine(14, `vR * vR * ${lit[1].toFixed(2)} * (1. - vU.y)`));
  b.round = 0;
  for (let i = 0; i < 16; i++) b.add(box(3, 4.1, 3.4), M(Math.cos((i / 16) * TAU) * 12, Math.sin((i / 16) * TAU) * 12, 0, 0, 0, (i / 16) * TAU), i % 2 ? rock : gold, { gold: i % 2 ? 0 : 1, rough: 0.15 });
  more?.(b);
  ray.position.y = 160;
  return all.add(new THREE.Mesh(carveGeometry(b.build(), edge), stone), lens, ray);
}

/** How near its middle you fly for it to begin, and how far off you have to go before it will again. Touching its stone is enough. */
const REACH = 12.5,
  CLEAR = 24;

export class Encore {
  readonly at = new THREE.Vector3(AGAIN.x, AGAIN.y, AGAIN.z);
  readonly spot: THREE.Group;
  private away = true;
  /** How far it has opened, where it appears during a run that is turning into home. */
  private up = 1;
  constructor(
    root: THREE.Object3D,
    private readonly fx: VFXPool,
  ) {
    const spot = (this.spot = sunring(patinaMaterial('stone', { metalness: 0.05, envMapIntensity: 0.9 }, GILDED, null, 'mesh'), 79, [0xf2c069, 0xb4a596], 0.3, [0.13, 0.2], b => {
      // Skyhenge's is the sun it won back: a gold lip inside the stone, and rays outside it, long and short
      for (let i = 0; i < 32; i++) b.add(box(0.5, 2.1, 2.9), M(0, 0, 0, 0, 0, (i / 32) * TAU).multiply(M(10.3)), 0xffffff, { gold: 1 });
      for (let i = 0; i < 16; i++) b.add(cyl(0.05, 0.85, i % 2 ? 2.4 : 4.4, 4), M(0, 0, 0, 0, 0, (i / 16) * TAU - Math.PI / 2).multiply(M(0, i % 2 ? 14.6 : 15.6)), 0xffffff, { gold: 1 });
    }));
    spot.position.copy(this.at);
    spot.rotation.y = AGAIN.yaw;
    root.add(spot);
    this.rise(1);
  }
  /** You are home again, and it waits for you to come. */
  wake() {
    this.away = true;
  }
  /** It opens out of nothing, and its light comes on once it is whole. */
  rise(k: number) {
    this.up = k;
    this.spot.visible = k > 0;
    this.spot.scale.setScalar(AGAIN.size * Math.max(0.01, smooth(0, 1, k)));
    this.spot.children.forEach((o, i) => (o.visible = !i || k === 1));
  }
  /** Whether something here would stand in its way. */
  near(p: THREE.Vector3) {
    return this.at.distanceTo(p) < CLEAR;
  }
  /** True once each time you fly up to it. */
  met(p: THREE.Vector3) {
    const d = this.at.distanceTo(p);
    if (d > CLEAR) this.away = true;
    if (!this.away || d > REACH || this.up < 1) return false;
    this.away = false;
    return true;
  }
  update(dt: number, ship: THREE.Vector3) {
    if (this.up < 1 || Math.random() > dt * 14 || this.at.distanceToSquared(ship) > 170 * 170) return;
    // gold runs off the stone
    const a = rand(TAU),
      r = 12 * AGAIN.size,
      { x, y, z } = this.at,
      side = Math.cos(a) * r;
    this.fx.spark(x + side * Math.cos(AGAIN.yaw), y + Math.sin(a) * r, z - side * Math.sin(AGAIN.yaw), rand(-0.8, 0.8), rand(1, 4), rand(-0.8, 0.8), rand(0.8, 1.7), rand(0.1, 0.22), 3, 1.9, 0.6, -1, 0.6);
  }
}
