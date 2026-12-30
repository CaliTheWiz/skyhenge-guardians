/* SKYHENGE GUARDIANS / dragonfire.ts
   What the Sky Dragon breathes, throws and splashes:
     Blaze  billows of its fire, which everything below is built of or sheds: they roll as they burn, go from pale gold through orange
            and red to black smoke, and the smoke is veined with gold until it is cold
     Jet    one stream from its mouth that bends as the head swings: a hard bright root, and then billows that ride down it, roll off
            its sides and burn on by themselves. Fire while it is held, sky light once it is free
     molten what its fireballs, its throat and every lump of lava are made of: a skin of light that winds round as it flies
     Tails  the coat of flame round a fireball and the long tail it drags along the way it came
     Walls  the ring of flame that leaps up round a landing, and stands round the pool for as long as that burns
     Seals  the mark on the ground where a fireball will land, and the pool that burns there afterwards
     Drops  lumps of lava on their way up and down
   All of it is laid over the picture so that it darkens a little as well as glowing, and thins out close to the lens, so
   the fight always shows through. */
import * as THREE from 'three';
import { CFG, TAU, clamp, lerp, rand, smooth } from './config';
import { FALLS } from './carvings';
import { glRunes, runePage } from './runes';
import { FUME, FUMES, brew } from './fumes';
import { TIME } from './textures';
import { PropBatch } from './world';
import type { Prop } from './world';

const LAID = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
const Y = new THREE.Vector3(0, 1, 0),
  X = new THREE.Vector3(1, 0, 0),
  _p = new THREE.Vector3(),
  _dir = new THREE.Vector3(),
  _side = new THREE.Vector3(),
  _up = new THREE.Vector3();

/** The colours of it, by heat from 0 to 1: `burn(heat)`. Kept just under the glow threshold but for the very hottest, or the glow
    pass turns the whole stream into one flat bar of light. */
const BURN = `
  vec3 burn(float h){
    vec3 c=mix(vec3(.05,.012,.02),vec3(.62,.045,.012),smoothstep(.04,.24,h));
    c=mix(c,vec3(1.3,.27,.02),smoothstep(.2,.46,h));
    c=mix(c,vec3(1.75,.8,.14),smoothstep(.44,.72,h));
    return mix(c,vec3(2.35,1.8,.95),smoothstep(.72,.98,h));
  }
  vec3 shine(float h){
    vec3 c=mix(vec3(.01,.06,.12),vec3(.02,.42,.55),smoothstep(.04,.3,h));
    c=mix(c,vec3(.2,1.15,1.15),smoothstep(.28,.62,h));
    return mix(c,vec3(1.6,2.,1.6),smoothstep(.7,1.,h));
  }`;

/** One billow. `d` is how far down a stream it rides, or below zero once it is loose. */
interface Billow {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** How burnt out it is, 0 to 1, and how fast it goes on burning. */
  t: number;
  rate: number;
  size: number;
  big: number;
  heat: number;
  seed: number;
  roll: number;
  sky: number;
  d: number;
  /** Where it is across the stream: which way round, how far out of 1, and how far down it peels off. */
  turn: number;
  out: number;
  quit: number;
  /** Rides on the very front of it. */
  front: boolean;
  /** Which way is out of the fire it is part of: it is lit from the other side. */
  ox: number;
  oy: number;
  oz: number;
  /** How far from the lens, squared. */
  far: number;
}

/** The Dragon's fire in single billows. One draw for all of them, sorted from the far side to the near one. */
export class Blaze {
  /** All of them, in use or not: `t` is 1 in those that are not. */
  readonly all: Billow[];
  private readonly order: Billow[];
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly way: THREE.InstancedBufferAttribute;
  private readonly out: THREE.InstancedBufferAttribute | null;
  private readonly eye = new THREE.Vector3();
  private head = 0;
  /** Share of what is asked for that is really made: lowered on phones that can't keep up. */
  share = 1;

  /** `clear` is how close to the lens it begins to show, and where it is all there. In one that is `round` every billow is a ball lit by the
      fire it is part of: bright on the side turned to the middle of it, and dark on the outside. */
  constructor(scene: THREE.Object3D, n: number, clear: readonly [number, number] = [9, 30], round = false) {
    brew();
    this.all = Array.from({ length: n }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, rate: 1, size: 0, big: 0, heat: 1, seed: 0, roll: 0, sky: 0, d: -1, turn: 0, out: 0, quit: 0, front: false, ox: 0, oy: 1, oz: 0, far: 0 }));
    this.order = [];
    const g = new THREE.InstancedBufferGeometry(),
      c = new THREE.CircleGeometry(1.06, 8); // a square one would draw a fifth more of nothing
    g.setIndex(c.index);
    g.setAttribute('position', c.attributes.position);
    const add = (name: string) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.at = add('aAt'); // where, and how wide
    this.look = add('aLook'); // how burnt out, a number of its own, how hot, sky light
    this.way = add('aWay'); // how fast it goes, and which way it rolls
    this.out = round ? add('aOut') : null;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        defines: round ? { ROUND: 1 } : {},
        uniforms: { uFume: FUME, uClear: { value: new THREE.Vector2(...clear) } },
        vertexShader: `
          attribute vec4 aAt,aLook,aWay;
          #ifdef ROUND
          attribute vec4 aOut;
          varying vec3 vI; // the way to the middle of the fire, as seen on screen
          #endif
          uniform vec2 uClear;
          varying vec2 v;
          varying vec4 vL;
          varying vec4 vB; // the way it goes on screen, how it rolls, and how solid it is
          void main(){
            v=position.xy;
            vL=aLook;
            vec4 mv=viewMatrix*vec4(aAt.xyz,1.);
            vec3 w=(viewMatrix*vec4(aWay.xyz,0.)).xyz;
            // drawn out along the way it goes, as far as that shows from here
            #ifdef ROUND
            vI=-(viewMatrix*vec4(aOut.xyz,0.)).xyz;
            w.xy-=mv.xy*(w.z/min(mv.z,-1.)); // what goes away from you closes in on the point it goes to
            float s=length(w.xy), go=clamp(s*.008,0.,.45);
            #else
            float s=length(w.xy), go=clamp(s*.008,0.,1.);
            #endif
            vec2 e=s>.01?w.xy/s:vec2(0.,1.);
            vec2 q=position.xy*aAt.w;
            mv.xy+=e*q.x*(1.+go)+vec2(-e.y,e.x)*q.y*(1.-go*.32);
            vB=vec4(e,aWay.w,smoothstep(uClear.x,uClear.y,-mv.z));
            #ifdef ROUND
            // thinner round the crosshair further out, or what it is aimed at would be hidden in it
            vB.w*=mix(1.,mix(.34,1.,smoothstep(.015,.13,length(mv.xy/mv.z))),smoothstep(28.,46.,-mv.z));
            #endif
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          varying vec2 v;
          varying vec4 vL;
          varying vec4 vB;
          uniform sampler2D uFume;
          #ifdef ROUND
          varying vec3 vI;
          #endif
          ${BURN}
          void main(){
            float r=length(v), t=vL.x;
            if(r>1.||vB.w<.01) discard;
            // the middle turns faster than the rim, so every tongue of it is drawn out into a curl
            float a=vL.y*6.28+vB.z*(1.-r)*(.9+t*1.1), c=cos(a), s=sin(a);
            vec2 q=mat2(c,s,-s,c)*v;
            vec4 big=texture2D(uFume,q*(.085-.02*t)+vL.y*3.7);
            vec4 fine=texture2D(uFume,q*.21+vL.y*7.3+vec2(t*.13,-t*.09));
            float n=big.r*.62+fine.r*.38;
            // eaten away from the rim in, in lumps, and full of holes at the end
            float left=1.02-r*(.72+.3*r)-n*(.62+t*.62)-t*t*.34;
            float body=smoothstep(0.,.17,left);
            if(body<.01) discard;
            // hot where it is thick, dark in the creases between the lumps
            vec2 lean=(big.ba*2.-1.)*.6+(fine.ba*2.-1.)*.4;
            float lump=clamp(.62+dot(lean,normalize(v+.001))*.35-n*.55+left*.75,0.,1.3);
            #ifdef ROUND
            // a ball, not a card: the side of it turned to the middle of the fire is lit, the outside is crust with fire in its creases
            vec2 e=vB.xy, w=e*v.x+vec2(-e.y,e.x)*v.y;
            vec3 N=normalize(vec3(w+lean*.55,sqrt(max(0.,1.-r*r))+.12));
            float lamp=clamp(dot(N,vI)*.6+.42,0.,1.), seam=smoothstep(.5,.22,n);
            float h=clamp((lamp*lamp*1.25+seam*.42-n*.62+left*.3+.02)*vL.z*(1.2-t*1.05)-r*r*.14,0.,1.);
            #else
            float h=clamp((lump*1.25-.12)*vL.z*(1.2-t*1.55)-r*r*.2,0.,1.);
            #endif
            // it burns out to smoke, and gold runs through the smoke in veins until it is cold
            float cold=smoothstep(.2,.02,h), vein=smoothstep(.3,.95,big.g+fine.g*.35)*smoothstep(.95,.4,t);
            float lit=.5+.5*dot(lean,normalize(vec2(-.4,.9)));
            vec3 fire=burn(h)+cold*(vec3(.13,.07,.10)*lit*lit+vec3(1.9,.62,.08)*vein);
            vec3 sky=shine(h)+cold*vec3(.1,.8,.8)*vein;
            float al=body*mix(.5,.9,smoothstep(.05,.3,h))*(1.-smoothstep(.72,1.,t))*vB.w;
            gl_FragColor=vec4(mix(fire,sky,vL.w)*al,al*mix(1.,.6,vL.w));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    this.mesh.onBeforeRender = (_r, _s, cam) => void this.eye.setFromMatrixPosition(cam.matrixWorld);
    scene.add(this.mesh);
  }
  /** The next one free, with nothing about it set but what is its own. */
  next() {
    const b = this.all[this.head];
    this.head = (this.head + 1) % this.all.length;
    b.seed = Math.random();
    b.roll = rand(0.6, 1.5) * (Math.random() < 0.5 ? -1 : 1);
    b.sky = 0;
    b.d = -1;
    b.t = 0;
    b.ox = b.oz = 0;
    b.oy = 1;
    return b;
  }
  /** One that flies by itself. A `heat` well below 1 starts as smoke. */
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, small: number, big: number, heat = 1) {
    if (this.share < 1 && Math.random() > this.share) return;
    const b = this.next();
    b.x = x;
    b.y = y;
    b.z = z;
    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    b.rate = 1 / life;
    b.size = small;
    b.big = big;
    b.heat = heat;
  }
  /** Fire that has caught on something: call it every frame for as long as it burns, with how wide the thing is and how fiercely it burns (0 to 1). */
  cling(dt: number, p: THREE.Vector3, wide: number, power = 1) {
    if (Math.random() > dt * 13 * power) return;
    const a = rand(TAU),
      r = Math.sqrt(Math.random()) * wide * 0.7;
    this.add(p.x + Math.cos(a) * r, p.y + rand(-0.2, 0.3) * wide, p.z + Math.sin(a) * r, Math.cos(a) * wide * 0.4, wide * rand(1.1, 2.2) + 2, Math.sin(a) * wide * 0.4, rand(0.55, 0.95), wide * 0.3, wide * rand(0.5, 0.8) * (0.6 + 0.4 * power), rand(0.85, 1.05));
  }
  /** One that rides a stream. */
  ride(d: number, reach: number, front: boolean, sky: number, open = 0) {
    const b = this.next();
    b.d = d;
    b.turn = rand(TAU);
    b.out = Math.sqrt(rand(0.12, 1));
    // some peel off early as tongues, and what is left breaks up at the end
    const early = Math.random() < 0.45;
    b.quit = reach * (front ? 1 : early ? lerp(rand(0.15, 0.8), rand(0.1, 0.3), open) : rand(0.86, 1));
    b.heat = front ? 1.2 : 1.5 - 0.9 * b.out + rand(-0.1, 0.1); // darker toward the outside of the stream, so that it has an edge
    b.sky = sky;
    b.size = 0.5;
    b.front = front;
  }
  clear() {
    for (const b of this.all) b.t = 1;
    this.mesh.visible = false;
  }
  update(dt: number) {
    const { eye } = this,
      slow = Math.exp(-3 * dt),
      list = this.order;
    list.length = 0;
    for (const b of this.all) {
      if (b.t >= 1) continue;
      if (b.d < 0) {
        b.t += b.rate * dt;
        if (b.t >= 1) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        b.vx *= slow;
        b.vy = b.vy * slow + 8 * dt; // hot air rises
        b.vz *= slow;
        b.size += (b.big - b.size) * (1 - Math.exp(-3.4 * b.rate * dt));
      }
      b.far = (b.x - eye.x) ** 2 + (b.y - eye.y) ** 2 + (b.z - eye.z) ** 2;
      list.push(b);
    }
    this.mesh.visible = list.length > 0;
    if (!list.length) return;
    list.sort((p, q) => q.far - p.far);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      this.at.setXYZW(i, b.x, b.y, b.z, b.size);
      this.look.setXYZW(i, b.t, b.seed, b.heat, b.sky);
      this.way.setXYZW(i, b.vx, b.vy, b.vz, b.roll);
      this.out?.setXYZW(i, b.ox, b.oy, b.oz, 0);
    }
    if (this.out) this.out.needsUpdate = true;
    this.mesh.geometry.instanceCount = list.length;
    this.at.needsUpdate = this.look.needsUpdate = this.way.needsUpdate = true;
  }
}

/** Bends in a jet. */
const NODES = 20;

export class Jet {
  private readonly mat: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly dirs: THREE.Vector3[];
  private readonly mouth = new THREE.Vector3();
  /** Its billows. Whoever holds the jet may throw more of the same fire with them. */
  readonly blaze: Blaze;
  /** How far the front has got, and how far the tail has left the mouth behind. */
  private to = 0;
  private from = 0;
  private on = false;
  private pace = 100;
  private reach = 90;
  private wide = 0.1;
  private sky = 0;
  /** A wide one is hollow, so that what it is aimed at can be seen down the middle: how much so, 0 to 1. */
  private open = 0;
  /** Metres of stream since the last billow, and where it meets something. */
  private owed = 0;
  private stopAt = Infinity;
  private readonly wall = new THREE.Vector3();

  /** `clear` is how close to the lens it begins to show, and where it is all there. */
  constructor(scene: THREE.Scene, clear: readonly [number, number] = [9, 30], many = 120) {
    this.blaze = new Blaze(scene, many, clear);
    const g = new THREE.CylinderGeometry(1, 1, 1, 12, NODES * 2, true),
      p = g.attributes.position,
      at = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) at.set([p.getX(i), p.getZ(i), p.getY(i) + 0.5], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3));
    geo.setAttribute('aAt', new THREE.BufferAttribute(at, 3));
    geo.setIndex(g.index);
    this.dirs = Array.from({ length: NODES }, () => new THREE.Vector3(0, 0, 1));
    this.mat = new THREE.ShaderMaterial({
      ...LAID,
      side: THREE.BackSide, // one wall of it is enough, and it can fill the screen: the far one shows from inside as well
      uniforms: {
        uTime: TIME,
        uFume: FUME,
        uMouth: { value: this.mouth },
        uDir: { value: this.dirs },
        uSpan: { value: new THREE.Vector4() }, // tail, front, full reach, how fast it widens
        uSky: { value: 0 },
        uClear: { value: new THREE.Vector2(9, 30) }, // metres from the lens over which it comes in: it never hides the ship or the way out
      },
      vertexShader: `
        attribute vec3 aAt; // round it, and along it
        uniform float uTime,uSky;
        uniform vec2 uClear;
        uniform vec3 uMouth,uDir[${NODES}];
        uniform vec4 uSpan;
        varying vec3 vAt;
        varying vec3 vN,vP;
        varying float vNear;
        void main(){
          // fire is only this hard bright root for the first part of the way; light is all the way
          float end=min(uSpan.y,uSpan.z*mix(.5,1.,uSky));
          float d=mix(min(uSpan.x,end),end,aAt.z), k=clamp(d/uSpan.z,0.,1.)*${NODES - 1}.;
          int i=int(min(k,${NODES - 2}.));
          vec3 dir=normalize(mix(uDir[i],uDir[i+1],k-float(i)));
          vec3 s=normalize(cross(dir,abs(dir.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))), u=cross(s,dir);
          vec3 n=s*aAt.x+u*aAt.y;
          float a=atan(aAt.y,aAt.x), loose=smoothstep(3.,26.,d)*(1.-uSky*.7);
          float wide=mix(1.+d*min(uSpan.w,.13)*.62,1.3+d*uSpan.w,uSky);
          wide*=1.+(.22*sin(a*2.+d*.26-uTime*22.)+.16*sin(a*3.-d*.43-uTime*31.)+.14*sin(d*.31-uTime*27.))*loose;
          vec3 p=uMouth+dir*d+n*wide+(s*sin(d*.17-uTime*15.)+u*cos(d*.21-uTime*13.))*d*.02*loose;
          vec4 mv=viewMatrix*vec4(p,1.);
          vAt=vec3(aAt.xy,d);
          vN=(viewMatrix*vec4(n,0.)).xyz;
          vP=mv.xyz;
          vNear=smoothstep(uClear.x,uClear.y,length(mv.xyz));
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform float uTime,uSky;
        uniform vec4 uSpan;
        varying vec3 vAt;
        varying vec3 vN,vP;
        varying float vNear;
        ${FUMES}
        ${BURN}
        void main(){
          float d=vAt.z, along=d/uSpan.z, face=abs(dot(normalize(vN),normalize(vP)));
          // long tongues wind round it, and it is torn faster than it widens
          float w=d*.09-uTime*4., cw=cos(w), sw=sin(w);
          vec2 x=mat2(cw,sw,-sw,cw)*vAt.xy;
          vec2 q=vec2(x.x*1.6+d*.1-uTime*15.,x.y*1.6+d*.04-uTime*3.);
          vec4 one=texture2D(uFume,q*.0625), two=texture2D(uFume,q*.17+.2);
          float n=one.r*.58+two.r*.42;
          float ends=smoothstep(uSpan.x-.1,uSpan.x+7.,d+n*5.)*smoothstep(uSpan.y,uSpan.y-12.,d+n*8.);
          float gone=mix(smoothstep(.06,.5,along),along*.35,uSky); // where the billows have taken over
          float body=smoothstep(.02,.26,face*1.06-n*(.5+gone*.7)-gone*.45+.16)*ends;
          // at the teeth it has not caught yet: thin bright strands, and then it lights
          float lit=mix(smoothstep(.2,3.6,d+n*2.),1.,uSky);
          float h=clamp(face*.95+.46-n*1.1-gone*.35+two.g*.3,0.,1.);
          vec3 c=mix(burn(h),shine(h),uSky);
          float al=body*mix(one.g*.8+two.g*.5,.92,lit)*vNear;
          gl_FragColor=vec4(c*al,al*mix(1.,.6,uSky));
        }`,
    });
    this.mat.uniforms.uClear.value.fromArray(clear);
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4; // the root burns brighter than anything round it
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Lets go from the mouth along `d`. `wide` is how much it opens for each metre. */
  start(d: THREE.Vector3, reach: number, pace: number, wide: number, sky: boolean) {
    for (const q of this.dirs) q.copy(d);
    this.to = this.from = this.owed = 0;
    this.on = true;
    this.pace = pace;
    this.reach = reach;
    this.wide = wide;
    this.open = smooth(0.12, 0.35, wide);
    this.sky = +sky;
    this.stopAt = Infinity;
    this.mat.uniforms.uSpan.value.set(0, 0, reach, wide);
    this.mat.uniforms.uSky.value = this.sky;
    this.mesh.visible = true;
    // the front of it is one rolling ball
    if (!sky) for (let i = 0; i < 6; i++) this.blaze.ride(0, reach, true, 0);
  }
  /** Still pouring out of the mouth. */
  get live() {
    return this.on;
  }
  /** Which way the stream runs, this far from the mouth: behind a head that is swinging it lags. */
  aim(d: number) {
    return this.dirs[Math.round(clamp(d / this.reach, 0, 1) * (NODES - 1))];
  }
  /** Where it runs into something, in metres from the mouth, and which way that faces: there the fire spreads out along it. Tell it while the
      stream is on; `Infinity` when the way is clear. */
  meets(d: number, face?: THREE.Vector3) {
    this.stopAt = d;
    if (face) this.wall.copy(face);
    else this.wall.copy(Y);
  }
  /** The mouth shuts, and what has left it flies on. */
  stop() {
    this.on = false;
  }
  clear() {
    this.on = this.mesh.visible = false;
    this.blaze.clear();
  }
  /** How far across the stream is, this far down it. */
  private across(d: number) {
    return this.sky ? 0.9 + d * this.wide : 0.9 + 1.5 * Math.min(1, d / 14) + d * this.wide;
  }
  update(dt: number, mouth: THREE.Vector3, d: THREE.Vector3) {
    if (this.mesh.visible) {
      this.to = Math.min(this.reach, this.to + dt * this.pace);
      if (this.on) {
        // each stretch keeps the way it left, so the stream bends behind a swinging head
        const k = 1 - Math.exp((-dt * this.pace * (NODES - 1)) / this.reach);
        for (let i = NODES - 1; i > 0; i--) this.dirs[i].lerp(this.dirs[i - 1], k);
        this.dirs[0].copy(d);
        this.mouth.copy(mouth);
        const gap = this.reach / (this.sky ? 14 : lerp(36, 52, this.open)) / Math.max(0.5, this.blaze.share);
        for (this.owed += dt * this.pace; this.owed > gap; this.owed -= gap) this.blaze.ride(rand(gap), this.reach, false, this.sky, this.open);
      } else if ((this.from += dt * this.pace) >= this.reach) this.mesh.visible = false;
      this.mat.uniforms.uSpan.value.setX(this.from).setY(Math.min(this.to, this.stopAt + 2));
    }
    this.carry(dt);
    this.blaze.update(dt);
  }
  /** Moves the billows that ride it, and lets go of those that are done riding. */
  private carry(dt: number) {
    const { open } = this;
    for (const b of this.blaze.all) {
      if (b.d < 0 || b.t >= 1) continue;
      const go = this.pace * (b.front ? 1 : 1 - (0.42 * b.d) / this.reach);
      b.d = b.front ? Math.max(0, this.to - b.out * 6) : b.d + go * dt;
      const d = b.d,
        k = clamp(d / this.reach, 0, 1) * (NODES - 1),
        i = Math.min(NODES - 2, Math.floor(k)),
        dir = _dir.lerpVectors(this.dirs[i], this.dirs[i + 1], k - i).normalize(),
        wide = this.across(d);
      _side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? X : Y).normalize();
      _up.crossVectors(_side, dir);
      b.turn += b.roll * dt * 1.6;
      const out = _side.multiplyScalar(Math.cos(b.turn)).addScaledVector(_up, Math.sin(b.turn));
      _p.copy(this.mouth)
        .addScaledVector(dir, d)
        .addScaledVector(out, wide * lerp(b.out * 0.74, 0.64 + 0.3 * b.out, open));
      b.x = _p.x;
      b.y = _p.y;
      b.z = _p.z;
      // how far it is drawn out: a narrow stream is made of round billows, a wide one of long flames
      const run = go * lerp(0.4, 1, open),
        apart = run * this.wide;
      b.vx = dir.x * run + out.x * apart;
      b.vy = dir.y * run + out.y * apart;
      b.vz = dir.z * run + out.z * apart;
      b.size = (wide * lerp(1.02, 0.4, open) + 0.8) * (b.front ? 1.3 : 1) * Math.min(1, 0.4 + (d / this.reach) * 7);
      b.t = (0.5 * d) / this.reach;
      const hit = d >= this.stopAt;
      if (!hit && d < b.quit && d >= this.from) continue;
      // loose: it rolls off to its own side and burns out there, or runs along what it has struck
      b.d = -1;
      const on = go * (hit ? 0.1 : 0.3),
        off = hit ? go * rand(0.12, 0.3) : wide * 1.1 + 4;
      _p.set(0, 0, 0).addScaledVector(dir, on).addScaledVector(out, off);
      if (hit) _p.addScaledVector(this.wall, rand(3, 9) - _p.dot(this.wall));
      b.vx = _p.x;
      b.vy = _p.y;
      b.vz = _p.z;
      b.big = b.size * rand(1.5, 2.1) + 0.8;
      b.rate = (1 - b.t) / (d < this.reach * 0.3 && open > 0.5 ? rand(0.2, 0.4) : rand(0.7, hit ? 1.2 : 1.6));
    }
  }
}

/** Lava in the air. `tint` is its colour at full heat: it shows darker toward the edge and nearly white in the seams, or it
    would be one flat glow with no shape. The seams wind round z, which is the way it flies. */
export const molten = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uFume: FUME },
    vertexShader: `
      uniform float uTime;
      varying vec3 vP,vN,vV,vC;
      void main(){
        vC=instanceColor;
        vP=position;
        vec3 p=position*(1.+.07*sin(position.x*4.+uTime*13.)*sin(position.y*5.-uTime*11.)*sin(position.z*3.+uTime*9.));
        vec4 mv=modelViewMatrix*instanceMatrix*vec4(p,1.);
        vN=normalMatrix*mat3(instanceMatrix)*normal;
        vV=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vP,vN,vV,vC;
      ${FUMES}
      float round3(vec3 p,vec3 w){ return fume(p.yz)*w.x+fume(p.zx+5.)*w.y+fume(p.xy+9.)*w.z; }
      void main(){
        float a=vP.z*.9+uTime*5., c=cos(a), s=sin(a);
        vec3 q=vec3(mat2(c,s,-s,c)*vP.xy,vP.z-uTime*.8);
        vec3 w=abs(normalize(vec3(q.xy,vP.z))); w=w*w; // which side of it this is, without the drift, or it all turns to stripes w/=w.x+w.y+w.z;
        float n=round3(q*1.2,w)*.55+round3(q*2.9+2.,w)*.45;
        float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.);
        // lumps of flame packed into a ball: dark in the creases and round the rim, gold only where they part and show the middle
        float heat=clamp(f*.7+(n-.5)*2.3+.04,0.,1.);
        vec3 col=mix(vC*vec3(.08,.03,.05),vC*vec3(.36,.16,.1),smoothstep(.02,.3,heat));
        col=mix(col,vC*.5,smoothstep(.26,.6,heat));
        col=mix(col,vC*.56+vec3(.05,.36,.2),smoothstep(.74,1.,heat));
        col*=.35+.65*smoothstep(4.,26.,length(vV)); // or the glow of one that flies past you fills the screen
        gl_FragColor=vec4(col,1.);
      }`,
  });

/** How many seconds of its flight a fireball's tail is drawn along, and how it falls (as in keeper.ts). */
const TAIL = 0.62;
/** One coat of flame for each fireball: a pod round the ball that runs out behind it along the curve it has flown. */
export class Tails {
  readonly all: Prop[];
  constructor(scene: THREE.Scene, n: number, fall: number) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 18, true),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getZ(i), p.getY(i) + 0.5); // round it, round it, and along it from nose to tail
    const batch = new PropBatch(
      scene,
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: TIME,
          uFume: FUME,
          uFall: { value: fall },
          uTail: { value: TAIL },
        },
        vertexShader: `
          attribute vec3 aWay,aBall; // how fast it is flying; how wide the ball is, how long it has flown, and a number of its own
          uniform float uTime,uFall,uTail;
          varying vec4 vAt;
          varying vec3 vN,vP;
          varying float vNear;
          void main(){
            float s=position.z, L=min(uTail,aBall.y*.9+.05), t=(s-.1)*L;
            vec3 g=vec3(0.,-uFall,0.), v=aWay-g*max(t,0.);
            vec3 at=instanceMatrix[3].xyz-aWay*t+.5*g*max(t,0.)*max(t,0.);
            vec3 dir=normalize(v), side=normalize(cross(dir,abs(dir.y)>.95?vec3(1.,0.,0.):vec3(0.,1.,0.))), up=cross(side,dir);
            vec3 n=side*position.x+up*position.y;
            // blunt in front, widest just behind the ball, and then drawn out thin
            float r=aBall.x*(s<.16?sqrt(1.-pow(1.-s/.16,2.))*1.45:mix(1.45,.28,pow((s-.16)/.84,.72)));
            float a=atan(position.y,position.x);
            r*=1.+s*(.32*sin(a*2.+s*13.-uTime*21.+aBall.z)+.2*sin(a*3.-s*21.-uTime*31.));
            vec4 mv=viewMatrix*vec4(at+n*r,1.);
            vAt=vec4(position.xy,s,aBall.z);
            vN=(viewMatrix*vec4(n,0.)).xyz;
            vP=mv.xyz;
            vNear=smoothstep(9.,34.,length(mv.xyz))*(.35+.65*smoothstep(.02,.3,s)); // thin over the ball itself, so that shows
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec4 vAt;
          varying vec3 vN,vP;
          varying float vNear;
          ${FUMES}
          ${BURN}
          void main(){
            float s=vAt.z, face=abs(dot(normalize(vN),normalize(vP)));
            // tongues of it stream back along the tail, winding round as they go
            float w=s*5.-uTime*5., c=cos(w), k=sin(w);
            vec2 x=mat2(c,k,-k,c)*vAt.xy;
            vec2 q=vec2(x.x*1.5+s*7.-uTime*12.,x.y*1.5+vAt.w+s*3.-uTime*4.);
            float n=fume(q)*.62+fume(q*2.6+5.)*.38;
            float body=smoothstep(.0,.36,face*(1.1-s*.45)-n*(.3+s*.75)+.1)*smoothstep(1.,.8,s+n*.2);
            float heat=clamp(body*(1.55-s*1.15-n*1.1)*(.45+.75*face)+body*thread(q)*.2*(1.-s),0.,1.);
            vec3 col=burn(heat*.92);
            float a=body*mix(.45,.8,smoothstep(0.,.3,heat))*vNear;
            if(a<.01) discard;
            gl_FragColor=vec4(col*a,a);
          }`,
      }),
      n,
      { order: 3, still: false, data: { aWay: 3, aBall: 3 } },
    );
    this.all = Array.from({ length: n }, (_, i) => {
      const q = batch.add();
      q.visible = false;
      q.data.aBall[2] = i * 5.7;
      return q;
    });
  }
}

/** A ring of standing flame. Wide and low it is what stands round a pool, and narrow and high it is the pillar a fireball throws up. */
export class Walls {
  readonly all: Prop[];
  /** Sets one of them up: how wide, how high, and how fiercely it burns. */
  static set(p: Prop, at: THREE.Vector3, wide: number, high: number, power: number) {
    p.visible = power > 0.01;
    p.position.copy(at);
    p.data.aWall.set([wide, high, power]);
  }
  /** The first half of them are rings and the second half pillars. */
  constructor(scene: THREE.Scene, n: number) {
    const batch = new PropBatch(
      scene,
      new THREE.CylinderGeometry(1, 1, 1, 40, 5, true).translate(0, 0.5, 0),
      new THREE.ShaderMaterial({
        ...LAID,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: `
          attribute vec4 aWall; // how wide, how high, how fierce, and a number of its own
          uniform float uTime;
          varying vec3 vAt;
          varying vec2 vW;
          varying float vNear;
          void main(){
            float y=position.y, a=atan(position.z,position.x);
            // it leans out as it rises, and sways
            float r=aWall.x*(1.+.12*y*y+.06*y*sin(a*5.+uTime*7.+aWall.w));
            vec4 mv=viewMatrix*vec4(instanceMatrix[3].xyz+vec3(position.x*r,y*aWall.y,position.z*r),1.);
            vAt=vec3(position.x,y,position.z);
            vW=aWall.zw;
            vNear=smoothstep(7.,24.,length(mv.xyz));
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vAt;
          varying vec2 vW;
          varying float vNear;
          ${BURN}
          float hash(vec2 p){ p=fract(p*vec2(.3183,.3679)+.1); p*=17.; return fract(p.x*p.y*(p.x+p.y)); }
          // noise that meets itself after n steps round, so the ring has no seam
          float ring(vec2 x,float n){
            vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
            float a=mod(i.x,n), b=mod(i.x+1.,n);
            return mix(mix(hash(vec2(a,i.y)),hash(vec2(b,i.y)),f.x),mix(hash(vec2(a,i.y+1.)),hash(vec2(b,i.y+1.)),f.x),f.y);
          }
          void main(){
            float y=vAt.y, u=atan(vAt.z,vAt.x)/6.28319+.5;
            float many=vW.y>50.?.3:1.; // a pillar has a few broad tongues, a ring a crowd of them
            float tall=ring(vec2(u*floor(17.*many),uTime*1.7+vW.y),floor(17.*many)); // each tongue has a height of its own that comes and goes
            float n=ring(vec2(u*floor(24.*many)+y*1.2,y*2.4-uTime*4.2+vW.y),floor(24.*many))*.6+ring(vec2(u*floor(51.*many),y*5.-uTime*7.),floor(51.*many))*.4;
            float left=(.27+1.05*tall*sqrt(tall))-y-n*.5*smoothstep(0.,.4,y);
            float body=smoothstep(0.,.3,left)*smoothstep(0.,.06,y+.02);
            float heat=body*clamp(left*1.15+.3-n*.75,0.,1.)*vW.x;
            vec3 col=burn(heat*.84);
            float a=body*mix(.45,.86,smoothstep(0.,.35,heat))*vNear*min(1.,vW.x*2.);
            if(a<.01) discard;
            gl_FragColor=vec4(col*a,a);
          }`,
      }),
      n,
      { order: 3, still: false, data: { aWall: 4 } },
    );
    this.all = Array.from({ length: n }, (_, i) => {
      const q = batch.add();
      q.visible = false;
      q.data.aWall[3] = i * 3.1 + (i < n / 2 ? 0 : 60);
      return q;
    });
  }
}

/** Marks on the ground, one for each gob in the air or burning. */
export class Seals {
  private readonly batch: PropBatch;
  readonly all: Prop[];
  constructor(scene: THREE.Scene, n: number) {
    this.batch = new PropBatch(
      scene,
      new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        ...LAID,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uRunes: { value: runePage() } },
        vertexShader: `
          attribute vec3 aSeal; // how near the fall is, how long it has left to burn, and a number of its own
          varying vec2 v;
          varying vec3 vS;
          void main(){
            v=position.xz*1.8;
            vS=aSeal;
            vec4 mv=modelViewMatrix*instanceMatrix*vec4(position*1.8,1.);
            mv.xyz*=.95; // drawn a little nearer than it is, so that uneven ground doesn't cut through it
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec2 v;
          varying vec3 vS;
          ${FUMES}
          ${glRunes({ falls: FALLS })}
          float line(float r,float at,float w){ return smoothstep(w,w*.35,abs(r-at)); }
          void main(){
            float r=length(v), a=atan(v.y,v.x);
            vec4 c=vec4(0.);
            if(vS.y>0.){
              // a pool of lava, crusting over from the rim in
              float n=fume(v*3.+vS.z)*.6+fume(v*7.-vS.z)*.4;
              float edge=smoothstep(1.,.86,r+n*.22);
              float hot=clamp(1.15*vS.y-n*1.25-r*.2,0.,1.), seam=smoothstep(.065,.01,abs(fume(v*2.3+vS.z*1.7)-.47)+r*r*.05)*smoothstep(0.,.5,vS.y);
              c=vec4(mix(vec3(.05,.014,.02),vec3(.62,.07,.012),smoothstep(.05,.6,hot))+vec3(1.7,.6,.06)*seam,1.)*edge*smoothstep(0.,.25,vS.y)*.92;
            } else {
              // a ring that stays, runes and strokes turning inside it, and one that closes in on it as the gob falls
              float k=vS.x, seg=a*8./6.2832+uTime*.35;
              vec2 q=vec2((fract(seg)-.5)*.785*r,r-.775)*10.5;
              float runes=rune(falls(int(mod(floor(seg),${FALLS.length}.))),q,vec2(fwidth(r)*10.5,0.),vec2(0.,fwidth(r)*10.5));
              float spokes=smoothstep(.09,.05,abs(fract(seg)-.5))*step(.46,r)*step(r,.58);
              float shut=line(r,1.+(1.-k)*.75,.05)*smoothstep(0.,.15,k);
              float on=max(max(line(r,.98,.06),runes),max(spokes*.7,shut));
              float fill=smoothstep(1.,.2,r)*k*k*.35;
              // the ground is scorched dark under it, or gold lines on glowing lava can't be seen
              float dark=smoothstep(1.16,.96,r)*(.78+.14*k)*smoothstep(0.,.08,k);
              c=vec4(mix(vec3(2.1,.72,.1),vec3(2.3,1.7,.8),k*k)*(on+fill*.5)+vec3(.05,.01,.015)*dark,min(1.,max(on,dark)));
            }
            if(c.a<.01) discard;
            gl_FragColor=c;
          }`,
      }),
      n,
      { order: 2, data: { aSeal: 3 } },
    );
    this.all = Array.from({ length: n }, (_, i) => {
      const p = this.batch.add();
      p.visible = false;
      p.data.aSeal[2] = i * 7.3;
      return p;
    });
  }
}

interface Drop {
  p: Prop;
  v: THREE.Vector3;
  t: number;
  life: number;
  size: number;
}
const _z = new THREE.Vector3(0, 0, 1),
  _v = new THREE.Vector3();
export class Drops {
  private readonly all: Drop[];
  private head = 0;
  constructor(batch: PropBatch, n: number) {
    this.all = Array.from({ length: n }, () => {
      const p = batch.add();
      p.visible = false;
      return { p, v: new THREE.Vector3(), t: 0, life: 1, size: 1 };
    });
  }
  clear() {
    for (const d of this.all) {
      d.t = 0;
      d.p.visible = false;
    }
  }
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life: number) {
    const d = this.all[this.head++ % this.all.length];
    d.p.position.set(x, y, z);
    d.v.set(vx, vy, vz);
    d.t = d.life = life;
    d.size = size;
    d.p.visible = true;
  }
  /** A crown of lava thrown up as something great goes through the surface. */
  crown(x: number, z: number, k: number) {
    for (const ring of [0, 1]) {
      const n = ring ? 11 : 15;
      for (let i = 0; i < n; i++) {
        const a = ((i + rand(-0.3, 0.3)) / n) * TAU,
          out = (ring ? 9 : 17) * rand(0.8, 1.2);
        this.add(x + Math.cos(a) * 7, CFG.lavaY, z + Math.sin(a) * 7, Math.cos(a) * out, (ring ? 46 : 31) * k * rand(0.8, 1.15), Math.sin(a) * out, rand(1.1, 2.3) * k, 3);
      }
    }
  }
  update(dt: number) {
    for (const d of this.all) {
      if (d.t <= 0) continue;
      d.t -= dt;
      d.v.y -= 36 * dt;
      d.p.position.addScaledVector(d.v, dt);
      if (d.t <= 0 || (d.v.y < 0 && d.p.position.y < CFG.lavaY)) {
        d.t = 0;
        d.p.visible = false;
        continue;
      }
      // drawn out along its way, and cooling from yellow to dark red
      const s = d.v.length(),
        old = 1 - d.t / d.life,
        w = d.size * (1 - 0.55 * old),
        long = 1 + clamp(s / 45, 0, 0.8);
      d.p.quaternion.setFromUnitVectors(_z, _v.copy(d.v).multiplyScalar(1 / (s || 1)));
      d.p.scale.set(w / Math.sqrt(long), w / Math.sqrt(long), w * long);
      d.p.tint.setRGB(2.7 - 1.9 * old, 0.8 - 0.75 * Math.min(1, old * 1.3), 0.1 - 0.08 * old);
    }
  }
}
