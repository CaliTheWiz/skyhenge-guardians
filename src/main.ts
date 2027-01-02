/* SKYHENGE GUARDIANS / main.ts
   GameManager runs the rules, input, HUD and loop. CameraRig owns the lens. */
import './carry';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Finish, Glow, SunShafts } from './post';
import { SIGHT, lookFrom } from './sight';
import { paintAhead } from './hulls';
import { DEEP, HEAT, SUN, VEIL } from './textures';
import { Afar } from './afar';
import { Planet } from './planet';
import {
  CAMERA,
  BOSS,
  NICK,
  CFG,
  CHASSIS_CONFIGS,
  FACE,
  FLIGHT,
  INPUT_BUFFER,
  LOOK,
  LOOP,
  MAX_DT,
  GRAPHICS,
  SETTINGS,
  STEP,
  TOUCH,
  TAU,
  clamp,
  damp,
  harder,
  lerp,
  noise2,
  rand,
  smooth,
  spring,
  wrapAngle,
  wider,
  len,
} from './config';
import { getEl, getSvg } from './dom';
import { turnBy } from './loop';
import { Mist } from './mist';
import { GL_NOISE, TIME, shieldGeometry } from './textures';
import { AudioEngine, type Bus } from './audio';
import { PropBatch, disposeObject, Hazards, VFXPool, WorldBuilder, _v1, _v2, _v3 } from './world';
import { CrystalField, EnergyShield, PlayerSkiff, SentinelSquad } from './entities';
import { ForgeScreen } from './forge';
import { Home } from './home';
import { Homeward } from './homeward';
import { glyphOf } from './glyphs';
import { FLARE } from './quills';
import type { Win } from './glyphs';
import { AGAIN, BERTH, CANYON, CRYSTALS, DRAFT, LAPS, MOUTH, PORCH, POSTS, REVEAL, START_Z, riverA } from './layout';
import { SkyDragon } from './keeper';
import { Menu, placeOf } from './menu';
import { LOADS, READY } from './lands';
import { FIRST, Progress, WAY, furthest } from './progress';
import type { Entry, Land, Maker } from './lands';
import type { Prelude } from './prelude';
import type { TrackId } from './tracks';
import { Runes } from './runes';
import { EACH, EACH_BOSS, PAY, POWERS, Workshop } from './upgrades';
import type { UpgradeId } from './upgrades';
import { boss as grand } from './gloom';
import { HOW, Ways } from './ways';
import { SkinLocker, oldWinners } from './skins';
import { Turntable } from './turntable';
import { VoidTitan } from './warden';
import { BOMBS, BombBay, seamStep } from './ordnance';
import { FoePack } from './foes';
import type { BlackHole, LittleSun } from './heavens';
import type { Foe } from './foes';
import type { Plume } from './elements';
import type { Vent } from './vents';
import { canSave, keepPlace, keepRun, keepShip, keepTunnel, knowsStory, knowsTunnel, load, save, saveCard, saveSlot, resting, savedPlace, savedRun, useSlot, wasOne } from './saves';
import { Cuts } from './cuts';
import { Dawn } from './dawn';
import { STATE, StateMachine, VIEW } from './state';
import { Passage } from './passage';
import { Readying } from './readying';
import { Works } from './making';
import type { Exit } from './homeward';
import type { Vista } from './vistas';
import { PadController } from './pad';
import { TOUCH_DEVICE, TouchController } from './touch';
import type { Look, Setting } from './config';
import { LOCK } from './config';
import { LEAP, blastOf, caught, cutPlane, inCut, leaps } from './caught';
import { HELMS, Helm } from './helm';
import type { HelmKind } from './helm';
import type {
  FlightInput,
  FoxMark,
  SandMark,
  GameState,
  Outcome,
  ChassisId,
  Hoop,
  SpringState,
  Soul,
  PlasmaOrb,
  EnergyRing,
  LaserGate,
  Barrel,
  Gong,
  Missile,
  Shell,
  Bomb,
  Charge,
  BossPart,
  Skin,
  LandSave,
  RunSave,
  SaveSlot,
  Stage,
  Crystal,
  TitanNode,
  Target,
  Waterfall,
  TitanPhase,
  RigAxis,
  FindId,
  LevelId,
} from './types';
import type { SentinelDrone } from './entities';
import type { BoltPool, SoulPool } from './world';

declare global {
  interface Window {
    /** Test handle. Only builds for tests and for trying something out set it. */
    game?: GameManager;
  }
}
const DEBUG = import.meta.env.MODE === 'test' && location.hash === '#debug';
/** For tests that don't look at the picture: it is drawn small, and nothing is drawn ahead of time. See docs/testing.md. */
const ROUGH = DEBUG && location.search === '?rough';
/** True while the player is typing, so letters in a name never reach the game. */
const title = (id: string) => id[0].toUpperCase() + id.slice(1);
const typing = (e: Event) => e.target instanceof HTMLInputElement && e.target.type !== 'range';
const UPWARD = new THREE.Vector3(0, 1, 0);
const _danger = { tti: 0, win: 0 };
const _aim = new THREE.Vector3(), // scratch for aim(), shoot() and bomb(), whose helpers lean on _v1 and _v2
  _nose = new THREE.Vector3();
/** How many speed rings climb round the volcano. */
const CLIMB = LAPS.filter(l => !l.loop).reduce((n, l) => n + l.at.length, 0);
/** Milliseconds of building in each picture of the passage. The rest of the picture's time is for drawing it. */
const SLICE = 8;
/** What is left of the light as the eclipse closes, out of which Skyhenge begins again. */
const DUSK = [0.02, 0.01, 0.05] as const;
/** The light at the far end of the passage to each world, which that world then comes out of. */
const PALE: Record<Vista, readonly [r: number, g: number, b: number]> = { sand: [0.99, 0.87, 0.66], star: [0.8, 0.78, 0.98], ice: [0.82, 0.94, 0.99], wild: [0.86, 0.96, 0.78], storm: [0.8, 0.88, 0.96], end: [0.88, 0.74, 0.98], wood: [0.95, 0.8, 0.9], home: [0.99, 0.86, 0.78] };
/** The ring that leads home: ahead of where a run of Skyhenge begins and a little to the left, so that an upright phone shows it too, on a rock that stands in the lava, and clear of the way round the speed rings. */
const LEAVE: readonly Exit[] = [{ x: -56, y: -92, z: 136, yaw: 0.4, bed: { soil: 0x8a6a72, small: true } }];
const PLAN = TOUCH_DEVICE ? GRAPHICS.phone : GRAPHICS.desk;
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* =====================================================================
   CAMERA RIG
   Where you look is yours alone: the mouse or thumb turns the view at
   once and nothing else ever does, but for the roll the right way up
   after a loop, which turns it about the crosshair. Everything around it (arm, sway, lens)
   is a critically damped spring, so it has weight but can never wobble.
   ===================================================================== */
/** Smooth noise between -1 and 1, one independent track per axis. */
const wobble = (t: number, i: number) => noise2(t + i * 31.7, i * 9.1) * 2 - 1;
/** How far from the ship the launch swoops in from. */
const LAUNCH_R = 12.5;
export class CameraRig {
  cam: THREE.PerspectiveCamera;
  game: GameManager;
  s: Record<RigAxis, SpringState>;
  eye: THREE.Vector3;
  look: THREE.Vector3;
  /** How far the Dragon's body has pushed the lens aside. */
  readonly shove = new THREE.Vector3();
  /** Over the shoulder, 0 to 1: up, back and to one side, so that what leaves the nose is seen from beside it and not from right behind. */
  perch = 0;
  private perched = 0;
  /** How much of its arm the camera had last frame, 1 being all of it. */
  private drawn = 1;
  /** Metres an upside-down lens is lifted off the ground. */
  private squeeze = 0;
  trauma: number;
  kick: number;
  clock: number;
  blend: number;
  /** How wide the opening's own view is, in degrees. */
  private own = 0;
  endT: number;
  titleAng: number;
  /** How far off the launch swoops in from. */
  /** Where the title screen has room for the ship: the middle of it, how far off the lens stands, and half its size in pixels. */
  stage: { x: number; y: number; R: number; w: number; h: number };
  uprightFov: number;
  snap: boolean;
  dt = 0;
  /** Where the player is looking, in radians. */
  yaw = 0;
  pitch: number = LOOK.start;
  over = 0;
  slip = 0;
  /** How far it was turned sideways and up or down this frame, the seconds since that was last worth the name, and the roll the right way up. */
  private panned = 0;
  private tipped = 0;
  private rest = 0;
  private readonly roll: SpringState = { x: 0, v: 0 };
  /** The same as a unit vector. */
  readonly aim = new THREE.Vector3(0, 0, -1);

  constructor(camera: THREE.PerspectiveCamera, game: GameManager) {
    this.cam = camera;
    this.game = game;
    const s = () => ({ x: 0, v: 0 });
    this.s = {
      y: s(),
      arm: { x: CAMERA.arm, v: 0 },
      lag: s(),
      lead: s(),
      dip: s(),
      roll: s(),
      fov: { x: CAMERA.fov, v: 0 },
    };
    this.eye = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.trauma = 0;
    this.kick = 0;
    this.clock = 0;
    this.blend = 1;
    this.endT = 0;
    this.titleAng = 0.6;
    this.stage = { x: 0.5, y: 0.5, R: 13.2, w: 400, h: 200 };
    this.uprightFov = 0;
    this.snap = true;
  }
  shake(k: number) {
    this.trauma = Math.min(1, k + this.trauma);
  }
  /** A shake that lasts, told every frame. `shake` adds up, so calling that every frame ends at full strength within a second. */
  hold(k: number) {
    this.trauma = Math.max(this.trauma, k);
  }
  punch(deg: number) {
    this.kick = Math.max(this.kick, deg);
  }
  reset() {
    this.trauma = this.kick = this.perch = 0;
    this.shove.set(0, 0, 0);
    this.endT = 0;
    this.snap = true;
    this.yaw = 0;
    this.pitch = LOOK.start;
    this.upright();
  }
  /** The right way up at once, for when the view is put somewhere new. */
  upright() {
    this.over = this.slip = this.panned = this.tipped = this.rest = this.roll.v = 0;
  }
  /** Seconds since the player last turned the view, and how far they have turned it altogether, in radians. */
  still = 0;
  turned = 0;
  /** Turns the view, in radians: right and up are positive. */
  gaze(right: number, up: number) {
    if (Math.abs(right) + Math.abs(up) > 1e-4) this.still = 0;
    this.panned += Math.abs(right);
    this.tipped += Math.abs(up);
    this.turned += Math.abs(right) + Math.abs(up);
    turnBy(this, right, up);
  }
  /** Once a frame: a view that was left upside down, or tipped, rolls the right way up about the crosshair, so the aim stays where it is.
      Never while the player is pulling it round, which would bend the turn away from where the thumb pushes. Only a turn to the side
      loses a small tilt as it goes, or somebody who never lets go would never have a level horizon again. */
  level(dt: number) {
    const turned = this.panned + this.tipped,
      sideways = turned ? this.panned / turned : 0;
    this.rest = turned > LOOP.still * dt ? 0 : this.rest + dt;
    this.panned = this.tipped = 0;
    if (!this.over) return;
    const cp = Math.cos(this.pitch),
      tilt = Math.abs(this.over),
      o = this.roll;
    if (!this.rest) {
      o.v = 0;
      this.over *= Math.exp(-LOOP.ease * smooth(LOOP.tilt[1], LOOP.tilt[0], tilt) * smooth(0.6, 0.9, sideways) * cp * dt);
      return;
    }
    if (!o.v && this.rest < lerp(LOOP.rest[0], LOOP.rest[1], tilt / Math.PI)) return;
    o.x = this.over;
    this.over = spring(o, 0, LOOP.roll * smooth(0.1, 0.4, cp), dt); // pointing straight up there is no right way up
    if (Math.abs(o.x) < 4e-3 && Math.abs(o.v) < 0.04) this.over = o.v = 0;
  }
  /** What counts as level here, if that is not simply up. */
  get tilt() {
    const { deep } = this.game.world;
    return deep?.on ? deep.orbit.tilt : null;
  }
  /** A way in the world, as it is told from what counts as level here. */
  flat(v: THREE.Vector3) {
    return this.tilt ? v.applyQuaternion(this.game.world.deep!.orbit.back) : v;
  }
  /** How far a point is to the left of where the view is level, and how far up, in radians. */
  angles(at: THREE.Vector3) {
    this.flat(_v1.subVectors(at, this.eye));
    return { yaw: Math.atan2(-_v1.x, -_v1.z), pitch: Math.atan2(_v1.y, len(_v1.x, _v1.z)) };
  }
  /** Refreshes `aim` from the view angles. */
  sight() {
    const cp = Math.cos(this.pitch);
    this.aim.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    return this.tilt ? this.aim.applyQuaternion(this.tilt) : this.aim;
  }

  /** One spring step, or a jump straight to the target after a cut. */
  ease(o: SpringState, to: number, w: number) {
    if (this.snap) {
      o.x = to;
      o.v = 0;
      return to;
    }
    return spring(o, to, w, this.dt);
  }
  /** Chase, title orbit and finale framing. `rdt` is real time, `sdt` simulated time, so hitstop freezes the arm but not the shake. */
  chase(rdt: number, sdt: number) {
    const g = this.game,
      k = g.skiff,
      C = CAMERA,
      s = this.s,
      P = this.eye,
      L = this.look,
      // the Needle darts about its station, and the lens stays nearer the station than the ship, so the darts show
      // and the Halo sinks and rises as it swings: the lens goes with nearly all of that, or its hull hides behind the gauges
      p =
        k.st.trait === 'station'
          ? _station.copy(k.view).addScaledVector(k.lead, -FLIGHT.seen)
          : k.st.trait === 'flywheel'
            ? _station.copy(k.view).setY(k.view.y + k.dipAt * FLIGHT.dipSeen)
            : k.view;
    this.clock += rdt;
    this.dt = sdt;
    const speed = Math.max(0, k.fwd),
      low = smooth(14, 4, p.y - k.g);
    this.ease(s.roll, k.roll * C.rollShare, C.rollW);
    this.ease(s.lag, clamp(k.accel * C.lag, C.lagMin, C.lagMax), C.lagW); // boost lag: thrust stretches the arm, braking squeezes it
    this.ease(s.arm, C.arm + k.boostVis * C.armBoost + k.driftVis * C.armDrift, C.armW);
    const slip = k.st.trait === 'glide' ? FLIGHT.slip : k.st.trait === 'flywheel' ? FLIGHT.sweep : 1; // the Shadow's long slides show, and the Halo's swings
    this.ease(s.lead, clamp(k.side * C.sway * slip, -C.swayMax * slip, C.swayMax * slip), C.swayW); // the skiff leads a strafe or climb and the lens catches up
    this.ease(s.y, clamp(k.rise * C.sway, -C.swayMax * 0.7, C.swayMax * 0.7), C.swayW);
    this.ease(s.dip, smooth(C.dipFrom, C.dipTo, speed) * low * C.dip, C.dipW); // ground rush: fast and low pulls the lens toward the deck
    const F = this.sight(),
      S = Math.sin(this.yaw),
      Z = Math.cos(this.yaw),
      over = (this.perched = this.snap ? this.perch : damp(this.perched, this.perch, 4.5, sdt)),
      tall = smooth(1.5, 0.7, g.W / g.H), // an upright screen has room over the ship, and one on its side has room beside it
      arm = s.arm.x + s.lag.x + over * C.perchBack,
      up = C.height - s.dip.x + k.boostVis * 0.3 - s.y.x + over * lerp(C.perchUp[0], C.perchUp[1], tall),
      cp = Math.cos(this.pitch),
      co = Math.cos(this.over),
      so = Math.sin(this.over),
      lead = s.lead.x + over * lerp(C.perchAside[0], C.perchAside[1], tall),
      aside = lead * co + up * so;
    let rise = up * co - lead * so; // above the ship and to the side of it in the picture, which may be upside down
    const { tilt } = this;
    const W = g.world;
    // over the ground an upside-down lens would be under it, and is drawn up level with the ship instead
    let short = 0;
    if (!tilt && co < 0 && cp > 0.15 && rise < 0) {
      const under = Math.max(k.g, W.ground(p.x - F.x * arm, p.z - F.z * arm, p.y));
      short = clamp((under + 2.2 - (p.y - F.y * arm + cp * rise)) / cp, 0, 2 - rise);
    }
    this.squeeze = this.snap ? short : damp(this.squeeze, short, 14, sdt);
    rise += this.squeeze;
    // the arm shortens rather than let the lens sink into rock
    const under = !!W.warren?.has(p.x, p.y, p.z),
      deep = !!g.land?.lens || under;
    let reach = 1;
    for (; reach > 0.3; reach -= deep ? 0.04 : 0.1) {
      const a = arm * reach;
      P.set(p.x - F.x * a + S * F.y * rise - Z * aside, p.y - F.y * a + cp * rise, p.z - F.z * a + Z * F.y * rise + S * aside);
      if (tilt) {
        const y = Math.sin(this.pitch); // the same place behind the ship, turned to what is level here
        P.set(S * y * rise - Z * aside, cp * rise, Z * y * rise + S * aside).applyQuaternion(tilt).addScaledVector(F, -a).add(p);
      }
      // over a dune the lens is lifted, further down, and need not come closer as well
      if (!W.solid(P.x, Math.max(P.y - 0.6, deep ? W.ground(P.x, P.z, p.y) + 0.9 : -1e9), P.z) && P.y < W.roof(P.x, P.z, p.y) - 0.7) break;
    }
    // past a rock it goes back out slowly: it comes by many of them there, and would jump at each
    if (deep && !this.snap) {
      const to = clamp(reach, this.drawn - 4 * sdt, this.drawn + 0.9 * sdt);
      P.addScaledVector(F, arm * (reach - to));
      reach = to;
    }
    this.drawn = reach;
    const floor = W.ground(P.x, P.z, p.y) + 1.5;
    if (P.y < floor) P.y = floor;
    // and stays outside the Dragon: moved over quickly, but never in one jump
    const out = _v1.copy(P);
    g.keeper.body.clear(out);
    this.shove.lerp(out.sub(P), 1 - Math.exp(-16 * sdt));
    P.add(this.shove);
    if (P.y < floor) P.y = floor;
    g.land?.lens?.(P);
    L.copy(P).addScaledVector(F, 30); // the crosshair is always dead ahead of the lens
    this.snap = false;
    const orbit = this.orbit(rdt, P, L);
    this.apply(rdt, orbit, speed);
  }
  /** Blends toward the orbiting views used by the title, the launch swoop and the finale. Returns how much orbit is in the mix. */
  orbit(rdt: number, P: THREE.Vector3, L: THREE.Vector3) {
    const g = this.game,
      p = g.skiff.view,
      t = this.clock;
    let o = 0,
      ang = 0,
      R = 13,
      up = 3;
    if (g.phase === STATE.TITLE) {
      o = 1;
      R = g.stand.room(this.stage, g.H);
      // the ship is berthed askew, so that it shows its side while the volcano stays behind it. A narrow screen sways less, or it would lose it
      ang = this.titleAng = BERTH.sway * lerp(0.6, 1, smooth(0.6, 1.4, g.W / g.H)) * Math.sin(t * 0.16);
      up = 2.3 + Math.sin(t * 0.21) * 0.6;
    } else if (g.below) {
      const own = g.prelude?.on ? g.prelude.lens(P, L, g.W / g.H) : g.tunnel.vault.lens(P, L, g.W / g.H);
      this.own = own?.fov ?? 0;
      return own?.left ?? 0;
    } else if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + rdt / 0.85);
      o = 1 - smooth(0, 1, this.blend);
      ang = this.titleAng;
      R = LAUNCH_R;
      up = 2.1;
    } else if (g.phase === STATE.FINALE) {
      this.endT += rdt;
      o = smooth(0, 1.2, this.endT);
      const h = g.fallen,
        q = smooth(3.0, 4.6, this.endT);
      ang = Math.atan2(p.x - h.x, p.z - h.z) + 0.42 - this.endT * 0.1;
      R = lerp(17, 14, q);
      up = lerp(1.4, 2.6, q);
    }
    if (!o) return 0;
    _v1.set(p.x + Math.sin(ang) * R, p.y + up, p.z + Math.cos(ang) * R);
    _v1.y = Math.max(_v1.y, g.world.ground(_v1.x, _v1.z, p.y + 3) + 1.4);
    P.lerp(_v1, o);
    _v2.set(p.x, p.y + 1.6, p.z);
    if (g.phase === STATE.TITLE) {
      _v2.y -= 1.2; // the skiff itself, not the space above it
    }
    L.lerp(_v2, o);
    if (g.phase === STATE.FINALE) {
      const q = 1 - smooth(3.0, 4.6, this.endT);
      L.lerp(_v2.copy(g.fallen).lerp(p, 0.34), q * o);
    }
    return o;
  }
  apply(rdt: number, orbit: number, speed: number) {
    const g = this.game,
      k = g.skiff,
      C = CAMERA,
      cam = this.cam,
      P = this.eye,
      L = this.look;
    this.trauma = Math.max(0, this.trauma - rdt * C.shakeDecay);
    const q = this.trauma ** 2 * (CALM ? 0.15 : 1),
      t = performance.now() * 0.024; // squared falloff over smooth noise
    cam.position.copy(P);
    cam.position.x += wobble(t, 1) * q * 0.9;
    cam.position.y += wobble(t, 2) * q * 0.9;
    // near straight up the world's upright says nothing about which way up the picture goes
    const cp = Math.cos(this.pitch);
    if (cp < 0.3 && !orbit) cam.up.set(Math.sin(this.yaw) * Math.sin(this.pitch), cp, Math.cos(this.yaw) * Math.sin(this.pitch));
    else cam.up.set(0, 1, 0);
    if (this.tilt) cam.up.applyQuaternion(this.tilt);
    cam.lookAt(L.x + wobble(t, 3) * q * 1.6, L.y + wobble(t, 4) * q * 1.6, L.z);
    cam.rotateZ((this.s.roll.x + this.over) * (1 - orbit) + wobble(t, 5) * q * 0.07);
    this.kick = damp(this.kick, 0, 5, rdt);
    const wide = C.fov + clamp(speed / k.st.cruise, 0, 1) * C.fovSpeed + k.boostVis * (CALM ? 6 : C.fovBoost) + this.kick,
      chase = Math.max(wide, this.uprightFov + (wide - C.fov) * 0.35), // a phone held upright needs a taller view to see sideways
      title = g.phase === STATE.TITLE || this.blend < 1,
      near = title ? 1 : 0.55;
    if (g.below && orbit) this.s.fov.x = lerp(chase, this.own, orbit); // the opening has a lens of its own
    cam.fov = spring(this.s.fov, g.below && orbit ? this.s.fov.x : lerp(chase, 46, orbit * near), C.fovW, rdt);
    if (title && orbit > 0.001) {
      const s = this.stage;
      cam.setViewOffset(g.W, g.H, (0.5 - s.x) * g.W * orbit, (0.5 - s.y) * g.H * orbit, g.W, g.H); // slides the skiff into the free part of the title screen
    } else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}

/* =====================================================================
   GAME MANAGER
   ===================================================================== */
/** The filled part of a meter. */
function fillOf(id: string): HTMLElement {
  const e = getEl(id).firstElementChild;
  if (!(e instanceof HTMLElement)) throw new Error(`Empty meter #${id}`);
  return e;
}
/** How high the volcano's air rises while the Titan sits over it. */
const TITAN_SEAT = 46;
/** Seconds from a freed world to the moment you fly what it won. */
const NEXT = 1.4;
/** Seconds you see of the canyon when the tutorial was played again, before it goes back. */
const SPLIT_FOR = 0.75, // seconds the picture stays cut in two
  DRILL_END = 3.6;
/** The crystal whose sentinel is the one to practise on at home (flock.ts). */
const SPAR = 5;
const _station = new THREE.Vector3(),
  _wing = new THREE.Vector3(); // where along the Needle's wings the next needle leaves from
const _far = new THREE.Vector3(),
  _from = new THREE.Vector3(),
  _dir = new THREE.Vector3();
const isFoe = (c: Target): c is Foe => c.kind === 'flanker' || c.kind === 'turret' || c.kind === 'brute';
/** What has to be broken to win, as opposed to what is only in the way. */
/** The Void Titan's phases in order, for the line under its health bar. */
const TITAN_STEPS: readonly TitanPhase[] = ['anchors', 'climb', 'sky', 'dive', 'deep', 'rise', 'last'];
/** A new lean for the Shard's cut. */
const tilted = () => rand(0.12, 0.34) * (Math.random() < 0.5 ? -1 : 1);
const isGoal = (c: Target) => c.kind === 'seal' || c.kind === 'crystal' || c.kind === 'part' || c.kind === 'node' || c.kind === 'core' || c.kind === 'fox' || c.kind === 'sand';
/** It gets about, so it is shot at where it will be. */
const runs = (c: Target): c is Foe | FoxMark | SandMark => isFoe(c) || c.kind === 'fox' || c.kind === 'sand';
/** Squared hit radius: shields are wider than what they protect. */
const reachOf = (c: Target) =>
  c.kind === 'crystal'
    ? c.sh > 0
      ? 17
      : 9.6
    : c.kind === 'drone'
      ? c.sh > 0
        ? 9
        : 4.6
       : isFoe(c) || c.kind === 'part' || c.kind === 'gong' || c.kind === 'seal' || c.kind === 'fox' || c.kind === 'sand'
        ? c.r2
        : c.r2[c.sh > 0 ? 0 : 1];
/** How far off it can be aimed at, for the few that say so themselves. */
const farOf = (c: Target) => (c.kind === 'sand' ? (c.far ?? 0) : 0);
const blurActive = () => {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
};
const inside = (e: Event, selector: string) => e.target instanceof Element && e.target.closest(selector) !== null;
/** Replaces the page with a plain explanation when the game can't run. */
const showFail = (text: string) => {
  const e = getEl('fail');
  e.textContent = text;
  e.classList.add('on');
};
type Hud = ReturnType<GameManager['makeHud']>;
export class GameManager {
  canvas: HTMLCanvasElement;
  fsm: StateMachine;
  life: AbortController;
  /** Set once loading is over. */
  primed = false;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rig: CameraRig;
  audio: AudioEngine;
  world: WorldBuilder;
  fx: VFXPool;
  /** Flying through the clouds. */
  mist!: Mist;
  skiff: PlayerSkiff;
  crystals: CrystalField;
  bolts: BoltPool;
  cuts: Cuts;
  souls: SoulPool;
  hazards: Hazards;
  drones: SentinelSquad;
  targets: Target[];
  warden: VoidTitan;
  cue: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  hitstop = 0;
  /** How much of a black hole (x) and a little sun (y) is in view, eased so neither pops as it passes behind rock. */
  readonly seen = new THREE.Vector2();
  hurtFx = 0;
  hud: Hud;
  ship: ChassisId;
  keys: Set<string>;
  inp: FlightInput;
  /** The Plane controls. Off, unless they were chosen. */
  helm: Helm;
  /** What a held bomb is locking on to, how far it has got, 0 to 1, and whether it has: the Plane controls only. */
  readonly quarry: { t: Target | null; k: number; on: boolean; also: Target[] } = { t: null, k: 0, on: false, also: [] };
  mouse: boolean;
  /** Cursor position from the middle of the window, -1 to 1. Steers the view when the browser won't capture the mouse. */
  readonly cursor = { x: 0, y: 0 };
  lookSpeed = 1;
  graphics: Setting = 'auto';
  readonly sight = SIGHT;
  private lockTries = 0;
  freedAt = 0;
  bay: BombBay;
  foes: FoePack;
  keeper: SkyDragon;
  stage: Stage = 'canyon';
  /** Set at every crystal, at each boss and when the clouds open: losing or leaving after that lets you carry on from there. */
  checkpoint: RunSave | null = null;
  /** The same in another world. */
  place: LandSave | null = null;
  /** How far into the lava's heat the ship is: 0 clear of it, 1 where it burns. */
  lavaHeat = 0;
  /** The same, eased, with a jump at each burn: what the picture and the sound follow. */
  private heatVis = 0;
  private heatT = 0;
  private burnT = 0;
  private emberT = 0;
  private flameT = 0;
  /** The waterfall and the plume the ship is in now, and how wet the lens is. */
  private under: Waterfall | null = null;
  private inPlume: Plume | null = null;
  private lensWet = 0;
  private lensIn = false;
  private dripT = 0;
  /** What is left of the push the water gave the ship. */
  private press = 0;
  /** Hull the lava has taken this run, and whether it was the lava that took the last of it. */
  lavaToll = 0;
  private lavaLast = false;
  haze = 0;
  /** The sunbeam's heat, and what it is on. */
  heat = 0;
  heatOn: Target | null = null;
  /** Darts stuck in each target. */
  private stings = new WeakMap<Target, number>();
  /** Points of a live wake. */
  private readonly wakes = Array.from({ length: 96 }, () => ({ p: new THREE.Vector3(), life: 0 }));
  private readonly wakeAt = new THREE.Vector3();
  private wakeI = 0;
  private wakeTick = 0;
  /** How fast the enemies' clock runs. */
  tempo = 1;
  lanceK = 0;
  lanceHold = 0;
  /** Seconds until the next free bomb, seconds until another may follow, and charges in store. */
  bombT = 0;
  bombGap = 0;
  charges = 0;
  bombBuffer = 0;
  /** The bomb is being aimed: it goes when the button is let go. */
  bombHeld = false;
  /** How far a held bomb has grown, 0 to 1, and how long the button has been down with a bomb to throw. */
  swell = 0;
  private pressed = 0;
  /** How far off level the Shard's next cut leans. Settled beforehand, so that what is marked is what it hits. */
  slant = tilted();
  /** Seconds until what a freed boss lent can be used again, and what is left of a press on its button. */
  powerT = 0;
  powerBuffer = 0;
  /** What is hitting things right now came out of a bomb. */
  private bombing = false;
  /** Seconds since the dragon in its chains showed itself at the end of the tunnel, or 0. */
  private sighted = 0;
  private readonly wayOn = new THREE.Vector3();
  /** Where the view is swinging to after a double tap or T, the seconds it has left to get there, and what it last turned to. */
  readonly face: { at: THREE.Vector3 | null; t: number; last: THREE.Vector3 | null } = { at: null, t: 0, last: null };
  private windy = false;
  shotDir: THREE.Vector3;
  ripple: { p: THREE.Vector3; t: number; k: number };
  rollBuffer: number;
  acc: number;
  pulse: number;
  touch: TouchController;
  pad: PadController;
  locker!: SkinLocker;
  /** What this save has won. */
  progress!: Progress;
  /** Its runes, and the upgrades they have paid for. */
  shop = new Workshop(saveSlot());
  /** The screen they are spent on, and whether it was opened by flying into the forge at home. */
  forge!: ForgeScreen;
  private flewIn = false;
  /** Runes on their way to the ship, and how many this run has brought in. */
  runes!: Runes;
  /** What the choices at the forge, and what bosses lend, do in flight. */
  ways!: Ways;
  runesRun = 0;
  private runeN = 0;
  menu!: Menu;
  /** Skyhenge won back. */
  home!: Home;
  /** The way from home to another world, and what gets that ready meanwhile. */
  passage!: Passage;
  private readying!: Readying;
  /** The ring that leads home from every world. */
  homeward!: Homeward;
  /** The level being flown, or the last one that was. Every level sets it as it starts. */
  level: LevelId = 'skyhenge';
  /** Set as you fly through an open portal: the level starts once this moment of the game has been worked out. */
  private going: LevelId | 'home' | null = null;
  /** The tutorial is being played again, and this is where it goes back to: home, or the settings. */
  private drill: 'home' | 'settings' | null = null;
  /** The timer that silences the pause screen again after a volume was tried. */
  private quiet = 0;
  /** Seconds since such a one came out into the open. */
  private drillT = 0;
  /** The ship this run won, and whether it beat the level for the first time. */
  private won: ChassisId | null = null;
  /** The run on the end screen was won. */
  triumph = false;
  private first = false;
  /** Turns the ship round on the start menu. */
  stand!: Turntable;
  /** The skin on show in the hangar. A locked one can be looked at but not flown. */
  skinOn: Skin = 'craft';
  /** The fox in its wood, once somebody has been there. */
  /** This run unlocked a skin. */
  private earned = false;
  slow: number;
  ema: number;
  last: number;
  raf = 0;
  gone = false;
  tier = 0;
  composer!: EffectComposer;
  bloom!: Glow;
  grade!: ShaderPass;
  shafts!: SunShafts;
  /** Where the lens pointed last frame, and how long a turn's blur is on this device right now (0 for none). */
  private readonly turnWas = new THREE.Vector3(0, 0, -1);
  private readonly turnAt = new THREE.Vector3();
  private turnBlur = 1;
  W = 0;
  H = 0;
  dirty = false;
  firstSlow = 0;
  locked = false;
  eclipse = 0;
  eclipseTo = 0;
  /** 0 while the sky goes dark because you have flown up to what begins Skyhenge again, and -1 otherwise. */
  private dusk = -1;
  finale = 0;
  elapsed = 0;
  score = 0;
  flowPts = 0;
  flowT = 0;
  flowPeak = 0;
  flowVis = 0;
  streak = 0;
  ringChain = 0;
  ringT = 0;
  ringsHit = 0;
  /** Rings of the climb round the volcano caught in one go, so far. */
  private readonly climbed = new Set<EnergyRing>();
  shots = 0;
  hits = 0;
  scale = 0;
  lock!: Target | null;
  winT = 0;
  missT = 0;
  onTake!: (o: Soul) => void;
  /** When the last one was taken. */
  private tookT = -9;
  wakeT = 0;
  clock = 0;
  shown = 0;

  constructor() {
    const canvas = (this.canvas = getEl<HTMLCanvasElement>('view'));
    this.fsm = new StateMachine(now => this.entered(now));
    this.life = new AbortController(); // every listener hangs off this, so one abort() removes them all
    try {
      const k = localStorage.getItem('skyhenge-graphics');
      this.graphics = SETTINGS.find(v => v === k) ?? 'auto';
    } catch {
      /* storage blocked */
    }
    this.tier = 0;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap; // PCFSoftShadowMap was folded into this type in current three.js; this is the soft filter
    r.toneMapping = THREE.NeutralToneMapping; // keeps colours rich right up to white, where the filmic curve washed them out
    r.toneMappingExposure = 0.94;
    r.info.autoReset = false;
    r.debug.checkShaderErrors = DEBUG; // asking after every shader makes the page wait for each, and the build has nowhere to say what is wrong
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.3, 1800);
    this.rig = new CameraRig(this.camera, this);
    this.audio = new AudioEngine();
    this.world = new WorldBuilder(this.scene);
    this.world.sun.shadow.mapSize.setScalar(this.look.shadow);
    this.world.environment(r);
    this.world.planet = new Planet(GL_NOISE, SUN, ROUGH ? 256 : 2048);
    this.world.afar = new Afar(GL_NOISE, SUN, ROUGH ? 128 : 768);
    this.world.buildRings();
    this.fx = new VFXPool(this.scene, this.world);
    this.mist = new Mist(this.scene);
    const crystalShell = shieldGeometry(5),
      smallShell = shieldGeometry(3);
    const bigShields = EnergyShield.batch(this.scene, crystalShell, CRYSTALS.length + 1),
      smallShields = EnergyShield.batch(this.scene, smallShell, 5 + POSTS.length);
    this.skiff = new PlayerSkiff(this.scene, this.world, this.fx, this.audio, smallShields);
    this.crystals = new CrystalField(this.scene, this.world, this.fx, bigShields);
    this.bolts = this.fx.bolts;
    this.souls = this.fx.souls;
    this.runes = new Runes(this.scene, this.fx);
    this.bay = new BombBay(this.scene, this.world, this.fx, id => this.up(id));
    this.cuts = new Cuts(this.scene, this.bay.salvo);
    this.bay.salvo.calm = CALM;
    this.bay.onAfter = (p, kind) => {
      this.audio.bombAfter(p.x, p.z, kind);
      this.rig.shake(0.16);
    };
    this.bay.salvo.also = r => {
      this.bolts.trails(r, this.acc);
      this.drones.trails(r);
      this.keeper?.trails(r); // these two are set up a little later
      this.foes?.trails(r);
      this.land?.trails?.(r);
    };
    this.hazards = new Hazards(this.scene, this.world, this.fx, this.audio);
    this.drones = new SentinelSquad(this.scene, this.world, this.crystals, this.fx, this.audio, smallShields);
    this.skiff.onScrape = (nx: number, nz: number, speed: number, force: number) => {
      // sparks fan off the contact point while metal grinds on stone
      const s = this.skiff,
        x = s.pos.x - nx * 1.5,
        z = s.pos.z - nz * 1.5;
      this.audio.scrape(speed, force, clamp(-(nx * Math.cos(s.yaw) - nz * Math.sin(s.yaw)), -1, 1) * 0.7);
      this.rig.shake(0.03 + force * 0.05);
      if (Math.random() < 0.75)
        for (let i = 0; i < 3; i++)
          this.fx.spark(
            x,
            s.pos.y + rand(-0.5, 0.4),
            z,
            s.vel.x * rand(0.15, 0.7) + nx * rand(2, 12),
            rand(1, 12),
            s.vel.z * rand(0.15, 0.7) + nz * rand(2, 12),
            rand(0.2, 0.55),
            rand(0.05, 0.11),
            4,
            rand(1.6, 2.7),
            0.7,
            22,
            1,
          );
    };
    this.foes = new FoePack(this.scene, this.world, this.crystals, this.drones, this.fx, this.audio);
    this.skiff.onBulwark = () => this.bulwark();
    this.skiff.onBlink = () => this.blinked();
    if (this.world.airways) {
      this.world.airways.onBlow = v => this.ventBlown(v);
      this.world.airways.onDive = () => this.find('crater');
    }
    if (this.world.chimneys) this.world.chimneys.onBlow = v => this.ventBlown(v);
    this.skiff.onRewind = (path, n) => this.rewound(path, n);
    this.skiff.onSling = () => this.sling();
    this.skiff.onSnap = (k, plunged) => this.snapped(k, plunged);
    this.skiff.onSwirl = () => this.swirled();
    this.skiff.onBolt = back => this.ways.chain.go(back);
    this.skiff.onDart = () => {
      // no shell and no ring. Each of the four vane tips leaves a pinwheel spinning where it was, and a hard dashed line
      // is drawn down the hop at once, so the ship flies along it
      const p = this.skiff.pos,
        d = _v1.copy(this.skiff.vel).normalize(),
        a = this.rig.aim,
        fl = Math.hypot(a.x, a.z) || 1,
        fx = a.x / fl,
        fz = a.z / fl;
      this.audio.hop();
      for (let i = 0; i < 16; i++) {
        const k = 1.5 + i * 1.1;
        this.fx.spark(p.x + d.x * k, p.y + d.y * k, p.z + d.z * k, d.x * 46, d.y * 46, d.z * 46, 0.2 + i * 0.012, 0.3 - i * 0.008, 1.2, 3.4, 0.7, 0, 9);
      }
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const cx = p.x - fz * sx * 2.8 - fx * 1.9,
          cy = p.y + 0.1 + sy * 0.7,
          cz = p.z + fx * sx * 2.8 - fz * 1.9;
        for (let i = 0; i < 9; i++) {
          const t = (i / 9) * TAU,
            c = Math.cos(t),
            n = Math.sin(t);
          this.fx.spark(cx + c * 0.9, cy, cz + n * 0.9, -n * 15 * sx, 0, c * 15 * sx, 0.42, 0.16, 1.2, 3.4, 0.7, 0, 4.5);
        }
      }
    };
    this.keeper = new SkyDragon(this.scene, this.world, this.fx, this.audio, this.drones);
    this.targets = [...this.crystals.list, ...this.drones.list, ...this.foes.list, ...this.keeper.targets];
    this.warden = new VoidTitan(this.scene, this.world, this.fx, this.audio, this.drones, bigShields, smallShields);
    this.targets.push(...this.warden.targets, ...this.tunnel.seals, ...this.world.warren!.seals);
    this.home = new Home(this.scene, this.world, this.fx, this.audio, this.skiff, this.renderer);
    this.warden.dens = this.home.dens;
    this.passage = new Passage(this.scene, this.home.portals.page);
    this.homeward = new Homeward(this.scene, this.home.portals, this.fx, this.audio);
    this.readying = new Readying(this.renderer, this.scene, this.camera);
    this.targets.push(...this.home.gongs, ...this.home.flock.sleepers.map(s => s.mark));
    this.skiff.onBoost = () => {
      const p = this.skiff.pos,
        st = this.skiff.st,
        lit = this.skiff.lit; // the colours of the hull, turn and turn about
      if (st.drive !== 'phase') {
        const v = this.skiff.vel,
          d = _v1.copy(this.rig.aim);
        this.audio.drive(st.drive);
        // each boost starts as a different thing, not the same ring in the ship's colour
        if (st.drive === 'afterburner') {
          // a cone of fire straight out the back
          this.rig.punch(7);
          for (let i = 0; i < 40; i++) {
            const out = rand(16, 60),
              c = lit[i % 2];
            this.fx.spark(p.x - d.x * 2, p.y - d.y * 2, p.z - d.z * 2, -d.x * out + rand(-9, 9) + v.x * 0.5, -d.y * out + rand(-9, 9), -d.z * out + rand(-9, 9) + v.z * 0.5, rand(0.2, 0.5), rand(0.12, 0.3), c.r, c.g, c.b, 0, 2);
          }
        } else if (st.drive === 'ram') {
          // it digs in and throws a bow wave: two walls of dust and grit peeling away behind it, no light at all
          this.rig.shake(0.3);
          const fl = Math.hypot(d.x, d.z) || 1,
            fx = d.x / fl,
            fz = d.z / fl;
          for (let i = 0; i < 14; i++)
            for (const sx of [1, -1]) {
              const back = 1 + i * 0.9,
                out = 2 + i * 0.55;
              this.fx.puff(p.x - fx * back - fz * sx * out, p.y - 1.2, p.z - fz * back + fx * sx * out, -fz * sx * rand(5, 9) - fx * 4 + v.x * 0.4, rand(1, 4), fx * sx * rand(5, 9) - fz * 4 + v.z * 0.4, rand(0.8, 1.4), rand(1.6, 2.4) + i * 0.12, 0.8, 0.66, 0.5);
              if (i % 2 === 0) this.fx.shard(p.x - fx * back - fz * sx * out, p.y - 1, p.z - fz * back + fx * sx * out, -fz * sx * rand(8, 16) - fx * rand(4, 12), rand(5, 11), fx * sx * rand(8, 16) - fz * rand(4, 12), rand(0.5, 0.9), rand(0.25, 0.5), 0.5, 0.42, 0.32);
            }
        } else if (st.drive === 'time') {
          // time slows inside a great sphere, and the air ripples
          this.fx.shock(p.x, p.y, p.z, 44, 0.9, lit[1].r, lit[1].g, lit[1].b, false);
          this.wave(p, 0.9);
        } else if (st.drive === 'plunge') {
          // the way down opens: jagged holes torn in the air one after another, and it drops through all of them
          this.rig.punch(5);
          for (let i = 0; i < 5; i++) this.bay.salvo.tear(_v2.copy(p).addScaledVector(d, 9 + i * 9), d, 5.2 - i * 0.5, i * 0.05, 0.42);
        } else if (st.drive === 'reach') {
          // its reach opens: four short strokes of light out to where it can now dart, left, right, ahead and behind
          const fl = Math.hypot(d.x, d.z) || 1,
            fx = d.x / fl,
            fz = d.z / fl,
            far = FLIGHT.arm * FLIGHT.armBoost;
          for (const [ox, oz] of [[fx, fz], [-fx, -fz], [-fz, fx], [fz, -fx]])
            for (let i = 0; i < 9; i++) {
              const sp = (far * (i + 1)) / 9 / 0.22,
                c = lit[i % 2];
              this.fx.spark(p.x, p.y, p.z, ox * sp + v.x, v.y, oz * sp + v.z, 0.22, 0.12, c.r, c.g, c.b, 0, 4);
            }
        } else {
          // wake: four thin jets, one straight back from each vane tip, and the trail does the rest
          const fl = Math.hypot(d.x, d.z) || 1,
            fx = d.x / fl,
            fz = d.z / fl;
          for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]])
            for (let i = 0; i < 7; i++) {
              const sp = 14 + i * 9,
                c = lit[i % 2];
              this.fx.spark(p.x - fz * sx * 2.8 - fx * 1.9, p.y + 0.1 + sy * 0.45, p.z + fx * sx * 2.8 - fz * 1.9, -d.x * sp, -d.y * sp - 2, -d.z * sp, 0.18 + i * 0.03, 0.1, c.r, c.g, c.b, 0, 3);
            }
        }
        return;
      }
      // phase: it leaves the world, so the light around it falls in to where it was. No shell
      this.audio.phase();
      for (let i = 0; i < 44; i++) {
        const a = rand(TAU),
          u = rand(-1, 1),
          h = Math.sqrt(1 - u * u),
          far = rand(5, 9),
          c = lit[i % 2],
          v = this.skiff.vel;
        this.fx.spark(p.x + Math.cos(a) * h * far, p.y + u * far, p.z + Math.sin(a) * h * far, -Math.cos(a) * h * far * 4 + v.x, -u * far * 4 + v.y, -Math.sin(a) * h * far * 4 + v.z, 0.24, 0.13, c.r, c.g, c.b, 0, 0);
      }
    };
    // timing ring that closes on the skiff as a plasma orb approaches
    this.cue = new THREE.Mesh(
      new THREE.RingGeometry(0.955, 1, 72),
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    this.cue.frustumCulled = false;
    this.cue.renderOrder = 5;
    this.cue.visible = false;
    this.scene.add(this.cue);
    this.skiff.onDamage = (n: number, nx: number, nz: number) => {
      this.rig.shake(0.35 + n * 0.014);
      this.hitstop = CFG.hitstop;
      this.hurtFx = 1;
      this.lavaLast = false;
      this.breakFlow();
      this.audio.thud(clamp(n / 25, 0.2, 1));
      const p = this.skiff.pos;
      this.fx.hit(p.x - nx * 1.6, p.y, p.z - nz * 1.6, nx, nz);
      for (let i = 0; i < 5; i++)
        this.fx.puff(
          p.x - nx,
          p.y,
          p.z - nz,
          nx * rand(4, 12) + rand(-4, 4),
          rand(1, 5),
          nz * rand(4, 12) + rand(-4, 4),
          rand(0.4, 0.8),
          rand(0.5, 1.1),
          0.82,
          0.7,
          0.58,
        );
    };
    this.skiff.onBurst = (k: number) => {
      this.audio.whoosh(k);
      this.rig.shake(0.16 * k);
      this.rig.punch(7 * k + 3);
      const p = this.skiff.pos;
      this.fx.shock(p.x, p.y, p.z, 7 + 6 * k, 0.32, 2.2, 1.5, 0.5, false);
    };
    this.post();
    this.bind();
    this.hud = this.makeHud();
    this.ship = saveCard(saveSlot()).ship ?? 'interceptor';
    this.keys = new Set();
    this.inp = { steer: 0, throttle: 0, lift: 0, yaw: 0, pitch: 0, over: 0, slip: 0, boost: false, fire: false, analog: false, plane: false };
    this.helm = new Helm(this);
    this.bay.ways = this.ways = new Ways(this.scene, this);
    this.mouse = false;
    this.shotDir = new THREE.Vector3();
    this.ripple = { p: new THREE.Vector3(), t: 9, k: 0 };
    this.rollBuffer = 0;
    this.acc = 0;
    this.pulse = 0;
    this.stand = this.skiff.stand = new Turntable(this, getEl('title'), getEl('spinHint'));
    this.reset();
    this.touch = new TouchController(this, {
      layer: getEl('touch'),
      zone: getEl('stickZone'),
      stick: getEl('stick'),
      boost: getEl('btnBoost'),
      aimZone: getEl('aimZone'),
      aim: getEl('aim'),
      fire: getEl('btnFire'),
      bomb: getEl('btnBomb'),
      power: getEl('btnPower'),
      lever: getEl('lever'),
      toggle: getEl('btnTouch'),
    });
    this.pad = new PadController(this);
    this.progress = new Progress(saveSlot());
    this.owed();
    this.locker = new SkinLocker(this.progress.all, wasOne ? oldWinners() : []);
    useSlot(saveSlot()); // from here on, what the old leaderboard says about skins has been counted
    this.forge = new ForgeScreen({ screen: getEl('forge'), name: getEl('forgeName'), runes: getEl('forgeRunes'), list: getEl('forgeList') }, () => this.shop, done => {
      if (!done) return this.audio.empty();
      this.audio.forged();
      this.fit();
      this.hud.arm();
      this.home.carve(this.steps());
    });
    this.menu = new Menu(this);
    this.setGraphics(this.graphics);
    this.setHelm(this.helm.kind);
    this.touchModeChanged();
    this.pick(this.ship, true);
    this.berth();
    this.slow = this.ema = this.last = 0;
    this.frame = this.frame.bind(this);
  }
  /** Builds every shader while the loading screen is up, reporting progress from 0 to 1, then starts the game. The browser
      builds them side by side in the background, so the page never locks up. */
  async prepare(progress: (k: number) => void) {
    const r = this.renderer;
    r.setRenderTarget(this.composer.renderTarget2); // shaders built for the screen itself would all have to be built again for this
    r.compile(this.scene, this.camera);
    this.others();
    const { planet, afar } = this.world;
    planet.compile(r);
    afar.compile(r);
    const list = (r.info.programs ?? []) as unknown as { isReady?: () => boolean }[];
    for (;;) {
      const done = list.filter(p => p.isReady?.() ?? true).length;
      progress(done / Math.max(1, list.length));
      if (done >= list.length) break;
      await pause(40);
    }
    await pause(0);
    while (afar.paint(r)) await pause(0);
    // a save with no home yet has its planet painted while its first run is flown (`furnish`)
    if (new Progress(furthest()).home) while (planet.paint(r)) await pause(0);
    this.warm();
    this.last = performance.now();
    this.primed = true;
    if (!DEBUG) this.raf = requestAnimationFrame(this.frame);
  }

  /** Starts on the shaders that no material in the scene asks for by itself: what things look like to the sun, for their shadows, and the steps between
      the picture and the screen. Left to `warm`, they would be built one after the other with everything waiting. */
  private others() {
    const r = this.renderer,
      sheet = new THREE.PlaneGeometry().deleteAttribute('normal'), // the passes' own has none either, and a shader is built for what is there
      facing = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }, // the sides three.js casts shadows with
      flats = new Map<THREE.Side, THREE.MeshDepthMaterial>(),
      crowd = new THREE.Group(),
      back: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    this.scene.traverse(o => {
      if (!(o instanceof THREE.Mesh) || !o.castShadow || o.customDepthMaterial || Array.isArray(o.material)) return;
      const mesh = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>,
        side = mesh.material.shadowSide ?? facing[mesh.material.side];
      let flat = flats.get(side);
      if (!flat) flats.set(side, (flat = new THREE.MeshDepthMaterial({ side })));
      back.push([mesh, mesh.material]);
      mesh.material = flat;
      crowd.children.push(mesh); // only listed: it stays where it is in the scene
    });
    const { fog } = this.scene;
    this.scene.fog = null; // there is none in a shadow
    r.compile(crowd, this.camera, this.scene);
    this.scene.fog = fog;
    for (const [mesh, was] of back) mesh.material = was;
    crowd.children.length = 0;
    for (const m of [...this.shafts.inks, ...this.bloom.inks]) r.compile(new THREE.Mesh(sheet, m), this.camera);
    r.setRenderTarget(null);
    r.compile(new THREE.Mesh(sheet, this.grade.material), this.camera); // the last step, and the only one that draws on the screen itself
  }

  /* ---- lifecycle ---- */
  /** State of the run itself, ignoring any overlay on top of it. */
  get phase() {
    return this.fsm.phase;
  }
  get state() {
    return this.fsm.now;
  }
  get flying() {
    return this.fsm.flying;
  }
  /** Adds a listener that dies with the game. */
  listenTo<K extends keyof WindowEventMap>(
    on: Window,
    type: K,
    fn: (e: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  listenTo<K extends keyof DocumentEventMap>(
    on: Document,
    type: K,
    fn: (e: DocumentEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  listenTo<K extends keyof HTMLElementEventMap>(
    on: HTMLElement,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions,
  ): void;
  listenTo(on: EventTarget, type: string, fn: (e: Event) => void, options?: AddEventListenerOptions): void;
  listenTo(on: EventTarget, type: string, fn: EventListener, options?: AddEventListenerOptions): void {
    on.addEventListener(type, fn, { ...options, signal: this.life.signal });
  }
  /** The only code that changes what is on screen. Runs on every state change. */
  entered(now: GameState) {
    const view = VIEW[now];
    for (const s of ['title', 'pause', 'summary', 'forge', 'offer']) getEl(s).classList.toggle('on', s === view.screen);
    getEl('hud').classList.toggle('on', view.hud);
    if (this.touch) this.touch.sync();
    getEl('coda').classList.remove('on');
    if (view.screen) this.freeMouse();
    document.body.classList.toggle('flying', view.controls);
    if (!view.controls) getEl('lockHint').classList.remove('on');
    if (now === STATE.PAUSED) this.audio.rest(); // the game stands still, so nothing else would tell the ship to go quiet
    if (view.screen) return;
    blurActive();
    this.canvas.focus({ preventScroll: true });
  }
  /** Gives everything back: listeners, sound, and all GPU memory. Runs when the page is closed for good. */
  destroy() {
    if (this.gone) return;
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.life.abort();
    this.audio.close();
    this.scene.environment = null;
    for (const c of [...this.scene.children]) disposeObject(c);
    PropBatch.all.clear();
    for (const t of this.world.envTargets) t.dispose();
    this.world.lightMap.dispose();
    this.home.portals.dispose();
    for (const p of this.composer.passes) p.dispose();
    this.composer.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    if (!DEBUG) this.renderer.forceContextLoss(); // don't wait for the browser to get around to it
  }

  /** Starts on the shaders of something made after loading, in the background, hidden parts and all. */
  ahead(o: THREE.Object3D) {
    if (!this.primed) return; // it is all still to be built
    const r = this.renderer,
      was = r.getRenderTarget();
    r.setRenderTarget(this.composer.renderTarget2);
    r.compile(o, this.camera, this.scene);
    r.setRenderTarget(was);
  }
  /** Draws every object once, culling off and hidden parts shown, so no shader compiles or buffer uploads happen mid-flight. */
  warm() {
    if (ROUGH) return this.readying.learn();
    const culled: THREE.Object3D[] = [],
      hidden: THREE.Object3D[] = [];
    this.scene.traverse(o => {
      if (o.frustumCulled) {
        culled.push(o);
        o.frustumCulled = false;
      }
      if (!o.visible) {
        hidden.push(o);
        o.visible = true;
      }
    });
    for (const b of PropBatch.all) b.prime();
    this.world.setEclipse(0);
    this.renderer.info.reset();
    this.composer.render(); // not draw(), which would hide the empty batches again
    for (const o of culled) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
    this.world.setEclipse(this.eclipse); // the first menu is already up behind the loading screen, in the light of its save
    this.readying.learn();
  }

  /* ---- rendering ---- */
  post() {
    // the world is drawn with several samples a point, then read as a plain picture. Nothing after that needs samples or depth,
    // and saying so spares a phone from writing out what it would never read again
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: this.look.samples, resolveDepthBuffer: false });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.renderTarget1.samples = 0;
    this.composer.renderTarget1.depthBuffer = false;
    this.composer.addPass(new RenderPass(this.scene, this.camera)); // into renderTarget2
    this.shafts = new SunShafts(TOUCH_DEVICE ? 10 : 18, TOUCH_DEVICE ? 4 : 2.5);
    this.composer.addPass(this.shafts);
    this.bloom = new Glow(this.shafts, 0.3, 0.55, 1.15);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new Finish(this.shafts, this.bloom));
    this.grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uFast: { value: 0 },
        uEcl: { value: 0 },
        uHurt: { value: 0 },
        uHeat: { value: new THREE.Vector2() },
        uVeil: { value: 0 },
        uPale: { value: new THREE.Vector4() },
        uMist: { value: new THREE.Vector2() },
        uAir: { value: new THREE.Vector2() },
        uWet: { value: new THREE.Vector2() },
        uAsp: { value: 1 },
        uRip: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
        uLens: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
        uHaze: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
        uFlaw: { value: new THREE.Vector4(0.5, 0.5, 1, 0) },
        uCuts: { value: new THREE.Vector2() },
        uHot: { value: 0 },
        uPx: { value: new THREE.Vector2(0.001, 0.001) },
        uSharp: { value: 0.5 },
        uTurn: { value: new THREE.Vector2() },
        uKeep: { value: new THREE.Vector2(0.5, 0.42) },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uFast,uHurt,uAsp,uEcl,uVeil,uSharp,uHot;
        uniform vec4 uRip,uLens,uHaze,uFlaw,uPale;
        uniform vec2 uPx,uTurn,uKeep,uHeat,uAir,uWet,uCuts,uMist;
        ${GL_NOISE}
        vec3 drop(vec2 g){ return fract(sin(vec3(dot(g,vec2(127.1,311.7)),dot(g,vec2(269.5,183.3)),dot(g,vec2(419.2,371.9))))*43758.5453); }
        varying vec2 vUv;
        void main(){
          vec2 d=vUv-.5;
          float r=dot(d,d);
          vec2 uv=vUv;
          float pit=0.,bead=0.;
          if(uWet.x>.01){ // the lens went through a waterfall: a film runs down it, then a few drops are left round the edge
            uv.x+=sin(vUv.x*31.+sin(vUv.y*9.+uWet.y*11.)*1.6)*.007*smoothstep(.72,1.,uWet.x);
            vec2 g=vec2(vUv.x*uAsp,vUv.y*.8)*6.;
            g.y+=uWet.y*.35;
            vec2 id=floor(g);
            vec3 h=drop(id);
            float R=(.10+.24*h.z)*smoothstep(h.x*.55,h.x*.55+.3,uWet.x)*step(.70,fract(h.y*7.3))*.8;
            vec2 q=(fract(g)-.5-(h.xy-.5)*.7)/max(R,.001);
            float L=dot(q,q);
            if(L<1.&&R>.01){
              float k=smoothstep(.05,.16,r); // the middle of the picture, where the fight is, stays dry
              uv-=q*(1.-L)*R*.22*k;
              bead=(smoothstep(.2,1.,L)*smoothstep(1.,.8,L)*.05+smoothstep(.10,.0,dot(q-vec2(-.3,.4),q-vec2(-.3,.4)))*.3)*k;
            }
          }
          if(uRip.w>.001){
            vec2 q=(vUv-uRip.xy)*vec2(uAsp,1.);
            float L=length(q);
            float w=(L-uRip.z)*13.;
            uv-=q/max(L,.001)/vec2(uAsp,1.)*exp(-w*w)*uRip.w;
          } // shockwave bends the picture
          if(uHeat.x>.004){ // over lava the air wavers in bands that climb the picture, most at the bottom, where the heat comes from
            float k=uHeat.x*(1.-vUv.y*.8);
            uv.x+=sin(vUv.y*52.-uHeat.y*8.+sin(vUv.x*11.+uHeat.y*2.3)*2.2)*.0042*k;
            uv.y+=sin(vUv.x*37.+uHeat.y*5.1)*.0022*k;
          }
          if(uLens.w!=0.){ // a black hole: what you see at each point really lies closer in behind it, so the picture is
            vec2 q=(vUv-uLens.xy)*vec2(uAsp,1.); // pushed outward into arcs, and the hole's own dark and disc swell with it
            float L=max(length(q),1e-4), E=uLens.z;
            float a=min(L,E*E/L)*(1.-smoothstep(E*2.,E*4.5,L));
            uv-=q/L/vec2(uAsp,1.)*a*uLens.w;
            pit=(1.-smoothstep(E*1.45,E*1.7,L))*clamp(uLens.w,0.,1.);
          }
          if(uHaze.w>.001){ // a little sun: the hot air round it shimmers
            vec2 q=(vUv-uHaze.xy)*vec2(uAsp,1.)/uHaze.z;
            float L=dot(q,q), k=1.-L;
            // strongest in the air just off its edge (the ball itself is the inner third), rising, and gone by the rim
            if(k>0.) uv+=vec2(sin(q.y*30.-uHot*13.+sin(q.x*13.+uHot*3.)*2.),sin(q.x*26.+uHot*8.+sin(q.y*17.-uHot*6.)*2.))/vec2(uAsp,1.)*k*k*smoothstep(.03,.2,L)*uHaze.z*.02*uHaze.w;
          }
          vec2 torn=vec2(0.);
          float glint=0.;
          if(uFlaw.w>.001){ // the Shard broke the sky: straight cuts across the picture, and what lies between them has slid along them
            vec2 q=(vUv-uFlaw.xy)*vec2(uAsp,1.)/uFlaw.z;
            float L=dot(q,q);
            if(uCuts.y>1.5){ // cut in two from side to side, and the halves have slipped
              vec2 n=vec2(cos(uCuts.x),sin(uCuts.x)), w=(vUv-uKeep)*vec2(uAsp,1.);
              float e=dot(q,vec2(-n.y,n.x));
              vec2 s=n*sign(e)*uFlaw.w*exp(-abs(e)*1.6)*smoothstep(.01,.07,dot(w,w))/vec2(uAsp,1.);
              uv-=s;
              torn=s*.22;
            } else if(L<1.){
              vec2 s=vec2(0.);
              float k=smoothstep(1.,.5,L);
              for(int i=0;i<4;i++){
                vec3 h=drop(vec2(uCuts.x+float(i)*17.3,float(i)*3.1+1.));
                vec2 n=vec2(cos(h.x*6.283),sin(h.x*6.283));
                float e=dot(q,n)-(h.y-.5)*1.2;
                s+=vec2(-n.y,n.x)*sign(e)*(.35+.65*h.z);
                glint+=smoothstep(.016,.002,abs(e));
              }
              s*=k*uFlaw.w*uFlaw.z/vec2(uAsp,1.);
              uv-=s;
              torn=s*.3;
              glint=min(glint,1.)*k*min(1.,uFlaw.w*9.);
            }
          }
          vec2 o=d*r*(.012*uFast+.03*uHurt)+torn;
          vec3 c=vec3(texture2D(tDiffuse,uv-o).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv+o).b);
          if(uFast>.02){
            vec3 b=vec3(0.);
            float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
            for(int i=0;i<8;i++) b+=texture2D(tDiffuse,.5+d*(1.-(float(i)+j)*.0052*uFast)).rgb;
            c=mix(c,b/8.,smoothstep(.05,.30,r)*uFast);
          }
          float turn=dot(uTurn,uTurn);
          if(turn>2e-7){ // the camera turned: the world smears along the turn, and the ship in the middle stays sharp
            vec3 b=c;
            float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
            for(int i=0;i<${TOUCH_DEVICE ? 5 : 8};i++) b+=texture2D(tDiffuse,uv+uTurn*((float(i)+j)/${TOUCH_DEVICE ? 5 : 8}.-.5)).rgb;
            vec2 q=(vUv-uKeep)*vec2(uAsp,1.); // uKeep is where the ship is on screen: wide wings and a sliding Shadow stay sharp too
            c=mix(c,b/${TOUCH_DEVICE ? 6 : 9}.,smoothstep(2e-7,8e-6,turn)*(1.-exp(-dot(q,q)*5.)));
          }
          if(uSharp>.01){ // crisper detail: each point is pushed away from the average of its neighbours, a little
            vec3 n=texture2D(tDiffuse,uv+vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,uv-vec2(uPx.x,0.)).rgb+texture2D(tDiffuse,uv+vec2(0.,uPx.y)).rgb+texture2D(tDiffuse,uv-vec2(0.,uPx.y)).rgb;
            c=max(c+clamp(c-n*.25,-.12,.12)*uSharp*(1.-uFast)*(1.-smoothstep(2e-7,8e-6,turn)),0.);
          }
          c=mix(c,c*c*c*1.7,pit); // the dark of a black hole stays black, whatever glow or blur has spilled into it
          float l=dot(c,vec3(.3,.59,.11));
          c=mix(c*vec3(.97,.98,1.06), c*vec3(1.03,1.0,.96), smoothstep(.15,.75,l));
          c=mix(c,c*c*(3.-2.*c),.38); // a gentle film curve: deeper shade, cleaner light
          c=mix(c, clamp((c-.40)*1.22+.385, 0., 1.)*vec3(1.02,.97,1.05), uEcl); // eclipse: deeper blacks, hotter highlights
          c*=1.-smoothstep(.16,.62,r)*.42;
          c=mix(c,vec3(.85,.08,.22),smoothstep(.10,.5,r)*uHurt*.6);
          if(uHeat.x>.004){ // and its glow comes up from below in tongues, where a hit closes in from every side
            float lick=.5+.5*sin(vUv.x*19.+uHeat.y*3.1+sin(vUv.x*7.3-uHeat.y*1.7)*2.);
            c+=vec3(1.,.3,.03)*uHeat.x*.34*smoothstep(.30+.16*lick,0.,vUv.y);
          }
          c*=mix(vec3(1.),mix(vec3(.96,.99,1.05),vec3(1.05,1.01,.95),uAir.y),uAir.x); // cool light high in the canyon, hot light low, and never so hot that the pink crystals stop being pink
          c+=bead*vec3(.9,.95,1.)+glint*vec3(.5,.45,.6);
          if(uMist.x>.004){ // the lens is in the clouds: two sheets of mist stream past it by turns, thin in the middle, where the ship is
            vec2 q=(vUv-uKeep)*vec2(uAsp,1.);
            float w=0.;
            for(int i=0;i<2;i++){
              float at=uMist.y+float(i)*.5, f=fract(at), z=6.*exp2(-2.4*f);
              vec2 g=q*z+floor(at)*5.3+float(i)*17.;
              w+=(vn(g)*.62+vn(g*2.7+3.1)*.38)*(1.-abs(2.*f-1.));
            }
            float a=uMist.x*mix(.24,1.,smoothstep(.01,.34,dot(q,q)))*(.14+1.*smoothstep(.36,.66,w));
            vec3 m=mix(mix(vec3(.74,.60,.80),vec3(.98,.87,.86),w), mix(vec3(.16,.09,.26),vec3(.44,.28,.52),w), uEcl);
            c=mix(c, m*mix(vec3(1.),vec3(.80,.72,.92),uAir.x), min(a,.85)); // in the shade under the clouds it is violet
          }
          c=mix(c, mix(mix(vec3(.90,.78,.80), vec3(.20,.12,.30), uEcl), uPale.rgb, uPale.a), min(uVeil*.92,1.)); // a run opens out of white, and a world out of the light at the end of the way there
          gl_FragColor=vec4(c,1.);
        }
      `,
    });
    this.composer.addPass(this.grade);
  }
  resize() {
    const w = innerWidth,
      h = innerHeight,
      look = this.look,
      k = Math.min(window.devicePixelRatio || 1, GRAPHICS.maxPixelRatio) * look.res * (ROUGH ? 0.25 : 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(k);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(k);
    this.composer.setSize(w, h);
    if (look.bloom < 1) this.bloom.setSize(w * k * look.bloom, h * k * look.bloom);
    this.turnBlur = look.turn;
    this.shafts.power = look.shafts ? 0.45 : 0;
    this.W = w;
    this.H = h;
    this.grade.uniforms.uAsp.value = w / h;
    this.grade.uniforms.uPx.value.set(1 / (w * k), 1 / (h * k));
    this.dirty = true;
    if (this.hud && this.state === STATE.PAUSED) this.hud.update(); // nothing else moves the crosshair to the new middle while the game waits
    this.rig.uprightFov = w / h < 1.15 ? Math.min(92, (2 * Math.atan(Math.tan(0.44) / (w / h)) * 180) / Math.PI) : 0;
    this.stageTitle();
  }
  /** Parks the ship in the middle of the space the page of the menu that is open leaves free. */
  stageTitle() {
    if (this.phase !== STATE.TITLE || !this.menu) return;
    const v = this.menu.view ?? new DOMRect(0, 0, this.W, this.H),
      w = Math.max(v.width, 120),
      h = Math.max(v.height, 90),
      unit = 0.849 / this.H, // world units per pixel, per unit of distance, at a 46 degree view
      s = this.rig.stage;
    s.x = (v.left + v.width / 2) / this.W;
    s.y = (v.top + v.height / 2) / this.H;
    s.R = clamp(Math.max(6.6 / (unit * w * 0.8), 6.2 / (unit * h * 0.8)), 9.5, 27); // room for the tallest of them, the Halo
    s.w = w / 2;
    s.h = h / 2;
    this.seatHint(s.x * this.W, v.bottom);
  }
  /** The line that says the ship can be turned sits under it, on the edge of the free space. */
  private seatHint(x: number, bottom: number) {
    getEl('spinHint').style.cssText = `left:${Math.round(x)}px;top:${Math.round(bottom)}px`;
  }
  /** What is drawn now: the setting the player chose, or how far `auto` has stepped down. */
  get look(): Look {
    return this.graphics === 'auto' ? PLAN.auto[this.tier] : PLAN[this.graphics];
  }
  /** Watches the average frame time and lowers quality one step when it stays bad, unless the player has chosen a setting. */
  adapt(ms: number) {
    if (this.graphics !== 'auto' || this.locked || this.fsm.is(STATE.PAUSED) || this.passage.on) return;
    if (ms > 250) return; // a tab switch, not a slow frame
    this.ema = this.ema ? lerp(this.ema, ms, 0.1) : ms;
    this.slow = this.ema > PLAN.slowMs ? this.slow + ms : 0;
    if (this.slow < PLAN.slowFor) return;
    if (this.tier < PLAN.auto.length - 1) {
      if (!this.tier) this.firstSlow = this.ema;
      this.setQuality(this.tier + 1);
    } else {
      // nothing left to cut. If none of it helped, the limit is elsewhere (iPhone Low Power Mode caps at 30), so give the looks back
      if (TOUCH_DEVICE && this.ema > this.firstSlow * 0.92) this.setQuality(0);
      this.locked = true;
    }
  }
  setQuality(tier: number) {
    this.tier = tier;
    this.slow = this.ema = 0;
    const look = this.look,
      { shadow } = this.world.sun,
      picture = this.composer.renderTarget2;
    this.fx.density = look.particles;
    this.world.plumes.density = Math.min(1, look.particles + 0.1);
    this.world.mow(look.grass);
    if (picture.samples !== look.samples) {
      picture.samples = look.samples;
      picture.dispose(); // built again, with the new number, the next time it is drawn into
    }
    if (shadow.mapSize.x !== look.shadow) {
      shadow.mapSize.setScalar(look.shadow);
      shadow.map?.dispose();
      shadow.map = null;
    }
    this.resize();
  }
  /** Puts a graphics setting on. */
  setGraphics(k: Setting) {
    this.graphics = k;
    this.locked = false; // on auto, start from the top and look again
    this.setQuality(0);
    for (const e of document.querySelectorAll<HTMLElement>('.gfx:not(.helm) button')) e.setAttribute('aria-checked', String(e.dataset.k === k));
  }
  /** Which set of controls is in use. */
  setHelm(k: HelmKind) {
    this.helm.set(k);
    document.body.classList.toggle('plane', this.helm.plane);
    for (const e of document.querySelectorAll<HTMLElement>('.helm button')) e.setAttribute('aria-checked', String(e.dataset.k === k));
    getEl('styleNow').textContent = this.helm.plane ? 'Plane' : 'Classic';
    // the lists of controls say what is different: data-plane holds the words for Plane, and data-was keeps the others
    for (const e of document.querySelectorAll<HTMLElement>('[data-plane]')) {
      e.dataset.was ??= e.textContent!;
      e.textContent = this.helm.plane ? e.dataset.plane! : e.dataset.was;
    }
  }

  /* ---- input ---- */
  bind() {
    this.listenTo(window, 'pagehide', e => {
      if (!e.persisted) this.destroy();
    }); // leaving for good, not just going into the back-forward cache
    const game = [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'KeyQ',
      'KeyE',
      'Space',
      'ShiftLeft',
      'ShiftRight',
    ];
    this.listenTo(window, 'keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      const btn = /^(BUTTON|INPUT)$/.test(document.activeElement?.tagName ?? ''),
        live = this.fsm.inControl || this.phase === STATE.FINALE;
      if (game.includes(e.code) && (live || !btn)) e.preventDefault();
      if (this.state === STATE.TITLE && this.menu.key(e)) return e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (!['Escape', 'KeyM', 'KeyR'].includes(e.code) && this.stir()) return;
      if (e.code === 'Space' && this.fsm.inControl) this.rollBuffer = INPUT_BUFFER.roll; // remembered for 80 ms, so slightly early taps still parry
      if (e.code === 'KeyF') this.holdBomb();
      if (e.code === 'KeyG') this.usePower();
      if (e.code === 'KeyT') this.faceNext();
      if (e.code === 'Enter' && !btn && this.fsm.inControl && this.skippable) {
        e.preventDefault(); // or the button that has the focus next is pressed as well
        this.skipTunnel();
      }
      if (e.code === 'KeyM') this.toggleMute();
      else if (e.code === 'Escape') {
        if (this.forge.up) this.closeForge();
        else if (this.fsm.inControl) this.pause();
        else if (this.fsm.is(STATE.PAUSED) && performance.now() - this.freedAt > 400) this.resume(); // the press that freed the mouse already paused
      } else if (this.forge.up) return;
      else if (e.code === 'KeyR' && this.phase !== STATE.TITLE) this.stage === 'home' ? this.goHome() : this.again(true);
      else if (this.state === STATE.SUMMARY && e.code === 'Enter' && !btn) getEl('carry').hidden ? this.again() : this.carryOn();
    });
    this.listenTo(window, 'keyup', e => {
      this.keys.delete(e.code);
      if (e.code === 'KeyF') this.letBombGo();
    });
    // browsers only start audio inside a real gesture, and which event counts differs between iOS and Android: listen to all until one works
    const gestures: (keyof WindowEventMap)[] = ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click', 'keydown'],
      unlock = () => {
        if (!this.fsm.is(STATE.PAUSED)) this.audio.unlock();
        if (this.audio.ctx && this.audio.ctx.state === 'running')
          for (const type of gestures) removeEventListener(type, unlock, true);
      };
    for (const type of gestures) this.listenTo(window, type, unlock, { capture: true, passive: true });
    this.listenTo(window, 'blur', () => {
      this.keys.clear();
      this.touches.clear();
      this.mouse = false;
      if (this.fsm.inControl) this.pause();
    });
    this.listenTo(document, 'visibilitychange', () => {
      if (document.hidden && this.fsm.inControl) this.pause();
      if (!document.hidden && this.fsm.is(STATE.TITLE)) this.audio.suspend(false); // phones stop audio when you switch apps
    });
    this.listenTo(window, 'mousedown', e => {
      if (!this.fsm.inControl || inside(e, 'button')) return;
      this.holdMouse();
      if (e.button === 0) this.mouse = true;
      if (e.button === 2) this.holdBomb();
      if (e.button === 1) {
        e.preventDefault(); // or the page starts to scroll by itself
        this.usePower();
      }
    });
    this.listenTo(window, 'mousemove', e => {
      this.cursor.x = (e.clientX / this.W) * 2 - 1;
      this.cursor.y = (e.clientY / this.H) * 2 - 1;
      if (!this.fsm.inControl || this.touch.on) return;
      const k = LOOK.sens * this.lookSpeed;
      if (Math.abs(e.movementX) < LOOK.jump && Math.abs(e.movementY) < LOOK.jump)
        this.rig.gaze(e.movementX * k, -e.movementY * k);
      if (len(e.movementX, e.movementY) > 12) this.face.at = null; // a firm hand on the mouse takes the view back
    });
    this.listenTo(document, 'mouseleave', () => (this.cursor.x = this.cursor.y = 0));
    this.listenTo(document, 'pointerlockerror', () => this.lockHint());
    this.listenTo(document, 'pointerlockchange', () => {
      this.lockHint();
      if (this.captured) {
        this.lockTries = 0;
        if (this.state === STATE.TITLE) document.exitPointerLock(); // granted late, with the menu up again
        return;
      }
      this.cursor.x = this.cursor.y = 0;
      this.freedAt = performance.now();
      if (this.fsm.inControl) this.pause(); // Esc gives the mouse back, so the game waits
    });
    this.listenTo(window, 'mouseup', e => {
      if (e.button === 0) this.mouse = false;
      if (e.button === 2) this.letBombGo();
    });
    this.listenTo(window, 'contextmenu', e => {
      if (e.target === this.canvas || this.fsm.inControl) e.preventDefault(); // the right button is the bomb
    });
    this.listenTo(window, 'resize', () => this.resize());
    this.listenTo(window, 'orientationchange', () => setTimeout(() => this.resize(), 250)); // iOS reports the old size for a moment
    this.listenTo(getEl('btnPause'), 'click', () => this.pause());
    this.listenTo(getEl('rotate'), 'click', () => {
      document.body.classList.add('norotate');
      this.stageTitle();
    });
    for (const id of ['again1', 'again2']) this.listenTo(getEl(id), 'click', () => this.again());
    this.listenTo(getEl('carry'), 'click', () => this.carryOn());
    this.listenTo(getEl('wear'), 'click', () => {
      this.dress('relic');
      getEl('wear').hidden = true;
    });
    this.listenTo(getEl('resume'), 'click', () => this.resume());
    this.listenTo(window, 'pointerdown', e => {
      this.touches.add(e.pointerId);
      this.stir();
    });
    for (const gone of ['pointerup', 'pointercancel'] as const) this.listenTo(window, gone, e => this.touches.delete(e.pointerId));
    for (const id of ['past', 'skip1']) this.listenTo(getEl(id), 'click', () => this.skipTunnel());
    for (const b of document.querySelectorAll<HTMLElement>('.mute')) this.listenTo(b, 'click', () => this.toggleMute());
    try {
      const v = Number(localStorage.getItem('skyhenge-look'));
      if (v >= 0.2 && v <= 3) this.lookSpeed = v;
    } catch {
      /* storage blocked */
    }
    // one slider on the pause screen and one in the settings, always the same
    const looks = [...document.querySelectorAll<HTMLInputElement>('.look')],
      fill = () => {
        for (const e of looks) {
          e.value = String(this.lookSpeed);
          e.style.setProperty('--v', String((this.lookSpeed - 0.2) / 2.8)); // how much of the line is lit
        }
      };
    fill();
    for (const e of looks) {
      this.listenTo(e, 'input', () => {
        this.lookSpeed = clamp(Number(e.value) || 1, 0.2, 3);
        fill();
      });
      this.listenTo(e, 'change', () => {
        if (this.state !== STATE.TITLE) e.blur();
        try {
          localStorage.setItem('skyhenge-look', String(this.lookSpeed));
        } catch {
          /* storage blocked */
        }
      });
    }
    this.bindVolume();
    for (const e of document.querySelectorAll<HTMLElement>('.helm button'))
      this.listenTo(e, 'click', () => {
        const k = HELMS.find(v => v === e.dataset.k);
        if (!k || k === this.helm.kind) return;
        this.setHelm(k);
        if (this.below) this.tunnel.word(this);
      });
    for (const e of document.querySelectorAll<HTMLElement>('.gfx:not(.helm) button'))
      this.listenTo(e, 'click', () => {
        const k = SETTINGS.find(v => v === e.dataset.k);
        if (!k) return;
        this.setGraphics(k);
        try {
          localStorage.setItem('skyhenge-graphics', k);
        } catch {
          /* storage blocked: the choice lasts for this visit */
        }
      });
    this.listenTo(getEl('upgrade'), 'click', () => this.openForge());
    this.listenTo(getEl('forgeBack'), 'click', () => this.closeForge());
    this.listenTo(getEl('offerYes'), 'click', () => this.offered?.());
    this.listenTo(getEl('offerNo'), 'click', () => this.resume());
    this.listenTo(getEl('hangar'), 'click', () => this.toTitle());
    this.listenTo(getEl('quit'), 'click', () => this.toTitle());
    this.listenTo(this.canvas, 'webglcontextlost', e => {
      e.preventDefault();
      showFail('The graphics context was lost. Reload the page to keep flying.');
    });
  }
  /** The volume sliders, on the pause screen and in the settings. */
  private bindVolume() {
    const buses: readonly Bus[] = ['music', 'effects'],
      kept = load('skyhenge-volume', null) as Partial<Record<Bus, unknown>> | null,
      sliders = [...document.querySelectorAll<HTMLInputElement>('.vol')],
      fill = () => {
        for (const e of sliders) {
          const v = this.audio.volume[e.dataset.k as Bus];
          e.value = String(v);
          e.style.setProperty('--v', String(v));
        }
      };
    for (const k of buses) {
      const v = kept?.[k];
      if (typeof v === 'number' && Number.isFinite(v)) this.audio.setVolume(k, v);
    }
    fill();
    for (const e of sliders) {
      const k = e.dataset.k as Bus;
      this.listenTo(e, 'input', () => {
        this.audio.setVolume(k, Number(e.value) || 0);
        if (this.audio.muted) this.toggleMute(); // turning a volume means wanting to hear it
        fill();
        this.audio.suspend(false); // the pause screen is silent, except while you set this
        this.audio.taste(k);
        clearTimeout(this.quiet);
        this.quiet = window.setTimeout(() => this.fsm.is(STATE.PAUSED) && this.audio.suspend(true), 1200);
      });
      this.listenTo(e, 'change', () => {
        if (this.state !== STATE.TITLE) e.blur();
        save('skyhenge-volume', this.audio.volume);
      });
    }
  }
  toggleMute() {
    this.audio.setMuted(!this.audio.muted);
    for (const b of document.querySelectorAll('.mute')) b.textContent = this.audio.muted ? 'Unmute sound' : 'Mute sound';
  }
  /** The browser has handed the mouse over, so it can move forever without leaving the window. */
  get captured() {
    return document.pointerLockElement === this.canvas;
  }
  /** Asks for the mouse. Browsers only agree right after a click or key press, and for a second after Esc they always refuse, so a
      refusal is retried once. If the page isn't allowed to have it at all, steering by cursor position takes over. */
  holdMouse(again = true) {
    if (this.touch.on || this.pad.on || this.captured) return;
    const refused = () => {
      if (this.captured || !this.fsm.inControl) return;
      if (again) setTimeout(() => this.fsm.inControl && this.holdMouse(false), 1300);
      else this.lockTries++;
      this.lockHint();
    };
    if (!this.canvas.requestPointerLock) return refused();
    try {
      const asked = this.canvas.requestPointerLock() as Promise<void> | undefined; // older browsers return nothing
      asked?.catch(refused);
    } catch {
      refused();
    }
  }
  /** Says what to do while the mouse isn't held, and goes away the moment it is. */
  lockHint() {
    const e = getEl('lockHint'),
      pad = this.pad?.on,
      show = this.fsm.inControl && !this.touch.on && (pad ? this.pad.silent : !this.captured);
    e.classList.toggle('on', show);
    if (pad) {
      if (show) e.textContent = 'For sound, press a key or click once';
      return;
    }
    if (show)
      e.textContent =
        this.lockTries > 1
          ? "The mouse can't be locked in this window. Hold it near an edge to keep turning"
          : 'Click to lock the mouse';
    if (show && this.lockTries > 1) setTimeout(() => e.classList.remove('on'), 5000);
  }
  freeMouse() {
    if (this.captured) document.exitPointerLock();
  }
  readInput(dt: number) {
    const k = this.keys,
      i = this.inp,
      on = (a: string, b: string) => (k.has(a) || k.has(b) ? 1 : 0);
    i.steer = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight');
    i.throttle = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    i.lift = on('KeyE', 'KeyE') - on('KeyQ', 'KeyQ');
    i.boost = k.has('ShiftLeft') || k.has('ShiftRight');
    i.fire = this.mouse;
    i.analog = false;
    if (!this.captured && !this.touch.on && !this.pad.on) {
      // no captured mouse: near the edge of the window the view keeps turning by itself
      const { x, y } = this.cursor,
        turn = LOOK.edgeTurn * this.lookSpeed * dt;
      this.rig.gaze(
        Math.sign(x) * smooth(LOOK.edge, 1, Math.abs(x)) * turn,
        -Math.sign(y) * smooth(LOOK.edge + 0.1, 1, Math.abs(y)) * turn * 0.6,
      );
    }
    const { helm } = this;
    if (helm.plane) {
      // A and D bank, the arrows bank and pitch, W and S move the lever; the mouse still points the nose
      helm.stick.set(-i.steer, on('ArrowUp', 'ArrowUp') - on('ArrowDown', 'ArrowDown'));
      helm.nudge(on('KeyW', 'KeyW') - on('KeyS', 'KeyS'), dt);
    }
    this.touch.merge(i, dt);
    this.pad.merge(i, dt);
    if (!this.tunnel.may('boost')) i.boost = false;
    this.swing(dt);
    this.rig.level(dt);
    if (helm.plane) helm.fly(i, dt);
    else {
      i.plane = false;
      i.yaw = this.rig.yaw;
      i.pitch = this.rig.pitch;
      i.over = this.rig.over;
      i.slip = this.rig.slip;
    }
    this.rig.slip = 0;
  }
  /** Turns the view to the nearest thing that still needs breaking: a double tap on the right of a phone, or T. Asked again
      while you are still looking at the one it gave you, it moves on to the next nearest, so asking again works through
      them all. Returns whether there was anything to face. */
  faceNext() {
    if (!this.fsm.inControl) return false;
    if (this.below) {
      this.face.at = this.tunnel.ahead(this.wayOn, this);
      this.face.last = null;
      this.face.t = FACE.time;
      this.audio.tick();
      return true;
    }
    const from = this.skiff.pos,
      up = this.home.on ? this.home.flock.flying : [], // at home whatever shoots at you comes before the gongs
      list = (up.length ? up : this.targets.filter(c => c.alive && (isGoal(c) || c.kind === 'gong')))
        .map(c => c.pos)
        .sort((a, b) => a.distanceToSquared(from) - b.distanceToSquared(from));
    if (!list.length) {
      if (this.warden.active) list.push(this.warden.home);
      else if (this.keeper.active) list.push(this.keeper.focus); // between places: the boss itself, or the lava it is under
    }
    if (!list.length) return false;
    const f = this.face,
      was = f.last ? list.indexOf(f.last) : -1,
      d = was < 0 ? 0 : _aim.copy(list[was]).sub(this.rig.eye).length(),
      on = was >= 0 && _aim.dot(this.rig.sight()) > d * Math.cos(FACE.ahead);
    f.at = f.last = list[on ? (was + 1) % list.length : 0];
    f.t = FACE.time;
    this.audio.tick();
    return true;
  }
  /** Carries the view toward the point `faceNext` chose, quickly but not in one jump. */
  private swing(dt: number) {
    const f = this.face,
      rig = this.rig;
    if (!f.at) return;
    const to = rig.angles(f.at),
      ey = wrapAngle(to.yaw - rig.yaw),
      ep = clamp(to.pitch, LOOK.down, LOOK.up) - rig.pitch,
      share = 1 - Math.exp(-FACE.turn * dt),
      most = FACE.most * dt;
    rig.yaw = wrapAngle(rig.yaw + clamp(ey * share, -most, most));
    rig.pitch += clamp(ep * share, -most, most);
    f.t -= dt;
    // a thumb that slides to aim takes the view back
    if (f.t <= 0 || (Math.abs(ey) < FACE.done && Math.abs(ep) < FACE.done) || Math.max(this.touch.aim.tilt.length(), this.pad.on ? this.pad.aim.length() : 0, this.helm.plane ? this.helm.stick.length() : 0) > 0.4)
      f.at = null;
  }

  /* ---- state ---- */
  /* ---- hangar ---- */
  /** Puts a skin on the chosen ship. One that hasn't been earned yet, or is only being looked at, isn't kept. */
  dress(skin: Skin, look = false) {
    const k = this.ship;
    this.skinOn = skin;
    if (!look && (skin === 'craft' || this.locker.has(k))) this.locker.wear(k, skin);
    this.skiff.setChassis(k, skin);
    this.fit();
    this.skiff.hide(this.phase === STATE.TITLE && !!this.menu?.hides(k, skin), BERTH.yaw);
    if (k === 'shard' && skin === 'relic') this.ahead(this.skiff.root); // its echoes show only in a boost
    this.skiff.boost = this.skiff.st.cell;
    this.menu?.sync();
  }
  /** Brings out a ship, in the skin it wears. */
  pick(k: ChassisId, quiet?: boolean) {
    this.ship = k;
    this.dress(this.locker.of(k), true);
    const st = CHASSIS_CONFIGS[k];
    document.documentElement.style.setProperty('--tint', this.phase === STATE.TITLE && this.menu?.hides(k) ? 'var(--soft)' : st.hue); // everything about the ship takes its colour
    this.hud?.arm();
    getEl('trickName').textContent = getEl('trickTap').textContent = st.trickName;
    getEl('trick')
      .querySelectorAll('i')
      .forEach((pip, i) => (pip.hidden = i >= st.tricks));
    getEl('boostName').textContent = st.driveName;
    if (quiet) return;
    const p = this.skiff.pos,
      [r, g, b] = this.menu?.hides(k, this.skinOn) ? [1, 0.8, 0.5] : st.glow; // the colour of a ship still to be won would tell
    this.fx.shock(p.x, p.y, p.z, 8, 0.45, r, g, b, false);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      this.fx.spark(
        p.x + Math.cos(a) * 3.4,
        p.y + rand(-1, 1.4),
        p.z + Math.sin(a) * 4.4,
        Math.cos(a) * 5,
        rand(0, 5),
        Math.sin(a) * 5,
        rand(0.3, 0.7),
        0.08,
        r + 0.5,
        g + 0.5,
        b + 0.5,
        0,
        2,
      );
    }
    if (this.audio.ctx) this.audio.shield(0.6, 0.2); // it is heard over and over while looking through the ships
  }
  /** What stands behind the start menu: the place as you come home to it, with the ship hanging in front of the volcano. */
  private berth() {
    this.world.calm(true);
    this.dwell();
    this.crystals.clear(CRYSTALS.map((_, i) => i));
    this.bay.pickups.clear(() => true);
    this.skiff.reset(BERTH.x, BERTH.z, (this.inp.yaw = BERTH.yaw));
    this.skiff.pos.y = this.skiff.mark.y = BERTH.y;
    this.skiff.settle();
  }
  /** The home of the save that has come furthest, if one has won it, with the Dragon it set free. */
  private dwell() {
    const far = furthest();
    this.home.show(far === saveSlot() ? this.progress : new Progress(far));
    if (!this.home.seen) this.keeper.reset();
    else if (!this.keeper.settled) this.keeper.settle();
    this.world.setEclipse((this.eclipse = this.eclipseTo = +!this.home.seen)); // the Titan still has the sun behind the first menu too
  }
  toTitle() {
    this.reset();
    this.berth();
    this.rig.blend = 1;
    this.belowSigns();
    this.fsm.leave(STATE.TITLE);
    this.keys.clear();
    this.audio.suspend(false); // the pause screen had silenced it
    this.audio.still(false, 0.05); // and so had a ship that was asleep
    this.last = performance.now();
    this.menu.home();
  }

  /* ---- saves ---- */
  /** Goes on with what was flown last, in the ship it was flown in. */
  pickUp(at = resting()) {
    if (!at) return this.start();
    if (this.ship !== at.ship) this.pick(at.ship, true);
    if ('land' in at) return this.goBack(at);
    this.checkpoint = at;
    this.start(true);
  }
  /** Back to the place kept in another world. The way there is through its portal, as always, since that world has to be loaded and built first. */
  private goBack(at: LandSave) {
    this.goHome();
    if (this.stage !== 'home') return this.start(); // no home yet, so no portals
    const out = this.home.outOf(at.land)!,
      s = this.skiff;
    s.reset(out.x, out.z, out.yaw + Math.PI);
    s.pos.y = s.mark.y = out.y;
    this.rig.yaw = this.inp.yaw = s.yaw;
    this.rig.pitch = this.inp.pitch = 0;
    this.rig.blend = 1;
    this.onward = at;
    this.going = at.land;
  }
  /** Where the way through the portal leads when Continue was pressed. */
  private onward: LandSave | null = null;
  /** The place kept in a world, if its portal leads back there: in the ship it was flown in, and not once the world has been won. */
  private leftIn(id: LevelId) {
    const at = savedPlace();
    return at?.land === id && at.ship === this.ship && !this.progress.done(id) ? at : null;
  }
  /** A kept run in this very ship, which the shard at home then goes on with. */
  private get waiting() {
    return savedRun()?.ship === this.ship;
  }
  /** From home into Skyhenge again, or on with the run that was left there. Nothing has to be loaded and it is the same place, so there is no passage on the way: the sky goes
      dark round you as it does when the Titan has the sun, and out of that dark you are over the lava, still flying. */
  private encore() {
    this.going = null;
    this.dusk = -1;
    this.waiting ? this.pickUp(savedRun()) : this.start();
    if (this.stage === 'home') return; // it could not be started
    const s = this.skiff;
    this.dazzle(...DUSK);
    s.vel.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)).multiplyScalar(s.st.cruise * 0.7);
    this.rig.punch(8);
    this.audio.arrive();
  }
  /** Over from the beginning. */
  private again(byKey = false) {
    this.land ? this.go(this.land.id, this.land.restart(byKey)) : this.start(false, this.drill);
  }
  /** On from where the ship was lost. */
  private carryOn() {
    const { land } = this;
    if (this.triumph) return this.goHome(); // there is nothing left to do there
    land ? this.go(land.id, land.account(false).carry?.how) : this.start(true);
  }
  /** Plays the tutorial again from the settings. */
  learn() {
    this.start(false, 'settings');
  }
  /** Keeps the run's place, or what there is to keep of another world. */
  mark() {
    const at = this.land?.reached?.();
    if (this.land && at) keepPlace((this.place = { land: this.land.id, ship: this.ship, ...at, score: this.score, flow: this.flowPeak }));
    if (this.stage === 'away' || this.stage === 'home' || this.drill) return;
    this.checkpoint = {
      ship: this.ship,
      at: this.stage,
      broken: this.stage === 'canyon' ? this.crystals.broken(1) : this.stage === 'islands' ? this.crystals.broken(2) : [],
      score: this.score,
      flow: this.flowPeak,
    };
    keepRun(this.checkpoint);
  }
  /** Changes to a save, or puts the one in use back as it is kept: its ship, its skins and its run. */
  takeSave(n: SaveSlot) {
    useSlot(n);
    this.checkpoint = this.place = null;
    this.progress = new Progress(n);
    this.world.warren!.mend();
    this.shop = new Workshop(n);
    this.owed();
    this.locker = new SkinLocker(this.progress.all);
    this.pick(saveCard(n).ship ?? 'interceptor', true);
    if (this.phase === STATE.TITLE) this.dwell();
  }

  /** `stay`: the Dragon goes on with its day. */
  reset(stay = false) {
    this.dawn.end();
    this.heavy = -1;
    this.opened = true;
    this.opening = null;
    this.hud?.won(null);
    this.home.close();
    this.land?.end();
    this.land = null;
    this.skiff.hide(false);
    this.world.calm(false);
    this.skiff.whole = false;
    this.going = this.drill = this.bound = this.place = this.onward = null;
    if (this.passage?.on) this.leavePassage();
    this.homeward?.reset();
    this.drillT = 0;
    this.prelude?.end();
    getEl('dark').style.opacity = '';
    this.won = null;
    this.first = this.triumph = false;
    document.body.classList.remove('home', 'fight');
    this.warden.reset();
    if (!stay) this.keeper.reset();
    this.tunnel.end();
    this.world.warren!.update(0, this, false);
    this.sighted = 0;
    this.stage = 'canyon';
    this.lavaLast = false;
    this.lavaHeat = this.heatVis = this.burnT = this.lavaToll = 0;
    this.under = this.inPlume = null;
    this.lensWet = this.press = 0;
    this.world.plumes.clear();
    this.mist.clear();
    this.haze = 0;
    if (this.grade) (this.grade.uniforms.uPale.value as THREE.Vector4).w = 0;
    this.world.seal(false, true); // the title shows the sky open
    this.dusk = -1;
    this.eclipse = this.eclipseTo = 0;
    this.world.setEclipse(0);
    this.audio.hush();
    this.audio.slow(false);
    this.finale = 0;
    getEl('boss').classList.remove('on', 'three');
    this.elapsed = 0;
    this.score = 0;
    this.flowPts = 0;
    this.flowT = 0;
    this.flowPeak = 1;
    this.flowVis = 1;
    this.streak = 0;
    this.ripple.t = 9;
    this.ripple.k = 0;
    this.runes.clear();
    this.runesRun = this.runeN = 0;
    this.ringChain = 0;
    this.ringT = 0;
    this.ringsHit = 0;
    this.shots = 0;
    this.hits = 0;
    this.rig.reset();
    this.stand.reset();
    this.hitstop = 0;
    this.rollBuffer = 0;
    this.helm.reset();
    this.letDrop();
    this.acc = 0;
    this.pulse = 0;
    this.scale = 1;
    this.hurtFx = 0;
    this.lock = null;
    this.skiff.reset(0, 180, 0);
    this.inp.yaw = this.inp.pitch = 0;
    this.bay.reset();
    this.ways?.reset();
    this.cuts.clear();
    this.sky.t = 9;
    this.bombT = this.bombGap = this.bombBuffer = this.powerT = this.powerBuffer = 0;
    this.bombHeld = false;
    this.charges = 0;
    for (const c of this.world.colliders) c.nm = 0;
    this.crystals.reset();
    this.crystals.wake(2);
    this.drones.reset();
    this.foes.reset();
    this.lanceK = this.lanceHold = this.heat = 0;
    this.heatOn = null;
    this.tempo = 1;
    this.stings = new WeakMap();
    for (const w of this.wakes) w.life = 0;
    this.hazards.reset();
    this.fx.clear();
    for (const r of this.world.rings) {
      r.cool = 0;
      r.side = 0;
      r.pulse = 0;
    }
  }
  get tunnel() {
    return this.world.cave!;
  }
  /** Still in the tunnel: the run itself has not begun, so nothing is counted. */
  get below() {
    return this.tunnel.on && !this.tunnel.out;
  }
  /** Starts a run, or picks one up at the last checkpoint. A save's first run begins in the vault under the volcano, and
      every later one where the tunnel comes out. With `drill` it is only the tutorial, which touches nothing the save keeps and
      goes back there once the canyon opens. */
  start(carry = false, drill: 'home' | 'settings' | null = null) {
    if (!this.primed || (!carry && !this.progress.has(this.ship))) return;
    if (this.skinOn !== this.locker.of(this.ship)) this.dress(this.locker.of(this.ship)); // a preview can't be flown
    if (!drill) keepShip(this.ship);
    const fresh = this.phase === STATE.TITLE,
      kept = carry ? this.checkpoint : null,
      deep = !!drill || (!kept && this.untold);
    this.audio.unlock();
    this.audio.suspend(false);
    this.reset();
    this.home.seal(this.progress);
    this.world.setEclipse((this.eclipse = this.eclipseTo = 1)); // the Titan has the sun until it falls
    this.drill = drill;
    this.level = 'skyhenge';
    if (kept) {
      this.score = kept.score;
      this.flowPeak = kept.flow;
      this.checkpoint = kept;
      keepRun(kept); // it is what was flown last now
    } else this.checkpoint = null;
    if (kept?.at === 'islands' || kept?.at === 'warden') {
      this.stage = 'islands';
      this.crystals.clear(kept.broken);
      this.keeper.roam();
      this.warden.watch();
    } else {
      this.crystals.reset();
      if (kept?.at !== 'keeper') this.crystals.wake(1);
      if (kept?.at === 'canyon') this.crystals.clear(kept.broken);
      this.world.seal(true);
      if (deep) {
        this.tunnel.begin(this.skiff);
        if (!drill && !knowsStory()) this.tell();
        this.bay.pickups.deepen(true);
        this.rig.yaw = this.inp.yaw = this.skiff.yaw;
        getEl('dark').animate([{ opacity: 1 }, { opacity: 1, offset: 0.12 }, { opacity: 0 }], { duration: 1500, easing: 'ease-out' });
      } else {
        this.skiff.reset(riverA(START_Z), START_Z, 0, -50);
        this.skiff.pos.y = this.skiff.mark.y = CFG.lavaY + 17;
        this.haze = 1; // drops you out of the clouds
      }
    }
    this.drones.wake();
    this.arrive(fresh && !deep, this.crystals.left);
    if (kept?.at === 'warden') {
      this.crystals.reset();
      this.hud.count(0);
      this.summon();
    } else if (kept?.at === 'keeper') this.wakeKeeper();
    if (fresh && !deep) this.audio.whoosh(0.4);
    this.face.at = this.face.last = null;
    if (kept?.at === 'canyon' || kept?.at === 'islands') this.hud.toast(placeOf(kept));
  }
  /** Skyhenge itself, once it has been won back: no score, and nothing can hurt you. */
  goHome() {
    if (!this.primed || !this.progress.home) return;
    while (this.world.planet.paint(this.renderer)); // another save's menu may have come first
    const fresh = this.phase === STATE.TITLE,
      back = this.drill === 'home', // from the tutorial you come back to its obelisk
      done = this.drillT > 0,
      { at } = this.home.primer,
      // out of the portal of the world you were in. Skyhenge itself is seen from where you first came home to
      out = fresh || this.stage === 'home' || this.level === 'skyhenge' ? null : this.home.outOf(this.level);
    this.audio.unlock();
    this.audio.suspend(false);
    this.reset(fresh && this.keeper.settled);
    if (!this.progress.has(this.ship)) this.pick(FIRST, true);
    if (this.skinOn !== this.locker.of(this.ship)) this.dress(this.locker.of(this.ship));
    this.checkpoint = null;
    this.stage = 'home';
    this.world.airways?.set(true, DRAFT.low); // it stays open, as you left it, and what rises stops short of the way to the portals
    document.body.classList.add('home');
    this.crystals.clear(CRYSTALS.map((_, i) => i));
    if (!this.keeper.settled) this.keeper.settle();
    this.keeper.rouse();
    const spot = back ? { x: at.x + 22, y: at.y + 17, z: at.z + 56, yaw: 0, pitch: 0 } : (out ?? { ...PORCH, yaw: 0 }),
      due = back ? null : this.home.due(this.progress);
    // a portal that has just been won bursts open as you arrive, so you arrive looking at it
    if (due) spot.yaw = Math.atan2(spot.x - due.x, spot.z - due.z);
    this.skiff.reset(spot.x, spot.z, spot.yaw);
    this.skiff.pos.y = this.skiff.mark.y = spot.y;
    this.skiff.whole = true;
    this.home.open(this.ship, this.locker, this.progress);
    this.livesHere();
    this.bay.pickups.clear(p => this.home.idle(p));
    this.rig.yaw = this.inp.yaw = spot.yaw;
    this.rig.pitch = this.inp.pitch = spot.pitch;
    this.rig.upright();
    this.arrive(fresh);
    if (fresh) this.audio.whoosh(0.4);
    this.hud.toast(done ? 'Tutorial done. You are back home' : '');
  }
  /** What home needs to know of the save, however you got there. */
  private livesHere() {
    this.home.stray.onBreak = () => {
      this.progress.breakSky();
      this.rig.shake(0.5);
    };
    this.home.stray.onSmash = () => {
      this.rig.shake(0.6);
    };
    this.home.carve(this.steps());
    this.homeward.ask();
    // so that the worlds behind the open portals are there by the time somebody flies through
    const { progress } = this;
    for (const { id } of WAY.slice(1, WAY.filter(l => progress.done(l.id)).length + 1)) void this.fetch(id);
  }
  /** The ring of light that turns a won run into home, whether the portals have been told to burst, and the first of them while it does. */
  private readonly dawn = new Dawn();
  private opened = true;
  private opening: { at: Hoop; t: number } | null = null;
  /** Seconds since the Titan fell, while time still runs slow over it. Less than 0 otherwise. */
  private heavy = -1;
  /** The run is won, and nobody goes anywhere: what belongs to the run is put away and home comes up round the ship, which flies on. What is
      left when it is over is what goHome() makes. */
  private turnHome() {
    const { skiff: s, home, world } = this,
      { x, y, z } = this.warden.home;
    this.stage = 'home';
    document.body.classList.add('home');
    this.boss(null);
    this.hud.count(0);
    s.whole = true;
    s.hull = s.st.hull;
    this.elapsed = this.score = this.shown = 0;
    this.checkpoint = this.won = null;
    this.lavaLast = this.first = false;
    this.flowPts = this.flowT = this.streak = this.ringChain = this.ringT = this.ringsHit = this.runesRun = this.shots = this.hits = 0;
    this.flowPeak = 1;
    this.crystals.clear(CRYSTALS.map((_, i) => i));
    this.drones.dismiss();
    this.drones.orbs.clear();
    this.foes.release(-1);
    this.foes.reset();
    this.keeper.stay();
    while (this.world.planet.paint(this.renderer)); // long done by now, as a rule
    const rise = home.arise(this.ship, this.locker, this.progress);
    this.livesHere();
    this.dawn.begin(x, z, [
      ...rise,
      ...this.bay.pickups.settle(p => home.idle(p)),
      ...world.settle((q, R) => {
        const c = q.nz,
          n = q.nx;
        for (let i = 0; i < 22; i++) {
          const a = (i / 22) * TAU,
            u = Math.cos(a) * R,
            h = Math.sin(a) * R,
            k = rand(0.3, 1.3);
          this.fx.spark(q.x + u * c, q.y + h, q.z - u * n, u * c * k, h * k + 3, -u * n * k, rand(0.6, 1.3), rand(0.14, 0.26), 0.9, 2.4, 2.1, 0, 0.8);
        }
      }),
    ]);
    this.opened = false;
    this.heavy = 0;
    // the ring itself, over the clouds and over the crater
    for (const [up, size, long] of [[0, 330, 3.6], [-y * 0.7, 300, 3.2]]) this.fx.shock(x, y + up, z, size, long, 2.4, 1.7, 0.8);
  }
  /** Builds a little of what home needs before a run can turn into it. False once all of it is there. */
  private furnish() {
    if (this.world.planet.paint(this.renderer)) return true;
    const fox = this.home.ready(this.ship, this.locker, this.progress);
    if (fox) this.ahead(this.home.stray.root);
    if (fox !== null) return true;
    const more = this.homeward.altar.step();
    if (more === false) this.ahead(this.homeward.altar.root);
    return more !== null;
  }
  private furnishT = 0;
  /** While that goes on: each thing in its turn, and then the portals, once you are where you can see them. */
  private turning(dt: number) {
    const { skiff: s, home, rig } = this;
    if (this.dawn.update(dt)) {
      home.risen();
      this.keeper.relearn();
    }
    if (!this.opened && this.dawn.r > 300 && !this.warden.fleeing && s.pos.y > CFG.seaY + 8) {
      this.opened = true;
      const at = home.burst(this.progress);
      this.opening = at && { at, t: 0 };
    }
    const o = this.opening;
    if (!o) return;
    if ((o.t += dt) > 3.6) this.opening = null;
    // the view comes round to the first of them, for as long as nobody turns it. Not while Plane has the ship under way, as it flies where the view goes
    if (!this.flying || rig.still < 0.4 || Math.abs(rig.over) > 0.02 || (this.helm.plane && this.helm.lever)) return;
    _aim.set(o.at.x, o.at.y, o.at.z).sub(s.pos);
    const k = smooth(0.4, 1.2, rig.still) * smooth(0, 0.6, o.t) * smooth(3.6, 3, o.t) * dt;
    rig.yaw = this.inp.yaw = wrapAngle(rig.yaw + clamp(wrapAngle(Math.atan2(-_aim.x, -_aim.z) - rig.yaw) * 1.8, -1.2, 1.2) * k);
    rig.pitch = this.inp.pitch = rig.pitch + clamp(clamp(Math.atan2(_aim.y, Math.hypot(_aim.x, _aim.z)), -0.3, 0.5) - rig.pitch, -0.5, 0.5) * k;
  }
  /** The world you are in, past Skyhenge and home (lands.ts), and the ones that have been made so far. Each is made when somebody first goes there. */
  land: Land | null = null;
  readonly lands: Partial<Record<LevelId, Land>> = {};
  private readonly makers: Partial<Record<LevelId, Maker>> = { ...READY };
  /** Where the ship is being pushed, for the passage: right and up. */
  private get push() {
    const { inp, helm } = this;
    return helm.plane ? helm.stick : { x: -inp.steer, y: inp.lift + inp.throttle * 0.2 }; // nearly everyone flies in with the stick held forward
  }
  private readonly coming: Partial<Record<LevelId, Promise<boolean>>> = {};
  /** The ones that are being built. One that was left half done is gone on with the next time. */
  private readonly works: Partial<Record<LevelId, Works<Land>>> = {};
  /** Loads the file a world comes in. False if it can't be had. */
  fetch(id: LevelId) {
    const from = LOADS[id];
    if (!from) return Promise.resolve(!!this.makers[id]);
    return (this.coming[id] ??= from.load().then(
      m => !!(this.makers[id] = m),
      () => {
        delete this.coming[id];
        return false;
      },
    ));
  }
  /** Builds a world for about `ms` milliseconds. True once it is there. */
  private build(id: LevelId, ms: number) {
    if (this.lands[id]) return true;
    const work = (this.works[id] ??= new Works(this.makers[id]!(this)));
    if (!work.step(ms, ms === Infinity)) return false;
    const land = (this.lands[id] = work.made!);
    this.targets.push(...land.marks);
    delete this.works[id];
    return true;
  }

  /* ---- from one world to another ---- */
  /** The level at the far end of the passage, and what is still being drawn unseen for it. */
  private bound: LevelId | 'home' | null = null;
  private drawing: Works<true> | null = null;
  private lost = false;
  /** Through a portal: into the passage, where the world on the other side is loaded, built and got ready while you fly. Home is always there. */
  private depart(id: LevelId | 'home') {
    const { skiff: s, home } = this,
      to = id === 'home' ? id : home.vista(id);
    this.going = null;
    this.bound = id;
    this.drawing = null;
    this.lost = false;
    this.inp.fire = this.inp.boost = this.bombHeld = false;
    this.fx.clear();
    this.passage.ship.copy(s.view);
    this.passage.begin(this.camera, [s.root, ...s.trails.map(t => t.mesh)], to, home.portals.shows(to), PALE[to]);
    s.ahead = s.yawRate = 0;
    s.yaw = this.rig.yaw + wrapAngle(s.yaw - this.rig.yaw);
    this.shafts.power = 0;
    document.body.classList.add('passing');
    this.audio.passage(true);
    if (id !== 'home' && LOADS[id]) void this.fetch(id).then(ok => (this.lost ||= !ok));
  }
  private leavePassage() {
    this.passage.finish(this.camera);
    this.drawing = null;
    this.shafts.power = this.look.shafts ? 0.45 : 0;
    document.body.classList.remove('passing');
    this.audio.passage(false);
    this.slow = this.ema = 0; // what it took to build a world says nothing about how fast the game runs
  }
  /** Whether what lies ahead can be flown into. Does a little of what is left, so that the picture goes on moving. */
  private prepared(id: LevelId | 'home') {
    if (id === 'home') return true;
    if (!this.makers[id] || !this.build(id, SLICE)) return false;
    return (this.drawing ??= new Works(this.readying.fresh(this.composer.renderTarget2))).step(SLICE);
  }
  /** Where one can go home from as things stand. In Skyhenge that is where a run begins, for those who have a home, until its bosses wake. */
  private exits(): readonly Exit[] | null {
    if (this.land) return this.land.exits?.() ?? null;
    return this.progress.home && !this.drill && (this.stage === 'canyon' || this.stage === 'islands') ? LEAVE : null;
  }
  /** One picture of the passage, in place of everything the game does otherwise. */
  private pass(dt: number) {
    const { passage: p, skiff: s, camera: cam } = this,
      id = this.bound!,
      f = this.grade.uniforms;
    TIME.value += dt;
    if (this.lost && id !== 'home') return this.turnBack(id);
    if (!p.ready) p.ready = this.prepared(id);
    this.readInput(dt);
    const { x, y } = this.push;
    p.update(dt, x, y);
    if (p.over) return this.emerge(id);
    p.aim(cam);
    const fov = Math.max(CAMERA.fov, this.rig.uprightFov);
    cam.fov = damp(cam.fov, fov + (CALM ? 0 : 10) * p.rush, 4, dt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // the ship flies flat out, and leans into where it is pushed
    s.vel.subVectors(p.ship, s.pos).multiplyScalar(1 / Math.max(dt, 1e-3));
    s.pos.copy(p.ship);
    s.fwd = s.speed = s.st.boost;
    s.side = p.slide.x * 3;
    s.steer = damp(s.steer, x, 6, dt);
    s.nose = damp(s.nose, clamp(p.slide.y * 0.03, -0.4, 0.4), 6, dt);
    s.over = damp(s.over, 0, 5, dt);
    s.yaw += wrapAngle(p.yaw - s.yaw) * (1 - Math.exp(-5 * dt));
    s.accel = s.yawRate = s.ahead = 0;
    s.boosting = true;
    s.pose(dt);
    s.trail(dt, cam.position);
    this.world.followSun(s.view, -Math.sin(p.yaw), -Math.cos(p.yaw));
    this.world.followRim(cam);
    f.uFast.value = damp(f.uFast.value, CALM ? 0 : 0.7 * p.rush, 6, dt);
    f.uVeil.value = p.blank * 1.12;
    (f.uPale.value as THREE.Vector4).set(p.pale.x, p.pale.y, p.pale.z, 1);
    this.haze = f.uHurt.value = 0;
    f.uRip.value.w = 0;
    for (const k of ['uMist', 'uWet', 'uHeat', 'uAir']) (f[k].value as THREE.Vector2).set(0, 0);
    this.audio.play(...this.tune);
    this.audio.engine(s.kind, { go: 1, hold: 1, rush: 0, wound: 0, spin: s.spool }, 1, s.boostVis, 0, 1, this.flowVis, true);
  }
  /** For a moment there is nothing to see but light. It goes by itself. */
  dazzle(r: number, g: number, b: number) {
    this.haze = this.grade.uniforms.uVeil.value = 1.12;
    (this.grade.uniforms.uPale.value as THREE.Vector4).set(r, g, b, 1);
  }
  /** Out of the light, into the world it led to. */
  private emerge(id: LevelId | 'home') {
    if (id === 'home') {
      this.goHome();
      return this.fly(PALE.home);
    }
    const from = this.onward ?? this.leftIn(id);
    this.leavePassage();
    if (!from && savedPlace()?.land === id && this.progress.done(id)) keepPlace(null); // whoever goes to look round the free world has let go of it
    this.go(id, from ? { from } : {});
    if (this.stage !== 'home') this.fly(PALE[this.home.vista(id)]); // or it could not be started
  }
  /** Out of the light, and still flying. */
  private fly(pale: readonly [r: number, g: number, b: number]) {
    const s = this.skiff;
    this.dazzle(...pale);
    s.vel.set(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)).multiplyScalar(s.st.cruise * 0.7);
    this.rig.punch(8);
    this.audio.arrive(); // the first picture is the slow one, and it is all white
  }
  /** What is on the other side can't be had. You come back out of the portal you went into. */
  private turnBack(id: LevelId) {
    const out = this.home.outOf(id)!,
      s = this.skiff;
    this.bound = this.onward = null;
    this.leavePassage();
    s.reset(out.x, out.z, out.yaw);
    s.pos.y = s.mark.y = out.y;
    this.rig.yaw = this.inp.yaw = out.yaw;
    this.rig.pitch = this.inp.pitch = out.pitch;
    this.rig.upright();
    this.rig.snap = true;
    this.haze = 1;
    this.hud.toast(`${LOADS[id]?.name ?? id} did not load. *Close the game and open it again*`);
  }
  /** Into another world. A run you may have waiting in Skyhenge is left as it is. */
  go(id: LevelId, how: Entry = {}) {
    if (!this.primed || !this.makers[id]) return;
    const fresh = this.phase === STATE.TITLE,
      { from } = how,
      place = from ?? (how.late ? this.place : null); // starting the chase again gives nothing up
    this.audio.unlock();
    this.audio.suspend(false);
    this.reset();
    if (this.skinOn !== this.locker.of(this.ship)) this.dress(this.locker.of(this.ship));
    this.checkpoint = null;
    this.crystals.clear(CRYSTALS.map((_, i) => i));
    if (!this.lands[id]) {
      this.build(id, Infinity);
      this.ahead(this.scene);
    }
    const land = (this.land = this.lands[id]!);
    this.level = id;
    this.stage = 'away';
    this.place = place;
    if (from) {
      this.score = from.score;
      this.flowPeak = from.flow;
      keepPlace(from); // it is what was flown last now
    }
    this.rig.pitch = this.inp.pitch = land.enter(how);
    this.rig.upright();
    this.rig.yaw = this.inp.yaw = this.skiff.yaw;
    this.arrive(fresh);
    if (fresh) this.audio.whoosh(0.4);
  }
  /** The last of every way in: the screens change, the lens comes round to the ship, and the clock on the wall starts from now. */
  private arrive(fresh: boolean, left = 0) {
    this.fsm.leave(STATE.PLAYING);
    this.belowSigns();
    this.rig.blend = fresh ? 0 : 1;
    this.rig.snap = true;
    this.hud.reset();
    this.hud.count(left);
    this.mouse = false;
    this.last = performance.now();
    this.cursor.x = this.cursor.y = 0;
    this.holdMouse();
    this.face.at = this.face.last = null;
  }
  /** Puts up a boss's name and what it has left, or takes that down. */
  boss(name: string | null) {
    if (name) getEl('bossName').textContent = name;
    getEl('boss').classList.toggle('on', !!name);
    document.body.classList.toggle('fight', !!name);
  }
  /** Everything that only happens at home. */
  private atHome(dt: number) {
    const s = this.skiff;
    this.turning(dt);
    this.home.update(dt, s.pos);
    const { flock, stray } = this.home;
    flock.update(dt, s.pos, this.foes, this.drones.list.find(q => q.home === SPAR)!);
    if (stray.leading) for (const q of flock.flying) if (q.state === 'patrol' || q.state === 'roam') q.cool = Math.max(q.cool, 2); // they let you follow the fox in peace
    const k = this.home.boarding(s.pos);
    if (k && !s.dead) k === this.ship ? this.reskin() : this.trade(k);
    if (this.fsm.inControl && this.home.primer.met(s.pos)) this.askLesson();
    if (this.fsm.inControl && this.home.forging(s.pos)) this.openForge();
    if (this.fsm.inControl && this.dusk < 0 && this.home.encore.met(s.pos)) this.askSky();
    if (this.dusk >= 0 && this.eclipse === 1) this.going = 'skyhenge';
  }
  /** Yes to Skyhenge: the sky goes dark, and once it is, the run begins. */
  private darken() {
    this.resume();
    this.dusk = 0;
    this.eclipseTo = 1;
    this.home.encore.call();
    this.audio.swallow(AGAIN.x, AGAIN.z, 1);
    this.rig.punch(4);
  }
  /** The line at the top of the screen at home. */
  private homeSign() {
    if (this.skiff.pos.y < CFG.seaY) return ''; // under the clouds there is nothing to name
    const s = this.home.sign(this.skiff.pos, this.rig.aim);
    if (!s) return '';
    if ('primer' in s) return 'The tutorial: fly to the obelisk to play it';
    if ('forge' in s) return 'The forge: fly in to upgrade your ship';
    if ('ship' in s) {
      const { name, relic } = CHASSIS_CONFIGS[s.ship];
      if (s.own) return this.skinOn === 'relic' ? `Fly through the ${name} to change back` : `Fly through ${relic} to wake it`;
      return `Fly through the ${name} to take it`;
    }
    if ('again' in s) return this.waiting ? 'Go on with your run' : 'Play Skyhenge again';
    if (s.open) return `${title(s.door!)}: fly through to ${this.progress.done(s.door as LevelId) ? 'look around' : this.leftIn(s.door as LevelId) ? 'go on with your run' : 'start'}`;
    if (s.door === 'end') return 'Win every world to open this';
    return s.door ? `${title(s.door)} is not open yet` : 'Not open yet';
  }
  /** A skin has been found. It is yours from then on, whatever becomes of the ship while it comes, and you fly it once it is in: see `become`. */
  found(k: ChassisId) {
    if (this.locker.earn(k, 'found')) this.home.stock(this.locker, this.progress);
  }
  /** What has just been won is what you fly from here on, wherever you are, with every upgrade it has: a ship, or a skin on its ship. */
  become(k: ChassisId, skin: Skin = this.locker.of(k)) {
    if (this.skiff.dead || !this.progress.has(k) || (skin === 'relic' && !this.locker.has(k))) return;
    if (k !== this.ship) {
      this.locker.wear(k, skin);
      this.trade(k);
      if (skin === 'relic') this.audio.wakeSkin(true);
    } else if (skin !== this.skinOn) this.reskin();
  }
  /** Out of one ship and into another, without stopping. */
  private trade(k: ChassisId) {
    const p = this.skiff.pos,
      [r, g, b] = CHASSIS_CONFIGS[k].glow;
    this.home.trade(k, () => this.pick(k, true), this.locker, this.progress);
    if (this.home.on) this.home.carve(this.steps());
    keepShip(k);
    this.skiff.board();
    this.heat = this.lanceK = this.lanceHold = 0;
    this.heatOn = null;
    this.bay.salvo.beam.on = false; // only a Halo would put it out
    this.bombT = 0;
    this.rollBuffer = this.bombBuffer = 0;
    // two hoops of light close on the new hull from either end and leave as sparks
    this.audio.boardShip();
    this.rig.punch(5);
    for (let i = 0; i < 48; i++) {
      const a = (i / 24) * TAU,
        end = i < 24 ? 1 : -1,
        f = this.rig.aim;
      this.fx.spark(p.x + f.x * 7 * end + Math.cos(a) * 3.2, p.y + Math.sin(a) * 3.2, p.z + f.z * 7 * end, this.skiff.vel.x - f.x * 24 * end, this.skiff.vel.y, this.skiff.vel.z - f.z * 24 * end, 0.32, 0.13, r + 0.5, g + 0.5, b + 0.5, 0, 0);
    }
  }
  /** Through the place of the ship you are in: the stone breaks off it and its creature is underneath, or it closes up again. */
  private reskin() {
    const k = this.ship,
      up = this.skinOn !== 'relic';
    const { glow } = CHASSIS_CONFIGS[k],
      { pos: p, vel: v } = this.skiff;
    this.home.trade(k, () => this.dress(up ? 'relic' : 'craft'), this.locker, this.progress);
    this.audio.wakeSkin(up);
    this.rig.punch(up ? 6 : 3);
    for (let i = 0; i < 46; i++) {
      const a = rand(TAU),
        e = Math.asin(rand(-1, 1)),
        x = Math.cos(a) * Math.cos(e),
        y = Math.sin(e),
        z = Math.sin(a) * Math.cos(e),
        far = up ? 1.6 : rand(8, 11),
        out = up ? rand(9, 26) : -far / 0.42, // the stones all arrive at once
        grey = rand(0.42, 0.62);
      this.fx.shard(p.x + x * far, p.y + y * far, p.z + z * far, v.x + x * out, v.y + y * out + (up ? 4 : 0), v.z + z * out, up ? rand(0.6, 1.2) : 0.42, rand(0.3, up ? 0.85 : 0.6), grey, grey * 0.88, grey * 0.8);
      if (up) this.fx.spark(p.x + x * 2, p.y + y * 2, p.z + z * 2, v.x + x * out * 0.6, v.y + y * out * 0.6, v.z + z * out * 0.6, rand(0.4, 0.9), 0.16, glow[0] * 2 + 0.4, glow[1] * 2 + 0.4, glow[2] * 2 + 0.4, 0, 0.6);
    }
  }
  /** Through an open portal, or turned back by a shut one. */
  private portals() {
    const s = this.skiff,
      met = this.home.cross(s.pos, _aim);
    if (!met) return;
    if ('enter' in met) {
      this.going = met.enter;
      return;
    }
    this.shove(_aim.x, 0, _aim.z, met.deep, 0.6);
    if (!met.first) return;
    this.audio.thud(0.5);
    this.rig.shake(0.2);
    const [r, g, b] = met.at === 'icehenge' ? [0.7, 0.85, 1] : met.at === 'starhenge' ? [0.78, 0.68, 1] : met.at === 'sandhenge' ? [0.95, 0.68, 0.36] : [0.55, 0.48, 0.42]; // frost, stardust, sand, or dust
    for (let i = 0; i < 12; i++)
      this.fx.puff(s.pos.x - _aim.x * 2 + rand(-2, 2), s.pos.y + rand(-2, 2), s.pos.z - _aim.z * 2 + rand(-2, 2), _aim.x * rand(3, 9), rand(-1, 3), _aim.z * rand(3, 9), rand(0.4, 0.8), rand(0.3, 0.7), r, g, b);
  }
  /** Out of the mountain: the run begins here, with a whole ship and nothing on the score. */
  private surfaced() {
    const s = this.skiff;
    this.tunnel.out = true;
    if (this.drill) return this.drilled();
    keepTunnel();
    this.charges = this.bombT = 0;
    this.score = this.elapsed = this.shots = this.hits = this.ringsHit = this.ringChain = this.streak = 0;
    this.flowPts = this.flowT = 0;
    this.flowPeak = this.flowVis = 1;
    this.lavaToll = 0;
    s.hull = s.st.hull;
    s.boost = s.st.cell;
    // no message here: the dragon in its chains speaks for itself, and the goal line comes up with what to do
    this.belowSigns();
    this.rig.punch(9);
    this.rig.shake(0.5);
    this.audio.whoosh(0.8);
    this.audio.crumble();
    const c = this.tunnel.at(this.tunnel.long);
    for (let i = 0; i < 60; i++) {
      const a = rand(TAU),
        r = Math.sqrt(Math.random());
      this.fx.puff(c.x + Math.cos(a) * r * 18, c.y + Math.sin(a) * r * 16, c.z - rand(2, 8), rand(-9, 9), rand(-3, 9), rand(-34, -8), rand(1.2, 2.6), rand(3, 7), 0.42, 0.29, 0.25);
    }
    this.fx.shock(c.x, c.y, c.z - 4, 34, 0.7, 2.6, 1.2, 0.5, false);
  }
  /** The tutorial has been played again as far as the canyon: a look at it and at the dragon, and then back. */
  private drilled() {
    this.skiff.whole = true;
    this.drillT = 1e-3;
    this.hud.hold('');
    this.rig.punch(9);
    this.rig.shake(0.5);
    this.audio.whoosh(0.8);
    this.audio.crumble();
  }
  private drillOver() {
    const from = this.drill;
    getEl('dark').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
    if (from === 'home') return this.goHome();
    this.toTitle();
    this.menu.turn('options');
    this.menu.open('settings', getEl('learn'));
  }
  /** The story before the first run, once it is here and built. */
  prelude: Prelude | null = null;
  private telling: Works<Prelude> | null = null;
  /** Then the graphics chip is given what is in it, so that no picture of it has to wait for that. */
  private warming: Works<true> | null = null;
  private asked: Promise<void> | null = null;
  /** This save's first run is still to come, which begins in the vault. */
  private get untold() {
    return !knowsTunnel() && !this.progress.home;
  }
  /** What is pressed right now, by whatever hand: the story is left by holding any of it. */
  private readonly touches = new Set<number>();
  get held() {
    return this.touches.size + this.keys.size + this.pad.pressed > 0;
  }
  /** Tells the story. What there was no time to build of it on the menu is built now, behind the dark that a run begins with; if it isn't even here
      yet, the run goes on without it. */
  private tell() {
    this.prelude ??= this.telling?.finish() ?? null;
    this.telling = this.warming = null;
    this.prelude?.begin();
  }
  /** Gets the story ready while the menu is up, a little at a time. It is only for whoever is going to see it. */
  private readStory(ms: number) {
    if (this.warming?.step(ms)) this.warming = null;
    if (this.prelude || !this.untold || knowsStory()) return;
    this.asked ??= import('./prelude').then(
      m => void (this.telling = new Works(m.Prelude.make(this))),
      () => void (this.asked = null),
    );
    if (!this.telling?.step(ms)) return;
    this.prelude = this.telling.made;
    this.telling = null;
    this.warming = new Works(this.readying.fresh(this.composer.renderTarget2));
  }
  /** The ship has not been woken yet, so there is nothing to fly. */
  get asleep() {
    return this.below && this.tunnel.vault.asleep;
  }
  /** Any press while it sleeps: the opening goes on to its next part, and the story before it takes being held. Returns whether it was used up by that. */
  stir() {
    if (!this.asleep || !this.fsm.inControl) return false;
    if (!this.prelude?.on) this.tunnel.vault.hurry();
    return true;
  }
  /** The tutorial can be left at any time. It counts as done, and the next thing is what would have come after it. While the ship sleeps a press
      only hurries that along, and the button to leave comes with the ship; the pause screen has it all along. */
  get skippable() {
    return this.below && (this.tunnel.t > 0.3 || this.fsm.is(STATE.PAUSED));
  }
  skipTunnel() {
    if (!this.skippable || (!this.fsm.inControl && !this.fsm.is(STATE.PAUSED))) return;
    if (this.drill) return this.drillOver();
    keepTunnel();
    getEl('dark').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-out' });
    this.start();
  }
  /** What the screen shows of a run is hidden while there is none yet. */
  private belowSigns() {
    document.body.classList.toggle('below', this.below || !!this.drill);
    if (!this.below) this.hud.hold('');
    document.body.classList.toggle('skips', this.skippable);
    document.body.classList.toggle('asleep', this.asleep);
    this.lessonSigns();
  }
  /** The buttons whose lesson is still to come are there, but unlit. */
  private lessonSigns() {
    for (const what of ['boost', 'bomb'] as const) document.body.classList.toggle(`no-${what}`, !this.tunnel.lit(what));
  }
  /** Once a frame in the tunnel, and just after it. */
  private inTunnel(dt: number) {
    const c = this.tunnel,
      s = this.skiff,
      k = this.keeper;
    if (!c.on) return;
    if (this.prelude?.on) this.prelude.update(dt);
    else c.update(dt, this);
    this.lessonSigns();
    document.body.classList.toggle('skips', this.skippable);
    if (document.body.classList.toggle('asleep', this.asleep)) {
      // whatever a hand does to the view meanwhile, it is the ship's when it wakes
      this.rig.yaw = this.inp.yaw = s.yaw;
      this.rig.pitch = this.inp.pitch = 0;
      this.rollBuffer = this.bombBuffer = 0;
    }
    if (c.nod) {
      this.rig.pitch = this.inp.pitch = clamp(this.rig.pitch + c.nod, LOOK.down, LOOK.up);
      c.nod = 0;
    }
    if (!c.out) {
      s.hull = Math.max(s.hull, s.st.hull * 0.42); // nobody is lost down here
      if (!this.sighted && c.long - c.s < 70) {
        this.sighted = 1;
        k.vision(s, REVEAL[0], REVEAL[1]);
      }
      if (s.pos.z < MOUTH.z + 1) this.surfaced();
    }
    if (this.sighted) {
      this.sighted += dt;
      if (this.sighted > 5.2) k.sink();
      if (k.gone || this.sighted > 9) {
        k.reset(true);
        this.sighted = 0;
      }
    }
    if (c.out && s.pos.z < MOUTH.z - 60 && !this.sighted) {
      c.end();
      this.bay.pickups.deepen(false);
    }
  }
  pause(why = '') {
    if (!this.fsm.pause()) return;
    const c = this.checkpoint,
      here = this.stage === 'home';
    getEl('again1').hidden = here;
    getEl('skip1').hidden = !this.skippable;
    getEl('pauseSay').textContent = this.land ? `${why} ${this.land.warning()} ${this.place && !canSave ? 'This browser blocks saving, so that only lasts until you close the page.' : ''}`.trim() : here ? `${why} Fly up to the dark crystal to ${this.waiting ? 'go on with your run' : 'play Skyhenge again'}.`.trim() : this.drill ? `${why} This is only the tutorial. Your save stays as it is.`.trim() : `${why} The clock is stopped. ${
      !c
        ? savedRun()
          ? 'Your saved run is kept until you break a crystal in this one.'
          : 'Break a crystal to save your place.'
        : !canSave
          ? 'This browser blocks saving, so your place is lost when you close the page.'
          : c.at === 'keeper' || c.at === 'warden'
            ? `You will come back to the ${BOSS[c.at]}.`
            : `You will come back ${placeOf(c).replace(/^\w/, l => l.toLowerCase())}, with the crystals you broke still gone.`
    }`.trim();
    getEl('quit').textContent = c || this.place ? 'Save and quit' : 'Main menu';
    this.audio.suspend(true);
    this.keys.clear();
    this.mouse = this.bombHeld = false;
    getEl('resume').focus({ preventScroll: true });
  }
  resume() {
    if (!this.fsm.resume()) return;
    this.audio.suspend(false);
    this.last = performance.now();
    this.holdMouse();
  }
  /** The last canyon crystal wakes what was holding the clouds shut. */
  wakeKeeper() {
    this.stage = 'keeper';
    this.mark();
    this.keeper.summon(this.skiff);
    this.skiff.hull = Math.min(this.skiff.st.hull, this.skiff.hull + this.skiff.st.hull * 0.4);
    this.drones.dismiss();
    this.foes.release(-1);
    this.rig.shake(1);
    getEl('bossName').textContent = `The ${BOSS.keeper}`;
    getEl('boss').classList.add('on');
  }
  /** Lava is too hot to skim. From `lavaWarn` metres over it the heat shows and is heard: cinders climb past the hull, the
      air wavers, a fire roars. Under `lavaBurn` the hull burns, again and again for as long as it stays down, and each burn
      throws the ship back up. Rock beside the lava is safe at any height. */
  lava(dt: number, playing: boolean) {
    const s = this.skiff,
      p = s.pos,
      { warren } = this.world,
      below = !!warren?.has(p.x, p.y, p.z),
      bed = below ? warren!.lava(p) : CFG.lavaY, // in the tunnels under the canyon it lies at any height
      level = bed ?? CFG.lavaY,
      up = p.y - level,
      over = (below ? bed !== null : s.g < CFG.lavaY + 0.3 && !warren?.over(p.x, p.z)) && !s.dead;
    this.lavaHeat = over ? smooth(CFG.lavaWarn, CFG.lavaBurn, up) : 0;
    this.burnT -= dt;
    // the hull stays alight for a moment after a burn: fat flames that lag behind it, then smoke as it cools
    if (s.scald > 0.08 && !s.dead) {
      this.flameT += dt * (s.scald > 0.45 ? 70 : 26);
      while (this.flameT > 1) {
        this.flameT--;
        const x = p.x + rand(-1.3, 1.3),
          z = p.z + rand(-1.3, 1.3);
        if (s.scald > 0.45) this.fx.spark(x, p.y + rand(-0.2, 0.7), z, s.vel.x * 0.55 + rand(-2, 2), rand(4, 9), s.vel.z * 0.55 + rand(-2, 2), rand(0.18, 0.4), rand(0.24, 0.42), 3.6, rand(0.9, 2), 0.16, -9, 2.4);
        else {
          const d = rand(0.03, 0.09);
          this.fx.puff(x, p.y + 0.5, z, s.vel.x * 0.3 + rand(-1, 1), rand(2.5, 5), s.vel.z * 0.3 + rand(-1, 1), rand(0.6, 1.1), rand(0.35, 0.7), d, d, d);
        }
      }
    }
    if (!this.lavaHeat) return;
    // cinders drift up off the lava all round the ship, slow and wandering, thicker the lower it flies
    this.emberT += dt * this.lavaHeat * 55;
    while (this.emberT > 1) {
      this.emberT--;
      const a = rand(TAU),
        R = rand(1, 9);
      this.fx.spark(p.x + s.vel.x * 0.25 + Math.cos(a) * R, level + rand(0.2, 1.2), p.z + s.vel.z * 0.25 + Math.sin(a) * R, rand(-2.5, 2.5), rand(3, 8), rand(-2.5, 2.5), rand(0.9, 1.8), rand(0.09, 0.2), 3.4, rand(0.8, 1.9), 0.2, -1.5, 0.5);
    }
    if (!playing || up >= (below ? CFG.lavaBurn * 0.6 : CFG.lavaBurn) || this.burnT > 0 || !s.burn(CFG.lavaHurt)) return;
    this.burnT = CFG.lavaEvery;
    this.lavaToll += CFG.lavaHurt;
    this.lavaLast = true;
    this.heatVis = 1.5;
    // thrown back up the way a wind column lifts, straight up whichever way the view points: first whatever was taking it
    // down is stopped, then the lift is added. Lift fades by itself, so a ship that is still being pushed down comes back
    const sink = s.vel.y - s.climb - s.lift;
    if (sink < 0) s.vel.y -= sink;
    if (s.climb < 0) ((s.vel.y -= s.climb), (s.climb = 0));
    if (s.lift < CFG.lavaKick) ((s.vel.y += CFG.lavaKick - s.lift), (s.lift = CFG.lavaKick));
    this.breakFlow();
    this.rig.shake(0.3);
    this.audio.sizzle();
    // a tongue of fire jumps from the lava to the hull and folds round it
    this.fx.flash(p.x, p.y - 0.6, p.z, 7, 0.22, 3.6, 1.3, 0.2);
    for (let i = 0; i < 26; i++) {
      const k = i / 26,
        a = k * 9 + rand(0.5),
        R = 0.4 + k * 1.5;
      this.fx.spark(p.x + Math.cos(a) * R, lerp(level + 0.3, p.y + 0.4, k), p.z + Math.sin(a) * R, s.vel.x * 0.5 - Math.sin(a) * 5, rand(9, 20), s.vel.z * 0.5 + Math.cos(a) * 5, rand(0.25, 0.5), rand(0.3, 0.5), 3.8, 1 + k * 1.6, 0.14, -6, 2);
    }
  }
  /** Flying through a waterfall: it slaps the hull down and takes a little speed, the ship shelters the water below it so a gap
      opens and drops away, spray is flung ahead, and the hull comes out shining and dripping. It never carries a ship off:
      the push is spent in half a second, so one that hovers in the water stays where it is. */
  water(dt: number) {
    const s = this.skiff,
      p = s.pos,
      f = s.dead ? null : this.world.water.at(p),
      v = s.vel;
    if (f && f !== this.under) {
      this.world.water.open(p);
      const hard = clamp(s.speed / 45, 0.25, 1.4);
      this.press = 1;
      if (this.flying) {
        v.multiplyScalar(0.93);
        this.rig.shake(0.16 * hard);
      }
      this.audio.splash();
      this.fx.flash(p.x, p.y + 0.5, p.z, 2.4, 0.12, 0.3, 0.37, 0.44);
      // a crown of drops: along the sheet, up over the hull, and on with it the way it was going
      for (let i = 0; i < 44; i++) {
        const a = rand(TAU),
          k = rand(4, 13) * hard;
        this.fx.spark(p.x + rand(-1, 1), p.y + rand(-0.6, 1), p.z + rand(-1, 1), v.x * rand(0.55, 1.05) - f.s * Math.cos(a) * k, v.y * 0.4 + Math.sin(a) * k + 4, v.z * rand(0.55, 1.05) + f.c * Math.cos(a) * k, rand(0.45, 1), rand(0.035, 0.09), 0.78, 0.92, 1.08, 24, 0.7);
      }
      for (let i = 0; i < 4; i++) this.fx.puff(p.x + rand(-1.5, 1.5), p.y + rand(-1, 1.5), p.z + rand(-1.5, 1.5), v.x * 0.35 + rand(-4, 4), rand(1, 5), v.z * 0.35 + rand(-4, 4), rand(0.3, 0.5), rand(0.3, 0.55), 0.95, 0.96, 1);
    }
    this.under = f;
    this.world.water.update(dt, f ? p : null);
    this.press = Math.max(0, this.press - dt * 2);
    if (f) {
      s.wet = 1;
      if (this.flying) v.y -= 34 * this.press * dt;
    }
    // drops streaming back off a wet hull
    if (s.wet > 0.06 && !s.dead) {
      this.dripT += dt * (f ? 120 : 50 * s.wet);
      while (this.dripT > 1) {
        this.dripT--;
        const w = s.vent[(Math.random() * 2) | 0],
          k = rand();
        this.fx.spark(lerp(w.x, p.x, k), lerp(w.y, p.y, k) + (f ? rand(0.2, 0.9) : rand(-0.3, 0.2)), lerp(w.z, p.z, k), v.x * 0.72 + rand(-2, 2) * (f ? 3 : 1), v.y * 0.7 + (f ? rand(2, 8) : rand(-1, 1)), v.z * 0.72 + rand(-2, 2) * (f ? 3 : 1), rand(0.3, 0.7), rand(0.03, 0.065), 0.72, 0.88, 1.06, 22, 0.6);
      }
    }
  }
  /** How deep in cloud a point is, 0 to 1, whoever's cloud it is. */
  private cloudAt(p: THREE.Vector3) {
    return this.land?.cloud ? this.land.cloud(p) : this.world.cloudAt(p);
  }
  /** Through the clouds, either way: they tear round the ship and close behind it, and mist clings to the hull a moment longer. */
  clouds(dt: number) {
    const s = this.skiff,
      thick = s.dead || this.phase === STATE.TITLE ? -1 : Math.max(this.cloudAt(s.pos), this.cloudAt(_nose.copy(s.pos).addScaledVector(s.vel, 0.12))); // its nose is in first
    if (this.mist.update(dt, s.pos, s.vel, this.camera.position, thick, this.fx.density * (CALM ? 0.5 : 1))) this.audio.cloud();
  }
  /** Steam and smoke part round the ship. The plumes do the drawing; this lays the wake they part along, and is what you hear. */
  vapour(dt: number) {
    const s = this.skiff,
      deep = s.pos.y < CFG.seaY,
      q = deep && !s.dead ? this.world.plumes.at(s.pos) : null;
    if (q && q !== this.inPlume && s.speed > 8) this.audio.vapour(q.kind === 1);
    this.inPlume = q;
    const t = this.lock;
    this.world.plumes.update(dt, s.pos, s.vel, deep && !s.dead, t ? t.pos : this.keeper.active ? this.keeper.focus : null);
  }
  /** Burned by the Dragon: caught as it bursts out of the lava, in its breath, in its jaws, or by lava it threw. */
  scorch(from: THREE.Vector3, dmg: number, push = 30, lift = 26) {
    const s = this.skiff,
      d = _nose.copy(s.pos).sub(from).setY(0).normalize();
    if (!s.damage(dmg, d.x, d.z)) return;
    s.vel.addScaledVector(d, push);
    s.vel.y += lift;
    this.audio.zap();
  }
  keeperHit(c: BossPart, dmg: number) {
    const was = c.alive;
    this.score += 25;
    this.audio.tick();
    const over = this.keeper.hurt(c, dmg);
    if (c.role === 'plate' && was && !c.alive) {
      this.fx.blast(c.pos.x, c.pos.y, c.pos.z, 0, 0);
      this.audio.shieldBreak(c.pos.x, c.pos.z);
      this.rig.shake(0.4);
      this.burst(0.7);
      this.earn(400);
      this.pay(PAY.part, c.pos);
      this.fuel();
      const s = this.skiff;
      s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.12);
      const left = this.keeper.platesLeft;
      this.addFlow(1, left ? `${left} SHACKLE${left > 1 ? 'S' : ''} LEFT` : 'NOW THE NECK CRYSTAL');
    }
    if (over) {
      this.audio.stagger();
      this.hitstop = CFG.hitstop * 2;
      this.rig.shake(1);
      this.addFlow(2, 'DRAGON FREED');
      this.earn(2500);
      this.pay(PAY.freed, c.pos);
      this.lock = null;
      getEl('boss').classList.remove('on');
      this.audio.strain();
    }
  }
  /** What a win gives, and what the save makes of it. */
  beaten(level: LevelId) {
    const { progress } = this,
      had = progress.ships;
    this.earned = this.locker.earn(this.ship);
    this.first = progress.beat(level);
    this.won = progress.ships.find(k => !had.includes(k)) ?? null;
  }
  /** The same for a world that goes on round you afterwards: what it came to is up for a few seconds over the view. */
  cleared(level: LevelId) {
    this.place = null;
    if (savedPlace()?.land === level) keepPlace(null);
    this.beaten(level);
    this.owed();
    this.hud.arm();
    const { won } = this;
    this.hud.won({ score: this.score, gains: won ? [{ glyph: glyphOf(won), text: `New ship: ${CHASSIS_CONFIGS[won].name}` }] : [] });
    this.won = null;
    // you fly it at once, or the skin this ship has won. When the Titan falls home comes up round you, with all of them on their stands
    const next = won ?? (this.earned ? this.ship : null);
    if (next && level !== 'skyhenge') this.bay.later(NEXT, () => this.become(next, won ? undefined : 'relic'));
  }
  /** Something hidden has been found. It pays once in a save, and that is all: nothing is said of it, and nothing on any screen tells that there is something to find. */
  find(id: FindId, pay: number = PAY.secret, at = this.skiff.pos) {
    if (this.drill || !this.progress.find(id) || !pay) return;
    this.shop.gain(pay);
    this.runes.spawn(at, pay);
  }
  /** What was beaten last, which the picture turns to. */
  get fallen() {
    return this.land?.fallen ?? this.warden.home;
  }
  /** A plug goes: slabs of it fly, with a burst of fire, a ring over the ground and a shake that fades with distance. The volcano's door
      blows outward, and then its crater blows, up into the sky, biggest of all. */
  ventBlown(v: Vent) {
    const { x, y, z, r, way } = v,
      crater = v === this.world.airways?.mouth,
      far = this.skiff.pos.distanceTo(_nose.set(x, y, z));
    this.audio.vent(x, z);
    this.rig.shake(clamp(1.1 - far / 170, crater ? 0.6 : 0.12, 0.8));
    this.fx.flash(x, y + 6, z, crater ? 60 : 26, crater ? 0.6 : 0.35, 3.2, 1.3, 0.3);
    if (crater) for (const [up, R] of [[24, 130], [60, 80]]) this.fx.shock(x, y + up, z, R, 1.6, 2.4, 0.9, 0.25);
    else this.fx.shock(x + (way?.x ?? 0) * 8, y + 2, z + (way?.z ?? 0) * 8, r * 3.2, 0.9, 2.4, 0.9, 0.25);
    const n = crater ? 80 : far < 220 ? 46 : 16;
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        s = rand(4, 26);
      if (way) {
        // sideways out of the mountain
        const q = rand(26, 74);
        this.fx.spark(x - way.z * Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, z + way.x * Math.cos(a) * r * 0.7, way.x * q - way.z * Math.cos(a) * s, rand(0, 20) + Math.sin(a) * s, way.z * q + way.x * Math.cos(a) * s, rand(0.7, 1.7), rand(0.2, 0.5), 3.6, rand(0.9, 2), 0.2, 26, 0.6);
        if (i % 4 === 0) this.fx.puff(x - way.z * Math.cos(a) * r, y + Math.sin(a) * r, z + way.x * Math.cos(a) * r, way.x * 14, rand(2, 9), way.z * 14, rand(1, 1.9), rand(4, 7), 0.16, 0.1, 0.1);
        continue;
      }
      this.fx.spark(x + Math.cos(a) * r * 0.7, y + 1, z + Math.sin(a) * r * 0.7, Math.cos(a) * s, rand(26, 74) * (crater ? 1.4 : 1), Math.sin(a) * s, rand(0.7, 1.7) * (crater ? 1.6 : 1), rand(0.2, 0.5) * (crater ? 2.2 : 1), 3.6, rand(0.9, 2), 0.2, 26, 0.6);
      if (i % 4 === 0) this.fx.puff(x + Math.cos(a) * r, y + 1, z + Math.sin(a) * r, Math.cos(a) * 13, rand(4, 12), Math.sin(a) * 13, rand(1, 1.9), rand(3, 5.5), 0.16, 0.1, 0.1);
    }
  }
  /** The freed Dragon is gone up through the cloud layer: the clouds tear open, and the second half begins. */
  keeperDown() {
    this.shop.lend('fire');
    this.fit();
    this.hud.arm();
    const h = this.keeper.pos,
      s = this.skiff;
    this.stage = 'islands';
    s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.6);
    s.boost = s.st.cell;
    this.world.seal(false);
    this.world.chimneys?.release(_nose.set(DRAFT.x, 0, DRAFT.z)); // one after another, outward from the mountain
    this.crystals.wake(2);
    this.warden.watch();
    this.drones.wake();
    this.hud.count(this.crystals.left);
    this.mark();
    this.fx.flash(h.x, h.y, h.z, 40, 0.4, 3.4, 1.8, 0.7);
    this.fx.shock(h.x, h.y, h.z, 46, 1.8, 0.9, 1.9, 1.8);
    this.rig.shake(0.8);
    this.audio.fanfare();
  }
  /** The last crystal is gone, and the Titan comes down from over the islands. */
  summon() {
    this.stage = 'warden';
    this.mark();
    getEl('bossName').textContent = `The ${BOSS.warden}`;
    this.fsm.to(STATE.BOSS_INTRO);
    this.warden.summon();
    this.drones.dismiss();
    this.foes.release(-1);
    this.rig.shake(1);
    getEl('boss').classList.add('on');
  }
  /** The Void Titan moves the fight on. The goal line says where. */
  titanTurn(phase: TitanPhase) {
    if (phase === 'climb' || phase === 'dive' || phase === 'rise') {
      this.lock = null;
      this.rig.shake(0.7);
      const s = this.skiff;
      s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.25);
      s.boost = s.st.cell;
      this.audio.roar(true);
    }
  }
  /** The freed Dragon struck the core: a short opening for you. */
  allyStrike() {
    this.warden.stun();
    this.audio.stagger();
    this.rig.shake(0.3);
    this.addFlow(0.5, 'THE DRAGON STRIKES');
    this.coreHit(8);
  }
  nodeDown(n: TitanNode) {
    this.burst(1);
    this.fx.shatter(n.pos.x, n.pos.y, n.pos.z, 0, 0, this.shotDir);
    this.audio.boom(n.pos.x, n.pos.z);
    this.wave(n.pos, 0.8);
    this.hitstop = CFG.hitstop;
    this.rig.shake(0.4);
    this.streak++;
    const last = this.warden.loseNode(n);
    this.addFlow(
      1,
      last
        ? ''
        : `${this.warden.nodesLeft} ${this.warden.phase === 'anchors' ? 'ANCHOR' : 'PYLON'}${this.warden.nodesLeft > 1 ? 'S' : ''} LEFT`,
    );
    this.earn(600);
    this.pay(PAY.node, n.pos);
    this.souls.spawn(n.pos, false);
    if (last) {
      this.rig.shake(1);
      this.wave(this.warden.home, 1);
    }
  }
  coreHit(dmg: number) {
    if (this.flying && this.warden.core.alive && this.warden.harm(dmg)) this.win();
  }
  beamHit() {
    const s = this.skiff;
    if (s.safe > 0) return;
    if (s.damage(CFG.beamDamage, 0, 0)) {
      this.audio.zap();
      s.vel.multiplyScalar(0.7);
      for (let i = 0; i < 24; i++)
        this.fx.spark(
          s.pos.x + rand(-2, 2),
          s.pos.y + rand(-1, 1),
          s.pos.z + rand(-2, 2),
          rand(-22, 22),
          rand(-4, 22),
          rand(-22, 22),
          rand(0.2, 0.6),
          0.11,
          4,
          0.7,
          1.5,
        );
    }
  }
  /** The Void Titan falls. What it won is up for a few seconds over the view, and the run turns into home. */
  private win() {
    const h = this.warden.home;
    this.lock = null;
    this.eclipseTo = 0;
    this.warden.die();
    this.audio.boom();
    this.audio.stagger();
    this.audio.fanfare();
    this.audio.slow(true);
    this.rig.shake(1);
    this.wave(h, 1.6);
    this.earn(3000);
    this.pay(PAY.titan, h);
    this.score += Math.round(this.skiff.hull * 10);
    keepRun(null);
    this.cleared('skyhenge');
    this.turnHome();
  }
  /** The ship has just been lost, and what it had in the air is still there. It is put out before the next step: the blow may have come in the middle of this one. */
  private adrift = false;
  lose(why: Outcome) {
    this.scale = 0.35;
    if (why === 'hull' || why === 'storm') {
      const p = this.skiff.pos;
      this.skiff.dead = true;
      this.skiff.reveal(false);
      this.adrift = true;
      this.fx.shatter(p.x, p.y, p.z, this.skiff.vel.x, this.skiff.vel.z);
      this.audio.boom();
      this.rig.shake(1);
    }
    this.audio.fall();
    this.summary(why);
  }
  summary(why: Outcome) {
    this.triumph = why === 'win';
    const { land } = this,
      tale = land?.account(why === 'win'),
      left = this.crystals.left,
      total = CRYSTALS.length,
      n = this.stage === 'canyon' ? CANYON - left : this.stage === 'keeper' ? CANYON : total - left,
      won = why === 'win',
      boss = this.stage === 'warden';
    getEl('sHead').textContent = tale ? tale.head : 'Skiff lost';
    const waits = this.won && `You won the ${CHASSIS_CONFIGS[this.won].name}. It is waiting with your other ships at home.`;
    getEl('sSay').textContent = tale
      ? won
        ? waits || ''
        : tale.say
      : why === 'hull' && this.lavaLast
        ? 'The lava burned through the hull. When the air starts to waver you are too low: climb, and fly through rings to patch it up.'
        : this.stage === 'keeper'
          ? `The crystal behind its head had ${Math.ceil(this.keeper.health * 100)}% left. Send its shots back to stagger it, and stay clear of the boiling lava.`
          : boss
            ? this.warden.core.alive || this.warden.moving
              ? `The ${BOSS.warden} had ${Math.ceil(this.warden.health * 100)}% of its core left. Rolling a shot back hits far harder than the cannon.`
              : `${this.warden.nodesLeft} ${this.warden.phase === 'deep' ? 'pylon' : 'anchor'}${this.warden.nodesLeft > 1 ? 's' : ''} still fed the ${BOSS.warden}. Follow the tethers to find them, and stay off the marked paths.`
            : 'The hull gave out. Give the pillars some room, and fly through rings to patch it up.';
    const rows: [string, string | number, boolean?][] = [
      ...(tale
        ? tale.rows.map(([a, b]) => [a, b] as [string, string | number])
        : ([['Crystals', `${n} of ${total}`], ['Enemies down', this.drones.kills + this.foes.kills], ['Shots returned', this.drones.deflects], ['Rings', this.ringsHit]] as [string, string | number][])),
      ['Peak Flow', this.flowPeak + '×'],
      ['Accuracy', this.shots ? Math.round(Math.min(1, this.hits / this.shots) * 100) + '%' : '0%'],
      ['Hull', Math.round((this.skiff.hull / this.skiff.st.hull) * 100) + '%'],
      ['Runes', '+' + this.runesRun],
    ];
    getEl('sRows').replaceChildren(
      ...rows.concat([['Score', this.score.toLocaleString('en-US'), true]]).flatMap(([a, b, big]) => {
        const x = document.createElement('span'),
          y = document.createElement('b');
        x.textContent = a;
        y.textContent = String(b);
        if (big) x.className = y.className = 'big';
        return [x, y];
      }),
    );
    getEl('wear').hidden = !won || !this.earned || this.locker.of(this.ship) === 'relic'; // nothing to offer if it is on already
    getEl('wear').textContent = `Wear ${this.skiff.st.relic}`;
    const on = tale ? !!tale.carry : !!this.checkpoint;
    getEl('carry').hidden = !on && !won;
    const at = this.checkpoint?.at;
    getEl('carry').querySelector('span')!.textContent = won ? '' : tale?.carry ? ` ${tale.carry.say}` :
      at === 'keeper' || at === 'warden' ? ` from the ${BOSS[at]}` : this.checkpoint?.broken.length ? ' from the last crystal' : ' from the islands';
    getEl('upgrade').hidden = !this.shop.runes && !this.steps().some(Boolean);
    getEl('again2').hidden = this.first; // there is a home to see, or a new ship
    getEl('again2').classList.toggle('main', !on && !won);
    this.fsm.to(STATE.SUMMARY);
    getEl('boss').classList.remove('on');
  }

  /** A line under the field where a save is named. */
  note(text: string) {
    getEl('nameSay').textContent = text;
  }

  /* ---- Flow: everything stylish feeds it, damage and idling drain it ---- */
  get flow() {
    return 1 + Math.min(CFG.flowMax - 1, Math.floor(this.flowPts + 1e-4));
  }
  get over() {
    return this.flow >= CFG.overdrive;
  }
  addFlow(n: number, label = '') {
    if (this.below) return;
    const was = this.flow;
    this.flowPts = Math.min(CFG.flowMax - 1 + 0.99, this.flowPts + n);
    this.flowT = CFG.flowHold;
    const now = this.flow;
    this.flowPeak = Math.max(this.flowPeak, now);
    if (now > was) {
      this.audio.flowUp(now);
      this.hud.flowPop();
      if (was < CFG.overdrive && now >= CFG.overdrive) {
        label = 'OVERDRIVE!';
        const p = this.skiff.pos;
        this.fx.shock(p.x, p.y, p.z, 11, 0.4, 2.6, 1.8, 0.6, false);
        this.rig.punch(6);
      }
    }
    if (now > was) this.hud.call(`FLOW x${now}`, now >= CFG.overdrive ? 'hot' : 'flow');
    if (label) this.hud.call(label, /DEFLECT|SENDER|STAGGER/.test(label) ? 'parry' : now >= CFG.overdrive ? 'hot' : '');
  }
  breakFlow() {
    this.streak = 0;
    const was = this.flow;
    this.flowPts = Math.max(0, this.flowPts * 0.5 - 0.5);
    if (this.flow < was) {
      this.audio.flowDown();
      this.hud.flowPop(true);
    }
  }
  earn(n: number) {
    this.score += n * this.flow;
  }
  /** The last cut the Shard made in the picture: where, how far, how old, for how long and how deep. */
  private readonly sky = { p: new THREE.Vector3(), d: new THREE.Vector3(1, 0, 0), t: 9 };
  private readonly flaw = { p: new THREE.Vector3(), r: 1, t: 9, dur: 1, k: 0 };
  /** Tells the grade pass where a black hole or a little sun is on screen, so the picture bends round the one and the
      air shimmers round the other. Neither shows through rock. */
  bend(rdt: number) {
    const f = this.grade.uniforms,
      cam = this.camera,
      half = 2 * Math.tan((cam.fov * Math.PI) / 360),
      lens = f.uLens.value as THREE.Vector4,
      haze = f.uHaze.value as THREE.Vector4;
    let hole: BlackHole | null = null,
      sun: LittleSun | null = null;
    for (const b of this.bay.bombs.items) {
      if (b.hole && b.hole.lens !== 0 && (!hole || Math.abs(b.hole.lens) > Math.abs(hole.lens))) hole = b.hole;
      if (b.sun && b.sun.haze > 0 && (!sun || b.sun.haze > sun.haze)) sun = b.sun;
    }
    const see = (p: THREE.Vector3, r: number, out: THREE.Vector4) => {
      const D = cam.position.distanceTo(p);
      _v1.copy(p).project(cam);
      if (_v1.z >= 1 || D < r * 1.5) return 0;
      out.set(_v1.x * 0.5 + 0.5, _v1.y * 0.5 + 0.5, Math.min(r / (D * half), 0.3), 0);
      return this.world.sight(cam.position, p) ? 1 : 0;
    };
    this.seen.x = hole ? damp(this.seen.x, see(hole.pos, hole.r, lens), 18, rdt) : 0;
    lens.w = hole ? hole.lens * this.seen.x * (CALM && hole.lens < 0 ? 0 : 1) : 0;
    this.seen.y = sun ? damp(this.seen.y, see(sun.pos, sun.reach, haze), 18, rdt) : 0;
    haze.w = sun && !CALM ? sun.haze * this.seen.y : 0;
    // the sky cut in two by the Shard's bomb, or failing that a smaller cut of its own that is still closing
    const w = f.uFlaw.value as THREE.Vector4,
      cuts = f.uCuts.value as THREE.Vector2,
      flaw = this.flaw,
      sky = this.sky;
    flaw.t += rdt;
    sky.t += rdt;
    w.w = 0;
    if (sky.t < SPLIT_FOR) {
      _v1.copy(sky.p).project(cam);
      _v2.copy(sky.p).addScaledVector(sky.d, 20).project(cam);
      if (_v1.z < 1 && _v2.z < 1) {
        w.set(_v1.x * 0.5 + 0.5, _v1.y * 0.5 + 0.5, 1, 0.11 * smooth(0, 0.07, sky.t) * (1 - smooth(0.3, SPLIT_FOR, sky.t)) * (CALM ? 0.2 : 1));
        cuts.set(Math.atan2(_v2.y - _v1.y, (_v2.x - _v1.x) * cam.aspect), 2);
      }
    } else if (flaw.t < flaw.dur) {
      _v1.copy(flaw.p).project(cam);
      if (_v1.z < 1) w.set(_v1.x * 0.5 + 0.5, _v1.y * 0.5 + 0.5, Math.min(flaw.r / (cam.position.distanceTo(flaw.p) * half), 0.42), flaw.k * (1 - flaw.t / flaw.dur) * (CALM ? 0.3 : 1));
      // the cuts jump about while it lasts, unless motion is to be kept down
      cuts.set(CALM ? 3 : 3 + (Math.floor(flaw.t * 11) % 9) * 0.731, 0);
    }
    f.uHot.value = (f.uHot.value + rdt) % 600;
  }
  wave(p: THREE.Vector3, k: number) {
    this.ripple.p.copy(p);
    this.ripple.t = 0;
    this.ripple.k = k;
    const g = this.world.grassU.uWave.value;
    g.set(p.x, p.z, 0, k);
  }

  /* ---- simulation ---- */
  shatter(c: Crystal, ram?: boolean) {
    this.crystals.kill(c);
    this.fx.shatter(c.pos.x, c.pos.y, c.pos.z, this.skiff.vel.x, this.skiff.vel.z, this.shotDir);
    // the void shut inside it boils off
    for (let i = 0; i < 44; i++) {
      const w = rand(0, 1);
      this.fx.spark(c.pos.x + rand(-1.6, 1.6), c.pos.y + rand(-2, 3), c.pos.z + rand(-1.6, 1.6), rand(-5, 5), rand(24, 96), rand(-5, 5), rand(0.7, 1.7), rand(0.14, 0.36), 1.1 + w * 1.2, 0.5 + w * 1.2, 3.2, 0, 0.5);
    }
    this.audio.boom(c.pos.x, c.pos.z);
    this.wave(c.pos, 1);
    this.hitstop = CFG.hitstop;
    const d = c.pos.distanceTo(this.skiff.pos);
    this.rig.shake(clamp(1 - d / 170, 0.28, 0.72));
    this.burst(1);
    this.streak++;
    this.addFlow(1 + Math.min(this.streak - 1, 4) * 0.15, this.crystals.left === 1 ? 'ONE LEFT' : ram ? 'RAMMED IT!' : '');
    this.hud.call('+' + (500 * this.flow).toLocaleString('en-US'), 'gain', c.pos);
    this.earn(500);
    this.hud.pop(this.crystals.left);
    this.souls.spawn(c.pos, true);
    this.pay(PAY.crystal, c.pos);
    this.fuel();
    const s = this.skiff;
    s.hull = Math.min(s.st.hull, s.hull + s.st.hull * 0.12); // every crystal patches you up a little
    const fell = this.foes.release(c.i);
    if (fell) {
      this.earn(100 * fell);
      this.hud.call(fell > 1 ? `${fell} ENEMIES FELL` : 'ENEMY FELL', 'flow');
    }
    if (this.crystals.left === 0) {
      if (this.stage === 'canyon') this.wakeKeeper();
      else this.summon();
    } else this.mark();
  }
  /** Every kill feeds the Arrow's afterburner. */
  fuel() {
    const s = this.skiff;
    if (s.st.drive === 'afterburner') s.boost = Math.min(s.st.cell, s.boost + s.st.cell * CFG.killFuel);
  }
  /** A quick radial swell of bloom and field of view on every kill. */
  burst(k: number) {
    this.pulse = Math.max(this.pulse, k);
    this.rig.punch(3 + k * 5);
  }
  wreck(d: SentinelDrone | Foe, returned?: boolean) {
    const worth = d.kind === 'brute' ? 900 : d.kind === 'turret' ? 400 : 300,
      pay = returned ? worth * 2 : worth;
    if (d.kind === 'drone') this.drones.kill(d);
    else this.foes.kill(d);
    this.ways.fell(d);
    const rammed = this.ways.through && d.pos.distanceTo(this.skiff.pos) < 16; // round the hull a blast is all there would be to see, and what the Dive wears has a hit of its own
    this.fx.blast(d.pos.x, d.pos.y, d.pos.z, this.skiff.vel.x * 0.2, this.skiff.vel.z * 0.2, rammed);
    if (d.kind === 'brute' && !rammed) {
      this.fx.flash(d.pos.x, d.pos.y, d.pos.z, 17, 0.25, 3, 1.4, 0.5);
      this.fx.shock(d.pos.x, d.pos.y, d.pos.z, 20, 0.5, 2.8, 1.1, 0.4, false);
    }
    this.audio.boom(d.pos.x, d.pos.z);
    this.burst(rammed ? 0.2 : d.kind === 'brute' ? 1 : 0.6);
    if (this.stage !== 'home') this.hud.call('+' + (pay * this.flow).toLocaleString('en-US'), 'gain', d.pos); // there is no score at home
    this.wave(d.pos, 0.6);
    this.hitstop = CFG.hitstop;
    this.rig.shake(d.kind === 'brute' ? 0.5 : 0.34);
    this.streak++;
    const name = { drone: 'SENTINEL', flanker: 'FLANKER', turret: 'TURRET', brute: 'BRUTE' }[d.kind];
    this.addFlow(returned ? 1.5 : d.kind === 'brute' ? 2 : 1, returned ? 'RETURN TO SENDER' : name + ' DOWN');
    this.earn(pay);
    this.fuel();
    this.pay(PAY[d.kind], d.pos);
    if (d.kind !== 'flanker') this.souls.spawn(d.pos, d.kind === 'brute');
  }
  /** What the level in use makes of a hit by the gun or the bomb. */
  might(kind: 'gun' | 'bomb', c: Target) {
    return this.below ? 1 : 1 + this.shop.might(this.ship, kind) * (grand(c) || c.kind === 'fox' ? EACH_BOSS : EACH);
  }
  /** Damage that comes in one lump: what a shield doesn't absorb carries on into the body. */
  smite(c: Target, x: number, y: number, z: number, nx: number, nz: number, dmg: number) {
    const sh = c.sh;
    this.strike(c, x, y, z, nx, nz, dmg);
    if (sh > 0 && c.sh <= 0 && c.alive && dmg - sh >= 1) this.strike(c, x, y, z, nx, nz, dmg - sh);
  }
  strike(c: Target, x: number, y: number, z: number, nx: number, nz: number, dmg = 1) {
    if (c.kind === 'gong') return this.ring(c, x, y, z, nx, nz, dmg);
    if (c.kind === 'fox') {
      this.fx.hit(x, y, z, nx, nz, 1.6, 1.3, 2.8);
      this.land?.struck(c, dmg, 'shot');
      return;
    }
    this.hud.mark(c.sh > 0 ? 'soft' : (c.kind === 'crystal' || c.kind === 'node') && c.cracked ? 'kill' : '');
    if (c.kind === 'core') {
      this.fx.hit(x, y, z, nx, nz, 4, 1.8, 0.6);
      this.audio.tick();
      this.score += 25;
      this.coreHit(dmg);
      return;
    }
    if (c.kind === 'sand') {
      this.fx.hit(x, y, z, nx, nz, 3.8, 0.7, 1.5);
      if (this.land?.struck(c, dmg, this.bombing ? 'blast' : 'shot')) {
        this.hud.mark('kill');
        this.ways.fell(c);
      }
      return;
    }
    if (c.kind === 'seal') {
      this.fx.hit(x, y, z, nx, nz, 3.8, 0.7, 1.5);
      if (c.by === 'wall') this.world.warren!.hurt(c, dmg, this, x, y, z);
      else this.tunnel.hurt(c, dmg, this, this.bombing);
      return;
    }
    if (c.kind === 'part') {
      this.fx.hit(x, y, z, nx, nz, 4, c.role === 'plate' ? 2 : 1.3, 0.5);
      this.keeperHit(c, dmg);
      return;
    }
    if (isFoe(c)) {
      const plate = c.sh > 0 && this.shotDir.dot(c.face) < -0.3; // hit on the side it is facing
      if (plate) {
        c.sh = Math.max(0, c.sh - dmg);
        this.fx.hit(x, y, z, nx, nz, 3.6, 1.5, 0.4);
        this.audio.shield(1 - c.sh / CFG.brutePlate);
        this.score += 10;
        if (c.sh <= 0) {
          this.audio.shieldBreak(c.pos.x, c.pos.z);
          this.fx.shock(c.pos.x, c.pos.y, c.pos.z, 11, 0.35, 3, 1.2, 0.4, false);
          this.hud.call('PLATE BROKEN', 'hot', c.pos);
        }
      } else {
        c.hp -= dmg;
        c.hit = 1;
        this.fx.hit(x, y, z, nx, nz, 3.8, 0.9, 0.8);
        this.audio.tick();
        this.score += 25;
        if (c.hp <= 0) this.wreck(c);
      }
      return;
    }
    if (c.sh > 0) {
      // the shield takes it, flaring where the bolt landed
      c.shield?.hit(x, y, z);
      c.sh -= dmg;
      c.hit = Math.max(c.hit, 0.3);
      this.fx.hit(
        x,
        y,
        z,
        nx,
        nz,
        c.kind === 'drone' ? 3.4 : 2.4,
        c.kind === 'drone' ? 1.5 : 0.9,
        c.kind === 'drone' ? 0.5 : 2.2,
      );
      this.score += 10;
      if (c.kind === 'node') c.sh = Math.max(0, c.sh);
      if (c.sh <= 0) {
        c.shield?.drop();
        this.audio.shieldBreak(c.pos.x, c.pos.z);
        this.fx.shock(c.pos.x, c.pos.y, c.pos.z, 9, 0.3, 2, 0.9, 1.4, false);
      } else this.audio.shield(1 - c.sh / CFG.crystalShield);
      return;
    }
    this.fx.hit(x, y, z, nx, nz, 3.8, 0.7, 1.5);
    this.audio.tick();
    this.score += 25;
    c.hit = 1;
    if (c.kind === 'drone') {
      c.hp -= dmg;
      if (c.hp <= 0) this.wreck(c);
      return;
    }
    // crystals and pylons break in two stages: the first hit cracks the shell, the next one takes it apart along the shot
    if (!c.cracked) {
      c.cracked = true;
      c.hold = CFG.crackHold;
      if (c.kind === 'node') this.warden.crackNode(c);
      this.fx.crack(c.pos.x, c.pos.y, c.pos.z, this.shotDir);
      this.audio.crack(c.pos.x, c.pos.z);
      this.rig.shake(0.18);
      this.rig.punch(1.5);
      return;
    }
    if (c.hold > 0) return;
    if (c.kind === 'node') this.nodeDown(c);
    else this.shatter(c);
  }
  /** A practice gong is hit, or one of the stone fliers. */
  private ring(c: Gong, x: number, y: number, z: number, nx: number, nz: number, dmg: number) {
    const broke = this.home.strike(c, dmg, this.shotDir);
    this.hud.mark(broke ? 'kill' : '');
    this.fx.hit(x, y, z, nx, nz, 3.4, 2, 0.7);
    if (!broke) return;
    this.rig.shake(0.16);
    this.burst(0.3);
    this.fuel();
  }
  /* barrel roll: a fresh tap of Space with something about to hit you */
  /** Which way a roll goes: with the strafe, or either way. Positive is left. */
  get lean() {
    const s = this.inp.steer;
    return s < -0.15 ? -1 : s > 0.15 ? 1 : Math.random() < 0.5 ? -1 : 1;
  }
  /** The Space move, whenever there is one in hand. */
  freeRoll() {
    if (!this.fsm.inControl) return false;
    if (this.thread()) return true;
    const { stick, plane } = this.helm,
      { x, y } = stick,
      L = len(x, y);
    // with the Plane controls the left stick, or the keys that stand in for it, say which way to dodge
    if (plane && !this.touch.on && L > 0.5) return this.skiff.trick(x < 0 ? 1 : -1, this.inp, { x: x / L, y: y / L });
    return this.skiff.trick(this.lean, this.inp);
  }
  /** A roll the place itself has a use for comes first, whichever ship it is and whatever its own move would do. */
  thread() {
    return !!this.land?.roll?.();
  }
  /** What is about to hit and can be rolled out of, a shot or whatever this place has: in how many seconds, and from how many on it is the moment for it. */
  danger(): { readonly tti: number; readonly win: number } | null {
    const o = this.drones.threat,
      l = this.land?.threat?.() ?? null;
    if (!o || o.life <= 0 || o.back || (l && l.tti < o.tti)) return l;
    _danger.tti = o.tti;
    _danger.win = this.skiff.st.rollWindow;
    return _danger;
  }
  /** The same, but only if something is about to hit: lets the thumb button share boost and the Space move. */
  tapRoll() {
    if (this.land?.held?.()) return this.freeRoll();
    const s = this.skiff,
      o = this.drones.threat,
      d = this.danger();
    let go = (!!d && d.tti < d.win) || (o && o.life > 0 && !o.back && o.p.distanceTo(s.pos) < 17);
    if (!go)
      for (const b of this.warden.beams)
        if (b.state === 'fire' && b.tip.distanceTo(s.pos) < 26) {
          go = true;
          break;
        }
    if (!go && !this.world.calmed)
      for (const g of this.world.gates) {
        const dx = s.pos.x - g.x,
          dz = s.pos.z - g.z,
          side = dx * g.nx + dz * g.nz,
          v = s.vel.x * g.nx + s.vel.z * g.nz;
        if (
          Math.abs(side) < 22 &&
          side * v < 0 &&
          Math.abs(v) > 10 &&
          Math.abs(dx * g.nz - dz * g.nx) < 9 &&
          Math.abs(s.pos.y - g.y) < 9
        ) {
          go = true;
          break;
        }
      }
    return go ? this.freeRoll() : false;
  }
  parried(o: { readonly p: THREE.Vector3 }) {
    const s = this.skiff;
    s.bubble.hit(o.p.x, o.p.y, o.p.z);
    this.audio.parry();
    this.hitstop = CFG.hitstop;
    this.rig.shake(0.2);
    this.fx.hit(o.p.x, o.p.y, o.p.z, 0, 0, 1, 3.4, 3);
    this.fx.flash(o.p.x, o.p.y, o.p.z, 8, 0.16, 0.8, 2.6, 2.3);
    this.fx.shock(s.pos.x, s.pos.y, s.pos.z, 8, 0.3, ...s.st.glow, false);
    this.addFlow(1, 'PARRY DEFLECT!');
    this.earn(200);
  }
  returnHit(t: Target, o: PlasmaOrb) {
    if (t.kind === 'core') {
      const w = this.warden,
        fresh = w.stun();
      this.fx.blast(o.p.x, o.p.y, o.p.z, 0, 0, true);
      this.fx.flash(o.p.x, o.p.y, o.p.z, 11, 0.16, 0.8, 2, 1.8);
      this.fx.shock(w.home.x, w.home.y, w.home.z, 30, 0.5, 0.5, 1.5, 1.35, false);
      this.audio.stagger();
      this.wave(w.home, 0.9);
      this.hitstop = CFG.hitstop * 2;
      this.rig.shake(0.5);
      this.addFlow(1, fresh ? `${NICK.warden.toUpperCase()} STAGGERED!` : '');
      this.earn(500);
      const dmg = CFG.returnDamage * (fresh ? 0.5 : 0.25);
      this.coreHit(dmg);
      return;
    } // stagger doubles damage, so the first return lands in full
    if (t.kind === 'fox') {
      this.fx.blast(o.p.x, o.p.y, o.p.z, 0, 0, true);
      this.fx.flash(o.p.x, o.p.y, o.p.z, 12, 0.18, 1.4, 1.1, 2.6);
      this.land?.struck(t, 12, 'return');
      return;
    }
    if (t.kind === 'seal') return this.tunnel.returned(t, this);
    if (t.kind === 'part') {
      this.keeper.stun = 2;
      this.fx.blast(o.p.x, o.p.y, o.p.z, 0, 0, true);
      this.fx.flash(o.p.x, o.p.y, o.p.z, 12, 0.18, 0.8, 2.4, 2.1);
      this.audio.stagger();
      this.hitstop = CFG.hitstop * 2;
      this.addFlow(1, 'DRAGON STAGGERED');
      this.earn(400);
      this.keeperHit(t, 26);
      return;
    }
    if (t.kind === 'drone' || t.kind === 'flanker' || t.kind === 'turret') this.wreck(t, true);
    else if (t.kind === 'brute') {
      this.fx.flash(o.p.x, o.p.y, o.p.z, 9, 0.18, 0.8, 2.6, 2.2);
      t.sh = 0;
      t.hp -= 8;
      t.hit = 1;
      if (t.hp <= 0) this.wreck(t, true);
    } else {
      for (let i = 0; i < 3 && t.alive; i++) this.strike(t, o.p.x, o.p.y, o.p.z, 0, 0);
      this.fx.flash(o.p.x, o.p.y, o.p.z, 6, 0.15, 0.8, 2.4, 2.1);
    }
  }
  orbHit(o: PlasmaOrb) {
    const s = this.skiff,
      L = len(o.v.x, o.v.z) || 1;
    this.fx.shock(o.p.x, o.p.y, o.p.z, 8, 0.3, 2.8, 1, 0.3, false);
    this.fx.flash(o.p.x, o.p.y, o.p.z, 7, 0.16, 2.8, 1.2, 0.4);
    this.land?.met?.(o);
    if (this.plated(o.v)) return;
    if (s.damage(o.dmg, o.v.x / L, o.v.z / L)) {
      s.vel.x += (o.v.x / L) * 12;
      s.vel.z += (o.v.z / L) * 12;
      this.audio.zap();
    }
  }
  /** The Hammer's ram plate swallows anything travelling at it from the front. */
  plated(v: THREE.Vector3) {
    const s = this.skiff;
    if (!s.plated || v.dot(this.rig.aim) > (0.35 * (s.plateBig - 1) - 0.15) * v.length()) return false;
    s.flash = Math.max(s.flash, 0.5);
    this.audio.shield(0.3);
    this.addFlow(0.3);
    return true;
  }
  /** A turret's beam connected. */
  rayHit(f: Foe) {
    const s = this.skiff;
    if (s.safe > 0 || this.plated(f.face)) return;
    if (s.damage(14, f.face.x, f.face.z)) {
      this.audio.zap();
      s.vel.addScaledVector(f.face, 14);
    }
  }
  /** Caught in a brute's slam. */
  slam(f: Foe) {
    const s = this.skiff,
      d = _nose.copy(s.pos).sub(f.pos).normalize();
    s.vel.addScaledVector(d, 46);
    s.damage(16, d.x, d.z);
    this.rig.shake(0.5);
  }
  /** The Hammer's Space move. The skiff's own parry throws the shots back; this is the shove. */
  bulwark() {
    const p = this.skiff.pos,
      R = this.skiff.st.parry;
    this.audio.bulwark();
    this.rig.shake(0.3);
    this.rig.punch(4);
    this.wave(p, 0.8);
    // not a bubble: a wall of stone plates thrown outward in a ring, over two rings that run along the level
    this.fx.shock(p.x, p.y, p.z, R * 1.15, 0.45, 2.9, 1.25, 0.2);
    this.fx.shock(p.x, p.y - 1.5, p.z, R * 0.75, 0.32, 2.9, 1.25, 0.2);
    this.fx.flash(p.x, p.y, p.z, 9, 0.16, 2.6, 1.3, 0.35);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + rand(-0.08, 0.08),
        v = rand(30, 44);
      this.fx.shard(p.x + Math.cos(a) * 3, p.y + rand(-1.4, 1.4), p.z + Math.sin(a) * 3, Math.cos(a) * v, rand(-2, 7), Math.sin(a) * v, rand(0.5, 0.8), rand(0.7, 1.3), 0.5, 0.34, 0.14);
      this.fx.spark(p.x + Math.cos(a) * 3, p.y, p.z + Math.sin(a) * 3, Math.cos(a) * v * 1.4, rand(-2, 2), Math.sin(a) * v * 1.4, 0.4, 0.14, 2.9, 1.25, 0.2, 0, 1.5);
    }
    for (const c of this.targets) {
      if (!c.alive || (c.kind !== 'drone' && !isFoe(c)) || c.pos.distanceTo(p) > R) continue;
      this.shotDir.copy(c.pos).sub(p).normalize();
      if (isFoe(c)) c.vel.addScaledVector(this.shotDir, c.kind === 'turret' ? 0 : 60);
      this.smite(c, c.pos.x, c.pos.y, c.pos.z, -this.shotDir.x, -this.shotDir.z, 5);
    }
  }
  /** A place on the circle the Needle's lines sweep, `far` out: a plane across the view, tipped so it reads as a wheel from
      behind the ship. */
  whirl(angle: number, far: number, out: THREE.Vector3) {
    const S = Math.sin(this.rig.yaw),
      C = Math.cos(this.rig.yaw),
      x = Math.cos(angle) * far,
      y = Math.sin(angle) * far;
    return out.set(C * x - S * y * 0.75, y * 0.66, -S * x - C * y * 0.75).add(this.skiff.pos);
  }
  /** Which way round that circle something is. */
  whirlAngle(p: THREE.Vector3) {
    const S = Math.sin(this.rig.yaw),
      C = Math.cos(this.rig.yaw);
    _v1.copy(p).sub(this.skiff.pos);
    return Math.atan2((-S * _v1.x - C * _v1.z) * 0.75 + _v1.y * 0.66, C * _v1.x - S * _v1.z);
  }
  /** The Needle's Space move: it spins on the spot with a line out to each side. Shots near it are caught and whirl round
      with it, and when the lines let go they all fly at whatever is in the crosshair (`slung`). */
  sling() {
    const s = this.skiff,
      R = this.up('line') + 3;
    this.audio.sling();
    this.rig.shake(0.12);
    for (const c of this.targets) {
      if (!c.alive || (c.kind !== 'drone' && !isFoe(c)) || c.pos.distanceTo(s.pos) > R) continue;
      this.shotDir.copy(c.pos).sub(s.pos).normalize();
      this.smite(c, c.pos.x, c.pos.y, c.pos.z, -this.shotDir.x, -this.shotDir.z, 4);
    }
  }
  /** The two lines, where they are now, with a bright arc behind each end. */
  lines() {
    const s = this.skiff,
      k = 1 - s.slingT / CFG.slingTime,
      far = this.up('line') * smooth(0, 0.18, k);
    this.bolts.hub.copy(s.pos);
    for (let i = 0; i < 2; i++) {
      this.whirl(s.slingA + i * Math.PI, far, this.bolts.ends[i]);
      for (let n = 0; n < 5; n++) {
        this.whirl(s.slingA + i * Math.PI - n * 0.1, far, _v2);
        this.fx.spark(_v2.x, _v2.y, _v2.z, 0, 0, 0, 0.12, 0.16, 3, 2.1, 0.6, 0, 0);
      }
    }
  }
  /** The Shard let go of its fall and slammed shut: a blow to everything near it. `k` is how far apart it had come. */
  snapped(k: number, plunged: boolean) {
    const s = this.skiff,
      p = s.pos,
      more = plunged ? CFG.snapPlunge : 1,
      R = (CFG.snapReach[0] + CFG.snapReach[1] * k) * more * this.up('slam'),
      dmg = (CFG.snapDmg[0] + CFG.snapDmg[1] * k) * more;
    this.audio.snap(k, plunged);
    this.rig.shake((0.1 + 0.16 * k) * more);
    this.rig.punch(2 + 2 * k);
    // the air it stopped in is cut right across, the picture with it, and grit jumps in after the pieces
    this.bay.salvo.cleave(p, R * 0.7, 4 + Math.round(k * 3) + (plunged ? 3 : 0), 0.26 + 0.1 * k);
    this.slash(p, R * 0.8, 0.24 + 0.1 * k, (0.05 + 0.06 * k) * more);
    for (let i = 0; i < 14; i++) {
      const a = rand(TAU),
        u = rand(-1, 1),
        h = Math.sqrt(1 - u * u),
        far = rand(3, 5);
      this.fx.spark(p.x + Math.cos(a) * h * far, p.y + u * far, p.z + Math.sin(a) * h * far, -Math.cos(a) * h * far * 9, -u * far * 9, -Math.sin(a) * h * far * 9, 0.1, 0.12, 2.4, 2, 2.6, 0, 0);
    }
    let struck = 0;
    for (const c of this.targets) {
      if (!c.alive || c.pos.distanceTo(p) - Math.sqrt(reachOf(c)) > R) continue;
      struck++;
      this.shotDir.copy(c.pos).sub(p).normalize();
      if (isFoe(c) && c.kind !== 'turret') c.vel.addScaledVector(this.shotDir, 26 * more);
      this.smite(c, c.pos.x, c.pos.y, c.pos.z, -this.shotDir.x, -this.shotDir.z, dmg);
    }
    for (const q of this.bay.barrels) if (q.alive && q.p.distanceTo(p) < R) this.bay.light(q, 0.12);
    for (const h of this.bay.shells) if (h.hp > 0 && h.p.distanceTo(p) < R) this.chip(h, dmg);
    if (struck) this.hitstop = CFG.hitstop;
  }
  /** The Shard's Space move: it is a storm of its own pieces for a moment (shard.ts), and they cut whatever is near. */
  swirled() {
    const p = this.skiff.pos,
      R = CFG.swirlReach;
    this.audio.swirl();
    this.bay.salvo.cleave(p, R * 0.6, 5, 0.34);
    this.slash(p, R * 0.75, 0.3, 0.05);
    for (const c of this.targets) {
      if (!c.alive || c.pos.distanceTo(p) - Math.sqrt(reachOf(c)) > R) continue;
      this.shotDir.copy(c.pos).sub(p).normalize();
      if (isFoe(c) && c.kind !== 'turret') c.vel.addScaledVector(this.shotDir, 18);
      this.smite(c, c.pos.x, c.pos.y, c.pos.z, -this.shotDir.x, -this.shotDir.z, CFG.swirlDmg);
    }
  }
  /** Cuts the picture itself up round `p` for a moment, as far as `r`. `k` is how far the slices slide. */
  slash(p: THREE.Vector3, r: number, dur: number, k: number) {
    const f = this.flaw;
    f.p.copy(p);
    f.r = r;
    f.t = 0;
    f.dur = dur;
    f.k = k;
  }
  slipped(o: PlasmaOrb) {
    this.audio.slip(o.p.x, o.p.z);
    this.bay.salvo.cleave(o.p, 1.6, 2, 0.2);
  }
  /** One caught shot let go. */
  slung(o: PlasmaOrb) {
    this.audio.slung();
    this.fx.flash(o.p.x, o.p.y, o.p.z, 4, 0.12, 1, 3, 2.4);
  }
  /** The Halo's Space move. Where the Shadow's blink draws a straight line, this lights the path it really flew, and
      lands on a clock face: flat rings, one inside the next. */
  rewound(path: Float32Array, n: number) {
    const { lure, pos } = this.skiff,
      [r, g, b] = this.skiff.st.glow;
    this.audio.rewind();
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++)
        this.fx.spark(path[i * 4] + rand(-0.7, 0.7), path[i * 4 + 1] + rand(-0.7, 0.7), path[i * 4 + 2] + rand(-0.7, 0.7), 0, 0, 0, rand(0.5, 0.9), 0.15, 3.6, 2.5, 1, 0, 0);
    this.fx.shock(pos.x, pos.y, pos.z, 5, 0.45, 3.6, 2.5, 1);
    this.fx.shock(pos.x, pos.y, pos.z, 9, 0.55, r, g, b);
    this.fx.shock(pos.x, pos.y, pos.z, 13, 0.65, 3.6, 2.5, 1);
    this.fx.shock(lure.x, lure.y, lure.z, 6, 0.3, r, g, b);
    this.fx.flash(pos.x, pos.y, pos.z, 7, 0.2, 3.6, 2.5, 1);
    this.rig.shake(0.12);
  }
  blinked() {
    const { lure, pos } = this.skiff,
      [r, g, b] = this.skiff.st.glow;
    this.audio.blink();
    this.rig.punch(7);
    // a slit in the air at each end, the one it left and the one it came out of, and a straight thread between. No shells
    for (const p of [lure, pos]) {
      this.fx.flash(p.x, p.y, p.z, 4, 0.14, r, g, b);
      for (let i = 0; i < 20; i++) {
        const up = (i / 19 - 0.5) * 9;
        this.fx.spark(p.x, p.y + up, p.z, 0, up * 5, 0, rand(0.3, 0.5), 0.26 - Math.abs(up) * 0.035, r + 1, g + 1, b + 1, 0, 6);
      }
    }
    for (let i = 0; i < 26; i++) {
      const k = i / 26;
      this.fx.spark(
        lerp(lure.x, pos.x, k),
        lerp(lure.y, pos.y, k),
        lerp(lure.z, pos.z, k),
        rand(-4, 4),
        rand(-4, 4),
        rand(-4, 4),
        rand(0.3, 0.7),
        0.1,
        r,
        g,
        b,
        0,
        2,
      );
    }
  }
  closeCall(o: PlasmaOrb) {
    this.addFlow(0.5, '+CLOSE CALL');
    this.earn(50);
  }
  gateHit(g: LaserGate) {
    const s = this.skiff;
    if (s.safe > 0) return;
    if (s.damage(10, g.nx * Math.sign(s.vel.x * g.nx + s.vel.z * g.nz) * -1, 0)) {
      this.audio.zap();
      s.vel.multiplyScalar(0.62);
      for (let i = 0; i < 22; i++)
        this.fx.spark(
          s.pos.x + rand(-2, 2),
          s.pos.y + rand(-1, 1),
          s.pos.z + rand(-2, 2),
          rand(-20, 20),
          rand(-6, 18),
          rand(-20, 20),
          rand(0.2, 0.6),
          0.1,
          4,
          1.2,
          0.3,
        );
    }
  }
  gateClear(g: LaserGate) {
    this.addFlow(1, '+GATE THREADED');
    this.earn(150);
    const s = this.skiff;
    s.boost = Math.min(s.st.cell, s.boost + 0.2);
    this.audio.chime(3);
  }
  /** A rune reaches the ship. */
  private runeIn(p: THREE.Vector3) {
    this.audio.rune(this.runeN++);
    this.fx.flash(p.x, p.y, p.z, 2.2, 0.12, 0.5, 2, 1.8);
    if (this.phase !== STATE.SUMMARY) this.hud.runes(this.shop.runes - this.runes.flying);
  }
  take(o: Soul) {
    const s = this.skiff;
    s.boost = Math.min(s.st.cell, s.boost + CFG.soulBoost);
    s.hull = Math.min(s.st.hull, s.hull + 5);
    this.audio.soul();
    if (Math.abs(TIME.value - this.tookT) < 0.16) return; // several at once would add up to a white screen
    this.tookT = TIME.value;
    this.fx.flash(s.pos.x, s.pos.y, s.pos.z, 6, 0.2, o.rich ? 0.5 : 2.4, o.rich ? 2.2 : 1.6, o.rich ? 2 : 0.5);
    this.fx.shock(s.pos.x, s.pos.y, s.pos.z, 6, 0.3, o.rich ? 0.5 : 2, o.rich ? 2 : 1.4, o.rich ? 1.8 : 0.4, false);
  }
  /** Near-miss: skim a pillar while drifting or at burst speed, and get clear of it without touching. */
  nearMiss() {
    const s = this.skiff,
      fast = s.drift || s.speed > 58;
    for (const c of this.world.colliders) {
      if (c.top < s.pos.y || c.low > s.pos.y) continue;
      const d = len(c.x - s.pos.x, c.z - s.pos.z) - c.r;
      if (d < 4.6) {
        if (!c.nm && fast) c.nm = 1;
      } else if (d > 6 && c.nm) {
        if (c.nm === 1 && this.missT <= 0 && this.flying) {
          this.missT = 0.35;
          this.addFlow(0.5, '+NEAR MISS');
          this.earn(50);
          this.audio.whoosh(0.35); // not the Arrow's roll: that sound is its Space move's alone
        }
        c.nm = 0;
      }
    }
  }
  /** The nearest thing to the crosshair wins the lock. Thumbs get a wider cone than a mouse. */
  aim() {
    const from = this.rig.eye,
      F = this.rig.sight(),
      s = this.skiff,
      wide = this.touch.on || this.pad.on ? TOUCH.cone : 0.04,
      sight = this.land?.sight ?? 1,
      span = s.st.gun === 'cut' ? CFG.cutRange : CFG.lockRange;
    let best: Target | null = null,
      bs = 1e9;
    for (const c of this.targets) {
      if (!c.alive || (c.kind === 'seal' && !this.tunnel.fair(c))) continue;
      _aim.copy(c.pos).sub(from);
      const d = _aim.length();
      if (d < 6 || c.pos.distanceTo(s.pos) > (farOf(c) || (c.kind === 'sand' && c.role === 'boss' ? CFG.lockFar : span) * sight)) continue;
      const a = Math.acos(clamp(_aim.dot(F) / d, -1, 1));
      if (a > (c.kind === 'flanker' || c.kind === 'sand' ? wide * 1.8 + (farOf(c) ? Math.max(7, Math.sqrt(reachOf(c)) * 0.7) : 7) / d : wide + (c.kind === 'core' ? 13 : c.kind === 'seal' ? 7 : c.kind === 'fox' ? 8 : 4.6) / d)) continue; // flyers get a more forgiving sight
      const q = a * 130 + d * 0.3 - (c === this.lock ? 6 : 0) - (c.kind === 'drone' && c.state === 'charge' ? 8 : 0);
      if (q >= bs || (sight > 1 && !this.world.sight(s.pos, c.pos))) continue; // from as far off as that there may be a world in between
      bs = q;
      best = c;
    }
    this.lock = best;
  }
  /** Direction from a muzzle to whatever the crosshair covers. */
  aimFrom(m: THREE.Vector3, out: THREE.Vector3) {
    const t = this.lock;
    if (t) {
      out.copy(t.pos);
      if (runs(t)) out.addScaledVector(t.vel, t.pos.distanceTo(m) / CFG.boltSpeed); // shoots at where it will be
    } else out.copy((this.below && this.tunnel.meant(this.rig.eye, this.rig.aim, this.touch.on || this.pad.on ? TOUCH.cone : 0.04, this)) || _far.copy(this.rig.eye).addScaledVector(this.rig.aim, this.land?.sight ? 400 : 110));
    return out.sub(m).normalize();
  }
  /** How far a shot goes that would go `usual` far: all the way to what is aimed at, if that is one that can be aimed at from far off. */
  private carries(from: THREE.Vector3, usual: number) {
    const t = this.lock,
      far = usual * (this.land?.sight ?? 1);
    return t && farOf(t) ? Math.max(far, t.pos.distanceTo(from) + 20) : far;
  }
  /** An upgrade's number as it stands. */
  up(id: UpgradeId) {
    return this.shop.of(id);
  }
  /** How far each of this ship's three upgrades has got. */
  private steps() {
    return this.shop.far(this.ship);
  }
  /** Runes for something beaten. They count at once and are kept even if the run is lost; what flies in is for show. */
  pay(n: number, at: THREE.Vector3) {
    if (this.stage === 'home' || this.below || this.drill) return;
    this.shop.gain(n);
    this.runesRun += n;
    this.runes.spawn(at, n);
  }
  /** At the tutorial's obelisk. */
  askLesson() {
    this.offer('The tutorial', 'Play the tutorial again? You come back here when it ends.', 'Play it', () => this.start(false, 'home'));
  }
  /** At the shard. */
  askSky() {
    this.waiting ? this.offer('Skyhenge', 'Go on with the run you left?', 'Go on', () => this.darken()) : this.offer('Skyhenge', 'Play Skyhenge again?', 'Play it', () => this.darken());
  }
  /** What a yes to the question on the screen does. */
  private offered: (() => void) | null = null;
  /** Asks before anything begins, since it is easy to fly past the obelisk or the shard too close. The game is paused, so whatever closes the
      pause menu says no. */
  private offer(head: string, say: string, yes: string, go: () => void) {
    this.offered = go;
    getEl('offerHead').textContent = head;
    getEl('offerSay').textContent = say;
    getEl('offerYes').textContent = yes;
    this.skiff.vel.set(0, 0, 0);
    this.audio.hush();
    this.fsm.pause();
    this.keys.clear();
    this.mouse = false;
    getEl('pause').classList.remove('on');
    getEl('offer').classList.add('on');
    getEl('offerYes').focus({ preventScroll: true });
  }
  /** Opens the forge's screen for a ship, over whichever screen is up, or at home while flying. */
  openForge(ship = this.ship) {
    if (this.forge.up) return;
    this.flewIn = this.fsm.inControl;
    if (this.flewIn) {
      if (this.stage !== 'home') return;
      this.skiff.vel.set(0, 0, 0);
      this.audio.hush();
      this.fsm.pause();
    }
    const { screen } = VIEW[this.state];
    if (!screen) return;
    this.keys.clear();
    this.mouse = false;
    this.forge.show(ship);
    getEl(screen).classList.remove('on');
    getEl('forge').classList.add('on');
    (getEl('forgeList').querySelector<HTMLElement>('.able') ?? getEl('forgeBack')).focus({ preventScroll: true });
  }
  /** Back to where it was opened from. */
  closeForge() {
    if (!this.forge.up) return;
    getEl('forge').classList.remove('on');
    if (this.flewIn) return this.resume();
    const { screen } = VIEW[this.state];
    if (screen) getEl(screen).classList.add('on');
    getEl(screen === 'summary' ? 'upgrade' : 'toForge').focus({ preventScroll: true });
  }
  /** What was freed in this save has lent its power, also if that was before there was one to lend. */
  private owed() {
    if (this.progress.done('skyhenge')) this.shop.lend('fire');
    if (this.progress.done('sandhenge')) this.shop.lend('sting');
  }
  /** Gives the ship the upgrades it needs to know about itself. */
  private fit() {
    this.skiff.fit(this.shop.worn(this.ship));
    this.skiff.stamina = 1 + EACH * this.shop.now(this.ship, 'boost');
    this.ways.fit();
    this.skiff.plateBig = this.up('ram');
    this.skiff.lineMore = this.up('line') - CFG.slingLine;
  }
  shoot() {
    const s = this.skiff,
      st = s.st;
    if (s.fireT > 0 || this.ways.quills.rake()) return;
    const stitch = st.gun === 'stitch';
    if (stitch && s.fireT < -0.2) s.run = 0; // a fresh press starts a fresh run
    s.fireT = this.over ? st.overGap : st.fireGap;
    const row = this.up('run');
    if (stitch && ++s.run % row) s.fireT = CFG.stitchStep;
    const scatter = st.gun === 'scatter',
      t = this.ways.quills.on ? FLARE : st.tint;
    for (let k = 0, n = scatter ? this.up('pellets') : 1; k < n; k++) {
      const m = stitch ? _wing : s.muzzle[scatter ? k % 2 : (s.gun ^= 1)];
      if (stitch) {
        // the Needle fires in runs, one needle after another along its wings and the next run back the other way. They
        // start wide and all close in on the same spot
        const n = (s.run - 1) % (row * 2),
          a = ((n < row ? n : row * 2 - 1 - n) / (row - 1)) * 2 - 1,
          S = Math.sin(s.yaw),
          C = Math.cos(s.yaw);
        m.copy(s.pos).add(_v1.set(C * a * CFG.stitchWide - S * 1.5, 0.3 + (1 - a * a) * 1.6, -S * a * CFG.stitchWide - C * 1.5));
      }
      this.aimFrom(m, _aim);
      if (scatter && k)
        _aim.set(_aim.x + rand(-0.085, 0.085), _aim.y + rand(-0.07, 0.07), _aim.z + rand(-0.085, 0.085)).normalize(); // one true pellet, six loose ones
      const bolt = this.bolts.fire(m, _aim, Math.max(0, s.fwd), scatter ? null : this.lock, st, this.over);
      bolt.life = this.carries(m, bolt.life * bolt.v.length()) / bolt.v.length();
      this.ways.quills.loose(bolt, 0);
      this.shots++;
      if (scatter) {
        // tongues of fire out of the barrels, thrown far enough to be seen past the hull
        const v = rand(35, 85);
        this.bay.salvo.fire.add(m.x, m.y, m.z, _aim.x * v + s.vel.x, _aim.y * v + s.vel.y, _aim.z * v + s.vel.z, rand(0.2, 0.34), 0.4, rand(1, 1.7), 1.25);
      }
      if (k < 2) this.fx.flash(m.x, m.y, m.z, scatter ? 2 : 1.5, scatter ? 0.1 : 0.07, t[0] * 0.6, t[1] * 0.6, t[2] * 0.6);
      for (let i = 0; i < 3; i++)
        this.fx.spark(
          m.x,
          m.y,
          m.z,
          _aim.x * 45 + s.vel.x + rand(-7, 7),
          _aim.y * 45 + s.vel.y + rand(-4, 6),
          _aim.z * 45 + s.vel.z + rand(-7, 7),
          0.12,
          0.05,
          t[0],
          t[1],
          t[2],
        );
    }
    s.recoil = scatter ? 2.6 : 1;
    this.rig.shake(scatter ? 0.11 : 0.035);
    if (scatter) {
      s.vel.addScaledVector(this.rig.aim, -3);
      this.audio.scatter();
    } else if (st.gun === 'sting') {
      this.audio.sting();
      this.ways.volts.stingers.fired(s.gun);
    } else if (st.gun === 'stitch') this.audio.stitch((s.run - 1) % row);
    else if (!this.ways.quills.arm || this.below) this.audio.pew();
  }
  /** The Halo's sunbeam: always on while you hold fire, and hotter the longer it stays on the same target. */
  sear(dt: number) {
    const s = this.skiff,
      b = this.bay.salvo.beam;
    if (!this.inp.fire || s.dead) {
      this.heat = Math.max(0, this.heat - dt * 1.6);
      b.on = false;
      return;
    }
    if (this.lock !== this.heatOn) {
      this.heatOn = this.lock;
      this.heat *= 0.35;
    }
    this.heat = clamp(this.heat + (this.lock ? dt / 1.7 : -dt * 0.6), 0, 1);
    const from = _from.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5),
      dir = this.aimFrom(from, _dir);
    const reach = this.carries(from, CFG.sunReach);
    let L = this.world.span(from, dir, reach),
      hit: Target | null = null;
    for (const c of this.targets) {
      if (!c.alive) continue;
      const q = clamp(_v1.copy(c.pos).sub(from).dot(dir), 0, L);
      if (_v1.copy(from).addScaledVector(dir, q).distanceToSquared(c.pos) > (Math.sqrt(reachOf(c)) + 0.35) ** 2) continue;
      hit = c;
      L = q;
    }
    const x = from.x + dir.x * L,
      y = from.y + dir.y * L,
      z = from.z + dir.z * L;
    b.on = true;
    b.heat = this.heat;
    b.from.copy(from);
    b.to.set(x, y, z);
    const next = this.leapsOn(hit, dir);
    if ((hit || L < reach - 1) && Math.random() < dt * (14 + this.heat * 26)) this.bay.salvo.scald(b.to, this.heat);
    if (s.fireT > 0) return;
    s.fireT = this.over ? s.st.overGap : s.st.fireGap;
    this.shots++;
    this.audio.sear(this.heat);
    this.fx.flash(from.x, from.y, from.z, 1.6, 0.1, 2.6, 1.6, 0.6);
    if (hit) {
      this.hits++;
      this.shotDir.copy(dir);
      this.smite(hit, x, y, z, -dir.x, -dir.z, s.st.dmg * (0.55 + this.heat * 1.35) * this.might('gun', hit));
      for (const c of next) if (c.alive) this.smite(c, c.pos.x, c.pos.y, c.pos.z, -dir.x, -dir.z, s.st.dmg * this.heat * this.might('gun', c));
    } else if (L < reach - 1) this.fx.hit(x, y, z, -dir.x, -dir.z, 3, 1.8, 0.6);
    const near = (p: THREE.Vector3, r: number) => {
      const q = clamp(_v1.copy(p).sub(from).dot(dir), 0, L);
      return _v1.copy(from).addScaledVector(dir, q).distanceToSquared(p) < r * r;
    };
    for (const q of this.bay.barrels) if (q.alive && near(q.p, 1.5)) this.bay.light(q, 0.05);
    for (const h of this.bay.shells) if (h.hp > 0 && near(h.p, 3.2)) this.chip(h, 1);
  }
  /** Upgraded, a sunbeam that is hot enough goes on from what it burns to the nearest thing beside it, and so on. */
  private leapsOn(from: Target | null, dir: THREE.Vector3) {
    const b = this.bay.salvo.beam,
      met: Target[] = [];
    b.forked = 0;
    if (!from || this.heat < 0.55) return met;
    for (let last = from, n = this.up('fork'); met.length < n; ) {
      let best: Target | null = null,
        near = 26 * 26;
      for (const c of this.targets) {
        const d = c.alive && c.kind !== 'seal' && c.kind !== 'sand' && c !== from && !met.includes(c) ? c.pos.distanceToSquared(last.pos) : near;
        if (d < near) ((near = d), (best = c));
      }
      if (!best || !this.world.sight(last.pos, best.pos)) break;
      b.forks[b.forked++].copy(best.pos);
      if (Math.random() < 0.3) this.bay.salvo.scald(_v1.copy(best.pos).addScaledVector(dir, -1), this.heat * 0.7);
      met.push((last = best));
    }
    return met;
  }
  /** The Shard's gun. Its shots do not fly: each opens on what is aimed at, however far off and whatever is between, and always
      on the side that isn't guarded. Things standing close to that are cut as well. */
  reach() {
    const s = this.skiff,
      st = s.st;
    s.flung = this.inp.fire ? 2 : 0; // the blades are pieces of the ship
    if (!this.inp.fire || s.dead || s.fireT > 0) return;
    s.fireT = this.over ? st.overGap : st.fireGap;
    this.shots++;
    const from = s.muzzle[(s.gun ^= 1)],
      dir = this.aimFrom(from, _dir),
      lock = this.lock;
    this.cuts.fox = this.skinOn === 'relic';
    this.audio.cutAir();
    s.recoil = 0.5;
    let r = 1.2;
    if (lock) {
      _from.copy(lock.pos);
      r = Math.min(6, Math.sqrt(reachOf(lock)));
      this.hits++;
    } else {
      // nothing to aim at: it opens on the first thing there is, or a good way out in the air
      const L = this.world.span(from, dir, CFG.cutOut);
      _from.copy(from).addScaledVector(dir, L);
      let near = L;
      for (const list of [this.bay.barrels, this.bay.shells])
        for (const q of list) {
          const live = 'hp' in q ? q.hp > 0 : q.alive,
            t = live ? _v1.copy(q.p).sub(from).dot(dir) : 0;
          if (t < 4 || t > near || _v1.addScaledVector(dir, -t).lengthSq() > 9) continue;
          near = t;
          _from.copy(q.p);
        }
      if (near === L && L < CFG.cutOut - 1) this.fx.hit(_from.x, _from.y, _from.z, -dir.x * 0.3, -dir.z * 0.3);
    }
    const at = _from,
      wide = this.up('cuts');
    this.cuts.cut(from, at, r, this.camera.position);
    this.land?.hear?.(at);
    this.fx.flash(at.x, at.y, at.z, 1.6 + r * 0.5, 0.07, 1.4, 1.2, 1.8);
    this.fx.flash(from.x, from.y, from.z, 1.1, 0.06, 1.3, 1.2, 1.7);
    for (const c of this.targets) {
      if (!c.alive || (c !== lock && c.pos.distanceTo(at) - Math.sqrt(reachOf(c)) > (lock ? wide : 2))) continue;
      this.shotDir.copy(isFoe(c) ? c.face : dir); // from behind its plate
      const soft = c.sh > 0 && !isFoe(c) ? 2 : 1; // a shield all round is still in the way, and wears twice as fast
      this.strike(c, c.pos.x + rand(-0.4, 0.4) * r, c.pos.y + rand(-0.4, 0.4) * r, c.pos.z + rand(-0.4, 0.4) * r, -dir.x, -dir.z, st.dmg * soft * (c === lock ? 1 : 0.5) * this.might('gun', c));
    }
    for (const q of this.bay.barrels) if (q.alive && q.p.distanceToSquared(at) < 6) this.bay.light(q, 0.03);
    for (const h of this.bay.shells) if (h.hp > 0 && h.p.distanceToSquared(at) < 12) this.chip(h, st.dmg);
  }
  /** The Shard's bomb: one cut right across the sky ahead. All that is near the line, near or far, is hit by the whole of it. */
  private splitSky(dir: THREE.Vector3, n: number) {
    const s = this.skiff,
      d = new THREE.Vector3(),
      up = new THREE.Vector3(),
      from = s.pos.clone(),
      aim = dir.clone(),
      thick = this.up('gap') * wider(n);
    cutPlane(aim, this.slant, d, up);
    this.slant = tilted();
    this.cuts.fox = this.skinOn === 'relic';
    const out = this.lock ? clamp(this.lock.pos.distanceTo(from), 30, 90) : 70;
    this.land?.hear?.(_v2.copy(from).addScaledVector(aim, out), out);
    this.cuts.split(_v1.copy(from).addScaledVector(aim, out), d, aim, out * 1.9, out * 0.13 * wider(n));
    this.bay.later(0.12, () => {
      let broke = 0;
      for (const c of [...this.targets]) {
        if (!c.alive) continue;
        const r = c.kind === 'core' ? c.rad : Math.sqrt(reachOf(c));
        if (!inCut(c.pos, r, from, aim, up, thick)) continue;
        _aim.subVectors(c.pos, from);
        this.bay.salvo.slit(c.pos, d, up, 7 + r * 2, 0.35, 0.4);
        this.shotDir.copy(d);
        if (isFoe(c) && c.kind !== 'turret') c.vel.addScaledVector(up, (_aim.dot(up) < 0 ? -1 : 1) * 26); // whatever lives is thrown clear of it
        for (let i = 0; i < 10; i++) this.fx.spark(c.pos.x, c.pos.y, c.pos.z, d.x * rand(-60, 60), d.y * rand(-60, 60) + rand(-6, 6), d.z * rand(-60, 60), rand(0.3, 0.7), rand(0.14, 0.3), i % 2 ? 2.2 : 0.3, i % 2 ? 0.4 : 1.7, 2.3, 0, 2);
        if (this.blastHit(c, true, c.pos, Math.min(CFG.bombMost, harder(n) * CFG.bombCoreDamage * 1.25), n)) broke++;
      }
      const inIt = (p: THREE.Vector3) => (_aim.subVectors(p, from), _aim.dot(aim) > _aim.length() * CFG.splitWide && Math.abs(_aim.dot(up)) < thick + _aim.length() * 0.1);
      for (const o of this.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inIt(o.p)) this.drones.fizz(o);
      for (const q of this.bay.barrels) if (q.alive && inIt(q.p) && _aim.length() < CFG.splitFar) this.bay.light(q, 0.06 + _aim.length() * 0.004);
      for (const h of this.bay.shells) if (h.hp > 0 && inIt(h.p) && _aim.length() < CFG.splitFar) this.chip(h, 99);
      // and the two halves of the picture slip along the cut
      this.sky.t = 0;
      this.sky.p.copy(from).addScaledVector(aim, out);
      this.sky.d.copy(d);
      this.audio.bombBurst(this.sky.p.x, this.sky.p.z, 'split', n);
      this.rig.shake(0.55 + n * 0.05);
      this.rig.punch(5 + n);
      this.hitstop = CFG.hitstop * (1.6 + n * 0.25);
      if (broke > 1) this.hud.call(`${broke} IN ONE CUT`, 'hot');
    });
  }
  /** The Spark's darts stay in; the fifth sets off all of them. */
  sting(c: Target, x: number, y: number, z: number) {
    if (!c.alive) return;
    const n = (this.stings.get(c) ?? 0) + 1;
    this.stings.set(c, n % 5);
    if (n < 5) return this.bay.salvo.crackle(c.pos, 2.1, n + 1, 0.24); // more arcs cling to it with each dart that sticks
    this.fx.flash(x, y, z, 4, 0.14, 1, 2.6, 0.5);
    const R = 8;
    this.bay.salvo.shed(_v1.set(x, y, z), 5, 9);
    for (let i = 0; i < 14; i++) {
      // the darts themselves, thrown out as splinters
      const a = rand(TAU),
        u = rand(-1, 1),
        h = Math.sqrt(1 - u * u);
      this.fx.spark(x, y, z, Math.cos(a) * h * 30, u * 30, Math.sin(a) * h * 30, rand(0.2, 0.4), 0.07, 1.7, 3.6, 0.9, 0, 4);
    }
    this.audio.stingBurst(x, z);
    this.smite(c, x, y, z, -this.shotDir.x, -this.shotDir.z, 3.4 * this.might('gun', c));
    this.ways.volts.fifth(c);
    for (const q of this.targets)
      if (q !== c && q.alive && q.pos.distanceToSquared(c.pos) < R * R)
        this.smite(q, q.pos.x, q.pos.y, q.pos.z, -this.shotDir.x, -this.shotDir.z, 2 * this.might('gun', q));
  }
  /** Crackling points left along a boost. Enemies that touch them burn, and shots that cross them fizzle. */
  liveWake(dt: number) {
    const s = this.skiff,
      lasts = 2.6,
      W = this.wakes;
    if (s.st.drive === 'wake' && s.boosting && !s.dead && s.pos.distanceToSquared(this.wakeAt) > 12) {
      this.wakeAt.copy(s.pos);
      const w = W[(this.wakeI = (this.wakeI + 1) % W.length)];
      w.p.copy(s.pos);
      w.life = lasts;
    }
    this.wakeTick -= dt;
    const bite = this.wakeTick <= 0;
    if (bite) this.wakeTick = 0.2;
    let any = false;
    for (const w of W) {
      if (w.life <= 0) continue;
      any = true;
      w.life -= dt;
      const { x, y, z } = w.p,
        c = s.lit[(Math.random() * 2) | 0];
      if (w.life < lasts - 0.25 && Math.random() < dt * 15)
        // not right behind the ship, where it would fill the view
        this.fx.spark(
          x + rand(-1.6, 1.6),
          y + rand(-1.6, 1.6),
          z + rand(-1.6, 1.6),
          rand(-9, 9),
          rand(-9, 9),
          rand(-9, 9),
          rand(0.15, 0.4),
          rand(0.06, 0.15),
          c.r,
          c.g,
          c.b,
          0,
          2,
        );
      if (bite)
        for (const o of this.drones.orbs.items) if (o.life > 0 && !o.back && o.p.distanceToSquared(w.p) < 14) this.drones.fizz(o);
    }
    if (!bite || !any) return;
    for (const c of this.targets) {
      if (!c.alive) continue;
      const r = Math.sqrt(reachOf(c)) + 5.5;
      if (!W.some(w => w.life > 0 && w.p.distanceToSquared(c.pos) < r * r)) continue;
      this.shotDir.copy(UPWARD);
      this.smite(c, c.pos.x, c.pos.y, c.pos.z, 0, 0, 2.2);
      this.fx.flash(c.pos.x, c.pos.y, c.pos.z, 4, 0.1, 1.2, 3.2, 0.6);
    }
  }
  /** The Shadow's lance: hold to charge, let go to fire. Held at full charge it goes off by itself, so auto fire works too. */
  charge(dt: number) {
    const s = this.skiff,
      full = CFG.lance * (this.over ? 0.65 : 1);
    if (this.inp.fire && s.fireT <= 0) {
      this.lanceK = Math.min(1, this.ways.gloom.charged(this.lanceK) + dt / full);
      if (this.lanceK >= 1) this.lanceHold += dt;
      if (this.lanceHold < 0.22 || s.phased) {
        const m = s.muzzle[(Math.random() * 2) | 0];
        if (Math.random() < 0.6)
          this.fx.spark(
            m.x + rand(-1, 1),
            m.y + rand(-1, 1),
            m.z + rand(-1, 1),
            s.vel.x,
            s.vel.y,
            s.vel.z,
            0.14,
            0.05 + this.lanceK * 0.09,
            1.9,
            0.9,
            3.6,
            0,
            0,
          );
        return;
      }
    } else if (this.lanceK <= 0 || s.phased) return; // out of phase it can only be held
    this.lance(this.lanceK);
    this.lanceK = this.lanceHold = 0;
    s.fireT = this.over ? s.st.overGap : s.st.fireGap;
  }
  /** Fires along a line at once, through everything soft, until it meets rock. */
  lance(k: number) {
    const s = this.skiff,
      power = Math.max(1, s.st.dmg * k * k);
    _nose.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    this.aimFrom(_nose, _aim);
    this.ways.shades.fired(k, power, _aim.clone());
    const torn = this.ways.gloom.fired(k, _aim.clone()),
      wide = (0.4 + k * 1.1) * (torn?.wide ?? 1);
    this.aimFrom(_nose, _aim);
    const from = _nose.clone(),
      dir = _aim.clone(),
      reach = this.carries(from, CFG.lanceReach),
      L = this.world.span(from, dir, reach),
      off = (p: THREE.Vector3) => {
        const q = clamp(_v1.copy(p).sub(from).dot(dir), 0, L);
        return _v1.copy(from).addScaledVector(dir, q).distanceTo(p);
      };
    this.shots++;
    const hit: Target[] = [];
    for (const c of this.targets) {
      if (!c.alive || off(c.pos) > Math.sqrt(reachOf(c)) + wide) continue;
      hit.push(c);
      this.shotDir.copy(dir);
      this.smite(c, _v1.x, _v1.y, _v1.z, -dir.x, -dir.z, power * (torn ? (grand(c) ? torn.boss : torn.hit) : 1) * this.might('gun', c));
    }
    if (hit.length) this.hits++;
    for (const b of this.bay.barrels) if (b.alive && off(b.p) < 1.3 + wide) this.bay.light(b, 0.04);
    for (const h of this.bay.shells) if (h.hp > 0 && off(h.p) < 3 + wide) this.chip(h, 1 + k * 5);
    _v1.copy(from).addScaledVector(dir, L);
    if (!this.ways.gloom.loosed(from, _v1.clone(), k, hit)) this.bay.salvo.ray(from, _v1, k);
    for (let i = 0; i < 6 + k * 16; i++) {
      const q = rand(L);
      this.fx.spark(
        from.x + dir.x * q,
        from.y + dir.y * q,
        from.z + dir.z * q,
        rand(-6, 6),
        rand(-6, 6),
        rand(-6, 6),
        rand(0.2, 0.6),
        rand(0.05, 0.12),
        1.9,
        0.9,
        3.6,
        0,
        1.5,
      );
    }
    this.fx.flash(from.x, from.y, from.z, 2 + k * 3, 0.12, 1.2, 0.6, 2.2);
    if (L < reach - 1)
      this.fx.hit(from.x + dir.x * L, from.y + dir.y * L, from.z + dir.z * L, -dir.x, -dir.z, 2, 1.2, 3.6);
    s.recoil = 1 + k * 3;
    s.vel.addScaledVector(dir, -6 * k);
    this.rig.shake(0.05 + k * 0.16);
    this.audio.lance(k);
  }
  /** The bomb button went down, on any controls. Nothing leaves the ship yet: until it comes up the player can turn the view. */
  holdBomb() {
    this.bombHeld = this.fsm.inControl;
    if (this.bombBuffer <= 0) this.letDrop();
  }
  /** And came up again, which throws it. A press that a pause or a restart came between is forgotten. */
  letBombGo() {
    if (this.bombHeld && this.fsm.inControl) this.bombBuffer = INPUT_BUFFER.bomb;
    this.bombHeld = false;
  }
  /** The button of what a freed boss lent, on any controls. One press does all of it, so the thumb or finger is free to aim. */
  usePower() {
    if (this.fsm.inControl && this.ways.lent) this.powerBuffer = INPUT_BUFFER.bomb;
  }
  /** A bomb held near something for a moment locks on to it, and then the crosshair is free to look elsewhere. Holding it on something
      else moves the lock. It lasts until the bomb is thrown, or the target is gone, too far off or well out of view. */
  private hunt(dt: number) {
    const q = this.quarry,
      drop = () => {
        q.t = null;
        q.k = 0;
        q.on = false;
        q.also.length = 0;
      };
    if (this.bombBuffer > 0) return; // about to be thrown
    if (!this.bombHeld || (this.bombT > 0 && !this.charges) || this.resting || !this.tunnel.may('bomb')) return this.letDrop();
    const was = this.size;
    this.pressed += dt;
    this.swell = clamp((this.pressed - CFG.bombTap) / (CFG.bombFull - CFG.bombTap), 0, 1);
    if (this.size > was) this.size === CFG.bombSizes ? (this.audio.brimming(), this.bay.brim(this.skiff.st.bomb)) : this.audio.swelling(this.size);
    this.bay.gather(this.skiff.st.bomb, _nose.copy(this.skiff.muzzle[0]).add(this.skiff.muzzle[1]).multiplyScalar(0.5), this.rig.aim, smooth(0, 0.35, this.pressed) * (0.35 + 0.65 * this.swell), this.size, dt);
    this.seek(dt, drop);
    const { length } = q.also;
    if (q.on && q.t) caught(this, q.t, this.size, q.also);
    else q.also.length = 0;
    if (q.also.length > Math.max(1, length)) this.audio.marked();
  }
  /** Looks for something near the crosshair for a held bomb to lock on to. */
  private seek(dt: number, drop: () => void) {
    const q = this.quarry;
    const F = this.rig.sight(),
      from = this.rig.eye,
      off = (c: Target) => {
        const d = _aim.copy(c.pos).sub(from).length();
        return { d, a: Math.acos(clamp(_aim.dot(F) / d, -1, 1)) };
      };
    let near: Target | null = null,
      least = 1e9;
    for (const c of this.targets) {
      if (!c.alive || (c.kind === 'seal' && !this.tunnel.fair(c))) continue;
      const { d, a } = off(c),
        size = (c.kind === 'core' ? 13 : c.kind === 'fox' ? 8 : 5) / d;
      if (d > LOCK.reach || d < 6 || a > LOCK.cone + size || a - size >= least || !this.world.sight(this.skiff.pos, c.pos)) continue;
      near = c;
      least = a - size;
    }
    if (q.t) {
      const { d, a } = off(q.t);
      if (!q.t.alive || d > LOCK.reach * 1.2 || a > LOCK.slip) drop();
      else if (q.on && (!near || near === q.t || least > 0.04 || a < LOCK.cone)) return;
    }
    if (near !== q.t) {
      drop();
      q.t = near;
    }
    if (!near) return;
    q.k = Math.min(1, q.k + dt / LOCK.time);
    if (q.k === 1 && !q.on) {
      q.on = true;
      this.audio.locked();
    }
  }
  /** A full-size bomb has just gone, and no other can be held yet, stored or free. */
  get resting() {
    return this.bombGap > CFG.bombGap;
  }
  /** The size a bomb let go now would have, 0 to `bombSizes`. */
  get size() {
    return Math.floor(this.swell * CFG.bombSizes + 1e-6);
  }
  /** Nothing is held any more: no lock, no marks, and the next bomb starts small. */
  private letDrop() {
    const q = this.quarry;
    q.t = null;
    q.on = false;
    q.k = q.also.length = this.swell = this.pressed = 0;
    this.bay.letGo();
  }
  /* energy bomb: free on a cooldown, and a stored one can go without waiting. Either way it is one bomb, as big as it was held long */
  bomb() {
    if (this.bombBuffer <= 0 || (this.bombGap > 0 && !this.resting)) return; // a throw just after another waits for it
    this.bombBuffer = 0;
    if (!this.tunnel.may('bomb')) return;
    const s = this.skiff;
    if (this.resting || (this.bombT > 0 && !this.charges)) {
      this.audio.empty();
      this.hud.dry();
      return;
    }
    const n = this.size,
      rest = n === CFG.bombSizes ? CFG.bombRest : 0;
    if (this.bombT <= 0) this.bombT = s.st.bombCool + rest;
    else this.charges--;
    this.ways.veil.clear(); // it gives the ship away
    this.bay.letGo(); // what was gathering at the nose is what flies off
    this.bombGap = CFG.bombGap + rest;
    _nose.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5);
    this.aimFrom(_nose, _aim);
    _nose.addScaledVector(_aim, 1.6);
    const q = this.quarry;
    if (s.st.bomb === 'split') {
      if (q.on && q.t) _aim.copy(q.t.pos).sub(_nose).normalize();
      this.splitSky(_aim, n);
    } else this.bay.launch(_nose, _aim, Math.max(0, s.fwd), q.on ? q.t : this.lock, s.st.bomb, n, q.on, [...q.also]);
    this.letDrop();
    const [r, g, b] = BOMBS[s.st.bomb].spark,
      kind = s.st.bomb,
      { x, y, z } = _nose;
    this.fx.flash(x, y, z, (kind === 'siege' ? 8 : 5) + n * 0.3, 0.16, r, g, b);
    // each leaves the ship its own way: the siege bomb in a cloud of smoke with a real kick, the vortex pulling light in after
    // it, the sun through a flat ring, the storm spitting sparks, the swarm in a quick shell
    if (kind === 'siege')
      for (let i = 0; i < 10; i++) this.fx.puff(x, y, z, _aim.x * 8 + rand(-7, 7), rand(-2, 6), _aim.z * 8 + rand(-7, 7), rand(0.6, 1.1), rand(1.2, 2.4), 0.3, 0.16, 0.1);
    else if (kind === 'well')
      for (let i = 0; i < 16; i++) {
        const a = rand(TAU);
        this.fx.spark(x + Math.cos(a) * 5, y + rand(-3, 3), z + Math.sin(a) * 5, -Math.cos(a) * 22 + _aim.x * 30, 0, -Math.sin(a) * 22 + _aim.z * 30, 0.25, 0.1, r, g, b, 0, 0);
      }
    else if (kind === 'sun') this.fx.shock(x, y, z, 6, 0.35, r, g, b);
    else if (kind === 'seam')
      for (let i = 0; i < 12; i++) this.fx.spark(x, y, z, _aim.x * i * 9, _aim.y * i * 9, _aim.z * i * 9, 0.16, 0.14, r, g, b, 0, 0);
    else if (kind === 'split') this.bay.salvo.tear(_nose, _aim, 2.2, 0, 0.26);
    else if (kind === 'storm')
      for (let i = 0; i < 14; i++) this.fx.spark(x, y, z, rand(-40, 40), rand(-40, 40), rand(-40, 40), rand(0.08, 0.2), 0.1, r, g, b, 0, 8);
    else this.fx.shock(x, y, z, 4, 0.2, r, g, b, false);
    s.recoil = (kind === 'siege' ? 7 : 4) + n * 0.6;
    s.vel.addScaledVector(_aim, (kind === 'siege' ? -14 : -7) * wider(n));
    this.rig.shake((kind === 'siege' ? 0.4 : 0.22) + n * 0.06);
    this.audio.bombAway(s.st.bomb, n);
    this.ways.dynamo.thrown(n);
  }
  stepBombs(dt: number) {
    const w = this.world;
    for (const b of this.bay.bombs.items) {
      if (b.life <= 0) continue;
      if (b.kind === 'seam') {
        this.sew(b, dt);
        continue;
      }
      if (b.well > 0) {
        if (b.kind === 'sun') this.shine(b, dt);
        else this.drag(b, dt);
        continue;
      }
      this.bay.fly(b, dt);
      // locked on to something close, it opens before it gets there, or all that was marked beside it would go free
      if (b.kind === 'swarm' && (b.age > (this.ways.swoop.on ? 0.05 : 0.16) || (b.home && b.t?.alive && b.t.pos.distanceTo(b.p) < 24))) {
        this.scatterSwarm(b);
        continue;
      }
      const { x, y, z } = b.p;
      let hit = b.life <= 0 || (b.kind === 'sun' && b.age > 0.9 && !(b.home && b.t?.alive)) || w.solid(x, y - 0.8, z) || w.inGate(x, y, z, 0.6);
      if (!hit)
        for (const c of this.targets)
          if (c.alive && c.pos.distanceToSquared(b.p) < (Math.sqrt(reachOf(c)) + 1) ** 2) {
            hit = true;
            break;
          }
      if (!hit)
        for (const c of w.colliders)
          if (y < c.top && y > c.low && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + 0.6) ** 2) {
            hit = true;
            break;
          }
      if (hit && (b.kind === 'well' || b.kind === 'sun')) {
        b.well = b.kind === 'sun' ? this.up('burn') : CFG.wellTime + CFG.wellLonger * b.n;
        b.life = 9;
        b.v.set(0, 0, 0);
        if (b.kind === 'sun') this.audio.sunHum(x, z, b.well);
        else {
          this.audio.well(x, z, b.well);
          this.ways.haunt.opened(b);
        }
      } else if (hit && !(b.kind === 'swarm' && this.ways.swoop.open(b))) this.explode(b);
    }
  }
  /** The Needle's bomb: a line charge. Its head runs straight ahead through everything but rock and gates, laying a stitch
      every few metres. Enemies beside a stitch are held. Then the thread pulls tight and the stitches go off in turn. */
  sew(b: Bomb, dt: number) {
    const w = this.world,
      R = CFG.seamBlast * wider(b.n),
      step = seamStep(b);
    if (b.pull < 0) {
      this.bay.fly(b, dt);
      if (b.t && (!b.t.alive || b.t.pos.distanceTo(b.p) < 14)) b.t = null; // past what it was aimed at it holds its line
      const { x, y, z } = b.p,
        gap = b.laid ? b.row[b.laid - 1].p.distanceTo(b.p) : 99,
        end =
          b.life <= 0 ||
          w.solid(x, y - 0.8, z) ||
          w.inGate(x, y, z, 0.6) ||
          w.colliders.some(c => y < c.top && y > c.low && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r ** 2);
      if (b.age > 0.05 && (gap >= CFG.seamGap || (end && gap > 4))) {
        b.along.copy(b.v).normalize();
        this.bay.lay(b);
        this.audio.stitchDown(x, z, b.laid);
      }
      b.life = Math.max(b.life, 0.01);
      if (end || b.laid === b.most) {
        b.pull = 0;
        b.v.set(0, 0, 0);
      }
    } else {
      b.age += dt;
      b.pull += dt;
      while (b.blown < b.laid && b.pull >= CFG.seamWait + b.blown * step) this.unpick(b, b.blown++);
      if (b.pull > CFG.seamWait + b.laid * step + 0.4) this.bay.douse(b);
    }
    for (const c of this.targets) {
      if (!c.alive || !isFoe(c)) continue;
      for (let i = b.blown; i < b.laid; i++)
        if (b.row[i].p.distanceToSquared(c.pos) < R * R) {
          c.vel.multiplyScalar(Math.exp(-14 * dt));
          break;
        }
    }
  }
  /** Stitch `n` goes off. Each target answers to the stitch it is nearest, so the row hits everything along it once. */
  unpick(b: Bomb, n: number) {
    const p = b.row[n].p,
      R = CFG.seamBlast * wider(b.n),
      near = (c: THREE.Vector3) => {
        for (let i = 0; i < b.laid; i++) if (i !== n && b.row[i].p.distanceToSquared(c) < p.distanceToSquared(c)) return false;
        return true;
      };
    this.bay.snap(p, b.along, wider(b.n));
    this.audio.stitchSnap(p.x, p.z, n);
    if (n === 0) {
      this.wave(p, 0.7);
      this.rig.punch(4);
    }
    this.rig.shake(clamp(0.5 - p.distanceTo(this.skiff.pos) / 220, 0.12, 0.4));
    for (const c of this.targets) {
      if (!c.alive || !near(c.pos)) continue;
      const d = c.pos.distanceTo(p) - (c.kind === 'core' ? c.rad : 0);
      if (d > R) continue;
      this.shotDir.copy(b.along);
      this.blastHit(c, d < CFG.bombCore * wider(b.n), p, CFG.bombCoreDamage * harder(b.n), b.n);
      this.hitstop = Math.max(this.hitstop, CFG.hitstop * 0.6);
    }
    for (const q of this.bay.barrels) if (q.alive && q.p.distanceTo(p) < R) this.bay.light(q, 0.1);
    for (const h of this.bay.shells) if (h.hp > 0 && h.p.distanceTo(p) < R) this.chip(h, 99);
    for (const o of this.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && o.p.distanceTo(p) < R) this.drones.fizz(o);
  }
  /** The Arrow's bomb opens into seekers, each after a different target where there are enough to go round. */
  scatterSwarm(b: Bomb) {
    if (this.ways.swoop.open(b)) return;
    const dir = b.v.clone().normalize(),
      side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(),
      up = new THREE.Vector3().crossVectors(side, dir),
      prey = this.targets
        .filter(c => c.alive && c.pos.distanceTo(b.p) < 120 && _v1.copy(c.pos).sub(b.p).normalize().dot(dir) > -0.2)
        .sort((p, q) => p.pos.distanceTo(b.p) - q.pos.distanceTo(b.p));
    const locked = b.home && b.t?.alive ? b.t : null,
      also = b.prey.filter(c => c.alive && c !== locked);
    if (!locked && this.lock?.alive) prey.unshift(this.lock);
    const row = CFG.missiles,
      all = row + CFG.missilesMore * b.n,
      apart = Math.min(prey.length, 5 + b.n * 2),
      /** Locked on, every other one goes for the target and the rest are shared out between what else was marked. */
      whose = (i: number) => (locked ? (i % 2 && also.length ? also[(i >> 1) % also.length] : locked) : prey.length ? prey[i % apart] : null);
    for (let i = 0; i < all; i++) {
      // rings, each opening wider than the one inside it
      const ring = Math.floor(i / row),
        out = 38 + ring * 24,
        a = ((i % row) / Math.min(row, all - ring * row)) * TAU + ring * 0.4,
        v = dir
          .clone()
          .multiplyScalar(74)
          .addScaledVector(side, Math.cos(a) * out)
          .addScaledVector(up, Math.sin(a) * out);
      this.bay.seek(b.p, v, whose(i), 1 + b.n * 0.07, 1.9 + (i / all) * b.n * 0.12);
    }
    this.fx.flash(b.p.x, b.p.y, b.p.z, 4 * wider(b.n), 0.14, 2.4, 0.55, 0.35);
    this.fx.shock(b.p.x, b.p.y, b.p.z, 4 * wider(b.n), 0.22, 1.7, 0.32, 0.2, false);
    this.audio.fan(all);
    this.bay.douse(b);
  }
  stepMissiles(dt: number) {
    const w = this.world;
    for (const m of this.bay.missiles.items) {
      if (m.life <= 0) continue;
      m.life -= dt;
      // a big swarm has more seekers than there are enemies: those whose target is gone go after the next one
      if (m.body.scale.x > 1.3 && m.t && !m.t.alive) m.t = this.nextPrey(m.p);
      const t = m.t?.alive ? m.t : null;
      if (t) {
        _v1.copy(t.pos).sub(m.p).normalize().multiplyScalar(112);
        m.v.lerp(_v1, 1 - Math.exp(-(2 + Math.max(0, 1.9 - m.life) * 7) * dt));
      }
      m.p.addScaledVector(m.v, dt);
      if (m.life <= 0) {
        // burnt out over nothing: it only falls apart, or a whole swarm doing so at once near the ship would hide everything
        this.bay.spend(m);
        this.bay.salvo.split(m.p, m.v, 3, 0.75, 4);
        continue;
      }
      let hit = w.solid(m.p.x, m.p.y, m.p.z) || w.inGate(m.p.x, m.p.y, m.p.z);
      for (const c of this.targets) {
        if (hit) break;
        hit = c.alive && c.pos.distanceToSquared(m.p) < reachOf(c) + 3;
      }
      if (hit) this.popMissile(m);
    }
  }
  /** The enemy nearest to a spot, if there is one within reach of a seeker. */
  nextPrey(p: THREE.Vector3, but: Target | null = null) {
    let best: Target | null = null,
      d = 90 * 90;
    for (const c of this.targets) {
      const q = c.alive && c !== but ? c.pos.distanceToSquared(p) : d;
      if (q < d) ((d = q), (best = c));
    }
    return best;
  }
  /** Whatever this hits, it hits as a bomb does. */
  asBomb(go: () => void) {
    this.bombing = true;
    go();
    this.bombing = false;
  }
  /** How far out a target can be hit, squared. */
  reachOf(c: Target) {
    return reachOf(c);
  }
  popMissile(m: Missile) {
    const p = m.p;
    this.bay.spend(m);
    this.fx.flash(p.x, p.y, p.z, 3.4, 0.13, 2.4, 0.55, 0.35);
    this.bay.salvo.split(p, m.v);
    this.audio.seeker(p.x, p.z);
    this.shotDir.copy(m.v).normalize();
    this.asBomb(() => {
      for (const c of this.targets)
        if (c.alive && c.pos.distanceTo(p) < Math.sqrt(reachOf(c)) + 3.5)
          this.smite(c, p.x, p.y, p.z, -this.shotDir.x, -this.shotDir.z, (c.kind === 'core' ? 6 : 4) * this.might('bomb', c));
    });
    for (const b of this.bay.barrels) if (b.alive && b.p.distanceTo(p) < 5) this.bay.light(b, 0.05);
    for (const h of this.bay.shells) if (h.hp > 0 && h.p.distanceTo(p) < 6) this.chip(h, 3);
  }
  /** The Shadow's singularity: hauls in every enemy and shot around it, then collapses. */
  drag(b: Bomb, dt: number) {
    b.well -= dt;
    b.age += dt;
    const R = CFG.wellFar * wider(b.n) * this.ways.haunt.pull;
    for (const c of this.targets) {
      if (!c.alive || (c.kind !== 'drone' && !isFoe(c)) || c.kind === 'turret') continue;
      const D = _v1.copy(b.p).sub(c.pos).length();
      if (D > R || D < 1) continue;
      c.pos.addScaledVector(_v1, Math.min(1, ((38 * (1 - D / R) + 14) * dt) / D));
      if (isFoe(c)) c.vel.multiplyScalar(0.94);
      // it is being pulled apart: a thread of its own matter runs ahead of it into the dark
      if (Math.random() < dt * 26) {
        const v = rand(46, 80) / D;
        this.fx.spark(c.pos.x + rand(-1, 1), c.pos.y + rand(-1, 1), c.pos.z + rand(-1, 1), _v1.x * v, _v1.y * v, _v1.z * v, Math.min(0.45, D / 70), rand(0.14, 0.26), 3.4, 0.5, 1.3, 0, 0);
      }
    }
    for (const o of this.drones.orbs.items) {
      if (o.life <= 0 || o.back) continue;
      const D = _v1.copy(b.p).sub(o.p).length();
      if (D < 4) this.drones.fizz(o);
      else if (D < R) o.v.addScaledVector(_v1, (420 * dt) / D);
    }
    const a = rand(TAU),
      u = rand(-1, 1),
      h = Math.sqrt(1 - u * u),
      r = rand(12, R * 0.88);
    this.fx.spark(
      b.p.x + Math.cos(a) * h * r,
      b.p.y + u * r,
      b.p.z + Math.sin(a) * h * r,
      -Math.cos(a) * h * r * 3 - Math.sin(a) * 22,
      -u * r * 3,
      -Math.sin(a) * h * r * 3 + Math.cos(a) * 22,
      0.34,
      0.12,
      1.5,
      0.8,
      3.6,
      0,
      0,
    );
    if (b.well <= 0) this.explode(b);
  }
  /** The Halo's little sun: burns everything close to it until it goes out with a bang. */
  shine(b: Bomb, dt: number) {
    const R = 21 * wider(b.n),
      p = b.p,
      was = b.well;
    b.well -= dt;
    b.age += dt;
    const a = rand(TAU),
      u = rand(-1, 1),
      h = Math.sqrt(1 - u * u),
      r = b.sun?.r ?? 3;
    this.fx.spark(
      p.x + Math.cos(a) * h * r,
      p.y + u * r,
      p.z + Math.sin(a) * h * r,
      Math.cos(a) * h * 26,
      u * 26,
      Math.sin(a) * h * 26,
      rand(0.4, 0.8),
      rand(0.14, 0.34),
      4,
      2.1,
      0.5,
      0,
      1,
    );
    for (const o of this.drones.orbs.items) if (o.life > 0 && !o.back && o.p.distanceTo(p) < 13 * wider(b.n)) this.drones.fizz(o);
    if (Math.floor(was / 0.3) !== Math.floor(b.well / 0.3)) {
      this.fx.shock(p.x, p.y, p.z, R * 0.6, 0.4, 0.5, 0.22, 0.05, false); // faint and well inside its reach: it comes three times a second
      this.fx.light(p.x, p.y, p.z, 0xffb45a, 240, 0.45); // each burn lights the stone round it
      b.sun?.flare();
      for (const c of this.targets) {
        if (!c.alive || c.pos.distanceTo(p) - (c.kind === 'core' ? c.rad : 0) > R) continue;
        // what it burns catches: flames stand up off it
        for (let i = 0; i < 5; i++) this.fx.spark(c.pos.x + rand(-1.2, 1.2), c.pos.y + rand(-1, 1), c.pos.z + rand(-1.2, 1.2), rand(-2, 2), rand(5, 13), rand(-2, 2), rand(0.3, 0.6), rand(0.14, 0.26), 4.4, rand(1, 2.4), 0.3, -4, 1.5);
        this.shotDir.copy(c.pos).sub(p).normalize();
        this.smite(c, c.pos.x, c.pos.y, c.pos.z, -this.shotDir.x, -this.shotDir.z, c.kind === 'core' ? 5 * (1 + 0.1 * b.n) : 2.6 * harder(b.n));
      }
      for (const q of this.bay.barrels) if (q.alive && q.p.distanceTo(p) < R) this.bay.light(q, 0.1);
      for (const q of this.bay.shells) if (q.hp > 0 && q.p.distanceTo(p) < R) this.chip(q, 2);
    }
    if (b.well <= 0) this.explode(b);
  }
  /** The Spark's storm: from where it lands to the nearest enemy, then the nearest to that, and so on. */
  chain(from: THREE.Vector3, size: number) {
    const done = new Set<Target>(),
      at = from.clone();
    for (let n = 0; n < leaps(size); n++) {
      let next: Target | null = null,
        nd = LEAP * LEAP;
      for (const c of this.targets) {
        const d = c.alive && !done.has(c) ? c.pos.distanceToSquared(at) : 1e9;
        if (d < nd) {
          nd = d;
          next = c;
        }
      }
      if (!next) break;
      done.add(next);
      const to = next.pos;
      this.bay.salvo.leap(at, to);
      this.fx.flash(to.x, to.y, to.z, 4, 0.16, 1, 2.6, 0.6);
      this.audio.leap(to.x, to.z);
      this.shotDir.copy(to).sub(at).normalize();
      at.copy(to);
      this.smite(next, to.x, to.y, to.z, -this.shotDir.x, -this.shotDir.z, (next.kind === 'core' ? 26 : 9 * harder(size)) * this.might('bomb', next));
    }
    if (done.size > 1) this.hud.call(`${done.size} STRUCK`, 'hot');
    this.ways.dynamo.chained(from, [...done], size);
  }
  explode(b: Bomb) {
    this.bay.douse(b, true);
    const big = wider(b.n),
      R = blastOf(b.kind, b.n),
      p = b.p;
    if (b.v.lengthSq() < 1) b.v.set(0, -1, 0);
    this.bay.burst(p, this.world.ground(p.x, p.z, p.y + 2), R, b.kind, b.n);
    this.audio.bombBurst(p.x, p.z, b.kind, b.n);
    this.land?.blown?.(p, R);
    this.detonate(p, b.v, R, big * CFG.bombCore * (b.kind === 'siege' ? 1.5 : 1), Math.min(CFG.bombMost, harder(b.n) * CFG.bombCoreDamage * (b.kind === 'siege' ? 1.4 : 1)), b.n);
    for (const o of this.drones.orbs.items) if (o.life > 0 && !o.back && o.p.distanceTo(p) < R) this.drones.fizz(o);
    if (b.kind === 'storm') this.chain(p, b.n);
    if (b.kind === 'well') this.ways.haunt.shut(p, b.n);
    const again = b.kind === 'siege' ? this.up('shock') : 0;
    if (again) this.aftershock(p.clone(), R * again, harder(b.n) * again);
    this.hitstop = CFG.hitstop * (1.6 + b.n * 0.25);
  }
  /** Upgraded, the siege bomb's crater goes up again half a second later. Nothing is at the heart of this one: it hits
      everything as the edge of a blast does. */
  private aftershock(p: THREE.Vector3, R: number, k: number) {
    this.bay.later(0.55, () => {
      this.bay.burst(p, this.world.ground(p.x, p.z, p.y + 2), R, 'siege', 0);
      this.audio.bombBurst(p.x, p.z, 'siege', 0);
      this.detonate(p, UPWARD, R, -99, Math.min(CFG.bombMost * 0.4, CFG.bombCoreDamage * 0.7 * k));
      this.hitstop = CFG.hitstop;
    });
  }
  /** Everything inside a blast is hit at once: shields go, crystals and enemies break, barrels catch, and the Void Titan feels it. */
  detonate(p: THREE.Vector3, push: THREE.Vector3, R: number, core: number, coreDamage: number, n = 0) {
    const near = p.distanceTo(this.skiff.pos);
    this.wave(p, 1.3 + n * 0.12);
    this.rig.shake(clamp(1.1 - near / 110, 0.3, 0.8) + n * 0.05);
    this.rig.punch(5 + n);
    let broke = 0;
    for (const c of this.targets) {
      if (!c.alive) continue;
      _aim.copy(c.pos).sub(p);
      const d = _aim.length() - (c.kind === 'core' ? c.rad : 0);
      if (d > R) continue;
      this.shotDir.copy(d > 0.5 ? _aim.normalize() : _aim.copy(push).normalize());
      if (this.blastHit(c, d < core, p, coreDamage, n)) broke++;
    }
    for (const q of this.bay.barrels) {
      const d = q.p.distanceTo(p);
      if (q.alive && d < R) this.bay.light(q, 0.06 + d * 0.014);
    }
    for (const h of this.bay.shells) if (h.hp > 0 && h.p.distanceTo(p) < R) this.chip(h, 99);
    if (broke > 1) this.hud.call(`${broke} IN ONE BLAST`, 'hot');
  }
  /** Lit barrels count down here, so a cluster goes off as a ripple rather than all at once. */
  stepBarrels(dt: number) {
    for (const b of this.bay.barrels) {
      if (!b.alive || b.fuse < 0) continue;
      b.fuse -= dt;
      if (b.fuse > 0) continue;
      this.blow(b);
    }
  }
  blow(b: Barrel) {
    b.alive = b.cage.visible = b.core.visible = false;
    const s = this.skiff,
      p = b.p,
      d = p.distanceTo(s.pos);
    this.bay.pickups.gout(p, p.y - 1.1);
    this.audio.boom(p.x, p.z);
    this.earn(50);
    this.detonate(p, UPWARD, CFG.barrelBlast, CFG.barrelCore, 12);
    if (d < 8 && !s.plated && !s.phased) {
      _nose.copy(s.pos).sub(p).normalize();
      s.vel.addScaledVector(_nose, 30);
      s.damage(CFG.barrelHurt, _nose.x, _nose.z);
    }
  }
  /** Knocks pieces off a cracked shell; the last one frees the charge inside. */
  chip(h: Shell, dmg: number) {
    h.hp -= dmg;
    h.hit = 1;
    const { x, y, z } = h.p;
    if (h.hp > 0) {
      this.fx.hit(x, y + 1, z, 0, 0, 2.2, 1.9, 1.5);
      this.audio.crack(x, z);
      return;
    }
    h.body.visible = false;
    this.audio.crumble();
    this.rig.shake(0.2);
    this.addFlow(0.5, 'CHARGE FREED');
    this.earn(150);
    for (let i = 0; i < 26; i++)
      this.fx.shard(
        x + rand(-2, 2),
        y + rand(-1, 3),
        z + rand(-2, 2),
        rand(-15, 15),
        rand(3, 18),
        rand(-15, 15),
        rand(1, 2.2),
        rand(0.4, 1.1),
        0.75,
        0.6,
        0.48,
      );
    for (let i = 0; i < 10; i++)
      this.fx.puff(x, y, z, rand(-9, 9), rand(0, 8), rand(-9, 9), rand(0.5, 1.1), rand(0.9, 1.9), 0.8, 0.68, 0.55);
    this.fx.flash(x, y, z, 5, 0.18, 0.7, 1.4, 3.4);
  }
  /** One target's share of a blast of size `n`. True if it broke. */
  blastHit(c: Target, full: boolean, p: THREE.Vector3, coreDamage: number, n = 0) {
    const hard = harder(n) * this.might('bomb', c);
    if (c.kind === 'gong') {
      this.ring(c, c.pos.x, c.pos.y, c.pos.z, 0, 0, (full ? 12 : 6) * hard);
      return !c.alive;
    }
    if (c.kind === 'fox') return !!this.land?.struck(c, (full ? 1 : 0.5) * hard, 'bomb');
    if (c.kind === 'core') {
      this.hud.mark('kill');
      this.score += 400;
      this.coreHit(coreDamage * (full ? 1 : 0.6) * this.might('bomb', c));
      return false;
    }
    if (c.kind === 'sand') {
      this.hud.mark('kill');
      return !!this.land?.struck(c, (full ? 1 : 0.5) * hard, 'bomb');
    }
    if (c.kind === 'seal') {
      this.hud.mark('kill');
      if (c.by === 'wall') this.world.warren!.hurt(c, full ? 24 : 12, this);
      else this.tunnel.hurt(c, full ? 24 : 12, this, true);
      return !c.alive;
    }
    if (c.kind === 'part') {
      this.hud.mark('kill');
      const was = c.alive;
      // only the shackle nearest the blast feels its size, or one big bomb would break all four and skip most of the fight
      const first = !this.keeper.targets.some(q => q !== c && q.alive && q.pos.distanceToSquared(p) < c.pos.distanceToSquared(p));
      this.keeperHit(c, (full ? 24 : 12) * (first ? harder(n) : 1) * this.might('bomb', c));
      return was && !c.alive;
    }
    if (isFoe(c)) {
      // blasts go round a brute's plate, which is what they are for
      this.hud.mark('kill');
      c.sh = 0;
      c.hit = 1;
      c.hp -= (full ? 12 : 6) * hard;
      if (c.hp > 0) return false;
      this.wreck(c);
      return true;
    }
    const shielded = c.sh > 0;
    if (shielded) {
      c.sh = 0;
      c.shield?.hit(p.x, p.y, p.z);
      c.shield?.drop();
      this.audio.shieldBreak(c.pos.x, c.pos.z);
    }
    c.hit = 1;
    this.hud.mark('kill');
    if (c.kind === 'drone') {
      if (!full && shielded) return false;
      this.wreck(c);
      return true;
    }
    if (c.kind === 'node' ? !full || (shielded && n < CFG.bombSizes) : !full && !c.cracked) {
      // a pylon takes two bombs, or one held to its full size. A crystal on the rim is left cracked open
      if (c.cracked) return false;
      c.cracked = true;
      c.hold = CFG.crackHold;
      if (c.kind === 'node') this.warden.crackNode(c);
      this.fx.crack(c.pos.x, c.pos.y, c.pos.z, this.shotDir);
      this.audio.crack(c.pos.x, c.pos.z);
      return false;
    }
    if (c.kind === 'node') this.nodeDown(c);
    else this.shatter(c);
    return true;
  }
  stow(c: Charge) {
    if (this.charges >= CFG.chargeMax) return;
    this.charges++;
    this.bay.pickups.take(c);
    this.audio.cell(this.charges);
    this.earn(100);
  }
  /** Something that swims takes the ship along, so far: what it has fired goes along too. */
  tow(by: THREE.Vector3) {
    for (const b of this.bolts.pool.items)
      if (b.life > 0) {
        b.p.add(by);
        b.quill?.from.add(by);
      }
    for (const list of [this.bay.bombs.items, this.bay.missiles.items]) for (const b of list) if (b.life > 0) b.p.add(by);
    this.runes.tow(by);
  }
  stepBolts(dt: number) {
    for (const b of this.bolts.pool.items) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const q = b.quill;
      if (q) {
        if (b.life <= 0) this.ways.quills.spent(q);
        else if (!this.ways.quills.fly(b, q, dt)) continue;
      } else if (b.t && b.t.alive) {
        const sp = b.v.length();
        _v1.copy(b.t.pos);
        if (runs(b.t)) _v1.addScaledVector(b.t.vel, b.p.distanceTo(b.t.pos) / sp);
        _v1.sub(b.p).normalize().multiplyScalar(sp);
        b.v.lerp(_v1, 1 - Math.exp(-(isFoe(b.t) ? 13 : 7) * dt)).setLength(sp);
      }
      const ax = b.p.x,
        ay = b.p.y,
        az = b.p.z,
        L = b.v.length() || 1;
      b.p.addScaledVector(b.v, dt);
      const ux = b.v.x / L,
        uy = b.v.y / L,
        uz = b.v.z / L,
        seg = L * dt;
      for (const c of this.targets) {
        if (!c.alive || c === q?.last) continue;
        const t = clamp((c.pos.x - ax) * ux + (c.pos.y - ay) * uy + (c.pos.z - az) * uz, 0, seg),
          dx = ax + ux * t - c.pos.x,
          dy = (ay + uy * t - c.pos.y) * (c.kind === 'crystal' ? 0.6 : 1),
          dz = az + uz * t - c.pos.z;
        if (dx * dx + dy * dy + dz * dz < reachOf(c)) {
          b.life = 0;
          this.hits++;
          this.shotDir.set(ux, uy, uz);
          this.strike(c, ax + ux * t, ay + uy * t, az + uz * t, -ux, -uz, b.dmg * this.might('gun', c));
          if (q) this.ways.quills.met(b, q, c, ax + ux * t, ay + uy * t, az + uz * t);
          if (this.skiff.st.gun === 'sting') {
            this.sting(c, ax + ux * t, ay + uy * t, az + uz * t);
            this.ways.volts.met(c);
          }
          break;
        }
      }
      if (b.life <= 0) continue;
      for (const q of this.bay.barrels)
        if (q.alive && q.p.distanceToSquared(b.p) < 4.5) {
          this.bay.light(q, 0.03);
          b.life = 0;
          break;
        }
      for (const h of this.bay.shells)
        if (b.life > 0 && h.hp > 0 && h.p.distanceToSquared(b.p) < 11) {
          this.chip(h, b.dmg);
          b.life = 0;
        }
      if (b.life <= 0) continue;
      if (this.world.solid(b.p.x, b.p.y, b.p.z) || this.world.inGate(b.p.x, b.p.y, b.p.z)) {
        b.life = 0;
        if (this.world.realm?.on) this.world.realm.chip?.(b.p.x, b.p.y, b.p.z);
        if (!this.world.warren!.met(b.p.x, b.p.y, b.p.z, b.dmg, this)) this.fx.hit(b.p.x, b.p.y + 0.3, b.p.z, -ux * 0.3, -uz * 0.3);
        continue;
      }
      for (const c of this.world.colliders) {
        if (b.p.y > c.top || b.p.y < c.low) continue;
        const t = clamp((c.x - ax) * ux + (c.z - az) * uz, 0, seg),
          dx = ax + ux * t - c.x,
          dz = az + uz * t - c.z;
        if (dx * dx + dz * dz < c.r * c.r * 0.72) {
          b.life = 0;
          this.fx.hit(ax + ux * t, ay + uy * t, az + uz * t, -ux, -uz);
          break;
        }
      }
    }
  }
  contacts() {
    const s = this.skiff,
      p = s.pos,
      through = this.ways.through && s.speed > CFG.hitSpeed,
      wide = through ? HOW.throughWide : s.plated && s.speed > CFG.ramSpeed ? 3.2 * (s.plateBig - 1) : 0; // how much further out than the hull it hits
    for (const c of this.crystals.list) {
      if (!c.alive) continue;
      const dx = p.x - c.pos.x,
        dy = (p.y - c.pos.y) * 0.62, // taller than it is wide
        dz = p.z - c.pos.z,
        d = len(dx, dy, dz);
      if (d < 3.7 + wide && d > 0) {
        const free = s.plated;
        if (s.phased) continue;
        if (through) {
          // the first pass takes the shield off, and the one after that the crystal
          this.shotDir.copy(s.vel).normalize();
          if (c.sh > 0) {
            if (c.hit > 0.15) continue; // still the same pass
            this.blastHit(c, false, c.pos, 0);
            c.hit = 1;
          } else this.shatter(c, true);
          this.ways.broke(c.pos);
          continue;
        }
        if (free ? s.speed > CFG.ramSpeed : s.speed > CFG.hitSpeed) {
          this.shotDir.copy(s.vel).normalize();
          if (free || c.sh <= 0) {
            this.shatter(c, true);
            s.hurt = free ? s.hurt : 0;
            if (!free) s.damage(8, dx / d, dz / d);
          } else {
            // without the ram plate you only strip the shield, and it hurts
            this.blastHit(c, false, c.pos, 0);
            s.damage(14, dx / d, dz / d);
            this.shove(dx / d, dy / d, dz / d, 3.7 - d, 0);
          }
        } else {
          this.shove(dx / d, dy / d, dz / d, 3.7 - d, 0.7);
          c.hit = 1;
        }
        continue;
      }
      for (const q of c.sats) {
        const ex = p.x - q.position.x,
          ez = p.z - q.position.z,
          e = len(ex, ez);
        if (e < 2 && Math.abs(p.y - q.position.y) < 2.6 && s.damage(9, ex / (e || 1), ez / (e || 1))) {
          s.vel.x += (ex / (e || 1)) * 16;
          s.vel.z += (ez / (e || 1)) * 16;
        }
      }
    }
    for (const d of this.targets) {
      if (!d.alive || s.phased || (d.kind !== 'drone' && !isFoe(d))) continue;
      const r = (d.kind === 'brute' ? 5 : 3) + wide,
        D = _aim.copy(p).sub(d.pos).length();
      if (D > r || D < 0.01) continue;
      _aim.multiplyScalar(1 / D);
      const free = s.plated || through;
      if (free ? s.speed > CFG.ramSpeed : s.speed > CFG.hitSpeed && d.kind !== 'brute') {
        this.wreck(d);
        if (through) this.ways.broke(d.pos);
        if (!free) s.damage(8, _aim.x, _aim.z);
      } else this.shove(_aim.x, _aim.y, _aim.z, r - D, 0.4);
    }
    if ((this.keeper.active || this.keeper.settled) && !s.phased) {
      const deep = this.keeper.touch(p, _aim);
      if (deep > 0) this.shove(_aim.x, _aim.y, _aim.z, deep, 0.5);
    }
    for (const b of this.bay.barrels)
      if (b.alive && !s.phased && b.p.distanceToSquared(p) < 6.5) {
        if (s.speed > 24) this.bay.light(b, 0);
        else {
          _aim.copy(p).sub(b.p).normalize();
          this.shove(_aim.x, _aim.y, _aim.z, 0.3, 0);
        }
      }
    for (const h of this.bay.shells) {
      if (h.hp <= 0 || s.phased) continue;
      const D = _aim.copy(p).sub(h.p).length();
      if (D > 4.6 + wide || D < 0.01) continue;
      _aim.multiplyScalar(1 / D);
      if (s.plated || s.speed > CFG.hitSpeed) {
        this.chip(h, 99);
        if (!s.plated && !through) s.damage(6, _aim.x, _aim.z);
      } else this.shove(_aim.x, _aim.y, _aim.z, 4.6 - D, 0.3);
    }
    if (this.warden.active)
      for (const t of this.warden.targets) {
        const r = t.kind === 'core' ? 20 : 5.6;
        if (t.kind === 'node' && !t.alive) continue;
        const D = _aim.copy(p).sub(t.pos).length();
        if (D > r || D < 0.01) continue;
        _aim.multiplyScalar(1 / D);
        this.shove(_aim.x, _aim.y, _aim.z, r - D, 0.6);
      }
    for (const c of this.bay.charges) if (!c.away && !(c.shell && c.shell.hp > 0) && c.p.distanceToSquared(p) < (c.dry ? 31 * c.big ** 2 : 24)) this.stow(c);
    for (const t of this.world.trees) {
      // cypresses burst into leaves instead of stopping you
      if (t.cool > 0 || p.y > t.top || p.y < t.low) continue;
      const dx = p.x - t.x,
        dz = p.z - t.z,
        q = t.r + 1.3;
      if (dx * dx + dz * dz > q * q) continue;
      t.cool = 1.2;
      s.vel.multiplyScalar(0.92);
      this.rig.shake(0.16);
      this.audio.rustle();
      for (let i = 0; i < 16; i++)
        this.fx.spark(
          t.x + rand(-1, 1),
          p.y + rand(-1.5, 2),
          t.z + rand(-1, 1),
          s.vel.x * 0.5 + rand(-9, 9),
          rand(0, 11),
          s.vel.z * 0.5 + rand(-9, 9),
          rand(0.5, 1.2),
          rand(0.12, 0.24),
          t.leaf?.[0] ?? rand(0.12, 0.3),
          t.leaf ? t.leaf[1] * rand(0.5, 1.6) : rand(0.3, 0.45),
          t.leaf?.[2] ?? rand(0.1, 0.16),
          9,
          2.6,
        );
    }
    if (!this.world.calmed) for (const r of this.world.rings) {
      const dx = p.x - r.x,
        dz = p.z - r.z,
        side = dx * r.nx + dz * r.nz,
        lat = dx * r.nz - dz * r.nx,
        near = Math.abs(side) < 9 && len(lat, p.y - r.y) < r.R;
      if (near && r.side && Math.sign(side) !== Math.sign(r.side) && r.cool <= 0) this.passRing(r);
      r.side = near ? side || 0.01 : 0;
    }
  }
  /** Pushes the skiff out of something round and lets it bounce. */
  shove(nx: number, ny: number, nz: number, deep: number, k: number) {
    const s = this.skiff;
    s.pos.x += nx * deep;
    s.pos.y += ny * deep;
    s.pos.z += nz * deep;
    s.repel(nx, ny, nz, k);
  }
  passRing(r: EnergyRing) {
    r.cool = 7;
    r.pulse = 1;
    this.ringsHit++;
    this.ringChain = this.ringT > 0 ? this.ringChain + 1 : 1;
    this.ringT = 9;
    if (this.ringChain === 1) this.climbed.clear();
    if (r.climb && this.climbed.add(r).size === CLIMB) this.find('climb');
    const s = this.skiff;
    this.addFlow(2, this.ringChain > 1 ? `SPEED RING x${this.ringChain}` : 'SPEED RING');
    this.earn(400);
    this.rig.shake(0.18);
    this.wave(s.pos, 0.5);
    s.boost = Math.min(s.st.cell, s.boost + 0.6); // there are few of them, so each is worth going for
    s.hull = Math.min(s.st.hull, s.hull + 16);
    s.kick(0.75);
    this.audio.chime(Math.min(this.ringChain - 1, 6));
    const c = Math.cos(r.yaw),
      n = Math.sin(r.yaw),
      R = Math.min(r.R, 8);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * TAU,
        u = Math.cos(a) * R,
        h = Math.sin(a) * R;
      this.fx.spark(
        r.x + u * c,
        r.y + h,
        r.z - u * n,
        s.vel.x * 0.45 + u * c * 0.9,
        h * 0.9,
        s.vel.z * 0.45 - u * n * 0.9,
        rand(0.35, 0.8),
        0.11,
        1.1,
        2.9,
        2.5,
        0,
        1.5,
      );
    }
  }
  simulate(dt: number) {
    TIME.value += dt;
    const s = this.skiff,
      playing = this.flying && !this.asleep,
      alive = playing || this.phase === STATE.FINALE;
    if (this.adrift) {
      // nothing moves on in steps without a ship, so all of it would hang in the air behind the summary
      this.adrift = false;
      this.bolts.clear();
      this.bay.quench();
      this.ways.reset();
    }
    if (playing) {
      this.readInput(dt);
    } else {
      this.inp.steer = this.inp.lift = 0;
      this.inp.pitch = damp(this.inp.pitch, 0.02, 2, dt);
      this.inp.over = damp(this.inp.over, 0, 4, dt);
      this.inp.boost = false;
      this.inp.fire = this.bombHeld = false;
      this.letDrop();
      this.inp.throttle = alive ? 1 : 0;
      this.inp.plane = false;
    }
    if (playing) {
      if (!this.below) this.elapsed += dt;
      this.ringT -= dt;
      this.bombT = Math.max(0, this.bombT - dt);
      this.bombGap -= dt;
      this.bombBuffer -= dt;
      this.powerT = Math.max(0, this.powerT - dt);
      this.powerBuffer -= dt;
      this.missT = this.missT - dt;
      this.flowT -= dt;
      if (this.flowT <= 0 && this.flowPts > 0)
        this.flowPts = Math.max(0, this.flowPts - CFG.flowDrain * dt * (1 + this.flowPts * 0.12));
    }
    // the Halo's boost: everything but the skiff and its own shots runs slow
    this.tempo = damp(this.tempo, s.st.drive === 'time' && s.boosting && playing ? this.up('slow') : 1, 9, dt);
    const h = STEP,
      them = dt * this.tempo;
    this.acc = s.dead ? 0 : this.acc + dt;
    s.slipped(this.inp);
    while (this.acc >= h) {
      this.acc -= h;
      if (this.rollBuffer > 0) {
        this.rollBuffer -= h;
        if (playing && (this.touch.on ? this.tapRoll() : this.freeRoll())) this.rollBuffer = 0;
      }
      const { flick } = this.helm;
      if (flick.t > 0) {
        flick.t -= h;
        if (playing && (this.thread() || s.trick(flick.x < 0 ? 1 : -1, this.inp, flick))) flick.t = 0;
      }
      s.step(h, this.inp);
      this.ways.chain.carry(h);
      this.ways.tracer.carry(h);
      if (alive) {
        this.contacts();
        this.hazards.contacts(s, this);
        if ((this.home.on || this.home.sealed) && playing) this.portals();
      }
      this.drones.step(h * this.tempo, playing ? s : null, this);
      this.stepBolts(h);
      this.stepBombs(h);
      this.stepMissiles(h);
      this.ways.step(h);
      this.stepBarrels(h);
      if (s.dead) break;
    }
    if (s.bank) {
      // the Arrow banked: the view goes round with the ship, to the side of the picture it banked to
      if (playing && !this.helm.plane) {
        turnBy(this.rig, -s.bank, 0);
        this.inp.yaw = this.rig.yaw;
        this.inp.pitch = this.rig.pitch;
        this.inp.over = this.rig.over;
      } else {
        this.inp.yaw = wrapAngle(this.inp.yaw + s.bank);
        if (playing) turnBy(this.rig, -s.bank, 0);
      }
      s.bank = 0;
    }
    if (s.veer) {
      // a wall or a bend turned the ship, and the view goes with it
      this.inp.yaw = wrapAngle(this.inp.yaw + s.veer);
      if (playing) this.rig.yaw = this.helm.plane ? wrapAngle(this.rig.yaw + s.veer) : this.inp.yaw;
      s.veer = 0;
    }
    s.ahead = this.acc;
    s.settle(); // draw between ticks by carrying the leftover time forward
    this.crystals.update(dt);
    const seen = playing && this.elapsed > 2.5;
    this.drones.update(them, s, seen);
    this.foes.update(them, s, seen, this);
    this.hazards.update(them);
    this.warden.update(them, s, this, playing);
    this.inTunnel(dt);
    this.keeper.update(them, s, this, playing && !this.sighted);
    this.runes.update(dt, s, p => this.runeIn(p));
    this.souls.update(dt, s, this.onTake || (this.onTake = (o: Soul) => this.take(o)));
    this.bay.update(dt, this.acc, TIME.value, this.skiff.pos);
    this.bay.pickups.hush(this.phase === STATE.TITLE ? this.camera.position : null);
    const windy = s.lift > 12;
    if (windy !== this.windy && playing) {
      if (windy) this.audio.whoosh(0.5);
      this.windy = windy;
    }
    if (windy) {
      const [r, g, b] = s.pos.y < CFG.seaY - 14 ? [3, 1.5, 0.35] : [0.9, 2.2, 2.1]; // embers in a vent, wind above it
      for (let i = 0; i < 2; i++) {
        const a = rand(TAU),
          R = rand(2, 8);
        this.fx.spark(
          s.pos.x + Math.cos(a) * R,
          s.pos.y + rand(-7, 2),
          s.pos.z + Math.sin(a) * R,
          0,
          s.vel.y + rand(14, 40),
          0,
          rand(0.3, 0.7),
          rand(0.05, 0.1),
          r,
          g,
          b,
          0,
          0.6,
        );
      }
    }
    if (alive && !s.dead) this.nearMiss();
    const loose = this.keeper.phase === 'leaving';
    const peak = this.world.airways;
    if (peak && !this.land?.far) {
      if (this.keeper.leaving) peak.release();
      peak.update(dt, loose, s.pos, this.stage === 'warden' ? TITAN_SEAT : this.stage === 'home' ? DRAFT.low : DRAFT.top);
      this.world.chimneys?.update(dt, loose, s.pos);
      this.rig.still += dt;
      if (peak.rode > 0 && s.pos.y > 14) {
        // out in the open the view comes level again, and there are the islands
        peak.rode -= dt;
        peak.nod += (0.04 - this.rig.pitch) * 1.9 * dt;
      }
      if (playing && this.rig.still > 0.5) {
        // on the way up through it the view looks where the vent goes, until the player turns it
        const k = smooth(0.5, 1.2, this.rig.still);
        this.helm.glance.set(0, 0);
        this.rig.pitch = this.inp.pitch = clamp(this.rig.pitch + peak.nod * k, LOOK.down, LOOK.up);
        this.rig.yaw = this.inp.yaw = wrapAngle(this.rig.yaw + peak.bend * k);
        if (loose && !(this.helm.plane && this.helm.lever) && this.keeper.going(s.pos)) {
          // it goes only once: the view comes round to it as gently, and never so far down that whoever flies on would meet the lava.
          // Not while Plane has the ship under way, as it flies where the view goes
          _aim.subVectors(this.keeper.pos, s.pos);
          this.rig.yaw = this.inp.yaw = wrapAngle(this.rig.yaw + clamp(wrapAngle(Math.atan2(-_aim.x, -_aim.z) - this.rig.yaw) * 1.8, -1.3, 1.3) * k * dt);
          this.rig.pitch = this.inp.pitch = this.rig.pitch + clamp(clamp(Math.atan2(_aim.y, Math.hypot(_aim.x, _aim.z)), -0.08, 0.6) - this.rig.pitch, -0.5, 0.5) * k * dt;
        }
      }
      peak.nod = peak.bend = 0;
    }
    this.world.update(dt);
    if (!s.dead) s.pose(dt);
    if (playing) {
      this.aim();
      this.hunt(dt);
      if (s.st.gun === 'lance') this.charge(dt);
      else if (s.st.gun === 'sun') this.sear(dt);
      else if (s.st.gun === 'cut') this.reach();
      else if (this.inp.fire) this.shoot();
      this.bomb();
    } else this.bay.salvo.beam.on = false;
    this.ways.update(dt, playing);
    this.liveWake(dt);
    if (alive && !s.dead) {
      this.wake(dt);
      s.distress(dt);
    }
    this.lava(dt, playing);
    this.water(dt);
    this.vapour(dt);
    this.clouds(dt);
    s.flow = this.flowVis;
    if (this.phase === STATE.FINALE && this.winT > 2.2) {
      const a = rand(TAU),
        R = rand(4, 16);
      for (let i = 0; i < 2; i++)
        this.fx.spark(
          s.pos.x + Math.cos(a) * R,
          s.pos.y + rand(-1, 9),
          s.pos.z + Math.sin(a) * R,
          rand(-3, 3),
          rand(3, 11),
          rand(-3, 3),
          rand(0.5, 1.3),
          rand(0.08, 0.16),
          3.4,
          2.3,
          0.9,
          -2,
          1,
        );
    }
    if (this.home.on) this.atHome(dt);
    else if (this.stage === 'warden' && (this.furnishT -= dt) < 0) {
      // whatever the menu had no time for
      this.furnishT = 0.4;
      this.furnish();
    }
    this.land?.update(dt, them, playing);
    if (!this.home.on && this.homeward.update(dt, this.exits(), s) && this.flying && !s.dead) this.going = 'home';
    if (!this.home.on && (this.home.seen || this.home.sealed)) this.home.update(dt, s.pos);
    if (this.phase === STATE.BOSS_INTRO && this.warden.phase !== 'arrive') this.fsm.to(STATE.PLAYING);
    if (this.flying && s.hull <= 0) this.land?.down ? this.land.down() : this.lose('hull');
  }
  wake(dt: number) {
    // kicked-up dust over land, cloud wisps over the void
    const s = this.skiff,
      sp = len(s.vel.x, s.vel.z);
    this.wakeT = this.wakeT + dt * (sp > 16 && s.pos.y - s.g < 6 ? sp * 0.22 * (1 + s.driftVis * 2 + s.boostVis) : 0);
    while (this.wakeT > 1) {
      this.wakeT--;
      const land = s.g > CFG.lavaY + 0.5,
        v = s.vent[(Math.random() * 2) | 0];
      this.fx.puff(
        v.x + rand(-0.5, 0.5),
        land ? s.g + 0.3 : v.y - 0.9,
        v.z + rand(-0.5, 0.5),
        s.vel.x * 0.18 + rand(-2, 2),
        rand(0.4, 2.2),
        s.vel.z * 0.18 + rand(-2, 2),
        rand(0.35, 0.75),
        rand(0.22, 0.52) * (1 + s.driftVis * 0.5),
        land ? 0.8 : 0.98,
        land ? 0.68 : 0.86,
        land ? 0.5 : 0.84,
      );
    }
    if (s.drift) {
      const h = s.charge,
        i = (Math.random() * 2) | 0,
        v = s.vent[i];
      if (Math.random() < dt * 70)
        this.fx.spark(
          v.x,
          v.y - 0.3,
          v.z,
          s.vel.x * 0.35 + rand(-8, 8),
          rand(1, 8),
          s.vel.z * 0.35 + rand(-8, 8),
          rand(0.2, 0.5),
          rand(0.05, 0.1),
          lerp(0.6, 4, h),
          lerp(3, 2.2, h),
          lerp(2.7, 0.6, h),
        );
    }
  }

  /* ---- presentation driven by the camera ---- */
  present(rdt: number, sdt: number) {
    const s = this.skiff,
      cam = this.camera;
    this.clock = this.clock + rdt;
    // threat cue, shockwave refraction, grass uniforms and Flow-driven bloom
    const o = this.flying ? this.danger() : null;
    if (o) {
      const q = o.tti < o.win;
      this.cue.position.copy(s.view);
      this.cue.quaternion.copy(cam.quaternion);
      this.cue.scale.setScalar(3.1 + o.tti * 8.5);
      q ? this.cue.material.color.setRGB(0.34, 1.35, 1.2) : this.cue.material.color.setRGB(1.7, 0.55, 0.16);
      this.cue.material.color.multiplyScalar(clamp((1.25 - o.tti) * 2.4, 0, 1));
      this.cue.visible = true;
    } else this.cue.visible = false;
    const w = this.ripple;
    w.t += sdt;
    const wk = clamp(1 - w.t / 0.62, 0, 1),
      rip = this.grade.uniforms.uRip.value;
    if (wk > 0) {
      _v1.copy(w.p).project(cam);
      const D = cam.position.distanceTo(w.p),
        front = _v1.z < 1;
      rip.set(
        _v1.x * 0.5 + 0.5,
        _v1.y * 0.5 + 0.5,
        ((1 - wk * wk) * 34) / Math.max(D, 12),
        front && !CALM ? wk * wk * 0.034 * w.k : 0,
      );
    } else rip.w = 0;
    this.bend(rdt);
    const gu = this.world.grassU;
    gu.uWave.value.z += sdt * 46;
    gu.uWave.value.w = damp(gu.uWave.value.w, 0, 2.6, sdt);
    gu.uSk.value.set(s.pos.x, s.pos.z, s.dead ? 0 : 0.45 + clamp(s.fwd / 60, 0, 1) * 0.55, 0);
    this.flowVis = damp(this.flowVis, this.flow, 3, rdt);
    const fk = (this.flowVis - 1) / 7;
    this.pulse = damp(this.pulse, 0, 6.5, rdt);
    this.bloom.strength = 0.3 + fk * 0.17 + this.eclipse * 0.06 + this.pulse * 0.34;
    this.bloom.threshold = lerp(1.15, 1.02, this.eclipse);
    this.grade.uniforms.uEcl.value = this.eclipse;
    this.bloom.radius = 0.55 + fk * 0.25;
    const f = this.grade.uniforms;
    f.uFast.value = CALM
      ? 0
      : damp(f.uFast.value, (clamp(s.boostVis, 0, 1.2) + this.pulse * 0.8) * (this.flying && !this.asleep ? 1 : 0), 9, rdt);
    this.fx.wind(
      CALM || !this.flying ? 0 : clamp(s.boostVis, 0, 1.2) * 0.8 + smooth(44, 82, s.fwd) * 0.4,
      Math.max(0, s.fwd),
      sdt,
    );
    this.hurtFx = damp(this.hurtFx, 0, 4.5, rdt);
    f.uHurt.value = Math.max(this.hurtFx, this.flying && s.hull < s.st.hull * 0.3 ? 0.16 + Math.sin(this.clock * 5) * 0.07 : 0);
    this.heatVis = damp(this.heatVis, this.flying ? this.lavaHeat : 0, this.heatVis > 1 ? 2.2 : 5, rdt);
    this.heatT += rdt * (0.6 + this.heatVis); // counted up, never the clock times a rate that changes
    (f.uHeat.value as THREE.Vector2).set(CALM ? this.heatVis * 0.3 : this.heatVis, this.heatT % 1000);
    this.audio.simmer(clamp(this.heatVis, 0, 1));
  }

  /* ---- HUD ---- */
  makeHud() {
    let gems: SVGSVGElement[] = [];
    const el = {
        clock: getEl('clock'),
        score: getEl('points'),
        pill: getEl('score'),
        flow: getEl('flow'),
        meter: fillOf('meter'),
        boost: getEl('boost'),
        hull: getEl('hull'),
        bi: fillOf('boost'),
        ret: getSvg('reticle'),
        ch: getSvg('charge'),
        marker: getSvg('mark4'),
        level: getSvg('level'),
        quarry: getSvg('quarry'),
        toast: getEl('toast'),
      },
      was: Partial<Record<string, number | boolean | string>> = {};
    let seenX = NaN,
      seenY = NaN;
    // how each value reaches the page; runs only when the value changed
    const bossPips = getEl('bossPips'),
      /** One light for each part of a boss that is still on. The one that goes jumps as it does. */
      lights = (n: number) =>
        [...bossPips.children].forEach((e, i) => {
          if (e.classList.contains('live') && i >= n) hop(e);
          e.classList.toggle('live', i < n);
        }),
      hop = (e: Element) => {
        e.classList.add('pop');
        setTimeout(() => e.classList.remove('pop'), 260);
      },
      /** A row of shards, one for each crystal there is to break, of which some may be gone already. */
      row = (left: number, of = left) => {
        gems = Array.from({ length: of }, (_, i) => {
          const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
            use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
          e.classList.add('gem');
          e.classList.toggle('live', i >= of - left);
          use.setAttribute('href', '#gem');
          e.append(use);
          return e;
        });
        getEl('gems').replaceChildren(...gems);
      },
      pop = (left: number) => {
        const e = gems[gems.length - 1 - left];
        if (!e) return;
        e.classList.remove('live');
        hop(e);
      },
      levers = [getEl('lever'), getEl('thrust')],
      bombs = [getEl('bomb'), getEl('btnBomb')], // the same gauge on the dash and on the thumb button
      powers = [getEl('power'), getEl('btnPower')],
      marks = Array.from({ length: LOCK.marks - 1 }, () => {
        const e = el.quarry.cloneNode(true) as SVGSVGElement;
        e.removeAttribute('id');
        e.classList.add('also', 'sure');
        el.quarry.after(e);
        return { e, on: null as Target | null };
      });
    const put = {
      /** Tenths of a second into a race, or -1 for no clock at all. */
      t: (v: number) =>
        (el.clock.textContent = v < 0 ? '' : `${Math.floor(v / 600)}:${String(Math.floor(v / 10) % 60).padStart(2, '0')}.${v % 10}`),
      sc: (v: number) => (el.score.textContent = v.toLocaleString('en-US')),
      b: (v: number) => {
        el.bi.style.transform = `scaleX(${v / 200})`;
        getEl('btnBoost').style.setProperty('--v', String(v / 200)); // on a phone the button's own outline is the gauge
      },
      hot: (v: boolean) => el.boost.classList.toggle('hot', v),
      h: (v: number) => {
        el.hull.style.setProperty('--v', String(v / 100));
        for (const e of [el.hull, getEl('hullName')]) e.classList.toggle('low', v < 30);
      },
      cd: (v: number) => {
        const e = getEl('cold');
        e.style.setProperty('--v', String(v / 50));
        e.classList.toggle('on', v > 0);
        e.classList.toggle('full', v >= 40);
      },
      bh: (v: number) => (getEl('bossBar').style.transform = `scaleX(${v / 200})`),
      bn: (v: number) => {
        lights(v);
        getEl('boss').classList.toggle('open', v === 0);
      },
      /** How many parts a boss has. */
      bo: (v: number) => {
        bossPips.replaceChildren(
          ...Array.from({ length: v }, (_, i) => {
            const e = document.createElement('div');
            e.className = i < +(was.bn ?? v) ? 'pip live' : 'pip';
            return e;
          }),
        );
      },
      /** The crystals of a world: how many it has, times a hundred, and how many of them stand. */
      gm: (v: number) => {
        const left = v % 100,
          of = (v - left) / 100;
        if (gems.length === of && gems.filter(e => e.classList.contains('live')).length === left + 1) pop(left);
        else row(left, of);
      },
      bc: (v: number) => {
        for (const e of bombs) e.style.setProperty('--v', String(v / 60));
      },
      bg: (v: number) => {
        for (const e of bombs) {
          e.querySelectorAll('i').forEach((pip, i) => pip.classList.toggle('on', i < v));
        }
      },
      /** How far a held bomb has grown, on its button and round the crosshair. At full size both turn white. */
      bw: (v: number) => {
        const full = v === 40;
        for (const e of [...bombs, el.ret]) {
          e.style.setProperty('--n', String(v / 40));
          e.classList.toggle('max', full);
        }
        self.hud.arm();
      },
      tc: (v: number) => getEl('trick').style.setProperty('--v', String(v / 60)),
      tn: (v: number) => {
        getEl('trick').classList.toggle('ready', v > 0);
        getEl('btnBoost').classList.toggle('spent', v === 0);
        getEl('trick')
          .querySelectorAll('i')
          .forEach((pip, i) => pip.classList.toggle('on', i < v));
      },
      pc: (v: number) => {
        for (const e of powers) e.style.setProperty('--v', String(v / 60));
      },
      pr: (v: boolean) => {
        for (const e of powers) e.classList.toggle('ready', v);
      },
      br: (v: boolean) => {
        for (const e of bombs) e.classList.toggle('ready', v);
      },
      ba: (v: boolean) => {
        el.ret.classList.toggle('bombing', v);
        bombs[0].classList.toggle('down', v); // the thumb button lights up by itself
      },
      gl: (v: number) => {
        const n = v % 100,
          k = n % 10,
          s = (word: string, q: number) => `${q} ${word}${q === 1 ? '' : 's'}`;
        getEl('goal').textContent =
          v < 0
            ? ''
            : v < 100
              ? `Canyon: ${s('crystal', n)} left`
              : v < 200
                ? `Islands and sky: ${s('crystal', n)} left`
                : v < 300
                  ? n
                    ? `Break ${s('shackle', n)}`
                    : 'Break the crystal behind its head'
                  : [
                      `Cut ${s('anchor', k)}`,
                      'Chase it into the sky',
                      'Chase it and hit the core',
                      'Follow it into the canyon',
                      k ? `Break ${s('pylon', k)}` : 'Hit the core',
                      'Follow it back to the altar',
                      'Finish it',
                    ][Math.floor(n / 10)];
      },
      hs: (v: string) => {
        if (self.stage === 'home' || self.land) getEl('goal').textContent = v;
      },
      bs: (v: boolean) => getEl('boss').classList.toggle('stun', v),
      fl: (v: number) => (el.flow.textContent = v + '×'),
      ov: (v: boolean) => el.pill.classList.toggle('over', v),
      fm: (v: number) => (el.meter.style.transform = `scaleX(${v / 40})`),
      lk: (v: boolean) => el.ret.classList.toggle('locked', v),
      hv: (v: number) => {
        for (const e of levers) {
          e.style.setProperty('--v', String(v / 100));
          e.classList.toggle('hover', !v);
        }
      },
      qk: (v: number) => {
        el.quarry.classList.toggle('on', v > 0);
        for (const e of [el.quarry, el.ret]) e.classList.toggle('sure', v > 1);
      },
      // the level line: how far it sits below or above the crosshair, and its tilt, packed into one number
      lv: (v: number) => el.level.setAttribute('transform', `translate(0 ${Math.floor(v / 200) - 500}) rotate(${(v % 200) - 100} 32 32)`),
      c: (v: number) => {
        el.ch.setAttribute('stroke-dasharray', `${v / 60} 1`);
        el.ch.style.opacity = v ? '1' : '0';
        el.ch.classList.toggle('full', v >= 57);
      },
    };
    type Put = typeof put;
    const set = <K extends keyof Put>(k: K, v: Parameters<Put[K]>[0]) => {
      if (was[k] === v) return;
      was[k] = v;
      const show: (v: never) => unknown = put[k];
      show(v as never);
    };
    const tight = matchMedia('(max-height: 420px) and (orientation: landscape), (max-width: 768px) and (orientation: portrait)'); // no room here for a message to drift: upright, the runes are just over it
    let held = '', // the line that stays up, if there is one
      toastA: Animation | null = null,
      flowA: Animation | null = null,
      wonA: Animation | null = null,
      callN = 0;
    /** Puts a message up. What stands between two stars is the thing to do, and gets the gold. */
    const word = (t: string) => {
      wonA?.cancel(); // it stands in the same place
      el.toast.replaceChildren(
        ...t.split('*').map((part, i) => {
          if (i % 2 === 0) return part;
          const b = document.createElement('b');
          b.textContent = part;
          return b;
        }),
      );
      // the line under it runs out from the middle: that small movement is what catches the eye
      el.toast.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.3,1)', pseudoElement: '::after' });
    };
    const calls = Array.from({ length: 8 }, () => {
      const e = document.createElement('div'),
        b = document.createElement('b');
      e.className = 'call';
      e.append(b);
      getEl('calls').append(e);
      return { e, b, t: 9, pinned: false, p: new THREE.Vector3(), side: 1, row: 0 };
    });
    const p = new THREE.Vector3();
    this.shown = 0;
    const self = this;
    return {
      pop,
      reset() {
        self.shown = 0;
        if (toastA) toastA.cancel();
        held = '';
        for (const c of calls) {
          c.t = 9;
          c.b.getAnimations().forEach(a => a.cancel());
        }
      },
      /** One shard per crystal in this half of the run. */
      count(n: number) {
        delete was.gm;
        row(n);
      },
      /** What the bomb button says, and the one of what a freed boss lent. */
      arm() {
        document.body.classList.toggle('lent', !!self.shop.power);
        getEl('powerName').textContent = getEl('powerTap').textContent = self.shop.power ? POWERS[self.shop.power].tap : '';
        getEl('bombName').textContent = getEl('bombTap').textContent = self.size === CFG.bombSizes ? 'MAX' : self.skiff.st.bombName;
      },
      /** A button pressed that has nothing to give yet. */
      dry(power = false) {
        for (const e of power ? powers : bombs)
          e.animate(
            [{ translate: '0' }, { translate: '-6px' }, { translate: '5px' }, { translate: '-3px' }, { translate: '0' }],
            260,
          );
      },
      flowPop(bad?: boolean) {
        if (flowA) flowA.cancel();
        flowA = bad
          ? el.pill.animate(
              [{ transform: 'none' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }],
              240,
            )
          : el.flow.animate([{ transform: 'scale(1.55)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
      },
      /** What a win comes to, in any world that goes on round you after it: up for a few seconds where messages go. `null` takes it away. */
      won(win: Win | null) {
        const e = getEl('won');
        wonA?.cancel();
        wonA = null;
        if (!win) return;
        getEl('wonScore').textContent = win.score.toLocaleString('en-US');
        getEl('wonSay').replaceChildren(
          ...win.gains.map(({ glyph, text }) => {
            const q = document.createElement('span');
            q.append(glyph, text);
            return q;
          }),
        );
        if (toastA) toastA.cancel();
        const ms = 8000;
        wonA = e.animate(
          [
            { opacity: 0, transform: 'translate(-50%,10px)' },
            { opacity: 0, transform: 'translate(-50%,10px)', offset: 700 / ms },
            { opacity: 1, transform: 'translate(-50%,0)', offset: 1100 / ms },
            { opacity: 1, transform: 'translate(-50%,0)', offset: 1 - 600 / ms },
            { opacity: 0, transform: 'translate(-50%,0)' },
          ],
          { duration: ms, easing: 'ease-out' },
        );
      },
      /** Floating callout. With a world position it stays there; without one it rides beside the skiff. */
      call(text: string, kind = '', at?: THREE.Vector3) {
        const c = calls[callN++ % calls.length];
        c.b.textContent = text;
        c.e.className = 'call ' + kind;
        c.t = 0;
        c.pinned = !!at;
        if (at) c.p.copy(at);
        c.side = callN % 2 ? 1 : -1;
        c.row = callN % 3;
        c.b.getAnimations().forEach(a => a.cancel());
        c.b.animate(
          [
            { opacity: 0, transform: 'scale(1.9) rotate(-4deg)' },
            { opacity: 1, transform: 'scale(.94) rotate(0)', offset: 0.12 },
            { opacity: 1, transform: 'scale(1)', offset: 0.2 },
            { opacity: 1, transform: 'scale(1)', offset: 0.7 },
            { opacity: 0, transform: 'translateY(-14px) scale(.96)' },
          ],
          { duration: 1050, easing: 'ease-out' },
        );
      },
      /** Hit-marker: ticks snap outward from the reticle; kills are bigger and gold. */
      mark(kind: string) {
        const e = el.marker;
        e.setAttribute('class', kind);
        e.getAnimations().forEach(a => a.cancel());
        e.animate(
          kind === 'kill'
            ? [
                { opacity: 1, transform: 'scale(.5) rotate(0deg)' },
                { opacity: 1, transform: 'scale(1.5) rotate(45deg)', offset: 0.45 },
                { opacity: 0, transform: 'scale(1.7) rotate(45deg)' },
              ]
            : [
                { opacity: 1, transform: 'scale(.6)' },
                { opacity: 1, transform: 'scale(1.08)', offset: 0.4 },
                { opacity: 0, transform: 'scale(1.15)' },
              ],
          { duration: kind === 'kill' ? 420 : 200, easing: 'ease-out' },
        );
      },
      /** Runes in hand. It shows for a moment as they come in, and not otherwise. */
      runes(n: number) {
        const e = getEl('runes');
        getEl('runeCount').textContent = String(n);
        e.getAnimations().forEach(a => a.cancel());
        e.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], 2600);
      },
      /** A line that stays until it is taken down with an empty one. A line that comes and goes in between goes first. */
      hold(t: string) {
        if (t === held) return;
        if (!t) toastA?.cancel();
        if (!t) toastA = el.toast.animate([{ opacity: 1, transform: 'translate(-50%,0)' }, { opacity: 0, transform: `translate(-50%,${tight.matches ? 0 : -10}px)` }], { duration: 260, easing: 'ease-out' });
        else {
          if (!held && toastA?.playState === 'running') return;
          word(t);
          toastA?.cancel();
          toastA = el.toast.animate([{ opacity: 0, transform: 'translate(-50%,10px) scale(.9)' }, { opacity: 1, transform: 'translate(-50%,0) scale(1)' }], { duration: 260, easing: 'ease-out', fill: 'forwards' });
        }
        held = t;
      },
      /** A line that comes and goes. The longer it is, the longer it stays, so that all of them can be read in the middle of a fight. */
      toast(t: string, ms = 2900 + t.length * 42) {
        if (!t) return;
        held = '';
        word(t);
        if (toastA) toastA.cancel();
        const under = getEl('boss').classList.contains('on'); // it drifts up as it fades, but not into a boss's health bar or a line just over it
        toastA = el.toast.animate(
          [
            { opacity: 0, transform: 'translate(-50%,10px) scale(.9)' },
            { opacity: 1, transform: 'translate(-50%,0) scale(1)', offset: 240 / ms },
            { opacity: 1, transform: 'translate(-50%,0)', offset: 1 - 460 / ms },
            { opacity: 0, transform: `translate(-50%,${under || tight.matches ? 0 : -10}px)` },
          ],
          { duration: ms, easing: 'ease-out' },
        );
      },
      update() {
        const s = self.skiff,
          cam = self.camera,
          W = self.W,
          H = self.H;
        const lap = self.land?.clock ?? null;
        set('t', lap === null ? -1 : Math.round(Math.max(0, lap) * 10));
        self.shown =
          self.shown < self.score
            ? Math.min(self.score, self.shown + Math.max(5, Math.ceil((self.score - self.shown) * 0.14)))
            : self.score;
        set('sc', self.shown);
        set('b', Math.round((s.boost / s.st.cell) * 200));
        set('hot', s.burst > 0 || s.charge > 0.95);
        set('h', Math.round((s.hull / s.st.hull) * 100));
        set('cd', Math.ceil((self.land?.cold ?? 0) * 50));
        const w = self.warden,
          keeper = self.keeper;
        const at = TITAN_STEPS.indexOf(w.phase);
        set('hs', self.stage === 'home' ? self.homeSign() : (self.land?.sign() ?? ''));
        set(
          'gl',
          self.stage === 'canyon'
            ? self.crystals.left
            : self.stage === 'islands'
              ? 100 + self.crystals.left
              : keeper.active
                ? 200 + keeper.platesLeft
                : w.active && at >= 0
                  ? 300 + at * 10 + w.nodesLeft
                  : -1,
        );
        if (keeper.active) {
          set('bh', Math.round(keeper.health * 200));
          set('bo', 4);
          set('bn', keeper.platesLeft);
          set('bs', keeper.stun > 0);
        } else if (self.land) {
          const [health, parts, open, of = 4] = self.land.bar,
            [left, all] = self.land.shards ?? [0, 0];
          set('gm', all * 100 + left);
          set('bo', of);
          set('bh', Math.round(health * 200));
          set('bn', parts);
          set('bs', open);
        } else if (w.active) {
          set('bh', Math.round(w.health * 200));
          set('bo', 4);
          set('bn', w.nodesLeft);
          set('bs', w.stagger > 0);
        }
        const { using } = self.ways;
        set('bc', Math.round(Math.max(0, 1 - self.bombT / s.st.bombCool) * 60));
        set('pc', Math.round((using ?? 1 - self.powerT / HOW.rest) * 60));
        set('pr', self.powerT <= 0 || using !== null);
        set('tc', Math.round((s.tricks >= s.st.tricks ? 1 : s.trickT / s.refit) * 60));
        set('tn', s.tricks);
        set('bg', self.charges);
        set('bw', self.swell === 1 ? 40 : Math.min(39, Math.round(self.swell * 40)));
        const ready = !self.resting && (self.bombT <= 0 || self.charges > 0);
        set('br', ready);
        set('ba', self.bombHeld && ready && self.tunnel.may('bomb'));
        set('fl', self.flow);
        set('ov', self.over);
        set('fm', self.flow >= CFG.flowMax ? 40 : Math.round((self.flowPts % 1) * 40));
        const T = self.lock;
        if (W !== seenX || H !== seenY) {
          // the crosshair never leaves the middle, so what you look at is what you hit
          seenX = W;
          seenY = H;
          el.ret.style.transform = `translate(${W / 2}px,${H / 2}px)`;
        }
        set('lk', !!T);
        set('hv', self.helm.plane ? Math.round(self.helm.lever * 100) : 0);
        const { t: prey, k: near, on: sure, also } = self.quarry;
        set('qk', prey ? (sure ? 2 : 1) : 0);
        if (prey) {
          p.copy(prey.pos).project(cam);
          el.quarry.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-p.y * 0.5 + 0.5) * H).toFixed(1)}px) rotate(${((1 - near) * 60).toFixed(0)}deg) scale(${(2.2 - 1.2 * near).toFixed(2)})`;
        }
        // and a smaller mark on everything else the bomb is going to hit. Each keeps its own, so that only a new one snaps in
        for (const m of marks)
          if (m.on && !also.includes(m.on, 1)) {
            m.on = null;
            m.e.classList.remove('on');
          }
        for (let i = 1; i < also.length; i++) {
          const c = also[i],
            m = marks.find(q => q.on === c) ?? marks.find(q => !q.on);
          if (!m) break;
          p.copy(c.pos).project(cam);
          const seen = Math.abs(p.z) < 1;
          if (seen) m.e.style.transform = `translate(${((p.x * 0.5 + 0.5) * W).toFixed(1)}px,${((-p.y * 0.5 + 0.5) * H).toFixed(1)}px)`;
          m.e.style.opacity = seen ? '' : '0';
          if (m.on) continue;
          m.on = c;
          m.e.classList.add('on');
        }
        // a faint line beside the crosshair marks level: it sinks as you look up and climbs as you look down, further the
        // steeper the view, so a glance says which way up you are even with no skyline in sight
        const most = Math.min(H * 0.11, 60), // short of the messages above the crosshair
          lean = self.rig.s.roll.x + self.rig.over,
          tilt = clamp(Math.round(Math.atan(Math.tan(lean)) * 57.2958), -90, 90); // the same line upside down
        set('lv', (Math.round((most * Math.cos(self.rig.over) * Math.asinh(3 * self.rig.pitch)) / Math.asinh(3 * LOOK.up)) + 500) * 200 + tilt + 100);
        set('c', Math.round(Math.max(s.charge, self.lanceK) * 60));
        for (const c of calls) {
          if (c.t > 1.1) continue;
          c.t += 1 / 60;
          if (c.pinned) {
            p.copy(c.p);
            p.y += 3 + c.t * 5;
          } else {
            p.copy(s.view);
            p.y += 2.6 + c.row * 1.1;
          }
          const ahead = c.pinned ? _v1.copy(p).applyMatrix4(cam.matrixWorldInverse).z < -1 : true;
          p.project(cam);
          const x = (p.x * 0.5 + 0.5) * W + (c.pinned ? 0 : c.side * Math.min(210, W * 0.17)),
            y = (-p.y * 0.5 + 0.5) * H;
          const half = Math.min(W / 2, Math.max(90, c.b.textContent!.length * 7.6 + 12)); // a long one stays on an upright phone
          c.e.style.transform = `translate(${clamp(x, half, W - half).toFixed(1)}px,${clamp(y, 130, H - 90).toFixed(1)}px)`;
          c.e.style.visibility = ahead ? 'visible' : 'hidden';
        }
      },
    };
  }

  /* ---- loop ---- */
  tick(rdt: number) {
    if (this.passage.on) return this.pass(rdt);
    this.stand.step(rdt);
    const frozen = Math.min(this.hitstop, rdt);
    this.hitstop -= frozen;
    const sdt = (rdt - frozen) * this.scale; // hitstop eats exactly 35 ms of real time
    const live = this.flying || this.phase === STATE.FINALE,
      calm = this.phase === STATE.FINALE || this.phase === STATE.SUMMARY || this.stage === 'home';
    if (this.eclipse !== this.eclipseTo) {
      const d = (this.dusk >= 0 ? sdt / 0.9 : (calm ? rdt : sdt) / 3);
      this.eclipse = this.eclipseTo > this.eclipse ? Math.min(1, this.eclipse + d) : Math.max(0, this.eclipse - d);
      this.world.setEclipse(smooth(0, 1, this.eclipse));
    }
    if (this.heavy >= 0) {
      // time is slow over the fall of the Titan, and is back before you miss it
      this.heavy += rdt;
      this.scale = lerp(0.12, 1, smooth(0.5, 1.9, this.heavy));
      if (this.heavy > 0.9) this.audio.slow(false);
      if (this.heavy > 1.9) this.heavy = -1;
    }
    if (sdt > 0) this.simulate(sdt);
    if (this.going) return this.going === 'skyhenge' ? this.encore() : this.depart(this.going);
    if (this.drillT) {
      this.drillT += sdt;
      getEl('dark').style.opacity = String(smooth(DRILL_END - 0.8, DRILL_END, this.drillT));
      if (this.drillT > DRILL_END) this.drillOver();
    }
    this.fx.update(sdt, this.camera);
    this.bolts.sling = this.skiff.slingT;
    if (this.skiff.slingT > 0) this.lines();
    this.bolts.draw(this.acc);
    this.ways.paint(this.acc);
    this.cuts.update(sdt);
    this.drones.draw(sdt);
    if (this.phase === STATE.FINALE) {
      this.winT += rdt;
      if (this.winT > 2.4) {
        this.scale = damp(this.scale, 0.5, 1.3, rdt);
        this.audio.slow(false);
        getEl('coda').classList.add('on');
      }
      if (this.winT > 5.4) {
        this.scale = 0.4;
        this.summary('win');
      }
    }
    this.rig.chase(rdt, sdt);
    this.world.warren!.update(sdt, this, this.stage === 'home');
    this.present(rdt, sdt);
    this.skiff.trail(sdt, this.camera.position);
    if (this.prelude?.on) this.world.followSun(this.rig.eye, 0, -0.6);
    else this.world.followSun(this.skiff.view, -Math.sin(this.rig.yaw), -Math.cos(this.rig.yaw));
    this.world.lightAt(this.skiff.pos);
    this.world.followRim(this.camera);
    this.world.warren!.shine();
    this.world.dive(this.camera.position.y);
    this.world.wood?.follow(this.camera.position);
    this.grade.uniforms.uVeil.value = this.haze;
    this.mist.veil(sdt, this.cloudAt(this.camera.position), CALM ? 0 : this.skiff.speed);
    (this.grade.uniforms.uMist.value as THREE.Vector2).copy(this.mist.lens);
    this.haze = Math.max(0, this.haze - rdt * 1.1);
    (this.grade.uniforms.uAir.value as THREE.Vector2).set(DEEP.value, HEAT.value);
    // the lens itself can go through the water
    const soaked = !!this.world.water.at(this.camera.position);
    if (soaked && !this.lensIn && !CALM) this.lensWet = 1;
    this.lensIn = soaked;
    this.lensWet = Math.max(0, this.lensWet - sdt / 1.5);
    (this.grade.uniforms.uWet.value as THREE.Vector2).set(this.lensWet, 1 - this.lensWet);
    this.world.dustU.uCam.value.copy(this.camera.position);
    this.world.dustU.uVel.value.copy(this.skiff.vel).setY(0);
    const s = this.skiff;
    this.listen();
    this.audio.play(...this.tune);
    this.audio.still(this.asleep);
    // flying into a menu pauses half way through this very frame, and the ship must not be started up again after that
    if (!this.fsm.is(STATE.PAUSED)) this.audio.engine(
      s.kind,
      {
        go: clamp(s.speed / s.st.boost, 0, 1.2),
        hold: s.boosting && !s.dead ? 1 : 0,
        rush: s.boosting ? 0 : clamp(s.boostVis, 0, 1),
        wound: s.driftVis * (0.2 + 0.8 * s.charge),
        spin: s.spool,
      },
      clamp(Math.abs(s.fwd) / s.st.boost, 0, 1.2),
      s.boostVis,
      s.driftVis,
      s.dead ? 0 : this.asleep ? Math.min(1, s.sleep?.on ?? 1) : this.phase === STATE.TITLE ? 0.5 : this.phase === STATE.SUMMARY ? 0.3 : 1,
      this.flowVis,
      live,
    );
    if (live) this.hud.update();
  }
  /** The music for where you are, and how lively it is there at the least. */
  private get tune(): [TrackId, number?] {
    const { phase, stage } = this;
    if (phase === STATE.TITLE) return ['title'];
    if (phase === STATE.FINALE || this.triumph) return ['home'];
    if (this.land) return this.land.tune;
    if (stage === 'home') return [this.world.warren!.dark ? 'warren' : 'home'];
    if (stage === 'warden') return ['titan', 0.74];
    if (stage === 'keeper') return ['dragon', 0.74];
    return stage === 'islands' ? ['islands'] : ['tunnel', this.below ? 0 : 0.6];
  }
  /** Moves the listener and finds the loudest waterfall. */
  listen() {
    const s = this.skiff,
      a = this.audio;
    a.ear.x = s.pos.x;
    a.ear.z = s.pos.z;
    a.ear.yaw = s.yaw + (Math.cos(s.over) < 0 ? Math.PI : 0); // upside down, left and right change places
    if (!a.ctx) return;
    a.storm(this.land?.storm?.() ?? 0);
    if (this.land?.wind) return a.falls(this.land.wind(), 0);
    let best: Waterfall | undefined,
      bd = 1e9;
    for (const f of this.world.water.list) {
      const d = len(f.x - s.pos.x, Math.max(0, f.y - s.pos.y, s.pos.y - f.isl.base), f.z - s.pos.z);
      if (d < bd) {
        bd = d;
        best = f;
      }
    }
    a.falls(best ? 0.16 * smooth(75, 8, bd) : 0, best ? a.panOf(best.x, best.z) : 0);
  }
  /** How far the picture slid across the screen since the last frame because the camera turned, for the blur of a turn.
      Only the turn counts: the ship sits still in front of the lens, and the lens moving forward is the speed blur's job. */
  private turned() {
    const e = this.camera.matrixWorld.elements,
      u = this.grade.uniforms.uTurn.value as THREE.Vector2,
      p = this.turnAt.copy(this.turnWas).multiplyScalar(500).add(this.camera.position).project(this.camera),
      cut = Math.abs(p.z) > 1 || Math.hypot(p.x, p.y) > 0.5, // a jump to somewhere else is a cut, not a turn
      k = cut || CALM || !this.flying ? 0 : 0.5 * this.turnBlur;
    u.set(clamp(p.x * k, -0.02, 0.02), clamp(p.y * k, -0.02, 0.02));
    this.turnWas.set(-e[8], -e[9], -e[10]);
    if (k) {
      p.copy(this.skiff.view).project(this.camera);
      (this.grade.uniforms.uKeep.value as THREE.Vector2).set(clamp(p.x * 0.5 + 0.5, 0.2, 0.8), clamp(p.y * 0.5 + 0.5, 0.2, 0.8));
    }
  }
  draw() {
    this.camera.updateMatrixWorld();
    this.turned();
    this.shafts.aim(this.camera, SUN, this.world.deep?.on || this.world.realm?.on ? 0 : (1 - this.world.fog.color.g) * (1 - 0.25 * this.eclipse) * (1 - VEIL.value) * (this.prelude?.on ? 0.3 : 1)); // low over water the sun is in every wave
    lookFrom(this.camera, this.world.sun, this.world.wells);
    this.world.hide();
    this.keeper.body.hide();
    PropBatch.syncAll();
    this.land?.draw?.(this.renderer);
    this.renderer.info.reset();
    this.composer.render();
  }
  touchModeChanged() {
    if (this.rig) this.stageTitle();
  }
  frame(now: number) {
    this.raf = requestAnimationFrame(this.frame);
    const ms = now - this.last;
    this.last = now;
    this.pad.poll(clamp(ms / 1000, 0, MAX_DT));
    if (!this.fsm.is(STATE.PAUSED)) {
      this.tick(clamp(ms / 1000, 0, MAX_DT));
      this.touch.sync();
      this.adapt(ms);
      this.draw();
      if (ms < 40 && this.fsm.is(STATE.TITLE)) this.readStory(4);
      if (ms < 40 && this.fsm.is(STATE.TITLE) && !this.furnish()) paintAhead(); // the other ships' surfaces, a few rows for each picture of the menu
    } else if (this.dirty) this.draw();
    this.dirty = false;
  }
}

/** Lets the browser draw and answer taps before carrying on. */
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
const boot = async () => {
  const bar = getEl('loadBar');
  document.body.classList.add('booting');
  await document.fonts.ready; // the menu is measured, so its letters have to be there
  await new Promise<void>(done => requestAnimationFrame(() => setTimeout(done, 0))); // the loading screen gets on screen first
  const game = new GameManager();
  await game.prepare(k => {
    bar.style.animation = 'none';
    bar.style.transform = `scaleX(${0.5 + k * 0.5})`;
  });
  document.body.classList.add('ready');
  if (DEBUG || import.meta.env.MODE === 'preview') window.game = game; // tools/preview.mjs makes the second kind
  // on a real host, keep a copy for offline play from the home screen (the single-file build has no manifest and skips this)
  if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]'))
    navigator.serviceWorker.register('./sw.js').catch(() => {});
};
boot().catch((e: unknown) => {
  console.error(e);
  showFail('This game needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.');
});
