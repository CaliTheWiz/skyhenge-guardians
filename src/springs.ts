/* SKYHENGE GUARDIANS / springs.ts
   Where the falls come from. Every waterfall on the islands is fed by a small pool with stones, reeds and lily pads round it, and every
   lava fall on the volcano by a little well of black rock, or on the steep parts by a hole in the mountainside. Only to look at: all of
   it is lower than a ship can fly, or stands out of the rock by less than a hull keeps clear of it. */
import * as THREE from 'three';
import { TAU, lerp, seeded, smooth } from './config';
import { CRUST, GL_LAVA } from './lava';
import { Leaves } from './leaves';
import { GL_SEEP_DEAD, SEEPED } from './seep';
import { boulder } from './stones';
import { GL_NOISE, SURFACE, TIME } from './textures';
import { GL_WATER, SWASH } from './water';
import { GeoBatch, M, isleOf } from './world';
import type { ScenerySlot } from './types';

/** A pool that spills over its bank on one side. */
export interface Pool {
  x: number;
  z: number;
  /** Its radius, and the height of what lies in it. */
  r: number;
  y: number;
  /** The angle it spills toward. */
  a: number;
  /** Height of the ground round it. */
  ground: (x: number, z: number) => number;
}
/** A hole in a steep face that lava runs out of: its middle, and the angle it faces. */
export interface Hole {
  at: THREE.Vector3;
  a: number;
  r: number;
}
/** How wide the bank round a pool is. */
const BANK = 2.1;

/** A pool lies level on sloping ground, so it is set between the height of the ground under it and that of its upper shore. */
export const pool = (x: number, z: number, r: number, a: number, ground: Pool['ground']): Pool => {
  let high = -Infinity;
  for (let k = 0; k < 12; k++) high = Math.max(high, ground(x + Math.cos((k / 12) * TAU) * r, z + Math.sin((k / 12) * TAU) * r));
  const mid = ground(x, z),
    low = ground(x + Math.cos(a) * r, z + Math.sin(a) * r);
  return { x, z, r, a, ground, y: Math.max(mid, Math.min(lerp(mid, high, 0.5), low + 1.4)) + 0.12 }; // on steep ground the bank would tower
};
/** How high what spills out of a pool runs, straight out from it, `d` metres from its middle. */
export const spill = (p: Pool, d: number, over = 0.16) => {
  const g = p.ground(p.x + Math.cos(p.a) * d, p.z + Math.sin(p.a) * d) + over;
  return Math.max(g, lerp(p.y + 0.05, g, smooth(p.r + 0.1, p.r + BANK, d)));
};

type Still = Record<ScenerySlot, THREE.BufferGeometry[]>;
/** Bank and stones. `isle` is the island whose light falls on them, or -1. */
const shore = (still: Still, p: Pool, isle: number, seed: number, { earth, stones }: { earth: number; stones: readonly number[] }) => {
  const rng = seeded(seed),
    b = new GeoBatch(rng, SURFACE.stone.scale),
    bank = new GeoBatch(rng, SURFACE.turf.scale), // of turf on an island, and on the volcano of the same rock as the stones
    c = new THREE.Color(earth),
    N = 28,
    ROWS = 3;
  b.patina = bank.patina = true;
  const rows = Array.from({ length: ROWS + 1 }, (_, i) =>
    Array.from({ length: N }, (_, j) => {
      const a = (j / N) * TAU,
        t = i / ROWS,
        out = p.r - 0.35 + t * (BANK + 0.35) * (0.85 + 0.3 * Math.abs(Math.sin(j * 2.4 + seed))),
        x = p.x + Math.cos(a) * out,
        z = p.z + Math.sin(a) * out,
        g = p.ground(x, z),
        door = smooth(0.62, 0.34, Math.abs(Math.atan2(Math.sin(a - p.a), Math.cos(a - p.a)))), // lower where it spills
        crest = p.y + lerp(0.16, -0.16, door);
      return new THREE.Vector3(x, i ? lerp(crest, g - 0.25, smooth(0.12, 1, t)) : p.y - 0.5, z);
    }),
  );
  for (let i = 0; i < ROWS; i++)
    for (let j = 0; j < N; j++) {
      const k = (j + 1) % N;
      bank.tri(rows[i][j], rows[i][k], rows[i + 1][j], c);
      bank.tri(rows[i][k], rows[i + 1][k], rows[i + 1][j], c);
    }
  const n = Math.round(p.r * 3.3);
  for (let k = 0; k < n; k++) {
    const by = k === 0 || k === n - 1, // the two it spills between are the biggest
      a = p.a + lerp(0.6, TAU - 0.6, k / (n - 1)) + (by ? 0 : (rng() - 0.5) * 0.25),
      d = p.r + 0.35 + (by ? 0.25 : rng() * 0.5),
      s = by ? 0.72 : 0.34 + rng() * 0.36,
      x = p.x + Math.cos(a) * d,
      z = p.z + Math.sin(a) * d;
    b.add(boulder(seed * 7 + k, 7, 1), M(x, Math.max(p.y, p.ground(x, z)) + s * 0.12, z, rng() * 6, rng() * 6, 0, s * 1.15, s * 0.8, s), stones[(rng() * stones.length) | 0], { sharp: 40 });
  }
  still.ruin.push(isleOf(b.build(), isle));
  still[isle < 0 ? 'ruin' : 'turf'].push(isleOf(bank.build(), isle));
};
/** Reeds in clumps, and a couple of low bushes. */
const reeds = (still: Still, p: Pool, isle: number, seed: number) => {
  const rng = seeded(seed + 77),
    b = new Leaves(),
    c = new THREE.Color(),
    up = new THREE.Vector3(0, 1, 0);
  for (const [turn, bush] of [[1.15, 0], [2.5, 1], [3.5, 0], [4.6, 0], [5.25, 1]]) {
    const a = p.a + turn + (rng() - 0.5) * 0.3,
      d = p.r + (bush ? 1.1 : 0.15),
      x = p.x + Math.cos(a) * d,
      z = p.z + Math.sin(a) * d;
    if (bush) {
      b.bush(x, p.ground(x, z) + 0.1, z, 1, rng() < 0.5 ? 0x5a8a4c : 0x6a9650, rng, 13);
      continue;
    }
    for (let k = 0; k < 7; k++) {
      const h = 1.3 + rng() * 1.3,
        u = x + (rng() - 0.5) * 1.1,
        v = z + (rng() - 0.5) * 1.1,
        w = rng() * TAU,
        foot = new THREE.Vector3(u, Math.max(p.y - 0.1, p.ground(u, v)), v),
        tall = new THREE.Vector3((rng() - 0.5) * 0.6, h, (rng() - 0.5) * 0.6);
      b.card('grass', foot, tall, new THREE.Vector3(Math.cos(w), 0, Math.sin(w)).multiplyScalar(0.42), up, c.setHex([0x7fa548, 0x5f9448, 0x9aa850][k % 3]), 0.5);
      if (k % 3 === 0) b.core(new THREE.CylinderGeometry(0.06, 0.08, 0.42, 5), M(foot.x + tall.x, foot.y + h, foot.z + tall.z), c.setHex(0x7a4a2c)); // a bulrush
    }
  }
  still.leaf.push(isleOf(b.build(), isle));
};

/** Discs that lie in the pools, welded into one. `aIn` is metres out from the middle, with x toward where it spills, then the radius and
    a number of its own. */
const discs = (list: readonly { m: THREE.Matrix4; r: number; seed: number }[], tongues: readonly Pool[] = []) => {
  const pos: number[] = [],
    at: number[] = [],
    ix: number[] = [],
    v = new THREE.Vector3(),
    N = 28,
    RINGS = 2;
  for (const { m, r, seed } of list) {
    const base = pos.length / 3;
    for (let i = 0; i <= RINGS; i++)
      for (let j = 0; j < (i ? N : 1); j++) {
        const a = (j / N) * TAU,
          d = (i / RINGS) * r,
          [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        v.set(x, 0, z).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        at.push(x, z, r, seed);
        const k = (j + 1) % N;
        if (i === 1) ix.push(base, base + 1 + k, base + 1 + j);
        if (i === 2) ix.push(base + 1 + j, base + 1 + k, base + 1 + N + j, base + 1 + k, base + 1 + N + k, base + 1 + N + j);
      }
  }
  // what runs over the bank, for lava only: elements.ts draws the water that does
  for (const p of tongues) {
    const base = pos.length / 3,
      C = Math.cos(p.a),
      S = Math.sin(p.a),
      LONG = 12;
    for (let i = 0; i <= LONG; i++)
      for (const [e, k] of [-1, -0.5, 0.5, 1].entries()) {
        const d = p.r - 0.5 + (i / LONG) * (BANK + 2.6),
          w = lerp(1, (p.r - 1.2) * 1.8, i / LONG) * k; // it ends as wide as the flow it joins (`flank` in volcano.ts)
        pos.push(p.x + C * d - S * w, spill(p, d, 0.14) - Math.abs(k) ** 3 * 0.12 , p.z + S * d + C * w);
        at.push(d, w, 0, Math.abs(k) < 1 ? smooth(1, 0.65, i / LONG) : 0); // no radius: it has no shore, and thins out at its sides and end
        const q = base + i * 4 + e;
        if (i && e) ix.push(q - 5, q - 4, q - 1, q - 4, q, q - 1);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aIn', new THREE.Float32BufferAttribute(at, 4));
  g.setIndex(ix);
  g.computeBoundingSphere();
  return g;
};
const surface = (body: string, uniforms: Record<string, THREE.IUniform>, transparent = false) => {
  const m = new THREE.ShaderMaterial({
    fog: true,
    transparent,
    side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `
      attribute vec4 aIn;
      varying vec4 vIn;
      varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vIn=aIn;
        vW=position;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec4 vIn;
      varying vec3 vW;
      ${GL_NOISE}
      #include <fog_pars_fragment>
      ${body}
      #include <fog_fragment>
      }
    `,
  });
  Object.assign(m.uniforms, { uTime: TIME }, uniforms);
  return m;
};
/** Still water: clear green at the shore and deep blue in the middle, where the spring wells up, with the sky on it and lily pads. */
const waterMaterial = () =>
  surface(
    `
      ${GL_WATER}
      ${GL_SEEP_DEAD}
      float ripple(vec2 q,float s){ return vn(q*.9+vec2(uTime*.25,s))*.7+vn(q*2.3-vec2(uTime*.4,s*3.))*.3; }
      void main(){
        float e=fogColor.r, d=length(vIn.xy), k=d/vIn.z, s=vIn.w*19.;
        vec2 q=vIn.xy;
        float h=ripple(q,s), rings=sin(d*7.-uTime*3.2)*exp(-d*1.1);
        vec3 n=normalize(vec3(h-ripple(q+vec2(.12,0.),s)+rings*q.x*.05, .5, h-ripple(q+vec2(0.,.12),s)+rings*q.y*.05));
        vec3 v=normalize(cameraPosition-vW);
        float sky=pow(1.-max(dot(n,v),0.),3.);
        vec3 c=waterAt(q+s,vec2(uTime*.22,0.),smoothstep(1.02,.62,k),v,e);
        c=mix(c,mix(vec3(1.02,.80,.72),vec3(.52,.34,.72),e),sky*.12);
        c+=vec3(1.,.95,.85)*(smoothstep(.76,.92,h)*.12+max(rings,0.)*.12);
        // drawn out into threads where it runs over the bank
        float run=smoothstep(vIn.z*.25,vIn.z*.95,q.x)*smoothstep(1.35,.5,abs(q.y));
        c=mix(c,vec3(1.02,.98,.96),run*smoothstep(.45,.75,texture2D(uSwash,vec2(q.y*.22,q.x*.16-uTime*.4)).r)*.7);
        for(int i=0;i<4;i++){
          float f=float(i), a=1.3+f*1.15+s*.13, r=.30+.11*fract(f*.618+s);
          vec2 o=q-vec2(cos(a),sin(a))*vIn.z*(.60+.12*sin(f*4.+s))-.05*vec2(sin(uTime*.6+f*2.),cos(uTime*.5+f));
          float t=atan(o.y,o.x)-f*1.9, l=length(o);
          float pad=smoothstep(r,r-.05,l)*(1.-smoothstep(.16,.10,abs(mod(t+3.14159,6.28318)-3.14159))*step(.06,l));
          c=mix(c,mix(vec3(.13,.34,.10),vec3(.30,.50,.15),smoothstep(0.,r,l)),pad);
          if(i<2){ float w=l-.045*cos(t*6.); c=mix(c,mix(vec3(1.2,.95,.35),vec3(1.05,.55,.72),smoothstep(.03,.07,w)),smoothstep(.17,.13,w)); }
        }
        // while the void holds the ground there, this is a hole into it
        float dead=seepDead(vW);
        if(dead>0.){
          float swirl=fbm(q*.55+vec2(sin(d*1.3-uTime*.12),cos(d*1.3-uTime*.12))*.9);
          vec3 pit=mix(vec3(.008,.004,.028),vec3(.13,.03,.30),smoothstep(.42,.75,swirl))+vec3(.22,.10,.80)*smoothstep(.80,1.,k);
          c=mix(c,pit,dead);
        }
        gl_FragColor=vec4(c,1.);
    `,
    { uSwash: SWASH, uSeep: SEEPED },
  );
/** Lava welling up: all but molten, with thin crust drifting out to the edge. `wake` is how awake the volcano is. */
const wellMaterial = (wake: { value: number }) =>
  surface(
    `
      uniform float uWake;
      ${GL_LAVA}
      void main(){
        vec3 c;
        float al=1.;
        if(vIn.z<.01){ // running, in the same streaks as the flow below it
          float hot=smoothstep(.30,.62,vn(vec2(vIn.y*1.0+4.,vIn.x*.5-uTime*.5+vIn.y*vIn.y*.25))*.6+vn(vec2(vIn.y*2.3,vIn.x*.9-uTime*.9+vIn.y*vIn.y*.4))*.4);
          c=mix(vec3(.55,.06,.012),vec3(2.9,.95,.13),hot);
          al=smoothstep(0.,.7,vIn.w);
        }else{
          float k=clamp(length(vIn.xy)/vIn.z,0.,1.);
          c=lavaAt(vIn.xy*5.+vIn.w*90.,mix(.17,.02,smoothstep(.5,1.,k)),fogColor.r);
          c+=vec3(1.7,.66,.10)*(.7+.3*sin(uTime*.8+vIn.w*20.))*smoothstep(.6,0.,k);
        }
        gl_FragColor=vec4(c*mix(.4,1.,uWake),al);
    `,
    { uWake: wake, uCrust: CRUST },
    true,
  );

/** The pools the waterfalls run out of: each with the island it is on. */
export const waterSprings = (scene: THREE.Scene, still: Still, list: readonly { pool: Pool; isle: number }[]) => {
  list.forEach(({ pool: p, isle }, i) => {
    shore(still, p, isle, 900 + i, { earth: 0x8d8a4a, stones: [0xbd9c86, 0xcab498, 0xa8927c] });
    reeds(still, p, isle, 900 + i);
  });
  const m = new THREE.Mesh(discs(list.map(({ pool: p }, i) => ({ m: M(p.x, p.y, p.z, 0, -p.a), r: p.r, seed: (i * 0.37) % 1 }))), waterMaterial());
  scene.add(m);
};
/** The wells and holes the lava comes out of. */
export const lavaSprings = (scene: THREE.Scene, still: Still, wells: readonly Pool[], holes: readonly Hole[], wake: { value: number }) => {
  const black = [0x3a2c34, 0x4a3840, 0x2e242b];
  wells.forEach((p, i) => shore(still, p, -1, 950 + i, { earth: 0x33262f, stones: black }));
  const rng = seeded(970),
    b = new GeoBatch(rng, SURFACE.stone.scale);
  b.patina = true;
  const faces = holes.map(({ at, a, r }, i) => {
    // x runs across the face, y up it and z out of it
    const m = M(at.x, at.y, at.z, 0, Math.PI / 2 - a);
    for (let k = 0; k < 9; k++) {
      const t = lerp(-0.45, Math.PI + 0.45, k / 8), // over the top and down both sides, and open below
        s = r * (0.42 + 0.3 * Math.sin((k / 8) * Math.PI) + rng() * 0.14);
      b.add(boulder(9700 + i * 10 + k, 8, 1), m.clone().multiply(M(Math.cos(t) * r * 1.2, Math.sin(t) * r * 1.2, 0.1 + 0.25 * Math.sin(t), rng() * 6, rng() * 6, 0, s, s * 0.85, s * 1.25)), black[k % 3], { sharp: 40 });
    }
    return { m: m.multiply(M(0, 0, 0.15, Math.PI / 2 + 0.12)), r: r * 1.12, seed: 0.2 + i * 0.17 };
  });
  still.ruin.push(isleOf(b.build(), -1));
  scene.add(new THREE.Mesh(discs([...wells.map((p, i) => ({ m: M(p.x, p.y, p.z, 0, -p.a), r: p.r, seed: 0.1 + i * 0.23 })), ...faces], wells), wellMaterial(wake)));
};
