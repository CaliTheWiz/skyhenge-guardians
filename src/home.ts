/* SKYHENGE GUARDIANS / home.ts
   Skyhenge once it has been won back: the ships you own on their stands, gongs to practise on, and a stone doorway to each
   world. It stands on the same islands a run is flown over, and is only there while you are home. The rules live in
   GameManager. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { CHASSIS_CONFIGS, CHASSIS_IDS, TAU, clamp, damp, lerp, rand, seeded } from './config';
import { patinaMaterial } from './patina';
import { LEVELS } from './progress';
import { carved } from './runes';
import { GL_NOISE, TIME, lensFade } from './textures';
import { GL_VOID } from './titan';
import { GeoBatch, M, PropBatch, box, cyl } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Progress } from './progress';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { ChassisId, Collider, Gong, Hull, HullMotion, Skin } from './types';

/** Where you come in: high over the southern island, clear of its trees, looking across at the doorways. */
export const PORCH = { x: -2, y: 24, z: 175, pitch: -0.17 } as const;
/** The stands float in a wide arc over the gap between the islands, in view as you come in, with the way out open between them: x, y, z. */
const STANDS: readonly (readonly [x: number, y: number, z: number])[] = [
  [-14, 9, 116],
  [14, 9, 116],
  [-27, 13, 121],
  [27, 13, 121],
  [-40, 17, 130],
  [40, 17, 130],
  [-47, 25, 108],
];
/** The forge floats in the middle of the arc of stands, in view as you come in, but lower than the way out, which passes
    over it, so nobody ends up in it by accident. */
const FORGE = { x: 0, y: -1, z: 107, size: 0.75, reach: 5.6, clear: 14 } as const;
type DoorId = 'skyhenge' | 'icehenge' | 'end' | null;
/** The doorways, one to an island: what each leads to, which island (its number in ISLANDS), where on it from the middle, and its
    size, since the far ones are looked at from further off. The ones with no name are worlds still to be made. The highest
    island has the last. */
const DOORS: readonly { id: DoorId; isle: number; x: number; z: number; size: number }[] = [
  { id: 'skyhenge', isle: 0, x: -18, z: 58, size: 1 },
  { id: 'icehenge', isle: 5, x: -31, z: 14, size: 1.5 },
  { id: null, isle: 2, x: 32, z: 5, size: 1.5 },
  { id: null, isle: 3, x: -30, z: 0, size: 1.5 },
  { id: null, isle: 4, x: 13, z: 31, size: 1.5 },
  { id: null, isle: 6, x: 21, z: 30, size: 1.5 },
  { id: 'end', isle: 13, x: 11, z: 18, size: 1.6 },
];
/** How many worlds there are to win before the last doorway. */
const WORLDS = 6;
/** A doorway: half its opening, the height of it, and its posts, before its size. */
const DOOR = { half: 6.5, tall: 15, post: 2 };
/** x, y, z, how far it slides either way and up and down, its size, and how many plain shots it takes. */
const GONGS: readonly (readonly [x: number, y: number, z: number, sway: number, bob: number, size: number, hp: number])[] = [
  [-30, 9, 90, 0, 0, 1, 3],
  [-42, 18, 84, 0, 0, 1, 3],
  [-27, 22, 78, 0, 0, 1, 3],
  // two that move
  [0, 30, 84, 20, 0, 1, 3],
  [23, 13, 80, 0, 9, 1, 3],
  // three close together, and a great one: what a bomb is for
  [37, 8, 92, 0, 0, 0.8, 5],
  [42, 12, 90, 0, 0, 0.8, 5],
  [36, 14, 88, 0, 0, 0.8, 5],
  [58, 16, 74, 0, 0, 2.1, 24],
];
const BACK = 5, // seconds until a broken gong is whole again
  REACH = 5.2, // how near a ship on its stand you fly to take it
  STONE = 0xb4a596,
  GOLD = 0xe0a356,
  WHITE = new THREE.Color(1, 1, 1);

/** What the line at the top of the screen should say: about the ship or the doorway you are near, or nothing. */
export type HomeSign = { ship: ChassisId } | { door: DoorId; open: boolean } | { forge: true } | null;
interface Stand {
  readonly ship: ChassisId;
  readonly at: THREE.Vector3;
  readonly seat: THREE.Group;
  readonly rim: Prop;
  readonly mats: { gem: THREE.MeshStandardMaterial; film: THREE.MeshStandardMaterial; glow: THREE.MeshBasicMaterial };
  /** The ship standing here, and the materials to give it back when it leaves. */
  hull: Hull | null;
  worn: [THREE.Mesh, THREE.Material][];
}
interface Door {
  readonly id: DoorId;
  readonly size: number;
  readonly at: THREE.Vector3;
  readonly nx: number;
  readonly nz: number;
  readonly pane: Prop;
  open: boolean;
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

/** What is behind each doorway, painted in the opening: x is which world. */
const paneMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME },
    vertexShader: /* glsl */ `
      attribute vec2 aDoor;
      varying vec2 vP, vD;
      varying vec3 vE;
      void main(){
        vP = position.xy;
        vD = aDoor;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        mat3 r = mat3(modelMatrix * instanceMatrix);
        vE = (w.xyz - cameraPosition) * r; // the way you look through it, in the doorway's own axes
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      ${GL_VOID}
      uniform float uTime;
      varying vec2 vP, vD;
      varying vec3 vE;
      // an island: flat on top, a ragged root below
      float isle(vec2 p, vec2 c, float r){
        vec2 q = (p - c) / r;
        float root = (1. - abs(q.x)) * (.75 + .5 * vn(vec2(q.x * 5. + c.x, 1.)));
        return step(q.y, .12 * (1. - q.x * q.x)) * step(-root, q.y) * step(abs(q.x), 1.);
      }
      vec3 sky(vec2 p){
        vec3 c = mix(vec3(1.5, .78, .34), vec3(.5, .34, .86), smoothstep(-.2, 1.1, p.y));
        c += vec3(2.4, 1.5, .6) * smoothstep(.17, .15, length(p - vec2(.34, .52))) + vec3(1., .5, .2) * exp(-3. * length(p - vec2(.34, .52)));
        c = mix(c, vec3(.52, .3, .46), isle(p, vec2(-.75, .86), .26));
        c = mix(c, vec3(.34, .19, .34), isle(p, vec2(.62, .95), .2));
        c = mix(c, vec3(.26, .15, .24), isle(p, vec2(-.1, .36), .5));
        // the henge on it: two stones and a lintel, with light between them
        vec2 q = p - vec2(-.1, .42);
        float stones = step(abs(abs(q.x) - .13), .035) * step(0., q.y) * step(q.y, .26) + step(abs(q.x), .2) * step(abs(q.y - .28), .03);
        c = mix(c, vec3(.2, .11, .2), min(stones, 1.));
        c += vec3(.3, 1.5, 1.3) * step(abs(q.x), .095) * step(0., q.y) * step(q.y, .25) * .7;
        float sea = fbm(vec2(p.x * 2.6 + uTime * .05, p.y * 7.));
        return mix(c, mix(vec3(.8, .5, .82), vec3(1.5, 1.05, .95), sea), smoothstep(.2, -.12, p.y - (sea - .5) * .3));
      }
      vec3 ice(vec2 p){
        vec3 c = mix(vec3(.1, .34, .5), vec3(.02, .05, .16), smoothstep(-.1, 1.3, p.y));
        for (int i = 0; i < 3; i++) {
          float f = float(i), y = .84 + f * .2 + .16 * sin(p.x * 2.2 + f * 2. + uTime * .16) + .09 * vn(vec2(p.x * 3. + uTime * .2, f));
          c += mix(vec3(.1, 1.1, .7), vec3(.5, .35, 1.2), f * .5) * exp(-max(p.y - y, 0.) * 5.) * smoothstep(-.02, .03, p.y - y) * (.35 + .65 * vn(vec2(p.x * 16., f + uTime * .4))) * .6;
        }
        for (int i = 0; i < 3; i++) {
          float f = float(i), x = p.x * (2.4 - f * .5) + f * 3.7, k = floor(x), u = fract(x) - .5, h = .62 - f * .2 + .4 * h21(vec2(k, f));
          float peak = h - abs(u) * (1.5 + h21(vec2(k, f + 9.)));
          c = mix(c, mix(vec3(.1, .26, .4), vec3(.55, .85, 1.), step(u, .02) * .8) * (1. - f * .2), step(p.y, peak));
        }
        vec2 s = vec2(p.x * 13. + sin(p.y * 4.) * .4, p.y * 13. + uTime * 1.6);
        return c + .8 * step(.955, h21(floor(s))) * smoothstep(.3, .1, length(fract(s) - .5));
      }
      void main(){
        vec2 u = vec2(vP.x / ${DOOR.half.toFixed(1)}, vP.y / ${DOOR.tall.toFixed(1)}); // -1 to 1 across, 0 to 1 up
        vec2 far = vE.xy / max(abs(vE.z), 1.) * .55; // what is far off slides against the frame
        vec2 p = vec2(u.x * .9, u.y * 1.3 - .16) + vec2(far.x * sign(-vE.z), far.y);
        float edge = min(1. - abs(u.x), min(u.y, 1. - u.y) * 2.), near = exp(-edge * 9.);
        vec3 c;
        if (vD.x < .5) {
          c = sky(p) * .62 + vec3(1.5, .95, .35) * near * (.7 + .3 * sin(uTime * 1.8));
        } else if (vD.x < 1.5) {
          // frozen shut: the world shows through the ice
          vec2 g = u * vec2(3.2, 3.6), b = floor(g);
          float d1 = 9., d2 = 9.;
          for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
            vec2 o = b + vec2(i, j), q = o + .15 + .7 * vec2(h21(o), h21(o + 7.7)) - g;
            float d = dot(q, q);
            if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d);
          }
          float seam = smoothstep(.09, .0, sqrt(d2) - sqrt(d1)), rime = smoothstep(.45, .95, fbm(u * 5.) + near * .8);
          c = mix(ice(p + (sqrt(d1) - .3) * .1) * .8, vec3(.5, .82, 1.), seam * .55 + rime * .5);
        } else if (vD.x > 2.5) {
          // the void itself, behind a wheel of stone bars. Its stars stay put as you move, so it looks like a way out
          c = voidSky(normalize(vE), vec2(0.), uTime);
          c += vec3(.45, .22, 1.1) * near * (.8 + .25 * sin(uTime * 1.3 + vP.y * .5));
          vec2 q = vP - vec2(0., 7.4);
          float r = length(q), a = atan(q.x, q.y), bar = r * abs(sin(a * 3.)) / 3.;
          float stone = max(max(smoothstep(.1, .0, abs(r - 4.9) - .42), smoothstep(.1, .0, r - 1.5)), smoothstep(.08, .0, bar - .34) * step(1.3, r));
          float lip = max(max(smoothstep(.16, .04, abs(abs(r - 4.9) - .4)), smoothstep(.16, .04, abs(r - 1.4))), smoothstep(.12, .03, abs(bar - .32)) * step(1.5, r) * step(.5, abs(r - 4.9)));
          c = mix(c, vec3(.27, .22, .3) * (.55 + .7 * fbm(vP * 1.4)), stone);
          c = mix(c, vec3(.75, .46, .18), lip * stone * .85);
        } else {
          // two leaves of dark stone, a ring cut across both, and a thread of gold where they will part
          float n = fbm(vP * 1.3), r = length(vP - vec2(0., 7.4)), ring = 0.;
          for (int i = 0; i < 3; i++) ring += smoothstep(.2, .08, abs(r - 1.7 - float(i) * 1.45));
          float notch = step(.5, fract(atan(vP.x, vP.y - 7.4) * 12. / 6.2832 + .25)) * step(3.35, r) * step(r, 4.4);
          float border = smoothstep(.16, .05, abs(min(${DOOR.half.toFixed(1)} - abs(vP.x), min(vP.y, ${DOOR.tall.toFixed(1)} - vP.y)) - .9)), part = smoothstep(.16, .0, abs(vP.x));
          c = mix(vec3(.13, .1, .17), vec3(.27, .22, .3), n) * (1. - .35 * notch) * (1. - .6 * part);
          c = mix(c, vec3(.5, .31, .12) * (.7 + .6 * n), max(min(ring, 1.), border) * .8);
          c += vec3(1., .55, .16) * smoothstep(.07, .0, abs(vP.x)) * (.55 + .35 * sin(uTime * 1.1 + vP.y * .4));
        }
        gl_FragColor = vec4(c, 1.);
      }
    `,
  });

export class Home {
  /** You are home. */
  on = false;
  readonly gongs: Hung[] = [];
  private readonly root = new THREE.Group();
  private readonly stands: Stand[] = [];
  private readonly doors: Door[] = [];
  private readonly gems: Prop[] = [];
  private readonly posts: Collider[] = [];
  /** The forge's three hanging tablets, and the marks on them that light as the ship is upgraded. */
  private readonly slabs: THREE.Group[] = [];
  private readonly steps: Prop[] = [];
  private readonly hearth = new THREE.Vector3(FORGE.x, FORGE.y + 4, FORGE.z);
  /** You have flown out of the forge since it last opened. */
  private away = true;
  private readonly still: HullMotion = { t: 0, dt: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0 };
  private flying: ChassisId = 'interceptor';

  constructor(
    scene: THREE.Scene,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly skiff: PlayerSkiff,
  ) {
    this.root.visible = false;
    scene.add(this.root);
    this.buildStands(scene);
    this.buildDoors(scene);
    this.buildGongs(scene);
    this.buildForge(scene);
  }

  /* ---------- building it ---------- */
  private stone(b: GeoBatch): [THREE.BufferGeometry, THREE.Material] {
    return [carveGeometry(b.build(), 0.3), patinaMaterial('stone', {}, { wear: 1, moss: 0.5, dirt: 1 }, lensFade, 'fade')];
  }
  private buildStands(scene: THREE.Scene) {
    const b = new GeoBatch(seeded(61));
    b.patina = true;
    b.add(cyl(4.5, 5, 0.9, 10), M(0, -0.2), STONE, { rough: 0.12, moss: 0.5 });
    b.add(cyl(3.9, 4.2, 0.4, 10), M(0, 0.4), STONE, { rough: 0.06 });
    b.add(cyl(4.62, 4.62, 0.16, 10), M(0, 0.2), GOLD, { gold: 1 });
    b.add(cyl(4.7, 3.1, 2.4, 9), M(0, -1.7), STONE, { rough: 0.5, moss: 0.4 }).add(cyl(3.1, 0.5, 3.6, 7), M(0.2, -4.6), STONE, { rough: 0.5, moss: 0.2 }); // the rock it was cut from
    const plinths = new PropBatch(scene, ...this.stone(b), STANDS.length, { shadow: true }),
      rims = new PropBatch(scene, new THREE.TorusGeometry(3.3, 0.09, 4, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), STANDS.length, { tint: true });
    STANDS.forEach(([x, y, z], i) => {
      const ship = CHASSIS_IDS[i],
        spot = new THREE.Group(),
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
      this.posts.push({ x, z, r: 4.6, low: y - 5, top: y + 0.8, nm: 0, mono: false });
      seat.position.y = 3.1;
      seat.scale.setScalar(1.25); // they are looked at from far off
      spot.add(seat);
      this.root.add(spot);
      plinths.add(spot);
      const rim = rims.add(spot);
      rim.position.y = 0.72;
      this.stands.push({
        ship,
        at: new THREE.Vector3(x, y + 3.1, z),
        seat,
        rim,
        mats: { gem, film, glow: new THREE.MeshBasicMaterial({ color: mine.clone().multiplyScalar(1.5) }) },
        hull: null,
        worn: [],
      });
    });
  }
  private buildDoors(scene: THREE.Scene) {
    // two standing stones and a lintel, the shape the place is named for
    const b = new GeoBatch(seeded(62)),
      { half, tall, post } = DOOR,
      wide = half + post;
    b.patina = true;
    for (const k of [-1, 1]) {
      for (let i = 0; i < 4; i++) b.add(box(post * 2 - i * 0.18, tall / 4 - 0.12, 4.2 - i * 0.2), M(k * wide, tall * (i + 0.5) * 0.25, 0, 0, 0, k * 0.012), STONE, { rough: 0.2, moss: 0.35 });
      b.add(box(post * 2.7, 6, 5.4), M(k * wide, -2.4), STONE, { rough: 0.3, moss: 0.6 });
      for (const y of [0.9, tall - 0.8]) b.add(box(post * 2.16, 0.42, 4.5), M(k * wide, y), GOLD, { gold: 1 });
      b.add(box(0.2, tall, 0.5), M(k * (half + 0.05), tall / 2), GOLD, { gold: 1 });
    }
    b.add(box(wide * 2 + post * 2.9, 3.1, 4.9), M(0, tall + 1.55), STONE, { rough: 0.22, moss: 0.5 });
    b.add(box(wide * 2 + post * 2.2, 1.1, 4), M(0, tall + 3.6), STONE, { rough: 0.2, moss: 0.7 });
    b.add(box(wide * 2 + post * 3, 0.3, 5.05), M(0, tall + 0.5), GOLD, { gold: 1 });
    const frames = new PropBatch(scene, ...this.stone(b), DOORS.length, { shadow: true }),
      panes = new PropBatch(scene, new THREE.PlaneGeometry(half * 2, tall).translate(0, tall / 2, 0), paneMaterial(), DOORS.length, { data: { aDoor: 2 } }),
      glow = new THREE.MeshBasicMaterial(),
      // each world's own mark over its door: a sun with eight rays, a snowflake
      sun = new GeoBatch(seeded(63)),
      flake = new GeoBatch(seeded(64));
    sun.add(new THREE.TorusGeometry(0.72, 0.14, 4, 20), null, 0xffffff);
    for (let i = 0; i < 8; i++) sun.add(box(0.16, 0.5, 0.16), M(0, 0, 0, 0, 0, (i / 8) * TAU).multiply(M(0, 1.2)), 0xffffff);
    for (let i = 0; i < 6; i++) {
      const arm = M(0, 0, 0, 0, 0, (i / 6) * TAU);
      flake.add(box(0.14, 1.4, 0.14), arm.clone().multiply(M(0, 0.72)), 0xffffff);
      for (const k of [-1, 1]) flake.add(box(0.12, 0.5, 0.12), arm.clone().multiply(M(k * 0.18, 0.95, 0, 0, 0, -k * 0.8)), 0xffffff);
    }
    const marks = { skyhenge: new PropBatch(scene, sun.build(), glow, 2, { tint: true }), icehenge: new PropBatch(scene, flake.build(), glow, 2, { tint: true }) },
      gems = new PropBatch(scene, new THREE.OctahedronGeometry(0.5), glow, WORLDS * 2, { tint: true });
    for (const { id, isle, x: dx, z: dz, size } of DOORS) {
      const isl = this.world.islands[isle],
        x = isl.x + dx,
        z = isl.z + dz,
        yaw = Math.atan2(-x, PORCH.z - z), // turned to face where you come in
        nx = Math.sin(yaw),
        nz = Math.cos(yaw),
        spot = new THREE.Group(),
        foot = [-wide, 0, wide].map(o => this.world.ground(x + nz * o * size, z - nx * o * size, isl.base + 40)),
        y = Math.max(...foot) - 0.2;
      spot.position.set(x, y, z);
      spot.rotation.y = yaw;
      spot.scale.setScalar(size);
      this.root.add(spot);
      frames.add(spot);
      const pane = panes.add(spot);
      pane.data.aDoor[0] = id === 'skyhenge' ? 0 : id === 'icehenge' ? 1 : id ? 3 : 2;
      if (id === 'end')
        // a stone over it for every world, lit once that world is won
        for (let i = 0; i < WORLDS * 2; i++) {
          const g = gems.add(spot);
          g.position.set(((i % WORLDS) - (WORLDS - 1) / 2) * 2.5, tall + 1.7, i < WORLDS ? 2.6 : -2.6);
          this.gems.push(g);
        }
      else if (id)
        for (const k of [1, -1]) {
          const s = marks[id].add(spot);
          s.position.set(0, tall + 1.7, k * 2.55);
          s.scale.setScalar(0.8);
          if (id === 'skyhenge') s.tint.setRGB(2.4, 1.5, 0.5);
          else s.tint.setRGB(0.7, 1.5, 2.1);
        }
      for (const k of [-1, 1]) this.posts.push({ x: x + k * nz * wide * size, z: z - k * nx * wide * size, r: (post + 0.5) * size, low: y - 5, top: y + (tall + 4) * size, nm: 0, mono: false });
      this.doors.push({ id, size, at: new THREE.Vector3(x, y, z), nx, nz, pane, open: false, side: 0, knock: 9 });
    }
  }
  /** A round floor of rock with a fire in it, two horns of stone leaning over that, and three tablets hung between them. */
  private buildForge(scene: THREE.Scene) {
    const b = new GeoBatch(seeded(66)),
      spot = new THREE.Group();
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
    spot.position.set(FORGE.x, FORGE.y, FORGE.z);
    spot.scale.setScalar(FORGE.size);
    this.root.add(spot);
    const rock = new THREE.Mesh(...this.stone(b));
    rock.castShadow = rock.receiveShadow = true;
    spot.add(rock);
    for (const k of [-1, 1]) this.posts.push({ x: FORGE.x + k * 6 * FORGE.size, z: FORGE.z, r: 1.2, low: FORGE.y - 5, top: FORGE.y + 7, nm: 0, mono: false });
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
    if (d > FORGE.clear ** 2) this.away = true;
    if (!this.away || d > FORGE.reach ** 2) return false;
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
      const prop = batch.add(this.root);
      prop.rotation.order = 'YXZ';
      this.gongs.push({ kind: 'gong', pos: new THREE.Vector3(x, y, z), from: new THREE.Vector3(x, y, z), r2: (2.9 * size + 0.5) ** 2, full: hp, hp, sh: 0, hit: 0, alive: false, prop, size, sway, bob, tilt: 0, spin: 0, gone: 0 });
    }
  }

  /* ---------- coming and going ---------- */
  open(ship: ChassisId, skins: (k: ChassisId) => Skin, won: Progress) {
    if (!this.on) for (const p of this.posts) this.world.colliders.push(p);
    this.on = this.root.visible = true;
    this.flying = ship;
    for (const d of this.doors) {
      d.open = d.id === 'skyhenge' && won.home;
      d.side = 0;
      d.knock = 9;
    }
    const lit = LEVELS.filter(l => won.done(l.id)).length;
    this.gems.forEach((g, i) => (i % WORLDS < lit ? g.tint.setRGB(2.4, 1.6, 0.6) : g.tint.setRGB(0.16, 0.1, 0.28)));
    for (const g of this.gongs) this.hang(g);
    this.away = true;
    this.line(skins, won);
  }
  close() {
    if (!this.on) return;
    this.on = this.root.visible = false;
    this.world.colliders.splice(0, Infinity, ...this.world.colliders.filter(c => !this.posts.includes(c)));
    for (const s of this.stands) this.clear(s);
    for (const g of this.gongs) g.alive = false;
  }
  /** Puts every ship but the one being flown on its stand. The hulls are the real ones, lent by the skiff, so they wear
      their skins and move. */
  private line(skins: (k: ChassisId) => Skin, won: Progress) {
    for (const s of this.stands) {
      this.clear(s);
      if (s.ship === this.flying || !won.has(s.ship)) continue;
      const h = (s.hull = this.skiff.hullOf(s.ship, skins(s.ship)));
      h.dress();
      h.group.visible = true;
      s.seat.add(h.group);
      const { gem, film, glow } = this.skiff,
        own = new Map<THREE.Material, THREE.Material>([
          [gem, s.mats.gem],
          [film, s.mats.film],
          [glow, s.mats.glow],
        ]);
      h.group.traverse(o => {
        const m = o instanceof THREE.Mesh ? own.get(o.material) : null;
        if (!m || !(o instanceof THREE.Mesh)) return;
        s.worn.push([o, o.material]);
        o.material = m;
      });
      for (const p of h.pods) p.fm.uniforms.uL.value = 0; // engines out
    }
  }
  private clear(s: Stand) {
    if (!s.hull) return;
    for (const [o, m] of s.worn) o.material = m;
    s.worn.length = 0;
    this.skiff.root.add(s.hull.group);
    s.hull.group.visible = false;
    s.hull = null;
  }
  /** Trades ships: `fly` puts the player in the new one while every hull is back where it belongs. */
  trade(ship: ChassisId, fly: () => void, skins: (k: ChassisId) => Skin, won: Progress) {
    for (const s of this.stands) this.clear(s);
    fly();
    this.flying = ship;
    this.line(skins, won);
  }

  /* ---------- while you are there ---------- */
  /** The ship on a stand that you have just flown to, if any. */
  boarding(p: THREE.Vector3): ChassisId | null {
    return this.stands.find(s => s.hull && s.at.distanceToSquared(p) < REACH * REACH)?.ship ?? null;
  }
  /** Checks the doorways against a move: 'skyhenge' as you pass through an open one. A shut one is as solid as it looks:
      it reports how far in you are, for the game to push you out. */
  cross(p: THREE.Vector3, out: THREE.Vector3): { enter: 'skyhenge' } | { deep: number; first: boolean; at: Door['id'] } | null {
    for (const d of this.doors) {
      const dx = p.x - d.at.x,
        dz = p.z - d.at.z,
        side = dx * d.nx + dz * d.nz,
        up = p.y - d.at.y,
        lined = Math.abs(side) < 9 && Math.abs(dx * d.nz - dz * d.nx) < DOOR.half * d.size && up > -2 && up < DOOR.tall * d.size + 0.5,
        was = d.side;
      d.side = lined ? side || 0.01 : 0;
      if (!lined) continue;
      if (d.open) {
        if (was && Math.sign(was) !== Math.sign(side) && d.id === 'skyhenge') return { enter: d.id };
      } else if (Math.abs(side) < 2 || (was && Math.sign(was) !== Math.sign(side))) {
        const k = Math.sign(was || side);
        d.side = k * 2;
        out.set(d.nx * k, 0, d.nz * k);
        const first = d.knock > 2;
        d.knock = 0;
        return { deep: 2 - side * k, first, at: d.id };
      }
    }
    return null;
  }
  /** Whether a shot stops here: in a shut doorway, or in any lintel. */
  blocks(p: THREE.Vector3) {
    return (
      this.on &&
      this.doors.some(d => {
        const dx = p.x - d.at.x,
          dz = p.z - d.at.z,
          side = Math.abs(dx * d.nx + dz * d.nz),
          up = (p.y - d.at.y) / d.size;
        if (side > 2.3 * d.size || up < 0 || up > DOOR.tall + 4) return false;
        const over = Math.abs(dx * d.nz - dz * d.nx) / d.size;
        return up > DOOR.tall ? over < DOOR.half + DOOR.post * 2.3 : !d.open && side < 0.8 && over < DOOR.half;
      })
    );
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
    for (const s of this.stands) if (s.hull) ask(s.at, 0, 24, { ship: s.ship });
    ask(this.hearth, 0, 48, { forge: true });
    for (const d of this.doors) ask(d.at, 7 * d.size, 62 * d.size, { door: d.id, open: d.open });
    return best;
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
    this.still.t = t;
    this.still.dt = dt;
    for (const s of this.stands) {
      const [r, g, b] = CHASSIS_CONFIGS[s.ship].glow,
        near = clamp(1.6 - s.at.distanceTo(ship) / 26, 0, 1),
        k = s.hull ? lerp(0.45, 1, near) * (0.85 + 0.15 * Math.sin(t * 2.4)) : 0.16;
      s.rim.tint.setRGB(r * k, g * k, b * k);
      s.rim.scale.setScalar(s.hull ? 1 + near * 0.05 * Math.sin(t * 5) : 1);
      if (!s.hull) continue;
      s.seat.rotation.y += dt * 0.35;
      s.seat.position.y = 3.1 + Math.sin(t * 1.3 + s.at.x) * 0.14;
      s.hull.flex(this.still);
    }
    this.slabs.forEach((g, i) => {
      const a = (i - 1) * 0.62;
      g.position.set(Math.sin(a) * 4.6, 5.4 + Math.sin(t * 1.1 + i * 1.9) * 0.22, Math.cos(a) * 1.6 - 2.2);
      g.rotation.y = -a * 0.5 + Math.sin(t * 0.7 + i) * 0.12;
    });
    // the fire: sparks climb out of the bowl past the tablets
    if (Math.random() < dt * 34 && this.hearth.distanceToSquared(ship) < 120 * 120)
      this.fx.spark(FORGE.x + rand(-1.5, 1.5), FORGE.y + 1, FORGE.z + rand(-1.5, 1.5), rand(-1, 1), rand(4, 10), rand(-1, 1), rand(0.6, 1.3), rand(0.1, 0.24), 3.4, rand(1, 1.9), 0.35, -2, 0.8);
    for (const d of this.doors) d.knock += dt;
  }
}
