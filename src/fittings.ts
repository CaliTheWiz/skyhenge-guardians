/* SKYHENGE GUARDIANS / fittings.ts
   What a ship grows as it is upgraded (upgrades.ts). A ship built of stone and gold turns part by part into a machine in the shape
   of its guardian, and a guardian skin into the greatest form of itself. Each tier that has a way in use adds a piece, and with all of
   them there is one more. What each ship wears is in a file of its own.
   A piece is a small hull: built with a Yard, moved by the same motion, made the first time it is worn. */
import * as THREE from 'three';
import { HAWK, SUNHAWK } from './hawkwork';
import { Yard } from './yard';
import type { Hide } from './hulls';
import type { Tier, WayId } from './upgrades';
import type { Hull, HullMaterials, HullMotion } from './types';

/** Builds a piece on a joint, `k` being the side for one of a pair, for the way in use in that tier. */
export type Build = (y: Yard, k: number, way: WayId | null) => ((m: HullMotion) => void) | void;
/** Where a piece hangs, and what builds it. A joint that is a pair gets one each. */
export type Piece = readonly [joint: keyof NonNullable<Hull['joints']>, build: Build];
/** What a look wears for each tier, and with all of them. */
export type Suit = Readonly<Record<Tier | 'whole', readonly Piece[]>> & { readonly surface: Hide };

/** By ship and look. The ships that are not here have none of this yet. */
const SUITS: Readonly<Record<string, Suit>> = { 'interceptor-craft': HAWK, 'interceptor-relic': SUNHAWK };
interface Worn {
  readonly meshes: readonly THREE.Object3D[];
  readonly flex: readonly ((m: HullMotion) => void)[];
}

export class Fittings {
  /** Everything made so far, by hull and by what it is for. */
  private readonly made = new WeakMap<Hull, Map<string, Worn>>();
  private moving: Worn[] = [];
  constructor(private readonly mats: HullMaterials) {}
  private make(h: Hull, suit: Suit, part: Tier | 'whole', way: WayId | null): Worn {
    const meshes: THREE.Object3D[] = [],
      flex: ((m: HullMotion) => void)[] = [];
    for (const [joint, build] of suit[part]) {
      const at = h.joints?.[joint] ?? h.group;
      [at].flat().forEach((parent: THREE.Object3D, i) => {
        const y = new Yard(this.mats, suit.surface),
          move = build(y, i ? 1 : -1, way);
        y.done([0, 0, 0], move ?? (() => {})).dress();
        parent.add(y.group);
        y.group.traverse(o => o instanceof THREE.Mesh && meshes.push(o));
        if (move) flex.push(move);
      });
    }
    return { meshes, flex };
  }
  /** Shows what these ways bring to a hull, and nothing else. */
  wear(h: Hull, look: string, ways: Readonly<Record<string, WayId | null>>) {
    const { [look]: suit } = SUITS;
    this.moving = [];
    if (!suit) return;
    let all = this.made.get(h);
    if (!all) this.made.set(h, (all = new Map()));
    const parts = Object.keys(ways) as Tier[],
      on = new Map<string, readonly [Tier | 'whole', WayId | null]>();
    for (const t of parts) {
      const { [t]: way } = ways;
      if (way) on.set(way, [t, way]);
    }
    if (parts.length && on.size === parts.length) on.set('whole', ['whole', null]);
    for (const [id, [part, way]] of on) if (!all.has(id)) all.set(id, this.make(h, suit, part, way));
    if (h.joints?.sail) h.joints.sail.traverse(o => o instanceof THREE.Mesh && (o.visible = !ways.dive)); // a tail takes its place
    for (const [id, worn] of all) {
      for (const o of worn.meshes) o.visible = on.has(id); // each by itself, so that what measures a hull leaves out what is put away
      if (on.has(id)) this.moving.push(worn);
    }
  }
  flex(m: HullMotion) {
    for (const { flex } of this.moving) for (const f of flex) f(m);
  }
}
