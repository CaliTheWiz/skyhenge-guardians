/* SKYHENGE GUARDIANS / spout.ts
   What the Void Whale blows out of the top of its head: every star it had eaten, in one breath, and after that a small one now and then for as long as it lives. A column of light and
   vapour stands on the blowhole with rings racing up it, and stars and the glow between them go out of its top. All of it is moved by the graphics card. */
import * as THREE from 'three';
import { TAU, seeded } from './config';
import { folds } from './stream';
import { TIME } from './textures';

const STARS = 1300,
  PUFFS = 120,
  RINGS = 9,
  /** How long it blows, and how long each star of it lasts, in seconds. */
  BLOW = 3.4,
  LAST = 6,
  /** How far the column reaches, in metres. */
  TALL = 1500;

export class Spout {
  readonly mesh = new THREE.Group();
  private readonly own = { uTime: TIME, uT0: { value: -99 }, uAt: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uGo: { value: new THREE.Vector3() }, uHard: { value: 1 }, uFolds: { value: folds() } };
  /** The column and its rings, which only the great breath has. */
  private readonly great: THREE.Mesh[];
  constructor() {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry),
      n = STARS + PUFFS,
      a = new Float32Array(n * 4),
      b = new Float32Array(n * 2),
      r = seeded(57);
    for (let i = 0; i < n; i++) {
      // which way off the middle of it, how hard it is thrown, and when; then how large, and which of the two it is
      a.set([r() * TAU, r() ** 0.7, 0.35 + 0.65 * r(), r() ** 1.3], i * 4);
      b.set(i < PUFFS ? [26 + 54 * r(), 1] : [2.4 + 7 * r() ** 3, 0], i * 2);
    }
    g.setAttribute('aGo', new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute('aHow', new THREE.InstancedBufferAttribute(b, 2));
    g.instanceCount = n;
    const glow = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.own } as const,
      stars = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          ...glow,
          vertexShader: /* glsl */ `
          attribute vec4 aGo; attribute vec2 aHow; uniform float uTime, uT0, uHard; uniform vec3 uAt, uUp, uGo; varying vec2 vP; varying vec3 vC; varying float vMist;
          void main(){
            float born = aGo.w * ${BLOW.toFixed(1)}, t = uTime - uT0 - born, k = t / ${LAST.toFixed(1)}; vP = position.xy; vMist = aHow.y;
            // a small breath has only some of them
            if (k < 0. || k > 1. || (uHard < .9 && fract(aGo.x * 31.7) > .5)) { gl_Position = vec4(0., 0., 2., 1.); return; }
            vec3 x = normalize(cross(uUp, vec3(.31, .2, .93))), y = cross(uUp, x), side = x * cos(aGo.x) + y * sin(aGo.x);
            // out hard, and then it opens and hangs
            float far = (1. - exp(-t * 1.15)) / 1.15 * aGo.z * uHard, wide = aGo.y * (.05 * far + 26. * (1. - exp(-t)) + .16 * max(0., far - 160.));
            vec3 p = uAt + uGo * born + uUp * far * 1150. + side * wide * (1. + 1.6 * uHard + 30. * far * far * uHard);
            float s = aHow.x * mix(.5, 1.9, vMist * sqrt(k) + (1. - vMist) * .3) * (.45 + .55 * uHard) * smoothstep(0., .06, k);
            vec4 m = viewMatrix * vec4(p, 1.); m.xy += position.xy * s * (vMist > .5 ? 1. : clamp(-m.z / 420., 1., 3.)); gl_Position = projectionMatrix * m;
            float on = smoothstep(1., .45, k) * smoothstep(vMist > .5 ? 60. : 6., vMist > .5 ? 260. : 40., -m.z);
            // straight down on it, all of it lies on top of itself, and nobody could see the hole that it comes out of
            on *= 1. - (vMist > .5 ? .8 : .75 * smoothstep(.5, .1, far)) * smoothstep(.75, .98, abs(dot(normalize(m.xyz), mat3(viewMatrix) * uUp)));
            vC = (vMist > .5 ? vec3(.5, .36, .26) * .12 * smoothstep(.0, .1, k) : mix(vec3(2.6, 1.7, .7), vec3(1.5, 1.9, 2.8), step(.78, fract(aGo.x * 7.3))) * (.75 + .25 * sin(uTime * 9. + aGo.x * 40.))) * on;
          }`,
          fragmentShader: 'varying vec2 vP; varying vec3 vC; varying float vMist; void main(){ float r = length(vP); if (r > 1.) discard; float a = abs(vP.x * vP.y); gl_FragColor = vec4(vC * (vMist > .5 ? (1. - r * r) * (1. - r * r) : exp(-r * r * 30.) * 2.4 + exp(-a * 260.) * pow(1. - r, 2.) * .8), 1.); }',
        }),
      ),
      // the column: a trumpet of light that runs up out of the blowhole, tears open, and thins
      pipe = new THREE.CylinderGeometry(1, 1, 1, 48, 40, true).translate(0, 0.5, 0),
      frame = 'vec3 x = normalize(cross(uUp, vec3(.31, .2, .93))), y = cross(uUp, x);',
      column = new THREE.Mesh(
        pipe,
        new THREE.ShaderMaterial({
          ...glow,
          vertexShader: `uniform float uTime, uT0; uniform vec3 uAt, uUp, uGo; varying vec2 v; varying float vD, vF; void main(){ ${frame} float t = uTime - uT0, h = position.y, a = atan(position.z, position.x); v = vec2(a, h);
            float R = 9. + 26. * smoothstep(0., .06, h) + 190. * h * h * (1. + .25 * t) + 6. * sin(a * 5. + h * 30. - t * 16.) * h; vec3 q = x * cos(a) + y * sin(a), p = uAt + uGo * t * (1. - h) + uUp * h * ${TALL.toFixed(1)} * min(1., t * 1.6 + .05) + q * R; vec4 m = viewMatrix * vec4(p, 1.); vD = length(m.xyz); vF = abs(dot(normalize(mat3(viewMatrix) * q), normalize(m.xyz))); gl_Position = projectionMatrix * m; }`,
          fragmentShader: `varying vec2 v; varying float vD, vF; uniform float uTime, uT0; uniform sampler2D uFolds; void main(){ float t = uTime - uT0; vec4 a = texture2D(uFolds, vec2(v.x / 6.28318 * 3., v.y * 2.2 - uTime * 1.5)), b = texture2D(uFolds, vec2(v.x / 6.28318 * 7., v.y * 6. - uTime * 3.1)); float f = smoothstep(.36, .74, a.g * .6 + b.b * .4) * (1. - v.y) * smoothstep(0., .02, v.y) * smoothstep(${BLOW.toFixed(1)} + .8, 1.4, t) * smoothstep(0., .1, t) * smoothstep(30., 260., vD) * (.25 + .75 * vF);
            gl_FragColor = vec4(mix(vec3(1.2, .75, .5), vec3(2.8, 2., 1.1), f) * f * .42, 1.); }`,
        }),
      ),
      ring = new THREE.InstancedBufferGeometry().copy(new THREE.RingGeometry(0.62, 1, 72, 3) as unknown as THREE.InstancedBufferGeometry),
      when = new Float32Array(RINGS).map((_, i) => i);
    ring.setAttribute('aI', new THREE.InstancedBufferAttribute(when, 1));
    ring.instanceCount = RINGS;
    // rings of vapour that race up it, one after another, opening as they go
    const rings = new THREE.Mesh(
      ring,
      new THREE.ShaderMaterial({
        ...glow,
        vertexShader: `attribute float aI; uniform float uTime, uT0; uniform vec3 uAt, uUp; varying vec2 v; varying float vK, vD; void main(){ ${frame} float t = uTime - uT0 - aI * .24, k = t / 2.4; vK = k; float h = (1. - exp(-t * 1.1)) * ${(TALL * 1.25).toFixed(1)}, R = 24. + 250. * pow(max(k, 0.), .8) + 20. * mod(aI, 3.); v = position.xy; vec3 p = uAt + uUp * h + (x * position.x + y * position.y) * R; vec4 m = viewMatrix * vec4(p, 1.); vD = length(m.xyz); gl_Position = k < 0. || k > 1. ? vec4(0., 0., 2., 1.) : projectionMatrix * m; }`,
        fragmentShader: 'varying vec2 v; varying float vK, vD; uniform float uTime; uniform sampler2D uFolds; void main(){ float r = length(v), e = (r - .62) / .38, a = atan(v.y, v.x) / 6.28318; float n = texture2D(uFolds, vec2(a * 4., r * .9 - uTime * .6)).g; float f = (exp(-pow((e - .82) * 9., 2.)) * 1.5 + e * (1. - e) * smoothstep(.35, .7, n) * 1.6) * pow(1. - vK, 1.6) * smoothstep(0., .05, vK) * smoothstep(60., 480., vD); gl_FragColor = vec4(mix(vec3(1.4, 1.1, 1.5), vec3(2.8, 1.9, .9), 1. - vK) * f, 1.); }',
      }),
    );
    this.great = [column, rings];
    this.mesh.add(stars, column, rings);
    for (const o of this.mesh.children) {
      o.frustumCulled = false;
      o.renderOrder = 5;
    }
    this.mesh.visible = false;
  }
  /** From `at`, that way, while what blows it goes on by `go` metres a second. `hard` is 1 for all the stars there are. */
  blow(at: THREE.Vector3, up: THREE.Vector3, go: THREE.Vector3, hard: number) {
    const u = this.own;
    u.uT0.value = TIME.value;
    u.uAt.value.copy(at);
    u.uUp.value.copy(up).normalize();
    u.uGo.value.copy(go);
    u.uHard.value = hard;
    this.mesh.visible = true;
    for (const o of this.great) o.visible = hard >= 0.9;
  }
  update() {
    this.mesh.visible = TIME.value - this.own.uT0.value < BLOW + LAST;
  }
}
