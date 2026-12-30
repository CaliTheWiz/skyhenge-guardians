/* SKYHENGE GUARDIANS / volcano.ts
   The volcano that joins the lava to the sky. Its foot stands in the canyon, its rim comes out of the clouds, the main island is the
   floor of its crater, and the other islands and the rocks strung out toward them are the rest of its peak. One vent runs up
   through it, from a door at the foot that stays stopped until the Sky Dragon goes free. peak.ts has the shape; this draws it, and
   says what the vent is doing. */
import * as THREE from 'three';
import { CFG, TAU, clamp, fbm, hash2, len, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { CHARGES, CRYSTALS, DRAFT, FLEET, GONE, ISLANDS, LAPS, PORCH, PORTALS, SPANS, TURRETS, legsOf, onLap } from './layout';
import { grain } from './grain';
import { CRUST } from './lava';
import { Leaves } from './leaves';
import { OBSIDIAN, patinaMaterial } from './patina';
import { DOOR, FLOWS, PEAK, SIDES, flowAt, flowing, gap, rimAt } from './peak';
import type { Peak } from './peak';
import type { Turn } from './dawn';
import { lavaSprings, pool } from './springs';
import { GL_NOISE, SURFACE, TIME, billowMaterial } from './textures';
import type { Plume } from './elements';
import { boulder } from './stones';
import { Vents, WEDGES, keystone, slab } from './vents';
import type { Vent } from './vents';
import { patches } from './sight';
import { carved, inscribe, over } from './runes';
import { DEN, RIM, STUMPS, THROAT } from './carvings';
import { GeoBatch, M, PropBatch, box, cyl, isleOf } from './world';
import type { PlayerSkiff } from './entities';
import type { Collider, ScenerySlot, ShaderPatch } from './types';

const _n = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _v = new THREE.Vector3(),
  _w = new THREE.Matrix4(),
  _x = new THREE.Matrix4(),
  _y = new THREE.Matrix4();
/** How awake the mountain is: 0 asleep, 1 erupting. Its rivers and cracks glow by it. */
const FIRE = { value: 1 };
/** How long the fire takes from the door to the crater. */
const CLIMB = 1.5,
  /** How far a hull stays off the walls of the vent, how fast the vent carries a ship, and the most it is let go on the way. */
  HULL = 2.4,
  CARRY = 44,
  RUSH = 66;
/** How far down the crater the great stones are set, and how many go round it. */
const _under = new THREE.Matrix4();
const STONES = 18,
  RING = 83;

/* ---------------------------------------------------------------- shaders */
/** Noise under names of its own, because three.js and the patina have some of the usual ones. */
const GL = /* glsl */ `
  uniform float uTime, uFire;
  uniform sampler2D uSward, uCrust;
  ${GL_NOISE.replace(/\bh21\b/g, 'hq').replace(/\bvn\b/g, 'vq').replace(/\bfbm\b/g, 'fq')}
  /** Fire showing through the rock's own joints, here and there. edge is the patina's: how deep in a joint this point is. */
  float crackle(vec3 p, float edge, float s){
    float here = vq(p.xz*s*.55+p.y*s*.45+17.)*.65+vq(p.zx*s*1.6-p.y*s*1.3+5.)*.35;
    return smoothstep(-.10,-.46,edge)*smoothstep(.46,.66,here);
  }
`;
type Shader = THREE.WebGLProgramParametersWithUniforms;
const lit = (sh: Shader, pars: string, emit: string) => {
  sh.uniforms.uTime = TIME;
  sh.uniforms.uFire = FIRE;
  sh.uniforms.uSward = { value: grain('sward') };
  sh.uniforms.uCrust = CRUST;
  sh.fragmentShader = GL + pars + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + emit);
};
/** The undersides of the islands still glow in their cracks, where they were torn out of the mountain. */
export const torn: ShaderPatch = sh =>
  lit(
    sh,
    '',
    `{
      float under=smoothstep(.12,-.25,patN.y)*smoothstep(-30.,-12.,vPatW.y);
      if(under>.01) totalEmissiveRadiance+=(vec3(3.2,.95,.14)*crackle(vPatW,patEdge,.085)+vec3(.30,.055,.01)*smoothstep(.45,.75,vq(vPatW.xz*.09+vPatW.y*.05)))*under;
    }`,
  );
/** The mountain, outside and in. `aSoil` is how readily green takes to a corner, how old that green is, and 1 for the vent's walls. */
const flank: ShaderPatch = sh => {
  sh.vertexShader = 'attribute vec3 aSoil; varying vec3 vSoil;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSoil=aSoil;');
  lit(
    sh,
    `
    varying vec3 vSoil;
    /** How much of a point is under a flow, and in y how far it is from the flow's middle, -1 to 1 from bank to bank. */
    vec2 flow(float a,float y,float n,float a0,float w,float top,float k,float rad,float from){
      if(rad<max(from,74.)) return vec2(0.);
      float c=a0+.05*sin(y*.06+k*2.1)+.03*sin(y*.15+k)+(k<.5?smoothstep(-40.,-80.,y)*.28:0.);
      float e=mod(a-c+3.14159,6.28318)-3.14159, d=abs(e)+n*w*.4;
      w*=mix(.5,1.,from>0. ? smoothstep(-8.,-30.,y) : smoothstep(top,top-16.,y)); // narrow where it comes out
      return vec2(smoothstep(w,w*.8,d)*smoothstep(top+.5,top-.5,y),clamp(e/w,-1.,1.));
    }
  `,
    `{
      float y=vPatW.y, a=atan(vPatW.z-(${PEAK.z.toFixed(1)}),vPatW.x);
      if(vSoil.z>.5){
        // the walls of the vent: hotter the further down, with the fire running up them
        float deep=smoothstep(10.,-120.,y), w=vq(vec2(cos(a)*3.+y*.03,sin(a)*3.+y*.05-uTime*1.4));
        totalEmissiveRadiance+=vec3(4.,1.2,.18)*crackle(vPatW,patEdge,.10)+mix(vec3(.10,.03,.03),vec3(1.1,.26,.04),deep)*(.35+w)*diffuseColor.rgb*5.;
      }else{
        vec2 at=vec2(0.), one;
        float edge=vq(vec2(a*60.,y*.22))-.5;
        float rad=length(vPatW.xz-vec2(0.,${PEAK.z.toFixed(1)}));
        if(rad>74.){
          ${FLOWS.map(([at, wide, top, from], k) => `one=flow(a,y,edge,${at.toFixed(3)},${wide.toFixed(3)},${top.toFixed(1)},${k}.,rad,${from.toFixed(1)}); if(one.x>at.x) at=one;`).join('\n          ')}
        }
        float r=at.x;
        // green keeps to where soil gathers: it thins out over the joints, and stops at the steepest faces
        float mott=vq(vPatW.xz*.16+vPatW.y*.13), grow=smoothstep(.36,.62,vSoil.x+(mott-.5)*.5+(patFlat.y-.42)*.35+(patBig.y-.5)*.5+(patFine.y-.5)*.4)*(1.-smoothstep(0.,.35,r));
        if(grow>.01){
          vec4 blade=mix(texture2D(uSward,vec2(a*86.,y*.62)/13.),texture2D(uSward,vPatW.xz/15.),smoothstep(.62,.80,patFlat.y));
          float tone=clamp(vSoil.y*.7+(vq(vPatW.xz*.055+vPatW.y*.05+3.)-.5)*1.1+.12,0.,1.);
          vec3 green=mix(mix(vec3(.050,.155,.040),vec3(.135,.265,.055),tone),vec3(.36,.36,.10),smoothstep(.62,1.,tone+(mott-.5)*.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,green*(.35+1.35*blade.b)*(.7+.6*blade.a),grow);
          vec2 tilt=(blade.rg-.5)*2.;
          vec3 lay=normalize(patFlat+vec3(-sin(a)*tilt.x,tilt.y*.8,cos(a)*tilt.x)*.75);
          normal=normalize(mix(normal,(viewMatrix*vec4(lay,0.)).xyz,grow));
        }
        if(r>.01){
          // The falls creep like cold honey: a metre and a half a second in the middle, where the skin is dragged into folds that bow downhill,
          // and next to nothing at the banks, where it has set into a thick black rim
          float s=at.y, bank=abs(s), ooze=y+uTime*1.5+7.*(1.-bank*bank)+edge*2.5;
          vec4 raft=texture2D(uCrust,vec2(a*96.+edge*3.,(y+uTime*1.5)*.62)/34.), small=texture2D(uCrust,vec2(a*96.,(y+uTime*1.5)*.8)/13.);
          float turn=ooze*.80+(raft.b-.5)*4., fold=.5+.5*sin(turn), crease=1.-fold*fold;
          float set=smoothstep(.50,.98,bank+(raft.b-.5)*.35);
          float hot=clamp(smoothstep(.30,.03,raft.r)*.62+smoothstep(.18,.0,small.r)*.20+smoothstep(.55,1.,crease)*.52+(1.-bank)*.10-(small.g-.5)*.5-.06-set*.45,0.,1.);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.060,.030,.030)*(.5+small.g+.6*fold),r);
          // it lies on the rock as a thick rope: rounded off at both banks, and in every fold
          vec3 round=normalize(patFlat+vec3(-sin(a),0.,cos(a))*s*bank*1.7+vec3(0.,cos(turn)*.55,0.));
          normal=normalize(mix(normal,(viewMatrix*vec4(round,0.)).xyz,r));
          vec3 melt=mix(vec3(.13,.010,.003)*(.4+1.2*fold),vec3(1.5,.23,.02),smoothstep(.06,.48,hot));
          melt=mix(melt,vec3(2.6,1.0,.12),smoothstep(.55,1.,hot));
          totalEmissiveRadiance+=melt*smoothstep(.05,.6,r)*mix(.35,1.,uFire);
        }
        float glow=max(smoothstep(-70.,-124.,y),smoothstep(8.,-24.,y)*smoothstep(-34.,-24.,y)*.5*(1.-grow))*mix(.4,1.,uFire)*(1.-r);
        if(glow>.01) totalEmissiveRadiance+=vec3(3.,.75,.10)*crackle(vPatW,patEdge,.055)*glow;
      }
    }`,
  );
};

type Still = Record<ScenerySlot, THREE.BufferGeometry[]>;
/** Belongs to no island, and reads no island's light. */
const loose = (b: GeoBatch) => isleOf(b.build(), -1);

export class Volcano {
  /** What blows, in the order it goes: the door at the foot, then the crater. */
  readonly door: Vent;
  readonly mouth: Vent;
  /** Where the ship flags hang: the top of each, and which ship's it is. */
  readonly staffs: { at: THREE.Matrix4; ship: number }[] = [];
  /** Steam from behind the rim and off the shoulders, for whoever draws the rest of the steam. */
  readonly steam: Plume[] = [];
  /** The hanging rocks, which are not there at home: how they are drawn, and what a ship would hit. */
  private readonly loose: { seen: THREE.InstancedMesh[]; hits: { c: Collider; top: number }[] } = { seen: [], hits: [] };
  /** Called as each goes. */
  onBlow: (v: Vent) => void = () => {};
  /** The rising air over the crater goes this high. The Titan sits on it. */
  top: number = DRAFT.top;
  strain = 0;
  /** Radians the view should tip this step to look along the vent. main.ts takes it. */
  nod = 0;
  /** And turn. */
  bend = 0;
  /** Seconds left of the view coming level again after a ride up. */
  rode = 0;
  /** A ship has gone down through it from the crater and come to the door. */
  onDive: () => void = () => {};
  private deep = false;
  /** What the mountain is made of. */
  readonly rock = patinaMaterial('cliff', {}, { dirt: 0.55, bare: true, tone: [0.62, 1.3], grain: { of: 'rock', span: 30, deep: 1.6 } }, flank, 'volcano');
  private readonly air: Vents;
  private readonly glow: THREE.Mesh;
  private readonly flame: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly u = { uTime: TIME, uBlow: { value: 1 } };
  private busy = false;
  private wake = 1;
  /** Fed with the Dragon's light: the fire in the crater flares up. Only to look at: the air over it rises no higher. */
  private fed = 0;

  constructor(
    scene: THREE.Scene,
    private readonly peak: Peak,
    still: Still,
    rock: THREE.BufferGeometry[],
    collide: (x: number, z: number, r: number, top: number, low: number) => Collider,
  ) {
    this.rock.userData.holds = true; // it only changes colours
    this.mountain(rock);
    this.throat(rock, still);
    this.green(still);
    this.stones(still, collide);
    const D = M(PEAK.x + Math.cos(DOOR.a) * DOOR.out, DOOR.y, PEAK.z + Math.sin(DOOR.a) * DOOR.out, 0, Math.PI / 2 - DOOR.a, 0);
    this.arch(still, D);
    this.shards(scene, collide);
    this.collar(scene);
    this.sources(scene, still);
    for (const [a, d, y, tall, wide] of [
      [0.3, 80, 26, 46, 8],
      [2.7, 82, 30, 52, 9],
      [-0.8, 84, 22, 40, 7],
      [-2.3, 84, 24, 56, 9],
      [3.3, 100, -22, 30, 7],
      [0.85, 100, -22, 34, 7],
    ])
      this.steam.push({ x: PEAK.x + Math.cos(a) * d, y, z: PEAK.z + Math.sin(a) * d, kind: 0, tall, wide });
    // the plug in the door: the same black stone that stops the vent in the tunnel, stood on its edge
    const at = new THREE.Vector3().setFromMatrixPosition(D),
      mat = patinaMaterial('obsidian', { envMapIntensity: 1.9 }, OBSIDIAN, null, 'prop'),
      slabs = new PropBatch(scene, slab(), mat, WEDGES, { shadow: true }),
      keys = new PropBatch(scene, keystone(), mat, 1, { shadow: true });
    this.door = { x: at.x, y: at.y, z: at.z, r: DOOR.r, blow: 1, fuse: Infinity, since: 9, plug: [], way: new THREE.Vector3(Math.cos(DOOR.a), 0, Math.sin(DOOR.a)) };
    for (let k = 0; k <= WEDGES; k++)
      this.door.plug.push({
        p: (k < WEDGES ? slabs : keys).add(),
        home: D.clone().multiply(M(0, 0, 0.8, Math.PI / 2)).multiply(M(0, 0, 0, 0, (k / WEDGES) * TAU, 0, DOOR.r + 0.6, 18, DOOR.r + 0.6)),
        v: new THREE.Vector3(),
        w: new THREE.Vector3(),
      });
    this.glow = new THREE.Mesh(
      new THREE.CircleGeometry(DOOR.r + 0.6, 40),
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `uniform float uTime; varying vec2 vP; ${GL_NOISE}
          void main(){ float n=fbm(vP*.22+vec2(0.,-uTime*.7)); gl_FragColor=vec4(mix(vec3(1.6,.28,.03),vec3(4.,2.,.6),smoothstep(.3,.7,n+.3-length(vP)*.02))*(.75+.25*sin(uTime*1.7)),1.); }`,
      }),
    );
    this.glow.applyMatrix4(D.clone().multiply(M(0, 0, -0.4)));
    scene.add(this.glow);
    this.flame = this.fire();
    scene.add(this.flame);
    this.air = new Vents(scene, [{ x: DRAFT.x, z: DRAFT.z, r: DRAFT.r, y0: 0, y1: DRAFT.top }], () => 0, [], [], { y: 2, top: DRAFT.top });
    this.mouth = this.air.list[0];
    this.set(true);
  }

  /* ---------------------------------------------------------------- the rock */
  private mountain(out: THREE.BufferGeometry[]) {
    const { rows } = this.peak,
      rng = seeded(5),
      b = new GeoBatch(rng, SURFACE.cliff.scale),
      soil: number[] = [],
      c = new THREE.Color(),
      rock = new THREE.Color(0x5a4c55),
      dark = new THREE.Color(0x332a31),
      warm = new THREE.Color(0x8a7068),
      pale = new THREE.Color(0x96806f),
      doorAt = _u.set(PEAK.x + Math.cos(DOOR.a) * DOOR.out, DOOR.y, PEAK.z + Math.sin(DOOR.a) * DOOR.out).clone(),
      mid = new THREE.Vector3(),
      lies = new Map<THREE.Vector3, number>(),
      // green takes to ledges, and hangs down the steep parts in streaks
      takes = (p: THREE.Vector3, up: number) => {
        const a = Math.atan2(p.z - PEAK.z, p.x - PEAK.x);
        return (
          smooth(-26, 4, p.y) * smooth(0.34, 0.62, fbm(Math.cos(a) * 34, Math.sin(a) * 34 + p.y * 0.045) * 0.62 + fbm(p.x * 0.06 + p.y * 0.05, p.z * 0.06 + 4) * 0.38 + up * 0.34 - 0.05)
        );
      },
      face = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => {
        mid.copy(p).add(q).add(r).multiplyScalar(1 / 3);
        if (mid.y < CFG.lavaY - 6 || mid.distanceTo(doorAt) < DOOR.r + 1.5) return;
        _n.crossVectors(_u.subVectors(q, p), _v.subVectors(r, p)).normalize();
        const y = mid.y,
          a = Math.atan2(mid.z - PEAK.z, mid.x - PEAK.x);
        c.copy(rock)
          .lerp(dark, smooth(0.25, 0.7, fbm(Math.cos(a) * 6 + y * 0.03, Math.sin(a) * 6 + y * 0.05)))
          .lerp(warm, smooth(0.55, 0.9, _n.y) * 0.55)
          .lerp(pale, smooth(-14, 22, y) * 0.8)
          .multiplyScalar(0.92 + rng() * 0.18);
        b.tri(p, q, r, c);
        for (const w of [p, q, r]) soil.push(takes(w, lies.get(w) ?? 0), smooth(0.35, 0.7, fbm(w.x * 0.22 + w.y * 0.13, w.z * 0.22 + w.y * 0.13)), 0);
      };
    // how level the ground lies at each corner, so that green thins out across a face and never stops at its edge
    rows.forEach((row, i) =>
      row.forEach((p, j) => {
        const [below, above] = [rows[Math.max(i - 1, 0)][j], rows[Math.min(i + 1, rows.length - 1)][j]],
          [left, right] = [row[(j + SIDES - 1) % SIDES], row[(j + 1) % SIDES]];
        lies.set(p, Math.max(_n.crossVectors(_u.subVectors(above, below), _v.subVectors(right, left)).normalize().y, 0));
      }),
    );
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < SIDES; j++) {
        const k = (j + 1) % SIDES;
        face(rows[i][j], rows[i + 1][j], rows[i][k]);
        face(rows[i][k], rows[i + 1][j], rows[i + 1][k]);
      }
    const g = b.build();
    g.setAttribute('aSoil', new THREE.Float32BufferAttribute(soil, 3));
    out.push(isleOf(g, -1));
  }
  /** The walls of the vent, rough only outward from where a ship is stopped, with four hoops of rune stones round it. */
  private throat(out: THREE.BufferGeometry[], still: Still) {
    const { line, wide, door, mouth } = this.peak,
      N = 40,
      rng = seeded(12),
      b = new GeoBatch(rng, SURFACE.cliff.scale),
      soil: number[] = [],
      rock = new THREE.Color(0x6b5058),
      dark = new THREE.Color(0x33262f),
      c = new THREE.Color(),
      t = new THREE.Vector3(),
      // carried along the line without turning, so the walls never twist
      side = new THREE.Vector3(1, 0, 0),
      up = new THREE.Vector3(),
      frames: THREE.Matrix4[] = [],
      rings: THREE.Vector3[][] = [];
    for (let i = 0; i < line.length; i++) {
      this.peak.way(i, t);
      side.addScaledVector(t, -side.dot(t)).normalize();
      up.crossVectors(t, side);
      frames.push(new THREE.Matrix4().makeBasis(side, up, t).setPosition(line[i]));
      if (i < door || i > mouth || ((i - door) % 2 && i !== mouth)) continue;
      const m = frames[i];
      rings.push(
        Array.from({ length: N }, (_, j) => {
          const a = (j / N) * TAU,
            shelf = Math.floor(i / 6) % 2 ? 0.7 : 0,
            r = wide[i] + 0.25 + shelf + (i > mouth - 24 ? 0 : fbm(Math.cos(a) * 2.4 + i * 0.11, Math.sin(a) * 2.4 + i * 0.07) * 3.4) * smooth(door, door + 8, i) + hash2(j, i) * 0.7;
          return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0).applyMatrix4(m);
        }),
      );
    }
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < N; j++) {
        const k = (j + 1) % N,
          [p, q, r, s] = [rings[i][j], rings[i][k], rings[i + 1][j], rings[i + 1][k]];
        c.copy(rock).lerp(dark, hash2(i, j) * 0.7);
        b.tri(p, r, q, c);
        b.tri(q, r, s, c);
        for (let n = 0; n < 6; n++) soil.push(0, 0, 1);
      }
    const g = b.build();
    g.setAttribute('aSoil', new THREE.Float32BufferAttribute(soil, 3));
    out.push(isleOf(g, -1));

    const s = new GeoBatch(seeded(18), SURFACE.stone.scale),
      l = new GeoBatch(seeded(19));
    s.patina = true;
    l.lit = false;
    for (const [q, f] of [0.24, 0.46, 0.68, 0.88].entries()) {
      const i = Math.round(lerp(door, mouth, f));
      for (let j = 0; j < 20; j++) {
        const c = THROAT[q][19 - j];
        if (c === ' ') continue; // some have fallen
        const a = ((j + 0.5) / 20) * TAU,
          r = wide[i] + 0.9,
          big = j % 5 === 0,
          // x is out from the middle, y along the vent and z round it
          at = frames[i].clone().multiply(M(Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, a)).multiply(M(0, 0, 0, Math.PI / 2)),
          round = ((TAU * r) / 20) * 0.94,
          low = -(big ? 1.86 : 1.16),
          size = 0.58;
        s.add(box(2.6, big ? 3.6 : 2.2, round), at, [0xcdb394, 0xb9a083, 0xd9bf9c][j % 3], { rough: 0.2 });
        if (big) s.add(box(2.9, 0.5, round * 1.04), at.clone().multiply(M(0, 1.1, 0)), 0xe0a356, { gold: 1 });
        // on the inside of the hoop, and on the side of it that is seen on the way up
        carved(l, c, at.clone().multiply(M(-1.36, big ? -0.3 : 0, 0, 0, -Math.PI / 2, 0, size, size, 1)), 0xffffff, 0.3);
        carved(l, c, at.clone().multiply(_under.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0)).setPosition(0, low, 0)).multiply(M(0, 0, 0, 0, 0, 0, size, size, 1)), 0xffffff, 0.3);
      }
    }
    still.ruin.push(loose(s));
    still.glyph.push(loose(l));
  }
  /** Bushes and cypresses on the upper walls, wherever there is a ledge to stand on. */
  private green(still: Still) {
    const { rows, rim } = this.peak,
      b = new Leaves(),
      rng = seeded(15),
      kept: THREE.Vector3[] = [];
    for (let q = 0; q < 6000 && kept.length < 150; q++) {
      const i = Math.floor(rim * 0.8 + rng() * (rows.length - 4 - rim * 0.8)),
        j = Math.floor(rng() * SIDES),
        p = rows[i][j],
        a = (j / SIDES) * TAU;
      if (p.y < -14 || gap(a) > 0.3 || flowing(a, p.y) > 0.05 || CHARGES.some(([x, z]) => len(p.x - x, p.z - z) < 10)) continue;
      _n.crossVectors(_u.subVectors(rows[i + 1][j], p), _v.subVectors(rows[i][(j + 1) % SIDES], p)).normalize();
      const level = Math.abs(_n.y),
        bush = kept.length % 3 !== 0;
      if (level < (bush ? 0.6 : 0.55) || kept.some(k => k.distanceTo(p) < (bush ? 3.2 : 5))) continue;
      kept.push(p);
      const tint = [0x5a8a4c, 0x6a9650, 0x4c7c4c, 0x86994c][(rng() * 4) | 0];
      if (bush) {
        const w = 1.3 + rng() * 1.9;
        for (let k = 0; k < 2; k++) b.bush(p.x + (rng() - 0.5) * w * 1.8, p.y - w * 0.15, p.z + (rng() - 0.5) * w * 1.8, w * (1 - k * 0.25), tint, rng);
      } else b.cypress(p.x, p.y - 0.4, p.z, 6 + rng() * 6, tint, rng);
    }
    // tufts along the crest, where the rock would otherwise end in straight lines against the sky
    const tint = new THREE.Color(),
      up = new THREE.Vector3(),
      side = new THREE.Vector3();
    for (let i = rim - 2; i <= rim + 2; i++)
      for (let j = 0; j < SIDES; j++) {
        const [p, q] = [rows[i][j], rows[i][(j + 1) % SIDES]],
          a = (j / SIDES) * TAU;
        if (p.y < -10 || flowing(a, p.y) > 0.05 || rng() < 0.3) continue;
        const t = rng();
        side.subVectors(q, p).multiplyScalar(0.36 + rng() * 0.2);
        up.set((rng() - 0.5) * 0.8, 1.1 + rng() * 1.1, (rng() - 0.5) * 0.8);
        tint.setHex([0x5c7a34, 0x718a3c, 0x46682f, 0x8f9444][(rng() * 4) | 0]);
        b.card('grass', new THREE.Vector3().lerpVectors(p, q, t).setY(lerp(p.y, q.y, t) - 0.25), up.clone(), side.clone(), _n.set(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(), tint, 0.55);
      }
    still.leaf.push(isleOf(b.build(), -1));
  }
  /** The ring of great stones on the rim. The six nearest the way in carry the flags, the others runes. */
  private stones(still: Still, collide: (x: number, z: number, r: number, top: number, low: number) => void) {
    const s = new GeoBatch(seeded(8), SURFACE.stone.scale),
      g = new GeoBatch(seeded(9)),
      up: { at: THREE.Matrix4; h: number; a: number; broken: boolean }[] = [];
    s.patina = true;
    g.lit = false;
    const wide = (y: number, h: number) => lerp(5, 3.3, (y + h / 2) / h) * 0.72;
    for (let k = 0; k < STONES; k++) {
      const a = ((k + 0.5) / STONES) * TAU;
      if (gap(a) > 0.02) continue;
      const broken = [0, 9, 12].includes(k),
        h = broken ? 17 : 38 + hash2(k, 4) * 8,
        foot = Math.min(rimAt(a - 0.03), rimAt(a), rimAt(a + 0.03)) - 7,
        x = PEAK.x + Math.cos(a) * RING,
        z = PEAK.z + Math.sin(a) * RING,
        at = M(x, foot + h / 2, z, 0, -a + Math.PI / 2, 0).multiply(M(0, 0, 0, broken ? 0.12 : 0.03, 0, (hash2(k, 7) - 0.5) * 0.12));
      s.add(cyl(3.3, 5, h, 4), at.clone().multiply(M(0, 0, 0, 0, Math.PI / 4)), 0xcab498, { rough: 0.5, moss: 0.3 });
      if (!broken) {
        s.add(cyl(0.05, 3.35, 4.2, 4), at.clone().multiply(M(0, h / 2 + 2.1, 0, 0, Math.PI / 4)), 0xe0a356, { gold: 1 });
        s.add(box(5.6, 1.1, 5.6), at.clone().multiply(M(0, h * 0.28, 0)), 0xe0a356, { gold: 1 });
      }
      collide(x, z, 3.6, foot + h + (broken ? 0 : 3), foot);
      up.push({ at, h, a, broken });
    }
    const south = (a: number) => Math.abs(wrapAngle(a - Math.PI / 2)),
      near = up
        .filter(q => !q.broken)
        .sort((p, q) => south(p.a) - south(q.a))
        .slice(0, 6)
        .sort((p, q) => q.a - p.a);
    let told = -1,
      stumps = -1;
    for (const q of up) {
      const ship = near.indexOf(q),
        turn = south(q.a) > Math.PI / 4 ? Math.PI / 2 : 0; // a flag hangs on the faces that look most nearly south, to where you come home to
      if (ship < 0) q.broken ? stumps++ : told++;
      for (const f of [-1, 1]) {
        if (ship >= 0) {
          const y = q.h * 0.24,
            at = q.at.clone().multiply(M(0, 0, 0, 0, turn + (f > 0 ? 0 : Math.PI))).multiply(M(0, y, wide(y, q.h) + 0.75));
          this.staffs.push({ at, ship });
          s.add(box(6.4, 0.55, 0.55), at.clone().multiply(M(0, 0.1, 0.1)), 0xe0a356, { gold: 1 });
          continue;
        }
        const say = q.broken ? STUMPS[stumps % STUMPS.length] : RIM[told % RIM.length],
          y = -q.h * 0.32 + (q.broken ? 0.5 : 2) * 4.6;
        inscribe(g, say[f > 0 ? 0 : 1], q.at.clone().multiply(M(0, 0, 0, 0, f > 0 ? 0 : Math.PI)).multiply(M(0, y, wide(y, q.h) + 0.35, -Math.atan((1.7 * 0.72) / q.h))), { size: 1.35, down: true, deep: 0.5 });
      }
    }
    still.ruin.push(loose(s));
    still.glyph.push(loose(g));
  }
  /** The ring of cut stone round the door. */
  private arch(still: Still, D: THREE.Matrix4) {
    const s = new GeoBatch(seeded(8), SURFACE.stone.scale),
      g = new GeoBatch(seeded(9)),
      R = DOOR.r + 2.6,
      n = 26,
      line = over(DEN, n);
    s.patina = true;
    g.lit = false;
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU,
        big = i % 13 === 6 || i % 13 === 0,
        put = (r: number, out: number) => D.clone().multiply(M(Math.cos(a) * r, Math.sin(a) * r, out, 0, 0, a - Math.PI / 2)),
        long = (TAU * R) / n;
      s.add(box(long * 0.95, big ? 7.5 : 5.4, big ? 12 : 9), put(R, 2.5), [0xcdb394, 0xb9a083, 0xd9bf9c][i % 3], { rough: 0.35 });
      if (big) s.add(box(long * 1.02, 1.1, 12.4), put(R + 2.4, 2.5), 0xe0a356, { gold: 1 });
      const face = big ? 8.6 : 7.1;
      carved(g, line[(45 - i) % n], put(R - 0.2, face).multiply(M(0, 0, 0, 0, 0, 0, 1.25, 1.25, 1)), 0xffffff, 0.4);
    }
    still.ruin.push(loose(s));
    still.glyph.push(loose(g));
  }
  /** Pieces of the peak, still hanging in the air between the crater and the islands they were part of. */
  private shards(scene: THREE.Scene, collide: (x: number, z: number, r: number, top: number, low: number) => Collider) {
    const rng = seeded(77),
      list: { m: THREE.Matrix4; tint: THREE.Color }[] = [],
      Y = new THREE.Vector3(0, 1, 0),
      q = new THREE.Quaternion(),
      porch = new THREE.Vector3(PORCH.x, PORCH.y, PORCH.z),
      put = (p: THREE.Vector3, size: number, out: THREE.Vector3) => {
        if ((Math.abs(p.x) < 34 && p.z > 0 && p.y < 72) || (Math.abs(p.x) < 26 && p.z < -30 && p.y < 60)) return; // the ways in stay clear
        if (len(p.x - DRAFT.x, p.z - DRAFT.z) < DRAFT.r + 10 + size) return; // and the way up
        // nor where there is something to fight: they hid it, and what it fires
        for (const [x, z, , , under, fly] of CRYSTALS) if (fly === undefined && under > 0 && len(p.x - x, p.z - z) < 58 + size && Math.abs(p.y - (under > 150 ? 150 : 30)) < 60) return;
        for (const [x, z, under] of TURRETS) if (under > 0 && len(p.x - x, p.z - z) < 44 + size && Math.abs(p.y - (under > 150 ? 150 : 30)) < 60) return;
        // nor on the way from one ring to the next
        for (const [i, j] of SPANS) {
          const [ax, az, , ay] = ISLANDS[i],
            [bx, bz, , by] = ISLANDS[j],
            t = clamp(((p.x - ax) * (bx - ax) + (p.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
          if (len(p.x - lerp(ax, bx, t), p.z - lerp(az, bz, t)) < 15 + size && Math.abs(p.y - lerp(ay, by, t) - 8) < 30) return;
        }
        for (const lap of LAPS)
          for (const [i, j] of legsOf(lap)) {
            const [ax, ay, az] = onLap(lap, i),
              [bx, by, bz] = onLap(lap, j),
              way = _u.set(bx - ax, by - ay, bz - az),
              t = clamp(_v.set(p.x - ax, p.y - ay, p.z - az).dot(way) / way.lengthSq(), 0, 1);
            if (_v.addScaledVector(way, -t).length() < 17 + size) return;
          }
        for (const { isle, size: big } of PORTALS) {
          // nor does anything hang between where you come home to and a portal, or behind it
          const I = ISLANDS[isle],
            to = _u.set(I[0], I[3] + I[4] + 13.5 * big, I[1]).sub(porch),
            t = clamp(_v.copy(p).sub(porch).dot(to) / to.lengthSq(), 0, 1.25);
          if (_v.copy(porch).addScaledVector(to, t).distanceTo(p) < 20 * big + size) return;
        }
        for (const [x, z, R, base, , depth] of ISLANDS) if (base > -20 && len(p.x - x, p.z - z) < R + size && p.y > base - depth - size && p.y < base + 34) return;
        // one that would hang in the ships' island is dealt all the same, or the rest would move
        const clash = len(p.x - FLEET.x, p.z - FLEET.z) < FLEET.R * 1.1 + size && p.y > -8 - size && p.y < 80;
        if (size > 1.5 && !clash) {
          const c = collide(p.x, p.z, size * 0.85, p.y + size, p.y - size); // the big ones stop a ship
          this.loose.hits.push({ c, top: c.top });
        }
        q.setFromUnitVectors(Y, _u.copy(out).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(Y, rng() * TAU));
        const rock = { m: new THREE.Matrix4().compose(p, q, _v.set(size, size * (1.1 + rng() * 0.7), size)), tint: new THREE.Color([0x8a6a68, 0x6d5563, 0x9c7768, 0x5a4658][(rng() * 4) | 0]) };
        if (!clash) list.push(rock);
      };
    ISLANDS.forEach(([x, z, , base, , depth, kind], i) => {
      if (!i || kind === 'shelf' || GONE.includes(i)) return;
      const from = new THREE.Vector3(PEAK.x + (x - PEAK.x) * 0.12, 22, PEAK.z + (z - PEAK.z) * 0.12),
        way = new THREE.Vector3(x, base - depth * 0.45, z).sub(from);
      for (let k = 0; k < (kind === 'sky' ? 8 : 7); k++) {
        const t = 0.32 + 0.52 * ((k + rng()) / 8),
          size = lerp(0.9, 4.4, t ** 2.2) * (0.6 + rng() * 0.8),
          p = from.clone().addScaledVector(way, t);
        p.y += Math.sin(t * Math.PI) * way.length() * 0.1;
        for (const [axis, wide] of [['x', 20], ['y', 13], ['z', 20]] as const) p[axis] += (rng() - 0.5) * wide * t;
        put(p, size, way);
      }
    });
    for (let k = 0; k < 70; k++) {
      const a = rng() * TAU,
        d = 95 + rng() ** 0.8 * 170,
        p = new THREE.Vector3(PEAK.x + Math.cos(a) * d, 20 + (d - 95) * (0.15 + rng() * 0.75) + rng() * 20, PEAK.z + Math.sin(a) * d);
      put(p, 0.5 + rng() ** 3 * 2.6, p.clone().setX(p.x - PEAK.x).setZ(p.z - PEAK.z));
    }
    const b = new GeoBatch(seeded(3), SURFACE.cliff.scale * 6);
    b.add(boulder(11, 9, 2), M(0, 0, 0, 0, 0, 0, 1.05, 1.15, 1.05), 0xffffff, { sharp: 34 });
    const mat = patinaMaterial('cliff', {}, { dirt: 0.5, bare: true, tone: [0.62, 1.3], grain: { of: 'rock', span: 17, deep: 1.5 } }, sh => {
        lit(sh, '', '{ float under=smoothstep(.35,-.3,patN.y); if(under>.01){ float k=crackle(vPatW,patEdge,.21); totalEmissiveRadiance+=vec3(3.,.8,.12)*k*k*under; } }');
        sh.uniforms.uPatHereRect = { value: new THREE.Vector4() }; // out in the open: no island's light
      }, 'shard'),
      all = new THREE.InstancedMesh(b.build(), mat, list.length);
    list.forEach(({ m, tint }, i) => {
      all.setMatrixAt(i, m);
      all.setColorAt(i, tint);
    });
    all.receiveShadow = true;
    this.loose.seen.push(...patches(all, (x, y, z) => Math.floor(Math.atan2(z - PEAK.z, x - PEAK.x) / (TAU / 6)) + (y > 70 ? 100 : 0), 0));
    scene.add(...this.loose.seen);
  }
  /** What each flow comes out of: a well on the level ground in the breaks, and a hole in the rock on the steep parts. */
  private sources(scene: THREE.Scene, still: Still) {
    const { peak } = this,
      ground = (x: number, z: number) => peak.height(x, z);
    lavaSprings(
      scene,
      still,
      FLOWS.flatMap(([, wide, , from], k) => {
        if (!from) return [];
        const a = flowAt(k, PEAK.floor),
          d = from - 3.2;
        return [pool(PEAK.x + Math.cos(a) * d, PEAK.z + Math.sin(a) * d, 1.2 + wide * 18, a, ground)];
      }),
      FLOWS.flatMap(([, wide, top, from], k) => {
        if (from) return [];
        const a = flowAt(k, top),
          r = peak.foot(PEAK.x + Math.cos(a), PEAK.z + Math.sin(a), top);
        return [{ at: new THREE.Vector3(PEAK.x + Math.cos(a) * (r + 0.4), top, PEAK.z + Math.sin(a) * (r + 0.4)), a, r: wide * 60 }];
      }),
      FIRE,
    );
  }
  /** Cloud heaped against the mountain where it comes through, and hanging round it under the layer. */
  private collar(scene: THREE.Scene) {
    const rng = seeded(31),
      list: THREE.Matrix4[] = [],
      ring = (n: number, from: number, y: number, small: number, big: number) => {
        for (let k = 0; k < n; k++) {
          const a = (k / n) * TAU + rng() * 0.06,
            wet = Math.max(...FLOWS.map((_, i) => smooth(0.12, 0.05, Math.abs(wrapAngle(a - flowAt(i, -30)))))),
            s = (small + rng() * big) * (1 - wet * 0.6),
            d = Math.max(from, this.peak.foot(PEAK.x + Math.cos(a), PEAK.z + Math.sin(a), y) - 3) + s * 0.45 + rng() * 9;
          list.push(M(PEAK.x + Math.cos(a) * d, y - rng() * 4 + s * 0.12, PEAK.z + Math.sin(a) * d, 0, rng() * 6, 0, s, s * 0.55, s));
        }
      };
    ring(52, 116, -33, 7, 11);
    ring(34, 112, -40, 10, 9);
    const all = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), billowMaterial(), list.length);
    list.forEach((m, i) => all.setMatrixAt(i, m));
    all.receiveShadow = true;
    all.renderOrder = 5;
    scene.add(...patches(all, (x, y, z) => Math.floor(Math.atan2(z - PEAK.z, x - PEAK.x) / (TAU / 6)) + (y < -38 ? 100 : 0), 4));
  }
  /** The fire that runs up the vent: threads along its walls, which say which way it carries you. */
  private fire() {
    const { line, wide, door, mouth } = this.peak,
      N = 20,
      pos: number[] = [],
      at: number[] = [],
      ix: number[] = [],
      side = new THREE.Vector3(1, 0, 0),
      up = new THREE.Vector3(),
      t = new THREE.Vector3(),
      n = mouth - door;
    for (let i = 0; i <= n; i++) {
      this.peak.way(i + door, t);
      side.addScaledVector(t, -side.dot(t)).normalize();
      up.crossVectors(t, side);
      for (let j = 0; j <= N; j++) {
        const a = (j / N) * TAU,
          r = wide[i + door] * 0.82,
          p = _v.copy(line[i + door]).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
        pos.push(p.x, p.y, p.z);
        at.push(j / N, i * 2, i / n);
        if (i && j) {
          const q = i * (N + 1) + j;
          ix.push(q, q - 1, q - N - 1, q - 1, q - N - 2, q - N - 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(ix);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: 'attribute vec3 aAt; varying vec3 vA; varying float vD; void main(){ vA=aAt; vec4 p=modelViewMatrix*vec4(position,1.); vD=length(p.xyz); gl_Position=projectionMatrix*p; }',
        fragmentShader: `
          uniform float uTime,uBlow;
          varying vec3 vA;
          varying float vD;
          ${GL_NOISE}
          void main(){
            if(vA.z>uBlow*1.05) discard;
            float k=0.;
            for(int i=0;i<2;i++){
              float f=float(i), m=i==0?3.:5., s=vA.x*m+vA.y*(i==0?.014:.024)-uTime*(.5+f*.2)+f*.3;
              float r=h21(vec2(mod(floor(s),m),f*7.+3.)), run=fract(vA.y*(.008+r*.004)-uTime*(.9+r*.4)+r*9.);
              k+=smoothstep(.045+.10*run,0.,abs(fract(s)-.5))*run*run*smoothstep(1.,.88,run);
            }
            float front=smoothstep(.12,0.,uBlow*1.05-vA.z)*step(uBlow,.999);
            vec3 c=mix(vec3(3.,1.2,.25),vec3(.5,1.7,1.6),smoothstep(.55,1.,vA.z));
            gl_FragColor=vec4((c*k*.8+vec3(3.4,1.5,.3)*front)*smoothstep(3.,14.,vD),1.);
          }
        `,
      }),
    );
    m.renderOrder = 2;
    return m;
  }

  /* ---------------------------------------------------------------- what it is doing */
  /** Clears the hanging rocks away, or puts them back. Home is for looking round in, and there they only fill the sky. */
  thin(on: boolean) {
    for (const m of this.loose.seen) m.visible = !on;
    for (const { c, top } of this.loose.hits) c.top = on ? -1e4 : top;
  }
  /** Lets go of them: each falls away into the clouds when its turn comes. A ship can't hit them from the first moment on. */
  drop(): Turn[] {
    for (const { c } of this.loose.hits) c.top = -1e4;
    return this.loose.seen.flatMap(m => {
      const from = m.instanceMatrix.array.slice();
      let left = m.count;
      return Array.from({ length: m.count }, (_, i): Turn => {
        const at = i * 16,
          to = m.instanceMatrix.array,
          turn = rand(-1.4, 1.4),
          own = _w.fromArray(from, at).clone();
        return {
          x: from[at + 12],
          z: from[at + 14],
          long: rand(1.8, 2.8),
          go(k) {
            m.frustumCulled = false; // they leave the patch that is looked for
            if (k < 1) {
              const fall = Math.max(0, k * 1.12 - 0.12), // it hangs on for a moment
                small = Math.max(0.001, 1 - smooth(0.72, 1, k));
              _x.makeRotationX(turn * fall * 2).multiply(_y.makeScale(small, small, small));
              _x.premultiply(_y.copy(own).setPosition(0, 0, 0)).setPosition(from[at + 12], from[at + 13] - 150 * fall * fall, from[at + 14]);
              _x.toArray(to, at);
            } else {
              to.fill(0, at, at + 16);
              if (!--left) {
                // all of them are down: they are put back where they hung, out of sight, for the next run
                to.set(from);
                m.visible = false;
                m.frustumCulled = true;
              }
            }
            m.instanceMatrix.needsUpdate = true;
          },
        };
      });
    });
  }
  /** Stops it, or opens it all the way, at once. `top`: how high its air rises. */
  set(open: boolean, top: number = DRAFT.top) {
    const d = this.door;
    this.strain = this.rode = this.fed = 0;
    this.busy = !open;
    d.blow = open ? 1 : 0;
    d.fuse = Infinity;
    d.since = 9;
    for (const s of d.plug) {
      s.p.visible = !open;
      s.home.decompose(s.p.position, s.p.quaternion, s.p.scale);
    }
    this.air.set(open);
    this.wake = open ? 1 : 0;
    this.top = top;
    this.send();
  }
  /** The Dragon is on its way out: the door goes. */
  release() {
    const d = this.door;
    if (!d.blow) d.fuse = 0;
  }
  feed() {
    this.fed = Math.min(1, this.fed + 0.3);
  }
  /** What the vent does to a ship at a point, in metres a second: along the way up, and gently toward the middle of it. Just outside the
      door it draws a ship in. */
  stream(p: THREE.Vector3, out: THREE.Vector3) {
    const { peak } = this;
    out.set(0, 0, 0);
    if (this.door.blow < 0.35 || p.y > 0 || p.y < CFG.lavaY || !peak.has(p.x, p.y, p.z)) return out;
    const i = peak.along(p.x, p.y, p.z),
      out1 = i < peak.door,
      off = peak.off(i, p.x, p.y, p.z);
    if (off > peak.wide[i] + (out1 ? 3 : 4) || (!i && p.distanceTo(peak.line[0]) > 24)) return out;
    return out
      .copy(peak.line[Math.min(i + 6, peak.line.length - 1)])
      .sub(p)
      .setLength(CARRY * (out1 ? smooth(0, peak.door, i) * 0.6 + 0.15 : 1) * smooth(0, -5, p.y));
  }
  /** Keeps a ship inside the vent, after each step has moved it. As in the lava tunnel, a wall never stops it: what was speed into the
      rock becomes speed along it. The view is eased round to look along the way, up or down, while the player leaves it alone. `i`: which point of
      the line it is at. Returns the height of the rock under it. */
  hold(k: PlayerSkiff, i: number, rest: boolean, dt: number) {
    const { peak } = this,
      p = k.pos,
      v = k.vel,
      t = peak.way(i, _u),
      c = peak.line[i],
      W = peak.wide[i] - HULL,
      open = this.door.blow > 0.35;
    let s = _n.subVectors(p, c).dot(t),
      go = v.dot(t);
    const n = _n.addScaledVector(t, -s), // out from the middle
      off = n.length() || 0.01,
      pace = v.length();
    n.multiplyScalar(1 / off);
    v.addScaledVector(t, -go); // what is left goes across
    if (open) v.multiplyScalar(Math.exp(-(rest ? 5 : 1.6) * dt)); // the way bends, and the vent takes a ship round with it
    v.addScaledVector(n, -smooth(0.6, 1, off / W) * 30 * dt); // a cushion of air a few metres deep, as over the ground
    let on = smooth(0.7, 1, off / W) * 0.5;
    if (off > W) {
      p.copy(c).addScaledVector(t, s).addScaledVector(n, W);
      const into = v.dot(n);
      if (into > 0) v.addScaledVector(n, -into);
      if (Math.abs(go) > 6) go = Math.sign(go) * Math.max(Math.abs(go), Math.sqrt(Math.max(0, pace * pace * (1 - 0.35 * dt) - v.lengthSq())));
      on = 1;
    }
    if (go > RUSH) go = lerp(RUSH, go, Math.exp(-4 * dt));
    if (!open && i < peak.door + 6 && go < 0) {
      s = 0;
      go = 0; // the door is stopped
    }
    v.addScaledVector(t, go);
    if (open && go > 10) this.rode = 2.2;
    if (i > lerp(peak.door, peak.line.length - 1, 0.8)) this.deep = true;
    else if (i < peak.door + 8) {
      if (this.deep && go < 0) this.onDive();
      this.deep = false;
    }
    const to = k.diving ? -1 : 1;
    if (go * to > 10) {
      const ahead = peak.way(clamp(i + 7 * to, 0, peak.line.length - 1), _v).multiplyScalar(to),
        flat = len(ahead.x, ahead.z),
        look = open ? 1 : on;
      this.nod += clamp((Math.asin(clamp(ahead.y, -1, 1)) * 0.94 - k.nose) * 3.6, -2.4, 2.4) * look * dt;
      const turn = wrapAngle(Math.atan2(-ahead.x, -ahead.z) - k.yaw);
      if (flat > 0.35 && (k.diving || Math.abs(turn) < 1.7)) this.bend += clamp(turn * 2.2, -1.4, 1.4) * look * flat * dt;
    }
    return c.y - peak.wide[i];
  }
  private send() {
    const open = this.door.blow > 0;
    this.peak.shut = !open;
    this.u.uBlow.value = this.door.blow;
    this.flame.visible = open;
    this.glow.visible = this.door.blow < 0.3;
    this.air.cap(this.top);
    FIRE.value = this.wake;
  }
  /** `push`: whether the Dragon is loose and the door is about to go. `ship`: flying slabs shrink away from it. `lid`: how high the air may rise. */
  update(dt: number, push: boolean, ship: THREE.Vector3, lid: number) {
    this.air.update(dt, false, ship);
    if (this.top !== lid) {
      this.top += clamp(lid - this.top, -dt * 90, dt * 90);
      this.air.cap(this.top);
    }
    if (this.fed > 0) {
      this.fed = Math.max(0, this.fed - dt / 4.5);
      const k = smooth(0, 0.8, this.fed);
      FIRE.value = this.wake + k * 0.9;
      this.air.cap(this.top + k * 64);
    }
    if (!this.busy) return;
    const d = this.door;
    this.strain = clamp(this.strain + (push ? dt / 1.6 : -dt), 0, 1);
    if ((d.fuse -= dt) <= 0) {
      d.fuse = Infinity;
      d.since = 0;
      d.blow = 0.001;
      d.plug.forEach((s, k) => {
        // outward, and away from the middle of the door
        _u.setFromMatrixPosition(s.home);
        const a = (k / WEDGES) * TAU,
          flat = k < WEDGES ? rand(30, 42) : 0;
        s.v.copy(d.way!).multiplyScalar(rand(34, 52));
        s.v.x += -d.way!.z * Math.cos(a) * flat;
        s.v.z += d.way!.x * Math.cos(a) * flat;
        s.v.y += (k < WEDGES ? 16 : 44) + Math.sin(a) * flat; // out of the way of what comes in
        s.w.set(rand(-3, 3), rand(-2, 2), rand(-3, 3));
      });
      this.onBlow(d);
    }
    if (!d.blow) {
      const beat = 0.5 + 0.5 * Math.sin(TIME.value * (1.7 + this.strain * 7));
      d.plug.forEach((s, k) => {
        const q = beat * beat * (0.15 + this.strain * 0.7) + rand(0.2) * this.strain;
        s.p.position.setFromMatrixPosition(s.home).addScaledVector(d.way!, q * (0.6 + 0.4 * Math.sin(k * 2.4 + TIME.value)));
      });
      this.wake = this.strain * 0.5;
    } else {
      this.wake = Math.min(1, this.wake + dt);
      d.blow = Math.min(1, d.blow + dt / CLIMB);
      if (d.blow === 1 && !this.mouth.blow) {
        // the fire has reached the crater
        this.air.release(ship);
        this.mouth.fuse = 0;
        this.air.update(0, false, ship);
        this.onBlow(this.mouth);
      }
      d.since += dt;
      for (const s of d.plug) {
        s.v.y -= 34 * dt;
        s.p.position.addScaledVector(s.v, dt);
        s.p.rotateX(s.w.x * dt).rotateZ(s.w.z * dt);
        s.p.scale.set(d.r, 18, d.r).multiplyScalar(Math.max(smooth(8, 26, s.p.position.distanceTo(ship)) * smooth(4, 2, d.since), 0.01));
        if (s.p.position.y < CFG.lavaY - 6 || d.since > 4) s.p.visible = false;
      }
      if (d.since > 4) {
        d.since = 9;
        this.busy = false;
      }
    }
    this.send();
  }
}
