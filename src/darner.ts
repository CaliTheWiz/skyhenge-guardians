/* SKYHENGE GUARDIANS / darner.ts
   Sandhenge's guardian: a dragonfly of sandstone, lapis and gold, shut in the shrine in the dry lake until the scorpion is beaten. After that it
   lives by Sandhenge's portal at home, comes to meet whoever flies up to it, goes through the portal with them, and is with them in the free desert.
   It moves as dragonflies do: it stands dead still in the air, is somewhere else an instant later, and stands still there. So there is always one
   place that it wants to be, picked anew every few seconds, and a spring that takes it there. Beside a ship that place is counted from the ship,
   or it would fall further behind the faster one flies. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, smooth, wrapAngle } from './config';
import { Drift, Turn } from './follow';
import { glasswing } from './glasswing';
import { patinaMaterial } from './patina';
import type { AudioEngine } from './audio';
import type { Hull, HullMaterials, HullMotion } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Next to the hull it is built from. */
const SIZE = 2.7;
/** How near its ring you have to come for it to join you, and how far from there it goes with you. */
const MEET = 150,
  KEEP = 215;
/** How far it keeps from a ship at least: its own wings, and a clear view past it. */
const CLEAR = 17;

/** What it asks about where you both are. */
export interface Air {
  /** Moves a spot to where there is room for it: out of the ground, and in a narrow place away from the sides. */
  room(p: THREE.Vector3): void;
  /** A spot so far ahead of the ship along the way it is flying, to the side and over it. */
  ahead(k: Flier, on: number, side: number, up: number, out: THREE.Vector3): THREE.Vector3;
  /** Something it would like you to see, if there is anything near. */
  lure?(k: Flier): THREE.Vector3 | null;
}
export interface Flier {
  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  readonly yaw: number;
  readonly speed: number;
}
/** The ring it lives by: its middle, which way it faces, how big it is, and how high its crown is over the middle. */
export interface Perch {
  readonly at: THREE.Vector3;
  readonly nx: number;
  readonly nz: number;
  readonly size: number;
  readonly crown: number;
}

const mats = (): HullMaterials => {
  // the paint's own greens and blues only say what is light and what is dark: light is sandstone, dark is lapis
  const stone = (s: THREE.WebGLProgramParametersWithUniforms) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float lum = dot(vColor.rgb, vec3(.25, .62, .13));
        vec3 c = mix(vec3(.030, .115, .30), vec3(.74, .52, .30), smoothstep(.085, .20, lum));
        diffuseColor.rgb = c * (.8 + .5 * fract(lum * 37.));
      }`,
    );
  };
  return {
    paint: patinaMaterial('metal', { metalness: 0.12, emissive: 0xffffff, emissiveIntensity: 0, envMapIntensity: 1.2 }, { wear: 1, dirt: 1, under: 1, chip: 1, tone: [0.8, 0.98] }, stone, 'darner'),
    gold: patinaMaterial('metal', { metalness: 1, envMapIntensity: 1.5 }, { gold: 1, wear: 1, dirt: 0.9 }, null, 'mesh'),
    gem: new THREE.MeshStandardMaterial({ color: new THREE.Color(0.9, 0.46, 0.08), emissive: new THREE.Color(0.5, 0.2, 0.02), roughness: 0.05, metalness: 0.6, envMapIntensity: 2.6 }),
    film: new THREE.MeshStandardMaterial({ color: new THREE.Color(1.25, 0.82, 0.5), emissive: new THREE.Color(0.2, 0.12, 0.04), vertexColors: true, roughness: 0.16, metalness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false, envMapIntensity: 2 }),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.5, 0.45) }),
  };
};

/** `perch` by its ring, `meet` with you near there, `gone` through the ring ahead of you, `with` you in the desert, `burst` out of the shrine. */
type Mode = 'away' | 'perch' | 'meet' | 'gone' | 'with' | 'burst';

export class Darner {
  mode: Mode = 'away';
  readonly root = new THREE.Group();
  readonly pos = V();
  private hull: Hull | null = null;
  /** Where it is, counted from `from`, which is the ship while it keeps to one. */
  private readonly drift = new Drift(3.1, 0.82);
  private readonly from = V();
  private readonly want = V();
  private readonly yaw = new Turn(6.5, 0.8, 7);
  private bank = 0;
  private nose = 0;
  private near = false;
  /** Seconds until it picks another place, and which side of you it is on. */
  private restT = 0;
  private side = 1;
  private up = 7;
  private on = 34;
  private t = 0;
  private still = 0;
  private hello = false;
  private flight: THREE.CatmullRomCurve3 | null = null;
  private readonly was = V();
  private readonly m: HullMotion = { t: 0, dt: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, shown: true };

  constructor(
    scene: THREE.Object3D,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    this.root.rotation.order = 'YXZ';
    this.root.visible = false;
    scene.add(this.root);
  }
  private build() {
    if (this.hull) return;
    this.hull = glasswing(mats());
    this.hull.dress();
    this.hull.group.visible = true;
    this.root.add(this.hull.group);
    this.root.scale.setScalar(SIZE);
  }
  private go(mode: Mode) {
    this.mode = mode;
    this.t = 0;
    this.restT = 0;
  }
  /** Counts its place from somewhere else without moving it. */
  private count(near: boolean, k?: Flier) {
    if (near === this.near) return;
    this.near = near;
    const { x, v } = this.drift;
    if (near && k) {
      x.sub(k.pos);
      v.sub(k.vel);
    } else {
      x.copy(this.pos);
      if (k) v.add(k.vel);
    }
    this.from.set(0, 0, 0);
  }
  private put(p: THREE.Vector3) {
    this.near = false;
    this.pos.copy(p);
    this.was.copy(p);
    this.drift.set(p);
    this.root.visible = true;
    this.root.scale.setScalar(SIZE);
  }
  sleep() {
    this.mode = 'away';
    this.root.visible = false;
  }
  /** At home, by its ring. `out`: you have just come out of that, and it is right behind you. */
  live(ring: Perch, out: boolean) {
    this.build();
    this.ring = ring;
    this.hello = out;
    const { at, nx, nz } = ring;
    this.put(out ? V(at.x, at.y, at.z) : this.top(V()));
    this.yaw.set(Math.atan2(-nx, -nz));
    this.go(out ? 'meet' : 'perch');
    if (out) this.root.visible = false; // until it is through
  }
  private ring: Perch | null = null;
  private top(out: THREE.Vector3) {
    const { at, crown, size } = this.ring!;
    return out.set(at.x, at.y + crown + 5.4 * size, at.z);
  }
  /** With you in the desert, down out of the sky ahead of you. */
  join(k: Flier, air: Air) {
    this.build();
    const p = air.ahead(k, 90, 30, 42, V());
    air.room(p);
    this.put(p);
    this.yaw.set(k.yaw);
    this.go('with');
    this.side = Math.random() < 0.5 ? -1 : 1;
  }
  /** Out of the shrine as that breaks: straight up, once round over the lake, by you, and it is with you from then on. */
  burst(at: THREE.Vector3, k: Flier) {
    this.build();
    this.put(at);
    this.go('burst');
    const d = V().subVectors(k.pos, at).setY(0).normalize(),
      q = V(-d.z, 0, d.x),
      p = (on: number, over: number, up: number) => V().copy(at).addScaledVector(d, on).addScaledVector(q, over).setY(at.y + up);
    this.flight = new THREE.CatmullRomCurve3([p(0, 0, 0), p(2, 2, 46), p(-34, 40, 62), p(-20, 92, 48), p(70, 78, 30), p(150, 22, 26), p(195, -16, 30)], false, 'centripetal');
  }

  update(dt: number, k: Flier, air: Air) {
    if (this.mode === 'away' || !this.hull || !dt) return;
    this.t += dt;
    const { pos, want } = this;
    this.was.copy(pos);
    let face: number | null = null; // it looks at something, or else where it is going
    const at = (p: THREE.Vector3) => Math.atan2(-(p.x - pos.x), -(p.z - pos.z));
    if (this.mode === 'burst') {
      const u = smooth(0, 1, this.t / 5.2) * 0.35 + clamp(this.t / 5.2, 0, 1) * 0.65;
      this.flight!.getPointAt(u, pos);
      this.drift.x.copy(pos);
      this.drift.v.subVectors(pos, this.was).divideScalar(dt);
      this.root.scale.setScalar(SIZE * lerp(0.35, 1, smooth(0, 0.7, this.t)));
      if (u >= 1) this.go('with');
    } else {
      if (this.mode === 'perch') face = this.perch(dt, k, at);
      else if (this.mode === 'meet') face = this.meet(dt, k, air, at);
      else if (this.mode === 'gone') {
        const far = this.ring!.at.distanceTo(k.pos);
        if (this.t > 1.6 && far > 85) {
          this.put(this.ring!.at);
          this.go('meet');
        }
        return;
      } else face = this.follow(dt, k, air, at);
      if (this.near) want.sub(k.pos);
      pos.copy(this.drift.to(want, dt));
      if (this.near) pos.add(k.pos);
      this.part(k, dt);
      air.room(pos);
    }
    this.pose(dt, k, face);
  }
  /** Never in your way: whatever it is about, it goes round the ship. */
  private part(k: Flier, dt: number) {
    const d = _p.subVectors(this.pos, k.pos),
      far = d.length();
    if (far >= CLEAR || far < 0.01) return;
    d.multiplyScalar(((CLEAR - far) / far) * Math.min(1, dt * 8));
    d.y += Math.abs(d.y) * 0.6;
    this.pos.add(d);
    this.drift.x.add(d);
  }
  /** Alone by its ring: on top of that for a while, and then off to hang here and there about it. */
  private perch(dt: number, k: Flier, at: (p: THREE.Vector3) => number) {
    const { ring, want } = this,
      gap = k.pos.distanceTo(ring!.at);
    this.count(false, k);
    if (gap < MEET && k.pos.y > ring!.at.y - 60) {
      this.go('meet');
      this.audio.chirr(this.pos.x, this.pos.z);
      return at(k.pos);
    }
    if ((this.restT -= dt) < 0) {
      const home = this.still > 2 || Math.random() < 0.3;
      if (home) {
        this.top(want);
        this.still = 0;
        this.restT = rand(4, 8);
      } else {
        const a = rand(TAU),
          r = rand(26, 58);
        want.set(ring!.at.x + Math.cos(a) * r, ring!.at.y + rand(2, 34), ring!.at.z + Math.sin(a) * r);
        this.still++;
        this.restT = rand(1.4, 2.8);
      }
    }
    return this.drift.v.lengthSq() < 60 ? Math.atan2(-ring!.nx, -ring!.nz) + Math.PI : null;
  }
  /** You are by its ring. It hangs in front of you to have a look, keeps by you while you stay near, and is through the ring first if you make for that. */
  private meet(dt: number, k: Flier, air: Air, at: (p: THREE.Vector3) => number) {
    const { ring, want } = this,
      gap = k.pos.distanceTo(ring!.at),
      into = (ring!.at.x - k.pos.x) * -Math.sin(k.yaw) + (ring!.at.z - k.pos.z) * -Math.cos(k.yaw);
    if (this.hello && this.t > 0.5) {
      this.hello = false;
      this.root.visible = true;
      this.pop(this.ring!.at);
    }
    if (gap > KEEP) {
      this.go('perch');
      this.count(false, k);
      return null;
    }
    if (!this.hello && gap < 74 && into > gap * 0.86 && k.speed > 12) {
      // you are going in
      this.count(false, k);
      want.copy(ring!.at).addScaledVector(_p.subVectors(ring!.at, k.pos).normalize(), 12);
      if (this.pos.distanceTo(ring!.at) < 9) {
        this.pop(ring!.at);
        this.root.visible = false;
        this.go('gone');
      }
      return at(want);
    }
    return this.beside(dt, k, air, at, 30);
  }
  private pop(p: THREE.Vector3) {
    this.audio.whoosh(0.35);
    for (let i = 0; i < 26; i++) {
      const a = rand(TAU),
        c = Math.cos(a) * 6;
      this.fx.spark(p.x + c * this.ring!.nz, p.y + Math.sin(a) * 6, p.z - c * this.ring!.nx, rand(-9, 9), rand(-6, 12), rand(-9, 9), rand(0.4, 0.9), rand(0.1, 0.26), 3.2, 2, 0.6, 2, 0.8);
    }
  }
  private joy = 0;
  private readonly glad = V();
  /** There is water where there was none. It dances round that, and longest for the last. */
  cheer(at: THREE.Vector3, all: boolean) {
    if (this.mode !== 'with') return;
    this.glad.copy(at);
    this.joy = all ? 14 : 6;
    this.audio.chirr(at.x, at.z);
  }
  /** Out in the free desert, and off a little way toward whatever there is to find near you. */
  private follow(dt: number, k: Flier, air: Air, at: (p: THREE.Vector3) => number) {
    if ((this.joy -= dt) > 0) {
      // up round the water, over the top of it and down again
      const a = this.t * 2.3,
        r = 15 + 5 * Math.sin(this.t * 0.9);
      this.count(false, k);
      this.want.set(this.glad.x + Math.cos(a) * r, this.glad.y + 24 + 13 * Math.sin(this.t * 1.15), this.glad.z + Math.sin(a) * r);
      return null;
    }
    const lure = air.lure?.(k) ?? null;
    if (!lure) return this.beside(dt, k, air, at, 38);
    const far = lure.distanceTo(k.pos);
    if (far < 150) {
      // here it is
      this.count(false, k);
      const a = this.t * 1.1;
      this.want.set(lure.x + Math.cos(a) * 15, lure.y + 17 + Math.sin(this.t * 1.7) * 3, lure.z + Math.sin(a) * 15);
      return null;
    }
    this.count(true, k);
    this.want.subVectors(lure, k.pos).setLength(Math.min(far, 62)).add(k.pos);
    this.want.y = Math.max(this.want.y, k.pos.y + 7);
    return at(lure);
  }
  private beside(dt: number, k: Flier, air: Air, at: (p: THREE.Vector3) => number, on: number) {
    this.count(true, k);
    const slow = k.speed < 16;
    if ((this.restT -= dt) < 0) {
      if (Math.random() < 0.7) this.side = -this.side;
      this.up = slow ? rand(1, 12) : rand(4, 13);
      this.on = on + rand(-8, 10);
      this.restT = slow ? rand(1.6, 3.2) : rand(2.6, 5.5);
      if (Math.random() < 0.35) this.audio.chirr(this.pos.x, this.pos.z);
    }
    air.ahead(k, this.on, this.side * (slow ? 17 : 13), this.up, this.want);
    return slow && this.drift.v.lengthSq() < 90 ? at(k.pos) : null;
  }

  /** The body goes by how it is moving: nose down into a dash and up to stop, over into a turn, and level while it hangs there. */
  private pose(dt: number, k: Flier, face: number | null) {
    const { root, pos, m, was } = this,
      vx = (pos.x - was.x) / dt,
      vy = (pos.y - was.y) / dt,
      vz = (pos.z - was.z) / dt,
      go = Math.hypot(vx, vz),
      yaw0 = this.yaw.x,
      to = face ?? (go > 5 ? Math.atan2(-vx, -vz) : yaw0);
    this.yaw.to(to, dt);
    const rel = this.near ? this.drift.v : _p.set(vx, vy, vz),
      S = Math.sin(this.yaw.x),
      C = Math.cos(this.yaw.x),
      fore = -rel.x * S - rel.z * C,
      side = rel.x * C - rel.z * S;
    this.bank = damp(this.bank, clamp(-side * 0.022, -0.75, 0.75) + clamp(wrapAngle(this.yaw.x - yaw0) / dt, -3, 3) * 0.16, 6, dt);
    this.nose = damp(this.nose, clamp(rel.y * 0.022, -0.5, 0.6) - clamp(fore * 0.008, -0.28, 0.3), 6, dt);
    root.position.copy(pos);
    root.rotation.set(this.nose, this.yaw.x, this.bank);
    const busy = clamp(rel.length() / 40, 0, 1),
      sits = this.mode === 'perch' && this.still === 0 && busy < 0.08;
    // on its ring it holds its wings out, and only shivers them now and then
    const beat = sits ? (Math.sin(this.t * 0.9) > 0.9 ? 0.5 : 0.03) : 0.5;
    m.dt = dt * beat;
    m.t += dt;
    m.pace = busy;
    m.boost = busy * 0.5;
    m.steer = clamp(-this.bank * 1.3, -1, 1);
    m.turn = clamp(wrapAngle(this.yaw.x - yaw0) / dt / 3, -1, 1);
    m.rise = clamp(rel.y / 26, -1, 1);
    this.hull!.flex(m);
    // gold dust off the wings when it dashes
    if (Math.random() < busy * dt * 26 && pos.distanceToSquared(k.pos) < 200 * 200) this.fx.spark(pos.x + rand(-6, 6), pos.y + rand(-1, 2), pos.z + rand(-6, 6), vx * 0.4 + rand(-3, 3), vy * 0.4 + rand(-2, 2), vz * 0.4 + rand(-3, 3), rand(0.4, 0.9), rand(0.07, 0.16), 2.8, 1.8, 0.6, 3, 0.7);
  }
}
const _p = V();
