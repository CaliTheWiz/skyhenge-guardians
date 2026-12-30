/* SKYHENGE GUARDIANS / sunder.ts
   A world that comes apart. Its crust is cut once into thick pieces that fit together without a gap, over a heart of light. Then cracks run through it, the pieces lift,
   and each goes its own way: most of them down a throat, the rest aside, where they stay as a field of broken ground for good. All of the moving is done by the graphics
   chip from one number, the seconds since it began, so any moment of it can be shown, the last one too. */
import * as THREE from 'three';
import { seeded, smooth } from './config';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How thick its crust is, and how large its heart, as a share of it. */
const DEEP = 0.4,
  HEART = 0.56;
/** Where a piece is, and how it is turned. `own` is the way out to it and a number of its own, `goes` when it lets go, how long it takes, and how far out it comes to rest, or 0 if it is swallowed. */
const GO = /* glsl */ `
  uniform float uT, uR, uTime; uniform vec3 uTo, uRise;
  vec3 turnOn(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
  // the place, and how far down the throat it is by now
  vec4 went(vec3 rest, vec4 own, vec3 goes){
    float t = max(uT - goes.x, 0.), lift = 1. - exp(-t * .8);
    vec3 at = rest + own.xyz * uR * lift * (.1 + .3 * own.w);
    if (goes.z > 0.) {
      vec3 up = uRise * dot(own.xyz, uRise), out_ = normalize(own.xyz - up + vec3(1e-4));
      float far = goes.z * uR, first = max(far, uR * (2.15 + own.w * .9));
      float r = mix(first, far, smoothstep(9., 40., uT));
      vec3 end = out_ * r + up * uR * (1.1 + own.w) + uRise * (own.w - .5) * uR * .8;
      // it goes on turning about the middle ever after, as slowly as a cloud
      return vec4(turnOn(mix(rest, end, 1. - exp(-t * .75)), uRise, .004 * uT * (1.3 - own.w)), 0.);
    }
    float k = clamp((t - .5) / goes.y, 0., 1.), e = k * k * (.4 + .6 * k);
    vec3 to = mix(at, uTo, e); to += cross(uRise, own.xyz) * uR * .55 * sin(e * 3.1416) * (own.w - .2);
    return vec4(to, e);
  }
`;
export const LIT = /* glsl */ `
  varying vec3 vW; uniform vec3 uSun, uGlow; uniform float uR;
  float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // broken rock, in beds one over another, alight where it lay deepest: \`d\` is how deep, from 0 at the ground
  vec3 broken(vec3 p, vec3 n, float d, float cold){
    float a = vn3(p * .035), b = vn3(p * .13 + 7.), c = mix(.5, vn3(p * .5), smoothstep(700., 120., distance(cameraPosition, vW))), bed = .5 + .5 * sin((d * 34. + a * 7. + b * 2.));
    vec3 rock = mix(vec3(.05, .032, .055), vec3(.24, .16, .15), smoothstep(.2, .9, bed * .5 + b * .35 + c * .25)) * (.55 + .7 * c);
    float L = max(dot(n, uSun), 0.), hot = smoothstep(.55, 1.1, d + (a - .5) * .3 + (b - .5) * .22), vein = smoothstep(.1, .0, abs(b - .5 + (c - .5) * .2)) * smoothstep(.12, .6, d);
    return rock * (vec3(3.4, 2.4, 1.6) * L + vec3(.2, .16, .42)) + (uGlow * (hot * hot * (.25 + .6 * c) + vein * .5) + vec3(1.1, 1., 1.4) * pow(hot, 6.) * smoothstep(.35, .8, c)) * cold;
  }
`;

export class Sunder {
  readonly root = new THREE.Group();
  /** What stays behind: where it comes to rest and how large it is. */
  private readonly rests: { readonly own: THREE.Vector4; readonly goes: THREE.Vector3; readonly at: THREE.Vector3; readonly r: number }[] = [];
  private readonly u;
  private readonly heart: THREE.Mesh;

  constructor(
    home: THREE.Vector3,
    private readonly R: number,
    skin: THREE.Texture,
    glow: THREE.Vector3,
    air: THREE.Vector3,
  ) {
    this.u = {
      uT: { value: 0 },
      uR: { value: R },
      uTime: TIME,
      uTo: { value: V() },
      uRise: { value: V(0, 1, 0) },
      uSun: { value: SUN },
      uSkin: { value: skin },
      uGlow: { value: glow },
      uAir: { value: air },
      uBig: { value: 1 },
    };
    const r = seeded(77),
      crust = this.crust(r);
    this.heart = this.core();
    this.root.add(crust, this.heart, this.rubble(r));
    for (const o of this.root.children) o.frustumCulled = false;
    this.root.position.copy(home);
    this.root.visible = false;
  }
  private crust(r: () => number) {
    const { R } = this,
      N = 46,
      ball = new THREE.IcosahedronGeometry(1, TOUCH_DEVICE ? 15 : 21),
      p = ball.getAttribute('position'),
      key = (v: THREE.Vector3) => `${Math.round(v.x * 4000)},${Math.round(v.y * 4000)},${Math.round(v.z * 4000)}`,
      seeds = Array.from({ length: N }, (_, i) => {
        const y = 1 - (2 * (i + 0.5)) / N,
          a = i * 2.39996 + r() * 0.5;
        return V(Math.sqrt(1 - y * y) * Math.cos(a), y, Math.sqrt(1 - y * y) * Math.sin(a)).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.34)).normalize();
      }),
      // which piece a bit of ground belongs to: the nearest, by a crooked measure
      whose = (v: THREE.Vector3) => {
        const w = V(Math.sin(v.y * 9 + v.z * 4), Math.sin(v.z * 8 + v.x * 5 + 2), Math.sin(v.x * 10 + v.y * 3 + 4)).multiplyScalar(0.075).add(v);
        let best = 0,
          d = 9;
        seeds.forEach((s, i) => {
          const e = s.distanceToSquared(w) * (0.8 + 0.4 * ((i * 0.618) % 1));
          if (e < d) (d = e), (best = i);
        });
        return best;
      },
      tris: { v: THREE.Vector3[]; own: number }[] = [],
      edges = new Map<string, number[]>();
    for (let i = 0; i < p.count; i += 3) {
      const v = [0, 1, 2].map(j => V().fromBufferAttribute(p, i + j)),
        own = whose(V().add(v[0]).add(v[1]).add(v[2]).normalize());
      tris.push({ v, own });
      for (let j = 0; j < 3; j++) {
        const k = [key(v[j]), key(v[(j + 1) % 3])].sort().join('|');
        edges.set(k, [...(edges.get(k) ?? []), own]);
      }
    }
    ball.dispose();
    const torn = new Set<string>();
    for (const [k, o] of edges) if (o[0] !== o[1]) for (const v of k.split('|')) torn.add(v);
    // each piece: which way it lies, when it goes, and where to
    const mids = seeds.map(() => V());
    for (const t of tris) for (const v of t.v) mids[t.own].add(v);
    const own = mids.map(m => new THREE.Vector4(...m.normalize().toArray(), r())),
      goes = own.map((o, i) => {
        const stays = i % 3 === 1;
        return V(0.5 * r() + 1.1 * (0.5 + 0.5 * o.y), 1.9 + 1 * r(), stays ? 0.7 + 1.9 * r() : 0);
      });
    own.forEach((o, i) => {
      if (goes[i].z) this.rests.push({ own: o, goes: goes[i], at: V(), r: R * 0.15 });
    });
    const pos: number[] = [],
      how: number[] = [],
      a: number[] = [],
      b: number[] = [],
      put = (v: THREE.Vector3, k: number, depth: number, edge: number, i: number) => {
        pos.push(v.x * R * k, v.y * R * k, v.z * R * k);
        how.push(depth, edge);
        a.push(own[i].x, own[i].y, own[i].z, own[i].w);
        b.push(goes[i].x, goes[i].y, goes[i].z);
      },
      // the underside is as rough as the way it broke off
      under = (v: THREE.Vector3) => 1 - DEEP * (0.72 + 0.28 * Math.sin(v.x * 13 + 1) * Math.sin(v.y * 11 + 2) * Math.sin(v.z * 12 + 3) + 0.14 * Math.sin(v.x * 31 + v.y * 27)),
      waist = (v: THREE.Vector3) => 1 - DEEP * (0.36 + 0.08 * Math.sin(v.x * 40 + v.z * 33));
    for (const { v, own: i } of tris) {
      for (const q of v) put(q, 1, 0, torn.has(key(q)) ? 1 : 0, i);
      for (const q of [v[0], v[2], v[1]]) put(q, under(q), 1, 0, i);
      for (let j = 0; j < 3; j++) {
        const x = v[j],
          y = v[(j + 1) % 3],
          o = edges.get([key(x), key(y)].sort().join('|')) as number[];
        if (o[0] === o[1]) continue;
        // drawn in a little below, so that light gets up between two of them
        const c = V(own[i].x, own[i].y, own[i].z),
          side = [x, y].map(q => [q, q.clone().lerp(c, 0.05 + 0.05 * Math.sin(q.x * 50 + q.y * 41)).normalize(), q.clone().lerp(c, 0.1).normalize()]),
          at = (e: number, l: number): [THREE.Vector3, number, number] => [side[e][l], l === 0 ? 1 : l === 1 ? waist(side[e][l]) : under(side[e][0]), l * 0.5];
        for (let l = 0; l < 2; l++)
          for (const [e, m] of [[0, l], [0, l + 1], [1, l + 1], [0, l], [1, l + 1], [1, l]]) {
            const [q, k, d] = at(e, m);
            put(q, k, d, 2, i);
          }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('how', new THREE.Float32BufferAttribute(how, 2));
    g.setAttribute('own', new THREE.Float32BufferAttribute(a, 4));
    g.setAttribute('goes', new THREE.Float32BufferAttribute(b, 3));
    return new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: this.u,
        vertexShader: /* glsl */ `
          attribute vec4 own; attribute vec3 goes; attribute vec2 how; ${GO} uniform float uBig; varying vec3 vW, vO; varying vec2 vHow; varying float vE, vA;
          void main(){
            vec3 c = own.xyz * uR * ${(1 - DEEP / 2).toFixed(2)}; vec4 w = went(c, own, goes);
            float t = max(uT - goes.x, 0.), a = goes.z > 0. ? (.5 - own.w) * (1.2 * (1. - exp(-t * .5)) + .05 * t) : (own.w - .4) * (.5 * (1. - exp(-t)) + 5. * w.w);
            vec3 k = normalize(cross(own.xyz, vec3(.31, .7, -.64)) + own.yzx * .4), p = turnOn(position - c, k, a);
            p *= goes.z > 0. ? 1. - .25 * smoothstep(0., 3., t) : 1. - .72 * w.w; if (w.w > .985) p *= 0.;
            vO = position; vHow = how; vE = goes.z > 0. ? 0. : w.w; vA = t; vW = (modelMatrix * vec4((w.xyz + p) * uBig, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vO; varying vec2 vHow; varying float vE, vA; uniform samplerCube uSkin; uniform vec3 uAir; uniform float uT; ${LIT}
          void main(){
            vec3 V = normalize(cameraPosition - vW), n = normalize(cross(dFdx(vW), dFdy(vW))), N = normalize(vO), o; n *= sign(dot(n, V) + 1e-5);
            float cold = mix(1., .3, smoothstep(2., 14., uT)) * (.85 + .15 * sin(uT * 3. + vO.x * .02));
            if (vHow.y < 1.5 && vHow.x < .5) {
              o = textureCube(uSkin, N).rgb; o *= o * 4.; float day = max(dot(n, uSun), 0.) / max(dot(N, uSun), .25), rim = pow(1. - max(dot(N, V), 0.), 3.5);
              o *= mix(1., clamp(day, .25, 2.), smoothstep(0., 1.5, vA)); o = mix(o, uAir * .5 * smoothstep(-.22, .25, dot(N, uSun)), clamp(rim * .75, 0., 1.) * smoothstep(1.5, 0., vA));
              // light comes up through the cracks before anything moves
              float j = vHow.y + (vn3(vO * .05) - .5) * .5; o += (uGlow * .8 + vec3(.6, .55, .8) * smoothstep(.8, 1.05, j)) * smoothstep(.45, 1.05, j) * smoothstep(0., 1.1, uT + dot(N, vec3(0., -.6, 0.))) * cold;
            } else o = broken(vO, n, vHow.x, cold);
            gl_FragColor = vec4(o * (1. - smoothstep(.45, .95, vE)), 1.);
          }`,
      }),
    );
  }
  /** What was inside it. It goes last, and the dark puts it out. */
  private core() {
    return new THREE.Mesh(
      new THREE.IcosahedronGeometry(this.R * HEART, 12),
      new THREE.ShaderMaterial({
        uniforms: { ...this.u, uE: { value: 0 } },
        vertexShader: 'varying vec3 vO, vW; uniform float uT, uR; void main(){ vO = position; vec3 p = position * (1. + .05 * sin(position.x * .03 + uT * 3.) * sin(position.y * .034 - uT * 2.3)); vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `
          varying vec3 vO; uniform float uE, uT; ${LIT}
          void main(){
            vec3 V = normalize(cameraPosition - vW); float f = max(dot(normalize(vO), V), 0.), a = vn3(vO * .02 + uT * .4), b = vn3(vO * .055 + a * 3. - uT * .6), c = vn3(vO * .16 + b * 2.), k = a * .45 + b * .35 + c * .2;
            vec3 o = mix(uGlow * .25, uGlow * .75, smoothstep(.3, .6, k)) + vec3(1.2, 1.05, 1.4) * smoothstep(.55, .75, k); o = mix(o, vec3(.02, .015, .04), smoothstep(.42, .3, k) * .85);
            gl_FragColor = vec4(o * (.45 + .55 * f) * (1. - uE) * (1. - uE), 1.);
          }`,
      }),
    );
  }
  /** And everything small. */
  private rubble(r: () => number) {
    const n = TOUCH_DEVICE ? 420 : 800,
      rock = new THREE.IcosahedronGeometry(1, 1),
      g = new THREE.InstancedBufferGeometry(),
      a: number[] = [],
      b: number[] = [],
      s: number[] = [],
      p = rock.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const v = V().fromBufferAttribute(p, i),
        k = 0.8 + 0.3 * Math.sin(v.x * 5 + v.y * 3) * Math.sin(v.z * 4 + 1);
      p.setXYZ(i, v.x * k * 1.25, v.y * k * 0.8, v.z * k);
    }
    for (let i = 0; i < n; i++) {
      const y = 2 * r() - 1,
        h = r() * Math.PI * 2,
        q = Math.sqrt(1 - y * y),
        big = r() ** 5,
        stays = i % 5 < 3;
      a.push(q * Math.cos(h), y, q * Math.sin(h), r());
      b.push(0.4 + 1.6 * r(), 1.6 + 1.4 * r(), stays ? 0.35 + 2.6 * r() ** 0.8 : 0);
      s.push(1.5 + 5 * r() + 34 * big, r(), r());
    }
    g.setAttribute('position', p);
    g.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('goes', new THREE.InstancedBufferAttribute(new Float32Array(b), 3));
    g.setAttribute('sort', new THREE.InstancedBufferAttribute(new Float32Array(s), 3));
    g.instanceCount = n;
    return new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: /* glsl */ `
          attribute vec4 own; attribute vec3 goes, sort; ${GO} uniform float uBig; varying vec3 vW, vO; varying float vE, vD;
          void main(){
            vec4 w = went(own.xyz * uR * (.62 + .3 * sort.y), own, goes); vec3 k = normalize(sort.yzx + own.zxy);
            vec3 p = turnOn(position * sort.x, k, sort.z * 6. + uT * (.1 + .5 * sort.y) + 6. * w.w) * (1. - .7 * w.w) * step(w.w, .985) * smoothstep(0., .4, uT - goes.x);
            vO = position * sort.x + own.xyz * 700.; vE = w.w; vD = .25 + .75 * sort.y * exp(-max(uT - goes.x, 0.) * .12); vW = (modelMatrix * vec4((w.xyz + p) * uBig, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
          }`,
        fragmentShader: `varying vec3 vO; varying float vE, vD; ${LIT} void main(){ vec3 V = cameraPosition - vW, n = normalize(cross(dFdx(vW), dFdy(vW))); n *= sign(dot(n, V)); gl_FragColor = vec4(broken(vO, n, vD, .8) * (1. - smoothstep(.45, .95, vE)), 1.); }`,
      }),
    );
  }
  /** The piece of it that somebody at `p` has flown into: the same sums as in GO, for the ones that stay. */
  solid(p: THREE.Vector3) {
    const t = this.u.uT.value,
      { R } = this;
    if (!this.root.visible || t < 2 || p.distanceTo(this.root.position) > R * 5) return undefined;
    const rise = this.u.uRise.value;
    return this.rests.find(q => {
      const { own, goes, at } = q,
        s = Math.max(t - goes.x, 0),
        dir = _a.set(own.x, own.y, own.z),
        up = dir.dot(rise),
        out = _b.copy(dir).addScaledVector(rise, -up).normalize(),
        far = goes.z * R,
        r = Math.max(far, R * (2.15 + own.w * 0.9)),
        end = out.multiplyScalar(r + (far - r) * smooth(9, 40, t)).addScaledVector(rise, up * R * (1.1 + own.w) + (own.w - 0.5) * R * 0.8);
      at.copy(dir)
        .multiplyScalar(R * (1 - DEEP / 2))
        .lerp(end, 1 - Math.exp(-s * 0.75))
        .applyAxisAngle(rise, 0.004 * t * (1.3 - own.w))
        .add(this.root.position);
      return at.distanceToSquared(p) < (q.r + 1.6) ** 2;
    });
  }
  /** Shows it `t` seconds after it began, with the throat it goes down at `to`, which swallows along `rise`. `big` is how large it stood to begin with. */
  show(t: number, to: THREE.Vector3, rise: THREE.Vector3, big = 1) {
    const { u, heart, root } = this;
    root.visible = t >= 0;
    u.uT.value = t;
    u.uBig.value = big;
    u.uRise.value.copy(rise);
    u.uTo.value.copy(to).sub(root.position).divideScalar(big);
    const e = smooth(1.9, 4.6, t) ** 2;
    heart.visible = e < 0.98;
    heart.position.copy(u.uTo.value).multiplyScalar(e * big);
    heart.scale.setScalar(big * (1 - 0.65 * e) * (1 - 0.12 * smooth(0, 2, t)));
    (heart.material as THREE.ShaderMaterial).uniforms.uE.value = smooth(0.35, 0.95, e);
  }
}
const _a = V(),
  _b = V();
