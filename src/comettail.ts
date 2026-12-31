/* SKYHENGE GUARDIANS / comettail.ts
   What a comet leaves behind it: the way it has come, kept as places at even distances, and the light that hangs along that. From far off it is a long stroke across the sky,
   gold near the head and blue further back, with a second, thinner one that points straight away from the sun as those of real comets do. From inside it is a passage of light that streams by. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { folds } from './stream';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How long it is, in how many places it is kept for whatever asks, and how far apart its head notes where it has been. */
export const LONG = 2600;
const N = 105,
  SPAN = LONG / (N - 1),
  STRIDE = 13,
  KEPT = Math.ceil(LONG / STRIDE) + 3;
/** How far before the middle of the head it begins, and how wide it is so far behind that. */
const FRONT = 62;
export const wide = (d: number) => 5.8 * Math.sqrt(Math.max(0, d + FRONT));

/** A place in it: how far behind the head, how far off its middle to one side and to the other, and how far off that is altogether. */
export interface Berth {
  d: number;
  a: number;
  b: number;
  r: number;
}
interface Spot {
  readonly p: THREE.Vector3;
  /** The way it was going there, and two ways across that. */
  readonly t: THREE.Vector3;
  readonly x: THREE.Vector3;
  readonly y: THREE.Vector3;
}
const spot = (): Spot => ({ p: V(), t: V(0, 0, 1), x: V(1, 0, 0), y: V(0, 1, 0) });

/** For a shader: where the middle of it is so many metres back, and the two ways across. */
const GL_WAY = /* glsl */ `
  uniform sampler2D uWay;
  vec3 row(int k, float d){ float u = clamp(d / ${SPAN.toFixed(4)}, 0., ${(N - 1.001).toFixed(3)}); int i = int(u); return mix(texelFetch(uWay, ivec2(i, k), 0).xyz, texelFetch(uWay, ivec2(i + 1, k), 0).xyz, u - float(i)); }
  vec3 mid(float d){ return row(0, max(d, 0.)) + cross(row(1, 0.), row(2, 0.)) * max(-d, 0.); }
  vec3 off(float d, vec2 q){ return row(1, max(d, 0.)) * q.x + row(2, max(d, 0.)) * q.y; }
  float wide(float d){ return 5.8 * sqrt(max(d + ${FRONT.toFixed(1)}, 0.)); }`;

export class Tail {
  readonly root = new THREE.Group();
  /** Even steps back from the head. */
  private readonly spots = Array.from({ length: N }, spot);
  private been = Array.from({ length: KEPT }, spot);
  /** How far the head has come since it last noted where it was. */
  private gone = 0;
  private readonly head = spot();
  private readonly map = new Float32Array(N * 3 * 4);
  private readonly way: THREE.DataTexture;
  readonly u;

  constructor() {
    this.way = new THREE.DataTexture(this.map, N, 3, THREE.RGBAFormat, THREE.FloatType);
    this.u = {
      uTime: TIME,
      uWay: { value: this.way },
      uFolds: { value: folds() },
      uSun: { value: SUN },
      /** How bright all of it is, how far a ship is inside it, how far it has turned to gold, and how far it has come, for whatever hangs still while the head goes on. */
      uOn: { value: 0 },
      uIn: { value: 0 },
      uGold: { value: 0 },
      uRun: { value: 0 },
    };
    this.root.add(this.sheath(), this.dust(TOUCH_DEVICE ? 620 : 1100), this.ion());
    for (const o of this.root.children) o.frustumCulled = false;
  }
  /** Puts the head there, going that way, as if it had come straight from behind. */
  begin(at: THREE.Vector3, way: THREE.Vector3) {
    const { head } = this;
    head.p.copy(at);
    head.t.copy(way).normalize();
    head.x.crossVectors(Math.abs(head.t.y) < 0.9 ? _a.set(0, 1, 0) : _a.set(1, 0, 0), head.t).normalize();
    head.y.crossVectors(head.t, head.x);
    this.gone = 0;
    this.been.forEach((b, i) => {
      b.p.copy(at).addScaledVector(head.t, -i * STRIDE);
      b.t.copy(head.t);
      b.x.copy(head.x);
      b.y.copy(head.y);
    });
    this.lay();
  }
  /** The head has gone on to there. Nothing in it is wrung round as it bends: what is to one side stays to that side. */
  go(at: THREE.Vector3, way: THREE.Vector3) {
    const { head } = this,
      step = at.distanceTo(head.p);
    _q.setFromUnitVectors(head.t, way);
    head.p.copy(at);
    head.t.copy(way);
    head.x.applyQuaternion(_q).addScaledVector(way, -head.x.dot(way)).normalize();
    head.y.crossVectors(way, head.x);
    this.u.uRun.value = (this.u.uRun.value + step) % 100000;
    this.gone += step;
    while (this.gone > STRIDE) {
      this.gone -= STRIDE;
      const b = this.been.pop()!;
      b.p.copy(at).addScaledVector(way, -this.gone);
      b.t.copy(way);
      b.x.copy(head.x);
      b.y.copy(head.y);
      this.been.unshift(b);
    }
    this.lay();
  }
  /** Even steps, from uneven ones. */
  private lay() {
    const { spots, been, head, gone, map } = this;
    spots.forEach((s, i) => {
      const d = i * SPAN,
        j = Math.min(KEPT - 2, Math.floor((d - gone) / STRIDE)),
        [a, b, k] = d < gone ? [head, been[0], d / gone] : [been[j], been[j + 1], Math.min(1, (d - gone) / STRIDE - j)];
      s.p.lerpVectors(a.p, b.p, k);
      s.t.lerpVectors(a.t, b.t, k).normalize();
      s.x.lerpVectors(a.x, b.x, k).normalize();
      s.y.lerpVectors(a.y, b.y, k).normalize();
      s.p.toArray(map, i * 4);
      s.x.toArray(map, (N + i) * 4);
      s.y.toArray(map, (2 * N + i) * 4);
    });
    this.way.needsUpdate = true;
  }
  /** Where a place in it is. Leaves the way it runs there in `t`. */
  at(d: number, a: number, b: number, to: THREE.Vector3, t?: THREE.Vector3) {
    const { spots } = this,
      u = clamp(d / SPAN, 0, N - 1.001),
      i = Math.floor(u),
      k = u - i,
      [p, q] = [spots[i], spots[i + 1]];
    _t.lerpVectors(p.t, q.t, k).normalize();
    to.lerpVectors(p.p, q.p, k).addScaledVector(_t, -(d - u * SPAN));
    to.addScaledVector(_a.lerpVectors(p.x, q.x, k), a).addScaledVector(_a.lerpVectors(p.y, q.y, k), b);
    t?.copy(_t);
    return to;
  }
  /** And the place that a point is at. */
  find(p: THREE.Vector3, to: Berth) {
    const { spots } = this;
    let i = 0,
      best = Infinity;
    for (let k = 0; k < N; k++) {
      const d = spots[k].p.distanceToSquared(p);
      if (d < best) [best, i] = [d, k];
    }
    let d = i * SPAN;
    for (let n = 0; n < 3; n++) d -= _b.subVectors(p, this.at(d, 0, 0, _c, _d)).dot(_d);
    const u = clamp(d / SPAN, 0, N - 1.001),
      s = spots[Math.round(u)];
    _b.subVectors(p, this.at(d, 0, 0, _c));
    to.d = d;
    to.a = _b.dot(s.x);
    to.b = _b.dot(s.y);
    to.r = _b.length();
    return to;
  }
  show(on: number, inside: number, gold: number) {
    const { u } = this;
    this.root.visible = on > 0.002;
    u.uOn.value = on;
    u.uIn.value = inside;
    u.uGold.value = gold;
  }

  /** Three sleeves of light, one in another, that open like a trumpet before the head and never close. What is in them hangs still in space, so it streams past whoever goes along. */
  private sheath() {
    const rows = TOUCH_DEVICE ? 84 : 120,
      n = TOUCH_DEVICE ? 26 : 36,
      pos: number[] = [],
      idx: number[] = [];
    for (let l = 0; l < 3; l++) {
      const from = pos.length / 3;
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= n; j++) {
          pos.push((i / rows) ** 2.1, (j / n) * TAU, l);
          const q = from + i * (n + 1) + j;
          if (i < rows && j < n) idx.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: /* glsl */ `
          varying vec3 vQ, vP, vN; ${GL_WAY}
          void main(){
            float d = position.x * ${(LONG + FRONT).toFixed(1)} - ${FRONT.toFixed(1)}, a = position.y, l = position.z, R = wide(d) * (1. - .27 * l) * (1. + .05 * sin(a * 3. + d * .011 + l * 2.) + .04 * sin(a * 5. - d * .017));
            R *= 1. + 1.3 * smoothstep(1500., 5000., distance(mid(d), cameraPosition)); vec2 q = vec2(cos(a), sin(a)); vQ = vec3(d, a, l); vec4 p = viewMatrix * vec4(mid(d) + off(d, q * R), 1.); vP = p.xyz; vN = mat3(viewMatrix) * (off(d, q) + cross(row(1, max(d, 0.)), row(2, max(d, 0.))) * 2.9 / sqrt(max(d + 62., 6.))); gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vQ, vP, vN; uniform sampler2D uFolds; uniform float uTime, uOn, uIn, uGold, uRun;
          void main(){
            float d = vQ.x, a = vQ.y / 6.28318, l = vQ.z, k = d / ${LONG.toFixed(1)}, s = (d - uRun * (1. + .12 * l)), far = length(vP), face = abs(dot(normalize(vN), vP / far));
            // long threads, drawn out along it, that twist round each other a little
            vec4 e = texture2D(uFolds, vec2(a * 2. + s * .00021 + l * .3, s * .0009)), f = texture2D(uFolds, vec2(a * 5. + e.x * .22 - s * .0003, s * .0021 + l * .4)), h = texture2D(uFolds, vec2(a * 11. + e.y * .35, s * .0052 + .3));
            float thread = mix(smoothstep(.34, .78, e.g * .4 + f.b * .42 + h.a * .22), pow(smoothstep(.36, .74, e.g * .4 + f.b * .42 + h.a * .22), 1.8), uIn), fine = pow(smoothstep(.45, .85, f.a * .45 + h.b * .55), 2.);
            // seen from outside each sleeve is thick where it faces you and thin at its edge, or it would have a hard line. From inside its walls are all there is
            float soft = mix(pow(face, 1.6), .30 + .7 * smoothstep(.0, .35, face), uIn) , near = smoothstep(4., 60., far), nose = smoothstep(-${FRONT.toFixed(1)}, -8., d);
            float gold = clamp(uGold + .75 * smoothstep(.18, .0, k) * (1. - .4 * l) , 0., 1.);
            vec3 c = mix(mix(vec3(.16, .55, 1.25), vec3(.30, .22, 1.05), smoothstep(.12, .7, k)), vec3(1.7, .95, .34), gold * .72);
            c = c * (thread * .9 + .10 - .07 * uIn) + mix(vec3(.9, 1.6, 2.2), vec3(2.8, 1.9, .8), gold) * fine * thread * .8;
            float fade = pow(max(1. - k, 0.), 1.5) * nose * mix(1. + 1.4 * exp(-max(d, 0.) * .006), .45 + .55 * smoothstep(40., 420., d), uIn);
            gl_FragColor = vec4(c * soft * near * fade * uOn * mix(.62, .23, uIn) * mix(1., smoothstep(-20., 620., far) * .8 + .2 + smoothstep(1500., 4500., far) * 2.4, 1. - uIn), 1.);
          }`,
      }),
    );
    m.renderOrder = 3;
    return m;
  }
  /** Glints of ice and gold that it has left behind, each drawn out along the way. */
  private dust(n: number) {
    const r = seeded(41),
      g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry),
      own = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) own.set([r(), r() * TAU, 0.12 + 0.95 * Math.sqrt(r()), r()], i * 4);
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: /* glsl */ `
          attribute vec4 own; varying vec2 v; varying vec3 vC; uniform float uRun, uOn, uIn, uGold, uTime; ${GL_WAY}
          void main(){
            // while somebody is in it all of them are near the head, where that is
            float long = mix(${(LONG * 0.92).toFixed(1)}, 1500., uIn), d = fract(own.x + uRun * (.8 + .5 * own.w) / long) * long - 40., len = mix(8., 26., own.w * own.w) * (1. + uIn), k = max(d, 0.) / long;
            float a = own.y + d * .0012 * (own.w - .5) * 3., R = wide(d) * own.z; vec2 q = vec2(cos(a), sin(a)) * R;
            vec4 p = viewMatrix * vec4(mid(d) + off(d, q), 1.), e = viewMatrix * vec4(mid(d + len) + off(d + len, q), 1.); vec3 w = e.xyz - p.xyz; v = position.xy;
            vec3 c = p.xyz + w * (position.y * .5 + .5), s = cross(w, c); float sl = length(s); s /= max(sl, 1e-4);
            float thin = .22 + .5 * own.w, big = max(thin, -c.z * .0016); c += s * position.x * big;
            float warm = step(.62, fract(own.x * 37.)); vC = mix(vec3(1., 1.9, 2.7), vec3(3., 1.9, .7), max(warm, uGold)) * uOn * min(1., thin / big + .12) * smoothstep(3., 30., -p.z) * smoothstep(-40., 20., d) * (1. - k) * (.6 + .4 * sin(uTime * 6. + own.y * 9.));
            gl_Position = projectionMatrix * vec4(c, 1.);
          }`,
        fragmentShader: 'varying vec2 v; varying vec3 vC; void main(){ float k = max(0., 1. - v.x * v.x); gl_FragColor = vec4(vC * k * k * (1. - v.y * v.y), 1.); }',
      }),
    );
    m.renderOrder = 4;
    return m;
  }
  /** The other tail: gas, blown straight off by the sun, whichever way the head goes. */
  private ion() {
    const g = new THREE.PlaneGeometry(2, 1, 6, 40).translate(0, 0.5, 0),
      m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: this.u,
          vertexShader: /* glsl */ `
            varying vec2 v; varying float vD; uniform vec3 uSun; ${GL_WAY}
            void main(){ v = position.xy; float s = position.y; vec3 at = mid(0.) - uSun * (s * 3900. + 24.), w = normalize(cross(uSun, at - cameraPosition)); vec4 p = viewMatrix * vec4(at + w * position.x * (30. + 210. * s), 1.); vD = -p.z; gl_Position = projectionMatrix * p; }`,
          fragmentShader: /* glsl */ `
            varying vec2 v; varying float vD; uniform sampler2D uFolds; uniform float uTime, uOn, uIn;
            void main(){ float s = v.y, x = v.x, e = 1. - x * x; vec4 a = texture2D(uFolds, vec2(x * .35 + .1, s * 1.1 - uTime * .05)), b = texture2D(uFolds, vec2(x * 1.1 + a.x * .2, s * 2.3 - uTime * .11)); float t = smoothstep(.3, .8, a.g * .5 + b.b * .5);
              gl_FragColor = vec4((vec3(.10, .42, 1.5) * (.25 + t) + vec3(.5, 1.2, 2.) * pow(t, 4.) * .8) * e * e * pow(1. - s, 1.7) * smoothstep(0., .012, s) * smoothstep(40., 420., vD) * uOn * (.55 - .4 * uIn), 1.); }`,
        }),
      );
    m.renderOrder = 3;
    return m;
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _t = V(),
  _q = new THREE.Quaternion();
/** For whatever else has to thin out toward the end of it. */
export const thinning = (d: number) => smooth(LONG, LONG * 0.5, d);
