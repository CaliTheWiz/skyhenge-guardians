/* SKYHENGE GUARDIANS / winds.ts
   The Halo's wind: what it looks like, and what it does.
     Gun    pairs of rings that fly through one another, go on through whoever they hit and knock them into things
     Bomb   a whirlwind that walks to them, carries them round and up, and hurls them out as it goes
     Space  the sail thrown back: shots go round in it, and then a gust blows them and whoever is near away
     Boost  a tunnel of wind ahead of the bow that flings aside what is in it
   Who is thrown is only ever light enough to throw: turrets, crystals and bosses stay where they are and are hurt instead. What is thrown
   flies until it meets rock or one of its own, and breaks on that.

   Every one of them is the same sheet of points, bent into another shape by one short shader, so that wind costs one program and a phone
   can draw it. It is pale streaks laid over the picture, which darken what is behind them a little: light alone is lost against a bright sky,
   and bending the picture behind it would mean drawing that twice. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wider, harder } from './config';
import { FUME, FUMES } from './fumes';
import type { GameManager } from './main';
import type { Bomb, Target } from './types';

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
  tall: 40,
  far: 22, // metres from its middle that it draws them in, at its plain size
  walk: 15, // metres a second it goes after them
  sees: 70,
  every: 0.3,
  burns: [1.4, 2.6, 5], // each of those: what it carries, what is too heavy to carry, and the Titan's core
  hurl: 66,
  landing: 8, // what coming down costs one that met nothing
  // the gust as the sail lets go
  gust: 46,
  gustWide: 0.8, // cosine of half its angle
  gustHit: 5,
  // the tunnel
  front: 170, // metres a second its far end runs out
  tube: [5, 0.06], // metres to its side at the bow, and more for every metre on
  sweep: 46,
  sweepHit: 5,
} as const;

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, -1);

/* ---------------- how it looks ---------------- */
/** How a whirlwind stands: how wide it is `h` of the way up. Written twice, here and in the shader, which also sways its middle. */
const girth = (h: number) => 1.6 + 13 * h ** 1.5;
const STANDS = `
  float girth(float h){ return 1.6+13.*pow(max(h,0.),1.5); }
  vec3 sway(float h,float t){ return vec3(sin(t*2.1-h*3.2)*(1.+2.6*h),0.,cos(t*1.7-h*2.7)*(1.+2.*h)); }`;

const SHEET = new THREE.PlaneGeometry(1, 1, 48, 24);
SHEET.deleteAttribute('normal');
/** The shapes: a ring across z, a whirlwind standing on y, and the tunnel and the gust, which run out along -z. */
type Shape = 'ring' | 'whirl' | 'tunnel' | 'gust';
/** For each: its number in the shader, how many lumps of noise go round it and along it, how far they lean, and how fast they run both ways.
    What goes round has to come out even, in sixteens. */
const SHAPES: Record<Shape, readonly [number, number, number, number, number, number]> = {
  ring: [0, 16, 32, 16, 3, 20],
  whirl: [1, 16, 30, 9, 9, 3],
  tunnel: [2, 128, 4, 22, 5, 9],
  gust: [3, 112, 3, 2, 1, 6],
};
type Air = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
function air(scene: THREE.Object3D, shape: Shape, seed = 0): Air {
  const [form, ...flow] = SHAPES[shape];
  const m = new THREE.Mesh(
    SHEET,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uFume: FUME,
        uForm: { value: form },
        uT: { value: seed * 7 },
        uA: { value: 1 },
        uSeed: { value: seed },
        uLong: { value: 1 },
        uBend: { value: new THREE.Vector3() },
        uFlow: { value: new THREE.Vector4(flow[0], flow[1], flow[2], flow[3]) },
        uRun: { value: flow[4] },
      },
      vertexShader: `
        uniform float uForm,uT,uSeed,uLong;
        uniform vec3 uBend;
        varying vec2 vS;
        varying vec3 vN,vV;
        varying float vFar;
        ${STANDS}
        vec3 at(vec2 s){
          float a=s.x*6.28318, h=s.y, c=cos(a), e=sin(a);
          if(uForm<.5){
            float b=h*6.28318, w=.2*(1.+.28*sin(a*3.+uT*9.+uSeed)), R=1.+.035*sin(a*3.-uT*8.+uSeed)+.02*sin(a*5.+uT*6.)+cos(b)*w;
            return vec3(c*R,e*R,sin(b)*w*1.25);
          }
          if(uForm<1.5){
            float r=girth(h)*(.82+uSeed*.36)*(1.+.07*sin(a*3.+h*8.-uT*9.));
            return sway(h,uT)+vec3(c*r,h*${WIND.tall.toFixed(1)},e*r);
          }
          if(uForm<2.5){
            // it opens toward the lens like the mouth of a horn
            float r=(${WIND.tube[0].toFixed(1)}+6.*pow(1.-min(h*3.,1.),2.)+h*uLong*${WIND.tube[1].toFixed(3)})*(1.+.03*sin(a*3.+h*14.-uT*15.)+.03*sin(h*11.-uT*12.)), q=a+h*2.;
            return vec3(cos(q)*r,sin(q)*r,4.-h*uLong)+uBend*h*h;
          }
          float z=uLong*(.35+.65*h), r=(1.+z*.5*h)*(1.+.07*sin(a*5.+uT*14.));
          return vec3(c*r,e*r,-z);
        }
        void main(){
          vS=uv;
          vec3 p=at(uv), u=at(uv+vec2(.01,0.))-p, w=at(uv+vec2(0.,.01))-p, n=cross(u,w);
          vN=normalize(normalMatrix*(n/max(length(n),1e-6)));
          vec4 mv=modelViewMatrix*vec4(p,1.);
          vV=mv.xyz;
          vFar=smoothstep(3.,13.,-mv.z); // it thins away right in front of the lens
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform float uForm,uT,uA,uSeed,uRun;
        uniform vec4 uFlow;
        varying vec2 vS;
        varying vec3 vN,vV;
        varying float vFar;
        ${FUMES}
        void main(){
          vec2 p=vec2(vS.x*uFlow.x+vS.y*uFlow.z+uT*uFlow.w*step(.5,uForm)+uSeed*5.,vS.y*uFlow.y-uT*uRun);
          // a streak is pale down its middle and dark along its edges, or it would only show against the night
          float s=fume(p)*.62+fume(p*2.+7.)*.38, streak=smoothstep(.42,.58,s), core=smoothstep(.52,.66,s), thin=thread(p*vec2(1.,.5)+3.);
          vec3 n=normalize(vN);
          float rim=1.-abs(dot(n,normalize(vV)));
          float ends=uForm<.5?1.:uForm<1.5?smoothstep(0.,.08,vS.y)*smoothstep(1.,.7,vS.y):uForm<2.5?smoothstep(.04,.34,vS.y)*smoothstep(1.,.55,vS.y)*.52:smoothstep(0.,.5,vS.y)*smoothstep(1.,.86,vS.y);
          if(uForm>1.5&&uForm<2.5){
            // hoops run down the tunnel, closer together the farther off they are
            float o=fract(pow(vS.y,.7)*7.-uT*2.6); ends*=1.+2.2*smoothstep(.55,.95,o)*smoothstep(1.,.97,o);
          }
          float a=clamp(streak*((uForm>.5&&uForm<1.5?.56:.34)+.5*rim)+rim*rim*.3+thin*.22,0.,1.)*uA*ends*vFar;
          float lit=clamp(.5+.5*n.y*sign(-dot(n,vV)),0.,1.);
          vec3 c=mix(vec3(.1,.27,.34),mix(vec3(.5,.68,.72),uForm>.5&&uForm<1.5?vec3(.9,.92,.78):vec3(1.,1.,.9),lit),core)+vec3(1.1,.68,.16)*thin*.7;
          gl_FragColor=vec4(c*a,a*.94);
        }`,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = 3;
  m.visible = false;
  scene.add(m);
  return m;
}

/** Leaves of gold, jade and rose, carried round in a whirlwind and then let go. All of it is worked out on the graphics card. */
const LEAVES = 90;
let leafy: THREE.InstancedBufferGeometry | null = null;
function leaves(scene: THREE.Object3D) {
  if (!leafy) {
    const g = (leafy = new THREE.InstancedBufferGeometry()),
      r = seeded(8),
      q = new Float32Array(LEAVES * 4).map(() => r());
    // a leaf folded along its rib
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1, 0.42, 0.14, -0.1, 0, 0, 1, -0.42, 0.14, -0.1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aQ', new THREE.InstancedBufferAttribute(q, 4));
  }
  const m = new THREE.Mesh(
    leafy,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uK: { value: 0 }, uGone: { value: -1 } },
      vertexShader: `
        attribute vec4 aQ;
        uniform float uT,uK,uGone;
        varying vec3 vC,vP;
        ${STANDS}
        void main(){
          float h=fract(aQ.y+uT*.16*(.5+aQ.z)), a=aQ.x*6.28318-uT*(7.5-4.*h), r=girth(h)*(.95+aQ.z*.55), out_=max(uGone,0.);
          vec3 p=sway(h,uT)+vec3(cos(a)*r,h*${WIND.tall.toFixed(1)},sin(a)*r);
          p+=vec3(cos(a),.25,sin(a))*(34.+30.*aQ.z)*(1.-exp(-out_*3.))-vec3(0.,9.,0.)*out_*out_;
          vec3 w=vec3(uT*5.+aQ.x*40.,uT*4.+aQ.y*40.,aQ.z*40.), v=position*(.7+aQ.w*1.2)*uK*(1.-smoothstep(.5,1.1,out_));
          v.yz=mat2(cos(w.x),sin(w.x),-sin(w.x),cos(w.x))*v.yz;
          v.xz=mat2(cos(w.y),sin(w.y),-sin(w.y),cos(w.y))*v.xz;
          float k=aQ.w*4.;
          vC=k<1.?vec3(.95,.62,.16):k<2.?vec3(.42,.72,.46):k<3.?vec3(.92,.5,.56):vec3(.95,.88,.7);
          vec4 mv=modelViewMatrix*vec4(p+v,1.);
          vP=mv.xyz;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying vec3 vC,vP;
        void main(){
          vec3 n=normalize(cross(dFdx(vP),dFdy(vP)));
          gl_FragColor=vec4(vC*(.34+.9*abs(n.y)),1.);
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
  private readonly walls: readonly Air[];
  private readonly leaf: ReturnType<typeof leaves>;
  /** Where its foot is, and how the air round it shimmers: see `bend` in main.ts. */
  readonly pos = new THREE.Vector3();
  haze = 0;
  reach = 0;
  private live = false;
  private gone = -1;
  t = rand(40);
  constructor(scene: THREE.Scene) {
    this.walls = [air(this.g, 'whirl', 0), air(this.g, 'whirl', 1)];
    this.leaf = leaves(this.g);
    this.g.visible = false;
    // its parts are shown and hidden together, so that their shaders are built with everything else while the game loads
    for (const m of [...this.walls, this.leaf]) m.visible = true;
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
  private show(a: number, leaf: number) {
    this.g.visible = true;
    this.walls[0].material.uniforms.uA.value = a;
    this.walls[1].material.uniforms.uA.value = a * 0.7;
    this.leaf.material.uniforms.uK.value = leaf;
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
    for (const m of this.walls) m.material.uniforms.uT.value = this.t;
    this.leaf.material.uniforms.uT.value = this.t;
    if (this.gone < 0) return;
    this.gone += dt;
    if (this.gone > 1.1) return this.hide();
    const k = smooth(0, 0.45, this.gone);
    this.leaf.material.uniforms.uGone.value = this.gone;
    this.walls.forEach((m, i) => (m.material.uniforms.uA.value = (1 - k) * (i ? 0.7 : 1)));
    this.g.scale.x = this.g.scale.z *= 1 + dt * 2.2 * (1 - k);
    this.haze = (1 - k) * 0.8;
  }
}

/* ---------------- what it does ---------------- */
/** A pair of rings on its way. */
interface Pair {
  readonly rings: readonly [Air, Air];
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: Target | null;
  age: number;
  life: number;
  /** Seconds since it met rock, or below 0. */
  spent: number;
  /** Whether it can hit: what a crack of the sail leaves behind cannot. */
  live: boolean;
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

export class Winds {
  private readonly pairs: Pair[];
  private next = 0;
  private readonly flung = new Map<Target, Flung>();
  /** The tunnel: how far it reaches now, how much of it shows, and who it has already met. */
  private readonly tunnel: Air;
  private long = 0;
  private shown = 0;
  private readonly along = new THREE.Vector3(0, 0, -1);
  private readonly swept = new Set<Target>();
  private readonly puff: Air;
  private puffT = 9;
  private readonly puffAt = new THREE.Vector3();
  private readonly puffTo = new THREE.Vector3(0, 0, -1);
  private clock = 0;
  /** How many shots this catch has sent off. */
  private sent = 0;

  constructor(
    scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    this.pairs = Array.from({ length: 7 }, (_, i) => ({
      rings: [air(scene, 'ring', i), air(scene, 'ring', i + 0.5)],
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: null,
      age: 0,
      life: 0,
      spent: -1,
      live: false,
      big: 1,
      met: new Set<Target>(),
    }));
    this.tunnel = air(scene, 'tunnel');
    this.puff = air(scene, 'gust');
  }
  reset() {
    for (const q of this.pairs) this.stop(q);
    this.flung.clear();
    this.swept.clear();
    this.long = this.shown = 0;
    this.puffT = 9;
    this.tunnel.visible = this.puff.visible = false;
  }
  private stop(q: Pair) {
    q.life = 0;
    q.spent = -1;
    q.met.clear();
    for (const r of q.rings) r.visible = false;
  }
  private pair(life: number) {
    const q = this.pairs[(this.next = (this.next + 1) % this.pairs.length)];
    this.stop(q);
    q.age = 0;
    q.life = life;
    return q;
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
    q.live = true;
    q.big = g.up('hoop');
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
    if (q.age >= q.life) return this.stop(q);
    if (!q.live) return void q.p.addScaledVector(q.v, dt);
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
      this.knock(c, u, WIND.knock);
      g.shotDir.copy(u);
      g.smite(c, _b.x, _b.y, _b.z, -u.x, -u.z, g.skiff.st.dmg * g.might('gun', c));
      g.audio.ringHit(c.pos.x, c.pos.z);
    }
    q.p.addScaledVector(u, go);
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
  private radius(q: Pair) {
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
  private hurt(c: Target, way: THREE.Vector3, dmg: number) {
    const g = this.game,
      { x, y, z } = c.pos;
    if (!c.alive) return;
    g.shotDir.copy(way).normalize();
    g.smite(c, x, y, z, -g.shotDir.x, -g.shotDir.z, dmg);
  }
  /** Something meets something at speed. */
  private crash(c: Target, at: THREE.Vector3, f: Flung) {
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
    b.well = g.up('spell');
    b.life = 9;
    b.v.set(0, 0, 0);
    b.along.set(0, 0, 0); // which way it walks
    const floor = g.world.ground(b.p.x, b.p.z, b.p.y + 2),
      deep = g.world.deep?.on;
    // off the ground it hangs with its middle where it burst
    if (!deep && b.p.y - floor < 40) b.p.y = floor;
    else b.p.addScaledVector(this.up(_a), -WIND.tall * 0.45 * wider(b.n));
    g.audio.whirlHum(b.p.x, b.p.z, b.well);
  }
  private up(o: THREE.Vector3) {
    const { deep } = this.game.world;
    return deep?.on ? o.copy(Y).applyQuaternion(deep.orbit.tilt) : o.copy(Y);
  }
  /** One slice of a whirlwind that stands. Until it goes, `b.p` is its foot. */
  turn(b: Bomb, dt: number) {
    const g = this.game,
      w = g.world,
      big = wider(b.n),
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
    if (near) _a.copy(near.pos).sub(b.p).addScaledVector(up, -_a.dot(up)).setLength(WIND.walk);
    else _a.set(0, 0, 0);
    b.along.lerp(_a, 1 - Math.exp(-2.5 * dt));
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
      big = wider(b.n),
      tall = this.tall(b, big),
      up = this.up(new THREE.Vector3()),
      out = new Set<Target>();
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
    return out;
  }
  /** How a bomb of this kind stands in the picture. */
  paintWhirl(b: Bomb, whirl: Twister, ahead: number) {
    const big = wider(b.n);
    if (b.well <= 0) return whirl.fly(_d.copy(b.p).addScaledVector(b.v, ahead), b.v, 5.5 * smooth(0, 0.25, b.age) * (1 + b.n * 0.14));
    const { deep } = this.game.world;
    whirl.stand(b.p, deep?.on ? deep.orbit.tilt : _q.identity(), smooth(0, 0.45, this.game.up('spell') - b.well), big, this.tall(b, big) / (WIND.tall * big));
  }

  /* the sail */
  /** It swung across: a hoop of wind is left behind where it cracked. */
  crack(k: number, way: number) {
    const g = this.game,
      s = g.skiff,
      S = Math.sin(s.yaw),
      C = Math.cos(s.yaw);
    g.audio.crackSail(k);
    g.rig.shake(0.05 * k);
    g.rig.punch(1.6 * k);
    const q = this.pair(0.4);
    q.live = false;
    q.big = 1.1 + 0.5 * k;
    q.t = null;
    q.p.copy(s.pos).add(_a.set(S * 2 - C * way * 2.5, 1.2, C * 2 + S * way * 2.5));
    q.v.set(S * 6 - C * way * 9, 0, C * 6 + S * way * 9).addScaledVector(s.vel, 0.8);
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
  private stepTunnel(dt: number) {
    const g = this.game,
      s = g.skiff,
      on = s.st.drive === 'gale' && s.boosting && !s.dead;
    if (!on) {
      this.long = 0;
      if (this.swept.size) this.swept.clear();
      return;
    }
    const dir = _d.copy(g.rig.aim),
      most = g.up('gale');
    this.long = Math.min(g.world.span(s.pos, dir, most), this.long + WIND.front * dt);
    const inside = (p: THREE.Vector3, r: number) => {
      const on = _a.subVectors(p, s.pos).dot(dir);
      // `_a` is then how far to the side of the middle it is
      return on > -2 && on < this.long && _a.addScaledVector(dir, -on).length() < WIND.tube[0] + on * WIND.tube[1] + r;
    };
    for (const o of g.drones.orbs.items) if (o.life > 0 && !o.back && o.held === null && inside(o.p, 0)) g.drones.fizz(o);
    for (const c of g.targets) {
      if (!c.alive || this.swept.has(c) || (c.kind === 'seal' && !g.tunnel.fair(c)) || !inside(c.pos, Math.sqrt(g.reachOf(c)) * 0.6)) continue;
      this.swept.add(c);
      if (_a.lengthSq() < 0.25) _a.set(-dir.z, 0.4, dir.x);
      _a.normalize().addScaledVector(dir, 0.35).normalize();
      _b.copy(_a);
      this.knock(c, _b, WIND.sweep);
      this.hurt(c, _b, WIND.sweepHit);
      g.audio.ringHit(c.pos.x, c.pos.z);
    }
    for (const b of g.bay.barrels) if (b.alive && inside(b.p, 0) && b.p.distanceTo(s.pos) > 14) g.bay.light(b, 0.05);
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
    for (const q of this.pairs) {
      if (q.life <= 0) continue;
      const u = _d.copy(q.v).normalize(),
        R = q.live ? this.radius(q) : q.big * (1 + q.age * 5),
        gone = q.spent >= 0 ? q.spent / 0.3 : 0,
        a = smooth(0, 0.06, q.age) * (q.live ? smooth(q.life, q.life - 0.16, q.age) : 1 - q.age / q.life) * (1 - gone);
      _q.setFromUnitVectors(Z, u);
      q.rings.forEach((m, i) => {
        m.visible = i === 0 || q.live;
        if (!m.visible) return;
        // they take turns: one draws itself small and slips through the other, which opens to let it
        const w = q.age * 10.5 + i * Math.PI;
        m.position.copy(q.p).addScaledVector(q.v, q.spent < 0 ? ahead : 0);
        if (q.live) m.position.addScaledVector(u, Math.sin(w) * 1.5 * R * 0.6);
        m.quaternion.copy(_q);
        m.scale.setScalar(R * (q.live ? 1 + 0.3 * Math.cos(w) : 1) * (1 + gone * 1.3));
        m.material.uniforms.uA.value = a;
        m.material.uniforms.uT.value = this.clock;
      });
      if (q.live && q.spent < 0 && dt) {
        const t = rand(TAU);
        _a.set(Math.cos(t) * R, Math.sin(t) * R, 0).applyQuaternion(_q).add(q.p);
        fx.spark(_a.x, _a.y, _a.z, q.v.x * 0.25, q.v.y * 0.25, q.v.z * 0.25, rand(0.2, 0.4), 0.1, 2.6, 1.9, 0.7, 2, 2);
      }
    }
    // the tunnel bends after the view, as a hose does
    const open = this.long > 1 && !s.dead;
    this.shown = damp(this.shown, open ? 1 : 0, open ? 9 : 7, dt);
    const t = this.tunnel,
      u = t.material.uniforms;
    t.visible = this.shown > 0.02;
    if (t.visible) {
      const aim = this.game.rig.aim;
      this.along.lerp(aim, 1 - Math.exp(-6 * dt)).normalize();
      if (this.along.dot(aim) < 0.5) this.along.copy(aim);
      if (open) u.uLong.value = damp(u.uLong.value, this.long, 20, dt);
      t.position.copy(s.view);
      t.quaternion.setFromUnitVectors(Z, aim);
      u.uBend.value.copy(this.along).sub(aim).multiplyScalar(u.uLong.value * 0.8).applyQuaternion(_q.copy(t.quaternion).invert());
      u.uA.value = this.shown * 0.85;
      u.uT.value = this.clock;
      if (open && dt)
        for (let i = 0; i < 2; i++) {
          // flecks of gold go down it, round and round
          const a = rand(TAU),
            on = rand(4, this.long * 0.6),
            r = WIND.tube[0] + on * WIND.tube[1];
          _a.set(Math.cos(a), Math.sin(a), 0);
          _b.set(-_a.y * 26, _a.x * 26, -80).applyQuaternion(t.quaternion);
          _a.multiplyScalar(r).setZ(-on).applyQuaternion(t.quaternion).add(s.view);
          fx.spark(_a.x, _a.y, _a.z, _b.x + s.vel.x, _b.y + s.vel.y, _b.z + s.vel.z, 0.35, 0.12, 2.4, 1.8, 0.7, 0, 0.5);
        }
    } else u.uLong.value = 1;
    const g = this.puff,
      k = (this.puffT += dt) / 0.42;
    g.visible = k < 1;
    if (g.visible) {
      g.position.copy(this.puffAt);
      g.quaternion.setFromUnitVectors(Z, this.puffTo);
      g.material.uniforms.uLong.value = 2 + WIND.gust * (1 - (1 - k) ** 2);
      g.material.uniforms.uA.value = 0.75 * (1 - k) ** 0.8;
      g.material.uniforms.uT.value = this.clock;
    }
  }
}
