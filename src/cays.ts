/* SKYHENGE GUARDIANS / cays.ts
   What grows on the islands of the free reef (lagoon.ts): palms, leaning out over the beach, and the shade they throw on the grass. They are a good way apart round the two where a ring leads home. */
import * as THREE from 'three';
import { TAU, seeded } from './config';
import { datePalm } from './flora';
import { START } from './icefield';
import { GL_SHORE, SEA } from './icelook';
import { CAYS, sand } from './lagoon';
import type { Air } from './icelook';
import type { Making } from './making';

/** As many as this on each, and how far off they are still drawn. */
const EACH = 13,
  FAR = 1000;
export class Cays {
  readonly root = new THREE.Group();
  private readonly groves: THREE.InstancedMesh[] = [];
  constructor(private readonly air: Air) {}
  /** `keep` lists the places nothing may stand in the way of. */
  *raise(keep: readonly { readonly x: number; readonly z: number }[]): Making<void> {
    const q = seeded(777),
      parts = datePalm(seeded(12)),
      g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) {
      const all = parts.map(p => (p.index ? p.toNonIndexed() : p).getAttribute(k).array as Float32Array),
        to = new Float32Array(all[0].length + all[1].length);
      to.set(all[0]);
      to.set(all[1], all[0].length);
      g.setAttribute(k, new THREE.BufferAttribute(to, 3));
    }
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: this.air.u,
      vertexShader: /* glsl */ `
        attribute vec3 color; varying vec3 vO, vN, vC; uniform float uTime;
        void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); float k = smoothstep(3., 15., position.y); w.xz += (vec2(.9, .4) * sin(uTime * 1.1 + w.x * .05) + vec2(.25, .5) * sin(uTime * 2.7 + w.z * .3 + position.x)) * k * .55; vO = w.xyz; vN = mat3(instanceMatrix) * normal; vC = color; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 vO, vN, vC; ${GL_SHORE} void main(){ vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; gl_FragColor = vec4(shored(vC * 1.25, vO, N, vC * .18), 1.); }`,
    });
    yield;
    for (const [cx, cs, r] of CAYS) {
      const m = new THREE.InstancedMesh(g, mat, EACH),
        o = new THREE.Object3D(),
        done: THREE.Vector3[] = [];
      for (let i = 0; i < 400 && done.length < EACH; i++) {
        const a = q() * TAU,
          d = r * (0.25 + 0.62 * Math.sqrt(q())),
          x = cx + Math.sin(a) * d,
          z = START - cs + Math.cos(a) * d,
          y = sand(x, z);
        if (y < SEA + 2.6 || keep.some(k => Math.hypot(k.x - x, k.z - z) < 44) || done.some(p => Math.hypot(p.x - x, p.z - z) < 6)) continue;
        o.position.set(x, y - 0.4, z);
        o.rotation.set((q() - 0.5) * 0.3, q() * TAU, (q() - 0.5) * 0.3);
        o.scale.setScalar(0.85 + q() * 0.75);
        o.updateMatrix();
        m.setMatrixAt(done.length, o.matrix);
        done.push(o.position.clone());
      }
      m.count = done.length;
      m.computeBoundingSphere();
      this.root.add(m);
      this.groves.push(m);
      yield;
    }
  }
  /** From under the water there is nothing to be seen of them. */
  update(eye: THREE.Vector3) {
    for (const m of this.groves) m.visible = eye.y > SEA - 1 && m.boundingSphere!.center.distanceToSquared(eye) < FAR * FAR;
  }
}
