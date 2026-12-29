/* SKYHENGE GUARDIANS / wheel.ts
   The seven portals behind the start menu, drawn together in a wheel round the ship.
   Where they stand at home they are too far apart for one picture: an upright phone would see two. So on the menu they leave their islands and hang
   in the sky round the ship, inside the part of the page that is left free, whatever its shape. They are the very rings of home (home.ts), so
   each is open or sealed as it is there. */
import * as THREE from 'three';
import { GATE, TAU, damp } from './config';
import type { Prop } from './world';

/** How far from the lens they hang, in metres. */
const FAR = 90;
/** How much further out than its stone a ring's crystals and light reach. */
const EDGE = 1.32;
/** How much of the view's sway they go along with, so that they stay in the free part while what is behind them slides past. */
const ALONG = 0.75;

export interface Spoke {
  readonly spot: THREE.Object3D;
  /** The ring with the feet it stands on, which is not to be seen in the air, and the ring alone. */
  readonly footed: Prop | null;
  readonly alone: Prop;
}
/** The free part of the page, in pixels. */
export interface Room {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** The view it hangs in: where the lens would be without its sway, how far it is from the ship, and the place of the ship on the page. */
export interface Outlook {
  readonly ship: THREE.Vector3;
  readonly look: number;
  readonly sway: number;
  readonly up: number;
  readonly R: number;
  readonly x: number;
  readonly y: number;
  readonly H: number;
}

/** Seven places spread evenly along the largest oval that fits, the first at the top and the others clockwise, and how wide a ring can be: x, y and width in pixels from
    the middle. */
export const oval = (w: number, h: number, n: number): { at: [x: number, y: number][]; d: number } => {
  const line = (d: number) => {
      const pts: [x: number, y: number, s: number][] = [];
      let s = 0;
      for (let i = 0; i <= 180; i++) {
        const a = (i / 180) * TAU,
          x = (Math.sin(a) * (w - d)) / 2,
          y = (-Math.cos(a) * (h - d)) / 2,
          p = pts[i - 1];
        if (p) s += Math.hypot(x - p[0], y - p[1]);
        pts.push([x, y, s]);
      }
      return pts;
    },
    spread = (d: number) => {
      const pts = line(d),
        long = pts[180][2];
      return Array.from({ length: n }, (_, i): [x: number, y: number] => {
        const [x, y] = pts.find(p => p[2] >= (i / n) * long - 1e-6) ?? pts[0];
        return [x, y];
      });
    },
    /** The least gap between two of them, middle to middle. */
    gap = (at: [x: number, y: number][]) => Math.min(...at.flatMap(([x, y], i) => at.slice(i + 1).map(([u, v]) => Math.hypot(x - u, y - v))));
  let d = Math.min(w, h) * 0.46;
  while (d > 8 && gap(spread(d)) < d * 0.96) d *= 0.97;
  return { at: spread(d), d };
};

export class Wheel {
  on = false;
  private readonly homes: { at: THREE.Vector3; yaw: number; size: number }[] = [];
  /** Where each is on the page now, in pixels from the ship, and how wide. */
  private readonly now: [x: number, y: number, d: number][] = [];
  private readonly eye = new THREE.Vector3();
  private readonly turn = new THREE.Matrix4();
  constructor(private readonly hoops: readonly Spoke[]) {
    for (const { spot } of hoops) this.homes.push({ at: spot.position.clone(), yaw: spot.rotation.y, size: spot.scale.x });
  }
  gather() {
    if (this.on) return;
    this.on = true;
    this.now.length = 0;
    this.dress();
  }
  /** Back to where each stands at home. */
  scatter() {
    if (!this.on) return;
    this.on = false;
    this.hoops.forEach(({ spot }, i) => {
      const { at, yaw, size } = this.homes[i];
      spot.position.copy(at);
      spot.rotation.set(0, yaw, 0);
      spot.scale.setScalar(size);
    });
    this.dress();
  }
  private dress() {
    for (const { footed, alone, spot } of this.hoops) {
      alone.visible = this.on;
      if (footed) footed.visible = !this.on;
      else spot.visible = this.on; // it is there for the menu alone
    }
  }
  /** Puts them where the page has room. They glide there when another page comes up. */
  update(dt: number, room: Room, o: Outlook) {
    if (!this.on) return;
    const { at, d } = oval(room.width, room.height, this.hoops.length),
      a = o.look + o.sway * ALONG,
      unit = (0.849 / o.H) * FAR, // metres per pixel out there, at a 46 degree view
      { eye, turn } = this;
    eye.set(Math.sin(a) * o.R, o.up - 0.4, Math.cos(a) * o.R);
    turn.lookAt(eye, _zero, _up);
    eye.add(o.ship);
    this.hoops.forEach(({ spot }, i) => {
      const x = room.left + room.width / 2 + at[i][0] - o.x,
        y = room.top + room.height / 2 + at[i][1] - o.y,
        n = (this.now[i] ??= [x, y, d]);
      n[0] = damp(n[0], x, 5, dt);
      n[1] = damp(n[1], y, 5, dt);
      n[2] = damp(n[2], d, 5, dt);
      spot.position.set(n[0] * unit, -n[1] * unit, -FAR).applyMatrix4(turn).add(eye);
      spot.scale.setScalar((n[2] * unit) / (2 * GATE.R * EDGE));
      spot.lookAt(eye);
    });
  }
}
const _zero = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 1, 0);
