/* SKYHENGE GUARDIANS / leafwork.ts
   Wings of beaten leaf on a frame of ribs, for the Halo's skin (moth.ts) and what it grows into (mothcourt.ts).
   A wing is drawn flat first: `x` out from its hub, `z` back and `y` up from its face. Every rib starts at the hub, as in a fan, and the
   leaf is stretched from rib to rib. The shader bends the flat wing for each picture, skin, ribs and studs all by the same rule, so a stroke runs
   out along it, it arches, and it folds back rib over rib. Nothing of it is worked out in code again, however fine it is.
   The leaf is painted: old green metal gone to gold and ember, with veins that stand up, holes worn through and burnt edges. */
import * as THREE from 'three';
import { TAU, clamp, lerp, seeded } from './config';
import { painted } from './cloth';
import { TIME } from './textures';
import type { GeoBatch } from './world';

type P2 = readonly [x: number, z: number];
/** One rib, from the hub at 0, 0: two points that bend it, and its tip. */
export type Rib = readonly [a: P2, b: P2, tip: P2];
export interface Plan {
  readonly ribs: readonly Rib[];
  /** Worn through, or whole again with its holes set in gold. */
  readonly worn: boolean;
  /** Where the embers sit: rib by rib from the front, along it, and how large. */
  readonly embers: readonly (readonly [f: number, s: number, long: number, wide: number, turn: number])[];
  readonly seed: number;
  /** How deep its back edge is torn, and how far the leaf falls back between two ribs. */
  readonly torn: number;
}

const bez = ([a, b, t]: Rib, s: number): [number, number] => {
  const q = 1 - s,
    u = 3 * q * q * s,
    v = 3 * q * s * s,
    w = s * s * s;
  return [a[0] * u + b[0] * v + t[0] * w, a[1] * u + b[1] * v + t[1] * w];
};
/** A point of a wing: `s` from the hub out, `f` from the front rib to the last. */
export const spot = (p: Plan, s: number, f: number): [number, number] => {
  const q = clamp(f, 0, 1) * (p.ribs.length - 1),
    i = Math.min(p.ribs.length - 2, Math.floor(q)),
    a = bez(p.ribs[i], s),
    b = bez(p.ribs[i + 1], s);
  return [lerp(a[0], b[0], q - i), lerp(a[1], b[1], q - i)];
};
/** How far out the leaf goes between two ribs. */
const hem = (p: Plan, f: number) => {
  const q = f * (p.ribs.length - 1);
  return 1 - p.torn * 0.62 * Math.sin((q - Math.floor(q)) * Math.PI) ** 0.8;
};

/* ---------- the picture ---------- */
const frameOf = (p: Plan) => {
  let x1 = 0,
    z0 = 0,
    z1 = 0;
  for (let i = 0; i <= 40; i++)
    for (const r of p.ribs) {
      const [x, z] = bez(r, i / 40);
      x1 = Math.max(x1, x);
      z0 = Math.min(z0, z);
      z1 = Math.max(z1, z);
    }
  return { x: -0.15, z: z0 - 0.15, w: x1 + 0.3, d: z1 - z0 + 0.3 };
};
/** What is painted: its colours; or how high it stands (red), its embers (green) and its veins (blue). */
type Coat = 'hue' | 'form';

/** The picture that is seen is the sharp one: how high it stands and what is lit can be half as fine, and so can a small leaf. */
const sizeOf = (p: Plan, coat: Coat) => (p.ribs.length > 3 ? 1024 : 512) / (coat === 'hue' ? 1 : 2);
const paint = (p: Plan, coat: Coat) => {
  const SIZE = sizeOf(p, coat),
    box = frameOf(p),
    n = p.ribs.length - 1;
  return painted(SIZE, SIZE, c => {
    const r = seeded(p.seed),
      hue = coat === 'hue',
      px = box.w / 1024;
    c.setTransform(SIZE / box.w, 0, 0, SIZE / box.d, (-box.x * SIZE) / box.w, (-box.z * SIZE) / box.d);
    c.lineCap = c.lineJoin = 'round';
    const line = (pts: readonly (readonly [number, number])[], wide: number, style: string, close = false) => {
        c.strokeStyle = style;
        c.lineWidth = wide;
        c.beginPath();
        for (const [x, z] of pts) c.lineTo(x, z);
        if (close) c.closePath();
        c.stroke();
      },
      // a line that is not quite straight, as anything that grew
      shaky = (a: P2, b: P2, amp: number, k = 7) => Array.from({ length: k + 1 }, (_, i) => [lerp(a[0], b[0], i / k) + (i % k ? (r() - 0.5) * amp : 0), lerp(a[1], b[1], i / k) + (i % k ? (r() - 0.5) * amp : 0)] as const);
    c.fillStyle = hue ? '#8b9440' : 'rgb(96,0,0)';
    c.fillRect(box.x, box.z, box.w, box.d);
    if (!hue) c.globalCompositeOperation = 'lighter';
    // every panel by itself: deep green by the hub, olive, then straw and rust towards the hem; darker along its ribs
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 26; j++)
        for (let e = 0; e < 8; e++) {
          const s = j / 26,
            v = e / 8,
            f = (i + v) / n,
            mid = Math.sin((v + 0.06) * Math.PI),
            age = clamp(s * 1.25 - 0.28 + (r() - 0.5) * 0.16 + (1 - f) * 0.12, 0, 1),
            col = new THREE.Color(0x4d8a38).lerp(new THREE.Color(0xb4c552), clamp(age * 2, 0, 1)).lerp(new THREE.Color(0xf2c865), clamp(age * 2 - 1, 0, 1)).multiplyScalar(0.72 + 0.5 * mid); // prettier-ignore
          c.fillStyle = hue ? `#${col.getHexString()}` : `rgb(${Math.round(46 * mid)},0,0)`;
          c.beginPath();
          for (const [a, b] of [[s, f], [s + 0.05, f], [s + 0.05, f + 0.16 / n], [s, f + 0.16 / n]] as const) c.lineTo(...spot(p, Math.min(1, a), Math.min(1, b))); // prettier-ignore
          c.fill();
        }
    // what the years left on it
    for (let i = 0; i < 1500; i++) {
      const x = box.x + r() * box.w,
        z = box.z + r() * box.d,
        q = r();
      c.fillStyle = hue ? (q < 0.45 ? `rgba(244,226,150,${0.05 + r() * 0.13})` : q < 0.8 ? `rgba(40,44,16,${0.06 + r() * 0.16})` : `rgba(168,74,24,${0.06 + r() * 0.16})`) : `rgb(${Math.round(r() * 14)},0,0)`;
      c.beginPath();
      c.ellipse(x, z, 0.02 + r() * 0.09, 0.01 + r() * 0.03, r() * 3, 0, TAU);
      c.fill();
    }
    // the embers
    for (const [f, s, long, wide, turn] of p.embers) {
      const [x, z] = spot(p, s, f);
      c.save();
      c.translate(x, z);
      c.rotate(turn);
      c.scale(long, wide);
      const g = c.createRadialGradient(0.3, 0, 0.05, 0, 0, 1);
      if (hue) {
        g.addColorStop(0, '#a5240c');
        g.addColorStop(0.45, '#e0521a');
        g.addColorStop(0.78, '#f0a03a');
        g.addColorStop(0.95, '#f3d27c');
        g.addColorStop(1, 'rgba(40,20,8,.9)');
      } else {
        g.addColorStop(0, 'rgb(20,230,0)');
        g.addColorStop(0.5, 'rgb(20,190,0)');
        g.addColorStop(0.92, 'rgb(30,60,0)');
        g.addColorStop(1, 'rgb(0,0,0)');
      }
      c.fillStyle = g;
      c.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * TAU;
        c.lineTo(Math.cos(a) * (1 + 0.07 * Math.sin(a * 5 + f * 9)), Math.sin(a) * (1 + 0.09 * Math.sin(a * 3 + s * 7)));
      }
      c.closePath();
      c.fill();
      c.restore();
    }
    // side veins, leaning outward from both ribs to meet in the middle, and the cracks between them
    const dark = hue ? 'rgba(58,48,14,.6)' : 'rgb(70,0,70)',
      light = hue ? 'rgba(255,240,180,.7)' : 'rgb(50,0,120)';
    for (let i = 0; i < n; i++)
      for (let j = 1; j < 10; j++) {
        const s = j / 10 + (r() - 0.5) * 0.04,
          m = spot(p, Math.min(0.99, s + 0.12), (i + 0.5 + (r() - 0.5) * 0.14) / n);
        for (const e of [0, 1]) {
          const pts = shaky(spot(p, s, (i + e) / n), m, 0.05);
          line(pts, 6.5 * px, dark);
          line(pts.map(([x, z]) => [x, z - 3.6 * px] as const), 2.6 * px, light);
          if (r() < 0.55) line(shaky(pts[2 + ((r() * 4) | 0)], spot(p, clamp(s + (r() - 0.3) * 0.12, 0, 0.98), (i + r()) / n), 0.09, 5), 1.8 * px, hue ? 'rgba(70,30,10,.7)' : 'rgb(30,0,30)');
        }
      }
    for (let i = 0; i <= n; i++) {
      const pts = Array.from({ length: 31 }, (_, j) => bez(p.ribs[i], j / 30));
      line(pts, 17 * px, hue ? 'rgba(40,26,8,.4)' : 'rgb(60,0,20)');
      line(pts, 6 * px, hue ? '#2a190b' : 'rgb(60,0,160)');
    }
    // holes, and the line its back edge is torn along
    const blob = (x: number, z: number, R: number, k: number) => {
        const w = Array.from({ length: 11 }, () => 0.72 + r() * 0.5),
          a0 = r() * 3,
          long = 1.15 + r() * 0.5;
        return Array.from({ length: 33 }, (_, i) => {
          const q = (i / 33) * 11,
            a = (i / 33) * TAU,
            o = R * k * lerp(w[q | 0], w[((q | 0) + 1) % 11], q % 1);
          return [x + Math.cos(a + a0) * o * long, z + Math.sin(a + a0) * o] as const;
        });
      },
      holes: (readonly (readonly [number, number])[])[] = [],
      many = Math.round(n * 1.8);
    for (let i = 0; p.worn && i < many; i++) {
      const [x, z] = spot(p, 0.5 + r() * 0.4, (1 + (i % (n - 1)) + 0.3 + r() * 0.4) / n);
      holes.push(blob(x, z, 0.06 + r() ** 2 * 0.2, 1));
    }
    // made whole, it has windows instead: one long one in every panel, pointed at both ends
    for (let i = 0; !p.worn && i < n; i++)
      holes.push(
        Array.from({ length: 29 }, (_, q) => {
          const a = (q / 28) * TAU,
            t = (1 - Math.cos(a)) / 2;
          return spot(p, lerp(0.5, 0.8, t) + 0.02 * Math.sin(i * 2), (i + 0.5 + 0.25 * Math.sign(Math.sin(a)) * Math.sin(t * Math.PI) ** 0.9 * (1 - 0.3 * t)) / n);
        }),
      );
    const edge: [number, number][] = [],
      teeth = n * 9;
    for (let i = 0; i <= teeth; i++) {
      const f = i / teeth,
        at = hem(p, f),
        bite = i % 9 && p.worn ? (i % 2 ? 0 : 0.02 + r() * 0.045) + (r() < 0.14 ? 0.07 : 0) : 0;
      edge.push(spot(p, at - bite, f));
    }
    const fill = (pts: readonly (readonly [number, number])[]) => {
      c.beginPath();
      for (const [x, z] of pts) c.lineTo(x, z);
      c.closePath();
      c.fill();
    };
    if (p.worn) {
      for (const [wide, a] of [[30, 0.16], [18, 0.3], [9, 0.9]] as const)
        for (const h of [...holes, edge]) line(h, wide * px, hue ? `rgba(26,14,6,${a})` : 'rgb(8,0,0)', h !== edge); // prettier-ignore
      if (!hue) for (const h of [...holes, edge]) line(h, 10 * px, 'rgb(0,110,0)', h !== edge);
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = '#000';
      holes.forEach(fill);
    } else
      for (const h of [...holes, edge]) {
        // a rim of gold round every window, and gold run all along the hem
        const shut = h !== edge;
        line(h, (shut ? 15 : 26) * px, hue ? '#4a2c0c' : 'rgb(60,0,0)', shut);
        line(h, (shut ? 9 : 17) * px, hue ? '#f0c04c' : 'rgb(90,0,60)', shut);
        if (!shut) continue;
        c.globalCompositeOperation = 'destination-out';
        c.fillStyle = '#000';
        fill(h);
        c.globalCompositeOperation = hue ? 'source-over' : 'lighter';
      }
    c.globalCompositeOperation = 'destination-in';
    c.fillStyle = '#000';
    fill([...Array.from({ length: 31 }, (_, j) => bez(p.ribs[0], j / 30)), ...edge, ...Array.from({ length: 31 }, (_, j) => bez(p.ribs[n], 1 - j / 30))]);
  });
};

/* ---------- how it bends ---------- */
/** What moves one pair of wings. Both sides share it, and everything that is fixed to them. */
export interface Sway {
  uBeat: { value: number };
  /** How hard it beats, how high it is held, how far it is folded back and how it leans. */
  uAmp: { value: number };
  uRest: { value: number };
  uFold: { value: number };
  uLean: { value: number };
  /** How much fire runs in its veins. */
  uLit: { value: number };
  uHub: { value: THREE.Vector3 };
  /** How steeply its front edge is held up, and how much it arches. */
  uTilt: { value: number };
  uArch: { value: number };
  /** How much of that tilt its root has, and how it streams: in waves up and down, and off to one side. */
  uFlow: { value: THREE.Vector3 };
}
export const swayOf = (hub: THREE.Vector3, tilt: number, arch: number): Sway => ({ uBeat: { value: 0 }, uAmp: { value: 0.2 }, uRest: { value: 0.4 }, uFold: { value: 0 }, uLean: { value: 0 }, uLit: { value: 0 }, uHub: { value: hub }, uTilt: { value: tilt }, uArch: { value: arch }, uFlow: { value: new THREE.Vector3(0.12, 0, 0) } }); // prettier-ignore

const BEND = `
  uniform float uBeat,uAmp,uRest,uFold,uLean,uTilt,uArch,uSide; uniform vec3 uHub,uFlow; attribute vec3 flat3,flatN; varying float vOut;
  vec3 bend(vec3 q){
    float r=length(q.xz)+1e-4,a=atan(q.z,q.x); a=mix(a,1.42-(1.42-a)*.42,uFold);
    vec2 e=vec2(cos(a),sin(a))*r; float w=uBeat-r*.3,x=e.x;
    float up=uRest+uAmp*(.46*sin(w)+.07*sin(w*2.+.6))-uSide*uLean*.22,arch=uArch*(1.-uFold*.5)-uAmp*.026*cos(w);
    float y=x*sin(up)-arch*x*x-e.y*uTilt*min(1.,max(0.,x)*.55+uFlow.x)+uFlow.y*e.y*sin(uBeat*.9-e.y*.62);
    return vec3(x*cos(up)*(1.-.35*arch*arch*x*x)+uSide*uFlow.z*e.y*e.y,y+q.y*(1.+uFold*1.2),e.y*(1.-uTilt*.22));
  }`;
/** The same rule for one point in code, for what has to hang on a wing. */
export const bend = (u: Sway, side: number, x: number, y: number, z: number, o: THREE.Vector3) => {
  const fold = u.uFold.value,
    r = Math.hypot(x, z) + 1e-4,
    a0 = Math.atan2(z, x),
    a = lerp(a0, 1.42 - (1.42 - a0) * 0.42, fold),
    X = Math.cos(a) * r,
    Z = Math.sin(a) * r,
    w = u.uBeat.value - r * 0.3,
    amp = u.uAmp.value,
    up = u.uRest.value + amp * (0.46 * Math.sin(w) + 0.07 * Math.sin(w * 2 + 0.6)) - side * u.uLean.value * 0.22,
    arch = u.uArch.value * (1 - fold * 0.5) - amp * 0.026 * Math.cos(w),
    { x: root, y: wave, z: off } = u.uFlow.value,
    Y = X * Math.sin(up) - arch * X * X - Z * u.uTilt.value * Math.min(1, Math.max(0, X) * 0.55 + root) + wave * Z * Math.sin(u.uBeat.value * 0.9 - Z * 0.62),
    h = u.uHub.value;
  return o.set(side * (h.x + X * Math.cos(up) * (1 - 0.35 * arch * arch * X * X) + side * off * Z * Z), h.y + Y + y * (1 + fold * 1.2), h.z + Z * (1 - u.uTilt.value * 0.22));
};

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const bent = (s: Shader, u: Sway, side: number) => {
  Object.assign(s.uniforms, u, { uSide: { value: side }, uTime: TIME });
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n${BEND}`)
    .replace(
      '#include <beginnormal_vertex>',
      `vec3 b0=bend(flat3),bx=(bend(flat3+vec3(.05,0.,0.))-b0)*20.,bz=(bend(flat3+vec3(0.,0.,.05))-b0)*20.,by=normalize(cross(bz,bx));
       vec3 objectNormal=normalize(bx*flatN.x+by*flatN.y+bz*flatN.z); objectNormal.x*=uSide; vOut=length(flat3.xz);`,
    )
    .replace('#include <begin_vertex>', 'vec3 transformed=b0+uHub; transformed.x*=uSide;');
};
const shadowOf = (u: Sway, side: number, map: THREE.Texture | null) => {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide, map, alphaTest: map ? 0.5 : 0 });
  m.onBeforeCompile = s => {
    bent(s, u, side);
    s.vertexShader = s.vertexShader.replace('vec3 transformed=b0+uHub; transformed.x*=uSide;', 'vec3 transformed=bend(flat3)+uHub; transformed.x*=uSide;'); // prettier-ignore
  };
  return m;
};
/** Turns flat work into a mesh that bends, standing as it would at rest until it is first drawn. */
const mount = (g: THREE.BufferGeometry, mat: THREE.Material, u: Sway, side: number, map: THREE.Texture | null = null) => {
  const p = g.attributes.position,
    o = new THREE.Vector3(),
    at = new Float32Array(p.count * 3);
  g.setAttribute('flat3', new THREE.BufferAttribute(new Float32Array(p.array), 3));
  g.setAttribute('flatN', g.attributes.normal.clone());
  for (let i = 0; i < p.count; i++) bend(u, side, p.getX(i), p.getY(i), p.getZ(i), o).toArray(at, i * 3);
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  if (side < 0) {
    // the other side is its mirror image, so its corners go round the other way
    const q = g.index ? Array.from(g.index.array) : Array.from({ length: p.count }, (_, i) => i);
    for (let i = 0; i < q.length; i += 3) [q[i], q[i + 1]] = [q[i + 1], q[i]];
    g.setIndex(q);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; // where it is, only the shader knows
  m.castShadow = true;
  m.customDepthMaterial = shadowOf(u, side, map);
  return m;
};

const pictures = new Map<Plan, { map: THREE.Texture; form: THREE.Texture }>();
/** The leaf of one wing. */
export function leaf(p: Plan, u: Sway, side: number) {
  let t = pictures.get(p);
  if (!t) {
    t = { map: paint(p, 'hue'), form: paint(p, 'form') };
    t.form.colorSpace = THREE.NoColorSpace;
    pictures.set(p, t);
  }
  const n = p.ribs.length - 1,
    A = 16,
    B = n * 4,
    box = frameOf(p),
    pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  for (let j = 0; j <= B; j++)
    for (let i = 0; i <= A; i++) {
      const s = (i / A) ** 0.85,
        f = j / B,
        [x, z] = spot(p, s, f);
      // it bellies up between two ribs
      pos.push(x, 0.16 * Math.sin(((j % 4) / 4) * Math.PI) * Math.sin(Math.min(1, s * 1.1) * Math.PI * 0.72), z);
      uv.push((x - box.x) / box.w, 1 - (z - box.z) / box.d);
      if (i < A && j < B) {
        const q = j * (A + 1) + i;
        idx.push(q, q + A + 1, q + 1, q + 1, q + A + 1, q + A + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.form, bumpScale: 5, side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.5, metalness: 0.12, envMapIntensity: 1 });
  m.onBeforeCompile = s => {
    bent(s, u, side);
    // on fire, the leaf itself goes dark, and the light is in its veins
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime,uLit; varying float vOut;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=mix(vec3(1.),vec3(.34,.27,.24),uLit);').replace(
      '#include <emissivemap_fragment>',
      `vec2 em=texture2D(bumpMap,vBumpMapUv).gb; float run=pow(.5+.5*sin(vOut*1.5-uTime*2.6),3.);
      totalEmissiveRadiance+=vec3(1.,.27,.05)*em.x*em.x*(.55+.25*sin(uTime*1.7+vOut*2.)+uLit*(.5+run))+mix(vec3(1.,.36,.06),vec3(1.,.8,.35),run)*em.y*uLit*(.5+1.9*run);`,
    ).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse+=diffuseColor.rgb*diffuseColor.rgb*directionalLights[0].color*(max(0.,-dot(geometryNormal,directionalLights[0].direction))*.5+.06);
      #endif`,
    );
  };
  return mount(g, m, u, side, t.map);
}

const METAL = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.5, envMapIntensity: 0.9 });
/** The frame of a wing, or anything else fixed to one: built flat in `b`, in its own colours. */
export function frame(b: GeoBatch, u: Sway, side: number) {
  const m = METAL.clone();
  m.onBeforeCompile = s => bent(s, u, side);
  return mount(b.build(), m, u, side);
}

const _v = new THREE.Vector3(),
  _c = new THREE.Color();
/** A bar along a rib, thick at the hub and fine at the tip, five-sided with an edge along its top. */
export function spar(b: GeoBatch, p: Plan, f: number, r0: number, r1: number, hex: number, edge: number, to = 1, from = 0) {
  const K = 14,
    N = 5,
    ring = (s: number) => {
      const [x, z] = spot(p, s, f),
        [x2, z2] = spot(p, Math.min(1, s + 0.01), f),
        [x1, z1] = spot(p, Math.max(0, s - 0.01), f),
        l = Math.hypot(x2 - x1, z2 - z1) || 1,
        nx = -(z2 - z1) / l,
        nz = (x2 - x1) / l,
        R = lerp(r0, r1, s);
      return Array.from({ length: N }, (_, i) => {
        const a = (i / N) * TAU + Math.PI / 2;
        return new THREE.Vector3(x + nx * Math.cos(a) * R, 0.02 + Math.sin(a) * R * 1.25, z + nz * Math.cos(a) * R);
      });
    };
  let was = ring(from);
  for (let j = 1; j <= K; j++) {
    const now = ring(lerp(from, to, j / K));
    for (let i = 0; i < N; i++) {
      const e = (i + 1) % N;
      _c.setHex(i === 0 || i === N - 1 ? edge : hex).multiplyScalar(0.9 + 0.2 * ((j * 7 + i * 3) % 5) / 5);
      b.tri(was[i], now[i], was[e], _c);
      b.tri(was[e], now[i], now[e], _c);
    }
    was = now;
  }
}
/** A place on a rib, turned so that +z runs out along it and +y is up. */
export const onRib = (p: Plan, s: number, f: number, up = 0.02, turn = 0) => {
  const [x, z] = spot(p, s, f),
    [a, c] = spot(p, Math.min(1, s + 0.01), f),
    [d, e] = spot(p, Math.max(0, s - 0.01), f);
  return new THREE.Matrix4().makeRotationY(Math.atan2(a - d, c - e) + turn).setPosition(_v.set(x, up, z));
};
