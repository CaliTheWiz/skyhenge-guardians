/* SKYHENGE GUARDIANS / loop.ts
   Turning past straight up and straight down. Which way something points is kept as a compass angle and a height, and those two
   alone stop at straight up. `over` is the third: how far it is turned about the line it points along. Past the top the height
   comes down again, the compass angle is the opposite one and `over` is half a turn, which is simply flying upside down. */
import { Euler, Quaternion, Vector3 } from 'three';
import { LOOP, smooth, wrapAngle } from './config';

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
  axis = new Vector3(),
  UP = new Vector3(0, 1, 0);

/** Turns by this much as it is seen from inside: right and up are those of the picture, upside down as well. */
export const turnBy = (o: Attitude, right: number, up: number) => {
  // sideways turns about the world's upright, which keeps the horizon level. Close to straight up that would only spin the
  // picture on the spot, so there it turns toward the side of the picture instead
  const steep = smooth(LOOP.steep[0], LOOP.steep[1], Math.abs(o.pitch));
  if (!o.over && !steep && Math.abs(o.pitch + up) < LOOP.steep[1]) {
    o.yaw = wrapAngle(o.yaw - right);
    o.pitch += up;
    return;
  }
  const was = o.over,
    c = Math.cos(was),
    s = Math.sin(was),
    flat = (1 - steep) * right;
  q.setFromEuler(e.set(o.pitch, o.yaw, was));
  q.premultiply(r.setFromAxisAngle(UP, -flat * c));
  axis.set(up + flat * s * c, -steep * right - flat * s * s, 0);
  const far = axis.length();
  if (far) q.multiply(r.setFromAxisAngle(axis.divideScalar(far), far));
  e.setFromQuaternion(q);
  o.yaw = e.y;
  o.pitch = e.x;
  o.over = Math.abs(e.z) < 1e-6 ? 0 : e.z;
  o.slip = wrapAngle(o.slip + Math.sign(o.pitch) * wrapAngle(o.over - was));
};
