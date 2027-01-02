/* SKYHENGE GUARDIANS / ordnance.ts
   The energy bombs: what they look like and how they move. The rules live in GameManager, and the charges that refill them
   are in pickups.ts. */
import * as THREE from 'three';
import { CFG, LOCK, TAU, clamp, rand, smooth, wider } from './config';
import { BlackHole } from './heavens';
import { Twister } from './winds';
import type { Winds } from './winds';
import { Pickups } from './pickups';
import { Meteor, Salvo } from './salvo';
import type { Ribbons } from './salvo';
import { ObjectPool, PropBatch } from './world';
import { most } from './upgrades';
import type { UpgradeId } from './upgrades';
import type { Ways } from './ways';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { Barrel, Bomb, Charge, ChassisConfig, Missile, Shell, Target } from './types';

const _to = new THREE.Vector3(),
  _hand = new THREE.Vector3();
type BombKind = ChassisConfig['bomb'];
/** Every ship's bomb has colours of its own, from the moment it leaves to the burst. A new bomb gets a new row, a burst of
    its own in `burst` below, and sounds of its own in audio.ts. */
export const BOMBS: Record<BombKind, { core: THREE.Color; spark: readonly [number, number, number]; light: number }> = {
  swarm: { core: new THREE.Color(4, 0.6, 0.35), spark: [3.8, 0.6, 0.35], light: 0xff4a38 }, // Arrow: red
  siege: { core: new THREE.Color(3.8, 1.5, 0.25), spark: [3.6, 1.5, 0.3], light: 0xff8a2e }, // Hammer: orange
  well: { core: new THREE.Color(2.2, 0.8, 4.2), spark: [1.8, 0.8, 4.2], light: 0xa070ff }, // Shadow: violet
  whirl: { core: new THREE.Color(2.2, 2.1, 1.6), spark: [2.2, 2, 1.3], light: 0xdfeee4 }, // Halo: pale wind with gold in it
  storm: { core: new THREE.Color(1.3, 3.6, 0.7), spark: [1.4, 3.8, 0.8], light: 0x9dff6a }, // Spark: green
  seam: { core: new THREE.Color(4.2, 0.9, 1.5), spark: [4, 0.8, 1.5], light: 0xff6a90 }, // Needle: ruby
  split: { core: new THREE.Color(1, 1, 1), spark: [2.5, 2.2, 2.7], light: 0xe8d8ff }, // Shard: white light, split
};
const _q = new THREE.Quaternion(),
  _z = new THREE.Vector3(0, 0, 1),
  _side = new THREE.Vector3(),
  _turn = new THREE.Quaternion();
const CORE = new THREE.Color(0.42, 0.95, 3.6),
  SEEK = new THREE.Color(3.4, 0.8, 0.6);

/** A seeker: a thin dart with swept wings, nose along +z. */
const DART = () => {
  const nose = [0, 0, 1.5],
    top = [0, 0.2, -0.35],
    keel = [0, -0.2, -0.35],
    left = [-0.75, 0, -0.95],
    right = [0.75, 0, -0.95],
    g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([nose, left, top, nose, top, right, nose, keel, left, nose, right, keel, top, left, keel, top, keel, right].flat(), 3));
  return g;
};
/** The longest seam there can be: fully upgraded, and held to the end. */
const SEAM = most('seam') + CFG.seamMore * CFG.bombSizes;
/** The most pieces a bomb gathering at the nose is made of. */
const HAND = CFG.bombSizes + 1;
/** Seconds between two stitches of a seam going off: a long one runs faster. */
export const seamStep = (b: Bomb) => (CFG.seamStep * CFG.seamMost) / b.most;
/** How many points of its path a seeker's ribbon remembers. */
const TRAIL = 24;

export class BombBay {
  /** How much of the Vortex's black ball is shown: less when something else stands in it. */
  ball = 1;
  readonly fx: VFXPool;
  readonly world: WorldBuilder;
  readonly bombs: ObjectPool<Bomb>;
  /** Charges, shells and jars of ether. */
  readonly pickups: Pickups;
  readonly charges: Charge[];
  readonly missiles: ObjectPool<Missile>;
  readonly barrels: Barrel[];
  readonly shells: Shell[];
  /** One whirlwind and one black hole are built while the game loads, so their shaders are ready. A second one in the
      air at once is made when it is thrown, which costs nothing new: it shares the first one's shapes and shaders. */
  private readonly whirls: Twister[];
  private readonly holes: BlackHole[];
  private readonly whirl: () => Twister;
  private readonly hole: () => BlackHole;
  /** Set once the game is up: what an upgraded ship trails is drawn with these ribbons too. */
  ways: Ways | null = null;
  /** And how the Halo's whirlwind stands. */
  winds: Winds | null = null;
  /** Lines of light, fire and lightning, for the three bombs that strike at once. */
  readonly salvo: Salvo;
  private readonly meteors: Meteor[];
  private readonly meteor: () => Meteor;
  /** The bomb gathering at the nose while its button is held: how long it has been there, and what it is made of. */
  private held = -1;
  private readonly inHand: { whirl: Twister | null; hole: BlackHole | null; rock: Meteor | null; darts: Prop[]; bars: Prop[] } = { whirl: null, hole: null, rock: null, darts: [], bars: [] };
  /** Parts of a burst that come a beat after it starts. */
  private readonly due: { t: number; go: () => void }[] = [];

  constructor(
    scene: THREE.Scene,
    world: WorldBuilder,
    fx: VFXPool,
    /** What the ship's upgrades make of a number. */
    private readonly up: (id: UpgradeId) => number,
  ) {
    this.fx = fx;
    this.world = world;
    const size = 6,
      glow = () => new THREE.MeshBasicMaterial({ fog: false }),
      seekers = CFG.missiles * 3 + CFG.missilesMore * CFG.bombSizes * 2,
      cores = new PropBatch(scene, new THREE.IcosahedronGeometry(1, 1), glow(), size, { tint: true }),
      bars = new PropBatch(scene, new THREE.BoxGeometry(1, 1, 1), glow(), size * SEAM * 3 + HAND * 2, { tint: true }),
      darts = new PropBatch(scene, DART(), glow(), seekers + HAND + 2, { tint: true });
    this.whirl = () => new Twister(scene);
    this.hole = () => new BlackHole(scene, fx);
    this.whirls = [this.whirl()];
    this.holes = [this.hole()];
    this.salvo = new Salvo(scene, fx);
    this.meteor = () => new Meteor(scene);
    this.meteors = [this.meteor()];
    const prop = (batch: PropBatch, tint: THREE.Color) => {
      const p = batch.add();
      p.tint.copy(tint);
      p.visible = false;
      return p;
    };
    this.inHand.darts = Array.from({ length: HAND + 2 }, () => prop(darts, SEEK));
    this.inHand.bars = Array.from({ length: HAND * 2 }, () => prop(bars, BOMBS.seam.core));
    this.bombs = new ObjectPool<Bomb>(size, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: null,
      home: false,
      prey: [],
      life: 0,
      age: 0,
      kind: 'siege',
      n: 0,
      well: 0,
      stood: 0,
      core: prop(cores, CORE),
      rock: null,
      most: CFG.seamMost,
      row: Array.from({ length: SEAM }, () => ({ p: new THREE.Vector3(), t: 0 })),
      laid: 0,
      along: new THREE.Vector3(),
      pull: -1,
      blown: 0,
      bars: Array.from({ length: SEAM * 3 }, () => prop(bars, BOMBS.seam.core)),
      whirl: null,
      hole: null,
    }));
    this.missiles = new ObjectPool<Missile>(seekers, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: null,
      life: 0,
      body: prop(darts, SEEK),
      trail: new Float32Array(TRAIL * 3),
      n: 0,
    }));
    this.pickups = new Pickups(scene, world, fx);
    ({ barrels: this.barrels, shells: this.shells, charges: this.charges } = this.pickups);
  }
  reset() {
    this.due.length = 0;
    this.letGo();
    this.salvo.clear();
    this.quench();
    for (const m of this.missiles.items) m.n = 0;
    this.pickups.reset();
  }
  /** Puts out every bomb and seeker in the air. */
  quench() {
    for (const b of this.bombs.items) this.douse(b);
    for (const m of this.missiles.items) this.spend(m);
  }
  spend(m: Missile) {
    m.life = 0;
    m.body.visible = false;
  }
  /** Something that comes a beat later, unless everything is cleared away first. */
  later(t: number, go: () => void) {
    this.due.push({ t, go });
  }
  /** Sets a barrel off after a moment; a shorter fuse wins. */
  light(b: Barrel, fuse: number) {
    if (b.alive) b.fuse = b.fuse < 0 ? fuse : Math.min(b.fuse, fuse);
  }
  /** One of the Arrow's seekers. `big` is how many times its plain size it is, `life` the seconds it flies. */
  seek(from: THREE.Vector3, v: THREE.Vector3, target: Target | null, big = 1, life = 1.9) {
    const m = this.missiles.claim();
    m.p.copy(from);
    m.v.copy(v);
    m.t = target;
    m.life = life;
    m.n = 0;
    m.body.visible = true;
    m.body.scale.setScalar(1.3 * big);
    return m;
  }
  /** The bomb gathers in front of the nose for as long as its button is held, each ship's out of what its bomb is made of, so that it
      can be seen to grow. `k` is how big it is, 0 to 1, and `n` how many steps it has grown. */
  gather(kind: BombKind, nose: THREE.Vector3, aim: THREE.Vector3, k: number, n: number, dt: number) {
    const h = this.inHand,
      a = (this.held = Math.max(0, this.held) + dt),
      fx = this.fx,
      [r, g, bl] = BOMBS[kind].spark,
      p = _hand.copy(nose).addScaledVector(aim, 1.2 + k * 1.1);
    _q.setFromUnitVectors(_z, aim);
    if (kind === 'siege') {
      // the boulder itself, small, turning in its own fire
      h.rock ??= this.meteors.pop() ?? this.meteor();
      const m = h.rock.mesh,
        u = m.material.uniforms;
      p.y += 1.7; // over its broad bow, or the hull would hide it
      m.visible = true;
      m.position.copy(p);
      m.scale.setScalar(0.95 * k);
      m.rotation.set(a * 2.2, a * 1.4, 0);
      u.uT.value = a;
      u.uWind.value.copy(aim);
      if (Math.random() < 0.5) this.salvo.fire.add(p.x + rand(-0.4, 0.4) * k, p.y + 0.3 * k, p.z + rand(-0.4, 0.4) * k, 0, 3, 0, rand(0.14, 0.24), 0.8 * k, 0.4 * k, 0.8);
    } else if (kind === 'whirl') {
      if (!h.whirl) (h.whirl = this.whirls.pop() ?? this.whirl()).begin();
      h.whirl.fly(p.addScaledVector(aim, 0.6), aim, 1.2 + 2.8 * k);
      h.whirl.update(dt);
    } else if (kind === 'well') {
      if (!h.hole) (h.hole = this.holes.pop() ?? this.hole()).begin();
      h.hole.set(p, 1, 0, 1.5 * k);
      h.hole.update(dt);
    } else if (kind === 'swarm') {
      // seekers wheeling in a ring, one more with each step. Upgraded, it is what swoop.ts makes of it
      const own = !!this.ways?.swoop.hold(p, _q, k, n, a);
      h.darts.forEach((d, i) => {
        d.visible = !own && i < n + 3;
        if (!d.visible) return;
        const t = a * 5 + (i / (n + 3)) * TAU;
        d.position.copy(p).add(_to.set(Math.cos(t), Math.sin(t), 0).multiplyScalar(0.7 + k * 0.75).applyQuaternion(_q));
        d.quaternion.copy(_q);
        d.scale.setScalar(0.3 + 0.22 * k);
      });
    } else if (kind === 'seam') {
      // its crosses, stacked close together one behind the other and turning, one more with each step
      for (let i = 0; i < HAND; i++)
        for (let j = 0; j < 2; j++) {
          const bar = h.bars[i * 2 + j];
          bar.visible = i <= n;
          bar.position.copy(p).addScaledVector(aim, i * 0.55);
          bar.quaternion.copy(_q).multiply(_turn.setFromAxisAngle(_z, a * 2 + i * 0.35 + (j * Math.PI) / 2));
          bar.scale.set(0.07, (0.8 + k * 1.5) * (1 - i * 0.09), 0.07);
        }
    } else if (kind === 'storm') {
      // a knot of lightning that thickens
      if (Math.random() < 0.45 + n * 0.1) this.salvo.crackle(p, 0.35 + k * 0.95, 1 + (n > 2 ? 1 : 0));
      fx.spark(p.x, p.y, p.z, rand(-14, 14) * k, rand(-14, 14) * k, rand(-14, 14) * k, 0.1, 0.07, r, g, bl, 0, 4);
    } else if (Math.floor(a / 0.14) !== Math.floor((a - dt) / 0.14)) this.salvo.tear(p, aim, 0.3 + k * 0.9, 0, 0.24); // the Shard's: a crack in the air that keeps opening wider
    // light is drawn in to it, more and faster as it grows
    if (Math.random() < 0.3 + k * 0.5) {
      const t = rand(TAU),
        d = 1.6 + k * 2.4;
      _to.set(Math.cos(t) * d, Math.sin(t) * d, 0).applyQuaternion(_q);
      fx.spark(p.x + _to.x, p.y + _to.y, p.z + _to.z, -_to.x * 5, -_to.y * 5, -_to.z * 5, 0.18, 0.05 + k * 0.05, r, g, bl, 0, 0);
    }
  }
  /** The one at the nose is as big as it gets. */
  brim(kind: BombKind) {
    const [r, g, b] = BOMBS[kind].spark;
    this.fx.flash(_hand.x, _hand.y, _hand.z, 3, 0.16, r, g, b);
    this.fx.shock(_hand.x, _hand.y, _hand.z, 4.5, 0.3, r, g, b, false);
  }
  /** It was thrown, or forgotten. */
  letGo() {
    if (this.held < 0) return;
    this.held = -1;
    this.ways?.swoop.letGo();
    const h = this.inHand;
    if (h.whirl) (h.whirl.hide(), this.whirls.push(h.whirl));
    if (h.hole) (h.hole.hide(), this.holes.push(h.hole));
    if (h.rock) ((h.rock.mesh.visible = false), this.meteors.push(h.rock));
    h.whirl = h.hole = h.rock = null;
    for (const p of [...h.darts, ...h.bars]) p.visible = false;
  }
  /** `n` is its size, 0 to `bombSizes`. */
  launch(from: THREE.Vector3, dir: THREE.Vector3, extra: number, target: Target | null, kind: ChassisConfig['bomb'], n = 0, home = false, prey: readonly Target[] = []) {
    const b = this.bombs.claim();
    b.n = n;
    b.p.copy(from);
    b.v.copy(dir).multiplyScalar(CFG.bombSpeed * (kind === 'siege' ? 0.74 : kind === 'whirl' ? 0.8 : kind === 'seam' ? 1.1 : 1) + (kind === 'seam' ? 0 : extra));
    b.kind = kind;
    b.core.tint.copy(BOMBS[kind].core);
    b.well = b.laid = b.blown = b.stood = 0;
    b.pull = -1;
    b.most = this.up('seam') + CFG.seamMore * n;
    b.along.copy(dir);
    b.t = target;
    b.home = home;
    b.prey = prey;
    b.life = home ? LOCK.chase : CFG.bombLife;
    b.age = 0;
    b.core.visible = false; // `update` shows what this kind is made of
    if (b.rock) b.rock.mesh.visible = false;
    b.whirl?.hide();
    b.hole?.hide();
    if (kind === 'whirl') (b.whirl ??= this.whirls.pop() ?? this.whirl()).begin();
    else if (kind === 'siege') b.rock ??= this.meteors.pop() ?? this.meteor();
    else if (kind === 'well') (b.hole ??= this.holes.pop() ?? this.hole()).begin();
    return b;
  }
  /** Puts a bomb out. With `burst` its whirlwind or black hole plays out its ending; without, it is simply gone. */
  douse(b: Bomb, burst = false) {
    b.life = 0;
    for (const p of b.bars) p.visible = false;
    b.core.visible = false;
    if (b.rock) b.rock.mesh.visible = false;
    for (const o of [b.whirl, b.hole]) burst ? o?.die() : o?.hide();
  }
  /** Puts the next stitch of a seam down where its head is. */
  lay(b: Bomb) {
    const s = b.row[b.laid++];
    s.p.copy(b.p);
    s.t = b.age;
  }
  /** Draws a seam: each stitch is a tall cross facing along the row, slapped down one bar after the other, and a thread
      crosses from the foot of one to the head of the next. Pulling tight, a cross snaps shut and its thread goes straight. */
  private sewn(b: Bomb) {
    _q.setFromUnitVectors(_z, b.along);
    const step = seamStep(b);
    for (let i = 0; i < SEAM; i++) {
      const s = b.row[i],
        // a big one opens out like a horn: at full width from the start, its first crosses would bar the whole view
        width = 15 * (1 + (wider(b.n) - 1) * smooth(0, 7, i)),
        up = i < b.laid,
        gone = b.pull - CFG.seamWait - i * step, // seconds since this one went off
        shut = clamp(gone / 0.12, 0, 1);
      for (let k = 0; k < 2; k++) {
        const bar = b.bars[i * 3 + k];
        bar.visible = up && shut < 1;
        if (!bar.visible) continue;
        const grown = smooth(0, 0.07, b.age - s.t - k * 0.06),
          tight = b.pull > 0 ? 1 + Math.sin(b.pull * 90 + i) * 0.03 : 1;
        bar.position.copy(s.p);
        bar.quaternion.copy(_q).multiply(_turn.setFromAxisAngle(_z, (k ? 1 : -1) * (Math.PI / 4) * (1 - shut * 0.9)));
        bar.scale.set(0.3 + shut * 0.9, Math.max(0.01, width * grown * (1 - shut) * tight), 0.3);
      }
      const thread = b.bars[i * 3 + 2],
        next = b.row[i + 1];
      thread.visible = i + 1 < b.laid && gone < 0.35;
      if (!thread.visible) continue;
      // the thread's two ends, slack out on the crosses' feet and heads, drawn in to the middle as it tightens
      const slack = (1 - smooth(0, CFG.seamWait, b.pull)) * width * 0.35;
      _to.set(slack, -slack, 0).applyQuaternion(_q).add(s.p);
      _side.set(slack, slack, 0).applyQuaternion(_q).add(next.p);
      thread.position.copy(_to).add(_side).multiplyScalar(0.5);
      const far = _side.sub(_to).length() || 1;
      thread.quaternion.setFromUnitVectors(_z, _side.divideScalar(far));
      const fat = b.pull > 0 ? 0.3 * (1 - clamp(gone / 0.35, 0, 1)) : 0.14;
      thread.scale.set(fat, fat, far);
    }
  }
  /** One stitch going off: sparks race in along all four arms, then burst out along the line. */
  snap(p: THREE.Vector3, along: THREE.Vector3, big = 1) {
    const fx = this.fx,
      [r, g, b] = BOMBS.seam.spark;
    _q.setFromUnitVectors(_z, along);
    fx.flash(p.x, p.y, p.z, 7 * big, 0.14, r, g + 0.6, b + 0.6);
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2,
          d = (3 + i * 1.3) * big;
        _to.set(Math.cos(a) * d, Math.sin(a) * d, 0).applyQuaternion(_q);
        fx.spark(p.x + _to.x, p.y + _to.y, p.z + _to.z, -_to.x * 7, -_to.y * 7, -_to.z * 7, 0.15, 0.2, r, g, b, 0, 0);
      }
    for (let i = 0; i < 8; i++) {
      const v = (i % 2 ? 1 : -1) * rand(25, 60) * big;
      fx.spark(p.x, p.y, p.z, along.x * v + rand(-3, 3), along.y * v + rand(-3, 3), along.z * v + rand(-3, 3), rand(0.25, 0.45), 0.16, r, g + 1, b + 0.8, 0, 2);
    }
  }
  /** Moves one bomb. It leans toward the target it was fired at, but far less than the cannon's bolts do. */
  fly(b: Bomb, dt: number) {
    b.life -= dt;
    b.age += dt;
    if (b.t && b.t.alive) {
      const sp = b.v.length();
      _to.copy(b.t.pos).sub(b.p).normalize().multiplyScalar(sp);
      b.v.lerp(_to, 1 - Math.exp(-(b.home ? 5 + b.age * 16 : 3.5) * dt)).setLength(sp); // locked on, it bends harder the longer it flies, so it can't circle
    }
    b.p.addScaledVector(b.v, dt);
  }
  update(dt: number, ahead: number, t: number, ship: THREE.Vector3) {
    for (let i = this.due.length - 1; i >= 0; i--) if ((this.due[i].t -= dt) <= 0) this.due.splice(i, 1)[0].go();
    for (const b of this.bombs.items) {
      b.whirl?.update(dt); // also after its bomb is spent: the ending outlives it
      b.hole?.update(dt);
      if (b.life <= 0) continue;
      this.shape(b, ahead, dt);
    }
    this.missiles.items.forEach((m, i) => {
      if (m.life <= 0) return;
      // a seeker: a small dart corkscrewing in, wider as it gets going, so eight of them braid their ribbons
      const turn = m.life * 13 + i * 2.4,
        wide = smooth(1.9, 1.6, m.life) * 1.1;
      _to.copy(m.v).normalize();
      _side.set(_to.z, 0, -_to.x).normalize().multiplyScalar(Math.cos(turn) * wide);
      _side.y += Math.sin(turn) * wide;
      m.body.position.copy(m.p).addScaledVector(m.v, ahead).add(_side);
      m.body.quaternion.setFromUnitVectors(_z, _to);
      // its ribbon: where it has been, newest first
      const q = m.body.position,
        l = m.trail;
      if (m.n === 0 || (q.x - l[0]) ** 2 + (q.y - l[1]) ** 2 + (q.z - l[2]) ** 2 > 0.6) {
        l.copyWithin(3, 0, (TRAIL - 1) * 3);
        q.toArray(l, 0);
        m.n = Math.min(m.n + 1, TRAIL);
      }
    });
    this.salvo.update(dt, r => this.trails(r));
    this.pickups.update(dt, t, ship);
  }
  /** The seekers' ribbons. One that has gone off is still reeled in from its far end. */
  private trails(r: Ribbons) {
    this.ways?.trails(r);
    for (const m of this.missiles.items) {
      if (m.life <= 0) m.n = Math.max(0, m.n - 1);
      if (m.n < 2) continue;
      r.start();
      if (m.life > 0) r.to(m.body.position.x, m.body.position.y, m.body.position.z, 0.5, 1.7, 0.42, 0.3, 1, 1);
      for (let i = 0; i < m.n; i++) {
        const k = 1 - i / m.n; // hot red at the dart, deep crimson where it fades
        r.to(m.trail[i * 3], m.trail[i * 3 + 1], m.trail[i * 3 + 2], 0.2 + 0.6 * k, 0.5 + 1.2 * k, 0.03 + 0.34 * k * k, 0.05 + 0.2 * k * k, k * k, 0.4 + 0.6 * k);
      }
      r.end();
    }
  }
  /** What each bomb is while it flies and while it hangs. None is another one recoloured:
      swarm  a small bright pod, gone in a blink as it opens
      siege  a craggy rock split by glowing cracks, turning end over end in its own flames (salvo.ts)
      well   a black ball inside a flat spinning disc, which opens wide as it pulls (the look is in heavens.ts)
      whirl  a small whirlwind lying on its side, drilling its way there, which stands up where it lands, as tall as a tower (winds.ts)
      storm  no body at all: a knot of lightning that never holds still (salvo.ts)
      seam   a row of tall crosses standing in the air, laced together (`sewn`)
      Holding makes each of them bigger, and each in its own way: more seekers in more rings, a boulder, a wider hole with a
      stream falling into it for each step, a wider and taller whirlwind, a wider knot, and a longer, taller row. */
  private shape(b: Bomb, ahead: number, dt: number) {
    const p = b.core.position.copy(b.p).addScaledVector(b.v, ahead),
      [r, g, bl] = BOMBS[b.kind].spark,
      a = b.age,
      big = wider(b.n),
      born = smooth(0, 0.12, a),
      fx = this.fx;
    if (b.kind === 'seam') {
      this.sewn(b);
      if (b.pull < 0) fx.spark(p.x, p.y, p.z, 0, 0, 0, 0.2, 0.3, r, g, bl, 0, 0);
      return;
    }
    if (b.kind === 'siege' && b.rock) {
      const m = b.rock.mesh,
        u = m.material.uniforms;
      m.visible = true;
      m.position.copy(p);
      const size = born * (1 + b.n * 0.24 * smooth(0, 0.4, a)); // it grows as it goes, or a boulder would fill the view on its way out
      m.scale.setScalar(1.65 * size);
      m.rotation.set(a * 4.2, a * 2.7, 0);
      u.uT.value = a;
      u.uWind.value.copy(b.v).normalize();
      // flames peel off it and are left behind; embers fall out of them
      for (let i = 0; i < 2; i++) {
        const back = -rand(dt);
        this.salvo.fire.add(p.x + b.v.x * back + rand(-0.6, 0.6), p.y + b.v.y * back + rand(-0.6, 0.6), p.z + b.v.z * back + rand(-0.6, 0.6), b.v.x * 0.35, b.v.y * 0.35 + 1, b.v.z * 0.35, rand(0.2, 0.36), 1.5 * size, 0.8 * size, 0.95);
      }
      fx.spark(p.x, p.y, p.z, rand(-4, 4), rand(-8, -1), rand(-4, 4), rand(0.4, 0.8), 0.18, r, g, bl, 24, 1);
    } else if (b.kind === 'swarm') {
      b.core.visible = true;
      b.core.scale.setScalar(0.75 * born * (1 + b.n * 0.2));
      fx.spark(p.x, p.y, p.z, rand(-3, 3), rand(-3, 3), rand(-3, 3), 0.3, 0.12, r, g, bl, 0, 1.5);
    } else if (b.kind === 'well' && b.hole) {
      // a ball of true black in a ring of light, a disc of matter streaming round it, and the sky dimming toward it
      const hole = b.hole;
      hole.set(p, a, b.well, big * this.ball, CFG.wellTime + CFG.wellLonger * b.n);
      // one bright stream for each step of its size, winding in from well outside the disc
      if (b.well > 0)
        for (let i = 0; i < b.n; i++) {
          const k = (a * 1.7 + i * 0.37) % 1,
            d = hole.ride(a * 5 + (i / b.n) * TAU + k * 4, 6.4 - 4.6 * k, _to, _side),
            v = 40 / Math.sqrt(d);
          for (let j = 0; j < 2; j++) fx.spark(_to.x + rand(-0.3, 0.3), _to.y + rand(-0.3, 0.3), _to.z + rand(-0.3, 0.3), _side.x * v, _side.y * v, _side.z * v, 0.4, 0.34 - j * 0.12, 2.6, 1, 3.8, 0, 0.5);
        }
      for (let i = 0; i < (b.well > 0 ? 3 : 1); i++) {
        // motes riding the disc round and inward
        const d = hole.ride(rand(TAU), rand(1.6, 4.6), _to, _side),
          v = 34 / Math.sqrt(d);
        fx.spark(_to.x, _to.y, _to.z, _side.x * v, _side.y * v, _side.z * v, rand(0.22, 0.4), rand(0.08, 0.16), r, g, bl, 0, 0);
      }
    } else if (b.kind === 'whirl' && b.whirl) {
      this.winds?.paintWhirl(b, b.whirl, ahead);
      // leaves are torn off it as it goes
      if (b.well <= 0) fx.spark(p.x, p.y, p.z, rand(-9, 9), rand(-9, 9), rand(-9, 9), rand(0.3, 0.6), rand(0.1, 0.18), r, g * 0.8, bl * 0.4, 4, 1.5);
    } else {
      // storm: a flickering spark at the heart, and lightning crawling over a ball that isn't there, laid afresh all the time
      b.core.visible = Math.random() < 0.7;
      b.core.scale.setScalar(rand(0.2, 0.45) * born);
      this.salvo.crackle(b.core.position, 1.7 * born * (1 + b.n * 0.16), (Math.random() < 0.6 ? 1 : 2) + (b.n > 2 ? 1 : 0));
    }
  }
  /** Told each time a big bomb goes off again somewhere round where it landed. */
  onAfter: (p: THREE.Vector3, kind: BombKind) => void = () => {};
  /** `n` spots round a burst, one after another, on the ground if that is near and level with the burst if not. */
  private ring(p: THREE.Vector3, floor: number, far: number, n: number, gap: number, go: (at: THREE.Vector3) => void) {
    const low = p.y - floor < far * 1.3,
      turn = rand(TAU);
    for (let i = 0; i < n; i++) {
      const a = turn + i * 2 * (TAU / 5) + rand(-0.2, 0.2), // every other point of a star, so they jump about instead of going round
        at = new THREE.Vector3(p.x + Math.cos(a) * far, p.y, p.z + Math.sin(a) * far),
        ground = this.world.ground(at.x, at.z, p.y + 6);
      if (low && Math.abs(ground - floor) < far) at.y = ground + 1;
      this.due.push({ t: 0.16 + i * gap, go: () => go(at) });
    }
  }
  /** The detonation. Each bomb ends as a different event, not the same ball of light in another colour:
      siege  the plain big blast: fire that rolls out and cools to smoke, lumps of lava on long arcs, dust along the ground
      well   nothing flies out. Everything falls in to a point, then two thin jets shoot up and down from it and slow cinders drift off
      whirl  no light at all: its walls fly apart, leaves, dust and whoever it carried with them, in one flat spiral
      storm  a forked bolt comes down out of the sky onto the spot, and its roots run out where it lands
      swarm  if it hits before it opens, one cone of splinters
      At size `n` each does more of what it does: the ground erupts again in a ring round the crater, once for each;
      the jets go higher and a ring lets go for each; more rings of dust run out from the whirlwind; lightning strikes again round the
      first bolt, once for each. */
  burst(p: THREE.Vector3, floor: number, R: number = CFG.bombBlast, kind: BombKind = 'siege', n = 0) {
    const fx = this.fx,
      big = R / CFG.bombBlast,
      [r, g, b] = BOMBS[kind].spark,
      ball = (out: THREE.Vector3) => {
        const a = rand(TAU),
          y = rand(-1, 1),
          h = Math.sqrt(1 - y * y);
        return out.set(Math.cos(a) * h, y, Math.sin(a) * h);
      };
    fx.light(p.x, p.y + 1, p.z, BOMBS[kind].light, kind === 'swarm' ? 300 : kind === 'storm' ? 360 : 620, 0.6);
    if (kind === 'well') {
      // first everything falls in, while the dark itself shrinks to a point (heavens.ts)...
      for (let i = 0; i < 70; i++) {
        const d = ball(_to),
          far = rand(0.4, 0.8) * R;
        fx.spark(p.x + d.x * far, p.y + d.y * far, p.z + d.z * far, -d.x * far * 3.2, -d.y * far * 3.2, -d.z * far * 3.2, 0.3, rand(0.12, 0.26), r, g, b, 0, 0);
      }
      // ...and a beat later what it swallowed comes back out as two thin jets, and the disc it was is let go as one flat ring
      const at = p.clone();
      this.due.push({
        t: 0.11,
        go: () => {
          fx.flash(at.x, at.y, at.z, 6 * big, 0.16, 2, 1.6, 2.8);
          fx.shock(at.x, at.y, at.z, R * 1.1, 0.4, r * 0.8, g * 0.8, b * 0.8);
          for (let i = 1; i <= n; i++) {
            // smaller rings let go up and down the jets, so a big one ends as a spindle
            const h = Math.ceil(i / 2) * (i % 2 ? 1 : -1) * 0.3;
            this.due.push({ t: 0.07 * i, go: () => fx.shock(at.x, at.y + h * R, at.z, R * (0.85 - Math.abs(h) * 0.6), 0.35, r * 0.5, g * 0.5, b * 0.5) });
          }
          for (let i = 0; i < 70 + n * 14; i++) {
            const e = i % 2 ? 1 : -1,
              v = rand(25, 150) * (1 + n * 0.18);
            fx.spark(at.x + rand(-0.6, 0.6), at.y, at.z + rand(-0.6, 0.6), rand(-2.5, 2.5), e * v, rand(-2.5, 2.5), rand(0.35, 0.65), rand(0.14, 0.32), r + 0.6, g + 0.7, b * 0.8, 0, 1.2);
          }
          for (let i = 0; i < 30; i++) {
            // what is left: slow violet cinders, drifting outward and going out one by one
            const d = ball(_to),
              v = rand(3, 11);
            fx.spark(at.x + d.x * 2, at.y + d.y * 2, at.z + d.z * 2, d.x * v, d.y * v, d.z * v, rand(1, 2), rand(0.1, 0.2), r * 0.8, g * 0.6, b, -1.5, 0.8);
          }
        },
      });
      return;
    }
    if (kind === 'whirl') {
      // what it raised is flung out flat, still going round, one ring after another
      const at = p.clone();
      for (let k = 0; k <= 1 + n; k++)
        this.due.push({
          t: k * 0.07,
          go: () => {
            for (let i = 0; i < 16; i++) {
              const a = ((i + k * 0.5) / 16) * TAU,
                v = R * (1.9 - k * 0.2) * rand(0.9, 1.1),
                x = Math.cos(a),
                z = Math.sin(a),
                y = at.y + (k - 1) * 3.2;
              fx.puff(at.x + x * 3, y, at.z + z * 3, (x - z * 0.7) * v, rand(-1, 3), (z + x * 0.7) * v, rand(0.5, 0.9), rand(1.4, 2.6), 0.84, 0.8, 0.7);
              fx.spark(at.x + x * 3, y, at.z + z * 3, (x - z * 0.7) * v * 1.5, rand(-2, 6), (z + x * 0.7) * v * 1.5, rand(0.5, 0.9), rand(0.12, 0.24), r, g * 0.8, b * 0.4, 5, 1.6);
            }
          },
        });
      return;
    }
    if (kind === 'storm') {
      fx.flash(p.x, p.y, p.z, 5 * big, 0.16, r * 0.8, g * 0.8, b * 0.8);
      // from the sky, or from whatever is overhead
      const top = Math.min(p.y + 80, this.world.roof(p.x, p.z, p.y) - 1, this.world.lid > p.y ? this.world.lid : Infinity);
      this.salvo.strike(new THREE.Vector3(p.x + rand(-14, 14), top, p.z + rand(-14, 14)), p, R, p.y - floor < 5);
      this.ring(p, floor, R * 0.62, n, 0.15, at => {
        const y = Math.min(top, this.world.roof(at.x, at.z, at.y) - 1);
        this.salvo.strike(new THREE.Vector3(at.x + rand(-9, 9), y, at.z + rand(-9, 9)), at, R * 0.4, true, true);
        this.onAfter(at, kind);
      });
      for (let i = 0; i < 40; i++) {
        const d = ball(_to),
          v = rand(30, 90) * big;
        fx.spark(p.x, p.y, p.z, d.x * v, d.y * v, d.z * v, rand(0.12, 0.3), rand(0.06, 0.14), r, g, b, 0, 7);
      }
      return;
    }
    if (kind === 'swarm') {
      fx.flash(p.x, p.y, p.z, 6 * big, 0.16, r * 0.7, g * 0.7, b * 0.7);
      this.salvo.split(p, _side.set(0, 1, 0), R * 0.7, 1.6, 16);
      return;
    }
    fx.flash(p.x, p.y, p.z, 9 * big, 0.16, 2.6, 1.7, 0.8);
    if (p.y - floor < R) fx.shock(p.x, Math.max(floor + 0.6, p.y - 1), p.z, R * 1.3, 0.5, r * 0.35, g * 0.35, b * 0.35);
    this.salvo.erupt(p, floor, R);
    this.ring(p, floor, R * 0.6, n, 0.12, at => {
      this.salvo.erupt(at, at.y - 1, R * 0.42, true);
      fx.light(at.x, at.y + 1, at.z, BOMBS[kind].light, 320, 0.4);
      this.onAfter(at, kind);
    });
    for (let i = 0; i < 50; i++) {
      const d = ball(_to),
        v = rand(18, 62) * big,
        hot = clamp(rand(-0.4, 1), 0, 1);
      fx.spark(p.x, p.y, p.z, d.x * v, d.y * v, d.z * v, rand(0.3, 0.8), rand(0.1, 0.22), r + hot * 0.6, g + hot * 1.6, b + hot * 1.2, 8, 2.6);
    }
    for (let i = 0; i < 14; i++) {
      // the rock it was
      const d = ball(_to),
        v = rand(14, 44) * big;
      fx.shard(p.x, p.y, p.z, d.x * v, Math.abs(d.y) * v + 6, d.z * v, rand(1.2, 2.2), rand(0.4, 1), 0.2, 0.09, 0.06);
    }
  }
}
