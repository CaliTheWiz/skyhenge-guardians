/* SKYHENGE GUARDIANS / obelisk.ts
   The great obelisk at home where ships are upgraded, which is what the forge is. It stands split down the middle with a fire
   between its halves and its crown afloat over them, and you fly in through the split. It knows nothing of what the upgrades are, only
   how many the ship you fly has and how far each has come: a tablet circles it for each, and its runes light from the foot up. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { FORGE, PORCH } from './layout';
import { patinaGlow } from './patina';
import { carved, inscribe } from './runes';
import { FORGE as SAYS } from './carvings';
import { GL_NOISE, TIME } from './textures';
import { GeoBatch, M, PropBatch, box, cyl } from './world';
import type { Prop, VFXPool, WorldBuilder } from './world';
import type { Collider } from './types';

/** Everything is in metres over its floor. It faces +z, turned to where you come in, and the halves stand to either side along x. */
const FLOOR = 1.6, // over the grass in the middle of the island
  TALL = 33, // each half
  CROWN = 36.5, // the underside of the crown
  HEART = 19, // the stone that hangs in the split
  FIRE = 10.5, // how high the flames reach
  EYE = 7.5, // the middle of the way through, over the fire
  /** How far in front of the split and behind it you are in it, and how far you have to come out before it will open again. */
  REACH = 7.5,
  CLEAR = 14,
  /** Runes up each face of each half, and the tablets' way round. */
  RUNGS = 6,
  ROUND = 14.5,
  ROUND_UP = 23,
  STONE = [0xc2b3a1, 0xb4a596, 0xa99a8c, 0xbcab95],
  DARK = 0x7d6f74,
  GOLD = 0xe0a356,
  /** Tablets there are at most, and lights on each. */
  PLACES = 4,
  MOST = 3;
/** How far out each half reaches at a height, where the split is, and how deep it is from the middle to the front. */
const outer = (y: number) => lerp(12.9, 7.1, y / TALL),
  inner = (y: number) => lerp(7.5, 1.9, y / TALL),
  deep = (y: number) => lerp(4.7, 3, y / TALL);

/** A block whose top and bottom differ: from x0 to x1 at the foot, X0 to X1 at the head, and `d` and `D` to the front and back. */
const block = (x0: number, x1: number, d: number, X0: number, X1: number, D: number, y0: number, y1: number) => {
  const g = new THREE.BoxGeometry(1, 1, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const up = p.getY(i) > 0,
      right = p.getX(i) > 0;
    p.setXYZ(i, up ? (right ? X1 : X0) : right ? x1 : x0, up ? y1 : y0, Math.sign(p.getZ(i)) * (up ? D : d));
  }
  return g;
};
/** One stone of a round floor or kerb. */
export const paver = (r0: number, r1: number, a: number, wide: number, y0: number, y1: number) => {
  const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 1),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = p.getZ(i) > 0 ? r1 : r0,
      k = a + p.getX(i) * wide;
    p.setXYZ(i, Math.sin(k) * r, p.getY(i) > 0 ? y1 : y0, Math.cos(k) * r);
  }
  return g;
};

/** What turns a batch into a mesh of the stone that home is made of. `glow` says how much light from close by falls on each corner. */
type Mason = (b: GeoBatch, glow?: (g: THREE.BufferGeometry) => ArrayLike<number>) => [THREE.BufferGeometry, THREE.Material];
/** How much of the fire's light falls on each corner of the stone round it: on what faces it, and less the further off. */
const fireside = (g: THREE.BufferGeometry) => {
  const { position: p, normal: n } = g.attributes,
    out = new Float32Array(p.count);
  for (let i = 0; i < out.length; i++) {
    const x = -p.getX(i),
      y = clamp(p.getY(i), 2, FIRE) - p.getY(i),
      z = -p.getZ(i),
      d = Math.hypot(x, y, z) || 1;
    out[i] = clamp((x * n.getX(i) + y * n.getY(i) + z * n.getZ(i)) / d + 0.15, 0, 1) * smooth(19, 2, d);
  }
  return out;
};

/** The fire, the gold molten in the bowl under it, and the two runs of that to the halves. `aUp` is how far up the fire a corner is, or -1 on the gold. */
const blaze = () => {
  const lathe = new THREE.LatheGeometry([[2.5, 0], [3, 0.1], [2.7, 0.3], [1.9, 0.55], [1, 0.8], [0.15, 1]].map(([r, k]) => new THREE.Vector2(r, 1.2 + k * (FIRE - 1.2))), 20).toNonIndexed(),
    parts = [lathe, new THREE.CircleGeometry(3.1, 24).rotateX(-Math.PI / 2).translate(0, 1.35, 0).toNonIndexed(), ...[-1, 1].map(k => new THREE.PlaneGeometry(4, 0.9).rotateX(-Math.PI / 2).translate(k * 6, 0.12, 0).toNonIndexed())],
    pos: number[] = [],
    nor: number[] = [],
    up: number[] = [];
  parts.forEach((g, n) => {
    const p = g.attributes.position;
    pos.push(...(p.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
    for (let i = 0; i < p.count; i++) up.push(n ? -1 : (p.getY(i) - 1.2) / (FIRE - 1.2));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 1));
  return g;
};
const blazeMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: TIME, uShip: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      attribute float aUp;
      uniform float uTime;
      varying vec3 vP;
      varying float vUp, vFace;
      void main(){
        vP = position;
        vUp = aUp;
        vec3 q = position;
        if (aUp >= 0.) {
          // it sways and swells, the more the higher
          float s = uTime * 3.1 - position.y * .8;
          q.xz *= 1. + .3 * sin(atan(q.z, q.x) * 3. + uTime * 2.3 + q.y * .7) * aUp * (1.4 - aUp);
          q.xz += vec2(sin(s), cos(s * .83)) * aUp * .75;
        }
        vec4 p = modelViewMatrix * vec4(q, 1.);
        vFace = dot(normalize(normalMatrix * normal), normalize(-p.xyz));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      ${GL_NOISE}
      uniform float uTime;
      uniform vec3 uShip;
      varying vec3 vP;
      varying float vUp, vFace;
      void main(){
        float t = uTime;
        if (vUp < 0.) {
          // gold with a skin on it that keeps tearing open
          float n = fbm(vP.xz * .9 + vec2(t * .22, -t * .16) + 1.6 * vn(vP.xz * .6 - t * .2));
          vec3 c = mix(vec3(.55, .13, .02), vec3(3.2, 1.75, .5), smoothstep(.34, .62, n));
          gl_FragColor = vec4(c, 1.);
          return;
        }
        float h = clamp(vUp, 0., 1.);
        float n = vn(vec2(vP.x * .8 + vP.z * .55, vP.y * .42 - t * 2.1)) * .6 + vn(vec2(vP.z * 1.5 - vP.x * .9, vP.y * .95 - t * 3.7)) * .4;
        float lick = smoothstep(h * .62, h * .62 + .22 + .2 * (1. - h), n);
        float k = lick * pow(clamp(abs(vFace), 0., 1.), 1.2) * smoothstep(1., .9, h);
        vec3 c = mix(vec3(1.7, .78, .17), uShip * 1.5, smoothstep(.25, .85, h));
        gl_FragColor = vec4(c * k * .8, 1.);
      }`,
  });

export class Obelisk {
  /** The middle of the way through it. */
  readonly hearth = new THREE.Vector3();
  readonly posts: Collider[] = [];
  private readonly spot = new THREE.Group();
  private readonly floor: number;
  private readonly turn: { readonly sin: number; readonly cos: number };
  private readonly crown = new THREE.Group();
  private readonly halo = new THREE.Group();
  private readonly heart = new THREE.Group();
  private readonly hoops: Prop[] = [];
  /** The runes up its faces, from the foot up, and the light that runs in its split and round its floor. */
  private readonly runes: { prop: Prop; at: number }[] = [];
  private readonly veins: Prop;
  private readonly gem: Prop;
  private sun!: Prop;
  private readonly tablets: { spot: THREE.Group; mark: Prop; pips: Prop[] }[] = [];
  private readonly fire = blazeMaterial();
  private readonly ship = new THREE.Color();
  /** How much of what this ship can have is paid for, and how many steps of each upgrade. */
  private done = 0;
  private steps: readonly number[] = [];
  /** How far it is out of the ground, and whether you have flown out of it since it last opened. */
  private up = 1;
  private away = true;

  constructor(
    scene: THREE.Scene,
    root: THREE.Group,
    world: WorldBuilder,
    stone: Mason,
    private readonly fx: VFXPool,
  ) {
    const { x, z, base } = world.islands[FORGE.isle],
      { spot } = this,
      yaw = Math.atan2(PORCH.x - x, PORCH.z - z);
    this.floor = world.ground(x, z, base + 40) + FLOOR;
    spot.position.set(x, this.floor, z);
    spot.rotation.y = yaw;
    this.turn = { sin: Math.sin(yaw), cos: Math.cos(yaw) };
    root.add(spot);
    this.hearth.set(x, this.floor + EYE, z);

    const glow = new THREE.MeshBasicMaterial(),
      bright = (b: GeoBatch) => new PropBatch(scene, b.build(), glow, 1, { tint: true });
    const b = new GeoBatch(seeded(67)),
      light = new GeoBatch(seeded(68)); // all that glows and never moves
    b.patina = true;
    light.lit = false;
    this.lay(b, light);
    for (const k of [-1, 1]) this.half(b, light, k);
    const body = stone(b, fireside);
    patinaGlow(body[1]).setRGB(1.5, 0.62, 0.14);
    this.mesh(body, spot);
    this.veins = new PropBatch(scene, light.build(), glow, 1, { tint: true }).add(spot);
    // runes on the front, the back and the outer side of each half, read from the top down and lit from the foot up
    for (let i = 0; i < RUNGS; i++) {
      const rung = new GeoBatch(seeded(66));
      rung.lit = false;
      for (const k of [-1, 1])
        for (let face = 0; face < 3; face++) {
          const y = 5.6 + i * 4.55,
            size = 1.12 - i * 0.05,
            at =
              face === 2
                ? M(k * (outer(y) + 0.27), y, 0, 0, (k * Math.PI) / 2).multiply(M(0, 0, 0, -Math.atan((outer(0) - outer(TALL)) / TALL), 0, 0, size, size, 1))
                : M((k * (outer(y) + inner(y))) / 2, y, 0, 0, face * Math.PI).multiply(M(0, 0, deep(y) + 0.06, -Math.atan((deep(0) - deep(TALL)) / TALL), 0, 0, size, size, 1));
          const right = +(face === 1 ? k < 0 : k > 0);
          carved(rung, (face === 2 ? SAYS.sides : face ? SAYS.back : SAYS.front)[right][RUNGS - 1 - i], at, 0xffffff);
        }
      this.runes.push({ prop: bright(rung).add(spot), at: i / RUNGS }); // the six that are lit together
    }

    const fire = new THREE.Mesh(blaze(), this.fire);
    fire.renderOrder = 3;
    spot.add(fire);
    this.top(scene, stone, glow);
    // the stone at its heart, in two hoops of gold
    const cut = new THREE.OctahedronGeometry(1.25, 0).scale(1, 1.55, 1);
    this.gem = new PropBatch(scene, cut, glow, 1, { tint: true }).add(this.heart);
    const ring = new GeoBatch(seeded(69));
    ring.patina = true;
    ring.add(new THREE.TorusGeometry(2.5, 0.2, 5, 28), null, GOLD, { gold: 1 });
    for (let i = 0; i < 4; i++) ring.add(box(0.7, 0.7, 0.7), M(0, 0, 0, 0, 0, (i / 4) * TAU).multiply(M(2.5, 0, 0, 0, 0, Math.PI / 4)), STONE[0], { rough: 0.05 });
    const rings = new PropBatch(scene, ...stone(ring), 2, { shadow: true });
    this.hoops.push(rings.add(this.heart), rings.add(this.heart));
    this.hoops[1].scale.setScalar(0.74);
    spot.add(this.heart, this.crown, this.halo);
    this.hang(scene, stone, bright, glow);

    // what stops a ship: posts up through each half as it leans in, and the crown
    const post = (lx: number, lz: number, r: number, low: number, top: number) =>
      this.posts.push({ x: x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z: z - lx * Math.sin(yaw) + lz * Math.cos(yaw), r, low: this.floor + low, top: this.floor + top, nm: 0, mono: false });
    for (const k of [-1, 1]) {
      for (const [y0, y1] of [[-6, 11], [11, 22], [22, TALL]]) {
        const y = Math.max((y0 + y1) / 2, 4);
        for (const f of [-1, 1]) post((k * (outer(y) + inner(y))) / 2, f * (deep(y) - 2.3), 2.6, y0, y1);
      }
      post(k * 3.4, 0, 3.4, CROWN, CROWN + 5);
    }
  }
  private mesh([geo, mat]: [THREE.BufferGeometry, THREE.Material], to: THREE.Object3D) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
  }

  /* ---------- building it ---------- */
  /** Its floor: three steps of laid stone with gold let in, a bowl for the fire, and a small stone on guard at each corner. */
  private lay(b: GeoBatch, light: GeoBatch) {
    const { rng } = b,
      tone = () => STONE[Math.floor(rng() * STONE.length)],
      ring = (n: number, r0: number, r1: number, y0: number, y1: number, turn: number, rough = 0.12) => {
        for (let i = 0; i < n; i++) b.add(paver(r0, r1, ((i + turn) / n) * TAU, (TAU / n) * 0.965, y0, y1 - rng() * 0.12), null, tone(), { rough, moss: 0.4 });
      };
    b.add(cyl(14.4, 13, 6, 28), M(0, -3.25), DARK, { rough: 0.2 }); // under it all, so that no joint shows the grass
    b.add(cyl(18.1, 16, 6, 28), M(0, -5.1), DARK, { rough: 0.3 });
    ring(20, 4.6, 9, -1, 0, 0);
    ring(28, 9.35, 14.7, -1.6, 0, 0.5);
    ring(30, 14.6, 16.6, -5, -1, 0);
    ring(26, 16.5, 18.6, -7, -2, 0.5, 0.2);
    b.add(new THREE.TorusGeometry(9.18, 0.2, 4, 56).rotateX(Math.PI / 2), M(0, -0.02), GOLD, { gold: 1 });
    b.add(new THREE.TorusGeometry(14.72, 0.17, 4, 64).rotateX(Math.PI / 2), M(0, -0.1), GOLD, { gold: 1 });
    // the bowl
    for (let i = 0; i < 12; i++) b.add(paver(3.1, 4.5, (i / 12) * TAU, (TAU / 12) * 0.95, -0.4, i % 3 ? 1.5 : 2), null, tone(), { rough: 0.08 });
    b.add(new THREE.TorusGeometry(3.2, 0.2, 5, 36).rotateX(Math.PI / 2), M(0, 1.5), GOLD, { gold: 1 });
    // runes cut in the floor round it, to be read as you come in
    for (let i = 0; i < 18; i++) {
      const a = ((i + 0.5) / 18) * TAU;
      if (Math.abs(Math.cos(a)) > 0.25) carved(light, i > 4 && i < 13 ? SAYS.floor[1][i - 5] : SAYS.floor[0][(i + 4) % 18], M(0, 0.02, 0, 0, a).multiply(M(0, 0, 7, -Math.PI / 2, 0, 0, 0.52, 0.52, 1)), 0xffffff);
    }
    for (let i = 0; i < 4; i++) {
      const at = M(0, 0, 0, 0, ((i + 0.5) / 4) * TAU).multiply(M(0, -1, 15.7));
      b.add(box(2.9, 1.1, 2.9), at.clone().multiply(M(0, 0.4)), tone(), { rough: 0.12 }).add(box(2.5, 0.24, 2.5), at.clone().multiply(M(0, 1)), GOLD, { gold: 1 });
      b.add(cyl(0.95, 1.5, 6, 4), at.clone().multiply(M(0, 4, 0, 0, Math.PI / 4)), tone(), { rough: 0.12 });
      b.add(cyl(1.08, 1.08, 0.3, 4), at.clone().multiply(M(0, 7, 0, 0, Math.PI / 4)), GOLD, { gold: 1 }).add(cyl(0.02, 0.95, 1.6, 4), at.clone().multiply(M(0, 7.9, 0, 0, Math.PI / 4)), GOLD, { gold: 1 });
      for (const f of [0, 1]) inscribe(light, SAYS.guards[i][f], at.clone().multiply(M(0, 0, 0, 0, f * Math.PI)).multiply(M(0, 3.9, 0.92, -0.065)), { size: 0.38, down: true, deep: 0.16 });
    }
  }
  /** One half: courses of stone that lean in as they rise, proud at the edges so that the runes lie in a channel, and torn where it split. */
  private half(b: GeoBatch, light: GeoBatch, k: number) {
    const { rng } = b,
      cuts = [0, 3.2, 7.6, 11.6, 15.4, 19.2, 22.6, 26, 29.6, TALL],
      side = (x0: number, x1: number, d: number, X0: number, X1: number, D: number, y0: number, y1: number) => (k > 0 ? block(x0, x1, d, X0, X1, D, y0, y1) : block(-x1, -x0, d, -X1, -X0, D, y0, y1));
    // a dark core that the joints and the tear show
    b.add(side(inner(0) + 0.7, outer(0) - 0.4, deep(0) - 0.4, inner(TALL) + 0.7, outer(TALL) - 0.4, deep(TALL) - 0.4, 0, TALL - 0.2), null, DARK, { rough: 0.1 });
    for (let i = 0; i < cuts.length - 1; i++) {
      const y0 = cuts[i] + (i ? 0.09 : 0),
        y1 = cuts[i + 1] - 0.09,
        foot = i ? 0 : 0.75,
        tear = i ? rng() * 0.9 : 0,
        tone = STONE[Math.floor(rng() * STONE.length)],
        o = { rough: 0.1, moss: i < 2 ? 0.3 : 0.05 };
      b.add(side(inner(y0) + tear, outer(y0) + foot, deep(y0) + foot, inner(y1) + tear * rng(), outer(y1) + foot, deep(y1) + foot, y0, y1), null, tone, o);
      if (!i) continue;
      // the edges stand proud, on the front and the back
      const edge = (at: (y: number) => number, wide: number) => b.add(side(at(y0), at(y0) + wide, deep(y0) + 0.42, at(y1), at(y1) + wide, deep(y1) + 0.42, y0, y1), null, tone, o);
      edge(y => outer(y) - 0.95, 1.15);
      edge(y => inner(y) + 0.95, 0.8);
      // and on the outer side
      for (const f of [-1, 1]) {
        const g = side(outer(y0) - 0.3, outer(y0) + 0.62, 0.45, outer(y1) - 0.3, outer(y1) + 0.62, 0.45, y0, y1),
          p = g.attributes.position;
        for (let q = 0; q < p.count; q++) p.setZ(q, p.getZ(q) + f * (deep(p.getY(q) > (y0 + y1) / 2 ? y1 : y0) - 0.35));
        b.add(g, null, tone, o);
      }
      // light in the tear: a crooked line of it up the inner face
      const lean = -k * Math.atan((inner(y1) - inner(y0)) / (y1 - y0));
      for (let q = 0; q < 3; q++) {
        const y = lerp(y0, y1, (q + 0.5) / 3);
        light.add(box(0.5, (y1 - y0) / 2.5, 0.2 + rng() * 0.16), M(k * (inner(y) + tear * 0.4 - 0.02), y, (rng() - 0.5) * deep(y) * 0.5, (q % 2 ? 1 : -1) * (0.35 + rng() * 0.3), 0, lean), 0xffffff);
      }
    }
    // gold bound round it
    for (const [y, h] of [[3.2, 0.5], [15.4, 0.42], [29.6, 0.36], [TALL, 0.5]]) {
      const w = 0.5;
      b.add(side(inner(y) + 0.75, outer(y) + w, deep(y) + w, inner(y) + 0.75, outer(y) + w, deep(y) + w, y - h / 2, y + h / 2), null, GOLD, { gold: 1 });
    }
    // steps of it broken off, still hanging where they came away
    for (let i = 0; i < 4; i++) b.add(new THREE.DodecahedronGeometry(0.45 + rng() * 0.5, 0), M(k * (inner(8 + i * 5) - 1.1 - rng() * 0.5), 10 + i * 5.4, (rng() - 0.5) * 5, rng() * 3, rng() * 3), STONE[1], { rough: 0.2 });
  }
  /** The crown, all in one piece and gilded, and a ring of old stones going round under it. */
  private top(scene: THREE.Scene, stone: Mason, glow: THREE.Material) {
    const b = new GeoBatch(seeded(70)),
      w = 7.3,
      d = 3.2;
    b.patina = true;
    b.add(block(-w + 0.9, w - 0.9, d - 0.7, -w, w, d, 0, 0.9), null, STONE[1], { rough: 0.1 });
    b.add(block(-w - 0.35, w + 0.35, d + 0.35, -w - 0.35, w + 0.35, d + 0.35, 0.9, 1.5), null, GOLD, { gold: 1 });
    b.add(block(-w, w, d, -w + 1.2, w - 1.2, d - 0.55, 1.5, 3.6), null, STONE[0], { rough: 0.1 });
    // plates of gold to the tip, each a little inside the last
    const at = (y: number, off = 0) => [lerp(w - 1.3, 0.1, (y - 3.6) / 7.2) + off, lerp(d - 0.6, 0.05, (y - 3.6) / 7.2) + off] as const;
    [3.6, 5.7, 7.6, 9.3, 10.8].forEach((y, i, all) => {
      if (!i) return;
      const [x0, z0] = at(all[i - 1], 0.16),
        [x1, z1] = at(y, 0.02);
      b.add(block(-x0, x0, z0, -x1, x1, z1, all[i - 1], y), null, GOLD, { gold: 1 });
    });
    this.mesh(stone(b), this.crown);
    // a sun cut in the front and back of it, with its light behind
    const sun = new GeoBatch(seeded(72));
    sun.lit = false;
    for (const f of [0, Math.PI]) {
      const face = M(0, 0, 0, 0, f).multiply(M(0, 2.55, d - 0.12, -Math.atan(0.55 / 2.1)));
      sun.add(new THREE.CircleGeometry(0.62, 20), face, 0xffffff).add(new THREE.RingGeometry(0.84, 0.98, 28), face, 0xffffff);
      for (const k of [-1, 1]) for (let i = 0; i < 4; i++) sun.add(box(1.0 - i * 0.12, 0.2, 0.08), face.clone().multiply(M(k * (1.75 + i * 1.12), 0)), 0xffffff);
    }
    this.sun = new PropBatch(scene, sun.build(), glow, 1, { tint: true }).add(this.crown);
    b.patina = true;
    for (let i = 0; i < 18; i++) {
      if (i % 6 === 4) continue; // some are lost
      const a = (i / 18) * TAU;
      b.add(paver(10.4, 12.2, a, (TAU / 18) * 0.8, -0.75, 0.75), null, STONE[i % 4], { rough: 0.16 });
      if (i % 3 === 0) b.add(paver(10.25, 12.35, a, (TAU / 18) * 0.24, -0.9, 0.9), null, GOLD, { gold: 1 });
    }
    this.mesh(stone(b), this.halo);
  }
  /** The tablets that go round it: one for each upgrade, with its rune and a light for each step, on both faces. */
  private hang(scene: THREE.Scene, stone: Mason, bright: (b: GeoBatch) => PropBatch, glow: THREE.Material) {
    const b = new GeoBatch(seeded(71));
    b.patina = true;
    b.add(box(4.3, 6.7, 0.7), null, STONE[1], { rough: 0.08 }).add(box(3.5, 7.5, 0.66), null, STONE[1], { rough: 0.07 });
    // a frame round where the rune is, and gold at head and foot
    for (const f of [-1, 1]) {
      for (const k of [-1, 1]) b.add(box(0.36, 5.6, 0.2), M(k * 1.8, 0.2, f * 0.42), STONE[0], { rough: 0.04 });
      for (const y of [-1.55, 3]) b.add(box(3.9, 0.3, 0.2), M(0, y, f * 0.42), STONE[0], { rough: 0.04 });
    }
    for (const y of [-3.7, 3.7]) b.add(box(3.7, 0.34, 0.92), M(0, y), GOLD, { gold: 1 });
    b.add(cyl(0.02, 1.1, 1.2, 4), M(0, 4.45, 0, 0, Math.PI / 4), GOLD, { gold: 1 }).add(cyl(1.1, 0.02, 1.2, 4), M(0, -4.45, 0, 0, Math.PI / 4), GOLD, { gold: 1 });
    const slabs = new PropBatch(scene, ...stone(b), PLACES, { shadow: true }),
      pips = new PropBatch(scene, box(0.72, 0.5, 0.92), glow, PLACES * MOST, { tint: true });
    for (let i = 0; i < PLACES; i++) {
      const spot = new THREE.Group();
      this.spot.add(spot);
      slabs.add(spot);
      const rune = new GeoBatch(seeded(73));
      rune.lit = false;
      for (const f of [0, 1]) carved(rune, SAYS.round[i], M(0, 0, 0, 0, f * Math.PI).multiply(M(0, 0.72, 0.38, 0, 0, 0, 1.15, 1.15, 1)), 0xffffff);
      const mark = bright(rune).add(spot);
      this.tablets.push({
        spot,
        mark,
        pips: Array.from({ length: MOST }, (_, n) => {
          const p = pips.add(spot);
          p.position.set((n - (MOST - 1) / 2) * 1.05, -2.45, 0);
          return p;
        }),
      });
    }
  }

  /* ---------- what it shows ---------- */
  /** Lights it for the ship being flown: its color, and how many steps of each of its upgrades are paid for. */
  carve([r, g, b]: readonly [number, number, number] | readonly number[], steps: readonly number[]) {
    this.ship.setRGB(r, g, b);
    (this.fire.uniforms.uShip.value as THREE.Color).copy(this.ship);
    this.steps = steps;
    this.done = steps.length ? steps.reduce((n, k) => n + k, 0) / (steps.length * MOST) : 0;
  }
  /** You are home again, and it waits for you to come. */
  wake() {
    this.away = true;
  }
  /** How far it is out of the ground. It grows as it comes, or its foot would show under the island. */
  rise(k: number) {
    const e = smooth(0, 1, k);
    this.up = k;
    this.spot.visible = k > 0;
    this.spot.scale.setScalar(lerp(0.4, 1, e));
    this.spot.position.y = this.floor - (1 - e) * 24;
  }
  /** True once each time you fly into it. You have to leave before it will open again. */
  met(p: THREE.Vector3) {
    // anywhere in the split counts, from the floor to the crown: whoever flies through has flown in
    const { x, z } = this.spot.position,
      { sin, cos } = this.turn,
      up = p.y - this.floor,
      side = Math.abs((p.x - x) * cos - (p.z - z) * sin),
      out = Math.abs((p.x - x) * sin + (p.z - z) * cos);
    if (out > CLEAR || side > outer(0) + 4 || up > CROWN + 8) this.away = true;
    if (!this.away || out > REACH || up < -4 || up > CROWN || side > inner(clamp(up, 0, TALL)) + 1.5 || this.up < 1) return false;
    this.away = false;
    return true;
  }
  update(dt: number, ship: THREE.Vector3) {
    const t = TIME.value,
      { r, g, b } = this.ship,
      lit = (p: Prop, k: number) => void p.tint.setRGB(r * k, g * k, b * k);
    // what is paid for burns from the foot up, and a light keeps climbing over the rest
    for (const { prop, at } of this.runes) {
      const on = clamp((this.done - at) * RUNGS, 0, 1),
        run = Math.max(0, Math.sin(t * 1.4 - at * 5)) ** 6;
      lit(prop, 0.28 + on * 1.15 + run * (0.35 + on * 0.5));
    }
    lit(this.veins, 1 + 0.18 * Math.sin(t * 2.3));
    lit(this.sun, 0.7 + this.done * 0.7);
    lit(this.gem, 1.25 + this.done * 0.6 + 0.2 * Math.sin(t * 2.3));
    this.heart.position.y = HEART + Math.sin(t * 0.9) * 0.35;
    this.gem.rotation.y = t * 0.6;
    this.hoops[0].rotation.set(t * 0.5, t * 0.31, 0);
    this.hoops[1].rotation.set(-t * 0.7, 0.8, t * 0.4);
    this.crown.position.y = CROWN + Math.sin(t * 0.7) * 0.4;
    this.halo.position.y = CROWN - 1.4 + Math.sin(t * 0.7 + 0.9) * 0.3;
    this.halo.rotation.y = -t * 0.09;
    const n = this.steps.length;
    this.tablets.forEach(({ spot, mark, pips }, i) => {
      spot.visible = i < n;
      const a = (i / Math.max(n, 1)) * TAU + t * 0.16,
        has = this.steps[i] ?? 0;
      spot.position.set(Math.sin(a) * ROUND, ROUND_UP + Math.sin(t * 0.8 + i * 2.1) * 0.6, Math.cos(a) * ROUND);
      spot.rotation.y = a;
      lit(mark, 0.4 + (has / MOST) * 1.1);
      pips.forEach((p, k) => (k < has ? lit(p, 1.35) : p.tint.setRGB(0.05, 0.04, 0.07)));
    });
    // sparks climb out of the bowl, past the stone at its heart
    if (this.up === 1 && Math.random() < dt * 40 && this.hearth.distanceToSquared(ship) < 200 * 200)
      this.fx.spark(this.hearth.x + rand(-2.4, 2.4), this.floor + 1.8, this.hearth.z + rand(-2.4, 2.4), rand(-1.2, 1.2), rand(7, 16), rand(-1.2, 1.2), rand(0.9, 1.8), rand(0.12, 0.28), 3.4, rand(1, 1.9), 0.35, -2, 0.8);
  }
}
