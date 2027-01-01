/* SKYHENGE GUARDIANS / stalker.ts
   The octopus hunts. Nobody sees it before the ring: what comes is its arms (tentacles.ts), through the ice and out of the walls, never twice in a row in the same way, and between
   them only a knock that walks along beside the ship under the ice. Each is over in a few seconds, and then there is nothing for a while, which is worse.
   Where along the way each comes is set (`BEATS`), give or take; which side it is on is different every time. */
import * as THREE from 'three';
import { clamp, lerp, rand, smooth } from './config';
import { along, middle, spot } from './icefield';
import { SEA } from './icelook';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { Tentacle, Tentacles } from './tentacles';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Kind = 'knock' | 'rear' | 'lash' | 'sweep' | 'arch' | 'row' | 'wall' | 'grope' | 'bed';
/** How far along, what, and on which side if it can't be either. */
const BEATS: readonly (readonly [s: number, kind: Kind, side?: number])[] = [
  [330, 'knock'],
  [690, 'rear'],
  [900, 'lash'],
  [1290, 'row'],
  [1615, 'sweep'],
  [1840, 'knock'],
  [1985, 'arch'],
  [2960, 'wall'],
  [3180, 'row'],
  [3430, 'lash'],
  [3680, 'wall'],
  [4250, 'sweep', -1],
  [4450, 'wall', 1],
  [4640, 'row'],
  [4850, 'arch'],
];
const KNOCKS = 1.9;

export class Stalker {
  /** What is happening, or null, for how long, and on which side. */
  now: Kind | null = null;
  t = 0;
  side = 1;
  private next = 0;
  private at = 0;
  private knocks = 0;
  private readonly p = V();
  private readonly q = V();
  private readonly n = V();
  private readonly f = V();
  private readonly stars: ReturnType<Icefield['star']>[] = [];
  /** How near it is just now, 0 to 1, for the music and the wind. */
  dread = 0;

  /** And down in the water: seconds since the ship went in, and which visits it has had. */
  private wet = 0;
  private readonly visits = new Set<number>();
  /** Where the ship is when the next one is sent. */
  private readonly from = { s: 0, x: 0, y: 0 };

  constructor(
    private readonly field: Icefield,
    private readonly arms: Tentacles,
    private readonly cracks: readonly { readonly at: THREE.Vector3 }[],
    private readonly audio: AudioEngine,
  ) {
    for (let i = 0; i < 4; i++) this.stars.push(field.star(200 + i * 7));
  }
  reset(s: number) {
    this.now = null;
    this.arms.clear();
    this.next = BEATS.findIndex(b => b[0] > s + 60);
    if (this.next < 0) this.next = BEATS.length;
    this.at = (BEATS[this.next]?.[0] ?? 1e9) + rand(-30, 40);
    for (const k of this.stars) k.mesh.visible = false;
    this.wet = 0;
    this.visits.clear();
  }
  /** Down under the ice, where it is at home. Twice in all its arms come out of the dark there, to the edge of what the lamp shows. */
  below(dt: number, ship: PlayerSkiff, going: boolean) {
    if (!this.wet) this.now = null;
    this.arms.part(true);
    this.wet += dt;
    const s = along(ship.pos.z),
      visit = s > 2500 && s < 2890 ? 0 : s > 3850 && s < 4215 ? 1 : -1;
    if (!this.now && going && visit >= 0 && !this.visits.has(visit) && this.wet > 2.2) {
      this.visits.add(visit);
      this.begin(visit ? 'bed' : 'grope', ship);
    }
    this.fade(dt);
    this.act(dt, ship);
  }
  update(dt: number, ship: PlayerSkiff, going: boolean) {
    const s = along(ship.pos.z);
    if (this.wet) this.now = null;
    this.arms.part(false);
    this.wet = 0;
    this.fade(dt);
    this.act(dt, ship);
    if (this.now || !going || s < this.at || this.next >= BEATS.length) return;
    const [from, kind, side] = BEATS[this.next];
    this.begin(kind, ship, side);
    // with no room for it here there may be some further on
    if (!this.now && s < from + 170) return void (this.at = s + 24);
    this.next++;
    this.at = Math.max((BEATS[this.next]?.[0] ?? 1e9) + rand(-45, 45), s + 120);
  }
  /** A place on the sea with room for one: as near to (s, a) as there is, toward the middle first. */
  private room(s: number, a: number) {
    for (const ds of [0, 16, -16, 34, -30, 54])
      for (const k of [1, 0.84, 1.15, 0.68, 0.5]) {
        const p = spot(s + ds, a * k, 9, this.p);
        if (this.field.ice.gap(p, 22) < 20 || this.cracks.some(c => Math.hypot(c.at.x - p.x, c.at.z - p.z) < 64)) continue;
        if (this.field.rises.some(r => (r.t >= 0 || r.of[1] !== null) && Math.abs(along(p.z) - r.of[0]) < 46)) continue;
        // nor anything overhead, where it has to go
        if ([50, 95].some(y => this.field.ice.gap(this.q.copy(p).setY(SEA + y), 16) < 14)) continue;
        if (!this.open(p)) continue;
        p.y = SEA;
        return p;
      }
    return null;
  }
  /** Whether whoever flies on from here sees what stands at `p`. */
  private open(p: THREE.Vector3) {
    for (let k = 0.24; k < 0.9; k += 0.11) {
      spot(lerp(this.from.s, along(p.z), k), 0, lerp(this.from.y, 50, k), this.q);
      this.q.x = lerp(this.from.x, p.x, k);
      if (this.field.ice.gap(this.q, 3) < 1.5) return false;
    }
    return true;
  }
  /** Where ice stands up beside the way, its face, and which way that looks. */
  private wall(s: number, side: number) {
    const { p, q, n, field } = this;
    for (const ds of [0, 20, -20, 40, 60, 84])
      for (const y of [46, 34, 58])
        for (let a = 34; a < 200; a += 4) {
          spot(s + ds, side * a, y, p);
          if (field.ice.gap(p, 4) > 1) continue;
          let to: THREE.Vector3 | null = null;
          field.ice.about(p, 4, b => {
            if (!to && b.vel.lengthSq() < 1 && b.far(p) <= 1) to = b.out(p, n);
          });
          // it has to look over the way, more or less
          if (to && -n.x * side > 0.45 && Math.abs(n.y) < 0.75) {
            const d = field.ice.gap(q.copy(p), 3);
            p.addScaledVector(n, -d);
            return p;
          }
          break;
        }
    return null;
  }
  begin(kind: Kind, ship: PlayerSkiff, side = Math.random() < 0.5 ? -1 : 1): void {
    const { arms, q } = this,
      s = along(ship.pos.z),
      v = clamp(-ship.vel.z, 34, 120),
      up = UP,
      over = (x: number) => this.f.set(x, 0, 0);
    Object.assign(this.from, { s, x: ship.pos.x, y: ship.pos.y - SEA });
    this.t = 0;
    this.side = side;
    this.knocks = 0;
    this.now = kind;
    const sent: (Tentacle | null)[] = [];
    if (kind === 'rear') {
      const at = this.room(s + v * 2.3 + 46, side * 62);
      if (at) sent.push(arms.send('rear', at, up, over(-side), side));
    } else if (kind === 'lash') {
      // it comes down where the ship would be by then
      const at = this.room(s + v * 2.25 + 22, clamp(ship.pos.x + ship.vel.x * 1.4 - middle(s), -40, 40) + side * 104);
      if (at) sent.push(arms.send('lash', at, up, over(-side), side));
    } else if (kind === 'sweep') {
      const at = this.room(s + v * 2.1 + 34, side * 92);
      if (at) sent.push(arms.send('sweep', at, up, over(-side), side));
    } else if (kind === 'arch') {
      for (const k of [side, -side]) {
        const at = this.room(s + v * 2.5 + 60 + (k === side ? 0 : 14), k * 74);
        if (at) sent.push(arms.send('arch', at, up, over(-k), k, k === side ? 0 : 0.28));
      }
    } else if (kind === 'row') {
      // one after the other out of the way itself, left and right of it
      for (let i = 0, k = side; i < 4; i++, k = -k) {
        const at = this.room(s + v * (1.55 + 0.42 * i) + 34 + i * 14, k * rand(20, 42));
        if (at) sent.push(arms.send('spike', at, up, over(-k), k, i * 0.34));
      }
    } else if (kind === 'wall') {
      const k = this.wall(s + v * 1.9 + 46, side) ? side : this.wall(s + v * 1.9 + 46, -side) ? -side : 0;
      if (k) sent.push(arms.send('reach', this.p, this.n, this.f.subVectors(ship.pos, this.p), k));
      else return this.begin('rear', ship, side);
    } else if (kind === 'grope' || kind === 'bed') {
      // out of what the lamp does not reach, and never so far that it gets to the ship
      const side2 = kind === 'grope';
      for (let i = 0; i < 3; i++) {
        spot(s + clamp(v, 24, 50) * (1.4 + 0.6 * i) + 30, side * (side2 ? 100 + 12 * (i % 2) : 60 + 20 * i), side2 ? -22 - 14 * ((i * 2) % 3) : 0, q);
        if (!side2) q.y = this.field.floor(q.x, q.z) - 6;
        this.n.set(side2 ? -side : -side * 0.35, side2 ? 0.1 : 1, side2 ? 0.25 - 0.3 * i : 0.2);
        sent.push(arms.send('grope', q, this.n, this.f.subVectors(ship.pos, q), side, i * 0.38));
      }
      this.audio.krakenNear(this.audio.panOf(q.x, q.z));
    }
    for (const t of sent) if (t && kind !== 'grope' && kind !== 'bed') this.field.onTell(t.at, 0.95);
    if (kind !== 'knock' && !sent.some(Boolean)) this.now = null;
  }
  private fade(dt: number) {
    for (const k of this.stars) {
      if (!k.mesh.visible) continue;
      const f = (k.mesh.material.uniforms.uFade.value -= dt * 0.16);
      if (f <= 0) k.mesh.visible = false;
    }
    this.dread = Math.max(0, this.dread - dt * 0.35);
  }
  private act(dt: number, ship: PlayerSkiff) {
    // down in the dark they feel about in what the lamp shows, ahead of the ship
    this.arms.update(dt, this.wet ? this.q.copy(ship.vel).clampLength(0, 46).multiplyScalar(0.7).add(ship.pos) : ship.pos);
    if (!this.now) return;
    const { t } = this,
      s = along(ship.pos.z);
    this.t += dt;
    this.dread = Math.max(this.dread, smooth(0, 0.5, t));
    if (this.now !== 'knock') {
      if (!this.arms.busy) this.now = null;
      return;
    }
    // four steps alongside, each nearer
    if (t > this.knocks * 0.44) {
      const i = this.knocks++;
      if (i < 4) {
        spot(s + Math.max(34, -ship.vel.z) * 0.9 + 46, 0, 0, this.p);
        this.p.x = clamp(ship.pos.x + this.side * (62 - i * 9), middle(s) - 200, middle(s) + 200);
        this.stars[i].at(this.p.x, this.p.z, 15 + i * 4).set(1, 1);
        this.audio.iceKnock(this.p.x, this.p.z, 0.6 + i * 0.13);
      }
    }
    for (const q of this.stars) if (q.mesh.visible) q.mesh.material.uniforms.uHot.value = Math.max(0, (q.mesh.material.uniforms.uHot.value as number) - dt * 3);
    if (t > KNOCKS) this.now = null;
  }
}
const UP = V(0, 1, 0);
