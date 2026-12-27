/* SKYHENGE WARRIORS / crags.ts
   The canyon as something forty metres long has to know it: how far any point is from rock, where the lava is deep enough to
   come up through, which pillars it can stand on or climb, and where there is level ground to walk on. */
import * as THREE from 'three';
import { CFG, TAU } from './config';
import { LAKES } from './layout';
import type { Collider } from './types';
import type { WorldBuilder } from './world';

/** Deep, open lava, and the lake it belongs to. */
export interface Pool {
  readonly p: THREE.Vector3;
  readonly lake: number;
}
/** A pillar broad enough to stand on. */
export interface Top {
  readonly c: Collider;
  /** The sides it can be climbed from: open air in front of them, and rock all the way down. Each is the way out of the rock. */
  readonly sides: THREE.Vector3[];
}
/** How long the piece of pillar is that it needs under it to climb, and how far off a wall or the ground its chest is carried. */
const CLIMB = 34;
export const WALL = 11.5,
  STAND = 15.4;

const _t = new THREE.Triangle(),
  _p = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _g = new THREE.Vector3();

export class Crags {
  readonly rocks: Collider[];
  readonly pools: Pool[] = [];
  readonly tops: Top[] = [];
  /** Middles of stretches of level, dry, open ground. */
  readonly fields: THREE.Vector3[] = [];

  constructor(private readonly world: WorldBuilder) {
    this.rocks = world.colliders.filter(c => c.low < CFG.seaY - 20);
    // it has to fit on top with its head still under the clouds
    for (const c of this.rocks) {
      if (c.r < 10 || !c.faces || c.top < CFG.lavaY + 34 || c.top > CFG.seaY - 40 || world.roof(c.x, c.z, c.top + 2) < c.top + 44) continue;
      const sides: THREE.Vector3[] = [];
      for (let a = 0; a < TAU - 0.1; a += TAU / 12) {
        const f = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        let ok = world.floor(c.x + f.x * (c.r + 4), c.z + f.z * (c.r + 4)) < c.top - CLIMB - 6;
        for (let q = c.r + 12; ok && q < c.r + 74; q += 10) ok = this.room(c.x + f.x * q, c.top - 8, c.z + f.z * q, c) > 15;
        if (ok) sides.push(f);
      }
      this.tops.push({ c, sides });
    }
    const edge = CFG.bounds - 34,
      sunk = (x: number, z: number) => world.lavaDepth(x, z) > 3;
    for (let x = -330; x <= 330; x += 12)
      for (let z = CFG.middle - 330; z <= CFG.middle + 330; z += 12) {
        if (Math.hypot(x, z - CFG.middle) > edge) continue;
        if (this.even(x, z)) this.fields.push(new THREE.Vector3(x, world.floor(x, z), z));
        // lava it can come up through: deep, well clear of the shore and of anything standing in it, with nothing low overhead
        if (world.lavaDepth(x, z) < 6 || !sunk(x + 9, z) || !sunk(x - 9, z) || !sunk(x, z + 9) || !sunk(x, z - 9) || world.roof(x, z, -115) < -62) continue;
        if (this.rocks.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 14)) continue;
        if (world.rings.some(r => r.y < CFG.seaY && Math.hypot(r.x - x, r.z - z) < r.R + 12)) continue;
        let lake = 0;
        LAKES.forEach(([lx, lz], i) => {
          if (Math.hypot(lx - x, lz - z) < Math.hypot(LAKES[lake][0] - x, LAKES[lake][1] - z)) lake = i;
        });
        this.pools.push({ p: new THREE.Vector3(x, CFG.lavaY, z), lake });
      }
  }
  /** Level, dry and open for as far as its body reaches, whichever way it turns. */
  even(x: number, z: number) {
    const w = this.world,
      h = w.floor(x, z);
    if (h < CFG.lavaY + 1.5 || h > -88 || Math.hypot(x, z - CFG.middle) > CFG.bounds - 44 || this.room(x, h + 24, z) < 21) return false;
    for (let a = 0; a < TAU - 0.1; a += TAU / 8) {
      const X = x + Math.cos(a) * 17,
        Z = z + Math.sin(a) * 17,
        d = w.floor(X, Z);
      if (d < CFG.lavaY + 0.6 || Math.abs(d - h) > 5.5 || w.ground(X, Z, h + 9) > h + 6) return false;
    }
    return true;
  }
  /** Roughly how much open air there is round a point: to the ground or the lava, what is overhead, and the pillars. Cheap, for
      looking along a great many ways it might fly. */
  room(x: number, y: number, z: number, but?: Collider) {
    const w = this.world;
    let d = Math.min(y - Math.max(CFG.lavaY, w.ground(x, z, y + 6)), w.roof(x, z, y - 6) - y, CFG.bounds - Math.hypot(x, z - CFG.middle));
    for (const c of this.rocks) {
      const dx = x - c.x,
        dz = z - c.z,
        q = c.r + d;
      if (c === but || dx * dx + dz * dz > q * q) continue;
      const side = Math.hypot(dx, dz) - c.r,
        above = y - c.top;
      if (y < c.low) continue;
      d = Math.min(d, side > 0 && above > 0 ? Math.hypot(side, above) : Math.max(side, above));
    }
    return d;
  }
  /** Exactly how far a point is from the nearest rock, below zero inside it, with the way out in `n`: the ground where it is dry,
      the three shelves, and the pillars as they are drawn, so that a claw set down there is seen to touch. `only`: one pillar.
      Rock further off than `within` may be left out. */
  near(p: THREE.Vector3, n: THREE.Vector3, only?: Collider, within = 24) {
    const w = this.world,
      { x, y, z } = p,
      h = only ? -999 : w.ground(x, z, y),
      over = only ? 999 : w.roof(x, z, y) - y;
    let near = 99;
    n.set(0, 1, 0);
    if (h > CFG.lavaY + 0.4) {
      n.set(w.ground(x - 3, z, y) - w.ground(x + 3, z, y), 6, w.ground(x, z - 3, y) - w.ground(x, z + 3, y)).normalize();
      if (n.y < 0.45) n.setY(0.45).normalize();
      near = (y - h) * n.y;
    }
    if (over < near) {
      near = over;
      n.set(0, -1, 0);
    }
    for (const c of only ? [only] : this.rocks) {
      const dx = x - c.x,
        dz = z - c.z,
        q = dx * dx + dz * dz;
      if (q > (c.r + within) ** 2 || y > c.top + within || y < c.low - 2) continue;
      if (c.faces) {
        const f = c.faces;
        let best = near * near,
          sure = 0;
        for (let i = 0; i < f.length; i += 9) {
          _t.a.fromArray(f, i);
          _t.b.fromArray(f, i + 3);
          _t.c.fromArray(f, i + 6);
          _t.closestPointToPoint(p, _e);
          const d2 = _e.distanceToSquared(p);
          if (d2 > best + 1e-3) continue;
          // nearest to an edge or a corner, several faces are as near: the one most square on to the point knows which side it is
          const d = Math.sqrt(d2),
            lean = _t.getNormal(_f).dot(_g.subVectors(p, _e)) / (d || 1),
            inside = lean < 0;
          if (d2 > best - 1e-3 && Math.abs(lean) <= sure) continue;
          best = Math.min(best, d2);
          sure = Math.abs(lean);
          near = inside ? -d : d;
          if (d > 0.05) n.copy(_g).multiplyScalar((inside ? -1 : 1) / d);
          else n.copy(_f);
        }
        continue;
      }
      const flat = Math.sqrt(q) || 0.01,
        side = flat - c.r,
        above = y - c.top,
        d = side > 0 && above > 0 ? Math.hypot(side, above) : Math.max(side, above);
      if (d >= near) continue;
      near = d;
      if (side > 0 && above > 0) n.set((dx / flat) * side, above, (dz / flat) * side).multiplyScalar(1 / (d || 1));
      else if (side > above) n.set(dx / flat, 0, dz / flat);
      else n.set(0, 1, 0);
    }
    return near;
  }
  /** Control points up a wall, over the edge and across the top: the line its chest is carried along when it climbs. The first
      are lower than where it takes hold, for its hips. */
  ladder({ c }: Top, f: THREE.Vector3) {
    const out: THREE.Vector3[] = [],
      at = (r: number, y: number) => out.push(new THREE.Vector3(c.x + f.x * r, y, c.z + f.z * r)),
      n = _f;
    // how far out the rock is at each height, met from outside
    let last = c.r;
    for (let y = c.top - CLIMB - 22; y < c.top - 9; y += 7) {
      let r = c.r + 13;
      for (let k = 0; k < 14; k++) {
        const d = this.near(_p.set(c.x + f.x * r, Math.max(y, c.low + 2), c.z + f.z * r), n, c);
        if (d < 0.4) break;
        r -= Math.max(0.5, d * 0.7);
      }
      last = Math.max(r, last * 0.72);
      at(last + WALL, y);
    }
    // over the edge as close as its elbows let it, so that its claws are on the top while its hips are still on the wall
    at(last + WALL - 0.5, c.top - 3);
    at(last + 8.6, c.top + 6);
    at(last + 2, c.top + STAND - 2.5);
    for (let r = last - 6; r > -44; r -= 9) at(r, c.top + STAND);
    return out;
  }
}
