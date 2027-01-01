/* SKYHENGE GUARDIANS / scatter.ts
   Thousands of one thing over a round world: trees, rocks, flowers, crystals. Where each of them stands lies in one small picture on the graphics card, and all that is sent
   there as a ship flies is a list of those that can be seen, sorted by how near they are: the nearest are drawn in full, those further off with fewer corners. One shape goes
   over into the next speck by speck, so nobody sees it change. */
import * as THREE from 'three';
import { GL_BLIGHT } from './blight';
import { GLOBE } from './globe';
import type { Globe } from './globe';

/** Where one stands: its foot and which way it is turned, both the world's own, how high it is, two numbers for its shader, and which sore of the void it lies in, or -1. */
export interface Spot {
  readonly at: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  readonly size: number;
  readonly a: number;
  readonly b: number;
  readonly sore: number;
}
/** Straight up from the ground that is drawn, however steep that is, and turned by `a`. `lean` toward `off`, the way off that ground, 0 to 1. */
export function upright(up: THREE.Vector3, a: number, off = up, lean = 0) {
  const y = up.clone().lerp(off, lean).normalize(),
    x = new THREE.Vector3().crossVectors(Math.abs(y.y) < 0.9 ? UP : EAST, y).normalize(),
    z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z)).multiply(_q.setFromAxisAngle(UP, a));
}
/** Where the ground is that a ship sees that way, which is a little smoother than the chart has it. */
export function footing(globe: Globe, n: THREE.Vector3, to = new THREE.Vector3()) {
  to.copy(n).multiplyScalar(GLOBE.R + globe.height(n));
  for (let i = 0; i < 3; i++) to.addScaledVector(n, Math.max(-9, Math.min(9, -globe.depth(to))));
  return to;
}
/** Metres over which one shape goes over into the next, and what fits in a row of the picture. */
const BAND = 24,
  ROW = 256;
/** `spot()` says where the one being drawn stands. `sFade` goes on to the fragment shader, which has to call `faded()` first of all. */
export const GL_SPOT = /* glsl */ `
  uniform highp sampler2D uSpots; uniform vec3 uSteps, uHome; attribute float aWho; varying vec3 sFade; ${GL_BLIGHT}
  vec3 spun(vec3 v, vec4 q){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec3 sAt; float sSize; vec4 sTurn, sOwn; vec3 sBlight;
  void spot(){
    int who = int(aWho + .5), level = who >> 16, i = who & 65535; ivec2 p = ivec2((i % ${ROW}) * 3, i / ${ROW});
    vec4 a = texelFetch(uSpots, p, 0); sAt = a.xyz; sSize = a.w; sTurn = texelFetch(uSpots, p + ivec2(1, 0), 0); sOwn = texelFetch(uSpots, p + ivec2(2, 0), 0);
    float far = length(sAt + uHome - cameraPosition);
    sFade = vec3(level > 0 ? smoothstep(uSteps[level - 1] - ${(BAND / 2).toFixed(1)}, uSteps[level - 1] + ${(BAND / 2).toFixed(1)}, far) : 1., smoothstep(uSteps[level] - ${(BAND / 2).toFixed(1)}, uSteps[level] + ${(BAND / 2).toFixed(1)}, far), far);
    // how dead it is there, and how much of the wave that heals it goes over it: only for those that lie in a sore
    sBlight = sOwn.z < -.5 ? vec3(0.) : blightedBy(int(sOwn.z + .5), sAt);
  }
`;
export const GL_FADED = /* glsl */ `
  varying vec3 sFade;
  void faded(){ float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (sFade.x <= n || sFade.y > n) discard; }
`;

export class Scatter {
  private readonly meshes: THREE.Mesh[] = [];
  private readonly lists: THREE.InstancedBufferAttribute[] = [];
  private readonly eye = new THREE.Vector3(1e9, 0, 0);
  private readonly way = new THREE.Vector3();
  private wide = 0;
  private readonly mid: Float32Array;
  /** `shapes` from the finest to the plainest, `steps` how far off each of them ends, and `vertex` and `fragment` what draws them. */
  constructor(
    root: THREE.Object3D,
    readonly spots: readonly Spot[],
    shapes: readonly THREE.BufferGeometry[],
    private readonly steps: readonly number[],
    uniforms: Record<string, THREE.IUniform>,
    more: Omit<THREE.ShaderMaterialParameters, 'uniforms'>,
    /** How wide the world is: what is behind its edge isn't drawn. 0 where everything can be seen from everywhere. */
    private readonly round: number,
  ) {
    const rows = Math.ceil(spots.length / ROW) || 1,
      data = new Float32Array(ROW * 3 * rows * 4);
    this.mid = new Float32Array(spots.length * 4);
    spots.forEach((s, i) => {
      data.set([s.at.x, s.at.y, s.at.z, s.size, s.turn.x, s.turn.y, s.turn.z, s.turn.w, s.a, s.b, s.sore, 0], (Math.floor(i / ROW) * ROW * 3 + (i % ROW) * 3) * 4);
      _a.set(0, s.size * 0.5, 0).applyQuaternion(s.turn).add(s.at);
      this.mid.set([_a.x, _a.y, _a.z, s.size * 0.75], i * 4);
    });
    const map = new THREE.DataTexture(data, ROW * 3, rows, THREE.RGBAFormat, THREE.FloatType);
    map.needsUpdate = true;
    const m = new THREE.ShaderMaterial({ ...more, uniforms: { ...uniforms, uSpots: { value: map }, uSteps: { value: new THREE.Vector3(steps[0], steps[1] ?? 1e9, steps[2] ?? 1e9) } } });
    for (const g of shapes) {
      const own = new THREE.InstancedBufferGeometry(),
        list = new THREE.InstancedBufferAttribute(new Float32Array(spots.length), 1).setUsage(THREE.DynamicDrawUsage);
      own.index = g.index;
      for (const [k, a] of Object.entries(g.attributes)) own.setAttribute(k, a);
      own.setAttribute('aWho', list);
      own.instanceCount = 0;
      const mesh = new THREE.Mesh(own, m);
      mesh.frustumCulled = false;
      root.add(mesh);
      this.meshes.push(mesh);
      this.lists.push(list);
    }
  }
  /** `eye` is the lens in the world's own measure, `way` where it looks, and `wide` the cosine of how far to the side it sees. */
  update(eye: THREE.Vector3, way: THREE.Vector3, wide: number) {
    // a little more than can be seen is kept ready, so there is only something to do now and then
    if (this.eye.distanceToSquared(eye) < 8 ** 2 && this.way.dot(way) > 0.994 && Math.abs(wide - this.wide) < 0.01) return; // the lens also opens as a ship speeds up
    this.eye.copy(eye);
    this.wide = wide;
    this.way.copy(way);
    const { spots, mid, steps, lists, round } = this,
      n = lists.map(() => 0),
      { x, y, z } = eye,
      r = Math.hypot(x, y, z),
      // as far round as the top of a high thing can still be seen over the edge
      least = round && r > round ? Math.cos(Math.acos(round / r) + 0.75) : round ? Math.cos(0.75) : -2,
      cos = Math.cos(Math.acos(wide) + 0.13),
      last = steps.length - 1;
    for (let i = 0, o = 0; i < spots.length; i++, o += 4) {
      const dx = mid[o] - x,
        dy = mid[o + 1] - y,
        dz = mid[o + 2] - z,
        d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > steps[last] + BAND + 10 || (d > mid[o + 3] * 2.5 + 30 && dx * way.x + dy * way.y + dz * way.z < d * cos - mid[o + 3])) continue;
      if (least > -1 && mid[o] * x + mid[o + 1] * y + mid[o + 2] * z < least * r * round) continue;
      const far = spots[i].at.distanceTo(eye);
      for (let k = 0; k <= last; k++) if (far < steps[k] + BAND / 2 + 9 && (!k || far > steps[k - 1] - BAND / 2 - 9)) lists[k].array[n[k]++] = i + k * 65536;
    }
    this.meshes.forEach((m, k) => {
      (m.geometry as THREE.InstancedBufferGeometry).instanceCount = n[k];
      m.visible = n[k] > 0;
      if (!n[k]) return;
      lists[k].clearUpdateRanges();
      lists[k].addUpdateRange(0, n[k]);
      lists[k].needsUpdate = true;
    });
  }
}
const UP = new THREE.Vector3(0, 1, 0),
  EAST = new THREE.Vector3(1, 0, 0),
  _a = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
