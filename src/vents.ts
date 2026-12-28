/* SKYHENGE GUARDIANS / vents.ts
   Volcanic vents: five stone chimneys round the volcano, the one in the lava tunnel, and what comes up out of the crater. While the
   clouds are sealed each chimney is stopped with a carved plug that strains over the fire below. volcano.ts stops the door at the
   mountain's foot with the same slabs. */
import * as THREE from 'three';
import { CFG, TAU, clamp, hash2, len, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { OBSIDIAN, patinaMaterial } from './patina';
import { ECL, GL_FRAY, GL_FRAY_SHAPE, GL_NOISE, SURFACE, TIME } from './textures';
import { GeoBatch, M, PropBatch, box, cyl, weld } from './world';
import type { Prop } from './world';
import type { Draft, Part } from './types';

/** How far the chimney stands over the ground in its middle, or over the lava, and how far its foot runs out past the mouth. */
const TALL = 10,
  FOOT = 9,
  LIP = 1.9, // width of the stone collar
  DOME = 3, // how far the plug bulges out of the mouth
  EMBERS = 46;
export const WEDGES = 6;

export interface Vent {
  readonly x: number;
  readonly z: number;
  /** Radius of the mouth, and its height. */
  readonly r: number;
  readonly y: number;
  /** 0 plugged, 1 blowing all the way up to the clouds. */
  blow: number;
  /** Seconds until the plug goes. Infinity while it holds. */
  fuse: number;
  /** Seconds since the plug went. */
  since: number;
  /** Which way it blows, if not up. */
  readonly way?: THREE.Vector3;
  readonly plug: { p: Prop; home: THREE.Matrix4; v: THREE.Vector3; w: THREE.Vector3 }[];
}

/** One slab of the plug: a sixth of a dome with a hole in the middle for the keystone, for a mouth one metre wide. Its own
    origin is the middle of the dome, so all six are the same shape turned round. */
export const slab = () => {
  const b = new GeoBatch(seeded(61), SURFACE.obsidian.scale);
  b.patina = true;
  const half = Math.PI / WEDGES,
    c = new THREE.Color(),
    at = (q: number, a: number, under: number) => {
      const gap = 0.05, // the crack between two slabs is as wide at the rim as in the middle
        t = a * (half - Math.asin(gap / q)),
        chip = q > 0.9 ? (hash2(Math.round(a * 7) + 4, 5) - 0.5) * 0.07 : 0,
        R = q + chip;
      return new THREE.Vector3(Math.cos(t) * R, (DOME / 12) * (1 - q * q) - under + (hash2(q * 40, a * 9 + 20) - 0.5) * 0.02, Math.sin(t) * R);
    },
    Q = [0.27, 0.52, 0.58, 0.68, 0.74, 1.02],
    A = [-1, -0.34, 0.34, 1],
    quad = (p: THREE.Vector3[], hex: number, gold = 0) => {
      c.setHex(hex);
      b.tri(p[0], p[1], p[2], c, gold);
      b.tri(p[0], p[2], p[3], c, gold);
    };
  for (let i = 0; i < Q.length - 1; i++)
    for (let j = 0; j < A.length - 1; j++) {
      const band = i === 2, // a raised band of gold runs right round the seal
        up = band ? -0.022 : 0,
        P = [at(Q[i], A[j], up), at(Q[i], A[j + 1], up), at(Q[i + 1], A[j + 1], up), at(Q[i + 1], A[j], up)];
      quad(P, band ? 0xe0a356 : [0x3a2f4c, 0x453858, 0x33294a][(i + j) % 3], band ? 1 : 0);
    }
  const T = 0.16;
  for (const [j, s] of [[0, 1], [3, -1]] as const)
    for (let i = 0; i < Q.length - 1; i++) {
      const P = [at(Q[i], A[j], 0), at(Q[i + 1], A[j], 0), at(Q[i + 1], A[j], T), at(Q[i], A[j], T)];
      quad(s > 0 ? P : P.reverse(), 0x2a2038);
    }
  for (let j = 0; j < A.length - 1; j++) {
    quad([at(1.02, A[j], 0), at(1.02, A[j + 1], 0), at(1.02, A[j + 1], T), at(1.02, A[j], T)], 0x2a2038);
    quad([at(0.27, A[j + 1], 0), at(0.27, A[j], 0), at(0.27, A[j], T), at(0.27, A[j + 1], T)], 0x2a2038);
  }
  return carveGeometry(b.build(), 0.025);
};
/** The keystone: a six-sided boss with a gold spike. */
export const keystone = () => {
  const b = new GeoBatch(seeded(62), SURFACE.obsidian.scale);
  b.patina = true;
  b.add(cyl(0.2, 0.245, 0.2, 6), M(0, DOME / 12 - 0.02, 0, 0, Math.PI / 6), 0x3f3354);
  b.add(cyl(0.15, 0.19, 0.045, 6), M(0, DOME / 12 + 0.1, 0, 0, Math.PI / 6), 0xe0a356, { gold: 1 });
  b.add(cyl(0.01, 0.1, 0.17, 6), M(0, DOME / 12 + 0.2, 0), 0x3f3354);
  return carveGeometry(b.build(), 0.025);
};

/** How far over the height it lifts a ship to the last wisps of a column of air are seen, for one so tall. */
export const wisps = (tall: number) => clamp(tall * 0.2, 5, 34);

/** What is left when rising air comes apart: sparks that drift outward off the top of it, flicker, and go out one by one. */
export class Fizz {
  private readonly span: THREE.InstancedBufferAttribute;
  constructor(
    scene: THREE.Scene,
    at: readonly { x: number; z: number; r: number; from: number; to: number }[],
    glow: THREE.IUniform,
    private readonly each = 34,
  ) {
    const rng = seeded(909),
      g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry),
      n = at.length * each,
      seed = new Float32Array(n * 4).map(() => rng());
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(Float32Array.from(at.flatMap(v => Array.from({ length: each }, () => [v.x, v.z, v.r]).flat())), 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.span = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
    g.setAttribute('aSpan', this.span);
    g.instanceCount = n;
    at.forEach((v, i) => this.reach(i, v.from, v.to));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uEcl: ECL, uGlow: glow },
        vertexShader: `
          uniform float uTime,uEcl,uGlow;
          attribute vec3 aAt;
          attribute vec4 aSeed;
          attribute vec2 aSpan;
          varying vec2 vP;
          varying vec3 vC;
          void main(){
            float t=fract(uTime*(.11+aSeed.x*.10)+aSeed.y), tall=aSpan.y-aSpan.x;
            // it slows as it climbs, winding the way the threads do, and is let go of further out the higher it gets
            float up=(1.-(1.-t)*(1.-t))*(.55+.55*aSeed.z), a=aSeed.w*6.28318+up*2.6+uTime*.12;
            float r=aAt.z*(.35+.6*sqrt(aSeed.x)+up*up*(.5+aSeed.y));
            vec4 p=viewMatrix*vec4(aAt.x+cos(a)*r+sin(uTime*.9+aSeed.y*40.)*1.1*t, aSpan.x+up*tall, aAt.y+sin(a)*r+cos(uTime*.8+aSeed.z*40.)*1.1*t, 1.);
            float d=-p.z, wink=.45+.55*sin(uTime*(5.+aSeed.z*9.)+aSeed.w*50.);
            float k=smoothstep(0.,.15,t)*smoothstep(1.,.55,t)*mix(1.,wink,t)*uGlow*smoothstep(3.,12.,d)*exp(-d*.0022);
            p.xy+=position.xy*((.55+aSeed.w*.75)*(1.-t*.6)+d*.0022); // never smaller than a dot on a phone
            vP=position.xy*2.;
            vC=mix(mix(vec3(.8,2.3,2.1),vec3(2.6,1.7,.7),step(.72,aSeed.y)),vec3(1.9,1.1,2.8),uEcl)*k;
            gl_Position=k>.004?projectionMatrix*p:vec4(2.,2.,2.,1.);
          }
        `,
        fragmentShader: `
          varying vec2 vP;
          varying vec3 vC;
          void main(){
            float k=max(1.-length(vP),0.);
            gl_FragColor=vec4(vC*(k*k*.9+smoothstep(.65,.92,k)*1.4),1.);
          }
        `,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
  }
  /** Between which heights the sparks of one column fly. */
  reach(i: number, from: number, to: number) {
    for (let k = i * this.each; k < (i + 1) * this.each; k++) this.span.setXY(k, from, to);
    this.span.needsUpdate = true;
  }
}

const HEAD = /* glsl */ `
  uniform float uTime, uStrain, uBlow[COUNT], uSince[COUNT];
`;

export class Vents {
  readonly list: Vent[];
  /** How hard the fire is pushing at the plugs: 0 at rest, 1 when they are about to go. */
  strain = 0;
  /** Called as each plug goes. */
  onBlow: (v: Vent) => void = () => {};
  private readonly u: Record<string, THREE.IUniform>;
  private shut = false;

  private rise: THREE.InstancedMesh | null = null;
  private fizz: Fizz | null = null;
  private readonly lit = { value: 0 };

  /** `rock` and `stone` take the parts that never move, to be drawn with the rest of the canyon. Out of a crater's floor there is no
      chimney and no plug, only what rises: `bare` says from what height, and how high. */
  constructor(
    scene: THREE.Scene,
    drafts: readonly Draft[],
    floor: (x: number, z: number) => number,
    rock: THREE.BufferGeometry[],
    stone: THREE.BufferGeometry[],
    private readonly bare: { y: number; top: number } | null = null,
  ) {
    const n = drafts.length,
      head = HEAD.replaceAll('COUNT', String(n)),
      slabs = bare ? null : new PropBatch(scene, slab(), patinaMaterial('obsidian', { envMapIntensity: 1.9 }, OBSIDIAN, null, 'prop'), n * WEDGES, { shadow: true }),
      keys = slabs && new PropBatch(scene, keystone(), slabs.mesh.material as THREE.Material, n, { shadow: true });
    this.u = { uTime: TIME, uStrain: { value: 0 }, uBlow: { value: new Array(n).fill(0) }, uSince: { value: new Array(n).fill(9) } };
    this.list = drafts.map((d, i) => {
      const r = d.r + (bare ? 0 : 1.5),
        y = bare ? bare.y : floor(d.x, d.z) + TALL,
        v: Vent = { x: d.x, z: d.z, r, y, blow: 0, fuse: Infinity, since: 9, plug: [] };
      if (!slabs || !keys) return v;
      for (let k = 0; k <= WEDGES; k++) {
        const p = (k < WEDGES ? slabs : keys).add();
        v.plug.push({ p, home: M(d.x, y + 0.35, d.z, 0, (k / WEDGES) * TAU + i, 0, r, 12), v: new THREE.Vector3(), w: new THREE.Vector3() });
      }
      this.chimney(v, i, floor, rock, stone);
      return v;
    });
    if (!bare) {
      this.runes(scene, head);
      this.throats(scene, head);
    }
    this.rise = this.column(scene, head);
    this.embers(scene, head);
    if (bare) this.fizz = new Fizz(scene, this.list.map(v => ({ x: v.x, z: v.z, r: v.r, from: lerp(v.y, bare.top, 0.55), to: bare.top + wisps(bare.top - v.y) })), this.lit, 44);
    this.set(true);
  }

  /** The cone of the chimney: rough lava rock with a collar of cut stone round the mouth. */
  private chimney(v: Vent, i: number, floor: (x: number, z: number) => number, rock: THREE.BufferGeometry[], stone: THREE.BufferGeometry[]) {
    const rng = seeded(700 + i),
      b = new GeoBatch(rng, SURFACE.cliff.scale),
      N = 26,
      rows = 5,
      c = new THREE.Color(),
      cool = new THREE.Color(0x6a5060),
      burnt = new THREE.Color(0x35242e),
      ring = Array.from({ length: rows + 1 }, (_, j) =>
        Array.from({ length: N }, (_, k) => {
          const q = j / rows, // 0 at the foot, 1 at the lip
            a = (k / N) * TAU,
            rib = 1 + (hash2(k % N, 3 + i) - 0.5) * 0.55, // old flows that ran down and set
            out = v.r + LIP * 0.8 + (1 - q) ** 1.5 * FOOT * rib,
            x = v.x + Math.cos(a) * out,
            z = v.z + Math.sin(a) * out,
            foot = Math.min(floor(x, z), v.y - TALL) - 2;
          return new THREE.Vector3(x, j ? lerp(v.y - TALL, v.y - 0.3, q ** 0.95) + (j < rows ? (hash2(k, j * 7 + i) - 0.5) * 1.5 : 0) : foot, z);
        }),
      );
    for (let j = 0; j < rows; j++)
      for (let k = 0; k < N; k++) {
        const p = ring[j][k],
          q = ring[j][(k + 1) % N],
          s = ring[j + 1][(k + 1) % N],
          t = ring[j + 1][k];
        for (const [e, f, g] of [[p, t, q], [q, t, s]] as const) {
          c.copy(cool).lerp(burnt, clamp((j + rng() * 1.4) / rows, 0, 1)).multiplyScalar(0.85 + rng() * 0.3);
          b.tri(e, f, g, c);
        }
      }
    // the wall inside the mouth
    for (let k = 0; k < N; k++) {
      const p = ring[rows][k],
        q = ring[rows][(k + 1) % N],
        P = new THREE.Vector3(lerp(v.x, p.x, 0.86), v.y - 5, lerp(v.z, p.z, 0.86)),
        Q = new THREE.Vector3(lerp(v.x, q.x, 0.86), v.y - 5, lerp(v.z, q.z, 0.86));
      b.tri(p, P, q, burnt);
      b.tri(q, P, Q, burnt);
    }
    rock.push(b.build());
    const s = new GeoBatch(rng, SURFACE.stone.scale),
      blocks = 14;
    s.patina = true;
    for (let k = 0; k < blocks; k++) {
      const a = (k / blocks) * TAU,
        big = k % 7 === 0 || k % 7 === 3,
        wide = ((TAU * (v.r + LIP / 2)) / blocks) * 0.93,
        at = M(v.x + Math.cos(a) * (v.r + LIP / 2), v.y + (big ? 0.7 : 0.05) + (rng() - 0.5) * 0.3, v.z + Math.sin(a) * (v.r + LIP / 2), (rng() - 0.5) * 0.07, -a, 0);
      s.add(box(LIP, big ? 3.4 : 2.1, wide), at, [0xb39a86, 0xa58b7c, 0xbfa58c][k % 3], { rough: 0.22 });
      if (big) s.add(box(LIP + 0.3, 0.34, wide + 0.3), at.clone().multiply(M(0, 1.1, 0)), 0xe0a356, { gold: 1 });
    }
    stone.push(s.build());
  }
  /** Runes cut in the collar: embers while the vent is plugged, the Dragon's own green once it is free. */
  private runes(scene: THREE.Scene, head: string) {
    const parts: Part[] = [],
      own: number[] = [];
    this.list.forEach((v, i) => {
      for (let k = 0; k < 14; k++) {
        if (k % 7 === 0 || k % 7 === 3) continue;
        const a = (k / 14) * TAU,
          at = M(v.x + Math.cos(a) * (v.r + LIP / 2), v.y + 0.1, v.z + Math.sin(a) * (v.r + LIP / 2), 0, -a, 0),
          put = (w: number, h: number, y: number, z: number, turn = 0) => {
            parts.push([box(0.14, h, w), at.clone().multiply(M(LIP / 2 + 0.08, y, z, turn))]);
            for (let q = 0; q < 36; q++) own.push(i);
          };
        put(0.2, 1.05, 0, -0.75);
        put(0.2, 1.05, 0, 0.75);
        put(0.2, 1.3, 0, 0, k % 2 ? 0.8 : -0.8);
        if (k % 3) put(0.2, 1.3, 0, 0, k % 2 ? -0.8 : 0.8);
      }
    });
    const g = weld(parts, ['position']);
    g.setAttribute('aI', new THREE.Float32BufferAttribute(own, 1));
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: `
          ${head}
          attribute float aI;
          varying vec3 vC;
          void main(){
            int i=int(aI+.5);
            float beat=.5+.5*sin(uTime*(1.7+uStrain*7.)+aI*1.9);
            vec3 held=vec3(.95,.20,.05)*(.35+.65*beat+uStrain);
            vC=mix(held, vec3(.7,2.8,2.5), smoothstep(0.,.25,uBlow[i]));
            vec4 p=modelViewMatrix*vec4(position,1.);
            vC*=exp(-length(p.xyz)*.0035);
            gl_Position=projectionMatrix*p;
          }
        `,
        fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }',
      }),
    );
    m.frustumCulled = false;
    scene.add(m);
  }
  private each(geo: THREE.BufferGeometry, mat: THREE.Material, scene: THREE.Scene, order: number, at: (v: Vent) => THREE.Matrix4) {
    const m = new THREE.InstancedMesh(geo, mat, this.list.length);
    geo.setAttribute('aI', new THREE.InstancedBufferAttribute(Float32Array.from(this.list, (_, i) => i), 1));
    this.list.forEach((v, i) => m.setMatrixAt(i, at(v)));
    m.frustumCulled = false;
    m.renderOrder = order;
    scene.add(m);
    return m;
  }
  /** The fire in the mouth. Plugged, it is heaped up just under the slabs, so that every crack between them glows from any side. */
  private throats(scene: THREE.Scene, head: string) {
    const geo = new THREE.RingGeometry(0.001, 1, 36, 5);
    geo.rotateX(-Math.PI / 2);
    this.each(
      geo,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: `
          ${head}
          attribute float aI;
          varying vec2 vP;
          varying vec2 vK;
          void main(){
            vP=position.xz;
            float beat=.5+.5*sin(uTime*(1.7+uStrain*7.)+aI*1.9);
            vK=vec2(uBlow[int(aI+.5)], beat*beat);
            vec4 p=instanceMatrix*vec4(position,1.);
            p.y+=(1.-smoothstep(0.,.12,vK.x))*(DOME.0*(1.-dot(vP,vP))+.45);
            gl_Position=projectionMatrix*modelViewMatrix*p;
          }
        `.replace('DOME', String(DOME)),
        fragmentShader: `
          uniform float uTime,uStrain;
          varying vec2 vP,vK;
          ${GL_NOISE}
          void main(){
            float r=length(vP), a=atan(vP.y,vP.x);
            float n=fbm(vP*3.2+vec2(uTime*.25,-uTime*.18));
            float open=smoothstep(0.,.2,vK.x);
            vec3 c=mix(vec3(1.5,.22,.02),vec3(3.2,1.25,.22),smoothstep(.35,.7,n+vK.y*.12+uStrain*.2));
            c*=mix(1.5+vK.y*1.4+uStrain*1.6, 1.25-r*.55, open);
            gl_FragColor=vec4(c,1.);
          }
        `,
      }),
      scene,
      0,
      v => M(v.x, v.y - 0.6, v.z, 0, 0, 0, v.r + 0.6),
    );
  }
  /** What rises out of an open vent: gold threads winding up through dark ash, cooling to the green of the wind they become. */
  private column(scene: THREE.Scene, head: string) {
    // out in the open it opens wide and frays from halfway up. Under the clouds only its last metres do, where the wind over them takes on
    const geo = new THREE.CylinderGeometry(1, 1, 1, 44, this.bare ? 26 : 14, true),
      from = this.bare ? '.60' : '.76';
    geo.translate(0, 0.5, 0);
    return this.each(
      geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // laid over the picture and added to it at once: light alone is lost against lava, and ash alone in the dark
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: this.u,
        vertexShader: `
          ${head}
          attribute float aI;
          varying vec3 vN,vV;
          varying vec4 vK; // share of the way up, metres up, how far it has blown, seconds since
          varying float vS; // how steeply its side leans out
          ${GL_FRAY_SHAPE}
          void main(){
            int i=int(aI+.5);
            float up=position.y, tall=length(instanceMatrix[1].xyz), h=up*tall;
            vec3 q=position;
            float A=atan(position.z,position.x);
            q.xz*=.88+(.07*sin(h*.11-uTime*3.1+aI)+.05*sin(A*3.+h*.07-uTime*2.3))*smoothstep(0.,14.,h)+.20*up; // it breathes, and opens out as it climbs
            float loose=(up-${from})/(1.-${from});
            float wide=length(instanceMatrix[0].xyz), lean=min(${this.bare ? '1.' : '.2'},tall/(wide*4.)); // a low one hardly opens, or it would lie flat like petals
            q.xz=q.xz*(1.+opened(loose)*lean)+swayed(loose,h,aI)*${this.bare ? '1.' : '0.'};
            vS=(.20+1.9*max(loose,0.)/(1.-${from})*lean)*wide/tall;
            vec4 w=modelMatrix*instanceMatrix*vec4(q,1.);
            vN=vec3(position.x,0.,position.z);
            vV=cameraPosition-w.xyz;
            vK=vec4(up,h,uBlow[i],uSince[i]);
            gl_Position=projectionMatrix*viewMatrix*w;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec3 vN,vV;
          varying vec4 vK;
          varying float vS;
          ${GL_NOISE}
          ${GL_FRAY}
          void main(){
            float up=vK.x, h=vK.y, front=vK.z*1.08;
            if(up>front) discard;
            vec3 N=normalize(vN);
            float d=length(vV), a=atan(N.z,N.x)/6.28318+.5, face=abs(dot(N.xz,vV.xz)-vS*vV.y)/max(length(vV.xz),.01);
            // tongues of fire torn upward, twisting as they go. The angle goes round a circle in the noise, so it never shows a seam
            float turn=h*.035-uTime*.5, warp=vn(vec2(h*.09-uTime*1.7,a*0.+3.))*.9;
            vec2 q=vec2(cos(a*6.28318+turn+warp),sin(a*6.28318+turn+warp));
            float n1=vn(vec2(q.x*2.6+7.,h*.050-uTime*1.9+q.y*2.6)), n2=vn(vec2(q.x*6.+q.y*3.1+19.,h*.085-uTime*3.1+q.y*5.));
            float n=n1*.62+n2*.38;
            float tongue=smoothstep(.50,.74,n)+smoothstep(.66,.82,n)*.9;
            // a few bright threads winding round it, which say which way it carries you
            float k=0.;
            for(int i=0;i<2;i++){
              float f=float(i), m=i==0?3.:5.;
              float s=a*m+h*(i==0?.048:.085)+sin(h*.05-uTime*1.2+f*2.)*.45+(n1-.5)*.7;
              float r=h21(vec2(mod(floor(s),m),f*7.+3.));
              float climb=fract(h*(.012+r*.006)-uTime*(.62+f*.2+r*.3)+r*9.);
              float wide=(i==0?.16:.07)*(.5+climb*.7)+d*m*.00005;
              k+=smoothstep(wide,0.,abs(fract(s)-.5))*climb*climb*smoothstep(1.,.86,climb)*(i==0?1.:1.2);
            }
            float hot=1.-smoothstep(.34,.92,up+(n-.5)*.35);
            vec3 c=mix(vec3(.40,1.55,1.45), mix(vec3(2.3,.70,.10),vec3(3.2,1.75,.55),clamp(tongue*.45+smoothstep(34.,0.,h)*.6,0.,1.)), hot);
            // no hard outline: it frays at the sides, and from far off only the near side is drawn, or the two cross into a lattice
            float soft=smoothstep(.05,.55,face+(n-.5)*.5)*smoothstep(0.,.3,face), far=smoothstep(45.,120.,d);
            if(!gl_FrontFacing) soft*=1.-far*.85;
            float ash=smoothstep(.52,.34,n)*.50*soft*smoothstep(.85,.3,up);
            float light=mix(.42,1.,smoothstep(14.,60.,d))*(tongue*mix(.55,.30,up)+k*.9)*soft+exp(-h*.16)*.3*soft+smoothstep(.10,0.,front-up)*step(vK.z,.999)*.55*soft;
            float fade=smoothstep(3.,17.,d)*exp(-d*.0016)*frayed((up-${from})/(1.-${from}),a*6.28318,h);
            gl_FragColor=vec4(c*light*fade*.8+vec3(.05,.022,.03)*ash*fade, ash*fade);
          }
        `,
      }),
      scene,
      2,
      v => M(v.x, v.y - 0.8, v.z, 0, 0, 0, v.r, (this.bare ? this.bare.top + wisps(this.bare.top - v.y) : CFG.seaY + 7) - v.y, v.r),
    );
  }
  /** Holds what rises down to a height, for whatever sits on it. Its last wisps go a little over that. */
  cap(top: number) {
    this.list.forEach((v, i) => {
      const tall = Math.max(top - v.y, 1);
      this.rise!.setMatrixAt(i, M(v.x, v.y - 0.8, v.z, 0, 0, 0, v.r, tall + wisps(tall), v.r));
      this.fizz?.reach(i, v.y + tall * 0.55, v.y + tall + wisps(tall));
    });
    this.rise!.instanceMatrix.needsUpdate = true;
  }
  /** Embers: spat out of the cracks in fits while the vent is plugged, streaming up it once it is open. */
  private embers(scene: THREE.Scene, head: string) {
    const rng = seeded(4242),
      g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1) as unknown as THREE.InstancedBufferGeometry),
      at: number[] = [],
      seed: number[] = [];
    this.list.forEach((v, i) => {
      for (let k = 0; k < EMBERS; k++) {
        at.push(v.x, v.y, v.z, v.r);
        seed.push(i, rng(), rng(), rng());
      }
    });
    g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(seed), 4));
    g.instanceCount = at.length / 4;
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `
          ${head}
          attribute vec4 aAt,aSeed;
          varying vec2 vP;
          varying vec3 vC;
          void main(){
            float b=uBlow[int(aSeed.x+.5)], open=step(.02,b), tall=${(this.bare ? Math.min(this.bare.top, 90) : CFG.seaY).toFixed(1)}-aAt.y;
            // plugged: each crack spits by turns, harder as the strain grows
            float crack=floor(aSeed.y*${WEDGES}.), ca=(crack+.5)/${WEDGES}.*6.28318+aSeed.x;
            float beat=fract(uTime*(.32+uStrain*.9)+h21(vec2(crack,aSeed.x)));
            float t=mix(clamp(beat*2.2-aSeed.z*.5,0.,1.), fract(uTime*(.42+aSeed.w*.3)+aSeed.z), open);
            float up=mix((5.+aSeed.w*9.)*(1.+uStrain)*(t*2.2-t*t*1.9), t*tall, open);
            float r=mix((.25+.75*aSeed.w)*aAt.w, aAt.w*(.15+.8*sqrt(aSeed.w)), open);
            float a=mix(-ca, aSeed.y*6.28318+up*.045, open);
            vec3 o=aAt.xyz+vec3(cos(a)*r, up+mix(${DOME.toFixed(1)}*(1.-aSeed.w*aSeed.w),0.,open), sin(a)*r);
            float size=mix(.16,.14+aSeed.w*.14,open), a1=smoothstep(0.,.08,t)*smoothstep(1.,.6,t)*step(t*tall,b*tall*1.05+99.*(1.-open));
            vec4 p=viewMatrix*vec4(o,1.);
            float d=-p.z;
            vec2 v=(viewMatrix*vec4(0.,1.,0.,0.)).xy; // stretched along the way it flies
            p.xy+=vec2(v.y,-v.x)*position.x*size+v*position.y*size*mix(3.,9.,open);
            vP=position.xy*2.;
            vC=mix(mix(vec3(3.4,1.5,.35),vec3(3.2,.75,.12),aSeed.w), vec3(.8,2.2,2.), open*smoothstep(.5,.95,t))*a1*smoothstep(2.,9.,d)*exp(-d*.003);
            gl_Position=a1>.003?projectionMatrix*p:vec4(2.,2.,2.,1.);
          }
        `.replace('void main', 'float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }\nvoid main'),
        fragmentShader: `
          varying vec2 vP;
          varying vec3 vC;
          void main(){
            // a hot head with a tail that thins out below it
            float along=vP.y*.5+.5, x=abs(vP.x)/max(along,.08);
            float k=max(1.-x*x,0.)*along*along*smoothstep(1.,.8,along)*1.7;
            gl_FragColor=vec4(vC*k,1.);
          }
        `,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 3;
    scene.add(m);
  }

  /** How high the chimney stands at a point, or -Infinity away from it. The plug, while it is there, bulges out of the mouth. */
  height(x: number, z: number) {
    for (const v of this.list) {
      const dx = x - v.x,
        dz = z - v.z,
        far = v.r + LIP + FOOT;
      if (dx > far || dx < -far || dz > far || dz < -far) continue;
      const d = len(dx, dz);
      if (d >= far) return -Infinity;
      if (d > v.r) return v.y + 0.8 - TALL * 1.5 * smooth(v.r + LIP, far, d);
      return v.since < 9 || v.blow ? v.y - 1.5 : v.y + DOME * (1 - (d / v.r) ** 2);
    }
    return -Infinity;
  }
  /** The plugged vent within `far` metres of a point, if there is one. */
  plugged(p: THREE.Vector3, far: number) {
    return this.list.find(v => !v.blow && v.fuse === Infinity && len(v.x - p.x, v.y - p.y, v.z - p.z) < far) ?? null;
  }
  /** Whether a point is this close to one of them. */
  near(p: THREE.Vector3, far: number) {
    return this.list.some(v => len(v.x - p.x, v.y - p.y, v.z - p.z) < far);
  }
  /** Stops them all, or opens them all, at once. */
  set(open: boolean) {
    this.shut = !open;
    this.strain = 0;
    for (const v of this.list) {
      v.blow = open ? 1 : 0;
      v.fuse = Infinity;
      v.since = 9;
      for (const s of v.plug) {
        s.p.visible = !open;
        s.home.decompose(s.p.position, s.p.quaternion, s.p.scale);
      }
    }
    this.send();
  }
  /** Lights the fuses of those still plugged: the nearer to a point, the sooner. With `reach`, only the ones that close. */
  release(from: THREE.Vector3, reach = Infinity) {
    for (const v of this.list) {
      const d = len(v.x - from.x, v.z - from.z);
      if (v.blow || d > reach) continue;
      v.fuse = Math.min(v.fuse, d < 40 ? 0 : 0.25 + d / 190);
    }
  }
  private pop(v: Vent) {
    v.fuse = Infinity;
    v.since = 0;
    v.blow = 0.001;
    v.plug.forEach((s, k) => {
      const a = Math.atan2(-s.home.elements[2], s.home.elements[0]);
      if (k < WEDGES) s.v.set(Math.cos(a) * rand(15, 25), rand(30, 48), -Math.sin(a) * rand(15, 25));
      else s.v.set(rand(-4, 4), 70, rand(-4, 4));
      s.w.set(rand(-3, 3), rand(-2, 2), rand(-3, 3));
    });
    this.onBlow(v);
  }
  private send() {
    this.u.uStrain.value = this.strain;
    this.lit.value = smooth(0.6, 1, this.list[0].blow);
    this.list.forEach((v, i) => {
      this.u.uBlow.value[i] = v.blow;
      this.u.uSince.value[i] = v.since;
    });
  }
  /** `push`: whether the Dragon is loose and the plugs are about to go. `ship`: flying slabs shrink away from it. */
  update(dt: number, push: boolean, ship: THREE.Vector3) {
    if (!this.shut) return;
    this.strain = clamp(this.strain + (push ? dt / 1.6 : -dt), 0, 1);
    let busy = false;
    for (const v of this.list) {
      if ((v.fuse -= dt) <= 0) this.pop(v);
      if (!v.blow) {
        busy = true;
        // the slabs heave with the fire under them
        const beat = 0.5 + 0.5 * Math.sin(TIME.value * (1.7 + this.strain * 7) + this.list.indexOf(v) * 1.9);
        v.plug.forEach((s, k) => {
          const q = beat * beat * (0.12 + this.strain * 0.4) + (this.strain ? rand(0.12) * this.strain : 0);
          s.p.position.y = s.home.elements[13] + q * (0.6 + 0.4 * Math.sin(k * 2.4 + TIME.value));
        });
        continue;
      }
      v.blow = Math.min(1, v.blow + dt / 1.5);
      if (v.since >= 9) continue;
      busy = true;
      v.since += dt;
      if (v.since > 4) {
        v.since = 9;
        for (const s of v.plug) s.p.visible = false;
        continue;
      }
      // the slabs are thrown up and out, tumbling, and sink into the ground or the lava where they land
      for (const s of v.plug) {
        s.v.y -= 34 * dt;
        s.p.position.addScaledVector(s.v, dt);
        s.p.rotateX(s.w.x * dt).rotateZ(s.w.z * dt);
        // the camera is right behind the ship, and a slab across it would hide everything
        const k = smooth(8, 26, s.p.position.distanceTo(ship)) * smooth(4, 2, v.since);
        s.p.scale.set(v.r, 12, v.r).multiplyScalar(Math.max(k, 0.01));
        if (s.p.position.y < v.y - TALL - 6) s.p.visible = false;
      }
    }
    this.send();
    if (!busy && !push) this.shut = false;
  }
}
