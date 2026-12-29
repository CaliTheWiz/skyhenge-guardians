/* SKYHENGE GUARDIANS / deep.ts
   The part of space you fly in: a great world of weather, a cracked one, a moon, and two rivers of stars that cross between them. Leave
   either world with a river and it hands you to the other. */
import * as THREE from 'three';
import { Airs, GL_MIST, MIST } from './air';
import { TAU, clamp, seeded, smooth } from './config';
import { raise, stand } from './henges';
import { Orbit } from './orbit';
import { heaps, night, world as look } from './orbs';
import { Stream } from './stream';
import { SUN, TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import type { Current, Orb } from './orbit';
import type { Look, V3 } from './orbs';
import type { Place } from './henges';
import type { Collider, EnergyRing, Tree } from './types';
import type { WorldBuilder } from './world';

/** So far up that nothing of the map below has any say here. */
const HIGH = 4000;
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
const OUT = V().crossVectors(E1, E2),
  beside = (o: Orb, a: number, side: number, high: number) => round(o, a, 0).addScaledVector(OUT, side).sub(o.at).setLength(o.R + high).add(o.at);
/** The line of lights low round each world, from where one river ends to where the other begins. */
const BEAD = { high: 20, near: 17, back: 7 } as const;
export interface Bead {
  readonly at: THREE.Vector3;
  readonly mesh: THREE.Mesh;
  /** Seconds until it is back. */
  out: number;
}
const _d = new THREE.Vector3();

export class Deep {
  on = false;
  readonly root = new THREE.Group();
  readonly streams: readonly [Stream, Stream];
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
  readonly airs: Airs;
  private readonly worlds: ReturnType<typeof look>[] = [];
  /** The loose rocks a ship could run into: where, and how big. */
  private readonly lumps: { at: THREE.Vector3; r: number }[] = [];

  constructor(
    private readonly map: WorldBuilder,
    gl: THREE.WebGLRenderer,
  ) {
    this.airs = new Airs(
      [
        {
          orb: GIANT, top: 190, lit: [1.5, 1.02, 0.68], shade: [0.2, 0.17, 0.42], night: [0.035, 0.07, 0.16], air: [0.36, 0.38, 0.95], dusk: [1.7, 0.55, 0.28],
          decks: [{ at: -118, open: 0.4, thick: 0.9, turn: 0 }, { at: -36, open: 0.5, thick: 0.85, turn: 0 }, { at: 66, open: 0.56, thick: 0.5, turn: 2 }],
          puffs: [-60, 95],
        },
        {
          orb: CRACKED, top: 130, lit: [1.1, 0.72, 0.62], shade: [0.24, 0.16, 0.42], night: [0.17, 0.12, 0.4], air: [0.3, 0.24, 0.66], under: [0.055, 0.035, 0.15], dusk: [1.2, 0.4, 0.3],
          decks: [{ at: -100, open: 0.44, thick: 0.75, turn: 1 }, { at: -46, open: 0.52, thick: 0.7, turn: 1 }],
          puffs: [-60, 70],
        },
      ],
      heaps(gl, TOUCH_DEVICE ? 512 : 1024),
      this.towers(),
    );
    this.root.add(this.airs.root);
    const world = (o: Look, size: number) => {
      const w = look(gl, o, size, TIME, this.airs.veil);
      this.worlds.push(w);
      return w.root;
    };
    this.root.add(
      night(gl, 1024, [0.3, 0.85, 0.42], this.airs.veil),
      world({
        at: GIANT.at, R: GIANT.R, kind: 'giant', seed: 3.3, bands: 9.5, steep: 0.06, lit: 2.1,
        c: [[0.03, 0.018, 0.09], [0.035, 0.12, 0.2], [0.42, 0.3, 0.3], [1, 0.66, 0.34]],
        storms: [[0.35, -2.3, 0.2], [-0.45, 2.7, 0.12], [0.75, -0.9, 0.09], [-0.2, 0.9, 0.1]],
        air: [0.36, 0.38, 0.95], dusk: [1.7, 0.55, 0.28], haze: 0.05, sunk: 215, ring: [1130, 1640], axis: [0.3, 0.92, -0.2],
      }, TOUCH_DEVICE ? 1024 : 2048),
      world({
        at: CRACKED.at, R: CRACKED.R, kind: 'crust', seed: 5.2, crack: 1, pits: 0.9, lit: 1.05,
        c: [[0.05, 0.028, 0.05], [0.13, 0.075, 0.08], [0.31, 0.2, 0.16], [0.55, 0.4, 0.3]],
        glow: [0.62, 0.55, 1.9], air: [0.24, 0.21, 0.62], dusk: [1.2, 0.4, 0.3], haze: 0.06, sunk: 165, under: [0.075, 0.045, 0.2],
      }, 1024),
      world({
        at: MOON.at, R: MOON.R, kind: 'crust', seed: 9, pits: 1.6, lit: 0.8,
        c: [[0.07, 0.05, 0.08], [0.17, 0.13, 0.15], [0.36, 0.29, 0.28], [0.6, 0.5, 0.44]],
        air: [0.1, 0.12, 0.2], dusk: [0.2, 0.14, 0.12], haze: 0.02,
      }, 512),
    );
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
    this.lights();
    this.stones();
    this.built();
    this.ring();
    this.specks();
    this.root.visible = false;
    this.map.scene.add(this.root);
  }
  /** Where cloud stands up out of the decks: to either side of the way, so that there is something to fly between. */
  private towers() {
    const r = seeded(23),
      some = (of: number, n: number, foot: number, near: number, far: number, small: number) =>
        Array.from({ length: n }, (_, i) => {
          const side = (i % 2 ? 1 : -1) * (near + far * r() ** 1.4),
            size = small + small * 1.4 * r();
          return { of, size, foot: beside(ORBS[of], (i / n) * TAU + r() * 0.15, side + Math.sign(side) * size * 0.4, foot) };
        });
    return [...some(0, 30, -44, 95, 330, 50), ...some(1, 14, -52, 80, 170, 34)];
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
      put = (o: Orb, from: number, to: number, n: number) => {
        for (let i = 0; i < n; i++) {
          const mesh = new THREE.Mesh(g, mat),
            at = round(o, from + ((to - from) * (i + 0.5)) / n, BEAD.high);
          mesh.position.copy(at);
          mesh.scale.setScalar(7);
          mesh.renderOrder = 5;
          this.root.add(mesh);
          this.beads.push({ at, mesh, out: 0 });
        }
      };
    put(GIANT, CROSS + 0.36, TAU - CROSS - 0.36, 26);
    put(CRACKED, Math.PI - CROSS - 0.42, CROSS - Math.PI + 0.42, 15);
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
        uniforms: { uSun: { value: SUN }, ...MIST },
        vertexShader: 'varying vec3 vN, vW; varying float vO; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vO = dot(position, vec3(2.1, 3.7, 1.3)); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vN, vW; varying float vO; uniform vec3 uSun; ${GL_MIST}
          void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW)) + vN * length(cross(dFdx(vW), dFdy(vW))) * 1.4), V = normalize(cameraPosition - vW); float L = max(dot(n, uSun), 0.);
            vec3 c = mix(vec3(.17, .11, .13), vec3(.26, .18, .17), .5 + .5 * sin(vO * 1.1 + n.x * 5. + n.y * 3.));
            vec3 o = c * (vec3(4.6, 2.9, 1.7) * L + vec3(.13, .09, .27) + vec3(.55, .4, 1.1) * pow(1. - max(dot(n, V), 0.), 3.));
            o += vec3(1.4, .8, .24) * smoothstep(.985, 1., sin(vO * 1.7 + 1.)) * (.15 + L);
            gl_FragColor = vec4(misty(o, length(cameraPosition - vW)), 1.); }`,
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
        if (big > 1.5) this.lumps.push({ at: p.clone(), r: big * 0.78 });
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
    this.lumps.push(...raise(this.root, this.map.glyphMat, { rings, gates, temples, obelisks, kerbs, crags }));
    for (const [at] of kerbs) this.lumps.push({ at: V().setFromMatrixPosition(at), r: 36 });
  }
  /** The great world's ring: thousands of fine bands, with the world's shadow across them. */
  private ring() {
    const [r0, r1] = [1130, 1640],
      m = new THREE.Mesh(
        new THREE.RingGeometry(r0, r1, 160, 1),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: { uC: { value: GIANT.at }, uSun: { value: SUN }, uBands: { value: bands() } },
          vertexShader: 'varying vec3 vW; varying vec2 vO; void main(){ vO = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: /* glsl */ `
            varying vec3 vW; varying vec2 vO; uniform vec3 uC, uSun; uniform sampler2D uBands;
            void main(){
              float k = (length(vO) - ${r0}.) / ${r1 - r0}.; vec4 b = texture2D(uBands, vec2(k, .5));
              vec3 o = uC - vW; float t = dot(o, uSun), sh = t < 0. ? 1. : smoothstep(${GIANT.R * 0.985}, ${GIANT.R * 1.04}, length(o - uSun * t)), d = length(cameraPosition - vW);
              float fwd = pow(max(dot(normalize(vW - cameraPosition), uSun), 0.), 6.);
              gl_FragColor = vec4(b.rgb * (sh * (1. + 2. * fwd) + .015), b.a * smoothstep(8., 90., d));
            }`,
        }),
      );
    m.position.copy(GIANT.at);
    m.quaternion.setFromUnitVectors(V(0, 0, 1), V(0.3, 0.92, -0.2).normalize());
    m.renderOrder = 1;
    this.root.add(m);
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

  /** The whole way round: out by one river, about the far world, back by the other, and about the great one. */
  way() {
    const some = (s: Stream) => s.at.filter((_, i) => !(i % 16)),
      about = (o: Orb, a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => round(o, a + ((b - a) * (i + 1)) / (n + 1), 38));
    return [...some(this.streams[0]), ...about(CRACKED, Math.PI - CROSS - 0.36, CROSS - Math.PI + 0.36, 10), ...some(this.streams[1]), ...about(GIANT, CROSS + 0.3, TAU - CROSS - 0.3, 14)];
  }

  /* ---- going in and coming out ---- */
  begin() {
    this.orbit.begin();
    this.airs.begin();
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
  end() {
    if (!this.on || !this.kept) return;
    this.on = false;
    Object.assign(this.map, this.kept);
    this.kept = null;
    for (const o of this.away) o.visible = true;
    this.away = [];
    this.root.visible = false;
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
  /** True for the moment a ship meets a world's air at speed. */
  update(dt: number, lens: THREE.Vector3, ship: THREE.Vector3, vel: THREE.Vector3) {
    for (const b of this.beads) {
      b.out = Math.max(0, b.out - dt);
      b.mesh.visible = !b.out;
    }
    this.speck.uCam.value.copy(lens);
    this.speck.uVel.value.copy(vel);
    this.speck.uShow.value = clamp(vel.length() / 160, 0, 1) * (0.5 + this.airs.heat);
    const met = this.airs.update(dt, lens, ship, vel, this.orbit.up);
    this.airs.near.forEach((k, i) => this.worlds[i].sink(k));
    return met;
  }
  /** The rock a ship at this point is touching. */
  rock(p: THREE.Vector3) {
    return this.lumps.find(q => q.at.distanceToSquared(p) < (q.r + 1.6) ** 2);
  }
  /** A light the ship has just flown through. */
  take(p: THREE.Vector3) {
    const b = this.beads.find(q => !q.out && q.at.distanceToSquared(p) < BEAD.near * BEAD.near);
    if (b) b.out = BEAD.back;
    return b;
  }
}
/** What a ring is made of, from its inside to its outside. */
function bands() {
  const n = 512,
    r = seeded(23),
    grid = [9, 37, 101, 256].map(k => Array.from({ length: k + 2 }, () => r())),
    out = new Uint8Array(n * 4),
    A: V3 = [0.4, 0.27, 0.19],
    B: V3 = [0.16, 0.19, 0.42];
  for (let i = 0; i < n; i++) {
    const k = i / n;
    let b = 0,
      am = 0.4;
    for (const g of grid) {
      const x = k * (g.length - 2),
        j = Math.floor(x);
      b += (g[j] + (g[j + 1] - g[j]) * (x - j) - 0.5) * am;
      am *= 0.75;
    }
    const gap = smooth(0.012, 0.03, Math.abs(k - 0.58)) * smooth(0.004, 0.014, Math.abs(k - 0.82)),
      a = clamp(0.5 + b * 1.9, 0.03, 1) * smooth(0, 0.07, k) * smooth(1, 0.93, k) * gap,
      m = smooth(0.1, 0.9, k + b * 0.4);
    for (let c = 0; c < 3; c++) out[i * 4 + c] = 255 * clamp((A[c] + (B[c] - A[c]) * m) * (0.8 + b * 0.7), 0, 1);
    out[i * 4 + 3] = 230 * a;
  }
  const t = new THREE.DataTexture(out, n, 1);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
