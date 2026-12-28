/* SKYHENGE GUARDIANS / crags.ts
   The canyon as something forty metres long has to know it: how far any point is from rock, where the lava is deep enough to
   come up through, and the roosts it lands on and climbs. */
import * as THREE from 'three';
import { CFG, TAU } from './config';
import { Course } from './course';
import { REACHES, VENTS } from './layout';
import { PEAK } from './peak';
import type { Collider } from './types';
import type { WorldBuilder } from './world';

/** Deep, open lava, and which reach of it this is. */
export interface Pool {
  readonly p: THREE.Vector3;
  readonly reach: number;
}
/** A roost. */
export interface Top {
  readonly c: Collider;
  /** Wide enough to walk across, and too low to climb. */
  readonly broad: boolean;
  /** The sides it can be climbed from: open air in front of them, and rock all the way down. Each is the way out of the rock. */
  readonly sides: THREE.Vector3[];
}
/** How long the piece of pillar is that it needs under it to climb, and how far off a wall or the ground its chest is carried. */
const CLIMB = 34,
  /** Clear lava it needs all round it where it comes up or goes in. */
  BERTH = 26;
export const WALL = 11.5,
  STAND = 15.4;

const _t = new THREE.Triangle(),
  _p = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _g = new THREE.Vector3();

export class Crags {
  readonly rocks: Collider[];
  /** The volcano, roughly, for flights under the clouds. Up in its crater there is ground to go by. */
  private readonly mountain: Collider;
  readonly pools: Pool[] = [];
  readonly tops: Top[] = [];
  private readonly rails = new Map<THREE.Vector3, Course>();
  private readonly round = new Map<Collider, Float32Array>();

  constructor(private readonly world: WorldBuilder) {
    // the volcano is a pillar to it, and a great one: it never comes near enough to set a claw on its side
    this.mountain = { x: PEAK.x, z: PEAK.z, r: 116, low: CFG.lavaY - 20, top: CFG.seaY + 40, nm: 0, mono: false };
    this.rocks = [...world.colliders.filter(c => c.low < CFG.seaY - 20), this.mountain];
    for (const c of world.roosts) {
      const sides: THREE.Vector3[] = [],
        broad = c.top < CFG.lavaY + CLIMB;
      for (let a = 0; !broad && a < TAU - 0.1; a += TAU / 12) {
        const f = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        let ok = true;
        for (let q = c.r + 12; ok && q < c.r + 74; q += 10) ok = this.room(c.x + f.x * q, c.top - 8, c.z + f.z * q, c) > 15;
        if (ok) sides.push(f);
      }
      this.tops.push({ c, broad, sides });
    }
    for (let x = -330; x <= 330; x += 12)
      for (let z = CFG.middle - 330; z <= CFG.middle + 330; z += 12) {
        if (!this.open(x, z)) continue;
        let reach = 0;
        REACHES.forEach(([lx, lz], i) => {
          if (Math.hypot(lx - x, lz - z) < Math.hypot(REACHES[reach][0] - x, REACHES[reach][1] - z)) reach = i;
        });
        this.pools.push({ p: new THREE.Vector3(x, CFG.lavaY, z), reach });
      }
  }
  /** Lava it can come up through and open its wings over. All of it has to fit, so nothing may stand in the lava or hang low over
      it for half its length: no shore, no pillar, no vent, no ring and no shelf. */
  private open(x: number, z: number) {
    const w = this.world;
    if (Math.hypot(x, z - CFG.middle) > CFG.bounds - 40 || w.lavaDepth(x, z) < 6) return false;
    for (let a = 0; a < TAU - 0.1; a += TAU / 8) {
      const X = x + Math.cos(a) * BERTH,
        Z = z + Math.sin(a) * BERTH;
      if (w.lavaDepth(X, Z) < 3 || w.roof(X, Z, -115) < -62) return false;
    }
    return (
      !this.rocks.some(c => Math.hypot(c.x - x, c.z - z) < c.r + BERTH) &&
      !VENTS.some(([vx, vz, r]) => Math.hypot(vx - x, vz - z) < r + 10 + BERTH) &&
      !w.rings.some(r => r.y < CFG.seaY && Math.hypot(r.x - x, r.z - z) < r.R + BERTH)
    );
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
  /** The middle of each face of a rock and how far its corners are from there, worked out the first time it is asked for. */
  private balls(c: Collider) {
    let out = this.round.get(c);
    if (out) return out;
    const f = c.faces!;
    out = new Float32Array((f.length / 9) * 4);
    for (let i = 0, o = 0; i < f.length; i += 9, o += 4) {
      const x = (f[i] + f[i + 3] + f[i + 6]) / 3,
        y = (f[i + 1] + f[i + 4] + f[i + 7]) / 3,
        z = (f[i + 2] + f[i + 5] + f[i + 8]) / 3;
      out[o] = x;
      out[o + 1] = y;
      out[o + 2] = z;
      for (let k = 0; k < 9; k += 3) out[o + 3] = Math.max(out[o + 3], Math.hypot(f[i + k] - x, f[i + k + 1] - y, f[i + k + 2] - z));
    }
    this.round.set(c, out);
    return out;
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
      if (c === this.mountain && y > CFG.seaY) continue;
      if (q > (c.r + within) ** 2 || y > c.top + within || y < c.low - 2) continue;
      if (c.faces) {
        const f = c.faces,
          balls = this.balls(c);
        let best = near * near,
          sure = 0;
        for (let i = 0, o = 0; i < f.length; i += 9, o += 4) {
          // most faces are further off than one already found, and a look at the ball round each says so
          const bx = balls[o] - x,
            by = balls[o + 1] - y,
            bz = balls[o + 2] - z,
            reach = Math.sqrt(best) + balls[o + 3] + 0.01;
          if (bx * bx + by * by + bz * bz > reach * reach) continue;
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
  /** The way up one side of a roost. Each is worked out once. */
  rail(top: Top, side: THREE.Vector3) {
    let c = this.rails.get(side);
    if (!c) this.rails.set(side, (c = new Course().lay(this.ladder(top, side))));
    return c;
  }
  /** Control points up a wall, over the edge and across the top: the line its chest is carried along when it climbs. The first
      are lower than where it takes hold, for its hips. */
  private ladder({ c }: Top, f: THREE.Vector3) {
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
