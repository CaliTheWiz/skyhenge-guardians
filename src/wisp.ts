/* SKYHENGE GUARDIANS / wisp.ts
   What the last of the old wells gives: a small dragonfly of light that comes up with the water, flies to the ship, goes round it and into it.
   It is the skin on its way to its ship, the light that circles the Spark at home, and not something that lives out there: it is gone in seconds. */
import * as THREE from 'three';
import { TAU, damp, lerp, rand, smooth } from './config';
import { TIME } from './textures';
import type { PlayerSkiff } from './entities';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const RISE = 1.3, // seconds up out of the water
  WAY = 1.8, // and from there to the ship
  ROUND = 1.9, // round it, once and a half
  IN = 0.45, // and into it
  UP = 21, // how high it comes up
  WIDE = 8.5; // how far from the ship it goes round

/** A body and four wings, flat and pointing to -z. `aWing` is how far out on a wing a corner is, below 0 for the hind pair. */
const shape = () => {
  const pos: number[] = [],
    out: number[] = [],
    q = V(),
    tri = (corners: readonly THREE.Vector3[], far: (p: THREE.Vector3) => number) => {
      for (const p of corners) {
        pos.push(p.x, p.y, p.z);
        out.push(far(p));
      }
    };
  // head, chest and a long tail, as beads on a line
  for (const [z, w, long] of [[-1.5, 0.34, 0.36], [-0.75, 0.42, 0.7], [0.35, 0.2, 0.8], [1.35, 0.17, 0.7], [2.25, 0.2, 0.55]] as const) {
    const g = new THREE.OctahedronGeometry(1, 1).toNonIndexed().scale(w, w, long).translate(0, 0, z),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) tri([q.fromBufferAttribute(a, i).clone()], () => 0);
  }
  for (const k of [1, -1])
    for (const [z, long, wide, back, sign] of [[-0.95, 3.6, 0.62, 0.1, 1], [-0.35, 3.1, 0.78, 0.42, -1]] as const) {
      const rim = Array.from({ length: 15 }, (_, i) => {
        const t = i / 14,
          u = t < 0.5 ? t * 2 : 2 - t * 2, // out along the front edge and home along the back
          r = Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * u ** 1.5) * 0.92) * wide;
        return V(k * (0.2 + u * long), 0, z + u * long * back + (t < 0.5 ? -r * 0.45 : r * 0.55));
      });
      for (let i = 1; i < rim.length - 1; i++) tri([rim[0], rim[i], rim[i + 1]], p => (sign * (Math.abs(p.x) - 0.2)) / long);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(out, 1));
  return g;
};

export class Wisp {
  readonly root: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Seconds since it came up, or below 0 while there is none. */
  private t = -1;
  private readonly from = V();
  private readonly was = V();
  private turn = 0;
  private then: () => void = () => {};

  constructor(private readonly fx: VFXPool) {
    this.root = new THREE.Mesh(
      shape(),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: TIME },
        // it stands against bright sand and sky as often as against the dark, so it covers what is behind it and does not only add to it
        vertexShader: `attribute float aWing; varying float vW; uniform float uTime;
          void main(){
            vW = abs(aWing); vec3 p = position;
            p.y += vW * 1.7 * sin(uTime * 34. + (aWing < 0. ? 1.9 : 0.)) + vW * .35;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
          }`,
        fragmentShader: `varying float vW;
          void main(){
            vec3 c = vW > 0. ? mix(vec3(.5, 2.4, .75), vec3(.12, 1.1, 2.1), smoothstep(.15, .95, vW)) : vec3(2.2, 3., 1.5);
            gl_FragColor = vec4(c, vW > 0. ? .72 : 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.root.renderOrder = 6;
    this.root.frustumCulled = false;
    this.root.visible = false;
  }
  /** Up out of the water at `at`. `then` is when it has reached the ship. */
  begin(at: THREE.Vector3, then: () => void) {
    this.t = 0;
    this.from.copy(at);
    this.was.copy(at);
    this.then = then;
    this.turn = 0;
    this.root.visible = true;
  }
  end() {
    this.t = -1;
    this.root.visible = false;
  }
  /** `flying`: there is somebody to go to. Until there is, it goes round where they are. */
  update(dt: number, k: PlayerSkiff, flying: boolean) {
    if (this.t < 0) return;
    const { root, from, was } = this,
      t = (this.t += dt),
      way = smooth(RISE * 0.8, RISE + WAY, t),
      last = RISE + WAY + ROUND;
    if (!flying && t > last) this.t = last;
    const home = smooth(last, last + IN, this.t);
    this.turn += dt * lerp(3.2, (1.5 * TAU) / ROUND, way);
    // up in a coil round the water, over to the ship in an arc, and round that ahead of the eye as well as behind
    const a = this.turn,
      r = lerp(5.5 * smooth(0, 0.6, t), WIDE, way) * (1 - home);
    _p.set(from.x, from.y + UP * smooth(0, RISE + 0.4, t), from.z).lerp(k.pos, way);
    _p.y += Math.sin(Math.PI * way) * Math.min(14, from.distanceTo(k.pos) * 0.12) + 1.6 * Math.sin(a * 2) * way * (1 - home);
    // a little ahead of the ship, or it would pass right in front of the camera behind it
    const ahead = 4.5 * way * (1 - home);
    _p.x += Math.cos(a) * r - Math.sin(k.yaw) * ahead;
    _p.z += Math.sin(a) * r - Math.cos(k.yaw) * ahead;
    _p.y += 2 * way * (1 - home);
    // it looks where it is going, which beside a ship is where that is not
    _d.subVectors(_p, was).addScaledVector(k.vel, -dt * way);
    was.copy(_p);
    root.position.copy(_p);
    if (_d.lengthSq() > 1e-6) {
      _m.lookAt(_o.set(0, 0, 0), _d, _up);
      root.quaternion.slerp(_q.setFromRotationMatrix(_m), 1 - Math.exp(-14 * dt));
    }
    // large where it has to be seen from afar
    const size = lerp(2.6, 1, way) * smooth(0, 0.5, t) * (1 - 0.75 * home);
    root.scale.setScalar(Math.max(0.01, damp(root.scale.x, size, 12, dt)));
    for (let i = 0; i < 2; i++) this.fx.spark(_p.x + rand(-0.5, 0.5), _p.y + rand(-0.5, 0.5), _p.z + rand(-0.5, 0.5), k.vel.x * 0.6 * way + rand(-1.5, 1.5), k.vel.y * 0.6 * way + rand(-1.5, 1.5), k.vel.z * 0.6 * way + rand(-1.5, 1.5), rand(0.4, 0.9), rand(0.12, 0.24), 0.7, 2.7, 0.8, 1, 0.8);
    if (home < 1) return;
    this.end();
    const { x, y, z } = k.pos;
    this.fx.flash(x, y, z, 5, 0.22, 0.7, 2.4, 0.8);
    for (let i = 0; i < 40; i++) this.fx.spark(x, y, z, k.vel.x + rand(-20, 20), k.vel.y + rand(-20, 20), k.vel.z + rand(-20, 20), rand(0.4, 0.9), 0.16, 0.7, 2.7, 0.8, 0, 1.2);
    this.then();
  }
}
const _p = V(),
  _d = V(),
  _o = V(),
  _up = V(0, 1),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion();
