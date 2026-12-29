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
export const SAND = 1,
  STARS = 2,
  FROST = 3,
  MOSS = 4,
  STORM = 5,
  BARE = 6;
/** Those whose world has not been designed yet have only what their view shows: the place, and nobody in it. */
export const SEEPS: readonly Seep[] = [
  { door: 1, reach: [29, 22.5], kind: SAND, pool: [14.5, 12.6, 2.9] },
  { door: 2, reach: [28, 20.5], kind: STARS, pool: null },
  { door: 3, reach: [14, 11.6], kind: FROST, pool: null },
  { door: 4, reach: [13.5, 11.2], kind: MOSS, pool: null },
  { door: 5, reach: [17.5, 14], kind: STORM, pool: null },
  { door: 6, reach: [22, 17.5], kind: BARE, pool: null },
];
/** By `kind`: the colour that the grass and the leaves round it take on, beside how light they are; how much of that the leaves of trees take; how
    much of the grass is gone from inside it; and the light that an open ring throws on the ground. */
const LOOK: Record<number, { fringe: Three; leaves: number; bare: number; shine: Three }> = {
  0: { fringe: [1, 1, 1], leaves: 0, bare: 0, shine: [0, 0, 0] },
  [SAND]: { fringe: [1.75, 1.25, 0.52], leaves: 0, bare: 1, shine: [1, 0.66, 0.3] },
  [STARS]: { fringe: [0.34, 0.5, 1.15], leaves: 0.55, bare: 1, shine: [0.5, 0.75, 1.7] },
  [FROST]: { fringe: [3, 3.4, 4], leaves: 0.7, bare: 1, shine: [0.35, 0.62, 0.9] },
  [MOSS]: { fringe: [0.62, 1.5, 0.3], leaves: 0.35, bare: 0.45, shine: [0.8, 1.5, 0.5] },
  [STORM]: { fringe: [0.42, 0.4, 0.4], leaves: 0.6, bare: 1, shine: [0.34, 0.34, 0.36] },
  [BARE]: { fringe: [1.25, 0.95, 1.1], leaves: 0.8, bare: 1, shine: [1.2, 0.35, 1.4] },
};
type Three = readonly [number, number, number];
/** How much of the grass there is gone, 0 to 1. */
export const bareAt = (s: Seep, x: number, z: number) => smooth(1.12, 0.86, seepAt(s, x, z)) * LOOK[s.kind].bare;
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
/** Whether sand or snow lies over the old ground there. */
export const drifts = ({ kind }: Seep) => kind === SAND || kind === FROST;
/** How high it has drifted. None in the ring itself, whose height goes by the ground, and none in the pool. */
export const drift = (s: Seep, x: number, z: number) => {
  if (!drifts(s)) return 0;
  const q = seepAt(s, x, z);
  if (q > 1) return 0;
  const [o, c] = from(s, x, z);
  if (s.kind === FROST) return (0.25 + 0.55 * (0.5 + 0.5 * Math.sin(o * 0.42 + 1.4 * Math.sin(c * 0.3 + 1)))) * smooth(1.2, 4, Math.abs(o)) * smooth(1, 0.65, q);
  const wave = 0.5 + 0.5 * Math.sin(Math.abs(o) * 0.55 + 1.2 * Math.sin(c * 0.17 + 0.7) - 1.2),
    foot = 1.5 * Math.exp(-((Math.abs(c) - 15) ** 2) / 16 - (Math.abs(o) - 4.5) ** 2 / 14), // heaped against the feet of the ring
    wet = s.pool ? smooth(s.pool[2] + 1.5, s.pool[2] + 4.5, Math.hypot(o - s.pool[0], c - s.pool[1])) : 1;
  return (0.85 * wave ** 1.6 + foot) * smooth(1.5, 5, Math.abs(o)) * smooth(1, 0.6, q) * wet;
};

/** Out where all of it is alive, and what is reached first is some way behind the edge of that. */
export const WHOLE = 1.6;
/** How far out the void has got once `soak` of it has soaked in: at 0 nowhere, at 1 past the last of it. */
export const taken = (soak: number) => lerp(-0.2, WHOLE + 0.2, soak);
/** How bright the lightning is just now, over the island that has any. */
export const FLASH = { value: 0 };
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
  ${list('vec4', 'SEEP_FRINGE', i => [...LOOK[seepOf(i)?.kind ?? 0].fringe, LOOK[seepOf(i)?.kind ?? 0].leaves])}
  ${list('vec3', 'SEEP_SHINE', i => LOOK[seepOf(i)?.kind ?? 0].shine)}
  float seepAt(vec2 w, int s){
    vec2 d = w - SEEP_AT[s].xy, n = SEEP_AT[s].zw;
    return length(vec2(dot(d, n), d.x * n.y - d.y * n.x) * SEEP_BY[s].xy) + .075 * sin(w.x * .21 + 1.7 * sin(w.y * .13)) + .05 * sin(w.y * .37 + w.x * .16);
  }
  vec2 bendy(vec2 w){ return vec2(sin(w.y * .7 + 1.3 * sin(w.x * .31)), sin(w.x * .6 + 1.7 * sin(w.y * .27))) * .7; }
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

/** For what grows in the grass round it: `seepBy` is how far the grass at the spot `w` has turned, how much of that is the void's doing, and into what. */
export const GL_SEEP_BY = /* glsl */ `
  ${GL_SEEP}
  vec2 seepBy(vec3 w, out vec3 tint){
    tint = vec3(1.);
    for (int s = 0; s < ${N}; s++) {
      if (SEEP_BY[s].z < .5 || abs(w.y - SEEP_BY[s].w - 5.) > 14.) continue;
      float q = seepAt(w.xz, s);
      tint = SEEP_FRINGE[s].rgb;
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
      float parched = smoothstep(SEEP_BY[vSeep].z < 1.5 ? 1.36 : 1.2, .92, sq + (broad - .5) * .3);
      float lum = dot(diffuseColor.rgb, vec3(.35, .5, .15));
      diffuseColor.rgb = mix(diffuseColor.rgb, SEEP_FRINGE[vSeep].rgb * lum, parched * .75);

      float near = exp(-patFar * .014), mids = exp(-patFar * .006);
      float t = uTime, bend = 2.6 * patNoise(sw * .11 + 3.) + .8 * patNoise(sw * .37);
      int kind = int(SEEP_BY[vSeep].z);
      vec3 soil = vec3(.1), lean = vec3(0.), glow = vec3(0.); // its colour, which way it leans, and its own light while it is alive
      if (kind == 1) {
        // ripples lie across the wind, which blows out of the ring both ways, in two sets that nearly agree
        float run = abs(so);
        float p1 = run * 4.6 + bend * 3.2, p2 = run * 5.1 + sc * .55 + bend * 4.1;
        float crest = .5 + .28 * sin(p1) + .22 * sin(p2), slope = (.6 * cos(p1) + .5 * cos(p2)) * near;
        float sift = broad * .62 + patNoise(vec2(sc * .33 + bend, run * .07)) * .38;
        soil = mix(vec3(.80, .40, .115), vec3(1.05, .62, .20), smoothstep(.26, .52, sift));
        soil = mix(soil, vec3(1.2, .86, .40), smoothstep(.50, .78, sift) * .85);
        soil *= mix(1., .66 + .62 * crest, near) * (.92 + .16 * small);
        // and what is on the move over it now, in long snakes
        float snake = 1. - abs(patNoise(vec2(sc * .30 + bend * .9, run * .055 - t * .9)) * 2. - 1.);
        snake = snake * snake * snake * smoothstep(.35, .7, patNoise(vec2(sc * .11, run * .05 - t * .7)));
        soil = mix(soil, vec3(1.35, 1.02, .52), snake * .6 * mids * (1. - dead));
        lean = vec3(sn.x, 0., sn.y) * sign(so) * slope * .5;
      } else if (kind == 2) {
        // the night sky lies on the ground, with the ways of the planets let into it in gold, round the ring
        float veil = patNoise(sw * .16 + vec2(t * .02, 3.)) * .6 + patNoise(sw * .41 - t * .015) * .4, far = length(sd);
        soil = mix(vec3(.006, .012, .05), vec3(.016, .038, .15), broad);
        glow = vec3(.02, .07, .40) * smoothstep(.45, .8, veil) + vec3(.02, .16, .26) * smoothstep(.5, .85, patNoise(sw * .23 + 19.));
        for (int i = 0; i < 2; i++) {
          float size = i == 0 ? 1.1 : .42;
          vec2 cell = floor(sw * size + 7.), at = fract(sw * size + 7.) - .5;
          float h = patHash(cell + float(i) * 31.);
          vec2 d = abs(at - (vec2(patHash(cell + 3.), patHash(cell + 9.)) - .5) * .5);
          float star = smoothstep(.13, .02, d.x + d.y) + .7 * smoothstep(.022, .0, min(d.x, d.y)) * smoothstep(.36, .05, d.x + d.y);
          glow += mix(vec3(.75, .9, 1.7), vec3(1.7, 1.25, .7), step(.7, patHash(cell + 5.))) * star * step(.62, h) * (.55 + .45 * sin(t * (.7 + h * 2.) + h * 50.)) * (i == 0 ? near : mids) * 1.1;
        }
        for (int i = 0; i < 4; i++) {
          float R = 7.5 + float(i) * 5.2, wide = .07 + patFar * .0012, line = smoothstep(wide * 1.8, wide * .7, abs(far - R)), a = t * (.16 - .03 * float(i)) + float(i) * 2.1;
          float ball = length(sd - R * vec2(cos(a), sin(a)));
          soil = mix(soil, vec3(.95, .55, .16), line * mids);
          glow += (vec3(1.05, .55, .14) * line * .55 + mix(vec3(1.8, 1.2, .5), vec3(.5, 1.1, 1.9), float(i & 1)) * (smoothstep(.62, .5, ball) + .30 * exp(-ball * 1.6))) * mids;
        }
      } else if (kind == 3) {
        // snow, blown off the ice here and there
        float lump = patNoise(sw * .55 + 2.), deep = patNoise(sw * .19 + 40.) * .65 + small * .35;
        soil = mix(vec3(.62, .76, .98), vec3(1.15, 1.2, 1.25), smoothstep(.25, .75, lump * .6 + broad * .4));
        float ice = smoothstep(.56, .64, deep), rift = abs(patNoise(sw * .8 + bendy(sw)) - .5);
        soil = mix(soil, mix(vec3(.10, .34, .52), vec3(.40, .70, .86), smoothstep(.0, .5, patNoise(sw * 1.1 + 5.))) + vec3(.55) * smoothstep(.035, .0, rift), ice);
        lean = (vec3(patNoise(sw * .9 + vec2(.35, 0.)), 0., patNoise(sw * .9 + vec2(0., .35))) - vec3(1., 0., 1.) * patNoise(sw * .9)) * 1.1 * (1. - ice) * near;
        vec2 cell = floor(sw * 5.);
        float h = patHash(cell);
        glow = vec3(.9, 1.2, 1.6) * step(.93, h) * smoothstep(.3, .05, length(fract(sw * 5.) - .5)) * pow(.5 + .5 * sin(t * 1.3 + h * 90.), 6.) * near + mix(vec3(.10, .13, .19), vec3(.02, .10, .16), ice); // snow holds the light
      } else if (kind == 4) {
        // cushions of moss with small flowers in it
        float puff = patNoise(sw * 1.3 + bendy(sw)), fine = patNoise(sw * 6.);
        soil = mix(vec3(.035, .10, .018), vec3(.20, .36, .045), smoothstep(.2, .8, puff * .65 + fine * .2 + broad * .2));
        soil = mix(soil, vec3(.42, .52, .08), smoothstep(.62, .9, puff) * .7);
        lean = (vec3(patNoise(sw * 1.3 + bendy(sw) + vec2(.3, 0.)), 0., patNoise(sw * 1.3 + bendy(sw) + vec2(0., .3))) - vec3(1., 0., 1.) * puff) * 1.7 * near;
        vec2 cell = floor(sw * 1.5), at = fract(sw * 1.5) - .5 - (vec2(patHash(cell + 3.), patHash(cell + 9.)) - .5) * .5;
        float h = patHash(cell), petal = smoothstep(.02, -.02, length(at) - .15 - .05 * cos(atan(at.y, at.x) * 5.)) * step(.72, h);
        soil = mix(soil, mix(h > .86 ? vec3(1., .34, .45) : vec3(1., .88, .72), vec3(1., .66, .10), smoothstep(.07, .05, length(at))), petal * mids);
      } else if (kind == 5) {
        // rock that lightning has run through, in the rain
        float rock = patNoise(sw * .8 + bendy(sw)), wet = smoothstep(.44, .62, patNoise(sw * .26 + 60.) * .8 + patNoise(sw * .9 + 9.) * .2), rift = abs(patNoise(sw * .62 + bendy(sw) * 1.4) - .5);
        soil = mix(vec3(.020, .019, .020), vec3(.085, .088, .10), rock * .7 + small * .3) * (1. - .7 * smoothstep(.05, .0, rift));
        vec2 cell = floor(sw * 1.1), at = fract(sw * 1.1) - .5;
        float age = fract(t * 1.4 + patHash(cell)), drop = smoothstep(.05, .0, abs(length(at) - age * .45)) * (1. - age) * near;
        soil = mix(soil, vec3(.018, .021, .030) + vec3(.62, .58, .52) * drop + vec3(.10, .115, .15) * smoothstep(.35, .9, patNoise(sw * .7 + vec2(t * .25, bend))), wet);
        lean = (vec3(patNoise(sw * .8 + bendy(sw) + vec2(.3, 0.)), 0., patNoise(sw * .8 + bendy(sw) + vec2(0., .3))) - vec3(1., 0., 1.) * rock) * 1.8 * (1. - wet) * near;
        // it has left forked burns out from the ring, which light up with every flash
        float way = atan(sd.y, sd.x) * 14. / 6.28318 + 1.5 * patNoise(sw * .5) + .8 * patNoise(sw * 1.3), fork = abs(fract(way) - .5);
        fork = smoothstep(.035, .0, fork) * smoothstep(1., .55, sq) + .8 * smoothstep(.02, .0, abs(patNoise(sw * .7 + 23.) - .5)) * smoothstep(.95, .5, sq);
        glow = vec3(2.1, 1.35, .22) * fork * (.42 + .16 * sin(t * 9. + sq * 20.) + 1.8 * uFlash) + vec3(.055, .05, .045) * uFlash * (.5 + wet);
      } else if (kind == 6) {
        // pale stone that has come apart in plates, with the void's own light standing between them. They rock, each by itself
        vec2 cell = sw * .27 + (patNoise(sw * .5) - .5) * .5, own2 = vec2(0.), toward = vec2(0.);
        float d1 = 9., d2 = 9.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 c = floor(cell) + vec2(float(x), float(y)), d = c + .12 + .76 * vec2(patHash(c + 3.), patHash(c + 17.)) - cell;
          float q = dot(d, d);
          if (q < d1) { d2 = d1; d1 = q; own2 = c; toward = d; } else d2 = min(d2, q);
        }
        float id = patHash(own2 + 41.), gap = sqrt(d2) - sqrt(d1), wide = .05 + .13 * smoothstep(1.05, .3, sq) * (.75 + .25 * sin(t * .5 + id * 6.3)), plate = smoothstep(wide, wide + .035, gap);
        soil = mix(vec3(.46, .36, .41), vec3(.94, .82, .92), id * .55 + broad * .3 + small * .2) * (.72 + .28 * smoothstep(wide, wide + .22, gap)) * plate;
        glow = (vec3(1.4, .14, 1.5) * smoothstep(wide, .0, gap) + vec3(.16, .01, .20)) * (1. - plate) * (.75 + .25 * sin(t * 1.1 + sq * 6.));
        lean = vec3(cos(id * 40. + t * .4), 0., sin(id * 40. + t * .4)) * .22 * plate;
      }

      // the void's: ash, with no colour left in it
      vec3 ash = vec3(.235, .20, .275) * (.55 + .75 * dot(soil, vec3(.4, .45, .15)) / .5);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .52, .74) * dot(diffuseColor.rgb, vec3(.4, .45, .15)), parched * dead * .85);
      vec3 ground = mix(soil, ash, dead);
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
      // an open ring shines on what is in front of it
      burn += (glow + soil * SEEP_SHINE[vSeep] * (.10 + .34 * exp(-sq * 3.2))) * lies * (1. - dead);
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
  Object.assign(sh.uniforms, { uSeep: SEEPED, uTime: TIME, uFlash: FLASH });
  sh.vertexShader = 'flat varying int vSeep;\nvarying vec3 vNormalW;\n' + sh.vertexShader.replace('vPatIsle = vec4(', `${VERT} vNormalW = normal;\n vPatIsle = vec4(`);
  sh.fragmentShader = ('uniform float uTime, uFlash;\nflat varying int vSeep;\nvarying vec3 vNormalW;\n' + GL_SEEP + sh.fragmentShader).replace('// --- baked light:', PAINT + '\n// --- baked light:');
};
/** Takes the colour out of leaves that stand in what the void holds. */
export const drained: ShaderPatch = sh => {
  sh.uniforms.uSeep = SEEPED;
  sh.vertexShader = GL_SEEP + 'varying float vDrained; varying vec4 vTint;\n' + sh.vertexShader.replace(
    'vPatIsle = vec4(',
    `vDrained = 0.; vTint = vec4(1., 1., 1., 0.);
    #ifdef USE_BATCHING
      int seep = ${slot('patI')};
      if (seep >= 0) { float q = seepAt(vPatW.xz, seep); vDrained = seepVoid(q, seep) * smoothstep(1.3, 1., q); vTint = SEEP_FRINGE[seep] * vec4(1., 1., 1., smoothstep(1.35, .9, q)); }
    #endif
    vPatIsle = vec4(`,
  );
  sh.fragmentShader = 'varying float vDrained; varying vec4 vTint;\n' + sh.fragmentShader.replace('// --- baked light:', 'diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb * dot(diffuseColor.rgb, vec3(.35, .5, .15)), vTint.a);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .52, .74) * dot(diffuseColor.rgb, vec3(.4, .45, .15)), vDrained * .9);\n// --- baked light:');
};
