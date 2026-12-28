/* SKYHENGE GUARDIANS / shots.ts
   What is thrown at you: the seven shots, their shapes, and the material all but one of them are drawn with. Which enemy fires which, and when
   they hit, is in entities.ts.
   Each is a solid thing with fire on it. The solid part keeps an outline you can read against a bright sky; the fire is a skirt of
   torn light on some of its edges. All of it goes through one shader: a shape says for each of its corners how hot it is, how far
   out into the skirt, and where along the noise. */
import * as THREE from 'three';
import { TAU, rand } from './config';
import { KIT, brush, kitMaterial } from './foxfire';
import { TIME } from './textures';
import type { Ribbons } from './salvo';
import type { RGB, ShotLook } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  _p = V();

/** Collects corners. `hot` 0 is the darkest the shot gets and 1 its glowing heart; `out` is 0 on anything solid and runs to 1 at the
    torn edge of a flame; `at` is the place in the noise. Below zero, `hot` means a hole with stars in it. */
class Skin {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly skin: number[] = [];
  corner(p: THREE.Vector3, n: THREE.Vector3, hot: number, out = 0, at = 0) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.skin.push(hot, out, at);
  }
  /** A flat-sided solid. `hot` gives each corner its heat. */
  solid(g: THREE.BufferGeometry, hot: (p: THREE.Vector3) => number, m?: THREE.Matrix4, round = false) {
    const q = g.index ? g.toNonIndexed() : g;
    if (m) q.applyMatrix4(m);
    if (!round) q.computeVertexNormals();
    const p = q.attributes.position,
      n = q.attributes.normal,
      a = V(),
      b = V();
    for (let i = 0; i < p.count; i++) this.corner(a.fromBufferAttribute(p, i), b.fromBufferAttribute(n, i), hot(a));
    return this;
  }
  /** A sheet of flame between two lines, solid along the first and torn along the second. */
  veil(near: THREE.Vector3[], far: THREE.Vector3[], hot = 0.8, shift = 0) {
    const n = V(),
      e = V(),
      N = near.length - 1,
      STEPS = 3;
    for (let i = 0; i < N; i++)
      for (let k = 0; k < STEPS; k++) {
        const q = (j: number, o: number) => V().copy(near[j]).lerp(far[j], o / STEPS),
          a = q(i, k),
          b = q(i + 1, k),
          c = q(i + 1, k + 1),
          d = q(i, k + 1),
          at = (j: number) => shift + (j / N) * 7;
        n.crossVectors(e.subVectors(b, a), V().subVectors(d, a)).normalize();
        const put = (v: THREE.Vector3, j: number, o: number) => this.corner(v, n, hot * (1 - (o / STEPS) * 0.6), Math.max(0.02, o / STEPS), at(j));
        put(a, i, k);
        put(b, i + 1, k);
        put(c, i + 1, k + 1);
        put(a, i, k);
        put(c, i + 1, k + 1);
        put(d, i, k + 1);
      }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 3));
    return g;
  }
}

/** Points along an arc in the plane facing the way it flies. */
const arc = (r: number, from: number, to: number, n: number, z = 0) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return V(Math.cos(a) * r, Math.sin(a) * r, z);
  });

/** The sentinel's: a ball of light hung in the broken wheel the sentinel itself looks out through, with flame streaming off the back. */
const wheel = () => {
  const s = new Skin();
  s.solid(new THREE.IcosahedronGeometry(0.72, 2), () => 1, undefined, true);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    s.solid(new THREE.TorusGeometry(1.12, 0.1, 4, 7, 1.45), () => 0.42, new THREE.Matrix4().makeRotationZ(a));
    s.veil(arc(1.14, a, a + 1.45, 5), arc(0.72, a - 0.55, a + 0.9, 5, -2.5), 0.62, i * 9);
  }
  return s.build();
};
/** The flanker's: a feather of light, four blades round a long point, each torn along its trailing edge. */
const quill = () => {
  const s = new Skin();
  s.solid(new THREE.OctahedronGeometry(1, 0), p => (Math.abs(p.z) > 0.5 ? 1 : 0.6), new THREE.Matrix4().makeScale(0.2, 0.2, 1.25));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785,
      c = Math.cos(a),
      q = Math.sin(a),
      at = (r: number, z: number) => V(c * r, q * r, z);
    s.veil([at(0.06, 0.75), at(0.2, 0.1), at(0.26, -0.45), at(0.2, -0.95)], [at(0.12, 0.6), at(0.62, -0.5), at(0.78, -1.25), at(0.34, -1.75)], 0.95, i * 9);
  }
  return s.build();
};
/** The brute's: a block of black stone like the ends of its arms, alight along every edge. */
const block = () => {
  const s = new Skin(),
    b = 0.62, // half its width, and how far in the corners are cut
    f = 0.44,
    X = [V(1), V(0, 1), V(0, 0, 1)];
  for (let i = 0; i < 3; i++)
    for (const side of [1, -1]) {
      const n = X[i].clone().multiplyScalar(side),
        u = X[(i + 1) % 3].clone().multiplyScalar(side),
        v = X[(i + 2) % 3],
        at = (a: number, c: number, d: number) => V().addScaledVector(n, d).addScaledVector(u, a).addScaledVector(v, c),
        ring = (r: number, d: number) => [at(r, r, d), at(-r, r, d), at(-r, -r, d), at(r, -r, d)],
        outer = ring(f, b),
        inner = ring(f * 0.72, b),
        edge = ring((b + f) / 2, (b + f) / 2);
      // broken, not cut: every corner is knocked a little out of true, and the same corner always the same way
      for (const q of [...outer, ...inner, ...edge]) {
        const k = Math.sign(q.x) * 1.7 + Math.sign(q.y) * 3.1 + Math.sign(q.z) * 5.3;
        q.multiplyScalar(1 + 0.2 * Math.sin(k * 2.3)).add(_p.set(Math.sin(k), Math.sin(k * 1.9), Math.sin(k * 2.7)).multiplyScalar(0.1));
      }
      for (let k = 0; k < 4; k++) {
        const j = (k + 1) % 4;
        for (const [p, h] of [[inner[k], 0], [inner[j], 0], [at(0, 0, b), 0], [outer[k], 0.3], [outer[j], 0.3], [inner[j], 0], [outer[k], 0.3], [inner[j], 0], [inner[k], 0], [edge[k], 1], [edge[j], 1], [outer[j], 0.3], [edge[k], 1], [outer[j], 0.3], [outer[k], 0.3]] as const) s.corner(p, n, h);
      }
    }
  return s.build();
};
/** The Sky Dragon's: a blade bent into a crescent, sharp inside, with fire thrown off its back as it wheels. */
const crescent = () => {
  const s = new Skin(),
    N = 14,
    A = 1.75, // half of how far round it goes
    row = Array.from({ length: N + 1 }, (_, i) => {
      const k = (i / N) * 2 - 1,
        a = k * A,
        w = 0.52 * (1 - k * k) ** 0.8,
        d = V(Math.cos(a), Math.sin(a));
      const z = -1.05 * k * k; // the horns are swept back, so that from beside it still has a shape
      return { in: d.clone().multiplyScalar(1 - w * 0.75).setZ(z), out: d.clone().multiplyScalar(1 + w * 0.4).setZ(z), ridge: d.clone().multiplyScalar(1 - w * 0.1).setZ(z), up: 0.2 * (1 - k * k) ** 0.8, d, k };
    }),
    n = V();
  for (let i = 0; i < N; i++)
    for (const z of [1, -1]) {
      const p = row[i],
        q = row[i + 1],
        a = p.ridge.clone().add(V(0, 0, p.up * z)),
        b = q.ridge.clone().add(V(0, 0, q.up * z));
      n.copy(p.d).multiplyScalar(-0.5).setZ(z).normalize();
      for (const [v, h] of [[p.in, 1], [q.in, 1], [b, 0.72], [p.in, 1], [b, 0.72], [a, 0.72]] as const) s.corner(v, n, h);
      n.copy(p.d).multiplyScalar(0.5).setZ(z).normalize();
      for (const [v, h] of [[a, 0.72], [b, 0.72], [q.out, 0.5], [a, 0.72], [q.out, 0.5], [p.out, 0.5]] as const) s.corner(v, n, h);
    }
  // swept back round the way it turns, and away behind
  const back = row.map(r => r.out.clone().multiplyScalar(0.98)),
    far = row.map(r => r.d.clone().applyAxisAngle(V(0, 0, 1), -0.5).multiplyScalar(1.4 + 0.3 * (1 - r.k * r.k)).setZ(r.out.z - 0.9));
  s.veil(back, far, 0.85);
  return s.build();
};
/** The Titan's heart throws these: a crown of thorns round a hole with stars in it. */
const hole = () => {
  const s = new Skin(),
    N = 24;
  s.solid(new THREE.TorusGeometry(1, 0.1, 4, N), () => 0.95);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    s.solid(new THREE.ConeGeometry(0.14, i % 2 ? 0.42 : 0.72, 4), p => 0.35 + 0.5 * Math.max(0, 1.3 - p.length()), new THREE.Matrix4().makeRotationZ(a - Math.PI / 2 - 0.35).setPosition(Math.cos(a) * 1.28, Math.sin(a) * 1.28, 0));
  }
  s.veil(arc(1.02, 0, TAU, N), arc(0.72, -0.5, TAU - 0.5, N, -1.5), 0.75);
  const rim = arc(0.97, 0, TAU, N),
    n = V(0, 0, 1);
  for (let i = 0; i < N; i++) for (const p of [V(), rim[i], rim[i + 1]]) s.corner(p, n, -1, 0, p.length());
  return s.build();
};
/** The anchors': a caltrop cut from crystal, four spikes that all point different ways. */
const caltrop = () => {
  const s = new Skin(),
    up = V(0, 1, 0);
  for (const d of [V(1, 1, 1), V(-1, -1, 1), V(-1, 1, -1), V(1, -1, -1)]) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).setPosition(d.clone().multiplyScalar(0.62));
    s.solid(new THREE.ConeGeometry(0.27, 1.35, 4), p => 1.05 - p.length() * 0.55, m);
  }
  s.solid(new THREE.OctahedronGeometry(0.4, 0), () => 1);
  return s.build();
};

export const SHOTS: Record<
  ShotLook,
  { geo: () => THREE.BufferGeometry; mat?: () => THREE.Material; tint: RGB; size: RGB; move: 'fly' | 'roll' | 'tumble'; spin: number; trail: string; rate: number }
> = {
  orb: { geo: wheel, tint: [3.3, 0.9, 0.22], size: [1.35, 1.35, 1.35], move: 'roll', spin: 7, trail: 'glow', rate: 40 },
  needle: { geo: quill, tint: [3.2, 0.4, 1.5], size: [1.35, 1.35, 2], move: 'roll', spin: 5, trail: 'line', rate: 34 },
  slug: { geo: block, tint: [3.1, 0.42, 0.1], size: [2.2, 2.2, 2.2], move: 'tumble', spin: 5, trail: 'smoke', rate: 34 },
  fang: { geo: crescent, tint: [3.1, 1.45, 0.4], size: [2.1, 2.1, 2.1], move: 'roll', spin: 11, trail: 'fling', rate: 45 },
  disc: { geo: hole, tint: [1.7, 0.85, 4.1], size: [1.75, 1.75, 1.75], move: 'fly', spin: 0, trail: 'rings', rate: 26 },
  shard: { geo: caltrop, tint: [3.3, 2.2, 0.5], size: [1.35, 1.35, 1.35], move: 'tumble', spin: 3.4, trail: 'drip', rate: 34 },
  // the Ninetail's: little foxes of fire, running flat out. Yours are cold light, and these are embers
  kit: { geo: KIT, mat: kitMaterial, tint: [3, 1.35, 0.3], size: [2.9, 2.9, 2.9], move: 'fly', spin: 0, trail: 'embers', rate: 26 },
};

export const shotMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: TIME },
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute vec3 aSkin;
      varying vec3 vN,vV,vC,vS,vP;
      void main(){
        vC=instanceColor;
        vS=aSkin;
        vP=position;
        vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
        vN=normalMatrix*mat3(instanceMatrix)*normal;
        vV=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vN,vV,vC,vS,vP;
      float hash(vec2 p){ p=fract(p*vec2(.3183,.3679)+.1); p*=17.; return fract(p.x*p.y*(p.x+p.y)); }
      float vn(vec2 x){
        vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.);
        if(vS.x<0.){
          // a hole with stars in it, burning inward from the rim
          vec2 g=vP.xy*5., c=floor(g);
          float h=hash(c+3.), star=step(.6,h)*smoothstep(.34,.05,length(fract(g)-.5+vec2(h-.8,.3-h*.4)))*(.6+.4*sin(uTime*9.+h*40.));
          float rim=smoothstep(.62,1.,vS.z+(vn(vP.xy*4.+uTime*2.)-.5)*.35);
          gl_FragColor=vec4(vec3(.012,.006,.04)+vC*rim*.5+vec3(1.5,1.4,2.1)*star*(1.-rim),.93);
          return;
        }
        if(vS.y>.01){
          // the skirt: tongues run outward along it and tear off at its edge
          float n=vn(vec2(vS.z*1.6,vS.y*2.6-uTime*9.+vS.z))*.6+vn(vec2(vS.z*4.2,vS.y*5.-uTime*15.))*.4;
          float body=smoothstep(0.,.3,1.02-vS.y*.72-n*(.32+vS.y*.75));
          float heat=body*clamp(1.25-vS.y*1.1-n*.4,0.,1.);
          vec3 c=mix(vC*vec3(.1,.05,.07),vC*vec3(.5,.34,.42),smoothstep(.05,.45,heat));
          c=mix(c,vC*.6+.35,smoothstep(.62,1.,heat*vS.x*1.25));
          float a=body*mix(.4,.85,heat);
          if(a<.01) discard;
          gl_FragColor=vec4(c*a,a);
          return;
        }
        // the solid part: dark at its edges and white where it is hottest
        float boil=vn(vP.xy*3.4+vec2(vP.z*3.,-uTime*5.))-.5;
        float heat=clamp(vS.x*(.55+.6*f)+boil*.5*vS.x,0.,1.2);
        // whatever is dark is stone, and splits along glowing cracks
        vec2 k=vP.xy*2.3+vP.z*vec2(1.7,-2.1);
        heat=max(heat,smoothstep(.075,.0,abs(vn(k)-.5))*(1.-smoothstep(.0,.6,vS.x))*(.6+.2*sin(uTime*11.+vP.x*5.)));
        vec3 c=mix(vC*vec3(.03,.02,.03)+vec3(.05,.035,.075)*(.3+f*1.5),vC*.62,smoothstep(.12,.6,heat));
        c=mix(c,vC*.62+vec3(.7,.75,.6),smoothstep(.72,1.1,heat));
        gl_FragColor=vec4(c,1.);
      }`,
  });

const _x = V(),
  _y = V(),
  _z = V();
/** A shot's own axes: z the way it flies, x level, y up. */
const frame = (v: THREE.Vector3) => {
  _z.copy(v).normalize();
  _x.set(_z.z, 0, -_z.x);
  if (_x.lengthSq() < 1e-6) _x.set(1, 0, 0);
  _x.normalize();
  _y.crossVectors(_z, _x);
};
/** The line of light behind one shot. It is worked out from how the shot flies, so nothing has to be remembered. `t` is its age. */
export const trail = (r: Ribbons, look: ShotLook, p: THREE.Vector3, v: THREE.Vector3, t: number, c: RGB) => {
  const L = SHOTS[look],
    speed = v.length();
  if (look === 'slug' || speed < 1) return;
  frame(v);
  if (look === 'kit') {
    for (const s of [-1, 0, 1]) brush(r, _p.copy(p).addScaledVector(_z, -2.4).addScaledVector(_y, 0.3), _z, Math.min(9 - Math.abs(s), t * speed * 0.6), 0.95, s * 1.1, t + s, [c[0] * 0.6, c[1] * 0.45, c[2] * 0.5], 0.9);
    return;
  }
  const line = (n: number, long: number, wide: number, hot: number, solid: number, off: (back: number, k: number) => [number, number]) => {
    long = Math.min(long, t * speed * 0.9);
    r.start(1.4);
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        [a, b] = off(k * long, k);
      _p.copy(p).addScaledVector(_z, -k * long).addScaledVector(_x, a).addScaledVector(_y, b);
      r.to(_p.x, _p.y, _p.z, wide * (1 - k * 0.7), c[0] * 0.62, c[1] * 0.62, c[2] * 0.62, hot * (1 - k), solid * (1 - k * 0.8));
    }
    r.end();
  };
  if (look === 'fang')
    // one from each tip, wound into a pair of coils by the way it wheels
    for (const s of [1.75, -1.75])
      line(13, 13, 0.34, 0.8, 0.95, back => {
        const a = (t - back / speed) * L.spin + s,
          R = L.size[0] * (1 - back * 0.03);
        return [Math.cos(a) * R, Math.sin(a) * R];
      });
  else if (look === 'needle') line(4, 15, 0.26, 0.95, 1, () => [0, 0]);
  else if (look === 'orb') line(8, 10, 0.75, 0.5, 0.75, (b, k) => [Math.sin(b * 0.9 - t * 26) * 0.55 * k, Math.cos(b * 0.8 - t * 23) * 0.55 * k]);
  else if (look === 'shard')
    for (const s of [0, TAU / 3, (TAU * 2) / 3]) line(6, 8, 0.16, 0.6, 0.85, (b, k) => [Math.cos(s + t * 3.4 - b * 0.25) * (1 - k * 0.6), Math.sin(s + t * 3.4 - b * 0.25) * (1 - k * 0.6)]);
  else {
    // rings it has left behind, each a little wider and fainter
    for (let q = 1; q <= 3; q++) {
      const back = q * 3.4 - ((t * speed) % 3.4);
      if (back < 0.8 || back > t * speed) continue;
      const k = back / 10.5,
        R = L.size[0] * (0.92 + k * 0.5);
      r.start(1);
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20) * TAU;
        _p.copy(p).addScaledVector(_z, -back).addScaledVector(_x, Math.cos(a) * R).addScaledVector(_y, Math.sin(a) * R);
        r.to(_p.x, _p.y, _p.z, 0.2, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 0.4 * (1 - k), 0.85 * (1 - k));
      }
      r.end();
    }
  }
};

/** What comes loose from a shot as it flies, one piece at a time. */
export const shed = (fx: VFXPool, look: ShotLook, p: THREE.Vector3, v: THREE.Vector3, t: number, r: number, g: number, b: number) => {
  const { x, y, z } = p,
    L = SHOTS[look];
  if (L.trail === 'smoke') {
    // dark smoke rolling off it, and hot grit
    if (Math.random() < 0.45) fx.fire.add(x, y, z, v.x * 0.15 + rand(-2, 2), rand(1, 4), v.z * 0.15 + rand(-2, 2), rand(0.5, 0.9), 1.1, rand(1.9, 2.8), Math.random() < 0.3 ? 0.7 : 0.14);
    else fx.spark(x, y, z, v.x * 0.3 + rand(-5, 5), rand(-6, 3), v.z * 0.3 + rand(-5, 5), rand(0.3, 0.7), 0.17, r, g, b, 20, 1);
  } else if (L.trail === 'fling') {
    // off the two tips as it wheels
    frame(v);
    const a = t * L.spin + (Math.random() < 0.5 ? 1.75 : -1.75),
      c = Math.cos(a),
      s = Math.sin(a);
    _p.copy(_x).multiplyScalar(c).addScaledVector(_y, s);
    fx.spark(x + _p.x * 2, y + _p.y * 2, z + _p.z * 2, _p.x * 11 + v.x * 0.2, _p.y * 11 + v.y * 0.2, _p.z * 11 + v.z * 0.2, rand(0.3, 0.55), 0.13, r, g, b, 6, 2);
  } else if (L.trail === 'rings') {
    frame(v);
    const a = rand(TAU);
    _p.copy(_x).multiplyScalar(Math.cos(a)).addScaledVector(_y, Math.sin(a));
    fx.spark(x + _p.x * 2.2, y + _p.y * 2.2, z + _p.z * 2.2, _p.x * 3, _p.y * 3, _p.z * 3, 0.45, 0.09, r, g, b, 0, 0);
  } else if (L.trail === 'embers') fx.spark(x + rand(-1, 1), y + rand(-1.6, 0), z + rand(-1, 1), v.x * 0.1, rand(-2, 1), v.z * 0.1, rand(0.3, 0.7), rand(0.1, 0.2), r, g, b, 8, 1);
  else if (L.trail === 'drip') fx.spark(x + rand(-0.8, 0.8), y + rand(-0.8, 0.8), z + rand(-0.8, 0.8), 0, 0, 0, rand(0.5, 0.9), 0.1, r, g, b, 26, 0.5);
  else if (L.trail === 'line') fx.spark(x, y, z, v.x * 0.5 + rand(-1, 1), v.y * 0.5 + rand(-1, 1), v.z * 0.5 + rand(-1, 1), 0.3, 0.07, r, g, b, 0, 0);
  else fx.spark(x + rand(-0.5, 0.5), y + rand(-0.5, 0.5), z + rand(-0.5, 0.5), v.x * 0.12 + rand(-3, 3), rand(-3, 3), v.z * 0.12 + rand(-3, 3), rand(0.25, 0.5), rand(0.12, 0.22), r, g, b, 0, 2);
};

/** Where a shot ends against rock or a hull. Each comes apart as what it was. */
export const spend = (fx: VFXPool, look: ShotLook, { x, y, z }: THREE.Vector3, r: number, g: number, b: number) => {
  const flames = (n: number, v: number, big: number, heat: number) => {
    for (let i = 0; i < n; i++) fx.fire.add(x, y, z, rand(-v, v), rand(-v * 0.4, v), rand(-v, v), rand(0.25, 0.5), 0.6, rand(0.7, 1) * big, heat);
  };
  if (look === 'kit') {
    flames(2, 8, 1.6, 1);
    for (let i = 0; i < 12; i++) fx.spark(x, y, z, rand(-16, 16), rand(-6, 16), rand(-16, 16), rand(0.3, 0.7), rand(0.12, 0.26), r, g, b, 14, 2);
  } else if (look === 'fang') flames(5, 16, 2.4, 1.05);
  else if (look === 'orb') flames(3, 8, 1.8, 1);
  else if (look === 'slug') {
    flames(4, 9, 2.8, 0.35);
    for (let i = 0; i < 7; i++) fx.shard(x, y, z, rand(-16, 16), rand(2, 18), rand(-16, 16), rand(0.7, 1.2), rand(0.3, 0.8), 0.07, 0.05, 0.08);
  } else if (look === 'shard') for (let i = 0; i < 8; i++) fx.shard(x, y, z, rand(-14, 14), rand(-4, 14), rand(-14, 14), rand(0.5, 1), rand(0.2, 0.5), 0.9, 0.6, 0.15);
  else if (look === 'disc')
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      fx.spark(x, y, z, Math.cos(a) * 24, rand(-2, 2), Math.sin(a) * 24, 0.4, 0.16, r, g, b, 0, 2);
    }
  else for (let i = 0; i < 6; i++) fx.spark(x, y, z, rand(-20, 20), rand(-20, 20), rand(-20, 20), 0.25, 0.1, r, g, b, 0, 3);
};
