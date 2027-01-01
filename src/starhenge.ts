/* SKYHENGE GUARDIANS / starhenge.ts
   Starhenge, as a world: two worlds to swing round, the rivers between them, the pikes that hunt there, and the fight with the Void Whale from the hunt to what is
   left after it. The place itself is in deep.ts, how a ship flies round something in orbit.ts, the pikes in pikes.ts, and the parts of the fight are in files of
   their own: docs/starhenge.md says which. */
import * as THREE from 'three';
import { BOSS, CFG, LOOK, TAU, clamp, damp, rand, smooth } from './config';
import { CRACKED, Deep, GIANT, HIGH, MOON, ORBS } from './deep';
import { FOOT } from './altar';
import { Frolic } from './frolic';
import type { Awake } from './awake';
import { Belly } from './belly';
import { Comet } from './comet';
import { GLOBE } from './globe';
import { Hunt } from './hunt';
import { Joining } from './joining';
import { BLOWHOLE, CHIN } from './leviathan';
import { turnBy } from './loop';
import { ORBIT } from './orbit';
import { Fragment } from './mirror';
import { HEART, UP } from './gut';
import { Works } from './making';
import { Guards } from './guards';
import { Pikes } from './pikes';
import { Jet, OUT } from './shaft';
import { Spout } from './spout';
import { Beyond } from './afar';
import { GL_NOISE, SUN } from './textures';
import { savedPlace } from './saves';
import { PAY } from './upgrades';
import type { Bed } from './altar';
import type { Exit } from './homeward';
import type { Account, Entry, Land } from './lands';
import type { GameManager } from './main';
import type { Making } from './making';
import type { Ribbons } from './salvo';
import type { LandSave, SandMark, Target } from './types';

/** Whose creature is on the rock in the sun. */
const WINS = 'phantom';
/** How far down the river one comes in. */
const ENTER = 0.7;
const V = () => new THREE.Vector3(),
  _e = V(),
  _h = V(),
  _p = new THREE.Quaternion(),
  _q = new THREE.Quaternion(),
  _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  _go = V(),
  _see = V(),
  _tow = V(),
  _near = { z: 0, x: 0, y: 0, deep: 0, bone: 0, off: V() },
  _lens = { z: 0, x: 0, y: 0, deep: 0, bone: 0, off: V() };

export class Starhenge implements Land {
  readonly id = 'starhenge';
  readonly timed = false;
  readonly far = true;
  deep!: Deep;
  pikes!: Pikes;
  /** What keeps the crystals of the hunt. */
  guards!: Guards;
  /** What keeps the crystals on the awake world. */
  keepers!: Guards;
  hunt!: Hunt;
  /** And what the whale does when nobody hunts it. */
  frolic!: Frolic;
  /** What comes by now and then once that is so. */
  comet!: Comet;
  /** Its inside. */
  belly!: Belly;
  /** How far the fight with the whale has come: the hunt, its open mouth, the inside of it, the way out, and after that. */
  stage: 'hunt' | 'gulp' | 'belly' | 'race' | 'free' = 'hunt';
  /** Seconds in that. */
  private at = 0;
  /** Home's planet, in the sky. */
  private beyond!: Beyond;
  /** What is over the picture for a moment: how much of it, which way that goes, how fast, and what happens when it is shut. */
  private veil!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private veilTo = 0;
  private veilRate = 1;
  private then: (() => void) | null = null;
  /** Seconds since the ship was lost, or -1. */
  private outT = -1;
  /** Lights flown through one after another, and seconds left to reach the next. */
  private chain = 0;
  private chainT = 0;
  /** Seconds far from the river and from every world. */
  private adrift = 0;
  private shut = { near: 0.3, far: 1800 };
  /** Seconds to the next knock of ice, and to the next breath of the sun. */
  private iceT = 0;
  private songT = 0;
  marks: readonly Target[] = [];
  /** What is still to be built of the great world as it is once the whale is free. It is done bit by bit, during the fight. */
  private rest: Works<Awake> | null = null;

  constructor(private readonly game: GameManager) {}
  /** Builds the whole of it, which takes a second or more, with places to stop on the way. */
  static *make(game: GameManager): Making<Starhenge> {
    const land = new Starhenge(game);
    yield* land.raise();
    return land;
  }
  private *raise(): Making<void> {
    const { game } = this,
      { world, scene, renderer } = game;
    this.deep = world.deep = new Deep(world, renderer, game.fx, () => game.skiff.twin(WINS), new Joining(game));
    // home's own planet hangs in the sky here
    while (world.planet.paint(renderer)) yield 'wait';
    this.beyond = new Beyond(renderer, GL_NOISE, SUN);
    yield* this.beyond.ready();
    this.sees();
    yield 'wait';
    yield* this.deep.raise();
    this.pikes = new Pikes(this.deep.root, this.deep.way(), this.deep.orbit);
    yield* this.deep.awake.paint();
    if (game.progress.done(this.id)) yield* this.deep.awake.raise();
    else this.rest = new Works(this.deep.awake.raise());
    game.ahead(scene);
    const { orbit } = this.deep;
    this.piece = new Fragment(this.id, game);
    this.piece.onTake = () => game.progress.takePiece(this.id);
    orbit.onFling = k => this.thrown(k);
    orbit.onTouch = (n, hard) => {
      if (hard < 6) return;
      game.rig.shake(clamp(hard / 60, 0.1, 0.5));
      game.audio.thud(0.5);
      if (hard > 34 && orbit.near !== this.deep.whale.hull) game.skiff.damage(8, n.x, n.z);
    };
    const belt = this.deep.belt(),
      play = this.deep.play(),
      { sun, airs, whale, feast } = this.deep,
      hunt = (this.hunt = new Hunt(whale, belt.way, belt.inward, this.deep.lairs(), game.audio, play)),
      frolic = (this.frolic = new Frolic(whale, play.pools, HIGH, game.audio));
    this.deep.root.add(frolic.root);
    this.deep.awake.hear(frolic.heard);
    frolic.onSplash = (p, up, head) => {
      const [d, pan] = this.heard(p),
        k = smooth(5500, 500, d);
      game.audio.breach((head ? 0.9 : 0.5) * k, pan);
      game.rig.shake((head ? 0.35 : 0.2) * k);
      if (head && up > 0) {
        game.audio.leviathan(k, pan);
        this.breathed = 23; // and it blows at the top of its leap
      }
    };
    frolic.onCatch = () => {
      game.audio.whoosh(1);
      game.audio.pierce();
      game.rig.punch(9);
      game.wave(game.skiff.pos, 0.6);
    };
    frolic.onLeave = () => {
      orbit.carried = false;
      orbit.swift = Math.max(orbit.swift, 3);
      game.skiff.kick(0.5);
      game.audio.whoosh(0.6);
    };
    this.comes();
    this.deep.root.add(hunt.root);
    this.guards = new Guards(this.deep.root, hunt.posts(), p => {
      for (const o of ORBS) if (p.distanceTo(o.at) < o.R + 14) p.sub(o.at).setLength(o.R + 14).add(o.at);
    });
    this.guards.onGone = m => this.scatter(m.pos, m.vel);
    const { blight, orb } = this.deep.awake,
      { ground } = orb;
    this.keepers = new Guards(this.deep.root, blight.posts, p => {
      const d = ground!.clear(p);
      if (d < 10) p.addScaledVector(ground!.off(p, _e), 10 - d);
    });
    this.keepers.onGone = m => this.scatter(m.pos, m.vel);
    for (const fish of [this.pikes, this.guards, this.keepers]) {
      fish.onAim = p => game.audio.lockOn(p.x, p.z);
      fish.onDart = p => game.audio.dart(p.x, p.z);
      fish.onBite = (_p, way) => this.bitten(way);
    }
    yield;
    const belly = (this.belly = new Belly(game.audio));
    this.deep.root.add(this.spout.mesh, this.jet.mesh);
    scene.add(belly.root);
    yield;
    yield* belly.raise();
    this.veil = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uC: { value: new THREE.Vector4() } }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform vec4 uC; void main(){ gl_FragColor = uC; }' }),
    );
    this.veil.frustumCulled = this.veil.visible = false;
    this.veil.renderOrder = 100;
    scene.add(this.veil);
    belly.onHurt = (way, much) => this.bashed(way, much);
    belly.onStar = at => this.light(at);
    belly.onGate = at => {
      // that is as far as whoever is lost comes back to
      game.wave(at, 1);
      game.rig.shake(0.5);
      game.mark();
    };
    belly.chamber.onBeat = out => {
      if (!out) return game.audio.heartSwell(1);
      game.audio.pulse();
      game.rig.shake(0.35);
      game.wave(HEART.at, 0.8);
    };
    belly.onClench = k => {
      game.audio.clench(k);
      game.rig.shake(0.45 + 0.4 * k);
      game.rig.punch(3 + 5 * k);
      // what was on the walls comes off them
      for (let i = 0; i < 26; i++) {
        const p = _c.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(90, 170)).add(game.skiff.pos),
          v = _d.subVectors(p, HEART.at).setLength(-60).addScaledVector(UP, rand(120, 260));
        game.fx.spark(p.x, p.y, p.z, v.x, v.y, v.z, rand(0.6, 1.3), rand(0.12, 0.34), 3, 1.7, 0.6, 0, 0.4);
      }
    };
    belly.onBreak = (p, left, heart) => {
      this.shatter(p, left);
      game.pay(PAY.crystal, p);
      if (left || !heart) return;
      // what lived on it goes with the void
      for (const m of belly.spindles.marks) if (m.alive && belly.spindles.hurt(m, 99)) this.felled(m);
      // the heart is free: it only remains to be let out
      game.audio.leviathan(1, 0);
      game.fx.flash(HEART.at.x, HEART.at.y, HEART.at.z, 150, 1.2, 3, 1.9, 0.9);
      game.boss(null);
    };
    blight.onBreak = (i, p) => {
      this.shatter(p, blight.left);
      game.audio.bloom(i);
      this.burst(p, 90, 70, [0.6, 2.2, 1.6], 0.2, 1.8);
      if (!game.progress.healed.includes(i)) game.pay(PAY.well, p);
      game.progress.heal(i);
    };
    this.marks = [...this.pikes.marks, ...this.guards.marks, ...this.keepers.marks, ...sun.marks, ...hunt.marks, ...belly.marks, ...blight.marks, ...this.comet.marks];
    orbit.lure = sun.heart;
    const heard = (p: THREE.Vector3) => this.heard(p);
    airs.onBolt = p => {
      const [d, pan] = heard(p);
      game.audio.rumble(clamp(1.15 - d / 480, 0.15, 1), pan, d / 700);
    };
    whale.onCall = p => {
      const [d, pan] = heard(p);
      game.audio.leviathan(clamp(1.3 - d / 4000, 0.25, 1), pan);
    };
    hunt.mends.onMend = belly.mends.onMend = (at, helped) => this.mended(at, helped);
    hunt.onStart = () => game.boss(`The ${BOSS.whale}`);
    hunt.onHurt = (way, much) => this.bashed(way, much);
    feast.onCall = () => {
      const [d, pan] = heard(whale.head);
      game.audio.leviathan(clamp(1.6 - d / 6000, 0.5, 1), pan);
      game.rig.shake(0.3);
    };
    // it is before whoever it was looking for, and its mouth opens
    feast.onFind = () => {
      const [, pan] = heard(whale.head);
      game.audio.leviathan(1, pan);
      game.audio.breach(0.7, pan);
      game.rig.shake(0.5);
    };
    // a world breaks: it is seen first, and heard and felt after that
    feast.onCrack = p => {
      const [d, pan] = heard(p);
      game.audio.riven(p.x, p.z, 1.6);
      game.audio.breach(clamp(1.5 - d / 4000, 0.4, 1), pan);
      game.fx.flash(p.x, p.y, p.z, 1500, 1.4, 1.5, 1.4, 3);
      game.fx.shock(p.x, p.y, p.z, 2600, 3.2, 1, 0.9, 2.6, false);
      game.rig.shake(clamp(1.6 - d / 2500, 0.35, 1));
      game.rig.punch(8);
    };
    feast.onBite = p => {
      const [d, pan] = heard(p);
      game.audio.breach(clamp(1.7 - d / 4000, 0.5, 1), pan);
      game.audio.rumble(1, pan, 0.4);
      game.rig.shake(clamp(1.4 - d / 3000, 0.3, 0.9));
    };
    hunt.onBreak = (p, left) => {
      this.shatter(p, left);
      game.pay(PAY.crystal, p);
      if (!left) this.go('gulp');
    };
    sun.onBreak = (p, left) => {
      game.fx.flash(p.x, p.y, p.z, 26, 0.35, 1.6, 0.9, 3);
      game.fx.shock(p.x, p.y, p.z, 24, 0.6, 1.4, 0.8, 2.8, false);
      this.burst(p, 40, 46, [1.5, 0.8, 2.9]);
      game.audio.splinter(p.x, p.z);
      game.wave(p, 0.8);
      game.rig.shake(left ? 0.3 : 0.6);
      game.hitstop = CFG.hitstop;
      if (left) return;
      const { x, y, z } = sun.heart;
      game.fx.flash(x, y, z, 48, 0.5, 2.4, 1.7, 3);
      game.fx.shock(x, y, z, 90, 1.1, 1.8, 1.1, 2.8, false);
      this.burst(sun.heart, 90, 80, [2.4, 1.6, 2.2]);
      game.audio.riven(x, z, 1.2);
      game.rig.punch(8);
    };
    sun.onTake = () => game.found(WINS);
  }
  readonly clock = null; // not a race
  get fallen() {
    return GIANT.at;
  }
  get bar(): Land['bar'] {
    const { belly, hunt } = this;
    return this.stage === 'belly' ? [belly.health, belly.left, false, belly.of] : [hunt.health, hunt.left, false, hunt.marks.length];
  }
  /** Past a crystal at 200 m/s, a gun that reaches as far as anywhere else has half a second. */
  get sight() {
    return this.stage === 'belly' ? (this.belly.deep ? 3 : 2) : 2.4;
  }
  get tune(): Land['tune'] {
    switch (this.stage) {
      case 'hunt':
        return ['hunt', !this.hunt.begun ? 0 : this.hunt.ridden ? 0.8 : 0.5];
      case 'race':
        return ['collapse', 0.74];
      case 'free':
        return ['deep'];
      default:
        return ['belly', 0.74];
    }
  }
  /** Where one comes in, for as long as one is still there and nothing has been fought. Once the whale is free, there, by the moon it throws the ship to, and on top of the
      awake world. */
  exits(): readonly Exit[] | null {
    const { stage, hunt, game } = this;
    if (stage === 'free') return (this.ways ??= [this.first(), this.byMoon(), this.onTop()]);
    if (stage !== 'hunt') return null;
    const { x, y, z } = (this.way ??= [this.first()])[0];
    return !hunt.begun || (hunt.left === hunt.marks.length && game.skiff.pos.distanceToSquared(_e.set(x, y, z)) < 700 ** 2) ? this.way : null;
  }
  private way: readonly Exit[] | null = null;
  private ways: readonly Exit[] | null = null;
  /** A ring there that faces whoever looks from `eye`. */
  private exit(at: THREE.Vector3, eye: THREE.Vector3, bed: Bed = { soil: 0x7f78a8 }): Exit {
    return { x: at.x, y: at.y, z: at.z, yaw: Math.atan2(eye.x - at.x, eye.z - at.z), bed };
  }
  /** Ahead on the river, and off to its side. */
  private first() {
    const s = this.deep.streams[1],
      eye = s.spot(ENTER, 0, 6, V()),
      way = s.spot(ENTER + 0.1, 0, 0, V()).sub(eye).normalize();
    return this.exit(V().copy(eye).addScaledVector(way, 330).addScaledVector(_e.crossVectors(way, UP).normalize(), -95).addScaledVector(UP, 26), eye);
  }
  /** Between there and the great world, a little to the side of that. */
  private byMoon() {
    const eye = this.moonside(V()),
      way = V().subVectors(GIANT.at, eye).normalize();
    return this.exit(V().copy(eye).addScaledVector(way, 300).addScaledVector(_e.crossVectors(way, UP).normalize(), 90), eye);
  }
  /** Over the ground near the top of the awake world, where a ring that hangs straight stands as it should. */
  private onTop() {
    const { globe } = this.deep.awake,
      { n } = globe.glade,
      at = V(),
      // straight down from over there to where the round world is
      under = (x: number, z: number) => {
        let y = GIANT.at.y + GLOBE.R;
        for (let i = 0; i < 4; i++) y = GIANT.at.y + Math.sqrt(Math.max(0, (GLOBE.R + Math.max(globe.height(at.set(x, y, z).sub(GIANT.at).normalize()), GLOBE.sea)) ** 2 - (x - GIANT.at.x) ** 2 - (z - GIANT.at.z) ** 2));
        return y;
      },
      x = GIANT.at.x + n.x * (GLOBE.R + 24),
      z = GIANT.at.z + n.z * (GLOBE.R + 24);
    return this.exit(V().set(x, under(x, z) + FOOT, z), _e.copy(MOON.at), { soil: 0x8f9668, ground: under });
  }
  /** Where the ship is thrown to: over the moon, on its lit side. */
  private moonside(to: THREE.Vector3) {
    const up = V().subVectors(MOON.at, this.deep.feast.home).normalize();
    return to.copy(SUN).addScaledVector(up, -SUN.dot(up)).setLength(MOON.R + 60).add(MOON.at);
  }
  /** Down the river toward the great world, with all of it ahead. */
  enter({ from: kept }: Entry) {
    const { game, deep } = this,
      { skiff, camera } = game,
      s = deep.streams[1],
      from = ENTER;
    game.bay.pickups.clear(() => true);
    game.eclipse = game.eclipseTo = 0;
    this.shut = { near: camera.near, far: camera.far };
    camera.far = 16000;
    camera.updateProjectionMatrix();
    deep.begin();
    this.pikes.begin();
    deep.sun.clear(!game.locker.has(WINS));
    this.iceT = this.songT = 0;
    this.belly.leave();
    this.hunt.begin();
    this.freed = game.progress.done('starhenge');
    this.sees();
    if (this.freed) this.guards.clearOut();
    else this.guards.begin();
    this.frolic.begin(false);
    this.comet.begin(false);
    this.hang(false);
    this.warmed = 0;
    this.keepers.clearOut();
    if (this.freed) this.release();
    this.go(this.freed ? 'free' : 'hunt');
    this.outT = -1;
    this.then = null;
    this.veilTo = this.veil.material.uniforms.uC.value.w = 0;
    this.veil.visible = false;
    deep.root.visible = true;
    game.boss(null);
    game.mist.big = 2.3;
    game.mist.near = 0.22;
    this.chain = this.chainT = this.adrift = 0;
    s.spot(from, 0, 6, _a);
    s.spot(from + 0.1, 0, 0, _b).sub(_a).normalize();
    skiff.reset(_a.x, _a.z, Math.atan2(-_b.x, -_b.z));
    skiff.pos.copy(_a);
    skiff.mark.copy(_a);
    game.haze = 1;
    document.body.classList.add('home'); // no clock: the line at the top says what to do
    if (kept?.at === 'belly') {
      this.inside(kept.broken);
      return game.rig.pitch;
    }
    return Math.asin(clamp(_b.y, -1, 1));
  }
  end() {
    const { camera, mist } = this.game;
    mist.big = mist.near = 1;
    mist.tint.setRGB(1, 1, 1);
    this.belly.leave();
    this.comet.begin(false);
    this.hang(false);
    this.veil.visible = false;
    this.deep.end();
    this.game.boss(null);
    this.pikes.begin();
    this.guards.clearOut();
    this.game.skiff.swept = false;
    Object.assign(camera, this.shut);
    camera.updateProjectionMatrix();
  }
  update(dt: number, them: number, playing: boolean) {
    const { game, deep } = this,
      { orbit, current } = deep,
      { rig, inp, skiff: s } = game;
    deep.feel(s.pos);
    deep.sun.awake = playing && !s.dead;
    const now = deep.update(dt, game.camera.position, s.pos, s.vel);
    deep.awake.blight.update(dt, this.stage === 'free');
    if (deep.woken >= 0) this.keepers.update(dt, s, playing && this.stage === 'free');
    if (now.met && playing) {
      game.audio.whoosh(0.8);
      game.rig.punch(3);
    }
    if (playing && !s.dead) this.touches(dt, now.pierced);
    if (playing) rig.hold(deep.airs.heat * 0.3);
    if (playing) {
      const yaw = inp.yaw,
        d = rig.pitch - inp.pitch;
      let to = orbit.level(yaw, inp.pitch, dt);
      // falling at a world nose first, the nose comes up before the ground does
      if (orbit.near && s.fwd > 20) {
        const { R, reach, ground } = orbit.near,
          low = ground ? -0.12 - 1.45 * smooth(12, 80, ground.clear(s.pos) - s.speed * 0.25) - 9 * orbit.free : -0.1 - 1.32 * smooth(reach * 0.05, reach * 0.7, orbit.high) * smooth(R * 3, 0, s.speed * 2);
        if (to < low) to = damp(to, low, 3.2 * orbit.held, dt);
      }
      inp.pitch = clamp(to, LOOK.down, LOOK.up);
      rig.pitch = clamp(to + d, LOOK.down, LOOK.up);
      const b = s.dead ? undefined : deep.take(s.pos);
      if (b) this.light(b.at);
      if ((this.chainT -= dt) <= 0) this.chain = 0;
      const rock = s.dead || s.phased || this.stage === 'race' ? undefined : (deep.rock(s.pos) ?? deep.sun.rock(s.pos));
      if (rock) {
        _a.subVectors(s.pos, rock.at);
        const d = _a.length() || 1;
        _a.divideScalar(d);
        if ('loose' in rock && rock.loose) {
          deep.knock(rock, s.vel, _a);
          this.burst(rock.at, 14, 22, [0.9, 0.65, 0.5]);
          game.audio.thud(0.25);
          game.rig.shake(0.16);
        } else game.shove(_a.x, _a.y, _a.z, rock.r + 1.6 - d, 0.2);
      }
      this.adrift = orbit.shut || orbit.near || current.off < 300 || orbit.lured < Infinity || orbit.homing || deep.sun.off < 1600 ? 0 : this.adrift + dt;
      if (this.stage !== 'belly') this.giant(dt);
      if (deep.woken >= 0 && !s.dead) this.hills(dt);
      else deep.awake.feel(dt, s.pos, s.vel, true);
      if (current.deep > 0.5) s.boost = Math.min(s.st.cell, s.boost + dt * 0.35);
    }
    this.pikes.update(them, s, playing && !deep.feast.on && !this.hunt.ridden && !this.guards.after && this.stage === 'hunt');
    this.tale(dt, playing);
  }
  /** Home's planet in the sky, with the void on the lands that it still has in this save. */
  private sees() {
    this.beyond.paint(id => this.game.progress.done(id));
  }
  private go(stage: Starhenge['stage']) {
    this.stage = stage;
    this.at = 0;
  }
  /** Covers the picture, does something nobody should see, and uncovers it. */
  private cover(r: number, g: number, b: number, sec: number, then: () => void) {
    if (this.then) return;
    this.veil.material.uniforms.uC.value.set(r, g, b, 0);
    this.veilTo = 1;
    this.veilRate = 1 / sec;
    this.then = then;
  }
  /** What comes after what: the whale opens its mouth, the ship is inside it, then out again to the moon, and it is free. */
  private tale(dt: number, playing: boolean) {
    const { game, deep, belly, hunt } = this,
      { skiff: s } = game,
      { whale } = deep,
      c = this.veil.material.uniforms.uC.value as THREE.Vector4;
    c.w = clamp(c.w + Math.sign(this.veilTo - c.w) * Math.min(Math.abs(this.veilTo - c.w), this.veilRate * dt), 0, 1);
    this.veil.visible = c.w > 0;
    if (c.w === 1 && this.then) {
      const { then } = this;
      this.then = null;
      this.veilTo = 0;
      then();
    }
    if (this.outT >= 0 && (this.outT += dt) > 1.5) {
      this.outT = -1;
      this.back();
    }
    belly.root.visible && belly.update(dt, s, playing);
    if (this.rest && this.stage === 'belly' && this.rest.step(3)) {
      this.rest = null;
      game.ahead(deep.awake.root); // and what draws it is ready before it is seen
    }
    this.toss();
    this.spout.update();
    this.stream(dt);
    this.piece.update(dt, playing);
    if (!playing) return;
    this.at += dt;
    if (this.stage === 'gulp') this.swallowed(dt);
    else if (this.stage === 'belly') {
      // across the room there is nothing to pull a ship anywhere, and it is wide
      if (deep.orbit.shut) deep.orbit.shut.pace = belly.deep ? 2.1 : 1.75;
      if (belly.free > OUT.takes) this.driven(dt);
    } else if (this.stage === 'race') {
      // it is thrown all the way to the moon, faster than any ship flies, and whoever leaves the view alone has that ahead
      const to = _a.subVectors(this.landing, s.pos),
        far = to.length(),
        pace = clamp(far, 200, 560);
      s.vel.lerp(to.multiplyScalar(pace / far), 1 - Math.exp(-7 * dt));
      deep.orbit.swift = pace / s.st.cruise;
      s.safe = Math.max(s.safe, 0.5);
      // on the way there the storm goes down off the great world, and the view goes over to that
      if (this.at > 0.5 && deep.woken < 0) this.wake();
      this.watch(dt, _b.copy(this.landing).lerp(GIANT.at, smooth(1, 3.5, this.at)));
      this.sparkle(dt);
      if (far < 260 || this.at > 12) this.home();
    } else if (this.stage === 'free') {
      this.blow(dt);
      // whoever has just come out sees the storm go down off the great world
      if (deep.woken < 11) this.watch(dt, GIANT.at);
      const { orbit } = deep;
      this.chase(dt);
      this.frolic.update(dt, s, !s.dead && !this.comet.riding && (!orbit.near || (orbit.near === whale.hull && orbit.over(whale.hull, s.pos) > 60)) && orbit.lured === Infinity);
      if ((orbit.carried = this.frolic.riding)) {
        game.rig.hold(0.6);
        // the song goes through a world, and whoever rides it round it
        for (const o of orbit.orbs) {
          const over = o === CRACKED ? 999 : orbit.over(o, s.pos);
          if (over < 150) s.pos.addScaledVector(_a.subVectors(s.pos, o.at).normalize(), (150 - over) * (1 - Math.exp(-7 * dt)));
        }
      }
      // it opens its mouth for whoever flies at it, and whoever goes in has it all over again
      const to = whale.throat(_a, _q),
        off = _b.subVectors(to, s.pos),
        ahead = -off.dot(_c.set(0, 0, 1).applyQuaternion(_q)),
        side = Math.sqrt(Math.max(0, off.lengthSq() - ahead * ahead));
      whale.welcome = ahead > 0 && ahead < 1400 && side < 330 + ahead * 0.3 && s.vel.dot(off) > 0 ? 1 : 0;
      if (Math.abs(ahead) < 200 && side < 120 && whale.body.gape > 0.35) {
        this.cover(0, 0, 0, 0.32, () => {
          this.go('hunt');
          // while it lasts there is a world again for it to eat
          deep.feast.clear();
          deep.wake(-1);
          deep.stars.set(false);
          this.frolic.begin(false);
          this.comet.begin(false);
          deep.wreck.show(false);
          this.hang(false);
          hunt.begin(0.2);
          this.guards.begin();
          const b = deep.beads[2].at;
          this.place(_b.copy(b).addScaledVector(_a.subVectors(b, GIANT.at).normalize(), 30), _c.subVectors(deep.beads[3].at, b), 1.6, GIANT.at);
        });
      }
    }
  }
  /** The last of them has gone. It swims off, comes back with its mouth open under the cracked world, and then for the ship. */
  private swallowed(dt: number) {
    const { game, deep } = this,
      { skiff: s } = game,
      { feast, whale, orbit } = deep;
    if (s.dead) return;
    // whether that world is in sight, round the edge of the great one
    const up = _c.subVectors(s.pos, GIANT.at),
      high = up.length() - GIANT.R,
      low = -Math.acos(Math.min(1, (GIANT.R + 160) / (GIANT.R + Math.max(160, high)))),
      sight = _d.subVectors(feast.home, s.pos).normalize().dot(up.normalize()) > Math.sin(low) + 0.12;
    if (!feast.on) {
      // it gives whoever is round the back a while to come and see
      if (this.at > 1.6 && !feast.gone) this.watch(dt, feast.home);
      if (this.at > (sight || feast.gone ? 1.6 : 8)) feast.call(s.pos);
      this.seen.copy(whale.body.bones[14]);
      return;
    }
    const { camera } = game,
      sees = (p: THREE.Vector3) => _d.copy(p).project(camera).z < 1 && Math.abs(_d.x) < 0.8 && _d.y > -0.2 && _d.y < 0.95;
    camera.getWorldDirection(feast.look);
    feast.crown.set(0, 1, 0).applyQuaternion(camera.quaternion);
    // the whale as it goes there, the world it is after, what is left of that, and then the whale again
    const to = feast.taken ? whale.throat(_a) : feast.eaten ? (feast.coming ? whale.throat(_a) : whale.body.bones[15]) : feast.comes && whale.left > 2600 ? whale.body.bones[14] : feast.home;
    this.seen.lerp(to, 1 - Math.exp(-(feast.taken ? 5 : feast.coming ? 2.4 : 1.6) * dt));
    // down in the air of that world there is nothing of it to be seen, only felt: the ground shakes harder and harder, and lights up under the cloud
    const down = feast.torn < 0 && !feast.eaten && s.pos.distanceTo(feast.home) < CRACKED.R + 520;
    if (!down) this.watch(dt, this.seen);
    else game.rig.still += dt;
    if (down && feast.quake) {
      const k = feast.quake;
      game.rig.shake(0.05 + 0.3 * k * k);
      if ((this.shook -= dt) < 0) {
        this.shook = 1.5 - 0.9 * k;
        game.audio.quake(0.25 + 0.7 * k);
        game.rig.shake(0.2 + 0.5 * k);
      }
    }
    if (feast.coming && !feast.found) feast.found = sees(whale.throat(_b));
    if (feast.torn >= 0 && !feast.taken) {
      // nothing holds a ship there any more
      orbit.shut ??= { orbs: [GIANT], pace: 3.4 };
      // as it breaks it blows whoever is near it off, clear of what comes up through it
      const d = s.pos.distanceTo(feast.home),
        pace = 460 * smooth(2300, 1500, d) * smooth(0, 0.4, feast.torn);
      if (feast.torn < 9 && pace > 1) {
        _b.subVectors(s.pos, feast.home).setLength(pace * dt);
        const inward = -s.vel.dot(_a.copy(_b).normalize());
        s.pos.add(_b);
        if (inward > 0) s.vel.addScaledVector(_a, inward * Math.min(1, pace / 200) * (1 - Math.exp(-2 * dt)));
        for (const t of s.trails) t.carry(_b);
      }
    }
    if (feast.eaten && !feast.pull) orbit.shut = { orbs: [GIANT], pace: 1.5 };
    if (!feast.pull) return;
    // it has hold of the ship: nothing else has
    orbit.shut = { orbs: [], pace: 1.5 };
    const off = s.pos.distanceTo(GIANT.at);
    if (off < GIANT.R + 25) s.pos.sub(GIANT.at).setLength(GIANT.R + 25).add(GIANT.at);
    const k = smooth(0, 2.5, feast.pull);
    whale.throat(_a);
    game.rig.shake(0.3 * k);
    this.breathe(dt, _a, k);
    if (feast.done) this.cover(0, 0, 0, 0.35, () => this.inside());
  }
  private readonly seen = V();
  private shook = 0;
  /** Whoever leaves the view alone has it turned, slowly, to what goes on. The first touch of it takes it back. */
  private watch(dt: number, p: THREE.Vector3) {
    const { rig, camera, helm } = this.game,
      k = smooth(0.7, 2.2, (rig.still += dt));
    if (!k || (helm.plane && helm.lever)) return; // Plane flies where the view goes
    const l = _a.subVectors(p, camera.position).normalize(),
      off = _b.subVectors(camera.position, GIANT.at),
      low = 0.08 - Math.acos(Math.min(1, (GIANT.R + 90) / off.length())),
      at = l.dot(off.normalize());
    // what is behind the great world is looked for just over its edge
    if (at < Math.sin(low)) l.addScaledVector(off, -at).setLength(Math.cos(low)).addScaledVector(off, Math.sin(low));
    l.applyQuaternion(_q.copy(camera.quaternion).invert());
    const right = Math.atan2(l.x, -l.z),
      up = Math.atan2(l.y, Math.hypot(l.x, l.z)) - 0.1,
      most = 0.75 * k * dt;
    turnBy(rig, clamp(right * 1.5 * dt * k, -most, most), Math.abs(right) < 2 ? clamp(up * 1.5 * dt * k, -most, most) : 0);
  }
  /** The whale's breath whirls the ship round on its way in, and harder on its way out. It rights itself in time to be flown again. */
  private toss() {
    const { game, stage, deep, belly } = this,
      { skiff: s } = game,
      { feast } = deep;
    s.thrown = s.dead
      ? 0
      : stage === 'gulp'
        ? smooth(0.4, 3, feast.pull) * 0.9
        : stage === 'belly' && belly.shaft.riding
          ? 0.75
          : stage === 'race' && this.at < 3.4 && s.pos.distanceTo(this.landing) > 1500
            ? 1
            : 0;
    // whoever is drawn in or thrown out has no say in how fast, all the way there
    s.swept = !s.dead && ((stage === 'gulp' && feast.pull > 0) || (stage === 'belly' && belly.free > OUT.takes) || stage === 'race');
    const turn = Math.floor(s.spun / TAU + 0.25);
    if (turn !== this.turned && s.whirl > 0.15 && turn > 0) game.audio.tumble(s.whirl, turn % 2 ? 1 : -1);
    this.turned = turn;
  }
  private turned = 0;
  /** Everything loose goes with its breath. */
  private breathe(dt: number, to: THREE.Vector3, k: number) {
    const { fx, skiff: s } = this.game;
    this.breath += dt * 90 * k;
    for (; this.breath > 1; this.breath--) {
      const p = _c.set(rand(-60, 60), rand(-45, 45), rand(-60, 60)).add(s.pos),
        v = _d.subVectors(to, p).setLength(rand(260, 420));
      fx.spark(p.x, p.y, p.z, v.x, v.y, v.z, rand(0.4, 0.9), rand(0.06, 0.16), 2.2, 1.5, 0.8, 0, 0.3);
    }
  }
  private breath = 0;
  /** Puts the ship somewhere else, going that way. */
  private place(at: THREE.Vector3, way: THREE.Vector3, swift: number, over?: THREE.Vector3) {
    const { game } = this,
      { skiff: s, rig, inp } = game,
      { orbit } = this.deep,
      { shut } = orbit;
    orbit.begin();
    orbit.shut = shut;
    orbit.swift = swift;
    s.pos.copy(at);
    s.mark.copy(at);
    const go = _d.copy(way).normalize();
    s.vel.copy(go).multiplyScalar(s.st.cruise * swift);
    if (over) orbit.stand(_c.subVectors(at, over).normalize());
    go.applyQuaternion(orbit.back);
    s.yaw = rig.yaw = inp.yaw = Math.atan2(-go.x, -go.z);
    rig.pitch = inp.pitch = clamp(Math.asin(clamp(go.y, -1, 1)), LOOK.down, LOOK.up);
    rig.snap = true;
    s.safe = Math.max(s.safe, 1.2);
  }
  /** The room has shut: all there is in it goes up through the roof, and the ship with it. */
  private driven(dt: number) {
    const { game, deep, belly } = this,
      { shaft, free } = belly,
      s = game.skiff,
      was = shaft.riding;
    if (s.dead) return;
    shaft.drive(dt, s, free, _go, _see);
    if (shaft.riding && !was) {
      game.audio.geyser(2.6);
      game.audio.leviathan(1, 0);
      game.rig.punch(14);
      game.wave(s.pos, 1);
    }
    s.vel.lerp(_go, 1 - Math.exp(-(shaft.riding ? 9 : 1 + 5 * smooth(OUT.takes, OUT.takes + 0.8, free)) * dt));
    deep.orbit.swift = Math.max(1, shaft.pace / s.st.cruise);
    s.safe = Math.max(s.safe, 0.5);
    game.rig.shake(shaft.riding ? 0.32 : 0.12);
    this.face(dt, _see, 3.2 * smooth(OUT.takes, OUT.takes + 0.7, free));
    if (shaft.done) this.cover(2.4, 1.8, 0.9, 0.12, () => this.out());
  }
  /** Turns the view to something at once, up to so many radians a second. */
  private face(dt: number, p: THREE.Vector3, most: number) {
    const { rig, camera } = this.game,
      l = _a.subVectors(p, camera.position).normalize().applyQuaternion(_q.copy(camera.quaternion).invert()),
      right = Math.atan2(l.x, -l.z),
      up = Math.atan2(l.y, Math.hypot(l.x, l.z));
    turnBy(rig, clamp(right * 4 * dt, -most * dt, most * dt), Math.abs(right) < 2 ? clamp(up * 4 * dt, -most * dt, most * dt) : 0);
  }
  private inside(broken: readonly number[] = []) {
    const { game, deep, belly } = this;
    this.go('belly');
    this.guards.clearOut();
    deep.feast.clear(true); // it has let go of the ship, and whoever went down with that world was there before it was all gone
    deep.root.visible = false;
    deep.orbit.shut = { orbs: [], pace: 1.75 }; // nothing pulls in there: the heart can be flown round from anywhere
    belly.enter(game.skiff, broken);
    this.place(_a.copy(game.skiff.pos), belly.again(game.skiff), 1.75);
    game.boss(`The ${BOSS.whale}`);
    deep.dim();
    game.mark();
  }
  /** Out through the top of its head, with everything it had eaten. */
  private out() {
    const { game, deep, belly, hunt } = this,
      { whale } = deep;
    this.go('race');
    this.pikes.begin(); // what the void had in the rivers goes with it
    this.rest?.finish(); // what is left of it is done while the picture is white
    deep.awake.blight.begin(true, game.progress.healed);
    this.keepers.begin();
    belly.leave();
    deep.root.visible = true;
    deep.light();
    hunt.release();
    deep.feast.clear(true);
    deep.wreck.show(true);
    deep.orbit.shut = { orbs: [], pace: ORBIT.most }; // no world pulls on it for as long as that takes
    // it lies on the far side of what is left of the world, with its back to the moon, and the ship goes past the islands on its way there
    const up = V().subVectors(MOON.at, deep.feast.home).normalize(),
      way = V().set(0, 1, 0).addScaledVector(up, -up.y).normalize(),
      at = V().copy(deep.feast.home).addScaledVector(up, -1100).addScaledVector(_a.crossVectors(way, up), 900),
      // down by its lit side
      go = V().subVectors(this.moonside(this.landing), at).normalize();
    // the top of its head faces the way it throws the ship, so that whoever looks back looks straight down the hole they came out of, and it all but stands still for that
    way.addScaledVector(go, -way.dot(go)).normalize();
    whale.speed = whale.pace = 14;
    whale.float(_a.copy(at).addScaledVector(go, -BLOWHOLE.y).addScaledVector(way, CHIN - BLOWHOLE.z), way, go);
    whale.to.copy(whale.at).addScaledVector(way, 30000);
    whale.back.copy(go);
    whale.body.place(BLOWHOLE.z, 0, BLOWHOLE.y, at);
    this.hole.copy(at);
    // the ship begins down in it, and is seen to come out
    const from = V().copy(at).addScaledVector(go, -BLOWHOLE.deep * 0.75);
    this.place(from, go, ORBIT.most, _b.subVectors(from, way));
    this.spout.blow(at, go, _c.copy(way).multiplyScalar(whale.speed), 1);
    whale.exhale(1, 7);
    deep.stars.rise(at, go);
    this.breathed = 0;
    game.rig.still = 1;
    this.burst(at, 130, 160, [3, 1.9, 0.7], 0.8, 2.4);
    this.burst(at, 70, 90, [1.6, 1.9, 3], 0.9, 2);
    for (const [r, t] of [[160, 0.9], [420, 1.6], [900, 2.6]] as const) game.fx.shock(at.x, at.y, at.z, r, t, 2.6, 1.8, 1, false);
    game.fx.flash(at.x, at.y, at.z, 240, 0.5, 3, 2.2, 1.1);
    game.wave(at, 1);
    game.audio.burstOut();
    game.audio.breach(1, 0);
    game.audio.leviathan(1, 0);
    game.rig.punch(20);
    game.rig.shake(1);
    game.skiff.hull = game.skiff.st.hull;
  }
  /** The ship finds its own way from here, and the whale goes back to swimming round the worlds. */
  private home() {
    const { deep } = this;
    this.go('free');
    // the stars that came along go on without it
    const { pos } = this.game.skiff;
    this.burst(pos, 80, 130, [2.8, 1.9, 0.9], 0.7, 2.2);
    this.game.wave(pos, 0.8);
    this.game.audio.chime(7);
    deep.orbit.shut = null;
    if (deep.woken < 0) this.wake();
    this.frolic.begin(true);
    this.comet.begin(true);
    this.hang(true);
    this.game.earn(3000);
    // out of the stars before the ship: the whale itself is a long way behind by now
    this.game.pay(PAY.whale, _c.copy(this.game.skiff.vel).setLength(45).add(pos));
    if (this.freed) return;
    this.freed = true;
    this.game.cleared(this.id);
  }
  /** The comet, and what everything else does about it. */
  private comes() {
    const { game } = this,
      { orbit, feast, whale, sun } = this.deep,
      { fx, audio, rig } = game,
      swims = [4, 9, 14, 19].map(i => ({ at: whale.body.bones[i], r: 620, solid: 200 })),
      shoals = [{ at: GIANT.at, r: GIANT.R + 780, solid: GIANT.R + 130 }, { at: MOON.at, r: MOON.R + 420, solid: MOON.R + 60 }, { at: feast.home, r: 1300, solid: 500 }, { at: sun.heart, r: 700, solid: 200 }, ...swims],
      // what flies off it goes on with it
      spray = (p: THREE.Vector3, n: number, v: number, [r, g, b]: readonly [number, number, number], vel: THREE.Vector3, size = 1) => {
        for (let i = 0; i < n; i++) {
          const a = rand(TAU),
            e = rand(-1, 1),
            k = Math.sqrt(1 - e * e) * rand(0.3, 1) * v;
          fx.spark(p.x, p.y, p.z, vel.x + Math.cos(a) * k, vel.y + e * v, vel.z + Math.sin(a) * k, rand(0.5, 1.3), rand(0.1, 0.28) * size, r, g, b, 0, 0.3);
        }
      };
    this.comet = new Comet(GIANT.at, () => shoals, {
      come: p => audio.cometFar(this.heard(p)[1]),
      by: p => audio.cometBy(1, this.heard(p)[1]),
      ride: on => {
        if (on) {
          audio.whoosh(0.9);
          rig.punch(7);
          game.wave(game.skiff.pos, 0.5);
          orbit.shut = { orbs: [], pace: 1.5 };
          this.hummed = 0;
          return;
        }
        orbit.shut = null;
        // it is left with the speed of it
        orbit.swift = Math.max(orbit.swift, 2.6);
        audio.whoosh(0.4);
      },
      tell: p => audio.cometTell(this.heard(p)[1]),
      hit: (way, much) => {
        if (much) return this.bashed(way, much);
        audio.thud(0.4);
        rig.shake(0.2);
      },
      burst: (p, r, vel) => {
        fx.flash(p.x, p.y, p.z, 3 + r * 1.6, 0.16, 1.2, 2, 2.6);
        spray(p, 16 + r * 2, 26 + r * 3, [1, 1.9, 2.6], vel, 0.8 + r * 0.12);
        for (let i = 0; i < 7; i++) {
          _d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(10, 30)).add(vel);
          fx.puff(p.x, p.y, p.z, _d.x, _d.y, _d.z, rand(0.5, 1), r * rand(0.7, 1.3), 0.32, 0.5, 0.62);
        }
        audio.lumpBurst(p.x, p.z, clamp(r / 6, 0.5, 1));
      },
      close: p => audio.lumpBy(this.heard(p)[1]),
      wish: (p, n, all) => {
        audio.wish(n, all);
        game.pay(PAY.wish, p);
        spray(p, 10, 24, [3, 2, 0.7], game.skiff.vel, 0.9);
        rig.punch(all ? 5 : 1.5);
        if (all) game.wave(p, 0.5);
        game.skiff.boost = Math.min(game.skiff.st.cell, game.skiff.boost + 0.12);
      },
      slab: (p, left, vel) => {
        const { x, y, z } = p;
        fx.flash(x, y, z, 26, 0.2, 0.9, 1.7, 2.4);
        fx.shock(x, y, z, 46, 0.7, 0.4, 0.9, 1.4, false);
        spray(p, 70, 62, [1, 1.9, 2.7], vel, 1.9);
        spray(p, 30, 40, [3, 1.8, 0.6], vel, 1.6);
        for (let i = 0; i < 18; i++) {
          _d.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).setLength(rand(8, 46)).add(vel);
          fx.puff(x, y, z, _d.x, _d.y, _d.z, rand(0.8, 1.8), rand(5, 12), 0.3, 0.5, 0.66);
        }
        audio.slabOff(6 - left, this.heard(p)[1]);
        game.wave(p, 1);
        rig.shake(0.45);
        rig.punch(3);
        game.hitstop = CFG.hitstop;
        game.addFlow(1);
        game.earn(200);
        game.pay(PAY.slab, p);
      },
      open: (p, vel) => {
        const { x, y, z } = p;
        fx.flash(x, y, z, 84, 0.45, 2.6, 1.7, 0.7);
        fx.flash(x, y, z, 34, 0.9, 2.4, 1.9, 1.1);
        for (const [r, t] of [[90, 0.7], [240, 1.2], [560, 2]] as const) fx.shock(x, y, z, r, t, 1.3, 0.85, 0.35, false);
        spray(p, 150, 120, [3, 1.9, 0.6], vel, 2.4);
        spray(p, 70, 70, [1.2, 2, 2.8], vel, 1.8);
        audio.cometOpen();
        game.wave(p, 1);
        rig.shake(0.85);
        rig.punch(13);
        game.hitstop = CFG.hitstop * 1.6;
        game.addFlow(2);
        game.earn(1500);
        game.fuel();
        game.skiff.safe = Math.max(game.skiff.safe, 2);
      },
      pour: p => game.pay(PAY.comet / 3, p),
      tow: by => game.tow(by),
    });
    this.comet.bolts = () => game.bolts.pool.items;
    this.deep.root.add(this.comet.root);
  }
  private hummed = 0;
  private hums = 0;
  private chase(dt: number) {
    const { game, deep, comet } = this,
      { skiff: s, camera, rig } = game,
      { orbit } = deep,
      tall = Math.tan((camera.fov * Math.PI) / 360);
    comet.update(dt, s, orbit.free < 0.2 && !s.dead && !this.then, camera.quaternion, Math.atan(tall * camera.aspect));
    if (comet.took > 0.002) {
      orbit.tow = comet.took;
      orbit.bend(comet.bend);
    }
    if (comet.goal) orbit.goal = comet.goal;
    if (!comet.riding) return;
    rig.hold(0.12);
    if ((this.hummed -= dt) < 0) {
      this.hummed = 1.5;
      game.audio.cometTail(this.hums++);
    }
  }
  /** How far off that is, and to which side. */
  private heard(p: THREE.Vector3) {
    const { camera, skiff } = this.game,
      d = p.distanceTo(skiff.pos);
    return [d, clamp(_h.subVectors(p, camera.position).applyQuaternion(_p.copy(camera.quaternion).invert()).x / d, -0.8, 0.8)] as const;
  }
  /** All the way to the moon the stars it had eaten go along with the ship, out of the blowhole and past it. */
  private stream(dt: number) {
    const on = this.stage === 'race' ? smooth(0, 0.3, this.at) : this.stage === 'free' ? smooth(1.6, 0, this.at) * Math.min(1, this.jetOn * 9) : 0;
    this.jetOn = on;
    const { pos } = this.game.skiff,
      go = _go.subVectors(this.landing, this.hole),
      far = go.length();
    go.divideScalar(far || 1);
    const x = _b.crossVectors(go, _c.set(0.2, 1, 0.1)).normalize(),
      y = _c.crossVectors(x, go),
      from = _d.subVectors(pos, this.hole).dot(go) - 500;
    this.jet.rush(dt, on, 1700, (s, a, r, at, way) => {
      // a wide sleeve round the way there, turning as it goes, with the ship in the middle
      const off = from + s, // out of the hole itself, and wider from there
        R = (26 + 190 * r * r) * smooth(-250, 900, off),
        b = a + s * 0.0016;
      at.copy(this.hole).addScaledVector(go, from + s).addScaledVector(x, Math.cos(b) * R).addScaledVector(y, Math.sin(b) * R);
      way.copy(go);
    });
  }
  private jetOn = 0;
  private readonly jet = new Jet(240, 1250, 1.7);
  /** The ship is on its way up out of the blowhole, where the skin of the whale stops nothing. */
  private get rising() {
    return this.stage === 'race' && this.at < 0.9;
  }
  /** Where the blowhole was when it blew. */
  private readonly hole = V();
  /** Sparks come off the ship as it goes. */
  private sparkle(dt: number) {
    const { fx, skiff: s, rig } = this.game;
    this.breath += dt * 110;
    for (; this.breath > 1; this.breath--) {
      const a = rand(TAU),
        r = rand(3, 16),
        p = _c.copy(s.pos).add(_d.set(Math.cos(a) * r, Math.sin(a) * r, rand(-6, 6)).applyQuaternion(this.deep.orbit.tilt));
      fx.spark(p.x, p.y, p.z, s.vel.x * 0.55 + rand(-26, 26), s.vel.y * 0.55 + rand(-26, 26), s.vel.z * 0.55 + rand(-26, 26), rand(0.5, 1.3), rand(0.12, 0.34), 3, 2, 0.9, 0, 0.6);
    }
    rig.shake(0.22 * smooth(3.5, 0, this.at));
  }
  private readonly spout = new Spout();
  /** Where the ship is thrown: close by the moon. */
  private readonly landing = V();
  private piece!: Fragment;
  private breathed = 0;
  /** It blows now and then. Whoever is over it at the time gets a push. */
  private blow(dt: number) {
    const { game } = this,
      { skiff: s } = game,
      { body, way, speed } = this.deep.whale;
    if ((this.breathed += dt) < 26) return;
    this.breathed = 0;
    const at = body.place(BLOWHOLE.z, 0, BLOWHOLE.y, _a, _q),
      up = _b.set(0, 0.93, 0.36).applyQuaternion(_q);
    this.spout.blow(at, up, _c.copy(way).multiplyScalar(speed), 0.42);
    this.deep.whale.exhale(0.6, 2.4);
    const [d, pan] = this.heard(at);
    game.audio.breach(smooth(3000, 200, d) * 0.6, pan);
    if (at.distanceTo(s.pos) < 90) s.vel.addScaledVector(up, 120);
  }
  /** It has been freed once in this save. The world it ate stays gone from then on. */
  freed = false;
  /** The great world wakes. */
  private wake(ago = 0) {
    this.rest?.finish();
    this.rest = null;
    this.deep.wake(ago);
  }
  /** All of it as it is once that has been done, with nobody to fight. */
  private release() {
    this.pikes.begin();
    this.deep.awake.blight.begin(true, this.game.progress.healed);
    this.keepers.begin();
    this.hunt.release();
    this.deep.feast.clear(true);
    this.wake(99);
    this.hunt.float(0.2);
    this.frolic.begin(true);
    this.comet.begin(true);
    this.breathed = 12;
    this.deep.stars.set(true);
    this.deep.wreck.show(true);
    this.hang(true);
  }
  /** The piece of the broken mirror, under the hollow island, or nothing there. */
  private hang(on: boolean) {
    const { room, out } = this.deep.wreck;
    this.piece.set(on && !this.game.progress.pieces.includes(this.id), room.x, room.y, room.z, out);
  }
  /** The hull is gone: dark for a moment, and then on from the same part of it. What was broken stays broken. */
  down() {
    if (this.outT >= 0) return;
    const { game } = this,
      { skiff: s } = game,
      p = s.pos;
    this.outT = 0;
    s.dead = true;
    s.reveal(false);
    game.fx.shatter(p.x, p.y, p.z, s.vel.x, s.vel.z);
    game.audio.boom();
    game.rig.shake(0.8);
  }
  private back() {
    const { game, deep, belly } = this,
      { skiff: s } = game;
    const { x, y, z } = s.pos;
    s.reset(x, z, s.yaw);
    s.pos.set(x, y, z);
    s.safe = 2.5;
    if (this.stage === 'belly') {
      const way = belly.again(s);
      this.place(_a.copy(s.pos), way, 1.5);
    } else {
      const b = deep.beads[2].at,
        up = _a.subVectors(b, GIANT.at).normalize();
      this.place(_b.copy(b).addScaledVector(up, 30), _c.subVectors(deep.beads[3].at, b), 1.5, GIANT.at);
    }
  }
  /** A crystal goes. */
  private shatter(p: THREE.Vector3, left: number) {
    const { game } = this;
    game.fx.flash(p.x, p.y, p.z, 60, 0.45, 2.6, 0.9, 2.4);
    game.fx.shock(p.x, p.y, p.z, 60, 0.7, 2.2, 0.7, 2.4, false);
    this.burst(p, 80, 90, [2.6, 0.9, 2.2], 0.6, 2.4);
    this.burst(p, 50, 50, [2.6, 1.7, 0.7], 0.6, 2);
    game.audio.splinter(p.x, p.z);
    game.audio.leviathan(left ? 0.6 : 1, 0);
    game.wave(p, 1);
    game.rig.shake(0.5);
    game.hitstop = CFG.hitstop;
    game.addFlow(1);
    game.earn(500);
    game.fuel();
  }
  /** Seconds left of coming round after meeting it head on. */
  private vault = 0;
  /** The whale: nothing flies through it. */
  private giant(dt: number) {
    const { game, deep } = this,
      { skiff: s } = game,
      { whale, orbit } = deep;
    const n = whale.near(s.pos, _near),
      { hull } = whale,
      own = !deep.feast.on && (this.stage === 'hunt' || this.stage === 'gulp' || this.stage === 'free'),
      was = orbit.near === hull ? orbit.held : 0,
      hunting = own && this.stage !== 'free';
    // it can be flown round like a world, and takes along whatever is near its hide. While it is hunted that begins far out for whoever is headed for it: to a ship that closes in on it it lies still, so
    // that what is on it can be aimed at. Not to one that is after a crystal it only passes by, or down at a world
    whale.carry(n, _tow);
    const reach = this.stage !== 'hunt' || (this.hunt.elsewhere(s.pos, game.lock) && n.deep < -40) ? 0 : orbit.goal ? smooth(1150, 700, -n.deep) : smooth(560, 300, -n.deep);
    orbit.tow = hunting && !s.dead ? damp(orbit.tow, reach * (orbit.near && orbit.near !== hull ? 1 - orbit.held : 1), this.stage === 'hunt' ? 3 : 12, dt) : 0;
    _tow.multiplyScalar(_tow.length() < 40 ? (hunting ? orbit.tow : was) : 0);
    if (dt > 0) this.hunt.tow.copy(_tow).divideScalar(dt);
    this.hunt.update(dt, s, n, own);
    hull.R = s.pos.distanceTo(hull.at) + n.deep;
    // (whoever flies at its open mouth isn't held off it)
    orbit.extra = own && !whale.welcome && n.deep > -hull.reach * 1.3 ? hull : null;
    orbit.goal = own && (hunting || !was) && !s.dead ? this.hunt.ahead(s.pos, s.vel) : null;
    if (_tow.lengthSq() > 0) {
      s.pos.add(_tow);
      for (const t of s.trails) t.carry(_tow);
      // and what it has fired, or a shot straight at something there would go past behind it
      if (hunting) this.game.tow(_tow);
    }
    this.guards.update(dt, s, this.stage === 'hunt' && !deep.feast.on, _tow);
    if (this.rising) return;
    if (s.dead || s.phased || deep.feast.pull || ((this.stage === 'free' || deep.feast.on) && n.z > CHIN * 0.3 && whale.body.gape > 0.2)) return;
    // off its chin the lens comes round with the ship, or that would go on into its face
    if ((this.vault = Math.max(0, this.vault - dt)) > 0) {
      _a.set(0, 1, 0).applyQuaternion(whale.body.ways[n.bone]);
      _a.addScaledVector(n.off, -_a.dot(n.off));
      if (_a.length() > 0.25) {
        _a.normalize().applyQuaternion(_q.copy(game.camera.quaternion).invert());
        const most = 3 * dt * smooth(0, 0.3, this.vault),
          right = Math.atan2(_a.x, -_a.z);
        turnBy(game.rig, clamp(right * 5 * dt, -most, most), Math.abs(right) < 2 ? clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)) * 5 * dt, -most, most) : 0);
      }
    }
    if (n.deep < -2.5) return;
    // along its skin a ship slides: none of its speed is lost, and nothing breaks
    const speed = s.vel.length(),
      into = -s.vel.dot(n.off);
    s.pos.addScaledVector(n.off, n.deep + 2.5);
    if (into <= 0) return;
    s.vel.addScaledVector(n.off, into + 0.9);
    // and whoever meets it head on goes up and over its back, from its very chin too
    if (into > speed * 0.35) {
      _a.set(0, 1, 0).applyQuaternion(whale.body.ways[n.bone]);
      s.vel.addScaledVector(n.off, into * 0.4).addScaledVector(_a.addScaledVector(n.off, -_a.dot(n.off)), into);
      if (n.z > CHIN * 0.7) this.vault = 1.1;
    }
    s.vel.setLength(speed * 0.995);
    if (into > 6) s.onScrape(n.off.x, n.off.z, clamp(speed / 160, 0.2, 0.8), clamp(into / 60, 0.1, 0.7));
  }
  /** Over the great world and down in it: its ground takes a ship along, and never breaks it. */
  private hills(dt: number) {
    const { game, deep } = this,
      { skiff: s } = game,
      { awake, orbit } = deep,
      { ground } = awake.orb;
    const leaves = awake.feel(dt, s.pos, s.vel, false);
    if (!ground || s.pos.distanceTo(GIANT.at) > 800) return;
    const d = ground.clear(s.pos),
      speed = s.vel.length();
    if (d < 13) {
      const n = ground.off(s.pos, _a),
        k = smooth(13, 3, d),
        into = -s.vel.dot(n);
      // it is held off softly first
      s.pos.addScaledVector(n, 16 * k * k * dt + Math.max(0, 2.6 - d));
      if (into > 0) {
        s.vel.addScaledVector(n, d < 2.8 ? into + 0.6 : into * (1 - Math.exp(-7 * k * dt)));
        if (d < 2.8 && into > 5 && !s.phased) s.onScrape(n.x, n.z, clamp(speed / 160, 0.2, 0.8), clamp(into / 60, 0.1, 0.6));
      }
    }
    if (awake.ring(s.pos, _b)) {
      s.pos.add(_b);
      const n = _b.normalize(),
        into = -s.vel.dot(n);
      if (into > 0) s.vel.addScaledVector(n, into * 1.3);
      if (into > 8) game.audio.thud(0.3);
    }
    // through the top of a tree: it is heard, and felt in the hands
    if ((this.leafT -= dt) < 0 && leaves > 0.25 && speed > 8) {
      this.leafT = 0.22;
      game.audio.rustle();
      game.rig.shake(0.03 + 0.06 * leaves * smooth(20, 90, speed));
    }
    // low over water it throws up spray, and over what grows a dust of light
    const skim = smooth(24, 8, d) * smooth(25, 70, speed) * (1 - orbit.free);
    if (skim > 0.05) {
      if (awake.wet(s.pos)) {
        // drops of it, out to both sides
        for (let n = 70 * skim * game.fx.density * dt; n > Math.random(); n--) {
          const side = Math.random() < 0.5 ? -1 : 1,
            out = _c.crossVectors(s.vel, orbit.up).normalize().multiplyScalar(side),
            up = rand(6, 17),
            go = rand(7, 20);
          _b.copy(s.pos).addScaledVector(orbit.up, 1 - d).addScaledVector(out, rand(2, 6));
          game.fx.spark(_b.x, _b.y, _b.z, s.vel.x * 0.45 + out.x * go + orbit.up.x * up, s.vel.y * 0.45 + out.y * go + orbit.up.y * up, s.vel.z * 0.45 + out.z * go + orbit.up.z * up, rand(0.4, 0.9), rand(0.05, 0.13), 0.75, 1.05, 1.15, 0, 1.5);
        }
      } else if (Math.random() < dt * 26 * skim) {
        _b.copy(s.pos).addScaledVector(orbit.up, -Math.min(d, 9)).add(_c.set(rand(-9, 9), rand(-9, 9), rand(-9, 9)));
        const [r, g, b] = Math.random() < 0.5 ? [0.4, 1.9, 1.5] : [2, 0.7, 1.7];
        game.fx.spark(_b.x, _b.y, _b.z, s.vel.x * 0.3 + orbit.up.x * 9, s.vel.y * 0.3 + orbit.up.y * 9, s.vel.z * 0.3 + orbit.up.z * 9, rand(0.7, 1.4), rand(0.08, 0.2), r, g, b, 0, 1.2);
      }
      s.boost = Math.min(s.st.cell, s.boost + dt * 0.25 * skim);
    }
    // the light in the middle mends whoever comes to it
    if (s.pos.distanceTo(GIANT.at) < 60 && (this.warmed -= dt) < 0) {
      this.warmed = 5;
      s.hull = s.st.hull;
      s.boost = s.st.cell;
      this.mended(GIANT.at, true);
      game.wave(GIANT.at, 1);
      this.burst(GIANT.at, 60, 60, [2.6, 1.7, 0.7], 0, 1.6);
    }
  }
  private warmed = 0;
  private leafT = 0;
  /** What the ship does to the place as it goes through it: cloud, ice, and the sun it flies into. */
  private touches(dt: number, pierced: boolean) {
    const { game, deep } = this,
      { skiff: s, mist, audio, fx } = game,
      { airs, ice, sun, orbit } = deep,
      speed = s.vel.length(),
      under = airs.under(s.pos);
    airs.tint(mist.tint, s.pos);
    // over the tops of the clouds
    const skim = smooth(-19, -6, under) * smooth(24, 8, under) * smooth(35, 90, speed);
    if (skim > 0.05) mist.spray(dt, s.pos, s.vel, orbit.up, 44 * skim * fx.density);
    if (pierced) {
      audio.pierce();
      game.rig.punch(4);
      this.burst(s.pos, 40, 34, [1, 0.95, 1.2], 0.94, 0.5);
    }
    if (ice.deep > 0.05 && (this.iceT -= (dt * speed) / 60) < 0) {
      this.iceT = rand(0.05, 0.2) / ice.deep;
      audio.ice(ice.deep);
      const a = rand(TAU);
      for (let i = 0; i < 3; i++) fx.spark(s.pos.x + rand(-5, 5), s.pos.y + rand(-4, 4), s.pos.z + rand(-5, 5), s.vel.x * 0.9 + Math.cos(a) * 14, s.vel.y * 0.9 + rand(-9, 9), s.vel.z * 0.9 + Math.sin(a) * 14, rand(0.3, 0.8), rand(0.04, 0.09), 1, 0.95, 1.2, 0, 1);
    }
    s.boost = Math.min(s.st.cell, s.boost + dt * 0.3 * Math.max(skim, ice.deep));
    if (sun.near.value > 0.24 && (this.songT -= dt) < 0) {
      this.songT = 2.4;
      audio.sunSong((sun.near.value - 0.24) / 0.76);
    }
    // the pikes plough the clouds too
    this.pikes.marks.forEach((m, i) => {
      const u = m.alive ? airs.under(m.pos) : -999;
      airs.volume.wakes.plough(`pike${i}`, m.pos, u > -20 && u < 60 ? clamp(u + 30, 20, 70) : 0, 12);
    });
  }
  private burst(p: THREE.Vector3, n: number, v: number, [r, g, b]: readonly [number, number, number], on = 0, size = 1) {
    const { vel } = this.game.skiff;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        e = rand(-1, 1),
        k = Math.sqrt(1 - e * e) * rand(0.3, 1) * v;
      this.game.fx.spark(p.x, p.y, p.z, vel.x * on + Math.cos(a) * k, vel.y * on + e * v, vel.z * on + Math.sin(a) * k, rand(0.5, 1.2), rand(0.1, 0.28) * size, r, g, b, 0, 1.4);
    }
  }
  cloud(p: THREE.Vector3) {
    return this.deep.thick(p);
  }
  blown(p: THREE.Vector3, R: number) {
    const { airs } = this.deep,
      u = airs.under(p);
    if (u > -R && u < R * 2) airs.volume.wakes.hole(p, clamp(u + R * 1.4, 20, 95), R * 1.1);
    if (this.deep.woken >= 0) this.deep.awake.burst(p, R);
  }
  /** Through a ring that mends: its light closes round the ship. */
  private mended(at: THREE.Vector3, helped: boolean) {
    const { game } = this,
      { skiff: s, fx } = game;
    s.boost = Math.min(s.st.cell, s.boost + 0.3);
    if (!helped) return game.audio.whoosh(0.4);
    game.audio.mended();
    game.rig.punch(3);
    game.wave(at, 0.4);
    for (let i = 0; i < 54; i++) {
      // from all round the rim, in to where the ship will be
      const a = (i / 54) * TAU,
        p = _c.set(Math.cos(a), Math.sin(a), 0).multiplyScalar(24).applyQuaternion(game.camera.quaternion).add(at),
        t = rand(0.35, 0.6),
        v = _d.subVectors(s.pos, p).divideScalar(t).add(s.vel);
      fx.spark(p.x, p.y, p.z, v.x, v.y, v.z, t, rand(0.14, 0.3), 0.8, 2.8, 1.6, 0, 0);
    }
  }
  /** Through one of the lights. */
  private light(at: THREE.Vector3) {
    const { game } = this,
      { skiff: s, fx } = game,
      { orbit } = this.deep;
    this.chain++;
    this.chainT = 3;
    orbit.swift = Math.min(ORBIT.most, orbit.swift + 0.05);
    s.boost = Math.min(s.st.cell, s.boost + 0.12);
    s.hull = Math.min(s.st.hull, s.hull + 2);
    game.audio.chime(Math.min(this.chain - 1, 7));
    game.earn(50);
    for (let i = 0; i < 16; i++) {
      const v = 0.75 + rand(0.3);
      fx.spark(at.x, at.y, at.z, s.vel.x * v + rand(-24, 24), s.vel.y * v + rand(-24, 24), s.vel.z * v + rand(-24, 24), rand(0.3, 0.6), 0.12, 3, 1.9, 0.6, 0, 1.4);
    }
  }
  /** Out of a swing, faster than it went in. */
  private thrown(k: number) {
    const { game } = this;
    if (k < 0.2) return;
    game.audio.whoosh(0.4 + 0.6 * k);
    game.rig.punch(4 + 8 * k);
    game.skiff.kick(k);
    game.wave(game.skiff.pos, 0.3 + 0.5 * k);
    game.addFlow(1);
  }
  private bitten(way: THREE.Vector3) {
    const { game } = this,
      s = game.skiff;
    if (s.phased || s.safe > 0 || game.plated(way) || !s.damage(12, way.x, way.z)) return true;
    s.vel.addScaledVector(way, 30);
    this.deep.orbit.swift = 1 + (this.deep.orbit.swift - 1) * 0.7;
    game.audio.zap();
    game.rig.shake(0.5);
    return true;
  }
  /** Something of the whale's meets the ship. With nothing behind it it only pushes. */
  private bashed(way: THREE.Vector3, much: number) {
    const { game } = this,
      s = game.skiff;
    if (s.phased || s.safe > 0 || (much && (game.plated(way) || !s.damage(much, way.x, way.z)))) return;
    s.vel.addScaledVector(way, much ? 45 : 25);
    if (!much) return;
    this.deep.orbit.swift = 1 + (this.deep.orbit.swift - 1) * 0.8;
    game.audio.thud(0.8);
    game.rig.shake(0.6);
  }
  struck(c: Target, dmg: number, by: 'shot' | 'bomb' | 'return') {
    if (c.kind === 'sand' && !this.freed && this.deep.sun.marks.includes(c)) {
      // as long as the whale is the void's, nothing gives here
      this.game.audio.shield(0.4, 0.6);
      return false;
    }
    if (c.kind === 'sand' && c.role === 'boss' && this.deep.sun.marks.includes(c)) return this.deep.sun.hurt(c, by === 'bomb' ? dmg * 14 : dmg) && c.hp <= 0;
    if (c.kind === 'sand' && this.comet.marks.includes(c)) return this.comet.hurt(c, by === 'bomb' ? dmg * 14 : dmg);
    const { spindles } = this.belly;
    if (c.kind === 'sand' && spindles.marks.includes(c)) return spindles.hurt(c, by === 'bomb' ? dmg * 14 : dmg) && this.felled(c);
    if (c.kind === 'sand' && this.belly.marks.includes(c)) return this.belly.hurt(c, by === 'bomb' ? dmg * 14 : dmg);
    if (c.kind === 'sand' && this.deep.awake.blight.marks.includes(c)) return this.deep.awake.blight.hurt(c, by === 'bomb' ? dmg * 14 : dmg);
    if (c.kind === 'sand' && this.hunt.marks.includes(c)) return this.hunt.hurt(c, by === 'bomb' ? dmg * 14 : dmg);
    if (c.kind === 'sand' && this.keepers.marks.includes(c)) return this.keepers.hurt(c, by === 'bomb' ? dmg * 14 : dmg) && this.felled(c);
    if (c.kind === 'sand' && this.guards.marks.includes(c)) return this.guards.hurt(c, by === 'bomb' ? dmg * 14 : dmg) && this.felled(c);
    return c.kind === 'sand' && this.pikes.hurt(c, by === 'bomb' ? dmg * 14 : dmg) && this.felled(c);
  }
  /** What lived on a crystal goes with it. */
  private scatter({ x, y, z }: THREE.Vector3, vel: THREE.Vector3) {
    const { fx, audio } = this.game;
    fx.flash(x, y, z, 15, 0.22, 3, 0.8, 1.8);
    for (let i = 0; i < 24; i++) fx.spark(x, y, z, vel.x * 0.3 + rand(-30, 30), vel.y * 0.3 + rand(-30, 30), vel.z * 0.3 + rand(-30, 30), rand(0.4, 0.9), rand(0.1, 0.22), 2.6, 0.7, 1.7, 0, 1.6);
    audio.boom(x, z);
  }
  /** One of what hunts there goes. */
  private felled(c: SandMark) {
    const { game } = this,
      { x, y, z } = c.pos;
    game.fx.blast(x, y, z, c.vel.x * 0.3, c.vel.z * 0.3);
    game.fx.flash(x, y, z, 15, 0.22, 3, 0.8, 1.8);
    game.fx.shock(x, y, z, 16, 0.45, 2.6, 0.6, 1.5, false);
    for (let i = 0; i < 24; i++) {
      const a = rand(TAU),
        e = rand(-1, 1),
        r = Math.sqrt(1 - e * e) * rand(10, 40);
      game.fx.spark(x, y, z, c.vel.x * 0.5 + Math.cos(a) * r, c.vel.y * 0.5 + e * 30, c.vel.z * 0.5 + Math.sin(a) * r, rand(0.4, 0.9), rand(0.1, 0.22), 2.6, 0.7, 1.7, 0, 1.6);
    }
    game.audio.boom(x, z);
    if (this.stage !== 'belly') this.blown(c.pos, 30);
    game.wave(c.pos, 0.6);
    game.hitstop = CFG.hitstop;
    game.rig.shake(0.3);
    game.addFlow(1);
    game.earn(200);
    game.fuel();
    game.pay(PAY.flanker, c.pos);
    return true;
  }
  trails(r: Ribbons) {
    this.pikes.trails(r, this.game.skiff);
    this.guards.trails(r, this.game.skiff);
    this.keepers.trails(r, this.game.skiff);
    if (this.stage === 'belly') this.belly.spindles.trails(r);
  }
  restart(): Entry {
    return {};
  }
  /** Only for whoever is truly lost: far from the river and from every world for a while. Nobody has to be anywhere once the whale is free. */
  sign() {
    return this.adrift > 8 && this.stage === 'hunt' ? 'Follow the river of stars' : '';
  }
  wind() {
    return this.deep.airs.deep * 0.09 + this.deep.airs.heat * 0.16;
  }
  warning() {
    if (this.freed) return 'Restart takes you back to where you came in.';
    return `Restart starts the hunt again. ${this.reached() ? 'You will come back inside the whale.' : savedPlace()?.land === this.id ? 'Your saved run is kept until the whale is free.' : 'If you leave, you start over next time.'}`;
  }
  /** Whoever has been swallowed comes back inside it. */
  reached(): Pick<LandSave, 'at' | 'broken'> | null {
    return !this.freed && (this.stage === 'belly' || this.stage === 'race') ? { at: 'belly', broken: this.stage === 'belly' ? this.belly.broken : [] } : null;
  }
  account(_won: boolean): Account {
    return { head: 'Skiff lost', say: 'Roll as a pike darts at you to stun it.', rows: [['Pikes shot', this.pikes.beaten + this.guards.beaten]] };
  }
  lens(at: THREE.Vector3) {
    if (this.stage === 'belly') return this.belly.lens(at);
    if (this.stage !== 'gulp') {
      // over its hide, however low the ship goes
      const n = this.deep.whale.near(at, _lens);
      if (n.deep > -9 && !this.rising) at.addScaledVector(n.off, n.deep + 9);
    }
    for (const o of ORBS) {
      const d = at.distanceTo(o.at);
      if (this.deep.woken >= 0 && o === GIANT) {
        // round the hills and the walls of the caves it slides along with the ship
        const { ground } = this.deep.awake.orb;
        for (let i = 0; ground && i < 2 && d < 800; i++) {
          const clear = ground.clear(at);
          if (clear < 4) at.addScaledVector(ground.off(at, _h), 4 - clear);
        }
        continue;
      }
      const least = o.R - (o.give ?? 0) + 2;
      if (d < least) at.sub(o.at).setLength(least).add(o.at);
    }
  }
}
