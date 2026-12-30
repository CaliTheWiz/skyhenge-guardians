/* SKYHENGE GUARDIANS / lava.ts
   The lava: plates of black crust, rucked up like cloth where they were pushed, drifting on what is molten. Cracks between them glow, wide
   and yellow where the lava runs open and thin and red where it has nearly set. The plates are painted once, while the game
   loads; the shader only looks them up, at two sizes that drift apart. It is thick stuff and moves like it: a hand's width a second out on the lakes. */
import * as THREE from 'three';
import { crust } from './grain';
import { GL_NOISE, TIME } from './textures';

export const CRUST = { get value() { return crust(); } };
/** The lava at a place seen from above. `loose` is how far the crust is broken up: 0 as it lies, 1 all of it molten, and below 0 it closes
    over. Mostly dark: with lakes of it on screen, more light than this drowns the ships in glare. */
export const GL_LAVA = /* glsl */ `
  uniform sampler2D uCrust;
  vec3 lavaAt(vec2 w, float loose, float ecl){
    float t = uTime, broad = vn(w * .0105 + vec2(t * .004, -t * .003)) * .62 + vn(w * .031 - t * .005) * .38;
    vec2 bend = vec2(vn(w * .024 + t * .011), vn(w * .024 + 9. - t * .009)) * 11., run = vec2(.12, -.19) * t;
    vec4 a = texture2D(uCrust, (w + run + bend) / 74.), b = texture2D(uCrust, (w.yx - run * .8 + bend.yx * 1.3) / 27. + .4);
    float open = smoothstep(.50, .84, broad + loose), gap = mix(.042, .44, open * open), rim = a.r + (b.b - .5) * .10;
    float heat = smoothstep(gap * 1.7, gap * .2, rim);
    heat = max(heat, smoothstep(mix(.05, .26, open), 0., b.r) * (.22 + .6 * open) * smoothstep(-.35, .0, loose));
    // the skin on the crust: ropes of it, catching the light of what is beside them
    float rope = a.g * .65 + b.g * .35, near = smoothstep(gap * 5. + .12, gap, rim);
    vec3 skin = vec3(.052, .034, .038) * (.35 + 1.9 * rope * rope) + vec3(.42, .05, .008) * near * (.25 + 1.1 * rope * rope);
    heat = clamp(heat - (b.g - .5) * .34 * heat - (a.b - .5) * .3 * open, 0., 1.);
    vec3 hot = mix(vec3(.75, .07, .008), vec3(1.62, .46, .03), smoothstep(.12, .55, heat));
    hot = mix(hot, vec3(2.25, 1.25, .11), smoothstep(.66, 1., heat));
    hot *= mix(vec3(1.), vec3(1.05, .74, 1.6), ecl); // redder under the eclipse, but never pink: that says shoot here
    return mix(skin, hot, smoothstep(.03, .3, heat));
  }
`;
/** Holes in it, at home: x, z and how wide. None are open while the width is nothing. */
export const HOLES = { value: [new THREE.Vector3(), new THREE.Vector3()] };
/** How far out the ragged edge of a hole is in a direction, as a share of its width. The shader below has the same. */
export const rim = (a: number, x: number, z: number) => 0.9 + 0.06 * Math.sin(3 * a + x) + 0.045 * Math.sin(5 * a + z) + 0.028 * Math.sin(11 * a);
/** Molten rivers. What the Dragon does to them is drawn over this, in surge.ts, out of the same lava. */
export const lavaMaterial = () => {
  const m = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `
      varying vec2 vW;
      #include <fog_pars_vertex>
      void main(){
        vec4 w=modelMatrix*vec4(position,1.);
        vW=w.xz;
        vec4 mvPosition=viewMatrix*w;
        gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vW;
      ${GL_NOISE}
      #include <fog_pars_fragment>
      ${GL_LAVA}
      uniform vec3 uHole[2];
      void main(){
        for (int i = 0; i < 2; i++) {
          vec2 q = vW - uHole[i].xy;
          float r = length(q);
          if (r < uHole[i].z * 1.05) {
            float a = atan(q.y, q.x);
            if (r < uHole[i].z * (.9 + .06 * sin(3. * a + uHole[i].x) + .045 * sin(5. * a + uHole[i].y) + .028 * sin(11. * a))) discard;
          }
        }
        gl_FragColor=vec4(lavaAt(vW,0.,fogColor.r), 1.);
      #include <fog_fragment>
      }
    `,
  });
  m.uniforms.uTime = TIME;
  m.uniforms.uCrust = CRUST;
  m.uniforms.uHole = HOLES;
  return m;
};
