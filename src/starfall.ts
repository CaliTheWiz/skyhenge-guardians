/* SKYHENGE GUARDIANS / starfall.ts
   The whale has eaten the stars: until it is free there is next to nothing in the sky but the sun. Then they come out of it behind whoever is thrown out, and the
   sky fills with them and with colour from there, all the way round to the other side. */
import * as THREE from 'three';
import { clamp, seeded, smooth, TAU } from './config';
import { TOUCH_DEVICE } from './touch';

const SECS = 5.2, // until the last of the sky is lit
  LIVE = 9; // and until the last of what flew there is gone
export class Starfall {
  /** Where in the sky it began, and how far round from there it has come, in radians. */
  readonly sky = { value: new THREE.Vector4(0, 1, 0, -1) };
  /** What flies out to light it. */
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private t = -1;

  constructor() {
    const n = TOUCH_DEVICE ? 380 : 700,
      r = seeded(4711),
      g = new THREE.InstancedBufferGeometry(),
      way = new Float32Array(n * 4),
      own = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    for (let i = 0; i < n; i++) {
      // most of them where they are seen: away from the whale, round the way the ship goes
      const z = 1 - 1.5 * r() ** 1.3,
        a = r() * TAU,
        k = Math.sqrt(1 - z * z);
      way.set([Math.cos(a) * k, Math.sin(a) * k, z, 0.1 + 2.6 * r() ** 1.4], i * 4);
      own.set([r(), 0.5 + r()], i * 2);
    }
    g.setAttribute('way', new THREE.InstancedBufferAttribute(way, 4));
    g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 2));
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uTurn: { value: new THREE.Matrix3() } },
        vertexShader: /* glsl */ `
          attribute vec4 way; attribute vec2 own; varying vec2 vU; varying float vK, vC; uniform float uT; uniform mat3 uTurn;
          float gone(float t){ return 1500. * t * own.y + 420. * t * t; }
          void main(){
            float t = uT - way.w; vec3 d = uTurn * way.xyz; float far = gone(max(t, 0.)), tail = gone(max(t - .16 - .05 * t, 0.));
            vec4 a = viewMatrix * vec4(modelMatrix[3].xyz + d * tail, 1.), b = viewMatrix * vec4(modelMatrix[3].xyz + d * far, 1.), p = mix(a, b, position.y);
            // as wide as a star, however far off it is
            vec3 side = cross(normalize(b.xyz - a.xyz + 1e-4), normalize(p.xyz)); p.xyz += side / max(length(side), .05) * position.x * max(1.6, -p.z * .0019) * (.6 + own.y * .7);
            vU = position.xy; vC = own.x; vK = step(0., t) * smoothstep(0., .25, t) * smoothstep(4.6, 2.6, t) * smoothstep(80., 700., -p.z); gl_Position = projectionMatrix * p; if (vK <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
        fragmentShader: `varying vec2 vU; varying float vK, vC; void main(){ float x = 1. - abs(vU.x), k = x * x * pow(vU.y, 2.2) * smoothstep(1., .97, vU.y);
          gl_FragColor = vec4(mix(vec3(1.2, 1.8, 3.4), vec3(3.4, 2.2, .9), step(.45, vC)) * k * vK * 1.5, 1.); }`,
      }),
    );
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.mesh.renderOrder = 6;
  }
  /** Out of `hole`, which throws that way. */
  rise(hole: THREE.Vector3, way: THREE.Vector3) {
    this.t = 0;
    this.mesh.position.copy(hole);
    this.mesh.material.uniforms.uTurn.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q.setFromUnitVectors(_z, way)));
    this.sky.value.set(-way.x, -way.y, -way.z, 0);
  }
  /** All of it at once, or none. */
  set(lit: boolean) {
    this.t = -1;
    this.mesh.visible = false;
    this.sky.value.w = lit ? 9 : -1;
  }
  /** Whether the stars are out, or on their way. */
  get lit() {
    return this.sky.value.w >= 0;
  }
  update(dt: number) {
    if (this.t < 0) return;
    this.t += dt;
    this.sky.value.w = 3.5 * smooth(0, 1, clamp(this.t / SECS, 0, 1)) ** 0.8;
    this.mesh.material.uniforms.uT.value = this.t;
    this.mesh.visible = this.t < LIVE;
    if (this.t > LIVE) this.set(true);
  }
}
const _z = new THREE.Vector3(0, 0, 1),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
