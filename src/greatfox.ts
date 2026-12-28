/* SKYHENGE GUARDIANS / greatfox.ts
   What the Ninetail's bomb calls down: the fox itself, as big as a house and made of light. It leaps out of a hole in the sky,
   lands on what the bomb is holding, jaws first, and goes to pieces. */
import * as THREE from 'three';
import { clamp, damp, smooth } from './config';
import { fox, foxAct, foxMats } from './fox';
import { ghost } from './foxfire';
import type { Fox, FoxAct } from './fox';
import type { Ghost } from './foxfire';

const NOSE = 3.1, // how far its jaws are in front of its middle, before it is made big
  LEAP = 0.74, // seconds from the hole to the bite
  GONE = 0.5,
  _d = new THREE.Vector3(),
  _o = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 1, 0),
  _m = new THREE.Matrix4();
export class GreatFox {
  readonly root = new THREE.Group();
  private readonly fox: Fox;
  private readonly act: FoxAct = foxAct();
  private readonly look: Ghost;
  private cracks: THREE.MeshBasicMaterial | null = null;
  private readonly from = new THREE.Vector3();
  private readonly over = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly along = new THREE.Vector3();
  private t = 9;
  private wait = 0;
  private big = 1;
  private came = false;
  private clock = 0;
  /** It comes out of the sky here, facing that way. */
  onCome: (at: THREE.Vector3, facing: THREE.Vector3, big: number) => void = () => {};
  constructor(scene: THREE.Scene) {
    this.fox = fox(foxMats());
    this.look = ghost([0.3, 0.1, 0.75], [1.7, 1, 2.3]);
    this.look.uniforms.uBody.value = 0.72;
    this.look.depthWrite = true; // or its far side would show through its near one
    this.fox.hull.group.traverse(o => {
      if (o instanceof THREE.Mesh) {
        if (o.material instanceof THREE.MeshBasicMaterial) {
          o.material.transparent = true; // the light in its cracks
          this.cracks = o.material;
        } else if (!(o.material instanceof THREE.ShaderMaterial)) o.material = this.look;
        o.castShadow = o.receiveShadow = false;
      }
    });
    for (const p of this.fox.hull.pods) p.grp.visible = false;
    this.fox.cast();
    this.fox.hull.group.visible = true;
    this.root.add(this.fox.hull.group);
    this.root.visible = false;
    scene.add(this.root);
  }
  /** It is to bite at `p` in `secs` seconds, coming across the view of someone at `eye`. */
  call(p: THREE.Vector3, eye: THREE.Vector3, secs: number, big: number) {
    _d.copy(p).sub(eye).setY(0).normalize();
    const side = Math.random() < 0.5 ? -1 : 1;
    this.from.set(-_d.z, 0, _d.x).multiplyScalar(side * 12 * big).addScaledVector(_d, -2 * big).add(p);
    this.from.y += 2.6 * big;
    this.over.copy(this.from).lerp(p, 0.45);
    this.over.y = p.y + 5.4 * big;
    this.to.copy(p);
    this.big = big;
    this.wait = Math.max(0, secs - LEAP);
    this.t = 0;
    this.came = false;
    return Math.atan2(p.x - this.from.x, p.z - this.from.z); // which way it will be going, for its jaws
  }
  clear() {
    this.t = 9;
    this.root.visible = false;
  }
  update(dt: number) {
    if (this.t > 8) return;
    this.t += dt;
    this.clock += dt;
    const { act: a, root } = this,
      t = this.t - this.wait;
    root.visible = t > 0 && t < LEAP + GONE;
    if (t >= LEAP + GONE) this.t = 9;
    if (!root.visible) return;
    const at = (u: number, out: THREE.Vector3) => out.copy(this.from).multiplyScalar((1 - u) ** 2).addScaledVector(this.over, 2 * u * (1 - u)).addScaledVector(this.to, u * u),
      u = clamp(t / LEAP, 0, 1) ** 1.25,
      after = clamp((t - LEAP) / GONE, 0, 1);
    at(u, _o);
    if (!after) this.along.copy(at(Math.min(1, u + 0.02), _d)).sub(at(u - 0.02, root.position)).normalize();
    if (!this.came) {
      this.came = true;
      this.onCome(this.from, this.along, this.big);
    }
    // its nose is on the line, and the rest of it behind. After the bite it goes on through, and falls apart
    root.position.copy(_o).addScaledVector(this.along, -NOSE * this.big + after * 9 * this.big);
    root.quaternion.setFromRotationMatrix(_m.lookAt(_d.set(0, 0, 0), this.along, _up));
    root.scale.setScalar(this.big * (0.55 + 0.45 * smooth(0, 0.16, t)));
    a.air = 1;
    a.long = 1 - smooth(LEAP * 0.6, LEAP, t);
    a.climb = clamp(this.along.y, -0.3, 0.3);
    a.ears = 1;
    a.lookY = -0.2;
    a.tail = t < LEAP * 0.7 ? 'stream' : 'flare';
    a.loose = 0.5;
    a.burst = after ? 1.6 : 0.4;
    a.storm = damp(a.storm, after > 0.3 ? 0.35 : 0, 6, dt);
    if (after === 0) a.storm = 0;
    this.look.uniforms.uShow.value = smooth(0, 0.08, t) * (1 - after ** 1.4);
    if (this.cracks) this.cracks.opacity = this.look.uniforms.uShow.value;
    this.look.uniforms.uTear.value = after;
    this.fox.act(dt, this.clock, a);
  }
}
