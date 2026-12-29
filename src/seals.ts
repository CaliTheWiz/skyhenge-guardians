/* SKYHENGE GUARDIANS / seals.ts
   Whether a great ring at home is open, told from across the sky without a word.
     Seals   what the void has done to a ring that is sealed, and the light that pours out round one that is open
   A sealed ring is held shut by the Void Titan's own irons, the same it put on the Sky Dragon: four cuffs clamped over the stone, and
   chains from them to a great lock in the middle. Its crystals have grown out of the stone round about, and the void itself has soaked
   into the ring and smokes off it. An open one has none of that and is the brightest thing on its side of the sky. The sheet between
   them, a lid of the void or the view of a world, is in portals.ts. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { GATE, TAU, clamp, damp, rand, seeded, smooth } from './config';
import { REGAL, patinaMaterial } from './patina';
import { PLATE, band, hollow, limb } from './shackles';
import { GL_NOISE, SURFACE, TIME } from './textures';
import { GL_VOID, gem, gemMaterial } from './titan';
import { GeoBatch, M, PropBatch } from './world';
import type { AudioEngine } from './audio';
import type { Prop, VFXPool } from './world';

/** How far out the light round an open ring reaches, in ring radii. */
const REACH = 2.5;
/** Seconds the irons shake, with light coming through behind them, before they burst. */
const STRAIN = 1.3;
/** Seconds the broken irons fly before they are gone. */
const FLY = 1.7;
/** Where the cuffs sit, as angles round the ring: clear of the gap in its crown, of its feet, and of the stones in the last one. */
const CUFFS = [42, 138, 207, 333].map(a => (a * Math.PI) / 180);
/** How big the lock in the middle is, out to its rim. */
const LOCK = 4.6;
export interface Seal {
  readonly spot: THREE.Object3D;
  /** What holds it shut, or null for one that is never sealed. */
  readonly bonds: { readonly all: THREE.Object3D; readonly irons: Prop; readonly crystals: Prop; readonly taint: Prop } | null;
  readonly glow: Prop;
  readonly light: readonly [r: number, g: number, b: number];
  /** How far the light is up. */
  k: number;
  open: boolean;
  /** Seconds until it bursts open, or 0. */
  wait: number;
  /** Seconds since it burst. */
  gone: number;
  /** Something of the void has just gone in: 1, and dying away. */
  fed: number;
  /** How far the void has soaked in, and how far the irons and crystals have closed on it. Both are 1 but in the story of how it came to be. */
  soak: number;
  held: number;
}

/** Every piece of iron on one ring. Each corner knows the middle of its own piece and which way that flies off, so all of it bursts link
    by link though it is one draw. */
const irons = () => {
  const q = seeded(171),
    b = new GeoBatch(seeded(172), SURFACE.obsidian.scale),
    { R } = GATE,
    own: number[] = [],
    hard = { rough: 0.06, jitter: 0.2 },
    gilt = { jitter: 0.1, gold: 1 },
    /** All that `make` adds is one piece, with its middle at `m`. */
    part = (m: THREE.Vector3, make: () => void, fast = 1) => {
      const from = b.pos.length / 3;
      make();
      const way = new THREE.Vector3(m.x + (q() - 0.5) * 14, m.y + (q() - 0.5) * 14, (q() - 0.35) * 46).setLength((13 + q() * 22) * fast);
      for (let i = from; i < b.pos.length / 3; i++) own.push(m.x, m.y, m.z, way.x, way.y, way.z);
    },
    link = new THREE.TorusGeometry(1, 0.36, 4, 8).scale(0.78, 1.24, 1).rotateX(Math.PI / 2); // lies along z
  b.patina = true;
  for (const a of CUFFS) {
    // round the stone: the band goes about z, so it is turned to go about the way the ring runs there
    const at = new THREE.Matrix4().makeRotationZ(a).multiply(M(R, 0, 0, Math.PI / 2)),
      out = (k: number) => new THREE.Vector2(Math.cos(k) * 3.5, Math.sin(k) * 3.9);
    for (const half of [0, Math.PI])
      part(new THREE.Vector3(Math.cos(a) * (R + (half ? -3 : 3)), Math.sin(a) * (R + (half ? -3 : 3)), 0), () => {
        band(b, half - Math.PI / 2 + 0.05, half + Math.PI / 2 - 0.05, 7, out, 0.95, at);
        for (const k of [-0.95, 0, 0.95]) {
          if (half && !k) continue; // the chain's eye is there
          const o = out(half + k),
            spike = at.clone().multiply(new THREE.Matrix4().makeTranslation(o.x, o.y, 0)).multiply(new THREE.Matrix4().makeRotationZ(half + k - Math.PI / 2));
          b.add(limb([[0, 0.4, 0], [0, 2.1, 0.2], [0, 4, 0.9]], [1, 0.62, 0.03], 5), spike, PLATE, hard);
          b.add(limb([[0, 0.9, 0], [0, 1.4, 0.05]], [1.06, 0.98], 5), spike, 0xffffff, gilt);
        }
        if (half) b.add(new THREE.TorusGeometry(1.25, 0.42, 5, 9), new THREE.Matrix4().makeRotationZ(a).multiply(M(R - 5.6, 0, 0)), 0xffffff, gilt);
      });
    // the chain, hanging a little, from the cuff to the lock
    const p0 = new THREE.Vector3(Math.cos(a) * (R - 6.4), Math.sin(a) * (R - 6.4), 0),
      p1 = new THREE.Vector3(Math.cos(a) * (LOCK + 0.7), Math.sin(a) * (LOCK + 0.7) * 0.9, 0),
      n = 5,
      step = p0.distanceTo(p1) / n;
    for (let i = 0; i < n; i++) {
      const m = p0.clone().lerp(p1, (i + 0.5) / n),
        sag = (x: number) => -Math.sin(x * Math.PI) * 0.8;
      m.y += sag((i + 0.5) / n);
      const d = p1.clone().sub(p0).setLength(step);
      d.y += sag((i + 1) / n) - sag(i / n);
      const size = (step * 1.42) / 3.16,
        turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (i % 2 ? Math.PI / 2 : 0) + 0.3));
      part(m, () => b.add(link, new THREE.Matrix4().compose(m, turn, new THREE.Vector3(size * 1.7, size * 1.7, size * 1.06)), i % 2 ? 0xffffff : PLATE, i % 2 ? gilt : hard), 1.2);
    }
  }
  // the lock: a heavy ring in the middle of it all, with claws closed over the crystal that it holds
  for (const half of [0, 1]) {
    const mid = (half + 0.5) * Math.PI + 0.3;
    part(new THREE.Vector3(Math.cos(mid) * 3, Math.sin(mid) * 3, 0), () => {
      band(b, half * Math.PI + 0.33, half * Math.PI + Math.PI + 0.27, 8, k => new THREE.Vector2(Math.cos(k) * (LOCK - 1.5), Math.sin(k) * (LOCK - 1.5)), 1.05);
      for (let i = 0; i < 4; i++) {
        const k = half * Math.PI + 0.3 + ((i + 0.5) / 4) * Math.PI,
          at = new THREE.Matrix4().makeRotationZ(k - Math.PI / 2);
        for (const f of [-1, 1]) b.add(limb([[0, LOCK - 1.4, f * 1.5], [0, LOCK - 1.9, f * 3], [0, LOCK - 3.5, f * 3.5]], [0.55, 0.42, 0.04], 5), at, 0xffffff, gilt);
        if (i % 2) b.add(limb([[0, LOCK - 0.2, 0], [0, LOCK + 1.6, 0], [0, LOCK + 3, 0.3]], [0.8, 0.5, 0.03], 5), at, PLATE, hard);
      }
    });
  }
  const g = carveGeometry(b.build(), 0.2),
    part_ = new Float32Array(own);
  const buf = new THREE.InterleavedBuffer(part_, 6);
  g.setAttribute('aCore', new THREE.InterleavedBufferAttribute(buf, 3, 0));
  g.setAttribute('aWay', new THREE.InterleavedBufferAttribute(buf, 3, 3));
  return g;
};
/** The irons' own void, and what makes them fly: `aGone` is how many seconds ago they burst. */
const flying = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  hollow(sh);
  sh.vertexShader = 'attribute vec3 aCore, aWay;\nattribute float aGone;\n' + sh.vertexShader.replace(
    '#include <begin_vertex>',
    `#include <begin_vertex>
    if (aGone > 0.) {
      float s = aGone * 7. + aCore.x, c = cos(s) , n = sin(s);
      vec3 q = (transformed - aCore) * smoothstep(${FLY.toFixed(1)}, ${(FLY * 0.45).toFixed(2)}, aGone);
      q.xz = mat2(c, n, -n, c) * q.xz;
      q.yz = mat2(c, -n, n, c) * q.yz;
      transformed = aCore + q + aWay * (1. - exp(-aGone * 1.6)) / 1.6 + vec3(0., -9. * aGone * aGone, 0.);
    }`,
  );
};
/** The crystals on one ring: clusters of them out of the stone on both faces, some leaning in over the hole and some out past the edge so
    that its very outline is broken, and one in the lock. */
const crystals = () => {
  const q = seeded(174),
    { R } = GATE,
    kinds = [gem(2.6, 6, 31, 0), gem(3.1, 5, 32, 0), gem(2.2, 6, 33, 2)],
    b = new GeoBatch(seeded(175)),
    up = new THREE.Vector3(0, 1, 0),
    d = new THREE.Vector3(),
    stand = (a: number, r: number, z: number, out: number, along: number, face: number, size: number, kind: number) => {
      d.set(Math.cos(a) * out - Math.sin(a) * along, Math.sin(a) * out + Math.cos(a) * along, face).normalize();
      b.add(kinds[kind], new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z).addScaledVector(d, size * 1.3), new THREE.Quaternion().setFromUnitVectors(up, d), new THREE.Vector3(size, size * (0.9 + q() * 0.5), size)), 0xffffff, { jitter: 0 });
    };
  // where each cluster is, clear of the cuffs and the feet
  for (const deg of [12, 26, 62, 82, 104, 121, 156, 172, 190, 228, 250, 272, 293, 315, 350]) {
    const a = ((deg + (q() - 0.5) * 5) * Math.PI) / 180,
      low = Math.sin(a) < -0.7,
      n = 2 + Math.floor(q() * 2.4);
    for (let i = 0; i < n; i++) {
      const face = q() < 0.5 ? -1 : 1,
        away = !low && i === 0 ? 1.5 : -0.55 - q() * 1.1; // out past it, or in over the hole
      stand(a + (q() - 0.5) * 0.14, R + (away > 0 ? 1.4 : -1.2), face * (0.4 + q() * 1.6), away, (q() - 0.5) * 1.5, face * (0.25 + q() * 0.75), (i ? 0.62 : 1.05) + q() * 0.7, Math.floor(q() * 3));
    }
  }
  b.add(gem(1.35, 7, 36, 0), M(0, 0, 0, Math.PI / 2, 0, 0.3, 2.1, 1.9, 2.1), 0xffffff, { jitter: 0 });
  return b.build();
};
/** What the void looks like where it has soaked into the stone: a skin over the ring, and smoke off its edge. `aOff` is -1 on the skin, and
    on the smoke how far out it is. */
const stain = () => {
  const { R } = GATE,
    n = 72,
    pos: number[] = [],
    off: number[] = [],
    index: number[] = [],
    strip = (at: (a: number, k: number) => [number, number, number], rows: number, of: (k: number) => number) => {
      const from = pos.length / 3;
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= n; i++) {
          pos.push(...at((i / n) * TAU, j / rows));
          off.push(of(j / rows));
          if (i < n && j < rows) {
            const p = from + j * (n + 1) + i;
            index.push(p, p + 1, p + n + 1, p + n + 1, p + 1, p + n + 2);
          }
        }
    };
  strip((a, k) => {
    const r = R + Math.cos(k * TAU) * 3.3;
    return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(k * TAU) * 3.9];
  }, 9, () => -1);
  strip((a, k) => {
    const r = R * (0.96 + k * 0.82);
    return [Math.cos(a) * r, Math.sin(a) * r, 0];
  }, 3, k => k);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aOff', new THREE.Float32BufferAttribute(off, 1));
  g.setIndex(index);
  return g;
};
const stainMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: TIME },
    vertexShader: /* glsl */ `
      attribute vec2 aTaint;
      attribute float aOff;
      uniform float uTime;
      varying vec3 vP, vW;
      varying float vOff;
      flat varying vec2 vT;
      void main(){
        vP = position;
        vOff = aOff;
        vT = aTaint;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      ${GL_VOID}
      uniform float uTime;
      varying vec3 vP, vW;
      varying float vOff;
      flat varying vec2 vT; // how much of it there is, and how hard it has just been fed
      void main(){
        float t = uTime, r = length(vP.xy);
        vec2 d = vP.xy / r;
        float a, burn;
        if (vOff < 0.) {
          // it creeps over the stone in tongues, and never lies quite still
          float n = fbm(vP.xy * .21 + vP.z * vec2(.13, -.17) + vec2(t * .05, -t * .035)) + .16 * (vn(vP.xy * .9 + vP.z * .7 - t * .22) - .5);
          float lies = n - (.505 - .10 * vT.y) + (vT.x - 1.) * .6;
          a = smoothstep(0., .035, lies) * .96;
          burn = smoothstep(.075, .0, lies);
        } else {
          // smoke of it, torn off outward
          float c = cos(vOff * .9 - t * .07), s = sin(vOff * .9 - t * .07);
          vec2 q = mat2(c, -s, s, c) * d;
          float n = fbm(q * 3.6 + vec2(vOff * 1.4 - t * .16, vOff * .9)) + .25 * (vn(q * 13. - vec2(t * .4 - vOff * 3.)) - .5);
          float lies = n - .40 - (vOff * .52 / (1. + vT.y * .7)) + (vT.x - 1.) * .6;
          a = smoothstep(0., .10, lies) * .9;
          burn = smoothstep(.13, .02, lies);
        }
        if (a < .01) discard;
        vec3 c = voidSky(normalize(vW - cameraPosition), vec2(0.), t);
        c += vec3(.30, .13, 1.05) * burn * (1. + 1.8 * vT.y) + vec3(.16, .08, .5) * vT.y;
        gl_FragColor = vec4(c, a);
      }`,
  });

/** What the light is drawn on: a flat ring in the plane of the stones, and a bell on either side of it for what pours out along the way
    through. `aAlong` is how far down the bell a corner is, or -1 on the flat ring. */
const shine = () => {
  const { R } = GATE,
    n = 40,
    pos: number[] = [],
    along: number[] = [],
    index: number[] = [],
    strip = (r0: number, z0: number, k0: number, r1: number, z1: number, k1: number) => {
      const from = pos.length / 3;
      for (let i = 0; i <= n; i++) {
        const c = Math.cos((i / n) * TAU),
          s = Math.sin((i / n) * TAU);
        pos.push(c * r0, s * r0, z0, c * r1, s * r1, z1);
        along.push(k0, k1);
        if (i < n) index.push(from + i * 2, from + i * 2 + 1, from + i * 2 + 2, from + i * 2 + 2, from + i * 2 + 1, from + i * 2 + 3);
      }
    };
  strip(R * 0.86, 0, -1, R * REACH, 0, -1);
  for (const k of [-1, 1]) strip(R * 0.88, k * 2, 0, R * 1.18, k * 46, 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(index);
  return g;
};

export class Seals {
  private readonly list: Seal[] = [];
  private readonly irons: PropBatch;
  private readonly crystals: PropBatch;
  private readonly taints: PropBatch;
  private readonly glows: PropBatch;
  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    many: number,
  ) {
    const iron = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, flying, 'seal');
    this.irons = new PropBatch(scene, irons(), iron, many, { shadow: true, data: { aRune: 3, aGone: 1 } });
    this.irons.mesh.castShadow = false; // the ring throws one already, and this would double what they cost
    this.crystals = new PropBatch(scene, crystals(), gemMaterial(), many, { tint: true });
    this.taints = new PropBatch(scene, stain(), stainMaterial(), many, { order: 2, data: { aTaint: 2 } });
    this.glows = new PropBatch(
      scene,
      shine(),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME },
        vertexShader: /* glsl */ `
          attribute vec4 aLight;
          attribute float aAlong;
          varying vec2 vP;
          varying float vA;
          flat varying vec4 vL;
          varying float vFar;
          void main(){
            vP = position.xy / ${GATE.R.toFixed(1)};
            vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.);
            vFar = length(p.xyz);
            vL = aLight;
            vA = aAlong;
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: /* glsl */ `
          ${GL_NOISE}
          uniform float uTime;
          varying vec2 vP;
          varying float vFar, vA;
          flat varying vec4 vL;
          void main(){
            float r = length(vP), out_ = max(r - 1., 0.), t = uTime;
            vec2 d = vP / r;
            if (vA >= 0.) {
              // shafts of it, always on their way out
              float a = atan(d.y, d.x), b = a * 7. + sin(t * .3) * .6;
              float ray = smoothstep(.35, .85, vn(vec2(b, t * .25))) * .7 + smoothstep(.5, .9, vn(vec2(b * 3.1 + 9., t * .5))) * .5;
              float run = .6 + .8 * smoothstep(.45, .8, vn(vec2(a * 5., vA * 5. - t * 2.2)));
              float k = ray * run * (1. - vA) * (1. - vA) * smoothstep(0., .04, vA);
              gl_FragColor = vec4(vL.rgb * k * vL.a * .55 * smoothstep(8., 60., vFar), 1.);
              return;
            }
            // tongues of it lick out past the stone, and turn slowly
            float a = t * .12 - r * .5, c = cos(a), s = sin(a);
            vec2 q = mat2(c, -s, s, c) * d;
            float lick = vn(q * 3.4 + vec2(0., -t * .35)) * .6 + vn(q * 9. - t * .5) * .4;
            float body = exp(-out_ * mix(5.2, 2.1, smoothstep(.3, .75, lick)));
            // and every so often a ring of light leaves it
            float w = 0.;
            for (int i = 0; i < 2; i++) {
              float p = fract(t * .17 + float(i) * .5);
              w += exp(-pow((r - .95 - p * 1.3) * 16., 2.)) * (1. - p) * (1. - p) * smoothstep(0., .08, p);
            }
            float k = (body * (.55 + 1.35 * lick) + w * 1.1) * smoothstep(${REACH.toFixed(1)}, 1.5, r) * smoothstep(.86, 1., r);
            // from close by the ring itself is enough
            gl_FragColor = vec4(vL.rgb * k * vL.a * mix(.28, 1.6, smoothstep(35., 210., vFar)), 1.);
          }`,
      }),
      many,
      { order: 3, data: { aLight: 4 } },
    );
  }
  /** `bare`: a ring that is never sealed, so it needs nothing to hold it. */
  hang(spot: THREE.Object3D, light: Seal['light'], bare = false): Seal {
    const all = new THREE.Object3D();
    if (!bare) spot.add(all);
    const s: Seal = {
      spot,
      bonds: bare ? null : { all, irons: this.irons.add(all), crystals: this.crystals.add(all), taint: this.taints.add(spot) },
      glow: this.glows.add(spot),
      light,
      k: 0,
      open: bare,
      wait: 0,
      gone: FLY,
      fed: 0,
      soak: 1,
      held: 1,
    };
    this.list.push(s);
    return s;
  }
  /** Open or sealed, and nothing to be seen of how it came to be. */
  set(s: Seal, open: boolean) {
    s.open = open;
    s.wait = s.fed = 0;
    s.gone = FLY;
    s.k = open ? 1 : 0;
    s.soak = s.held = 1;
    this.show(s);
  }
  /** It has just been won: in a moment, once you have had time to look round, all that holds it bursts off it. */
  release(s: Seal, after: number) {
    this.set(s, false);
    s.wait = after + STRAIN;
  }
  /** Some of the void goes back in: the irons are wrenched, and what has soaked into the stone wells up. */
  feed(s: Seal, hard: number) {
    s.fed = Math.max(s.fed, hard);
  }
  private show(s: Seal) {
    const b = s.bonds;
    if (b) {
      b.irons.visible = s.open ? s.gone < FLY : s.held > 0;
      // they close on it the way they burst off it, the other way round
      b.irons.data.aGone[0] = s.open ? s.gone : (1 - s.held) * FLY * 0.45;
      b.crystals.visible = !s.open && s.held > 0;
      b.crystals.scale.setScalar(Math.max(0.01, s.held * (1 + 0.7 * s.held * (1 - s.held))));
      const k = 0.8 + 0.2 * Math.sin(TIME.value * 1.7 + s.spot.position.x) + s.fed * 1.6 + this.strain(s) * 2;
      b.crystals.tint.setRGB(0.42 * k, 0.24 * k, 1.35 * k);
      const left = s.open ? clamp(1 - s.gone / 1.1, 0, 1) : s.soak;
      b.taint.visible = left > 0;
      b.taint.data.aTaint[0] = left;
      b.taint.data.aTaint[1] = Math.min(s.fed + this.strain(s) * 0.6, 1);
    }
    s.glow.visible = s.k > 0.01;
    s.glow.data.aLight.set([...s.light, s.k]);
  }
  /** It has just burst, and its irons are still flying. */
  bursting(s: Seal) {
    return s.open && s.gone < FLY;
  }
  /** How hard the irons shake: 0 while nothing is happening, 1 as they burst. */
  strain(s: Seal) {
    return s.wait > 0 ? smooth(STRAIN, 0, s.wait) : 0;
  }
  update(dt: number) {
    for (const s of this.list) {
      s.fed = damp(s.fed, 0, 2.6, dt);
      s.gone = Math.min(FLY, s.gone + dt);
      if (s.wait > 0) {
        const was = s.wait;
        s.wait = Math.max(0, s.wait - dt);
        if (was > STRAIN && s.wait <= STRAIN) this.audio.splinter(s.spot.position.x, s.spot.position.z);
        if (!s.wait) this.burst(s);
      }
      if (s.bonds) {
        const k = this.strain(s) + s.fed * 0.7,
          { all } = s.bonds;
        all.position.set(rand(-1, 1) * k * 0.35, rand(-1, 1) * k * 0.35, 0);
        all.scale.setScalar(1 + 0.05 * k);
      }
      s.k = damp(s.k, s.open ? 1 : 0, 1.8, dt);
      this.show(s);
    }
  }
  private burst(s: Seal) {
    const { fx } = this,
      { x, y, z } = s.spot.position,
      size = s.spot.scale.x,
      [r, g, b] = s.light;
    s.open = true;
    s.gone = 0.001;
    for (let i = 0; i < 90; i++) {
      // the crystals go to splinters where they stood, round the edge
      const a = rand(TAU),
        from = GATE.R * rand(0.72, 1.2) * size,
        nx = Math.sin(s.spot.rotation.y),
        nz = Math.cos(s.spot.rotation.y),
        side = Math.cos(a) * from,
        out = rand(-0.4, 1) * rand(18, 52);
      const px = x + nz * side,
        py = y + Math.sin(a) * from,
        pz = z - nx * side,
        away = rand(4, 22);
      fx.shard(px, py, pz, nx * out + nz * Math.cos(a) * away, Math.sin(a) * away + 9, nz * out - nx * Math.cos(a) * away, rand(1.3, 2.6), rand(0.5, 1.6) * size, 0.32, 0.18, 1);
      if (i % 2) fx.spark(px, py, pz, nx * out * 1.4, rand(-6, 16), nz * out * 1.4, rand(0.7, 1.6), rand(0.3, 0.7), r * 1.6, g * 1.6, b * 1.6, 3, 1);
    }
    fx.flash(x, y, z, 46 * size, 0.5, r, g, b);
    this.audio.crack(x, z);
    this.audio.toll();
  }
}
