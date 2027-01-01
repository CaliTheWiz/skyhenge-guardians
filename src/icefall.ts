/* SKYHENGE GUARDIANS / icefall.ts
   What is loose on the ice: icicles under every arch and lip, and the snow that lies on top. Both come down when a ship goes by close or fast, when a bomb goes off, and where a
   shot lands. None of it hurts, and an icicle grows again by the time one comes back. */
import * as THREE from 'three';
import { TAU, rand, seeded, smooth } from './config';
import { GL_AIRY, SEA } from './icelook';
import { Block } from './icework';
import type { AudioEngine } from './audio';
import type { PlayerSkiff } from './entities';
import type { Icefield } from './icefield';
import type { IceWave } from './icewave';
import type { Mould } from './icework';
import type { Making } from './making';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How many hang under one of each shape, and how high over its foot they begin. */
const HUNG: Partial<Record<string, readonly [n: number, from: number]>> = { arch: [34, 24], wave: [26, 26], gate: [16, 50], stack: [7, 18], tower: [5, 20], hulk: [5, 20] };
const PULL = 46,
  MOST = 620, // drawn at once
  GROWS = 24; // seconds until one is there again

export class Icefall {
  mesh!: THREE.InstancedMesh;
  private drop!: THREE.InstancedBufferAttribute;
  /** All of them, along the way. `slot` is which of those that are drawn it is, or -1: only the ones that are near go to the graphics card. */
  private readonly all: { readonly m: THREE.Matrix4; readonly at: THREE.Vector3; readonly long: number; fell: number; lands: number; slot: number }[] = [];
  private from = 1e9;
  /** Where snow lies on each shape, in its own measure. */
  private readonly tops = new Map<Mould, THREE.Vector3[]>();
  private shedT = 0;
  private rang = 0;

  constructor(
    private readonly field: Icefield,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly wave: IceWave,
  ) {}
  *raise(): Making<void> {
    const q = seeded(606),
      { field } = this,
      o = new THREE.Object3D(),
      under = new Map<Mould, THREE.Vector3[]>();
    for (const b of field.ice.blocks) {
      if (this.tops.has(b.mould)) continue;
      // every face that looks down has room for an icicle, and every one that looks up has snow on it
      const g = b.mould.shapes[1] ?? b.mould.shapes[0],
        p = g.attributes.position,
        n = g.attributes.normal,
        down: THREE.Vector3[] = [],
        up: THREE.Vector3[] = [],
        low = HUNG[b.mould.id]?.[1] ?? 1e9;
      for (let i = 0; i < p.count; i++) {
        if (n.getY(i) < -0.62 && p.getY(i) > low) down.push(V().fromBufferAttribute(p, i));
        else if (n.getY(i) > 0.6 && p.getY(i) > 12) up.push(V().fromBufferAttribute(p, i));
      }
      const some = (a: THREE.Vector3[], k: number) => (a.length <= k ? a : Array.from({ length: k }, () => a[(q() * a.length) | 0]));
      under.set(b.mould, some(down, 400));
      this.tops.set(b.mould, some(up, 160));
      yield;
    }
    const tuft = (p: THREE.Vector3, big: number) => {
      for (let j = 0, m = 1 + q() * 3; j < m; j++) {
      // in tufts, the longest in the middle
      const long = (2.4 + 4.6 * big) * (j ? 0.3 + q() * 0.4 : 1);
      o.position.set(p.x + (j ? (q() - 0.5) * 2.4 : 0), p.y + 0.9, p.z + (j ? (q() - 0.5) * 2.4 : 0));
      o.rotation.set((q() - 0.5) * 0.12, q() * TAU, (q() - 0.5) * 0.12);
      o.scale.set(0.28 + long * 0.075, long, 0.28 + long * 0.075);
      o.updateMatrix();
      this.all.push({ m: o.matrix.clone(), at: o.position.clone(), long, fell: -1e3, lands: 0, slot: -1 });
    }
    };
    this.wave.drips((p, size) => tuft(p, size));
    for (const b of field.ice.blocks) {
      const n = HUNG[b.mould.id]?.[0] ?? 0,
        from = under.get(b.mould)!;
      if (!n || !from.length || Math.abs(b.at.y - SEA) > 4 || b.at.z > 100 || Math.abs(b.at.x) > 420) continue;
      for (let i = 0; i < n * b.size; i++) {
        const p = b.world(V().copy(from[(q() * from.length) | 0])),
          big = (q() * q() * 1.3 + 0.35) * b.size;
        tuft(p, big);
      }
    }
    yield;
    const g = new THREE.ConeGeometry(1, 1, 6, 4, true).rotateX(Math.PI).translate(0, -0.5, 0),
      p = g.attributes.position;
    // drawn out to a point, with a waist or two
    for (let i = 0; i < p.count; i++) {
      const y = -p.getY(i),
        k = (1 - y * 0.25) * (1 + 0.16 * Math.sin(y * 17)) * (1 + 0.5 * smooth(0.25, 0, y));
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    this.all.sort((a, b) => b.at.z - a.at.z);
    this.drop = new THREE.InstancedBufferAttribute(new Float32Array(MOST).fill(-1e3), 1);
    this.drop.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFell', this.drop);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: field.air.u,
        vertexShader: /* glsl */ `
          attribute float aFell; uniform float uTime; varying vec3 vO, vN; varying float vY;
          void main(){
            float t = uTime - aFell, grown = t < ${(GROWS - 6).toFixed(1)} ? 1. : smoothstep(${(GROWS - 6).toFixed(1)}, ${GROWS.toFixed(1)}, t); vec3 p = position; p *= aFell < -900. ? 1. : grown;
            vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.); if (t > 0. && t < ${(GROWS - 6).toFixed(1)}) { w.y -= ${(PULL / 2).toFixed(1)} * t * t; if (w.y < ${(SEA - 1).toFixed(1)}) w.y = ${(SEA - 200).toFixed(1)}; }
            vO = w.xyz; vN = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])))); vY = -position.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vO, vN; varying float vY; ${GL_AIRY} uniform vec4 uShip;
          void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vO); float F = pow(1. - clamp(dot(N, V), 0., 1.), 3.); vec3 R = reflect(-V, N); R.y = abs(R.y);
            vec3 c = mix(vec3(.46, .58, .70), vec3(.07, .25, .34), smoothstep(.0, .35, vY)) * (.55 + .35 * N.y + .25) + skyAt(R, 1.5) * (.12 + .8 * F) + vec3(.30, .52, .58) * F * .8; c += vec3(.95, .8, .55) * smoothstep(40., 4., length(uShip.xyz - vO)) * uShip.w * (.1 + .5 * F);
            gl_FragColor = vec4(hazed(c, vO), 1.); }`,
      }),
      MOST,
    );
    this.mesh.frustumCulled = false;
    field.root.add(this.mesh);
  }
  reset() {
    for (const i of this.all) i.fell = -1e3;
    this.from = 1e9;
  }
  /** Hands over those round `z`. */
  private deal(z: number) {
    this.from = z;
    let n = 0;
    for (const i of this.all) {
      i.slot = i.at.z > z + 110 || i.at.z < z - 540 || n >= MOST ? -1 : n++;
      if (i.slot < 0) continue;
      this.mesh.setMatrixAt(i.slot, i.m);
      this.drop.setX(i.slot, i.fell);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = this.drop.needsUpdate = true;
  }
  update(dt: number, k: PlayerSkiff) {
    const now = this.field.air.u.uTime.value;
    this.shedT -= dt;
    this.rang -= dt;
    if (Math.abs(k.pos.z - this.from) > 40) this.deal(k.pos.z);
    if (!k.dead && k.speed > 24) {
      this.loose(k.pos, 11 + k.speed * 0.07, 0.35);
      if (this.field.near < 15 && this.shedT < 0) {
        this.shedT = 0.16;
        this.shed(_a.copy(k.pos).addScaledVector(k.vel, 0.3), 24, 2, 0.8);
      }
    }
    // where one of them lands
    for (const i of this.all) {
      if (!i.lands || now < i.lands) continue;
      i.lands = 0;
      if (Math.abs(i.at.z - k.pos.z) > 200) continue;
      this.fx.puff(i.at.x, SEA + 0.5, i.at.z, rand(-3, 3), rand(3, 7), rand(-3, 3), rand(0.4, 0.8), rand(0.8, 1.8), 0.74, 0.86, 0.96);
      for (let n = 0; n < 3; n++) this.fx.spark(i.at.x, SEA + 0.6, i.at.z, rand(-12, 12), rand(6, 18), rand(-12, 12), rand(0.4, 0.8), rand(0.08, 0.16), 0.9, 1.7, 2, 42, 0.4);
    }
  }
  /** Icicles within `r` come down, one after the other. */
  private loose(p: THREE.Vector3, r: number, spread: number) {
    const now = this.field.air.u.uTime.value;
    let n = 0;
    for (const c of this.all) {
      if (Math.abs(c.at.z - p.z) > r || now - c.fell < GROWS || c.at.distanceToSquared(p) > r * r) continue;
      c.fell = now + rand(0, spread);
      c.lands = c.fell + Math.sqrt((2 * (c.at.y - c.long - SEA)) / PULL);
      if (c.slot >= 0) this.drop.setX(c.slot, c.fell);
      n++;
    }
    if (!n) return;
    this.drop.needsUpdate = true;
    if (this.rang > 0) return;
    this.rang = 0.22;
    this.audio.icicles(p.x, p.z, n);
  }
  /** Snow slides off whatever lies within `r` and over `p`. */
  private shed(p: THREE.Vector3, r: number, most: number, k: number) {
    let n = 0;
    this.field.ice.about(p, r, b => {
      if (!(b instanceof Block) || n >= most) return;
      const tops = this.tops.get(b.mould);
      if (!tops?.length) return;
      for (let i = 0; i < 14 && n < most; i++) {
        b.world(_b.copy(tops[(Math.random() * tops.length) | 0]));
        if (_b.distanceToSquared(p) > r * r * 2.2 || _b.y < p.y - 8) continue;
        n++;
        // a slab of it goes, and breaks up as it falls
        b.out(_b, _c).setY(0);
        for (let j = 0; j < 4; j++)
          this.fx.puff(_b.x + rand(-2.4, 2.4), _b.y + rand(-1, 1), _b.z + rand(-2.4, 2.4), _c.x * rand(3, 9) + rand(-2, 2), rand(-16, -4), _c.z * rand(3, 9) + rand(-2, 2), rand(0.9, 1.7) * (0.6 + 0.4 * k), rand(1.6, 3.8) * k, 0.72, 0.82, 0.95);
        for (let j = 0; j < 3; j++) this.fx.spark(_b.x, _b.y, _b.z, _c.x * 8 + rand(-5, 5), rand(-6, 3), _c.z * 8 + rand(-5, 5), rand(0.8, 1.5), rand(0.07, 0.15), 1, 1.3, 1.6, 26, 0.3);
      }
    });
    if (n) this.audio.snowSlide(p.x, p.z, 0.5 * k);
  }
  /** A shot has hit the ice, the sea or a stone. */
  chip(x: number, y: number, z: number) {
    _a.set(x, y, z);
    for (let n = 0; n < 4; n++) this.fx.spark(x, y, z, rand(-16, 16), rand(-4, 18), rand(-4, 20), rand(0.3, 0.7), rand(0.08, 0.18), 0.8, 1.7, 2.1, 38, 0.4);
    if (Math.random() < 0.5) this.fx.puff(x, y, z, rand(-3, 3), rand(0, 4), rand(0, 5), rand(0.4, 0.8), rand(1, 2.2), 0.7, 0.84, 0.95);
    this.loose(_a, 7, 0.1);
    if (this.shedT < 0) {
      this.shedT = 0.2;
      this.shed(_a, 9, 1, 0.9);
    }
  }
  /** A bomb has gone off. */
  blown(p: THREE.Vector3, R: number) {
    this.loose(p, R + 26, 0.5);
    this.shed(p, R + 24, 9, 1.3);
  }
}
const _a = V(),
  _b = V(),
  _c = V();
