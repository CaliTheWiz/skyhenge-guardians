/* SKYHENGE GUARDIANS / verge.ts
   Grass and flowers on the ground of the awake world, round whoever flies there and nowhere else: a tuft for every few metres, worked out when somebody first comes near
   it and forgotten once they have gone. They are the colour of the turf they stand in, and grow out of it as the lens comes on, so there is no edge to them. */
import * as THREE from 'three';
import { TAU, clamp, hash2, seeded } from './config';
import { GL_EDDIES } from './eddies';
import { GLOBE, GL_CHART } from './globe';
import { Leaves } from './leaves';
import { footing } from './scatter';
import { GL_LAY, GL_LIGHT, GL_TURF, lie } from './soil';
import { TOUCH_DEVICE } from './touch';
import type { Blight } from './blight';
import type { Globe } from './globe';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  /** Cells along the side of one of the six faces of the world, and how far from the lens there is grass. */
  SIDE = 160,
  FAR = TOUCH_DEVICE ? 105 : 150,
  MANY = 2600,
  PETALS = 5;

export class Verge {
  private readonly known = new Map<number, Float32Array | null>();
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly off: THREE.InstancedBufferAttribute;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private readonly eye = V(1e9);
  private readonly way = V();
  /** Whether there were more new ones than there was time for. */
  private late = false;
  constructor(
    root: THREE.Object3D,
    private readonly globe: Globe,
    private readonly blight: Blight,
    private readonly free: (n: THREE.Vector3, pad: number) => boolean,
    light: Record<string, THREE.IUniform>,
  ) {
    const g = new THREE.InstancedBufferGeometry(),
      shape = tuft();
    for (const [k, a] of Object.entries(shape.attributes)) g.setAttribute(k, a);
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.off = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('at', this.at);
    g.setAttribute('off', this.off);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, blades(light));
    this.mesh.frustumCulled = false;
    root.add(this.mesh);
  }
  update(eye: THREE.Vector3, way: THREE.Vector3, wide: number) {
    const r = eye.length();
    if (!this.late && this.eye.distanceToSquared(eye) < 5 ** 2 && this.way.dot(way) > 0.994) return;
    this.eye.copy(eye);
    this.way.copy(way);
    this.late = false;
    let n = 0;
    if (r > GLOBE.R - 70 && r < GLOBE.R + 110 + FAR) {
      const { known, at, off } = this,
        cos = Math.cos(Math.acos(wide) + 0.13),
        up = _u.copy(eye).divideScalar(r),
        reach = (FAR / GLOBE.R / (Math.PI / 4)) * 1.12;
      let fresh = 0;
      if (known.size > 9000) known.clear();
      for (let f = 0; f < 6; f++) {
        const s = f % 2 ? -1 : 1,
          [m, a, b] = f < 2 ? [up.x * s, up.y, up.z] : f < 4 ? [up.y * s, up.x, up.z] : [up.z * s, up.x, up.y];
        if (m < 0.35) continue;
        // cells as wide in the corners as in the middle, or nearly so
        const on = (q: number) => ((Math.atan(q / m) / (Math.PI / 4) + 1) / 2) * SIDE,
          k = (reach / 2) * SIDE,
          lo = (q: number) => Math.max(0, Math.floor(on(q) - k)),
          hi = (q: number) => Math.min(SIDE - 1, Math.floor(on(q) + k));
        for (let j = lo(b); j <= hi(b); j++)
          for (let i = lo(a); i <= hi(a) && n < MANY; i++) {
            const key = (f * SIDE + j) * SIDE + i;
            let c = known.get(key);
            if (c === undefined) {
              if (fresh++ > (known.size ? 160 : 900)) {
                this.late = true;
                continue;
              }
              known.set(key, (c = this.grow(f, i, j, key)));
            }
            if (!c) continue;
            const dx = c[0] - eye.x,
              dy = c[1] - eye.y,
              dz = c[2] - eye.z,
              d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d > FAR || (d > 30 && dx * way.x + dy * way.y + dz * way.z < d * cos - 6)) continue;
            at.array.set(c.subarray(0, 4), n * 4);
            off.array.set(c.subarray(4, 8), n * 4);
            n++;
          }
      }
      for (const q of [at, off]) {
        q.clearUpdateRanges();
        q.addUpdateRange(0, n * 4);
        q.needsUpdate = true;
      }
    }
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
  /** What stands in one cell, if anything can. */
  private grow(f: number, i: number, j: number, key: number) {
    const { globe } = this,
      q = (k: number) => hash2(key, k),
      u = Math.tan((((i + 0.1 + 0.8 * q(1)) / SIDE) * 2 - 1) * (Math.PI / 4)),
      v = Math.tan((((j + 0.1 + 0.8 * q(2)) / SIDE) * 2 - 1) * (Math.PI / 4)),
      s = f % 2 ? -1 : 1,
      n = (f < 2 ? _n.set(s, u, v) : f < 4 ? _n.set(u, s, v) : _n.set(u, v, s)).normalize(),
      high = globe.height(n) - GLOBE.sea;
    if (high < 3 || high > 88) return null;
    const steep = lie(globe, n, _f);
    if (steep > 0.62 || (high > 74 && q(3) < 0.6) || (high < 8 && q(3) < 0.75)) return null;
    if (this.blight.at(n) >= 0 || globe.glade.n.angleTo(n) * GLOBE.R < globe.glade.r * 0.4 || globe.mouths.some(m => m.n.angleTo(n) * GLOBE.R < m.r * 1.22) || !this.free(n, 1.5)) return null;
    footing(globe, n, _p).addScaledVector(n, -0.25 - steep * 1.1);
    // out by the water it is reeds
    return new Float32Array([_p.x, _p.y, _p.z, (high < 9 ? 1.5 : 0.8 + 0.6 * q(4)) * (steep > 0.45 ? 0.7 : 1), _f.x, _f.y, _f.z, q(5)]);
  }
}
const _u = V(),
  _n = V(),
  _f = V(),
  _p = V();

/** One tuft, some 7 m across, in metres: grass on cards, and a few flowers that only some of them have. `color.g` tells what is a flower: how far out from its heart, and 2 for its stalk. */
function tuft() {
  const l = new Leaves(),
    q = seeded(97),
    grass = new THREE.Color(1, 0, 0),
    n = TOUCH_DEVICE ? 7 : 9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + q() * 0.6,
      r = 3.4 * Math.sqrt((i + 0.4) / n),
      turn = q() * TAU,
      lean = 0.5 * q(),
      high = 1.5 + 1.1 * q();
    l.card('grass', V(Math.cos(a) * r, -0.15, Math.sin(a) * r), V(-Math.sin(turn) * lean, high, Math.cos(turn) * lean), V(Math.cos(turn), 0, Math.sin(turn)).multiplyScalar(1.05 + 0.5 * q()), V(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(), grass, 0.42);
  }
  for (let i = 0; i < 6; i++) {
    const a = 1 + i * 2.39996,
      r = 0.7 + 0.45 * i,
      h = 1.7 + 1.1 * q(),
      wide = 0.3 + 0.16 * q(),
      x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      flat = new THREE.BufferGeometry(),
      pos: number[] = [x - 0.05, 0, z, x + 0.05, 0, z, x, h, z],
      nor: number[] = [0, 1, 0, 0, 1, 0, 0, 1, 0];
    for (let k = 0; k < PETALS; k++) {
      const p = (t: number, out: number, y: number) => {
        const b = ((k + t) / PETALS) * TAU;
        pos.push(x + Math.cos(b) * out * wide, h + y * wide, z + Math.sin(b) * out * wide);
        nor.push(Math.cos(b) * 0.5, 0.8, Math.sin(b) * 0.5);
      };
      // a petal is four-cornered: from the heart, as wide as it gets, and out to its tip
      p(0, 0, 0);
      p(0.46, 0.75, 0.42);
      p(-0.46, 0.75, 0.42);
      p(-0.46, 0.75, 0.42);
      p(0.46, 0.75, 0.42);
      p(0, 1.5, 0.35);
    }
    flat.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    flat.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    l.core(flat, new THREE.Matrix4(), new THREE.Color(0.5, 1, 0));
  }
  const g = l.build(),
    c = g.attributes.color,
    p = g.attributes.position;
  // the corners of a petal: 1 in its heart, less at its ends
  let at = 0;
  for (let i = 0; i < c.count; i++) {
    if (c.getY(i) < 0.5) continue;
    const k = at++ % (3 + PETALS * 6);
    c.setXYZ(i, 0.5, k < 3 ? 2 : k % 6 === 3 ? 1 : 0.55, clamp(p.getY(i) / 3, 0, 1));
  }
  return g;
}
const blades = (light: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    uniforms: light,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute vec4 at, off; varying vec3 vP, vN, vW, vC; varying vec2 vUv; varying vec4 vK; uniform vec3 uHome; uniform float uTime; ${GL_TURF} ${GL_CHART} ${GL_LAY} ${GL_EDDIES}
      void main(){
        vec3 up = normalize(at.xyz), y = normalize(off.xyz), foot = at.xyz + uHome; float far = length(foot - cameraPosition), bud = step(.3, color.g), kind = off.w;
        // turned any way round on the ground as it leans there
        vec3 x = normalize(cross(abs(y.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), y)), z = cross(x, y); float a = kind * 371., c = cos(a), s = sin(a); vec3 p = position;
        p.xz = mat2(c, s, -s, c) * p.xz; p *= at.w * smoothstep(${FAR.toFixed(1)}, ${(FAR * 0.62).toFixed(1)}, far); p *= mix(1., step(.80, fract(kind * 17.)), bud);
        float tall = max(position.y, 0.), stir; vec3 bent = gusted(at.xyz, stir);
        p.xz += vec2(sin(uTime * 1.3 + at.x * .07 + at.z * .05), cos(uTime * 1.1 + at.y * .06)) * .045 * tall * tall;
        vP = at.xyz + x * p.x + normalize(mix(y, up, .5)) * p.y + z * p.z;
        vP += (bent * (.95 + .22 * stir * sin(uTime * 13. + kind * 40. + position.x)) - up * dot(bent, bent) * .38) * tall * at.w; // laid flat by a ship, and it takes a while to stand up again
        vN = normalize(x * (c * normal.x - s * normal.z) * .6 + y + z * (s * normal.x + c * normal.z) * .6); vUv = uv;
        vec3 b = sides(y); vec4 big = folded(at.xyz * .0011, b), mid = folded(at.xyz * .011, b), map = charted(up); float high = map.r - ${GLOBE.sea.toFixed(1)}, slow = dot(mid.gba, vec3(.4, .35, .25));
        vec2 k = growth(big.g, mid.r, high, .55); vC = mix(turfed(k, slow), vec3(.30, .30, .12), smoothstep(9., 5., high) * .7) * (.85 + .4 * fract(kind * 7.));
        vK = vec4(color.r, color.g, k.x, map.a); p = vP; if (map.b > .55) vP = at.xyz;
        vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP, vN, vW, vC; varying vec2 vUv; varying vec4 vK; uniform sampler2D uLeaves; ${GL_LIGHT}
      void main(){
        vec4 leaf = texture2D(uLeaves, vUv, -.7); if (leaf.a < .35 || (vK.y < .3 && vUv.y < .104)) discard;
        vec3 n = normalize(vN), up = normalize(vP), d = normalize(vW - cameraPosition); float s = dot(up, uSun), dark = smoothstep(.25, -.15, s), wave = max(smoothstep(120., 20., length(vW - uWaker)), sung(vW)), shade = 1. - .7 * vK.w; vec3 o;
        if (vK.y > .3) {
          vec3 hue = mix(vec3(.95, .80, .42), vec3(.90, .36, .78), vK.z), li = lamp(vP, n, 0.) * shade; float heart = smoothstep(.7, 1., vK.y);
          o = vK.y > 1.2 ? vC * li : mix(hue, vec3(1.5, .95, .35), heart) * (li * .55 + .06 + .9 * dark + .55 * wave);
        } else {
          float tip = vK.x; vec3 c = vC * leaf.r * tip * mix(1., tip, .6) * 2.0; o = c * lamp(vP, n, 0.) * shade;
          o += c * vec3(1.9, 1.6, .7) * (pow(max(dot(d, uSun), 0.), 3.) + .10) * smoothstep(-.1, .25, s) * shade * tip;
          o += mix(vec3(.10, .75, .60), vec3(.75, .30, .80), vK.z) * smoothstep(.75, 1.1, tip) * leaf.r * (.05 * dark + .14 * wave);
        }
        gl_FragColor = vec4(aired(o, vW, 0.), 1.); }`,
  });
