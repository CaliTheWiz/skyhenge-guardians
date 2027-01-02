/* SKYHENGE GUARDIANS / heavens.ts
   The Shadow's black hole, as a thing to look at. What it does to the world is in GameManager, and when it flies, hangs and bursts is
   in ordnance.ts.

   It is a handful of small meshes and two short shaders. Nothing here reads a depth or motion buffer: the bending of the picture round it
   is a few lines in the grade pass (main.ts), fed from `lens` below. */
import * as THREE from 'three';
import { CFG, clamp, rand, smooth } from './config';
import { FUME, FUMES } from './fumes';
import type { VFXPool } from './world';

/** Its radius in metres, hanging at full size. You have to see the fight behind it, so the glow round it is kept as tight as the thing itself. */
export const HOLE_R = 2.2;
/** Nor may it take over the screen when it goes off close by: nearer than about 30 m it is drawn smaller, so that it never looks bigger than
    this, radius over distance. Its lens swells the dark by half again. */
const HOLE_LOOKS = 0.08;

const BALL = new THREE.SphereGeometry(1, 40, 26),
  CARD = new THREE.PlaneGeometry(2, 2),
  DISC = new THREE.RingGeometry(1.22, 3.7, 64, 1);

/** Two flat cards that always face you, one shader:
    1  the black hole's photon ring: one thin bright line hugging the dark
    2  the gloom round it: the sky dims toward it, so it reads against a bright sky */
const card = (kind: 1 | 2) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: kind === 2 ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uKind: { value: kind }, uA: { value: 0.3 }, uC: { value: new THREE.Color() } },
    vertexShader: `
      varying vec2 v;
      void main(){
        v=position.xy;
        vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);
        m.xy+=position.xy*length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `
      uniform float uKind,uA;
      uniform vec3 uC;
      varying vec2 v;
      void main(){
        float r=length(v);
        vec2 d=v/max(r,1e-4);
        if(uKind<1.5){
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
