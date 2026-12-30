/* SKYHENGE GUARDIANS / walls.ts
   The walls across the tunnels under the lava (warren.ts), which any gun breaks. Each is a heap of separate pieces that stand out into the tunnel by
   metres, with lava pressing against the back of them, and there are three kinds: broken rock, the ends of basalt columns, and an old carved seal.
   Every shot tells: chips fly, the pieces round it work loose and are pushed out, fire spreads through them, some drop out and light comes through
   the holes. Then the rest gives way at once, all but the broken rim along the rock, which glows and cools.
     Barrier   one of them, where it stands and what is left of it */
import * as THREE from 'three';
import { noise } from './burrow';
import { AIR, BLAST, GL_AIR, LAMP } from './hewn';
import { TAU, clamp, hash2, lerp, rand, seeded, smooth } from './config';
import { GL_GRAIN, grain } from './grain';
import { GL_NOISE, TIME } from './textures';
import type { GameManager } from './main';

export type WallKind = 'rock' | 'basalt' | 'carved';
/** The most pieces to a wall, how far out they go (well into the rock round the tunnel), and how far out a piece has to be to stay behind as rim. */
const MOST = 52,
  R = 17.5,
  RIM = 11.4;
const _p = new THREE.Vector3(),
  _q = new THREE.Quaternion();

interface Piece {
  readonly x: number;
  readonly y: number;
  /** How far it stands out. */
  readonly h: number;
  readonly stays: boolean;
}
interface Shape {
  readonly geo: THREE.BufferGeometry;
  readonly rays: THREE.BufferGeometry;
  readonly pieces: readonly Piece[];
}

/* ---------------------------------------------------------------- building them */
type P2 = readonly [number, number];
type P3 = readonly [number, number, number];
/** What a block is like: how far it stands out in front and behind, how far its face leans and how it leans over as a whole, for each metre that it
    stands out, how much it swells, how rough it is, and how wide the gap round it is. */
interface Cut {
  readonly h: number;
  readonly back: number;
  readonly lean: P2;
  readonly over: P2;
  readonly swell: number;
  readonly rough: number;
  readonly gap: number;
}
/** Collects the pieces of one wall. */
class Heap {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly of: number[] = [];
  readonly more: number[] = [];
  readonly pieces: Piece[] = [];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  constructor(private readonly seed: number) {}
  private face(p: P3, q: P3, r: P3, i: number, mid: number, fire = 0) {
    const { a, b, c, n } = this,
      { x, y, stays } = this.pieces[i];
    n.crossVectors(b.fromArray(q).sub(a.fromArray(p)), c.fromArray(r).sub(a));
    if (n.lengthSq() < 1e-8) return;
    n.normalize();
    for (const v of [p, q, r]) {
      this.pos.push(...v);
      this.nor.push(n.x, n.y, n.z);
      this.of.push(i, x, y);
      this.more.push(mid, fire, stays ? 1 : 0);
    }
  }
  /** A boulder: `z` where its middle is, `m` how it lies and how big it is. */
  boulder(x: number, y: number, z: number, m: THREE.Matrix4, stays: boolean, h: number) {
    const i = this.pieces.push({ x, y, h, stays }) - 1,
      g = new THREE.IcosahedronGeometry(1, 2),
      p = g.attributes.position,
      v = Array.from({ length: p.count }, (_, k): P3 => {
        const q = this.a.fromBufferAttribute(p, k),
          // broken faces: what sticks out past a few planes is cut off
          { seed } = this;
        q.multiplyScalar(1 + 0.6 * (noise(q.x * 1.1 + i * 9, q.y * 1.1 + seed, q.z * 1.1) - 0.45) + 0.1 * (noise(q.x * 3.1 + i, q.y * 3.1, q.z * 3.1 + seed) - 0.5));
        for (let c = 0; c < 11; c++) {
          this.b.set(hash2(i, c) - 0.5, hash2(c, i + seed) - 0.5, hash2(i + 3, c + 7) - 0.5).normalize();
          const over = q.dot(this.b) - (0.56 + 0.22 * hash2(c + 4, i));
          if (over > 0) q.addScaledVector(this.b, -over * 0.97);
        }
        return q.applyMatrix4(m).toArray() as unknown as P3;
      });
    for (let k = 0; k < v.length; k += 3) this.face(v[k], v[k + 1], v[k + 2], i, z);
  }
  /** A block with an outline of its own, straight up out of the wall on both sides of it. */
  block(x: number, y: number, line: readonly P2[], s: Cut, stays: boolean) {
    const i = this.pieces.push({ x, y, h: s.h, stays }) - 1,
      { seed } = this,
      size = line.reduce((v, p) => v + Math.hypot(p[0] - x, p[1] - y), 0) / line.length,
      /** One ring of it: how far in from the outline, and at what share of its height. */
      ring = (inset: number, up: number, e: 1 | -1, h: number) =>
        line.map(([px, py]): P3 => {
          const far = Math.hypot(px - x, py - y) || 1,
            k = Math.max(0, 1 - (s.gap * (0.6 + 1.2 * noise(px * 0.5 + seed, py * 0.5, 3)) + inset * size) / far),
            X = lerp(x, px, k),
            Y = lerp(y, py, k),
            r = s.rough * up,
            z = h * up + ((X - x) * s.lean[0] + (Y - y) * s.lean[1]) * up + s.swell * (1 - Math.min(1, Math.hypot(X - x, Y - y) / size)) * up + r * (noise(X * 0.7, Y * 0.7, seed + up) - 0.5) * 2.4;
          return [X + z * s.over[0] + r * (noise(X * 0.8 + seed, Y * 0.8, up * 3 + 1) - 0.5) * 1.6, Y + z * s.over[1] + r * (noise(X * 0.8 + 9, Y * 0.8 + seed, up * 3 + 5) - 0.5) * 1.6, -e * z];
        });
    for (const e of [1, -1] as const) {
      const h = e > 0 ? s.h : s.back,
        rings = [ring(0, 0, e, h), ring(0, 0.5, e, h), ring(0, 0.95, e, h), ring(0.09, 1, e, h), ring(0.5, 1, e, h)],
        top = rings[rings.length - 1],
        mid = [0, 1, 2].map(q => top.reduce((v, p) => v + p[q], 0) / top.length) as unknown as [number, number, number];
      mid[2] -= e * s.swell * 0.25;
      line.forEach((_, k) => {
        const l = (k + 1) % line.length,
          tri = (p: P3, q: P3, r: P3) => (e < 0 ? this.face(p, q, r, i, -s.h * 0.45) : this.face(p, r, q, i, -s.h * 0.45));
        for (let g = 1; g < rings.length; g++) {
          // the short way across each four-cornered patch, now one and now the other, as rock breaks
          if ((k + g) % 2) {
            tri(rings[g][k], rings[g - 1][k], rings[g - 1][l]);
            tri(rings[g][k], rings[g - 1][l], rings[g][l]);
          } else {
            tri(rings[g][k], rings[g - 1][k], rings[g][l]);
            tri(rings[g][l], rings[g - 1][k], rings[g - 1][l]);
          }
        }
        tri(mid, top[k], top[l]);
      });
    }
  }
  /** Closes it with the lava that presses on the back of it, and gives light to every gap. */
  build(): Shape {
    const { pieces } = this,
      rng = seeded(this.seed + 77),
      at = (r: number, a: number): P3 => [Math.cos((a / 24) * TAU) * r, Math.sin((a / 24) * TAU) * r, 0],
      rows = [0, 3.5, 7, 10.5, 14, R];
    for (let g = 1; g < rows.length; g++)
      for (let k = 0; k < 24; k++) {
        this.face(at(rows[g - 1], k), at(rows[g], k), at(rows[g], k + 1), 0, 0, 1);
        this.face(at(rows[g - 1], k), at(rows[g], k + 1), at(rows[g - 1], k + 1), 0, 0, 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('aPiece', new THREE.Float32BufferAttribute(this.of, 3));
    geo.setAttribute('aMore', new THREE.Float32BufferAttribute(this.more, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 42);
    // blades of light out of the gaps, two and two across each other. Each belongs to a piece and shines as that goes
    const pos: number[] = [],
      ray: number[] = [];
    pieces.forEach((q, i) => {
      if (q.stays) return;
      for (const e of [1, -1])
        for (let k = 0; k < 2; k++) {
          const t = rng() * TAU + k * 1.6,
            w = 0.7 + rng() * 1.3,
            long = 13 + rng() * 13,
            ux = Math.cos(t) * w,
            uy = Math.sin(t) * w,
            x = q.x + (rng() - 0.5) * 3,
            y = q.y + (rng() - 0.5) * 3,
            ox = x * 1.55 + (rng() - 0.5) * 3,
            oy = y * 1.55 + (rng() - 0.5) * 3,
            A = [x - ux, y - uy, -e * 0.4],
            B = [x + ux, y + uy, -e * 0.4],
            D = [ox - ux * 2.6, oy - uy * 2.6, -e * long],
            E = [ox + ux * 2.6, oy + uy * 2.6, -e * long];
          for (const [p, u, v] of [[A, -1, 0], [B, 1, 0], [E, 1, 1], [A, -1, 0], [E, 1, 1], [D, -1, 1]] as [number[], number, number][]) {
            pos.push(...p);
            ray.push(i, u, v);
          }
        }
    });
    const rays = new THREE.BufferGeometry();
    rays.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    rays.setAttribute('aRay', new THREE.Float32BufferAttribute(ray, 3));
    rays.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 42);
    return { geo, rays, pieces };
  }
}
/** The seal: feathers of stone in rounds about a sun, each round standing out over the next. How far in and out each goes, how many, how high. */
const ROUNDS = [
  [9, 14.2, 19, 1.9],
  [5.6, 10.6, 14, 3.4],
  [2.4, 7, 9, 5],
] as const;
const made = new Map<string, Shape>();
/** The shape of one of a kind. `n`: which one, where a kind has more than one. */
function shape(kind: WallKind, n: number): Shape {
  const key = kind + n;
  let s = made.get(key);
  if (s) return s;
  const seed = 31 + n * 17,
    rng = seeded(seed * 101),
    h = new Heap(seed);
  if (kind === 'rock') {
    // a fall of boulders: big ones first, and smaller ones in what they leave open. Heavier at the bottom
    const got: { x: number; y: number; r: number }[] = [];
    for (let tries = 0; got.length < MOST && tries < 9000; tries++) {
      const big = got.length < 8 ? 5 : got.length < 22 ? 3.3 : 2.1,
        a = rng() * TAU,
        q = Math.sqrt(rng()) * 15.5,
        x = Math.cos(a) * q,
        y = Math.sin(a) * q,
        r = big * (0.85 + 0.35 * rng()) * lerp(1.12, 0.85, smooth(-12, 12, y));
      if (got.some(o => Math.hypot(o.x - x, o.y - y) < (o.r + r) * (tries > 6000 ? 0.7 : 0.82))) continue;
      got.push({ x, y, r });
      const z = -0.5 - (big > 4 ? 1.6 : 1.1) * r * 0.45 - 2.2 * rng() - 1.6 * smooth(6, -12, y);
      h.boulder(x, y, z, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng() * TAU, rng() * TAU, rng() * TAU)), new THREE.Vector3(r * 1.3, r * (1.02 + rng() * 0.3), r * (1.1 + rng() * 0.4))), Math.hypot(x, y) > RIM, -z + r * 0.8);
    }
  } else if (kind === 'basalt') {
    const D = 4.75,
      over: P2 = [n ? 0.34 : -0.3, -0.3];
    for (let j = 5; j >= -5; j--)
      for (let i = -4; i <= 4; i++) {
        const x = (i + (j & 1) * 0.5) * D + (rng() - 0.5) * 0.9,
          y = j * D * 0.866 + (rng() - 0.5) * 0.9;
        if (Math.hypot(x, y) > R - 0.6 || h.pieces.length >= MOST) continue;
        // in steps, the way they break, and longest where they come out of the rock at the side and below
        const tall = 1 + 7.5 * smooth(0.2, 0.92, noise(x * 0.13 + seed, y * 0.13, 6) * 0.62 + hash2(i + j * 9, seed) * 0.42 + 0.018 * (x * (n ? -1 : 1) - y)),
          wide = D * (0.5 + 0.1 * rng());
        h.block(
          x,
          y,
          Array.from({ length: 6 }, (_, k): P2 => {
            const a = ((k + 0.5) / 6) * TAU + (rng() - 0.5) * 0.3,
              r = wide * (1.04 + 0.2 * rng());
            return [x + Math.cos(a) * r, y + Math.sin(a) * r];
          }),
          { h: tall, back: 0.8 + 6 * hash2(seed, i + j * 9), lean: [(rng() - 0.5) * 0.5, (rng() - 0.5) * 0.5], over, swell: 0.15, rough: 0.1, gap: 0.05 },
          Math.hypot(x, y) > RIM,
        );
      }
  } else {
    // the frame it was set in, which outlasts it
    for (let k = 0; k < 9; k++) {
      const a = ((k + 0.5) / 9) * TAU + 0.35,
        half = (TAU / 9) * 0.485,
        [r0, r1] = [11.9 + rng() * 0.7, 17],
        line = [...[-1, -0.33, 0.33, 1].map((t): P2 => [Math.cos(a + t * half) * r1, Math.sin(a + t * half) * r1]), ...[1, 0.33, -0.33, -1].map((t): P2 => [Math.cos(a + t * half) * r0, Math.sin(a + t * half) * r0])];
      h.block(Math.cos(a) * 14.4, Math.sin(a) * 14.4, line, { h: 4 + rng() * 1.3, back: 3, lean: [(rng() - 0.5) * 0.1, (rng() - 0.5) * 0.1], over: [0, 0], swell: 0, rough: 0.2, gap: 0.16 }, true);
    }
    ROUNDS.forEach(([r0, r1, count, tall], q) => {
      for (let k = 0; k < count; k++) {
        const a = ((k + (q % 2) * 0.5) / count) * TAU + TAU / 4,
          mid = lerp(r0, r1, 0.52),
          half = (Math.PI / count) * mid * 0.99,
          c = Math.cos(a),
          e = Math.sin(a),
          // some have lost their point, and all have shifted
          short = rng() > 0.8 ? 0.62 + rng() * 0.2 : 1,
          side: P2[] = [[0, 0.42], [0.2, 0.7], [0.48, 1], [0.7, 1], [0.87, 0.68], [1, 0.12]],
          line = [...side.map(([t, w]) => [t, w]), ...side.slice().reverse().map(([t, w]) => [t, -w])].map(([t, w]): P2 => {
            const r = r0 + (r1 - r0) * Math.min(t, short + 0.12 * (w - 0.3) * (short < 1 ? 1 : 0)),
              v = w * half;
            return [c * r - e * v, e * r + c * v];
          });
        h.block(c * mid, e * mid, line, { h: tall * (0.9 + 0.25 * rng()), back: tall * 0.6, lean: [(rng() - 0.5) * 0.16 - c * 0.13, (rng() - 0.5) * 0.16 - e * 0.13], over: [0, 0], swell: 0.55, rough: 0.12, gap: 0.09 }, false);
      }
    });
    h.block(0, 0, Array.from({ length: 16 }, (_, k): P2 => [Math.cos((k / 16) * TAU) * 3.1, Math.sin((k / 16) * TAU) * 3.1]), { h: 6.2, back: 4, lean: [0.05, 0.06], over: [0, 0], swell: 1.1, rough: 0.05, gap: 0.04 }, false);
  }
  made.set(key, (s = h.build()));
  return s;
}

/* ---------------------------------------------------------------- drawing them */
const GL_STATE = /* glsl */ `
  uniform vec2 uState[${MOST}]; uniform float uTime, uHit, uWorn, uPush, uBurst;
`;
const stone = (kind: WallKind) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    defines: { [kind.toUpperCase()]: 1 },
    uniforms: {
      uTime: TIME,
      uState: { value: Array.from({ length: MOST }, () => new THREE.Vector2()) },
      uHit: { value: 0 },
      uWorn: { value: 0 },
      uPush: { value: 1 },
      uBurst: { value: 0 },
      uU: { value: new THREE.Vector3() },
      uV: { value: new THREE.Vector3() },
      uLamp: LAMP,
      uBlast: BLAST,
      uGrain: { value: grain('rock') },
      ...AIR,
    },
    vertexShader: /* glsl */ `
      attribute vec3 aPiece, aMore; ${GL_STATE}
      varying vec3 vP, vN, vO, vL; varying vec4 vS; varying vec2 vC;
      vec3 spin(vec3 v, vec3 ax, float a){ float s = sin(a), k = cos(a); return v * k + cross(ax, v) * s + ax * dot(ax, v) * (1. - k); }
      void main(){
        vec2 st = uState[int(aPiece.x + .5)];
        float t = st.x, loose = st.y, id = aPiece.x, fire = aMore.y, r1 = fract(id * .377 + .13), r2 = fract(id * .618 + .41), r3 = fract(id * .271 + .77), fall = 0.;
        vec3 p = position, n = normal, c = vec3(aPiece.yz, aMore.x);
        vO = position; vL = normal; vC = aPiece.yz; vS = vec4(fire, t, loose, aMore.z);
        if (fire > .5) p.z -= uPush * uWorn * 2.2 * max(0., 1. - dot(p.xy, p.xy) / 170.) * (.8 + .2 * sin(uTime * 7. + p.x));
        else if (t > 0. && aMore.z < .5) {
          // out it goes: towards whoever shot at it while the wall stands, and with the rest, mostly the other way and to the sides
          vec3 ax = normalize(vec3(r1 - .5, r2 - .5, r3 - .5) + .01);
          bool last = uBurst > 0. && uBurst >= t - .12;
          float go = last ? (r1 > .25 ? 1. : -.4) * (9. + 17. * r2) : -(1. + 3.5 * r2);
          float a = t * (last ? 3. + 5. * r3 : 1.5 + 3. * r3);
          p = spin(p - c, ax, a) * (1. - smoothstep(.95, 1.5, t)); n = spin(n, ax, a);
          p += c + vec3(normalize(aPiece.yz + .01) * t * (last ? 9. + 8. * r3 : 1.5 + 3. * r3), uPush * go * t * (1. - .25 * t));
          fall = (last ? 11. : 21.) * t * t;
        } else {
          float k = loose * (aMore.z > .5 ? .35 : 1.);
          vec3 ax = normalize(vec3(r1 - .5, r2 - .5, (r3 - .5) * .4) + .01);
          p = spin(p - c, ax, k * .2 * (r3 + .3) + uHit * k * .05 * sin(uTime * 60. + id * 9.)) + c; n = spin(n, ax, k * .2 * (r3 + .3));
          p.z -= uPush * k * (.35 + 1.1 * r1);
          p.xy += vec2(sin(uTime * 71. + id * 5.), cos(uTime * 83. + id * 3.)) * .09 * uHit * k;
        }
        vec4 w = modelMatrix * vec4(p, 1.); w.y -= fall;
        vP = w.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime, uHit, uWorn, uBurst; uniform vec3 uLamp; uniform vec4 uBlast; varying vec3 vP, vN, vO, vL; varying vec4 vS; varying vec2 vC;
      uniform vec3 uU, uV; // which way its own sides lie
      ${GL_NOISE}
      ${GL_GRAIN}
      ${GL_AIR}
      float fire(vec2 q, float t){ return vn(q * .42 + vec2(t * .5, -t * .8)) * .55 + vn(q * 1.35 - vec2(t * .9, t * 1.3)) * .45; }
      void main(){
        bool lava = vS.x > .5;
        if (lava && uBurst > 0.) discard;
        vec3 c; vec3 eye = cameraPosition - vP; float far = length(eye); eye /= far;
        float flick = fire(vO.xy, uTime), beat = .8 + .2 * sin(uTime * 2.1 + vO.x * .3 + vO.y * .2);
        if (lava) {
          float k = flick + uWorn * .2 + uHit * .07;
          c = mix(vec3(.55, .05, .01), vec3(2.2, .55, .05), smoothstep(.28, .55, k)); c = mix(c, vec3(3., 1.5, .32), smoothstep(.55, 1., k)); c *= beat;
        } else {
          vec3 n = normalize(gl_FrontFacing ? vN : -vN), lean = vec3(0.), own = vec3(vO.xy + vS.w * 3., vO.z);
          float cap = smoothstep(.55, .85, abs(vL.z)), z = abs(vO.z), gold = 0.;
          vec2 g = grainAt(own, abs(vL), .055, lean, 1.), fine = grainAt(own.zxy + 3., abs(vL.zxy), .19, lean, .5 * exp(-far * .02));
          float edge = (g.y - .5) * 2., grit = g.x * .65 + fine.x * .35;
          vec3 body;
          #ifdef ROCK
            // each its own shade of what cooled here, burnt black at the back
            body = mix(vec3(.10, .07, .095), vec3(.36, .235, .20), pow(fract(vC.x * 3.7 + vC.y * 1.9), 1.5)) * mix(.62, 1.3, grit) * mix(.8, 1.08, smoothstep(-.6, .5, edge));
            body *= mix(.35, 1., smoothstep(.5, 4., z)); lean *= .55;
          #endif
          #ifdef BASALT
            // straight sides with a break across them every so often, and paler tops
            float joint = abs(fract(z * .36 + .35 * vn(vO.xy * .9) + fract(floor(vO.x * .21) * .37)) - .5);
            body = mix(vec3(.115, .115, .15), vec3(.30, .28, .31), cap) * mix(.6, 1.35, grit) * mix(.45, 1., smoothstep(.0, .07, joint + cap));
          #endif
          #ifdef CARVED
            // which feather of which round it is, and how far along it and across it
            float ring = length(vC), t = 0., f = 0.; vec2 way = ring > .1 ? vC / ring : vec2(0., 1.);
            body = vec3(.42, .33, .27);
            if (ring > .1 && ring < 13.) {
              vec2 span = ring < 6. ? vec2(${ROUNDS[2][0]}, ${ROUNDS[2][1]}) : ring < 9.5 ? vec2(${ROUNDS[1][0]}, ${ROUNDS[1][1]}) : vec2(${ROUNDS[0][0]}, ${ROUNDS[0][1]});
              t = (dot(vO.xy, way) - span.x) / (span.y - span.x); f = dot(vO.xy, vec2(-way.y, way.x));
              vec3 paint = ring < 6. ? vec3(.82, .70, .52) : ring < 9.5 ? vec3(.70, .56, .40) : vec3(.78, .66, .49), dip = ring < 6. ? vec3(.70, .13, .05) : ring < 9.5 ? vec3(.04, .25, .26) : vec3(.66, .14, .06);
              paint = mix(paint, dip, smoothstep(.70, .73, t + .02 * sin(f * 9.)) * step(t, .9)); 
              float worn = smoothstep(.22, .55, vn(vO.xy * .55 + 7.) * .5 + vn(vO.xy * 1.9) * .2 + g.x * .45);
              body = mix(body, paint, worn * cap);
              // the quill is gold, and the barbs are cut
              gold = smoothstep(.17, .11, abs(f)) * cap * step(t, .93) * smoothstep(.1, .4, worn);
              float barb = sin((t * (span.y - span.x) - abs(f) * 1.1) * 8.5);
              lean += vec3(way * barb * .3 + vec2(-way.y, way.x) * sign(f) * smoothstep(.45, .1, abs(f)) * .5, 0.) * cap; body *= 1. - .16 * smoothstep(.2, 1., barb) * cap;
            } else if (ring < .1) { float q = length(vO.xy); gold = cap * (1. - smoothstep(.05, .0, abs(fract(q * .8) - .5) - .12)); body = mix(body, vec3(.62, .13, .06), .8); lean += vec3(normalize(vO.xy + .001) * sin(q * 5.) * .5, 0.) * cap; }
            else gold = smoothstep(.30, .22, abs(length(vO.xy) - 12.9)) * cap * smoothstep(.3, .5, g.x + .1);
            body *= mix(.72, 1.18, grit) * mix(.6, 1.1, smoothstep(-.6, .3, edge));
          #endif
          vec3 m = normalize(n - (uU * lean.x + uV * lean.y + cross(uU, uV) * lean.z) * mix(1.6, .9, gold));
          // the ship's lamp from the front, and what the lava lights: the sides of the gaps, deep down more than at the top
          vec3 to = uLamp - vP; float d = length(to), lamp = max(dot(m, to / d) * .8 + .2, 0.) * exp(-d * .032);
          float open = smoothstep(-.5, 4.5, z) * mix(.75, 1., cap); // little gets down between them
          vec3 light = vec3(.085, .055, .06) + vec3(1.05, .95, .86) * lamp * mix(.25, 1., open) + vec3(.62, .40, .30) * pow(max(0., dot(m, vec3(.36, .80, .0) + .48 * -sign(vO.z) * cross(uU, uV))), 1.4) * (.2 + .8 * open) + vec3(.62, .17, .045) * max(0., -m.y * .8 - .05);
          float deep = exp(-z * mix(.40, .27, uWorn)), leak = deep * mix(1.25, .3, cap) * (.5 + 1.1 * flick) * beat * (1. + .8 * uWorn + .45 * uHit + .6 * vS.z);
          leak = mix(leak, .8 * exp(-uBurst * .55) * (.4 + flick) * (1. - .5 * cap) + .08, step(.0001, uBurst)) * (1. - smoothstep(.02, .3, vS.y) * (1. - vS.w));
          vec3 blast = uBlast.xyz - vP; float bd = length(blast);
          light += vec3(2., .72, .2) * uBlast.w * exp(-bd * .06) * (.35 + .65 * max(0., dot(m, blast / max(bd, .1))));
          c = body * light;
          if (gold > .02) { vec3 r = reflect(-eye, m); c = mix(c, vec3(1., .72, .30) * (vec3(.10, .07, .05) + 1.5 * lamp * (.35 + pow(max(0., dot(r, to / d)), 5.) * 2.6) + vec3(1.4, .5, .12) * smoothstep(.2, -.8, r.y) * .4), gold); }
          c += mix(vec3(1.3, .17, .015), vec3(3.2, 1.25, .2), smoothstep(.35, 1.3, leak)) * leak * leak * .95 * (.35 + body.r * 1.6);
          // cracks of its own, wider the looser it is
          float slack = vS.z;
          #ifdef ROCK
            slack = max(slack, .42 * smoothstep(.45, .7, vn(vO.xy * .16 + 3.))); // lava that has not cooled through
          #endif
          float split = smoothstep(mix(-.93, -.30, slack), mix(-1.05, -.62, slack), edge) * smoothstep(.02, .3, slack) * step(vS.y, .0001);
          c += mix(vec3(2.4, .5, .05), vec3(3.8, 1.9, .5), flick) * split * beat;
          c += vec3(.5, .13, .02) * uHit * vS.z * .8;
          c *= 1. - .6 * smoothstep(.6, 1.3, vS.y) * (1. - vS.w);
        }
        gl_FragColor = vec4(inAir(c, far), 1.);
      }
    `,
  });
const beams = (m: THREE.ShaderMaterial) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: m.uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aRay; ${GL_STATE} varying vec3 vR; varying float vK;
      void main(){
        vec2 st = uState[int(aRay.x + .5)]; vR = aRay;
        vK = (st.x > 0. ? .95 : .38 * smoothstep(.15, 1., st.y)) * step(.0, -position.z * uPush) * (uBurst > 0. ? exp(-uBurst * 3.5) : 1.) * (.8 + .5 * uHit) * (.75 + .25 * sin(uTime * 5. + aRay.x * 2.));
        vec3 p = position; if (vK < .01) p = vec3(0.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vR; varying float vK;
      void main(){
        // along the rim of a sheet seen edge on, both can come in far outside
        float s = max(0., 1. - abs(vR.y)), far = clamp(vR.z, 0., 1.);
        gl_FragColor = vec4(mix(vec3(1.5, .72, .22), vec3(1., .24, .04), far) * vK * s * s * pow(1. - far, 1.7) * .3, 1.);
      }
    `,
  });

/* ---------------------------------------------------------------- one that stands in the way */
export class Barrier {
  readonly root = new THREE.Group();
  whole = true;
  /** How much of it is worn away, from 0 to 1. */
  worn = 0;
  private readonly shape: Shape;
  private readonly inner: number;
  private readonly u: Record<string, THREE.IUniform>;
  private readonly state: THREE.Vector2[];
  private gone = 0;
  private cool = 9;
  /** `p` the middle of it, `d` the way the tunnel goes, `r` how wide the tunnel is there. */
  constructor(
    readonly p: THREE.Vector3,
    readonly d: THREE.Vector3,
    readonly r: number,
    readonly kind: WallKind,
    n: number,
    turn: number,
  ) {
    const s = (this.shape = shape(kind, n)),
      m = stone(kind);
    this.u = m.uniforms;
    this.state = m.uniforms.uState.value;
    this.inner = s.pieces.filter(q => !q.stays).length;
    const body = new THREE.Mesh(s.geo, m),
      rays = new THREE.Mesh(s.rays, beams(m));
    rays.renderOrder = 3;
    this.root.add(body, rays);
    this.root.position.copy(p);
    // up is up, but for the turn it is given: the carved ones stand straight
    this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(d, _p.set(0, 0, 0), new THREE.Vector3(0, 1, 0)));
    this.root.rotateZ(turn);
    this.root.visible = false;
    m.uniforms.uU.value.set(1, 0, 0).applyQuaternion(this.root.quaternion);
    m.uniforms.uV.value.set(0, 1, 0).applyQuaternion(this.root.quaternion);
  }
  /** Where a piece of it is in the world. */
  private spot(i: number, to: THREE.Vector3) {
    const q = this.shape.pieces[i];
    return to.set(q.x, q.y, this.u.uPush.value * -q.h).applyQuaternion(this.root.quaternion).add(this.p);
  }
  /** Hit at a point by somebody at `from`, which leaves `left` of it, from 1 to 0. */
  hit(at: THREE.Vector3, from: THREE.Vector3, left: number, hard: number, game: GameManager) {
    const { fx, audio } = game,
      push = (this.u.uPush.value = _p.subVectors(from, this.p).dot(this.d) < 0 ? 1 : -1),
      { pieces } = this.shape;
    this.worn = 1 - left;
    this.u.uHit.value = 1;
    const l = at.clone().sub(this.p).applyQuaternion(_q.copy(this.root.quaternion).invert()),
      near = pieces.map((q, i) => ({ i, d: Math.hypot(q.x - l.x, q.y - l.y) })).sort((a, b) => a.d - b.d);
    for (const { i, d } of near) this.state[i].y = clamp(this.state[i].y + hard * 2.4 * Math.exp(-d / 4.2), this.worn * 0.35, 1);
    // chips and dust off the face of it, every time
    const x = at.x - this.d.x * push * 1.5,
      y = at.y,
      z = at.z - this.d.z * push * 1.5;
    this.chips(x, y, z, -push, 5, game);
    if (Math.random() < 0.6) fx.puff(x, y, z, -this.d.x * push * 5 + rand(-2, 2), rand(0, 3), -this.d.z * push * 5 + rand(-2, 2), rand(0.5, 0.9), rand(1.2, 2.4), 0.2, 0.13, 0.12);
    BLAST.value.set(x - this.d.x * push * 3, y, z - this.d.z * push * 3, Math.max(BLAST.value.w, 0.16));
    const want = Math.floor(this.worn ** 1.25 * 0.5 * this.inner);
    for (const { i } of near) {
      if (this.gone >= want) break;
      if (pieces[i].stays || this.state[i].x) continue;
      this.state[i].x = 0.001;
      this.gone++;
      this.spot(i, _p);
      this.chips(_p.x, _p.y, _p.z, -push, 9, game);
      for (let k = 0; k < 8; k++) fx.spark(_p.x + rand(-1, 1), _p.y + rand(-1, 1), _p.z + rand(-1, 1), -this.d.x * push * rand(6, 24) + rand(-5, 5), rand(-3, 8), -this.d.z * push * rand(6, 24) + rand(-5, 5), rand(0.4, 0.9), rand(0.12, 0.34), 3.8, rand(1.1, 2.2), 0.2, 12);
      audio.thud(0.7);
    }
  }
  private chips(x: number, y: number, z: number, e: number, n: number, { fx }: GameManager) {
    const [r, g, b] = this.kind === 'carved' ? [0.42, 0.33, 0.24] : this.kind === 'basalt' ? [0.17, 0.17, 0.21] : [0.24, 0.16, 0.16],
      { d } = this;
    for (let i = 0; i < n; i++) {
      const k = e * rand(5, 20);
      fx.shard(x + rand(-1, 1), y + rand(-1, 1), z + rand(-1, 1), d.x * k + rand(-7, 7), d.y * k + rand(-2, 9), d.z * k + rand(-7, 7), rand(0.6, 1.4), rand(0.16, 0.62), r, g, b);
      if (i % 2) fx.spark(x, y, z, d.x * k + rand(-9, 9), rand(-3, 11), d.z * k + rand(-9, 9), rand(0.25, 0.6), rand(0.07, 0.18), 3.6, rand(1, 2), 0.25, 14);
    }
  }
  /** What was left of it goes, and what pressed on it comes through. */
  burst(game: GameManager) {
    const { fx, audio, rig } = game,
      { p, d } = this,
      push = this.u.uPush.value as number;
    this.whole = false;
    this.worn = 1;
    this.cool = 0.001;
    this.shape.pieces.forEach((q, i) => {
      this.state[i].y = 1;
      if (q.stays || this.state[i].x) return;
      this.state[i].x = 0.001;
      this.spot(i, _p);
      this.chips(_p.x, _p.y, _p.z, i % 3 ? push : -push, 5, game);
    });
    // gobs of lava through the hole, and drops off the rim of it long after
    for (let i = 0; i < 90; i++) {
      const a = rand(TAU),
        r = Math.sqrt(Math.random()) * 9,
        k = -push * rand(4, 40);
      _p.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(this.root.quaternion).add(p);
      fx.spark(_p.x, _p.y, _p.z, d.x * k + rand(-9, 9), rand(-3, 15), d.z * k + rand(-9, 9), rand(0.6, 1.5), rand(0.16, i % 5 ? 0.42 : 0.9), 4, rand(1.1, 2.4), 0.22, 17, 0.3);
    }
    for (let i = 0; i < 14; i++) fx.puff(p.x + rand(-7, 7), p.y + rand(-6, 6), p.z + rand(-7, 7), d.x * push * rand(0, 9) + rand(-5, 5), rand(-1, 5), d.z * push * rand(0, 9) + rand(-5, 5), rand(1, 2), rand(3, 6), i % 3 ? 0.2 : 0.55, i % 3 ? 0.13 : 0.2, i % 3 ? 0.12 : 0.07);
    fx.flash(p.x, p.y, p.z, 24, 0.32, 3.6, 1.6, 0.4);
    fx.shock(p.x, p.y, p.z, 30, 0.6, 2.8, 1, 0.25, false);
    BLAST.value.set(p.x, p.y, p.z, 1.7);
    audio.crack(p.x, p.z);
    audio.crumble();
    audio.boom(p.x, p.z);
    rig.shake(0.85);
    rig.punch(6);
  }
  mend() {
    this.whole = true;
    this.worn = this.gone = 0;
    this.cool = 9;
    this.u.uBurst.value = this.u.uHit.value = 0;
    for (const s of this.state) s.set(0, 0);
  }
  /** `near`: somebody is close enough to see it move. */
  update(dt: number, near: boolean, { fx }: GameManager) {
    const { u } = this;
    u.uHit.value = Math.max(0, u.uHit.value - dt * 6);
    u.uWorn.value += (this.worn - u.uWorn.value) * (1 - Math.exp(-9 * dt));
    if (!this.whole) u.uBurst.value = this.cool = Math.min(this.cool + dt, 60);
    for (const s of this.state) if (s.x) s.x = Math.min(s.x + dt, 1.6);
    if (!near) return;
    if (this.whole ? Math.random() < dt * (7 + 40 * this.worn) : this.cool < 9 && Math.random() < dt * 26 * Math.exp(-this.cool * 0.3)) {
      // cinders out of the gaps while it stands, and drops off the rim when it has gone
      const a = rand(TAU),
        r = this.whole ? Math.sqrt(Math.random()) * this.r * 0.85 : this.r * 0.86,
        push = u.uPush.value as number;
      _p.set(Math.cos(a) * r, this.whole ? Math.sin(a) * r : Math.abs(Math.sin(a)) * r, 0).applyQuaternion(this.root.quaternion).add(this.p);
      if (this.whole) fx.spark(_p.x, _p.y, _p.z, -this.d.x * push * rand(2, 9) + rand(-1, 1), rand(0.5, 4), -this.d.z * push * rand(2, 9) + rand(-1, 1), rand(0.8, 1.8), rand(0.06, 0.17), 3.4, rand(0.8, 1.8), 0.18, -1.5, 0.5);
      else fx.spark(_p.x, _p.y, _p.z, rand(-0.6, 0.6), 0, rand(-0.6, 0.6), rand(0.8, 1.4), rand(0.14, 0.3), 3.8, 1.3, 0.16, 15, 0);
    }
  }
}
