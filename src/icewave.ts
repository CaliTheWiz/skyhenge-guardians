/* SKYHENGE GUARDIANS / icewave.ts
   The great wave. It was breaking when the sea froze, and has hung over the last of the way ever since: one rises from the right, throws its lip over, and a ship flies for
   half a kilometre through the hollow of it. What the sea carried is still in there, and now and then something behind the wall moves (`lurk`).
   One formula gives all of it, in rings along the way: how far its skin is from the middle of the hollow, inside (`R`) and outside (`back`), for each angle. The triangles
   and what a ship runs into both come from that. */
import * as THREE from 'three';
import { clamp, lerp, seeded, smooth } from './config';
import { GL_AIRY, GL_ICE, SEA, SHADE } from './icelook';
import { along, middle, spot } from './icefield';
import { noise } from './icework';
import type { Air } from './icelook';
import type { Hard } from './icework';
import type { Making } from './making';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const D = Math.PI / 180,
  /** From where to where along the way, and where it is at its full height. */
  FROM = 4290,
  FULL = 4490,
  WANES = 4930,
  TO = 5135,
  /** How high the middle of the hollow is, how wide it is, and how much wider than it is high. */
  MID = 73,
  ROUND = 77,
  WIDE = 1.3,
  FOOT = -73 * D,
  STEP = 7.5;
/** What the wave is like at one place along the way: its size, the middle of the hollow, and how far round the lip has come. */
interface Cross {
  k: number;
  x: number;
  y: number;
  r: number;
  lip: number;
}
const cross = (s: number, to: Cross) => {
  const k = smooth(FROM, FULL, s) * smooth(TO, WANES, s);
  to.k = 0.16 + 0.84 * k;
  to.x = 14 + 190 * (1 - k) ** 1.3;
  to.y = MID * to.k;
  to.r = ROUND * to.k;
  to.lip = (52 + 148 * smooth(0.3, 0.95, k) + 13 * Math.sin(s * 0.021) * k + 7 * Math.sin(s * 0.067 + 1) * k) * D;
  return to;
};
/** The inside: in long flutes that the water drew as it went up. */
const inner = (c: Cross, s: number, a: number) => c.r + (1.9 * (noise(s * 0.085 + a * 1.1, a * 0.9, 3) - 0.5) + 5.5 * (noise(s * 0.019 + a * 0.5, a * 0.6, 9) - 0.5)) * c.k * 1.5;
/** And the outside: thin at the lip, and below it the whole weight of the wave. */
const outer = (c: Cross, s: number, a: number) => {
  const over = clamp((c.lip - a) / Math.max(c.lip - 78 * D, 0.2), 0, 1),
    down = clamp((78 * D - a) / (78 * D), 0, 2.2);
  let t = (2.2 + 50 * over ** 1.35 + 105 * down ** 1.25) * c.k + 7 * (noise(s * 0.03, a * 3, 21) - 0.5) * over;
  // no deeper than a little under the sea
  if (a < 0) t = Math.min(t, (c.y + 9) / Math.max(-Math.sin(a), 0.02) - c.r);
  return c.r + Math.max(t, 1.2);
};
const _c: Cross = { k: 0, x: 0, y: 0, r: 0, lip: 0 };

export class IceWave implements Hard {
  readonly on = true;
  readonly vel = V();
  readonly mid = spot((FROM + TO) / 2, 60, 90);
  readonly reach = 560;
  readonly root = new THREE.Group();
  /** What is behind the wall: how far along, how far up it, how large, and how dark. */
  readonly lurk = new THREE.Vector4(0, 0, 1, 0);
  private mat!: THREE.ShaderMaterial;

  constructor(private readonly air: Air) {}
  *raise(): Making<void> {
    this.mat = this.skin();
    const IN = 54,
      OUT = 30,
      rows = Math.ceil((TO - FROM) / STEP),
      each = Math.ceil(rows / 6);
    for (let part = 0; part < 6; part++) {
      const pos: number[] = [],
        nor: number[] = [],
        look: number[] = [],
        wall: number[] = [],
        idx: number[] = [],
        n = IN + OUT + 2,
        from = part * each,
        to = Math.min(rows, from + each);
      for (let i = from; i <= to; i++) {
        const s = FROM + i * STEP;
        cross(s, _c);
        for (let j = 0; j < n; j++) {
          const inside = j <= IN,
            a = inside ? lerp(FOOT, _c.lip, j / IN) : lerp(_c.lip, FOOT, ((j - IN - 1) / OUT) ** 1.15);
          this.on3(s, a, inside, _p);
          // which way it faces, from its neighbours
          this.on3(s + 1.5, a, inside, _a).sub(this.on3(s - 1.5, a, inside, _b));
          this.on3(s, Math.min(a + 0.02, _c.lip), inside, _b).sub(this.on3(s, a - 0.02, inside, _d));
          _a.cross(_b).normalize();
          if (!inside) _a.negate();
          const thick = (outer(_c, s, a) - _c.r) / 46,
            open = inside ? 0.42 + 0.58 * smooth(30 * D, 215 * D, Math.abs(a - 60 * D)) * 0.6 + 0.24 * smooth(60, 0, _p.y - SEA) : 1;
          pos.push(_p.x, _p.y, _p.z);
          nor.push(_a.x, _a.y, _a.z);
          look.push(clamp(open, 0, 1), clamp(1 - thick, 0, 1) * (inside ? 1 : 0.8));
          wall.push(s, (a - FOOT) * ROUND * 1.12 * _c.k, inside ? 1 : 0);
        }
      }
      for (let i = 0; i < to - from; i++)
        for (let j = 0; j < n - 1; j++) {
          const a = i * n + j,
            b = a + n;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('aIce', new THREE.Float32BufferAttribute(look, 2));
      g.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 3));
      g.setIndex(idx);
      this.root.add(new THREE.Mesh(g, this.mat));
      yield;
    }
  }
  /** A spot on its skin, in the world. */
  private on3(s: number, a: number, inside: boolean, to: THREE.Vector3) {
    cross(s, _c);
    const r = inside ? inner(_c, s, a) : Math.max(outer(_c, s, a), inner(_c, s, a) + 1);
    return to.set(middle(s) + _c.x + Math.cos(a) * r * WIDE, SEA + _c.y + Math.sin(a) * r, spot(s, 0, 0, _z).z);
  }
  /** Where icicles hang: all along the lip, and here and there under the roof. */
  drips(each: (at: THREE.Vector3, size: number) => void) {
    const q = seeded(414);
    for (let s = FROM + 130; s < TO - 110; s += 2.6 + q() * 3.4) {
      cross(s, _c);
      if (_c.lip < 110 * D) continue;
      const edge = q() < 0.72,
        a = edge ? _c.lip - q() * 0.07 : lerp(70 * D, _c.lip, q());
      each(this.on3(s, a, true, _p), (edge ? 0.7 + 1.5 * q() * q() : 0.3 + 0.5 * q()) * _c.k);
    }
  }
  private skin() {
    return new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...this.air.u, uLurk: { value: this.lurk } },
      vertexShader: 'attribute vec2 aIce; attribute vec3 aWall; varying vec3 vO, vN, vW; varying vec2 vI; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vO = w.xyz; vN = normal; vW = aWall; vI = aIce; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN, vW; varying vec2 vI; ${GL_AIRY} ${GL_ICE} uniform sampler2D uUnder; uniform vec4 uLurk;
        float h21(vec2 p){ p = fract(p * vec2(.1031, .1130) + .117); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y * 3.71); }
        // how much of a fish there is at q, which looks along x and is 1 long
        float fished(vec2 q){ float b = length(q * vec2(1., 2.7 + 1.2 * step(0., -q.x))) - .36, t = max(abs(q.y) - (-q.x - .30) * .75, max(-q.x - .58, q.x + .30)); return smoothstep(.03, -.03, min(b, t)); }
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (!gl_FrontFacing) N = -N; if (dot(N, V) < 0.) N = normalize(N - V * dot(N, V) * 1.02);
          vec3 c = iced(vO, N, N, -V, mat3(1.), vO, clamp(vI.x, 0., 1.), clamp(vI.y, 0., 1.), 2.4 * vW.z + .4, 0., .62);
          if (vW.z > .5) {
            // into the wall: along it, and up it
            vec3 up = normalize(cross(vec3(0., 0., -1.), N)), f = -V; float in1 = max(-dot(f, N), .3); vec2 r = vec2(-f.z, dot(f, up)) / in1, w = vW.xy; float near = smoothstep(260., 60., length(cameraPosition - vO));
            // light comes through where it is thin, and streaks of air follow the way the water went
            float st = texture2D(uPage, vec2(w.x * .016, w.y * .0021) + .2).r, s2 = texture2D(uPage, vec2(w.x * .061 + st * .1, w.y * .0061)).b, day = smoothstep(20., 210., w.y) * .55 + vI.y * .75;
            c = mix(c, vec3(.035, .17, .20) + vec3(.10, .44, .47) * day * (.55 + .8 * st) + vec3(.35, .55, .55) * smoothstep(.56, .8, s2) * .28, .62);
            // what swam in it: a shoal that all goes one way, and further in something larger
            for (int i = 0; i < 2; i++) { float e = float(i); vec2 m = (w + r * (3.5 + 5. * e)) / (7.5 + 2. * e) + e * 17.3, o = floor(m), q = fract(m) - .5; float h = h21(o), on = step(.42, h) * smoothstep(.50, .60, texture2D(uPage, o * .021 + .3).r); q -= (vec2(fract(h * 7.1), fract(h * 13.3)) - .5) * .4; float a = -.25 + .5 * fract(h * 3.3); q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q; float fi = fished(q * (1.5 + fract(h * 31.))) * on * near; c = mix(c, mix(mix(vec3(.62, .30, .10), vec3(.55, .50, .32), step(.5, fract(h * 5.7))) * (.45 + .8 * smoothstep(-.2, .2, q.y)), vec3(.06, .26, .30), .28 + .3 * e), fi * .85); }
            { vec2 m = (w + r * 15.) / 74. + 4.6, o = floor(m), q = fract(m) - .5; float h = h21(o + 11.); q.y += (fract(h * 9.) - .5) * .3; c = mix(c, c * .32, fished(q * (1.35 + .5 * h)) * step(.66, h) * near * .9); }
            // and what is still alive
            if (uLurk.w > .01) { vec2 q = (w + r * 12. - uLurk.xy) / (${SHADE.toFixed(1)} * uLurk.z); q = vec2(-q.y, -q.x); if (max(abs(q.x), abs(q.y)) < .5) { vec4 un = textureLod(uUnder, q + .5, 1.6); c = mix(c, c * .10 + vec3(.004, .006, .018), un.r * uLurk.w * .93); c += vec3(2.2, .18, 1.1) * un.g * uLurk.w; } }
          }
          if (vO.y < ${(SEA + 9).toFixed(1)}) c = mix(vec3(.66, .72, .77) * (.55 + .45 * vI.x), c, smoothstep(${(SEA - 0.5).toFixed(1)}, ${(SEA + 9).toFixed(1)}, vO.y + texture2D(uPage, vO.xz * .03).r * 6. - 3.));
          gl_FragColor = vec4(hazed(c, vO), 1.);
        }`,
    });
  }

  /* ---------- what a ship runs into ---------- */
  far(p: THREE.Vector3) {
    const s = clamp(along(p.z), FROM, TO),
      off = Math.max(0, Math.abs(along(p.z) - s));
    cross(s, _c);
    const x = (p.x - middle(s) - _c.x) / WIDE,
      y = p.y - SEA - _c.y,
      r = Math.hypot(x, y) || 1e-3;
    let a = Math.atan2(y, x);
    if (a < -Math.PI / 2) a += Math.PI * 2;
    // how much longer a step is that way than it is measured here
    const g = Math.hypot(x / WIDE, y) / r,
      at = clamp(a, FOOT, _c.lip),
      lo = inner(_c, s, at),
      hi = Math.max(outer(_c, s, at), lo + 1);
    let d: number;
    if (a > _c.lip) {
      // past the lip: how far from its edge
      const q = clamp(r * Math.cos(Math.min(a - at, Math.PI / 2)), lo, hi);
      d = Math.hypot((x - Math.cos(at) * q) * WIDE, y - Math.sin(at) * q) - 0.6;
    } else d = Math.max(lo - r, r - hi) / g;
    return off > 0 ? Math.hypot(off, Math.max(d, 0)) : d * 0.94;
  }
  out(p: THREE.Vector3, to: THREE.Vector3) {
    const E = 0.6,
      d = (x: number, y: number, z: number) => this.far(_q.set(p.x + x, p.y + y, p.z + z));
    to.set(d(E, 0, 0) - d(-E, 0, 0), d(0, E, 0) - d(0, -E, 0), d(0, 0, E) - d(0, 0, -E));
    return to.lengthSq() > 1e-9 ? to.normalize() : to.set(-1, 0, 0);
  }
  /** Whether somebody is in the hollow, and where along it from 0 to 1. */
  hollow(p: THREE.Vector3) {
    const s = along(p.z);
    if (s < FROM || s > TO) return 0;
    cross(s, _c);
    return _c.lip > 120 * D && Math.hypot((p.x - middle(s) - _c.x) / WIDE, p.y - SEA - _c.y) < _c.r ? (s - FROM) / (TO - FROM) : 0;
  }
}
/** The stretch it takes up, for whatever must not stand there. */
export const WAVE = { from: FROM, to: TO } as const;
const _p = V(),
  _a = V(),
  _b = V(),
  _d = V(),
  _q = V(),
  _z = V();
