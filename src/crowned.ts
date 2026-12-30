/* SKYHENGE GUARDIANS / crowned.ts
   The void's crystals: a cut stone of pink light in a crown of dark horns, with gold along the edges and blades that circle it. They are the same in every world, so whoever has
   broken one knows the next. The crown shows what has been done to it: it opens, and loses its plates one after another, until the stone goes. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, damp } from './config';
import { REGAL, patinaMaterial } from './patina';
import { soften } from './smooth';
import { SURFACE, TIME } from './textures';
import { REGALIA, carving, gem, gemMaterial, plate, setting } from './titan';
import { M, PropBatch, planarUV } from './world';
import type { ShaderPatch } from './types';
import type { Prop } from './world';

/** What every crystal of the void is made of, in any world: a cut stone in a crown of dark horns with gold edges, and the blades that circle it. The crown takes `aState`: how far
    it stands open, how far it has cracked, and how hard it was hit just now. `patch` is for the air of a world, and `fine` for one that is drawn many times as large. */
export function crownOf(patch: ShaderPatch | null = null, key = '', fine = 1) {
  // a crown of horns, with the wheel's broken arcs about it
  const g = setting();
  planarUV(g, SURFACE.obsidian.scale * fine);
  g.setAttribute('normal', new THREE.BufferAttribute(soften(g.attributes.position.array), 3));
  carveGeometry(g, 0.12, 44);
  const core = gem(1.9);
  core.scale(1.72, 1.72, 1.72);
  // the blades that circle it: a spearhead of the same stone, gold at the point
  const spear = carving(78);
  for (const y of [0, Math.PI])
    plate(spear, [[0, -1.5], [0.5, -0.5], [0.42, 0.5], [0, 1.7], [-0.42, 0.5], [-0.5, -0.5]], M(0, 0, 0, 0, y), { deep: 0.34, rim: 0.17, colour: REGALIA.plate });
  const sat = carveGeometry(spear.build(), 0.08);
  const satM = patinaMaterial('obsidian', { envMapIntensity: 2 }, REGAL, patch, `prop${key}`);
  // cracked shells lose plates and splay open; every crystal carries its own open / crack / hit values
  const shellM = patinaMaterial(
    'obsidian',
    { envMapIntensity: 2 },
    REGAL,
    s => {
      s.vertexShader =
        'attribute vec3 aDir, aState; varying float vIn, vHit;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `
            float plate = fract(sin(dot(aDir, vec3(12.99,78.23,37.72)))*43758.5);
            float gone = step(plate, aState.y*.42);
            vec3 transformed = position*(1.-gone) + aDir*(aState.x + aState.y*(.35+plate*1.5));
            vIn = max(0., -dot(normal, normalize(vec3(position.x, .001, position.z)))) * smoothstep(3.4, 1.4, length(position - vec3(0.,.3,0.)))*smoothstep(2.9,2.2,length(position.xz));
            vHit = aState.z;
          `,
        );
      s.fragmentShader =
        'varying float vIn, vHit;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance += vec3(2.3,.28,.95)*vIn*.55 + vec3(1.6,.8,1.)*vHit*.6;',
        );
      patch?.(s);
    },
    `crystal${key}`,
  );
  return { crown: g, crownM: shellM, stone: core, blade: sat, bladeM: satM };
}
/** Those of a world that are far larger than Skyhenge's, and hang wherever they are put. */
export class Crowned {
  private readonly all: { crown: Prop; stone: Prop; blades: Prop[]; open: number }[];

  /** `patch` puts the air of the world before them, `key` names it, and `stoneM` is a stone that has it. */
  constructor(root: THREE.Object3D, n: number, private readonly blades = 0, patch: ShaderPatch | null = null, key = '', stoneM: THREE.Material = gemMaterial()) {
    const { crown, crownM, stone, blade, bladeM } = crownOf(patch, key, 2.5),
      crowns = new PropBatch(root, crown, crownM, n, { data: { aState: 3 }, still: false, own: true }),
      stones = new PropBatch(root, stone, stoneM, n, { tint: true, still: false }),
      round = blades ? new PropBatch(root, blade, bladeM, n * blades, { still: false }) : null;
    this.all = Array.from({ length: n }, () => ({ crown: crowns.add(), stone: stones.add(), blades: Array.from({ length: blades }, () => round!.add()), open: 0 }));
  }
  hide(i: number) {
    const c = this.all[i];
    c.crown.visible = c.stone.visible = false;
    for (const b of c.blades) b.visible = false;
    c.open = 0;
  }
  /** Where one is, which way up, how large, what it has left from 1 to 0, and how hard it was hit just now. */
  show(i: number, dt: number, at: THREE.Vector3, up: THREE.Quaternion, size: number, left: number, hit: number) {
    const c = this.all[i],
      t = TIME.value,
      beat = (0.5 + 0.5 * Math.sin(t * 3.1 + i * 1.7)) ** 3,
      state = c.crown.data.aState,
      k = 1 + beat * 0.45 + c.open * 0.7 + hit * 1.6;
    c.open = damp(c.open, left < 1 ? 0.3 + 0.7 * (1 - left) : 0, 16, dt);
    c.crown.visible = c.stone.visible = true;
    c.crown.position.copy(at);
    c.stone.position.copy(at);
    c.crown.quaternion.copy(up).multiply(_q.setFromAxisAngle(UP, t * 0.4 + i));
    c.stone.quaternion.copy(up).multiply(_q.setFromAxisAngle(UP, t * (0.5 + c.open * 1.5) + i));
    state[0] = beat * 0.1 + c.open * 0.18 + hit * 0.3;
    state[1] = c.open;
    state[2] = hit;
    c.crown.scale.setScalar(size * (1 + hit * 0.07));
    c.stone.scale.setScalar(size * (0.86 + beat * 0.1 + c.open * 0.34));
    c.stone.tint.setRGB(2.3 * k, 0.28 * k + hit * 1.4, 0.95 * k + hit * 1.4);
    c.blades.forEach((b, j) => {
      const a = t * 0.9 + (j / this.blades) * TAU + i;
      b.visible = true;
      b.position.set(Math.cos(a) * 7.4, Math.sin(t * 2 + j * 2) * 0.5 - 0.6, Math.sin(a) * 7.4).multiplyScalar(size).applyQuaternion(up).add(at);
      b.quaternion.copy(up).multiply(_q.setFromEuler(_e.set(t * 1.4 + j, t * 2, 0)));
      b.scale.setScalar(size);
    });
  }
}
const UP = new THREE.Vector3(0, 1, 0),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler();
