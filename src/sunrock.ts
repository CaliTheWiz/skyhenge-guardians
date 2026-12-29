/* SKYHENGE GUARDIANS / sunrock.ts
   What hides in the sun. There is a rock out there with a broken court on it, and whoever looks at the sun looks straight at it without
   knowing: all there is to see is the glare. Only a ship that flies right into that finds the sun growing, then a dark speck in it, then
   the ring standing before it. Until it can be seen the rock keeps itself exactly between the ship and the sun, so it is found from
   wherever in Starhenge you set out. In the middle of the ring the Shadow's creature hangs in a cage of the void: four crystals
   hold it shut, and with them gone it comes out and joins the ship. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, clamp, damp, rand, seeded, smooth } from './config';
import { HEARTH, HIDE, raise, stand } from './henges';
import { REGAL, patinaMaterial } from './patina';
import { SWELL } from './orbs';
import { SUN } from './textures';
import { REGALIA, gem, gemMaterial } from './titan';
import { GeoBatch, M, PropBatch, box, weld } from './world';
import { VEIL } from './entities';
import type { Hull, HullMotion, SandMark } from './types';
import type { Prop, VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FROM = 3300, // metres at which the sun starts to grow for whoever flies at it, and how much larger it is by the time they are there
  EASE = 600, // the less of this, the more of that comes at the end
  SHOWS = 1500, // metres at which there is anything there at all
  BACK = 2300, // and at which it is let go of again
  WIDE = 3000, // it goes no further than this to either side to be in the sun
  CAGE = 18,
  SIZE = 3.5, // how much larger the creature is in there than it is on a ship
  JOIN = 3.4; // seconds until it is one with the ship
const gilt = { gold: 1, jitter: 0.1 };
/** Where the four crystals sit, out from the middle of the cage, and where on the ring their chains end. */
const HOLDS = [[0.75, 0.62], [-0.75, 0.62], [-0.78, -0.56], [0.78, -0.56]].map(([x, y]) => V(x, y, 0.3).normalize());

interface Hold {
  readonly mark: SandMark;
  readonly gem: Prop;
  /** Its chain's links: where each hangs, and how it goes once it has let go. */
  readonly links: { p: Prop; at: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion }[];
  /** Seconds since it broke, below 0 while it holds. */
  gone: number;
}

export class SunRock {
  readonly root = new THREE.Group();
  /** The middle of the ring, and of the cage in it. */
  readonly heart = V();
  /** How far in the ship is, 0 to 1: every bit of it makes the sun larger by the same share, see `night` in orbs.ts. */
  readonly near = { value: 0 };
  readonly marks: SandMark[];
  /** Metres to the ship. */
  off = Infinity;
  /** It stands where it is: somebody has it in sight. */
  private set = false;
  private readonly lumps: { at: THREE.Vector3; r: number }[];
  private readonly glare: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly cage = new THREE.Group();
  private readonly hoops: Prop[] = [];
  private readonly holds: Hold[];
  private idol: THREE.Mesh | null = null;
  private hull: Hull | null = null;
  private lent: THREE.Object3D | null = null;
  /** Seconds since the cage burst; below 0 while it is shut. Nothing in it at all if it is null. */
  private free: number | null = null;
  private readonly from = V();
  private t = 0;
  private hit = 0;
  /** A crystal breaks, the cage goes, and the creature is one with the ship. */
  onBreak: (at: THREE.Vector3, left: number) => void = () => {};
  onJoin: () => void = () => {};
  private readonly motion: HullMotion = { t: 0, dt: 0, pace: 0.6, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, shown: true };

  constructor(
    scene: THREE.Object3D,
    private readonly fx: VFXPool,
    /** The middle of everything, and how far out from there toward the sun it is. */
    private readonly hub: THREE.Vector3,
    private readonly out: number,
    /** The creature's hull, which is only borrowed. */
    private readonly body: () => Hull,
  ) {
    stand(V(), V(0, 1, 0), SUN.clone().negate()).decompose(this.root.position, this.root.quaternion, this.root.scale);
    this.lumps = raise(this.root, { hides: [[new THREE.Matrix4(), 1]] });
    this.root.add(this.cage);
    this.cage.position.set(0, HIDE.up, 0);
    const iron = patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 1.7 }, REGAL, null, 'prop'),
      hoop = new GeoBatch(seeded(71), 0.05),
      link = new GeoBatch(seeded(72), 0.05),
      n = 14;
    hoop.patina = link.patina = true;
    // three hoops of the void's own make, spiked, one inside the other
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      hoop.add(box(1.5, (CAGE * TAU) / n + 0.3, 2), M(Math.cos(a) * CAGE, Math.sin(a) * CAGE, 0, 0, 0, a), i % 2 ? REGALIA.plate : REGALIA.lit);
      hoop.add(new THREE.ConeGeometry(0.62, 3.4, 4).rotateZ(-Math.PI / 2), M(Math.cos(a) * (CAGE + 2.1), Math.sin(a) * (CAGE + 2.1), 0, 0, 0, a), REGALIA.lit);
      hoop.add(box(0.4, (CAGE * TAU) / n + 0.3, 2.4), M(Math.cos(a) * (CAGE - 0.8), Math.sin(a) * (CAGE - 0.8), 0, 0, 0, a), 0xffffff, gilt);
    }
    link.add(new THREE.TorusGeometry(1, 0.3, 5, 9).scale(0.8, 1.35, 1), null, REGALIA.plate);
    const hoops = new PropBatch(this.cage, carveGeometry(hoop.build(), 0.12), iron, 3, { still: false }),
      chain = new PropBatch(this.cage, carveGeometry(link.build(), 0.14), iron, 110, { still: false }),
      gems = new PropBatch(this.cage, gem(8, 6, 9, 4), gemMaterial(), 4, { tint: true });
    for (let i = 0; i < 3; i++) this.hoops.push(hoops.add());
    this.holds = HOLDS.map(way => {
      const mark: SandMark = { kind: 'sand', role: 'boss', pos: V(), vel: V(), r2: 40, alive: false, sh: 0, hp: 0, hit: 0 },
        jewel = gems.add(),
        links: Hold['links'] = [],
        flat = V(way.x, way.y, 0).normalize(),
        a = way.clone().multiplyScalar(CAGE + 3),
        b = flat.multiplyScalar(HIDE.ring + 1),
        k = Math.round(a.distanceTo(b) / 2.1);
      for (let i = 0; i < k; i++) {
        const u = (i + 0.5) / k,
          p = chain.add(),
          at = a.clone().lerp(b, u);
        at.y -= Math.sin(u * Math.PI) * 5;
        const to = V().subVectors(b, a);
        to.y -= Math.cos(u * Math.PI) * 5 * Math.PI;
        const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), to.normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i % 2 ? Math.PI / 2 : 0));
        links.push({ p, at, v: V(), q });
      }
      return { mark, gem: jewel, links, gone: -1 };
    });
    this.marks = this.holds.map(h => h.mark);
    this.glare = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uK: { value: 1 } },
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 v; uniform float uK; void main(){ float r = length(v), a = smoothstep(1., .25, r); a *= a * uK; gl_FragColor = vec4(vec3(4., 2.9, 1.7) * a, a); }',
      }),
    );
    this.glare.renderOrder = 7;
    this.glare.frustumCulled = false;
    scene.add(this.root, this.glare);
    this.clear(false);
  }
  /** Sets everything back. `held` is whether there is anything in the cage. */
  clear(held: boolean) {
    this.giveBack();
    this.set = false;
    this.off = Infinity;
    this.near.value = 0;
    this.hit = 0;
    this.free = held ? -1 : null;
    this.root.visible = this.glare.visible = false;
    HEARTH.uHearthC.value.set(0, 0, 0);
    for (const h of this.holds) {
      h.gone = held ? -1 : 99;
      h.mark.alive = false;
      h.mark.hp = 16;
      h.gem.visible = held;
      for (const l of h.links) {
        l.p.visible = held;
        l.p.position.copy(l.at);
        l.p.quaternion.copy(l.q);
        l.p.scale.setScalar(1);
        l.v.set(0, 0, 0);
      }
    }
    for (const h of this.hoops) {
      h.visible = held;
      h.position.set(0, 0, 0);
      h.scale.setScalar(1);
    }
    if (this.idol) this.idol.visible = held;
  }
  private giveBack() {
    const { hull, lent } = this;
    if (!hull || !lent) return;
    lent.add(hull.group);
    hull.group.visible = false;
    hull.group.position.set(0, 0, 0);
    hull.group.quaternion.identity();
    hull.group.scale.setScalar(1);
    this.hull = this.lent = null;
  }
  /** The part of it a ship at this point is touching. */
  rock(p: THREE.Vector3) {
    if (!this.set || this.off > 260) return;
    const q = _a.copy(p).sub(this.root.position).applyQuaternion(_q.copy(this.root.quaternion).invert());
    const l = this.lumps.find(o => o.at.distanceToSquared(q) < (o.r + 1.6) ** 2);
    if (!l) return;
    return { at: _b.copy(l.at).applyQuaternion(this.root.quaternion).add(this.root.position), r: l.r };
  }
  hurt(c: SandMark, dmg: number) {
    const h = this.holds.find(o => o.mark === c);
    if (!h || h.gone >= 0) return false;
    c.hit = 1;
    this.hit = 1;
    if ((c.hp -= dmg) > 0) return true;
    h.gone = 0;
    c.alive = false;
    h.gem.visible = false;
    for (const l of h.links) l.v.set(rand(-6, 6), rand(-3, 9), rand(-9, 9)).addScaledVector(l.at, 0.12);
    const left = this.holds.filter(o => o.gone < 0).length;
    this.onBreak(c.pos, left);
    if (!left) this.burst();
    return true;
  }
  /** The cage goes, and what was a dark shape has a body. */
  private burst() {
    this.free = 0;
    if (this.idol) this.idol.visible = false;
    const h = this.body();
    // a ship that wears it already needs no second one
    if (h.group.visible) return;
    this.hull = h;
    this.lent = h.group.parent;
    h.dress();
    h.group.visible = true;
    for (const p of h.pods) p.fm.uniforms.uL.value = 0;
    this.root.parent?.add(h.group);
    this.from.copy(this.heart);
  }
  update(dt: number, lens: THREE.Vector3, ship: THREE.Vector3, vel: THREE.Vector3) {
    const { root } = this,
      left = this.out - _a.subVectors(ship, this.hub).dot(SUN);
    this.t += dt;
    if (!this.set) {
      // in the sun, from wherever the ship is
      _a.addScaledVector(SUN, -_a.dot(SUN));
      if (_a.length() > WIDE) _a.setLength(WIDE);
      root.position.copy(this.hub).addScaledVector(SUN, this.out).add(_a).addScaledVector(_u.set(0, HIDE.up, 0).applyQuaternion(root.quaternion), -1);
    }
    this.heart.set(0, HIDE.up, 0).applyQuaternion(root.quaternion).add(root.position);
    this.off = this.heart.distanceTo(ship);
    if (!this.set && this.off < SHOWS && left > 0) this.set = true;
    else if (this.set && this.off > BACK) this.set = false;
    // it grows the way anything flown toward does, all the way in, and never waits or jumps
    const by = Math.max(0, Math.log((FROM + EASE) / (this.off + EASE)) / Math.log((FROM + EASE) / (100 + EASE)));
    this.near.value = damp(this.near.value, (by * by) / (by + 0.05), 6, dt);
    const seen = this.set;
    root.visible = seen;
    // the glare: it comes up long before there is anything behind it, and thins out all the way to where the ring is large
    const k = left > 0 ? smooth(2700, 1650, this.off) * smooth(420, 1450, this.off) : 0;
    this.glare.visible = k > 0;
    if (this.glare.visible) {
      this.glare.position.copy(this.heart);
      this.glare.scale.setScalar(this.heart.distanceTo(lens) * 0.044 * SWELL ** (this.near.value * 1.45));
      this.glare.lookAt(lens);
      this.glare.material.uniforms.uK.value = k;
    }
    if (!seen) return;
    this.hit = Math.max(0, this.hit - dt * 4);
    const lit = smooth(900, 300, this.off),
      out = this.free === null ? 1 : this.free < 0 ? 0 : smooth(0, 0.6, this.free);
    HEARTH.uHearth.value.copy(this.heart);
    // violet from the cage while it holds, gold when it doesn't
    HEARTH.uHearthC.value.set(0.42 + 1.1 * out, 0.2 + 0.72 * out, 1.0 - 0.6 * out).multiplyScalar(lit * (0.9 + 0.25 * Math.sin(this.t * 2.2) + this.hit));
    this.bars(dt);
    this.join(dt, ship, vel);
  }
  private bars(dt: number) {
    const { free, t } = this;
    if (free === null) return;
    if (!this.idol) {
      this.idol = new THREE.Mesh(weld(this.body().holo), VEIL);
      this.idol.scale.setScalar(SIZE);
      this.cage.add(this.idol);
      this.idol.visible = free < 0;
    }
    // it strains against what holds it
    this.idol.position.set(Math.sin(t * 0.9) * 0.5, Math.sin(t * 1.3) * 0.7, 0);
    this.idol.rotation.set(1.02 + Math.sin(t * 1.1) * 0.08, Math.PI + Math.sin(t * 0.5) * 0.24, Math.sin(t * 0.8) * 0.12 + this.hit * Math.sin(t * 60) * 0.03);
    this.hoops.forEach((h, i) => {
      if (free < 0) {
        h.rotation.set(i === 1 ? 0.95 + Math.sin(t * 0.3) * 0.12 : Math.sin(t * 0.23 + i) * 0.1, i === 2 ? 1.15 + Math.sin(t * 0.17) * 0.2 : i ? 0.5 : 0, 0);
        h.scale.setScalar(1 - i * 0.06);
      } else {
        // thrown off, and out
        h.scale.setScalar((1 - i * 0.06) * (1 + free * 1.6));
        h.rotation.x += dt * (i - 1) * 2;
        h.rotation.y += dt * 1.6;
        h.position.y += dt * (i - 1) * 14;
        h.visible = free < 1.1;
        if (free > 0.7) h.scale.multiplyScalar(Math.max(0.01, (1.1 - free) / 0.4));
      }
    });
    this.holds.forEach((h, i) => {
      if (h.gone < 0) {
        const p = _a.copy(HOLDS[i]).multiplyScalar(CAGE + 2.5);
        h.gem.position.copy(p);
        h.gem.quaternion.setFromUnitVectors(_u.set(0, 1, 0), _b.copy(HOLDS[i]));
        h.gem.scale.setScalar(1 + 0.05 * Math.sin(t * 3 + i * 2) + h.mark.hit * 0.12);
        h.mark.hit = Math.max(0, h.mark.hit - dt * 5);
        const glow = 1 + h.mark.hit * 2;
        h.gem.tint.setRGB(glow, glow, glow);
        h.mark.pos.copy(p).applyQuaternion(this.root.quaternion).add(this.heart);
        h.mark.alive = this.off < 620;
      } else if (h.gone < 3) {
        h.gone += dt;
        for (const l of h.links) {
          l.v.y -= dt * 9;
          l.p.position.addScaledVector(l.v, dt);
          l.p.rotateX(dt * l.v.z * 0.4);
          l.p.rotateZ(dt * l.v.x * 0.4);
          l.p.scale.setScalar(clamp(3 - h.gone, 0, 1));
          if (h.gone >= 3) l.p.visible = false;
        }
      }
    });
  }
  /** Out of the cage, once round the ship, and into it. */
  private join(dt: number, ship: THREE.Vector3, vel: THREE.Vector3) {
    if (this.free === null || this.free < 0 || this.free >= JOIN) return;
    this.free += dt;
    const k = clamp(this.free / JOIN, 0, 1),
      h = this.hull;
    if (h) {
      const come = smooth(0.12, 0.62, k),
        a = k * TAU * 2.1,
        wide = 17 * (1 - smooth(0.55, 1, k)),
        // round the way the ship is going
        z = _z.copy(vel).normalize(),
        x = _x.set(0, 1, 0).cross(z).normalize(),
        y = _y.crossVectors(z, x),
        was = _b.copy(h.group.position),
        goal = _a.copy(ship).addScaledVector(x, Math.cos(a) * wide).addScaledVector(y, Math.sin(a) * wide * 0.5 + 9 * (1 - smooth(0.7, 1, k))).addScaledVector(z, 30 * (1 - smooth(0.6, 1, k)));
      this.from.y += dt * 5 * (1 - come);
      h.group.position.copy(this.from).lerp(goal, come);
      if (this.free > dt * 2) {
        const go = was.sub(h.group.position);
        if (go.lengthSq() > 1e-4) h.group.quaternion.slerp(_q.setFromRotationMatrix(_m.lookAt(V(), go.negate(), _u.set(0, 1, 0))), 1 - Math.exp(-8 * dt));
      }
      h.group.scale.setScalar(SIZE + (0.9 - SIZE) * smooth(0.1, 0.55, k));
      this.motion.t = this.t;
      this.motion.dt = dt;
      h.flex(this.motion);
      const p = h.group.position;
      for (let i = 0; i < 3; i++) this.fx.spark(p.x + rand(-3, 3), p.y + rand(-1.5, 1.5), p.z + rand(-3, 3), vel.x * 0.5 * come + rand(-3, 3), vel.y * 0.5 * come + rand(-3, 3), vel.z * 0.5 * come + rand(-3, 3), rand(0.4, 1.1), rand(0.08, 0.2), 1.2, 0.7, 2.6, 0, 1);
    }
    if (this.free < JOIN) return;
    this.giveBack();
    this.onJoin();
  }
}
const _a = V(),
  _b = V(),
  _u = V(),
  _x = V(),
  _y = V(),
  _z = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
