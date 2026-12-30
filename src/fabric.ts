/* SKYHENGE GUARDIANS / fabric.ts
   What everything that was ever built or left lying in the desert is made of: sandstone, old ships' timber and bone. Each is worked out
   from where a point is, at several sizes, so there is something to see from far off and from an arm's length away. Sand lies on whatever
   is level. A mesh needs what carveGeometry (bake.ts) gives it: shade in its corners and where its edges are.

   The part of a mesh's look that says `gold` says more here. 1 is gold leaf. In timber and bone, 0 and below is the way the fibres run in
   the mesh's own axes: 0 along z, -1 along y, -2 along x. In stone, below 0 is how deep in a joint it is. */
import * as THREE from 'three';
import { EDGES, LOOKS } from './voxels';
import { GL_GRAIN_AT, grain, speck } from './grain';

export type Fabric = 'stone' | 'wood' | 'bone';
/** Which way the fibres run. */
export const ALONG = { z: 0, y: -1, x: -2 } as const;

const MADE: Record<Fabric, string> = {
  stone: /* glsl */ `
    vec3 leans = vec3(0.);
    vec2 fine = grainAt(vAt, own, dx, dy, 1. / 7., leans, 1.15 * (.2 + .8 * mids)), wide = grainAt(vAt + 17., own, dx, dy, 1. / 33., leans, .7);
    float mid = clamp(mix(wide.x, fine.x, .35 + .3 * close), 0., 1.), cut = (fine.y - .5) * (.3 + .5 * close) + (wide.y - .5) * .6;
    // the beds it was laid down in, before anybody cut it
    float y = vAt.y + 1.1 * (vn(vAt.xz * .21) - .5) + .3 * (mid - .5), lay = vn(vec2(y * 1.3, 3.)) * .55 + vn(vec2(y * 4.1, 7.)) * .45;
    made *= (.70 + .60 * mid) * (.84 + .32 * lay) * (1. + clamp(cut, -.55, .4) * (cut < 0. ? 1.25 : .8));
    made = mix(made, made * vec3(1.10, .84, .70), smoothstep(.45, .8, vn(vAt.xz * .09 + vAt.y * .13)) * .55);
    float run = vAt.x * .7 + vAt.z;
    made *= 1. - .34 * smoothstep(.52, .86, vn(vec2(run * .55 + 1.3 * vn(vec2(run * .2, y * .2)), y * .06))) * steep * smoothstep(.3, .7, vn(vec2(run * .07, y * .03 + 4.)));
    // corners have been rubbed round and pale, and break off
    nook = max(nook, clamp(-vLook.y, 0., 1.));
    float worn = (1. - nook) * smoothstep(.42, .92, rim + (mid - .5) * 1.1 + (patchy - .5) * .5);
    made = mix(made, made * 1.32 + vec3(.035, .026, .016), worn * .75);
    rough = .96 - .12 * mid;
    turned = leans;`,
  wood: /* glsl */ `
    // fibres: fine, long, and never quite straight
    float way = vLook.y < -1.5 ? 2. : vLook.y < -.5 ? 1. : 0.;
    vec3 q = way > 1.5 ? vAt.zyx : way > .5 ? vAt.xzy : vAt, m = way > 1.5 ? own.zyx : way > .5 ? own.xzy : own;
    float side = smoothstep(.35, .65, m.x * m.x / max(1e-3, m.x * m.x + m.y * m.y)), bow = 1.1 * (vn(vec2(q.z * .19, dot(q.xy, vec2(.9, .7)))) - .5);
    vec2 u = vec2(q.z, mix(q.x, q.y, side) + bow * .35);
    float fib = vn(vec2(u.x * .55, u.y * 7.)) * .5 + vn(vec2(u.x * 1.5 + 9., u.y * 23.)) * (.18 + .22 * close) + vn(vec2(u.x * .22, u.y * 2.3 + 5.)) * .3;
    float split = smoothstep(.055, .0, abs(vn(vec2(u.x * .24, u.y * 5.1 + 40.)) - .5)) * smoothstep(.45, .75, vn(u * vec2(.17, .9) + 11.));
    made *= (.50 + .95 * fib) * (1. - .72 * split * mids);
    // silver where the sun has been at it for longest, dark where it has not
    float grey = dot(made, vec3(.4, .4, .2));
    made = mix(made, vec3(1.22, 1.08, .92) * grey * 1.5 + .012, clamp(.18 + .55 * smoothstep(-.1, .8, up.y) + (patchy - .5) * .7, 0., .85) * (1. - .7 * nook));
    float worn = smoothstep(.5, .95, rim + (fib - .5) * .9);
    made = mix(made, made * 1.55 + .015, worn * .6);
    lift = fib * .05 - split * .10;
    rough = .92;`,
  bone: /* glsl */ `
    vec3 leans = vec3(0.);
    float way = vLook.y < -1.5 ? 2. : vLook.y < -.5 ? 1. : 0.;
    vec3 q = way > 1.5 ? vAt.zyx : way > .5 ? vAt.xzy : vAt;
    vec2 pit = grainAt(vAt, own, dx, dy, 1. / 4.6, leans, .34 * mids), u = vec2(q.z * .3, dot(q.xy, vec2(.8, .6)));
    float fib = vn(vec2(u.x * 1.2, u.y * 5.)) * .6 + vn(vec2(u.x * 3., u.y * 17.)) * .4, crack = smoothstep(.07, .02, abs(vn(vec2(u.x * .8, u.y * 2.6 + 21.)) - .5)) * smoothstep(.55, .8, vn(u * vec2(.4, .5) + 3.));
    made *= (.90 + .20 * pit.x + .08 * fib) * (1. - .45 * crack * mids);
    // it has bleached above and kept the colour of the ground below
    made *= mix(vec3(.80, .62, .45), vec3(1.10, 1.09, 1.07), clamp(smoothstep(-.9, .1, up.y) + (patchy - .5) * .5, 0., 1.));
    made *= mix(vec3(1.), vec3(.82, .66, .50), smoothstep(.55, .85, vn(vAt.xz * .33 + vAt.y * .4)) * .45);
    lift = fib * .012 - crack * .03;
    rough = .78 + .16 * pit.x;
    turned = leans;`,
};

const kept = new Map<string, THREE.MeshStandardMaterial>();
/** One material of each kind is shared by all there is of it. `cave` takes the warmth of the sun out of it, for what stands under the ground. Stone
    is worked out from where it is in the world, so that no two blocks are alike; what `moves` is worked out from its own shape. */
export function fabric(kind: Fabric, cave = false, moves = false) {
  const key = kind + (cave ? '-cave' : '') + (moves ? '-moves' : '');
  let m = kept.get(key);
  if (m) return m;
  kept.set(key, (m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.8, vertexColors: true })));
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uGrain: { value: grain('rock') }, uSpeck: { value: speck() } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aEdge, aLook; varying vec3 vAt, vOwn, vUpN, vEdge, vLook;')
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; vEdge = aEdge * ${EDGES}.; vLook = aLook * ${LOOKS}.;
        #ifdef USE_INSTANCING
          mat4 set = modelMatrix * instanceMatrix;
        #else
          mat4 set = modelMatrix;
        #endif
        vUpN = mat3(set) * normal;
        ${kind === 'stone' && !moves ? 'vAt = (set * vec4(position, 1.)).xyz; vOwn = vUpN;' : 'vAt = position; vOwn = normal;'}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAt, vOwn, vUpN, vEdge, vLook; uniform sampler2D uSpeck;
        float vn(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(uSpeck, (i + f * f * (3. - 2. * f) + .5) / 256., 0.).r; }
        ${GL_GRAIN_AT}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float far = length(vViewPosition), close = exp(-far * .02), mids = exp(-far * .006), nook = clamp(vLook.x, 0., 1.), rim = clamp(max(vEdge.x, max(vEdge.y, vEdge.z)), 0., 1.);
        vec3 own = normalize(vOwn), up = normalize(vUpN), dx = dFdx(vAt), dy = dFdy(vAt), made = diffuseColor.rgb, turned = vec3(0.);
        float patchy = vn(vAt.xz * .31 + vAt.y * .23) * .6 + vn(vAt.zx * .93 - vAt.y * .7) * .4, steep = 1. - up.y * up.y, rough = 1., lift = 0., leaf = 0.;
        ${MADE[kind]}
        if (vLook.y > .02) {
          // leaf beaten onto it, which has come away at the corners and in patches
          leaf = smoothstep(.3, .7, vLook.y) * smoothstep(.16, .30, patchy + .3 - rim * .16 * (.3 + patchy));
          float beat = vn(vAt.xz * 1.7 + vAt.y * 2.3) * .6 + vn(vAt.xy * 4.9 + vAt.z * 3.1) * .4;
          made = mix(made, mix(vec3(.50, .20, .045), vec3(1., .62, .20), .25 + .75 * beat) * (1. - .45 * nook), leaf);
          rough = mix(rough, .50 - .2 * beat, leaf);
          turned *= 1. - .75 * leaf;
        }
        // what the wind leaves in every corner, and on all that is level
        float dust = smoothstep(.62, .93, up.y + (patchy - .5) * .55 + nook * .12) * (1. - .75 * leaf) * ${cave ? '.25' : kind === 'bone' ? '.35' : '.8'};
        made *= mix(vec3(1.), vec3(.50, .38, .33), clamp(nook * 1.15 - .12, 0., .8));
        made = mix(made, vec3(.76, .46, .21) * (.82 + .3 * vn(vAt.xz * 2.7)), dust);
        rough = mix(rough, 1., dust);
        turned *= 1. - .6 * dust;
        ${cave ? 'made = mix(made, made.bgr * vec3(.62, .85, 1.1) + vec3(.03, .02, .05) * (1. - leaf), .5 * (1. - leaf));' : ''}
        diffuseColor.rgb = made;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = leaf * .7;')
      .replace(
        '#include <normal_fragment_maps>',
        `{
          vec3 nw = normalize(own - turned + own * dot(turned, own)) - own; // how far the grain tilts it, turned the way the thing itself is
          normal = normalize(normal + (viewMatrix * vec4(nw, 0.)).xyz ${kind === 'stone' ? '' : '* .6'});
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), a = cross(py, normal), b = cross(normal, px);
          float det = dot(px, a), k = mids * (1. - dust);
          normal = normalize(abs(det) * normal - sign(det) * k * (dFdx(lift) * a + dFdy(lift) * b));
        }`,
      )
      .replace(
        '#include <aomap_fragment>',
        `float open = 1. - nook * .85;
        reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open * (leaf > .5 ? 1.15 : .6);
        reflectedLight.directDiffuse *= 1. - nook * .45; reflectedLight.directSpecular = min(reflectedLight.directSpecular * open, vec3(1.6));`,
      );
  };
  m.customProgramCacheKey = () => 'fabric-' + key;
  return m;
}
