/* SKYHENGE GUARDIANS / portals.ts
   The sheet of light in every great ring at home, and what drifts through it.
     Portals   the view behind each ring (from src/vistas.ts), bent, rippling and soft, and the motes round it
   How it is meant to read, borrowed from how a passage between two places would look if there were one:
     - The far side shows whole in the middle and is squeezed together toward the rim, with a thin second image right at the edge.
     - It has depth. What is near on the far side stays with the ring as you move and what is far off follows you, so it is a
       place seen through a hole and not a picture hung in one.
     - Rings of light start in the middle and run out to the stone, bending the view as they pass. The last portal has none: its
       light runs up and down from the middle line, where the two lands behind it meet.
     - From far away it is a soft blur of colour. It clears as you come close, from the middle out.
     - Things from the other side blow out of an open one, and motes near any ring are drawn round it, faster the closer in they get.
     - A sealed one shows none of this: the void fills it, and dark splinters go round it. See seals.ts for what is on the ring.
   All the rings are one draw, and so are all the motes. */
import * as THREE from 'three';
import { clamp, damp, rand } from './config';
import { GL_NOISE, TIME } from './textures';
import { GL_VOID } from './titan';
import { TOUCH_DEVICE } from './touch';
import { GL_UNPACK, VISTAS, VistaBook } from './vistas';
import { PropBatch } from './world';
import type { Prop } from './world';
import type { Vista } from './vistas';

/** How far the sheet reaches inside a great ring, in metres at the Sun Gate's size. */
export const PANE = 19;
/** The hole in the sky has no ring round it, but a ragged edge: how far out each of its corners is, evenly round, of the furthest. */
export const RAGGED = [0.72, 0.6, 0.86, 0.66, 0.78, 0.58, 0.95, 0.68, 0.62, 0.84, 0.64, 1, 0.7, 0.6, 0.8] as const;
/** What each world does to its ring. `rim` and `edge` are the light along the stone, dark to bright. `grain` picks how that light is
    drawn (see `band`), `mote` what blows out (see the motes' shader), and the numbers after say how: speed out of the ring, how it
    rises or falls, how much it wanders, its size, and how solid it is: 0 is light, 1 is a thing. */
export const LOOKS: Record<Vista, { rim: Rgb; edge: Rgb; grain: number; mote: number; out: number; rise: number; roam: number; big: number; body: number; tint: Rgb }> = {
  sky: { rim: [0.9, 0.16, 0.04], edge: [2.6, 1.05, 0.25], grain: 0, mote: 0, out: 7, rise: 3.4, roam: 1.6, big: 0.2, body: 0, tint: [3.2, 1.05, 0.2] },
  sand: { rim: [0.95, 0.42, 0.1], edge: [2.5, 1.5, 0.55], grain: 1, mote: 1, out: 13, rise: -3.2, roam: 1.1, big: 0.15, body: 0.75, tint: [1.5, 0.84, 0.3] },
  ice: { rim: [0.14, 0.62, 0.78], edge: [1.3, 2.35, 2.35], grain: 2, mote: 2, out: 4.5, rise: -1.7, roam: 1.7, big: 0.42, body: 0.55, tint: [1.25, 1.6, 1.9] },
  storm: { rim: [0.1, 0.1, 0.13], edge: [1.75, 1.62, 1.25], grain: 3, mote: 3, out: 17, rise: -5, roam: 0.4, big: 0.12, body: 0.1, tint: [1.55, 1.45, 1.3] },
  wild: { rim: [0.05, 0.2, 0.05], edge: [0.9, 1.9, 0.5], grain: 4, mote: 4, out: 5, rise: -1.3, roam: 2.8, big: 0.4, body: 0.95, tint: [0.42, 0.95, 0.16] },
  star: { rim: [0.05, 0.13, 0.72], edge: [1, 1.5, 3], grain: 5, mote: 5, out: 3.2, rise: 0.4, roam: 0.8, big: 0.42, body: 0, tint: [1.5, 1.75, 2.8] },
  end: { rim: [0.34, 0.01, 0.4], edge: [2, 0.36, 2.2], grain: 6, mote: 6, out: 2.6, rise: 2.4, roam: 0.3, big: 0.36, body: 0.6, tint: [0.9, 0.1, 1] },
  // the way into the fox's wood, which is no world's: see crack.ts
  wood: { rim: [0.2, 0.05, 0.34], edge: [1.5, 0.6, 1.7], grain: 7, mote: 4, out: 9, rise: -1.6, roam: 3, big: 0.42, body: 0.9, tint: [1.5, 0.3, 0.07] },
};
type Rgb = readonly [r: number, g: number, b: number];
const n = (v: number) => (Number.isInteger(v) ? v + '.' : String(v)),
  /** One value a world, as a constant the shaders look up. */
  list = (type: 'float' | 'vec3' | 'vec4', name: string, of: (l: (typeof LOOKS)[Vista]) => readonly number[]) => `const ${type} ${name}[${VISTAS.length}] = ${type}[](${VISTAS.map(v => `${type}(${of(LOOKS[v]).map(n).join(', ')})`).join(', ')});`;

const sheetMaterial = (page: THREE.Texture) =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uPage: { value: page } },
    vertexShader: /* glsl */ `
      attribute vec4 aDoor, aHit;
      varying vec2 vP; // from the middle of the ring: 1 is the edge of the sheet
      varying vec3 vE;
      flat varying vec4 vD, vH;
      void main(){
        vP = position.xy / ${n(PANE)};
        vD = aDoor;
        vH = aHit;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        mat3 r = mat3(modelMatrix * instanceMatrix);
        vE = (w.xyz - cameraPosition) * r; // the way you look through it, in the ring's own axes
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      ${GL_NOISE}
      ${GL_VOID}
      ${GL_UNPACK}
      ${list('vec3', 'RIM', l => l.rim)}
      ${list('vec3', 'EDGE', l => l.edge)}
      uniform float uTime;
      uniform sampler2DArray uPage;
      varying vec2 vP;
      varying vec3 vE;
      flat varying vec4 vD; // which world, how far open, how far its view has spread, how near you are
      flat varying vec4 vH; // where it was last struck, how long ago, how hard
      mat2 spin(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
      // a ring of light on its way out: x how high the sheet stands there, y how steep it is
      vec2 swell(float d, float width, float waves){
        float e = exp(-d * d * width);
        return vec2(cos(d * waves), sin(d * waves)) * e;
      }
      vec3 shards(vec2 p);
      // the light along the stone, drawn differently for every world: q is the way out from the middle, r how far
      float band(int k, vec2 p, float r, float t){
        vec2 q = spin(t * .22 + r * 2.4) * p;
        if (k == 1) return smoothstep(.35, .9, vn(vec2(dot(spin(t * .5) * p, vec2(3., 1.)) * 3. + r * 9., r * 46.)));          // grains, blown round it
        if (k == 2) { vec2 g = abs(fract(p * 7. + .5 * vn(p * 9.)) - .5); return smoothstep(.2, .02, min(g.x, min(g.y, abs(g.x - g.y)))) + .35 * vn(p * 24.); } // needles of frost, that stay put
        if (k == 3) return .012 / (abs(vn(q * 5. + t * 1.7) - .5) + .012) * step(.35, vn(vec2(t * 7., 3.))) + .25;                                       // thin arcs that come and go
        if (k == 4) { vec2 g = spin(r * 5. + sin(t * .5 + p.y * 3.) * .06) * p; return smoothstep(.16, .02, abs(vn(g * 6.) - .5)) * .9 + smoothstep(.62, .8, vn(g * 17.)) * .8; }                            // tendrils and buds, stirring
        if (k == 5) return .3 + 2.5 * smoothstep(.8, .97, vn(q * 30.)) * (.5 + .5 * sin(t * 3. + p.x * 40.));                                           // a dust of stars
        if (k == 7) return .25 + .75 * smoothstep(.5, .8, vn(q * 9. - t * .4));                                                                         // light caught in broken glass
        if (k == 6) return smoothstep(.16, .0, shards(vec2(p.x, abs(p.y)) * 6.5).z) * (.55 + .45 * sin(t * .8 + p.x * 9.)) + .3 * vn(p * 14.);                                     // split like glass, the same over the middle line as under it
        return smoothstep(.3, .85, vn(q * 5. + vec2(0., t * .6)) * .65 + vn(q * 12. - t * .5) * .4);                                                    // slow tongues of heat
      }
      // broken glass: which piece you are in, and how near its edge
      vec3 shards(vec2 p){
        vec2 g = floor(p), f = fract(p), id = g;
        float a = 9., b = 9.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 o = vec2(float(x), float(y)), c = g + o, q = o + .15 + .7 * vec2(h21(c + 3.), h21(c + 17.)) - f;
          float d = dot(q, q);
          if (d < a) { b = a; a = d; id = c; } else b = min(b, d);
        }
        return vec3(id, sqrt(b) - sqrt(a));
      }
      const float RAG[${RAGGED.length}] = float[](${RAGGED.map(n).join(', ')});
      // how far it is to the ragged edge, the way p lies
      float ragged(vec2 p){
        p += 1e-4 * step(dot(p, p), 1e-8); // dead in the middle there is no way it lies
        float a = fract(atan(p.y, p.x) / 6.28318 + 1.) * ${n(RAGGED.length)}, w = 6.28318 / ${n(RAGGED.length)};
        int i = int(a) % ${RAGGED.length}, j = (i + 1) % ${RAGGED.length};
        vec2 u = RAG[i] * vec2(cos(float(i) * w), sin(float(i) * w)), v = RAG[j] * vec2(cos(float(j) * w), sin(float(j) * w)), d = normalize(p);
        return (u.x * v.y - u.y * v.x) / (d.x * (v.y - u.y) - d.y * (v.x - u.x));
      }
      // a look at the page, softer the higher \`by\` is. Between two pieces of glass the place looked at jumps, and the chip would
      // take that for a picture seen from far off: there it is told how fine to look
      vec4 far(vec2 uv, float by){
        if (vD.x < 6.5) return texture(uPage, vec3(uv, vD.x), by);
        float g = .38 * exp2(by);
        return textureGrad(uPage, vec3(uv, vD.x), dFdx(vP) * g, dFdy(vP) * g);
      }
      // sealed: the void itself fills it from stone to stone, turning slowly, and there is nothing of the world behind it
      vec3 lid(float t, float r, float hit){
        vec2 q = spin(r * 2.6 - t * .09) * vP;
        float n = fbm(q * 2.3 + t * .03), churn = fbm(q * 4.6 - n * 2.2);
        vec3 c = voidSky(normalize(vE), q * 1.4, t) * .8 + vec3(.07, .022, .20) * smoothstep(.42, .75, churn);
        // it feeds on the stone: veins from all round, dying out toward the middle, with a slow beat running in along them
        float vein = smoothstep(.075, .0, abs(vn(q * 5. + n * 3.5) - .5)), in_ = smoothstep(.2, 1., r + (n - .5) * .9);
        c += vec3(.36, .10, 1.05) * vein * in_ * (.10 + .34 * pow(.5 + .5 * sin(t * 1.3 + r * 6.), 4.));
        c += vec3(.24, .07, .72) * smoothstep(.86, 1., r + (n - .5) * .16);
        return c * .72 + vec3(.7, .32, 1.9) * (vein * .8 + smoothstep(.5, .8, churn) * .5 + .05) * min(hit * 1.5, 1.4);
      }
      void main(){
        int k = int(vD.x + .5);
        float open = vD.y, near = vD.w, r = length(vP), t = uTime + vD.x * 3.7;
        if (k == 7) {
          r /= ragged(vP); // everything that follows goes by how near the edge you are, whatever shape that has
          if (r > 1.) discard;
        }
        vec2 dir = vP / max(r, 1e-3), way = k == 6 ? vec2(0., sign(vP.y) * smoothstep(0., .1, abs(vP.y))) : dir;
        // rings from the middle, a pair always on their way, over a finer shiver. In the last portal it is level lines, from the middle one
        float wob = (k == 6 ? abs(vP.y) : r) * (1. + .035 * sin(vP.x * 5. + t * .6) * cos(vP.y * 4. - t * .5)), life = .35 + .65 * open;
        vec2 w = vec2(0.);
        for (int i = 0; i < 2; i++) {
          float p = fract(t * .16 + float(i) * .5), at = p * 1.2;
          w += swell(wob - at, 46., 24.) * smoothstep(0., .12, p) * (1. - p * .55);
        }
        w *= life;
        w += .12 * vec2(cos(wob * 40. - t * 4.), sin(wob * 40. - t * 4.)) * exp(-wob * 2.2) * life;
        vec2 slope = way * w.y;
        // struck: the same rings, from where it was touched
        vec2 from = vP - vH.xy;
        float hd = length(from), hk = vH.w * exp(-vH.z * 1.7);
        vec2 hw = swell(hd - vH.z * .95, 30., 30.) * hk;
        slope += from / max(hd, 1e-3) * hw.y * 1.6;
        float high = w.x + hw.x * 1.6;

        // sealed, there is no far side to be seen. As it opens the lid breaks, and its pieces go one after another
        if (open < .004) {
          gl_FragColor = vec4(lid(t, r, hk), 1.);
          return;
        }
        float gone = .04 + .8 * h21(shards(vP * 2.7 + vD.x * 5.).xy + 7.);

        // the far side: whole in the middle, squeezed together at the rim
        if (k == 7) slope *= .5;
        float s = r * (.60 + .33 * pow(min(r, 1.), 9.));
        vec2 look = vE.xy / max(abs(vE.z), .15 * length(vE) + 1e-3);
        look /= 1. + .7 * length(look);
        float face = sign(-vE.z);
        vec2 at = dir * s + slope * (.02 + .012 * near);
        vec3 glass = vec3(0.);
        if (k == 7) {
          at += vP * (.72 + .12 * r * r) - dir * s; // its edge is no circle to squeeze it into
          // toward the edge it is still broken: each piece shows you a little of somewhere else
          glass = shards(vP * 5.5 + .25 * sin(t * .13));
          at += (vec2(h21(glass.xy + 5.), h21(glass.xy + 11.)) - .5) * .34 * smoothstep(.45, 1., r) * (1. + .25 * sin(t * .8 + h21(glass.xy) * 40.));
        }
        at.x *= face;
        look.x *= face;
        look.y *= .7; // the lens rides above the ship, and would look down on every one of them
        float soft = mix(2.5, .2, smoothstep(0., .9, near)) + 2.4 * r * r * (1. - .55 * near) + abs(high) * .7;
        // how near things are over there says how far they shift. Looked up twice, since the shift moves what is looked up
        vec2 uv = at * .5 + .5;
        float a = far(uv, 3.).a;
        a = far(uv + look * .15 * (1. - a), 2.).a;
        uv += look * .15 * (1. - a);
        // a soft picture from a few sharp ones, spread along the way out, with the colours coming apart a little
        vec2 along = dir * vec2(face, 1.) * (.0022 * exp2(soft)) * (1. + r * 1.3), across = vec2(-along.y, along.x) * .8;
        float lod = soft * .6 + .35;
        vec3 c0 = lit(far(uv, lod).rgb), c1 = lit(far(uv + along, lod).rgb), c2 = lit(far(uv - along, lod).rgb);
        vec3 c3 = lit(far(uv + across, lod).rgb), c4 = lit(far(uv - across, lod).rgb);
        vec3 c = c0 * .28 + c1 * vec3(.30, .18, .06) + c2 * vec3(.06, .18, .30) + (c3 + c4) * .18;
        // the game's own glow and film curve lift everything after this, so it goes in deeper and richer than it should come out
        float lum = dot(c, vec3(.3, .55, .15));
        c = max(mix(vec3(lum), c, 1.22), 0.) * (.86 * lum / (lum + .10)) / (1. + .42 * max(lum - .55, 0.));
        if (k == 3) c *= 1. + 1.6 * smoothstep(.74, .95, vn(vec2(t * 5., 1.))) * smoothstep(.35, .9, vn(vec2(t * .7, 8.))); // lightning over there
        // light catches the slopes of the rings
        vec3 rim = RIM[k], lip = EDGE[k];
        float glint = dot(slope, vec2(-.45, .89));
        c *= 1. + .34 * high * (.6 + .4 * near);
        c += lip * (max(glint, 0.) * .2 + pow(max(glint, 0.), 3.) * .3) * (.4 + .6 * life);

        if (k == 7) {
          float seam = smoothstep(.5, .95, r) * exp(-glass.z * 26.), split = h21(glass.xy + 2.);
          c += mix(vec3(.05, .7, 1.), vec3(1.05, .1, .55), step(.5, split)) * seam * .3 + vec3(1., .95, 1.1) * seam * seam * .16;
          c *= 1. + (split - .5) * .5 * smoothstep(.5, 1., r);
        }
        // the rim
        float e = smoothstep(.70, 1., r), b = band(k, vP, r, t);
        c = mix(c, rim * (.35 + .8 * b), e * e * (.5 + .3 * b));
        c += lip * (e * e * b * .28 + smoothstep(.95, 1., r) * .9);

        // open: light turns in it like water going round a drain, and it burns along the stone
        if (k < 7) {
          float ang = atan(vP.y, vP.x), arm = vn(k == 6 ? vec2(vP.x * 9., abs(vP.y) * 1.6 - t * .7) : vec2(sin(ang * 3. + r * 7. - t * 1.5) * 1.6 + 4., r * 5. - t * .9));
          c += lip * smoothstep(.52, .95, arm) * smoothstep(.35, .95, r) * .24;
          c += lip * (pow(smoothstep(.74, 1., r), 3.) * (.35 + .6 * b) + smoothstep(.93, .985, r) * 1.2) * (.9 + .1 * sin(t * 2.3));
          c += lip * max(high, 0.) * smoothstep(.1, .5, r) * .1;
        }

        // when its view is first ready it spreads out from the middle, behind one great ring
        float edge = vD.z * 1.25, in_ = smoothstep(edge, edge - .16, wob), front = exp(-pow((wob - edge + .06) * 13., 2.)) * step(vD.z, .999);
        vec3 sleep = rim * (.10 + .22 * vn(spin(t * .3 + r * 3.) * vP * 3.) + .5 * e * b);
        c = mix(sleep, c, in_) + lip * front;
        if (open < .999) c = mix(lid(t, r, hk) + lip * smoothstep(.12, .0, abs(open - gone)) * step(.004, open), c, smoothstep(gone - .02, gone + .02, open));
        gl_FragColor = vec4(clamp(c, 0., 6.), 1.);
      }
    `,
  });

/** Everything that floats round the rings. Each mote's whole life is worked out in the shader from a few numbers it was dealt, so
    nothing is sent to the graphics chip but how the rings are doing. */
const moteMaterial = (many: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // one blend for both light, which adds, and things, which cover: the shader says how much of each in alpha
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: TIME, uAt: { value: Array.from({ length: many }, () => new THREE.Matrix4()) }, uState: { value: Array.from({ length: many }, () => new THREE.Vector4()) } },
    vertexShader: /* glsl */ `
      ${list('vec4', 'MOVE', l => [l.out, l.rise, l.roam, l.big])}
      ${list('vec4', 'TINT', l => [...l.tint, l.body])}
      ${list('vec3', 'LIP', l => l.edge)}
      ${list('float', 'MOTE', l => [l.mote])}
      attribute vec4 aSeed;
      attribute float aRing;
      uniform float uTime;
      uniform mat4 uAt[${many}];
      uniform vec4 uState[${many}];
      varying vec2 vQ;
      varying vec4 vC;
      flat varying int vK;
      const float P = ${n(PANE)};
      vec3 place(float u, bool pulled, int k){
        if (pulled) {
          // drawn round the ring and in, by the rule planets keep: the nearer in, the faster round
          float r = mix(1.62, .97, u * u), a = aSeed.y * 6.28318 + 1.5 * u / pow(r, 1.5) + uTime * .06;
          float lift = (aSeed.z - .5) * 11. * (1. - u * u);
          return vec3(cos(a) * r * P, sin(a) * r * P, lift);
        }
        // out through the sheet, spreading, and away on the air
        float r = sqrt(aSeed.z) * .86 * P, a = aSeed.y * 6.28318, side = aSeed.w < .72 ? 1. : -1.;
        vec4 m = MOVE[k];
        float go = m.x < 0. ? 1. - u : u, s = go * (3.2 + 1.8 * aSeed.w);
        vec3 p = vec3(cos(a), sin(a), 0.) * r * (1. + .32 * go);
        p.z = side * abs(m.x) * (1. - exp(-s * .75)) / .75;
        p.xy += vec2(sin(s * 1.7 + aSeed.y * 40.), cos(s * 1.3 + aSeed.z * 40.)) * m.z * min(s, 1.);
        p.y += m.y * s * s * .5;
        return p;
      }
      void main(){
        int ring = int(aRing + .5), k = int(uState[ring].x + .5);
        float open = uState[ring].y, far = uState[ring].w;
        bool pulled = aSeed.w > .56 && aSeed.w < .72 || aSeed.w > .86;
        float u = fract(uTime * (pulled ? .13 : .2) * (.75 + .5 * aSeed.x) + aSeed.x * 7.);
        vec3 p = place(u, pulled, k), q = place(min(u + .006, 1.), pulled, k);
        vec4 a = viewMatrix * uAt[ring] * vec4(p, 1.), b = viewMatrix * uAt[ring] * vec4(q, 1.);
        float show = smoothstep(0., .12, u) * smoothstep(1., .72, u) * uState[ring].z * (pulled ? max(open, .8) : open);
        float big = (pulled ? .15 : MOVE[k].w) * (.6 + .9 * aSeed.y) * length(uAt[ring][0].xyz);
        // some run in streaks along the way they are going, the rest tumble
        bool streak = pulled || k == 0 || k == 1 || k == 3;
        vec2 d = b.xy - a.xy;
        float l = length(d);
        d = streak && l > 1e-4 ? d / l : vec2(cos(uTime * (aSeed.y - .5) * 5. + aSeed.x * 6.), sin(uTime * (aSeed.y - .5) * 5. + aSeed.x * 6.));
        float draw = streak ? 1. + (k == 3 && !pulled ? 13. : pulled ? 5. : 1.6) : 1.;
        // never thinner than about a point on the screen, only fainter, or they would flicker far away
        float least = -a.z * .0016, fat = max(big, least);
        show *= big / fat * (k == 3 && !pulled ? 1. : .9 + .1 * sin(uTime * 7. + aSeed.x * 50.)) * smoothstep(1.5, 9., -a.z) * step(far, .999);
        vQ = position.xy;
        a.xy += (d * position.x * draw + vec2(-d.y, d.x) * position.y) * fat;
        vec4 tint = TINT[k];
        vC = pulled ? mix(vec4(vec3(.020, .012, .035), .95), vec4(LIP[k], 0.), open) * show : vec4(tint.rgb * show, tint.a * show);
        vK = pulled ? 0 : int(MOTE[k]);
        gl_Position = show < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * a;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vQ;
      varying vec4 vC;
      flat varying int vK;
      void main(){
        float r = length(vQ), k = smoothstep(1., .15, r);
        if (vK == 2) { // a flake with six arms
          float a = atan(vQ.y, vQ.x), arm = r * abs(sin(mod(a, 1.0472) - .5236));
          k = smoothstep(.13, .05, arm) * smoothstep(1., .85, r) + smoothstep(.1, .03, abs(r - .5 - arm * .5)) * step(arm, .22) * .8;
        } else if (vK == 4) { // a leaf, with a rib
          vec2 q = vQ * vec2(1., 2.1);
          k = smoothstep(.1, -.05, abs(q.y) - (1. - q.x * q.x) * .8) * (.65 + .35 * smoothstep(.02, .1, abs(q.y)));
        } else if (vK == 5) { // a star with four points
          k = smoothstep(.55, .0, sqrt(abs(vQ.x)) * sqrt(abs(vQ.y)) * 3.2 + r * .55) + .3 * smoothstep(.4, 0., r);
        } else if (vK == 6) { // a splinter
          k = smoothstep(.08, -.02, abs(vQ.x) * .62 + abs(vQ.y) * 1.7 - .6);
        }
        if (k < .01) discard;
        gl_FragColor = vec4(vC.rgb * k, vC.a * k);
      }
    `,
  });

/** One ring's sheet, as the home sees it. */
export interface Sheet {
  readonly vista: Vista;
  readonly prop: Prop;
  /** The middle of the ring, which may be turned and scaled. */
  readonly spot: THREE.Object3D;
  /** Its view is painted only once somebody has asked for it, and it is not a world's to open. */
  readonly late: boolean;
  open: boolean;
  spread: number;
  near: number;
  hit: number;
}

export class Portals {
  private readonly book: VistaBook;
  private readonly sheets: Sheet[] = [];
  private readonly panes: PropBatch;
  private readonly air: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private asked = false;
  private readonly wanted = new Set<Sheet>();
  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    private readonly root: THREE.Object3D,
    many: number,
  ) {
    this.book = new VistaBook(renderer, import.meta.env.MODE === 'test' && !location.search.includes('fine') ? 96 : TOUCH_DEVICE ? 512 : 768, 12);
    this.panes = new PropBatch(scene, new THREE.CircleGeometry(PANE, 48), sheetMaterial(this.book.page.texture), many, { data: { aDoor: 4, aHit: 4 } });
    const each = TOUCH_DEVICE ? 90 : 150,
      g = new THREE.InstancedBufferGeometry(),
      seed = new Float32Array(each * many * 4),
      ring = new Float32Array(each * many);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < ring.length; i++) {
      ring[i] = i % many;
      for (let k = 0; k < 4; k++) seed[i * 4 + k] = rand(1);
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.setAttribute('aRing', new THREE.InstancedBufferAttribute(ring, 1));
    g.instanceCount = ring.length;
    this.air = new THREE.Mesh(g, moteMaterial(many));
    this.air.frustumCulled = false;
    this.air.renderOrder = 4;
    root.add(this.air);
  }
  /** All the views, a page each. */
  get page() {
    return this.book.page.texture;
  }
  /** Whether a world's view is painted. */
  shows(v: Vista) {
    return this.sheets.some(s => s.vista === v && s.spread > 0);
  }
  /** Hangs a world's view in a ring. */
  hang(spot: THREE.Object3D, vista: Vista, late = false): Sheet {
    const prop = this.panes.add(spot),
      s: Sheet = { vista, prop, spot, late, open: false, spread: 0, near: 0, hit: 9 };
    prop.data.aDoor.set([VISTAS.indexOf(vista), 0, 0, 0]);
    prop.data.aHit.set([0, 0, 9, 0]);
    this.sheets.push(s);
    return s;
  }
  /** What blows about round the rings, or none of it. */
  motes(on: boolean) {
    this.air.visible = on;
  }
  /** Puts every sheet as it stands, shut or open, with no way from one to the other. */
  lay() {
    for (const s of this.sheets) {
      s.prop.data.aDoor[1] = s.open ? 1 : 0;
      s.hit = 9;
    }
  }
  /** Coming home: the views are painted the first time, the open worlds' first. */
  open() {
    this.root.updateMatrixWorld(true);
    const { uAt } = this.air.material.uniforms;
    this.sheets.forEach((s, i) => {
      (uAt.value as THREE.Matrix4[])[i].copy(s.spot.matrixWorld);
      s.prop.data.aDoor[1] = s.open ? 1 : 0;
    });
    if (this.asked) return;
    this.asked = true;
    this.book.want(this.sheets.filter(s => !s.late).sort((a, b) => Number(b.open) - Number(a.open)).map(s => s.vista));
  }
  /** Has a late one's view painted, if it is not already. */
  ask(s: Sheet) {
    if (this.wanted.has(s)) return;
    this.wanted.add(s);
    this.book.want([s.vista]);
  }
  /** A ring is touched where `p` is, in the world. */
  strike(s: Sheet, p: THREE.Vector3, hard = 1) {
    const q = s.spot.worldToLocal(_v.copy(p)),
      r = Math.max(1, Math.hypot(q.x, q.y) / (PANE * 0.95));
    s.prop.data.aHit.set([q.x / PANE / r, q.y / PANE / r, 0, hard]);
    s.hit = 0;
  }
  update(dt: number, ship: THREE.Vector3) {
    const done = this.book.step(),
      state = this.air.material.uniforms.uState.value as THREE.Vector4[];
    this.sheets.forEach((s, i) => {
      if (s.vista === done) s.spread = 0.001;
      if (s.spread > 0) s.spread = Math.min(1, s.spread + dt * 0.55);
      // one that hangs in something else has its place in the world from that, and no motes until it is there to be seen
      if (s.late) (this.air.material.uniforms.uAt.value as THREE.Matrix4[])[i].copy(s.spot.matrixWorld);
      const d = (s.late ? _v.setFromMatrixPosition(s.spot.matrixWorld) : s.spot.position).distanceTo(ship);
      s.near = damp(s.near, clamp(1.25 - d / (130 * s.spot.scale.x), 0, 1), 5, dt);
      s.hit += dt;
      const a = s.prop.data.aDoor;
      a[1] = damp(a[1], s.open ? 1 : 0, 3, dt);
      a[2] = s.spread;
      a[3] = s.near;
      s.prop.data.aHit[2] = s.hit;
      state[i].set(a[0], a[1], s.late && !s.open ? 0 : s.spread, clamp((d - 300) / 60, 0, 1));
    });
  }
  dispose() {
    this.book.dispose();
  }
}
const _v = new THREE.Vector3();
