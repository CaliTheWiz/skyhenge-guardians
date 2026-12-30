/* SKYHENGE GUARDIANS / icering.ts
   The ring round the great world. From far off it is one flat sheet of fine bands. Close to, it is what such a ring is made of: a thin
   layer of ice and stones with room to fly between them, thick where a band is bright and gone where there is a gap. A ship pushes the ice
   aside as it goes, and where it breaks through the sheet a ripple runs out over the bands. */
import * as THREE from 'three';
import { clamp, damp, seeded, smooth } from './config';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import type { V3 } from './orbs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Its inner and its outer edge, and how thick the layer of ice is. */
export const BAND = { from: 1130, to: 1640, thick: 15 } as const;
const TILE = 250, // metres of ice there are, over and over: always the ones round the lens
  HITS = 3;

export class IceRing {
  readonly root = new THREE.Group();
  private readonly alpha = new Uint8Array(512);
  private readonly turn = new THREE.Quaternion();
  private readonly back = new THREE.Quaternion();
  private readonly hits = Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, -99, 0));
  private next = 0;
  private readonly field: THREE.Mesh;
  private readonly own = { uLens: { value: V() }, uShip: { value: V(0, 0, 1e4) }, uTail: { value: V(0, 0, 1e4) } };
  private was = 0;
  /** How thick the ice is round the ship, 0 to 1. */
  deep = 0;

  constructor(
    private readonly at: THREE.Vector3,
    R: number,
    axis: THREE.Vector3,
  ) {
    this.turn.setFromUnitVectors(V(0, 0, 1), axis.clone().normalize());
    this.back.copy(this.turn).invert();
    this.root.position.copy(at);
    this.root.quaternion.copy(this.turn);
    const { from, to } = BAND,
      shared = { uC: { value: at }, uSun: { value: SUN }, uBands: { value: this.bands() }, uTime: TIME },
      // sunlight at w, which the world itself may stand in the way of
      sunlit = `float sunlit(vec3 w){ vec3 o = uC - w; float t = dot(o, uSun); return t < 0. ? 1. : smoothstep(${(R * 0.95).toFixed(1)}, ${(R * 1.07).toFixed(1)}, length(o - uSun * t)); }`,
      sheet = new THREE.Mesh(
        new THREE.RingGeometry(from, to, 160, 1),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: { ...shared, uHits: { value: this.hits } },
          vertexShader: 'varying vec3 vW; varying vec2 vO; void main(){ vO = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `
            varying vec3 vW; varying vec2 vO; uniform vec3 uC, uSun; uniform sampler2D uBands; uniform float uTime; uniform vec4 uHits[${HITS}]; ${sunlit}
            void main(){
              float k = (length(vO) - ${from}.) / ${to - from}., wave = 0., hole = 1.;
              for (int i = 0; i < ${HITS}; i++) {
                float t = uTime - uHits[i].z, d = length(vO - uHits[i].xy); if (t > 9.) continue;
                float q = (d - t * 62. - 6.) / (5. + t * 3.);
                wave += (exp(-q * q) - .55 * exp(-(q + 1.9) * (q + 1.9))) * uHits[i].w * exp(-t * .55);
                hole *= 1. - (1. - smoothstep(.55, 1., d / (7. + 16. * (1. - exp(-t * 3.))))) * smoothstep(9., 4., t);
              }
              vec4 b = texture2D(uBands, vec2(k + wave * .012, .5)); float sh = sunlit(vW), d = length(cameraPosition - vW), fwd = pow(max(dot(normalize(vW - cameraPosition), uSun), 0.), 6.);
              // where the world's shadow falls it is dim and blue, but never gone: black there, the ring would look broken off
              vec3 c = mix(b.rgb * .12 + dot(b.rgb, vec3(.5)) * vec3(.32, .40, .82), b.rgb * (1. + 2. * fwd), sh);
              gl_FragColor = vec4(c * (1. + 1.5 * max(wave, 0.)), clamp(b.a * (1. + wave * .8), 0., 1.) * hole * smoothstep(8., 90., d));
            }`,
        }),
      );
    sheet.renderOrder = 1;
    this.root.add(sheet);
    this.field = this.ice(shared, sunlit);
    this.root.add(this.field);
  }
  private ice(shared: Record<string, THREE.IUniform>, sunlit: string) {
    const r = seeded(31),
      n = TOUCH_DEVICE ? 1500 : 2800,
      g = new THREE.InstancedBufferGeometry(),
      ball = new THREE.IcosahedronGeometry(1, 0),
      p = ball.attributes.position,
      own = new Float32Array(n * 4);
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
        k = 1 + 0.22 * Math.sin(x * 5 + y * 3) + 0.16 * Math.sin(z * 6 - y * 4);
      p.setXYZ(i, x * k, y * k * 0.78, z * k * 0.9);
    }
    // mostly gravel, now and then a berg
    for (let i = 0; i < n; i++) own.set([r(), r(), r(), 0.22 + 0.85 * r() ** 3 + (i % 19 ? 0 : 1 + 2 * r())], i * 4);
    g.setAttribute('position', p);
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.instanceCount = n;
    const { from, to, thick } = BAND,
      m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...shared, ...this.own },
          vertexShader: /* glsl */ `
            attribute vec4 own; varying vec3 vW, vC; varying float vR; uniform vec3 uLens, uShip, uTail; uniform sampler2D uBands; uniform float uTime;
            void main(){
              vec2 c = mod(own.xy * ${TILE}. - uLens.xy + ${(TILE / 2).toFixed(1)}, ${TILE}.) - ${(TILE / 2).toFixed(1)}; float far = length(c); c += uLens.xy;
              vec4 b = textureLod(uBands, vec2((length(c) - ${from}.) / ${to - from}., .5), 0.); float lot = fract(own.z * 71.3), k = length(c);
              float size = own.w * smoothstep(${(TILE * 0.5).toFixed(1)}, ${(TILE * 0.36).toFixed(1)}, far) * smoothstep(lot * .8, lot * .8 + .12, b.a) * step(${from}., k) * step(k, ${to}.) * smoothstep(5., 24., length(vec3(c, (own.z - .5) * ${thick}.) - uLens));
              vec3 p = vec3(c, (own.z - .5) * ${thick}. + sin(uTime * .3 + own.x * 40.) * .8);
              // out of the way of the ship, and slowly back once it is past
              vec3 ab = uTail - uShip, e = p - uShip; float h = clamp(dot(e, ab) / max(dot(ab, ab), 1.), 0., 1.); e -= ab * h; float d = length(e), push = exp(-d * d / 120.) * (1. - h * h * h * h);
              p += e / max(d, .2) * 10. * push;
              float a = uTime * (.2 + .5 * own.y) + push * 5. + own.x * 30.; vec3 q = position, w = normalize(own.xyz - .45);
              q = q * cos(a) + cross(w, q) * sin(a) + w * dot(w, q) * (1. - cos(a));
              vec4 v = modelMatrix * vec4(p + q * size, 1.); vW = v.xyz; vC = mix(b.rgb, vec3(.62, .66, .78), .55 + .3 * lot); vR = own.x * 91. + push * 9.;
              gl_Position = projectionMatrix * viewMatrix * v;
            }`,
          fragmentShader: /* glsl */ `
            varying vec3 vW, vC; varying float vR; uniform vec3 uC, uSun; uniform float uTime; ${sunlit}
            void main(){
              vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), e = normalize(cameraPosition - vW); float sh = sunlit(vW), l = max(dot(n, uSun), 0.), through = pow(max(dot(-e, uSun), 0.), 4.);
              vec3 c = vC * (vec3(1.75, 1.3, .92) * (l + .28 * through + .06) * sh + vec3(.20, .22, .46)) + vec3(.22, .3, .62) * pow(1. - max(dot(n, e), 0.), 3.) * (.25 + .75 * sh);
              c += vec3(1.3, 1.1, .85) * pow(max(dot(reflect(-uSun, n), e), 0.), 40.) * sh; // a face that catches the sun
              gl_FragColor = vec4(c, 1.);
            }`,
        }),
      );
    m.frustumCulled = false;
    m.visible = false;
    return m;
  }
  /** From the world to the ring's own measure, in which it lies flat. */
  private into(p: THREE.Vector3, to: THREE.Vector3) {
    return to.subVectors(p, this.at).applyQuaternion(this.back);
  }
  /** How much there is of it at a distance from the middle, 0 to 1. */
  private much(r: number) {
    const k = (r - BAND.from) / (BAND.to - BAND.from);
    return k <= 0 || k >= 1 ? 0 : this.alpha[Math.floor(k * 512)] / 230;
  }
  thick(p: THREE.Vector3) {
    const q = this.into(p, _p);
    return clamp(this.much(Math.hypot(q.x, q.y)) * 1.4, 0, 1) * smooth(BAND.thick * 0.95, BAND.thick * 0.4, Math.abs(q.z));
  }
  /** How far out it is thickest, for whoever wants to fly in it. */
  richest() {
    let best = 0,
      at = 0;
    for (let i = 80; i < 430; i++) {
      let s = 0;
      for (let j = -26; j <= 26; j++) s += this.alpha[i + j];
      if (s > best) [best, at] = [s, i];
    }
    return BAND.from + (BAND.to - BAND.from) * (at / 512);
  }
  /** A place on it, so far out, `a` radians round, and so high over it. */
  spot(r: number, a: number, high: number) {
    return V(Math.cos(a) * r, Math.sin(a) * r, high).applyQuaternion(this.turn).add(this.at);
  }
  /** How far round it something is. */
  round(p: THREE.Vector3) {
    const q = this.into(p, _p);
    return Math.atan2(q.y, q.x);
  }
  clear() {
    for (const h of this.hits) h.z = -99;
    this.was = this.deep = 0;
  }
  /** True for the moment the ship goes through the sheet. */
  update(dt: number, lens: THREE.Vector3, ship: THREE.Vector3, vel: THREE.Vector3) {
    const { uLens, uShip, uTail } = this.own;
    this.into(lens, uLens.value);
    const q = this.into(ship, _p),
      r = Math.hypot(q.x, q.y),
      much = this.much(r),
      far = Math.hypot(uLens.value.x, uLens.value.y);
    this.field.visible = Math.abs(uLens.value.z) < TILE && far > BAND.from - TILE / 2 && far < BAND.to + TILE / 2;
    if (uTail.value.distanceTo(q) > 400) uTail.value.copy(q);
    for (const k of ['x', 'y', 'z'] as const) uTail.value[k] = damp(uTail.value[k], q[k], 0.75, dt);
    uShip.value.copy(q);
    this.deep = this.thick(ship);
    this.into(ship, _p);
    const crossed = this.was * q.z < 0 && Math.abs(q.z) < 60 && much > 0.12;
    this.was = q.z;
    if (crossed) this.hits[this.next++ % HITS].set(q.x, q.y, TIME.value, clamp(vel.length() / 110, 0.3, 1.3));
    return crossed;
  }
  /** What it is made of, from its inside to its outside. */
  private bands() {
    const n = 512,
      r = seeded(23),
      grid = [9, 37, 101, 256].map(k => Array.from({ length: k + 2 }, () => r())),
      out = new Uint8Array(n * 4),
      A: V3 = [0.4, 0.27, 0.19],
      B: V3 = [0.16, 0.19, 0.42];
    for (let i = 0; i < n; i++) {
      const k = i / n;
      let b = 0,
        am = 0.4;
      for (const g of grid) {
        const x = k * (g.length - 2),
          j = Math.floor(x);
        b += (g[j] + (g[j + 1] - g[j]) * (x - j) - 0.5) * am;
        am *= 0.75;
      }
      const gap = smooth(0.012, 0.03, Math.abs(k - 0.58)) * smooth(0.004, 0.014, Math.abs(k - 0.82)),
        a = clamp(0.5 + b * 1.9, 0.03, 1) * smooth(0, 0.07, k) * smooth(1, 0.93, k) * gap,
        m = smooth(0.1, 0.9, k + b * 0.4);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = 255 * clamp((A[c] + (B[c] - A[c]) * m) * (0.8 + b * 0.7), 0, 1);
      out[i * 4 + 3] = this.alpha[i] = 230 * a;
    }
    const t = new THREE.DataTexture(out, n, 1);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }
}
const _p = V();
