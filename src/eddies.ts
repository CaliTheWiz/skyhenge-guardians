/* SKYHENGE GUARDIANS / eddies.ts
   What a ship does to the awake world as it goes by. Its weight of air presses the water down, and from there real waves run out: they cross, spread behind it in a V and come
   back off the shore. The same air bends whatever grows, which swings back by itself and takes a while to settle. Both are worked out on the graphics card in two small
   square pictures that travel with the ship, flat on the ground under it, and the water and the plants look themselves up there. */
import * as THREE from 'three';
import { Bow } from './bow';
import { clamp, damp, smooth } from './config';
import { GLOBE, GL_CHART } from './globe';
import { TIME } from './textures';
import { TOUCH_DEVICE } from './touch';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  HALF = 165, // metres from the middle of a picture to its edge
  WET = TOUCH_DEVICE ? 256 : 384,
  AIRY = 96,
  CELL = (HALF * 2) / WET,
  /** The ground a picture lies on is as high as the water. */
  LEVEL = GLOBE.R + GLOBE.sea,
  MOST = 6, // marks in one picture
  /** How high over the water, and over the ground, a ship is still felt. */
  FELT = { water: 26, ground: 44 },
  /** Seconds until all of it has settled, when nothing more happens. */
  CALM = 14;
/** What looks itself up there needs these. The middle is in the world's own measure. */
export const EDDIES = {
  uEddy: { value: null as THREE.Texture | null },
  uGust: { value: null as THREE.Texture | null },
  uEddyC: { value: V(0, 1, 0) },
  uEddyA: { value: V() },
  uEddyB: { value: V() },
  uEddyOn: { value: 0 },
  /** Which way the ship goes, and how fast. */
  uWent: { value: V() },
};
/** `p` is the world's own. `eddyAt` tells where in the pictures it is, and how much of it counts: nothing beyond their edge. */
export const GL_EDDIES = /* glsl */ `
  uniform highp sampler2D uEddy, uGust; uniform vec3 uEddyC, uEddyA, uEddyB, uWent; uniform float uEddyOn;
  vec3 eddyAt(vec3 p){ vec3 e = p - uEddyC; vec2 u = vec2(dot(e, uEddyA), dot(e, uEddyB)) / ${(HALF * 2).toFixed(1)}, q = abs(u); return vec3(u + .5, dot(p, uEddyC) > 0. ? uEddyOn * smoothstep(.49, .40, max(q.x, q.y)) : 0.); }
  // the waves there: how they lean, in metres by the metre, how much foam they carry, and how high they stand
  vec3 eddied(vec3 p, out float foam, out float high){
    vec3 u = eddyAt(p); foam = high = 0.; if (u.z <= 0.) return vec3(0.); float e = ${(1 / WET).toFixed(7)};
    vec4 l = textureLod(uEddy, u.xy - vec2(e, 0.), 0.), r = textureLod(uEddy, u.xy + vec2(e, 0.), 0.), d = textureLod(uEddy, u.xy - vec2(0., e), 0.), t = textureLod(uEddy, u.xy + vec2(0., e), 0.);
    foam = (l.b + r.b + d.b + t.b) * .25 * u.z; high = (l.r + r.r + d.r + t.r) * .25 * u.z; return (uEddyA * (r.r - l.r) + uEddyB * (t.r - d.r)) * ${(0.5 / CELL).toFixed(4)} * u.z;
  }
  // which way and how far what grows at p is bent, about 1 at the most, and how hard it is being shaken
  vec3 gusted(vec3 p, out float stir){ vec3 u = eddyAt(p); stir = 0.; if (u.z <= 0.) return vec3(0.); vec4 g = textureLod(uGust, u.xy, 0.) * u.z; stir = min(length(g.zw) * .2, 1.); return uEddyA * g.x + uEddyB * g.y; }
`;
const SEEN = 'varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
  /** The height of the ground under a spot of a picture, over the water. */
  GROUND = `uniform vec3 uC, uA, uB; ${GL_CHART} float ground(vec2 p){ return charted(uC + uA * p.x + uB * p.y).r - ${GLOBE.sea.toFixed(1)}; }`;

interface Mark {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly deep: number;
  readonly wide: number;
  readonly foam: number;
}
export class Eddies {
  private readonly pages = [WET, WET, AIRY, AIRY].map(n => new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }));
  private readonly own = {
    uOld: { value: null as THREE.Texture | null },
    uChart: { value: null as THREE.Texture | null },
    uShift: { value: new THREE.Vector2() },
    uDt: { value: 0 },
    uKeep: { value: 0 },
    uN: { value: 0 },
    uFrom: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) },
    uHow: { value: Array.from({ length: MOST }, () => V()) },
    uC: EDDIES.uEddyC,
    uA: EDDIES.uEddyA,
    uB: EDDIES.uEddyB,
    /** Where the ship is in the picture, how high over the water, and how hard it blows. */
    uShip: { value: new THREE.Vector4() },
    uWay: { value: new THREE.Vector2() },
    /** Something that has gone off: where, how far it reaches, and how hard. */
    uBlast: { value: new THREE.Vector4(0, 0, 1, 0) },
  };
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly water: THREE.Mesh;
  private readonly air: THREE.Mesh;
  readonly bow = new Bow();
  private marks: Mark[] = [];
  private blast: { at: THREE.Vector3; r: number; k: number } | null = null;
  private readonly was = V(1e9);
  private then = -1;
  private quiet = CALM;
  private pulse = 0;

  constructor() {
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const sheet = (fragmentShader: string) => {
      const m = new THREE.Mesh(tri, new THREE.ShaderMaterial({ uniforms: this.own, depthTest: false, depthWrite: false, vertexShader: SEEN, fragmentShader }));
      m.frustumCulled = false;
      return m;
    };
    // red is how high the water stands, in metres, green how fast that changes, and blue how much foam there is
    this.water = sheet(/* glsl */ `
      varying vec2 vU; uniform highp sampler2D uOld; uniform vec2 uShift; uniform float uDt, uKeep; uniform int uN; uniform vec4 uFrom[${MOST}]; uniform vec3 uHow[${MOST}]; ${GROUND}
      void main(){
        vec2 u = vU + uShift, q = abs(u - .5), p = (vU - .5) * ${(HALF * 2).toFixed(1)}; vec3 o = vec3(0.); const float e = ${(1 / WET).toFixed(7)};
        if (uKeep > 0. && max(q.x, q.y) < .5) {
          o = texture2D(uOld, u).rgb;
          vec3 a = texture2D(uOld, u + vec2(e, 0.)).rgb, b = texture2D(uOld, u - vec2(e, 0.)).rgb, c = texture2D(uOld, u + vec2(0., e)).rgb, d = texture2D(uOld, u - vec2(0., e)).rgb;
          vec2 k = texture2D(uOld, u + e).rb + texture2D(uOld, u - e).rb + texture2D(uOld, u + vec2(e, -e)).rb + texture2D(uOld, u + vec2(-e, e)).rb;
          // every spot is drawn toward the height of those round it
          float round = (a.r + b.r + c.r + d.r) / 6. + k.x / 12.; vec2 lean = vec2(a.r - b.r, c.r - d.r) * ${(0.5 / CELL).toFixed(4)};
          o.g = (o.g + (round - o.r) * ${((6 * 14 ** 2) / CELL ** 2 / 1.5).toFixed(2)} * uDt) * exp(-.55 * uDt);
          o.r = mix(o.r + o.g * uDt, round, .012) * exp(-.30 * uDt);
          o.b = mix(o.b, (a.b + b.b + c.b + d.b) / 6. + k.y / 12., min(1., uDt * 3.)) * exp(-uDt / 1.3) + smoothstep(.16, .5, length(lean)) * uDt * 1.1;
          float edge = smoothstep(.5, .44, max(q.x, q.y)); o *= mix(.9, 1., edge);
        }
        for (int i = 0; i < ${MOST}; i++) {
          if (i >= uN) break;
          vec2 a = uFrom[i].xy, ab = uFrom[i].zw - a; float k = clamp(dot(p - a, ab) / max(dot(ab, ab), .01), 0., 1.), d = length(p - a - ab * k) / uHow[i].y;
          if (d > 3.) continue;
          // pressed down in the middle, and heaped up to either side
          float to = uHow[i].x * (.42 * exp(-(d - 1.75) * (d - 1.75) * 4.) - exp(-d * d)); o.r = mix(o.r, to, exp(-d * d * .45)); o.g *= 1. - exp(-d * d);
          o.b = max(o.b, uHow[i].z * (exp(-(d - 1.) * (d - 1.) * 9.) + .35 * exp(-d * d * 2.)));
        }
        // the land stands still, and throws them back. (One dot that is no number would spread over all of it, and stay)
        if (!(abs(o.r) + abs(o.g) + abs(o.b) < 99.)) o = vec3(0.);
        o *= smoothstep(.9, -.2, ground(p));
        gl_FragColor = vec4(clamp(o, -4., 4.), 1.);
      }`);
    // how far what grows there is bent, and how fast it is going
    this.air = sheet(/* glsl */ `
      varying vec2 vU; uniform highp sampler2D uOld; uniform vec2 uShift, uWay; uniform float uDt, uKeep; uniform vec4 uShip, uBlast; ${GROUND}
      void main(){
        vec2 u = vU + uShift, q = abs(u - .5), p = (vU - .5) * ${(HALF * 2).toFixed(1)}, d = p - uShip.xy; vec4 o = uKeep > 0. && max(q.x, q.y) < .5 ? texture2D(uOld, u) : vec4(0.);
        float over = uShip.z - max(ground(p), 0.), r = length(d), k = uShip.w * exp(-r * r / 260.) * smoothstep(${FELT.ground.toFixed(1)}, 9., over) * smoothstep(-9., -3., over);
        vec2 f = k * (d / (r + 3.) * 46. + uWay * 26.), b = p - uBlast.xy; float far = length(b) / uBlast.z;
        o.zw += b / (length(b) + 1.) * uBlast.w * exp(-far * far);
        // it springs back, and past that, and comes to rest
        o.zw = (o.zw + (f - 27. * o.xy) * uDt) * exp(-1.5 * uDt); o.xy += o.zw * uDt;
        float l = length(o.xy); if (l > 1.25) { o.xy *= 1.25 / l; o.zw *= .6; }
        gl_FragColor = dot(o, o) < 1e4 ? o : vec4(0.);
      }`);
  }
  /** Forgets all of it. */
  clear() {
    this.marks.length = 0;
    this.blast = null;
    this.was.set(1e9, 0, 0);
    this.quiet = CALM;
    EDDIES.uEddyOn.value = 0;
    this.bow.clear();
  }
  /** Something goes off or falls in at a point of the world's own, and is felt `r` metres round. */
  burst(p: THREE.Vector3, r: number, k = 1) {
    const high = p.length() - LEVEL;
    if (high < r * 1.5 && high > -r) this.marks.push({ from: p.clone(), to: p.clone(), deep: 2.2 * k, wide: r * 0.45, foam: k });
    this.blast = { at: p.clone(), r, k: 9 * k };
  }
  /** What the ship at `p` (the world's own) does in this moment. `vel` is how it goes, and `wet` whether it is over open water. */
  feel(dt: number, p: THREE.Vector3, vel: THREE.Vector3, wet: boolean, gone: boolean) {
    const { own, was } = this,
      r = p.length(),
      high = r - LEVEL,
      up = _u.copy(p).divideScalar(r),
      speed = vel.length(),
      low = gone || high < -2 ? 0 : smooth(FELT.water, 3, high),
      jump = was.distanceToSquared(p) > 60 ** 2;
    if (wet && low > 0.01 && !jump) {
      if (speed > 12) this.marks.push({ from: was.clone(), to: p.clone(), deep: low ** 0.7 * (0.6 + 1.1 * smooth(12, 80, speed)), wide: 3.4 + high * 0.16, foam: 0.62 * smooth(15, 4, high) * smooth(18, 70, speed) });
      // one that hangs there sends out rings
      else if ((this.pulse -= dt) < 0) {
        this.pulse = 0.8;
        this.marks.push({ from: p.clone(), to: p.clone(), deep: low ** 0.7 * 0.9, wide: 3 + high * 0.08, foam: 0 });
      }
    }
    was.copy(p);
    own.uShip.value.w = damp(own.uShip.value.w, gone ? 0 : 0.3 + 0.7 * smooth(8, 70, speed), 6, dt);
    EDDIES.uWent.value.copy(vel);
    this.quiet = high < 150 && !gone ? 0 : this.quiet + dt;
    this.bow.update(dt, p, vel, up, _f.copy(up).multiplyScalar(LEVEL), gone || !wet ? 0 : smooth(13, 3, high) * smooth(22, 62, speed), true);
  }
  /** Brings both pictures up to date, round `p`. Called for every picture of the game: only the first one after time has passed does anything. */
  paint(gl: THREE.WebGLRenderer, p: THREE.Vector3, chart: THREE.Texture | null) {
    const t = TIME.value,
      dt = this.then < 0 ? 0 : clamp(t - this.then, 0, 0.1);
    if (t === this.then) return;
    this.then = t;
    const { own, pages, marks, blast } = this,
      on = EDDIES.uEddyOn;
    if (this.quiet >= CALM && !marks.length && !blast) {
      on.value = 0;
      return;
    }
    const c = EDDIES.uEddyC.value,
      a = EDDIES.uEddyA.value,
      b = EDDIES.uEddyB.value,
      to = _d.copy(p).setLength(LEVEL),
      fresh = !on.value || c.distanceToSquared(to) > HALF ** 2;
    let x = 0,
      y = 0;
    if (fresh) {
      c.copy(to);
      a.set(Math.abs(to.x) < 0.8 * LEVEL ? 1 : 0, 0, Math.abs(to.x) < 0.8 * LEVEL ? 0 : 1);
    } else {
      // it goes along by whole dots, or the waves would be worn smooth by being copied
      const coarse = (HALF * 2) / AIRY,
        step = Math.max(CELL, coarse / Math.round(coarse / CELL));
      to.sub(c);
      x = Math.round(to.dot(a) / step) * step;
      y = Math.round(to.dot(b) / step) * step;
      c.addScaledVector(a, x).addScaledVector(b, y).setLength(LEVEL);
    }
    const up = _u.copy(c).divideScalar(LEVEL);
    a.addScaledVector(up, -a.dot(up)).normalize();
    b.crossVectors(up, a);
    on.value = 1;
    own.uChart.value = chart;
    const at = (q: THREE.Vector3): readonly [number, number] => (_d.copy(q).setLength(LEVEL).sub(c), [_d.dot(a), _d.dot(b)]),
      n = Math.min(MOST, marks.length);
    marks.slice(-MOST).forEach((m, i) => {
      own.uFrom.value[i].set(...at(m.from), ...at(m.to));
      own.uHow.value[i].set(m.deep, m.wide, m.foam);
    });
    marks.length = 0;
    const s = own.uShip.value;
    [s.x, s.y] = at(p);
    s.z = p.length() - LEVEL;
    const went = EDDIES.uWent.value;
    own.uWay.value.set(went.dot(a), went.dot(b)).multiplyScalar(1 / 90).clampLength(0, 1);
    if (blast) own.uBlast.value.set(...at(blast.at), blast.r, blast.k);
    this.blast = null;
    own.uShift.value.set(x, y).divideScalar(HALF * 2);
    own.uKeep.value = fresh ? 0 : 1;
    const back = gl.getRenderTarget(),
      steps = Math.max(1, Math.ceil(dt * 45));
    own.uDt.value = dt / steps;
    for (let i = 0; i < steps; i++) {
      own.uN.value = i ? 0 : n;
      for (const k of [0, 2]) {
        own.uOld.value = pages[k].texture;
        gl.setRenderTarget(pages[k + 1]);
        gl.render(k ? this.air : this.water, this.flat);
        [pages[k], pages[k + 1]] = [pages[k + 1], pages[k]];
      }
      own.uShift.value.set(0, 0);
      own.uBlast.value.w = 0;
      own.uKeep.value = 1;
    }
    gl.setRenderTarget(back);
    EDDIES.uEddy.value = pages[0].texture;
    EDDIES.uGust.value = pages[2].texture;
  }
}
const _u = V(),
  _d = V(),
  _f = V();
