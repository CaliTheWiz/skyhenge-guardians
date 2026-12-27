/* SKYHENGE WARRIORS / ordnance.ts
   The energy bomb and the charges that refill it: what they look like and how they move. The rules live in GameManager. */
import * as THREE from 'three';
import { CFG, TAU, clamp, damp, lerp, rand, seeded, smooth } from './config';
import { BARRELS, CHARGES, SHELLS } from './layout';
import { carveGeometry } from './bake';
import { BlackHole, LittleSun } from './heavens';
import { PLATE, patinaMaterial } from './patina';
import { GeoBatch, M, ObjectPool, PropBatch, cyl } from './world';
import type { VFXPool, WorldBuilder } from './world';
import type { Barrel, Bomb, Charge, ChassisConfig, Missile, Shell, Target } from './types';

const _to = new THREE.Vector3();
type BombKind = ChassisConfig['bomb'];
/** Every ship's bomb has colours of its own, from the moment it leaves to the burst. A new bomb gets a new row, a burst of
    its own in `burst` below, and sounds of its own in audio.ts. */
export const BOMBS: Record<BombKind, { core: THREE.Color; hoop: THREE.Color; spark: readonly [number, number, number]; light: number }> = {
  swarm: { core: new THREE.Color(0.5, 3.3, 3), hoop: new THREE.Color(0.2, 1.8, 1.7), spark: [0.6, 3, 2.8], light: 0x6fffe6 }, // Kestrel: teal
  siege: { core: new THREE.Color(3.8, 1.1, 0.25), hoop: new THREE.Color(2.4, 0.5, 0.1), spark: [3.6, 1.1, 0.3], light: 0xff7a3a }, // Scarab: ember
  well: { core: new THREE.Color(2.2, 0.8, 4.2), hoop: new THREE.Color(1, 0.3, 2.6), spark: [1.8, 0.8, 4.2], light: 0xa070ff }, // Manta: violet
  sun: { core: new THREE.Color(4.4, 3.6, 1.5), hoop: new THREE.Color(4.2, 2.3, 0.6), spark: [4.2, 3, 1], light: 0xffe08a }, // Orrery: white gold
  storm: { core: new THREE.Color(1.3, 3.6, 0.7), hoop: new THREE.Color(0.6, 2.4, 0.3), spark: [1.4, 3.8, 0.8], light: 0x9dff6a }, // Dragonfly: green
  seam: { core: new THREE.Color(4.2, 0.9, 1.5), hoop: new THREE.Color(3, 0.6, 1.1), spark: [4, 0.8, 1.5], light: 0xff6a90 }, // Needle: ruby
};
const _q = new THREE.Quaternion(),
  _z = new THREE.Vector3(0, 0, 1),
  _side = new THREE.Vector3(),
  _turn = new THREE.Quaternion();
const ROCK = new THREE.Color(0.2, 0.08, 0.05),
  CORE = new THREE.Color(0.42, 0.95, 3.6),
  HOOP = new THREE.Color(0.16, 0.5, 2.5),
  SEEK = new THREE.Color(1.2, 3.4, 3),
  ETHER = new THREE.Color(1.5, 3, 0.35);

export class BombBay {
  readonly fx: VFXPool;
  readonly world: WorldBuilder;
  readonly bombs: ObjectPool<Bomb>;
  readonly charges: Charge[];
  readonly missiles: ObjectPool<Missile>;
  readonly barrels: Barrel[] = [];
  readonly shells: Shell[] = [];
  /** One little sun and one black hole are built while the game loads, so their shaders are ready. A second one in the
      air at once is made when it is thrown, which costs nothing new: it shares the first one's shapes and shaders. */
  private readonly suns: LittleSun[];
  private readonly holes: BlackHole[];
  private readonly sun: () => LittleSun;
  private readonly hole: () => BlackHole;
  /** Parts of a burst that come a beat after it starts. */
  private readonly due: { t: number; go: () => void }[] = [];

  constructor(scene: THREE.Scene, world: WorldBuilder, fx: VFXPool) {
    this.fx = fx;
    this.world = world;
    const size = 4,
      spots = CHARGES.length + SHELLS.length + 1,
      glow = () => new THREE.MeshBasicMaterial({ fog: false }),
      seekers = CFG.missiles * 3,
      cores = new PropBatch(scene, new THREE.IcosahedronGeometry(1, 1), glow(), size + spots + seekers, { tint: true }),
      hoops = new PropBatch(scene, new THREE.TorusGeometry(1, 0.07, 5, 28), glow(), size * 2 + spots, { tint: true }),
      rocks = new PropBatch(scene, new THREE.DodecahedronGeometry(1, 0), glow(), size, { tint: true }),
      bars = new PropBatch(scene, new THREE.BoxGeometry(1, 1, 1), glow(), size * CFG.seamMost * 3, { tint: true }),
      darts = new PropBatch(scene, new THREE.ConeGeometry(0.3, 1.7, 4).rotateX(Math.PI / 2), glow(), seekers, { tint: true }),
      // light laid over the picture, so it can fade to nothing instead of to black
      light = () => new THREE.MeshBasicMaterial({ fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      // the loops of fire that climb off a little sun: half a hoop each
      arcs = new PropBatch(scene, new THREE.TorusGeometry(1, 0.05, 6, 22, Math.PI), light(), size * 4, { tint: true, order: 2 });
    // and the two orbits it hangs inside: the bombs' own hoops, grown that big, would be as fat as tree trunks
    const orbits = new PropBatch(scene, new THREE.TorusGeometry(1, 0.012, 5, 56), light(), size * 2, { tint: true, order: 2 });
    this.sun = () => new LittleSun(scene, arcs, orbits, fx);
    this.hole = () => new BlackHole(scene, fx);
    this.suns = [this.sun()];
    this.holes = [this.hole()];
    const prop = (batch: PropBatch, tint: THREE.Color) => {
      const p = batch.add();
      p.tint.copy(tint);
      p.visible = false;
      return p;
    };
    this.bombs = new ObjectPool<Bomb>(size, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: null,
      life: 0,
      age: 0,
      kind: 'siege',
      well: 0,
      core: prop(cores, CORE),
      hoops: [prop(hoops, HOOP), prop(hoops, HOOP)],
      rock: prop(rocks, ROCK),
      row: Array.from({ length: CFG.seamMost }, () => ({ p: new THREE.Vector3(), t: 0 })),
      laid: 0,
      along: new THREE.Vector3(),
      pull: -1,
      blown: 0,
      bars: Array.from({ length: CFG.seamMost * 3 }, () => prop(bars, BOMBS.seam.core)),
      sun: null,
      hole: null,
    }));
    const at = CHARGES.map(([x, z, under, up]) => new THREE.Vector3(x, world.ground(x, z, under) + up, z));
    at.push(new THREE.Vector3(world.gate.x, world.gate.y + 20, world.gate.z)); // the gap in the Sun Gate's crown
    this.missiles = new ObjectPool<Missile>(seekers, () => ({
      p: new THREE.Vector3(),
      v: new THREE.Vector3(),
      t: null,
      life: 0,
      body: prop(darts, SEEK),
    }));
    this.stock(scene, world);
    for (const s of this.shells) at.push(s.p.clone());
    this.charges = at.map((p, i) => {
      const shell = this.shells[i - (at.length - this.shells.length)] ?? null,
        c = { p, shell, away: 0, core: prop(cores, CORE), hoop: prop(hoops, HOOP) };
      c.core.position.copy(p);
      c.hoop.position.copy(p);
      return c;
    });
  }
  /** Ether barrels in loose clusters, and the cracked shells. */
  private stock(scene: THREE.Scene, world: WorldBuilder) {
    const rng = seeded(515),
      cage = new GeoBatch(rng, 0.42),
      husk = new GeoBatch(rng),
      total = BARRELS.reduce((n, b) => n + b[3], 0);
    for (const y of [-1.05, 0, 1.05])
      cage.add(new THREE.TorusGeometry(0.78, 0.11, 5, 12), M(0, y, 0, Math.PI / 2), 0xb98242, { jitter: 0.1 });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU;
      cage.add(cyl(0.08, 0.08, 2.3, 5), M(Math.cos(a) * 0.78, 0, Math.sin(a) * 0.78), 0x6d4a34);
    }
    // a hollow dome of blocks with gaps, so the glow inside leaks out
    for (let r = 0; r < 4; r++) {
      const el = [-0.35, 0.18, 0.66, 1.15][r],
        n = [9, 9, 7, 3][r];
      for (let k = 0; k < n; k++) {
        const a = ((k + (r % 2) * 0.5) / n) * TAU,
          w = ((TAU * Math.cos(el) * 2.9) / n) * 0.84;
        husk.add(
          new THREE.BoxGeometry(w, 1.42, 0.8),
          M(Math.sin(a) * Math.cos(el) * 2.9, Math.sin(el) * 2.9, Math.cos(a) * Math.cos(el) * 2.9, -el, a),
          [0xbfa58c, 0xa88f7c, 0xcab096][(rng() * 3) | 0],
          { rough: 0.24, ao: 0.2, moss: 0.4, jitter: 0.1 },
        );
      }
    }
    const cages = new PropBatch(scene, carveGeometry(cage.build(), 0.08), patinaMaterial('metal', { metalness: 0.7 }, PLATE, null, 'prop'), total, {
        shadow: true,
      }),
      ether = new PropBatch(scene, cyl(0.6, 0.6, 1.9, 9), new THREE.MeshBasicMaterial({ fog: false }), total, { tint: true }),
      husks = new PropBatch(scene, carveGeometry(husk.build(), 0.2), patinaMaterial('stone', {}, { wear: 1, dirt: 1, moss: 0.4 }, null, 'prop'), SHELLS.length, {
        shadow: true,
      });
    for (const [x, z, under, n] of BARRELS)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + rng(),
          r = 2.2 + rng() * 1.2,
          px = x + Math.cos(a) * r,
          pz = z + Math.sin(a) * r,
          p = new THREE.Vector3(px, world.ground(px, pz, under) + 1.15, pz),
          b = { p, alive: true, fuse: -1, cage: cages.add(), core: ether.add() };
        b.cage.position.copy(p);
        b.cage.rotation.set((rng() - 0.5) * 0.16, rng() * TAU, (rng() - 0.5) * 0.16);
        b.core.position.copy(p);
        b.core.quaternion.copy(b.cage.quaternion);
        this.barrels.push(b);
      }
    for (const [x, z, under] of SHELLS) {
      const s = { p: new THREE.Vector3(x, world.ground(x, z, under) + 1.4, z), hp: CFG.shellHP, hit: 0, body: husks.add() };
      s.body.position.copy(s.p);
      s.body.rotation.y = rng() * TAU;
      this.shells.push(s);
    }
  }
  reset() {
    this.due.length = 0;
    for (const b of this.bombs.items) this.douse(b);
    for (const m of this.missiles.items) this.spend(m);
    for (const c of this.charges) c.away = 0;
    for (const b of this.barrels) {
      b.alive = b.cage.visible = b.core.visible = true;
      b.fuse = -1;
    }
    for (const s of this.shells) {
      s.hp = CFG.shellHP;
      s.hit = 0;
      s.body.visible = true;
    }
  }
  spend(m: Missile) {
    m.life = 0;
    m.body.visible = false;
  }
  /** Sets a barrel off after a moment; a shorter fuse wins. */
  light(b: Barrel, fuse: number) {
    if (b.alive) b.fuse = b.fuse < 0 ? fuse : Math.min(b.fuse, fuse);
  }
  /** One of the Kestrel's seekers. */
  seek(from: THREE.Vector3, v: THREE.Vector3, target: Target | null) {
    const m = this.missiles.claim();
    m.p.copy(from);
    m.v.copy(v);
    m.t = target;
    m.life = 1.9;
    m.body.visible = true;
    return m;
  }
  launch(from: THREE.Vector3, dir: THREE.Vector3, extra: number, target: Target | null, kind: ChassisConfig['bomb']) {
    const b = this.bombs.claim();
    b.p.copy(from);
    b.v.copy(dir).multiplyScalar(CFG.bombSpeed * (kind === 'siege' ? 0.74 : kind === 'sun' ? 0.66 : kind === 'seam' ? 1.1 : 1) + (kind === 'seam' ? 0 : extra));
    b.kind = kind;
    b.core.tint.copy(BOMBS[kind].core);
    for (const h of b.hoops) h.tint.copy(BOMBS[kind].hoop);
    b.well = b.laid = b.blown = 0;
    b.pull = -1;
    b.along.copy(dir);
    b.t = target;
    b.life = CFG.bombLife;
    b.age = 0;
    b.core.visible = b.hoops[0].visible = b.hoops[1].visible = b.rock.visible = false; // `update` shows what this kind is made of
    b.sun?.hide();
    b.hole?.hide();
    if (kind === 'sun') (b.sun ??= this.suns.pop() ?? this.sun()).begin();
    else if (kind === 'well') (b.hole ??= this.holes.pop() ?? this.hole()).begin();
  }
  /** Puts a bomb out. With `burst` its sun or black hole plays out its ending; without, it is simply gone. */
  douse(b: Bomb, burst = false) {
    b.life = 0;
    for (const p of b.bars) p.visible = false;
    b.core.visible = b.hoops[0].visible = b.hoops[1].visible = b.rock.visible = false;
    for (const o of [b.sun, b.hole]) burst ? o?.die() : o?.hide();
  }
  /** Puts the next stitch of a seam down where its head is. */
  lay(b: Bomb) {
    const s = b.row[b.laid++];
    s.p.copy(b.p);
    s.t = b.age;
  }
  /** Draws a seam: each stitch is a tall cross facing along the row, slapped down one bar after the other, and a thread
      crosses from the foot of one to the head of the next. Pulling tight, a cross snaps shut and its thread goes straight. */
  private sewn(b: Bomb) {
    _q.setFromUnitVectors(_z, b.along);
    const width = 15;
    for (let i = 0; i < CFG.seamMost; i++) {
      const s = b.row[i],
        up = i < b.laid,
        gone = b.pull - CFG.seamWait - i * CFG.seamStep, // seconds since this one went off
        shut = clamp(gone / 0.12, 0, 1);
      for (let k = 0; k < 2; k++) {
        const bar = b.bars[i * 3 + k];
        bar.visible = up && shut < 1;
        if (!bar.visible) continue;
        const grown = smooth(0, 0.07, b.age - s.t - k * 0.06),
          tight = b.pull > 0 ? 1 + Math.sin(b.pull * 90 + i) * 0.03 : 1;
        bar.position.copy(s.p);
        bar.quaternion.copy(_q).multiply(_turn.setFromAxisAngle(_z, (k ? 1 : -1) * (Math.PI / 4) * (1 - shut * 0.9)));
        bar.scale.set(0.3 + shut * 0.9, Math.max(0.01, width * grown * (1 - shut) * tight), 0.3);
      }
      const thread = b.bars[i * 3 + 2],
        next = b.row[i + 1];
      thread.visible = i + 1 < b.laid && gone < 0.35;
      if (!thread.visible) continue;
      // the thread's two ends, slack out on the crosses' feet and heads, drawn in to the middle as it tightens
      const slack = (1 - smooth(0, CFG.seamWait, b.pull)) * width * 0.35;
      _to.set(slack, -slack, 0).applyQuaternion(_q).add(s.p);
      _side.set(slack, slack, 0).applyQuaternion(_q).add(next.p);
      thread.position.copy(_to).add(_side).multiplyScalar(0.5);
      const far = _side.sub(_to).length() || 1;
      thread.quaternion.setFromUnitVectors(_z, _side.divideScalar(far));
      const fat = b.pull > 0 ? 0.3 * (1 - clamp(gone / 0.35, 0, 1)) : 0.14;
      thread.scale.set(fat, fat, far);
    }
  }
  /** One stitch going off: sparks race in along all four arms, then burst out along the line. */
  snap(p: THREE.Vector3, along: THREE.Vector3) {
    const fx = this.fx,
      [r, g, b] = BOMBS.seam.spark;
    _q.setFromUnitVectors(_z, along);
    fx.flash(p.x, p.y, p.z, 7, 0.14, r, g + 0.6, b + 0.6);
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2,
          d = 3 + i * 1.3;
        _to.set(Math.cos(a) * d, Math.sin(a) * d, 0).applyQuaternion(_q);
        fx.spark(p.x + _to.x, p.y + _to.y, p.z + _to.z, -_to.x * 7, -_to.y * 7, -_to.z * 7, 0.15, 0.2, r, g, b, 0, 0);
      }
    for (let i = 0; i < 8; i++) {
      const v = (i % 2 ? 1 : -1) * rand(25, 60);
      fx.spark(p.x, p.y, p.z, along.x * v + rand(-3, 3), along.y * v + rand(-3, 3), along.z * v + rand(-3, 3), rand(0.25, 0.45), 0.16, r, g + 1, b + 0.8, 0, 2);
    }
  }
  /** Moves one bomb. It leans toward the target it was fired at, but far less than the cannon's bolts do. */
  fly(b: Bomb, dt: number) {
    b.life -= dt;
    b.age += dt;
    if (b.t && b.t.alive) {
      const sp = b.v.length();
      _to.copy(b.t.pos).sub(b.p).normalize().multiplyScalar(sp);
      b.v.lerp(_to, 1 - Math.exp(-3.5 * dt)).setLength(sp);
    }
    b.p.addScaledVector(b.v, dt);
  }
  take(c: Charge) {
    c.away = CFG.chargeBack;
    c.core.visible = c.hoop.visible = false;
  }
  update(dt: number, ahead: number, t: number) {
    for (let i = this.due.length - 1; i >= 0; i--) if ((this.due[i].t -= dt) <= 0) this.due.splice(i, 1)[0].go();
    for (const b of this.bombs.items) {
      b.sun?.update(dt); // also after its bomb is spent: the ending outlives it
      b.hole?.update(dt);
      if (b.life <= 0) continue;
      this.shape(b, ahead);
    }
    for (const m of this.missiles.items) {
      if (m.life <= 0) continue;
      // a seeker: a small dart corkscrewing in, so eight of them braid their trails
      const turn = m.life * 16 + m.p.x;
      _to.copy(m.v).normalize();
      _side.set(_to.z, 0, -_to.x).normalize().multiplyScalar(Math.cos(turn) * 0.9);
      _side.y += Math.sin(turn) * 0.9;
      m.body.position.copy(m.p).addScaledVector(m.v, ahead).add(_side);
      m.body.quaternion.setFromUnitVectors(_z, _to);
      m.body.scale.setScalar(1);
      const q = m.body.position;
      this.fx.spark(q.x, q.y, q.z, 0, 0, 0, rand(0.25, 0.4), 0.09, 1.1, 3, 2.7, 0, 0);
    }
    const throb = 0.75 + 0.25 * Math.sin(t * 3.2);
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const k = b.fuse >= 0 ? 3 : throb;
      b.core.tint.copy(ETHER).multiplyScalar(k);
      b.core.scale.setScalar(b.fuse >= 0 ? 1.25 : 1);
    }
    for (const s of this.shells) {
      if (s.hp <= 0) continue;
      s.hit = damp(s.hit, 0, 12, dt);
      s.body.scale.setScalar(1 + s.hit * 0.07);
    }
    this.charges.forEach((c, i) => {
      if (c.away > 0) {
        c.away -= dt;
        if (c.away > 0) return;
        this.fx.shock(c.p.x, c.p.y, c.p.z, 6, 0.4, 0.5, 1.1, 3, false);
      }
      c.away = 0;
      c.core.visible = c.hoop.visible = true;
      const bob = Math.sin(t * 1.8 + i * 2) * 0.5;
      c.core.position.y = c.hoop.position.y = c.p.y + bob;
      const sealed = c.shell !== null && c.shell.hp > 0;
      c.hoop.visible = !sealed;
      c.core.scale.setScalar((sealed ? 1.9 : 1.05) + Math.sin(t * 5 + i) * 0.12);
      c.core.rotation.set(t * 1.1 + i, t * 1.6, 0);
      c.hoop.scale.setScalar(2.5);
      c.hoop.rotation.set(Math.sin(t * 0.9 + i) * 0.5, t * 1.4 + i, 0);
      if (Math.random() < dt * 9) {
        const a = rand(TAU);
        this.fx.spark(
          c.p.x + Math.cos(a) * 2.4,
          c.p.y + bob + rand(-1, 1),
          c.p.z + Math.sin(a) * 2.4,
          0,
          rand(1, 4),
          0,
          rand(0.5, 1.1),
          rand(0.07, 0.14),
          0.6,
          1.3,
          3.8,
          -1,
          0.5,
        );
      }
    });
  }
  /** A barrel going up: a green-gold gout, meant to be seen from across the arena. */
  gout(p: THREE.Vector3, floor: number) {
    const fx = this.fx,
      R = CFG.barrelBlast;
    fx.flash(p.x, p.y, p.z, 17, 0.22, 3, 3.4, 1);
    fx.shock(p.x, p.y, p.z, R * 1.4, 0.42, 1.6, 2.6, 0.5, false);
    if (p.y - floor < R) fx.shock(p.x, floor + 0.6, p.z, R * 1.6, 0.5, 1.8, 2.4, 0.5);
    fx.light(p.x, p.y + 1, p.z, 0xd8ff6a, 420, 0.5);
    for (let i = 0; i < 60; i++) {
      const a = rand(TAU),
        y = rand(-0.3, 1),
        h = Math.sqrt(1 - y * y),
        v = rand(14, 52);
      fx.spark(
        p.x,
        p.y,
        p.z,
        Math.cos(a) * h * v,
        y * v,
        Math.sin(a) * h * v,
        rand(0.3, 0.9),
        rand(0.1, 0.24),
        2.2 + rand(1.6),
        3,
        0.5,
        14,
        2.4,
      );
    }
    for (let i = 0; i < 8; i++)
      fx.puff(p.x, p.y, p.z, rand(-13, 13), rand(0, 12), rand(-13, 13), rand(0.6, 1.2), rand(1, 2.2), 0.5, 0.52, 0.3);
  }
  /** What each bomb is while it flies and while it hangs. None is another one recoloured:
      swarm  a small bright pod, gone in a blink as it opens
      siege  a lump of dark rock bound with two glowing bands, turning end over end and smoking
      well   a black ball inside a flat spinning disc, which opens wide as it pulls (the look is in heavens.ts)
      sun    a boiling ball inside two slow tilted orbits, throwing off spikes of light and loops of fire (heavens.ts)
      storm  no body at all: a knot of arcs that never holds still
      seam   a row of tall crosses standing in the air, laced together (`sewn`) */
  private shape(b: Bomb, ahead: number) {
    const p = b.core.position.copy(b.p).addScaledVector(b.v, ahead),
      [r, g, bl] = BOMBS[b.kind].spark,
      [h0, h1] = b.hoops,
      a = b.age,
      born = smooth(0, 0.12, a),
      fx = this.fx;
    h0.position.copy(p);
    h1.position.copy(p);
    b.rock.position.copy(p);
    if (b.kind === 'seam') {
      this.sewn(b);
      if (b.pull < 0) fx.spark(p.x, p.y, p.z, 0, 0, 0, 0.2, 0.3, r, g, bl, 0, 0);
      return;
    }
    if (b.kind === 'siege') {
      b.rock.visible = h0.visible = h1.visible = true;
      b.rock.scale.setScalar(1.45 * born);
      b.rock.rotation.set(a * 4.2, a * 2.7, 0);
      h0.scale.setScalar(1.5 * born);
      h1.scale.setScalar(1.5 * born);
      h0.rotation.copy(b.rock.rotation);
      h1.quaternion.setFromEuler(b.rock.rotation).multiply(_q.setFromAxisAngle(_side.set(1, 0, 0), Math.PI / 2)); // the second band crosses the first
      fx.puff(p.x, p.y, p.z, rand(-2, 2), rand(1, 4), rand(-2, 2), rand(0.7, 1.2), rand(1, 1.8), 0.28, 0.14, 0.1);
      fx.spark(p.x, p.y, p.z, rand(-4, 4), rand(-8, -1), rand(-4, 4), rand(0.4, 0.8), 0.18, r, g, bl, 24, 1);
    } else if (b.kind === 'swarm') {
      b.core.visible = true;
      b.core.scale.setScalar(0.75 * born);
      fx.spark(p.x, p.y, p.z, rand(-3, 3), rand(-3, 3), rand(-3, 3), 0.3, 0.12, r, g, bl, 0, 1.5);
    } else if (b.kind === 'well' && b.hole) {
      // a ball of true black in a ring of light, a disc of matter streaming round it, and the sky dimming toward it
      const hole = b.hole;
      hole.set(p, a, b.well);
      for (let i = 0; i < (b.well > 0 ? 3 : 1); i++) {
        // motes riding the disc round and inward
        const d = hole.ride(rand(TAU), rand(1.6, 4.6), _to, _side),
          v = 34 / Math.sqrt(d);
        fx.spark(_to.x, _to.y, _to.z, _side.x * v, _side.y * v, _side.z * v, rand(0.22, 0.4), rand(0.08, 0.16), r, g, bl, 0, 0);
      }
    } else if (b.kind === 'sun' && b.sun) {
      // a boiling ball in its corona, inside two slow tilted orbits, throwing off spikes of light and loops of fire
      const sun = b.sun;
      sun.set(p, a, b.well);
      const R = sun.r;
      // a spike of light straight out from the surface, a few a second
      if (Math.random() < 0.5) {
        const t = rand(TAU),
          u = rand(-1, 1),
          h = Math.sqrt(1 - u * u),
          x = Math.cos(t) * h,
          z = Math.sin(t) * h,
          k = Math.max(R, 2.2) * 3.6;
        for (let i = 1; i <= 5; i++) fx.spark(p.x + x * R, p.y + u * R, p.z + z * R, x * i * k, u * i * k, z * i * k, 0.3, 0.2 - i * 0.02, r, g, bl, 0, 1);
      }
      // and while it flies, cinders fall behind it
      if (b.well <= 0) fx.spark(p.x, p.y, p.z, rand(-4, 4), rand(-4, 4), rand(-4, 4), rand(0.3, 0.6), rand(0.12, 0.22), 4.4, 1.8, 0.3, 6, 1.5);
    } else {
      // storm: a flickering spark at the heart, and two short arcs a frame between points picked afresh each time
      b.core.visible = Math.random() < 0.7;
      b.core.scale.setScalar(rand(0.2, 0.5) * born);
      for (let n = 0; n < 2; n++) {
        const t0 = rand(TAU),
          t1 = t0 + rand(1.5, 3.5),
          y0 = rand(-1.4, 1.4),
          y1 = rand(-1.4, 1.4);
        for (let i = 0; i <= 6; i++) {
          const k = i / 6,
            t = lerp(t0, t1, k),
            d = 1.5 + rand(-0.35, 0.35);
          fx.spark(p.x + Math.cos(t) * d, p.y + lerp(y0, y1, k) + rand(-0.3, 0.3), p.z + Math.sin(t) * d, 0, 0, 0, rand(0.06, 0.14), 0.2, r, g, bl, 0, 0);
        }
      }
    }
  }
  /** The detonation. Each bomb ends as a different event, not the same ball of light in another colour:
      siege  the plain big blast: a fireball, a ring along the ground, lumps of rock thrown out and dust left hanging
      well   nothing flies out. Everything falls in to a point, then two thin jets shoot up and down from it and slow cinders drift off
      sun    no fireball: it draws in, turns white and goes out in straight rays inside one flat ring, leaving embers
      storm  a bolt comes down out of the sky onto the spot, and it crackles
      swarm  if it hits before it opens, a small pop */
  burst(p: THREE.Vector3, floor: number, R: number = CFG.bombBlast, kind: BombKind = 'siege') {
    const fx = this.fx,
      big = R / CFG.bombBlast,
      [r, g, b] = BOMBS[kind].spark,
      ball = (out: THREE.Vector3) => {
        const a = rand(TAU),
          y = rand(-1, 1),
          h = Math.sqrt(1 - y * y);
        return out.set(Math.cos(a) * h, y, Math.sin(a) * h);
      };
    fx.light(p.x, p.y + 1, p.z, BOMBS[kind].light, kind === 'swarm' ? 300 : 620, kind === 'sun' ? 0.9 : 0.6);
    if (kind === 'well') {
      // first everything falls in, while the dark itself shrinks to a point (heavens.ts)...
      for (let i = 0; i < 70; i++) {
        const d = ball(_to),
          far = rand(0.4, 0.8) * R;
        fx.spark(p.x + d.x * far, p.y + d.y * far, p.z + d.z * far, -d.x * far * 3.2, -d.y * far * 3.2, -d.z * far * 3.2, 0.3, rand(0.12, 0.26), r, g, b, 0, 0);
      }
      // ...and a beat later what it swallowed comes back out as two thin jets, and the disc it was is let go as one flat ring
      const at = p.clone();
      this.due.push({
        t: 0.11,
        go: () => {
          fx.flash(at.x, at.y, at.z, 6 * big, 0.16, 2, 1.6, 2.8);
          fx.shock(at.x, at.y, at.z, R * 1.1, 0.4, r * 0.8, g * 0.8, b * 0.8);
          for (let i = 0; i < 70; i++) {
            const e = i % 2 ? 1 : -1,
              v = rand(25, 150);
            fx.spark(at.x + rand(-0.6, 0.6), at.y, at.z + rand(-0.6, 0.6), rand(-2.5, 2.5), e * v, rand(-2.5, 2.5), rand(0.35, 0.65), rand(0.14, 0.32), r + 0.6, g + 0.7, b * 0.8, 0, 1.2);
          }
          for (let i = 0; i < 30; i++) {
            // what is left: slow violet cinders, drifting outward and going out one by one
            const d = ball(_to),
              v = rand(3, 11);
            fx.spark(at.x + d.x * 2, at.y + d.y * 2, at.z + d.z * 2, d.x * v, d.y * v, d.z * v, rand(1, 2), rand(0.1, 0.2), r * 0.8, g * 0.6, b, -1.5, 0.8);
          }
        },
      });
      return;
    }
    if (kind === 'sun') {
      fx.flash(p.x, p.y, p.z, 8 * big, 0.25, 2.4, 2, 1.1);
      fx.shock(p.x, p.y, p.z, R * 1.2, 0.5, r * 0.6, g * 0.42, b * 0.24); // flat
      for (let n = 0; n < 12; n++) {
        const d = ball(_to);
        for (let i = 1; i <= 12; i++)
          fx.spark(p.x, p.y, p.z, d.x * i * 7 * big, d.y * i * 7 * big, d.z * i * 7 * big, 0.5, 0.24 - i * 0.012, r, g, b * (1 + i * 0.1), 0, 0.5);
      }
      for (let i = 0; i < 36; i++) {
        // what is left: embers that drift up and cool from gold to red
        const d = ball(_to),
          far = rand(1, 5) * big,
          v = rand(2, 9);
        fx.spark(p.x + d.x * far, p.y + d.y * far, p.z + d.z * far, d.x * v, d.y * v + 2, d.z * v, rand(1.2, 2.4), rand(0.12, 0.26), 4.2, rand(0.8, 2.2), 0.25, -2.5, 0.7);
      }
      return;
    }
    if (kind === 'storm') {
      fx.flash(p.x, p.y, p.z, 9 * big, 0.2, r, g, b);
      // the bolt: a crooked line from high above, drawn whole in one frame
      let x = p.x + rand(-14, 14),
        z = p.z + rand(-14, 14);
      const top = Math.min(p.y + 95, this.world.roof(p.x, p.z, p.y) - 1, this.world.lid > p.y ? this.world.lid : Infinity), // from the sky, or from whatever is overhead
        steps = 46;
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        if (i % 4 === 0) {
          x = lerp(x, p.x, 0.35) + rand(-3.5, 3.5) * (1 - k);
          z = lerp(z, p.z, 0.35) + rand(-3.5, 3.5) * (1 - k);
        }
        // each mote is drawn stretched along the way it moves, so sent downward they join up into one crooked stroke
        fx.spark(lerp(x, p.x, k * k), lerp(top, p.y, k), lerp(z, p.z, k * k), rand(-4, 4), -34, rand(-4, 4), rand(0.2, 0.36), 0.62, r + 1.5, g + 1, b + 1.5, 0, 0);
      }
      for (let i = 0; i < 4; i++) {
        const d = ball(_to),
          far = rand(0.2, 0.8) * R;
        fx.flash(p.x + d.x * far, p.y + d.y * far, p.z + d.z * far, rand(3, 6), rand(0.1, 0.3), r, g, b);
      }
      for (let i = 0; i < 80; i++) {
        const d = ball(_to),
          v = rand(30, 110) * big;
        fx.spark(p.x, p.y, p.z, d.x * v, d.y * v, d.z * v, rand(0.12, 0.3), rand(0.06, 0.14), r, g, b, 0, 7);
      }
      return;
    }
    if (kind === 'swarm') {
      fx.flash(p.x, p.y, p.z, 12 * big, 0.2, r, g, b);
      fx.shock(p.x, p.y, p.z, R * 0.8, 0.3, r, g, b, false);
      for (let i = 0; i < 50; i++) {
        const d = ball(_to),
          v = rand(14, 50) * big;
        fx.spark(p.x, p.y, p.z, d.x * v, d.y * v, d.z * v, rand(0.3, 0.6), rand(0.08, 0.18), r, g, b, 6, 2.6);
      }
      return;
    }
    fx.flash(p.x, p.y, p.z, 24 * big, 0.24, r, g, b);
    fx.flash(p.x, p.y, p.z, 13 * big, 0.34, 4.2, 3.2, 2);
    fx.shock(p.x, p.y, p.z, R * 1.5, 0.5, r * 0.7, g * 0.7, b * 0.7, false);
    fx.shock(p.x, p.y, p.z, R * 0.9, 0.34, r, g * 1.6, b * 2, false);
    if (p.y - floor < R) fx.shock(p.x, Math.max(floor + 0.6, p.y - 1), p.z, R * 1.8, 0.65, r * 0.6, g * 0.6, b * 0.6);
    for (let i = 0; i < 90; i++) {
      const d = ball(_to),
        v = rand(18, 74) * big,
        hot = clamp(rand(-0.4, 1), 0, 1);
      fx.spark(p.x, p.y, p.z, d.x * v, d.y * v, d.z * v, rand(0.3, 0.9), rand(0.1, 0.28), r + hot * 0.6, g + hot * 1.6, b + hot * 1.2, 8, 2.6);
    }
    for (let i = 0; i < 18; i++) {
      // the rock it was
      const d = ball(_to),
        v = rand(14, 44) * big;
      fx.shard(p.x, p.y, p.z, d.x * v, Math.abs(d.y) * v + 6, d.z * v, rand(1.2, 2.2), rand(0.4, 1), 0.2, 0.09, 0.06);
    }
    for (let i = 0; i < 22; i++)
      fx.puff(p.x, p.y, p.z, rand(-20, 20), rand(-8, 14), rand(-20, 20), rand(0.6, 1.5), rand(1.2, 3), 0.42, 0.3, 0.24);
  }
}
