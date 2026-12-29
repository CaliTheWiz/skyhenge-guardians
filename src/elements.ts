/* SKYHENGE GUARDIANS / elements.ts
   Water and vapour: the waterfalls, and the steam and smoke that rise in the canyon. Both are drawn entirely on the GPU, and
   both know where the ship has just been, so it can cut through them. Nothing here is solid or hurts. */
import * as THREE from 'three';
import { CFG, len, lerp, seeded, smooth } from './config';
import { grain } from './grain';
import { spill } from './springs';
import { GL_NOISE, TIME } from './textures';
import { GL_WATER, SWASH } from './water';
import type { Island, Waterfall } from './types';

const fogged = () => THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]);

/* =====================================================================
   WATERFALLS
   ===================================================================== */
/** How far out from the rim the water has been carried after falling `h` metres. The air slows it, so it ends up falling straight. */
const carry = (h: number) => 1 + 5 * Math.sqrt(h / (h + 30));
/** Half the width of the sheet after falling `h` metres: it spreads as it falls. */
const spread = (h: number) => Math.min(3 + h * 0.014, 4.6);
/** Metres a second after falling `h` metres, up to the speed where the air holds it. */
const pace = (h: number) => Math.min(Math.sqrt(36 + 26 * h), 30);
const RIVER = { from: 0.56, rows: 14 },
  DROP_ROWS = 36,
  ACROSS = 5,
  CUTS = 3;

/** Falling water. The pattern is laid out by how long the water has been falling, not by how far, so threads stretch as they
    speed up. uCut are the gaps ships have left: where, and the heights between which there is no water. */
const fallMaterial = (cuts: THREE.Vector4[], shut: number[]) => {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: fogged(),
    vertexShader: `
      uniform float uTime;
      attribute vec3 aFall; // seconds since the lip (less than nothing on the river above it), metres fallen, a number of its own
      varying vec2 vUv;
      varying vec3 vFall,vW;
      varying float vNear,vThin;
      #include <fog_pars_vertex>
      void main(){
        vUv=uv;
        vFall=aFall;
        vec3 p=position;
        float sway=smoothstep(2.,60.,aFall.y);
        p.x+=sin(uTime*1.3+aFall.y*.11+aFall.z*9.)*.55*sway;
        p.z+=cos(uTime*1.1+aFall.y*.09+aFall.z*7.)*.55*sway;
        vW=p;
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);
        vNear=1.-smoothstep(9.,34.,length(mvPosition.xyz));
        vThin=.25+.75*smoothstep(2.,10.,length(mvPosition.xyz));
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime,uShut[${CUTS}];
      uniform vec4 uCut[${CUTS}];
      varying vec2 vUv;
      varying vec3 vFall,vW;
      varying float vNear,vThin;
      ${GL_NOISE}
      ${GL_WATER}
      #include <fog_pars_fragment>
      void main(){
        float e=fogColor.r, t=vFall.x-uTime, h=max(vFall.y,0.);
        // threads of it at two sizes, and over them the heads of water that come over the lip together and fall as one
        vec4 A=texture2D(uSwash,vec2(vUv.x*.62+vFall.z*3.1,t*.30)), B=texture2D(uSwash,vec2(vUv.x*1.5+vFall.z*1.3,t*.62));
        float a=A.r, b=B.r, head=smoothstep(.30,.72,vn(vec2(vUv.x*2.6+vFall.z*17.,t*1.7+abs(vUv.x-.5)*1.4)));
        float n=a*.42+b*.34+head*.24;
        if(vNear>0.) n=mix(n, n*.6+texture2D(uSwash,vec2(vUv.x*3.7,t*1.1)).r*.4, vNear); // fine threads, which only show close by
        float torn=smoothstep(4.,85.,h);
        float fray=(b-.5)*(.10+torn*.34); // its sides are ragged, more so the further it has come
        float side=smoothstep(0.,.07+torn*.12,vUv.x+fray-.02)*smoothstep(1.,.93-torn*.12,vUv.x-fray+.02);
        // a whole sheet at the lip, then threads with thin spray hanging between them
        float al=side*mix(.80+.2*smoothstep(.30,.60,n), .06+.94*smoothstep(.40,.60,n), torn);
        al*=mix(1., .18+.62*smoothstep(.42,.62,n), vNear*smoothstep(3.,20.,h)); // up close you see through it, to whatever is on the other side
        vec3 c=mix(mix(vec3(.10,.34,.46),vec3(.14,.12,.42),e), mix(vec3(1.02,1.,.98),vec3(.80,.58,.98),e), smoothstep(.30,.62,n+(A.b-.5)*.35));
        c+=mix(vec3(.42,.26,.12),vec3(.25,.08,.25),e)*pow(b,4.);
        // above the lip it is a river
        float river=smoothstep(.75,-.1,vFall.x); // the one turns into the other round the bend, or the island's edge would show as a line under it
        if(river>0.){
          float mid=1.-abs(vUv.x*2.-1.), bank=mid+(A.g-.5)*.16;
          vec3 lying=waterAt(vec2(vUv.x*5.,vFall.x*6.),vec2(0.,uTime*6.),smoothstep(.02,.7,mid)*smoothstep(-.1,-.9,vFall.x),normalize(cameraPosition-vW),e);
          c=mix(c,lying,river);
          al=mix(max(al,side*smoothstep(16.,2.,h)*.95),smoothstep(.03,.12,bank)*smoothstep(0.,.05,vUv.y),smoothstep(.12,-.2,vFall.x));
        }
        // a ship shelters the water under it: the gap it leaves drops away at the speed the water falls, and closes from the sides
        for(int i=0;i<${CUTS};i++){
          if(uShut[i]<=0.) continue;
          vec4 q=uCut[i];
          float s=length(vW.xz-q.xy)+(vn(vec2(vW.y*.9+uTime*9.,float(i)*7.+vUv.x*3.))-.5)*1.1, w=(3.1+min((q.z-vW.y)*.04,.8))*sqrt(uShut[i]);
          float tall=smoothstep(q.z+.5,q.z-.5,vW.y)*smoothstep(q.w-2.5,q.w+1.,vW.y);
          float gap=smoothstep(w+.35,w-.35,s)*tall, lip=smoothstep(.6,.1,abs(s-w-.3))*tall*.7+exp(-dot(vec2(s*.5,vW.y-q.z-.6),vec2(s*.5,vW.y-q.z-.6))*.9);
          al=mix(max(al,lip*.85*uShut[i]*side), 0., gap);
          c=mix(c,mix(vec3(1.12,1.08,1.04),vec3(.95,.75,1.1),e),lip*uShut[i]);
        }
        if(cameraPosition.y<${CFG.seaY.toFixed(1)}) al*=smoothstep(${(CFG.seaY + 3).toFixed(1)},${(CFG.seaY + 9).toFixed(1)},vW.y); // its foot never shows through the clouds from beneath
        gl_FragColor=vec4(c,al*vThin*.92);
      #include <fog_fragment>
      }
    `,
  });
  m.uniforms.uTime = TIME;
  m.uniforms.uSwash = SWASH;
  m.uniforms.uCut = { value: cuts };
  m.uniforms.uShut = { value: shut };
  return m;
};
/** Spray: at the foot it bursts outward over the clouds, and further up it peels off the falling water and is left behind. */
const sprayMaterial = () => {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: fogged(),
    vertexShader: `
      uniform float uTime;
      attribute vec4 aAt; // where it starts, and a number of its own
      attribute float aFoot;
      varying vec2 vP;
      varying float vA,vS;
      #include <fog_pars_vertex>
      void main(){
        vec3 o=aAt.xyz;
        float seed=aAt.w, t=fract(uTime*(.16+seed*.10)*mix(1.6,1.,aFoot)+seed*7.3), ang=seed*43.;
        o+=vec3(cos(ang),0.,sin(ang))*mix(1.+t*3.5, 1.5+seed*3.+(1.-(1.-t)*(1.-t))*13., aFoot);
        o.y+=mix(-t*(9.+seed*8.), t*(5.+seed*8.), aFoot);
        vA=smoothstep(0.,.18,t)*smoothstep(1.,.45,t)*mix(.20,.36,aFoot);
        vP=position.xy;
        vS=seed;
        vec4 mvPosition=viewMatrix*vec4(o,1.);
        vA*=smoothstep(4.,16.,-mvPosition.z)*step(${CFG.seaY.toFixed(1)},cameraPosition.y);
        mvPosition.xy+=position.xy*mix(1.6+t*3.2, 2.4+t*6.4, aFoot);
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform sampler2D uPuff;
      varying vec2 vP;
      varying float vA,vS;
      #include <fog_pars_fragment>
      void main(){
        vec4 k=texture2D(uPuff,vP*.17+vec2(vS*7.,vS*3.3));
        float g=max(1.-length(vP)-(1.-k.b)*.42,0.)*1.35;
        gl_FragColor=vec4(mix(vec3(1.02,.95,.94),vec3(.62,.44,.86),fogColor.r)*(.86+(k.g-.5)*.5), min(g*(.5+g*.9),1.)*vA*1.35);
      #include <fog_fragment>
      }
    `,
  });
  m.uniforms.uPuff = { value: grain('puff') };
  m.uniforms.uTime = TIME;
  return m;
};

/** A gap in the water: held open while the ship is in it, then falling. */
interface Cut {
  held: boolean;
  topV: number;
  bottomV: number;
}
export class Falls {
  readonly list: readonly Waterfall[];
  private readonly cut = Array.from({ length: CUTS }, () => new THREE.Vector4(0, 0, -999, -999));
  private readonly shut: number[] = new Array(CUTS).fill(0);
  private readonly cuts: Cut[] = Array.from({ length: CUTS }, () => ({ held: false, topV: 0, bottomV: 0 }));
  private next = 0;
  /** The water itself, which is out of sight from under shut clouds. */
  readonly sheets: THREE.Object3D;

  /** `top` is the height of an island's surface. */
  constructor(scene: THREE.Scene, list: readonly Waterfall[], top: (isl: Island, x: number, z: number) => number) {
    this.list = list;
    const pos: number[] = [],
      uv: number[] = [],
      fall: number[] = [],
      idx: number[] = [];
    list.forEach((f, n) => {
      const base = pos.length / 3,
        rows = RIVER.rows + DROP_ROWS,
        mid = f.pool ? (f.pool.x - f.isl.x) * f.c + (f.pool.z - f.isl.z) * f.s : 0, // how far out the pool it runs from is
        start = f.pool ? mid + f.pool.r - 0.5 : f.R * RIVER.from,
        run = f.R - start;
      let secs = 0,
        was = 0;
      for (let i = 0; i <= rows; i++) {
        const river = i <= RIVER.rows,
          h = river ? 0 : f.drop * ((i - RIVER.rows) / DROP_ROWS) ** 1.5, // rows are closest together at the lip, where it bends
          out = river ? start + (run + carry(0)) * (i / RIVER.rows) ** 1.4 : f.R + carry(h);
        if (!river) secs += (h - was) / pace((h + was) / 2);
        was = h;
        const w = river ? lerp(1.1, spread(0), i / RIVER.rows) : spread(h);
        for (let e = 0; e < ACROSS; e++) {
          const k = (e / (ACROSS - 1)) * 2 - 1,
            bow = river ? 0 : (1 - k * k) * w * 0.5 * smooth(0, 6, h), // rounded, or it would vanish seen from the side
            x = f.isl.x + f.c * (out + bow) - f.s * k * w,
            z = f.isl.z + f.s * (out + bow) + f.c * k * w,
            rim = out < f.R;
          pos.push(x, rim ? Math.max(top(f.isl, x, z) + 0.16, f.pool ? spill(f.pool, out - mid) - 0.1 * k * k : -999) : f.isl.base + 0.2 - h, z);
          uv.push(e / (ACROSS - 1), i / rows);
          fall.push(river ? (((i / RIVER.rows) ** 1.4 - 1) * run) / 6 : secs, h, (n * 0.37) % 1);
        }
        if (i < rows)
          for (let e = 0; e < ACROSS - 1; e++) {
            const q = base + i * ACROSS + e;
            idx.push(q, q + 1, q + ACROSS, q + 1, q + ACROSS + 1, q + ACROSS);
          }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFall', new THREE.Float32BufferAttribute(fall, 3));
    g.setIndex(idx);
    const water = new THREE.Mesh(g, fallMaterial(this.cut, this.shut));
    water.frustumCulled = false;
    water.renderOrder = 1;
    scene.add(water);
    this.sheets = water;
    const rng = seeded(611),
      at: number[] = [],
      foot: number[] = [];
    for (const f of list) {
      const puff = (h: number, k: number) => {
        const out = f.R + carry(h);
        at.push(f.isl.x + f.c * out, f.isl.base - h, f.isl.z + f.s * out, rng());
        foot.push(k);
      };
      for (let k = 0; k < 16; k++) puff(f.isl.base - CFG.seaY, 1);
      for (let h = 14 + rng() * 6; h < f.drop - 8; h += 9 + rng() * 5) puff(h, 0);
    }
    const quad = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry);
    quad.instanceCount = foot.length;
    quad.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    quad.setAttribute('aFoot', new THREE.InstancedBufferAttribute(new Float32Array(foot), 1));
    const spray = new THREE.Mesh(quad, sprayMaterial());
    spray.frustumCulled = false;
    spray.renderOrder = 2;
    scene.add(spray);
  }
  /** The waterfall whose water is at a point, if there is one. */
  at(p: THREE.Vector3, pad = 0): Waterfall | null {
    for (const f of this.list) {
      const h = f.isl.base - p.y;
      if (h < 0 || h > f.drop) continue;
      const dx = p.x - f.isl.x,
        dz = p.z - f.isl.z,
        w = spread(h),
        side = dz * f.c - dx * f.s;
      if (Math.abs(side) > w + 0.6 + pad) continue;
      const out = dx * f.c + dz * f.s - f.R - carry(h) - Math.max(0, 1 - (side / w) ** 2) * w * 0.5;
      if (Math.abs(out) < 1.7 + pad) return f;
    }
    return null;
  }
  /** Opens a gap round a ship that has just met the water. */
  open(p: THREE.Vector3) {
    const i = this.next++ % CUTS;
    for (const c of this.cuts) c.held = false;
    this.cuts[i] = { held: true, topV: 0, bottomV: 0 };
    this.cut[i].set(p.x, p.z, p.y + 1.3, p.y - 1.2);
    this.shut[i] = 1;
  }
  /** Moves the gaps on. `p` is the ship while it is in the water. */
  update(dt: number, p: THREE.Vector3 | null) {
    this.cuts.forEach((c, i) => {
      if (this.shut[i] <= 0) return;
      const q = this.cut[i];
      if (c.held && p) q.set(p.x, p.z, p.y + 1.3, q.w);
      else {
        c.held = false;
        c.topV = Math.min(c.topV + 18 * dt, 26);
        q.z -= c.topV * dt;
        this.shut[i] = Math.max(0, this.shut[i] - dt / 2.4);
      }
      c.bottomV = Math.min(Math.max(c.bottomV, 20) + 26 * dt, 30); // the water already under the ship just goes on falling
      q.w = Math.max(q.w - c.bottomV * dt, CFG.seaY - 6);
    });
  }
}

/* =====================================================================
   STEAM AND SMOKE
   ===================================================================== */
/** Where a plume rises: steam (0) is pale, quick and short; smoke (1) is dark, slow and climbs almost to the clouds. */
export interface Plume {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly kind: 0 | 1;
  readonly tall: number;
  readonly wide: number;
}
/** Puffs in one plume of each kind. */
const PUFFS = [9, 13] as const;
const WAKE = 10,
  WAKE_STEP = 8, // metres between the points of the ship's wake
  WAKE_LIFE = 2.6;
/** What the wind does to a plume `k` of the way up it, in metres. */
const WIND = [0.2, -0.12] as const;

const plumeMaterial = (uniforms: Record<string, THREE.IUniform>) => {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: true,
    uniforms: fogged(),
    vertexShader: `
      uniform float uTime;
      uniform vec4 uWake[${WAKE}]; // where the ship has been, and how fresh that is
      uniform vec4 uSee; // what the player is fighting, and whether there is anything
      uniform vec3 uShip;
      attribute vec4 aAt; // the vent, and a number of its own
      attribute vec4 aHow; // kind, height, width, place in the queue
      varying vec2 vP;
      varying vec4 vCut;
      varying vec3 vLook; // alpha, how high, a number of its own
      varying vec2 vGap; // how wide the gap is, and how open
      varying float vKind;
      #include <fog_pars_vertex>
      /** How much of a puff to leave when it hangs between the lens and something the player has to see. */
      float clear(vec3 o,float size,vec3 at){
        vec3 d=at-cameraPosition, q=o-cameraPosition;
        float k=dot(q,d)/max(dot(d,d),1.); // over 1 it hangs beyond that, and hides nothing
        return mix(1.,mix(.22,1.,smoothstep(size*.5,size+2.5,length(q-d*clamp(k,0.,1.)))),smoothstep(1.12,.9,k));
      }
      void main(){
        float kind=aHow.x, seed=aAt.w, tall=aHow.y;
        float t=fract(uTime*mix(8.,5.5,kind)/tall+aHow.w), up=mix(1.-(1.-t)*(1.-t),t,kind);
        vec3 o=aAt.xyz;
        o.y+=up*tall;
        o.xz+=vec2(${WIND[0]},${WIND[1]})*up*up*tall + vec2(sin(uTime*.6+up*7.+seed*40.),cos(uTime*.5+up*6.+seed*31.))*up*aHow.z*.35;
        float size=aHow.z*(.30+up*.95), a=smoothstep(0.,.10,t)*smoothstep(1.,mix(.35,.55,kind),t)*(.78+.22*sin(uTime*.8+aAt.x));
        // the nearest stretch of the ship's wake pushes the puff aside, curls it round, and cuts through it
        float best=0.;
        vec3 A=vec3(0.), B=vec3(0.);
        for(int i=0;i<${WAKE - 1};i++){
          vec4 p=uWake[i], q=uWake[i+1];
          float k=min(p.w,q.w);
          if(k<=0.) continue;
          vec3 s=q.xyz-p.xyz;
          float L=dot(s,s);
          if(L>900.) continue; // a jump, not a flight
          float d=length(o-p.xyz-s*clamp(dot(o-p.xyz,s)/max(L,.01),0.,1.));
          k*=smoothstep(size+4.,size*.4,d);
          if(k>best){ best=k; A=p.xyz; B=q.xyz; }
        }
        vCut=vec4(0.);
        vGap=vec2(1.,0.);
        if(best>.01){
          vec3 s=B-A, c=A+s*clamp(dot(o-A,s)/max(dot(s,s),.01),0.,1.), r=o-c;
          r/=max(length(r),.5);
          float fresh=smoothstep(0.,.7,best);
          o+=(r*1.6+cross(normalize(s+vec3(0.,.001,0.)),r)*(1.-best)*3.2)*fresh;
          vec3 a3=(viewMatrix*vec4(A,1.)).xyz, b3=(viewMatrix*vec4(B,1.)).xyz, o3=(viewMatrix*vec4(o,1.)).xyz;
          if(max(-a3.z,-b3.z)>1.5&&-o3.z>1.){
            if(-a3.z<1.5) a3=mix(b3,a3,(b3.z+1.5)/(b3.z-a3.z)); // the part behind the lens is left out
            if(-b3.z<1.5) b3=mix(a3,b3,(a3.z+1.5)/(a3.z-b3.z));
            vCut=vec4(a3.xy*o3.z/a3.z-o3.xy, b3.xy*o3.z/b3.z-o3.xy)/size;
            vGap=vec2((2.7+(1.-best)*1.6)/size, fresh);
          }
        }
        a*=clear(o,size,uShip);
        if(uSee.w>0.) a*=clear(o,size,uSee.xyz);
        vP=position.xy;
        vKind=kind;
        vec4 mvPosition=viewMatrix*vec4(o,1.);
        float far=-mvPosition.z;
        a*=smoothstep(2.,10.,far-size*.25)*smoothstep(330.,240.,far); // never a white-out at the lens
        vLook=vec3(a,up,seed);
        mvPosition.xy+=position.xy*size*step(.004,a);
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vP;
      varying vec4 vCut;
      varying vec3 vLook;
      varying vec2 vGap;
      varying float vKind;
      ${GL_NOISE}
      #include <fog_pars_fragment>
      void main(){
        float r=length(vP);
        if(r>1.) discard;
        vec2 q=vP*1.7+vLook.z*37.;
        float n=vn(q+vec2(0.,-uTime*.35))*.62+vn(q*2.6+vec2(uTime*.12,-uTime*.6))*.38;
        float a=smoothstep(.10,.75,(1.-r)*1.15+(n-.5)*.95)*smoothstep(0.,.25,1.-r);
        vec2 s=vCut.zw-vCut.xy;
        float d=length(vP-vCut.xy-s*clamp(dot(vP-vCut.xy,s)/max(dot(s,s),1e-4),0.,1.))+(n-.5)*vGap.x*.7;
        float gap=smoothstep(vGap.x*1.15,vGap.x*.6,d)*vGap.y, lip=smoothstep(vGap.x*.75,vGap.x*1.1,d)*smoothstep(vGap.x*1.9,vGap.x*1.1,d)*vGap.y;
        // lit from beneath by the lava, so it glows at the vent and cools as it climbs. Greener than steam is, because the light
        // under the clouds (fog_fragment in textures.ts) is about to redden it
        vec3 steam=mix(vec3(2.3,1.45,.70),vec3(1.05,1.42,1.55),smoothstep(0.,.55,vLook.y))*(.62+n*.6);
        vec3 smoke=mix(vec3(1.9,.46,.10),vec3(.105,.078,.110),smoothstep(0.,.34,vLook.y))*(.45+n*1.1);
        vec3 c=mix(steam,smoke,vKind);
        c+=c*lip*.55;
        gl_FragColor=vec4(c, clamp(a*vLook.x*mix(.47,.70,vKind)*(1.+lip*.5),0.,.9)*(1.-gap*.94));
      #include <fog_fragment>
      }
    `,
  });
  Object.assign(m.uniforms, uniforms);
  return m;
};

export class Plumes {
  readonly list: readonly Plume[];
  private readonly wake = Array.from({ length: WAKE }, () => new THREE.Vector4());
  private readonly u = {
    uTime: TIME,
    uWake: { value: this.wake },
    uSee: { value: new THREE.Vector4() },
    uShip: { value: new THREE.Vector3() },
  };
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly total: number;

  constructor(scene: THREE.Scene, list: readonly Plume[]) {
    this.list = list;
    const rng = seeded(733),
      rows: number[][] = [];
    for (const p of list) for (let i = 0, n = PUFFS[p.kind]; i < n; i++) rows.push([p.x, p.y, p.z, rng(), p.kind, p.tall, p.wide * (0.85 + rng() * 0.3), (i + rng() * 0.5) / n]);
    // shuffled, so that a phone that is asked for less draws every plume thinner instead of losing whole ones
    for (let i = rows.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [rows[i], rows[j]] = [rows[j], rows[i]];
    }
    const g = (this.geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2) as unknown as THREE.InstancedBufferGeometry));
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(0, 4))), 4));
    g.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(4))), 4));
    this.total = g.instanceCount = rows.length;
    const m = new THREE.Mesh(g, plumeMaterial(this.u));
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
  }
  /** Share of the puffs to draw. */
  set density(k: number) {
    this.geo.instanceCount = Math.round(this.total * k);
  }
  /** The plume a point is inside, if there is one. */
  at(p: THREE.Vector3): Plume | null {
    for (const q of this.list) {
      const k = (p.y - q.y) / (q.tall * 0.8);
      if (k < 0 || k > 1) continue;
      const b = k * k * q.tall * 0.8;
      if (len(p.x - q.x - WIND[0] * b, p.z - q.z - WIND[1] * b) < q.wide * (0.3 + k * 0.75)) return q;
    }
    return null;
  }
  /** Lays the ship's wake, and says what has to stay in plain sight. */
  update(dt: number, ship: THREE.Vector3, vel: THREE.Vector3, moving: boolean, see: THREE.Vector3 | null) {
    const w = this.wake;
    for (const q of w) q.w = Math.max(0, q.w - dt / WAKE_LIFE);
    if (moving) {
      if (len(w[1].x - ship.x, w[1].y - ship.y, w[1].z - ship.z) > WAKE_STEP || !w[1].w) {
        const last = w.pop()!;
        last.copy(w[0]);
        w.splice(1, 0, last);
      }
      w[0].set(ship.x + vel.x * 0.14, ship.y + vel.y * 0.14, ship.z + vel.z * 0.14, 1); // the air it pushes ahead opens the way before it
    }
    this.u.uShip.value.copy(ship);
    const s = this.u.uSee.value;
    if (see) s.set(see.x, see.y, see.z, 1);
    else s.w = 0;
  }
  clear() {
    for (const q of this.wake) q.w = 0;
  }
}
