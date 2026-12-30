/* SKYHENGE GUARDIANS / crack.ts
   The way into the fox's wood, which it tears open at the back of its island at home. It is broken air like the rift the fox was caught in (ripple.ts), and in
   the middle of it the wood shows, bright, the way the worlds do in their portals: a hole you can go round and fly into from any side. */
import * as THREE from 'three';
import { clamp, smooth } from './config';
import { PANE } from './portals';
import { FALL, Ripple } from './ripple';
import { GL_UNPACK, VISTAS } from './vistas';
import type { Portals, Sheet } from './portals';

/** How much of it, from the middle out, the wood fills. */
const MOUTH = 0.76,
  /** Seconds it takes to tear open. */
  TEAR = 1.1;

const WOOD = /* glsl */ `
  precision highp sampler2DArray;
  ${GL_UNPACK}
  uniform sampler2DArray uPage;
  uniform vec2 uTurn; // how far round it you are, and how far over it
  uniform float uOpen, uSpread, uClear;
  // how near the edge of the hole: 1 is there
  float reach(vec2 b){ return length(b) / (uR * ${MOUTH} * max(uOpen, .01)); }
  // light is drawn round the hole, and what is behind it shows again, small and turned over, along its edge
  vec2 aside(vec2 b){
    float r = max(reach(b), .7);
    return -b * (1.15 / (r * r * r * r)) * smoothstep(1.8, 1.05, r) * uOpen;
  }
  float leans(vec2 b){ return smoothstep(.35, 1.15, reach(b)); }
  vec4 page(vec2 uv, float by){ return texture(uPage, vec3(uv, ${VISTAS.indexOf('wood')}.), by); }
  vec3 prism(float a){ return .5 + .5 * cos(a + vec3(0., 2.1, 4.2)); }
  vec4 inside(vec2 o, vec2 b, vec4 seed){
    bool piece = seed.x >= 0.;
    float r = reach(b), a = atan(b.y, b.x);
    // no clean circle: its edge stirs, and each piece in front of it breaks off a little further in or out
    float rag = r + .035 * sin(a * 5. + uTime * .7) + .025 * sin(a * 11. - uTime * 1.1) + (piece ? (seed.x - .5) * .34 : 0.);
    float in_ = smoothstep(1.02, .93, rag);
    vec4 f = vec4(0.);
    if (in_ > 0.) {
      // whole in the middle and squeezed together toward the edge, stirred by whatever stirs the air
      vec2 q = (b + o * .8) / (uR * ${MOUTH} * max(uOpen, .01));
      float k = min(length(q), 1.15), soft = mix(2.6, .15, uClear) + 1.7 * k * k;
      vec2 uv = q * (.60 + .26 * pow(k, 6.)) * .5 + .5, far = -uTurn * vec2(.2, .12);
      float deep = page(uv, 3.).a;
      deep = page(uv + far * (1. - deep), 2.).a;
      uv += far * (1. - deep);
      // soft, from a few sharp looks, with the colours coming apart a little on the way out
      vec2 l = q / max(k, .01) * .0024 * exp2(soft) * (1. + k), m = vec2(-l.y, l.x) * .8;
      float by = soft * .6;
      vec3 c = lit(page(uv, by).rgb) * .28 + lit(page(uv + l, by).rgb) * vec3(.30, .18, .06) + lit(page(uv - l, by).rgb) * vec3(.06, .18, .30) + (lit(page(uv + m, by).rgb) + lit(page(uv - m, by).rgb)) * .18;
      // It is night over there and evening here. So the dark parts are lifted, or it would be a black hole in a bright sky, and its moonlight stands in it like mist
      float lum = dot(c, vec3(.3, .55, .15));
      c = max(mix(vec3(lum), c, 1.12), 0.) * (1.2 * pow(lum + .004, .85) / (lum + .06)) / (1. + .5 * max(lum - .5, 0.));
      c += vec3(.07, .035, .10) * (.4 + .6 * k);
      c = mix(vec3(.62, .30, .66), c, smoothstep(uSpread * 1.3, uSpread * 1.3 - .3, k));
      vec2 w = wave(length(b));
      c *= 1. + .3 * w.x;
      f = vec4(c * in_, in_);
    }
    // its edge: light come apart, brightest where it passes from here to there
    float line = exp(-pow((rag - .985) * 26., 2.)), glow = exp(-abs(r - 1.) * (r > 1. ? 6.5 : 9.)), some = smoothstep(-.7, 1., sin(a * 3. - uTime * .5 + 2. * sin(a * 2. + uTime * .23)));
    f.rgb += mix(vec3(1.), prism(a * 2. + r * 9. - uTime * .4), .62) * (line * (.14 + .6 * some) + glow * .09) * uOpen;
    return f;
  }
`;

export class Crack extends Ripple {
  /** 0 before the sky breaks, 1 once the hole is all there. */
  open = 0;
  private readonly spot = new THREE.Group();
  private readonly sheet: Sheet;
  /** Seconds since it broke open, while anybody can have seen it. */
  private since = 9;
  private readonly more = { uTurn: { value: new THREE.Vector2() }, uOpen: { value: 0 }, uSpread: { value: 0 }, uClear: { value: 0 } };

  constructor(
    R: number,
    private readonly portals: Portals,
  ) {
    super(R, [[0.98, 2, 0.3, 0.42]], WOOD); // prettier-ignore
    Object.assign(this.uniforms, this.more, { uPage: { value: portals.page } });
    // the leaves that blow out of it, and the ones going round it
    this.spot.scale.setScalar((R * MOUTH) / PANE);
    this.group.add(this.spot);
    this.sheet = portals.hang(this.spot, 'wood', true);
  }
  /** Has the view behind it painted, which takes a moment: called before anybody can see it. */
  ready() {
    this.portals.ask(this.sheet);
  }
  protected override before(_r: THREE.WebGLRenderer, _world: THREE.Scene, eye: THREE.Vector3, far: number) {
    // round at the back it is the same view the other way about, so there is no side from which it ends
    const { x, y } = this.group.position;
    this.more.uTurn.value.set((eye.x - x) / Math.max(far, 1), clamp((eye.y - y) / Math.max(far, 1), -1, 1));
  }
  /** Steps it on. It tears open in about a second, and then it is there for good. */
  update(dt: number, ship: THREE.Vector3, on: boolean) {
    this.group.visible = this.sheet.open = on;
    if (!on) return;
    if (this.open < 0.01) this.since = 0;
    this.since += dt;
    this.open = Math.min(1, this.open + dt / TEAR);
    const u = this.uniforms,
      { more } = this,
      far = this.group.position.distanceTo(ship),
      k = this.open;
    // it gapes a little too wide before it settles, and its pieces are thrown and drift back to where they come to rest
    more.uOpen.value = smooth(0, 0.55, k) * (1 + 0.22 * Math.sin(Math.PI * smooth(0.3, 1, k)));
    u.uWhole.value = k;
    u.uAway.value = 1.5 * (1 - k) ** 2;
    u.uGone.value = this.since < FALL ? this.since : -1;
    more.uSpread.value = this.sheet.spread;
    more.uClear.value = smooth(170, 35, far);
    this.near = smooth(300, 150, far);
  }
  /** True as something at `p` goes into it, from whichever side. */
  through(p: THREE.Vector3) {
    const { x, y, z } = this.group.position;
    return this.open > 0.3 && this.group.visible && Math.hypot(p.x - x, p.z - z) < this.R * 0.55 && Math.abs(p.y - y) < this.R * 0.72;
  }
}
