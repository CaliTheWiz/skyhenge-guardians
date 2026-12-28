/* SKYHENGE GUARDIANS / cuts.ts
   The Shard's gun and bomb, to look at. Its shots never cross the space between: a slit opens at the nose and another, the same
   way up, on whatever is aimed at, and a black blade is through it before either has closed. The bomb is one cut across the
   whole sky ahead, open for a moment on the dark behind it. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, smooth } from './config';
import { TIME } from './textures';
import type { Salvo } from './salvo';

const BLADES = 24,
  DUR = 0.13,
  AHEAD = new THREE.Vector3(0, 0, 1),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3();

/** A chunk of the ship: black stone, long and crooked, with split light down every edge. */
const chunk = () => {
  const pts = [[0.1, 0.06, 1.15], [0.46, -0.05, 0.1], [0.05, 0.34, -0.1], [-0.4, 0.08, 0.25], [-0.08, -0.3, 0], [0.12, 0.02, -0.95]].map(p => new THREE.Vector3(...p)),
    at: number[] = [],
    lit: number[] = [],
    edge: number[] = [],
    put = (p: THREE.Vector3, c: readonly number[], e: number) => (at.push(p.x, p.y, p.z), lit.push(...c), edge.push(e)),
    ENDS = [[1.9, 0.25, 1.1], [0.2, 1.5, 1.9], [0.75, 0.45, 2.1]] as const,
    STONE = [0.035, 0.03, 0.05];
  for (const end of [0, 5])
    for (let i = 1; i < 5; i++) {
      const [a, b, c] = [pts[end], pts[i], pts[(i % 4) + 1]],
        m = a.clone().add(b).add(c).divideScalar(3),
        inn = [a, b, c].map(p => p.clone().lerp(m, 0.2)),
        hue = ENDS[(i + end) % 3];
      for (const p of inn) put(p, STONE, 0);
      [a, b, c].forEach((p, j) => {
        const q = [a, b, c][(j + 1) % 3];
        put(p, hue, 1), put(q, hue, 1), put(inn[j], hue, 1);
        put(q, hue, 1), put(inn[(j + 1) % 3], hue, 1), put(inn[j], hue, 1);
      });
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(lit, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  return g;
};

interface Blade {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  far: number;
  big: number;
  t: number;
  roll: number;
}
export class Cuts {
  /** Dressed as the fox its light has the colours of the tails. */
  fox = false;
  private readonly links: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly blades: Blade[] = Array.from({ length: BLADES }, () => ({ p: new THREE.Vector3(), d: new THREE.Vector3(), far: 1, big: 1, t: 9, roll: 0 }));
  private next = 0;
  private readonly gap: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private age = 9;

  constructor(
    scene: THREE.Scene,
    private readonly salvo: Salvo,
  ) {
    const mat = new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide, vertexColors: true });
    // the light on a blade's edges is its own, or the colour it is lent
    mat.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute float aEdge;\n' + sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(mix(color, instanceColor.r + instanceColor.g + instanceColor.b > 0. ? instanceColor : color, aEdge), 1.);');
    };
    this.links = new THREE.InstancedMesh(chunk(), mat, BLADES);
    this.links.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(BLADES * 3), 3);
    this.links.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.links.frustumCulled = false;
    this.links.visible = false;
    this.gap = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { uTime: TIME, uOpen: { value: 0 }, uIn: { value: 0 }, uFox: { value: 0 } },
        transparent: true,
        depthWrite: false,
        depthTest: false, // nothing stands in its way, and it has to look it
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uOpen, uIn, uFox;
          varying vec2 vP;
          float h1(float n){ return fract(sin(n * 91.7) * 4375.85); }
          float jag(float x){ float i = floor(x), f = x - i; return mix(h1(i), h1(i + 1.), f); }
          void main(){
            float x = vP.x, run = smoothstep(uIn * 1.15, uIn * 1.15 - .15, abs(x)); // it runs out both ways from the middle
            float edge = (1. - x * x) * (.55 + .45 * jag(x * 13. + (vP.y > 0. ? 40. : 0.))) * uOpen;
            float d = (edge - abs(vP.y));
            float thin = sqrt(max(0., 1. - x * x)), w = fwidth(vP.y) * 1.1 + .012;
            float inside = smoothstep(0., w, d);
            // on the other side: the dark, with stars in it
            vec2 g = vec2(x * 60., vP.y * 5.), c = floor(g);
            float s = step(.86, h1(c.x + c.y * 57.)) * smoothstep(.4, .0, length(fract(g) - .5)) * (.6 + .4 * sin(uTime * 8. + c.x));
            vec3 deep = mix(vec3(.03, .015, .09), vec3(.10, .02, .16), .5 + .5 * sin(x * 5. + uTime * 2.)) + s * vec3(1.2, 1.1, 1.5);
            // white at the lip, coming apart above and below it
            float lip = exp(-abs(d) / (w * 1.2)), out1 = exp(-abs(d + w * 3.) / (w * 1.6));
            vec3 hue = vP.y > 0. ? mix(vec3(.08, 1.15, 1.65), vec3(.1, 1.4, 1.8), uFox) : mix(vec3(1.7, .18, .9), vec3(2., .25, 1.2), uFox);
            float a = inside * .94;
            gl_FragColor = vec4((deep * a + vec3(1.35, 1.25, 1.5) * lip + hue * out1 * .7) * run * smoothstep(0., .45, thin), clamp(a + lip * .6 + out1 * .25, 0., 1.) * run * smoothstep(0., .45, thin));
          }`,
      }),
    );
    this.gap.frustumCulled = false;
    this.gap.visible = false;
    this.gap.renderOrder = 6;
    scene.add(this.links, this.gap);
  }
  clear() {
    this.age = 9;
    for (const b of this.blades) b.t = 9;
    this.links.visible = this.gap.visible = false;
  }
  /** One shot: a slit at `from`, its twin on `to`, and a blade through that. `r` is how big the thing hit is and `eye` who is looking. */
  cut(from: THREE.Vector3, to: THREE.Vector3, r: number, eye: THREE.Vector3) {
    // across the view, at any slant, and a little toward you or away: end on, there would be nothing to see
    _w.subVectors(to, eye).normalize();
    _u.set(_w.z, 0, -_w.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _u.normalize();
    _s.crossVectors(_w, _u);
    const a = rand(TAU),
      b = this.blades[this.next++ % BLADES];
    b.d.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_s, Math.sin(a)).addScaledVector(_w, rand(-0.45, 0.45)).normalize();
    _p.set(rand(-0.5, 0.5), rand(-0.5, 0.5), rand(-0.5, 0.5)).multiplyScalar(r).add(to);
    b.p.copy(_p);
    // bigger the further off it is, up to a point, so that it can be seen to land
    const near = clamp(to.distanceTo(eye) / 45, 0.7, 1.7);
    b.far = (3.6 + r * 1.5) * near;
    b.big = clamp(1.5 + r * 0.35, 1.7, 3.4) * near;
    b.roll = rand(TAU);
    b.t = 0;
    _s.crossVectors(b.d, _w).normalize();
    // they outlast the next shot or two, so that whatever is held in the sights is soon crossed with them
    this.salvo.slit(_p, b.d, _s, b.far * 1.45, 0.3 * near, 0.3);
    this.salvo.slit(from, b.d, _s, 1.9, 0.13, 0.1);
    return b.d;
  }
  /** The sky is cut from side to side, `far` ahead, along `d`. */
  split(at: THREE.Vector3, d: THREE.Vector3, facing: THREE.Vector3, far: number, tall: number) {
    this.age = 0;
    const g = this.gap;
    g.position.copy(at);
    _s.crossVectors(facing, d).normalize();
    g.quaternion.setFromRotationMatrix(_m.makeBasis(d, _s, _w.crossVectors(d, _s)));
    g.scale.set(far, tall, 1);
    g.material.uniforms.uFox.value = this.fox ? 1 : 0;
  }
  update(dt: number) {
    let any = false;
    const m = this.links,
      c = m.instanceColor!;
    this.blades.forEach((b, i) => {
      b.t += dt;
      const live = b.t < DUR;
      any ||= live;
      const k = clamp(b.t / DUR, 0, 1);
      _q.setFromUnitVectors(AHEAD, b.d).multiply(_r.setFromAxisAngle(AHEAD, b.roll + k * 5));
      _p.copy(b.p).addScaledVector(b.d, lerp(-1, 1, 1 - (1 - k) ** 1.6) * b.far);
      const big = live ? b.big * Math.sin(Math.PI * clamp(k * 0.92 + 0.08, 0, 1)) ** 0.5 : 0;
      _m.compose(_p, _q, _s.set(big * 0.8, big * 0.8, big * 1.7)).toArray(m.instanceMatrix.array, i * 16);
      this.fox ? (i % 2 ? c.setXYZ(i, 0.15, 1.5, 2.1) : c.setXYZ(i, 2.2, 0.3, 1.3)) : c.setXYZ(i, 0, 0, 0);
    });
    m.visible = any;
    if (any) m.instanceMatrix.needsUpdate = c.needsUpdate = true;
    this.age += dt;
    const u = this.gap.material.uniforms,
      t = this.age;
    this.gap.visible = t < 0.85;
    u.uIn.value = smooth(0, 0.1, t);
    u.uOpen.value = 0.03 + 0.97 * smooth(0.1, 0.2, t) * (1 - smooth(0.5, 0.78, t));
  }
}
