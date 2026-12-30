/* SKYHENGE GUARDIANS / squall.ts
   The storm that buries the course. It stands up behind the line while the lights count down, and from then on it is behind whoever flies: a long way off a
   fast ship and close to a slow one, but it never comes past. Sand runs ahead of its foot and covers the ground, so there is no way back: who turns
   and flies into it is lost. It waits beyond the gate while there is something to see there, and after that it comes on behind the chase, its two ends reaching
   forward until there is nowhere left to go but the way into the den. Whoever dawdles there is carried along. Inside, it fills the way out with sand, up to the roof
   and for good, and goes round the foot of the walls for as long as the fight lasts. */
import * as THREE from 'three';
import { TAU, clamp, damp, fbm, lerp, rand, smooth } from './config';
import { DRIFT, GATE, LAP, MOUTH, START, roofed } from './gorge';
import { grain } from './grain';
import { GL_NOISE, TIME } from './textures';
import type { AudioEngine } from './audio';
import type { Gorge } from './gorge';
import type { GameManager } from './main';
import type { VFXPool } from './world';

const FAR = 430, // how far back it stands up, and how near it is at the mouth of the den
  NEAR = 58,
  CREEP = 30, // it never stands still, whatever the ship does
  PUSH = 60, // from this close it carries a ship along
  RACE = { far: 250, near: 74, slow: 25, quick: 105 }, // the same in the race, and the pace of the ship that goes with each
  STAND = GATE - 90, // where it waits while the void crystals are broken
  YIELD = 34, // it gives way to a ship that is only thrown back, and does not turn, from here
  FOOT = { on: 66, back: 16, high: 15, n: 34, m: 12 } as const, // the sand that runs ahead of it: how far, how deep it lies at the wall, and the squares it is drawn in
  SHELLS = 2;
/** It comes on in rolls, one over another, lit from above. n is how thick it is at a point. Gusts are made of the same (gust.ts). */
export const SHEET = `
    float x = vU.x, y = vU.y, on = uTime * uRun;
    vec4 roll = texture2D(uPuff, vec2(x * .22 - on * .16 + vn(vec2(x * .7, y * 3. - uTime * .6)) * .07, y * .66 - uTime * .05)), lump = texture2D(uPuff, vec2(x * .62 - on * .45, y * 1.7 - uTime * .12));
    float l = roll.b * .62 + lump.b * .38, n = fbm(vec2(x - on + vn(vec2(x * .7, y * 3. - uTime * .6)) * 1.3, y * 5. + uTime * .5)) + (l - .64) * .75;
    vec3 c = mix(vec3(.36, .20, .10), vec3(1.10, .74, .40), clamp(smoothstep(.22, .80, n) * .95 - (roll.g - .5) * .85 - (lump.g - .5) * .55, 0., 1.));`;

/** What it does: it `rises` behind the line, follows a `race`, waits where it is, comes up to the gate and stands there, or drives a `chase` home. */
export type Drive = 'rise' | 'race' | 'wait' | 'stand' | 'chase' | null;

export class Squall {
  /** Metres from the ship back to it, and how much of all this is about, 0 to 1. */
  gap = FAR;
  private k = 0;
  private s = 0;
  private yaw = 0;
  private said = false;
  private readonly wall: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly ring: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly door: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The sand itself, which nothing gets through. What blows (`door`) only runs down over it. */
  private readonly drift: THREE.Mesh;
  private readonly foot: THREE.Mesh<THREE.BufferGeometry>;
  /** How fast the ship has been going along the course lately, and where it was. */
  private pace = 0;
  private was = 0;
  private t = 0;
  private roof = 0;
  private lift = 0;
  private how: Drive = null;

  constructor(
    private readonly g: Gorge,
    rock: THREE.Material,
    plain: (q: THREE.BufferGeometry, cave?: number) => THREE.BufferGeometry,
    private readonly fx: VFXPool,
    private readonly audio: AudioEngine,
  ) {
    const sheet = (n: number, m: number, at: (u: number, v: number, k: number) => readonly [number, number, number], shells: number, long: number) => {
        const pos: number[] = [],
          uv: number[] = [],
          idx: number[] = [];
        for (let k = 0; k < shells; k++)
          for (let i = 0; i <= n; i++)
            for (let j = 0; j <= m; j++) {
              pos.push(...at(i / n, j / m, k));
              uv.push((i / n) * long + k * 3.7, j / m);
              if (!i || !j) continue;
              const o = pos.length / 3 - 1;
              idx.push(o, o - 1, o - m - 1, o - 1, o - m - 2, o - m - 1);
            }
        const q = new THREE.BufferGeometry();
        q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        q.setIndex(idx);
        return q;
      },
      sand = (vertex: string, alpha: string, more: Record<string, THREE.IUniform>) =>
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { uTime: TIME, uPuff: { value: grain('puff') }, uK: { value: 0 }, uRun: { value: 0.8 }, uLit: { value: 0.42 }, ...more },
          vertexShader: `uniform float uTime, uK; ${vertex}`,
          fragmentShader: `varying vec2 vU; varying float vD, vR, vH; uniform float uTime, uK, uRun, uLit; uniform sampler2D uPuff; ${GL_NOISE} void main(){ ${SHEET} float a; ${alpha} if (a < .004) discard; gl_FragColor = vec4(c * uLit, a); }`,
        }),
      add = (q: THREE.BufferGeometry, m: THREE.ShaderMaterial) => {
        const o = new THREE.Mesh(q, m);
        o.frustumCulled = o.visible = false;
        o.renderOrder = 5;
        g.root.add(o);
        return o;
      };
    // half a ring and more, open the way you are going. x is an angle, 0 straight behind
    this.wall = add(
      sheet(110, 16, (u, v, k) => [(u - 0.5) * 2, v, k], SHELLS, 15),
      sand(
        `uniform float uBack, uWide, uEnds, uDrop, uUp, uOver; varying vec2 vU; varying float vD, vR, vH;
        void main(){
          vU = uv;
          float a = position.x * uEnds, y = position.y, out_ = 1. + position.z * .16;
          // it leans in over you, more so the nearer it is, and its top is ragged
          float lean = 1. - y * y * .22;
          // great lobes that swell out of the face of it, climb and fold over
          float up = y * 6. - uTime * .42, lobe = (sin(a * 9. + sin(up) * .9 + position.z * 2.) * .6 + sin(a * 17. - up * 1.3) * .4) * (.35 + .65 * sin(up + a * 4.));
          out_ -= lobe * .05 * smoothstep(0., .2, y);
          vec3 p = vec3(sin(a) * uWide * out_ * lean, y * (174. + uUp + 26. * sin(a * 5. + position.z * 2. + uTime * .3)) - 70. + uDrop * clamp(cos(a), 0., 1.), -cos(a) * (uBack + position.z * 26. - lobe * 15. * smoothstep(0., .2, y)) * lean);
          if (cos(a) < 0.) p.z = -cos(a) * uWide * 1.1;
          p.z += uOver * y * y * y * (.7 + .3 * cos(a)); // and its crest reaches out over whoever it is after
          vR = abs(position.x);
          vH = p.y;
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vD = length(q.xyz);
          gl_Position = projectionMatrix * q;
        }`,
        // dark and thick below, where nothing gets through it, and lit from over it at the crest
        `vec4 big = texture2D(uPuff, vec2(x * .15 - on * .05, y * .5 - uTime * .022)), mid = texture2D(uPuff, vec2(x * .37 + .3 - on * .1, y * 1.15 - uTime * .05));
        float h = big.b * .55 + mid.b * .3 + lump.b * .15, side = (big.g - .5) * 1.1 + (mid.g - .5) * .8 + (lump.g - .5) * .5, top = smoothstep(.1, .85, y + (h - .6) * .5);
        c = mix(vec3(.075, .034, .016), vec3(.50, .26, .11), clamp(smoothstep(.38, .86, h) * .8 - side * .75 + .12, 0., 1.));
        c = mix(c * .7, c * 1.5 + vec3(.10, .06, .03), top);
        a = smoothstep(.06, .3, h + .42 - y * .78 + (n - .5) * .3) * smoothstep(1., .7, y + (n - .5) * .2) * (.3 + .7 * smoothstep(-6., 14., vH + (n - .5) * 24.)) * smoothstep(1., .66, vR + (n - .5) * .35) * smoothstep(3., 22., vD) * uK;`,
        { uBack: { value: FAR }, uWide: { value: 260 }, uEnds: { value: 1.6 }, uDrop: { value: 0 }, uUp: { value: 0 }, uOver: { value: 0 }, uLit: { value: 1 } },
      ),
    );
    const { n: N, m: MM } = FOOT,
      idx: number[] = [];
    for (let j = 1; j <= MM; j++)
      for (let i = 1; i <= N; i++) {
        const o = j * (N + 1) + i;
        idx.push(o, o - 1, o - N - 1, o - 1, o - N - 2, o - N - 1);
      }
    const run = new THREE.BufferGeometry();
    run.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * (MM + 1) * 3), 3));
    run.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((N + 1) * (MM + 1) * 3).fill(1), 3));
    run.setIndex(idx);
    this.foot = new THREE.Mesh(plain(run), rock);
    this.foot.frustumCulled = this.foot.visible = false;
    this.foot.receiveShadow = true;
    g.root.add(this.foot);
    // round the foot of the den's wall, and where the way in was
    const d = g.den,
      flat = 'varying vec2 vU; varying float vD, vR, vH; void main(){ vU = uv; vR = vH = 0.; vec4 q = modelViewMatrix * vec4(position, 1.); vD = length(q.xyz); gl_Position = projectionMatrix * q; }';
    this.ring = add(
      sheet(72, 4, (u, v) => [d.x + Math.sin(d.yaw + u * TAU) * (d.r - 10 - 6 * v), d.y + 2 + v * 56, d.z + Math.cos(d.yaw + u * TAU) * (d.r - 10 - 6 * v)], 1, 24),
      sand(flat, 'a = smoothstep(.2, .6, n + .3 - y * .62) * smoothstep(1., .4, y) * smoothstep(6., 40., vD) * smoothstep(.2, 2.2, min(x, 24. - x)) * uK * .72;', { uRun: { value: 1.1 }, uLit: { value: 0.62 } }),
    );
    // the noise has to meet itself where the ring closes: 24 of it is not a whole turn of anything, so it fades there, behind the sand in the door
    const half = d.gap.w + LAP + 6,
      S = Math.sin(d.yaw),
      C = Math.cos(d.yaw),
      /** `a` to the side of the way in and `b` in from the wall. */
      spot = (a: number, b: number) => {
        const on = Math.sqrt(d.r ** 2 - a * a) - b;
        return [d.x + C * a + S * on, d.z - S * a + C * on] as const;
      },
      heap = sheet(
        56,
        22,
        (u, v) => {
          const [x, z] = spot((0.5 - u) * 2 * half, lerp(-9, DRIFT + 2, v));
          return [x, d.drift(x, z) - 1.6 * smooth(0.9, 1, v), z];
        },
        1,
        1,
      );
    heap.computeVertexNormals();
    // It lies steeper than sand can, or it would fill half the den. Its light and its ripples are those of a gentler slope: the shader takes what is steep for rock
    const nor = heap.attributes.normal,
      n = new THREE.Vector3();
    for (let i = 0; i < nor.count; i++) {
      n.fromBufferAttribute(nor, i);
      n.set(n.x * 0.36, Math.abs(n.y), n.z * 0.36).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    this.drift = new THREE.Mesh(plain(heap, 0.6), rock);
    this.drift.receiveShadow = true;
    this.drift.position.y = d.y;
    this.drift.visible = false;
    g.root.add(this.drift);
    // and what still blows, over the face of it: as far in at each height as the sand there is
    this.door = add(
      sheet(
        32,
        14,
        (u, v, k) => {
          const a = (u - 0.5) * 2 * half,
            y = v * (d.gap.h + 26);
          let b = 0;
          for (; b < DRIFT; b += 1.5) {
            const [x, z] = spot(a, b);
            if (d.drift(x, z) < y) break;
          }
          const [x, z] = spot(a, b + 3 + k * 5);
          return [x, d.y + y, z];
        },
        3,
        4,
      ),
      sand(
        `uniform vec4 uAt; varying vec2 vU; varying float vD, vR, vH;
        void main(){
          vU = uv; vH = 0.;
          vec2 o = position.xz - uAt.xy;
          vR = abs(o.x * uAt.w - o.y * uAt.z) / ${half.toFixed(1)};
          vec3 p = position;
          float b = sin(uTime * 1.3 + uv.x * 4. + uv.y * 3.) + .6 * sin(uTime * 2.1 - uv.x * 7.);
          p.xz -= uAt.zw * b * 2.4;
          vec4 q = modelViewMatrix * vec4(p, 1.);
          vD = length(q.xyz);
          gl_Position = projectionMatrix * q;
        }`,
        // it fills up from the floor, and has no edge anywhere
        'float r = n - .5; a = smoothstep(.0, .3, uK * 1.5 - y - .3 + r * .9) * smoothstep(1., .5, vR + r * .5) * smoothstep(1., .55, y + r * .5) * smoothstep(1., .82, vR) * smoothstep(1., .8, y) * smoothstep(2., 16., vD) * .9;',
        { uRun: { value: 0.5 }, uLit: { value: 0.6 }, uAt: { value: new THREE.Vector4(d.x, d.z, S, C) } },
      ),
    );
  }
  /** How far it has let go of the den, 0 to 1. The way out stays shut. */
  calm = 0;
  reset() {
    this.k = 0;
    this.gap = FAR;
    this.calm = 0;
    this.said = false;
    this.how = null;
    this.foot.visible = this.wall.visible = this.ring.visible = this.door.visible = this.drift.visible = false;
  }
  /** How near it is, 0 to 1: for the wind and the light. */
  get near() {
    return this.how === 'chase' ? this.k * smooth(FAR * 0.8, NEAR, this.gap) : 0.55 * this.k * smooth(RACE.far * 1.1, RACE.near, this.gap);
  }
  /** How far its shadow lies over the ship, 0 to 1. */
  get shadow() {
    return this.how && !this.g.inside ? this.k * smooth(RACE.far * 0.96, RACE.near, this.gap) : 0;
  }
  /** Where the front of it is along the course, or far back while there is none. */
  get front() {
    return this.k > 0.5 && this.how !== 'rise' ? this.s : -1e9;
  }
  /** How thick its sand is round the ship. It has no edge: whoever flies back into it sees less and less, and at the end nothing. */
  get thick() {
    return this.how && !this.g.inside ? this.k * smooth(42, 8, this.gap) : 0;
  }
  /** The same for the ear, which has it from further off. */
  get loud() {
    return this.how && !this.g.inside ? this.k * (0.16 + 0.84 * smooth(360, 40, this.gap) ** 1.5) : 0;
  }
  /** Lets a ship go that is put back into the course there. */
  spare(s: number) {
    this.s = Math.min(this.s, s - 110);
  }
  /** `shut` is how far the way out of the den has filled up. Gives true when the ship has flown into it. */
  update(dt: number, game: GameManager, how: Drive, shut: number) {
    const g = this.g,
      k = game.skiff,
      inside = g.inside,
      on = !!how && !inside;
    if (on && !this.k) {
      this.s = how === 'rise' ? START - RACE.far : how === 'stand' ? STAND : g.s - FAR;
      this.yaw = g.at(g.s).yaw;
      this.pace = RACE.quick;
      this.was = g.s;
      this.t = 9.7; // the first swell comes a few seconds into the race
    }
    this.how = how ?? this.how;
    this.t += dt;
    this.k = clamp(this.k + (on ? dt / 3 : -dt / 1.2), 0, 1);
    this.pace = damp(this.pace, how === 'race' ? clamp((g.s - this.was) / Math.max(dt, 1e-3), 0, 200) : RACE.quick, 0.8, dt);
    this.was = g.s;
    this.wall.visible = this.k > 0;
    const into = on && this.follow(dt, game, how);
    if (this.wall.visible) this.show(dt, game);
    if (how === 'chase' && on) this.carry(dt, game, g.at(g.s).yaw);
    this.pour(dt, game);
    this.ring.visible = shut > 0 && inside && this.calm < 1 && !g.buried;
    this.drift.visible = shut > 0 && (inside || g.buried); // with the roof open it can be seen from up there as well
    this.door.visible = shut > 0 && inside && !g.buried;
    this.drift.scale.y = Math.max(shut, 1e-3);
    this.ring.material.uniforms.uK.value = shut * (1 - this.calm);
    this.door.material.uniforms.uK.value = shut * (1 - 0.6 * this.calm);
    if (shut > 0 && shut < 1 && inside) {
      // it comes in after you
      const e = g.at(g.long);
      for (let i = 0; i < 3; i++) this.fx.puff(e.x + rand(-30, 30), e.y + rand(2, 40), e.z + rand(-30, 30), -Math.sin(e.yaw) * rand(30, 80), rand(-4, 10), -Math.cos(e.yaw) * rand(30, 80), rand(0.7, 1.5), rand(2.4, 5), 0.86, 0.6, 0.34);
    }
    if (inside && shut >= 1) this.hold(dt, k.pos, k.vel);
    return into;
  }
  /** Where the front of it is along the course. It only ever goes on, for what it has been over is buried. */
  private follow(dt: number, game: GameManager, how: Drive) {
    const g = this.g,
      k = game.skiff;
    if (how === 'race') {
      // it comes in long swells, now nearer and now further off
      const swell = 1 - 0.52 * smooth(0.35, 0.95, Math.sin(this.t * 0.42)),
        to = g.s - Math.max(RACE.near, lerp(RACE.near, RACE.far, smooth(RACE.slow, RACE.quick, this.pace)) * swell);
      this.s = Math.max(this.s, damp(this.s, to, 1.1, dt));
    } else if (how === 'stand') this.s = Math.max(this.s, Math.min(STAND, this.s + CREEP * dt));
    else if (how === 'chase') {
      const most = lerp(FAR, NEAR, smooth(9100, MOUTH.s0 - 120, g.s));
      this.s = Math.max(this.s, Math.min(g.s - NEAR * 0.5, Math.max(this.s + CREEP * dt, damp(this.s, g.s - most, 3, dt))));
    }
    const c = g.lane.at(g.along),
      go = -k.vel.x * Math.sin(c.yaw) - k.vel.z * Math.cos(c.yaw),
      back = go < -2 && !k.dead;
    this.gap = g.s - this.s;
    if (back && this.gap < YIELD && Math.cos(k.yaw - c.yaw) > 0.3 && game.inp.throttle > -0.2) this.s = Math.min(this.s, g.s - this.gap) + go * dt;
    this.gap = Math.max(1, g.s - this.s);
    return back && this.gap < 6;
  }
  /** A spot in the middle of the way, so far behind the ship. */
  private behind(far: number, out: THREE.Vector3) {
    const { lane: L, main, along } = this.g;
    if (L === main) return main.place(Math.max(main.s0, along - far), 0, 0, out);
    return along > far ? L.place(along - far, 0, 0, out) : main.place(L.from + along - far, 0, 0, out);
  }
  private show(dt: number, game: GameManager) {
    const g = this.g,
      u = this.wall.material.uniforms,
      p = game.skiff.pos,
      c = { ...g.lane.at(g.along) },
      chase = this.how === 'chase',
      open = c.run > c.h && !g.aside,
      close = chase ? smooth(FAR, NEAR, this.gap) : smooth(RACE.far, RACE.near, this.gap),
      under = g.aside || roofed(g.s) || g.s > MOUTH.s0 - 60,
      from = this.behind(this.gap, _from),
      // out over the dunes it is behind the ship and not behind the middle of the course
      a = open ? clamp(g.a, -420, 420) : 0,
      yaw = this.gap > 30 ? Math.atan2(from.x - c.x, from.z - c.z) : c.yaw;
    this.roof = clamp(this.roof + (under ? dt : -dt) * 1.4, 0, 1);
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * (1 - Math.exp(-2.4 * dt));
    this.wall.position.set(c.x + Math.cos(c.yaw) * a, c.y, c.z - Math.sin(c.yaw) * a);
    this.wall.rotation.y = this.yaw + Math.PI;
    u.uK.value = this.k * (1 - smooth(0.25, 0.8, this.thick)); // from within there is nothing to see but the sand in the air
    u.uLit.value = lerp(1, 0.42, this.roof); // no sun gets in there with it
    u.uBack.value = Math.max(chase ? 16 : 3, this.gap);
    u.uDrop.value = clamp(from.y - c.y, -60, 60);
    // high up there is as much of it over you as down there, and between walls its crest goes over the top of them
    this.lift = damp(this.lift, clamp(p.y - c.y - 60, 0, 160) + (open ? 0 : c.h * 1.1), 2.5, dt);
    u.uUp.value = this.lift;
    u.uWide.value = lerp(chase ? lerp(330, 118, close) : Math.max(lerp(400, 230, close), this.gap * 0.95), clamp(c.w + 12, 40, 130), this.roof);
    u.uEnds.value = lerp(chase ? lerp(1.35, 2.72, close) : lerp(1.5, 2.6, close), 1.5, this.roof);
    u.uOver.value = chase ? 0 : 430 * close * (1 - this.roof);
    this.stream(dt, game, c.yaw, chase ? this.near : close * this.k);
  }
  /** The sand that runs ahead of its foot, over whatever lies there. */
  private pour(dt: number, game: GameManager) {
    const g = this.g,
      L = g.lane,
      eye = game.camera.matrixWorld.elements,
      c0 = L.at(g.along),
      back = this.wall.visible && this.how !== 'rise' && this.gap < 460 && eye[8] * -Math.sin(c0.yaw) + eye[10] * -Math.cos(c0.yaw) > -0.55;
    this.foot.visible = back;
    if (!back) return;
    const { n, m, on, high } = FOOT,
      pos = this.foot.geometry.attributes.position as THREE.BufferAttribute,
      grow = this.k * lerp(1, 0.6, this.roof),
      main = L === g.main,
      here = main ? this.s : g.along - this.gap;
    for (let j = 0; j <= m; j++) {
      const d = lerp(-FOOT.back, on, j / m),
        s = Math.max(main ? L.s0 : 2, here + d),
        c = { ...L.at(s) },
        wide = c.run > c.h ? c.w + c.run * 1.1 : c.w + 3,
        f = clamp(d / on, 0, 1);
      for (let i = 0; i <= n; i++) {
        const a = ((i / n) * 2 - 1) * wide,
          // tongues of it reach further than the rest
          ahead = clamp(f + 0.5 * (fbm(a * 0.045 + 7, this.t * 0.35 + s * 0.004) - 0.5) * smooth(0, 0.3, f), 0, 1);
        L.place(s, a, 0, _at);
        const y = _at.y + (c.run > c.h ? L.bank(c, a) : 0) + grow * high * (1 - ahead) ** 1.7 * (0.72 + 0.56 * fbm(a * 0.05, d * 0.04 - this.t * 0.8)) - 0.9 * smooth(0.55, 1, ahead) - 0.2;
        pos.setXYZ(j * (n + 1) + i, _at.x, y, _at.z);
      }
    }
    pos.needsUpdate = true;
    this.foot.geometry.computeVertexNormals();
    if (Math.random() < dt * 46 && this.gap < 330) {
      const s = Math.max(main ? L.s0 : 2, here + rand(10, on)),
        c = { ...L.at(s) },
        p = L.place(s, rand(-1, 1) * c.w * 1.3, rand(2, 10), _at);
      this.fx.puff(p.x, p.y, p.z, -Math.sin(c.yaw) * rand(20, 60), rand(0, 12), -Math.cos(c.yaw) * rand(20, 60), rand(0.7, 1.3), rand(2, 5), 0.92, 0.65, 0.38);
    }
  }
  /** Close in it takes the ship with it. */
  private carry(dt: number, game: GameManager, yaw: number) {
    const k = game.skiff,
      fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    if (!this.said && this.gap < 230) {
      this.said = true;
      this.audio.crumble();
    }
    if (this.gap > PUSH || k.dead) return;
    const go = k.vel.x * fx + k.vel.z * fz,
      f = smooth(PUSH, 20, this.gap) * clamp((105 - go) / 40, 0, 1) * 190 * dt;
    k.vel.x += fx * f;
    k.vel.z += fz * f;
  }
  /** What it blows ahead of it overtakes the ship on both sides. */
  private stream(dt: number, game: GameManager, yaw: number, near: number) {
    const k = game.skiff,
      fx = -Math.sin(yaw),
      fz = -Math.cos(yaw);
    if (Math.random() < dt * 90 * near * near) {
      const e = Math.random() < 0.5 ? -1 : 1,
        a = e * rand(12, 46),
        back = rand(10, 40),
        go = Math.max(0, k.vel.x * fx + k.vel.z * fz) + rand(40, 90);
      this.fx.puff(k.pos.x - fx * back + fz * a, k.pos.y + rand(-14, 16), k.pos.z - fz * back - fx * a, fx * go, rand(-4, 6), fz * go, rand(0.5, 0.9), rand(0.9, 2.4), 0.92, 0.65, 0.38);
    }
  }
  /** Nobody gets into the sand in the doorway: it blows them back into the room. */
  private hold(dt: number, p: THREE.Vector3, v: THREE.Vector3) {
    const d = this.g.den,
      dx = p.x - d.x,
      dz = p.z - d.z,
      far = Math.hypot(dx, dz) || 1,
      f = smooth(d.r - 40, d.r - 14, far) * d.door(p.x, p.z) * 150 * dt;
    v.x -= (dx / far) * f;
    v.z -= (dz / far) * f;
  }
}
const _at = new THREE.Vector3(),
  _from = new THREE.Vector3();
