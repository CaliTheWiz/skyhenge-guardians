/* SKYHENGE GUARDIANS / moth.ts
   Moonwing, the Halo's relic skin: a moon moth. Only a skin: nothing here changes how the ship flies, shoots or gets hit.
   The wings are sheets that are bent afresh for every picture (cloth.ts), so a stroke runs out along them and the hind pair follows
   the fore pair. It beats a few heavy strokes and then sails, never twice the same. Each eye on the wings is a moon in its phases, and the
   two long tails hang on chains of springs. */
import * as THREE from 'three';
import { TAU, clamp, damp, lerp, seeded, smooth } from './config';
import { GeoBatch, M } from './world';
import { Yard, blade, rod, sides, toward } from './yard';
import { Cloth, painted, sailcloth } from './cloth';
import type { Hull, HullMaterials } from './types';

export const FUR = [0xfffaf0, 0xf3ead8, 0xffffff, 0xe6f2dc];
const WHITE = 0xffffff,
  /** The body's five parts, from the chest back: where each is and how thick. */
  PARTS = [[-1.5, 0.5], [-0.6, 0.72], [0.35, 0.6], [1.05, 0.48], [1.7, 0.34]] as const, // prettier-ignore
  LINKS = 24,
  LINK = 0.235,
  SPAN = 5.3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** One wing. Across the picture is out along the wing, and down it is from the leading edge back. */
const pattern = (hind: boolean) =>
  painted(1024, 1024, c => {
    const g = c.createLinearGradient(0, 0, 1024, 0);
    g.addColorStop(0, '#f6fbe6');
    g.addColorStop(0.25, '#c9f0c0');
    g.addColorStop(0.75, '#9fe3b4');
    g.addColorStop(1, '#86d6b6');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 1024);
    const r = seeded(hind ? 7 : 3);
    for (let i = 0; i < 1400; i++) {
      c.fillStyle = `rgba(${r() < 0.5 ? '255,255,240' : '70,160,130'},${0.05 + r() * 0.06})`;
      c.fillRect(r() * 1024, r() * 1024, 20 + r() * 60, 2 + r() * 4);
    }
    c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const e = 110 + i * 112;
      c.strokeStyle = 'rgba(190,140,50,.9)';
      c.lineWidth = 9 - i * 0.3;
      c.beginPath();
      c.moveTo(0, 190 + i * 22);
      c.bezierCurveTo(300, 200 + i * 40, 600, e * 0.9 + 40, 1024, e);
      c.stroke();
    }
    for (const [x, w, hue] of [[905, 18, '#d98aa0'], [935, 9, '#7c3a66'], [855, 7, 'rgba(60,140,120,.6)']] as const) { // prettier-ignore
      c.strokeStyle = hue;
      c.lineWidth = w;
      c.beginPath();
      for (let i = 0; i <= 40; i++) c.lineTo(x + Math.sin(i * 1.05) * 13 - ((i / 40 - 0.5) * 2) ** 2 * 40, (i / 40) * 1024);
      c.stroke();
    }
    if (!hind) {
      const l = c.createLinearGradient(0, 0, 0, 120);
      l.addColorStop(0, '#6b2b56');
      l.addColorStop(0.55, '#b85a80');
      l.addColorStop(1, 'rgba(216,140,160,0)');
      c.fillStyle = l;
      c.fillRect(0, 0, 1024, 120);
      c.fillStyle = '#c98a2c';
      c.fillRect(0, 74, 1024, 9);
    }
    const X = hind ? 500 : 560,
      Y = hind ? 520 : 400,
      S = hind ? 84 : 96,
      disc = (x: number, rx: number, ry: number, hue: string) => {
        c.fillStyle = hue;
        c.beginPath();
        c.ellipse(x, Y, rx, ry, 0, 0, TAU);
        c.fill();
      };
    for (const [k, hue] of [[1.5, '#7c3a66'], [1.36, '#e9b558'], [1.14, '#24465e'], [0.94, '#fff6d4']] as const) disc(X, S * k, S * k * 1.15, hue); // prettier-ignore
    disc(X + S * 0.42, S * 0.78, S * 0.98, '#24465e');
    c.strokeStyle = '#fff0c0';
    c.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      c.beginPath();
      c.moveTo(X + Math.cos(a) * S * 1.18, Y + Math.sin(a) * S * 1.36);
      c.lineTo(X + Math.cos(a) * S * 1.31, Y + Math.sin(a) * S * 1.5);
      c.stroke();
    }
  });
const streak = () =>
  painted(128, 512, c => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#9fe3b4');
    g.addColorStop(0.5, '#b8ecc0');
    g.addColorStop(0.8, '#e6b6bc');
    g.addColorStop(1, '#a8527c');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 512);
    c.fillStyle = '#7c3a66';
    c.fillRect(0, 0, 9, 512);
    c.fillRect(119, 0, 9, 512);
    c.fillStyle = '#c98a2c';
    c.fillRect(60, 0, 8, 512);
  });

/* The outlines in the wing's own plane, x out and z back: `s` from the root to the tip, `f` from the leading edge to the trailing one. */
const foreAt = (s: number, f: number): [number, number] => {
  const lead = -0.5 - 2.15 * Math.sin(s * 1.62) + 0.95 * s ** 5,
    trail = 0.55 + 0.55 * Math.sin(s * 2.4) - 1.1 * s ** 2.2 - s ** 9;
  return [SPAN * s * (1 - 0.121 * (f - 0.15) ** 2 * s) + 0.07 * Math.sin(f * 22) * smooth(0.8, 1, s), lerp(lead, trail, f)];
};
const hindAt = (s: number, f: number): [number, number] => {
  const a = lerp(-0.25, 1.38, f),
    r = s * (3.15 + 0.75 * Math.exp(-(((f - 0.72) / 0.2) ** 2)) - 0.5 * f + 0.05 * Math.sin(f * 30) * s);
  return [0.1 + Math.cos(a) * r, 0.3 + Math.sin(a) * r];
};

/** Fur is drawn plainly: the worn edges that suit carved stone make blades this thin look cracked. */
export const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });

export function moonwing(mats: HullMaterials): Hull {
  const y = new Yard(mats, 'plume'),
    q = seeded(4),
    tuft = (b: Parameters<typeof blade>[0], p: THREE.Vector3, d: THREE.Vector3, long: number, wide: number) =>
      blade(b, long, wide, 0.04, FUR[(q() * 4) | 0], toward(p.x, p.y, p.z, d.x, d.y, d.z), 0.05, 0.4),
    coat = (to: THREE.Object3D, build: (b: GeoBatch) => void) => {
      const b = new GeoBatch(null);
      build(b);
      const m = new THREE.Mesh(b.build(), fur);
      m.castShadow = true;
      to.add(m);
    };
  const body = PARTS.map(([z, R], i) => {
    const g = y.hinge(0, 0, z),
      chest = i < 2;
    y.piece(g, b => {
      b.paint.add(new THREE.IcosahedronGeometry(R, 2), M(0, 0, 0.1, 0, 0, 0, 1, 0.92, chest ? 1.15 : 1.05), chest ? 0xfff6e6 : 0xf6ecd6);
      if (!chest) b.gold.add(new THREE.TorusGeometry(R * 0.98, 0.035, 5, 22), M(0, 0, 0.28), WHITE);
      else for (const k of sides) b.glow.add(new THREE.IcosahedronGeometry(0.07, 1), M(k * R * 0.8, R * 0.42, 0.3), WHITE);
    }, chest ? ['paint'] : []);
    coat(g, b => {
      for (let j = 0; j < (chest ? 130 : 46); j++) {
        const a = q() * TAU,
          e = (q() - 0.35) * 1.5,
          d = V(Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)),
          p = d.clone().multiplyScalar(R * 0.86);
        tuft(b, V(p.x, p.y * 0.92, p.z + 0.1), V(d.x * 0.62, d.y * 0.62, 0.85 + d.z * 0.3), (chest ? 0.55 : 0.34) + q() * 0.3, 0.16);
      }
    });
    return g;
  });
  const head = y.hinge(0, 0.1, -2.25);
  y.piece(head, b => {
    b.paint.add(new THREE.IcosahedronGeometry(0.38, 2), M(), 0xfff3df);
    for (const k of sides) {
      b.gem.add(new THREE.IcosahedronGeometry(0.2, 2), M(k * 0.27, 0.04, -0.2), WHITE);
      b.gold.add(new THREE.TorusGeometry(0.2, 0.03, 5, 18), M(k * 0.25, 0.04, -0.14, 0, k * 0.9), WHITE);
    }
  });
  coat(head, b => {
    for (let j = 0; j < 40; j++) {
      const a = q() * TAU,
        d = V(Math.cos(a), Math.sin(a), 0.9);
      tuft(b, V(d.x * 0.28, d.y * 0.28, 0.05), d, 0.5, 0.14);
    }
  });
  // combed antennae of gold
  const horns = sides.map(k => {
    const g = y.hinge(k * 0.16, 0.28, -0.22, head),
      at = (t: number) => V(k * (0.1 + t * 1.25), 0.25 + t * 0.95 - t * t * 0.25, -0.1 - t + t * t * 0.55);
    y.piece(g, b => {
      for (let i = 1, p = at(0); i <= 14; i++) {
        const t = i / 14,
          c = at(t),
          long = 0.62 * Math.sin(Math.min(1, 0.12 + t * 0.95) * Math.PI),
          d = c.clone().sub(p).normalize(),
          s = d.clone().cross(V(0, 0.3, 1)).normalize();
        rod(b.gold, p, c, 0.045, 0.035, 5);
        if (long > 0.03) for (const e of sides) blade(b.gold, long, 0.07, 0.03, WHITE, toward(c.x, c.y, c.z, s.x * e + d.x * 0.5, s.y * e + d.y * 0.5, s.z * e + d.z * 0.5 + 0.2), 0, 0.3);
        p = c;
      }
    });
    return g;
  });
  for (const k of sides) y.vent(k, 0.07, 0, 1.9, 0.36);
  const fm = sailcloth(pattern(false), 0.95),
    hm = sailcloth(pattern(true), 0.95),
    tm = sailcloth(streak(), 0.9),
    wings = sides.map(k => ({
      k,
      fore: new Cloth(20, 11, fm, y.group),
      hind: new Cloth(15, 11, hm, y.group),
      tail: new Cloth(2, 34, tm, y.group, false),
      chain: Array.from({ length: LINKS }, () => V()),
    })),
    o = V(),
    want = V();
  // `beat` counts the stroke up, so that a change of pace never throws the wings to another place in it
  let beat = 0,
    glide = 0,
    lean = 0,
    cup = 0,
    fresh = true;
  const hull = y.done([0, 0.1, -2.9], m => {
    const dt = m.dt,
      heave = clamp(1 - m.sail, 0, 1), // a tack is one hard stroke, and so is catching shots
      row = Math.max(heave, smooth(-0.35, 0.25, Math.sin(m.t * 1.15) + 0.45 * Math.sin(m.t * 2.3 + 1)) * (1 - m.boost * 0.8));
    glide = damp(glide, row, heave ? 14 : 5, dt);
    cup = damp(cup, clamp(-m.sail, 0, 1), 12, dt);
    lean = damp(lean, m.turn * 0.4 - m.side * 0.8, 6, dt);
    beat += dt * lerp(5, 17.5, glide);
    const amp = lerp(0.14, 1, glide),
      rest = 0.24 - m.boost * 0.1 + cup * 0.35,
      sweep = m.boost * 0.55,
      cs = Math.cos(sweep),
      sn = Math.sin(sweep);
    for (const { k, fore, hind, tail, chain } of wings) {
      const put = (x: number, z: number, lag: number, o: THREE.Vector3, root: number, tw: number) => {
        const r = x / SPAN,
          w = beat - lag - r * 1.25 - Math.max(0, z) * 0.12,
          a = rest + amp * (0.66 * Math.sin(w) + 0.14 * Math.sin(w * 2 + 0.6)) + k * lean * -0.24 + r * r * 0.12,
          X = x * cs,
          up = Math.sin(a);
        o.set(k * (0.3 + X * Math.cos(a)), 0.3 + X * up + tw * (0.5 - z * 0.34) * Math.min(1, x) * 0.55, root + z + x * sn + up * 0.15 * x);
      };
      fore.lay((s, t, o) => {
        const [x, z] = foreAt(s, t);
        put(x, z, 0, o, -0.7, 0.55 + 0.25 * Math.cos(beat - s) * amp);
      });
      const hindOf = (x: number, z: number, s: number, o: THREE.Vector3) => {
        put(x, z, 0.55, o, 0.25, 0.4 + 0.2 * Math.cos(beat - 0.6 - s) * amp);
        o.y -= 0.12;
      };
      hind.lay((s, t, o) => {
        const [x, z] = hindAt(s, t);
        hindOf(x, z, s, o);
      });
      // the long tails: each link follows the one before it, a little late
      const [hx, hz] = hindAt(1, 0.72);
      hindOf(hx * 0.93, hz * 0.93, 1, o);
      chain[0].copy(o);
      for (let i = 1; i < LINKS; i++) {
        const b = chain[i - 1],
          e = chain[i],
          f = i / LINKS;
        want
          .set(k * (0.05 * Math.sin(beat * 0.35 - i * 0.28) + 0.1 * Math.exp(-i * 0.2)) + lean * 0.14 * f, -0.03 + 0.09 * Math.sin(beat * 0.5 - i * 0.36) * (1 - m.boost * 0.6) - m.rise * 0.05 - 0.05 * f, 1)
          .normalize()
          .multiplyScalar(LINK)
          .add(b);
        if (fresh || !dt) e.copy(want);
        else e.lerp(want, 1 - Math.exp(-(26 - i * 0.55) * dt));
        e.sub(b);
        e.multiplyScalar(LINK / Math.max(e.length(), 1e-3)).add(b);
      }
      tail.lay((s, t, o) => {
        const f = t * (LINKS - 1),
          i = Math.min(LINKS - 2, Math.floor(f)),
          twist = Math.sin(beat * 0.3 - t * 4 + k) * 1.1 * t,
          w = (s - 0.5) * (0.62 - 0.36 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.5) + 0.42 * Math.exp(-(((t - 0.86) / 0.11) ** 2))) * (t > 0.96 ? (1 - t) * 20 + 0.15 : 1);
        o.copy(chain[i]).lerp(chain[i + 1], f - i);
        o.x += Math.cos(twist) * w;
        o.y += Math.sin(twist) * w;
      });
    }
    fresh = false;
    body.forEach((g, i) => {
      g.position.y = -0.08 * Math.sin(beat) * amp * (i < 2 ? 1 : 1 - i * 0.5) - Math.max(0, i - 1) * 0.1;
      g.position.x = lean * 0.12 * Math.max(0, i - 1);
      g.rotation.x = 0.04 * i;
    });
    head.rotation.set(m.rise * 0.3, lean * 0.3, 0);
    head.position.y = 0.12 - 0.07 * Math.sin(beat) * amp;
    horns.forEach((g, i) => g.rotation.set(0.1 * Math.sin(m.t * 3 + i) + m.boost * 0.7 + m.pace * 0.15, 0, 0.06 * Math.sin(m.t * 2.3 + i * 2)));
  });
  return { ...hull, holo: [...hull.holo, ...wings.flatMap(w => [w.fore, w.hind].map(c => [c.mesh.geometry.clone(), c.mesh.matrixWorld.clone()] as const))], joints: { tail: y.group, core: body[0], head, wings: wings.map(w => w.fore.mesh), fores: wings.map(w => w.hind.mesh) } };
}
