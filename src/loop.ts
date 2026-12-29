/* SKYHENGE GUARDIANS / loop.ts
   Turning past straight up and straight down. Which way something points is kept as a compass angle and a height, and those two
   alone stop at straight up. `over` is the third: how far it is turned about the line it points along. Past the top the height
   comes down again, the compass angle is the opposite one and `over` is half a turn, which is simply flying upside down. */
import { Euler, Quaternion, Vector3 } from 'three';
import { wrapAngle } from './config';

export interface Attitude {
  yaw: number;
  pitch: number;
  /** Radians about the line of sight, 0 the right way up and half a turn upside down. */
  over: number;
  /** How much of what `yaw` did was no turn at all: near straight up it swings right round while the picture hardly moves. What
      follows `yaw` a moment late has to go along with this part at once. */
  slip: number;
}
const e = new Euler(0, 0, 0, 'YXZ'),
  q = new Quaternion(),
  r = new Quaternion(),
  axis = new Vector3();
/** The furthest that is turned in one go, in radians. A flick of the mouse is taken in several. */
const BITE = 0.06;

/** The roll that keeps the horizon level through a turn of `along` round the compass. Level flight gets all of it. It gives way little by
    little toward straight up and down, where it would only spin the picture on the spot, so there is no height at which turning changes. */
const hold = (pitch: number, along: number) => {
  const s = Math.sin(pitch);
  return along * s * Math.cos(pitch) * (1 + s * s);
};
const along = (o: Attitude, right: number, up: number) => right * Math.cos(o.over) - up * Math.sin(o.over);

/** Turns by this much as it is seen from inside: right and up are those of the picture, upside down as well. What is looked at moves
    exactly that way and that far, wherever it is pointing. */
export const turnBy = (o: Attitude, right: number, up: number) => {
  const far = Math.hypot(right, up);
  if (!far) return;
  const n = Math.ceil(far / BITE),
    x = right / n,
    y = up / n;
  axis.set(y / (far / n), -x / (far / n), 0);
  r.setFromAxisAngle(axis, far / n);
  for (let i = 0; i < n; i++) {
    const was = o.over;
    // half of the roll before and half after, or the turn would sag toward the horizon
    q.setFromEuler(e.set(o.pitch, o.yaw, was + hold(o.pitch, along(o, x, y)) / 2, 'YXZ')).multiply(r);
    e.setFromQuaternion(q);
    o.yaw = e.y;
    o.pitch = e.x;
    o.over = e.z;
    o.over = wrapAngle(o.over + hold(o.pitch, along(o, x, y)) / 2);
    if (Math.abs(o.over) < 1e-6) o.over = 0;
    o.slip = wrapAngle(o.slip + Math.sign(o.pitch) * wrapAngle(o.over - was));
  }
};
