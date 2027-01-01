/* SKYHENGE GUARDIANS / icebreak.ts
   Ice that something breaks through: over the sea, or out of a wall of it. It lies there in its pieces from the first, hidden just under the face of the ice. Pushed from behind they
   heave up (`swell`), and when it comes through the ones in the middle fly, turn over and land, and the ones round them are left leaning outward like a crown (`burst`). Once it has
   gone they sink back against each other and what was open freezes over (`shut`), so that there is never a hole that one cannot go down. */
import * as THREE from 'three';
import { TAU, damp, seeded, smooth } from './config';
import { GL_AIRY, SEA } from './icelook';
import type { Air } from './icelook';

/** How far the pieces go out from the middle, in metres, and how wide what is open between them gets. */
export const WIDE = 40,
  MOUTH = 15;
/** Ice round a middle, in pieces that fit each other, with edges as they break. Every corner knows the middle of its piece (`aMid`) and has a number of its own (`aBy`); `bits` more are
    only splinters, and have one from 1 to 2. */
export function plates(seed: number, hole: number, radii: readonly number[], n: number, [thin, thick]: readonly [number, number], bits = 0) {
  type P = readonly [number, number];
  const q = seeded(seed),
    at = radii.map((r, i) => Array.from({ length: n }, (_, j): P => {
      const a = ((j + (i % 2) * 0.35 + (q() - 0.5) * 0.5) / n) * TAU,
        k = (r + (i && i < radii.length - 1 ? (q() - 0.5) * 0.08 : 0)) * hole;
      return [Math.cos(a) * k, Math.sin(a) * k];
    })),
    pos: number[] = [],
    nor: number[] = [],
    mid: number[] = [],
    by: number[] = [],
    face = (a: readonly number[], b: readonly number[], c: readonly number[], mx: number, mz: number, r: number, flip = false) => {
      const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
        f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
        x = e[1] * f[2] - e[2] * f[1],
        y = e[2] * f[0] - e[0] * f[2],
        z = e[0] * f[1] - e[1] * f[0],
        l = (flip ? -1 : 1) * (Math.hypot(x, y, z) || 1);
      for (const p of [a, b, c]) {
        pos.push(...p);
        nor.push(x / l, y / l, z / l);
        mid.push(mx, 0, mz);
        by.push(r);
      }
    },
    // the way a break runs from one corner to the next is the same for the pieces on both sides of it
    torn = (a: P, b: P): P[] => {
      const turn = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]),
        [c, d] = turn ? [b, a] : [a, b],
        out = [0.3, 0.64].map((k, m): P => {
          const h = (Math.sin(c[0] * 12.9 + c[1] * 78.2 + d[0] * 37.7 + m * 5.1) * 4375.5) % 1,
            w = h * 0.17;
          return [c[0] + (d[0] - c[0]) * k - (d[1] - c[1]) * w, c[1] + (d[1] - c[1]) * k + (d[0] - c[0]) * w];
        });
      return turn ? out.reverse() : out;
    };
  for (let i = 0; i < radii.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const o = (j + 1) % n,
        rough = i ? [at[i][j], at[i + 1][j], at[i + 1][o], at[i][o]] : [at[0][0], at[1][j], at[1][o]],
        poly = rough.flatMap((p, k) => [p, ...torn(p, rough[(k + 1) % rough.length])]),
        mx = poly.reduce((s, p) => s + p[0], 0) / poly.length,
        mz = poly.reduce((s, p) => s + p[1], 0) / poly.length,
        r = q() * 0.999,
        deep = thin + q() * thick,
        // underneath it is narrower, and nowhere as thick as next to it
        foot = poly.map(([x, z]) => {
          const k = 0.72 + 0.26 * q();
          return [mx + (x - mx) * k, -deep * (0.55 + 0.6 * q()), mz + (z - mz) * k];
        }),
        top = poly.map(([x, z]) => [x, 0.1, z]);
      poly.forEach((_, k) => {
        const e = (k + 1) % poly.length;
        face([mx, 0.1, mz], top[k], top[e], mx, mz, r, true);
        face([mx, -deep * 1.1, mz], foot[k], foot[e], mx, mz, r);
        face(top[k], foot[k], foot[e], mx, mz, r, true);
        face(top[k], foot[e], top[e], mx, mz, r, true);
      });
    }
  for (let i = 0; i < bits; i++) {
    const a = q() * TAU,
      d = Math.sqrt(q()) * hole * 0.4,
      mx = Math.cos(a) * d,
      mz = Math.sin(a) * d,
      big = 0.5 + 2.1 * q() * q(),
      c = [0, 1, 2, 3].map(() => [mx + (q() - 0.5) * 2 * big, (q() - 0.5) * 1.5 * big, mz + (q() - 0.5) * 2 * big]),
      r = 1 + q() * 0.999;
    for (const [u, v, w] of [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]]) face(c[u], c[v], c[w], mx, mz, r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 3));
  g.setAttribute('aBy', new THREE.Float32BufferAttribute(by, 1));
  return g;
}
export const GL_TURN = 'mat3 turn(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1. - c; return mat3(o*a.x*a.x+c, o*a.x*a.y-a.z*s, o*a.z*a.x+a.y*s, o*a.x*a.y+a.z*s, o*a.y*a.y+c, o*a.y*a.z-a.x*s, o*a.z*a.x-a.y*s, o*a.y*a.z+a.x*s, o*a.z*a.z+c); }';

const breakMaterial = (air: Air) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...air.u, uT: { value: 0 }, uLift: { value: 0 }, uShut: { value: 0 }, uGone: { value: 0 }, uFall: { value: new THREE.Vector3(0, -1, 0) }, uBy: { value: 0 }, uFlat: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec3 aMid; attribute float aBy; uniform float uT, uLift, uShut, uGone, uBy, uFlat; uniform vec3 uFall; varying vec3 vP, vO, vN, vL; varying float vOpen; ${GL_TURN}
      float h(float k){ return fract(sin(aBy * 91.7 * k + uBy * 7.1 + k) * 437.5); }
      void main(){
        vec3 p = position - aMid, n = normal; float chip = step(1., aBy), far = length(aMid.xz), r = far / ${WIDE.toFixed(1)}, t = max(uT - r * .09, 0.); vec2 o = aMid.xz / max(far, .01); vec3 side = vec3(o.y, 0., -o.x); vOpen = 0.;
        if (aBy < 0.) {
          // what is open, black, until it has a skin again
          float e = smoothstep(.0, .12, uT); p = vec3(position.x * e, .5 * uFlat - 2.5 * (1. - uFlat) - uGone * 3., position.z * e); vOpen = 1.;
        } else {
          float l = uLift * (1. - r * r) * smoothstep(0., .05, 1. - r), lean = l * (.16 + .34 * r) * (.5 + h(1.)), fly = chip + step(r, .40) + step(.40, r) * step(r, .68) * step(.66, h(2.));
          if (fly > .5) {
            // off with it, over and over, and flat again where it comes down
            vec3 v = vec3(o.x, 0., o.y) * (9. + 30. * h(3.)) + vec3(0., (30. + 44. * h(4.)) * (1.15 - .6 * r), 0.) * (1. + .45 * chip * h(10.)) + chip * vec3(h(11.) - .5, 0., h(12.) - .5) * 46.; if (chip > .5) { p *= smoothstep(.0, .04, uT); t = max(uT - .05 * h(13.), 0.); } float G = 54., down = mix(9., 2. * v.y / G, uFlat), q = min(t, down), w = mix(3. + 5. * h(5.), (3.14159 * floor(1. + 2.4 * h(5.)) + .16) / down, uFlat);
            mat3 m = turn(normalize(side + (vec3(h(6.), h(7.), h(8.)) - .5) * .7), -lean - q * w); p = m * p; n = m * n;
            p += aMid + vec3(0., l * 7. - 1.4 * (1. - min(uLift * 3., 1.)), 0.) + v * q + uFall * (.5 * G * q * q) + vec3(v.x, 0., v.z) * .42 * (1. - exp(-max(t - down, 0.) * 3.2)); p.y += uFlat * step(down, t) * 1.1;
          } else {
            // left leaning, with its outer edge down
            float e = (1. - exp(-t * 11.)) * (1. + .22 * sin(t * 15.) * exp(-t * 4.)) * (1. - .82 * uShut), a = lean + e * (.22 + .95 * h(9.)) * (1.18 - r); vec3 hinge = vec3(o.x, 0., o.y) * 4.2; mat3 m = turn(side, -a); p = m * (p - hinge) + hinge; n = m * n;
            p += aMid + vec3(0., l * 7. - 1.4 * (1. - min(uLift * 3., 1.)) + e * (1. - r) * 4., 0.) + vec3(o.x, 0., o.y) * e * (1. - r) * 5.;
          }
          p.y -= uGone * 9.;
        }
        vec4 w = modelMatrix * vec4(p, 1.); if (uFlat < .5 && w.y < ${(SEA + 0.4).toFixed(1)}) w.y = ${(SEA - 30).toFixed(1)}; vP = position; vL = normal; vO = w.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vO, vN, vL; varying float vOpen; ${GL_AIRY} uniform sampler2D uPage; uniform float uT, uLift, uShut, uFlat;
      void main(){ vec3 V = normalize(cameraPosition - vO); vec4 a = texture2D(uPage, vP.xz * .027), b = texture2D(uPage, vP.xz * .0091 + .3);
        if (vOpen > .5) { float skin = smoothstep(a.r * .7 + b.r * .25, a.r * .7 + b.r * .25 + .1, uShut); vec3 c = mix(vec3(.006, .010, .024) + skyAt(reflect(-V, vec3(0., 1., 0.)), 3.) * .10, vec3(.30, .46, .54) + .4 * a.g, skin); gl_FragColor = vec4(hazed(c, vO), 1.); return; }
        vec3 w = abs(vL); vec2 m = w.y > .6 ? vP.xz : w.x > w.z ? vP.zy : vP.xy; vec4 f = texture2D(uPage, m * .083 + .13); float top = smoothstep(-.25, .0, vP.y) * smoothstep(.5, .8, vL.y);
        vec3 N = normalize(vN); if (dot(N, V) < 0.) N = -N; N = normalize(N + (vec3(f.r, f.b, a.r) - .5) * mix(.75, .3, top)); float F = pow(1. - clamp(dot(N, V), 0., 1.), 4.), rim = smoothstep(.1, -2.6, vP.y);
        // white where it is bruised, clear and dark further in, and under the snow on top of it
        vec3 deep = mix(vec3(.02, .15, .20), vec3(.13, .47, .54), a.r * .5 + f.r * .5), c = mix(vec3(.58, .82, .88), deep, smoothstep(.0, .75, rim + (f.r - .5) * .9)) + vec3(.45, .70, .74) * (f.g * .55 + a.g * .35);
        c = mix(c, mix(deep + vec3(.45, .7, .74) * f.g * .6, vec3(.70, .76, .84) * (.84 + .24 * f.b), smoothstep(.36, .52, b.r + .12 + (f.r - .5) * .25) * uFlat), top);
        float lit = .5 + .5 * dot(N, normalize(vec3(-.52, .62, -.81))); c *= mix(.30 + .85 * lit * lit + .25 * max(N.y, 0.), .62 + .34 * lit + .12 * N.y, top * uFlat); vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, skyAt(R, 2.), (.05 + .6 * F) * (1. - .7 * top));
        // what comes up from underneath, while it pushes
        c += vec3(.75, .08, .55) * (1. - top) * rim * uLift * (1. - smoothstep(.0, .5, uT)) * .5;
        gl_FragColor = vec4(hazed(c, vO), 1.); }`,
  });

/** One place where that happens. */
export class Icebreak {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly at = new THREE.Vector3();
  /** Seconds since it broke, or below 0, and since it began to shut. */
  t = -1;
  private shutT = -1;
  private to = 0;
  constructor(geo: THREE.BufferGeometry, air: Air, by: number) {
    this.mesh = new THREE.Mesh(geo, breakMaterial(air));
    this.mesh.material.uniforms.uBy.value = by;
    this.mesh.frustumCulled = this.mesh.visible = false;
  }
  static shape() {
    const g = plates(417, WIDE, [0, 0.15, 0.3, 0.46, 0.64, 0.82, 1], 13, [2, 3.4], 70),
      q = seeded(9),
      hole: number[] = [],
      rim = Array.from({ length: 22 }, (_, i) => [Math.cos((i / 22) * TAU), Math.sin((i / 22) * TAU)].map(v => v * MOUTH * (0.95 + 0.35 * q())));
    rim.forEach((p, i) => hole.push(0, 0, 0, rim[(i + 1) % 22][0], 0, rim[(i + 1) % 22][1], p[0], 0, p[1]));
    const n = hole.length / 3,
      more = { position: hole, normal: Array.from({ length: n }, () => [0, 1, 0]).flat(), aMid: new Array(n * 3).fill(0), aBy: new Array(n).fill(-1) };
    for (const [k, v] of Object.entries(more)) {
      const was = g.attributes[k];
      g.setAttribute(k, new THREE.Float32BufferAttribute([...was.array, ...v], was.itemSize));
    }
    return g;
  }
  get on() {
    return this.mesh.visible;
  }
  /** Gets a place ready: `n` is the way out of the ice, and `size` how much of it goes. */
  put(at: THREE.Vector3, n: THREE.Vector3, size = 1) {
    const { mesh } = this,
      u = mesh.material.uniforms;
    this.at.copy(at);
    mesh.position.copy(at);
    mesh.quaternion.setFromUnitVectors(UP, n);
    mesh.scale.setScalar(size);
    u.uFall.value.set(0, -1, 0).applyQuaternion(_q.copy(mesh.quaternion).invert());
    u.uFlat.value = n.y > 0.9 ? 1 : 0;
    u.uT.value = u.uLift.value = u.uShut.value = u.uGone.value = 0;
    this.t = this.shutT = -1;
    this.to = 0;
    mesh.visible = true;
  }
  /** How hard it is pushed from behind, 0 to 1. */
  swell(k: number) {
    this.to = k;
    this.mesh.material.uniforms.uLift.value = k;
  }
  burst() {
    this.t = 0;
  }
  shut() {
    if (this.shutT < 0) this.shutT = 0;
  }
  hide() {
    this.mesh.visible = false;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    const u = this.mesh.material.uniforms;
    if (this.t >= 0) {
      this.t += dt;
      u.uT.value = this.t;
      u.uLift.value = damp(u.uLift.value as number, 0.4 * this.to, 3, dt);
    }
    if (this.shutT < 0) return;
    this.shutT += dt;
    u.uShut.value = smooth(0, 1.5, this.shutT);
    u.uGone.value = smooth(9, 12, this.shutT);
    if (this.shutT > 12) this.hide();
  }
}
const UP = new THREE.Vector3(0, 1, 0),
  _q = new THREE.Quaternion();
