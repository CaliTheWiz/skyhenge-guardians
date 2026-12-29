/* SKYHENGE GUARDIANS / lands.ts
   What a world past Skyhenge has to bring, so that main.ts can run it without knowing which one it is. A new world is a class that fills in
   `Land`, a way to build it a piece at a time, a line in the table at the bottom, and its place in LEVELS (progress.ts). */
import { Foxwood } from './foxwood';
import type * as THREE from 'three';
import type { GameManager } from './main';
import type { TrackId } from './tracks';
import type { Making } from './making';
import type { Ribbons } from './salvo';
import type { LegTimes, LevelId, PlasmaOrb, Target } from './types';

/** How a ship comes in. Which of these mean anything is up to the world. */
export interface Entry {
  /** Straight to the start line, without a look round first. */
  readonly again?: boolean;
  /** Only the boss, with everything before it done. No time is kept for that. */
  readonly late?: boolean;
  /** The act of a fight to go on from. */
  readonly act?: number;
  /** The world as it is once it has been won, with nobody left to fight. A world that has none ignores it. */
  readonly free?: boolean;
}
/** What the summary says of a world. */
export interface Account {
  readonly head: string;
  /** After a loss: how close it was. */
  readonly say: string;
  /** Rows of its own, under the time. */
  readonly rows: readonly (readonly [string, string | number])[];
  /** Times for the leaderboard. */
  readonly legs: LegTimes;
  /** How to go on from where the ship was lost, and how the button says so. */
  readonly carry?: { readonly how: Entry; readonly say: string } | null;
  /** After a win: how to stay on here, and what the button for it says. */
  readonly stay?: { readonly how: Entry; readonly say: string };
}
/** What a world shows between its win and the summary, if it isn't only what has fallen. */
export interface Outro {
  /** Seconds until the summary. */
  readonly long: number;
  /** Every frame, with the seconds since the win. */
  run(t: number): void;
  /** Its own picture: where the lens is and what it looks at. While there is one, the ship stands still and time goes at its usual pace. */
  readonly lens: ((t: number, eye: THREE.Vector3, at: THREE.Vector3) => void) | null;
}
export type Blow = 'shot' | 'bomb' | 'blast' | 'return';
export interface Land {
  readonly id: LevelId;
  /** `clock` is on the screen. Without one, `sign` stands in its place. */
  readonly timed: boolean;
  /** Too far from the volcano for it to go on. */
  readonly far: boolean;
  /** The seconds that count as your time. */
  readonly clock: number;
  /** Everything here that can be shot. */
  readonly marks: readonly Target[];
  /** What the camera and the fireworks turn to at the end. */
  readonly fallen: THREE.Vector3;
  /** The boss's bar: what it has left from 0 to 1, how many parts are left, and whether it is open to attack now. */
  readonly bar: readonly [health: number, parts: number, open: boolean];
  /** Which tune plays, and how lively it is at the least. */
  readonly tune: [TrackId, number?];

  /** Sets everything up and puts the ship in its place. Returns how far down the view looks. */
  enter(how: Entry): number;
  /** Puts everything away. Nothing of it may be left to see, hear or hit. */
  end(): void;
  /** `them` is the time that passes for enemies, which some ships slow down. */
  update(dt: number, them: number, playing: boolean): void;
  /** What Restart starts. By key it may be nearer. */
  restart(byKey: boolean): Entry;
  /** The line at the top of the screen. */
  sign(): string;
  /** What the pause screen says of leaving. */
  warning(): string;
  account(won: boolean): Account;
  /** A shot (`dmg` is what it does), a bomb (`dmg` is 1 for a full hit, more with charges behind it), one of many small ones out of
      a bomb (`dmg` as for a shot) or an enemy's own shot sent back. True if that was the end of it. */
  struck(c: Target, dmg: number, by: Blow): boolean;

  /** The hull is gone. Without this, the run is over. */
  down?(): void;
  /** A roll that this place has a use for. True if it took it. */
  roll?(): boolean;
  /** Keeps the lens out of walls that only this place has. */
  lens?(at: THREE.Vector3): void;
  /** A cut or a slash reaches as far as here. */
  hear?(at: THREE.Vector3, far?: number): void;
  /** A place with clouds of its own: how deep in them a point is, 0 to 1. */
  cloud?(at: THREE.Vector3): number;
  /** A bomb has gone off, and how far it reached. */
  blown?(at: THREE.Vector3, R: number): void;
  /** How loud the wind is. */
  wind?(): number;
  /** An enemy's shot meets the ship. */
  met?(o: PlasmaOrb): void;
  trails?(r: Ribbons): void;
  readonly outro?: Outro;
}
/** Builds a world. It is done on the way through the portal, with the tunnel moving round the ship, so nothing between one `yield` and the next may
    take long: see making.ts. */
export type Maker = (game: GameManager) => Making<Land>;

/** The worlds that are there from the start. */
export const READY: Partial<Record<LevelId, Maker>> = { foxwood: Foxwood.make };
/** The others come in a file of their own, so that the game opens without waiting for them. They load while you are at home and their portal is open. */
export const LOADS: Partial<Record<LevelId, { readonly name: string; readonly load: () => Promise<Maker> }>> = {
  sandhenge: { name: 'Sandhenge', load: () => import('./sand').then(m => m.Sandhenge.make) },
  starhenge: { name: 'Starhenge', load: () => import('./starhenge').then(m => m.Starhenge.make) },
};
