/* SKYHENGE GUARDIANS / pickups.ts
   Things you fly into or shoot for a reward: bomb charges, the sealed shells some of them are shut in, and jars of ether that
   blow up. What they look like and how they move. What they do is in GameManager, and where they stand is in layout.ts.

   Everything here is stone and gold round a light, and each has a shape of its own that reads without its colour:
     charge  a tall crystal held in six gold claws, five rune stones circling it
     shell   a dome of fitted plates, which loses them one by one as it is shot
     jar     a round-bellied jar with two handles, something boiling inside it */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { PLACED } from './layout';
import type { Turn } from './dawn';
import { carveGeometry } from './bake';
import { patinaMaterial } from './patina';
import { GL_NOISE, TIME } from './textures';
import { carved as rune } from './runes';
import { CHARGE } from './carvings';
import { GeoBatch, M, PropBatch, box, cyl } from './world';
import { BOW } from './smooth';
import type { VFXPool, WorldBuilder } from './world';
import type { Barrel, Charge, Shell } from './types';

const GOLD = 0xe0a356,
  STONES = [0xcab79a, 0xb9a588, 0xd6c5a8];
const BLUE = [0.5, 1.15, 3.7] as const,
  GREEN = [1.5, 3, 0.5] as const;
/** Rune stones round a charge, and gold claws at each end of it. */
const TABLETS = 5,
  CLAWS = 3;
/** How far out the rune stones circle. */
const ORBIT = 2.45;
/** Plates in each row of a shell from the bottom up, and how high up the dome each row sits. */
const ROWS = [
  [9, -0.32],
  [9, 0.2],
  [7, 0.7],
  [3, 1.18],
] as const;
const PLATES = ROWS.reduce((n, r) => n + r[0], 0);
const _v = new THREE.Vector3(),
  _d = new THREE.Vector3();

/** Light with something to hold it: a charge's crystal, and the ether in a jar. One shader for both, so one to compile.
    aEther = 0 crystal or 1 jar, how full it is, how hot it is. */
const etherMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { uTime: TIME },
    vertexShader: `
      attribute vec3 aEther;
      varying vec3 vP,vV,vW,vE;
      varying float vR;
      void main(){
        vP=position;
        vE=aEther;
        vec4 w=instanceMatrix*vec4(position,1.);
        vR=fract(dot(instanceMatrix[3].xz,vec2(.37,.73)))*20.;
        vW=w.xyz;
        vec3 eye=w.xyz-cameraPosition;
        vV=vec3(dot(eye,instanceMatrix[0].xyz),dot(eye,instanceMatrix[1].xyz),dot(eye,instanceMatrix[2].xyz)); // the way you look, in its own frame
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vP,vV,vW,vE;
      varying float vR;
      ${GL_NOISE}
      void main(){
        vec3 n=normalize(cross(dFdx(vW),dFdy(vW))), e=normalize(vW-cameraPosition), v=normalize(vV);
        float rim=1.-abs(dot(n,e));
        vec3 r=reflect(e,n);
        float glint=smoothstep(.72,1.,dot(r,normalize(vec3(-.35,.62,-.7))))+smoothstep(.8,1.,dot(r,normalize(vec3(.6,.3,.72))))*.6;
        float t=uTime+vR;
        vec3 c;
        if(vE.x<.5){
          // a crystal: what is inside is drawn a little way behind each face, so it slides as you pass and looks deep
          vec3 q=vP+v*.42;
          float a=atan(q.z,q.x);
          float w1=vn(vec2(sin(a)*2.2+q.y*1.1+7., q.y*1.5-t*.9)+cos(a)*1.7);
          float w2=vn(vec2(cos(a+q.y)*3.4-t*.3, q.y*3.1-t*1.7+sin(a)*2.));
          float vein=pow(1.-abs(w1*2.-1.),7.)+pow(1.-abs(w2*2.-1.),9.)*.7;
          float heart=exp(-dot(q.xz,q.xz)*5.-q.y*q.y*1.1);
          c=mix(vec3(.01,.03,.24),vec3(.05,.2,1.05),w1*.7+rim*.3);
          c+=vec3(.35,.95,2.1)*vein*.7+vec3(.5,.95,1.7)*heart*(.75+.25*sin(t*3.1))*w2;
          c+=vec3(.1,.35,1.1)*rim*rim*rim+vec3(.9,1.15,1.5)*glint*.6;
          c*=mix(.3,1.,vE.y)*(1.+vE.z);
        } else {
          // ether: a level that slops about, light rising through it in slow curls, bubbles, and dark glass above
          float a=atan(vP.z,vP.x);
          float top=mix(-.75,.62,vE.y)+sin(a+t*1.9)*.05*(1.+vE.z*2.)+sin(a*2.-t*3.1)*.025;
          vec3 q=vP+v*.3;
          float w=vn(vec2(sin(a)*1.7+q.y*1.3, q.y*1.9-t*(.6+vE.z*2.))+cos(a)*1.4);
          float curl=pow(1.-abs(w*2.-1.),5.);
          vec2 cell=vec2(a*3.2,vP.y*4.-t*(1.1+vE.z*3.)), f=fract(cell)-.5;
          float bub=smoothstep(.2,.1,length(f-(h21(floor(cell))-.5)*.5))*step(.62,h21(floor(cell)+3.));
          float deep=smoothstep(-1.1,.7,vP.y);
          c=mix(vec3(.03,.2,.05),vec3(.3,.78,.1),deep*.5+w*.5);
          c+=vec3(.75,1.25,.22)*curl*.8+vec3(.8,1.2,.4)*bub*.6;
          c+=vec3(1.1,1.5,.5)*smoothstep(.07,.0,abs(vP.y-top));
          c=mix(c,vec3(.05,.1,.06)+vec3(.2,.4,.12)*rim*rim,smoothstep(.0,.03,vP.y-top));
          c+=vec3(.3,.6,.15)*rim*rim+vec3(1.,1.05,.8)*glint*.6;
          c*=1.+vE.z*1.6;
        }
        gl_FragColor=vec4(c,1.);
      }`,
  });

/** A soft glow that always faces you. It is what you see of a charge from across the map, so it never shrinks to nothing, and
    it goes away as you come close, so it never covers what is behind. */
const haloMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // half laid over the picture and half added to it: light only added to a bright sky turns white, and this has to stay blue
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      attribute float aGlow;
      varying vec2 v;
      varying float vK;
      varying vec3 vC;
      void main(){
        v=position.xy;
        vec4 m=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        float d=length(m.xyz), r=length(instanceMatrix[0].xyz);
        vC=instanceColor;
        vK=aGlow*mix(.22,1.,smoothstep(12.,60.,d))*exp(-d*.0012);
        m.xy+=position.xy*max(r,d*.034);
        gl_Position=projectionMatrix*m;
      }`,
    fragmentShader: `
      varying vec2 v;
      varying float vK;
      varying vec3 vC;
      void main(){
        float r=length(v), g=exp(-r*r*7.)*.5+exp(-r*r*60.)*.9;
        // four thin points, so that far away it is a star and not a lamp
        g+=(exp(-abs(v.x)*40.)*exp(-abs(v.y)*3.2)+exp(-abs(v.y)*40.)*exp(-abs(v.x)*5.))*.6;
        g*=vK*smoothstep(1.,.7,r);
        gl_FragColor=vec4(vC*g,min(1.,g)*.75);
      }`,
  });

/** Runs a flat bar along a curve in the x-y plane, tapering: claws, ribs and handles. Points are [x, y, half width, half depth]. */
function bar(b: GeoBatch, at: THREE.Matrix4 | null, path: readonly (readonly [number, number, number, number])[], color: number, gold: number) {
  const pos: number[] = [],
    rows = path.map(([x, y, w, d], i) => {
      const [ax, ay] = path[Math.max(0, i - 1)],
        [bx, by] = path[Math.min(path.length - 1, i + 1)],
        L = Math.hypot(bx - ax, by - ay) || 1,
        nx = ((by - ay) / L) * d,
        ny = (-(bx - ax) / L) * d;
      return [
        [x + nx, y + ny, w],
        [x + nx, y + ny, -w],
        [x - nx, y - ny, -w],
        [x - nx, y - ny, w],
      ];
    }),
    quad = (p: number[], q: number[], r: number[], s: number[]) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let i = 0; i + 1 < rows.length; i++)
    for (let k = 0; k < 4; k++) quad(rows[i][k], rows[i][(k + 1) % 4], rows[i + 1][(k + 1) % 4], rows[i + 1][k]);
  const end = rows[rows.length - 1];
  quad(rows[0][3], rows[0][2], rows[0][1], rows[0][0]);
  quad(end[0], end[1], end[2], end[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.add(g, at, color, { gold, jitter: 0.04 });
}
/** A curved block: part of a flat ring lying in the x-z plane, centred on +x. */
function arc(b: GeoBatch, r0: number, r1: number, half: number, h: number, color: number, gold: number, steps = 5, y0 = 0) {
  const pos: number[] = [],
    at = (r: number, i: number, y: number) => {
      const a = lerp(-half, half, i / steps);
      return [Math.cos(a) * r, y0 + y, Math.sin(a) * r];
    },
    quad = (p: number[], q: number[], r: number[], s: number[]) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let i = 0; i < steps; i++) {
    const j = i + 1;
    quad(at(r1, i, h), at(r1, j, h), at(r1, j, -h), at(r1, i, -h)); // outside
    quad(at(r0, j, h), at(r0, i, h), at(r0, i, -h), at(r0, j, -h)); // inside
    quad(at(r0, i, h), at(r0, j, h), at(r1, j, h), at(r1, i, h)); // top
    quad(at(r0, j, -h), at(r0, i, -h), at(r1, i, -h), at(r1, j, -h)); // underneath
  }
  quad(at(r0, 0, h), at(r1, 0, h), at(r1, 0, -h), at(r0, 0, -h));
  quad(at(r1, steps, h), at(r0, steps, h), at(r0, steps, -h), at(r1, steps, -h));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  b.add(g, null, color, { gold, jitter: 0.04 });
}
/** Finishes a carved piece: creases, worn edges, and how much of the light beside it (`aRune`) each corner catches. */
function carved(b: GeoBatch, edge: number, lit: (x: number, y: number, z: number) => number) {
  const g = carveGeometry(b.build(), edge, 26),
    p = g.attributes.position,
    look = g.attributes.aLook;
  for (let i = 0; i < p.count; i++) look.setZ(i, clamp(lit(p.getX(i), p.getY(i), p.getZ(i)), 0, 1));
  return g;
}
const spin = (points: readonly (readonly [number, number])[], n: number) =>
  new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  );
/** How many there are along the desert race, and how much larger. */
const DRY = 16,
  BIG = 1.75;

export class Pickups {
  readonly fx: VFXPool;
  readonly charges: Charge[];
  readonly barrels: Barrel[] = [];
  readonly shells: Shell[] = [];
  /** Someone is in the lava tunnel, so what stands in there is there. */
  private below = false;
  /** Charges that `clear` took away. */
  private readonly gone = new Set<Charge>();

  constructor(scene: THREE.Scene, world: WorldBuilder, fx: VFXPool) {
    this.fx = fx;
    const rng = seeded(515),
      batch = () => {
        const b = new GeoBatch(rng, 0.42);
        b.patina = true;
        b.round = BOW;
        return b;
      },
      { jars: deepJars, shell: deepShell } = world.cave!,
      jars = PLACED.barrels.reduce((n, b) => n + b[3], 0) + deepJars.length,
      domes = PLACED.shells.length + 1,
      spots = PLACED.charges.length + domes + 1 + DRY,
      stone = patinaMaterial('stone', {}, { wear: 1, dirt: 0.8 }, null, 'prop'),
      ether = etherMaterial(),
      glow = new THREE.MeshBasicMaterial({ fog: false }),
      lit = { shadow: true, data: { aRune: 3 } };

    // --- a charge: crystal, the two ends that hold it, claws, rune stones and their runes ---
    const cap = batch(),
      claw = batch(),
      tablet = batch();
    cap.add(cyl(0.5, 0.36, 0.2, 6), M(0, 1.5, 0), GOLD, { gold: 1 });
    cap.add(cyl(0.42, 0.54, 0.34, 6), M(0, 1.77, 0), STONES[2]);
    cap.add(cyl(0.3, 0.34, 0.12, 6), M(0, 2, 0), GOLD, { gold: 1 });
    cap.add(cyl(0.02, 0.24, 0.62, 6), M(0, 2.37, 0), STONES[0]);
    // measured from its hinge on the rim of the cap: out over the crystal's shoulder, then down and in to a point
    bar(claw, null, [[0, 0, 0.17, 0.07], [0.34, -0.12, 0.2, 0.09], [0.62, -0.5, 0.17, 0.085], [0.68, -1, 0.12, 0.07], [0.5, -1.5, 0.03, 0.03]], GOLD, 1);
    const half = (TAU / TABLETS) * 0.36;
    arc(tablet, 2.3, 2.6, half, 0.36, STONES[0], 0);
    for (const s of [-1, 1]) {
      arc(tablet, 2.25, 2.68, half * 1.02, 0.05, GOLD, 1, 5, s * 0.36);
      const a = s * half;
      tablet.add(box(0.44, 0.8, 0.12), M(Math.cos(a) * ORBIT, 0, Math.sin(a) * ORBIT, 0, -a), GOLD, { gold: 1 });
    }
    for (let k = 0; k < 144; k++) rng(); // what the runes took before: the crystals are dealt from the same numbers
    // the runes, cut into the outside of the stone and again on the inside, so that some always face you. Each tablet has its own three
    const words = CHARGE.map((word, k) => {
      const b = new GeoBatch(seeded(516 + k));
      b.lit = false;
      for (const [r, out] of [[2.62, 1], [2.28, -1]])
        [...word].forEach((c, i) => {
          const u = ((1 - i) * 0.5 * out) / r;
          rune(b, c, M(Math.cos(u) * r, 0, Math.sin(u) * r, 0, -u + (out * Math.PI) / 2, 0, 0.165, 0.165, 1), 0xffffff, 0.05, { jitter: 0 });
        });
      return b.build();
    });
    const gems = new PropBatch(scene, spin([[0, -1.45], [0.6, -0.5], [0.68, 0.3], [0, 1.45]], 6), ether, spots, { data: { aEther: 3 } }),
      caps = new PropBatch(scene, carved(cap, 0.07, (x, y) => 1.1 - (y - 1.4) * 1.4), stone, spots * 2, lit),
      claws = new PropBatch(scene, carved(claw, 0.05, (x, y) => 0.15 - y * 0.6), stone, spots * CLAWS * 2, lit),
      tablets = new PropBatch(scene, carved(tablet, 0.07, x => (2.6 - x) * 1.8), stone, spots * TABLETS, lit),
      runes = words.map(g => new PropBatch(scene, g, glow, spots, { tint: true })),
      halos = new PropBatch(scene, new THREE.PlaneGeometry(2, 2), haloMaterial(), spots, { tint: true, data: { aGlow: 1 }, order: 2 });

    // --- a shell: one plate, bevelled, with a gold stud, stretched to fit each row ---
    const plate = batch(),
      slab = cyl(0.62, 0.7071, 0.62, 4).rotateY(Math.PI / 4).rotateX(Math.PI / 2); // a square block, its front face a little smaller
    plate.add(slab, null, STONES[1], { rough: 0.05 });
    plate.add(box(0.62, 0.62, 0.1), M(0, 0, 0.33), STONES[0], { rough: 0.03 });
    plate.add(cyl(0.1, 0.17, 0.16, 4), M(0, 0, 0.42, Math.PI / 2, 0, 0), GOLD, { gold: 1 });
    for (const s of [-1, 1]) plate.add(box(0.5, 0.045, 0.06), M(0, s * 0.2, 0.38), GOLD, { gold: 1 });
    const plates = new PropBatch(scene, carved(plate, 0.08, (x, y, z) => 0.55 - z * 1.6), stone, domes * PLATES, lit);

    // --- a jar: foot, shoulders, lid, ribs and handles, and the ether in its belly ---
    const jar = batch(),
      belly = [
        [0.42, -0.86],
        [0.7, -0.42],
        [0.8, 0.08],
        [0.68, 0.48],
        [0.4, 0.76],
      ] as const;
    jar.add(cyl(0.46, 0.66, 0.3, 9), M(0, -1, 0), STONES[1], { rough: 0.03 });
    jar.add(cyl(0.5, 0.5, 0.1, 9), M(0, -0.83, 0), GOLD, { gold: 1 });
    jar.add(cyl(0.5, 0.46, 0.12, 9), M(0, 0.76, 0), GOLD, { gold: 1 });
    jar.add(cyl(0.36, 0.42, 0.26, 9), M(0, 0.93, 0), STONES[0]);
    jar.add(cyl(0.5, 0.54, 0.13, 9), M(0, 1.1, 0), STONES[2]);
    jar.add(new THREE.OctahedronGeometry(0.17, 0), M(0, 1.28, 0), GOLD, { gold: 1 });
    for (let k = 0; k < 6; k++)
      bar(jar, M(0, 0, 0, 0, (k / 6) * TAU), belly.map(([r, y]) => [r + 0.03, y, 0.045, 0.04] as const), GOLD, 1);
    for (let k = 0; k < 2; k++)
      bar(jar, M(0, 0, 0, 0, k * Math.PI + TAU / 12), [[0.42, 0.98, 0.08, 0.06], [0.86, 1.02, 0.09, 0.06], [1.08, 0.74, 0.09, 0.06], [1, 0.4, 0.08, 0.055], [0.78, 0.2, 0.06, 0.05]], GOLD, 1);
    const cages = new PropBatch(scene, carved(jar, 0.05, (x, y) => 0.5 - Math.abs(y) * 0.35), stone, jars, lit),
      cores = new PropBatch(scene, spin(belly, 14), ether, jars, { data: { aEther: 3 } });

    const stand = (p: THREE.Vector3, deep: boolean, r = rng) => {
      const b: Barrel = { p, deep, alive: true, fuse: -1, cage: cages.add(), core: cores.add() };
      b.cage.position.copy(p);
      b.cage.rotation.set((r() - 0.5) * 0.16, r() * TAU, (r() - 0.5) * 0.16);
      b.core.position.copy(p);
      b.core.quaternion.copy(b.cage.quaternion);
      b.core.data.aEther.set([1, 0.62 + r() * 0.38, 0]);
      this.barrels.push(b);
    };
    for (const [x, z, under, n] of PLACED.barrels)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + rng(),
          r = 2.2 + rng() * 1.2,
          px = x + Math.cos(a) * r,
          pz = z + Math.sin(a) * r;
        stand(new THREE.Vector3(px, world.ground(px, pz, under) + 1.1, pz), false);
      }
    for (const p of deepJars) stand(p.clone(), true, seeded(516)); // its own numbers, so that nothing in the canyon turned when they came
    const nests = PLACED.shells.map(([x, z, under]) => new THREE.Vector3(x, world.ground(x, z, under) + 1.4, z));
    for (const p of [...nests, deepShell.clone()]) {
      const body = new THREE.Object3D(),
        s: Shell = { p, deep: !nests.includes(p), hp: CFG.shellHP, hit: 0, body, plates: [], left: PLATES };
      body.position.copy(s.p);
      body.rotation.y = rng() * TAU;
      ROWS.forEach(([n, el], r) => {
        for (let k = 0; k < n; k++) {
          const q = plates.add(body),
            a = ((k + (r % 2) * 0.5) / n) * TAU,
            out = 2.75 + (rng() - 0.5) * 0.16;
          q.position.set(Math.sin(a) * Math.cos(el) * out, Math.sin(el) * out, Math.cos(a) * Math.cos(el) * out);
          q.rotation.set(-el + (rng() - 0.5) * 0.08, a, (rng() - 0.5) * 0.1, 'YXZ');
          q.scale.set(((TAU * Math.cos(el) * 2.75) / n) * 0.93, 1.36, 1);
          s.plates.push(q);
        }
      });
      // the order they come off in: the top goes first, more or less, so what is left always looks like a broken dome
      const loose = new Map(s.plates.map(q => [q, rng() * 2.4 - q.position.y] as const));
      s.plates.sort((a, b) => loose.get(a)! - loose.get(b)!);
      this.shells.push(s);
    }

    const at = PLACED.charges.map(([x, z, under, up]) => new THREE.Vector3(x, world.ground(x, z, under) + up, z));
    at.push(new THREE.Vector3(world.gate.x, world.gate.y + 20, world.gate.z)); // the gap in the Sun Gate's crown
    for (const s of this.shells) at.push(s.p.clone());
    const wet = at.length;
    for (let i = 0; i < DRY; i++) at.push(new THREE.Vector3());
    this.charges = at.map((p, i) => {
      const root = new THREE.Object3D(),
        ring = new THREE.Object3D(),
        ends = [0, 1].map(k => {
          const e = new THREE.Object3D();
          e.rotation.x = k * Math.PI;
          root.add(e);
          return e;
        });
      root.add(ring);
      root.position.copy(p);
      const shell = this.shells[i - (wet - this.shells.length)] ?? null;
      return {
        p,
        deep: shell?.deep ?? false,
        dry: i >= wet,
        big: i >= wet ? BIG : 1,
        shell,
        away: 0,
        open: 0,
        lift: 0,
        turn: i,
        since: 9,
        root,
        ring,
        gem: gems.add(),
        caps: ends.map(e => caps.add(e)),
        claws: ends.flatMap(e =>
          Array.from({ length: CLAWS }, (_, k) => {
            const hinge = new THREE.Object3D(),
              a = (k / CLAWS) * TAU + (e === ends[1] ? Math.PI / CLAWS : 0); // the two sets reach between each other
            hinge.rotation.y = a;
            e.add(hinge);
            const c = claws.add(hinge);
            c.position.set(0.44, 1.52, 0);
            return c;
          }),
        ),
        tablets: Array.from({ length: TABLETS }, () => tablets.add(ring)),
        runes: runes.map(q => q.add(ring)),
        halo: halos.add(),
      };
    });
  }
  reset() {
    this.gone.clear();
    for (const c of this.charges) {
      c.away = c.open = c.lift = 0;
      c.since = 9;
    }
    for (const b of this.barrels) {
      b.alive = b.cage.visible = b.core.visible = true;
      b.fuse = -1;
    }
    for (const s of this.shells) {
      s.hp = CFG.shellHP;
      s.hit = 0;
      s.left = PLATES;
      s.body.visible = true;
      for (const p of s.plates) p.visible = true;
    }
    this.deepen(false);
    this.clear(() => false);
  }
  /** Puts out what stands in the lava tunnel, whole, or takes it away. */
  deepen(on: boolean) {
    this.below = on;
    for (const b of this.barrels)
      if (b.deep) {
        b.alive = b.cage.visible = b.core.visible = on;
        b.fuse = -1;
      }
    for (const s of this.shells)
      if (s.deep) {
        s.hp = on ? CFG.shellHP : 0;
        s.body.visible = on;
      }
    for (const c of this.charges)
      if (c.deep) {
        c.away = on ? 0 : 1;
        c.root.visible = c.gem.visible = c.halo.visible = on;
      }
  }
  /** Sets out the desert's own charges, all of them ready. */
  strew(at: readonly THREE.Vector3[], big = BIG) {
    const dry = this.charges.filter(c => c.dry);
    dry.forEach((c, i) => {
        if (i >= at.length) return;
        this.gone.delete(c);
        c.p.copy(at[i]);
        c.away = c.open = 0;
        c.since = 9;
        c.big = big;
        c.root.scale.setScalar(big);
        c.root.visible = c.gem.visible = c.halo.visible = true;
      });
    return dry.slice(0, at.length);
  }
  /** Takes away what stands somewhere, until the next reset: at home, whatever is in front of a portal. */
  clear(here: (p: THREE.Vector3) => boolean) {
    for (const b of this.barrels) if (here(b.p)) b.alive = b.cage.visible = b.core.visible = false;
    for (const s of this.shells)
      if (here(s.p)) {
        s.hp = 0;
        s.body.visible = false;
      }
    this.gone.clear();
    for (const c of this.charges)
      if (c.dry || here(c.p)) {
        this.gone.add(c);
        c.away = 1;
        c.root.visible = c.gem.visible = c.halo.visible = false;
      }
  }
  /** The same for a run that turns into home: each is taken away as its turn comes, or if it has a place there, put out whole again. */
  settle(idle: (p: THREE.Vector3) => boolean): Turn[] {
    const all: Turn[] = [],
      put = (p: THREE.Vector3, seen: () => boolean, show: (on: boolean) => void) =>
        all.push({
          x: p.x,
          z: p.z,
          long: 0,
          go: () => {
            const on = !idle(p),
              was = seen();
            show(on);
            if (on !== was) this.fx.flash(p.x, p.y, p.z, 5, 0.3, 0.7, 1.4, 2);
          },
        });
    for (const b of this.barrels)
      if (!b.deep)
        put(b.p, () => b.alive, on => {
          b.alive = b.cage.visible = b.core.visible = on;
          b.fuse = -1;
        });
    for (const s of this.shells)
      if (!s.deep)
        put(s.p, () => s.hp > 0, on => {
          s.hp = on ? CFG.shellHP : 0;
          s.hit = 0;
          s.left = PLATES;
          s.body.visible = on;
          for (const q of s.plates) q.visible = true;
        });
    for (const c of this.charges) if (c.deep) this.gone.add(c);
    for (const c of this.charges)
      if (!c.deep && !c.dry)
        put(c.p, () => !c.away && !(c.shell && c.shell.hp > 0), on => {
          c.away = on ? 0 : 1;
          c.lift = 0;
          if (on) return void this.gone.delete(c);
          this.gone.add(c);
          c.root.visible = c.gem.visible = c.halo.visible = false;
        });
    return all;
  }
  /** Collected: the crystal goes to the ship, and the stones that circled it are flung wide. */
  take(c: Charge) {
    c.away = CFG.chargeBack;
    c.since = 0;
    const { x, y, z } = c.root.position,
      [r, g, b] = BLUE;
    this.fx.flash(x, y, z, 3.2, 0.16, r, g, b);
    for (let i = 0; i < 26; i++) {
      // a flat wheel of light, thrown off the ring as it lets go
      const a = (i / 26) * TAU,
        v = rand(14, 20);
      this.fx.spark(x + Math.cos(a) * 2, y, z + Math.sin(a) * 2, Math.cos(a + 0.9) * v, rand(-1, 1), Math.sin(a + 0.9) * v, rand(0.3, 0.55), 0.13, r, g, b, 0, 2.5);
    }
  }
  update(dt: number, t: number, ship: THREE.Vector3) {
    this.jars(dt, t);
    for (const s of this.shells) {
      if (s.hp <= 0) continue;
      s.hit = damp(s.hit, 0, 9, dt);
      this.shed(s);
      s.body.scale.setScalar(1 + s.hit * 0.05);
      const pulse = 0.7 + 0.3 * Math.sin(t * 2.4 + s.p.x) + s.hit * 2,
        bare = 1 + (1 - s.left / PLATES) * 0.8;
      for (const p of s.plates) p.data.aRune.set([BLUE[0] * 1.3 * pulse * bare, BLUE[1] * 1.3 * pulse * bare, BLUE[2] * 1.3 * pulse * bare]);
    }
    for (const c of this.charges) if ((!c.deep || this.below) && !this.gone.has(c)) this.charge(c, dt, t, ship);
  }
  /** On the title screen, puts away any charge close to the camera, so that none hangs behind the game's name or the menu. */
  hush(eye: THREE.Vector3 | null) {
    if (!eye) return;
    for (const c of this.charges) {
      if (c.deep) continue;
      const near = c.p.distanceToSquared(eye) < 45 * 45;
      if (near) c.root.visible = false;
      c.gem.visible = c.halo.visible = !near;
    }
  }
  /** Knocks off the plates a shell has lost since last time. */
  private shed(s: Shell) {
    const keep = Math.ceil((PLATES * clamp(s.hp, 0, CFG.shellHP)) / CFG.shellHP);
    while (s.left > keep) {
      const p = s.plates[PLATES - s.left--];
      p.visible = false;
      p.getWorldPosition(_v);
      _d.copy(_v).sub(s.p).setLength(rand(7, 15));
      for (let i = 0; i < 2; i++)
        this.fx.shard(_v.x, _v.y, _v.z, _d.x + rand(-3, 3), _d.y + rand(3, 8), _d.z + rand(-3, 3), rand(0.9, 1.6), rand(0.45, 0.8), 0.72, 0.6, 0.48);
      this.fx.spark(_v.x, _v.y, _v.z, _d.x * 1.5, _d.y * 1.5 + 3, _d.z * 1.5, rand(0.4, 0.7), 0.13, ...BLUE, 8, 1.5);
    }
  }
  /** One charge. Four things to tell apart at a glance: sealed (only its light, through the gaps), ready (crystal lit, five
      runes lit, turning), about to be collected (the claws open for you), and gone (dark, its stones adrift, its runes
      coming back on one by one while a new crystal grows). */
  private charge(c: Charge, dt: number, t: number, ship: THREE.Vector3) {
    const sealed = c.shell !== null && c.shell.hp > 0,
      was = c.away;
    c.away = Math.max(0, c.away - dt);
    c.since += dt;
    const full = 1 - c.away / CFG.chargeBack, // 0 just taken, 1 ready
      ready = c.away === 0,
      gap = c.root.position.distanceTo(ship),
      { fx } = this,
      [r, g, b] = BLUE;
    // one that was sealed in a shell rises to where its stones clear the ground
    if (c.shell) c.lift = sealed ? 0 : damp(c.lift, 1.7, 3, dt);
    const p = c.root.position;
    p.set(c.p.x, c.p.y + c.lift + (sealed ? 0 : Math.sin(t * 1.5 + c.p.x) * 0.35), c.p.z);

    // claws: nearly shut at rest, wide as you come in, flung back when it is taken, shut tight while the new one grows
    const want = ready ? (gap < 30 ? 1 : 0.22) : c.since < 0.7 ? 1.5 : 0;
    c.open = damp(c.open, want, ready ? 5 : c.since < 0.7 ? 16 : 2.5, dt);
    const tidy = ready ? 1 : smooth(0.12, 0.9, full), // how far the stones have come back
      flung = ready ? 0 : Math.exp(-c.since * 1.6) * smooth(0, 0.12, c.since);
    c.turn += dt * (ready ? 0.55 + c.open * 1.3 : 0.25 + flung * 7);
    c.root.visible = !sealed;
    c.gem.visible = c.halo.visible = true;
    if (!sealed) {
      c.root.rotation.y = c.turn * 0.35;
      c.ring.rotation.set(0.42 + Math.sin(t * 0.5 + c.p.z) * 0.12, c.turn, 0.16);
      const inner = ready ? 1 : 0.12 + full * 0.35;
      for (const q of c.claws) {
        q.rotation.z = c.open * 0.4;
        q.data.aRune.set([r * inner, g * inner, b * inner]);
      }
      for (const q of c.caps) q.data.aRune.set([r * inner, g * inner, b * inner]);
      for (let k = 0; k < TABLETS; k++) {
        const s = c.tablets[k],
          loose = 1 - smooth(k / TABLETS, (k + 0.8) / TABLETS, tidy), // each goes home in its turn
          out = loose * 0.55 + flung * (1.7 + (k % 3) * 0.4),
          a = (k / TABLETS) * TAU,
          on = ready || (loose < 0.05 && full > (k + 1) / (TABLETS + 0.5)),
          glow = on ? 0.8 + 0.25 * Math.sin(t * 2.6 - k * 1.25) : 0.06;
        s.rotation.set(loose * Math.sin(t * 0.7 + k * 2) * 0.4 + flung * 3, -a, loose * Math.cos(t * 0.6 + k) * 0.3, 'YXZ');
        // pushed out along its own middle; the block is built already standing at `ORBIT`
        s.position.set(Math.cos(a) * out, loose * Math.sin(k * 2.4) * 0.5, Math.sin(a) * out);
        s.scale.setScalar(1 - flung * 0.6); // the camera is right behind the ship, and must see past them
        s.data.aRune.set([r * glow * 0.9, g * glow * 0.9, b * glow * 0.9]);
        const u = c.runes[k];
        u.position.copy(s.position);
        u.rotation.copy(s.rotation);
        u.scale.copy(s.scale);
        u.tint.setRGB(r * glow, g * glow, b * glow);
      }
    }
    // the crystal
    const gem = c.gem;
    if (c.since < 0.4) {
      const k = c.since / 0.4;
      gem.position.lerpVectors(p, ship, k * k * (3 - 2 * k));
      gem.position.y += Math.sin(k * Math.PI) * 1.2;
      gem.scale.setScalar(Math.max(0.02, 1 - k * 0.85));
      gem.rotation.set(k * 5, t * 9, 0);
      gem.data.aEther.set([0, 1, 0.6]);
      const q = gem.position;
      for (let i = 0; i < 2; i++) fx.spark(q.x, q.y, q.z, rand(-3, 3), rand(-3, 3), rand(-3, 3), rand(0.25, 0.45), 0.12, r, g, b, 0, 2);
      if (c.since + dt >= 0.4)
        for (let i = 0; i < 18; i++) {
          // it is yours: a ring of light closing on the hull
          const a = (i / 18) * TAU;
          fx.spark(q.x + Math.cos(a) * 3.4, q.y + 0.4, q.z + Math.sin(a) * 3.4, -Math.cos(a) * 13, 0, -Math.sin(a) * 13, 0.26, 0.12, r, g, b, 0, 0);
        }
    } else {
      gem.position.copy(p);
      gem.rotation.set(0, -t * 0.8 - c.p.x, sealed ? 0.3 : 0);
      gem.scale.setScalar((sealed ? 1.25 : ready ? 1 + Math.sin(t * 3) * 0.02 : lerp(0.14, 0.92, smooth(0, 1, full))) * smooth(0.4, 0.7, c.since) * c.big);
      gem.data.aEther.set([0, ready ? 1 : full * 0.6, ready && !sealed ? c.open * 0.18 : 0]);
    }
    // its light, which is what shows from far away
    c.halo.position.copy(p);
    c.halo.scale.setScalar(sealed ? 2.5 : c.dry ? c.big * 4.3 : 3.4);
    c.halo.tint.setRGB(0.12, 0.42, 1.9);
    c.halo.data.aGlow[0] = sealed ? 0.9 : ready ? smooth(0.4, 0.9, c.since) * (0.85 + 0.15 * Math.sin(t * 3)) : 0;
    if (was > 0 && ready) {
      // whole again: the claws spring open once and it lights up
      c.open = 1.2;
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU;
        fx.spark(p.x + Math.cos(a) * ORBIT, p.y, p.z + Math.sin(a) * ORBIT, 0, i % 2 ? 7 : -7, 0, rand(0.4, 0.7), 0.1, r, g, b, 0, 2);
      }
    }
    // motes drawn up into it
    if (ready && gap < 160 && Math.random() < dt * (gap < 30 ? 16 : 6)) {
      const a = rand(TAU),
        d = rand(1.6, 2.6);
      fx.spark(p.x + Math.cos(a) * d, p.y + rand(-1.6, 0.6), p.z + Math.sin(a) * d, -Math.sin(a) * 3 - Math.cos(a) * d, rand(0.5, 2), Math.cos(a) * 3 - Math.sin(a) * d, rand(0.4, 0.8), rand(0.06, 0.1), r, g, b, -1, 0.5);
    }
  }
  private jars(dt: number, t: number) {
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const e = b.core.data.aEther,
        hot = b.fuse >= 0 ? 1 : 0;
      e[2] = damp(e[2], hot, 18, dt);
      // once lit it swells and rattles on its foot
      const s = 1 + e[2] * (0.1 + Math.sin(t * 60 + b.p.x) * 0.03);
      b.core.scale.setScalar(s);
      b.cage.scale.setScalar(1 + e[2] * 0.05);
      const k = 0.55 + 0.12 * Math.sin(t * 2.1 + b.p.x) + e[2] * 1.4;
      b.cage.data.aRune.set([GREEN[0] * k, GREEN[1] * k, GREEN[2] * k]);
    }
  }
  /** A jar going up. What was in it leaps out as a crown: eight tongues of ether thrown up and over, falling back in an arc and
      splashing where they land, with the jar's own pieces among them. It has to show the reach of the blast and be seen from
      across the arena without hiding either, so the light is in thin streams and there is no ball of it. */
  gout(p: THREE.Vector3, floor: number) {
    const fx = this.fx,
      R = CFG.barrelBlast,
      [r, g, b] = GREEN,
      turn = rand(TAU);
    fx.flash(p.x, p.y + 0.5, p.z, 3, 0.12, 0.8, 1.1, 0.4);
    if (p.y - floor < R) fx.shock(p.x, floor + 0.5, p.z, R * 1.15, 0.45, r * 0.2, g * 0.2, b * 0.2);
    fx.light(p.x, p.y + 2, p.z, 0xc8ff6a, 80, 0.4);
    for (let n = 0; n < 8; n++) {
      const a = turn + (n / 8) * TAU + rand(-0.12, 0.12),
        reach = R * rand(0.75, 1.05), // where this tongue comes down
        up = rand(15, 21),
        fall = 34,
        air = (2 * up) / fall,
        out = reach / air;
      for (let i = 0; i < 9; i++) {
        // the front of a tongue is thick and bright, its tail thin and dark
        const k = 1 - i * 0.075;
        fx.spark(p.x, p.y + 0.3, p.z, Math.cos(a) * out * k, up * k, Math.sin(a) * out * k, air * rand(0.85, 1), lerp(0.3, 0.1, i / 8), lerp(0.95, 0.14, i / 8), lerp(1.7, 0.6, i / 8), lerp(0.4, 0.08, i / 8), fall, 0);
      }
    }
    for (let i = 0; i < 14; i++) {
      // the column up the middle, straight and quick, and gone first
      fx.spark(p.x + rand(-0.3, 0.3), p.y, p.z + rand(-0.3, 0.3), rand(-1.5, 1.5), rand(14, 34), rand(-1.5, 1.5), rand(0.3, 0.5), rand(0.12, 0.2), 0.9, 1.7, 0.5, 30, 0.5);
    }
    for (let i = 0; i < 9; i++) {
      const a = rand(TAU),
        v = rand(6, 17),
        gilt = i % 3 === 0;
      fx.shard(p.x, p.y, p.z, Math.cos(a) * v, rand(6, 17), Math.sin(a) * v, rand(0.9, 1.6), rand(0.25, 0.5), gilt ? 1 : 0.7, gilt ? 0.62 : 0.6, gilt ? 0.18 : 0.48);
    }
    for (let i = 0; i < 4; i++) fx.puff(p.x, p.y, p.z, rand(-6, 6), rand(2, 8), rand(-6, 6), rand(0.5, 0.9), rand(0.7, 1.3), 0.42, 0.5, 0.3);
  }
}
