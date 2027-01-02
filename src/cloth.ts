/* SKYHENGE GUARDIANS / cloth.ts
   Cloth: sheets whose every point is worked out afresh for each picture, so that they belly, crack and stream where a hinged plate would
   only turn. Each is small, a few hundred points. Light comes through from behind, and the patterns are painted in code. */
import * as THREE from 'three';

const _o = new THREE.Vector3();
/** One sheet, `a` by `b` squares. `lay` says where each point of it is now: `s` runs 0 to 1 across it and `t` down it. */
export class Cloth {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry>;
  private readonly p: THREE.BufferAttribute;
  constructor(
    readonly a: number,
    readonly b: number,
    mat: THREE.Material,
    parent: THREE.Object3D,
    shadow = true,
  ) {
    const g = new THREE.PlaneGeometry(1, 1, a, b);
    this.p = g.attributes.position as THREE.BufferAttribute;
    this.p.setUsage(THREE.DynamicDrawUsage);
    (g.attributes.normal as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false; // its bounds change with every picture
    this.mesh.castShadow = shadow;
    parent.add(this.mesh);
  }
  lay(at: (s: number, t: number, o: THREE.Vector3) => void) {
    const { a, b, p } = this,
      q = p.array as Float32Array;
    for (let y = 0, i = 0; y <= b; y++)
      for (let x = 0; x <= a; x++, i += 3) {
        at(x / a, y / b, _o);
        q[i] = _o.x;
        q[i + 1] = _o.y;
        q[i + 2] = _o.z;
      }
    p.needsUpdate = true;
    // which way each point faces, from its neighbours. It is a grid, so this needs no walk over the triangles, which took a phone most of the time
    const nor = this.mesh.geometry.attributes.normal as THREE.BufferAttribute,
      n = nor.array as Float32Array,
      row = (a + 1) * 3;
    for (let y = 0, i = 0; y <= b; y++) {
      const up = y ? -row : 0,
        dn = y < b ? row : 0;
      for (let x = 0; x <= a; x++, i += 3) {
        const l = i - (x ? 3 : 0),
          r = i + (x < a ? 3 : 0),
          ax = q[r] - q[l],
          ay = q[r + 1] - q[l + 1],
          az = q[r + 2] - q[l + 2],
          bx = q[i + up] - q[i + dn],
          by = q[i + up + 1] - q[i + dn + 1],
          bz = q[i + up + 2] - q[i + dn + 2],
          X = ay * bz - az * by,
          Y = az * bx - ax * bz,
          Z = ax * by - ay * bx,
          k = 1 / Math.max(1e-9, Math.sqrt(X * X + Y * Y + Z * Z));
        n[i] = X * k;
        n[i + 1] = Y * k;
        n[i + 2] = Z * k;
      }
    }
    nor.needsUpdate = true;
  }
}

/** A picture painted in code. */
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const e = document.createElement('canvas');
  e.width = w;
  e.height = h;
  const c = e.getContext('2d');
  if (c) draw(c);
  const t = new THREE.CanvasTexture(e);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** What it is made of. `thin` is how much of the sun behind it comes through, which takes on its colours twice. */
export function sailcloth(map: THREE.Texture, thin = 1) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.68, metalness: 0, envMapIntensity: 0.9 });
  m.onBeforeCompile = s => {
    s.uniforms.uThin = { value: thin };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uThin;').replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        float through = max(0., -dot(geometryNormal, directionalLights[0].direction));
        reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * (through * .34 + .05) * uThin;
      #endif`,
    );
  };
  return m;
}
