/* SKYHENGE GUARDIANS / icecoral.ts
   What of the reef stands over the ice: the sea froze as it was, and its corals with it, out on the floes in thickets and on every block and wall. They keep a little of their
   colour under the glaze, and the blizzard has plastered snow on the side it comes from. They are brittle. A ship goes straight through one, a shot breaks it, and
   neither does any harm; it stands again when one comes back. */
import * as THREE from 'three';
import { TAU, clamp, rand, seeded, smooth } from './config';
import { along, middle, spot } from './icefield';
import { BLOW, GL_AIRY, SEA } from './icelook';
import { clearOfStones } from './icestones';
import { fan, head, staghorn } from './icereef';
import { Mould, noise } from './icework';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { Cut, Fn, Hard } from './icework';
import type { Making } from './making';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/* ---- the round ones are cut like the ice is, six times as large as they are needed ---- */
const BIG = 6;
const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Barrels, open at the top, that lean away from one another. */
const barrels = (): Cut => {
  const q = seeded(14),
    all = Array.from({ length: 7 }, (_, i) => {
      const a = i * 2.4 + 0.5,
        r = 5.2 * Math.sqrt(i),
        high = (i ? 13 + q() * 13 : 31) * (1 - i * 0.03),
        l = 0.1 + 0.05 * i;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, lx: Math.cos(a) * l * (i ? 1 : 0), lz: Math.sin(a) * l * (i ? 1 : 0), high, r: 3.1 + q() * 1.5, by: q() * 9 };
    });
  const f: Fn = (x, y, z) => {
    let d = 1e3;
    for (const t of all) {
      const k = clamp(y / t.high, 0, 1),
        dx = x - t.x - t.lx * y - 0.9 * Math.sin(y * 0.16 + t.by),
        dz = z - t.z - t.lz * y,
        R = t.r * (0.62 + 0.62 * Math.sin(0.5 + k * 1.9) + 0.16 * k ** 6),
        rim = R * (1 + 0.05 * Math.sin(Math.atan2(dz, dx) * 9 + t.by) + 0.035 * Math.sin(y * 1.1 + t.by)),
        h = Math.hypot(dx, dz),
        out = Math.max(h - rim, y - t.high, -6 - y);
      d = melt(d, Math.max(out, Math.min(y - t.high * 0.35, 1e3) > 0 ? R * 0.66 - h : -1e3), 1.6);
    }
    return d;
  };
  return { lo: [-22, -5, -22], hi: [22, 34, 22], cell: 1.25, f };
};
/** Tables, one over the other, each thick enough to stand on. */
const tables = (): Cut => {
  const tiers = [[0, 9, 0, 13, 0.3], [4, 17, -3, 16.5, 2], [-4, 25, 2, 11.5, 4]];
  const f: Fn = (x, y, z) => {
    let d = 1e3;
    for (const [cx, cy, cz, R, by] of tiers) {
      const dx = x - cx,
        dz = z - cz,
        r = Math.hypot(dx, dz),
        a = Math.atan2(dz, dx),
        u = r / R,
        edge = R * (1 + 0.11 * Math.sin(a * 5 + by) + 0.06 * Math.sin(a * 11 + by * 3)),
        top = cy + 1.8 * u * u + 0.5 * Math.sin(dx * 0.7 + by) * Math.sin(dz * 0.7),
        thick = 2.7 - 1.5 * u;
      d = melt(d, Math.max(Math.abs(y - top + thick * 0.5) - thick * 0.5, r - edge) * 0.85, 1.2);
      // and what holds it up
      const k = clamp((y + 5) / (cy + 5), 0, 1);
      d = melt(d, Math.max(Math.hypot(x - cx * k, z - cz * k) - (2.1 + 4.2 * k ** 5 + 1.6 * (1 - k) ** 2), y - cy), 2.4);
    }
    return d;
  };
  return { lo: [-21, -5, -21], hi: [24, 30, 21], cell: 1.25, f };
};
/** A brain: round, in folds. */
const brain = (): Cut => ({
  lo: [-14, -5, -14],
  hi: [14, 15, 14],
  cell: 0.95,
  f: (x, y, z) => {
    const l = Math.hypot(x, y * 1.12, z) || 1,
      n = noise((x / l) * 2.1 + 5, (y / l) * 2.1, (z / l) * 2.1) * 6 + noise((x / l) * 5 + 1, (y / l) * 5, (z / l) * 5) * 1.3;
    return (l - 11.6 - 1.1 * Math.abs(Math.sin(n * 3.1)) ** 0.7) * 0.8;
  },
});
/** A head of knobs on short stalks. */
const knobs = (): Cut => {
  const q = seeded(77),
    at = Array.from({ length: 26 }, (_, i) => {
      const e = Math.acos(1 - ((i + 0.5) / 26) * 1.05),
        a = i * 2.4,
        r = 11 + q() * 5;
      return [Math.sin(e) * Math.cos(a) * r, Math.cos(e) * r * 0.95 + 2, Math.sin(e) * Math.sin(a) * r, 2.3 + q() * 1.5];
    });
  const f: Fn = (x, y, z) => {
    let d = Math.hypot(x, y, z) - 7;
    for (const [a, b, c, r] of at) {
      const k = clamp((x * a + y * b + z * c) / (a * a + b * b + c * c), 0, 1);
      d = melt(d, Math.hypot(x - a * k, y - b * k, z - c * k) - r * (0.55 + 0.45 * k ** 3), 1.5);
    }
    return d;
  };
  return { lo: [-20, -5, -20], hi: [20, 21, 20], cell: 1.25, f };
};
/** Muted, as anything is under ice. */
const TONES = [0xa84a52, 0xb06a2c, 0x5d3c80, 0x2c7d76, 0xb3a078, 0x9c3f6c].map(h => new THREE.Color(h)),
  /** Those out on the ice are seen from this far off, and the small ones on the blocks from this far. */
  FAR = 400,
  NEAR = 180,
  MOST = 56, // of a kind, drawn at once
  MOUND = 6,
  BITS = 180;
interface Stand {
  readonly s: number;
  readonly kind: number;
  readonly m: THREE.Matrix4;
  readonly tone: THREE.Color;
  /** The middle of it, and how near to that it breaks. */
  readonly mid: THREE.Vector3;
  readonly r: number;
  readonly far: number;
  /** It is down in the water. */
  readonly deep: boolean;
  whole: boolean;
}
interface Kind {
  readonly mesh: THREE.InstancedMesh;
  readonly tone: THREE.InstancedBufferAttribute;
  readonly mid: THREE.Vector3;
  readonly r: number;
}

export class IceCoral {
  readonly root = new THREE.Group();
  readonly all: Stand[] = [];
  private readonly kinds: Kind[] = [];
  private near: Stand[] = [];
  private from = 1e9;
  private dealt = false;
  private rang = 0;
  private bits!: { from: THREE.InstancedBufferAttribute; go: THREE.InstancedBufferAttribute; tone: THREE.InstancedBufferAttribute; next: number };

  constructor(
    private readonly field: Icefield,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    /** How high the bed is under the ice, and where along the way anybody gets to see it. */
    private readonly bed: (x: number, z: number) => number,
    private readonly dives: readonly (readonly [from: number, to: number])[],
  ) {}
  *raise(): Making<void> {
    const q = seeded(3131),
      { field } = this;
    // antlers, tables, a fan, barrels, a brain, knobs, and the snow they stand in. And all but the last once more with fewer sides, for the small ones
    const shapes: THREE.BufferGeometry[][] = [[staghorn(q, 7, 1.45), staghorn(seeded(5), 4, 1.45)], [], [fan(q, 5, 1.9), fan(seeded(6), 3, 1.9)], [], [], [], [head()]];
    yield;
    for (const [kind, cut] of [[1, tables()], [3, barrels()], [4, brain()], [5, knobs()]] as const) {
      shapes[kind] = (yield* Mould.cast(cut, [1, 2])).shapes;
      for (const g of shapes[kind]) {
        const n = g.attributes.position.count,
          tip = new Float32Array(n);
        // frost gathers on what is furthest out
        for (let i = 0; i < n; i++) tip[i] = smooth(0.55, 1, g.attributes.aIce.getX(i));
        g.setAttribute('aTip', new THREE.BufferAttribute(tip, 1));
        g.scale(1 / BIG, 1 / BIG, 1 / BIG);
      }
    }
    for (const [i, g] of [...shapes.map(s => s[0]), ...shapes.slice(0, MOUND).map(s => s[1])].entries()) {
      if (!g.attributes.aIce) {
        const t = g.attributes.aTip;
        g.setAttribute('aIce', new THREE.BufferAttribute(Float32Array.from({ length: t.count * 2 }, (_, j) => (i === MOUND ? 1 : 0.5 + 0.5 * t.getX(j >> 1))), 2));
      }
      const tone = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4),
        mesh = new THREE.InstancedMesh(g, this.skin(i === MOUND), MOST);
      g.setAttribute('aTone', tone);
      g.computeBoundingSphere();
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
      this.kinds.push({ mesh, tone, mid: g.boundingSphere!.center.clone(), r: g.boundingSphere!.radius });
      yield;
    }
    let deep = false;
    const o = new THREE.Object3D(),
      put = (kind: number, size: number, c: THREE.Color, far: number) => {
        o.scale.setScalar(size);
        if (kind === MOUND) o.scale.y = 2.6;
        else if (far === NEAR) kind += MOUND + 1;
        o.updateMatrix();
        const k = this.kinds[kind];
        this.all.push({ s: along(o.position.z), kind, m: o.matrix.clone(), tone: c, mid: k.mid.clone().applyMatrix4(o.matrix), r: k.r * size * 0.66, far, deep, whole: true });
      },
      hue = () => TONES[(q() * TONES.length) | 0];
    // thickets, out on the floes
    for (let s = 110, side = 1; s < 5160; s += 26 + q() * 26, side = -side) {
      const a = side * (24 + q() * 92),
        p = spot(s, a, 0);
      if (!clearOfStones(p, 16) || field.gates.some(g => Math.abs(g.s - s) < 60) || (s > 3000 && s < 4200 && Math.abs(a) > 62)) continue;
      const wide = 10 + q() * 9,
        main = hue();
      if (field.ice.gap(p.clone().setY(SEA + 6), wide + 5) < wide) continue;
      o.position.copy(p);
      o.rotation.set(0, q() * TAU, 0);
      o.position.y -= 0.3;
      put(MOUND, wide * 1.5, main, FAR);
      for (let i = 0, n = 4 + q() * 5; i < n; i++) {
        const b = q() * TAU,
          u = i ? wide * (0.35 + 0.6 * q()) : 0,
          kind = i ? (q() * 6) | 0 : [0, 2, 3, 1][(q() * 4) | 0],
          size = i ? 1.4 + q() * 2 : 3.4 + q() * 2.6;
        o.position.set(p.x + Math.cos(b) * u, SEA + 0.5, p.z + Math.sin(b) * u);
        // all of it leans the way the wind goes
        o.rotation.set(0.05 + q() * 0.16, q() * TAU, (q() - 0.6) * 0.2);
        put(kind, size, q() < 0.6 ? main : hue(), FAR);
      }
    }
    yield;
    // and on the blocks, wherever there is a face that one goes by
    for (const b of field.ice.blocks) {
      const { id } = b.mould,
        off = b.at.x - middle(along(b.at.z));
      if (Math.abs(b.at.y - SEA) > 3 || b.vel.lengthSq() || ['fang', 'pillar', 'blades', 'slab', 'rubble'].includes(id) || Math.abs(off) > 300) continue;
      const g = b.mould.shapes[0],
        v = g.attributes.position,
        n = g.attributes.normal,
        main = hue();
      for (let i = 0, got = 0; i < 90 && got < (id === 'crag' || id === 'gate' ? 20 : 13); i++) {
        const j = (q() * v.count) | 0;
        _n.fromBufferAttribute(n, j).applyQuaternion(b.q);
        b.world(_p.fromBufferAttribute(v, j));
        // not where it would be in the dark under something, nor where nobody sees it
        if (_n.y < -0.25 || _n.z < -0.35 || _p.y < SEA + 3 || (_p.x - b.at.x) * off > b.reach * 0.3 * Math.abs(off)) continue;
        got++;
        const kind = [0, 1, 1, 2, 3, 4, 4, 5, 5][(q() * 9) | 0];
        o.position.copy(_p).addScaledVector(_n, -0.5);
        o.quaternion.setFromUnitVectors(UP, _n.addScaledVector(UP, 0.55).normalize()).multiply(_q.setFromAxisAngle(UP, q() * TAU));
        put(kind, 1 + q() * q() * 2.4, q() < 0.65 ? main : hue(), NEAR);
      }
    }
    yield;
    // and down on the bed, far larger, where nothing ever broke them
    deep = true;
    for (const [from, to] of this.dives)
      for (let s = from; s < to; s += 9 + q() * 8) {
        const p = spot(s, (q() - 0.5) * 210, 0),
          main = hue();
        for (let i = 0, n = 1 + q() * 3; i < n; i++) {
          o.position.set(p.x + (i ? (q() - 0.5) * 26 : 0), 0, p.z + (i ? (q() - 0.5) * 26 : 0));
          o.position.y = this.bed(o.position.x, o.position.z) - 1;
          const size = Math.min(3 + q() * 5, (SEA - 12 - o.position.y) / 6);
          o.rotation.set((q() - 0.5) * 0.35, q() * TAU, (q() - 0.5) * 0.35);
          put((q() * 6) | 0, size, q() < 0.6 ? main : hue(), FAR);
        }
      }
    this.all.sort((a, b) => a.s - b.s);
    yield;
    this.root.add(this.shards());
  }
  private skin(mound: boolean) {
    return new THREE.ShaderMaterial({
      uniforms: this.field.air.u,
      side: THREE.DoubleSide,
      vertexShader: 'attribute float aTip; attribute vec2 aIce; attribute vec4 aTone; varying vec3 vO, vN, vP; varying vec4 vC; varying float vT, vA; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vO = w.xyz; vP = position; vA = aIce.x; mat3 m = mat3(instanceMatrix); vN = m * (normal / vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]))); vC = aTone; vT = aTip; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        varying vec3 vO, vN, vP; varying vec4 vC; varying float vT, vA; ${GL_AIRY} uniform sampler2D uPage; uniform vec4 uShip;
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vO); if (dot(N, V) < 0.) N = -N; vec3 A = abs(N); float s = vC.a;
          float g = texture2D(uPage, vO.xz * .11 + vO.y * .07).r, f = texture2D(uPage, vO.xy * .16 + vO.z * .09).r, pit = smoothstep(.36, .60, texture2D(uPage, vP.xy * .33 + vP.z * .21).r);
          float F = pow(1. - clamp(dot(N, V), 0., 1.), 3.), top = smoothstep(.34, .74, N.y + (g - .5) * .9), blown = smoothstep(.25, .85, dot(N, ${wind}) + (f - .5) * 1.5);
          vec3 light = mix(vec3(.20, .26, .31), vec3(.70, .76, .82), smoothstep(-.75, .95, N.y)) * mix(.22, 1., vA);
          vec3 c = vC.rgb * (.40 + .75 * pit) * (.7 + .6 * g) * light * 2.3; c = mix(c, vec3(.12, .30, .34) * light * 1.7, .20 + .2 * f); // glazed
          c = mix(c, vec3(.82, .90, .96) * light, smoothstep(.45, 1., vT) * .62); // frost at the tips
          vec3 R = reflect(-V, N); R.y = abs(R.y); c += skyAt(R, 3.) * (.05 + .5 * F);
          c = mix(c, vec3(.90, .94, 1.) * light * (.86 + .3 * f), ${mound ? '.93' : 'clamp(top * .95 + blown * .85, 0., 1.)'});
          c *= mix(.72, 1., smoothstep(${(SEA - 1).toFixed(1)}, ${(SEA + 7).toFixed(1)}, vO.y)); c += vec3(.95, .80, .55) * uShip.w * smoothstep(26., 2., length(uShip.xyz - vO)) * .14;
          gl_FragColor = vec4(hazed(c, vO), 1.);
        }`,
    });
  }
  /** What one of them breaks into. */
  private shards() {
    const g = new THREE.CylinderGeometry(0.3, 0.52, 2.6, 5),
      at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(BITS * n), n).setUsage(THREE.DynamicDrawUsage),
      from = at(4),
      go = at(4),
      tone = at(3),
      m = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: this.field.air.u,
          vertexShader: /* glsl */ `
            attribute vec4 aFrom, aGo; attribute vec3 aHue; uniform float uTime; varying vec3 vO, vN, vC;
            void main(){ float t = uTime - aFrom.w, k = fract(aGo.w * 7.3), a = t * (3. + 9. * k); vec3 x = normalize(vec3(k, fract(aGo.w * 3.1), fract(aGo.w * 13.7)) - .48), p = position * (.5 + 1.2 * aGo.w) * step(t, 3.) * step(.001, aFrom.w), n = normal; float c = cos(a), s = sin(a);
              p = p * c + cross(x, p) * s + x * dot(x, p) * (1. - c); n = n * c + cross(x, n) * s + x * dot(x, n) * (1. - c); vO = aFrom.xyz + aGo.xyz * t + p; vO.y -= 21. * t * t; vO.xz += vec2(${(BLOW.x * 0.3).toFixed(1)}, ${(BLOW.z * 0.3).toFixed(1)}) * t * t * .5; if (vO.y < ${(SEA - 3).toFixed(1)}) vO.y = ${(SEA - 300).toFixed(1)}; vN = n; vC = aHue; gl_Position = projectionMatrix * viewMatrix * vec4(vO, 1.); }`,
          fragmentShader: `varying vec3 vO, vN, vC; ${GL_AIRY} void main(){ vec3 N = normalize(vN); gl_FragColor = vec4(hazed(mix(vC, vec3(.62, .74, .80), .4) * (.45 + .45 * N.y + .25), vO), 1.); }`,
        }),
        BITS,
      );
    g.setAttribute('aFrom', from);
    g.setAttribute('aGo', go);
    g.setAttribute('aHue', tone);
    m.frustumCulled = false;
    this.bits = { from, go, tone, next: 0 };
    return m;
  }
  reset() {
    for (const c of this.all) c.whole = true;
    this.from = 1e9;
  }
  /** Hands over those round the ship. */
  private deal(s: number) {
    this.from = s;
    this.dealt = this.field.below;
    this.near = [];
    const n = this.kinds.map(() => 0);
    const { below } = this.field;
    for (const c of this.all) {
      if (c.deep !== below || c.s < s - 90 || c.s > s + FAR) continue;
      if (c.s > s + c.far) continue;
      if (c.kind !== MOUND && c.whole) this.near.push(c);
      if (!c.whole) continue;
      // further off, with fewer sides
      const kind = c.kind < MOUND && c.s > s + (below ? 24 : 50) ? c.kind + MOUND + 1 : c.kind;
      if (n[kind] >= MOST) continue;
      const k = this.kinds[kind],
        i = n[kind]++;
      k.mesh.setMatrixAt(i, c.m);
      k.tone.setXYZW(i, c.tone.r, c.tone.g, c.tone.b, (c.s * 0.37) % 1);
    }
    this.kinds.forEach((k, i) => {
      k.mesh.count = n[i];
      k.mesh.instanceMatrix.needsUpdate = k.tone.needsUpdate = true;
    });
  }
  update(dt: number, k: PlayerSkiff) {
    const s = along(k.pos.z);
    this.rang -= dt;
    if (Math.abs(s - this.from) > 14 || this.dealt !== this.field.below) this.deal(s);
    if (k.dead) return;
    for (const c of this.near) if (c.whole && c.mid.distanceToSquared(k.pos) < (c.r + 1.4) ** 2) this.break(c, k.vel);
  }
  /** One of them that is there, for a shot. */
  private at(x: number, y: number, z: number, more = 0) {
    return this.near.find(c => c.whole && (c.mid.x - x) ** 2 + (c.mid.y - y) ** 2 + (c.mid.z - z) ** 2 < (c.r + more) ** 2);
  }
  solid(x: number, y: number, z: number) {
    return !!this.at(x, y, z);
  }
  chip(x: number, y: number, z: number) {
    const c = this.at(x, y, z, 1.5);
    if (c) this.break(c, _v.set(0, 0, -20));
    return !!c;
  }
  /** Something goes by at `p`, as thick as `r` and as fast as `v`. */
  swept(p: THREE.Vector3, r: number, v: THREE.Vector3) {
    for (const c of this.near) if (c.whole && c.mid.distanceToSquared(p) < (c.r * 0.8 + r) ** 2) this.break(c, v);
  }
  /** What stood on a block goes with it. */
  felled(b: Hard, p: THREE.Vector3) {
    for (const c of this.near) if (c.whole && c.mid.distanceToSquared(b.mid) < (b.reach + c.r) ** 2 && b.far(c.mid) < 1.5 + c.r * 0.6) this.break(c, _v.subVectors(c.mid, p).setLength(16));
  }
  blown(p: THREE.Vector3, R: number) {
    for (const c of this.near) if (c.whole && c.mid.distanceTo(p) < R + c.r) this.break(c, _v.subVectors(c.mid, p).setLength(34));
  }
  private break(c: Stand, v: THREE.Vector3) {
    c.whole = false;
    this.from = 1e9;
    const { fx, bits } = this,
      { x, y, z } = c.mid,
      now = this.field.air.u.uTime.value,
      n = Math.round(6 + Math.min(16, c.r * 1.5));
    for (let i = 0; i < n; i++) {
      const j = (bits.next = (bits.next + 1) % BITS),
        a = rand(TAU),
        b = rand(4, 22);
      bits.from.setXYZW(j, x + rand(-0.6, 0.6) * c.r, y + rand(-0.7, 0.7) * c.r, z + rand(-0.6, 0.6) * c.r, now);
      bits.go.setXYZW(j, v.x * rand(0.3, 0.8) + Math.cos(a) * b, v.y * 0.3 + rand(-2, 22), v.z * rand(0.3, 0.8) + Math.sin(a) * b, rand(0.15, 1) * smooth(0, 9, c.r));
      bits.tone.setXYZ(j, c.tone.r, c.tone.g, c.tone.b);
    }
    bits.from.needsUpdate = bits.go.needsUpdate = bits.tone.needsUpdate = true;
    for (let i = 0; i < 5; i++) fx.puff(x + rand(-0.5, 0.5) * c.r, y + rand(-0.5, 0.5) * c.r, z + rand(-0.5, 0.5) * c.r, v.x * 0.25 + rand(-6, 6), rand(-2, 8), v.z * 0.25 + rand(-6, 6), rand(0.5, 1.1), 1.2 + c.r * 0.5, 0.78, 0.85, 0.9);
    if (this.rang > 0) return;
    this.rang = 0.07;
    this.audio.coralSnap(x, z, smooth(2, 16, c.r));
  }
}
const wind = `vec3(${BLOW.clone().multiplyScalar(-1).normalize().toArray().map(v => v.toFixed(3)).join(',')})`,
  UP = V(0, 1, 0),
  _p = V(),
  _n = V(),
  _v = V(),
  _q = new THREE.Quaternion();
