/* SKYHENGE GUARDIANS / entrance.ts
   How the octopus comes out of the ice at the end of the course, from the first knock until the fight is on. breakout.ts has the ice and the clock (`WHEN`), and here is what the octopus does by it:
     it knocks    three times, each harder, and the ice jumps and cracks a little further
     its arms     come through one after another at the edge of what is about to go, each in a way of its own, and beat on the ice
     it is quiet  they go back down, and its shadow draws together under the middle
     it bursts    out of there, turning, opens in the air like a hand, and comes down beyond the hole, where whoever flew in has all of it before them
     its arms     come down after it, one by one
     it shakes    the sea off, stands up with every arm raised, and roars at them
   What any arm does in all that has its own moment, its own way and its own speed. */
import * as THREE from 'three';
import { WHEN } from './breakout';
import { clamp, damp, lerp, smooth, wrapAngle } from './config';
import { SEA } from './icelook';
import { ARMS, BULK, LONG } from './kraken';
import { roomFor } from './beast';
import { TELL } from './tentacles';
import type { Breakout } from './breakout';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { Kraken } from './kraken';
import type { Act, Tentacles } from './tentacles';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** When which arm is through the ice, how far round from the way in, how it comes, how much of it, and which way it leans: out from the middle, or along the edge, one way or the other. */
const FIRST: readonly (readonly [at: number, round: number, act: Act, long: number, lean: 'out' | 1 | -1])[] = [
  [2.45, 0.62, 'rear', 0.8, 'out'],
  [2.8, -0.72, 'lash', 0.5, 'out'],
  [3.05, 2.5, 'rear', 1, 'out'],
  [3.3, 1.62, 'lash', 0.62, -1],
  [3.55, -1.85, 'lash', 0.66, 1],
];
/** When they go back, and when its shadow has drawn together. */
const DOWN = 4.05,
  /** How far out from the middle those come up, and how far beyond it the octopus lands. */
  EDGE = 104,
  LANDS = 118,
  /** Seconds after it burst out: it opens, it starts to fall, it is down, its arms follow, it shakes itself, and it stands up. */
  FLY = { open: 0.72, fall: 1.18, down: 1.86, arms: 1.98, each: 0.09, shake: 2.35, stand: 3.05, last: 4.9 },
  /** How high it goes, and how high it stands when it roars and in the end. */
  PEAK = 128,
  TALL = 42,
  /** In which order its arms come down. */
  ORDER = [0, 4, 7, 2, 5, 1, 6, 3] as const,
  /** The ones it stands on while it roars. The others go up. */
  LEGS = [1, 3, 4, 6],
  /** Nearer than this to the middle nobody gets before it is out. */
  HOLD = 150;

export class Entrance {
  private was = -1;
  private readonly to = V();
  private readonly way = V(0, 0, -1);
  private turn = 0;
  private sent = 0;
  private slammed = 0;
  /** What an arm does in the air and at the roar: no two the same. */
  private readonly own = Array.from({ length: ARMS }, (_, a) => ({ beat: 1.1 + ((a * 5) % 8) * 0.17, off: a * 2.4, el: 0.5 + ((a * 3) % 8) * 0.09 }));
  /** An arm of it comes down on the ice, it lands, it shakes off the sea. */
  onSlam: (at: THREE.Vector3, n: number) => void = () => {};
  onLand: (at: THREE.Vector3) => void = () => {};
  onShake: (k: number) => void = () => {};
  onOpen: () => void = () => {};

  constructor(
    private readonly field: Icefield,
    private readonly kraken: Kraken,
    private readonly limbs: Tentacles,
    private readonly ice: Breakout,
  ) {}
  reset() {
    this.was = -1;
    this.sent = this.slammed = 0;
  }
  /** It is going on. */
  get on() {
    return this.ice.t >= 0 && !this.ice.over;
  }
  /** Where one would look. */
  look(to: THREE.Vector3) {
    const { kraken: k, field } = this;
    return k.up > 0 ? to.copy(k.at).setY(SEA + k.high * 0.8 + 62) : to.copy(field.ring).setY(SEA + 22);
  }
  /** All of it is over already, for whoever comes straight to the fight. */
  skip() {
    const { kraken: k, field } = this;
    this.was = WHEN.over;
    k.at.copy(field.ring).setZ(field.ring.z - LANDS);
    k.rise('haul', TALL);
    k.yaw = 0;
  }
  update(dt: number, ship: PlayerSkiff) {
    const { limbs, ice } = this,
      { t } = ice;
    if (t < 0) return void (this.was >= 0 && this.reset());
    const was = this.was,
      passed = (w: number) => was < w && t >= w;
    if (was >= WHEN.over) return;
    this.was = t;
    if (t < WHEN.burst) {
      this.hold(dt, ship);
      this.under(dt, t, ship);
      return;
    }
    const u = t - WHEN.burst;
    if (passed(WHEN.burst)) this.out(ship);
    if (u < FLY.down + 0.4) this.hold(dt, ship);
    if (limbs.busy) limbs.clear();
    this.body(dt, u, ship, (w: number) => passed(WHEN.burst + w));
    this.arms(dt, u, ship);
  }
  /** What comes up out of the cracks blows outward: whoever is in a hurry still sees it from where there is something to see. */
  private hold(dt: number, s: PlayerSkiff) {
    _a.subVectors(s.pos, this.field.ring).setY(0);
    const d = _a.length();
    if (d < 1 || s.dead) return;
    _a.divideScalar(d);
    const inward = -(s.vel.x * _a.x + s.vel.z * _a.z),
      most = Math.max(-20, (d - HOLD) * 0.75);
    if (inward > most) s.vel.addScaledVector(_a, (inward - most) * (1 - Math.exp(-5 * dt)));
  }

  /* ---------- while the ice still holds ---------- */
  private under(dt: number, t: number, ship: PlayerSkiff) {
    const { kraken: k, limbs, field } = this,
      { ring } = field,
      from = Math.atan2(ship.pos.x - ring.x, ship.pos.z - ring.z);
    while (this.sent < FIRST.length && t > FIRST[this.sent][0] - TELL - 0.02) {
      const [, round, act, long, lean] = FIRST[this.sent++];
      if (this.sent === 1) this.turn = clamp(from, -0.6, 0.6);
      const a = this.turn + round;
      _a.set(Math.sin(a), 0, Math.cos(a));
      _b.copy(ring).addScaledVector(_a, EDGE).setY(SEA);
      if (lean !== 'out') _a.set(Math.cos(a) * lean, 0, -Math.sin(a) * lean);
      limbs.send(act, _b, UP, _a, this.sent % 2 ? 1 : -1, 0, long);
    }
    if (t >= DOWN) for (const l of limbs.arms) if (l.gone > 0) l.flee();
    if (limbs.busy) {
      limbs.update(dt, ship.pos);
      // (what it lies in wait with is what has come up)
      k.shown = damp(k.shown, 0, 9, dt);
      return;
    }
    if (this.sent) {
      if (k.at.distanceTo(ring) > 60) k.float(ring, 0);
      k.spread = smooth(WHEN.burst, DOWN + 0.6, t);
    }
    k.goal.copy(ring);
    k.pace = 20;
    k.shown = damp(k.shown, t > 0.1 ? 1 : 0, this.sent ? 9 : 2.4, dt);
    k.lids = this.sent ? 1 : smooth(0.7, 1.2, t);
  }

  /* ---------- once it is out ---------- */
  private out(ship: PlayerSkiff) {
    const { kraken: k, field, limbs } = this;
    limbs.clear();
    this.way.subVectors(field.ring, ship.pos).setY(0);
    if (this.way.length() < 20) this.way.set(0, 0, -1);
    this.way.normalize();
    this.to.copy(field.ring).addScaledVector(this.way, LANDS).setY(SEA);
    k.at.copy(field.ring).setY(SEA);
    k.go.set(0, 0, 0);
    k.rise('trail', -170);
    k.yaw = Math.atan2(-this.way.x, -this.way.z) - 2.6;
    k.nimble = 0;
    k.shown = 0;
    k.lids = 1;
    this.slammed = 0;
  }
  /** Its body: where that is, how it leans, and what it does with its mantle. */
  private body(dt: number, u: number, ship: PlayerSkiff, passed: (u: number) => boolean) {
    const { kraken: k, field } = this,
      home = Math.atan2(ship.pos.x - k.at.x, ship.pos.z - k.at.z);
    k.fury = 1 - 0.6 * smooth(FLY.stand + 1, FLY.last, u);
    if (u < FLY.down) {
      const rise = clamp(u / FLY.open, 0, 1),
        fall = clamp((u - FLY.fall) / (FLY.down - FLY.fall), 0, 1),
        over = smooth(0.25, FLY.down, u),
        high = k.high;
      k.high = lerp(-170, PEAK, 1 - (1 - rise) ** 2.3) + 7 * smooth(FLY.open, FLY.fall, u) - (PEAK + 7 - 24) * fall ** 1.8;
      k.climb = (k.high - high) / Math.max(dt, 1e-3);
      _a.copy(k.at);
      k.at.lerpVectors(field.ring, this.to, over).setY(SEA);
      k.go.subVectors(k.at, _a).divideScalar(Math.max(dt, 1e-3));
      // once round as it goes up, and by the time it is open it looks at whoever it has come for
      k.yaw += wrapAngle(home - k.yaw) * (1 - Math.exp(-(1.2 + 7 * smooth(0.1, FLY.open, u)) * dt));
      k.pose = u < FLY.open ? 'trail' : 'open';
      k.swell = 0.42 * smooth(0.2, FLY.open, u) * (1 - fall);
      // it goes up leaning back, and comes down chest first
      k.lean.copy(UP).addScaledVector(this.way, lerp(-0.25, 0.55, smooth(0.1, FLY.open, u)) - 0.95 * smooth(FLY.fall, FLY.down, u));
      if (passed(FLY.open)) this.onOpen();
      return;
    }
    if (passed(FLY.down)) {
      k.pose = 'haul';
      k.go.set(0, 0, 0);
      k.climb = 0;
      k.nimble = 2.4;
      this.onLand(k.at);
    }
    const shake = smooth(FLY.shake, FLY.shake + 0.12, u) * smooth(FLY.stand + 0.1, FLY.stand - 0.25, u),
      stand = smooth(FLY.stand, FLY.stand + 0.5, u),
      ease = smooth(FLY.stand + 1.1, FLY.last, u);
    k.high = damp(k.high, lerp(lerp(13, 62, stand), TALL, ease) + 4 * Math.sin(u * 2.1), stand > 0 ? 7 : 11, dt);
    k.swell = lerp(-0.22, 0.05, smooth(FLY.down, FLY.down + 0.6, u)) + 0.3 * stand * (1 - ease) * (0.8 + 0.2 * Math.sin(u * 31));
    // like a dog out of the water, and then back with its whole mantle to roar
    _b.set(Math.cos(home), 0, -Math.sin(home)).multiplyScalar(2.4 * shake * Math.sin((u - FLY.shake) * 15));
    _a.set(Math.sin(home), 0, Math.cos(home)).multiplyScalar(-0.42 * smooth(FLY.stand - 0.1, WHEN.roar - WHEN.burst, u) + 0.85 * smooth(WHEN.roar - WHEN.burst, WHEN.roar - WHEN.burst + 0.3, u) * (1 - ease) + 0.3 * (1 - stand) * smooth(FLY.down + 0.5, FLY.down, u));
    k.lean.copy(UP).add(_a).add(_b);
    if (shake > 0.3) this.onShake(shake);
    const roar = u - (WHEN.roar - WHEN.burst);
    k.skin.z = damp(k.skin.z, roar > 0 ? 2.4 * Math.exp(-roar * 1.3) * (0.7 + 0.3 * Math.sin(roar * 26)) + 0.1 : 0.9 * stand, 20, dt);
  }
  /** And each of its arms. */
  private arms(dt: number, u: number, ship: PlayerSkiff) {
    const { kraken: k } = this,
      roar = smooth(FLY.stand, FLY.stand + 0.55, u),
      done = (a: number) => smooth(FLY.last - 0.95 + a * 0.07, FLY.last - 0.35 + a * 0.07, u);
    for (let a = 0; a < ARMS; a++) {
      const r = k.reaches[a],
        o = this.own[a],
        n = ORDER.indexOf(a as 0),
        grows = k.grows(a),
        // in front first, and the far ones after them
        open = smooth(FLY.open - 0.3 + n * 0.035, FLY.open + 0.12 + n * 0.035, u),
        hits = FLY.arms + n * FLY.each,
        raise = smooth(hits - 0.5, hits - 0.16, u),
        q = clamp((u - hits + 0.16) / 0.16, 0, 1),
        // it lies there a moment, and lets go of the ice on its own
        up = roar * smooth(FLY.stand + n * 0.05, FLY.stand + 0.35 + n * 0.05, u),
        wave = Math.sin(u * 2.9 * o.beat + o.off);
      r.line = true;
      r.hard = false;
      if (u < FLY.open - 0.3) {
        r.k = 0;
        continue;
      }
      r.k = open * (1 - (LEGS.includes(a) ? smooth(FLY.stand - 0.15, FLY.stand + 0.35, u) : done(n)));
      // flung wide in the air, each at its own height and with its end still going; over its head as it falls; down; and up again like so many snakes
      const fling = o.el + 0.16 * wave,
        az = grows + 0.2 * Math.sin(o.off + u * 1.3),
        // on the ice they drag themselves about, and their ends whip up off it
        loose = smooth(hits + 0.2, hits + 0.5, u) * (0.5 + 0.5 * Math.sin(u * 5.2 * o.beat + o.off * 2)),
        lie = lerp(-0.5, -0.12, loose),
        cobra = 0.72 + 0.3 * Math.sin(o.off) + 0.12 * wave;
      r.az = az;
      r.el = lerp(lerp(lerp(fling, 1.18, raise), lie, q ** 1.7), cobra, up);
      r.bend = lerp(lerp(lerp(-0.9 * o.beat * smooth(FLY.open + 0.1, FLY.fall, u), 0.8, raise), 0.4 + 1.9 * loose, q), -1.9 - 0.7 * Math.sin(u * 3.7 * o.beat + o.off * 1.7), up);
      // bent in the plane it stands in, and that turns toward the ship as it rises
      r.az += 0.3 * Math.sin(u * 4.3 * o.beat + o.off) * smooth(hits + 0.2, hits + 0.6, u);
      r.az += up * clamp(wrapAngle(Math.atan2(ship.pos.x - k.at.x, ship.pos.z - k.at.z) - grows), -0.8, 0.8) * 0.5 + up * 0.3 * Math.sin(u * 2.2 * o.beat + o.off);
      r.long = lerp(roomFor(k, a, r.az, this.field.ring) * (1 - 0.22 * smooth(hits + 0.1, hits + 0.9, u)), 0.94, up);
      r.quick = u < FLY.fall ? 0.5 : up > 0 ? 0.35 : 1.7;
      r.hot = Math.max(0.9 * smooth(hits - 0.45, hits - 0.16, u) * smooth(hits + 0.5, hits, u), 0.9 * up * (1 - done(n)) * smooth(WHEN.roar - WHEN.burst + 1.4, WHEN.roar - WHEN.burst, u));
      if (this.slammed === n && u >= hits + 0.05) {
        this.slammed++;
        k.bone(a, 0, _b);
        _c.set(Math.sin(r.az), 0, Math.cos(r.az)).multiplyScalar(LONG * BULK * r.long * 0.8).add(_b).setY(SEA);
        this.onSlam(_c, n);
      }
    }
    void dt;
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  UP = V(0, 1, 0);
