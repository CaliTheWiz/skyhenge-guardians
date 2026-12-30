/* SKYHENGE GUARDIANS / warren.ts
   The tunnels under the canyon's lava. They are there at home only: two holes in the lava that are seen from close by, ways that fork and end in
   nothing, walls of cracked slabs with fire behind them that any gun breaks, and at the end of it all the great room under the volcano, where the
   Arrow's skin flies free. burrow.ts has the shape of it, aerie.ts the room, carver.ts the stone. Nothing anywhere says that it is there.
   Nothing is loaded for it either: it is built a little at a time while a ship is at home, and lies in the same world as everything else. */
import * as THREE from 'three';
import { furnish, hallLight, lakeMaterial, pourMaterial } from './aerie';
import { BLOCK, ENDS, GRID, MOUTHS, ROOM, WALLS, WAYS_OF, blocks, lavaAt, noise, out, pillarAt, outOf, outOfRoom, skin, spotOf, wayOf } from './burrow';
import type { Way } from './burrow';
import { dress, glow, joined, lamps } from './grotto';
import type { Lamp } from './grotto';
import { AIR, BLAST, Carver, FLARE, LAMP, emberMaterial, geometryOf } from './carver';
import { CFG, TAU, clamp, hash2, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { Joining } from './joining';
import type { Manner } from './joining';
import { Works } from './making';
import type { Making } from './making';
import { HOLES, rim } from './lava';
import { carved } from './runes';
import { PAY } from './upgrades';
import { Barrier } from './walls';
import type { WallKind } from './walls';
import { GeoBatch, M, box } from './world';
import type { PlayerSkiff } from './entities';
import type { GameManager } from './main';
import type { WorldBuilder } from './world';
import type { CaveSeal, FindId, Hull, HullMotion } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  _n = V(),
  _p = V(),
  _q = V(),
  _o = V(),
  _up = V(0, 1, 0),
  _m = new THREE.Matrix4(),
  _t = new THREE.Quaternion(),
  _r = new THREE.Quaternion();
/** Room the ship's hull takes, how thick a wall is on either side of its middle, and what it takes to break one. */
const HULL = 1.9,
  THICK = 1.5,
  TOUGH = 17;
/** How far off the middle of a wall a ship is kept: clear of what stands out of it. */
const STAND = 9.5;
/** How high over the canyon's lava a hole takes hold of a ship, and where the shaft hands it over to the volcano's vent. */
const BRIM = 5,
  CHIMNEY = { x: -9, z: 13, r: 17, top: -96 } as const;

/** One of the walls, and what a gun aims at in it. */
interface Wall extends Barrier {
  readonly seal: CaveSeal;
}
/** What each of them is, in the order of WALLS: broken rock and basalt by turns, carved stone more often the nearer to the great room, and its own door last. */
const KINDS: readonly WallKind[] = ['rock', 'basalt', 'basalt', 'rock', 'rock', 'carved', 'basalt', 'rock', 'basalt', 'rock', 'rock', 'carved', 'carved'];
const REST: HullMotion = { t: 0, dt: 0, pace: 0.45, boost: 0, steer: 0.35, drift: 0, turn: 0.2, rise: 0.05, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, shown: false };
/** How it comes to the ship: twice round on wide wings, then they shut and it drops on it, as a hawk does. */
const STOOP: Partial<Manner> = {
  time: 4.2,
  turns: 2,
  wide: 8.6,
  span: 5.8,
  beat: 1.15,
  curl: 1,
  fold: 0,
  hue: [1, 0.62, 0.22],
  trail: [0xffe0a0, 0xd8542c],
  pose: (m, k, dive) => {
    m.boost = dive ? smooth(0, 0.35, dive) : 0;
    m.pace = 0.35 + 0.5 * k;
    m.rise = 0.3 * (1 - k);
  },
};
/** How big the hawk is in its room, how fast it goes, and how near a ship has to come. */
const BIRD = { size: 2.1, pace: 23, near: 19 } as const;

export class Warren {
  /** It is there: a ship is at home. */
  on = false;
  readonly walls: Wall[] = [];
  readonly seals: CaveSeal[] = [];
  /** How far a ship is in: 0 in the canyon, 1 with no way to see out. */
  depth = 0;
  /** A ship is in the great room. */
  hall = 0;
  readonly ways = WAYS_OF;
  private near: readonly Way[] = WAYS_OF;
  private readonly mid = V(0, 1e5, 0);
  private works: Works<true> | null = null;
  private done = false;
  private readonly rock = emberMaterial();
  private readonly lake = lakeMaterial();
  private readonly pour = pourMaterial();
  /** What is drawn: in the tunnels, round the holes, and in the room. */
  private readonly parts: { readonly o: THREE.Object3D; readonly at: THREE.Vector3; readonly r: number; readonly of: 'way' | 'mouth' | 'room' }[] = [];
  private away: THREE.Object3D[] = [];
  private hid = false;
  private bright = 0;
  private bumpT = 0;
  private dustT = 0;
  private bird: Hull | null = null;
  private birdA = -1.2;
  private readonly motion: HullMotion = { ...REST };
  private joining: Joining | null = null;
  /** What hangs at the dead ends, one for each. */
  private readonly veins: { readonly o: THREE.Object3D; readonly id: FindId; readonly at: THREE.Vector3 }[] = [];
  constructor(private readonly world: WorldBuilder) {
    WALLS.forEach(([from, to, at], i) => {
      const w = wayOf(from, to),
        p = V(lerp(w.a.x, w.b.x, at), lerp(w.a.y, w.b.y, at), lerp(w.a.z, w.b.z, at)),
        d = V(w.b.x - w.a.x, w.b.y - w.a.y, w.b.z - w.a.z).normalize(),
        kind = KINDS[i],
        b = new Barrier(p, d, Math.min(w.a.r, w.b.r, 13.5), kind, kind === 'carved' ? 0 : i % 2, kind === 'rock' ? i * 1.7 : 0),
        seal: CaveSeal = { kind: 'seal', i, by: 'wall', s: 0, yaw: Math.atan2(-d.x, -d.z), pos: p, r2: 7 * 7, alive: false, sh: 0, hp: TOUGH, hit: 0, age: 0 };
      world.scene.add(b.root);
      this.seals.push(seal);
      this.walls.push(Object.assign(b, { seal }));
    });
  }

  /* ---------------------------------------------------------------- building it */
  private *build(game: GameManager): Making<true> {
    const { scene } = this.world,
      S = GRID * BLOCK,
      all = lamps(),
      put = (o: THREE.Object3D, of: 'way' | 'mouth' | 'room', at: THREE.Vector3, r: number) => {
        o.visible = false;
        o.matrixAutoUpdate = false;
        scene.add(o);
        this.parts.push({ o, of, at, r });
      };
    yield;
    // the rock, a cube at a time, put together in pieces big enough to be worth a draw of their own
    const heaps = new Map<string, { pos: number[]; nor: number[]; col: number[]; lit: number[]; kind: number[]; idx: number[]; mid: THREE.Vector3; room: boolean }>();
    for (const [i, j, k] of blocks()) {
      const s = skin(i, j, k);
      yield;
      if (!s) continue;
      const mx = (i + 0.5) * S,
        my = (j + 0.5) * S,
        mz = (k + 0.5) * S,
        room = outOfRoom(mx, my, mz) < 14,
        key = room ? `r${Math.floor((Math.atan2(mz - ROOM.z, mx - ROOM.x) / TAU + 0.5) * 6)}` : `${Math.floor(i / 3)},${Math.floor(j / 3)},${Math.floor(k / 3)}`;
      let h = heaps.get(key);
      if (!h) heaps.set(key, (h = { pos: [], nor: [], col: [], lit: [], kind: [], idx: [], mid: V(mx, my, mz), room }));
      const ways = WAYS_OF.filter(w => outOf(w, mx, my, mz) < S * 1.2),
        lit = all.filter(l => l.p.distanceToSquared(_p.set(mx, my, mz)) < 58 * 58 && ways.some(w => joined(w, l.way))),
        from = h.pos.length / 3;
      for (let q = 0; q < s.pos.length; q += 3) this.shade(h, s.pos[q], s.pos[q + 1], s.pos[q + 2], s.nor[q], s.nor[q + 1], s.nor[q + 2], lit, ways);
      for (const v of s.idx) h.idx.push(v + from);
      h.pos.push(...s.pos);
      h.nor.push(...s.nor);
      yield;
    }
    for (const h of heaps.values()) {
      const g = geometryOf(h.pos, h.nor, h.col, h.lit, h.kind, h.idx),
        { center, radius } = g.boundingSphere!;
      put(new THREE.Mesh(g, this.rock), h.room ? 'room' : 'way', center.clone(), radius);
      yield;
    }
    // the lava along the floors
    for (const w of WAYS_OF) {
      if (!w.lava || Math.hypot(w.b.x - w.a.x, w.b.z - w.a.z) < 1) continue;
      const g = this.stream(w);
      put(new THREE.Mesh(g, this.lake), 'way', g.boundingSphere!.center.clone(), g.boundingSphere!.radius);
      yield;
    }
    for (const m of MOUTHS) {
      for (const o of this.brim(m)) put(o, 'mouth', V(m.x, CFG.lavaY, m.z), 24);
      yield;
    }
    // slabs of the great room's own runes, hanging in the air where the dead ends close
    const slab = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x4a3a52 }),
      glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.6, 2.3), fog: false });
    ENDS.forEach((k, n) => {
      const { x, y, z } = spotOf(k),
        stone = new GeoBatch(seeded(n + 3)),
        lit = new GeoBatch(seeded(n + 3)),
        o = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU + n,
          at = M(Math.cos(a) * 3.1, Math.sin(i * 2.4) * 1.1, Math.sin(a) * 3.1, 0.16 * Math.sin(i * 3), Math.PI / 2 - a, 0.2 * Math.sin(i * 5 + 1));
        stone.add(box(1.75, 2.8, 0.5), at, 0x5b4c66, { rough: 0.1 }).add(box(1.4, 3.15, 0.4), at, 0x6d5c74, { rough: 0.08 });
        for (const e of [-1, 1]) carved(lit, i + n, at.clone().multiply(M(0, 0, e * 0.28, 0, e < 0 ? Math.PI : 0, 0, 0.66, 0.74, 0.7)), 0xffffff);
      }
      o.add(new THREE.Mesh(stone.build(), slab), new THREE.Mesh(lit.build(), glow));
      o.position.set(x, y - 1, z);
      o.visible = false;
      scene.add(o);
      this.veins.push({ o, id: `vein${n as 0}`, at: o.position });
    });
    yield;
    for (const o of dress(all, this.rock, this.pour)) {
      if (o) put(o, 'way', o.geometry.boundingSphere!.center.clone(), o.geometry.boundingSphere!.radius);
      yield;
    }
    const middle = V(ROOM.x, ROOM.y, ROOM.z);
    for (const o of yield* furnish(this.rock, this.pour, this.lake)) put(o, 'room', middle, 110);
    yield;
    const hull = (this.bird = game.skiff.twin('interceptor')),
      at = hull.group;
    at.scale.setScalar(BIRD.size);
    at.visible = false;
    scene.add(at);
    yield;
    this.joining = new Joining(game);
    yield;
    for (const { o } of this.parts) game.ahead(o);
    for (const w of this.walls) game.ahead(w.root);
    game.ahead(this.veins[0].o);
    game.ahead(at);
    return true;
  }
  /** The colour and the light of one corner of rock. */
  private shade(h: { col: number[]; lit: number[]; kind: number[] }, x: number, y: number, z: number, nx: number, ny: number, nz: number, lit: readonly Lamp[], ways: readonly Way[]) {
    const room = smooth(16, 3, outOfRoom(x, y, z)) * (y < -205 ? 1 : 0),
      tone = noise(x * 0.05 + 9, y * 0.09, z * 0.05),
      open = clamp(-out(x + nx * 6, y + ny * 6, z + nz * 6, ways) / 5 + 0.25, 0.3, 1);
    const [r, g, b, l] = glow(x, y, z, nx, ny, nz, lit, ways, open);
    const A = hallLight(x, y, z, nx, ny, nz),
      up = smooth(ROOM.lava, ROOM.lava + 70, y),
      // black and violet in the tunnels; in the room burnt below and slate above, so that what is pale stands out from it
      rock = [lerp(0.2, 0.36, tone), lerp(0.145, 0.25, tone), lerp(0.175, 0.255, tone)],
      { i, edge } = pillarAt(x, z),
      pale = lerp(0.72, 1.2, tone) * lerp(0.62, 1.3, hash2(i, 3)) * lerp(1, 0.45, edge ** 4),
      cut = [lerp(0.27, 0.36, up) * pale, lerp(0.17, 0.42, up) * pale, lerp(0.17, 0.45, up) * pale];
    h.col.push(...[0, 1, 2].map(q => lerp(rock[q], cut[q], room)));
    h.lit.push(lerp(r, A[0] * open, room), lerp(g, A[1] * open, room), lerp(b, A[2] * open, room), lerp(l, A[3], room));
    h.kind.push(0, lerp(1, 0.3, room), room);
  }
  /** Lava along the floor of a way, wide enough to run into the rock on either side. */
  private stream(w: Way) {
    const dx = (w.b.x - w.a.x) / w.long,
      dz = (w.b.z - w.a.z) / w.long,
      flat = Math.hypot(dx, dz),
      ux = dx / flat,
      uz = dz / flat,
      long = w.long * flat,
      N = Math.ceil((long + w.a.r + w.b.r) / 5),
      pos: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const s = lerp(-w.a.r * 0.7, long + w.b.r * 0.7, i / N),
        r = lerp(w.a.r, w.b.r, clamp(s / long, 0, 1)) + 5;
      for (let j = 0; j <= 8; j++) {
        const a = (j / 4 - 1) * r,
          x = w.a.x + ux * s - uz * a,
          z = w.a.z + uz * s + ux * a;
        pos.push(x, lavaAt(x, lerp(w.fa, w.fb, clamp(s / long, 0, 1)) + 9, z).y, z);
        if (i && j) {
          const o = i * 9 + j;
          idx.push(o - 10, o - 9, o, o - 10, o, o - 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }
  /** What there is to see of a hole from outside: broken black rock round it, and the canyon's lava running in over its edge. */
  private brim(m: (typeof MOUTHS)[number]) {
    // broken crust: plates of it that lean in over the edge, and smaller pieces between them
    const b = new Carver((_x, y, _z, nx, ny, nz) => [0.30 + 0.16 * ny + 0.08 * nx, 0.13 + 0.09 * ny + 0.05 * nx, 0.14 + 0.1 * ny + 0.05 * nx, 0.85 * clamp(0.7 - ny + 0.25 * (nx + nz), 0, 1.3) * smooth(CFG.lavaY + 4, CFG.lavaY - 2, y)], 0),
      rng = seeded(Math.round(m.x) & 255),
      n = 34;
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.7) / n) * TAU,
        big = i % 3 === 0,
        s = big ? 2.4 + rng() * 1.9 : 0.9 + rng() * 1.1,
        r = m.r * rim(a, m.x, m.z) + (big ? 0.9 : -0.2) + rng() * 1.3;
      if (noise(i * 0.31, m.x, 4) < 0.34) continue; // here the lava comes in
      _m.compose(V(m.x + Math.cos(a) * r, CFG.lavaY + (big ? 0.1 : -0.5) + rng() * 0.5, m.z + Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler((rng() - 0.5) * 0.5, -a, (big ? 0.3 : 0) + (rng() - 0.35) * 0.8, 'YXZ')), V(s * 1.05, s * (big ? 0.42 : 0.6), s * 1.25));
      const g = new THREE.DodecahedronGeometry(1, 1),
        p = g.attributes.position;
      for (let q = 0; q < p.count; q++) {
        const k = 1 + 0.95 * (noise(p.getX(q) * 1.5 + i * 7, p.getY(q) * 1.5, p.getZ(q) * 1.5) - 0.5);
        p.setXYZ(q, p.getX(q) * k, p.getY(q) * k, p.getZ(q) * k);
      }
      b.solid(g, _m, 0x55434f, { wild: 1 }, 0.22);
    }
    const pos: number[] = [],
      flow: number[] = [],
      idx: number[] = [],
      rows = [
        [0.5, 0.03, 0.8],
        [-0.1, -0.35, 0.66],
        [-0.7, -1.8, 0.56],
        [-1, -5, 0.46],
        [-1.1, -11, 0.37],
        [-1, -20, 0.28],
      ],
      N = 72;
    rows.forEach(([out, y, e], i) => {
      for (let j = 0; j <= N; j++) {
        const a = (j / N) * TAU,
          r = m.r * lerp(rim(a, m.x, m.z), 0.96, smooth(-1, -9, y)) + out;
        pos.push(m.x + Math.cos(a) * r, CFG.lavaY + y, m.z + Math.sin(a) * r);
        flow.push((j / N) * 62.8, i < 1 ? 3 : 4 - y, e);
        if (i && j) {
          const o = i * (N + 1) + j;
          idx.push(o - N - 2, o - N - 1, o, o - N - 2, o, o - 1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return [new THREE.Mesh(b.build(), this.rock), new THREE.Mesh(g, this.pour)];
  }

  /* ---------------------------------------------------------------- the questions the world hands over */
  /** Whether a point is down here: under the canyon's lava, in one of the holes in it, or in the shaft before the vent has it. */
  has(x: number, y: number, z: number) {
    if (!this.on || y > CHIMNEY.top) return false;
    if (y < CFG.lavaY - 1.5) return true;
    if (Math.hypot(x - CHIMNEY.x, z - CHIMNEY.z) < CHIMNEY.r + 3) {
      const { peak } = this.world;
      return peak.inside(x, y, z, 0) <= peak.door;
    }
    return y < CFG.lavaY + BRIM && this.over(x, z);
  }
  /** Over one of the holes. */
  over(x: number, z: number, more = 0) {
    return this.on && MOUTHS.some(m => (x - m.x) ** 2 + (z - m.z) ** 2 < (m.r + more) ** 2);
  }
  private list(x: number, y: number, z: number) {
    return this.mid.distanceToSquared(_o.set(x, y, z)) < 42 * 42 ? this.near : WAYS_OF;
  }
  private look(p: THREE.Vector3) {
    if (this.mid.distanceToSquared(p) < 100) return;
    this.mid.copy(p);
    this.near = WAYS_OF.filter(({ box: b }) => p.x > b[0] - 44 && p.x < b[1] + 44 && p.y > b[2] - 44 && p.y < b[3] + 44 && p.z > b[4] - 44 && p.z < b[5] + 44);
  }
  out(x: number, y: number, z: number) {
    return out(x, y, z, this.list(x, y, z));
  }
  solid(x: number, y: number, z: number) {
    if (this.out(x, y, z) > 0) return true;
    return this.walls.some(w => w.whole && Math.abs((x - w.p.x) * w.d.x + (y - w.p.y) * w.d.y + (z - w.p.z) * w.d.z) < THICK && (x - w.p.x) ** 2 + (y - w.p.y) ** 2 + (z - w.p.z) ** 2 < 300);
  }
  /** The floor under a point, and the roof over it, felt for step by step. */
  floor(x: number, y: number, z: number) {
    return this.feel(x, y, z, -1);
  }
  roof(x: number, y: number, z: number) {
    return this.feel(x, y, z, 1);
  }
  private feel(x: number, y: number, z: number, e: 1 | -1) {
    const ways = this.list(x, y, z);
    for (let i = 0; i < 14; i++) {
      const d = out(x, y, z, ways);
      if (d > -0.25) break;
      y -= e * Math.max(d, -24);
      if (y > CHIMNEY.top) break;
    }
    return y;
  }
  /** The light in the great room carries a ship up, and the shaft over it all the way. */
  draftAt(x: number, y: number, z: number) {
    if (y > -214) return Math.hypot(x - ROOM.x, z - ROOM.z) < 34 ? 1 : 0;
    const q = Math.hypot(x - ROOM.x, z - ROOM.z);
    return outOfRoom(x, y, z) < 0 ? 0.8 * smooth(17, 9, q) * smooth(ROOM.lava + 34, ROOM.lava + 52, y) : 0;
  }
  /** Keeps a ship inside after each step has moved it, as in the lava tunnel: a wall never stops it, but turns speed into it into speed
      along it, and eases the view round after that. Gives the height of what is under it. */
  hold(k: PlayerSkiff, dt: number) {
    const p = k.pos,
      v = k.vel;
    this.look(p);
    // the shaft is a way out and never a way in: the air in it is stronger than any ship
    const gale = Math.hypot(p.x - ROOM.x, p.z - ROOM.z) < 60 ? 18 * smooth(-216, -200, p.y) : 0;
    if (gale && v.y < gale) {
      p.y += (gale - v.y) * dt;
      v.y = gale;
    }
    const inHall = outOfRoom(p.x, p.y, p.z) < 6 || p.y > -226;
    k.ease = Math.min(1, (inHall ? 50 : 35) / (k.st.cruise + (k.st.trait === 'flywheel' ? 18 : 0)));
    let on = 0;
    const pace = v.length();
    for (let i = 0; i < 3; i++) {
      const d = out(p.x, p.y, p.z, this.near);
      if (d < -HULL - 4) break;
      this.slope(p, _n);
      const into = v.dot(_n);
      if (!i) {
        const near = smooth(-HULL - 4, -HULL, d);
        v.addScaledVector(_n, -near * 24 * dt);
        on = near * 0.5;
      }
      if (d <= -HULL) break;
      p.addScaledVector(_n, -Math.min(d + HULL, 6));
      on = 1;
      if (into > 0) {
        v.addScaledVector(_n, -into);
        const l = v.length();
        if (l > 4 && l < pace) v.multiplyScalar(Math.min(pace * (1 - 0.35 * dt), l * 1.6) / l);
      }
    }
    for (const w of this.walls) {
      if (!w.whole) continue;
      _q.subVectors(p, w.p);
      const s = _q.dot(w.d);
      if (Math.abs(s) > STAND || _q.lengthSq() > 330) continue;
      const e = Math.sign(s) || 1;
      p.addScaledVector(w.d, e * STAND - s);
      const into = v.dot(w.d) * e;
      if (into < 0) v.addScaledVector(w.d, -into * e * 1.25);
      if (into < -14) w.seal.hit = Math.max(w.seal.hit, 0.6);
    }
    // the view is eased round along the rock, never against where the ship is pushed
    const flat = Math.hypot(v.x, v.z);
    if (on && flat > 9 && k.fwd > 8) {
      const off = wrapAngle(Math.atan2(-v.x, -v.z) - k.yaw);
      if (Math.abs(off) < 1.5) k.veer += clamp(off * 2.2, -1.3, 1.3) * on * dt;
    }
    if (on === 1 && pace > 16) this.bumpT = 0.12;
    return this.floor(p.x, p.y, p.z);
  }
  /** Which way the rock is nearest. */
  private slope(p: THREE.Vector3, to: THREE.Vector3) {
    const e = 0.5,
      d = (x: number, y: number, z: number) => out(p.x + x, p.y + y, p.z + z, this.near);
    return to.set(d(e, 0, 0) - d(-e, 0, 0), d(0, e, 0) - d(0, -e, 0), d(0, 0, e) - d(0, 0, -e)).normalize();
  }
  /** The height of the lava under a point down here, or null where the floor is dry. */
  lava(p: THREE.Vector3) {
    if (outOfRoom(p.x, p.y, p.z) < 0) return ROOM.lava;
    const l = lavaAt(p.x, p.y, p.z, this.near);
    return l.d < 1 && p.y > l.y - 1 && p.y - l.y < 30 ? l.y : null;
  }

  /* ---------------------------------------------------------------- walls */
  hurt(g: CaveSeal, dmg: number, game: GameManager, x = g.pos.x, y = g.pos.y, z = g.pos.z) {
    const w = this.walls[g.i];
    if (!w.whole) return;
    g.hit = 1;
    g.hp -= dmg;
    game.audio.tick();
    w.hit(_o.set(x, y, z), game.skiff.pos, clamp(g.hp / TOUGH, 0, 1), dmg / TOUGH, game);
    if (g.hp > 0) return;
    g.alive = false;
    w.burst(game);
  }
  /** A shot has met rock here: if that was a wall, it feels it. */
  met(x: number, y: number, z: number, dmg: number, game: GameManager) {
    const w = this.walls.find(q => q.whole && (x - q.p.x) ** 2 + (y - q.p.y) ** 2 + (z - q.p.z) ** 2 < 260 && Math.abs((x - q.p.x) * q.d.x + (y - q.p.y) * q.d.y + (z - q.p.z) * q.d.z) < THICK + 2.5);
    if (w) this.hurt(w.seal, dmg, game, x, y, z);
    return !!w;
  }
  /** Every wall as it was, for another save or another day. */
  mend() {
    for (const w of this.walls) {
      w.mend();
      w.seal.hp = TOUGH;
      w.seal.hit = 0;
    }
  }

  /* ---------------------------------------------------------------- once a frame */
  /** All that is outside is left undrawn while rock hides it, and no sun gets in. */
  private hide(on: boolean) {
    if (on === this.hid) return;
    this.hid = on;
    const { outside, sun } = this.world;
    if (on) {
      this.bright = sun.intensity;
      this.away = outside.filter(o => o.visible);
      for (const o of this.away) o.visible = false;
      sun.shadow.autoUpdate = false;
    } else {
      for (const o of this.away) o.visible = true;
      sun.intensity = this.bright;
      sun.shadow.autoUpdate = true;
      sun.shadow.intensity = 1;
    }
  }
  /** A ship is in the tunnels, and not in the great room. */
  get dark() {
    return this.depth > 0.6 && this.hall < 0.4;
  }
  /** The great room has light of its own, warm and from above, for what is lit by the sun everywhere else. Called once the sun has been set for the frame. */
  shine() {
    const { sun } = this.world;
    if (!this.hid) return;
    sun.intensity = 2.6 * this.hall;
    sun.shadow.intensity = 0;
    sun.position.copy(sun.target.position).add(_o.set(12, 90, 30));
    sun.updateMatrixWorld();
  }
  /** `home`: a ship is at home, with nothing of a run left. */
  update(dt: number, game: GameManager, home: boolean) {
    const { skiff, camera } = game,
      { world } = this,
      p = skiff.pos;
    if (home !== this.on) {
      this.on = home;
      if (home && this.done) MOUTHS.forEach((m, i) => HOLES.value[i].set(m.x, m.z, m.r));
      if (!home) this.leave();
    }
    if (!home) return;
    if (!this.done) {
      this.works ??= new Works(this.build(game));
      const m = Math.min(...MOUTHS.map(q => Math.hypot(p.x - q.x, p.z - q.z))),
        close = p.y < CFG.seaY - 20;
      // built while nobody is near. Whoever comes down fast finds it done all the same
      this.done = close && m < 110 ? !!this.works.finish() : this.works.step(close ? 5 : 2);
      if (!this.done) return;
      MOUTHS.forEach((m, i) => HOLES.value[i].set(m.x, m.z, m.r));
    }
    this.look(p);
    const inside = this.has(p.x, p.y, p.z),
      eye = camera.position,
      low = inside && p.y < CFG.lavaY - 26 && p.y < -100 && !(p.y > -190 && Math.hypot(p.x - ROOM.x, p.z - ROOM.z) < 60);
    this.depth = inside ? smooth(CFG.lavaY + 2, CFG.lavaY - 22, p.y) : 0;
    this.hall = inside ? smooth(16, -4, outOfRoom(eye.x, eye.y, eye.z)) : 0;
    this.hide(low);
    world.chill = -this.hall;
    LAMP.value.copy(inside || p.y < CFG.lavaY + 40 ? p : _o.set(0, 1e5, 0));
    AIR.uHaze.value.setRGB(lerp(0.115, 0.215, this.hall), lerp(0.034, 0.155, this.hall), lerp(0.022, 0.15, this.hall));
    AIR.uThick.value = lerp(0.0115, 0.0034, this.hall);
    BLAST.value.w = Math.max(0, BLAST.value.w - dt * (0.5 + 2 * BLAST.value.w));
    if (!inside && skiff.ease < 1) skiff.ease = 1;
    // only what is near is drawn. The room is seen from its door on
    const door = spotOf('door'),
      broken = !this.walls[WALLS.length - 1].whole,
      room = inside && (outOfRoom(p.x, p.y, p.z) < 30 || (broken && Math.hypot(p.x - door.x, p.z - door.z) < 90) || (p.y > -226 && Math.hypot(p.x, p.z - ROOM.z) < 60)),
      hole = eye.y < CFG.lavaY + 110;
    for (const q of this.parts) {
      const d = eye.distanceTo(q.at) - q.r;
      q.o.visible = q.of === 'room' ? room : q.of === 'mouth' ? hole && d < 230 : (inside || (hole && q.at.y > -190)) && d < (inside ? 190 : 120);
    }
    for (const w of this.walls) this.stir(w, dt, inside, eye, game);
    this.fly(dt, game, room);
    for (const { o, id, at } of this.veins) {
      const d = p.distanceTo(at);
      o.visible = inside && d < 110 && !game.progress.knows(id);
      if (!o.visible) continue;
      o.rotation.y += dt * 0.5;
      o.position.y += Math.cos(o.rotation.y * 3) * 0.6 * dt;
      if (d < 10 && !skiff.dead) game.find(id, PAY.vein, at);
    }
    if (inside) this.breathe(dt, game);
  }
  private stir(w: Wall, dt: number, inside: boolean, eye: THREE.Vector3, game: GameManager) {
    const d = eye.distanceTo(w.p);
    w.seal.hit = Math.max(0, w.seal.hit - dt * 5);
    w.root.visible = inside && d < 180;
    w.update(dt, w.root.visible && d < 75, game);
    // it can be aimed at only by somebody who sees it
    w.seal.alive = w.whole && inside && d < 90 && this.clear(game.skiff.pos, w.p);
  }
  /** Nothing but air between two points, up to the wall that the second is in. */
  private clear(a: THREE.Vector3, b: THREE.Vector3) {
    const n = Math.ceil(a.distanceTo(b) / 6);
    for (let i = 1; i < n; i++) {
      _o.lerpVectors(a, b, i / n);
      if (b.distanceToSquared(_o) > 16 && this.solid(_o.x, _o.y, _o.z)) return false;
    }
    return true;
  }
  /** The hawk goes round in the light, up and down, until a ship comes to it. */
  private fly(dt: number, game: GameManager, seen: boolean) {
    const { bird, motion } = this;
    if (!bird || !this.joining) return;
    const at = bird.group,
      { skiff: s, fx } = game;
    FLARE.value = Math.max(0, FLARE.value - dt * 0.45);
    if (this.joining.update(dt)) FLARE.value = 1;
    at.visible = this.joining.on || (seen && !game.progress.knows('hawk'));
    if (!at.visible || this.joining.on) return;
    motion.t += dt;
    motion.dt = dt;
    const R = 34 + 9 * Math.sin(this.birdA * 0.7);
    this.birdA += (BIRD.pace / R) * dt;
    const a = this.birdA;
    _p.set(ROOM.x + Math.cos(a) * R, -272 + 17 * Math.sin(a * 0.43 + 1), ROOM.z + Math.sin(a) * R);
    const go = _q.subVectors(_p, at.position);
    if (go.lengthSq() > 1e-6) at.quaternion.slerp(_t.setFromRotationMatrix(_m.lookAt(_o.set(0, 0, 0), go, _up)).multiply(_r.setFromAxisAngle(_n.set(0, 0, 1), -0.5)), 1 - Math.exp(-3 * dt));
    at.position.copy(_p);
    if (Math.random() < dt * 22) fx.spark(_p.x + rand(-7, 7), _p.y + rand(-2, 2), _p.z + rand(-7, 7), rand(-2, 2), rand(-3, 1), rand(-2, 2), rand(1, 2.4), rand(0.1, 0.24), 2.2, 1.5, 0.6, 0, 0.6);
    if (!s.dead && _p.distanceTo(s.pos) < BIRD.near) {
      game.locker.earn('interceptor', 'found'); // at once, whatever becomes of the ship while it comes
      game.find('hawk', 0);
      this.joining.begin(bird, STOOP);
    }
    bird.flex(motion);
  }
  private breathe(dt: number, { skiff: k, fx }: GameManager) {
    const p = k.pos;
    this.bumpT = Math.max(0, this.bumpT - dt);
    if (this.bumpT > 0 && Math.random() < dt * 60) {
      this.slope(p, _n);
      for (let i = 0; i < 3; i++) fx.spark(p.x + _n.x * 1.7, p.y + _n.y * 1.7, p.z + _n.z * 1.7, k.vel.x * 0.5 + rand(-7, 7), rand(-5, 8), k.vel.z * 0.5 + rand(-7, 7), rand(0.15, 0.4), rand(0.06, 0.13), 3.6, 2, 0.7);
    }
    // cinders hang in the air of the tunnels
    this.dustT += dt * 30 * (1 - this.hall);
    while (this.dustT > 1) {
      this.dustT--;
      _p.set(p.x + rand(-26, 26), p.y + rand(-8, 9), p.z + rand(-26, 26));
      if (this.out(_p.x, _p.y, _p.z) < -1) fx.spark(_p.x, _p.y, _p.z, rand(-1.5, 1.5), rand(0.5, 3.5), rand(-1.5, 1.5), rand(1, 2.2), rand(0.05, 0.13), 3, rand(0.7, 1.5), 0.16, -1, 0.4);
    }
  }
  /** Home is left behind. */
  private leave() {
    this.hide(false);
    for (const h of HOLES.value) h.z = 0;
    this.world.chill = 0;
    this.depth = this.hall = 0;
    LAMP.value.set(0, 1e5, 0);
    for (const q of this.parts) q.o.visible = false;
    for (const w of this.walls) w.root.visible = w.seal.alive = false;
    for (const v of this.veins) v.o.visible = false;
    this.joining?.stop();
    if (this.bird) {
      this.bird.group.visible = false;
      this.bird.group.scale.setScalar(BIRD.size);
    }
  }
}
