/* SKYHENGE GUARDIANS / hold.ts
   What the void has hold of in the desert: past the gate stand three of its crystals, grown the way crystals grow in sand, in a rose
   of blades, with the ground gone bad round each. Every one is kept by something else that serves the scorpion and lives here (keepers.ts),
   and the cobras hold a storm up round the last. With a crystal goes everything that kept it, and the sand is clean. */
import * as THREE from 'three';
import { carveGeometry } from './bake';
import { TAU, damp, rand, seeded, smooth } from './config';
import { GATE } from './gorge';
import { STIR, shellMaterial } from './keepers';
import { fill } from './raiders';
import { GL_NOISE, TIME } from './textures';
import { REGALIA, carving, gem, gemMaterial, sweep } from './titan';
import { GeoBatch } from './world';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { Keepers, Kind, Post } from './keepers';
import type { GameManager } from './main';
import type { SandMark } from './types';
import type { VFXPool } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where each crystal is, what it can take, and who keeps it. */
export const ROSES: readonly { readonly s: number; readonly a: number; readonly hp: number; readonly kind: Kind }[] = [
  { s: 8965, a: -112, hp: 30, kind: 'scorpion' },
  { s: 9100, a: 116, hp: 32, kind: 'scarab' },
  { s: 9275, a: 0, hp: 36, kind: 'cobra' },
];
const HEART = 8.4, // how high over the sand the middle of a rose is
  VEIL = 25, // how wide the storm round the last one is
  STANDS = 2; // what is drawn after the blight on the ground

interface Rose {
  readonly i: number;
  readonly at: THREE.Vector3;
  readonly root: THREE.Group;
  readonly mark: SandMark;
  readonly glow: THREE.ShaderMaterial;
  readonly bad: THREE.ShaderMaterial;
  readonly ray: THREE.Mesh;
  readonly stone: { x: number; z: number; r: number; top: number };
  readonly post: Post;
  hp: number;
  /** Seconds since it broke, or below 0. */
  gone: number;
}

export class Hold {
  readonly roses: Rose[] = [];
  readonly marks: SandMark[] = [];
  private readonly veil: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private thick = 1;
  /** Whether the race is over and all this has begun. */
  on = false;

  constructor(
    private readonly g: Gorge,
    private readonly near: (o: THREE.Object3D, s0: number, s1?: number) => unknown,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
    private readonly guards: Keepers,
  ) {
    const shell = shellMaterial(),
      rose = this.petals(),
      grip = this.grip(),
      core = gem(8.8, 7, 12, 5).scale(4.6, 1, 4.6),
      petal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.1 });
    petal.onBeforeCompile = s => {
      s.uniforms.uTime = TIME;
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.5, .16, .8) * smoothstep(.02, .5, vColor.b - vColor.g) * (.8 + .2 * sin(uTime * 2.2));');
    };
    ROSES.forEach((q, i) => {
      const at = this.ground(q.s, q.a, V()),
        root = new THREE.Group(),
        glow = gemMaterial(),
        mark: SandMark = { kind: 'sand', role: 'rose', pos: at.clone().setY(at.y + HEART), vel: V(), r2: 74, alive: false, sh: 0, hp: q.hp, hit: 0 },
        claws = new THREE.Mesh(grip, shell),
        bloom = new THREE.Mesh(rose, petal);
      bloom.position.y = HEART;
      bloom.add(new THREE.Mesh(core, glow));
      claws.castShadow = bloom.castShadow = true;
      root.add(bloom, claws);
      root.position.copy(at);
      root.rotation.y = i * 2.1;
      this.add(root, q.s);
      const bad = this.blight(q.s, q.a),
        ray = new THREE.Mesh(
          new THREE.CylinderGeometry(4.6, 2.6, 260, 18, 1, true),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: { uTime: TIME },
            vertexShader: 'varying vec2 vU; varying float vR; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vR = abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
            fragmentShader: `varying vec2 vU; varying float vR; uniform float uTime; ${GL_NOISE} void main(){ float n = vn(vec2(vU.x * 9., vU.y * 11. - uTime * 1.3)), a = vR * vR * (1. - vU.y) * (.45 + .75 * n); gl_FragColor = vec4(mix(vec3(.26, .07, .5), vec3(1.5, .3, .95), n * vR), a * .8); }`,
          }),
        ),
        stone = { x: at.x, z: at.z, r: 13.4, top: at.y + 17 },
        R: Rose = { i, at, root, mark, glow, bad, ray, stone, post: { at, heart: mark.pos, wide: 14, under: (x, z) => this.under(x, z, q.s) }, hp: q.hp, gone: -1 };
      ray.position.copy(at).y += 138;
      ray.renderOrder = 4;
      this.add(ray, q.s - 500, q.s);
      g.blocks.push(stone);
      this.marks.push(mark);
      root.traverse(m => (m.renderOrder = STANDS));
      this.roses.push(R);
    });
    // the storm that the cobras hold up round the last one
    this.veil = new THREE.Mesh(
      new THREE.CylinderGeometry(VEIL * 1.5, VEIL * 0.94, 62, 40, 10, true).translate(0, 27, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uK: { value: 1 } },
        vertexShader: 'varying vec2 vU; varying float vR, vD; uniform float uTime; void main(){ vU = uv; vec3 p = position; p.xz *= 1. + .06 * sin(uTime * 2. + position.y * .16); vec4 q = modelViewMatrix * vec4(p, 1.); vD = length(q.xyz); vR = abs(dot(normalize(normalMatrix * normal), normalize(-q.xyz))); gl_Position = projectionMatrix * q; }',
        fragmentShader: `varying vec2 vU; varying float vR, vD; uniform float uTime, uK; ${GL_NOISE}
          void main(){
            float u = fract(vU.x - uTime * .34 + vU.y * .55), n = mix(vn(vec2(u * 15., vU.y * 7. - uTime)), vn(vec2((u - 1.) * 15., vU.y * 7. - uTime)), smoothstep(.8, 1., u)), f = mix(vn(vec2(u * 50., vU.y * 26. - uTime * 2.)), vn(vec2((u - 1.) * 50., vU.y * 26. - uTime * 2.)), smoothstep(.8, 1., u)), d = n * .65 + f * .35;
            float a = smoothstep(1.12 - uK, 1.42 - uK, d) * smoothstep(1., .55, vU.y) * smoothstep(.02, .3, vR) * smoothstep(3., 16., vD);
            gl_FragColor = vec4(mix(vec3(.055, .025, .04), vec3(.6, .32, .13), d * d * 1.5) + vec3(1.1, .16, .6) * pow(d, 9.), a * .94);
          }`,
      }),
    );
    this.veil.position.copy(this.roses[2].at);
    this.veil.renderOrder = 3;
    this.add(this.veil, ROSES[2].s - 400, ROSES[2].s);
  }
  /** What strata.ts shows and hides by how far along the ship is. In a group of its own, so that it can be hidden here as well. */
  private add(o: THREE.Object3D, s0: number, s1 = s0) {
    this.near(new THREE.Group().add(o), s0, s1);
  }
  /** A spot on the sand, wherever that is. */
  private ground(s: number, a: number, out: THREE.Vector3) {
    const g = this.g;
    g.place(s, a, 0, out);
    const c = { ...g.at(s) };
    out.y = c.y + g.rise(c, s, a, out.x, out.z);
    return out;
  }
  private under(x: number, z: number, near: number) {
    const L = this.g.main,
      s = L.along(x, z, near),
      c = { ...L.at(s) };
    return c.y + this.g.rise(c, s, L.side(x, z, c), x, z);
  }

  /* ---------- what they are made of ---------- */
  /** A rose of the desert: thin blades that grow through one another, but of the void's glass and as big as a house. */
  private petals() {
    const b = new GeoBatch(seeded(3)),
      q = seeded(41),
      c = new THREE.Color(),
      m = new THREE.Matrix4(),
      blade = (r: number, thick: number) => {
        const n = 11,
          R = Array.from({ length: n }, () => 0.9 + q() * 0.2),
          ring = (k: number, z: number) =>
            R.map((w, i) => V(Math.cos((i / n) * TAU) * r * w * k, Math.sin((i / n) * TAU) * r * w * k * 1.12, z).applyMatrix4(m)),
          rim = ring(1, 0),
          // sand has set along the edges, and the nearer the heart the more of the void shows through
          tint = (p: THREE.Vector3) => c.setRGB(0.74, 0.42, 0.2).lerp(_c, smooth(8.6, 4.4, p.length()));
        for (const k of [1, -1]) {
          const lip = ring(0.82, k * thick),
            in1 = ring(0.4, k * thick * 1.1),
            mid = V(0, 0, k * thick * 1.15).applyMatrix4(m),
            put = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => {
              if (k < 0) [x, y] = [y, x];
              for (const v of [x, y, z]) {
                tint(v);
                b.pos.push(v.x, v.y, v.z);
                b.col.push(c.r, c.g, c.b);
              }
            };
          for (let i = 0; i < n; i++) {
            const j = (i + 1) % n;
            put(rim[i], rim[j], lip[i]);
            put(rim[j], lip[j], lip[i]);
            put(lip[i], lip[j], in1[i]);
            put(lip[j], in1[j], in1[i]);
            put(in1[i], in1[j], mid);
          }
        }
      };
    for (let i = 0; i < 24; i++) {
      const up = 0.3 + Math.acos(1 - ((i + 0.5) / 24) * 1.25),
        t = i * 2.399,
        d = V(Math.sin(up) * Math.cos(t), Math.cos(up), Math.sin(up) * Math.sin(t)),
        r = 2.5 + q() * 1.5 + Math.cos(up) * 0.6;
      // a blade stands with its edge outward
      m.lookAt(V(), V().crossVectors(d, V(q() - 0.5, q() - 0.5, q() - 0.5)).normalize(), d).setPosition(d.multiplyScalar(5.4));
      blade(r, 0.2 + q() * 0.12);
    }
    for (let i = 0; i < 9; i++) {
      const t = q() * TAU,
        d = 8 + q() * 6;
      m.makeRotationFromEuler(new THREE.Euler(q() * 0.7, q() * 3, q() * 0.7)).setPosition(Math.cos(t) * d, -HEART + 0.4, Math.sin(t) * d);
      blade(1.2 + q() * 1.5, 0.16);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeVertexNormals();
    return g;
  }
  /** The scorpion's mark on it: pincers of black stone that have closed round it from below. */
  private grip() {
    const b = carving(51);
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * TAU + 0.3,
        p = (r: number, y: number, o = 0) => [Math.cos(t + o) * r, y, Math.sin(t + o) * r] as const;
      sweep(b, [p(11, -4), p(12.4, 2), p(11.6, 8, 0.1), p(8.2, 13 + (i % 2) * 3, 0.2)], [1.9, 2.1, 1.4, 0.06], 8, i % 2 ? REGALIA.plate : REGALIA.lit, 0, V(-Math.sin(t), 0, Math.cos(t)));
      sweep(b, [p(12.5, 0.4), p(12.6, 2.4)], [2.35, 2.35], 8, 0xffffff, 1, V(-Math.sin(t), 0, Math.cos(t)));
    }
    return carveGeometry(b.build(), 0.4);
  }
  /** The sand round one, gone black and violet, with the void showing through the cracks. It lies on the ground wherever that goes. */
  private blight(s: number, a: number) {
    const n = 48,
      rows = 13,
      pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [],
      p = this.ground(s, a, V());
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= n; j++) {
        const r = (i / rows) * 52,
          t = (j / n) * TAU,
          x = p.x + Math.cos(t) * r,
          z = p.z + Math.sin(t) * r;
        pos.push(x, this.under(x, z, s) + 0.5, z);
        uv.push(Math.cos(t) * r, Math.sin(t) * r);
        if (!i || !j) continue;
        const o = pos.length / 3 - 1;
        idx.push(o, o - n - 1, o - 1, o - 1, o - n - 1, o - n - 2);
      }
    const q = new THREE.BufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    q.setIndex(idx);
    // It goes on right after the ground and before whatever stands on it (`STANDS`), with a small nudge toward the eye. Drawn last, with
    // a nudge big enough to clear the ground from far off, it covered the guards up to their tails.
    const m = new THREE.ShaderMaterial({
        blending: THREE.CustomBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: TIME, uK: { value: 1 } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; vec4 p = modelViewMatrix * vec4(position, 1.); p.xyz *= 1. - .012 - .4 / max(length(p.xyz), 4.); gl_Position = projectionMatrix * p; }',
        fragmentShader: `varying vec2 vU; uniform float uTime, uK; ${GL_NOISE}
          void main(){
            float r = length(vU) / 52., n = vn(vU * .12 + 7.) * .6 + vn(vU * .31) * .4, edge = uK * (.62 + .42 * n) - r;
            if (edge < 0.) discard;
            float c1 = abs(vn(vU * .17 + 3.) - .5), c2 = abs(vn(vU * .43 + 11.) - .5), crack = max(smoothstep(.045, .0, c1), smoothstep(.03, .0, c2) * .6);
            float beat = .65 + .35 * sin(uTime * 2.2 - r * 9.);
            vec3 c = mix(vec3(.05, .025, .085), vec3(.15, .07, .2), vn(vU * .8)) + vec3(1.9, .28, 1.1) * crack * beat * smoothstep(1., .1, r / max(uK, .01));
            gl_FragColor = vec4(c, smoothstep(0., .16, edge) * .88);
          }`,
      }),
      o = new THREE.Mesh(q, m);
    o.renderOrder = 1;
    this.add(o, s);
    return m;
  }

  /* ---------- coming and going ---------- */
  reset() {
    this.on = false;
    this.thick = 1;
    this.roses.forEach((r, i) => {
      r.hp = ROSES[i].hp;
      r.gone = -1;
      r.root.visible = r.ray.visible = true;
      r.root.children[0].visible = true;
      r.mark.alive = false;
      r.bad.uniforms.uK.value = 1;
      r.stone.r = 13.4;
      r.stone.top = r.at.y + 17;
      r.root.children[1].visible = true;
      r.root.children[1].position.y = 0;
      this.guards.send(ROSES[i].kind, r.post);
    });
  }
  /** All of it gone already, for whoever starts again after it, or only `which`. */
  clear(which: readonly number[] = this.roses.map((_, i) => i)) {
    for (const r of which.map(i => this.roses[i])) {
      r.gone = 9;
      r.root.visible = r.ray.visible = r.mark.alive = false;
      r.bad.uniforms.uK.value = 0;
      r.stone.r = 0;
      r.stone.top = -1e4;
      this.guards.send(ROSES[r.i].kind, null);
    }
    if (this.roses[2].gone >= 0) this.thick = 0;
  }
  end() {
    this.on = false;
    for (const m of this.marks) m.alive = false;
  }
  get left() {
    return this.roses.filter(r => r.gone < 0).length;
  }
  get many() {
    return this.roses.length;
  }
  get broken() {
    return this.roses.flatMap((r, i) => (r.gone < 0 ? [] : i));
  }
  /** One of these is shot. True if that finished it. */
  strike(c: SandMark, dmg: number, game: GameManager) {
    c.hit = 1;
    const r = this.roses.find(q => q.mark === c);
    if (r) {
      if ((r.hp -= dmg) > 0) return false;
      this.break(r, game);
      return true;
    }
    return this.guards.strike(c, dmg, game);
  }
  private break(r: Rose, game: GameManager) {
    const p = r.mark.pos,
      k = game.skiff;
    r.gone = 0;
    r.mark.alive = false;
    r.root.children[0].visible = r.ray.visible = false;
    r.stone.r = 0;
    r.stone.top = -1e4;
    this.guards.scatter(ROSES[r.i].kind);
    this.fx.flash(p.x, p.y, p.z, 26, 0.35, 2.1, 0.55, 1.5); // no brighter: it is often broken from right beside it
    this.fx.shock(p.x, p.y, p.z, 70, 1, 2.6, 0.7, 1.9, false);
    this.fx.shock(p.x, p.y - 6, p.z, 60, 1.3, 2.8, 1.8, 0.6);
    for (let i = 0; i < 70; i++) this.fx.shard(p.x + rand(-5, 5), p.y + rand(-5, 5), p.z + rand(-5, 5), rand(-34, 34), rand(4, 40), rand(-34, 34), rand(1, 2.6), rand(0.5, 2.2), 1.5, 0.3, 0.95);
    for (let i = 0; i < 60; i++) this.fx.spark(p.x, p.y, p.z, rand(-40, 40), rand(-10, 44), rand(-40, 40), rand(0.5, 1.4), rand(0.12, 0.34), 3.4, 0.8, 2.2, 6, 0.8);
    this.audio.boom(p.x, p.z);
    this.audio.chime(this.roses.length - this.left);
    this.audio.crumble();
    game.rig.shake(0.55);
    game.rig.punch(7);
    fill(k, 1);
    k.kick(1);
    const n = this.left;
    if (n) game.hud.call(n === 1 ? 'ONE CRYSTAL LEFT' : `${n} CRYSTALS LEFT`, 'hot');
    else {
      game.hud.call('CRYSTALS BROKEN', 'hot');
      this.audio.fanfare();
    }
  }

  /* ---------- every frame ---------- */
  update(dt: number, game: GameManager, over: boolean) {
    const g = this.g,
      k = game.skiff;
    if (g.s < GATE - 900) return;
    this.on = over;
    this.roses.forEach((r, i) => {
      const m = r.mark,
        c = r.glow.uniforms.uTint.value as THREE.Color,
        far = k.pos.distanceTo(r.at);
      m.hit = damp(m.hit, 0, 8, dt);
      if (r.gone >= 0) {
        r.gone += dt;
        r.bad.uniforms.uK.value = 1 - smooth(0.2, 3.2, r.gone);
        // what held it lets go, and the sand takes it
        const grip = r.root.children[1];
        grip.position.y = -21 * smooth(0.3, 2.6, r.gone) ** 1.5;
        grip.visible = r.gone < 2.7;
      } else {
        const beat = 1 + 0.1 * Math.sin(TIME.value * 2.2 + i);
        c.setRGB(...REGALIA.pink).multiplyScalar(beat + m.hit * 1.8);
        r.root.children[0].scale.setScalar(1 + m.hit * 0.03 + 0.012 * Math.sin(TIME.value * 2.2 + i));
        m.alive = over && !(i === 2 && this.guards.left(ROSES[i].kind));
      }
      if (r.gone < 0) this.guards.tend(ROSES[i].kind, dt, game, over && far < STIR, over);
    });
    // the storm, and what it does to a ship that flies into it
    const last = this.roses[2],
      held = last.gone < 0 ? this.guards.left('cobra') : 0;
    this.thick = damp(this.thick, last.gone >= 0 || !held ? 0 : 0.55 + held * 0.15, 1.6, dt);
    this.veil.visible = this.thick > 0.03;
    this.veil.material.uniforms.uK.value = this.thick;
    this.veil.rotation.y -= dt * 0.8;
    if (held && over) {
      const dx = k.pos.x - last.at.x,
        dz = k.pos.z - last.at.z,
        d = Math.hypot(dx, dz) || 1;
      if (d < VEIL * 1.25 && k.pos.y < last.at.y + 60) {
        const q = 1 - smooth(VEIL * 0.7, VEIL * 1.25, d);
        k.vel.x += ((dx / d) * 150 - (dz / d) * 120) * (0.4 + q) * dt;
        k.vel.z += ((dz / d) * 150 + (dx / d) * 120) * (0.4 + q) * dt;
      }
    }
  }
}
const _c = new THREE.Color(0.62, 0.05, 0.4);
