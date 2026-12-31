/* SKYHENGE GUARDIANS / vistas.ts
   What each world looks like from home, and home from them: one still view of the place behind every portal. Each is worked out ray by ray, far too
   slowly to do for every picture, so it is done once, the first time you come home, a strip at a time, and kept. The portals
   then only have to read it (src/portals.ts).
   To change what a world looks like, change its own piece of code in VIEWS and nothing else. */
import * as THREE from 'three';
import { HENGES } from './carvings';
import { glRunes, runePage } from './runes';
import { GL_NOISE } from './textures';

/** In the order their worlds are won, then the fox's wood, which has no ring, and then home as it is seen from all the others (homeward.ts). */
export const VISTAS = ['sand', 'star', 'ice', 'wild', 'storm', 'end', 'wood', 'home'] as const;
export type Vista = (typeof VISTAS)[number];

/** Light is kept as a square root of a quarter, so that eight bits hold both a dark sky and a sun, and how near things are goes in
    alpha: 1 at the ring, 0 at the horizon. */
export const GL_UNPACK = /* glsl */ `vec3 lit(vec3 c){ return c * c * 4.; }`;

const UPRIGHTS = HENGES.split(' ');
const TOOLS = /* glsl */ `
  ${GL_NOISE}
  uniform float uSize;
  float h31(vec3 p){
    uvec3 q = uvec3(ivec3(floor(p))) * uvec3(1597334673u, 3812015801u, 2798796415u);
    uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
    n = (n ^ (n >> 15)) * 2246822519u;
    return float(n ^ (n >> 13)) / 4294967295.;
  }
  float n3(vec3 p){
    vec3 i = floor(p), f = p - i;
    f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float f3(vec3 p){ return n3(p) * .53 + n3(p * 2.03 + 3.1) * .27 + n3(p * 4.1 + 7.7) * .13 + n3(p * 8.3 + 1.9) * .07; }
  mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  float block(vec3 p, vec3 b, float r){
    vec3 q = abs(p) - b + r;
    return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r;
  }
  float melt(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
  ${glRunes({ said: UPRIGHTS.map(w => w.padEnd(6)).join('') })}
  int tall(int i){ const int all[${UPRIGHTS.length}] = int[${UPRIGHTS.length}](${UPRIGHTS.map(w => w.length).join(',')}); return all[i]; }
  // a ring of standing stones with lintels: middle at the origin, radius R, n doorways, h high. Some lintels have fallen
  float henge(vec3 p, float R, float n, float h, float lost){
    float s = 6.28318 / n, r = length(p.xz);
    if (r > R + 6. || p.y > h + 6.) return max(r - R - 4., p.y - h - 4.);
    float a = atan(p.z, p.x), id = floor(a / s + .5), d = 1e3;
    a -= id * s;
    vec3 q = vec3(r * cos(a) - R, p.y, r * sin(a));
    float k = h31(vec3(id, n, 2.)), half_ = R * s * .5, gap = half_ * .56;
    vec3 u = vec3(q.x, q.y - h * .5, abs(q.z) - gap);
    u.xz -= u.y * vec2(.03 * (k - .5), .025);
    d = block(u, vec3(h * .085, h * .5, h * .1), .06);
    if (k > lost) d = min(d, block(vec3(q.x, q.y - h * 1.075, q.z), vec3(h * .1, h * .085, gap + h * .16), .08));
    d -= (n3(p * 1.7 / (h * .12)) - .5) * h * .018;
    return d * .8;
  }
  // the word down each of its uprights, read from inside the ring or out
  float hengeRunes(vec3 p, float R, float n, float h){
    float s = 6.28318 / n, a = atan(p.z, p.x), r = length(p.xz), id = floor(a / s + .5);
    a -= id * s;
    float z = r * sin(a), side = z < 0. ? -1. : 1., out_ = r * cos(a) > R ? -1. : 1.;
    int w = int(mod(out_ * (id * 2. + step(0., z)), min(n * 2., ${UPRIGHTS.length}.)));
    int tall_ = tall(w);
    float k = min(h * .078, h * .78 / (3.05 * float(tall_)));
    vec2 q = vec2(out_ * (z - side * R * s * .28), h * .5 - p.y) / k;
    float row = q.y / 3.05 + float(tall_) * .5;
    if (row < 0. || row >= float(tall_)) return 0.;
    float px = 60. / (uSize * k);
    return rune(said(w * 6 + int(row)), vec2(q.x, (.5 - fract(row)) * 3.05), vec2(px, 0.), vec2(0., px));
  }
`;
/** What every view with solid ground in it goes on to do once it has said how far off things are (map). */
const SOLID = /* glsl */ `
  vec3 facing(vec3 p, float e){
    vec2 k = vec2(1., -1.);
    return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
  }
  float shade(vec3 p, vec3 l, float soft){
    float t = .3, s = 1.;
    for (int i = 0; i < 40; i++) {
      float d = map(p + l * t);
      s = min(s, soft * d / t);
      t += clamp(d, .15, 6.);
      if (s < .005 || t > 90.) break;
    }
    return clamp(s, 0., 1.);
  }
  float open(vec3 p, vec3 n){
    float o = 0., k = 1.;
    for (int i = 1; i < 6; i++) {
      float h = float(i) * .45;
      o += (h - map(p + n * h)) * k;
      k *= .6;
    }
    return clamp(1. - .55 * o, 0., 1.);
  }
  float march(vec3 ro, vec3 rd, float far){
    float t = .2;
    for (int i = 0; i < 190; i++) {
      float d = map(ro + rd * t);
      if (d < .0012 * t) return t;
      t += d;
      if (t > far) break;
    }
    return -1.;
  }
`;
/** Every view ends by saying where its eye is, what it looks at, and what is seen along a ray: colour, and distance in alpha. */
const LAST = (eye: string, at: string, zoom: number, size: number) => /* glsl */ `
  void main(){
    vec3 ro = vec3(${eye}), f = normalize(vec3(${at}) - ro), r = normalize(cross(f, vec3(0., 1., 0.))), u = cross(r, f);
    vec4 sum = vec4(0.);
    for (int i = 0; i < 2; i++) {
      vec2 v = (gl_FragCoord.xy + (i == 0 ? vec2(-.25, -.2) : vec2(.25, .2)) ) / uSize * 2. - 1.;
      vec4 c = view(ro, normalize(r * v.x + u * v.y + f * ${zoom.toFixed(2)}));
      sum += vec4(clamp(c.rgb, 0., 4.), ${size.toFixed(1)} / (${size.toFixed(1)} + max(c.a, 0.))) * .5;
    }
    gl_FragColor = vec4(sqrt(sum.rgb * .25), sum.a);
  }
`;

const VIEWS: Record<Vista, string> = {
  /* Dunes under a low sun, with the stones half buried. */
  sand: /* glsl */ `
    float dune(vec2 p){
      vec2 q = p * .055 + .5 * vec2(vn(p * .03), vn(p * .03 + 5.));
      float a = abs(fract(q.x * .8 + q.y * .35 + .15 * sin(q.y * 1.7)) - .32) * 2.;
      float h = 5.2 * smoothstep(1.15, .0, a) + 6. * vn(p * .022 + 2.) + .5 * vn(p * .2);
      return h * smoothstep(3., 30., length(p - vec2(0., -44.)) + 6.) + .5;
    }
    float map(vec3 p){
      float d = (p.y - dune(p.xz)) * .55;
      d = min(d, henge(p - vec3(0., -.4, -40.), 13.5, 7., 15., .2));
      vec3 q = p - vec3(19., 2., -26.);
      q.xy *= turn(-.16);
      return min(d, block(q - vec3(0., 4., 0.), vec3(1.5, 8., 1.3), .2) - .2 * n3(p * 1.1));
    }
    ${SOLID}
    vec3 L = normalize(vec3(-.09, .285, -1.));
    vec3 air(vec3 rd, float disc){
      float s = max(dot(rd, L), 0.);
      vec3 c = mix(vec3(1.75, .98, .3), vec3(.62, .56, .44), smoothstep(0., .36, rd.y));
      c = mix(c, vec3(.05, .24, .42), smoothstep(.24, .68, rd.y));
      c += vec3(1.3, .5, .1) * pow(s, 9.) + disc * (vec3(4., 3., 1.5) * smoothstep(.9905, .9925, s) + vec3(1.4, .8, .3) * pow(s, 90.));
      float streak = fbm(vec2(rd.x * 2. + 3., rd.y * 13.));
      return c + vec3(.75, .5, .28) * smoothstep(.5, .8, streak) * smoothstep(.05, .3, rd.y) * smoothstep(.9, .4, rd.y);
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 260.), far = 500.;
      vec3 c = air(rd, 1.);
      if (t > 0.) {
        vec3 p = ro + rd * t, n = facing(p, .02 + t * .001);
        bool sand = (p.y - dune(p.xz)) * .55 < .06 + t * .001;
        float o = open(p, n), s = shade(p + n * .15, L, 12.);
        vec3 base;
        if (sand) {
          // ripples: two sets of them that run into each other and fork
          float bent = p.z * 1.5 + p.x * .45 + 1.8 * vn(p.xz * .22), wide = bent * 4.1 + 2.2 * vn(p.xz * .5 + 7.), fine = exp(-t * .022);
          float r = (sin(wide) * .62 + sin(wide * 1.13 + p.x * .9 + 3. * vn(p.xz * .37)) * .38) * fine;
          n = normalize(n + vec3(.07, 0., .42) * r);
          base = mix(vec3(.84, .5, .19), vec3(1., .66, .28), vn(p.xz * .5)) * (.94 + .12 * h21(floor(p.xz * 34.))) * (1. + .3 * r);
        } else {
          n = normalize(n + (vec3(n3(p * 2.), n3(p * 2. + 5.), n3(p * 2. + 9.)) - .5) * .5);
          base = mix(vec3(.4, .22, .13), vec3(.66, .4, .22), f3(p * vec3(.7, 2.6, .7)));
        }
        float sun = max(dot(n, L), 0.);
        c = base * (vec3(6.5, 3.3, 1.1) * sun * s + vec3(.6, .4, .62) * (.5 + .5 * n.y) * o + vec3(.7, .3, .1) * (.5 - .5 * n.y));
        c += base * vec3(2.4, 1.2, .4) * pow(1. - max(dot(n, -rd), 0.), 4.) * s;
        if (!sand && p.z < -32.) c += vec3(3.8, 1.9, .5) * hengeRunes(p - vec3(0., -.4, -40.), 13.5, 7., 15.);
        far = t;
      }
      float haze = 1. - exp(-far * .0062);
      if (t > 0.) c = mix(c, air(normalize(vec3(rd.x, max(rd.y, .02), rd.z)), 0.), haze * haze);
      // sand blowing low over the crests
      float blow = fbm(vec2(rd.x * 3. + rd.y * 5., rd.y * 34. - rd.x * 5.));
      c += vec3(1.3, .75, .3) * smoothstep(.52, .85, blow) * smoothstep(.12, -.02, rd.y) * smoothstep(-.5, -.05, rd.y) * .4;
      return vec4(c, far);
    }
    ${LAST('-1., 7.5, 9.', '0., 9.5, -40.', 1.25, 26)}
  `,
  /* A frozen lake at night, with the northern lights in it. */
  ice: /* glsl */ `
    float peaks(vec2 p){
      float r = length(p - vec2(0., -44.)), k = 0., a = 1.;
      vec2 q = p * .021 + 4.;
      for (int i = 0; i < 5; i++) {
        k += a * (1. - abs(vn(q) * 2. - 1.));
        q = q * 2.1 * mat2(.8, .6, -.6, .8) + 2.;
        a *= .46;
      }
      return (k - .75) * 34. * smoothstep(40., 105., r) - 1.;
    }
    float shards(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 8; i++) {
        float f = float(i), a = f * 2.4, h = 3. + 7. * h31(vec3(f, 4., 1.));
        vec3 q = p - vec3((mod(f, 2.) * 2. - 1.) * (11. + 13. * h31(vec3(f, 5., 1.))), -.6, -4. - f * 6.);
        q.xy *= turn((h31(vec3(f, 6., 1.)) - .5) * .9);
        q.xz *= turn(a);
        vec3 b = abs(q);
        d = min(d, max(max(b.x * .866 + b.z * .5, b.z) - h * .16, dot(vec2(max(b.x * .866 + b.z * .5, b.z), q.y - h), vec2(.93, .37))));
      }
      return d * .8;
    }
    float stones(vec3 p){ return henge(p - vec3(0., -.3, -44.), 13., 9., 12.5, .22); }
    float map(vec3 p){ return min(min((p.y - peaks(p.xz)) * .5, shards(p)), stones(p)); }
    ${SOLID}
    vec3 M = normalize(vec3(-.45, .5, -.35));
    vec3 air(vec3 rd){
      vec3 c = mix(vec3(.16, .5, .72), vec3(.015, .05, .17), smoothstep(-.05, .6, rd.y));
      vec2 s = rd.xy / (1. + abs(rd.z)) * 90.;
      c += vec3(1.5, 1.8, 2.2) * smoothstep(.12, .02, length(fract(s) - .5 - .3 * (vec2(h21(floor(s)), h21(floor(s) + 4.)) - .5))) * step(.93, h21(floor(s) + 8.)) * smoothstep(.1, .4, rd.y);
      // curtains of light, bright along their lower hem and drawn up into threads
      for (int i = 0; i < 4; i++) {
        float f = float(i), x = rd.x * (1.7 + f * .3) + f * 1.9;
        float y = .3 + f * .1 + .13 * sin(x * 1.8 + f * 2.) + .07 * sin(x * 4.3 + f) + .04 * vn(vec2(x * 5., f));
        float h = rd.y - y, thread = .35 + .65 * vn(vec2(x * 21. + 3. * sin(x * 3.), f)) * vn(vec2(x * 5., f + 3.)) * 2.;
        c += mix(vec3(.12, 2.4, 1.2), vec3(.75, .4, 2.1), smoothstep(.0, .42, h + f * .05)) * exp(-max(h, 0.) * 6.) * smoothstep(-.035, .02, h) * thread * (1.05 - f * .18);
      }
      return c;
    }
    vec3 land(vec3 p, vec3 rd, float t){
      vec3 n = facing(p, .02 + t * .001);
      float o = open(p, n);
      bool snow = (p.y - peaks(p.xz)) * .5 < .05 + t * .001;
      vec3 base = vec3(.6, .74, .9), c;
      if (!snow && stones(p) < .05 + t * .001) {
        base = mix(vec3(.1, .17, .26), vec3(.24, .36, .48), f3(p * .8));
        base = mix(base, vec3(.85, .95, 1.05), smoothstep(.5, .8, n.y + .4 * (n3(p * 1.4) - .5))); // snow lies on the lintels
      } else if (!snow) base = vec3(.16, .5, .72);
      else base = mix(vec3(.12, .2, .32), base, smoothstep(.45, .7, n.y + .3 * (vn(p.xz * .3) - .5)));
      float s = shade(p + n * .1, M, 8.);
      c = base * (vec3(1., 1.35, 1.9) * max(dot(n, M), 0.) * s + vec3(.2, .62, .72) * (.45 + .55 * n.y) * o + vec3(.06, .3, .34));
      if (shards(p) < .05 + t * .001) c += vec3(.12, .9, 1.2) * pow(1. - abs(dot(n, rd)), 2.) + vec3(.03, .26, .4) * (1. - clamp(p.y / 9., 0., 1.));
      c += vec3(.7, 2.4, 3.2) * hengeRunes(p - vec3(0., -.3, -44.), 13., 9., 12.5) * step(stones(p), .1 + t * .001);
      return c;
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 240.), lake = rd.y < 0. ? -ro.y / rd.y : 1e4, far = 500.;
      vec3 c = air(rd);
      if (t > 0. && t < lake) {
        c = mix(land(ro + rd * t, rd, t), vec3(.12, .42, .6), 1. - exp(-t * .0055));
        far = t;
      } else if (lake < 400.) {
        // the lake gives the sky back, broken by old cracks and swept snow
        vec3 p = ro + rd * lake, n = normalize(vec3((vn(p.xz * .7) - .5) * .05, 1., (vn(p.xz * .7 + 7.) - .5) * .05)), r = reflect(rd, n);
        float back = march(p + n * .05, r, 160.);
        vec3 seen = back > 0. ? mix(land(p + r * back, r, back), vec3(.12, .42, .6), 1. - exp(-back * .0055)) : air(r);
        vec2 g = p.xz * .16 + .5 * vec2(vn(p.xz * .3), vn(p.xz * .3 + 4.));
        float d1 = 9., d2 = 9.;
        for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) {
          vec2 o = floor(g) + vec2(i, j), q = o + vec2(h21(o), h21(o + 7.7)) - g;
          float d = dot(q, q);
          if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d);
        }
        float crack = smoothstep(.05, .0, sqrt(d2) - sqrt(d1)), drift = smoothstep(.5, .72, fbm(p.xz * vec2(.05, .16)));
        c = mix(vec3(.01, .1, .17), seen, .3 + .65 * pow(1. - max(-rd.y, 0.), 4.));
        c += vec3(.25, .85, 1.05) * crack * .55 * exp(-lake * .02);
        c = mix(c, vec3(.42, .66, .85), drift * .6);
        c = mix(c, vec3(.12, .42, .6), 1. - exp(-lake * .0055));
        far = lake;
      }
      for (int i = 0; i < 3; i++) {
        vec2 e = rd.xy / -rd.z * (7. + 8. * float(i)) + float(i) * 5.;
        vec2 g = floor(e);
        c += vec3(.9, 1.1, 1.3) * smoothstep(.1, .02, length(fract(e) - .2 - .6 * vec2(h21(g), h21(g + 3.)))) * step(.74, h21(g + 9.));
      }
      return vec4(c, far);
    }
    ${LAST('0., 5.5, 12.', '0., 11., -40.', 1.2, 26)}
  `,
  /* The eye of a storm that never ends: stones adrift in it, and lightning round the wall. Black cloud and yellow fire, for blue is the ice's. */
  storm: /* glsl */ `
    float rocks(vec3 p){
      vec3 q = p - vec3(0., -1., -40.);
      float r = length(q.xz), a = atan(q.z, q.x);
      float top = max(r - 16.5 + 2.4 * vn(vec2(a * 3., 1.)), q.y);
      float root = max(top, -(q.y + 15. * pow(max(1. - r / 17., 0.), .7) * (.6 + .7 * n3(q * .35)))) ;
      return root * .6;
    }
    float adrift(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 12; i++) {
        float f = float(i), a = f * 1.9, r = 13. + 13. * h31(vec3(f, 1., 7.));
        vec3 q = p - vec3(cos(a) * r, 9. + 20. * (h31(vec3(f, 2., 7.)) - .45), -34. + sin(a) * r * .8);
        q.xy *= turn(f * 1.3);
        q.yz *= turn(f * 2.1);
        d = min(d, block(q, vec3(.9, 2.6 + 2. * h31(vec3(f, 3., 7.)), 1.) * (.5 + .5 * h31(vec3(f, 4., 7.))), .1));
      }
      return d - .12 * n3(p * 1.5);
    }
    float stones(vec3 p){ return henge(p - vec3(0., -1.2, -40.), 11.5, 8., 12., .45); }
    float map(vec3 p){ return min(min(rocks(p), adrift(p)), stones(p)); }
    ${SOLID}
    vec3 eye = vec3(.0, .17, -1.);
    // the wall of the storm: cloud wound round the bright middle, tighter toward it
    vec3 wall(vec3 rd){
      vec2 q = (rd.xy - eye.xy) / -rd.z;
      float r = length(q) + .001, a = atan(q.y, q.x), w = a + 1.9 * log(r + .06);
      vec2 s = vec2(cos(w), sin(w));
      float n = f3(vec3(s * 2.1, log(r + .1) * 2.4)), m = f3(vec3(s * 5.5 + 9., log(r + .1) * 7.));
      float bands = smoothstep(.3, .72, n * .72 + m * .32);
      float lip = f3(vec3(s * 2.1 + .12, log(r + .1) * 2.4 + .12)); // the same cloud a step nearer the light
      vec3 c = mix(vec3(.006, .006, .010), vec3(.075, .075, .100), bands);
      c += mix(vec3(.34, .33, .40), vec3(1.7, 1.25, .42), exp(-r * 2.6)) * clamp((n - lip) * 5., 0., 1.) * smoothstep(1.2, .1, r);
      c = mix(c, vec3(2.3, 1.75, .62), exp(-r * r * 24.) * .85);
      c += vec3(.62, .43, .09) * exp(-r * 6.5);
      return c * mix(1., .35, smoothstep(.45, 1.5, r));
    }
    // one bolt: a line that wanders more the finer you look, with branches
    float bolt(vec2 p, vec2 a, vec2 b, float seed){
      vec2 d = b - a;
      float l = length(d), t = dot(p - a, d) / (l * l), k = 0., amp = .16 * l, fr = 3.;
      if (t < 0. || t > 1.) return 0.;
      for (int i = 0; i < 6; i++) {
        k += (vn(vec2(t * fr, seed + float(i) * 3.)) - .5) * amp;
        amp *= .55;
        fr *= 2.1;
      }
      float s = abs(dot(p - a, vec2(-d.y, d.x)) / l - k * smoothstep(0., .1, t) * smoothstep(1., .9, t));
      return (.0035 / (s + .0012) * smoothstep(.12, .0, s) + .1 * exp(-s * 14.)) * (1. - .6 * t) * smoothstep(1., .8, t) * smoothstep(0., .12, t);
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 120.), far = 420.;
      vec2 q = rd.xy / -rd.z;
      vec3 c = wall(rd), l1 = normalize(vec3(-.7, .5, -.2)), l2 = normalize(vec3(.0, .25, -1.));
      float z = bolt(q, vec2(-.78, 1.5), vec2(-.5, -.12), 1.) * 1.2 + bolt(q, vec2(-.62, .5), vec2(-.2, .1), 2.) * .55 + bolt(q, vec2(-.63, .33), vec2(-.92, -.1), 6.) * .5
        + bolt(q, vec2(.86, 1.5), vec2(.6, .16), 4.) * .8 + bolt(q, vec2(.74, .6), vec2(.98, .24), 5.) * .4;
      c += vec3(3.4, 2.7, .85) * z + vec3(.36, .28, .10) * exp(-4. * length(q - vec2(-.6, .5)));
      if (t > 0.) {
        vec3 p = ro + rd * t, n = facing(p, .02 + t * .001);
        float o = open(p, n);
        n = normalize(n + (vec3(n3(p * 2.), n3(p * 2. + 5.), n3(p * 2. + 9.)) - .5) * .6);
        vec3 stone = mix(vec3(.1, .1, .15), vec3(.3, .28, .34), f3(p * .7));
        stone = mix(stone, vec3(.16, .22, .17), smoothstep(.6, .9, n.y) * .7);
        c = stone * (vec3(4.2, 3.4, 1.7) * max(dot(n, l1), 0.) * shade(p + n * .1, l1, 10.) + vec3(2.4, 1.8, .8) * pow(max(dot(n, l2) * .5 + .5, 0.), 3.) + vec3(.17, .16, .21) * o);
        c += vec3(1.5, 1.15, .5) * pow(1. - max(dot(n, -rd), 0.), 4.) * .5;
        float m = stones(p) < .1 ? hengeRunes(p - vec3(0., -1.2, -40.), 11.5, 8., 12.) : 0.;
        c += vec3(2.2, 1.4, .35) * m;
        c = mix(c, wall(rd), 1. - exp(-t * .0045));
        far = t;
      }
      // rain, driven across
      vec2 e = (q * turn(.42)) * vec2(46., 5.);
      c += vec3(.95, .9, .85) * smoothstep(.16, .0, abs(fract(e.x) - .5)) * step(.86, h21(vec2(floor(e.x), floor(e.y + h21(vec2(floor(e.x), 3.)) * 9.)))) * .22;
      return vec4(c, far);
    }
    ${LAST('0., 5., 6.', '0., 6.5, -40.', 1.05, 24)}
  `,
  /* Deep in a wood of giant trees, where the stones have been grown over. */
  wild: /* glsl */ `
    float land(vec2 p){ return 1.6 * vn(p * .13) + .5 * vn(p * .5) + 5. * smoothstep(9., 34., abs(p.x)) - .8; }
    float trunks(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 10; i++) {
        float f = float(i), side = mod(f, 2.) * 2. - 1.;
        vec3 q = p - vec3(side * (10.5 + 5. * h31(vec3(f, 1., 3.)) + f * .9), 0., -4. - f * 8.5);
        q.x += sin(q.y * .09 + f) * 1.6;
        float a = atan(q.z, q.x), r = 2.1 + 1.7 * h31(vec3(f, 2., 3.));
        r += 3.4 * exp(-max(q.y + .5, 0.) * .32) * (.55 + .45 * cos(a * 5. + f)) + .22 * sin(a * 11. + 3. * vn(vec2(a * 2., q.y * .2)));
        d = min(d, length(q.xz) - r);
      }
      return d * .6;
    }
    // great roots that arch over the way in
    float boughs(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 3; i++) {
        float f = float(i);
        vec3 q = p - vec3(3. * sin(f * 2.), -3. + f * 2.5, -9. - f * 20.);
        q.xy *= turn(.12 * sin(f * 3.));
        q.z += 2. * sin(q.x * .2 + f);
        float r = length(q.xy * vec2(1., 1.05)) - 19. - f * 1.5;
        d = min(d, length(vec2(r, q.z)) - 1.15 - .35 * vn(vec2(atan(q.y, q.x) * 6., f)));
      }
      return d * .75;
    }
    float stones(vec3 p){ return henge(p - vec3(0., -.4, -44.), 11.5, 8., 12., .3); }
    float map(vec3 p){
      float d = min((p.y - land(p.xz)) * .7, min(trunks(p), boughs(p)));
      return min(d, stones(p) - .15 * n3(p * 1.2));
    }
    ${SOLID}
    vec3 L = normalize(vec3(.28, .85, -.42));
    vec3 deep(vec3 rd){
      vec2 q = rd.xy / -rd.z;
      vec3 c = mix(vec3(.2, .46, .13), vec3(.012, .06, .035), smoothstep(.0, 1., length(q - vec2(.0, .3)) * 1.05));
      float leaf = f3(vec3(q * 9., 1.));
      c = mix(c, vec3(1.2, 1.3, .35), smoothstep(.55, .72, leaf) * smoothstep(.05, .6, q.y) * .55);
      return c + vec3(.9, .8, .22) * exp(-6. * length((q - vec2(0., .22)) * vec2(1., .8)));
    }
    float caps(vec3 p, out vec3 at){
      float d = 1e3;
      for (int i = 0; i < 9; i++) {
        float f = float(i), side = mod(f, 2.) * 2. - 1., h = 1.1 + 1.6 * h31(vec3(f, 1., 9.));
        vec3 q = vec3(side * (3.6 + 5. * h31(vec3(f, 2., 9.))), 0., -1. - f * 3.6);
        q.y = land(q.xz) + h;
        vec3 k = p - q;
        k.y *= 1.7;
        float e = min(max(length(k) - h * .62, -k.y - .06), max(length(p.xz - q.xz) - h * .12, abs(p.y - q.y + h * .6) - h * .6) );
        if (e < d) { d = e; at = q; }
      }
      return d * .55;
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 130.), far = 260.;
      vec3 c = deep(rd), at;
      if (t > 0.) {
        vec3 p = ro + rd * t, n = facing(p, .03 + t * .001);
        float o = open(p, n);
        n = normalize(n + (vec3(n3(p * 2.4), n3(p * 2.4 + 5.), n3(p * 2.4 + 9.)) - .5) * .8);
        bool stone = stones(p) < .3;
        float moss = smoothstep(.1, .65, n.y + .8 * (f3(p * .6) - .5));
        vec3 base = stone ? mix(vec3(.2, .2, .17), vec3(.4, .38, .3), f3(p)) : mix(vec3(.14, .075, .035), vec3(.3, .17, .08), f3(p * vec3(1.4, .35, 1.4)));
        base = mix(base, mix(vec3(.07, .2, .03), vec3(.22, .42, .06), n3(p * 3.)), moss * .9);
        float dapple = smoothstep(.42, .6, vn((p.xz + p.y * .4) * .35));
        c = base * (vec3(6.5, 5.4, 2.) * max(dot(n, L), 0.) * mix(dapple, 1., stone ? .7 : 0.) * smoothstep(-6., -30., p.z) + vec3(.16, .38, .24) * (.55 + .45 * n.y) * o + vec3(1.1, 1.3, .4) * pow(max(-n.z * .5 + .5, 0.), 2.) * .5);
        if (stone) c += vec3(.5, 2.4, 1.1) * hengeRunes(p - vec3(0., -.4, -44.), 11.5, 8., 12.);
        float glow = exp(-max(caps(p, at), 0.) * .9);
        c += base * vec3(.6, 5., 3.8) * glow;
        c = mix(c, deep(rd), 1. - exp(-pow(t * .0098, 2.2)));
        far = t;
      }
      // toadstools that shine
      float s = .2;
      for (int i = 0; i < 60; i++) {
        float d = caps(ro + rd * s, at);
        if (d < .01 || s > min(far, 60.)) break;
        s += d;
      }
      if (s < min(far, 60.)) {
        vec3 p = ro + rd * s;
        float rim = clamp((p.y - at.y) * 1.3, 0., 1.), stem = step(p.y, at.y - .05);
        c = mix(mix(vec3(.3, 2.4, 1.8), vec3(.02, .3, .32), rim), vec3(.25, .9, .7), stem) * (.8 + 1.6 * step(.7, n3(p * 4.)) * (1. - stem));
        far = s;
      }
      // light falling through the leaves
      vec2 q = rd.xy / -rd.z;
      float x = q.x + (1.25 - q.y) * .28, beam = smoothstep(.45, .8, vn(vec2(x * 5.5, 1.))) * .8 + smoothstep(.5, .9, vn(vec2(x * 13., 4.))) * .4;
      c += vec3(1., 1.05, .42) * beam * smoothstep(-.55, .7, q.y) * smoothstep(1., .1, abs(q.x - .05)) * .5 * smoothstep(8., 45., far);
      for (int i = 0; i < 3; i++) {
        vec2 e = q * (6. + 6. * float(i)) + float(i) * 5.;
        vec2 g = floor(e);
        float b = length(fract(e) - .2 - .6 * vec2(h21(g), h21(g + 3.)));
        c += vec3(2.6, 3., .8) * (smoothstep(.07, .015, b) + .12 * smoothstep(.3, .0, b)) * step(.86, h21(g + 9.)) * smoothstep(.7, -.1, q.y);
      }
      return vec4(c, far);
    }
    ${LAST('0., 5., 10.', '0., 7.8, -40.', 1.2, 24)}
  `,
  /* A small moon with the stones on it, among worlds and starlight. */
  star: /* glsl */ `
    const vec3 MOON = vec3(0., -29., -46.);
    float stones(vec3 p){ return henge(p - vec3(0., 5.2, -46.), 11., 8., 10.5, .3); }
    float moon(vec3 p){
      vec3 q = p - MOON;
      float r = length(q);
      if (r > 38.) return r - 36.;
      vec3 d = q / r * 5.5;
      float pit = 0.;
      for (int i = 0; i < 3; i++) {
        vec3 g = floor(d), f = d - g;
        float c = length(f - .5 - .25 * (vec3(h31(g), h31(g + 3.), h31(g + 6.)) - .5)), k = .34 * h31(g + 9.);
        pit += (smoothstep(k, k * .55, c) * -.8 + smoothstep(.09, .0, abs(c - k)) * .35) * step(.1, k) * (i == 0 ? 1.1 : i == 1 ? .5 : .22);
        d = d * 2.1 + 3.;
      }
      return (r - 34.6 - pit - .5 * f3(q * .5)) * .7;
    }
    float adrift(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 10; i++) {
        float f = float(i), a = f * .63 + .2;
        vec3 q = p - vec3(cos(a) * 26., 10. + sin(a) * 9. + 2. * h31(vec3(f, 3., 3.)), -40. + sin(a * 2.) * 9.);
        q.xy *= turn(f * 1.7);
        q.yz *= turn(f * 2.3);
        d = min(d, block(q, vec3(.8, .9 + 1.4 * h31(vec3(f, 1., 3.)), .8), .12));
      }
      return d;
    }
    float map(vec3 p){ return min(min(moon(p), stones(p)), adrift(p)); }
    ${SOLID}
    vec3 L = normalize(vec3(.75, .42, .3));
    vec2 ball(vec3 ro, vec3 rd, vec3 c, float r){
      vec3 o = ro - c;
      float b = dot(o, rd), k = b * b - dot(o, o) + r * r;
      return k < 0. ? vec2(-1.) : vec2(-b - sqrt(k), -b + sqrt(k));
    }
    vec3 space(vec3 rd){
      vec3 q = rd * 1.7;
      float a = f3(q * 1.5 + 2.), b = f3(q * 2.6 + a * 2.4), arm = exp(-9. * pow(rd.y * .82 + rd.x * .5 - .28 + .3 * (a - .5), 2.));
      vec3 c = vec3(.004, .010, .045) + mix(vec3(.03, .09, .52), vec3(.04, .30, .72), smoothstep(.4, .75, b)) * smoothstep(.36, .8, b) * (.16 + 1. * arm);
      c += vec3(.2, .5, 1.1) * pow(arm * smoothstep(.35, .75, a), 2.) + vec3(3., 1.75, .55) * pow(arm * b * 1.25, 3.6);
      c *= 1. - .7 * smoothstep(.5, .72, f3(q * 3.7 + 6.)) * arm;
      for (int i = 0; i < 3; i++) {
        vec2 s = rd.xy / (1. - rd.z * .5) * (55. + 50. * float(i)) + float(i) * 9.;
        vec2 g = floor(s);
        float h = h21(g + 2.);
        c += mix(vec3(1.2, 1.5, 2.6), vec3(2.6, 1.9, 1.3), h21(g + 8.)) * smoothstep(.16, .02, length(fract(s) - .5 - .5 * (vec2(h21(g), h21(g + 4.)) - .5))) * step(.86, h) * (.4 + 1.8 * pow(h21(g + 5.), 4.));
      }
      return c;
    }
    vec4 view(vec3 ro, vec3 rd){
      vec3 c = space(rd);
      float far = 700.;
      // a ringed giant, lit from the side, its rings passing before and behind it
      vec3 G = vec3(-46., 66., -190.), ax = normalize(vec3(.34, .87, .36));
      vec2 b = ball(ro, rd, G, 40.);
      float rt = dot(G - ro, ax) / dot(rd, ax), rr = length(ro + rd * rt - G);
      vec4 ring = vec4(0.);
      if (rt > 0. && rr > 50. && rr < 88.) {
        float k = (rr - 50.) / 38., band = .35 + .65 * vn(vec2(rr * .9, 1.)) * (.5 + vn(vec2(rr * 3.1, 2.)));
        ring = vec4(mix(vec3(1.7, 1.15, .7), vec3(.8, .75, 1.5), k), band * smoothstep(0., .06, k) * smoothstep(1., .86, k) * (1. - .85 * smoothstep(.03, .0, abs(k - .62))));
        ring.rgb *= ball(ro + rd * rt, L, G, 40.).y > 0. ? .12 : 1.;
      }
      if (b.x > 0.) {
        vec3 n = normalize(ro + rd * b.x - G);
        float day = max(dot(n, L), 0.), lat = dot(n, ax), w = f3(vec3(n.xz * 2., lat * 9.));
        vec3 g = mix(vec3(.12, .2, .75), vec3(.45, .6, 1.35), vn(vec2(lat * 9. + w * 1.6, 3.)));
        c = g * (day * 1.7 + .025) + vec3(.35, .6, 1.8) * pow(1. - max(dot(n, -rd), 0.), 3.) * (day + .06);
        far = 500.;
      } else c += vec3(.2, .35, 1.1) * exp(-max(length(cross(rd, G - ro)) - 40., 0.) * .22) * .5;
      if (b.x < 0. || rt < b.x) c = mix(c, ring.rgb, ring.a * .92);
      // a small red world further off
      vec3 R = vec3(66., 42., -170.);
      vec2 e = ball(ro, rd, R, 9.);
      if (e.x > 0.) {
        vec3 n = normalize(ro + rd * e.x - R);
        c = mix(vec3(1.3, .4, .16), vec3(1.7, .85, .5), f3(n * 3.)) * max(dot(n, L), 0.02) + vec3(1.3, .5, .3) * pow(1. - max(dot(n, -rd), 0.), 3.) * max(dot(n, L), 0.);
        far = 500.;
      }
      float t = march(ro, rd, 150.);
      if (t > 0.) {
        vec3 p = ro + rd * t, n = facing(p, .02 + t * .001);
        float o = open(p, n), s = shade(p + n * .1, L, 14.);
        n = normalize(n + (vec3(n3(p * 2.), n3(p * 2. + 5.), n3(p * 2. + 9.)) - .5) * .5);
        bool st = stones(p) < .08 || adrift(p) < .08;
        vec3 base = st ? mix(vec3(.3, .22, .24), vec3(.6, .46, .42), f3(p)) : mix(vec3(.2, .2, .34), vec3(.44, .46, .60), f3(p * .4));
        c = base * (vec3(3.6, 3.1, 2.8) * max(dot(n, L), 0.) * s + vec3(.10, .22, .6) * o * (.6 + .4 * n.y) + vec3(.06, .22, .6) * max(-n.x, 0.));
        c += vec3(.35, .55, 1.5) * pow(1. - max(dot(n, -rd), 0.), 4.) * .5;
        c += vec3(.7, 2.2, 3.6) * (stones(p) < .1 ? hengeRunes(p - vec3(0., 5.2, -46.), 11., 8., 10.5) : 0.);
        far = t;
      }
      return vec4(c, far);
    }
    ${LAST('0., 12., 12.', '0., 14., -46.', 1.2, 26)}
  `,
  /* The void's own place: no sky, no sun and no stars. One land lies over another that hangs upside down from above, and all the light there is stands between the two. */
  end: /* glsl */ `
    const float MID = 9.; // halfway up. Everything over it is what is under it, turned over
    vec3 fold(vec3 p){ return vec3(p.x, MID - abs(p.y - MID), p.z); }
    // broken off in steps, like the stones of a stair no one built
    float ground(vec3 p){
      vec2 q = p.xz * .16;
      float far = length(p.xz - vec2(0., -46.)), hill = vn(q * .55 + 3.) * 9. * smoothstep(17., 46., far) + vn(q * 1.7) * 1.6 * smoothstep(9., 24., far) + .5 * vn(q * 6.);
      float s = hill / 1.5, k = floor(s) + smoothstep(.72, 1., fract(s));
      return (p.y + 3.6 - k * 1.5) * .42;
    }
    // stone drawn up toward its own likeness
    float teeth(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 12; i++) {
        float f = float(i), side = mod(f, 2.) * 2. - 1., k = floor(f * .5), h = 7. + 4.2 * h31(vec3(f, 2., 1.));
        vec3 q = p - vec3(side * (10. + 9. * h31(vec3(f, 3., 1.)) + k * 1.8), -3.8, -4. - k * 11.);
        q.xz *= turn(f * 1.3);
        q.xz += q.y * q.y * .012;
        float thin = 1. - clamp(q.y / h, 0., 1.);
        d = min(d, max(max(abs(q.x) * .866 + abs(q.z) * .5, abs(q.z)) - .25 - h * .15 * thin * (.55 + .45 * thin), q.y - h) * .7);
      }
      return d - .1 * n3(p * 1.4);
    }
    // what has come loose, on its way from one land to the other
    float loose(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 16; i++) {
        float f = float(i), a = f * 2.4, r = 5. + 17. * h31(vec3(f, 6., 2.));
        vec3 q = p - vec3(cos(a) * r, MID + (h31(vec3(f, 7., 2.)) - .5) * 15., -40. + sin(a) * r);
        q.xy *= turn(f * 1.7);
        q.yz *= turn(f * 2.3);
        d = min(d, block(q, vec3(.9, .5, 1.3) * (.35 + .9 * h31(vec3(f, 8., 2.))), .06));
      }
      return d;
    }
    float stones(vec3 p){ return henge(p - vec3(0., -3.4, -46.), 11.5, 9., 8.6, .2); }
    float map(vec3 p){
      vec3 q = fold(p);
      return min(min(ground(q), teeth(q)), min(loose(p), stones(q)));
    }
    ${SOLID}
    // the light between: strongest level with the eye, threaded with what drifts in it
    vec3 between(vec3 rd){
      float h = abs(rd.y - .035), a = atan(rd.x, -rd.z), thread = f3(vec3(a * 9., rd.y * 1.6, 2.)) * .6 + f3(vec3(a * 26., rd.y * 2.4, 5.)) * .4;
      vec3 c = mix(vec3(2.5, 1.35, 3.9), vec3(.46, .03, 1.15), smoothstep(.02, .34, h));
      return mix(c, vec3(.06, .003, .2), smoothstep(.22, .8, h)) * (.45 + 1.1 * smoothstep(.3, .72, thread));
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 170.), far = 300.;
      vec3 c = between(rd), mist = c;
      if (t > 0.) {
        vec3 p = ro + rd * t, q = fold(p), n = facing(p, .02 + t * .001), l = normalize(vec3(0., MID, -46.) - p);
        float o = open(p, n);
        n = normalize(n + (vec3(n3(p * 2.), n3(p * 2. + 5.), n3(p * 2. + 9.)) - .5) * .5);
        vec3 stone = mix(vec3(.030, .020, .050), vec3(.115, .080, .165), f3(p * .8));
        c = stone * (vec3(4.6, 1.9, 5.) * max(dot(n, l), 0.) * shade(p + n * .1, l, 9.) + vec3(.40, .08, .85) * o);
        c += vec3(1.5, .35, 1.7) * pow(1. - max(dot(n, -rd), 0.), 3.) * max(dot(n, l) + .4, 0.) * .5;
        // the ground is cracked, and the same light is under it
        if (ground(q) < .06 + t * .001) c += vec3(1.9, .35, 2.2) * smoothstep(.026, .0, abs(vn(p.xz * .42 + 1.5 * vn(p.xz * .23)) - .5)) * exp(-t * .03);
        c += vec3(2.6, 1.1, 2.9) * (stones(q) < .1 ? hengeRunes(q - vec3(0., -3.4, -46.), 11.5, 9., 8.6) : 0.);
        c = mix(c, mist, 1. - exp(-pow(t * .0098, 2.6)));
        far = t;
      }
      // and one thread of it runs from ring to ring
      float s = length(cross(vec3(0., MID, -46.) - ro, vec3(rd.x, 0., rd.z) / length(rd.xz)) * vec3(0., 1., 0.));
      c += vec3(2.4, 1.7, 2.7) * (exp(-s * s * 5.) + .16 * exp(-s * .8)) * (t < 0. || t > 45. ? 1. : .0);
      return vec4(c, far);
    }
    ${LAST('0., 6.5, 12.', '0., 9., -40.', 1.05, 24)}
  `,
  /* The fox's wood: pieces of a red forest at night, hung under a broken moon, with the fox itself sat in front of it. */
  wood: /* glsl */ `
    // where each piece is, how wide, and how far it is tipped over
    const vec4 AT[6] = vec4[](vec4(0., 0., -42., 13.), vec4(-17., 2.5, -21., 7.5), vec4(17.5, -1.5, -19., 7.), vec4(25., 19., -62., 10.), vec4(-27., 21., -66., 11.), vec4(-8., -19., -14., 6.));
    const float TIP[6] = float[](0., -.22, .3, 2.75, -2.6, .1);
    float corner(vec2 p, float r, float f){
      float a = atan(p.y, p.x) + f, w = 6.28318 / 7.;
      return length(p) * cos(mod(a, w) - w * .5) - r * .93;
    }
    vec3 into(vec3 p, int i){ vec3 q = p - AT[i].xyz; q.xy *= turn(TIP[i]); return q; }
    float slab(vec3 q, float r, float f){
      float rim = corner(q.xz, r * (1. + .1 * min(q.y, 0.)), f);
      float d = max(rim * .8, q.y - .7 * vn(q.xz * .35 + f) * smoothstep(0., -3., rim)) - .1;
      if (d > 1.6) return d - .8;
      // split and layered down its sides, and left alone on top
      vec3 k = q * vec3(.55, 1.1, .55) + f;
      return (d + (1.3 * abs(n3(k) - .5) + .7 * abs(n3(k * 2.7) - .5) - .3) * smoothstep(-.2, -1.6, q.y)) * .75;
    }
    vec4 tree(int i, int j){ float f = float(i * 7 + j), a = f * 2.4, k = sqrt(h31(vec3(f, 2., 7.))) * .55 + .36; return vec4(cos(a) * k * AT[i].w, sin(a) * k * AT[i].w, 5.5 + 3.5 * h31(vec3(f, 4., 7.)), f); }
    // x how far to the leaves, y to the trunks
    vec2 trees(vec3 p){
      vec2 d = vec2(1e3);
      for (int i = 0; i < 6; i++) {
        vec3 q = into(p, i);
        float r = AT[i].w, far = length(q - vec3(0., 5., 0.)) - r * 1.1 - 8.;
        if (far > 2.) { d = min(d, vec2(far)); continue; }
        for (int j = 0; j < 7; j++) {
          vec4 t = tree(i, j);
          if (i == 0 && abs(t.x) < 7.) t.x = sign(t.x + .01) * (7. + .5 * abs(t.x)); // the fox has the middle to itself
          vec3 o = q - vec3(t.x + .35 * sin(q.y * .4 + t.w), 0., t.y);
          d.y = min(d.y, max(length(o.xz) - .3 + .018 * o.y, max(o.y - t.z, -o.y)));
          float c = length((o - vec3(0., t.z, 0.)) * vec3(1., 1.15, 1.)) - 2.1;
          c = min(c, length(o - vec3(1.7 * cos(t.w), t.z - 1.3, 1.5 * sin(t.w))) - 1.45);
          c = min(c, length(o - vec3(-1.6 * cos(t.w * 1.3), t.z - .5, -1.6 * sin(t.w))) - 1.35);
          d.x = min(d.x, c);
        }
      }
      if (d.x < 1.5) d.x += 1.5 * (n3(p * 1.15) - .55) + .9 * (n3(p * 2.9) - .5) + .5 * (n3(p * 6.5) - .5);
      return d * vec2(.5, .8);
    }
    float line(vec3 p, vec3 a, vec3 b, float r, float s){ vec3 q = p - a, e = b - a; float h = clamp(dot(q, e) / dot(e, e), 0., 1.); return length(q - e * h) - mix(r, s, h); }
    // it sits and looks at you, nine tails up behind it
    float fox(vec3 p){
      vec3 q = (p - vec3(0., .5, -35.)) / 1.7;
      float far = length(q - vec3(0., 4.5, 0.)) - 8.;
      if (far > 2.) return far * 1.7;
      float d = line(q, vec3(0., 1.1, -.6), vec3(0., 2.9, .5), 1.05, .62);
      d = melt(d, line(q, vec3(0., 3., .5), vec3(0., 4.1, .8), .5, .42), .5);
      d = melt(d, line(q, vec3(0., 4.35, .8), vec3(0., 4., 2.1), .56, .1), .25);
      vec3 m = vec3(abs(q.x), q.yz);
      d = min(d, line(m, vec3(.3, 4.7, .7), vec3(.56, 5.75, .6), .26, .02));
      d = min(d, line(m, vec3(.36, 2.4, .9), vec3(.36, 0., 1.2), .22, .16));
      for (int i = 0; i < 9; i++) {
        float a = (float(i) - 4.) * .3, c = cos(a), s = sin(a);
        vec3 k = vec3(s * 2.6, 1.2 + c * 2.6, -1.7), e = vec3(s * 6.4, 1.2 + c * 6.2, -2.4 + .5 * sin(float(i) * 2.));
        d = min(d, min(line(q, vec3(0., .9, -1.2), k, .2, .42), line(q, k, e, .42, .03)));
      }
      return d * 1.2;
    }
    float ground(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 6; i++) d = min(d, slab(into(p, i), AT[i].w, float(i) * 1.7));
      return d;
    }
    float stones(vec3 p){ return henge(p - vec3(0., .3, -45.), 11., 4., 5., .35); }
    float map(vec3 p){ vec2 t = trees(p); return min(min(min(t.x, t.y), ground(p)), min(fox(p), stones(p))); }
    ${SOLID}
    const vec3 MOON = vec3(.015, .235, -1.);
    vec3 night(vec3 rd){
      vec2 m = rd.xy / -rd.z - MOON.xy;
      float r = length(m), a = f3(rd * 2.4 + 5.), b = f3(rd * 3.1 + a * 1.6);
      vec3 c = mix(vec3(.09, .03, .2), vec3(.012, .012, .07), smoothstep(-.3, .7, rd.y));
      // cloud, lit by the moon where it comes near it
      float veil = smoothstep(.42, .75, b), lit_ = exp(-r * 1.9);
      c = mix(c, mix(vec3(.2, .05, .36), vec3(.95, .34, .5), lit_), veil * (.35 + .6 * lit_));
      c += vec3(.75, .28, .42) * exp(-max(r - .31, 0.) * 6.) * .55;
      for (int i = 0; i < 3; i++) {
        vec2 s = rd.xy / -rd.z * (34. + 34. * float(i)), w = floor(s);
        float big = h21(w + 5.);
        c += mix(vec3(1.5, 1.6, 2.6), vec3(2.6, 1.7, 1.5), h21(w + 7.)) * smoothstep(.05 + .14 * big * big, .0, length(fract(s) - .5 - .6 * (vec2(h21(w), h21(w + 4.)) - .5))) * step(.86, h21(w + 2.)) * (1. - .8 * veil);
      }
      // the sky is cracked from the moon outward, finely, the way a window goes
      vec2 u = m + .05 * (vec2(vn(m * 9.), vn(m * 9. + 7.)) - .5) + .014 * (vec2(vn(m * 38.), vn(m * 38. + 7.)) - .5);
      float th = atan(u.y, u.x) * 11. / 6.28318, ray = floor(th), off = fract(th) - .5 - .5 * (h21(vec2(ray, 3.)) - .5);
      float reach = .55 + .8 * h21(vec2(ray, 9.)), fade = smoothstep(reach, .34, r) * smoothstep(.3, .33, r), wide = abs(off) * r * .57;
      c += (vec3(1.3, .9, 1.8) * smoothstep(.0035, .0, wide) * 1.6 + vec3(.55, .16, .8) * exp(-wide * 60.) * .5) * fade;
      if (r < .5) {
        // the moon, broken into pieces that have slid apart a little
        float cut = 9.;
        vec2 slip = vec2(0.), k = m + .03 * (vec2(vn(m * 8.), vn(m * 8. + 9.)) - .5) + .012 * (vec2(vn(m * 31.), vn(m * 31. + 9.)) - .5);
        for (int i = 0; i < 4; i++) {
          float f = float(i), w = f * .83 + .35;
          vec2 n = vec2(cos(w), sin(w));
          float d = dot(k, n) - .22 * (h31(vec3(f, 1., 5.)) - .5);
          cut = min(cut, abs(d));
          slip += n * sign(d) * (.004 + .009 * h31(vec3(f, 6., 2.)));
        }
        vec2 q = (m - slip) / .31;
        float l = dot(q, q);
        if (l < 1.) {
          vec3 n = vec3(q, sqrt(1. - l)), t = n * 2.3 + 3.;
          float sea = smoothstep(.42, .62, f3(t * .9)), rough_ = f3(t * 4.);
          // craters, by the light on their walls
          vec2 dent = vec2(0.);
          for (int i = 0; i < 3; i++) {
            float z = 4. + 4.5 * float(i);
            vec2 g = q * (1. + .35 * l) * z + 3. * float(i), w = floor(g), o = fract(g) - .5 - .4 * (vec2(h21(w + 1.), h21(w + 6.)) - .5);
            float R = .12 + .2 * h21(w + 2.), e = length(o) / R;
            dent += o / R * (smoothstep(.55, .95, e) * smoothstep(1.35, 1., e)) * step(.45, h21(w + 8.));
          }
          float sun = clamp(dot(normalize(n + vec3(dent * .9, 0.) + .5 * vec3(vn(q * 26.) - .5, vn(q * 26. + 5.) - .5, 0.)), normalize(vec3(-.55, .5, .75))), 0., 1.);
          vec3 face = mix(vec3(1.15, .84, .64), vec3(.5, .3, .32), sea * .8) * (.7 + .5 * rough_) * (.12 + 1.05 * sun);
          float gap = smoothstep(.012, .004, cut);
          face = mix(face, vec3(.05, .012, .1), gap) + vec3(1.5, .5, 1.1) * exp(-cut * 90.) * .15;
          c = mix(c, face, smoothstep(1., .985, l));
        }
      }
      return c;
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 120.), far = 400.;
      vec3 c = night(rd), L = normalize(vec3(.05, .42, -.8)), S = normalize(vec3(-.45, .65, .6));
      if (t > 0.) {
        vec3 p = ro + rd * t, n = facing(p, .02 + t * .001);
        float o = open(p, n), sh = shade(p + n * .15, L, 7.);
        vec2 w = trees(p);
        float g = ground(p), f = fox(p), s = stones(p), all = min(min(min(w.x, w.y), g), min(f, s));
        n = normalize(n + (vec3(n3(p * 2.4), n3(p * 2.4 + 5.), n3(p * 2.4 + 9.)) - .5) * .5);
        vec3 moon = vec3(3.4, 2.5, 2.2) * max(dot(n, L), 0.) * sh, fill = vec3(.62, .42, 1.05) * (.45 + .55 * max(dot(n, S), 0.)) * o;
        float edge = pow(1. - max(dot(n, -rd), 0.), 3.);
        if (all == w.x) {
          // leaves, lit through from behind
          vec3 leaf = mix(vec3(.75, .07, .05), vec3(1.15, .36, .05), smoothstep(.35, .7, n3(p * .55 + 4.) * .6 + n3(p * 5.) * .4));
          c = leaf * (moon * .75 + fill * 1.5 + vec3(1., .5, .4) * .42 * o + vec3(1.6, .9, .6) * edge * .7) * (.65 + .7 * n3(p * 7.));
        } else if (all == w.y) c = vec3(.62, .5, .62) * (moon + fill) * (.75 + .5 * vn(vec2(p.y * 5., p.x * 3.)));
        else if (all == f) c = vec3(.05, .035, .1) * (moon + fill * 1.5) + mix(vec3(.25, 1.1, 2.2), vec3(2.2, .4, 1.6), smoothstep(-5., 5., p.x)) * edge * 2.4 + vec3(1.6, 1.2, 1.7) * smoothstep(.62, .75, n3(p * 1.7 + 8.)) * .12;
        else if (all == s) c = mix(vec3(.2, .17, .3), vec3(.42, .36, .52), f3(p)) * (moon + fill) + vec3(.2, .95, 1.25) * hengeRunes(p - vec3(0., .3, -45.), 11., 4., 5.);
        else {
          vec3 q; float rim = 9.;
          for (int i = 0; i < 6; i++) { vec3 e = into(p, i); if (slab(e, AT[i].w, float(i) * 1.7) < .25) { q = e; rim = corner(e.xz, AT[i].w * (1. + .1 * min(e.y, 0.)), float(i) * 1.7); } }
          vec3 turf = mix(vec3(.2, .08, .1), vec3(.55, .2, .1), f3(p * 1.4)), rock = mix(vec3(.1, .08, .17), vec3(.24, .18, .32), f3(p * .8));
          c = mix(rock, turf, smoothstep(-.5, -.1, q.y) * smoothstep(.3, .7, abs(n.y))) * (moon + fill);
          c += mix(vec3(.2, 1.7, 2.5), vec3(2.4, .35, 1.5), step(.5, h31(vec3(floor(atan(q.z, q.x) * 1.2), AT[0].w, 2.)))) * smoothstep(.22, .02, abs(rim) + abs(q.y + .1) * .6) * .8;
        }
        c = mix(c, vec3(.2, .09, .34), 1. - exp(-pow(t * .0085, 2.)));
        far = t;
      }
      // leaves on the wind
      vec2 q = rd.xy / -rd.z;
      for (int i = 0; i < 3; i++) {
        float z = 5. + 4. * float(i);
        vec2 e = q * turn(.4 + float(i)) * z + float(i) * 7., h = floor(e), u = (fract(e) - .3 - .4 * vec2(h21(h), h21(h + 3.))) * turn(h21(h + 6.) * 6.3);
        float w = (.07 - abs(u.y) * .9) * (.25 + .75 * h21(h + 4.)); // seen flat or edge on
        c = mix(c, mix(vec3(1.3, .12, .05), vec3(1.7, .5, .08), h21(h + 1.)) * (.5 + .5 * smoothstep(.0, .012, abs(u.x))), smoothstep(.0, .012, w - abs(u.x)) * step(.84, h21(h + 9.)));
      }
      return vec4(c, far);
    }
    ${LAST('0., 6.2, 9.', '0., 8.4, -42.', 1.15, 24)}
  `,
  /* Green islands in the air over a sea of cloud, the stones whole on the nearest, in the light of the evening. */
  home: /* glsl */ `
    // middle and half its width
    const vec4 AT[6] = vec4[6](vec4(0., 0., -45., 17.), vec4(-29., 6., -80., 11.), vec4(27., -2., -72., 9.5), vec4(-19., 19., -122., 8.), vec4(29., 22., -118., 11.), vec4(-62., -3., -128., 15.));
    float isle(vec3 p, vec4 at){
      vec3 q = p - at.xyz;
      float r = length(q.xz), deep = at.w * 1.35;
      if (r > at.w * 1.5 + 4. || q.y > at.w || q.y < -deep - 6.) return max(max(r - at.w * 1.4, q.y - at.w * .8), -q.y - deep - 4.);
      float a = atan(q.z, q.x), wide = at.w * (.86 + .14 * sin(a * 3. + at.x) + .07 * sin(a * 7. + at.z));
      float k = clamp(1. + q.y / deep, 0., 1.), side = r - wide * (q.y > 0. ? 1. : pow(k, .62)) - 1.9 * (f3(p * vec3(.42, .2, .42)) - .5) * (1. + step(q.y, 0.));
      return max(side, q.y - .5 * vn(p.xz * .4) - 1.1 * smoothstep(.35, 1., r / wide) * vn(p.xz * .25 + 5.)) * .55;
    }
    float isles(vec3 p){ float d = 1e3; for (int i = 0; i < 6; i++) d = min(d, isle(p, AT[i])); return d; }
    float trees(vec3 p){
      float d = 1e3;
      for (int i = 0; i < 12; i++) {
        float f = float(i), a = f * 2.4 + .5;
        vec4 at = AT[i < 6 ? 0 : i - 5 > 5 ? 5 : i - 5];
        float r = i < 6 ? 14.2 : at.w * .5, h = 2.4 + 2. * h31(vec3(f, 4., 2.));
        vec3 q = p - at.xyz - vec3(cos(a) * r, h * .55, sin(a) * r);
        q.xz *= 1. + .42 * smoothstep(-h * .5, h, q.y) * 2.;
        d = min(d, (length(q * vec3(1., .3, 1.)) - .82 + .16 * n3(p * 3.)) * .6);
      }
      return d;
    }
    float stones(vec3 p){ return henge(p - vec3(0., .3, -45.), 11., 8., 11.5, .0); }
    float map(vec3 p){ return min(min(isles(p), trees(p)), stones(p)); }
    ${SOLID}
    const vec3 L = vec3(.57, .33, -.752);
    vec3 dusk(vec3 rd){
      float up = rd.y * 1.35 + .1, s = max(dot(rd, normalize(L)), 0.);
      vec3 c = mix(vec3(2.1, 1.08, .56), vec3(.86, .42, .86), smoothstep(-.02, .42, up));
      c = mix(c, vec3(.24, .20, .74), smoothstep(.34, .95, up));
      vec2 q = rd.xz / (abs(rd.y) + .24);
      float n = fbm(q * vec2(.8, 1.7) + 3.);
      c = mix(c, vec3(2.4, 1.35, 1.02), smoothstep(.5, .78, n) * smoothstep(.03, .3, rd.y) * .55);
      return c + vec3(2.6, 1.5, .5) * pow(s, 9.) * .55 + vec3(3.4, 2.6, 1.4) * smoothstep(.9945, .9962, s);
    }
    // the sea of cloud, from above
    vec4 sea(vec3 ro, vec3 rd){
      if (rd.y > -.012) return vec4(0.);
      float t = (-19. - ro.y) / rd.y;
      for (int i = 0; i < 5; i++) { vec3 p = ro + rd * t; t += (-19. + 9. * (fbm(p.xz * .032 + 4.) - .5) - p.y) / min(rd.y, -.12) * .5; }
      vec2 p = (ro + rd * t).xz;
      float h = fbm(p * .032 + 4.), lit_ = h - fbm(p * .032 + 4. + normalize(L.xz) * .16);
      vec3 c = mix(vec3(.42, .27, .72), vec3(1.55, .98, 1.06), smoothstep(.3, .72, h)) + vec3(2., 1., .5) * clamp(lit_ * 3.2, 0., .8);
      return vec4(mix(c, dusk(vec3(rd.x, .02, rd.z)), 1. - exp(-t * .0042)), t);
    }
    vec4 view(vec3 ro, vec3 rd){
      float t = march(ro, rd, 190.), far = 600.;
      vec3 c = dusk(rd), l = normalize(L);
      vec4 s = sea(ro, rd);
      if (s.a > 0.) { c = s.rgb; far = s.a; }
      if (t > 0. && t < far) {
        vec3 p = ro + rd * t, n = facing(p, .02 + t * .001);
        float o = open(p, n), sh = shade(p + n * .15, l, 9.), g = isles(p), w = trees(p), h = stones(p), all = min(g, min(w, h));
        n = normalize(n + (vec3(n3(p * 2.2), n3(p * 2.2 + 5.), n3(p * 2.2 + 9.)) - .5) * .5);
        vec3 sun = vec3(5.2, 3.3, 1.5) * max(dot(n, l), 0.) * sh, fill = mix(vec3(.62, .44, .74), vec3(.66, .72, 1.2), n.y * .5 + .5) * o + vec3(1.2, .7, .4) * max(n.z, 0.) * .5 * o, base;
        if (all == h) base = mix(vec3(.34, .29, .30), vec3(.62, .53, .46), f3(p * .8));
        else if (all == w) base = mix(vec3(.03, .10, .05), vec3(.12, .27, .07), n3(p * 2.));
        else {
          vec3 turf = mix(vec3(.10, .26, .05), vec3(.36, .52, .10), f3(p * .55)), rock = mix(vec3(.20, .11, .11), vec3(.52, .30, .22), f3(p * vec3(.5, 1.3, .5)));
          base = mix(rock, turf, smoothstep(.35, .75, n.y + .3 * (n3(p * .8) - .5)));
        }
        c = base * (sun + fill) + vec3(1.6, .9, .5) * pow(1. - max(dot(n, -rd), 0.), 4.) * .35 * o;
        if (all == h) c += vec3(.3, 2.6, 2.2) * hengeRunes(p - vec3(0., .3, -45.), 11., 8., 11.5);
        c = mix(c, dusk(vec3(rd.x, max(rd.y, .02), rd.z)) * .85, 1. - exp(-pow(t * .0062, 2.2)));
        far = t;
      }
      // water falling from the islands' edges into the cloud
      for (int i = 1; i < 5; i++) {
        vec4 at = AT[i];
        vec3 k = at.xyz + vec3(at.w * (i == 2 ? -.5 : .45), 0., at.w * .8);
        float z = (k.z - ro.z) / rd.z;
        vec3 p = ro + rd * z;
        float y = k.y - p.y, wide = .7 + y * .035;
        if (z > 0. && z < far + 6. && y > 0.) c += vec3(1.7, 1.6, 1.9) * smoothstep(wide, .2, abs(p.x - k.x)) * smoothstep(34., 6., y) * (.4 + .6 * vn(vec2(p.x * 3., y * .4))) * .7;
      }
      // birds
      vec2 q = rd.xy / -rd.z;
      for (int i = 0; i < 5; i++) {
        float f = float(i);
        vec2 b = (q - vec2(-.42 + .09 * f + .05 * sin(f * 4.), .47 + .04 * cos(f * 2.7))) / (.02 + .006 * sin(f * 3.));
        c = mix(c, vec3(.16, .09, .2), smoothstep(.16, .04, abs(b.y - .55 * abs(b.x) + .5 * b.x * b.x)) * step(abs(b.x), 1.));
      }
      return vec4(c, far);
    }
    ${LAST('0., 7.5, 8.', '0., 5.2, -42.', 1.1, 26)}
  `,
};

export const vistaShader = (v: Vista) => TOOLS + VIEWS[v];

/** The page the views are kept on, one leaf each, and the brush. Only one view is worked on at a time, and only a strip of it for
    each picture of the game, so coming home never stalls. */
export class VistaBook {
  readonly page: THREE.WebGLArrayRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly lens = new THREE.Camera();
  private readonly brush: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly todo: Vista[] = [];
  private strip = 0;
  /** The view being worked on, once its shader is ready to draw. */
  private busy = false;
  private ready = false;
  /** Gone for good, for a shader that comes back late. */
  private shut = false;
  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    readonly size: number,
    private readonly strips: number,
  ) {
    this.page = new THREE.WebGLArrayRenderTarget(size, size, VISTAS.length, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true });
    this.page.texture.mipmapsAutoUpdate = false; // the smaller copies are made once, when a view is finished
    this.page.texture.wrapS = this.page.texture.wrapT = THREE.MirroredRepeatWrapping;
    this.page.scissorTest = true;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.brush = new THREE.Mesh(g, new THREE.ShaderMaterial());
    this.brush.frustumCulled = false;
    this.scene.add(this.brush);
  }
  /** Asks for views, the first of them first. */
  want(list: readonly Vista[]) {
    this.todo.push(...list);
  }
  /** Does the next strip. Answers with a view on the very step that finishes it. */
  step(): Vista | null {
    const v = this.todo[0],
      { renderer: r, brush, page, size } = this;
    if (!v) return null;
    const was = r.getRenderTarget(),
      at = VISTAS.indexOf(v);
    if (!this.busy) {
      this.busy = true;
      this.ready = false;
      this.strip = 0;
      brush.material = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { uSize: { value: size }, uRunes: { value: runePage() } },
        vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: vistaShader(v),
      });
      r.setRenderTarget(page, at); // built for the page, or it would be built again for it
      void r.compileAsync(this.scene, this.lens).then(() => (this.ready = !this.shut));
      r.setRenderTarget(was);
    }
    if (!this.ready) return null;
    const from = Math.floor((this.strip * size) / this.strips),
      to = Math.floor((++this.strip * size) / this.strips),
      last = this.strip === this.strips,
      clear = r.autoClear;
    page.scissor.set(0, from, size, to - from);
    page.texture.mipmapsAutoUpdate = last;
    r.autoClear = false;
    r.setRenderTarget(page, at);
    r.render(this.scene, this.lens);
    r.setRenderTarget(was);
    r.autoClear = clear;
    page.texture.mipmapsAutoUpdate = false;
    if (!last) return null;
    brush.material.dispose();
    this.busy = false;
    this.todo.shift();
    return v;
  }
  dispose() {
    this.shut = true;
    this.todo.length = 0;
    this.page.dispose();
    this.brush.material.dispose();
    this.brush.geometry.dispose();
  }
}
