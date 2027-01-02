/* SKYHENGE GUARDIANS / icespikes.ts
   Ice that comes up out of the frozen sea in points where the octopus has struck it: each shoots up at its own moment, stands, and sinks again. A row of them that run after a ship, a ring that goes
   out from a blow, or a crowd along the line where an arm came down are all the same spikes, only with other moments. Who is hit by them is worked out in beast.ts. */
import * as THREE from 'three';
import { TAU, rand, seeded } from './config';
import { GL_AIRY, SEA } from './icelook';
import { noise } from './icework';
import type { Air } from './icelook';

const MOST = 620;
/** Seconds one takes to come up, and that it stands. */
export const SPIKE = { up: 0.13, stand: 0.75, down: 0.7 } as const;

/** One point, 1 high and about a third of that wide, with flat sides. */
function point() {
  const q = seeded(71),
    N = 6,
    rows = [[0, 0.2], [0.42, 0.17], [0.78, 0.085]].map(([y, r], j) => Array.from({ length: N }, (_, i) => new THREE.Vector3(Math.cos((i / N) * TAU + j * 0.2) * r * (0.75 + q() * 0.5), y - 0.12, Math.sin((i / N) * TAU + j * 0.2) * r * (0.75 + q() * 0.5)))),
    tip = new THREE.Vector3(0.03, 1, -0.02),
    p: number[] = [],
    tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < N; i++) {
    const k = (i + 1) % N;
    for (let j = 0; j < 2; j++) {
      tri(rows[j][i], rows[j + 1][i], rows[j][k]);
      tri(rows[j][k], rows[j + 1][i], rows[j + 1][k]);
    }
    tri(rows[2][i], tip, rows[2][k]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.computeVertexNormals();
  return g;
}
export class IceSpikes {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** Where each is and when it comes, and how large it is and how it leans. */
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4).fill(-1e3), 4).setUsage(THREE.DynamicDrawUsage);
  private readonly by = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private next = 0;
  private last = -9;
  now = 0;

  constructor(air: Air) {
    const g = point();
    g.setAttribute('aAt', this.at);
    g.setAttribute('aBy', this.by);
    g.instanceCount = MOST;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...air.u, uNow: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute vec4 aAt, aBy; uniform float uNow; varying vec3 vO, vN, vP; varying float vT;
          void main(){
            float t = uNow - aAt.z, up = clamp(t / ${SPIKE.up}, 0., 1.), down = smoothstep(${SPIKE.stand}, ${(SPIKE.stand + SPIKE.down).toFixed(2)}, t + aBy.w * .25), k = up * (2. - up) * (1. + .16 * sin(min(t * 16., 3.14)) ) * (1. - down); vT = t; vP = position * aAt.w;
            if (t <= 0. || down >= 1.) { gl_Position = vec4(0., 0., 2., 1.); return; }
            float c = cos(aBy.z), s = sin(aBy.z); vec3 p = position, n = normal; p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz; p.xz *= aAt.w * (.55 + .45 * up); p.y = (p.y - (1. - k) * 1.1) * aAt.w; p.xz += aBy.xy * p.y;
            vec4 w = vec4(p + vec3(aAt.x, ${SEA.toFixed(1)}, aAt.y), 1.); vO = w.xyz; vN = normalize(n + vec3(0., -dot(aBy.xy, n.xz), 0.)); gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vO, vN, vP; varying float vT; ${GL_AIRY} uniform sampler2D uPage;
          void main(){
            vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; vec4 a = texture2D(uPage, vP.xy * .05 + vP.z * .03), b = texture2D(uPage, vP.zy * .13); float F = pow(1. - clamp(dot(N, V), 0., 1.), 3.), h = clamp((vO.y - ${SEA.toFixed(1)}) / 24., 0., 1.);
            vec3 c = mix(vec3(.03, .18, .25), vec3(.34, .70, .78), smoothstep(.0, .9, h + (a.r - .5) * .5)) * (.55 + .6 * max(dot(N, normalize(vec3(-.52, .62, -.3))), 0.)) + vec3(.4, .65, .7) * (a.g * .5 + b.g * .3); c = mix(c, vec3(.74, .82, .88), smoothstep(.55, .8, N.y + b.r * .3)); vec3 R = reflect(-V, N); R.y = abs(R.y); c = mix(c, skyAt(R, 2.), .08 + .6 * F);
            // the void drives it up, and is still in it at first
            c += vec3(2.6, .25, 1.4) * exp(-max(vT, 0.) * 3.4) * (1. - h * .6) * .9; gl_FragColor = vec4(hazed(c, vO), 1.);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** One, `late` seconds from now, leaning by so much along x and z. */
  add(x: number, z: number, size: number, late = 0, lx = 0, lz = 0) {
    const i = this.next++ % MOST;
    this.at.setXYZW(i, x, z, this.now + late, size);
    this.by.setXYZW(i, lx, lz, rand(TAU), Math.random());
    this.at.needsUpdate = this.by.needsUpdate = true;
    this.last = Math.max(this.last, this.now + late);
  }
  clear() {
    this.at.array.fill(-1e3);
    this.at.needsUpdate = true;
    this.last = -9;
    this.mesh.visible = false;
  }
  update(dt: number) {
    this.now += dt;
    this.mesh.material.uniforms.uNow.value = this.now;
    this.mesh.visible = this.now < this.last + SPIKE.stand + SPIKE.down + 0.1;
  }
  /** Along a line that something heavy has come down on: to both sides of it, out from it. */
  row(a: THREE.Vector3, b: THREE.Vector3, size: number, secs: number) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      l = Math.hypot(dx, dz) || 1,
      n = Math.min(34, l / 5.5);
    for (let i = 0; i < n; i++)
      for (const k of [-1, 1]) {
        const u = (i + rand(0.1, 0.9)) / n,
          off = k * rand(7, 15),
          s = size * (0.55 + 0.7 * noise(i * 0.7, k, 3)) * rand(0.7, 1.1);
        this.add(a.x + dx * u - (dz / l) * off, a.z + dz * u + (dx / l) * off, s, u * secs + Math.abs(off) * 0.006, (-dz / l) * k * 0.42, (dx / l) * k * 0.42);
      }
  }
  /** A ring that goes out from somewhere, at so many metres a second. */
  ring(c: THREE.Vector3, from: number, to: number, pace: number, size: number) {
    for (let r = from; r < to; r += 12.5) {
      const n = Math.min(44, Math.round((r * TAU) / 15));
      for (let i = 0; i < n; i++) {
        const a = ((i + rand(0.15, 0.85)) / n) * TAU,
          R = r + rand(-4, 4);
        this.add(c.x + Math.cos(a) * R, c.z + Math.sin(a) * R, size * rand(0.7, 1.15) * (1 - 0.35 * ((r - from) / (to - from))), (R - from) / pace, Math.cos(a) * 0.4, Math.sin(a) * 0.4);
      }
    }
  }
}
