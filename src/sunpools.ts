/* SKYHENGE GUARDIANS / sunpools.ts
   Where the sun comes down through the octopus's ink over Icehenge: a shaft of it that one sees from anywhere, and under it a patch of sea that it has melted, which one can go down
   into. There is one for each arm that has been freed. The octopus can't bear them (duel.ts), and shuts one for a while by blowing more ink over it. When all of it is over they grow
   until there is no ice left. */
import * as THREE from 'three';
import { damp, smooth } from './config';
import { GL_AIRY, SEA } from './icelook';
import type { Icefield } from './icefield';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const POOLS = 4,
  /** How wide one is, and how high its light is seen. */
  WIDE = 30;
const TALL = 620,
  /** The way up through the light. The same as SHAFT in icelook.ts. */
  LEAN = V(-0.19, 1, -0.29);
interface Pool {
  readonly at: THREE.Vector3;
  open: boolean;
  /** How wide it is now, and how wide it is to be. */
  r: number;
  to: number;
  /** How much light there is in it, and for how many seconds there is none. */
  light: number;
  shut: number;
}

export class SunPools {
  readonly root = new THREE.Group();
  readonly all: Pool[] = Array.from({ length: POOLS }, () => ({ at: V(), open: false, r: 0, to: 0, light: 0, shut: 0 }));
  private readonly beams: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];

  constructor(private readonly field: Icefield) {
    const g = new THREE.CylinderGeometry(1, 1, TALL, 28, 1, true).translate(0, TALL / 2, 0),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i));
    for (let i = 0; i < POOLS; i++) {
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { ...field.air.u, uK: { value: 0 } },
          vertexShader: /* glsl */ `
            varying vec3 vO; varying vec2 vU; uniform float uK;
            void main(){ vec4 w = modelMatrix * vec4(position.x * (1. + position.y * .0006), 0., position.z * (1. + position.y * .0006), 1.); w.xyz += vec3(${LEAN.x}, 1., ${LEAN.z}) * position.y; vO = w.xyz; vU = vec2(atan(position.z, position.x) / 6.28318 + .5, position.y / ${TALL.toFixed(1)}); gl_Position = projectionMatrix * viewMatrix * w; }`,
          fragmentShader: /* glsl */ `
            varying vec3 vO; varying vec2 vU; uniform float uK, uTime; uniform sampler2D uPage; ${GL_AIRY}
            void main(){
              // thick in the middle of it and nothing at its edge: how squarely one looks at its side
              vec3 a = normalize(vec3(${LEAN.x}, 1., ${LEAN.z})), v = normalize(vO - cameraPosition), s = normalize(cross(a, v) + 1e-5); float t = uTime * .02, e = vU.x * 6.28318; vec3 n = vec3(cos(e - 3.14159), 0., sin(e - 3.14159)); float q = abs(dot(n, s));
              float ray = texture2D(uPage, vec2(vU.x * 2. + t, vU.y * .12 - t * .3)).r * .6 + texture2D(uPage, vec2(vU.x * 5. - t * 1.6, vU.y * .2)).r * .4, k = smoothstep(1., .25, q) * (.45 + 1.1 * smoothstep(.34, .66, ray)) * smoothstep(1., .55, vU.y) * smoothstep(3., 60., length(vO - cameraPosition));
              float l = length(vO - cameraPosition); k *= exp(-l * .0011) * uK; gl_FragColor = vec4(vec3(1.0, .80, .52) * k * mix(.20, .34, uFree.y), 1.);
            }`,
        }),
      );
      m.frustumCulled = false;
      m.visible = false;
      m.renderOrder = 12;
      this.beams.push(m);
      this.root.add(m);
    }
  }
  reset() {
    for (const p of this.all) Object.assign(p, { open: false, r: 0, to: 0, light: 0, shut: 0 });
    this.show();
  }
  /** The sun gets in here. `at once` for whoever comes back to it. */
  open(i: number, at: THREE.Vector3, now = false) {
    const p = this.all[i];
    p.at.copy(at).setY(SEA);
    p.open = true;
    p.to = WIDE;
    p.shut = 0;
    if (now) [p.r, p.light] = [WIDE, 1];
  }
  /** Ink goes up over it, for so many seconds. */
  cover(i: number, secs: number) {
    this.all[i].shut = secs;
  }
  /** The one whose light a place is in, `more` metres past the edge or so. Null if none. */
  lit(x: number, z: number, more = 0) {
    return this.all.find(p => p.open && p.light > 0.5 && Math.hypot(p.at.x - x, p.at.z - z) < p.r + more) ?? null;
  }
  /** All the ice there is goes, out from each of them. */
  flood(to: number) {
    for (const p of this.all) {
      p.to = to;
      p.shut = 0;
    }
  }
  update(dt: number) {
    for (const p of this.all) {
      if (!p.open) continue;
      p.shut = Math.max(0, p.shut - dt);
      p.light = damp(p.light, p.shut > 0 ? 0 : 1, p.shut > 0 ? 2.2 : 1.3, dt);
      // it runs out quickly once it is large
      p.r = p.to <= WIDE ? damp(p.r, p.to, 1.1, dt) : Math.min(p.to, p.r + dt * (10 + p.r * 0.62));
    }
    this.show();
  }
  private show() {
    const u = this.field.air.u;
    this.all.forEach((p, i) => {
      u.uPools.value[i].set(p.at.x, p.at.z, p.open ? p.r : 0, p.light);
      const m = this.beams[i],
        k = p.light * (1 - u.uFree.value.x) * smooth(2, WIDE, p.r);
      m.visible = p.open && k > 0.01 && !this.field.below;
      m.material.uniforms.uK.value = k;
      const r = Math.min(p.r, WIDE) * 0.94;
      m.position.copy(p.at);
      m.scale.set(r, 1, r);
    });
  }
}
