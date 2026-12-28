/* SKYHENGE GUARDIANS / crack.ts
   A hole broken in the sky, with another place behind it. It is a flat pane that is drawn as if you looked in through it: what
   lies behind shifts as you move, so it reads as a window and not as a picture hung in the air. */
import * as THREE from 'three';
import { TAU, clamp, seeded, smooth } from './config';
import { GL_NOISE, TIME } from './textures';
import { beam } from './shard';
import { GeoBatch } from './world';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
  Z = V(0, 0, 1),
  HUES = [new THREE.Color(0.9, 0.86, 1), new THREE.Color(0.06, 0.55, 0.85), new THREE.Color(0.85, 0.1, 0.6)],
  BITS = 30;

/** The red wood at night, seen from the hole: `u` is where you look through it and `d` the way you look. */
const WOOD = /* glsl */ `
  vec3 wood(vec2 u, vec3 d) {
    vec2 far = u + d.xy * 2.2, mid = u + d.xy * 1.1, near = u + d.xy * .45;
    vec3 c = mix(vec3(.13, .06, .24), vec3(.012, .016, .08), smoothstep(-.5, .9, far.y));
    vec2 m = far - vec2(.2, .3);
    float r = length(m);
    c += vec3(.5, .26, .36) * exp(-r * 3.2) * .8;
    float cut = min(abs(m.x * .8 + m.y * .6 - .03), min(abs(m.x * -.5 + m.y * .85 + .05), abs(m.x * .98 - m.y * .2 + .09)));
    c = mix(c, mix(vec3(.3, .3, .8), vec3(1., .82, .62) * (.8 + .3 * fbm(m * 9.)), smoothstep(.006, .016, cut)), smoothstep(.3, .29, r));
    vec2 s = far * 24., k = floor(s);
    c += vec3(1., 1., 1.4) * step(.9, h21(k)) * step(.33, r) * smoothstep(.16, .0, length(fract(s) - .5));
    // two rows of trees, the far one only a shape
    for (int j = 0; j < 2; j++) {
      vec2 q = j == 0 ? mid * 1.7 + vec2(3.3, .2) : near;
      float hill = -.42 + .1 * sin(q.x * 3. + 1.) + .05 * fbm(q * 6.), cell = .21, id = floor(q.x / cell);
      for (int n = -1; n <= 1; n++) {
        float w = id + float(n), x = (w + .5 + .5 * (h21(vec2(w, 3.)) - .5)) * cell, top = hill + .3 + .28 * h21(vec2(w, 9.));
        float lean = (q.y - hill) * .12 * (h21(vec2(w, 5.)) - .5);
        if (abs(q.x - x - lean) < .012 && q.y < top) c = j == 0 ? vec3(.12, .08, .2) : vec3(.24, .2, .3);
        vec2 o = (q - vec2(x + lean, top)) * vec2(1., 1.3);
        if (length(o) + .13 * fbm(q * 26.) < .15 + .04 * h21(vec2(w, 7.))) c = j == 0 ? vec3(.22, .05, .1) : mix(vec3(.2, .03, .05), vec3(.85, .24, .07), pow(fbm(q * 15. + w), 1.5));
      }
      if (q.y < hill) c = j == 0 ? vec3(.05, .045, .13) : mix(vec3(.05, .07, .12), vec3(.2, .13, .12), fbm(q * 9.));
    }
    return c;
  }`;

export class Crack {
  readonly group = new THREE.Group();
  /** 0 before the sky breaks, 1 once the hole is all there. */
  open = 0;
  private readonly pane: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly rim: THREE.Mesh;
  private readonly glow = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  private readonly bits: { readonly o: THREE.Mesh; readonly way: THREE.Vector3; readonly spin: THREE.Vector3; readonly size: number }[] = [];
  private side = 0;

  constructor(readonly R: number, sky: readonly number[]) {
    const q = seeded(12),
      n = 15,
      edge = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * TAU,
          r = R * (0.78 + q() * q() * 0.62);
        return new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r);
      });
    this.pane = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(edge)),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uR: { value: R } },
        vertexShader: /* glsl */ `
          varying vec2 vP; varying vec3 vD;
          void main() {
            vP = position.xy;
            vec4 w = modelMatrix * vec4(position, 1.);
            // the way it is looked through, in its own frame, so that both sides of it are a way in
            vD = (w.xyz - cameraPosition) * mat3(modelMatrix);
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uR; varying vec2 vP; varying vec3 vD;
          ${GL_NOISE}
          ${WOOD}
          void main() {
            vec3 d = normalize(vD);
            vec2 u = vP / uR;
            if (d.z > 0.) { u.x = -u.x; d.x = -d.x; }
            d.xy /= max(.35, abs(d.z));
            gl_FragColor = vec4(wood(u, clamp(d, -1.4, 1.4)), 1.);
          }`,
      }),
    );
    // a line of white light round it that comes apart in two colours, and cracks running on out into the sky
    const b = new GeoBatch(q),
      up = V(edge[0].x, edge[0].y, 0),
      at = (p: THREE.Vector2, k: number, z = 0) => V(p.x * k, p.y * k, z);
    b.lit = false;
    edge.forEach((p, i) => {
      const e = edge[(i + 1) % n];
      HUES.forEach((c, j) => beam(b, at(p, 1 + j * 0.022, -j * 0.1), at(e, 1 + j * 0.022, -j * 0.1), R * 0.011, R * 0.011, Z, c));
      if (i % 3 === 1) return;
      let a = Math.atan2(p.y, p.x);
      const from = at(p, 1);
      for (let k = 0, m = 4 + q() * 6; k < m; k++) {
        a += (q() - 0.5) * 0.9;
        const L = R * (0.08 + q() * 0.15),
          to = up.copy(from).add(V(Math.cos(a) * L, Math.sin(a) * L, 0)),
          w = R * 0.0055 * (1 - k / m);
        beam(b, from.clone(), to.clone(), w, w * 0.8, Z, HUES[k % 3 === 2 ? 1 + (i % 2) : 0]);
        from.copy(to);
      }
    });
    this.rim = new THREE.Mesh(b.build(), this.glow);
    this.group.add(this.pane, this.rim);
    // what was knocked out of it, still the colour of the sky
    const paints = sky.map(c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    for (let i = 0; i < BITS; i++) {
      const a = q() * TAU,
        s = R * (0.03 + q() ** 2 * 0.16),
        m = 3 + Math.floor(q() * 3),
        o = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: m }, (_, j) => new THREE.Vector2(Math.cos((j / m) * TAU) * s * (0.5 + q() * 0.8), Math.sin((j / m) * TAU) * s * (0.5 + q() * 0.8))))), paints[i % paints.length]);
      this.bits.push({ o, way: V(Math.cos(a) * (0.8 + q()), Math.sin(a) * (0.8 + q()), 0.15 + q() * 0.9).multiplyScalar(R), spin: V(q() - 0.5, q() - 0.5, q() - 0.5).multiplyScalar(2), size: 0.7 + q() * 0.6 });
      this.group.add(o);
    }
    this.group.visible = false;
  }
  place(x: number, y: number, z: number, yaw: number) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = yaw;
    this.group.updateMatrixWorld(true);
  }
  /** Steps it on. It breaks open in about a second, and then it is there for good. */
  update(dt: number, on: boolean) {
    this.group.visible = on;
    if (!on) return;
    this.open = Math.min(1, this.open + dt / 1.1);
    const t = TIME.value,
      k = smooth(0, 0.35, this.open),
      // the pieces are thrown, and then hang where they come to rest
      out = 1 - (1 - clamp(this.open, 0, 1)) ** 3;
    this.pane.scale.setScalar(Math.max(0.001, k));
    this.rim.scale.set(Math.max(0.001, k), Math.max(0.001, k), 1);
    this.glow.color.setScalar(1.5 + 0.25 * Math.sin(t * 2.3) + 5 * (1 - this.open));
    this.bits.forEach((s, i) => {
      s.o.position.copy(s.way).multiplyScalar(0.25 + 0.75 * out);
      s.o.position.y += Math.sin(t * 0.7 + i) * 0.5;
      const w = t * 0.25 + (1 - out) * 5;
      s.o.rotation.set(s.spin.x * w + i, s.spin.y * w + i * 2, s.spin.z * w);
      s.o.scale.setScalar(Math.max(0.001, k * s.size));
    });
  }
  /** True as something at `p` goes through it, from either side. */
  through(p: THREE.Vector3) {
    if (this.open < 0.3 || !this.group.visible) return false;
    const { x, y, z } = this.group.position,
      a = this.group.rotation.y,
      dx = p.x - x,
      dz = p.z - z,
      side = dx * Math.sin(a) + dz * Math.cos(a),
      near = Math.abs(side) < 9 && Math.hypot(dx * Math.cos(a) - dz * Math.sin(a), p.y - y) < this.R,
      was = this.side;
    this.side = near ? side || 0.01 : 0;
    return near && !!was && Math.sign(was) !== Math.sign(side);
  }
}
