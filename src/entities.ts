/* SKYHENGE GUARDIANS / entities.ts
   Everything that flies, shoots or gets shot: PlayerSkiff, SentinelDrone, VoidTitan and their targets. */
import * as THREE from 'three';
import {
  CFG,
  CHASSIS_CONFIGS,
  FLIGHT,
  GATE,
  GLANCE,
  TOUCH,
  TAU,
  clamp,
  damp,
  lerp,
  rand,
  seeded,
  smooth,
  spring,
  wrapAngle,
  len,
  PLANE,
} from './config';
import { CANYON, PLACED, PORTALS, POSTS, WOOD, facing } from './layout';
import type { Foe } from './foes';
import {
  TIME,
  ECL,
  GL_NOISE,
  hologramMaterial,
  shieldMaterial,
  sightlineMaterial,
} from './textures';
import { Riddle } from './riddle';
import { SHOTS, shed, shotMaterial, spend, trail } from './shots';
import type { Ribbons } from './salvo';
import {
  GeoBatch,
  M,
  PropBatch,
  Ribbon,
  UP,
  _c1,
  _m1,
  _q1,
  _v1,
  _v2,
  _v3,
  weld,
  tintsOf,
  ObjectPool,
} from './world';
import type {
  BossPart,
  ChassisConfig,
  ChassisId,
  Crystal,
  CrystalSpot,
  Cue,
  DroneKit,
  FlightInput,
  FoxMark,
  CaveSeal,
  Hull,
  HullMaterials,
  HullMotion,
  Orbit,
  PlasmaOrb,
  Pod,
  RGB,
  ShotLook,
  Skin,
  SpringState,
  Target,
  TitanCore,
  TitanNode,
} from './types';
import { CRAFTS } from './crafts';
import { REGAL, patinaGlow, BEATEN, LACQUER, patinaMaterial } from './patina';
import { GL_VOID, REGALIA, arc, carving, crown, gem, gemMaterial, lump, plate, rag, smoothed, voidMaterial } from './titan';
import { carveGeometry } from './bake';
import { crownOf } from './crowned';
import { RELICS } from './relics';
import { Fittings } from './fittings';
import type { AudioEngine } from './audio';
import type { GameManager } from './main';
import type { Stage, WayId } from './upgrades';
import type { Prop, WorldBuilder, VFXPool } from './world';

/** How far behind a ship that has dodged a blow comes down: clear of the longest hull. */
const SLIP = 19;
/** Which way a dodge goes. */
const _side = new THREE.Vector3();
const _white = new THREE.Color(1, 1, 1);
const _tip = new THREE.Euler(0, 0, 0, 'YXZ'),
  _set = new THREE.Quaternion();

const UNSEEN = new THREE.MeshBasicMaterial({ visible: false });
/** The Shadow out of sight: clear glass that shows a little along its edges, and very little, since from behind a hull is nearly all edge. It is added to the picture, so its black middle is nothing. */
const SHROUD = (() => {
  const N = 64,
    px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const r = Math.hypot(((i % N) + 0.5) / N - 0.5, (Math.floor(i / N) + 0.5) / N - 0.5) * 2,
      k = Math.min(1, r) ** 9;
    px.set([2 + 15 * k, 1 + 9 * k, 6 + 32 * k, 255], i * 4);
  }
  const map = new THREE.DataTexture(px, N, N);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return new THREE.MeshMatcapMaterial({ matcap: map, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
})();

/** A ship that is thrown about: how fast it rolls and goes round its corkscrew, in radians a second, how wide that is, and how far its nose swings out. */
const WHIRL = { roll: 8.6, round: 5.2, wide: 3, lean: 0.72 } as const,
  _tumble = new THREE.Vector3(),
  _thrown = new THREE.Quaternion(),
  _idle = {} as FlightInput; // what a ship that is swept along still does of what it is asked

/* =====================================================================
   PLAYER SKIFF
   ===================================================================== */
export class PlayerSkiff {
  scene: THREE.Scene;
  world: WorldBuilder;
  fx: VFXPool;
  audio: AudioEngine;
  pos: THREE.Vector3;
  view: THREE.Vector3;
  viewYaw: number;
  /** Turns the hull for looking at on the start menu. The game sets it; it is still in flight. */
  stand: { yaw: number; readonly shown: boolean; lean(q: THREE.Quaternion): void } | null = null;
  ahead: number;
  vel: THREE.Vector3;
  muzzle: THREE.Vector3[];
  vent: THREE.Vector3[];
  trails: Ribbon[];
  /** The colours of the hull on show, the middle and the edge of all it leaves behind it, and the same two as bright as sparks. */
  readonly hues = [new THREE.Color(), new THREE.Color()] as const;
  readonly lit = [new THREE.Color(), new THREE.Color()] as const;
  root!: THREE.Group;
  paint!: THREE.MeshStandardMaterial;
  brass!: THREE.MeshStandardMaterial;
  gem!: THREE.MeshStandardMaterial;
  film!: THREE.MeshStandardMaterial;
  glow!: THREE.MeshBasicMaterial;
  bodies!: Record<ChassisId, Hull>;
  /** Relic skins, built the first time each is worn or looked at. */
  private readonly relics = new Map<ChassisId, Hull>();
  private mats!: HullMaterials;
  /** The hull on show. */
  private body!: Hull;
  arcU!: {
    uTime: { value: number };
    uFill: { value: number };
    uCell: { value: number };
    uC: { value: THREE.Color };
    uShow: { value: number };
  };
  arc!: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial>;
  foot!: { nx: number; nz: number; w: number; l: number; on: Float32Array<ArrayBuffer> };
  pool!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  lamp!: THREE.PointLight;
  kind!: ChassisId;
  st!: ChassisConfig;
  pods!: readonly Pod[];
  /** What the hull's moving parts are told each frame. */
  readonly motion: HullMotion = { t: 0, dt: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, brink: 0, shown: false };
  gunAt!: RGB;
  hull = 0;
  yaw = 0;
  yawRate = 0;
  steer = 0;
  roll = 0;
  pitch = 0;
  g = 0;
  /** How far up it is pointed: always exactly as far as you look, or as the Plane controls fly. */
  nose = 0;
  /** How far it is rolled over past the top of a loop, half a turn being upside down (loop.ts). */
  over = 0;
  /** Turns the stick made this frame, left positive: like `veer`, but to the side of the picture and not round the compass. */
  bank = 0;
  /** How fast `nose` is changing, in radians a second and smoothed, and what it was a frame ago. */
  private nod = 0;
  private nodded = 0;
  /** What the thrust and the ground under it add to that. */
  private squat = 0;
  slope = 0;
  /** Velocity along the view, across it (right is positive) and up from it, plus the plain total. */
  fwd = 0;
  side = 0;
  rise = 0;
  speed = 0;
  /** Flown with the Plane controls, so the stick tips it right over. */
  private banks = false;
  /** Forward speed a burst hands over on the next step. */
  shove = 0;
  /** The part of the vertical speed that comes from the up and down keys. */
  climb = 0;
  /** And the part that comes from riding a wind column. */
  lift = 0;
  /** What the vent in the volcano adds to its speed. */
  private readonly gust = new THREE.Vector3();
  /** What a dodge adds to its speed, dying away. */
  private readonly hop = new THREE.Vector3();
  /** On its way down the volcano's vent, against what rises there; and for how long the sticks have been let go of in it. */
  diving = false;
  private idle = 0;
  accel = 0;
  scrape = 0;
  boost = 0;
  parryT = 0;
  phaseT = 0;
  boostCd = 0;
  /** Seconds since it last began a boost or made its Space move. A blow that is on its way loses it then: see `astern`. */
  dodgeT = 99;
  /** The Halo's flywheel, 0 to 1. */
  spool = 0;
  /** The Halo: the two halves of its velocity, forward and to the right, each on a spring, and how far it hangs below its
      own height at this point of the swing: in the last tick, as drawn, and how fast that is changing. */
  private readonly swingF: SpringState = { x: 0, v: 0 };
  private readonly swingS: SpringState = { x: 0, v: 0 };
  dip = 0;
  dipAt = 0;
  private dipV = 0;
  /** How far the ship itself has turned the view since it was last collected, in radians: the Arrow banking. Left
      is positive. */
  veer = 0;
  /** The Hammer's engine, 0 cold to 1 wound up. */
  revs = 0;
  /** The Needle: how far it is from its station, along the view and across it; the same in the world, for the camera;
      and how long the stick has been held far enough to move the station. */
  leadF = 0;
  leadS = 0;
  readonly lead = new THREE.Vector3();
  roamT = 0;
  /** How far the stick was last pushed, 0 to 1, kept for a moment after it comes back: see `step`. */
  /** How far the stick is pushed, whichever way, 0 to 1. */
  reach = 0;
  private reachT = 0;
  private look = 0;
  /** The last two seconds, ten samples each: x, y, z, hull. Lets the Halo step back into them. */
  private readonly past = new Float32Array(20 * 4);
  private pastN = 0;
  private pastT = 0;
  smoke = 0;
  flow = 0;
  drift = false;
  charge = 0;
  burst = 0;
  /** Asleep under the volcano: how much of it is on, 0 to 1 and over 1 in a surge, and the light that falls on it from above until it shines itself. */
  sleep: { on: number; light: THREE.Color; bright: number } | null = null;
  /** The share of its speed it is held to: less while the tunnel is teaching, otherwise all of it. */
  ease = 1;
  /** Turned on its side to fit through a slit, and the side it means to turn to: -1 to 1. */
  edge = 0;
  edgeTo = 0;
  /** Rolling through an opening (gorge.ts): how far the hull has turned, how much of its own lean gives way to that, and where the nose points. */
  weave: { turn: number; mix: number; yaw: number; nose: number } | null = null;
  burstPow = 0;
  boosting = false;
  /** How many times its usual speed the boost goes, for an Arrow past Mach 1. */
  haste = 1;
  boostVis = 0;
  driftVis = 0;
  hurt = 0;
  flash = 0;
  /** How hot the hull still is from the lava: 1 as it burns, cooling to 0 over a couple of seconds. */
  scald = 0;
  /** How wet the hull is from a waterfall: 1 as it comes out, dry again in a couple of seconds. */
  wet = 0;
  fireT = 0;
  gun = 0;
  rollT = 0;
  /** Space moves in hand, and progress toward the next. */
  tricks = 1;
  trickT = 0;
  /** Where enemies think you are, and how it is moving: the decoy while one is out, otherwise the ship. */
  readonly mark = new THREE.Vector3();
  readonly markV = new THREE.Vector3();
  lureT = 0;
  /** How many times its plain size the Hammer's plate is, and how much further out than plain the Needle's lines reach. */
  plateBig = 1;
  lineMore = 0;
  readonly lure = new THREE.Vector3();
  /** Where the Space move began. A parry covers this spot too, so jumping aside doesn't carry you out of reach of the shot. */
  readonly guard = new THREE.Vector3();
  rollDir = 0;
  rollCd = 0;
  safe = 0;
  bestDrift = 0;
  recoil = 0;
  dead = false;
  /** Hits are felt and cost nothing: flying at home. */
  whole = false;
  nearMono = false;
  tr = 0;
  tg = 0;
  tb = 0;
  pw = 0;

  constructor(scene: THREE.Scene, world: WorldBuilder, fx: VFXPool, audio: AudioEngine, shields: PropBatch) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    this.audio = audio;
    this.pos = new THREE.Vector3();
    this.view = new THREE.Vector3();
    this.viewYaw = 0;
    this.ahead = 0;
    this.vel = new THREE.Vector3();
    this.muzzle = [new THREE.Vector3(), new THREE.Vector3()];
    this.vent = [new THREE.Vector3(), new THREE.Vector3()];
    this.bubble = new EnergyShield(shields, [1.3, 0.2, 0.13], 4.3, 3.0);
    this.mesh();
    this.trails = [new Ribbon(scene, 46, 0.42, ...this.hues), new Ribbon(scene, 46, 0.42, ...this.hues)];
    this.strand = new Ribbon(scene, 60, 0.2, new THREE.Color(0xffd05a), new THREE.Color(0xb8600c));
    this.fittings = new Fittings(this.mats);
    this.reset(0, 180, 0);
  }
  /** How much something bigger throws it about, 0 to 1: the hull whirls round the way it goes, on a corkscrew, with its nose swinging in a circle. Only what is seen of it does: where it
      is, where it goes and the view stay as they are. How much of that there is now, how far it has gone round, and where on the corkscrew it is. */
  thrown = 0;
  whirl = 0;
  /** Something has hold of it and takes it somewhere: it can be turned and moved aside, but it flies neither forward nor back, and has no Space move. */
  swept = false;
  spun = 0;
  private wound = 0;
  /** Barrel-roll shield, shared with the other small shields. */
  readonly bubble: EnergyShield;
  /** Hologram left behind by a blink. */
  readonly decoyU = { uTime: TIME, uA: { value: 0 } };
  decoy!: THREE.Mesh;
  plate!: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  onDamage: (n: number, nx: number, nz: number) => void = () => {};
  onBurst: (k: number) => void = () => {};
  onBoost: () => void = () => {};
  onBulwark: () => void = () => {};
  onBlink: () => void = () => {};
  onRewind: (path: Float32Array, n: number) => void = () => {};
  onDart: () => void = () => {};
  /** The Dart is about to go: true if it went at something instead of only hopping. `back` is with the stick pulled toward you. */
  onBolt: (back: boolean) => boolean = () => false;
  onSling: () => void = () => {};
  /** The Needle's Space move: seconds of whirl left, and how far round its lines have come. */
  slingT = 0;
  slingA = 0;
  /** The Shard: how far apart it has come, 0 to 1, which way it is falling in its own view, how long the stick has been let
      go, and how far into a plunge it is. `loose` is `apart` as it is drawn. */
  apart = 0;
  loose = 0;
  slack = 0;
  plunge = 0;
  readonly fall = new THREE.Vector3();
  /** It snapped shut, from how far apart, and whether it was plunging. */
  onSnap: (k: number, plunged: boolean) => void = () => {};
  /** How many of its pieces are out, thrown at something. */
  flung = 0;
  /** How near the sound barrier it is, 0 to 1. */
  brink = 0;
  onSwirl: () => void = () => {};
  /** The Needle's gun: needles fired since the trigger was last pulled. */
  run = 0;
  onScrape: (nx: number, nz: number, speed: number, force: number) => void = () => {};
  mesh() {
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.scene.add(this.root);
    // every hull is lacquer over gold, in the patina shader the islands and the bosses use: chips in the paint show the gold
    this.paint = patinaMaterial(
      'metal',
      { metalness: 0.16, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1.15 },
      LACQUER,
      null,
      'mesh',
    );
    this.brass = patinaMaterial('metal', { metalness: 1, envMapIntensity: 1.5 }, BEATEN, null, 'mesh');
    this.gem = new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0.72, envMapIntensity: 3 });
    this.film = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.18,
      metalness: 0.2,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
      envMapIntensity: 1.8,
    });
    this.glow = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mats = (this.mats = { paint: this.paint, gold: this.brass, gem: this.gem, film: this.film, glow: this.glow });
    this.bodies = {
      interceptor: CRAFTS.interceptor(mats),
      vanguard: CRAFTS.vanguard(mats),
      phantom: CRAFTS.phantom(mats),
      orrery: CRAFTS.orrery(mats),
      dragonfly: CRAFTS.dragonfly(mats),
      needle: CRAFTS.needle(mats),
      shard: CRAFTS.shard(mats),
    };
    for (const b of Object.values(this.bodies)) this.root.add(b.group);
    this.decoy = new THREE.Mesh(weld(this.bodies.phantom.holo, ['position', 'normal', 'aBary']), hologramMaterial(this.decoyU));
    this.decoy.renderOrder = 2;
    this.decoy.visible = false;
    this.scene.add(this.decoy);
    const cap = new THREE.SphereGeometry(4.6, 9, 4, 0, TAU, 0, 0.72);
    cap.rotateX(-Math.PI / 2);
    this.plate = new THREE.Mesh(
      cap,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3, 1.05, 0.12),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        wireframe: true,
      }),
    );
    this.plate.position.z = -0.4;
    this.plate.visible = false;
    this.root.add(this.plate);
    // holographic boost arc curving around the tail: length = charge, notches every quarter cell
    this.arcU = { uTime: TIME, uFill: { value: 1 }, uCell: { value: 1 }, uC: { value: new THREE.Color() }, uShow: { value: 1 } };
    const arc = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.32, 72, 1, Math.PI * 1.1, Math.PI * 0.8),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.arcU,
        vertexShader: `
          varying vec2 vP;
          void main(){
            vP=position.xy;
            float x=position.x/1.32;
            vec3 p=position;
            p.z-=x*x*.9;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          }
        `,
        fragmentShader: `
          uniform float uTime,uFill,uCell,uShow;
          uniform vec3 uC;
          varying vec2 vP;
          void main(){
            float a=atan(vP.x,-vP.y);
            float t=clamp(a/2.5133+.5,0.,1.), r=(length(vP)-1.12)/.20;
            float seg=fract(t*uCell*8.);
            float bar=smoothstep(0.,.10,seg)*smoothstep(1.,.90,seg);
            float on=smoothstep(.012,-.004,t-uFill);
            float rail=smoothstep(.10,.0,r)+smoothstep(.93,1.,r);
            float edge=exp(-abs(t-uFill)*70.);
            float scan=.8+.2*sin(r*24.-uTime*9.);
            gl_FragColor=vec4(uC*(on*bar*scan*.55+rail*.13+edge*.8*step(.01,uFill))*uShow*smoothstep(0.,.04,t)*smoothstep(1.,.96,t),1.);
          }
        `,
      }),
    );
    arc.position.set(0, 0.18, 3.3);
    arc.rotation.x = -0.16;
    arc.renderOrder = 2;
    this.root.add(arc);
    this.arc = arc;
    // contact projector: a small grid draped over the terrain that lays down both the hull's shadow and the hover glow
    const PX = 8,
      PZ = 10;
    this.foot = { nx: PX + 1, nz: PZ + 1, w: 8.4, l: 10.5, on: new Float32Array((PX + 1) * (PZ + 1)) };
    const pg = new THREE.PlaneGeometry(1, 1, PX, PZ);
    pg.rotateX(-Math.PI / 2);
    (pg.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    pg.setAttribute('aOn', new THREE.BufferAttribute(this.foot.on, 1).setUsage(THREE.DynamicDrawUsage));
    this.pool = new THREE.Mesh(
      pg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uC: { value: new THREE.Color() }, uH: { value: 0 } },
        vertexShader: `
          attribute float aOn;
          varying vec2 v;
          varying float vOn;
          void main(){
            v=uv*2.-1.;
            vOn=aOn;
            gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
          }
        `,
        fragmentShader: `
          uniform vec3 uC;
          uniform float uH;
          varying vec2 v;
          varying float vOn;
          void main(){
            float soft=.30+uH*.55;
            float hull=1.-smoothstep(1.-soft,1.+soft*.5,length(v/vec2(.22,.62)));
            float wing=1.-smoothstep(1.-soft,1.+soft*.5,length((v-vec2(0.,-.12))/vec2(.70,.20)));
            float sh=max(hull,wing)*mix(.62,.16,clamp(uH,0.,1.));
            float g=max(1.-length(v),0.);
            float rim=smoothstep(1.,.96,max(abs(v.x),abs(v.y)));
            gl_FragColor=vec4(uC*g*g*vOn*rim, sh*vOn*rim);
          }
        `,
      }),
    );
    this.pool.frustumCulled = false;
    this.scene.add(this.pool);
    this.lamp = new THREE.PointLight(0xffffff, 0, 26, 1.7);
    this.lamp.position.set(0, -0.5, 4.6);
    this.root.add(this.lamp);
    this.setChassis('interceptor');
  }
  private readonly fittings: Fittings;
  /** A third ribbon, of gold, that winds round the way it came once all three of its parts are open. */
  private readonly strand: Ribbon;
  private readonly strandAt = new THREE.Vector3();
  private crowned = false;
  /** Puts on what the forge has given this ship. */
  fit(ways: Readonly<Record<string, WayId | Stage | null>>) {
    this.crowned = Object.values(ways).some(Boolean) && Object.values(ways).every(Boolean);
    this.fittings.wear(this.body, `${this.kind}-${this.skin}`, ways);
    this.spans.delete(this.body);
  }
  /** Drapes the projector grid over the ground under the hull. */
  project() {
    const f = this.foot,
      p = this.pool.geometry.attributes.position.array,
      S = Math.sin(this.viewYaw),
      C = Math.cos(this.viewYaw),
      w = this.world;
    let i = 0;
    for (let z = 0; z < f.nz; z++)
      for (let x = 0; x < f.nx; x++, i++) {
        const lx = (x / (f.nx - 1) - 0.5) * f.w,
          lz = (z / (f.nz - 1) - 0.5) * f.l,
          px = this.view.x + lx * C + lz * S,
          pz = this.view.z - lx * S + lz * C,
          g = w.ground(px, pz, this.view.y);
        p[i * 3] = px;
        p[i * 3 + 1] = g + 0.17;
        p[i * 3 + 2] = pz;
        f.on[i] = smooth(26, 14, this.view.y - g) * smooth(CFG.lavaY + 0.1, CFG.lavaY + 0.6, g);
      }
    this.pool.geometry.attributes.position.needsUpdate = this.pool.geometry.attributes.aOn.needsUpdate = true;
  }
  /** How far the hull on show reaches from its middle, in any direction it could be turned to face. A creature reaches
      furthest at one moment of its stroke, so it is measured a dozen times over the first second or so, and the most is kept. */
  span() {
    if (this.unknown) return Riddle.reach;
    const b = this.body,
      seen = this.spans.get(b) ?? { r: 0, n: 0 };
    this.spans.set(b, seen);
    if (seen.n > 72 || seen.n++ % 6) return seen.r;
    let r = 0;
    this.root.updateMatrixWorld(true);
    b.group.traverse(o => {
      if (!(o instanceof THREE.Mesh) || !o.visible) return;
      const at = (o.geometry as THREE.BufferGeometry).attributes.position;
      for (let i = 0; i < at.count; i += 2) r = Math.max(r, o.getVertexPosition(i, _v1).applyMatrix4(o.matrixWorld).distanceToSquared(this.root.position) || 0); // one bad corner must not take the camera with it
    });
    return (seen.r = Math.max(seen.r, Math.sqrt(r)));
  }
  private readonly spans = new WeakMap<Hull, { r: number; n: number }>();
  /** Hides the skiff but never its lamp: changing the light count would make every lit material recompile. */
  reveal(on: boolean) {
    this.body.group.visible = this.arc.visible = this.pool.visible = on && !this.unknown;
    if (!on) this.lamp.intensity = 0;
  }
  private relic(kind: ChassisId) {
    let h = this.relics.get(kind);
    if (!h) {
      h = RELICS[kind](this.mats);
      this.relics.set(kind, h);
      h.group.visible = false; // home asks for some only for their shape
      this.root.add(h.group);
    }
    return h;
  }
  /** A second hull of a ship's skin, to be out in the world while one may be flown: what glows on it is lit by itself. Whoever asks keeps it. */
  twin(kind: ChassisId) {
    const [r, g, b] = CHASSIS_CONFIGS[kind].glow,
      hue = new THREE.Color(r, g, b).multiplyScalar(1 / Math.max(r, g, b)),
      gem = this.gem.clone(),
      film = this.film.clone(),
      glow = new THREE.MeshBasicMaterial({ color: hue.clone().multiplyScalar(2.6) });
    gem.color.setRGB(0.04 + hue.r * 0.5, 0.04 + hue.g * 0.5, 0.04 + hue.b * 0.5);
    gem.emissive.copy(hue).multiplyScalar(0.07);
    film.color.copy(hue).lerp(_white, 0.22);
    film.emissive.copy(gem.emissive).multiplyScalar(3);
    const h = RELICS[kind]({ ...this.mats, gem, film, glow });
    h.dress();
    for (const p of h.pods) p.grp.visible = false;
    return h;
  }
  /** Light that goes into the hull from outside: its colour, and how much of it there is, 0 to 1. It fades by itself. */
  private readonly soaked = { hue: new THREE.Color(), k: 0 };
  soak([r, g, b]: readonly [number, number, number], k: number) {
    this.soaked.hue.setRGB(r, g, b);
    this.soaked.k = Math.max(this.soaked.k, k);
  }
  /** A blow that does no harm: the hull rocks and swells, and settles. */
  private rocked = 0;
  jolt(k: number) {
    this.rocked = k;
  }
  hullOf(kind: ChassisId, skin: Skin) {
    return skin === 'relic' ? this.relic(kind) : this.bodies[kind];
  }
  /** Makes a hull ahead of when it is shown. False if it is there already. */
  build(kind: ChassisId, skin: Skin) {
    if (skin === 'craft' || this.relics.has(kind)) return false;
    this.relic(kind);
    return true;
  }
  private riddle: Riddle | null = null;
  /** The hull on show is one still to be won. */
  private unknown = false;
  /** Puts a question mark where the hull would be, for a look that is still to be won, or brings the hull back. `yaw` is the way the ship
      lies: the mark faces the lens, and from there it is turned by hand like any ship. */
  hide(on: boolean, yaw = 0) {
    if (on === this.unknown) return;
    this.unknown = on;
    if (on && !this.riddle) this.root.add((this.riddle = new Riddle()).mesh);
    if (this.riddle) {
      this.riddle.mesh.visible = on;
      this.riddle.mesh.rotation.y = -yaw;
    }
    this.reveal(true);
  }
  /** Out of sight, or back in it. */
  shroud(on: boolean) {
    if (on !== this.shrouded) this.cover(on);
  }
  shrouded = false;
  /** What the hull on show wears under that. */
  private readonly covered: [THREE.Object3D & { material: THREE.Material | THREE.Material[] }, THREE.Material | THREE.Material[]][] = [];
  private cover(on: boolean) {
    for (const [o, m] of this.covered) o.material = m;
    this.covered.length = 0;
    this.shrouded = on;
    if (!on) return;
    this.body.group.traverse(o => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Points || o instanceof THREE.Line)) return;
      this.covered.push([o, o.material]);
      // light has no outline
      const lit = !(o instanceof THREE.Mesh) || [o.material].flat().some(m => m instanceof THREE.ShaderMaterial || m.blending === THREE.AdditiveBlending);
      o.material = lit ? UNSEEN : SHROUD;
    });
  }
  setChassis(kind: ChassisId, skin: Skin = 'craft') {
    this.hide(false);
    this.shroud(false);
    this.kind = kind;
    this.st = CHASSIS_CONFIGS[kind];
    const b = (this.body = this.hullOf(kind, skin));
    for (const h of [...Object.values(this.bodies), ...this.relics.values()]) h.group.visible = h === b;
    b.dress();
    this.skin = skin;
    this.gild(false);
    if (kind === 'phantom') {
      // the decoy a blink leaves behind looks like whatever is being flown
      this.decoy.geometry.dispose();
      this.decoy.geometry = weld(b.holo, ['position', 'normal', 'aBary']);
    }
    this.pods = b.pods;
    this.gunAt = b.gun;
    const [r, g, b1] = this.st.glow,
      top = Math.max(r, g, b1);
    this.gem.color.setRGB(0.04 + (r / top) * 0.5, 0.04 + (g / top) * 0.5, 0.04 + (b1 / top) * 0.5);
    this.gem.emissive.setRGB(r / top, g / top, b1 / top).multiplyScalar(0.07);
    const [cr, cg, cb] = this.st.cast ?? this.st.glow;
    this.film.color.setRGB(cr, cg, cb).multiplyScalar(1 / Math.max(cr, cg, cb));
    this.film.emissive.copy(this.film.color).multiplyScalar(0.21);
    this.film.color.lerp(_white, 0.22);
    this.arcU.uCell.value = this.st.cell;
    this.hull = this.st.hull;
  }
  private skin: Skin = 'craft';
  private golden = false;
  /** What it leaves behind it: gold, or the colours of the hull again. */
  gild(on = true) {
    this.golden = on;
    this.hues.forEach((c, i) => {
      c.setHex(on ? [0xffc13a, 0xd06a10][i] : this.st.trail[this.skin][i]);
      this.lit[i].copy(c).multiplyScalar(3 / Math.max(c.r, c.g, c.b));
    });
  }
  /** Changing ships in the air: the way it was going is kept, and everything that belongs to the ship starts fresh. */
  board() {
    this.boost = this.st.cell;
    this.hull = this.st.hull;
    this.tricks = this.st.tricks;
    this.trickT = this.phaseT = this.parryT = this.slingT = this.rollT = this.burst = this.charge = this.spool = this.revs = this.veer = this.apart = this.slack = this.plunge = 0;
    this.swingF.x = this.swingF.v = this.swingS.x = this.swingS.v = this.dip = this.dipAt = this.dipV = 0;
    this.leadF = this.leadS = this.roamT = this.pastN = this.fireT = 0;
    this.lead.set(0, 0, 0);
    this.drift = this.boosting = false;
    this.flash = 1;
  }
  reset(x: number, z: number, yaw: number, under = 60) {
    this.yaw = yaw;
    this.yawRate = 0;
    this.steer = 0;
    this.roll = this.pitch = this.nod = this.nodded = this.squat = 0;
    this.thrown = this.whirl = this.spun = this.wound = 0;
    this.swept = false;
    this.vel.set(0, 0, 0);
    this.g = this.world.ground(x, z, under);
    this.lift = 0;
    this.gust.set(0, 0, 0);
    this.hop.set(0, 0, 0);
    this.diving = false;
    this.pos.set(x, this.g + CFG.hover, z);
    this.nose = this.slope = this.over = this.bank = 0;
    this.fwd = 0;
    this.side = this.rise = this.speed = this.shove = this.climb = 0;
    this.accel = 0;
    this.ahead = 0;
    this.scrape = 0;
    this.settle();
    this.boost = this.st.cell;
    this.hull = this.st.hull;
    this.parryT = 0;
    this.slingT = 0;
    this.phaseT = 0;
    this.boostCd = 0;
    this.dodgeT = 99;
    this.spool = 0;
    this.veer = this.bank = 0;
    this.revs = 0;
    this.swingF.x = this.swingF.v = this.swingS.x = this.swingS.v = this.dip = this.dipAt = this.dipV = 0;
    this.leadF = this.leadS = this.roamT = this.apart = this.loose = this.slack = this.plunge = 0;
    this.lead.set(0, 0, 0);
    this.reach = this.reachT = 0;
    this.pastN = 0;
    this.smoke = 0;
    this.flow = 1;
    this.drift = false;
    this.charge = 0;
    this.burst = 0;
    this.ease = 1;
    this.edge = this.edgeTo = 0;
    this.weave = null;
    this.burstPow = 0;
    this.boosting = false;
    this.haste = 1;
    this.boostVis = 0;
    this.driftVis = 0;
    this.hurt = 0;
    this.flash = 0;
    this.scald = this.wet = 0;
    this.fireT = 0;
    this.gun = 0;
    this.rollT = 0;
    this.rollDir = 1;
    this.rollCd = 0;
    this.tricks = this.st.tricks;
    this.trickT = 0;
    this.lureT = 0;
    this.decoy.visible = false;
    this.mark.copy(this.pos);
    this.markV.set(0, 0, 0);
    this.safe = 0;
    this.bestDrift = 0;
    this.recoil = 0;
    this.dead = false;
    this.sleep = null;
    this.nearMono = false;
    this.reveal(true);
    this.pose(0);
    for (let i = 0; i < 2; i++) this.trails[i].reset(this.vent[i]);
    this.strand.reset(this.strandAt.copy(this.vent[0]).lerp(this.vent[1], 0.5));
    this.bubble.hide();
  }
  damage(n: number, nx: number, nz: number) {
    if (this.hurt > 0 || this.safe > 0 || this.dead) return false;
    if (!this.whole) this.hull = Math.max(0, this.hull - n);
    this.hurt = 0.8;
    this.flash = 1;
    this.spool *= 0.4;
    this.onDamage(n, nx, nz);
    return true;
  }
  /** Lava. Unlike a hit it gives no moment of safety afterwards and takes none from the last hit: a shot that lands while
      the hull is burning still lands. The Space moves and the Shadow's phase keep it off, as they keep everything off. */
  burn(n: number) {
    if (this.safe > 0 || this.dead) return false;
    if (!this.whole) this.hull = Math.max(0, this.hull - n);
    this.scald = 1;
    return true;
  }
  /** A push forward. `long` makes it last that much longer. */
  kick(k: number, long = 1) {
    this.burst = Math.max(this.burst, (0.45 + 0.85 * k) * long);
    this.burstPow = k;
    this.shove = (50 + 26 * k) * Math.sqrt(this.ease);
    this.onBurst(k);
  }

  /** The Hammer's plate is up: shots from the front are swallowed and ramming costs nothing. */
  get plated() {
    return this.st.drive === 'ram' && this.boosting && this.speed > 26;
  }
  /** Seconds until the next Space move is ready. With the Plane controls it is the only way to get aside while facing something, so it
      comes back sooner. */
  get refit() {
    return this.st.trickCool * (this.banks ? PLANE.again : 1);
  }
  /** Where a blow comes down, `t` seconds from now, that has lost it to a dodge: well behind it, whichever way it flies. */
  astern(t: number, out: THREE.Vector3) {
    const pace = Math.hypot(this.vel.x, this.vel.z),
      k = t - SLIP / Math.max(pace, 1);
    return pace > 4 ? out.set(this.pos.x + this.vel.x * k, this.pos.y, this.pos.z + this.vel.z * k) : out.set(this.pos.x + Math.sin(this.yaw) * SLIP, this.pos.y, this.pos.z + Math.cos(this.yaw) * SLIP);
  }
  /** How near a shot has to be for the Space move to send it back. */
  get parry() {
    return this.st.parry + (this.st.trick === 'sling' ? this.lineMore : 0);
  }
  /** Slipped out of phase: nothing solid or hostile connects. */
  get phased() {
    return this.phaseT > 0;
  }
  /** The Space move. Each ship has its own, and all of them send a well-timed shot back. With `to`, right and up positive, it is a
      dodge that way: the same move, thrown to that side. */
  trick(dir: number, inp: FlightInput, to: { x: number; y: number } | null = null) {
    const st = this.st;
    if (this.tricks <= 0 || this.rollCd > 0 || this.dead || this.swept) return false;
    this.tricks--;
    this.dodgeT = 0;
    this.guard.copy(this.pos);
    this.safe = Math.max(this.safe, st.rollSafe);
    this.parryT = st.rollSafe;
    this.rollCd = 0.34;
    const C = Math.cos(this.yaw),
      S = Math.sin(this.yaw),
      deep = this.world.deep?.on ? this.world.deep.orbit : null;
    if (to) {
      const c = Math.cos(inp.yaw),
        n = Math.sin(inp.yaw),
        sp = Math.sin(inp.pitch),
        co = Math.cos(inp.over),
        so = Math.sin(inp.over),
        x = to.x * co - to.y * so,
        y = to.x * so + to.y * co;
      _side.set(c * x + n * sp * y, Math.cos(inp.pitch) * y, -n * x + c * sp * y);
      if (deep) _side.applyQuaternion(deep.tilt);
    }
    // only the Arrow's roll raises the shell. The other Space moves each show themselves some other way, in main.ts
    if (st.trick === 'roll') {
      // full roll with a sideways hop, shield bubble up
      this.rollT = CFG.rollTime;
      this.rollDir = dir;
      if (!to) {
        const far = Math.cos(this.over) < 0 ? -66 : 66; // upside down, right is the other way
        _v3.set(-C * dir * far, 0, S * dir * far);
        this.vel.add(deep ? _v3.applyQuaternion(deep.tilt) : _v3);
      }
      this.bubble.raise();
      this.audio.roll();
    } else if (st.trick === 'bulwark') {
      this.onBulwark();
    } else if (st.trick === 'sling') {
      this.slingT = CFG.slingTime;
      this.slingA = 0;
      this.onSling();
    } else if (st.trick === 'swirl') this.onSwirl();
    else if (st.trick === 'rewind') this.rewind();
    else if (st.trick === 'dart') {
      if (this.onBolt(to ? to.y < -0.7 : inp.throttle < -0.6 && !inp.plane)) return true;
      // a short hop the way you are steering, up and down included
      if (to) this.leap(_side);
      else this.vel.addScaledVector(this.heading(inp), 74);
      this.rollCd = 0.17;
      this.onDart();
      return true;
    } else this.blink(inp, to && _side);
    if (to) this.leap(_side);
    return true;
  }
  /** Throws the ship that way for a moment, however it flies. */
  private leap(d: THREE.Vector3) {
    const { hop } = PLANE.ships[this.kind];
    this.hop.addScaledVector(d, hop);
    this.vel.addScaledVector(d, hop);
  }
  /** The way the keys are pushing, in the world. Straight ahead when they aren't. */
  heading(inp: FlightInput) {
    const S = Math.sin(inp.yaw),
      C = Math.cos(inp.yaw),
      sp = Math.sin(inp.pitch),
      cp = Math.cos(inp.pitch),
      side = inp.steer,
      idle = Math.abs(side) + Math.abs(inp.throttle) + Math.abs(inp.lift) < 0.2,
      f = idle ? 1 : inp.throttle;
    const across = side * Math.cos(inp.over),
      down = side * Math.sin(inp.over);
    _v3.set(-S * cp * f - C * across - S * sp * down, sp * f - cp * down + inp.lift, -C * cp * f + S * across - C * sp * down).normalize();
    return this.world.deep?.on ? _v3.applyQuaternion(this.world.deep.orbit.tilt) : _v3;
  }
  /** Steps back to where it was two seconds ago, with the hull it had then. */
  private rewind() {
    const q = this.past,
      n = this.pastN,
      i = (n > 20 ? n % 20 : 0) * 4;
    this.lure.copy(this.pos);
    if (n) {
      this.pos.fromArray(q, i);
      this.hull = Math.max(this.hull, q[i + 3]);
    }
    this.vel.sub(this.hop).multiplyScalar(0.6);
    this.hop.set(0, 0, 0);
    this.climb = this.lift = 0;
    this.onRewind(q, Math.min(n, 20));
    this.pastN = 0; // those two seconds are spent
  }
  /** Jumps the way you are steering, or straight ahead, stopping short of rock. What stays behind keeps drawing fire. */
  private blink(inp: FlightInput, to: THREE.Vector3 | null) {
    const d = to ?? this.heading(inp),
      p = this.pos,
      w = this.world;
    this.lure.copy(p);
    this.lureT = CFG.decoy;
    this.decoy.position.copy(this.root.position);
    this.decoy.quaternion.copy(this.root.quaternion);
    this.decoy.visible = true;
    let far = 0;
    for (let s = 2; s <= CFG.blink; s += 2) {
      const x = p.x + d.x * s,
        y = p.y + d.y * s,
        z = p.z + d.z * s;
      if (w.solid(x, y - 2, z) || w.solid(x, y + 2, z) || y > w.lid - 2) break;
      far = s;
    }
    p.addScaledVector(d, far);
    if (!to) this.vel.copy(d).multiplyScalar(Math.max(this.speed, 40)); // dodging, it goes on the way it was flying
    this.speed = this.vel.length();
    this.climb = this.lift = 0;
    this.onBlink();
  }
  /** A gust gets hold of it, metres a second. It is gone again in about a second. */
  blow(x: number, z: number) {
    this.gust.x += x;
    this.gust.z += z;
    this.vel.x += x;
    this.vel.z += z;
  }
  /** Once a frame, before the slices: over the top of a loop the compass angle jumps while the ship hardly turns, so the hull,
      which follows that angle a moment late, jumps along with it. */
  slipped(inp: FlightInput) {
    if (inp.slip) {
      this.yaw += inp.slip;
      this.look += inp.slip;
    }
    inp.slip = 0;
  }
  /** One fixed-size physics slice. The view is the frame of reference: W flies where the crosshair points, up and down included.
      What the stick asks for is the same on every ship; how the ship answers is its own, and is chosen by `trait`. */
  step(dt: number, inp: FlightInput) {
    if (this.swept) inp = Object.assign(_idle, inp, { throttle: 0, lift: 0, boost: false });
    const st = this.st,
      v = this.vel,
      p = this.pos,
      w = this.world,
      jet = st.trait === 'stoop',
      deep = w.deep?.on ? w.deep.orbit : null, // in space, level is wherever the nearest world says it is
      plane = inp.plane, // the stick has turned the view already, and only the lever is thrust
      co = Math.cos(inp.over),
      so = Math.sin(inp.over),
      yaw = inp.yaw + this.veer + this.bank * co, // turns the ship made itself count at once, before the camera has collected them
      S = Math.sin(yaw),
      C = Math.cos(yaw),
      sp = Math.sin(inp.pitch),
      cp = Math.cos(inp.pitch);
    v.sub(this.gust).sub(this.hop);
    if (deep) deep.into(v);
    this.hop.multiplyScalar(Math.exp(-PLANE.fade * dt));
    v.y -= this.climb + this.lift - this.dipV; // the height keys and the wind act on the world, everything else on the view
    // forward (-S cp, sp, -C cp), right (C, 0, -S), up (S sp, cp, C sp)
    let f = -v.x * S * cp + v.y * sp - v.z * C * cp,
      s = v.x * C - v.z * S,
      u = v.x * S * sp + v.y * cp + v.z * C * sp;
    // across and up are those of the picture, and past the top of a loop that is upside down
    [s, u] = [s * co + u * so, u * co - s * so];
    if (this.shove) {
      f = Math.max(f, this.shove); // bursts lift forward speed instantly
      this.shove = 0;
    }
    this.banks = plane;
    const lean = inp.steer;
    this.steer = damp(this.steer, lean, lean ? 11 : 9, dt);
    // drift state
    const leaning = Math.abs(lean) > (inp.analog ? (this.drift ? TOUCH.drift * 0.45 : TOUCH.drift) : 0.1); // a thumb leans on purpose before it drifts
    if (!this.drift && inp.boost && leaning && this.speed > 15 && st.trait !== 'station' && st.trait !== 'fall') {
      this.drift = true;
      this.charge = 0;
    }
    if (this.drift) {
      this.nearMono = false;
      for (const c of w.colliders)
        if (c.mono && p.y < c.top + 6 && p.y > c.low && (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < 400) {
          this.nearMono = true;
          break;
        }
      this.charge = Math.min(1, this.charge + dt * (this.nearMono ? 1.5 : 0.72));
      this.bestDrift = Math.max(this.bestDrift, this.charge);
      if (!inp.boost || !leaning || this.speed < 8) {
        this.drift = false;
        if (this.charge > 0.22) {
          this.boost = Math.min(st.cell, this.boost + this.charge * 0.4);
          this.kick(this.charge);
        }
        this.charge = 0;
      }
    }
    this.burst = Math.max(0, this.burst - dt);
    const was = this.boosting;
    this.boosting = inp.boost && this.boost > 0;
    if (this.boosting && !was) this.dodgeT = 0;
    if (this.boosting) this.boost = Math.max(0, this.boost - dt * (this.drift ? st.drain * 0.35 : st.drain));
    else this.boost = Math.min(st.cell, this.boost + dt * (inp.boost ? 0 : 0.09)); // an empty cell refills once you let go
    if (this.boosting && !was && this.boostCd <= 0) {
      this.boostCd = 0.9;
      if (st.drive === 'afterburner') this.shove = 84; // the stoop: straight to full speed
      this.onBoost();
    }
    if (st.drive === 'phase' && this.boosting) {
      this.phaseT = 0.14;
      this.safe = Math.max(this.safe, 0.14);
    } // the Shadow is out of phase for as long as the boost burns
    if (this.tricks < st.tricks) {
      this.trickT += dt;
      if (this.trickT >= this.refit) {
        this.tricks++;
        this.trickT = 0;
      }
    }
    // the velocity being asked for, in view space, with height keys always meaning straight up
    const push = this.boosting || this.burst > 0;
    let top = this.burst > 0 ? st.boost + 24 * this.burstPow : this.boosting ? st.boost * this.haste : st.cruise;
    // pulling back means the stick is further back than it is sideways. A thumb sweeping from one side to the other dips a
    // little behind the middle on the way, and that must not count as braking
    const back = inp.throttle < -0.15 && -inp.throttle >= Math.abs(inp.steer),
      braking = jet && back,
      // how far the stick is pushed, whichever way: the share of its top speed a ship may keep while it is steered. It is
      // remembered for a moment, so that crossing the middle on the way from one side to the other is not letting go
      push2 = inp.throttle * inp.throttle + (plane ? 0 : inp.steer * inp.steer),
      far = push2 ? Math.min(1, Math.sqrt(push2)) : 0;
    if (far >= this.reach || far > 0.5) {
      this.reach = far;
      this.reachT = 0.2;
    } else if ((this.reachT -= dt) <= 0) this.reach = far;
    const reach = this.reach;
    let wf = braking ? 0 : jet ? Math.max(0, inp.throttle) : inp.throttle * (inp.throttle < 0 ? st.ways[0] : 1),
      ws = plane ? -inp.steer * st.ways[1] * PLANE.ships[this.kind].slide : jet ? 0 : -inp.steer * st.ways[1],
      wu = inp.lift * st.ways[2];
    if (push && (plane || Math.abs(wf) + Math.abs(ws) + Math.abs(wu) < 0.05) && !braking) wf = 1; // boost alone means go
    if (jet) {
      top -= wf * sp * (wf * sp < 0 ? 24 : 6); // falls fast, climbs a little slower
      // the Arrow: a sideways push banks it round instead of sliding it sideways
      const lean = Math.abs(this.steer);
      if (lean > FLIGHT.bankDead && !plane)
        this.bank +=
          Math.sign(this.steer) * ((lean - FLIGHT.bankDead) / (1 - FLIGHT.bankDead)) * FLIGHT.bank * (this.boosting && !this.drift ? FLIGHT.bankBoost : 1) * dt;
      // banking never costs speed. Only the forward part of the stick is thrust, so a thumb that swings from forward to
      // sideways used to take the thrust away and the jet sank to a stop in the middle of its turn. Now it holds the
      // speed it has for as long as the stick is pushed any way but back; it still only gains speed from a push forward
      if (!braking) wf = Math.max(wf, Math.min(reach, clamp(len(f, s) / top, 0, 1)));
    } else if (st.trait === 'flywheel') {
      // straight flight winds it up, and so does every swing from side to side; turning, stopping and being hit let it run down
      const turn = Math.abs(wrapAngle(yaw - this.look)) / dt,
        [ahead, across, slow] = FLIGHT.spin;
      this.spool = clamp(this.spool + dt * ((wf > 0.5 && this.speed > 18 ? ahead : ws ? across : slow) - Math.min(turn, 4) * 0.22), 0, 1);
      top += this.spool * 26;
    } else if (st.trait === 'fall') {
      // the Shard: it falls the way it is pushed, and a fall gathers. Its boost falls at the crosshair whatever the stick
      // says, which then only bends it
      if (this.boosting) {
        this.plunge = Math.min(1, this.plunge + dt / FLIGHT.plunge);
        wf = 1;
        ws *= FLIGHT.bend;
        wu *= FLIGHT.bend;
        top = lerp(st.cruise, st.boost, this.plunge);
      } else this.plunge = Math.max(0, this.plunge - dt / FLIGHT.plunge);
      const want = len(wf, ws, wu);
      if (want > 0.05) {
        const same = (wf * this.fall.x + ws * this.fall.y + wu * this.fall.z) / want;
        if (same < FLIGHT.swerve) this.apart *= lerp(1, FLIGHT.kept, Math.min(1, this.apart * 2)); // a new fall
        this.fall.set(wf, ws, wu).divideScalar(want);
        if (this.speed > 8) this.apart = Math.min(1, this.apart + (dt / FLIGHT.gather) * (this.boosting ? 2 : clamp(want, 0.3, 1)));
        this.slack = 0;
      } else if ((this.slack += dt) > FLIGHT.slack && this.apart) {
        if (this.apart > CFG.snapFrom) this.onSnap((this.apart - CFG.snapFrom) / (1 - CFG.snapFrom), this.plunge > 0.35);
        this.apart = this.plunge = 0;
      }
      if (!push) top *= lerp(FLIGHT.fall[0], FLIGHT.fall[1], this.apart);
    }
    this.look = yaw;
    top *= this.ease;
    const over = Math.max(1, len(wf, ws, wu));
    wf *= top / over;
    ws *= top / over;
    wu *= top / over;
    const f0 = f,
      s0 = s,
      u0 = u,
      grip = this.drift ? st.driftGrip : st.grip;
    if (st.trait === 'glide') {
      // the Shadow: it keeps the course it had whatever you look at, and the stick bends that course round rather than
      // replacing it. It used to chase the stick one direction at a time, so a push to the side let its forward speed die
      // away, and a push from one side to the other counted as flying against itself and put the airbrake on. Now a push
      // carves: the way it is going swings toward the stick and it keeps its speed. Only pulling back brakes
      const want = len(wf, ws),
        has = len(f, s),
        quick = this.burst > 0 ? 5 : this.drift ? st.driftGrip : this.boosting ? st.surge : 0;
      if (!want || back || has < 4 || this.drift || this.burst > 0) {
        const k = quick || (!want ? st.coast : back && wf * f + ws * s <= 0.01 ? FLIGHT.airbrake : st.thrust);
        f = damp(f, wf, k, dt);
        s = damp(s, ws, k, dt);
      } else {
        const a = Math.atan2(s, f),
          to = Math.atan2(ws, wf);
        let d = wrapAngle(to - a);
        if (Math.abs(d) > 2.6 && a * to < 0) d = -Math.sign(a) * (Math.abs(a) + Math.abs(to)); // straight across: it comes round by the nose
        const turn = FLIGHT.carve * (quick ? 1.3 : 1) * clamp(want / top, 0.35, 1) * dt,
          round = a + clamp(d, -turn, turn),
          aim = Math.max(want, Math.min(has, top * reach)),
          pace = damp(has, aim, quick || (has < aim ? st.thrust : st.coast), dt);
        f = Math.cos(round) * pace;
        s = Math.sin(round) * pace;
      }
      u = damp(u, 0, quick || (want ? st.thrust : st.coast), dt);
    } else if (st.trait === 'planted') {
      // the Hammer: its engine winds up while the stick is held, so it creeps and then charges, along or across, and it skids
      // to a stop when the stick is let go. Boost has it wound up at once
      // (easing the stick back a little only eases the speed back, or an unsteady thumb would keep slamming the brakes)
      const held = Math.abs(wf) + Math.abs(ws) > 0.05 * top;
      this.revs = clamp(this.revs + dt * (push ? 4 : held ? 1 / FLIGHT.windUp : -1 / FLIGHT.windDown), 0, 1);
      const lug = lerp(FLIGHT.lug[0], FLIGHT.lug[1], this.revs * this.revs),
        pace = (want: number, has: number, go: number, stop: number) =>
          !want || want * has < 0 ? stop : Math.abs(want) > Math.abs(has) ? go * lug : FLIGHT.ease;
      f = damp(f, wf, this.burst > 0 ? 5 : this.boosting ? st.surge : pace(wf, f, st.thrust, st.coast), dt);
      s = damp(s, ws, this.drift ? grip : pace(ws, s, FLIGHT.heave, FLIGHT.halt), dt);
      u = damp(u, 0, grip, dt);
    } else if (st.trait === 'station') {
      // the Needle: the stick places it rather than pushes it. It keeps a station and sits as far from it as the stick
      // is held, so a flick is a dart out and letting go is a dart home. A push that is held moves the station as well,
      // which is how it travels; then it rides closer in, so that stopping is not a long hop back
      this.roamT = reach > FLIGHT.roam[0] ? this.roamT + dt : 0;
      const roam = push || (plane && reach > 0.02) ? 1 : smooth(FLIGHT.roam[0], FLIGHT.roam[1], reach) * smooth(FLIGHT.roamHold[0], FLIGHT.roamHold[1], this.roamT),
        arm = (FLIGHT.arm * (this.boosting ? FLIGHT.armBoost : 1) * (1 - FLIGHT.armRoam * roam) * Math.max(reach, 0.05) ** -0.35) / top, // the stick is soft near its middle, and this ship should not be
        df = clamp((wf * arm - this.leadF) * FLIGHT.snap, -FLIGHT.dart, FLIGHT.dart),
        ds = clamp((ws * arm - this.leadS) * FLIGHT.snap, -FLIGHT.dart, FLIGHT.dart);
      this.leadF += df * dt;
      this.leadS += ds * dt;
      f = damp(f, wf * roam + df, FLIGHT.bite, dt);
      s = damp(s, ws * roam + ds, FLIGHT.bite, dt);
      u = damp(u, 0, grip, dt);
      const across = this.leadS * co,
        rise = this.leadS * so;
      this.lead.set(-S * cp * this.leadF + C * across + S * sp * rise, sp * this.leadF + cp * rise, -C * cp * this.leadF - S * across + C * sp * rise);
    } else if (st.trait === 'flywheel') {
      // the Halo: a weight on a long thread. Its speed is on a spring and not on a brake, so a push builds, leans over and
      // dies away, and there is no moment where it starts, stops or turns back sharply. The view is left alone
      const F = this.swingF,
        Q = this.swingS,
        want = len(wf, ws),
        has = len(f, s),
        k = this.burst > 0 ? 9 : want ? FLIGHT.swing * (this.drift ? 0.7 : 1) : FLIGHT.settle;
      F.x = f;
      Q.x = s;
      f = spring(F, wf, k, dt);
      s = spring(Q, ws, k, dt);
      // swinging from ahead to sideways takes the long way round and not the short cut, which would cost it speed. Straight
      // across is left to slow and turn back, as a pendulum does
      const now = len(f, s),
        keep = Math.min(has, want);
      if (now > 1 && now < keep) {
        const q = lerp(1, keep / now, smooth(-0.1, 0.4, (f * wf + s * ws) / (now * want)));
        f *= q;
        s *= q;
      }
      this.spool = Math.min(1, this.spool + (Math.abs(s - s0) / st.cruise) * FLIGHT.wind * (want ? 1 : 0));
      u = damp(u, 0, grip, dt);
    } else if (st.trait === 'fall') {
      const k = !wf && !ws ? FLIGHT.halted : this.burst > 0 ? 5 : this.boosting ? st.surge : st.thrust;
      f = damp(f, wf, k, dt);
      s = damp(s, ws, k, dt);
      u = damp(u, 0, grip, dt);
    } else {
      f = damp(f, wf, this.burst > 0 ? 5 : this.boosting ? st.surge : braking ? FLIGHT.brake : wf > 0 ? st.thrust : wf < 0 ? st.thrust * 1.2 : st.coast, dt);
      s = damp(s, ws, grip, dt);
      u = damp(u, 0, grip, dt);
    }
    this.climb = damp(this.climb, wu, st.trait === 'fall' && !wu ? FLIGHT.halted : 5, dt);
    const air = w.draftAt(p.x, p.y, p.z),
      under = w.warren?.has(p.x, p.y, p.z) ? w.warren : null,
      sinking = wf * sp + wu < -6 && !w.cave?.has(p.z); // point down or hold the down key and the wind lets go, but not where up is the only way on
    // Inside the volcano it carries a ship along the vent, round its bends. One that means to go down it is let down instead, all the
    // way out at the door: once it has set off against the stream it only has to keep going, whichever way the next bend points it.
    // Letting go, or turning to go up, puts it back in the stream
    const vents = w.airways,
      flow = vents && !under && !w.cave?.has(p.z) ? vents.stream(p, _v3) : _v3.set(0, 0, 0),
      strong = flow.length();
    if (strong > 1) {
      const along = ((-S * cp * wf + C * ws * co) * flow.x + (sp * wf + wu) * flow.y + (-C * cp * wf - S * ws * co) * flow.z) / strong;
      this.idle = Math.abs(wf) + Math.abs(ws) + Math.abs(wu) < 1 && !braking ? this.idle + dt : 0;
      if (along < -8) this.diving = true;
      else if (along > 8 || this.idle > 0.3) this.diving = false;
      if (this.diving) flow.multiplyScalar(-0.45);
    } else this.diving = false;
    this.gust.lerp(flow, 1 - Math.exp(-(strong > 1 ? 3.4 : 2) * dt));
    if (strong > 1) this.boost = Math.min(st.cell, this.boost + dt * 0.5);
    this.lift = damp(this.lift, air * CFG.draft * (sinking ? 0.15 : 1), air ? 3 : 1.6, dt);
    if (air) this.boost = Math.min(st.cell, this.boost + dt * 0.5);
    if (st.trait === 'flywheel') {
      // lowest in the fast middle of a swing and highest where it turns back. It keeps its height close to the ground
      const was = this.dip,
        deep = FLIGHT.dip * smooth(5, 14, p.y - this.g) * smooth(0, 1, Math.min(1, Math.abs(s) / st.cruise));
      this.dip = damp(this.dip, deep, 9, dt);
      this.dipV = (this.dip - was) / dt;
    }
    this.accel = damp(this.accel, (f - f0) / dt, 8, dt);
    // most of a scrubbed slide is fed back into forward speed, so hard turns stay fast
    if (wf > 0 && f > 5 && st.trait !== 'glide' && st.trait !== 'station' && st.trait !== 'flywheel' && st.trait !== 'fall') {
      const slide = Math.max(0, s0 * s0 - s * s) + Math.max(0, u0 * u0 - u * u);
      f = Math.min(Math.sqrt(f * f + slide * 0.8), Math.max(f0, 80, this.ease > 1 || this.haste > 1 ? f : 0));
    }
    f = Math.min(f, 98 * this.haste);
    [s, u] = [s * co - u * so, u * co + s * so];
    v.x = -S * cp * f + C * s + S * sp * u;
    v.y = sp * f + cp * u + this.climb + this.lift - this.dipV;
    v.z = -C * cp * f - S * s + C * sp * u;
    if (deep) deep.out(v);
    v.add(this.gust).add(this.hop);
    // an open vent holds a ship that lets go in it: at full speed it is crossed in under half a second, too little to be carried
    const rest = far < 0.05 && !push && !braking,
      vent = rest ? w.ventAt(p.x, p.y, p.z) : null;
    if (vent) {
      const x = vent.x - p.x,
        z = vent.z - p.z,
        d = len(x, z) || 1,
        pull = Math.min(d * 1.6, 16) / d;
      v.x = damp(v.x, x * pull, 7, dt);
      v.z = damp(v.z, z * pull, 7, dt);
    }
    // and the crater draws in a ship that comes down at it steeply, so that the mouth need not be hit dead centre
    const mouth = vents?.mouth;
    if (mouth && mouth.blow > 0.35 && !w.cave?.has(p.z) && wf * sp + wu < -8 && wf * sp + wu < -0.6 * len(wf, ws, wu) && p.y > mouth.y - 8 && p.y < 32) {
      const x = mouth.x - p.x,
        z = mouth.z - p.z,
        d = len(x, z) || 1,
        pull = Math.min(d * 1.8, 20) / d;
      if (d < 30) {
        v.x = damp(v.x, x * pull, 5, dt);
        v.z = damp(v.z, z * pull, 5, dt);
      }
    }
    // the hull swings round to follow the view
    this.yawRate = clamp(wrapAngle(yaw - this.yaw) * 13, -9, 9);
    this.yaw += this.yawRate * dt;
    this.nose = inp.pitch;
    this.over = inp.over;
    if (deep) {
      deep.fly(this, dt);
      this.g = -1e5;
      return this.after(dt, S, C, sp, cp);
    }
    p.x += v.x * dt;
    p.z += v.z * dt;
    const own = under ?? (w.cave?.has(p.z) ? w.cave : w.dunes?.has(p.z) ? w.dunes.gorge : null);
    if (own) {
      p.y += v.y * dt;
      this.g = own.hold(this, dt);
      this.slope = damp(this.slope, 0, 7, dt);
      return this.after(dt, S, C, sp, cp);
    }
    const way = vents ? w.peak.inside(p.x, p.y, p.z, 6) : -1;
    if (vents && way > w.peak.door) {
      p.y += v.y * dt;
      this.g = vents.hold(this, way, rest, dt);
      this.slope = damp(this.slope, 0, 7, dt);
      return this.after(dt, S, C, sp, cp);
    }
    // soft wall at the edge of the archipelago
    const wood = w.wood?.on,
      cz = p.z - (wood ? WOOD.z : CFG.middle),
      R = len(p.x, cz),
      wall = wood ? WOOD.wall : CFG.bounds;
    if (R > wall) {
      const nx = p.x / R,
        nz = cz / R,
        o = R - wall;
      v.x -= nx * o * 7 * dt;
      v.z -= nz * o * 7 * dt;
      const vn = v.x * nx + v.z * nz;
      if (o > 16 && vn > 0) {
        v.x -= vn * nx;
        v.z -= vn * nz;
      }
    }
    // height: free between a cushion over whatever is below (looking ahead, so slopes are climbed before they arrive) and the ceiling
    const g0 = w.ground(p.x, p.z, p.y),
      g1 = w.ground(p.x + v.x * 0.16, p.z + v.z * 0.16, p.y),
      g2 = w.ground(p.x + v.x * 0.32, p.z + v.z * 0.32, p.y),
      low = Math.max(g0, g1, g2 - 0.6) + CFG.hover + Math.sin(TIME.value * 2.1) * 0.14 + Math.sin(TIME.value * 3.7 + 1) * 0.05,
      gap = p.y - low,
      sink = Math.min(-gap * 7, 45);
    this.g = g0;
    if (v.y < sink) {
      v.y = gap < 0 ? damp(v.y, sink, 15, dt) : sink;
    } else if (gap < 1.6 && wf * sp + wu < 1.5 && v.y < 4) v.y = damp(v.y, -gap * 5, 6, dt); // settles onto the cushion and rides it
    if (gap < 8 && this.climb < 0) this.climb = clamp(v.y, this.climb, 0); // the ground takes the fall out of the down key
    v.y = Math.min(v.y, Math.max((w.lid - p.y) * 4, -20));
    p.y += v.y * dt;
    this.underside();
    this.mountain();
    if (p.y < g0 + 0.9) {
      p.y = g0 + 0.9;
      if (v.y < 0) v.y = 0;
    }
    this.slope = damp(this.slope, Math.atan2(g1 - g0, Math.max(len(v.x, v.z) * 0.16, 3)) * smooth(7, 1.5, gap), 7, dt);
    this.speed = v.length();
    // solid ruins
    for (const c of w.colliders) {
      if (this.phased || p.y > c.top + 1.2 || p.y < c.low) continue;
      const dx = p.x - c.x,
        dz = p.z - c.z,
        rr = c.r + 1.3,
        d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) {
        if (p.y > c.top - 0.6) {
          // came down on top of it
          p.y = c.top + 1.2;
          if (v.y < 0) v.y = 0;
          continue;
        }
        c.nm = 2;
        const d = Math.sqrt(d2) || 1,
          nx = dx / d,
          nz = dz / d;
        p.x = c.x + nx * rr;
        p.z = c.z + nz * rr;
        this.repel(nx, 0, nz, 0.3);
      } else if (d2 < 460 && this.speed > 12 && p.y < c.top) {
        // hull field: a light nudge past pillars you'd only clip
        const L = len(v.x, v.z) || 1,
          ux = v.x / L,
          uz = v.z / L,
          al = -dx * ux - dz * uz,
          lat = -dx * uz + dz * ux; // where the pillar sits: positive is to the left of the flight path
        if (al > 0 && Math.abs(lat) < c.r + 3.2) {
          const q = (Math.sign(lat) || 1) * (1 - al / 22) * 34 * dt;
          v.x -= uz * q;
          v.z += ux * q;
        }
      }
    }
    if (!this.phased) this.sunGate();
    this.after(dt, S, C, sp, cp);
  }
  /** The end of every step, wherever it was flown: what the ship's speed is in its own view, and its timers. */
  private after(dt: number, S: number, C: number, sp: number, cp: number) {
    const deep = this.world.deep?.on ? this.world.deep.orbit : null,
      v = deep ? _v3.copy(this.vel).applyQuaternion(deep.back) : this.vel,
      p = this.pos,
      st = this.st;
    this.fwd = -v.x * S * cp + v.y * sp - v.z * C * cp;
    const side = v.x * C - v.z * S,
      rise = v.x * S * sp + v.y * cp + v.z * C * sp,
      co = Math.cos(this.over),
      so = Math.sin(this.over);
    this.side = side * co + rise * so;
    this.rise = rise * co - side * so;
    this.speed = v.length();
    this.hurt = Math.max(0, this.hurt - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.parryT = Math.max(0, this.parryT - dt);
    this.slingT = Math.max(0, this.slingT - dt);
    this.slingA += dt * ((TAU * 2) / CFG.slingTime);
    this.phaseT = Math.max(0, this.phaseT - dt);
    this.boostCd -= dt;
    this.dodgeT += dt;
    this.rollT = Math.max(0, this.rollT - dt);
    this.rollCd -= dt;
    this.fireT -= dt;
    if (st.trick === 'rewind' && (this.pastT -= dt) <= 0) {
      this.pastT = 0.1;
      const i = (this.pastN % 20) * 4;
      p.toArray(this.past, i);
      this.past[i + 3] = this.hull;
      this.pastN++;
    }
    this.lureT = Math.max(0, this.lureT - dt);
    if (this.lureT > 0) {
      this.mark.copy(this.lure);
      this.markV.set(0, 0, 0);
    } else {
      if (this.shrouded) this.markV.set(0, 0, 0); // they go on thinking it is where they lost it
      else {
        this.mark.copy(this.pos);
        this.markV.copy(this.vel);
      }
      this.decoy.visible = false;
    }
  }
  /** Rock overhead and the walls of the shaft. The islands are as solid from below as from above. */
  underside() {
    const w = this.world,
      p = this.pos,
      v = this.vel;
    for (const isl of w.wood?.on ? [] : w.islands) {
      if (!isl.hole) continue;
      const dx = p.x - isl.x,
        dz = p.z - isl.z,
        d = len(dx, dz),
        wall = isl.hole - 1.5;
      if (d < wall || d > isl.hole + 5 || p.y > isl.base + isl.rise * 0.4 || p.y < isl.base - isl.depth * 0.9) continue;
      p.x = isl.x + (dx / d) * wall;
      p.z = isl.z + (dz / d) * wall;
      this.repel(-dx / d, 0, -dz / d, 0.3);
      return;
    }
    const top = w.roof(p.x, p.z, p.y),
      room = top - 1.8 - p.y;
    if (room > 6) return;
    if (room > 0) {
      if (v.y > room * 8) v.y = room * 8;
      return;
    }
    // touching: slide along the slope of the rock
    const slope = (x: number, z: number) => {
      const h = w.roof(x, z, p.y);
      return h < 1e4 ? h - top : 0;
    };
    p.y += Math.max(room, -1.2);
    const nx = slope(p.x + 1, p.z),
      nz = slope(p.x, p.z + 1),
      L = len(nx, 1, nz);
    this.repel(nx / L, -1 / L, nz / L, 0.3);
    if (this.climb > 0) this.climb = Math.min(this.climb, Math.max(v.y, 0));
    if (this.lift > 0) this.lift = Math.min(this.lift, Math.max(v.y, 0));
  }
  /** The volcano: its flanks, the inside of its crater, and the stones round its door. */
  private mountain() {
    const { peak } = this.world,
      p = this.pos;
    if (!peak.has(p.x, p.y, p.z)) return;
    const room = peak.gap(p.x, p.y, p.z);
    if (room >= 1.8) return;
    const n = peak.normal(p.x, p.y, p.z, _v3);
    p.addScaledVector(n, Math.min(1.8 - room, 2.4));
    this.repel(n.x, n.y, n.z, 0.3);
    if (n.y < 0 && this.lift > 0) this.lift = Math.min(this.lift, Math.max(this.vel.y, 0));
  }
  /** A great ring is solid stone all the way round, apart from its broken crown. */
  sunGate() {
    const p = this.pos;
    for (const h of this.world.hoops) {
      const x = p.x - h.x,
        z = p.z - h.z,
        dz = x * h.nx + z * h.nz,
        deep = GATE.depth * h.size - Math.abs(dz);
      if (deep <= 0) continue;
      const dx = x * h.nz - z * h.nx,
        dy = p.y - h.y,
        r = len(dx, dy) || 1,
        off = r - GATE.R * h.size,
        thick = GATE.half * h.size - Math.abs(off);
      if (thick <= 0 || (dy > 0 && Math.abs(dx) < dy * GATE.crown)) continue;
      if (deep < thick) {
        const n = Math.sign(dz) || 1;
        p.x += h.nx * n * deep;
        p.z += h.nz * n * deep;
        this.repel(h.nx * n, 0, h.nz * n, 0.3);
      } else {
        const n = Math.sign(off) || 1,
          side = (dx / r) * n,
          up = (dy / r) * n;
        p.x += side * h.nz * thick;
        p.z -= side * h.nx * thick;
        p.y += up * thick;
        this.repel(side * h.nz, up, -side * h.nx, 0.3);
      }
    }
  }
  /** Contact with something solid; the normal points away from it. Under 45 degrees the hull slides along and scrapes, steeper is a real crash. */
  repel(nx: number, ny: number, nz: number, k: number) {
    const v = this.vel,
      vn = v.x * nx + v.y * ny + v.z * nz;
    if (vn >= 0) return;
    const speed = v.length();
    if (speed > GLANCE.minSpeed && -vn / speed < Math.sin((GLANCE.angle * Math.PI) / 180)) {
      const tx = v.x - vn * nx,
        ty = v.y - vn * ny,
        tz = v.z - vn * nz,
        q = (speed * GLANCE.keep) / (len(tx, ty, tz) || 1);
      v.set(tx * q + nx * 0.9, ty * q + ny * 0.9, tz * q + nz * 0.9); // all the speed goes into the slide
      this.scrape = 1;
      this.onScrape(nx, nz, clamp(speed / 60, 0.2, 1), clamp((-vn / speed) * 1.6, 0.15, 1));
      return;
    }
    v.x -= 1.45 * vn * nx;
    v.y -= 1.45 * vn * ny;
    v.z -= 1.45 * vn * nz;
    if (vn < -10) this.damage(clamp((-vn - 8) * k, 3, 8), nx, nz);
  }

  /** Where to draw the hull: the last physics tick plus the unspent slice of time. */
  settle() {
    this.view.copy(this.pos).addScaledVector(this.vel, this.ahead);
    this.dipAt = this.dip + this.dipV * this.ahead;
    this.viewYaw = this.yaw + this.yawRate * this.ahead + (this.stand?.yaw ?? 0);
  }
  /** Visual pose, thrusters, trail. dt = sim time, so hitstop freezes it too. */
  pose(dt: number) {
    const co = Math.cos(this.over),
      lat = clamp(this.yawRate * co, -2.6, 2.6) * clamp(this.fwd / 40, 0.15, 1.4),
      heel = this.st.trait === 'flywheel', // the Halo leans with how fast it swings, not with the stick, so it is never jerked over
      slide = clamp(this.side / this.st.cruise, -1.4, 1.4);
    this.roll = damp(
      this.roll,
      lat * 0.19 + (this.banks ? this.steer * PLANE.ships[this.kind].bank : heel ? -slide * 0.34 : this.steer * (this.st.trait === 'stoop' ? FLIGHT.roll : 0.26)) + (this.drift ? Math.sign(this.steer) * 0.12 : 0),
      8,
      dt,
    );
    // the nose goes past the view, the way it is being turned and a little for as long as it climbs or dives. The view tips with
    // it, so a hull that only followed would seem to tip the other way
    if (dt) this.nod = damp(this.nod, ((this.nose - this.nodded) * co) / dt, 10, dt);
    this.nodded = this.nose;
    const nodding = Math.abs(this.nod);
    // thrust throws the nose about too, and turning the view makes thrust: that must not hide which way it is going
    this.squat = damp(this.squat, (clamp(this.accel * 0.0062, -0.24, 0.22) + this.slope * 0.6) * (1 - smooth(0.05, 0.4, nodding)) * (1 - 0.6 * Math.abs(Math.sin(this.nose))), 9 + Math.min(9, nodding * 12), dt);
    this.pitch = this.nose + FLIGHT.lead * Math.tanh(this.nod * FLIGHT.leadBy) + FLIGHT.poise * Math.sin(this.nose) + this.squat;
    this.boostVis = damp(this.boostVis, this.boosting ? 1 + (this.haste - 1) * 0.8 : this.burst > 0 ? 0.8 + this.burstPow * 0.5 : 0, 9, dt);
    this.driftVis = damp(this.driftVis, this.drift ? 1 : 0, 8, dt);
    this.recoil = damp(this.recoil, 0, 16, dt);
    this.edge = damp(this.edge, this.edgeTo, 11, dt);
    this.flash = damp(this.flash, 0, 9, dt);
    this.scald = damp(this.scald, 0, 1.5, dt);
    this.wet = damp(this.wet, 0, 1.1, dt);
    this.paint.roughness = 1 - this.wet * 0.6; // wet paint shines
    this.settle();
    this.root.position.copy(this.view);
    const by = this.weave,
      own = by ? 1 - by.mix : 1;
    this.root.rotation.set(
      this.pitch * own + (by?.nose ?? 0) + Math.sin(TIME.value * 1.3) * 0.012 + this.recoil * 0.02,
      this.viewYaw +
        (by?.yaw ?? 0) + (heel ? -slide * FLIGHT.heel : this.driftVis * Math.sign(this.steer) * 0.1) + (this.slingT > 0 ? TAU * smooth(0, 1, 1 - this.slingT / CFG.slingTime) : 0),
      (by?.turn ?? 0) +
        (this.roll + this.edge * 1.35) * own +
        Math.sin(TIME.value * 1.7) * 0.015 +
        (this.rollT > 0 ? this.rollDir * TAU * smooth(0, 1, 1 - this.rollT / CFG.rollTime) : 0),
    );
    if (this.over) {
      // upside down, whatever the hull does of its own is still up and to the side as seen from behind it
      const r = this.root.rotation,
        up = this.nose * own,
        way = this.viewYaw + (r.y - this.viewYaw) * co;
      _tip.set(r.x - up, 0, r.z);
      _set.setFromEuler(_tip);
      this.root.quaternion.setFromEuler(_tip.set(up, way, this.over)).multiply(_set);
    }
    if (this.world.deep?.on) this.root.quaternion.premultiply(this.world.deep.orbit.tilt);
    if (this.thrown || this.whirl) this.tumble(dt);
    this.rocked = damp(this.rocked, 0, 3, dt);
    if (this.rocked > 0.01) this.root.rotateZ(Math.sin(this.rocked * 15) * 0.42 * this.rocked);
    this.root.scale.setScalar(1 + 0.2 * smooth(0.55, 1, this.rocked));
    this.stand?.lean(this.root.quaternion);
    this.bubble.mesh.position.copy(this.view);
    if (this.parryT <= 0 && this.bubble.up) this.bubble.drop();
    this.bubble.update(dt);
    const ph = clamp(this.phaseT / 0.14, 0, 1);
    this.plate.visible = this.plated && !this.dead;
    this.plate.scale.setScalar(0.4 + 0.6 * this.plateBig);
    this.plate.material.opacity = 0.3 + 0.12 * Math.sin(TIME.value * 30) + this.flash * 0.6;
    this.decoyU.uA.value = damp(this.decoyU.uA.value, this.lureT > 0 ? 1.3 : 0, 9, dt);
    // a hit flashes the hull white; a burn leaves it glowing orange and it cools slowly, through red
    const hot = this.scald > 0.02 && this.scald * 1.5 > Math.max(this.flash * 0.9, ph * 0.55);
    if (hot) this.paint.emissive.setRGB(1, 0.16 + this.scald * 0.3, 0.02);
    else this.paint.emissive.setRGB(1 - ph * 0.45, 1 - ph * 0.75, 1);
    this.paint.emissiveIntensity = Math.max(this.flash * 0.9, ph * 0.55, this.scald * 1.5);
    const wet = this.soaked;
    wet.k = damp(wet.k, 0, 2, dt);
    if (wet.k > 0.01 && wet.k > this.paint.emissiveIntensity) {
      this.paint.emissive.copy(wet.hue);
      this.paint.emissiveIntensity = wet.k;
    }
    const pw = clamp(this.speed / this.st.cruise, 0, 1);
    // colour story: the ship's own aether at cruise, white-gold as drift charge fills, coral-gold on burst
    const h = this.burst > 0 ? 1 : this.charge,
      [gr, gg, gb] = this.st.glow,
      r = lerp(gr, 3.2, h),
      g = lerp(gg, 1.75, h),
      b = lerp(gb, 0.5, h),
      live = this.sleep?.on ?? 1,
      k = (0.55 + pw * 0.35 + this.boostVis * 0.55) * live,
      rest = 0.02 + 0.08 * Math.min(1, live);
    this.glow.color.setRGB(r * k * 0.72 + rest, g * k * 0.72 + rest, b * k * 0.72 + rest);
    const [cr, cg, cb] = this.st.cast ?? [r, g, b];
    patinaGlow(this.paint).setRGB(cr * k * 0.72 + rest, cg * k * 0.72 + rest, cb * k * 0.72 + rest).multiplyScalar(1.8); // the glowing strips light the hull around them
    patinaGlow(this.brass).copy(patinaGlow(this.paint));
    for (const p of this.pods) {
      p.grp.rotation.set(-this.accel * 0.004 - this.boostVis * 0.05, this.steer * 0.42, 0);
      p.fm.uniforms.uL.value = (0.9 + pw * 1.8 + this.boostVis * 3 + this.driftVis * 0.7) * live;
      // it burns in the hull's own colours, and a full drift charge or a burst only makes it brighter
      p.fm.uniforms.uC.value.copy(this.hues[0]).multiplyScalar(k * (1.5 + h * 0.7));
      p.fm.uniforms.uE.value.copy(this.hues[1]).multiplyScalar(k * (1.5 + h * 0.7));
    }
    const lit = this.lit[0];
    this.lamp.color.copy(lit).multiplyScalar(1 / 3);
    if (this.st.cast) this.lamp.color.setRGB(cr, cg, cb).multiplyScalar(1 / Math.max(cr, cg, cb));
    if (this.unknown) this.lamp.color.setRGB(1, 0.86, 0.66); // its own light would tell which ship it is
    this.lamp.intensity = (5 + pw * 3 + this.boostVis * 14) * live;
    this.lamp.position.set(0, -0.5, 4.6);
    if (this.sleep && this.sleep.bright > this.lamp.intensity) {
      this.lamp.color.copy(this.sleep.light);
      this.lamp.intensity = this.sleep.bright;
      this.lamp.position.set(0.5, 8, 5.5);
    }
    const m = this.motion;
    m.t = TIME.value;
    m.dt = dt;
    m.pace = pw;
    m.boost = this.boostVis;
    m.steer = this.steer;
    m.drift = this.driftVis;
    m.turn = damp(m.turn, clamp(this.yawRate * co, -3, 3), 6, dt);
    m.rise = damp(m.rise, clamp(this.vel.y / 38, -1, 1), 5, dt);
    m.side = slide;
    m.push = damp(m.push, clamp(this.accel / 60, -1, 1), 6, dt);
    m.apart = this.loose = damp(this.loose, this.apart, this.apart < this.loose ? 26 : 9, dt); // it drifts apart and slams shut
    m.swirl = this.st.trick === 'swirl' && this.parryT > 0 ? damp(m.swirl, 1, 24, dt) : 0; // out in a burst, and back all at once
    m.flung = this.flung;
    m.brink = damp(m.brink, this.brink, 9, dt);
    m.shown = !!this.stand?.shown;
    this.body.flex(m);
    this.fittings.flex(m);
    const g0 = this.g;
    this.project();
    const pu = this.pool.material.uniforms;
    pu.uH.value = damp(pu.uH.value, clamp((this.view.y - g0 - 1.6) / 5, 0, 1), 12, dt);
    pu.uC.value.copy(lit).multiplyScalar((0.055 + this.boostVis * 0.13) * live);
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) this.vent[i].set(0, 0, 0.25).applyMatrix4(this.pods[i].grp.matrixWorld);
    this.muzzle[0].set(-this.gunAt[0], this.gunAt[1], this.gunAt[2]).applyMatrix4(this.root.matrixWorld);
    this.muzzle[1].set(this.gunAt[0], this.gunAt[1], this.gunAt[2]).applyMatrix4(this.root.matrixWorld);
    if (this.body.mouth) for (const q of this.muzzle) this.body.mouth.getWorldPosition(q);
    const fill = this.boost / this.st.cell,
      au = this.arcU;
    au.uFill.value = damp(au.uFill.value, fill, 14, dt);
    this.burst > 0 || this.charge > 0.95
      ? au.uC.value.setRGB(2.6, 1.6, 0.5)
      : au.uC.value.setRGB(gr, gg, gb).multiplyScalar((1.9 / Math.max(gr, gg, gb)) * (fill < 0.2 ? 0.75 + 0.55 * Math.sin(TIME.value * 14) : 1)); // it flickers when it is nearly out
    au.uShow.value = this.sleep && live < 1 ? 0 : 0.8 + this.boostVis * 0.5;
    this.tr = r;
    this.tg = g;
    this.tb = b;
    this.pw = pw;
  }
  /** Thrown about by something bigger. Once that lets go it comes round the right way up, and stays there. */
  private tumble(dt: number) {
    this.whirl = damp(this.whirl, this.thrown, this.thrown > this.whirl ? 3.5 : 2.2, dt);
    const { whirl: k } = this,
      pace = WHIRL.roll * k;
    this.wound += WHIRL.round * dt;
    if (this.thrown) this.spun += pace * dt;
    else {
      const end = Math.ceil(this.spun / TAU - 1e-3) * TAU;
      this.spun = Math.min(end, this.spun + Math.max(pace * 0.6, (end - this.spun) * 3, 0.4) * dt);
      if (k < 0.004 && end - this.spun < 0.01) {
        this.whirl = this.spun = 0;
        return;
      }
    }
    const { quaternion, position } = this.root,
      c = Math.cos(this.wound),
      s = Math.sin(this.wound);
    // round a line a little over the one it flies along, so that the low side of it is in the picture too
    position.add(_tumble.set(c * WHIRL.wide, (s * 0.8 + 0.85) * WHIRL.wide, 0).multiplyScalar(k).applyQuaternion(quaternion));
    // the nose leans out of the corkscrew and ahead round it
    quaternion.multiply(_thrown.setFromAxisAngle(_tumble.set(s * 0.9 + c * 0.45, -c * 0.9 + s * 0.45, 0).normalize(), WHIRL.lean * k));
    quaternion.multiply(_thrown.setFromAxisAngle(_tumble.set(0, 0, 1), this.spun));
  }
  /** The ribbons behind it, in the colours of the hull. A boost lays them wider and more solid, and Flow makes them brighter. */
  trail(dt: number, cam: THREE.Vector3) {
    const rich = +this.golden,
      solid = this.dead ? 0 : Math.min(0.92, smooth(6, 44, this.speed) * (0.5 + rich * 0.4) + this.boostVis * 0.4 + this.driftVis * 0.25),
      bright = 1.12 + rich * 0.16 + clamp((this.flow - 1) / 7, 0, 1) * 0.6 + this.boostVis * 0.15;
    for (let i = 0; i < 2; i++) this.trails[i].update(dt, this.vent[i], solid, bright, 1 + rich * 0.9 + this.boostVis * 0.5, cam);
    const a = TIME.value * 5.5;
    this.strandAt.set(Math.cos(a) * 1.5, 0.5 + Math.sin(a) * 1.1, 3.4).applyMatrix4(this.root.matrixWorld);
    this.strand.update(dt, this.strandAt, this.crowned ? solid : 0, bright, 1, cam);
  }
  /** Damage you can see: smoke from the vents below 30%, with sparks jumping off the hull. */
  distress(dt: number) {
    if (this.dead || this.hull > this.st.hull * 0.3) return;
    const bad = 1 - this.hull / (this.st.hull * 0.3);
    this.smoke += dt * (16 + bad * 22);
    while (this.smoke > 1) {
      this.smoke--;
      const v = this.vent[(Math.random() * 2) | 0],
        d = rand(0.05, 0.1);
      this.fx.puff(
        lerp(v.x, this.pos.x, rand(0.8)),
        v.y + rand(0.1, 0.5),
        lerp(v.z, this.pos.z, rand(0.8)),
        this.vel.x * 0.35 + rand(-1, 1),
        rand(2, 5),
        this.vel.z * 0.35 + rand(-1, 1),
        rand(0.5, 0.95),
        rand(0.22, 0.5),
        d,
        d * 0.9,
        d * 1.2,
      );
      if (Math.random() < 0.5)
        this.fx.spark(
          this.pos.x + rand(-1, 1),
          this.pos.y + 0.4,
          this.pos.z + rand(-1, 1),
          this.vel.x * 0.6 + rand(-9, 9),
          rand(3, 11),
          this.vel.z * 0.6 + rand(-9, 9),
          rand(0.2, 0.5),
          rand(0.05, 0.1),
          4,
          rand(1, 2.4),
          0.5,
          18,
          1,
        );
    }
  }
}

/* =====================================================================
   ENERGY SHIELD
   ===================================================================== */
/** A sentinel's shield, and the same once it fights for the Shadow. */
const SHELL: RGB = [1.9, 0.62, 0.22],
  TAKEN: RGB = [0.62, 0.36, 1.9];
export class EnergyShield {
  size: THREE.Vector3;
  head: number;
  up: boolean;
  pop: number;
  power: number;
  mesh: Prop;
  hits: Float32Array[];

  /** Every shield of one mesh density shares a single instanced draw. */
  static batch(scene: THREE.Scene, geo: THREE.BufferGeometry, max: number) {
    return new PropBatch(scene, geo, shieldMaterial(), max, {
      order: 3,
      data: { aTint: 4, aImp0: 4, aImp1: 4, aImp2: 4, aImp3: 4 },
    });
  }
  constructor(batch: PropBatch, color: RGB, sx: number, sy = sx) {
    this.size = new THREE.Vector3(sx, sy, sx);
    this.head = 0;
    this.up = true;
    this.pop = 0;
    this.power = 1;
    this.mesh = batch.add();
    this.mesh.data.aTint.set([...color, 1]);
    this.hits = [this.mesh.data.aImp0, this.mesh.data.aImp1, this.mesh.data.aImp2, this.mesh.data.aImp3];
    for (const h of this.hits) h.set([0, 1, 0, -99]);
    this.mesh.scale.copy(this.size);
  }
  /** The colour it has from now on. `aTint`'s last number belongs to its strength. */
  dye([r, g, b]: RGB) {
    const t = this.mesh.data.aTint;
    t[0] = r;
    t[1] = g;
    t[2] = b;
  }
  /** World-space impact point -> direction on the shell, so the flare stays glued to the hit even while the target moves. */
  hit(x: number, y: number, z: number) {
    const m = this.mesh.position,
      d = this.size;
    _v1.set((x - m.x) / d.x, (y - m.y) / d.y, (z - m.z) / d.z).normalize();
    const h = this.hits[this.head++ & 3];
    h[0] = _v1.x;
    h[1] = _v1.y;
    h[2] = _v1.z;
    h[3] = TIME.value;
  }
  raise() {
    this.up = true;
    this.pop = 0;
    this.power = 1;
    this.mesh.visible = true;
    for (const h of this.hits) h[3] = -99;
    this.update(0);
  }
  drop() {
    this.up = false;
    this.pop = 1;
  }
  hide() {
    this.up = false;
    this.pop = 0;
    this.mesh.visible = false;
  }
  update(dt: number) {
    if (!this.mesh.visible) return;
    if (!this.up) {
      this.pop -= dt * 3.4;
      if (this.pop <= 0) {
        this.mesh.visible = false;
        return;
      }
    }
    const q = this.up ? 0 : 1 - this.pop;
    this.mesh.scale.copy(this.size).multiplyScalar(1 + q * 0.75);
    this.mesh.data.aTint[3] = this.up ? this.power : 3.2 * this.pop * this.pop;
  }
}

/* =====================================================================
   CORRUPTION CRYSTALS
   ===================================================================== */
export class CrystalField {
  world: WorldBuilder;
  list: Crystal[];
  heal!: Float32Array;

  constructor(scene: THREE.Scene, world: WorldBuilder, fx: VFXPool, shields: PropBatch) {
    this.world = world;
    this.list = [];
    const { crown: g, crownM: shellM, stone: core, blade: sat, bladeM: satM } = crownOf();
    const beamG = new THREE.CylinderGeometry(0.6, 0.9, 250, 8, 1, true);
    beamG.translate(0, 35, 0);
    const beamM = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: TIME },
      vertexShader: `
        varying float vY;
        varying vec3 vN,vV;
        varying float vD;
        void main(){
          vY=abs(position.y)/160.;
          vec4 m=modelViewMatrix*instanceMatrix*vec4(position,1.);
          vN=normalize(normalMatrix*normal);
          vV=normalize(-m.xyz);
          vD=length(m.xyz);
          gl_Position=projectionMatrix*m;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying float vY,vD;
        varying vec3 vN,vV;
        void main(){
          float f=abs(dot(normalize(vN),normalize(vV)));
          float s=.75+.25*sin(vY*70.-uTime*5.);
          gl_FragColor=vec4(vec3(1.5,.22,.52)*pow(max(1.-vY,0.),2.2)*f*s*(.35+.65*smoothstep(8.,70.,vD))*exp(-vD*.0012),1.);
        }
      `,
    });
    const max = PLACED.crystals.length,
      shells = new PropBatch(scene, g, shellM, max, { shadow: true, data: { aState: 3 } }),
      cores = new PropBatch(scene, core, gemMaterial(), max, { tint: true }),
      beams = new PropBatch(scene, beamG, beamM, CANYON),
      guardsAll = PLACED.crystals.reduce((n, c) => n + c[2], 0),
      sats = new PropBatch(scene, sat, satM, guardsAll, { shadow: true });
    PLACED.crystals.forEach(([x, z, guards, roam, under, fly], i) => {
      const ground = fly ?? world.ground(x, z, under),
        grp = new THREE.Object3D();
      if (i < CANYON) beams.add(grp).position.y = 2; // those on the islands are tied to the Titan instead (tethers.ts)
      this.list.push({
        kind: 'crystal',
        i,
        grp,
        shell: shells.add(grp),
        core: cores.add(grp),
        sats: Array.from({ length: guards }, () => sats.add()),
        home: [x, z],
        base: ground,
        roam,
        pos: new THREE.Vector3(),
        alive: true,
        cracked: false,
        hold: 0,
        hit: 0,
        crack: 0,
        spin: 0,
        sh: 0,
        phase: i * 1.7,
        blight: fly === undefined,
        dormant: false,
        shield: i !== 0 && i !== CANYON ? new EnergyShield(shields, [1.35, 0.3, 0.95], 4.1, 5.6) : null,
      });
    });
    this.blight(scene);
    this.reset();
  }
  /** Corrupted ground around each fixed crystal, all in one mesh. Every patch heals on its own when its crystal breaks. */
  blight(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(),
      n = 7,
      seg = 40,
      p = [],
      uv = [],
      who = [],
      id = [];
    for (const c of this.list) {
      if (!c.blight) continue;
      const base = p.length / 3,
        [x, z] = c.home,
        // as far out as there is ground to spoil: on the small islands it stops at the edge
        wide = Array.from({ length: seg + 1 }, (_, j) => {
          const a = (j / seg) * TAU;
          let r = 9;
          while (r > 2 && this.world.ground(x + Math.cos(a) * r, z + Math.sin(a) * r, c.base + 6) < c.base - 5) r -= 0.5;
          return r;
        });
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= seg; j++) {
          const a = (j / seg) * TAU,
            r = (i / n) * wide[j],
            px = x + Math.cos(a) * r,
            pz = z + Math.sin(a) * r;
          p.push(px, this.world.ground(px, pz, c.base + 6) + 0.16, pz);
          uv.push((Math.cos(a) * i) / n, (Math.sin(a) * i) / n);
          who.push(c.i);
        }
      for (let i = 0; i < n; i++)
        for (let j = 0; j < seg; j++) {
          const a = base + i * (seg + 1) + j,
            b = a + seg + 1;
          id.push(a, a + 1, b, a + 1, b + 1, b);
        }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aWho', new THREE.Float32BufferAttribute(who, 1));
    g.setIndex(id);
    this.heal = new Float32Array(this.list.length).fill(1);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uHeal: { value: this.heal } },
        vertexShader: `
          uniform float uHeal[${this.list.length}];
          attribute float aWho;
          varying vec2 v;
          varying float uA;
          varying vec3 vW;
          void main(){
            v=uv;
            vW=(modelMatrix*vec4(position,1.)).xyz;
            uA=uHeal[int(aWho+.5)];
            gl_Position=uA<=-.6 ? vec4(2.,2.,2.,1.) : projectionMatrix*modelViewMatrix*vec4(position,1.); // healed patches fold away
          }
        `,
        fragmentShader: `
          ${GL_NOISE}
          ${GL_VOID}
          uniform float uTime;
          varying vec2 v;
          varying float uA;
          varying vec3 vW;
          void main(){
            float r=length(v), n=fbm(v*5.+3.);
            float m=smoothstep(uA, uA-.35, r+(n-.5)*.7);
            float cr=1.-smoothstep(0.,.05,abs(fbm(v*6.5+9.)-.5));
            // the ground has worn through to the void, and burns violet where it is still wearing away
            vec3 c=mix(voidSky(normalize(vW-cameraPosition), v*.8, uTime), vec3(2.2,.14,.55)*(.7+.3*sin(uTime*2.6-r*6.)), cr*pow(1.-r,1.5));
            c+=vec3(.75,.42,2.1)*smoothstep(.02,.4,m)*smoothstep(1.,.6,m);
            gl_FragColor=vec4(c, m*.95);
          }
        `,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 1;
    scene.add(m);
  }
  reset() {
    for (const c of this.list) {
      this.kill(c);
      c.dormant = true;
      this.heal[c.i] = 1;
    }
  }
  /** Brings up the crystals of one half of the run: 1 the canyon, 2 the islands and sky. */
  wake(half: 1 | 2) {
    for (const c of this.list) {
      if (c.i < CANYON !== (half === 1)) continue;
      c.dormant = false;
      c.alive = true;
      c.cracked = false;
      c.hold = 0;
      c.spin = 0;
      c.crack = 0;
      c.sh = c.shield ? CFG.crystalShield : 0;
      if (c.shield) c.shield.raise();
      c.hit = 0;
      c.grp.visible = true;
      for (const s of c.sats) s.visible = true;
    }
    this.update(0);
  }
  /** Takes away the ones a saved run had already broken, and heals the ground round them. */
  clear(which: readonly number[]) {
    for (const c of this.list) {
      if (!which.includes(c.i)) continue;
      this.kill(c);
      this.heal[c.i] = -0.6;
    }
  }
  /** The ones broken so far in one half of the run. */
  broken(half: 1 | 2) {
    return this.list.filter(c => c.i < CANYON === (half === 1) && !c.alive && !c.dormant).map(c => c.i);
  }
  get left() {
    let n = 0;
    for (const c of this.list) if (c.alive) n++;
    return n;
  }
  kill(c: Crystal) {
    c.alive = false;
    if (c.shield) c.shield.hide();
    c.grp.visible = false;
    for (const s of c.sats) s.visible = false;
  }
  update(dt: number) {
    const t = TIME.value;
    for (const c of this.list) {
      if (c.blight && !c.alive && !c.dormant) this.heal[c.i] = Math.max(-0.6, this.heal[c.i] - dt * 1.3);
      if (!c.alive) continue;
      const a = t * 0.5 + c.phase,
        x = c.home[0] + Math.cos(a) * c.roam,
        z = c.home[1] + Math.sin(a) * c.roam;
      c.pos.set(x, c.base + 4.6 + Math.sin(t * 1.3 + c.phase) * 0.35, z);
      c.grp.position.copy(c.pos);
      if (c.shield) {
        c.shield.mesh.position.copy(c.pos);
        c.shield.update(dt);
      }
      c.hit = damp(c.hit, 0, 11, dt);
      const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 3.1 + c.phase), 3),
        wound = c.cracked ? 1 : 0;
      c.hold = Math.max(0, c.hold - dt);
      c.crack = damp(c.crack, wound, 16, dt);
      c.spin += dt * (0.55 + wound * 9);
      c.shell.rotation.y = t * 0.55 + c.phase;
      c.core.rotation.set(wound * c.spin * 0.35, c.spin + c.phase, 0);
      const state = c.shell.data.aState;
      state[0] = beat * 0.1 + wound * 0.18 + c.hit * 0.3;
      state[1] = c.crack;
      state[2] = c.hit;
      const k = 1.0 + beat * 0.45 + wound * 0.7 + c.hit * 1.6;
      c.core.tint.setRGB(2.3 * k, 0.28 * k + c.hit * 1.4, 0.95 * k + c.hit * 1.4);
      c.core.scale.setScalar(0.86 + beat * 0.1 + c.crack * 0.34);
      c.shell.scale.setScalar(1 + c.hit * 0.07);
      for (let i = 0; i < c.sats.length; i++) {
        const q = t * 1.15 + (i / c.sats.length) * TAU + c.phase,
          s = c.sats[i];
        s.position.set(c.pos.x + Math.cos(q) * 7.4, c.pos.y - 1.3 + Math.sin(t * 2 + i * 2) * 0.5, c.pos.z + Math.sin(q) * 7.4);
        s.rotation.set(t * 1.4 + i, t * 2, 0);
      }
    }
  }
}
/* =====================================================================
   SENTINEL DRONES + PLASMA ORBS
   ===================================================================== */
/** One Sentinel Drone: patrols its crystal, then tracks, locks and fires with a full 1.2 s of warning. */
export class SentinelDrone {
  readonly kind = 'drone';
  i: number;
  home: number;
  orbit: Orbit;
  dir: number;
  pos: THREE.Vector3;
  aim: THREE.Vector3;
  eyeW: THREE.Vector3;
  cue: Cue | null;
  grp: THREE.Object3D;
  rotor: THREE.Object3D;
  hull: Prop;
  blades: Prop[];
  eye: Prop;
  lm: THREE.ShaderMaterial;
  laser: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  shield: EnergyShield;
  alive = false;
  hp = 0;
  sh = 0;
  hit = 0;
  t = 0;
  open = 0;
  ang = 0;
  locked = false;
  /** Whether nothing hides the ship from it, and seconds until it looks again. */
  view = false;
  glance = 0;
  state!: 'patrol' | 'charge';
  cool = 0;
  pan = 0;
  /** Seconds its own mind does nothing, and that it fights for the Shadow. */
  held = 0;
  turned = 0;
  /** Seconds it goes on fleeing, and which way. */
  scared = 0;
  private readonly away = new THREE.Vector3();

  constructor(scene: THREE.Scene, kit: DroneKit, home: number, i: number, orbit: Orbit) {
    this.i = i;
    this.home = home;
    this.orbit = orbit;
    this.dir = i % 2 ? 1 : -1;
    this.pos = new THREE.Vector3();
    this.aim = new THREE.Vector3();
    this.eyeW = new THREE.Vector3();
    this.cue = null;
    this.grp = new THREE.Object3D();
    this.rotor = new THREE.Object3D();
    this.grp.add(this.rotor);
    this.grp.scale.setScalar(1.2);
    this.hull = kit.hulls.add(this.grp);
    this.blades = Array.from({ length: 4 }, () => kit.blades.add(this.rotor));
    for (const b of this.blades) b.rotation.order = 'ZYX'; // turned round its place on the ring, then tipped open
    kit.voids.add(this.grp);
    this.eye = kit.eyes.add(this.grp);
    this.eye.position.z = 0.86;
    this.lm = sightlineMaterial();
    this.laser = new THREE.Mesh(kit.laserG, this.lm);
    this.laser.frustumCulled = false;
    this.laser.visible = false;
    this.laser.renderOrder = 2;
    scene.add(this.laser);
    this.shield = new EnergyShield(kit.shields, SHELL, 2.7);
  }
  /** What it circles: its crystal, but for the one at home. */
  private post: { readonly pos: THREE.Vector3 } | null = null;
  reset(crystal: { readonly pos: THREE.Vector3 }) {
    this.post = crystal;
    this.relax(1 + this.i * 0.35);
    this.alive = true;
    this.hp = CFG.droneHP;
    this.sh = CFG.droneShield;
    this.hit = 0;
    this.t = 0;
    this.open = this.held = this.turned = this.scared = 0;
    this.ang = this.i * 1.9;
    this.locked = false;
    this.grp.visible = true;
    this.shield.raise();
    this.pos.set(
      crystal.pos.x + Math.cos(this.ang) * this.orbit.R,
      crystal.pos.y + this.orbit.h,
      crystal.pos.z + Math.sin(this.ang) * this.orbit.R,
    );
  }
  relax(cool: number) {
    this.state = 'patrol';
    this.cool = cool;
    this.laser.visible = false;
    if (this.cue) {
      this.cue.stop();
      this.cue = null;
    }
  }
  fall() {
    this.alive = false;
    this.grp.visible = false;
    this.shield.hide();
    this.relax(9);
  }
  /** Something frightened it: for `t` seconds it flies off along `d`, and forgets what it was about to fire. */
  fright(t: number, d: THREE.Vector3) {
    this.scared = t;
    this.away.copy(d).setY(d.y * 0.4 + 0.12).normalize();
    if (this.state === 'charge') this.relax(1.2);
  }
  /** Its back to the ship, its blades folded, and away. It slows down before it turns round again. */
  private flee(dt: number, world: WorldBuilder) {
    this.scared -= dt;
    this.cool = Math.max(this.cool, 1);
    const go = CFG.fleePace * smooth(0, 0.8, this.scared) * dt,
      { x, y, z } = this.away;
    if (!world.solid(this.pos.x + x * (go + 3), this.pos.y + y * (go + 3), this.pos.z + z * (go + 3))) this.pos.addScaledVector(this.away, go);
    _m1.lookAt(_v2.copy(this.pos).add(this.away), this.pos, UP);
    this.grp.quaternion.slerp(_q1.setFromRotationMatrix(_m1), 1 - Math.exp(-9 * dt));
    this.grp.position.copy(this.pos);
    this.shield.mesh.position.copy(this.pos);
    this.hit = damp(this.hit, 0, 10, dt);
    this.rotor.rotation.z += dt * 16 * this.dir;
    this.eye.rotation.z = -this.rotor.rotation.z;
  }
  update(dt: number, skiff: PlayerSkiff | null, live: boolean, squad: SentinelSquad) {
    this.shield.update(dt);
    if (!this.alive) return;
    this.shield.dye(this.turned > 0 ? TAKEN : SHELL);
    if (this.held > 0) {
      // caught: it hangs where it is and shakes, and what it was about to fire is lost
      this.held -= dt;
      if (this.state === 'charge') this.relax(1.2);
      this.hit = damp(this.hit, 0, 10, dt);
      this.grp.position.copy(this.pos);
      if (this.turned > 0) {
        this.rotor.rotation.z += dt * 5 * this.dir;
        this.eye.rotation.z = -this.rotor.rotation.z;
        this.eye.tint.setRGB(1.2, 0.6, 3.2);
      } else this.grp.position.add(_v1.set(rand(-0.16, 0.16), rand(-0.16, 0.16), rand(-0.16, 0.16)));
      this.shield.mesh.position.copy(this.pos);
      return;
    }
    if (this.scared > 0) return this.flee(dt, squad.world);
    const c = this.post ?? squad.crystals.list[this.home],
      busy = this.state === 'charge';
    this.ang += dt * this.dir * (busy ? 0.12 : 0.42);
    const t = TIME.value,
      tx = c.pos.x + Math.cos(this.ang) * this.orbit.R,
      tz = c.pos.z + Math.sin(this.ang) * this.orbit.R,
      ty = c.pos.y + this.orbit.h + Math.sin(t * 1.4 + this.i * 2) * 0.6;
    this.pos.set(damp(this.pos.x, tx, 3, dt), damp(this.pos.y, ty, 3, dt), damp(this.pos.z, tz, 3, dt));
    this.hit = damp(this.hit, 0, 10, dt);
    const dist = skiff ? this.pos.distanceTo(skiff.mark) : 999;
    if ((this.glance -= dt) <= 0) {
      this.glance = CFG.glance;
      this.view = !!skiff && dist < CFG.droneRange * 1.5 && squad.world.spots(this.pos, skiff.mark);
    }
    const sees = live && skiff && !skiff.dead && dist < CFG.droneRange && this.view;
    this.cool -= dt;
    // face the skiff when it's near, otherwise look along the patrol
    if (busy) _v2.copy(this.aim);
    else if (sees) _v2.copy(skiff.mark);
    else _v2.set(this.pos.x - Math.sin(this.ang) * this.dir, this.pos.y, this.pos.z + Math.cos(this.ang) * this.dir);
    _m1.lookAt(_v2, this.pos, UP);
    _q1.setFromRotationMatrix(_m1);
    this.grp.quaternion.slerp(_q1, 1 - Math.exp(-(busy ? 14 : 5) * dt));
    this.grp.position.copy(this.pos);
    this.shield.mesh.position.copy(this.pos);
    this.shield.power = 1 + this.hit * 0.8;
    if (!busy) {
      if (sees && dist > 24 && this.cool <= 0 && squad.charging < CFG.maxCharging) {
        squad.charging++;
        this.state = 'charge';
        this.t = 0;
        this.locked = false;
        this.aim.copy(skiff.mark);
        this.pan = squad.panOf(this, skiff);
        this.cue = squad.audio.charge(clamp(1.15 - dist / 120, 0.25, 1) * 0.2, this.pan);
      }
    } else {
      this.t += dt;
      if (!live || !skiff || skiff.dead || !this.view) this.relax(1); // too far off, or behind rock
      else if (this.t < CFG.lockAt)
        this.aim.copy(skiff.mark); // tracking: the beam rides the hull
      else if (!this.locked) {
        this.locked = true;
        squad.intercept(this.eyeW, skiff, CFG.charge - CFG.lockAt, this.aim);
      } // locked: it commits, so turning now dodges
      if (this.state === 'charge' && this.t >= CFG.charge) {
        squad.fire(this, dist);
        this.relax(rand(2.1, 3.1));
        this.hit = 0.6;
      }
    }
    const k = this.state === 'charge' ? clamp(this.t / CFG.charge, 0, 1) : 0;
    this.open = damp(this.open, k, 12, dt);
    this.rotor.rotation.z += dt * (1.1 + this.open * 13) * this.dir;
    for (let i = 0; i < 4; i++) {
      const b = this.blades[i],
        a = (i * Math.PI) / 2,
        R = 1.25 + this.open * 0.55;
      b.position.set(Math.cos(a) * R, Math.sin(a) * R, -0.25 + this.open * 0.5);
      b.rotation.set(0, this.open * 0.55, a);
    }
    // pink while it only watches, heating to the colour of its shot as it aims
    const glow = 1.15 + Math.sin(t * 3 + this.i) * 0.15 + k * 1.3 + this.hit * 1.6;
    this.eye.tint.setRGB(2.3 * glow, lerp(0.28, 0.95, k) * glow, lerp(0.95, 0.22, k) * glow);
    this.eye.scale.setScalar(1 + k * 0.45);
    this.eye.rotation.z = -this.rotor.rotation.z;
    this.grp.updateMatrixWorld(true);
    this.eyeW.set(0, 0, 1.08).applyMatrix4(this.grp.matrixWorld);
    if (this.state === 'charge') {
      _v2.copy(this.aim).sub(this.eyeW);
      const L = _v2.length() + (this.locked ? 12 : 0),
        w = lerp(0.95, 0.055, smooth(0, 0.98, k)) + (this.locked ? 0.05 : 0);
      this.laser.visible = true;
      this.laser.position.copy(this.eyeW);
      this.laser.quaternion.setFromUnitVectors(_v1.set(0, 0, 1), _v2.normalize());
      this.laser.scale.set(w, w, L);
      this.lm.uniforms.uK.value = k;
      this.lm.uniforms.uLock.value = this.locked ? 1 : 0;
      this.lm.uniforms.uL.value = L;
      if (Math.random() < dt * 40 * k) {
        const a = rand(TAU),
          e = rand(-1, 1);
        squad.fx.spark(
          this.eyeW.x + Math.cos(a) * 3,
          this.eyeW.y + e * 3,
          this.eyeW.z + Math.sin(a) * 3,
          -Math.cos(a) * 11,
          -e * 11,
          -Math.sin(a) * 11,
          0.26,
          0.07,
          3.4,
          1.1,
          0.3,
          0,
          0,
        );
      }
    }
  }
}
/** The patrol: owns the drones, the shared orb pool, and who may aim when. */
const ORBS = 48;
const LOOKS = Object.keys(SHOTS) as ShotLook[];
/** Thrown back, every shot turns the same pale green: it is yours now. */
const RETURNED: RGB = [0.5, 2.8, 2.5];
const _oe = new THREE.Euler(),
  _oq = new THREE.Quaternion(),
  _om = new THREE.Matrix4(),
  _os = new THREE.Vector3();
const _ox = new THREE.Vector3(),
  _oy = new THREE.Vector3(),
  _oz = new THREE.Vector3();
export class SentinelSquad {
  world: WorldBuilder;
  crystals: CrystalField;
  fx: VFXPool;
  audio: AudioEngine;
  kills: number;
  deflects: number;
  list: SentinelDrone[];
  readonly orbs: ObjectPool<PlasmaOrb>;
  /** One batch for each kind of shot. They share the pool, so slot `i` is drawn in one of them and empty in the rest. */
  orbM: Record<ShotLook, THREE.InstancedMesh>;
  threat!: PlasmaOrb | null;
  charging = 0;
  constructor(
    scene: THREE.Scene,
    world: WorldBuilder,
    crystals: CrystalField,
    fx: VFXPool,
    audio: AudioEngine,
    shields: PropBatch,
  ) {
    this.world = world;
    this.crystals = crystals;
    this.fx = fx;
    this.audio = audio;
    this.kills = 0;
    this.deflects = 0;
    // the Titan's eye: a crystal pupil in a gold ring, under a small crown, with four horns that open as it takes aim
    const obs = patinaMaterial('obsidian', { envMapIntensity: 2 }, REGAL, null, 'prop');
    const body = carving(31),
      gilt = { gold: 1, jitter: 0.1 };
    // the ball itself is void, and trails off below in rags
    const dark = new GeoBatch(seeded(33), 0);
    dark.add(lump(1.04, 1.04, 1.04), M(0, 0, -0.12), 0);
    for (const k of [-1, 0, 1]) dark.add(rag(0.5, 3.3 - Math.abs(k) * 1.1, 41 + k), M(k * 0.4, -0.45, -0.25, Math.PI + 0.25, 0, k * 0.2), 0);
    body.add(new THREE.TorusGeometry(0.68, 0.17, 5, 12), M(0, 0, 0.72), 0xffffff, gilt);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      plate(body, [[-0.2, 0], [0.2, 0], [0, 0.55]], M(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.62, 0, 0, a - Math.PI / 2), { deep: 0.14, rim: 0.06, colour: REGALIA.lit });
    }
    crown(body, M(0, -0.55, -0.25, -0.18), 5, 1.5, 0.95);
    // the broken wheel behind it
    for (let i = 0; i < 3; i++) arc(body, 1.75, 0.3, 0.12, (i / 3) * TAU + 0.35, (i / 3) * TAU + 2.05, 0xffffff, { gold: 1, n: 8, mat: M(0, 0, -0.75) });
    const blade = carving(32);
    plate(
      blade,
      [[-0.2, -0.85], [0.2, -0.85], [0.4, 0.1], [0.24, 1.2], [0, 2], [-0.24, 1.2], [-0.4, 0.1]],
      new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)),
      { deep: 0.2, rim: 0.12, colour: REGALIA.plate, bend: v => void (v.z -= (v.y - 0.2) ** 2 * 0.24) },
    );
    const bg = body.build(),
      kg = blade.build();
    const eyeG = gem(0.95, 8, 3, 0).rotateX(Math.PI / 2).scale(0.5, 0.5, 0.5),
      laserG = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
    laserG.rotateX(Math.PI / 2);
    laserG.translate(0, 0, 0.5);
    const n = POSTS.length,
      kit = {
        hulls: new PropBatch(scene, carveGeometry(bg, 0.1), obs, n, { shadow: true }),
        blades: new PropBatch(scene, carveGeometry(kg, 0.05), obs, n * 4, { shadow: true }),
        voids: new PropBatch(scene, smoothed(dark), voidMaterial(), n),
        eyes: new PropBatch(scene, eyeG, gemMaterial(), n, { tint: true }),
        laserG,
        shields,
      };
    this.list = POSTS.map((home, i) => new SentinelDrone(scene, kit, home, i, this.perch(PLACED.crystals[home])));
    // plasma orbs: one instanced pool shared by enemy fire and deflected returns
    this.orbs = new ObjectPool<PlasmaOrb>(ORBS, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      life: 0,
      back: false,
      src: null,
      dst: null,
      near: 99,
      dmg: 0,
      t: 0,
      tti: 99,
      passed: false,
      sees: true,
      glance: 0,
      held: null,
      puff: 0,
      look: 'orb',
    }));
    this.orbM = {} as Record<ShotLook, THREE.InstancedMesh>;
    const skin = shotMaterial();
    for (const k of LOOKS) {
      const m = (this.orbM[k] = new THREE.InstancedMesh(SHOTS[k].geo(), SHOTS[k].mat?.() ?? skin, ORBS));
      tintsOf(m);
      m.instanceMatrix.array.fill(0);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 2;
      scene.add(m);
    }
  }
  /** Pick an orbit around the guarded crystal that never clips a ruin or the irons of a sealed portal. */
  perch([x, z, , , under, fly]: CrystalSpot) {
    const base = fly ?? this.world.ground(x, z, under),
      rings = PORTALS.slice(1).map(({ size }, i) => ({ ...facing(i + 1), size }));
    let best: [number, number] = [14, 6],
      bs = -1;
    for (let R = 11; R <= 19; R += 2)
      for (let h = 4; h <= 13; h += 1.5) {
        let gap = 6;
        for (let k = 0; k < 24; k++) {
          const px = x + Math.cos((k / 24) * TAU) * R,
            pz = z + Math.sin((k / 24) * TAU) * R,
            y = base + 4.6 + h;
          for (const c of this.world.colliders)
            if (y - 2.4 < c.top && y + 2.4 > c.low) gap = Math.min(gap, len(c.x - px, c.z - pz) - c.r - 2.4);
          for (const r of rings) {
            const dx = px - r.x,
              dz = pz - r.z;
            if (Math.abs(dx * r.nz - dz * r.nx) < GATE.R * 1.5 * r.size) gap = Math.min(gap, Math.abs(dx * r.nx + dz * r.nz) - 6.6 * r.size - 2.4);
          }
          gap = Math.min(gap, y - this.world.ground(px, pz, y) - 3, this.world.roof(px, pz, y - 2) - y - 3);
        }
        const q = Math.min(gap, 2) - h * 0.12 - Math.abs(R - 14) * 0.05;
        if (q > bs || bs === -1) {
          bs = q;
          best = [R, h];
        }
      }
    return { R: best[0], h: best[1] };
  }
  get alive() {
    let n = 0;
    for (const d of this.list) if (d.alive) n++;
    return n;
  }
  reset() {
    this.kills = this.deflects = 0;
    this.threat = null;
    this.orbs.clear();
    for (const d of this.list) d.fall();
    this.update(0, null, false);
    this.draw();
  }
  /** Posts a drone at every crystal that has just come up. */
  wake() {
    for (const d of this.list) {
      const c = this.crystals.list[d.home];
      if (c.alive && !d.alive) d.reset(c);
    }
  }
  kill(d: SentinelDrone) {
    d.fall();
    this.kills++;
  }
  update(dt: number, skiff: PlayerSkiff | null, live: boolean) {
    this.charging = 0;
    for (const d of this.list) if (d.alive && d.state === 'charge') this.charging++;
    for (const d of this.list) d.update(dt, skiff, live, this);
  }
  panOf(d: SentinelDrone, s: PlayerSkiff) {
    const dx = d.pos.x - s.pos.x,
      dz = d.pos.z - s.pos.z,
      L = len(dx, dz) || 1;
    return clamp((dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw)) / L, -1, 1) * (Math.cos(s.over) < 0 ? -0.8 : 0.8);
  }
  launch(
    from: THREE.Vector3,
    aim: THREE.Vector3,
    src: SentinelDrone | Foe | BossPart | TitanNode | TitanCore | FoxMark | CaveSeal,
    dmg = CFG.orbDamage,
    look: ShotLook = 'orb',
  ) {
    const o = this.orbs.claim();
    o.look = look;
    o.p.copy(from);
    o.v.copy(aim).sub(from).setLength(CFG.orbSpeed);
    o.life = 3.2;
    o.dmg = dmg;
    o.back = false;
    o.src = src;
    o.dst = null;
    o.near = 999;
    o.passed = false;
    o.sees = true;
    o.glance = 0;
    o.held = null;
    o.t = 0;
    return o;
  }
  /** Where to shoot so a shot fired after `wait` seconds meets a target that keeps its course. */
  intercept(from: THREE.Vector3, skiff: PlayerSkiff, wait: number, out: THREE.Vector3) {
    let fly = from.distanceTo(skiff.mark) / CFG.orbSpeed;
    for (let k = 0; k < 6; k++) {
      out.copy(skiff.mark).addScaledVector(skiff.markV, fly + wait);
      fly = Math.min(out.distanceTo(from) / CFG.orbSpeed, 1.6);
    }
    out.y = clamp(out.y, this.world.ground(out.x, out.z, skiff.mark.y) + CFG.hover, this.world.lid);
    return out;
  }
  /** The Void Titan calls the survivors home: they burst without scoring. */
  dismiss() {
    for (const d of this.list)
      if (d.alive) {
        d.fall();
        this.fx.blast(d.pos.x, d.pos.y, d.pos.z, 0, 0);
      }
  }
  fire(d: SentinelDrone, dist: number) {
    const o = this.launch(d.eyeW, d.aim, d);
    this.audio.plasma(clamp(1.2 - dist / 120, 0.3, 1), d.pan);
    this.fx.flash(o.p.x, o.p.y, o.p.z, 5, 0.16, 2.6, 1, 0.3);
    this.fx.shock(o.p.x, o.p.y, o.p.z, 5, 0.25, 2.4, 0.8, 0.25, false);
  }
  deflect(o: PlasmaOrb, skiff: PlayerSkiff, at: Target | null = null) {
    o.back = true;
    o.life = 4;
    let t: Target | null = at?.alive ? at : o.src && o.src.alive ? o.src : null,
      b = 1e9;
    if (!t) {
      for (const q of this.list)
        if (q.alive) {
          const e = q.pos.distanceTo(skiff.pos);
          if (e < b) {
            b = e;
            t = q;
          }
        }
      for (const q of this.crystals.list)
        if (q.alive) {
          const e = q.pos.distanceTo(skiff.pos) * 1.4;
          if (e < b) {
            b = e;
            t = q;
          }
        }
    }
    o.dst = t;
    if (t) _v1.copy(t.pos).sub(o.p).normalize();
    else _v1.copy(o.v).normalize().negate();
    o.v.copy(_v1).multiplyScalar(125);
    this.deflects++;
  }
  /** One physics slice for every live orb. Calls back into the game for hits so scoring stays in one place. */
  step(dt: number, skiff: PlayerSkiff | null, game: GameManager) {
    this.threat = null;
    let soon = 1.25;
    for (const o of this.orbs.items) {
      if (o.life <= 0) continue;
      o.life -= dt;
      o.t += dt;
      if (o.held !== null) {
        // caught by the Needle: it whirls on the end of a line, drawn in or out to the line's length, until the lines let go
        if (skiff && !skiff.dead && skiff.slingT > 0) {
          o.life = 2;
          o.near = damp(o.near, CFG.slingLine + skiff.lineMore, 14, dt);
          game.whirl(o.held + skiff.slingA, o.near, o.p);
          continue;
        }
        o.held = null;
        if (!skiff || skiff.dead) {
          this.fizz(o);
          continue;
        }
        this.deflect(o, skiff, game.lock);
        game.slung(o);
        continue;
      }
      if (o.back) {
        if (o.dst && o.dst.alive) {
          _v1.copy(o.dst.pos).sub(o.p);
          const L = _v1.length();
          if (L < (o.dst.kind === 'core' ? o.dst.rad : o.dst.kind === 'part' || o.dst.kind === 'node' || o.dst.kind === 'fox' ? 6 : 3.4)) {
            o.life = 0;
            game.returnHit(o.dst, o);
            continue;
          }
          o.v.lerp(_v1.multiplyScalar(170 / L), 1 - Math.exp(-11 * dt));
        }
        o.p.addScaledVector(o.v, dt);
        continue;
      }
      if (skiff && !skiff.dead && !o.passed && o.t < 2.2) {
        // bends toward the hull while that is in sight, then commits for the last stretch so a late dodge still works
        if ((o.glance -= dt) <= 0) {
          o.glance = CFG.glance;
          o.sees = this.world.spots(o.p, skiff.mark);
        }
        _v1.copy(skiff.mark).sub(o.p);
        const D = _v1.length(),
          tt = Math.min(D / CFG.orbSpeed, 1.2);
        const u = skiff.markV,
          shut = ((o.v.x - u.x) * _v1.x + (o.v.y - u.y) * _v1.y + (o.v.z - u.z) * _v1.z) / (D || 1);
        if (o.sees && shut > 1 && D / shut > CFG.orbCommit) {
          _v1.addScaledVector(skiff.markV, tt);
          _v1.normalize();
          _v2.copy(o.v).normalize();
          const a = _v2.angleTo(_v1);
          if (a > 1e-3) {
            const pace = o.v.length();
            _v2.lerp(_v1, Math.min(1, (CFG.orbTurn * dt) / a)).normalize();
            o.v.copy(_v2).multiplyScalar(pace);
          }
        }
      }
      o.p.addScaledVector(o.v, dt);
      const floor = this.world.ground(o.p.x, o.p.z, o.p.y + 2);
      if (o.p.y < floor + 1.1) {
        if (o.passed || !o.sees || o.p.y < floor - 2.5) {
          this.fizz(o);
          continue;
        }
        o.p.y = floor + 1.1;
        if (o.v.y < 0) o.v.y *= 0.5;
      } // skims slopes
      let blocked = this.world.solid(o.p.x, o.p.y, o.p.z) || this.world.inGate(o.p.x, o.p.y, o.p.z);
      for (const c of this.world.colliders) {
        const dx = o.p.x - c.x,
          dz = o.p.z - c.z;
        if (o.p.y < c.top && o.p.y > c.low && dx * dx + dz * dz < c.r * c.r) {
          blocked = true;
          break;
        }
      }
      if (blocked) {
        this.fizz(o);
        continue;
      }
      if (!skiff || skiff.dead) continue;
      _v1.copy(o.p).sub(skiff.pos);
      const D = _v1.length(),
        close = -((o.v.x - skiff.vel.x) * _v1.x + (o.v.y - skiff.vel.y) * _v1.y + (o.v.z - skiff.vel.z) * _v1.z) / (D || 1);
      if (skiff.lureT > 0 && o.p.distanceToSquared(skiff.lure) < game.ways.shades.draws) {
        game.ways.shades.fooled(o.src);
        this.fizz(o); // spent itself on the decoy
        if (skiff.lureT > CFG.decoy) skiff.lureT -= 1; // which wears a lasting one out
        continue;
      }
      if (skiff.parryT > 0 && (D < skiff.parry || o.p.distanceTo(skiff.guard) < skiff.parry)) {
        if (skiff.slingT > 0) {
          o.held = game.whirlAngle(o.p) - skiff.slingA;
          o.near = D;
        } else this.deflect(o, skiff);
        game.parried(o);
        continue;
      }
      if (D < lerp(1.9, CFG.slim, skiff.apart) && !(skiff.safe > 0)) {
        o.life = 0;
        game.orbHit(o);
        continue;
      } // phased skiffs let it pass
      if (D < o.near) o.near = D;
      else if (o.near < 6.5 && !o.passed) {
        o.passed = true;
        if (o.near < 2.4 && skiff.apart > 0.3) game.slipped(o); // it went between the pieces
        game.closeCall(o);
      }
      const miss =
          close > 1
            ? Math.sqrt(
                Math.max(0, D * D - ((close * D) / len(o.v.x - skiff.vel.x, o.v.y - skiff.vel.y, o.v.z - skiff.vel.z)) ** 2),
              )
            : 99,
        tti = close > 1 ? D / close : 99;
      if (tti < soon && miss < 9) {
        soon = tti;
        this.threat = o;
        o.tti = tti;
      }
    }
  }
  fizz(o: PlasmaOrb) {
    o.life = 0;
    const [r, g, b] = SHOTS[o.look].tint;
    this.fx.hit(o.p.x, o.p.y, o.p.z, 0, 0, r, g, b);
    spend(this.fx, o.look, o.p, r, g, b);
    this.fx.shock(o.p.x, o.p.y, o.p.z, 4, 0.25, r * 0.6, g * 0.6, b * 0.6, false);
  }
  /** The lines of light behind them, drawn with everything else that is a line. */
  trails(r: Ribbons) {
    for (const o of this.orbs.items) if (o.life > 0) trail(r, o.look, o.p, o.v, o.t, o.back ? RETURNED : SHOTS[o.look].tint);
  }
  draw(dt = 0) {
    const live: Partial<Record<ShotLook, number>> = {};
    for (const k of LOOKS) this.orbM[k].instanceMatrix.array.fill(0);
    for (let i = 0; i < this.orbs.size; i++) {
      const o = this.orbs.items[i],
        j = i * 16;
      if (o.life <= 0) {
        o.passed = false;
        continue;
      }
      const L = SHOTS[o.look],
        mesh = this.orbM[o.look],
        c = mesh.instanceColor!.array,
        grow = (o.back ? 0.8 : 1) * Math.min(1, o.t * 9) * (o.look === 'disc' ? 1 + 0.16 * Math.sin(o.t * 14) : 1);
      live[o.look] = 1;
      if (L.move === 'tumble') _oq.setFromEuler(_oe.set(o.t * L.spin, o.t * L.spin * 0.77, 0));
      else {
        // nose along its path, then a roll about it
        _oz.copy(o.v).normalize();
        _ox.set(_oz.z, 0, -_oz.x);
        if (_ox.lengthSq() < 1e-6) _ox.set(1, 0, 0);
        _ox.normalize();
        _oy.crossVectors(_oz, _ox);
        _oq.setFromRotationMatrix(_om.makeBasis(_ox, _oy, _oz));
        if (L.spin) _oq.multiply(_q1.setFromAxisAngle(_os.set(0, 0, 1), o.t * L.spin));
      }
      _om.compose(o.p, _oq, _os.set(L.size[0] * grow, L.size[1] * grow, L.size[2] * grow)).toArray(mesh.instanceMatrix.array, j);
      const dim = 1 - ECL.value * 0.42,
        tint = o.back ? RETURNED : L.tint,
        r = (c[i * 3] = tint[0] * dim),
        g = (c[i * 3 + 1] = tint[1] * dim),
        b = (c[i * 3 + 2] = tint[2] * dim);
      o.puff = o.puff + dt * L.rate;
      while (o.puff > 1) {
        o.puff--;
        shed(this.fx, o.look, o.p, o.v, o.t, r, g, b);
      }
    }
    for (const k of LOOKS) {
      const m = this.orbM[k];
      m.visible = !!live[k];
      m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
    }
  }
}
