/* SKYHENGE GUARDIANS / bound.ts
   The third act of the story before the first run.
     Bound   the Sky Dragon rises out of its volcano against the Void Titan, is caught in its chains and dragged down the shaft
   It is over the crater of the world itself, with the Dragon and the Titan of the game: dragon.ts moves the one, warden.ts the other. */
import * as THREE from 'three';
import { TAU, clamp, lerp, rand, seeded, smooth } from './config';
import { drive } from './dragon';
import { Jet } from './dragonfire';
import { glide } from './fall';
import { REGAL, patinaMaterial } from './patina';
import { PLATE } from './shackles';
import { GL_NOISE, TIME } from './textures';
import { GeoBatch, M, PropBatch } from './world';
import type { Key } from './fall';
import type { GameManager } from './main';
import type { Act } from './prelude';
import type { Prop } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** When each part of it begins, in seconds of the act. */
export const BOUND = {
  fire: 0.35,
  spent: 1.6,
  /** Each chain gets hold of it. */
  chains: [1.75, 2, 2.2, 2.45],
  /** They pull. */
  haul: 3.15,
  /** It goes through the crust at the bottom, and that shuts over it. */
  sunk: 4.26,
  end: 5,
};
/** The shaft down through the volcano, and how high over the crater it fights. */
const SHAFT = { x: 0, z: -17, r: 19, up: 31 },
  /** Pairs of links in a chain, and how long one is. */
  LINKS = 24,
  STEP = 6.6,
  /** How low the fire in it stands. */
  CRUST = -21;
/** From which side of the shaft each chain comes. */
const SIDES = [0.6, 2.3, 3.7, 5.4];

export class Bound implements Act {
  readonly long = BOUND.end;
  private readonly k = drive();
  private readonly jet: Jet;
  private readonly links: Prop[][];
  /** The mountain's own fire, crusted over, across the shaft. */
  private readonly crust: THREE.Mesh;
  private readonly hit = { value: -1 };
  /** Where the Titan is, over the rim, and what it has its eyes on. */
  private readonly foe = V(-168, 140, -84);
  private readonly to = { pos: V(SHAFT.x, 60, SHAFT.z) };
  private readonly keys: readonly Key[];
  private readonly tall: readonly Key[];

  constructor(private readonly game: GameManager) {
    const { scene } = game.world,
      b = new GeoBatch(seeded(191));
    this.jet = new Jet(scene);
    this.crust = new THREE.Mesh(
      new THREE.CircleGeometry(24, 40).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uTime: TIME, uHit: this.hit },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `
          ${GL_NOISE}
          uniform float uTime, uHit; // seconds since something went through it, or less than 0
          varying vec2 vP;
          void main(){
            float r = length(vP), t = uTime * .12, n = fbm(vP * .13 + t), hit = step(0., uHit);
            // plates of black crust over what is molten, broken up from the middle
            float w = abs(vn(vP * .34 + 3. * n + t) - .5), front = uHit * 46., open = hit * smoothstep(front, front - 9., r) * exp(-uHit * 1.1);
            float crack = smoothstep(.10 + open * .5, .0, w + (vn(vP * 1.7) - .5) * .06);
            float ring = hit * exp(-pow((r - front) * .28, 2.)) * exp(-uHit * 2.);
            float heat = crack * (.55 + .5 * n) + open * .7 + ring * 1.4 + .25 * smoothstep(.45, .8, n);
            vec3 c = mix(vec3(.02, .008, .012), vec3(.75, .07, .01), smoothstep(.05, .45, heat));
            c = mix(c, vec3(2.4, .75, .08), smoothstep(.4, .9, heat));
            c = mix(c, vec3(3.2, 2.2, .9), smoothstep(1., 1.9, heat));
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    );
    this.crust.position.set(SHAFT.x, CRUST, SHAFT.z);
    this.crust.visible = false;
    scene.add(this.crust);
    b.patina = true;
    // one link of iron and one of gold, as on the seals
    for (const k of [0, 1]) b.add(new THREE.TorusGeometry(1.3, 0.46, 6, 10).scale(1, 1.6, 1).rotateX(Math.PI / 2), M(0, 0, (k - 0.5) * STEP * 0.5, 0, 0, (k * Math.PI) / 2), k ? 0xffffff : PLATE, k ? { gold: 1 } : { rough: 0.05 });
    const batch = new PropBatch(scene, b.build(), patinaMaterial('obsidian', { metalness: 0.5, envMapIntensity: 2.2 }, REGAL, null, 'prop'), LINKS * SIDES.length, {});
    this.links = SIDES.map(() =>
      Array.from({ length: LINKS }, () => {
        const p = batch.add(scene);
        p.visible = false;
        return p;
      }),
    );
    const over = V(SHAFT.x, SHAFT.up, SHAFT.z),
      down = V(SHAFT.x, -120, SHAFT.z);
    this.keys = [
      [0, V(40, 30, 42), V(-12, 46, -8), 64],
      [1.6, V(35, 37, 35), V(-12, 52, -8), 62],
      [3.1, V(29, 34, 25), over.clone().add(V(-6, 6, -2)), 62],
      [3.7, V(19, 54, 14), V(0, 8, -17), 66],
      [4.3, V(5, 36, -11), down, 74],
      [5, V(1.5, -6, -15.5), down, 86],
    ];
    this.tall = this.keys.map((k, i) => [k[0], [V(66, 26, 26), V(60, 34, 20), V(45, 33, 14)][i] ?? k[1], [V(4, 48, -11), V(2, 52, -12), over.clone().add(V(-2, 6, 0))][i] ?? k[2], k[3] + 14]);
  }
  show(on: boolean) {
    const { game } = this,
      { world, tunnel, warden, keeper } = game;
    tunnel.abroad(on);
    world.calm(on);
    if (on) world.dome.visible = true;
    keeper.body.show(on);
    this.crust.visible = on;
    if (on) {
      keeper.body.bind(false);
      keeper.body.jump();
      return;
    }
    this.jet.clear();
    for (const c of this.links) for (const p of c) p.visible = false;
    warden.reset();
    world.setEclipse((game.eclipse = game.eclipseTo = 0));
  }
  run(t: number, dt: number, game: GameManager) {
    const { fx, audio, world, warden, keeper, rig } = game,
      { body } = keeper,
      { k } = this,
      B = BOUND,
      past = (at: number) => t >= at && t - dt < at && dt > 0,
      caught = t > B.chains[1],
      jerk = B.chains.reduce((q, at) => q + (t > at ? Math.exp(-(t - at) * 5) : 0), 0),
      strain = smooth(B.chains[3], B.haul - 0.1, t),
      gone = Math.max(0, t - B.haul),
      fell = 62 * gone * gone;
    game.eclipse = game.eclipseTo = 1;
    world.setEclipse(1);
    world.haze *= 0.7;

    /* the Titan, over the rim */
    warden.loom(dt, _a.copy(this.foe).setY(this.foe.y + 3 * Math.sin(t)), 5, 1, t < 1 ? 'open' : t < B.haul - 0.12 ? 'raise' : 'slam', this.to, 0.5);

    /* the Dragon */
    if (caught && !body.shackles.collared) body.bind(true);
    const rise = 1 - Math.exp(-t * 3.2),
      wild = caught ? 1 - 0.55 * strain : 0;
    k.at.set(SHAFT.x + 3 * Math.sin(t * 1.7) + wild * 2.4 * Math.sin(t * 23), SHAFT.up - 26 * (1 - rise) + 1.6 * Math.sin(t * 5) - 5 * strain - fell + jerk * 1.6 * Math.sin(t * 37), SHAFT.z + 4 - 4 * strain + wild * 1.6 * Math.sin(t * 19));
    _b.subVectors(this.foe, k.at);
    // turned to the Titan, a little to one side so that its head and wings are seen, and in the end on its back
    _e.set(-0.5 - 0.5 * jerk - 0.75 * smooth(0, 0.5, gone), Math.atan2(_b.x, _b.z) + 0.45 + 0.4 * jerk * Math.sin(t * 17), wild * 0.4 * Math.sin(t * 13) + 0.3 * smooth(0, 0.6, gone), 'YXZ');
    k.turn.setFromEuler(_e);
    k.v.set(0, gone ? -124 * gone : 20 * (1 - rise), 0);
    k.eye.copy(this.foe).setY(this.foe.y + 40);
    k.look.subVectors(k.eye, body.mouth).normalize();
    k.lookRate = 7;
    k.hover = 1;
    k.effort = 1 - 0.5 * smooth(0, 0.3, gone);
    k.spread = 1 - 0.75 * smooth(0, 0.5, gone);
    k.raise = 0.9 * smooth(0, 0.4, gone);
    k.arch = 0.3;
    k.heft = 1;
    k.pull = -0.3 * +this.jet.live;
    k.gape = t < B.spent + 0.1 ? smooth(0, 0.3, t) : clamp(jerk + 0.4 * strain, 0, 1);
    k.heat = t < B.spent ? 1.4 * smooth(0, B.fire, t) : 0;
    k.limp = caught ? 0.35 : 0;
    k.legs = 'hang';
    k.free = !caught;
    body.update(dt, k);

    /* its fire */
    if (past(0.02)) {
      audio.cry();
      audio.wingbeat();
    }
    if (past(B.fire)) {
      audio.breath(B.spent - B.fire);
      this.jet.start(body.face, 260, 250, 0.17, false);
      rig.shake(0.4);
    }
    if (past(B.fire + 0.75)) fx.flash(this.foe.x, this.foe.y + 6, this.foe.z, 80, 0.7, 2.6, 1.1, 0.3);
    if (past(B.spent)) this.jet.stop();
    this.jet.update(dt, body.mouth, body.face);
    if (this.jet.live && dt) {
      const m = body.mouth,
        f = body.face;
      for (let i = 0; i < 3; i++) fx.spark(m.x, m.y, m.z, f.x * rand(60, 120) + rand(-14, 14), f.y * rand(60, 120) + rand(-14, 14), f.z * rand(60, 120) + rand(-14, 14), rand(0.4, 0.9), rand(0.15, 0.4), 3.4, 1.8, 0.5, -7, 0.5);
      rig.hold(0.24);
    }

    /* the chains: out of the shaft, round it, and taut */
    B.chains.forEach((at, i) => {
      const reach = clamp((t - at + 0.3) / 0.3, 0, 1),
        a = SIDES[i],
        end = body.shackles.at(i);
      _a.set(SHAFT.x + Math.cos(a) * SHAFT.r, Math.min(-6, -6 - fell * 0.9), SHAFT.z + Math.sin(a) * SHAFT.r);
      if (caught) _b.copy(end);
      else _b.copy(k.at).add(_c.set(Math.sin(i * 2) * 3, -3, Math.cos(i * 2) * 3));
      const far = _a.distanceTo(_b),
        many = Math.min(LINKS, Math.ceil(far / STEP)),
        loose = Math.exp(-Math.max(0, t - at) * 4) * +(reach >= 1);
      _d.subVectors(_b, _a).normalize();
      this.links[i].forEach((p, n) => {
        const u = (n + 0.5) / many;
        p.visible = u < reach && u < 1;
        if (!p.visible) return;
        p.position.lerpVectors(_a, _b, u);
        // it comes like a whip, and then it sings
        const wave = Math.sin(u * 9 - t * 26 + i) * (4 * (1 - reach) + 2.2 * loose) * Math.sin(u * Math.PI);
        p.position.x += wave * Math.sin(a);
        p.position.z -= wave * Math.cos(a);
        p.position.y -= 3 * loose * Math.sin(u * Math.PI);
        p.quaternion.setFromUnitVectors(Z, _d);
      });
      if (!past(at)) return;
      audio.shackle(i);
      rig.shake(0.42 + i * 0.08);
      rig.punch(2);
      const p = body.shackles.at(i);
      fx.flash(k.at.x, k.at.y, k.at.z, 34, 0.25, 1.1, 0.5, 2.6);
      for (let q = 0; q < 22; q++) fx.spark((caught ? p : k.at).x, (caught ? p : k.at).y, (caught ? p : k.at).z, rand(-26, 26), rand(-20, 26), rand(-26, 26), rand(0.4, 0.9), rand(0.15, 0.4), 1.3, 0.6, 3, -8, 0.8);
    });
    if (past(B.haul - 0.55)) audio.strain();
    if (past(B.haul)) {
      audio.haul(B.end - B.haul);
      rig.shake(0.8);
      fx.shock(SHAFT.x, 6, SHAFT.z, 60, 0.9, 0.9, 0.45, 2.4);
    }
    this.hit.value = t - B.sunk;
    if (past(B.sunk)) {
      audio.quake(1);
      rig.shake(1);
      fx.flash(SHAFT.x, CRUST + 4, SHAFT.z, 42, 0.5, 2.4, 0.9, 0.2);
      for (let i = 0; i < 90; i++) {
        const a = rand(TAU),
          v = rand(4, 22);
        fx.spark(SHAFT.x + Math.cos(a) * 7, CRUST + 1, SHAFT.z + Math.sin(a) * 7, Math.cos(a) * v, rand(18, 74), Math.sin(a) * v, rand(0.6, 1.3), rand(0.25, 0.8), 3.4, 1.4, 0.3, -46, 0.3);
      }
    }
    // the rock breaks away round it, and what is at the bottom lights the way down
    if (gone && dt) {
      rig.hold(0.3 + 0.4 * smooth(0, 1.2, gone));
      for (let i = 0; i < 3; i++) {
        const a = rand(TAU);
        fx.puff(SHAFT.x + Math.cos(a) * SHAFT.r, rand(CRUST, 4), SHAFT.z + Math.sin(a) * SHAFT.r, rand(-3, 3), rand(4, 16), rand(-3, 3), rand(0.6, 1.2), rand(2, 5), 0.5, 0.3, 0.4);
        fx.spark(SHAFT.x + Math.cos(a) * rand(4, 17), CRUST, SHAFT.z + Math.sin(a) * rand(4, 17), rand(-4, 4), rand(60, 130), rand(-4, 4), rand(0.6, 1.2), rand(0.2, 0.5), 3.2, 1.2, 0.3, -20, 0.3);
      }
    }
  }
  lens(t: number, eye: THREE.Vector3, look: THREE.Vector3, wide: number) {
    const tall = smooth(1.1, 0.6, wide);
    let fov = glide(this.keys, t, eye, look);
    if (tall) {
      fov = lerp(fov, glide(this.tall, t, _a, _b), tall);
      eye.lerp(_a, tall);
      look.lerp(_b, tall);
    }
    return { left: 1, fov };
  }
}
const _a = V(),
  _b = V(),
  _c = V(),
  _d = V(),
  Z = V(0, 0, 1),
  _e = new THREE.Euler();
