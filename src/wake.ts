/* SKYHENGE GUARDIANS / wake.ts
   What is done to the clouds of a world by whatever flies through them. Cloud there is a sea with a height at every point, so a ship that
   goes through it, or low over it, leaves a furrow in that height, with the cloud it pushed aside heaped up to either side. The
   furrows are kept in a small square picture that travels with the ship, and close by themselves. The same sea, read back once as numbers,
   says how deep in cloud a ship is. */
import * as THREE from 'three';
import { TAU, clamp } from './config';
import { TIME } from './textures';

const V = () => new THREE.Vector3(),
  HALF = 320, // metres from the middle of the picture to its edge
  SIZE = 256,
  MOST = 8, // marks in one picture
  LASTS = 7; // seconds until a furrow is down to a third
/** What the air needs to know of it: the picture, where it lies, and the light of a storm. */
export const WAKE = {
  uWake: { value: null as THREE.Texture | null },
  uWakeA: { value: V() },
  uWakeB: { value: V() },
  uWakeC: { value: V() },
  /** Lightning inside the cloud: where, from the middle of the world, and how bright. */
  uBolt: { value: new THREE.Vector4() },
};
export const GL_WAKE = /* glsl */ `
  uniform sampler2D uWake; uniform vec3 uWakeA, uWakeB, uWakeC; uniform vec4 uBolt;
  // metres by which the cloud under p stands higher or lower than it would
  float furrow(vec3 p){ vec3 e = p - uWakeC; vec2 u = vec2(dot(e, uWakeA), dot(e, uWakeB)), q = abs(u); return max(q.x, q.y) > .49 ? 0. : textureLod(uWake, u + .5, 0.).r * smoothstep(.49, .4, max(q.x, q.y)); }
`;
const screen = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
};

export class Wakes {
  private pages = [0, 1].map(() => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }));
  private readonly own = {
    uOld: { value: null as THREE.Texture | null },
    uShift: { value: new THREE.Vector2() },
    uKeep: { value: 0 },
    uSoft: { value: 0 },
    uN: { value: 0 },
    uFrom: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
    uHow: { value: Array.from({ length: MOST }, () => new THREE.Vector2()) },
  };
  private readonly sheet: THREE.Mesh;
  private readonly a = V();
  private readonly b = V();
  private readonly at = V();
  private world: THREE.Vector3 | null = null;
  private past = 0;
  /** Where each of them was in the last picture, and what they do in this one. */
  private readonly was = new Map<string, THREE.Vector3>();
  private marks: { from: THREE.Vector3; to: THREE.Vector3; deep: number; wide: number }[] = [];

  constructor() {
    this.sheet = new THREE.Mesh(
      screen(),
      new THREE.ShaderMaterial({
        uniforms: this.own,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 vU; uniform sampler2D uOld; uniform vec2 uShift; uniform float uKeep, uSoft; uniform int uN; uniform vec4 uFrom[${MOST}]; uniform vec2 uHow[${MOST}];
          void main(){
            vec2 u = vU + uShift, q = abs(u - .5); float e = ${(1.5 / SIZE).toFixed(5)}, h = 0.;
            if (max(q.x, q.y) < .5) {
              h = texture2D(uOld, u).r;
              h = mix(h, .25 * (texture2D(uOld, u + vec2(e, 0.)).r + texture2D(uOld, u - vec2(e, 0.)).r + texture2D(uOld, u + vec2(0., e)).r + texture2D(uOld, u - vec2(0., e)).r), uSoft) * uKeep;
            }
            vec2 p = (vU - .5) * ${HALF * 2}.;
            for (int i = 0; i < ${MOST}; i++) {
              if (i >= uN) break;
              vec2 a = uFrom[i].xy, ab = uFrom[i].zw - a; float k = clamp(dot(p - a, ab) / max(dot(ab, ab), .01), 0., 1.), d = length(p - a - ab * k) / uHow[i].y;
              // a trough, and what came out of it to either side
              float to = uHow[i].x * (.38 * exp(-(d - 1.75) * (d - 1.75) * 5.) - exp(-d * d * d * d * .7));
              h = mix(h, d < 1.3 ? min(h, to) : max(h, to), smoothstep(3., 2.2, d));
            }
            gl_FragColor = vec4(h, 0., 0., 1.);
          }`,
      }),
    );
    this.sheet.frustumCulled = false;
  }
  /** Something that goes through the cloud: `who` it is, where it is now, and how deep and wide a furrow it makes there. */
  plough(who: string, p: THREE.Vector3, deep: number, wide: number) {
    const from = this.was.get(who);
    if (deep > 0.5 && from && from.distanceTo(p) < 60) this.marks.push({ from: from.clone(), to: p.clone(), deep, wide });
    if (from) from.copy(p);
    else this.was.set(who, p.clone());
  }
  /** A hole blown in it. */
  hole(p: THREE.Vector3, deep: number, wide: number) {
    this.marks.push({ from: p.clone(), to: p.clone(), deep, wide });
  }
  clear() {
    this.world = null;
    this.marks = [];
    this.was.clear();
    this.past = 0;
  }
  tick(dt: number) {
    this.past += dt;
  }
  /** Brings the picture up to date, round `p`, for the world at `world`. */
  paint(gl: THREE.WebGLRenderer, flat: THREE.Camera, world: THREE.Vector3, p: THREE.Vector3) {
    const { own, a, b, at, pages } = this,
      up = _u.subVectors(p, world).normalize(),
      fresh = this.world !== world || at.distanceTo(p) > 200;
    if (fresh) a.set(Math.abs(up.x) < 0.8 ? 1 : 0, 0, Math.abs(up.x) < 0.8 ? 0 : 1);
    a.addScaledVector(up, -a.dot(up)).normalize();
    b.crossVectors(up, a);
    const go = _d.subVectors(p, at);
    own.uShift.value.set(go.dot(a), go.dot(b)).divideScalar(HALF * 2);
    own.uKeep.value = fresh ? 0 : Math.exp(-this.past / LASTS);
    own.uSoft.value = clamp(this.past * 3, 0, 0.8);
    at.copy(p);
    this.world = world;
    this.past = 0;
    const n = Math.min(MOST, this.marks.length);
    own.uN.value = n;
    for (let i = 0; i < n; i++) {
      const m = this.marks[i];
      _d.subVectors(m.from, p);
      own.uFrom.value[i].set(_d.dot(a), _d.dot(b), 0, 0);
      _d.subVectors(m.to, p);
      own.uFrom.value[i].z = _d.dot(a);
      own.uFrom.value[i].w = _d.dot(b);
      own.uHow.value[i].set(m.deep, m.wide);
    }
    this.marks = [];
    own.uOld.value = pages[0].texture;
    const was = gl.getRenderTarget();
    gl.setRenderTarget(pages[1]);
    gl.render(this.sheet, flat);
    gl.setRenderTarget(was);
    pages.reverse();
    WAKE.uWake.value = pages[0].texture;
    WAKE.uWakeA.value.copy(a).divideScalar(HALF * 2);
    WAKE.uWakeB.value.copy(b).divideScalar(HALF * 2);
    WAKE.uWakeC.value.subVectors(p, world);
  }
}

/** The sea of cloud as numbers. */
export class Chart {
  private map: Uint8Array | null = null;
  /** Read back while the game goes on: until it is here there is no cloud to feel. */
  constructor(gl: THREE.WebGLRenderer, heaps: THREE.Texture) {
    const to = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }),
      sheet = new THREE.Mesh(
        screen(),
        new THREE.ShaderMaterial({
          uniforms: { uHeaps: { value: heaps } },
          depthTest: false,
          depthWrite: false,
          vertexShader: 'varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
          fragmentShader: `varying vec2 vU; uniform samplerCube uHeaps; void main(){ float a = vU.x * ${TAU}, b = vU.y * ${Math.PI}; gl_FragColor = textureLod(uHeaps, vec3(cos(a) * sin(b), cos(b), sin(a) * sin(b)), 2.); }`,
        }),
      ),
      map = new Uint8Array(W * H * 4),
      was = gl.getRenderTarget();
    sheet.frustumCulled = false;
    gl.setRenderTarget(to);
    gl.render(sheet, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
    gl.setRenderTarget(was);
    void gl.readRenderTargetPixelsAsync(to, 0, 0, W, H, map).then(() => {
      this.map = map;
      to.dispose();
      sheet.geometry.dispose();
      sheet.material.dispose();
    });
  }
  /** How high the cloud stands, against the height ships fly at, in the direction `p` from the middle of a world turned by `turn`. The same sum as in air.ts, less its finest detail. */
  top(p: THREE.Vector3, turn: number) {
    const { map } = this;
    if (!map) return -999;
    const t = turn + TIME.value * 0.0011,
      c = Math.cos(t),
      s = Math.sin(t),
      x = c * p.x - s * p.z,
      z = s * p.x + c * p.z,
      u = (Math.atan2(z, x) / TAU + 1) % 1,
      v = Math.acos(clamp(p.y / (p.length() || 1), -1, 1)) / Math.PI,
      i = u * W - 0.5,
      j = clamp(v * H - 0.5, 0, H - 1.001),
      i0 = Math.floor(i),
      j0 = Math.floor(j),
      at = (a: number, b: number) => {
        const k = (Math.min(b, H - 1) * W + ((a + W) % W)) * 4;
        return (map[k] * 0.74 + map[k + 2] * 0.4) / 255;
      },
      heap = (at(i0, j0) * (1 - i + i0) + at(i0 + 1, j0) * (i - i0)) * (1 - j + j0) + (at(i0, j0 + 1) * (1 - i + i0) + at(i0 + 1, j0 + 1) * (i - i0)) * (j - j0),
      f = clamp((heap - 0.34) / 0.52, 0, 1.2),
      step = (a: number, b: number) => {
        const k = clamp((f - a) / (b - a), 0, 1);
        return k * k * (3 - 2 * k);
      };
    return -132 + 105 * f + 108 * step(0.6, 1.02) - 260 * step(0.27, 0.1);
  }
}
const W = 512,
  H = 256,
  _u = V(),
  _d = V();
