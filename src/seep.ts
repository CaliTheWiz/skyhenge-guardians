/* SKYHENGE GUARDIANS / seep.ts
   Each world has begun to come through its ring, onto the island that the ring stands on: strongest at the stones, on half of the island at the
   most, and thinning out into the grass. While the void holds the ring shut it has all of that ground as well: the world there is
   drained of its colour, nothing of it moves, and void lies over it.
     SEEPS     which worlds have come through so far, and how far
     seepAt    how far out in that a spot is, written twice, here and for the shaders, so that what stands there and what is painted agree
     seeping   the change to the islands' turf that paints it, `drained` the one to their leaves
   What stands on it is in overgrowth.ts. */
import * as THREE from 'three';
import { lerp, smooth } from './config';
import { ISLANDS, PORTALS, facing } from './layout';
import { TIME } from './textures';
import type { ShaderPatch } from './types';

/** A place on an island, as metres out in front of the ring (or behind it, below 0) and metres to its right as you come at it. */
export type Out = readonly [out: number, side: number];
export interface Seep {
  /** Which of PORTALS. */
  readonly door: number;
  /** How far it reaches out of the ring to the front and the back, and how far to each side. */
  readonly reach: Out;
  /** Which way the shader paints it. */
  readonly kind: number;
  /** A small pool: where, and how wide. */
  readonly pool: readonly [out: number, side: number, r: number] | null;
}
const SAND = 1;
/** Only worlds that have been designed. An island whose world has nothing here is left as it was. */
export const SEEPS: readonly Seep[] = [{ door: 1, reach: [29, 22.5], kind: SAND, pool: [14.5, 12.6, 2.9] }];
export const seepOn = (isle: number) => SEEPS.find(s => PORTALS[s.door].isle === isle) ?? null;

const spots = PORTALS.map((_, i) => facing(i));
/** Where in the world a place on one is, and the other way round. */
export const seepSpot = ({ door }: Seep, [out, side]: Out): [x: number, z: number] => {
  const { x, z, nx, nz } = spots[door];
  return [x + nx * out + nz * side, z + nz * out - nx * side];
};
const from = ({ door }: Seep, x: number, z: number): Out => {
  const { x: X, z: Z, nx, nz } = spots[door];
  return [(x - X) * nx + (z - Z) * nz, (x - X) * nz - (z - Z) * nx];
};
/** How far out a spot is: 0 in the ring, 1 where the last of it ends. */
export const seepAt = (s: Seep, x: number, z: number) => {
  const [o, c] = from(s, x, z);
  return Math.hypot(o / s.reach[0], c / s.reach[1]) + 0.075 * Math.sin(x * 0.21 + 1.7 * Math.sin(z * 0.13)) + 0.05 * Math.sin(z * 0.37 + x * 0.16);
};
/** How high sand has drifted over the old ground there. None in the ring itself, whose height goes by the ground, and none in the pool. */
export const drift = (s: Seep, x: number, z: number) => {
  if (s.kind !== SAND) return 0;
  const q = seepAt(s, x, z);
  if (q > 1) return 0;
  const [o, c] = from(s, x, z),
    wave = 0.5 + 0.5 * Math.sin(Math.abs(o) * 0.55 + 1.2 * Math.sin(c * 0.17 + 0.7) - 1.2),
    foot = 1.5 * Math.exp(-((Math.abs(c) - 15) ** 2) / 16 - (Math.abs(o) - 4.5) ** 2 / 14), // heaped against the feet of the ring
    wet = s.pool ? smooth(s.pool[2] + 1.5, s.pool[2] + 4.5, Math.hypot(o - s.pool[0], c - s.pool[1])) : 1;
  return (0.85 * wave ** 1.6 + foot) * smooth(1.5, 5, Math.abs(o)) * smooth(1, 0.6, q) * wet;
};

/** Out where all of it is alive, and what is reached first is some way behind the edge of that. */
export const WHOLE = 1.6;
/** How far out the void has got once `soak` of it has soaked in: at 0 nowhere, at 1 past the last of it. */
export const taken = (soak: number) => lerp(-0.2, WHOLE + 0.2, soak);
/** For each of PORTALS: how far out its world has come to life again, as `seepAt` counts, less than 0 while it is all the void's; how hard the
    void flares there just now; and how far out the void has got (`taken`). */
export const SEEPED = { value: PORTALS.map(() => new THREE.Vector3(-1, 0, taken(1))) };

const N = PORTALS.length,
  f = (v: number) => v.toFixed(4),
  list = (type: string, name: string, of: (i: number) => readonly number[]) => `const ${type} ${name}[${N}] = ${type}[${N}](${PORTALS.map((_, i) => `${type}(${of(i).map(f).join(',')})`).join(',')});`,
  seepOf = (i: number) => SEEPS.find(s => s.door === i);
const GL_SEEP = /* glsl */ `
  uniform vec3 uSeep[${N}];
  ${list('vec4', 'SEEP_AT', i => [spots[i].x, spots[i].z, spots[i].nx, spots[i].nz])}
  ${list('vec4', 'SEEP_BY', i => [...(seepOf(i)?.reach.map(r => 1 / r) ?? [1, 1]), seepOf(i)?.kind ?? 0, ISLANDS[PORTALS[i].isle][3]])}
  float seepAt(vec2 w, int s){
    vec2 d = w - SEEP_AT[s].xy, n = SEEP_AT[s].zw;
    return length(vec2(dot(d, n), d.x * n.y - d.y * n.x) * SEEP_BY[s].xy) + .075 * sin(w.x * .21 + 1.7 * sin(w.y * .13)) + .05 * sin(w.y * .37 + w.x * .16);
  }
  // how much of the ground is the void's, q out from ring s
  float seepVoid(float q, int s){ return smoothstep(-.06, .10, q - uSeep[s].x) * smoothstep(.06, -.10, q - uSeep[s].z); }
`;
/** Which ring's an island is, or -1, written out for the shader. */
const slot = (isle: string) => SEEPS.reduceRight((rest, s) => `${isle} == ${PORTALS[s.door].isle} ? ${s.door} : ${rest}`, '-1');

/** For something drawn by its own shader, such as water: how dead the spot `w` in the world is, 0 to 1. */
export const GL_SEEP_DEAD = /* glsl */ `
  ${GL_SEEP}
  float seepDead(vec3 w){
    for (int s = 0; s < ${N}; s++) {
      if (SEEP_BY[s].z < .5 || abs(w.y - SEEP_BY[s].w - 5.) > 14.) continue;
      float q = seepAt(w.xz, s);
      if (q < 1.) return seepVoid(q, s) * smoothstep(.95, .8, q);
    }
    return 0.;
  }
`;

/** For what grows in the grass round it: `seepBy` is how parched the spot `w` is, and how much of that is the void's doing. */
export const GL_SEEP_BY = /* glsl */ `
  ${GL_SEEP}
  vec2 seepBy(vec3 w){
    for (int s = 0; s < ${N}; s++) {
      if (SEEP_BY[s].z < .5 || abs(w.y - SEEP_BY[s].w - 5.) > 14.) continue;
      float q = seepAt(w.xz, s);
      if (q < 1.45) return smoothstep(1.45, 1.05, q) * vec2(1., seepVoid(q, s));
    }
    return vec2(0.);
  }
`;

/** Runs before the light that is baked for the ground is read. What it finds: patN, the way the ground faces, patH, how high its picture stands there, and
    patFar, metres from the lens. */
const PAINT = /* glsl */ `
  if (vSeep >= 0) {
    vec2 sw = vPatW.xz;
    float sq = seepAt(sw, vSeep);
    if (sq < 1.5) {
      vec2 sn = SEEP_AT[vSeep].zw, sd = sw - SEEP_AT[vSeep].xy;
      float so = dot(sd, sn), sc = sd.x * sn.y - sd.y * sn.x;
      float broad = patNoise(sw * .19) * .6 + patNoise(sw * .47 + 7.) * .4, small = patNoise(sw * 1.7);
      // it is on between the tufts first, and over them further in
      float lies = smoothstep(1.06, .90, sq + (broad - .5) * .34 + (small - .5) * .14 + (patH - .5) * .16);
      float dead = seepVoid(sq, vSeep), flare = uSeep[vSeep].y;
      // the grass round it is parched
      float parched = smoothstep(1.36, .92, sq + (broad - .5) * .3);
      float lum = dot(diffuseColor.rgb, vec3(.35, .5, .15));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.75, 1.25, .52) * lum, parched * .75);

      float near = exp(-patFar * .014), mids = exp(-patFar * .006);
      // ripples lie across the wind, which blows out of the ring both ways, in two sets that nearly agree
      float bend = 2.6 * patNoise(sw * .11 + 3.) + .8 * patNoise(sw * .37), run = abs(so);
      float p1 = run * 4.6 + bend * 3.2, p2 = run * 5.1 + sc * .55 + bend * 4.1;
      float crest = .5 + .28 * sin(p1) + .22 * sin(p2), slope = (.6 * cos(p1) + .5 * cos(p2)) * near;
      float sift = broad * .62 + patNoise(vec2(sc * .33 + bend, run * .07)) * .38;
      vec3 sand = mix(vec3(.80, .40, .115), vec3(1.05, .62, .20), smoothstep(.26, .52, sift));
      sand = mix(sand, vec3(1.2, .86, .40), smoothstep(.50, .78, sift) * .85);
      sand *= mix(1., .66 + .62 * crest, near) * (.92 + .16 * small);
      // and what is on the move over it now, in long snakes
      float t = uTime, snake = 1. - abs(patNoise(vec2(sc * .30 + bend * .9, run * .055 - t * .9)) * 2. - 1.);
      snake = snake * snake * snake * smoothstep(.35, .7, patNoise(vec2(sc * .11, run * .05 - t * .7)));
      sand = mix(sand, vec3(1.35, 1.02, .52), snake * .6 * mids * (1. - dead));
      vec3 lean = vec3(sn.x, 0., sn.y) * sign(so) * slope * .5;

      // the void's: ash, with no colour left in it
      vec3 ash = vec3(.235, .20, .275) * (.55 + .75 * dot(sand, vec3(.4, .45, .15)) / .5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .52, .74) * dot(diffuseColor.rgb, vec3(.4, .45, .15)), parched * dead * .85);
      vec3 ground = mix(sand, ash, dead);
      float seam = (broad - .5) + .30 * (patNoise(sw * .9 - t * .03) - .5) + .12 * (small - .5);
      // it lies thickest by the stones, in tongues, and has split the ground between them
      float tongue = seam + mix(.17, -.24, smoothstep(.15, 1., sq)) + flare * .10;
      float pit = smoothstep(0., .03, tongue) * dead;
      float split = smoothstep(.045, .0, abs(patNoise(sw * .26 + bend * .35 + 11.) - .5)) * smoothstep(1.02, .6, sq) * dead;
      float beat = .75 + .25 * sin(t * 1.7 - sq * 7.);
      ground = mix(ground, vec3(.012, .006, .035), max(pit, split * .85));
      diffuseColor.rgb = mix(diffuseColor.rgb, ground, max(lies, max(pit, split) * smoothstep(1.12, .95, sq)));
      vec3 burn = vec3(.30, .13, 1.05) * (smoothstep(.085, .0, abs(tongue - .012)) * dead * smoothstep(1.12, .9, sq) + split * split * .55) * beat;
      // a few stars down in it
      vec2 cell = floor(sw * 2.6), at = fract(sw * 2.6) - .5;
      float h = patHash(cell);
      burn += vec3(.75, .7, 1.2) * pit * step(.86, h) * smoothstep(.16, .03, length(at - (vec2(patHash(cell + 3.), patHash(cell + 9.)) - .5) * .6)) * (.5 + .5 * sin(t * (1. + h * 2.) + h * 40.)) * mids;
      burn *= 1. + 2.2 * flare;
      // and where it is being burnt off
      float edge = sq - uSeep[vSeep].x;
      burn += (vec3(2.6, 1.15, .28) * smoothstep(.10, .0, abs(edge + .02)) + vec3(.7, .22, 1.9) * smoothstep(.12, .0, abs(edge - .10))) * step(0., uSeep[vSeep].x) * smoothstep(1.3, .9, sq);
      // or being taken
      burn += vec3(.45, .18, 1.6) * smoothstep(.05, .0, abs(sq - uSeep[vSeep].z + .02 + (small - .5) * .10)) * smoothstep(1.3, .9, sq);
      // an open ring shines on the sand in front of it
      burn += sand * vec3(1., .66, .30) * lies * (1. - dead) * (.10 + .34 * exp(-sq * 3.2));
      totalEmissiveRadiance += burn;
      patN = normalize(mix(patN, normalize(vec3(0., 1., 0.) * .25 + normalize(vNormalW) - lean), lies * (1. - pit)));
    }
  }
`;
const VERT = /* glsl */ `vSeep = -1;
  #ifdef USE_BATCHING
    vSeep = ${slot('patI')};
  #endif
`;
/** Paints it on the turf of the islands. */
export const seeping: ShaderPatch = sh => {
  Object.assign(sh.uniforms, { uSeep: SEEPED, uTime: TIME });
  sh.vertexShader = 'flat varying int vSeep;\nvarying vec3 vNormalW;\n' + sh.vertexShader.replace('vPatIsle = vec4(', `${VERT} vNormalW = normal;\n vPatIsle = vec4(`);
  sh.fragmentShader = ('uniform float uTime;\nflat varying int vSeep;\nvarying vec3 vNormalW;\n' + GL_SEEP + sh.fragmentShader).replace('// --- baked light:', PAINT + '\n// --- baked light:');
};
/** Takes the colour out of leaves that stand in what the void holds. */
export const drained: ShaderPatch = sh => {
  sh.uniforms.uSeep = SEEPED;
  sh.vertexShader = GL_SEEP + 'varying float vDrained;\n' + sh.vertexShader.replace(
    'vPatIsle = vec4(',
    `vDrained = 0.;
    #ifdef USE_BATCHING
      int seep = ${slot('patI')};
      if (seep >= 0) { float q = seepAt(vPatW.xz, seep); vDrained = seepVoid(q, seep) * smoothstep(1.3, 1., q); }
    #endif
    vPatIsle = vec4(`,
  );
  sh.fragmentShader = 'varying float vDrained;\n' + sh.fragmentShader.replace('// --- baked light:', 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .52, .74) * dot(diffuseColor.rgb, vec3(.4, .45, .15)), vDrained * .9);\n// --- baked light:');
};
