/* SKYHENGE GUARDIANS / featherwork.ts
   What the Arrow's upgraded gun is made of. When and where any of it is seen is quills.ts.
     forged    the five things it shoots, cast here and drawn with one material: barbed vanes, hammered gold, horn, split stone, white heat
     Streams   wide bands behind them: a feather drawn in the air in fire, the slash of a blade, air pressed hard, a hoop of flame
     Bells     what opens round a point: the cone a fast bolt pushes ahead of it, the ring it punches, the petals where one strikes
     gashes    the three strokes of the rake: air split down to a furnace, with a burnt crust round it that goes on cracking
   All of it is torn out of the one picture in fumes.ts, and lays a dark edge as well as light, or it would vanish against a bright sky. */
import * as THREE from 'three';
import { TAU, clamp, lerp } from './config';
import { FUME, FUMES, brew } from './fumes';
import { TIME } from './textures';

export type Shape = 'bolt' | 'blade' | 'quill' | 'spear' | 'claw';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LAID = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
/** The Arrow's own fire: crimson, red, gold and then white. Never quite bright enough for the glow to flood the picture. */
const HEAT = /* glsl */ `
  vec3 heat(float h){
    vec3 c=mix(vec3(.2,.008,.012),vec3(1.05,.08,.03),smoothstep(0.,.34,h));
    c=mix(c,vec3(1.9,.66,.1),smoothstep(.3,.66,h));
    return mix(c,vec3(2.2,1.75,1.),smoothstep(.62,1.,h));
  }`;

/* ---------- the shapes ---------- */
/** What a piece is made of, which is what the shader goes by. */
const HOT = 0,
  EDGE = 1,
  VANE = 2,
  IVORY = 3,
  STONE = 4,
  GOLD = 5,
  HORN = 6,
  GILT = 7; // a vane of gold

/** Collects sheets. `u` runs along each from 0 to 1 and `v` across it from -1 to 1. */
class Cast {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly skin: number[] = [];
  private readonly idx: number[] = [];
  sheet(of: number, nu: number, nv: number, at: (u: number, v: number) => THREE.Vector3) {
    const from = this.pos.length / 3,
      e = 0.004;
    for (let i = 0; i <= nu; i++)
      for (let k = 0; k <= nv; k++) {
        const u = i / nu,
          v = (k / nv) * 2 - 1,
          p = at(u, v),
          n = at(Math.min(1, u + e), v)
            .sub(at(Math.max(0, u - e), v))
            .cross(at(u, Math.min(1, v + e)).sub(at(u, Math.max(-1, v - e))));
        if (n.lengthSq() < 1e-14) n.set(0, 0, 1);
        n.normalize();
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        this.skin.push(of, u, v);
        if (i < nu && k < nv) {
          const a = from + i * (nv + 1) + k,
            b = a + nv + 1;
          this.idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    return this;
  }
  /** A closed one round a line, `r` thick, flattened by `flat`. */
  rod(of: number, nu: number, sides: number, at: (u: number) => THREE.Vector3, r: (u: number) => number, flat = 1) {
    return this.sheet(of, nu, sides, (u, v) => {
      const a = v * Math.PI,
        w = r(u);
      return at(u).add(V(Math.cos(a) * w, Math.sin(a) * w * flat, 0));
    });
  }
  done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 3));
    g.setIndex(this.idx);
    return g;
  }
}
/** The vane of a feather: broader on one side of its shaft, bowed, hollow underneath, with barbs that lie back. */
const vane = (c: Cast, len: number, wide: number, z0: number, m?: THREE.Matrix4, of = VANE) =>
  c.sheet(of, 14, 8, (u, v) => {
    const a = Math.abs(v),
      w = wide * Math.min(1, 0.3 + u * 2.6) * (u > 0.66 ? Math.sqrt(Math.max(0, 1 - ((u - 0.66) / 0.345) ** 2)) : 1) * (v < 0 ? 0.74 : 1),
      p = V(v * w + Math.sin(u * Math.PI) * 0.16 * wide, 0.05 - 0.34 * a * a * w + Math.sin(u * 3) * 0.06, z0 - u * len - a * w * 0.95 * (1 - u * u));
    return m ? p.applyMatrix4(m) : p;
  });

/** All of them fly along +z. */
export const SHAPES: Readonly<Record<Shape, () => THREE.BufferGeometry>> = {
  // a dart of white heat, flighted with three short vanes
  bolt: () => {
    const c = new Cast();
    c.rod(HOT, 8, 6, u => V(0, 0, 1.9 - u * 3.6), u => 0.3 * Math.sin(Math.PI * u ** 0.62) ** 0.9 + 0.004);
    for (let i = 0; i < 3; i++) vane(c, 1.5, 0.3, -0.35, new THREE.Matrix4().makeRotationZ((i / 3) * TAU).multiply(new THREE.Matrix4().makeRotationX(0.2)));
    return c.done();
  },
  // a crescent of hammered gold, ground sharp along its outer side, its inner side cut into the tips of feathers
  blade: () => {
    const c = new Cast(),
      at = (s: number) => (u: number, v: number) => {
        const a = (u - 0.5) * 2.7,
          w = 0.04 + 0.52 * Math.sin(u * Math.PI) ** 0.7,
          R = 1.5 + v * w;
        return V(Math.sin(a) * R, s * 0.17 * (1 - Math.abs(v)) * Math.min(1, w * 3), Math.cos(a) * R - 0.9);
      };
    c.sheet(EDGE, 20, 4, at(1)).sheet(EDGE, 20, 4, at(-1));
    return c.done();
  },
  // a tail feather of the hawk, point first
  quill: () => {
    const c = new Cast();
    vane(c, 4, 1.22, -0.7);
    c.rod(IVORY, 10, 5, u => V(Math.sin(clamp(u * 1.35 - 0.3, 0, 1) * Math.PI) * 0.13, 0.07 + Math.sin(u * 3) * 0.05, 0.1 - u * 4.6), u => lerp(0.1, 0.02, u));
    c.rod(HOT, 5, 5, u => V(0, 0.07, 1.05 - u * 1.3), u => 0.16 * Math.sin(Math.PI * u ** 0.7) + 0.003);
    return c.done();
  },
  // a head of split stone seamed with gold, on a gold shank with four vanes
  spear: () => {
    const c = new Cast();
    c.rod(STONE, 7, 4, u => V(0, 0, 3.3 - u * 3), u => 0.4 * Math.min(u / 0.62, (1 - u) / 0.38 + 0.3) + 0.004);
    c.rod(GOLD, 5, 6, u => V(0, 0, 0.4 - u * 3.6), u => lerp(0.17, 0.03, u) * (1 + 0.5 * Math.max(0, Math.sin(u * 22)) ** 4));
    for (let i = 0; i < 4; i++) vane(c, 2.3, 0.3, -0.4, new THREE.Matrix4().makeRotationZ((i / 4) * TAU + 0.785).multiply(new THREE.Matrix4().makeRotationX(0.27)), GILT);
    return c.done();
  },
  // a hooked talon: grown horn out of a sheath of gold
  claw: () => {
    const c = new Cast(),
      at = (s: number) => {
        const a = s * 1.62;
        return V(Math.sin(a) * 1.55 - 0.7, 0, Math.cos(a) * -2.3 + 1.4 + s * 0.2);
      },
      r = (s: number) => 0.46 * (1 - s) ** 0.72 * Math.min(1, 0.62 + s * 3) + 0.006;
    c.rod(HORN, 14, 7, u => at(0.1 + u * 0.9), u => r(0.1 + u * 0.9), 1.15);
    c.rod(GOLD, 5, 7, u => at(u * 0.3 - 0.06), u => r(clamp(u * 0.3, 0, 1)) * (1.24 + 0.16 * Math.sin(u * 19)), 1.15);
    return c.done();
  },
};

/** One material for all of them. The colour of each one is no colour: how hot it is, how far it has burnt away, and a number of its own. */
export const forged = () => {
  brew();
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFume: FUME, uTime: TIME },
    vertexShader: `
      attribute vec3 aSkin;
      varying vec3 vN,vE,vP;
      varying vec3 vS,vK;
      void main(){
        vS=aSkin;
        vK=instanceColor;
        vP=position;
        vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);
        vN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;
        vE=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vN,vE,vP;
      varying vec3 vS,vK;
      ${FUMES}
      ${HEAT}
      float hash(float p){ return fract(sin(p*127.1)*437.5); }
      void main(){
        vec3 E=normalize(vE), N=normalize(vN);
        if(dot(N,E)<0.) N=-N;
        const vec3 SUN=vec3(.38,.78,.5);
        float u=vS.y, v=vS.z, a=abs(v), side=sign(v), of=floor(vS.x+.5), hot=vK.x, own=vK.z*13.;
        // burning away: it goes in holes that glow round their rims
        float left=1.;
        if(vK.y>.001){
          left=fume(vec2(vP.z*1.7+own,vP.x*2.2))*.75+(1.-u)*.35-vK.y*1.15;
          if(left<0.) discard;
        }
        bool gilt=of>6.5;
        if(gilt) of=2.;
        vec3 c, ember=vec3(0.);
        float shine=30., gleam=.5;
        if(of<.5){                       // white heat, boiling off backward
          float n=fume(vec2(atan(vP.y,vP.x)*1.2+own,vP.z*1.5+uTime*7.));
          c=vec3(.02);
          ember=heat(clamp(1.02-u*1.2+(n-.45)*.8+hot*.2,.1,1.));
          gleam=0.;
        } else if(of<1.5){               // gold ground to an edge
          float tip=1.-abs(fract(u*7.)*2.-1.);
          if(v<-.98+tip*.62*smoothstep(0.,.12,u)*smoothstep(1.,.88,u)) discard;
          float ham=fume(vP.xz*4.5+own), line=smoothstep(.06,.0,abs(abs(v-.28)-.09));
          c=mix(vec3(.5,.2,.045),vec3(1.05,.6,.16),ham)*mix(1.,.25,line);
          N=normalize(N+vec3(ham-.5,0.,fume(vP.zx*4.5)-.5)*.9);
          float cut=smoothstep(.5,.96,v+(ham-.5)*.2), root=smoothstep(-.3,-.95,v);
          ember=heat(.55+cut*.5+hot*.2)*cut+vec3(1.1,.12,.03)*root*(.35+.5*fume(vec2(u*20.,uTime*3.)))+vec3(1.4,.6,.12)*line*(.25+.5*hot);
          gleam=1.3;
        } else if(of<2.5){               // a vane: barbs, dark bars, torn places, and an edge that is alight
          float q=u+a*.05, tear=q*8.+side*2.7, h=hash(floor(tear)+floor(own));
          if(fract(tear)<smoothstep(.3,1.,a)*step(.6,h)*.42) discard;
          float rim=1.-fume(vec2(q*11.,side*3.+own))*.26;
          if(a>rim) discard;
          float b=fract(q*30.+side*.25), barb=smoothstep(0.,.3,b)*smoothstep(1.,.62,b);
          float bar=smoothstep(.45,.75,sin(q*24.+a*1.5)*.5+.5)*smoothstep(.1,.34,a), end=smoothstep(.76,.8,u), last=smoothstep(.9,.93,u);
          c=mix(vec3(.72,.035,.04),vec3(1.2,.12,.08),barb)*(1.15-a*.35);
          c=mix(c,vec3(.95,.62,.3),smoothstep(.3,.05,a)*.6);
          c=mix(c,vec3(.16,.012,.035)*(.6+barb),max(bar*.6,end));
          c=mix(c,vec3(1.05,.82,.52)*(.6+.4*barb),last);
          N=normalize(N+vec3(barb-.5,0.,.5-barb)*.5);
          float f=fume(vec2(q*7.-uTime*2.6,a*2.+own)), lit=smoothstep(.2,.02,rim-a)*smoothstep(.4,.72,f+hot*.12+u*.1);
          float run=fract(uTime*.9+vK.z)*1.5-.2;                // light that runs down it to the tip
          ember=heat(clamp(f*.7+.1+hot*.3,0.,1.))*lit+vec3(1.6,.42,.1)*(.4+.6*barb)*(smoothstep(.12,0.,abs(u-run+a*.1))*.5+hot*hot*.22*(1.-a));
          gleam=.34;
          if(gilt){ c=mix(vec3(.26,.08,.02),vec3(1.,.5,.1),barb*(1.-a*.55))*mix(1.,.45,bar); ember*=.55; gleam=1.1; }
        } else if(of<3.5){               // the shaft
          c=mix(vec3(1.,.84,.6),vec3(.75,.42,.2),u);
          ember=vec3(1.6,.75,.25)*hot*.4;
        } else if(of<4.5){               // stone, split along gold that shows how hot it runs
          float g=fume(vP.xy*2.2+vP.z*vec2(1.7,-1.3)+own), seam=thread(vP.xy*1.1+vP.z*vec2(.8,.6)+own);
          c=vec3(.2,.13,.14)*(.5+g);
          ember=heat(clamp(1.05-u*1.5+hot*.25+(g-.5)*.5,0.,1.))*smoothstep(.62,.0,u)+vec3(2.1,.95,.22)*smoothstep(.25,.8,seam)*(.6+.4*sin(uTime*13.-u*9.));
          gleam=.35;
        } else if(of<5.5){               // hammered gold
          float ham=fume(vP.xy*3.4+vP.z*vec2(2.1,1.7)+own);
          c=mix(vec3(.42,.16,.04),vec3(1.1,.64,.18),ham);
          N=normalize(N+(ham-.5)*.9);
          ember=vec3(1.5,.5,.08)*smoothstep(.34,.2,ham)*(.3+.7*hot);
          gleam=1.2;
        } else {                         // horn: rings of growth, dark at the root, glowing through toward the point
          float ring=sin(u*70.+fume(vec2(u*6.,v*2.))*7.)*.5+.5, vein=thread(vec2(u*5.+own,v*1.4));
          c=mix(vec3(.25,.05,.03),vec3(1.05,.86,.6),smoothstep(0.,.5,u+(fume(vec2(v*2.,u*4.))-.5)*.3))*(.66+.34*ring);
          ember=heat(clamp(u*1.1-.2+hot*.35,0.,1.))*smoothstep(.45,1.,u)*.8+vec3(2.,.6,.1)*smoothstep(.3,.85,vein)*(1.-u)*(.5+hot);
          gleam=1.; shine=46.;
        }
        float lamp=max(dot(N,SUN),0.), f=1.-abs(dot(N,E));
        c*=.42+.85*lamp+.22*N.y;
        c+=(vec3(1.,.8,.55)*pow(max(dot(N,normalize(SUN+E)),0.),shine)+vec3(1.,.32,.14)*f*f*f*.55)*gleam;
        c+=ember;
        if(vK.y>.001) c=mix(c,heat(.75-left*2.),smoothstep(.22,0.,left));
        gl_FragColor=vec4(c,1.);
      }`,
  });
};

/* ---------- bands ---------- */
/** What a band is of. */
export const PLUME = 0,
  SLASH = 1,
  WIND = 2,
  HOOP = 3,
  WAKE = 4;
const MOST = 1500;
/** Wide bands that always turn to face you, rebuilt every frame: `start`, `to` for each point, `end`. */
export class Streams {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly at: THREE.BufferAttribute;
  private readonly dir: THREE.BufferAttribute;
  private readonly look: THREE.BufferAttribute;
  private readonly run: THREE.BufferAttribute;
  private n = 0;
  private from = 0;
  private long = 0;
  private of = PLUME;
  private own = 0;

  constructor() {
    brew();
    const g = new THREE.BufferGeometry(),
      index = new Uint16Array((MOST - 1) * 6),
      attr = (name: string, size: number) => {
        const a = new THREE.BufferAttribute(new Float32Array(MOST * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      };
    for (let i = 0; i < MOST - 1; i++) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.at = attr('position', 3);
    this.dir = attr('aDir', 3);
    this.look = attr('aLook', 4); // which side, half its width, how hot, how solid
    this.run = attr('aRun', 3); // metres along it, what it is of, a number of its own
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        uniforms: { uFume: FUME, uTime: TIME },
        vertexShader: `
          attribute vec3 aDir,aRun;
          attribute vec4 aLook;
          varying vec4 vL;
          varying vec3 vR;
          void main(){
            vec4 mv=viewMatrix*vec4(position,1.);
            vec3 s=cross((viewMatrix*vec4(aDir,0.)).xyz,mv.xyz);
            float w=aLook.y>0.?clamp(aLook.y,-mv.z*.005,-mv.z*.034):0.; // neither thinner than shows, nor so wide close by that it hides the fight
            mv.xyz+=s/max(length(s),1e-5)*w*aLook.x;
            vL=vec4(aLook.x,w,aLook.z,aLook.w*smoothstep(4.,15.,-mv.z));
            vR=aRun;
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec4 vL;
          varying vec3 vR;
          ${FUMES}
          ${HEAT}
          void main(){
            float x=abs(vL.x), s=sign(vL.x), a=vR.x, of=floor(vR.y+.5), own=vR.z, on=vL.w, hot=vL.z;
            vec3 c; float al;
            if(of<.5){
              // a feather of fire: barbs swept back from a bright shaft, each alight and torn at its end
              float q=a-x*1.5, flow=uTime*5.;
              float lump=fume(vec2(q*.62-flow*.6,x*1.1+s*3.+own)), barb=fume(vec2(q*2.7-flow,x*.5+s*5.+own));
              float body=smoothstep(0.,.2,1.03-x-(lump*.62+barb*.5)*(.34+(1.-on)*.9)*(.35+x));
              float core=smoothstep(.16,.03,x+(lump-.5)*.07);
              float h=clamp(body*(1.12-x*1.05)-barb*.5+hot*.42-(1.-on)*.35,0.,1.);
              c=heat(h); c=mix(c,vec3(2.2,1.7,.95)*(.4+.6*hot),core*on);
              al=max(body*mix(.62,.93,h),core)*smoothstep(0.,.25,on);
            } else if(of<1.5){
              // the slash of a blade: one hard bright lip, and the light behind it combed out into threads
              float e=(vL.x*own+1.)*.5, comb=fume(vec2(a*.1-uTime*.8,e*7.)), fine=fume(vec2(a*.22-uTime*1.6,e*17.+3.));
              float lip=smoothstep(.86,.95,e)*smoothstep(1.,.985,e);
              float body=smoothstep(.0,.35,e*1.12-(comb*.6+fine*.4)*(.72+(1.-on)*.75)+.08)*smoothstep(1.,.96,e);
              float h=clamp(e*e*.86+fine*.22-.16-(1.-on)*.4+hot*.1,0.,1.);
              c=mix(heat(h),vec3(2.2,1.75,1.05),lip*on);
              al=max(body*mix(.35,.9,h),lip)*smoothstep(0.,.3,on);
            } else if(of<2.5){
              // air pressed hard: pale streaks drawn out along it, red where they are hottest
              float n=fume(vec2(a*.12-uTime*3.,vL.x*3.4+own)), t=thread(vec2(a*.07-uTime*1.3,vL.x*1.2+own));
              float body=smoothstep(.25,.7,n*1.25-x*x*.75+.05)*(1.-x*x);
              c=mix(vec3(.95,.05,.04),vec3(1.9,.8,.42),clamp(body*.7+t*.7-.3+hot*.35,0.,1.));
              al=clamp(body*.8+t*(1.-x),0.,1.)*on;
            } else if(of<3.5){
              // a hoop of flame, thin in the middle, licking outward
              float e=vL.x*own, n=fume(vec2(a*1.15,e*1.2-uTime*3.4)), m=fume(vec2(a*2.9+3.,e*2.-uTime*6.));
              float out_=e>0.?1.-e-(n*.65+m*.5)*(.5+e*.9)+.12:1.+e*2.6;
              float body=smoothstep(0.,.22,out_), core=smoothstep(.13,.02,abs(e+.12+(n-.5)*.1));
              c=mix(heat(clamp(body*(.72-abs(e)*.55)+hot*.35-m*.2,0.,1.)),vec3(2.2,1.6,.8),core);
              al=max(body*.72,core)*on;
            } else {
              // what a spear leaves: the air shut behind it in a row of long diamonds, held between two gold threads that cross
              float n=fume(vec2(a*.9+own,vL.x*1.8-uTime*2.)), g=a*.55, w=abs(sin(g))*(.62+.2*(1.-on));
              float wire=smoothstep(.13,.03,abs(x-w)+(n-.5)*.1*(2.-on));
              float body=smoothstep(.02,.4,w-x+(n-.5)*.5)*on*on, node=pow(1.-abs(sin(g)),3.)*smoothstep(.3,.02,x);
              c=heat(clamp(body*(.6+n*.4)+wire*.8+node*.7-(1.-on)*.25,0.,1.));
              al=clamp(max(body*.55*(.4+n),max(wire,node))*smoothstep(0.,.35,on),0.,1.);
            }
            if(al<.01) discard;
            gl_FragColor=vec4(c*al,al);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }
  begin() {
    this.n = this.from = 0;
  }
  /** `own` moves the pattern along, so that no two look alike. For a slash and a hoop it is which side is the outside, 1 or -1. */
  start(of: number, own: number) {
    this.from = this.n;
    this.long = 0;
    this.of = of;
    this.own = own;
  }
  to(x: number, y: number, z: number, wide: number, hot: number, solid: number) {
    if (this.n >= MOST) return;
    const i = this.n++ * 2,
      p = this.at.array;
    if (this.n - 1 > this.from) this.long += Math.hypot(x - p[i * 3 - 3], y - p[i * 3 - 2], z - p[i * 3 - 1]);
    for (let k = 0; k < 2; k++) {
      this.at.setXYZ(i + k, x, y, z);
      this.look.setXYZW(i + k, k * 2 - 1, wide, hot, solid);
      this.run.setXYZ(i + k, this.long, this.of, this.own);
    }
  }
  end() {
    const a = this.from,
      z = this.n - 1;
    if (z - a < 1) {
      this.n = a;
      return;
    }
    const p = this.at.array;
    for (let i = a; i <= z; i++) {
      const q = Math.min(z, i + 1) * 6,
        o = Math.max(a, i - 1) * 6;
      for (let k = 0; k < 2; k++) this.dir.setXYZ(i * 2 + k, p[q] - p[o], p[q + 1] - p[o + 1], p[q + 2] - p[o + 2]);
    }
    for (const i of [a, z]) for (let k = 0; k < 2; k++) this.look.setY(i * 2 + k, 0);
  }
  finish() {
    this.mesh.visible = this.n > 1;
    if (this.n < 2) return;
    this.mesh.geometry.setDrawRange(0, (this.n - 1) * 6);
    for (const a of [this.at, this.dir, this.look, this.run]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 2 * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/* ---------- bells ---------- */
/** What a bell is. */
export const CONE = 0,
  PUNCH = 1,
  PETALS = 2;
const BELLS = 64;
/** Round things that open out from a point: flat ones and deep ones, all one draw. */
export class Bells {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly look: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor() {
    brew();
    const g = new THREE.BufferGeometry(),
      pos: number[] = [],
      idx: number[] = [],
      R = 5,
      S = 28;
    for (let i = 0; i <= R; i++)
      for (let k = 0; k <= S; k++) {
        pos.push(i / R, k / S, 0);
        if (i < R && k < S) {
          const a = i * (S + 1) + k,
            b = a + S + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); // how far out, and how far round
    g.setIndex(idx);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(BELLS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLook', this.look); // how far through its life, what it is, a number of its own, how solid
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        uniforms: { uFume: FUME, uTime: TIME },
        vertexShader: `
          attribute vec4 aLook;
          varying vec2 vP;
          varying vec4 vL;
          void main(){
            vP=position.xy;
            vL=aLook;
            float a=position.y*6.28318, r=position.x;
            vec4 mv=modelViewMatrix*instanceMatrix*vec4(cos(a)*r,sin(a)*r,-pow(r,1.35),1.);
            vL.w*=smoothstep(3.,12.,-mv.z);
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vP;
          varying vec4 vL;
          ${FUMES}
          ${HEAT}
          void main(){
            float r=vP.x, w=vP.y, t=vL.x, of=floor(vL.y+.5), own=vL.z*16.;
            vec3 c; float al;
            if(of<.5){
              // the air a fast bolt pushes aside: streaks that run back along the cone, brightest where it is pressed hardest
              float n=fume(vec2(w*32.+own,r*1.2-uTime*7.)), m=fume(vec2(w*16.,r*.7-uTime*4.+own));
              float body=smoothstep(.42,.82,n*.6+m*.55+(1.-r)*.22)*smoothstep(1.,.45,r)*smoothstep(0.,.1,r);
              c=heat(clamp(.72-r*.7+n*.3,0.,1.));
              al=body*.7;
            } else if(of<1.5){
              // the ring it punches: a hard front that breaks into tongues as it spreads, and the dark it leaves inside
              float n=fume(vec2(w*16.+own,r*1.6-t*1.4)), m=fume(vec2(w*48.,r*2.6-t*3.));
              float e=r+(n-.5)*.24;
              float front=smoothstep(.55,.82,e)*smoothstep(1.02,.84,e+m*.16), tail=smoothstep(.34,.74,e)*smoothstep(.86,.74,e);
              float left=smoothstep(t*1.15-.3,t*1.15+.12,n*.7+m*.3+.1);
              c=heat(clamp(front*.62-t*.4+m*.34+tail*.12,0.,1.));
              al=max(front*.95,tail*.5*n*1.4)*left;
            } else {
              // petals: eight feathers of fire thrown out of one point
              float k=w*8.+own, p=abs(fract(k)-.5)*2., one=fract(sin(floor(k)*12.9+own)*43.7);
              float far=(.55+.45*one)*(1.-pow(1.-min(1.,t*1.6),3.)), s=r/max(far,.01);
              float wide=.78*pow(clamp(s,0.,1.),.45)*sqrt(max(0.,1.-s*s*.94));
              float n=fume(vec2(s*3.4-p*1.5-t*2.+one*9.,p*1.2+floor(k)*3.));
              float body=smoothstep(0.,.2,wide-p-n*(.25+t*.75)*.62)*step(s,1.);
              float shaft=smoothstep(.17,.03,p)*step(s,.93);
              c=mix(heat(clamp(body*1.15-p*.5-t*.75+n*.22,0.,1.)),vec3(2.2,1.7,1.),shaft*(1.-t));
              al=max(body*(1.-smoothstep(.62,1.,t)),shaft*(1.-t))*smoothstep(t*1.1-.35,t*1.1-.15,s);
            }
            al*=vL.w;
            if(al<.01) discard;
            gl_FragColor=vec4(c*al,al);
          }`,
      }),
      BELLS,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    this.mesh.count = 0;
  }
  begin() {
    this.n = 0;
  }
  add(m: THREE.Matrix4, of: number, t: number, own: number, solid = 1) {
    if (this.n >= BELLS) return;
    m.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.look.setXYZW(this.n++, t, of, own, solid);
  }
  finish() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
  }
}

/* ---------- the rake ---------- */
export const STROKES = [-1, 0, 1] as const;
/** Where a stroke is, `u` running from 0 to 1 along it. x and y run from -1 to 1. */
export const stroke = (i: number, u: number, out: THREE.Vector3) => {
  const x = u * 2 - 1;
  return out.set(x * (1 - Math.abs(i) * 0.07), i * 0.3 + 0.17 + (1 - x * x) * 0.24 - 0.1, (1 - x * x) * 0.2);
};
/** Three strokes, each bowed and drawn to a point at both ends, with room on both sides for the crust. */
export function gashes() {
  const N = 34,
    p = V(),
    pos: number[] = [],
    at: number[] = [],
    idx: number[] = [];
  for (const i of STROKES)
    for (let j = 0; j <= N; j++) {
      const u = j / N,
        w = 0.3 * Math.sin(Math.PI * u ** 0.75) ** 0.8;
      stroke(i, u, p);
      const n = pos.length / 3;
      pos.push(p.x, p.y - w, p.z, p.x, p.y + w, p.z);
      at.push(u, -1, i, u, 1, i);
      if (j < N) idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  return g;
}
export const gashMaterial = () => {
  brew();
  return new THREE.ShaderMaterial({
    ...LAID,
    uniforms: { uFume: FUME, uTime: TIME, uGo: { value: 0 }, uOut: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: `
      attribute vec3 aAt;
      varying vec3 vAt;
      void main(){ vAt=aAt; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    // uGo is how far across the talons are, and uOut how far it has closed behind them
    fragmentShader: `
      uniform float uGo,uOut,uSeed,uTime;
      varying vec3 vAt;
      ${FUMES}
      ${HEAT}
      void main(){
        float u=vAt.x, y=vAt.y*2.3, v=abs(y), id=vAt.z*3.+uSeed, lag=(vAt.z+1.)*.05;
        float here=smoothstep(uGo-lag,uGo-lag-.03,u);
        if(here<.01) discard;
        float lump=fume(vec2(u*8.+id,sign(y)*2.)), fine=fume(vec2(u*27.-id,sign(y)*3.+1.));
        float fresh=smoothstep(.22,0.,uGo-lag-u);
        float shut=clamp(uOut*1.45-u*.4,0.,1.);              // it closes from where it began
        float w=(1.-shut*shut)*(.42+.55*lump+.28*fine)*(1.-fresh*.35);
        float in_=smoothstep(w,w-.09,v);
        // down inside it: a furnace, with molten threads crawling over each other at two depths
        float deep=clamp(1.-v/max(w,.05),0.,1.);
        float far=fume(vec2(u*13.-uTime*1.7+id,y*1.3)), web=thread(vec2(u*5.5+id,y*.8-uTime*.55)), near=thread(vec2(u*9.-id+uTime*.4,y*1.3+uTime*.3));
        float h=deep*.62+far*.42-.2+web*.42+near*.22+fresh*.5-uOut*.62;
        vec3 c=heat(clamp(h,0.,1.));
        // its lips are the brightest thing, and thin
        float lip=smoothstep(.13,.01,abs(v-w+.05))*(1.-uOut*.85);
        c=mix(c,vec3(2.2,1.6,.8),lip*smoothstep(.3,.68,fine*.6+far*.5)*.95);
        // outside, the air is burnt to a crust that goes on cracking away from the cut
        float crust=smoothstep(w+.95,w-.1,v+(lump-.5)*.7)*(1.-in_);
        float crack=smoothstep(.3,.8,thread(vec2(u*11.+id,y*1.5)))*smoothstep(w+1.25*smoothstep(0.,.3,uOut+.12),w,v);
        vec3 k=vec3(.07,.008,.012)+heat(clamp(.75-(v-w)*.45-uOut*.55,0.,1.))*crack;
        float a=max(in_,max(crust*.62,crack*.95*(1.-in_)));
        c=mix(k,c,in_);
        a*=here*(1.-smoothstep(.66,1.,uOut));
        if(a<.01) discard;
        gl_FragColor=vec4(c*a,a);
      }`,
  });
};
