/* SKYHENGE GUARDIANS / hurl.ts
   What the Void Titan throws while it still hangs over the islands, out of reach.
     Hurls   great splinters of its crystal with the void torn along behind them. Each is held up in its hand first, then comes down on a
             place that is marked from the moment it is let go, and opens a hole there that snaps shut again
   Rock stops them, so an island overhead is cover. */
import * as THREE from 'three';
import { CFG, clamp, rand, smooth } from './config';
import { GL_NOISE, TIME } from './textures';
import { GL_VOID, gem, gemMaterial, voidMaterial } from './titan';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { GameManager } from './main';
import type { VFXPool, WorldBuilder } from './world';

/** Seconds from its hand to the mark, how far round the mark it reaches, and seconds the hole is open. */
const FLIGHT = 1.75,
  REACH = 11,
  HOLE = 0.62;
/** Void torn into a strip: dark inside with stars in it, and burning cold along the edges. Wants the place in the world in `vW`, and in `vS`
    how far across the strip it is (-1 to 1), metres along it, and in the last place a number of its own. */
export const GL_TORN = /* glsl */ `
  ${GL_NOISE}
  ${GL_VOID}
  uniform float uTime;
  varying vec3 vW;
  varying vec4 vS;
  void main(){
    float x = abs(vS.x), z = vS.y * .11 - uTime * 3.2 + vS.w;
    float n = fbm(vec2(vS.x * 1.3 + vS.w, z)), torn = x + (n - .5) * 1.1;
    float a = 1. - smoothstep(.62, .82, torn);
    if (a < .02) discard;
    float burn = smoothstep(.46, .72, torn);
    vec3 c = voidSky(normalize(vW - cameraPosition), vec2(vS.w), uTime);
    c += mix(vec3(.34, .16, 1.35), vec3(1.1, .9, 2.3), smoothstep(.62, .78, torn)) * burn;
    // threads dragged along inside it
    c += vec3(.5, .34, 1.5) * smoothstep(.09, .0, abs(vn(vec2(vS.x * 3.4, z * .7)) - .5)) * .7;
    gl_FragColor = vec4(c, a);
  }`;

interface Hurl {
  readonly spike: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly tail: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly mark: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly hole: THREE.Mesh;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly dir: THREE.Vector3;
  t: number;
  state: 'idle' | 'held' | 'flying' | 'open';
}
const UP = new THREE.Vector3(0, 1, 0),
  _p = new THREE.Vector3();

export class Hurls {
  readonly list: Hurl[];
  constructor(
    scene: THREE.Scene,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const shard = gem(4.6, 5, 77, 3),
      strip = new THREE.PlaneGeometry(2, 1, 2, 30).translate(0, 0.5, 0),
      flat = new THREE.PlaneGeometry(2, 2),
      ball = new THREE.IcosahedronGeometry(1, 4),
      dark = voidMaterial();
    this.list = [0, 1].map(i => {
      const gemM = gemMaterial();
      gemM.uniforms.uTint.value.setRGB(0.6, 0.38, 1.9); // its violet, and not the pink of what can be shot
      const h: Hurl = {
        spike: new THREE.Mesh(shard, gemM),
        tail: new THREE.Mesh(strip, tailMaterial(i * 17)),
        mark: new THREE.Mesh(flat, markMaterial()),
        hole: new THREE.Mesh(ball, dark),
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        dir: new THREE.Vector3(0, -1, 0),
        t: 0,
        state: 'idle',
      };
      h.tail.frustumCulled = h.mark.frustumCulled = false;
      h.tail.renderOrder = 3;
      h.mark.renderOrder = 4;
      scene.add(h.spike, h.tail, h.mark, h.hole);
      return h;
    });
    this.reset();
  }
  reset() {
    for (const h of this.list) this.put(h, 'idle');
  }
  private put(h: Hurl, state: Hurl['state']) {
    h.state = state;
    h.t = 0;
    h.spike.visible = state === 'held' || state === 'flying';
    h.tail.visible = h.mark.visible = state === 'flying';
    h.hole.visible = state === 'open';
  }
  /** One grows in its hand at `at`: `k` 0 to 1. */
  hold(at: THREE.Vector3, k: number) {
    const h = this.list.find(q => q.state === 'held') ?? this.list.find(q => q.state === 'idle');
    if (!h) return;
    if (h.state === 'idle') this.put(h, 'held');
    h.from.copy(at);
    h.spike.position.copy(at);
    h.spike.quaternion.setFromAxisAngle(UP, TIME.value * 4);
    h.spike.scale.setScalar(0.01 + 3.6 * smooth(0, 1, k));
  }
  /** It lets go: at where the ship will be if it goes on as it is, or at the first rock on the way there. */
  cast(skiff: PlayerSkiff) {
    const h = this.list.find(q => q.state === 'held');
    if (!h) return;
    this.put(h, 'flying');
    h.to.copy(skiff.pos).addScaledVector(skiff.vel, FLIGHT * 0.92);
    h.to.y = clamp(h.to.y, CFG.seaY + 6, CFG.ceiling);
    h.dir.copy(h.to).sub(h.from);
    const far = h.dir.length();
    h.dir.divideScalar(far);
    h.to.copy(h.from).addScaledVector(h.dir, this.world.span(h.from, h.dir, far));
    h.spike.quaternion.setFromUnitVectors(UP, h.dir);
    h.mark.position.copy(h.to);
    this.audio.plunge(FLIGHT, h.to.x, h.to.z);
  }
  /** Those still held are let go of for nothing. */
  drop() {
    for (const h of this.list) if (h.state === 'held') this.put(h, 'idle');
  }
  update(dt: number, skiff: PlayerSkiff, game: GameManager, live: boolean) {
    for (const h of this.list) {
      if (h.state === 'idle' || h.state === 'held') continue;
      h.t += dt;
      if (h.state === 'open') {
        const k = h.t / HOLE;
        if (k >= 1) this.put(h, 'idle');
        else h.hole.scale.setScalar(REACH * 0.7 * smooth(0, 0.16, k) * (1 - smooth(0.4, 1, k) ** 2) + 0.01);
        continue;
      }
      const k = clamp(h.t / FLIGHT, 0, 1),
        s = k ** 1.5,
        long = h.from.distanceTo(h.to);
      _p.lerpVectors(h.from, h.to, s);
      h.spike.position.copy(_p);
      h.spike.rotateOnAxis(UP, dt * 7);
      const u = h.tail.material.uniforms;
      u.uFrom.value.copy(h.from).addScaledVector(h.dir, Math.max(0, s * long - 78));
      u.uTo.value.copy(_p);
      const m = h.mark.material.uniforms;
      m.uK.value = k;
      if (Math.random() < dt * 60) this.fx.spark(_p.x + rand(-2, 2), _p.y + rand(-2, 2), _p.z + rand(-2, 2), rand(-5, 5), rand(-5, 5), rand(-5, 5), rand(0.4, 0.9), rand(0.16, 0.36), 1.4, 0.8, 3.2, 0, 1);
      if (k < 1) continue;
      this.put(h, 'open');
      h.hole.position.copy(h.to);
      this.burst(h.to);
      if (live && !skiff.dead && skiff.pos.distanceTo(h.to) < REACH) game.beamHit();
    }
  }
  private burst({ x, y, z }: THREE.Vector3) {
    const { fx } = this;
    fx.shock(x, y, z, REACH * 1.5, 0.5, 1.3, 0.9, 2.8, false);
    fx.flash(x, y, z, REACH, 0.12, 1.2, 0.9, 2.6);
    for (let i = 0; i < 34; i++) {
      // flung out, and drawn straight back in as it shuts
      _p.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      const v = rand(26, 60);
      if (i % 3) fx.spark(x, y, z, _p.x * v, _p.y * v, _p.z * v, rand(0.3, 0.8), rand(0.14, 0.34), 1.5, 0.9, 3.4, 0, 3);
      else fx.shard(x, y, z, _p.x * v * 0.7, _p.y * v * 0.7, _p.z * v * 0.7, rand(0.7, 1.3), rand(0.4, 1.1), 0.3, 0.18, 0.95);
    }
    this.audio.gulf(x, z);
  }
}

const tailMaterial = (own: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFrom, uTo;
      varying vec3 vW;
      varying vec4 vS;
      void main(){
        float k = position.y, long_ = distance(uFrom, uTo);
        vec3 along = (uTo - uFrom) / max(long_, .01), p = mix(uFrom, uTo, k);
        float loose = (1. - k) * smoothstep(0., 40., long_);
        p += vec3(sin(k * 13. - uTime * 9.), cos(k * 11. - uTime * 8.), sin(k * 9. + uTime * 7.)) * 2.2 * loose;
        vec3 side = normalize(cross(along, p - cameraPosition) + 1e-5);
        p += side * position.x * mix(.4, 3.6, smoothstep(0., .8, k)) * smoothstep(1.02, .93, k);
        vW = p;
        vS = vec4(position.x, k * long_, 0., ${own.toFixed(1)});
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: GL_TORN,
  });
/** Where it will come down: a ring as wide as it reaches, and a second one closing from there on the middle. It is there when that is shut. Always
    faces you. Upright on a phone you see neither side of the first one if you are in it, so the second has to come to where you look. */
const markMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: TIME, uK: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      varying float vFar;
      void main(){
        vP = position.xy * 1.2;
        vec4 p = viewMatrix * vec4(modelMatrix[3].xyz, 1.);
        vFar = -p.z;
        p.xy += position.xy * ${(REACH * 1.2).toFixed(1)};
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      uniform float uTime, uK;
      varying vec2 vP;
      varying float vFar;
      void main(){
        float r = length(vP), w = max(fwidth(r) * 1.2, .035), a = atan(vP.y, vP.x);
        float edge = smoothstep(w, 0., abs(r - 1.)), near = mix(1., .07, uK), shut = smoothstep(w * .8, 0., abs(r - near));
        // broken into four, and turning as it shuts
        shut *= smoothstep(.12, .3, abs(sin(2. * a + uK * 5.)));
        float inside = smoothstep(1., .55, r) * (.10 + .16 * uK) + smoothstep(.09, .02, abs(vn(vP * 3.2 + uTime) - .5)) * smoothstep(1., .8, r) * .35 * uK;
        inside *= smoothstep(18., 70., vFar); // you have to be able to see out of one you are in
        float k = max(edge * (.65 + .35 * uK), shut), show = smoothstep(0., .08, uK);
        vec3 c = mix(vec3(.55, .3, 1.7), vec3(2., 1.7, 3.2), k);
        float alpha = clamp(k + inside, 0., 1.) * show;
        if (alpha < .01) discard;
        gl_FragColor = vec4(c, alpha);
      }`,
  });
