/* SKYHENGE GUARDIANS / water.ts
   Water that lies or runs: dark where it is deep, pale and green over its bed at the edge, with foam drawn out into a web along the banks
   and the sky on its ripples. The rivers that feed the falls are made of it, and so is any pool. */
import { swash } from './grain';

export const SWASH = { get value() { return swash(); } };
/** The water at a place seen from above. `run` is how far it has flowed by now, in metres. `deep`: 0 at the bank, 1 in the middle. `eye`: the way
    from here to the lens. Needs nothing but the picture in uSwash (SWASH). `ecl`: how far the light has gone violet. */
export const GL_WATER = /* glsl */ `
  uniform sampler2D uSwash;
  vec3 waterAt(vec2 w, vec2 run, float deep, vec3 eye, float ecl){
    vec4 a = texture2D(uSwash, (w - run) / 7.), b = texture2D(uSwash, (w.yx - run.yx * .7) / 3.1 + .37);
    vec2 lean = (a.ba - .5) * 1.1 + (b.ab - .5) * .8;
    vec3 n = normalize(vec3(lean.x, 1.25, lean.y));
    float skim = pow(1. - clamp(dot(n, eye), 0., 1.), 3.);
    vec3 bed = mix(vec3(.30, .62, .56), vec3(.028, .17, .25), smoothstep(.0, .85, deep + (a.r - .5) * .3));
    bed *= .72 + .5 * b.g * (1. - deep); // light caught by the ripples, on the bed
    vec3 c = mix(bed, vec3(.98, .72, .62), .06 + .55 * skim);
    c += vec3(1.5, 1.1, .7) * pow(clamp(dot(n, normalize(eye + vec3(.32, .42, .85))), 0., 1.), 220.) * smoothstep(.3, .7, b.r);
    float foam = smoothstep(.40 + deep * .62, .70 + deep * .6, max(a.g, b.g * .85) + smoothstep(.34, .0, deep) * .4);
    c = mix(c, vec3(.98, .97, .94) * (.78 + .3 * b.r), foam * .86);
    return mix(c, c.zxy * vec3(.72, .42, .95) + vec3(.03, .0, .07), ecl * .75);
  }
`;
