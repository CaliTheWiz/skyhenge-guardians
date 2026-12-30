/* SKYHENGE GUARDIANS / salvo.ts
   What the three bombs that strike at once are drawn with: ribbons of light, tongues of fire and a molten rock.
     Arrow   eight seekers, each drawing a ribbon behind it, that burst forward in a cone of splinters
     Hammer  a cracked, burning rock that goes up in fire, which cools to smoke, and throws out lumps of lava
     Spark   forked lightning, in flight, out of the sky and from enemy to enemy
   and what the guns draw with the same ribbons: the Shadow's ray, the Halo's sunbeam, and what follows each bolt.
   When each of them happens is in ordnance.ts and GameManager. The two bombs that hang in the air are in heavens.ts.

   Every line on screen is one draw, and so is every tongue of fire. Both are laid over the picture so that they darken
   what is behind them a little as well as adding light: light alone all but vanishes against this game's bright sky. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { FUME, FUMES, brew } from './fumes';
import type { VFXPool } from './world';

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _v = new THREE.Vector3();
/** A direction picked evenly from all of them. */
const ball = (out: THREE.Vector3) => {
  const a = rand(TAU),
    y = rand(-1, 1),
    h = Math.sqrt(1 - y * y);
  return out.set(Math.cos(a) * h, y, Math.sin(a) * h);
};
/** Colour already multiplied by how solid it is, so one material can both glow and cover. */
const LAID = {
  transparent: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** Lines with a width that always turn to face you, rebuilt every frame: `start`, `to` for each point, `end`. */
class Ribbons {
  private static readonly MAX = 3400;
  private readonly at: THREE.BufferAttribute;
  private readonly dir: THREE.BufferAttribute;
  private readonly edge: THREE.BufferAttribute;
  private readonly tint: THREE.BufferAttribute;
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private n = 0;
  private from = 0;
  private cap = 1;

  constructor(scene: THREE.Scene) {
    const N = Ribbons.MAX,
      g = new THREE.BufferGeometry(),
      index = new Uint16Array((N - 1) * 6),
      attr = (name: string, size: number) => {
        const a = new THREE.BufferAttribute(new Float32Array(N * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      };
    for (let i = 0; i < N - 1; i++) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.at = attr('position', 3);
    this.dir = attr('aDir', 3);
    this.edge = attr('aEdge', 4); // which side (and how much wider than usual it may look close by), half its width, how hot its core is, how solid it is
    this.tint = attr('aTint', 3);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        side: THREE.DoubleSide,
        uniforms: { uFume: FUME },
        vertexShader: `
          attribute vec3 aDir,aTint;
          attribute vec4 aEdge;
          varying vec3 vC;
          varying vec3 vE;
          varying float vA;
          void main(){
            vA=dot(position,aDir)/max(length(aDir),1e-5); // how far along it is, near enough
            vec4 mv=viewMatrix*vec4(position,1.);
            vec3 s=cross((viewMatrix*vec4(aDir,0.)).xyz,mv.xyz);
            float side=sign(aEdge.x);
            float w=aEdge.y>0.?clamp(aEdge.y,-mv.z*.004,-mv.z*.016*abs(aEdge.x)):0.; // never thinner than a line you can see, nor so wide close by that it hides the fight
            mv.xyz+=s/max(length(s),1e-5)*w*side;
            vC=aTint;
            vE=vec3(side,aEdge.zw);
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          varying vec3 vC;
          varying vec3 vE;
          varying float vA;
          ${FUMES}
          void main(){
            // drawn out of threads that run along it: they fray at its edge, and as it fades it comes apart into them
            float s=fume(vec2(vE.x*1.5+vA*.05,vA*.21)), x=min(1.,abs(vE.x)*(.72+s*.62));
            float glow=(1.-x)*(1.-x), core=smoothstep(.34,.1,x+(s-.5)*.12);
            float left=vE.z*smoothstep(-.05,.3,vE.z*1.5+core*.3-s*(1.-vE.z)*1.1);
            glow*=.55+s*.95;
            vec3 c=vC*glow*(.75-.42*vE.y)+mix(vC,vec3(dot(vC,vec3(.2)))+vC*.75,vE.y)*core*(.6+.55*vE.y);
            gl_FragColor=vec4(c*left,min(1.,glow*(.55-.25*vE.y)+core*.45)*left);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  begin() {
    this.n = this.from = 0;
  }
  /** `cap` lets a line that starts at your own ship look wider close by than the others may. */
  start(cap = 1) {
    this.from = this.n;
    this.cap = cap;
  }
  to(x: number, y: number, z: number, wide: number, r: number, g: number, b: number, hot: number, solid: number) {
    if (this.n >= Ribbons.MAX) return;
    const i = this.n++ * 2;
    for (let k = 0; k < 2; k++) {
      this.at.setXYZ(i + k, x, y, z);
      this.edge.setXYZW(i + k, (k * 2 - 1) * this.cap, wide, hot, solid);
      this.tint.setXYZ(i + k, r, g, b);
    }
  }
  /** Closes the line. Both ends run to a point, which also hides the join from one line to the next. */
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
    for (const i of [a, z]) for (let k = 0; k < 2; k++) this.edge.setY(i * 2 + k, 0);
  }
  finish() {
    this.mesh.visible = this.n > 1;
    if (this.n < 2) return;
    this.mesh.geometry.setDrawRange(0, (this.n - 1) * 6);
    for (const a of [this.at, this.dir, this.edge, this.tint]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 2 * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/** Tongues of fire: soft boiling cards that burn from white through orange to red and end as thin smoke. The player's bombs have one
    set and the Sky Dragon another, so neither can use up the other's. */
export class Fire {
  private readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly look: THREE.InstancedBufferAttribute;
  /** x y z, vx vy vz, age, life, size at birth, size at the end */
  private readonly d: Float32Array;
  private head = 0;

  constructor(
    scene: THREE.Scene,
    private readonly n = 90,
    /** Nearer the lens than this many metres it thins away, so that fire thrown at you never hides the fight. */
    near = 0,
  ) {
    this.d = new Float32Array(n * 10);
    brew();
    const g = new THREE.PlaneGeometry(2, 2);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLook', this.look); // how far through its life, a seed, how hot
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        uniforms: { uNear: { value: near }, uFume: FUME },
        vertexShader: `
          attribute vec3 aLook;
          uniform float uNear;
          varying vec2 v;
          varying vec3 vL;
          varying float vFar;
          varying vec2 vSun;
          void main(){
            v=position.xy;
            vL=aLook;
            float a=aLook.y*6.28+aLook.x*(aLook.y-.5)*2.;
            vec4 mv=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
            vFar=uNear>0.?smoothstep(uNear*.3,uNear,-mv.z):1.;
            mat2 turn=mat2(cos(a),sin(a),-sin(a),cos(a));
            mv.xy+=turn*position.xy*instanceMatrix[0].x;
            vSun=vec2(-.45,.9)*turn; // where the light comes from, on a card that has been turned
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          varying vec2 v;
          varying vec3 vL;
          varying float vFar;
          varying vec2 vSun;
          ${FUMES}
          void main(){
            float r=length(v), t=vL.x;
            vec2 q=v*(1.7-t*.5)+vL.y*37.;
            float n=fume(q+vec2(0.,-t*2.))*.6+fume(q*2.3+t*1.5)*.4;
            // it is eaten away from the edges in as it burns out
            float body=smoothstep(0.,.42,1.-r-n*(.35+t*.75)+.12*(1.-t));
            float heat=body*(1.3-n*.95)*vL.z*(1.-smoothstep(.1,.72,t));
            // and what is left is smoke, in billows that the sun lights from one side
            float lit=dot(billow(q*1.1+t),vSun)*.5+dot(v,vSun)*.4+.5;
            vec3 c=mix(mix(vec3(.045,.03,.045),vec3(.4,.27,.24),clamp(lit,0.,1.)),vec3(.75,.07,.01),smoothstep(.02,.3,heat));
            c=mix(c,vec3(1.75,.5,.04),smoothstep(.25,.55,heat));
            c=mix(c,vec3(2.2,1.55,.6),smoothstep(.55,.95,heat));
            float solid=body*mix(.42,.92,smoothstep(0.,.3,heat))*(1.-smoothstep(.55,1.,t))*vFar;
            gl_FragColor=vec4(c*solid,solid);
          }`,
      }),
      this.n,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** Share of what is asked for that is really made: lowered on phones that can't keep up. */
  share = 1;
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, small: number, big: number, heat = 1) {
    if (this.share < 1 && Math.random() > this.share) return;
    const i = this.head;
    this.head = (i + 1) % this.n;
    this.d.set([x, y, z, vx, vy, vz, 0, life, small, big], i * 10);
    this.look.setXYZ(i, 0, Math.random(), heat);
  }
  clear() {
    this.d.fill(0);
  }
  update(dt: number) {
    const d = this.d,
      m = this.mesh.instanceMatrix.array,
      slow = Math.exp(-3.2 * dt);
    let any = false;
    for (let i = 0; i < this.n; i++) {
      const o = i * 10,
        life = d[o + 7];
      m[i * 16] = 0;
      if (life <= 0) continue;
      const t = (d[o + 6] += dt) / life;
      if (t >= 1) {
        d[o + 7] = 0;
        continue;
      }
      any = true;
      for (let k = 0; k < 3; k++) d[o + k] += (d[o + 3 + k] *= slow) * dt;
      d[o + 4] += 5 * dt; // hot air rises
      m[i * 16] = m[i * 16 + 5] = m[i * 16 + 10] = lerp(d[o + 8], d[o + 9], 1 - (1 - t) ** 2.4);
      m[i * 16 + 12] = d[o];
      m[i * 16 + 13] = d[o + 1];
      m[i * 16 + 14] = d[o + 2];
      m[i * 16 + 15] = 1;
      this.look.setX(i, t);
    }
    this.mesh.visible = any;
    if (any) this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
  }
}

/** The Hammer's bomb: a craggy lump split by glowing cracks, white-hot on the side that is flying into the wind. */
export class Meteor {
  private static geo: THREE.BufferGeometry | null = null;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(scene: THREE.Scene) {
    if (!Meteor.geo) {
      const g = (Meteor.geo = new THREE.IcosahedronGeometry(1, 4)),
        p = g.attributes.position,
        rng = seeded(77),
        // flat faces cut off a ball: what makes it a rock and not a planet
        cuts = Array.from({ length: 13 }, () => {
          const y = rng() * 2 - 1,
            a = rng() * TAU,
            h = Math.sqrt(1 - y * y);
          return { n: new THREE.Vector3(Math.cos(a) * h, y, Math.sin(a) * h), d: 0.66 + rng() * 0.2 };
        });
      for (let i = 0; i < p.count; i++) {
        _a.fromBufferAttribute(p, i);
        for (const c of cuts) {
          const over = _a.dot(c.n) - c.d;
          if (over > 0) _a.addScaledVector(c.n, -over * 0.92);
        }
        p.setXYZ(i, _a.x * 1.12, _a.y * 0.98, _a.z * 1.05);
      }
      g.computeVertexNormals();
    }
    this.mesh = new THREE.Mesh(
      Meteor.geo,
      new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uWind: { value: new THREE.Vector3(0, 0, 1) }, uFume: FUME },
        vertexShader: `
          varying vec3 vP,vN;
          void main(){
            vP=position;
            vN=mat3(modelMatrix)*normal;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader: `
          uniform float uT;
          uniform vec3 uWind;
          varying vec3 vP,vN;
          ${FUMES}
          void main(){
            vec3 n=normalize(vN), w=vP*vP;
            w/=w.x+w.y+w.z;
            // read from three sides and blended: how rough it is, the cracks in it, and which way its lumps lean
            vec3 q=vP*3.4;
            float bump=fume(q.yz)*w.x+fume(q.zx+5.)*w.y+fume(q.xy+9.)*w.z;
            vec3 c1=vP*1.25+bump*.12+4., c2=vP*2.9+bump*.2;
            float crack=thread(c1.yz)*w.x+thread(c1.zx)*w.y+thread(c1.xy)*w.z, fine=thread(c2.yz)*w.x+thread(c2.zx)*w.y+thread(c2.xy)*w.z;
            float lava=smoothstep(.12,.7,crack+fine*.55);
            vec2 lean=billow(q.yz)*w.x+billow(q.zx+5.)*w.y+billow(q.xy+9.)*w.z;
            n=normalize(n+vec3(lean.x,lean.y,-lean.x)*.7);
            float wind=smoothstep(-.1,.95,dot(n,uWind)+bump*.4-.15);
            float beat=.8+.2*sin(uT*9.+vP.x*4.);
            vec3 c=vec3(.15,.09,.075)*(.25+.95*max(n.y,0.)+.7*bump*bump);
            c+=vec3(.5,.07,0.)*smoothstep(.0,.3,crack+fine*.4)*.6; // the rock beside a crack glows too
            c=mix(c,vec3(1.3,.24,.02),max(lava*beat,wind*.6));
            c=mix(c,vec3(2.3,1.35,.4),max(lava*lava*beat*.8,wind*wind*.75));
            gl_FragColor=vec4(c,1.);
          }`,
      }),
    );
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
}

/** One stroke of lightning. `seat` and `stem` hang a fork from a point along another stroke. */
interface Arc {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  readonly pts: Float32Array;
  /** The thing it is drawn round, if it moves. */
  on: THREE.Vector3 | null;
  stem: Arc | null;
  seat: number;
  /** Points along it, less one: 4, 8, 16 or 32. */
  n: number;
  t: number;
  dur: number;
  /** How far it strays, as a share of its length. */
  stray: number;
  /** Radius of the ball it crawls over, or 0 for a stroke through open air. */
  hug: number;
  wide: number;
  power: number;
  /** Struck from the sky: it flares again twice before it goes. */
  sky: boolean;
  next: number;
}
/** A lump of lava thrown out by the Hammer's bomb. Its path is worked out from where it began, so its trail needs no memory. */
interface Lump {
  readonly p: THREE.Vector3;
  readonly v: THREE.Vector3;
  t: number;
  dur: number;
  floor: number;
}
/** The Shadow's ray, from the shot until its last threads are gone. */
interface Ray {
  readonly from: THREE.Vector3;
  readonly to: THREE.Vector3;
  k: number;
  t: number;
}
/** A splinter of light that flies out of a point and thins to nothing. */
interface Splinter {
  readonly p: THREE.Vector3;
  readonly d: THREE.Vector3;
  t: number;
  dur: number;
  far: number;
}
/** A cut in the air, left by the Shard: a run of points drawn in white light, which comes apart into its colours along `side`. */
interface Cut {
  readonly pts: readonly THREE.Vector3[];
  readonly side: THREE.Vector3;
  /** Seconds before it shows, how old it is, and how long it lasts. */
  wait: number;
  t: number;
  dur: number;
  wide: number;
  /** How far apart its colours end up. */
  gap: number;
}
/** White light split: one end, the middle, and the other end. What the Shard's lines are drawn in. */
export const SPLIT = [[0.08, 1.15, 1.65], [1.3, 1.25, 1.5], [1.7, 0.18, 0.9]] as const;
const FALL = 26;

export class Salvo {
  /** With reduced motion on, lightning strikes once and fades: it doesn't flicker. */
  calm = false;
  readonly fire: Fire;
  private readonly ribbons: Ribbons;
  private readonly arcs: Arc[] = [];
  private readonly spare: Arc[] = [];
  private lumps: Lump[] = [];
  private splinters: Splinter[] = [];
  private rays: Ray[] = [];
  private cuts: Cut[] = [];
  private t = 0;
  /** The Halo's sunbeam: held on, from its muzzle to whatever it meets, and how hot it has got. */
  readonly beam = { on: false, from: new THREE.Vector3(), to: new THREE.Vector3(), heat: 0, forks: Array.from({ length: 3 }, () => new THREE.Vector3()), forked: 0 };
  /** Draws lines that live elsewhere: what follows the cannons' bolts. */
  also: (r: Ribbons) => void = () => {};

  constructor(
    scene: THREE.Scene,
    private readonly fx: VFXPool,
  ) {
    this.fire = new Fire(scene);
    this.ribbons = new Ribbons(scene);
  }
  clear() {
    this.fire.clear();
    this.spare.push(...this.arcs.splice(0));
    this.lumps = [];
    this.splinters = [];
    this.rays = [];
    this.cuts = [];
    this.beam.on = false;
    this.beam.forked = 0;
  }

  /* lightning */
  private arc(from: THREE.Vector3, to: THREE.Vector3, n: number, wide: number, dur: number, stray: number) {
    const a = this.spare.pop() ?? {
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      pts: new Float32Array(33 * 3),
      on: null,
      stem: null,
      seat: 0,
      n: 0,
      t: 0,
      dur: 0,
      stray: 0,
      hug: 0,
      wide: 0,
      power: 1,
      sky: false,
      next: 0,
    };
    a.from.copy(from);
    a.to.copy(to);
    a.on = a.stem = null;
    Object.assign(a, { n, wide, dur, stray, t: 0, hug: 0, power: 1, sky: false, next: 0 });
    this.arcs.push(a);
    return a;
  }
  /** Lays the stroke afresh: its middle is thrown aside, then the middle of each half by less, and so on down. */
  private lay(a: Arc) {
    const p = a.pts,
      n = a.n;
    let sway = (a.stem ? a.to.length() : a.from.distanceTo(a.to)) * a.stray;
    if (a.stem) a.from.fromArray(a.stem.pts, a.seat * 3);
    a.from.toArray(p, 0);
    if (a.stem) p.set([p[0] + a.to.x, p[1] + a.to.y, p[2] + a.to.z], n * 3);
    else a.to.toArray(p, n * 3);
    for (let gap = n; gap > 1; gap /= 2, sway *= 0.55)
      for (let i = gap / 2; i < n; i += gap)
        for (let k = 0; k < 3; k++) p[i * 3 + k] = (p[(i - gap / 2) * 3 + k] + p[(i + gap / 2) * 3 + k]) / 2 + rand(-sway, sway);
    if (a.hug > 0)
      for (let i = 0; i <= n; i++) {
        _a.fromArray(p, i * 3).setLength(a.hug * rand(0.86, 1.16));
        _a.toArray(p, i * 3);
      }
  }
  /** A few arcs crawling over a ball of this size, for a moment. Called every frame, it is a knot that never holds still. */
  crackle(at: THREE.Vector3, r: number, count: number, dur = 0.09, moving = true) {
    for (let i = 0; i < count; i++) {
      ball(_a).multiplyScalar(r);
      ball(_b).multiplyScalar(r).addScaledVector(_a, -0.4);
      const a = this.arc(_a, _b, 8, 0.3 + r * 0.05, dur * rand(0.6, 1.4), 0.3);
      a.on = moving ? at : at.clone();
      a.hug = r;
    }
  }
  /** Out of the sky onto a spot: one crooked stroke with forks that lead nowhere, and roots that run out where it lands.
      `lesser` ones come after a big one: thinner, with less to them, and they fade instead of flaring. */
  strike(top: THREE.Vector3, p: THREE.Vector3, reach: number, flat: boolean, lesser = false) {
    const main = this.arc(top, p, 32, lesser ? 0.7 : 1, this.calm ? 0.4 : lesser ? 0.34 : 0.48, 0.13),
      tall = top.distanceTo(p),
      roots = lesser ? 4 : 7;
    main.sky = !lesser;
    for (const seat of lesser ? [9, 18] : [6, 11, 15, 20, 24]) {
      const side = rand(TAU),
        far = tall * rand(0.12, 0.26);
      _a.set(Math.cos(side) * far, -far * rand(0.5, 1), Math.sin(side) * far); // from its seat, not from the world's middle
      const f = this.arc(p, _a, 8, 0.75, main.dur * 0.85, 0.16);
      f.stem = main;
      f.seat = seat;
      f.power = 0.85;
      f.sky = !lesser;
    }
    for (let i = 0; i < roots; i++) {
      const a = (i / roots) * TAU + rand(-0.3, 0.3),
        far = reach * rand(0.45, 0.85);
      _a.set(p.x + Math.cos(a) * far, p.y + (flat ? rand(-0.5, 1.5) : rand(-0.6, 0.6) * far), p.z + Math.sin(a) * far);
      this.arc(p, _a, 16, 0.55, rand(0.22, 0.42), 0.16);
    }
  }
  /** From one enemy to the next, and a few arcs left clinging to it. */
  leap(from: THREE.Vector3, to: THREE.Vector3) {
    this.arc(from, to, 32, 0.95, 0.5, 0.1);
    this.arc(from, to, 16, 0.4, 0.34, 0.2).power = 0.6; // a thin one beside it that strays further
    this.crackle(to, 2.6, 5, 0.4, false);
  }

  /** One thin arc from here to there, gone in a blink: the net's lines letting go at what they touch. */
  jolt(from: THREE.Vector3, to: THREE.Vector3) {
    this.arc(from, to, 16, 0.55, 0.22, 0.12);
  }
  /** Short arcs straight out of a point, for the Spark's darts going off all at once. */
  shed(p: THREE.Vector3, r: number, count: number) {
    for (let i = 0; i < count; i++) this.arc(p, ball(_a).multiplyScalar(r * rand(0.7, 1.2)).add(p), 8, 0.4, rand(0.16, 0.28), 0.2);
  }

  /* the two guns that fire a line */
  /** The Shadow's ray. `k` is how far it was charged. */
  ray(from: THREE.Vector3, to: THREE.Vector3, k: number) {
    this.rays.push({ from: from.clone(), to: to.clone(), k, t: 0 });
  }
  /** Two threads twisted round the line from `a` to `b`. `at(i)` gives each point's radius and turn. */
  private twist(a: THREE.Vector3, b: THREE.Vector3, n: number, draw: (i: number, side: number, out: THREE.Vector3, u: THREE.Vector3, v: THREE.Vector3) => void) {
    _c.copy(b).sub(a).normalize();
    _u.set(_c.z, 0, -_c.x);
    if (_u.lengthSq() < 1e-4) _u.set(1, 0, 0);
    _u.normalize();
    _v.crossVectors(_c, _u);
    for (const side of [0, Math.PI]) {
      this.ribbons.start();
      for (let i = 0; i <= n; i++) draw(i, side, _a.copy(a).lerp(b, i / n), _u, _v);
      this.ribbons.end();
    }
  }
  /** A straight line from `a` to `b` at full width almost to both ends. `draw` finds each point in `_a`. */
  private rod(a: THREE.Vector3, b: THREE.Vector3, n: number, cap: number, draw: (f: number) => void) {
    this.ribbons.start(cap);
    for (let i = 0; i <= n; i++) {
      const f = i === 0 ? 0 : i === n ? 1 : 0.004 + ((i - 1) / (n - 2)) * 0.992;
      _a.copy(a).lerp(b, f);
      draw(f);
    }
    this.ribbons.end();
  }
  private lines(dt: number) {
    const R = this.ribbons;
    this.rays = this.rays.filter(q => (q.t += dt) < 0.5);
    for (const q of this.rays) {
      // a dark line in a violet sheath. It closes at once, and what is left are two threads that drift apart and fray
      const shut = q.t / (0.12 + q.k * 0.12),
        w = 0.16 + q.k * 0.5;
      if (shut < 1) {
        const lit = 1 - shut * shut;
        this.rod(q.from, q.to, 6, 3.4, () => R.to(_a.x, _a.y, _a.z, w * 3.6 * (1 - shut * 0.5), 2.3, 0.7, 4.2, 0.2, lit));
        this.rod(q.from, q.to, 6, 1.1, () => R.to(_a.x, _a.y, _a.z, w * 1.25 * (1 - shut), 0.03, 0, 0.07, 0, 1));
      }
      const k = q.t / 0.5,
        n = 40,
        far = q.from.distanceTo(q.to);
      this.twist(q.from, q.to, n, (i, side, p, u, v) => {
        const a = side + (i / n) * far * 0.16 + q.t * 3,
          out = (0.12 + k * 1.1) * q.k * (0.6 + 0.4 * Math.sin(i * 2.3 + side));
        p.addScaledVector(u, Math.cos(a) * out).addScaledVector(v, Math.sin(a) * out);
        R.to(p.x, p.y, p.z, 0.1 + 0.22 * q.k * (1 - k), 1.7, 0.5, 3.2, 0.3, (1 - k) ** 1.5 * (0.35 + 0.65 * q.k));
      });
    }
    const b = this.beam;
    if (!b.on) return;
    // white gold, with pulses running down it, and two strands of flame wound round it that tighten as it gets hotter
    const far = Math.max(1, b.from.distanceTo(b.to)),
      n = 22,
      w = 0.17 + b.heat * 0.26,
      r = 2.3 + b.heat * 0.9;
    this.rod(b.from, b.to, n, 3, f => {
      const beat = 0.85 + 0.4 * Math.max(0, Math.sin(f * far * 0.42 - this.t * 34)) ** 3;
      R.to(_a.x, _a.y, _a.z, w * beat * 2.8, r, r * 0.6, 0.16 + b.heat * 0.4, 0.9, 1);
    });
    const m = Math.min(56, Math.round(far * 1.1) + 6);
    this.twist(b.from, b.to, m, (i, side, p, u, v) => {
      const f = i / m,
        a = side + f * far * (0.24 + b.heat * 0.16) - this.t * 13,
        out = (w * 2 + 0.3) * Math.sin(Math.min(1, f * 9) * 1.57) * (1 - f * 0.7); // they close on what it burns
      p.addScaledVector(u, Math.cos(a) * out).addScaledVector(v, Math.sin(a) * out);
      R.to(p.x, p.y, p.z, 0.22 + b.heat * 0.08, 2.3, 0.33, 0, 0.1, Math.min(1, 0.25 + f * 5));
    });
    // where it leaps on: a loop of fire climbs off what it burns and comes down on the next, as they do off the sun
    let last = b.to;
    for (let k = 0; k < b.forked; k++) {
      const next = b.forks[k],
        tall = 1.5 + last.distanceTo(next) * 0.28;
      for (const [wide, hot] of [[1.5, 0.75], [0.5, 1]] as const) {
        R.start();
        for (let i = 0; i <= 14; i++) {
          const f = i / 14,
            shake = Math.sin(f * 19 - this.t * 26 + k) * 0.3 * Math.sin(f * Math.PI);
          _a.copy(last).lerp(next, f);
          R.to(_a.x + shake, _a.y + Math.sin(f * Math.PI) * tall + shake, _a.z, wide * (1 - f * 0.45) * (0.8 + 0.2 * Math.sin(f * 30 - this.t * 40)), 2.6, 0.5 + hot * 0.9, hot > 0.9 ? 0.5 : 0.04, 0.7, hot);
        }
        R.end();
      }
      last = next;
    }
  }
  /** Where the sunbeam lands: it burns, and the hotter it is the higher. */
  scald(p: THREE.Vector3, heat: number) {
    this.fire.add(p.x + rand(-0.4, 0.4), p.y + rand(-0.3, 0.3), p.z + rand(-0.4, 0.4), rand(-3, 3), rand(3, 9), rand(-3, 3), rand(0.2, 0.42), 0.3 + heat * 0.4, 0.8 + heat * 1.1, 1.05);
  }

  /* lava */
  /** The Hammer's bomb going up: a ball of fire that rolls outward and cools to smoke, and lumps of lava on long arcs. The
      `lesser` ones that follow a big one are a few flames and a fountain of lava, without the dust. */
  erupt(p: THREE.Vector3, floor: number, R: number, lesser = false) {
    const lumps = lesser ? 5 : 11;
    for (let i = 0; i < (lesser ? 7 : 16); i++) {
      const d = ball(_a),
        v = rand(0.5, 1) * R * 1.05;
      if (p.y - floor < 4) d.y = Math.abs(d.y);
      this.fire.add(p.x + d.x, p.y + d.y, p.z + d.z, d.x * v, d.y * v + 3, d.z * v, rand(0.45, 0.85), R * 0.1, R * rand(0.2, 0.32), rand(0.85, 1.15));
    }
    for (let i = 0; i < lumps; i++) {
      const a = (i / lumps) * TAU + rand(-0.25, 0.25),
        v = rand(0.8, 1.35) * R;
      this.lumps.push({ p: p.clone(), v: new THREE.Vector3(Math.cos(a) * v, rand(10, 27), Math.sin(a) * v), t: 0, dur: rand(0.9, 1.6), floor });
    }
    if (!lesser && p.y - floor < R * 0.8)
      for (let i = 0; i < 14; i++) {
        // the dust it knocks out along the ground
        const a = (i / 14) * TAU,
          v = R * 2.2;
        this.fire.add(p.x + Math.cos(a) * 2, floor + 0.8, p.z + Math.sin(a) * 2, Math.cos(a) * v, 0, Math.sin(a) * v, rand(0.5, 0.8), 0.8, 2.6, 0.12);
      }
  }

  /* splinters */
  /** A seeker going off: it splits forward, the way it was flying, into a cone of splinters. */
  split(p: THREE.Vector3, v: THREE.Vector3, far = 5.5, open = 0.75, count = 9) {
    _c.copy(v).normalize();
    _b.set(_c.z, 0, -_c.x);
    if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0);
    _b.normalize();
    _a.crossVectors(_c, _b);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + rand(-0.2, 0.2),
        w = open * rand(0.75, 1.15),
        d = new THREE.Vector3().copy(_c).addScaledVector(_b, Math.cos(a) * w).addScaledVector(_a, Math.sin(a) * w);
      this.splinters.push({ p: p.clone(), d: d.normalize(), t: 0, dur: rand(0.2, 0.34), far: far * rand(0.75, 1.2) });
    }
  }

  /* cuts */
  /** The air is sliced: `count` straight cuts right across a ball of radius `r`, no two at the same angle. */
  cleave(at: THREE.Vector3, r: number, count: number, dur = 0.3) {
    for (let i = 0; i < count; i++) {
      _c.set(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1)).normalize();
      _b.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).cross(_c).normalize();
      _a.copy(at).addScaledVector(_b, rand(-0.55, 0.55) * r);
      const far = r * rand(0.7, 1.15);
      this.cuts.push({ pts: [-1, -0.45, 0.45, 1].map(k => _a.clone().addScaledVector(_c, far * k)), side: _b.clone(), wait: i * 0.018, t: 0, dur: dur * rand(0.8, 1.2), wide: clamp(r * 0.03, 0.1, 0.4), gap: clamp(r * 0.1, 0.25, 1.6) });
    }
  }
  /** One straight cut through `at`, `far` to either side of it along `d`. Its colours part along `side`. */
  slit(at: THREE.Vector3, d: THREE.Vector3, side: THREE.Vector3, far: number, wide: number, dur: number) {
    this.cuts.push({ pts: [-1, -0.45, 0.45, 1].map(k => at.clone().addScaledVector(d, far * k)), side: side.clone(), wait: 0, t: 0, dur, wide, gap: clamp(far * 0.07, 0.1, 0.8) });
  }
  /** A jagged hole torn in the air, facing along `n`. */
  tear(at: THREE.Vector3, n: THREE.Vector3, r: number, wait: number, dur: number) {
    _b.set(n.z, 0, -n.x);
    if (_b.lengthSq() < 1e-4) _b.set(1, 0, 0);
    _b.normalize();
    _a.crossVectors(n, _b);
    const turn = rand(TAU),
      rim = Array.from({ length: 9 }, (_, i) => {
        const a = turn + ((i + rand(-0.3, 0.3)) / 9) * TAU,
          k = r * (i % 2 ? rand(0.62, 0.8) : rand(1, 1.3));
        return at.clone().addScaledVector(_b, Math.cos(a) * k).addScaledVector(_a, Math.sin(a) * k);
      }),
      side = new THREE.Vector3().copy(_b).multiplyScalar(Math.cos(turn)).addScaledVector(_a, Math.sin(turn));
    this.cuts.push({ pts: [...rim, rim[0]], side, wait, t: 0, dur, wide: 0.17, gap: r * 0.16 });
  }
  /** Everything here that is a line. `trails` is called in the middle, for the seekers to draw theirs. */
  update(dt: number, trails: (r: Ribbons) => void) {
    const R = this.ribbons;
    this.t += dt;
    this.fire.update(dt);
    R.begin();
    trails(R);
    this.also(R);
    this.lines(dt);
    for (let i = this.arcs.length - 1; i >= 0; i--) if ((this.arcs[i].t += dt) >= this.arcs[i].dur) this.spare.push(...this.arcs.splice(i, 1));
    for (const a of this.arcs) {
      const t = a.t,
        k = t / a.dur;
      if (t >= a.next) {
        // forks were added after the stroke they hang from, so by now that one lies in its new place
        this.lay(a);
        a.next = this.calm ? 9 : t + (a.sky ? 0.1 : 0.055);
      }
      const flare = a.sky && !this.calm ? Math.exp(-t * 13) + (t > 0.1 ? 0.8 * Math.exp(-(t - 0.1) * 15) : 0) + (t > 0.2 ? 0.6 * Math.exp(-(t - 0.2) * 12) : 0) : (1 - k) ** 0.8,
        lit = clamp(flare, 0, 1) * a.power,
        o = a.on,
        x = o?.x ?? 0,
        y = o?.y ?? 0,
        z = o?.z ?? 0,
        w = a.wide * (0.45 + 0.55 * lit);
      if (lit < 0.03) continue;
      R.start();
      for (let i = 0; i <= a.n; i++) {
        const slim = a.stem || (!a.sky && !a.hug) ? 1 - (i / a.n) * 0.6 : 1; // forks and roots thin out toward the tip
        R.to(a.pts[i * 3] + x, a.pts[i * 3 + 1] + y, a.pts[i * 3 + 2] + z, w * slim, 0.75, 2.5, 0.5, 1, lit);
      }
      R.end();
    }
    this.lumps = this.lumps.filter(l => (l.t += dt) < l.dur && !(l.t > 0.2 && this.drop(l, l.t, _a).y <= l.floor && this.splash(l)));
    for (const l of this.lumps) {
      const k = l.t / l.dur,
        lit = 1 - smooth(0.6, 1, k);
      R.start();
      for (let i = 0; i <= 9; i++) {
        const q = this.drop(l, Math.max(0, l.t - i * 0.022), _a),
          c = 1 - i / 9;
        R.to(q.x, q.y, q.z, 0.12 + 0.5 * c, 0.5 + 1.8 * c, 0.05 + 0.85 * c * c, 0.01 + 0.1 * c * c, c, lit * (0.35 + 0.65 * c));
      }
      R.end();
    }
    this.splinters = this.splinters.filter(s => (s.t += dt) < s.dur);
    for (const s of this.splinters) {
      const k = s.t / s.dur,
        out = 1 - (1 - k) ** 2.2,
        lit = 1 - k * k;
      R.start();
      for (let i = 0; i <= 3; i++) {
        const d = s.far * out * lerp(0.35, 1, i / 3);
        R.to(s.p.x + s.d.x * d, s.p.y + s.d.y * d, s.p.z + s.d.z * d, 0.6 * (1 - k), 0.12, 1.3, 1.35, 1, lit);
      }
      R.end();
    }
    this.cuts = this.cuts.filter(c => (c.wait -= dt) > 0 || (c.t += dt) < c.dur);
    for (const c of this.cuts) {
      if (c.wait > 0) continue;
      const k = c.t / c.dur,
        lit = 1 - smooth(0.4, 1, k),
        out = 1 - (1 - k) ** 3, // the colours jump apart, then drift
        end = c.pts.length - 1,
        ring = c.pts[0] === c.pts[end];
      SPLIT.forEach(([r, g, b], n) => {
        const o = (n - 1) * c.gap * out;
        R.start();
        c.pts.forEach((p, i) => R.to(p.x + c.side.x * o, p.y + c.side.y * o, p.z + c.side.z * o, c.wide * (1 - k * 0.6) * (ring || (i && i < end) ? 1 : 0.1), r, g, b, 1, lit));
        R.end();
      });
    }
    R.finish();
  }
  private drop(l: Lump, t: number, out: THREE.Vector3) {
    return out.copy(l.p).addScaledVector(l.v, t).setY(l.p.y + l.v.y * t - (FALL * t * t) / 2);
  }
  /** Where a lump lands it breaks into embers. */
  private splash(l: Lump) {
    for (let i = 0; i < 5; i++) this.fx.spark(_a.x, l.floor + 0.3, _a.z, rand(-9, 9), rand(5, 14), rand(-9, 9), rand(0.3, 0.7), rand(0.12, 0.22), 3.6, 1.1, 0.2, 24, 1);
    return true;
  }
}
export type { Ribbons };
