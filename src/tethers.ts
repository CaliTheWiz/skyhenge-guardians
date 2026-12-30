/* SKYHENGE GUARDIANS / tethers.ts
   What ties the crystals on the islands to the Void Titan while it hangs overhead: a living cord out of each, up into its chest, that carries what the
   crystal draws to it. They are also how a crystal is found from far off. When one breaks its cord lets go at that end and lashes back up to the Titan. */
import * as THREE from 'three';
import { TAU, clamp, rand, smooth } from './config';
import { FUME, FUMES, brew } from './fumes';
import { CANYON, CRYSTALS } from './layout';
import { TIME } from './textures';
import type { AudioEngine } from './audio';
import type { CrystalField } from './entities';
import type { VFXPool } from './world';

const COUNT = CRYSTALS.length - CANYON,
  /** Pieces along each: enough for the lash when it is cut. */
  LONG = 56,
  /** Seconds one takes to climb to the Titan when it first shows, and to lash back up when it is cut. */
  CLIMB = 2.2,
  LASH = 1.15,
  CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Where they go in, round the doors of its chest, in its own units. */
const HOLDS = Array.from({ length: COUNT }, (_, i) => {
  const a = ((i + 0.5) / COUNT) * TAU;
  return new THREE.Vector3(Math.cos(a) * 3.1, 0.4 + Math.sin(a) * 3.4, 4.2);
});

const _p = new THREE.Vector3();

export class Tethers {
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Of each: whether it is there, and seconds since it began to climb or was cut. */
  readonly list: { state: 'none' | 'held' | 'cut'; t: number; readonly from: THREE.Vector3; readonly to: THREE.Vector3; readonly now: THREE.Vector4 }[];

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    this.list = HOLDS.map(() => ({ state: 'none' as const, t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), now: new THREE.Vector4() }));
    const at: number[] = [],
      id: number[] = [];
    for (let i = 0; i < COUNT; i++)
      for (let j = 0; j <= LONG; j++) {
        const n = at.length / 3;
        at.push(-1, j / LONG, i, 1, j / LONG, i);
        if (j < LONG) id.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(id);
    this.mesh = new THREE.Mesh(
      g,
      cordMaterial(
        this.list.map(q => q.from),
        this.list.map(q => q.to),
        this.list.map(q => q.now),
      ),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.reset();
  }
  reset() {
    for (const q of this.list) {
      q.state = 'none';
      q.now.set(0, 0, 0, 0);
    }
    this.mesh.visible = false;
  }
  /** `titan` is what they hang from, and `watching` whether it is still up there and holds the crystals that stand. True when one was cut just now. */
  update(dt: number, crystals: CrystalField, titan: THREE.Object3D, watching: boolean) {
    let cut = false,
      any = false;
    this.list.forEach((q, i) => {
      const c = crystals.list[CANYON + i];
      if (q.state === 'none') {
        if (!watching || !c.alive) return;
        q.state = 'held';
        q.t = 0;
      }
      any = true;
      q.t += dt;
      q.to.copy(HOLDS[i]).applyMatrix4(titan.matrixWorld);
      if (q.state === 'held') {
        if (c.alive) {
          q.from.copy(c.pos);
          // how much of it there is, from the crystal up; how far it is gone again from there; and how hard it is fought for
          q.now.set(smooth(0, 1, clamp(q.t / CLIMB, 0, 1)), 0, Math.max(c.hit, c.crack * 0.8), 0);
          return;
        }
        q.state = 'cut';
        q.t = 0;
        cut = true;
        this.part(q.from);
      }
      const k = clamp(q.t / LASH, 0, 1);
      q.now.set(1, k * k * (1.6 - 0.6 * k), 1 - k, CALM ? 0.25 : 1);
      if (k >= 1) {
        q.state = 'none';
        q.now.set(0, 0, 0, 0);
      }
    });
    this.mesh.visible = any;
    return cut;
  }
  /** It lets go of what is left of its crystal. */
  private part({ x, y, z }: THREE.Vector3) {
    for (let i = 0; i < 26; i++) {
      const up = rand(4, 60);
      _p.set(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).multiplyScalar(rand(8, 30));
      this.fx.spark(x, y + up, z, _p.x, _p.y + 26, _p.z, rand(0.4, 1), rand(0.14, 0.34), 1.6, 0.6, 3, 0, 1.5);
    }
    this.audio.twang(x, z);
  }
}

/** One strip for all of them, each turned to face you along its whole length. It leaves its crystal straight up, clear of the rock beside it, and bends
    over to the Titan. Never thinner than can be seen on a phone from across the islands. */
const cordMaterial = (from: THREE.Vector3[], to: THREE.Vector3[], now: THREE.Vector4[]) => {
  brew();
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: TIME, uFrom: { value: from }, uTo: { value: to }, uNow: { value: now }, uFume: FUME },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uFrom[${COUNT}], uTo[${COUNT}];
      uniform vec4 uNow[${COUNT}];
      varying vec4 vS;
      varying vec3 vK;
      vec3 A, B;
      vec4 now;
      float own;
      vec3 at(float k){
        vec3 lift = A + vec3(0., (B.y - A.y) * .35, 0.);
        vec3 p = mix(mix(A, lift, k), mix(lift, B, k), k);
        // it is never quite still, and cut, its loose end lashes about
        float hang = k * (1. - k) * 4., free = 1. - (k - now.y) / max(1. - now.y, .02);
        p += vec3(sin(k * 9. - uTime * 1.3 + own), 0., cos(k * 8. - uTime * 1.1 + own * 2.)) * 1.7 * hang;
        float lash = now.w * step(.0001, now.y) * free * free * 17. * smoothstep(1., .75, now.y);
        p += vec3(sin(k * 21. + uTime * 15. + own), .5 * sin(k * 17. - uTime * 12.), cos(k * 19. + uTime * 13.)) * lash;
        return p;
      }
      void main(){
        int i = int(position.z + .5);
        A = uFrom[i]; B = uTo[i]; now = uNow[i];
        own = position.z * 2.4;
        if (now.x <= now.y) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float k = mix(now.y, now.x, position.y);
        vec3 p = at(k), way = at(k + .01) - at(k - .01);
        float far = distance(p, cameraPosition), wide = max(1.7, far * .0085);
        wide *= mix(1., .55, smoothstep(.75, 1., k)) * smoothstep(0., .02, k - now.y + .004);
        vec3 side = normalize(cross(way, p - cameraPosition) + 1e-5);
        vS = vec4(position.x, k * distance(A, B), k, own);
        vK = vec3(far, now.z, max(smoothstep(.06, 0., now.x - k) * step(now.x, .999), smoothstep(.1, 0., k - now.y) * step(.0001, now.y)));
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * position.x * wide, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec4 vS;
      varying vec3 vK; // metres away, how hard it is fought for, and how near an end that is on the move
      ${FUMES}
      void main(){
        float x = vS.x, z = vS.y, r = abs(x);
        float soft = 1. - r * r;
        // two strands wound round a bright core
        float turn = z * .17 - uTime * 4. + vS.w, s1 = x - .5 * sin(turn), s2 = x + .5 * sin(turn);
        float strands = exp(-s1 * s1 * 60.) * (.65 + .35 * cos(turn)) + exp(-s2 * s2 * 60.) * (.65 - .35 * cos(turn));
        float n = fume(vec2(x * 1.6 + vS.w, z * .13 - uTime * 2.6)), wisp = thread(vec2(x * 1.3 + vS.w, z * .07 - uTime * 1.7));
        // what it takes from the crystal, going up to it in gulps
        float g = fract(z / 62. - uTime * .62 + vS.w * .37), gulp = smoothstep(0., .5, g) * smoothstep(1., .86, g);
        float core = exp(-x * x * mix(70., 16., gulp));
        float flick = 1. + vK.y * .9 * sin(uTime * 47. + z * .2);
        // pink where there is something to shoot, and the Titan's own cold violet from there on
        vec3 hue = mix(vec3(1.9, .2, .72), vec3(.72, .34, 2.1), smoothstep(.04, .34, vS.z));
        vec3 c = hue * (strands * .8 + wisp * soft * .7 + exp(-r * r * 5.) * (.16 + .5 * gulp) * (.5 + n));
        c += mix(hue, vec3(1.7, 1.45, 2.2), .55) * core * (.55 + 1.1 * gulp);
        c += vec3(1.3, .9, 2.4) * smoothstep(.95, 1., vS.z) * exp(-r * r * 3.); // and in it goes
        c *= flick;
        c += vec3(2.2, 1.7, 2.6) * vK.z * exp(-r * r * 6.);
        // close by it thins, or it would hide what you came to shoot
        float show = soft * mix(.3, 1., smoothstep(8., 55., vK.x)) * exp(-vK.x * .0006);
        gl_FragColor = vec4(c * show, clamp(.55 * soft * (.4 + n), 0., 1.) * show);
      }`,
  });
};
