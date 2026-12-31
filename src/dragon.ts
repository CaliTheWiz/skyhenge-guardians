/* SKYHENGE GUARDIANS / dragon.ts
   How the Sky Dragon's body moves. keeper.ts says where its chest is going, how it is turned, what it looks at and what it
   is up to (`Drive`); this file works out the whole animal from that, every frame, on one skeleton:

     chest   goes where it is told. Everything else hangs from it, so it can't be folded up by the way it came
     hips    follow the chest's turns a moment later, so the back bends into a turn; on rock they go where the feet are
     neck    an S from the chest to wherever the head is looking, which the head reaches first and the neck after it
     tail    each length of it chases the one before on a spring, trails in the air it moves through, sags, and lies on rock.
             No joint bends far, so all of them together can never close a loop
     wings   one stroke that runs out from the shoulder: each joint, and then each finger, answers a little after the last. They
             carry it: each stroke down throws the chest up, it drops while they come up again, and flying along it strokes until
             it is over its line and then sinks on open wings until it has to work again
     legs    held as the moment asks in the air; on rock each foot stays where it was put down until the body has gone past
     claws   every toe bends in three places on a spring of its own, so a paw opens and closes finger after finger
     face    eyes that find you before the head does, lids, a brow, a lip that lifts off the teeth, and a jaw that breathes

   Nothing is played back. There are no poses to snap between, only things to aim for, and everything aims through a spring. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, smooth } from './config';
import { TIME } from './textures';
import { BONES, CROWN, DIGITS, FACE, FINGERS, FRILL, FRILL_ANGLE, HIDE, KNUCKLES, LAMPS, NECK, REST, TAIL, TAIL_BLADE, TOES, build, dragonSkin, sides } from './dragonskin';
import { Drift, Spring, pull, swing } from './follow';
import { Shackles } from './shackles';
import { sees, shades } from './sight';
import type { LegBones, WingBones } from './dragonskin';
import type { Swing } from './follow';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion(),
  _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _e = V(),
  _n = V(),
  _x = V(),
  _y = V(),
  _z = V(),
  _q = Q(),
  _r = Q(),
  _s = Q(),
  _eu = new THREE.Euler(0, 0, 0, 'YXZ'),
  _m = new THREE.Matrix4(),
  X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1);
/** A turn from how far round, how far up and how far over to its left something points. */
export const turned = (yaw: number, up: number, over: number, out: THREE.Quaternion) => out.setFromEuler(_eu.set(-up, yaw, -over, 'YXZ'));
/** The turn that carries a line and the side of it that faces up from one pair of directions to another. */
export const basis = (d: THREE.Vector3, up: THREE.Vector3, out: THREE.Quaternion) => {
  _z.copy(d).normalize();
  _x.crossVectors(up, _z);
  if (_x.lengthSq() < 1e-8) _x.crossVectors(X, _z);
  _x.normalize();
  _y.crossVectors(_z, _x);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
};

/** Further than any of it can be from its chest: every joint laid out straight, and the blades and wingtips past the last. */
const SPAN = Math.max(...REST.map(p => p.length())) + 14;

/* The stroke. It turns like a wheel: wings at the top at a quarter turn, at the bottom at three, and level on the way up at none, which is where they stop
   to glide. */
/** How much of the way down is quicker than the way up, and by how much of a turn it is quickest before halfway. */
const HURRY = 0.32,
  EARLY = 0.5,
  /** How hard the air holds the wings at each moment of it, and how hard on the whole: what is over lifts, what is under lets it drop. */
  bite = (beat: number) => Math.max(0, -Math.cos(beat)),
  BITE = (() => {
    let sum = 0,
      time = 0;
    for (let b = 0; b < TAU; b += TAU / 256) {
      const t = 1 / (1 - HURRY * Math.cos(b + EARLY));
      sum += bite(b) * t;
      time += t;
    }
    return sum / time;
  })(),
  /** Flying along: how high over its line it works itself, how far under it sinks before it works again, and how many strokes it takes at least. */
  OVER = 2,
  UNDER = -2.6,
  BOUT = 3;

/** What its legs are doing when they aren't on rock. */
export type Legs = 'trail' | 'hang' | 'reach' | 'strike' | 'tuck' | 'limp' | 'dart';
/** Where each foot is held, from its shoulder or hip: out to the side, up, and forward; and which way the last bone of the hind leg points. */
const HELD_LEGS: Record<Legs, { fore: readonly [number, number, number]; hind: readonly [number, number, number]; hock: readonly [number, number, number]; curl: number }> = {
  trail: { fore: [0.6, -6.5, -6.5], hind: [1.6, -10.5, -12], hock: [0, -0.86, -0.5], curl: 1 },
  hang: { fore: [1.6, -9.5, 6.5], hind: [2.4, -16.5, 1], hock: [0, -0.8, 0.55], curl: 0.45 },
  reach: { fore: [2.4, -11.5, 9], hind: [3, -15, 9.5], hock: [0, -0.35, 0.95], curl: -0.35 },
  strike: { fore: [2.6, -7, 13.5], hind: [2.4, -12, 12], hock: [0, 0.1, 1], curl: -0.5 },
  tuck: { fore: [0.4, -5.2, -4.5], hind: [0.8, -8, -11], hock: [0, -0.55, -0.83], curl: 1.1 },
  limp: { fore: [0.8, -15, -4], hind: [1, -20, -7], hock: [0, -0.8, -0.5], curl: 0.8 },
  dart: { fore: [0.2, -3.8, -15.6], hind: [0.2, -2.6, -22.4], hock: [0, 0.05, -1], curl: 1.1 },
};

/** How far each foot is stretched out from its shin in those: 0 at a right angle, as it stands, and a quarter turn in line with it. */
const POINT: Record<Legs, number> = { trail: 0.6, hang: 0.55, reach: 0.7, strike: 0.5, tuck: 0.8, limp: 0.9, dart: 1.4 };
/** How far its toes are closed, at rest, in each of those. */
const GRIP: Record<Legs, number> = { trail: 0.5, hang: 0.25, reach: -0.75, strike: -0.9, tuck: 0.95, limp: 0.25, dart: 0.95 };

/** What keeper.ts asks of the body each frame. All but the first few run from 0 to 1. */
export interface Drive {
  /** Where its chest is, how that is moving, and how it is turned. */
  readonly at: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly turn: THREE.Quaternion;
  /** The way its head should face, and how quickly it turns there. */
  readonly look: THREE.Vector3;
  lookRate: number;
  /** On rock: where its hips are carried, which way is out of the rock under its chest and under its hips, and how firmly it stands. */
  readonly hipsAt: THREE.Vector3;
  readonly out: THREE.Vector3;
  readonly outHips: THREE.Vector3;
  foot: number;
  /** In the air: 0 flying along, 1 standing on its wings in one place. */
  hover: number;
  /** How hard its wings are working, how far they are spread, and how high they are held (below 0, down). */
  effort: number;
  spread: number;
  raise: number;
  /** Wings thrown up and forward to brake. */
  flare: number;
  /** Arms, wings and frill laid back along it, slimmer than wings are folded on the ground. */
  sleek: number;
  /** A line for the whole of it to lie along, by how far behind its chest a place is, and how firmly it keeps to that. */
  rail: ((back: number, at: THREE.Vector3, turn: THREE.Quaternion) => void) | null;
  held: number;
  legs: Legs;
  /** Neck: how far it is drawn up into its S, and how far it is drawn back to strike (below 0, thrown forward). */
  arch: number;
  pull: number;
  /** How far it keeps its neck down because of the clouds just above it. */
  stoop: number;
  gape: number;
  heat: number;
  /** How far its body sinks between its legs, or gathers to spring. */
  crouch: number;
  /** How far it is lying down, as a lion does: thighs along its belly and shins folded back under them, elbows by its ribs, front paws laid out. */
  lie: number;
  /** Asleep like that: its head goes down until its chin is on the ground, and its tail comes round by this angle, to its left above 0. */
  nap: number;
  curl: number;
  /** How freely it is hanging: hurt, or out of breath. */
  limp: number;
  threat: number;
  /** Fighting: how much of its weight you see. Its wings beat faster, it drops between the strokes, and each one throws it up again. */
  heft: number;
  /** What its eyes are on, wherever its head is turned. */
  readonly eye: THREE.Vector3;
  /** Winding up to attack; and letting go, which fades by itself. */
  tense: number;
  snap: number;
  /** How freshly its crystal was hit. */
  hurt: number;
  free: boolean;
}
export const drive = (): Drive => ({
  at: V(),
  v: V(),
  turn: Q(),
  look: V(0, 0, 1),
  lookRate: 5,
  hipsAt: V(),
  out: V(0, 1, 0),
  outHips: V(0, 1, 0),
  foot: 0,
  hover: 0,
  effort: 0,
  spread: 1,
  raise: 0,
  flare: 0,
  sleek: 0,
  rail: null,
  held: 0,
  legs: 'trail',
  arch: 0.4,
  pull: 0,
  stoop: 0,
  gape: 0,
  heat: 0,
  crouch: 0,
  lie: 0,
  nap: 0,
  curl: 0,
  limp: 0,
  threat: 0,
  heft: 0,
  eye: V(0, 0, 60),
  tense: 0,
  snap: 0,
  hurt: 0,
  free: false,
});

/** One leg as it is now. */
export interface Leg extends LegBones {
  /** Its foot in the air, on a spring, from the hip in the body's own directions. */
  readonly held: Drift;
  readonly hock: Drift;
  curl: number;
  /** How far the foot is stretched out from the shin. */
  point: number;
  /** How far each toe is closed: 1 is a fist, below 0 is spread wide. */
  readonly grip: readonly Spring[];
  /** The foot itself, where it stepped from, where it is going, and which way is out of the rock under it. */
  readonly foot: THREE.Vector3;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly out: THREE.Vector3;
  /** The way out again, as the foot turns to it. */
  readonly lie: THREE.Vector3;
  /** Coming down out of the air, and not a step along the ground: it keeps its toes open for that. */
  fresh: boolean;
  /** How far through a step it is: 1 is down. And how much of the leg goes by the rock rather than by its pose in the air. */
  step: number;
  on: number;
  /** Lengths: upper, lower, and in a hind leg the third. */
  readonly long: readonly number[];
  /** How high its ankle is over the ground it stands on. */
  readonly sole: number;
}
interface Wing extends WingBones {
  /** The way each bone runs when the wing is open and when it is folded, in the chest's own directions. */
  readonly open: THREE.Vector3[];
  readonly shut: THREE.Vector3[];
  readonly sleek: THREE.Vector3[];
  readonly long: number[];
  readonly spread: Spring;
}
const STRIDE = 8.5, // how far the body goes over a foot before it steps
  CHIN = 4.4, // how high its head is over the ground it has laid it on
  STEP = 0.36, // and how long the step takes
  /** Lying down: where each foot is from its shoulder or hip, out to the side and forward; and how thick a knee or an elbow is, which rests on the ground. */
  LAID = { fore: [1.7, 7], hind: [3.6, 1.9], thick: 2.1 } as const;
/** Seconds the frill takes to open when it is set free. */
const UNFURL = 1.1;

export class Dragon {
  readonly group = new THREE.Group();
  readonly bones: THREE.Bone[];
  readonly shackles: Shackles;
  /** Where its attacks come from, and which way its face points. */
  readonly mouth = V();
  /** The leading tip of each wing. */
  readonly tips = [V(), V()] as const;
  readonly face = V(0, 0, 1);
  /** How far a point is from rock, with the way out of it. Set by the fight, which knows the canyon. Rock further off than `within`
      may be left out, which is most of the work saved. */
  rock: (p: THREE.Vector3, n: THREE.Vector3, within?: number) => number = () => 99;
  /** A foot has just been put down. */
  onStep: (l: Leg) => void = () => {};
  readonly legs: Leg[];
  private readonly meshes: THREE.SkinnedMesh[] = [];
  private readonly stone: THREE.MeshStandardMaterial;
  private readonly hips = swing();
  private readonly loin = Q();
  private readonly neck = Array.from({ length: NECK }, swing);
  /** How far its neck bends down to lay its head on the ground, and up again behind the head. */
  private bow = 0;
  private readonly skull = swing();
  private readonly tail: Swing[] = Array.from({ length: TAIL + 1 }, swing);
  private readonly wings: Wing[];
  /** Everything asked of it, eased. */
  private readonly s = {
    effort: new Spring(2.2),
    raise: new Spring(3.2, 0.9),
    flare: new Spring(5.5, 0.8),
    hover: new Spring(2.4),
    arch: new Spring(3.6, 0.9),
    pull: new Spring(6.5, 0.85),
    gape: new Spring(12, 0.8),
    crouch: new Spring(7, 0.6),
    limp: new Spring(4),
    frill: new Spring(6, 0.5),
    crown: new Spring(7, 0.45),
    crest: new Spring(4.5, 0.6),
    sleek: new Spring(9, 0.95),
  };
  /** How far through a wing beat it is, counted up so that a change of pace never makes it jump; and through its swim. */
  private beat = 0;
  private turning = 1;
  /** How much of a stroke there is in its wings: 0 while it glides. And how many it has taken since it last did. */
  private work = 0;
  private gliding = false;
  private strokes = 0;
  private swim = 0;
  private readonly hot = new THREE.Vector4();
  /** Seconds since each collar broke, and since it was set free. */
  private readonly surge = [99, 99, 99, 99];
  private freeT = 99;
  /** How far the void has got into it from each collar, the one at its neck first; and how long it is still itself for after one breaks. */
  private readonly curse = [0, 0, 0, 0, 0];
  private lucid = 0;
  private gone = 0;
  private wisp = 0;
  private blink = 3;
  private lids = 1;
  private fresh = true;
  /** How its weight is thrown about by changes of speed, which its legs feel. */
  private readonly was = V();
  private readonly heave = V();
  /** What its face is up to: a tilt of the head, where the eyes dart, and when the next of each comes. */
  private readonly tilt = new Spring(3.4, 0.75);
  private readonly brow = new Spring(7, 0.8);
  private lean = 0;
  private leanT = 1;
  private readonly dart = new THREE.Vector2();
  private dartT = 1;
  private readonly gaze = new THREE.Vector2(0.5, 0);
  private breath = 0;
  private blew = false;
  /** Moved by its own wing beats, and how fast. */
  readonly bob = V();
  private rising = 0;

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
  ) {
    this.bones = REST.map(p => {
      const b = new THREE.Bone();
      b.position.copy(p);
      this.group.add(b);
      return b;
    });
    this.group.updateMatrixWorld(true);
    const skin = dragonSkin(),
      frame = new THREE.Skeleton(this.bones);
    this.stone = skin.stone;
    for (const [g, mat] of [
      [skin.hide, skin.stone],
      [skin.web, skin.skin],
    ] as const) {
      const m = new THREE.SkinnedMesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      m.frustumCulled = false; // its reach changes with every bend
      this.group.add(m);
      m.bind(frame, new THREE.Matrix4());
      this.meshes.push(m);
    }
    scene.add(this.group);
    const gap = (a: number, b: number) => REST[a].distanceTo(REST[b]);
    this.legs = BONES.legs.map(l => {
      const [h, k, a, t] = l.joints,
        pose = HELD_LEGS.trail;
      const leg: Leg = {
        ...l,
        held: new Drift(5.5, 0.75),
        hock: new Drift(6, 0.8),
        curl: 1,
        point: POINT.trail,
        // no two answer alike, so the paw closes like a hand and not like a trap
        grip: DIGITS.map((_, d) => new Spring(8.5 + d * 1.7, 0.62)),
        foot: V(),
        from: V(),
        to: V(),
        out: V(0, 1, 0),
        lie: V(0, 1, 0),
        fresh: false,
        step: 1,
        on: 0,
        long: l.fore ? [gap(h, k), gap(k, a)] : [gap(h, k), gap(k, a), gap(a, t)],
        sole: l.fore ? 2.4 : 1.05,
      };
      leg.held.set(V(...pose[l.fore ? 'fore' : 'hind']));
      leg.hock.set(V(...pose.hock));
      return leg;
    });
    this.wings = BONES.wings.map(w => {
      const way = (a: number, b: number) => REST[b].clone().sub(REST[a]).normalize(),
        s = w.side;
      return {
        ...w,
        open: [way(w.arm[0], w.arm[1]), way(w.arm[1], w.arm[2]), ...w.fingers.map(f => way(f[0], f[1]))],
        // folded: the elbow back, the wrist forward again by the shoulder, and the fingers laid together along the flank
        shut: [V(s * 0.42, 0.5, -0.76), V(s * -0.02, 0.2, 0.98), V(s * 0.12, 0.12, -1), V(s * 0.1, 0, -1), V(s * 0.06, -0.12, -1), V(s * 0, -0.26, -1)].map(v => v.normalize()),
        // and laid right back, to go through somewhere narrow: the elbow low along the ribs, and all of it one line with the body
        sleek: [V(s * 0.12, -0.04, -1), V(s * -0.02, -0.04, 1), V(s * 0.06, -0.02, -1), V(s * 0.03, -0.06, -1), V(s * 0, -0.1, -1), V(s * -0.04, -0.14, -1)].map(v => v.normalize()),
        long: [gap(w.arm[0], w.arm[1]), gap(w.arm[1], w.arm[2]), ...w.fingers.map(f => gap(f[0], f[1]))],
        spread: new Spring(3.4, 0.85, 1),
      };
    });
    this.shackles = new Shackles(scene, fx, this);
    this.show(false);
  }
  /** How hard its wings drive it on at this moment: up to 1 halfway down, -1 halfway up, and a little under nothing in a glide. */
  get drive() {
    return -Math.cos(this.beat) * this.work - (this.gliding ? 0.4 * (1 - this.work) : 0);
  }
  /** Which way its head is turned. */
  get skullTurn() {
    return this.bones[BONES.head].quaternion;
  }
  /** It is drawn only where it can be seen or throws a shadow. Nothing on it reaches further than this from its chest. */
  hide() {
    const c = this.group.visible && this.bones[0].getWorldPosition(this.mid),
      on = c && (sees(c, SPAN) || shades(c, SPAN));
    for (const m of this.meshes) m.visible = !!on;
  }
  private readonly mid = V();
  show(on: boolean) {
    this.group.visible = on;
    if (!on) this.shackles.bind(false);
  }
  /** Chains it up, or lets it be as it was before. */
  bind(on: boolean) {
    this.shackles.bind(on);
    this.surge.fill(99);
    this.freeT = 99;
    this.hot.set(0, 0, 0, 0);
    this.fresh = true;
  }
  snap(i: number) {
    if (!this.shackles.snap(i)) return;
    this.surge[i] = 0;
    this.lucid = LUCID;
    this.blink = 0; // it shuts its eyes on the void and opens them as itself
  }
  release() {
    for (let i = 0; i < 4; i++) this.snap(i);
    this.shackles.release();
    this.freeT = 0;
    this.surge.fill(0);
    this.lucid = 0;
  }
  /** It has been put somewhere else altogether: nothing swings after it. */
  jump() {
    this.fresh = true;
    this.shackles.jump();
  }

  /** Where a place along the middle of its rest pose is now, and how it is turned. */
  frame(z: number, at: THREE.Vector3, turn: THREE.Quaternion) {
    let i = 0;
    while (i < LINE.length - 2 && z < REST[LINE[i + 1]].z) i++;
    const a = LINE[i],
      b = LINE[i + 1],
      t = clamp((REST[a].z - z) / (REST[a].z - REST[b].z), 0, 1),
      A = this.bones[a],
      B = this.bones[b];
    turn.copy(A.quaternion).slerp(B.quaternion, t);
    _n.set(0, 0, z - REST[a].z).applyQuaternion(A.quaternion).add(A.position);
    at.set(0, 0, z - REST[b].z).applyQuaternion(B.quaternion).add(B.position);
    at.lerp(_n, 1 - t);
  }

  update(dt: number, k: Drive) {
    if (!this.group.visible) return;
    const T = TIME.value,
      s = this.s,
      cut = this.fresh;
    this.fresh = false;
    if (cut) dt = 0;
    const n = Math.max(1, Math.ceil(dt * 90)),
      h = dt / n,
      ease = (v: Spring, want: number) => (cut ? (v.set(want), want) : v.to(want, dt)),
      hover = ease(s.hover, k.hover * (1 - k.foot)),
      effort = ease(s.effort, k.effort),
      raise = ease(s.raise, k.raise),
      flare = ease(s.flare, k.flare),
      arch = ease(s.arch, k.arch),
      drawn = ease(s.pull, k.pull),
      gape = ease(s.gape, k.gape),
      crouch = ease(s.crouch, k.crouch),
      limp = ease(s.limp, k.limp),
      sleek = clamp(ease(s.sleek, k.sleek), 0, 1),
      pace = k.v.length();

    /* ---- the stroke: down with weight, up with less, and a glide whenever it isn't working ---- */
    const wing = this.stroke(dt, n, h, cut, k, hover, effort, limp);
    this.swim += dt * (0.9 + pace * 0.035);
    this.breath += dt * (1.5 + limp * 2.6 + k.tense * 1.2);
    if (dt) {
      _a.subVectors(k.v, this.was).multiplyScalar(-1 / dt);
      _a.y -= this.heaved * 1.6;
      _a.clampLength(0, 90);
      this.heave.lerp(_a, 1 - Math.exp(-7 * dt));
    }
    this.was.copy(k.v);
    const C = this.bones[BONES.chest],
      chestQ = C.quaternion.copy(k.turn);
    // each stroke tips the chest a little, and it breathes
    chestQ.multiply(_q.setFromAxisAngle(X, Math.sin(this.beat - 0.4) * 0.085 * wing + Math.sin(this.breath) * 0.014));
    // its ribs fill and empty, deeper when it is spent and before it breathes fire
    const full = 1 + (Math.sin(this.breath) * 0.5 + 0.5) * lerp(0.025, 0.06, limp) + k.tense * 0.05;
    C.scale.set(full, full, 1);
    const chest = C.position.copy(k.at).addScaledVector(this.bob, 1 - k.foot);
    if (crouch) chest.addScaledVector(k.out, -crouch * 4.4);

    /* ---- hips ---- */
    const foot = k.foot;
    _q.copy(k.turn).multiply(turned(Math.sin(this.swim * 0.9 - 0.8) * 0.05, hover * 0.34 + limp * 0.12 + Math.sin(this.beat - 1.3) * 0.085 * wing, 0, _r));
    if (foot > 0.001) {
      _a.copy(k.hipsAt).addScaledVector(k.outHips, -crouch * 5.2);
      basis(_b.subVectors(chest, _a), k.outHips, _r);
      _q.slerp(_r, foot);
    }
    if (cut) (this.hips.q.copy(_q), this.hips.w.set(0, 0, 0));
    else for (let i = 0; i < n; i++) pull(this.hips, _q, lerp(5.2, 11, foot), 0.8, h, 0.85);
    const H = this.bones[BONES.hips],
      L = this.bones[BONES.loin];
    H.quaternion.copy(this.hips.q);
    this.loin.copy(chestQ).slerp(H.quaternion, 0.52);
    L.quaternion.copy(this.loin);
    // the back is one curve through the three of them
    const zc = _a.copy(Z).applyQuaternion(chestQ),
      zl = _b.copy(Z).applyQuaternion(L.quaternion),
      zh = _c.copy(Z).applyQuaternion(H.quaternion);
    L.position.copy(chest).addScaledVector(zc, -5).addScaledVector(zl, -5);
    H.position.copy(L.position).addScaledVector(zl, -4.5).addScaledVector(zh, -4.5);

    /* ---- head and neck ---- */
    this.reach(dt, n, h, cut, k, chestQ, arch, drawn, limp, T);
    /* ---- tail ---- */
    this.wag = wing * (1 - k.foot);
    this.trail(n, h, cut, k, hover, limp, pace, T);
    if (k.rail && k.held > 0.001) this.thread(k.rail, k.held);
    /* ---- wings ---- */
    this.fly(dt, cut, k, chestQ, wing, raise, flare, hover, limp, sleek, T);
    /* ---- legs ---- */
    for (let i = 0; i < 4; i++) this.stand(dt, cut, this.legs[i], i, k, pace);
    /* ---- frill, jaw and light ---- */
    this.dress(dt, cut, k, gape, sleek, T);
    for (const b of this.bones) b.updateMatrix();
    this.group.updateMatrixWorld(true);
    this.shackles.update(dt, k);
  }

  /** Turns its wings over, and lets them throw it about: returns how big the stroke is. */
  private stroke(dt: number, n: number, h: number, cut: boolean, k: Drive, hover: number, effort: number, limp: number) {
    const along = (1 - smooth(0.15, 0.5, hover)) * (1 - k.foot) * (1 - k.held); // on its way somewhere, where it may glide
    if (cut) {
      this.gliding = false;
      this.strokes = this.rising = this.heaved = 0;
      this.work = 1;
      this.bob.y = 0;
    }
    // it waits on rock with its wings at the top, so that it springs off on a stroke down
    if (k.foot > 0.8) this.beat = 1.3;
    if (this.gliding) {
      // too low, or in a hurry: the wings come up, it drops a little further, and then they take hold
      if (along < 0.5 || effort > 0.68 || (effort > 0.26 && this.bob.y < UNDER)) {
        this.gliding = false;
        this.strokes = 0;
      }
    }
    // a big wing turns slowly, a little faster standing in the air than flying along; and it hurries down and floats up
    this.turning = damp(this.turning, this.gliding ? 0 : 1, this.gliding ? 5 : 9, dt);
    const pace = lerp(2.75, 4.1, hover) * (0.82 + 0.26 * effort) * (1 - 0.3 * limp) * (1 + 0.35 * k.heft),
      round = Math.floor(this.beat / TAU);
    this.beat += dt * pace * this.turning * (1 - HURRY * Math.cos(this.beat + EARLY));
    if (Math.floor(this.beat / TAU) > round) {
      this.strokes++;
      // level again: high enough to rest, or on its way down anyway
      if (along > 0.5 && (effort < 0.22 || (effort < 0.6 && this.strokes >= BOUT && this.bob.y > 0))) this.gliding = true;
    }
    this.work = damp(this.work, this.gliding ? 0 : 1, this.gliding ? 3.5 : 6, dt);
    const wing = this.work * smooth(0, 0.2, effort) * lerp(0.78, 1, effort) * clamp(this.wings[0].spread.x, 0, 1),
      // it is thrown as far by a quick stroke as by a slow one, so a quick one throws it harder
      hard = 2 * wing * pace * pace * lerp(3.5, 2.8, hover) * (1 + 0.45 * k.heft * hover),
      aim = along * smooth(0.05, 0.3, effort) * (this.gliding ? UNDER * 1.7 : OVER * smooth(0.7, 0.4, effort));
    for (let i = 0; i < n; i++) {
      this.heaved = hard * (bite(this.beat) - BITE);
      // on its feet there is nothing left to throw it
      this.rising = (this.rising + (this.heaved + lerp(1.2, 40, k.foot) * (aim - this.bob.y)) * h) / (1 + lerp(1.9, 10, k.foot) * h);
      this.bob.y += this.rising * h;
    }
    return wing;
  }
  /** How hard its wings are throwing it up just now, or letting it fall. */
  private heaved = 0;
  /** The head goes to what it looks at; the neck makes an S from the chest to there. */
  private reach(dt: number, n: number, h: number, cut: boolean, k: Drive, chestQ: THREE.Quaternion, arch: number, drawn: number, limp: number, T: number) {
    const fwd = _a.copy(Z).applyQuaternion(chestQ),
      up = _b.copy(Y).applyQuaternion(chestQ),
      look = _c.copy(k.look).normalize(),
      // it can look well over its shoulder, but not through its own back
      off = look.angleTo(fwd),
      most = 1.7;
    if (off > most) look.copy(slew(fwd, look, most, up));
    // looking back over its shoulder, there is no room left to draw its neck up as well
    drawn *= 1 - 0.75 * smooth(0.7, 1.5, off);
    arch = lerp(arch * (1 - 0.3 * smooth(0.9, 1.6, off)), -0.3, k.stoop);
    drawn *= 1 - 0.8 * k.stoop;
    // its crown stays up, leaning with the body, whatever it looks at; looking straight along that, it keeps its own
    const top = _d.copy(Y).lerp(up, lerp(0.35, 0.75, k.foot)).normalize(),
      steep = Math.abs(top.dot(look));
    // free and hanging on its wings, that is forward: feeding the volcano below, it sometimes came in with its head turned right over, and missed
    if (steep > 0.8) top.lerp(k.free && k.hover > 0.5 && look.y < 0 ? fwd : _e.copy(Y).applyQuaternion(this.skull.q), smooth(0.8, 0.97, steep));
    basis(look, top, _q);
    _q.multiply(turned(Math.sin(T * 0.9) * 0.03, Math.sin(T * 1.27) * 0.025 - limp * 0.25 + k.tense * 0.1 - k.snap * 0.22, this.cock(dt, cut, k) + Math.sin(T * 0.7) * 0.04, _r));
    if (cut) (this.skull.q.copy(_q), this.skull.w.set(0, 0, 0));
    else for (let i = 0; i < n; i++) pull(this.skull, _q, k.lookRate, 0.95, h);
    const headQ = this.bones[BONES.head].quaternion.copy(this.skull.q),
      at = _e.set(0, 0, 6).applyQuaternion(chestQ).add(this.bones[BONES.chest].position);
    const was = _d.copy(Z).applyQuaternion(chestQ),
      // the body heaves under it and the neck takes most of that up, so that its eyes stay on what they are on
      steady = (0.6 * (1 - k.foot) * this.bob.y) / (NECK * 3.3);
    for (let i = 0; i < NECK; i++) {
      const f = (i + 0.6) / NECK,
        b = this.bones[BONES.neck[i]],
        // up out of the chest and over again to the head; drawn back, the S closes up, and thrown forward it opens out
        lift = arch * (Math.sin(Math.PI * Math.min(1, f * 1.05)) * 0.95 + (0.5 - f) * 0.55) + drawn * (0.95 - f * 1.5) - limp * 0.3 * Math.sin(Math.PI * f) - this.bow * Math.sin(Math.PI * Math.min(1, f * 1.1)) - steady,
        sway = Math.sin(this.swim * 1.25 - i * 0.5) * 0.045 + Math.sin(T * 0.8 - i * 0.55) * 0.05 * k.hover;
      _q.copy(chestQ).slerp(headQ, smooth(0.05, 1.05, f)).multiply(turned(sway, lift, 0, _r));
      const N = this.neck[i];
      if (cut) (N.q.copy(_q), N.w.set(0, 0, 0));
      else for (let j = 0; j < n; j++) pull(N, _q, 15 - i * 0.5, 0.8, h, 0.5);
      b.quaternion.copy(N.q);
      // fire on its way up swells the throat as it passes, as far as the collar
      const bulge = 1 + 0.17 * Math.min(1, k.heat * 2) * Math.exp(-(((i / (NECK - 1) - k.heat * 1.1) * 3) ** 2)) * (1 - smooth(0.6, 0.95, f));
      b.scale.set(bulge, bulge, 1);
      _a.copy(Z).applyQuaternion(N.q);
      if (i) at.addScaledVector(was, 1.65).addScaledVector(_a, 1.65);
      b.position.copy(at);
      was.copy(_a);
    }
    _a.copy(Z).applyQuaternion(headQ);
    const head = this.bones[BONES.head];
    head.position.copy(at).addScaledVector(was, 1.65).addScaledVector(_a, 1.65);
    this.face.copy(_a);
    // asleep, its neck lets its head down until it finds the ground, wherever that is
    let over = -9;
    if (k.nap > 0.05) {
      over = this.rock(head.position, _n, 9) - CHIN;
      for (let i = 3; i < NECK; i += 2) over = Math.min(over, this.rock(this.bones[BONES.neck[i]].position, _n, 9) - 3.4);
    }
    this.bow = cut ? 0 : clamp(this.bow + clamp(over * 0.25, -1.2, 0.5) * dt, 0, 0.75 * k.nap);
  }
  /** Now and then it tips its head to one side to look at something, holds it there, and lets it go. */
  private cock(dt: number, cut: boolean, k: Drive) {
    if ((this.leanT -= dt) < 0) {
      this.lean = this.lean ? 0 : rand(0.16, 0.34) * (Math.random() < 0.5 ? -1 : 1);
      this.leanT = this.lean ? rand(0.7, 1.6) : rand(0.8, 2.6);
    }
    const want = this.lean * (1 - k.tense) * (1 - k.snap) + Math.sin(TIME.value * 27) * 0.03 * k.hurt;
    if (cut) this.tilt.set(0);
    return cut ? 0 : this.tilt.to(want, dt);
  }
  /** How much of each stroke runs on down its tail. */
  private wag = 0;
  /** Each length of the tail is pulled into line with the one before. Moving, the air streams it out behind; still, it hangs and
      sways; and where there is rock it lies on it. */
  private trail(n: number, h: number, cut: boolean, k: Drive, hover: number, limp: number, pace: number, T: number) {
    const hipsQ = this.hips.q,
      at = _e.set(0, 0, -4).applyQuaternion(hipsQ).add(this.bones[BONES.hips].position),
      // the way the air blows past it
      wind = _d.copy(k.v).multiplyScalar(-1),
      blow = smooth(6, 34, pace) * (1 - k.foot);
    if (pace > 0.5) wind.multiplyScalar(1 / pace);
    const back = _c.copy(Z).applyQuaternion(hipsQ).negate();
    for (let i = 0; i <= TAIL; i++) {
      const f = i / TAIL,
        S = this.tail[i],
        b = this.bones[BONES.tail[i]],
        wave = Math.sin(this.swim * 1.15 - i * 0.36) * lerp(0.035, 0.075, f) * (1 + hover * 0.35) * (1 - limp * 0.5),
        // hanging from an upright body it curves down and then out level behind, with the end lifted
        hang = hover * (0.105 * smooth(0, 0.15, f) - 0.02) + limp * 0.03 - k.foot * 0.02 + Math.sin(this.swim * 0.8 - i * 0.3) * 0.03 + Math.sin(this.beat - 2.2 - i * 0.32) * 0.034 * this.wag;
      _q.copy(i ? this.tail[i - 1].q : hipsQ);
      // the lengths near the body lean back toward its own line, so whatever bends it always comes undone again
      _q.slerp(hipsQ, 0.05 * (1 - f));
      _q.multiply(turned(wave * (1 - k.nap) - (k.curl * k.nap * 2.4) / TAIL, -hang * (f > 0.55 ? 0.35 : 1) * 1, 0, _r));
      if (blow > 0.01 && wind.dot(back) > -0.2) {
        // (its bones point forward, so the end of it trails where they point away from)
        _s.setFromUnitVectors(_a.copy(Z).applyQuaternion(_q).negate(), wind);
        _q.premultiply(_r.identity().slerp(_s, blow * 0.1 * (0.4 + f)));
      }
      if (k.foot > 0.01) {
        // on foot it has weight: it sinks toward the ground behind
        _b.copy(Z).applyQuaternion(_q);
        if (_b.y < 0.75) {
          _a.copy(X).applyQuaternion(_q);
          _q.premultiply(_r.setFromAxisAngle(_a.normalize(), -0.09 * k.foot * (1 - f * 0.5) * (_a.y > 0.9 ? 0 : 1)));
        }
      }
      if (cut) (S.q.copy(_q), S.w.set(0, 0, 0));
      else for (let j = 0; j < n; j++) pull(S, _q, lerp(12, 7.5, f), 0.6, h);
      // however hard it is thrown, no joint may bend further than this
      const prev = i ? this.tail[i - 1].q : hipsQ,
        gap = S.q.angleTo(prev),
        most = 0.21;
      if (gap > most) S.q.slerp(prev, 1 - most / gap);
      // nor all of them together so far that it comes round to its own side
      const round = S.q.angleTo(hipsQ),
        full = 0.35 + 1.15 * f;
      if (round > full) S.q.slerp(hipsQ, 1 - full / round);
      if (i) {
        _a.copy(Z).applyQuaternion(prev).add(_b.copy(Z).applyQuaternion(S.q)).multiplyScalar(TAIL_GAP / 2);
        _y.copy(at).sub(_a);
        const deep = this.rest(i) - this.rock(_y, _n, 9);
        if (deep > 0) {
          // rock: that length of it is turned up until it lies along the top
          _y.addScaledVector(_n, Math.min(deep, 4));
          _a.subVectors(at, _y).normalize();
          _b.copy(Z).applyQuaternion(S.q);
          S.q.premultiply(_r.setFromUnitVectors(_b, _a));
          S.w.multiplyScalar(0.8);
          _y.copy(at).addScaledVector(_a, -TAIL_GAP);
        }
        at.copy(_y);
      }
      b.position.copy(at);
      b.quaternion.copy(S.q);
      // rolled no further than what is before it
      _a.copy(Z).applyQuaternion(S.q);
      basis(_a, _b.copy(Y).applyQuaternion(prev).lerp(_c2.copy(Y).applyQuaternion(hipsQ), 0.12), b.quaternion);
    }
  }
  /** Lays the whole of it, nose to tail, along a line. Where everything was going is forgotten, so that it goes on from here once it is let off. */
  private thread(rail: NonNullable<Drive['rail']>, held: number) {
    const [CH, HD] = [BONES.chest, BONES.head],
      set = (bone: number, s?: Swing) => {
        const b = this.bones[bone];
        rail(REST[CH].z - REST[bone].z, _a, _q);
        b.position.lerp(_a, held);
        b.quaternion.slerp(_q, held);
        if (s) (s.q.copy(b.quaternion), s.w.multiplyScalar(1 - held));
      };
    set(CH);
    set(BONES.loin);
    set(BONES.hips, this.hips);
    this.loin.copy(this.bones[BONES.loin].quaternion);
    BONES.neck.forEach((b, i) => set(b, this.neck[i]));
    set(HD, this.skull);
    BONES.tail.forEach((b, i) => set(b, this.tail[i]));
    this.face.copy(Z).applyQuaternion(this.bones[HD].quaternion);
  }
  private rest(i: number) {
    return TAIL_THICK[i];
  }

  /** The wings. */
  private fly(dt: number, cut: boolean, k: Drive, chestQ: THREE.Quaternion, wing: number, raise: number, flare: number, hover: number, limp: number, sleek: number, T: number) {
    const bound = this.shackles.held(1),
      // chained at the waist they still carry it, but it can't stretch them
      full = k.spread * (bound ? 0.9 : 1.04);
    for (const w of this.wings) {
      const s = w.side,
        o = cut ? (w.spread.set(full), full) : w.spread.to(full, dt),
        shut = clamp(1 - o, 0, 1),
        amp = wing * lerp(0.8, 0.86, hover) * (1 - shut) * (bound ? 0.92 : 1),
        // gliding, the air holds them up and they are never quite still in it
        ride = (1 - this.work) * (1 - shut) * (1 - k.foot),
        // which way each bone points: open and folded are blended, then the whole is lifted by the stroke and swept
        way = (j: number, fold: number, up: number, sweep: number, out: THREE.Vector3) => {
          const f = clamp(shut + fold, 0, 1);
          out.copy(w.open[j]).lerp(_n.copy(w.shut[j]).lerp(w.sleek[j], sleek), f * f * (3 - 2 * f)).normalize();
          out.applyAxisAngle(Y, s * sweep).applyAxisAngle(Z, s * up);
          return out;
        },
        // going down it is turned to push the air back as well as down, and coming up it slips through edge on
        pole = (up: number, lag: number, out: THREE.Vector3) => out.set(s * shut * 0.9, 1 - shut * 0.6, -Math.cos(B - lag) * amp * 0.42).normalize().applyAxisAngle(Z, s * up * (1 - shut)),
        B = this.beat,
        rise = raise * (1 - shut * 0.6) + flare * 0.62 - limp * 0.35 + Math.sin(T * 1.3 + s * 0.4) * 0.02 + ride * (0.04 + Math.sin(T * 1.9 + s * 1.1) * 0.03),
        // on the way up the wing half closes, and spills its air
        lifting = (lag: number) => Math.max(0, Math.cos(B - lag)) * amp,
        sweep = -flare * 0.34 - hover * 0.12 + lifting(0) * 0.26 - bite(B) * amp * 0.16 + limp * 0.25,
        E = [rise + 0.1 + Math.sin(B) * amp, rise * 1.15 + 0.02 + Math.sin(B - 0.55) * amp * 1.12, 0],
        shoulder = _e.set(s * 4.2, 4.4 + Math.sin(B - 0.2) * amp * 0.7, 1).applyQuaternion(chestQ).add(this.bones[BONES.chest].position);
      const put = (bone: number, j: number, d: THREE.Vector3, p: THREE.Vector3) => {
        // from the rest pose to this one, in the chest's directions, then with the chest
        basis(w.open[j], Y, _q).invert();
        basis(d, p, _r).multiply(_q);
        this.bones[bone].quaternion.copy(chestQ).multiply(_r);
      };
      this.bones[w.arm[0]].position.copy(shoulder);
      way(0, lifting(0.2) * 0.2, E[0], sweep, _a);
      put(w.arm[0], 0, _a, pole(E[0], 0.1, _b));
      const elbow = _c.copy(_a).multiplyScalar(w.long[0]).applyQuaternion(chestQ).add(shoulder);
      this.bones[w.arm[1]].position.copy(elbow);
      way(1, lifting(0.6) * 0.34, E[1], sweep * 0.7, _a);
      put(w.arm[1], 1, _a, pole(E[1], 0.5, _b));
      const wrist = _d.copy(_a).multiplyScalar(w.long[1]).applyQuaternion(chestQ).add(elbow);
      this.bones[w.arm[2]].position.copy(wrist);
      this.bones[w.arm[2]].quaternion.copy(this.bones[w.arm[1]].quaternion);
      for (let q = 0; q < FINGERS; q++) {
        const back = q / (FINGERS - 1); // 0 the leading finger, 1 the last
        let up = rise * 1.2 + Math.sin(B - 1.05 - back * 0.15) * amp * 1.2 - Math.cos(B - 1.2) * amp * 0.3 * (0.3 + back) + ride * Math.sin(T * 5.3 - back * 2.2 + s) * 0.022 * (0.3 + back);
        const at = _z2.copy(wrist);
        for (let j = 0; j < KNUCKLES; j++) {
          const bone = w.fingers[q][j];
          way(2 + q, lifting(1.1) * (0.44 - back * 0.12), up, sweep * 0.5 - (1 - back) * flare * 0.1, _a);
          this.bones[bone].position.copy(at);
          put(bone, 2 + q, _a, pole(up, 1, _b));
          at.addScaledVector(_a.applyQuaternion(chestQ), w.long[2 + q]);
          // the air bends it: up on the way down, down on the way up, most at the end
          up += (-Math.cos(B - 1.45 - j * 0.35) * amp * 0.22 + 0.035 * (1 - shut) + ride * 0.05 - raise * 0.05) * (1 - shut);
        }
        const tip = this.bones[w.fingers[q][KNUCKLES]];
        tip.position.copy(at);
        tip.quaternion.copy(this.bones[w.fingers[q][KNUCKLES - 1]].quaternion);
        if (!q) this.tips[w === this.wings[0] ? 0 : 1].copy(at);
        // torn air off the leading tips, when it works them hard
        if (!q && dt && !bound && k.free && bite(B - 0.8) * wing > 0.35 && Math.random() < 0.8) this.fx.spark(at.x, at.y, at.z, 0, 0, 0, 1.3, 0.3, 0.6, 2.7, 2.4, 0, 0.4);
      }
    }
  }

  /** One leg. */
  private stand(dt: number, cut: boolean, l: Leg, i: number, k: Drive, pace: number) {
    const from = this.bones[l.fore ? BONES.chest : BONES.hips],
      q = from.quaternion,
      hip = _e.copy(REST[l.joints[0]]).sub(REST[l.fore ? BONES.chest : BONES.hips]).applyQuaternion(q).add(from.position),
      out = V2[0].set(l.side, 0, 0).applyQuaternion(q),
      up = V2[1].set(0, 1, 0).applyQuaternion(q),
      ahead = V2[2].set(0, 0, 1).applyQuaternion(q),
      pose = HELD_LEGS[k.legs],
      want = pose[l.fore ? 'fore' : 'hind'],
      idle = (1 - k.foot) * (k.legs === 'hang' || k.legs === 'trail' ? 1 : 0.3),
      T = TIME.value;
    /* in the air */
    // they are never just carried: each stroke of the wings goes through them, one side after the other, and standing in the
    // air the front ones paw at it. Drawing back to strike it gathers them in, and lets fly with them
    const swimming = this.beat - (l.fore ? 0.5 : 1.5) - (l.side > 0 ? 0.55 : 0),
      pawing = T * 1.7 + (l.side > 0 ? 0 : 2.3) + (l.fore ? 0 : 1.2),
      rear = k.hover * (l.fore ? 1 : 0.45),
      drag = V2[3].copy(this.heave).applyQuaternion(_q.copy(q).invert()).multiplyScalar(0.05),
      tense = l.fore ? k.tense : k.tense * 0.4,
      snap = l.fore ? k.snap : k.snap * 0.4;
    _a.set(
      want[0] + (Math.sin(T * 0.9 + i * 2) * 0.7 + rear * Math.sin(pawing * 0.6) * 0.9) * idle + tense * 1.6 + snap * 2,
      want[1] + (Math.sin(swimming) * 1.5 + rear * Math.cos(pawing) * 2) * idle + tense * 2.6 + snap * 2 + clamp(drag.y, -3.5, 3.5),
      want[2] + (Math.cos(swimming) * 2 * (1 - rear) + rear * Math.sin(pawing) * 2.8) * idle + tense * 1.5 + snap * 4.5 + clamp(drag.z, -4, 4),
    );
    _b.set(...pose.hock).normalize();
    if (cut) {
      l.held.set(_a);
      l.hock.set(_b);
      for (const g of l.grip) g.set(0.4);
      l.on = 0;
      l.step = 1;
    } else {
      l.held.to(_a, dt);
      l.hock.to(_b, dt);
    }
    const H = l.held.x,
      ankle = V2[3].copy(hip).addScaledVector(out, H.x).addScaledVector(up, H.y).addScaledVector(ahead, H.z),
      hock = V2[4].copy(ahead).multiplyScalar(l.hock.x.z).addScaledVector(up, l.hock.x.y).normalize(),
      sole = V2[5].copy(up).multiplyScalar(-1),
      R = l.long;
    // no foot in the air goes through rock either
    const gap = this.rock(ankle, _n, 12),
      deep = l.sole + 0.4 - gap,
      // and coming close to it, it lays its foot flat for it, or its toes would go in first
      brace = smooth(11.5, 5, gap);
    if (deep > 0) ankle.addScaledVector(_n, Math.min(deep, 14));
    if (brace > 0 && l.on < 0.02) l.lie.copy(_n);
    /* on rock */
    const reach = (l.fore ? R[0] + R[1] : R[0] + R[1] + R[2] * 0.8) * 0.96;
    let holds = false;
    if (k.foot > 0.3) {
      // where the foot would like to be: under its hip, a little ahead of it when the body is moving
      const lead = Math.min(STRIDE * 0.55, pace * 0.3),
        laid = l.fore ? LAID.fore : LAID.hind,
        home = V2[6].copy(hip).addScaledVector(out, lerp(l.fore ? 1.6 : 2, laid[0], k.lie)).addScaledVector(ahead, lerp(lead + (l.fore ? 1 : 0.4), laid[1], k.lie)),
        down = l.fore ? k.out : k.outHips;
      home.addScaledVector(down, -lerp(l.fore ? 13.5 : 14.5, 7, k.lie));
      _n.copy(l.out);
      for (let j = 0, tries = 0; j < 3; j++) {
        const d = this.rock(home, _n);
        // begun too deep, the nearest way out can be the underside of a slab or the back of a column: look again from further out
        if (_n.dot(down) < (d < 0 || l.on < 0.1 ? 0.35 : -0.1) && tries++ < 4) {
          home.addScaledVector(down, 3);
          _n.copy(down);
          j--;
        } else home.addScaledVector(_n, clamp(l.sole - d, -9, 9));
      }
      const near = home.distanceTo(hip) < reach * 1.16,
        off = _a.subVectors(l.foot, home).length(),
        pair = this.legs[i ^ 1],
        across = this.legs[3 - i];
      if (l.step >= 1) {
        holds = l.on > 0.1 && l.foot.distanceTo(hip) < reach * 1.2;
        // one of a pair at a time, with the one across from it; unless it would be dragged
        const due = off > STRIDE * lerp(0.62, 0.2, k.lie) && pair.step >= 1 && (across.step >= 1 || across.step < 0.5);
        if (near && (l.on < 0.1 || due || off > STRIDE * 1.35)) {
          l.fresh = l.on < 0.1;
          l.from.copy(l.fresh ? ankle : l.foot);
          l.step = 0;
        }
      }
      if (l.step < 1) {
        const first = l.on < 0.1;
        l.step = Math.min(1, l.step + dt / (first ? STEP * 0.5 : STEP));
        if (near) {
          l.to.copy(home);
          l.out.copy(_n);
          if (first) l.lie.copy(_n);
        }
        const e = smooth(0, 1, l.step);
        l.foot.copy(l.from).lerp(l.to, e).addScaledVector(l.out, Math.sin(l.step * Math.PI) * (first ? 0 : 3.2));
        holds = near;
        if (l.step >= 1 && near && dt) this.onStep(l);
      }
    }
    l.on = cut ? 0 : damp(l.on, holds ? 1 : 0, holds ? 16 : 7, dt);
    const flat = Math.max(l.on, brace);
    if (flat > 0.002) {
      l.lie.lerp(l.out, 1 - Math.exp(-10 * dt)).normalize();
      ankle.lerp(l.foot, l.on);
      // onward along the rock, square to its own width: that still holds going over an edge, where ahead is straight out of the rock
      const f = V2[7].crossVectors(_a.crossVectors(up, ahead), l.lie).normalize();
      _a.copy(f).multiplyScalar(lerp(0.42, 0.97, k.lie)).addScaledVector(l.lie, lerp(-0.9, -0.2, k.lie)).normalize();
      hock.lerp(_a, l.on).normalize();
      sole.copy(up).negate().lerp(_a.copy(l.lie).negate(), flat);
    }
    /* two bones from the hip to the ankle, or in a hind leg to the hock */
    const end = V2[8].copy(ankle),
      least = (R[0] + R[1]) * lerp(lerp(0.58, 0.47, l.on), 0.44, Math.max(k.lie, k.crouch * l.on)); // folded any tighter, the flesh of it would fold up too
    if (!l.fore) {
      end.addScaledVector(hock, -R[2]);
      // no room for that under its hip, as it comes down with all its weight: its heel gives, and not the ground
      const give = l.on * clamp((least - end.distanceTo(hip)) / 2.5, 0, 1) * (1 - k.lie);
      if (give > 0) {
        hock.lerp(_a.copy(V2[7]).multiplyScalar(0.97).addScaledVector(l.lie, -0.2).normalize(), give).normalize();
        end.copy(ankle).addScaledVector(hock, -R[2]);
      }
    }
    const d = V2[9].subVectors(end, hip),
      far = d.length(),
      r = clamp(far, least, (R[0] + R[1]) * 0.985);
    d.multiplyScalar(1 / (far || 1));
    const c = clamp((R[0] * R[0] + r * r - R[1] * R[1]) / (2 * R[0] * r), -1, 1),
      // elbows go back, knees go forward, and both a little out
      bend = V2[10].copy(ahead).multiplyScalar(l.fore ? -1 : 1).addScaledVector(out, lerp(l.fore ? 0.45 : 0.4, 0, k.lie)).addScaledVector(up, lerp(l.fore ? 0.1 : 0.25, 0, k.lie));
    bend.addScaledVector(d, -bend.dot(d)).normalize();
    const knee = V2[11],
      fold = () => knee.copy(hip).addScaledVector(d, c * R[0]).addScaledVector(bend, Math.sqrt(1 - c * c) * R[0]);
    fold();
    // a joint that would go into the ground turns out to the side until it lies on it
    if (k.lie > 0.01 && l.on > 0.01)
      for (let i = 0; i < 9 && this.rock(knee, _n, 9) < LAID.thick * k.lie; i++) {
        bend.addScaledVector(out, 0.22 * l.on).addScaledVector(d, -bend.dot(d)).normalize();
        bend.addScaledVector(d, -bend.dot(d)).normalize();
        fold();
      }
    end.copy(hip).addScaledVector(d, r);
    const bone = (n: number, at: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) => {
      const a = l.joints[n],
        b = l.joints[n + 1];
      basis(_a.subVectors(REST[b], REST[a]), _b.set(0, 0, 1), _q).invert();
      basis(_a.subVectors(to, at), front, _r);
      this.bones[a].position.copy(at);
      this.bones[a].quaternion.copy(_r).multiply(_q);
    };
    // it is flesh: folded up or working, the muscle bunches
    const bunch = 1 + 0.16 * smooth(0.85, 0.4, far / (R[0] + R[1])) + 0.07 * tense + 0.05 * Math.sin(swimming) * idle;
    this.bones[l.joints[0]].scale.set(bunch, 1, bunch);
    this.bones[l.joints[1]].scale.set((1 + bunch) / 2, 1, (1 + bunch) / 2);
    // the front of a leg is the side its joint bends toward, or away from
    const front = V2[12].copy(bend).multiplyScalar(l.fore ? -1 : 1);
    bone(0, hip, knee, front);
    bone(1, knee, end, front);
    let paw = l.joints[2];
    if (!l.fore) {
      ankle.copy(end).addScaledVector(hock, R[2]);
      bone(2, end, ankle, _c.crossVectors(hock, _d.crossVectors(up, ahead))); // the front of it, whichever way it points
      paw = l.joints[3];
    } else ankle.copy(end);
    /* the paw: flat on what it stands on. In the air it goes where its shin goes, as far as an ankle bends: aimed by itself it
       came out turned right round whenever the leg trailed behind */
    const way = V2[13],
      curl = (l.curl = cut ? pose.curl : damp(l.curl, l.step < 1 && l.on > 0.3 && !l.fresh ? 0.55 * Math.sin(l.step * Math.PI) : pose.curl * (1 - l.on), 9, dt));
    way.copy(ankle).sub(l.fore ? knee : V2[8]).normalize();
    const shin = _d.copy(way),
      front2 = _c.crossVectors(shin, _a.crossVectors(up, ahead)).normalize(),
      point = (l.point = cut ? POINT[k.legs] : damp(l.point, POINT[k.legs], 6, dt)),
      top = V2[14].copy(front2).multiplyScalar(Math.sin(point)).addScaledVector(shin, -Math.cos(point));
    way.copy(front2).multiplyScalar(Math.cos(point)).addScaledVector(shin, Math.sin(point));
    basis(way, top, _q);
    if (flat > 0.002) {
      way.copy(V2[7]).addScaledVector(out, 0.14);
      _q.slerp(basis(way, top.copy(sole).negate(), _r), flat);
    }
    this.bones[paw].position.copy(ankle);
    this.bones[paw].quaternion.copy(_q);
    const toes = l.fore ? l.joints[3] : l.joints[4];
    this.bones[toes].position.copy(_a.subVectors(REST[toes], REST[paw]).applyQuaternion(_q)).add(ankle);
    this.bones[toes].quaternion.copy(_q).multiply(_r.setFromAxisAngle(X, curl * 0.4));
    /* the toes: they open wide and shake as it winds up, close hard as it lets go, dig into rock, and are never still */
    const { digits, spur } = TOES[i],
      root = this.bones[toes],
      loose = GRIP[k.legs],
      air = 1 - l.on,
      wring = Math.max(0, Math.sin(T * 1.15 + i * 1.7)) ** 2,
      shake = Math.sin(T * 33 + i) * 0.07 * tense;
    for (let j = 0; j < 4; j++) {
      const wave = Math.max(0, Math.sin(T * 1.15 + i * 1.7 - j * 0.4)) ** 2,
        inAir = lerp(loose + wave * 0.55 * idle - tense * 1.5, 1.15, smooth(0.15, 0.6, snap)) + shake,
        g = cut ? l.grip[j].x : l.grip[j].to(inAir * air + (l.step < 1 && !l.fresh ? 0.5 * Math.sin(l.step * Math.PI) : 0) * l.on, dt),
        // on rock the knuckles stand up and the points dig in
        dig = l.on * (l.step < 1 ? 0 : 0.75 + 0.35 * wring + tense * 0.4),
        [yaw] = DIGITS[j],
        shut = Math.max(0, g),
        wide = Math.min(0, g);
      _x.set(Math.cos(yaw), 0, -Math.sin(yaw) * l.side); // across the toe
      this.bend(digits[j][0], toes, root, _q.setFromAxisAngle(Y, -yaw * l.side * (0.4 * shut + 0.45 * wide)).multiply(_r.setFromAxisAngle(_x, shut * 0.7 + wide * 0.4 - dig * 0.16)));
      this.bend(digits[j][1], digits[j][0], this.bones[digits[j][0]], _q.setFromAxisAngle(_x, shut * 1.05 + wide * 0.25 + dig * 0.1));
      this.bend(digits[j][2], digits[j][1], this.bones[digits[j][1]], _q.setFromAxisAngle(_x, shut * 0.7 - wide * 0.45 + dig * 0.3));
    }
    const p = this.bones[paw];
    this.bend(spur, paw, p, _q.setFromAxisAngle(X, -clamp(l.grip[1].x, -0.6, 1) * 0.75));
  }
  /** Hangs one bone from another, turned a little from how it lies at rest. */
  private bend(i: number, on: number, from: THREE.Bone, turn: THREE.Quaternion) {
    const b = this.bones[i];
    b.position.copy(REST[i]).sub(REST[on]).applyQuaternion(from.quaternion).add(from.position);
    b.quaternion.copy(from.quaternion).multiply(turn);
  }

  /** Jaw, frill, crown and crest, and everything that glows. */
  private dress(dt: number, cut: boolean, k: Drive, gape: number, sleek: number, T: number) {
    const head = this.bones[BONES.head],
      jaw = this.bones[BONES.jaw],
      held = this.shackles.collared,
      fast = smooth(26, 60, k.v.length()),
      s = this.s;
    this.freeT += dt;
    const inhale = Math.sin(this.breath) * 0.5 + 0.5,
      // it works its jaw between breaths, and it quivers with the strain of holding fire
      chew = Math.max(0, Math.sin(T * 0.83) - 0.7) * Math.sin(T * 7) * 0.22;
    jaw.quaternion.copy(head.quaternion).multiply(_q.setFromAxisAngle(X, 0.03 + gape * 0.62 + (inhale * lerp(0.06, 0.12, k.limp) + Math.max(0, chew)) * (1 - gape) + Math.sin(T * 37) * 0.018 * k.tense + k.snap * 0.1));
    jaw.position.copy(REST[BONES.jaw]).sub(REST[BONES.head]).applyQuaternion(head.quaternion).add(head.position);
    this.mouth.set(0, -1.2, 9.6).applyQuaternion(head.quaternion).add(head.position);
    /* brows and lips: down and up when it means it, and the brows up in the middle when it hurts */
    const anger = Math.max(k.tense, k.threat * 0.55, k.snap),
      pain = Math.max(k.limp, k.hurt * 0.8),
      frown = cut ? 0 : this.brow.to(anger - Math.max(pain, this.lucid > 0 ? 1.2 : 0) * 0.9 + (k.free ? -0.35 : 0.15) + Math.sin(T * 0.6) * 0.12, dt);
    for (let i = 0; i < 2; i++) {
      this.bend(FACE.brows[i], BONES.head, head, _q.setFromAxisAngle(X, frown * 0.13));
      this.bones[FACE.brows[i]].position.addScaledVector(_a.set(0, 1, 0).applyQuaternion(head.quaternion), -frown * 0.42);
      this.bend(FACE.lips[i], BONES.head, head, _q.setFromAxisAngle(X, -anger * 0.05));
      this.bones[FACE.lips[i]].position.addScaledVector(_a, Math.max(0, anger) * 0.42 + Math.sin(T * 23 + i) * 0.04 * k.tense);
    }
    /* eyes: they go to what they want at once, in small jumps, and the head comes after */
    if ((this.dartT -= dt) < 0) {
      this.dartT = rand(0.35, 1.7);
      this.dart.set(rand(-0.22, 0.22), rand(-0.3, 0.3)).multiplyScalar(k.tense > 0.3 ? 0.2 : 1);
    }
    _a.subVectors(k.eye, head.position).applyQuaternion(_q.copy(head.quaternion).invert()).normalize();
    const g = this.gaze,
      e = cut ? 1 : 1 - Math.exp(-22 * dt);
    g.x += (clamp(_a.z * 0.75 + this.dart.x, -0.9, 0.95) - g.x) * e;
    g.y += (clamp(_a.y * 1.3 + this.dart.y, -1, 1) - g.y) * e;
    HIDE.uGaze.value.set(g.x, g.y, clamp(0.45 - k.tense * 0.45 + k.limp * 0.4 + k.hurt * 0.4, 0, 1));
    if (Math.sin(this.breath) > 0 !== this.blew && (this.blew = !this.blew) && dt && !k.gape && k.at.y > CFG.lavaY + 8)
      // a breath out through the nose
      for (const s of sides) {
        _a.set(s * 1.4, 0.4, 13).applyQuaternion(head.quaternion).add(head.position);
        _b.set(s * 3, -1.5, 9).applyQuaternion(head.quaternion);
        this.fx.puff(_a.x, _a.y, _a.z, _b.x + k.v.x * 0.8, _b.y + 1, _b.z + k.v.z * 0.8, 0.8, 0.9, 0.62, 0.52, 0.54);
      }
    /* the frill can't open under the collar. Free, it unfolds from the top down each side and never shuts right up again: asleep, it only sinks */
    const wide = cut ? (held ? 0 : 1) : s.frill.to(held ? 0.03 + k.threat * 0.04 : this.freeT < 0.45 ? 0 : 0.86 - fast * 0.34 + k.threat * 0.16 - k.nap * 0.55 - sleek * 0.5, dt);
    if (cut) s.frill.set(wide);
    BONES.frill.forEach((row, side) => {
      const sg = sides[side];
      for (let i = 0; i < FRILL; i++) {
        const a = FRILL_ANGLE(i),
          late = held ? 1 : smooth(0, UNFURL, this.freeT - 0.45 - (FRILL - 1 - i) * 0.12),
          open = wide * late * 1.36 + Math.sin(T * 2.1 - i * 0.7) * 0.03 * wide + (held ? 0.1 : 0),
          // out from the neck as it opens, and back along it when it is shut
          b = this.bones[row[i]];
        _a.set(sg * Math.cos(a), Math.sin(a), 0);
        _x.crossVectors(_a, Z).normalize(); // the hinge it turns on
        _q.setFromAxisAngle(_x, open);
        b.quaternion.copy(head.quaternion).multiply(_q);
        b.position.copy(REST[row[i]]).sub(REST[BONES.head]).applyQuaternion(head.quaternion).add(head.position);
      }
    });
    /* the crest over each stretch rises as its collar goes, and bristles when it is angry */
    const rise = HIDE.uRise.value,
      up = cut ? 0.7 : s.crest.to(lerp(0.72, 1, k.threat) - k.limp * 0.35 - fast * 0.25 - sleek * 0.2, dt);
    if (cut) s.crest.set(up);
    for (let i = 0; i < 4; i++) {
      const on = this.shackles.held(i);
      rise[i] = cut ? (on ? 0.16 : up) : damp(rise[i], on ? 0.16 + k.threat * 0.1 : up, on ? 5 : 3, dt);
    }
    rise[CROWN] = cut ? (k.free ? 1 : 0) : clamp(s.crown.to(k.free && this.freeT > 0.6 ? 1 : 0, dt), 0, 1.15);
    if (cut) s.crown.set(rise[CROWN]);
    /* light */
    const L = HIDE.uLamp.value;
    let wake = 0;
    for (let i = 0; i < 4; i++) {
      this.surge[i] += dt;
      const lit = this.shackles.held(i) ? 0.07 : 1 + 2.6 * Math.exp(-this.surge[i] * 1.4);
      L[LAMPS.runes + i].set(0.55 * lit, 2.4 * lit, 2.2 * lit);
      if (i === 1) wake = this.shackles.held(1) ? 0.06 : Math.min(1.9, lit * 0.62);
    }
    HIDE.uWake.value = wake;
    this.blink = this.blink < -0.13 ? rand(2, 6) : this.blink - dt;
    this.lids = damp(this.lids, k.free && this.freeT < WAKE ? 0 : k.limp > 0.5 && this.lucid <= 0 ? 0.35 : this.blink < 0 ? 0.05 : 1, 20, dt);
    const glare = 1.25 * (0.9 + 0.1 * Math.sin(T * 5) + k.hurt * 1.6 + k.heat * 0.6),
      shut = 1 - this.lids;
    // narrowed and slanting when it is angry
    HIDE.uLid.value.set(Math.max(shut, 0.1 + Math.max(0, frown) * 0.16), shut * 0.4 + Math.max(0, frown) * 0.12, frown * 0.42);
    this.bewitch(dt, cut, head);
    // the void looks out of it, cold and white as the Titan does, until it is free: pink is only ever something to shoot
    L[LAMPS.eyes].set(0.7, 2.8, 2.6).lerp(_a.set(1.5, 1.3, 2.7).multiplyScalar(glare), this.gone);
    L[LAMPS.brow].set(0.8, 3, 2.7).multiplyScalar(k.free ? 1 : 0.02);
    const fire = clamp(k.heat, 0, 1.6);
    HIDE.uFire.value.set(fire, k.free ? 0.4 : 2.6, k.free ? 2.2 : 0.72, k.free ? 2.1 : 0.08);
    L[LAMPS.maw].set(HIDE.uFire.value.y, HIDE.uFire.value.z, HIDE.uFire.value.w).multiplyScalar(fire * 1.7);
    /* lava it has just come out of, cooling, and running off it */
    const hot = this.hot,
      parts = [head, this.bones[BONES.chest], this.bones[BONES.hips], this.bones[BONES.tail[8]]];
    parts.forEach((b, i) => {
      const was = hot.getComponent(i);
      hot.setComponent(i, b.position.y < CFG.lavaY + 3 ? 1 : Math.max(0, was - dt * 0.4));
      if (dt && was > 0.2 && b.position.y > CFG.lavaY + 4)
        for (let q = 0; q < 2; q++)
          if (Math.random() < was)
            this.fx.spark(b.position.x + rand(-6, 6), b.position.y - rand(2, 7), b.position.z + rand(-6, 6), rand(-2, 2), rand(-4, 2), rand(-2, 2), rand(0.7, 1.3), rand(0.2, 0.42), 3.4, 1.2, 0.25, 26, 0.4);
    });
    HIDE.uHot.value.copy(hot);
    // lit a little from within, more so in the red of the canyon, where white stone would take the colour of the rock
    this.stone.emissiveIntensity = lerp(0.16, 0.03, smooth(CFG.seaY - 30, CFG.seaY + 20, head.position.y));
  }
  /** The void in it: held in place by each collar that is on, and burning back from where one has gone. */
  private bewitch(dt: number, cut: boolean, head: THREE.Bone) {
    const { curse, shackles } = this,
      C = HIDE.uCurse.value,
      own = this.lucid > 0;
    this.lucid = Math.max(0, this.lucid - dt);
    let losing = 0;
    for (let i = 0; i < 5; i++) {
      const on = i ? shackles.held(i - 1) : shackles.collared;
      curse[i] = cut ? +on : on ? 1 : Math.max(0, curse[i] - dt / BURN);
      if (!on && curse[i] > 0) losing = 1;
      C[i] = curse[i];
    }
    this.gone = cut ? +shackles.collared : damp(this.gone, shackles.collared && !own ? 1 : 0, own ? 14 : 5, dt);
    // for a moment its face is nearly its own
    C[0] *= lerp(0.55, 1, this.gone);
    HIDE.uGone.value = this.gone;
    HIDE.uSear.value = cut ? 0 : damp(HIDE.uSear.value, losing, losing ? 12 : 3, dt);
    // and it leaks from the corners of the eyes, and hangs in the air where they have been
    if (this.gone < 0.5 || (this.wisp -= dt) > 0) return;
    this.wisp = 0.045;
    for (const s of sides) {
      _a.set(s * 3.1, 1.1, 3.6).applyQuaternion(head.quaternion).add(head.position);
      this.fx.spark(_a.x, _a.y, _a.z, rand(-0.6, 0.6), rand(1.5, 3.5), rand(-0.6, 0.6), rand(0.5, 0.9), rand(0.2, 0.36), 0.5, 0.28, 1.9, -3, 1);
    }
  }
  /** Pushes a point out of the body: fills `n` with the way out and returns how deep it was. */
  touch(p: THREE.Vector3, n: THREE.Vector3) {
    let deep = 0;
    for (const [i, r] of FLESH) {
      const d = _a.subVectors(p, this.bones[i].position).length();
      if (r - d <= deep || d < 0.01) continue;
      deep = r - d;
      n.copy(_a).multiplyScalar(1 / d);
    }
    return deep;
  }
  /** Moves the lens out of its body, neck, legs and wing arms: from in there its hide is all backs of faces, which are not drawn. */
  clear(p: THREE.Vector3) {
    if (p.distanceToSquared(this.bones[BONES.chest].position) > 120 * 120) return;
    for (let k = 0; k < 4; k++) {
      let deep = 0;
      for (const [a, b, ra, rb] of BULK) {
        const A = this.bones[a].position,
          d = _a.subVectors(this.bones[b].position, A),
          t = clamp(_b.subVectors(p, A).dot(d) / (d.lengthSq() || 1), 0, 1);
        _b.addScaledVector(d, -t);
        const far = _b.length(),
          q = lerp(ra, rb, t) + 0.8 - far;
        if (q <= deep || far < 0.01) continue;
        deep = q;
        _c.copy(_b).multiplyScalar(1 / far);
      }
      if (!deep) return;
      p.addScaledVector(_c, deep);
    }
  }
}
/** Seconds the void takes to burn back from a broken collar, for which its own eyes show each time, and for which they stay shut once it is free. */
const BURN = 1.8,
  LUCID = 1.7,
  WAKE = 0.55;
/** The bones down the middle of it, from head to tail. */
const LINE = [BONES.head, ...[...BONES.neck].reverse(), BONES.chest, BONES.loin, BONES.hips, ...BONES.tail];
const TAIL_GAP = REST[BONES.tail[0]].z - REST[BONES.tail[1]].z;
/** How thick the tail is at each of its bones, and how far off rock it is kept; its end is held up off the ground. */
const TAIL_THICK = BONES.tail.map((b, i) => build(REST[b].z)[1] + 0.25 + (i > TAIL - 3 ? 0.5 : 0));
/** What a ship can bump into: which bones, and how thick it is there. */
const FLESH: (readonly [bone: number, r: number])[] = [
  [BONES.head, 5.2],
  ...BONES.neck.map(b => [b, build(REST[b].z)[1] + 1.4] as const),
  [BONES.chest, 8.2],
  [BONES.loin, 7],
  [BONES.hips, 6.6],
  ...BONES.tail.map(b => [b, build(REST[b].z)[1] + 1.4] as const),
];
const THICK = new Map(FLESH);
/** All of it that has an inside, as lengths from bone to bone, and how thick it is at either end. */
const BULK: (readonly [from: number, to: number, r0: number, r1: number])[] = [
  ...LINE.slice(1).map((b, i) => [LINE[i], b, THICK.get(LINE[i])!, THICK.get(b)!] as const),
  ...BONES.legs.flatMap(({ joints: j }) => j.slice(1).map((b, i) => [j[i], b, [3.6, 2.6, 1.8, 1.8][i], [2.6, 1.8, 1.8, 1.8][i]] as const)),
  ...BONES.wings.flatMap(({ arm: [a, b, c] }) => [[a, b, 2.6, 2] as const, [b, c, 2, 1.6] as const]),
];
export const LONG = REST[BONES.head].z + 13 - REST[BONES.tail[TAIL]].z + TAIL_BLADE;
/** Swings one direction toward another, by no more than an angle. */
const slew = (from: THREE.Vector3, to: THREE.Vector3, most: number, up: THREE.Vector3) => {
  _x.crossVectors(from, to);
  if (_x.lengthSq() < 1e-6) _x.copy(up); // straight behind: round one side, not over the top
  return _y.copy(from).applyAxisAngle(_x.normalize(), most);
};
/** Scratch for what needs more at once than the shared ones above. */
const V2 = Array.from({ length: 15 }, () => V()),
  _c2 = V(),
  _z2 = V();
