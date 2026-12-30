/* SKYHENGE GUARDIANS / carver.worker.ts
   Carves shapes away from the game, so that a world is built while the picture goes on moving: see carver.ts. */
import { carving, whole } from './voxels';
import type { Raw } from './voxels';

const here = self as unknown as { onmessage: ((e: MessageEvent<Raw & { id: number }>) => void) | null; postMessage(what: object, give: Transferable[]): void };
here.onmessage = e => {
  const made = whole(carving(e.data));
  here.postMessage({ id: e.data.id, made }, [made.faces.buffer, made.paint.buffer, made.looks.buffer]);
};
