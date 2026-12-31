/* SKYHENGE GUARDIANS / garden.ts
   What makes the awake world a living one: woods with trees as tall as towers, water that falls from the hills, birds in flocks over them, and seeds that glow and drift in
   the air wherever a ship is. The graphics card moves all of it, so that it costs the game nothing. The light on all of that world is here too. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { GL_BLIGHT } from './blight';
import { GLOBE } from './globe';
import { stand } from './henges';
import { TOUCH_DEVICE } from './touch';
import type { Globe } from './globe';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How thick the woods are somewhere, from below nothing to about 3: the same for the trees that stand there and for the ground under them. */
export const wooded = {
  at: ({ x, y, z }: THREE.Vector3) => Math.sin(x * 6 + 4) + Math.sin(y * 7 - z * 4 + 1) + Math.sin(z * 8 + x * 5 + 2),
  gl: 'float wooded(vec3 u){ return sin(u.x * 6. + 4.) + sin(u.y * 7. - u.z * 4. + 1.) + sin(u.z * 8. + u.x * 5. + 2.); }',
};
/** Lies between every colour there: gold sun, violet sky, and the light from within. `p` and `up` are the world's own. */
export const GL_LIGHT = /* glsl */ `
  uniform vec3 uSun, uWaker, uHome; uniform vec4 uSong, uJoy; uniform float uTime, uWake;
  // how much of the whale's song is going over a place, or of the light from a crystal that has broken
  float sung(vec3 w){ return max(uSong.w < 0. ? 0. : smoothstep(330., 0., abs(length(w - uSong.xyz) - uSong.w)) * smoothstep(3300., 1800., uSong.w), uJoy.w < 0. ? 0. : smoothstep(110., 0., abs(length(w - uJoy.xyz) - uJoy.w)) * smoothstep(750., 300., uJoy.w)); }
  // light on something that faces n, at p, so far under the ground: lit is what the hills leave of the sun there, and open what they leave of the sky
  vec3 lampS(vec3 p, vec3 n, float under, float lit, float open){
    float r = length(p); vec3 up = p / r; float s = dot(up, uSun), day = smoothstep(-.18, .22, s), out1 = smoothstep(26., -4., under);
    vec3 sun = mix(vec3(2.6, .95, .42), vec3(2.7, 1.95, 1.25), smoothstep(0., .5, s)) * max(dot(n, uSun), 0.) * day * lit;
    vec3 sky = mix(vec3(.13, .15, .38), vec3(.30, .34, .66), day) * (.55 + .45 * dot(n, up)) * open;
    // what comes up through the holes: more of it the deeper, and all of it from the middle
    float deep = smoothstep(${(GLOBE.R - 20).toFixed(1)}, ${GLOBE.hollow.toFixed(1)}, r);
    vec3 core = mix(vec3(.62, .42, .95), vec3(1.15, .70, .78), deep * deep) * (.08 + .92 * pow(max(.5 - .5 * dot(n, up), 0.), 2.)) * (.22 + .55 * deep * deep) * smoothstep(-2., 30., under);
    return (sun + sky) * out1 + core * uWake + vec3(.045, .04, .13) * (1. + .6 * smoothstep(0., 60., under));
  }
  vec3 lamp(vec3 p, vec3 n, float under){ return lampS(p, n, under, 1., 1.); }
  // the air between, thin and blue, gold toward the sun
  vec3 aired(vec3 c, vec3 w, float under){
    vec3 d = w - cameraPosition; float far = length(d); vec3 mid = normalize(mix(cameraPosition, w, .7) - uHome); float day = smoothstep(-.25, .3, dot(mid, uSun));
    float k = (1. - exp(-far / 1500.)) * smoothstep(900., 200., length(cameraPosition - uHome) - ${GLOBE.R.toFixed(1)}) * smoothstep(20., -5., under) * .8;
    return mix(c, mix(vec3(.05, .06, .17), mix(vec3(.38, .42, .78), vec3(1.3, .72, .42), pow(max(dot(d / far, uSun), 0.), 5.)), day), k);
  }
`;


/** The woods are kept in this many parts, so that those round the back are left out. */
const PARTS = 24,
  /** How near the middle of one has to be for its trees to have all of their leaves. */
  NEAR = 620;
const FLOCKS = 9,
  BIRDS = 26;

export class Garden {
  readonly root = new THREE.Group();
  /** Where water goes over the edge, and where it comes down. */
  readonly drops: { readonly top: THREE.Vector3; readonly foot: THREE.Vector3 }[] = [];
  private readonly woods: { readonly mesh: THREE.InstancedMesh; readonly plain: THREE.InstancedMesh; readonly n: THREE.Vector3 }[] = [];
  constructor(
    private readonly globe: Globe,
    private readonly light: Record<string, THREE.IUniform>,
  ) {}
  *raise(): Making<void> {
    yield* this.trees();
    yield* this.falls();
    this.flocks();
    this.seeds();
  }
  /** Only the side of the world that somebody can see, and only what is near in full. */
  update(eye: THREE.Vector3) {
    const to = _a.subVectors(eye, this.light.uHome.value as THREE.Vector3),
      far = to.length();
    to.divideScalar(far || 1);
    // as far round as the tops of the trees can be seen over the edge of it
    const least = Math.cos(Math.min(Math.PI, Math.acos(clamp(GLOBE.R / Math.max(far, GLOBE.R), 0, 1)) + 0.85));
    for (const { mesh, plain, n } of this.woods) {
      const seen = far > GLOBE.R - 60 && n.dot(to) > least,
        near = _b.copy(to).multiplyScalar(far).addScaledVector(n, -GLOBE.R).lengthSq() < NEAR ** 2;
      mesh.visible = seen && near;
      plain.visible = seen && !near;
    }
  }
  private *trees(): Making<void> {
    const { globe } = this,
      many = TOUCH_DEVICE ? 1900 : 3200,
      r = seeded(4401),
      p = V(),
      q = V(),
      parts = Array.from({ length: PARTS }, (_, i) => {
        const y = 1 - ((i + 0.5) / PARTS) * 2,
          a = i * 2.39996,
          k = Math.sqrt(1 - y * y);
        return { n: V(Math.cos(a) * k, y, Math.sin(a) * k), at: [] as THREE.Matrix4[], own: [] as number[] };
      });
    for (let tries = 0, i = 0; tries < 60000 && i < many; tries++) {
      if (tries % 250 === 249) yield;
      const z = r() * 2 - 1,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z);
      p.set(Math.cos(a) * k, Math.sin(a) * k, z);
      const thick = wooded.at(p),
        h = globe.height(p);
      if (h < GLOBE.sea + 7 || h > 66 || (thick < 0.35 && r() > 0.025)) continue;
      if (globe.mouths.some(m => m.n.angleTo(p) * GLOBE.R < m.r * 2) || globe.glade.n.angleTo(p) * GLOBE.R < globe.glade.r + 14) continue;
      // none on a cliff
      const x = q.set(-p.y, p.x, 0).normalize(),
        lean = globe.height(_a.copy(p).addScaledVector(x, 0.02).normalize()) - h,
        side = globe.height(_a.copy(p).addScaledVector(_b.crossVectors(p, x), 0.02).normalize()) - h;
      if (Math.hypot(lean, side) > 9.5) continue;
      const part = parts.reduce((b, o) => (o.n.dot(p) > b.n.dot(p) ? o : b)),
        // the higher up, the more of them are narrow
        thin = clamp((h - 22) / 30 + (r() - 0.5) * 0.8, 0, 1) > 0.5 ? 1 : 0,
        tall = (17 + 25 * r() ** 1.6) * (0.75 + 0.35 * smooth(0.3, 1.6, thick)),
        t = r() * TAU;
      part.at.push(stand(_b.copy(p).multiplyScalar(GLOBE.R + h - 1.5), p, _c.set(Math.cos(t), Math.sin(t), 0.3)).scale(_s.setScalar(tall)));
      part.own.push(thin, r(), smooth(-0.4, 0.8, Math.sin(p.x * 5 + 1) + Math.sin(p.z * 6 + 2) * 0.8 + (r() - 0.5) * 0.7));
      i++;
    }
    const shape = tree(9, true),
      flat = tree(5, false),
      skin = this.bark();
    for (const o of parts) {
      if (!o.at.length) continue;
      const kind = new THREE.InstancedBufferAttribute(new Float32Array(o.own), 3),
        of = (g: THREE.BufferGeometry) => {
          const m = new THREE.InstancedMesh(g.clone(), skin, o.at.length);
          m.geometry.setAttribute('kind', kind);
          m.frustumCulled = false;
          this.root.add(m);
          return m;
        },
        mesh = of(shape),
        plain = of(flat);
      o.at.forEach((m, i) => mesh.setMatrixAt(i, m));
      plain.instanceMatrix = mesh.instanceMatrix;
      this.woods.push({ mesh, plain, n: o.n });
      yield;
    }
  }
  private bark() {
    return new THREE.ShaderMaterial({
      uniforms: this.light,
      side: THREE.DoubleSide,
      // `part`: 0 the trunk, or which of its crowns, 1 to 3. `out`: how far from the middle of that
      vertexShader: /* glsl */ `
        attribute vec2 part; attribute vec3 kind; varying vec3 vP, vN, vW, vK; varying vec2 vL; varying vec3 vO; varying float vD; uniform vec3 uWaker, uHome; uniform float uTime; ${GL_BLIGHT}
        void main(){
          vec3 foot = instanceMatrix[3].xyz, p = position; float tall = length(instanceMatrix[1].xyz), far = length(foot + uHome - cameraPosition), by = length(foot + uHome - uWaker); vec3 bl = blighted(foot); vD = bl.x;
          p.xz *= 1. + bl.y * .25; p.xz += vec2(sin(kind.y * 90.), cos(kind.y * 70.)) * .22 * bl.x * p.y * p.y; // where nothing lives it stands bare and bent
          if (part.x > .5) {
            float i = part.x - 1.; // broad and flat, or narrow with one over the other like a pine
            vec2 wide = mix(vec2(.46 - .11 * i, .60 + .17 * i), vec2(.27 - .075 * i, .34 + .23 * i), kind.x);
            float a = kind.y * 40. + i * 2.4; vec2 aside = vec2(cos(a), sin(a)) * .10 * (1. - kind.x) * (1. - i * .4);
            p.xz = p.xz * wide.x + aside; p.y = wide.y + p.y * mix(.13, .30, kind.x); p.xz *= 1. - bl.x; p.y = mix(p.y, wide.y, bl.x);
          }
          // it gives in the wind, and in that of a ship
          float push = smoothstep(90., 20., by);
          vec2 sway = vec2(sin(uTime * .9 + foot.x * .02 + p.y * 2.), cos(uTime * .7 + foot.z * .02)) * .02 * p.y * p.y; p.xz += sway + sin(uTime * 11. + kind.y * 30.) * push * .02 * p.y;
          vec4 q = instanceMatrix * vec4(p, 1.); vP = q.xyz; vN = mat3(instanceMatrix) * normal / tall; vO = normalize(foot); vK = kind; vL = part;
          vec4 w = modelMatrix * q; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP, vN, vW, vK, vO; varying vec2 vL; varying float vD; uniform sampler2D uFolds; ${GL_LIGHT}
        void main(){
          vec3 n = normalize(vN), up = normalize(vO), d = normalize(vW - cameraPosition); float far = length(vW - cameraPosition), crown = step(.5, vL.x), under = step(0., dot(d, up)) * crown;
          vec4 leaf = texture2D(uFolds, vP.xz * .045 + vP.y * .031), fine = texture2D(uFolds, vP.zy * .12 + vP.x * .07); float l = leaf.g * .55 + fine.b * .45;
          // its edge is leaves, not a line
          if (crown > .5 && vL.y > .62 + l * .52) discard;
          if (dot(n, d) > 0.) n = -n;
          vec3 b = normalize(n + (vec3(leaf.gba) - .5) * .9 * crown + up * .35 * crown);
          vec3 low = mix(vec3(.02, .17, .11), vec3(.10, .42, .20), l), rare = mix(vec3(.30, .05, .22), vec3(.85, .28, .42), l), gold = mix(vec3(.34, .13, .03), vec3(.95, .52, .14), l);
          vec3 c = mix(low, vK.y > .55 ? rare : gold, smoothstep(.55, .85, vK.z)) * (.75 + .5 * vK.y);
          c = mix(vec3(.52, .36, .30) * (.6 + .6 * l), c, crown) * mix(1., .16, vD);
          vec3 li = lamp(vP, b, 0.); float s = dot(up, uSun), dark = smoothstep(.25, -.15, s), wake = max(smoothstep(150., 30., length(vW - uWaker)), sung(vW));
          vec3 o = c * li * mix(1., .55, under) * mix(.55, 1.1, smoothstep(.1, .9, vL.y) * crown + (1. - crown) * .4);
          // the sun comes through what is thin, and there are lights under the leaves by night
          o += c * vec3(1.6, 1.2, .6) * pow(max(dot(d, uSun), 0.), 3.) * crown * smoothstep(-.1, .2, s) * .8;
          float spark = smoothstep(.70, .82, fine.a * .6 + leaf.b * .4); o += crown * spark * mix(vec3(.2, 1.5, 1.1), vec3(1.9, .8, .5), step(.5, vK.y)) * (.12 + 1.2 * dark + 1.3 * wake) * smoothstep(1500., 300., far);
          gl_FragColor = vec4(aired(o, vW, 0.), 1.); }`,
    });
  }
  /** Water that comes down from the hills into the sea and the holes, each fall laid over the ground it runs down. */
  private *falls(): Making<void> {
    const { globe } = this,
      r = seeded(77),
      pos: number[] = [],
      own: number[] = [],
      idx: number[] = [],
      p = V(),
      q = V(),
      go = V(),
      taken: THREE.Vector3[] = [],
      LONG = 22;
    for (let tries = 0; tries < 9000 && taken.length < 16; tries++) {
      if (tries % 60 === 59) yield;
      const z = r() * 2 - 1,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z);
      p.set(Math.cos(a) * k, Math.sin(a) * k, z);
      const top = globe.height(p);
      if (top < 34 || top > 90 || taken.some(t => t.angleTo(p) < 0.24)) continue;
      // whichever way goes down the most
      let best = 0,
        on = 0;
      const x = _b.set(-p.y, p.x, 0).normalize().clone(),
        y = V().crossVectors(p, x);
      for (let i = 0; i < 16; i++) {
        const b = (i / 16) * TAU,
          h = globe.height(q.copy(p).addScaledVector(x, Math.cos(b) * 0.1).addScaledVector(y, Math.sin(b) * 0.1).normalize());
        if (top - h > best) [best, on] = [top - h, b];
      }
      if (best < 40) continue;
      go.copy(x).multiplyScalar(Math.cos(on)).addScaledVector(y, Math.sin(on));
      // it has to come to water, always going down
      const way: { n: THREE.Vector3; h: number }[] = [];
      let was = top + 1,
        wet = false;
      for (let i = 0; i < 60 && !wet; i++) {
        const n = p.clone().addScaledVector(go, i * 0.0045).normalize(),
          h = Math.min(was, Math.max(globe.height(n), GLOBE.sea));
        way.push({ n, h });
        was = h;
        wet = h <= GLOBE.sea + 0.5;
      }
      if (!wet || way.length < 8) continue;
      taken.push(p.clone());
      this.drops.push({ top: p.clone().multiplyScalar(GLOBE.R + top), foot: way[way.length - 1].n.clone().multiplyScalar(GLOBE.R + GLOBE.sea) });
      const side = V().crossVectors(go, p).normalize(),
        wide = 9 + 9 * r(),
        id = r(),
        from = pos.length / 3;
      for (let j = 0; j <= LONG; j++) {
        const t = (j / LONG) * (way.length - 1),
          i = Math.min(way.length - 2, Math.floor(t)),
          f = t - i,
          h = way[i].h + (way[i + 1].h - way[i].h) * f,
          steep = clamp((way[i].h - way[i + 1].h) / 6, 0, 1);
        for (let m = 0; m <= 4; m++) {
          const s = m / 2 - 1;
          q.copy(way[i].n).lerp(way[i + 1].n, f).normalize().multiplyScalar(GLOBE.R + h + 2).addScaledVector(side, s * wide * (0.7 + 0.6 * (j / LONG)));
          // clear of the rock that is drawn, which is smoother than the heights are
          const off = 2.2 + 2.6 * (1 - s * s);
          for (let c = 0; c < 4; c++) q.addScaledVector(globe.out(q, _c), clamp(off - globe.depth(q), -4, 14));
          pos.push(q.x, q.y, q.z);
          own.push(s, j / LONG, steep, id);
        }
        if (j) for (let m = 0; m < 4; m++) idx.push(...[0, 5, 1, 1, 5, 6].map(c => from + (j - 1) * 5 + m + c));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('own', new THREE.Float32BufferAttribute(own, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.light,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'attribute vec4 own; varying vec4 vO; varying vec3 vP, vW; void main(){ vO = own; vP = position; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: /* glsl */ `varying vec4 vO; varying vec3 vP, vW; uniform sampler2D uFolds; ${GL_LIGHT}
          void main(){ float run = vO.y * 2.6 - uTime * .42; vec4 a = texture2D(uFolds, vec2(vO.x * .35 + vO.w * 7., run)), b = texture2D(uFolds, vec2(vO.x * .9 + vO.w * 3., run * 2.3));
            float foam = a.g * .5 + b.b * .5, edge = smoothstep(1., .55, abs(vO.x) + (foam - .5) * .7), s = dot(normalize(vP), uSun), day = smoothstep(-.25, .25, s), foot = smoothstep(.86, 1., vO.y);
            vec3 c = mix(vec3(.10, .55, .75), vec3(1.05, 1.15, 1.3), smoothstep(.42, .62, foam) * (.45 + .55 * vO.z) + foot * .6) * (.25 + .95 * day) + vec3(.1, .45, .6) * (1. - day) * foam;
            c += vec3(.4, 1.2, 1.6) * max(smoothstep(170., 30., length(vW - uWaker)), sung(vW)) * foam * .5;
            gl_FragColor = vec4(aired(c, vW, 0.), edge * smoothstep(0., .06, vO.y) * smoothstep(1., .93, vO.y) * .92); }`,
      }),
    );
    m.renderOrder = 1;
    m.frustumCulled = false;
    this.root.add(m);
  }
  /** Birds of light in flocks, each flock on a wide round of its own over the hills, that open out as a ship comes through. */
  private flocks() {
    const n = FLOCKS * BIRDS,
      g = new THREE.InstancedBufferGeometry(),
      own = new Float32Array(n * 4),
      turn = new Float32Array(n * 4),
      r = seeded(91),
      q = new THREE.Quaternion();
    // two wings and a body, nose to +z
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 1.1, 0, 0, -0.5, -1, 0, -0.15, 0, 0, 1.1, 1, 0, -0.15, 0, 0, -0.5, -1, 0, -0.15, 0, 0, -0.5, -2.1, 0, -0.9, 1, 0, -0.15, 2.1, 0, -0.9, 0, 0, -0.5, 0, 0, -0.4, -0.35, 0, -1.5, 0.35, 0, -1.5], 3));
    for (let f = 0, i = 0; f < FLOCKS; f++) {
      const way = q.setFromUnitVectors(V(0, 1, 0), V(r() - 0.5, (r() - 0.5) * 1.6, r() - 0.5).normalize()).clone(),
        start = r() * TAU,
        fast = (r() < 0.5 ? -1 : 1) * (0.05 + 0.025 * r());
      for (let b = 0; b < BIRDS; b++, i++) {
        own.set([start - Math.sign(fast) * (Math.abs(b - BIRDS / 2) * 0.012 + r() * 0.03), fast, (b - BIRDS / 2) * 7 + (r() - 0.5) * 9, r()], i * 4);
        turn.set(way.toArray(), i * 4);
      }
    }
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.setAttribute('turn', new THREE.InstancedBufferAttribute(turn, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.light,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 own, turn; varying vec3 vP, vW; varying float vT, vI; uniform vec3 uWaker, uHome; uniform float uTime;
          vec3 by(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
          void main(){
            float a = own.x + own.y * uTime, up1 = ${(GLOBE.R + 122).toFixed(1)} + 14. * sin(uTime * .21 + own.x * 1.7) + 7. * sin(uTime * .9 + own.w * 40.);
            vec3 out1 = by(turn, vec3(cos(a), 0., sin(a))), go = by(turn, vec3(-sin(a), 0., cos(a))) * sign(own.y), side = cross(out1, go), at = normalize(out1 * ${GLOBE.R.toFixed(1)} + side * own.z) * up1;
            vec3 off = at + uHome - uWaker; float near = length(off); at += off / max(near, 1.) * smoothstep(95., 10., near) * 55.;
            float beat = uTime * (6. + own.w * 2.) + own.w * 60., soar = smoothstep(-.3, .5, sin(uTime * .35 + own.w * 9.)); vec3 p = position;
            p.y += abs(p.x) * (sin(beat - abs(p.x) * .8) * mix(.55, .12, soar) + .18);
            float big = 3.4 + 1.6 * own.w; vT = abs(position.x) / 2.1; vI = own.w; vP = at + (side * p.x + out1 * p.y + go * p.z) * big;
            vec4 w = modelMatrix * vec4(vP, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying vec3 vP, vW; varying float vT, vI; ${GL_LIGHT} void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); vec3 l = lamp(vP, n, 0.) + lamp(vP, -n, 0.); gl_FragColor = vec4(aired(mix(vec3(.62, .60, .66), vec3(.95, .55, .22), smoothstep(.5, 1., vT)) * l * .8 + mix(vec3(.2, .7, .9), vec3(1.5, .8, .3), vT) * (.12 + .5 * vT * vT), vW, 0.), 1.); }`,
      }),
    );
    m.frustumCulled = false;
    this.root.add(m);
  }
  /** Seeds in the air: a box full of them goes along with whoever looks, and there are none but near the ground. */
  private seeds() {
    const n = TOUCH_DEVICE ? 420 : 800,
      box = 300,
      g = new THREE.InstancedBufferGeometry(),
      own = new Float32Array(n * 4),
      r = seeded(31);
    for (let i = 0; i < own.length; i++) own[i] = r();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
    g.instanceCount = n;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.light,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 own; varying vec2 v; varying vec4 vC; uniform vec3 uWaker, uHome, uSun; uniform float uTime;
          void main(){
            vec3 eye = cameraPosition - uHome, p = own.xyz * ${box.toFixed(1)} + vec3(sin(uTime * .31 + own.w * 50.), sin(uTime * .23 + own.x * 50.), cos(uTime * .27 + own.y * 50.)) * 9. + normalize(eye + 1e-3) * uTime * (1. + 2. * own.w);
            p = mod(p - eye + ${(box / 2).toFixed(1)}, ${box.toFixed(1)}) - ${(box / 2).toFixed(1)}; float far = length(p); p += eye; // round whoever looks
            float r = length(p), high = r - ${GLOBE.R.toFixed(1)}, day = smoothstep(-.2, .3, dot(p / r, uSun)); vec3 off = p + uHome - uWaker; p += normalize(off) * smoothstep(40., 5., length(off)) * 14.;
            float k = smoothstep(130., 60., high) * smoothstep(-40., -10., high) * smoothstep(${(box / 2).toFixed(1)}, ${(box / 3).toFixed(1)}, far) * smoothstep(4., 16., far) * (.55 + .45 * sin(uTime * (1. + own.w) + own.z * 60.));
            v = position.xy; vC = vec4(mix(vec3(.5, 2., 1.5), vec3(2.6, 1.5, .6), step(.45, own.w)) * mix(1., .6, day), k);
            vec4 m = modelViewMatrix * vec4(p, 1.); m.xy += position.xy * max(.5 + .5 * own.w, far * .0022); gl_Position = k > .01 ? projectionMatrix * m : vec4(2., 2., 2., 1.); }`,
        fragmentShader: 'varying vec2 v; varying vec4 vC; void main(){ float r = length(v), k = smoothstep(1., .0, r); gl_FragColor = vec4(vC.rgb * (k * k * .6 + smoothstep(.35, .1, r)) * vC.a, 1.); }',
      }),
    );
    m.renderOrder = 3;
    m.frustumCulled = false;
    this.root.add(m);
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _s = V();
/** One tree, 1 high: a trunk that forks a little and three crowns, which the shader sets out. `round` is how many sides a crown has. */
function tree(round: number, whole: boolean) {
  const pos: number[] = [],
    nor: number[] = [],
    part: number[] = [],
    put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number, out: number) => {
      pos.push(x, y, z);
      const d = Math.hypot(nx, ny, nz);
      nor.push(nx / d, ny / d, nz / d);
      part.push(k, out);
    };
  for (let i = 0; i < (whole ? 4 : 0); i++) {
    const c = (j: number, y: number, r: number) => {
      const a = (j / 4) * TAU;
      put(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a), 0, Math.sin(a), 0, y);
    };
    const [a, b] = [0.042, 0.016];
    c(i, 0, a);
    c(i, 0.92, b);
    c(i + 1, 0, a);
    c(i + 1, 0, a);
    c(i, 0.92, b);
    c(i + 1, 0.92, b);
  }
  // a crown is a low dome, hollow underneath
  for (let k = 1; k <= 3; k++)
    for (let i = 0; i < round; i++) {
      const c = (j: number, r: number) => {
        const a = (j / round) * TAU,
          y = 1 - r * r * 1.25;
        put(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * r, 0.75, Math.sin(a) * r, k, r);
      };
      if (!whole) {
        c(i, 0);
        c(i + 1, 1);
        c(i, 1);
        continue;
      }
      c(i, 0);
      c(i + 1, 0.6);
      c(i, 0.6);
      c(i, 0.6);
      c(i + 1, 0.6);
      c(i, 1);
      c(i, 1);
      c(i + 1, 0.6);
      c(i + 1, 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2));
  return g;
}
