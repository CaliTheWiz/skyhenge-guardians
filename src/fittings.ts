/* SKYHENGE GUARDIANS / fittings.ts
   What a ship grows as it is upgraded (upgrades.ts). A ship turns part by part into the last form of itself, and is still a ship;
   a guardian skin turns into the greatest form of that guardian. It gets a piece for each of its gun, bomb and boost that is upgraded, in the same
   order whichever they are, and with all of them there is one more. What each ship wears is in a file of its own.
   A piece is a small hull: built with a Yard, moved by the same motion, made the first time it is worn. */
import * as THREE from 'three';
import { ABYSSWING } from './abysswing';
import { CROSSED } from './arrowworks';
import { MOTHCOURT } from './mothcourt';
import { NIGHTFIRE } from './nightworks';
import { FULLSAIL } from './riggings';
import { OPENED } from './sparkworks';
import { STORMWING } from './stormwing';
import { SUNHAWK } from './sunhawk';
import { Yard } from './yard';
import type { Hide } from './hulls';
import type { Stage } from './upgrades';
import type { Hull, HullMaterials, HullMotion } from './types';

/** Builds a piece on a joint of hull `h`, for one stage. `k` is the side for one of a pair, and `n` which it is of more. */
export type Build = (y: Yard, k: number, n: number, h: Hull) => ((m: HullMotion) => void) | void;
/** Where a piece hangs, and what builds it. A joint that is a pair gets one each. */
export type Piece = readonly [joint: keyof NonNullable<Hull['joints']>, build: Build];
/** What a look wears at each stage, and with all of them. */
export type Suit = Partial<Readonly<Record<Stage | 'whole', readonly Piece[]>>> & {
  readonly surface: Hide;
  /** What of the hull's own comes off when each is worn, and where its engines' light comes out then. */
  readonly sheds?: Partial<Record<Stage, readonly (keyof NonNullable<Hull['joints']>)[]>>;
  readonly vents?: Partial<Record<Stage, readonly [x: number, y: number, z: number, size: number]>>;
};

/** By ship and look. The ships that are not here have none of this yet. */
const SUITS: Readonly<Record<string, Suit>> = { 'orrery-craft': FULLSAIL, 'orrery-relic': MOTHCOURT, 'interceptor-craft': CROSSED, 'interceptor-relic': SUNHAWK, 'phantom-craft': NIGHTFIRE, 'phantom-relic': ABYSSWING, 'dragonfly-craft': OPENED, 'dragonfly-relic': STORMWING };
interface Worn {
  readonly meshes: readonly THREE.Object3D[];
  readonly flex: readonly ((m: HullMotion) => void)[];
}

interface Plain {
  readonly parts: ReadonlyMap<string, readonly THREE.Object3D[]>;
  readonly vents: readonly (readonly [THREE.Vector3, number])[];
}

export class Fittings {
  /** Everything made so far, by hull and by stage. */
  private readonly made = new WeakMap<Hull, Map<Stage | 'whole', Worn>>();
  /** What each joint had on it before anything was added, and where the engines' light came out. */
  private readonly own = new WeakMap<Hull, Plain>();
  private moving: Worn[] = [];
  constructor(private readonly mats: HullMaterials) {}
  private make(h: Hull, suit: Suit, part: Stage | 'whole'): Worn {
    const meshes: THREE.Object3D[] = [],
      flex: ((m: HullMotion) => void)[] = [];
    for (const [joint, build] of suit[part] ?? []) {
      const at = h.joints?.[joint] ?? h.group;
      [at].flat().forEach((parent: THREE.Object3D, i) => {
        const y = new Yard(this.mats, suit.surface),
          move = build(y, i ? 1 : -1, i, h);
        y.done([0, 0, 0], move ?? (() => {})).dress();
        parent.add(y.group);
        y.group.traverse(o => o instanceof THREE.Mesh && meshes.push(o));
        if (move) flex.push(move);
      });
    }
    return { meshes, flex };
  }
  private plain(h: Hull): Plain {
    const parts = new Map<string, THREE.Object3D[]>();
    for (const [name, at] of Object.entries(h.joints ?? {})) {
      const list: THREE.Object3D[] = [];
      for (const o of [at].flat() as THREE.Object3D[]) o.traverse(m => m instanceof THREE.Mesh && !(m.material instanceof THREE.ShaderMaterial) && list.push(m));
      parts.set(name, list);
    }
    return { parts, vents: h.pods.map(p => [p.grp.position.clone(), p.grp.scale.x] as const) };
  }
  private shed(h: Hull, suit: Suit, worn: Readonly<Record<string, Stage | null>>) {
    const own = this.own.get(h);
    if (!own) return;
    for (const [stage, names] of Object.entries(suit.sheds ?? {})) for (const n of names) for (const o of own.parts.get(n) ?? []) o.visible = !worn[stage];
    for (const [stage, [x, y, z, size]] of Object.entries(suit.vents ?? {}))
      h.pods.forEach(({ grp, s }, i) => {
        if (worn[stage]) grp.position.set(s * x, y, z), grp.scale.setScalar(size);
        else grp.position.copy(own.vents[i][0]), grp.scale.setScalar(own.vents[i][1]);
      });
  }
  /** Shows what these stages bring to a hull, and nothing else. */
  wear(h: Hull, look: string, stages: Readonly<Record<string, Stage | null>>) {
    const { [look]: suit } = SUITS;
    this.moving = [];
    if (!suit) return;
    let all = this.made.get(h);
    if (!all) {
      this.made.set(h, (all = new Map()));
      this.own.set(h, this.plain(h));
    }
    const list = Object.values(stages),
      on = new Set<Stage | 'whole'>(list.filter(q => q !== null));
    if (list.length && on.size === list.length) on.add('whole');
    for (const part of on) if (!all.has(part)) all.set(part, this.make(h, suit, part));
    this.shed(h, suit, stages);
    for (const [part, worn] of all) {
      for (const o of worn.meshes) o.visible = on.has(part); // each by itself, so that what measures a hull leaves out what is put away
      if (on.has(part)) this.moving.push(worn);
    }
  }
  flex(m: HullMotion) {
    for (const { flex } of this.moving) for (const f of flex) f(m);
  }
}
