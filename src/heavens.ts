/* SKYHENGE GUARDIANS / heavens.ts
   The two bombs that hang in the air, as things to look at: the Orrery's little sun and the Manta's black hole.
   What they do to the world is in GameManager, and when they fly, hang and burst is in ordnance.ts.

   Both are a handful of small meshes and three short shaders. Nothing here reads a depth or motion buffer: the bending
   of the picture round the hole and the shimmer of hot air round the sun are a few lines in the grade pass (main.ts),
   fed from `lens` and `haze` below. */
import * as THREE from 'three';
import { CFG, TAU, clamp, rand, smooth } from './config';
import { FUME, FUMES } from './fumes';
import type { Prop, PropBatch, VFXPool } from './world';

/** Radius of each, in metres, hanging at full size. The rule for both is that you can see the fight behind them, so the glow
    round them is kept as tight as the thing itself. */
export const SUN_R = 4.2,
  HOLE_R = 2.2;
/** Nor may either take over the screen when it goes off close by: nearer than about 30 m it is drawn smaller, so that it
    never looks bigger than this. Radius over distance; the hole's is less because its lens swells the dark by half again. */
const SUN_LOOKS = 0.13,
  HOLE_LOOKS = 0.08;

const NOISE = `
  float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float vn(vec3 x){
    vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x), f.y), f.z);
  }`;
const BALL = new THREE.SphereGeometry(1, 40, 26),
  CARD = new THREE.PlaneGeometry(2, 2),
  DISC = new THREE.RingGeometry(1.22, 3.7, 64, 1);

/** The sun's surface: cells of white-hot plasma welling up between darker lanes, drifting spots, a burning edge. The
    surface itself heaves, so the outline boils too. */
const plasma = () =>
  new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uHeat: { value: 0 }, uFume: FUME },
    vertexShader: `
      uniform float uT;
      varying vec3 vP,vN,vV;
      ${NOISE}
      void main(){
        vP=position;
        float d=vn(position*4.5+vec3(0.,uT*.9,uT*.5))-.5;
        vec4 mv=modelViewMatrix*vec4(position*(1.+d*.07),1.);
        vN=normalMatrix*normal;
        vV=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      uniform float uT,uHeat;
      varying vec3 vP,vN,vV;
      ${FUMES}
      // read from three sides and blended, so there is no pole and no seam
      float skin(vec3 p,vec3 w){ return fume(p.yz)*w.x+fume(p.zx+5.)*w.y+fume(p.xy+9.)*w.z; }
      void main(){
        vec3 w=vP*vP;
        w=w*w/dot(w*w,vec3(1.));
        vec3 flow=vec3(0.,uT*.3,uT*.06);
        float a=skin(vP*2.+flow,w);
        // cells of it well up, parted by thin dark lanes, with finer grain in each and bright threads where it tears
        float h=smoothstep(.12,.85,a*.55+skin(vP*5.2+a*1.6-flow*1.4,w)*.62);
        vec3 q=vP*3.1+a*.8+flow;
        float tear=thread(q.yz)*w.x+thread(q.zx)*w.y+thread(q.xy)*w.z;
        float spot=smoothstep(.36,.2,skin(vP*.8+uT*.05,w));
        float rim=pow(1.-max(dot(normalize(vN),normalize(vV)),0.),1.6);
        // kept only just bright enough to glow: any hotter and the glow floods the ball, and from far off there is no ball to see
        vec3 col=mix(vec3(.62,.05,0.),vec3(1.45,.46,.03),smoothstep(.1,.45,h));
        col=mix(col,vec3(1.95,1.4,.55),smoothstep(.45,.85,h)*(.55+.9*a));
        col+=vec3(1.1,.75,.3)*tear*(.4+h);
        col=mix(col,vec3(.4,.03,0.),spot*.8); // spots cool to ember red
        col*=mix(vec3(1.),vec3(.8,.24,.05),rim); // redder and darker to the edge, so the ball stands out from its own glow
        gl_FragColor=vec4(mix(col,vec3(3.,2.8,2.2),uHeat),1.);
      }`,
  });

/** Three flat cards that always face you, one shader:
    0  the sun's corona: a glow that thins into streamers running outward
    1  the black hole's photon ring: one thin bright line hugging the dark
    2  the gloom round a black hole: the sky dims toward it, so it reads against a bright sky */
const card = (kind: 0 | 1 | 2) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: kind === 2 ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uKind: { value: kind }, uA: { value: 0.3 }, uFill: { value: 0 }, uC: { value: new THREE.Color() }, uFume: FUME },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=position.xy;
        vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);
        m.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `
      uniform float uT,uKind,uA,uFill;
      uniform vec3 uC;
      varying vec2 v;
      ${FUMES}
      void main(){
        float r=length(v);
        vec2 d=v/max(r,1e-4);
        if(uKind<.5){
          float s=r/uA, out_=max(s-1.,0.); // s is 1 at the sun's surface
          float ray=pow(smoothstep(.42,.85,fume(d*3.1+uT*.12)),2.); // long streamers that drift slowly round
          float fine=fume(d*(8.+s*.6)+vec2(4.,-uT*.9)); // and finer stuff streaming outward along them
          float g=exp(-out_*6.)*.3+ray*(.25+.75*fine)*exp(-out_*1.)*1.2+fine*exp(-out_*2.4)*.12;
          g*=smoothstep(1.,.7,r)*max(smoothstep(.7,1.,s),uFill); // hollow while the ball is there to fill it
          gl_FragColor=vec4(mix(uC,uC*vec3(.8,.3,.1),smoothstep(1.,2.8,s))*g,1.);
        } else if(uKind<1.5){
          float w=(r-uA)/.03;
          float g=exp(-w*w)*1.6+exp(-abs(r-uA)*10.)*.22;
          gl_FragColor=vec4(uC*g*(1.+.5*d.x)*smoothstep(1.,.8,r),1.);
        } else gl_FragColor=vec4(0.,0.,0.,exp(-r*r*3.4)*uC.r);
      }`,
  });

/** The black hole's disc: matter in streaks, going round faster the closer in it is, white-hot at the inner edge and
    brighter on the side that is turning toward you. */
const accretion = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uHot: { value: 0 }, uC: { value: new THREE.Color(1.2, 0.42, 2.3) }, uFume: FUME },
    vertexShader: `
      varying vec2 vP;
      varying float vD;
      void main(){
        vP=position.xy;
        vec4 w=modelMatrix*vec4(position,1.);
        vec3 c=modelMatrix[3].xyz, n=normalize(modelMatrix[2].xyz);
        vD=dot(cross(n,normalize(w.xyz-c)),normalize(cameraPosition-c));
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      uniform float uT,uHot;
      uniform vec3 uC;
      varying vec2 vP;
      varying float vD;
      ${FUMES}
      void main(){
        float r=length(vP), k=clamp((r-1.22)/2.48,0.,1.);
        float a=atan(vP.y,vP.x)-uT*6.*pow(r,-1.5);
        vec2 d=vec2(cos(a),sin(a));
        // drawn out along the way it goes: the picture is read round the ring slowly, and across it fast
        float n=fume(d*1.7+r*5.5)*.6+fume(d*4.-r*13.)*.4;
        float s=pow(n,1.5)*2.1*(.7+.3*sin(r*10.-n*6.))+thread(d*2.4+r*7.)*n*.6;
        float edge=smoothstep(0.,.06,k)*pow(1.-k,1.6);
        vec3 col=mix(vec3(2.6,2.2,3.2),uC,smoothstep(0.,.28,k));
        col=mix(col,uC*vec3(.32,.14,.5),smoothstep(.28,1.,k));
        gl_FragColor=vec4(col*s*edge*(1.+.75*vD)*(1.+uHot),1.);
      }`,
  });

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  UP = new THREE.Vector3(0, 1, 0);
/** Eases past 1 and settles back: something that swells open and catches itself. */
const spring = (k: number) => {
  const t = clamp(k, 0, 1) - 1;
  return 1 + 2.6 * t * t * t + 1.6 * t * t;
};
const mesh = <M extends THREE.Material>(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: M, order = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; // the cards are placed in their shader, and the ball's outline heaves past its bounds
  m.visible = false;
  m.renderOrder = order;
  scene.add(m);
  return m;
};

interface Loop {
  readonly arc: Prop;
  readonly out: THREE.Vector3;
  readonly along: THREE.Vector3;
  t: number;
  dur: number;
  wide: number;
  tall: number;
  shed: boolean;
}
/** The little sun. A boiling ball in a corona, with loops of fire that climb off its edge, hang, and tear away. */
export class LittleSun {
  readonly pos = new THREE.Vector3();
  /** Radius of the ball as drawn now, in metres. */
  r = 0;
  /** How strongly the air round it shimmers, 0 to 1, and out to how many metres. */
  haze = 0;
  reach = 0;
  private readonly ball: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly corona: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The sky dims a little round it, the way a bright light makes everything near it look darker. */
  private readonly gloom: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly loops: Loop[];
  /** The two slow tilted orbits it hangs inside, as thin gold lines. */
  private readonly orbits: readonly Prop[];
  private t = rand(40);
  /** Seconds since it went out; negative while it burns. */
  private gone = -1;
  private next = 0;
  private live = false;

  constructor(
    scene: THREE.Scene,
    arcs: PropBatch,
    orbits: PropBatch,
    private readonly fx: VFXPool,
  ) {
    this.orbits = [orbits.add(), orbits.add()];
    for (const o of this.orbits) o.visible = false;
    this.gloom = mesh(scene, CARD, card(2), 1);
    this.ball = mesh(scene, BALL, plasma());
    this.corona = mesh(scene, CARD, card(0), 2);
    this.corona.material.uniforms.uA.value = 1 / 2.7;
    this.loops = Array.from({ length: 4 }, () => {
      const arc = arcs.add();
      arc.visible = false;
      return { arc, out: new THREE.Vector3(), along: new THREE.Vector3(), t: 9, dur: 1, wide: 1, tall: 1, shed: true };
    });
  }
  /** Seconds it burns once it hangs. */
  lasts: number = CFG.sunTime;
  begin() {
    this.gone = -1;
    this.live = true;
    this.corona.material.uniforms.uFill.value = 0;
    this.next = 0.25;
    this.r = 0;
    for (const l of this.loops) l.t = l.dur;
  }
  /** Where it is and how far along: `age` since it was thrown, `left` seconds of burning to go (0 while it still flies),
      and `big`, how many times its plain size it is. */
  set(p: THREE.Vector3, age: number, left: number, big = 1) {
    const hung = left > 0 ? this.lasts - left : 0,
      last = left > 0 ? 1 - smooth(0, 0.5, left) : 0; // the half second before it goes: it draws in and turns white
    this.pos.copy(p);
    this.r = big * (left > 0 ? (0.9 + (SUN_R - 0.9) * spring(hung / 0.5)) * (1 - last * 0.45) : 0.9 * smooth(0, 0.12, age));
    this.r = Math.min(this.r, p.distanceTo(this.fx.eye) * SUN_LOOKS * (0.5 + big / 2));
    this.haze = left > 0 ? smooth(0, 0.4, hung) : 0.5;
    this.reach = this.r * 2.6;
    this.ball.material.uniforms.uHeat.value = last * 0.85;
    this.corona.material.uniforms.uC.value.setRGB(1.5, 0.5, 0.06).multiplyScalar(1 + last * 1.4);
    this.place(1);
    if (left > 0.7 && this.next <= 0) this.leap();
  }
  /** It burst: the ball is gone at once, and its corona is thrown off and thins out. */
  die() {
    if (!this.live) return;
    this.gone = 0;
    this.corona.material.uniforms.uFill.value = 1;
    this.ball.visible = false;
    for (const l of this.loops) l.t = Math.max(l.t, l.dur * 0.7);
  }
  hide() {
    this.live = false;
    this.haze = 0;
    this.ball.visible = this.corona.visible = this.gloom.visible = false;
    for (const l of this.loops) l.arc.visible = false;
    for (const o of this.orbits) o.visible = false;
  }
  /** A pulse of heat through the surface, for each time it burns what is near it. */
  flare() {
    this.next = Math.min(this.next, 0.05);
  }
  private place(glow: number) {
    this.ball.visible = this.gone < 0;
    this.corona.visible = true;
    this.ball.position.copy(this.pos);
    this.ball.scale.setScalar(this.r);
    this.ball.rotation.y = this.t * 0.12;
    this.corona.position.copy(this.pos);
    this.corona.scale.setScalar(this.r * 2.7 * glow);
    this.gloom.visible = true;
    this.gloom.position.copy(this.pos);
    this.gloom.scale.setScalar(this.r * 5);
    this.gloom.material.uniforms.uC.value.r = this.gone < 0 ? 0.3 * smooth(0.5, 2.5, this.r) : 0.3 * (1 - smooth(0, 0.2, this.gone));
    const [o0, o1] = this.orbits,
      a = this.t,
      k = this.gone < 0 ? 1 : 1 + (this.gone / 0.75) * 1.5; // thrown wide as it goes out
    o0.visible = o1.visible = true;
    o0.position.copy(this.pos);
    o1.position.copy(this.pos);
    o0.rotation.set(Math.PI / 2 + 0.35, a * 1.3, 0);
    o1.rotation.set(Math.PI / 2 - 0.5, -a * 0.9, 0.6);
    o0.scale.setScalar(1.4 * this.r * k);
    o1.scale.setScalar(1.75 * this.r * k);
    o0.tint.setRGB(1.2, 0.7, 0.2).multiplyScalar(this.gone < 0 ? 1 : (1 - this.gone / 0.75) ** 2);
    o1.tint.copy(o0.tint);
  }
  /** A prominence: picks a spot on the edge as you see it, so the loop stands off the outline instead of hiding in front. */
  private leap() {
    const l = this.loops.find(q => q.t >= q.dur);
    this.next = rand(0.28, 0.6);
    if (!l) return;
    const turn = rand(TAU);
    _a.copy(this.fx.eye).sub(this.pos).normalize(); // toward you
    _b.crossVectors(_a, Math.abs(_a.y) > 0.9 ? _c.set(1, 0, 0) : UP).normalize();
    _c.crossVectors(_a, _b);
    l.out
      .copy(_b)
      .multiplyScalar(Math.cos(turn))
      .addScaledVector(_c, Math.sin(turn))
      .addScaledVector(_a, rand(-0.1, 0.45))
      .normalize();
    l.along.crossVectors(_a, l.out).addScaledVector(_a, rand(-0.5, 0.5)).normalize();
    l.t = 0;
    l.dur = rand(1.1, 1.7);
    l.wide = rand(0.32, 0.6);
    l.tall = rand(0.55, 1.15);
    l.shed = false;
  }
  update(dt: number) {
    if (!this.live) return;
    this.t += dt;
    this.next -= dt;
    this.ball.material.uniforms.uT.value = this.corona.material.uniforms.uT.value = this.t;
    if (this.gone >= 0) {
      this.gone += dt;
      const k = this.gone / 0.75;
      if (k >= 1) return this.hide();
      this.haze = (1 - k) ** 2;
      this.reach = this.r * (2.6 + k * 4);
      this.corona.material.uniforms.uC.value.setRGB(1.5, 0.75, 0.18).multiplyScalar(1.3 * (1 - k) ** 2);
      this.place(1 + k * 1.2);
    }
    for (const l of this.loops) {
      if (l.t >= l.dur) {
        l.arc.visible = false;
        continue;
      }
      l.t += dt;
      const k = l.t / l.dur,
        up = smooth(0, 0.4, k), // it climbs out of the surface...
        off = smooth(0.55, 1, k), // ...hangs, then tears away and thins out
        a = l.arc;
      a.visible = true;
      a.position.copy(this.pos).addScaledVector(l.out, this.r * (0.9 + off * 0.8));
      _a.crossVectors(l.along, l.out);
      a.quaternion.setFromRotationMatrix(_m.makeBasis(l.along, l.out, _a));
      a.scale.set(this.r * l.wide * (1 + off * 0.4), this.r * l.tall * up * (1 + off * 0.5), this.r * (1 - off * 0.6));
      a.tint.setRGB(2, 0.7, 0.1).multiplyScalar((1 - off) ** 1.4 * smooth(0, 0.08, k));
      if (!l.shed && k > 0.55) {
        // where it tears, it throws embers
        l.shed = true;
        const top = this.r * (0.9 + l.tall);
        for (let i = 0; i < 7; i++)
          this.fx.spark(
            this.pos.x + l.out.x * top,
            this.pos.y + l.out.y * top,
            this.pos.z + l.out.z * top,
            l.out.x * rand(8, 22) + rand(-5, 5),
            l.out.y * rand(8, 22) + rand(-5, 5),
            l.out.z * rand(8, 22) + rand(-5, 5),
            rand(0.5, 1),
            rand(0.16, 0.3),
            4.4,
            1.7,
            0.3,
            -2,
            1.2,
          );
      }
    }
  }
}

/** The black hole. A true black ball inside a thin ring of light, a disc of matter streaming round it, and the sky
    dimming toward it. The picture behind bends round it (`lens`). */
export class BlackHole {
  readonly pos = new THREE.Vector3();
  /** Radius of the dark, in metres. */
  r = 0;
  /** How strongly the picture bends round it: 1 is the full lens, and for a moment after it collapses it is negative,
      which throws the picture back outward. */
  lens = 0;
  private readonly dark: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly gloom: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly disc: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private t = 0;
  private gone = -1;
  private live = false;
  private wide = 1;
  private roll = 0;
  private settled = false;

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
  ) {
    this.gloom = mesh(scene, CARD, card(2), 1);
    this.dark = mesh(scene, BALL, new THREE.MeshBasicMaterial({ color: 0, fog: false }));
    this.disc = mesh(scene, DISC, accretion(), 2);
    this.ring = mesh(scene, CARD, card(1), 3);
    this.ring.material.uniforms.uA.value = 0.5;
  }
  begin() {
    this.gone = -1;
    this.live = true;
    this.settled = false;
    this.t = 0;
    this.r = 0;
    this.roll = rand(-0.3, 0.3);
    this.ring.material.uniforms.uC.value.setRGB(1.7, 1.35, 2.2);
  }
  /** Lays the disc so that you look across it, 17 degrees above its edge: it reads as a disc, not as a ring or a line.
      It follows your eye while the bomb flies and is left alone once it hangs. */
  private lay() {
    _a.copy(this.fx.eye).sub(this.pos);
    if (_a.lengthSq() < 1e-4) _a.set(0, 0, 1);
    _a.normalize(); // toward you
    _b.crossVectors(UP, _a);
    if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0);
    _b.normalize().applyAxisAngle(_a, this.roll); // across your view, a little off level
    _c.crossVectors(_a, _b).multiplyScalar(Math.cos(0.3)).addScaledVector(_a, Math.sin(0.3)); // the disc's axis
    this.disc.quaternion.setFromRotationMatrix(_m.makeBasis(_b, _a.crossVectors(_c, _b), _c));
  }
  /** `age` since it was thrown, `left` seconds of pulling to go out of `whole` (0 while it still flies), and `big`, how many
      times its plain size it is. */
  set(p: THREE.Vector3, age: number, left: number, big = 1, whole: number = CFG.wellTime) {
    const hung = left > 0 ? whole - left : 0,
      open = left > 0 ? spring(hung / 0.3) : 0,
      last = left > 0 ? 1 - smooth(0, 0.24, left) : 0; // the breath before it collapses
    this.pos.copy(p);
    if (!this.settled) this.lay();
    this.settled = left > 0;
    this.r = big * (left > 0 ? (0.45 + (HOLE_R - 0.45) * open) * (1 + (0.22 * hung) / whole) * (1 + last * 0.16) : 0.45 * smooth(0, 0.12, age));
    this.r = Math.min(this.r, p.distanceTo(this.fx.eye) * HOLE_LOOKS * (0.5 + big / 2));
    this.wide = left > 0 ? (0.55 + 0.45 * open) * (1 - last * 0.42) : 0.55;
    this.lens = left > 0 ? clamp(open, 0, 1) : 0.7 * smooth(0, 0.2, age);
    this.disc.material.uniforms.uHot.value = last;
    this.gloom.material.uniforms.uC.value.r = left > 0 ? 0.35 * clamp(open, 0, 1) : 0.2;
    this.place(1, 1);
  }
  /** A point on the disc, `turn` round it and `far` times the dark's radius out, and the way matter there is heading:
      round, and a little inward. Returns how many metres out the point is. */
  ride(turn: number, far: number, at: THREE.Vector3, heading: THREE.Vector3) {
    const d = far * this.r * this.wide,
      q = this.disc.quaternion;
    at.set(Math.cos(turn), Math.sin(turn), 0).applyQuaternion(q);
    heading.set(-Math.sin(turn), Math.cos(turn), 0).applyQuaternion(q).addScaledVector(at, -0.45).normalize();
    at.multiplyScalar(d).add(this.pos);
    return Math.max(d, 0.5);
  }
  /** It collapsed: the dark falls in to nothing, the disc after it, and the ring of light is let go. */
  die() {
    if (!this.live) return;
    this.gone = 0;
  }
  hide() {
    this.live = false;
    this.lens = 0;
    this.dark.visible = this.ring.visible = this.gloom.visible = this.disc.visible = false;
  }
  private place(dark: number, ring: number) {
    const r = this.r;
    this.dark.visible = dark > 0.01;
    this.ring.visible = this.gloom.visible = this.disc.visible = true;
    for (const m of [this.dark, this.ring, this.gloom, this.disc]) m.position.copy(this.pos);
    // what it has dragged in is wider than it is: the dark is drawn a little nearer to you, and that much smaller, to cover it
    _a.copy(this.fx.eye).sub(this.pos);
    const D = _a.length(),
      near = this.settled ? Math.min(3.2, D * 0.3) : 0;
    this.dark.position.addScaledVector(_a, near / Math.max(D, 0.01));
    this.dark.scale.setScalar(r * dark * (1 - near / Math.max(D, 0.01)));
    this.ring.scale.setScalar(r * 2.1 * ring); // its bright line sits at half the card: just outside the dark
    this.gloom.scale.setScalar(r * 5);
    this.disc.scale.setScalar(r * this.wide * dark);
    this.disc.visible = dark > 0.01;
  }
  update(dt: number) {
    if (!this.live) return;
    this.t += dt;
    this.disc.material.uniforms.uT.value = this.t;
    if (this.gone < 0) return;
    this.gone += dt;
    const k = this.gone / 0.6;
    if (k >= 1) return this.hide();
    const fall = 1 - smooth(0, 0.11, this.gone);
    this.lens = fall > 0 ? fall : -0.4 * (1 - smooth(0.11, 0.6, this.gone)); // the bend lets go and the picture springs back out
    this.disc.material.uniforms.uHot.value = 1.3;
    this.gloom.material.uniforms.uC.value.r = 0.35 * fall;
    this.ring.material.uniforms.uC.value.setRGB(1.7, 1.35, 2.2).multiplyScalar((1 - k) ** 2);
    this.place(fall, 1 + smooth(0.08, 0.6, this.gone) * 2.5);
  }
}
