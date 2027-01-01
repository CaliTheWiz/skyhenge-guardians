/* SKYHENGE GUARDIANS / stalker.ts
   The octopus hunts. Nobody sees it before the ring: what comes is its arms (tentacles.ts), through the ice and out of the walls, never twice in a row in the same way, and between
   them only a knock that walks along beside the ship under the ice. Each is over in a few seconds, and then there is nothing for a while, which is worse.
   Where each comes is set (`BEATS`), and there are two or three places for most, so that no flight is quite like the last. */
import * as THREE from 'three';
import { clamp, smooth } from './config';
import { along, middle, spot } from './icefield';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { Hard } from './icework';
import type { Act, Tentacle, Tentacles } from './tentacles';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Kind = 'knock' | 'rear' | 'lash' | 'sweep' | 'arch' | 'row' | 'wall' | 'grope' | 'bed';
/** How far along one comes through, how far to the right, which side it is on, how long it is, of 1, and how many seconds after the first. */
type Place = readonly [s: number, a: number, side: number, long: number, late?: number];
/** What comes, and where. A wall has a height instead of how far to the right. */
type Turn = readonly [kind: Exclude<Kind, 'grope' | 'bed'>, ...places: Place[]];
/** What comes along the way, one of several each time. Each place was looked for with `node tests/armplan.mjs`: there an arm is in the open, whoever flies there sees it come, and it goes through
    nothing but what breaks. The test `icehenge` tries them all, so move one only to where that is so. */
const BEATS: readonly (readonly Turn[])[] = [
  [['knock', [330, 0, 0, 0]]],
  [['rear', [500, -48, -1, 1.15]], ['rear', [524, 36, 1, 1]]],
  // out of the waves that froze
  [['wall', [732, 30, -1, 0.75]], ['wall', [756, 30, -1, 0.75]]],
  [['wall', [1032, 30, 1, 1]], ['wall', [1248, 30, -1, 0.75]]],
  [['row', [1400, 22, 1, 1], [1436, -30, -1, 1, 0.34], [1472, 22, 1, 1, 0.68]], ['row', [1424, 22, 1, 1], [1460, -30, -1, 1, 0.34], [1496, 22, 1, 1, 0.68]]],
  // a whole stack goes
  [['sweep', [1792, 100, 1, 0.75]]],
  [['arch', [1996, -40, -1, 1], [2020, 100, 1, 1, 0.28]], ['arch', [1996, 100, 1, 1], [2020, -40, -1, 1, 0.28]]],
  [['knock', [2110, 0, 0, 0]]],
  [['lash', [2428, -52, -1, 0.88]], ['lash', [2392, 88, 1, 0.88]], ['rear', [2404, 48, 1, 1.15]]],
  // between the walls, where a spire stands in the way until then
  [['wall', [3060, 30, -1, 0.75]], ['wall', [3096, 42, 1, 0.75]]],
  [['lash', [3400, 40, 1, 0.62]], ['lash', [3390, 40, 1, 0.5]]],
  [['wall', [3896, 54, 1, 1]], ['lash', [3884, 40, 1, 0.5]]],
  // under the great wave, and out of it
  [['sweep', [4346, -40, -1, 0.5]], ['sweep', [4418, 40, 1, 0.62]]],
  [['wall', [4534, 70, 1, 1]], ['wall', [4558, 70, 1, 1]]],
  [['row', [4706, 22, 1, 1], [4730, -14, -1, 1, 0.34]]],
  [['wall', [4894, 70, 1, 1]], ['wall', [4918, 54, 1, 1]]],
];
const ACTS = { rear: 'rear', lash: 'lash', sweep: 'sweep', arch: 'arch', row: 'spike', wall: 'reach' } as const,
  /** When the ship is so many seconds, and metres, from the first of them it starts: what it does is then done just before the ship is there. */
  LEAD: Readonly<Record<keyof typeof ACTS | 'knock', readonly [secs: number, more: number]>> = { knock: [0, 0], rear: [2.3, 46], lash: [2.25, 22], sweep: [2.1, 34], arch: [2.5, 60], row: [1.55, 34], wall: [1.9, 46] },
  KNOCKS = 1.9;

export class Stalker {
  /** What is happening, or null, for how long, and on which side. */
  now: Kind | null = null;
  t = 0;
  side = 1;
  private next = 0;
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
  /** All there is to come, for the tests. */
  readonly beats = BEATS;
  /** What comes next. */
  turn: Turn | null = null;

  constructor(
    private readonly field: Icefield,
    private readonly arms: Tentacles,
    private readonly audio: AudioEngine,
  ) {
    for (let i = 0; i < 4; i++) this.stars.push(field.star(200 + i * 7));
  }
  reset(s: number) {
    this.now = null;
    this.arms.clear();
    this.next = 0;
    do this.pick();
    while (this.turn && this.turn[1][0] < s + 130 && ++this.next);
    for (const k of this.stars) k.mesh.visible = false;
    this.wet = 0;
    this.visits.clear();
  }
  /** Which turn the next one takes. Not the same ones every time. */
  private pick() {
    const all = BEATS[this.next];
    this.turn = all ? all[Math.floor(Math.random() * all.length)] : null;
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
    const { turn } = this;
    if (!turn || !going || (this.now && !this.arms.leaving)) return;
    const [kind, [to, , side]] = turn,
      [secs, more] = LEAD[kind],
      left = (to - s - more) / Math.max(34, -ship.vel.z);
    if (left > secs) return;
    // whoever comes up out of the water too near to one, or past it, has missed it
    if (left > secs * 0.7 - 0.1) this.begin(kind, ship, side || undefined);
    this.next++;
    this.pick();
  }
  /** Where ice stands up beside the way, its face `y` up, and which way that looks. */
  wall(s: number, side: number, y: number): { at: THREE.Vector3; n: THREE.Vector3; host: Hard } | null {
    const { p, n } = this,
      { ice } = this.field;
    for (let a = 30; a < 200; a += 3) {
      spot(s, side * a, y, p);
      if (ice.gap(p, 4) > 1) continue;
      let host: Hard | null = null;
      ice.about(p, 4, b => {
        if (!host && b.vel.lengthSq() < 1 && b.far(p) <= 1) (host = b).out(p, n);
      });
      if (!host) continue;
      // it has to look over the way, more or less
      if (-n.x * side < 0.45 || Math.abs(n.y) > 0.75) return null;
      return { at: p.addScaledVector(n, -(host as Hard).far(p)), n, host };
    }
    return null;
  }
  /** One comes through at a place of its own. */
  send(act: Act, [s, a, side, long, late = 0]: Place, to: THREE.Vector3) {
    const { arms, p, f } = this;
    if (act === 'reach') {
      const w = this.wall(s, side, a);
      return w && arms.send(act, w.at, w.n, f.subVectors(to, w.at), side, late, long, w.host);
    }
    return arms.send(act, spot(s, a, 0, p), UP, f.set(-side, 0, 0), side, late, long);
  }
  begin(kind: Kind, ship: PlayerSkiff, side = Math.random() < 0.5 ? -1 : 1): void {
    const { arms, q } = this,
      s = along(ship.pos.z),
      v = clamp(-ship.vel.z, 34, 120);
    this.t = 0;
    this.side = side;
    this.knocks = 0;
    this.now = kind;
    const sent: (Tentacle | null)[] = [];
    if (kind in ACTS) for (const o of this.turn!.slice(1) as Place[]) sent.push(this.send(ACTS[kind as keyof typeof ACTS], o, ship.pos));
    else if (kind !== 'knock') {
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
