/* SKYHENGE GUARDIANS / squall.ts
   The storm that the scorpion pulls after it. Once it runs, a wall of sand stands up a long way behind and comes on, and it comes on
   faster than the ground goes by: its two ends reach forward past whoever is chasing until there is nowhere left to go but the way into
   the den. Whoever dawdles is carried along by it. Inside, it fills the way out with sand, up to the roof and for good, and goes round the
   foot of the walls for as long as the fight lasts. It hurts nobody: it is there to shut the desert behind you. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, rand, smooth } from './config';
import { DRIFT, LAP, MOUTH } from './gorge';
import { grain } from './grain';
import { GL_NOISE, TIME } from './textures';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { VFXPool } from './world';

const FAR = 430, // how far back it stands up, and how near it is at the mouth of the den
  NEAR = 58,
  CREEP = 30, // it never stands still, whatever the ship does
  PUSH = 60, // from this close it carries a ship along
  SHELLS = 2;
/** It comes on in rolls, one over another, lit from above. n is how thick it is at a point. Gusts are made of the same (gust.ts). */
export const SHEET = `
    float x = vU.x, y = vU.y, on = uTime * uRun;
    vec4 roll = texture2D(uPuff, vec2(x * .22 - on * .16 + vn(vec2(x * .7, y * 3. - uTime * .6)) * .07, y * .66 - uTime * .05)), lump = texture2D(uPuff, vec2(x * .62 - on * .45, y * 1.7 - uTime * .12));
    float l = roll.b * .62 + lump.b * .38, n = fbm(vec2(x - on + vn(vec2(x * .7, y * 3. - uTime * .6)) * 1.3, y * 5. + uTime * .5)) + (l - .64) * .75;
    vec3 c = mix(vec3(.36, .20, .10), vec3(1.10, .74, .40), clamp(smoothstep(.22, .80, n) * .95 - (roll.g - .5) * .85 - (lump.g - .5) * .55, 0., 1.));`;

export class Squall {
  /** Metres from the ship back to it, and how much of all this is about, 0 to 1. */
  gap = FAR;
  private k = 0;
  private s = 0;
  private yaw = 0;
  private said = false;
  private readonly wall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly door: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The sand itself, which nothing gets through. What blows (`door`) only runs down over it. */
  private readonly drift: THREE.Mesh;

  constructor(
    private readonly g: Gorge,
    rock: THREE.Material,
    plain: (q: THREE.BufferGeometry, cave?: number) => THREE.BufferGeometry,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const sheet = (n: number, m: number, at: (u: number, v: number, k: number) => readonly [number, number, number], shells: number, long: number) => {
        const pos: number[] = [],
          uv: number[] = [],
          idx: number[] = [];
        for (let k = 0; k < shells; k++)
          for (let i = 0; i <= n; i++)
            for (let j = 0; j <= m; j++) {
              pos.push(...at(i / n, j / m, k));
              uv.push((i / n) * long + k * 3.7, j / m);
              if (!i || !j) continue;
              const o = pos.length / 3 - 1;
              idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
            }
        const q = new THREE.BufferGeometry();
        q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        q.setIndex(idx);
        return q;
      },
      sand = (vertex: string, alpha: string, more: Record<string, THREE.IUniform>) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME, uPuff: { value: grain('puff') }, uK: { value: 0 }, uRun: { value: 0.8 }, uLit: { value: 0.42 }, ...more },
          vertexShader: `uniform float uTime, uK; ${vertex}`,
          fragmentShader: `varying vec2 vU; varying float vD, vR, vH; uniform float uTime, uK, uRun, uLit; uniform sampler2D uPuff; ${GL_NOISE} void main(){ ${SHEET} float a; ${alpha} if (a < .004) discard; gl_FragColor = vec4(c * uLit, a); }`,
        }),
      add = (q: THREE.BufferGeometry, m: THREE.ShaderMaterial) => {
        const o = new THREE.Mesh(q, m);
        o.frustumCulled = o.visible = false;
        o.renderOrder = 5;
        g.root.add(o);
        return o;
      };
    // half a ring and more, open the way you are going. x is an angle, 0 straight behind
    this.wall = add(
      sheet(64, 9, (u, v, k) => [(u - 0.5) * 2, v, k], SHELLS, 15),
      sand(
        `uniform float uBack, uWide, uEnds; varying vec2 vU; varying float vD, vR, vH;
        void main(){
          vU = uv;
          float a = position.x * uEnds, y = position.y, out_ = 1. + position.z * .16;
          // it leans in over you, more so the nearer it is, and its top is ragged
          float lean = 1. - y * y * .22;
          vec3 p = vec3(sin(a) * uWide * out_ * lean, y * (174. + 26. * sin(a * 5. + position.z * 2. + uTime * .3)) - 70., -cos(a) * (uBack + position.z * 26.) * lean);
          if (cos(a) < 0.) p.z = -cos(a) * uWide * 1.1;
          vR = abs(position.x);
          vH = p.y;
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vD = length(q.xyz);
          gl_Position = projectionMatrix * q;
        }`,
        'a = smoothstep(.12, .5, n + .46 - y * .75) * smoothstep(1., .62, y) * (.2 + .8 * smoothstep(-6., 26., vH + (n - .5) * 40.)) * smoothstep(1., .74, vR + (n - .5) * .3) * smoothstep(3., 26., vD) * uK * .93;',
        { uBack: { value: FAR }, uWide: { value: 260 }, uEnds: { value: 1.6 }, uLit: { value: 1 } },
      ),
    );
    // round the foot of the den's wall, and where the way in was
    const d = g.den,
      flat = 'varying vec2 vU; varying float vD, vR, vH; void main(){ vU = uv; vR = vH = 0.; vec4 q = modelViewMatrix * vec4(position, 1.); vD = length(q.xyz); gl_Position = projectionMatrix * q; }';
    this.ring = add(
      sheet(72, 4, (u, v) => [d.x + Math.sin(d.yaw + u * TAU) * (d.r - 10 - 6 * v), d.y + 2 + v * 56, d.z + Math.cos(d.yaw + u * TAU) * (d.r - 10 - 6 * v)], 1, 24),
      sand(flat, 'a = smoothstep(.2, .6, n + .3 - y * .62) * smoothstep(1., .4, y) * smoothstep(6., 40., vD) * smoothstep(.2, 2.2, min(x, 24. - x)) * uK * .72;', { uRun: { value: 1.1 }, uLit: { value: 0.62 } }),
    );
    // the noise has to meet itself where the ring closes: 24 of it is not a whole turn of anything, so it fades there, behind the sand in the door
    const half = d.gap.w + LAP + 6,
      S = Math.sin(d.yaw),
      C = Math.cos(d.yaw),
      /** `a` to the side of the way in and `b` in from the wall. */
      spot = (a: number, b: number) => {
        const on = Math.sqrt(d.r ** 2 - a * a) - b;
        return [d.x + C * a + S * on, d.z - S * a + C * on] as const;
      },
      heap = sheet(
        56,
        22,
        (u, v) => {
          const [x, z] = spot((0.5 - u) * 2 * half, lerp(-9, DRIFT + 2, v));
          return [x, d.drift(x, z) - 1.6 * smooth(0.9, 1, v), z];
        },
        1,
        1,
      );
    heap.computeVertexNormals();
    // It lies steeper than sand can, or it would fill half the den. Its light and its ripples are those of a gentler slope: the shader takes what is steep for rock
    const nor = heap.attributes.normal,
      n = new THREE.Vector3();
    for (let i = 0; i < nor.count; i++) {
      n.fromBufferAttribute(nor, i);
      n.set(n.x * 0.36, Math.abs(n.y), n.z * 0.36).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    this.drift = new THREE.Mesh(plain(heap, 0.6), rock);
    this.drift.receiveShadow = true;
    this.drift.position.y = d.y;
    this.drift.visible = false;
    g.root.add(this.drift);
    // and what still blows, over the face of it: as far in at each height as the sand there is
    this.door = add(
      sheet(
        32,
        14,
        (u, v, k) => {
          const a = (u - 0.5) * 2 * half,
            y = v * (d.gap.h + 26);
          let b = 0;
          for (; b < DRIFT; b += 1.5) {
            const [x, z] = spot(a, b);
            if (d.drift(x, z) < y) break;
          }
          const [x, z] = spot(a, b + 3 + k * 5);
          return [x, d.y + y, z];
        },
        3,
        4,
      ),
      sand(
        `uniform vec4 uAt; varying vec2 vU; varying float vD, vR, vH;
        void main(){
          vU = uv; vH = 0.;
          vec2 o = position.xz - uAt.xy;
          vR = abs(o.x * uAt.w - o.y * uAt.z) / ${half.toFixed(1)};
          vec3 p = position;
          float b = sin(uTime * 1.3 + uv.x * 4. + uv.y * 3.) + .6 * sin(uTime * 2.1 - uv.x * 7.);
          p.xz -= uAt.zw * b * 2.4;
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vD = length(q.xyz);
          gl_Position = projectionMatrix * q;
        }`,
        // it fills up from the floor, and has no edge anywhere
        'float r = n - .5; a = smoothstep(.0, .3, uK * 1.5 - y - .3 + r * .9) * smoothstep(1., .5, vR + r * .5) * smoothstep(1., .55, y + r * .5) * smoothstep(1., .82, vR) * smoothstep(1., .8, y) * smoothstep(2., 16., vD) * .9;',
        { uRun: { value: 0.5 }, uLit: { value: 0.6 }, uAt: { value: new THREE.Vector4(d.x, d.z, S, C) } },
      ),
    );
  }
  /** How far it has let go of the den, 0 to 1. The way out stays shut. */
  calm = 0;
  reset() {
    this.k = 0;
    this.gap = FAR;
    this.calm = 0;
    this.said = false;
    this.wall.visible = this.ring.visible = this.door.visible = this.drift.visible = false;
  }
  /** How near it is, 0 to 1: for the wind and the light. */
  get near() {
    return this.k * smooth(FAR * 0.8, NEAR, this.gap);
  }
  /** `chase` while there is a scorpion to run after, `shut` how far the way out of the den has filled up. */
  update(dt: number, game: GameManager, chase: boolean, shut: number) {
    const g = this.g,
      k = game.skiff,
      inside = g.inside,
      on = chase && !inside;
    if (on && !this.k) {
      this.s = g.s - FAR;
      this.yaw = g.at(g.s).yaw;
    }
    this.k = clamp(this.k + (on ? dt / 3 : -dt / 1.2), 0, 1);
    const u = this.wall.material.uniforms;
    this.wall.visible = this.k > 0;
    if (this.wall.visible) {
      const most = lerp(FAR, NEAR, smooth(9100, MOUTH.s0 - 120, g.s));
      if (on) this.s = Math.max(this.s + CREEP * dt, damp(this.s, Math.max(this.s, g.s - most), 3, dt));
      this.gap = Math.max(16, g.s - this.s);
      if (on) this.s = g.s - this.gap;
      const c = g.at(g.s),
        close = smooth(FAR, NEAR, this.gap),
        roof = smooth(MOUTH.s0 - 160, MOUTH.s0 + 40, g.s);
      this.yaw += Math.atan2(Math.sin(c.yaw - this.yaw), Math.cos(c.yaw - this.yaw)) * (1 - Math.exp(-1.6 * dt));
      this.wall.position.set(c.x, c.y, c.z);
      this.wall.rotation.y = this.yaw + Math.PI;
      u.uK.value = this.k;
      u.uLit.value = lerp(1, 0.42, roof); // no sun gets in there with it
      u.uBack.value = this.gap;
      u.uWide.value = lerp(lerp(330, 118, close), 62, roof);
      u.uEnds.value = lerp(lerp(1.35, 2.72, close), 1.5, roof);
      if (on) this.carry(dt, game, c.yaw);
    }
    this.ring.visible = shut > 0 && inside && this.calm < 1;
    this.door.visible = this.drift.visible = shut > 0 && inside;
    this.drift.scale.y = Math.max(shut, 1e-3);
    this.ring.material.uniforms.uK.value = shut * (1 - this.calm);
    this.door.material.uniforms.uK.value = shut * (1 - 0.6 * this.calm);
    if (shut > 0 && shut < 1 && inside) {
      // it comes in after you
      const e = g.at(g.long);
      for (let i = 0; i < 3; i++) this.fx.puff(e.x + rand(-30, 30), e.y + rand(2, 40), e.z + rand(-30, 30), -Math.sin(e.yaw) * rand(30, 80), rand(-4, 10), -Math.cos(e.yaw) * rand(30, 80), rand(0.7, 1.5), rand(2.4, 5), 0.86, 0.6, 0.34);
    }
    if (inside && shut >= 1) this.hold(dt, k.pos, k.vel);
  }
  /** It goes by on both sides, and close in it takes the ship with it. */
  private carry(dt: number, game: GameManager, yaw: number) {
    const k = game.skiff,
      fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      near = this.near;
    if (!this.said && this.gap < 230) {
      this.said = true;
      this.audio.crumble();
    }
    if (Math.random() < dt * 90 * near * near) {
      const e = Math.random() < 0.5 ? -1 : 1,
        a = e * rand(12, 46),
        back = rand(10, 40),
        go = Math.max(0, k.vel.x * fx + k.vel.z * fz) + rand(40, 90);
      this.fx.puff(k.pos.x - fx * back + fz * a, k.pos.y + rand(-14, 16), k.pos.z - fz * back - fx * a, fx * go, rand(-4, 6), fz * go, rand(0.5, 0.9), rand(0.9, 2.4), 0.92, 0.65, 0.38);
    }
    if (this.gap > PUSH || k.dead) return;
    const go = k.vel.x * fx + k.vel.z * fz,
      f = smooth(PUSH, 20, this.gap) * clamp((105 - go) / 40, 0, 1) * 190 * dt;
    k.vel.x += fx * f;
    k.vel.z += fz * f;
  }
  /** Nobody gets into the sand in the doorway: it blows them back into the room. */
  private hold(dt: number, p: THREE.Vector3, v: THREE.Vector3) {
    const d = this.g.den,
      dx = p.x - d.x,
      dz = p.z - d.z,
      far = Math.hypot(dx, dz) || 1,
      f = smooth(d.r - 40, d.r - 14, far) * d.door(p.x, p.z) * 150 * dt;
    v.x -= (dx / far) * f;
    v.z -= (dz / far) * f;
  }
}
