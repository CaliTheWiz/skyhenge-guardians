/* SKYHENGE GUARDIANS / orbit.ts
   Flying round worlds. Everywhere else up is up; here it is whichever way leads away from the nearest world. `tilt` turns the whole of a
   ship's flying, its sticks, its nose and the lens behind it, from the level map it was made for to where it is now, so that flying
   level carries you round a world and pointing up takes you off it. Nothing steers for the player: only what counts as level turns. */
import * as THREE from 'three';
import { LOOK, clamp, damp, lerp, smooth } from './config';
import type { PlayerSkiff } from './entities';

/** Something that pulls: where, how big, and how far off its ground the pull ends. */
export interface Orb {
  readonly at: THREE.Vector3;
  readonly R: number;
  readonly reach: number;
  /** How far a ship can dive under the height it settles at, into air that carries it more and more. Without this there is ground there. */
  readonly give?: number;
  /** Hills and holes, where it has any: it is these that stop a ship then, and not a ball. */
  readonly ground?: Ground;
  /** It swims, and bends as it does. It only says which way is up, and rolls the lens to that: it neither draws a ship down nor turns the way it goes, or nobody could aim at anything on it. */
  readonly soft?: boolean;
}
export interface Ground {
  /** How much the world has to say about which way is up at a place, from 0, down one of its holes, to 1. */
  hold(p: THREE.Vector3): number;
  /** How far the nearest rock is. Less than nothing inside it. */
  clear(p: { readonly x: number; readonly y: number; readonly z: number }): number;
  /** The way off that. */
  off(p: THREE.Vector3, to: THREE.Vector3): THREE.Vector3;
}
/** A river's pull on a ship in it: which way it runs there, and how deep in it the ship is, from 0 to 1. */
export interface Current {
  readonly way: THREE.Vector3;
  deep: number;
  /** The nearest place in it, and how far off that is. */
  readonly at: THREE.Vector3;
  off: number;
}
export const ORBIT = {
  most: 4.2, // as fast as swinging gets a ship, as a multiple of its own speed
  open: 1.35, // what is left of that after a while in open space
  river: 2.15, // and in a river
  ride: 2.5, // and along something that swims, as seen from its back
  hills: 1.5, // over hills, and down in the caves under them
  caves: 1.2,
  gain: 0.2, // how fast it is won, low down
  fade: 9, // seconds it takes to go
  low: 20, // how high a world lets a ship settle
  pull: 30, // m/s it draws a ship down with from above that
  sink: 9, // the same over hills, where there is something to be seen on the way
  skin: 8, // nearer than this it pushes back
  carry: 34, // m/s a river moves whatever is in it
  edge: 330, // this far from every world and river, the way bends back to the nearest
  bend: 1.15, // radians a second, at the most
  roll: 1.7, // the fastest the lens rolls to find its feet
} as const;

const _q = new THREE.Quaternion(),
  _r = new THREE.Quaternion(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _f = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _t = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);

export class Orbit {
  /** From the level map to here, and the way back. */
  readonly tilt = new THREE.Quaternion();
  readonly back = new THREE.Quaternion();
  /** How many times its own speed the ship is making. */
  swift = 1;
  /** The world it is near, how high over it, and how much of the way it is held: 0 not at all, 1 altogether. */
  near: Orb | null = null;
  high = Infinity;
  held = 0;
  /** Down one of its holes: how far no way is up but the ship's own, from 0 to 1. */
  free = 0;
  /** Radians flown round it since coming in. */
  swung = 0;
  /** Thrown out, with how fast that was. */
  onFling: (k: number) => void = () => {};
  /** Its ground was touched: the way off it, and how hard. */
  onTouch: (n: THREE.Vector3, hard: number) => void = () => {};
  /** Away from the world the ship is near. */
  readonly up = new THREE.Vector3(0, 1, 0);
  private wasHeld = false;
  /** How fast the lens is rolling now. */
  private rolling = 0;
  /** Somewhere out in the dark that a ship may fly to after all, and how far off that still is while it does. Heading for it, nothing bends the way back. */
  lure: THREE.Vector3 | null = null;
  lured = Infinity;
  /** The same, but only for as long as a ship is pointed at it, and something that swims there and pulls like a world. */
  goal: THREE.Vector3 | null = null;
  extra: Orb | null = null;
  /** Something else has hold of the ship, and brings it wherever it goes. */
  carried = false;
  /** How far something that swims takes the ship along with it, 0 to 1. Whoever goes with it is not lost, however far off everything else is, and need not catch up with it. */
  tow = 0;
  /** Far out, and on the way back to a world or a river. */
  homing = false;
  /** Somewhere shut off from all the worlds: only these pull there, if any, there is no way back to bend to, and a ship goes as fast as `pace` at the most. */
  shut: { readonly orbs: readonly Orb[]; pace: number } | null = null;
  constructor(
    public orbs: readonly Orb[],
    readonly current: Current,
  ) {}
  begin() {
    this.tilt.identity();
    this.back.identity();
    this.swift = ORBIT.open;
    this.near = null;
    this.held = this.free = this.swung = this.rolling = 0;
    this.high = Infinity;
    this.wasHeld = false;
    this.shut = this.goal = this.extra = null;
    this.carried = false;
    this.tow = 0;
  }
  /** Which way is up from here on, all at once. */
  stand(up: THREE.Vector3) {
    this.tilt.setFromUnitVectors(_s.set(0, 1, 0), up);
    this.back.copy(this.tilt).invert();
    this.up.copy(up);
  }
  /** A speed in the world, as the ship knows it, and back again. */
  into(v: THREE.Vector3) {
    return v.applyQuaternion(this.back).divideScalar(this.swift);
  }
  out(v: THREE.Vector3) {
    return v.multiplyScalar(this.swift).applyQuaternion(this.tilt);
  }
  private turn(q: THREE.Quaternion) {
    this.tilt.premultiply(q).normalize();
    this.back.copy(this.tilt).invert();
  }
  /** What carries the ship has come round a bend: the view goes with it, and what is in the crosshair stays there. */
  bend(q: THREE.Quaternion) {
    this.turn(q);
    this.up.applyQuaternion(q);
  }
  /** Height over the ground of one of them. */
  over(o: Orb, p: THREE.Vector3) {
    return p.distanceTo(o.at) - o.R;
  }
  solid(x: number, y: number, z: number) {
    for (const o of this.orbs)
      if (o.ground) {
        if (o.ground.clear(_f.set(x, y, z)) < 0) return true;
      } else if ((x - o.at.x) ** 2 + (y - o.at.y) ** 2 + (z - o.at.z) ** 2 < (o.R - (o.give ?? 0)) ** 2) return true;
    return false;
  }
  /** One slice of flight, after the ship has made up its mind which way it wants to go. Moves it. */
  fly(s: PlayerSkiff, dt: number) {
    const p = s.pos,
      v = s.vel;
    let near: Orb | null = null,
      held = 0;
    const orbs = this.shut?.orbs ?? (this.extra ? [...this.orbs, this.extra] : this.orbs);
    for (const o of orbs) {
      const k = smooth(o.reach, o.reach * 0.42, this.over(o, p));
      if (k > held) {
        held = k;
        near = o;
      }
    }
    if (this.carried) {
      near = null;
      held = 0;
    }
    if (near !== this.near) {
      this.swung = 0;
      this.wasHeld = false; // which way was up over the last one says nothing about this one: the view would jump by the difference
    }
    this.near = near;
    const hold = near?.ground?.hold(p) ?? 1;
    this.free = held * (1 - hold);
    held *= hold;
    this.held = held;
    const { way } = this.current,
      deep = this.shut ? 0 : this.current.deep;
    p.addScaledVector(v, dt);
    if (deep > 0) p.addScaledVector(way, ORBIT.carry * deep * dt);
    // whatever goes up comes down: far out in the dark the way bends round, back to the nearest thing there is
    let far = this.current.off;
    _w.copy(this.current.at);
    for (const o of orbs) {
      const d = this.over(o, p) + Math.max(0, ORBIT.edge - o.reach * 1.2); // a small moon is soon out of sight
      if (d < far) {
        far = d;
        _w.copy(o.at);
      }
    }
    if (this.shut || this.carried || this.tow > 0.02) far = 0;
    // out to the lure, or back from it: whichever the ship is pointed at
    this.lured = Infinity;
    let sure = 0; // and no doubt about it: the way back lets go bit by bit as a ship turns to the lure
    const lure = this.goal ?? this.lure;
    if (lure && !this.free && (this.goal || far > ORBIT.edge * 0.5)) {
      const off = lure.distanceTo(p),
        go = _f.copy(v).normalize(),
        to = go.dot(_s.subVectors(lure, p).divideScalar(off || 1));
      if ((off < 750 && !this.goal) || to > 0.9) this.lured = off;
      sure = smooth(0.7, 0.92, to);
      if (this.lured < Infinity) far = 0;
      else if (!this.goal && off < 1500 && go.dot(_t.subVectors(_w, p).normalize()) < 0.3) {
        far = off;
        _w.copy(lure);
      }
    }
    this.homing = far > ORBIT.edge * 1.5 && _f.copy(v).normalize().dot(_s.subVectors(_w, p).normalize()) > 0.8;
    if (far > ORBIT.edge) {
      _w.sub(p).normalize();
      const off = _w.angleTo(_f.copy(v).normalize());
      if (off > 0.25 && v.lengthSq() > 25) {
        _s.crossVectors(_f, _w);
        if (_s.lengthSq() < 1e-4) _s.set(0, 1, 0).applyQuaternion(this.tilt);
        this.turn(_q.setFromAxisAngle(_s.normalize(), ORBIT.bend * (1 - sure) * smooth(ORBIT.edge, ORBIT.edge + 200, far) * smooth(0.25, 0.8, off) * dt));
        v.applyQuaternion(_q);
      }
    }
    const own = v.length() / this.swift, // what the ship does of its own
      goes = clamp(own / s.st.cruise, 0, 1.3);
    let aim: number = deep > 0.3 ? ORBIT.river : ORBIT.open,
      rate = deep > 0.3 && this.swift < aim ? 0.9 : 1 / ORBIT.fade;
    if (this.lured < Infinity) {
      // it falls toward it, and is let down gently
      aim = this.goal ? lerp(3.1 + 0.8 * smooth(500, 1500, this.lured), ORBIT.ride, this.tow) : 1.1 + 2.3 * smooth(60, 1500, this.lured); // what swims has to be caught up with
      rate = this.swift > aim ? 2 : 0.5;
    }
    if (near?.soft && this.lured === Infinity) {
      aim = lerp(aim, ORBIT.ride, this.tow);
      rate = 0.8;
    }
    if (this.homing) {
      aim = 2.9;
      rate = 0.5;
    }
    if (this.shut) {
      aim = this.shut.pace;
      rate = 1.2;
    }
    if (near?.ground && this.lured === Infinity) {
      aim = lerp(ORBIT.hills, ORBIT.caves, this.free);
      rate = this.swift > aim ? 0.7 + this.free : 0.5;
    }
    if (goes < 0.25) {
      aim = 1;
      rate = 1.2;
    }
    if (near) {
      _u.subVectors(p, near.at);
      const d = _u.length(),
        give = near.give ?? 0,
        high = (this.high = d - near.R);
      _u.divideScalar(d || 1);
      if (this.wasHeld && !near.soft) {
        // level goes round with the ground, and the way the ship is going goes with it
        const round = this.up.angleTo(_u);
        if (round > 1e-7) {
          _q.setFromUnitVectors(this.up, _u);
          _r.identity().slerp(_q, held);
          this.turn(_r);
          v.applyQuaternion(_r);
          this.swung += round * held;
        }
      }
      if (near.ground && held < 0.02) this.up.set(0, 1, 0).applyQuaternion(this.tilt);
      else this.up.copy(_u);
      const climb = v.dot(_u),
        rising = smooth(0.1, 0.3, climb / Math.max(v.length(), 1)); // a ship that means to leave is let go
      // drawn down to where it rides best, and held off the ground itself
      if (near.soft) {
        // nothing: what stops a ship there is its skin
      } else if (near.ground) p.addScaledVector(_u, -ORBIT.sink * held * smooth(ORBIT.low, ORBIT.low * 4, high) * (1 - rising) * dt);
      else if (high > ORBIT.low) p.addScaledVector(_u, -ORBIT.pull * held * smooth(0, 60, high - ORBIT.low) * (1 - rising) * dt);
      else {
        const k = smooth(ORBIT.low, ORBIT.skin - give, high);
        if (climb < 0) v.addScaledVector(_u, -climb * (1 - Math.exp(-9 * k * dt)));
        p.addScaledVector(_u, (26 * k * k + (give && !rising ? 9 * smooth(ORBIT.low, ORBIT.low - 24, high) : 0)) * dt);
      }
      if (high < 3 - give && !near.ground && !near.soft) {
        p.addScaledVector(_u, 3 - give - high);
        const c = v.dot(_u);
        if (c < 0) {
          v.addScaledVector(_u, -c);
          if (!give) this.onTouch(_u, -c);
        }
      }
      // the lower and the faster round, the more it gives
      const across = Math.sqrt(Math.max(0, v.lengthSq() - climb * climb)) / Math.max(v.length(), 1),
        close = smooth(near.reach * 0.62, ORBIT.low * 1.6, high);
      if (close > 0 && goes > 0.25 && !this.shut && !near.ground && !near.soft) {
        this.swift = Math.min(ORBIT.most, this.swift + ORBIT.gain * close * across * goes * dt);
        rate *= 1 - close;
      }
    } else this.high = Infinity;
    this.swift = damp(this.swift, aim, rate, dt);
    if (near && this.swung > 0.7 && this.high > near.reach * 0.3 && v.dot(this.up) > 0.3 * v.length()) {
      this.swung = -Infinity; // once for each time round
      if (goes > 0.5) this.onFling(clamp((this.swift - 1.2) / (ORBIT.most - 1.2), 0, 1));
    }
    if (near && this.high < ORBIT.low * 3 && this.swung < 0) this.swung = 0;
    if (held < 0.02) this.swung = 0;
    this.wasHeld = held > 0.02;
  }
  /** Once a frame: rolls the lens until the ground is under it, or in open space until up is up again, without ever moving what is in
      the crosshair. Returns how far the view looks up from level once that is done. */
  level(yaw: number, pitch: number, dt: number) {
    const { free, tilt } = this,
      held = Math.max(this.held, free),
      cp = Math.cos(pitch);
    _f.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).applyQuaternion(tilt);
    _s.set(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(tilt);
    _t.crossVectors(_s, _f); // up on the screen
    _w.copy(UP).lerp(this.up, held > 0.02 ? smooth(0, 0.5, held) : 0).normalize(); // one runs into the other on the way out and in
    if (free > 0) _w.lerp(_t, smooth(0, 0.6, free)).normalize();
    const x = _w.dot(_s),
      y = _w.dot(_t),
      k = 0.75 + 3.65 * held,
      flat = Math.hypot(x, y); // looking straight up or down there is no telling which way to roll
    this.rolling = damp(this.rolling, clamp(Math.atan2(x, y) * k * flat, -ORBIT.roll, ORBIT.roll), 3 + 15 * held, dt); // it is never jerked
    this.turn(_q.setFromAxisAngle(_f, this.rolling * dt));
    // the same view again, told as a turn from the new level
    _s.set(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(tilt);
    const to = clamp(pitch + (Math.asin(clamp(_w.dot(_f), -1, 1)) - pitch) * (1 - Math.exp(-k * dt)), LOOK.down, LOOK.up);
    this.turn(_q.setFromAxisAngle(_s, pitch - to));
    return to;
  }
}
