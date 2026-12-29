/* SKYHENGE GUARDIANS / hold.ts
   What the void has hold of in the desert: past the gate stand three of its crystals, grown the way crystals grow in sand, in a rose
   of blades, with the ground gone bad round each. Every one is kept by something else that serves the scorpion and lives here, and
   each kind has to be beaten in its own way: young scorpions that throw molten glass, scarabs that fly round theirs with their
   shells shut, and cobras that hold a storm up round the last. With a crystal goes everything that kept it, and the sand is clean. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, lerp, rand, seeded, smooth, wrapAngle } from './config';
import { GATE } from './gorge';
import { REGAL, patinaMaterial } from './patina';
import { fill } from './raiders';
import { sweep } from './sting';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, arc, carving, gem, gemMaterial, lump, plate, smoothed, voidMaterial } from './titan';
import { GeoBatch, M } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Kind = 'scorpion' | 'scarab' | 'cobra';
/** Where each crystal is, what it can take, and who keeps it. */
export const ROSES: readonly { readonly s: number; readonly a: number; readonly hp: number; readonly kind: Kind; readonly n: number }[] = [
  { s: 8965, a: -112, hp: 30, kind: 'scorpion', n: 4 },
  { s: 9100, a: 116, hp: 32, kind: 'scarab', n: 6 },
  { s: 9275, a: 0, hp: 36, kind: 'cobra', n: 3 },
];
const HEART = 8.4, // how high over the sand the middle of a rose is
  STIR = 210, // how near a ship has to come before they wake
  HP: Readonly<Record<Kind, number>> = { scorpion: 8, scarab: 6, cobra: 10 },
  WIDE: Readonly<Record<Kind, number>> = { scorpion: 26, scarab: 17, cobra: 30 }, // hit radius, squared
  GLASS = { n: 10, fly: 1.35, r: 4.6, tell: 0.7, rest: [2.6, 4.4] },
  CHARGE = { tell: 0.75, fly: 2.3, speed: 82, r: 5, rest: [1.5, 2.6] },
  SPIT = { tell: 1, last: 1, long: 130, wide: 5.5, rest: [2.2, 3.6] },
  VEIL = 25, // how wide the storm round the last one is
  STANDS = 2; // what is drawn after the blight on the ground

interface Guard {
  readonly kind: Kind;
  readonly i: number;
  readonly home: Rose;
  readonly mark: SandMark;
  readonly root: THREE.Group;
  /** The part that strikes: a tail, two wing cases, or a neck. */
  readonly part: readonly THREE.Object3D[];
  /** 0 asleep under the sand, 1 up. */
  up: number;
  yaw: number;
  /** Seconds into an attack, or below 0, and until the next. */
  t: number;
  rest: number;
  readonly aim: THREE.Vector3;
  dead: number;
}
interface Rose {
  readonly i: number;
  readonly at: THREE.Vector3;
  readonly root: THREE.Group;
  readonly mark: SandMark;
  readonly glow: THREE.ShaderMaterial;
  readonly bad: THREE.ShaderMaterial;
  readonly ray: THREE.Mesh;
  readonly stone: { x: number; z: number; r: number; top: number };
  readonly guards: Guard[];
  hp: number;
  /** Seconds since it broke, or below 0. */
  gone: number;
}

export class Hold {
  readonly roses: Rose[] = [];
  readonly marks: SandMark[] = [];
  private readonly drops: { o: THREE.Mesh; v: THREE.Vector3; t: number }[] = [];
  private readonly veil: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private thick = 1;
  private readonly breath: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  /** Whether the race is over and all this has begun. */
  on = false;
  private told = new Set<Kind>();
  private hitT = 0;

  constructor(
    private readonly g: Gorge,
    private readonly near: (o: THREE.Object3D, s0: number, s1?: number) => unknown,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const shell = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7, side: THREE.DoubleSide }, REGAL, null, 'mesh'),
      flesh = voidMaterial(),
      build = { scorpion: this.scorpion(), scarab: this.scarab(), cobra: this.cobra() },
      rose = this.petals(),
      grip = this.grip(),
      core = gem(8.8, 7, 12, 5).scale(4.6, 1, 4.6),
      petal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 });
    petal.onBeforeCompile = s => {
      s.uniforms.uTime = TIME;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.5, .16, .8) * smoothstep(.02, .5, vColor.b - vColor.g) * (.8 + .2 * sin(uTime * 2.2));');
    };
    ROSES.forEach((q, i) => {
      const at = this.ground(q.s, q.a, V()),
        root = new THREE.Group(),
        glow = gemMaterial(),
        mark: SandMark = { kind: 'sand', role: 'rose', pos: at.clone().setY(at.y + HEART), vel: V(), r2: 74, alive: false, sh: 0, hp: q.hp, hit: 0 },
        claws = new THREE.Mesh(grip, shell),
        bloom = new THREE.Mesh(rose, petal);
      bloom.position.y = HEART;
      bloom.add(new THREE.Mesh(core, glow));
      claws.castShadow = bloom.castShadow = true;
      root.add(bloom, claws);
      root.position.copy(at);
      root.rotation.y = i * 2.1;
      this.add(root, q.s);
      const bad = this.blight(q.s, q.a),
        ray = new THREE.Mesh(
          new THREE.CylinderGeometry(4.6, 2.6, 260, 18, 1, true),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: { uTime: TIME },
            vertexShader: 'varying vec2 vU; varying float vR; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
            fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * 11. - uTime * 1.3)), a = vR * vR * (1. - vU.y) * (.45 + .75 * n); gl_FragColor = vec4(mix(vec3(.26, .07, .5), vec3(1.5, .3, .95), n * vR), a * .8); }`,
          }),
        ),
        stone = { x: at.x, z: at.z, r: 13.4, top: at.y + 17 },
        R: Rose = { i, at, root, mark, glow, bad, ray, stone, guards: [], hp: q.hp, gone: -1 };
      ray.position.copy(at).y += 138;
      ray.renderOrder = 4;
      this.add(ray, q.s - 500, q.s);
      g.blocks.push(stone);
      this.marks.push(mark);
      for (let j = 0; j < q.n; j++) {
        const o = new THREE.Group(),
          m: SandMark = { kind: 'sand', role: 'guard', pos: V(), vel: V(), r2: WIDE[q.kind], alive: false, sh: 0, hp: HP[q.kind], hit: 0 },
          b = build[q.kind],
          part = b.parts.map(({ hard, soft, at: p }) => {
            const k = new THREE.Group();
            for (const [h, mat] of [[hard, shell], [soft, flesh]] as const) {
              if (!h) continue;
              const w = new THREE.Mesh(h, mat);
              w.castShadow = mat === shell;
              k.add(w);
            }
            k.position.copy(p);
            k.rotation.order = 'YXZ';
            return k;
          });
        o.add(new THREE.Mesh(b.hard, shell), new THREE.Mesh(b.soft, flesh), ...part);
        o.children[0].castShadow = true;
        const eye = new THREE.Mesh(b.eye, gemMaterial());
        (eye.material.uniforms.uTint.value as THREE.Color).setRGB(...REGALIA.pink);
        eye.position.copy(b.at);
        (q.kind === 'scarab' ? o : part[0]).add(eye);
        o.rotation.order = 'YXZ';
        o.visible = false;
        this.add(o, q.s);
        this.marks.push(m);
        R.guards.push({ kind: q.kind, i: j, home: R, mark: m, root: o, part, up: 0, yaw: 0, t: -1, rest: 0, aim: V(), dead: -1 });
      }
      for (const o of [root, ...R.guards.map(q => q.root)]) o.traverse(m => (m.renderOrder = STANDS));
      this.roses.push(R);
    });
    const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 1.35, 0.25) }),
      blob = new THREE.IcosahedronGeometry(1.5, 2);
    for (let i = 0; i < GLASS.n; i++) {
      const o = new THREE.Mesh(blob, hot);
      o.visible = false;
      g.root.add(o);
      this.drops.push({ o, v: V(), t: 0 });
    }
    // the storm that the cobras hold up round the last one
    this.veil = new THREE.Mesh(
      new THREE.CylinderGeometry(VEIL * 1.5, VEIL * 0.94, 62, 40, 10, true).translate(0, 27, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uK: { value: 1 } },
        vertexShader: 'varying vec2 vU; varying float vR, vD; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.xz *= 1. + .06 * sin(uTime * 2. + position.y * .16); vec4 q = modelViewMatrix * vec4(p, 1.); vD = length(q.xyz); vR = abs(dot(normalize(normalMatrix * normal), normalize(-q.xyz))); gl_Position = projectionMatrix * q; }',
        fragmentShader: `varying vec2 vU; varying float vR, vD; uniform float uTime, uK; ${GL_NOISE}
          void main(){
            float u = fract(vU.x - uTime * .34 + vU.y * .55), n = mix(vn(vec2(u * 15., vU.y * 7. - uTime)), vn(vec2((u - 1.) * 15., vU.y * 7. - uTime)), smoothstep(.8, 1., u)), f = mix(vn(vec2(u * 50., vU.y * 26. - uTime * 2.)), vn(vec2((u - 1.) * 50., vU.y * 26. - uTime * 2.)), smoothstep(.8, 1., u)), d = n * .65 + f * .35;
            float a = smoothstep(1.12 - uK, 1.42 - uK, d) * smoothstep(1., .55, vU.y) * smoothstep(.02, .3, vR) * smoothstep(3., 16., vD);
            gl_FragColor = vec4(mix(vec3(.055, .025, .04), vec3(.6, .32, .13), d * d * 1.5) + vec3(1.1, .16, .6) * pow(d, 9.), a * .94);
          }`,
      }),
    );
    this.veil.position.copy(this.roses[2].at);
    this.veil.renderOrder = 3;
    this.add(this.veil, ROSES[2].s - 400, ROSES[2].s);
    for (let i = 0; i < ROSES[2].n; i++) {
      const o = new THREE.Mesh(
        new THREE.CylinderGeometry(SPIT.wide * 0.8, 0.7, SPIT.long, 14, 12, true).rotateX(-Math.PI / 2).translate(0, 0, -SPIT.long / 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME, uK: { value: 0 } },
          vertexShader: 'varying vec2 vU; varying float vR; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.xy += vec2(sin(uTime * 23. + p.z * .12), cos(uTime * 19. + p.z * .1)) * (-p.z) * .014; vec4 q = modelViewMatrix * vec4(p, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-q.xyz))); gl_Position = projectionMatrix * q; }',
          fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime, uK; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * 26. - uTime * 15.)) * .6 + vn(vec2(vU.x * 24., vU.y * 60. - uTime * 28.)) * .4; float a = smoothstep(.3, .62, n) * (1. - smoothstep(.6, 1., vU.y)) * step(vU.y, uK) * (.35 + .65 * vR); gl_FragColor = vec4(mix(vec3(.12, .04, .2), vec3(1.7, .95, .3), n * n * 1.5), a); }`,
        }),
      );
      o.visible = false;
      g.root.add(o);
      this.breath.push(o);
    }
  }
  /** What strata.ts shows and hides by how far along the ship is. In a group of its own, so that it can be hidden here as well. */
  private add(o: THREE.Object3D, s0: number, s1 = s0) {
    this.near(new THREE.Group().add(o), s0, s1);
  }
  /** A spot on the sand, wherever that is. */
  private ground(s: number, a: number, out: THREE.Vector3) {
    const g = this.g;
    g.place(s, a, 0, out);
    const c = { ...g.at(s) };
    out.y = c.y + g.rise(c, s, a, out.x, out.z);
    return out;
  }
  private under(x: number, z: number, near: number) {
    const L = this.g.main,
      s = L.along(x, z, near),
      c = { ...L.at(s) };
    return c.y + this.g.rise(c, s, L.side(x, z, c), x, z);
  }

  /* ---------- what they are made of ---------- */
  /** A rose of the desert: thin blades that grow through one another, but of the void's glass and as big as a house. */
  private petals() {
    const b = new GeoBatch(seeded(3)),
      q = seeded(41),
      c = new THREE.Color(),
      m = new THREE.Matrix4(),
      blade = (r: number, thick: number) => {
        const n = 11,
          R = Array.from({ length: n }, () => 0.9 + q() * 0.2),
          ring = (k: number, z: number) =>
            R.map((w, i) => V(Math.cos((i / n) * TAU) * r * w * k, Math.sin((i / n) * TAU) * r * w * k * 1.12, z).applyMatrix4(m)),
          rim = ring(1, 0),
          // sand has set along the edges, and the nearer the heart the more of the void shows through
          tint = (p: THREE.Vector3) => c.setRGB(0.74, 0.42, 0.2).lerp(_c, smooth(8.6, 4.4, p.length()));
        for (const k of [1, -1]) {
          const lip = ring(0.82, k * thick),
            in1 = ring(0.4, k * thick * 1.1),
            mid = V(0, 0, k * thick * 1.15).applyMatrix4(m),
            put = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => {
              if (k < 0) [x, y] = [y, x];
              for (const v of [x, y, z]) {
                tint(v);
                b.pos.push(v.x, v.y, v.z);
                b.col.push(c.r, c.g, c.b);
              }
            };
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            put(rim[i], rim[j], lip[i]);
            put(rim[j], lip[j], lip[i]);
            put(lip[i], lip[j], in1[i]);
            put(lip[j], in1[j], in1[i]);
            put(in1[i], in1[j], mid);
          }
        }
      };
    for (let i = 0; i < 24; i++) {
      const up = 0.3 + Math.acos(1 - ((i + 0.5) / 24) * 1.25),
        t = i * 2.399,
        d = V(Math.sin(up) * Math.cos(t), Math.cos(up), Math.sin(up) * Math.sin(t)),
        r = 2.5 + q() * 1.5 + Math.cos(up) * 0.6;
      // a blade stands with its edge outward
      m.lookAt(V(), V().crossVectors(d, V(q() - 0.5, q() - 0.5, q() - 0.5)).normalize(), d).setPosition(d.multiplyScalar(5.4));
      blade(r, 0.2 + q() * 0.12);
    }
    for (let i = 0; i < 9; i++) {
      const t = q() * TAU,
        d = 8 + q() * 6;
      m.makeRotationFromEuler(new THREE.Euler(q() * 0.7, q() * 3, q() * 0.7)).setPosition(Math.cos(t) * d, -HEART + 0.4, Math.sin(t) * d);
      blade(1.2 + q() * 1.5, 0.16);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeVertexNormals();
    return g;
  }
  /** The scorpion's mark on it: pincers of black stone that have closed round it from below. */
  private grip() {
    const b = carving(51);
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU + 0.3,
        p = (r: number, y: number, o = 0) => [Math.cos(t + o) * r, y, Math.sin(t + o) * r] as const;
      sweep(b, [p(11, -4), p(12.4, 2), p(11.6, 8, 0.1), p(8.2, 13 + (i % 2) * 3, 0.2)], [1.9, 2.1, 1.4, 0.06], 8, i % 2 ? REGALIA.plate : REGALIA.lit, 0, V(-Math.sin(t), 0, Math.cos(t)));
      sweep(b, [p(12.5, 0.4), p(12.6, 2.4)], [2.35, 2.35], 8, 0xffffff, 1, V(-Math.sin(t), 0, Math.cos(t)));
    }
    return carveGeometry(b.build(), 0.4);
  }
  private readonly made = (hard: GeoBatch, soft: GeoBatch) => ({ hard: carveGeometry(hard.build(), 0.2), soft: smoothed(soft) });
  /** A young one, the size of a ship. Its face looks along +z. */
  private scorpion() {
    const b = carving(52),
      f = new GeoBatch(seeded(2), 0),
      T = carving(53),
      F = new GeoBatch(seeded(3), 0);
    f.add(lump(2.1, 1.3, 3.7), M(0, 1.9, 0), 0);
    for (let i = 0; i < 5; i++) plate(b, [[-2.1, -0.8], [2.1, -0.8], [2.3, 0.4], [0, 1.1], [-2.3, 0.4]], M(0, 3 - Math.abs(i - 2) * 0.18, 2.6 - i * 1.4, -Math.PI / 2 + 0.18, 0, 0, 1 - Math.abs(i - 1.6) * 0.09), { deep: 0.5, rim: 0.24, colour: i % 2 ? REGALIA.plate : REGALIA.lit });
    for (const k of [-1, 1]) {
      for (let i = 0; i < 4; i++) sweep(b, [[k * 1.6, 1.8, 1.6 - i * 1.3], [k * 4.2, 3.6, 2.4 - i * 1.7], [k * 6.2, -0.8, 2.9 - i * 2.1]], [0.42, 0.34, 0.08], 6, REGALIA.stone);
      sweep(b, [[k * 1.6, 1.7, 2.8], [k * 4, 2.1, 4.4], [k * 3.7, 2.2, 6.6]], [0.6, 0.8, 1.1], 7, REGALIA.plate);
      sweep(b, [[k * 3.7, 2.2, 6.4], [k * 4.9, 2.3, 8.4], [k * 3.4, 2.2, 10.4]], [1.2, 0.9, 0.05], 7, REGALIA.lit);
      sweep(b, [[k * 3.4, 2.2, 6.6], [k * 2.3, 2.2, 8], [k * 2.7, 2.2, 9.6]], [0.8, 0.55, 0.04], 6, 0xffffff, 1);
    }
    // the tail stands on its root, and comes over the back
    const path: (readonly [number, number, number])[] = [[0, 0, 0], [0, 3.6, -2.6], [0, 8.2, -2.4], [0, 11, 1.2]];
    sweep(T, path, [1.15, 0.95, 0.75, 0.9], 8, REGALIA.plate, 0, V(1));
    for (let i = 0; i < 5; i++) {
      const u = 0.15 + i * 0.19,
        p = new THREE.CatmullRomCurve3(path.map(q => V(...q))).getPoint(u);
      sweep(T, [[p.x, p.y - 0.25, p.z], [p.x, p.y + 0.35, p.z]], [1.3 - i * 0.08, 1.3 - i * 0.08], 8, 0xffffff, 1);
    }
    sweep(T, [[0, 11, 1.4], [0, 11, 3.4], [0, 9.2, 5]], [0.7, 0.5, 0.04], 7, 0xffffff, 1, V(1));
    F.add(lump(1.2, 1.1, 1.2), M(0, 11.1, 1.2), 0);
    return { ...this.made(b, f), parts: [{ ...this.made(T, F), at: V(0, 2.2, -3.4) }], eye: gem(1.7, 6, 7, 0), at: V(0, 12.4, 1) };
  }
  /** Two cases of black stone that shut over it. Only when they open is there anything to hurt. */
  private scarab() {
    const b = carving(54),
      f = new GeoBatch(seeded(4), 0);
    f.add(lump(1.9, 1.1, 2.5), M(0, 0, 0), 0);
    plate(b, [[-1.7, -0.6], [1.7, -0.6], [1.5, 0.9], [0, 1.5], [-1.5, 0.9]], M(0, 0.9, 2.2, -Math.PI / 2 + 0.5), { deep: 0.6, rim: 0.26, colour: REGALIA.lit });
    arc(b, 1.9, 0.6, 0.4, 0.5, Math.PI - 0.5, 0xffffff, { gold: 1, n: 10, taper: 0.8, mat: M(0, 0.2, 2.6, Math.PI / 2 - 0.5) });
    for (const k of [-1, 1]) for (let i = 0; i < 3; i++) sweep(b, [[k * 1.4, -0.4, 1.3 - i * 1.3], [k * 2.9, -0.5, 1.9 - i * 1.7], [k * 3.2, -1.8, 2.2 - i * 2]], [0.3, 0.24, 0.05], 5, REGALIA.stone);
    const parts = [-1, 1].map(k => {
      const w = carving(55);
      // a quarter of an egg, with gold down the seam and two ridges of it along the back
      w.add(new THREE.SphereGeometry(1, 12, 8, k > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI, 0, Math.PI / 2), M(k * 0.06, -0.85, -1.9, 0, 0, 0, 2.5, 2, 3.4), REGALIA.lit);
      const ridge = (x: number, r: number, colour: number, gold: number) =>
        sweep(w, Array.from({ length: 7 }, (_, i) => {
          const t = 0.12 + (i / 6) * (Math.PI - 0.24),
            f = Math.sqrt(1 - x * x);
          return [k * (x * 2.5 + 0.1), -0.85 + Math.sin(t) * 2 * f, -1.9 + Math.cos(t) * 3.4 * f] as const;
        }), [0.1, r, 0.1], 5, colour, gold, V(1));
      ridge(0, 0.2, 0xffffff, 1);
      ridge(0.42, 0.13, 0xffffff, 1);
      ridge(0.76, 0.13, 0xffffff, 1);
      return { hard: carveGeometry(w.build(), 0.16), soft: null, at: V(0, 1.15, 1.6) };
    });
    return { ...this.made(b, f), parts, eye: gem(1.5, 6, 8, 0), at: V(0, 1.1, -0.9) };
  }
  /** A neck as tall as a house out of the sand, and a hood of gold and black round a pink stone. */
  private cobra() {
    const b = carving(56),
      f = new GeoBatch(seeded(5), 0),
      N = carving(57),
      F = new GeoBatch(seeded(6), 0);
    f.add(lump(3, 1.4, 3), M(0, 0.2, 0), 0);
    for (const [r, y, w] of [[5.2, 0.2, 1.7], [3.6, 2.1, 1.5]]) {
      b.add(new THREE.TorusGeometry(r, w, 8, 22), M(0, y, 0, Math.PI / 2 + 0.08, 0.05), REGALIA.plate);
      b.add(new THREE.TorusGeometry(r, w * 0.3, 5, 22), M(0, y + w * 0.86, 0, Math.PI / 2 + 0.08, 0.05), 0xffffff, { gold: 1 });
    }
    const path: (readonly [number, number, number])[] = [[0, -3, 0], [0, 4, -1.8], [0, 10, -1.6], [0, 15, 0.6], [0, 17.6, 3]];
    sweep(N, path, [2, 1.7, 1.5, 1.5, 1.2], 10, REGALIA.plate, 0, V(1));
    const curve = new THREE.CatmullRomCurve3(path.map(p => V(...p)));
    for (let i = 0; i < 8; i++) {
      const p = curve.getPoint(0.1 + i * 0.09);
      plate(N, [[-1.5, 0], [1.5, 0], [1.1, 1.5], [0, 2.1], [-1.1, 1.5]], M(0, p.y, p.z + 1.4, -0.1), { deep: 0.4, rim: 0.2, colour: i % 2 ? 0xd9b25a : REGALIA.lit });
    }
    // the hood, spread like a hand, with the ribs showing through it
    for (const k of [-1, 1]) {
      plate(N, k > 0 ? [[0, 0], [2, 0.8], [5.6, 4.4], [6.8, 7.4], [5, 9.8], [1.6, 10.8], [0, 10.4]] : [[0, 10.4], [-1.6, 10.8], [-5, 9.8], [-6.8, 7.4], [-5.6, 4.4], [-2, 0.8], [0, 0]], M(0, 7.6, -0.5, 0.1, k * -0.42, 0), { deep: 0.4, rim: 0.34, colour: REGALIA.lit });
      for (let i = 0; i < 4; i++) sweep(N, [[k * 0.8, 9.2 + i * 1.9, 0.5], [k * (2.6 + Math.sin(i + 0.6) * 0.6), 10.4 + i * 1.9, 1.5], [k * (4.6 + Math.sin(i + 0.6)), 11 + i * 1.9, 2.5]], [0.26, 0.2, 0.03], 5, 0xffffff, 1);
    }
    N.add(new THREE.IcosahedronGeometry(1, 1), M(0, 18.4, 3.8, 0.24, 0, 0, 2, 1.25, 3.3), REGALIA.lit);
    plate(N, [[-1.3, -2.4], [1.3, -2.4], [1.7, 0], [0, 3], [-1.7, 0]], M(0, 19.5, 3.4, Math.PI / 2 + 0.24), { deep: 0.4, rim: 0.24, colour: REGALIA.plate });
    for (const k of [-1, 1]) {
      N.add(new THREE.ConeGeometry(0.24, 1.9, 5), M(k * 0.7, 16.9, 5.6, Math.PI), 0xffffff, { gold: 1 });
      N.add(new THREE.OctahedronGeometry(0.6, 0), M(k * 1.6, 18.9, 5), 0xffffff, { gold: 1 });
    }
    F.add(lump(1.3, 1.1, 1.8), M(0, 17.6, 3), 0);
    return { ...this.made(b, f), parts: [{ ...this.made(N, F), at: V() }], eye: gem(2.1, 6, 10, 0), at: V(0, 14.4, 2.1) };
  }
  /** The sand round one, gone black and violet, with the void showing through the cracks. It lies on the ground wherever that goes. */
  private blight(s: number, a: number) {
    const n = 48,
      rows = 13,
      pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      p = this.ground(s, a, V());
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= n; j++) {
        const r = (i / rows) * 52,
          t = (j / n) * TAU,
          x = p.x + Math.cos(t) * r,
          z = p.z + Math.sin(t) * r;
        pos.push(x, this.under(x, z, s) + 0.5, z);
        uv.push(Math.cos(t) * r, Math.sin(t) * r);
        if (!i || !j) continue;
        const o = pos.length / 3 - 1;
        idx.push(o, o - n - 1, o - 1, o - 1, o - n - 1, o - n - 2);
      }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    // It goes on right after the ground and before whatever stands on it (`STANDS`), with a small nudge toward the eye. Drawn last, with
    // a nudge big enough to clear the ground from far off, it covered the guards up to their tails.
    const m = new THREE.ShaderMaterial({
        blending: THREE.CustomBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uK: { value: 1 } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz *= 1. - .012 - .4 / max(length(p.xyz), 4.); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; uniform float uTime, uK; ${GL_NOISE}
          void main(){
            float r = length(vU) / 52., n = vn(vU * .12 + 7.) * .6 + vn(vU * .31) * .4, edge = uK * (.62 + .42 * n) - r;
            if (edge < 0.) discard;
            float c1 = abs(vn(vU * .17 + 3.) - .5), c2 = abs(vn(vU * .43 + 11.) - .5), crack = max(smoothstep(.045, .0, c1), smoothstep(.03, .0, c2) * .6);
            float beat = .65 + .35 * sin(uTime * 2.2 - r * 9.);
            vec3 c = mix(vec3(.05, .025, .085), vec3(.15, .07, .2), vn(vU * .8)) + vec3(1.9, .28, 1.1) * crack * beat * smoothstep(1., .1, r / max(uK, .01));
            gl_FragColor = vec4(c, smoothstep(0., .16, edge) * .88);
          }`,
      }),
      o = new THREE.Mesh(q, m);
    o.renderOrder = 1;
    this.add(o, s);
    return m;
  }

  /* ---------- coming and going ---------- */
  reset() {
    this.on = false;
    this.told.clear();
    this.thick = 1;
    this.roses.forEach((r, i) => {
      r.hp = ROSES[i].hp;
      r.gone = -1;
      r.root.visible = r.ray.visible = true;
      r.root.children[0].visible = true;
      r.mark.alive = false;
      r.bad.uniforms.uK.value = 1;
      r.stone.r = 13.4;
      r.stone.top = r.at.y + 17;
      r.root.children[1].visible = true;
      r.root.children[1].position.y = 0;
      for (const o of r.guards) {
        o.up = 0;
        o.t = o.dead = -1;
        o.rest = 1.2 + o.i * 0.9;
        o.mark.alive = o.root.visible = false;
        o.mark.hp = HP[o.kind];
      }
    });
    for (const d of this.drops) d.o.visible = false;
    for (const b of this.breath) b.visible = false;
  }
  /** All of it gone already, for whoever starts again after it. */
  clear() {
    for (const r of this.roses) {
      r.gone = 9;
      r.root.visible = r.ray.visible = r.mark.alive = false;
      r.bad.uniforms.uK.value = 0;
      r.stone.r = 0;
      r.stone.top = -1e4;
      for (const o of r.guards) o.dead = 9;
    }
    this.thick = 0;
  }
  end() {
    this.on = false;
    for (const m of this.marks) m.alive = false;
  }
  get left() {
    return this.roses.filter(r => r.gone < 0).length;
  }
  /** One of these is shot. True if that finished it. */
  strike(c: SandMark, dmg: number, game: GameManager) {
    c.hit = 1;
    const r = this.roses.find(q => q.mark === c);
    if (r) {
      if ((r.hp -= dmg) > 0) return false;
      this.break(r, game);
      return true;
    }
    for (const q of this.roses)
      for (const o of q.guards) {
        if (o.mark !== c) continue;
        // a shell that is shut turns nearly everything
        const shut = o.kind === 'scarab' && o.t < 0;
        if ((c.hp -= dmg * (shut ? 0.3 : 1)) > 0) {
          if (shut && Math.random() < 0.5) this.audio.tick();
          return false;
        }
        this.fell(o, game);
        return true;
      }
    return false;
  }
  private fell(o: Guard, game: GameManager | null) {
    const p = o.mark.pos,
      v = o.mark.vel;
    o.dead = 0;
    o.mark.alive = o.root.visible = false;
    this.fx.blast(p.x, p.y, p.z, v.x * 0.3, v.z * 0.3);
    for (let i = 0; i < 16; i++) this.fx.shard(p.x, p.y, p.z, rand(-20, 20), rand(2, 22), rand(-20, 20), rand(0.6, 1.4), rand(0.4, 1.1), 0.14, 0.09, 0.22);
    this.audio.boom(p.x, p.z);
    if (!game) return;
    fill(game.skiff, 0.35);
    game.rig.shake(0.18);
    if (o.kind === 'cobra' && o.home.guards.every(q => q.dead >= 0)) game.hud.toast('The storm is down. *Break the crystal*');
  }
  private break(r: Rose, game: GameManager) {
    const p = r.mark.pos,
      k = game.skiff;
    r.gone = 0;
    r.mark.alive = false;
    r.root.children[0].visible = r.ray.visible = false;
    r.stone.r = 0;
    r.stone.top = -1e4;
    for (const o of r.guards) if (o.dead < 0 && o.up > 0) this.fell(o, null);
    this.fx.flash(p.x, p.y, p.z, 26, 0.35, 2.1, 0.55, 1.5); // no brighter: it is often broken from right beside it
    this.fx.shock(p.x, p.y, p.z, 70, 1, 2.6, 0.7, 1.9, false);
    this.fx.shock(p.x, p.y - 6, p.z, 60, 1.3, 2.8, 1.8, 0.6);
    for (let i = 0; i < 70; i++) this.fx.shard(p.x + rand(-5, 5), p.y + rand(-5, 5), p.z + rand(-5, 5), rand(-34, 34), rand(4, 40), rand(-34, 34), rand(1, 2.6), rand(0.5, 2.2), 1.5, 0.3, 0.95);
    for (let i = 0; i < 60; i++) this.fx.spark(p.x, p.y, p.z, rand(-40, 40), rand(-10, 44), rand(-40, 40), rand(0.5, 1.4), rand(0.12, 0.34), 3.4, 0.8, 2.2, 6, 0.8);
    this.audio.boom(p.x, p.z);
    this.audio.chime(this.roses.length - this.left);
    this.audio.crumble();
    game.rig.shake(0.55);
    game.rig.punch(7);
    fill(k, 1);
    k.kick(1);
    const n = this.left;
    if (n) game.hud.call(n === 1 ? 'ONE CRYSTAL LEFT' : `${n} CRYSTALS LEFT`, 'hot');
    else {
      game.hud.call('CRYSTALS BROKEN', 'hot');
      game.hud.toast('*The void lets go of the desert*');
      this.audio.fanfare();
    }
  }

  /* ---------- every frame ---------- */
  update(dt: number, game: GameManager, over: boolean) {
    const g = this.g,
      k = game.skiff;
    if (g.s < GATE - 900) return;
    this.on = over;
    this.hitT -= dt;
    this.roses.forEach((r, i) => {
      const m = r.mark,
        c = r.glow.uniforms.uTint.value as THREE.Color,
        far = k.pos.distanceTo(r.at);
      m.hit = damp(m.hit, 0, 8, dt);
      if (r.gone >= 0) {
        r.gone += dt;
        r.bad.uniforms.uK.value = 1 - smooth(0.2, 3.2, r.gone);
        // what held it lets go, and the sand takes it
        const grip = r.root.children[1];
        grip.position.y = -21 * smooth(0.3, 2.6, r.gone) ** 1.5;
        grip.visible = r.gone < 2.7;
      } else {
        const beat = 1 + 0.1 * Math.sin(TIME.value * 2.2 + i);
        c.setRGB(...REGALIA.pink).multiplyScalar(beat + m.hit * 1.8);
        r.root.children[0].scale.setScalar(1 + m.hit * 0.03 + 0.012 * Math.sin(TIME.value * 2.2 + i));
        m.alive = over && !(i === 2 && r.guards.some(o => o.dead < 0));
        if (over && far < STIR + 40 && !this.told.has(ROSES[i].kind)) {
          this.told.add(ROSES[i].kind);
          game.hud.toast(
            { scorpion: '*Break the void crystal.* Scorpions throw hot glass, so keep moving', scarab: 'Scarabs shield this one. *Shoot them when their shells open*', cobra: 'Cobras hold up the storm. *Shoot all three*' }[ROSES[i].kind],
          );
        }
      }
      for (const o of r.guards) if (o.dead < 0) this.keep(o, dt, game, over && far < STIR);
    });
    // the storm, and what it does to a ship that flies into it
    const last = this.roses[2],
      held = last.guards.filter(o => o.dead < 0).length;
    this.thick = damp(this.thick, last.gone >= 0 || !held ? 0 : 0.55 + held * 0.15, 1.6, dt);
    this.veil.visible = this.thick > 0.03;
    this.veil.material.uniforms.uK.value = this.thick;
    this.veil.rotation.y -= dt * 0.8;
    if (held && over) {
      const dx = k.pos.x - last.at.x,
        dz = k.pos.z - last.at.z,
        d = Math.hypot(dx, dz) || 1;
      if (d < VEIL * 1.25 && k.pos.y < last.at.y + 60) {
        const q = 1 - smooth(VEIL * 0.7, VEIL * 1.25, d);
        k.vel.x += ((dx / d) * 150 - (dz / d) * 120) * (0.4 + q) * dt;
        k.vel.z += ((dz / d) * 150 + (dx / d) * 120) * (0.4 + q) * dt;
      }
    }
    this.melt(dt, game);
  }
  private hurt(game: GameManager, n: number, x: number, z: number) {
    if (this.hitT > 0) return;
    this.hitT = 0.5;
    game.skiff.damage(n, x, z);
    game.skiff.vel.multiplyScalar(0.72);
  }
  private keep(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const m = o.mark,
      r = o.home,
      was = _p.copy(m.pos);
    if (awake && !o.up) {
      o.up = 1e-4;
      o.root.visible = true;
      const a = (o.i / r.guards.length) * TAU;
      o.yaw = a;
    }
    if (!o.up) return;
    if (o.up < 1) {
      o.up = Math.min(1, o.up + dt * (o.kind === 'cobra' ? 0.85 : 1.3));
      if (o.up >= 1) m.alive = true;
      if (o.kind !== 'scarab') for (let i = 0; i < 2; i++) this.fx.puff(m.pos.x + rand(-5, 5), r.at.y + rand(0, 3), m.pos.z + rand(-5, 5), rand(-8, 8), rand(3, 14), rand(-8, 8), rand(0.5, 1.1), rand(1, 2.6), 0.88, 0.62, 0.36);
    }
    if (!this.on) m.alive = false;
    m.hit = damp(m.hit, 0, 8, dt);
    o.rest -= dt;
    if (o.kind === 'scorpion') this.scuttle(o, dt, game, awake);
    else if (o.kind === 'scarab') this.wheel(o, dt, game, awake);
    else this.rear(o, dt, game, awake);
    if (dt > 0) m.vel.copy(m.pos).sub(was).multiplyScalar(1 / dt);
    if (m.vel.lengthSq() > 2e4) m.vel.set(0, 0, 0);
    o.root.scale.setScalar(1 + m.hit * 0.05);
  }
  /** Walks round its crystal with its face to you, and throws glass off the end of its tail to where you are going to be. */
  private scuttle(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const k = game.skiff,
      r = o.home,
      R = o.root,
      T = TIME.value,
      a = (o.i / r.guards.length) * TAU + T * 0.13 + Math.sin(T * 0.5 + o.i * 2) * 0.35,
      far = 27 + Math.sin(T * 0.37 + o.i * 1.7) * 5,
      x = r.at.x + Math.cos(a) * far,
      z = r.at.z + Math.sin(a) * far;
    R.position.set(x, this.under(x, z, ROSES[r.i].s) - 9 * (1 - smooth(0, 1, o.up)) + Math.abs(Math.sin(T * 9 + o.i)) * 0.25, z);
    o.yaw += wrapAngle(Math.atan2(k.pos.x - x, k.pos.z - z) - o.yaw) * (1 - Math.exp(-4 * dt));
    if (o.t < 0 && o.rest < 0 && awake && o.up >= 1 && !k.dead) o.t = 0;
    let whip = Math.sin(T * 2.3 + o.i) * 0.07;
    if (o.t >= 0) {
      const had = o.t;
      o.t += dt;
      whip = o.t < GLASS.tell ? -0.55 * smooth(0, GLASS.tell * 0.8, o.t) : lerp(0.75, 0, smooth(GLASS.tell + 0.1, GLASS.tell + 0.6, o.t));
      if (o.t < GLASS.tell && Math.random() < dt * 40) this.fx.spark(o.mark.pos.x, o.mark.pos.y, o.mark.pos.z, rand(-6, 6), rand(0, 8), rand(-6, 6), 0.35, 0.14, 3.4, 1.4, 0.3, 0, 1);
      if (had < GLASS.tell && o.t >= GLASS.tell) this.throw(o, k.pos, k.vel);
      if (o.t > GLASS.tell + 0.6) {
        o.t = -1;
        o.rest = rand(GLASS.rest[0], GLASS.rest[1]);
      }
    }
    R.rotation.set(0, o.yaw, Math.sin(T * 9 + o.i) * 0.03);
    o.part[0].rotation.x = whip;
    // its weak spot is the stone on its tail, and the body under it counts as well
    o.mark.pos.set(x + Math.sin(o.yaw) * -1.6, R.position.y + 8.4, z + Math.cos(o.yaw) * -1.6);
  }
  private throw(o: Guard, to: THREE.Vector3, v: THREE.Vector3) {
    const d = this.drops.find(q => !q.o.visible),
      p = o.mark.pos;
    if (!d) return;
    const far = p.distanceTo(to),
      t = GLASS.fly * clamp(far / 90, 0.7, 1.5);
    d.o.visible = true;
    d.t = 0;
    d.o.position.copy(p).y += 4;
    d.v.copy(to).addScaledVector(v, t * 0.85).sub(d.o.position).multiplyScalar(1 / t);
    d.v.y += 0.5 * 34 * t;
    this.audio.burr(p.x, p.z);
  }
  private melt(dt: number, game: GameManager) {
    const k = game.skiff;
    for (const d of this.drops) {
      if (!d.o.visible) continue;
      const p = d.o.position;
      d.t += dt;
      d.v.y -= 34 * dt;
      p.addScaledVector(d.v, dt);
      d.o.scale.set(1, 1, 1).multiplyScalar(1 + 0.16 * Math.sin(d.t * 22));
      for (let i = 0; i < 2; i++) this.fx.spark(p.x + rand(-1, 1), p.y + rand(-1, 1), p.z + rand(-1, 1), d.v.x * 0.2, d.v.y * 0.2, d.v.z * 0.2, rand(0.3, 0.7), rand(0.14, 0.3), 3.3, rand(0.9, 1.6), 0.2, 6, 1);
      const hit = p.distanceToSquared(k.pos) < GLASS.r * GLASS.r && !k.phased,
        low = d.t > 0.3 && p.y < this.g.height(p.x, p.z) + 0.6;
      if (!hit && !low && d.t < 5) continue;
      d.o.visible = false;
      if (hit) this.hurt(game, 7, d.v.x > 0 ? 1 : -1, 0);
      // it sets where it lands, in splinters
      this.fx.shock(p.x, p.y, p.z, 11, 0.35, 3, 1.3, 0.3);
      for (let i = 0; i < 12; i++) this.fx.shard(p.x, p.y, p.z, rand(-14, 14), rand(2, 18), rand(-14, 14), rand(0.5, 1.1), rand(0.3, 0.8), 1.7, 0.75, 0.2);
      this.audio.burst(p.x, p.z);
    }
  }
  /** Round and round the crystal with its shell shut, until it opens up and comes for you. A roll into one breaks it. */
  private wheel(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const k = game.skiff,
      r = o.home,
      R = o.root,
      T = TIME.value,
      n = r.guards.length,
      tilt = (o.i % 3) * 0.9 - 0.9,
      a = (o.i / n) * TAU + T * 0.95,
      p = o.mark.pos,
      post = _q.set(Math.cos(a) * 14, Math.sin(a) * 14 * Math.sin(tilt) * 0.55 + 2.4, Math.sin(a) * 14 * lerp(1, Math.cos(tilt), 0.4)).add(r.mark.pos);
    let open = 0;
    const others = r.guards.some(q => q !== o && q.t >= 0 && q.t < CHARGE.tell + 0.5);
    if (o.t < 0) {
      if (o.up < 1) p.copy(post).y += 60 * (1 - smooth(0, 1, o.up)) ** 2;
      else p.lerp(post, 1 - Math.exp(-3.4 * dt));
      o.yaw += wrapAngle(Math.atan2(-Math.sin(a), Math.cos(a)) - o.yaw) * (1 - Math.exp(-6 * dt));
      if (o.rest < 0 && !others && awake && o.up >= 1 && !k.dead) {
        o.t = 0;
        this.audio.slamTell(p.x, p.z);
      }
    } else {
      o.t += dt;
      open = smooth(0, CHARGE.tell * 0.7, o.t) * smooth(CHARGE.tell + CHARGE.fly + 0.5, CHARGE.tell + CHARGE.fly, o.t);
      if (o.t < CHARGE.tell) {
        // out from the crystal, and up, so that it can be seen to be coming
        _q.copy(p).sub(r.mark.pos).setY(0).normalize().multiplyScalar(22 * dt);
        p.add(_q).y += 9 * dt;
        o.aim.copy(k.pos).addScaledVector(k.vel, 0.45).sub(p).normalize();
        this.fx.spark(p.x, p.y, p.z, rand(-9, 9), rand(-3, 9), rand(-9, 9), 0.35, 0.13, 3.2, 0.7, 2, 0, 0.5);
      } else if (o.t < CHARGE.tell + CHARGE.fly) {
        // it can turn a little on the way
        _q.copy(k.pos).sub(p);
        if (_q.dot(o.aim) > 0) o.aim.lerp(_q.normalize(), 1 - Math.exp(-1.1 * dt)).normalize();
        p.addScaledVector(o.aim, CHARGE.speed * dt);
        p.y = Math.max(p.y, this.g.height(p.x, p.z) + 3);
        for (let i = 0; i < 2; i++) this.fx.spark(p.x + rand(-1.5, 1.5), p.y + rand(-1, 1), p.z + rand(-1.5, 1.5), 0, 0, 0, 0.4, 0.17, 2.4, 0.6, 2.8, 0, 0);
        if (p.distanceToSquared(k.pos) < CHARGE.r * CHARGE.r) {
          if (k.safe > 0 || k.plated) {
            this.fell(o, game);
            return;
          }
          this.hurt(game, 8, o.aim.x, o.aim.z);
          this.audio.slam(p.x, p.z);
          k.vel.addScaledVector(o.aim, 30);
          o.t = CHARGE.tell + CHARGE.fly;
        }
      } else {
        p.lerp(post, 1 - Math.exp(-1.5 * dt));
        if (p.distanceToSquared(post) < 90 || o.t > CHARGE.tell + CHARGE.fly + 4) {
          o.t = -1;
          o.rest = rand(CHARGE.rest[0], CHARGE.rest[1]) + o.i * 0.15;
        }
      }
      o.yaw += wrapAngle(Math.atan2(o.aim.x, o.aim.z) - o.yaw) * (1 - Math.exp(-9 * dt));
    }
    R.position.copy(p);
    R.rotation.set(o.t >= CHARGE.tell ? -Math.asin(clamp(o.aim.y, -1, 1)) : 0, o.yaw, o.t < 0 ? Math.sin(T * 3 + o.i) * 0.2 : 0);
    o.part.forEach((w, i) => w.rotation.set(open * 0.75, 0, (i ? 1 : -1) * open * (0.95 + 0.12 * Math.sin(T * 60))));
  }
  /** Sways over the sand. It leans back with its hood wide, and then breathes the storm at you in one line that it can hardly turn. */
  private rear(o: Guard, dt: number, game: GameManager, awake: boolean) {
    const k = game.skiff,
      r = o.home,
      R = o.root,
      T = TIME.value,
      a = (o.i / r.guards.length) * TAU + 0.5,
      x = r.at.x + Math.cos(a) * 46,
      z = r.at.z + Math.sin(a) * 46,
      y = this.under(x, z, ROSES[r.i].s),
      ray = this.breath[o.i],
      neck = o.part[0];
    o.yaw += wrapAngle(Math.atan2(k.pos.x - x, k.pos.z - z) - o.yaw) * (1 - Math.exp(-(o.t > SPIT.tell ? 0.5 : 3.4) * dt));
    const others = r.guards.some(q => q !== o && q.dead < 0 && q.t >= 0);
    if (o.t < 0 && o.rest < 0 && !others && awake && o.up >= 1 && !k.dead && k.pos.distanceTo(R.position) < SPIT.long) {
      o.t = 0;
      this.audio.slamTell(x, z);
    }
    let lean = Math.sin(T * 1.3 + o.i * 2) * 0.09;
    const mouth = _m.set(0, 17.6, 6.4);
    ray.visible = false;
    if (o.t >= 0) {
      o.t += dt;
      const back = smooth(0, SPIT.tell * 0.7, o.t) * smooth(SPIT.tell + 0.12, SPIT.tell - 0.08, o.t);
      lean = -0.34 * back + 0.2 * smooth(SPIT.tell - 0.05, SPIT.tell + 0.1, o.t) * smooth(SPIT.tell + SPIT.last + 0.4, SPIT.tell + SPIT.last, o.t);
      neck.rotation.set(lean, 0, 0);
      R.rotation.set(0, o.yaw, 0);
      R.updateMatrixWorld(true);
      neck.localToWorld(mouth);
      if (o.t < SPIT.tell) {
        // it draws the sand in: that is the moment to be somewhere else
        o.aim.copy(k.pos).addScaledVector(k.vel, 0.25).sub(mouth).normalize();
        for (let i = 0; i < 2; i++) {
          const q = _q.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(9);
          this.fx.spark(mouth.x + q.x, mouth.y + q.y, mouth.z + q.z, q.x * -3, q.y * -3, q.z * -3, 0.32, 0.16, 3, 1.5, 0.5, 0, 0);
        }
      } else if (o.t < SPIT.tell + SPIT.last) {
        const u = o.t - SPIT.tell;
        if (u - dt <= 0) this.audio.dive(x, z);
        o.aim.lerp(_q.copy(k.pos).sub(mouth).normalize(), 1 - Math.exp(-0.75 * dt)).normalize();
        ray.visible = true;
        ray.position.copy(mouth);
        ray.lookAt(_q.copy(mouth).sub(o.aim));
        ray.material.uniforms.uK.value = smooth(0, 0.35, u) * smooth(SPIT.last, SPIT.last - 0.2, u);
        const reach = SPIT.long * Math.min(1, u / 0.35),
          along = _q.copy(k.pos).sub(mouth).dot(o.aim);
        if (along > 0 && along < reach && _q.addScaledVector(o.aim, -along).length() < 1.6 + (SPIT.wide * along) / SPIT.long + 1.2 && !k.phased && !(k.safe > 0)) this.hurt(game, 7, o.aim.x, o.aim.z);
      } else if (o.t > SPIT.tell + SPIT.last + 0.4) {
        o.t = -1;
        o.rest = rand(SPIT.rest[0], SPIT.rest[1]);
      }
    }
    R.position.set(x, y - 24 * (1 - smooth(0, 1, o.up)), z);
    R.rotation.set(0, o.yaw, Math.sin(T * 1.1 + o.i) * 0.07);
    neck.rotation.set(lean, 0, 0);
    R.updateMatrixWorld(true);
    neck.localToWorld(o.mark.pos.set(0, 14.6, 1.6));
    if (o.dead >= 0) ray.visible = false;
  }
}
const _p = V(),
  _q = V(),
  _m = V(),
  _c = new THREE.Color(0.62, 0.05, 0.4);
