/* SKYHENGE GUARDIANS / stray.ts
   The fox caught in the rift over the furthest island at home, and the chase it leads you on. Fly through it and it is out
   and off: over the grass, and between the islands from leap to leap on nothing. It keeps just ahead of whoever follows and waits when they
   fall behind, so any ship can stay with it. At the end it comes back to where it started, tears the air open there and is gone through the hole, which stays. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, smooth, wrapAngle } from './config';
import { Crack } from './crack';
import { FOX_GROUND, fox, foxAct, foxMats } from './fox';
import { CRACK, DEN, RIFT, TRACK } from './layout';
import { Rift } from './rift';
import { TIME } from './textures';
import type { AudioEngine } from './audio';
import type { Fox } from './fox';
import type { Portals } from './portals';
import type { VFXPool, WorldBuilder } from './world';

const SIZE = 2,
  /** The height of the middle of it over its own feet. */
  TALL = -FOX_GROUND * SIZE,
  STEP = 1.5, // metres between two points of its way
  CLEAR = 2.8, // metres it keeps from what stands on the grass
  /** How many steps before a rim its way through the air begins to bend to it. */
  EASE = 24,
  /** How near you come before it minds you. */
  SEEN = 110,
  /** Metres it likes to be ahead, and the gap at which it stops to wait. */
  AHEAD = 36,
  LOST = 120,
  FASTEST = 104,
  GONE = 14, // seconds nobody has been after it before it goes home
  LEAP = 1.2, // seconds of the last leap, down and into the hole
  BURST = 0.45; // and of the first, out of the rift

/** Not to be found at home yet, held in the rift, running ahead of you, waiting for you, on its last leap, away in its wood, or free to go about its island. */
type Mood = 'none' | 'held' | 'run' | 'wait' | 'leap' | 'gone' | 'friend';
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3();

export class Stray {
  readonly pos = new THREE.Vector3();
  readonly crack: Crack;
  readonly rift = new Rift(RIFT.R);
  mood: Mood = 'gone';
  readonly root = new THREE.Group();
  /** Made when it is first wanted. */
  private fox: Fox | null = null;
  private readonly act = foxAct();
  /** Its way: points a step apart, and whether there is ground under each. */
  private readonly way: { readonly p: THREE.Vector3; readonly firm: boolean }[] = [];
  /** Where on its way it may stop and wait, in steps. */
  private readonly stops: number[] = [];
  private s = 0;
  private speed = 0;
  private t = 0;
  private yaw = 0;
  private alone = 0;
  private look = 0;
  private heard = false;
  private readonly from = new THREE.Vector3();
  /** Seconds since it got out of the rift: for the first half of one it is on its way from there to where it runs. */
  private out = 9;
  /** Told once, when the sky breaks. */
  onBreak: (() => void) | null = null;
  /** Told each time the rift does. */
  onSmash: (() => void) | null = null;

  constructor(
    scene: THREE.Group,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    portals: Portals,
  ) {
    this.crack = new Crack(CRACK.R, portals);
    this.crack.place(CRACK.x, CRACK.y, CRACK.z);
    this.rift.place(RIFT.x, RIFT.y, RIFT.z);
    scene.add(this.root, this.crack.group, this.rift.group);
    this.root.visible = false;
    this.plan();
  }
  /** Lays its way out over the islands as they are. */
  private plan() {
    const { world } = this,
      top = (x: number, z: number, y: number) => {
        const g = world.ground(x, z, y + 9);
        return g > y - 14 ? g : null;
      },
      nodes = TRACK.map(([x, z, y]) => new THREE.Vector3(x, y, z)),
      line = new THREE.CatmullRomCurve3(nodes, false, 'centripetal'),
      n = Math.round(line.getLength() / STEP),
      pts = line.getSpacedPoints(n);
    // round the trees and the stones: each one near its way pushes that aside, and the bends are eased out again
    const posts = [...world.colliders, ...world.trees].filter(c => pts.some(p => Math.hypot(p.x - c.x, p.z - c.z) < c.r + CLEAR * 5)); // and those it may be pushed towards
    for (let k = 0; k < 40; k++) {
      for (let i = 1; i < n; i++) {
        const p = pts[i],
          a = pts[i - 1],
          b = pts[i + 1];
        p.x = lerp(p.x, (a.x + b.x) / 2, 0.3);
        p.z = lerp(p.z, (a.z + b.z) / 2, 0.3);
        const { x, z } = p;
        let y: number | null = null; // only looked up where something is near, which is seldom
        for (const c of posts) {
          const dx = p.x - c.x,
            dz = p.z - c.z,
            need = c.r + CLEAR;
          if (dx * dx + dz * dz > need * need) continue;
          const d = Math.hypot(dx, dz) || 0.01;
          y ??= top(x, z, p.y) ?? p.y;
          if (c.top < y + 0.5 || c.low > y + 5) continue;
          p.x += (dx / d) * (need - d);
          p.z += (dz / d) * (need - d);
        }
      }
    }
    for (const p of pts) {
      const g = top(p.x, p.z, p.y);
      if (g !== null) p.y = g;
      this.way.push({ p, firm: g !== null });
    }
    // off a rim and on to the next one without a step: near either, its way through the air bends to where the grass ends
    for (let i = 1, from = 0; i <= n; i++) {
      if (this.way[i].firm === this.way[i - 1].firm && i < n) continue;
      if (!this.way[i - 1].firm)
        for (let j = from; j < i; j++) {
          const { p } = this.way[j],
            back = j - from + 1,
            on = i - j;
          if (from) p.y = lerp(this.way[from - 1].p.y, p.y, smooth(0, EASE, back));
          if (i < n) p.y = lerp(this.way[i].p.y, p.y, smooth(0, EASE, on));
        }
      from = i;
    }
    TRACK.forEach((k, i) => {
      if (!k[3]) return;
      let best = 0;
      this.way.forEach((w, j) => {
        if (Math.hypot(w.p.x - nodes[i].x, w.p.z - nodes[i].z) < Math.hypot(this.way[best].p.x - nodes[i].x, this.way[best].p.z - nodes[i].z)) best = j;
      });
      this.stops.push(best);
    });
    this.stops.push(n);
  }
  /** Builds it before it is wanted, as that takes a moment. False if it was there already. */
  prepare() {
    if (this.fox) return false;
    this.build();
    return true;
  }
  private build() {
    this.fox = fox(foxMats());
    this.fox.hull.dress();
    this.fox.hull.group.visible = true;
    this.root.add(this.fox.hull.group);
    this.root.scale.setScalar(SIZE);
    this.fox.leap.onStep = push => {
      this.fox?.print(push ? 1.6 : 1.1);
      if (push && this.mood === 'run') this.audio.paw(this.pos.x, this.pos.z);
    };
  }
  /** You are home. `here`: the mirror is whole enough for the air to be broken there at all (progress.ts). `broken`: the sky is open already.
      `won`: its secret is out, and it has stopped running from you. */
  wake(here: boolean, broken: boolean, won: boolean) {
    if (here && !this.fox) this.build();
    if (broken) this.crack.ready();
    this.crack.open = broken ? 1 : 0;
    this.mood = !here ? 'none' : won ? 'friend' : broken ? 'gone' : 'held';
    this.rift.mend(true);
    this.settle();
  }
  private settle() {
    const caught = this.mood === 'held';
    this.s = this.speed = this.t = this.alone = 0;
    this.heard = false;
    if (caught) this.pos.copy(this.rift.group.position);
    else this.pos.set(DEN.x, this.world.ground(DEN.x, DEN.z, DEN.y) + TALL, DEN.z);
    this.yaw = caught ? RIFT.yaw + Math.PI : DEN.yaw;
    this.root.scale.setScalar(SIZE);
    if (this.fox) this.rift.hold(this.root, caught);
    Object.assign(this.act, foxAct());
  }
  sleep() {
    this.root.visible = false;
    this.crack.update(0, this.pos, false);
    this.rift.group.visible = false;
  }
  /** It is off, and wants to be followed. */
  get leading() {
    return this.mood === 'run' || this.mood === 'wait' || this.mood === 'leap';
  }
  /** Whether something here would be in the way of it, of the rift, or of the hole. */
  near(p: THREE.Vector3) {
    return Math.hypot(p.x - DEN.x, p.z - DEN.z) < 26 || this.rift.group.position.distanceTo(p) < 34 || this.crack.group.position.distanceTo(p) < 34;
  }
  private at(s: number, out: THREE.Vector3) {
    const i = clamp(s, 0, this.way.length - 1.001),
      j = Math.floor(i);
    return out.lerpVectors(this.way[j].p, this.way[j + 1].p, i - j);
  }

  update(dt: number, ship: THREE.Vector3, on: boolean) {
    const { crack, act } = this,
      out = this.mood === 'gone';
    if (this.mood === 'none') on = false;
    this.root.visible = on && !out;
    crack.update(dt, ship, on && (crack.open > 0 || out));
    // the rift is still coming apart when the chase is well away
    this.rift.update(dt, ship, on && !out && this.mood !== 'friend');
    if (!on || out || !this.fox || !dt) return;
    const { pos, fox: f } = this,
      gap = pos.distanceTo(ship),
      t = (this.t += dt);
    act.gait = act.rate = act.sit = act.bow = act.shake = act.crouch = act.air = act.climb = act.long = act.tuck = act.hop = act.flip = act.spin = act.over = 0;
    act.lookX = act.lookY = act.ears = 0;
    act.tail = 'low';
    act.loose = 0.12;
    let head = this.yaw;
    const eye = Math.atan2(-(ship.x - pos.x), -(ship.z - pos.z)),
      watch = () => {
        act.lookX = clamp(wrapAngle(eye - this.yaw), -1.2, 1.2);
        act.lookY = clamp((ship.y - pos.y) / Math.max(20, gap), -0.4, 0.5);
      };
    if (this.mood === 'held') head = this.caught(dt, t, ship, gap);
    else if (this.mood === 'friend') {
      const seen = gap < SEEN;
      head = this.idle(t, seen, dt);
      if (seen) {
        watch();
        if (Math.abs(wrapAngle(eye - this.yaw)) > 1.1 && !act.gait) head = eye;
      }
    } else if (this.mood === 'run') head = this.run(dt, gap);
    else if (this.mood === 'wait') {
      // it has stopped to see where you are, tails up where they can be found
      this.speed = 0;
      watch();
      head = Math.abs(wrapAngle(eye - this.yaw)) > 0.6 ? eye : this.yaw;
      act.sit = this.t > 1.6 ? 1 : 0;
      act.tail = 'fan';
      this.alone = gap > 230 ? this.alone + dt : 0;
      if (gap < 62 || (gap < 95 && !this.last)) this.go(this.last ? 'leap' : 'run');
      else if (this.alone > GONE && Math.hypot(ship.x - DEN.x, ship.z - DEN.z) > 120) {
        // nobody came: back in the rift, which closes over it
        this.mood = 'held';
        this.rift.mend(false);
        this.settle();
      }
    } else head = this.jump(ship);
    this.yaw += clamp(wrapAngle(head - this.yaw), -7 * dt, 7 * dt) * (this.mood === 'run' ? 1 : 0.6);
    if (this.mood !== 'held') this.root.position.copy(pos);
    this.root.rotation.y = this.yaw;
    // lit like the ships on their stands, whatever is being flown
    f.act(dt, TIME.value, act);
    this.trail(dt, gap);
  }
  private go(mood: Mood) {
    this.mood = mood;
    this.t = 0;
    this.alone = 0;
    if (mood === 'leap') {
      this.from.copy(this.pos);
      this.audio.yip(this.pos.x, this.pos.z);
    }
  }
  /** Shut in: it walks from one side to the other, and sits down to look at whoever comes. Fly through, and it is out ahead of you. */
  private caught(dt: number, t: number, ship: THREE.Vector3, gap: number) {
    const { act, rift, fx } = this,
      { x, y, z } = rift.group.position,
      seen = gap < SEEN,
      c = t % 16,
      walking = !seen && (c < 5 || (c > 8 && c < 13)),
      // from side to side and back, standing for a while at each
      to = c < 8 ? 1 : -1,
      from = this.root.position,
      along = (from.x - x) * Math.cos(RIFT.yaw) - (from.z - z) * Math.sin(RIFT.yaw),
      go = walking ? clamp((to * 3.4 - along) * 3, -1, 1) : seen ? clamp(-along, -1, 1) : 0,
      next = Math.abs(along) > 8 ? 0 : along + go * 2.6 * dt;
    let face = this.yaw; // the way it looks when it stands still: round at you, from whichever side you come
    from.x = x + Math.cos(RIFT.yaw) * next;
    from.z = z - Math.sin(RIFT.yaw) * next;
    from.y = this.world.ground(from.x, from.z, y) + TALL;
    if (seen) {
      if (!this.heard) {
        this.heard = true;
        this.audio.yip(x, z);
        this.crack.ready(); // it will be wanted in a minute
      }
      const eye = Math.atan2(-(ship.x - from.x), -(ship.z - from.z));
      face = eye;
      act.lookX = clamp(wrapAngle(eye - this.yaw), -0.9, 0.9);
      act.tail = 'fan';
      act.bow = c > 9 && c < 10.6 ? 1 : 0; // come and play
      act.sit = act.bow || Math.abs(along) > 1 ? 0 : 1;
    } else act.tail = walking ? 'stream' : 'curl';
    if (Math.abs(go) > 0.3) ((act.gait = 1), (act.rate = 0.8), (act.sit = 0));
    if (rift.whole && rift.through(ship)) {
      _b.subVectors(this.at(14, _a), this.at(0, _b)).normalize();
      rift.smash();
      rift.hold(this.root, false);
      this.pos.copy(from);
      this.from.copy(from);
      this.out = 0;
      this.speed = FASTEST;
      this.s = 15;
      this.yaw = this.aheadYaw();
      this.go('run');
      this.crack.ready();
      this.audio.riftBreak(x, z);
      this.audio.yip(x, z);
      fx.shock(x, y, z, RIFT.R * 1.6, 0.6, 0.7, 0.65, 1, false);
      for (let i = 0; i < 60; i++) {
        const a = rand(TAU),
          h = rand(-1, 1),
          r = Math.cbrt(Math.random()) * RIFT.R,
          flat = Math.sqrt(1 - h * h) * r,
          w = rand(8, 40);
        fx.spark(x + Math.cos(a) * flat, y + h * r, z + Math.sin(a) * flat, _b.x * w + rand(-7, 7), rand(-6, 10), _b.z * w + rand(-7, 7), rand(0.5, 1.5), rand(0.1, 0.3), rand(1, 2.2), rand(1, 1.8), 2.4, 7, 1);
      }
      this.onSmash?.();
      return this.yaw;
    }
    if (Math.abs(go) < 0.3 || (seen && Math.abs(along) < 1)) return face;
    return RIFT.yaw + (go > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  /** What it does with nobody there: walks about, sits, looks round, stretches. Returns the way it would face. */
  private idle(t: number, seen: boolean, dt: number) {
    const { act, pos } = this,
      c = t % 34,
      // twice round a ring of grass, with a stop at either end
      walking = !seen && ((c > 9 && c < 15) || (c > 25 && c < 31));
    if (dt && Math.random() < dt * 0.6) this.look = Math.random() < 0.3 ? 0 : rand(-0.9, 0.9);
    act.lookX = walking ? 0 : this.look;
    if (walking) {
      const a = Math.atan2(pos.x - DEN.x, pos.z - (DEN.z + DEN.r)) + 0.12,
        x = DEN.x + Math.sin(a) * DEN.r,
        z = DEN.z + DEN.r + Math.cos(a) * DEN.r,
        d = Math.hypot(x - pos.x, z - pos.z) || 1,
        v = 5.4;
      pos.x += ((x - pos.x) / d) * v * dt;
      pos.z += ((z - pos.z) / d) * v * dt;
      pos.y = damp(pos.y, this.world.ground(pos.x, pos.z, pos.y + 6) + TALL, 12, dt);
      act.gait = 1;
      act.rate = 0.95;
      return Math.atan2(-(x - pos.x), -(z - pos.z));
    }
    act.sit = c < 8 || (c > 18 && c < 24) ? 1 : 0;
    act.bow = c > 15.6 && c < 17.4 ? 1 : 0;
    act.shake = c > 31.4 && c < 32.3 ? 1 : 0;
    act.tail = act.sit ? (seen ? 'fan' : 'curl') : act.bow ? 'strike' : 'fan';
    return this.yaw;
  }
  private get last() {
    return this.s >= this.way.length - 3;
  }
  private aheadYaw() {
    this.at(this.s, _a);
    this.at(this.s + 6, _b).sub(_a);
    return Math.atan2(-_b.x, -_b.z);
  }
  private run(dt: number, gap: number) {
    const { act, fox: f, pos } = this,
      want = gap < AHEAD ? lerp(FASTEST, 66, smooth(12, AHEAD, gap)) : lerp(66, 30, smooth(AHEAD, LOST, gap));
    this.speed = damp(this.speed, want, this.speed > want ? 1.6 : 4, dt);
    const was = this.s;
    this.s += (this.speed * dt) / STEP;
    // it only stops where there is somewhere to stop
    const stop = this.stops.find(k => k > was && k <= this.s);
    if (stop !== undefined && (stop >= this.way.length - 3 || gap > 85)) {
      this.s = stop;
      this.go('wait');
    }
    this.at(this.s, _a);
    const firm = this.way[Math.min(this.way.length - 1, Math.floor(this.s))].firm;
    act.ears = 0.8;
    if (f && (!firm || f.leap.t > 0)) f.leap.run(dt, act, 1.35, 1.7);
    else {
      act.gait = 3;
      act.rate = 1.9 + this.speed / 90;
      act.tail = 'stream';
      if (f) f.leap.t = -0.02;
    }
    pos.set(_a.x, _a.y + TALL, _a.z);
    if ((this.out += dt) < BURST) pos.lerpVectors(this.from, pos, Math.sin(((this.out / BURST) * Math.PI) / 2));
    const y = this.at(this.s + 4, _b).y - _a.y;
    act.climb = clamp(act.climb + y / 9, -1.3, 1.3);
    return this.aheadYaw();
  }
  /** The last leap: over the island in one great arc, down behind it, and through. */
  private jump(ship: THREE.Vector3) {
    const { act, pos, from } = this,
      u = clamp(this.t / LEAP, 0, 1),
      { x, y, z } = this.crack.group.position,
      arc = 7 * 4 * u * (1 - u);
    pos.set(lerp(from.x, x, u), lerp(from.y, y, u) + arc, lerp(from.z, z, u));
    act.air = 1;
    act.climb = lerp(0.5, -0.9, u);
    act.long = 1;
    act.tail = 'brush';
    act.ears = 1;
    if (u > 0.72 && !this.crack.open) this.shatter();
    if (this.crack.open) this.crack.update(0, ship, true);
    if (u >= 1) this.mood = 'gone';
    return Math.atan2(-(x - from.x), -(z - from.z));
  }
  private shatter() {
    const { fx } = this,
      { x, y, z } = this.crack.group.position;
    this.crack.open = 0.001;
    this.audio.skyBreak(x, z);
    fx.flash(x, y, z, 26, 0.4, 1.3, 1.2, 1.5);
    for (const k of [1, 1.6]) fx.shock(x, y, z, CRACK.R * 1.5 * k, 0.6 * k, 1.5, 1.2, 2, false);
    for (let i = 0; i < 70; i++) {
      // out to every side, as it has none of its own
      const a = rand(TAU),
        h = rand(-1, 1),
        flat = Math.sqrt(1 - h * h),
        [X, Z] = [Math.cos(a) * flat, Math.sin(a) * flat],
        r = CRACK.R * rand(0.3, 0.9),
        w = rand(8, 34);
      fx.spark(x + X * r, y + h * r, z + Z * r, X * w, h * w, Z * w, rand(0.6, 1.8), rand(0.14, 0.4), 1.8, 1.5, 2.2, 4, 1.2);
    }
    this.onBreak?.();
  }
  /** Light left hanging behind its tails, the thing to follow. */
  private trail(dt: number, gap: number) {
    if (!this.fox || gap > 420) return;
    const quick = this.mood === 'run' || this.mood === 'leap',
      many = quick ? 90 : 7;
    this.root.updateMatrixWorld(true);
    for (let n = many * dt + Math.random(); n >= 1; n--) {
      const k = Math.floor(Math.random() * 9);
      this.fox.tip(k, _a);
      const h = k / 8;
      this.fx.spark(_a.x, _a.y, _a.z, rand(-1.2, 1.2), rand(-0.6, 1.4), rand(-1.2, 1.2), quick ? rand(1.4, 2.8) : rand(0.6, 1.3), quick ? rand(0.16, 0.34) : 0.12, lerp(0.3, 2.6, h), lerp(1.9, 0.5, h), 2.4, 0, 1);
    }
  }
}
