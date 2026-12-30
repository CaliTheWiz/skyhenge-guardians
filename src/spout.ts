/* SKYHENGE GUARDIANS / spout.ts
   What the Void Whale blows out of the top of its head: every star it had eaten, in one breath, and after that a small one now and then for as long as
   it lives. Stars and the glow between them, all of it moved by the graphics card. */
import * as THREE from 'three';
import { TAU, seeded } from './config';
import { TIME } from './textures';

const STARS = 640,
  PUFFS = 70,
  /** How long it blows, and how long each star of it lasts, in seconds. */
  BLOW = 2.6,
  LAST = 5.5;

export class Spout {
  readonly mesh: THREE.Mesh;
  private readonly own = { uTime: TIME, uT0: { value: -99 }, uAt: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uGo: { value: new THREE.Vector3() }, uHard: { value: 1 } };
  constructor() {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry),
      n = STARS + PUFFS,
      a = new Float32Array(n * 4),
      b = new Float32Array(n * 2),
      r = seeded(57);
    for (let i = 0; i < n; i++) {
      // which way off the middle of it, how hard it is thrown, and when; then how large, and which of the two it is
      a.set([r() * TAU, r() ** 0.7, 0.35 + 0.65 * r(), r() ** 1.3], i * 4);
      b.set(i < PUFFS ? [26 + 44 * r(), 1] : [2.4 + 5.5 * r() ** 3, 0], i * 2);
    }
    g.setAttribute('aGo', new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute('aHow', new THREE.InstancedBufferAttribute(b, 2));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.own,
        vertexShader: /* glsl */ `
          attribute vec4 aGo; attribute vec2 aHow; uniform float uTime, uT0, uHard; uniform vec3 uAt, uUp, uGo; varying vec2 vP; varying vec3 vC; varying float vMist;
          void main(){
            float born = aGo.w * ${BLOW.toFixed(1)}, t = uTime - uT0 - born, k = t / ${LAST.toFixed(1)}; vP = position.xy; vMist = aHow.y;
            if (k < 0. || k > 1.) { gl_Position = vec4(0., 0., 2., 1.); return; }
            vec3 x = normalize(cross(uUp, vec3(.31, .2, .93))), y = cross(uUp, x), side = x * cos(aGo.x) + y * sin(aGo.x);
            // out hard, and then it opens and hangs
            float far = (1. - exp(-t * 1.15)) / 1.15 * aGo.z * uHard, wide = aGo.y * (.05 * far + 26. * (1. - exp(-t)) + .16 * max(0., far - 160.));
            vec3 p = uAt + uGo * born + uUp * far * 980. + side * wide * (1. + .8 * uHard);
            float s = aHow.x * mix(.5, 1.9, vMist * sqrt(k) + (1. - vMist) * .3) * (.45 + .55 * uHard) * smoothstep(0., .06, k);
            vec4 m = viewMatrix * vec4(p, 1.); m.xy += position.xy * s * (vMist > .5 ? 1. : clamp(-m.z / 420., 1., 3.)); gl_Position = projectionMatrix * m;
            float on = smoothstep(1., .45, k) * smoothstep(vMist > .5 ? 60. : 6., vMist > .5 ? 260. : 40., -m.z);
            vC = (vMist > .5 ? vec3(.5, .36, .26) * .2 * smoothstep(.0, .1, k) : mix(vec3(2.6, 1.7, .7), vec3(1.5, 1.9, 2.8), step(.78, fract(aGo.x * 7.3))) * (.75 + .25 * sin(uTime * 9. + aGo.x * 40.))) * on;
          }`,
        fragmentShader: 'varying vec2 vP; varying vec3 vC; varying float vMist; void main(){ float r = length(vP); if (r > 1.) discard; float a = abs(vP.x * vP.y); gl_FragColor = vec4(vC * (vMist > .5 ? (1. - r * r) * (1. - r * r) : exp(-r * r * 30.) * 2.4 + exp(-a * 260.) * pow(1. - r, 2.) * .8), 1.); }',
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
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
  }
  update() {
    this.mesh.visible = TIME.value - this.own.uT0.value < BLOW + LAST;
  }
}
