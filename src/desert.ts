/* SKYHENGE GUARDIANS / desert.ts
   What the desert's sand and rock look like. One material draws all of it, because the sand lies on the rock and runs up against it: which
   of the two a point is depends on how steep it is there. The shapes are strata.ts's and wastes.ts's. */
import * as THREE from 'three';
import { MOUNDS } from './gorge';
import { GL_TRACK, TRACK } from './furrows';
import { GL_POOLS, POOLS } from './pools';
import { GL_GRAIN_AT, grain, speck } from './grain';
import { GUST, TIME } from './textures';

/** Where the ground has gone green round a spring: x, z and how far out. And for the pools, x and z of where it began and how far it has got. */
export const GREEN = { value: Array.from({ length: 6 }, () => new THREE.Vector3()) },
  GROWN = { value: new THREE.Vector3() },
  /** How brightly the ground is lit where the green has just got to, 0 once it is all there. */
  FRONT = { value: 0 };
/** `mounds`: where something is coming along under the sand, and how high it lifts it. */
export function desertMaterial(mounds: () => readonly THREE.Vector4[]) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.75, vertexColors: true });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: TIME, uGust: GUST, ...POOLS, ...TRACK, uGreen: GREEN, uGrown: GROWN, uFront: FRONT, uMound: { value: mounds() }, uGrain: { value: grain('rock') }, uSand: { value: grain('sand') }, uSpeck: { value: speck() } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aGlow; attribute float aCut; varying vec3 vAt, vUpN; varying vec4 vGlow; varying float vCut, vHeave; uniform vec4 uMound[${MOUNDS}];`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        float heave = 0.; vHeave = 0.;
        #ifndef USE_INSTANCING
          for (int i = 0; i < ${MOUNDS}; i++) { vec4 m = uMound[i]; vec2 q = (position.xz - m.xy) / m.z; float k = max(0., 1. - dot(q, q)); heave += m.w * k * k; objectNormal.xz += m.w * 4. * k * q / m.z * objectNormal.y; vHeave += k * step(.2, m.w); }
          objectNormal = normalize(objectNormal);
        #endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; transformed.y += heave; vAt = position; vUpN = normal; vGlow = aGlow; vCut = aCut;
        #ifdef USE_INSTANCING
          vAt = (instanceMatrix * vec4(position, 1.)).xyz; vUpN = normalize(mat3(instanceMatrix) * normal);
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt, vUpN; varying vec4 vGlow; varying float vCut, vHeave; uniform float uTime, uGust, uFront; uniform vec3 uGreen[6], uGrown; uniform sampler2D uSand;
        uniform sampler2D uSpeck;
        ${GL_POOLS}
        ${GL_TRACK}
        /** Smooth noise, one value a metre, looked up instead of worked out: this shader asks for it twenty times. */
        float vn(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(uSpeck, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
        ${GL_GRAIN_AT}
        /** How hard the bed at a height is: the hard ones stand out, the soft ones between them have worn back. */
        float bed(float y){ return vn(vec2(y * .17, 3.)) * .5 + vn(vec2(y * .47, 9.)) * .34 + vn(vec2(y * 1.4, 5.)) * .16; }`,
      )
      .replace(
        '#include <color_fragment>',
        `if (vCut < 0.) discard; // what has none is whole
        float far = length(vViewPosition), close = exp(-far * .011), mids = exp(-far * .0042), mid = .5;
        vec2 flat2 = vAt.xz, blow = vec2(vAt.x * .66 - vAt.z * .75, vAt.x * .75 + vAt.z * .66); // across the wind, and along it
        vec3 up = normalize(vUpN), leans = vec3(0.), face = up, dx = dFdx(vAt), dy = dFdy(vAt);
        vec2 bx = dFdx(blow), by = dFdy(blow);
        float broad = vn(flat2 * .011 + 3.) * .6 + vn(flat2 * .037) * .4, patchy = vn(flat2 * .13) * .6 + vn(flat2 * .41) * .4;
        float isSand = smoothstep(.60, .80, up.y + (patchy - .5) * .16);
        vec3 rock = vec3(0.), sand = vec3(0.);
        vec4 pool = poolAt(flat2); // at the oasis and the wells, and nothing anywhere else
        vec3 grown = gWell > 0. ? gGreen.xyz : uGrown; float dawn = 0., lit = gWell > 0. ? gGreen.w : uFront;
        if (lit > 0. && pool.x < 90.) {
          // light that runs over the ground just ahead of what grows, and is a while going out behind it
          float past = grown.z - distance(flat2, grown.xy) + (patchy - .5) * 26.;
          dawn = lit * (past > 0. ? exp(-past * .055) : exp(past * .30)) * (.35 + .65 * smoothstep(.35, .75, vn(flat2 * .9)));
        }
        if (isSand < .995) {
          // two sizes of the same broken rock, pressed flat so that it splits along its beds
          vec3 flatAt = vec3(1., 1.9, 1.);
          vec2 fine = grainAt(vAt * flatAt, up, dx * flatAt, dy * flatAt, 1. / 19., leans, 1.5 * (.25 + .75 * mids));
          vec2 wide = grainAt(vAt.zyx * flatAt, up.zyx, dx.zyx * flatAt, dy.zyx * flatAt, 1. / 83., leans, 1.1);
          mid = clamp(mix(wide.x, fine.x, .3 + .35 * close), 0., 1.);
          float run = vAt.x * .7 + vAt.z, y = vAt.y + 5. * vn(vec2(run * .011, vAt.y * .012)) + 1.3 * (wide.x - .5) + .5 * (fine.x - .5);
          float hard = bed(y), over = bed(y + .55) - hard, steep = 1. - up.y * up.y;
          leans.y += clamp(over * 3.4, -.75, .75) * steep * mids; // the lip of a hard bed looks down, and its top looks up
          float edge = (fine.y - .5) * (.4 + .6 * close) + (wide.y - .5) * .7;
          rock = mix(vec3(.43, .165, .088), vec3(.63, .295, .135), smoothstep(.30, .56, hard));
          rock = mix(rock, vec3(.80, .52, .30), smoothstep(.56, .74, hard) * .8);
          rock = mix(rock, vec3(.52, .24, .15), (vn(vec2(run * .03, vAt.y * .05) + 7.) - .3) * .7);
          rock *= (.60 + .74 * mid) * (1. + clamp(edge, -.6, .5) * (edge < 0. ? 1.3 : .9)) * (1. - .42 * smoothstep(.02, .16, over) * steep);
          // dark streaks that water left, long ago
          rock *= 1. - .3 * smoothstep(.5, .9, vn(vec2(run * .21 + 1.6 * vn(vec2(run * .09, vAt.y * .16)), vAt.y * .035))) * steep * smoothstep(.35, .75, vn(vec2(run * .045 + 7., vAt.y * .02)));
          rock = mix(rock, rock.bgr * vec3(.62, .85, 1.1) + vec3(.03, .02, .05), vGlow.w * .72);
          if (pool.x < 90.) {
            // stone that the water itself has laid down, in thin pale sheets that run over each other, and moss where it is always wet
            rock = mix(rock, mix(vec3(.74, .56, .40), vec3(.98, .90, .78), smoothstep(.2, .7, mid)) * (.72 + .36 * vn(vec2(run * .5 + 2. * vn(vec2(run * .16, y * .3)), y * .22))), pool.z);
            float damp = smoothstep(.10, .55, pool.y + (patchy - .5) * .3) * smoothstep(.5, 1., gFill);
            rock *= 1. - .42 * damp * (1. - pool.z * .5);
            rock = mix(rock, vec3(.075, .135, .022) * (.6 + 1.1 * mid), damp * smoothstep(.42, .62, vn(vec2(run * .34, y * .5)) * .6 + patchy * .4) * (1. - pool.z * .7));
          }
          face = normalize(up - leans + up * dot(leans, up));
          // and sand that has settled wherever a ledge will hold it
          isSand = max(isSand, smoothstep(.52, .78, face.y + (patchy - .5) * .2) * smoothstep(-.1, .35, up.y) * .85);
        }
        if (isSand > .005) {
          vec4 near = textureGrad(uSand, (blow + vec2(blow.y, 0.) * .06) / 13., (bx + vec2(bx.y, 0.) * .06) / 13., (by + vec2(by.y, 0.) * .06) / 13.), wide = textureGrad(uSand, (blow - vec2(blow.y, 0.) * .2) / 97. + .3, (bx - vec2(bx.y, 0.) * .2) / 97., (by - vec2(by.y, 0.) * .2) / 97.);
          float still = smoothstep(.62, .92, up.y); // it slides down the steep sides too often to be ripples there
          vec2 tilt = (near.rg - .5) * 1.5 * close * still + (wide.rg - .5) * .85 * mids * (.35 + .65 * still);
          vec3 lay = vec3(tilt.x * .66 + tilt.y * .75, 0., tilt.y * .66 - tilt.x * .75);
          // three sands that the wind has sorted, each running into the next
          float tongue = vn(vec2(vAt.x * .012 + vAt.z * .021, vAt.z * .006 - vAt.x * .004) + broad * .9), sift = tongue * .6 + patchy * .25 + wide.b * .25;
          sand = mix(vec3(.60, .30, .125), vec3(.80, .485, .215), smoothstep(.26, .50, sift));
          sand = mix(sand, vec3(.97, .70, .40), smoothstep(.50, .80, sift + (wide.a - .5) * .5) * .85);
          sand *= (.80 + .34 * broad) * (1. + (wide.a - .5) * .55 * mids * still + (near.a - .5) * .85 * close * still);
          sand *= mix(1., .82 + .36 * near.b, close * still);
          // grit in the hollows
          sand *= 1. - .34 * smoothstep(.55, .8, vn(flat2 * .027 + 4.)) * smoothstep(.45, .75, vn(mat2(.8, .6, -.6, .8) * flat2 * 1.9)) * close;
          // sand that the wind is carrying over it just now, in long snakes
          float bent = blow.x * .13 + 2.6 * vn(vec2(blow.x * .02, blow.y * .013 - uTime * .22)) + .9 * vn(vec2(blow.x * .07 + 3., blow.y * .04 - uTime * .9));
          float snake = 1. - abs(vn(vec2(bent * 1.6, blow.y * .009 - uTime * .4)) * 2. - 1.), sheet = smoothstep(.3, .75, vn(vec2(blow.x * .018, blow.y * .011 - uTime * .55)));
          sand = mix(sand, vec3(1.04, .77, .47), snake * snake * snake * sheet * (.25 + .5 * uGust) * mids * (1. - vGlow.w));
          // what has grown on it: thick in the middle of a place, in tufts toward its edge, and dark where the water keeps it wet
          float lush = 0.;
          for (int i = 0; i < 6; i++) { vec3 q = uGreen[i]; if (q.z > 1.) lush = max(lush, smoothstep(q.z, q.z * .4, distance(flat2, q.xy) + ((broad - .5) * .7 + (patchy - .5) * .3) * q.z)); }
          float brim = 99.;
          if (pool.x < 90.) {
            sand = mix(sand, vec3(.93, .83, .70) * (.8 + .3 * broad), pool.z * .8);
            brim = pool.x;
            float ragged = brim + ((broad - .5) * 1.1 + (patchy - .5) * .5) * 14.;
            lush = max(lush, smoothstep(24., 5., ragged) * (1. - .8 * pool.z) * smoothstep(0., 22., grown.z - distance(flat2, grown.xy)));
            // dry, a pool is a bed of clay that has split
            float dry = smoothstep(1., -4., brim) * still, split = min(abs(vn(flat2 * .55) - .5), abs(vn(flat2.yx * .8 + 7.) - .5));
            sand = mix(sand, mix(vec3(.34, .22, .14), vec3(.74, .55, .37), smoothstep(.0, .07, split)) * (.8 + .4 * patchy), dry * .85);
          }
          if (lush > 0.) {
            float tuft = vn(flat2 * 1.7) * .5 + vn(flat2 * 5.3) * .5, thick = smoothstep(.22, .62, lush + (tuft - .5) * .7 + (wide.a - .5) * .4) * still;
            vec3 turf = mix(vec3(.095, .155, .030), vec3(.33, .40, .095), tuft * .6 + (near.a - .2) * .4);
            turf = mix(turf, vec3(.46, .42, .14), smoothstep(.5, .8, vn(flat2 * .06 + 11.)) * .5);
            sand = mix(sand, turf * (.75 + .5 * broad), thick * .94);
          }
          sand *= mix(1., mix(.45, 1., smoothstep(-.5, 3.2, brim + (patchy - .5) * 2.)), smoothstep(.5, 1., gFill)); // wet round the edge
          // and what has just been pushed up from below is darker, and all in lumps
          sand *= 1. - min(1., vHeave * 1.6) * (.16 + .34 * smoothstep(.35, .7, vn(flat2 * .9)));
          sand = mix(sand, sand * vec3(.5, .5, .72), vGlow.w * .8);
          // where a ship has just been, low down: the ripples are gone, the furrow is dark and what came out of it is pale and lies to either side
          if (far < 160.) {
            vec2 dug = trackAt(flat2), e = vec2(.9, 0.);
            if (abs(dug.r) > .004) {
              lay = lay * exp(-abs(dug.r) * 3.) + vec3(trackAt(flat2 + e.xy).r - trackAt(flat2 - e.xy).r, 0., trackAt(flat2 + e.yx).r - trackAt(flat2 - e.yx).r) * 1.1;
              sand *= 1. + clamp(dug.r, -.45, .5) * .75 * (1. - .85 * pool.z * step(pool.x, 90.));
            }
          }
          face = normalize(mix(face, normalize(up - lay), isSand));
        }
        diffuseColor.rgb = mix(rock, sand, isSand) * vColor.rgb;`,
      )
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow.rgb * (.35 + .9 * mid) * (diffuseColor.rgb + .12) + vec3(1.25, .82, .26) * dawn;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(face, 0.)).xyz);');
  };
  return m;
}
