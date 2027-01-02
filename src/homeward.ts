/* SKYHENGE GUARDIANS / homeward.ts
   The way home, which hangs in every world.
     Homeward   a great ring of carved stone and gold, whole and with its feet off the ground, and home itself to be seen in it
   There is one for the whole game, since nobody is in two worlds. A world only says where one may leave it just now (`exits` in lands.ts), and
   the ring stands at the nearest of those places and nowhere while there are none. Nothing is written about it: it is cut like the rings at
   home, its light is the light of home's runes, and one can see where it goes. What is behind it is on main.ts. */
import * as THREE from 'three';
import { Altar } from './altar';
import { carveGeometry } from './bake';
import { HOMEWARD } from './carvings';
import { TAU, rand, seeded, smooth } from './config';
import { CARVED, patinaMaterial } from './patina';
import { LOOKS, PANE, sheetMaterial } from './portals';
import { carved } from './runes';
import { GL_NOISE, TIME } from './textures';
import { VISTAS } from './vistas';
import { GeoBatch, M, box } from './world';
import type { Bed } from './altar';
import type { AudioEngine } from './audio';
import type { Portals, Sheet } from './portals';
import type { VFXPool } from './world';

/** A place one can go home from: the middle of the ring, and which way it faces. Keep the same one for the same place, as it is known by itself. */
export interface Exit {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  /** What the piece of home round it lies on. */
  readonly bed?: Bed;
  /** It is there, but nobody can see it from where they are, as through deep water. */
  readonly hid?: () => boolean;
}
/** How big it is next to the rings at home, and so how far its opening and its stones reach from the middle, in metres. */
const SIZE = 0.8,
  R = 21;
export const OPENING = PANE * SIZE,
  REACH = 25 * SIZE;
/** Seconds it takes to open, and how near it has to be for that to be shown. Further off it is simply there. */
const RISE = 1.5,
  SEEN = 420;

export class Homeward {
  readonly root = new THREE.Group();
  /** Where it stands, or null. */
  at: Exit | null = null;
  /** What of home has come through with it. */
  readonly altar: Altar;
  private readonly sheet: Sheet;
  private readonly door: THREE.InstancedBufferAttribute;
  private readonly hit: THREE.InstancedBufferAttribute;
  private readonly uOpen = { value: 0 };
  /** 0 to 1: how far it has come up. */
  private up = 0;
  private spread = 0;
  /** Nothing has been shown yet of the place the ship is in, so whatever stands there has always stood there. */
  private fresh = true;
  private readonly was = new THREE.Vector3(NaN);

  constructor(
    scene: THREE.Scene,
    private readonly portals: Portals,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const { root } = this,
      b = new GeoBatch(seeded(81)),
      l = new GeoBatch(seeded(82)),
      n = HOMEWARD.length;
    root.visible = false;
    b.patina = true;
    l.lit = false;
    for (let i = 0; i < n; i++) {
      const a = Math.PI / 2 - ((i + 0.5) / n) * TAU,
        big = i % 3 === 1,
        w = ((TAU * R) / n) * 0.94,
        tall = big ? 5 : 3.7,
        out = big ? 0.65 : 0,
        at = M(Math.cos(a) * (R + out), Math.sin(a) * (R + out), 0, 0, 0, a - Math.PI / 2);
      b.add(box(w, tall, big ? 5.2 : 4), at, CARVED.stone[i % CARVED.stone.length], { rough: 0.2 });
      if (big) {
        for (const k of [-1, 1]) b.add(box(0.5, tall + 0.35, 5.5), at.clone().multiply(M(k * w * 0.4)), 0xf2c069, { gold: 1 });
        b.add(box(w * 0.42, 1, 3), at.clone().multiply(M(0, tall / 2 + 0.3)), 0xf2c069, { gold: 1 });
      }
      l.add(box(w * 0.7, 0.14, 0.4), at.clone().multiply(M(0, -tall / 2 - 0.02)), 0xffffff);
      // a rune to a stone, read clockwise from the top, whichever side one is on
      for (const s of [0, 1]) carved(l, HOMEWARD[s ? n - 1 - i : i], at.clone().multiply(M(0, 0, 0, 0, s * Math.PI)).multiply(M(0, 0, big ? 2.63 : 2.03, 0, 0, 0, 1.05, 1.05, 1)), 0xffffff, 0.1);
    }
    const stone = new THREE.Mesh(carveGeometry(b.build(), 0.3, 27), patinaMaterial('stone', {}, { wear: 1, dirt: 0.6 })),
      [er, eg, eb] = LOOKS.home.edge,
      runes = new THREE.Mesh(l.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(er, eg, eb).multiplyScalar(1.6), fog: false }));
    stone.castShadow = true;
    const g = new THREE.CircleGeometry(PANE + 0.4, 48);
    g.setAttribute('aDoor', (this.door = new THREE.InstancedBufferAttribute(new Float32Array(4), 4)));
    g.setAttribute('aHit', (this.hit = new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 9, 0]), 4)));
    const pane = new THREE.InstancedMesh(g, sheetMaterial(portals.page), 1),
      glow = new THREE.Mesh(
        new THREE.RingGeometry(PANE - 1, PANE * 2.7, 56, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: TIME, uOpen: this.uOpen },
          vertexShader: `varying vec2 vP; void main(){ vP = position.xy / ${PANE.toFixed(1)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
          fragmentShader: `varying vec2 vP; uniform float uTime, uOpen; ${GL_NOISE} void main(){ float r = length(vP), a = atan(vP.y, vP.x), ray = vn(vec2(sin(a * 4. + uTime * .13) * 3. + 5., cos(a * 3. - uTime * .1) * 3.));
            gl_FragColor = vec4(vec3(${er}, ${eg}, ${eb}) * uOpen * (.10 * exp(-(r - 1.) * 3.4) + .07 * ray * ray * smoothstep(2.65, 1., r)), 1.); }`,
        }),
      );
    pane.setMatrixAt(0, new THREE.Matrix4());
    pane.frustumCulled = glow.frustumCulled = false;
    root.add(stone, runes, pane, glow);
    scene.add(root);
    this.altar = new Altar(scene);
    this.sheet = portals.hang(root, 'home', true);
    this.door.setX(0, VISTAS.indexOf('home'));
  }
  /** Has the view of home painted, after whatever is waiting already. */
  ask() {
    this.portals.ask(this.sheet);
  }
  /** Gone, and the next place the ship is in is a new one. */
  reset() {
    this.root.visible = false;
    this.altar.hide();
    this.at = null;
    this.up = 0;
    this.fresh = true;
    this.was.setScalar(NaN);
  }
  /** Goes to the nearest of the places it may stand just now. True on the frame the ship flies through it. */
  update(dt: number, exits: readonly Exit[] | null, skiff: { readonly pos: THREE.Vector3; readonly vel: THREE.Vector3 }) {
    const { root, was, fx } = this,
      ship = skiff.pos,
      far = (e: Exit) => Math.hypot(e.x - ship.x, e.y - ship.y, e.z - ship.z);
    let next: Exit | null = null;
    for (const e of exits ?? []) if (!next || far(e) < far(next)) next = e;
    // it closes before it stands anywhere else, unless it is too far off for anybody to see it go
    if (next !== this.at) {
      if (this.at) this.up = far(this.at) > SEEN ? 0 : Math.max(0, this.up - dt * 2);
      if (!this.at || this.up <= 0) {
        this.at = next;
        this.up = next && (this.fresh || far(next) > SEEN) ? 1 : 0;
        if (next) {
          root.position.set(next.x, next.y, next.z);
          root.rotation.y = next.yaw;
          if (next.bed) this.altar.lie(next.bed, root.position, next.yaw);
          if (!this.up) this.audio.arrive();
        }
        was.setScalar(NaN);
      }
    } else if (next) this.up = Math.min(1, this.up + dt / RISE);
    this.fresh = false;
    const { at, up } = this;
    const hid = !!at?.hid?.();
    root.visible = !!at && up > 0 && !hid;
    if (!at?.bed || !up || hid) this.altar.hide();
    if (!at) return false;
    const d = far(at),
      grown = 1 - (1 - up) ** 3;
    if (at.bed && up && !hid) {
      this.altar.update(dt, up, TIME.value, d, fx);
      this.altar.keep(skiff);
    }
    root.scale.setScalar(SIZE * (0.35 + 0.65 * grown));
    root.rotation.z = (1 - grown) * -1.4;
    if (d < 900 && this.portals.bring('home')) this.spread = Math.min(1, this.spread + dt * 0.55);
    this.uOpen.value = up * (0.92 + 0.08 * Math.sin(TIME.value * 1.9));
    // never shut, or the void would fill it as it does the sealed ones at home: until it is up there is only its light in it
    this.door.setXYZW(0, this.door.getX(0), 1, Math.min(this.spread, smooth(0.3, 1, up)), 1); // and in focus from however far off, since it is by what is in it that one knows where it goes
    this.door.needsUpdate = true;
    const h = this.hit;
    h.setZ(0, h.getZ(0) + dt);
    h.needsUpdate = true;
    // light and leaves, drawn round it and in
    if (d < 300 && Math.random() < dt * 26 * up) {
      const a = rand(TAU),
        r = rand(1.1, 1.9) * OPENING,
        c = Math.cos(at.yaw),
        s = Math.sin(at.yaw),
        u = Math.cos(a) * r,
        v = Math.sin(a) * r,
        o = rand(-7, 7),
        go = -0.55;
      fx.spark(at.x + u * c + o * s, at.y + v, at.z - u * s + o * c, (u * c + o * s) * go - v * c * 0.5, v * go + u * 0.5, (-u * s + o * c) * go + v * s * 0.5, rand(0.9, 1.6), rand(0.1, 0.2), 0.8, 2.1, 1.6, 0, 0.3);
    }
    const p = _p.copy(ship).sub(root.position),
      c = Math.cos(at.yaw),
      s = Math.sin(at.yaw),
      now = _q.set(p.x * c - p.z * s, p.y, p.x * s + p.z * c), // across, up, and which side of it
      in_ = up === 1 && was.z * now.z <= 0 && was.distanceToSquared(now) < 80 * 80;
    if (in_) {
      was.lerp(now, was.z / (was.z - now.z || 1));
      if (Math.hypot(was.x, was.y) < OPENING) return true;
    }
    was.copy(now);
    return false;
  }
}
const _p = new THREE.Vector3(),
  _q = new THREE.Vector3();
