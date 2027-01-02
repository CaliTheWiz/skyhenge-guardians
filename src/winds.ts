/* SKYHENGE GUARDIANS / winds.ts
   The Halo's wind: what it looks like, and what it does.
     Gun    pairs of rings that fly through one another, go on through whoever they hit and knock them into things
     Bomb   a whirlwind that walks to them, carries them round and up, and hurls them out as it goes
     Space  the sail thrown back: shots go round in it, and then a gust blows them and whoever is near away
     Boost  a tunnel of wind ahead of the bow that flings aside what is in it
   Who is thrown is only ever light enough to throw: turrets, crystals and bosses stay where they are and are hurt instead. What is thrown
   flies until it meets rock or one of its own, and breaks on that.

   What the air itself looks like is in vapour.ts. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wider, harder } from './config';
import type { GameManager } from './main';
import type { Bomb, Target } from './types';
import { GOLD, Gust, LIGHT, STORM, PIPE, STANDS, TALL, girth, grit, lightOf, pipe } from './vapour';

export const WIND = {
  // the rings
  pace: 128,
  wide: [1.5, 3.3], // metres across the middle of one as it leaves, and after `reach` seconds
  knock: 42, // metres a second it sends off what it hits
  // being thrown
  drag: 2.6,
  rest: 10, // slower than this it has hold of itself again
  crash: 7, // what it costs to meet rock, or one of its own, which pays the same
  heavy: 0.34, // how much of a throw a brute takes
  // the whirlwind
  tall: TALL,
  far: 22, // metres from its middle that it draws them in, at its plain size
  walk: 15, // metres a second it goes after them
  sees: 70,
  every: 0.3,
  burns: [1.4, 2.6, 5], // each of those: what it carries, what is too heavy to carry, and the Titan's core
  hurl: 66,
  stands: 3, // seconds
  landing: 8, // what coming down costs one that met nothing
  // the gust as the sail lets go
  gust: 46,
  gustWide: 0.8, // cosine of half its angle
  gustHit: 5,
  // the tunnel
  front: 170, // metres a second its far end runs out
  sweep: 46,
  sweepHit: 5,
  long: 62,
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _e = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, -1);

/* ---------------- how it looks ---------------- */
/** Leaves of gold, jade and rose, carried round in a whirlwind and then let go. All of it is worked out on the graphics card. */
const LEAVES = 110;
let leafy: THREE.InstancedBufferGeometry | null = null;
function leaves(scene: THREE.Object3D) {
  if (!leafy) {
    const g = (leafy = new THREE.InstancedBufferGeometry()),
      r = seeded(8),
      q = new Float32Array(LEAVES * 4).map(() => r());
    // a leaf folded along its rib and curled at the tip: four points down the rib, and three down each side
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.16, -1.1, 0, 0, -0.45, 0, -0.04, 0.3, 0, 0.12, 1, 0.3, 0.16, -0.6, 0.44, 0.16, 0, 0.26, 0.14, 0.62, -0.3, 0.16, -0.6, -0.44, 0.16, 0, -0.26, 0.14, 0.62], 3));
    g.setIndex([0, 1, 4, 1, 5, 4, 1, 2, 5, 2, 6, 5, 2, 3, 6, 0, 7, 1, 1, 7, 8, 1, 8, 2, 2, 8, 9, 2, 9, 3]);
    g.setAttribute('aQ', new THREE.InstancedBufferAttribute(q, 4));
  }
  const m = new THREE.Mesh(
    leafy,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { ...LIGHT, uT: { value: 0 }, uK: { value: 0 }, uGone: { value: -1 } },
      vertexShader: `
        attribute vec4 aQ;
        uniform float uT,uK,uGone;
        varying vec3 vC,vP,vL;
        ${STANDS}
        void main(){
          float h=fract(aQ.y+uT*.16*(.5+aQ.z)), a=aQ.x*6.28318-uT*(7.5-4.*h), r=girth(h)*(.95+aQ.z*.55), out_=max(uGone,0.);
          vec3 p=sway(h,uT)+vec3(cos(a)*r,h*${WIND.tall.toFixed(1)},sin(a)*r);
          p+=vec3(cos(a),.25,sin(a))*(34.+30.*aQ.z)*(1.-exp(-out_*3.))-vec3(0.,9.,0.)*out_*out_;
          vec3 w=vec3(uT*5.+aQ.x*40.,uT*4.+aQ.y*40.,aQ.z*40.), v=position*(.6+aQ.w*1.1)*uK*(1.-smoothstep(.5,1.1,out_));
          v.yz=mat2(cos(w.x),sin(w.x),-sin(w.x),cos(w.x))*v.yz;
          v.xz=mat2(cos(w.y),sin(w.y),-sin(w.y),cos(w.y))*v.xz;
          float k=aQ.w*4.;
          vC=k<1.?vec3(.95,.58,.12):k<2.?vec3(.36,.66,.36):k<3.?vec3(.92,.42,.5):vec3(.95,.86,.62);
          vL=position;
          vec4 q=modelMatrix*vec4(p+v,1.);
          vP=q.xyz;
          gl_Position=projectionMatrix*viewMatrix*q;
        }`,
      fragmentShader: `
        uniform vec3 uSun,uSunC,uSkyC;
        varying vec3 vC,vP,vL;
        void main(){
          vec3 n=normalize(cross(dFdx(vP),dFdy(vP))), L=uSun, v=normalize(cameraPosition-vP);
          if(dot(n,v)<0.) n=-n;
          float sun=dot(n,L), rib=smoothstep(.03,.0,abs(vL.x)), vein=smoothstep(.75,1.,sin((vL.z+abs(vL.x)*1.1)*26.));
          // the sun shines through a leaf that is turned away from it
          vec3 c=vC*(uSkyC*.4+uSunC*.95*max(sun,0.))+vC*vC*uSunC*max(-sun,0.)*1.1+pow(max(dot(n,normalize(L+v)),0.),30.)*.5;
          gl_FragColor=vec4(c*(1.-.22*vein)+vC*rib*.25,1.);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.visible = false;
  scene.add(m);
  return m;
}

/** A whirlwind: at the nose and in the air a small one lying along the way it goes, and where it lands it stands up. */
export class Twister {
  private readonly g = new THREE.Group();
  private readonly wall: Gust;
  private readonly crown: Gust;
  private readonly leaf: ReturnType<typeof leaves>;
  /** Where its foot is, and how the air round it shimmers: see `bend` in main.ts. */
  readonly pos = new THREE.Vector3();
  haze = 0;
  reach = 0;
  private live = false;
  private gone = -1;
  t = rand(40);
  constructor(scene: THREE.Scene) {
    this.wall = new Gust(this.g, 'whirl');
    this.crown = new Gust(this.g, 'ring', 3);
    this.crown.make = 1.25;
    this.crown.put(new THREE.Vector3(0, TALL * 0.86, 0), new THREE.Quaternion().setFromUnitVectors(Z, Y), 15);
    this.leaf = leaves(this.g);
    this.g.visible = false;
    // its parts are shown and hidden together, so that their shaders are built with everything else while the game loads
    this.wall.shown = this.leaf.visible = true;
    scene.add(this.g);
  }
  begin() {
    this.live = true;
    this.gone = -1;
    this.leaf.material.uniforms.uGone.value = -1;
  }
  /** Drilling along `way`, its mouth first. `k` is how long it is, in metres. */
  fly(p: THREE.Vector3, way: THREE.Vector3, k: number) {
    this.g.quaternion.setFromUnitVectors(Y, _a.copy(way).normalize());
    this.g.position.copy(p).addScaledVector(_a, -k * 0.5);
    this.g.scale.setScalar(Math.max(1e-3, k / WIND.tall));
    this.show(1, 2.2);
    this.haze = 0;
  }
  /** Standing on `foot`, `k` of the way up, `big` times its plain size. */
  stand(foot: THREE.Vector3, up: THREE.Quaternion, k: number, big: number, tall = 1) {
    this.pos.copy(foot);
    this.g.quaternion.copy(up);
    this.g.position.copy(foot);
    this.g.scale.set(big * k, big * tall * lerp(0.25, 1, k), big * k);
    this.show(smooth(0, 0.3, k), 1);
    this.haze = k * 0.8;
    this.reach = 13 * big;
  }
  private a = 1;
  private show(a: number, leaf: number) {
    this.a = a;
    this.crown.set(this.t * 0.35, a);
    this.g.visible = true;
    this.wall.set(this.t, a);
    this.leaf.material.uniforms.uK.value = leaf;
  }
  /** How much power is in it, what the air in it is dyed, and whether a storm turns round its mouth. */
  dress(might: number, tint: readonly [number, number, number], crown: boolean) {
    this.wall.might = might;
    this.crown.might = might * 0.7;
    this.wall.tint(tint);
    this.crown.tint(tint);
    this.crown.shown = crown;
  }
  /** It lets go: its walls fly apart, and its leaves with them. */
  die() {
    if (this.live) this.gone = 0;
  }
  hide() {
    this.live = this.g.visible = false;
    this.haze = 0;
  }
  update(dt: number) {
    if (!this.live) return;
    this.t += dt;
    this.wall.set(this.t, this.a);
    this.crown.set(this.t * 0.35, this.a);
    this.leaf.material.uniforms.uT.value = this.t;
    if (this.gone < 0) return;
    this.gone += dt;
    if (this.gone > 1.1) return this.hide();
    const k = smooth(0, 0.45, this.gone);
    this.leaf.material.uniforms.uGone.value = this.gone;
    this.a = 1 - k;
    this.g.scale.x = this.g.scale.z *= 1 + dt * 2.2 * (1 - k);
    this.haze = (1 - k) * 0.8;
  }
}

/* ---------------- what it does ---------------- */
/** A pair of rings on its way. */
export interface Pair {
  readonly rings: readonly [Gust, Gust];
  /** How many of them are left, and how the gun makes it look: how much power is in it, and what burns in it. */
  left: number;
  might: number;
  make: number;
  tint: readonly [number, number, number];
  glow: readonly [number, number, number];
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: Target | null;
  age: number;
  life: number;
  /** Seconds since it met rock, or below 0. */
  spent: number;
  big: number;
  readonly met: Set<Target>;
}
interface Flung {
  readonly v: THREE.Vector3;
  t: number;
  /** What it costs it to crash, and to come down without. */
  crash: number;
  fall: number;
}
/** What wind can carry. */
export const light = (c: Target): c is Extract<Target, { kind: 'drone' | 'flanker' | 'turret' | 'brute' }> => c.kind === 'drone' || c.kind === 'flanker' || c.kind === 'brute';

/** One tunnel: how far it reaches now, how much of it shows, and the way it runs. */
export class Tube {
  private readonly wall: ReturnType<typeof pipe>;
  private readonly flecks: ReturnType<typeof grit>;
  private shown = 0;
  private reach = 1;
  private readonly late = new THREE.Vector3(0, 0, -1);
  readonly aim = new THREE.Vector3(0, 0, -1);
  long = 0;
  might = 0;
  /** How many bands wind down it, and how wide it is to a plain one. */
  rifled = 0;
  wide = 1;
  tint: readonly [number, number, number] = STORM[0];
  /** How far to the ship's side it begins. */
  aside = 0;
  constructor(scene: THREE.Scene, n: number, walls = 3) {
    this.wall = pipe(scene, walls);
    this.flecks = grit(scene, 'pipe', 0, n);
  }
  hide() {
    this.long = this.shown = 0;
    this.wall.visible = this.flecks.visible = false;
  }
  /** It bends after the view, as a hose does. */
  paint(dt: number, clock: number, from: THREE.Vector3, open: boolean) {
    const { wall, flecks, aim, late } = this;
    this.shown = damp(this.shown, open ? 1 : 0, open ? 9 : 7, dt);
    wall.visible = flecks.visible = this.shown > 0.02;
    if (!wall.visible) {
      this.reach = 1;
      late.copy(aim);
      return;
    }
    late.lerp(aim, 1 - Math.exp(-6 * dt)).normalize();
    if (late.dot(aim) < 0.5) late.copy(aim);
    if (open) this.reach = damp(this.reach, this.long, 20, dt);
    _q.setFromUnitVectors(Z, aim);
    wall.material.uniforms.uRifle.value = this.rifled;
    wall.material.uniforms.uTint.value.setRGB(...this.tint);
    for (const m of [wall, flecks]) {
      const u = m.material.uniforms;
      m.position.copy(from).addScaledVector(_e.set(-aim.z, 0, aim.x), this.aside);
      m.quaternion.copy(_q);
      u.uLong.value = this.reach;
      u.uA.value = this.shown;
      u.uT.value = clock;
      u.uMight.value = this.might;
      u.uWide.value = this.wide;
    }
    _q.invert();
    wall.material.uniforms.uBend.value.copy(late).sub(aim).multiplyScalar(this.reach * 0.8).applyQuaternion(_q);
    flecks.material.uniforms.uBend.value.copy(wall.material.uniforms.uBend.value);
  }
}

export class Winds {
  private readonly pairs: Pair[];
  private next = 0;
  private readonly flung = new Map<Target, Flung>();
  /** The tunnel: how far it reaches now, how much of it shows, and who it has already met. */
  private readonly tubes: readonly Tube[];
  get long() {
    return this.tubes[0].long;
  }
  private readonly swept = new Set<Target>();
  private readonly puff: Gust;
  private puffT = 9;
  private readonly puffAt = new THREE.Vector3();
  private readonly puffTo = new THREE.Vector3(0, 0, -1);
  private clock = 0;
  /** What a hit leaves: where, how wide, and how long ago. */
  private readonly bursts: { readonly m: Gust; readonly p: THREE.Vector3; readonly q: THREE.Quaternion; readonly v: THREE.Vector3; t: number; time: number; wide: number }[];
  private nextBurst = 0;
  private readonly arms: Gust;
  /** How many shots this catch has sent off. */
  private sent = 0;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.pairs = Array.from({ length: 11 }, (_, i) => ({
      rings: [new Gust(scene, 'ring', i), new Gust(scene, 'ring', i + 0.5)],
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: null,
      age: 0,
      life: 0,
      spent: -1,
      big: 1,
      left: 2,
      might: 0,
      make: 0,
      tint: STORM[0],
      glow: GOLD,
      met: new Set<Target>(),
    }));
    this.tubes = [new Tube(scene, 110), new Tube(scene, 40, 2), new Tube(scene, 40, 2)];
    this.puff = new Gust(scene, 'gust');
    this.bursts = Array.from({ length: 6 }, (_, i) => ({ m: new Gust(scene, 'burst', i), p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), t: 9, time: 1, wide: 1 }));
    this.arms = new Gust(scene, 'draw');
  }
  reset() {
    for (const q of this.pairs) this.stop(q);
    this.flung.clear();
    this.swept.clear();
    for (const t of this.tubes) t.hide();
    this.puffT = 9;
    this.puff.shown = this.arms.shown = false;
    for (const b of this.bursts) ((b.t = 9), (b.m.shown = false));
  }
  /** Bands spring out at `p`, flat on to `way`, which is where what hit came along. */
  burst(p: THREE.Vector3, way: THREE.Vector3, wide: number, time = 0.38, drift = 0) {
    const b = this.bursts[(this.nextBurst = (this.nextBurst + 1) % this.bursts.length)],
      fx = this.game.fx;
    b.t = 0;
    b.time = time;
    b.wide = wide;
    b.v.copy(way).multiplyScalar(drift);
    b.p.copy(p);
    b.q.setFromUnitVectors(Z, _e.copy(way).normalize());
    for (let i = 0; i < 16; i++) {
      const a = rand(TAU),
        v = (rand(3, 7) * wide) / time / 3;
      _e.set(Math.cos(a) - Math.sin(a) * 0.5, Math.sin(a) + Math.cos(a) * 0.5, rand(-0.5, 0.4)).applyQuaternion(b.q);
      fx.spark(p.x, p.y, p.z, _e.x * v, _e.y * v, _e.z * v, rand(0.35, 0.8), rand(0.08, 0.2), 2.6, 1.5, 0.4, 4, 2.4);
    }
  }
  stop(q: Pair) {
    if (q.life > 0) this.game.ways.scoops.gone(q);
    q.life = 0;
    q.spent = -1;
    q.met.clear();
    for (const r of q.rings) r.shown = false;
  }
  private pair(life: number) {
    const q = this.pairs[(this.next = (this.next + 1) % this.pairs.length)];
    this.stop(q);
    q.age = 0;
    q.life = life;
    q.left = 2;
    q.big = 1;
    this.game.ways.scoops.dress(q);
    return q;
  }
  /** One ring by itself, from `p` to somebody. */
  lone(p: THREE.Vector3, t: Target, met: readonly Target[]) {
    const q = this.pair(1.1);
    q.p.copy(p);
    q.v.copy(t.pos).sub(p).setLength(WIND.pace * 0.8);
    q.t = t;
    q.left = 1;
    for (const c of met) q.met.add(c);
  }

  /* the gun */
  /** Held, it lets a pair go again and again. */
  fire() {
    const g = this.game,
      s = g.skiff,
      st = s.st;
    if (!g.inp.fire || s.dead || s.fireT > 0) return;
    s.fireT = g.over ? st.overGap : st.fireGap;
    s.puffT = 0;
    s.recoil = 0.8;
    g.shots++;
    const from = _a.copy(s.muzzle[0]).add(s.muzzle[1]).multiplyScalar(0.5),
      dir = g.aimFrom(from, _b),
      pace = WIND.pace + Math.max(0, s.fwd),
      q = this.pair(g.carries(from, st.reach * pace) / pace);
    q.p.copy(from);
    q.v.copy(dir).multiplyScalar(pace);
    q.t = g.lock;
    g.audio.blowRings();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU,
        v = s.vel;
      _c.set(Math.cos(a), Math.sin(a), 0).applyQuaternion(_q.setFromUnitVectors(Z, dir));
      g.fx.spark(from.x + _c.x, from.y + _c.y, from.z + _c.z, _c.x * 9 + dir.x * 40 + v.x, _c.y * 9 + dir.y * 40 + v.y, _c.z * 9 + dir.z * 40 + v.z, 0.25, 0.09, 2.6, 1.9, 0.7, 0, 3);
    }
  }
  private stepPair(q: Pair, dt: number) {
    const g = this.game,
      w = g.world;
    if (q.spent >= 0) {
      q.spent += dt;
      if (q.spent > 0.3) this.stop(q);
      return;
    }
    q.age += dt;
    if (q.age >= q.life) {
      g.ways.scoops.ends(q, _d.copy(q.v).normalize(), false);
      return this.stop(q);
    }
    const pace = q.v.length();
    if (q.t?.alive && !q.met.has(q.t)) {
      _a.copy(q.t.pos);
      if ('vel' in q.t) _a.addScaledVector(q.t.vel as THREE.Vector3, q.p.distanceTo(q.t.pos) / pace);
      q.v.lerp(_a.sub(q.p).setLength(pace), 1 - Math.exp(-8 * dt)).setLength(pace);
    }
    const u = _d.copy(q.v).divideScalar(pace),
      go = pace * dt,
      R = this.radius(q);
    for (const c of g.targets) {
      if (!c.alive || q.met.has(c)) continue;
      const r = Math.sqrt(g.reachOf(c)),
        on = clamp(_a.subVectors(c.pos, q.p).dot(u), 0, go);
      _b.copy(q.p).addScaledVector(u, on);
      if (_b.distanceToSquared(c.pos) > (r + R * 0.9) ** 2 || (c.kind === 'seal' && !g.tunnel.fair(c))) continue;
      q.met.add(c);
      g.hits++;
      _b.lerp(c.pos, 0.6);
      const { scoops } = g.ways;
      if (!scoops.holds(c)) this.knock(c, u, WIND.knock);
      g.shotDir.copy(u);
      g.smite(c, _b.x, _b.y, _b.z, -u.x, -u.z, g.skiff.st.dmg * g.might('gun', c));
      g.audio.ringHit(c.pos.x, c.pos.z);
      this.burst(_b, u, 2.6 + R * 0.7, 0.38, 14);
      scoops.met(q, c, u);
      if (q.life <= 0) return;
    }
    q.p.addScaledVector(u, go);
    g.ways.scoops.carry(q, u, R, dt);
    for (const b of g.bay.barrels) if (b.alive && b.p.distanceTo(q.p) < R + 1) g.bay.light(b, 0.03);
    for (const h of g.bay.shells)
      if (h.hp > 0 && h.p.distanceTo(q.p) < R + 2.5) {
        g.chip(h, 2);
        q.spent = 0;
      }
    const { x, y, z } = q.p,
      rock = w.solid(x, y, z) || w.inGate(x, y, z);
    if (!rock && !w.colliders.some(c => y < c.top && y > c.low && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r * 0.72)) return;
    q.spent = 0;
    g.ways.scoops.ends(q, u, true);
    this.burst(_a.copy(q.p).addScaledVector(u, -1), u, R * 1.9, 0.42);
    if (rock) {
      w.realm?.on && w.realm.chip?.(x, y, z);
      w.warren!.met(x, y, z, 3, g);
    }
    // it bursts on the stone: dust runs out from under it all round
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      _c.set(Math.cos(a), Math.sin(a), 0.5).applyQuaternion(_q.setFromUnitVectors(Z, u));
      g.fx.puff(x - u.x, y - u.y, z - u.z, _c.x * 13, _c.y * 13, _c.z * 13, rand(0.35, 0.6), rand(0.7, 1.3), 0.82, 0.78, 0.7);
    }
  }
  radius(q: Pair) {
    return lerp(WIND.wide[0], WIND.wide[1], Math.min(1, q.age / 0.74)) * q.big;
  }

  /* being thrown */
  /** Sends off what is light enough. */
  knock(c: Target, d: THREE.Vector3, pace: number, crash: number = WIND.crash, fall = 0) {
    if (!light(c) || !c.alive) return;
    let f = this.flung.get(c);
    if (!f) this.flung.set(c, (f = { v: new THREE.Vector3(), t: 0, crash: 0, fall: 0 }));
    f.v.addScaledVector(d, pace * (c.kind === 'brute' ? WIND.heavy : 1)).clampLength(0, 90);
    f.t = 0;
    f.crash = Math.max(f.crash, crash);
    f.fall = Math.max(f.fall, fall);
  }
  private stepFlung(dt: number) {
    const g = this.game,
      w = g.world;
    for (const [c, f] of this.flung) {
      if (!light(c) || !c.alive) {
        this.flung.delete(c);
        continue;
      }
      f.t += dt;
      f.v.multiplyScalar(Math.exp(-WIND.drag * dt));
      const pace = f.v.length();
      if (pace < WIND.rest || f.t > 1.6) {
        this.flung.delete(c);
        if (f.fall) this.hurt(c, f.v, f.fall);
        continue;
      }
      c.held = Math.max(c.held, 0.06); // it has no hold of itself
      _a.copy(c.pos).addScaledVector(f.v, dt);
      _b.copy(_a).addScaledVector(f.v, 2 / pace);
      const { x, y, z } = _b;
      if (w.solid(x, y, z) || w.inGate(x, y, z) || w.colliders.some(o => y < o.top && y > o.low && (x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r)) {
        this.flung.delete(c);
        this.crash(c, _b, f);
        continue;
      }
      c.pos.copy(_a);
      if (Math.random() < dt * 30) g.fx.spark(c.pos.x + rand(-1, 1), c.pos.y + rand(-1, 1), c.pos.z + rand(-1, 1), f.v.x * 0.4, f.v.y * 0.4, f.v.z * 0.4, 0.3, 0.1, 1.9, 1.8, 1.4, 0, 2);
      if (f.t < 0.05) continue;
      const near = Math.sqrt(g.reachOf(c)) * 0.7;
      for (const o of g.targets) {
        if (o === c || !o.alive || o.kind === 'gong' || o.kind === 'seal' || (this.flung.get(o)?.t ?? 9) < 0.3 || o.pos.distanceTo(c.pos) > near + Math.sqrt(g.reachOf(o)) * 0.8) continue;
        this.flung.delete(c);
        this.knock(o, _d.copy(f.v).normalize(), pace * 0.5, 0);
        this.crash(c, _b.copy(c.pos).lerp(o.pos, 0.5), f);
        this.hurt(o, f.v, f.crash);
        break;
      }
    }
  }
  hurt(c: Target, way: THREE.Vector3, dmg: number) {
    const g = this.game,
      { x, y, z } = c.pos;
    if (!c.alive) return;
    g.shotDir.copy(way).normalize();
    g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, dmg);
  }
  /** Something meets something at speed. */
  crash(c: Target, at: THREE.Vector3, f: { readonly v: THREE.Vector3; readonly crash: number }) {
    const g = this.game,
      { x, y, z } = at;
    g.audio.smash(x, z);
    g.fx.flash(x, y, z, 4, 0.12, 2, 1.7, 1.1);
    for (let i = 0; i < 10; i++) g.fx.shard(x, y, z, -f.v.x * 0.25 + rand(-16, 16), -f.v.y * 0.25 + rand(-6, 18), -f.v.z * 0.25 + rand(-16, 16), rand(0.6, 1.2), rand(0.3, 0.7), 0.34, 0.3, 0.36);
    for (let i = 0; i < 5; i++) g.fx.puff(x, y, z, rand(-8, 8), rand(-4, 8), rand(-8, 8), rand(0.5, 0.9), rand(0.9, 1.7), 0.7, 0.66, 0.6);
    this.hurt(c, f.v, f.crash);
  }

  /* the bomb */
  /** It has landed: where it is going to stand. */
  land(b: Bomb) {
    const g = this.game;
    b.well = WIND.stands;
    b.stood = b.age;
    b.life = 9;
    b.v.set(0, 0, 0);
    b.along.set(0, 0, 0); // which way it walks
    const floor = g.world.ground(b.p.x, b.p.z, b.p.y + 2),
      deep = g.world.deep?.on;
    // off the ground it hangs with its middle where it burst
    if (!deep && b.p.y - floor < 40) b.p.y = floor;
    else b.p.addScaledVector(this.up(_a), -WIND.tall * 0.45 * wider(b.n));
    g.audio.whirlHum(b.p.x, b.p.z, b.well);
    g.ways.tempest.landed(b, this.up(_a).clone());
  }
  private up(o: THREE.Vector3) {
    const { deep } = this.game.world;
    return deep?.on ? o.copy(Y).applyQuaternion(deep.orbit.tilt) : o.copy(Y);
  }
  private size(b: Bomb) {
    return wider(b.n) * this.game.ways.tempest.size(b);
  }
  /** One slice of a whirlwind that stands. Until it goes, `b.p` is its foot. */
  turn(b: Bomb, dt: number) {
    const g = this.game,
      w = g.world,
      { tempest } = g.ways,
      big = this.size(b),
      was = b.well,
      R = WIND.far * big,
      up = this.up(_d),
      deep = w.deep?.on,
      tall = this.tall(b, big);
    b.well -= dt;
    b.age += dt;
    // it walks to whoever is nearest and not in it yet
    let near: Target | null = null,
      nd = WIND.sees ** 2;
    for (const c of g.targets) {
      const d = c.alive && !(c.kind === 'seal' && !g.tunnel.fair(c)) ? c.pos.distanceToSquared(b.p) : nd;
      if (d < nd && d > (R * 0.6) ** 2) ((nd = d), (near = c));
    }
    if (tempest.walk(b, near, up, _e, dt)) b.along.copy(_e);
    else {
      if (near) _a.copy(near.pos).sub(b.p).addScaledVector(up, -_a.dot(up)).setLength(WIND.walk);
      else _a.set(0, 0, 0);
      b.along.lerp(_a, 1 - Math.exp(-2.5 * dt));
    }
    if (b.life <= 0) return;
    tempest.turn(b, dt);
    _b.copy(b.p).addScaledVector(b.along, dt);
    const floor = deep ? 0 : w.ground(_b.x, _b.z, b.p.y + 6);
    if (!deep && Math.abs(floor - b.p.y) < 5) _b.y = damp(b.p.y, floor, 8, dt);
    if (!w.solid(_b.x + up.x * 7, _b.y + up.y * 7, _b.z + up.z * 7)) b.p.copy(_b);
    const tick = Math.floor(was / WIND.every) !== Math.floor(b.well / WIND.every);
    for (const c of g.targets) {
      if (!c.alive) continue;
      _a.subVectors(c.pos, b.p);
      const h = _a.dot(up),
        d = _a.addScaledVector(up, -h).length(); // and `_a` is what is left across
      if (d - (c.kind === 'core' ? c.rad : 0) > R || h < -10 || h > tall + 12) continue;
      if (light(c)) {
        // round and up, out at the wall, quicker the lower it is
        this.flung.delete(c);
        c.held = Math.max(c.held, 0.06);
        const to = clamp(h / tall + dt * (c.kind === 'brute' ? 0.14 : 0.3), 0.06, 0.8),
          r = damp(d, girth(to) * big * 1.1, 4, dt);
        if (d < 0.5) _a.set(1, 0, 0);
        _a.normalize().applyAxisAngle(up, -dt * (5.4 - 2.6 * to) * (c.kind === 'brute' ? 0.6 : 1) * smooth(0, 0.5, b.age)).multiplyScalar(r);
        _b.copy(b.p).add(_a).addScaledVector(up, damp(h, to * tall, h / tall > 0.06 && h / tall < 0.8 ? 1e3 : 4, dt));
        if (!w.solid(_b.x, _b.y, _b.z)) c.pos.copy(_b);
      }
      if (!tick) continue;
      g.shotDir.copy(_a).normalize();
      g.smite(c, c.pos.x, c.pos.y, c.pos.z, -g.shotDir.x, -g.shotDir.z, c.kind === 'core' ? WIND.burns[2] * (1 + 0.1 * b.n) : WIND.burns[light(c) ? 0 : 1] * harder(b.n) * g.might('bomb', c));
    }
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && this.within(b, o.p, 12 * big, tall)) g.drones.fizz(o);
    if (tick) {
      for (const q of g.bay.barrels) if (q.alive && this.within(b, q.p, R * 0.8, tall)) g.bay.light(q, 0.1);
      for (const q of g.bay.shells) if (q.hp > 0 && this.within(b, q.p, R * 0.8, tall)) g.chip(q, 2);
    }
    // the dust it raises round its foot
    if (Math.random() < dt * 40) {
      const a = rand(TAU),
        r = rand(2, 7) * big;
      _c.set(Math.cos(a), 0, Math.sin(a));
      if (deep) _c.applyQuaternion(w.deep!.orbit.tilt);
      g.fx.puff(b.p.x + _c.x * r, b.p.y + _c.y * r + 0.6, b.p.z + _c.z * r, _c.z * 15, rand(2, 7), -_c.x * 15, rand(0.5, 0.9), rand(1.2, 2.4), 0.74, 0.68, 0.58);
    }
  }
  private tall(b: Bomb, big: number) {
    const H = WIND.tall * big,
      { world } = this.game;
    return world.deep?.on ? H : Math.min(H, Math.max(8, world.roof(b.p.x, b.p.z, b.p.y + 4) - b.p.y - 2));
  }
  private within(b: Bomb, p: THREE.Vector3, R: number, tall: number) {
    const up = this.up(_c),
      h = _b.subVectors(p, b.p).dot(up);
    return h > -6 && h < tall + 6 && _b.addScaledVector(up, -h).length() < R;
  }
  /** It goes: everybody it carried is thrown out, and its middle is where the blast is. Returns them. */
  hurl(b: Bomb) {
    const g = this.game,
      big = this.size(b),
      tall = this.tall(b, big),
      up = this.up(new THREE.Vector3()),
      out = new Set<Target>();
    g.ways.tempest.hurled(b);
    for (const c of g.targets)
      if (c.alive && light(c) && this.within(b, c.pos, WIND.far * big, tall + 6)) {
        out.add(c);
        _a.subVectors(c.pos, b.p);
        _a.addScaledVector(up, -_a.dot(up)).normalize();
        _b.crossVectors(_a, up); // on the way it was going round
        _a.addScaledVector(_b, 0.5).addScaledVector(up, rand(-0.1, 0.25)).normalize();
        this.knock(c, _a, WIND.hurl * (c.kind === 'brute' ? 1.6 : 1), 2.4 * WIND.crash * harder(b.n) * g.might('bomb', c), WIND.landing * harder(b.n) * g.might('bomb', c));
      }
    b.p.addScaledVector(up, Math.min(tall * 0.4, 13 * big));
    this.burst(b.p, up, 17 * big, 0.75);
    return out;
  }
  /** How a bomb of this kind stands in the picture. */
  paintWhirl(b: Bomb, whirl: Twister, ahead: number) {
    const big = this.size(b);
    const { tempest } = this.game.ways;
    whirl.dress(tempest.might(b), tempest.tint(b), tempest.size(b) > 1);
    if (b.well <= 0) return whirl.fly(_d.copy(b.p).addScaledVector(b.v, ahead), b.v, 5.5 * smooth(0, 0.25, b.age) * (1 + b.n * 0.14));
    const { deep } = this.game.world;
    whirl.stand(b.p, deep?.on ? deep.orbit.tilt : _q.identity(), smooth(0, 0.45, b.age - b.stood), big, this.tall(b, big) / (WIND.tall * big));
  }

  /* the sail */
  /** It swung across, and shakes gold out of the cloth. Nothing that moves the picture: it happens in every turn. */
  crack(k: number, way: number) {
    const g = this.game,
      s = g.skiff,
      S = Math.sin(s.yaw),
      C = Math.cos(s.yaw);
    g.audio.crackSail(k);
    for (let i = 0; i < 12 * k; i++) {
      const v = rand(14, 44);
      g.fx.spark(s.pos.x + rand(-1, 1), s.pos.y + rand(0, 5), s.pos.z + rand(-1, 1), -C * way * v + S * 14 + s.vel.x * 0.5, rand(-5, 7), S * way * v + C * 14 + s.vel.z * 0.5, rand(0.25, 0.5), rand(0.08, 0.16), 2.3, 1.8, 0.8, 4, 2);
    }
  }
  /** It is thrown back. */
  caught() {
    const g = this.game,
      p = g.skiff.pos;
    this.sent = 0;
    g.audio.catches();
    g.rig.shake(0.1);
    // the air is drawn in to it from all round
    for (let i = 0; i < 34; i++) {
      const a = rand(TAU),
        u = rand(-1, 1),
        h = Math.sqrt(1 - u * u),
        r = rand(6, 12);
      _a.set(Math.cos(a) * h, u, Math.sin(a) * h);
      g.fx.spark(p.x + _a.x * r, p.y + 2 + _a.y * r, p.z + _a.z * r, -_a.x * r * 3.4, -_a.y * r * 3.4, -_a.z * r * 3.4, 0.28, rand(0.07, 0.13), 2, 1.9, 1.6, 0, 0);
    }
  }
  /** Where a shot it holds is: they go round in the crescent, closer and closer. `k` is how far on the catch is. */
  cradle(a: number, k: number, p: THREE.Vector3, dt: number) {
    const s = this.game.skiff,
      r = lerp(4, 2.2, k),
      w = a + k * 11;
    _a.set(Math.cos(w) * r, 2.6 + Math.sin(w) * r, 0.4).applyEuler(s.root.rotation).add(s.pos);
    p.lerp(_a, 1 - Math.exp(-(14 + k * 40) * dt));
  }
  /** Who the next shot it lets go of is for: the one aimed at first, and then the others the gust blows toward. */
  share(): Target | null {
    const g = this.game,
      s = g.skiff,
      dir = g.rig.aim,
      all = g.targets.filter(c => {
        if (!c.alive || c === g.lock || c.kind === 'gong' || (c.kind === 'seal' && !g.tunnel.fair(c))) return false;
        const d = _a.subVectors(c.pos, s.pos).length();
        return d < 90 && _a.dot(dir) > d * WIND.gustWide;
      });
    if (g.lock?.alive) all.unshift(g.lock);
    return all.length ? all[this.sent++ % all.length] : null;
  }
  /** And lets go: a gust ahead, with what it caught in it. */
  blow() {
    const g = this.game,
      s = g.skiff,
      dir = _d.copy(g.rig.aim);
    g.audio.blowsBack();
    g.rig.shake(0.22);
    g.rig.punch(5);
    this.puffT = 0;
    this.puffAt.copy(s.pos).y += 1.5;
    this.puffTo.copy(dir);
    const inside = (p: THREE.Vector3, far: number) => {
      const d = _a.subVectors(p, s.pos).length();
      return d < far && _a.dot(dir) > d * WIND.gustWide;
    };
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inside(o.p, WIND.gust * 0.8)) g.drones.deflect(o, s, g.lock);
    for (const c of g.targets) {
      if (!c.alive || !inside(c.pos, WIND.gust + Math.sqrt(g.reachOf(c)))) continue;
      _b.copy(_a).normalize().add(dir).normalize();
      this.knock(c, _b, 62);
      this.hurt(c, _b, WIND.gustHit);
    }
  }

  /* the boost */
  /** The ways a tunnel runs: ahead, and with the upgrade for it one more to each side. */
  private stepTunnel(dt: number) {
    const g = this.game,
      s = g.skiff,
      { funnel } = g.ways,
      on = s.st.drive === 'gale' && s.boosting && !s.dead;
    funnel.step(dt, on);
    if (!on) {
      for (const t of this.tubes) t.long = 0;
      if (this.swept.size) this.swept.clear();
      return;
    }
    this.tubes.forEach((t, i) => {
      if (i && !funnel.barrels) {
        t.long = 0;
        return;
      }
      const dir = funnel.along(i, t.aim),
        most = WIND.long * (i ? 0.8 : 1);
      t.long = Math.min(g.world.span(s.pos, dir, most), t.long + WIND.front * dt);
      const inside = (p: THREE.Vector3, r: number) => {
        const on = _a.subVectors(p, s.pos).addScaledVector(_e.set(-dir.z, 0, dir.x), -t.aside).dot(dir);
        // `_a` is then how far to the side of the middle it is
        return on > -2 && on < t.long && _a.addScaledVector(dir, -on).length() < (PIPE.wide + on * PIPE.more) * t.wide + r;
      };
      for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inside(o.p, 0)) g.drones.fizz(o);
      for (const c of g.targets) {
        if (!c.alive || this.swept.has(c) || (c.kind === 'seal' && !g.tunnel.fair(c)) || !inside(c.pos, Math.sqrt(g.reachOf(c)) * 0.6)) continue;
        this.swept.add(c);
        if (_a.lengthSq() < 0.25) _a.set(-dir.z, 0.4, dir.x);
        _a.normalize().addScaledVector(dir, 0.35).normalize();
        _b.copy(_a);
        g.audio.ringHit(c.pos.x, c.pos.z);
        if (funnel.swallow(c, t, i)) continue;
        this.knock(c, _b, WIND.sweep);
        this.hurt(c, _b, WIND.sweepHit);
      }
      for (const b of g.bay.barrels) if (b.alive && inside(b.p, 0) && b.p.distanceTo(s.pos) > 14) g.bay.light(b, 0.05);
    });
  }
  /** One slice of the world. */
  step(dt: number) {
    for (const q of this.pairs) if (q.life > 0) this.stepPair(q, dt);
    if (this.flung.size) this.stepFlung(dt);
    this.stepTunnel(dt);
  }
  /** Everything in its place for the picture, `ahead` seconds past the last slice. */
  paint(dt: number, ahead: number) {
    const s = this.game.skiff,
      fx = this.game.fx;
    this.clock += dt;
    if (s.dead) {
      // nothing is stepped once the ship is lost: what is in the air blows on, and out
      for (const t of this.tubes) t.long = 0;
      for (const q of this.pairs) {
        if (q.life <= 0) continue;
        q.age += dt;
        if (q.spent >= 0) q.spent += dt;
        else q.p.addScaledVector(q.v, dt);
        if (q.age >= q.life || q.spent > 0.3) this.stop(q);
      }
    }
    lightOf(this.game.world.sun, this.game.world.hemi);
    for (const q of this.pairs) {
      if (q.life <= 0) continue;
      const u = _d.copy(q.v).normalize(),
        R = this.radius(q),
        gone = q.spent >= 0 ? q.spent / 0.3 : 0,
        a = smooth(0, 0.06, q.age) * smooth(q.life, q.life - 0.16, q.age) * (1 - gone);
      _q.setFromUnitVectors(Z, u);
      q.rings.forEach((m, i) => {
        m.shown = i < q.left;
        if (!m.shown) return;
        // they take turns: one draws itself small and slips through the other, which opens to let it
        const w = q.age * 10.5 + i * Math.PI;
        _a.copy(q.p).addScaledVector(q.v, q.spent < 0 ? ahead : 0).addScaledVector(u, Math.sin(w) * 1.5 * R * 0.6);
        m.put(_a, _q, R * (1 + 0.3 * Math.cos(w)) * (1 + gone * 1.3));
        m.set(this.clock, a);
        m.might = q.might;
        m.glow(q.glow);
        m.make = q.make;
        m.tint(q.tint);
      });
      if (q.spent < 0 && dt) {
        const t = rand(TAU);
        _a.set(Math.cos(t) * R, Math.sin(t) * R, 0).applyQuaternion(_q).add(q.p);
        fx.spark(_a.x, _a.y, _a.z, q.v.x * 0.25, q.v.y * 0.25, q.v.z * 0.25, rand(0.2, 0.4), 0.1, 2.6, 1.9, 0.7, 2, 2);
      }
    }
    this.tubes.forEach((t, i) => this.game.ways.funnel.dress(t, i));
    this.tubes.forEach(t => t.paint(dt, this.clock, s.view, t.long > 1 && !s.dead));
    const long = this.long;
    if (long > 1 && !s.dead && dt) {
      // flecks of gold go down it, round and round
      const a = rand(TAU),
        on = rand(4, long * 0.6),
        r = PIPE.wide + on * PIPE.more;
      _q.setFromUnitVectors(Z, this.tubes[0].aim);
      _a.set(Math.cos(a), Math.sin(a), 0);
      _b.set(-_a.y * 26, _a.x * 26, -80).applyQuaternion(_q);
      _a.multiplyScalar(r).setZ(-on).applyQuaternion(_q).add(s.view);
      fx.spark(_a.x, _a.y, _a.z, _b.x + s.vel.x, _b.y + s.vel.y, _b.z + s.vel.z, 0.35, 0.12, 2.4, 1.8, 0.7, 0, 0.5);
    }
    this.game.ways.scoops.paint(this.pairs, ahead);
    this.game.ways.tempest.paint(dt);
    this.game.ways.funnel.paint(dt, ahead);
    for (const b of this.bursts) {
      const k = (b.t += dt) / b.time;
      b.m.shown = k < 1;
      if (k >= 1) continue;
      b.m.put(b.p.addScaledVector(b.v, dt), b.q, b.wide);
      b.m.set(this.clock, 1 - k ** 1.6, 1 - (1 - k) ** 2);
    }
    // while the sail is thrown back, arms of wind are drawn in to it from all round
    const held = s.catchT > 0 && !s.dead ? 1 - s.catchT / s.st.rollSafe : -1,
      c = this.arms;
    c.shown = held >= 0;
    if (c.shown) {
      c.put(_a.set(0, 2.4, -0.6).applyEuler(s.root.rotation).add(s.view), s.root.quaternion, 1);
      c.set(this.clock, smooth(0, 0.2, held) * smooth(1, 0.82, held), held);
    }
    const k = (this.puffT += dt) / 0.6;
    this.puff.shown = k < 1;
    if (this.puff.shown) {
      this.puff.put(this.puffAt, _q.setFromUnitVectors(Z, this.puffTo), WIND.gust + 2);
      this.puff.set(this.clock, 1 - k ** 2, 1 - (1 - k) ** 2);
    }
  }
}
