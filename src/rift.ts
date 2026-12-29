/* SKYHENGE GUARDIANS / rift.ts
   The rift over the furthest island at home, with a fox caught in it that is nowhere else: a ball of broken air (ripple.ts), next to nothing
   from afar. Fly through and it goes to bits, and the fox is out. */
import * as THREE from 'three';
import { smooth } from './config';
import { FALL, Ripple } from './ripple';
import { TIME } from './textures';

/** What only the rift shows is on this layer. */
const INSIDE = 5,
  /** Metres from the middle of it to the edge of the picture of what is caught in there. */
  VIEW = 8.5;

const CAUGHT = /* glsl */ `
  uniform sampler2D uFox, uWas;
  uniform mat4 uLens, uLensWas;
  uniform float uSee;
  // the fox, that much aside; or how it was a moment ago
  vec4 fox(vec2 off, float was){
    vec4 p = (was > .5 ? uLensWas : uLens) * vec4(vW + uAcross * off.x + uUp * off.y, 1.);
    vec2 uv = p.xy / max(p.w, .01) * .5 + .5;
    vec4 c = was > .5 ? texture2D(uWas, uv) : texture2D(uFox, uv);
    vec2 e = smoothstep(vec2(0.), vec2(.06), uv) * smoothstep(vec2(0.), vec2(.06), 1. - uv);
    return c * e.x * e.y * uSee * (1. - smoothstep(0., .25, uGone));
  }
  vec2 aside(vec2 b){ return vec2(0.); }
  float leans(vec2 b){ return 1.; }
  vec4 inside(vec2 o, vec2 b, vec4 seed){ return seed.x < 0. ? fox(o * 1.5, 0.) * .6 : fox(o * .8, step(.55, seed.y)); }
`;

export class Rift extends Ripple {
  /** What is caught in it, as it is now and as it was a moment ago. */
  private readonly now = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 });
  private readonly was = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 });
  private readonly at = { value: new THREE.Matrix4() };
  private readonly atWas = { value: new THREE.Matrix4() };
  private readonly see = { value: 0 };
  private readonly lens = new THREE.PerspectiveCamera(50, 1, 1, 60);
  /** Seconds since it was broken, or below 0 while it is whole. */
  private gone = -1;
  private mending = false;
  private turn = 0;
  private lit = false;
  private kept = -9;
  private readonly last = new THREE.Vector3();
  /** The way whoever comes near is going. */
  private readonly way = new THREE.Vector3(0, 0, -1);

  constructor(R: number) {
    super(R, [[0.5, 1, 0.12, 0.34], [0.96, 2, 0.34, 0.3]], CAUGHT); // prettier-ignore
    Object.assign(this.uniforms, { uFox: { value: this.now.texture }, uWas: { value: this.was.texture }, uLens: this.at, uLensWas: this.atWas, uSee: this.see });
    this.lens.layers.set(INSIDE);
  }
  /** Takes something in, or lets it out: out, it is seen like anything else. */
  hold(o: THREE.Object3D, in_: boolean) {
    o.traverse(m => m.layers.set(in_ ? INSIDE : 0));
  }
  /** Paints what is caught in it, from where you are. That happens only when it is in the picture, and near enough to make anything out. */
  protected override before(r: THREE.WebGLRenderer, world: THREE.Scene, eye: THREE.Vector3, far: number) {
    if (this.see.value <= 0 || this.gone >= 0.3) return;
    if (this.turn++ % 2 && this.lit) return;
    // the same lamps as outside, or everything in there would be built a second time for others
    if (!this.lit) world.traverse(o => o instanceof THREE.Light && o.layers.enable(INSIDE));
    this.lit = true;
    const { lens } = this,
      mid = this.group.position,
      d = Math.max(far, VIEW * 1.5);
    lens.position.copy(eye).sub(mid);
    if (lens.position.lengthSq() < 0.01) lens.position.set(0, 0, 1);
    lens.position.setLength(d).add(mid);
    lens.up.copy(this.uniforms.uUp.value);
    lens.lookAt(mid);
    lens.fov = (2 * Math.atan(VIEW / d) * 180) / Math.PI;
    lens.near = d - VIEW * 1.4;
    lens.far = d + VIEW * 1.4;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld(true);
    // some pieces are a moment behind
    const old = TIME.value - this.kept > 0.7 || TIME.value < this.kept;
    if (old) this.kept = TIME.value;
    const was = r.getRenderTarget(),
      { background: sky, matrixWorldAutoUpdate: own } = world,
      shade = r.shadowMap.autoUpdate,
      clear = r.getClearColor(_c).clone(),
      alpha = r.getClearAlpha();
    world.background = null;
    world.matrixWorldAutoUpdate = r.shadowMap.autoUpdate = false;
    r.setClearColor(0, 0);
    for (const [page, m] of [[this.now, this.at.value], ...(old ? [[this.was, this.atWas.value] as const] : [])] as const) {
      m.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse);
      r.setRenderTarget(page);
      r.clear();
      r.render(world, lens);
    }
    r.setRenderTarget(was);
    r.setClearColor(clear, alpha);
    r.shadowMap.autoUpdate = shade;
    world.matrixWorldAutoUpdate = own;
    world.background = sky;
  }
  get whole() {
    return this.gone < 0;
  }
  /** Goes to bits, on the way whoever flew into it was going. */
  smash() {
    this.gone = 0;
    this.mending = false;
    this.uniforms.uWay.value.copy(this.way);
  }
  /** Whole again, or as it was before: the pieces come back the way they went. */
  mend(at_once: boolean) {
    this.mending = true;
    if (at_once) this.gone = -1;
    else if (this.gone > FALL) this.gone = FALL;
  }
  /** `there`: it is up there at all. */
  update(dt: number, ship: THREE.Vector3, there: boolean) {
    if (this.gone >= 0) {
      this.gone += this.mending ? -dt * 1.6 : dt;
      if (this.mending && this.gone < 0) this.gone = -1;
    }
    _a.subVectors(ship, this.last);
    if (_a.lengthSq() > 1e-4 && _a.lengthSq() < 100) this.way.copy(_a).normalize();
    this.last.copy(ship);
    const u = this.uniforms,
      far = this.group.position.distanceTo(ship);
    u.uGone.value = this.gone;
    u.uAway.value = Math.max(0, this.gone);
    u.uWhole.value = Math.exp(-5 * u.uAway.value);
    this.near = smooth(230, 80, far);
    this.see.value = 0.7 * smooth(130, 40, far);
    this.group.visible = there && this.gone < FALL && u.uNear.value > 0;
  }
  /** True as something at `p` flies into it, from whichever side. */
  through(p: THREE.Vector3) {
    return this.group.position.distanceTo(p) < this.R * 0.7;
  }
}
const _a = new THREE.Vector3(),
  _c = new THREE.Color();
