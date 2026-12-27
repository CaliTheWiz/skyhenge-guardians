/* SKYHENGE GUARDIANS / post.ts
   Screen effects that need a pass of their own. The colour grade, speed blur and sharpening live in main.ts with the rest of
   the picture; this file holds what draws into a buffer first.
     SunShafts  light streaming past whatever stands between the lens and the sun */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';

/** For any pass that spreads one pixel over many, such as glow. A pixel that came out as no number at all is read as black and
    the rest are held in range, or a single bad one is smeared across the whole screen and blacks it out. It looks at the
    bits because phones are allowed to optimise away isnan(), and clamp() may hand a bad value straight through. */
export const SANE = /* glsl */ `
  vec3 sane(vec3 c){
    uvec3 e = floatBitsToUint(c) & 0x7f800000u;
    return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.) : clamp(c, 0., 64.);
  }
`;
const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/** Shafts of light around the sun. Whatever stands toward the sun shows the lens its dark side, so "as bright as open sky"
    is a good enough test for "light gets through here", and no depth buffer is needed. The march runs in a small buffer
    and is added back over the picture; when the sun is behind the lens the pass switches itself off and costs nothing. */
export class SunShafts extends Pass {
  private readonly small = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly quad = new FullScreenQuad();
  private readonly march: THREE.ShaderMaterial;
  private readonly add: THREE.ShaderMaterial;
  private readonly at = new THREE.Vector3();
  /** How strong the shafts are in the current mood, before the sun's place on screen is counted. */
  power = 0.45;
  /** `taps` samples per pixel toward the sun, in a buffer `shrink` times smaller each way than the picture. */
  constructor(
    taps: number,
    private readonly shrink: number,
  ) {
    super();
    this.needsSwap = false;
    this.march = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2() }, uAsp: { value: 1 }, uCut: { value: 1.6 } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform vec2 uSun;
        uniform float uAsp, uCut;
        varying vec2 vUv;
        ${SANE}
        void main(){
          vec2 d = uSun - vUv;
          float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
          vec3 sum = vec3(0.);
          for (int i = 0; i < ${taps}; i++) {
            float t = (float(i) + jit * .35) / ${taps}.; // a little jitter hides the steps; much of it shows as grain once the small buffer is stretched
            vec2 uv = vUv + d * t;
            vec3 c = sane(texture2D(tDiffuse, clamp(uv, .002, .998)).rgb);
            float open = smoothstep(uCut, uCut * 1.7, max(c.r, max(c.g, c.b)));
            vec2 q = (uv - uSun) * vec2(uAsp, 1.);
            sum += min(c, vec3(3.)) * open * exp(-dot(q, q) * 2.6) * (1. - t * .5);
          }
          // shafts thin out with distance from the sun
          vec2 far = d * vec2(uAsp, 1.);
          gl_FragColor = vec4(sum / ${taps}. * exp(-dot(far, far) * .9), 1.);
        }
      `,
    });
    this.add = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.AdditiveBlending,
      premultipliedAlpha: true,
      uniforms: { tShafts: { value: this.small.texture }, uPower: { value: 0 } },
      vertexShader: QUAD_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D tShafts;
        uniform float uPower;
        varying vec2 vUv;
        void main(){ gl_FragColor = vec4(texture2D(tShafts, vUv).rgb * uPower, 0.); }
      `,
    });
  }
  setSize(w: number, h: number) {
    this.small.setSize(Math.max(2, Math.ceil(w / this.shrink)), Math.max(2, Math.ceil(h / this.shrink)));
    this.march.uniforms.uAsp.value = w / h;
  }
  /** Finds the sun on screen. `toSun` points at it; `strength` is 0 where there are no shafts to see (under the clouds). */
  aim(camera: THREE.PerspectiveCamera, toSun: THREE.Vector3, strength: number) {
    const e = camera.matrixWorld.elements,
      facing = -(e[8] * toSun.x + e[9] * toSun.y + e[10] * toSun.z);
    this.enabled = false;
    if (facing < 0.12 || strength < 0.01) return;
    this.at.copy(camera.position).addScaledVector(toSun, 1000).project(camera);
    const x = this.at.x * 0.5 + 0.5,
      y = this.at.y * 0.5 + 0.5,
      off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)),
      k = strength * this.power * THREE.MathUtils.smoothstep(facing, 0.12, 0.4) * (1 - THREE.MathUtils.smoothstep(off, 0.7, 1.3));
    if (k < 0.01) return;
    this.enabled = true;
    (this.march.uniforms.uSun.value as THREE.Vector2).set(x, y);
    this.add.uniforms.uPower.value = k;
  }
  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.march.uniforms.tDiffuse.value = read.texture;
    renderer.setRenderTarget(this.small);
    this.quad.material = this.march;
    this.quad.render(renderer);
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : read);
    this.quad.material = this.add;
    this.quad.render(renderer);
    renderer.autoClear = clear;
  }
  dispose() {
    this.small.dispose();
    this.march.dispose();
    this.add.dispose();
    this.quad.dispose();
  }
}
