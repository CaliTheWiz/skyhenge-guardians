/* SKYHENGE GUARDIANS / carver.ts
   What the tunnels under the lava and the room at the end of them are made of, and how it is lit. No sun gets down there and nothing in it moves, so the
   light on every corner is worked out once, while it is built, and drawing it costs next to nothing.
     Carver           collects stone with its colour, its light, and what it is: bare rock, worked stone or gold
     emberMaterial    draws all of it */
import * as THREE from 'three';
import { hash2 } from './config';
import { GL_GRAIN, grain } from './grain';
import { GL_NOISE, TIME } from './textures';

/** What the air is like where the lens is: its colour, and how soon it hides things. */
export const AIR = { uHaze: { value: new THREE.Color(0.1, 0.03, 0.02) }, uThick: { value: 0.01 } };
/** The ship lights what is close to it. */
export const LAMP = { value: new THREE.Vector3(0, 1e5, 0) };
/** How far the light in the great room has flared up. */
export const FLARE = { value: 0 };
/** What has just gone off down there, and how bright it still is. */
export const BLAST = { value: new THREE.Vector4(0, 1e5, 0, 0) };
export type LightAt = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => readonly [r: number, g: number, b: number, lava: number];
export interface Stuff {
  /** 0 stone, 1 gold. */
  readonly gold?: number;
  /** 1 bare rock, 0 stone somebody has smoothed. */
  readonly wild?: number;
  /** How much of the light gets to it. */
  readonly open?: number;
}
const _n = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _c = new THREE.Color();

export class Carver {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly lit: number[] = [];
  readonly kind: number[] = [];
  /** Moves every point to where it belongs, before its light is worked out. */
  place: (p: THREE.Vector3) => THREE.Vector3 = p => p;
  constructor(
    private readonly light: LightAt,
    /** 1 in the great room, where the light comes from above, 0 in the tunnels, where it comes from the lava. */
    private readonly hall: number,
  ) {}
  corner(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, { gold = 0, wild = 0, open = 1 }: Stuff = {}) {
    const [r, g, b, l] = this.light(p.x, p.y, p.z, n.x, n.y, n.z);
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r, c.g, c.b);
    this.lit.push(r * open, g * open, b * open, l * open);
    this.kind.push(gold, wild, this.hall);
  }
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hex: THREE.Color, s: Stuff | readonly [Stuff, Stuff, Stuff] = {}) {
    const [p, q, r] = [a, b, c].map(v => this.place(v.clone()));
    _n.crossVectors(_u.subVectors(q, p), _w.subVectors(r, p));
    if (_n.lengthSq() < 1e-9) return;
    _n.normalize();
    const of = Array.isArray(s) ? (s as readonly [Stuff, Stuff, Stuff]) : ([s, s, s] as [Stuff, Stuff, Stuff]);
    [p, q, r].forEach((v, i) => this.corner(v, _n, hex, of[i]));
  }
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hex: THREE.Color, s: Stuff = {}) {
    this.tri(a, b, c, hex, s);
    this.tri(a, c, d, hex, s);
  }
  /** Rows of points drawn as one smooth skin. `round`: each row closes on itself. */
  sheet(rows: readonly (readonly THREE.Vector3[])[], hex: THREE.Color | ((i: number, j: number) => THREE.Color), s: Stuff | ((i: number, j: number) => Stuff) = {}, round = false) {
    const at = rows.map(r => r.map(p => this.place(p.clone()))),
      n = at[0].length,
      nor = at.map(r => r.map(() => new THREE.Vector3())),
      faces: [number, number][] [] = [];
    for (let i = 0; i < at.length - 1; i++)
      for (let j = 0; j < (round ? n : n - 1); j++) {
        const k = (j + 1) % n;
        for (const f of [
          [[i, j], [i, k], [i + 1, k]],
          [[i, j], [i + 1, k], [i + 1, j]],
        ] as [number, number][][]) {
          const [p, q, r] = f.map(([a, b]) => at[a][b]);
          _n.crossVectors(_u.subVectors(q, p), _w.subVectors(r, p));
          for (const [a, b] of f) nor[a][b].add(_n);
          faces.push(f);
        }
      }
    for (const r of nor) for (const v of r) v.normalize();
    for (const f of faces) for (const [a, b] of f) this.corner(at[a][b], nor[a][b], typeof hex === 'function' ? hex(a, b) : hex, typeof s === 'function' ? s(a, b) : s);
  }
  /** Any shape of three.js's, in flat faces. */
  solid(g: THREE.BufferGeometry, m: THREE.Matrix4, hex: number, s: Stuff = {}, vary = 0.08) {
    const q = g.index ? g.toNonIndexed() : g,
      p = q.attributes.position,
      v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i < p.count; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, i + k).applyMatrix4(m);
      _c.setHex(hex).multiplyScalar(1 + (hash2(v[0].x * 3 + v[1].y, v[2].z * 5) - 0.5) * 2 * vary);
      this.tri(v[0], v[1], v[2], _c, s);
    }
  }
  get size() {
    return this.pos.length;
  }
  build() {
    return geometryOf(this.pos, this.nor, this.col, this.lit, this.kind);
  }
}
export function geometryOf(pos: ArrayLike<number>, nor: ArrayLike<number>, col: ArrayLike<number>, lit: ArrayLike<number>, kind: ArrayLike<number>, idx?: number[]) {
  const g = new THREE.BufferGeometry(),
    set = (k: string, a: ArrayLike<number>, n: number) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n));
  set('position', pos, 3);
  set('normal', nor, 3);
  set('color', col, 3);
  set('aLit', lit, 4);
  set('aKind', kind, 3);
  if (idx) g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** The haze down there. It takes nothing from the sky, which is why the game's own is not used. */
export const GL_AIR = /* glsl */ `
  uniform vec3 uHaze; uniform float uThick;
  vec3 inAir(vec3 c, float d){ return mix(uHaze, c, exp(-uThick * uThick * d * d)); }
`;
/** `canyon`: it is seen through the canyon's air, not the haze of the tunnels. */
export const emberMaterial = (canyon = false) =>
  new THREE.ShaderMaterial({
    fog: canyon,
    side: canyon ? THREE.DoubleSide : THREE.FrontSide, // out there it is thin slabs, which are seen from all round
    uniforms: { ...(canyon ? THREE.UniformsUtils.clone(THREE.UniformsLib.fog) : {}), uTime: TIME, uGrain: { value: grain('rock') }, uLamp: LAMP, uFlare: FLARE, uBlast: BLAST, ...AIR },
    vertexShader: /* glsl */ `
      attribute vec3 color, aKind; attribute vec4 aLit;
      varying vec3 vAt, vN, vCol, vKind; varying vec4 vLit;
      #include <fog_pars_vertex>
      void main(){
        vAt = position; vN = normal; vCol = color; vKind = aKind; vLit = aLit;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFlare; uniform vec3 uLamp; uniform vec4 uBlast;
      varying vec3 vAt, vN, vCol, vKind; varying vec4 vLit;
      ${GL_NOISE}
      ${GL_GRAIN}
      ${GL_AIR}
      #include <fog_pars_fragment>
      void main(){
        vec3 n = normalize(vN), eye = cameraPosition - vAt, lean = vec3(0.);
        float far = length(eye), gold = vKind.x, wild = vKind.y, hall = vKind.z;
        eye /= far;
        vec2 g = grainAt(vAt, n, mix(.045, .034, wild), lean, 1.);
        vec2 fine = grainAt(vAt.zxy + 3., n.zxy, .16, lean, .45 * exp(-far * .02));
        float edge = mix(fine.y - .5, (g.y - .5) * 2., wild), grit = mix(fine.x, g.x * .7 + fine.x * .3, wild);
        vec3 m = normalize(n - lean * mix(.22, 1.9, wild) * (1. - gold * .5));
        // which way the light comes from: down the middle of the room, or up off the lava
        vec3 top = normalize(vec3(0., -196., -17.) - vAt), low = vec3(0., -1., 0.);
        float up = 1. + (dot(m, top) - dot(n, top)) * 1.7, under = 1. + (dot(m, low) - dot(n, low)) * 1.6;
        float pulse = .86 + .22 * vn(vec2(uTime * .7, vAt.x * .02 + vAt.z * .03)) ;
        vec3 hot = vec3(1.55, .43, .10) * vLit.a * pulse * max(under, .1);
        vec3 light = vLit.rgb * mix(max(under, .15), max(up, .12), hall) * (1. + uFlare * hall) + hot;
        // the ship's own light
        vec3 to = uLamp - vAt; float near = length(to);
        light += vec3(.62, .60, .56) * max(dot(m, to / near) * .75 + .25, 0.) * exp(-near * .075) * 1.15;
        if (uBlast.w > .01) { vec3 b = uBlast.xyz - vAt; float bd = length(b); light += vec3(2.1, .72, .19) * uBlast.w * exp(-bd * .055) * (.3 + .7 * max(0., dot(m, b / max(bd, .1)))); }
        // damp and green has run down from the joints of the worked stone
        float run = smoothstep(.56, .86, vn(vec2(vAt.x + vAt.z * .7, vAt.y * .05) * .23)) * hall * (1. - gold) * wild;
        vec3 body = mix(vCol, vec3(.10, .30, .30), run * .5) * mix(mix(.86, 1.10, grit), mix(.45, 1.45, grit), wild) * mix(1., mix(.55, 1.25, smoothstep(-.6, .5, edge)), .3 + .7 * wild);
        vec3 c = body * light;
        // gold gives back what is round it instead of having a colour of its own
        if (gold > .01) {
          vec3 r = reflect(-eye, m);
          float sky = smoothstep(-.25, .95, r.y), glint = pow(max(dot(r, top), 0.), 26.);
          vec3 env = mix(vec3(1.1, .36, .10) * (.25 + vLit.a * 1.5), vec3(.95, .80, .58) * (.12 + .75 * dot(vLit.rgb, vec3(.33))), smoothstep(-.8, .0, r.y));
          env = mix(env, vec3(2.0, 1.72, 1.2) * (.12 + 1.25 * dot(vLit.rgb, vec3(.33))), sky * sky);
          env += vec3(3.4, 2.5, 1.4) * glint * (1. + uFlare);
          c = mix(c, vec3(1., .74, .33) * env * mix(.6, 1.1, smoothstep(-.4, .3, edge)) + c * vec3(.34, .36, .30), gold);
        }
        // fire deep in the cracks of the bare rock, here and there
        float here = smoothstep(.50, .74, vn(vAt.xz * .031 + vAt.y * .027) * .65 + vn(vAt.zy * .09 + 5.) * .35) * wild * (1. - hall);
        float crack = smoothstep(-.34, -.80, edge) * here;
        c += vec3(2.6, .62, .09) * crack * (.65 + .5 * vn(vec2(uTime * .4, dot(vAt, vec3(.07)))));
        c += vec3(.20, .035, .008) * smoothstep(-.02, -.6, edge) * here;
        ${canyon ? 'gl_FragColor = vec4(c, 1.);\n        #include <fog_fragment>' : 'gl_FragColor = vec4(inAir(c, far), 1.);'}
      }
    `,
  });
