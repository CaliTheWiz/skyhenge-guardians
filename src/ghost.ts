/* SKYHENGE GUARDIANS / ghost.ts
   A see-through ship that flies the fastest full clear recorded on this device. Every run is recorded, ten times a second, and
   thrown away unless it was flown from the canyon to the end and won. The ghost only shows when it is switched on. */
import * as THREE from 'three';
import { CHASSIS_CONFIGS, fmtTime } from './config';
import { hologramMaterial, TIME } from './textures';
import { weld } from './world';
import type { PlayerSkiff } from './entities';
import type { ChassisId, GhostRun } from './types';

const ROUTE = 'skyhenge-ghost-route',
  SHOW = 'skyhenge-ghost-show',
  /** Raise this when the map changes enough that an old route would fly through rock. Older routes are then ignored. */
  MAP = 2,
  RATE = 10, // samples a second
  SIZE = 7, // numbers in a sample: place, then rotation
  MOST = 30 * 60 * RATE, // a longer run is not kept at all, rather than kept without its end
  FINE = 50, // steps in a meter
  TURN = 32767,
  LEAP = 14; // meters between two samples that only a blink or a rewind can cover: jump, don't glide

const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
const _q = new THREE.Quaternion();

const pack = (path: Int16Array) => {
  const u = new Uint8Array(path.buffer, path.byteOffset, path.byteLength);
  let s = '';
  for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192));
  return btoa(s);
};
const unpack = (text: string) => new Int16Array(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer);
/** A route has a sample for every tenth of its time. One that was cut short or edited does not. */
const whole = (path: Int16Array, time: number) => path.length % SIZE === 0 && Math.abs(path.length / SIZE - 1 - time * RATE) <= 1.5;

/** Reads the saved route. Storage can hold anything, so everything is looked at before it is trusted. */
const load = (): GhostRun | null => {
  try {
    const d = JSON.parse(localStorage.getItem(ROUTE) ?? 'null') as Record<string, unknown> | null;
    if (typeof d !== 'object' || d === null || d.map !== MAP) return null;
    const { time, ship, path } = d;
    if (typeof time !== 'number' || !(time > 0) || typeof ship !== 'string' || !(ship in CHASSIS_CONFIGS) || typeof path !== 'string') return null;
    const flown = unpack(path);
    return whole(flown, time) ? { time, ship: ship as ChassisId, path: flown } : null;
  } catch {
    return null; // storage blocked or damaged: there is no ghost
  }
};

export class Ghost {
  /** The switch. Off until a player turns it on. */
  on = false;
  private best = load();
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly look = { uTime: TIME, uA: { value: 0 } };
  private hull: ChassisId | null = null;
  private readonly skiff: PlayerSkiff;
  // the run underway
  private readonly rec = new Int16Array(MOST * SIZE);
  private n = 0;
  private good = false;
  private readonly was = { t: 0, p: new THREE.Vector3(), q: new THREE.Quaternion() };
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly c = new THREE.Vector3();
  private readonly d = new THREE.Vector3();

  constructor(scene: THREE.Scene, skiff: PlayerSkiff) {
    this.skiff = skiff;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), hologramMaterial(this.look, true, new THREE.Color(0.6, 0.72, 1))); // moon white: pink is danger, and the decoy is cyan
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
    try {
      this.on = localStorage.getItem(SHOW) === '1';
    } catch {
      /* storage blocked: it stays off */
    }
  }
  /** Which flight the ghost is, in words, so nobody has to guess. */
  get story() {
    return this.best
      ? `Flies your ${fmtTime(this.best.time)} win in the ${CHASSIS_CONFIGS[this.best.ship].name}, the fastest one recorded on this device.`
      : 'No ghost yet. Win a full run and it will fly your route.';
  }
  /** The time of the flight it replays, or null while there is none. */
  get time() {
    return this.best?.time ?? null;
  }
  toggle() {
    this.on = !this.on;
    if (!this.on) this.hide();
    try {
      localStorage.setItem(SHOW, this.on ? '1' : '0');
    } catch {
      /* it holds until the page closes */
    }
  }
  hide() {
    this.mesh.visible = false;
    this.look.uA.value = 0;
  }
  /** Starts recording, with the run's clock. A run picked up from a checkpoint is missing its start, so it can't be kept. */
  begin(full: boolean) {
    this.n = 0;
    this.good = full;
    this.was.t = 0;
    this.hide();
    if (!full || !this.on || !this.best) return;
    if (this.hull !== this.best.ship) {
      this.hull = this.best.ship;
      this.mesh.geometry.dispose();
      this.mesh.geometry = weld(this.skiff.bodies[this.hull].holo, ['position', 'normal', 'aBary']);
    }
    this.mesh.visible = true;
  }
  /** Samples land on exact tenths of a second, worked out between two frames, so the replay never stutters. */
  record(t: number) {
    if (!this.good) return;
    const { was, rec } = this,
      p = this.skiff.view,
      q = this.skiff.root.quaternion;
    if (!this.n) {
      was.p.copy(p);
      was.q.copy(q);
    }
    // a hole in the clock, or a run too long to hold: keep nothing rather than make up the rest
    if (t - was.t > 0.5 || t * RATE >= MOST - 1) {
      this.good = false;
      return;
    }
    for (; this.n <= t * RATE; this.n++) {
      const leapt = was.p.distanceToSquared(p) > LEAP * LEAP,
        k = leapt ? 1 : clamp((this.n / RATE - was.t) / Math.max(t - was.t, 1e-6), 0, 1),
        o = this.n * SIZE;
      rec[o] = Math.round(lerp(was.p.x, p.x, k) * FINE);
      rec[o + 1] = Math.round(lerp(was.p.y, p.y, k) * FINE);
      rec[o + 2] = Math.round(lerp(was.p.z, p.z, k) * FINE);
      _q.copy(was.q).slerp(q, k);
      rec[o + 3] = Math.round(_q.x * TURN);
      rec[o + 4] = Math.round(_q.y * TURN);
      rec[o + 5] = Math.round(_q.z * TURN);
      rec[o + 6] = Math.round(_q.w * TURN);
    }
    was.t = t;
    was.p.copy(p);
    was.q.copy(q);
  }
  /** The run was won. Keeps its route if there is none yet or it beat the one there is. Says whether it did. */
  finish(time: number, ship: ChassisId) {
    const path = this.rec.slice(0, this.n * SIZE),
      keep = this.good && whole(path, time) && (!this.best || time < this.best.time);
    this.good = false;
    if (!keep) return false;
    this.best = { time: +time.toFixed(2), ship, path };
    try {
      localStorage.setItem(ROUTE, JSON.stringify({ map: MAP, time: this.best.time, ship, path: pack(path) }));
    } catch {
      /* storage blocked or full: it lasts until the page closes */
    }
    return true;
  }
  private at(i: number, out: THREE.Vector3) {
    const d = this.best!.path,
      o = clamp(i, 0, d.length / SIZE - 1) * SIZE;
    return out.set(d[o], d[o + 1], d[o + 2]).divideScalar(FINE);
  }
  /** Puts it where that flight was at this moment of the clock. It fades close to the ship and close to the lens, where it would
      be in the way, and when its flight or this one is over. */
  fly(t: number, dt: number, lens: THREE.Vector3, live: boolean) {
    if (!this.mesh.visible || !this.best) return;
    const { a, b, c, d, mesh } = this,
      path = this.best.path,
      last = path.length / SIZE - 1,
      f = Math.min(t * RATE, last),
      i = Math.floor(f),
      k = f - i;
    this.at(i, b);
    this.at(i + 1, c);
    if (b.distanceTo(c) > LEAP) mesh.position.copy(k < 0.5 ? b : c);
    else {
      // a smooth curve through four samples, unless the ones at the ends belong to the far side of a jump
      if (this.at(i - 1, a).distanceTo(b) > LEAP) a.copy(b);
      if (this.at(i + 2, d).distanceTo(c) > LEAP) d.copy(c);
      for (const x of ['x', 'y', 'z'] as const)
        mesh.position[x] = b[x] + 0.5 * k * (c[x] - a[x] + k * (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x] + k * (3 * (b[x] - c[x]) + d[x] - a[x])));
    }
    const o = i * SIZE,
      m = Math.min(i + 1, last) * SIZE;
    mesh.quaternion.set(path[o + 3], path[o + 4], path[o + 5], path[o + 6]).normalize();
    mesh.quaternion.slerp(_q.set(path[m + 3], path[m + 4], path[m + 5], path[m + 6]).normalize(), k);
    const over = !live || t * RATE >= last,
      clear = smoothstep(mesh.position.distanceTo(this.skiff.view), 3, 9) * smoothstep(mesh.position.distanceTo(lens), 5, 14);
    this.look.uA.value = damp(this.look.uA.value, over ? 0 : clear, clear < this.look.uA.value ? 12 : 4, dt);
    if (over && this.look.uA.value < 0.02) this.hide();
  }
}
