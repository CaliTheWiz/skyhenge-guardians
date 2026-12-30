/* SKYHENGE GUARDIANS / mends.ts
   Rings that mend a ship: arches of pale stone with a gold lip and a skin of green light in each. They hang just over the hide of the Void Whale, all along it, where a ship on its way
   from one crystal to the next goes through them, and a few hang in the room with its heart. The light of one goes into the ship that needs it, and grows back after a while. */
import * as THREE from 'three';
import { AIR, GL_AIR } from './air';
import { carveGeometry } from './bake';
import { TAU, damp, seeded, smooth } from './config';
import { CARVED, patinaMaterial } from './patina';
import { TIME } from './textures';
import { GeoBatch, M, PropBatch, box, cyl } from './world';
import type { PlayerSkiff } from './entities';
import type { Prop } from './world';

/** How wide it is inside, and how near its middle counts as through it: a little past the stone. */
const R = 25,
  REACH = 30,
  /** What it mends, as a share of the hull, and seconds until its light is back. */
  MENDS = 0.3,
  BACK = 14;

interface Mend {
  readonly stone: Prop;
  readonly light: Prop;
  /** Which side of it the ship was on, in its own measure. */
  side: number;
  /** Seconds since it was used, and how much light it has now. */
  t: number;
  lit: number;
}

export class Mends {
  readonly list: Mend[];
  /** A ship has gone through one with light in it, and whether it was any use. */
  onMend: (at: THREE.Vector3, helped: boolean) => void = () => {};
  constructor(root: THREE.Object3D, n: number) {
    const r = seeded(311),
      b = new GeoBatch(seeded(312), 0.05),
      many = 17;
    b.patina = true;
    for (let i = 0; i < many; i++) {
      const a = ((i + 0.5) / many) * TAU,
        tall = 5 + r() * 1.5,
        at = (d: number, z = 0) => M(Math.cos(a) * d, Math.sin(a) * d, z, 0, 0, a);
      b.add(box(tall, (R * TAU) / many - 0.5, 6 + r()), at(R + tall / 2 + 0.4), CARVED.stone[(r() * CARVED.stone.length) | 0], { rough: 0.45, jitter: 0.08 });
      b.add(box(0.9, (R * TAU) / many + 0.4, 7.4), at(R), 0xffffff, { gold: 1, jitter: 0.1 });
      // a leaf of gold on every other stone, like the buds on a wreath
      if (i % 2) for (const z of [-1, 1]) b.add(cyl(0.05, 1.5, 5.4, 4).rotateZ(-Math.PI / 2), at(R + 5.4, z * 2.4), 0xffffff, { gold: 1, jitter: 0.1 });
    }
    const stones = new PropBatch(
        root,
        carveGeometry(b.build(), 0.4),
        patinaMaterial(
          'stone',
          { metalness: 0.05, envMapIntensity: 1 },
          { wear: 1, moss: 0.5, dirt: 1, gild: 1 },
          s => {
            Object.assign(s.uniforms, AIR);
            s.fragmentShader = `${GL_AIR}\n${s.fragmentShader.replace('#include <fog_fragment>', '#include <fog_fragment>\n gl_FragColor.rgb = misty(gl_FragColor.rgb, vPatW);')}`;
          },
          'mends',
        ),
        n,
        { still: false },
      ),
      lights = new PropBatch(root, new THREE.CircleGeometry(R, 56), lightMaterial(), n, { data: { aK: 2 }, order: 4, still: false });
    this.list = Array.from({ length: n }, (_, i) => {
      const stone = stones.add(),
        light = lights.add(stone);
      light.data.aK.set([1, i * 0.37]);
      return { stone, light, side: 0, t: 99, lit: 1 };
    });
  }
  begin() {
    for (const m of this.list) Object.assign(m, { side: 0, t: 99, lit: 1 });
  }
  /** Where one stands, and which way: through it is along its z. */
  put(i: number, at: THREE.Vector3, q: THREE.Quaternion) {
    const { stone } = this.list[i];
    stone.position.copy(at);
    stone.quaternion.copy(q);
  }
  /** `on` is whether they are there at all, and `ship` whoever is flying, or null. */
  update(dt: number, on: boolean, ship: PlayerSkiff | null) {
    for (const m of this.list) {
      const { stone, light } = m;
      stone.visible = on;
      if (!on) {
        m.side = 0;
        continue;
      }
      m.t += dt;
      m.lit = damp(m.lit, m.t < BACK ? 0 : 1, m.t < BACK ? 9 : 1.6, dt);
      // it is drawn into whoever took it, and flares as that happens
      light.data.aK[0] = m.lit + 2.2 * smooth(0.35, 0, m.t);
      if (!ship) continue;
      _p.subVectors(ship.pos, stone.position).applyQuaternion(_q.copy(stone.quaternion).invert());
      const side = Math.sign(_p.z) || 1,
        was = m.side;
      m.side = Math.abs(_p.z) < 60 ? side : 0;
      if (!was || was === side || !m.side || Math.hypot(_p.x, _p.y) > REACH || m.t < BACK) continue;
      const { hull } = ship.st,
        hurt = ship.hull < hull;
      ship.hull = Math.min(hull, ship.hull + hull * MENDS);
      // one that nobody needed keeps its light
      if (hurt) m.t = 0;
      this.onMend(stone.position, hurt);
    }
  }
}
const _p = new THREE.Vector3(),
  _q = new THREE.Quaternion();

/** The light in one: thick at the rim, clear in the middle, rising in it like bubbles. */
const lightMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME },
    vertexShader: `attribute vec2 aK; varying vec2 v, vK; varying float vD; void main(){ v = position.xy / ${R.toFixed(1)}; vK = aK; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `
      varying vec2 v, vK; varying float vD; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      void main(){
        float r = length(v), a = atan(v.y, v.x), t = uTime + vK.y * 9., rim = smoothstep(.45, 1., r), beat = .8 + .2 * sin(t * 2.4);
        float folds = .5 + .5 * sin(a * 5. + sin(r * 9. - t * 2.) * 1.3 + t * .7), rings = pow(.5 + .5 * sin(r * 26. + t * 3.4 + sin(a * 3. + t) * .8), 4.);
        // motes that rise through it
        vec2 q = vec2(v.x * 7., v.y * 7. - t * 1.7), id = floor(q); float n = h(id); vec2 e = fract(q) - .5 - (vec2(n, fract(n * 17.)) - .5) * .6; float mote = smoothstep(.16, .02, length(e)) * step(.62, n) * (1. - r);
        vec3 c = mix(vec3(.12, 1.25, .75), vec3(1.1, 2.5, 1.5), folds * rim) * (rim * rim * (.35 + .6 * folds) + rings * rim * .5 + .05) + vec3(1.2, 2.6, 1.7) * mote * 1.2;
        gl_FragColor = vec4(c * vK.x * beat * smoothstep(4., 40., vD), 1.);
      }`,
  });
