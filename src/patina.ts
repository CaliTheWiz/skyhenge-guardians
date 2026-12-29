/* SKYHENGE GUARDIANS / patina.ts
   One shader for everything carved: stone, gold and painted hulls all answer to the same light and wear the same way.
   It adds four things to the standard lit material, the way big games do:
     shade    creases and contact points go dark, from light baked while the game loads (bake.ts)
     wear     sharp outside edges are chipped pale, or rubbed back to bright gold
     dirt     grime sits in the hollows of the surface and wherever the sky can't reach; moss takes the sheltered tops
     bounce   sunlit ground throws its colour back up, rune strokes light the stone around them, lava lights from below
   A mesh opts in with two attributes, aLook (shade, gold, glow) and aEdge (see bake.ts). Without them it still takes the
   baked light, and simply has no creases or worn edges. Open ground is drawn `bare`, with the baked light and nothing else,
   because it fills most of the screen and must stay cheap.
   Every lit thing in the game is drawn with this: islands, canyon, ruins, ships, enemies and both bosses. */
import * as THREE from 'three';
import { CFG } from './config';
import { ECL, SURFACE, lensFade, surfaceTexture } from './textures';
import { ISLANDS } from './layout';
import { GL_GRAIN, grain } from './grain';
import { hides } from './hulls';
import type { IsleMap } from './bake';
import type { Grain } from './grain';
import type { ShaderPatch, SurfaceKind } from './types';

/** The carved stone the ruins are cut from, palest first, and the dark stone of the sky spires. */
export const CARVED = { stone: [0xd9c6a4, 0xcdb793, 0xc2aa88, 0xb89f80], warm: 0xb9997c, belly: 0xe2d2b8, dark: 0x4a3d6b };
/** How strongly each kind of surface takes each layer. `under` is what wear exposes: 0 paler stone, 1 the gold beneath paint. */
export interface PatinaSpec {
  wear?: number;
  moss?: number;
  dirt?: number;
  /** 1 makes the whole material gold; otherwise the mesh marks its gold parts in aLook. */
  gold?: number;
  under?: number;
  /** 0 wears every edge evenly, as on old stone; 1 breaks the wear into chips, as on paint. */
  chip?: number;
  /** How far gold keeps its own warm colour when the light round it has none, as in the eclipse. */
  gild?: number;
  /** How far the surface's own relief darkens and lifts its colour, in place of the surface's usual range. */
  tone?: [number, number];
  /** For open ground: baked light and grime only, in a shorter shader. The mesh needs no aLook or aEdge. */
  bare?: boolean;
  /** For open ground: which picture of ground or rock is laid on it from three sides, how many metres that spans, and how deep it cuts. */
  grain?: { of: Grain; span: number; deep: number };
  /** For ships, enemies and bosses: the mesh says which surface each part wears (hulls.ts), and this how deep it cuts, how rough its
      hollows and its high places are, and what is let into it: a colour that shines, and how much of it is gold wire. */
  hide?: { deep: number; rough: readonly [number, number]; glow?: readonly [number, number, number]; wire?: number };
}

/** Dark carved obsidian, for enemies and the Void Titan: grime in the hollows, and gold where the edges have rubbed through. */
export const OBSIDIAN: PatinaSpec = { wear: 1, dirt: 0.7, under: 0.7, chip: 0.3 };
/** The same stone seen closer to: black glass in shells, with cold light in its cracks. For enemies and both bosses' armour. */
const SHELL = { deep: 1.15, rough: [0.62, 0.2], glow: [0.62, 0.34, 2.1] } as const;
/** The Void Titan's stone: the same, but its gold stays gold under a violet sky, or its mask and crown turn red. */
export const GILDED: PatinaSpec = { wear: 0.9, dirt: 0.55, under: 0.7, chip: 0.3, gild: 1 };
export const REGAL: PatinaSpec = { ...GILDED, tone: [0.4, 1.7], hide: SHELL };
/** What ships are painted with: lacquer over gold, with gold wire let into it. */
export const LACQUER: PatinaSpec = { wear: 1, dirt: 0.9, under: 1, chip: 1, tone: [0.3, 1.22], hide: { deep: 1.25, rough: [0.7, 0.3], wire: 1 } };
/** Beaten and chased gold. */
export const BEATEN: PatinaSpec = { gold: 1, wear: 1, dirt: 0.9, tone: [1, 1], hide: { deep: 1, rough: [0.6, 0.3] } };
/** Riveted metal over gold: cages and armour plates. */
export const PLATE: PatinaSpec = { wear: 1, dirt: 0.9, under: 1, chip: 0.6 };

/** The brightest the sun or rim light may flash off any lit surface. A polished facet that catches the sun squarely works out
    tens of thousands of times brighter than the sky: enough to flood the screen, and past what the picture can hold. */
const GLINT = 6;
THREE.ShaderChunk.lights_fragment_end += `\n  reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(${GLINT.toFixed(1)}));\n`;

/* A muzzle flash or a blast is dark most of the time, and shines on little even when lit, but every point on screen used to
   work out its light from all of them. */
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(
  /(getPointLightInfo[\s\S]*?)RE_Direct\(/,
  '$1if (directLight.visible) RE_Direct(',
);

const blank = new THREE.DataTexture(new Uint8Array([255, 0, 0, 0]), 1, 1, THREE.RGBAFormat);
blank.needsUpdate = true;
/** How many islands the scenery shader can tell apart. */
const ISLES = ISLANDS.length + 1; // and the canyon floor
/** Shared by every patina material. `lightIsles` plugs the baked maps in. */
export const PATINA = {
  /** Every island's baked map, side by side (see bake.ts for what the channels hold). */
  uPatMap: { value: blank as THREE.Texture },
  /** For each island: x0, z0 and 1 / width of its square of ground, and its lowest ground. */
  uPatWhere: { value: Array.from({ length: ISLES }, () => new THREE.Vector4()) },
  /** For each island: where its map sits in the texture (corner and side), and how far its ground rises. The last entry is
      the canyon floor, marked by a negative rise: its map's glow is lava, not runes. */
  uPatRect: { value: Array.from({ length: ISLES }, () => new THREE.Vector4()) },
  /** The same two for the island the player is at, for everything that moves. Zero when there is none. */
  uPatHere: { value: new THREE.Vector4() },
  uPatHereRect: { value: new THREE.Vector4() },
  /** Sunlight as open ground returns it. */
  uPatSun: { value: new THREE.Color(0, 0, 0) },
  /** The colour runes burn in the current mood. */
  uPatRune: { value: new THREE.Color(0, 0, 0) },
  /** How much of the light of the lava is kept out. */
  uPatCold: { value: 0 },
};
let baked: readonly IsleMap[] = [];
export function lightIsles(maps: readonly IsleMap[], texture: THREE.Texture, rects: readonly (readonly [number, number, number])[]) {
  baked = maps;
  PATINA.uPatMap.value = texture;
  maps.forEach((m, i) => {
    PATINA.uPatWhere.value[i].set(m.x0, m.z0, 1 / m.width, m.ground[0]);
    PATINA.uPatRect.value[i].set(rects[i][0], rects[i][1], rects[i][2], m.lava ? -m.ground[1] : m.ground[1]); // negative marks the canyon
  });
}
/** Points everything that moves at the island under a spot, so ships and creatures take its shade, bounce and rune glow. */
export function lightNear(x: number, y: number, z: number) {
  let best = -1,
    gap = 90;
  const under = y < CFG.seaY + 4; // below the clouds only the canyon floor counts, and above them it never does
  baked.forEach((m, i) => {
    if (!m.lava !== !under || x < m.x0 || z < m.z0 || x > m.x0 + m.width || z > m.z0 + m.width) return;
    const d = m.lava ? 0 : Math.abs(y - (m.ground[0] + m.ground[1] * 0.5));
    if (d < gap) {
      gap = d;
      best = i;
    }
  });
  if (best < 0) {
    PATINA.uPatHere.value.set(0, 0, 0, 0);
    PATINA.uPatHereRect.value.set(0, 0, 0, 0);
  } else {
    PATINA.uPatHere.value.copy(PATINA.uPatWhere.value[best]);
    PATINA.uPatHereRect.value.copy(PATINA.uPatRect.value[best]);
  }
}

const VERT_PARS = /* glsl */ `
  varying vec3 vPatW;
  // which island's map to read: its corner in the texture, the side of its square there, and its lowest ground; then where
  // this point is on that square, and how far that island's ground rises
  varying vec4 vPatIsle;
  varying vec3 vPatAt;
  #ifdef PAT_HIDE
    attribute float aHide;
    varying vec3 vHide;
  #endif
  #ifdef USE_BATCHING
    attribute float aIsle;
    uniform vec4 uPatWhere[${ISLES}], uPatRect[${ISLES}];
  #else
    uniform vec4 uPatHere, uPatHereRect;
  #endif
  #ifndef PAT_BARE
    attribute vec3 aEdge, aLook;
    varying vec3 vEdge, vLook, vRune;
    #ifdef USE_INSTANCING
      attribute vec3 aRune;
    #else
      uniform vec3 uPatGlow;
    #endif
  #endif
`;
const VERT = /* glsl */ `
  #include <project_vertex>
  vec4 patW = vec4(transformed, 1.);
  #ifdef USE_BATCHING
    patW = batchingMatrix * patW;
  #endif
  #ifdef USE_INSTANCING
    patW = instanceMatrix * patW;
    #ifdef DOUBLE_SIDED
      vNormal *= sign(determinant(mat3(instanceMatrix))); // a mirrored copy shows its fronts as backs, which turns this round again
    #endif
  #endif
  vPatW = (modelMatrix * patW).xyz;
  #ifdef USE_BATCHING
    int patI = int(max(aIsle, 0.) + .5);
    vec4 patWhere = uPatWhere[patI], patRect = uPatRect[patI] * step(0., aIsle);
  #else
    vec4 patWhere = uPatHere, patRect = uPatHereRect;
  #endif
  #ifdef PAT_HIDE
    vHide = vec3(uv, aHide);
  #endif
  vPatIsle = vec4(patRect.xyz, patWhere.w);
  vPatAt = vec3((vPatW.xz - patWhere.xy) * patWhere.z, patRect.w);
  #ifndef PAT_BARE
    #ifdef USE_INSTANCING
      vRune = aRune;
    #else
      vRune = uPatGlow;
    #endif
    vEdge = aEdge;
    vLook = aLook;
  #endif
`;
const FRAG_PARS = /* glsl */ `
  uniform sampler2D uPatMap;
  uniform vec3 uPatSun, uPatRune;
  uniform float uPatCold;
  varying vec4 vPatIsle;
  varying vec3 vPatAt;
  uniform vec4 uPatSurf; // tone low, tone high, gold, wear
  uniform vec4 uPatMix; // moss, dirt, what wear exposes, how chipped the wear is
  uniform float uPatGild, uPatEcl;
  varying vec3 vPatW;
  #ifdef PAT_HIDE
    uniform highp sampler2DArray uHide;
    uniform vec4 uHideCut; // how deep, rough low, rough high, how much of the inlay is gold
    uniform vec3 uHideGlow;
    varying vec3 vHide;
  #endif
  #ifdef PAT_BARE
    const vec3 vLook = vec3(0.);
    const vec3 vRune = vec3(0.);
  #else
    varying vec3 vEdge, vLook, vRune;
  #endif
  const vec3 PAT_GOLD = vec3(.95, .52, .13);
  float patHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float patNoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(patHash(i), patHash(i + vec2(1., 0.)), f.x), mix(patHash(i + vec2(0., 1.)), patHash(i + vec2(1.)), f.x), f.y);
  }
`;
/** Runs where the base colour is settled: works out the layers and paints them into the colour. */
const FRAG_COLOUR = /* glsl */ `
  #include <color_fragment>
  vec3 patLook = clamp(vLook, 0., 1.); // along the rim of a facet seen edge on it can come in far outside its range
  vec3 patN = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
  #ifdef DOUBLE_SIDED
    patN *= gl_FrontFacing ? 1. : -1.;
  #endif
  #ifdef PAT_GRAIN
    // the same picture at two sizes that never line up, so that no one can see it repeat: near by the small one counts, far off the big one
    vec3 patLean = vec3(0.), patFlat = patN;
    float patFar = length(vViewPosition), patFade = smoothstep(260., 40., patFar);
    vec2 patBig = grainAt(vPatW.zyx + 31., patN.zyx, uGrainAt.x * .23, patLean, uGrainAt.y * .9);
    patLean = patLean.zyx;
    vec2 patFine = grainAt(vPatW, patN, uGrainAt.x, patLean, uGrainAt.y * patFade);
    float patH = clamp(mix(patBig.x, patFine.x, .3 + .35 * patFade), 0., 1.), patEdge = (patFine.y - .5) * (.45 + .55 * patFade) + (patBig.y - .5) * .8;
    patN = normalize(patN - patLean + patN * dot(patLean, patN));
    diffuseColor.rgb *= mix(uPatSurf.x, uPatSurf.y, patH) * (1. + clamp(patEdge, -.62, .5) * (patEdge < 0. ? 1.35 : .9));
  #elif defined(PAT_HIDE)
    float patLayer = floor(vHide.z + .5);
    vec4 patHide = texture(uHide, vec3(vHide.xy, patLayer));
    float patH = patHide.b, patOwn = step(1.5, patLayer), patIn2 = patHide.a * patOwn;
    diffuseColor.rgb *= mix(uPatSurf.x, uPatSurf.y, patH);
  #else
    float patH = texture2D(bumpMap, vBumpMapUv).r;
    diffuseColor.rgb *= mix(uPatSurf.x, uPatSurf.y, patH);
  #endif
  // --- baked light: this island's map, where there is one under this point ---
  vec2 patUv = clamp(vPatAt.xy, 0., 1.);
  float patIn = step(.0001, vPatIsle.z) * step(abs(vPatAt.x - .5), .5) * step(abs(vPatAt.y - .5), .5);
  vec4 patG = mix(vec4(1., 0., 0., 0.), texture2D(uPatMap, vPatIsle.xy + patUv * vPatIsle.z), patIn);
  float patOn = smoothstep(.004, .03, patG.g);
  float patLava = step(vPatAt.z, -.001);
  float patUp = vPatW.y - (vPatIsle.w + max(patG.g * 255. - 8., 0.) / 247. * abs(vPatAt.z));
  patOn *= smoothstep(-7., -3., patUp); // nothing from an island reaches what hangs far beneath it
  #ifdef PAT_BARE
    float patFoot = (1. - patG.r) * patOn * exp(-max(patUp, 0.) * .15); // this is the ground
  #else
    // the ground's own shade climbs a little way up whatever stands on it
    float patFoot = (1. - patG.r) * patOn * exp(-max(patUp, 0.) * .7);
    patFoot *= mix(.3, 1., smoothstep(.3, .05, patUp) * smoothstep(.45, .85, patN.y)); // in full only on the ground itself
  #endif
  float patOcc = 1. - (1. - patLook.x) * (1. - patFoot);
  // --- layers ---
  #ifdef PAT_BARE
    // open ground has no edges to wear and nothing to gild: it takes the baked light and a little grime, and that is all
    float patWear = 0., patGold = 0., patMoss = 0.;
    float patDirt = clamp(patOcc * 1.1 + (1. - patH) * .6 - .62, 0., .8) * uPatMix.y;
    diffuseColor.rgb *= mix(vec3(1.), vec3(.58, .45, .36), patDirt);
  #else
  #ifdef PAT_HIDE
    #define PAT_UV vHide.xy
    float patWide = texture(uHide, vec3(vHide.xy * .37 + .37, 0.)).b, patStreak = patWide * .3 + .72;
  #else
    #define PAT_UV vBumpMapUv
    float patWide = texture2D(bumpMap, vBumpMapUv * .23 + .37).r;
    float patStreak = texture2D(bumpMap, vec2((vPatW.x + vPatW.z) * .31, vPatW.y * .017)).g;
  #endif
  float patNear = max(vEdge.x, max(vEdge.y, vEdge.z));
  // wear starts at the edges and breaks up into chips; on paint a few chips reach the open panels too
  float patGrit = patNoise(PAT_UV * 21.);
  float patChip = (patH - .5) * .5 + (patWide - .5) * .3 + (patGrit - .5) * (.5 + uPatMix.w * 1.3) - uPatMix.w * .34;
  float patWear = smoothstep(.5, .8, patNear * 1.15 + patChip) * uPatSurf.w;
  // grime and moss climb a little way up whatever stands on the island
  float patClimb = patOn * exp(-max(patUp, 0.) * .9) * uPatMix.x;
  float patGold = max(patLook.y, uPatSurf.z);
  float patDirt = clamp(patOcc * 1.1 + patClimb * .55 + (1. - patH) * .6 + (patStreak - .86) * 2.2 * (1. - abs(patN.y)) - .62, 0., .8) * uPatMix.y * (1. - patWear);
  float patMoss = smoothstep(.62, .86, patWide * .5 + max(patN.y, 0.) * .35 + patOcc * .55 + patClimb * .3 + (1. - patH) * .12) * uPatMix.x * (1. - patGold) * (1. - patWear);
  vec3 patBase = diffuseColor.rgb;
  patBase *= mix(vec3(1.), vec3(.58, .45, .36), patDirt);
  patBase = mix(patBase, patBase * 1.45 + .07 * smoothstep(.0, .25, patBase.g), patWear * (1. - uPatMix.z)); // dark stone chips dark
  patBase = mix(patBase, vec3(.30, .32, .10) * (.75 + patH * .6), patMoss * .8);
  patGold = max(patGold, patWear * uPatMix.z);
  #ifdef PAT_HIDE
    patGold = max(patGold, patIn2 * uHideCut.w);
    patBase *= 1. - .55 * patIn2 * (1. - uHideCut.w); // the crack that light comes out of is dark round its rim
  #endif
  float patFine = mix(patH, .62, uPatGild * .85); // polished: the stone's own grain would make it look like wood
  #ifdef PAT_HIDE
    // old gold: red and dull where it is beaten in, pale where hands have rubbed it
    vec3 patMetal = mix(vec3(.42, .13, .03), mix(PAT_GOLD, vec3(1., .72, .30), smoothstep(.5, .85, patH)), smoothstep(.12, .55, patH)) * (.86 + .28 * patWide);
  #else
    vec3 patMetal = PAT_GOLD * (.78 + patFine * .3);
  #endif
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
    patMetal *= mix(vec3(1.), vColor.rgb, uPatGild);
  #endif
  patMetal = mix(patMetal, patMetal * vec3(.50, .40, .30), patDirt * .9);
  patMetal = mix(patMetal, vec3(1., .66, .24), patWear * .5);
  diffuseColor.rgb = mix(patBase, patMetal, patGold);
  #endif
`;
const FRAG_NORMAL = /* glsl */ `
  vec3 patPlain = normal;
  #include <normal_fragment_maps>
  normal = normalize(mix(normal, patPlain, patGold * uPatGild * .9));
`;
/** Tilts the light by the surface's own slope. Which way across and along run on this part is worked out from the picture itself, so it holds
    however the part is turned, bent or mirrored. */
const FRAG_HIDE = /* glsl */ `
  vec3 patPx = dFdx(-vViewPosition), patPy = dFdy(-vViewPosition);
  vec2 patUx = dFdx(vHide.xy), patUy = dFdy(vHide.xy);
  vec3 patQ1 = cross(patPy, normal), patQ0 = cross(normal, patPx),
    patT = patQ1 * patUx.x + patQ0 * patUy.x, patB = patQ1 * patUx.y + patQ0 * patUy.y;
  float patDet = max(dot(patT, patT), dot(patB, patB));
  vec2 patTip = (patHide.rg - .5) * uHideCut.x * (patDet > 0. ? inversesqrt(patDet) : 0.);
  normal = normalize(normal - (patT * patTip.x + patB * patTip.y) * faceDirection);
`;
const FRAG_GRAIN = 'normal = normalize((viewMatrix * vec4(patN, 0.)).xyz);\n';
const FRAG_ROUGH = /* glsl */ `
  #include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, .40 + patH * .2 - uPatGild * .16, patGold);
  roughnessFactor = clamp(roughnessFactor + patDirt * .3 + patMoss * .25 - patWear * patGold * .12, mix(.06, .34, uPatGild), 1.); // big flat faces flash like mirrors if they are any smoother
`;
/** The same, where the hide says how smooth it is. */
const FRAG_ROUGH_HIDE = /* glsl */ `
  float roughnessFactor = mix(uHideCut.y, uHideCut.z, clamp(patH * 1.3 - .15, 0., 1.));
  roughnessFactor = mix(roughnessFactor, .46 - patH * .22, patGold);
  roughnessFactor = clamp(roughnessFactor + patDirt * .3 - patWear * patGold * .08, .16, 1.);
`;
const FRAG_METAL = /* glsl */ `
  #include <metalnessmap_fragment>
  metalnessFactor = mix(metalnessFactor, 1., patGold) * (1. - patMoss);
`;
/** Runs after the lights: shade takes the sky light out of shut-in places, then the baked bounce and glow go in. */
const FRAG_LIGHT = /* glsl */ `
  float patVis = 1. - patOcc * .92;
  #ifdef PAT_HIDE
    patVis *= mix(.5, 1., smoothstep(.12, .5, patH)); // the hollows of the surface see less of the sky
    // metal is only as good as what it mirrors, and this sky is all one soft glow: so gold sees a dark land under a bright line of cloud
    vec3 patMir = (vec4(reflect(-geometryViewDir, normal), 0.) * viewMatrix).xyz;
    float patBand = smoothstep(-.25, .12, patMir.y) * (1. - .55 * smoothstep(.16, .5, patMir.y)) + .5 * smoothstep(.55, .9, patMir.y);
    reflectedLight.indirectSpecular *= mix(1., .34 + 1.5 * patBand, patGold);
    totalEmissiveRadiance += uHideGlow * patIn2 * (1. - patGold);
  #endif
  reflectedLight.indirectDiffuse *= patVis;
  reflectedLight.indirectSpecular *= patVis * patVis;
  // tight creases lose some sun as well, which is what plants an object on the ground
  float patSun = (1. - patLook.x * .6) * (1. - patFoot * .75);
  reflectedLight.directDiffuse *= patSun;
  // gold may glint, but a glint is small: left alone, one facet catching the low sun blooms across the whole screen
  reflectedLight.directSpecular = min(reflectedLight.directSpecular * patSun, vec3(1.8));
  // On the island the light from below is the baked bounce, so the flat fill the sky light gives every underside comes out
  // first. Shadowed corners go cooler and darker; anything beside sunlit ground is warmed by that ground's own colour.
  float patBelow = .5 - .5 * patN.y;
  float patBack = patG.b * patOn * exp(-max(patUp, 0.) * .11);
  reflectedLight.indirectDiffuse *= 1. - .55 * patBelow * patBack;
  vec3 patLight = uPatSun * (patBack * patBelow * patVis);
  // rune strokes light the ground and whatever stands over it, as high as the tallest gate; in the canyon the same channel
  // is the lava, which lights the rock beside the rivers and fades as the walls climb
  float patGlow = patG.a * patG.a * patOn;
  patLight += mix(uPatRune * smoothstep(64., 46., patUp), vec3(8., 3., .62) * (1. - uPatCold) * exp(-max(patUp, 0.) * .05) * (.6 - .4 * patN.y), patLava) * patGlow;
  patLight += vRune * patLook.z;
  #ifndef PAT_BARE
    patLight += vec3(1.5, 2.1, 1.5) * uPatGild * patGold * patVis * (.34 + .66 * max(uPatEcl, smoothstep(-34., -50., vPatW.y) * .6)) * (.42 + .58 * smoothstep(-.6, .9, patN.y + .35 * patN.x));
  #endif
  // under the clouds the rivers light everything from beneath
  float patDeep = smoothstep(${(CFG.seaY + 4).toFixed(1)}, ${(CFG.seaY - 24).toFixed(1)}, vPatW.y) * (1. - uPatCold);
  patLight += vec3(2.6, .62, .12) * patDeep * (.5 - .5 * patN.y) * (.14 + .92 * (1. - smoothstep(${CFG.lavaY.toFixed(1)}, -62., vPatW.y))) * patVis;
  #ifdef PAT_BARE
    // rock standing in the lava is hot itself: its cracks glow, brightest at the foot
    float patHot = patDeep * (1. - smoothstep(0., 11., vPatW.y - ${CFG.lavaY.toFixed(1)}));
    #ifdef PAT_GRAIN
      totalEmissiveRadiance += vec3(1.5, .24, .02) * patHot * patHot * patHot * (.05 + 1.6 * smoothstep(-.02, -.34, patEdge));
    #else
      totalEmissiveRadiance += vec3(1.15, .17, .015) * patHot * patHot * (.25 + .75 * smoothstep(.62, .34, patH));
    #endif
  #endif
  reflectedLight.indirectDiffuse += patLight * BRDF_Lambert(material.diffuseContribution);
  reflectedLight.indirectSpecular += patLight * RECIPROCAL_PI * material.specularColorBlended * (.35 + .65 * material.roughness);
`;

/** A lit material wearing one of the procedural surfaces, with the patina layers. Materials that differ only in their
    numbers share one compiled shader, so the look costs four programs however widely it is used. */
export function patinaMaterial(
  kind: SurfaceKind,
  params: THREE.MeshStandardMaterialParameters = {},
  spec: PatinaSpec = {},
  patch: ShaderPatch | null = null,
  key = '',
) {
  const s = SURFACE[kind],
    G = spec.grain,
    H = spec.hide,
    t = G || H ? null : surfaceTexture(kind),
    m = new THREE.MeshStandardMaterial({
      roughness: 1,
      metalness: s.metalness,
      bumpMap: t,
      roughnessMap: t,
      bumpScale: s.bump,
      vertexColors: true,
      ...params,
    }),
    own = {
      uPatSurf: { value: new THREE.Vector4(...(spec.tone ?? s.tone), spec.gold ?? 0, spec.wear ?? 1) },
      uPatMix: { value: new THREE.Vector4(spec.moss ?? 0, spec.dirt ?? 1, spec.under ?? 0, spec.chip ?? 0) },
      uPatGild: { value: spec.gild ?? 0 },
      uPatGlow: { value: new THREE.Color(0, 0, 0) },
      ...(H && { uHide: { value: hides() }, uHideCut: { value: new THREE.Vector4(H.deep, ...H.rough, H.wire ?? 0) }, uHideGlow: { value: new THREE.Color(...(H.glow ?? [0, 0, 0])) } }),
      ...(G && { uGrain: { value: grain(G.of) }, uGrainAt: { value: new THREE.Vector2(1 / G.span, G.deep) } }),
    };
  m.userData.patina = own;
  m.userData.holds = !patch || patch === lensFade; // no patch, so nothing moves its corners
  m.onBeforeCompile = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, PATINA, own, { uPatEcl: ECL });
    const bare = (spec.bare ? '#define PAT_BARE\n' : '') + (G ? '#define PAT_GRAIN\n' : '') + (H ? '#define PAT_HIDE\n' : '');
    sh.vertexShader = bare + VERT_PARS + sh.vertexShader.replace('#include <project_vertex>', VERT);
    sh.fragmentShader =
      bare +
      FRAG_PARS +
      (G ? GL_GRAIN + 'uniform vec2 uGrainAt;\n' : '') +
      sh.fragmentShader
        .replace('#include <color_fragment>', FRAG_COLOUR)
        .replace('#include <roughnessmap_fragment>', H ? FRAG_ROUGH_HIDE : FRAG_ROUGH)
        .replace('#include <metalnessmap_fragment>', FRAG_METAL)
        .replace('#include <normal_fragment_maps>', G ? FRAG_GRAIN : H ? FRAG_HIDE : bare ? '#include <normal_fragment_maps>' : FRAG_NORMAL)
        .replace('#include <aomap_fragment>', FRAG_LIGHT);
    if (patch) patch(sh);
  };
  m.customProgramCacheKey = () => `patina-${key}${spec.bare ? '-bare' : ''}${G ? '-grain' : ''}${H ? '-hide' : ''}`;
  return m;
}
/** The colour a patina material's own glowing parts throw on it (aLook.z says where). */
export const patinaGlow = (m: THREE.Material): THREE.Color => (m.userData.patina as { uPatGlow: { value: THREE.Color } }).uPatGlow.value;
