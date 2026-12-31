/* SKYHENGE GUARDIANS / veil.ts
   The Shadow out of sight, for whichever of its upgrades hides it: the hull turns to clear glass, black flames close over it and die down
   to a few licks, and enemies are left with the last place they saw it. gloom.ts, haunt.ts and prowl.ts say when. */
import * as THREE from 'three';
import { smooth } from './config';
import { FLAME } from './umbra';
import type { Umbra } from './umbra';
import type { GameManager } from './main';

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);

export class Veil {
  dark = false;
  /** Seconds it stays hidden whatever happens. */
  left = 0;
  private want = false;
  /** How far the flames have closed over the hull, how far they are about to, and how long it has been hidden. */
  private cloak = 0;
  private soon = 0;
  private hidden = 0;

  constructor(
    private readonly game: GameManager,
    private readonly umbra: Umbra,
  ) {}
  private show(dark: boolean) {
    if (this.dark === dark) return;
    this.dark = dark;
    this.hidden = 0;
    this.game.skiff.shroud(dark);
    if (dark) this.game.audio.fadeOut();
  }
  clear() {
    this.show(false);
    this.left = this.cloak = this.soon = 0;
    this.want = false;
  }
  /** Out of sight for at least this long. */
  hold(secs: number) {
    this.left = Math.max(this.left, secs);
    this.show(true);
  }
  /** Out of sight for this step, or `soon` to be, 0 to 1. */
  wish(on: boolean, soon = 0) {
    this.want = on;
    this.soon = soon;
  }
  /** It fired, which shows it unless something else keeps it hidden. */
  fired() {
    if (this.left <= 0) this.show(false);
  }
  update(dt: number, playing: boolean) {
    if (this.game.skiff.dead) return this.clear();
    if (playing) {
      this.left = Math.max(0, this.left - dt);
      this.show(this.left > 0 || this.want);
    }
    if (this.dark) this.hidden += dt;
    this.cloak += ((this.dark ? 1 : this.soon) - this.cloak) * (1 - Math.exp(-(this.dark ? 16 : 9) * dt));
    this.want = false;
    this.soon = 0;
  }
  draw() {
    const s = this.game.skiff;
    if (this.cloak < 0.03 || s.dead) return;
    // flames close over the hull from behind it, and burn low round where it is for as long as it is hidden
    const k = this.cloak * (1 - 0.55 * smooth(0.18, 0.6, this.hidden)),
      { eye } = this.game.rig;
    _d.copy(s.pos).sub(eye).normalize();
    _u.crossVectors(_d, UP).normalize();
    _w.crossVectors(_u, _d);
    _a.copy(s.pos).addScaledVector(_d, 2.4).addScaledVector(_w, -1.9);
    this.umbra.put(FLAME, _a, _b.copy(_a).addScaledVector(_w, 4.2 + 1.2 * k), 5.6, k, 3, 1, 7);
  }
}
