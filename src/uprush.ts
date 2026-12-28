/* SKYHENGE GUARDIANS / uprush.ts
   The way the Dragon leaves when it is set free: round the volcano to the door at its foot, up the vent inside with everything laid
   back along it, turning as it goes, and out of the crater, where it throws its wings open. The whole of it lies along the line it
   flies, from nose to tail, so nothing of it can reach the rock however the vent bends. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, rand, smooth, wrapAngle } from './config';
import { judge } from './course';
import { basis } from './dragon';
import { DOOR, PEAK } from './peak';
import type { Course } from './course';
import type { WorldBuilder } from './world';

type Room = (x: number, y: number, z: number) => number;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  _w = V(),
  _u = V(),
  UP = V(0, 1, 0);
/** Metres between the marks at which it is settled how the Dragon is turned, and how far before the door and past the crater those run. */
const MARK = 2,
  BEFORE = 130,
  AFTER = 190;
/** How fast it goes on its way there, through the vent, and on out over the islands. */
const PACE = [66, 118, 62] as const;

export class Uprush {
  /** How far along its course the door is, and the crater's mouth. */
  door = 0;
  mouth = 0;
  /** Which way its back is at each mark. */
  private readonly ups: THREE.Vector3[] = [];
  private start = 0;

  constructor(
    private readonly world: WorldBuilder,
    private readonly course: Course,
  ) {}

  /** Settles all of it. `yaw` is the way it faces, `leap` whether it springs off rock, and the two rooms are the canyon's and the sky's. */
  lay(from: THREE.Vector3, yaw: number, leap: boolean, canyon: Room, sky: Room) {
    const { line, door, mouth } = this.world.peak,
      out = V(Math.cos(DOOR.a), 0, Math.sin(DOOR.a)),
      gate = line[door],
      room: Room = (x, y, z) => (y > this.world.lid - 4 ? 99 : canyon(x, y, z)),
      a = Math.atan2(from.z - PEAK.z, from.x - PEAK.x),
      R = Math.hypot(from.x - PEAK.x, from.z - PEAK.z),
      near = wrapAngle(DOOR.a - a);
    let best = Infinity,
      way: THREE.Vector3[] = [];
    for (let i = 0; i < 110; i++) {
      // round the mountain the short way, or now and then the long one, and in at the door from straight in front of it
      const turn = i % 5 === 4 ? near - Math.sign(near || 1) * TAU : near,
        n = Math.max(1, Math.round(Math.abs(turn) / 0.62)),
        q0 = yaw + rand(-1, 1) * (0.3 + i * 0.012),
        d = V(Math.sin(q0), leap ? 0.6 : 0.1, Math.cos(q0));
      const c = [V().copy(from).addScaledVector(d, -24), V().copy(from), V().copy(from).addScaledVector(d, 24)];
      for (let j = 1; j <= n; j++) {
        const t = j / (n + 1),
          q = a + turn * t,
          r = lerp(Math.max(R, 150), 205, t) + rand(-34, 34);
        c.push(V(PEAK.x + Math.cos(q) * r, lerp(from.y, -92, t) + rand(-14, 14), PEAK.z + Math.sin(q) * r));
        c[c.length - 1].y = clamp(c[c.length - 1].y, CFG.lavaY + 34, this.world.lid - 20);
      }
      for (const far of [96, 64, 32]) c.push(V().copy(gate).addScaledVector(out, far).setY(gate.y + far * 0.05));
      const cost = judge(c, room, best);
      if (cost >= best) continue;
      best = cost;
      way = c;
    }
    for (let i = door; i <= mouth; i += 4) way.push(line[i].clone());
    // out of the crater straight up, and over to wherever the sky is most open
    const top = V(PEAK.x, 0, PEAK.z);
    way.push(V(top.x, 16, top.z), V(top.x, 36, top.z));
    let open = -Infinity,
      last: THREE.Vector3[] = [];
    for (let i = 0; i < 24; i++) {
      const q = (i / 24) * TAU,
        x = Math.cos(q),
        z = Math.sin(q),
        put = (r: number, y: number, on: number) => V(top.x + x * r - z * on, y, top.z + z * r + x * on),
        c = [put(5, 58, 0), put(20, 82, 0), put(48, 100, 0), put(84, 108, 4), put(124, 110, 16), put(162, 110, 38), put(192, 109, 72), put(208, 108, 112)];
      let least = 40;
      for (let k = 1; k < c.length; k++) for (const t of [0, 0.5]) least = Math.min(least, sky(lerp(c[k - 1].x, c[k].x, t), lerp(c[k - 1].y, c[k].y, t), lerp(c[k - 1].z, c[k].z, t)));
      if (least <= open) continue;
      open = least;
      last = c;
    }
    way.push(...last);
    this.course.lay(way);
    const find = (p: THREE.Vector3) => {
      let s = 0,
        d = Infinity;
      for (let q = 0; q < this.course.long; q += MARK) {
        const e = this.course.at(q, _u).distanceTo(p);
        if (e < d) ((d = e), (s = q));
      }
      return s;
    };
    this.door = find(gate);
    this.mouth = find(line[mouth]);
    this.turns();
  }
  /** Carries its back along the course without a twist, since on the way straight up no side of it is the upper one; then evens out what
      that leaves over once it is out, and adds the spin. */
  private turns() {
    const { course: c, ups } = this;
    this.start = Math.max(0, this.door - BEFORE);
    const n = Math.ceil((this.mouth + AFTER - this.start) / MARK),
      up = V(0, 1, 0);
    ups.length = 0;
    for (let i = 0; i <= n; i++) {
      c.way(this.start + i * MARK, _w);
      up.addScaledVector(_w, -up.dot(_w)).normalize();
      ups.push(up.clone());
    }
    const level = _u.copy(UP).addScaledVector(_w, -_w.y).normalize(),
      over = Math.atan2(_w.dot(V().crossVectors(up, level)), up.dot(level));
    ups.forEach((q, i) => {
      const s = this.start + i * MARK,
        spin = smooth(this.door - 40, this.mouth - 30, s) + smooth(this.mouth - 30, this.mouth + 74, s);
      q.applyAxisAngle(c.way(s, _w), over * smooth(this.mouth, this.mouth + 120, s) + TAU * spin);
    });
  }
  /** Where a point this far behind its chest is, and how it is turned there. */
  readonly rail = (back: number, at: THREE.Vector3, turn: THREE.Quaternion) => {
    const s = this.course.s - back,
      q = clamp((s - this.start) / MARK, 0, this.ups.length - 1.001),
      i = q | 0;
    this.course.at(s, at);
    this.course.way(s, _w);
    _u.copy(this.ups[i]).lerp(this.ups[i + 1], q - i);
    basis(_w, _u, turn);
  };
  /** How firmly it is held to the line: 1 from before the door until all of it is out. */
  get held() {
    const { s } = this.course;
    return smooth(this.door - 100, this.door - 44, s) * smooth(this.mouth + 150, this.mouth + 84, s);
  }
  /** How far its arms and wings are laid back. */
  get sleek() {
    const { s } = this.course;
    return smooth(this.door - 150, this.door - 96, s) * smooth(this.mouth + 62, this.mouth + 26, s);
  }
  get pace() {
    const { s } = this.course;
    return s < this.door - 112 ? PACE[0] : s < this.mouth + 34 ? PACE[1] : PACE[2];
  }
  /** Near enough to the door for that to go: its head is 35 m ahead of its chest, and the slabs have to be out of its way. */
  get close() {
    return this.course.s > this.door - 122;
  }
  /** Its hips are through the door. */
  get in() {
    return this.course.s > this.door + 20;
  }
  /** Its chest is out of the crater. */
  get out() {
    return this.course.s > this.mouth + 4;
  }
}
