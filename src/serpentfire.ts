/* SKYHENGE GUARDIANS / serpentfire.ts
   What the Gatekeeper breathes, throws and splashes:
     Jet    one stream from its mouth that bends as the head swings: fire while it is held, sky light once it is free
     Seals  the mark on the ground where a gob of lava will land, and the pool that burns there afterwards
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
        uniform float uTime;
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
          float a=atan(aAt.y,aAt.x), wide=(1.3+d*uSpan.w)*(aAt.w>.5?.5:1.);
          // it billows as it goes
          wide*=1.+(.12*sin(a*3.+d*.21-uTime*19.)+.09*sin(a*2.-d*.37-uTime*27.))*smoothstep(4.,26.,d);
          vec3 p=uMouth+dir*d+n*wide;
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
          vec2 q=vec2(vAt.x*1.6+d*.13-uTime*13.,vAt.y*1.6+d*.05-uTime*2.);
          float n=vn(q)*.62+vn(q*2.7+3.)*.38;
          float ends=smoothstep(uSpan.x-.1,uSpan.x+7.,d+n*5.)*smoothstep(uSpan.y,uSpan.y-14.,d+n*9.);
          float core=step(.5,vAt.w);
          float body=smoothstep(.02,.4,face-n*(.34+along*.34)+.3*core)*ends;
          float heat=clamp(body*(.35+.75*face)*(1.15-along*.7+core*.4-n*.4),0.,1.4);
          vec3 fire=mix(vec3(.2,.03,.02),vec3(.95,.12,.01),smoothstep(.08,.4,heat));
          fire=mix(fire,vec3(1.9,.62,.06),smoothstep(.35,.7,heat));
          fire=mix(fire,vec3(2.2,1.7,.75),smoothstep(.75,1.15,heat));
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
              c=vec4(vec3(2.1,.62,.08)*(on+fill),min(1.,on*.75+fill));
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
