/* SKYHENGE GUARDIANS / mothcourt.ts
   What Moonwing, the Halo's skin, wears as it is upgraded (fittings.ts): the moth grown to its greatest, a queen of its kind.
     first   plumes: long ribbons that grow from the edges of its wings and stream behind them
     second  a great ruff, and a crown of gold horns that holds a moon
     third   a veil: the dust of its wings hangs in the air behind them, in curtains of light
   and with them the moon in all its phases stands in an arc behind it, and the eyes and veins of its wings are lit.
   Everything follows the wings as they really are in each picture, a little late, so nothing looks nailed on. */
import * as THREE from 'three';
import { TAU, damp, lerp, seeded } from './config';
import { Cloth, painted, sailcloth } from './cloth';
import { FUR, fur } from './moth';
import { TIME } from './textures';
import { GeoBatch, M } from './world';
import { along, blade, rod, sides } from './yard';
import type { Build, Suit } from './fittings';
import type { Hull } from './types';

const WHITE = 0xffffff,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** The sheet a wing is made of, and a point on it: `s` from the root to the tip, `t` from the front edge to the back one. */
const sheet = (o: THREE.Object3D | undefined) => {
  const g = (o as THREE.Mesh<THREE.PlaneGeometry> | undefined)?.geometry;
  if (!g) return null;
  const p = g.attributes.position as THREE.BufferAttribute,
    { widthSegments: a, heightSegments: b } = g.parameters;
  return (s: number, t: number, to: THREE.Vector3) => to.fromBufferAttribute(p, Math.round(t * b) * (a + 1) + Math.round(s * a));
};
const wingsOf = (h: Hull, name: 'wings' | 'fores') => (h.joints?.[name] ?? []).map(sheet);

/* ---------- first: the plumes ---------- */
const plumage = () =>
  painted(64, 512, c => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#9fe3b4');
    g.addColorStop(0.35, '#d9f5c8');
    g.addColorStop(0.62, '#f2b9b0');
    g.addColorStop(0.8, '#a8527c');
    g.addColorStop(1, '#5b2a68');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 512);
    c.fillStyle = '#c98a2c';
    c.fillRect(29, 0, 6, 512);
    for (const [r, hue] of [[26, '#7c3a66'], [21, '#e9b558'], [14, '#24465e'], [8, '#fff6d4']] as const) { // prettier-ignore
      c.fillStyle = hue;
      c.beginPath();
      c.ellipse(32, 420, r, r * 1.5, 0, 0, TAU);
      c.fill();
    }
  });
const N = 15;
const plumes: Build = (y, _k, _n, h) => {
  const mat = sailcloth(plumage(), 1),
    fore = wingsOf(h, 'wings'),
    hind = wingsOf(h, 'fores'),
    // where each grows, on which pair, and how long it is
    grow = [[0, 1, 0.5, 5.4], [0, 0.9, 1, 4.6], [0, 0.75, 1, 3.8], [0, 0.6, 1, 3.1], [1, 1, 0.3, 3.9], [1, 1, 0.55, 3.2]] as const, // prettier-ignore
    list = sides.flatMap((k, n) => grow.map(([pair, s, t, long], i) => ({ k, i, s, t, long, on: (pair ? hind : fore)[n], cloth: new Cloth(2, N - 1, mat, y.group, false), chain: Array.from({ length: N }, () => V()) })));
  const want = V();
  let fresh = true,
    w = 0,
    lean = 0;
  return m => {
    w += m.dt * (1 + m.pace * 0.7 + m.boost * 1.5);
    lean = damp(lean, m.turn * 0.4 - m.side * 0.8, 5, m.dt);
    for (const { k, i, s, t, long, on, cloth, chain } of list) {
      if (!on) continue;
      const link = (long * (1 + m.boost * 0.25)) / (N - 1);
      on(s, t, chain[0]);
      for (let j = 1; j < N; j++) {
        const f = j / N;
        want.set(k * (0.16 - 0.1 * f) + lean * 0.2 * f + 0.1 * Math.sin(w * 3.4 - j * 0.5 + i), 0.11 * Math.sin(w * 4.1 - j * 0.55 + i * 1.7) - m.rise * 0.06 - 0.05, 1).normalize().multiplyScalar(link).add(chain[j - 1]); // prettier-ignore
        const e = chain[j];
        if (fresh || !m.dt) e.copy(want);
        else e.lerp(want, 1 - Math.exp(-(24 - j * 0.9) * m.dt));
        e.sub(chain[j - 1]);
        e.multiplyScalar(link / Math.max(e.length(), 1e-3)).add(chain[j - 1]);
      }
      cloth.lay((u, v, o) => {
        const q = Math.round(v * (N - 1)),
          twist = Math.sin(w * 1.6 - v * 4 + i) * 0.8 * v,
          wide = (u - 0.5) * (0.24 + 0.3 * Math.exp(-(((v - 0.82) / 0.11) ** 2))) * (v > 0.97 ? 0.15 : 1) * Math.min(1, v * 6 + 0.4);
        o.copy(chain[q]);
        o.x += Math.cos(twist) * wide;
        o.y += Math.sin(twist) * wide;
      });
    }
    fresh = false;
  };
};

/* ---------- moons ---------- */
/** A moon with its seas and craters. `phase` is how far round it the sun stands: 0 is a full one, and -3 and 3 the last slivers. */
const orb = (size: number, phase: number) => {
  const a = phase * 0.86,
    m = new THREE.ShaderMaterial({
      uniforms: { uSun: { value: V(Math.sin(a), 0.16, Math.cos(a)).normalize() } },
      vertexShader: `varying vec3 vN,vP; void main(){ vP=position; vN=normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        varying vec3 vN,vP; uniform vec3 uSun;
        float h(vec3 p){ return fract(sin(dot(p,vec3(41.3,289.1,97.7)))*43758.5); }
        float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){
          vec3 p=normalize(vP); float seas=smoothstep(.42,.62,n(p*2.3+7.)*.7+n(p*6.)*.3),rough=n(p*13.);
          float day=smoothstep(-.06,.3,dot(normalize(vN),uSun));
          vec3 c=mix(vec3(.98,.88,.66),vec3(.5,.42,.34),seas*.75)*(.82+.3*rough);
          gl_FragColor=vec4(mix(vec3(.05,.13,.24)*(.8+.5*rough),c,day),1.);
        }`,
    });
  return new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), m);
};

/* ---------- second: the ruff and the crown ---------- */
const ruff: Build = y => {
  const r = seeded(19),
    b = new GeoBatch(null);
  for (let j = 0; j < 150; j++) {
    const a = r() * TAU,
      d = V(Math.cos(a), Math.sin(a) * 0.9, 0),
      long = 0.95 + r() * 0.75;
    blade(b, long, 0.2, 0.05, FUR[(r() * 4) | 0], along(d.clone().multiplyScalar(0.42).setZ(-0.25 + r() * 0.35), V(d.x, d.y, 0.55 + r() * 0.8)), 0.12, 0.4);
  }
  const m = new THREE.Mesh(b.build(), fur);
  m.castShadow = true;
  y.group.add(m);
  y.piece(y.group, c => {
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 9) * 2.5 + Math.PI / 2,
        d = V(Math.cos(a), Math.sin(a), 0);
      blade(c.gold, 1.15 - Math.abs(i - 4) * 0.08, 0.26, 0.09, WHITE, along(d.clone().multiplyScalar(0.5).setZ(0.15), d.clone().setZ(0.75)), 0.06, 0.45);
      c.gem.add(new THREE.OctahedronGeometry(0.1, 0), M(d.x * 0.72, d.y * 0.72, 0.34, 0, 0, 0, 1, 1, 1.5), WHITE);
    }
  }, []);
};
const crown: Build = y => {
  const moon = y.hinge(0, 1.72, 0.42);
  y.piece(moon, b => {
    b.gold.add(new THREE.TorusGeometry(0.42, 0.035, 6, 28), M(), WHITE);
  }, []);
  moon.add(orb(0.31, 0));
  y.piece(y.group, b => {
    for (const k of sides) {
      let p = V(k * 0.2, 0.28, 0);
      for (let i = 1; i <= 12; i++) {
        const t = i / 12,
          c = V(k * (0.2 + 1.0 * Math.sin(t * 2.3) * (1 - t * 0.38)), 0.28 + 1.85 * t, 0.65 * t - 0.25 * Math.sin(t * 3)),
          d = c.clone().sub(p);
        rod(b.gold, p, c, 0.1 - t * 0.065, 0.095 - t * 0.065, 7);
        if (i > 2) blade(b.gold, 0.52 * Math.sin(t * Math.PI) + 0.14, 0.09, 0.04, WHITE, along(c, V(k * 1.2, d.y * 3, 0.5)), 0.05, 0.3);
        p = c;
      }
      b.gem.add(new THREE.OctahedronGeometry(0.1, 0), M(p.x, p.y, p.z), WHITE);
      blade(b.gold, 0.85, 0.22, 0.1, WHITE, along(V(k * 0.2, 0.22, -0.32), V(k * 0.35, 0.12, 1)), 0.03, 0.4);
    }
    blade(b.gold, 0.9, 0.2, 0.1, WHITE, along(V(0, 0.3, -0.38), V(0, 0.3, 1)), 0.05, 0.4);
  }, []);
  return m => {
    moon.position.y = 1.72 + 0.06 * Math.sin(m.t * 1.9);
    moon.rotation.y = 0.5 * Math.sin(m.t * 0.9);
  };
};

/* ---------- third: the veil ---------- */
const DUST = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending, // laid over the picture, so that it shows against a bright sky as well
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  uniforms: { uTime: TIME },
  vertexShader: `varying vec2 vU; void main(){ vU=vec2(uv.x,1.-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    varying vec2 vU; uniform float uTime;
    float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }
    float n1(float x){ float i=floor(x),f=fract(x); return mix(h(vec2(i,3.)),h(vec2(i+1.,3.)),f*f*(3.-2.*f)); }
    void main(){
      float v=vU.y,x=vU.x*9.+sin(v*3.-uTime*.9)*.5;
      // folds that hang in it, as in the northern lights: bright on one side and fading off to the other
      float fold=n1(x+uTime*.35)*.6+n1(x*2.7-uTime*.5)*.4; fold=smoothstep(.25,.85,fold);
      float rays=.6+.4*n1(vU.x*70.+uTime*.6);
      float a=(.16+fold*.84)*rays*pow(1.-v,1.35)*smoothstep(0.,.06,v)*smoothstep(0.,.1,vU.x)*smoothstep(1.,.93,vU.x);
      vec3 c=mix(vec3(.5,1.15,.72),vec3(.35,.8,1.05),smoothstep(0.,.45,v)); c=mix(c,vec3(1.05,.42,.72),smoothstep(.35,.9,v));
      // and the scales themselves, each catching the light in its own time as it falls behind
      vec2 g=vec2(vU.x*46.,v*34.-uTime*3.2),i=floor(g); float r=h(i);
      float s=step(.8,r)*smoothstep(.34,.05,length(fract(g)-.3-.4*vec2(h(i+7.),h(i+13.))))*(.35+.65*sin(uTime*(3.+r*5.)+r*40.))*(1.-v)*smoothstep(0.,.08,v);
      s=max(s,0.);
      gl_FragColor=vec4(c*a*1.05+vec3(1.7,1.4,.8)*s,a*.5+s*.6);
    }`,
});
const A = 20,
  B = 13;
const veil: Build = (y, _k, _n, h) => {
  const fore = wingsOf(h, 'wings'),
    list = sides.map((k, n) => {
      const cloth = new Cloth(A, B, DUST, y.group, false);
      cloth.mesh.renderOrder = 2;
      return { k, on: fore[n], cloth, was: Array.from({ length: (A + 1) * (B + 1) }, () => V()) };
    }),
    want = V();
  let fresh = true,
    lean = 0;
  return m => {
    lean = damp(lean, m.turn * 0.4 - m.side * 0.8, 4, m.dt);
    const step = (6.2 + m.pace * 1.6 + m.boost * 3) / B;
    for (const { k, on, cloth, was } of list) {
      if (!on) continue;
      // every row goes where the one in front of it was a moment ago, so a beat of the wing runs back through it as a wave
      for (let b = 0; b <= B; b++)
        for (let a = 0; a <= A; a++) {
          const e = was[b * (A + 1) + a];
          if (!b) {
            on(0.16 + (a / A) * 0.84, 0.9, e);
            continue;
          }
          const f = b / B;
          want.copy(was[(b - 1) * (A + 1) + a]);
          want.x += lean * 0.3 * f + k * (0.1 + 0.16 * (a / A));
          want.y += 0.045 * Math.sin(m.t * 2.2 - b * 0.6 + a * 0.5) - m.rise * 0.09 * f - 0.15 * (1 - (a / A) * 0.55);
          want.z += step * (1 - 0.18 * Math.sin(a * 1.3 + k));
          if (fresh || !m.dt) e.copy(want);
          else e.lerp(want, 1 - Math.exp(-lerp(30, 12, f) * m.dt));
        }
      cloth.lay((s, t, o) => o.copy(was[Math.round(t * B) * (A + 1) + Math.round(s * A)]));
    }
    fresh = false;
  };
};

/* ---------- all of it ---------- */
/** What is lit on a wing: its veins, its eye and the line along its edge, drawn as on the wing itself (moth.ts) and dark elsewhere. */
const embers = (hind: boolean) =>
  painted(512, 512, c => {
    c.scale(0.5, 0.5);
    c.fillStyle = '#000';
    c.fillRect(0, 0, 1024, 1024);
    c.lineCap = 'round';
    for (const [wide, hue] of [[30, 'rgba(60,150,110,.35)'], [12, '#ffd98a']] as const)
      for (let i = 0; i < 9; i++) {
        const e = 110 + i * 112;
        c.strokeStyle = hue;
        c.lineWidth = wide;
        c.beginPath();
        c.moveTo(0, 190 + i * 22);
        c.bezierCurveTo(300, 200 + i * 40, 600, e * 0.9 + 40, 1024, e);
        c.stroke();
      }
    c.strokeStyle = '#ff8fb0';
    c.lineWidth = 20;
    c.beginPath();
    for (let i = 0; i <= 40; i++) c.lineTo(905 + Math.sin(i * 1.05) * 13 - ((i / 40 - 0.5) * 2) ** 2 * 40, (i / 40) * 1024);
    c.stroke();
    const X = hind ? 500 : 560,
      Y = hind ? 520 : 400,
      S = hind ? 84 : 96;
    for (const [k, hue] of [[1.5, '#5a2a50'], [1.36, '#ffc964'], [1.14, '#10303f'], [0.94, '#fff4d0']] as const) { // prettier-ignore
      c.fillStyle = hue;
      c.beginPath();
      c.ellipse(X, Y, S * k, S * k * 1.15, 0, 0, TAU);
      c.fill();
    }
  });
const PHASES = 7;
const phases: Build = (y, _k, _n, h) => {
  // the wings themselves, lit: the same sheets, laid over once more with only what shines
  for (const name of ['wings', 'fores'] as const) {
    const map = embers(name === 'fores'),
      lit = new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    lit.color.setScalar(0.85);
    for (const o of h.joints?.[name] ?? []) {
      const m = new THREE.Mesh((o as THREE.Mesh<THREE.BufferGeometry>).geometry, lit);
      m.frustumCulled = false;
      m.renderOrder = 1;
      y.group.add(m);
    }
  }
  const moons = Array.from({ length: PHASES }, (_, i) => {
    const g = y.hinge();
    y.piece(g, b => {
      const R = 0.44 - Math.abs(i - 3) * 0.045;
      // new at one end, full in the middle and old at the other
      b.gold.add(new THREE.TorusGeometry(R * 1.2, 0.045, 6, 30), M(), WHITE);
      g.add(orb(R * 0.98, 3 - i));
      for (const a of [Math.PI / 2, -Math.PI / 2]) blade(b.gold, 0.28, 0.12, 0.07, WHITE, along(V(0, Math.sin(a) * R * 1.24, 0), V(0, Math.sin(a), 0)), 0, 0.3);
    }, ['gold']);
    return { g, a: ((i - 3) / 3) * 1.22 };
  });
  let lean = 0,
    out = 0;
  return m => {
    lean = damp(lean, m.turn * 0.3 - m.side * 0.6, 3, m.dt);
    out = damp(out, m.boost, 4, m.dt);
    moons.forEach(({ g, a }, i) => {
      const e = a * (1 - out * 0.18) + lean * 0.16,
        R = 4.3 + 0.08 * Math.sin(m.t * 1.5 + i * 0.9);
      g.position.set(Math.sin(e) * R * 1.15, 0.2 + Math.cos(e) * R * 0.86, 1.7 + out * 1.3 + Math.abs(a) * 0.5);
      g.rotation.set(-0.12, 0.35 * Math.sin(m.t * 0.8 + i * 0.7), -e * 0.35);
    });
  };
};

export const MOTHCOURT: Suit = {
  surface: 'plume',
  first: [['tail', plumes]],
  second: [['core', ruff], ['head', crown]],
  third: [['tail', veil]],
  whole: [['tail', phases]],
};
