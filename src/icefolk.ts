/* SKYHENGE GUARDIANS / icefolk.ts
   What lives on the frozen sea. Penguins stand about in colonies and go down on their bellies when a ship comes low, seals lie by the open water and slump into it, a flight of
   terns keeps company with a ship for a while and then has somewhere else to be, and narwhals come up through the leads for air. Nothing can be aimed at or hurt, and nothing
   is ever in the way: they all know when a ship is coming, and where it is headed. */
import * as THREE from 'three';
import { clamp, damp, lerp, rand, seeded, smooth, TAU, wrapAngle } from './config';
import { BODY, Kit, LEG, NECK, TAIL, WING, moved } from './critters';
import { OPEN, along, middle, spot } from './icefield';
import { GL_AIRY, SEA } from './icelook';
import { clearOfStones } from './icestones';
import type { Tri } from './critters';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Furrows } from './furrows';
import type { Icefield } from './icefield';
import type { Making } from './making';
import type { Random } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Puts the air of the place before a material, and the cold light that the ice throws up. */
function inAir(m: THREE.MeshStandardMaterial, u: Record<string, THREE.IUniform>) {
  const first = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r);
    Object.assign(s.uniforms, { uSky: u.uSky, uHaze: u.uHaze });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;').replace('#include <project_vertex>', '#include <project_vertex>\nvAir = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAir; ${GL_AIRY}`).replace('#include <fog_fragment>', 'gl_FragColor.rgb = hazed(gl_FragColor.rgb, vAir);');
  };
  m.customProgramCacheKey = () => `${key}-air`;
  return m;
}
interface Herd {
  readonly mesh: THREE.InstancedMesh;
  readonly how: THREE.InstancedBufferAttribute;
}
/** One that walks on the ice: where it lives and where it is, and what it is at. */
interface Walker {
  readonly home: THREE.Vector3;
  readonly pos: THREE.Vector3;
  readonly to: THREE.Vector3;
  yaw: number;
  v: number;
  gait: number;
  /** How far down on its belly it is, 0 to 1. */
  flat: number;
  /** Seconds it still waits before it does the next thing. */
  wait: number;
  /** Which lead it goes into, or -1. */
  readonly lead: number;
  at: 'home' | 'off' | 'under' | 'out';
  t: number;
}
interface Whale {
  readonly lead: number;
  t: number;
  long: number;
  high: number;
  from: number;
  way: number;
  side: number;
  blew: boolean;
  down: boolean;
}
const SHY = { penguin: 58, seal: 46 } as const,
  PODS = 3,
  TERNS = 24;

export class IceFolk {
  readonly root = new THREE.Group();
  private penguins!: Herd;
  private seals!: Herd;
  private terns!: Herd;
  private whales!: Herd;
  private readonly birds: Walker[] = [];
  private readonly slugs: Walker[] = [];
  private readonly pods: Whale[] = [];
  private readonly flock = { at: V(), vel: V(0, 0, -30), t: 0, mode: 'round' as 'round' | 'with' | 'off', home: V(), side: 1, on: 700 };
  private readonly slots: { readonly off: THREE.Vector3; readonly at: THREE.Vector3; readonly was: THREE.Vector3; beat: number; quick: number }[] = [];
  private brayed = 0;
  private barked = 0;

  constructor(
    private readonly field: Icefield,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {}

  *raise(): Making<void> {
    const q = seeded(3131);
    this.settle(q);
    yield;
    this.penguins = this.many(penguin(), this.skin(WADDLE), this.birds.length);
    this.seals = this.many(seal(), this.skin(SLUMP), this.slugs.length);
    yield;
    for (let i = 0; i < TERNS; i++) {
      const a = i * 2.4,
        r = 2.6 * Math.sqrt(i + 0.6);
      this.slots.push({ off: V(Math.cos(a) * r * 1.5, Math.sin(a) * r * 0.62, (q() - 0.5) * 12 + r), at: V(), was: V(), beat: q() * TAU, quick: 0.9 + q() * 0.3 });
    }
    this.terns = this.many(tern(), this.skin(FLAP), TERNS);
    OPEN.forEach((_, lead) => {
      for (let i = 0; i < PODS; i++) this.pods.push({ lead, t: 0, long: 1, high: 0, from: 0, way: 1, side: 0, blew: true, down: true });
    });
    this.whales = this.many(narwhal(), this.skin(ROLL, 0.42), this.pods.length);
  }
  private skin(glsl: string, rough = 0.8) {
    return inAir(moved(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: rough }), {}, glsl, 'attribute vec4 aDo;'), this.field.air.u);
  }
  private many(g: THREE.BufferGeometry, m: THREE.Material, n: number): Herd {
    const mesh = new THREE.InstancedMesh(g, m, n),
      how = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    g.setAttribute('aDo', how);
    how.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    this.root.add(mesh);
    return { mesh, how };
  }
  /** Finds everybody a place to live, where there is room on the ice. */
  private settle(q: Random) {
    const { ice } = this.field,
      free = (p: THREE.Vector3, r: number) => !this.field.wet(p.x, p.z) && clearOfStones(p, r) && ice.gap(_w.copy(p).setY(SEA + 2), r) >= r,
      walker = (p: THREE.Vector3, lead: number): Walker => ({ home: p.clone(), pos: p.clone(), to: p.clone(), yaw: q() * TAU, v: 0, gait: q() * 9, flat: 0, wait: q() * 5, lead, at: 'home', t: 0 });
    // colonies: beside the open water, and out on the ice
    const towns: [s: number, a: number, lead: number][] = OPEN.map(([s, a, , wide], i) => [s + (i % 2 ? 16 : -14), a + (a > 20 ? -1 : 1) * (wide + 15), i]);
    for (const [s, a] of [[190, -52], [985, -46], [2130, 64], [2620, -74], [4360, 58], [4700, 62], [5080, -70]]) towns.push([s, a, -1]);
    for (const [s, a, lead] of towns)
      for (let i = 0, n = 0; i < 90 && n < 13; i++) {
        const b = i * 2.4 + q(),
          r = 2.2 + 2.3 * Math.sqrt(i),
          p = spot(s + Math.sin(b) * r, a + Math.cos(b) * r, 0);
        if (!free(p, 3) || this.birds.some(o => o.home.distanceToSquared(p) < 9)) continue;
        this.birds.push(walker(p, lead));
        n++;
      }
    OPEN.forEach(([s, a, long, wide], lead) => {
      for (let i = 0, n = 0; i < 60 && n < 4; i++) {
        const k = q() < 0.5 ? -1 : 1,
          p = spot(s + (q() * 2 - 1) * long, a + k * (wide + 5 + q() * 6), 0);
        if (!free(p, 5) || this.slugs.some(o => o.home.distanceToSquared(p) < 90) || this.birds.some(o => o.home.distanceToSquared(p) < 30)) continue;
        this.slugs.push(walker(p, lead));
        n++;
      }
    });
  }
  reset(s: number) {
    for (const w of [...this.birds, ...this.slugs]) {
      w.pos.copy(w.home);
      w.to.copy(w.home);
      Object.assign(w, { at: 'home', v: 0, flat: 0, t: 0 });
    }
    for (const [i, p] of this.pods.entries()) Object.assign(p, { t: -(i % PODS) * 1.1, long: 1, blew: true, down: true, high: 0 });
    const f = this.flock;
    spot(s + 330, 30, 52, f.home);
    f.mode = 'round';
    f.t = 0;
    f.at.copy(f.home);
    for (const b of this.slots) b.was.copy(b.at.copy(f.at).add(b.off));
  }

  update(dt: number, k: PlayerSkiff, furrows: Furrows) {
    this.brayed -= dt;
    this.barked -= dt;
    let up = 0;
    for (const w of this.birds) up += +this.walk(w, dt, k, furrows, SHY.penguin, 27, 1);
    if (up > 2 && this.brayed < 0) {
      this.brayed = 2.5;
      this.audio.bray(k.pos.x + k.vel.x * 0.4, k.pos.z + k.vel.z * 0.4, up);
    }
    for (const w of this.slugs) this.walk(w, dt, k, furrows, SHY.seal, 13, 2.2);
    this.show(this.birds, this.penguins, 1.25, k.pos.z);
    this.show(this.slugs, this.seals, 1.5, k.pos.z);
    this.fly(dt, k);
    this.breathe(dt, k, furrows);
  }
  /** One that walks. Says whether it has just been startled. */
  private walk(w: Walker, dt: number, k: PlayerSkiff, furrows: Furrows, shy: number, fast: number, heavy: number) {
    const dz = w.pos.z - k.pos.z;
    if (dz > 260 || dz < -700) return false;
    const dx = w.pos.x - k.pos.x,
      off = Math.hypot(dx, dz),
      scared = !k.dead && off < shy && k.speed > 12 && k.pos.y - SEA < 46;
    let woken = false;
    w.wait -= dt;
    w.t += dt;
    if (w.at === 'home') {
      if (scared && (w.t > 0.4 || w.flat < 0.2)) {
        woken = true;
        w.at = 'off';
        w.t = 0;
        w.wait = Math.max(0, off / 140 - 0.1) + rand(0, 0.25);
        const l = w.lead >= 0 ? OPEN[w.lead] : null;
        if (l) spot(clamp(along(w.pos.z) + rand(-8, 8), l[0] - l[2], l[0] + l[2]), l[1] + rand(-4, 4), 0, w.to);
        else {
          // aside, out of the way that the ship is going, to wherever there is room
          const flat = Math.hypot(k.vel.x, k.vel.z) || 1,
            side = Math.sign((dx * -k.vel.z + dz * k.vel.x) / flat) || 1;
          for (let i = 0; i < 5; i++) {
            const a = Math.atan2(-k.vel.z * side, k.vel.x * side) + rand(-0.5, 0.5) * (1 + i * 0.6),
              r = rand(22, 40);
            w.to.set(w.pos.x + Math.cos(a) * r, SEA, w.pos.z + Math.sin(a) * r);
            _w.copy(w.pos).lerp(w.to, 0.5).setY(SEA + 2);
            if (this.field.ice.gap(_w, 5) > 4 && this.field.ice.gap(_v.copy(w.to).setY(SEA + 2), 4) > 3) break;
            w.to.copy(w.pos);
          }
        }
      } else if (w.wait < 0 && heavy < 2) {
        // a few steps, and then a while of nothing
        w.wait = rand(3, 9);
        const a = rand(TAU),
          r = rand(0.5, 3.2);
        w.to.set(w.home.x + Math.cos(a) * r, SEA, w.home.z + Math.sin(a) * r);
      }
    } else if (w.at === 'off') {
      if (w.lead >= 0 && this.field.wet(w.pos.x, w.pos.z)) {
        this.plop(w.pos, furrows, 0.5 * heavy);
        w.at = 'under';
        w.t = -rand(5, 9);
        w.v = 0;
      } else if (w.t > 3.4) {
        w.at = 'home';
        w.to.copy(w.pos);
        w.home.copy(w.pos);
        w.wait = rand(2, 6);
        w.t = 0;
      }
    } else if (w.at === 'under') {
      if (w.t > 0 && !scared) {
        // out again in one leap, at the edge nearest to where it lives
        w.at = 'out';
        w.t = 0;
        const l = OPEN[w.lead];
        _v.set(clamp(w.home.x, middle(l[0]) + l[1] - l[3] + 6, middle(l[0]) + l[1] + l[3] - 6), SEA, w.home.z);
        w.pos.copy(_v);
        this.plop(w.pos, furrows, 0.4 * heavy);
      }
    } else if (w.t > 1.1) {
      w.at = 'home';
      w.pos.copy(w.home);
      w.to.copy(w.home);
      w.wait = rand(1, 4);
      w.t = 0;
    }
    // how it gets there
    const tx = w.to.x - w.pos.x,
      tz = w.to.z - w.pos.z,
      far = Math.hypot(tx, tz),
      away = w.at === 'off' && w.wait < 0,
      want = w.at === 'under' || w.at === 'out' ? 0 : away ? (far > 1 ? fast : 0) : far > 0.4 && heavy < 2 ? 1.5 : 0;
    w.v = damp(w.v, want, away ? 5 : 2.4, dt);
    w.flat = damp(w.flat, w.at === 'off' && w.t > w.wait ? +(w.v > 4 || away) : 0, 7, dt);
    if (w.v > 0.2 && far > 0.2) {
      w.yaw += clamp(wrapAngle(Math.atan2(-tx, -tz) - w.yaw), -7 * dt, 7 * dt);
      w.pos.x -= Math.sin(w.yaw) * Math.min(far, w.v * dt);
      w.pos.z -= Math.cos(w.yaw) * Math.min(far, w.v * dt);
      w.gait += w.v * dt * (heavy < 2 ? 2.6 : 0.9);
      if (w.v > 9 && Math.random() < dt * 11) this.fx.puff(w.pos.x, SEA + 0.3, w.pos.z, rand(-2, 2), rand(1, 3.4), rand(-2, 2), rand(0.4, 0.8), rand(0.6, 1.5) * heavy ** 0.5, 0.74, 0.84, 0.96);
    } else if (w.at === 'home' && off < 150) w.yaw += clamp(wrapAngle(Math.atan2(dx, dz) - w.yaw), -1.3 * dt, 1.3 * dt) * (Math.sin(w.gait * 7) > -0.3 ? 1 : 0); // most of them look who is coming
    if (woken && heavy > 2 && this.barked < 0) {
      this.barked = 3;
      this.audio.bark(w.pos.x, w.pos.z);
    }
    return woken;
  }
  private show(all: Walker[], { mesh, how }: Herd, size: number, z0: number) {
    // those that are too far off to be made out are left out
    let n = 0;
    for (const [i, w] of all.entries()) {
      const off = w.pos.z - z0;
      if (w.at === 'under' || off > 110 || off < -480) continue;
      let y = SEA,
        x = w.pos.x,
        z = w.pos.z,
        tip = 0;
      if (w.at === 'out') {
        const t = Math.min(1, w.t / 0.9);
        x = lerp(w.pos.x, w.home.x, t);
        z = lerp(w.pos.z, w.home.z, t);
        y += Math.sin(Math.min(1, t * 1.02) * Math.PI) * 5.5 - 2.2 * (1 - t);
        tip = 0.7 * Math.cos(t * Math.PI);
      }
      mesh.setMatrixAt(n, _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tip, w.yaw, 0)), _s.setScalar(size * (0.86 + 0.28 * ((i * 0.618) % 1)))));
      how.setXYZW(n++, w.gait % TAU, clamp(w.v / 1.5, 0, 1), (i * 0.37) % 1, w.flat);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
  }

  /* ---------- terns ---------- */
  private fly(dt: number, k: PlayerSkiff) {
    const f = this.flock,
      { ice } = this.field,
      ahead = k.pos.z - f.at.z;
    f.t += dt;
    if (f.mode === 'round') {
      // round over the ice, until somebody comes by
      const a = f.t * 0.6;
      _v.set(f.home.x + Math.cos(a) * 48, f.home.y + 7 * Math.sin(a * 1.7), f.home.z + Math.sin(a) * 48);
      if (!k.dead && ahead < 130 && ahead > -40 && k.speed > 20) {
        f.mode = 'with';
        f.t = 0;
        f.side = Math.sign(f.at.x - k.pos.x) || 1;
        this.audio.flush(f.at.x, f.at.z, 6);
      } else if (ahead < -160) this.move(k);
    } else if (f.mode === 'with') {
      // beside the ship and a little ahead, where one can look at them
      const v = Math.max(30, k.speed);
      _v.copy(k.pos).addScaledVector(k.vel, 0.35).add(_w.set(f.side * (27 + 5 * Math.sin(f.t * 0.9)), 9 + 4 * Math.sin(f.t * 1.3), -14 - v * 0.1));
      if (f.t > 8 || k.dead) {
        f.mode = 'off';
        f.t = 0;
      }
    } else {
      _v.copy(f.at).add(_w.set(f.side * 60, 34, -46));
      if (f.t > 5) this.move(k);
    }
    const d = _w.subVectors(_v, f.at),
      l = d.length() || 1,
      v = f.mode === 'round' ? 24 : f.mode === 'with' ? Math.min(k.speed + l * 1.6, 190) : 62;
    f.vel.lerp(d.multiplyScalar(v / Math.max(l, f.mode === 'with' ? 8 : 1)), 1 - Math.exp(-dt * (f.mode === 'with' ? 3.4 : 1.5)));
    f.at.addScaledVector(f.vel, dt);
    // over the ice rather than into it
    for (let i = 0; i < 2; i++)
      ice.about(f.at, 20, b => {
        const g = b.far(f.at);
        if (g < 15) f.at.addScaledVector(b.out(f.at, _n), (15 - g) * Math.min(1, dt * 6));
      });
    f.at.y = clamp(f.at.y, SEA + 14, SEA + 150);
    const { mesh, how } = this.terns,
      yaw = Math.atan2(-f.vel.x, -f.vel.z),
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (const [i, b] of this.slots.entries()) {
      const wob = f.t * b.quick + i * 1.7,
        ox = b.off.x + 1.6 * Math.sin(wob * 1.1),
        oz = b.off.z + 1.8 * Math.cos(wob * 0.8);
      _v.set(f.at.x + ox * c + oz * s, f.at.y + b.off.y + 1.2 * Math.sin(wob * 1.6), f.at.z - ox * s + oz * c);
      b.at.lerp(_v, 1 - Math.exp(-dt * 5 * b.quick));
      _w.subVectors(b.at, b.was).divideScalar(Math.max(dt, 1e-3));
      b.was.copy(b.at);
      const flat = Math.hypot(_w.x, _w.z),
        way = flat > 1 ? Math.atan2(-_w.x, -_w.z) : yaw,
        bank = clamp(wrapAngle(way - how.getZ(i)) * 9, -0.8, 0.8),
        glide = smooth(0.35, 0.8, Math.sin(wob * 0.5 + i));
      b.beat += dt * lerp(15, 4, glide) * b.quick;
      mesh.setMatrixAt(i, _m.compose(b.at, _q.setFromEuler(_e.set(clamp(Math.atan2(_w.y, flat + 4), -0.6, 0.6), way, bank)), _s.setScalar(1.15)));
      how.setXYZW(i, b.beat % TAU, 1 - glide * 0.8, damp(how.getZ(i), way, 8, dt), 0);
    }
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
  }
  /** Somewhere else, further on. */
  private move(k: PlayerSkiff) {
    const f = this.flock,
      s = Math.min(along(k.pos.z) + f.on, 5250);
    spot(s, rand(-60, 60), rand(44, 66), f.home);
    f.mode = 'round';
    f.t = 0;
    f.at.copy(f.home);
    for (const b of this.slots) b.was.copy(b.at.copy(f.at).add(b.off));
  }

  /* ---------- narwhals ---------- */
  private breathe(dt: number, k: PlayerSkiff, furrows: Furrows) {
    const { mesh, how } = this.whales;
    for (const [i, w] of this.pods.entries()) {
      const [s, a, long, wide] = OPEN[w.lead],
        mid = spot(s, a, 0, _v),
        off = k.pos.z - mid.z;
      let y = -1e3,
        pitch = 0,
        z = 0;
      if (off < 560 && off > -160) {
        w.t += dt;
        if (w.t >= w.long) {
          // down again, and along to somewhere else before the next breath. They show off a little when somebody is coming
          const near = off > 30 && off < 330 && Math.random() < 0.55;
          w.t = -rand(0.7, 3.2);
          w.high = near ? rand(7, 12) : rand(1.2, 2.4);
          w.long = near ? 2.1 + w.high * 0.045 : 2.9;
          w.way = Math.random() < 0.5 ? 1 : -1;
          const run = near ? 32 : 20;
          w.from = rand(-long + 8, long - 8 - run) + (w.way < 0 ? run : 0);
          w.side = (((i % PODS) - 1) * (wide - 8)) / 1.8 + rand(-2, 2);
          w.blew = w.down = false;
        }
        if (w.t >= 0) {
          const t = w.t / w.long,
            run = w.high > 4 ? 32 : 20;
          z = w.from + w.way * run * t;
          y = -3.4 + (w.high + 3.4) * 4 * t * (1 - t);
          pitch = Math.atan2(((w.high + 3.4) * 4 * (1 - 2 * t)) / w.long, run / w.long);
          const x = mid.x + w.side,
            at = _w.set(x, SEA, mid.z + z);
          if (!w.blew && y > -0.6) {
            w.blew = true;
            this.plop(at, furrows, w.high > 4 ? 2.6 : 1.2);
            if (w.high < 4) {
              // its breath stands over it
              for (let n = 0; n < 9; n++) this.fx.puff(x + rand(-0.3, 0.3), SEA + 1.6, at.z, rand(-1.4, 1.4), rand(5, 11), rand(-1.4, 1.4), rand(0.9, 1.6), rand(0.9, 2.1), 0.72, 0.82, 0.92);
            }
            if (Math.abs(off) < 300 && i % PODS === 0) this.audio.spoutBreath(x, at.z);
          }
          if (!w.down && t > 0.6 && y < 0.3) {
            w.down = true;
            this.plop(at, furrows, w.high > 4 ? 3 : 1);
          }
        }
        mesh.setMatrixAt(i, _m.compose(_p.set(mid.x + w.side, SEA + y, mid.z + z), _q.setFromEuler(_e.set(pitch, w.way > 0 ? Math.PI : 0, 0)), _s.setScalar(y < -900 ? 0.0001 : 1)));
        // bent as its path is
        how.setXYZW(i, w.t * 5, w.high > 4 ? 0.013 : 0.006, (i * 0.37) % 1, 0);
      } else mesh.setMatrixAt(i, _m.makeScale(0.0001, 0.0001, 0.0001));
    }
    mesh.instanceMatrix.needsUpdate = how.needsUpdate = true;
  }
  /** Something has gone into the water, or come out of it. */
  private plop(p: THREE.Vector3, furrows: Furrows, k: number) {
    furrows.hole(p, Math.min(1, k), 1.2 + k * 1.4, true);
    for (let i = 0; i < 5 + 7 * k; i++) {
      const a = rand(TAU),
        r = rand(0.3, 1) * k ** 0.5;
      this.fx.puff(p.x + Math.cos(a) * r, SEA + 0.3, p.z + Math.sin(a) * r, Math.cos(a) * r * 3, rand(3, 7) * k ** 0.5, Math.sin(a) * r * 3, rand(0.4, 0.9), rand(0.4, 1) * k ** 0.5, 0.78, 0.9, 0.98);
    }
    this.audio.splish(p.x, p.z, Math.min(1.6, 0.4 + k * 0.4));
  }
}

/* ---------- what they look like, and how they move: aDo is explained with each ---------- */
/** How far on in its step, how fast, a number of its own, how far down on its belly. */
const WADDLE = `
  float gait = aDo.x, quick = aDo.y, own = aDo.z, flat1 = aDo.w, kind = aPart.x; vec2 pivot = aPart.yz;
  if (kind == 1.) { float s = sign(position.x), a = max(.12 * quick + .16 * max(0., sin(uTime * 2.1 + own * 50.) - .8) * 5., flat1 * .95); transformed.xy = turned(transformed.xy - vec2(s * .42, 1.9), s * a) + vec2(s * .42, 1.9); }
  else if (kind == 2.) { float l = max(0., sin(gait + aPart.w)) * quick * (1. - flat1); transformed.y += l * .22; transformed.z -= l * .24 - flat1 * .4; }
  else if (kind == 3.) { transformed.xz = turned(transformed.xz, .55 * sin(uTime * .6 + own * 30.) * (1. - flat1)); float bow = smoothstep(.7, .9, sin(uTime * .31 + own * 44.)) * .6 - flat1 * .75; transformed.yz = turned(transformed.yz - pivot, -bow) + pivot; }
  transformed.xy = turned(transformed.xy, sin(gait) * .15 * quick * (1. - flat1));
  transformed.yz = turned(transformed.yz, -1.42 * flat1); transformed.y += .52 * flat1; transformed.z += flat1 * 1.2;
`;
function penguin() {
  const b = new Kit(),
    black = 0x1a2030,
    white = 0xf2f4f6,
    gold = 0xf0a63a;
  // its back and its front are two bodies, one in the other
  b.limb(V(0, 0.16, 0.06), V(0, 1.0, 0.1), 0.34, 0.6, black, 9).limb(V(0, 1.0, 0.1), V(0, 2.1, 0.02), 0.6, 0.4, black, 9).limb(V(0, 2.1, 0.02), V(0, 2.5, 0), 0.4, 0.27, black, 9);
  b.limb(V(0, 0.14, -0.04), V(0, 0.95, -0.14), 0.28, 0.54, white, 9).limb(V(0, 0.95, -0.14), V(0, 2.04, -0.12), 0.54, 0.35, white, 9).limb(V(0, 2.02, -0.12), V(0, 2.28, -0.12), 0.35, 0.22, gold, 8);
  b.tri([[-0.16, 0.25, 0.4], [0.16, 0.25, 0.4], [0, 0.04, 0.78]], black);
  b.as(NECK, 2.45, 0).limb(V(0, 2.42, 0.03), V(0, 2.82, 0), 0.28, 0.29, black, 8).limb(V(0, 2.82, 0), V(0, 3.02, 0.0), 0.29, 0.14, black, 8).limb(V(0, 2.8, -0.22), V(0, 2.7, -0.72), 0.1, 0.02, 0x2a2420, 5);
  for (const k of [1, -1]) b.limb(V(0.2 * k, 2.56, -0.04), V(0.22 * k, 2.82, -0.02), 0.11, 0.1, gold, 5);
  for (const [i, k] of [1, -1].entries()) {
    const lay = (t: Tri, hex: number) => b.as(WING).tri(k > 0 ? t : [t[0], t[2], t[1]], hex);
    lay([[0.44 * k, 2.0, -0.2], [0.66 * k, 1.3, -0.16], [0.46 * k, 2.0, 0.26]], black);
    lay([[0.66 * k, 1.3, -0.16], [0.68 * k, 0.72, 0.1], [0.46 * k, 2.0, 0.26]], black);
    b.as(LEG, 0, 0, i * Math.PI).tri([[0.2 * k - 0.16, 0.05, -0.46], [0.2 * k + 0.16, 0.05, -0.46], [0.2 * k, 0.1, 0.16]], 0x3a3438).limb(V(0.2 * k, 0.3, 0), V(0.2 * k, 0.04, -0.06), 0.12, 0.1, 0x3a3438, 4);
  }
  return b.build();
}
/** The same four. It goes like a caterpillar, and lifts its head to look. */
const SLUMP = `
  float gait = aDo.x, quick = aDo.y, own = aDo.z, z1 = position.z; float look = smoothstep(.1, .6, sin(uTime * .37 + own * 40.)) * (1. - aDo.w);
  float front = smoothstep(.6, -2.4, z1); transformed.y += front * front * (1.1 * look + .25) + .45 * quick * max(0., sin(gait + z1 * 1.1)); transformed.x += .35 * sin(uTime * .8 + own * 20.) * front * look;
  float back = smoothstep(1., 2.8, z1); transformed.y += back * (.35 + .3 * sin(uTime * 1.1 + own * 17.)) * (1. - quick);
  transformed.y *= 1. + .03 * sin(uTime * 1.7 + own * 9.);
`;
function seal() {
  const b = new Kit(),
    grey = 0x77808c,
    pale = 0xc2c8cc,
    dark = 0x2c3038;
  for (const [z0, y0, r0, z1, y1, r1] of [[-2.1, 0.85, 0.36, -1.3, 0.72, 0.6], [-1.3, 0.72, 0.6, -0.2, 0.74, 0.78], [-0.2, 0.74, 0.78, 1, 0.6, 0.62], [1, 0.6, 0.62, 2.1, 0.36, 0.3], [2.1, 0.36, 0.3, 2.6, 0.3, 0.16]] as const) b.limb(V(0, y0, z0), V(0, y1, z1), r0, r1, grey, 9, pale);
  b.limb(V(0, 0.9, -2.0), V(0, 0.98, -2.5), 0.38, 0.33, grey, 8, pale).limb(V(0, 0.96, -2.5), V(0, 0.88, -2.9), 0.32, 0.17, pale, 8).limb(V(0, 0.93, -2.86), V(0, 0.91, -2.98), 0.1, 0.05, dark, 5);
  for (const k of [1, -1]) {
    b.limb(V(0.2 * k, 1.1, -2.66), V(0.22 * k, 1.13, -2.74), 0.075, 0.06, dark, 5);
    b.tri([[0.55 * k, 0.5, -1.1], [1.35 * k, 0.06, -0.5], [0.6 * k, 0.4, -0.4]], dark).tri([[0.1 * k, 0.34, 2.4], [0.62 * k, 0.3, 3.3], [0.08 * k, 0.3, 3.05]], dark);
  }
  return b.build();
}
/** How far on in its stroke, how hard it beats, and two for its own use. */
const FLAP = `
  if (aPart.x == 1.) { float s = sign(position.x), a = abs(position.x), hand = max(0., a - 1.2), beat = sin(aDo.x), late = sin(aDo.x - .8); transformed.y += a * (.16 + .55 * beat * aDo.y) + hand * (.5 * late * aDo.y - .22); transformed.x = s * (a - .12 * a * abs(beat) * aDo.y); }
  transformed.y -= .14 * sin(aDo.x) * aDo.y;
`;
function tern() {
  const b = new Kit(),
    white = 0xf6f8fb,
    grey = 0xb9c4d2;
  b.limb(V(0, 0, -0.75), V(0, 0.02, -0.1), 0.15, 0.24, white, 6).limb(V(0, 0.02, -0.1), V(0, 0, 0.9), 0.24, 0.07, white, 6).limb(V(0, 0.05, -0.72), V(0, 0.05, -1.04), 0.16, 0.12, 0x1c222e, 6).limb(V(0, 0.03, -1.02), V(0, -0.02, -1.45), 0.055, 0.01, 0xe2543a, 4);
  for (const k of [1, -1]) {
    const lay = (t: Tri, hex: number) => b.as(WING).tri(k > 0 ? t : [t[0], t[2], t[1]], hex);
    lay([[0.1 * k, 0.06, -0.38], [1.25 * k, 0.06, -0.62], [1.15 * k, 0.06, 0.02]], grey);
    lay([[0.1 * k, 0.06, -0.38], [1.15 * k, 0.06, 0.02], [0.1 * k, 0.06, 0.3]], white);
    lay([[1.25 * k, 0.06, -0.62], [2.75 * k, 0.06, 0.28], [1.15 * k, 0.06, 0.02]], grey);
    b.as(TAIL).tri([[0, 0.02, 0.7], [0.12 * k, 0.02, 0.95], [0.3 * k, 0.02, 1.85]], white);
  }
  return b.build();
}
/** How far on, how much it is bent, a number of its own. */
const ROLL = `
  float z1 = position.z; transformed.y -= z1 * z1 * aDo.y; if (aPart.x == 4.) transformed.y += sin(aDo.x + z1 * .5) * .5 * smoothstep(4., 8., z1); transformed.y += sin(aDo.x - z1 * .4) * .12 * smoothstep(-2., 7., z1);
`;
function narwhal() {
  const b = new Kit(),
    back = 0x6a7c8c,
    pale = 0xdfe6ea,
    bone = 0xf2e8cc;
  for (const [z0, y0, r0, z1, y1, r1] of [[-6.2, 0.05, 0.55, -5.4, 0.12, 1.05], [-5.4, 0.12, 1.05, -3.2, 0.05, 1.5], [-3.2, 0.05, 1.5, 0, 0, 1.62], [0, 0, 1.62, 3.4, 0.05, 1.1], [3.4, 0.05, 1.1, 6, 0.1, 0.46]] as const) b.limb(V(0, y0, z0), V(0, y1, z1), r0, r1, back, 11, pale);
  b.as(TAIL).limb(V(0, 0.1, 6), V(0, 0.1, 7.4), 0.46, 0.2, back, 8, pale);
  for (const k of [1, -1]) {
    b.as(TAIL).tri([[0.1 * k, 0.14, 6.7], [2.1 * k, 0.1, 8.1], [0, 0.1, 7.9]], back);
    b.as(BODY).tri([[1.15 * k, -0.7, -3.3], [2.5 * k, -1.35, -1.6], [1.25 * k, -0.9, -2]], back).limb(V(0.82 * k, 0.32, -5.3), V(0.86 * k, 0.34, -5.36), 0.13, 0.1, 0x10141a, 5);
    // dapples
    for (const [x, y, z, r] of [[0.9, 1.15, -2.2, 0.36], [0.7, 1.32, 0.2, 0.42], [1.25, 0.86, 1.2, 0.3], [0.5, 1.22, 2.1, 0.28], [1.2, 0.95, -0.9, 0.26]]) b.tri([[x * k, y + 0.06, z - r], [(x + r * 0.7) * k, y - 0.26, z], [x * k, y + 0.06, z + r]], pale);
  }
  // the ridge, and the tusk with its thread
  b.tri([[0, 1.5, -0.6], [0, 1.86, 0.8], [0, 1.3, 2.6]], back);
  const N = 9;
  for (let i = 0; i < N; i++) {
    const at = (t: number) => V(0.24 + 0.07 * Math.sin(t * 22), 0.02 + 0.07 * Math.cos(t * 22), -6.2 - 6.6 * t),
      r = (t: number) => 0.2 * (1 - t) + 0.03;
    b.limb(at(i / N), at((i + 1) / N), r(i / N) * 1.12, r((i + 1) / N) * 0.9, i % 2 ? bone : 0xd9cba4, 6);
  }
  return b.build();
}
const _p = V(),
  _w = V(),
  _v = V(),
  _n = V(),
  _s = V(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ');
