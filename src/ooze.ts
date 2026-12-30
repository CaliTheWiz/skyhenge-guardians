/* SKYHENGE GUARDIANS / ooze.ts
   Lava that hangs: thick tongues of it that creep over an edge and sag down a wall, under a skin that sets black along both sides and is dragged into folds in
   the middle. Used for the holes in the canyon's lava, along the tunnels under it and in the great room.
     Ooze           collects tongues, each a rope as thick as it is told to be, that ends in a rounded toe
     oozeMaterial   draws them: they swell as the folds go down them, and what hangs at a toe stretches, tears off and falls */
import * as THREE from 'three';
import { AIR, GL_AIR, LAMP } from './carver';
import { clamp, hash2, lerp, smooth } from './config';
import { CRUST } from './lava';
import { GL_NOISE, TIME } from './textures';

/** One place along a tongue: a point on what it lies on, which way that faces, how wide the tongue is to either side there, and how thick. */
export interface Lie {
  readonly at: THREE.Vector3;
  readonly face: THREE.Vector3;
  readonly half: number;
  readonly thick: number;
}
/** How a tongue ends. `drips`: what hangs at its toe falls off now and then. `open`: it has no toe, but runs on into something. `about`: it lies on something round,
    whose upright middle this is. */
interface Ways {
  readonly drips?: boolean;
  readonly open?: boolean;
  readonly about?: { readonly x: number; readonly z: number };
}
/** How many strips a tongue has across, and how far apart its rows are at most. */
const ACROSS = 14,
  STEP = 0.7;
const _s = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _p = new THREE.Vector3();

export class Ooze {
  private readonly pos: number[] = [];
  private readonly flow: number[] = [];
  private readonly fat: number[] = [];
  private readonly idx: number[] = [];
  tongue(line: readonly Lie[], seed: number, { drips = false, open = false, about }: Ways = {}) {
    // rows close enough together for its folds to show against what is behind it
    const rows: { at: THREE.Vector3; face: THREE.Vector3; half: number; thick: number; s: number }[] = [];
    let s = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i],
        b = line[i + 1],
        n = Math.max(1, Math.ceil(a.at.distanceTo(b.at) / STEP));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n,
          at = a.at.clone().lerp(b.at, t);
        if (rows.length) s += at.distanceTo(rows[rows.length - 1].at);
        rows.push({ at, face: a.face.clone().lerp(b.face, t).normalize(), half: lerp(a.half, b.half, t), thick: lerp(a.thick, b.thick, t), s });
      }
    }
    const from = this.pos.length / 3,
      toe = (r: number) => (open ? 1 : Math.sqrt(1 - (1 - clamp((s - r) / Math.min(2.6, s * 0.3), 0, 1)) ** 2));
    rows.forEach((r, i) => {
      _w.subVectors(rows[Math.min(i + 1, rows.length - 1)].at, rows[Math.max(i - 1, 0)].at).normalize();
      _s.crossVectors(_w, r.face).normalize();
      const end = toe(r.s),
        // no two tongues have the same edge, nor a tongue the same edge on both sides
        edge = (k: number) => 0.84 + 0.34 * hash2(Math.floor(r.s / 2.1) + seed * 7, k) * (1 - fract(r.s / 2.1)) + 0.34 * hash2(Math.floor(r.s / 2.1) + 1 + seed * 7, k) * fract(r.s / 2.1);
      for (let j = 0; j <= ACROSS; j++) {
        // closer together toward the sides, where it curls under
        const q = Math.sin(((j / ACROSS) * 2 - 1) * (Math.PI / 2)),
          x = q * r.half * edge(q < 0 ? 1 : 2) * (0.25 + 0.75 * end),
          up = Math.max(0, 1 - Math.abs(q) ** 2.6) ** 0.55;
        _p.copy(r.at).addScaledVector(r.face, r.thick * up * (0.3 + 0.7 * end) - 0.12);
        if (about) {
          const dx = _p.x - about.x,
            dz = _p.z - about.z,
            a = Math.atan2(dz, dx) + (x / Math.hypot(r.at.x - about.x, r.at.z - about.z)) * Math.sign(_s.z * dx - _s.x * dz),
            far = Math.hypot(dx, dz);
          _p.x = about.x + Math.cos(a) * far;
          _p.z = about.z + Math.sin(a) * far;
        } else _p.addScaledVector(_s, x);
        this.pos.push(_p.x, _p.y, _p.z);
        this.flow.push(x, r.s, q, s - r.s);
        this.fat.push(r.thick * up * end, drips ? smooth(3.4, 0, s - r.s) * (0.4 + 0.6 * up) : 0, hash2(seed, 5), 0);
        if (i && j) {
          const o = from + i * (ACROSS + 1) + j;
          this.idx.push(o - ACROSS - 2, o, o - 1, o - ACROSS - 2, o - ACROSS - 1, o);
        }
      }
    });
    if (drips) this.drop(rows[rows.length - 1], s, seed);
  }
  /** The drop that comes off a toe. */
  private drop(end: Lie, s: number, seed: number) {
    const g = new THREE.IcosahedronGeometry(1, 2),
      p = g.attributes.position,
      size = 0.4 + end.thick * 0.3,
      from = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i),
        thin = y > 0 ? 1 - 0.55 * y : 1; // drawn out to a point on top
      _p.copy(end.at).addScaledVector(end.face, end.thick * 0.5).add(_s.set(p.getX(i) * size * thin, y * size * (y > 0 ? 1.7 : 1), p.getZ(i) * size * thin));
      this.pos.push(_p.x, _p.y, _p.z);
      this.flow.push(p.getX(i), s + y, p.getX(i) * 0.6, 3);
      this.fat.push(0, 0, hash2(seed, 5), 1);
      this.idx.push(from + i);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(this.flow, 4));
    g.setAttribute('aFat', new THREE.Float32BufferAttribute(this.fat, 4));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    g.boundingSphere!.radius += 8;
    return g;
  }
}
const fract = (x: number) => x - Math.floor(x);

/** `canyon`: it is seen by daylight and through the canyon's air, not in the dark of the tunnels. */
export const oozeMaterial = (canyon = false) => {
  const m = new THREE.ShaderMaterial({
    fog: canyon,
    uniforms: canyon ? THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]) : {},
    vertexShader: /* glsl */ `
      attribute vec4 aFlow, aFat; uniform float uTime;
      varying vec4 vF; varying vec3 vP, vN; varying float vDrop, vOwn;
      #include <fog_pars_vertex>
      void main(){
        vF = aFlow; vN = normal; vDrop = aFat.w; vOwn = aFat.z * 40.;
        vec3 p = position;
        // the folds go down it and it is thicker in each
        float bow = 1. - aFlow.z * aFlow.z, turn = (aFlow.y + vOwn - uTime * .55 - 1.7 * bow + .5 * sin(aFlow.x * .9 + vOwn)) * 1.9;
        p += normal * aFat.x * (.13 * sin(turn) + .12 * sin(turn * .43 + aFlow.x));
        // what hangs at the toe gets longer for a while, and then there is a drop less of it
        float k = fract(uTime / (8. + 5. * aFat.z) + aFat.z * 7.), hang = k < .8 ? k / .8 : 1. - smoothstep(.8, .93, k);
        p.y -= aFat.y * 1.7 * hang * hang;
        if (aFat.w > .5) {
          float fall = max(k - .8, 0.) * (8. + 5. * aFat.z), low = position.y - 1.7 * min(k / .8, 1.) * min(k / .8, 1.);
          p.y = low - 4.2 * fall * fall; if (k < .55) p = vec3(0., -1e4, 0.);
        }
        vP = p;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform sampler2D uCrust; uniform vec3 uLamp;
      varying vec4 vF; varying vec3 vP, vN; varying float vDrop, vOwn;
      ${GL_NOISE}
      ${GL_AIR}
      #include <fog_pars_fragment>
      void main(){
        float q = vF.z, bank = abs(q), bow = 1. - q * q, down = vF.y + vOwn - uTime * .55;
        // it goes in the middle and hangs back at the sides, so that its folds bow
        vec4 raft = texture2D(uCrust, vec2(vF.x * 1.05 + vOwn, (down - 1.1 * bow) * .66) / 17.), small = texture2D(uCrust, vec2(vF.x + vOwn, (down - .6 * bow) * .8) / 7.);
        float turn = (down - 1.7 * bow + .5 * sin(vF.x * .9 + vOwn)) * 1.9 + (raft.b - .5) * 2.6, fold = .5 + .5 * sin(turn);
        // black along both sides and at its toe. Elsewhere it is open where plates of it have come apart, and deep in some of the folds
        float set = max(smoothstep(.50, .92, bank + (raft.b - .5) * .4), .6 * smoothstep(3., .3, vF.w) * (1. - vDrop));
        float gap = mix(.066, .016, set) * (.55 + .9 * small.b), crack = smoothstep(gap * 1.8, gap * .25, raft.r + (small.b - .5) * .05);
        float crease = smoothstep(.86, 1., 1. - fold) * smoothstep(.50, .66, vn(vec2(vF.x * .45 + vOwn, down * .30))) * (1. - set);
        float hot = clamp(max(crack * mix(.62, 1., raft.b) - (small.g - .5) * .5, crease * (.12 + .5 * smoothstep(.30, .05, small.r)) - (small.g - .5) * .15) * (1. - .35 * set), 0., 1.);
        hot = max(hot, vDrop * (.10 + .5 * smoothstep(.45, .3, small.g)));
        float glow = max(smoothstep(gap * 5. + .07, gap, raft.r), smoothstep(.5, 1., 1. - fold) * .32) * (1. - .75 * set);
        // folds and ropes stand out in the light
        vec3 n = normalize(gl_FrontFacing ? vN : -vN), dx = dFdx(vP), dy = dFdy(vP), c1 = cross(dy, n), c2 = cross(n, dx);
        float high = .30 * fold + .10 * raft.g + .05 * small.g, det = dot(dx, c1);
        vec3 slope = sign(det) * (dFdx(high) * c1 + dFdy(high) * c2);
        n = normalize(max(abs(det), 1e-6) * n - clamp(slope, -2. * abs(det) - 1e-6, 2. * abs(det) + 1e-6));
        vec3 eye = normalize(cameraPosition - vP), to = uLamp - vP; float near = length(to);
        float day = smoothstep(-141., -127., vP.y);
        vec3 light = vec3(.30, .16, .14) + mix(vec3(.10), vec3(1.7, 1.15, 1.05), day) * (.5 + .5 * n.y) * (.55 + .45 * n.y) + vec3(.62, .60, .56) * max(dot(n, to / near) * .7 + .3, 0.) * exp(-near * .075) + vec3(1.0, .26, .05) * max(0., -n.y * .7 + .15);
        vec3 c = vec3(.060, .040, .044) * (.30 + 1.5 * small.g * small.g + .5 * fold) * light;
        c += vec3(.35, .24, .22) * pow(max(dot(reflect(-eye, n), normalize(vec3(.2, 1., .1))), 0.), 9.) * .22 * (.2 + .8 * day) * small.g; // the skin has set like glass
        c += vec3(.30, .032, .005) * glow * (.25 + small.g);
        vec3 melt = mix(vec3(.75, .07, .008), vec3(1.62, .46, .03), smoothstep(.12, .55, hot));
        melt = mix(melt, vec3(2.25, 1.25, .11), smoothstep(.66, 1., hot));
        c = mix(c, melt, smoothstep(.05, .32, hot));
        ${canyon ? 'gl_FragColor = vec4(c, 1.);\n        #include <fog_fragment>' : 'gl_FragColor = vec4(inAir(c, distance(cameraPosition, vP)), 1.);'}
      }
    `,
  });
  Object.assign(m.uniforms, { uTime: TIME, uCrust: CRUST, uLamp: LAMP, ...AIR });
  return m;
};
