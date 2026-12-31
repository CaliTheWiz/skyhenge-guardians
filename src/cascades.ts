/* SKYHENGE GUARDIANS / cascades.ts
   Running water on the awake world: springs that come up between rocks high in the hills, find their own way down as water would, and fall wherever the ground does, into
   the sea. What falls is white and hangs in threads, what runs is clear, and there is spray where it lands. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { GLOBE } from './globe';
import { grain } from './grain';
import { footing, upright } from './scatter';
import { GL_LIGHT, lie } from './soil';
import type { Globe } from './globe';
import type { Making } from './making';
import type { Spot } from './scatter';
import type { Chart } from './soil';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  MANY = 18,
  /** Metres from one row of the water to the next, and corners across it. */
  STEP = 2.6,
  ACROSS = 7;

export class Cascades {
  /** Where each comes up, and where it comes down. */
  readonly drops: { readonly top: THREE.Vector3; readonly foot: THREE.Vector3 }[] = [];
  /** The rocks that a spring comes up between, for tors.ts. */
  readonly rocks: Spot[] = [];
  /** Where water runs: the way there, and how wide it is. */
  private readonly beds: { readonly n: THREE.Vector3; readonly wide: number }[] = [];
  /** Whether a spot is in the water, or within so many metres of it. */
  at(n: THREE.Vector3, pad: number) {
    return this.beds.some(b => b.n.distanceToSquared(n) < ((b.wide + pad) / GLOBE.R) ** 2);
  }
  *raise(root: THREE.Object3D, globe: Globe, chart: Chart, light: Record<string, THREE.IUniform>): Making<void> {
    const r = seeded(77),
      p = V(),
      off = V(),
      go = V(),
      pos: number[] = [],
      fall: number[] = [],
      idx: number[] = [],
      puffs: number[] = [];
    for (let tries = 0; tries < 6000 && this.drops.length < MANY; tries++) {
      if (tries % 60 === 59) yield;
      const z = r() * 2 - 1,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z);
      p.set(Math.cos(a) * k, Math.sin(a) * k, z);
      const top = globe.height(p);
      if (top < 32 || top > 92 || this.drops.some(d => d.top.angleTo(p) < 0.24) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 40) continue;
      // downhill from there, a step at a time, with some of the way it was going already
      const way: THREE.Vector3[] = [p.clone()],
        n = p.clone();
      let h = top,
        wet = false;
      go.set(0, 0, 0);
      for (let i = 0; i < 110 && !wet; i++) {
        lie(globe, n, off, 0.009);
        go.multiplyScalar(0.72).add(off.addScaledVector(n, -off.dot(n)));
        go.addScaledVector(n, -go.dot(n));
        if (go.lengthSq() < 1e-5) break;
        n.addScaledVector(go.normalize(), STEP / GLOBE.R).normalize();
        const now = globe.height(n);
        if (now > h + 0.35 || globe.mouths.some(m => m.n.angleTo(n) * GLOBE.R < m.r * 1.25)) break;
        h = Math.min(h, now);
        way.push(n.clone());
        wet = h < GLOBE.sea - 1.2;
      }
      // it has to come to the sea, and by way of somewhere steep
      if (!wet || way.length < 14 || (top - GLOBE.sea) / (way.length * STEP) < 0.42) continue;
      this.lay(globe, chart, way, r, pos, fall, idx, puffs);
      yield;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('own', new THREE.Float32BufferAttribute(fall, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, water(light));
    m.renderOrder = 1;
    m.frustumCulled = false;
    root.add(m);
    const quad = new THREE.InstancedBufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(puffs), 4));
    quad.instanceCount = puffs.length / 4;
    const s = new THREE.Mesh(quad, spray(light));
    s.renderOrder = 2;
    s.frustumCulled = false;
    root.add(s);
  }
  /** One of them, over the ground it runs down. */
  private lay(globe: Globe, chart: Chart, way: readonly THREE.Vector3[], r: () => number, pos: number[], fall: number[], idx: number[], puffs: number[]) {
    const from = pos.length / 3,
      last = way.length - 1,
      id = r(),
      full = 4.2 + 3.4 * r(),
      at = way.map(n => footing(globe, n)),
      off = way.map((_, i) => globe.out(at[i], V()).normalize());
    // water does not follow every bump: it is as smooth as what it runs over
    for (let k = 0; k < 2; k++)
      for (const l of [at, off]) {
        const was = l.map(v => v.clone());
        for (let i = 1; i < last; i++) l[i].addScaledVector(was[i], 1).add(was[i - 1]).add(was[i + 1]).multiplyScalar(0.25);
      }
    let secs = 0,
      speed = 2;
    for (let i = 0; i <= last; i++) {
      const up = way[i],
        ahead = V().subVectors(at[Math.min(last, i + 1)], at[Math.max(0, i - 1)]),
        far = ahead.length() || 1,
        steep = clamp(-ahead.dot(up) / far, 0, 1),
        side = V().crossVectors(ahead.divideScalar(far), off[i].normalize()).normalize(),
        wide = full * (0.35 + 0.65 * smooth(0, 9, i)) * (1 + 0.12 * Math.sin(i * 0.9 + id * 40)),
        white = smooth(0.35, 0.75, steep);
      speed += (3 + 24 * steep - speed) * 0.3;
      secs += STEP / speed;
      for (let m = 0; m < ACROSS; m++) {
        const s = (m / (ACROSS - 1)) * 2 - 1,
          // its edges go into the ground, so its banks are wherever that comes up
          high = (0.55 + 1.5 * white) * (1 - s * s) - 0.55 * s * s + 0.35,
          q = V().copy(at[i]).addScaledVector(side, s * wide).addScaledVector(off[i], high);
        // over a hump beside it, never under
        const d = globe.depth(q);
        if (d < high * 0.8) q.addScaledVector(off[i], clamp(high * 0.8 - d, 0, 3));
        pos.push(q.x, q.y, q.z);
        fall.push(s, secs, white, i < 3 ? i / 3 : i > last - 3 ? (last - i) / 3 : 1);
      }
      if (i) for (let m = 0; m + 1 < ACROSS; m++) idx.push(...[0, ACROSS, 1, 1, ACROSS, ACROSS + 1].map(c => from + (i - 1) * ACROSS + m + c));
      if (i % 2) {
        this.beds.push({ n: up, wide });
        chart.mark(1, up, wide + 5.5, 0.5);
      }
      // spray where it goes from steep to level
      if (i % 3 === 1 && white > 0.5) puffs.push(at[i].x, at[i].y, at[i].z, r() * 0.5);
    }
    const sea = way.findIndex(n => globe.height(n) < GLOBE.sea),
      foot = way[sea < 0 ? last : sea];
    chart.mark(0, foot, full * 1.7 + 7, 0.9);
    for (let i = 0; i < 9; i++) {
      const q = foot.clone().multiplyScalar(GLOBE.R + GLOBE.sea + 0.5);
      q.add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(full * 1.4));
      puffs.push(q.x, q.y, q.z, 0.5 + r() * 0.5);
    }
    this.drops.push({ top: at[0].clone(), foot: foot.clone().multiplyScalar(GLOBE.R + GLOBE.sea) });
    // the rocks it comes out from under, and a few along its banks
    const x = V().crossVectors(V().subVectors(at[3], at[0]).normalize(), way[0]).normalize(),
      back = V().crossVectors(x, way[0]);
    const put = (i: number, s: number, b: number, size: number, sink: number) => {
      const n = way[i].clone().addScaledVector(x, s / GLOBE.R).addScaledVector(back, b / GLOBE.R).normalize(),
        o = V();
      lie(globe, n, o);
      this.rocks.push({ at: footing(globe, n).addScaledVector(n, -size * sink), turn: upright(n, r() * TAU, o, 0.6), size, a: 0, b: r(), sore: -1 });
    };
    const w = back.dot(V().subVectors(at[0], at[3])) > 0 ? 1 : -1;
    put(0, 0, w * 3.4, 5 + 2 * r(), 0.16);
    put(0, 4.6, w * 0.5, 3.4 + 2 * r(), 0.2);
    put(0, -4.4, w * 0.8, 3.8 + 2 * r(), 0.2);
    for (let i = 4; i < last - 2; i += 4 + ((r() * 4) | 0)) put(i, (r() < 0.5 ? -1 : 1) * (full * 1.05 + 1 + r() * 1.5), 0, 1.6 + 2.2 * r(), 0.3);
  }
}
const water = (light: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    uniforms: light,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // `own`: how far to the side, seconds since the spring, how far it falls rather than runs, and whether it is there at all
    vertexShader: 'attribute vec4 own; varying vec4 vO; varying vec3 vP, vW; void main(){ vO = own; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec4 vO; varying vec3 vP, vW; uniform sampler2D uSwash; ${GL_LIGHT}
      void main(){
        // the pattern is laid out by how long the water has been on its way, so it stretches where that falls
        float t = vO.y - uTime, u = vO.x * .5 + .5, far = length(vW - cameraPosition), near = smoothstep(90., 20., far); vec3 up = normalize(vP), d = (vW - cameraPosition) / far;
        vec4 A = texture2D(uSwash, vec2(u * .55 + .21, t * .34)), B = texture2D(uSwash, vec2(u * 1.35 + .67, t * .71)), C = texture2D(uSwash, vec2(u * .9 - .3, t * .22));
        float n = A.r * .5 + B.r * .5; if (near > 0.) n = mix(n, n * .6 + texture2D(uSwash, vec2(u * 3.1, t * 1.3)).r * .4, near);
        float s = dot(up, uSun), day = smoothstep(-.25, .25, s), edge = smoothstep(1., .72, abs(vO.x) + (B.r - .5) * .45), foam = max(smoothstep(.36, .62, n) * vO.z, smoothstep(.42, .75, C.g + (n - .5) * .6 + .25 * vO.z) * .75);
        vec3 tilt = normalize(up + vec3(A.b - .5, B.a - .5, A.a - .5) * 1.1); float skim = .04 + .6 * pow(1. - max(dot(-d, tilt), 0.), 4.), gleam = pow(max(dot(reflect(d, tilt), uSun), 0.), 60.) * day;
        vec3 clear = mix(vec3(.02, .17, .20), vec3(.05, .34, .36), n) * (.25 + .95 * day) + vec3(.35, .42, .85) * skim * (.2 + .8 * day) + vec3(3.2, 2.2, 1.2) * gleam;
        vec3 white = mix(vec3(.42, .62, .74), vec3(1.12, 1.10, 1.08), smoothstep(.34, .66, n)) * mix(vec3(.15, .20, .42), vec3(1.), day) + vec3(.35, .22, .10) * day * pow(B.r, 4.);
        white += vec3(.12, .55, .70) * (1. - day) * .35 * n + vec3(.4, 1.2, 1.6) * max(smoothstep(170., 30., length(vW - uWaker)), sung(vW)) * foam * .28;
        float a = edge * vO.w * mix(mix(.62, .92, foam), mix(.30, 1., smoothstep(.34, .56, n)), vO.z);
        gl_FragColor = vec4(aired(mix(clear, white, max(foam, vO.z * .55)), vW, 0.), a * (.25 + .75 * smoothstep(3., 14., far))); }`,
  });
const spray = (light: Record<string, THREE.IUniform>) =>
  new THREE.ShaderMaterial({
    uniforms: { ...light, uPuff: { value: grain('puff') } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 at; varying vec2 v; varying vec3 vA, vW, vP; uniform float uTime; uniform vec3 uHome;
      void main(){
        // those with a number over a half are at the foot and burst outward, the others come off the water on its way down
        float foot = step(.5, at.w), seed = fract(at.w * 2.), t = fract(uTime * (.15 + seed * .10) + seed * 7.3), a = seed * 43.; vec3 up = normalize(at.xyz), x = normalize(cross(abs(up.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.), up)), z = cross(x, up);
        vec3 p = at.xyz + (x * cos(a) + z * sin(a)) * mix(.6 + t * 2., 1. + seed * 3. + (1. - (1. - t) * (1. - t)) * 10., foot) + up * mix(1. + t * 5., 1. + t * (5. + seed * 8.), foot);
        float far = length(p + uHome - cameraPosition), k = smoothstep(0., .18, t) * smoothstep(1., .4, t) * mix(.11, .40, foot) * smoothstep(5., 22., far) * smoothstep(900., 500., far);
        v = position.xy; vA = vec3(k, seed, 0.); vP = p; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vec4 m = viewMatrix * w; m.xy += position.xy * mix(2.2 + t * 4., 3.2 + t * 7., foot); gl_Position = k > .002 ? projectionMatrix * m : vec4(2., 2., 2., 1.); }`,
    fragmentShader: /* glsl */ `
      varying vec2 v; varying vec3 vA, vW, vP; uniform sampler2D uPuff; ${GL_LIGHT}
      void main(){ vec4 k = texture2D(uPuff, v * .17 + vec2(vA.y * 7., vA.y * 3.3)); float g = max(1. - length(v) - (1. - k.b) * .42, 0.) * 1.35, day = smoothstep(-.25, .25, dot(normalize(vP), uSun));
        gl_FragColor = vec4(aired(mix(vec3(.16, .22, .42), vec3(1.05, .98, .98), day) * (.86 + (k.g - .5) * .5), vW, 0.), min(g * (.5 + g * .9), 1.) * vA.x * 1.35); }`,
  });
