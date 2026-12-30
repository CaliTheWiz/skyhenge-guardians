/* SKYHENGE GUARDIANS / home.ts
   Skyhenge once it has been won back: the ships you own on their stands, gongs to practise on, and a great ring to each
   world. It stands on the same islands a run is flown over. The rings stand there during a run too, every one of them sealed, and the
   rest comes up round you when the Titan falls. The rules live in GameManager. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { CHASSIS_CONFIGS, CHASSIS_IDS, GATE, TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { CRACK, FLEET, FORGE, ISLANDS, PORCH, PORTALS } from './layout';
import { patinaMaterial } from './patina';
import { Flock } from './flock';
import { Overgrowth } from './overgrowth';
import { PANE, Portals } from './portals';
import { Primer } from './primer';
import { WAY, aside } from './progress';
import { carved } from './runes';
import { Seals } from './seals';
import { Stray } from './stray';
import { TIME, lensFade } from './textures';
import { VISTAS } from './vistas';
import { GeoBatch, M, PropBatch, box, cyl, weld } from './world';
import type { AudioEngine } from './audio';
import type { Sheet } from './portals';
import type { Turn } from './dawn';
import type { Vista } from './vistas';
import type { Den } from './exodus';
import type { Seal } from './seals';
import { VEIL } from './entities';
import type { PlayerSkiff } from './entities';
import type { Progress } from './progress';
import type { SkinLocker } from './skins';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { ChassisId, Collider, Gong, Hoop, Hull, HullMotion, LevelId, Skin } from './types';

const [FX, FZ, , RIM, RISES] = ISLANDS[FLEET.isle],
  /** How near a ship you fly to take it, across and up. Flatter than it is wide, so one can't be taken for the one above it. */
  REACH = 5.8,
  REACH_UP = 3.2,
  SIZE = 2.1,
  /** The fox has all four feet on its seat, so it is drawn small enough for that. */
  STOOD = { size: 1.6, up: 0.72 };
/** From the bottom up, in the order they are won. A new ship goes on top unless it is given a place here. */
const CLIMB: readonly ChassisId[] = ['interceptor', 'dragonfly', 'phantom', 'vanguard', 'orrery', 'needle'];
const STANDS = [...CLIMB, ...CHASSIS_IDS.filter(k => !CLIMB.includes(k))].map((ship, i) => {
  const a = Math.atan2(PORCH.z - FZ, PORCH.x - FX) + i * FLEET.turn; // the first is the nearest to where you come in
  return { ship, x: FX + Math.cos(a) * FLEET.r, y: RIM + RISES + FLEET.up + i * FLEET.climb, z: FZ + Math.sin(a) * FLEET.r };
});
/** How near its middle you fly to open the forge, and how far off you have to go before it will open again. */
const FORGE_REACH = 9.5,
  FORGE_CLEAR = 24;
const _lit = new THREE.Vector3();
type DoorId = 'skyhenge' | 'sandhenge' | 'starhenge' | 'icehenge' | 'end' | null;
/** What each of PORTALS leads to. The ones with no name are still to be made. */
const LEADS: readonly DoorId[] = ['skyhenge', 'sandhenge', 'starhenge', 'icehenge', null, null, 'end'];
/** How many worlds there are to win before the last portal. */
const WORLDS = 6;
/** How high the middle of a great ring is over the ground. */
const RISE = 13.5;
/** The light in the runes of each, in the order of PORTALS and VISTAS: the Sun Gate's own, then amber, starlight, frost, moss, lightning and void. No two next to each other in colour:
    ice has the pale blue, the storm black cloud and pale yellow fire, the stars deep blue, and the void a purple that burns, well off the pink of what can be shot. */
const RUNES: readonly [r: number, g: number, b: number][] = [
  [0.6, 1.6, 1.4],
  [2.1, 1.25, 0.4],
  [0.7, 1, 2.2],
  [0.6, 1.6, 1.9],
  [0.7, 1.6, 0.4],
  [2, 1.65, 0.6],
  [1.7, 0.42, 2],
];
/** And the light that pours out of each while it is open. */
const GLOWS: readonly [r: number, g: number, b: number][] = [
  [1.5, 0.42, 0.1],
  [1.7, 0.72, 0.1],
  [0.28, 0.5, 1.8],
  [0.3, 1.2, 1.5],
  [0.45, 1.4, 0.15],
  [0.62, 0.58, 0.46],
  [1.4, 0.14, 1.55],
];
/** How many of the worlds on the way are won. */
const lit = (won: Progress) => WAY.filter(l => won.done(l.id)).length;
/** The gongs to practise on hang off the outer side of the back island on the right, with nothing behind them but sky: x, y, z, how far it slides either way
    and up and down, its size, and how many plain shots it takes. Between that island and the volcano they hung in front of everything that is there to look at. */
const GONGS: readonly (readonly [x: number, y: number, z: number, sway: number, bob: number, size: number, hp: number])[] = [
  // three that hang still, along its right side
  [156, 56, -164, 0, 0, 1.2, 3],
  [161, 64, -178, 0, 0, 1.2, 3],
  [155, 60, -193, 0, 0, 1.2, 3],
  // two that move, one at either end of the row
  [46, 50, -228, 20, 0, 1.2, 3],
  [176, 52, -148, 0, 10, 1.2, 3],
  // three close together, and a great one, behind the stone fliers: what a bomb is for
  [100, 56, -240, 0, 0, 1, 5],
  [106, 60, -242, 0, 0, 1, 5],
  [99, 63, -244, 0, 0, 1, 5],
  [150, 66, -230, 0, 0, 2.6, 24],
];
const BACK = 5, // seconds until a broken gong is whole again
  STONE = 0xb4a596,
  GOLD = 0xe0a356,
  WHITE = new THREE.Color(1, 1, 1);

/** What the line at the top of the screen should say: about the ship or the portal you are near, or nothing. */
export type HomeSign = { ship: ChassisId; won: boolean; own: boolean } | { door: DoorId; open: boolean } | { forge: true } | { primer: true } | null;
interface Stand {
  readonly ship: ChassisId;
  /** The middle of it. */
  readonly at: THREE.Vector3;
  readonly spot: THREE.Group;
  readonly seat: THREE.Group;
  readonly rim: Prop;
  readonly mats: { gem: THREE.MeshStandardMaterial; film: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial };
  /** The ship standing here, and the materials to give it back when it leaves. */
  hull: Hull | null;
  worn: [THREE.Mesh, THREE.Material][];
  /** The creature of its skin, as a small light that circles it once the skin is won. */
  readonly spirit: THREE.Sprite;
  /** It is won, so it can be flown into. */
  won: boolean;
  /** Not to be seen at all: it is won off the way, and nothing here gives that away. */
  secret: boolean;
  /** How far it has climbed to its place out of the grass. */
  up: number;
  /** Its skin is won, so its creature circles it. */
  woken: boolean;
  /** The one that is there now has feet, so it is on the seat and not over it. */
  stood: boolean;
  /** Its outline and no more: the ship until it is won, and its creature while you fly it without having that. */
  readonly idols: Partial<Record<Skin, THREE.Mesh>>;
}
interface Door extends Hoop {
  readonly id: DoorId;
  readonly at: THREE.Vector3;
  readonly sheet: Sheet;
  readonly seal: Seal;
  /** Its runes, its mark, and the color they have while it is open. */
  readonly lights: readonly Prop[];
  readonly light: readonly [r: number, g: number, b: number];
  open: boolean;
  shut: boolean;
  /** Which side of it you were on, while you are lined up with the opening. */
  side: number;
  /** Seconds since it last turned you back. */
  knock: number;
}
interface Hung extends Gong {
  readonly prop: Prop;
  readonly size: number;
  readonly from: THREE.Vector3;
  readonly sway: number;
  readonly bob: number;
  /** Swing, in radians, and how fast. */
  tilt: number;
  spin: number;
  gone: number;
}

export class Home {
  /** You are home. */
  on = false;
  /** Home stands behind the start menu: its stone and its portals, with nobody in it. */
  seen = false;
  /** The rings stand over a run, sealed, and nothing else of home is there. */
  sealed = false;
  /** The run you were in is turning into home, and not all of it has yet. */
  rising = false;
  readonly gongs: Hung[] = [];
  private readonly root = new THREE.Group();
  /** All of it but the rings. */
  private readonly place = new THREE.Group();
  private readonly stands: Stand[] = [];
  private readonly doors: Door[] = [];
  readonly portals: Portals;
  private readonly seals: Seals;
  /** What of the worlds has come through onto the islands. */
  private readonly growth: Overgrowth;
  /** The rings that can be sealed, as what is left of the Void Titan flees into them. Two to its sides first, and the highest last. */
  readonly dens: Den[];
  /** How many worlds were won when the rings were last seen or told of, so that one won since can burst open. */
  private knew: number | null = null;
  /** The rings but for the Sun Gate, and what each stands on. */
  private readonly hoops: Hoop[] = [];
  private readonly feet: Collider[] = [];
  private readonly gems: Prop[] = [];
  private readonly posts: Collider[] = [];
  private readonly forge = new THREE.Group();
  /** The forge and the fox's island are there: they are not until their turn comes. */
  private hot = true;
  private haunted = true;
  /** The forge's three hanging tablets, and the marks on them that light as the ship is upgraded. */
  private readonly slabs: THREE.Group[] = [];
  private readonly steps: Prop[] = [];
  /** The middle of the forge, over its fire. */
  readonly hearth = new THREE.Vector3();
  /** You have flown out of the forge since it last opened. */
  private away = true;
  /** The ship you last flew into. It does nothing more until you have been well away from it, so one slow pass can't count twice. */
  private spent: Stand | null = null;
  /** Seconds until another can be taken, so that one pass through the tower takes one ship. */
  private calm = 0;
  /** The ship you are heading for, which lights up. */
  private aimed: Stand | null = null;
  private readonly still: HullMotion = { t: 0, dt: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, shown: true };
  private flying: ChassisId = 'interceptor';
  /** The obelisk that plays the tutorial again. */
  readonly primer: Primer;
  /** The stone fliers to wake and practise on. */
  readonly flock: Flock;
  /** The fox on the furthest island, and the hole it leaves in the sky. */
  readonly stray: Stray;

  constructor(
    scene: THREE.Scene,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly skiff: PlayerSkiff,
    renderer: THREE.WebGLRenderer,
  ) {
    this.root.visible = false;
    this.root.add(this.place);
    scene.add(this.root);
    this.portals = new Portals(scene, renderer, this.root, VISTAS.length);
    this.seals = new Seals(scene, fx, audio, PORTALS.length);
    this.buildStands(scene);
    this.buildDoors(scene);
    this.growth = new Overgrowth(scene, this.root, world, fx, this.seals, i => this.doors[i].seal);
    this.dens = this.doors.slice(1).map(d => ({ at: d.at, out: new THREE.Vector3(d.nx, 0, d.nz), size: d.size, take: (p, hard) => this.swallow(d, p, hard) }));
    this.buildGongs(scene);
    this.buildForge(scene);
    this.primer = new Primer(scene, this.place, world, b => this.stone(b), fx);
    this.flock = new Flock(scene, this.place, world, b => this.stone(b), fx, audio);
    this.posts.push(this.primer.post, this.flock.post);
    this.stray = new Stray(this.place, world, fx, audio, this.portals);
  }

  /* ---------- building it ---------- */
  private stone(b: GeoBatch): [THREE.BufferGeometry, THREE.Material] {
    return [carveGeometry(b.build(), 0.3), patinaMaterial('stone', {}, { wear: 1, moss: 0.5, dirt: 1 }, lensFade, 'fade')];
  }
  private buildStands(scene: THREE.Scene) {
    const b = new GeoBatch(seeded(61));
    b.patina = true;
    // a small seat of cut stone afloat under each, bound in gold, with a rough point of the rock it was cut from
    b.add(cyl(3, 2.5, 0.7, 10), M(0, -2.7), STONE, { rough: 0.12, moss: 0.4 }).add(cyl(3.1, 3.1, 0.16, 10), M(0, -2.5), GOLD, { gold: 1 });
    b.add(cyl(2.4, 0.4, 1.7, 7), M(0.1, -3.9), STONE, { rough: 0.45, moss: 0.2 });
    const seats = new PropBatch(scene, ...this.stone(b), STANDS.length, { shadow: true }),
      rims = new PropBatch(scene, new THREE.TorusGeometry(2.6, 0.13, 4, 36).rotateX(Math.PI / 2).translate(0, -2.28, 0), new THREE.MeshBasicMaterial(), STANDS.length, { tint: true });
    STANDS.forEach(({ ship, x, y, z }) => {
      const spot = new THREE.Group(),
        seat = new THREE.Group(),
        [r, gr, bl] = CHASSIS_CONFIGS[ship].glow,
        top = Math.max(r, gr, bl),
        mine = new THREE.Color(r / top, gr / top, bl / top),
        gem = this.skiff.gem.clone(),
        film = this.skiff.film.clone();
      // the same colours the ship gets when it is flown
      gem.color.setRGB(0.04 + mine.r * 0.5, 0.04 + mine.g * 0.5, 0.04 + mine.b * 0.5);
      gem.emissive.copy(mine).multiplyScalar(0.07);
      film.color.copy(mine).lerp(WHITE, 0.22);
      film.emissive.copy(gem.emissive).multiplyScalar(3);
      spot.position.set(x, y, z);
      seat.scale.setScalar(SIZE); // they are looked at from far off
      spot.add(seat);
      this.place.add(spot);
      seats.add(spot);
      this.stands.push({
        ship,
        at: new THREE.Vector3(x, y, z),
        spot,
        seat,
        rim: rims.add(spot),
        mats: { gem, film, glow: new THREE.MeshBasicMaterial({ color: mine.clone().multiplyScalar(1.5) }) },
        hull: null,
        worn: [],
        won: false,
        secret: false,
        up: 1,
        woken: false,
        stood: false,
        idols: {},
        spirit: this.spirit(ship, mine),
      });
    });
  }
  /** The drawing of a ship's creature that the menu uses, in soft light. */
  private spirit(ship: ChassisId, hue: THREE.Color) {
    const c = document.createElement('canvas'),
      q = c.getContext('2d')!,
      map = new THREE.CanvasTexture(c);
    c.width = c.height = 128;
    q.setTransform(1.9, 0, 0, 1.9, 18.4, 26);
    q.fillStyle = q.shadowColor = '#fff';
    for (const blur of [14, 0]) {
      q.shadowBlur = blur;
      q.globalAlpha = blur ? 0.28 : 1;
      q.fill(new Path2D(CHASSIS_CONFIGS[ship].glyph.relic));
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: hue.clone().lerp(WHITE, 0.3).multiplyScalar(0.95), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(4.6);
    s.visible = false;
    this.place.add(s);
    return s;
  }
  /** Skyhenge's portal is the Sun Gate itself. The others are rings cut like it, broken crown and all, with their world's own light. */
  private buildDoors(scene: THREE.Scene) {
    const b = new GeoBatch(seeded(62)),
      lines = new GeoBatch(seeded(63)),
      { R } = GATE,
      n = 30;
    b.patina = true;
    lines.lit = false;
    for (let i = 0; i < n; i++) {
      if (i >= 5 && i <= 9) continue; // the missing crown
      const a = ((i + 0.5) / n) * TAU,
        big = i % 5 === 0,
        w = ((TAU * R) / n) * 0.95,
        d = big ? 6.4 : 5.2,
        tall = big ? 5.6 : 4.6,
        at = M(Math.cos(a) * R, Math.sin(a) * R, 0, 0, 0, a - Math.PI / 2 + (i === 4 ? -0.12 : i === 10 ? 0.12 : 0));
      b.add(box(w, tall, d), at, STONE, { rough: 0.28, moss: 0.35 });
      if (big) for (const k of [-1, 1]) b.add(box(0.5, tall + 0.3, d + 0.3), at.clone().multiply(M(k * w * 0.36)), GOLD, { gold: 1 });
      for (const k of [-1, 1]) lines.add(box(w * 0.62, 0.3, 0.12), at.clone().multiply(M(0, -0.6, k * (d / 2 + 0.05))), 0xffffff);
    }
    for (const k of [-1, 1]) {
      b.add(box(9, 11, 10), M(k * 18.5, -RISE - 3.4), STONE, { rough: 0.3, moss: 0.6 });
      b.add(box(6.5, 3, 8), M(k * 19, -RISE + 3), STONE, { rough: 0.3, moss: 0.5 });
    }
    const frames = new PropBatch(scene, ...this.stone(b), PORTALS.length - 1, { shadow: true }),
      glow = new THREE.MeshBasicMaterial(),
      runes = new PropBatch(scene, lines.build(), glow, PORTALS.length - 1, { tint: true }),
      // each world's own mark, afloat in the gap of the crown: an hourglass, a star, a snowflake
      glass = new GeoBatch(seeded(64)),
      star = new GeoBatch(seeded(64)),
      flake = new GeoBatch(seeded(64));
    for (const k of [-1, 1]) {
      glass.add(box(1.5, 0.16, 0.16), M(0, k * 1.1), 0xffffff);
      glass.add(box(0.14, 2.5, 0.14), M(0, 0, 0, 0, 0, k * 0.52), 0xffffff);
    }
    glass.add(cyl(0.02, 0.42, 0.62, 4), M(0, -0.72), 0xffffff);
    for (let i = 0; i < 5; i++) star.add(cyl(0.02, 0.44, 1.35, 4), M(0, 0, 0, 0, 0, (i / 5) * TAU).multiply(M(0, 0.85)), 0xffffff);
    for (let i = 0; i < 6; i++) {
      const arm = M(0, 0, 0, 0, 0, (i / 6) * TAU);
      flake.add(box(0.14, 1.4, 0.14), arm.clone().multiply(M(0, 0.72)), 0xffffff);
      for (const k of [-1, 1]) flake.add(box(0.12, 0.5, 0.12), arm.clone().multiply(M(k * 0.18, 0.95, 0, 0, 0, -k * 0.8)), 0xffffff);
    }
    const mark = (g: GeoBatch) => new PropBatch(scene, g.build(), glow, 1, { tint: true }),
      marks = { sandhenge: mark(glass), starhenge: mark(star), icehenge: mark(flake) },
      gems = new PropBatch(scene, new THREE.OctahedronGeometry(1), glow, WORLDS * 2, { tint: true });
    PORTALS.forEach(({ isle, size }, at) => {
      const id = LEADS[at],
        isl = this.world.islands[isle],
        first = id === 'skyhenge',
        sun = this.world.gate,
        x = first ? sun.x : isl.x,
        z = first ? sun.z : isl.z,
        yaw = first ? 0 : Math.atan2(PORCH.x - x, PORCH.z - z), // turned to face where you come in
        nx = Math.sin(yaw),
        nz = Math.cos(yaw),
        feet = [-18.5, 0, 18.5].map(o => this.world.ground(x + nz * o * size, z - nx * o * size, isl.base + 40)),
        y = first ? sun.y : Math.max(feet[1], feet[0] - 1.5, feet[2] - 1.5) + RISE * size,
        spot = new THREE.Group();
      spot.position.set(x, y, z);
      spot.rotation.y = yaw;
      spot.scale.setScalar(size);
      this.root.add(spot);
      const lights: Prop[] = [];
      const door: Door = { id, sheet: this.portals.hang(spot, VISTAS[at]), seal: this.seals.hang(spot, GLOWS[at], first), lights, light: RUNES[at], size, x, y, z, nx, nz, at: new THREE.Vector3(x, y, z), open: false, shut: !first, side: 0, knock: 9 };
      this.doors.push(door);
      if (first) return;
      this.hoops.push(door);
      frames.add(spot);
      lights.push(runes.add(spot));
      for (const k of [-1, 1]) this.feet.push({ x: x + k * nz * 18.5 * size, z: z - k * nx * 18.5 * size, r: 4.6 * size, low: y - 30, top: y - 9 * size, nm: 0, mono: false });
      if (id === 'end')
        // a stone in its ring for every world, lit once that world is won
        for (let i = 0; i < WORLDS * 2; i++) {
          const g = gems.add(spot),
            k = i % WORLDS,
            a = ((k < 3 ? 174 - k * 24 : 54 - (k - 3) * 24) * Math.PI) / 180;
          g.position.set(Math.cos(a) * R, Math.sin(a) * R, i < WORLDS ? 3.2 : -3.2);
          this.gems.push(g);
        }
      else if (id) {
        const m = marks[id].add(spot);
        m.position.set(0, R, 0);
        m.scale.setScalar(2.6);
        lights.push(m);
      }
    });
  }
  /** A round floor of rock with a fire in it, two horns of stone leaning over that, and three tablets hung between them. */
  private buildForge(scene: THREE.Scene) {
    const b = new GeoBatch(seeded(66)),
      spot = this.forge;
    b.patina = true;
    b.add(cyl(7.4, 8, 1.2, 14), M(0, -0.6), STONE, { rough: 0.16, moss: 0.4 }).add(cyl(8.05, 8.05, 0.2, 14), M(0, -0.5), GOLD, { gold: 1 });
    b.add(cyl(7.6, 5, 3.4, 11), M(0, -2.8), STONE, { rough: 0.7, moss: 0.4 }).add(cyl(5, 0.8, 5.6, 8), M(0.3, -7.2), STONE, { rough: 0.7, moss: 0.2 });
    b.add(cyl(2.5, 2.9, 1, 10), M(0, 0.4), STONE, { rough: 0.08 }).add(cyl(2.62, 2.62, 0.2, 10), M(0, 0.75), GOLD, { gold: 1 });
    for (const k of [-1, 1]) {
      // each horn is cut in blocks that lean in further the higher they stand
      for (let i = 0; i < 7; i++) {
        const lean = i * 0.15,
          w = 2.7 - i * 0.26;
        b.add(box(w, 1.95, w * 1.15), M(k * (6.2 - i * i * 0.085), 0.8 + i * 1.75, -0.6, 0, 0, k * lean), STONE, { rough: 0.16, moss: 0.35 });
        if (i % 3 === 1) b.add(box(w * 1.08, 0.3, w * 1.24), M(k * (6.2 - i * i * 0.085), 0.8 + i * 1.75, -0.6, 0, 0, k * lean), GOLD, { gold: 1 });
      }
    }
    const { x, z, base } = this.world.islands[FORGE.isle],
      k = FORGE.size,
      yaw = Math.atan2(PORCH.x - x, PORCH.z - z), // open to where you come in
      y = this.world.ground(x, z, base + 40) + 0.7 * k;
    this.hearth.set(x, y + 4 * k, z);
    spot.position.set(x, y, z);
    spot.rotation.y = yaw;
    spot.scale.setScalar(k);
    this.place.add(spot);
    const rock = new THREE.Mesh(...this.stone(b));
    rock.castShadow = rock.receiveShadow = true;
    spot.add(rock);
    for (const e of [-1, 1]) this.posts.push({ x: x + e * 6 * k * Math.cos(yaw), z: z - e * 6 * k * Math.sin(yaw), r: 1.3 * k, low: y - 5, top: y + 7 * k, nm: 0, mono: false });
    const slab = new GeoBatch(seeded(67)),
      glow = new THREE.MeshBasicMaterial();
    slab.patina = true;
    slab.add(box(2.1, 3.2, 0.44), null, STONE, { rough: 0.06 }).add(box(1.7, 3.5, 0.4), null, STONE, { rough: 0.05 });
    for (const y of [-1.72, 1.72]) slab.add(box(1.74, 0.16, 0.5), M(0, y), GOLD, { gold: 1 });
    const slabs = new PropBatch(scene, ...this.stone(slab), 3, { shadow: true }),
      marks = [0, 1, 2].map(i => {
        const g = new GeoBatch(seeded(68));
        g.lit = false;
        for (const k of [-1, 1]) carved(g, i, M(0, 0.35, k * 0.24, 0, k < 0 ? Math.PI : 0, 0, 0.56, 0.56, 1), 0xffffff);
        return new PropBatch(scene, g.build(), glow, 1, { tint: true });
      }),
      pips = new PropBatch(scene, box(0.34, 0.2, 0.56), glow, 9, { tint: true });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      spot.add(g);
      slabs.add(g);
      this.steps.push(marks[i].add(g));
      for (let n = 0; n < 3; n++) {
        const pip = pips.add(g);
        pip.position.set((n - 1) * 0.5, -1.2, 0);
        this.steps.push(pip);
      }
      this.slabs.push(g);
    }
  }
  /** Lights the forge's tablets for the ship being flown: how many steps of each of its three upgrades are done. */
  carve(steps: readonly number[]) {
    const [r, g, b] = CHASSIS_CONFIGS[this.flying].glow;
    this.steps.forEach((p, i) => {
      const n = steps[Math.floor(i / 4)] ?? 0,
        at = i % 4,
        k = at === 0 ? 0.25 + n * 0.3 : at <= n ? 1.2 : 0;
      if (k) p.tint.setRGB(r * k, g * k, b * k);
      else p.tint.setRGB(0.05, 0.04, 0.07);
    });
  }
  /** True once each time you fly into the forge. You have to leave it before it will open again. */
  forging(p: THREE.Vector3) {
    const d = p.distanceToSquared(this.hearth);
    if (d > FORGE_CLEAR ** 2) this.away = true;
    if (!this.away || d > FORGE_REACH ** 2 || !this.hot) return false;
    this.away = false;
    return true;
  }
  private buildGongs(scene: THREE.Scene) {
    const b = new GeoBatch(seeded(65));
    b.patina = true;
    // a dished bronze plate in a stone hoop, with a boss in the middle to aim at
    b.add(new THREE.CylinderGeometry(2.15, 2.15, 0.26, 24).rotateX(Math.PI / 2), null, 0xc98a45, { gold: 1 });
    for (const k of [-1, 1]) {
      b.add(new THREE.ConeGeometry(0.72, 0.5, 12).rotateX((k * Math.PI) / 2), M(0, 0, k * 0.34), 0xf2c069, { gold: 1 });
      b.add(new THREE.TorusGeometry(1.35, 0.1, 4, 24), M(0, 0, k * 0.15), 0xf2c069, { gold: 1 });
    }
    for (let i = 0; i < 12; i++) b.add(box(1.22, 0.56, 0.7), M(0, 0, 0, 0, 0, (i / 12) * TAU).multiply(M(0, 2.45)), STONE, { rough: 0.1 });
    for (let i = 0; i < 4; i++) b.add(box(0.4, 0.72, 0.86), M(0, 0, 0, 0, 0, (i / 4) * TAU).multiply(M(0, 2.5)), GOLD, { gold: 1 });
    const batch = new PropBatch(scene, ...this.stone(b), GONGS.length, { shadow: true, tint: true });
    for (const [x, y, z, sway, bob, size, hp] of GONGS) {
      const prop = batch.add(this.place);
      prop.rotation.order = 'YXZ';
      this.gongs.push({ kind: 'gong', pos: new THREE.Vector3(x, y, z), from: new THREE.Vector3(x, y, z), r2: (2.9 * size + 0.5) ** 2, full: hp, hp, sh: 0, hit: 0, alive: false, prop, size, sway, bob, tilt: 0, spin: 0, gone: 0 });
    }
  }

  /* ---------- coming and going ---------- */
  /** The rings can be flown into, or that is taken away again. */
  private firm(on: boolean) {
    const { world } = this;
    if (on === world.hoops.length > 1) return;
    if (on) {
      world.colliders.push(...this.feet);
      world.hoops.push(...this.hoops);
    } else {
      world.colliders.splice(0, Infinity, ...world.colliders.filter(c => !this.feet.includes(c)));
      world.hoops.length = 1;
    }
  }
  /** Something of the Void Titan goes into a sealed ring. */
  private swallow(d: Door, p: THREE.Vector3, hard: number) {
    if (d.sheet.open) return;
    this.portals.strike(d.sheet, p, 0.4 + 0.9 * hard);
    this.seals.feed(d.seal, hard);
    if (hard < 0.4) return;
    this.audio.swallow(d.x, d.z, hard);
    this.fx.flash(p.x, p.y, p.z, 26 * hard * d.size, 0.3, 0.7, 0.4, 2);
    this.fx.shock(d.x + d.nx * 3, d.y, d.z + d.nz * 3, 34 * d.size * hard, 0.7, 0.5, 0.26, 1.7, false);
  }
  /** For a run: every ring stands where it does at home, sealed, whatever this save has won. */
  seal(won: Progress) {
    this.knew = lit(won);
    this.blacken();
    this.sealed = true;
    this.firm(true);
  }
  /** A ring in the story of how it all came to be sealed: how far the void has it, how far it is shut, and how far its own light is up,
      if that is not to be left to go out by itself. `blacken` is where that ends. */
  tale(at: number, soak: number, held: number, k?: number): { readonly at: THREE.Vector3; readonly nx: number; readonly nz: number; readonly size: number } {
    const d = this.doors[at];
    d.seal.soak = soak;
    d.seal.held = held;
    if (k !== undefined) d.seal.k = k;
    return d;
  }
  /** The void goes for a ring, or something of the Titan's hits it. */
  jolt(at: number, hard: number) {
    const d = this.doors[at];
    this.portals.strike(d.sheet, d.at, hard);
    this.seals.feed(d.seal, hard);
  }
  /** Every ring but the Sun Gate dead: the runes out, the void over it all, and nothing in the air round it. */
  private blacken() {
    this.root.visible = true;
    this.place.visible = false;
    this.portals.motes(false);
    this.doors.forEach((d, i) => {
      d.seal.spot.visible = i > 0;
      d.open = d.sheet.open = false;
      this.seals.set(d.seal, false);
      d.side = 0;
      d.knock = 9;
    });
    this.dot(0);
    this.portals.lay();
    this.growth.update(0);
    this.glimmer();
    this.light(true);
  }
  /** The stones in the last ring: one lit for every world that is won. */
  private dot(n: number) {
    this.gems.forEach((g, i) => (i % WORLDS < n ? g.tint.setRGB(2.4, 1.6, 0.6) : g.tint.setRGB(0.16, 0.1, 0.28)));
  }
  open(ship: ChassisId, skins: SkinLocker, won: Progress) {
    if (!this.on) {
      this.world.calm(true);
      this.world.colliders.push(...this.posts);
      this.firm(true);
    }
    this.on = true;
    this.flying = ship;
    this.unveil(won);
    this.dot(lit(won));
    for (const g of this.gongs) this.hang(g);
    this.settle();
    this.stray.wake(won.crack, won.done('foxwood'));
    this.line(skins, won);
  }
  private settle() {
    this.away = true;
    this.spent = null;
    this.calm = 0;
    this.primer.wake();
    this.flock.wake();
  }
  /** The run you are in has been won, and turns into home round you. The rings stay as they are until `burst`. Hands over each thing that
      comes up, for the game to set going one after another. */
  arise(ship: ChassisId, skins: SkinLocker, won: Progress): Turn[] {
    const { world, forge, fx } = this,
      floor = this.hearth.y - 4 * FORGE.size,
      [sun] = this.doors;
    this.firm(true);
    world.colliders.push(...this.posts);
    this.on = this.rising = this.root.visible = this.place.visible = true;
    this.sealed = this.hot = this.haunted = forge.visible = false;
    this.flying = ship;
    this.settle();
    this.dot(lit(won));
    this.stray.wake(won.crack, won.done('foxwood'));
    for (const s of this.stands) s.up = 0;
    this.primer.rise(0);
    this.flock.rise(0);
    this.line(skins, won);
    for (const g of this.gongs) {
      g.alive = false;
      g.gone = -1e9; // not until its turn
    }
    for (const d of this.doors) d.open = this.reached(d, won);
    this.portals.motes(true);
    this.portals.open(); // their views are painted meanwhile
    const dust = (x: number, y: number, z: number, wide: number) => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + rand(-0.2, 0.2),
          v = rand(5, 14);
        fx.puff(x + Math.cos(a) * wide, y + 0.6, z + Math.sin(a) * wide, Math.cos(a) * v, rand(1, 5), Math.sin(a) * v, rand(0.8, 1.6), rand(1.6, 3.4), 0.6, 0.52, 0.44);
      }
    };
    /** Something that comes up out of the ground, in a ring of dust as it breaks through. */
    const up = (x: number, y: number, z: number, wide: number, long: number, go: (k: number) => void): Turn => {
      let begun = false;
      return {
        x,
        z,
        long,
        go: k => {
          if (!begun && k < 1) dust(x, y, z, wide);
          begun = true;
          go(k);
        },
      };
    };
    return [
      {
        x: sun.x,
        z: sun.z,
        long: 0,
        go: () => {
          this.light(false);
          sun.seal.spot.visible = true;
          sun.seal.open = sun.sheet.open = true; // its light comes up by itself
        },
      },
      ...this.stands.map((s, i) =>
        up(s.at.x, this.world.ground(s.at.x, s.at.z, s.at.y), s.at.z, 3, 1.5 + i * 0.16, k => {
          s.up = k;
          this.lift(s);
        }),
      ),
      up(forge.position.x, floor, forge.position.z, 12, 2.2, k => {
        forge.visible = true;
        forge.position.y = floor + 0.7 * FORGE.size - (1 - smooth(0, 1, k)) * 26;
        this.hot = k === 1;
      }),
      up(this.primer.at.x, this.primer.at.y, this.primer.at.z, 9, 2.4, k => this.primer.rise(k)),
      up(this.flock.at.x, this.flock.at.y, this.flock.at.z, 7, 2.2, k => this.flock.rise(k)),
      ...this.gongs.map((g): Turn => ({
        x: g.from.x,
        z: g.from.z,
        long: 0,
        go: () => {
          this.hang(g);
          g.gone = 0;
          fx.shock(g.pos.x, g.pos.y, g.pos.z, 5 * g.size, 0.4, 1.4, 0.9, 0.35, false);
        },
      })),
      { x: CRACK.x, z: CRACK.z, long: 0, go: () => void (this.haunted = true) },
    ];
  }
  /** All of it is up. */
  risen() {
    this.rising = false;
  }
  /** Lets the portals this save has reached burst open, one after another. Returns the first of them. */
  burst(won: Progress): Hoop | null {
    this.knew = lit(won);
    const due = this.doors.filter(d => d.open && !d.sheet.open);
    due.forEach((d, i) => this.seals.release(d.seal, 0.9 + i * 1.1));
    return due[0] ?? null;
  }
  /** The ring that the last win opened, if it has not been seen to open yet. */
  due(won: Progress) {
    const n = lit(won),
      id = WAY[n]?.id;
    return this.knew !== null && n > this.knew && id ? this.doors.find(d => d.id === id) ?? null : null;
  }
  /** The rings, open or shut as this save has them. */
  private unveil(won: Progress) {
    const due = this.on ? this.due(won) : null;
    this.light(false);
    this.root.visible = this.place.visible = true;
    this.portals.motes(true);
    for (const d of this.doors) {
      d.seal.spot.visible = true;
      d.open = d.sheet.open = this.reached(d, won);
      // one that the last win opened is seen to open: it is the only word you get of it
      if (d === due) {
        d.sheet.open = false;
        this.seals.release(d.seal, 1.4);
      } else this.seals.set(d.seal, d.open);
      d.side = 0;
      d.knock = 9;
    }
    this.knew = lit(won);
    this.portals.open();
    this.growth.update(0);
    this.glimmer();
  }
  /** A world opens once it can be played and every one before it is won. */
  private reached(d: Door, won: Progress) {
    const at = WAY.findIndex(l => l.id === d.id);
    return at >= 0 && WAY.slice(0, at).every(l => won.done(l.id));
  }
  /** The runes and the mark on every ring, lit as far as it is open. */
  private glimmer() {
    const t = TIME.value;
    for (const d of this.doors) {
      const { seal, lights, light } = d;
      d.shut = !d.sheet.open;
      const k = 0.02 + seal.k * (2.6 + 0.6 * Math.sin(t * 2.1 + seal.spot.position.x));
      for (const p of lights) p.tint.setRGB(light[0] * k, light[1] * k, light[2] * k);
    }
  }
  /** Behind the start menu, a save that has won its home sees it. One that has not sees the rings as they stand in a run. */
  show(won: Progress) {
    if (this.on) return;
    this.seen = won.home;
    if (this.seen) {
      for (const s of this.stands) {
        s.seat.visible = false; // no ships are lent out while the menu shows them
        s.spot.visible = won.has(s.ship) || !aside(s.ship);
      }
      return this.unveil(won);
    }
    this.knew = lit(won);
    this.blacken();
  }
  close() {
    const { on } = this;
    this.on = this.seen = this.sealed = this.rising = this.root.visible = false;
    this.firm(false);
    this.light(true);
    if (!on) return;
    this.world.colliders.splice(0, Infinity, ...this.world.colliders.filter(c => !this.posts.includes(c)));
    this.world.calm(false);
    this.stray.sleep();
    for (const s of this.stands) this.clear(s);
    for (const g of this.gongs) g.alive = false;
  }
  /** The Sun Gate's own sheet of light, which its portal takes the place of. */
  private light(on: boolean) {
    const { disc } = this.world.gateRing;
    if (disc) disc.visible = on;
  }
  /** Does one piece of what coming home would have to build, ahead of time: a won run turns into it with no moment to hide that in. True if it
      was the fox, and null once there is nothing left. The skin of the ship you fly is won with the run, so its place gets the real one. */
  ready(ship: ChassisId, skins: SkinLocker, won: Progress) {
    if (this.stray.prepare()) return true;
    for (const s of this.stands) {
      const { look, bare, secret } = this.looks(s, ship, skins, won);
      if (secret) continue;
      if (!bare || (s.ship === ship && won.has(ship))) {
        if (this.skiff.build(s.ship, look)) return false;
      } else if (!s.idols[look]) {
        (s.idols[look] = this.idol(s, look)).visible = false;
        return false;
      }
    }
    return null;
  }
  /** Which look a ship has in its place, whether that is only an outline, and whether it is kept quiet. */
  private looks({ ship }: Stand, flying: ChassisId, skins: SkinLocker, won: Progress) {
    const own = ship === flying,
      look: Skin = own !== (skins.of(ship) === 'relic') ? 'relic' : 'craft';
    return { look, bare: !won.has(ship) || (own && !skins.has(ship)), secret: !won.has(ship) && aside(ship) };
  }
  /** Puts every ship in its place in the tower, and of those still to be won only the outline. Where the ship you are in belongs is its other look, or the outline of that
      until it is won. The hulls are the real ones, lent by the skiff, so they wear their skins and move. */
  private line(skins: SkinLocker, won: Progress) {
    for (const s of this.stands) {
      this.clear(s);
      const { look, bare, secret } = this.looks(s, this.flying, skins, won);
      s.seat.visible = true;
      s.won = won.has(s.ship);
      s.secret = secret;
      s.stood = s.ship === 'shard' && look === 'relic';
      s.seat.scale.setScalar(s.stood ? STOOD.size : SIZE);
      s.woken = s.won && skins.has(s.ship);
      this.lift(s);
      if (s.secret) continue;
      if (bare) {
        s.idols[look] ??= this.idol(s, look);
        s.idols[look].visible = true;
        continue;
      }
      const h = (s.hull = this.skiff.hullOf(s.ship, look));
      h.dress();
      h.group.visible = true;
      s.seat.add(h.group);
      const { gem, film, glow } = this.skiff,
        lent = new Map<THREE.Material, THREE.Material>([
          [gem, s.mats.gem],
          [film, s.mats.film],
          [glow, s.mats.glow],
        ]);
      h.group.traverse(o => {
        const m = o instanceof THREE.Mesh ? lent.get(o.material) : null;
        if (!m || !(o instanceof THREE.Mesh)) return;
        s.worn.push([o, o.material]);
        o.material = m;
      });
      for (const p of h.pods) p.fm.uniforms.uL.value = 0; // engines out
    }
  }
  /** Each climbs to its place out of the grass under it. */
  private lift(s: Stand) {
    s.spot.visible = !s.secret && s.up > 0;
    s.spirit.visible = s.woken && s.up === 1;
    s.spot.position.y = lerp(this.world.ground(s.at.x, s.at.z, s.at.y) - 5, s.at.y, 1 - (1 - s.up) ** 3);
  }
  private idol(s: Stand, look: Skin) {
    const h = this.skiff.hullOf(s.ship, look),
      m = new THREE.Mesh(s.stood ? this.posed(h) : weld(h.holo), VEIL);
    s.seat.add(m);
    return m;
  }
  /** The shape of a creature on bones as it stands. The one it was built in has its tails still folded up inside it. */
  private posed(h: Hull) {
    for (let i = 1; i <= 90; i++) h.flex({ ...this.still, t: i / 60, dt: 1 / 60 });
    h.group.updateMatrixWorld(true);
    const parts: THREE.BufferGeometry[] = [];
    for (const m of h.group.children) {
      if (!(m instanceof THREE.SkinnedMesh) || !m.visible || !h.holo.some(([g]) => g === m.geometry)) continue;
      const g = new THREE.BufferGeometry(),
        a = m.geometry.attributes.position,
        at = new THREE.BufferAttribute(new Float32Array(a.count * 3), 3),
        v = new THREE.Vector3();
      for (let i = 0; i < a.count; i++) at.setXYZ(i, ...m.getVertexPosition(i, v).toArray());
      g.setAttribute('position', at).setIndex(m.geometry.index);
      const q = g.index ? g.toNonIndexed() : g;
      q.computeVertexNormals(); // cut flat, like stone
      parts.push(q);
    }
    return weld(parts.map(g => [g] as const));
  }
  private clear(s: Stand) {
    for (const m of Object.values(s.idols)) if (m) m.visible = false;
    if (!s.hull) return;
    for (const [o, m] of s.worn) o.material = m;
    s.worn.length = 0;
    this.skiff.root.add(s.hull.group);
    s.hull.group.visible = false;
    s.hull = null;
  }
  /** Trades ships, or the skin of the one being flown: `fly` puts the player in the new one while every hull is back where it belongs. */
  trade(ship: ChassisId, fly: () => void, skins: SkinLocker, won: Progress) {
    for (const s of this.stands) this.clear(s);
    fly();
    this.flying = ship;
    this.line(skins, won);
  }

  /* ---------- while you are there ---------- */
  /** The ship you have just flown into, if any. Where the one you are in belongs counts as well: that changes its skin. */
  boarding(p: THREE.Vector3): ChassisId | null {
    if (this.spent && this.spent.at.distanceToSquared(p) > 27 * 27) this.spent = null;
    if (this.calm > 0) return null;
    const met = this.stands.find(s => s !== this.spent && s.won && s.up === 1 && Math.hypot((p.x - s.at.x) / REACH, (p.y - s.at.y) / REACH_UP, (p.z - s.at.z) / REACH) < 1);
    if (!met) return null;
    this.spent = met;
    this.calm = 1.2;
    return met.ship;
  }
  /** Checks the portals against a move: its level as you pass through an open one. A shut one, and one still to burst open, is as solid as it looks:
      it reports how far in you are, for the game to push you out. */
  cross(p: THREE.Vector3, out: THREE.Vector3): { enter: LevelId } | { deep: number; first: boolean; at: Door['id'] } | null {
    if (this.on && this.haunted && this.stray.crack.through(p)) return { enter: 'foxwood' };
    for (const d of this.doors) {
      if (d === this.doors[0] && (this.sealed || this.rising)) continue; // in a run it is only a gate, and nobody goes back through it by accident
      const dx = p.x - d.at.x,
        dz = p.z - d.at.z,
        side = dx * d.nx + dz * d.nz,
        lined = Math.abs(side) < 9 && Math.hypot(dx * d.nz - dz * d.nx, p.y - d.at.y) < PANE * d.size,
        was = d.side;
      d.side = lined ? side || 0.01 : 0;
      if (!lined) continue;
      if (d.sheet.open) {
        if (was && Math.sign(was) !== Math.sign(side)) return { enter: d.id as LevelId };
      } else if (Math.abs(side) < 2 || (was && Math.sign(was) !== Math.sign(side))) {
        const k = Math.sign(was || side);
        d.side = k * 2;
        out.set(d.nx * k, 0, d.nz * k);
        const first = d.knock > 2;
        if (first) this.portals.strike(d.sheet, p);
        d.knock = 0;
        return { deep: 2 - side * k, first, at: d.id };
      }
    }
    return null;
  }
  /** Where you come out of a world's portal, on your way home, and which way you look. None for a level that has no portal. */
  outOf(id: LevelId) {
    if (id === 'foxwood') return { x: CRACK.x, y: CRACK.y + 11, z: CRACK.z + 32, yaw: Math.PI, pitch: 0 }; // over the stones in front of it
    const d = this.doors.find(q => q.id === id);
    return d ? { x: d.x + d.nx * 30 * d.size, y: d.y, z: d.z + d.nz * 30 * d.size, yaw: Math.atan2(-d.nx, -d.nz), pitch: 0 } : null;
  }
  /** Which view hangs in the way to a level. */
  vista(id: LevelId): Vista {
    return this.doors.find(d => d.id === id)?.sheet.vista ?? 'wood';
  }
  /** Whether something to pick up or blow up here has no place at home: only what is by the gongs is there to practise with, and nothing sits in the
      mouth of a portal or by the fox. */
  idle(p: THREE.Vector3) {
    return !this.gongs.some(g => g.from.distanceTo(p) < 60) || this.stray.near(p) || this.doors.some(d => Math.hypot(p.x - d.x, p.z - d.z) < 50 * d.size && Math.abs(p.y - d.y) < 18 * d.size);
  }
  /** What is close ahead of you, for the line at the top of the screen. */
  sign(p: THREE.Vector3, look: THREE.Vector3): HomeSign {
    let best: HomeSign = null,
      near = 1e9;
    const ask = (at: THREE.Vector3, up: number, reach: number, what: NonNullable<HomeSign>) => {
      const dx = at.x - p.x,
        dy = at.y + up - p.y,
        dz = at.z - p.z,
        d = Math.hypot(dx, dy, dz);
      if (d < reach && d < near && dx * look.x + dy * look.y + dz * look.z > d * 0.86) {
        near = d;
        best = what;
      }
    };
    // of the ships it is the first one you would fly into as you are going, or else the one you would miss by least
    this.aimed = null;
    let least = 18;
    for (const s of this.stands) {
      if (s.secret || s.up < 1) continue;
      const d = s.at.distanceTo(p),
        on = (s.at.x - p.x) * look.x + (s.at.y - p.y) * look.y + (s.at.z - p.z) * look.z,
        miss = Math.sqrt(Math.max(0, d * d - on * on)),
        off = miss < REACH ? d / 1000 : miss;
      if (d > 55 || on < d * 0.86 || off >= least) continue;
      least = off;
      this.aimed = s;
    }
    if (this.aimed) return { ship: this.aimed.ship, won: this.aimed.won, own: this.aimed.ship === this.flying };
    if (!this.rising) {
      ask(this.hearth, 0, 60, { forge: true });
      ask(this.primer.at, this.primer.heart - this.primer.at.y, 80, { primer: true });
    }
    for (const d of this.doors) if (!this.rising) ask(d.at, 0, 90, { door: d.id, open: d.sheet.open });
    return best;
  }
  /** The Dragon's light goes into a ring, and runs out over the sheet in it. */
  lit(i: number) {
    const d = this.doors[i];
    if (!this.root.visible || !d) return;
    this.portals.strike(d.sheet, _lit.set(d.x + rand(-5, 5) * d.size, d.y + rand(-5, 5) * d.size, d.z), 1);
  }
  /** Wings beat past the gongs. True once any has rung. */
  chime(p: THREE.Vector3) {
    let rang = false;
    for (const g of this.gongs) {
      if (!g.alive || g.pos.distanceTo(p) > 48 + g.size * 8) continue;
      g.spin += 7 / g.size;
      g.hit = 1;
      this.audio.gong(g.pos.x, g.pos.z, g.size, 1);
      rang = true;
    }
    return rang;
  }
  /** A gong takes a hit from the way `d` points. Returns true when that breaks it. */
  strike(c: Gong, dmg: number, d: THREE.Vector3) {
    const g = this.gongs.find(q => q === c);
    if (!g?.alive) return false;
    g.hp -= dmg;
    g.hit = 1;
    g.spin += (Math.sign(d.x * Math.sin(g.prop.rotation.y) + d.z * Math.cos(g.prop.rotation.y)) || 1) * -Math.min(9, 4 + dmg) / g.size;
    const { x, y, z } = g.pos;
    this.audio.gong(x, z, g.size, clamp(g.hp / g.full, 0, 1));
    if (g.hp > 0) return false;
    // it goes to pieces the way it is made: bronze flies on, the hoop drops
    g.alive = false;
    g.gone = 0;
    for (let i = 0; i < 26; i++) {
      const a = rand(TAU),
        r = g.size * rand(0.6, 2.5),
        bronze = i % 2;
      this.fx.shard(x + Math.cos(a) * r, y + Math.sin(a) * r, z, Math.cos(a) * rand(4, 12) + d.x * bronze * 16, Math.sin(a) * rand(4, 12) + 3, rand(-3, 3) + d.z * bronze * 16, rand(0.7, 1.3), rand(0.25, 0.6) * g.size, bronze ? 1.5 : 0.5, bronze ? 0.85 : 0.45, bronze ? 0.3 : 0.42);
    }
    for (const k of [1, 1.7]) this.fx.shock(x, y, z, 7 * g.size * k, 0.35 * k, 1.9, 1.15, 0.4, false);
    return true;
  }
  private hang(g: Hung) {
    g.alive = true;
    g.hp = g.full;
    g.hit = g.tilt = g.spin = 0;
    g.pos.copy(g.from);
  }
  update(dt: number, ship: THREE.Vector3) {
    if (this.seen || this.sealed) return this.rings(dt, ship);
    if (!this.on) return;
    const t = TIME.value;
    for (const g of this.gongs) {
      if (!g.alive && (g.gone += dt) > BACK) {
        this.hang(g);
        this.fx.shock(g.pos.x, g.pos.y, g.pos.z, 5 * g.size, 0.4, 1.4, 0.9, 0.35, false);
      }
      g.prop.visible = g.alive;
      if (!g.alive) continue;
      g.pos.set(g.from.x + Math.sin(t * 0.8) * g.sway, g.from.y + Math.sin(t * 1.1 + g.from.x) * (g.bob || 0.35), g.from.z);
      // it swings when it is struck and settles again
      g.spin += (-g.tilt * 42 - g.spin * 2.1) * dt;
      g.tilt = clamp(g.tilt + g.spin * dt, -1, 1);
      g.hit = damp(g.hit, 0, 6, dt);
      g.prop.position.copy(g.pos);
      g.prop.rotation.set(g.tilt, Math.atan2(ship.x - g.pos.x, ship.z - g.pos.z), 0); // always turned to face you
      g.prop.scale.setScalar(g.size);
      g.prop.tint.setRGB(1 + g.hit * 1.6, 1 + g.hit * 1.1, 1 + g.hit * 0.5);
    }
    this.calm -= dt;
    this.still.t = t;
    this.still.dt = dt;
    for (const s of this.stands) {
      const [r, g, b] = CHASSIS_CONFIGS[s.ship].glow,
        far = s.at.distanceTo(ship),
        k = s.won ? (s === this.aimed ? 1.7 : 0.75) * (0.85 + 0.15 * Math.sin(t * 2.4)) : 0.1;
      if (s.won) s.rim.tint.setRGB(r * k, g * k, b * k);
      else s.rim.tint.setRGB(0.12, 0.11, 0.14); // its light would tell too
      if (s.spirit.visible) {
        const a = t * 1.1 + s.at.y,
          { x, y, z } = s.at;
        s.spirit.position.set(x + Math.cos(a) * 8, y + 0.6 + Math.sin(a * 2) * 1.1, z + Math.sin(a) * 8);
        if (far < 160 && Math.random() < dt * 16) this.fx.spark(s.spirit.position.x, s.spirit.position.y, s.spirit.position.z, rand(-0.6, 0.6), rand(-0.6, 0.6), rand(-0.6, 0.6), rand(0.5, 1), rand(0.1, 0.2), r * 1.6, g * 1.6, b * 1.6, 0, 0);
      }
      s.seat.rotation.y += dt * 0.35;
      s.seat.position.y = s.stood ? STOOD.up : Math.sin(t * 1.3 + s.at.x) * 0.14;
      if (!s.hull) continue;
      s.hull.flex(this.still);
    }
    this.slabs.forEach((g, i) => {
      const a = (i - 1) * 0.62;
      g.position.set(Math.sin(a) * 4.6, 5.4 + Math.sin(t * 1.1 + i * 1.9) * 0.22, Math.cos(a) * 1.6 - 2.2);
      g.rotation.y = -a * 0.5 + Math.sin(t * 0.7 + i) * 0.12;
    });
    // the fire: sparks climb out of the bowl past the tablets
    if (this.hot && Math.random() < dt * 34 && this.hearth.distanceToSquared(ship) < 200 * 200)
      this.fx.spark(this.hearth.x + rand(-2.3, 2.3), this.hearth.y - 4.6, this.hearth.z + rand(-2.3, 2.3), rand(-1, 1), rand(4, 10), rand(-1, 1), rand(0.6, 1.3), rand(0.1, 0.24), 3.4, rand(1, 1.9), 0.35, -2, 0.8);
    this.primer.update(dt, ship);
    this.stray.update(dt, ship, this.haunted);
    for (const d of this.doors) d.knock += dt;
    this.rings(dt, ship);
  }
  private rings(dt: number, ship: THREE.Vector3) {
    this.seals.update(dt);
    this.growth.update(dt, ship);
    for (const d of this.doors) {
      if (!d.open || d.sheet.open) continue;
      // about to burst: light flickers through between the plates, ever harder
      if (Math.random() < this.seals.strain(d.seal) * dt * 14) this.portals.strike(d.sheet, _lit.set(d.x, d.y, d.z), 0.5 + this.seals.strain(d.seal));
      d.sheet.open = d.seal.open;
    }
    this.glimmer();
    this.portals.update(dt, ship);
  }
}
