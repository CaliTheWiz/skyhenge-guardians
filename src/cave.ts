/* SKYHENGE / cave.ts
   The way out: the vault under the volcano where the ship sleeps, and the lava tunnels between it and the canyon.
   One centreline with a width and a height all along it is the whole of it. The rock you see, the walls the ship slides along,
   what stops a shot and where the lens may go are all read from that line, so they can't disagree. It lies outside the canyon's
   south wall and is only there while someone is in it: `on` hands every question about solid ground south of the mouth to it. */
import * as THREE from 'three';
import { CFG, TAU, clamp, fbm, hash2, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { SURFACE, lavaMaterial } from './textures';
import { CARVED } from './patina';
import { carveGeometry, dressGeometry } from './bake';
import { gem, gemMaterial } from './titan';
import { MOUTH } from './layout';
import { GeoBatch, M, PropBatch, box, cyl, isleOf, staticBatch } from './world';
import type { Prop, WorldBuilder } from './world';
import type { PlayerSkiff } from './entities';
import type { GameManager } from './main';
import type { CaveSeal, EnergyRing } from './types';

/** Travelling from the vault to the mouth: metres, bend in radians (left is positive), height of the middle at the end of the
    stretch, and half the width and height there. Gentle enough everywhere that a thumb held forward gets through. */
const LINE: readonly (readonly [long: number, bend: number, y: number, w: number, h: number])[] = [
  [58, 0, -88, 25, 17], // the vault
  [34, 0, -88, 12, 11], // its doorway
  [92, -0.1, -97, 17, 13],
  [130, -0.85, -111, 17, 14], // right, and down to the lava
  [140, 1.05, -116, 18, 15], // left, along it
  [92, 0, -113, 16, 14], // the first crystal
  [90, 0.1, -108, 34, 25],
  [100, 0.1, -106, 34, 25], // the hall
  [110, -0.75, -84, 16, 14], // up
  [60, -0.1, -72, 15, 13],
  [130, 0.75, -112, 17, 14], // and down again
  [90, 0, -114, 17, 15], // the second crystal
  [240, 0, MOUTH.y, MOUTH.w, MOUTH.h], // straight for the light
];
const STEP = 4,
  /** How square the walls are: 2 is an ellipse. */
  E = 2.5,
  /** Room the ship's hull takes. */
  HULL = 1.8,
  BOLD = 5; // metres between two rings of the drawn rock
/** Where things are, in metres along the line. */
const START = 22,
  DOOR = 66,
  SEALS = [
    // where, which side, how high, how much it takes, how wide a hit counts
    { s: 486, a: 0, b: 0, hp: 9, r: 5.4 },
    { s: 998, a: 5, b: 4, hp: 20, r: 5 },
  ],
  HOPS = [168, 404, 838, 1090, 1200], // speed rings
  ARCHES = [112, 152, 212, 262, 318, 372, 430, 540, 738, 796, 850, 902, 950, 1046, 1096, 1146, 1196, 1246, 1296],
  PILLARS: readonly (readonly [s: number, a: number, r: number])[] = [
    [580, -13, 3.4],
    [604, 14, 4],
    [634, -1, 3.2],
    [662, -17, 4],
    [676, 13, 3.4],
  ],
  /** Rocks that come down ahead: where they land, how far to the side, and how near the ship is when they let go. */
  FALLS: readonly (readonly [s: number, a: number, near: number, size: number])[] = [
    [236, 9, 60, 2.6],
    [290, -10, 62, 3],
    [346, 10, 62, 2.4],
    [392, -9, 60, 2.8],
    [566, 18, 74, 4],
    [622, -20, 78, 4.6],
    [690, 4, 80, 3.6],
    [760, -9, 62, 2.6],
    [812, 8, 62, 2.4],
    [900, -10, 70, 3],
    [946, 9, 70, 2.8],
    [1062, -11, 74, 3.2],
    [1116, 11, 74, 3],
    [1168, -10, 76, 3.4],
    [1226, 11, 78, 3],
    [1282, -11, 78, 3.4],
  ];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _p = V(),
  _q = V(),
  _n = V();
interface Spot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  /** Metres it climbs for each metre along. */
  slope: number;
}
interface Fall {
  s: number;
  a: number;
  near: number;
  size: number;
  o: Prop;
  /** 0 hanging out of sight, 1 falling, 2 down. */
  at: 0 | 1 | 2;
  y: number;
  v: number;
  spin: THREE.Vector3;
}

export class Cave {
  /** Somebody is in it: the rock south of the mouth is this. */
  on = false;
  /** They have come out, and the way back is shut. */
  out = false;
  /** How long it is, how far along it the ship is, and how far the collapse behind has got. */
  long = 0;
  s = 0;
  front = -1;
  /** Seconds since waking. */
  t = 0;
  open = false;
  readonly seals: CaveSeal[];
  /** How much the walls are turning the view this step, for the pitch: the yaw goes through the ship's own `veer`. */
  nod = 0;
  private readonly n: number;
  private readonly px: Float32Array;
  private readonly pz: Float32Array;
  private readonly py: Float32Array;
  private readonly yaw: Float32Array;
  private readonly w: Float32Array;
  private readonly h: Float32Array;
  private readonly spot: Spot = { x: 0, y: 0, z: 0, yaw: 0, w: 1, h: 1, slope: 0 };
  /** What is drawn only while it is on, and what stands in for the way out while it is not. */
  private readonly inside: THREE.Object3D[] = [];
  private readonly plug: THREE.Object3D;
  private away: THREE.Object3D[] = [];
  private hid = false;
  private readonly falls: Fall[];
  private readonly rubble: { o: Prop; a: number; b: number; back: number }[] = [];
  private readonly door: { o: Prop; v: THREE.Vector3; at: THREE.Vector3 }[] = [];
  private readonly shafts: { o: Prop; seal: CaveSeal; core: boolean; size: THREE.Vector3 }[] = [];
  private bumpT = 0;
  private dustT = 0;
  private rumbleT = 0;
  private told = 0;
  private bright = 0;

  constructor(private readonly world: WorldBuilder) {
    const total = LINE.reduce((q, l) => q + l[0], 0),
      n = (this.n = Math.round(total / STEP) + 1),
      bend = new Float32Array(n),
      raw = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    this.long = (n - 1) * STEP;
    for (let i = 0, k = 0, from = 0; i < n; i++) {
      while (k < LINE.length - 1 && i * STEP > from + LINE[k][0]) from += LINE[k++][0];
      const l = LINE[k],
        was = LINE[Math.max(0, k - 1)],
        u = smooth(0, 1, (i * STEP - from) / l[0]);
      bend[i] = l[1] / l[0];
      for (let j = 0; j < 3; j++) raw[j][i] = lerp(was[j + 2], l[j + 2], u);
    }
    const soft = (a: Float32Array, reach: number) =>
      a.map((_, i) => {
        let q = 0;
        for (let k = -reach; k <= reach; k++) q += a[clamp(i + k, 0, n - 1)];
        return q / (reach * 2 + 1);
      });
    const turn = soft(bend, 6);
    this.py = soft(raw[0], 4);
    this.w = soft(raw[1], 2);
    this.h = soft(raw[2], 2);
    this.px = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.yaw = new Float32Array(n);
    // laid backwards from the mouth, where it has to point straight out into the canyon
    this.px[n - 1] = MOUTH.x;
    this.pz[n - 1] = MOUTH.z;
    for (let i = n - 2; i >= 0; i--) {
      const a = (this.yaw[i] = this.yaw[i + 1] - turn[i] * STEP);
      this.px[i] = this.px[i + 1] + Math.sin(a) * STEP;
      this.pz[i] = this.pz[i + 1] + Math.cos(a) * STEP;
    }
    this.seals = SEALS.map((q, i) => {
      const c = this.at(q.s);
      return { kind: 'seal', i, s: q.s, pos: this.place(q.s, q.a, q.b, V()), yaw: c.yaw, r2: q.r * q.r, alive: false, sh: 0, hp: 0, hit: 0, age: 0 };
    });
    this.rock();
    this.masonry();
    this.plug = this.mouth();
    // loose rock: what falls, what fills the tunnel behind, and what bars the vault. One draw between them
    const lump = new GeoBatch(seeded(61), SURFACE.stone.scale);
    lump.patina = true;
    lump.add(new THREE.IcosahedronGeometry(1, 1), M(0, 0, 0, 0, 0, 0, 1, 0.86, 0.94), 0xffffff, { rough: 0.5 });
    const rocks = new PropBatch(world.scene, carveGeometry(lump.build(), 0.12), world.ruinMat, FALLS.length + 44, { shadow: true, tint: true }),
      rng = seeded(77),
      rockTint = (o: Prop) => o.tint.setHex([0x8d7078, 0x7d6272, 0x9a7470][(rng() * 3) | 0]);
    this.falls = FALLS.map(([s, a, near, size]) => {
      const o = rocks.add();
      rockTint(o);
      o.visible = false;
      return { s, a, near, size, o, at: 0, y: 0, v: 0, spin: V(rng() * 3 - 1.5, rng() * 3 - 1.5, rng() * 3 - 1.5) };
    });
    for (let i = 0; i < 30; i++) {
      const o = rocks.add(),
        k = i / 30,
        r = Math.sqrt(k);
      rockTint(o);
      o.visible = false;
      o.scale.setScalar(4.4 + rng() * 2.6);
      o.rotation.set(rng() * 6, rng() * 6, rng() * 6);
      this.rubble.push({ o, a: Math.cos(i * 2.4) * r, b: Math.sin(i * 2.4) * r, back: rng() * 5 + (1 - r) * 6 });
    }
    for (let i = 0; i < 14; i++) {
      const o = rocks.add(),
        r = Math.sqrt(i / 14);
      rockTint(o);
      o.visible = false;
      this.door.push({ o, v: V(), at: this.place(DOOR + rng() * 4, Math.cos(i * 2.4) * r * 11, Math.sin(i * 2.4) * r * 10, V()) });
    }
    this.crystals(world.scene);
    for (const s of HOPS) {
      const c = this.at(s);
      world.addRing(c.x, Math.max(c.y, CFG.lavaY + 13), c.z, c.yaw, 7.4);
    }
    this.show(false);
  }

  /* ---- the shape ---- */
  /** The line itself, `s` metres along. The object is reused. */
  at(s: number) {
    const f = clamp(s / STEP, 0, this.n - 1.001),
      i = f | 0,
      k = f - i,
      o = this.spot;
    o.x = lerp(this.px[i], this.px[i + 1], k);
    o.y = lerp(this.py[i], this.py[i + 1], k);
    o.z = lerp(this.pz[i], this.pz[i + 1], k);
    o.yaw = lerp(this.yaw[i], this.yaw[i + 1], k);
    o.w = lerp(this.w[i], this.w[i + 1], k);
    o.h = lerp(this.h[i], this.h[i + 1], k);
    o.slope = (this.py[i + 1] - this.py[i]) / STEP;
    return o;
  }
  /** A point `a` metres right and `b` metres up from the line. */
  place(s: number, a: number, b: number, out: THREE.Vector3) {
    const c = this.at(s);
    return out.set(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a);
  }
  /** How far along the line a point is, starting the search from `s`. */
  along(x: number, z: number, s: number) {
    for (let k = 0; k < 14; k++) {
      const c = this.at(s),
        d = -(x - c.x) * Math.sin(c.yaw) - (z - c.z) * Math.cos(c.yaw);
      s = clamp(s + clamp(d, -36, 36), 0, this.long);
      if (Math.abs(d) < 0.3) break;
    }
    return s;
  }
  private side(x: number, z: number, c: Spot) {
    return (x - c.x) * Math.cos(c.yaw) - (z - c.z) * Math.sin(c.yaw);
  }
  /** Half the height of the opening `a` metres to one side. */
  private half(c: Spot, a: number) {
    const u = Math.abs(a) / c.w;
    return u < 1 ? c.h * (1 - u ** E) ** (1 / E) : 0;
  }
  /** The questions the world hands over for anything south of the mouth. */
  has(z: number) {
    return this.on && z > MOUTH.z;
  }
  floor(x: number, z: number) {
    const c = this.at(this.along(x, z, this.s));
    return Math.max(c.y - this.half(c, this.side(x, z, c)), CFG.lavaY);
  }
  roof(x: number, z: number) {
    const c = this.at(this.along(x, z, this.s));
    return c.y + this.half(c, this.side(x, z, c));
  }
  solid(x: number, y: number, z: number) {
    const s = this.along(x, z, this.s),
      c = this.at(s),
      a = this.side(x, z, c);
    if (y < CFG.lavaY || Math.abs(y - c.y) > this.half(c, a)) return true;
    if (s < 1 || (!this.open && s > DOOR)) return true;
    return PILLARS.some(q => Math.abs(q[0] - s) < q[2] && (q[0] - s) ** 2 + (q[1] - a) ** 2 < q[2] ** 2);
  }

  /** Keeps the ship inside, after each step has moved it. A wall never stops it: what was speed into the rock becomes speed along
      it, and for as long as the hull is on the rock the view is eased round toward the way out. */
  hold(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel,
      s = this.along(p.x, p.z, this.s),
      c = this.at(s),
      S = Math.sin(c.yaw),
      C = Math.cos(c.yaw),
      W = c.w - HULL,
      H = c.h - HULL,
      pace = v.length();
    let a = this.side(p.x, p.z, c),
      b = p.y - c.y,
      go = -v.x * S - v.z * C,
      va = v.x * C - v.z * S,
      vb = v.y,
      on = 0;
    const wall = (na: number, nb: number) => {
      const into = va * na + (vb - c.slope * go) * nb;
      if (into > 0) {
        va -= na * into;
        vb -= nb * into;
        if (go > 6) go = Math.max(go, Math.sqrt(Math.max(0, pace * pace * (1 - 0.35 * dt) - va * va - vb * vb)));
      }
    };
    const q = (Math.abs(a) / W) ** E + (Math.abs(b) / H) ** E;
    if (q > 0.62) {
      let na = (Math.sign(a) * (Math.abs(a) / W) ** (E - 1)) / W,
        nb = (Math.sign(b) * (Math.abs(b) / H) ** (E - 1)) / H;
      const l = Math.hypot(na, nb) || 1;
      na /= l;
      nb /= l;
      const near = smooth(0.62, 1, q);
      va -= na * near * 26 * dt; // a cushion of air a few metres deep, as over the ground
      vb -= nb * near * 26 * dt;
      if (q > 1) {
        const f = q ** (-1 / E);
        a *= f;
        b *= f;
        wall(na, nb);
        on = 1;
      } else on = near * 0.5;
    }
    // lava: the cushion over it is soft, and it can be flown into, which burns
    const up = c.y + b - CFG.lavaY;
    if (up < 9) {
      vb += (9 - up) * 8 * dt;
      on = Math.max(on, smooth(9, 6, up) * 0.6);
    }
    if (up < 1) {
      b += 1 - up;
      vb = Math.max(vb, 0);
    }
    let at = s;
    for (const [ps, pa, r] of PILLARS) {
      const ds = at - ps,
        da = a - pa,
        R = r + HULL,
        d2 = ds * ds + da * da;
      if (d2 > R * R || k.phased) continue;
      const d = Math.sqrt(d2) || 1,
        ns = ds / d,
        n = da / d || 0.1,
        into = go * ns + va * n;
      at = ps + ns * R;
      a = pa + n * R;
      if (into < 0) {
        va -= n * into;
        go = Math.max(go - ns * into, Math.min(pace, 14) * (ns < 0 ? 0.4 : 1));
        va += (n < 0 ? -1 : 1) * 16; // and round it rather than against it
      }
    }
    // it lies still while it wakes, then lifts off the dais
    if (this.t < 1.7) {
      go = va = 0;
      vb = smooth(0.7, 1.7, this.t) * 5;
    }
    // what bars the way
    const stop = !this.open ? DOOR - 6 : Infinity;
    if (at > stop) {
      at = stop;
      go = Math.min(go, 0);
    }
    for (const g of this.seals)
      if (g.alive && at > g.s - 4 && at < g.s + 3 && !k.phased) {
        at = g.s - 4;
        if (go > CFG.ramSpeed && (k.boosting || k.burst > 0)) g.hp -= 99; // at a full boost the nose does it
        else if (go > 12) g.hit = 1;
        go = Math.min(go, -go * 0.35);
      }
    const back = this.out ? this.long : Math.max(7, this.front + 7);
    if (at < back) {
      at = back;
      go = Math.max(go, 0);
    }
    // back to the world
    const o = this.at(at);
    p.set(o.x + Math.cos(o.yaw) * a, o.y + b, o.z - Math.sin(o.yaw) * a);
    v.set(-S * go + C * va, vb, -C * go - S * va);
    if (on && go > 8) {
      const ahead = this.at(at + 14),
        off = wrapAngle(ahead.yaw - k.yaw);
      if (Math.abs(off) < 1.7) k.veer += clamp(off * 2.4, -1.5, 1.5) * on * dt;
      this.nod += clamp((Math.atan(ahead.slope) * 0.9 - k.nose) * 1.4, -0.7, 0.7) * on * dt;
    }
    if (on === 1 && go > 16) this.bumpT = 0.12;
    this.s = at;
    return Math.max(o.y - this.half(o, a), CFG.lavaY);
  }

  /* ---- what is drawn ---- */
  private rock() {
    const rng = seeded(512),
      N = 26,
      rings = Math.round(this.long / BOLD) + 1,
      basalt = new THREE.Color(0x6d5568),
      ledge = new THREE.Color(0x9a7470),
      hot = new THREE.Color(0xd06a3a),
      col = new THREE.Color(),
      row = (i: number) => {
        const s = Math.min(i * BOLD, this.long + 4),
          c = { ...this.at(Math.min(s, this.long)) },
          bare = smooth(this.long, this.long - 14, s);
        return Array.from({ length: N }, (_, j) => {
          const th = (j / N) * TAU,
            u = Math.cos(th),
            v = Math.sin(th),
            r = (Math.abs(u) ** E + Math.abs(v) ** E) ** (-1 / E),
            // rough only outward, so what the ship slides along is never inside what you see
            big = fbm(s * 0.031 + 40, u * 1.7 + v * 2.3 + 9),
            f = 1.05 + bare * (0.62 * big * big + 0.13 * hash2(i * 3 + 1, j * 7 + 2)),
            a = c.w * r * u * f,
            b = c.h * r * v * f,
            q = s > this.long ? s - this.long : 0;
          return V(c.x + Math.cos(c.yaw) * a, c.y + b, c.z - Math.sin(c.yaw) * a - q);
        });
      };
    let was = row(0),
      b = new GeoBatch(rng, SURFACE.cliff.scale);
    const geos: THREE.BufferGeometry[] = [],
      face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, mid: THREE.Vector3) => {
        _n.crossVectors(_p.subVectors(q, p), _q.subVectors(r, p)).normalize();
        const flip = _n.dot(_p.subVectors(mid, p)) < 0;
        if (flip) _n.negate();
        const y = (p.y + q.y + r.y) / 3;
        col.copy(basalt).lerp(ledge, smooth(0.3, 0.95, _n.y) * 0.6);
        col.lerp(hot, smooth(CFG.lavaY + 15, CFG.lavaY + 1, y) * 0.8);
        col.multiplyScalar((0.72 + rng() * 0.4) * lerp(0.62, 1.25, fbm((p.x + p.z) * 0.045, p.y * 0.09 + p.z * 0.02)));
        if (flip) b.tri(p, r, q, col);
        else b.tri(p, q, r, col);
      };
    const c0 = this.at(0),
      end = V(c0.x + Math.sin(c0.yaw) * 7, c0.y, c0.z + Math.cos(c0.yaw) * 7);
    for (let j = 0; j < N; j++) face(was[j], was[(j + 1) % N], end, V(this.at(12).x, c0.y, this.at(12).z));
    for (let i = 1; i <= rings; i++) {
      const now = row(i),
        c = this.at((i - 0.5) * BOLD),
        mid = V(c.x, c.y, c.z);
      for (let j = 0; j < N; j++) {
        const k = (j + 1) % N;
        if (Math.max(was[j].y, was[k].y, now[j].y, now[k].y) < CFG.lavaY - 2) continue;
        face(was[j], was[k], now[j], mid);
        face(was[k], now[k], now[j], mid);
      }
      was = now;
      if (i % 9 === 0 || i === rings) {
        geos.push(isleOf(b.build(), -1));
        b = new GeoBatch(rng, SURFACE.cliff.scale);
      }
    }
    // the hall's pillars, and teeth hanging from the roof, all of them clear of the way through
    const rough = [0x7d6272, 0x8d6e74, 0x6a5266],
      stack = new GeoBatch(rng, SURFACE.cliff.scale);
    for (const [s, a, r] of PILLARS) {
      const c = { ...this.at(s) },
        tall = c.h * 2.5,
        at = this.place(s, a, 0, V());
      [1.7, 1, 1.05, 1.8].forEach((k, i, all) => {
        if (i < 3) stack.add(cyl(r * all[i + 1], r * k, tall / 3 + 0.5, 9), M(at.x, c.y - tall / 2 + (tall * (i + 0.5)) / 3, at.z, 0, rng() * 6), rough[(rng() * 3) | 0], { rough: r * 0.3, jitter: 0.14 });
      });
    }
    for (let s = 110; s < this.long - 20; s += 7 + rng() * 9) {
      const c = { ...this.at(s) },
        a = (rng() * 1.5 - 0.75) * c.w,
        top = this.half(c, a) * 1.24,
        long = top - this.half(c, a) + 1.5 + rng() * 2.4,
        at = this.place(s, a, top - long / 2, V());
      stack.add(new THREE.ConeGeometry(0.8 + rng() * 1.5, long, 5), M(at.x, at.y, at.z, Math.PI + rng() * 0.2, rng() * 6), rough[(rng() * 3) | 0], { rough: 0.4, jitter: 0.14 });
    }
    geos.push(isleOf(stack.build(), -1));
    const shell = staticBatch(this.world.scene, geos, this.world.cliffMat, true);
    shell.castShadow = false;
    let x0 = 1e9,
      x1 = -1e9,
      z1 = -1e9;
    for (let i = 0; i < this.n; i++) {
      x0 = Math.min(x0, this.px[i] - 50);
      x1 = Math.max(x1, this.px[i] + 50);
      z1 = Math.max(z1, this.pz[i] + 30);
    }
    const lava = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - MOUTH.z), lavaMaterial());
    lava.rotation.x = -Math.PI / 2;
    lava.position.set((x0 + x1) / 2, CFG.lavaY, (MOUTH.z + z1) / 2);
    this.world.scene.add(lava);
    this.inside.push(shell, lava);
  }
  /** Axes at a point of the line: x to the right, y up, z back the way you came. */
  private frame(s: number) {
    const c = this.at(s);
    return M(c.x, c.y, c.z, 0, c.yaw);
  }
  /** An arch of dressed stone round the tunnel, open where the lava is, with a rune on each block. */
  private arch(b: GeoBatch, g: GeoBatch, at: THREE.Matrix4, w: number, h: number, rng: () => number, thick = 2.4, deep = 2.6, runes = true) {
    const n = 13,
      ring = (f: number, th: number) => {
        const u = Math.cos(th),
          v = Math.sin(th),
          r = (Math.abs(u) ** E + Math.abs(v) ** E) ** (-1 / E);
        return [w * r * u * f, h * r * v * f] as const;
      };
    for (let i = 0; i < n; i++) {
      const t0 = lerp(-0.72, Math.PI + 0.72, i / n),
        t1 = lerp(-0.72, Math.PI + 0.72, (i + 1) / n),
        p = ring(1, t0),
        q = ring(1, t1),
        long = Math.hypot(q[0] - p[0], q[1] - p[1]),
        tilt = Math.atan2(q[1] - p[1], q[0] - p[0]),
        key = i === 6,
        T = key ? thick * 1.35 : thick,
        D = key ? deep * 1.25 : deep,
        m = at.clone().multiply(M((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0, 0, 0, tilt)).multiply(M(0, -thick / 2 - 0.3, 0, rng() * 0.05, 0, rng() * 0.05));
      b.add(box(long * 0.95, T, D), m, CARVED.stone[(rng() * 4) | 0], { rough: 0.22 });
      if (key || i % 4 === 0) b.add(box(long * 0.97, 0.3, D + 0.24), m.clone().multiply(M(0, T * 0.3, 0)), 0xe0a356, { gold: 1 });
      if (!runes) continue;
      const kind = rng(),
        put = (x: number, y: number, wide: number, tall: number, r = 0) => g.add(box(wide, tall, 0.12), m.clone().multiply(M(x, y, D / 2 + 0.05, 0, 0, r)), 0xffffff, { jitter: 0.3 });
      put(-0.75, 0, 0.2, 1.3);
      if (kind < 0.35) put(0.1, 0, 0.2, 1.5, 0.8);
      else if (kind < 0.7) put(0, 0.5, 1.2, 0.2);
      else put(0.1, 0, 0.2, 1.5, -0.8);
      put(0.75, 0, 0.2, 1.3);
    }
  }
  /** What was built down here: the arches along the way, and the vault with its ring of stones. */
  private masonry() {
    const rng = seeded(907),
      b = new GeoBatch(rng),
      g = new GeoBatch(rng);
    b.patina = true;
    for (const s of ARCHES) {
      const c = this.at(s);
      this.arch(b, g, this.frame(s), c.w * 0.99, c.h * 0.99, rng);
    }
    const c = this.at(DOOR);
    this.arch(b, g, this.frame(DOOR), c.w, c.h, rng, 3.4, 5);
    // the dais the ship lies on, and the stones round it
    const y = this.at(START).y,
      foot = y - this.at(START).h,
      here = this.frame(START);
    for (const [r, top] of [
      [13, 2],
      [10.5, 3.4],
      [8, 4.8],
    ])
      b.add(cyl(r, r + 0.6, 1.7, 22), here.clone().multiply(M(0, foot - y + top, 0)), CARVED.stone[1], { rough: 0.12 });
    b.add(new THREE.TorusGeometry(8, 0.2, 5, 44), here.clone().multiply(M(0, foot - y + 5.7, 0, Math.PI / 2)), 0xe0a356, { gold: 1 });
    g.add(new THREE.TorusGeometry(9.3, 0.13, 4, 44), here.clone().multiply(M(0, foot - y + 4.3, 0, Math.PI / 2)), 0xffffff);
    for (let i = 0; i < 9; i++) {
      const a = ((i + 0.5) / 9) * TAU,
        R = 16.6,
        x = Math.sin(a) * R,
        z = Math.cos(a) * R;
      if (z < -9 && Math.abs(x) < 11) continue;
      const tall = 15 + rng() * 4,
        m = here.clone().multiply(M(x, foot - y + tall / 2, z, 0, a));
      b.add(cyl(1.5, 2.1, tall, 4), m.clone().multiply(M(0, 0, 0, 0, Math.PI / 4)), 0xbfa58c, { rough: 0.3 });
      b.add(cyl(0.02, 1.5, 1.7, 4), m.clone().multiply(M(0, tall / 2 + 0.85, 0, 0, Math.PI / 4)), 0xcab096, { rough: 0.1, gold: 1 });
      for (let k = -2; k < 3; k++) {
        const put = (dx: number, dy: number, w: number, h: number, r = 0) => g.add(box(w, h, 0.12), m.clone().multiply(M(dx, k * 2.3 + dy, -(1.28 - k * 0.09), 0, 0, r)), 0xffffff, { jitter: 0.3 });
        put(0, 0, 0.18, 1.3, rng() < 0.5 ? 0.5 : -0.5);
        put(rng() < 0.5 ? 0.4 : -0.4, 0.2, 0.18, 1.1);
      }
    }
    const stone = b.build();
    dressGeometry(isleOf(stone, -1), { edge: 0.3, gold: stone.userData.gold });
    const walls = staticBatch(this.world.scene, [stone], this.world.ruinMat, true),
      runes = staticBatch(this.world.scene, [g.build()], this.world.glyphMat, false);
    this.inside.push(walls, runes);
  }
  /** The way out as the canyon sees it. The arch is always there; the canyon's own rock fills it unless someone is coming through. */
  private mouth() {
    const rng = seeded(33),
      b = new GeoBatch(rng),
      g = new GeoBatch(rng),
      c = this.at(this.long);
    b.patina = true;
    this.arch(b, g, M(MOUTH.x, c.y, MOUTH.z - 1), c.w * 1.02, c.h * 1.02, rng, 4.6, 7, false);
    this.arch(b, g, M(MOUTH.x, c.y, MOUTH.z - 5), c.w * 1.24, c.h * 1.24, rng, 3.4, 3);
    this.world.still.ruin.push(b.build());
    this.world.still.glyph.push(g.build());
    // the piece of cliff inside the arch was left out of the canyon's floor for this
    const fill = new GeoBatch(rng, SURFACE.cliff.scale);
    fill.pos = this.world.doorway.pos;
    fill.col = this.world.doorway.col;
    return staticBatch(this.world.scene, [isleOf(fill.build(), this.world.islands.length)], this.world.cliffMat, true);
  }
  /** The two crystals grown across the way: a heart to break, and spikes from every side that go with it. */
  private crystals(scene: THREE.Scene) {
    const batch = new PropBatch(scene, gem(1.9, 6, 12, 3), gemMaterial(), 48, { tint: true }),
      rng = seeded(19);
    for (const [i, seal] of this.seals.entries()) {
      const heart = batch.add();
      heart.position.copy(seal.pos);
      this.shafts.push({ o: heart, seal, core: true, size: V(2.5, 2.9, 2.5) });
      const c = { ...this.at(seal.s) },
        q = SEALS[i],
        n = 17;
      for (let k = 0; k < n; k++) {
        const th = ((k + rng() * 0.6) / n) * TAU,
          u = Math.cos(th),
          v = Math.sin(th),
          r = (Math.abs(u) ** E + Math.abs(v) ** E) ** (-1 / E),
          root = this.place(seal.s + (rng() - 0.5) * 4, c.w * r * u * 1.12, c.h * r * v * 1.12, V()),
          // each reaches from the wall most of the way to the heart
          tip = this.place(seal.s - 1 + rng() * 2, q.a + u * 3.4, q.b + v * 4, V()),
          far = root.distanceTo(tip) * (0.72 + rng() * 0.28),
          o = batch.add(),
          way = tip.sub(root).normalize();
        o.position.copy(root).addScaledVector(way, far * 0.42);
        o.quaternion.setFromUnitVectors(V(0, 1, 0), way);
        const fat = 1 + rng() * 0.9;
        this.shafts.push({ o, seal, core: false, size: V(fat, far / 3.6, fat) });
      }
    }
  }

  /* ---- coming and going ---- */
  private show(on: boolean) {
    for (const o of this.inside) o.visible = on;
    this.plug.visible = !on;
  }
  /** Everything of the world outside is left undrawn while the rock hides it. */
  private hide(on: boolean) {
    if (on === this.hid) return;
    this.hid = on;
    if (on) {
      this.away = this.world.outside.filter(o => o.visible);
      for (const o of this.away) o.visible = false;
    } else for (const o of this.away) o.visible = true;
  }
  /** Puts the ship to sleep in the vault. */
  begin(k: PlayerSkiff) {
    this.on = true;
    this.out = this.open = false;
    this.s = START;
    this.front = -1;
    this.t = this.nod = this.bumpT = this.dustT = this.told = 0;
    this.rumbleT = 0.9;
    const c = this.at(START);
    k.reset(c.x, c.z, c.yaw, c.y - 30);
    k.pos.y = k.mark.y = c.y - c.h + 8.4;
    for (const [i, q] of this.seals.entries()) {
      q.alive = true;
      q.hp = SEALS[i].hp;
      q.hit = q.age = 0;
    }
    for (const f of this.falls) {
      f.at = 0;
      f.v = 0;
      f.o.visible = false;
    }
    for (const r of this.rubble) r.o.visible = false;
    for (const [i, d] of this.door.entries()) {
      d.o.visible = true;
      d.o.position.copy(d.at);
      d.o.scale.setScalar(3.6 + hash2(i, 4) * 1.8);
      d.o.rotation.set(i, i * 2, i * 3);
      d.v.set(0, 0, 0);
    }
    this.show(true);
    this.hide(true);
    this.bright = this.world.sun.intensity;
    this.daylight();
  }
  /** No sun gets in, except at the mouth. */
  private daylight() {
    const k = smooth(this.long - 90, this.long + 4, this.s);
    this.world.sun.intensity = this.bright * k;
    this.world.sun.shadow.autoUpdate = k > 0;
  }
  /** Takes it all away again: the ship is well out, or the run is over. */
  end() {
    if (!this.on) return;
    this.on = false;
    this.world.sun.intensity = this.bright;
    this.world.sun.shadow.autoUpdate = true;
    for (const q of this.seals) q.alive = false;
    for (const list of [this.falls, this.rubble, this.door]) for (const f of list) f.o.visible = false;
    this.pose(0);
    this.hide(false);
    this.show(false);
  }
  /** The next thing to face for someone who has lost their way. */
  ahead(out: THREE.Vector3) {
    const g = this.seals.find(q => q.alive && q.s > this.s && q.s < this.s + 70);
    return g ? out.copy(g.pos) : this.place(Math.min(this.s + 45, this.long), 0, 0, out);
  }
  get rings(): EnergyRing[] {
    return this.world.rings.slice(-HOPS.length);
  }

  /** Once a frame while it is on. */
  update(dt: number, game: GameManager) {
    if (!this.on) return;
    const k = game.skiff,
      { fx, audio, rig } = game;
    this.t += dt;
    this.daylight();
    if (this.long - this.s < 330) this.hide(false);
    // the vault: the stones light, the ground shakes, and what bars the door comes down
    this.rumbleT -= dt;
    if (!this.open && this.t > 2.7) {
      this.open = true;
      const c = { ...this.at(DOOR) };
      for (const d of this.door) {
        d.v.set(rand(-7, 7), rand(-2, 9), 0).addScaledVector(_p.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)), rand(16, 38));
        for (let i = 0; i < 2; i++) fx.puff(d.at.x + rand(-3, 3), d.at.y + rand(-3, 3), d.at.z + rand(-3, 3), rand(-9, 9), rand(-2, 6), rand(-9, 9), rand(0.8, 1.6), rand(2, 4), 0.5, 0.34, 0.28);
      }
      audio.crumble();
      fx.shock(c.x, c.y, c.z, 26, 0.5, 2.6, 1.1, 0.4, false);
      rig.shake(0.7);
      this.rumbleT = 2;
    }
    if (this.rumbleT < 0) {
      this.rumbleT = rand(2.2, 3.6);
      rig.shake(this.open ? 0.3 : 0.42);
      if (this.open) audio.crumble();
      else audio.strain();
    }
    for (const d of this.door)
      if (d.o.visible && this.open) {
        d.v.y -= 30 * dt;
        d.o.position.addScaledVector(d.v, dt);
        d.o.rotation.x += d.v.z * dt * 0.1;
        d.o.scale.multiplyScalar(1 - 0.9 * dt);
        if (d.o.scale.x < 0.5) d.o.visible = false;
      }
    this.crush(dt, game);
    this.drop(dt, game);
    for (const g of this.seals) {
      if (!g.alive) continue;
      g.hit = Math.max(0, g.hit - dt * 5);
      if (this.s > g.s - 60) g.age += dt;
      if (g.hp <= 0 || g.age > 8.5 || (this.s > g.s + 3 && k.phased === false)) this.shatter(g, game);
    }
    this.pose(this.t);
    this.bumpT = Math.max(0, this.bumpT - dt);
    if (this.bumpT > 0 && Math.random() < dt * 60) {
      // stone against stone
      const c = this.at(this.s),
        a = this.side(k.pos.x, k.pos.z, c),
        r = Math.hypot(a, k.pos.y - c.y) || 1,
        x = k.pos.x + (Math.cos(c.yaw) * a * 1.7) / r,
        z = k.pos.z - (Math.sin(c.yaw) * a * 1.7) / r,
        y = k.pos.y + ((k.pos.y - c.y) * 1.7) / r;
      for (let i = 0; i < 3; i++) fx.spark(x, y, z, k.vel.x * 0.5 + rand(-7, 7), rand(-5, 8), k.vel.z * 0.5 + rand(-7, 7), rand(0.15, 0.4), rand(0.06, 0.13), 3.6, 2, 0.7);
    }
    // grit sifts down everywhere ahead
    this.dustT += dt * 26;
    while (this.dustT > 1) {
      this.dustT--;
      const s = this.s + rand(10, 80),
        c = this.at(s),
        a = rand(-0.8, 0.8) * c.w,
        y = this.half(c, a);
      this.place(s, a, y, _p);
      if (Math.random() < 0.3) fx.puff(_p.x, _p.y, _p.z, 0, rand(-9, -4), 0, rand(0.7, 1.3), rand(0.7, 1.6), 0.36, 0.25, 0.22);
      else fx.shard(_p.x, _p.y, _p.z, rand(-2, 2), rand(-12, -3), rand(-2, 2), rand(0.8, 1.5), rand(0.12, 0.42), 0.2, 0.14, 0.15);
    }
    // words, only where someone needs them
    if (!(this.told & 1) && this.seals[0].alive && this.s > SEALS[0].s - 85) {
      this.told |= 1;
      game.hud.toast('Shoot the crystal to get through', 2600);
    }
    if (!(this.told & 2) && this.s > SEALS[1].s + 70) {
      this.told |= 2;
      game.hud.toast(game.pad.on ? 'The tunnel is falling in. Hold LT to boost' : game.touch.on ? 'The tunnel is falling in. Hold BOOST' : 'The tunnel is falling in. Hold Shift to boost', 2800);
    }
  }
  /** The roof coming down behind. It keeps to a distance it can be heard from, gains on a ship that dawdles, and shoves it on. */
  private crush(dt: number, game: GameManager) {
    const k = game.skiff,
      { fx, rig } = game;
    if (this.front < 0) {
      if (this.s < DOOR + 40) return;
      this.front = DOOR - 34;
    }
    const gap = this.s - this.front,
      go = Math.max(0, -k.vel.x * Math.sin(this.at(this.s).yaw) - k.vel.z * Math.cos(this.at(this.s).yaw)),
      held = this.seals.some(q => q.alive && q.s > this.s && q.s - this.s < 60);
    // a crystal takes the time it takes: it waits a little way back for that
    const want = held ? smooth(26, 40, gap) * 18 : gap > 62 ? go + (gap - 62) * 1.2 : lerp(17, Math.max(17, go), smooth(24, 62, gap));
    this.front = Math.min(this.front + want * dt, this.long + (this.out ? 0 : -20));
    if (gap < 13 && !this.out) {
      const yaw = this.at(this.s).yaw;
      k.boost = k.st.cell;
      if (Math.abs(wrapAngle(yaw - k.yaw)) < 1.2) k.kick(0.6);
      else {
        // turned round and flying into it: it throws the ship back, and the view comes round to the way out
        k.vel.set(-Math.sin(yaw) * 40, 4, -Math.cos(yaw) * 40);
        game.faceNext();
      }
      rig.shake(0.6);
      this.front -= 10;
      if (k.hull > k.st.hull * 0.4) k.damage(k.st.hull * 0.06, 0, 0);
    }
    const c = { ...this.at(this.front) };
    for (const r of this.rubble) {
      r.o.visible = true;
      this.place(Math.max(0, this.front - r.back), r.a * c.w, r.b * c.h, r.o.position);
      r.o.rotation.x += dt * want * 0.02;
    }
    if (Math.random() < dt * 60) {
      this.place(this.front + rand(0, 9), rand(-0.9, 0.9) * c.w, rand(-0.6, 0.9) * c.h, _p);
      fx.puff(_p.x, _p.y, _p.z, rand(-6, 6), rand(-8, 3), rand(-6, 6), rand(0.7, 1.5), rand(3, 6), 0.42, 0.28, 0.24);
      fx.shard(_p.x, _p.y, _p.z, rand(-9, 9), rand(-12, 2), rand(-9, 9), rand(0.7, 1.4), rand(0.5, 1.6), 0.24, 0.17, 0.18);
    }
  }
  /** Rocks let go ahead, always to one side of the way, and go into the lava. */
  private drop(dt: number, game: GameManager) {
    const k = game.skiff,
      { fx, audio, rig } = game;
    for (const f of this.falls) {
      if (f.at === 2) {
        if (f.o.visible && f.s < this.s - 40) f.o.visible = false;
        continue;
      }
      const c = { ...this.at(f.s) },
        half = this.half(c, f.a);
      if (!f.at) {
        if (!this.open || f.s - this.s > f.near || f.s < this.s) continue;
        f.at = 1;
        f.y = c.y + half + f.size * 0.6;
        f.v = 0;
        f.o.visible = true;
        f.o.scale.setScalar(f.size);
        this.place(f.s, f.a, half, _p);
        for (let i = 0; i < 8; i++) fx.puff(_p.x + rand(-2, 2), _p.y, _p.z + rand(-2, 2), rand(-4, 4), rand(-9, -2), rand(-4, 4), rand(0.6, 1.2), rand(1.4, 3), 0.42, 0.3, 0.25);
      }
      f.v += 34 * dt;
      f.y -= f.v * dt;
      this.place(f.s, f.a, f.y - c.y, f.o.position);
      f.o.rotation.x += f.spin.x * dt;
      f.o.rotation.z += f.spin.z * dt;
      const low = Math.max(c.y - half, CFG.lavaY);
      // one that catches the ship knocks it aside and costs it a little, never the last of its hull
      if (f.o.position.distanceTo(k.pos) < f.size + 1.6 && !k.phased) {
        _p.subVectors(k.pos, f.o.position).normalize();
        k.vel.addScaledVector(_p, 14);
        if (k.hull > k.st.hull * 0.45 && k.damage(k.st.hull * 0.08, _p.x, _p.z)) rig.shake(0.4);
      }
      if (f.y > low + f.size * 0.2) continue;
      f.at = 2;
      const p = f.o.position,
        wet = low <= CFG.lavaY;
      if (wet) f.o.visible = false;
      rig.shake(clamp(0.5 - p.distanceTo(k.pos) / 160, 0, 0.4));
      if (audio.ctx) audio.tone('sine', 90, 34, 0.5, 0.35);
      for (let i = 0; i < (wet ? 46 : 14); i++) {
        const a = rand(TAU),
          v = rand(2, 13);
        if (wet) fx.spark(p.x + Math.cos(a) * 2, low + 0.4, p.z + Math.sin(a) * 2, Math.cos(a) * v, rand(10, 30), Math.sin(a) * v, rand(0.7, 1.5), rand(0.16, 0.42), 3.6, rand(0.8, 1.9), 0.2, 30, 0.5);
        else fx.shard(p.x, low + 0.5, p.z, Math.cos(a) * v, rand(3, 14), Math.sin(a) * v, rand(0.6, 1.2), rand(0.3, 0.9), 0.3, 0.2, 0.2);
      }
      fx.shock(p.x, low + 0.6, p.z, 13, 0.5, wet ? 2.6 : 0.6, wet ? 0.9 : 0.4, wet ? 0.2 : 0.3);
    }
  }
  /** Shots and blasts end here. */
  hurt(g: CaveSeal, dmg: number, game: GameManager) {
    if (!g.alive) return;
    g.hp -= dmg;
    g.hit = 1;
    game.audio.tick();
    if (g.hp <= 0) this.shatter(g, game);
  }
  private shatter(g: CaveSeal, game: GameManager) {
    if (!g.alive) return;
    g.alive = false;
    const { fx, audio, rig } = game,
      p = g.pos;
    for (const q of this.shafts)
      if (q.seal === g) {
        const at = q.o.position;
        for (let i = 0; i < (q.core ? 20 : 4); i++)
          fx.shard(at.x + rand(-1.5, 1.5), at.y + rand(-2, 2), at.z + rand(-1.5, 1.5), rand(-16, 16) - Math.sin(g.yaw) * 20, rand(-8, 14), rand(-16, 16) - Math.cos(g.yaw) * 20, rand(0.9, 1.8), rand(0.4, 1.3), i % 2 ? 0.9 : 0.12, 0.12, i % 2 ? 0.4 : 0.18);
      }
    fx.shock(p.x, p.y, p.z, 30, 0.5, 2, 0.6, 1.3, false);
    fx.flash(p.x, p.y, p.z, 16, 0.22, 2, 0.8, 1.3);
    fx.light(p.x, p.y, p.z, 0xff5a9c, 700, 0.6);
    audio.crack(p.x, p.z);
    audio.crumble();
    rig.shake(0.6);
    rig.punch(4);
    if (game.lock === g) game.lock = null;
  }
  private pose(t: number) {
    for (const q of this.shafts) {
      const g = q.seal;
      q.o.visible = this.on && g.alive && Math.abs(g.s - this.s) < 260;
      if (!q.o.visible) continue;
      const beat = q.core ? 1 + 0.05 * Math.sin(t * 5) + g.hit * 0.16 : 1;
      q.o.scale.copy(q.size).multiplyScalar(beat);
      if (q.core) {
        q.o.rotation.y = t * 0.5;
        q.o.tint.setRGB(2.4 + g.hit * 3, 0.5 + g.hit * 1.4, 1.35 + g.hit * 2);
      } else q.o.tint.setRGB(0.85 + g.hit * 0.7, 0.16 + g.hit * 0.2, 0.5 + g.hit * 0.4);
    }
  }
}
