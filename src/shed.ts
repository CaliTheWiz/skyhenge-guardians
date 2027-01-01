/* SKYHENGE GUARDIANS / shed.ts
   Leaves that come off a tree as a ship goes through its crown: they are thrown along with it, lose their speed, and rock down to the ground. The graphics card moves them, so
   each is only told once where it started and when. */
import * as THREE from 'three';
import { GL_LIGHT } from './soil';
import { TIME } from './textures';
import { TOUCH_DEVICE } from './touch';
import { rand } from './config';
import type { V3 } from './orbs';

const MANY = TOUCH_DEVICE ? 220 : 340;

export class Shed {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4).fill(-99), 4);
  private readonly go = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
  private readonly hue = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4);
  private next = 0;
  private until = -1;
  constructor(light: Record<string, THREE.IUniform>) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0.5, 0, 0.16, 0, 0, 0, 0, 1, 0, -0.5, 0, 0.16], 3)); // folded along its rib
    g.setIndex([0, 1, 2, 2, 1, 3, 0, 2, 4, 4, 2, 3]);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aGo', this.go);
    g.setAttribute('aHue', this.hue);
    g.instanceCount = MANY;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: light,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aGo, aHue; varying vec3 vP, vN, vW, vC; varying vec2 vL; uniform vec3 uHome; uniform float uTime;
          vec3 spin(vec3 v, vec3 a, float t){ return v * cos(t) + cross(a, v) * sin(t) + a * dot(a, v) * (1. - cos(t)); }
          void main(){
            float age = uTime - aFrom.w, own = fract(aHue.w), size = floor(aHue.w) * .01; vec3 up = normalize(aFrom.xyz), x = normalize(cross(up, vec3(.3, .2, .9))), y = cross(up, x);
            float slow = 1. - exp(-2.1 * age), rock = age * (2. + 1.5 * own) + own * 40.;
            vec3 at = aFrom.xyz + aGo.xyz * slow / 2.1 - up * (2.6 + 1.8 * own) * max(0., age - slow / 2.1) + (x * sin(rock) + y * cos(rock * .8)) * 1.3 * slow;
            vec3 a = normalize(vec3(sin(own * 50.), cos(own * 70.), sin(own * 90.) + .2)); float turn = own * 20. + age * (2. + 3. * own) + 7. * (1. - exp(-1.5 * age));
            vec3 p = spin(position, a, turn) * size * smoothstep(aGo.w, aGo.w - .7, age) * smoothstep(0., .08, age) * smoothstep(3., 15., length(at + uHome - cameraPosition)); vN = spin(normalize(vec3(position.x * -.6, 0., 1.)), a, turn);
            vP = at + p; vL = position.xy; vC = aHue.rgb; vW = vP + uHome; gl_Position = age < 0. || age > aGo.w ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vP, vN, vW, vC; varying vec2 vL; ${GL_LIGHT}
          void main(){
            vec3 n = normalize(vN), d = normalize(vW - cameraPosition); if (dot(n, d) > 0.) n = -n; float s = dot(normalize(vP), uSun);
            vec3 c = vC * (1. - .35 * smoothstep(.06, .0, abs(vL.x))) * (1. + .3 * vL.y), o = c * 1.35 * lamp(vP, n, 0.) + c * vec3(2.1, 1.6, .7) * (pow(max(dot(d, uSun), 0.), 3.) + .15) * smoothstep(-.1, .25, s);
            gl_FragColor = vec4(aired(o, vW, 0.), 1.); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** One leaf, from a point of the world's own. */
  let(x: number, y: number, z: number, vx: number, vy: number, vz: number, [r, g, b]: V3) {
    const i = this.next++ % MANY,
      life = rand(2.4, 4.4);
    this.from.setXYZW(i, x, y, z, TIME.value);
    this.go.setXYZW(i, vx, vy, vz, life);
    this.hue.setXYZW(i, r, g, b, Math.floor(rand(45, 100)) + rand(0.02, 0.98));
    this.from.needsUpdate = this.go.needsUpdate = this.hue.needsUpdate = true;
    this.until = TIME.value + life;
    this.mesh.visible = true;
  }
  update() {
    if (this.mesh.visible && TIME.value > this.until) this.mesh.visible = false;
  }
}
