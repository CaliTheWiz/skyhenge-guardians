/* SKYHENGE GUARDIANS / riggings.ts
   What the Halo wears as it is upgraded (fittings.ts). It is the same ship, with more and more sail set, and its moon fills up:
     first   a pair of battened sails, reaching up and out from the sides of the crescent like wings
     second  the moon becomes whole: loose stones close the gap at the top, and a broken ring of gold and runes turns around it
     third   two great stern sails, down and out behind the keel, with long streamers from their ends
   and with them the halo itself: rays of gold all round, and the main sail shines with the full moon in it.
   It is judged from behind, where it is flown from: the middle stays open, so that the way ahead shows. */
import * as THREE from 'three';
import { TAU, damp } from './config';
import { Cloth, painted, sailcloth } from './cloth';
import { GAP, ROUND } from './sailer';
import { M, box } from './world';
import { along, blade, facets, rod, sides, wear } from './yard';
import type { Build, Suit } from './fittings';

const WHITE = 0xffffff,
  PEARL = 0xf4eee2,
  STONE = 0xcfc4b2,
  INK = 0x1f4f5c,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A sail with battens: cream by the yard it hangs from, jade at its free edge, a crescent in every panel. */
const battened = (panels: number) =>
  painted(512, 512, c => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#fff3cf');
    g.addColorStop(0.4, '#bfe7c8');
    g.addColorStop(1, '#2f8f8c');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
    const w = 512 / panels;
    for (let i = 0; i <= panels; i++) {
      c.fillStyle = '#b6822f';
      c.fillRect(i * w - 6, 0, 12, 512);
      if (i === panels) break;
      c.fillStyle = 'rgba(31,95,102,.16)';
      if (i % 2) c.fillRect(i * w, 0, w, 512);
      c.fillStyle = '#1f5f66';
      c.beginPath();
      c.arc((i + 0.5) * w, 190, w * 0.24, 0, TAU);
      c.arc((i + 0.5) * w + w * 0.11, 180, w * 0.2, 0, TAU, true);
      c.fill('evenodd');
    }
    c.fillStyle = '#c98a2c';
    c.fillRect(0, 0, 512, 22);
    c.fillRect(0, 490, 512, 22);
  });
const pennon = () =>
  painted(32, 256, c => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#ffe2a0');
    g.addColorStop(0.3, '#f4a86c');
    g.addColorStop(1, '#b2486a');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 256);
    c.fillStyle = '#c98a2c';
    c.fillRect(0, 0, 4, 256);
    c.fillRect(28, 0, 4, 256);
  });

/** One wing of sail on a yard of gold, from `root` to `tip`. `drop` runs from the yard to the free edge at the root, `panels` how many battens. */
const wing = (y: Parameters<Build>[0], k: number, root: THREE.Vector3, tip: THREE.Vector3, drop: THREE.Vector3, panels: number, thick: number) => {
  const g = y.hinge(k * root.x, root.y, root.z),
    way = tip.clone().sub(root),
    d = V(k * way.x, way.y, way.z),
    fall = V(k * drop.x, drop.y, drop.z),
    bow = V().crossVectors(d, fall).normalize().multiplyScalar(k);
  y.piece(g, b => {
    rod(b.gold, V(), d, thick, thick * 0.3, 7);
    rod(b.paint, V(), d.clone().multiplyScalar(0.34), thick * 2, thick * 1.5, 7);
    for (const u of [0.02, 0.34, 0.67]) b.gold.add(new THREE.TorusGeometry(thick * (u > 0.5 ? 1.1 : 1.9), 0.05, 5, 12), along(d.clone().multiplyScalar(u), d), WHITE);
    b.gem.add(new THREE.OctahedronGeometry(thick * 1.7, 0), M(d.x, d.y, d.z, 0, 0, 0, 1, 1, 1.8), WHITE);
    blade(b.gold, 0.95, 0.2, 0.1, WHITE, along(d, d), 0, 0.3);
  }, ['paint']);
  const cloth = new Cloth(panels * 3, 7, sailcloth(battened(panels), 1.1), g);
  return {
    g,
    tip: d.clone().multiplyScalar(1.04).add(g.position),
    /** `w` is a clock that runs with the wind, and `full` how far it bellies. */
    lay: (w: number, full: number) =>
      cloth.lay((s, t, o) => {
        const batten = Math.abs(Math.sin(s * panels * Math.PI)), // 0 on a batten and 1 between two: it is pulled in there
          long = (1 - s * s * 0.72) * (1 - 0.13 * batten * t),
          belly = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.72) * full * (0.55 + 0.45 * batten) * (1 - s * 0.45) + Math.sin(w * 6 - t * 6 + s * 8) * 0.07 * t;
        o.copy(d).multiplyScalar(0.06 + s * 0.94);
        o.addScaledVector(fall, t * long).addScaledVector(bow, belly);
      }),
  };
};

const jibs: Build = y => {
  const list = sides.map(k => ({ k, ...wing(y, k, V(ROUND + 0.1, -0.35, 0.35), V(4.95, 1.85, 2.5), V(-0.3, -1.6, 1.7), 4, 0.1) }));
  y.piece(y.group, b => {
    // where each yard is stepped: a collar of gold on the rim
    for (const k of sides) {
      b.gold.add(new THREE.IcosahedronGeometry(0.34, 1), M(k * (ROUND + 0.12), -0.35, 0.3, 0, 0, 0, 0.9, 1.1, 1.2), WHITE);
      blade(b.gold, 1.5, 0.3, 0.16, WHITE, along(V(k * (ROUND + 0.05), -0.5, 0.1), V(k * -0.35, -1, 0.1)), 0, 0.3);
      blade(b.gold, 1.5, 0.3, 0.16, WHITE, along(V(k * (ROUND + 0.05), -0.2, 0.1), V(k * -0.2, 1, 0.1)), 0, 0.3);
    }
  }, ['gold']);
  let w = 0,
    lean = 0;
  return m => {
    w += m.dt * (1 + m.pace + m.boost * 2);
    lean = damp(lean, m.turn * 0.3 - m.side * 0.6, 5, m.dt);
    for (const { k, g, lay } of list) {
      g.rotation.set(m.rise * 0.1, k * (-0.05 - m.boost * 0.42) - lean * 0.35, k * (Math.sin(w * 1.5 + k) * 0.05 - m.boost * 0.14) + lean * 0.2);
      lay(w + k, 0.38 + Math.max(-0.5, m.sail) * 0.2 + m.boost * 0.12);
    }
  };
};

/** One carved stone of a ring, over `a` either side of straight up, in its own place. */
const chip = (b: Parameters<Parameters<Parameters<Build>[0]['piece']>[1]>[0], r: number, a: number, thick: number, deep: number, hue: number) => {
  const pts: THREE.Vector3[] = [];
  for (const e of sides) for (const [q, z] of [[r - thick / 2, -deep], [r + thick / 2, -deep * 0.75], [r + thick / 2, deep * 0.75], [r - thick / 2, deep]]) pts.push(V(Math.sin(e * a) * q, Math.cos(a) * q, z)); // prettier-ignore
  wear(b.paint, 'stone', () => facets(b.paint, pts, [[0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7], [0, 1, 2], [0, 2, 3], [4, 5, 6], [4, 6, 7]], hue, 0.05));
};
const moonful: Build = y => {
  const lid = Array.from({ length: 5 }, (_, i) => {
    const g = y.hinge(),
      a = ((i - 2) / 2.5) * GAP * 0.94;
    y.piece(g, b => {
      const t = 0.24 + 0.05 * (2 - Math.abs(i - 2));
      chip(b, ROUND + 0.04, GAP * 0.155, t, 0.17, i % 2 ? INK : PEARL);
      for (const z of sides) b.glow.add(box(0.05, t * 0.5, 0.03), M(0, ROUND + 0.04, z * 0.17), WHITE);
    }, ['paint']);
    return { g, a };
  });
  // the ring that turns around it, in three broken arcs, each a little out of true
  const arcs = [0, 1, 2].map(n => {
    const g = y.hinge(0, 0, 0.1);
    y.piece(g, b => {
      const R = ROUND + 1.12,
        from = (n / 3) * TAU,
        N = 11;
      for (let i = 0; i < N; i++) {
        const a = from + (i / N) * 1.72,
          c = from + ((i + 1) / N) * 1.72,
          p = (q: number, r = R) => V(Math.cos(q) * r, Math.sin(q) * r, 0);
        rod(b.gold, p(a), p(c), 0.055 * (i ? 1 : 0.5), 0.055 * (i < N - 1 ? 1 : 0.3), 6);
        if (i % 3 !== 1) continue;
        const e = (a + c) / 2;
        b.paint.add(box(0.34, 0.5, 0.2), M(...p(e).toArray(), 0, 0, e), i % 2 ? STONE : INK);
        for (const z of sides) b.glow.add(box(0.07, 0.3, 0.03), M(Math.cos(e) * R, Math.sin(e) * R, z * 0.11, 0, 0, e), WHITE);
      }
      const end = from + 1.72;
      blade(b.gold, 0.8, 0.22, 0.12, WHITE, along(V(Math.cos(end) * R, Math.sin(end) * R, 0), V(-Math.sin(end), Math.cos(end), 0)), 0, 0.3);
    }, ['paint']);
    return g;
  });
  let w = 0;
  return m => {
    w += m.dt * (0.35 + m.pace * 0.25 + m.boost * 1.9);
    lid.forEach(({ g, a }, i) => {
      const out = 0.05 * Math.sin(m.t * 1.7 + i * 1.3) + m.boost * 0.12;
      g.rotation.z = -a;
      g.position.set(Math.sin(a) * out, Math.cos(a) * out, 0.05 * Math.sin(m.t * 1.3 + i * 2));
    });
    arcs.forEach((g, n) => g.rotation.set(0.1 * Math.sin(w * 0.7 + n * 2.1), 0.1 * Math.cos(w * 0.6 + n * 2.1) + m.steer * 0.12, w));
  };
};

const sterns: Build = y => {
  const silk = sailcloth(pennon()),
    list = sides.map(k => ({
      k,
      ...wing(y, k, V(0.35, 0.05, 1.4), V(4.6, -1.35, 3.7), V(-0.35, -1.2, 1.25), 4, 0.11),
      tails: [0, 1].map(i => ({ i, cloth: new Cloth(2, 26, silk, y.group, false) })),
      end: V(),
    }));
  y.piece(y.group, b => {
    for (const k of sides) {
      blade(b.gold, 2.3, 0.42, 0.2, WHITE, along(V(k * 0.34, 0.1, 0.1), V(k * 0.16, 0.02, 1)), 0.05, 0.4);
      b.gem.add(new THREE.OctahedronGeometry(0.2, 0), M(k * 0.5, 0.18, 1.2, 0, 0, 0, 0.8, 0.8, 1.6), WHITE);
    }
  }, ['gold']);
  let w = 0,
    lean = 0;
  return m => {
    w += m.dt * (1 + m.pace + m.boost * 2);
    lean = damp(lean, m.turn * 0.3 - m.side * 0.6, 4, m.dt);
    for (const { k, g, tip, lay, tails, end } of list) {
      g.rotation.set(m.rise * 0.16, k * m.boost * -0.3 - lean * 0.25, k * (Math.sin(w * 1.3 + 2 + k) * 0.05 + m.boost * 0.16) + lean * 0.24);
      lay(w * 0.9 + k * 2, -0.5 - m.boost * 0.15);
      end.copy(tip).sub(g.position).applyEuler(g.rotation).add(g.position);
      for (const { i, cloth } of tails) {
        const long = (i ? 4.2 : 6.4) + m.pace + m.boost * 2.5;
        cloth.lay((s, t, o) => {
          const q = w * 4 - t * 6.5 + k + i * 2.2,
            amp = t * (0.9 - m.boost * 0.4),
            twist = Math.sin(q * 0.6) * 1.1 * t + i,
            wide = (s - 0.5) * 0.36 * (1 - t * 0.8);
          o.set(end.x + Math.sin(q) * amp * 0.4 + k * t * (i ? -0.8 : 0.3) + lean * t * t * 3 + Math.cos(twist) * wide, end.y + t * (i ? 0.7 : -0.3) + Math.cos(q * 0.8) * amp * 0.4 + Math.sin(twist) * wide - m.rise * t * t * 2, end.z + t * long);
        });
      }
    }
  };
};

/** The main sail at its greatest: night, with the full moon in the middle of it and every star it passes sewn in gold. */
const night = () =>
  painted(1024, 512, c => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#ffeeb0');
    g.addColorStop(0.16, '#6fd0bd');
    g.addColorStop(0.5, '#1d6a83');
    g.addColorStop(1, '#122d58');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i <= 10; i++) {
      c.fillStyle = '#e2aa48';
      c.fillRect(i * 102.4 - 4, 0, 8, 512);
    }
    for (let i = 0; i < 150; i++) {
      const x = (i * 389.7) % 1024,
        Y = 60 + ((i * 211.3) % 440),
        r = 2 + ((i * 7) % 5);
      c.fillStyle = i % 3 ? '#fff2c0' : '#8ff5dc';
      c.beginPath();
      for (let j = 0; j < 8; j++) c.lineTo(x + Math.cos((j * TAU) / 8) * r * (j % 2 ? 0.35 : 1.5), Y + Math.sin((j * TAU) / 8) * r * (j % 2 ? 0.35 : 1.5));
      c.fill();
    }
    const disc = (X: number, r: number, hue: string) => {
      c.fillStyle = hue;
      c.beginPath();
      c.ellipse(X, 250, r, r * 1.05, 0, 0, TAU);
      c.fill();
    };
    for (const [r, hue] of [[132, '#e2aa48'], [120, '#123a58'], [106, '#fff3cc']] as const) disc(512, r, hue);
    for (const [x, Y, r] of [[480, 215, 22], [550, 262, 30], [492, 300, 17], [545, 200, 11]]) {
      c.fillStyle = 'rgba(214,178,110,.5)';
      c.beginPath();
      c.arc(x, Y, r, 0, TAU);
      c.fill();
    }
    for (const k of sides)
      for (let i = 1; i < 4; i++) {
        disc(512 + k * (90 + i * 102), 42 - i * 6, '#fff3cc');
        disc(512 + k * (90 + i * 102 + i * 9), 40 - i * 6, '#1d6a83');
      }
  });
const halo: Build = (y, _k, _n, h) => {
  const own = h.joints?.sail;
  if (own instanceof THREE.Mesh) {
    // the sail the ship has always had, with this laid over it: it is the same sheet, so it moves as that does
    const map = night(),
      over = sailcloth(map, 1);
    over.emissive.setScalar(0.34);
    over.emissiveMap = map;
    over.polygonOffset = true;
    over.polygonOffsetFactor = over.polygonOffsetUnits = -2;
    const m = new THREE.Mesh(own.geometry as THREE.BufferGeometry, over);
    m.frustumCulled = false;
    y.group.add(m);
  }
  const rays = [0, 1].map(n => {
    const g = y.hinge(0, 0, 0.1 + n * 0.12);
    y.piece(g, b => {
      if (!n) b.gold.add(new THREE.TorusGeometry(ROUND + 1.42, 0.05, 6, 72), M(), WHITE);
      for (let i = 0; i < 16; i++) {
        const a = ((i + n * 0.5) / 16) * TAU,
          d = V(Math.cos(a), Math.sin(a), 0.16 + n * 0.1),
          R = ROUND + 1.42,
          long = n ? 0.8 : i % 2 ? 1.05 : 1.7;
        blade(b.gold, long, n ? 0.2 : 0.36, 0.12, WHITE, along(d.clone().setZ(0).multiplyScalar(R - 0.05), d), 0, 0.14);
        if (!n && !(i % 2)) b.glow.add(new THREE.OctahedronGeometry(0.075, 0), along(d.clone().setZ(0).multiplyScalar(R).addScaledVector(d, long + 0.16), d).multiply(M(0, 0, 0, 0, 0, 0, 1, 1, 2)), WHITE);
      }
    }, []);
    return g;
  });
  let w = 0;
  return m => {
    w += m.dt * (0.12 + m.boost * 0.9);
    rays[0].rotation.z = -w;
    rays[1].rotation.z = w * 1.4;
    for (const g of rays) g.scale.setScalar(1 + 0.02 * Math.sin(m.t * 2) + m.boost * 0.06);
  };
};

export const FULLSAIL: Suit = {
  surface: 'orbit',
  first: [['core', jibs]],
  second: [['core', moonful]],
  third: [['tail', sterns]],
  whole: [['core', halo]],
};
