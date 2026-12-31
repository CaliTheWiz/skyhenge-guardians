/* SKYHENGE GUARDIANS / umbra.ts
   Black fire with deep space inside it, which is what the Shadow's upgrades are made of: long tears in the air, slits, ragged holes, tongues of
   flame, the hooded figures that rise, and the ship's own hull. The stars stand still in the sky while things move over them, so that all of it looks
   like a hole burnt through to them. Flat pieces are one draw, hulls another. Who is hurt by it is in gloom.ts, haunt.ts and prowl.ts, and nightworks.ts wears the same fire. */
import * as THREE from 'three';
import { clamp, rand } from './config';
import { TIME } from './textures';
import type { GameManager } from './main';

/** Noise, stars, and `space(d,far)`: what lies behind the picture that way. */
export const SPACE = `
  float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return vn(p)*.6+vn(p*2.1+7.)*.4; }
  float stars(vec2 p,float cut,float r){
    vec2 i=floor(p),f=fract(p)-.5; float h=h2(i); vec2 o=(vec2(h2(i+3.1),h2(i+8.7))-.5)*.6;
    return step(cut,h)*smoothstep(r,0.,length(f-o))*(.65+.35*sin(uTime*(2.+h*5.)+h*40.));
  }
  vec3 space(vec3 d,out float far){
    // the stars are laid out on the six sides of a box round the camera, so that they stay round overhead and in a dive
    vec3 b=abs(d); vec2 q=b.y>max(b.x,b.z)?d.xz/b.y+3.:b.x>b.z?d.zy/b.x+vec2(sign(d.x)*6.,0.):d.xy/b.z+vec2(0.,sign(d.z)*6.),m=d.xy+d.z*vec2(.62,-.86);
    float cloud=smoothstep(.5,.86,fbm(m*5.+2.)); far=smoothstep(.5,.88,fbm(m*8.+11.));
    vec3 c=vec3(.006,.004,.022)+vec3(.21,.04,.42)*cloud+vec3(.02,.17,.36)*far+vec3(.42,.07,.3)*cloud*far;
    return c+stars(q*55.,.70,.16)*vec3(1.6,1.5,2.1)+stars(q*110.+5.,.6,.2)*vec3(.65,.65,1.)+stars(q*24.+9.,.84,.1)*vec3(3.4,3.,3.8);
  }`;

/** What a piece can be. A tear runs from one point to another; the rest stand on their axis and face the lens. */
export const TEAR = 0,
  SLIT = 1,
  HOLE = 2,
  FLAME = 3,
  FIGURE = 4,
  /** The same figure with two arms, that go up as `tongues` goes from 0 to 1. */
  GIANT = 5,
  /** A manta seen from behind and above, its head at `to`. */
  MANTA = 6;
interface Piece {
  readonly of: number;
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly v: THREE.Vector3;
  readonly wide: number;
  readonly life: number;
  /** Seconds it takes to open, and the share of its life after which it closes. */
  readonly rise: number;
  readonly hold: number;
  readonly heat: number;
  readonly own: number;
  t: number;
}
const MOST = 96,
  TWINS = 24,
  UP = new THREE.Vector3(0, 1, 0),
  O = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _c = new THREE.Color(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c0 = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3();

export class Umbra {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** The ship's own hull, cut out of the same dark. */
  readonly twins: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private lit = false;
  private readonly at: THREE.InstancedBufferAttribute[];
  private readonly all: Piece[] = [];
  private n = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly game: GameManager,
  ) {
    const plane = new THREE.PlaneGeometry(1, 1, 2, 18),
      g = new THREE.InstancedBufferGeometry();
    g.setIndex(plane.index);
    g.setAttribute('position', plane.attributes.position);
    g.setAttribute('uv', plane.attributes.uv);
    this.at = (['aFrom', 'aTo', 'aLook', 'aMore'] as const).map((name, i) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * (i < 2 ? 3 : 4)), i < 2 ? 3 : 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending, // laid over the picture, so that it is dark against a bright sky
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uTime: TIME },
        vertexShader: `
          attribute vec3 aFrom,aTo; attribute vec4 aLook,aMore;
          varying vec2 vU; varying vec3 vD; varying vec4 vL,vM;
          void main(){
            vU=uv; vL=aLook; vM=aMore;
            vec3 p=mix(aFrom,aTo,uv.y), eye=cameraPosition-(aLook.y<.5?p:(aFrom+aTo)*.5), s=cross(aTo-aFrom,eye);
            float w=aLook.x;
            if(aLook.y<.5) w*=clamp(length(eye)/42.,.08,1.7); // about as wide on the screen near as far, so that it doesn't cover what it is aimed at
            p+=s/max(length(s),1e-4)*(uv.x*2.-1.)*w;
            vM.z=distance(aFrom,aTo);
            vD=p-cameraPosition;
            gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
          }`,
        fragmentShader: `
          uniform float uTime; varying vec2 vU; varying vec3 vD; varying vec4 vL,vM;
          ${SPACE}
          float limb(vec2 p,vec2 a,vec2 b,float r0,float r1){ vec2 d=b-a; float k=clamp(dot(p-a,d)/dot(d,d),0.,1.); return mix(r0,r1,k)-length(p-a-d*k); }
          void main(){
            float x=vU.x*2.-1.,ax=abs(x),v=vU.y,y=v*2.-1.,of=floor(vL.y+.5),on=vL.z,own=vL.w,b,eyes=0.;
            if(of<.5){
              float m=v*vM.z, n=fbm(vec2(m*.17+own,sign(x)*3.+uTime*1.5)), t=fbm(vec2(m*.55-uTime*9.,x*1.6+own));
              b=on*(.42+n*.85)*smoothstep(0.,.06,v)*smoothstep(1.,.985,v)-ax-t*.42*(.35+ax);
            } else if(of<1.5){
              float n=fbm(vec2(y*2.6+own,sign(x)*3.+uTime*.7)), t=fbm(vec2(y*7.+own,x*2.5-uTime*2.5));
              b=on*max(1.-y*y,0.)*(.45+n*.85)-ax-t*.62*(.3+ax);
            } else if(of<2.5){
              float r=length(vec2(x,y)); vec2 d=vec2(x,y)/max(r,1e-3);
              float n=fbm(d*1.7+own+uTime*.5), t=fbm(d*4.3+own-vec2(0.,uTime*1.8)+r);
              b=on*(.34+n*.62+t*.42-.16)-r;
            } else if(of<3.5){
              vec2 p=vec2(x*vM.x+own,v*1.9-uTime*1.7); float n=fbm(p+vec2(fbm(p*1.3+4.)*.9,0.));
              b=n*1.25+.18-v*(1.05+(1.-on)*1.6)-(1.-on)*.35-smoothstep(.62,1.,ax)*.6-smoothstep(.3,0.,v)*1.25;
            } else if(of>5.5){
              // wings swept back to long tips that beat, two horns, a thin tail, and fire along everything that trails
              float beat=sin(uTime*7.+own)*ax*ax*.3, yy=y-beat, n=fbm(vec2(x*3.4+own,yy*2.6+uTime*2.6));
              b=min(.4-.66*ax*ax-yy,yy+.36-.74*ax+.64*ax*ax-(n-.3)*.34*(1.-ax*.4))*.9;
              b=min(b,(1.-ax)*.8);
              vec2 q=vec2(ax,y);
              b=max(b,limb(q,vec2(.0,.3),vec2(.0,-.2),.17,.12));
              b=max(b,limb(q,vec2(.09,.36),vec2(.12,.74),.065,.02));
              b=max(b,limb(vec2(x,y),vec2(0.,-.2),vec2(sin(uTime*5.+own)*.07,-.96),.06,.0));
              b=(b-(1.-on)*.4)*1.7;
              eyes=vM.w*smoothstep(.03,.01,abs(y-.36-(ax-.1)*.5))*smoothstep(.03,.05,ax)*smoothstep(.17,.13,ax);
            } else {
              bool giant=of>4.5; if(giant) x*=1.55;
              // a hood that ends in a point, shoulders, and a cloak that burns away toward the ground
              float sway=x-sin(uTime*3.6+y*3.2+own)*.16*(1.-v)*(1.-v), sx=abs(sway);
              vec2 p=vec2(sway*3.2+own,v*2.4-uTime*1.9); float n=fbm(p+vec2(fbm(p*1.4+4.)*.8,0.));
              float hood=.33*sqrt(clamp((.97-y)/.5,0.,1.))-smoothstep(.55,.24,y)*.09;
              float cloak=.18+.52*sqrt(clamp((.42-y)/.7,0.,1.))-.22*smoothstep(.0,-.6,y)+.16*smoothstep(-.3,-1.,y);
              b=max(hood,cloak*step(y,.42))-sx-(n-.35)*.3*smoothstep(.5,0.,y);
              b=min(b,(y+1.12-n*1.35)*.55+.12*(1.-sx));
              if(giant){
                // each arm goes out from the shoulder to an elbow and up or down to a hand with three long claws
                float up=vM.x; vec2 q=vec2(abs(x),y), e=vec2(mix(1.05,1.2,up),mix(-.2,.22,up)), h=vec2(mix(1.3,1.12,up),mix(-.72,.66,up)), t=normalize(h-e), s=vec2(t.y,-t.x);
                float arm=max(limb(q,vec2(.4,.16),e,.3,.2),limb(q,e,h,.2,.15))-(n-.35)*.3;
                for(int i=-1;i<2;i++){ vec2 o=h+s*float(i)*.15; arm=max(arm,limb(q,o,o+t*.42+s*float(i)*.06-s*.1,.1,-.02)); }
                b=max(b,arm);
              }
              b=(b-(1.-on)*.5)*1.5;
              // two slits of eyes, for as long as it looks this way
              eyes=vM.w*smoothstep(.055,.02,abs(y-.52-(sx-.1)*.5))*smoothstep(.02,.05,sx)*smoothstep(.2,.15,sx);
            }
            float a=smoothstep(0.,.05,b); if(a<.02) discard;
            float rim=smoothstep(.17,.03,b),far; vec3 c=space(normalize(vD),far);
            vec3 hot=mix(vec3(.95,.32,2.4),vec3(.35,.85,2.6),far*.8);
            c+=hot*rim*rim*vM.y+vec3(1.5,1.,2.6)*pow(clamp(rim,0.,1.),6.)*.55*vM.y;
            c+=vec3(2.2,1.5,4.2)*eyes;
            gl_FragColor=vec4(c*a,a);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
    this.twins = new THREE.InstancedMesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME },
        vertexShader: `
          varying vec3 vN,vD,vP; varying vec3 vL;
          void main(){
            vP=position; vL=instanceColor;
            // the second of each pair is a little fatter and shows only from inside: the burning edge round the first
            vec3 q=position; if(vL.z<0.) q+=normal*.12;
            vec4 p=modelMatrix*instanceMatrix*vec4(q,1.);
            vN=mat3(instanceMatrix)*normal; vD=p.xyz-cameraPosition;
            gl_Position=projectionMatrix*viewMatrix*p;
          }`,
        fragmentShader: `
          uniform float uTime; varying vec3 vN,vD,vP; varying vec3 vL;
          ${SPACE}
          void main(){
            // it burns away from the edges of its own noise as it opens and shuts
            float n=fbm(vec2(vP.x*.9+abs(vL.z),vP.z*.7-uTime*1.4)), left=vL.x*1.25-n; if(left<.02) discard;
            if(vL.z<0.){ if(gl_FrontFacing) discard; gl_FragColor=vec4(mix(vec3(.9,.32,2.1),vec3(.45,.7,2.2),n*n)*vL.y,1.); return; }
            float rim=pow(1.-min(1.,abs(dot(normalize(vN),normalize(vD)))),4.),far; vec3 c=space(normalize(vD),far);
            vec3 hot=mix(vec3(.95,.32,2.4),vec3(.35,.85,2.6),far*.8);
            c+=hot*(rim*1.1+smoothstep(.16,.02,left)*1.6)*vL.y;
            gl_FragColor=vec4(c,1.);
          }`,
      }),
      TWINS,
    );
    this.twins.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(TWINS * 3).fill(1), 3);
    this.twins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.twins.frustumCulled = false;
    this.twins.visible = false;
    this.twins.count = 0;
  }
  /** Puts it into the scene, the first time a ship needs it. */
  light() {
    if (this.lit) return;
    this.lit = true;
    this.twins.geometry = this.game.skiff.decoy.geometry;
    for (const m of [this.mesh, this.twins]) {
      this.scene.add(m);
      this.game.ahead(m);
    }
  }
  clear() {
    this.all.length = 0;
  }
  /** Something that opens and shuts by itself. */
  open(of: number, from: THREE.Vector3, to: THREE.Vector3, wide: number, life: number, { rise = 0.05, hold = 0.35, heat = 1, v }: { rise?: number; hold?: number; heat?: number; v?: THREE.Vector3 } = {}) {
    if (this.all.length > 40) this.all.shift();
    this.all.push({ of, from: from.clone(), to: to.clone(), v: v?.clone() ?? new THREE.Vector3(), wide, life, rise, hold, heat, own: rand(40), t: 0 });
  }
  /** A ragged hole this far across. */
  hole(p: THREE.Vector3, r: number, life: number, heat = 1) {
    this.open(HOLE, _a.copy(p).addScaledVector(UP, -r), _b.copy(p).addScaledVector(UP, r), r, life, { heat, rise: 0.07, hold: 0.3 });
  }
  /** Sparks of the fire, violet and blue, thrown along `d`. */
  embers(p: THREE.Vector3, d: THREE.Vector3, n: number, pace: number) {
    for (let i = 0; i < n; i++) {
      const v = pace * rand(0.3, 1),
        blue = i % 3 === 0;
      this.game.fx.spark(p.x, p.y, p.z, (d.x * 0.7 + rand(-1, 1)) * v, (d.y * 0.7 + rand(-0.8, 1)) * v, (d.z * 0.7 + rand(-1, 1)) * v, rand(0.3, 0.75), rand(0.08, 0.2), blue ? 0.6 : 1.5, blue ? 1.3 : 0.55, 3.5, 6, 2);
    }
  }
  /** Cuts in the air side by side at `p`, `long` metres to each side of it, leaning by `slant`. */
  claw(p: THREE.Vector3, long: number, n: number, slant: number, life = 0.4) {
    const { eye } = this.game.rig;
    _d.copy(p).sub(eye).normalize();
    _u.crossVectors(_d, UP).normalize();
    _w.crossVectors(_u, _d);
    const c = Math.cos(slant),
      s = Math.sin(slant);
    for (let i = 0; i < n; i++) {
      const off = (i - (n - 1) / 2) * long * 0.42,
        L = long * (1 - 0.18 * Math.abs(i - (n - 1) / 2));
      _c0.copy(p).addScaledVector(_u, c * off).addScaledVector(_w, s * off);
      this.open(SLIT, _a.copy(_c0).addScaledVector(_u, s * L).addScaledVector(_w, -c * L), _b.copy(_c0).addScaledVector(_u, -s * L).addScaledVector(_w, c * L), long * (n > 1 ? 0.15 : 0.13), life, { rise: 0.04, hold: 0.2 });
    }
  }
  update(dt: number) {
    for (let i = this.all.length - 1; i >= 0; i--) {
      const o = this.all[i];
      o.from.addScaledVector(o.v, dt);
      o.to.addScaledVector(o.v, dt);
      if ((o.t += dt) >= o.life) this.all.splice(i, 1);
    }
  }
  /** One piece for this picture only. `tongues` is how many flames stand side by side in half of it, `eyes` how bright a figure's are. */
  put(of: number, from: THREE.Vector3, to: THREE.Vector3, wide: number, open: number, own: number, heat = 1, tongues = 3, eyes = 0) {
    if (this.n >= MOST) return;
    const i = this.n++,
      [p, q, look, more] = this.at;
    p.setXYZ(i, from.x, from.y, from.z);
    q.setXYZ(i, to.x, to.y, to.z);
    look.setXYZW(i, wide, of, open, own);
    more.setXYZW(i, tongues, heat, 0, eyes);
  }
  /** The ship's own hull there, its nose along `d` and its back toward `up`, for this picture only. */
  twin(p: THREE.Vector3, d: THREE.Vector3, up: THREE.Vector3, size: number, open: number, heat: number, own: number) {
    const t = this.twins;
    if (t.count > TWINS - 2) return;
    _m.compose(p, _q.setFromRotationMatrix(_m.lookAt(O, d, up)), _s.setScalar(size));
    for (const side of [1, -1]) {
      t.setMatrixAt(t.count, _m);
      t.setColorAt(t.count++, _c.setRGB(open, heat, side * (own + 1)));
    }
  }
  draw(go: () => void) {
    if (!this.lit) return;
    this.n = this.twins.count = 0;
    for (const o of this.all) {
      const k = o.t / o.life,
        shut = clamp((k - o.hold) / (1 - o.hold), 0, 1);
      this.put(o.of, o.from, o.to, o.wide, Math.min(1, 0.25 + o.t / o.rise) * (1 - shut * shut), o.own, o.heat * (1 + 1.6 * Math.exp(-o.t * 14))); // brightest as it opens
    }
    go();
    this.mesh.visible = this.n > 0;
    this.mesh.geometry.instanceCount = this.n;
    if (this.n) for (const a of this.at) a.needsUpdate = true;
    const t = this.twins;
    if (!(t.visible = t.count > 0)) return;
    t.geometry = this.game.skiff.decoy.geometry; // it changes with the skin
    t.instanceMatrix.needsUpdate = t.instanceColor!.needsUpdate = true;
  }
}
