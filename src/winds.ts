/* SKYHENGE GUARDIANS / winds.ts
   The Halo's wind: what it looks like, and what it does.
     Gun    pairs of rings that fly through one another, go on through whoever they hit and knock them into things
     Bomb   a whirlwind that walks to them, carries them round and up, and hurls them out as it goes
     Space  the sail thrown back: shots go round in it, and then a gust blows them and whoever is near away
     Boost  a tunnel of wind ahead of the bow that flings aside what is in it
   Who is thrown is only ever light enough to throw: turrets, crystals and bosses stay where they are and are hurt instead. What is thrown
   flies until it meets rock or one of its own, and breaks on that.

   All of it is bands of torn silk, lit like the sail is and burning gold where they tear, laid into another shape by one short shader: wind then
   costs one program, and what is between the bands costs a phone nothing and can be seen through. */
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
  _e = new THREE.Vector3(),
  _w = new THREE.Color(1, 1, 1),
  _q = new THREE.Quaternion(),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, -1);

/* ---------------- how it looks ---------------- */
/** How a whirlwind stands: how wide it is `h` of the way up. Written twice, here and in the shader, which also sways its middle. */
const girth = (h: number) => 1.6 + 13 * h ** 1.5;
const STANDS = `
  float girth(float h){ return 1.6+13.*pow(max(h,0.),1.5); }
  vec3 sway(float h,float t){ return vec3(sin(t*2.1-h*3.2)*(1.+2.6*h),0.,cos(t*1.7-h*2.7)*(1.+2.*h)); }`;

/** The light where it blows, for silk takes its colours from it as the sail does. Set for every picture. */
const LIGHT = { uSun: { value: new THREE.Vector3(0.42, 0.78, 0.46) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSkyC: { value: new THREE.Color(1, 1, 1) }, uLandC: { value: new THREE.Color(1, 1, 1) } };
/** What wind is made of: bands of silk, each a strip of points that one short shader lays where it belongs, and the gold hoops some of them
    run round. For each shape: its number there, how many bands, how many hoops, and how many points along one. */
type Shape = 'ring' | 'whirl' | 'tunnel' | 'gust' | 'burst' | 'catch';
const SHAPES: Record<Shape, readonly [number, number, number, number]> = {
  ring: [0, 6, 1, 20], // six blades of silk wrapped round a hoop of hot gold, slanted like a turbine's, each with a tail that whips out behind
  whirl: [1, 4, 0, 72], // standing on y: bands that climb round and round, with gaps to see through
  tunnel: [2, 13, 0, 56], // along -z: five long bands that wind away from the bow, and thin lengths that race down between them
  gust: [3, 11, 0, 20], // along -z: a flower thrown open, its petals curling back at the tips
  burst: [4, 9, 1, 14], // across z: what a hit leaves. They spring out from it and whip round
  catch: [5, 7, 0, 26], // across z: arms drawn in to the middle from all round
};
const strips = new Map<Shape, THREE.InstancedBufferGeometry>();
function strip(shape: Shape) {
  let g = strips.get(shape);
  if (!g) {
    const [, bands, hoops, long] = SHAPES[shape],
      plain = new THREE.PlaneGeometry(1, 1, 4, long),
      r = seeded(31 + shape.length);
    g = new THREE.InstancedBufferGeometry();
    g.index = plain.index;
    g.setAttribute('position', plain.attributes.position);
    g.setAttribute('uv', plain.attributes.uv);
    // how far round it starts, whether it is a hoop, and two numbers of its own
    const q = new Float32Array((bands + hoops) * 4);
    if (shape === 'tunnel') for (let i = 0; i < bands; i++) q.set(i < 5 ? [i / 5, 0, r(), r()] : [(i - 5) / (bands - 5), 0.25, r(), r()], i * 4);
    else for (let i = 0; i < bands + hoops; i++) q.set([i < bands ? i / bands : (i - bands) / hoops, +(i >= bands), r(), r()], i * 4);
    g.setAttribute('aI', new THREE.InstancedBufferAttribute(q, 4));
    strips.set(shape, g);
  }
  return g;
}
type Air = THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
function air(scene: THREE.Object3D, shape: Shape, seed = 0): Air {
  const m = new THREE.Mesh(
    strip(shape),
    new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        uFume: FUME,
        ...LIGHT,
        uForm: { value: SHAPES[shape][0] },
        uT: { value: seed * 7 },
        uA: { value: 1 },
        uSeed: { value: seed },
        uLong: { value: 1 },
        uBend: { value: new THREE.Vector3() },
      },
      // `u` runs along a band from its tail to its head, and `v` across it
      vertexShader: `
        attribute vec4 aI;
        uniform float uForm,uT,uSeed,uLong;
        uniform vec3 uBend;
        varying vec2 vS;
        varying vec3 vN,vW;
        varying vec4 vI;
        varying float vFar,vEnd;
        ${STANDS}
        float pipe(float h){ return ${WIND.tube[0].toFixed(1)}+6.*pow(1.-min(h*3.,1.),2.)+h*uLong*${WIND.tube[1].toFixed(3)}; }
        vec3 at(float u,float v){
          float i=aI.x*6.28318, w=v-.5, turn=fract(uSeed)<.25?1.:-1.;
          if(aI.y>.5){
            // a hoop: u goes round it and v round the wire
            float a=u*6.28318, b=v*6.28318, R=1., t=.06;
            vec3 o=vec3(0.);
            if(uForm>3.5){ R=.25+.95*sqrt(uLong); t=.05*(1.-uLong); }
            else R=1.+.03*sin(a*3.-uT*8.+uSeed);
            return o+vec3(cos(a)*(R+cos(b)*t),sin(a)*(R+cos(b)*t),sin(b)*t);
          }
          float slim=pow(max(sin(3.14159*min(u*.92+.04,1.)),0.),.6);
          if(uForm<.5){
            float peel=pow(1.-u,2.5), a=turn*(i+1.15*u-1.1*peel+uT*5.+w*.95*(.3+.7*slim)), b=.35+u*4.9, r=.31+.34*peel;
            return vec3(cos(a)*(1.+cos(b)*r),sin(a)*(1.+cos(b)*r),sin(b)*r*1.25+1.1*peel);
          }
          if(uForm<1.5){
            float h=clamp(u*1.04-.02+w*(.035+.1*u)*min(u*7.,1.),0.,1.2), a=i-u*(9.2+uSeed*2.)+uT*(4.4+uSeed*2.4);
            float r=girth(h)*(1.-.42*uSeed)*(1.+.05*sin(a*2.+uT*5.)-w*.16*(.3+u))+5.*smoothstep(.86,1.,u)*(1.-uSeed);
            return sway(h,uT)+vec3(cos(a)*r,h*${WIND.tall.toFixed(1)},-sin(a)*r);
          }
          if(uForm<2.5){
            bool thin=aI.y>.1;
            float h=thin?clamp(pow(fract(uT*(.9+.5*aI.z)+aI.w),1.3)*.95+(u-.5)*.2,0.,1.):u, a=i+h*(4.6+aI.z)-uT*5.+w*(thin?.1:.66-.4*h)*(.35+.65*slim);
            float r=pipe(h)*(thin?.86:1.+.05*sin(h*9.-uT*7.+aI.z*6.)+.1*w);
            return vec3(cos(a)*r,sin(a)*r,4.-h*uLong)+uBend*h*h;
          }
          if(uForm<3.5){
            float c=smoothstep(.5,1.,u), z=uLong*(.12+.88*u-.34*c*c)*(.7+.3*aI.z), a=i+u*1.3+c*.5+uT*1.5+w*.6*pow(max(1.-pow(u,2.6),0.),.7);
            float r=.7+z*.5*(.55+.45*u)+c*c*uLong*.16+.06*z*sin(w*6.+u*4.);
            return vec3(cos(a)*r,sin(a)*r,-z);
          }
          if(uForm<4.5){
            float k=uLong, r=(.15+1.35*sqrt(k))*(1.-(1.-u)*.72*(1.-k*.5))*(.75+.4*aI.z), a=turn*(i+u*1.15*(.4+k)+k*.7)+w*.62*slim*(1.1-.6*u);
            return vec3(cos(a)*r,sin(a)*r,r*r*.34+w*.25*slim);
          }
          float r=mix(1.1,1.,uLong)+(6.4-4.*uLong)*pow(1.-u,1.3)*(.7+.5*aI.z), a=i-(1.-u)*2.5-uT*9.+w*.5*slim;
          return vec3(cos(a)*r,sin(a)*r,-(1.-u)*2.6*(1.-uLong)+w*.5*slim);
        }
        void main(){
          vS=vec2(uv.y,uv.x);
          vI=aI;
          vec3 p=at(vS.x,vS.y), e=at(vS.x+.01,vS.y)-p, w=at(vS.x,vS.y+.02)-p, n=cross(e,w);
          n/=max(length(n),1e-6);
          vN=normalize(mat3(modelMatrix)*n);
          vec4 q=modelMatrix*vec4(p,1.), mv=viewMatrix*q;
          vW=normalize(cameraPosition-q.xyz);
          vFar=smoothstep(3.,13.,-mv.z); // it thins away right in front of the lens
          vEnd=1.;
          if(uForm>1.5&&uForm<2.5){
            float h=aI.y>.1?pow(fract(uT*(.9+.5*aI.z)+aI.w),1.3):vS.x;
            vEnd=smoothstep(.03,.22,h)*smoothstep(.92,.4,h);
          }
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        uniform float uForm,uT,uA,uSeed;
        uniform vec3 uSun,uSunC,uSkyC,uLandC;
        varying vec2 vS;
        varying vec3 vN,vW;
        varying vec4 vI;
        varying float vFar,vEnd;
        ${FUMES}
        void main(){
          float on=uA*vFar*vEnd;
          if(vI.y>.5){
            float a=min(on*1.4,1.);
            if(a<.03) discard;
            gl_FragColor=vec4(vec3(2.1,1.25,.34)*(.75+.5*fume(vec2(vS.x*16.,uT*3.)))*a,a);
            return;
          }
          // it is torn: most at its tail, and all of it as it goes. What is left at a tear burns gold
          float edge=1.-abs(vS.y*2.-1.), ends=smoothstep(0.,.3,vS.x)*smoothstep(1.,.9,vS.x);
          float far=uForm<.5?4.:uForm<1.5?22.:uForm<2.5?16.:5.;
          vec2 p=vec2(vS.x*far-uT*1.5+vI.z*11.,vS.y*2.2+vI.w*7.+uSeed*3.);
          float tear=fume(p*1.3)*(uForm<.5?.6:1.), left=min(edge*1.5,1.)*(.35+.65*ends)*mix(.5,1.,ends)+.28-tear*(.62+.25*(1.-vS.x))-(1.-on)*.95;
          if(left<0.) discard;
          float hot=smoothstep(uForm<.5?.07:.1,.0,left);
          // silk: fine threads along it, a sheen across them, and light through it from behind
          float thr=fume(vec2(vS.x*far*.4-uT*.6+vI.w*5.,vS.y*15.+vI.z*9.)), fold=fume(vec2(vS.x*far*.5-uT,vS.y*2.+vI.z*5.));
          vec3 n=normalize(vN), v=normalize(vW);
          n=normalize(n+(fold-.5)*.9*vec3(.6,.5,-.6));
          if(dot(n,v)<0.) n=-n;
          float sun=dot(n,uSun), lit=max(sun,0.), back=max(-sun,0.), rim=pow(1.-max(dot(n,v),0.),3.), shine=pow(max(dot(n,normalize(uSun+v)),0.),26.);
          vec3 silk=mix(vec3(.1,.5,.46),vec3(.78,1.,.84),smoothstep(.25,.75,thr*.6+fold*.5)), sky=mix(uLandC,uSkyC,n.y*.5+.5);
          vec3 c=silk*(sky*.55+uSunC*lit*.9)+silk*silk*uSunC*back*.55+uSkyC*rim*.45+uSunC*shine*.8;
          c=mix(c,vec3(2.3,1.22,.3),hot*.92);
          float a=smoothstep(0.,.03,left)*(uForm>1.5&&uForm<2.5?.8:uForm>.5&&uForm<1.5?.86:.95);
          gl_FragColor=vec4(c*a,a);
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
    this.walls[1].material.uniforms.uA.value = a;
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
    this.walls.forEach(m => (m.material.uniforms.uA.value = 1 - k));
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
  /** What a hit leaves: where, how wide, and how long ago. */
  private readonly bursts: { readonly m: Air; readonly v: THREE.Vector3; t: number; time: number; wide: number }[];
  private nextBurst = 0;
  private readonly arms: Air;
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
      big: 1,
      met: new Set<Target>(),
    }));
    this.tunnel = air(scene, 'tunnel');
    this.puff = air(scene, 'gust');
    this.bursts = Array.from({ length: 6 }, (_, i) => ({ m: air(scene, 'burst', i * 0.5), v: new THREE.Vector3(), t: 9, time: 1, wide: 1 }));
    this.arms = air(scene, 'catch');
  }
  reset() {
    for (const q of this.pairs) this.stop(q);
    this.flung.clear();
    this.swept.clear();
    this.long = this.shown = 0;
    this.puffT = 9;
    this.tunnel.visible = this.puff.visible = this.arms.visible = false;
    for (const b of this.bursts) ((b.t = 9), (b.m.visible = false));
  }
  /** Bands spring out at `p`, flat on to `way`, which is where what hit came along. */
  burst(p: THREE.Vector3, way: THREE.Vector3, wide: number, time = 0.38, drift = 0) {
    const b = this.bursts[(this.nextBurst = (this.nextBurst + 1) % this.bursts.length)],
      fx = this.game.fx;
    b.t = 0;
    b.time = time;
    b.wide = wide;
    b.v.copy(way).multiplyScalar(drift);
    b.m.position.copy(p);
    b.m.quaternion.setFromUnitVectors(Z, _e.copy(way).normalize());
    for (let i = 0; i < 16; i++) {
      const a = rand(TAU),
        v = (rand(3, 7) * wide) / time / 3;
      _e.set(Math.cos(a) - Math.sin(a) * 0.5, Math.sin(a) + Math.cos(a) * 0.5, rand(-0.5, 0.4)).applyQuaternion(b.m.quaternion);
      fx.spark(p.x, p.y, p.z, _e.x * v, _e.y * v, _e.z * v, rand(0.35, 0.8), rand(0.08, 0.2), 2.6, 1.5, 0.4, 4, 2.4);
    }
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
      this.burst(_b, u, 2.6 + R * 0.7, 0.38, 14);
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
    this.burst(b.p, up, 17 * big, 0.75);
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
    const { sun, hemi } = this.game.world,
      // only the hue of the light, with a little white in it: how bright it is swings far more than an attack may
      hue = (o: THREE.Color, c: THREE.Color, white: number) => o.copy(c).multiplyScalar(1 / Math.max(0.05, c.r, c.g, c.b)).lerp(_w, white);
    LIGHT.uSun.value.copy(sun.position).sub(sun.target.position).normalize();
    hue(LIGHT.uSunC.value, sun.color, 0.6);
    hue(LIGHT.uSkyC.value, hemi.color, 0.5);
    hue(LIGHT.uLandC.value, hemi.groundColor, 0.25);
    for (const q of this.pairs) {
      if (q.life <= 0) continue;
      const u = _d.copy(q.v).normalize(),
        R = this.radius(q),
        gone = q.spent >= 0 ? q.spent / 0.3 : 0,
        a = smooth(0, 0.06, q.age) * smooth(q.life, q.life - 0.16, q.age) * (1 - gone);
      _q.setFromUnitVectors(Z, u);
      q.rings.forEach((m, i) => {
        m.visible = true;
        // they take turns: one draws itself small and slips through the other, which opens to let it
        const w = q.age * 10.5 + i * Math.PI;
        m.position.copy(q.p).addScaledVector(q.v, q.spent < 0 ? ahead : 0);
        m.position.addScaledVector(u, Math.sin(w) * 1.5 * R * 0.6);
        m.quaternion.copy(_q);
        m.scale.setScalar(R * (1 + 0.3 * Math.cos(w)) * (1 + gone * 1.3));
        m.material.uniforms.uA.value = a;
        m.material.uniforms.uT.value = this.clock;
      });
      if (q.spent < 0 && dt) {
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
      u.uA.value = this.shown;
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
    for (const b of this.bursts) {
      const k = (b.t += dt) / b.time;
      b.m.visible = k < 1;
      if (k >= 1) continue;
      b.m.position.addScaledVector(b.v, dt);
      b.m.scale.setScalar(b.wide);
      b.m.material.uniforms.uLong.value = 1 - (1 - k) ** 2.4;
      b.m.material.uniforms.uA.value = 1 - k ** 1.6;
      b.m.material.uniforms.uT.value = this.clock;
    }
    // while the sail is thrown back, arms of wind are drawn in to it from all round
    const held = s.catchT > 0 && !s.dead ? 1 - s.catchT / s.st.rollSafe : -1,
      c = this.arms;
    c.visible = held >= 0;
    if (c.visible) {
      c.position.set(0, 2.4, -0.6).applyEuler(s.root.rotation).add(s.view);
      c.quaternion.copy(s.root.quaternion);
      c.material.uniforms.uLong.value = held;
      c.material.uniforms.uA.value = smooth(0, 0.2, held) * smooth(1, 0.82, held);
      c.material.uniforms.uT.value = this.clock;
    }
    const g = this.puff,
      k = (this.puffT += dt) / 0.5;
    g.visible = k < 1;
    if (g.visible) {
      g.position.copy(this.puffAt);
      g.quaternion.setFromUnitVectors(Z, this.puffTo);
      g.material.uniforms.uLong.value = 2 + WIND.gust * (1 - (1 - k) ** 2);
      g.material.uniforms.uA.value = 1 - k ** 1.5;
      g.material.uniforms.uT.value = this.clock;
    }
  }
}
