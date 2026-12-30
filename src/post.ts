/* SKYHENGE GUARDIANS / post.ts
   Screen effects that need a pass of their own. The colour grade, speed blur and sharpening live in main.ts with the rest of
   the picture; this file holds what draws into a buffer first.
     SunShafts  light streaming past whatever stands between the lens and the sun
     Glow       what is very bright, spread softly over what is round it
     Finish     adds both to the picture and fits the result to what a screen can show
   Shafts and glow each used to be blended back over the picture by themselves. The picture is kept at two or four samples a
   point, so every such trip read all of it from memory and wrote it back, which is what a phone is worst at. Adding them up in
   one place gives the same picture without the trips. */
import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/** For any pass that spreads one pixel over many, such as glow. A pixel that came out as no number at all is read as black and
    the rest are held in range, or a single bad one is smeared across the whole screen and blacks it out. It looks at the
    bits because phones are allowed to optimise away isnan(), and clamp() may hand a bad value straight through. */
export const SANE = /* glsl */ `
  vec3 sane(vec3 c){
    uvec3 e = floatBitsToUint(c) & 0x7f800000u;
    return any(equal(e, uvec3(0x7f800000u))) ? vec3(0.) : clamp(c, 0., 64.);
  }
`;
/* A power of anything below zero is no number at all, and one such point turns up as black: a phone draws it so, a computer mostly
   does not. Rims are where it happens, since a value can run past its ends there. Every shader has its powers taken of the size alone. */
THREE.ShaderChunk.colorspace_pars_fragment += '\n#define pow(a, b) pow(abs(a), b)\n';
const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/** Shafts of light around the sun. Whatever stands toward the sun shows the lens its dark side, so "as bright as open sky"
    is a good enough test for "light gets through here", and no depth buffer is needed. The march runs in a small buffer,
    which Glow and Finish add in; when the sun is behind the lens the pass switches itself off and costs nothing. */
export class SunShafts extends Pass {
  private readonly small = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly quad = new FullScreenQuad();
  private readonly march: THREE.ShaderMaterial;
  /** For the passes that add the shafts in: the buffer, and how strong they are now. */
  readonly out = { tShafts: { value: this.small.texture }, uShafts: { value: 0 } };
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
  }
  /** What it draws with, so that it can be got ready while the game loads. */
  get inks(): THREE.Material[] {
    return [this.march];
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
    this.out.uShafts.value = 0;
    if (facing < 0.12 || strength < 0.01) return;
    this.at.copy(camera.position).addScaledVector(toSun, 1000).project(camera);
    const x = this.at.x * 0.5 + 0.5,
      y = this.at.y * 0.5 + 0.5,
      off = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)),
      k = strength * this.power * THREE.MathUtils.smoothstep(facing, 0.12, 0.4) * (1 - THREE.MathUtils.smoothstep(off, 0.7, 1.3));
    if (k < 0.01) return;
    this.enabled = true;
    (this.march.uniforms.uSun.value as THREE.Vector2).set(x, y);
    this.out.uShafts.value = k;
  }
  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.march.uniforms.tDiffuse.value = read.texture;
    renderer.setRenderTarget(this.small);
    this.quad.material = this.march;
    this.quad.render(renderer);
  }
  dispose() {
    this.small.dispose();
    this.march.dispose();
    this.quad.dispose();
  }
}

const SHAFTS = /* glsl */ `
  uniform sampler2D tShafts;
  uniform float uShafts;
  vec3 shafts(vec2 at){ return uShafts > 0. ? texture2D(tShafts, at).rgb * uShafts : vec3(0.); }
`;
const MENDED = /* glsl */ `
  bool broken(vec3 c){ return any(equal(floatBitsToUint(c) & 0x7f800000u, uvec3(0x7f800000u))); }
  vec3 mended(ivec2 at){
    vec3 c = texelFetch(tDiffuse, at, 0).rgb;
    if (!broken(c)) return c;
    vec3 sum = vec3(0.); float n = 0.;
    for (int i = 0; i < 9; i++) {
      vec3 b = texelFetch(tDiffuse, clamp(at + ivec2(i % 3 - 1, i / 3 - 1), ivec2(0), textureSize(tDiffuse, 0) - 1), 0).rgb;
      if (!broken(b)) { sum += sane(b); n++; }
    }
    return sum / max(n, 1.);
  }
`;
const ACROSS = new THREE.Vector2(1, 0),
  DOWN = new THREE.Vector2(0, 1);
/** Three.js's own glow, except that it stops short of blending itself over the picture. */
export class Glow extends UnrealBloomPass {
  private readonly page = new FullScreenQuad();
  constructor(shafts: SunShafts, strength: number, radius: number, threshold: number) {
    super(new THREE.Vector2(4, 4), strength, radius, threshold);
    const pick = this.materialHighPassFilter; // the glow spreads whatever it is given over the whole screen
    Object.assign(pick.uniforms, shafts.out);
    pick.fragmentShader = SANE + SHAFTS + pick.fragmentShader.replace(/vec4 texel = .*/, 'vec4 texel = vec4(sane(texture2D(tDiffuse, vUv).rgb + shafts(vUv)), 1.);');
  }
  get inks(): THREE.Material[] {
    return [this.materialHighPassFilter, ...this.separableBlurMaterials, this.compositeMaterial];
  }
  /** Where the finished glow is. */
  get texture() {
    return this.renderTargetsHorizontal[0].texture;
  }
  private lay(renderer: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) {
    this.page.material = m;
    renderer.setRenderTarget(to);
    this.page.render(renderer);
  }
  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.materialHighPassFilter.uniforms.tDiffuse.value = read.texture;
    this.lay(renderer, this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i];
      m.uniforms.colorTexture.value = from.texture;
      m.uniforms.direction.value = ACROSS;
      this.lay(renderer, m, this.renderTargetsHorizontal[i]);
      m.uniforms.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      m.uniforms.direction.value = DOWN;
      this.lay(renderer, m, (from = this.renderTargetsVertical[i]));
    }
    const all = this.compositeMaterial;
    all.uniforms.bloomStrength.value = this.strength;
    all.uniforms.bloomRadius.value = this.radius;
    this.lay(renderer, all, this.renderTargetsHorizontal[0]);
  }
  dispose() {
    this.page.dispose();
    super.dispose();
  }
}
/** Three.js's own last step, tone mapping, with the glow and the shafts added in just before it. A point that is no number, which would
    show as black, takes the look of those next to it: such faults come as threads a point wide. */
export class Finish extends OutputPass {
  constructor(shafts: SunShafts, glow: Glow) {
    super();
    const m = this.material;
    Object.assign(m.uniforms, shafts.out, { tGlow: { value: glow.texture } });
    m.glslVersion = THREE.GLSL3; // to look at the bits of a number
    m.vertexShader = '#define attribute in\n#define varying out\n' + m.vertexShader;
    m.fragmentShader =
      'precision highp float;\n#define varying in\n#define texture2D texture\n#define gl_FragColor shown\nout highp vec4 shown;\n' +
      m.fragmentShader
        .replace('void main() {', `uniform sampler2D tGlow;\n${SANE + SHAFTS + MENDED}\nvoid main() {`)
        .replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = vec4( mended( ivec2( gl_FragCoord.xy ) ) + texture2D( tGlow, vUv ).rgb + shafts( vUv ), 1. );');
  }
}
