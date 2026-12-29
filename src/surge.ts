/* SKYHENGE GUARDIANS / surge.ts
   What the Sky Dragon does to the lava it swims in:
     the run    a hump that races along over its back from where it went in to where it will come up, breaking the crust, with a bow
                wave to either side and a bright channel behind it that heals over
     the boil   the lava heaving up where it is about to come through, in a dark ring of crust as wide as the burst will reach
     the burst  rings of real waves rolling out from where it went through, over lava laid bare
     the wall   one great wave that it throws outward by dropping on to the lava, to be flown over
     the crown  the sheet of lava thrown up all round it, which tears into strips and falls back
   All but the crown are the lava's own surface, lifted: the same crust in the same places, so it can't be seen where they begin. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, rand, smooth } from './config';
import { CRUST, GL_LAVA } from './lava';
import { GL_NOISE, TIME } from './textures';
import { PropBatch } from './world';
import type { Drops } from './serpentfire';
import type { Prop, VFXPool, WorldBuilder } from './world';

/** How far a burst's waves go, how many can be rolling at once, and how long one lasts. */
const REACH = 64,
  BURSTS = 5,
  LASTS = 5.2;
/** The wake: how far to either side it is drawn, how it is cut up, and how long it takes to heal. */
const SIDE = 34,
  ALONG = 128,
  ACROSS = 26,
  HEALS = 5;
/** Lumps of broken crust: near black, with a little red. */
const SLAB = [0.2, 0.09, 0.09] as const,
  SOOT = [0.2, 0.13, 0.13] as const;

/** The lifted lava. `shape` gives `vec4 lift(…)`: how high, how far the crust is broken, how hot, and how far it has been pushed. */
const lifted = (attrs: string, body: string, extra: Record<string, THREE.IUniform>) => {
  const m = new THREE.ShaderMaterial({
    fog: true,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `
      uniform float uTime;
      ${attrs}
      varying vec2 vW;
      varying vec3 vN,vV,vL; // vL: how broken, how hot, how high
      ${GL_NOISE}
      #include <fog_pars_vertex>
      ${body}
      void main(){
        vec3 w,n;
        vec2 from;
        vec3 look;
        raise(w,n,from,look);
        vW=from;
        vN=n;
        vL=look;
        vV=cameraPosition-w;
        vec4 mvPosition=viewMatrix*vec4(w,1.);
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vW;
      varying vec3 vN,vV,vL;
      ${GL_NOISE}
      #include <fog_pars_fragment>
      ${GL_LAVA}
      void main(){
        if(abs(vL.x)<.006&&vL.y<.01&&vL.z<.05) discard; // as it was: the lava under this shows
        // what washes over the camera thins out, so the ship and what comes next can be seen through it
        if(smoothstep(5.,24.,length(vV))*.75+.25<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
        float n=vn(vW*.42+uTime*.7)*.6+vn(vW*1.3-uTime*.9)*.4, torn=n-.5;
        float loose=vL.x+torn*.5*smoothstep(0.,.15,abs(vL.x)), heat=clamp(vL.y*(.35+1.3*n),0.,1.3);
        vec3 N=normalize(vN);
        float f=abs(dot(N,normalize(vV))), steep=smoothstep(.015,.3,1.-N.y);
        vec3 c=lavaAt(vW,loose,fogColor.r);
        // laid bare it is gold, which nothing else down here is, with dark skins still tearing across it
        vec3 bare=mix(vec3(.5,.06,.02),vec3(1.7,.62,.03),smoothstep(.12,.5,heat));
        bare=mix(bare,vec3(2.3,2.2,.42),smoothstep(.5,1.05,heat));
        c=mix(c,bare,smoothstep(.08,.4,vL.y));
        // a wave has a shape: its back in shadow, its crest alight
        c*=mix(1.,.2+.62*f*f,steep*(1.-.6*smoothstep(.55,1.05,heat)));
        gl_FragColor=vec4(c,1.);
      #include <fog_fragment>
      }
    `,
  });
  Object.assign(m.uniforms, { uTime: TIME, uCrust: CRUST }, extra);
  return m;
};

interface Burst {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Where it is, and how it is going: seconds since it went through (below 0 it only boils), how hard, how far it has boiled up, and whether it came out. */
  at: THREE.Vector2;
  how: THREE.Vector4;
}
interface Sheet {
  p: Prop;
  t: number;
  life: number;
}

export class Surge {
  private readonly bursts: Burst[];
  private next = 0;
  /** The one that is boiling, before anything has come through. */
  private swelling: Burst | null = null;
  /** The one that has set round it. */
  private held: Burst | null = null;
  private readonly run: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly going = new THREE.Vector4(); // seconds since it set off, how fast, how far, how high
  /** Its way under the lava, a point every so often. */
  private readonly way: THREE.Vector2[] = Array.from({ length: ALONG + 1 }, () => new THREE.Vector2());
  private readonly bend = new THREE.Vector2();
  private readonly wall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rolling = new THREE.Vector4(); // where from, how far out it is, how high
  private readonly sheets: Sheet[];
  private spit = 0;
  /** Where the hump is now, and whether there is one. */
  readonly head = new THREE.Vector3();
  swimming = false;

  constructor(
    scene: THREE.Scene,
    private readonly world: WorldBuilder,
    private readonly fx: VFXPool,
    private readonly drops: Drops,
  ) {
    const add = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial) => {
        const mesh = new THREE.Mesh(g, m);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = -1; // ahead of the lava, which is then not worked out where this covers it
        scene.add(mesh);
        return mesh;
      },
      grid = (n: number, m: number, put: (u: number, v: number, at: Float32Array, i: number) => void) => {
        const at = new Float32Array((n + 1) * (m + 1) * 3),
          index: number[] = [],
          g = new THREE.BufferGeometry();
        for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) put(i / n, j / m, at, (i * (m + 1) + j) * 3);
        for (let i = 0; i < n; i++)
          for (let j = 0; j < m; j++) {
            const a = i * (m + 1) + j,
              b = a + m + 1;
            index.push(a, a + 1, b, b, a + 1, b + 1);
          }
        g.setAttribute('position', new THREE.BufferAttribute(at, 3));
        g.setIndex(index);
        return g;
      };
    // finer toward the middle
    const disc = grid(46, 72, (u, v, at, i) => {
      const r = REACH * (0.55 * u + 0.45 * u * u);
      at[i] = Math.cos(v * TAU) * r;
      at[i + 2] = Math.sin(v * TAU) * r;
    });
    this.bursts = Array.from({ length: BURSTS }, () => {
      const at = new THREE.Vector2(),
        how = new THREE.Vector4(-1, 1, 0, 0);
      return { mesh: add(disc, lifted('uniform vec2 uAt; uniform vec4 uHow;', BURST, { uAt: { value: at }, uHow: { value: how } })), at, how };
    });
    const strip = grid(ALONG, ACROSS, () => {}),
      n = strip.attributes.position.count;
    strip.setAttribute('aRun', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    strip.setAttribute('aWay', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.run = add(strip, lifted('attribute vec3 aRun; attribute vec2 aWay; uniform vec4 uGoing;', RUN, { uGoing: { value: this.going } }));
    this.wall = add(
      grid(16, 144, (u, v, at, i) => {
        at[i] = Math.cos(v * TAU);
        at[i + 1] = u * 2 - 1;
        at[i + 2] = Math.sin(v * TAU);
      }),
      lifted('uniform vec4 uRoll;', WALL, { uRoll: { value: this.rolling } }),
    );
    const crowns = new PropBatch(scene, new THREE.CylinderGeometry(1, 1, 1, 56, 9, true).translate(0, 0.5, 0), crown(), 4, { order: 3, still: false, data: { aSheet: 4 } });
    this.sheets = Array.from({ length: 4 }, () => {
      const p = crowns.add();
      p.visible = false;
      return { p, t: 0, life: 1 };
    });
  }
  clear() {
    for (const b of this.bursts) {
      b.mesh.visible = false;
      b.how.set(-1, 1, 0, 0);
    }
    for (const s of this.sheets) s.p.visible = false;
    this.swelling = this.held = null;
    this.run.visible = this.wall.visible = this.swimming = false;
  }

  /** Sets off under the lava from one place to another, to be there in so many seconds. It bends round rock that stands in the way. */
  swim(from: THREE.Vector3, to: THREE.Vector3, time: number) {
    const D = Math.hypot(to.x - from.x, to.z - from.z);
    this.swimming = this.run.visible = false;
    if (D < 30) return;
    const dx = (to.x - from.x) / D,
      dz = (to.z - from.z) / D,
      w = this.world,
      wind = rand(0.8, 1.2) * (Math.random() < 0.5 ? -1 : 1),
      // round to one side, and winding a little from side to side as it swims
      at = (t: number, side: number, out: THREE.Vector2) => {
        const o = 4 * t * (1 - t) * side + Math.sin((t * D) / 24) * 4.5 * wind * smooth(0, 0.2, t) * smooth(1, 0.8, t);
        return out.set(lerp(from.x, to.x, t) - dz * o, lerp(from.z, to.z, t) + dx * o);
      };
    let side = 0,
      best = 1e9;
    for (const k of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.6, -0.6, 0.85, -0.85]) {
      let c = Math.abs(k) * 6;
      for (let i = 1; i < 24; i++) {
        at(i / 24, k * D, this.bend);
        c += Math.max(0, 5 - w.lavaDepth(this.bend.x, this.bend.y));
      }
      if (c >= best) continue;
      best = c;
      side = k * D;
    }
    let long = 0;
    for (let i = 0; i <= ALONG; i++) {
      at(i / ALONG, side, this.way[i]);
      if (i) long += this.way[i].distanceTo(this.way[i - 1]);
    }
    // the strip runs on a little past both ends, square to the way all along it
    const g = this.run.geometry,
      P = g.attributes.position,
      R = g.attributes.aRun,
      W = g.attributes.aWay,
      a = new THREE.Vector2();
    let u = 0;
    for (let i = 0; i <= ALONG; i++) {
      const p = this.way[i];
      if (i) u += p.distanceTo(this.way[i - 1]);
      a.subVectors(this.way[Math.min(ALONG, i + 2)], this.way[Math.max(0, i - 2)]).normalize();
      for (let j = 0; j <= ACROSS; j++) {
        const s = (j / ACROSS) * 2 - 1,
          v = SIDE * s * (0.4 + 0.6 * Math.abs(s)),
          x = p.x - a.y * v,
          z = p.y + a.x * v,
          o = i * (ACROSS + 1) + j;
        P.setXYZ(o, x, CFG.lavaY, z);
        R.setXYZ(o, u, v, smooth(0, 3.5, w.lavaDepth(x, z)) * (1 - Math.abs(s) ** 6));
        W.setXY(o, a.x, a.y);
      }
    }
    P.needsUpdate = R.needsUpdate = W.needsUpdate = true;
    this.going.set(0, long / time, long, 1);
    this.run.visible = this.swimming = true;
    this.spit = 0;
  }
  /** The lava heaves up where it is about to come through. `k` runs from 0 to 1. */
  boil(at: THREE.Vector3 | null, k = 0) {
    if (!at) {
      if (this.swelling) this.swelling.mesh.visible = false;
      this.swelling = null;
      return;
    }
    const b = (this.swelling ??= this.take());
    b.at.set(at.x, at.z);
    b.how.set(-1, 1, k, 0);
    b.mesh.visible = k > 0.01;
    // the crust splits, and lava spurts out of the cracks; soot hangs over it, dark against all that glow
    const { fx } = this,
      a = rand(TAU),
      r = Math.sqrt(Math.random()) * 11,
      x = at.x + Math.cos(a) * r,
      z = at.z + Math.sin(a) * r,
      y = CFG.lavaY + 1;
    fx.spark(x, y, z, rand(-5, 5), rand(10, 20) + 26 * k, rand(-5, 5), rand(0.5, 1.1), rand(0.14, 0.34), 3.3, 1.3, 0.25, 24, 0.8);
    if (Math.random() < 0.1 + 0.4 * k) fx.fire.add(x, y, z, rand(-3, 3), rand(6, 12) + 10 * k, rand(-3, 3), rand(0.4, 0.8), 1.1, rand(1.8, 3), rand(0.8, 1.1));
    if (Math.random() < 0.12 + 0.2 * k) this.drops.add(x, y + 4 * k, z, Math.cos(a) * rand(3, 9), rand(12, 20) + 14 * k, Math.sin(a) * rand(3, 9), rand(0.5, 1.2), 2);
    if (Math.random() < 0.14) fx.puff(at.x + Math.cos(a) * 14, y + 2, at.z + Math.sin(a) * 14, rand(-2, 2), rand(7, 13), rand(-2, 2), rand(1.4, 2.2), rand(3, 6), ...SOOT);
  }
  private take() {
    let b: Burst;
    do b = this.bursts[this.next++ % BURSTS];
    while (b === this.swelling || b === this.held);
    return b;
  }
  /** The lava has set hard round something: a dark plate, cracking and lighting up each time it is wrenched at. `k`: how far it has set. */
  grip(at: THREE.Vector3 | null, k = 0, tug = 0) {
    if (!at) {
      if (!this.held) return;
      this.held.how.set(0.7, 0.55, 0, 0); // it gives way, and runs together again
      this.held = null;
      return;
    }
    const b = (this.held ??= this.take());
    b.at.set(at.x, at.z);
    b.how.set(-2, 1, k, tug);
    b.mesh.visible = k > 0.01;
    if (Math.random() > tug * 0.8) return;
    const a = rand(TAU),
      r = rand(8, 15),
      x = at.x + Math.cos(a) * r,
      z = at.z + Math.sin(a) * r;
    this.fx.shard(x, CFG.lavaY + 2, z, Math.cos(a) * rand(5, 16), rand(12, 26), Math.sin(a) * rand(5, 16), rand(0.9, 1.6), rand(1, 2.4), ...SLAB);
    this.fx.spark(x, CFG.lavaY + 1, z, Math.cos(a) * rand(2, 9), rand(14, 32), Math.sin(a) * rand(2, 9), rand(0.5, 1), rand(0.16, 0.34), 3.5, 1.5, 0.3, 28, 0.7);
  }
  /** Something great goes through the surface. `k` is how hard; `out`: it came up, and not down. */
  burst(x: number, z: number, k: number, out: boolean) {
    const s = this.swelling,
      b = out && s && Math.hypot(s.at.x - x, s.at.y - z) < 20 ? s : this.take(),
      { fx, drops } = this,
      L = CFG.lavaY;
    if (b === s) this.swelling = null;
    b.at.set(x, z);
    b.how.set(0, k, 0, out ? 1 : 0);
    b.mesh.visible = true;
    // a wide sheet all round, and for something coming up a tall one that clings to it as it goes
    this.throwUp(x, z, 8 + 4 * k, 24 * k, 15 * k, 1.7);
    if (out) this.throwUp(x, z, 5.5, 44 * k, 4.5, 1.5);
    drops.crown(x, z, k);
    fx.light(x, L + 9, z, 0xff8a3a, 900 * k, 0.9);
    for (let i = 0; i < 46 * k; i++) {
      const a = rand(TAU),
        v = rand(6, 34);
      fx.spark(x + Math.cos(a) * 6, L + 1, z + Math.sin(a) * 6, Math.cos(a) * v, rand(18, 66) * k, Math.sin(a) * v, rand(0.7, 1.6), rand(0.16, 0.42), 3.6, 1.45, 0.3, 30, 0.8);
    }
    // plates of crust flung out, and soot rolling up after them
    for (let i = 0; i < 26 * k; i++) {
      const a = rand(TAU),
        v = rand(12, 34);
      fx.shard(x + Math.cos(a) * 9, L + 1, z + Math.sin(a) * 9, Math.cos(a) * v, rand(16, 44) * k, Math.sin(a) * v, rand(1.3, 2.3), rand(1, 3) * k, ...SLAB);
      if (i % 3 === 0) fx.puff(x + Math.cos(a) * 11, L + 3, z + Math.sin(a) * 11, Math.cos(a) * v * 0.5, rand(8, 20), Math.sin(a) * v * 0.5, rand(1.3, 2.3), rand(4, 8), ...SOOT);
    }
    for (let i = 0; i < 8 * k; i++) {
      const a = rand(TAU);
      fx.fire.add(x + Math.cos(a) * 9, L + 1, z + Math.sin(a) * 9, Math.cos(a) * 8, rand(12, 26), Math.sin(a) * 8, rand(0.6, 1.1), 1.6, rand(3, 5), 1);
    }
  }
  private throwUp(x: number, z: number, wide: number, up: number, out: number, life: number) {
    const s = this.sheets.reduce((a, b) => (a.p.visible && (!b.p.visible || b.t / b.life > a.t / a.life) ? b : a));
    s.t = 0;
    s.life = life;
    s.p.position.set(x, CFG.lavaY - 0.6, z);
    s.p.rotation.y = 0;
    s.p.visible = true;
    s.p.scale.set(wide, up, out);
    s.p.data.aSheet.set([0, rand(50), up, out]);
  }
  /** The great wave: where it began, how far out it has got, and how high it stands. Nothing with a height of 0. */
  roll(x: number, z: number, far: number, high: number) {
    this.rolling.set(x, z, far, high);
    this.wall.visible = high > 0.05;
  }
  /** Lava pouring off something that has just come up. */
  shed(p: THREE.Vector3, v: THREE.Vector3, size: number) {
    if (p.y > CFG.lavaY + 2) this.drops.add(p.x + rand(-2, 2), p.y, p.z + rand(-2, 2), v.x * 0.35 + rand(-4, 4), v.y * 0.35 + rand(-3, 3), v.z * 0.35 + rand(-4, 4), size, 2.6);
  }

  update(dt: number) {
    for (const b of this.bursts) {
      if (!b.mesh.visible || b === this.swelling || b === this.held) continue;
      b.how.x += dt;
      if (b.how.x > LASTS) b.mesh.visible = false;
    }
    for (const s of this.sheets) {
      if (!s.p.visible) continue;
      s.t += dt;
      s.p.data.aSheet[0] = s.t / s.life;
      if (s.t >= s.life) s.p.visible = false;
    }
    const g = this.going;
    if (!this.run.visible) return;
    g.x += dt;
    const far = g.x * g.y;
    this.swimming = far < g.z;
    if (g.x > g.z / g.y + HEALS) this.run.visible = false;
    if (!this.swimming) return;
    // what the hump throws off as it goes: lumps and crust to either side, flame along its back
    const { fx } = this,
      i = clamp((far / g.z) * ALONG, 0, ALONG - 1) | 0,
      p = this.way[i],
      a = this.bend.subVectors(this.way[Math.min(ALONG, i + 2)], p).normalize(),
      L = CFG.lavaY;
    this.head.set(p.x, L, p.y);
    if (this.world.lavaDepth(p.x, p.y) < 1) return;
    for (this.spit += dt * 60; this.spit > 1; this.spit--) {
      const s = Math.random() < 0.5 ? 1 : -1,
        back = rand(0, 8),
        x = p.x - a.x * back - a.y * s * rand(2, 7),
        z = p.y - a.y * back + a.x * s * rand(2, 7),
        out = rand(8, 20) * s,
        on = rand(8, 24);
      fx.spark(x, L + 3, z, a.x * on - a.y * out, rand(12, 30), a.y * on + a.x * out, rand(0.5, 1.1), rand(0.16, 0.36), 3.4, 1.35, 0.28, 30, 0.6);
      if (Math.random() < 0.3) this.drops.add(x, L + 3, z, a.x * on - a.y * out, rand(12, 24), a.y * on + a.x * out, rand(0.7, 1.5), 1.8);
      if (Math.random() < 0.3) fx.shard(x, L + 3, z, a.x * on * 0.6 - a.y * out, rand(10, 22), a.y * on * 0.6 + a.x * out, rand(0.9, 1.5), rand(0.9, 2.2), ...SLAB);
      if (Math.random() < 0.3) fx.fire.add(x, L + 3, z, -a.y * out * 0.3, rand(5, 12), a.x * out * 0.3, rand(0.5, 0.9), 1.4, rand(2.4, 3.8), 1);
      if (Math.random() < 0.16) fx.puff(x, L + 4, z, 0, rand(6, 12), 0, rand(1.2, 2), rand(3, 5.5), ...SOOT);
    }
  }
}

/** A round patch of lava: `uHow` as in `Burst.how`. */
const BURST = /* glsl */ `
  vec4 lift(vec2 p){
    float r=length(p), t=uHow.x, K=uHow.y, b=uHow.z, h=0., loose=0., heat=0.;
    if(t<-1.5){
      // set hard: a dark plate in slabs, tilted up round what it holds, that splits and glows as uHow.w pulls at it
      float ang=atan(p.y,p.x), n=vn(p*.3), out_=smoothstep(21.,15.,r+n*4.);
      float split=min(abs(vn(vec2(ang*2.6,r*.09+3.))-.5),abs(n-.5));
      float crack=smoothstep(.03+.07*uHow.w,.0,split)*smoothstep(20.,8.,r);
      h=b*out_*(.5+2.8*exp(-pow((r-9.)/3.,2.))*(.4+.6*step(.5,vn(vec2(ang*3.,2.))))+uHow.w*1.6*n);
      loose=b*(-.6*out_+(.3+.8*uHow.w)*crack);
      heat=b*crack*(.35+.75*uHow.w);
    } else if(t<0.){
      // boiling up: a dome that shakes, blisters all over it, and ripples running out. Round it the crust closes and goes dark,
      // as far out as the burst will reach
      float dome=exp(-pow(r/(8.+4.*b),2.));
      h=(1.+11.*b*b)*b*dome*(1.+.1*sin(uTime*19.)*b);
      h+=2.6*b*vn(p*.32+vec2(uTime*1.7,-uTime*2.3))*exp(-pow(r/13.,2.));
      h+=.9*b*(.5+.5*sin(r*.75-uTime*11.))*smoothstep(26.,12.,r)*smoothstep(6.,12.,r);
      float ang=atan(p.y,p.x), split=abs(vn(vec2(ang*3.2+sin(r*.3)*.4,r*.045))-.5);
      float crack=smoothstep(.1,.02,split)*smoothstep(24.,8.,r);
      float ring=smoothstep(26.,21.,r)*smoothstep(9.,14.,r);
      loose=mix(-.45*ring,.5,max(crack,dome))*smoothstep(0.,.3,b);
      heat=(1.05*dome*b+crack*.85*b)*(.8+.2*sin(uTime*9.));
    } else {
      float R=7.+44.*(1.-exp(-t*1.15)), die=exp(-t*1.25)*K, edge=smoothstep(63.,48.,r);
      h=10.*die*exp(-pow((r-R)/(2.8+t*1.5),2.));
      h+=5.*die*exp(-pow((r-R*.55)/(2.4+t),2.))*smoothstep(.15,.6,t);
      // at first a column stands where it came up; where it went in, one leaps back out of the hole a moment later
      float up=uHow.w>.5?exp(-t*4.5):.9*smoothstep(.35,.75,t)*smoothstep(1.7,.95,t);
      h+=17.*K*up*exp(-pow(r/(uHow.w>.5?7.5:3.6),2.));
      h+=1.8*die*vn(p*.4+uTime*1.5)*smoothstep(R,R*.5,r);
      h*=edge;
      // bare lava inside the wave, crusting over again from the outside in
      float bare=smoothstep(R+2.,R-7.,r)*edge;
      loose=bare*.4*K*exp(-t*.55)*smoothstep(${LASTS.toFixed(1)},${(LASTS - 1.8).toFixed(1)},t)-.35*edge*smoothstep(R,R+5.,r)*smoothstep(R+16.,R+6.,r)*die;
      heat=bare*K*exp(-t*1.5)*.95+die*.8*exp(-pow((r-R)/3.,2.));
    }
    return vec4(h,loose,heat,0.);
  }
  void raise(out vec3 w,out vec3 n,out vec2 from,out vec3 look){
    vec2 p=position.xz;
    vec4 a=lift(p);
    float hx=lift(p+vec2(.7,0.)).x-a.x, hz=lift(p+vec2(0.,.7)).x-a.x;
    n=normalize(vec3(-hx,.7,-hz));
    w=vec3(uAt.x+p.x,${CFG.lavaY.toFixed(1)}+.1+a.x,uAt.y+p.y);
    // the crust is carried outward by what lifts it
    from=w.xz-normalize(p+1e-3)*a.x*.7;
    look=vec3(a.yz,a.x);
  }`;
/** The wake. aRun: how far along it is, how far to one side, and how much lava there is; uGoing as in `Surge.going`. */
const RUN = /* glsl */ `
  vec3 lift(float u,float v){
    float age=uGoing.x-u/uGoing.y, b=age*uGoing.y, on=max(b,0.), late=max(age,0.);
    float ends=smoothstep(-2.,10.,u)*smoothstep(uGoing.z+1.,uGoing.z-9.,u);
    // the hump over its back, steep in front; then two waves peeling away, and chop between them
    float hump=smoothstep(-13.,1.,b)*exp(-on/15.)*exp(-pow(v/(6.+on*.05),2.));
    float bow=smoothstep(-5.,6.,b)*exp(-late*1.5)*exp(-pow((abs(v)-4.5-min(on*.2,24.))/(2.2+late),2.));
    float mid=exp(-pow(v/(5.+on*.1),2.))*exp(-late*1.1)*smoothstep(0.,14.,b);
    float h=(8.5*hump+3.4*bow+1.6*mid*vn(vec2(u*.22,v*.4+uTime*2.)))*ends;
    float bare=smoothstep(-6.,4.,b)*exp(-pow(v/(5.5+min(on*.05,5.)),2.));
    return vec3(h,(bare*.4*smoothstep(${HEALS.toFixed(1)},1.2,late)-.3*bow*(1.-bare))*ends,(bare*exp(-late*1.7)*1.05+bow*.55)*ends);
  }
  void raise(out vec3 w,out vec3 n,out vec2 from,out vec3 look){
    vec3 a=lift(aRun.x,aRun.y)*aRun.z;
    float hu=lift(aRun.x+.7,aRun.y).x*aRun.z-a.x, hv=lift(aRun.x,aRun.y+.7).x*aRun.z-a.x;
    vec2 side=vec2(-aWay.y,aWay.x), d=aWay*hu+side*hv;
    n=normalize(vec3(-d.x,.7,-d.y));
    w=position+vec3(0.,.06+a.x,0.);
    from=w.xz-(side*sign(aRun.y)*.8+aWay*.5)*a.x;
    look=vec3(a.yz,a.x);
  }`;
/** The great wave. uRoll: where from, how far out it has got, and how high; it is steep in front, and leans that way. */
const WALL = /* glsl */ `
  float crest(float s,float ang){
    float k=.86+.14*sin(ang*9.+uTime*3.)*sin(ang*5.-uTime*2.);
    return uRoll.w*k*(s>0.?exp(-pow(s/.2,2.)):exp(-pow(s/.5,2.)))*smoothstep(1.,.8,abs(s));
  }
  void raise(out vec3 w,out vec3 n,out vec2 from,out vec3 look){
    float s=position.y, ang=atan(position.z,position.x), h=crest(s,ang), d=(crest(s+.02,ang)-h)/(.02*17.);
    vec2 o=position.xz;
    float r=max(.5,uRoll.z+s*17.+h*.22*smoothstep(-.3,.1,s));
    n=normalize(vec3(-o.x*d,1.,-o.y*d));
    w=vec3(uRoll.x+o.x*r,${CFG.lavaY.toFixed(1)}+.14+h,uRoll.y+o.y*r);
    from=o*(r-h*1.6)+uRoll.xy;
    // alight along the crest and torn into bright runs down its back; the face it shows you is dark, with the crust still on it
    float top=smoothstep(.68,1.,h/max(uRoll.w,.1)), back=smoothstep(-.95,-.3,s)*smoothstep(.02,-.1,s);
    look=vec3(.3*back-.12*smoothstep(.02,.1,s)*smoothstep(1.,.5,s),top*1.05+.42*back+.16*smoothstep(0.,.1,s)*smoothstep(.45,.2,s),h);
  }`;

/** The sheet thrown up round a burst. Its scale is how wide it starts, how fast it goes up and how fast out; aSheet: how far through its life, a
    number of its own, and those speeds again. */
const crown = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: TIME },
    vertexShader: `
      attribute vec4 aSheet;
      varying vec3 vAt,vS;
      varying float vNear;
      void main(){
        float t=aSheet.x, y=position.y, wide=length(instanceMatrix[0].xyz);
        // up fast, over the top, and down again: the rim lags out over the foot of it
        float high=aSheet.z*(2.9*t-3.*t*t)*.72, out_=aSheet.w*t*(.25+1.1*y*y)*1.4;
        vec2 d=normalize(position.xz);
        float a=atan(d.y,d.x), r=wide+out_+(.7*sin(a*6.+aSheet.y)+.5*sin(a*13.-aSheet.y))*y*(1.+t*3.);
        vec4 mv=viewMatrix*vec4(instanceMatrix[3].xyz+vec3(d.x*r,max(0.,high)*y,d.y*r),1.);
        vAt=vec3(d,y);
        vS=vec3(t,aSheet.y,aSheet.z);
        vNear=smoothstep(6.,22.,length(mv.xyz)); // it never hides the ship
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vAt,vS;
      varying float vNear;
      float hash(vec2 p){ p=fract(p*vec2(.3183,.3679)+.1); p*=17.; return fract(p.x*p.y*(p.x+p.y)); }
      float ring(vec2 x,float n){
        vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
        float a=mod(i.x,n), b=mod(i.x+1.,n);
        return mix(mix(hash(vec2(a,i.y)),hash(vec2(b,i.y)),f.x),mix(hash(vec2(a,i.y+1.)),hash(vec2(b,i.y+1.)),f.x),f.y);
      }
      void main(){
        float t=vS.x, y=vAt.z, u=atan(vAt.y,vAt.x)/6.28319+.5;
        // drawn out into fingers at the rim, and torn into strips and holes as it goes
        float tall=ring(vec2(u*22.,vS.y),22.)*.65+ring(vec2(u*47.,vS.y+3.),47.)*.35;
        float run=ring(vec2(u*34.,y*2.6+t*5.+vS.y),34.)*.6+ring(vec2(u*68.,y*6.+t*9.),68.)*.4;
        float left=(.55+.75*tall)-y-t*.3, holes=run-(t*1.15-.28)-y*.12;
        float body=smoothstep(0.,.05,left)*smoothstep(0.,.07,holes);
        // brightest along the torn edges and at its foot; the skin of it cools and goes dark first
        float edge=max(smoothstep(.2,.02,left),smoothstep(.2,.03,holes));
        float heat=clamp(edge*.75+(1.-y)*.55-t*.55+run*.25,0.,1.);
        vec3 c=mix(vec3(.2,.03,.025),vec3(1.15,.17,.015),smoothstep(.05,.4,heat));
        c=mix(c,vec3(2.3,.95,.16),smoothstep(.45,.95,heat));
        float a=body*vNear*smoothstep(1.,.88,t)*smoothstep(0.,.03,y+.01);
        if(a<.01) discard;
        gl_FragColor=vec4(c*a,a);
      }`,
  });
