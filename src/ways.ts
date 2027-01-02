/* SKYHENGE GUARDIANS / ways.ts
   What the upgrades do in flight (the list and the prices are in upgrades.ts), and the powers that freed bosses lend.
     Arrow   Its held Dive builds up until it breaks the sound barrier, with a boom that hurts what is near. That much is in every Arrow, and
             the rest is in a file for each of its gun, bomb and boost: quills.ts, swoop.ts and stoop.ts
     Shadow  What it beats unseen rises on its side, and its decoy fires when it does. That is in every Shadow, in shades.ts, and the rest again
             in a file for each of its gun, bomb and boost: gloom.ts, haunt.ts and prowl.ts
     Spark   Its Dart strikes what it is aimed at, and the next, and the next. That is in every Spark, in chain.ts, and the rest again in a file
             for each of its gun, bomb and boost: volts.ts, dynamo.ts and tracer.ts
     Halo    Its wind is in winds.ts, and the rest again in a file for each of its gun, bomb and boost: scoops.ts, tempest.ts and funnel.ts
     Any     power   fire     the Sky Dragon's breath: for crowds
                     sting    the Scorpion's tail, which comes out of the stern for one stab with venom in it: for one big thing
             They have a button of their own, and change nothing else about the ship
   GameManager asks this at the places where each of them matters. In the tutorial every ship flies plain. */
import * as THREE from 'three';
import { CFG, TAU, clamp, rand } from './config';
import { Torrent } from './torrent';
import { Kindling } from './kindling';
import { Quills } from './quills';
import { Volts } from './volts';
import { Dynamo } from './dynamo';
import { Tracer } from './tracer';
import { Stoop } from './stoop';
import { Swoop } from './swoop';
import { Shades } from './shades';
import { Gloom } from './gloom';
import { Haunt } from './haunt';
import { Prowl } from './prowl';
import { Umbra } from './umbra';
import { Veil } from './veil';
import { Chain } from './chain';
import { Scoops } from './scoops';
import { Tempest } from './tempest';
import { Funnel } from './funnel';
import { BLOW, Tail, VENOM } from './tail';
import type { GameManager } from './main';
import type { Target } from './types';

export const HOW = {
  // the held Dive and its boom
  machIn: 1.3, // seconds of Dive to the sound barrier
  machOut: 0.45, // and back to nothing once it is let go
  boomFar: 17,
  boomHit: 5,
  bossHit: 0.6, // share of a boom that a boss takes
  // over and over, and wider, for a Dive that throws rings
  ringFar: 46,
  ringHit: 8,
  ringGap: 1.15,
  // the Dive that goes through
  throughWide: 2.4, // metres further out than the hull that it hits
  // what a freed boss lends: one great moment, and then a long wait
  rest: 75, // seconds from the end of one to the next
  // the Dragon's fire
  fireDraw: 0.7, // seconds it draws in first
  fireFor: 3, // seconds it pours out
  fireFar: 150,
  firePace: 170, // metres a second its front goes
  fireLick: [5, 0.22], // metres past its edge that it reaches out for what it can burn, and how much more for each metre it has gone
  fireEvery: 0.1,
  fireHit: 3, // each time it burns...
  fireCore: 8, // ...and the Titan's core...
  fireMost: 130, // ...up to this much. One big enemy is what the sting is for
  firePart: 36, // the most one of them does to the Dragon's shackles, which is short of breaking one
  // what it leaves burning where it met rock
  pyres: 14,
  pyreFor: 6, // seconds
  pyreWide: 11,
  pyreHit: 1.5,
  pyreGap: 9, // metres from one to the next
  // and what it touched and did not finish burns on
  alightFor: 4, // seconds
  alightHit: 1,
  alightCore: 4,
  // the Scorpion's sting
  stingFar: 85,
  stingWide: 4, // metres to either side of the way it goes
  stingHit: 40,
  stingCore: 110, // with its venom, as much as the biggest bomb does and no more
  stingPart: 26, // and with its venom, short of breaking a shackle
  splash: 15, // metres round its point that the venom flies
  sickFor: 8, // seconds it works
  sickGap: 0.5,
  sickHit: 1.4,
  sickCore: 5,
  sickPart: 0.6,
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3();

/** A boom on its way out: a ring in the air ahead of the nose, square to the way the ship was going, that keeps ahead of it. */
interface Ring {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly u: THREE.Vector3;
  readonly w: THREE.Vector3;
  age: number;
}
const LOOP = 72;
export class Ways {
  /** The breath: a stream that bends as the ship turns. Whatever it leaves burning is of the same fire. */
  private readonly jet: Torrent;
  /** Seconds into a breath, or below 0. */
  private burning = -1;
  private burnT = 0;
  /** Seconds until it has drawn in enough to let go. */
  private drawT = 0;
  /** What this breath has done to the Titan's core and to the nearest shackle. */
  private spent = 0;
  private quiet: (() => void) | null = null;
  /** Where it is still burning, oldest first. */
  private readonly pyres: { readonly p: THREE.Vector3; left: number }[] = [];
  private pyreT = 0;
  /** The sting: seconds into the blow or below 0, whether it is in, what it is meant for and where that is, and who has its venom. */
  private readonly tail: Tail;
  private stabT = -1;
  private stuck = false;
  private mark: Target | null = null;
  private readonly spot = new THREE.Vector3();
  private readonly stern = new THREE.Vector3();
  private readonly sick = new Map<Target, number>();
  private sickT = 0;
  /** What it set alight, and for how much longer. */
  private readonly alight = new Map<Target, number>();
  private readonly mouth = new THREE.Vector3();
  private readonly face = new THREE.Vector3(0, 0, -1);
  /** How near the ship is to the sound barrier, 0 to 1, and whether this Dive has broken it. */
  mach = 0;
  private over = false;
  private beatT = 0;
  private heldT = 0;
  private readonly rings: Ring[] = [];
  readonly chain: Chain;
  readonly shades: Shades;
  readonly quills: Quills;
  readonly swoop: Swoop;
  readonly volts: Volts;
  readonly dynamo: Dynamo;
  readonly tracer: Tracer;
  readonly stoop: Stoop;
  readonly umbra: Umbra;
  readonly veil: Veil;
  readonly gloom: Gloom;
  readonly haunt: Haunt;
  readonly prowl: Prowl;
  readonly scoops: Scoops;
  readonly tempest: Tempest;
  readonly funnel: Funnel;
  private readonly kindling: Kindling;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.jet = new Torrent(scene, [10, 26], 240);
    this.tail = new Tail(scene);
    this.chain = new Chain(game);
    this.kindling = new Kindling(scene, game);
    this.quills = new Quills(scene, game, this.kindling);
    this.swoop = new Swoop(game, this.kindling);
    this.stoop = new Stoop(game, this.kindling);
    this.volts = new Volts(game);
    this.dynamo = new Dynamo(game, this.volts.levin);
    this.tracer = new Tracer(game, this.volts.levin);
    this.umbra = new Umbra(scene, game);
    this.veil = new Veil(game, this.umbra);
    this.gloom = new Gloom(game, this.umbra, this.veil);
    this.haunt = new Haunt(game, this.umbra, this.veil);
    this.prowl = new Prowl(game, this.umbra, this.veil);
    this.shades = new Shades(game, this.umbra);
    this.scoops = new Scoops(scene, game);
    this.tempest = new Tempest(scene, game);
    this.funnel = new Funnel(scene, game);
  }
  /** Takes over what the forge has given the ship's gun, bomb and boost. */
  fit() {
    const { shop, ship } = this.game,
      arrow = ship === 'interceptor' ? ship : null,
      spark = ship === 'dragonfly' ? ship : null,
      shadow = ship === 'phantom' ? ship : null,
      halo = ship === 'orrery' ? ship : null;
    this.quills.fit(arrow && shop.arm(arrow, 'gun'));
    this.swoop.fit(arrow && shop.arm(arrow, 'bomb'));
    this.stoop.fit(arrow && shop.arm(arrow, 'boost'));
    this.volts.fit(spark && shop.arm(spark, 'gun'));
    this.dynamo.fit(spark && shop.arm(spark, 'bomb'));
    this.tracer.fit(spark && shop.arm(spark, 'boost'));
    if (shadow) this.umbra.light();
    this.gloom.fit(shadow && shop.arm(shadow, 'gun'));
    this.haunt.fit(shadow && shop.arm(shadow, 'bomb'));
    this.prowl.fit(shadow && shop.arm(shadow, 'boost'));
    this.scoops.fit(halo && shop.arm(halo, 'gun'));
    this.tempest.fit(halo && shop.arm(halo, 'bomb'));
    this.funnel.fit(halo && shop.arm(halo, 'boost'));
  }
  /** A freed boss has lent something, and its button is there. */
  get lent() {
    return !this.game.below && !!this.game.shop.power;
  }
  reset() {
    this.hush();
    this.chain.reset();
    this.shades.reset();
    this.quills.clear();
    this.volts.clear();
    this.dynamo.clear();
    this.tracer.clear();
    this.gloom.clear();
    this.haunt.clear();
    this.prowl.clear();
    this.scoops.clear();
    this.tempest.clear();
    this.funnel.clear();
    this.veil.clear();
    this.umbra.clear();
    this.swoop.clear();
    this.stoop.clear();
    this.kindling.clear();
    this.jet.clear();
    this.mach = this.heldT = 0;
    this.over = false;
    this.rings.length = this.pyres.length = 0;
    this.alight.clear();
    this.sick.clear();
    this.stabT = -1;
    this.tail.hide();
  }

  /* ---------- the held Dive ---------- */
  private dive(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      on = playing && !g.below && s.st.drive === 'afterburner' && s.boosting && s.speed > CFG.hitSpeed;
    if (on) {
      this.mach = Math.min(1, this.mach + dt / (this.stoop.quick ?? HOW.machIn));
      if (this.over) this.heldT += dt;
      this.beatT -= dt;
      const { pos: p, vel: v } = s;
      // the air packs up in front of it: a thin cone of streaks closing in on the nose
      if (!this.over && Math.random() < this.mach * 1.4) {
        const a = rand(0, TAU),
          d = _a.copy(v).normalize(),
          u = _b.set(d.z, 0, -d.x).normalize(),
          w = _c.crossVectors(d, u),
          r = 7 - this.mach * 3.4,
          x = u.x * Math.cos(a) + w.x * Math.sin(a),
          y = u.y * Math.cos(a) + w.y * Math.sin(a),
          z = u.z * Math.cos(a) + w.z * Math.sin(a);
        g.fx.spark(p.x + d.x * 8 + x * r, p.y + d.y * 8 + y * r, p.z + d.z * 8 + z * r, v.x * 0.72 + x * 9, v.y * 0.72 + y * 9, v.z * 0.72 + z * 9, 0.2, 0.05, ...this.own(2.1, 0.45), 0, 0);
      }
      if (this.mach >= 1 && (!this.over || (this.stoop.has('ram', 2) && this.beatT <= 0) || this.stoop.due(this.heldT))) {
        this.boom();
        this.over = true;
        this.beatT = HOW.ringGap;
      }
    } else {
      this.mach = Math.max(0, this.mach - dt / HOW.machOut);
      this.over = false;
      this.heldT = 0;
    }
    s.brink = this.mach;
    this.stoop.drive(dt, on, this.mach, this.over);
  }
  /** Through the sound barrier: a disc of cloud snaps open just ahead of the nose, square to the way the ship is going. Ahead,
      because round the hull it would sweep through the view. */
  private boom() {
    const g = this.game,
      { pos: p, vel: v } = g.skiff,
      wide = this.stoop.has('ram', 2),
      fast = this.stoop.has('slip'),
      R = wide ? HOW.ringFar : fast ? this.stoop.shift() : HOW.boomFar,
      d = _a.copy(v).normalize(),
      u = _b.set(d.z, 0, -d.x).normalize(),
      w = _c.crossVectors(d, u),
      ram = this.stoop.has('ram'),
      n = ram ? 20 : fast ? 0 : 44;
    if (ram) this.stoop.crown(R);
    else if (!fast) this.rings.push({ p: p.clone().addScaledVector(d, 12), v: v.clone().multiplyScalar(1.12), u: u.clone(), w: w.clone(), age: 0 });
    if (!fast) {
      g.audio.sonicBoom(wide);
      g.rig.shake(wide ? 0.3 : 0.16);
      g.rig.punch(wide ? 7 : 4);
    }
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        c = Math.cos(a),
        q = Math.sin(a),
        x = u.x * c + w.x * q,
        y = u.y * c + w.y * q,
        z = u.z * c + w.z * q,
        out = (wide ? 118 : 56) * rand(0.92, 1.06);
      g.fx.puff(p.x + d.x * 11 + x * 4, p.y + d.y * 11 + y * 4, p.z + d.z * 11 + z * 4, x * out + v.x * 1.25, y * out + v.y * 1.25, z * out + v.z * 1.25, rand(0.24, 0.4), rand(1, 1.7) * (wide ? 1.5 : 1), 1.3, 1.35, 1.4);
      if (i % 2) g.fx.spark(p.x + d.x * 12 + x * 5, p.y + d.y * 12 + y * 5, p.z + d.z * 12 + z * 5, x * out * 1.25 + v.x * 1.25, y * out * 1.25 + v.y * 1.25, z * out * 1.25 + v.z * 1.25, 0.3, 0.08, ...(wide ? ([2.9, 2.4, 1.3] as const) : this.own(2.7, 0.3)), 0, 2);
    }
    const near = (q: THREE.Vector3) => q.distanceToSquared(p) < R * R,
      part = this.nearest(c => c.kind === 'part');
    for (const c of [...g.targets]) {
      if (!c.alive || c.pos.distanceTo(p) - Math.sqrt(g.reachOf(c)) > R || (c.kind === 'part' && c !== part)) continue;
      const boss = c.kind === 'part' || c.kind === 'core';
      g.shotDir.copy(c.pos).sub(p).normalize();
      if (c.kind === 'flanker' || c.kind === 'brute') c.vel.addScaledVector(g.shotDir, c.kind === 'brute' ? 14 : 34);
      if (fast) this.stoop.thrown(c, g.shotDir);
      g.smite(c, c.pos.x, c.pos.y, c.pos.z, -g.shotDir.x, -g.shotDir.z, (wide ? HOW.ringHit : HOW.boomHit) * (boss ? HOW.bossHit : 1));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && near(o.p)) g.drones.fizz(o);
    for (const h of g.bay.shells) if (h.hp > 0 && near(h.p)) g.chip(h, 3);
    for (const q of g.bay.barrels) if (q.alive && near(q.p)) g.bay.light(q, 0.05);
  }
  private nearest(ok: (c: Target) => boolean) {
    const { pos } = this.game.skiff;
    let best: Target | null = null;
    for (const c of this.game.targets) if (c.alive && ok(c) && (!best || c.pos.distanceToSquared(pos) < best.pos.distanceToSquared(pos))) best = c;
    return best;
  }
  /** Something was beaten. */
  fell(c: Target) {
    this.shades.fell(c);
  }
  /** The ship's own colour, this bright, and this far toward white. */
  private own(bright: number, pale = 0): readonly [number, number, number] {
    const { glow } = this.game.skiff.st,
      top = Math.max(...glow),
      c = (i: number) => bright * (pale + ((1 - pale) * glow[i]) / top);
    return [c(0), c(1), c(2)];
  }
  /* ---------- the two Dives ---------- */
  /** The ship is diving in a way that goes through enemies. */
  get through() {
    return this.game.skiff.boosting && this.stoop.has('ram');
  }
  /** It went through one: the boost is full again, and the air claps shut behind it. */
  broke(at: THREE.Vector3) {
    const { skiff, rig } = this.game;
    skiff.boost = skiff.st.cell;
    rig.punch(6);
    this.stoop.broke(at);
  }

  /* ---------- what a freed boss lends ---------- */
  /** The button was pressed: whichever is carried begins, if it has had its rest. */
  private call(playing: boolean) {
    const g = this.game;
    if (!playing || g.skiff.dead || g.powerBuffer <= 0 || !g.shop.power || this.using !== null) return;
    g.powerBuffer = 0;
    if (g.powerT > 0) {
      g.audio.empty();
      g.hud.dry(true);
    } else if (g.shop.power === 'fire') {
      this.drawT = HOW.fireDraw;
      g.audio.inhale(HOW.fireDraw);
    } else {
      this.stabT = 0;
      this.stuck = false;
      this.mark = g.lock?.alive ? g.lock : null;
      g.audio.tailOut(BLOW.up);
    }
  }

  /* ---------- the Dragon's fire ---------- */
  /** How much is left of the power being used, for the button's gauge, or null when none is. */
  get using() {
    if (this.stabT >= 0) return clamp(1 - this.stabT / BLOW.end, 0, 1);
    return this.drawT > 0 ? 1 : this.burning >= 0 ? clamp(1 - this.burning / HOW.fireFor, 0, 1) : null;
  }
  /** The mouth shuts. Its sound dies away and what has left it flies on. */
  private hush() {
    this.quiet?.();
    this.quiet = null;
    this.burning = -1;
    this.drawT = 0;
    this.jet.stop();
  }
  private breathe(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      { vel } = s;
    this.mouth.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    g.aimFrom(this.mouth, _a);
    this.mouth.addScaledVector(_a, 1.5);
    if (this.drawT > 0) {
      this.face.copy(_a);
      if (!playing || s.dead) this.hush();
      else this.draw(dt);
    }
    if (this.burning >= 0) {
      // the head that breathes it is the ship: the stream swings after the crosshair and bends as it goes
      this.face.lerp(_a, 1 - Math.exp(-9 * dt)).normalize();
      this.burning += dt;
      this.burnT -= dt;
      const run = this.burning * HOW.firePace,
        far = Math.min(run, g.world.span(this.mouth, this.face, HOW.fireFar));
      // burning scraps fly out of the sides of it
      const v = rand(90, 170);
      g.fx.spark(this.mouth.x, this.mouth.y, this.mouth.z, this.face.x * v + vel.x + rand(-26, 26), this.face.y * v + vel.y + rand(-22, 26), this.face.z * v + vel.z + rand(-26, 26), rand(0.5, 1), rand(0.12, 0.3), 3.6, 1.6, 0.4, 8, 0.6);
      if (this.burnT <= 0) {
        this.burnT = HOW.fireEvery;
        this.scorch(far);
        g.rig.shake(0.1);
      }
      if (far < HOW.fireFar - 3 && run > far) {
        // it bursts against rock, spreads over it, and stays burning there
        _b.copy(this.mouth).addScaledVector(this.face, far - 1);
        this.jet.meets(far, _c.set(-this.face.x, 0.3, -this.face.z).normalize());
        if (!this.pyres.some(q => q.p.distanceToSquared(_b) < HOW.pyreGap ** 2)) {
          if (this.pyres.length >= HOW.pyres) this.pyres.shift();
          this.pyres.push({ p: _b.clone(), left: HOW.pyreFor });
        }
      } else this.jet.meets(Infinity);
      if (this.burning >= HOW.fireFor || !playing || s.dead) {
        g.powerT = HOW.rest;
        this.hush();
      }
    }
    this.smoulder(dt, playing);
    g.rig.perch = +(this.drawT > 0 || this.burning >= 0);
    this.jet.blaze.share = g.fx.density;
    this.jet.update(dt, this.mouth, this.face);
  }
  /** Drawing in: light and burning scraps stream into the nose from all round, faster and faster, and then it lets go. */
  private draw(dt: number) {
    const g = this.game,
      { vel } = g.skiff,
      k = 1 - this.drawT / HOW.fireDraw,
      m = this.mouth;
    for (let i = 0; i < 4; i++) {
      const life = rand(0.2, 0.34);
      _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(7, 13)).addScaledVector(this.face, rand(5, 14));
      g.fx.spark(m.x + _b.x, m.y + _b.y, m.z + _b.z, vel.x - _b.x / life, vel.y - _b.y / life, vel.z - _b.z / life, life, 0.08 + k * 0.14, 3.4, 1.5 + k, 0.4 + k * 0.6, 0, 0);
    }
    this.jet.blaze.add(m.x, m.y, m.z, vel.x, vel.y, vel.z, 0.16, 0.4 + k, 0.5 + k * 1.6, 1.2);
    if ((this.drawT -= dt) > 0) return;
    this.drawT = this.burnT = this.spent = this.burning = 0;
    this.quiet = g.audio.flame();
    this.jet.start(this.face, HOW.fireFar, HOW.firePace);
    g.rig.shake(0.7);
    g.rig.punch(11);
    g.fx.flash(m.x + this.face.x * 6, m.y + this.face.y * 6, m.z + this.face.z * 6, 13, 0.25, 3.4, 1.8, 0.6);
  }
  /** What it left burning. */
  private smoulder(dt: number, playing: boolean) {
    const g = this.game,
      l = this.pyres;
    if (!l.length && !this.alight.size) return;
    this.pyreT -= dt;
    const bite = playing && this.pyreT <= 0;
    if (bite) this.pyreT = 0.3;
    for (const q of l) {
      q.left -= dt;
      const k = Math.min(1, q.left / 1.5);
      this.jet.blaze.cling(dt, q.p, 6, k);
      if (Math.random() < dt * 9) g.fx.spark(q.p.x + rand(-7, 7), q.p.y, q.p.z + rand(-7, 7), rand(-4, 4), rand(8, 22), rand(-4, 4), rand(0.6, 1.2), rand(0.1, 0.2), 3.4, 1.4, 0.3, -4, 0.6);
    }
    for (const [c, left] of [...this.alight]) {
      if (!c.alive || left <= 0) {
        this.alight.delete(c);
        continue;
      }
      this.alight.set(c, left - dt);
      const r = Math.min(4, Math.sqrt(g.reachOf(c))),
        { x, y, z } = c.pos;
      this.jet.blaze.cling(dt, c.pos, r, Math.min(1, left));
      if (!bite || (c.kind === 'core' && this.spent >= HOW.fireMost)) continue;
      const dmg = c.kind === 'core' ? HOW.alightCore : HOW.alightHit;
      if (c.kind === 'core') this.spent += dmg;
      g.shotDir.set(0, -1, 0);
      g.smite(c, x, y, z, 0, 0, dmg);
    }
    if (bite)
      for (const c of [...g.targets]) {
        if (!c.alive || c.kind === 'part' || c.kind === 'core' || c.kind === 'gong') continue;
        const q = l.find(p => p.p.distanceTo(c.pos) - Math.sqrt(g.reachOf(c)) < HOW.pyreWide);
        if (!q) continue;
        g.shotDir.copy(c.pos).sub(q.p).normalize();
        const { x, y, z } = c.pos;
        g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, HOW.pyreHit);
      }
    while (l.length && l[0].left <= 0) l.shift();
  }
  /** Burns whatever is in the stream now, out to `far`. */
  private scorch(far: number) {
    const g = this.game,
      hit: { c: Target; off: number }[] = [];
    for (const c of g.targets) {
      if (!c.alive) continue;
      const d = _b.copy(c.pos).sub(this.mouth).dot(this.face),
        size = Math.sqrt(g.reachOf(c)) + (c.kind === 'core' ? 2 : 0);
      if (d < -size || d - size > far) continue;
      const off = _c.copy(this.mouth).addScaledVector(this.jet.aim(d), d).distanceTo(c.pos) - size;
      if (off > this.jet.wide(d) + HOW.fireLick[0] + d * HOW.fireLick[1]) continue;
      hit.push({ c, off });
      if (off > this.jet.wide(d) * 0.6) this.jet.lick(c.pos, Math.max(0, d - 8));
    }
    hit.sort((p, q) => p.off - q.off);
    const part = hit.find(h => h.c.kind === 'part')?.c;
    for (const { c } of hit) {
      if (c.kind === 'part' && c !== part) continue; // one shackle at a time, or a long breath would take all four
      const boss = c.kind === 'core' || c.kind === 'part',
        dmg = c.kind === 'core' ? HOW.fireCore : HOW.fireHit;
      if (boss && this.spent >= (c.kind === 'core' ? HOW.fireMost : HOW.firePart)) continue;
      if (boss) this.spent += dmg;
      if (c.kind !== 'part' && c.kind !== 'gong') this.alight.set(c, HOW.alightFor);
      g.shotDir.copy(this.face);
      const { x, y, z } = c.pos;
      g.asBomb(() => g.smite(c, x, y, z, -this.face.x, -this.face.z, dmg));
    }
    const inside = (p: THREE.Vector3) => {
      const d = _b.copy(p).sub(this.mouth).dot(this.face);
      return d > 0 && d < far && _c.copy(this.mouth).addScaledVector(this.jet.aim(d), d).distanceTo(p) < this.jet.wide(d) + HOW.fireLick[0] + d * HOW.fireLick[1];
    };
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inside(o.p)) g.drones.fizz(o);
    for (const q of g.bay.barrels) if (q.alive && inside(q.p)) g.bay.light(q, 0.05);
    for (const h of g.bay.shells) if (h.hp > 0 && inside(h.p)) g.chip(h, 1);
  }

  /* ---------- the Scorpion's sting ---------- */
  private stab(dt: number, playing: boolean) {
    if (this.stabT < 0) return;
    const g = this.game,
      s = g.skiff,
      t = (this.stabT += dt),
      d = _a.copy(g.rig.aim).normalize(),
      side = _b.set(-d.z, 0, d.x).normalize(),
      up = _c.crossVectors(side, d).applyAxisAngle(d, s.over);
    if (!playing || s.dead || t >= BLOW.end) {
      this.stabT = -1;
      this.tail.hide();
      g.powerT = HOW.rest;
      return;
    }
    this.stern.copy(s.vent[0]).add(s.vent[1]).multiplyScalar(0.5);
    if (!this.stuck) {
      // it goes for what is under the crosshair, and for as long as it has not struck it follows that
      if (!this.mark?.alive) this.mark = g.lock?.alive ? g.lock : null;
      const c = this.mark;
      if (c && c.pos.distanceTo(this.stern) < HOW.stingFar + Math.sqrt(g.reachOf(c))) this.spot.copy(c.pos);
      else this.spot.copy(s.pos).addScaledVector(d, g.world.span(s.pos, d, HOW.stingFar));
    } else if (this.mark?.alive) this.spot.copy(this.mark.pos);
    this.tail.pose(t, this.stern, d, up, this.spot, clamp(g.camera.aspect, 0.42, 1));
    if (t >= BLOW.hit && !this.stuck) this.pierced();
    if (this.stuck && t < BLOW.stay) {
      // venom wells up round the wound and runs off it
      const { x, y, z } = this.tail.tip,
        [r, k, b] = VENOM;
      g.fx.spark(x, y, z, rand(-15, 15), rand(-4, 20), rand(-15, 15), rand(0.4, 0.8), rand(0.14, 0.3), r, k, b, 26, 0.6);
    }
  }
  /** It is in. */
  private pierced() {
    const g = this.game,
      from = this.stern.clone(),
      at = this.spot.clone(),
      way = at.clone().sub(from),
      L = way.length(),
      [r, k, b] = VENOM;
    this.stuck = true;
    way.divideScalar(Math.max(L, 1e-3));
    g.audio.tailHit(at.x, at.z);
    g.rig.shake(0.8);
    g.rig.punch(9);
    g.hitstop = Math.max(g.hitstop, CFG.hitstop * 2.2);
    g.fx.flash(at.x, at.y, at.z, 13, 0.22, r, k, b);
    g.fx.shock(at.x, at.y, at.z, HOW.splash, 0.45, r, k, b, false);
    for (let i = 0; i < 48; i++) {
      // the splash goes on past what it hit, in a fan
      _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(8, 30)).addScaledVector(way, rand(4, 34));
      if (i % 2) g.fx.puff(at.x, at.y, at.z, _b.x, _b.y, _b.z, rand(0.8, 1.7), rand(2.6, 5.4), 0.24, 0.8, 0.06);
      g.fx.spark(at.x, at.y, at.z, _b.x * 1.5, _b.y * 1.5 + 8, _b.z * 1.5, rand(0.5, 1.1), rand(0.16, 0.36), r, k, b, 30, 0.5);
    }
    let part: Target | null = null;
    for (const c of g.targets) if (c.alive && c.kind === 'part' && (!part || c.pos.distanceToSquared(at) < part.pos.distanceToSquared(at))) part = c;
    for (const c of [...g.targets]) {
      if (!c.alive || (c.kind === 'part' && c !== part)) continue;
      const size = Math.sqrt(g.reachOf(c)),
        on = clamp(_b.copy(c.pos).sub(from).dot(way), 0, L),
        hit = c === this.mark || _b.copy(from).addScaledVector(way, on).distanceTo(c.pos) - size < HOW.stingWide,
        near = c.pos.distanceTo(at) - size < HOW.splash;
      if ((hit || near) && c.kind !== 'gong') this.sick.set(c, HOW.sickFor);
      if (!hit) continue;
      g.shotDir.copy(way);
      const { x, y, z } = c.pos;
      g.asBomb(() => g.smite(c, x, y, z, -way.x, -way.z, c.kind === 'core' ? HOW.stingCore : c.kind === 'part' ? HOW.stingPart : HOW.stingHit));
    }
    this.sickT = HOW.sickGap;
  }
  /** Its venom at work in whatever has it. */
  private ail(dt: number, playing: boolean) {
    if (!this.sick.size) return;
    const g = this.game,
      bite = playing && (this.sickT -= dt) <= 0,
      [r, k, b] = VENOM;
    if (bite) this.sickT = HOW.sickGap;
    for (const [c, left] of [...this.sick]) {
      if (!c.alive || left <= 0) {
        this.sick.delete(c);
        continue;
      }
      this.sick.set(c, left - dt);
      const R = Math.min(5, Math.sqrt(g.reachOf(c))),
        { x, y, z } = c.pos;
      if (Math.random() < dt * 26) g.fx.spark(x + rand(-R, R) * 0.7, y + rand(-R, R) * 0.5, z + rand(-R, R) * 0.7, rand(-2, 2), rand(-1, 3), rand(-2, 2), rand(0.5, 0.9), rand(0.16, 0.34), r, k, b, 16, 0.6);
      if (Math.random() < dt * 7) g.fx.puff(x + rand(-R, R) * 0.5, y, z + rand(-R, R) * 0.5, rand(-2, 2), rand(3, 7), rand(-2, 2), rand(0.7, 1.2), R * rand(0.4, 0.7), 0.16, 0.5, 0.05);
      if (!bite) continue;
      g.shotDir.set(0, -1, 0);
      g.asBomb(() => g.smite(c, x, y, z, 0, 0, c.kind === 'core' ? HOW.sickCore : c.kind === 'part' ? HOW.sickPart : HOW.sickHit));
    }
  }

  /* ---------- every frame ---------- */
  /** In the game's own fixed steps. */
  step(dt: number) {
    this.swoop.step(dt);
    this.stoop.step();
    this.tempest.step(dt);
  }
  /** What the Shadow's black fire and the Arrow's upgrades look like now. `ahead` is the unspent part of a step. */
  paint(ahead: number) {
    this.umbra.draw(() => {
      this.veil.draw();
      this.shades.draw();
      this.gloom.draw();
      this.haunt.draw();
      this.prowl.draw();
    });
    this.kindling.draw(() => {
      this.quills.draw(ahead);
      this.swoop.draw(ahead);
      this.stoop.draw();
    });
  }
  update(dt: number, playing: boolean) {
    this.dive(dt, playing);
    this.chain.update(dt, playing);
    this.shades.update(dt, playing);
    this.quills.update(dt, playing);
    this.volts.update(dt);
    this.dynamo.update(dt);
    this.tracer.update(dt);
    this.gloom.update(dt, playing);
    this.haunt.update(dt, playing);
    this.prowl.update(dt, playing);
    this.scoops.update(dt, playing);
    this.tempest.update(dt);
    this.veil.update(dt, playing);
    this.umbra.update(dt);
    this.swoop.update(dt);
    this.stoop.update(dt);
    this.kindling.update(dt);
    for (const q of this.rings) {
      q.age += dt;
      q.p.addScaledVector(q.v, dt);
    }
    while (this.rings.length && this.rings[0].age > 0.5) this.rings.shift();
    this.call(playing);
    this.breathe(dt, playing);
    this.stab(dt, playing);
    this.ail(dt, playing);
  }
  /** A boom: one hard edge with a soft one running after it. */
  private hoop(q: Ring, r: Parameters<Ways['trails']>[0]) {
    const k = q.age / 0.5,
      out = 1 - (1 - k) ** 2.4,
      from = 4.5, // open from the start, so that the crosshair is never behind it
      left = (1 - k) ** 1.3 * 0.9,
      tone = this.own(2.2, 0.4);
    for (const [lag, wide, hot] of [
      [1, 0.5, 1],
      [0.86, 1.5, 0.15],
      [0.7, 0.9, 0],
    ]) {
      r.start(4);
      for (let i = 0; i <= LOOP + 2; i++) {
        const n = i % LOOP,
          a = (n / LOOP) * TAU,
          R = (from + (HOW.boomFar - from) * out) * lag * (1 + Math.sin(n * 1.7 + lag * 9) * 0.012),
          c = Math.cos(a) * R,
          u = Math.sin(a) * R;
        r.to(q.p.x + q.u.x * c + q.w.x * u, q.p.y + q.u.y * c + q.w.y * u, q.p.z + q.u.z * c + q.w.z * u, wide * (0.5 + out), ...tone, hot, left * (hot ? 1 : 0.55));
      }
      r.end();
    }
  }
  /** Ribbons: the boom, and what trails behind the bolts, seekers and shadows. */
  trails(r: { start(cap?: number): void; to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number): void; end(): void }) {
    this.quills.trails(r);
    this.haunt.trails(r);
    this.volts.fly();
    this.dynamo.fly();
    this.tracer.fly();
    this.tracer.trails(r);
    this.volts.trails(r);
    this.swoop.trails(r);
    for (const q of this.rings) this.hoop(q, r);
  }
}
