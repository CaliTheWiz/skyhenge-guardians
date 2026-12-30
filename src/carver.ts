/* SKYHENGE GUARDIANS / carver.ts
   Hands carving to a second processor. Half the time that a desert takes to build goes into working out its shade, and that is only numbers. Where a
   page may not have a worker, or it fails, everything it was given is done here after all. */
import type { Raw, Small } from './voxels';

interface Order {
  readonly done: (made: Small) => void;
  /** Does it here instead. */
  readonly here: () => void;
}
const orders = new Map<number, Order>();
/** Seconds without a word from it before it is given up. The largest shapes take a tenth of one. */
const PATIENCE = 4;
let hand: Worker | null | undefined,
  count = 0,
  heard = 0;
function hire() {
  try {
    hand = new Worker(new URL('./carver.worker.ts', import.meta.url), { type: 'module' });
    hand.onmessage = (e: MessageEvent<{ id: number; made: Small }>) => {
      heard = performance.now();
      const order = orders.get(e.data.id);
      orders.delete(e.data.id);
      order?.done(e.data.made);
    };
    hand.onerror = () => {
      hand = null;
      carver.back();
    };
  } catch {
    hand = null;
  }
}
export const carver = {
  /** How many it has not done yet. */
  get left() {
    return orders.size;
  },
  /** Whether it has gone quiet. It is asked no more then. */
  get lost() {
    if (performance.now() - heard < PATIENCE * 1000) return false;
    hand?.terminate();
    hand = null;
    return true;
  },
  /** False if there is nobody to do it. */
  take(it: Raw, done: Order['done'], here: Order['here']) {
    if (hand === undefined) hire();
    if (!hand) return false;
    if (!orders.size) heard = performance.now();
    orders.set(++count, { done, here });
    hand.postMessage({ id: count, ...it });
    return true;
  },
  /** Takes back whatever is not done. */
  back() {
    const all = [...orders.values()];
    orders.clear();
    for (const o of all) o.here();
  },
};
