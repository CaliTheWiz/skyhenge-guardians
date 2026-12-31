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
import type { Making } from './making';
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

/** The ridge down the back of its tail, over everything else. */
const keel = (z: number) => 0.5 * smooth(-50, -30, z) * (1 - smooth(-24, 0, z));
/** The fin on its back: half how long and half how thick it is, a share `u` of the way up it. */
const DORSAL = { z: -25, lean: 4.5, y: at(OVER, -25) - 0.6, tall: 4.2, long: (u: number) => 2.3 * (1 - u) ** 0.7, thick: (u: number) => 0.6 * (1 - u) ** 0.7 } as const;
/** How deep a point is inside that fin, in metres through its side, or less than nothing. */
export const finned = (z: number, x: number, y: number) => {
  const u = (y / S - DORSAL.y) / DORSAL.tall;
  if (u <= 0 || u >= 1) return -Infinity;
  const k = (z / S - DORSAL.z + DORSAL.lean * u) / DORSAL.long(u);
  return Math.abs(k) < 1 ? DORSAL.thick(u) * Math.sqrt(1 - k * k) * S - Math.abs(x) : -Infinity;
};

/** Where it breathes, on top of its head: how far along, and how far over its spine. */
const VENT = { z: 15.9, long: 1.75, wide: 1.35, rim: 1.6, tall: 0.42, deep: 2.6 } as const;
export const BLOWHOLE = { z: VENT.z * S, y: (at(OVER, VENT.z) + VENT.tall * 0.5) * S, deep: VENT.deep * S } as const;
/** Whether a place on its back is on the lips of that, or in it. */
const vented = (x: number, z: number, more = 1) => Math.hypot(x / (VENT.wide * S), (z / S - VENT.z) / VENT.long) < VENT.rim * more;

/** The crystals that hold the crust on: how far along, and where round it, 0 on its right, a quarter turn on its back. */
export const HOLDS: readonly (readonly [z: number, a: number])[] = [[21, 0.5], [16, 0.2], [16, 0.8], [3, 0.5], [-8, 0.12], [-8, 0.88], [-20, 0.5], [-32, 0.3], [-32, 0.7]].map(([z, a]) => [z * S, a * Math.PI] as const);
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
  Tongue,
  Glass,
  Lips,
  Vent,
}
type Point = [x: number, y: number, z: number, glow?: number];
/** A sheet of points at a time. Built three times, with its mouth shut, half open and open, always in the same order. */
class Sheets {
  readonly pos: number[] = [];
  readonly how: number[] = [];
  readonly idx: number[] = [];
  /** Which fin a sheet is: -1, 1, or 0 for none. */
  fin = 0;
  /** Whether what is added stops a ship, and so counts for how far out its skin is. */
  solid = 0;
  readonly hard: number[] = [];
  add(nu: number, nv: number, f: (u: number) => (v: number) => Point, kind = Kind.Skin, flip = false) {
    const o = this.pos.length / 3;
    for (let i = 0; i <= nu; i++) {
      const row = f(i / nu);
      for (let j = 0; j <= nv; j++) {
        const p = row(j / nv);
        this.pos.push(p[0] * S, p[1] * S, p[2] * S);
        this.how.push(p[3] ?? 0, kind, this.fin, i / nu);
        this.hard.push(kind === Kind.Skin || kind === Kind.Lips ? this.solid : 0);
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
  s.solid = 1;
  s.add(84, 40, u => {
    const z = lerp(-52, HZ, u),
      w = at(HALF, z),
      h = at(OVER, z),
      ridge = keel(z);
    return v => {
      const a = lerp(-0.075, 1.075, v) * Math.PI,
        c = Math.cos(a),
        n = Math.max(0, Math.sin(a));
      return [w * pow(c, 0.92), h * n ** 0.92 + ridge * Math.exp(-((c / 0.12) ** 2)) + Math.min(0, Math.sin(a)) * 5, z];
    };
  }, Kind.Skin, true);
  // its belly behind the navel
  s.add(34, 30, u => {
    const z = lerp(-52, NAVEL, u);
    return v => [at(HALF, z) * Math.cos(Math.PI * (1 + v)), at(UNDER, z) * Math.sin(Math.PI * (1 + v)), z];
  }, Kind.Skin, true);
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
  s.add(72, 104, v => {
    const put = hang(lerp(0.34, 0.985, v), lerp(1.9, 0.6, smooth(0.45, 0.95, v))),
      deep = smooth(0.02, 0.2, v) * smooth(1, 0.9, v) * (0.12 + 0.2 * full);
    return x => {
      const p = put(lerp(0.03, 0.97, x), -deep * (0.5 + 0.5 * Math.cos(x * PLEATS * TAU)) * Math.sin(Math.PI * x) ** 0.5);
      p[3] = -1;
      return p;
    };
  }, Kind.Mouth, true);
  // its tongue, which lies in there like a hill, with a groove down the middle and its edges curled up
  s.add(56, 56, u => {
    const v = lerp(HINGE - 0.16, 0.9, u),
      { q, y, z } = low(v),
      dy = y - q.y,
      dz = z - q.z,
      L = Math.hypot(dy, dz) || 1,
      round = Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.72) / 0.28) ** 2.4)) * smooth(-0.08, 0.16, u),
      wide = q.w * (0.72 - 0.12 * u) * round,
      thick = L * 0.27 * round,
      mid = L * 0.68;
    return a => {
      const c = Math.cos(a * TAU),
        n = Math.sin(a * TAU),
        top = Math.max(0, n),
        d = mid - n * thick * (n > 0 ? 1 : 0.7) + top * thick * 0.42 * Math.exp(-((c / 0.3) ** 2)) - top * thick * 0.4 * Math.exp(-(((Math.abs(c) - 0.72) / 0.2) ** 2)) + top * 0.09 * Math.sin(u * 60 + 5 * c * c) * round;
      return [wide * pow(c, 0.85), q.y + (dy / L) * d, q.z + (dz / L) * d, top];
    };
  }, Kind.Tongue);
  s.add(48, 72, u => {
    // folds of flesh, ring behind ring, each drawn in a little further, and no end to them that anybody can see
    const z = lerp(HZ + 1.5, -26, u),
      ring = Math.sin(u * 46) * 0.045 * smooth(0, 0.1, u),
      k = u < 1 ? lerp(1, 0.2, smooth(0, 1, u ** 0.62)) * (1 + ring) : 0;
    return v => {
      const a = v * TAU,
        fold = 1 - 0.13 * smooth(0.03, 0.3, u) * Math.abs(Math.sin(a * 5.5 + Math.sin(u * 9) * 0.5)) ** 0.7;
      return [at(HALF, HZ) * 0.97 * k * fold * Math.cos(a), lerp(-0.5, -2.5, u) + (Math.sin(a) > 0 ? at(OVER, HZ) * 0.9 : 8) * k * fold * Math.sin(a), z, 0.02 + u];
    };
  }, Kind.Mouth);
  // its upper jaw: a long arched wedge, flat below
  const arch = (z: number) => {
    const t = (z - HZ) / 29;
    return -2.2 * t ** 2 + 1.2 * Math.sin(t * Math.PI) + gape * 5.5 * Math.max(0, t) ** 1.2;
  };
  // (it grows out of the back without a step)
  const brow = (z: number) => {
    const k = smooth(HZ, HZ + 5, z);
    return { side: lerp(0.92, 0.9, k), over: lerp(0.92, 0.8, k), ridge: 0.45 * k * (1 - smooth(40, 46, z)) };
  };
  s.add(44, 32, u => {
    const z = lerp(HZ, 46, u),
      { side, over, ridge } = brow(z);
    return v => {
      const c = Math.cos(v * Math.PI);
      return [at(HEAD, z) * pow(c, side), arch(z) + at(BROW, z) * Math.sin(v * Math.PI) ** over + ridge * Math.exp(-((c / 0.1) ** 2)), z];
    };
  }, Kind.Skin, true);
  // where it breathes: two heavy lips round a hole that goes down into it. The skin under them is left out by the shader
  const top = (x: number, z: number) => {
      const front = z > HZ,
        { side, over, ridge } = brow(z),
        c = (Math.abs(x) / at(front ? HEAD : HALF, z)) ** (1 / side),
        n = Math.sqrt(1 - c * c) ** over;
      return front ? arch(z) + at(BROW, z) * n + ridge * Math.exp(-((c / 0.1) ** 2)) : at(OVER, z) * n;
    },
    lip = (u: number, b: number) => VENT.tall * smooth(1, 0.4, u) * (1 - 0.55 * smooth(0.35, 0, u)) * (1 + 0.45 * Math.sin(b)) - 0.08 * smooth(0.85, 1, u),
    round = (r: number, b: number) => [VENT.wide * r * Math.cos(b), VENT.z + VENT.long * r * Math.sin(b)] as const;
  s.add(14, 56, u => v => {
    const b = v * TAU,
      [x, z] = round(lerp(1, VENT.rim, u), b);
    return [x, top(x, z) + lip(u, b), z];
  }, Kind.Lips);
  s.add(26, 56, u => v => {
    const b = v * TAU,
      down = Math.min(1, u / 0.94),
      [x, z] = round((1 - 0.45 * down) * (1 + 0.05 * Math.sin(down * 34) * smooth(0, 0.15, down)) * (u < 1 ? 1 : 0), b),
      [x0, z0] = round(1, b);
    return [x, lerp(top(x0, z0) + lip(0, b), at(OVER, VENT.z) - VENT.deep, down), z, down];
  }, Kind.Vent);
  s.add(120, 44, u => {
    const z = lerp(HZ - 4, 46, u),
      ends = smooth(HZ - 3, HZ + 4, z) * smooth(46, 40, z);
    return v => {
      const x = Math.cos(v * Math.PI),
        // ridges across it, bent forward in the middle, as in the roof of any mouth
        ridge = (0.5 + 0.5 * Math.sin((z + Math.abs(x) * 3.4) * 3.1)) ** 2 * smooth(0.96, 0.7, Math.abs(x)) * smooth(0.05, 0.2, Math.abs(x));
      return [at(HEAD, z) * x, arch(z) - 0.25 + 1.7 * (1 - x * x) * (1 - smooth(30, 46, z) * 0.7) - (0.9 * Math.exp(-((x / 0.13) ** 2)) + 0.42 * ridge) * (0.3 + 0.7 * ends), z];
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
    });
  s.solid = 0;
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
    const z = DORSAL.z - u * DORSAL.lean;
    return v => [Math.sin(v * TAU) * DORSAL.thick(u), DORSAL.y + u * DORSAL.tall, z + Math.cos(v * TAU) * DORSAL.long(u)];
  });
  // plates of gold down both sides of the upper jaw, one behind another like the pages of a book, each worn to a fringe along its inner edge. They are folded away while its mouth is shut
  const PLATES = 96,
    open = Math.min(1, th * 1.2);
  for (let i = 0; i < PLATES; i++)
    for (const k of [-1, 1]) {
      const u = (i + 0.5) / PLATES,
        z = lerp(HZ + 0.6, 45.2, u),
        own = (i * 0.618) % 1,
        long = (1.9 + 8 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.1)) ** 0.8) * open * (0.9 + 0.18 * own),
        deep = Math.min(at(HEAD, z) * 0.52, 3.1) * (0.85 + 0.3 * ((i * 0.414) % 1));
      s.add(9, 4, t => v => {
        const wide = deep * (1 - t ** 1.5 * 0.9);
        return [k * (at(HEAD, z) - 0.2 - 0.35 * t * t * open - v * wide), arch(z) - 0.1 - t * long + v * v * 0.5 * (1 - t), z + (0.5 * Math.sin(t * 2.4 + own * 6) * t - 0.55 * v * (1 - t) + 0.3 * (own - 0.5) * t) * open, v];
      }, Kind.Gold);
    }
  // where the void has got in: teeth of black glass that no whale has, along the inside of its lower lip and round the way down
  const teeth = seeded(97),
    tooth = (p: THREE.Vector3, way: THREE.Vector3, long: number, wide: number) => {
      const x = V(way.z, 0.01, -way.x).normalize(),
        y = V().crossVectors(way, x),
        bend = V(teeth() - 0.5, teeth() - 0.5, teeth() - 0.5).multiplyScalar(long * 0.5),
        turn = teeth() * TAU;
      s.add(5, 5, t => v => {
        const a = v * TAU + turn,
          w = wide * (1 - t) ** 0.8 * (1 + 0.25 * Math.sin(a * 2 + turn));
        const q = p.clone().addScaledVector(way, long * (t - 0.12)).addScaledVector(bend, t * t).addScaledVector(x, Math.cos(a) * w).addScaledVector(y, Math.sin(a) * w);
        return [q.x, q.y, q.z, t];
      }, Kind.Glass);
    };
  for (let i = 0; i < 46; i++) {
    const v = lerp(HINGE + 0.05, 0.985, ((i >> 1) + teeth() * 0.7) / 23),
      k = i % 2 ? 1 : -1,
      q = sling(v),
      big = (0.8 + 2.3 * teeth() ** 2.2) * open;
    tooth(V(k * Math.max(0, q.w - 0.7), q.y + 0.1 * Math.cos(th), q.z + 0.1 * Math.sin(th)), V(-k * (0.35 + 0.4 * teeth()), Math.cos(th), Math.sin(th)).normalize(), big + 0.01, 0.26 + big * 0.13);
  }
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * TAU + teeth() * 0.1,
      z = HZ - 1 - 9 * teeth(),
      n = Math.sin(a),
      big = (0.8 + 2 * teeth() ** 1.6) * (0.25 + 0.75 * open),
      k = 1 - 0.028 * (HZ - z);
    tooth(V(at(HALF, HZ) * 0.95 * k * Math.cos(a), -0.8 + (n > 0 ? at(OVER, HZ) * 0.88 : 7.7) * k * n, z), V(-Math.cos(a), -n, 0.35 + 0.5 * teeth()).normalize(), big, 0.3 + big * 0.12);
  }
  // its eyes, low and far back, just over the corner of the mouth, in rings of gold
  for (const k of [-1, 1]) {
    s.add(8, 12, u => v => [k * (9.35 + 0.36 * Math.cos(u * Math.PI * 0.5)), 1.2 + 0.45 * Math.sin(u * Math.PI * 0.5) * Math.sin(v * TAU), 15.2 + 0.83 * Math.sin(u * Math.PI * 0.5) * Math.cos(v * TAU), 1 - u], Kind.Eye);
    s.add(24, 6, u => v => [k * (9.42 + 0.24 * Math.sin(v * TAU)), 1.2 + (0.72 + 0.24 * Math.cos(v * TAU)) * Math.sin(u * TAU), 15.2 + (1.24 + 0.26 * Math.cos(v * TAU)) * Math.cos(u * TAU), 0.6], Kind.Gold);
  }
  return s;
}
/** Its shape, with places to stop on the way: in one go the picture stands still while it is worked out. */
export function* whaleSkin(): Making<THREE.BufferGeometry> {
  const poses: Sheets[] = [],
    g = new THREE.BufferGeometry(),
    n = new THREE.BufferGeometry();
  for (const gape of [0, 0.5, 1]) {
    poses.push(shape(gape));
    yield;
  }
  for (const [i, s] of poses.entries()) {
    const p = new THREE.Float32BufferAttribute(s.pos, 3);
    n.setAttribute('position', p);
    n.setIndex(s.idx);
    n.deleteAttribute('normal');
    n.computeVertexNormals();
    g.setAttribute(i ? `pos${i}` : 'position', p);
    if (i !== 1) g.setAttribute(i ? 'normal1' : 'normal', n.attributes.normal);
    yield;
  }
  g.setAttribute('how', new THREE.Float32BufferAttribute(poses[0].how, 4));
  measure(poses);
  g.setIndex(poses[0].idx);
  return g;
}

/** How far its skin is from its spine, in metres, for every so far along it and every so far round it from its back down either side to its
    belly. Read off the very skin that is drawn, since its jaw and its throat hang well outside of any plain round shape, and further with
    its mouth open: once for each of a few ways its mouth can stand. */
const RIM = { along: 150, round: 44, gapes: [0, 0.07, 0.15, 0.5, 1] } as const;
let rim: Float32Array[] = [];
function measure(poses: Sheets[]) {
  const { along, round } = RIM,
    [p0, p1, p2] = poses.map(s => s.pos),
    { hard } = poses[0];
  rim = RIM.gapes.map(g => {
    const out = new Float32Array((along + 1) * (round + 1)),
      a = (g - 0.5) * (g - 1) * 2,
      b = -4 * g * (g - 1),
      c = g * (g - 0.5) * 2;
    for (let i = 0; i < hard.length; i++) {
      if (!hard[i]) continue;
      const j = i * 3,
        x = p0[j] * a + p1[j] * b + p2[j] * c,
        y = p0[j + 1] * a + p1[j + 1] * b + p2[j + 1] * c,
        z = p0[j + 2] * a + p1[j + 2] * b + p2[j + 2] * c,
        u = Math.min(along - 1, Math.floor(clamp((z - TAIL) / (CHIN - TAIL), 0, 1) * along)),
        v = Math.min(round - 1, Math.floor((Math.atan2(Math.abs(x), y) / Math.PI) * round)),
        o = u * (round + 1) + v,
        far = Math.hypot(x, y);
      // to all four about it, so that whatever is read between them is never less
      for (const q of [o, o + 1, o + round + 1, o + round + 2]) out[q] = Math.max(out[q], far);
    }
    // where no point of the skin fell, it goes by those round about
    for (let n = 0, holes = 1; n < 40 && holes; n++) {
      holes = 0;
      const was = out.slice();
      for (let u = 0; u <= along; u++)
        for (let v = 0; v <= round; v++) {
          const o = u * (round + 1) + v;
          if (was[o]) continue;
          const near = [v && was[o - 1], v < round && was[o + 1]].filter(Boolean) as number[];
          if (near.length) out[o] = near.reduce((p, q) => p + q) / near.length;
          else holes++;
        }
    }
    return out;
  });
}
/** How far its skin is from its spine there, with its mouth open as far as `gape`. */
export function reach(z: number, x: number, y: number, gape: number) {
  const { along, round, gapes } = RIM,
    u = clamp((z - TAIL) / (CHIN - TAIL), 0, 1) * along,
    v = (Math.atan2(Math.abs(x), y) / Math.PI) * round,
    i = Math.min(along - 1, Math.floor(u)),
    j = Math.min(round - 1, Math.floor(v)),
    o = i * (round + 1) + j;
  let k = 0;
  while (k < gapes.length - 2 && gape > gapes[k + 1]) k++;
  const of = (r: Float32Array) => lerp(lerp(r[o], r[o + 1], v - j), lerp(r[o + round + 1], r[o + round + 2], v - j), u - i);
  return lerp(of(rim[k]), of(rim[k + 1]), clamp((gape - gapes[k]) / (gapes[k + 1] - gapes[k]), 0, 1));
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
/** How far whatever sits on its brow goes up with that as its mouth opens. */
const GL_LIFT = `uniform float uGape; float lifted(vec3 p){ return uGape * ${(5.5 * S).toFixed(1)} * pow(max(0., (p.z - ${(HZ * S).toFixed(1)}) / ${(29 * S).toFixed(1)}), 1.2) * step(0., p.y); }`;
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
  /** How far open its mouth is, and whose it is: 0 the void's, 1 its own. */
  gape = 0;
  waking = 0;
  /** How hard it breathes out, 0 to 1: that opens its blowhole, and lights it from within. */
  breath = 0;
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
    uBreath: { value: 0 },
    uTime: TIME,
    uFolds: { value: folds() },
    uRunes: { value: runePage() },
  };

  constructor(g: THREE.BufferGeometry) {
    const hide = new THREE.Mesh(g, this.hide());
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
        attribute vec3 pos1, pos2, normal1; attribute vec4 how; uniform float uGape, uBreath; ${GL_SPINE}
        varying vec3 vW, vN, vO; varying vec4 vHow; varying vec3 vUp;
        void main(){
          float g = uGape, a = (g - .5) * (g - 1.) * 2., b = -4. * g * (g - 1.), c = g * (g - .5) * 2.;
          vec3 p = position * a + pos1 * b + pos2 * c, n = normalize(mix(normal, normal1, g));
          vO = p; vHow = how; if (how.y > .5 && how.y < 5.5 && abs(how.y - 2.5) > 1.) p.xy *= 1. - .3 * uMeal.y;
          // between two breaths its blowhole is only a slit
          if (how.y > 5.5) { float k = (how.y > 6.5 ? 1. : pow(1. - how.w, 1.5)) * (1. - smoothstep(0., .7, uBreath)); p.x *= 1. - .62 * k; p.z = mix(p.z, ${(VENT.z * S).toFixed(1)}, .12 * k); }
           laid(p, n, how.z, how.w); vW = p; vN = n;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN, vO; varying vec4 vHow; uniform float uWaking, uSong, uTime, uGape, uBreath; uniform sampler2D uFolds;
        ${GL_AIR} ${GL_FREED} ${GL_CRUST} ${glRunes({ named: name })}
        // how much of the day gets to a place in its mouth: all of it at the lips, less at the corners, and none at all down its throat
        float maw(vec3 p){ float d = dot(vec2(p.z - ${(46 * S).toFixed(1)}, p.y), vec2(.83, -.57)); return smoothstep(${(-31 * S).toFixed(1)}, ${(-3 * S).toFixed(1)}, d) * smoothstep(0., .5, uGape); }
        // which way the ground leans there, for one size of lump: read from the folds themselves, so that it is smooth however near a ship comes
        vec3 lump(vec2 u, float f, float high){ vec2 q = u * f; float o = texture2D(uFolds, q).g; return vec3(texture2D(uFolds, q + vec2(.006, 0.)).g - o, texture2D(uFolds, q + vec2(0., .006)).g - o, 0.) * high * f / .006 + vec3(0., 0., o); }
        // wet flesh, dark as wine, with folds, pores and veins at every size, since a ship comes as near to it as to anything
        vec3 flesh(vec3 p, vec3 n, vec3 V, float kind, float far){
          bool tongue = kind > 3.5, down = !tongue && vHow.x > .01;
          float q = p.z > ${(HZ * S).toFixed(1)} ? length(vec2(p.z - ${(HZ * S).toFixed(1)}, p.y + ${(2 * S).toFixed(1)})) : p.z - ${(HZ * S).toFixed(1)};
          vec2 u = down ? vec2(p.z, atan(p.y, p.x) * ${(8 * S).toFixed(1)}) : vec2(q, p.x);
          float mid = smoothstep(1800., 500., far), close = smoothstep(700., 160., far), closer = smoothstep(220., 40., far);
          vec4 a = texture2D(uFolds, u * .0011 + .13), b = texture2D(uFolds, u * .0061 + a.rg * .1), c = texture2D(uFolds, u.yx * .021 + b.rg * .05);
          vec3 l1 = lump(u * (tongue ? vec2(1., 1.) : vec2(1.5, .7)), .0017, 44.), l2 = lump(u * (tongue ? vec2(.7, 1.3) : vec2(1.7, .6)) + b.rg * 9., .0072, 15.), l3 = lump(u + c.rg * 3., .034, 3.4), l4 = lump(u, tongue ? .17 : .12, tongue ? 1.1 : .7);
          vec2 s = l1.xy + l2.xy * mid + l3.xy * close + l4.xy * closer;
          // laid the way the numbers of the place run over it
          vec3 q0 = dFdx(vW), q1 = dFdy(vW); vec2 s0 = dFdx(u), s1 = dFdy(u); vec3 A = q0 * s1.y - q1 * s0.y, B2 = q1 * s0.x - q0 * s1.x; float D = s0.x * s1.y - s1.x * s0.y; A *= sign(D) / max(length(A), 1e-6); B2 *= sign(D) / max(length(B2), 1e-6);
          vec3 m = normalize(n - (A * s.x + B2 * s.y) * .8), r = reflect(-V, m);
          float hollow = smoothstep(.2, .6, l2.z) * .6 + smoothstep(.25, .6, l3.z) * .4; hollow = mix(.8, hollow, mid);
          // veins, and the void in some of them
          float v1 = abs(b.b - .5 + (c.r - .5) * .16), v2 = abs(c.g - .5), vein = smoothstep(.04, .008, v1) + smoothstep(.045, .01, v2) * .45 * close, bad = smoothstep(.5, .85, a.g + (b.r - .5) * .5 + (c.b - .5) * .3) * (tongue ? .6 : 1.) * (1. - uWaking);
          vec3 k = mix(vec3(.05, .01, .022), vec3(.15, .034, .05), smoothstep(.25, .75, a.r * .4 + b.g * .35 + c.a * .25)); if (tongue) k = mix(vec3(.032, .01, .024), vec3(.085, .024, .042), smoothstep(.3, .7, a.r * .5 + b.g * .3 + c.a * .2)) * (.7 + .6 * mix(.5, l4.z, closer));
          k *= tongue ? .65 + .35 * hollow : .3 + .7 * hollow; k = mix(k, vec3(.075, .012, .07), clamp(vein, 0., 1.) * .6); k = mix(k, vec3(.014, .01, .026), bad * .92);
          float day = maw(p) * (down ? smoothstep(.2, .0, vHow.x) : 1.), L = dot(m, uSun), lit = max(L, 0.), soft = max(L * .5 + .5, 0.), f = pow(clamp(1. - dot(m, V), 0., 1.), 4.);
          vec3 o = k * (${LIGHT} * (lit * .75 + soft * soft * .22) + vec3(1.3, .25, .3) * soft * .3 + vec3(.34, .2, .66)) * day;
          // it is wet
          float wet = .35 + .65 * smoothstep(.4, .65, b.a * .5 + c.a * .5); o += (${LIGHT} * (pow(max(dot(r, uSun), 0.), 90.) * (tongue ? .16 : .4) + pow(max(dot(r, uSun), 0.), 9.) * .03) + vec3(.3, .24, .75) * (f * .5 + .05 * smoothstep(.2, 1., m.y))) * wet * hollow * day;
          o += vec3(.8, .12, 1.1) * bad * smoothstep(.022, .0, v1) * .7 * day * mid * (.6 + .4 * sin(uTime * 1.5 + q * .01));
          return o;
        }
        void main(){
          vec3 V = normalize(cameraPosition - vW), n = normalize(vN); n *= sign(dot(n, V) + 1e-5);
          float kind = floor(vHow.y + .5), far = distance(cameraPosition, vW);
          float vent = length((vO.xz - vec2(0., ${(VENT.z * S).toFixed(1)})) / vec2(${(VENT.wide * S).toFixed(1)}, ${(VENT.long * S).toFixed(1)})); bool lips = kind > 5.5 && kind < 6.5; if (lips) kind = 0.;
          if (vO.y > 0. && !lips && abs(vHow.z) < .5 && (kind < .5 && vent < 1.3 || kind > .5 && kind < 1.5 && vHow.x > .01 && vent < .8)) discard; // its blowhole goes through here
          if (kind > 4.5 && kind < 5.5 && uWaking > .5) discard; // these went with the void
          if (uGape > .3 && kind < .5 && (!gl_FrontFacing || dot(vN, V) < 0.) && abs(vHow.z) < .5) kind = 9.; // its throat, from within
          // laid flat: along it, and round it from its back down either side
          float girth = max(length(vO.xy), 30.), round = atan(abs(vO.x), vO.y); vec2 u = abs(vHow.z) > .5 ? vO.xz : vec2(vO.z, round * mix(${(54 * BIG).toFixed(1)}, girth, .2) * sign(vO.x));
          vec4 a = texture2D(uFolds, u * .0016), b = texture2D(uFolds, u.yx * .0125 + .37), c = texture2D(uFolds, u * .06);
          float h = a.g * .5 + a.b * .3 + b.b * .2, fine = b.a * .6 + c.b * .4;
          vec3 T = normalize(dFdx(vW)), B = cross(n, T); float hh = b.b * 3. + b.g * 2. + fine * 1.1; vec2 lean = clamp(vec2(dFdx(hh), dFdy(hh)) / max(vec2(length(dFdx(vW)), length(dFdy(vW))), 1e-3), -.7, .7);
          vec3 o; float L, rim; if (abs(vHow.z) > .5 && vHow.w < .075 + .05 * uGape) discard; // the root of a fin, which would be seen from within
          vec2 free = freed(vO, a.a * .6 + b.g * .4); if (kind > .5) free = vec2(1., 0.);
          if (kind > 8.) o = vec3(0.); // behind all that there is nothing
          else if (kind > 6.5) { // down its blowhole: wet and dark, with the light of what it breathes out at the bottom
            float d = vHow.x, rib = .5 + .5 * sin(d * 34.); vec3 m = normalize(n + (T * lean.x + B * lean.y) * .5);
            o = mix(vec3(.05, .05, .13), vec3(.05, .012, .03), smoothstep(0., .2, d)) * (.4 + .6 * rib) * (${LIGHT} * max(dot(m, uSun), 0.) + vec3(.2, .16, .45)) * (1. - .8 * smoothstep(.1, .8, d));
            o += mix(vec3(.9, .1, .8) * .25, vec3(3.2, 1.9, .7) * (.22 + uBreath * .8), uWaking) * (pow(d, 2.4) + .1 * uBreath * rib) * (.7 + .6 * fine);
            if (dot(vN, V) < 0.) o = vec3(0.); // from within there is nothing to see of it
          } else if (kind > 4.5) { // the void's own teeth
            vec3 m = normalize(n + (T * lean.x + B * lean.y) * .5); float r = pow(1. - max(dot(m, V), 0.), 3.), dark = maw(vO);
            o = vec3(.02, .015, .035) * (${LIGHT} * max(dot(m, uSun), 0.) * dark + vec3(.5, .4, 1.)) + (${LIGHT} * .5 * pow(max(dot(reflect(-V, m), uSun), 0.), 40.) + vec3(.35, .22, .95) * r) * (.06 + .94 * dark) + vec3(1.3, .2, .95) * smoothstep(.75, 1., fine + .35 * (1. - vHow.x)) * .5 * (.1 + dark);
          } else if (kind > .5 && kind < 1.5 || kind > 3.5) o = flesh(vO, n, V, kind, far);
          else if (kind > 2.5) { // its eyes
            float lid = smoothstep(.1, .3, vHow.x); vec3 V2 = normalize(vN);
            o = mix(vec3(2.6, .32, 1.2), vec3(2.8, 1.7, .5), uWaking) * (.5 + .9 * pow(max(dot(n, V), 0.), 2.)) * (.75 + .25 * sin(uTime * 1.3));
          } else if (kind > 1.5) { // gold: its plates, or the rings round its eyes
            float t = vHow.w, v = vHow.x, fringe = 0.;
            if (vO.z > ${(HZ * S).toFixed(1)}) {
              // hair along the inner edge and at the end, longer and thinner the further down
              float hair = texture2D(uFolds, vec2(v * 2.7 + vO.z * .0173, t * .22 + vO.z * .0031)).a, edge = max(v, smoothstep(.62, 1., t)); fringe = smoothstep(.45, 1., edge);
              if (edge > .55 + .75 * hair) discard;
              float lines = texture2D(uFolds, vec2(v * 5.3 + vO.z * .0171, t * .35)).b, grain = texture2D(uFolds, vec2(v * 1.6 + vO.z * .0031, t * .12)).a;
              float open = maw(vO), L = abs(dot(n, uSun)); vec3 c = mix(vec3(.05, .024, .016), vec3(.14, .068, .026), smoothstep(.15, .95, t * .55 + grain * .6)) * (.5 + lines) * (.6 + .8 * fract(vO.z * .0371)); c = mix(c, vec3(.36, .25, .13), fringe * .55);
              o = c * (${LIGHT} * (L * .45 + .2 * pow(max(dot(-V, uSun), 0.), 3.) * (1. + fringe)) * open + vec3(.2, .13, .34) * (.12 + .88 * open)) + vec3(2.6, 1.6, .6) * pow(max(dot(reflect(-V, n), uSun), 0.), 22.) * .4 * lines * open;
              o = mix(o, vec3(.012, .008, .02), smoothstep(.62, .75, a.g + grain * .12) * smoothstep(.8, .1, t) * .85);
            } else {
              L = max(dot(n, uSun), 0.); o = vec3(.5, .29, .09) * (${LIGHT} * L * .5 + vec3(.16, .1, .3) + vec3(1.6, .8, .3) * .3 * v) + vec3(3., 1.9, .7) * pow(max(dot(reflect(-V, n), uSun), 0.), 14.) * .6;
            }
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
            // a band of gold let into its lips, cut across like the edge of a coin
            if (lips) { float e = vHow.w, w = fwidth(e) + .02, on = smoothstep(.26 - w, .26 + w, e) * smoothstep(.5 + w, .5 - w, e), cut = smoothstep(.1, .2, abs(fract(atan(vO.x, vO.z - ${(VENT.z * S).toFixed(1)}) * ${(48 / TAU).toFixed(4)}) - .5)); o = mix(o, vec3(.55, .32, .1) * (${LIGHT} * L * .6 + vec3(.2, .13, .34)) * (.35 + .65 * cut) + vec3(3., 1.9, .7) * (pow(max(dot(reflect(-V, n), uSun), 0.), 14.) * .5 + uBreath * .35 * cut), on); o += vec3(2.4, 1.4, .5) * uBreath * smoothstep(.3, 0., e) * .5; }
            // over all that, the crust
            if (free.x < .999) {
              vec4 p = plates(u * vec2(.0052, .008) + (a.gb - .5) * 1.1), p2 = plates(u * .1 + 9.); float near = smoothstep(1600., 300., far), close = smoothstep(150., 30., far);
              vec3 k = normalize(n + (T * p.x + B * p.y) * .5 + (T * p2.x + B * p2.y) * .2 * near + (T * lean.x + B * lean.y) * .2);
              float l = max(dot(k, uSun), 0.) * smoothstep(-.1, .3, dot(n, uSun)), r = pow(1. - max(dot(k, V), 0.), 4.);
              vec3 g = mix(vec3(.022, .016, .04), vec3(.05, .036, .085), p.w) * (${LIGHT} * l + vec3(.3, .2, .6)) + ${LIGHT} * pow(max(dot(reflect(-V, k), uSun), 0.), 40.) * .5 + vec3(.34, .2, .95) * r * (.12 + .5 * p.w * p.w);
              // close to, it is glass that has flaked: rippled, with a sharp light along every flake
              if (close > 0.) {
                mat2 on = mat2(.8, .6, -.6, .8); vec4 e = texture2D(uFolds, on * u * .13), f = texture2D(uFolds, u.yx * .57 + e.rg * .1); float rip = (sin(p2.z * 40. + e.g * 6.) * .5 + .5) * smoothstep(.3, .05, p2.z);
                vec3 k2 = normalize(k + (T * (e.g + f.g - 1.) + B * (e.b + f.b - 1.)) * .9); float l2 = max(dot(k2, uSun), 0.);
                g *= mix(1., .35 + .8 * e.b + .5 * f.g, close); g += (${LIGHT} * (pow(max(dot(reflect(-V, k2), uSun), 0.), 24.) * .35 + l2 * l2 * .02) + vec3(.2, .13, .5) * pow(1. - max(dot(k2, V), 0.), 3.) * .7 + vec3(.1, .07, .22) * rip * .35 + vec3(.2, .13, .42) * smoothstep(.04, .0, p2.z) * .3) * close;
              }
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
        g = (girth(z).over / 58) * (0.6 + 0.4 * r()),
        a = (0.5 + (r() - 0.5) * 0.9 * r() ** 0.4) * Math.PI;
      if (vented(girth(z).side * Math.cos(a), z, 1.1)) continue; // none stands in its breath
      put(z, a, (6 + 12 * r() ** 2) * (0.4 + 0.6 * g), (1.5 + 3 * r()) * (0.4 + 0.6 * g));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('root', new THREE.Float32BufferAttribute(root, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.own,
        vertexShader: `attribute vec3 root; ${GL_LIFT} ${GL_SPINE} ${GL_FREED} varying vec3 vW, vN; varying float vUp; void main(){ vec3 p = root + (position - root) * (1. - freed(root, .3).x), n = normal; vUp = length(position - root); p.y += lifted(root); laid(p, n, 0., 0.); vW = p; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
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
      if (i) lay(z, Math.PI / 2, 5.6 * k + 1, 5.4 * k + 1.2, 0.1, i % 2 ? REGALIA.plate : REGALIA.lit); // none lies over its blowhole
      if (i < 11)
        for (const e of [-1, 1]) {
          lay(z - 1.6, Math.PI / 2 + e * 0.62, 4.6 * k + 0.6, 4.8 * k + 0.9, 0.08, i % 2 ? REGALIA.lit : REGALIA.plate);
        }
    }
    for (let i = 1; i < 6; i++) lay(20 + i * 4.1, Math.PI / 2, 5.4 * (1 - i / 7.5), 4.6 * (1 - i / 7.5) + 1, 0.06, i % 2 ? REGALIA.plate : REGALIA.lit);
    for (let i = 0; i < 34; i++) {
      const { p } = on((18 + r() * 25) * S, (r() < 0.5 ? 0.12 + r() * 0.25 : 0.88 - r() * 0.25) * Math.PI);
      b.add(new THREE.IcosahedronGeometry((0.28 + r() * 0.3) * S, 1), M(p.x, p.y, p.z), 0xffffff, { gold: 1 });
    }
    const patch: ShaderPatch = sh => {
        Object.assign(sh.uniforms, this.own);
        sh.vertexShader = `${GL_LIFT} ${GL_SPINE} ${GL_FREED} varying vec3 vRest, vLaid;\n${sh.vertexShader
          .replace('#include <beginnormal_vertex>', 'vec3 laidP = position, laidN = normal; float bareK = freed(position, .3).x; laidP -= normal * 7. * (1. - bareK); laidP.y += lifted(position); laid(laidP, laidN, 0., 0.); vRest = position; vLaid = laidP; vec3 objectNormal = laidN;')
          .replace('#include <begin_vertex>', 'vec3 transformed = laidP;')}`;
        sh.fragmentShader = `varying vec3 vRest, vLaid; ${GL_AIR} ${GL_FREED}\n${sh.fragmentShader
          .replace('void main() {', 'uniform sampler2D uFolds; uniform float uWaking; void main() { if (freed(vRest, .3).x < .02) discard;')
          .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
            { // hammered and worn, and chased with fine gold lines that run from rim to rim
              vec2 u = vRest.xz; float n = texture2D(uFolds, u * .021).g * .6 + texture2D(uFolds, u * .11).b * .4, f = texture2D(uFolds, u * .5).a, w = fwidth(u.x) + fwidth(u.y);
              float run = abs(fract((abs(u.x) * .8 - u.y) / 13.) - .5) * 13., wire = smoothstep(.5 + w, .25, run) * smoothstep(1.6, .4, w), dark = 1. - step(.55, max(diffuseColor.r, diffuseColor.g) * 1.2);
              // dark for as long as the void has it, and pale stone after that: nothing on it may look like what it was freed of
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.64, .56, .42), dark * uWaking);
              diffuseColor.rgb *= mix(1., mix(.12, .45, uWaking) + .75 * n * (.5 + .9 * f), dark); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .36, .1), wire * dark * .8);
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
    own.uBreath.value = this.breath;
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _q = new THREE.Quaternion();
