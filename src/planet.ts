/* SKYHENGE GUARDIANS / planet.ts
   The planet that home is the top of. It is a picture and not a place: the sky's own shader draws it wherever nothing stands in front, so
   it has no shapes to work out and nothing to fly into.
     GL_OPEN     where the clouds round home end, for the sea of them and the heaps on it (textures.ts)
     GL_PLANET   the ground under them, as the sky's shader draws it (textures.ts)
     Planet      paints that ground once, and says how far the clouds are open and how much of it the void still holds
   The ground is worked out from noise, over a hundred lots of it for each dot, which is far too much to do again in every picture. So it is painted
   once onto two flat pictures, and drawing it is a few looks at those. They are laid out as rings round the mountain, each a little wider
   than the one inside it: what lies right below is as fine as what lies at the edge of the world. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CFG, clamp, smooth } from './config';
import { LAND, RIM_ROCK } from './layout';
import type { Turn } from './dawn';
import type { LevelId } from './types';

/** How far the clouds round home have opened, 0 to 1. It is 0 everywhere but at home, and then nothing here is drawn or worked out. */
const BELOW = { value: 0 },
  /** How much of each of LAND the void still holds, 0 to 1. */
  STAIN = { value: new THREE.Vector4(1, 1, 1, 1) },
  GROUND: { value: THREE.Texture | null } = { value: null },
  FIELD: { value: THREE.Texture | null } = { value: null };
/** For the clouds. */
export const OPEN = { uBelow: BELOW };
/** For the sky. */
export const PLANET = { ...OPEN, uStain: STAIN, uGround: GROUND, uField: FIELD };

/** Distances on the planet are in radii of it, from the foot of the mountain. The horizon lies this far under level for a ship as high as it can
    go, and the ground is always drawn as from up there. */
const DIP = 0.16,
  /** The pictures reach from this far out to this far. */
  FROM = 0.004,
  TO = 0.19,
  f = (v: number) => v.toFixed(5),
  each = (pick: (l: (typeof LAND)[number]) => string) => LAND.map(pick).join(', ');

/** The heaps of cloud further out than this from the middle stand round the horizon. With the planet there, none of them is left. */
export const BANKS = 580;
/** Metres from a point to where the clouds round home end, less than 0 where they are open. It never opens over the canyon, whose walls reach out to
    RIM_ROCK. Needs `vn`. */
export const GL_OPEN = /* glsl */ `
  uniform float uBelow;
  float openAt(vec2 q){
    if (uBelow <= 0.) return 1e3;
    float r = length(q - vec2(0., ${f(CFG.middle)}));
    if (r < ${f(RIM_ROCK)}) return 1e3;
    float fine = vn(q * .021 + 1.7) - .5;
    float edge = max(530. + (vn(q * .0072 + 5.3) - .5) * 230. + fine * 80., ${f(RIM_ROCK + 24)} + fine * 34.) + (1. - uBelow) * 1100.;
    if (edge - r > 30.) return edge - r;
    // and scraps of it further out, over the open
    float scrap = (vn(q * .010 + 2.1) * .7 + vn(q * .031 + 8.) * .3 - .66) * 260. - max(r - 760., 0.);
    return max(edge - r, scrap);
  }
`;

/** Where the lands are. */
const GL_LANDS = /* glsl */ `
  const vec2 LAND[4] = vec2[4](${each(l => `vec2(${f(l.x)}, ${f(l.z)})`)});
  const float WIDE[4] = float[4](${each(l => f(l.wide))});
`;
/** What the ground looks like at a spot `g`, with its weather and with what the void holds of it. `gx` and `gy` are how far the spot moves from one dot to the next, and `foot` how far
    that is at all. `d` is the way it is looked at, `up` the way off the ground and `sun` the way to the sun, all measured at the mountain. `a` is how near the sun the look goes, and `air` how much weather there is. Needs `vn`, `h21` and `uTime`. */
export const GL_LAND = /* glsl */ `
  uniform vec4 uStain;
  uniform sampler2D uGround, uField;
  ${GL_LANDS}
  /** Where a spot on the ground is in the pictures, and how it moves from one dot to the next. The way round is worked out from the spot's own steps,
      because where it comes round again it jumps. */
  vec2 ringed(vec2 g){ return vec2(atan(g.y, g.x) / 6.283185, log(max(length(g), 1e-5) / ${f(FROM)}) / ${f(Math.log(TO / FROM))}); }
  vec2 stride(vec2 g, vec2 s){ return vec2(g.x * s.y - g.y * s.x, 0.) / (max(dot(g, g), 1e-9) * 6.283185) + vec2(0., dot(g, s) / (max(dot(g, g), 1e-9) * ${f(Math.log(TO / FROM))})); }
  vec4 look(sampler2D t, vec2 g, vec2 gx, vec2 gy){ return textureGrad(t, ringed(g), stride(g, gx), stride(g, gy)); }
  vec3 land(vec2 g, vec2 gx, vec2 gy, float foot, vec3 d, vec3 up, vec3 sun, float a, float air){
    vec4 ground = look(uGround, g, gx, gy), field = look(uField, g, gx, gy);
    vec3 col = ground.rgb * ground.rgb * 1.44;
    // close to, there is more to it than was painted
    col *= 1. + ((vn(g * 2900.) - .5) * .30 + (vn(g * 7300.) - .5) * .22) * smoothstep(.0009, .0002, foot) * (1. - field.g * .85);
    // which of the lands this is, if any
    int here = 0;
    float near = 9.;
    for (int i = 0; i < 4; i++) {
      float e = length(g - LAND[i]) / WIDE[i];
      if (e < near) { near = e; here = i; }
    }
    float inside = smoothstep(1.05, .8, near);
    // the sun's road over the sea
    vec3 glass = reflect(d, normalize(up + vec3((ground.g - .5) * .12, 0., (ground.b - .5) * .12)));
    col += field.g * vec3(1.1,.56,.24) * pow(max(dot(glass, sun), 0.), 14.);
    // weather goes round the mountain, slowly, and throws a shadow
    float turn = uTime * .0006, cs = cos(turn), sn = sin(turn), bare = air * (1. - inside * (here == 0 ? .8 : here == 2 ? .65 : .2));
    mat2 round = mat2(cs, -sn, sn, cs);
    vec2 w = round * g, wx = round * gx, wy = round * gy;
    float cover = smoothstep(.50, .66, look(uField, w, wx, wy).r), shade = smoothstep(.50, .66, look(uField, w + round * normalize(sun.xz) * .0014, wx, wy).r);
    col *= 1. - shade * .30 * bare;
    col = mix(col, mix(vec3(.92,.74,.78), vec3(1.15,.90,.72), .5 + a * .5), cover * bare * .85);
    // the storm that never moves on, only round itself
    if (here == 3 && near < 1.3) {
      vec2 s = g - LAND[3];
      float k = uTime * .012, ck = cos(k), sk = sin(k), beat = floor(uTime * .7);
      mat2 spin = mat2(ck, -sk, sk, ck);
      vec3 eye = look(uGround, LAND[3] + spin * s, spin * gx, spin * gy).rgb;
      col = mix(col, eye * eye * 1.44, smoothstep(.72, .5, near));
      float flash = step(.45, h21(vec2(beat, 2.))) * exp(-fract(uTime * .7) * 5.);
      vec2 hit = LAND[3] + (vec2(h21(vec2(beat, 4.)), h21(vec2(beat, 9.))) - .5) * WIDE[3];
      col += vec3(1.2,.92,.28) * flash * exp(-length(g - hit) / WIDE[3] * 8.) * smoothstep(1., .7, near);
    }
    // the void, where a world is still held: it draws in toward the middle as it lets go
    float held = uStain[here];
    if (held > 0. && near < 1.35) {
      float brink = mix(-.35, .62, held), k = smoothstep(brink, brink - .30, field.b) * smoothstep(1.35, 1.1, near);
      col = mix(col, mix(vec3(.030,.012,.065), vec3(.11,.05,.20), field.r), k * .94);
      col += vec3(.42,.12,.95) * (field.a * k * (.7 + .3 * sin(uTime * .7 + near * 8.)) + smoothstep(.09, .0, abs(field.b - brink + .17)) * (.22 + .9 * (1. - held)) * step(near, 1.2));
    }
    return col;
  }
`;

/** `planet` lays the ground over the sky's own colour `c` in the direction `d`. `a` is how near that is to the sun. */
export const GL_PLANET = /* glsl */ `
  uniform float uBelow;
  ${GL_LAND}
  vec3 planet(vec3 d, vec3 c, float a){
    // the horizon sinks as you climb, much faster than it would. From where you come home to it is a strip behind the clouds, and it opens out on the way up
    float dip = mix(.045, .165, clamp((cameraPosition.y - 30.) / 150., 0., 1.)), over = (d.y + sin(dip)) / .035;
    if (over > 7.) return c;
    // only the edge moves. The land keeps its place and size under you, or it would rush away below a ship that climbs
    float low = -d.y / max(length(d.xz), 1e-4), edge = tan(dip);
    low += (${f(Math.tan(DIP))} - edge) * exp(-max(low - edge, 0.) / .25);
    vec3 v = normalize(vec3(d.xz / max(length(d.xz), 1e-4), -low)).xzy;
    const float up = ${f(1 / Math.cos(DIP))};
    float b = v.y * up, t = -b - sqrt(max(b * b - up * up + 1., 0.));
    vec2 g = v.xz * t + cameraPosition.xz * ${((1 / Math.cos(DIP) - 1) / 2600).toExponential(4)};
    vec2 gx = dFdx(g), gy = dFdy(g);
    vec3 far = vec3(d.x, 0., d.z) / max(length(d.xz), 1e-4), air = skyBase(far, uEcl);
    vec3 rim = c + mix(vec3(.95,.62,.50), vec3(1.2,.72,.36), a * a) * (.30 * (1. - uEcl)) * exp(-max(over, 0.) * 1.3);
    if (over > .15) return mix(c, rim, uBelow);
    float foot = sqrt(length(gx) * length(gy));

    vec3 col = land(g, gx, gy, foot, d, vec3(0., 1., 0.), SUN_DIR, a, 1.);
    // its air: thicker toward the edge, where it is the sky's own colour
    float haze = 1. - exp(-pow(t / ${f(DIP * 1.02)}, 3.2) * 1.5);
    col = mix(mix(col, vec3(.42,.36,.60), .13), air * .92, haze * .74);
    col += vec3(.22,.16,.12) * smoothstep(-.35, 0., over);
    col = mix(col, col * vec3(.16,.12,.30) + air * .25, uEcl);
    return mix(c, mix(min(col, vec3(1.5)), rim, smoothstep(-.03, .03, over)), smoothstep(0., .35, uBelow));
  }
`;

/** What is painted. `uPart` is 0 for the ground (its colour, as a root, for the sake of the dark end) and 1 for the fields: how thick the weather is,
    where there is water, how far a spot is from the heart of the void in its land, and the cracks that smoulder in that. */
const paintMaterial = (noise: string, sun: THREE.Vector3) =>
  new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: { uPart: { value: 0 }, uTall: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */ `
      uniform float uPart, uTall;
      varying vec2 vUv;
      ${noise}
      ${GL_LANDS}
      const vec2 SUNWARD = vec2(${f(sun.x / Math.hypot(sun.x, sun.z))}, ${f(sun.z / Math.hypot(sun.x, sun.z))});
      /** Hills on hills, no finer than a dot of the picture. */
      float land(vec2 p, float foot){
        float s = 0., w = .5, k = 34.;
        for (int i = 0; i < 8; i++) { s += w * mix(vn(p * k + float(i) * 17.3), .5, smoothstep(.25, .9, k * foot)); k *= 2.1; w *= .60; }
        return s / 1.23;
      }
      /** Mountain chains, with sharp crests. */
      float chain(vec2 p, float foot){
        vec2 w = p * 42. + vec2(vn(p * 60.), vn(p * 60. + 9.)) * .35;
        float s = 0., k = .55, m = 1., carry = 1.;
        for (int i = 0; i < 6; i++) {
          float r = 1. - abs(vn(w * m + float(i) * 11.) - .5) * 2.;
          r = mix(r * r, .4, smoothstep(.25, .9, m * 42. * foot));
          s += r * k * carry;
          carry = clamp(r * 1.6, 0., 1.);
          m *= 2.15;
          k *= .52;
        }
        return s;
      }
      void main(){
        float turn = vUv.x * 6.283185, r = ${f(FROM)} * exp(vUv.y * ${f(Math.log(TO / FROM))}), foot = r * ${f(Math.log(TO / FROM))} / uTall;
        vec2 way = vec2(cos(turn), sin(turn)), g = way * r;
        float hill = land(g, foot), wob = hill - .5, e[4], within[4];
        for (int i = 0; i < 4; i++) {
          e[i] = length(g - LAND[i]) / WIDE[i];
          within[i] = smoothstep(1.02, .82, e[i] + wob * 1.1);
        }
        float side = smoothstep(.0215, .0085, r + wob * .012); // of the mountain
        float wet = smoothstep(.485, .470, hill + .10 * smoothstep(.02, .005, r)) * (1. - within[0]) * (1. - within[1]) * (1. - within[2]) * (1. - side);

        if (uPart > .5) {
          vec2 q = g * 1.35 + 4. + (vec2(vn(g * 70.), vn(g * 70. + 20.)) - .5) * .0055;
          float reach = 1., crack = 0.;
          for (int i = 0; i < 4; i++) {
            if (e[i] > 1.4) continue;
            // threads run out from the heart of it
            vec2 v = (g - LAND[i]) / WIDE[i], w = v + (vec2(vn(v * 2.3 + 7.), vn(v * 2.3 + 31.)) - .5) * .9;
            float o = length(w), thread = 1. - abs(vn(w / max(o, .05) * 2.6 + float(i) * 9. + o * .4) - .5) * 2., own = o - pow(thread, 5.) * .55 + (land(g * 2. + 9., foot) - .5) * .9;
            if (own < reach) {
              reach = own;
              crack = smoothstep(.035, .0, abs(vn(w * 3.3 + 5.) - .5)) * smoothstep(.45, .1, o);
            }
          }
          gl_FragColor = vec4(clamp((land(q, foot) - .5) * 1.6 + .5, 0., 1.), wet, clamp(reach, 0., 1.), crack);
          return;
        }

        float step1 = max(.00028, foot * 1.2), slope = land(g - SUNWARD * max(.0007, foot), foot) - hill;
        float peaks = chain(g, foot), lean = chain(g - SUNWARD * step1, foot) - peaks, tall = smoothstep(.40, .80, peaks) * smoothstep(.47, .56, hill);
        // the plains, their brooks and their mountains
        vec3 col = mix(vec3(.10,.23,.15), vec3(.36,.38,.17), smoothstep(.46, .62, land(g * 3.1 + 5., foot)));
        float brook = smoothstep(.05, .0, abs(vn(g * 95. + vec2(vn(g * 310.), vn(g * 280. + 4.)) * .7) - .5)) * (1. - tall);
        col = mix(col, vec3(.20,.34,.46), brook * .8 * smoothstep(.0012, .0004, foot));
        col = mix(col, mix(vec3(.27,.19,.20), vec3(.98,.88,.88), smoothstep(.78, .98, peaks)), tall);
        // the desert, with its oasis
        float dune = sin((g.x * .8 + g.y * .6) * 2600. + hill * 36.) * smoothstep(.0011, .0002, foot);
        col = mix(col, mix(vec3(.78,.46,.17), vec3(1.10,.76,.36), smoothstep(.35, .65, hill)) * (1. + dune * .10), within[0]);
        col = mix(col, vec3(.10,.36,.34), smoothstep(.10, .06, length(g - LAND[0] - vec2(-.006, .005)) / WIDE[0] + wob * .2));
        // the ice
        col = mix(col, mix(vec3(.60,.72,.86), vec3(1.05,1.04,1.02), smoothstep(.40, .58, hill)), within[1]);
        // the jungle, and its rivers
        float river = smoothstep(.030 + foot * 220., .012, abs(vn(g * 150. + 3.) - .5)) * smoothstep(.0012, .0004, foot);
        col = mix(col, mix(mix(vec3(.05,.17,.07), vec3(.16,.34,.10), smoothstep(.42, .60, hill)), vec3(.55,.50,.38), river * .7), within[2]);
        // the sea
        col = mix(col, vec3(.17,.26,.42), wet);
        // the mountain's own sides, in ridges, with lava down some of them. Round it by its direction and not by an angle, which would leave a seam
        vec2 twist = way + wob * .16;
        float rib = abs(vn(twist * 11. + r * 260.) - .5) * .9 + abs(vn(twist * 29. + r * 700.) - .5) * .7 + abs(vn(twist * 70. + r * 1900.) - .5) * .5;
        col = mix(col, mix(vec3(.09,.05,.075), vec3(.62,.38,.28), clamp(rib * 1.25, 0., 1.)) * (1. + slope * 3.), side);
        col *= 1. + (clamp(slope * 9., -.45, .6) - clamp(lean * 1.5, -.7, .5) * (.35 + tall) * (1. - within[0] * .8)) * (1. - wet) * smoothstep(.006, .016, r);
        float bend = vn(way * 7. + r * 420.) * .20 + vn(way * 23. + r * 1100.) * .06, stream = abs(vn(way * 9. + bend * 1.6 + 3.) - .5);
        // and its shadow, long at this hour
        float along = dot(g, -SUNWARD), across = abs(dot(g, vec2(SUNWARD.y, -SUNWARD.x)));
        col *= 1. - .42 * smoothstep(.0016, -.0016, across - .0125 * (1. - along / .075)) * smoothstep(0., .012, along);
        col += vec3(1.3,.36,.07) * smoothstep(.020, .004, stream) * smoothstep(.0200, .013, r) * smoothstep(.36, .46, vn(way * 2.6 + 4.));
        col *= mix(vec3(1.02,.92,.90), vec3(1.25,.98,.70), pow(max(dot(way, SUNWARD), 0.), 2.) * .6);
        // the storm: arms of cloud round an eye
        vec2 s = g - LAND[3];
        float sr = length(s) / WIDE[3], k = 2.6 * log(sr + .06), arm = land(mat2(cos(k), -sin(k), sin(k), cos(k)) * s * 1.9 + 2., foot);
        col = mix(col, mix(vec3(.075,.075,.13), vec3(.50,.45,.54), smoothstep(.36, .66, arm)) * (1. - smoothstep(.10, .055, sr) * .7), smoothstep(1.12, .72, sr + (arm - .5) * .9));
        gl_FragColor = vec4(sqrt(clamp(col / 1.44, 0., 1.)), 1.);
      }
    `,
  });

/** How many dots are painted at a time. A graphics chip that is given all of it at once holds up the page. */
const DOTS = 1 << 18,
  /** Seconds the void takes to let go of a land, and how long after you are home it begins. */
  LIFT = 7,
  WAIT = 2.6;

export class Planet {
  private readonly to: readonly THREE.WebGLRenderTarget[];
  private readonly work: Generator<void, void, void>;
  private readonly mat: THREE.ShaderMaterial;
  private readonly page: FullScreenQuad;
  private painted = false;
  private wanted = 0;
  /** Seconds until each land has been let go of, or 0 where there is nothing to see happen. */
  private readonly letting = [0, 0, 0, 0];

  /** `wide` is how many dots the ground is painted with, all the way round. */
  constructor(noise: string, sun: THREE.Vector3, wide: number) {
    this.mat = paintMaterial(noise, sun);
    this.page = new FullScreenQuad(this.mat);
    // the fields are soft and have their edges drawn into them later, so they need fewer
    this.to = [wide, wide / 2].map(w => {
      const to = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping });
      to.texture.anisotropy = 4;
      return to;
    });
    this.work = this.strips();
  }
  /** Has the shader built, side by side with the others. */
  compile(gl: THREE.WebGLRenderer) {
    const at = gl.getRenderTarget();
    gl.setRenderTarget(this.to[0]);
    gl.compile(new THREE.Mesh(new THREE.PlaneGeometry(), this.mat), new THREE.Camera());
    gl.setRenderTarget(at);
  }
  private gl!: THREE.WebGLRenderer;
  private *strips() {
    for (const [i, to] of this.to.entries()) {
      const { width, height } = to,
        many = Math.ceil((width * height) / DOTS),
        tall = Math.ceil(height / many);
      for (let k = 0; k < many; k++) {
        const { gl } = this,
          was = gl.getRenderTarget();
        this.mat.uniforms.uPart.value = i;
        this.mat.uniforms.uTall.value = height;
        to.scissor.set(0, k * tall, width, tall);
        to.scissorTest = true;
        to.texture.generateMipmaps = k === many - 1; // once, when all of it is there
        gl.setRenderTarget(to);
        this.page.render(gl);
        gl.setRenderTarget(was);
        gl.getContext().flush();
        yield;
      }
      to.scissorTest = false;
    }
    GROUND.value = this.to[0].texture;
    FIELD.value = this.to[1].texture;
    this.painted = true;
    this.dive(0);
    this.mat.dispose();
    this.page.dispose();
  }
  /** Paints the next piece. False once there is nothing left to paint. */
  paint(gl: THREE.WebGLRenderer) {
    if (this.painted) return false;
    this.gl = gl;
    return !this.work.next().done;
  }
  /** How far the clouds are open. */
  get open() {
    return BELOW.value;
  }
  /** Opens them that far. They stay shut until there is something to see through them. */
  part(k: number) {
    this.wanted = k;
    this.dive(0);
  }
  /** `deep` is how far the lens is under the clouds, 0 to 1. From down there they reach as far as they ever did: the canyon has its own edges. */
  dive(deep: number) {
    BELOW.value = this.painted ? this.wanted * (1 - deep) : 0;
  }
  /** Which lands the void still holds. The one that was won last is seen to be let go of. */
  hold(freed: (id: LevelId) => boolean, last: LevelId | null) {
    LAND.forEach((l, i) => {
      const id = l.id as LevelId,
        free = freed(id);
      this.letting[i] = free && id === last ? WAIT + LIFT : 0;
      STAIN.value.setComponent(i, free && !this.letting[i] ? 0 : 1);
    });
  }
  update(dt: number) {
    for (let i = 0; i < 4; i++) {
      if (!this.letting[i]) continue;
      this.letting[i] = Math.max(0, this.letting[i] - dt);
      STAIN.value.setComponent(i, smooth(0, 1, clamp(this.letting[i] / LIFT, 0, 1)));
    }
  }
  /** The clouds draw back from it, as a run turns into home. */
  dawn(): Turn {
    return { x: 0, z: 1e3, long: 5, go: k => this.part(smooth(0, 1, k)) };
  }
}
