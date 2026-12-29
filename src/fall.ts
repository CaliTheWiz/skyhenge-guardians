/* SKYHENGE GUARDIANS / fall.ts
   The second act of the story before the first run: how the void takes the home of the guardians.
     Fall   the last ring goes dark, and every other one already has; the Void Titan comes up before the sun; its crystals seal them, one by one
   It is told in the world itself, with the rings, the seals and the Titan of the game, so that everything here is found again later as it was
   left. The rings are the home's (home.ts), what holds them is in seals.ts. */
import * as THREE from 'three';
import { TAU, clamp, hash2, lerp, rand, smooth } from './config';
import { SUN } from './textures';
import { gem, gemMaterial } from './titan';
import type { GameManager } from './main';
import type { Act } from './prelude';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** When each part of it begins, in seconds of the act. */
export const FALL = {
  /** The last ring's own light is out. */
  dark: 1.5,
  /** The Titan starts to rise, the sun is behind it, and it lifts its hands. */
  rise: 2.9,
  black: 5.1,
  lift: 4.9,
  /** The first crystal lands, and the last, on the ring that fell last. */
  slam: 6.3,
  last: 8.35,
  end: 9.1,
};
/** The order they are sealed in, from left to right the way they stand, and last the one that the void came through. */
const ORDER = [2, 5, 4, 6, 3, 1];
/** When the crystal for a ring lands: ever sooner after the one before. */
const lands = (i: number) => (i === ORDER.length - 1 ? FALL.last : FALL.slam + 1.45 * (1 - (1 - i / 5) ** 1.7));
/** Seconds that one takes to come down, and how far that is in the time. */
const DROP = 0.42,
  HEIGHT = 460;
/** How far off the Titan stands before the sun, and how many times its size. */
const OFF = 520,
  SIZE = 7.2;

/** A lens's way: where it is and what it looks at, at a time. It goes through all of them without stopping. */
export type Key = readonly [t: number, eye: THREE.Vector3, look: THREE.Vector3, fov: number];
export const glide = (keys: readonly Key[], t: number, eye: THREE.Vector3, look: THREE.Vector3) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const at = (n: number) => keys[clamp(n, 0, keys.length - 1)],
    [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)],
    long = b[0] - a[0],
    u = clamp((t - a[0]) / long, 0, 1),
    u2 = u * u,
    u3 = u2 * u,
    through = (o: number, x: number, y: number, r: number) =>
      (2 * u3 - 3 * u2 + 1) * x + (u3 - 2 * u2 + u) * long * (a === p || x === y || x === o ? 0 : (y - o) / (b[0] - p[0])) + (3 * u2 - 2 * u3) * y + (u3 - u2) * long * (b === q || x === y || y === r ? 0 : (r - x) / (q[0] - a[0]));
  for (const [k, out] of [[1, eye], [2, look]] as const) out.set(...(['x', 'y', 'z'] as const).map(c => through(p[k][c], a[k][c], b[k][c], q[k][c])) as [number, number, number]);
  return through(p[3], a[3], b[3], q[3]);
};

export class Fall implements Act {
  readonly long = FALL.end;
  private readonly spears: THREE.InstancedMesh;
  private readonly trails: THREE.InstancedMesh;
  /** The lens's way, on a wide screen and on a tall one. */
  private readonly wide: readonly Key[];
  private readonly tall: readonly Key[];
  /** Where the Titan stands before the sun. */
  private readonly stand: THREE.Vector3;
  private readonly to = { pos: V() };

  constructor(private readonly game: GameManager) {
    const { scene } = game.world,
      last = game.home.tale(1, 1, 1),
      n = V(last.nx, 0, last.nz),
      before = (out: number, up = 0, side = 0) => last.at.clone().addScaledVector(n, out).add(V(n.z * side, up, -n.x * side)),
      far = V(34, 118, 348),
      sun = (e: THREE.Vector3, up = 0) => e.clone().addScaledVector(SUN, 400).add(V(0, up, 0));
    this.stand = far.clone().addScaledVector(SUN, OFF);
    const near = before(9),
      yank = before(52, 7, -5);
    this.wide = [
      [0, near, before(0), 58],
      [0.95, yank, before(0, 0), 60],
      [2.9, V(62, 104, 318), V(20, 66, -80), 58],
      [4.9, far, sun(far, -52).lerp(V(0, 60, -100), 0.4), 52],
      [6.2, V(24, 124, 340), sun(far, -34).lerp(V(0, 60, -100), 0.42), 58],
      [7.5, V(96, 92, 190), V(70, 66, -120), 58],
      [8.3, before(47, -7, 7), before(0, 3), 62],
      [9.1, before(40, -8, 8), before(0, 3), 60],
    ];
    this.tall = [
      [0, near, before(0), 74],
      [0.95, before(66, 9, -5), before(0, 0), 74],
      [2.7, V(96, 128, 380), V(30, 70, -100), 72],
      [4.6, far, sun(far, -40), 66],
      [6.2, V(24, 124, 356), sun(far, -70).lerp(V(-60, 60, -100), 0.3), 72],
      [7.4, V(80, 100, 250), V(30, 90, -150), 76],
      [8.3, before(58, -6, 6), before(0, 5), 78],
      [9.1, before(50, -8, 7), before(0, 5), 76],
    ];
    const spear = gem(1, 6, 57, 0),
      box = spear.computeBoundingBox() ?? spear.boundingBox!;
    spear.translate(0, -box.min.y, 0).scale(1, 5 / (box.max.y - box.min.y), 1).rotateX(Math.PI); // its point down, at the middle of the ring
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.spears = new THREE.InstancedMesh(spear, gemMaterial(), ORDER.length);
    this.trails = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.62, 0.02, 1, 10, 1, true).translate(0, 0.5, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying float vUp; void main(){ vUp = position.y; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying float vUp; void main(){ float k = (1. - vUp) * (1. - vUp); gl_FragColor = vec4(vec3(.75, .35, 2.4) * k * .8, 1.); }',
      }),
      ORDER.length,
    );
    for (const m of [this.spears, this.trails]) {
      m.frustumCulled = false;
      m.visible = false;
      for (let i = 0; i < ORDER.length; i++) {
        m.setMatrixAt(i, none);
        if (m === this.spears) m.setColorAt(i, new THREE.Color(0.75, 0.42, 1.9));
      }
      scene.add(m);
    }
  }
  show(on: boolean) {
    const { game } = this,
      { world, tunnel, warden, home } = game;
    tunnel.abroad(on);
    world.calm(on);
    this.spears.visible = this.trails.visible = on;
    if (on) {
      world.dome.visible = true;
      world.setEclipse(0);
    } else {
      warden.reset();
      for (let i = 1; i < 7; i++) home.tale(i, 1, 1, 0);
      world.setEclipse((game.eclipse = game.eclipseTo = 0));
    }
  }
  run(t: number, dt: number, game: GameManager) {
    const { fx, audio, world, warden, home, rig } = game,
      past = (at: number) => t >= at && t - dt < at && dt > 0;
    // it is night the moment the sun is gone
    game.eclipse = game.eclipseTo = smooth(FALL.rise + 0.9, FALL.black, t);
    world.setEclipse(game.eclipse);
    world.haze *= 0.62; // the whole of it is to be seen at once
    ORDER.forEach((ring, i) => {
      const own = i === ORDER.length - 1,
        at = lands(i),
        soak = own ? smooth(-0.2, FALL.dark, t) : 1,
        held = clamp((t - at) / 0.3, 0, 1),
        d = home.tale(ring, soak, 1 - (1 - held) ** 2, own && t < 0.9 ? 1 - 0.75 * smooth(0, 0.9, t) * (0.7 + 0.3 * Math.sin(t * 41)) : undefined);
      // what has them stirs in them
      if (dt && t < at && Math.random() < dt * 0.9) home.jolt(ring, rand(0.2, 0.5));
      this.drop(i, d, at, t);
      if (past(at)) {
        const near = own ? 1 : 0.5;
        home.jolt(ring, 1);
        rig.shake(own ? 1 : 0.34);
        fx.flash(d.at.x, d.at.y, d.at.z, 90 * d.size, 0.4, 1.1, 0.6, 2.8);
        fx.shock(d.at.x + d.nx * 4, d.at.y, d.at.z + d.nz * 4, 70 * d.size, 0.8, 0.8, 0.4, 2.2, false);
        fx.shock(d.at.x, d.at.y - 14 * d.size, d.at.z, 110 * d.size, 1.1, 0.6, 0.3, 1.8);
        for (let q = 0; q < 26; q++) {
          const a = rand(TAU),
            r = rand(4, 24) * d.size,
            out = rand(8, 34);
          fx.shard(d.at.x + d.nz * Math.cos(a) * r, d.at.y + Math.sin(a) * r, d.at.z - d.nx * Math.cos(a) * r, d.nx * out + rand(-14, 14), rand(4, 26), d.nz * out + rand(-14, 14), rand(0.8, 1.6), rand(0.6, 1.9) * d.size * (0.6 + near), 0.36, 0.2, 1.1);
        }
        audio.clampOn(own ? 1 : 0.55, clamp((i - 2) * 0.3, -0.8, 0.8));
      }
    });
    if (past(0.02)) audio.dying(FALL.dark);
    if (past(FALL.rise)) audio.horn(FALL.slam - FALL.rise);
    // it comes up from behind the edge of the world, and takes the sun away
    if (t > FALL.rise) {
      const up = smooth(FALL.rise, FALL.black + 0.2, t),
        calls = t > FALL.lift,
        falls = t > FALL.slam - 0.3;
      _at.copy(this.stand).add(_v.set(-150 * (1 - up) ** 2 + 6 * Math.sin(t * 0.7), -430 * (1 - up) ** 1.6 - 34, 0));
      this.to.pos.copy(this.eye).setY(_at.y - 90);
      warden.loom(dt, _at, SIZE, 1, falls ? 'slam' : calls ? 'raise' : 'open', this.to, 0.3);
      rig.hold(0.13 + 0.16 * up * smooth(FALL.slam + 1, FALL.black, t));
    }
  }
  private readonly eye = V();
  /** A crystal on its way down to a ring, and the light behind it. It goes to pieces as it lands, and those are what close on the ring. */
  private drop(i: number, d: { at: THREE.Vector3; size: number; nx: number; nz: number }, at: number, t: number) {
    const k = (t - at + DROP) / DROP,
      on = k > 0 && k < 1.12,
      s = d.size * 13 * smooth(1.12, 1, k),
      up = HEIGHT * Math.max(0, 1 - k * k),
      lean = (hash2(i, 7) - 0.5) * 0.5;
    _q.setFromAxisAngle(_v.set(-d.nz, 0, d.nx).normalize(), lean);
    _v.set(0, 1, 0).applyQuaternion(_q);
    _at.copy(d.at).addScaledVector(_v, up);
    this.spears.setMatrixAt(i, _m.compose(_at, _q, _s.setScalar(on ? s : 0)));
    const tail = Math.min(HEIGHT * 0.8, up * 0.9 + 60);
    this.trails.setMatrixAt(i, _m.compose(_at, _q, _s.set(on ? s * 1.3 : 0, on ? tail : 0, on ? s * 1.3 : 0)));
    this.spears.instanceMatrix.needsUpdate = this.trails.instanceMatrix.needsUpdate = true;
  }
  lens(t: number, eye: THREE.Vector3, look: THREE.Vector3, wide: number) {
    const tall = smooth(1.1, 0.6, wide),
      fov = glide(this.wide, t, eye, look);
    let deg = fov;
    if (tall) {
      deg = lerp(fov, glide(this.tall, t, _e, _l), tall);
      eye.lerp(_e, tall);
      look.lerp(_l, tall);
    }
    eye.x += 0.5 * Math.sin(t * 1.3);
    eye.y += 0.35 * Math.sin(t * 1.9 + 1);
    this.eye.copy(eye);
    return { left: 1, fov: deg };
  }
}
const _v = V(),
  _s = V(),
  _at = V(),
  _e = V(),
  _l = V(),
  _q = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
