/* SKYHENGE GUARDIANS / keepers.ts
   What serves the void scorpion and keeps the void's crystals in the desert, one way or another: young scorpions that throw molten glass, scarabs that
   fly round theirs with their shells shut, and cobras that breathe the storm. There is one band of each kind, and it is sent to a `Post`: to the three
   crystals past the gate (hold.ts), and once the desert is free, to whichever well still has a crystal in it and is near (wells.ts). They sleep under
   the sand there until a ship comes close. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { REGAL, patinaMaterial } from './patina';
import { fill } from './raiders';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, arc, carving, gem, gemMaterial, lump, plate, smoothed, sweep, voidMaterial } from './titan';
import { GeoBatch, M } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type Kind = 'scorpion' | 'scarab' | 'cobra';
/** How many there are of each. */
export const MANY: Readonly<Record<Kind, number>> = { scorpion: 4, scarab: 6, cobra: 3 };
/** How near a ship has to come before they wake. */
export const STIR = 210;
const HP: Readonly<Record<Kind, number>> = { scorpion: 8, scarab: 6, cobra: 10 },
  WIDE: Readonly<Record<Kind, number>> = { scorpion: 26, scarab: 17, cobra: 30 }, // hit radius, squared
  GLASS = { n: 10, fly: 1.35, r: 4.6, tell: 0.7, rest: [2.6, 4.4] },
  CHARGE = { tell: 0.75, fly: 2.3, speed: 82, r: 5, rest: [1.5, 2.6] },
  SPIT = { tell: 1, last: 1, long: 130, wide: 5.5, rest: [2.2, 3.6] },
  STANDS = 2; // what is drawn after the blight on the ground

/** What a band keeps. */
export interface Post {
  /** On the sand, and the middle of the crystal. */
  readonly at: THREE.Vector3;
  readonly heart: THREE.Vector3;
  /** How far out from that the scarabs fly. */
  readonly wide: number;
  /** How high the sand is there. */
  readonly under: (x: number, z: number) => number;
}
export interface Guard {
  readonly kind: Kind;
  readonly i: number;
  readonly band: Band;
  readonly mark: SandMark;
  readonly root: THREE.Group;
  /** The part that strikes: a tail, two wing cases, or a neck. */
  readonly part: readonly THREE.Object3D[];
  /** 0 asleep under the sand, 1 up. */
  up: number;
  yaw: number;
  /** Seconds into an attack, or below 0, and until the next. */
  t: number;
  rest: number;
  readonly aim: THREE.Vector3;
  dead: number;
}
export interface Band {
  readonly kind: Kind;
  readonly guards: Guard[];
  post: Post | null;
}

export class Keepers {
  readonly marks: SandMark[] = [];
  readonly bands: Readonly<Record<Kind, Band>>;
  private readonly drops: { o: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  private readonly breath: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private hitT = 0;

  constructor(
    private readonly g: Gorge,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const { root } = g,
      shell = shellMaterial(),
      flesh = voidMaterial(),
      build = { scorpion: this.scorpion(), scarab: this.scarab(), cobra: this.cobra() },
      band = (kind: Kind) => {
        const B: Band = { kind, guards: [], post: null },
          b = build[kind];
        for (let i = 0; i < MANY[kind]; i++) {
          const o = new THREE.Group(),
            m: SandMark = { kind: 'sand', role: 'guard', pos: V(), vel: V(), r2: WIDE[kind], alive: false, sh: 0, hp: HP[kind], hit: 0 },
            part = b.parts.map(({ hard, soft, at: p }) => {
              const k = new THREE.Group();
              for (const [h, mat] of [[hard, shell], [soft, flesh]] as const) {
                if (!h) continue;
                const w = new THREE.Mesh(h, mat);
                w.castShadow = mat === shell;
                k.add(w);
              }
              k.position.copy(p);
              k.rotation.order = 'YXZ';
              return k;
            });
          o.add(new THREE.Mesh(b.hard, shell), new THREE.Mesh(b.soft, flesh), ...part);
          o.children[0].castShadow = true;
          const eye = new THREE.Mesh(b.eye, gemMaterial());
          (eye.material.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink);
          eye.position.copy(b.at);
          (kind === 'scarab' ? o : part[0]).add(eye);
          o.rotation.order = 'YXZ';
          o.visible = false;
          o.traverse(q => (q.renderOrder = STANDS));
          root.add(o);
          this.marks.push(m);
          B.guards.push({ kind, i, band: B, mark: m, root: o, part, up: 0, yaw: 0, t: -1, rest: 0, aim: V(), dead: -1 });
        }
        return B;
      };
    this.bands = { scorpion: band('scorpion'), scarab: band('scarab'), cobra: band('cobra') };
    const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.35, 0.25) }),
      blob = new THREE.IcosahedronGeometry(1.5, 2);
    for (let i = 0; i < GLASS.n; i++) {
      const o = new THREE.Mesh(blob, hot);
      o.visible = false;
      root.add(o);
      this.drops.push({ o, v: V(), t: 0 });
    }
    for (let i = 0; i < MANY.cobra; i++) {
      const o = new THREE.Mesh(
        new THREE.CylinderGeometry(SPIT.wide * 0.8, 0.7, SPIT.long, 14, 12, true).rotateX(-Math.PI / 2).translate(0, 0, -SPIT.long / 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME, uK: { value: 0 } },
          vertexShader: 'varying vec2 vU; varying float vR; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.xy += vec2(sin(uTime * 23. + p.z * .12), cos(uTime * 19. + p.z * .1)) * (-p.z) * .014; vec4 q = modelViewMatrix * vec4(p, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-q.xyz))); gl_Position = projectionMatrix * q; }',
          fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime, uK; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * 26. - uTime * 15.)) * .6 + vn(vec2(vU.x * 24., vU.y * 60. - uTime * 28.)) * .4; float a = smoothstep(.3, .62, n) * (1. - smoothstep(.6, 1., vU.y)) * step(vU.y, uK) * (.35 + .65 * vR); gl_FragColor = vec4(mix(vec3(.12, .04, .2), vec3(1.7, .95, .3), n * n * 1.5), a); }`,
        }),
      );
      o.visible = false;
      root.add(o);
      this.breath.push(o);
    }
  }

  /* ---------- coming and going ---------- */
  /** Sends a band somewhere, where all of them are asleep and whole again, or nowhere. */
  send(kind: Kind, post: Post | null) {
    const b = this.bands[kind];
    b.post = post;
    for (const o of b.guards) {
      o.up = 0;
      o.t = o.dead = -1;
      o.rest = 1.2 + o.i * 0.9;
      o.mark.alive = o.root.visible = false;
      o.mark.hp = HP[kind];
      o.mark.hit = 0;
    }
    if (kind === 'cobra') for (const q of this.breath) q.visible = false;
  }
  /** Nobody anywhere, and nothing of theirs in the air. */
  dismiss() {
    for (const k of KINDS) this.send(k, null);
    for (const d of this.drops) d.o.visible = false;
  }
  /** How many of a band have not been beaten. */
  left(kind: Kind) {
    const { post, guards } = this.bands[kind];
    return post ? guards.filter(o => o.dead < 0).length : 0;
  }
  /** What they kept is gone, and they go with it. */
  scatter(kind: Kind) {
    for (const o of this.bands[kind].guards) {
      if (o.dead < 0 && o.up > 0) this.fell(o, null);
      o.dead = 0;
    }
  }
  /** One of these is shot. True if that finished it. */
  strike(c: SandMark, dmg: number, game: GameManager) {
    c.hit = 1;
    for (const k of KINDS)
      for (const o of this.bands[k].guards) {
        if (o.mark !== c) continue;
        // a shell that is shut turns nearly everything
        const shut = k === 'scarab' && o.t < 0;
        if ((c.hp -= dmg * (shut ? 0.3 : 1)) > 0) {
          if (shut && Math.random() < 0.5) this.audio.tick();
          return false;
        }
        this.fell(o, game);
        return true;
      }
    return false;
  }
  fell(o: Guard, game: GameManager | null) {
    const p = o.mark.pos,
      v = o.mark.vel;
    o.dead = 0;
    o.mark.alive = o.root.visible = false;
    if (o.kind === 'cobra') this.breath[o.i].visible = false;
    this.fx.blast(p.x, p.y, p.z, v.x * 0.3, v.z * 0.3);
    for (let i = 0; i < 16; i++) this.fx.shard(p.x, p.y, p.z, rand(-20, 20), rand(2, 22), rand(-20, 20), rand(0.6, 1.4), rand(0.4, 1.1), 0.14, 0.09, 0.22);
    this.audio.boom(p.x, p.z);
    if (!game) return;
    fill(game.skiff, 0.35);
    game.rig.shake(0.18);
  }

  /* ---------- every frame ---------- */
  /** What is in the air, once a frame. */
  update(dt: number, game: GameManager) {
    this.hitT -= dt;
    this.melt(dt, game);
  }
  /** One band. `on`: they can be hit at all, and `awake`: the ship is near enough. */
  tend(kind: Kind, dt: number, game: GameManager, awake: boolean, on: boolean) {
    const b = this.bands[kind];
    if (b.post) for (const o of b.guards) if (o.dead < 0) this.keep(o, dt, game, awake, on);
  }
  private hurt(game: GameManager, n: number, x: number, z: number) {
    if (this.hitT > 0) return;
    this.hitT = 0.5;
    game.skiff.damage(n, x, z);
    game.skiff.vel.multiplyScalar(0.72);
  }
  private keep(o: Guard, dt: number, game: GameManager, awake: boolean, on: boolean) {
    const m = o.mark,
      r = o.band.post!,
      was = _p.copy(m.pos);
    if (awake && !o.up) {
      o.up = 1e-4;
      o.root.visible = true;
      const a = (o.i / o.band.guards.length) * TAU;
      o.yaw = a;
    }
    if (!o.up) return;
    if (o.up < 1) {
      o.up = Math.min(1, o.up + dt * (o.kind === 'cobra' ? 0.85 : 1.3));
      if (o.up >= 1) m.alive = true;
      if (o.kind !== 'scarab') for (let i = 0; i < 2; i++) this.fx.puff(m.pos.x + rand(-5, 5), r.at.y + rand(0, 3), m.pos.z + rand(-5, 5), rand(-8, 8), rand(3, 14), rand(-8, 8), rand(0.5, 1.1), rand(1, 2.6), 0.88, 0.62, 0.36);
    }
    if (!on) m.alive = false;
    m.hit = damp(m.hit, 0, 8, dt);
    o.rest -= dt;
    if (o.kind === 'scorpion') this.scuttle(o, dt, game, awake);
    else if (o.kind === 'scarab') this.wheel(o, dt, game, awake);
    else this.rear(o, dt, game, awake);
    if (dt > 0) m.vel.copy(m.pos).sub(was).multiplyScalar(1 / dt);
    if (m.vel.lengthSq() > 2e4) m.vel.set(0, 0, 0);
    o.root.scale.setScalar(1 + m.hit * 0.05);
  }
  /** Walks round its crystal with its face to you, and throws glass off the end of its tail to where you are going to be. */
  private scuttle(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const k = game.skiff,
      r = o.band.post!,
      R = o.root,
      T = TIME.value,
      a = (o.i / o.band.guards.length) * TAU + T * 0.13 + Math.sin(T * 0.5 + o.i * 2) * 0.35,
      far = 27 + Math.sin(T * 0.37 + o.i * 1.7) * 5,
      x = r.at.x + Math.cos(a) * far,
      z = r.at.z + Math.sin(a) * far;
    R.position.set(x, r.under(x, z) - 9 * (1 - smooth(0, 1, o.up)) + Math.abs(Math.sin(T * 9 + o.i)) * 0.25, z);
    o.yaw += wrapAngle(Math.atan2(k.pos.x - x, k.pos.z - z) - o.yaw) * (1 - Math.exp(-4 * dt));
    if (o.t < 0 && o.rest < 0 && awake && o.up >= 1 && !k.dead) o.t = 0;
    let whip = Math.sin(T * 2.3 + o.i) * 0.07;
    if (o.t >= 0) {
      const had = o.t;
      o.t += dt;
      whip = o.t < GLASS.tell ? -0.55 * smooth(0, GLASS.tell * 0.8, o.t) : lerp(0.75, 0, smooth(GLASS.tell + 0.1, GLASS.tell + 0.6, o.t));
      if (o.t < GLASS.tell && Math.random() < dt * 40) this.fx.spark(o.mark.pos.x, o.mark.pos.y, o.mark.pos.z, rand(-6, 6), rand(0, 8), rand(-6, 6), 0.35, 0.14, 3.4, 1.4, 0.3, 0, 1);
      if (had < GLASS.tell && o.t >= GLASS.tell) this.throw(o, k.pos, k.vel);
      if (o.t > GLASS.tell + 0.6) {
        o.t = -1;
        o.rest = rand(GLASS.rest[0], GLASS.rest[1]);
      }
    }
    R.rotation.set(0, o.yaw, Math.sin(T * 9 + o.i) * 0.03);
    o.part[0].rotation.x = whip;
    // its weak spot is the stone on its tail, and the body under it counts as well
    o.mark.pos.set(x + Math.sin(o.yaw) * -1.6, R.position.y + 8.4, z + Math.cos(o.yaw) * -1.6);
  }
  private throw(o: Guard, to: THREE.Vector3, v: THREE.Vector3) {
    const d = this.drops.find(q => !q.o.visible),
      p = o.mark.pos;
    if (!d) return;
    const far = p.distanceTo(to),
      t = GLASS.fly * clamp(far / 90, 0.7, 1.5);
    d.o.visible = true;
    d.t = 0;
    d.o.position.copy(p).y += 4;
    d.v.copy(to).addScaledVector(v, t * 0.85).sub(d.o.position).multiplyScalar(1 / t);
    d.v.y += 0.5 * 34 * t;
    this.audio.burr(p.x, p.z);
  }
  private melt(dt: number, game: GameManager) {
    const k = game.skiff;
    for (const d of this.drops) {
      if (!d.o.visible) continue;
      const p = d.o.position;
      d.t += dt;
      d.v.y -= 34 * dt;
      p.addScaledVector(d.v, dt);
      d.o.scale.set(1, 1, 1).multiplyScalar(1 + 0.16 * Math.sin(d.t * 22));
      for (let i = 0; i < 2; i++) this.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), d.v.x * 0.2, d.v.y * 0.2, d.v.z * 0.2, rand(0.3, 0.7), rand(0.14, 0.3), 3.3, rand(0.9, 1.6), 0.2, 6, 1);
      const hit = p.distanceToSquared(k.pos) < GLASS.r * GLASS.r && !k.phased,
        low = d.t > 0.3 && p.y < this.g.height(p.x, p.z) + 0.6;
      if (!hit && !low && d.t < 5) continue;
      d.o.visible = false;
      if (hit) this.hurt(game, 7, d.v.x > 0 ? 1 : -1, 0);
      // it sets where it lands, in splinters
      this.fx.shock(p.x, p.y, p.z, 11, 0.35, 3, 1.3, 0.3);
      for (let i = 0; i < 12; i++) this.fx.shard(p.x, p.y, p.z, rand(-14, 14), rand(2, 18), rand(-14, 14), rand(0.5, 1.1), rand(0.3, 0.8), 1.7, 0.75, 0.2);
      this.audio.burst(p.x, p.z);
    }
  }
  /** Round and round the crystal with its shell shut, until it opens up and comes for you. A roll into one breaks it. */
  private wheel(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const k = game.skiff,
      r = o.band.post!,
      R = o.root,
      T = TIME.value,
      n = o.band.guards.length,
      tilt = (o.i % 3) * 0.9 - 0.9,
      a = (o.i / n) * TAU + T * 0.95,
      p = o.mark.pos,
      post = _q.set(Math.cos(a) * r.wide, Math.sin(a) * r.wide * Math.sin(tilt) * 0.55 + 2.4, Math.sin(a) * r.wide * lerp(1, Math.cos(tilt), 0.4)).add(r.heart);
    let open = 0;
    const others = o.band.guards.some(q => q !== o && q.t >= 0 && q.t < CHARGE.tell + 0.5);
    if (o.t < 0) {
      if (o.up < 1) p.copy(post).y += 60 * (1 - smooth(0, 1, o.up)) ** 2;
      else p.lerp(post, 1 - Math.exp(-3.4 * dt));
      o.yaw += wrapAngle(Math.atan2(-Math.sin(a), Math.cos(a)) - o.yaw) * (1 - Math.exp(-6 * dt));
      if (o.rest < 0 && !others && awake && o.up >= 1 && !k.dead) {
        o.t = 0;
        this.audio.slamTell(p.x, p.z);
      }
    } else {
      o.t += dt;
      open = smooth(0, CHARGE.tell * 0.7, o.t) * smooth(CHARGE.tell + CHARGE.fly + 0.5, CHARGE.tell + CHARGE.fly, o.t);
      if (o.t < CHARGE.tell) {
        // out from the crystal, and up, so that it can be seen to be coming
        _q.copy(p).sub(r.heart).setY(0).normalize().multiplyScalar(22 * dt);
        p.add(_q).y += 9 * dt;
        o.aim.copy(k.pos).addScaledVector(k.vel, 0.45).sub(p).normalize();
        this.fx.spark(p.x, p.y, p.z, rand(-9, 9), rand(-3, 9), rand(-9, 9), 0.35, 0.13, 3.2, 0.7, 2, 0, 0.5);
      } else if (o.t < CHARGE.tell + CHARGE.fly) {
        // it can turn a little on the way
        _q.copy(k.pos).sub(p);
        if (_q.dot(o.aim) > 0) o.aim.lerp(_q.normalize(), 1 - Math.exp(-1.1 * dt)).normalize();
        p.addScaledVector(o.aim, CHARGE.speed * dt);
        p.y = Math.max(p.y, this.g.height(p.x, p.z) + 3);
        for (let i = 0; i < 2; i++) this.fx.spark(p.x + rand(-1.5, 1.5), p.y + rand(-1, 1), p.z + rand(-1.5, 1.5), 0, 0, 0, 0.4, 0.17, 2.4, 0.6, 2.8, 0, 0);
        if (p.distanceToSquared(k.pos) < CHARGE.r * CHARGE.r) {
          if (k.safe > 0 || k.plated) {
            this.fell(o, game);
            return;
          }
          this.hurt(game, 8, o.aim.x, o.aim.z);
          this.audio.slam(p.x, p.z);
          k.vel.addScaledVector(o.aim, 30);
          o.t = CHARGE.tell + CHARGE.fly;
        }
      } else {
        p.lerp(post, 1 - Math.exp(-1.5 * dt));
        if (p.distanceToSquared(post) < 90 || o.t > CHARGE.tell + CHARGE.fly + 4) {
          o.t = -1;
          o.rest = rand(CHARGE.rest[0], CHARGE.rest[1]) + o.i * 0.15;
        }
      }
      o.yaw += wrapAngle(Math.atan2(o.aim.x, o.aim.z) - o.yaw) * (1 - Math.exp(-9 * dt));
    }
    R.position.copy(p);
    R.rotation.set(o.t >= CHARGE.tell ? -Math.asin(clamp(o.aim.y, -1, 1)) : 0, o.yaw, o.t < 0 ? Math.sin(T * 3 + o.i) * 0.2 : 0);
    o.part.forEach((w, i) => w.rotation.set(open * 0.75, 0, (i ? 1 : -1) * open * (0.95 + 0.12 * Math.sin(T * 60))));
  }
  /** Sways over the sand. It leans back with its hood wide, and then breathes the storm at you in one line that it can hardly turn. */
  private rear(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const k = game.skiff,
      r = o.band.post!,
      R = o.root,
      T = TIME.value,
      a = (o.i / o.band.guards.length) * TAU + 0.5,
      x = r.at.x + Math.cos(a) * 46,
      z = r.at.z + Math.sin(a) * 46,
      y = r.under(x, z),
      ray = this.breath[o.i],
      neck = o.part[0];
    o.yaw += wrapAngle(Math.atan2(k.pos.x - x, k.pos.z - z) - o.yaw) * (1 - Math.exp(-(o.t > SPIT.tell ? 0.5 : 3.4) * dt));
    const others = o.band.guards.some(q => q !== o && q.dead < 0 && q.t >= 0);
    if (o.t < 0 && o.rest < 0 && !others && awake && o.up >= 1 && !k.dead && k.pos.distanceTo(R.position) < SPIT.long) {
      o.t = 0;
      this.audio.slamTell(x, z);
    }
    let lean = Math.sin(T * 1.3 + o.i * 2) * 0.09;
    const mouth = _m.set(0, 17.6, 6.4);
    ray.visible = false;
    if (o.t >= 0) {
      o.t += dt;
      const back = smooth(0, SPIT.tell * 0.7, o.t) * smooth(SPIT.tell + 0.12, SPIT.tell - 0.08, o.t);
      lean = -0.34 * back + 0.2 * smooth(SPIT.tell - 0.05, SPIT.tell + 0.1, o.t) * smooth(SPIT.tell + SPIT.last + 0.4, SPIT.tell + SPIT.last, o.t);
      neck.rotation.set(lean, 0, 0);
      R.rotation.set(0, o.yaw, 0);
      R.updateMatrixWorld(true);
      neck.localToWorld(mouth);
      if (o.t < SPIT.tell) {
        // it draws the sand in: that is the moment to be somewhere else
        o.aim.copy(k.pos).addScaledVector(k.vel, 0.25).sub(mouth).normalize();
        for (let i = 0; i < 2; i++) {
          const q = _q.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(9);
          this.fx.spark(mouth.x + q.x, mouth.y + q.y, mouth.z + q.z, q.x * -3, q.y * -3, q.z * -3, 0.32, 0.16, 3, 1.5, 0.5, 0, 0);
        }
      } else if (o.t < SPIT.tell + SPIT.last) {
        const u = o.t - SPIT.tell;
        if (u - dt <= 0) this.audio.dive(x, z);
        o.aim.lerp(_q.copy(k.pos).sub(mouth).normalize(), 1 - Math.exp(-0.75 * dt)).normalize();
        ray.visible = true;
        ray.position.copy(mouth);
        ray.lookAt(_q.copy(mouth).sub(o.aim));
        ray.material.uniforms.uK.value = smooth(0, 0.35, u) * smooth(SPIT.last, SPIT.last - 0.2, u);
        const reach = SPIT.long * Math.min(1, u / 0.35),
          along = _q.copy(k.pos).sub(mouth).dot(o.aim);
        if (along > 0 && along < reach && _q.addScaledVector(o.aim, -along).length() < 1.6 + (SPIT.wide * along) / SPIT.long + 1.2 && !k.phased && !(k.safe > 0)) this.hurt(game, 7, o.aim.x, o.aim.z);
      } else if (o.t > SPIT.tell + SPIT.last + 0.4) {
        o.t = -1;
        o.rest = rand(SPIT.rest[0], SPIT.rest[1]);
      }
    }
    R.position.set(x, y - 24 * (1 - smooth(0, 1, o.up)), z);
    R.rotation.set(0, o.yaw, Math.sin(T * 1.1 + o.i) * 0.07);
    neck.rotation.set(lean, 0, 0);
    R.updateMatrixWorld(true);
    neck.localToWorld(o.mark.pos.set(0, 14.6, 1.6));
  }

  /* ---------- what they are made of ---------- */
  private readonly made = (hard: GeoBatch, soft: GeoBatch) => ({ hard: carveGeometry(hard.build(), 0.2), soft: smoothed(soft) });
  /** A young one, the size of a ship. Its face looks along +z. */
  private scorpion() {
    const b = carving(52),
      f = new GeoBatch(seeded(2), 0),
      T = carving(53),
      F = new GeoBatch(seeded(3), 0);
    f.add(lump(2.1, 1.3, 3.7), M(0, 1.9, 0), 0);
    for (let i = 0; i < 5; i++) plate(b, [[-2.1, -0.8], [2.1, -0.8], [2.3, 0.4], [0, 1.1], [-2.3, 0.4]], M(0, 3 - Math.abs(i - 2) * 0.18, 2.6 - i * 1.4, -Math.PI / 2 + 0.18, 0, 0, 1 - Math.abs(i - 1.6) * 0.09), { deep: 0.5, rim: 0.24, colour: i % 2 ? REGALIA.plate : REGALIA.lit });
    for (const k of [-1, 1]) {
      for (let i = 0; i < 4; i++) sweep(b, [[k * 1.6, 1.8, 1.6 - i * 1.3], [k * 4.2, 3.6, 2.4 - i * 1.7], [k * 6.2, -0.8, 2.9 - i * 2.1]], [0.42, 0.34, 0.08], 6, REGALIA.stone);
      sweep(b, [[k * 1.6, 1.7, 2.8], [k * 4, 2.1, 4.4], [k * 3.7, 2.2, 6.6]], [0.6, 0.8, 1.1], 7, REGALIA.plate);
      sweep(b, [[k * 3.7, 2.2, 6.4], [k * 4.9, 2.3, 8.4], [k * 3.4, 2.2, 10.4]], [1.2, 0.9, 0.05], 7, REGALIA.lit);
      sweep(b, [[k * 3.4, 2.2, 6.6], [k * 2.3, 2.2, 8], [k * 2.7, 2.2, 9.6]], [0.8, 0.55, 0.04], 6, 0xffffff, 1);
    }
    // the tail stands on its root, and comes over the back
    const path: (readonly [number, number, number])[] = [[0, 0, 0], [0, 3.6, -2.6], [0, 8.2, -2.4], [0, 11, 1.2]];
    sweep(T, path, [1.15, 0.95, 0.75, 0.9], 8, REGALIA.plate, 0, V(1));
    for (let i = 0; i < 5; i++) {
      const u = 0.15 + i * 0.19,
        p = new THREE.CatmullRomCurve3(path.map(q => V(...q))).getPoint(u);
      sweep(T, [[p.x, p.y - 0.25, p.z], [p.x, p.y + 0.35, p.z]], [1.3 - i * 0.08, 1.3 - i * 0.08], 8, 0xffffff, 1);
    }
    sweep(T, [[0, 11, 1.4], [0, 11, 3.4], [0, 9.2, 5]], [0.7, 0.5, 0.04], 7, 0xffffff, 1, V(1));
    F.add(lump(1.2, 1.1, 1.2), M(0, 11.1, 1.2), 0);
    return { ...this.made(b, f), parts: [{ ...this.made(T, F), at: V(0, 2.2, -3.4) }], eye: gem(1.7, 6, 7, 0), at: V(0, 12.4, 1) };
  }
  /** Two cases of black stone that shut over it. Only when they open is there anything to hurt. */
  private scarab() {
    const b = carving(54),
      f = new GeoBatch(seeded(4), 0);
    f.add(lump(1.9, 1.1, 2.5), M(0, 0, 0), 0);
    plate(b, [[-1.7, -0.6], [1.7, -0.6], [1.5, 0.9], [0, 1.5], [-1.5, 0.9]], M(0, 0.9, 2.2, -Math.PI / 2 + 0.5), { deep: 0.6, rim: 0.26, colour: REGALIA.lit });
    arc(b, 1.9, 0.6, 0.4, 0.5, Math.PI - 0.5, 0xffffff, { gold: 1, n: 10, taper: 0.8, mat: M(0, 0.2, 2.6, Math.PI / 2 - 0.5) });
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) sweep(b, [[k * 1.4, -0.4, 1.3 - i * 1.3], [k * 2.9, -0.5, 1.9 - i * 1.7], [k * 3.2, -1.8, 2.2 - i * 2]], [0.3, 0.24, 0.05], 5, REGALIA.stone);
    const parts = [-1, 1].map(k => {
      const w = carving(55);
      // a quarter of an egg, with gold down the seam and two ridges of it along the back
      w.add(new THREE.SphereGeometry(1, 12, 8, k > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 0, Math.PI / 2), M(k * 0.06, -0.85, -1.9, 0, 0, 0, 2.5, 2, 3.4), REGALIA.lit);
      const ridge = (x: number, r: number, colour: number, gold: number) =>
        sweep(w, Array.from({ length: 7 }, (_, i) => {
          const t = 0.12 + (i / 6) * (Math.PI - 0.24),
            f = Math.sqrt(1 - x * x);
          return [k * (x * 2.5 + 0.1), -0.85 + Math.sin(t) * 2 * f, -1.9 + Math.cos(t) * 3.4 * f] as const;
        }), [0.1, r, 0.1], 5, colour, gold, V(1));
      ridge(0, 0.2, 0xffffff, 1);
      ridge(0.42, 0.13, 0xffffff, 1);
      ridge(0.76, 0.13, 0xffffff, 1);
      return { hard: carveGeometry(w.build(), 0.16), soft: null, at: V(0, 1.15, 1.6) };
    });
    return { ...this.made(b, f), parts, eye: gem(1.5, 6, 8, 0), at: V(0, 1.1, -0.9) };
  }
  /** A neck as tall as a house out of the sand, and a hood of gold and black round a pink stone. */
  private cobra() {
    const b = carving(56),
      f = new GeoBatch(seeded(5), 0),
      N = carving(57),
      F = new GeoBatch(seeded(6), 0);
    f.add(lump(3, 1.4, 3), M(0, 0.2, 0), 0);
    for (const [r, y, w] of [[5.2, 0.2, 1.7], [3.6, 2.1, 1.5]]) {
      b.add(new THREE.TorusGeometry(r, w, 8, 22), M(0, y, 0, Math.PI / 2 + 0.08, 0.05), REGALIA.plate);
      b.add(new THREE.TorusGeometry(r, w * 0.3, 5, 22), M(0, y + w * 0.86, 0, Math.PI / 2 + 0.08, 0.05), 0xffffff, { gold: 1 });
    }
    const path: (readonly [number, number, number])[] = [[0, -3, 0], [0, 4, -1.8], [0, 10, -1.6], [0, 15, 0.6], [0, 17.6, 3]];
    sweep(N, path, [2, 1.7, 1.5, 1.5, 1.2], 10, REGALIA.plate, 0, V(1));
    const curve = new THREE.CatmullRomCurve3(path.map(p => V(...p)));
    for (let i = 0; i < 8; i++) {
      const p = curve.getPoint(0.1 + i * 0.09);
      plate(N, [[-1.5, 0], [1.5, 0], [1.1, 1.5], [0, 2.1], [-1.1, 1.5]], M(0, p.y, p.z + 1.4, -0.1), { deep: 0.4, rim: 0.2, colour: i % 2 ? 0xd9b25a : REGALIA.lit });
    }
    // the hood, spread like a hand, with the ribs showing through it
    for (const k of [-1, 1]) {
      plate(N, k > 0 ? [[0, 0], [2, 0.8], [5.6, 4.4], [6.8, 7.4], [5, 9.8], [1.6, 10.8], [0, 10.4]] : [[0, 10.4], [-1.6, 10.8], [-5, 9.8], [-6.8, 7.4], [-5.6, 4.4], [-2, 0.8], [0, 0]], M(0, 7.6, -0.5, 0.1, k * -0.42, 0), { deep: 0.4, rim: 0.34, colour: REGALIA.lit });
      for (let i = 0; i < 4; i++) sweep(N, [[k * 0.8, 9.2 + i * 1.9, 0.5], [k * (2.6 + Math.sin(i + 0.6) * 0.6), 10.4 + i * 1.9, 1.5], [k * (4.6 + Math.sin(i + 0.6)), 11 + i * 1.9, 2.5]], [0.26, 0.2, 0.03], 5, 0xffffff, 1);
    }
    N.add(new THREE.IcosahedronGeometry(1, 1), M(0, 18.4, 3.8, 0.24, 0, 0, 2, 1.25, 3.3), REGALIA.lit);
    plate(N, [[-1.3, -2.4], [1.3, -2.4], [1.7, 0], [0, 3], [-1.7, 0]], M(0, 19.5, 3.4, Math.PI / 2 + 0.24), { deep: 0.4, rim: 0.24, colour: REGALIA.plate });
    for (const k of [-1, 1]) {
      N.add(new THREE.ConeGeometry(0.24, 1.9, 5), M(k * 0.7, 16.9, 5.6, Math.PI), 0xffffff, { gold: 1 });
      N.add(new THREE.OctahedronGeometry(0.6, 0), M(k * 1.6, 18.9, 5), 0xffffff, { gold: 1 });
    }
    F.add(lump(1.3, 1.1, 1.8), M(0, 17.6, 3), 0);
    return { ...this.made(b, f), parts: [{ ...this.made(N, F), at: V() }], eye: gem(2.1, 6, 10, 0), at: V(0, 14.4, 2.1) };
  }
}
const KINDS = ['scorpion', 'scarab', 'cobra'] as const;
/** The black stone and gold that all of it is made of. */
export const shellMaterial = () => patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7, side: THREE.DoubleSide }, REGAL, null, 'mesh');
const _p = V(),
  _q = V(),
  _m = V();
