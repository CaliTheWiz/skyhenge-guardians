/* SKYHENGE GUARDIANS / types.ts
   Shapes shared between modules. Types only: nothing here reaches the build. */
import type { Quill } from './quills';
import type { Seep } from './seep';
import type { Pool } from './springs';
import type * as THREE from 'three';
import type { EnergyShield, SentinelDrone } from './entities';
import type { Foe } from './foes';
import type { BlackHole } from './heavens';
import type { Twister } from './winds';
import type { Meteor } from './salvo';
import type { Prop, PropBatch } from './world';

/* ---------- game flow ---------- */
/** Stages of a run. FINALE is the slow-motion victory shot before the results. */
export type RunPhase = 'TITLE' | 'PLAYING' | 'BOSS_INTRO' | 'FINALE' | 'SUMMARY';
/** Things that can be laid over a run without ending it. */
export type GameState = RunPhase | 'PAUSED';
export type ScreenId = 'title' | 'pause' | 'summary';
export interface StateView {
  screen: ScreenId | null;
  hud: boolean;
  controls: boolean;
}
/** Why a run ended. */
export type Outcome = 'win' | 'hull' | 'race' | 'storm';

/* ---------- ships ---------- */
/** These are what players' saved scores carry, so they stay as they are; the names people see are in CHASSIS_CONFIGS. */
export type ChassisId = 'interceptor' | 'vanguard' | 'phantom' | 'orrery' | 'dragonfly' | 'needle' | 'shard';
/** The regular craft, or the relic earned with it. */
export type Skin = 'craft' | 'relic';
export type RGB = readonly [number, number, number];
export interface ChassisConfig {
  readonly name: string;
  readonly say: string;
  /** Name of its relic skin. */
  readonly relic: string;
  /** Outlines for the hangar, drawn nose up in a 48 by 40 box. */
  readonly glyph: Readonly<Record<Skin, string>>;
  /** Speed, armor and agility for the hangar, 0 to 1. */
  readonly bars: RGB;
  readonly cruise: number;
  readonly boost: number;
  /** Share of the cell burned per second of boost. */
  readonly drain: number;
  readonly grip: number;
  readonly driftGrip: number;
  /** How fast it reaches the speed asked for, normally and on boost, and how fast it slows when you let go. */
  readonly thrust: number;
  readonly surge: number;
  readonly coast: number;
  /** Share of forward speed it keeps going backwards, sideways, and straight up or down. */
  readonly ways: RGB;
  /** How it answers the stick: a jet, a heavy hovercraft, a glider, a boat under sail, free in every direction,
      by going where the stick is rather than the way it points, or by falling whichever way it is pushed. */
  readonly trait: 'stoop' | 'planted' | 'glide' | 'sail' | 'hover' | 'station' | 'fall';
  /** Colour of the light in the ship itself and in its shots. */
  readonly glow: RGB;
  /** The light it throws on its own hull, and the shade of its thin glass, where `glow` would dye the whole ship. Otherwise as `glow`. */
  readonly cast?: RGB;
  /** The two colours of the hull each skin shows most, seen from behind: what it leaves in the air is drawn in them, the first
      down the middle and the second along the edges. */
  readonly trail: Readonly<Record<Skin, readonly [middle: number, edge: number]>>;
  /** The ship's colour on screen, for its buttons, gauges and stats, as bare red, green and blue for CSS. */
  readonly hue: string;
  readonly hull: number;
  readonly cell: number;
  /** What the hangar says about its cannon, bomb, Space move and boost: name, then one line. */
  readonly kit: readonly (readonly [name: string, line: string])[];
  readonly gun: 'pulse' | 'scatter' | 'lance' | 'ring' | 'sting' | 'stitch' | 'cut';
  readonly fireGap: number;
  readonly overGap: number;
  /** Seconds a shot flies before it fades. */
  readonly reach: number;
  readonly dmg: number;
  /** Bolt width and length. */
  readonly bolt: readonly [number, number];
  readonly bomb: 'swarm' | 'siege' | 'well' | 'whirl' | 'storm' | 'seam' | 'split';
  readonly bombName: string;
  readonly bombCool: number;
  readonly trick: 'roll' | 'bulwark' | 'blink' | 'catch' | 'dart' | 'sling' | 'swirl';
  readonly trickName: string;
  /** How many can be used back to back, and the seconds each takes to come back. */
  readonly tricks: number;
  readonly trickCool: number;
  readonly drive: 'afterburner' | 'ram' | 'phase' | 'gale' | 'wake' | 'reach' | 'plunge';
  readonly driveName: string;
  readonly rollSafe: number;
  readonly rollWindow: number;
  readonly parry: number;
  readonly tint: RGB;
}
/** One mood of the sky. Vectors are linear RGB, the rest sRGB colours and plain levels. */
export interface Mood {
  readonly horizonFar: RGB;
  readonly horizonSun: RGB;
  readonly midFar: RGB;
  readonly midSun: RGB;
  readonly zenith: RGB;
  readonly rune: RGB;
  readonly sun: THREE.ColorRepresentation;
  readonly sky: THREE.ColorRepresentation;
  readonly ground: THREE.ColorRepresentation;
  readonly rim: THREE.ColorRepresentation;
  readonly sunPower: number;
  readonly bounce: number;
  readonly rimPower: number;
  readonly fog: number;
  readonly reflect: number;
}

/* ---------- input ---------- */
/** One frame of intent, already merged from keyboard, mouse and thumbs. Directions are relative to where the camera looks. */
export interface FlightInput {
  /** Strafe: 1 left, -1 right. */
  steer: number;
  /** 1 toward the crosshair, -1 away from it. */
  throttle: number;
  /** Straight up or down, whatever the camera does. */
  lift: number;
  /** Where the camera looks, in radians. Positive pitch is up. */
  yaw: number;
  pitch: number;
  /** How far past the top of a loop it is rolled over, and what of `yaw` was no turn: see loop.ts. */
  over: number;
  slip: number;
  boost: boolean;
  fire: boolean;
  /** Strafing came from a stick, so small values are deliberate. */
  analog: boolean;
  /** The Plane controls: `steer` is how far it banks, and `yaw` and `pitch` are where the ship flies, which the camera may look away from. */
  plane: boolean;
}
/** Actions that are remembered for a moment when pressed slightly early. */
export type InputBufferAction = 'roll' | 'bomb';
export interface TouchInputState {
  boost: boolean;
  fire: boolean;
}
export interface TouchElements {
  layer: HTMLElement;
  zone: HTMLElement;
  stick: HTMLElement;
  boost: HTMLElement;
  /** The open space on the right that also aims, and the stick drawn there. */
  aimZone: HTMLElement;
  aim: HTMLElement;
  fire: HTMLElement;
  bomb: HTMLElement;
  /** What a freed boss lent. */
  power: HTMLElement;
  /** The speed lever of the Plane controls. */
  lever: HTMLElement;
  toggle: HTMLElement;
}

/* ---------- rendering ---------- */
export type Uniforms = { [uniform: string]: THREE.IUniform };
export type SurfaceKind = 'stone' | 'cliff' | 'turf' | 'metal' | 'obsidian' | 'cloth';
export interface SurfaceSpec {
  /** Tiles per world unit. */
  readonly scale: number;
  /** Relief in world units. */
  readonly bump: number;
  /** How far height darkens and lifts the base colour. */
  readonly tone: readonly [number, number];
  readonly metalness: number;
}
export type ShaderPatch = (shader: THREE.WebGLProgramParametersWithUniforms) => void;
export type Random = () => number;
/** A geometry and where it goes. */
export type Part = readonly [geometry: THREE.BufferGeometry, at?: THREE.Matrix4];
export interface SpringState {
  x: number;
  v: number;
}

/* ---------- object pools ---------- */
/** Anything recycled by an ObjectPool. A slot is free once `life` reaches zero. */
export interface PoolableEntity {
  life: number;
}
export interface Bolt extends PoolableEntity {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: Target | null;
  dmg: number;
  w: number;
  l: number;
  /** Which cannon fired it; each has a shot of its own shape. */
  gun: ChassisConfig['gun'];
  /** A turn about its own path, so no two lie the same way. */
  roll: number;
  /** What it carries if the Arrow's gun is upgraded (quills.ts). */
  quill: Quill | null;
}
export interface Bomb extends PoolableEntity {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: Target | null;
  /** It was locked on to its target, and goes after it wherever it was thrown. */
  home: boolean;
  /** Everything that was marked when it was thrown, the target first. The Arrow's seekers share these out. */
  prey: readonly Target[];
  age: number;
  kind: ChassisConfig['bomb'];
  /** How big it is, 0 to `bombSizes`: how long the button was held. */
  n: number;
  /** Seconds left of a singularity's pull or a whirlwind's turning; 0 while the bomb is still flying. */
  well: number;
  /** How old it was when its whirlwind stood up. */
  stood: number;
  readonly core: Prop;
  /** The Hammer's siege bomb is a burning rock, not a ball of light. Made the first time this bomb is one. */
  rock: Meteor | null;
  /** The Needle's seam: where each stitch is and when it was laid, how many there are, the way the row runs, seconds since
      it began to pull tight (below 0 while it is still being laid), and how many stitches have gone off. */
  readonly row: readonly { p: THREE.Vector3; t: number }[];
  /** How many it will lay. */
  most: number;
  laid: number;
  readonly along: THREE.Vector3;
  pull: number;
  blown: number;
  /** Two crossed bars for each stitch, then the thread from it to the next. */
  readonly bars: readonly Prop[];
  /** The Halo's whirlwind and the Shadow's black hole, made the first time this bomb is one. */
  whirl: Twister | null;
  hole: BlackHole | null;
}
/** A bomb charge waiting to be picked up. */
export interface Charge {
  readonly p: THREE.Vector3;
  /** In the lava tunnel, and there only while someone is. So for jars and shells. */
  readonly deep: boolean;
  /** One of those along the desert race: larger, because it is met at full speed, and nowhere to be seen anywhere else. */
  readonly dry: boolean;
  /** Seconds until it is back; 0 while it can be collected. */
  away: number;
  /** The shell it is sealed in, if any. */
  readonly shell: Shell | null;
  /** Seconds since it was last collected. */
  since: number;
  /** How far the claws are open, how far it has risen out of its shell, and how far its stones have gone round. */
  open: number;
  lift: number;
  turn: number;
  readonly root: THREE.Object3D;
  readonly ring: THREE.Object3D;
  readonly gem: Prop;
  readonly halo: Prop;
  readonly caps: Prop[];
  readonly claws: Prop[];
  readonly tablets: Prop[];
  readonly runes: Prop[];
}
/** One of the Arrow's seekers. */
export interface Missile extends PoolableEntity {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: Target | null;
  readonly body: Prop;
  /** Where it has been, newest first, and how many of those points are real: the ribbon it draws. */
  readonly trail: Float32Array;
  n: number;
}
/** A canister of raw ether. Anything that hits it sets it off, and it sets off its neighbours. */
export interface Barrel {
  readonly p: THREE.Vector3;
  readonly deep: boolean;
  alive: boolean;
  /** Seconds until it blows, once lit; negative while dormant. */
  fuse: number;
  readonly cage: Prop;
  readonly core: Prop;
}
/** A cracked stone shell around a bomb charge. */
export interface Shell {
  readonly p: THREE.Vector3;
  readonly deep: boolean;
  hp: number;
  hit: number;
  readonly body: THREE.Object3D;
  /** In the order they come off, and how many are still on. */
  readonly plates: Prop[];
  left: number;
}
export interface Soul extends PoolableEntity {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: number;
  /** Out of something big, which shows in its colour. */
  rich: boolean;
  swirl: number;
  e: number;
}
export interface PlasmaOrb extends PoolableEntity {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  /** Rolled back at its sender. */
  back: boolean;
  src: SentinelDrone | Foe | BossPart | TitanNode | TitanCore | FoxMark | CaveSeal | null;
  dmg: number;
  dst: Target | null;
  near: number;
  t: number;
  /** Seconds to impact. */
  tti: number;
  passed: boolean;
  /** Whether you are in its sight, and seconds until it looks again. Out of sight it flies straight on. */
  sees: boolean;
  glance: number;
  puff: number;
  /** Against its plain size: what the Halo's sail holds is drawn small, or it would hide what is ahead. */
  size: number;
  /** Caught on the Needle's lines or in the Halo's sail and going round there, at this angle. */
  held: number | null;
  /** What it looks like, which says who fired it. */
  look: ShotLook;
}
/** Every enemy that shoots has a shot of its own: 'orb' the sentinels, 'needle' the flankers, 'slug' the brutes, 'fang' the
    Sky Dragon, 'disc' the Void Titan's core and 'shard' its anchors. */
export type ShotLook = 'orb' | 'needle' | 'slug' | 'fang' | 'disc' | 'shard' | 'kit';

/* ---------- world ---------- */
export type IslandKind = 'mid' | 'sky' | 'shelf';
export type IslandSpec = readonly [
  x: number,
  z: number,
  R: number,
  base: number,
  rise: number,
  depth: number,
  kind: IslandKind,
  hole: number,
];
/** A floating rock with a walkable top and a solid underside. */
export interface Island {
  readonly x: number;
  readonly z: number;
  readonly R: number;
  /** Height of the rim. */
  readonly base: number;
  readonly rise: number;
  readonly depth: number;
  readonly kind: IslandKind;
  /** Radius of the shaft through the middle, or 0. */
  readonly hole: number;
  readonly seed: number;
  /** Squared distance beyond which this island can't be touched. */
  readonly reach: number;
  /** Outline radius at evenly spaced bearings. */
  readonly rim: Float32Array;
  /** What has come through the ring that stands on it, if anything has. */
  readonly seep: Seep | null;
  /** Its top, if that is built and not grown: metres over the rim, `out` being 0 in the middle and 1 at the rim. */
  readonly shape?: (x: number, z: number, out: number) => number;
}
/** A column of rising air. */
export interface Draft {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly y0: number;
  readonly y1: number;
}
export interface Collider {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly low: number;
  top: number;
  /** The rock as it is drawn, nine numbers to a face, for what has to touch it. */
  faces?: readonly number[];
  /** Near-miss progress: 1 skimmed, 2 touched. */
  nm: number;
  mono: boolean;
}
export interface Tree {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly low: number;
  readonly top: number;
  cool: number;
  /** The colour of its leaves as they fly, if they are not green. */
  readonly leaf?: readonly [number, number, number];
}
/** A great ring standing on edge: its middle, the way it faces, and its size beside the Sun Gate. */
export interface Hoop {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly size: number;
  /** The void fills it from stone to stone, and nothing gets through. */
  shut?: boolean;
}
export interface EnergyRing {
  readonly x: number;
  y: number;
  readonly z: number;
  readonly yaw: number;
  readonly R: number;
  /** The Sun Gate itself rather than a free-standing ring. */
  readonly gate: boolean;
  /** One of those that climb round the volcano to the highest island. */
  readonly climb: boolean;
  readonly nx: number;
  readonly nz: number;
  cool: number;
  side: number;
  pulse: number;
  disc: Prop | null;
  stone: Prop | null;
  glow: Prop | null;
}
export interface LaserGate {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly spin: number;
  readonly nx: number;
  readonly nz: number;
  ang: number;
  side: number;
  hit: boolean;
  cross: boolean;
  ring: Prop | null;
  rot: Prop | null;
}
export interface Waterfall {
  readonly isl: Island;
  readonly a: number;
  readonly R: number;
  readonly c: number;
  readonly s: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Metres it falls. */
  readonly drop: number;
  /** The pool it runs out of. */
  readonly pool?: Pool;
}

/* ---------- things you can shoot ---------- */
export interface Crystal {
  readonly kind: 'crystal';
  readonly i: number;
  readonly grp: THREE.Object3D;
  readonly shell: Prop;
  readonly core: Prop;
  readonly sats: Prop[];
  readonly home: readonly [number, number];
  /** Height of the ground it floats over. */
  readonly base: number;
  readonly roam: number;
  readonly pos: THREE.Vector3;
  readonly phase: number;
  readonly blight: boolean;
  readonly shield: EnergyShield | null;
  alive: boolean;
  /** Not part of the current half of the run yet. */
  dormant: boolean;
  cracked: boolean;
  hold: number;
  hit: number;
  crack: number;
  spin: number;
  sh: number;
}
export interface TitanNode {
  readonly kind: 'node';
  readonly i: number;
  readonly g: THREE.Object3D;
  readonly whole: Prop;
  readonly split: Prop;
  readonly heart: Prop;
  readonly tether: THREE.Mesh;
  readonly tm: THREE.ShaderMaterial;
  readonly pos: THREE.Vector3;
  readonly r2: readonly [number, number];
  /** Where it was thrown from, and the time to its next shot. */
  readonly from: THREE.Vector3;
  cool: number;
  readonly shield: EnergyShield;
  alive: boolean;
  up: boolean;
  cracked: boolean;
  hold: number;
  hit: number;
  sh: number;
}
export interface TitanCore {
  readonly kind: 'core';
  readonly pos: THREE.Vector3;
  readonly r2: readonly [number, number];
  readonly rad: number;
  alive: boolean;
  hp: number;
  hit: number;
  sh: number;
}
/** What bars the lava tunnel: a crystal guns break, a fall of rock with jars at its foot, or a crystal only a bomb breaks. */
export interface CaveSeal {
  readonly kind: 'seal';
  readonly i: number;
  /** `wall` is a wall of slabs in the tunnels under the lava (warren.ts), which any gun breaks. */
  readonly by: 'gun' | 'jar' | 'bomb' | 'back' | 'wall';
  /** How far along the tunnel it is, and which way the tunnel runs there. */
  readonly s: number;
  readonly yaw: number;
  readonly pos: THREE.Vector3;
  readonly r2: number;
  alive: boolean;
  sh: number;
  hp: number;
  hit: number;
  /** Seconds a ship has been near it: it goes by itself in the end, so nobody is ever stuck. */
  age: number;
}
export type Target = Crystal | SentinelDrone | Foe | BossPart | TitanNode | TitanCore | CaveSeal | Gong | FoxMark | SandMark;
/** The fox in its wood, or one of its echoes. */
export interface FoxMark {
  readonly kind: 'fox';
  readonly real: boolean;
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  /** Hit radius, squared. */
  readonly r2: number;
  alive: boolean;
  /** It has no shield. */
  readonly sh: 0;
  hp: number;
  hit: number;
}
/** A piece of the Sky Dragon that can be shot. */
export interface BossPart {
  readonly kind: 'part';
  readonly role: 'plate' | 'heart';
  readonly pos: THREE.Vector3;
  /** Hit radius, squared. */
  readonly r2: number;
  alive: boolean;
  sh: number;
  hp: number;
  hit: number;
}
/** A practice target at home: a gong, which rings when it is hit, or a flier in stone, which wakes. Both grow back after they break. */
export interface Gong {
  readonly kind: 'gong';
  readonly pos: THREE.Vector3;
  /** Hit radius, squared. */
  readonly r2: number;
  readonly full: number;
  alive: boolean;
  /** It has no shield. */
  readonly sh: 0;
  hp: number;
  hit: number;
}
/** What can be shot in the desert: a raider, one of a swarm, the pink stones on teeth of the cavern's roof,
    a crystal and what guards it, and what keeps an old well shut. */
export interface SandMark {
  readonly kind: 'sand';
  readonly role: 'raider' | 'mite' | 'tooth' | 'rose' | 'guard' | 'boss' | 'well';
  readonly pos: THREE.Vector3;
  /** Which way it is going, so that shots can be led. */
  readonly vel: THREE.Vector3;
  /** Hit radius, squared. */
  r2: number;
  alive: boolean;
  /** It has no shield. */
  readonly sh: 0;
  hp: number;
  hit: number;
  /** How far off it can be aimed at and shot, where that is further than a gun reaches there: for something as large as a house, seen from far away. */
  readonly far?: number;
}
/** Where a run has got to. */
export type RunStage = 'canyon' | 'keeper' | 'islands' | 'warden';
/** `home` is no run at all: flying free, with nothing that can hurt you. `away` is any world past Skyhenge: which one is in `land`. */
export type Stage = RunStage | 'home' | 'away';
export type LevelId = 'skyhenge' | 'sandhenge' | 'foxwood' | 'starhenge' | 'icehenge';
/** The worlds that each hide a piece of the broken mirror (mirror.ts), also those that are not made yet. */
export type PieceId = 'sandhenge' | 'starhenge' | 'icehenge' | 'wildhenge' | 'stormhenge';
/** What a save remembers having found or freed that nothing else in it tells. The wells of the free desert have a list of their own. */
export type FindId = 'crater' | 'climb' | 'sleeper' | 'racer' | 'hawk' | `vein${0 | 1 | 2 | 3 | 4 | 5}`;
export type SaveSlot = 1 | 2 | 3;
/** A run's place: enough to pick it up again at the last crystal or boss. */
export interface RunSave {
  readonly ship: ChassisId;
  readonly at: RunStage;
  /** The crystals already broken in this half of the run. */
  readonly broken: readonly number[];
  readonly score: number;
  /** The best Flow so far. */
  readonly flow: number;
}
/** Where a save can come back to in the desert: its crystals, the start of the chase, and the scorpion's den. And among the stars: inside the whale. */
export type LandStage = 'crystals' | 'chase' | 'den' | 'belly';
/** The same as a `RunSave` for a world past Skyhenge. A save can have one of each. */
export interface LandSave {
  readonly land: LevelId;
  readonly ship: ChassisId;
  readonly at: LandStage;
  /** What was already broken there: which crystals, or which parts of the scorpion. */
  readonly broken: readonly number[];
  readonly score: number;
  readonly flow: number;
}
/** One save, as the Load game screen shows it. */
export interface SaveCard {
  /** What Continue goes on with. */
  readonly run: RunSave | LandSave | null;
  readonly ship: ChassisId | null;
}
export type FoeKind = 'flanker' | 'turret' | 'brute';
export interface TitanBeam {
  readonly beam: THREE.Mesh;
  readonly bm: THREE.ShaderMaterial;
  readonly path: THREE.Mesh;
  readonly pm: THREE.ShaderMaterial;
  readonly seg: number;
  readonly tip: THREE.Vector3;
  state: 'idle' | 'warn' | 'fire' | 'fade';
  t: number;
  a0: number;
  a1: number;
  R: number;
  /** Height the beam sweeps at, when you are above the ground. */
  y: number;
  way: number;
  tickT: number;
}
export type TitanPhase = 'off' | 'watch' | 'arrive' | 'anchors' | 'climb' | 'sky' | 'dive' | 'deep' | 'rise' | 'last' | 'dying';

/** A sound that can be cut short. */
export interface Cue {
  stop(): void;
}

/* ---------- construction details ---------- */
/** Materials shared by every hull. The gem, film and glow take the colour of whichever ship is out. */
export interface HullMaterials {
  readonly paint: THREE.Material;
  readonly gold: THREE.Material;
  readonly gem: THREE.Material;
  readonly film: THREE.Material;
  readonly glow: THREE.Material;
}
/** What a hull's moving parts respond to, each roughly 0 to 1 or -1 to 1. */
export interface HullMotion {
  t: number;
  dt: number;
  pace: number;
  boost: number;
  steer: number;
  drift: number;
  turn: number;
  rise: number;
  /** How fast it slides to the right, in cruise speeds, and how hard it is speeding up (or braking, below 0). */
  side: number;
  push: number;
  /** A ship in pieces: how far it has come apart, how far it has burst into a storm of itself, and how many pieces it has
      thrown that are not back yet. 0 for every other ship. */
  apart: number;
  swirl: number;
  flung: number;
  /** A ship under sail: how full the sail is, 1 being full, more when it cracks and below 0 when it is thrown back, and the side it stands
      on, 1 the right and -1 the left. */
  sail: number;
  tack: number;
  /** How near the sound barrier it is, 0 to 1. Only an Arrow in a held Dive gets there (ways.ts). */
  brink: number;
  /** On show in the menu, where a creature may do as it likes. In flight it has to keep out of the way of the crosshair. */
  shown: boolean;
}
/** What a ship is doing, for its sound. All run 0 to 1, though speed can go a little over. */
export type Throttle = {
  /** Speed whichever way it is going, against its speed in a boost. */
  go: number;
  /** 1 while the boost is held. */
  hold: number;
  /** The kick from a speed ring or a drift. */
  rush: number;
  /** A drift filling up. */
  wound: number;
  /** How much of the wind the Halo's sail holds. */
  spin: number;
};
export type ToneOptions = { at?: number; attack?: number; wet?: number; pan?: number };
export type DroneKit = { hulls: PropBatch; blades: PropBatch; voids: PropBatch; eyes: PropBatch; laserG: THREE.BufferGeometry; shields: PropBatch };
export type Orbit = { R: number; h: number };
export type CrystalSpot = readonly [x: number, z: number, guards: number, roam: number, under: number, fly?: number];
/** `sharp` is how steep an edge must be to stay crisp, in degrees, in place of the batch's own limit. */
export type BatchOptions = { rough?: number; ao?: number; jitter?: number; moss?: number; gold?: number; sharp?: number };
/** `still` promises that the shader leaves the shape where it is, so that props out of sight can be skipped. */
/** `own` is for a shape that is one batch's alone, so that its `data` needs no copy of it. A copy taken while carving waits its turn (`bench` in bake.ts) would never be carved. */
export type PropOptions = { shadow?: boolean; order?: number; tint?: boolean; data?: Record<string, number>; still?: boolean; own?: boolean };
/** One cross-section of a lofted hull. `p` is the superellipse exponent, `drop` stretches the lower half. */
export type Section = { z: number; w: number; h: number; x?: number; y?: number; p?: number; drop?: number };
export type ParticlePool = { n: number; head: number; d: Float32Array; k: number };
export type ScenerySlot = 'turf' | 'cliff' | 'ruin' | 'leaf' | 'glyph';
export type Pod = { grp: THREE.Group; fm: THREE.ShaderMaterial; s: number };
export type Hull = {
  readonly group: THREE.Group;
  readonly pods: readonly Pod[];
  readonly holo: readonly Part[];
  readonly gun: RGB;
  /** For a hull whose gun moves about: shots leave from here instead of from `gun`. */
  readonly mouth?: THREE.Object3D;
  /** The moving parts that upgrades hang on (fittings.ts). Pairs are left and right. */
  readonly joints?: {
    readonly wings?: readonly THREE.Object3D[];
    readonly core?: THREE.Object3D;
    readonly head?: THREE.Object3D;
    readonly tail?: THREE.Object3D;
    readonly arms?: readonly THREE.Object3D[];
    readonly fores?: readonly THREE.Object3D[];
    readonly hands?: readonly THREE.Object3D[];
    /** What is taken off once an upgrade takes its place. */
    readonly sail?: THREE.Object3D;
    readonly drives?: THREE.Object3D;
  };
  readonly flex: (m: HullMotion) => void;
  /** Bakes the hull's creases, worn edges and glow the first time it is flown. Safe to call again. */
  readonly dress: () => void;
};
export type RigAxis = 'y' | 'arm' | 'lag' | 'lead' | 'dip' | 'roll' | 'fov';
export type BlockHome = { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; lx: number };
