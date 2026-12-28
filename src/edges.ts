/* SKYHENGE GUARDIANS / edges.ts
   Where the map stops, and the clouds that hide it. Two places used to end in a ruled line: the far rim of the cloud sea, and
   the top of the canyon walls, which is flat because the sealed clouds sit right on it.
     MELT     how far out the cloud sea turns into sky (config.ts, used by its shader in textures.ts)
     banks    great cumulus standing round the horizon, so that what you see out there is cloud and not a rim
     sill     the cloud layer sagging over the canyon's rim, in the same heaps that hang from the rest of it
     Curtain  mist spilling from under that a little way down the walls, so that rock turns into cloud with no line between */
import * as THREE from 'three';
import { CFG, TAU, seeded } from './config';
import { TIME } from './textures';
import { clear } from './sight';

type Floor = (x: number, z: number) => number;
/** One lobe of a cloud: where, how wide, how tall, which way round. */
export type Lobe = [x: number, y: number, z: number, wide: number, tall: number, turn: number];
/** Two rings of cloud banks beyond the last islands. Each bank is wide at the foot and piles up toward its middle, and the far
    ring stands behind the gaps of the near one. */
export function banks(): Lobe[] {
  const rng = seeded(4407),
    out: Lobe[] = [];
  for (const [many, near, deep, size, rise] of [
    [17, 610, 90, 66, 0.7],
    [21, 810, 130, 104, 0.95],
  ])
    for (let k = 0; k < many; k++) {
      const a = ((k + rng() * 0.6) / many) * TAU,
        d = near + rng() * deep,
        S = size * (0.75 + rng() * 0.5),
        heap = rise * (0.45 + rng() * 0.75), // some lie low, some tower
        along = [-Math.sin(a), Math.cos(a)];
      for (let j = 0; j < 7; j++) {
        const top = j > 4, // five along the foot, two piled on them
          s = S * (top ? 0.72 - (j - 5) * 0.2 : 1 - Math.abs(j - 2) * 0.17) * (0.85 + rng() * 0.3),
          side = top ? (rng() - 0.5) * S * 0.9 : (j - 2) * S * 0.8,
          back = (rng() - 0.5) * S * 0.7;
        out.push([
          Math.cos(a) * (d + back) + along[0] * side,
          CFG.seaY - 4 + (top ? S * heap * (0.55 + (j - 5) * 0.4) : 0),
          Math.sin(a) * (d + back) + along[1] * side + CFG.middle,
          s,
          s * (top ? 0.75 : 0.42 + heap * 0.3),
          rng() * TAU,
        ]);
      }
    }
  return out;
}

/** How far out from the middle the canyon's wall reaches a height, in a direction. */
const wallAt = (floor: Floor, a: number, y: number) => {
  let d = 250;
  while (d < 470 && floor(Math.cos(a) * d, Math.sin(a) * d + CFG.middle) < y) d += 3;
  return d;
};
/** Heaps of cloud lying along the top of the canyon walls, in two rows so that no gap lines up with another. */
export function sill(floor: Floor): Lobe[] {
  const rng = seeded(7193),
    out: Lobe[] = [];
  for (const [many, back, size] of [
    [104, 4, 17],
    [84, 27, 24],
  ])
    for (let k = 0; k < many; k++) {
      const a = ((k + rng() * 0.5) / many) * TAU,
        s = size * (0.8 + rng() * 0.55),
        d = wallAt(floor, a, -52) + back + (rng() - 0.5) * 8;
      // their tops stay sunk in the cloud layer: from above they would be a string of beads round the map
      out.push([Math.cos(a) * d, CFG.seaY - 6 - s * 0.62 - rng() * 3, Math.sin(a) * d + CFG.middle, s, s * 0.55, rng() * TAU]);
    }
  return out;
}

const ROUND = 160, // steps round the rim
  // rows from the wispy hem to where it joins the clouds: height, and metres in front of the rock
  ROWS: readonly [y: number, out: number][] = [
    [-86, 5],
    [-74, 9],
    [-62, 13],
    [-52, 17],
    [-43, 26],
    [-33, 44],
  ],
  PARTS = 8;
/** `floor` is the height of the canyon's rock at a point. The curtain hangs a little way in front of it all the way round. */
export class Curtain {
  private readonly parts: THREE.Mesh[] = [];

  constructor(parent: THREE.Object3D, floor: Floor) {
    // how far out the wall is at each row's height, evened out round the ring so that it hangs in folds and not in spikes
    const reach = ROWS.map(([y, out]) => {
        const raw = Array.from({ length: ROUND }, (_, i) => {
          const a = (i / ROUND) * TAU;
          return wallAt(floor, a, Math.min(y, -50)) - out;
        });
        // never behind the rock beside it: the nearest of its neighbours, then an average of those
        const near = raw.map((_, i) => Math.min(...[-2, -1, 0, 1, 2].map(k => raw[(i + k + ROUND) % ROUND])));
        return near.map((_, i) => [-2, -1, 0, 1, 2].reduce((s, k) => s + near[(i + k + ROUND) % ROUND], 0) / 5);
      }),
      mat = curtainMaterial(),
      step = ROUND / PARTS;
    for (let part = 0; part < PARTS; part++) {
      const pos: number[] = [],
        hang: number[] = [],
        index: number[] = [];
      for (let i = 0; i <= step; i++) {
        const n = (part * step + i) % ROUND,
          a = (n / ROUND) * TAU;
        ROWS.forEach(([y], r) => {
          const d = reach[r][n];
          pos.push(Math.cos(a) * d, y, Math.sin(a) * d + CFG.middle);
          hang.push((part * step + i) / ROUND, r / (ROWS.length - 1));
          if (i < step && r < ROWS.length - 1) {
            const o = i * ROWS.length + r,
              q = o + ROWS.length;
            index.push(o, o + 1, q, q, o + 1, q + 1);
          }
        });
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('aHang', new THREE.Float32BufferAttribute(hang, 2));
      g.setIndex(index);
      g.computeBoundingSphere();
      g.boundingSphere!.radius += 6;
      const m = new THREE.Mesh(g, mat);
      m.renderOrder = -1; // behind everything else that can be seen through
      parent.add(m);
      this.parts.push(m);
    }
  }
  /** Skips the stretches that the cloud layer shuts off. */
  hide() {
    for (const m of this.parts) {
      const { center: c, radius: r } = m.geometry.boundingSphere!;
      m.visible = clear(c.x, c.z, r, ROWS[0][0], CFG.seaY - 1);
    }
  }
}
const curtainMaterial = () => {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
    uniforms: THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    vertexShader: `
      uniform float uTime;
      attribute vec2 aHang; // how far round the rim, 0 to 1, and how high, 0 at the hem
      varying vec2 vHang;
      varying float vNear;
      #include <fog_pars_vertex>
      void main(){
        vHang=aHang;
        vec3 p=position;
        float a=aHang.x*${TAU.toFixed(5)};
        p.xz-=vec2(cos(a),sin(a))*(sin(a*23.+uTime*.21)+sin(a*41.-uTime*.17+aHang.y*3.))*1.6*(1.-aHang.y); // it breathes
        vec4 mvPosition=viewMatrix*vec4(p,1.);
        vNear=smoothstep(3.,22.,length(mvPosition.xyz)); // no white-out for a ship that flies into it
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vHang;
      varying float vNear;
      #include <fog_pars_fragment>
      float cell(vec2 i,float per){ return fract(sin(mod(i.x,per)*127.1+i.y*311.7)*43758.5453); }
      /** Noise that comes round again after "per" cells, so that the ring meets itself. */
      float ring(vec2 p,float per){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(cell(i,per),cell(i+vec2(1.,0.),per),f.x),mix(cell(i+vec2(0.,1.),per),cell(i+vec2(1.,1.),per),f.x),f.y);
      }
      void main(){
        vec2 q=vec2(vHang.x*80., vHang.y*2.4+uTime*.03); // cells of about 30 m, sinking slowly down the rock
        float n=ring(q,80.)*.56+ring(q*vec2(2.,1.7)+vec2(0.,uTime*.03),160.)*.29+ring(q*vec2(5.,3.9)+vec2(0.,uTime*.05),400.)*.15;
        float a=smoothstep(.22,1.,vHang.y*1.1-.30+n)*smoothstep(0.,.2,vHang.y)*smoothstep(1.,.76,vHang.y); // thin at both ends, or its top is a line of its own along the ceiling
        vec3 c=mix(vec3(.62,.42,.44),vec3(.37,.20,.29),smoothstep(.45,1.,vHang.y)*.8)*(.72+n*.5);
        gl_FragColor=vec4(mix(c,c*vec3(.45,.35,.75),fogColor.r), a*vNear);
      #include <fog_fragment>
      }
    `,
  });
  m.uniforms.uTime = TIME;
  return m;
};
