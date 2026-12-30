/* SKYHENGE GUARDIANS / robbed.ts
   The hollow pyramid. Robbers broke into the back of one of them long ago, where nobody who races by can see it, and found a room with walls that lean in
   as they go up. Now a piece of the mirror (mirror.ts) hangs there. The blocks outside are laid by ruins.ts, which leaves out those that are gone. Here
   are the way in, the room, what stops a ship, a shot or the lens in there, and the light the glass throws on the walls. */
import * as THREE from 'three';
import { clamp, hash2, lerp, smooth } from './config';
import { STONES, V, quad } from './ruins';
import { TIME } from './textures';
import type { GeoBatch } from './world';
import type { Random } from './types';

/** In metres over the level of the sand round it: half as wide as the room is, how high its walls go straight up, where they meet but for a slab, and how
    high the way in is. */
const ROOM = 35,
  STRAIGHT = 20,
  CAP = 60,
  SLAB = 7,
  WAY = 28;
const LEAN = (ROOM - SLAB) / (CAP - STRAIGHT),
  SLANT = 1 / Math.hypot(1, LEAN);
const room = (up: number) => lerp(ROOM, SLAB, clamp((up - STRAIGHT) / (CAP - STRAIGHT), 0, 1));
/** Half as wide as the way in is, that high up. */
const gap = (up: number) => (up > WAY ? 0 : 16.5 - 9 * Math.max(0, up / WAY) ** 2);
/** The same for one course of blocks: no two were broken off at the same place. */
export const breach = (up: number, n: number, side: number) => (up > WAY - 2 ? 0 : gap(up) + 0.9 + 2.2 * hash2(n * 2.3 + 1, side + 5));

export interface Shape {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly steep: number;
  /** How high the sand is round it, and its top. */
  readonly level: number;
  readonly apex: number;
}

/** The inside, course by course. `out` goes from the pyramid's axes to the world's, `wide` is how far out its faces are. */
export function line(b: GeoBatch, o: Shape, courses: readonly { y: number; h: number }[], out: (x: number, y: number, z: number) => THREE.Vector3, wide: (y: number) => number, q: Random) {
  const tone = STONES.map(c => new THREE.Color(c)),
    colour = new THREE.Color(),
    /** One block of a wall. Four corners against the clock for whoever looks at it, and which way that is. */
    block = (p: readonly THREE.Vector3[], n: THREE.Vector3, light: number) => {
      const mid = V().addScaledVector(p[0], 0.25).addScaledVector(p[1], 0.25).addScaledVector(p[2], 0.25).addScaledVector(p[3], 0.25),
        v = 0.2 + q() * 0.25,
        off = (q() - 0.5) * 0.5,
        G = p.map(c => {
          const k = v + (q() < 0.2 ? q() * 1.2 : 0),
            to = V().subVectors(mid, c);
          return c.clone().addScaledVector(to.normalize(), k * 1.4).addScaledVector(n, off);
        }),
        F = p.map(c => c.clone().addScaledVector(n, -0.6));
      colour.copy(tone[(q() * 4) | 0]).multiplyScalar(light * (0.88 + q() * 0.24));
      quad(b, G[0], G[1], G[2], G[3], colour);
      for (let k = 0; k < 4; k++) {
        quad(b, F[k], F[(k + 1) % 4], G[(k + 1) % 4], G[k], colour);
        const j = b.gold.length - 6;
        b.gold[j] = b.gold[j + 1] = b.gold[j + 3] = -1;
      }
    },
    /** Cuts from `a` to `b` into blocks that long. */
    cuts = (a: number, c: number, long: number, n: number) => {
      const many = Math.max(1, Math.round(Math.abs(c - a) / long));
      return Array.from({ length: many + 1 }, (_, i) => (i === 0 ? a : i === many ? c : lerp(a, c, (i + (n % 2 ? 0.22 : -0.22) + (q() - 0.5) * 0.2) / many)));
    };
  courses.forEach(({ y, h }, n) => {
    const up = y - o.level;
    if (up < -16 || up > CAP) return;
    const next = courses[n + 1] ?? { y: y + h, h },
      r = room(up + h / 2),
      r1 = room(next.y - o.level + next.h / 2),
      long = h * 1.9,
      e = [breach(up, n, 0), breach(up, n, 1)],
      e1 = [breach(next.y - o.level, n + 1, 0), breach(next.y - o.level, n + 1, 1)],
      // dark further in and further up
      light = 0.42 - 0.2 * smooth(6, 50, up),
      shade = new THREE.Color(0x2a1a10),
      R = r + 0.55,
      /** What is behind the joints, or the day would show through them. */
      behind = (u0: number, u1: number, at: (u: number, yy: number, d: number) => THREE.Vector3) => quad(b, at(u1, y - 0.3, R), at(u0, y - 0.3, R), at(u0, y + h + 0.3, R), at(u1, y + h + 0.3, R), shade);
    for (let side = 0; side < 4; side++) {
      const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side],
        at = (u: number, yy: number, d: number) => out(u * c + d * s, yy, d * c - u * s),
        wall = (u0: number, u1: number) => {
          const list = cuts(u0, u1, long, n);
          for (let i = 0; i + 1 < list.length; i++) block([at(list[i + 1], y, r), at(list[i], y, r), at(list[i], y + h, r), at(list[i + 1], y + h, r)], inward, light);
        },
        inward = at(0, 0, -1).sub(at(0, 0, 0));
      // across the back, `u` runs the other way from `x`
      if (side === 2 && e[0]) wall(-r, -e[0]), wall(e[1], r), behind(-R - 0.6, -e[0] - 0.4, at), behind(e[1] + 0.4, R + 0.6, at);
      else wall(-r, r), behind(-R - 0.6, R + 0.6, at);
      // the course above stands in over this one
      if (r - r1 > 0.05) quad(b, at(R + 0.6, y + h, R + 0.6), at(-R - 0.6, y + h, R + 0.6), at(-r1, y + h, r1 - 0.4), at(r1, y + h, r1 - 0.4), colour.multiplyScalar(0.8));
      if (side !== 2 || !e[0]) continue;
      // the way in, through all that lies between the room and the slope
      const far = wide(y) - 0.6;
      for (const k of [0, 1]) {
        const x = k ? e[1] : -e[0],
          x1 = k ? e1[1] : -e1[0],
          to = at(k ? -1 : 1, 0, 0).sub(at(0, 0, 0)),
          list = cuts(r, far, long, n + k),
          back = x + (k ? 0.55 : -0.55),
          [d0, d1] = k ? [r - 0.1, far] : [far, r - 0.1];
        quad(b, at(back, y - 0.3, d0), at(back, y - 0.3, d1), at(back, y + h + 0.6, d1), at(back, y + h + 0.6, d0), shade);
        quad(b, at(back, y + h + 0.55, d0), at(back, y + h + 0.55, d1), at(x1, y + h + 0.55, d1), at(x1, y + h + 0.55, d0), shade);
        for (let i = 0; i + 1 < list.length; i++) {
          const [a, d] = k ? [list[i], list[i + 1]] : [list[i + 1], list[i]],
            deep = light + 0.4 * smooth(r, far, (a + d) / 2);
          block([at(x, y, a), at(x, y, d), at(x, y + h, d), at(x, y + h, a)], to, deep);
          // what hangs over it
          const over = [at(x - (k ? -0.4 : 0.4), y + h, a), at(x - (k ? -0.4 : 0.4), y + h, d), at(x1, y + h, d), at(x1, y + h, a)];
          block(over, V(0, -1, 0), deep * 0.8);
        }
      }
    }
  });
  // the slab that closes it
  const w = room(CAP) + 1;
  colour.copy(tone[0]).multiplyScalar(0.2);
  quad(b, out(-w, o.level + CAP + 2, w), out(-w, o.level + CAP + 2, -w), out(w, o.level + CAP + 2, -w), out(w, o.level + CAP + 2, w), colour);
}

/** What of it stops things. It is the only thing out there that is flown into rather than round, so that round stones won't do. */
export class Robbed {
  constructor(readonly o: Shape) {}
  /** How far a point is from the stone, or below 0 inside that. The sand on the floor is not counted. */
  far(x: number, y: number, z: number) {
    const { o } = this,
      dx = x - o.x,
      dz = z - o.z,
      C = Math.cos(o.turn),
      S = Math.sin(o.turn),
      u = Math.abs(dx * C - dz * S),
      w = dx * S + dz * C,
      m = Math.max(u, Math.abs(w)),
      up = y - o.level,
      hall = Math.min(ROOM - m, (ROOM - (up - STRAIGHT) * LEAN - m) * SLANT, CAP - up),
      way = up > WAY ? -99 : Math.min(gap(up) - u, WAY - up, -w - 20);
    return Math.max((m - (o.apex - y) / o.steep) * (o.steep / Math.hypot(1, o.steep)), hall, way);
  }
  /** Which way is out of the stone, there. */
  away(p: THREE.Vector3, n: THREE.Vector3) {
    const { x, y, z } = p,
      e = 0.4;
    n.set(this.far(x + e, y, z) - this.far(x - e, y, z), this.far(x, y + e, z) - this.far(x, y - e, z), this.far(x, y, z + e) - this.far(x, y, z - e));
    return n.lengthSq() > 1e-6 ? n.normalize() : n.set(0, 1, 0);
  }
  /** Whether that is in the room, or on the way in. */
  within(p: THREE.Vector3) {
    const { o } = this;
    return Math.hypot(p.x - o.x, p.z - o.z) < 90 && p.y < o.apex - Math.max(Math.abs(p.x - o.x), Math.abs(p.z - o.z)) * 0.7 && this.far(p.x, p.y, p.z) > 0;
  }
  /** Where the glass hangs. */
  get heart() {
    return V(this.o.x, this.o.level + 19, this.o.z);
  }
  /** Straight out of the way in, `far` metres from the middle. */
  mouth(far: number, up = 14) {
    const { o } = this;
    return V(o.x - Math.sin(o.turn) * far, o.level + up, o.z - Math.cos(o.turn) * far);
  }
}

/** The light that the glass throws round the room: slips of split colour that wander over the walls. A skin just inside them, in the pyramid's own axes. */
export function caustics(o: Shape, lit: { value: number }) {
  const pos: number[] = [],
    p = (x: number, up: number, z: number) => pos.push(x, up, z),
    rows = [-8, STRAIGHT, CAP].map(up => [up, room(up) - 1.1] as const);
  for (let i = 0; i < 2; i++) {
    const [y, r] = rows[i],
      [y1, r1] = rows[i + 1];
    for (const [c, s] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) for (const [u, k] of [[-1, 0], [1, 1], [1, 0], [-1, 0], [-1, 1], [1, 1]]) {
      const [w, up] = k ? [r1, y1] : [r, y];
      p((u * c + s) * w, up, (c - u * s) * w);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: TIME, uLit: lit },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        varying vec3 vP; uniform float uTime, uLit;
        float hash(float n){ return fract(sin(n * 91.7) * 4375.5); }
        void main(){
          if (vP.z < 0. && abs(vP.x) < 17. && vP.y < ${WAY.toFixed(1)} && -vP.z > abs(vP.x)) discard; // the way in
          vec3 d = vP - vec3(0., 19., 0.); float far = length(d); d /= far;
          float a = atan(d.x, d.z), e = asin(clamp(d.y, -1., 1.));
          vec3 c = vec3(.55, .62, .75) * .05;
          for (float i = 0.; i < 15.; i++) {
            // each comes off one part of the glass, turns with it, and is a slip: long one way, and split across the other
            float w = a - (i / 15. * 6.283 + hash(i) + .45 * sin(uTime * (.11 + .08 * hash(i + 3.)) + i));
            w = mod(w + 3.1416, 6.2832) - 3.1416;
            float h = e - (hash(i + 7.) * 1.15 - .28 + .1 * sin(uTime * .17 + i * 2.)), t = hash(i + 11.) * 3.14, C = cos(t), S = sin(t);
            vec2 q = vec2(w * cos(e) * C + h * S, h * C - w * cos(e) * S) / vec2(.10 + .16 * hash(i + 17.), .035 + .05 * hash(i + 19.));
            float in_ = smoothstep(1.15, .8, abs(q.x + .3 * q.y)) * smoothstep(1.1, .55, abs(q.y));
            c += in_ * (.45 + .55 * hash(i + 23.)) * pow(max(.5 + .5 * cos(q.y * 2.4 + vec3(-1.9, 0., 1.9)), 0.), vec3(1.4));
          }
          gl_FragColor = vec4(c * uLit * 26. / (far + 8.) * .62 * smoothstep(-8., 4., vP.y), 1.);
        }`,
    }),
  );
  m.position.set(o.x, o.level, o.z);
  m.rotation.y = o.turn;
  m.renderOrder = 2;
  return m;
}
