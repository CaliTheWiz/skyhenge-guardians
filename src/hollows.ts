/* SKYHENGE GUARDIANS / hollows.ts
   Where the sand of the free desert lies level, for water to stand in: how far along the old course (`s`), how far to the right of it (`a`), how far
   out it is level (`r`) and how far below the sand round it (`floor`). gorge.ts shapes the ground to them, and nothing is strewn there. */
export interface Hollow {
  readonly s: number;
  readonly a: number;
  readonly r: number;
  readonly floor: number;
}
export const HOLLOWS: readonly Hollow[] = [];
