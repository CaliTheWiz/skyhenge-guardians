/* SKYHENGE GUARDIANS / foes.ts
   What the crystals call up, all in the Void Titan's image: its mask on wings (flanker), its head on a column (turret), and a
   walking breastplate with its face for a shield (brute).
   Every foe belongs to a crystal. While it stands it keeps replacing them; when it breaks, they fall with it. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { CANYON, CRYSTALS, TURRETS } from './layout';
import { rayMaterial, rayShape } from './embers';
import { TIME } from './textures';
import { carveGeometry } from './bake';
import { REGAL, patinaMaterial } from './patina';
import { REGALIA, arc, carving, crown, gaze, gem, gemMaterial, jaw, lump, mask, plate, rag, smoothed, voidMaterial } from './titan';
import { GeoBatch, M, PropBatch, cyl } from './world';
import type { Ribbons } from './salvo';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { AudioEngine } from './audio';
import type { CrystalField, PlayerSkiff, SentinelSquad } from './entities';
import type { GameManager } from './main';
import type { FoeKind } from './types';

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _r = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ'),
  UP = new THREE.Vector3(0, 1, 0),
  AHEAD = new THREE.Vector3(0, 0, 1);
const COUNT: Record<FoeKind, number> = { flanker: 2, turret: TURRETS.length, brute: 2 }; // never more than two flankers in the air
/** Seconds between arrivals, how many one crystal keeps alive, and hit radius squared. */
const RULE = {
  flanker: { every: 15, cap: 1, r2: 18 },
  turret: { every: 24, cap: 9, r2: 9 },
  brute: { every: 24, cap: 1, r2: 20 },
} as const;
const HP: Record<FoeKind, number> = { flanker: CFG.flankHP, turret: CFG.turretHP, brute: CFG.bruteHP };

export class Foe {
  readonly kind: FoeKind;
  readonly i: number;
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** The way it is facing, as a unit vector. */
  readonly face = new THREE.Vector3(0, 0, 1);
  readonly aim = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly shield = null;
  readonly parts: Prop[];
  alive = false;
  hp = 0;
  /** A brute's front plate; the others have none. */
  sh = 0;
  hit = 0;
  /** The crystal it answers to, or -1. */
  home = 0;
  /** What it keeps to instead, if it was woken at home to practise on. */
  post: THREE.Vector3 | null = null;
  state: 'roam' | 'aim' | 'fire' = 'roam';
  t = 0;
  cool = 0;
  shots = 0;
  ang = 0;
  side = 1;
  /** Whether nothing hides the ship from it, and seconds until it looks again. */
  view = false;
  glance = 0;
  born = 0;
  /** Seconds its own mind does nothing, and that it fights for the Shadow. */
  held = 0;
  turned = 0;
  /** Seconds a flyer goes on fleeing, and which way. */
  scared = 0;
  readonly away = new THREE.Vector3();
  /** Something frightened it. A flyer flees along `d` for `t` seconds, and the others only lose their aim. */
  fright(t: number, d: THREE.Vector3) {
    if (this.kind === 'flanker') {
      this.scared = t;
      this.away.copy(d).setY(d.y * 0.4 + 0.12).normalize();
    }
    if (this.state === 'aim') this.state = 'roam';
    this.t = this.shots = 0;
    this.cool = Math.max(this.cool, 1.4);
  }
  /** Counters for how it is posed: how far into an attack, its wingbeat, its arms. */
  act = 0;
  beat = 0;
  lift = 0;

  constructor(kind: FoeKind, i: number, parts: Prop[]) {
    this.kind = kind;
    this.i = i;
    this.parts = parts;
  }
  get r2() {
    return RULE[this.kind].r2;
  }
  show(on: boolean) {
    for (const p of this.parts) p.visible = on;
  }
}

/** How long a slam takes to run its course, in seconds. */
const BLOW = 0.5;
export class FoePack {
  readonly world: WorldBuilder;
  readonly fx: VFXPool;
  readonly audio: AudioEngine;
  readonly crystals: CrystalField;
  readonly squad: SentinelSquad;
  readonly list: Foe[] = [];
  readonly rays: Prop[];
  /** Seconds until each crystal may call again. */
  private readonly next = new Float32Array(CRYSTALS.length);
  private readonly rebuild = new Float32Array(TURRETS.length);
  private aiming = 0;
  /** Slams still spreading. */
  private blows: { p: THREE.Vector3; t: number }[] = [];
  kills = 0;

  constructor(
    scene: THREE.Scene,
    world: WorldBuilder,
    crystals: CrystalField,
    squad: SentinelSquad,
    fx: VFXPool,
    audio: AudioEngine,
  ) {
    this.world = world;
    this.crystals = crystals;
    this.squad = squad;
    this.fx = fx;
    this.audio = audio;
    const obs = patinaMaterial('obsidian', { envMapIntensity: 2 }, REGAL, null, 'prop'),
      two = patinaMaterial('obsidian', { envMapIntensity: 2, side: THREE.DoubleSide }, REGAL, null, 'prop'),
      gilt = { gold: 1, jitter: 0.1 },
      light = () => new GeoBatch(seeded(70), 1),
      dark = () => new GeoBatch(seeded(69), 0); // what each is made of: void, with the stone and gold strapped on
    // flanker: the Titan's mask given wings. Two blades of feathers, a tail of plates, and a crown swept back by the wind
    const herald = carving(71),
      heraldU = light(),
      face = M(0, 0.12, 0.35, 0, 0, 0, 0.92);
    const heraldV = dark();
    heraldV.add(lump(0.95, 1.02, 1), M(0, 0.2, -0.1), 0);
    for (const k of [-1, 0, 1]) heraldV.add(rag(0.42, 3.4 - Math.abs(k) * 0.9, 12 + k), M(k * 0.5, 0.15, -0.6, -Math.PI / 2 - 0.2, 0, k * -0.2), 0);
    mask(herald, face);
    jaw(herald, face);
    crown(herald, M(0, 0.05, 0.1, -0.75, 0, 0, 0.92), 5, 1.9, 1.05);
    for (let i = 0; i < 3; i++)
      plate(herald, [[-0.42, 0], [0.42, 0], [0.3, 0.9], [0, 1.5], [-0.3, 0.9]], M(0, 0.15 - i * 0.12, -0.7 - i * 0.85, -Math.PI / 2 - 0.12, 0, 0, 1 - i * 0.2), { deep: 0.2, rim: 0.12, colour: i % 2 ? REGALIA.stone : REGALIA.plate });
    gaze(heraldU, face);
    const wing = carving(72);
    for (let i = 0; i < 4; i++) {
      const L = [3.3, 2.9, 2.3, 1.6][i];
      plate(wing, [[-0.24, 0], [0.26, 0], [0.42, L * 0.45], [0.1, L], [-0.34, L * 0.5]], M(0.35, 0.08 - i * 0.12, 0.15 - i * 0.3, -Math.PI / 2 + 0.5, 0, -1.35 - i * 0.24), { deep: 0.13, rim: 0.1, colour: i % 2 ? REGALIA.stone : REGALIA.lit });
    }
    wing.add(new THREE.OctahedronGeometry(1, 0), M(0.4, 0.08, 0, 0, 0, 0, 0.36, 0.3, 0.6), 0xffffff, gilt);
    // turret: a great carved head of the Titan on a broken column. It opens its mouth to fire
    const plinth = carving(73);
    plinth.add(cyl(1.75, 2.05, 0.6, 8), M(0, 0.1, 0), REGALIA.stone, { jitter: 0.15 });
    plinth.add(cyl(1.62, 1.62, 0.2, 8), M(0, 0.5, 0), 0xffffff, gilt);
    for (let i = 0; i < 6; i++) plate(plinth, [[-0.5, 0], [0.5, 0], [0.62, 0.55], [0, 1.0], [-0.62, 0.55]], M(0, 0, 0, 0, (i / 6) * TAU).multiply(M(0, 0.35, 1.6, 0.25)), { deep: 0.2, rim: 0.13, colour: i % 2 ? REGALIA.stone : REGALIA.plate });
    const head = carving(74),
      jaws = carving(75),
      headU = light(),
      big = M(0, 0.05, -0.1, 0, 0, 0, 1.12);
    const headV = dark();
    headV.add(lump(1.12, 1.45, 1.0), M(0, 0.4, -0.55), 0);
    headV.add(rag(0.95, 2.6, 21, false), M(0, -0.5, -0.45, Math.PI), 0); // it pours down into the column
    mask(head, big);
    head.add(cyl(1.27, 1.24, 0.28, 10), M(0, 1.42, -0.5, -0.1, 0, 0, 1, 1, 0.92), 0xffffff, gilt);
    crown(head, big, 5, 1.7, 1.3);
    for (const k of [-1, 1]) plate(head, [[0, -1.1], [0.5, -0.5], [0.75, 1.1], [0.25, 1.9], [-0.3, 0.9], [-0.35, -0.5]], big.clone().multiply(M(k * 1.12, -0.1, -0.35, -0.2, k * 1.35, 0)), { deep: 0.16, rim: 0.1, colour: REGALIA.plate });
    jaw(jaws, big);
    gaze(headU, big, true);
    // brute: a walking breastplate. Shoulders, two hammer arms and the heart, behind a mask as wide as itself
    const hulk = carving(76),
      maul = carving(77);
    const hulkV = dark();
    hulkV.add(lump(1.95, 1.95, 1.5, 3), M(0, 0.35, -0.35), 0);
    hulkV.add(lump(2.5, 0.85, 1.05, 3), M(0, 1.45, -0.35), 0);
    hulkV.add(lump(0.86, 1.1, 0.86), M(0, 2.45, -0.2), 0);
    for (const k of [-1, 0, 1]) hulkV.add(rag(1.0, 4.4 - Math.abs(k) * 1.1, 31 + k), M(k * 1.05, -1, -0.6, Math.PI, 0, k * 0.16), 0); // no legs: it hangs in rags
    for (const k of [-1, 1]) {
      arc(hulk, 2.0, 0.6, 0.4, k > 0 ? -1.9 : Math.PI + 0.3, k > 0 ? -0.3 : Math.PI + 1.9, 0xffffff, { gold: 1, n: 7, taper: 0.8, mat: M(0, 0.9, 0, Math.PI / 2, 0, 0, 1, 1.15, 1) });
      arc(hulk, 1.8, 0.6, 0.4, k > 0 ? -1.9 : Math.PI + 0.3, k > 0 ? -0.3 : Math.PI + 1.9, REGALIA.lit, { n: 7, taper: 0.8, mat: M(0, -0.7, 0, Math.PI / 2, 0, 0, 1, 1.15, 1) });
      for (let i = 0; i < 2; i++) plate(hulk, [[-1.1, -0.9], [1.1, -0.9], [1.3, 0.4], [0.4, 1.2], [-0.4, 1.2], [-1.3, 0.4]], M(k * (2.5 + i * 0.5), 1.5 - i * 0.7, -0.3, 0, k * 1.35, 0, 1.05).multiply(M(0, 0, 0, -0.55 + i * 0.35)), { deep: 0.45, rim: 0.24, colour: i ? REGALIA.stone : REGALIA.plate });
      hulk.add(new THREE.ConeGeometry(0.34, 2.4, 4), M(k * 2.3, 2.9, -0.4, 0, 0, k * -0.32), 0xffffff, gilt);
      plate(hulk, [[-0.7, 0], [0.7, 0], [0.6, -1.4], [0, -2.9], [-0.6, -1.4]], M(k * 1.0, -1.3, 0.2, 0.1, k * 0.35, k * 0.1), { deep: 0.3, rim: 0.18 });
    }
    crown(hulk, M(0, 1.55, -0.2, -0.1, 0, 0, 1), 5, 1.7, 0.9);
    mask(hulk, M(0, 2.2, 0.3, 0, 0, 0, 0.78), true); // its own face, broken, once the shield is gone
    // an arm ends in a block of stone, not a hand: that is the Titan's own
    maul.add(new THREE.DodecahedronGeometry(0.62, 0), M(0, 1.5, 0), REGALIA.deep, { jitter: 0.2 });
    maul.add(cyl(0.5, 0.66, 1.3, 6), M(0, 0.75, 0), REGALIA.stone, { jitter: 0.2 });
    maul.add(new THREE.BoxGeometry(1.7, 1.7, 1.9), M(0, -0.6, 0, 0, 0.0), REGALIA.stone, { jitter: 0.2 });
    for (let i = 0; i < 4; i++) plate(maul, [[-0.86, -0.9], [0.86, -0.9], [0.86, 0.7], [0.5, 0.95], [-0.5, 0.95], [-0.86, 0.7]], M(0, 0, 0, 0, (i / 4) * TAU).multiply(M(0, -0.6, i % 2 ? 0.86 : 0.96)), { deep: 0.22, rim: 0.2, colour: REGALIA.plate });
    for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) maul.add(new THREE.ConeGeometry(0.32, 1, 4), M(x, -1.8, z, Math.PI), 0xffffff, gilt);
    // the shield it carries: the mask again, twice life size, in a frame of worn bronze plates
    const FLAP: [number, number][] = [[-0.95, -0.8], [0.7, -0.95], [1.5, 0], [0.7, 0.95], [-0.95, 0.8]],
      slab = carving(79),
      slabU = light();
    mask(slab, M(0, 0.35, 1.75, 0, 0, 0, 2.05, 1.9, 1.7));
    gaze(slabU, M(0, 0.35, 1.75, 0, 0, 0, 2.05, 1.9, 1.7));
    jaw(slab, M(0, 0.45, 1.75, 0, 0, 0, 2.05, 1.6, 1.7));
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const a = 0.62 - i * 0.62;
        plate(slab, k > 0 ? FLAP : FLAP.map(([x, y]) => [-x, y] as const).reverse(), M(k * 2.65, 0.2 + Math.sin(a) * 2.7, 2.35 - Math.abs(i - 1) * 0.25, -a * 0.5, k * 0.65, 0), { deep: 0.24, rim: 0.2, colour: i === 1 ? REGALIA.lit : REGALIA.plate });
      }
    const glow = () => new THREE.MeshBasicMaterial(),
      hollow = voidMaterial(),
      heraldsV = new PropBatch(scene, smoothed(heraldV), hollow, COUNT.flanker),
      headsV = new PropBatch(scene, smoothed(headV), hollow, COUNT.turret),
      hulksV = new PropBatch(scene, smoothed(hulkV), hollow, COUNT.brute);
    const wings = new PropBatch(scene, carveGeometry(wing.build(), 0.08), two, COUNT.flanker * 2, { shadow: true }),
      heralds = new PropBatch(scene, carveGeometry(herald.build(), 0.08), obs, COUNT.flanker, { shadow: true }),
      heraldEyes = new PropBatch(scene, heraldU.build(), glow(), COUNT.flanker, { tint: true }),
      plinths = new PropBatch(scene, carveGeometry(plinth.build(), 0.12), obs, COUNT.turret, { shadow: true }),
      heads = new PropBatch(scene, carveGeometry(head.build(), 0.09), obs, COUNT.turret, { shadow: true }),
      jawsB = new PropBatch(scene, carveGeometry(jaws.build(), 0.09), obs, COUNT.turret, { shadow: true }),
      headEyes = new PropBatch(scene, headU.build(), glow(), COUNT.turret, { tint: true }),
      hulks = new PropBatch(scene, carveGeometry(hulk.build(), 0.18), obs, COUNT.brute, { shadow: true }),
      mauls = new PropBatch(scene, carveGeometry(maul.build(), 0.14), obs, COUNT.brute * 2, { shadow: true }),
      slabEyes = new PropBatch(scene, slabU.build(), glow(), COUNT.brute, { tint: true }),
      hearts = new PropBatch(scene, gem(1.45, 6, 12, 0), gemMaterial(), COUNT.brute, { tint: true }),
      plates = new PropBatch(
        scene,
        carveGeometry(slab.build(), 0.14),
        obs,
        COUNT.brute,
        {
          shadow: true,
          tint: true,
        },
      );
    const lines = new PropBatch(scene, rayShape(), rayMaterial(), COUNT.turret, { order: 2, data: { aK: 3 } });
    for (let i = 0; i < COUNT.flanker; i++) this.list.push(new Foe('flanker', i, [heralds.add(), heraldEyes.add(), wings.add(), wings.add(), heraldsV.add()]));
    for (let i = 0; i < COUNT.turret; i++) this.list.push(new Foe('turret', i, [heads.add(), headEyes.add(), plinths.add(), jawsB.add(), headsV.add()]));
    for (let i = 0; i < COUNT.brute; i++) this.list.push(new Foe('brute', i, [hulks.add(), hearts.add(), plates.add(), mauls.add(), mauls.add(), slabEyes.add(), hulksV.add()]));
    this.rays = Array.from({ length: COUNT.turret }, () => lines.add());
    this.reset();
  }
  reset() {
    this.kills = 0;
    this.blows = [];
    this.next.forEach((_, i) => (this.next[i] = rand(4, 8)));
    this.rebuild.fill(0);
    for (const f of this.list) this.clear(f);
  }
  private clear(f: Foe) {
    f.alive = false;
    f.post = null;
    f.show(false);
    if (f.kind === 'turret') this.rays[f.i].visible = false;
  }
  /** Takes one out of play. The caller does the fireworks. */
  kill(f: Foe) {
    const { post } = f;
    this.clear(f);
    this.kills++;
    if (f.kind === 'turret') this.rebuild[f.i] = RULE.turret.every;
    else if (!post) this.next[f.home] = Math.max(this.next[f.home], RULE[f.kind].every * 0.6);
  }
  /** Everyone answering to a crystal goes down with it; -1 clears the field. Returns how many fell. */
  release(crystal: number) {
    let n = 0;
    for (const f of this.list) {
      if (!f.alive || (crystal >= 0 && f.home !== crystal)) continue;
      this.fx.blast(f.pos.x, f.pos.y, f.pos.z, 0, 0, true);
      this.fx.shock(f.pos.x, f.pos.y, f.pos.z, 9, 0.4, 2.4, 0.5, 1.2, false);
      this.clear(f);
      n++;
    }
    return n;
  }

  private call(kind: FoeKind, home: number, at: THREE.Vector3) {
    const f = this.list.find(q => q.kind === kind && !q.alive);
    if (!f) return null;
    this.raise(f, home, at);
    this.audio.summon(at.x, at.z);
    return f;
  }
  /** Sends up a flanker that answers to no crystal, to practise on at home. It keeps to `post`. */
  practise(at: THREE.Vector3, post: THREE.Vector3) {
    const f = this.call('flanker', -1, at);
    if (f) f.post = post;
    return f;
  }
  /** That one goes, and nobody shot it down. */
  dismiss(f: Foe) {
    this.clear(f);
  }
  private raise(f: Foe, home: number, at: THREE.Vector3) {
    f.alive = true;
    f.home = home;
    f.hp = HP[f.kind];
    f.sh = f.kind === 'brute' ? CFG.brutePlate : 0;
    f.hit = 1;
    f.state = 'roam';
    f.t = 0;
    f.shots = 0;
    f.cool = rand(1.2, 2.4);
    f.ang = rand(TAU);
    f.side = Math.random() < 0.5 ? -1 : 1;
    f.born = f.act = f.lift = f.held = f.turned = f.scared = 0;
    f.pos.copy(at);
    f.vel.set(rand(-12, 12), 10, rand(-12, 12));
    f.face.set(Math.sin(f.ang), 0, Math.cos(f.ang));
    f.quat.setFromUnitVectors(AHEAD, f.face);
    f.show(true);
    this.fx.flash(at.x, at.y, at.z, 9, 0.25, 2.4, 0.4, 1.1);
    this.fx.shock(at.x, at.y, at.z, 8, 0.4, 2.2, 0.35, 1, false);
  }
  /** Crystals near you call for help, each with the kind that suits its height. */
  private muster(dt: number, skiff: PlayerSkiff) {
    for (const c of this.crystals.list) {
      if (!c.alive || !c.i || c.i === CANYON) continue; // the first crystal of each half is for finding your feet
      if (c.pos.distanceTo(skiff.pos) > CFG.wake) continue;
      this.next[c.i] -= dt;
      if (this.next[c.i] > 0) continue;
      const kind: FoeKind = c.base < CFG.seaY ? 'brute' : 'flanker';
      if (kind === 'flanker' && c.base < 85) continue; // flankers keep to the sky; the islands have turrets
      if (kind === 'brute' && c.base > -95) continue; // and brutes to the caverns
      let n = 0;
      for (const f of this.list) if (f.alive && f.home === c.i && f.kind === kind) n++;
      const cap = RULE[kind].cap;
      this.next[c.i] = RULE[kind].every;
      if (n < cap) this.call(kind, c.i, _a.copy(c.pos).addScaledVector(UP, kind === 'brute' ? 1 : 7));
    }
    for (const f of this.list) {
      if (f.kind !== 'turret' || f.alive) continue;
      const [x, z, under, home] = TURRETS[f.i];
      if (!this.crystals.list[home].alive) continue;
      this.rebuild[f.i] -= dt;
      if (this.rebuild[f.i] > 0) continue;
      this.raise(f, home, _a.set(x, this.world.ground(x, z, under) + 3.1, z));
      f.vel.set(0, 0, 0);
    }
  }

  /** A slam runs out level all round as two jagged rings with splinters standing on the first, as far as it can hurt you. */
  trails(r: Ribbons) {
    for (const b of this.blows) {
      const k = b.t / BLOW,
        lit = 1 - k * k,
        R = 3 + 16 * (1 - (1 - k) ** 2);
      for (const q of [0, 1]) {
        const w = R * (1 - q * 0.24),
          n = 36;
        r.start(1.6);
        for (let i = 0; i <= n; i++) {
          const a = ((i % n) / n) * TAU,
            jag = (i % 2 ? 1 : -1) * (0.5 + 0.5 * Math.sin((i % n) * 5.1)) * (1 - q * 0.5);
          r.to(b.p.x + Math.cos(a) * (w + jag * 0.8), b.p.y + jag * 1.1, b.p.z + Math.sin(a) * (w + jag * 0.8), (0.75 - q * 0.35) * (1.2 - k), 2.3, 0.62 - q * 0.35, 0.12 + q * 0.3, 0.9 - q * 0.6, lit);
        }
        r.end();
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.2,
          tall = (3.4 + 1.8 * Math.sin(i * 4.3)) * Math.sin(Math.min(1, k * 1.5 + 0.2) * Math.PI);
        r.start(1.6);
        for (const y of [-0.5, 0.2, 1]) r.to(b.p.x + Math.cos(a) * (R + y * 1.4), b.p.y + y * tall, b.p.z + Math.sin(a) * (R + y * 1.4), 0.5, 2.3, 0.4, 0.1, 0.7, lit);
        r.end();
      }
    }
  }
  update(dt: number, skiff: PlayerSkiff, live: boolean, game: GameManager) {
    this.blows = this.blows.filter(b => (b.t += dt) < BLOW);
    this.aiming = 0;
    for (const f of this.list) if (f.alive && f.kind === 'turret' && f.state === 'aim') this.aiming++;
    if (live && !skiff.dead && !game.warden.active && !game.keeper.active) this.muster(dt, skiff);
    for (const f of this.list) {
      if (!f.alive) continue;
      f.hit = damp(f.hit, 0, 9, dt);
      f.born = Math.min(1, f.born + dt * 1.8);
      if (f.held > 0) {
        // caught: it hangs where it is and shakes, and what it was about to fire is lost
        f.held -= dt;
        f.state = 'roam';
        f.t = f.shots = 0;
        f.cool = Math.max(f.cool, 0.7);
        f.vel.set(0, 0, 0);
        if (f.kind === 'turret') this.rays[f.i].visible = false;
        this.pose(f, dt);
        if (f.turned <= 0) for (const p of f.parts) p.position.add(_a.set(rand(-0.12, 0.12), rand(-0.12, 0.12), rand(-0.12, 0.12)));
        continue;
      }
      f.cool -= dt;
      if (f.scared > 0) {
        f.scared -= dt;
        f.cool = Math.max(f.cool, 0.8);
        f.vel.lerp(_a.copy(f.away).multiplyScalar(CFG.fleePace), 1 - Math.exp(-7 * dt));
        this.turn(f, f.away, 9, dt);
        this.fly(f, dt);
        this.pose(f, dt);
        continue;
      }
      const near = live && !skiff.dead;
      if ((f.glance -= dt) <= 0) {
        f.glance = CFG.glance;
        f.view = near && f.pos.distanceTo(skiff.mark) < CFG.turretRange * 1.3 && this.world.spots(f.pos, skiff.mark);
      }
      if (f.state === 'aim' && !f.view) {
        f.state = 'roam'; // you got behind something
        f.t = 0;
        f.cool = rand(0.6, 1);
      }
      if (f.kind === 'flanker') this.flank(f, dt, skiff, near);
      else if (f.kind === 'turret') this.watch(f, dt, skiff, near, game);
      else this.trudge(f, dt, skiff, near, game);
      this.pose(f, dt);
    }
  }
  /** Turns `f.face` toward a direction at a limited rate. */
  private turn(f: Foe, to: THREE.Vector3, rate: number, dt: number) {
    const a = f.face.angleTo(to);
    if (a > 1e-3) f.face.lerp(to, Math.min(1, (rate * dt) / a)).normalize();
  }
  /** Keeps a flyer out of rock: it brakes, then slides back the way it came. */
  private fly(f: Foe, dt: number) {
    const p = f.pos,
      v = f.vel,
      w = this.world;
    _c.copy(p).addScaledVector(v, 0.3);
    if (w.solid(_c.x, _c.y, _c.z)) v.y += (w.roof(p.x, p.z, p.y) < p.y + 30 ? -1 : 1) * 260 * dt;
    _c.copy(p).addScaledVector(v, dt);
    if (w.solid(_c.x, _c.y, _c.z) || w.inGate(_c.x, _c.y, _c.z)) v.multiplyScalar(-0.5);
    else p.copy(_c);
    p.y = clamp(p.y, CFG.lavaY + 4, CFG.ceiling);
  }

  private flank(f: Foe, dt: number, skiff: PlayerSkiff, live: boolean) {
    const home = f.post ?? this.crystals.list[f.home].pos,
      far = home.distanceTo(skiff.mark) > (f.post ? 150 : 210) || !live;
    f.ang += dt * f.side * 0.32;
    // drifts round you in a wide, even circle, and stops dead to take aim: that is the moment to hit it
    if (far) _a.copy(home).y += 14;
    else _a.copy(skiff.mark);
    const R = far ? 20 : 42;
    _a.x += Math.cos(f.ang) * R;
    _a.y += Math.sin(f.ang * 1.3 + f.i) * 6 + 6;
    _a.z += Math.sin(f.ang) * R;
    _b.copy(_a).sub(f.pos);
    if (_b.length() > 30) _b.setLength(30);
    if (f.state === 'aim') _b.set(0, 0, 0);
    f.vel.lerp(_b, 1 - Math.exp(-2 * dt));
    this.fly(f, dt);
    // a pink thread off each wingtip, so you can follow it round
    _c.set(f.face.z, 0, -f.face.x);
    for (const s of [-2.4, 2.4])
      this.fx.spark(f.pos.x + _c.x * s, f.pos.y, f.pos.z + _c.z * s, 0, 0, 0, rand(0.35, 0.6), 0.12, 2.6, 0.35, 1, 0, 0);
    _a.copy(skiff.mark).sub(f.pos);
    const dist = _a.length();
    if (f.state === 'roam') {
      this.turn(f, far || dist > 85 || !f.view ? _b.copy(f.vel).normalize() : _a.normalize(), 7, dt);
      if (live && f.cool <= 0 && dist < 78 && dist > 12 && f.view) {
        f.state = 'aim';
        f.t = 0;
        f.shots = 3;
      }
    } else {
      f.t += dt;
      this.turn(f, _a.normalize(), 9, dt);
      if (f.t > 0.95) {
        f.t -= 0.2;
        this.squad.intercept(f.pos, skiff, 0, f.aim);
        f.aim.x += rand(-2.5, 2.5);
        f.aim.y += rand(-1.5, 1.5);
        f.aim.z += rand(-2.5, 2.5);
        _b.copy(f.pos).addScaledVector(f.face, 2);
        this.squad.launch(_b, f.aim, f, 7, 'needle').v.multiplyScalar(0.8);
        this.audio.dart(f.pos.x, f.pos.z);
        this.fx.flash(_b.x, _b.y, _b.z, 2.6, 0.1, 2.6, 0.9, 0.4);
        if (--f.shots <= 0) {
          f.state = 'roam';
          f.cool = rand(4, 6);
          f.side = Math.random() < 0.4 ? -f.side : f.side;
        }
      }
    }
  }

  private watch(f: Foe, dt: number, skiff: PlayerSkiff, live: boolean, game: GameManager) {
    const ray = this.rays[f.i],
      k = ray.data.aK;
    _a.copy(skiff.mark).sub(f.pos);
    const dist = _a.length();
    if (f.state === 'roam') {
      ray.visible = false;
      if (f.view) this.turn(f, _a.normalize(), 2.4, dt);
      if (live && f.cool <= 0 && dist < CFG.turretRange && dist > 9 && this.aiming < 1 && f.view) {
        f.state = 'aim';
        f.t = 0;
        this.aiming++;
        f.aim.copy(skiff.mark);
        this.audio.lockOn(f.pos.x, f.pos.z);
      }
      return;
    }
    f.t += dt;
    if (f.state === 'aim') {
      // follows you with a thin line, then commits: move after it stops
      const locked = f.t > 0.95;
      if (!locked) f.aim.copy(skiff.mark).addScaledVector(skiff.markV, 0.3);
      if (!live) f.state = 'roam';
      this.turn(f, _b.copy(f.aim).sub(f.pos).normalize(), 14, dt);
      k[0] = clamp(f.t / 1.25, 0, 1);
      k[1] = locked ? 1 : 0;
      if (f.t >= 1.25) {
        f.state = 'fire';
        f.t = 0;
        f.shots = 0;
        this.audio.railgun(f.pos.x, f.pos.z);
        this.fx.flash(f.pos.x, f.pos.y, f.pos.z, 7, 0.16, 3.4, 0.8, 0.5);
        // a gout of fire out of its open mouth, and sparks where the beam ends
        const far = Math.min(this.world.span(f.pos, f.face, CFG.turretRange * 1.3), CFG.turretRange * 1.3);
        for (let i = 0; i < 4; i++) {
          const v = rand(8, 30);
          this.fx.fire.add(f.pos.x + f.face.x * 2.6, f.pos.y + f.face.y * 2.6, f.pos.z + f.face.z * 2.6, f.face.x * v + rand(-4, 4), f.face.y * v + rand(-2, 5), f.face.z * v + rand(-4, 4), rand(0.25, 0.45), 0.6, rand(1.2, 2), 1);
        }
        if (far < CFG.turretRange * 1.25) {
          _c.copy(f.pos).addScaledVector(f.face, far - 0.8);
          for (let i = 0; i < 14; i++) this.fx.spark(_c.x, _c.y, _c.z, rand(-16, 16) - f.face.x * 8, rand(2, 22), rand(-16, 16) - f.face.z * 8, rand(0.3, 0.7), rand(0.1, 0.2), 3.6, 1, 0.5, 24, 1);
          this.fx.fire.add(_c.x, _c.y, _c.z, 0, 5, 0, 0.5, 0.6, 2.2, 0.9);
        }
      }
    } else {
      k[0] = 1 - f.t / 0.3;
      k[1] = 2;
      if (f.t < 0.14 && !f.shots && live) {
        // closest approach of the hull to the beam
        const q = _b.copy(skiff.pos).sub(f.pos).dot(f.face);
        if (q > 0 && q < k[2] && _c.copy(f.pos).addScaledVector(f.face, q).distanceTo(skiff.pos) < 2.3) {
          f.shots = 1;
          game.rayHit(f);
        }
      }
      if (f.t > 0.3) {
        f.state = 'roam';
        f.cool = rand(2.2, 3.6);
        ray.visible = false;
        return;
      }
    }
    k[2] = this.world.span(f.pos, f.face, CFG.turretRange * 1.3);
    ray.visible = true;
    ray.position.copy(f.pos).addScaledVector(f.face, 2.4);
    ray.quaternion.setFromUnitVectors(AHEAD, f.face);
    const w = f.state === 'fire' ? 0.95 * (0.35 + 0.65 * k[0]) : 0.09 + k[0] * 0.07;
    ray.scale.set(w, w, Math.max(1, k[2] - 2.4));
  }

  private trudge(f: Foe, dt: number, skiff: PlayerSkiff, live: boolean, game: GameManager) {
    const home = this.crystals.list[f.home].pos;
    _a.copy(skiff.mark).sub(f.pos);
    const dist = _a.length(),
      hunting = live && dist < 105 && home.distanceTo(skiff.mark) < 130;
    f.ang += dt * 0.25 * f.side;
    // stands between you and its crystal, slow to move and slower to turn
    if (hunting)
      _b.copy(skiff.mark)
        .sub(home)
        .setY(0)
        .setLength(clamp(home.distanceTo(skiff.mark) - 26, 12, 40))
        .add(home);
    else _b.set(home.x + Math.cos(f.ang) * 20, 0, home.z + Math.sin(f.ang) * 20);
    const floor = this.world.ground(f.pos.x, f.pos.z, f.pos.y),
      roof = this.world.roof(f.pos.x, f.pos.z, f.pos.y);
    _b.y = Math.min(Math.max(floor + 6, hunting ? Math.min(skiff.mark.y, floor + 18) : 0), roof - 5);
    _b.sub(f.pos);
    if (_b.length() > 12) _b.setLength(12);
    f.vel.lerp(_b, 1 - Math.exp(-1.4 * dt));
    this.fly(f, dt);
    this.turn(f, hunting ? _a.normalize() : _b.copy(f.vel).setY(0.01).normalize(), 0.95, dt);
    if (f.state === 'roam') {
      if (!hunting || f.cool > 0 || !f.view) return;
      if (dist < 15) {
        f.state = 'fire'; // too close: it slams
        f.t = 0;
        this.audio.slamUp(f.pos.x, f.pos.z);
      } else if (
        dist < 95 &&
        f.face.dot(_c.copy(skiff.mark).sub(f.pos).normalize()) > 0.8
      ) {
        f.state = 'aim';
        f.t = 0;
      }
      return;
    }
    f.t += dt;
    f.hit = Math.max(f.hit, f.t * 0.9);
    if (f.t < 0.65) return;
    if (f.state === 'fire') {
      this.blows.push({ p: f.pos.clone(), t: 0 });
      this.fx.shock(f.pos.x, floor + 0.6, f.pos.z, 24, 0.5, 2.6, 0.8, 0.3);
      // broken stone and fire thrown out level all round it, as far as the blow reaches
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU + rand(-0.12, 0.12),
          c = Math.cos(a),
          s = Math.sin(a);
        this.fx.fire.add(f.pos.x + c * 3, f.pos.y - 1, f.pos.z + s * 3, c * rand(44, 56), rand(-3, 3), s * rand(44, 56), rand(0.3, 0.6), 0.5, rand(1.3, 2.3), i % 3 ? 1.1 : 0.2);
        if (i % 2) this.fx.shard(f.pos.x + c * 3, f.pos.y - 1, f.pos.z + s * 3, c * rand(20, 34), rand(2, 14), s * rand(20, 34), rand(0.8, 1.4), rand(0.4, 1.1), 0.08, 0.05, 0.12);
      }
      this.audio.slam(f.pos.x, f.pos.z);
      if (dist < 18 && this.world.spots(f.pos, skiff.mark)) game.slam(f);
    } else {
      this.squad.intercept(f.pos, skiff, 0, f.aim);
      _a.copy(f.aim).sub(f.pos);
      for (let i = -1; i <= 1; i++) {
        _b.copy(_a)
          .applyAxisAngle(UP, i * 0.13)
          .add(f.pos);
        _c.copy(f.pos).addScaledVector(f.face, 4);
        this.squad.launch(_c, _b, f, 14, 'slug');
      }
      this.audio.mortar(clamp(1.2 - dist / 120, 0.3, 1), this.audio.panOf(f.pos.x, f.pos.z));
      this.fx.flash(_c.x, _c.y, _c.z, 9, 0.2, 3.2, 0.3, 0.12);
      for (let i = 0; i < 6; i++)
        this.fx.fire.add(_c.x, _c.y, _c.z, f.face.x * rand(6, 26) + rand(-5, 5), rand(0, 7), f.face.z * rand(6, 26) + rand(-5, 5), rand(0.45, 0.9), 1.1, rand(2, 3), i < 3 ? 1 : 0.16);
    }
    f.state = 'roam';
    f.t = 0;
    f.cool = rand(2.6, 3.8);
  }

  private pose(f: Foe, dt: number) {
    const [body, eye, extra, more, last, stare] = f.parts,
      t = TIME.value,
      k = smooth(0, 1, f.born),
      aiming = f.state === 'aim';
    _m.lookAt(_a.copy(f.pos).add(f.face), f.pos, UP);
    _q.setFromRotationMatrix(_m);
    body.position.copy(f.pos);
    body.quaternion.copy(_q);
    const size = k * (f.kind === 'brute' ? 1.1 : f.kind === 'turret' ? 1.35 : 1.5);
    body.scale.setScalar(size);
    if (f.kind === 'flanker') body.rotateZ(clamp((f.vel.x * f.face.z - f.vel.z * f.face.x) * -0.02, -1.1, 1.1)); // banks into its slide
    const hollow = f.parts[f.parts.length - 1];
    hollow.position.copy(f.pos);
    hollow.quaternion.copy(body.quaternion);
    hollow.scale.setScalar(size);
    const glow = 0.85 + Math.sin(t * 5 + f.i) * 0.15 + f.hit * 1.8 + (aiming ? 0.9 : 0);
    if (f.turned > 0) eye.tint.setRGB(1.1 * glow, 0.55 * glow, 2.9 * glow);
    else eye.tint.setRGB(2.3 * glow, 0.28 * glow, 0.95 * glow);
    eye.position.copy(f.pos);
    eye.quaternion.copy(body.quaternion);
    eye.scale.setScalar(size);
    // `act` is how far it has got with whatever it is about to do; it eases there and back
    f.act = damp(f.act, aiming || f.state === 'fire' ? 1 : 0, aiming ? 5 : 9, dt);
    if (f.kind === 'flanker') {
      // long strokes while it circles, wings thrown up and forward while it takes aim
      f.beat += dt * (5.5 - f.act * 3);
      for (const [p, s] of [[extra, 1], [more, -1]] as const) {
        const up = lerp(Math.sin(f.beat) * 0.42 + 0.1, 0.75, f.act);
        p.position.set(s * 0.45, 0.1, 0).multiplyScalar(size).applyQuaternion(body.quaternion).add(f.pos);
        p.quaternion.copy(body.quaternion).multiply(_r.setFromEuler(_e.set(0, -s * f.act * 0.55, s * up)));
        p.scale.set(s * size, size, size);
      }
    } else if (f.kind === 'turret') {
      extra.position.set(f.pos.x, f.pos.y - 3.1, f.pos.z);
      extra.scale.setScalar(size);
      more.position.set(0, 0.06 - f.act * 0.62, -f.act * 0.1).multiplyScalar(size).applyQuaternion(_q).add(f.pos);
      more.quaternion.copy(_q).multiply(_r.setFromEuler(_e.set(f.act * 0.3, 0, 0)));
      more.scale.setScalar(size);
    } else {
      eye.position.addScaledVector(f.face, 1.5);
      eye.quaternion.copy(_q).multiply(_r.setFromEuler(_e.set(0, t * 1.2, 0)));
      eye.scale.setScalar(size * (0.95 + f.act * 0.25));
      // both arms go up over its head for a slam; for a volley they are drawn back, then driven forward
      const slam = f.state === 'fire' ? smooth(0, 0.5, f.t) : 0;
      f.lift = damp(f.lift, slam, slam ? 12 : 20, dt);
      for (const [p, s] of [[more, 1], [last, -1]] as const) {
        const sway = Math.sin(t * 1.7 + s + f.i) * 0.12,
          pull = aiming ? f.act : 0;
        p.position.set(s * (3.45 - f.lift * 0.8), -0.5 + f.lift * 4.6 + sway * 2, 0.4 - pull * 1.8 + f.lift * 0.6).multiplyScalar(size).applyQuaternion(_q).add(f.pos);
        p.quaternion.copy(_q).multiply(_r.setFromEuler(_e.set(-0.35 + pull * 0.7 - f.lift * 2.3 + sway, 0, s * 0.18)));
        p.scale.setScalar(size);
      }
      extra.visible = stare.visible = f.sh > 0;
      stare.position.copy(f.pos);
      stare.quaternion.copy(_q);
      stare.scale.setScalar(size);
      stare.tint.copy(eye.tint);
      extra.position.copy(f.pos);
      extra.quaternion.copy(_q);
      extra.scale.setScalar(size);
      const worn = f.sh / CFG.brutePlate; // darkens as it wears through, flares when struck
      extra.tint.setRGB(0.5 + worn * 0.5 + f.hit * 1.8, 0.32 + worn * 0.68 + f.hit * 0.9, 0.3 + worn * 0.7 + f.hit * 0.9);
    }
  }
}
