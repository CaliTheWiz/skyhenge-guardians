/* SKYHENGE GUARDIANS / bow.ts
   What a ship throws up to either side as it goes low over sand or water: a sheet of it, like the bow wave of a boat, that stands for a moment and falls. Which way is up
   doesn't matter, so it does for the desert as well as for a small round world. */
import * as THREE from 'three';
import { smooth } from './config';
import { GL_NOISE, TIME } from './textures';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  LONG = 30, // how many pieces of it there are at once
  ROWS = 6,
  AHEAD = 5;

export class Bow {
  /** Where each piece began, which way is out from there and which is up, how strong it is and how much of it is water, how old it is, and how far along. */
  private readonly all = Array.from({ length: LONG }, () => ({ at: V(), out: V(), up: V(), k: 0, wet: 0, t: 9, u: 0 }));
  private head = 0;
  private run = 0;
  /** How much light there is where the ship is. */
  readonly lit = { value: 1 };
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  /** `dry` is what it throws up where there is no water, in its dark and in its light. */
  constructor(dry: readonly [dark: string, light: string] = ['.58, .36, .17', '1.02, .76, .46']) {
    const n = LONG * ROWS * 2,
      g = new THREE.BufferGeometry(),
      idx: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aHow', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    for (let i = 1; i < LONG; i++)
      for (const e of [0, 1])
        for (let j = 1; j < ROWS; j++) {
          const o = (i * 2 + e) * ROWS + j,
            p = o - 2 * ROWS;
          idx.push(p - 1, p, o - 1, o - 1, p, o);
        }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uLit: this.lit },
        vertexShader: 'attribute vec4 aHow; varying vec4 vH; varying float vFar; void main(){ vH = aHow; vec4 q = modelViewMatrix * vec4(position, 1.); vFar = -q.z; gl_Position = projectionMatrix * q; }',
        fragmentShader: /* glsl */ `
          varying vec4 vH; varying float vFar; uniform float uTime, uLit; ${GL_NOISE}
          void main(){
            // vH: how far along, how far up in it, how much there is, and how much of that is water
            float n = vn(vec2(vH.x * .42, vH.y * 3.2)) * .5 + vn(vec2(vH.x * 1.3, vH.y * 8. - uTime * 2.)) * .32 + vn(vec2(vH.x * 3.6, vH.y * 19. - uTime * 3.)) * .18;
            float a = smoothstep(.30, .72, n + .42 * (1. - vH.y)) * smoothstep(1., .72, vH.y + (n - .5) * .5) * vH.z * smoothstep(3., 9., vFar) * mix(1., smoothstep(.0, .28, vH.y + (n - .5) * .3) * .72, vH.w); // (water has no edge where it starts)
            if (a < .01) discard;
            vec3 sand = mix(vec3(${dry[0]}), vec3(${dry[1]}), smoothstep(.25, .8, n + .3 * vH.y)), water = mix(vec3(.30, .62, .68), vec3(1.05, 1.06, 1.04), smoothstep(.3, .62, n));
            gl_FragColor = vec4(mix(sand, water, vH.w) * uLit, a * mix(.82, .92, vH.w));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }
  clear() {
    for (const q of this.all) q.t = 9;
    this.mesh.visible = false;
  }
  /** `foot` is what lies under the ship at `p`, `low` how much of it is thrown up, 0 to 1, and `wet` whether that is water. */
  update(dt: number, p: THREE.Vector3, vel: THREE.Vector3, up: THREE.Vector3, foot: THREE.Vector3, low: number, wet: boolean) {
    const { all } = this,
      way = _w.copy(vel).addScaledVector(up, -vel.dot(up)),
      flat = way.length() || 1;
    way.divideScalar(flat);
    let any = false;
    for (const q of all) {
      q.t += dt;
      any ||= q.t < 1.5 && q.k > 0.02;
    }
    this.run += flat * dt;
    // it starts a little ahead of the nose, so that it stands to both sides of the ship and not only behind
    const last = all[this.head],
      from = _f.copy(foot).addScaledVector(way, AHEAD),
      far = _d.subVectors(from, last.at).addScaledVector(up, -_d.dot(up)).length();
    if (far > 3.4 || last.t > 0.2) {
      this.head = (this.head + 1) % LONG;
      const q = all[this.head];
      q.at.copy(from);
      q.out.crossVectors(way, up);
      q.up.copy(up);
      q.k = far > 40 ? 0 : low;
      q.wet = +wet;
      q.u = this.run;
      q.t = 0;
    }
    this.mesh.visible = any;
    if (!any) return;
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute,
      how = this.mesh.geometry.attributes.aHow as THREE.BufferAttribute,
      a = pos.array as Float32Array,
      h = how.array as Float32Array;
    for (let i = 0; i < LONG; i++) {
      const q = all[(this.head - i + LONG) % LONG],
        t = Math.min(q.t, 1.5),
        rise = (q.wet ? 19 : 15) * q.k,
        out = ((q.wet ? 24 : 28) * q.k * (1 - Math.exp(-2.6 * t))) / 2.6;
      for (const e of [0, 1])
        for (let j = 0; j < ROWS; j++) {
          const f = j / (ROWS - 1),
            o = (i * 2 + e) * ROWS + j,
            to = (e ? 1 : -1) * (1.7 + (0.3 + 0.7 * f) * out),
            y = Math.max(0, f * (rise * t + 0.4 * q.k) - 11 * f * t * t) - 0.1;
          a[o * 3] = q.at.x + q.out.x * to + q.up.x * y;
          a[o * 3 + 1] = q.at.y + q.out.y * to + q.up.y * y;
          a[o * 3 + 2] = q.at.z + q.out.z * to + q.up.z * y;
          h[o * 4] = q.u + e * 90;
          h[o * 4 + 1] = f;
          h[o * 4 + 2] = Math.min(1, q.k * 1.5) * smooth(1.3, 0.35, q.t) * smooth(0, 0.07, q.t);
          h[o * 4 + 3] = q.wet;
        }
    }
    pos.needsUpdate = how.needsUpdate = true;
  }
}
const _w = V(),
  _f = V(),
  _d = V();
