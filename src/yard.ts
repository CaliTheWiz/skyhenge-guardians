/* SKYHENGE GUARDIANS / yard.ts
   What every hull is built with: faceted solids, wing panels, and the Yard that sorts them into meshes by material. */
import * as THREE from 'three';
import { hash2, lerp, seeded } from './config';
import { SURFACE, TIME } from './textures';
import { Voxels, dressGeometry, glowOn } from './bake';
import { GeoBatch } from './world';
import { layerOf, paintHides } from './hulls';
import { BOW } from './smooth';
import type { Hide } from './hulls';
import type { Hull, HullMaterials, HullMotion, Part, Pod, RGB } from './types';

export type Paint = (c: THREE.Color, i: number, j: number) => void;
const _c = new THREE.Color(),
  _mid = new THREE.Vector3(),
  _u = new THREE.Vector3(),
  _w = new THREE.Vector3(),
  _n = new THREE.Vector3();
export const sides = [-1, 1] as const;
/** Lets some parts of a piece wear another surface than the rest of the hull. */
export const wear = (b: GeoBatch, kind: Hide, fill: () => void) => {
  const was = b.hide;
  b.hide = layerOf(kind);
  fill();
  b.hide = was;
};

/** Adds a convex solid from corner points, turning every face outward. */
export function facets(
  b: GeoBatch,
  pts: THREE.Vector3[],
  faces: readonly (readonly [number, number, number])[],
  hex: number,
  vary = 0.08,
) {
  _mid.set(0, 0, 0);
  for (const p of pts) _mid.addScaledVector(p, 1 / pts.length);
  faces.forEach(([i, j, k], n) => {
    const p = pts[i],
      q = pts[j],
      r = pts[k];
    _n.crossVectors(_u.subVectors(q, p), _w.subVectors(r, p));
    _u.copy(p).add(q).add(r).divideScalar(3).sub(_mid);
    _c.setHex(hex).multiplyScalar(1 + (hash2(n + pts[0].x * 7, pts[1].z * 3) - 0.5) * 2 * vary);
    if (_n.dot(_u) >= 0) b.tri(p, q, r, _c);
    else b.tri(p, r, q, _c);
  });
}
/** A feather, horn or fin: a long faceted kite that starts at the origin and runs back along +z. */
export function blade(
  b: GeoBatch,
  length: number,
  width: number,
  thick: number,
  hex: number,
  at: THREE.Matrix4,
  bend = 0,
  belly = 0.36,
) {
  const z = length * belly,
    pts = [
      [0, 0, 0],
      [-width / 2, bend * 0.2, z],
      [width / 2, bend * 0.2, z],
      [0, thick + bend * 0.2, z * 0.9],
      [0, -thick * 0.5 + bend * 0.2, z * 0.9],
      [0, bend, length],
    ].map(([x, y, q]) => new THREE.Vector3(x, y, q).applyMatrix4(at));
  facets(
    b,
    pts,
    [
      [0, 1, 3],
      [0, 3, 2],
      [1, 5, 3],
      [3, 5, 2],
      [0, 4, 1],
      [0, 2, 4],
      [1, 4, 5],
      [4, 2, 5],
    ],
    hex,
  );
}
const _Z = new THREE.Vector3(0, 0, 1);
/** A place, with +z turned to point along `x, y, z`: for horns, legs and anything else that points somewhere. */
export const toward = (px: number, py: number, pz: number, x: number, y: number, z: number) =>
  new THREE.Matrix4()
    .makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(_Z, new THREE.Vector3(x, y, z).normalize()))
    .setPosition(px, py, pz);
/** One stretch of a flat wing between two chords: x, leading z, trailing z, thickness and height at each end. */
export type Chord = readonly [x: number, lead: number, trail: number, thick: number, y: number];
export function panel(b: GeoBatch, k: number, a: Chord, c: Chord, top: number, under: number) {
  const ends = [a, c].map(([x, l, t, h, y]) => {
    const m = lerp(l, t, 0.38);
    return [
      new THREE.Vector3(k * x, y, l),
      new THREE.Vector3(k * x, y + h, m),
      new THREE.Vector3(k * x, y, t),
      new THREE.Vector3(k * x, y - h * 0.7, m),
    ];
  });
  const [p, q] = ends,
    pts = [...p, ...q];
  facets(b, pts, [[0, 1, 4], [1, 5, 4], [1, 2, 5], [2, 6, 5]], top); // prettier-ignore
  facets(b, pts, [[0, 4, 3], [3, 4, 7], [3, 7, 2], [2, 7, 6], [0, 3, 1], [1, 3, 2], [4, 5, 7], [5, 6, 7]], under); // prettier-ignore
}
/** What one corner of a bending piece hangs on: a bone, the next one, and how far it is from the first to the second. */
export type Hold = (p: THREE.Vector3) => readonly [bone: number, next: number, share: number];
/** Collects one hull: `on(parent)` opens batches for a moving piece, `seal` turns them into meshes. */
export class Yard {
  readonly group = new THREE.Group();
  readonly pods: Pod[] = [];
  private readonly skin: THREE.Mesh[] = [];
  private readonly lamps: THREE.Mesh[] = [];
  private readonly mats: HullMaterials;
  private seed = 5;
  private readonly skinned: number;
  /** `skin` is the surface its painted parts wear, unless a piece asks for another with `wear`. */
  constructor(mats: HullMaterials, skin: Hide = 'worn') {
    this.mats = mats;
    this.skinned = layerOf(skin);
  }
  private dye(b: Record<keyof HullMaterials, GeoBatch>) {
    b.paint.hide = this.skinned;
    b.gold.hide = layerOf('beaten');
    b.paint.along = b.gold.along = true;
  }
  hinge(x = 0, y = 0, z = 0, parent: THREE.Object3D = this.group) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  }
  /** `shade` names the materials that throw a shadow. A hull of many small moving pieces should throw few. */
  piece(
    parent: THREE.Object3D,
    fill: (b: Record<keyof HullMaterials, GeoBatch>) => void,
    shade: readonly (keyof HullMaterials)[] = ['paint', 'gold', 'gem', 'film'],
  ) {
    const batch = () => new GeoBatch(seeded(this.seed++), SURFACE.metal.scale),
      b = { paint: batch(), gold: batch(), gem: batch(), film: batch(), glow: batch() };
    this.dye(b);
    fill(b);
    for (const k of ['paint', 'gold', 'gem', 'film', 'glow'] as const) {
      b[k].lit = k !== 'glow';
      b[k].round = b[k].lit ? BOW : 0;
      const g = b[k].build(true);
      if (!g.attributes.position.count) continue;
      const m = new THREE.Mesh(g, this.mats[k]);
      m.castShadow = shade.includes(k);
      m.receiveShadow = k === 'paint' || k === 'gold';
      if (k === 'film') m.renderOrder = 1;
      parent.add(m);
      if (k !== 'glow') this.skin.push(m);
      else this.lamps.push(m);
    }
  }
  /** One piece that bends: a skin over `bones`, which must stand in their rest pose. `fill` builds it in that pose. Everything
      it adds follows whatever it last told `bind`: for each corner, the bone it hangs on, the next one along, and how far it
      is from the first to the second. However many bones there are, it is drawn once for each material. */
  pelt(
    bones: THREE.Bone[],
    fill: (b: Record<keyof HullMaterials, GeoBatch>, bind: (to: Hold) => void) => void,
    shade: readonly (keyof HullMaterials)[] = ['paint'],
  ) {
    const batch = () => new GeoBatch(seeded(this.seed++), SURFACE.metal.scale),
      b = { paint: batch(), gold: batch(), gem: batch(), film: batch(), glow: batch() },
      kinds = ['paint', 'gold', 'gem', 'film', 'glow'] as const,
      ties = (this.dye(b), kinds).map(() => ({ at: [] as number[], share: [] as number[] })),
      p = new THREE.Vector3();
    let to: Hold = () => [0, 0, 0];
    const tie = () =>
      kinds.forEach((k, n) => {
        const { at, share } = ties[n],
          pos = b[k].pos;
        for (let i = (at.length / 4) * 3; i < pos.length; i += 3) {
          const [q, r, f] = to(p.set(pos[i], pos[i + 1], pos[i + 2]));
          at.push(q, r, 0, 0);
          share.push(1 - f, f, 0, 0);
        }
      });
    fill(b, next => {
      tie();
      to = next;
    });
    tie();
    this.group.updateMatrixWorld(true);
    const frame = new THREE.Skeleton(bones);
    kinds.forEach((k, n) => {
      const g = b[k].build(true);
      if (!g.attributes.position.count) return;
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(ties[n].at, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(ties[n].share, 4));
      const m = new THREE.SkinnedMesh(g, this.mats[k]);
      m.castShadow = shade.includes(k);
      m.receiveShadow = k === 'paint' || k === 'gold';
      m.frustumCulled = false; // it is the player's own ship, and its reach changes with every bend
      if (k === 'film') m.renderOrder = 1;
      this.group.add(m);
      m.updateMatrixWorld(true);
      m.bind(frame, m.matrixWorld);
      if (k !== 'glow') this.skin.push(m); // its lights are left out of the bake: they move, and what they lit would not
    });
  }
  /** Where aether runs out: a wisp that lengthens with speed. There are always two. */
  vent(k: number, x: number, y: number, z: number, size: number, parent: THREE.Object3D = this.group) {
    const grp = this.hinge(k * x, y, z, parent),
      geo = new THREE.ConeGeometry(0.33, 1, 12, 6, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    grp.scale.setScalar(size);
    const fm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending, // laid over the picture, so that a dark hull's colours show against a bright sky
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime: TIME, uC: { value: new THREE.Color() }, uE: { value: new THREE.Color() }, uL: { value: 1 } },
      vertexShader: `
        uniform float uTime,uL;
        varying float vZ;
        varying vec3 vN,vV;
        void main(){
          vZ=position.z;
          vec3 p=position;
          p.xy*=1.+sin(uTime*21.+p.z*11.)*.12*p.z+.22*sin(p.z*3.14);
          p.z*=uL*(1.+sin(uTime*37.)*.04);
          p.xy+=vec2(sin(uTime*9.+p.z*2.4),cos(uTime*7.+p.z*2.))*.09*position.z*position.z*uL;
          vec4 m=modelViewMatrix*vec4(p,1.);
          vN=normalize(normalMatrix*normal);
          vV=normalize(-m.xyz);
          gl_Position=projectionMatrix*m;
        }
      `,
      fragmentShader: `
        uniform vec3 uC,uE;
        varying float vZ;
        varying vec3 vN,vV;
        void main(){
          float f=abs(dot(normalize(vN),normalize(vV)));
          float q=clamp(1.-vZ,0.,1.); // along the rim of a cone seen edge on, vZ can come in far below zero, and q is raised to the 7th
          float body=q*q*pow(f,1.6);
          vec3 c=mix(uE,uC,smoothstep(.25,.8,q));
          gl_FragColor=vec4(c*body+vec3(.3)*pow(q,7.)*pow(f,1.6),body*.6);
        }
      `,
    });
    grp.add(new THREE.Mesh(geo, fm));
    this.pods.push({ grp, fm, s: k });
  }
  /** Shade where parts meet, sharp edges to wear, and the reach of the hull's own glowing strips, all at rest pose. The pose
      is noted now; the work waits until the hull is first flown, so loading pays for one ship and not for all of them. */
  private bake() {
    const solid = this.skin.filter(m => m.material !== this.mats.film),
      soups = solid.map(placed),
      lamps = this.lamps.flatMap(m => Array.from(placed(m)));
    let todo = true;
    return () => {
      if (!todo) return;
      todo = false;
      if (!soups.length) return; // it is made of light alone
      const all = new Float32Array(soups.reduce((n, s) => n + s.length, 0));
      let o = 0;
      for (const s of soups) {
        all.set(s, o);
        o += s.length;
      }
      for (const m of solid) paintHides(m.geometry);
      const v = Voxels.around(all, 0.08);
      v.addTriangles(all);
      solid.forEach((m, i) => {
        if (m.material !== this.mats.paint && m.material !== this.mats.gold) return;
        dressGeometry(m.geometry, {
          edge: m.material === this.mats.gold ? 0.05 : 0.1,
          shade: v.shadeMesh(soups[i], undefined, 7),
          glow: glowOn(soups[i], lamps, 1.6),
        });
      });
      soups.length = lamps.length = 0;
    };
  }
  done(gun: RGB, flex: (m: HullMotion) => void, mouth?: THREE.Object3D): Hull {
    flex({ t: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, sail: 1, tack: 0, brink: 0, shown: false, dt: 0 });
    this.group.updateMatrixWorld(true);
    const holo: Part[] = this.skin.map(m => [m.geometry, m.matrixWorld.clone()] as const);
    return { group: this.group, pods: this.pods, holo, gun, mouth, flex, dress: this.bake() };
  }
}
/** Every corner of a mesh where it sits in the finished hull, as one flat list. */
const placed = (m: THREE.Mesh) => {
  const p = m.geometry.attributes.position.clone().applyMatrix4(m.matrixWorld);
  return p.array as Float32Array;
};
export const mottled =
  (pick: (i: number, a: number) => number): Paint =>
  (c, i, j) =>
    c.setHex(pick(i, (j + 1) / 16)).multiplyScalar(0.95 + hash2(i, j) * 0.1);

const AFT = new THREE.Vector3(0, 0, 1);
/** A place, with +z turned to point along `d`. */
export const along = (p: THREE.Vector3, d: THREE.Vector3) => new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(AFT, d.clone().normalize())).setPosition(p);
/** A bar from `a` to `c`, `r0` thick at `a` and `r1` at `c`. */
export const rod = (to: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r0: number, r1 = r0, n = 5) => {
  const d = c.clone().sub(a);
  to.add(new THREE.CylinderGeometry(r1, r0, d.length(), n).rotateX(Math.PI / 2), along(a.clone().add(c).multiplyScalar(0.5), d), 0xffffff);
};
/** Lightning over a set of gaps, drawn three ways that take turns. */
export function arcs(y: Yard, at: THREE.Object3D, gaps: readonly (readonly [THREE.Vector3, THREE.Vector3])[], thick = 0.035, wild = 0.13) {
  const rand = seeded(gaps.length * 31 + 7),
    shapes = [0, 1, 2].map(() => {
      const g = y.hinge(0, 0, 0, at);
      y.piece(g, b => {
        for (const [p, q] of gaps) {
          const n = Math.max(3, Math.round(p.distanceTo(q) / 0.24)),
            amp = Math.min(0.3, p.distanceTo(q) * wild);
          let a = p;
          for (let i = 1; i <= n; i++) {
            const c = p.clone().lerp(q, i / n);
            if (i < n) c.add(new THREE.Vector3((rand() - 0.5) * 2 * amp, (rand() - 0.5) * 2 * amp, (rand() - 0.5) * 2 * amp));
            const fat = (j: number) => thick * (0.35 + 0.75 * Math.sin((j / n) * Math.PI)); // it thins out to both ends
            rod(b.glow, a, c, fat(i - 1), fat(i), 4);
            if (i % 4 === 2 && i < n) rod(b.glow, c, c.clone().add(new THREE.Vector3((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5, 0.1 + rand() * 0.3)), thick * 0.5, 0.004, 3);
            a = c;
          }
        }
      }, []);
      return g;
    });
  let next = 0,
    on = 0;
  return (m: HullMotion) => {
    next -= m.dt;
    if (next <= 0) {
      next = 0.06 + Math.random() * 0.08;
      on = (on + 1 + Math.floor(Math.random() * 2)) % 3;
    }
    shapes.forEach((g, i) => (g.visible = i === on));
  };
}
