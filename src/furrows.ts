/* SKYHENGE GUARDIANS / furrows.ts
   What a ship does to the desert as it goes by. Low over sand it ploughs a furrow, which the wind fills in again, and over water it leaves a wake that spreads and
   is gone sooner. Both are kept in one small square picture that travels with the ship, and the sand and the water look themselves up in it. To either side
   goes up a sheet of whatever it is, like the bow wave of a boat. Whatever grows there leans out of the way, and falling sand and falling water are cut
   where the ship has gone through: what was above it pours down again a moment later. */
import * as THREE from 'three';
import { clamp, damp, smooth } from './config';
import { GL_NOISE, TIME } from './textures';
import type { PlayerSkiff } from './entities';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const SIZE = 256,
  HALF = 112, // metres from the middle of the picture to its edge
  CELL = (HALF * 2) / SIZE,
  MOST = 8, // marks in one picture
  FILLS = 8, // seconds until a furrow is down to a third
  CALMS = 2.2; // and a wake
/** The picture: red is how much higher or lower the sand is, in metres, and green how much foam there is. */
export const TRACK = { uTrack: { value: null as THREE.Texture | null }, uTrackAt: { value: V(1e6, 1e6, 0) } };
export const GL_TRACK = /* glsl */ `
  uniform sampler2D uTrack; uniform vec3 uTrackAt;
  vec2 trackAt(vec2 p){ vec2 q = (p - uTrackAt.xy) * uTrackAt.z, e = abs(q); return max(e.x, e.y) > .49 ? vec2(0.) : textureLod(uTrack, q + .5, 0.).rg * smoothstep(.49, .4, max(e.x, e.y)); }
`;
/** Where the ship is, and how hard its air blows on what is under it. */
export const WASH = { uWash: { value: new THREE.Vector4(0, 1e6, 0, 0) } };
/** How far something `tall` metres up on what grows at `m` is pushed aside, in its own axes. */
export const GL_WASH = /* glsl */ `
  uniform vec4 uWash;
  vec3 washed(mat4 m, float tall, float t){
    vec2 d = m[3].xz - uWash.xz; float r2 = dot(d, d), k = uWash.w * exp(-r2 / 190.) * smoothstep(24., 5., uWash.y - m[3].y);
    if (k < .01) return vec3(0.);
    k *= tall * (1. + .3 * sin(t * 31. + m[3].x));
    return (vec3(d.x, -.35 * sqrt(r2 + 1.), d.y) / sqrt(r2 + 1.) * k) * mat3(m) / max(dot(m[0].xyz, m[0].xyz), .01);
  }
`;
const STEPS = 8,
  EVERY = 0.15;
/** Where the ship was, and how many seconds ago. */
export const PATH = { uPath: { value: Array.from({ length: STEPS }, () => new THREE.Vector4(1e6, 1e6, 1e6, 9)) } };
/** For a sheet of something that falls: how much of it the ship has taken out at `p`, and how near that is to the edge of what is missing. It lands on the ship and runs
    off it, so there is nothing under the ship. Then what is above comes down again, faster and faster, and so does the end of what was cut off. */
export const GL_PART = /* glsl */ `
  uniform vec4 uPath[${STEPS}];
  vec2 parted(vec3 p){
    vec2 cut = vec2(0.);
    if (distance(p, uPath[0].xyz) > 130.) return cut;
    for (int i = 0; i < ${STEPS - 1}; i++) {
      vec3 a = uPath[i].xyz, ab = uPath[i + 1].xyz - a;
      if (uPath[i + 1].w > 2. || dot(ab, ab) > 2500.) break;
      float k = clamp(dot(p.xz - a.xz, ab.xz) / max(dot(ab.xz, ab.xz), .01), 0., 1.), t = mix(uPath[i].w, uPath[i + 1].w, k);
      vec3 q = p - a - ab * k;
      float h = length(q.xz) / (6.2 - 2.4 * t), top = 5. * sqrt(max(0., 1. - h * h)) - 17. * t * t, low = -5. - 68. * t;
      float in1 = smoothstep(1., .78, h) * smoothstep(top + .4, top - 1.6, q.y) * smoothstep(low - 5., low, q.y) * smoothstep(1.05, .8, t);
      cut = max(cut, vec2(in1, smoothstep(1.35, 1., h) * smoothstep(top + 3.4, top, q.y) * smoothstep(low - 5., low, q.y) * (1. - t)));
    }
    return cut;
  }
`;

interface Mark {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly deep: number;
  readonly wide: number;
  readonly wet: boolean;
}
const LONG = 30, // how many pieces of the bow wave there are at once
  ROWS = 6,
  AHEAD = 5;

export class Furrows {
  private pages: THREE.WebGLRenderTarget[] = [];
  private readonly own = {
    uOld: { value: null as THREE.Texture | null },
    uShift: { value: new THREE.Vector2() },
    uKeep: { value: new THREE.Vector2() },
    uSoft: { value: new THREE.Vector2() },
    uN: { value: 0 },
    uFrom: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
    uHow: { value: Array.from({ length: MOST }, () => new THREE.Vector3()) },
  };
  private readonly sheet: THREE.Mesh;
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private marks: Mark[] = [];
  private readonly was = new Map<string, THREE.Vector3>();
  private past = 0;
  private quiet = 99;
  /** The bow wave: where it began and which way is out from there, how strong it is and how much of it is water, and how old it is. */
  private readonly bow = Array.from({ length: LONG }, () => ({ x: 0, y: 0, z: 0, ax: 0, az: 0, k: 0, wet: 0, t: 9, u: 0 }));
  private head = 0;
  private run = 0;
  readonly wave: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stepT = 0;
  /** How low and how fast the ship goes, 0 to 1. */
  low = 0;

  constructor() {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.sheet = new THREE.Mesh(
      tri,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        depthTest: false,
        depthWrite: false,
        vertexShader: 'varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: /* glsl */ `
          varying vec2 vU; uniform sampler2D uOld; uniform vec2 uShift, uKeep, uSoft; uniform int uN; uniform vec4 uFrom[${MOST}]; uniform vec3 uHow[${MOST}];
          void main(){
            vec2 u = vU + uShift, q = abs(u - .5), h = vec2(0.); float e = ${(1 / SIZE).toFixed(6)};
            if (max(q.x, q.y) < .5) {
              h = texture2D(uOld, u).rg;
              vec2 round = .25 * (texture2D(uOld, u + vec2(e, 0.)).rg + texture2D(uOld, u - vec2(e, 0.)).rg + texture2D(uOld, u + vec2(0., e)).rg + texture2D(uOld, u - vec2(0., e)).rg);
              h = mix(h, round, uSoft) * uKeep;
            }
            vec2 p = (vU - .5) * ${(HALF * 2).toFixed(1)};
            for (int i = 0; i < ${MOST}; i++) {
              if (i >= uN) break;
              vec2 a = uFrom[i].xy, ab = uFrom[i].zw - a; float k = clamp(dot(p - a, ab) / max(dot(ab, ab), .01), 0., 1.), d = length(p - a - ab * k) / uHow[i].y;
              if (uHow[i].z > .5) h.g = max(h.g, uHow[i].x * (exp(-(d - 1.) * (d - 1.) * 9.) + .55 * exp(-d * d * 3.)));
              else {
                // a trough, and what came out of it lying to either side
                float to = uHow[i].x * (.62 * exp(-(d - 1.6) * (d - 1.6) * 7.) - exp(-d * d * d * d * .9));
                h.r = mix(h.r, d < 1.2 || h.r < -.05 ? min(h.r, to) : max(h.r, to), smoothstep(2.6, 2., d)); // the last piece of it stays open where the next begins
              }
            }
            gl_FragColor = vec4(h, 0., 1.);
          }`,
      }),
    );
    this.sheet.frustumCulled = false;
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
    this.wave = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: 'attribute vec4 aHow; varying vec4 vH; varying float vFar; void main(){ vH = aHow; vec4 q = modelViewMatrix * vec4(position, 1.); vFar = -q.z; gl_Position = projectionMatrix * q; }',
        fragmentShader: /* glsl */ `
          varying vec4 vH; varying float vFar; uniform float uTime; ${GL_NOISE}
          void main(){
            // vH: how far along, how far up in it, how much there is, and how much of that is water
            float n = vn(vec2(vH.x * .42, vH.y * 3.2)) * .5 + vn(vec2(vH.x * 1.3, vH.y * 8. - uTime * 2.)) * .32 + vn(vec2(vH.x * 3.6, vH.y * 19. - uTime * 3.)) * .18;
            float a = smoothstep(.30, .72, n + .42 * (1. - vH.y)) * smoothstep(1., .72, vH.y + (n - .5) * .5) * vH.z * smoothstep(3., 9., vFar);
            if (a < .01) discard;
            vec3 sand = mix(vec3(.58, .36, .17), vec3(1.02, .76, .46), smoothstep(.25, .8, n + .3 * vH.y)), water = mix(vec3(.30, .62, .68), vec3(1.05, 1.06, 1.04), smoothstep(.3, .62, n));
            gl_FragColor = vec4(mix(sand, water, vH.w), a * mix(.82, .92, vH.w));
          }`,
      }),
    );
    this.wave.frustumCulled = false;
    this.wave.renderOrder = 4;
    this.wave.visible = false;
  }
  /** Something low over the ground: `who` it is, where, how deep and wide a mark it makes, and whether that is in water. */
  plough(who: string, p: THREE.Vector3, deep: number, wide: number, wet: boolean) {
    const from = this.was.get(who);
    if (deep > 0.02 && from && from.distanceToSquared(p) < 40 * 40) this.marks.push({ from: from.clone(), to: p.clone(), deep, wide, wet });
    if (from) from.copy(p);
    else this.was.set(who, p.clone());
  }
  /** Something that went into it from above. */
  hole(p: THREE.Vector3, deep: number, wide: number, wet: boolean) {
    this.marks.push({ from: p.clone(), to: p.clone(), deep, wide, wet });
  }
  clear() {
    this.marks.length = 0;
    this.was.clear();
    this.low = this.past = 0;
    this.quiet = 99;
    TRACK.uTrackAt.value.set(1e6, 1e6, 0);
    WASH.uWash.value.w = 0;
    for (const b of this.bow) b.t = 9;
    for (const q of PATH.uPath.value) q.set(1e6, 1e6, 1e6, 9);
    this.wave.visible = false;
  }
  /** `ground` is what is under the ship, and `wet` whether that is water. */
  update(dt: number, k: PlayerSkiff, ground: number, wet: boolean) {
    const p = k.pos,
      b = p.y - ground,
      low = k.dead ? 0 : smooth(13, 2.4, b) * smooth(22, 62, k.speed);
    this.past += dt;
    this.low = damp(this.low, low, 14, dt);
    WASH.uWash.value.set(p.x, p.y, p.z, damp(WASH.uWash.value.w, k.dead ? 0 : 0.22 + 0.5 * smooth(20, 90, k.speed), 5, dt));
    // where it was
    const path = PATH.uPath.value;
    for (const q of path) q.w += dt;
    if ((this.stepT += dt) > EVERY) {
      this.stepT = 0;
      for (let i = STEPS - 1; i > 0; i--) path[i].copy(path[i - 1]);
    }
    path[0].set(p.x, p.y, p.z, 0);
    // The marks are as wide as the ship, and shallower the higher it is
    this.plough('ship', p, low * (wet ? 1 : 1.15), 2.7 + 0.8 * low, wet);
    if (low > 0.02) this.quiet = 0;
    this.quiet += dt;
    this.bank(dt, k, ground, wet, low);
  }
  private bank(dt: number, k: PlayerSkiff, ground: number, wet: boolean, low: number) {
    const { bow } = this,
      flat = Math.hypot(k.vel.x, k.vel.z) || 1;
    let any = false;
    for (const q of bow) {
      q.t += dt;
      any ||= q.t < 1.5 && q.k > 0.02;
    }
    this.run += flat * dt;
    const last = bow[this.head],
      far = Math.hypot(last.x - k.pos.x - (k.vel.x / flat) * AHEAD, last.z - k.pos.z - (k.vel.z / flat) * AHEAD);
    if (far > 3.4 || last.t > 0.2) {
      this.head = (this.head + 1) % LONG;
      const q = bow[this.head];
      // it starts a little ahead of the nose, so that it stands to both sides of the ship and not only behind
      q.x = k.pos.x + (k.vel.x / flat) * AHEAD;
      q.z = k.pos.z + (k.vel.z / flat) * AHEAD;
      q.y = ground;
      q.ax = -k.vel.z / flat;
      q.az = k.vel.x / flat;
      q.k = far > 40 ? 0 : low;
      q.wet = +wet;
      q.u = this.run;
      q.t = 0;
    }
    this.wave.visible = any;
    if (!any) return;
    const pos = this.wave.geometry.attributes.position as THREE.BufferAttribute,
      how = this.wave.geometry.attributes.aHow as THREE.BufferAttribute,
      a = pos.array as Float32Array,
      h = how.array as Float32Array;
    for (let i = 0; i < LONG; i++) {
      const q = bow[(this.head - i + LONG) % LONG],
        t = Math.min(q.t, 1.5),
        up = (q.wet ? 19 : 15) * q.k,
        out = ((q.wet ? 24 : 28) * q.k * (1 - Math.exp(-2.6 * t))) / 2.6;
      for (const e of [0, 1])
        for (let j = 0; j < ROWS; j++) {
          const f = j / (ROWS - 1),
            o = (i * 2 + e) * ROWS + j,
            to = (e ? 1 : -1) * (1.7 + (0.3 + 0.7 * f) * out),
            y = Math.max(0, f * (up * t + 0.4 * q.k) - 11 * f * t * t);
          a[o * 3] = q.x + q.ax * to;
          a[o * 3 + 1] = q.y + y - 0.1;
          a[o * 3 + 2] = q.z + q.az * to;
          h[o * 4] = q.u + e * 90;
          h[o * 4 + 1] = f;
          h[o * 4 + 2] = Math.min(1, q.k * 1.5) * smooth(1.3, 0.35, q.t) * smooth(0, 0.07, q.t);
          h[o * 4 + 3] = q.wet;
        }
    }
    pos.needsUpdate = how.needsUpdate = true;
  }
  /** Brings the picture up to date, round `p`. Once for each picture of the game, and not at all while nothing has touched the ground for a while. */
  paint(gl: THREE.WebGLRenderer, p: THREE.Vector3) {
    const { own } = this,
      at = TRACK.uTrackAt.value;
    if (this.quiet > FILLS * 3 && !this.marks.length) {
      at.set(1e6, 1e6, 0);
      return;
    }
    if (!this.pages.length) this.pages = [0, 1].map(() => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false }));
    const x = Math.round(p.x / CELL) * CELL,
      z = Math.round(p.z / CELL) * CELL,
      fresh = Math.abs(at.x - x) + Math.abs(at.y - z) > HALF;
    own.uShift.value.set(x - at.x, z - at.y).divideScalar(HALF * 2);
    own.uKeep.value.set(fresh ? 0 : Math.exp(-this.past / FILLS), fresh ? 0 : Math.exp(-this.past / CALMS));
    if (fresh) own.uShift.value.set(0, 0);
    own.uSoft.value.set(clamp(this.past * 1.2, 0, 0.7), clamp(this.past * 14, 0, 0.8));
    this.past = 0;
    const n = Math.min(MOST, this.marks.length);
    own.uN.value = n;
    for (let i = 0; i < n; i++) {
      const m = this.marks[this.marks.length - n + i];
      own.uFrom.value[i].set(m.from.x - x, m.from.z - z, m.to.x - x, m.to.z - z);
      own.uHow.value[i].set(m.deep, m.wide, +m.wet);
    }
    this.marks.length = 0;
    own.uOld.value = this.pages[0].texture;
    const was = gl.getRenderTarget();
    gl.setRenderTarget(this.pages[1]);
    gl.render(this.sheet, this.flat);
    gl.setRenderTarget(was);
    this.pages.reverse();
    TRACK.uTrack.value = this.pages[0].texture;
    at.set(x, z, 1 / (HALF * 2));
  }
}
