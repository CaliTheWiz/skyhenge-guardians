/* SKYHENGE GUARDIANS / daybreak.ts
   The sun comes through over the oasis: shafts of light that fall on the flat rock out of the first gap in the storm, open out as that grows, and are gone once
   the whole sky is clear. It is light only, one draw, and there is nothing of it at any other time. */
import * as THREE from 'three';
import { TAU, seeded } from './config';
import { GL_NOISE, SUN, TIME } from './textures';

/** Each: how far out it lands and which way, how wide it is there, and when it comes. */
const SHAFTS: readonly (readonly [far: number, way: number, wide: number, at: number])[] = [
  [0, 0, 24, 0],
  [62, 0.4, 13, 0.5],
  [74, 2.3, 17, 0.8],
  [88, 3.9, 11, 1.1],
  [58, 5.2, 9, 1.3],
  [120, 1.4, 14, 1.6],
  [118, 4.7, 16, 1.8],
];
/** How long a shaft is, and seconds until the last of them has faded. */
const LONG = 620,
  LAST = 6.6;

export class Daybreak {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly t = { value: 0 };

  constructor() {
    const rng = seeded(1330),
      pos: number[] = [],
      out: number[] = [],
      how: number[] = [],
      idx: number[] = [],
      n = 20,
      rise = SUN.clone().setY(Math.max(SUN.y, 0.62)).normalize(), // steeper than the sun is, or they would lie flat
      a = new THREE.Vector3().crossVectors(rise, new THREE.Vector3(0, 1, 0)).normalize(),
      b = new THREE.Vector3().crossVectors(a, rise);
    SHAFTS.forEach(([far, way, wide, at], i) => {
      const from = pos.length / 3,
        seed = rng() * 40;
      for (let j = 0; j <= n; j++)
        for (const v of [0, 1]) {
          const u = (j / n) * TAU,
            o = a.clone().multiplyScalar(Math.cos(u)).addScaledVector(b, Math.sin(u));
          pos.push(Math.cos(way) * far + rise.x * v * LONG, rise.y * v * LONG - 8, Math.sin(way) * far + rise.z * v * LONG);
          out.push(o.x * wide, o.y * wide, o.z * wide);
          how.push(v, at, seed + (j / n) * 6 + i);
          if (j && v) {
            const q = from + j * 2;
            idx.push(q, q - 2, q - 1, q, q - 1, q + 1);
          }
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 3));
    g.setAttribute('aHow', new THREE.Float32BufferAttribute(how, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: TIME, uT: this.t },
        vertexShader: `attribute vec3 aOut, aHow; uniform float uT; varying vec3 vHow; varying float vRim, vD, vK;
          void main(){
            float age = uT - aHow.y;
            vHow = aHow; vK = smoothstep(0., .9, age) * smoothstep(${LAST.toFixed(1)}, ${(LAST * 0.4).toFixed(2)}, uT);
            // it opens out as the gap up there does
            vec3 p = position + aOut * (.35 + .65 * smoothstep(0., 2.2, age) + .10 * max(age, 0.));
            vec4 v = modelViewMatrix * vec4(p, 1.); vD = length(v.xyz);
            vRim = dot(normalize((modelViewMatrix * vec4(aOut, 0.)).xyz), normalize(-v.xyz));
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `varying vec3 vHow; varying float vRim, vD, vK; uniform float uTime; ${GL_NOISE}
          void main(){
            float n = vn(vec2(vHow.z * 2.3, vHow.x * 3. + uTime * .10)), fine = vn(vec2(vHow.z * 7., vHow.x * 1.5 - uTime * .06));
            float a = vK * vRim * vRim * (.35 + .9 * n * fine + .3 * n) * smoothstep(1., .35, vHow.x) * (.45 + .55 * smoothstep(.02, .20, vHow.x)) * smoothstep(10., 90., vD);
            gl_FragColor = vec4(vec3(1.5, 1.12, .62) * a * .42, 1.);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
  }
  /** `t` is how long ago it began, in seconds. */
  at(t: number) {
    this.t.value = t;
    this.mesh.visible = t > 0 && t < LAST;
  }
}
