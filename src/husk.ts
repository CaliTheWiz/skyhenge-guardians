/* SKYHENGE GUARDIANS / husk.ts
   What is left of the scorpion beside the lake: its claws, standing in the sand with their points together. Inside them the storm still blows.
   Whoever flies through is back in its den, with it alive. */
import * as THREE from 'three';
import { smooth } from './config';
import { LAKE } from './gorge';
import { GL_NOISE, TIME } from './textures';
import type { Gorge } from './gorge';
import type { Scorpion } from './scorpion';
import type { Strata } from './strata';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where, how big, and how far from the middle each claw stands. It is on the bank across from the waterfall, off the way to the line. */
const AT = { s: -322, a: -152, size: 1.45, half: 21 } as const;

export class Husk {
  /** The middle of the way through. */
  readonly mid = V();
  private readonly root = new THREE.Group();
  /** Which way that faces: toward the lake. */
  private readonly out = V();
  private readonly posts: { x: number; z: number; r: number; top: number }[] = [];
  private readonly veil = { value: 1 };
  private side = 0;

  constructor(
    private readonly g: Gorge,
    st: Strata,
    boss: Scorpion,
  ) {
    const p = g.place(AT.s, AT.a, 0, V()),
      c = { ...g.at(AT.s) },
      foot = c.y + g.rise(c, AT.s, AT.a, p.x, p.z),
      to = g.place(LAKE.s, 0, 0, V());
    this.out.subVectors(to, p).setY(0).normalize();
    const root = this.root,
      across = V(this.out.z, 0, -this.out.x);
    root.position.set(p.x, foot, p.z);
    root.rotation.y = Math.atan2(this.out.x, this.out.z);
    boss.husk().forEach((claw, i) => {
      const k = i ? -1 : 1,
        hold = new THREE.Group();
      hold.add(claw);
      claw.rotation.set(-Math.PI / 2, 0, 0);
      hold.position.set(k * AT.half, -2, 0);
      hold.rotation.set(0, 0, k * 0.2);
      hold.scale.setScalar(AT.size);
      root.add(hold);
      for (const [off, high] of [[3, 24], [6, 46]]) this.posts.push({ x: p.x + across.x * k * (AT.half + off), z: p.z + across.z * k * (AT.half + off), r: 7, top: foot + high });
    });
    this.mid.set(p.x, foot + 20, p.z);
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uK: this.veil },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 vP; uniform float uTime, uK; ${GL_NOISE}
          void main(){
            float r = length(vP * vec2(1., .94)), a = atan(vP.y, vP.x), t = uTime;
            // it turns, faster toward the middle, and is torn at the rim
            vec2 q = vec2(cos(a + 2.6 * r - t * .9), sin(a + 2.6 * r - t * .9)) * (r * 2.2);
            float n = vn(q * 1.6 + t * .2) * .6 + vn(q * 4.2 - t * .3) * .4,
              edge = smoothstep(1., .52, r + (n - .5) * .5);
            vec3 c = mix(vec3(.30, .125, .045), vec3(1.05, .60, .24), smoothstep(.25, .8, n)) + vec3(.9, .5, .16) * pow(max(0., n - .55), 2.) * 4.;
            gl_FragColor = vec4(c, edge * uK * (.72 + .28 * n));
          }`,
      }),
    );
    veil.scale.set(19, 23, 1);
    veil.position.y = 21;
    veil.renderOrder = 2;
    root.add(veil);
    const o = new THREE.Group();
    o.add(root);
    st.add(o, AT.s - 60, AT.s + 60);
    this.set(false);
  }
  set(on: boolean) {
    this.root.visible = on;
    this.side = 0;
    const { blocks } = this.g;
    for (const p of this.posts) {
      const i = blocks.indexOf(p);
      if (on && i < 0) blocks.push(p);
      else if (!on && i >= 0) blocks.splice(i, 1);
    }
  }
  /** Whether a ship has just gone through between them, either way. */
  through(p: THREE.Vector3) {
    if (!this.root.visible) return false;
    const x = p.x - this.mid.x,
      z = p.z - this.mid.z,
      to = x * this.out.x + z * this.out.z,
      off = Math.abs(x * this.out.z - z * this.out.x),
      was = this.side,
      lined = Math.abs(to) < 14 && off < 17 && p.y < this.mid.y + 24;
    this.side = lined ? Math.sign(to) || 1 : 0;
    this.veil.value = 1 - 0.7 * smooth(26, 8, p.distanceTo(this.mid)); // you can see out as you go in
    return lined && was !== 0 && was !== this.side;
  }
}
