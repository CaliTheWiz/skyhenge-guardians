/* SKYHENGE GUARDIANS / unveil.ts
   What is seen when a skin is won, whichever it is and in whatever ship: for three seconds its creature stands over the ship, in stone at
   first, that cracks and falls off it, and then it is gone ahead. No words, nothing stops for it, and the ship you are in stays as it is.
   It is held in front of the lens and not out in the world, so no wall can hide it and it is the same size on every screen. */
import * as THREE from 'three';
import { CHASSIS_CONFIGS, clamp, lerp, rand, smooth } from './config';
import { weld } from './world';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { ChassisId, Hull, HullMotion } from './types';

const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Seconds from the first of it: the stone is there, it cracks, it breaks, the creature goes, and it is over. */
const CRACK = 0.4,
  BREAK = 0.95,
  GO = 2.45,
  END = 3;
const AWAY = 3, // how far in front of the lens
  BITS = 36;
const REST: HullMotion = { t: 0, dt: 0, pace: 0, boost: 0, steer: 0, drift: 0, turn: 0, rise: 0, side: 0, push: 0, apart: 0, swirl: 0, flung: 0, shown: true };

/** The shape of a hull as one piece, for its outline or for a stone of it. */
export function statue(h: Hull) {
  const bones = h.group.children.filter((m): m is THREE.SkinnedMesh => m instanceof THREE.SkinnedMesh);
  if (!bones.length) return weld(h.holo);
  // a creature on bones as it stands: the shape it was built in has its tails still folded up inside it
  for (let i = 1; i <= 90; i++) h.flex({ ...REST, t: i / 60, dt: 1 / 60 });
  h.group.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [],
    v = V();
  for (const m of bones) {
    if (!m.visible || !h.holo.some(([g]) => g === m.geometry)) continue;
    const g = new THREE.BufferGeometry(),
      at = new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < at.count; i++) at.setXYZ(i, ...m.getVertexPosition(i, v).toArray());
    g.setAttribute('position', at).setIndex(m.geometry.index);
    const q = g.index ? g.toNonIndexed() : g;
    q.computeVertexNormals(); // cut flat, like stone
    parts.push(q);
  }
  return weld(parts.map(g => [g] as const));
}

type Cast = { readonly shape: THREE.BufferGeometry; readonly mid: THREE.Vector3; readonly r: number };

export class Unveil {
  readonly root = new THREE.Group();
  /** Seconds since it began. Below 0 it is still to begin, and without anything to show there is none. */
  private t = 0;
  private kind: ChassisId | null = null;
  private hull: Hull | null = null;
  /** Where the hull was lent from. */
  private from: THREE.Object3D | null = null;
  private was = false;
  private readonly worn: [THREE.Mesh, THREE.Material | THREE.Material[], number, boolean][] = [];
  private readonly casts = new Map<ChassisId, Cast>();
  private readonly turn = new THREE.Group();
  private readonly husk: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bits: THREE.InstancedMesh;
  private readonly fly = Array.from({ length: BITS }, () => ({ at: V(), v: V(), spin: V(), size: 0 }));
  private readonly still: HullMotion = { ...REST };
  private readonly mats: Record<'gem' | 'film', THREE.MeshStandardMaterial> & { glow: THREE.MeshBasicMaterial };
  private readonly hue = new THREE.Color();

  constructor(
    private readonly skiff: PlayerSkiff,
    private readonly audio: AudioEngine,
    sun: THREE.Vector3,
  ) {
    this.mats = { gem: skiff.gem.clone(), film: skiff.film.clone(), glow: new THREE.MeshBasicMaterial() };
    this.husk = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uHeat: { value: 0 }, uGone: { value: 0 }, uFine: { value: 1 }, uHue: { value: this.hue }, uSun: { value: sun } },
        vertexShader: `varying vec3 vP, vN; uniform float uFine;
          void main(){ vP = position * uFine; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        // broken into cells: the light comes through between them, and they go one after another
        fragmentShader: `varying vec3 vP, vN; uniform float uHeat, uGone; uniform vec3 uHue, uSun;
          vec3 h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
          void main(){
            vec3 p = vP + .12 * sin(vP.yzx * 3.1), c = floor(p); float a = 9., b = 9.; vec3 id = c;
            for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) {
              vec3 g = c + vec3(x, y, z), o = g + h3(g) - p; float d = dot(o, o);
              if (d < a) { b = a; a = d; id = g; } else if (d < b) b = d;
            }
            vec3 k = h3(id + 7.); float rim = sqrt(b) - sqrt(a);
            if (k.x < uGone) discard;
            vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
            float sun = max(0., dot(n, normalize((viewMatrix * vec4(uSun, 0.)).xyz))), up = .5 + .5 * n.y;
            vec3 stone = mix(vec3(.42, .37, .3), vec3(.66, .58, .46), k.y) * (.75 + .25 * smoothstep(.0, .5, fract(k.z * 7. + p.y * 2.)));
            vec3 q = stone * (vec3(.7, .74, .82) * (.5 + .7 * up) + vec3(2., 1.7, 1.25) * sun);
            q *= mix(.45, 1., smoothstep(.0, .12, rim));
            q += (uHue * 2.6 + .5) * smoothstep(.015 + .075 * uHeat, 0., rim) * uHeat;
            gl_FragColor = vec4(q, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    // a ring of carved gold behind it, and a soft shade in that, so that it stands out from a bright sky
    this.ring = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uDrawn: { value: 0 }, uFade: { value: 1 }, uOpen: { value: 0 }, uHue: { value: this.hue } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `varying vec2 vP; uniform float uDrawn, uFade, uOpen; uniform vec3 uHue;
          float band(float r, float at, float w){ float f = fwidth(r); return smoothstep(w + f, w, abs(r - at)); }
          void main(){
            float r = length(vP), a = atan(vP.x, vP.y) / 6.2831853 + .5, on = step(abs(a - .5) * 2., uDrawn),
              teeth = step(.32, abs(fract(a * 32.) - .5)) * band(r, .845, .022), gold = max(max(band(r, .905, .02), band(r, .785, .006)), teeth) * on;
            vec3 c = mix(vec3(.95, .6, .17), uHue * 1.1 + .15, uOpen);
            float shade = .6 * smoothstep(.95, .1, r) * uDrawn;
            float al = max(gold, shade) * uFade;
            if (al < .004) discard;
            gl_FragColor = vec4(mix(vec3(.02, .018, .03), c, gold / max(.001, max(gold, shade))), al);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1).scale(1, 0.5, 0.75), new THREE.MeshStandardMaterial({ color: 0xcbbda3, roughness: 0.9, flatShading: true }), BITS);
    this.ring.renderOrder = 8;
    this.husk.renderOrder = this.bits.renderOrder = 9;
    for (const o of [this.ring, this.husk, this.bits]) o.frustumCulled = false;
    this.turn.add(this.husk);
    this.root.add(this.ring, this.turn, this.bits);
    this.root.visible = false;
  }
  /** Makes what a ship's skin needs, before the moment it is won. Returns what has to go to the graphics card, or null if it was there already. */
  prepare(k: ChassisId) {
    if (this.casts.has(k)) return null;
    const h = this.skiff.hullOf(k, 'relic'),
      shape = statue(h),
      box = new THREE.Box3().setFromBufferAttribute(shape.attributes.position as THREE.BufferAttribute),
      mid = box.getCenter(V());
    h.dress();
    this.casts.set(k, { shape, mid, r: box.getSize(V()).length() / 2 });
    return [h.group, this.root];
  }
  /** `wait`: seconds until it begins. */
  show(k: ChassisId, wait = 0) {
    this.end();
    this.prepare(k);
    this.kind = k;
    this.t = -wait;
  }
  /** Gives back what it has borrowed, now. One that is still to come still does. */
  yield() {
    if (this.hull) this.end();
  }
  /** Puts it all away, finished or not. */
  end() {
    if (this.kind === null) return;
    this.kind = null;
    this.root.visible = false;
    for (const [o, m, order, shadow] of this.worn) {
      o.material = m;
      o.renderOrder = order;
      o.castShadow = shadow;
    }
    this.worn.length = 0;
    const g = this.hull?.group;
    if (g && g.parent === this.turn) {
      this.from!.add(g);
      g.visible = this.was;
    }
    this.hull = null;
  }
  /** Takes the real hull for as long as this lasts. At home it may be standing in its ship's place. */
  private borrow(k: ChassisId) {
    const h = (this.hull = this.skiff.hullOf(k, 'relic')),
      { shape, mid, r } = this.casts.get(k)!,
      { gem, film, glow } = this.skiff,
      [x, y, z] = CHASSIS_CONFIGS[k].glow,
      top = Math.max(x, y, z),
      mine = this.hue.setRGB(x / top, y / top, z / top),
      { mats } = this;
    // the colours the ship has when it is flown
    mats.gem.color.setRGB(0.04 + mine.r * 0.5, 0.04 + mine.g * 0.5, 0.04 + mine.b * 0.5);
    mats.gem.emissive.copy(mine).multiplyScalar(0.07);
    mats.film.color.copy(mine).lerp(_white, 0.22);
    mats.film.emissive.copy(mats.gem.emissive).multiplyScalar(3);
    mats.glow.color.copy(mine).multiplyScalar(1.5);
    this.from = h.group.parent;
    this.was = h.group.visible;
    this.turn.add(h.group);
    const lent = new Map<THREE.Material | THREE.Material[], THREE.Material>([
      [gem, mats.gem],
      [film, mats.film],
      [glow, mats.glow],
    ]);
    h.group.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      this.worn.push([o, o.material, o.renderOrder, o.castShadow]);
      o.material = lent.get(o.material) ?? o.material;
      o.renderOrder = 9;
      o.castShadow = false;
    });
    for (const p of h.pods) p.fm.uniforms.uL.value = 0; // it isn't under way
    this.husk.geometry = shape;
    this.husk.material.uniforms.uFine.value = 4.2 / r;
    this.mid.copy(mid); // it turns about its own middle
    this.size = 1 / r;
    for (const b of this.fly) {
      const a = shape.attributes.position,
        i = Math.floor(Math.random() * a.count);
      b.at.fromBufferAttribute(a as THREE.BufferAttribute, i).sub(mid).divideScalar(r);
      b.v.copy(b.at).normalize().multiplyScalar(rand(0.8, 2.6));
      b.v.y += rand(0.2, 1.1);
      b.v.z = Math.min(b.v.z, 0.4); // none in the face
      b.spin.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
      b.size = rand(0.035, 0.09);
    }
    this.audio.unveil(BREAK);
  }
  private readonly mid = V();
  private size = 1;
  /** `dt` is real time: a win may slow everything else down. */
  update(dt: number, cam: THREE.PerspectiveCamera) {
    const k = this.kind;
    if (k === null) return;
    const t = (this.t += dt);
    if (t < 0) return;
    if (!this.hull) {
      if (this.skiff.wears(k, 'relic')) return this.end(); // put on already: there is nothing left to show
      this.borrow(k);
    }
    const h = this.hull!;
    if (t >= END || h.group.parent !== this.turn) return this.end(); // its place at home, or the ship itself, may want it back
    const { root, turn, husk, ring, bits, still } = this,
      high = Math.tan((cam.fov * Math.PI) / 360) * AWAY,
      wide = high * cam.aspect,
      r = Math.min(0.68 * wide, 0.45 * high),
      up = cam.aspect < 1 ? 0.45 : 0.48,
      come = smooth(0, 0.32, t),
      heat = smooth(CRACK, BREAK, t),
      open = smooth(BREAK, BREAK + 0.45, t),
      go = clamp((t - GO) / (END - GO), 0, 1);
    root.visible = true;
    root.position.set(0, high * up, -AWAY).applyQuaternion(cam.quaternion).add(cam.position);
    root.quaternion.copy(cam.quaternion);
    root.scale.setScalar(r);
    // from the front, round to where it is going, and off
    const s = this.size * lerp(0.6, 1, come) * (1 + 0.12 * Math.sin(Math.PI * smooth(BREAK, BREAK + 0.3, t))),
      off = CALM ? 0 : go * go,
      shake = CALM ? 0 : heat * (1 - open) * 0.025;
    turn.rotation.set(0.72 - 0.5 * go, lerp(2.5, 0.25, smooth(BREAK - 0.1, GO + 0.1, t)) * (1 - go), 0.12 * Math.sin(t * 2.1) * open, 'XYZ');
    turn.scale.setScalar(s * (CALM ? 1 - go : 1));
    turn.position.copy(this.mid).multiplyScalar(-s).applyEuler(turn.rotation);
    turn.position.x += Math.sin(t * 71) * shake;
    turn.position.y += Math.sin(t * 93) * shake + off * 5 + 0.05 * Math.sin(t * 2.6) * open;
    turn.position.z -= off * 46;
    turn.visible = go < 0.98;
    husk.visible = open < 1;
    husk.material.uniforms.uHeat.value = heat;
    husk.material.uniforms.uGone.value = smooth(BREAK - 0.02, BREAK + 0.22, t);
    h.group.visible = t > BREAK - 0.04;
    still.t = t;
    still.dt = dt;
    still.pace = 0.35 * open + 0.65 * go;
    still.boost = go;
    h.flex(still);
    const u = ring.material.uniforms;
    u.uDrawn.value = smooth(0, 0.42, t);
    u.uOpen.value = heat * (1 - 0.8 * open);
    u.uFade.value = come * (1 - smooth(GO - 0.2, GO + 0.25, t));
    ring.scale.setScalar(0.86 + 0.07 * Math.sin(Math.PI * open) + 0.5 * go);
    ring.position.set(0, (0.9 * high * up) / AWAY, -0.9); // straight behind it, seen from the lens
    ring.rotation.z = -t * 0.25;
    bits.visible = t > BREAK && t < BREAK + 1.1;
    if (!bits.visible) return;
    const b = t - BREAK;
    this.fly.forEach((q, i) => {
      _at.copy(q.at).addScaledVector(q.v, b);
      _at.y -= 2.6 * b * b;
      _turn.setFromEuler(_e.set(q.spin.x * b, q.spin.y * b, q.spin.z * b));
      bits.setMatrixAt(i, _m.compose(_at, _turn, _s.setScalar(q.size * smooth(1.1, 0.5, b))));
    });
    bits.instanceMatrix.needsUpdate = true;
  }
}
const _white = new THREE.Color(1, 1, 1),
  _at = V(),
  _s = V(),
  _e = new THREE.Euler(),
  _turn = new THREE.Quaternion(),
  _m = new THREE.Matrix4();
