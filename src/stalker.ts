/* SKYHENGE GUARDIANS / stalker.ts
   The octopus hunts. All the way over the frozen sea it is there and is hardly ever seen: a shadow that cuts across under the ice and is gone, two eyes that open below and shut
   again, something tall in the blizzard to one side that sinks when one turns to it, cracks that run along beside the ship with a knock at every step. Now and then an arm stands up
   out of the snow and comes down across the way. Each is over in two or three seconds, and then there is nothing for a while, which is worse.
   Where along the way each comes is set (`BEATS`), give or take; which side it is on is different every time. */
import * as THREE from 'three';
import { clamp, lerp, rand, smooth } from './config';
import { along, middle, spot } from './icefield';
import { SEA } from './icelook';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { IceWave } from './icewave';
import type { Kraken } from './kraken';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Kind = 'knock' | 'eyes' | 'pass' | 'loom' | 'arms' | 'strike' | 'wall' | 'watch' | 'reach';
/** How far along, what, and on which side if it can't be either. */
const BEATS: readonly (readonly [s: number, kind: Kind, side?: number])[] = [
  [330, 'knock'],
  [640, 'eyes'],
  [960, 'loom'],
  [1290, 'pass'],
  [1720, 'knock'],
  [2010, 'arms'],
  [2330, 'strike'],
  [2680, 'pass'],
  [3030, 'loom'],
  [3330, 'eyes'],
  [3520, 'strike'],
  [3900, 'knock'],
  [4300, 'arms', -1],
  [4520, 'wall'],
  [4700, 'strike', -1],
  [4850, 'wall'],
  [5040, 'pass'],
];
/** Seconds each of them lasts. */
const LASTS: Record<Kind, number> = { knock: 1.9, eyes: 2.3, pass: 2.1, loom: 3.4, arms: 3.2, strike: 3.3, wall: 2.6, watch: 5.2, reach: 4.6 };
/** When in a strike the arm begins to come down, and when it lies there. */
const SWINGS = 1.35,
  LANDS = 1.8;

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
  private readonly stars: ReturnType<Icefield['star']>[] = [];
  /** An arm has come down here. */
  onSlam: (p: THREE.Vector3) => void = () => {};
  /** How near it is just now, 0 to 1, for the music and the wind. */
  dread = 0;

  /** And down in the water: seconds since the ship went in, and which visits it has had. */
  private wet = 0;
  private readonly visits = new Set<number>();

  constructor(
    field: Icefield,
    private readonly kraken: Kraken,
    private readonly wave: IceWave,
    private readonly audio: AudioEngine,
  ) {
    for (let i = 0; i < 4; i++) this.stars.push(field.star(200 + i * 7));
  }
  reset(s: number) {
    this.stop();
    this.next = BEATS.findIndex(b => b[0] > s + 60);
    if (this.next < 0) this.next = BEATS.length;
    this.at = (BEATS[this.next]?.[0] ?? 1e9) + rand(-30, 40);
    for (const k of this.stars) k.mesh.visible = false;
    this.wet = 0;
    this.visits.clear();
  }
  /** Down under the ice, where it is at home. Twice in all it is in a corner there, at the edge of what the lamp shows. */
  below(dt: number, ship: PlayerSkiff, going: boolean) {
    if (!this.wet) this.stop();
    this.wet += dt;
    const s = along(ship.pos.z),
      visit = s > 2500 && s < 2890 ? 0 : s > 3850 && s < 4215 ? 1 : -1;
    if (!this.now && going && visit >= 0 && !this.visits.has(visit) && this.wet > 2.6) {
      this.visits.add(visit);
      this.begin(visit ? 'reach' : 'watch', ship, visit ? -1 : 1);
    }
    this.fade(dt);
    if (this.now) this.act(dt, ship);
  }
  stop() {
    this.now = null;
    this.kraken.hide();
    this.wave.lurk.w = 0;
  }
  begin(kind: Kind, ship: PlayerSkiff, side = Math.random() < 0.5 ? -1 : 1) {
    const { kraken, p } = this,
      s = along(ship.pos.z),
      v = Math.max(34, -ship.vel.z),
      walled = s > 2960 && s < 4200;
    this.now = kind;
    this.t = 0;
    this.side = side;
    this.knocks = 0;
    kraken.lids = 1;
    kraken.fury = 0.5;
    kraken.spread = 0;
    if (kind === 'eyes') {
      // off to one side, where one is just going by
      spot(s + v * 1.9, side * (walled ? 30 : 46), 0, p);
      kraken.float(p, side * 0.9);
      kraken.spread = 1;
      kraken.pace = 4;
      kraken.lids = 0;
      kraken.fury = 0;
    } else if (kind === 'pass') {
      // from one side to the other, ahead of the ship and faster than it
      spot(s + v * 1.2 + 40, side * 190, 0, p);
      kraken.float(p, side * 1.05);
      spot(s + v * 4 + 190, -side * 260, 0, kraken.goal);
      kraken.pace = 210;
      kraken.vel.setLength(190);
    } else if (kind === 'loom') {
      spot(s + v * 1.4 + 190, side * (walled ? 205 : 185), -24, p);
      kraken.hold('whole', p, Math.atan2(ship.pos.x - p.x, ship.pos.z - p.z), 1);
    } else if (kind === 'arms') {
      spot(s + v * 1.3 + 130, side * (walled ? 185 : 165), 0, p);
      kraken.hold('arms', p, rand(0, 6), 1);
    } else if (kind === 'strike') {
      // it comes down where the ship would be by then
      spot(s + v * (LANDS + 0.35) + 24, 0, 0, p);
      const x = clamp(ship.pos.x + ship.vel.x * 1.4, p.x - 50, p.x + 50);
      p.x = x + side * 105;
      kraken.hold('strike', p, -side * Math.PI * 0.5, 0.8);
      const k = this.stars[3].at(p.x, p.z, 44);
      k.set(0.01, 0);
      this.audio.iceSplit(p.x, p.z, 0.7);
    } else if (kind === 'wall') {
      this.wave.lurk.set(s + v * 1.1 + 90, lerp(75, 130, Math.random()), 0.42, 0);
      kraken.float(spot(s, 0, 0, p), 0);
      kraken.pace = 0;
      kraken.lids = 0;
    }
    if (kind === 'watch' || kind === 'reach') {
      spot(s + clamp(v * 1.1, 24, 60), side * 128, -52, p);
      kraken.hold('whole', p, Math.atan2(ship.pos.x - p.x, ship.pos.z - p.z), kind === 'watch' ? 0.5 : 0.62);
      kraken.lids = 0;
      kraken.rise = 1;
      this.audio.krakenNear(this.audio.panOf(p.x, p.z));
    }
    if (kind === 'pass' || kind === 'loom' || kind === 'wall') this.audio.underIce(0.9, this.audio.panOf(p.x, p.z));
  }
  update(dt: number, ship: PlayerSkiff, going: boolean) {
    const s = along(ship.pos.z);
    if (this.wet) this.stop();
    this.wet = 0;
    this.fade(dt);
    if (!this.now) {
      if (!going || s < this.at || this.next >= BEATS.length) return;
      const [, kind, side] = BEATS[this.next++];
      this.at = Math.max((BEATS[this.next]?.[0] ?? 1e9) + rand(-45, 45), s + 120);
      this.begin(kind, ship, side);
      return;
    }
    this.act(dt, ship);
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
    if (!this.now) return;
    const { kraken, t } = this,
      s = along(ship.pos.z);
    this.t += dt;
    const k = t / LASTS[this.now],
      there = smooth(0, 0.18, k) * smooth(1, 0.72, k);
    this.dread = Math.max(this.dread, there);
    if (k >= 1) return this.stop();
    if (this.now === 'knock') {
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
    } else if (this.now === 'eyes') {
      kraken.shown = 0.62 * there;
      kraken.lids = smooth(0.25, 0.4, k) * smooth(0.9, 0.8, k) * (k > 0.55 && k < 0.61 ? 0.1 : 1);
    } else if (this.now === 'pass') kraken.shown = 0.95 * there;
    else if (this.now === 'loom') {
      kraken.rise = smooth(0, 0.3, k) * smooth(1, 0.7, k);
      kraken.lids = smooth(0.24, 0.34, k);
      // whoever goes to look finds nothing
      if (ship.pos.distanceTo(kraken.stand) < 150) this.t = Math.max(this.t, LASTS.loom * 0.7);
    } else if (this.now === 'arms') {
      kraken.rise = smooth(0, 0.4, k) * smooth(1, 0.62, k);
      if (ship.pos.distanceTo(kraken.stand) < 120) this.t = Math.max(this.t, LASTS.arms * 0.62);
    } else if (this.now === 'strike') {
      const star = this.stars[3];
      if (star.mesh.visible) star.set(smooth(0, 0.6, t), smooth(0, 0.7, t) * smooth(1, 0.7, t), star.mesh.material.uniforms.uFade.value as number);
      kraken.rise = smooth(0.25, 0.85, t) * smooth(3.3, 2.5, t);
      const was = kraken.swing;
      kraken.swing = clamp((t - SWINGS) / (LANDS - SWINGS), 0, 1) ** 1.7 * (1 - 0.35 * smooth(2.3, 3.3, t));
      // what it does to whoever it meets: along the way it swings, and down
      kraken.vel.set(-this.side * 40, -60, 0).multiplyScalar(clamp(((kraken.swing - was) / Math.max(dt, 1e-3)) * 0.4, 0, 1));
      if (was < 0.97 && kraken.swing >= 0.97) for (const d of [60, 115, 165]) this.onSlam(this.q.set(kraken.stand.x - this.side * d * kraken.size, SEA, kraken.stand.z));
      if (t > 0.3 && t - dt <= 0.3) this.audio.iceBlow(this.p.x, this.p.z, 0.8);
      if (t > SWINGS - 0.5 && t - dt <= SWINGS - 0.5) this.audio.armSwing(this.p.x, this.p.z);
    } else if (this.now === 'watch' || this.now === 'reach') {
      // out of the dark, toward whoever is there, and back into it. It keeps abreast
      const near = smooth(0, 0.42, k) * smooth(1, 0.7, k),
        far = this.now === 'watch' ? 84 : 66,
        want = clamp(ship.pos.x + this.side * lerp(150, far, near), middle(s) - 190, middle(s) + 190);
      kraken.stand.x += (want - kraken.stand.x) * (1 - Math.exp(-3 * dt));
      kraken.stand.z += clamp(ship.pos.z - 26 - kraken.stand.z, -60, 60) * (1 - Math.exp(-0.9 * dt));
      kraken.stand.y = SEA - 50 - 4 * Math.sin(t * 0.9);
      kraken.face = Math.atan2(ship.pos.x - kraken.stand.x, ship.pos.z - kraken.stand.z);
      kraken.lids = smooth(0.2, 0.34, k) * smooth(0.97, 0.86, k);
      kraken.fury = 0.25;
    } else if (this.now === 'wall') {
      const l = this.wave.lurk;
      l.x += dt * 46;
      l.y += Math.sin(t * 2) * dt * 8;
      l.w = there;
      kraken.lids = smooth(0.35, 0.5, k) * smooth(0.95, 0.85, k);
      kraken.shown = 0.02; // (its picture is drawn, and nothing of it is in the ice below)
    }
  }
}
