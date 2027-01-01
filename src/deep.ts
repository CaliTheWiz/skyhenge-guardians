/* SKYHENGE GUARDIANS / deep.ts
   The part of space you fly in: a great world of weather, a cracked one, a moon, and two rivers of stars that cross between them. Leave
   either world with a river and it hands you to the other. */
import * as THREE from 'three';
import { Awake } from './awake';
import { AIR, Airs, GL_AIR, lowered } from './air';
import { TAU, clamp, seeded, smooth } from './config';
import { Starfall } from './starfall';
import { Feast } from './feast';
import { Whale } from './whale';
import { whaleSkin } from './leviathan';
import { Wreck } from './wreck';
import { playground } from './frolic';
import { WAKER, raise, stand } from './henges';
import { IceRing } from './icering';
import { Orbit } from './orbit';
import type { Making } from './making';
import type { Joining } from './joining';
import { heaps, night, world as look } from './orbs';
import { Stream } from './stream';
import { SunRock } from './sunrock';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import type { Current, Orb } from './orbit';
import type { Look, World } from './orbs';
import type { Place } from './henges';
import type { Collider, EnergyRing, Hull, Tree } from './types';
import type { VFXPool, WorldBuilder } from './world';

/** So far up that nothing of the map below has any say here. */
export const HIGH = 4000;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const GIANT: Orb = { at: V(0, HIGH, -9000), R: 820, reach: 560, give: 78 };
const TO = V(0.9, 0.06, 0.3).normalize(),
  APART = 3100;
export const CRACKED: Orb = { at: GIANT.at.clone().addScaledVector(TO, APART), R: 460, reach: 360, give: 62 };
export const MOON: Orb = { at: GIANT.at.clone().addScaledVector(TO, 1680).add(V(60, 330, 330)), R: 130, reach: 130 };
export const ORBS = [GIANT, CRACKED, MOON] as const;
/** The way round: a plane through both worlds, leaning, so that the way over one is the way under the other. */
const E1 = TO,
  E2 = V().crossVectors(TO, V(0, 1, 0)).normalize().applyAxisAngle(TO, 0.62),
  RIDE = 48, // height at which the rivers let go of a world
  CROSS = Math.acos((GIANT.R + CRACKED.R + RIDE * 2) / APART);
const round = (o: Orb, a: number, high: number) => o.at.clone().addScaledVector(E1, Math.cos(a) * (o.R + high)).addScaledVector(E2, Math.sin(a) * (o.R + high));
/** The same, off to one side of the way. */
/** Straight off that plane. */
export const POLE = V().crossVectors(E1, E2);
const OUT = POLE,
  beside = (o: Orb, a: number, side: number, high: number) => round(o, a, 0).addScaledVector(OUT, side).sub(o.at).setLength(o.R + high).add(o.at);
/** The line of lights low round each world, from where one river ends to where the other begins. */
const BEAD = { high: 20, near: 17, back: 7 } as const;
export interface Bead {
  readonly at: THREE.Vector3;
  readonly mesh: THREE.Mesh;
  /** Seconds until it is back. */
  out: number;
  /** Leads down into the great world, and is there only once that is awake. */
  readonly under?: boolean;
}
/** A rock a ship could run into. A small one is `loose`: it is knocked away, tumbles off, and after a while is back where it was. */
export interface Lump {
  readonly at: THREE.Vector3;
  readonly r: number;
  readonly loose?: { readonly im: THREE.InstancedMesh; readonly i: number; readonly big: number; readonly home: THREE.Vector3; readonly q: THREE.Quaternion; readonly v: THREE.Vector3; t: number };
}
/** Where a crystal of the void hangs, which way is off whatever it is on, and whether it is out of the way there. */
export interface Lair {
  readonly at: THREE.Vector3;
  readonly up: THREE.Vector3;
  readonly hidden: boolean;
}
const UP = new THREE.Vector3(0, 1, 0);
const AWAY = 16; // seconds a rock is gone for
/** Seconds that the storm on the great world takes to go. */
const STORM = 9.5;
const _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4(),
  _d = new THREE.Vector3(),
  _size = new THREE.Vector2();

export class Deep {
  on = false;
  readonly root = new THREE.Group();
  streams!: readonly [Stream, Stream];
  readonly beads: Bead[] = [];
  readonly current: Current = { way: V(), deep: 0, at: V(), off: Infinity };
  readonly orbit = new Orbit(ORBS, this.current);
  /** Which river the ship is in or nearest to, and how far down it. */
  at = { stream: 0, u: 0, off: Infinity };
  private away: THREE.Object3D[] = [];
  private kept: { colliders: Collider[]; trees: Tree[]; rings: EnergyRing[]; hoops: WorldBuilder['hoops'] } | null = null;
  private readonly speck = { uCam: { value: V() }, uVel: { value: V() }, uShow: { value: 0 } };
  private readonly beadU = { uTime: TIME };
  /** The air of both worlds. */
  airs!: Airs;
  private readonly worlds: World[] = [];
  /** The loose rocks a ship could run into: where, and how big. */
  private readonly lumps: Lump[] = [];
  private readonly adrift = new Set<Lump>();
  ice!: IceRing;
  /** What hides in the sun. */
  sun!: SunRock;
  /** What swims out there, and what it does to one of the worlds. */
  whale!: Whale;
  /** What there is where the world stood that the whale ate. */
  wreck!: Wreck;
  feast!: Feast;
  /** The great world, once its storm has gone, and seconds since that began, or -1. */
  awake!: Awake;
  woken = -1;
  /** The stars, and whether there are any. */
  readonly stars = new Starfall();

  constructor(
    private readonly map: WorldBuilder,
    private readonly gl: THREE.WebGLRenderer,
    private readonly fx: VFXPool,
    private readonly creature: () => Hull,
    private readonly joining: Joining,
  ) {}
  /** Builds it all, with places to stop on the way. */
  *raise(): Making<void> {
    const { gl, fx, creature, joining } = this;
    this.sun = new SunRock(this.root, fx, GIANT.at, 3700, creature, joining);
    yield;
    const mist = yield* heaps(gl, TOUCH_DEVICE ? 512 : 1024);
    this.airs = new Airs(
      [
        {
          orb: GIANT, top: 190, sunk: 215, lit: [1.5, 1.02, 0.68], shade: [0.2, 0.17, 0.42], night: [0.035, 0.07, 0.16], air: [0.36, 0.38, 0.95], dusk: [1.7, 0.55, 0.28],
        },
        {
          orb: { ...CRACKED, at: CRACKED.at.clone() }, top: 130, sunk: 165, lit: [1.1, 0.72, 0.62], shade: [0.24, 0.16, 0.42], night: [0.17, 0.12, 0.4], air: [0.3, 0.24, 0.66], under: [0.075, 0.045, 0.2], dusk: [1.2, 0.4, 0.3],
        },
      ],
      gl,
      mist,
    );
    this.awake = new Awake(GIANT.at, E1, E2, POLE, mist);
    this.awake.show(0);
    this.root.add(this.awake.root);
    this.root.add(this.airs.root);
    this.airs.volume.warm(gl);
    yield 'wait';
    this.whale = new Whale(yield* whaleSkin());
    this.root.add(this.whale.root);
    yield;
    const { airs, worlds } = this;
    function* world(o: Look, size: number) {
      const w = yield* look(gl, o, size, TIME, airs.veil);
      worlds.push(w);
      airs.faces.push(w.skin);
      return w.root;
    }
    const sky = yield* night(gl, 1024, [0.3, 0.85, 0.42], this.airs.veil, this.sun.near, this.stars.sky);
    this.awake.under(sky.material.uniforms.uSkin.value as THREE.Texture);
    this.root.add(sky, this.stars.mesh);
    yield;
    this.root.add(yield* world({
      at: GIANT.at, R: GIANT.R, kind: 'giant', seed: 3.3, bands: 9.5, steep: 0.06, lit: 2.1,
      c: [[0.03, 0.018, 0.09], [0.035, 0.12, 0.2], [0.42, 0.3, 0.3], [1, 0.66, 0.34]],
      storms: [[0.35, -2.3, 0.2], [-0.45, 2.7, 0.12], [0.75, -0.9, 0.09], [-0.2, 0.9, 0.1]],
      air: [0.36, 0.38, 0.95], dusk: [1.7, 0.55, 0.28], haze: 0.05, sunk: 215, ring: [1130, 1640], axis: [0.3, 0.92, -0.2],
    }, TOUCH_DEVICE ? 1024 : 2048));
    yield;
    this.root.add(yield* world({
      at: CRACKED.at, R: CRACKED.R, kind: 'crust', seed: 5.2, crack: 1, pits: 0.9, lit: 1.05,
      c: [[0.05, 0.028, 0.05], [0.13, 0.075, 0.08], [0.31, 0.2, 0.16], [0.55, 0.4, 0.3]],
      glow: [0.62, 0.55, 1.9], air: [0.24, 0.21, 0.62], dusk: [1.2, 0.4, 0.3], haze: 0.06, sunk: 165,
    }, 1024));
    yield;
    this.root.add(yield* world({
      at: MOON.at, R: MOON.R, kind: 'crust', seed: 9, pits: 1.6, lit: 0.8,
      c: [[0.07, 0.05, 0.08], [0.17, 0.13, 0.15], [0.36, 0.29, 0.28], [0.6, 0.5, 0.44]],
      air: [0.1, 0.12, 0.2], dusk: [0.2, 0.14, 0.12], haze: 0.02,
    }, 512));
    yield;
    // out: off the great world, past the moon, and round onto the far side of the other. Back: the same the other way about
    const out = [0.3, 0.12, 0].map(a => round(GIANT, -CROSS - a, RIDE)),
      back = [0.36, 0.15, 0].map(a => round(CRACKED, CROSS - Math.PI + a, RIDE)),
      mid = (a: THREE.Vector3, b: THREE.Vector3, k: number, x: number, y: number) => a.clone().lerp(b, k).addScaledVector(E2, x).add(V(0, y, 0)),
      inC = [0, 0.15, 0.36].map(a => round(CRACKED, Math.PI - CROSS - a, RIDE)),
      inG = [0, 0.12, 0.3].map(a => round(GIANT, CROSS + a, RIDE)),
      n = 7000 * (TOUCH_DEVICE ? 1 : 2);
    this.streams = [
      new Stream([...out, mid(out[2], inC[0], 0.28, 60, 120), mid(out[2], inC[0], 0.52, -40, 90), mid(out[2], inC[0], 0.78, 50, -80), ...inC], 24, n, 6),
      new Stream([...back, mid(back[2], inG[0], 0.25, -90, -90), mid(back[2], inG[0], 0.5, 40, -140), mid(back[2], inG[0], 0.76, -50, 60), ...inG], 24, n, 14),
    ];
    for (const s of this.streams) this.root.add(s.root);
    yield;
    this.ice = new IceRing(GIANT.at, GIANT.R, V(0.3, 0.92, -0.2));
    this.root.add(this.ice.root);
    this.lights();
    yield;
    this.stones();
    yield;
    this.built();
    yield;
    this.specks();
    yield;
    this.feast = new Feast(this.root, this.whale, this.worlds[1], V(0.62, 0.55, 1.9), V(0.24, 0.21, 0.62), CRACKED, GIANT);
    yield;
    this.wreck = new Wreck(this.feast.home, E1, E2, POLE);
    this.root.add(this.wreck.root);
    yield* this.wreck.raise();
    this.root.visible = false;
    this.map.scene.add(this.root);
  }
  /** Lights to fly through, low round both worlds: the line that gives the most speed. */
  private lights() {
    const g = new THREE.PlaneGeometry(2, 2),
      mat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.beadU,
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; vec4 m = modelViewMatrix * vec4(0., 0., 0., 1.); m.xy += position.xy * length(modelMatrix[0].xyz) * clamp(-m.z / 260., 1., 3.); gl_Position = projectionMatrix * m; }',
        fragmentShader: `varying vec2 v; uniform float uTime; void main(){ float r = length(v); if (r > 1.) discard; float a = abs(v.x) + abs(v.y), k = exp(-a * a * 26.) * 3.5 + smoothstep(.05, .0, abs(r - .62 - .05 * sin(uTime * 4.))) * .9 + exp(-r * 5.) * .35 * (1. - r);
          gl_FragColor = vec4(vec3(1.7, 1.05, .38) * k, 1.); }`,
      }),
      hang = (at: THREE.Vector3, under = false) => {
        const mesh = new THREE.Mesh(g, mat);
        mesh.position.copy(at);
        mesh.scale.setScalar(7);
        mesh.renderOrder = 5;
        this.root.add(mesh);
        this.beads.push({ at, mesh, out: 0, under });
      },
      put = (o: Orb, from: number, to: number, n: number) => {
        for (let i = 0; i < n; i++) hang(round(o, from + ((to - from) * (i + 0.5)) / n, BEAD.high));
      };
    put(GIANT, CROSS + 0.36, TAU - CROSS - 0.36, 26);
    put(CRACKED, Math.PI - CROSS - 0.42, CROSS - Math.PI + 0.42, 15);
    // and a line of them through the ice of the ring, from where a river passes nearest to it
    const r = this.ice.richest();
    let best = Infinity,
      a = 0;
    for (const s of this.streams)
      for (const p of s.at) {
        if (_d.subVectors(p, GIANT.at).dot(SUN) < 200) continue; // not in the world's shadow
        const b = this.ice.round(p),
          d = this.ice.spot(r, b, 0).distanceTo(p);
        if (d < best) [best, a] = [d, b];
      }
    for (let i = 0; i < 12; i++) hang(this.ice.spot(r + Math.sin(i * 0.8) * 14, a + (i - 5.5) * 0.034, Math.sin(i * 1.1) * 3));
    for (const at of this.awake.leads) hang(at, true);
  }
  /** Loose rock: thick beside the rivers, and hanging in the air of both worlds, so that there is something to see go by. */
  private stones() {
    const r = seeded(11),
      G = 3,
      each = 90,
      m = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      p = V(),
      mat = new THREE.ShaderMaterial({
        uniforms: AIR,
        vertexShader: 'varying vec3 vN, vW; varying float vO; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vO = dot(position, vec3(2.1, 3.7, 1.3)); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vN, vW; varying float vO; ${GL_AIR}
          void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW)) + vN * length(cross(dFdx(vW), dFdy(vW))) * 1.4), V = normalize(cameraPosition - vW); float L = max(dot(n, uSun), 0.);
            vec3 c = mix(vec3(.17, .11, .13), vec3(.26, .18, .17), .5 + .5 * sin(vO * 1.1 + n.x * 5. + n.y * 3.));
            vec3 o = c * (vec3(4.6, 2.9, 1.7) * L + vec3(.13, .09, .27) + vec3(.55, .4, 1.1) * pow(1. - max(dot(n, V), 0.), 3.));
            o += vec3(1.4, .8, .24) * smoothstep(.985, 1., sin(vO * 1.7 + 1.)) * (.15 + L);
            gl_FragColor = vec4(misty(o, vW), 1.); }`,
      });
    for (let k = 0; k < G; k++) {
      const g = new THREE.IcosahedronGeometry(1, k ? 1 : 2),
        at = g.attributes.position as THREE.BufferAttribute,
        bites = Array.from({ length: 8 }, () => ({ n: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), h: 0.55 + r() * 0.3 })),
        s = [1, 0.6 + r() * 0.3, 0.7 + r() * 0.4];
      for (let i = 0; i < at.count; i++) {
        p.fromBufferAttribute(at, i).normalize();
        let R = 1 + 0.17 * Math.sin(p.x * 3 + k) * Math.sin(p.y * 4 + 2) + 0.07 * Math.sin(p.z * 9 + p.x * 7);
        for (const b of bites) R -= Math.max(0, p.dot(b.n) * R - b.h) * 0.85;
        at.setXYZ(i, p.x * R * s[0], p.y * R * s[1], p.z * R * s[2]);
      }
      g.computeVertexNormals();
      const im = new THREE.InstancedMesh(g, mat, each);
      for (let i = 0; i < each; i++) {
        let big = 1 + 20 * r() ** 4;
        if (i % 3) {
          const a = r() * TAU,
            d = 48 + 230 * r() ** 1.5;
          this.streams[i % 2].spot(0.12 + 0.76 * r(), Math.cos(a) * d, Math.sin(a) * d, p);
          for (const o of ORBS) if (p.distanceTo(o.at) < o.R + 90) big = 0;
          if (d < 70 || k) big = Math.min(big, 6); // only the first shape is fine enough to be seen large
        } else {
          // along the way round, over it and under it but never in it
          p.copy(beside(i % 9 ? CRACKED : GIANT, r() * TAU, (r() < 0.5 ? -1 : 1) * (48 + 190 * r() ** 1.5), -40 + 150 * r()));
          big = 2 + 9 * r() ** 2;
        }
        q.set(r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5).normalize();
        im.setMatrixAt(i, m.compose(p, q, _d.setScalar(big || 0.001)));
        if (big > 1.5) this.lumps.push({ at: p.clone(), r: big * 0.78, loose: big < 5.5 ? { im, i, big, home: p.clone(), q: q.clone(), v: V(), t: -1 } : undefined });
      }
      im.frustumCulled = false;
      this.root.add(im);
    }
  }
  /** Everything of cut stone, all of it adrift: nothing stands on the ground of a world, which nobody gets to see. Rings and gateways hang on the way
      round, so that whoever flies it goes through them. */
  private built() {
    const r = seeded(77),
      up = (o: Orb, a: number) => round(o, a, 0).sub(o.at).normalize(),
      ahead = (a: number) => V().addScaledVector(E1, -Math.sin(a)).addScaledVector(E2, Math.cos(a)),
      from = CROSS + 0.36,
      to = TAU - CROSS - 0.36,
      far = Math.PI - CROSS - 0.42,
      rings: Place[] = [0.1, 0.3, 0.5, 0.7, 0.9].map((k, i) => {
        const a = from + (to - from) * k;
        return [stand(round(GIANT, a, BEAD.high + 4), up(GIANT, a), ahead(a)).multiply(new THREE.Matrix4().makeRotationZ(i * 1.9)), 1];
      }),
      gates: Place[] = [0.84, 0.42, 0, -0.42, -0.84].map(k => [stand(round(CRACKED, far * k, -6), up(CRACKED, far * k), ahead(far * k)), 1]),
      temples: Place[] = [],
      obelisks: Place[] = [],
      kerbs: Place[] = [],
      // rock that hangs in the mist of the cracked world, to either side of the way
      crags: Place[] = Array.from({ length: 34 }, (_, i) => {
        const a = far * (((i + r()) / 34) * 2 - 1),
          size = 0.6 + 0.9 * r(),
          at = beside(CRACKED, a, (i % 2 ? 1 : -1) * (48 + 26 * size + 170 * r() ** 1.6), -22 + 100 * r());
        return [stand(at, at.clone().sub(CRACKED.at).normalize(), ahead(a)).multiply(new THREE.Matrix4().makeRotationY(r() * TAU)), size] as const;
      });
    // islands with what is left of their temples, out among the clouds
    for (const [o, n, a0, a1] of [[GIANT, 11, from, to], [CRACKED, 6, -far, far]] as const)
      for (let i = 0; i < n; i++) {
        const a = a0 + ((a1 - a0) * (i + 0.3 + 0.4 * r())) / n,
          size = (o === GIANT ? 1 : 0.75) * (0.8 + 0.9 * r()),
          at = beside(o, a, (i % 2 ? 1 : -1) * (62 + 34 * size + 110 * r()), -14 + 80 * r());
        (i % 3 ? temples : obelisks).push([stand(at, at.clone().sub(o.at).normalize(), ahead(a)).multiply(new THREE.Matrix4().makeRotationY(r() * TAU)), size]);
      }
    this.streams.forEach((s, j) => {
      for (const u of [0.34, 0.62]) {
        const at = s.spot(u, 0, 0, V());
        rings.push([stand(at, V(0, 1, 0), s.spot(u + 0.01, 0, 0, V()).sub(at)).multiply(new THREE.Matrix4().makeRotationZ(u * 9 + j)), 1.5]);
      }
      for (let i = 0; i < 6; i++) {
        const u = 0.2 + 0.11 * i + r() * 0.04,
          side = i % 2 ? 1 : -1,
          at = s.spot(u, side * (85 + 70 * r()), -25 + 50 * r(), V());
        if (ORBS.some(o => at.distanceTo(o.at) < o.R + 110)) continue;
        const a = r() * TAU;
        (i % 3 ? temples : obelisks).push([stand(at, V(0.16 * (r() - 0.5), 1, 0.16 * (r() - 0.5)), V(Math.cos(a), 0, Math.sin(a))), 0.8 + r() * 0.7]);
      }
    });
    // the circle over the top of the moon
    const top = V(0.25, 1, 0.35).normalize(),
      e = V().crossVectors(top, V(1, 0, 0)).normalize(),
      f = V().crossVectors(top, e);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU,
        d = V().addScaledVector(e, Math.cos(a)).addScaledVector(f, Math.sin(a));
      gates.push([stand(top.clone().multiplyScalar(Math.cos(0.5)).addScaledVector(d, Math.sin(0.5)).multiplyScalar(MOON.R + 40).add(MOON.at), top, d), 0.62]);
    }
    // and the one round the cracked world, broken where the rivers and the way pass
    const axis = V().addScaledVector(E1, 0.35).addScaledVector(V().crossVectors(E1, E2), 0.2).addScaledVector(E2, 0.9).normalize(),
      p = V().crossVectors(axis, V(0, 1, 0)).normalize(),
      q = V().crossVectors(axis, p),
      R = CRACKED.R + 230,
      n = 49;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        d = V().addScaledVector(p, Math.cos(a)).addScaledVector(q, Math.sin(a)),
        at = CRACKED.at.clone().addScaledVector(d, R);
      if (i % 17 > 12 || this.streams.some(s => s.at.some(w => w.distanceToSquared(at) < 95 ** 2))) continue;
      const loose = i % 17 === 12 || i % 17 === 0 ? 1 : 0; // the ends of each piece are coming away
      kerbs.push([stand(at.addScaledVector(d, loose * 26 * r()), V().crossVectors(axis, d), axis).multiply(new THREE.Matrix4().makeRotationZ(loose * (r() - 0.5) * 0.7)), 1]);
    }
    this.lumps.push(...raise(this.root, { rings, gates, temples, obelisks, kerbs, crags }));
    for (const [at] of kerbs) this.lumps.push({ at: V().setFromMatrixPosition(at), r: 36 });
  }
  /** Fine dust that streaks past the lens: in the dark it is all that shows how fast you are going. */
  private specks() {
    const n = TOUCH_DEVICE ? 260 : 420,
      r = seeded(5),
      at = new Float32Array(n * 2 * 4);
    for (let i = 0; i < n; i++) {
      const s = [r(), r(), r()];
      at.set([...s, 0, ...s, 0.25 + r()], i * 8);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    g.setAttribute('own', new THREE.BufferAttribute(at, 4));
    const m = new THREE.LineSegments(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.speck,
        vertexShader: `attribute vec4 own; varying float vK; uniform vec3 uCam, uVel;
          void main(){ vec3 p = mod(own.xyz * 150. - uCam, 150.) - 75.; float d = length(p); vK = smoothstep(75., 50., d) * smoothstep(3., 14., d) * (own.w > 0. ? .0 : 1.);
            gl_Position = projectionMatrix * viewMatrix * vec4(uCam + p - uVel * own.w * .045, 1.); }`,
        fragmentShader: 'varying float vK; uniform float uShow; void main(){ gl_FragColor = vec4(vec3(1.1, .9, .75) * vK * uShow, 1.); }',
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 6;
    this.root.add(m);
  }

  /** The way the whale swims: wide round both worlds, over the plane of the rivers at one and under it at the other, with its back to them. */
  belt() {
    const [a, b] = [2150, 1750],
      at = (o: Orb, k: number, R: number, side: number) => o.at.clone().addScaledVector(E1, Math.cos(k) * R).addScaledVector(E2, Math.sin(k) * R).addScaledVector(POLE, side),
      half = (o: Orb, from: number, R: number, side: number) => [0.08, 0.3, 0.5, 0.7, 0.92].map(k => at(o, from + k * Math.PI, R, side * Math.sin(k * Math.PI))),
      way = new THREE.CatmullRomCurve3([...half(GIANT, Math.PI / 2, a, 700), ...half(CRACKED, -Math.PI / 2, b, -560)], true, 'centripetal').getSpacedPoints(240).slice(0, 240);
    return {
      way,
      inward: way.map(p => {
        const k = clamp(_d.subVectors(p, GIANT.at).dot(E1) / APART, 0, 1);
        return GIANT.at.clone().addScaledVector(TO, APART * k).sub(p).normalize();
      }),
    };
  }
  /** And the way it swims once it is free. */
  play() {
    return playground(GIANT.at.clone().addScaledVector(TO, APART / 2).setY(HIGH), TO);
  }
  /** Where the crystals hang that hold the whale and are not on it: one in plain sight, the rest behind and under things. */
  lairs(): Lair[] {
    const [s0, s1] = this.streams,
      plain = s0.spot(0.46, 34, 8, V()),
      off = (at: THREE.Vector3, o: Orb) => at.clone().sub(o.at).normalize(),
      // behind the largest island on the way back
      isle = this.lumps
        .filter(l => !l.loose && l.r > 14 && ORBS.every(o => l.at.distanceTo(o.at) > o.R + 200))
        .map(l => ({ l, f: s1.find(l.at) }))
        .filter(q => q.f.u > 0.2 && q.f.u < 0.8)
        .sort((p, q) => q.l.r - p.l.r)[0],
      way = isle ? isle.l.at.clone().sub(s1.at[isle.f.i]).normalize() : V(0, 1, 0),
      behind = isle ? isle.l.at.clone().addScaledVector(way, isle.l.r + 24) : s1.spot(0.5, -120, 0, V()),
      a = this.ice.round(s1.at[Math.round(s1.at.length * 0.8)]) + 1.25,
      ice = this.ice.spot(this.ice.richest(), a, 0),
      low = beside(GIANT, 2.5, -150, -40),
      dark = off(MOON.at.clone().multiplyScalar(2).sub(s0.at[s0.find(MOON.at).i]), MOON),
      crag = beside(CRACKED, 0.5, 215, 26);
    return [
      { at: plain, up: V(0, 1, 0), hidden: false },
      { at: behind, up: way, hidden: true },
      { at: ice, up: off(ice, GIANT), hidden: true },
      { at: low, up: off(low, GIANT), hidden: true },
      { at: MOON.at.clone().addScaledVector(dark, MOON.R + 30), up: dark, hidden: true },
      { at: crag, up: off(crag, CRACKED), hidden: false },
    ];
  }

  /** The whole way round: out by one river, about the far world, back by the other, and about the great one. */
  way() {
    const some = (s: Stream) => s.at.filter((_, i) => !(i % 16)),
      about = (o: Orb, a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => round(o, a + ((b - a) * (i + 1)) / (n + 1), 38));
    return [...some(this.streams[0]), ...about(CRACKED, Math.PI - CROSS - 0.36, CROSS - Math.PI + 0.36, 10), ...some(this.streams[1]), ...about(GIANT, CROSS + 0.3, TAU - CROSS - 0.3, 14)];
  }

  /* ---- going in and coming out ---- */
  begin() {
    this.orbit.begin();
    this.wake(-1);
    this.stars.set(false);
    this.airs.begin();
    this.ice.clear();
    this.feast.clear();
    this.wreck.show(false);
    for (const l of this.adrift) this.put(l, l.loose!.home, 1);
    this.adrift.clear();
    for (const b of this.beads) b.out = 0;
    if (this.on) return;
    const w = this.map;
    this.on = true;
    this.away = w.outside.filter(o => o.visible);
    for (const o of this.away) o.visible = false;
    this.root.visible = true;
    this.kept = { colliders: w.colliders, trees: w.trees, rings: w.rings, hoops: w.hoops };
    w.colliders = [];
    w.trees = [];
    w.rings = [];
    w.hoops = [];
    w.scene.onBeforeRender = (gl, _scene, camera) => {
      if (!this.root.visible) return;
      this.awake.look(camera, gl);
      const to = gl.getRenderTarget();
      this.airs.volume.paint(gl, camera, to ? _size.set(to.width, to.height) : gl.getDrawingBufferSize(_size));
    };
    this.light();
  }
  /** The same low gold sun as in Skyhenge, and violet where it doesn't reach. */
  light() {
    const w = this.map;
    w.setEclipse(0);
    w.sun.color.set(0xffc48a);
    w.sun.intensity = 4.2;
    w.hemi.color.set(0x7a70e0);
    w.hemi.groundColor.set(0x7a4a86);
    w.hemi.intensity = 0.8;
    w.rim.color.set(0x9a90ff);
    w.rim.intensity = 1.3;
    w.haze = 0;
    w.scene.environmentIntensity = 0.45;
  }
  /** Inside the whale there is no sun, only what glows. */
  dim() {
    const w = this.map;
    w.sun.color.set(0xffa070);
    w.sun.intensity = 1.1;
    w.hemi.color.set(0x9a5a90);
    w.hemi.groundColor.set(0xa04a50);
    w.hemi.intensity = 0.8;
    w.rim.color.set(0xff90d0);
    w.rim.intensity = 1.6;
    w.scene.environmentIntensity = 0.3;
  }
  end() {
    if (!this.on || !this.kept) return;
    this.on = false;
    Object.assign(this.map, this.kept);
    this.kept = null;
    this.sun.clear(false);
    for (const o of this.away) o.visible = true;
    this.away = [];
    this.root.visible = false;
    this.map.scene.onBeforeRender = () => {};
    this.map.setEclipse(0);
  }
  /** Finds the river the ship is in. */
  feel(p: THREE.Vector3) {
    const [a, b] = this.streams.map(s => s.find(p)),
      stream = a.off + (a.u <= 0 || a.u >= 1 ? 200 : 0) <= b.off + (b.u <= 0 || b.u >= 1 ? 200 : 0) ? 0 : 1,
      f = stream ? b : a,
      s = this.streams[stream];
    this.at = { stream, u: f.u, off: f.off };
    this.current.deep = smooth(s.wide * 1.7, s.wide * 0.7, f.off) * smooth(0, 0.03, f.u) * smooth(1, 0.97, f.u);
    this.current.way.copy(s.way[f.i]);
    this.current.at.copy(s.at[f.i]);
    this.current.off = this.current.at.distanceTo(p);
  }
  /** The whale has had one of the worlds, and is done with it. */
  private get eaten() {
    return this.feast.gone && this.feast.torn < 0;
  }
  /** Says so when a ship meets a world's air at speed, and when it goes through the ring. */
  update(dt: number, lens: THREE.Vector3, ship: THREE.Vector3, vel: THREE.Vector3) {
    for (const b of this.beads) {
      b.out = Math.max(0, b.out - dt);
      // the line of them hangs in what is left of a world as it did round it, but not while that comes apart
      b.mesh.visible = !b.out && (!b.under || this.woken > 4) && !(this.feast.torn >= 0 && b.at.distanceToSquared(this.feast.home) < 700 ** 2);
    }
    this.speck.uCam.value.copy(lens);
    this.speck.uVel.value.copy(vel);
    this.speck.uShow.value = clamp(vel.length() / 160, 0, 1) * (0.5 + this.airs.heat);
    // the air of a world that has broken goes off into the dark, and is not gone all at once
    this.airs.left[1] = this.feast.torn >= 0 ? smooth(3, 0.3, this.feast.torn) : +!this.feast.gone;
    this.airs.stir = this.feast.quake;
    this.airs.left[0] = this.woken < 0 ? 1 : smooth(3, 0, this.woken);
    if (this.woken >= 0) this.woken += dt;
    const met = this.airs.update(dt, lens, ship, vel, this.orbit.up),
      pierced = this.ice.update(dt, lens, ship, vel);
    this.airs.near.forEach((k, i) => this.worlds[i].sink(lowered(k)));
    this.rouse();
    this.stars.update(dt);
    this.sun.update(dt, lens, ship);
    this.feast.update(dt, ship);
    if (this.eaten) this.feast.sunder.show(600 + TIME.value, CRACKED.at, UP);
    this.whale.update(dt);
    WAKER.uWaker.value.copy(ship);
    this.map.rim.intensity = 1.3 + this.airs.flash * 5;
    for (const l of this.adrift) this.tumble(l, dt);
    return { met, pierced };
  }
  /** Begins to wake the great world, or has it awake already, so many seconds ago. With -1 it sleeps under its storm again. */
  wake(ago = 0) {
    this.woken = ago;
    this.orbit.orbs = ago < 0 ? ORBS : [this.awake.orb, CRACKED, MOON];
  }
  /** The storm tears open over the ground it hid, and is gone. */
  private rouse() {
    const { awake, woken } = this,
      [{ thin, part }] = this.worlds,
      k = clamp(woken / STORM, 0, 1);
    awake.show(woken < 0 ? 0 : 0.02 + smooth(0.2, 1, k));
    awake.update();
    part(k);
    if (woken < 0) return;
    thin(smooth(1, 0.4, k));
  }
  private put(l: Lump, at: THREE.Vector3, k: number) {
    const o = l.loose!;
    l.at.copy(at);
    o.im.setMatrixAt(o.i, _m.compose(l.at, _q.copy(o.q), _d.setScalar(o.big * k || 0.001)));
    o.im.instanceMatrix.needsUpdate = true;
  }
  /** A rock is hit by a ship going at `vel`. */
  knock(l: Lump, vel: THREE.Vector3, off: THREE.Vector3) {
    const o = l.loose!;
    o.t = 0;
    o.v.copy(vel).multiplyScalar(0.75).addScaledVector(off, -(10 + vel.length() * 0.25));
    this.adrift.add(l);
  }
  private tumble(l: Lump, dt: number) {
    const o = l.loose!;
    o.t += dt;
    if (o.t < AWAY) {
      o.v.multiplyScalar(Math.exp(-0.5 * dt));
      o.q.premultiply(_q.setFromAxisAngle(_d.set(o.v.y, o.v.z, -o.v.x).normalize(), dt * Math.min(7, 0.4 + o.v.length() * 0.09)));
      this.put(l, _d.copy(l.at).addScaledVector(o.v, dt), smooth(AWAY, AWAY - 2, o.t));
    } else {
      this.put(l, o.home, smooth(AWAY, AWAY + 2, o.t));
      if (o.t > AWAY + 2) {
        o.t = -1;
        this.adrift.delete(l);
      }
    }
  }
  /** How deep in cloud a point is, 0 to 1. */
  thick(p: THREE.Vector3) {
    return smooth(-4, 16, this.airs.under(p));
  }
  /** The rock a ship at this point is touching. */
  rock(p: THREE.Vector3): Lump | undefined {
    const { feast } = this,
      lost = (feast.gone || feast.torn >= 0) && p.distanceTo(feast.home) < CRACKED.R + 520;
    if (this.woken >= 0 && p.distanceToSquared(GIANT.at) < 760 ** 2) {
      const l = this.awake.lumps.find(q => q.at.distanceToSquared(p) < (q.r + 1.6) ** 2) ?? this.awake.blight.solid(p);
      if (l) return l;
    }
    return feast.sunder.solid(p) ?? this.wreck.solid(p) ?? (lost ? undefined : this.lumps.find(q => q.at.distanceToSquared(p) < (q.r + 1.6) ** 2 && !(q.loose && q.loose.t >= 0)));
  }
  /** A light the ship has just flown through. */
  take(p: THREE.Vector3) {
    const b = this.beads.find(q => q.mesh.visible && q.at.distanceToSquared(p) < BEAD.near * BEAD.near);
    if (b) b.out = BEAD.back;
    return b;
  }
}
