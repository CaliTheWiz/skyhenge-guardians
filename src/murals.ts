/* SKYHENGE GUARDIANS / murals.ts
   Who is who, told in the tunnel without a word: pictures in light that hang in its stone arches. Each one is cut line by line as a
   ship comes near and bursts into sparks as it flies through, so nobody waits for one and nothing solid is ever in the way. All of
   them are one mesh. A picture is a list of lines on a sheet 1000 wide, in the order they are cut, with y going down. */
import * as THREE from 'three';
import { TAU, lerp, rand, smooth } from './config';
import type { VFXPool } from './world';

type P = readonly [x: number, y: number];
interface Line {
  p: P[];
  /** Half its width, and which of `INK` it is cut in. */
  w: number;
  ink: number;
}
/** Gold for the Dragon and its ring, violet for the void, the ships' own light for the guardians. */
const INK: readonly (readonly [number, number, number])[] = [
  [1.9, 1.0, 0.3],
  [1.7, 0.32, 1.5],
  [0.35, 1.6, 1.5],
];

/** A pen that remembers. */
class Pen {
  readonly lines: Line[] = [];
  ink = 0;
  line(p: P[], w = 9) {
    this.lines.push({ p, w: w / 2, ink: this.ink });
  }
  /** Tapering sides round a middle line, and bands across it like a snake's belly. */
  body(mid: P[], wide: (f: number) => number, bands: number) {
    const n = mid.length,
      sides: P[][] = [[], []];
    mid.forEach((p, i) => {
      const a = mid[Math.max(0, i - 1)],
        b = mid[Math.min(n - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        k = wide(i / (n - 1));
      for (const s of [0, 1]) sides[s].push([p[0] - ((b[1] - a[1]) / l) * k * (1 - 2 * s), p[1] + ((b[0] - a[0]) / l) * k * (1 - 2 * s)]);
    });
    this.line(sides[0]);
    this.line(sides[1]);
    for (let i = 1; i < bands; i++) {
      const j = Math.round((i / bands) * (n - 1));
      this.line([sides[0][j], mid[Math.min(n - 1, j + Math.round((n / bands) * 0.35))], sides[1][j]], 5);
    }
  }
}
/** A smooth line through some points. */
const curve = (p: readonly P[], n = 8) => {
  const out: P[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let k = 0; k < n; k++) {
      const t = k / n,
        f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p[p.length - 1]);
  return out;
};
const arc = (x: number, y: number, r: number, a: number, b: number, n: number, q = 1) =>
  Array.from({ length: n + 1 }, (_, i): P => [x + Math.cos(lerp(a, b, i / n)) * r, y + Math.sin(lerp(a, b, i / n)) * r * q]);
/** Puts points somewhere: size, turn, and mirrored where `flip` is -1. */
const put =
  (x: number, y: number, k = 1, a = 0, flip = 1) =>
  (p: readonly P[]) =>
    p.map(([u, v]): P => [x + (u * flip * Math.cos(a) - v * Math.sin(a)) * k, y + (u * flip * Math.sin(a) + v * Math.cos(a)) * k]);

/* ---- what is in them ---- */
const ring = (d: Pen, x: number, y: number, r: number) => {
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2,
      at = (q: number, e: number): P => [x + Math.cos(a + q) * e, y + Math.sin(a + q) * e];
    d.line([at(-0.2, r), at(0.2, r), at(0.2, r * 1.29), at(-0.2, r * 1.29), at(-0.2, r)], 7);
  }
  d.line(arc(x, y, r * 0.85, 0, TAU, 40), 5);
};
const wing = (d: Pen, x: number, y: number, k: number, flip: number) => {
  const m = put(x, y, k, 0.05 * -flip, flip),
    tips: P[] = [[250, -150], [285, -40], [235, 60], [150, 120]],
    edge: P[] = [tips[0]];
  d.line(m([[0, 0], [50, -50], [120, -140], [150, -178]]), 12);
  for (const t of tips) d.line(m(curve([[120, -140], [lerp(120, t[0], 0.55), lerp(-140, t[1], 0.42)], t])), 7);
  tips.forEach((c, i) => {
    const b = tips[i + 1] ?? [30, 70];
    edge.push([(b[0] + c[0]) / 2 - 24, (b[1] + c[1]) / 2 - 8], b);
  });
  d.line(m(curve(edge)), 8);
};
/** Coiled round a place, its wings up and its head raised over it. */
const dragon = (d: Pen, x: number, y: number, r: number) => {
  const mid = curve([...arc(x, y, r, 0.55, 5.5, 13), [x + r * 0.95, y - r * 0.98], [x + r * 0.62, y - r * 1.52], [x + r * 0.05, y - r * 1.68]]),
    h = put(x - r * 0.12, y - r * 1.68, r / 190, 0.05, -1);
  wing(d, x - r * 0.9, y - r * 0.42, r / 205, -1);
  wing(d, x + r * 0.98, y - r * 0.6, r / 205, 1);
  d.body(mid, f => r * (f < 0.5 ? lerp(0.015, 0.2, f * 2) : lerp(0.2, 0.115, f * 2 - 1)), 26);
  d.line(h([[-30, 26], [-34, -14], [0, -34], [40, -26], [92, -8], [100, 6], [84, 12], [50, 8], [28, 14]])); // brow, snout, lip
  d.line(h([[28, 14], [60, 30], [86, 26], [72, 42], [30, 44], [-12, 36], [-30, 26]])); // jaw
  d.line(h([[62, 9], [66, 21], [71, 10]]), 5);
  d.line(h([[14, -10], [32, -8], [22, 0], [14, -10]]), 6); // eye
  for (const [a, b, u, v] of [[-10, -32, -84, -84], [-28, -18, -108, -44], [-34, 4, -98, 2]]) d.line(h(curve([[a, b], [(a + u) / 2, (b + v) / 2 - 10], [u, v]])), 7);
  d.line(put(mid[0][0], mid[0][1], r / 200, 0.9)([[0, 0], [30, 26], [58, 14], [40, 42], [64, 66], [24, 54], [0, 0]]), 7); // the end of its tail
};
const chain = (d: Pen, p: P[], size: number) => {
  const q = curve(p, 24);
  let gone = 0,
    n = 0;
  for (let i = 1; i < q.length; i++) {
    const x = q[i][0] - q[i - 1][0],
      y = q[i][1] - q[i - 1][1];
    if ((gone += Math.hypot(x, y)) < size * 1.55) continue;
    gone = 0;
    d.line(put(q[i][0], q[i][1], 1, Math.atan2(y, x))(arc(0, 0, size, 0, TAU, 10, n++ % 2 ? 0.28 : 0.62)), 6);
  }
};
const titan = (d: Pen, x: number, y: number, k: number) => {
  const m = put(x, y, k);
  d.line(m([[-40, -112], [-54, -190], [-26, -146], [-18, -214], [0, -152], [18, -214], [26, -146], [54, -190], [40, -112], [-40, -112]])); // crown
  d.line(m([[-40, -112], [-42, -60], [-20, -16], [0, -4], [20, -16], [42, -60], [40, -112]])); // mask
  for (const f of [1, -1]) d.line(m([[8 * f, -66], [32 * f, -80], [28 * f, -62], [8 * f, -66]]), 7);
  d.line(m([[0, -72], [0, -44]]), 5);
  d.line(m([[-16, -30], [0, -36], [16, -30]]), 6);
  for (const f of [1, -1]) {
    const q = put(x, y, k, 0, f);
    d.line(q([[24, -14], [78, -30], [130, -8], [120, 36], [74, 26]])); // shoulder and its spikes
    d.line(q([[70, -28], [88, -72], [100, -24], [126, -58], [130, -8]]), 7);
    d.line(q(curve([[126, 16], [186, 20], [214, -40]]))); // arm
    d.line(q(curve([[120, 36], [200, 52], [244, -34]])));
    d.line(q([[206, -40], [200, -84], [252, -88], [250, -34], [206, -40]]), 8); // hand
    for (let i = 0; i < 4; i++) d.line(q([[203 + i * 15, -86], [198 + i * 18, i === 1 || i === 2 ? -136 : -122], [212 + i * 17, -86]]), 6);
    d.line(q(curve([[78, 28], [92, 130], [158, 262]]))); // cloak
    d.line(q([[158, 262], [120, 236], [104, 282], [70, 240], [46, 296], [22, 244], [0, 300]]), 8);
    for (let i = 0; i < 3; i++) d.line(q([[34 + i * 2, 34 + i * 34], [70 + i * 4, 48 + i * 34]]), 6);
  }
  d.line(m([[0, 30], [26, 66], [0, 108], [-26, 66], [0, 30]])); // heart
};
const ship = (d: Pen, x: number, y: number, k: number, a = 0) => {
  const m = put(x, y, k, a);
  d.line(m([[0, -70], [13, -22], [16, 34], [0, 50], [-16, 34], [-13, -22], [0, -70]]), 8);
  for (const f of [1, -1]) d.line(put(x, y, k, a, f)([[14, -10], [40, 4], [96, 44], [58, 40], [50, 54], [36, 40], [16, 34]]), 8);
  d.line(m([[0, -34], [6, -12], [0, 0], [-6, -12], [0, -34]]), 5);
};
const rays = (d: Pen, x: number, y: number, r: number, far: number, n: number, open: number) => {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i / (n - 1)) * 2 - 1) * open;
    d.line([[x + Math.cos(a) * r, y + Math.sin(a) * r], [x + Math.cos(a) * far, y + Math.sin(a) * far]], 8);
  }
};
/** What each shows, how tall its sheet is, and where: metres along the tunnel, how wide it hangs, and how far above the middle. The
    distances keep clear of the lines the tunnel says, of its rings, and of anything there is to shoot. */
const PICTURES: readonly { s: number; wide: number; up: number; tall: number; draw: (d: Pen) => void }[] = [
  {
    // the Dragon holds the ring of stones shut
    s: 146, wide: 23, up: 3.5, tall: 800,
    draw: d => {
      ring(d, 500, 520, 128);
      dragon(d, 500, 520, 222);
    },
  },
  {
    // the Titan has it in chains
    s: 212, wide: 27, up: 5, tall: 600,
    draw: d => {
      dragon(d, 262, 372, 122);
      d.ink = 1;
      titan(d, 750, 262, 1.04);
      chain(d, [[522, 170], [450, 120], [392, 236]], 13);
      chain(d, [[522, 170], [500, 330], [398, 418]], 13);
      chain(d, [[984, 170], [960, 40], [700, 8], [430, 30], [330, 262]], 13);
    },
  },
  {
    // the ships are cut from the standing stones, and wake
    s: 300, wide: 23, up: 3.5, tall: 760,
    draw: d => {
      d.line([[40, 640], [960, 640]], 7);
      for (const [x, h] of [[120, 300], [270, 380], [730, 380], [880, 300]]) d.line([[x - 46, 640], [x - 38, 640 - h], [x, 600 - h], [x + 38, 640 - h], [x + 46, 640]]);
      d.ink = 2;
      ship(d, 500, 250, 2.1);
      ship(d, 270, 470, 0.72);
      ship(d, 730, 470, 0.72);
      rays(d, 500, 250, 210, 250, 9, 1.2);
    },
  },
  {
    // and then the Dragon is loose
    s: 1100, wide: 24, up: 3, tall: 960,
    draw: d => {
      dragon(d, 500, 560, 200);
      rays(d, 500, 470, 420, 475, 11, 1.5);
      d.ink = 2;
      ship(d, 300, 860, 0.9, 0.3);
      ship(d, 700, 860, 0.9, -0.3);
    },
  },
];
/** How near a ship is when a picture starts, in metres, and how many seconds the cutting takes. */
const NEAR = 78,
  CUT = 0.95;

export class Murals {
  readonly mesh: THREE.Mesh;
  /** For each picture, how much of it is cut (a little over 1 is all) and how bright it is. */
  private readonly state = PICTURES.map(() => new THREE.Vector2(0, 0));

  private readonly gone = PICTURES.map(() => false);

  constructor(place: (s: number, a: number, b: number, out: THREE.Vector3) => THREE.Vector3) {
    const pos: number[] = [],
      ink: number[] = [],
      cut: number[] = [],
      index: number[] = [],
      v = new THREE.Vector3();
    PICTURES.forEach((q, i) => {
      const d = new Pen(),
        k = q.wide / 1000;
      q.draw(d);
      const long = (p: P[]) => p.reduce((l, b, j) => (j ? l + Math.hypot(b[0] - p[j - 1][0], b[1] - p[j - 1][1]) : 0), 0),
        all = d.lines.reduce((l, e) => l + long(e.p), 0);
      let gone = 0;
      for (const { p, w, ink: c } of d.lines) {
        const shut = p.length > 2 && Math.hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1,
          last = p.length - 1;
        p.forEach((b, j) => {
          // each point is two corners, set out along the middle of the turn there, with room for a soft edge
          const a = j ? p[j - 1] : shut ? p[last - 1] : null,
            n = j < last ? p[j + 1] : shut ? p[1] : null,
            way = (f: P | null, t: P | null): P => {
              if (!f || !t) return [0, 0];
              const l = Math.hypot(t[0] - f[0], t[1] - f[1]) || 1;
              return [(t[0] - f[0]) / l, (t[1] - f[1]) / l];
            },
            [ax, ay] = way(a, b),
            [bx, by] = way(b, n),
            l = Math.hypot(ax + bx, ay + by),
            [dx, dy] = l > 0.3 ? [(ax + bx) / l, (ay + by) / l] : [bx, by],
            bend = a && n ? Math.min(1.7, 1 / Math.max(0.3, l / 2)) : 1,
            out = w * 2.2 * bend;
          if (j) gone += Math.hypot(b[0] - p[j - 1][0], b[1] - p[j - 1][1]);
          for (const s of [-1, 1]) {
            place(q.s, (b[0] - dy * out * s - 500) * k, q.up - (b[1] + dx * out * s - q.tall / 2) * k, v);
            pos.push(v.x, v.y, v.z);
            ink.push(...INK[c]);
            cut.push(gone / all, s, i);
          }
          const e = pos.length / 3;
          if (j) index.push(e - 4, e - 3, e - 2, e - 3, e - 1, e - 2);
        });
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aInk', new THREE.Float32BufferAttribute(ink, 3));
    g.setAttribute('aCut', new THREE.Float32BufferAttribute(cut, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uOn: { value: this.state } },
        vertexShader: /* glsl */ `
          attribute vec3 aInk, aCut;
          uniform vec2 uOn[${PICTURES.length}];
          varying vec3 vInk;
          varying vec3 vAt; // when it is cut, across the line, and how much of the picture is there
          varying float vLit;
          void main(){
            vec2 on=uOn[int(aCut.z+.5)];
            vInk=aInk; vAt=vec3(aCut.xy,on.x); vLit=on.y;
            // a picture that isn't there costs nothing
            gl_Position=on.y>.004?projectionMatrix*modelViewMatrix*vec4(position,1.):vec4(2.,2.,2.,1.);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vInk; varying vec3 vAt; varying float vLit;
          void main(){
            float gone=vAt.z-vAt.x, side=abs(vAt.y);
            if(gone<0.) discard;
            float line=1.-smoothstep(.34,.56,side), halo=1.-side;
            vec3 c=mix(vInk,vec3(3.,2.7,2.2),exp(-gone*20.)); // white where the light has just been
            gl_FragColor=vec4(c*(line+halo*halo*.22)*vLit,1.);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
  }
  reset() {
    for (const q of this.state) q.set(0, 0);
    this.gone.fill(false);
  }
  /** `s` is how far along the tunnel the ship is, and `at` where it is. */
  update(dt: number, s: number, at: THREE.Vector3, vel: THREE.Vector3, fx: VFXPool) {
    PICTURES.forEach((q, i) => {
      const on = this.state[i];
      if (s < q.s) {
        if (s < q.s - NEAR && !on.x) return;
        on.x = Math.min(1.4, on.x + dt / CUT);
        on.y = lerp(0.25, 1, smooth(4, 32, q.s - s)); // close to, it would fill the screen with light
      } else if (on.y > 0) {
        if (!this.gone[i])
          for (let n = 0; n < 34; n++) {
            // it goes with the ship, as light off its hull
            const [r, g, b] = INK[i === 1 ? n % 2 : i === 2 ? 2 : 0];
            fx.spark(at.x + rand(-6, 6), at.y + rand(-5, 6), at.z + rand(-6, 6), vel.x * 0.9 + rand(-16, 16), rand(-9, 16), vel.z * 0.9 + rand(-16, 16), rand(0.35, 0.9), rand(0.08, 0.2), r * 1.6, g * 1.6, b * 1.6, -4, 1.4);
          }
        this.gone[i] = true;
        on.y = Math.max(0, on.y - dt * 5);
      }
    });
  }
}
