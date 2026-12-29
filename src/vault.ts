/* SKYHENGE GUARDIANS / vault.ts
   Where the game opens: the chamber under the volcano in which the ship has slept longer than anyone knows, and how it is woken. It is told
   without a word or a sign. Light falls through a well in the roof. The Sky Dragon passes over it, looks in and calls, and is chained before
   your eyes; the light turns to the void's, the last gold left in the empty cradles runs together into yours, and the ship comes on. Its first
   push breaks it out. `t` is the whole of it: what is lit, where the lens is and what hangs or lies where follow from that alone, so that a
   press can go on to the next part of it and nothing is left half done. Sounds and dust are set off as it passes their moment (`BEATS`). */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp, rand, seeded, smooth } from './config';
import { carveGeometry } from './bake';
import { drive } from './dragon';
import { BONES } from './dragonskin';
import { CARVED } from './patina';
import { GL_NOISE, SURFACE, TIME } from './textures';
import { GeoBatch, M, PropBatch, box, cyl, isleOf } from './world';
import type { Prop, WorldBuilder } from './world';
import type { PlayerSkiff } from './entities';
import type { GameManager } from './main';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _p = V(),
  _q = V(),
  _c = new THREE.Color();

/** Everything below is in metres from the middle of the chamber, where the ship lies: x to its right, y up, z behind it. */
const PAVED = { y: -14.2, r: 19.5 },
  DAIS = { y: -12.4, r: 9.2 },
  /** How high the ship's middle lies while it sleeps, and once it hovers. */
  REST = { low: -9.5, up: -8.4 },
  /** The well: how far ahead of the ship, how wide where it comes through the roof and at its top, and how high those are. */
  WELL = { z: -4, r: 8.6, wide: 17, low: 17, top: 36 },
  /** The other cradles, all empty: which way from the ship's nose, and how far out. */
  BERTHS = [50, 92, 134, -134, -92, -50].map(d => (d / 180) * Math.PI),
  OUT = 17.3,
  /** An arm of the cradle, two either side: how far out it stands, how many stones it is made of, how long the first is, how much smaller each is
      than the one below, how far it leans in from that, and how far out the first one leans. So every stone is the same, but for its size. */
  ARM = { x: 6.3, n: 7, long: 2.5, less: 0.87, bend: 0.29, lean: 0.38, z: [-3.3, 3.5] };

/** When things happen, in seconds. */
export const BEATS = {
  /** The Dragon goes over, comes back to look in, and calls. */
  pass: 1.3,
  look: 2.7,
  call: 3.15,
  chains: [4.2, 4.6, 5],
  /** The lens comes down to the ship, and stones with it. */
  down: 5.3,
  /** The gold sets off, reaches the ship, and the ship coughs and dies. */
  gold: 6.5,
  cough: 7.75,
  /** It comes on; and from here it is the player's. */
  on: 8.8,
  yours: 9.5,
} as const;
/** Where a press goes on to: the ship with the gold about to run, then the moment it comes on. */
const PARTS = [BEATS.gold - 0.1, BEATS.on - 0.1];

/** Light on stone that comes from nowhere but itself: gold let into the floor, which runs, and cracks in the roof with the void behind them.
    `aRun` is x how far along, y across it from -1 to 1, z what it is: 0 a berth's own line, 1 the rings round the ship, 2 to 4 the cracks each chain opens. */
const inlay = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uFront: { value: 0 }, uSpent: { value: 0 }, uGold: { value: 0 }, uCrack: { value: V() } },
    vertexShader: `
      attribute vec3 aRun;
      varying vec3 vRun;
      void main(){ vRun=aRun; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
    `,
    fragmentShader: `
      uniform float uTime,uFront,uSpent,uGold;
      uniform vec3 uCrack;
      varying vec3 vRun;
      ${GL_NOISE}
      void main(){
        float e=1.-vRun.y*vRun.y;
        vec3 c;
        if(vRun.z<1.5){
          float d=uFront-vRun.x, on=smoothstep(0.,.5,d), head=exp(-d*d*.22)*step(-.6,d);
          // what has given its light away goes dark behind it
          float left=vRun.z<.5 ? 1.-.93*smoothstep(0.,7.,uSpent-vRun.x) : uGold;
          c=vec3(2.5,1.25,.32)*on*left*(.86+.14*sin(vRun.x*1.7-uTime*5.))+vec3(3.4,2.4,1.1)*head;
          c*=e;
        } else {
          float k=vRun.z<2.5?uCrack.x:vRun.z<3.5?uCrack.y:uCrack.z;
          float grown=smoothstep(0.,.18,k*1.2-vRun.x);
          c=vec3(.8,.13,1.75)*grown*e*(.62+.38*vn(vec2(vRun.x*9.+vRun.z*7.,uTime*1.4)))*min(k,1.6);
        }
        gl_FragColor=vec4(c,1.);
      }
    `,
  });
/** The sky at the top of the well. */
const skylight = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uC: { value: new THREE.Color() } },
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      uniform float uTime; uniform vec3 uC; varying vec2 vP;
      ${GL_NOISE}
      void main(){
        float n=vn(vP*.045+uTime*.10)*.6+vn(vP*.11-uTime*.16)*.4;
        gl_FragColor=vec4(uC*(.5+n*.95),1.);
      }
    `,
  });
/** What falls through it: a column of lit dust, thickest where you look along its edge. */
const column = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uC: { value: new THREE.Color() } },
    vertexShader: `
      varying vec3 vN,vE; varying vec2 vU;
      void main(){ vU=uv; vec4 m=modelViewMatrix*vec4(position,1.); vE=-m.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*m; }
    `,
    fragmentShader: `
      uniform float uTime; uniform vec3 uC; varying vec3 vN,vE; varying vec2 vU;
      ${GL_NOISE}
      void main(){
        float f=abs(dot(normalize(vN),normalize(vE)));
        float a=f*f*smoothstep(0.,.35,vU.y)*(.35+.65*vU.y)*(.55+.6*vn(vec2(vU.x*26.,vU.y*2.2+uTime*.07)));
        gl_FragColor=vec4(uC*a*smoothstep(1.,6.,length(vE)),1.);
      }
    `,
  });

/** One stone of an arm: where it belongs, and once it has been thrown off, how it flies. */
interface Stone {
  o: Prop;
  at: THREE.Vector3;
  turn: THREE.Quaternion;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  size: number;
  /** 0 in its place or hidden, 1 in the air, 2 down. */
  way: 0 | 1 | 2;
}

/** One stone of an arm, a unit long: a length of a claw, from its joint upward, bending to its left and thinner at the far end. */
const talon = (b: GeoBatch) => {
  const edge = [[0.4, 0.17], [0.16, 0.4], [-0.3, 0.27], [-0.3, -0.27], [0.16, -0.4], [0.4, -0.17]],
    R = 1 / ARM.bend,
    hoop = (u: number, fat: number) => {
      const a = u * ARM.bend,
        k = lerp(1, ARM.less, u) * fat;
      return edge.map(([o, z]) => V((R + o * k) * Math.cos(a) - R, (R + o * k) * Math.sin(a), z * k));
    },
    stone = new THREE.Color(CARVED.stone[1]),
    gilt = new THREE.Color(0xe0a356),
    join = (lo: THREE.Vector3[], hi: THREE.Vector3[], gold: number) =>
      lo.forEach((p, i) => {
        const k = (i + 1) % lo.length;
        b.tri(p, hi[i], lo[k], gold ? gilt : stone, gold);
        b.tri(lo[k], hi[i], hi[k], gold ? gilt : stone, gold);
      });
  // a joint, the stone, a band of gold let into it, and the next joint
  const at = [[0, 0.8], [0.05, 1], [0.76, 1], [0.77, 1.07], [0.87, 1.07], [0.88, 1], [0.97, 1], [1.01, 0.8]].map(([u, fat]) => hoop(u, fat));
  for (let i = 1; i < at.length; i++) join(at[i - 1], at[i], +(i > 2 && i < 6));
  for (let i = 1; i < edge.length - 1; i++) {
    b.tri(at[0][0], at[0][i], at[0][i + 1], stone);
    b.tri(at[7][0], at[7][i + 1], at[7][i], stone);
  }
};

export class Vault {
  /** Seconds since the picture came up. */
  t = 0;
  /** Out of the cradle: seconds since, or below 0. */
  since = -1;
  /** What is drawn only while someone is down here. */
  readonly parts: THREE.Object3D[] = [];
  private readonly base = new THREE.Matrix4();
  private readonly lines = inlay();
  private readonly sky = skylight();
  private readonly beam = column();
  private readonly chains: { o: THREE.Mesh; at: THREE.Vector3; way: THREE.Vector3 }[] = [];
  private readonly arms: Stone[] = [];
  private readonly ruins: Prop[] = [];
  private readonly rocks: { q: Stone; when: number }[] = [];
  private readonly k = drive();
  /** The light coming down the well as it is now, and how much of it the Dragon takes. */
  private readonly light = new THREE.Color();
  private shade = 0;
  private dust = 0;
  /** What the world's own lights were when we came in. */
  private was: { hemi: number; sky: THREE.Color; ground: THREE.Color; env: number; rim: number } | null = null;

  /** `base` is the middle of the chamber and which way it faces, `s0` how far along the tunnel that is. */
  constructor(
    private readonly world: WorldBuilder,
    base: THREE.Matrix4,
  ) {
    this.base.copy(base);
  }
  /** A point of the chamber, out in the world. */
  spot(x: number, y: number, z: number, out = V()) {
    return out.set(x, y, z).applyMatrix4(this.base);
  }
  /** The place in the roof that is left open for the well. */
  opens(...corners: THREE.Vector3[]) {
    this.spot(0, 0, WELL.z, _q);
    return corners.some(p => p.y > _q.y && Math.hypot(p.x - _q.x, p.z - _q.z) < WELL.r + 0.6);
  }
  /** The height of the paving and the dais, which can be flown over but not into. */
  floor(x: number, z: number) {
    this.spot(0, 0, 0, _q);
    const d = Math.hypot(x - _q.x, z - _q.z);
    return d < DAIS.r ? _q.y + DAIS.y : d < PAVED.r ? _q.y + PAVED.y : -1e9;
  }
  /** Nobody is at the controls yet. */
  get asleep() {
    return this.t < BEATS.yours;
  }
  get loose() {
    return this.since >= 0;
  }
  /** How much of the ship is on: a cough that dies, then a surge that settles. */
  get power() {
    const { cough, on } = BEATS,
      t = this.t;
    if (t < cough) return 0.05 * smooth(cough - 0.35, cough, t);
    if (t < on) return Math.max(0, Math.sin((t - cough) * 47) * 0.4 + 0.35) * smooth(cough + 0.62, cough + 0.2, t) * 0.8;
    return smooth(on, on + 0.12, t) * (1 + 1.3 * Math.exp(-(t - on) * 3.2));
  }
  /** How far off its rest it floats, 0 to 1. */
  get height() {
    const up = smooth(BEATS.on + 0.05, BEATS.on + 0.8, this.t),
      jolt = Math.exp(-Math.max(0, this.t - BEATS.cough) * 5) * +(this.t > BEATS.cough) * 0.25;
    return lerp(REST.low, REST.up, up) + jolt * Math.abs(Math.sin((this.t - BEATS.cough) * 15)) + (this.loose ? 0 : Math.sin(this.t * 37) * 0.03 * up);
  }

  /* ---- what it is built of ---- */
  /** The dressed stone that never moves. */
  masonry(b: GeoBatch) {
    const put = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: number, o = {}) => b.add(g, this.base.clone().multiply(m), c, o);
    put(cyl(PAVED.r, PAVED.r, 3, 44), M(0, PAVED.y - 1.5, 0), 0xa8927c, { rough: 0.06 });
    // the paving is cut in rings, with a step up to the ship
    for (const [r, y] of [[DAIS.r + 1.1, -13.3], [DAIS.r, DAIS.y]]) put(cyl(r, r + 0.15, 1, 40), M(0, y - 0.5, 0), CARVED.stone[1], { rough: 0.05 });
    put(new THREE.TorusGeometry(DAIS.r, 0.14, 5, 56), M(0, DAIS.y, 0, Math.PI / 2), 0xe0a356, { gold: 1 });
    for (const a of BERTHS) {
      const m = M(Math.sin(a) * OUT, 0, -Math.cos(a) * OUT, 0, -a);
      put(cyl(4.5, 4.9, 3, 26), m.clone().multiply(M(0, -13.4, 0)), CARVED.stone[2], { rough: 0.1 });
      put(new THREE.TorusGeometry(4.5, 0.12, 5, 34), m.clone().multiply(M(0, -11.9, 0, Math.PI / 2)), 0xe0a356, { gold: 1 });
      put(cyl(2.6, 2.9, 0.5, 26), m.clone().multiply(M(0, -11.8, 0)), CARVED.stone[3], { rough: 0.16 });
    }
    // the well's collar, and the well itself, wider the higher it goes
    const at = (r: number, y: number) => new THREE.Vector2(r, y);
    put(new THREE.LatheGeometry([at(WELL.r, 4), at(WELL.r, -0.4), at(WELL.r + 0.9, -1), at(WELL.r + 3, -0.7), at(WELL.r + 7, 2.4), at(WELL.r + 7, 6)], 40), M(0, WELL.low, WELL.z), CARVED.stone[1], { rough: 0.08 });
    for (const [r, y] of [[WELL.r + 0.5, -0.86], [WELL.r + 3, -0.75]]) put(new THREE.TorusGeometry(r, 0.17, 5, 52), M(0, WELL.low + y, WELL.z, Math.PI / 2), 0xe0a356, { gold: 1 });
    for (let i = 0; i < 12; i++) put(box(0.36, 0.7, 2.1), M(0, WELL.low - 0.9, WELL.z, 0, (i / 12) * TAU).multiply(M(0, 0, WELL.r + 1.8)), CARVED.stone[3], { rough: 0.05 });
  }
  /** The well above the collar, cut through the mountain. */
  bore(rock: GeoBatch) {
    const rng = seeded(1812),
      N = 22,
      H = 6,
      hoop = (j: number) =>
        Array.from({ length: N }, (_, i) => {
          const u = j / H,
            a = (i / N) * TAU,
            r = lerp(WELL.r + 0.1, WELL.wide, u ** 0.8) * (1 + hash2(i * 3, j * 5) * 0.16 * +(j > 0));
          return this.spot(Math.cos(a) * r, lerp(WELL.low + 2, WELL.top, u), WELL.z + Math.sin(a) * r);
        }),
      col = new THREE.Color();
    for (let j = 0; j < H; j++) {
      const lo = hoop(j),
        hi = hoop(j + 1);
      for (let i = 0; i < N; i++) {
        const k = (i + 1) % N;
        col.setHex(0x6d5568).multiplyScalar(0.7 + rng() * 0.5);
        rock.tri(lo[i], lo[k], hi[i], col);
        rock.tri(lo[k], hi[k], hi[i], col);
      }
    }
  }
  /** Everything here that moves or shines. `roof` gives a point of the drawn rock overhead, `stones` are loose rocks to bring down. */
  furnish(scene: THREE.Scene, roof: (s: number, j: number) => THREE.Vector3, stones: Prop[]) {
    const rng = seeded(733),
      block = new GeoBatch(rng, SURFACE.stone.scale);
    block.patina = true;
    talon(block);
    const batch = new PropBatch(scene, carveGeometry(block.build(), 0.14), this.world.ruinMat, 100, { shadow: true, tint: true }),
      /** The stones of an arm, from its foot up. `size` 1 is the ship's own. */
      arm = (on: THREE.Matrix4, side: number, z: number, size: number, n: number, made: (o: Prop, long: number) => void) => {
        const at = on.clone().multiply(M(side * ARM.x * size, 0, z * size, 0, side < 0 ? Math.PI : 0)).multiply(M(0, 0, 0, 0, 0, -ARM.lean, ARM.long * size, ARM.long * size, ARM.long * size)),
          step = M(-Math.sin(ARM.bend / 2), Math.cos(ARM.bend / 2), 0, 0, 0, ARM.bend, ARM.less, ARM.less, ARM.less);
        for (let i = 0; i < n; i++) {
          const o = batch.add();
          at.decompose(o.position, o.quaternion, o.scale);
          o.tint.setHex(CARVED.stone[(rng() * 4) | 0]);
          made(o, o.scale.y);
          at.multiply(step);
        }
      },
      own = this.base.clone().multiply(M(0, DAIS.y - 0.3, 0));
    for (const side of [-1, 1])
      for (const z of ARM.z)
        arm(own, side, z, 1, ARM.n, (o, long) => this.arms.push({ o, at: o.position.clone(), turn: o.quaternion.clone(), v: V(), spin: V(), size: long / 2, way: 0 }));
    // the others are empty, and broken: some stand to the shoulder, some are stumps, and what came off them lies round about
    for (const [i, a] of BERTHS.entries()) {
      const on = this.base.clone().multiply(M(Math.sin(a) * OUT, -11.9, -Math.cos(a) * OUT, 0, -a + 0.2));
      let lost = 0;
      for (const side of [-1, 1])
        for (const [j, z] of ARM.z.entries()) {
          const n = Math.floor(hash2(i * 7 + j, side + 5) * 5);
          lost += +(n < 3);
          arm(on, side, z, 0.62, n, o => this.ruins.push(o));
        }
      for (let j = 0; j < lost; j++) {
        const o = batch.add(),
          d = 3.4 + rng() * 2.6,
          w = rng() * TAU;
        this.spot(Math.sin(a) * OUT + Math.cos(w) * d, 0, -Math.cos(a) * OUT + Math.sin(w) * d, o.position);
        const x = Math.hypot(Math.sin(a) * OUT + Math.cos(w) * d, -Math.cos(a) * OUT + Math.sin(w) * d);
        o.position.y += (d < 4.4 ? -11.9 : x < DAIS.r + 1.4 ? DAIS.y : PAVED.y) + 0.4;
        o.rotation.set(Math.PI / 2 + rng() * 0.3, rng() * 6, rng() * 0.3);
        o.scale.setScalar(0.9 + rng() * 0.6);
        o.tint.setHex(CARVED.stone[(rng() * 4) | 0]);
        this.ruins.push(o);
      }
    }
    stones.forEach((o, i) =>
      this.rocks.push({ q: { o, at: V(), turn: o.quaternion.clone(), v: V(), spin: V(), size: 0.5 + hash2(i, 9) * 0.9, way: 0 }, when: i < 9 ? BEATS.chains[(i / 3) | 0] + 0.1 + hash2(i, 3) * 0.5 : Infinity }),
    );

    // gold in the floor: a line from every cradle to a ring round the dais, and from that up to the ship; and the cracks in the roof
    const pos: number[] = [],
      run: number[] = [],
      strip = (pts: THREE.Vector3[], wide: number, kind: number, from: number, up: THREE.Vector3, long?: number) => {
        let s = from;
        const whole = pts.reduce((q, p, i) => q + (i ? p.distanceTo(pts[i - 1]) : 0), 0);
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i],
            c = pts[i + 1],
            n = c.clone().sub(a),
            d = n.length() * (long === undefined ? 1 : long / whole),
            e = n.normalize().cross(up).normalize(),
            w = (j: number) => (kind < 2 ? wide : wide * (1 - (j / (pts.length - 1)) * 0.9) * (0.35 + hash2(j * 7, pts.length + from) * 1.1)),
            corner = (p: THREE.Vector3, k: number, at: number, j: number) => {
              pos.push(p.x + e.x * k * w(j), p.y + e.y * k * w(j), p.z + e.z * k * w(j));
              run.push(at, k, kind);
            };
          for (const [p, k, at, j] of [[a, -1, s, i], [a, 1, s, i], [c, 1, s + d, i + 1], [a, -1, s, i], [c, 1, s + d, i + 1], [c, -1, s + d, i + 1]] as const) corner(p, k, at, j);
          s += d;
        }
      },
      UP = V(0, 1, 0),
      R = 11.3;
    for (const a of BERTHS) {
      const to = (r: number, y: number, e = 0) => this.spot(Math.sin(a + e) * r, y, -Math.cos(a + e) * r);
      strip(Array.from({ length: 25 }, (_, i) => this.spot(Math.sin(a) * OUT + Math.cos((i / 24) * TAU) * 3.6, -11.86, -Math.cos(a) * OUT + Math.sin((i / 24) * TAU) * 3.6)), 0.13, 0, 0, UP, 1);
      strip([to(OUT - 3.6, -11.86), to(OUT - 4.6, -11.86), to(OUT - 4.95, PAVED.y + 0.05), to(R, PAVED.y + 0.05)], 0.2, 0, 1, UP);
      strip([to(R, PAVED.y + 0.05), to(DAIS.r + 1.2, PAVED.y + 0.05), to(DAIS.r + 1.05, -13.25), to(DAIS.r + 0.05, -13.25), to(DAIS.r - 0.05, DAIS.y + 0.05), to(6.4, DAIS.y + 0.05)], 0.2, 1, 6, UP);
    }
    for (const [r, y, from] of [[R, PAVED.y + 0.05, 5], [6.4, DAIS.y + 0.05, 11], [3.4, DAIS.y + 0.05, 13.5]])
      strip(Array.from({ length: 65 }, (_, i) => this.spot(Math.cos((i / 64) * TAU) * r, y, Math.sin((i / 64) * TAU) * r)), 0.17, 1, from, UP, 1.5);
    for (let i = 0; i < 4; i++) {
      const e = (i / 4) * TAU + Math.PI / 4;
      strip([6.4, 3.4, 2].map(r => this.spot(Math.cos(e) * r, DAIS.y + 0.05, Math.sin(e) * r)), 0.17, 1, 12, UP);
    }
    // each crack goes from corner to corner of the rock as it is drawn, so it lies on it
    for (let i = 0; i < 9; i++) {
      const pts: THREE.Vector3[] = [];
      let s = 2 + (i % 3),
        j = 6 + (((i * 5) % 9) - 4);
      const go = i % 2 ? 1 : -1;
      for (let n = 0; n < 6; n++) {
        const p = roof(s, j);
        pts.push(p);
        s += rng() < 0.6 ? 1 : 0;
        j += rng() < 0.75 ? go : 0;
        if (n && p.distanceTo(pts[n - 1]) < 0.1) j += go;
        j = clamp(j, 1, 12); // the walls are not cracked
      }
      const jag: THREE.Vector3[] = [];
      for (let n = 0; n < pts.length - 1; n++)
        for (let q = 0; q < 6; q++) jag.push(pts[n].clone().lerp(pts[n + 1], q / 6).add(q ? V(rng() - 0.5, 0, rng() - 0.5).multiplyScalar(1.5) : V()));
      strip(jag, 0.27, 2 + (i % 3), 0, UP, 1);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('aRun', new THREE.Float32BufferAttribute(run, 3)),
      lines = new THREE.Mesh(g, this.lines),
      sky = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(Math.PI / 2), this.sky),
      beam = new THREE.Mesh(new THREE.CylinderGeometry(WELL.r - 0.2, WELL.r + 2.4, WELL.low - PAVED.y, 40, 1, true), this.beam);
    this.spot(0, 104, WELL.z, sky.position);
    this.spot(0, (WELL.low + PAVED.y) / 2, WELL.z, beam.position);
    lines.renderOrder = 1;
    beam.renderOrder = 3;

    // the chains that close over the well: great links of the same black as the Dragon's own
    const link = new GeoBatch(rng, SURFACE.cliff.scale);
    for (let i = 0; i < 17; i++) link.add(new THREE.TorusGeometry(1.15, 0.36, 6, 12).scale(1.35, 1, 1), M((i - 8) * 2.25, 0, 0, (i % 2) * (Math.PI / 2) + 0.4), 0x20182c, { rough: 0.05 });
    const geo = isleOf(link.build(), -1);
    for (const [a, y, off] of [[0.5, 25.5, 1.6], [2.35, 28, -2.6], [1.45, 30.5, 2.2]]) {
      const o = new THREE.Mesh(geo, this.world.cliffMat),
        way = V(Math.cos(a), 0, Math.sin(a)).transformDirection(this.base),
        side = V(-Math.sin(a), 0, Math.cos(a)).transformDirection(this.base);
      o.quaternion.setFromUnitVectors(V(1, 0, 0), way);
      o.frustumCulled = false;
      this.chains.push({ o, at: this.spot(0, y, WELL.z).addScaledVector(side, off), way });
      scene.add(o);
      this.parts.push(o);
    }
    scene.add(lines, sky, beam);
    this.parts.push(lines, sky, beam);
  }

  /* ---- coming and going ---- */
  begin(skiff: PlayerSkiff) {
    const w = this.world;
    this.t = 0;
    this.since = -1;
    this.shade = this.dust = 0;
    this.was ??= { hemi: w.hemi.intensity, sky: w.hemi.color.clone(), ground: w.hemi.groundColor.clone(), env: w.scene.environmentIntensity, rim: w.rim.intensity };
    for (const q of this.arms) {
      q.way = 0;
      q.o.position.copy(q.at);
      q.o.quaternion.copy(q.turn);
    }
    for (const { q } of this.rocks) {
      q.way = 0;
      q.o.visible = false;
    }
    skiff.sleep = { on: 0, light: this.light, bright: 0 };
    this.show(true);
    this.lit(START_OUT);
  }
  show(on: boolean) {
    for (const o of this.parts) o.visible = on;
    for (const o of this.ruins) o.visible = on;
    for (const q of this.arms) q.o.visible = on && q.way < 2;
    if (!on) for (const { q } of this.rocks) q.o.visible = false;
  }
  /** Back to the world as it was. */
  end(game?: GameManager) {
    this.show(false);
    if (game) this.away(game);
    const { was, world: w } = this;
    if (!was) return;
    w.hemi.intensity = was.hemi;
    w.hemi.color.copy(was.sky);
    w.hemi.groundColor.copy(was.ground);
    w.scene.environmentIntensity = was.env;
    w.rim.intensity = was.rim;
    w.chill = 0;
    this.was = null;
  }
  /** The Dragon over the well is only its body, borrowed: nothing decides for it there. */
  private away(game: GameManager) {
    if (this.over) game.keeper.body.show(false);
    this.over = false;
  }
  private over = false;
  /** From its chest to its head as it was a moment ago, by which its head is put where it is wanted. */
  private readonly neck = V();
  /** A press: on to the next part. */
  hurry() {
    const to = PARTS.find(t => t > this.t + 0.05);
    if (to !== undefined && this.t > 0.5) this.t = to;
  }

  /* ---- as it happens ---- */
  /** Once a frame, with how far along the tunnel the ship is from the middle of the chamber. */
  update(dt: number, game: GameManager, gone: number) {
    const { skiff, fx, audio, rig } = game,
      was = this.t,
      t = (this.t += dt),
      B = BEATS,
      now = (at: number) => was < at && t >= at,
      sky = this.spot(0, WELL.low, WELL.z);
    if (this.loose) this.since += dt;

    /* the Dragon */
    const there = t > B.pass - 0.9 && t < B.down + 0.9;
    if (there) this.fly(dt, game);
    else this.away(game);
    if (now(0.35)) audio.deep(0.5);
    if (now(B.pass - 0.25)) audio.wingbeat();
    if (now(B.call)) {
      audio.cry();
      rig.shake(0.55);
      this.grit(game, 26);
    }
    B.chains.forEach((at, i) => {
      if (!now(at)) return;
      audio.shackle(i);
      rig.shake(0.62 + i * 0.1);
      rig.punch(3);
      fx.light(sky.x, sky.y - 3, sky.z, 0xa04cff, 1500, 0.7);
      this.grit(game, 22);
    });
    if (now(B.down - 0.1)) audio.deep(1);
    if (now(B.gold)) audio.seep(B.cough - B.gold);
    if (now(B.cough)) {
      audio.cough();
      const p = skiff.pos;
      for (let i = 0; i < 14; i++) fx.spark(p.x + rand(-1.5, 1.5), p.y + rand(-0.6, 0.6), p.z + rand(-2, 2), rand(-6, 6), rand(0, 7), rand(-6, 6), rand(0.2, 0.6), rand(0.06, 0.13), 3.4, 1.9, 0.6);
    }
    if (now(B.on)) this.wake(game);

    /* the light */
    this.lit(gone);
    const s = skiff.sleep;
    if (s) {
      s.on = this.power;
      s.bright = lerp(95, 260, smooth(B.down - 0.3, B.gold, t)) * smooth(0, 1.4, t) * (1 - this.shade * 0.7) * smooth(B.on + 1.2, B.on, t);
      if (t > B.yours + 1) skiff.sleep = null;
    }

    /* the chains: each comes across like a whip, and rings */
    for (const [i, c] of this.chains.entries()) {
      const q = t - B.chains[i],
        in_ = smooth(-0.14, 0, q);
      c.o.visible = q > -0.14;
      c.o.position.copy(c.at).addScaledVector(c.way, (1 - in_) * 44 * (i % 2 ? 1 : -1));
      // the Dragon throws itself against them
      const pull = Math.exp(-Math.max(0, q) * 2.4) + 0.5 * smooth(0, 0.1, t - B.chains[2]) * Math.exp(-Math.max(0, t - B.chains[2]) * 1.3);
      c.o.position.y += Math.sin(q * 41 + i) * 0.55 * pull * +(q > 0);
    }

    /* what falls, and dust in the light */
    for (const { q, when } of this.rocks) {
      if (now(when)) {
        // off the rim, but never on the ship
        const a = rand(-0.35, Math.PI + 0.35),
          r = rand(WELL.r - 0.5, WELL.r + 3);
        this.loosen(q, this.spot(Math.cos(a) * r, WELL.low - 1, WELL.z - 3 - Math.sin(a) * r * 0.7));
      }
      if (q.way === 1) this.fall(q, dt, game);
    }
    if (this.loose) for (const q of this.arms) if (q.way === 1) this.fall(q, dt, game);
    this.dust += dt * (this.asleep ? 26 : gone < 30 ? 14 : 0);
    while (this.dust > 1) {
      this.dust--;
      const a = rand(TAU),
        r = Math.sqrt(Math.random()) * (WELL.r + 1);
      this.spot(Math.cos(a) * r, rand(PAVED.y + 2, WELL.low), WELL.z + Math.sin(a) * r, _p);
      _c.copy(this.light).multiplyScalar(0.55);
      fx.spark(_p.x, _p.y, _p.z, rand(-0.4, 0.4), rand(-1.1, -0.3), rand(-0.4, 0.4), rand(1.4, 2.8), rand(0.03, 0.07), _c.r + 0.02, _c.g + 0.02, _c.b + 0.02, 0, 0.1);
    }
    // the last embers of each cradle go along with its light
    if (t > B.gold && t < B.cough && Math.random() < dt * 60) {
      const a = BERTHS[(Math.random() * 6) | 0],
        r = lerp(OUT - 3, 6, smooth(B.gold, B.cough, t));
      this.spot(Math.sin(a) * r, PAVED.y + 0.6, -Math.cos(a) * r, _p);
      fx.spark(_p.x, _p.y, _p.z, rand(-1, 1), rand(1, 4), rand(-1, 1), rand(0.4, 0.9), rand(0.05, 0.12), 3.4, 1.8, 0.5, -1, 0.8);
    }
  }
  /** Where the Dragon is over the well: across it, back to look in, and hauled away by the chains. */
  private fly(dt: number, game: GameManager) {
    const { body } = game.keeper,
      { k, t } = this,
      B = BEATS,
      caught = t > B.chains[0];
    if (!this.over) {
      this.over = true;
      body.show(true);
      body.bind(false);
      body.jump();
    }
    if (caught && !body.shackles.collared) body.bind(true);
    const passing = t < B.look - 0.35,
      out = passing ? 0 : smooth(B.look - 0.35, B.look + 0.35, t),
      gone = smooth(B.chains[1], B.down + 0.9, t),
      jerk = B.chains.reduce((q, at) => q + (t > at ? Math.exp(-(t - at) * 6) : 0), 0);
    const turn = (x: number, y: number, z: number) => k.turn.setFromRotationMatrix(this.base).multiply(_r.setFromEuler(_e.set(x, y, z, 'YXZ')));
    if (passing) {
      const s = (t - B.pass) * 74;
      this.spot(s, 74, -30 + Math.sin(t * 2) * 3, k.at);
      turn(0, Math.PI / 2, 0);
      k.v.set(74, 0, 0).transformDirection(this.base).multiplyScalar(74);
      if (t - dt < B.pass - 0.9) body.jump();
    } else {
      const first = t - dt < B.look - 0.35;
      if (first) {
        body.jump();
        this.spot(0, 0, 0, _p);
        this.neck.copy(this.spot(0, -30, 16, _q)).sub(_p);
      }
      // its head comes down into the well, and the chains haul it out again
      turn(1.05 - jerk * 0.35 - gone * 0.6, jerk * 0.3 * Math.sin(t * 31), jerk * 0.3 * Math.sin(t * 23) + gone * 0.5);
      this.spot(jerk * Math.sin(t * 50) * 1.2 - gone * 44, 41 + (1 - out) * 34 + jerk * 6 + gone * 34, -13 - (1 - out) * 26 - gone * 20, _p);
      k.at.copy(_p).sub(this.neck);
      k.v.set(0, 0, 0);
    }
    this.spot(0, -8, 4, k.eye);
    if (passing) k.look.copy(k.v).normalize();
    else k.look.subVectors(k.eye, k.at).sub(this.neck).normalize();
    k.lookRate = 7;
    k.hover = passing ? 0 : 1;
    k.effort = 1;
    k.spread = 1;
    k.arch = passing ? 0.1 : 0.25;
    k.gape = clamp(smooth(B.call - 0.1, B.call + 0.2, t) * smooth(B.chains[0] + 0.1, B.chains[0] - 0.2, t) + jerk, 0, 1);
    k.limp = caught ? 0.5 : 0;
    k.legs = passing ? 'trail' : 'hang';
    k.free = !caught;
    body.update(dt, k);
    if (!passing) this.neck.lerp(_p.subVectors(body.bones[BONES.head].position, k.at), 0.35);
    // how much of the sky it covers
    this.shade = passing ? Math.exp(-(((t - B.pass - 0.15) / 0.42) ** 2)) : 0.35 * out * (1 - gone);
  }
  /** All the light there is, from `t` and how far off the ship is. */
  private lit(gone: number) {
    const { t, world: w, was } = this,
      B = BEATS;
    if (!was) return;
    if (t > B.down + 0.9) this.shade = 0;
    let hit = 0,
      last = 0;
    B.chains.forEach((at, i) => {
      if (t < at) return;
      last = i + 1;
      hit = Math.max(hit, Math.exp(-(t - at) * 3.4));
    });
    const violet = smooth(B.chains[0], B.chains[2] + 0.3, t),
      up = smooth(0.1, 1.5, t),
      on = smooth(B.on, B.on + 0.7, t);
    this.light.setRGB(0.62, 0.78, 1.05).lerp(_c.setRGB(0.62, 0.2, 1.15), violet).multiplyScalar(up * (1 - this.shade * 0.85) * (1 + hit * 1.6));
    this.sky.uniforms.uC.value.setRGB(0.5, 0.68, 0.95).lerp(_c.setRGB(0.62, 0.13, 1.15), violet).multiplyScalar(up * (1 + hit * 0.9));
    this.beam.uniforms.uC.value.copy(this.light).multiplyScalar(0.34 * lerp(1, 0.6, on));
    (this.lines.uniforms.uCrack.value as THREE.Vector3).set(...(B.chains.map((at, i) => (last > i ? smooth(0, 0.25, t - at) * (1 + 1.6 * Math.exp(-(t - at) * 3)) : 0)) as [number, number, number]));
    const u = this.lines.uniforms,
      run = clamp((t - B.gold) / (B.cough - B.gold), 0, 1),
      died = smooth(B.cough + 0.3, B.cough + 0.75, t) * smooth(B.on, B.on - 0.05, t);
    u.uFront.value = -1.2 + run * run * (3 - 2 * run) * 18;
    u.uSpent.value = u.uFront.value * +(run > 0.3) - 5 + smooth(B.cough, B.on, t) * 9;
    u.uGold.value = (1 - 0.8 * died) * (1 + 0.8 * Math.exp(-Math.max(0, t - B.on) * 2.4) * on);
    // the mountain's own light comes back as the ship leaves the chamber
    const own = smooth(36, 92, gone),
      low = up * lerp(0.5, 1, hit) * (1 - this.shade * 0.5),
      mix = (light: THREE.Color, dark: THREE.Color, to: THREE.Color) => light.copy(dark).lerp(to, own);
    mix(w.hemi.color, _c.copy(this.light).multiplyScalar(0.9).lerp(_d.setRGB(0.95, 0.62, 0.62), on * 0.45), was.sky);
    mix(w.hemi.groundColor, _c.setRGB(0.1, 0.12, 0.2).lerp(_d.setRGB(1, 0.62, 0.24), Math.max(on * 0.9, run * 0.35 * (1 - died))), was.ground);
    w.chill = 1 - own;
    w.hemi.intensity = lerp(lerp(low * 2.4, was.hemi * 1.15, on), was.hemi, own);
    w.scene.environmentIntensity = was.env * lerp(lerp(0.03 * up, 0.55, on), 1, own);
    w.rim.intensity = was.rim * lerp(0.7 * on, 1, own);
  }
  /** The ship comes on, and everything that has settled on it goes. */
  private wake(game: GameManager) {
    const { fx, audio, rig, skiff } = game,
      p = skiff.pos;
    audio.rouse();
    rig.shake(0.6);
    rig.punch(7);
    this.spot(0, DAIS.y + 0.3, 0, _p);
    fx.shock(_p.x, _p.y, _p.z, 24, 0.75, 3, 1.7, 0.5);
    fx.light(p.x, p.y + 2, p.z, 0xffc46a, 900, 0.8);
    for (let i = 0; i < 46; i++) {
      const a = rand(TAU),
        v = rand(5, 17);
      fx.puff(p.x + Math.cos(a) * 1.5, p.y + rand(-1.4, 0.6), p.z + Math.sin(a) * 2.4, Math.cos(a) * v, rand(-0.6, 3.4), Math.sin(a) * v, rand(0.7, 1.5), rand(0.6, 1.9), 0.52, 0.42, 0.36);
    }
    for (let i = 0; i < 30; i++) {
      const a = rand(TAU),
        v = rand(6, 20);
      fx.spark(p.x, p.y - 0.6, p.z, Math.cos(a) * v, rand(1, 9), Math.sin(a) * v, rand(0.4, 0.9), rand(0.05, 0.12), 3.4, 2, 0.7);
    }
  }
  /** The first push: the arms break, and it is out. */
  burst(game: GameManager) {
    if (this.loose || this.asleep) return;
    const { fx, audio, rig, skiff } = game,
      c = this.spot(0, REST.up, 0);
    this.since = 0;
    for (const q of this.arms) {
      q.way = 1;
      q.v.subVectors(q.at, c).normalize().multiplyScalar(rand(9, 19));
      q.v.y += rand(2, 9);
      q.spin.set(rand(-7, 7), rand(-7, 7), rand(-7, 7));
      for (let i = 0; i < 3; i++) fx.shard(q.at.x, q.at.y, q.at.z, q.v.x * rand(0.6, 1.6), q.v.y * rand(0.4, 1.4), q.v.z * rand(0.6, 1.6), rand(0.7, 1.4), rand(0.15, 0.5), 0.62, 0.5, 0.36);
      if (Math.random() < 0.6) fx.puff(q.at.x, q.at.y, q.at.z, q.v.x * 0.3, rand(-1, 2), q.v.z * 0.3, rand(0.6, 1.2), rand(0.8, 1.8), 0.55, 0.45, 0.38);
    }
    for (const { q, when } of this.rocks)
      if (when === Infinity) {
        const a = rand(TAU);
        this.loosen(q, this.spot(Math.cos(a) * rand(7, 13), WELL.low - 1, WELL.z + Math.sin(a) * rand(5, 9)));
      }
    fx.shock(c.x, c.y, c.z, 20, 0.45, 2.6, 1.5, 0.5, false);
    audio.crumble();
    audio.breakFree();
    rig.shake(0.75);
    rig.punch(6);
    skiff.sleep = null;
  }
  private loosen(q: Stone, from: THREE.Vector3) {
    q.way = 1;
    q.o.visible = true;
    q.o.scale.setScalar(q.size);
    q.o.position.copy(from);
    q.v.set(rand(-2, 2), -2, rand(-2, 2));
    q.spin.set(rand(-4, 4), rand(-4, 4), rand(-4, 4));
  }
  private fall(q: Stone, dt: number, game: GameManager) {
    const p = q.o.position;
    q.v.y -= 30 * dt;
    p.addScaledVector(q.v, dt);
    q.o.rotation.x += q.spin.x * dt;
    q.o.rotation.y += q.spin.y * dt;
    q.o.rotation.z += q.spin.z * dt;
    const out = _q.copy(p).sub(this.spot(0, 0, 0, _p)).setY(0),
      far = out.length(),
      y = Math.max(this.floor(p.x, p.z), _p.y + PAVED.y) + q.size * 0.55;
    if (far > 18.5) {
      // the wall
      p.addScaledVector(out, (18.5 - far) / far);
      q.v.addScaledVector(out, (-1.4 * Math.max(0, q.v.dot(out))) / (far * far));
    }
    if (p.y > y) return;
    p.y = y;
    const hard = -q.v.y;
    if (hard > 9) {
      game.audio.knock(p.x, p.z, clamp(hard / 26, 0.3, 1));
      for (let i = 0; i < 5; i++) game.fx.puff(p.x, p.y, p.z, rand(-5, 5), rand(0.4, 3), rand(-5, 5), rand(0.5, 1), rand(0.6, 1.4), 0.42, 0.35, 0.34);
      for (let i = 0; i < 5; i++) game.fx.shard(p.x, p.y, p.z, rand(-6, 6), rand(2, 8), rand(-6, 6), rand(0.5, 1), rand(0.08, 0.26), 0.45, 0.36, 0.32);
    }
    q.v.multiplyScalar(0.42);
    q.v.y = hard * 0.22;
    q.spin.multiplyScalar(0.4);
    if (hard < 3) q.way = 2; // and there it lies
  }
  /** Grit shaken off the roof. */
  private grit(game: GameManager, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        r = WELL.r * rand(0.7, 2.2);
      this.spot(Math.cos(a) * r, WELL.low - 1.4, WELL.z + Math.sin(a) * r * 0.8, _p);
      if (i % 3) game.fx.shard(_p.x, _p.y, _p.z, rand(-2, 2), rand(-9, -1), rand(-2, 2), rand(1, 1.7), rand(0.08, 0.3), 0.3, 0.24, 0.27);
      else game.fx.puff(_p.x, _p.y, _p.z, rand(-1, 1), rand(-8, -3), rand(-1, 1), rand(0.9, 1.6), rand(0.7, 1.8), 0.3, 0.25, 0.28);
    }
  }

  /* ---- the lens ---- */
  /** Where the picture is taken from, all of it one move: up the well, down to the ship, and round behind it as it comes on. `eye` and `look`
      hold the view from behind on the way in. Returns how much of this view there is left, and what it wants to see. */
  lens(eye: THREE.Vector3, look: THREE.Vector3, wide: number) {
    const { t } = this,
      B = BEATS,
      left = 1 - smooth(B.on + 0.5, B.yours + 1.1, t);
    if (left <= 0) return null;
    const tall = smooth(1.1, 0.6, wide),
      down = smooth(B.down - 0.25, B.gold - 0.1, t),
      near = smooth(B.gold, B.on, t),
      round = smooth(B.on + 0.1, B.yours + 0.9, t),
      // it lies beside the ship looking up, and rises behind it, between the arms
      a = 0.62 * down * (1 - round),
      r = lerp(lerp(10.5, 13.5, down) - near * 1.6, 11.5, round) * lerp(1, 1.42, tall * down);
    this.spot(Math.sin(a) * r, lerp(lerp(-11.2, -9.2, down) + near * 0.5, -5.4, round), Math.cos(a) * r, _p);
    this.spot(0, lerp(lerp(24, 27, smooth(0, B.look, t)), -8.4, down), lerp(WELL.z - 1, 0, down), _q);
    eye.lerp(_p, left);
    look.lerp(_q, left);
    // a narrow picture is seen taller, so that the ship still fits across it
    return { left, fov: lerp(lerp(45, 46, down), lerp(78, 66, down), tall) };
  }
}
const _d = new THREE.Color(),
  _r = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  START_OUT = 0;
