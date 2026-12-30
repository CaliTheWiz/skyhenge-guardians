/* SKYHENGE GUARDIANS / belly.ts
   Inside the Void Whale. It is larger in there than it can be: a hall of ribs that runs down to its heart, dark, and lit by the stars it has eaten. All of it breathes.
   A squeeze runs down the hall in front of the ship or behind it, ribs and all, and the void has spun its webs between them with one hole in each. Three times the hall opens into a nest
   where what spins them lives, and there the web on the far side has no hole: crystals hold it, and it tears once they are gone. At the end of the hall is the room with the heart
   (heart.ts), and over that the way out (shaft.ts). */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded, smooth } from './config';
import { Crowned } from './crowned';
import { GL_CLENCH, GL_LIGHT, Gut, HEART, ROOM, UP, bone, flesh, flows, rib, wall } from './gut';
import { BEATS, Chamber } from './heart';
import { Mends } from './mends';
import { OUT, Shaft } from './shaft';
import { Spindles } from './spindles';
import { TIME } from './textures';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { In } from './gut';
import type { Making } from './making';
import type { SandMark } from './types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The nests, by how far down the hall the middle of each is, and what is in them: the crystals in the gate behind each, as far off its middle as that, and how many spindles. */
const NESTS = [
  { s: 440, gems: [[-25, 9], [23, -12]], spindles: 2 },
  { s: 960, gems: [[-6, 27], [15, -24]], spindles: 3 },
  { s: 1480, gems: [[-28, -12], [27, -10], [1, 27]], spindles: 4 },
] as const;
const nest = (s: number) => NESTS.reduce((a, q) => a + Math.exp(-(((s - q.s) / 88) ** 2)), 0);
const GL_NEST = `float nest(float s){ return ${NESTS.map(q => `exp(-pow((s - ${q.s.toFixed(1)}) / 88., 2.))`).join(' + ')}; }`;
/** How wide the hall is at rest. */
const wide = (s: number): number => 62 + 26 * smooth(70, -40, s) + 58 * nest(s) + 20 * smooth(HALL - 90, HALL + 20, s);
const line = [V(0, 0, 60), V(0, 0, -60), V(46, -34, -300), V(-74, -6, -580), V(34, 58, -860), V(-10, 26, -1130), V(60, -40, -1400), V(-30, -10, -1640), V(0, 20, -1850)].map(p => p.add(V(0, 9000, 6000)));
/** How finely it is measured, how long it is, and what is where along it. */
const N = 360,
  hall = new Gut(line, N, s => wide(s)),
  { long: LONG, spots, step: STEP } = hall,
  HALL = LONG - 130, // from here on it opens into the room
  RIBS = 27,
  EVERY = (HALL - 40) / RIBS,
  /** From the middle of a nest to the gate behind it. */
  GATE = 165;
/** Rings that mend a ship: off the heart that way. */
const RINGS = [V(250, 40, -70), V(-215, -60, 150), V(-60, 90, -270)];
/** Breath: seconds from one squeeze to the next, how fast it runs down the hall, and how much of the room it takes. */
const BREATH = { every: 3.4, pace: 150, takes: 0.5 } as const,
  HURTS = { rib: 8, web: 14 } as const,
  HP = 14,
  /** Where each crystal of the hall is: which gate, and where in that. */
  GEMS = NESTS.flatMap((q, gate) => q.gems.map(([x, y]) => ({ gate, x, y }))),
  /** What the bar over the fight counts. */
  ALL = GEMS.length + BEATS;
const squeeze = (s: number, t: number) => BREATH.takes * Math.max(0, Math.sin(((t - s / BREATH.pace) / BREATH.every) * TAU)) ** 3 * smooth(-20, 120, s) * smooth(HALL + 10, HALL - 70, s) * (1 - 0.8 * Math.min(1, nest(s)));
const GL_SQUEEZE = /* glsl */ `
  uniform float uBreath; ${GL_NEST}
  float squeeze(float s){ return ${BREATH.takes.toFixed(2)} * pow(max(0., sin((uBreath - s / ${BREATH.pace.toFixed(1)}) / ${BREATH.every.toFixed(2)} * ${TAU.toFixed(5)})), 3.) * smoothstep(-20., 120., s) * smoothstep(${(HALL + 10).toFixed(1)}, ${(HALL - 70).toFixed(1)}, s) * (1. - .8 * min(1., nest(s))); }
`;

interface Web {
  readonly mesh: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  readonly s: number;
  readonly hole: THREE.Vector2;
  /** The nest it shuts, or -1 for one with a way through. */
  readonly gate: number;
  torn: number;
  /** Seconds since something ran into it. */
  rung: number;
}
export interface Lamp {
  readonly at: THREE.Vector3;
  readonly home: THREE.Vector3;
  out: number;
}

export class Belly {
  readonly root = new THREE.Group();
  readonly marks: SandMark[];
  on = false;
  /** How far down the hall the ship is. */
  s = 0;
  /** It has got as far as the heart. */
  deep = false;
  readonly chamber: Chamber;
  readonly shaft: Shaft;
  readonly spindles: Spindles;
  /** The rings that mend a ship, out by the walls of the room. */
  readonly mends: Mends;
  private t = 0;
  private beat = 0;
  private readonly own = flows();
  private readonly ribs: THREE.InstancedMesh;
  private readonly webs: Web[];
  private readonly gems: Crowned;
  /** The crystals that hold the gates. */
  private readonly held: SandMark[];
  /** The nests that have woken, one bit each. */
  private woken = 0;
  private readonly at: In = { i: 0, s: 0, x: 0, y: 0, r: 0 };
  private readonly near: In = { i: 0, s: 0, x: 0, y: 0, r: 0 };
  /** Stars it has eaten, to fly through. */
  readonly lamps: Lamp[] = [];
  private readonly lampAt: THREE.InstancedBufferAttribute;
  /** Black: what is over the picture on the way in. */
  private readonly shade: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  onHurt: (way: THREE.Vector3, much: number) => void = () => {};
  onStar: (at: THREE.Vector3) => void = () => {};
  /** A crystal goes, with so many left in the hall or on the heart. */
  onBreak: (at: THREE.Vector3, left: number, heart: boolean) => void = () => {};
  /** A gate has torn. */
  onGate: (at: THREE.Vector3) => void = () => {};
  /** The heart beats, with the room shutting a little more each time. */
  onClench: (k: number) => void = () => {};

  constructor(private readonly audio: AudioEngine) {
    this.root.visible = false;
    const { own } = this,
      skin = hall.skin(
        56,
        // between the ribs it bulges, it is pleated all the way along, and it opens out into the room
        (s, a) => wide(s) * (1 + 0.07 * Math.sin(a * 9 + Math.sin(s * 0.013) * 2) + 0.05 * Math.sin(a * 4 - s * 0.021)) + 7 * Math.abs(Math.sin(((s - 40) / EVERY) * Math.PI)) + 4 + 46 * smooth(LONG - 42, LONG - 4, s),
      ),
      tube = new THREE.Mesh(skin.build(), flesh(own, `${GL_SQUEEZE} ${GL_CLENCH} vec3 press(out float k){ k = max(squeeze(aOwn.x), uClench * .96 * smoothstep(${(LONG - 160).toFixed(1)}, ${(LONG - 60).toFixed(1)}, aOwn.x)); return clench(mix(position, aMid, k), uTime); }`)),
      bones = bone(own);
    this.ribs = new THREE.InstancedMesh(rib(1), bones, RIBS);
    const great = new THREE.InstancedMesh(rib(0.2), bones, 15);
    this.chamber = new Chamber(own, audio, spots[N].p.clone().sub(HEART.at).normalize());
    this.shaft = new Shaft(own);
    this.spindles = new Spindles(this.root, audio);
    this.mends = new Mends(this.root, RINGS.length);
    // each is flown through by whoever goes round the heart
    RINGS.forEach((at, i) => this.mends.put(i, _x.copy(at).add(HEART.at), _q.setFromUnitVectors(_y.set(0, 0, 1), _z.set(-at.z, 0, at.x).normalize())));
    this.root.add(tube, this.ribs, great, this.chamber.root, this.shaft.root);
    for (const o of [tube, this.ribs, great]) o.frustumCulled = false;
    // the great ribs of the room, round the way to the middle like the staves of a barrel
    const m = new THREE.Matrix4(),
      q = new THREE.Quaternion();
    for (let i = 0; i < 15; i++) great.setMatrixAt(i, m.compose(HEART.at, q.setFromEuler(new THREE.Euler(0, Math.PI * (0.5 + (i + 1.5) / 17), 0)), V(ROOM * 0.99, ROOM * 0.99, ROOM * 0.99)));
    const r = seeded(19),
      put = (s: number, hole: THREE.Vector2, gate: number, i: number): Web => {
        const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), webMaterial(own, hole, i, gate >= 0));
        mesh.frustumCulled = false;
        mesh.renderOrder = 3;
        this.root.add(mesh);
        return { mesh, s, hole, gate, torn: 0, rung: 9 };
      };
    this.webs = [
      ...[1, 3, 9, 11, 17, 19].map((k, i) => {
        const a = [0.6, 2.6, 4.4, 1.5, 5.6, 3.4][i];
        return put(40 + (k + 0.5) * EVERY, new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(17 + 10 * r()), -1, i);
      }),
      ...NESTS.map((n, i) => put(n.s + GATE, new THREE.Vector2(), i, 7 + i)),
    ].sort((a, b) => a.s - b.s);
    // the way through is marked by stars that have been caught on their way down: from one hole to the next
    const holes = [{ s: 20, x: 0, y: 0 }, ...this.webs.map(w => ({ s: w.s, x: w.hole.x, y: w.hole.y })), { s: HALL + 30, x: 0, y: 0 }];
    for (let i = 0; i + 1 < holes.length; i++) {
      const [a, b] = [holes[i], holes[i + 1]],
        many = Math.round((b.s - a.s) / 42);
      for (let k = 0; k < many; k++) {
        const f = (k + 0.5) / many,
          at = hall.spot(lerp(a.s, b.s, f), lerp(a.x, b.x, smooth(0, 1, f)), lerp(a.y, b.y, smooth(0, 1, f)), V());
        this.lamps.push({ at, home: at.clone(), out: 0 });
      }
    }
    const loose = 210,
      stars = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry),
      where = new Float32Array((this.lamps.length + loose) * 4);
    this.lamps.forEach((l, i) => where.set([l.at.x, l.at.y, l.at.z, 6.5], i * 4));
    for (let i = 0; i < loose; i++) {
      const p = V(),
        a = r() * TAU;
      if (i < 90) {
        const s = r() * HALL;
        hall.spot(s, Math.cos(a) * wide(s) * (0.55 + 0.35 * r()), Math.sin(a) * wide(s) * (0.55 + 0.35 * r()), p);
      } else p.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(ROOM * (0.4 + 0.55 * r())).add(HEART.at);
      where.set([p.x, p.y, p.z, -(1.2 + 4 * r() ** 3)], (this.lamps.length + i) * 4);
    }
    this.lampAt = new THREE.InstancedBufferAttribute(where, 4);
    stars.setAttribute('aAt', this.lampAt);
    stars.instanceCount = this.lamps.length + loose;
    const sky = new THREE.Mesh(stars, starMaterial());
    sky.frustumCulled = false;
    sky.renderOrder = 5;
    this.root.add(sky);
    this.gems = new Crowned(this.root, GEMS.length);
    this.held = GEMS.map(() => ({ kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: 13 * 13, alive: false, sh: 0, hp: 0, hit: 0 }));
    this.marks = [...this.held, ...this.chamber.marks, ...this.spindles.marks];
    this.shade = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector4(0, 0, 0, 1) } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec4 uC; void main(){ gl_FragColor = uC; }' }),
    );
    this.shade.frustumCulled = false;
    this.shade.renderOrder = 99;
    this.root.add(this.shade);
    this.chamber.onHurt = (way, much) => this.onHurt(way, much);
    this.spindles.onHurt = (way, much) => this.onHurt(way, much);
    this.spindles.keep = p => this.keep(p);
    this.chamber.onBreak = (at, left) => {
      this.onBreak(at, left, true);
      // every third one brings what lives in the walls down on whoever broke it
      if (left && left % 3 === 0) this.swarm(left > 3 ? 5 : 7);
    };
  }
  /** What takes a while to build. */
  raise(): Making<void> {
    return this.chamber.raise();
  }

  /* ---- what goes on in there ---- */
  /** In at the top of the hall, or behind the last gate that was opened. `broken` is which crystals of the hall are gone. */
  enter(s: PlayerSkiff, broken: readonly number[] = []) {
    this.on = this.root.visible = true;
    this.t = this.beat = 0;
    this.deep = false;
    this.woken = 0;
    this.own.uFree.value = this.own.uClench.value = 0;
    this.held.forEach((m, i) => {
      const gone = broken.includes(i);
      Object.assign(m, { hp: gone ? 0 : HP, hit: 0, alive: !gone });
    });
    for (const w of this.webs) {
      w.torn = w.gate >= 0 && this.open(w.gate) ? 9 : 0;
      w.rung = 9;
    }
    for (const l of this.lamps) l.out = 0;
    this.spindles.begin();
    this.mends.begin();
    this.chamber.begin();
    this.shaft.begin();
    this.again(s);
    this.update(0, s, false);
  }
  /** Back in, as far down as the last gate that is open, or before the heart. Returns which way that is. */
  again(s: PlayerSkiff) {
    this.spindles.begin();
    const last = this.webs.filter(w => w.gate >= 0 && this.open(w.gate)).pop();
    this.woken = last ? (1 << (last.gate + 1)) - 1 : 0;
    this.s = this.deep ? LONG : last ? last.s + 24 : 24;
    if (this.deep) s.pos.copy(spots[N].p).addScaledVector(spots[N].t, 26);
    else hall.spot(this.s, 0, 0, s.pos);
    s.mark.copy(s.pos);
    hall.find(s.pos, this.s, this.at);
    return hall.at(this.s + 30).t;
  }
  leave() {
    this.on = this.root.visible = false;
    for (const m of this.marks) m.alive = false;
    this.spindles.begin();
  }
  private open(gate: number) {
    return this.held.every((m, i) => GEMS[i].gate !== gate || m.hp <= 0);
  }
  /** Which crystals of the hall are gone. */
  get broken() {
    return this.held.flatMap((m, i) => (m.hp > 0 ? [] : [i]));
  }
  get free() {
    return this.chamber.free;
  }
  get left() {
    return this.held.filter(m => m.hp > 0).length + this.chamber.left;
  }
  readonly of = ALL;
  get health() {
    return (this.held.reduce((a, m) => a + Math.max(0, m.hp), 0) / HP + this.chamber.health * BEATS) / ALL;
  }
  /** Keeps the lens off the walls. */
  lens(at: THREE.Vector3) {
    if (this.shaft.riding) {
      const { gut } = this.shaft,
        q = gut.find(at, this.shaft.at.s, this.near),
        room = gut.wide(q.s) * 0.86;
      if (q.r > room) at.addScaledVector(gut.at(q.s).x, q.x * (room / q.r - 1)).addScaledVector(gut.at(q.s).y, q.y * (room / q.r - 1));
      return;
    }
    if (this.deep || this.s >= HALL - 30) {
      const over = this.chamber.over(at);
      _x.subVectors(at, HEART.at);
      const d = _x.length();
      if (over < 6) at.addScaledVector(_x, (6 - over) / d);
      const most = wall(_x.divideScalar(d), this.own.uClench.value) - 14;
      if (d > most && _x.dot(spots[N].t) > -0.97 && _x.dot(UP) < 0.985) at.addScaledVector(_x, most - d);
      return;
    }
    const q = hall.find(at, this.s, this.near),
      room = wide(q.s) * (1 - squeeze(q.s, this.t)) - 5;
    if (q.r > room) at.addScaledVector(spots[q.i].x, q.x * (room / q.r - 1)).addScaledVector(spots[q.i].y, q.y * (room / q.r - 1));
  }
  /** And whatever flies about in there. */
  private keep(p: THREE.Vector3) {
    if (this.deep) {
      for (let i = 0; i < 2; i++) {
        const by = this.chamber.touch(p, 12, _k);
        if (by > 0) p.addScaledVector(_k, by);
      }
      return;
    }
    const q = hall.find(p, this.s, this.near),
      room = wide(q.s) * (1 - squeeze(q.s, this.t)) - 15;
    if (q.r > room) p.addScaledVector(spots[q.i].x, q.x * (room / q.r - 1)).addScaledVector(spots[q.i].y, q.y * (room / q.r - 1));
  }
  hurt(c: SandMark, dmg: number) {
    const i = this.held.indexOf(c);
    if (i < 0) return this.chamber.hurt(c, dmg);
    if (!c.alive) return false;
    c.hp -= dmg;
    c.hit = 1;
    if (c.hp > 0) return false;
    c.alive = false;
    this.onBreak(c.pos, this.left, false);
    const { gate } = GEMS[i],
      web = this.webs.find(w => w.gate === gate);
    if (web && this.open(gate)) {
      web.torn = 1e-3;
      this.audio.rend();
      this.onGate(spots[Math.round(web.s / STEP)].p);
    }
    return true;
  }
  /** So many of them come out of the walls round the ship. */
  private swarm(n: number) {
    _x.copy(_ship).sub(HEART.at).normalize();
    this.spindles.send(
      Array.from({ length: n }, (_, i) => {
        const p = V().copy(_x).applyAxisAngle(_y.set(0.3, 1, 0.1).normalize(), (i >> 1) * 1.3 - 1.2 + (i % 2) * 0.16);
        return p.multiplyScalar(ROOM - 40).add(HEART.at);
      }),
    );
  }
  update(dt: number, ship: PlayerSkiff, playing: boolean) {
    this.t += dt;
    const { own, t, chamber } = this,
      p = ship.pos,
      flying = playing && !ship.dead;
    _ship.copy(p);
    own.uBreath.value = t;
    own.uShip.value.copy(p);
    // the room is wider than the hall and can be seen across
    const inside = this.deep ? 1 : smooth(HALL - 260, LONG, this.s);
    own.uFar.value = lerp(400, 620, inside);
    own.uReach.value = lerp(480, 420, inside);
    // the heart beats twice and rests, faster as it comes free, and then once for every time the room shuts
    const { free } = chamber,
      pace = free >= 0 ? OUT.beat : 1.5 - 0.07 * (BEATS - chamber.left),
      was = this.beat;
    this.beat += dt / pace;
    if (Math.floor(this.beat) !== Math.floor(was)) this.audio.heartbeat(clamp(1.3 - p.distanceTo(HEART.at) / 1900, 0.25, 1));
    if (free >= OUT.shut && free < OUT.shut + OUT.beats * OUT.beat && Math.floor((free - OUT.shut) / OUT.beat) !== Math.floor((free - dt - OUT.shut) / OUT.beat)) this.onClench((free - OUT.shut) / OUT.beat / OUT.beats);
    const f = this.beat % 1;
    own.uPulse.value = this.beat;
    own.uBeat.value = Math.exp(-((f - 0.06) ** 2) * 260) + 0.7 * Math.exp(-((f - 0.26) ** 2) * 200);
    own.uFree.value = free < 0 ? 0 : smooth(0, 1.6, free);
    const m = _m,
      ribs = this.ribs;
    for (let i = 0; i < RIBS; i++) {
      const s = 40 + (i + 1) * EVERY,
        k = wide(s) * (1 - squeeze(s, t)) * 0.985,
        a = hall.at(s);
      ribs.setMatrixAt(i, m.makeBasis(_x.copy(a.x).multiplyScalar(k), _y.copy(a.y).multiplyScalar(k), _z.copy(a.t).multiplyScalar(-46)).setPosition(a.p));
    }
    ribs.instanceMatrix.needsUpdate = true;
    for (const w of this.webs) {
      const k = wide(w.s) * 1.04 * (1 - squeeze(w.s, t)),
        a = hall.at(w.s),
        u = w.mesh.material.uniforms;
      w.mesh.matrixAutoUpdate = false;
      w.mesh.matrixWorldNeedsUpdate = true;
      w.mesh.matrix.makeBasis(_x.copy(a.x).multiplyScalar(k), _y.copy(a.y).multiplyScalar(k), _z.copy(a.t).negate()).setPosition(a.p);
      u.uWide.value = k;
      w.rung += dt;
      if (w.torn) w.torn += dt;
      u.uTorn.value = w.torn;
      u.uRung.value = Math.exp(-w.rung * 3);
      w.mesh.visible = w.torn < 1.4;
      if (w.gate < 0) continue;
      // what holds it: drawn a little before it, on the side a ship comes from
      this.held.forEach((c, i) => {
        if (GEMS[i].gate !== w.gate) return;
        const q = k / 1.04 / wide(w.s);
        c.pos.copy(a.p).addScaledVector(a.x, GEMS[i].x * q).addScaledVector(a.y, GEMS[i].y * q).addScaledVector(a.t, -5);
        c.hit = Math.max(0, c.hit - dt * 5);
        if (c.hp > 0) this.gems.show(i, dt, c.pos, _q.setFromUnitVectors(_y.set(0, 1, 0), _z.copy(a.t).negate()), 3.3, c.hp / HP, c.hit);
        else this.gems.hide(i);
      });
    }
    this.lamps.forEach((l, i) => {
      l.out = Math.max(0, l.out - dt);
      l.at.copy(l.home).addScaledVector(_y.set(0, 1, 0), Math.sin(t * 1.3 + i) * 1.6);
      this.lampAt.setXYZW(i, l.at.x, l.at.y, l.at.z, l.out ? 0 : 6.5);
    });
    this.lampAt.needsUpdate = true;
    this.shaft.update(dt, free);
    chamber.update(dt, this.deep && flying ? ship : null, t);
    this.spindles.update(dt, ship, playing && free < 0);
    this.mends.update(dt, inside > 0 && free < OUT.shut, flying ? ship : null);
    const dark = smooth(0.9, 0.1, t);
    this.shade.material.uniforms.uC.value.set(0, 0, 0, dark);
    this.shade.visible = dark > 0;
    if (!flying || this.shaft.riding || free > OUT.takes) return; // it is driven, and goes where that takes it
    const lamp = this.lamps.find(l => !l.out && l.at.distanceToSquared(p) < 13 * 13);
    if (lamp) {
      lamp.out = 99;
      this.onStar(lamp.at);
    }
    const d = p.distanceTo(HEART.at);
    if (this.deep && d > ROOM + 6 && this.free < 0) this.deep = false;
    else if (!this.deep && this.s > HALL && d < ROOM - 30) this.deep = true;
    if (!this.deep) return this.down(ship);
    this.s = LONG;
    const by = chamber.touch(p, 6, _k);
    if (by > 0) this.slide(ship, _k, by);
    for (const c of chamber.marks) {
      const e = c.hp > 0 ? _y.subVectors(p, c.pos).length() : 99;
      if (e < 17) this.slide(ship, _y.divideScalar(e || 1), 17 - e);
    }
  }
  private down(ship: PlayerSkiff) {
    const from = this.s,
      { s, x, y, r, i } = hall.find(ship.pos, from, this.at),
      a = spots[i];
    this.s = s;
    NESTS.forEach((n, k) => {
      if (s < n.s - 215 || s > n.s + 150 || this.woken & (1 << k)) return;
      this.woken |= 1 << k;
      this.spindles.send(
        Array.from({ length: n.spindles }, (_, j) => {
          const b = (j / n.spindles) * TAU + k;
          return hall.spot(n.s + 60, Math.cos(b) * wide(n.s) * 0.8, Math.sin(b) * wide(n.s) * 0.8, V());
        }),
      );
    });
    const pinch = 1 - squeeze(s, this.t),
      off = _x.copy(a.x).multiplyScalar(-x / (r || 1)).addScaledVector(a.y, -y / (r || 1)),
      // a rib stands out from the wall
      k = (s - 40) / EVERY,
      nearRib = Math.abs(k - Math.round(k)) * EVERY < 5 && k > 0.5 && k < RIBS + 0.5,
      room = wide(s) * pinch - (nearRib ? 9 : 3) + 46 * smooth(LONG - 42, LONG - 4, s);
    if (r > room) {
      if (nearRib && ship.vel.dot(off) < -14 && !ship.phased) this.onHurt(off, HURTS.rib);
      this.slide(ship, off, r - room);
    }
    if (s < 12) this.slide(ship, a.t, 12 - s);
    for (const w of this.webs) {
      if (w.torn) continue;
      if (w.gate >= 0) {
        // it gives a little, and throws back whoever flies into it
        if (s < w.s - 7 || from > w.s + 20) continue;
        if (w.rung > 0.4) this.audio.twang(ship.pos.x, ship.pos.z);
        w.rung = 0;
        ship.pos.addScaledVector(a.t, w.s - 7 - s);
        const into = ship.vel.dot(a.t);
        if (into > 0) ship.vel.addScaledVector(a.t, -into * 1.6);
        this.s = w.s - 7;
      } else if (from < w.s && s >= w.s) {
        const at = w.mesh.material.uniforms.uWide.value / wide(w.s);
        if (Math.hypot(x - w.hole.x * at, y - w.hole.y * at) < HOLE * Math.max(0.62, at) + 1.5) this.audio.pierce();
        else {
          w.torn = 1e-3;
          this.audio.rend();
          if (!ship.phased) this.onHurt(_y.copy(a.t).negate(), HURTS.web);
        }
      }
    }
  }
  /** Off a wall without losing any speed. */
  private slide(ship: PlayerSkiff, off: THREE.Vector3, by: number) {
    ship.pos.addScaledVector(off, by);
    const into = -ship.vel.dot(off),
      speed = ship.vel.length();
    if (into > 0) ship.vel.addScaledVector(off, into + 1).setLength(speed * 0.995);
  }
}
const _x = V(),
  _y = V(),
  _z = V(),
  _k = V(),
  _ship = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
/** How wide the hole in a web is, from its middle. */
const HOLE = 19;

/** The void's web across the hall: black strands drawn tight round one hole, or round nothing at all if it is `sealed`, with light along every one of them. */
const webMaterial = (own: Record<string, THREE.IUniform>, hole: THREE.Vector2, seed: number, sealed: boolean) =>
  new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: { ...own, uHole: { value: hole }, uWide: { value: 1 }, uTorn: { value: 0 }, uRung: { value: 0 } },
    vertexShader: 'varying vec2 v; varying vec3 vW; uniform float uWide; void main(){ v = position.xy * uWide; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 v; varying vec3 vW; uniform vec2 uHole; uniform float uWide, uTorn, uRung; ${GL_LIGHT}
      void main(){
        vec2 q = v - uHole * min(1., uWide / 60.); float a = atan(q.y, q.x), n = texture2D(uFolds, vec2(a * .8 + ${(seed * 0.37).toFixed(2)}, .3)).g, r = length(q), R = ${sealed ? 'uTorn * 130. - 6.' : `${HOLE.toFixed(1)} * max(.62, min(1., uWide / 60.)) + 1.5 + (n - .4) * 3. + uTorn * 90.`};
        float gone = r - R; if (gone < 0.) discard;
        float ray = abs(fract(a * 4.775 + sin(r * .06) * .25) - .5) * r * 1.3, sag = fract(a * 4.775 + sin(r * .06) * .25) - .5, ring = abs(fract(pow(r, .72) * .42 + sag * sag * 1.1) - .5) * 9., w = fwidth(r) * 1.5;
        float strand = max(smoothstep(1.1 + w, .35, ray), smoothstep(.8 + w, .2, ring)), film = texture2D(uFolds, v * .02 + uTime * .01).g;
        float edge = smoothstep(2.6 + w, .0, gone), glint = max(edge, strand * (${sealed ? '.42' : '.18'} + .5 * smoothstep(.5, .7, film) + uRung * (.7 + .5 * sin(r * .5 - uTime * 40.))));
        vec3 o = vec3(.012, .006, .024) + mix(vec3(.75, .16, 1.5), vec3(3.6, 2.1, .8), edge) * glint;
        gl_FragColor = vec4(deep(o, vW), max(strand, max(edge, .72 + .2 * film)) * smoothstep(1.3, .2, uTorn));
      }`,
  });
/** Stars: those that lead the way have a ring round them, and the rest only drift. */
const starMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME },
    vertexShader: 'attribute vec4 aAt; varying vec2 v; varying float vLead, vNear; void main(){ v = position.xy; vLead = step(0., aAt.w); vec4 m = viewMatrix * vec4(aAt.xyz, 1.); float far = -m.z; vNear = smoothstep(8., 34., far); m.xy += position.xy * abs(aAt.w) * clamp(far / 260., 1., 2.2); gl_Position = projectionMatrix * m; }',
    fragmentShader: 'varying vec2 v; varying float vLead, vNear; uniform float uTime; void main(){ float r = length(v); if (r > 1.) discard; float a = abs(v.x) + abs(v.y), k = exp(-a * a * 26.) * 3.5 + vLead * smoothstep(.05, .0, abs(r - .62 - .05 * sin(uTime * 4.))) * .9 + exp(-r * 5.) * .4 * (1. - r); gl_FragColor = vec4(vec3(1.7, 1.05, .38) * k * vNear, 1.); }',
  });
