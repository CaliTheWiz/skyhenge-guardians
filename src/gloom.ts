/* SKYHENGE GUARDIANS / gloom.ts
   The Shadow's gun as it is upgraded in the forge. Two paths, one in use at a time, each level with all of the one before:
     hide  1  charging the Lance fades the ship from sight. Enemies go on shooting at where they last saw it
           2  a Lance let go from there rips the air open: wider, and harder
           3  whoever that beats, the ship stays hidden, and the next Lance is charged at once
     rise  1  what is beaten gets up again as a shadow and throws itself at the next enemy
           2  first it flies beside the ship for a few Lances and fires one of its own with each
           3  two get up for each, and all their Lances meet where the ship aims and go right through
   What it is drawn with is umbra.ts. ways.ts owns one of these and tells it which level is in use. */
import * as THREE from 'three';
import { clamp, rand, smooth } from './config';
import { FIGURE, SLIT, TEAR } from './umbra';
import type { Umbra } from './umbra';
import type { Veil } from './veil';
import type { GameManager } from './main';
import type { Level } from './upgrades';
import type { Target } from './types';

export const GLOOM = {
  // out of sight
  fade: 0.2, // how far the Lance is charged when the ship is gone
  ripFrom: 0.5, // and how far for a rip
  ripWide: 2.3,
  ripHit: 1.5,
  ripBoss: 1.2,
  ripNear: 10, // metres round where it strikes that the tear reaches
  ripRest: 0.6, // and what those there get of it
  stay: 1.8, // seconds it stays hidden, and the next Lance ready, after beating someone
  // the shadows
  most: [3, 3, 6],
  tall: 4, // half their height, and how much of it is left beside the ship, by level
  small: [1, 0.72, 0.6],
  up: 0.45, // seconds it takes to get up
  after: 0.12, // and before it starts
  waits: 9, // seconds it stays by the ship with nobody to go for
  volleys: 5, // Lances fired beside the ship before it throws itself
  pace: 95,
  far: 110,
  burst: 11,
  burstHit: 7,
  shot: 5, // with a full Lance
  shotBoss: [0, 0.4, 0.25], // share of it that a boss takes, by level
  burstBoss: 0.4,
  past: 45, // metres their Lances go on past where they meet
} as const;

/** Which path is in use, and how far. */
export interface Dark {
  readonly way: 'hide' | 'rise';
  readonly level: Level;
}
interface Risen {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly size: number;
  readonly own: number;
  n: number;
  age: number;
  /** Seconds left by the ship, and Lances left to fire there. */
  left: number;
  shots: number;
  thrown: number;
  /** How far it has settled in beside the ship. */
  home: number;
  on: Target | null;
}
const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);
/** What feels less of all this. */
export const boss = (c: Target) => c.kind === 'core' || c.kind === 'part' || (c.kind === 'sand' && c.role === 'boss');

export class Gloom {
  private arm: Dark | null = null;
  /** The next Lance needs no charging. */
  private ready = false;
  /** This Lance is a rip, and whom it has beaten. */
  private rip = false;
  readonly risen: Risen[] = [];
  private count = 0;

  constructor(
    private readonly game: GameManager,
    private readonly umbra: Umbra,
    private readonly veil: Veil,
  ) {}
  fit(arm: Dark | null) {
    if (arm?.way !== this.arm?.way || arm?.level !== this.arm?.level) this.clear();
    this.arm = arm;
  }
  get on() {
    const g = this.game;
    return g.below || g.skiff.st.gun !== 'lance' ? null : this.arm;
  }
  private level(way: Dark['way']) {
    return this.on?.way === way ? this.on.level : 0;
  }
  clear() {
    this.ready = this.rip = false;
    this.risen.length = 0;
  }

  /* ---------- out of sight ---------- */
  /** The trigger is down: how far the Lance is charged already. */
  charged(k: number) {
    if (!this.ready) return k;
    this.ready = false;
    return 1;
  }
  /** The Lance goes off, charged this far. How much harder and wider it is. */
  fired(k: number, aim: THREE.Vector3) {
    const g = this.game;
    this.rip = this.veil.dark && k >= GLOOM.ripFrom && this.level('hide') > 1;
    this.veil.fired();
    if (this.level('rise') > 1 && k > 0.3) this.volley(k, aim);
    if (!this.rip) return null;
    g.audio.rip();
    g.rig.punch(7);
    g.rig.shake(0.16);
    return { hit: GLOOM.ripHit, boss: GLOOM.ripBoss, wide: GLOOM.ripWide };
  }
  /** What the Lance looks like, and what comes of whom it hit. False when the plain one is to be drawn. */
  loosed(from: THREE.Vector3, to: THREE.Vector3, k: number, hit: Target[]) {
    const lv = this.on;
    if (!lv) return false;
    const g = this.game,
      { umbra } = this,
      calm = g.bay.salvo.calm,
      first = hit.reduce<Target | null>((p, c) => (!p || c.pos.distanceToSquared(from) < p.pos.distanceToSquared(from) ? c : p), null);
    _d.copy(to).sub(from).normalize();
    umbra.open(TEAR, from, to, (this.rip ? 2.6 : 1.3) * (0.35 + 0.65 * k), this.rip ? 0.5 : 0.3, { hold: this.rip ? 0.3 : 0.2, heat: calm ? 0.7 : 1.1 });
    g.bay.salvo.ray(from, to, k * 0.7); // the light of the plain one, under it
    for (const c of hit) this.wound(c, k);
    if (this.rip) {
      // the air parts where it struck: a slit as tall as a house, leaning, with rags of it blown on past
      const at = first ? _a.copy(first.pos) : _a.copy(from).addScaledVector(_d, Math.min(90, from.distanceTo(to))),
        R = clamp(at.distanceTo(g.rig.eye) * 0.2, 7, 15);
      _u.set(-_d.z, 0, _d.x).normalize();
      _w.copy(UP).multiplyScalar(Math.cos(0.42)).addScaledVector(_u, Math.sin(0.42) * (this.count++ % 2 ? 1 : -1));
      umbra.open(SLIT, _b.copy(at).addScaledVector(_w, -R), at.clone().addScaledVector(_w, R), R * 0.32, 0.44, { rise: 0.05, hold: 0.25 });
      this.umbra.embers(at, _d, 34, 46);
      for (const c of [...g.targets]) {
        if (!c.alive || hit.includes(c) || boss(c) || c.kind === 'gong' || c.pos.distanceTo(at) - Math.sqrt(g.reachOf(c)) > GLOOM.ripNear) continue;
        const { x, y, z } = c.pos;
        g.shotDir.copy(c.pos).sub(at).normalize();
        g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, g.skiff.st.dmg * k * k * GLOOM.ripRest);
        hit.push(c);
        this.wound(c, k * 0.7);
      }
    }
    if (this.rip && this.level('hide') > 2 && hit.some(c => !c.alive)) {
      this.veil.hold(GLOOM.stay);
      this.ready = true;
      g.audio.unseen();
    }
    this.rip = false;
    return true;
  }
  /** Where it goes in, a small ragged hole. */
  private wound(c: Target, k: number) {
    const R = clamp(Math.sqrt(this.game.reachOf(c)), 1.5, 4.5) * (0.6 + 0.6 * k) * (c.alive ? 0.8 : 1.35);
    this.umbra.hole(c.pos, R, c.alive ? 0.28 : 0.5);
    this.umbra.embers(c.pos, _d, c.alive ? 8 : 20, 26);
  }
  /* ---------- what gets up ---------- */
  /** Something was beaten. True if it is dealt with here. */
  fell(c: Target) {
    const lv = this.level('rise');
    if (!lv) return false;
    if (c.kind === 'gong' || c.kind === 'seal' || c.pos.distanceTo(this.game.skiff.pos) > 160) return true;
    const at = c.pos.clone(),
      size = c.kind === 'brute' ? 1.3 : 1;
    this.game.bay.later(GLOOM.after, () => {
      for (let i = 0; i < (lv > 2 ? 2 : 1); i++) this.rise(at, size, i);
    });
    return true;
  }
  private rise(at: THREE.Vector3, size: number, nth: number) {
    const g = this.game,
      lv = this.level('rise');
    if (!lv || g.skiff.dead) return;
    const by = this.risen.filter(q => !q.thrown);
    if (by.length >= GLOOM.most[lv - 1]) this.hurl(by[0]); // the oldest makes room, and not for nothing
    const F = g.rig.sight(),
      side = (nth ? -1 : 1) * (lv > 2 ? 3 : 0),
      p = at.clone().add(_a.set(-F.z * side, -1.5, F.x * side));
    this.risen.push({ p, v: new THREE.Vector3(0, 9, 0), size, own: rand(40), n: ++this.count, age: 0, left: GLOOM.waits, shots: GLOOM.volleys, thrown: 0, home: 0, on: null });
    if (!nth) {
      g.audio.shadeUp(at.x, at.z);
      this.umbra.hole(at, size * 2.6, 0.45);
    }
    this.umbra.embers(p, UP, 14, 16);
  }
  private hurl(q: Risen) {
    const g = this.game;
    q.on = g.lock?.alive && this.level('rise') > 1 ? g.lock : g.ways.shades.foe(q.p, GLOOM.far);
    if (!q.on) return;
    q.thrown = 1e-3;
    q.v.copy(g.skiff.vel).multiplyScalar(0.5);
    g.audio.leap(q.p.x, q.p.z);
  }
  /** Where the ship's own shot goes: its target, or a place far ahead. */
  private volley(k: number, aim: THREE.Vector3) {
    const g = this.game,
      lv = this.level('rise'),
      by = this.risen.filter(q => !q.thrown && q.age > GLOOM.up * 0.5),
      to = g.lock?.alive ? g.lock.pos.clone() : g.skiff.pos.clone().addScaledVector(aim, g.world.span(g.skiff.pos, aim, 100));
    if (!by.length) return;
    by.forEach((q, i) =>
      g.bay.later(lv > 2 ? 0.05 : 0.04 + i * 0.06, () => {
        if (g.skiff.dead || !this.on) return;
        this.lance(q.p, g.lock?.alive ? g.lock.pos : to, k, lv > 2);
        g.audio.shadeShot(q.p.x, q.p.z, false);
        if (--q.shots <= 0 && !q.thrown) this.hurl(q);
      }),
    );
    if (lv > 2 && by.length > 1)
      g.bay.later(0.06, () => {
        const at = g.lock?.alive ? g.lock.pos : to;
        this.umbra.hole(at, clamp(at.distanceTo(g.rig.eye) * 0.055, 2.5, 6) * (0.7 + by.length * 0.1), 0.5, 1.2);
        g.audio.shadeBurst(at.x, at.z);
      });
  }
  /** One of theirs. It stops at the first it hits, or goes through all of them. */
  private lance(from: THREE.Vector3, to: THREE.Vector3, k: number, through: boolean) {
    const g = this.game,
      d = new THREE.Vector3().copy(to).sub(from),
      far = d.length() + (through ? GLOOM.past : 6);
    d.normalize();
    const L = g.world.span(from, d, far),
      hit: { c: Target; t: number }[] = [];
    for (const c of g.targets) {
      if (!c.alive || c.kind === 'gong') continue;
      const t = clamp(_a.copy(c.pos).sub(from).dot(d), 0, L);
      if (_a.copy(from).addScaledVector(d, t).distanceTo(c.pos) < Math.sqrt(g.reachOf(c)) + 0.8) hit.push({ c, t });
    }
    hit.sort((p, q) => p.t - q.t);
    if (!through) hit.length = Math.min(1, hit.length);
    const end = from.clone().addScaledVector(d, through || !hit.length ? L : hit[0].t);
    this.umbra.open(TEAR, from, end, through ? 0.8 : 0.6, 0.28, { hold: 0.15 });
    g.bay.salvo.ray(from, end, 0.3);
    for (const { c } of hit) {
      if (!c.alive) continue;
      const { x, y, z } = c.pos;
      g.shotDir.copy(d);
      g.smite(c, x, y, z, -d.x, -d.z, Math.max(1, GLOOM.shot * k * k) * (boss(c) ? GLOOM.shotBoss[this.level('rise') - 1] : 1));
      _d.copy(d);
      this.umbra.embers(c.pos, _d, 6, 24);
    }
  }
  /** It throws itself into someone and comes apart. */
  private burst(q: Risen) {
    const g = this.game,
      { x, z } = q.p,
      { size } = q;
    this.risen.splice(this.risen.indexOf(q), 1);
    g.audio.shadeBurst(x, z);
    this.umbra.hole(q.p, 6 * size, 0.55, 1.2);
    this.umbra.embers(q.p, _d.copy(q.v).normalize(), 30, 40);
    for (const c of [...g.targets]) {
      if (!c.alive || c.kind === 'gong' || (c !== q.on && c.kind === 'part')) continue;
      if (c !== q.on && c.pos.distanceTo(q.p) - Math.sqrt(g.reachOf(c)) > GLOOM.burst) continue;
      g.shotDir.copy(c.pos).sub(q.p).normalize();
      g.smite(c, c.pos.x, c.pos.y, c.pos.z, -g.shotDir.x, -g.shotDir.z, GLOOM.burstHit * size * (boss(c) ? GLOOM.burstBoss : 1));
    }
  }

  /* ---------- every frame ---------- */
  update(dt: number, playing: boolean) {
    const g = this.game,
      s = g.skiff;
    if (!this.on || s.dead) {
      if (this.risen.length) this.clear();
      return;
    }
    if (this.level('hide')) {
      if (this.veil.left <= 0) this.ready = false;
      this.veil.wish(g.inp.fire && g.lanceK >= GLOOM.fade, g.inp.fire ? g.lanceK / GLOOM.fade : 0);
    }
    if (this.risen.length) {
      _u.set(-g.rig.aim.z, 0, g.rig.aim.x).normalize().applyAxisAngle(_d.copy(g.rig.aim).normalize(), s.over);
      const by = this.risen.filter(q => !q.thrown);
      for (const q of [...this.risen]) this.fly(q, dt, by.indexOf(q), playing);
    }
  }
  private fly(q: Risen, dt: number, rank: number, playing: boolean) {
    const g = this.game,
      s = g.skiff,
      lv = this.level('rise');
    q.age += dt;
    if (q.age < GLOOM.up) {
      q.p.addScaledVector(q.v, dt);
      return;
    }
    if (q.thrown) {
      q.thrown += dt;
      q.home = Math.max(0, q.home - dt * 4);
      if (!q.on?.alive) q.on = g.ways.shades.foe(q.p, GLOOM.far);
      if (!q.on) {
        q.thrown = 0;
        return;
      }
      _a.copy(q.on.pos).sub(q.p);
      const D = _a.length(),
        pace = Math.max(GLOOM.pace, D / 0.6);
      q.v.lerp(_a.multiplyScalar(pace / Math.max(D, 0.1)), 1 - Math.exp(-(5 + q.thrown * 14) * dt));
      q.p.addScaledVector(q.v, dt);
      if (playing && (D < Math.sqrt(g.reachOf(q.on)) + pace * dt + 1.5 || q.thrown > 2.5)) this.burst(q);
      return;
    }
    if (lv === 1 && playing) this.hurl(q);
    if (q.thrown) return;
    q.left -= dt;
    if (q.left <= 0) {
      if (lv > 1 && playing) this.hurl(q);
      if (!q.thrown) {
        this.umbra.embers(q.p, UP, 12, 10);
        this.risen.splice(this.risen.indexOf(q), 1);
      }
      return;
    }
    // on both sides of the ship and ahead of it, one above the other, so that the middle stays clear
    const side = rank % 2 ? 1 : -1,
      out = rank >> 1,
      room = clamp(g.camera.aspect, 0.5, 1.6);
    _a.copy(s.pos).addScaledVector(_u, side * (4 + 5.6 * room + out * 2.2 * (room - 0.3))).addScaledVector(g.rig.aim, 12);
    _a.y += 0.2 + out * 3.3 + Math.sin(q.age * 2.1 + q.own) * 0.6;
    q.p.addScaledVector(s.vel, dt).lerp(_a, 1 - Math.exp(-(6 - out * 0.7) * dt));
    q.v.copy(s.vel);
    q.home = Math.min(1, q.home + dt * 2.5);
  }
  /** One picture, while the umbra is drawn. */
  draw() {
    const { umbra } = this;
    for (const q of this.risen) {
      const up = smooth(0, GLOOM.up, q.age),
        go = q.thrown ? 1 : smooth(0, 0.5, q.left),
        S = GLOOM.tall * q.size * (0.5 + 0.5 * up) * (1 - q.home * (1 - GLOOM.small[Math.max(0, this.level('rise') - 1)]));
      if (q.thrown) {
        // thrown, it is drawn out along its way
        _d.copy(q.v).normalize();
        _w.copy(UP).multiplyScalar(0.55).addScaledVector(_d, 1).normalize();
        umbra.put(TEAR, _a.copy(q.p).addScaledVector(_d, -Math.min(16, q.thrown * 60)), q.p, 1.5, 0.8, q.own);
      } else _w.copy(UP);
      umbra.put(FIGURE, _a.copy(q.p).addScaledVector(_w, -S), _b.copy(q.p).addScaledVector(_w, S), S * 0.78, up * go, q.own, 0.9, 3, q.thrown ? 0 : 1 - smooth(0.7, 1.3, q.age));
    }
  }
}
