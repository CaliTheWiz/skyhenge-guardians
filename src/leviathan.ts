/* SKYHENGE GUARDIANS / leviathan.ts
   The body of the Void Whale: a humpback as long as an island chain, so large that a ship flies along it like along a cliff. It is one skin,
   drawn out over a spine that follows wherever its head has been. Over the skin the void has grown a crust of black glass, held on by
   crystals; round each crystal that breaks the crust burns away, and what comes out is the creature itself: midnight blue, gold and full of
   stars. How it swims and what it does is in whale.ts. */
import * as THREE from 'three';
import { AIR, GL_AIR } from './air';
import { carveGeometry } from './bake';
import { BEASTS } from './carvings';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import { REGAL, patinaMaterial } from './patina';
import { glRunes, runePage } from './runes';
import { folds } from './stream';
import { TIME } from './textures';
import { REGALIA, carving, plate } from './titan';
import { M } from './world';
import type { ShaderPatch } from './types';

/** It is drawn in a measure of its own, 100 from chin to tail, and this large. */
export const S = 48,
  /** Against what its hide and its crust are drawn for, which a ship sees from as near as ever. */
  BIG = S / 6,
  /** How far the crust burns away round a crystal, in metres. */
  BURNT = 104 * BIG;
/** Where along itself the hinge of its jaw is, its navel, and how long the jaw. */
const HZ = 17,
  NAVEL = -14,
  JAW = 30;
/** From the tips of its tail to its chin, in metres, and the places on its spine that bend. */
export const TAIL = -62 * S,
  CHIN = 47 * S,
  BONES = 20;
const STEP = (CHIN - TAIL) / (BONES - 1);
type Line = readonly (readonly [z: number, v: number])[];
const at = (k: Line, x: number) => {
  let i = 0;
  while (i < k.length - 2 && x > k[i + 1][0]) i++;
  return lerp(k[i][1], k[i + 1][1], smooth(k[i][0], k[i + 1][0], x));
};
/** Half its width, and how far it reaches over and under its spine. */
const HALF: Line = [[-52, 0.7], [-46, 1.3], [-36, 3.0], [-22, 6.6], [-8, 9.6], [6, 10.4], [17, 9.2]],
  OVER: Line = [[-52, 1.0], [-46, 2.0], [-36, 4.2], [-22, 7.4], [-8, 9.6], [6, 9.4], [17, 6.6]],
  UNDER: Line = [[-52, 1.0], [-46, 1.9], [-36, 3.8], [-22, 6.4], [-14, 7.6], [-8, 8.2], [17, 8]],
  HEAD: Line = [[17, 9.2], [26, 7.4], [36, 4.9], [43, 2.5], [46, 0.25]],
  BROW: Line = [[17, 6.6], [26, 4.0], [36, 2.3], [43, 1.3], [46, 0.15]];
/** Where the root of each fin is, on the right side. */
const ROOT = [8, -3, 7] as const;
/** How much of it there is at a place along it, in metres: to the side, over the spine and under it. */
export const girth = (z: number) => {
  const q = z / S;
  return q < HZ ? { side: at(HALF, q) * S, over: at(OVER, q) * S, under: at(UNDER, q) * S } : { side: at(HEAD, q) * S, over: (at(BROW, q) + 0.8) * S, under: lerp(8, 2, smooth(HZ, 46, q)) * S };
};

/** The crystals that hold the crust on: how far along, and where round it, 0 on its right, a quarter turn on its back. */
export const HOLDS: readonly (readonly [z: number, a: number])[] = [[30, 0.5], [16, 0.2], [16, 0.8], [3, 0.5], [-8, 0.12], [-8, 0.88], [-20, 0.5], [-32, 0.3], [-32, 0.7]].map(([z, a]) => [z * S, a * Math.PI] as const);
/** A place on its skin at rest, and the way straight off it. */
export const on = (z: number, a: number, off = 0) => {
  const f = (y: number, b: number) => {
    const g = girth(y);
    return V(g.side * Math.cos(b), g.over * Math.sin(b), y);
  };
  const p = f(z, a),
    n = V().crossVectors(f(z, a + 0.02).sub(p), f(z + 1, a).sub(p)).normalize();
  if (n.x * Math.cos(a) + n.y * Math.sin(a) < 0) n.negate();
  return { p: p.addScaledVector(n, off), n };
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/* ---------------------------------------------------------------------
   THE SKIN
   --------------------------------------------------------------------- */
const enum Kind {
  Skin,
  Mouth,
  Gold,
  Eye,
}
type Point = [x: number, y: number, z: number, glow?: number];
/** A sheet of points at a time. Built three times, with its mouth shut, half open and open, always in the same order. */
class Sheets {
  readonly pos: number[] = [];
  readonly how: number[] = [];
  readonly idx: number[] = [];
  /** Which fin a sheet is: -1, 1, or 0 for none. */
  fin = 0;
  add(nu: number, nv: number, f: (u: number) => (v: number) => Point, kind = Kind.Skin, flip = false) {
    const o = this.pos.length / 3;
    for (let i = 0; i <= nu; i++) {
      const row = f(i / nu);
      for (let j = 0; j <= nv; j++) {
        const p = row(j / nv);
        this.pos.push(p[0] * S, p[1] * S, p[2] * S);
        this.how.push(p[3] ?? 0, kind, this.fin, i / nu);
        if (i === nu || j === nv) continue;
        const a = o + i * (nv + 1) + j,
          b = a + nv + 1;
        if (flip) this.idx.push(a, a + 1, b, b, a + 1, b + 1);
        else this.idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
}
const pow = (c: number, k: number) => Math.sign(c) * Math.abs(c) ** k;
/** All of it with its mouth open as far as `gape`, from 0 to 1, and its throat full to go with it. */
function shape(gape: number) {
  const s = new Sheets(),
    th = gape * 1.25,
    full = 0.1 + 0.9 * gape;
  // its back, from flank to flank over the top
  s.add(84, 40, u => {
    const z = lerp(-52, HZ, u),
      w = at(HALF, z),
      h = at(OVER, z),
      keel = 0.5 * smooth(-50, -30, z) * (1 - smooth(-24, 0, z));
    return v => {
      const a = lerp(-0.075, 1.075, v) * Math.PI,
        c = Math.cos(a),
        n = Math.max(0, Math.sin(a));
      return [w * pow(c, 0.92), h * n ** 0.92 + keel * Math.exp(-((c / 0.12) ** 2)) + Math.min(0, Math.sin(a)) * 5, z];
    };
  });
  // its belly behind the navel
  s.add(34, 30, u => {
    const z = lerp(-52, NAVEL, u);
    return v => [at(HALF, z) * Math.cos(Math.PI * (1 + v)), at(UNDER, z) * Math.sin(Math.PI * (1 + v)), z];
  });
  // its throat: a row of slings from the navel to the chin, which past the hinge hang from the two bows of the jaw
  const PLEATS = 26,
    HINGE = 0.52,
    bow = (v: number) => {
      if (v < HINGE) {
        const t = v / HINGE,
          z = lerp(NAVEL, HZ, t);
        return { y: -0.5 * t, z, w: at(HALF, z), x: at(HALF, z) * 0.34 * full * Math.sin(Math.PI * t * 0.8), d: at(UNDER, z) + full * 9.5 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.62) ** 1.5 };
      }
      const t = (v - HINGE) / (1 - HINGE),
        l = t * JAW,
        cl = Math.sqrt(Math.max(0, 1 - t ** 3.2));
      return { y: -0.5 - Math.sin(th) * l + Math.sin(t * Math.PI) * 1.4, z: HZ + Math.cos(th) * l, w: Math.max(0.02, 9.2 * (1 + 0.3 * full * Math.sin(Math.PI * Math.min(1, t * 1.05))) * cl), x: 1.84 * full * cl * (1 - t), d: lerp(8 + full * 8.2, 0.9, smooth(0, 1, t) ** 0.8) * Math.sqrt(Math.max(0, 1 - t ** 5)) };
    },
    // the corner of the mouth is rounded off, or every pleat would have a kink in it
    sling = (v: number) => {
      const k = 0.13 * Math.min(1, v / 0.2, (1 - v) / 0.2),
        o = { y: 0, z: 0, w: 0, x: 0, d: 0 };
      for (let i = 0; i < 9; i++) {
        const q = bow(v + k * (i / 4 - 1));
        for (const j of ['y', 'z', 'w', 'x', 'd'] as const) o[j] += q[j] / 9;
      }
      return o;
    },
    chin = sling(1),
    bag = new THREE.CubicBezierCurve3(V(0, -7.6, NAVEL), V(0, -21, NAVEL + 2), V(0, chin.y - 7, chin.z - 30), V(0, chin.y - 0.8, chin.z)),
    low = (v: number) => {
      const q = sling(v),
        b0 = smooth(HINGE - 0.34, HINGE + 0.22, v) * th,
        s0 = smooth(-0.12, 1, 0),
        b = bag.getPoint((smooth(-0.12, 1, v) - s0) / (1 - s0), V()),
        k = full * Math.min(1, th);
      return { q, y: lerp(q.y - q.d * Math.cos(b0), b.y, k), z: lerp(q.z - q.d * Math.sin(b0), b.z, k) };
    },
    hang = (v: number, thin = 0) => {
      const { q, y, z } = low(v),
        dy = y - q.y,
        dz = z - q.z,
        L = Math.hypot(dy, dz) || 1,
        near = Math.sqrt(Math.min(1, (1 - v) * 6));
      return (x: number, out: number): Point => {
        const c = Math.cos(Math.PI * (1 + x)),
          n = Math.abs(Math.sin(Math.PI * x)),
          d = L * n ** 0.86 + out * n - thin,
          w = q.w - thin * 0.7 + (q.x + L * 0.1 * full) * n ** 0.8 * near;
        return [(w + out) * pow(c, 0.8), q.y + (dy / L) * d, q.z + (dz / L) * d];
      };
    };
  s.add(72, 182, v => {
    const put = hang(v),
      ends = smooth(0, 0.12, v) * (1 - smooth(0.93, 1, v));
    return x => {
      const edge = ends * Math.sin(Math.PI * clamp((x - 0.05) / 0.9, 0, 1)) ** 0.35,
        c = Math.cos(x * PLEATS * TAU),
        p = put(x, c * (0.3 + 0.32 * full) * edge + (c > 0.4 ? 0.12 * edge : 0));
      p[3] = edge * smooth(-0.35, -0.95, c) * (0.35 + 0.65 * smooth(0.05, 0.4, v));
      return p;
    };
  }, Kind.Skin, true);
  // the lining of its mouth, a little inside the throat, and the gullet behind that
  s.add(36, 36, v => {
    const put = hang(lerp(0.34, 0.985, v), 1);
    return x => put(lerp(0.03, 0.97, x), 0);
  }, Kind.Mouth, true);
  s.add(16, 28, u => {
    const k = (1 - u) ** 0.7,
      z = lerp(HZ + 1.5, -8, u);
    return v => {
      const a = v * TAU;
      return [at(HALF, HZ) * 0.97 * k * Math.cos(a), lerp(-0.5, -4, u) + (Math.sin(a) > 0 ? at(OVER, HZ) * 0.9 : 8) * k * Math.sin(a), z, u * u * 1.2];
    };
  }, Kind.Mouth);
  // its upper jaw: a long arched wedge, flat below
  const arch = (z: number) => {
    const t = (z - HZ) / 29;
    return -2.2 * t ** 2 + 1.2 * Math.sin(t * Math.PI) + gape * 5.5 * Math.max(0, t) ** 1.2;
  };
  s.add(44, 32, u => {
    const z = lerp(HZ, 46, u),
      ridge = 0.45 * (1 - smooth(40, 46, z));
    return v => {
      const c = Math.cos(v * Math.PI);
      return [at(HEAD, z) * pow(c, 0.9), arch(z) + at(BROW, z) * Math.sin(v * Math.PI) ** 0.8 + ridge * Math.exp(-((c / 0.1) ** 2)), z];
    };
  });
  s.add(32, 16, u => {
    const z = lerp(HZ - 4, 46, u);
    return v => {
      const x = Math.cos(v * Math.PI);
      return [at(HEAD, z) * x, arch(z) - 0.25 + 1.7 * (1 - x * x) * (1 - smooth(30, 46, z) * 0.7) - 0.9 * Math.exp(-((x / 0.16) ** 2)), z];
    };
  }, Kind.Mouth);
  // the bows of the lower jaw, a heavy lip to either side
  for (const k of [-1, 1])
    s.add(44, 12, u => {
      const q = sling(lerp(HINGE - 0.04, 0.999, u)),
        R = lerp(1.7, 0.95, u);
      return v => {
        const y = Math.cos(v * TAU) * R * 1.25;
        return [k * (q.w + 0.15) + Math.sin(v * TAU) * R * 0.75, q.y + y * Math.cos(th), q.z + y * Math.sin(th)];
      };
    }, Kind.Skin, k > 0);
  // its fins, a third as long as it is and knuckled in front, and the two halves of its tail
  const fin = (path: readonly (readonly [x: number, y: number, z: number, wide: number, twist: number])[], thick: number, knobs: number, side: number, n: number) => {
    const line = new THREE.CatmullRomCurve3(path.map(p => V(p[0] * side, p[1], p[2])));
    s.add(n, 20, u => {
      const p = line.getPoint(u),
        i = u * (path.length - 1),
        j = Math.min(path.length - 2, Math.floor(i)),
        wide = lerp(path[j][3], path[j + 1][3], smooth(0, 1, i - j)) * Math.sqrt(Math.max(0, 1 - u ** 14)),
        tw = lerp(path[j][4], path[j + 1][4], i - j);
      return v => {
        const lead = Math.cos(v * TAU),
          k = lead > 0 ? 1 + knobs * Math.max(0, Math.sin(u * 34)) ** 1.5 * (1 - u * 0.5) * lead : 1 + knobs * 0.15 * Math.sin(u * 40) * -lead,
          x = lead * wide * 0.5 * k,
          y = Math.sin(v * TAU) * thick * wide * 0.16 * (1 + lead * 0.45);
        return [p.x, p.y + y * Math.cos(tw) + x * Math.sin(tw), p.z + x * Math.cos(tw) - y * Math.sin(tw)];
      };
    }, Kind.Skin, side < 0);
  };
  for (const k of [-1, 1]) {
    s.fin = k;
    fin([[8, -3, 7, 8.5, 0.3], [15, -7, 4, 8.2, 0.25], [24, -11, -2, 7.2, 0.15], [33, -13, -10, 5.4, 0], [40, -12, -19, 2.2, -0.1]], 1, 0.16, k, 56);
    s.fin = 0;
    fin([[0, 0, -50, 7, 0], [4.5, 0.5, -52, 7.6, 0], [10, 1.2, -55.5, 5.6, 0], [15.5, 1.4, -60, 1.4, 0]], 0.8, 0.05, k, 30);
  }
  s.add(12, 14, u => {
    const c = 4.6 * (1 - u) ** 0.7,
      z = -25 - u * 4.5;
    return v => [Math.sin(v * TAU) * c * 0.13, at(OVER, -25) - 0.6 + u * 4.2, z + Math.cos(v * TAU) * c * 0.5];
  });
  // a curtain of gold blades down both sides of the upper jaw, folded away while its mouth is shut
  for (let i = 0; i < 50; i++)
    for (const k of [-1, 1]) {
      const u = (i + 0.5) / 50,
        z = lerp(HZ + 1, 45.3, u),
        long = (2.2 + 8.4 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.1)) ** 0.8) * Math.min(1, th * 1.2) * (0.94 + 0.12 * ((i * 0.618) % 1));
      s.add(5, 2, t => v => [k * (at(HEAD, z) - 0.25 - 0.1 * t * t * long * 0.4 + 0.14 * (1 - t) * (v === 0.5 ? 1 : 0)), arch(z) - 0.1 - t * long, z + (v - 0.5) * 0.9 * (1 - t * 0.86), t], Kind.Gold);
    }
  // its eyes, low and far back, just over the corner of the mouth, in rings of gold
  for (const k of [-1, 1]) {
    s.add(8, 12, u => v => [k * (9.35 + 0.36 * Math.cos(u * Math.PI * 0.5)), 1.2 + 0.45 * Math.sin(u * Math.PI * 0.5) * Math.sin(v * TAU), 15.2 + 0.83 * Math.sin(u * Math.PI * 0.5) * Math.cos(v * TAU), 1 - u], Kind.Eye);
    s.add(24, 6, u => v => [k * (9.42 + 0.24 * Math.sin(v * TAU)), 1.2 + (0.72 + 0.24 * Math.cos(v * TAU)) * Math.sin(u * TAU), 15.2 + (1.24 + 0.26 * Math.cos(v * TAU)) * Math.cos(u * TAU), 0.6], Kind.Gold);
  }
  return s;
}
function skin() {
  const poses = [0, 0.5, 1].map(shape),
    g = new THREE.BufferGeometry(),
    n = new THREE.BufferGeometry();
  poses.forEach((s, i) => {
    const p = new THREE.Float32BufferAttribute(s.pos, 3);
    n.setAttribute('position', p);
    n.setIndex(s.idx);
    n.deleteAttribute('normal');
    n.computeVertexNormals();
    g.setAttribute(i ? `pos${i}` : 'position', p);
    if (i !== 1) g.setAttribute(i ? 'normal1' : 'normal', n.attributes.normal);
  });
  g.setAttribute('how', new THREE.Float32BufferAttribute(poses[0].how, 4));
  g.setIndex(poses[0].idx);
  return g;
}

/* ---------------------------------------------------------------------
   THE SHADERS
   --------------------------------------------------------------------- */
/** Lays a point of the body at rest along the spine as it lies now. */
const GL_SPINE = /* glsl */ `
  uniform vec4 uBone[${BONES}], uWay[${BONES}]; uniform vec4 uFins; uniform vec3 uMeal;
  vec3 turned(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void laid(inout vec3 p, inout vec3 n, float fin, float u){
    if (fin != 0.) { // about its root: up and down, more so toward its tip, and forward and back
      vec3 r = vec3(${ROOT.map((v, i) => (v * S).toFixed(1) + (i ? '' : ' * fin')).join(', ')}); vec2 w = fin > 0. ? uFins.xy : uFins.zw;
      float a = fin * w.x * (.45 + .9 * u), b = -fin * w.y, c = cos(a), s = sin(a), k = smoothstep(0., .1, u); mat2 up = mat2(c, s, -s, c);
      vec3 q = p - r; q.xy = up * q.xy; n.xy = up * n.xy; c = cos(b); s = sin(b); up = mat2(c, s, -s, c); q.xz = up * q.xz; n.xz = up * n.xz; p = mix(p, r + q, k);
    }
    else { float e = (p.z - uMeal.x) / uMeal.z, k = uMeal.y * exp(-e * e); p.x *= 1. + k * .8; p.y *= 1. + k * (p.y < 0. ? 1. : .35); }
    float t = clamp((p.z - ${TAIL.toFixed(1)}) / ${STEP.toFixed(4)}, 0., ${(BONES - 1.001).toFixed(3)}); int i = int(t); float f = fract(t);
    vec3 b = uBone[i].xyz, c = uBone[i + 1].xyz, a = i > 0 ? uBone[i - 1].xyz : 2. * b - c, d = i < ${BONES - 2} ? uBone[i + 2].xyz : 2. * c - b;
    vec4 q = normalize(mix(uWay[i], uWay[i + 1] * sign(dot(uWay[i], uWay[i + 1])), f));
    p = .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f) + turned(q, vec3(p.xy, 0.));
    n = turned(q, n);
  }
`;
/** How much of the crust is gone at a point of the body at rest, from 0 to 1, and how near the burning edge of that is. */
const GL_FREED = /* glsl */ `
  uniform vec4 uHold[${HOLDS.length}];
  vec2 freed(vec3 p, float rough){
    float k = 0., e = 0.;
    for (int i = 0; i < ${HOLDS.length}; i++) { float d = uHold[i].w - distance(p, uHold[i].xyz) - rough * min(uHold[i].w, ${(26 * BIG).toFixed(1)}); k = max(k, smoothstep(0., 3., d)); e = max(e, exp(-d * d / 14.) * step(1., uHold[i].w) * smoothstep(${(BURNT * 1.07).toFixed(1)}, ${(BURNT * 0.93).toFixed(1)}, uHold[i].w)); } e *= 1. - k;
    return vec2(k, e);
  }
`;
/** Black glass, broken into plates as if it had set while it grew, with the void alight in the cracks. */
const GL_CRUST = /* glsl */ `
  vec2 r22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  // which way the plate there leans, how far its edge is, and a number of its own
  vec4 plates(vec2 u){
    vec2 g = floor(u), f = fract(u), id = vec2(0.); float a = 9., b = 9.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(float(x), float(y)), r = r22(g + o), q = o + r * .86 + .07 - f; float d = dot(q, q); if (d < a) { b = a; a = d; id = g + o; } else b = min(b, d); }
    vec2 r = r22(id + 31.); return vec4(r - .5, sqrt(b) - sqrt(a), fract(r.x * 7. + r.y * 3.));
  }
`;
const LIGHT = 'vec3(4.6, 2.9, 1.7)';

export class Leviathan {
  readonly root = new THREE.Group();
  /** Its spine: places in the world, from its tail to its chin, and how it is turned at each. */
  readonly bones = Array.from({ length: BONES }, () => V());
  readonly ways = Array.from({ length: BONES }, () => new THREE.Quaternion());
  /** How far open its mouth is, and how its eyes look: 0 the void's, 1 its own. */
  gape = 0;
  waking = 0;
  /** How loud it sings, 0 to 1: what is in its throat shines the brighter for it. */
  song = 0;
  /** Its fins: up and forward, right and left. */
  readonly fins = new THREE.Vector4();
  /** How far the crust has burnt away round each crystal, in metres. */
  readonly bare = HOLDS.map(() => 0);
  /** What it is swallowing: how far along it that is, how much it stretches its throat, and how long it is. */
  readonly meal = new THREE.Vector3(0, 0, 11 * S);
  private readonly own = {
    ...AIR,
    uBone: { value: Array.from({ length: BONES }, () => new THREE.Vector4()) },
    uWay: { value: Array.from({ length: BONES }, () => new THREE.Vector4()) },
    uHold: { value: HOLDS.map(([z, a]) => new THREE.Vector4(...on(z, a).p.toArray(), 0)) },
    uFins: { value: this.fins },
    uMeal: { value: this.meal },
    uGape: { value: 0 },
    uWaking: { value: 0 },
    uSong: { value: 0 },
    uTime: TIME,
    uFolds: { value: folds() },
    uRunes: { value: runePage() },
  };

  constructor() {
    const g = skin(),
      hide = new THREE.Mesh(g, this.hide());
    hide.frustumCulled = false;
    this.root.add(hide, this.thorns(), this.armour());
  }
  private hide() {
    const name = BEASTS.whale,
      wide = 13 * BIG;
    return new THREE.ShaderMaterial({
      uniforms: this.own,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 pos1, pos2, normal1; attribute vec4 how; uniform float uGape; ${GL_SPINE}
        varying vec3 vW, vN, vO; varying vec4 vHow; varying vec3 vUp;
        void main(){
          float g = uGape, a = (g - .5) * (g - 1.) * 2., b = -4. * g * (g - 1.), c = g * (g - .5) * 2.;
          vec3 p = position * a + pos1 * b + pos2 * c, n = normalize(mix(normal, normal1, g));
          vO = p; vHow = how; if (abs(how.y - 1.) < .5) p.xy *= 1. - .3 * uMeal.y; laid(p, n, how.z, how.w); vW = p; vN = n;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN, vO; varying vec4 vHow; uniform float uWaking, uSong, uTime, uGape; uniform sampler2D uFolds;
        ${GL_AIR} ${GL_FREED} ${GL_CRUST} ${glRunes({ named: name })}
        void main(){
          vec3 V = normalize(cameraPosition - vW), n = normalize(vN); n *= sign(dot(n, V) + 1e-5);
          float kind = floor(vHow.y + .5), far = distance(cameraPosition, vW);
          if (uGape > .3 && kind < .5 && dot(vN, V) < 0. && vO.z > ${(NAVEL * S).toFixed(1)} && vO.y < 0. && abs(vHow.z) < .5) kind = 1.; // its throat, from within
          // laid flat: along it, and round it from its back down either side
          float girth = max(length(vO.xy), 30.), round = atan(abs(vO.x), vO.y); vec2 u = abs(vHow.z) > .5 ? vO.xz : vec2(vO.z, round * mix(${(54 * BIG).toFixed(1)}, girth, .2) * sign(vO.x));
          vec4 a = texture2D(uFolds, u * .0016), b = texture2D(uFolds, u.yx * .0125 + .37), c = texture2D(uFolds, u * .06);
          float h = a.g * .5 + a.b * .3 + b.b * .2, fine = b.a * .6 + c.b * .4;
          vec3 T = normalize(dFdx(vW)), B = cross(n, T); float hh = b.b * 3. + b.g * 2. + fine * 1.1; vec2 lean = clamp(vec2(dFdx(hh), dFdy(hh)) / max(vec2(length(dFdx(vW)), length(dFdy(vW))), 1e-3), -.7, .7);
          vec3 o; float L, rim;
          vec2 free = freed(vO, a.a * .6 + b.g * .4); if (kind > .5) free = vec2(1., 0.);
          if (kind > 2.5) { // its eyes
            float lid = smoothstep(.1, .3, vHow.x); vec3 V2 = normalize(vN);
            o = mix(vec3(2.6, .32, 1.2), vec3(2.8, 1.7, .5), uWaking) * (.5 + .9 * pow(max(dot(n, V), 0.), 2.)) * (.75 + .25 * sin(uTime * 1.3));
          } else if (kind > 1.5) { // gold
            L = max(dot(n, uSun), 0.) * (.55 + .45 * sin(vO.z * ${(0.9 / BIG).toFixed(4)})); o = mix(vec3(.2, .1, .05), vec3(.5, .29, .09), vHow.x * vHow.x) * (${LIGHT} * L * .5 + vec3(.16, .1, .3) + vec3(1.6, .8, .3) * .3 * vHow.x) + vec3(3., 1.9, .7) * pow(max(dot(reflect(-V, n), uSun), 0.), 14.) * .6;
          } else if (kind > .5) { // inside, lit by what it has swallowed
            float ridge = .5 + .5 * sin(vO.z * ${(0.36 / BIG).toFixed(3)} + h * 3.), deep = smoothstep(${(150 * BIG).toFixed(1)}, ${(-40 * BIG).toFixed(1)}, vO.z);
            o = vec3(.09, .024, .06) * (.3 + h) * (vec3(1.9, 1.1, .45) * (.2 + 2.6 * deep * deep) * (.5 + .5 * ridge) + vec3(.1, .08, .3)); float down = step(.5, vHow.y) * vHow.x; o = o * (1. - .85 * smoothstep(0., .7, down)) + vec3(3.4, 1.9, .6) * smoothstep(.8, 1.2, down);
          } else {
            vec3 m = normalize(n - (T * lean.x + B * lean.y) * .55 * smoothstep(6000., 600., far));
            L = max(dot(m, uSun), 0.) * smoothstep(-.12, .25, dot(n, uSun)); rim = pow(1. - max(dot(m, V), 0.), 3.);
            float belly = smoothstep(1.7, 2.3, round) * (1. - smoothstep(.4, .6, abs(vHow.z)) * .4);
            // its own hide: midnight over, moonlit under, scarred and full of stars
            vec3 skin = mix(vec3(.026, .036, .11), vec3(.075, .1, .23), smoothstep(.3, .75, h + fine * .3)); skin = mix(skin, vec3(.42, .4, .5), belly * smoothstep(.36, .62, a.b + fine * .35)); skin = mix(skin, vec3(.3, .32, .42), smoothstep(.72, .8, b.a + a.a * .22) * .5);
            o = skin * (${LIGHT} * L + vec3(.16, .13, .42)) + vec3(.2, .34, 1.1) * rim * (.45 + .55 * max(dot(n, uSun), 0.)) + ${LIGHT} * pow(max(dot(reflect(-V, m), uSun), 0.), 30.) * .1;
            vec2 q = u * .034, id = floor(q), r = r22(id), e = fract(q) - .5 - (r - .5) * .6; float lit = smoothstep(.17, .02, length(e)) * step(.8, fract(r.x * 9.1 + r.y)) * (.55 + .45 * sin(uTime * (1. + r.y * 2.) + r.x * 30.));
            o += mix(vec3(.6, .9, 2.2), vec3(2.4, 1.6, .7), r.y) * lit * (1. - belly * .7) * smoothstep(4500., 1000., far);
            // and its name in gold down either flank
            float side = sign(vO.x), x = side * (vO.z - ${(4 * S).toFixed(1)}) / ${wide.toFixed(1)} + ${(name.length / 2).toFixed(1)}; vec2 w = vec2((fract(x) - .5) * 2.4, (vO.y - ${(13 * BIG).toFixed(1)}) / ${(wide * 0.52).toFixed(2)} * 1.4); // read from the tail on one side and from the head on the other
            float mark = abs(vHow.z) > .5 || abs(vO.x) < ${(10 * BIG).toFixed(1)} ? 0. : rune(named(int(floor(x))), w, dFdx(w), dFdy(w));
            o = mix(o, vec3(.8, .47, .13) * (${LIGHT} * L * .6 + .3) + vec3(1.5, .95, .32) * (.6 + .4 * sin(uTime * 1.1 - vO.z * .02)), mark);
            // the stars it has eaten shine out between the folds of its throat
            float flow = .5 + texture2D(uFolds, vec2(vO.z * .004 - uTime * .03, u.y * .004)).b;
            o += vec3(2., 1.2, .46) * pow(vHow.x, 1.6) * flow * 1.5;
            // over all that, the crust
            if (free.x < .999) {
              vec4 p = plates(u * vec2(.0052, .008) + (a.gb - .5) * 1.1), p2 = plates(u * .1 + 9.); float near = smoothstep(1600., 300., far), close = smoothstep(150., 30., far);
              vec3 k = normalize(n + (T * p.x + B * p.y) * .5 + (T * p2.x + B * p2.y) * .2 * near + (T * lean.x + B * lean.y) * .2);
              float l = max(dot(k, uSun), 0.) * smoothstep(-.1, .3, dot(n, uSun)), r = pow(1. - max(dot(k, V), 0.), 4.);
              vec3 g = mix(vec3(.022, .016, .04), vec3(.05, .036, .085), p.w) * (${LIGHT} * l + vec3(.3, .2, .6)) + ${LIGHT} * pow(max(dot(reflect(-V, k), uSun), 0.), 40.) * .5 + vec3(.34, .2, .95) * r * (.12 + .5 * p.w * p.w);
              // close to, it is glass that has flaked: rippled, with a sharp light along every flake
              if (close > 0.) { mat2 on = mat2(.8, .6, -.6, .8); vec4 e = texture2D(uFolds, on * u * .21), f = texture2D(uFolds, on * u * .9); float rip = sin(p2.z * 34. + e.g * 5. + p2.w * 9.) * .5 + .5; g *= mix(1., .45 + .9 * rip * (.5 + f.b), close); g += (vec3(.16, .1, .34) + ${LIGHT} * l * .12) * smoothstep(.75, 1., rip) * f.g * close * .16 + vec3(.2, .13, .42) * smoothstep(.05, .0, p2.z) * close * .35; }
              float away = smoothstep(1800., 5000., far), beat = .55 + .45 * sin(uTime * 1.7 - vO.z * .03 + p.w * 2.), wide = fwidth(p.z) * 1.3, crack = smoothstep(.016 + wide, .004, p.z) + pow(smoothstep(.12, .0, p.z), 2.) * .22 + smoothstep(.03, .008, p2.z) * .1 * near;
              g = mix(g, vec3(.006, .003, .012), smoothstep(.2, .06, p.z)); g += mix(vec3(.7, .14, 1.5), vec3(2.6, .3, 1.1), beat * p.w) * crack * (.3 + .7 * beat) * smoothstep(.42 + .1 * away, .7, a.b + .12 * beat) * (1. - .55 * away);
              g += vec3(2.2, 1.25, .42) * pow(vHow.x, 1.7) * (.35 + flow * 1.6) * (1.15 + uSong * 2.);
              o = mix(g, o, free.x);
            }
            o += vec3(2.6, .9, 1.7) * free.y * (.5 + .8 * fine);
          }
          gl_FragColor = vec4(misty(o, vW), 1.);
        }`,
    });
  }
  /** Splinters of the crust that stand off it: thick round the crystals and down its back. They go with it. */
  private thorns() {
    const r = seeded(41),
      pos: number[] = [],
      root: number[] = [],
      p = V(),
      x = V(),
      y = V(),
      put = (z: number, a: number, long: number, wide: number) => {
        const { p: at, n } = on(z, a, -5);
        n.add(V((r() - 0.5) * 0.7, (r() - 0.5) * 0.5, -0.55 * r())).normalize();
        x.set(n.z, 0, -n.x).normalize();
        y.crossVectors(n, x);
        const tip = at.clone().addScaledVector(n, long),
          rim = Array.from({ length: 5 }, (_, i) => {
            const b = (i / 5) * TAU + r() * 0.6;
            return at.clone().addScaledVector(x, Math.cos(b) * wide).addScaledVector(y, Math.sin(b) * wide * (0.6 + r() * 0.4));
          }),
          waist = rim.map(q => q.clone().lerp(tip, 0.55).addScaledVector(p.copy(q).sub(at), 0.28));
        const tri = (...c: THREE.Vector3[]) => c.forEach(v => (pos.push(v.x, v.y, v.z), root.push(at.x, at.y, at.z)));
        for (let i = 0; i < 5; i++) {
          const j = (i + 1) % 5;
          tri(rim[i], rim[j], waist[i]);
          tri(rim[j], waist[j], waist[i]);
          tri(waist[i], waist[j], tip);
        }
      };
    for (const [z, a] of HOLDS)
      for (let i = 0; i < 7; i++) {
        const b = (i / 7) * TAU + r(),
          d = (11 + r() * 9) * BIG * 0.8;
        put(z + Math.cos(b) * d, a + (Math.sin(b) * d) / (50 * BIG), (8 + r() * 11) * BIG * 0.8, (2 + r() * 2.2) * BIG * 0.8);
      }
    for (let i = 0; i < 90; i++) {
      const z = lerp(-46, 40, r()) * S,
        g = (girth(z).over / 58) * (0.6 + 0.4 * r());
      put(z, (0.5 + (r() - 0.5) * 0.9 * r() ** 0.4) * Math.PI, (6 + 12 * r() ** 2) * (0.4 + 0.6 * g), (1.5 + 3 * r()) * (0.4 + 0.6 * g));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('root', new THREE.Float32BufferAttribute(root, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        vertexShader: `attribute vec3 root; uniform float uGape; ${GL_SPINE} ${GL_FREED} varying vec3 vW, vN; varying float vUp; void main(){ vec3 p = root + (position - root) * (1. - freed(root, .3).x), n = normal; vUp = length(position - root); p.y += uGape * ${(5.5 * S).toFixed(1)} * pow(max(0., (root.z - ${(HZ * S).toFixed(1)}) / ${(29 * S).toFixed(1)}), 1.2) * step(0., root.y); laid(p, n, 0., 0.); vW = p; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
        fragmentShader: `varying vec3 vW, vN; varying float vUp; uniform float uTime; ${GL_AIR} void main(){ vec3 n = normalize(vN), V = normalize(cameraPosition - vW); float L = max(dot(n, uSun), 0.), r = pow(1. - max(dot(n, V), 0.), 3.);
          vec3 o = vec3(.036, .026, .06) * (${LIGHT} * L + vec3(.3, .2, .6)) + ${LIGHT} * pow(max(dot(reflect(-V, n), uSun), 0.), 30.) * .5 + vec3(.4, .22, 1.) * r * .6 + vec3(1.3, .2, .9) * exp(-vUp * .3) * (.5 + .3 * sin(uTime * 1.7)); gl_FragColor = vec4(misty(o, vW), 1.); }`,
      }),
    );
    m.frustumCulled = false;
    return m;
  }
  /** What it wore before any of this: carved plates with gold edges down its back and over its brow, and gold where a humpback has its bumps. */
  private armour() {
    const b = carving(5, 6),
      r = seeded(12),
      lay = (z: number, a: number, w: number, l: number, lift: number, colour: number) => {
        const { p, n } = on(z * S, a, 0.8),
          f = on((z - 1) * S, a, 0.8).p.sub(p).normalize().addScaledVector(n, lift).normalize(),
          x = V().crossVectors(f, n).normalize(),
          y = V().crossVectors(x, f).normalize();
        w *= S;
        l *= S;
        plate(b, [[-w * 0.42, -l * 0.5], [w * 0.42, -l * 0.5], [w * 0.55, l * 0.05], [w * 0.36, l * 0.42], [0, l * 0.77], [-w * 0.36, l * 0.42], [-w * 0.55, l * 0.05]], new THREE.Matrix4().makeBasis(x, f, y).setPosition(p), { deep: 3, rim: 1.9, colour, bend: v => void (v.z -= (v.x / w) ** 2 * w * 0.22) });
      };
    for (let i = 0; i < 15; i++) {
      const z = 14 - i * 3.9,
        k = 1 - i / 17;
      lay(z, Math.PI / 2, 5.6 * k + 1, 5.4 * k + 1.2, 0.1, i % 2 ? REGALIA.plate : REGALIA.lit);
      if (i < 11)
        for (const e of [-1, 1]) {
          lay(z - 1.6, Math.PI / 2 + e * 0.62, 4.6 * k + 0.6, 4.8 * k + 0.9, 0.08, i % 2 ? REGALIA.lit : REGALIA.plate);
        }
    }
    for (let i = 0; i < 6; i++) lay(20 + i * 4.1, Math.PI / 2, 5.4 * (1 - i / 7.5), 4.6 * (1 - i / 7.5) + 1, 0.06, i % 2 ? REGALIA.plate : REGALIA.lit);
    for (let i = 0; i < 34; i++) {
      const { p } = on((18 + r() * 25) * S, (r() < 0.5 ? 0.12 + r() * 0.25 : 0.88 - r() * 0.25) * Math.PI);
      b.add(new THREE.IcosahedronGeometry((0.28 + r() * 0.3) * S, 1), M(p.x, p.y, p.z), 0xffffff, { gold: 1 });
    }
    const patch: ShaderPatch = sh => {
        Object.assign(sh.uniforms, this.own);
        sh.vertexShader = `${GL_SPINE} ${GL_FREED} varying vec3 vRest, vLaid;\n${sh.vertexShader
          .replace('#include <beginnormal_vertex>', 'vec3 laidP = position, laidN = normal; float bareK = freed(position, .3).x; laidP -= normal * 7. * (1. - bareK); laid(laidP, laidN, 0., 0.); vRest = position; vLaid = laidP; vec3 objectNormal = laidN;')
          .replace('#include <begin_vertex>', 'vec3 transformed = laidP;')}`;
        sh.fragmentShader = `varying vec3 vRest, vLaid; ${GL_AIR} ${GL_FREED}\n${sh.fragmentShader
          .replace('void main() {', 'uniform sampler2D uFolds; void main() { if (freed(vRest, .3).x < .02) discard;')
          .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
            { // hammered and worn, and chased with fine gold lines that run from rim to rim
              vec2 u = vRest.xz; float n = texture2D(uFolds, u * .021).g * .6 + texture2D(uFolds, u * .11).b * .4, f = texture2D(uFolds, u * .5).a, w = fwidth(u.x) + fwidth(u.y);
              float run = abs(fract((abs(u.x) * .8 - u.y) / 13.) - .5) * 13., wire = smoothstep(.5 + w, .25, run) * smoothstep(1.6, .4, w), dark = 1. - step(.55, max(diffuseColor.r, diffuseColor.g) * 1.2);
              diffuseColor.rgb *= mix(1., .12 + .75 * n * (.5 + .9 * f), dark); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .36, .1), wire * dark * .8);
            }`)
          .replace('#include <fog_fragment>', 'gl_FragColor.rgb = misty(gl_FragColor.rgb, vLaid);')}`;
      },
      m = new THREE.Mesh(carveGeometry(b.build(), 0.5), patinaMaterial('obsidian', { envMapIntensity: 2.4 }, REGAL, patch, 'whale'));
    m.frustumCulled = false;
    return m;
  }

  /** Where a point of the body at rest is now. */
  place(z: number, x: number, y: number, to: THREE.Vector3, q?: THREE.Quaternion) {
    const t = clamp((z - TAIL) / STEP, 0, BONES - 1.001),
      i = Math.floor(t),
      f = t - i,
      { bones, ways } = this,
      b = bones[i],
      c = bones[i + 1],
      a = i ? bones[i - 1] : _a.copy(b).multiplyScalar(2).sub(c),
      d = i < BONES - 2 ? bones[i + 2] : _b.copy(c).multiplyScalar(2).sub(b),
      put = (k: 'x' | 'y' | 'z') => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f);
    const px = put('x'),
      py = put('y'),
      pz = put('z');
    _q.copy(ways[i]).slerp(ways[i + 1], f);
    if (q) q.copy(_q);
    return to.set(x, y, 0).applyQuaternion(_q).add(_c.set(px, py, pz));
  }
  /** A place along one of its fins, 0 at the root and 1 at the tip, on its right (1) or its left (-1). */
  tip(side: number, k: number, to: THREE.Vector3) {
    const up = side > 0 ? this.fins.x : this.fins.z,
      a = up * (0.45 + 0.9 * k),
      x = 32 * S * k,
      y = -9 * S * Math.sqrt(k);
    return this.place((ROOT[2] - 26 * k * k) * S, side * (ROOT[0] * S + x * Math.cos(a) - y * Math.sin(a)), ROOT[1] * S + x * Math.sin(a) + y * Math.cos(a), to);
  }
  /** Hands the shape it is in to the shaders. */
  lay() {
    const { own } = this;
    this.bones.forEach((b, i) => own.uBone.value[i].set(b.x, b.y, b.z, 0));
    this.ways.forEach((q, i) => own.uWay.value[i].set(q.x, q.y, q.z, q.w));
    this.bare.forEach((k, i) => (own.uHold.value[i].w = k));
    own.uGape.value = this.gape;
    own.uWaking.value = this.waking;
    own.uSong.value = this.song;
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _q = new THREE.Quaternion();
