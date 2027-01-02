/* SKYHENGE GUARDIANS / splash.ts
   What the sea does when something as large as the octopus of Icehenge goes into it or comes out of it: a crown of water with a torn edge that stands up round the place, falls outward and comes apart
   into drops, a column that shoots up in the middle once the hole has shut, and a swell that runs off over the surface with foam inside it. All of it is one mesh that stays where it was made: the
   shader has the whole of it from how long ago that was. An arm makes a small one of the same. */
import * as THREE from 'three';
import { TAU, rand } from './config';
import { GL_AIRY, SEA } from './icelook';
import type { Air } from './icelook';

const LARGE = 3,
  SMALL = 10,
  DROPS = 150;
/** How fast all of it falls, and for how long there is any of it, of something 30 wide. */
const FALL = 46,
  LASTS = 4.6;

interface One {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  t: number;
  secs: number;
}

export class Splashes {
  readonly root = new THREE.Group();
  private readonly large: One[] = [];
  private readonly small: One[] = [];
  /** How many there have been, and what the last large one was. */
  count = 0;
  readonly last = { at: new THREE.Vector3(), size: 0, out: false };

  constructor(air: Air) {
    // (not even the group is there until it is needed: that is how icehenge.ts knows what to draw once ahead of time, out of sight)
    this.root.visible = false;
    const full = shape(64, 12, 24, 14, 72, 18, DROPS),
      little = shape(28, 6, 10, 6, 32, 7, 26);
    for (let i = 0; i < LARGE + SMALL; i++) {
      const m = new THREE.Mesh(
        i < LARGE ? full : little,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { ...air.u, uBorn: { value: new THREE.Vector4(9, 1, 0, 0) }, uGo: { value: new THREE.Vector3() } },
          vertexShader: VERT,
          fragmentShader: FRAG,
        }),
      );
      m.frustumCulled = m.visible = false;
      m.renderOrder = 4;
      this.root.add(m);
      (i < LARGE ? this.large : this.small).push({ mesh: m, t: 9, secs: 0 });
    }
  }
  /** At `p` on the sea, `size` wide, of something that goes along at `v`, out of the water or into it. */
  at(p: THREE.Vector3, size: number, v: THREE.Vector3, out: boolean) {
    const of = size > 16 ? this.large : this.small,
      one = of.reduce((a, b) => (b.t / (b.secs || 1e-3) > a.t / (a.secs || 1e-3) ? b : a)),
      { uBorn, uGo } = one.mesh.material.uniforms;
    one.t = 0;
    one.secs = LASTS * Math.sqrt(size / 30);
    one.mesh.visible = this.root.visible = true;
    one.mesh.position.set(p.x, SEA, p.z);
    uBorn.value.set(0, size, out ? 1 : 0, rand(0, 9));
    uGo.value.set(v.x, 0, v.z).multiplyScalar(1 / 90).clampLength(0, 1);
    this.count++;
    if (size > 16) {
      this.last.at.copy(one.mesh.position);
      this.last.size = size;
      this.last.out = out;
    }
  }
  clear() {
    this.root.visible = false;
    for (const o of [...this.large, ...this.small]) {
      o.t = 9;
      o.mesh.visible = false;
    }
  }
  update(dt: number) {
    if (!this.root.visible) return;
    for (const of of [this.large, this.small])
      for (const o of of) {
        if (!o.mesh.visible) continue;
        o.t += dt;
        o.mesh.material.uniforms.uBorn.value.x = o.t;
        if (o.t > o.secs) o.mesh.visible = false;
      }
  }
}

/** One mesh of everything. `position` is how far round, how far up or out, and which of the four it is; `aDrop` is what makes one drop unlike another. */
function shape(cw: number, ch: number, jw: number, jh: number, rw: number, rh: number, drops: number) {
  const pos: number[] = [],
    own: number[] = [],
    idx: number[] = [],
    sheet = (w: number, h: number, kind: number) => {
      const o = pos.length / 3;
      for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) (pos.push(i / w, j / h, kind), own.push(0, 0, 0, 0));
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const a = o + j * (w + 1) + i,
            b = a + w + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
    };
  // (the swell first: it lies under the rest)
  sheet(rw, rh, 2);
  sheet(jw, jh, 1);
  sheet(cw, ch, 0);
  for (let n = 0; n < drops; n++) {
    const o = pos.length / 3,
      r = [(n + Math.random()) / drops, Math.random(), Math.random(), Math.random()];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) (pos.push(x, y, 3), own.push(...r));
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDrop', new THREE.Float32BufferAttribute(own, 4));
  g.setIndex(idx);
  return g;
}

const VERT = /* glsl */ `
  attribute vec4 aDrop; uniform vec4 uBorn; uniform vec3 uGo; varying vec3 vO, vIn; varying float vQ;
  // in lengths of 30, so that a small one is over sooner
  void main(){
    float S = uBorn.y / 30., t = uBorn.x / sqrt(S), out1 = uBorn.z, seed = uBorn.w, kind = position.z, a = position.x * ${TAU.toFixed(6)}, j = position.y; vec3 p = vec3(0.); vec2 d = vec2(cos(a), sin(a)); float G = ${FALL.toFixed(1)}; vQ = t;
    // higher on the side it is going to
    float ahead = dot(d, uGo.xz);
    if (kind < .5) {
      float teeth = .72 + .22 * sin(a * 5. + seed) * sin(a * 3. - seed * 2.) + .12 * sin(a * 13. + seed * 3.), up = mix(86., 62., out1) * (.72 + .5 * ahead) * (.6 + .6 * teeth);
      // each height of it was thrown up at its own speed, and falls
      float y = (up * t - .5 * G * t * t) * pow(j, .8), r = mix(20., 15., out1) + 17. * sqrt(t) + j * (5. + 19. * t) + 1.6 * sin(a * 9. + t * 3. + j * 4.);
      p = vec3(d.x * r, max(y, -2.), d.y * r) + uGo * (16. * t * j + 8. * t);
    } else if (kind < 1.5) {
      float late = t - mix(.62, .02, out1), y = max(mix(92., 74., out1) * late - .5 * G * late * late, 0.) * (late > 0. ? 1. : 0.), w = (1. - j) * (1. - j) * .75 + .25 * (1. - j) + .10; w *= mix(11., 17., out1) * (1. + .35 * sin(a * 3. + j * 9. - t * 4. + seed) + .22 * sin(a * 7. - j * 17. + seed)) * smoothstep(.0, .3, late);
      p = vec3(d.x * w, y * j, d.y * w) + uGo * (6. + 14. * t * j) + vec3(sin(j * 5. + seed), 0., cos(j * 4. + seed)) * 2.5 * j;
    } else if (kind < 2.5) {
      float far = 20. + 46. * t, r = j * (far + 26.), run = r - far; p = vec3(d.x * r, 0., d.y * r); float e = exp(-t * .62);
      p.y = .5 + 8.5 * e * exp(-run * run / 120.) * smoothstep(0., .25, t) + 4.6 * e * exp(-(run + 30.) * (run + 30.) / 90.) * smoothstep(.4, .9, t) + 2. * e * sin(r * .22 - t * 5. + 2. * sin(a * 3. + seed)) * smoothstep(4., 20., r) * (1. - j);
    } else {
      float b = aDrop.x * ${TAU.toFixed(6)}, late = aDrop.w * .5; vec2 e = vec2(cos(b), sin(b)); float u = t - late, hi = mix(26., 78., aDrop.y * aDrop.y) * (.8 + .45 * dot(e, uGo.xz)), out2 = mix(8., 30., aDrop.z);
      vec3 v = vec3(e.x * out2, hi, e.y * out2) + uGo * 18.; p = vec3(e.x, 0., e.y) * (17. + 9. * aDrop.z) + v * u - vec3(0., .5 * G * u * u, 0.); v.y -= G * u;
      float big = u > 0. && p.y > -1. ? mix(.35, 1.25, aDrop.z * aDrop.w) : 0.; vec3 c = p * S + modelMatrix[3].xyz, V = normalize(cameraPosition - c), along = normalize(v), side = normalize(cross(along, V) + 1e-4);
      p += (side * position.x + along * position.y * (1.5 + length(v) * .035)) * big;
    }
    vIn = vec3(position.xy, kind); vec4 w = vec4(p * S + modelMatrix[3].xyz, 1.); vO = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = /* glsl */ `
  varying vec3 vO, vIn; varying float vQ; uniform vec4 uBorn; ${GL_AIRY} uniform sampler2D uPage;
  void main(){
    float kind = vIn.z, j = vIn.y, t = vQ, seed = uBorn.w, a = 0.; vec3 V = normalize(cameraPosition - vO), N = normalize(cross(dFdx(vO), dFdy(vO))); if (dot(N, V) < 0.) N = -N;
    vec3 deep = vec3(.03, .30, .36), clear = vec3(.16, .62, .64), foam = vec3(.84, .94, .96); float sun = pow(max(dot(-V, TOSUN), 0.), 3.), lit = .62 + .38 * max(dot(N, TOSUN), 0.); vec3 c;
    if (kind < 1.5) {
      // clear water drawn up in streaks, whole at its foot and torn to threads and drops toward its edge, and more so the longer it stands
      float x = vIn.x * (kind < .5 ? 4. : 2.) + seed, n = smoothstep(.25, .75, texture2D(uPage, vec2(x, j * .30 - t * .16)).r), f = smoothstep(.25, .75, texture2D(uPage, vec2(x * 3. + .3, j * .9 - t * .45)).r), fine = smoothstep(.25, .75, texture2D(uPage, vec2(x * 7. + .7, j * 2.6 - t * .9)).r), k = n * .42 + f * .36 + fine * .22;
      float torn = (kind < .5 ? .62 * smoothstep(.30, 1., j) + .62 * smoothstep(.45, 2.2, t) : .55 * smoothstep(.35, 1., j) + .7 * smoothstep(1.2, 2.9, t)) + .03; a = smoothstep(torn - .05, torn + .07, k);
      // white where it is torn, at its foot, and in threads; between those one looks into it
      float edge = smoothstep(.20, .0, k - torn), white = clamp(edge * .9 + smoothstep(.50, .85, f * .6 + fine * .5) * (.25 + .6 * j) + smoothstep(.16, .0, j) * .7, 0., 1.); vec2 tilt = vec2(f - .5, fine - .5); N = normalize(N + .9 * (normalize(vec3(-V.z, 0., V.x) + 1e-4) * tilt.x + vec3(0., 1., 0.) * tilt.y)); lit = .55 + .55 * max(dot(N, TOSUN), 0.);
      float F = .04 + .7 * pow(1. - clamp(dot(N, V), 0., 1.), 4.); c = mix(mix(deep, clear, clamp(.15 + .55 * j + .5 * n, 0., 1.)) * (.75 + .5 * fine), skyAt(reflect(-V, N), 2.), F); c = mix(c, foam * lit * (.82 + .36 * fine), white) + vec3(.75, .62, .34) * sun * (.15 + .5 * (1. - white) * j) + vec3(1.3, 1.2, 1.) * pow(max(dot(reflect(-V, N), TOSUN), 0.), 40.) * .6;
      a *= mix(.66, .96, white) * smoothstep(0., .06, t);
    } else if (kind < 2.5) {
      // foam in a lace that opens, on water that is darker and clearer where it rises
      vec2 q = vO.xz * .024; float n = texture2D(uPage, q + seed).r, web = texture2D(uPage, q * 1.7 - t * .012).g, r = j * (46. + 46. * t), run = r - 20. - 46. * t, thin = smoothstep(.6, 3.6, t); float crest = exp(-run * run / 90.), lace = smoothstep(.30 + .42 * thin, .62 + .30 * thin, n * .6 + web * .55) * smoothstep(1., .55, j), all = smoothstep(1.1, .0, t) * smoothstep(.95, .4, j + .5 * (1. - smoothstep(.3, .7, n)) + .25 * web);
      float white = clamp(max(lace, all) + crest * smoothstep(.45, .7, n + .25 * (1. - thin)), 0., 1.) * smoothstep(4.4, 2.2, t); a = clamp(white * .92 + crest * .5 * smoothstep(3.6, 1., t), 0., 1.); N = mix(N, vec3(0., 1., 0.), .3); c = mix(mix(deep, clear, .4 + crest * .5) + skyAt(reflect(-V, N), 2.) * .25, foam * lit, white);
    } else { float r = length(vIn.xy); a = smoothstep(1., .55, r) * .92; c = foam * .95 + vec3(.5, .38, .2) * sun; }
    if (a < .02) discard; gl_FragColor = vec4(hazed(c, vO), a);
  }`;
