/* SKYHENGE GUARDIANS / geodes.ts
   The crystals that light the cavern and the den, and the stone that water has let down from their roofs and built up from their floors.
   A crystal is clear: what one sees in it is worked out by following a ray in through the face one looks at, off the faces at its back and
   out again. That needs every point to know where it is in its own crystal, which the mesh carries along with how that one stands. */
import * as THREE from 'three';
import { TAU, clamp, fbm, lerp, seeded } from './config';
import { speck } from './grain';
import { TIME } from './textures';
import type { Random } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far out each of the six sides stands, as part of how thick it is. The shader works out the same. */
const side = (seed: number, i: number) => 0.9 + 0.13 * Math.sin(seed + i * 2.4);

/** Crystals of one colour or many, gathered into one mesh. */
export class Geode {
  private readonly pos: number[] = [];
  private readonly in_: number[] = [];
  private readonly size: number[] = [];
  private readonly turn: number[] = [];
  private readonly tint: number[] = [];
  /** One crystal: `m` puts its foot in place and stands it up along y. It is `long`, and `r` thick. */
  add(m: THREE.Matrix4, long: number, r: number, tint: readonly [number, number, number], seed: number) {
    const q = new THREE.Quaternion().setFromRotationMatrix(m),
      neck = long - r * (1.5 + 0.7 * Math.sin(seed * 5)),
      deep = -r * 0.4,
      off = Array.from({ length: 6 }, (_, i) => side(seed, i) * r),
      // where one side meets the next
      rim = off.map((d, i) => {
        const a = (i * TAU) / 6,
          b = ((i + 1) * TAU) / 6,
          e = off[(i + 1) % 6],
          k = Math.sin(TAU / 6);
        return [(d * Math.sin(b) - e * Math.sin(a)) / k, (e * Math.cos(a) - d * Math.cos(b)) / k] as const;
      }),
      p = V(),
      put = (x: number, y: number, z: number) => {
        p.set(x, y, z).applyMatrix4(m);
        this.pos.push(p.x, p.y, p.z);
        this.in_.push(x, y, z);
        this.size.push(r, long, neck, seed);
        this.turn.push(q.x, q.y, q.z, q.w);
        this.tint.push(...tint);
      };
    for (let i = 0; i < 6; i++) {
      const [a, b] = [rim[(i + 5) % 6], rim[i]];
      put(a[0], deep, a[1]);
      put(a[0], neck, a[1]);
      put(b[0], deep, b[1]);
      put(b[0], deep, b[1]);
      put(a[0], neck, a[1]);
      put(b[0], neck, b[1]);
      put(a[0], neck, a[1]);
      put(0, long, 0);
      put(b[0], neck, b[1]);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(),
      put = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    put('position', this.pos, 3);
    put('aIn', this.in_, 3);
    put('aSize', this.size, 4);
    put('aTurn', this.turn, 4);
    put('aTint', this.tint, 3);
    return g;
  }
}
let clear: THREE.ShaderMaterial | null = null;
export function crystalMaterial() {
  return (clear ??= new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uSpeck: { value: speck() } },
    vertexShader: /* glsl */ `
      attribute vec3 aIn, aTint; attribute vec4 aSize, aTurn;
      varying vec3 vIn, vEye, vTint, vW; varying float vFar; flat varying vec4 vSize, vTurn;
      vec3 back(vec3 v, vec4 q){ return v + 2. * cross(-q.xyz, cross(-q.xyz, v) + q.w * v); }
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.);
        vIn = aIn; vSize = aSize; vTurn = aTurn; vTint = aTint; vW = w.xyz;
        vEye = back(w.xyz - cameraPosition, aTurn); // from the eye to here, in the crystal's own axes
        vFar = length(vEye);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vIn, vEye, vTint, vW; varying float vFar; flat varying vec4 vSize, vTurn;
      uniform float uTime; uniform sampler2D uSpeck;
      float vn(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(uSpeck, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
      vec3 forth(vec3 v, vec4 q){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
      /** Which way side i looks, and how far out it is; from 6 on, the faces of its point. */
      vec4 face(int i){
        float a = float(i < 6 ? i : i - 6) * 1.0471976, d = (.9 + .13 * sin(vSize.w + float(i < 6 ? i : i - 6) * 2.4)) * vSize.x;
        vec3 n = vec3(cos(a), 0., sin(a));
        if (i < 6) return vec4(n, d);
        float h = vSize.y - vSize.z; n = normalize(vec3(n.x * h, d, n.z * h));
        return vec4(n, n.y * vSize.y);
      }
      /** What one would see out there: rock over a lit floor, with the day coming in from above. */
      vec3 round_(vec3 d){
        vec3 w = forth(d, vTurn);
        float up = w.y;
        return mix(vec3(.16, .10, .09), vec3(.10, .09, .15), smoothstep(-.6, .1, up)) + vec3(1.5, 1.15, .75) * smoothstep(.72, .98, up) + vec3(.26, .24, .34) * smoothstep(.35, .0, abs(up - .12));
      }
      void main(){
        vec3 v = normalize(vEye), n = vec3(0., 1., 0.), p = vIn;
        // the face it is on, exactly, or the edges between them would be soft
        float best = -1e3, next = -1e3;
        for (int i = 0; i < 12; i++) { vec4 f = face(i); float d = dot(p, f.xyz) - f.w; if (d > best) { next = best; best = d; n = f.xyz; } else next = max(next, d); }
        float rim = smoothstep(.075, .0, (best - next) / vSize.x), t = clamp(p.y / vSize.y, 0., 1.), near = exp(-vFar * .022);
        vec3 w0 = p / vSize.x;
        // it grew in thin steps, which lie across its sides, and nothing on it is quite flat
        float grown = vn(vec2(p.y * 3.1 / sqrt(vSize.x), vSize.w)) * .6 + vn(vec2(p.y * 9. / sqrt(vSize.x), vSize.w + 4.)) * .4, dull = vn(w0.xy * 2.3 + w0.z * 1.7 + vSize.w) * .6 + vn(w0.zy * 6.1 + w0.x * 3. + vSize.w) * .4;
        vec3 nb = normalize(n + vec3(0., (grown - .5) * .34 * near * step(abs(n.y), .01), 0.) + (dull - .5) * .10 * n.zxy);
        float bare = 1. - clamp(-dot(nb, v), 0., 1.), glance = .05 + .95 * bare * bare * bare * bare * bare;
        vec3 seen = round_(reflect(v, nb)) * 1.5, d = refract(v, nb, .66), sum = vec3(0.), pass = vec3(1.), tint = vTint, body = tint / max(tint.r, max(tint.g, tint.b));
        vec3 dim = mix(vec3(.12), body, .82);
        for (int k = 0; k < 3; k++) {
          float far = 1e3, far2 = 1e3; vec3 hit = n;
          for (int i = 0; i < 12; i++) {
            vec4 f = face(i); float s = dot(d, f.xyz);
            if (s < 1e-4) continue;
            float go = max(0., f.w - dot(p, f.xyz)) / s;
            if (go < far) { far2 = far; far = go; hit = f.xyz; } else far2 = min(far2, go);
          }
          far = min(far, 9. * vSize.x);
          vec3 m = p + d * far * .5, e = p + d * far;
          float long_ = far / vSize.x, h = clamp(m.y / vSize.y, 0., 1.);
          // light wells up in it from the root, and hangs in clouds and flaws inside it
          vec3 c = m / vSize.x;
          float cloud = vn(c.xy * 1.4 + c.z + vSize.w * 3.) * .6 + vn(c.zy * 3.3 - c.x * 1.3) * .4;
          float flaw = smoothstep(.05, .0, abs(vn(c.xz * 1.1 + c.y * .7 + vSize.w) - .5)) * smoothstep(.4, .7, cloud);
          sum += pass * tint * (1. - exp(-long_ * .9)) * (mix(1.05, .22, sqrt(h)) * (.35 + 1.1 * cloud * cloud) + .8 * flaw) * .62;
          pass *= pow(dim, vec3(long_ * .8));
          float edge = smoothstep(.16, .0, (far2 - far) / vSize.x);
          sum += pass * (tint * .55 + .12) * edge * (k == 0 ? .8 : .4);
          // out through that face, or back in from it
          float lean = dot(d, hit), out_ = smoothstep(.70, .82, lean);
          sum += pass * round_(d) * out_ * (.6 + .4 * body);
          pass *= mix(1., .12, out_);
          d = reflect(d, hit); p = e - hit * 1e-3 * vSize.x;
        }
        float milk = smoothstep(.34, .0, t + (dull - .5) * .3);
        vec3 col = sum * (1. - glance) + seen * glance * (.8 + .4 * dull);
        col = mix(col, tint * (.24 + .34 * dull) + .05, milk * .55); // clouded where it grew out of the rock
        col += (tint * .5 + .18) * rim * (.35 + .65 * dull) * near;
        // a glint that runs over it as one goes by
        vec3 sun = normalize(vec3(.3, .9, .25)), hv = normalize(sun - forth(v, vTurn));
        col += vec3(1.5, 1.35, 1.1) * pow(max(0., dot(forth(nb, vTurn), hv)), 90.) * (.4 + .6 * dull);
        col += tint * .05 * (1. + sin(uTime * .7 + vSize.w)) * (1. - t);
        gl_FragColor = vec4(min(col, vec3(3.)), 1.);
      }`,
  }));
}
/** A cluster at `at`: great ones in the middle that lean out from each other, small ones crowding round their feet. `up` is 1 on a floor and
    -1 on a roof. */
export function cluster(g: Geode, at: THREE.Vector3, size: number, tint: readonly [number, number, number], up: 1 | -1, rng: Random) {
  const n = 4 + ((rng() * 3) | 0),
    turn0 = rng() * TAU,
    own = (k: number): [number, number, number] => [tint[0] * k * (0.94 + rng() * 0.12), tint[1] * k * (0.94 + rng() * 0.12), tint[2] * k * (0.94 + rng() * 0.12)],
    stand = (turn: number, lean: number, out: number, long: number, r: number, k: number) => {
      const x = at.x + Math.cos(turn) * out,
        z = at.z + Math.sin(turn) * out,
        axis = V(Math.cos(turn) * Math.sin(lean), Math.cos(lean) * up, Math.sin(turn) * Math.sin(lean)),
        q = new THREE.Quaternion().setFromUnitVectors(V(0, 1), axis).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1), rng() * TAU));
      g.add(new THREE.Matrix4().compose(V(x, at.y, z), q, V(1, 1, 1)), long, r, own(k), rng() * 40);
    };
  for (let i = 0; i < n; i++) {
    const long = size * (i ? 0.62 + rng() * 0.5 : 1.35);
    stand(turn0 + i * 2.4 + rng() * 0.5, i ? 0.28 + rng() * 0.5 : rng() * 0.14, i ? size * 0.14 : 0, long, long * (0.1 + rng() * 0.045), 0.85 + rng() * 0.3);
  }
  for (let i = 0; i < 11; i++) {
    const long = size * (0.13 + 0.26 * rng() ** 2);
    stand(turn0 + i * 2.4 + rng(), 0.3 + rng() * 0.75, size * (0.2 + rng() * 0.26), long, long * (0.14 + rng() * 0.08), 0.7 + rng() * 0.4);
  }
}

/* ---------- what water has made of the stone ---------- */
/** A tooth of the roof, its point at 0 and its root at `long`, or a stump that stands the other way up. Several have run together in it, and
    each has the ridges that the water ran down by. `r` is how thick it is at the root. */
export function drip(long: number, r: number, seed: number, stump = false, n = 16, rows = 14) {
  const rng = seeded(Math.round(seed * 97) + 5),
    pos: number[] = [],
    idx: number[] = [],
    one = (x: number, z: number, l: number, w: number, k: number) => {
      const o = pos.length / 3,
        belt = rng() * 9;
      for (let i = 0; i <= rows; i++) {
        const t = i / rows, // from the point to the root
          thin = stump ? 0.42 * Math.min(1, t * 5) ** 0.6 + 0.3 * t + 0.42 * t ** 5 : 0.05 + 0.42 * t ** 0.8 + 0.2 * t ** 2 + 0.5 * t ** 7,
          ring = 1 + 0.13 * Math.sin(t * l * 0.9 + belt) + 0.1 * Math.sin(t * l * 2.3 + belt * 2);
        for (let j = 0; j < n; j++) {
          const a = (j / n) * TAU,
            run = fbm(Math.cos(a) * 2.2 + k * 7 + seed, Math.sin(a) * 2.2 + t * 0.9),
            q = w * thin * ring * (0.72 + 0.62 * run),
            y = l * (stump ? 1 - t : t);
          pos.push(x + Math.cos(a) * q + 0.05 * l * Math.sin(t * 2.2 + k) * (1 - t), y - (i ? 0 : 0.02 * l), z + Math.sin(a) * q + 0.05 * l * Math.cos(t * 1.9 + k * 2) * (1 - t));
          if (!i) continue;
          const u = o + (i - 1) * n + j,
            v = o + (i - 1) * n + ((j + 1) % n);
          if (stump) idx.push(u, v, u + n, v, v + n, u + n);
          else idx.push(u, u + n, v, v, u + n, v + n);
        }
      }
      // the point itself
      const tip = pos.length / 3;
      pos.push(x, pos[o * 3 + 1] + (stump ? 0.03 : -0.05) * l, z);
      for (let j = 0; j < n; j++) stump ? idx.push(tip, o + ((j + 1) % n), o + j) : idx.push(tip, o + j, o + ((j + 1) % n));
    };
  one(0, 0, long, r, 0);
  const more = 1 + ((rng() * 3) | 0);
  for (let i = 0; i < more; i++) {
    const a = rng() * TAU,
      k = lerp(0.35, 0.7, rng()),
      from = pos.length;
    one(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, long * k, r * clamp(k, 0.4, 0.62), i + 1);
    // the shorter ones hang from the same root
    if (!stump) for (let q = from + 1; q < pos.length; q += 3) pos[q] += long * (1 - k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
