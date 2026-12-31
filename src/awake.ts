/* SKYHENGE GUARDIANS / awake.ts
   The great world once its storm has gone: a small round land with a gold light inside it, that shows through every hole in the ground. It is a night garden: what
   grows there is stone and glass, shut until somebody comes by, and lights up as they pass. Its shape is in globe.ts; this is what lies over that, and what
   stands on it. */
import * as THREE from 'three';
import { AIR } from './air';
import { TAU, clamp, seeded, smooth } from './config';
import { GL_LIGHT, Garden, wooded } from './garden';
import { Blight, GL_BLIGHT, blightLight } from './blight';
import { GLOBE, Globe } from './globe';
import { WAKER, raise, stand } from './henges';
import { GL_FOLD } from './orbs';
import { folds } from './stream';
import { STARS } from './carvings';
import { carved } from './runes';
import { TIME, surfaceTexture } from './textures';
import { TOUCH_DEVICE } from './touch';
import { GeoBatch } from './world';
import type { Lump } from './deep';
import type { Place } from './henges';
import type { Making } from './making';
import type { Orb } from './orbit';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Awake {
  readonly root = new THREE.Group();
  /** What is in its caves and in the hollow. */
  private readonly inner = new THREE.Group();
  /** What it is to a ship that flies by. */
  readonly orb: Orb;
  /** What stands on it that a ship could run into, once it is built. */
  readonly lumps: Lump[] = [];
  /** Where lights hang that lead down into it. */
  readonly leads: THREE.Vector3[] = [];
  readonly globe: Globe;
  readonly garden: Garden;
  /** What is left of the void there. */
  readonly blight: Blight;
  private readonly light = { uSun: AIR.uSun, uWaker: WAKER.uWaker, uHome: { value: V() }, uTime: TIME, uWake: { value: 1 }, uSong: { value: new THREE.Vector4(0, 0, 0, -1) }, uFolds: { value: folds() }, uHeaps: { value: null as THREE.Texture | null }, uRock: { value: null as THREE.Texture | null }, ...blightLight() };

  constructor(
    at: THREE.Vector3,
    e1: THREE.Vector3,
    e2: THREE.Vector3,
    pole: THREE.Vector3,
    heaps: THREE.Texture,
  ) {
    this.globe = new Globe(e1, e2, pole, AIR.uSun.value);
    this.garden = new Garden(this.globe, this.light);
    this.blight = new Blight(this.globe, this.light);
    this.root.add(this.garden.root, this.blight.root);
    this.root.position.copy(at);
    this.light.uHome.value.copy(at);
    this.light.uHeaps.value = heaps;
    const { globe } = this,
      own = (p: { readonly x: number; readonly y: number; readonly z: number }) => _o.set(p.x - at.x, p.y - at.y, p.z - at.z);
    this.orb = { at, R: GLOBE.R + 30, reach: 720, ground: { hold: p => 1 - globe.within(own(p)), clear: p => globe.depth(own(p)), off: (p, to) => globe.out(own(p), to) } };
    // down each of the holes, about the middle, and through under the hills
    for (const w of globe.ways) for (let i = w.deep ? 2 : 3; i < w.at.length - (w.deep ? 2 : 3); i += w.deep ? 4 : 5) this.leads.push(w.at[i].clone().add(at));
  }
  /** Builds it all, with places to stop on the way. (Works only knows that something is done by what it comes to.) */
  *raise(): Making<this> {
    this.root.add(this.inner);
    this.light.uRock.value = surfaceTexture('cliff');
    yield;
    const skin = yield* this.globe.raise();
    this.land(skin);
    yield;
    yield* this.blight.raise();
    yield;
    yield* this.garden.raise();
    yield;
    yield* this.blooms();
    yield;
    yield* this.glass(skin);
    yield;
    this.heart();
    yield;
    this.sky();
    yield;
    this.built();
    return this;
  }
  private land(g: THREE.BufferGeometry) {
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.light,
        vertexShader: 'attribute vec4 own; varying vec3 vP, vN, vW; varying vec4 vO; void main(){ vP = position; vN = normal; vO = own; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vP, vN, vW; varying vec4 vO; uniform sampler2D uFolds, uRock; uniform samplerCube uHeaps; ${GL_LIGHT} ${GL_BLIGHT} ${GL_FOLD} ${wooded.gl}
          vec4 tri(vec3 p, vec3 b){ return texture2D(uFolds, p.yz) * b.x + texture2D(uFolds, p.zx + .37) * b.y + texture2D(uFolds, p.xy + .71) * b.z; }
          // cut rock as it is everywhere, for what is seen from close by
          vec4 rock(vec3 p, vec3 b){ vec4 c = texture2D(uRock, p.yz) * b.x + texture2D(uRock, p.zx + .37) * b.y + texture2D(uRock, p.xy + .71) * b.z; return vec4(c.g, c.r, c.r, c.g); }
          void main(){
            vec3 n = normalize(vN), up = normalize(vP), b = pow(abs(n), vec3(4.)); b /= b.x + b.y + b.z;
            float far = length(vW - cameraPosition), r = length(vP), under = vO.x, high = vO.y, near = smoothstep(420., 60., far);
            vec4 big = tri(vP * .0011, b), mid = tri(vP * .011, b), fine = rock(vP * .034, b);
            float grain = dot(mid.gba, vec3(.4, .35, .25)), tooth = dot(fine.gba, vec3(.4, .35, .25));
            // the light finds the small shapes too
            vec3 nb = normalize(n + (mid.gba - .5) * .55 + (fine.agb - .5) * .75 * near); // straight from the pattern: worked out from the pixels next door it comes out in blocks
            float flat1 = dot(n, up), open = smoothstep(16., 3., under), wet = (1. - smoothstep(-1.5, .5, high)) * open * step(.6, flat1);
            // cut rock: pale, in beds that run level round the world, warmer the deeper they lie
            float bed = r * .13 + mid.r * .8 + tooth * .3, part = abs(fract(bed) - .5), line = smoothstep(.5, .36, part), tone = h13(vec3(floor(bed)));
            vec3 stone = mix(vec3(.17, .13, .20), vec3(.40, .31, .30), tone * .6 + grain * .5) * mix(.72, 1., line) * (.75 + .5 * tooth);
            float cave = smoothstep(4., 60., under); stone = mix(stone, mix(vec3(.10, .09, .24), vec3(.27, .20, .36), tone * .5 + grain * .6) * (.6 + .7 * tooth) * mix(.8, 1., line), cave);
            // what grows: teal in the low ground, violet over the hills, and rust and gold where the steps are
            float kind = big.g * .7 + mid.r * .3;
            vec3 low = mix(vec3(.014, .10, .075), vec3(.09, .31, .15), grain * 1.2), hill = mix(vec3(.06, .04, .19), vec3(.21, .10, .33), grain * 1.2), top = mix(vec3(.30, .16, .13), vec3(.52, .34, .20), grain * 1.1);
            vec3 moss = mix(low, hill, smoothstep(.0, 1., (kind - .5) * 2.4 + high * .012 - .32)); moss = mix(moss, top, smoothstep(52., 74., high + grain * 24.) * .85) * (.7 + .6 * tooth);
            // under the trees it is dark and deep green, and that is what a wood is from far off
            float wood = smoothstep(.0, .7, wooded(up) + (grain - .5) * 1.4) * smoothstep(4., 14., high) * smoothstep(80., 62., high);
            moss = mix(moss, mix(vec3(.008, .055, .045), vec3(.05, .20, .10), tooth * tooth * 1.9), wood * .85);
            float grown = smoothstep(.70, .86, flat1 + (grain - .5) * .3) * smoothstep(2., 7., high + grain * 4.) * open;
            // round what is left of the void nothing grows
            vec3 bl = blighted(vP); grown *= 1. - bl.x;
            vec3 c = mix(stone, moss, grown);
            c = mix(c, vec3(.50, .40, .32) * (.7 + .5 * tooth), smoothstep(8., 2., high + grain * 5.) * open * smoothstep(.7, .85, flat1) * .8); // shores
            c = mix(c, vec3(.62, .66, .82) * (.8 + .4 * tooth), smoothstep(82., 98., high + grain * 26. - 13.) * open * smoothstep(.45, .75, flat1)); // and snow on the highest
            c = mix(c, mix(vec3(.022, .016, .034), vec3(.085, .062, .105), tooth * grain * 2.2), bl.x * .94);
            // clouds and hills throw shadows
            float lit = vO.w, s0 = dot(vP, uSun); if (s0 > 0. && under < 20.) { vec3 sky = normalize(vP + uSun * (sqrt(s0 * s0 - r * r + ${((GLOBE.R + 150) ** 2).toFixed(1)}) - s0)); float a0 = uTime * .004; sky.xz = mat2(cos(a0), sin(a0), -sin(a0), cos(a0)) * sky.xz; vec4 h0 = textureCube(uHeaps, sky); lit *= 1. - .75 * smoothstep(.60, .82, h0.r * .62 + h0.b * .55); }
            vec3 o = c * lampS(vP, nb, under, lit, mix(.35, 1.1, vO.z));
            // lights in what grows, that come up by night and round whoever passes
            float s = dot(up, uSun), dark = smoothstep(.25, -.15, s), by = length(vW - uWaker), wave = max(smoothstep(170., 20., by), sung(vW));
            float px = fwidth(r) + far * .0012; vec3 q = vP * .16, i = floor(q), h = h33(i); float dot1 = length(fract(q) - .5 - (h - .5) * .6), seed = step(.80 - .25 * wave, h13(i + 7.));
            float spot = seed * smoothstep(.20, .04, dot1) * smoothstep(700., 260., far);
            o += grown * mix(vec3(.25, 1.5, 1.2), vec3(1.9, .55, 1.5), smoothstep(.0, 1., (kind - .5) * 2.4 + high * .012 - .32)) * (spot * (.25 + 1.4 * dark + 1.6 * wave) + (.045 * dark + .10 * wave) * grain * 2.);
            if (bl.x + bl.y > .001) { // cracks in what is dead, with the void's light running in to where it comes from, and the wave that brings all of it back
              float crack = smoothstep(.026, .004, abs(mid.g - .5)) * smoothstep(.25, .5, mid.a) + smoothstep(.030, .006, abs(fine.b - .5)) * .30 * near, run = pow(.5 + .5 * sin(bl.z * .09 + uTime * 2.2 + grain * 5.), 3.);
              o = o * (1. - .5 * bl.x) + bl.x * vec3(2.0, .22, 1.05) * (crack * (.10 + run * .9) * smoothstep(190., 20., bl.z) * smoothstep(2200., 500., far) + .55 * smoothstep(95., 5., bl.z) * smoothstep(300., 1000., far)) + bl.y * bl.y * mix(vec3(.12, .95, .60), vec3(1.2, .80, .25), grain) * (.2 + .7 * tooth); }
            // the walls of the caves hold stars, as the sky does, and a thread of light runs along the beds of the rock
            if (cave > .01) {
              vec3 a = vP * .20, ai = floor(a), ah = h33(ai); float size = .5 + ah.z * ah.z, lit = step(.80 - .2 * wave, h13(ai + 11.)) * (smoothstep(.17 * size, .02, length(fract(a) - .5 - (ah - .5) * .6)) + .10 * smoothstep(.5, .0, length(fract(a) - .5 - (ah - .5) * .6))) * smoothstep(700., 200., far);
              vec3 e = vP * .52, ei = floor(e), eh = h33(ei + 5.); lit += .55 * step(.80, h13(ei + 3.)) * smoothstep(.20, .03, length(fract(e) - .5 - (eh - .5) * .6)) * smoothstep(240., 60., far);
              o += (1. - bl.x) * cave * lit * mix(vec3(.5, 1.1, 2.4), vec3(2.6, 1.7, .8), step(.62, ah.x)) * (.65 + .35 * sin(uTime * 1.7 + ah.y * 50.)) * (.8 + 1.5 * wave);
              o += (1. - bl.x) * cave * vec3(.30, .55, 1.35) * smoothstep(.475, .5, part) * smoothstep(.45, .7, big.g * .6 + mid.b * .4) * (.35 + 1.3 * wave) * (.7 + .3 * sin(uTime * 1.1 - r * .06));
            }
            if (wet > .01) {
              vec3 d = normalize(vW - cameraPosition), wn = normalize(up + (tri(vP * .02 + uTime * .004, b).gba - tri(vP * .02 - uTime * .005 + .5, b).gba).xyz * .16 * near + (mid.gba - .5) * .02);
              float ring = sin(by * .45 - uTime * 7.) * exp(-by * .035) * smoothstep(75., 20., by); wn = normalize(wn + (vW - uWaker) / max(by, 1.) * ring * .5);
              float f = pow(1. - max(dot(-d, wn), 0.), 4.), depth = smoothstep(0., -13., high); vec3 e = reflect(d, wn);
              // it holds the sky: dark, with stars lying in it
              vec3 w = mix(vec3(.08, .62, .60), vec3(.008, .085, .30), depth) * (.35 + .9 * smoothstep(-.2, .3, s)) + vec3(.03, .30, .42) * (1. - depth) * (1. + ring);
              vec3 a = e * 38., ai = floor(a), ah = h33(ai); float star = step(.90, h13(ai + 3.)) * smoothstep(.16, .02, length(fract(a) - .5 - (ah - .5) * .6));
              w += mix(vec3(.6, .9, 1.8), vec3(2.2, 1.5, .8), ah.x) * star * (.5 + .5 * sin(uTime * 2. + ah.y * 40.)) * (.4 + dark);
              w = mix(w, vec3(.30, .28, .75) * (.3 + .7 * smoothstep(-.2, .3, s)), f * .7) + vec3(4., 2.4, 1.1) * pow(max(dot(e, uSun), 0.), 90.) * smoothstep(-.1, .15, s);
              w += vec3(.35, 1.1, 1.) * smoothstep(.55, .8, fine.g + smoothstep(-3.5, 0., high) * .5) * smoothstep(-4., -.5, high) * .5; // where it meets the shore
              w *= mix(vec3(1.), vec3(.22, .10, .20), bl.x * smoothstep(-6., 1., high) + bl.x * .6);
              o = mix(o, w, wet);
            }
            // mist lies in the low ground
            float s1 = dot(up, uSun), mist = (1. - exp(-far / 800.)) * exp(-max(high, 0.) / 16.) * open * mix(.40, .14, wet); o = mix(o, mix(vec3(.05, .09, .22), mix(vec3(1.1, .55, .42), vec3(.50, .66, .95), smoothstep(-.05, .4, s1)), smoothstep(-.25, .2, s1)), mist);
            gl_FragColor = vec4(aired(o, vW, under), 1.);
          }`,
      }),
    );
    m.frustumCulled = false;
    this.root.add(m);
  }
  /** Places on the open ground: how high it is there over the water, and whether something may stand there. */
  private *spots(seed: number) {
    const r = seeded(seed),
      { globe } = this,
      p = V();
    for (let i = 0; i < 40000; i++) {
      const z = r() * 2 - 1,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z);
      p.set(Math.cos(a) * k, Math.sin(a) * k, z);
      const h = globe.height(p);
      if (h < GLOBE.sea + 5 || globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r * 1.5) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 14) continue;
      yield { n: p.clone(), h, r };
    }
  }
  /** Flowers of glass on stalks of stone, as high as a house, in groves. */
  private *blooms(): Making<void> {
    const n = TOUCH_DEVICE ? 700 : 1300,
      g = flower(),
      im = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: this.light,
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            attribute vec4 leaf; attribute vec3 hue; varying vec3 vP, vN, vW, vHue; varying vec2 vL; varying float vOpen; uniform vec3 uWaker, uSun, uHome; uniform vec4 uSong; uniform float uTime; ${GL_BLIGHT}
            void main(){
              vec3 foot = instanceMatrix[3].xyz; float big = length(instanceMatrix[1].xyz), s = dot(normalize(foot), uSun), by = length(foot + uHome - uWaker);
              // shut by day, half open by night, and wide for whoever passes
              float open = clamp(mix(.16, .55, smoothstep(.2, -.2, s)) + max(smoothstep(210., 70., by), uSong.w < 0. ? 0. : smoothstep(330., 0., abs(length(foot + uHome - uSong.xyz) - uSong.w))), 0., 1.) + .04 * sin(uTime * 1.3 + foot.x);
              vec3 bl = blighted(foot); open = open * (1. - bl.x) + bl.y; vec3 p = position * (1. - .97 * bl.x) * mix(1., .6, smoothstep(700., 1800., length(foot + uHome - cameraPosition))); float a = leaf.x, out1 = leaf.y; // a petal turns down about its foot
              if (leaf.z > .5) { float t = mix(1.42, .42, open) - out1 * .5 * open, l = out1 * .62; p = p.y * vec3(cos(a) * (.05 + l * cos(t)), 1. + l * sin(t), sin(a) * (.05 + l * cos(t))) + vec3(-sin(a), 0., cos(a)) * leaf.w * mix(.5, 1., open); }
              p.xz += vec2(sin(uTime * .8 + foot.z), cos(uTime * .7 + foot.x)) * .035 * p.y * p.y;
              vec4 q = instanceMatrix * vec4(p, 1.); vP = q.xyz; vN = mat3(instanceMatrix) * (leaf.z > .5 ? vec3(-cos(a) * .7, .7, -sin(a) * .7) : normal) / big; vHue = hue; vL = vec2(leaf.z, out1); vOpen = open;
              vec4 w = modelMatrix * q; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: /* glsl */ `
            varying vec3 vP, vN, vW, vHue; varying vec2 vL; varying float vOpen; ${GL_LIGHT}
            void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing && vL.x > .5) n = -n; vec3 l = lamp(vP, n, 0.);
              vec3 stem = vec3(.40, .33, .36) * l, petal = vHue * (l * .35 + .25) + vHue * (.25 + 1.9 * vOpen) * mix(1.25, .35, vL.y) + vec3(1.6, 1.1, .5) * pow(1. - vL.y, 6.) * vOpen;
              gl_FragColor = vec4(aired(mix(stem, petal, vL.x), vW, 0.), 1.); }`,
        }),
        n,
      ),
      hue = new Float32Array(n * 3),
      m = new THREE.Matrix4(),
      grove = V();
    let i = 0;
    for (const { n: up, h, r } of this.spots(601)) {
      // thick here, none there
      const thick = Math.sin(up.x * 7 + 1) + Math.sin(up.y * 8 + up.z * 5) + Math.sin(up.z * 9 - up.x * 4);
      if (thick < 0.7 && r() > 0.06) continue;
      const size = 9 + 21 * r() ** 2,
        a = r() * TAU,
        k = smooth(-0.6, 0.6, Math.sin(up.x * 3 + 2) + Math.sin(up.y * 4) + (r() - 0.5));
      m.copy(stand(grove.copy(up).multiplyScalar(GLOBE.R + h - 2), up, V(Math.cos(a), Math.sin(a), 0.3)));
      im.setMatrixAt(i, m.scale(_s.setScalar(size)));
      const [x, y] = k > 0.5 ? [[0.15, 0.95, 0.85], [0.35, 0.5, 1.5]] : [[1.35, 0.3, 0.95], [1.5, 0.75, 0.25]],
        t = r() ** 2;
      for (let j = 0; j < 3; j++) hue[i * 3 + j] = x[j] + (y[j] - x[j]) * t;
      if (++i === n) break;
      if (i % 50 === 0) yield;
    }
    im.count = i;
    g.setAttribute('hue', new THREE.InstancedBufferAttribute(hue, 3));
    im.frustumCulled = false;
    this.root.add(im);
  }
  /** Glass that stands in the walls of the caves, and rings with light as a ship goes by. */
  private *glass(skin: THREE.BufferGeometry): Making<void> {
    const pos = skin.attributes.position,
      nor = skin.attributes.normal,
      own = skin.attributes.own,
      r = seeded(733),
      n = TOUCH_DEVICE ? 900 : 1500,
      g = new THREE.CylinderGeometry(0.0, 0.34, 1, 6, 1).translate(0, 0.42, 0).toNonIndexed(),
      im = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: this.light,
          vertexShader: 'varying vec3 vP, vN, vW; varying float vH, vI; void main(){ vH = uv.y; vI = fract(float(gl_InstanceID) * .618); vec4 q = instanceMatrix * vec4(position, 1.); vP = q.xyz; vN = mat3(instanceMatrix) * normal; vec4 w = modelMatrix * q; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `varying vec3 vP, vN, vW; varying float vH, vI; ${GL_LIGHT}
            void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))), d = normalize(vW - cameraPosition); float r = length(vP), k = smoothstep(${GLOBE.R.toFixed(1)}, ${GLOBE.hollow.toFixed(1)}, r), by = smoothstep(130., 15., length(vW - uWaker));
              vec3 c = mix(mix(vec3(.12, .75, 1.), vec3(.85, .3, 1.1), step(.5, vI)), vec3(1.5, .78, .25), smoothstep(.45, .95, k + (vI - .5) * .3));
              float f = pow(1. - abs(dot(n, d)), 2.); gl_FragColor = vec4(c * (.05 + .28 * vH * vH + .9 * f + by * (.25 + 1.5 * vH * vH)) * (.6 + .8 * abs(dot(n, normalize(vec3(.4, .8, .3))))) + lamp(vP, n, 40.) * c * .45 + vec3(1.5) * pow(max(dot(reflect(d, n), -normalize(vP)), 0.), 20.) * k, 1.); }`,
        }),
        n,
      ),
      p = V(),
      q = V();
    let i = 0;
    for (let tries = 0; tries < 60000 && i < n; tries++) {
      if (tries % 1500 === 1499) yield;
      const j = (r() * pos.count) | 0;
      if (own.getX(j) < 14) continue;
      const rich = Math.sin(pos.getX(j) * 0.021) + Math.sin(pos.getY(j) * 0.024 + 1) + Math.sin(pos.getZ(j) * 0.019 + 2);
      if (rich < 0.6) continue;
      const many = 3 + ((r() * 4) | 0),
        core = pos.getX(j) ** 2 + pos.getY(j) ** 2 + pos.getZ(j) ** 2 < 270 ** 2,
        big = (core ? 14 : 7) + (core ? 34 : 17) * r() ** 2;
      for (let k = 0; k < many && i < n; k++) {
        q.fromBufferAttribute(nor, j).add(_s.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(k ? 1.3 : 0.4)).normalize();
        p.fromBufferAttribute(pos, j).add(_s.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(big * 0.7)).addScaledVector(q, -3);
        const size = big * (k ? 0.35 + 0.5 * r() : 1);
        im.setMatrixAt(i++, _m.compose(p, _q.setFromUnitVectors(UP, q), _s.set(size * 0.55, size, size * 0.55)));
      }
    }
    im.count = i;
    im.frustumCulled = false;
    this.inner.add(im);
  }
  private heart() {
    const star = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.light,
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * 150.; gl_Position = projectionMatrix * m; }',
        fragmentShader: `varying vec2 v; uniform float uTime, uWake; void main(){ float r = length(v); if (r > 1.) discard; float a = atan(v.y, v.x), ray = .5 + .5 * sin(a * 9. + uTime * .3) * sin(a * 5. - uTime * .21);
          gl_FragColor = vec4((vec3(3.4, 2.5, 1.4) * smoothstep(.17, .14, r) + vec3(2.2, 1.1, .32) * (exp(-r * 7.) * 1.1 + .25 * ray * exp(-r * 3.5))) * smoothstep(1., .6, r) * uWake, 1.); }`,
      }),
    );
    star.renderOrder = 3;
    this.inner.add(star);
    // rings of gold turn about it, each with a line cut in it
    const gold = new THREE.ShaderMaterial({
      uniforms: this.light,
      vertexShader: 'varying vec3 vP, vN, vW; uniform vec3 uHome; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vP = vW - uHome; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vP, vN, vW; uniform vec3 uWaker; uniform float uWake; void main(){ vec3 n = normalize(vN), d = normalize(vW - cameraPosition), to = normalize(-vP); float l = max(dot(n, to), 0.), sh = pow(max(dot(reflect(d, n), to), 0.), 12.), rim = pow(1. - abs(dot(n, d)), 3.);
        gl_FragColor = vec4(vec3(.80, .50, .20) * (.16 + 1.7 * l * uWake) + vec3(2.6, 1.6, .7) * sh * uWake + vec3(.30, .28, .70) * rim, 1.); }`,
    });
    const rune = new THREE.ShaderMaterial({ uniforms: this.light, vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec3 vW; uniform vec3 uWaker; void main(){ gl_FragColor = vec4(mix(vec3(.5, 1.5, 1.7), vec3(3., 1.8, .6), smoothstep(150., 50., length(vW - uWaker))), 1.); }' });
    STARS.heart.forEach((line, i) => {
      const R = 74 + 36 * i,
        w = 5 + i,
        group = new THREE.Group(),
        cut = new GeoBatch(seeded(880 + i)),
        section = [[-w, -1.6], [w, -1.6], [w + 1.2, 0], [w, 1.6], [-w, 1.6], [-w - 1.2, 0], [-w, -1.6]].map(([y, x]) => new THREE.Vector2(R + x, y));
      cut.lit = false;
      // read from the middle and from outside, all the way round
      const step = TAU / (line.length + 1);
      for (const back of [false, true])
        [...`${line} `].forEach((c, k) => {
          if (c === ' ') return;
          const a = (back ? 1 : -1) * k * step;
          carved(cut, c, new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0, (back ? 1 : -1) * (R + (back ? 1.7 : -1.7)))).multiply(new THREE.Matrix4().makeScale(w * 0.42, w * 0.42, 1)), 0xffffff, 0.5);
        });
      const band = new THREE.LatheGeometry(section.reverse(), 96).toNonIndexed();
      band.computeVertexNormals();
      group.add(new THREE.Mesh(band, gold), new THREE.Mesh(cut.build(), rune));
      this.inner.add(group);
      this.rings.push({ group, R, axis: V(i - 1, 0.4, 0.7 - i * 0.5).normalize(), rate: [0.16, -0.11, 0.07][i] });
    });
  }
  /** Thin air at its edge, and a few banks of cloud. */
  private sky() {
    const u = this.light,
      air = new THREE.Mesh(
        new THREE.SphereGeometry(GLOBE.R * 1.32, 64, 40),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: u,
          vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `varying vec3 vW; ${GL_LIGHT}
            void main(){ vec3 ro = cameraPosition - uHome, d = normalize(vW - cameraPosition); float b = max(-dot(ro, d), 0.); vec3 p = ro + d * b; float r = length(p), s = dot(p / r, uSun), in1 = smoothstep(${(GLOBE.R + 260).toFixed(1)}, ${GLOBE.R.toFixed(1)}, length(ro));
              float k = exp(-max(r - ${GLOBE.R.toFixed(1)}, 0.) / 42.) * smoothstep(${(GLOBE.R * 1.3).toFixed(1)}, ${(GLOBE.R * 1.12).toFixed(1)}, r) * mix(1., .55 * exp(-max(dot(d, normalize(ro)), 0.) * 3.5), in1) * smoothstep(${(GLOBE.R - 60).toFixed(1)}, ${GLOBE.R.toFixed(1)}, length(ro));
              float day = smoothstep(-.3, .25, s); vec3 c = mix(vec3(.05, .16, .34), mix(vec3(1.5, .6, .4), vec3(.34, .52, 1.25), smoothstep(-.05, .45, s)), day) + vec3(1.2, .6, .25) * pow(max(dot(d, uSun), 0.), 8.) * day;
              gl_FragColor = vec4(c * k * .85, 1.); }`,
        }),
      ),
      cloud = new THREE.Mesh(
        new THREE.SphereGeometry(GLOBE.R + 150, 96, 64),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: u,
          vertexShader: 'varying vec3 vP, vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `varying vec3 vP, vW; uniform samplerCube uHeaps; ${GL_LIGHT}
            void main(){ vec3 up = normalize(vP), q = up; float a = uTime * .004, c1 = cos(a), s1 = sin(a); q.xz = mat2(c1, s1, -s1, c1) * q.xz; vec4 h = textureCube(uHeaps, q);
              float s = dot(up, uSun), far = length(vW - cameraPosition), k = smoothstep(.64, .92, h.r * .62 + h.b * .55) * smoothstep(40., 220., far) * .85, day = smoothstep(-.25, .2, s), l = clamp(.55 + (h.r - h.g) * 9., 0., 1.);
              k *= smoothstep(.0, .25, abs(dot(normalize(vW - cameraPosition), up)));
              vec3 c = mix(vec3(.08, .10, .26), mix(mix(vec3(.45, .34, .62), vec3(.55, .55, .95), smoothstep(0., .5, s)), mix(vec3(1.7, .75, .45), vec3(1.25, 1.05, 1.), smoothstep(0., .4, s)), l), day);
              gl_FragColor = vec4(c, k); }`,
        }),
      );
    air.renderOrder = -1;
    cloud.renderOrder = 1.4;
    this.root.add(air, cloud);
  }
  /** What was built there, before the storm. */
  private built() {
    const { globe } = this,
      gates: Place[] = [],
      obelisks: Place[] = [],
      temples: Place[] = [],
      down = (n: THREE.Vector3, off: number) => n.clone().multiplyScalar(GLOBE.R + Math.max(globe.height(n), GLOBE.sea) + off);
    // a circle round each of the ways down
    for (const m of globe.mouths) {
      const x = V().crossVectors(m.n, Math.abs(m.n.y) < 0.8 ? UP : V(1, 0, 0)).normalize(),
        y = V().crossVectors(m.n, x),
        n = m.r > 60 ? 7 : 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.3,
          d = V().addScaledVector(x, Math.cos(a)).addScaledVector(y, Math.sin(a)),
          at = m.n.clone().addScaledVector(d, (m.r * 1.75) / GLOBE.R).normalize();
        gates.push([stand(down(at, 0), at, d), 0.62]);
      }
    }
    let i = 0;
    const taken: THREE.Vector3[] = [...globe.mouths.map(m => m.n), ...this.blight.sores.filter(s => !s.inside).map(s => s.up)];
    for (const { n, h, r } of this.spots(977)) {
      if (h < 14 || taken.some(t => t.distanceTo(n) < 0.34)) continue;
      taken.push(n);
      const a = r() * TAU;
      (i % 3 ? temples : obelisks).push([stand(down(n, -2), n, V(Math.cos(a), Math.sin(a), 0.4)), 0.8 + 0.6 * r()]);
      if (++i === 22) break;
    }
    for (const l of raise(this.root, { gates, temples, obelisks })) this.lumps.push({ at: l.at.add(this.root.position), r: l.r });
  }
  /** The rings about the light in its middle. */
  readonly rings: { readonly group: THREE.Group; readonly R: number; readonly axis: THREE.Vector3; readonly rate: number }[] = [];
  update() {
    // what is down inside isn't drawn until somebody is near enough to look in
    this.inner.visible = this.light.uWaker.value.distanceToSquared(this.root.position) < (GLOBE.R + 450) ** 2;
    this.garden.update(this.light.uWaker.value);
    for (const { group, axis, rate } of this.rings) group.quaternion.setFromAxisAngle(axis, 1 + TIME.value * rate);
  }
  /** Whether a ship at a point meets one of the rings: `off` is then the way it has to go, and how far. */
  ring(p: THREE.Vector3, off: THREE.Vector3) {
    if (p.distanceToSquared(this.root.position) > 190 ** 2) return false;
    for (const [i, { group, R }] of this.rings.entries()) {
      _s.subVectors(p, this.root.position).applyQuaternion(_q.copy(group.quaternion).invert());
      const w = 5 + i,
        k = R / (Math.hypot(_s.x, _s.z) || 1);
      off.set(_s.x * (1 - k), _s.y - clamp(_s.y, -w, w), _s.z * (1 - k));
      const d = off.length();
      if (d > 5 || !d) continue;
      off.multiplyScalar((5 - d) / d).applyQuaternion(group.quaternion);
      return true;
    }
    return false;
  }
  /** How high open water is under a point, or how far over it is, if there is any there. */
  wet(p: THREE.Vector3) {
    return this.globe.height(_o.subVectors(p, this.root.position)) < GLOBE.sea;
  }
  /** Listens to that song. */
  hear(song: { value: THREE.Vector4 }) {
    this.light.uSong.value = song.value;
  }
  /** Seen or not, and how far it has come awake, 0 to 1. */
  show(k: number) {
    this.root.visible = k > 0;
    this.light.uWake.value = clamp(k, 0, 1);
  }
}
const UP = V(0, 1, 0),
  _o = V(),
  _s = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();

/** One flower, a stalk as high as 1 with six petals. `leaf`: which way a petal points, how far out along it, whether it is one, and how far to the side. */
function flower() {
  const pos: number[] = [],
    nor: number[] = [],
    leaf: number[] = [],
    put = (x: number, y: number, z: number, l: readonly [number, number, number, number]) => {
      pos.push(x, y, z);
      const d = Math.hypot(x, z) || 1;
      nor.push(x / d, 0, z / d);
      leaf.push(...l);
    };
  for (let i = 0; i < 5; i++) {
    const c = (k: number, y: number, r: number) => [Math.cos((k / 5) * TAU) * r, y, Math.sin((k / 5) * TAU) * r] as const,
      [a, b, d, e] = [c(i, 0, 0.075), c(i + 1, 0, 0.075), c(i, 1.02, 0.028), c(i + 1, 1.02, 0.028)];
    for (const p of [a, d, b, b, d, e]) put(...p, [0, 0, 0, 0]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU,
      w = [0.03, 0.17, 0.13, 0];
    for (let j = 0; j < 3; j++) {
      const q = (k: number, s: number) => put(0, 1, 0, [a, k / 3, 1, w[k] * s]);
      q(j, -1);
      q(j + 1, -1);
      q(j, 1);
      if (j === 2) continue;
      q(j, 1);
      q(j + 1, -1);
      q(j + 1, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('leaf', new THREE.Float32BufferAttribute(leaf, 4));
  return g;
}
