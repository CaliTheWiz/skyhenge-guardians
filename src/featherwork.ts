/* SKYHENGE GUARDIANS / featherwork.ts
   What the Arrow's upgraded gun, bomb and boost are made of. When and where any of it is seen is quills.ts, swoop.ts and stoop.ts.
     forged    everything that is solid, cast here and drawn with one material: barbed vanes, hammered gold, horn, split stone, white heat. The
               hawk is one of them, with joints that the shader bends
     Streams   wide bands behind them: a feather drawn in the air in fire, the slash of a blade, air pressed hard, a hoop of flame
     Bells     what opens round a point: the cone a fast bolt pushes ahead of it, the ring it punches, the petals where one strikes, and what a ship
               does to the air as it goes through the sound barrier
     Scythes   the two wings of fire
     gashes    the three strokes of the rake: air split down to a furnace, with a burnt crust round it that goes on cracking
   All of it is torn out of the one picture in fumes.ts, and lays a dark edge as well as light, or it would vanish against a bright sky. */
import * as THREE from 'three';
import { TAU, clamp, lerp } from './config';
import { FUME, FUMES, brew } from './fumes';
import { TIME } from './textures';

export type Shape = 'bolt' | 'blade' | 'quill' | 'spear' | 'claw' | 'fin' | 'dart' | 'hawk' | 'pinion' | 'flame' | 'tooth';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LAID = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;
/** The Arrow's own fire: crimson, red, gold and then white. Never quite bright enough for the glow to flood the picture. */
const HEAT = /* glsl */ `
  vec3 heat(float h){
    vec3 c=mix(vec3(.2,.008,.012),vec3(1.05,.08,.03),smoothstep(0.,.34,h));
    c=mix(c,vec3(1.9,.66,.1),smoothstep(.3,.66,h));
    return mix(c,vec3(2.2,1.75,1.),smoothstep(.62,1.,h));
  }`;

/* ---------- the shapes ---------- */
/** What a piece is made of, which is what the shader goes by. */
const HOT = 0,
  EDGE = 1,
  VANE = 2,
  IVORY = 3,
  STONE = 4,
  GOLD = 5,
  HORN = 6,
  GILT = 7, // a vane of gold
  DOWNY = 8, // small feathers that lie over each other like tiles
  FLAME = 9; // a vane of nothing but fire
/** Which joint of the hawk a piece hangs from. */
const BODY = 0,
  ARM = 1,
  HAND = 2,
  TAIL = 3,
  FOOT = 4;

/** Collects sheets. `u` runs along each from 0 to 1 and `v` across it from -1 to 1. */
class Cast {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly skin: number[] = [];
  private readonly idx: number[] = [];
  private readonly joints: number[] = [];
  private readonly roots: number[] = [];
  private joint: readonly number[] = [BODY, 1, 0, 0, 0, 0];
  /** What comes next hangs from this joint, on this side, and turns by `own` about its own root as the bird folds or opens. */
  hang(on: number, side = 1, own = 0, root = V()) {
    this.joint = [on, side, own, root.x, root.y, root.z];
    return this;
  }
  sheet(of: number, nu: number, nv: number, at: (u: number, v: number) => THREE.Vector3) {
    const from = this.pos.length / 3,
      e = 0.004;
    for (let i = 0; i <= nu; i++)
      for (let k = 0; k <= nv; k++) {
        const u = i / nu,
          v = (k / nv) * 2 - 1,
          p = at(u, v),
          n = at(Math.min(1, u + e), v)
            .sub(at(Math.max(0, u - e), v))
            .cross(at(u, Math.min(1, v + e)).sub(at(u, Math.max(-1, v - e))));
        if (n.lengthSq() < 1e-14) n.set(0, 0, 1);
        n.normalize();
        this.pos.push(p.x, p.y, p.z);
        this.nor.push(n.x, n.y, n.z);
        this.skin.push(of, u, v);
        this.joints.push(this.joint[0], this.joint[1], this.joint[2]);
        this.roots.push(this.joint[3], this.joint[4], this.joint[5]);
        if (i < nu && k < nv) {
          const a = from + i * (nv + 1) + k,
            b = a + nv + 1;
          this.idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    return this;
  }
  /** A closed one round a line, `r` thick, flattened by `flat`. */
  rod(of: number, nu: number, sides: number, at: (u: number) => THREE.Vector3, r: (u: number) => number, flat = 1) {
    return this.sheet(of, nu, sides, (u, v) => {
      const a = v * Math.PI,
        w = r(u);
      return at(u).add(V(Math.cos(a) * w, Math.sin(a) * w * flat, 0));
    });
  }
  done(jointed = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.skin, 3));
    if (jointed) {
      g.setAttribute('aJoint', new THREE.Float32BufferAttribute(this.joints, 3));
      g.setAttribute('aRoot', new THREE.Float32BufferAttribute(this.roots, 3));
    }
    g.setIndex(this.idx);
    return g;
  }
}
/** The vane of a feather: broader on one side of its shaft, bowed, hollow underneath, with barbs that lie back. */
const vane = (c: Cast, len: number, wide: number, z0: number, m?: THREE.Matrix4, of = VANE) =>
  c.sheet(of, 14, 8, (u, v) => {
    const a = Math.abs(v),
      w = wide * Math.min(1, 0.3 + u * 2.6) * (u > 0.66 ? Math.sqrt(Math.max(0, 1 - ((u - 0.66) / 0.345) ** 2)) : 1) * (v < 0 ? 0.74 : 1),
      p = V(v * w + Math.sin(u * Math.PI) * 0.16 * wide, 0.05 - 0.34 * a * a * w + Math.sin(u * 3) * 0.06, z0 - u * len - a * w * 0.95 * (1 - u * u));
    return m ? p.applyMatrix4(m) : p;
  });

/** The hawk's shoulder and wrist on its right side. The shader bends it at the same two places. */
const SHOULDER = V(0.3, 0.14, 0.6),
  WRIST = V(1.45, 0.18, 0.95);
/** A hawk with its wings open, seen best from above and behind. Every feather turns about its own root, so that a wing can shut like a fan. */
function hawk() {
  const c = new Cast(),
    lay = (root: THREE.Vector3, s: number, out: number, lift = 0) => new THREE.Matrix4().makeTranslation(root).multiply(new THREE.Matrix4().makeRotationY(-s * out)).multiply(new THREE.Matrix4().makeRotationX(-lift)).multiply(new THREE.Matrix4().makeScale(s, 1, 1));
  c.rod(DOWNY, 14, 12, u => V(0, 0.04 + 0.1 * Math.sin(u * 3), 1.3 - u * 2.9), u => 0.47 * Math.sin(Math.PI * clamp(0.13 + u * 0.8, 0, 1)) ** 0.8, 0.85);
  // a mantle of red feathers down its back, four rows of them lying one over the other
  for (let r = 3; r >= 0; r--)
    for (const s of [-2, -1, 0, 1, 2]) if (r < 3 || Math.abs(s) < 2) vane(c, 1.15, 0.24, 0, lay(V(s * 0.15 * (1 - r * 0.1), 0.52 - Math.abs(s) * 0.07 - r * 0.05, 0.85 - r * 0.55), 1, -s * 0.09, 0.02), (r + s) % 2 ? VANE : GILT);
  // the head: pale, with a hooked beak, burning eyes, and a crest laid back
  c.rod(IVORY, 8, 9, u => V(0, 0.2 - 0.05 * u, 1.95 - u * 0.85), u => 0.29 * Math.sin(Math.PI * (0.16 + u * 0.7)) ** 0.7);
  c.rod(GOLD, 7, 7, u => V(0, 0.2 - 0.34 * u * u, 1.8 + 0.42 * Math.sin(u * 1.9)), u => 0.15 * (1 - u) ** 0.7 + 0.004);
  for (const s of [-1, 1]) c.rod(HOT, 4, 5, u => V(s * 0.23, 0.28, 1.72 - u * 0.14), u => 0.06 * Math.sin(Math.PI * u) + 0.002);
  for (const s of [-1, 0, 1]) vane(c, 0.95 - Math.abs(s) * 0.2, 0.16, 0, lay(V(s * 0.12, 0.42, 1.5), 1, -s * 0.22, 0.16), s ? VANE : GILT);
  // seven tail feathers, shut one over the other until the fan opens
  for (let i = -3; i <= 3; i++) {
    const root = V(i * 0.03, 0.02 - Math.abs(i) * 0.02, -1.25);
    c.hang(TAIL, 1, -i * 0.2, root);
    vane(c, 2.15 - Math.abs(i) * 0.1, 0.36, 0, lay(root, i < 0 ? -1 : 1, 0));
  }
  for (const s of [-1, 1]) {
    const at = (x: number, y: number, z: number) => V(s * x, y, z);
    // the arm: a gold edge, six long feathers behind it and gold ones over their roots
    c.hang(ARM, s);
    c.rod(GOLD, 7, 6, u => at(lerp(SHOULDER.x, WRIST.x, u), lerp(SHOULDER.y, WRIST.y, u) + 0.04, lerp(SHOULDER.z, WRIST.z, u) + 0.08 * Math.sin(u * Math.PI)), u => 0.13 - 0.05 * u);
    for (let i = 0; i < 6; i++) {
      const k = i / 5,
        root = at(lerp(0.32, 1.4, k), 0.12 + k * 0.03 - i * 0.008, lerp(0.5, 0.85, k)),
        out = 0.02 + k * 0.16;
      c.hang(ARM, s, 0.62 + out, root);
      vane(c, 1.75 + 0.12 * Math.sin(k * 3), 0.3, 0, lay(root, s, out));
      root.y += 0.08;
      if (i < 5) c.hang(ARM, s, 0.62 + out, root), vane(c, 0.85, 0.25, 0, lay(root, s, out), GILT);
    }
    // the hand: seven fingers, the outer ones drawn out to points
    c.hang(HAND, s);
    c.rod(GOLD, 6, 6, u => at(lerp(WRIST.x, 2.15, u), WRIST.y + 0.03, WRIST.z - 0.3 * u * u), u => 0.1 * (1 - u) + 0.01);
    for (let i = 0; i < 7; i++) {
      const k = i / 6,
        root = at(lerp(1.42, 1.85, k), 0.15 + k * 0.02, lerp(0.82, 0.86, k)),
        out = lerp(0.26, 1.34, k ** 0.9);
      c.hang(HAND, s, out + 0.6 - k * 0.12, root);
      vane(c, [1.8, 2, 2.2, 2.4, 2.5, 2.4, 2.1][i], 0.25 - k * 0.05, 0, lay(root, s, out));
      root.y += 0.07;
      if (i < 6) c.hang(HAND, s, out + 0.6 - k * 0.12, root), vane(c, 0.95, 0.19, 0, lay(root, s, out), GILT);
    }
    // a foot of gold, hanging down, with four hooked claws
    c.hang(FOOT, s, 0, at(0.24, -0.22, -0.1));
    c.rod(GOLD, 4, 6, u => at(0.24, -0.2 - u * 0.75, -0.1), u => 0.12 - 0.03 * u);
    for (let i = 0; i < 4; i++) {
      const a = i < 3 ? (i - 1) * 0.6 : Math.PI;
      c.rod(HORN, 7, 5, u => at(0.24 + Math.sin(a) * 0.42 * Math.sin(u * 2.2), -0.92 - 0.45 * u * u, -0.1 + Math.cos(a) * 0.42 * Math.sin(u * 2.2)), u => 0.085 * (1 - u) ** 0.7 + 0.004);
    }
  }
  return c.done(true);
}

/** All of them fly along +z. */
export const SHAPES: Readonly<Record<Shape, () => THREE.BufferGeometry>> = {
  // a dart of white heat, flighted with three short vanes
  bolt: () => {
    const c = new Cast();
    c.rod(HOT, 8, 6, u => V(0, 0, 1.9 - u * 3.6), u => 0.3 * Math.sin(Math.PI * u ** 0.62) ** 0.9 + 0.004);
    for (let i = 0; i < 3; i++) vane(c, 1.5, 0.3, -0.35, new THREE.Matrix4().makeRotationZ((i / 3) * TAU).multiply(new THREE.Matrix4().makeRotationX(0.2)));
    return c.done();
  },
  // a crescent of hammered gold, ground sharp along its outer side, its inner side cut into the tips of feathers
  blade: () => {
    const c = new Cast(),
      at = (s: number) => (u: number, v: number) => {
        const a = (u - 0.5) * 2.7,
          w = 0.04 + 0.52 * Math.sin(u * Math.PI) ** 0.7,
          R = 1.5 + v * w;
        return V(Math.sin(a) * R, s * 0.17 * (1 - Math.abs(v)) * Math.min(1, w * 3), Math.cos(a) * R - 0.9);
      };
    c.sheet(EDGE, 20, 4, at(1)).sheet(EDGE, 20, 4, at(-1));
    return c.done();
  },
  // a tail feather of the hawk, point first
  quill: () => {
    const c = new Cast();
    vane(c, 4, 1.22, -0.7);
    c.rod(IVORY, 10, 5, u => V(Math.sin(clamp(u * 1.35 - 0.3, 0, 1) * Math.PI) * 0.13, 0.07 + Math.sin(u * 3) * 0.05, 0.1 - u * 4.6), u => lerp(0.1, 0.02, u));
    c.rod(HOT, 5, 5, u => V(0, 0.07, 1.05 - u * 1.3), u => 0.16 * Math.sin(Math.PI * u ** 0.7) + 0.003);
    return c.done();
  },
  // a head of split stone seamed with gold, on a gold shank with four vanes
  spear: () => {
    const c = new Cast();
    c.rod(STONE, 7, 4, u => V(0, 0, 3.3 - u * 3), u => 0.4 * Math.min(u / 0.62, (1 - u) / 0.38 + 0.3) + 0.004);
    c.rod(GOLD, 5, 6, u => V(0, 0, 0.4 - u * 3.6), u => lerp(0.17, 0.03, u) * (1 + 0.5 * Math.max(0, Math.sin(u * 22)) ** 4));
    for (let i = 0; i < 4; i++) vane(c, 2.3, 0.3, -0.4, new THREE.Matrix4().makeRotationZ((i / 4) * TAU + 0.785).multiply(new THREE.Matrix4().makeRotationX(0.27)), GILT);
    return c.done();
  },
  // a hooked talon: grown horn out of a sheath of gold
  claw: () => {
    const c = new Cast(),
      at = (s: number) => {
        const a = s * 1.62;
        return V(Math.sin(a) * 1.55 - 0.7, 0, Math.cos(a) * -2.3 + 1.4 + s * 0.2);
      },
      r = (s: number) => 0.46 * (1 - s) ** 0.72 * Math.min(1, 0.62 + s * 3) + 0.006;
    c.rod(HORN, 14, 7, u => at(0.1 + u * 0.9), u => r(0.1 + u * 0.9), 1.15);
    c.rod(GOLD, 5, 7, u => at(u * 0.3 - 0.06), u => r(clamp(u * 0.3, 0, 1)) * (1.24 + 0.16 * Math.sin(u * 19)), 1.15);
    return c.done();
  },
  // a seeker of split stone with a fire in its tail and four red feathers swept back
  fin: () => {
    const c = new Cast();
    c.rod(STONE, 8, 6, u => V(0, 0, 1.7 - u * 2.6), u => 0.27 * Math.min(1, (u / 0.45) ** 0.7) * (1 - 0.35 * u) + 0.003);
    c.rod(HOT, 5, 6, u => V(0, 0, -0.75 - u * 1.2), u => 0.21 * (1 - u) ** 0.8 + 0.003);
    for (let i = 0; i < 4; i++) vane(c, 1.75, 0.34, 0.15, new THREE.Matrix4().makeRotationZ((i / 4) * TAU + 0.785).multiply(new THREE.Matrix4().makeRotationX(0.5)));
    return c.done();
  },
  // a swallow of beaten gold: two long crescent wings with a fire along their front edge, and a forked tail
  dart: () => {
    const c = new Cast();
    c.rod(GOLD, 9, 7, u => V(0, 0, 1.35 - u * 2.3), u => 0.25 * Math.sin(Math.PI * (0.06 + u * 0.9)) ** 0.7, 0.9);
    for (const s of [-1, 1]) {
      const front = (u: number) => V(s * (0.08 + 1.95 * Math.sin(u * 1.35)), 0.04 + 0.34 * Math.sin(u * 2.2), 0.75 + 0.35 * Math.sin(u * 2.4) - 1.9 * u * u);
      c.sheet(GOLD, 14, 4, (u, v) => {
        const k = (v + 1) / 2,
          notch = 1 - 0.16 * Math.abs(Math.sin(u * 15)) * k;
        return front(u).add(V(-s * k * 0.12 * u, -0.05 * k, -k * notch * 0.78 * (1 - u) ** 0.62 - 0.004));
      });
      c.rod(HOT, 9, 5, u => front(0.05 + u * 0.93), u => 0.05 * (1 - u * 0.8));
      c.sheet(GOLD, 6, 2, (u, v) => V(s * (0.05 + 0.42 * u * u + 0.1 * (v + 1) * (1 - u)), 0.03, -0.75 - 1.25 * u));
    }
    return c.done();
  },
  hawk,
  // a hawk's flight feather, laid back from its root: broad, and blunt at the end
  pinion: () => {
    const c = new Cast();
    vane(c, 6, 0.95, 0);
    c.rod(IVORY, 10, 5, u => V(Math.sin(u * Math.PI) * 0.14, 0.06 + Math.sin(u * 3) * 0.05, 0.3 - u * 5.6), u => lerp(0.1, 0.02, u));
    return c.done();
  },
  // and one of nothing but fire. It bows, so that a row of them is never flat
  flame: () => {
    const c = new Cast();
    c.sheet(FLAME, 22, 8, (u, v) => {
      const w = 1.15 * Math.min(1, 0.35 + u * 2.2) * (1 - 0.35 * u) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.72) / 0.29) ** 2));
      return V(v * w + 0.5 * Math.sin(u * 2.4), 0.5 * Math.sin(u * Math.PI) - 0.3 * v * v * w, -u * 8 - Math.abs(v) * w * 0.8);
    });
    return c.done();
  },
  // a twelfth of a ring, `x` along it and `y` outward: a band of hammered gold with one great tooth raked forward out of it
  tooth: () => {
    const c = new Cast(),
      band = (s: number) => (u: number, v: number) => {
        const x = (u * 2 - 1) * 1.45;
        return V(x, v * 0.34 - x * x * 0.09, s * 0.26 * (1 - v * v) * (1 - Math.abs(u * 2 - 1) ** 6 * 0.7));
      },
      fang = (s: number) => (u: number, v: number) => {
        const w = 0.95 * (1 - u) ** 0.85 + 0.01;
        return V(v * w + 0.75 * u * u, 0.25 + u * 2.3, s * 0.24 * (1 - Math.abs(v)) * (1 - u) + 1.5 * u * u);
      };
    for (const s of [1, -1]) c.sheet(GOLD, 12, 4, band(s)).sheet(EDGE, 10, 4, fang(s));
    for (const s of [1, -1]) c.rod(GOLD, 9, 5, u => fang(0)(u, s).add(V(0, 0, 0.02)), u => 0.1 * (1 - u * 0.7));
    c.rod(HOT, 9, 5, u => band(1)(u, 0).add(V(0, 0, 0.02)), u => 0.09 * Math.sin(Math.PI * u) ** 0.5 + 0.005);
    return c.done();
  },
};

const v3 = (p: THREE.Vector3) => `vec3(s*${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)})`;
/** How a hawk is bent: each feather about its own root, then the hand at the wrist, then the arm at the shoulder. */
const BEND = /* glsl */ `
  attribute vec3 aJoint,aRoot;
  attribute vec4 aPose; // arms up or down, hands, how far it is folded, how far its feet are out
  mat3 rx(float a){ float c=cos(a),s=sin(a); return mat3(1.,0.,0.,0.,c,s,0.,-s,c); }
  mat3 ry(float a){ float c=cos(a),s=sin(a); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
  mat3 rz(float a){ float c=cos(a),s=sin(a); return mat3(c,s,0.,-s,c,0.,0.,0.,1.); }
  void bend(inout vec3 p,inout vec3 n){
    float of=floor(aJoint.x+.5), s=aJoint.y;
    mat3 m;
    if(of<.5) return;
    if(of<2.5){
      m=ry(s*aPose.z*aJoint.z); p=aRoot+m*(p-aRoot); n=m*n;
      if(of>1.5){ m=rz(s*aPose.y); vec3 w=${v3(WRIST)}; p=w+m*(p-w); n=m*n; }
      m=rz(s*aPose.x)*ry(-s*aPose.z*.62); vec3 w=${v3(SHOULDER)}; p=w+m*(p-w); n=m*n;
    } else if(of<3.5){
      m=ry(aJoint.z*(1.-aPose.z*.8)); p=aRoot+m*(p-aRoot); n=m*n;
    } else {
      m=rx((1.-aPose.w)*1.5-aPose.w*.35); p=aRoot+m*(p-aRoot)*(.7+aPose.w*.7); n=m*n;
    }
  }`;
/** One material for all of them. The colour of each one is no colour: how hot it is, how far it has burnt away, and a number of its own. */
export const forged = (hawk = false) => {
  brew();
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uFume: FUME, uTime: TIME },
    vertexShader: `
      attribute vec3 aSkin;
      varying vec3 vN,vE,vP;
      varying vec3 vS,vK;
      ${hawk ? BEND : ''}
      void main(){
        vec3 at=position, up=normal;
        ${hawk ? 'bend(at,up);' : ''}
        vS=aSkin;
        vK=instanceColor;
        vP=position;
        vec4 w=modelMatrix*instanceMatrix*vec4(at,1.);
        vN=mat3(modelMatrix)*mat3(instanceMatrix)*up;
        vE=cameraPosition-w.xyz;
        gl_Position=projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vN,vE,vP;
      varying vec3 vS,vK;
      ${FUMES}
      ${HEAT}
      float hash(float p){ return fract(sin(p*127.1)*437.5); }
      void main(){
        vec3 E=normalize(vE), N=normalize(vN);
        if(dot(N,E)<0.) N=-N;
        const vec3 SUN=vec3(.38,.78,.5);
        float u=vS.y, v=vS.z, a=abs(v), side=sign(v), of=floor(vS.x+.5), hot=vK.x, own=vK.z*13.;
        // burning away: it goes in holes that glow round their rims
        float left=1.;
        if(vK.y>.001){
          left=fume(vec2(vP.z*1.7+own,vP.x*2.2))*.75+(1.-u)*.35-vK.y*1.15;
          if(left<0.) discard;
        }
        bool gilt=of>6.5&&of<8.5;
        if(gilt) of=2.;
        vec3 c, ember=vec3(0.);
        float shine=30., gleam=.5;
        if(of<.5){                       // white heat, boiling off backward
          float n=fume(vec2(atan(vP.y,vP.x)*1.2+own,vP.z*1.5+uTime*7.));
          c=vec3(.02);
          ember=heat(clamp(1.02-u*1.2+(n-.45)*.8+hot*.2,.1,1.));
          gleam=0.;
        } else if(of<1.5){               // gold ground to an edge
          float tip=1.-abs(fract(u*7.)*2.-1.);
          if(v<-.98+tip*.62*smoothstep(0.,.12,u)*smoothstep(1.,.88,u)) discard;
          float ham=fume(vP.xz*4.5+own), line=smoothstep(.06,.0,abs(abs(v-.28)-.09));
          c=mix(vec3(.5,.2,.045),vec3(1.05,.6,.16),ham)*mix(1.,.25,line);
          N=normalize(N+vec3(ham-.5,0.,fume(vP.zx*4.5)-.5)*.9);
          float cut=smoothstep(.5,.96,v+(ham-.5)*.2), root=smoothstep(-.3,-.95,v);
          ember=heat(.55+cut*.5+hot*.2)*cut+vec3(1.1,.12,.03)*root*(.35+.5*fume(vec2(u*20.,uTime*3.)))+vec3(1.4,.6,.12)*line*(.25+.5*hot);
          gleam=1.3;
        } else if(of<2.5){               // a vane: barbs, dark bars, torn places, and an edge that is alight
          float q=u+a*.05, tear=q*8.+side*2.7, h=hash(floor(tear)+floor(own));
          if(fract(tear)<smoothstep(.3,1.,a)*step(.6,h)*.42) discard;
          float rim=1.-fume(vec2(q*11.,side*3.+own))*.26;
          if(a>rim) discard;
          float b=fract(q*30.+side*.25), barb=smoothstep(0.,.3,b)*smoothstep(1.,.62,b);
          float bar=smoothstep(.45,.75,sin(q*24.+a*1.5)*.5+.5)*smoothstep(.1,.34,a), end=smoothstep(.76,.8,u), last=smoothstep(.9,.93,u);
          c=mix(vec3(.72,.035,.04),vec3(1.2,.12,.08),barb)*(1.15-a*.35);
          c=mix(c,vec3(.95,.62,.3),smoothstep(.3,.05,a)*.6);
          c=mix(c,vec3(.16,.012,.035)*(.6+barb),max(bar*.6,end));
          c=mix(c,vec3(1.05,.82,.52)*(.6+.4*barb),last);
          N=normalize(N+vec3(barb-.5,0.,.5-barb)*.5);
          float f=fume(vec2(q*7.-uTime*2.6,a*2.+own)), lit=smoothstep(.2,.02,rim-a)*smoothstep(.4,.72,f+hot*.12+u*.1);
          float run=fract(uTime*.9+vK.z)*1.5-.2;                // light that runs down it to the tip
          ember=heat(clamp(f*.7+.1+hot*.3,0.,1.))*lit+vec3(1.6,.42,.1)*(.4+.6*barb)*(smoothstep(.12,0.,abs(u-run+a*.1))*.5+hot*hot*.22*(1.-a));
          gleam=.34;
          if(gilt){ c=mix(vec3(.34,.1,.02),vec3(1.2,.6,.12),barb*(1.-a*.55))*mix(1.,.45,bar); ember*=.55; gleam=1.1; }
        } else if(of<3.5){               // the shaft
          c=mix(vec3(1.,.84,.6),vec3(.75,.42,.2),u);
          ember=vec3(1.6,.75,.25)*hot*.4;
        } else if(of<4.5){               // stone, split along gold that shows how hot it runs
          float g=fume(vP.xy*2.2+vP.z*vec2(1.7,-1.3)+own), seam=thread(vP.xy*1.1+vP.z*vec2(.8,.6)+own);
          c=vec3(.2,.13,.14)*(.5+g);
          ember=heat(clamp(1.05-u*1.5+hot*.25+(g-.5)*.5,0.,1.))*smoothstep(.62,.0,u)+vec3(2.1,.95,.22)*smoothstep(.25,.8,seam)*(.6+.4*sin(uTime*13.-u*9.));
          gleam=.35;
        } else if(of<5.5){               // hammered gold
          float ham=fume(vP.xy*3.4+vP.z*vec2(2.1,1.7)+own);
          c=mix(vec3(.42,.16,.04),vec3(1.1,.64,.18),ham);
          N=normalize(N+(ham-.5)*.9);
          ember=vec3(1.5,.5,.08)*smoothstep(.34,.2,ham)*(.3+.7*hot);
          gleam=1.2;
        } else if(of>8.5){               // fire that keeps the shape of a feather: barbs in it, dark bars, and torn all round
          float q=u-a*.13, n=fume(vec2(q*6.5-uTime*3.,side*2.+a*1.1+own)), m=fume(vec2(q*17.-uTime*6.,side*3.+a*2.2+own));
          float torn=n*.66+m*.34, rim=1.08-torn*(.22+u*1.25);
          if(a>rim||u>1.3-torn*1.25) discard;
          float b=fract(q*15.+side*.25), barb=smoothstep(0.,.4,b)*smoothstep(1.,.55,b), shaft=smoothstep(.12,.02,a+(n-.5)*.06);
          float bar=smoothstep(.35,.9,sin(q*17.)*.5+.5)*smoothstep(.1,.45,a);
          float h=clamp(.9-u*.72-a*.34+(n-.5)*.95+hot*.14-bar*.26-(1.-barb)*.1,0.,1.);
          c=vec3(.22,.01,.02)*(.4+.6*barb);
          ember=mix(heat(h*.86),vec3(1.9,1.2,.5),shaft*max(0.,1.-u*1.25));
          ember*=1.-.5*smoothstep(.2,.0,rim-a);
          gleam=.08;
        } else if(of>7.5){               // down: rows of small feathers, each with a gold rim, and the fire under them showing between
          vec2 g=vec2(v*5.5,u*9.); g.x+=.5*mod(floor(g.y),2.);
          vec2 f=fract(g)-vec2(.5,0.);
          float d=length(vec2(f.x,max(0.,f.y-.35)*.8)), in_=smoothstep(.52,.44,d), rim_=smoothstep(.3,.42,d)*in_;
          c=mix(vec3(.5,.02,.035),vec3(1.2,.12,.07),smoothstep(.05,.7,f.y))*(.7+.4*fume(g*2.+own));
          c=mix(c,vec3(1.1,.5,.16),rim_*.55)*mix(.45,1.,in_);
          c=mix(c,vec3(1.1,.86,.56),smoothstep(.2,.0,u)*.8);
          N=normalize(N+vec3(f.x,0.,f.y-.4)*.5);
          ember=heat(.3+.5*hot+.3*fume(vec2(v*3.,u*5.-uTime*2.)))*(1.-in_)*(.3+hot);
          gleam=.6;
        } else {                         // horn: rings of growth, dark at the root, glowing through toward the point
          float ring=sin(u*70.+fume(vec2(u*6.,v*2.))*7.)*.5+.5, vein=thread(vec2(u*5.+own,v*1.4));
          c=mix(vec3(.25,.05,.03),vec3(1.05,.86,.6),smoothstep(0.,.5,u+(fume(vec2(v*2.,u*4.))-.5)*.3))*(.66+.34*ring);
          ember=heat(clamp(u*1.1-.2+hot*.35,0.,1.))*smoothstep(.45,1.,u)*.8+vec3(2.,.6,.1)*smoothstep(.3,.85,vein)*(1.-u)*(.5+hot);
          gleam=1.; shine=46.;
        }
        float lamp=max(dot(N,SUN),0.), f=1.-abs(dot(N,E));
        c*=.42+.85*lamp+.22*N.y;
        c+=(vec3(1.,.8,.55)*pow(max(dot(N,normalize(SUN+E)),0.),shine)+vec3(1.,.32,.14)*f*f*f*.55)*gleam;
        c+=ember;
        if(vK.y>.001) c=mix(c,heat(.75-left*2.),smoothstep(.22,0.,left));
        gl_FragColor=vec4(c,1.);
      }`,
  });
};

/* ---------- bands ---------- */
/** What a band is of. */
export const PLUME = 0,
  SLASH = 1,
  WIND = 2,
  HOOP = 3,
  WAKE = 4,
  BRAID = 5,
  JET = 6;
const MOST = 1500;
/** Wide bands that always turn to face you, rebuilt every frame: `start`, `to` for each point, `end`. */
export class Streams {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly at: THREE.BufferAttribute;
  private readonly dir: THREE.BufferAttribute;
  private readonly look: THREE.BufferAttribute;
  private readonly run: THREE.BufferAttribute;
  private n = 0;
  private from = 0;
  private long = 0;
  private of = PLUME;
  private own = 0;

  constructor() {
    brew();
    const g = new THREE.BufferGeometry(),
      index = new Uint16Array((MOST - 1) * 6),
      attr = (name: string, size: number) => {
        const a = new THREE.BufferAttribute(new Float32Array(MOST * 2 * size), size).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      };
    for (let i = 0; i < MOST - 1; i++) index.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    this.at = attr('position', 3);
    this.dir = attr('aDir', 3);
    this.look = attr('aLook', 4); // which side, half its width, how hot, how solid
    this.run = attr('aRun', 3); // metres along it, what it is of, a number of its own
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        uniforms: { uFume: FUME, uTime: TIME },
        vertexShader: `
          attribute vec3 aDir,aRun;
          attribute vec4 aLook;
          varying vec4 vL;
          varying vec3 vR;
          void main(){
            vec4 mv=viewMatrix*vec4(position,1.);
            vec3 s=cross((viewMatrix*vec4(aDir,0.)).xyz,mv.xyz);
            float w=aLook.y>0.?clamp(aLook.y,-mv.z*.005,-mv.z*.034):0.; // neither thinner than shows, nor so wide close by that it hides the fight
            mv.xyz+=s/max(length(s),1e-5)*w*aLook.x;
            vL=vec4(aLook.x,w,aLook.z,aLook.w*smoothstep(4.,15.,-mv.z));
            vR=aRun;
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec4 vL;
          varying vec3 vR;
          ${FUMES}
          ${HEAT}
          void main(){
            float x=abs(vL.x), s=sign(vL.x), a=vR.x, of=floor(vR.y+.5), own=vR.z, on=vL.w, hot=vL.z;
            vec3 c; float al;
            if(of<.5){
              // a feather of fire: barbs swept back from a bright shaft, each alight and torn at its end
              float q=a-x*1.5, flow=uTime*5.;
              float lump=fume(vec2(q*.62-flow*.6,x*1.1+s*3.+own)), barb=fume(vec2(q*2.7-flow,x*.5+s*5.+own));
              float body=smoothstep(0.,.2,1.03-x-(lump*.62+barb*.5)*(.34+(1.-on)*.9)*(.35+x));
              float core=smoothstep(.16,.03,x+(lump-.5)*.07);
              float h=clamp(body*(1.12-x*1.05)-barb*.5+hot*.42-(1.-on)*.35,0.,1.);
              c=heat(h); c=mix(c,vec3(2.2,1.7,.95)*(.4+.6*hot),core*on);
              al=max(body*mix(.62,.93,h),core)*smoothstep(0.,.25,on);
            } else if(of<1.5){
              // the slash of a blade: one hard bright lip, and the light behind it combed out into threads
              float e=(vL.x*own+1.)*.5, comb=fume(vec2(a*.1-uTime*.8,e*7.)), fine=fume(vec2(a*.22-uTime*1.6,e*17.+3.));
              float lip=smoothstep(.86,.95,e)*smoothstep(1.,.985,e);
              float body=smoothstep(.0,.35,e*1.12-(comb*.6+fine*.4)*(.72+(1.-on)*.75)+.08)*smoothstep(1.,.96,e);
              float h=clamp(e*e*.86+fine*.22-.16-(1.-on)*.4+hot*.1,0.,1.);
              c=mix(heat(h),vec3(2.2,1.75,1.05),lip*on);
              al=max(body*mix(.35,.9,h),lip)*smoothstep(0.,.3,on);
            } else if(of<2.5){
              // air pressed hard: pale streaks drawn out along it, red where they are hottest
              float n=fume(vec2(a*.12-uTime*3.,vL.x*3.4+own)), t=thread(vec2(a*.07-uTime*1.3,vL.x*1.2+own));
              float body=smoothstep(.25,.7,n*1.25-x*x*.75+.05)*(1.-x*x);
              c=mix(vec3(.95,.05,.04),vec3(1.9,.8,.42),clamp(body*.7+t*.7-.3+hot*.35,0.,1.));
              al=clamp(body*.8+t*(1.-x),0.,1.)*on;
            } else if(of<3.5){
              // a hoop of flame, thin in the middle, licking outward
              float e=vL.x*own, n=fume(vec2(a*1.15,e*1.2-uTime*3.4)), m=fume(vec2(a*2.9+3.,e*2.-uTime*6.));
              float out_=e>0.?1.-e-(n*.65+m*.5)*(.5+e*.9)+.12:1.+e*2.6;
              float body=smoothstep(0.,.22,out_), core=smoothstep(.13,.02,abs(e+.12+(n-.5)*.1));
              c=mix(heat(clamp(body*(.72-abs(e)*.55)+hot*.35-m*.2,0.,1.)),vec3(2.2,1.6,.8),core);
              al=max(body*.72,core)*on;
            } else if(of>5.5){
              // the flame of an engine past the barrier: shocks stand in it, and the light is squeezed into a row of beads
              float n=fume(vec2(a*1.4-uTime*9.,vL.x*1.5+own)), g=a*own, w=.3+.62*abs(sin(g));
              float bead=pow(abs(sin(g)),5.), body=smoothstep(w,w-.35,x+(n-.5)*.3), core=smoothstep(.42,.05,x)*bead;
              c=mix(vec3(1.25,.16,.1),vec3(2.1,1.15,.5),body*.6+n*.3);
              c=mix(c,vec3(2.3,2.2,2.3),clamp(core*1.3,0.,1.));
              al=clamp(body*(.35+.4*bead)+core,0.,1.)*on;
            } else if(of>4.5){
              // a rope of three cords of fire, each going over one and under the next
              float t=a*own, high=-9., lit=0., cord=0., rim=0.;
              for(int i=0;i<3;i++){
                float p=t+float(i)*2.0944, d=(vL.x-sin(p)*.56)/.36, up=sin(p*2.)*.5;
                if(abs(d)<1.&&up>high){ high=up; lit=sqrt(1.-d*d); rim=smoothstep(.74,1.,abs(d)); cord=d+float(i)*3.; }
              }
              float n=fume(vec2(cord*1.6+a*.9,a*.7-uTime*4.)), body=step(-8.,high);
              float fray=smoothstep(.0,.35,on*1.5-n*(1.-on)*1.6-.05);
              c=heat(clamp(lit*.58+high*.36+(n-.5)*.85+hot*.14-(1.-on)*.4,0.,.9))*(1.-rim*.88);
              // and round it what it throws off
              float glow=smoothstep(1.,.35,x)*(1.-body)*n*.8;
              c=mix(heat(.32)*1.2,c,body);
              al=max(body*.96*fray,glow*on);
            } else {
              // what a spear leaves: the air shut behind it in a row of long diamonds, held between two gold threads that cross
              float n=fume(vec2(a*.9+own,vL.x*1.8-uTime*2.)), g=a*.55, w=abs(sin(g))*(.62+.2*(1.-on));
              float wire=smoothstep(.13,.03,abs(x-w)+(n-.5)*.1*(2.-on));
              float body=smoothstep(.02,.4,w-x+(n-.5)*.5)*on*on, node=pow(1.-abs(sin(g)),3.)*smoothstep(.3,.02,x);
              c=heat(clamp(body*(.6+n*.4)+wire*.8+node*.7-(1.-on)*.25,0.,1.));
              al=clamp(max(body*.55*(.4+n),max(wire,node))*smoothstep(0.,.35,on),0.,1.);
            }
            if(al<.01) discard;
            gl_FragColor=vec4(c*al,al);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }
  begin() {
    this.n = this.from = 0;
  }
  /** `own` moves the pattern along, so that no two look alike. For a slash and a hoop it is which side is the outside, 1 or -1. */
  start(of: number, own: number) {
    this.from = this.n;
    this.long = 0;
    this.of = of;
    this.own = own;
  }
  to(x: number, y: number, z: number, wide: number, hot: number, solid: number) {
    if (this.n >= MOST) return;
    const i = this.n++ * 2,
      p = this.at.array;
    if (this.n - 1 > this.from) this.long += Math.hypot(x - p[i * 3 - 3], y - p[i * 3 - 2], z - p[i * 3 - 1]);
    for (let k = 0; k < 2; k++) {
      this.at.setXYZ(i + k, x, y, z);
      this.look.setXYZW(i + k, k * 2 - 1, wide, hot, solid);
      this.run.setXYZ(i + k, this.long, this.of, this.own);
    }
  }
  end() {
    const a = this.from,
      z = this.n - 1;
    if (z - a < 1) {
      this.n = a;
      return;
    }
    const p = this.at.array;
    for (let i = a; i <= z; i++) {
      const q = Math.min(z, i + 1) * 6,
        o = Math.max(a, i - 1) * 6;
      for (let k = 0; k < 2; k++) this.dir.setXYZ(i * 2 + k, p[q] - p[o], p[q + 1] - p[o + 1], p[q + 2] - p[o + 2]);
    }
    for (const i of [a, z]) for (let k = 0; k < 2; k++) this.look.setY(i * 2 + k, 0);
  }
  finish() {
    this.mesh.visible = this.n > 1;
    if (this.n < 2) return;
    this.mesh.geometry.setDrawRange(0, (this.n - 1) * 6);
    for (const a of [this.at, this.dir, this.look, this.run]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * 2 * a.itemSize);
      a.needsUpdate = true;
    }
  }
}

/* ---------- bells ---------- */
/** What a bell is. */
export const CONE = 0,
  PUNCH = 1,
  PETALS = 2,
  SHEATH = 3,
  SHOCK = 4,
  VAPOUR = 5,
  WALL = 6;
const BELLS = 64;
/** Round things that open out from a point: flat ones and deep ones, all one draw. */
export class Bells {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly look: THREE.InstancedBufferAttribute;
  private n = 0;

  constructor() {
    brew();
    const g = new THREE.BufferGeometry(),
      pos: number[] = [],
      idx: number[] = [],
      R = 5,
      S = 28;
    for (let i = 0; i <= R; i++)
      for (let k = 0; k <= S; k++) {
        pos.push(i / R, k / S, 0);
        if (i < R && k < S) {
          const a = i * (S + 1) + k,
            b = a + S + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); // how far out, and how far round
    g.setIndex(idx);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(BELLS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLook', this.look); // how far through its life, what it is, a number of its own, how solid
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        uniforms: { uFume: FUME, uTime: TIME },
        vertexShader: `
          attribute vec4 aLook;
          varying vec2 vP;
          varying vec4 vL;
          void main(){
            vP=position.xy;
            vL=aLook;
            float a=position.y*6.28318, r=position.x;
            vec4 mv=modelViewMatrix*instanceMatrix*vec4(cos(a)*r,sin(a)*r,-pow(r,1.35),1.);
            vL.w*=smoothstep(3.,12.,-mv.z);
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vP;
          varying vec4 vL;
          ${FUMES}
          ${HEAT}
          void main(){
            float r=vP.x, w=vP.y, t=vL.x, of=floor(vL.y+.5), own=vL.z*16.;
            vec3 c; float al;
            if(of<.5){
              // the air a fast bolt pushes aside: streaks that run back along the cone, brightest where it is pressed hardest
              float n=fume(vec2(w*32.+own,r*1.2-uTime*7.)), m=fume(vec2(w*16.,r*.7-uTime*4.+own));
              float body=smoothstep(.42,.82,n*.6+m*.55+(1.-r)*.22)*smoothstep(1.,.45,r)*smoothstep(0.,.1,r);
              c=heat(clamp(.72-r*.7+n*.3,0.,1.));
              al=body*.7;
            } else if(of<1.5){
              // the ring it punches: a hard front that breaks into tongues as it spreads, and the dark it leaves inside
              float n=fume(vec2(w*16.+own,r*1.6-t*1.4)), m=fume(vec2(w*48.,r*2.6-t*3.));
              float e=r+(n-.5)*.24;
              float front=smoothstep(.55,.82,e)*smoothstep(1.02,.84,e+m*.16), tail=smoothstep(.34,.74,e)*smoothstep(.86,.74,e);
              float left=smoothstep(t*1.15-.3,t*1.15+.12,n*.7+m*.3+.1);
              c=heat(clamp(front*.62-t*.4+m*.34+tail*.12,0.,1.));
              al=max(front*.95,tail*.5*n*1.4)*left;
            } else if(of>5.5){
              // a wall of cloud with a hole torn in it: hard and bright on the inside, and combed out to nothing
              float n=fume(vec2(w*32.+own,r*1.7-t*1.5)), m=fume(vec2(w*96.-own,r*1.3-t*2.)), q=fume(vec2(w*16.+own*3.,r*4.));
              float hole=.7+(q-.5)*.045, e=(r-hole)/(1.-hole);
              float lip=smoothstep(0.,.03,e)*smoothstep(.16,.03,e);
              float body=smoothstep(0.,.05,e)*smoothstep(0.,.6,1.12-e-(n*.5+m*.65)*(.6+t*.7));
              float lit=clamp(.3+m*.55+n*.35-e*.45+lip*.5,0.,1.);
              c=mix(vec3(.24,.19,.44),vec3(.92,.88,1.),lit)+lip*m*.5;
              al=clamp(body*(.14+.95*n*m+.2*n)+lip*(.15+.6*m),0.,1.)*(1.-smoothstep(.45,1.,t));
            } else if(of>4.5){
              // the air's own damp, wrung out of it: a skirt of cloud that stands round the hull and streams off behind
              float n=fume(vec2(w*16.+own,r*2.6-uTime*3.6)), m=fume(vec2(w*64.-own,r*2.-uTime*6.));
              vec2 b=billow(vec2(w*32.,r*2.2-uTime*3.));
              float in_=smoothstep(.40,.47,r+(n-.5)*.05), body=in_*smoothstep(0.,.45,1.02-r-(n*.5+m*.4)*(.72-.35*t));
              float lit=clamp(.52+b.y*.55-b.x*.3+smoothstep(.62,.45,r)*.4,0.,1.);
              c=mix(vec3(.26,.20,.46),vec3(.96,.92,1.02),lit);
              al=clamp(body*(n*1.5-.3),0.,.8);
            } else if(of>3.5){
              // the edge of the air that gives way: glass with hard fronts running back along it, and red heat in them when it is fastest
              float n=fume(vec2(w*48.+own,r*1.2-uTime*5.)), m=fume(vec2(w*128.-own,r*.8-uTime*8.));
              float line=smoothstep(.56,.86,m*.7+n*.5), z=fract(r*2.4-uTime*2.6+own);
              float front=smoothstep(.80,.97,z)*smoothstep(1.,.97,z);
              float skin=smoothstep(.06,.3,r)*smoothstep(1.,.72,r+(n-.5)*.2);
              c=mix(vec3(.8,.86,1.15),mix(vec3(1.5,.3,.18),vec3(1.7,1.2,.85),line),t);
              al=clamp(skin*(.05+line*(.3+.35*t)+front*(.3+.3*n)),0.,.9);
            } else if(of>2.5){
              // what a dive pushes ahead of it: a skin of red-hot air, open in the middle, that runs back in ribs and tears at its rim
              float n=fume(vec2(w*32.+own,r*1.3-uTime*4.5)), m=fume(vec2(w*80.-own,r*2.2-uTime*8.));
              float edge=1.-(n*.55+m*.35)*(.62-t*.2);
              float skin=smoothstep(.14,.5,r)*smoothstep(edge,edge-.16,r);
              float rib=smoothstep(.4,.78,n*.6+m*.55);
              float lip=smoothstep(.13,.02,abs(r-edge+.07))*smoothstep(.45,.7,r)*(.35+m);
              c=heat(clamp(.62+t*.2-r*.62+rib*.36+lip*.16-(1.-t)*.2,0.,.86));
              al=clamp(skin*(.1+rib*.6)+lip*.55*rib,0.,.88)*(.4+.6*t);
            } else {
              // petals: eight feathers of fire thrown out of one point
              float k=w*8.+own, p=abs(fract(k)-.5)*2., one=fract(sin(floor(k)*12.9+own)*43.7);
              float far=(.55+.45*one)*(1.-pow(1.-min(1.,t*1.6),3.)), s=r/max(far,.01);
              float wide=.78*pow(clamp(s,0.,1.),.45)*sqrt(max(0.,1.-s*s*.94));
              float n=fume(vec2(s*3.4-p*1.5-t*2.+one*9.,p*1.2+floor(k)*3.));
              float body=smoothstep(0.,.2,wide-p-n*(.25+t*.75)*.62)*step(s,1.);
              float shaft=smoothstep(.17,.03,p)*step(s,.93);
              c=mix(heat(clamp(body*1.15-p*.5-t*.75+n*.22,0.,1.)),vec3(2.2,1.7,1.),shaft*(1.-t));
              al=max(body*(1.-smoothstep(.62,1.,t)),shaft*(1.-t))*smoothstep(t*1.1-.35,t*1.1-.15,s);
            }
            al*=vL.w;
            if(al<.01) discard;
            gl_FragColor=vec4(c*al,al);
          }`,
      }),
      BELLS,
    );
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    this.mesh.count = 0;
  }
  begin() {
    this.n = 0;
  }
  add(m: THREE.Matrix4, of: number, t: number, own: number, solid = 1) {
    if (this.n >= BELLS) return;
    m.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    this.look.setXYZW(this.n++, t, of, own, solid);
  }
  finish() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.instanceMatrix.needsUpdate = this.look.needsUpdate = true;
  }
}

/* ---------- the scythes ---------- */
/** Two long curved blades of fire that stream back from the hull, one to each side, in one draw. They are placed in the hull's own axes. */
export class Scythes {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor() {
    brew();
    const g = new THREE.BufferGeometry(),
      pos: number[] = [],
      idx: number[] = [],
      A = 40,
      B = 12;
    for (const side of [-1, 1])
      for (let i = 0; i <= A; i++)
        for (let k = 0; k <= B; k++) {
          const n = pos.length / 3;
          pos.push(i / A, k / B, side); // how far along the blade, how far back from its edge, and which one
          if (i < A && k < B) idx.push(n, n + B + 1, n + 1, n + 1, n + B + 1, n + B + 2);
        }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...LAID,
        uniforms: { uFume: FUME, uTime: TIME, uOpen: { value: 0 }, uLift: { value: 0 }, uFlare: { value: 0 }, uBend: { value: 0 } },
        vertexShader: `
          uniform float uOpen,uLift,uTime,uBend;
          varying vec3 vP;
          varying float vNear;
          // the front edge: out from the shoulder, and round in one long curve to a point far back
          vec3 edge(float u,float lift){
            float o=mix(.3,1.,uOpen);
            vec2 q=vec2(2.+(9.+4.*(1.-lift))*u*o,3.*sin(u*2.5)*o-u*u*1.2);
            return vec3(q.x*cos(lift)-q.y*sin(lift),q.x*sin(lift)+q.y*cos(lift),-4.4+u*u*6.5+(1.-o)*3.);
          }
          void main(){
            float u=position.x, v=position.y, s=position.z;
            float lift=uLift+uBend*s*.22;
            vec3 p=edge(u,lift);
            // what burns off it runs back and outward, longest behind the bend
            float far=(2.2+6.*pow(sin(clamp(u*.86+.1,0.,1.)*3.1416),.8))*uOpen;
            float way=lift-1.25+u*.75;
            float wave=sin(uTime*11.-v*5.+u*9.)*.3*v*v;
            p+=vec3(vec2(cos(way),sin(way))*(far*.74*v+wave),far*.68*v);
            p.x*=s;
            vP=vec3(u,v,s);
            vec4 mv=modelViewMatrix*vec4(p,1.);
            vNear=smoothstep(2.5,8.,-mv.z);
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `
          uniform float uOpen,uFlare,uTime;
          varying vec3 vP;
          varying float vNear;
          ${FUMES}
          ${HEAT}
          void main(){
            float u=vP.x, v=vP.y, id=vP.z*3.+7.;
            // long tongues lie over each other from the shoulder to the point
            float w=u*11.+v*1.4, k=floor(w), x=abs(fract(w)-.42)*1.9, one=fract(sin(k*12.9+id)*43.7);
            float flow=uTime*3.4;
            float lump=fume(vec2(u*7.+id,v*1.5-flow*.55)), fine=fume(vec2(u*26.-id,v*2.6-flow));
            float comb=fume(vec2(u*62.+id,v*1.1-flow*.5));
            float tip=(.62+.38*one)*(.55+.45*smoothstep(0.,.25,u))*(1.06-.25*lump);
            float t=v/max(tip,.05);
            float tongue=smoothstep(0.,.16,1.-t-x*(.25+t*.75)*.7-(fine*.5+comb*.35-.3)*(.2+t*.9));
            float lip=smoothstep(.02+.05*lump*fine,.004,v)*smoothstep(0.,.12,u);
            float h=clamp(.72-t*.74+(comb-.5)*.75*(.4+t)+(lump-.5)*.45+uFlare*.3-x*.2,0.,1.);
            vec3 c=mix(heat(h),vec3(2.1,1.5,.75),lip*(.55+.45*fine));
            float al=max(tongue*mix(.38,.92,h),lip)*smoothstep(1.,.9,u)*smoothstep(0.,.35,uOpen)*vNear;
            if(al<.01) discard;
            gl_FragColor=vec4(c*al,al);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
  }
}

/* ---------- the rake ---------- */
export const STROKES = [-1, 0, 1] as const;
/** Where a stroke is, `u` running from 0 to 1 along it. x and y run from -1 to 1. */
export const stroke = (i: number, u: number, out: THREE.Vector3) => {
  const x = u * 2 - 1;
  return out.set(x * (1 - Math.abs(i) * 0.07), i * 0.3 + 0.17 + (1 - x * x) * 0.24 - 0.1, (1 - x * x) * 0.2);
};
/** Three strokes, each bowed and drawn to a point at both ends, with room on both sides for the crust. */
export function gashes() {
  const N = 34,
    p = V(),
    pos: number[] = [],
    at: number[] = [],
    idx: number[] = [];
  for (const i of STROKES)
    for (let j = 0; j <= N; j++) {
      const u = j / N,
        w = 0.3 * Math.sin(Math.PI * u ** 0.75) ** 0.8;
      stroke(i, u, p);
      const n = pos.length / 3;
      pos.push(p.x, p.y - w, p.z, p.x, p.y + w, p.z);
      at.push(u, -1, i, u, 1, i);
      if (j < N) idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx);
  return g;
}
export const gashMaterial = () => {
  brew();
  return new THREE.ShaderMaterial({
    ...LAID,
    uniforms: { uFume: FUME, uTime: TIME, uGo: { value: 0 }, uOut: { value: 0 }, uSeed: { value: 0 } },
    vertexShader: `
      attribute vec3 aAt;
      varying vec3 vAt;
      void main(){ vAt=aAt; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    // uGo is how far across the talons are, and uOut how far it has closed behind them
    fragmentShader: `
      uniform float uGo,uOut,uSeed,uTime;
      varying vec3 vAt;
      ${FUMES}
      ${HEAT}
      void main(){
        float u=vAt.x, y=vAt.y*2.3, v=abs(y), id=vAt.z*3.+uSeed, lag=(vAt.z+1.)*.05;
        float here=smoothstep(uGo-lag,uGo-lag-.03,u);
        if(here<.01) discard;
        float lump=fume(vec2(u*8.+id,sign(y)*2.)), fine=fume(vec2(u*27.-id,sign(y)*3.+1.));
        float fresh=smoothstep(.22,0.,uGo-lag-u);
        float shut=clamp(uOut*1.45-u*.4,0.,1.);              // it closes from where it began
        float w=(1.-shut*shut)*(.42+.55*lump+.28*fine)*(1.-fresh*.35);
        float in_=smoothstep(w,w-.09,v);
        // down inside it: a furnace, with molten threads crawling over each other at two depths
        float deep=clamp(1.-v/max(w,.05),0.,1.);
        float far=fume(vec2(u*13.-uTime*1.7+id,y*1.3)), web=thread(vec2(u*5.5+id,y*.8-uTime*.55)), near=thread(vec2(u*9.-id+uTime*.4,y*1.3+uTime*.3));
        float h=deep*.62+far*.42-.2+web*.42+near*.22+fresh*.5-uOut*.62;
        vec3 c=heat(clamp(h,0.,1.));
        // its lips are the brightest thing, and thin
        float lip=smoothstep(.13,.01,abs(v-w+.05))*(1.-uOut*.85);
        c=mix(c,vec3(2.2,1.6,.8),lip*smoothstep(.3,.68,fine*.6+far*.5)*.95);
        // outside, the air is burnt to a crust that goes on cracking away from the cut
        float crust=smoothstep(w+.95,w-.1,v+(lump-.5)*.7)*(1.-in_);
        float crack=smoothstep(.3,.8,thread(vec2(u*11.+id,y*1.5)))*smoothstep(w+1.25*smoothstep(0.,.3,uOut+.12),w,v);
        vec3 k=vec3(.07,.008,.012)+heat(clamp(.75-(v-w)*.45-uOut*.55,0.,1.))*crack;
        float a=max(in_,max(crust*.62,crack*.95*(1.-in_)));
        c=mix(k,c,in_);
        a*=here*(1.-smoothstep(.66,1.,uOut));
        if(a<.01) discard;
        gl_FragColor=vec4(c*a,a);
      }`,
  });
};
