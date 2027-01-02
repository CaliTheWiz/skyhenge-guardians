/* SKYHENGE GUARDIANS / lagoon.ts
   What Icehenge was before, and is again once its octopus is free: a warm shallow sea over a reef, out past the ring, where the great wave lets a ship go (breaker.ts). Its sand is one
   sheet, which comes up out of the water here and there, and rock stands on that with corals all over it. One can fly over it and down into it anywhere. The corals themselves and
   the fish are those of icereef.ts. */
import * as THREE from 'three';
import { clamp, seeded, smooth } from './config';
import { RING, START } from './icefield';
import { GL_SHORE, SEA } from './icelook';
import { bend } from './breaker';
import { noise } from './icework';
import type { Air } from './icelook';
import type { IceReef } from './icereef';
import type { Making } from './making';

/** From where to where along the way it goes, and how far to each side one may fly. */
export const LAGOON = { from: RING.s - 330, to: 9500, wide: 640, mid: 8750 } as const;
/** The islands: how far to the side and along, how wide, and how high. */
const CAYS: readonly (readonly [x: number, s: number, r: number, high: number])[] = [
  [-210, 8500, 92, 9],
  [265, 8690, 120, 12],
  [-420, 8900, 130, 11],
  [60, 9170, 105, 10],
  [470, 9120, 80, 7],
  [-90, 9420, 120, 9],
  [520, 8280, 90, 8],
  [-500, 8180, 100, 8],
  [-330, 7300, 90, 7],
  [360, 6900, 80, 6],
];
/** The octopus goes round one of them, in water that is deep enough for it: where that is, and how far round. */
export const ROUND = { x: 265, s: 8690, r: 228 } as const;
const channel = (x: number, s: number) => smooth(100, 38, Math.abs(Math.hypot(x - ROUND.x, s - ROUND.s) - ROUND.r));
/** How high the sand is. */
export const sand = (x: number, z: number) => {
  const s = START - z,
    // it is deep by the ring, where the ice was, and past the edge of the reef
    deep = smooth(6500, 5700, s) + smooth(520, 900, Math.abs(x)) + smooth(9350, 9800, s);
  let y = -31 + 15 * (noise(x * 0.0085 + 3, 4, s * 0.0085) - 0.5) * 2 + 4 * (noise(x * 0.031, 9, s * 0.031) - 0.5) * 2 - 52 * Math.min(deep, 1.2);
  for (const [cx, cs, r, high] of CAYS) {
    const d = Math.hypot(x - cx, (s - cs) * 1.15) / r + (noise(x * 0.02, 17, s * 0.02) - 0.5) * 0.5;
    if (d < 2.1) y = Math.max(y, high * (1 - 1.05 * d * d) - 3.5 * smooth(0.7, 2, d) * d);
  }
  // the ring of stones stands on a flat of its own, with the hole in the middle that the octopus came out of
  const r = Math.hypot(x, s - RING.s) + (noise(x * 0.018, 2, s * 0.018) - 0.5) * 60,
    flat = smooth(420, 325, r) * smooth(150, 190, r);
  if (flat > 0) y += (-9.5 + 3 * (noise(x * 0.04, 6, s * 0.04) - 0.5) - y) * flat;
  return SEA + y - 46 * channel(x, s);
};

export class Lagoon {
  readonly root = new THREE.Group();

  constructor(
    private readonly air: Air,
    private readonly reef: IceReef,
  ) {
    this.root.visible = false;
  }
  *raise(): Making<void> {
    const W = 1900,
      FROM = 4700,
      TO = 9900,
      NX = 76,
      NZ = 206,
      pos = new Float32Array((NX + 1) * (NZ + 1) * 3),
      nor = new Float32Array((NX + 1) * (NZ + 1) * 3),
      idx: number[] = [],
      n = new THREE.Vector3();
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const k = (j * (NX + 1) + i) * 3,
          u = (i / NX) * 2 - 1,
          x = u * (0.6 + 0.4 * u * u) * (W / 2), // closer together in the middle
          z = START - (FROM + ((TO - FROM) * j) / NZ);
        pos.set([x, sand(x, z), z], k);
        n.set(sand(x - 4, z) - sand(x + 4, z), 8, sand(x, z - 4) - sand(x, z + 4)).normalize().toArray(nor, k);
        if (i < NX && j < NZ) {
          const a = k / 3,
            b = a + NX + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      if (j % 24 === 23) yield;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.air.u,
        vertexShader: 'varying vec3 vO, vN; void main(){ vO = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
        fragmentShader: /* glsl */ `
          varying vec3 vO, vN; ${GL_SHORE}
          void main(){
            float a = texture2D(uPage, vO.xz * .0043).r, b = texture2D(uPage, vO.xz * .031).r, f = texture2D(uPage, vO.xz * .17).b, rip = sin((vO.x + vO.z * .35 + (b - .5) * 46.) * .55) * .5 + .5; float h = vO.y - ${SEA.toFixed(1)};
            vec3 c = mix(vec3(.72, .62, .44), vec3(.98, .90, .72), smoothstep(.35, .65, a) * .6 + f * .4) * (.86 + .14 * rip); c = mix(c, vec3(.20, .30, .16), smoothstep(.50, .60, texture2D(uPage, vO.xz * .0071 + .4).r) * smoothstep(-6., -14., h) * .75);
            // grass where the sea does not get to
            c = mix(c, mix(vec3(.16, .30, .07), vec3(.36, .48, .14), b), smoothstep(3.6, 6.5, h + (b - .5) * 6.)); vec3 N = normalize(vN + vec3((b - .5) * .3, 0., (rip - .5) * .14));
            gl_FragColor = vec4(shored(c, vO, N, vec3(0.)), 1.);
          }`,
      }),
    );
    this.root.add(m);
    yield;
    // heads of rock: everywhere, but never where the wave comes through, and some of them stand high out of the sea
    const q = seeded(3107),
      spots: [number, number, number, number][] = [];
    for (let i = 0; i < 900 && spots.length < 130; i++) {
      const s = 5950 + q() * 3600,
        x = (q() * 2 - 1) * 640,
        way = s < 8250 && Math.abs(x - bend(s)) < 150,
        high = !way && q() < 0.3,
        r = high ? 26 + q() * 30 : 18 + q() * 26,
        floor = sand(x, START - s) - SEA;
      if (floor > -7 || channel(x, s) > 0.05 || spots.some(([a, b, c]) => Math.hypot(a - x, b - (START - s)) < (c + r) * 1.15 + 26)) continue;
      const h = high ? -floor + 18 + q() * 46 : Math.min(-floor * (0.5 + q() * 0.45), -floor - 4);
      spots.push([x, START - s, r, clamp(h / 0.9, 8, 130)]);
    }
    this.reef.grow(sand, spots);
    yield;
  }
  show(on: boolean) {
    this.root.visible = on;
    this.reef.out = on;
    this.reef.bare(on);
  }
}
