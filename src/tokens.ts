/* SKYHENGE GUARDIANS / tokens.ts
   The things a world sends through its ring with its ground (seep.ts): palms, hanging rocks, icicles, roots, a storm cloud. Here is what each is made of and
   where it stands; overgrowth.ts plants them and lets them live and die. They are few and plain, because most of the time they are seen from far off. */
import * as THREE from 'three';
import { TAU, lerp, seeded } from './config';
import { PALM, datePalm, palmMaterials } from './flora';
import { FLASH } from './seep';
import { boulder } from './stones';
import { GL_NOISE, TIME } from './textures';
import { GeoBatch, M, cyl } from './world';

/** Where one stands: which of PORTALS, metres out and to the side, how big, how it is turned, and how high over the ground. */
export type Place = readonly [door: number, out: number, side: number, size: number, turn: number, up?: number];
export interface Token {
  /** Its shapes, each with what it is drawn with. */
  readonly parts: readonly (readonly [geo: THREE.BufferGeometry, mat: THREE.Material])[];
  readonly places: readonly Place[];
  /** It hangs on the ring, in the ring's own axes, and not on the ground. */
  readonly worn?: boolean;
  /** Small: left out when a ship is a long way off. */
  readonly small?: boolean;
  readonly shadow?: boolean;
  /** It is turned to the ring, whatever its place says. */
  readonly faces?: boolean;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  /** Where the ring's stones stand, in its own axes. */
  RING = 21;

/** Lets a material live or die by `aLife`, 1 or 0: dead it has no colour or light of its own left. `move` changes `transformed` and knows `life` and the time `t`,
    which is a little different for each. */
const living = (m: THREE.Material, key: string, move = '') => {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: TIME, uFlash: FLASH });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aLife; uniform float uTime; varying float vLife;\n${GL_NOISE}`)
      .replace('#include <begin_vertex>', `vec3 transformed = position; vLife = aLife;\n{ float life = aLife, t = uTime + instanceMatrix[3].x; ${move} }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLife;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(.62, .52, .74) * (.05 + dot(diffuseColor.rgb, vec3(.4, .45, .15))), diffuseColor.rgb, vLife);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vLife;');
  };
  m.customProgramCacheKey = () => `living-${key}`;
  return m;
};
const plain = (more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, ...more }),
  /** A crown on a stem: it sways, and dead it folds and hangs. `top` is where it grows from, and what is under `from` is the stem. */
  crown = (top: THREE.Vector3, from: number) => `if (position.y > ${from.toFixed(2)}) {
    vec3 top = vec3(${top.toArray().map(v => v.toFixed(2)).join(', ')}), r = position - top;
    float far = length(r.xz);
    r.y += far * (.05 * sin(t * 1.4 + r.x * .5) + .03 * sin(t * 3.1 + r.z)) * life;
    r.xz += far * .035 * sin(t * 1.1) * life;
    transformed = top + mix(vec3(r.x * .4, r.y * .3 - far * .9, r.z * .4), r, life);
  } else transformed.y *= .45 + .55 * life;`;

/** A rope through `way`, thinning out toward its end. */
const rope = (b: GeoBatch, way: readonly THREE.Vector3[], thick: number, tones: readonly number[], sides = 6) => {
  const curve = new THREE.CatmullRomCurve3([...way]),
    n = way.length * 4,
    { normals, binormals } = curve.computeFrenetFrames(n),
    rows = Array.from({ length: n + 1 }, (_, i) => {
      const at = curve.getPointAt(i / n),
        r = thick * (1 - 0.82 * (i / n) ** 1.4);
      return Array.from({ length: sides }, (_, j) => {
        const a = (j / sides) * TAU + i * 0.12;
        return at.clone().addScaledVector(normals[i], Math.cos(a) * r).addScaledVector(binormals[i], Math.sin(a) * r);
      });
    }),
    c = tones.map(t => new THREE.Color(t));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides,
        hue = c[(i + j * 2) % c.length];
      b.tri(rows[i][j], rows[i][k], rows[i + 1][k], hue);
      b.tri(rows[i][j], rows[i + 1][k], rows[i + 1][j], hue);
    }
  return curve;
};
/** A leaf with a fold down its middle, from `at` along `way`. */
const leaf = (b: GeoBatch, at: THREE.Vector3, way: THREE.Vector3, wide: number, tone: number, droop = 0.25) => {
  const side = V().crossVectors(way, V(0, 1, 0)).normalize().multiplyScalar(wide),
    long = way.length(),
    mid = at.clone().addScaledVector(way, 0.45).add(V(0, -droop * long * 0.15, 0)),
    end = at.clone().add(way).add(V(0, -droop * long, 0)),
    c = new THREE.Color(tone),
    l = mid.clone().add(side).add(V(0, wide * 0.35, 0)),
    r = mid.clone().sub(side).add(V(0, wide * 0.35, 0));
  b.tri(at, l, mid, c);
  b.tri(l, end, mid, c);
  c.multiplyScalar(0.8);
  b.tri(at, mid, r, c);
  b.tri(mid, end, r, c);
};

const palm = (): Token => {
  const [wood, leaves] = datePalm(seeded(77)),
    [bark, frond] = palmMaterials();
  return {
    parts: [
      [wood, living(bark, 'still')],
      [leaves, living(frond, 'palm', crown(PALM, 4.6))],
    ],
    places: [
      [1, 9.2, 18.4, 0.86, 0.4],
      [1, 18.6, 17.6, 0.74, 2.6],
      [1, 14.2, 20.4, 0.58, 4.4],
      [1, -12.6, 16.8, 0.7, 1.4],
    ],
    shadow: true,
  };
};

/** What hangs over the ground near the stars' ring: broken rock with gold in it, and ice. Without the ring's pull it lies where it fell. */
const HANG = `float up = 2.4 + 1.6 * sin(instanceMatrix[3].z * 1.7);
  float a = .5 * sin(t * .31) * life, c = cos(a), s = sin(a);
  transformed.xz = mat2(c, -s, s, c) * transformed.xz;
  transformed.y += life * (up + .35 * sin(t * .6)) - .25 * (1. - life);`,
  AFLOAT: readonly Place[] = [
    [2, 8, 18.2, 1.5, 0.4],
    [2, 15.5, 14.5, 0.9, 2.1],
    [2, 20.5, -11.8, 1.15, 3.9],
    [2, 11, -17.4, 1.7, 5.2],
    [2, 23.5, 5.6, 0.55, 1.2],
    [2, -9.5, 17, 1.3, 2.9],
    [2, -14.5, -14.2, 1.5, 0.9],
    [2, -21, 7.5, 0.8, 4.4],
  ];
const rocks = (): Token => {
  const b = new GeoBatch(seeded(5301)),
    vein = new GeoBatch(seeded(5302));
  b.crisp = 30;
  b.add(boulder(23, 9, 2, 0.04), M(0, 0, 0, 0.3, 0, 0.2, 1.1, 0.8, 0.95), 0x4a4560, { jitter: 0.12 });
  b.add(boulder(29, 7, 1, 0.04), M(1.35, 0.55, 0.3, 0, 1, 0, 0.34), 0x5d5878, { jitter: 0.12 });
  b.add(boulder(31, 7, 1, 0.04), M(-1.05, -0.5, -0.75, 0, 2, 0, 0.26), 0x3d3852, { jitter: 0.12 });
  vein.add(new THREE.TorusGeometry(1.02, 0.05, 4, 22), M(0, 0.02, 0, 1.25, 0.2, 0), 0xffffff);
  return {
    parts: [
      [b.build(), living(plain({ emissive: 0x0b0b26 }), 'hang', HANG)],
      [vein.build(), living(new THREE.MeshStandardMaterial({ color: 0xd9942c, metalness: 0.9, roughness: 0.35, emissive: 0xa85a10, emissiveIntensity: 0.7 }), 'hang', HANG)],
    ],
    places: AFLOAT.filter((_, i) => i % 3 !== 1),
    small: true,
    shadow: true,
  };
};
const shards = (): Token => {
  const b = new GeoBatch(seeded(5303));
  b.crisp = 10;
  b.add(new THREE.IcosahedronGeometry(1, 0), M(0, 0, 0, 0.2, 0, 0.5, 0.62, 1.25, 0.7), 0xbfe4ff, { jitter: 0.1 });
  b.add(new THREE.IcosahedronGeometry(1, 0), M(0.9, 0.5, 0.2, 1, 0, 0.5, 0.2, 0.42, 0.24), 0xe6f6ff, { jitter: 0.1 });
  b.add(new THREE.IcosahedronGeometry(1, 0), M(-0.7, -0.7, 0.5, 0.4, 0, 2.5, 0.16, 0.36, 0.2), 0xe6f6ff, { jitter: 0.1 });
  return {
    parts: [[b.build(), living(plain({ roughness: 0.18, emissive: 0x1b5a86, emissiveIntensity: 0.75 }), 'hang', HANG)]],
    places: [...AFLOAT.filter((_, i) => i % 3 === 1), [2, 17, -19, 0.7, 1.1], [2, 5.5, 20.4, 0.6, 3.3], [2, -5.5, -19.2, 0.75, 5.1]],
    small: true,
  };
};

/** Ice that has grown up out of the snow, and down from the ring, with snow lying along the top of that. */
const spikes = (): Token => {
  const b = new GeoBatch(seeded(5310)),
    q = seeded(5311);
  b.crisp = 20;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      far = i ? 0.35 + (i % 4) * 0.28 : 0,
      tall = (i ? 1.1 + q() * 1.3 : 3.6) * (1 - far * 0.2),
      lean = far * 0.42;
    b.add(cyl(0, 0.3 + tall * 0.07, tall, 5), M(Math.cos(a) * far, 0, Math.sin(a) * far, Math.sin(a) * lean, 0, -Math.cos(a) * lean).multiply(M(0, tall / 2 - 0.2)), i % 3 ? 0xbfe2f5 : 0xe4f5ff, { jitter: 0.06 });
  }
  return {
    parts: [[b.build(), living(plain({ roughness: 0.2, emissive: 0x1d6088, emissiveIntensity: 0.42 }), 'still')]],
    places: [
      [3, 3.2, 14.4, 1.15, 0.3],
      [3, -3.6, -14.2, 1.25, 1.9],
      [3, 4.2, -14.6, 0.85, 4],
      [3, 9.6, 8.7, 0.55, 2.2],
      [3, 10.4, -7.8, 0.7, 5.3],
      [3, -9.4, 8.6, 0.8, 3.1],
      [3, -10.6, -6.4, 0.5, 0.8],
    ],
    shadow: true,
  };
};
const icicles = (): Token => {
  const ice = new GeoBatch(seeded(5312)),
    snow = new GeoBatch(seeded(5313)),
    q = seeded(5314);
  ice.crisp = 20;
  // all along the underside of the arch, front and back, longest toward the crown
  for (let i = 0; i < 58; i++) {
    const a = lerp(0.12, Math.PI - 0.12, (i + q() * 0.8) / 58);
    if (a > 1.02 && a < 2.12) continue; // where the crown is missing
    const long = (0.7 + q() * 2.6) * (0.35 + 0.65 * Math.sin(a)),
      z = (i % 2 ? 1 : -1) * (0.9 + q() * 1.6);
    ice.add(cyl(0.15 + long * 0.04, 0, long, 5), M(Math.cos(a) * 18.75, Math.sin(a) * 18.75 - long / 2 + 0.25, z), i % 3 ? 0xc4e6f8 : 0xecf8ff, { jitter: 0.05 });
  }
  for (let i = 0; i < 30; i++) {
    const a = ((i + 0.5) / 30) * TAU;
    if (a > Math.PI || (i >= 5 && i <= 9) || Math.sin(a) < 0.24) continue;
    const s = Math.sin(a);
    snow.add(new THREE.IcosahedronGeometry(1, 2), M(Math.cos(a) * 23.4, Math.sin(a) * 23.4, 0, 0, 0, a - Math.PI / 2, 2.35, 0.5 + 0.6 * s, 2.7), 0xeaf4ff, { rough: 0.12 });
  }
  return {
    parts: [
      [ice.build(), living(plain({ roughness: 0.18, emissive: 0x2a78a4, emissiveIntensity: 0.5 }), 'still')],
      [snow.build(), living(plain({ roughness: 1, emissive: 0x1c2c44, emissiveIntensity: 0.6 }), 'still')],
    ],
    places: [[3, 0, 0, 1, 0]],
    worn: true,
  };
};

/** Roots that come out of the ring and go down into the ground, one up round each side of the stones, with leaves on them. */
const roots = (): Token => {
  const wood = new GeoBatch(seeded(5320)),
    green = new GeoBatch(seeded(5321)),
    q = seeded(5322),
    tones = [0x5a3d24, 0x6e4b2b, 0x4a3320, 0x59602a],
    greens = [0x4f8a24, 0x6fae2e, 0x3d7220, 0x8cc23c];
  wood.crisp = 60;
  for (const k of [-1, 1])
    for (let n = 0; n < 2; n++) {
      // round and round the stones, from the foot nearly to the break in the crown
      const way = Array.from({ length: 15 }, (_, i) => {
          const a = lerp(-0.62, n ? 0.72 : 0.98, i / 14),
            w = i * 0.95 + n * Math.PI,
            r = RING + Math.cos(w) * 3.9;
          return V(k * Math.cos(a) * r, Math.sin(a) * r, Math.sin(w) * 4.2);
        }),
        line = rope(wood, way, n ? 0.62 : 0.95, tones, 7);
      for (let i = 0; i < 46; i++) {
        const at = line.getPointAt(0.06 + 0.93 * (i / 46)),
          a = q() * TAU,
          long = 0.9 + q() * 1.5;
        leaf(green, at, V(Math.cos(a), 0.25 - q() * 0.7, Math.sin(a)).multiplyScalar(long), 0.3 + long * 0.13, greens[(q() * 4) | 0]);
      }
      // what hangs from it, clear of the way through
      for (let i = 0; i < 4; i++) {
        const top = line.getPointAt(0.5 + 0.14 * i),
          long = 2 + q() * 3.4;
        top.z = (i % 2 ? 1 : -1) * (3.1 + q());
        rope(wood, [top, top.clone().add(V(0.2, -long * 0.5, 0)), top.clone().add(V(0, -long, 0.2))], 0.1, [0x47641f], 3);
        for (let j = 0; j < 7; j++) leaf(green, top.clone().add(V(0, (-long * (j + 0.6)) / 7, 0)), V(j % 2 ? 0.7 : -0.7, -0.25, q() - 0.5), 0.26, greens[j % 4], 0.5);
      }
    }
  const LEAF = 'transformed.y -= (1. - life) * .5; transformed.xz += .07 * sin(t * 1.3 + position.yx * 1.7) * life;';
  return {
    parts: [
      [wood.build(), living(plain(), 'still')],
      [green.build(), living(plain({ side: THREE.DoubleSide, emissive: 0x18300a, emissiveIntensity: 0.6 }), 'vine', LEAF)],
    ],
    places: [[4, 0, 0, 1, 0]],
    worn: true,
    shadow: true,
  };
};
/** One that arches over the ground and goes back down into it. */
const arches = (): Token => {
  const b = new GeoBatch(seeded(5325)),
    tones = [0x5a3d24, 0x6e4b2b, 0x4a3320, 0x59602a];
  b.crisp = 60;
  rope(b, [V(-4.4, -1.4, 0), V(-3.2, 0.9, 0.3), V(-0.8, 2.1, -0.3), V(1.8, 1.1, 0.4), V(3.4, -0.1, 0.1), V(5.4, 0.35, -0.5), V(7.4, -0.9, -0.2)], 0.95, tones, 7);
  rope(b, [V(-2.2, 1.2, 0.2), V(-0.6, 0.5, 1.5), V(1.4, 0.3, 2.3), V(3.2, -0.8, 2.9)], 0.45, tones, 5);
  return {
    parts: [[b.build(), living(plain(), 'still')]],
    places: [
      [4, 6.4, 10.6, 0.8, 0.5],
      [4, 6.8, -10.4, 0.72, 2.5],
      [4, -6.6, 10, 0.8, 2.2],
      [4, -7, -9.6, 0.85, 5.6],
    ],
    shadow: true,
  };
};
/** Flowers as tall as a ship. Dead they fold up and hang. */
const FLOWER = V(0.35, 3.3, 0.2);
const flowers = (): Token => {
  const stem = new GeoBatch(seeded(5330)),
    b = new GeoBatch(seeded(5331)),
    tones = [0xff5f6e, 0xff8a5c];
  rope(stem, [V(0, -0.3, 0), V(-0.15, 1.2, 0.1), V(0.1, 2.4, 0), FLOWER], 0.17, [0x4f8a24, 0x6fae2e], 5);
  for (let i = 0; i < 4; i++) leaf(stem, V(0, 0.15 + i * 0.22, 0), V(Math.cos(i * 1.8), 0.55, Math.sin(i * 1.8)).multiplyScalar(1.5), 0.42, i % 2 ? 0x5b9a28 : 0x3d7220, 0.35);
  b.crisp = 70;
  for (const [ring, n] of [[0, 7], [1, 5]])
    for (let i = 0; i < n; i++) {
      const a = ((i + ring * 0.5) / n) * TAU;
      leaf(b, FLOWER.clone(), V(Math.cos(a), ring ? 0.75 : 0.3, Math.sin(a)).multiplyScalar(ring ? 1.15 : 1.9), ring ? 0.42 : 0.66, tones[ring], ring ? -0.1 : 0.12);
    }
  b.add(new THREE.IcosahedronGeometry(0.36, 1), M(FLOWER.x, FLOWER.y + 0.18, FLOWER.z, 0, 0, 0, 1, 0.7, 1), 0xffc23a);
  return {
    parts: [
      [stem.build(), living(plain({ side: THREE.DoubleSide }), 'still')],
      [b.build(), living(plain({ side: THREE.DoubleSide, emissive: 0x5a1a1c, emissiveIntensity: 0.6 }), 'flower', crown(FLOWER, 2.9))],
    ],
    places: [
      [4, 9.5, 8, 0.95, 0.3],
      [4, 11.4, 5.4, 0.62, 2],
      [4, 8.4, -7.7, 1.05, 4.1],
      [4, 11.6, -4.6, 0.55, 5.5],
      [4, 3.4, 13.8, 0.8, 1.2],
      [4, -9.6, 7, 0.9, 3.2],
      [4, -9, -8.4, 1, 0.9],
      [4, -11.8, -3.4, 0.6, 2.7],
    ],
    small: true,
    shadow: true,
  };
};

/** A storm that would fit on one island. It turns slowly, and is lit from inside when it strikes. Dead it stands still, thin and pale. */
const cloud = (): Token => {
  const b = new GeoBatch(seeded(5340)),
    q = seeded(5341);
  b.crisp = 180;
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      far = Math.sqrt(i / 13) * 9.2,
      r = 4.6 - far * 0.2 + q() * 0.9;
    b.add(new THREE.IcosahedronGeometry(1, 4), M(Math.cos(a) * far * 1.25, (q() - 0.4) * 1.5, Math.sin(a) * far * 0.8, 0, q() * 3, 0, r * 1.15, r * 0.62, r), 0xffffff, { jitter: 0 });
  }
  const m = new THREE.MeshStandardMaterial({ color: 0x57545c, roughness: 1, envMapIntensity: 0.5 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: TIME, uFlash: FLASH });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float aLife; uniform float uTime; varying float vLife; varying vec3 vIn, vOut;\n${GL_NOISE}`).replace(
      '#include <begin_vertex>',
      `vec3 transformed = position; vLife = aLife;
      vec2 on = vec2(uTime * .22, 0.) * aLife;
      transformed += normal * ((vn(position.xz * .55 + position.y * .5 + on) - .5) * 1.9 + (vn(position.xz * 1.5 - position.y * 1.2 - on) - .5) * .8);
      vIn = position; vOut = normalize(mat3(instanceMatrix) * normal);`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime, uFlash; varying float vLife; varying vec3 vIn, vOut;\n${GL_NOISE}`)
      .replace(
        '#include <color_fragment>',
        `vec3 out1 = normalize(vOut);
        float lump = fbm(vIn.xz * .42 + vIn.y * .6 + uTime * .05 * vLife), rim = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        // its edge is wisps
        if (rim < .06 + .42 * (1. - lump) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .30) discard;
        diffuseColor.rgb *= mix(.35, 1.25, smoothstep(.3, .7, lump)) * mix(.45, 1.1, smoothstep(-.7, .6, out1.y));
        diffuseColor.rgb = mix(vec3(.30, .26, .36) * (.4 + lump), diffuseColor.rgb, vLife);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `float heart = exp(-dot(vIn.xz - vec2(3. * sin(uTime * 1.3), 2.), vIn.xz - vec2(3. * sin(uTime * 1.3), 2.)) * .03);
        totalEmissiveRadiance += vec3(.018, .016, .02) + vec3(1.9, 1.35, .42) * uFlash * vLife * heart * smoothstep(.25, .75, lump) * 1.6;`,
      );
  };
  m.customProgramCacheKey = () => 'storm-cloud';
  return { parts: [[b.build(), m]], places: [[5, -3, 0, 0.86, 0, 31]] };
};
/** What it strikes: a bent iron rod with gold on it, on either side. */
const rods = (): Token => {
  const b = new GeoBatch(seeded(5345));
  b.add(cyl(0.13, 0.26, 6.4, 6), M(0, 2.9, 0, 0, 0, 0.05), 0x2b2d38);
  b.add(new THREE.OctahedronGeometry(0.5), M(-0.16, 6.35, 0, 0, 0, 0, 0.7, 1.5, 0.7), 0xd9942c);
  for (const y of [1.2, 3.4]) b.add(new THREE.TorusGeometry(0.42, 0.1, 4, 10), M(-0.05 * y + 0.12, y, 0, Math.PI / 2), 0xd9942c);
  return { parts: [[b.build(), living(plain({ roughness: 0.45, metalness: 0.5 }), 'still')]], places: ROD, shadow: true };
};
export const ROD: readonly Place[] = [
  [5, 9.6, 12, 1, 0.4],
  [5, 11, -10.6, 0.85, 2.2],
  [5, -10.4, -11, 1, 4],
];
/** The bolt itself: one crooked line with two that leave it, 1 high, standing on what it strikes. */
export const bolt = () => {
  const b = new GeoBatch(seeded(5346)),
    q = seeded(5347),
    c = new THREE.Color(1, 1, 1),
    run = (at: THREE.Vector3, steps: number, down: number, wide: number, side: number) => {
      const way = [at.clone()];
      for (let i = 1; i <= steps; i++) way.push(V(at.x + side * i + (i < steps || side ? (q() - 0.5) * 0.13 : -at.x), at.y - (down * i) / steps, (q() - 0.5) * 0.1 * +(i < steps)));
      for (let i = 0; i < steps; i++)
        for (const turn of [V(1), V(0, 0, 1)]) {
          const [p, o] = [way[i], way[i + 1]],
            w = turn.clone().multiplyScalar(wide);
          b.tri(p.clone().sub(w), o.clone().sub(w), o.clone().add(w), c);
          b.tri(p.clone().sub(w), o.clone().add(w), p.clone().add(w), c);
        }
      return way;
    };
  b.lit = false;
  const main = run(V(0.12, 1), 11, 1, 0.011, 0);
  run(main[3], 5, 0.34, 0.006, 0.05);
  run(main[6], 4, 0.24, 0.005, -0.055);
  return b.build();
};

/** Stone that grows toward its own likeness: one spire stands, and the same one hangs over it, point to point, with a spark held between. Dead, the
    upper one has come down on the lower. */
const twins = (): Token => {
  const b = new GeoBatch(seeded(5355)),
    q = seeded(5356);
  b.crisp = 25;
  for (let i = 0; i < 4; i++) {
    const r = i ? 0.42 + q() * 0.2 : 0.95,
      h = i ? 1.6 + q() * 1.5 : 5.2,
      a = i * 2.2,
      [x, z] = i ? [Math.cos(a) * 1.05, Math.sin(a) * 1.05] : [0, 0];
    // the lower and, turned over at the same place, the upper
    b.add(cyl(0.05, r, h, 5), M(x, h / 2 - 0.4, z, 0, a), i ? 0x3a2838 : 0x2c1d2c, { jitter: 0.06 });
    b.add(cyl(r, 0.05, h, 5), M(x, 10.6 - h / 2, z, 0, a), i ? 0x3a2838 : 0x2c1d2c, { jitter: 0.06 });
  }
  const spark = new GeoBatch(seeded(5357));
  spark.add(new THREE.OctahedronGeometry(0.34), M(0, 5.1, 0, 0, 0, 0, 0.7, 1.5, 0.7), 0xe07aff);
  return {
    parts: [
      [b.build(), living(plain({ roughness: 0.4, emissive: 0x2c0a38, emissiveIntensity: 0.55 }), 'twin', 'if (position.y > 5.1) transformed.y += life * (.35 + .3 * sin(t * .7)) - (1. - life) * 1.1;')],
      [spark.build(), living(plain({ emissive: 0xc62fff, emissiveIntensity: 3.2 }), 'spark', 'transformed = (position - vec3(0., 5.1, 0.)) * life * (1. + .25 * sin(t * 2.3)) + vec3(0., 5.1 + .16 * sin(t * .7), 0.);')],
    ],
    places: [
      [6, 9.6, 15.6, 1, 0.4],
      [6, 14.6, -12.4, 0.8, 2.1],
      [6, 18.4, 11.4, 0.62, 3.3],
      [6, -10.6, -16, 1.05, 1.2],
      [6, -15.4, 11.6, 0.8, 5],
    ],
    shadow: true,
  };
};
/** Slabs that the last world has lifted out of the ground. They hang tipped toward the ring, and dead they lie flat. */
const slabs = (): Token => {
  const b = new GeoBatch(seeded(5350)),
    q = seeded(5351);
  b.crisp = 25;
  for (let i = 0; i < 3; i++) {
    const g = cyl(1.5 - i * 0.42, 1.25 - i * 0.4, 0.42, 6);
    b.add(g, M(i ? (i - 1.5) * 2.2 : 0, i * 0.62, i ? 0.9 : 0, 0, q() * 3, 0, 1, 1, 0.72), [0x9a7f8c, 0xb394a2, 0xcbabb6][i], { rough: 0.28, jitter: 0.1 });
  }
  return {
    parts: [
      [
        b.build(),
        living(
          plain({ emissive: 0x300f36, emissiveIntensity: 0.8 }),
          'slab',
          `float tip = (.75 + .1 * sin(t * .5)) * life, c = cos(tip), s = sin(tip);
          transformed.y *= mix(.55, 1., life);
          transformed.yz = mat2(c, s, -s, c) * transformed.yz;
          transformed.y += life * (2.2 + 1.5 * sin(instanceMatrix[3].x * 1.3) + .3 * sin(t * .45));`,
        ),
      ],
    ],
    places: [
      [6, 13.8, 7.4, 1, 0],
      [6, 19, 4.6, 0.7, 0],
      [6, 12.4, -8, 1.1, 0],
      [6, 18.6, -6.8, 0.7, 0],
      [6, -12, 7, 1.1, 0],
      [6, -17, -8, 0.95, 0],
      [6, -11.6, -8.8, 1, 0],
    ],
    shadow: true,
    faces: true,
  };
};

export const tokens = (): readonly Token[] => [palm(), rocks(), shards(), spikes(), icicles(), roots(), arches(), flowers(), cloud(), rods(), twins(), slabs()];
