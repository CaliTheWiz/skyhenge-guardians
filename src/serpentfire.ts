/* SKYHENGE GUARDIANS / serpentfire.ts
   What the Sky Dragon breathes, throws and splashes:
     Jet    one stream from its mouth that bends as the head swings: fire while it is held, sky light once it is free
     molten what its fireballs, its throat and every lump of lava are made of: a skin of light that winds round as it flies
     Tails  the coat of flame round a fireball and the long tail it drags along the way it came
     Walls  the ring of flame that leaps up round a landing, and stands round the pool for as long as that burns
     Seals  the mark on the ground where a fireball will land, and the pool that burns there afterwards
     Drops  lumps of lava on their way up and down, and the swelling where it is about to come up
   All of it is laid over the picture so that it darkens a little as well as glowing, and thins out close to the lens, so
   the fight always shows through. */
import * as THREE from 'three';
import { CFG, TAU, clamp, rand } from './config';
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
const NOISE = /* glsl */ `
  float hash(vec2 p){ p=fract(p*vec2(.3183,.3679)+.1); p*=17.; return fract(p.x*p.y*(p.x+p.y)); }
  float vn(vec2 x){
    vec2 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }`;
/** Bends in a jet. */
const NODES = 20;

export class Jet {
  private readonly mat: THREE.ShaderMaterial;
  private readonly mesh: THREE.Mesh;
  private readonly dirs: THREE.Vector3[];
  /** How far the front has got, and how far the tail has left the mouth behind. */
  private to = 0;
  private from = 0;
  private on = false;
  private pace = 100;
  private reach = 90;

  constructor(scene: THREE.Scene) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, NODES * 2, true),
      p = g.attributes.position,
      // two skins: a ragged outer one and a hot core
      pos = new Float32Array(p.count * 2 * 4),
      index: number[] = [];
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < p.count; i++) pos.set([p.getX(i), p.getZ(i), p.getY(i) + 0.5, s], (s * p.count + i) * 4);
      for (const i of g.index!.array) index.push(i + s * p.count);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.count * 2 * 3), 3));
    geo.setAttribute('aAt', new THREE.BufferAttribute(pos, 4));
    geo.setIndex(index);
    this.dirs = Array.from({ length: NODES }, () => new THREE.Vector3(0, 0, 1));
    this.mat = new THREE.ShaderMaterial({
      ...LAID,
      side: THREE.BackSide, // one wall of it is enough, and it can fill the screen: the far one shows from inside as well
      uniforms: {
        uTime: TIME,
        uMouth: { value: new THREE.Vector3() },
        uDir: { value: this.dirs },
        uSpan: { value: new THREE.Vector4() }, // tail, front, full reach, how fast it widens
        uSky: { value: 0 },
      },
      vertexShader: `
        attribute vec4 aAt; // round it, along it, and which skin
        uniform float uTime,uSky;
        uniform vec3 uMouth,uDir[${NODES}];
        uniform vec4 uSpan;
        varying vec4 vAt;
        varying vec3 vN,vP;
        varying float vNear;
        void main(){
          float d=mix(uSpan.x,uSpan.y,aAt.z), k=clamp(d/uSpan.z,0.,1.)*${NODES - 1}.;
          int i=int(min(k,${NODES - 2}.));
          vec3 dir=normalize(mix(uDir[i],uDir[i+1],k-float(i)));
          vec3 s=normalize(cross(dir,abs(dir.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.))), u=cross(s,dir);
          vec3 n=s*aAt.x+u*aAt.y;
          float a=atan(aAt.y,aAt.x), wide=(1.3+d*uSpan.w)*(aAt.w>.5?.46:1.);
          // fire rolls: great billows swell out of the stream and are carried down it, and the hot middle writhes inside them
          float loose=smoothstep(4.,30.,d)*(1.-uSky*.7);
          wide*=1.+(.2*sin(a*2.+d*.26-uTime*22.)+.15*sin(a*3.-d*.43-uTime*31.)+.12*sin(d*.31-uTime*27.))*loose;
          vec3 p=uMouth+dir*d+n*wide+(s*sin(d*.17-uTime*15.)+u*cos(d*.21-uTime*13.))*d*.018*loose;
          vec4 mv=viewMatrix*vec4(p,1.);
          vAt=vec4(aAt.xy,d,aAt.w);
          vN=(viewMatrix*vec4(n,0.)).xyz;
          vP=mv.xyz;
          vNear=smoothstep(9.,30.,length(mv.xyz)); // it never hides the ship or the way out
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform float uTime,uSky;
        uniform vec4 uSpan;
        varying vec4 vAt;
        varying vec3 vN,vP;
        varying float vNear;
        ${NOISE}
        void main(){
          float d=vAt.z, along=d/uSpan.z, face=abs(dot(normalize(vN),normalize(vP)));
          // tongues of it wind round the stream as they run down it
          float w=d*.09-uTime*4., cw=cos(w), sw=sin(w);
          vec2 x=mat2(cw,sw,-sw,cw)*vAt.xy;
          vec2 q=vec2(x.x*1.7+d*.11-uTime*13.,x.y*1.7+d*.045-uTime*3.);
          float n=vn(q)*.6+vn(q*2.7+3.)*.4;
          float ends=smoothstep(uSpan.x-.1,uSpan.x+7.,d+n*5.)*smoothstep(uSpan.y,uSpan.y-14.,d+n*9.);
          float core=step(.5,vAt.w);
          float torn=mix(.42+along*.5,.34+along*.34,uSky);
          float body=smoothstep(.02,.36,face-n*torn+.26*core)*ends;
          float heat=clamp(body*(.35+.75*face)*(1.2-along*.75+core*.35-n*mix(.85,.4,uSky)),0.,1.4);
          vec3 fire=mix(vec3(.14,.02,.02),vec3(.95,.1,.01),smoothstep(.05,.3,heat));
          fire=mix(fire,vec3(1.8,.52,.04),smoothstep(.26,.55,heat));
          fire=mix(fire,vec3(2.1,1.5,.6),smoothstep(.6,1.1,heat));
          vec3 sky=mix(vec3(.02,.2,.3),vec3(.1,1.1,1.15),smoothstep(.08,.5,heat));
          sky=mix(sky,vec3(1.7,2.1,1.7),smoothstep(.6,1.1,heat));
          float a=body*mix(.78,.9,core)*(1.-along*.3)*vNear;
          gl_FragColor=vec4(mix(fire,sky,uSky)*a,a*mix(.8,.6,uSky));
        }`,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Lets go from the mouth along `d`. `wide` is how much it opens for each metre. */
  start(d: THREE.Vector3, reach: number, pace: number, wide: number, sky: boolean) {
    for (const q of this.dirs) q.copy(d);
    this.to = this.from = 0;
    this.on = true;
    this.pace = pace;
    this.reach = reach;
    this.mat.uniforms.uSpan.value.set(0, 0, reach, wide);
    this.mat.uniforms.uSky.value = sky ? 1 : 0;
    this.mesh.visible = true;
  }
  /** Still pouring out of the mouth. */
  get live() {
    return this.on;
  }
  /** The mouth shuts, and what has left it flies on. */
  stop() {
    this.on = false;
  }
  clear() {
    this.on = this.mesh.visible = false;
  }
  update(dt: number, mouth: THREE.Vector3, d: THREE.Vector3) {
    if (!this.mesh.visible) return;
    this.to = Math.min(this.reach, this.to + dt * this.pace);
    if (this.on) {
      // each stretch keeps the way it left, so the stream bends behind a swinging head
      const k = 1 - Math.exp((-dt * this.pace * (NODES - 1)) / this.reach);
      for (let i = NODES - 1; i > 0; i--) this.dirs[i].lerp(this.dirs[i - 1], k);
      this.dirs[0].copy(d);
      this.mat.uniforms.uMouth.value.copy(mouth);
    } else if ((this.from += dt * this.pace) >= this.reach) this.mesh.visible = false;
    this.mat.uniforms.uSpan.value.setX(this.from).setY(this.to);
  }
}

/** Lava in the air. `tint` is its colour at full heat: it shows darker toward the edge and nearly white in the seams, or it
    would be one flat glow with no shape. The seams wind round z, which is the way it flies. */
export const molten = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: TIME },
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
      float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float vn(vec3 x){
        vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x), f.y), f.z);
      }
      void main(){
        float a=vP.z*2.4+uTime*6., c=cos(a), s=sin(a);
        vec3 q=vec3(mat2(c,s,-s,c)*vP.xy,vP.z*.6-uTime*.8);
        float n=vn(q*2.6)*.65+vn(q*6.1+7.)*.35;
        float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.);
        float heat=clamp(f*.7+(n-.5)*2.1+.08,0.,1.);
        vec3 col=mix(vC*vec3(.2,.1,.12),vC*.62,smoothstep(.05,.5,heat));
        col=mix(col,vC*.6+vec3(.1,.42,.22),smoothstep(.6,1.,heat));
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
        uniforms: { uTime: TIME, uFall: { value: fall }, uTail: { value: TAIL } },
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
          ${NOISE}
          void main(){
            float s=vAt.z, face=abs(dot(normalize(vN),normalize(vP)));
            // tongues of it stream back along the tail, winding round as they go
            float w=s*5.-uTime*5., c=cos(w), k=sin(w);
            vec2 x=mat2(c,k,-k,c)*vAt.xy;
            vec2 q=vec2(x.x*1.5+s*7.-uTime*12.,x.y*1.5+vAt.w+s*3.-uTime*4.);
            float n=vn(q)*.62+vn(q*2.6+5.)*.38;
            float body=smoothstep(.0,.36,face*(1.1-s*.45)-n*(.3+s*.75)+.1)*smoothstep(1.,.8,s+n*.2);
            float heat=clamp(body*(1.3-s*1.15-n*.55)*(.45+.75*face),0.,1.);
            vec3 col=mix(vec3(.13,.025,.03),vec3(.85,.08,.01),smoothstep(.02,.26,heat));
            col=mix(col,vec3(1.75,.52,.05),smoothstep(.24,.52,heat));
            col=mix(col,vec3(2.1,1.45,.6),smoothstep(.58,.95,heat));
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
            float left=(.4+.8*tall)-y-n*.45*smoothstep(0.,.5,y);
            float body=smoothstep(0.,.3,left)*smoothstep(0.,.06,y+.02);
            float heat=body*clamp(left*1.5+.25-n*.3,0.,1.)*vW.x;
            vec3 col=mix(vec3(.16,.025,.02),vec3(.9,.09,.01),smoothstep(.02,.25,heat));
            col=mix(col,vec3(1.8,.55,.05),smoothstep(.22,.55,heat));
            col=mix(col,vec3(2.1,1.45,.55),smoothstep(.6,1.,heat));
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
        uniforms: { uTime: TIME },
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
          ${NOISE}
          float line(float r,float at,float w){ return smoothstep(w,w*.35,abs(r-at)); }
          void main(){
            float r=length(v), a=atan(v.y,v.x);
            vec4 c=vec4(0.);
            if(vS.y>0.){
              // a pool of lava, crusting over from the rim in
              float n=vn(v*3.+vS.z)*.6+vn(v*7.-vS.z)*.4;
              float edge=smoothstep(1.,.86,r+n*.22);
              float hot=smoothstep(.62,.3,abs(vn(v*3.4+vec2(uTime*.35,vS.z))-.5)*2.+(1.-vS.y)*.7+r*.25-.1);
              c=vec4(mix(vec3(.09,.02,.02),mix(vec3(1.1,.16,.01),vec3(2.,.85,.12),hot),.25+.75*hot),1.)*edge*smoothstep(0.,.25,vS.y)*.9;
            } else {
              // a ring that stays, strokes turning inside it, and one that closes in on it as the gob falls
              float k=vS.x, seg=a*8./6.2832+uTime*.35;
              float runes=line(r,.78,.09)*smoothstep(.34,.28,abs(fract(seg)-.5));
              float spokes=smoothstep(.09,.05,abs(fract(seg)-.5))*step(.5,r)*step(r,.72);
              float shut=line(r,1.+(1.-k)*.75,.05)*smoothstep(0.,.15,k);
              float on=max(max(line(r,.98,.06),runes*.8),max(spokes*.7,shut));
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
  private readonly dome: Prop;
  constructor(batch: PropBatch, n: number) {
    this.all = Array.from({ length: n }, () => {
      const p = batch.add();
      p.visible = false;
      return { p, v: new THREE.Vector3(), t: 0, life: 1, size: 1 };
    });
    this.dome = batch.add();
    this.dome.visible = false;
  }
  clear() {
    for (const d of this.all) {
      d.t = 0;
      d.p.visible = false;
    }
    this.dome.visible = false;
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
  /** The lava heaves up where it is about to come through. `k` runs from 0 to 1. */
  swell(at: THREE.Vector3 | null, k = 0) {
    this.dome.visible = !!at && k > 0.02;
    if (!at) return;
    const T = TIME.value,
      w = 7 + 5 * k;
    this.dome.position.set(at.x, CFG.lavaY - 0.5, at.z);
    this.dome.rotation.y = T * 0.6;
    this.dome.scale.set(w + Math.sin(T * 13) * 0.5 * k, (1 + 5.5 * k * k) * (1 + 0.12 * Math.sin(T * 17)), w + Math.cos(T * 11) * 0.5 * k);
    this.dome.tint.setRGB(1.3 + 1.2 * k, 0.2 + 0.5 * k, 0.02 + 0.07 * k);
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
