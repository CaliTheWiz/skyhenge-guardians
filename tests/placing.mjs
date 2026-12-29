/* Nothing you collect or shoot for a reward may stand inside a stone, and no crystal in the lava. The way in over the front of the crater is one
   slope, with no step where the island begins. The map is dealt from a seed, so
   this measures the finished scenery itself, triangle by triangle, around every bomb charge, sealed shell and jar of ether. */
import { check, openGame } from './lib.mjs';

/** What each needs, in metres: how far its middle must be from anything solid, and how far above where it stands that middle is
    taken. A charge needs room for the ship as well. One sealed in a shell floats up as the shell breaks, so it is measured there;
    what a shell or a jar stands on is then out of reach. */
const ROOM = { charge: [6, 0], shell: [2.8, 1.7], jar: [0.95, 0.25] };

/** Runs in the page. Adds `room(points)`, the distance from each point to the nearest rock, ruin, tree or ring stone. */
export const survey = () => {
  const W = game.world,
    V = game.camera.position.constructor,
    [a, b, c, ab, ac, bc, d] = Array.from({ length: 7 }, () => new V()),
    solid = [W.stoneMat, W.turfMat, W.cliffMat, W.ruinMat, W.leafMat],
    CELL = 16,
    cells = new Map(),
    tris = [];
  game.scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !solid.includes(o.material)) return;
    o.updateWorldMatrix(true, false);
    const { index, attributes } = o.geometry,
      p = attributes.position,
      n = index ? index.count : p.count;
    for (let i = 0; i < n; i += 3) {
      [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(o.matrixWorld));
      const id = tris.push([a.clone(), b.clone(), c.clone()]) - 1,
        [x0, x1, z0, z1] = [Math.min(a.x, b.x, c.x), Math.max(a.x, b.x, c.x), Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)].map(v => Math.floor(v / CELL));
      for (let x = x0; x <= x1; x++)
        for (let z = z0; z <= z1; z++) {
          const k = x + ',' + z;
          cells.has(k) ? cells.get(k).push(id) : cells.set(k, [id]);
        }
    }
  });
  const edge = (p, u, e) => d.copy(p).sub(u).addScaledVector(e, -Math.min(1, Math.max(0, d.dot(e) / (e.lengthSq() || 1)))).length(),
    off = (p, [u, v, w]) => {
      ab.subVectors(v, u);
      ac.subVectors(w, u);
      bc.subVectors(w, v);
      let best = Math.min(edge(p, u, ab), edge(p, u, ac), edge(p, v, bc));
      // straight above or below the face, if that is nearer than its edges
      const n = ab.clone().cross(ac),
        area = n.lengthSq();
      if (area > 1e-9) {
        d.copy(p).sub(u);
        const s = d.clone().cross(ac).dot(n) / area,
          t = ab.clone().cross(d).dot(n) / area;
        if (s >= 0 && t >= 0 && s + t <= 1) best = Math.min(best, Math.abs(d.dot(n)) / Math.sqrt(area));
      }
      return best;
    };
  window.triangles = tris.length;
  /** The nearest solid thing, up to 14 m away. Inside rock is 0. */
  window.room = p => {
    if (W.solid(p.x, p.y, p.z)) return 0;
    let best = 14;
    const near = new Set();
    for (const x of [-14, 0, 14]) for (const z of [-14, 0, 14]) for (const i of cells.get(Math.floor((p.x + x) / CELL) + ',' + Math.floor((p.z + z) / CELL)) ?? []) near.add(i);
    for (const i of near) best = Math.min(best, off(p, tris[i]));
    // a column or standing stone is hollow, so its middle is far from its faces
    for (const k of W.colliders) if (p.y > k.low && p.y < k.top - 1 && Math.hypot(p.x - k.x, p.z - k.z) < k.r * 0.7) best = 0;
    // speed rings and the turning gates are blocks set 8.6 m from the middle, about 1.1 m thick each way
    for (const r of [...W.rings.filter(r => !r.gate && r.R === 7.4), ...W.gates]) {
      const dx = p.x - r.x,
        dz = p.z - r.z;
      best = Math.min(best, Math.max(0, Math.hypot(Math.hypot(dx * r.nz - dz * r.nx, p.y - r.y) - 8.6, dx * r.nx + dz * r.nz) - 1.2));
    }
    return best;
  };
};

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, seed: 7 });
  await page.evaluate(survey);
  const found = await page.evaluate(ROOM => {
    const { charges, shells, barrels } = game.bay,
      all = [
        ...charges.filter(c => !c.shell && !c.dry).map(c => ['charge', c.p]),
        ...shells.filter(s => !s.deep).map(s => ['shell', s.p]),
        ...barrels.filter(b => !b.deep).map(b => ['jar', b.p]),
      ],
      column = game.world.colliders[0];
    return {
      triangles,
      // proof that the ruler works: the middle of a column has to come out as solid
      inside: room({ x: column.x, y: (Math.max(column.low, column.top - 9) + column.top) / 2 - 1, z: column.z }),
      // a crystal that stands by the lava needs dry rock out to the blades that circle it; one that floats free does not, and past the edge of an
      // island in the sky there is only air
      drowned: game.crystals.list
        .filter(c => c.blight && c.base < -60 && [0, 1, 2, 3, 4, 5, 6, 7, 8].some(k => {
          const x = c.home[0] + (k && 7.4 * Math.cos(k * 0.785)),
            z = c.home[1] + (k && 7.4 * Math.sin(k * 0.785));
          return game.world.ground(x, z, c.base + 6) < game.world.floor(x, z) + 0.1 && game.world.lavaDepth(x, z) > -2;
        }))
        .map(c => c.home.join(', ')),
      // out over the front of the crater, every 40 cm along nine lines: the biggest step, and whether rock starts where the ground says
      way: [-0.24, -0.18, -0.12, -0.06, 0, 0.06, 0.12, 0.18, 0.24].map(a => {
        const W = game.world,
          at = r => [Math.sin(a) * r, -17 + Math.cos(a) * r];
        let step = 0,
          off = 0;
        for (let r = 60, last = null; r < 88; r += 0.4) {
          const [x, z] = at(r),
            y = W.ground(x, z, 4);
          if (last !== null) step = Math.max(step, Math.abs(y - last));
          last = y;
          if (!W.solid(x, y - 0.4, z) || W.solid(x, y + 0.4, z)) off++;
        }
        return { step, off };
      }),
      list: all.map(([kind, p]) => ({
        kind,
        at: [p.x, p.y, p.z].map(Math.round).join(', '),
        has: +room({ x: p.x, y: p.y + ROOM[kind][1], z: p.z }).toFixed(2),
        lava: p.y - game.world.floor(p.x, p.z) < 6 && game.world.lavaDepth(p.x, p.z) > 0,
      })),
    };
  }, ROOM);
  check(found.triangles > 50000 && found.inside === 0, `the scenery can be measured: ${found.triangles} triangles`);
  for (const kind of Object.keys(ROOM)) {
    const mine = found.list.filter(q => q.kind === kind),
      bad = mine.filter(q => q.has < ROOM[kind][0]).map(q => `${q.at} has ${q.has} m`);
    check(mine.length > 5 && !bad.length, `every ${kind} (${mine.length}) stands clear of stone, by ${ROOM[kind][0]} m` + (bad.length ? ': ' + bad.join('; ') : ''));
  }
  const wet = found.list.filter(q => q.lava && q.kind !== 'charge').map(q => q.at);
  check(!wet.length, 'none stands in the lava' + (wet.length ? ': ' + wet.join('; ') : ''));
  check(!found.drowned.length, 'every crystal has dry rock round it' + (found.drowned.length ? ', but not the ones at ' + found.drowned.join('; ') : ''));
  const step = Math.max(...found.way.map(w => w.step)),
    off = found.way.reduce((n, w) => n + w.off, 0);
  check(step < 0.45 && !off, `the ground runs out over the front of the crater without an edge, and a ship meets it where it is drawn: biggest step ${step.toFixed(2)} m, ${off} spots off`);
  check(!errors.length, 'no errors ' + errors);
  await context.close();
};
