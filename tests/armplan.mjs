/* Looks for places where the octopus's arms may come through the ice of the course: in the open, in sight of whoever flies there, and through nothing but what breaks. It changes nothing. What it
   prints goes into `BEATS` in src/stalker.ts.
   PLAN=lash:800-1300 node tests/armplan.mjs   some kinds on some stretches; PLAN_TOP=9 how many of each */
import { build, openBrowser, openGame, serve } from './lib.mjs';
const jobs = (process.env.PLAN ?? 'rear:500-1000,lash:800-1500,sweep:1600-2000,arch:1900-2500,spike:1250-1500,reach:3000-3300,spike:3200-3500,lash:3400-3600,reach:3650-3900,sweep:4250-4450,reach:4450-4650,spike:4650-4850,arch:4850-5050').split(',').map(q => q.split(/[:-]/)),
  top = Number(process.env.PLAN_TOP) || 9;
if (!process.env.FROST_KEEP) build();
const browser = await openBrowser(),
  site = await serve(),
  hands = 3;
await Promise.all(
  Array.from({ length: hands }, async (_, h) => {
    const { page } = await openGame(browser, site.url, { w: 300, h: 160, phone: true, seed: 3 });
    await page.evaluate(async () => {
      await game.fetch('icehenge');
      game.go('icehenge');
      for (let i = 0; i < 30; i++) game.tick(1 / 60);
    });
    for (let j = h; j < jobs.length; j += hands) {
      const [act, from, to] = jobs[j],
        found = await page.evaluate(plan, [act, +from, +to, top]);
      console.log(`${act} ${from}-${to}\n` + found.map(q => `  [${q.place.join(', ')}] seen ${q.seen.toFixed(2)} room ${q.room.toFixed(1)}${q.breaks.length ? ' breaks ' + q.breaks.join(' ') : ''}`).join('\n'));
    }
    await page.close();
  }),
);
await browser.close();
site.stop();
process.exit();

function plan([act, from, to, top]) {
  const L = game.lands.icehenge,
    F = L.field,
    S = L.stalker,
    One = L.limbs.arms[0].constructor,
    V3 = game.skiff.pos.constructor,
    mid = s => { const q = L.stalker.p; return (F.spotX ??= {})[s] ?? (F.spotX[s] = (() => { const c = (x => Math.min(1, Math.max(0, x))), sm = (a, b, x) => ((x = c((x - a) / (b - a))), x * x * (3 - 2 * x)); return sm(200, 900, s) * sm(5300, 4500, s) * (86 * Math.sin(s / 610) + 38 * Math.sin(s / 263 + 1)); })()); },
    at = (s, a, y) => new V3(mid(s) + a, 240 + y, -2400 - s),
    FRAIL = new Set(['spire', 'stack', 'pillar', 'blades', 'slab', 'rubble', 'fang']),
    LEAD = { rear: [2.3, 46], lash: [2.25, 22], sweep: [2.1, 34], arch: [2.5, 60], spike: [1.55, 34], reach: [1.9, 46] }[act],
    none = { through() {}, slam() {}, back() {} },
    fat = i => 0.86 * (15 * (1 - i / 19) ** 0.78 + 0.7),
    jaws = F.jaws.map(j => -2400 - j.of[0]),
    out = [];
  L.set(0);
  const see = (a, b) => {
    const n = Math.ceil(a.distanceTo(b) / 14);
    for (let i = 1; i < n; i++) if (F.ice.gap(new V3().lerpVectors(a, b, i / n), 3) < 0.5) return false;
    return true;
  };
  const run = (place, lane) => {
    const [s, a, side, long] = place,
      w = act === 'reach' ? S.wall(s, side, a) : null;
    if (act === 'reach' && !w) return null;
    const p = (w ? w.at : at(s, a, 0)).clone(),
      n = (w ? w.n : new V3(0, 1, 0)).clone(),
      host = w?.host ?? null,
      ship = at(s - 62 * LEAD[0] - LEAD[1], lane, 34);
    // behind the hole there has to be room for it
    if (w && (host.far(p.clone().addScaledVector(n, -7)) > -6.5 || host.far(p.clone().addScaledVector(n, -13)) > -5)) return null;
    // nothing has to stand where it comes through, nor near the cracks, nor where ice comes up by itself
    if (!w && (F.ice.gap(p.clone().setY(250), 24) < (act === 'spike' ? 12 : 20) || L.deep.cracks.some(c => Math.hypot(c.at.x - p.x, c.at.z - p.z) < 62))) return null;
    if (F.rises.some(r => r.of[1] !== null && Math.hypot(r.of[0] - s, r.of[1] - (p.x - mid(s))) < 52)) return null;
    if (F.gates.some(g => Math.abs(g.s - s) < 70)) return null;
    const t = new One();
    t.send(act, p, n, w ? ship.clone().sub(p) : new V3(-side, 0, 0), side, 0, null, long, host);
    const r = { room: 99, breaks: new Set(), seen: 0, looks: 0, cover: 0 },
      q = new V3();
    const DT = 1 / 24;
    // the second in which the ice swells
    ship.z -= 62 * 0.95;
    const eye = ship.clone().add(new V3(0, 5, 16));
    r.looks++;
    if (see(eye, p.clone().addScaledVector(n, 8))) r.seen++;
    for (let u = 0; u < 4.2 && t.t !== null; u += DT) {
      t.update(DT, ship, none, false);
      ship.z -= 62 * DT;
      if (t.t === null) break;
      const k = Math.round(u / DT);
      for (let i = 0; i < 19; i++) {
        const m = i * (232.2 / 19) - (232.2 - t.out);
        if (m < 15) continue;
        for (const half of [0, 0.5]) {
          q.lerpVectors(t.p[i], t.p[i + 1], half);
          const R = fat(i + half) * 0.85;
          F.ice.about(q, R + 6, b => {
            if (b === host || b === L.limbs || b === L.kraken) return;
            const d = b.far(q) - R;
            if (b.mould && FRAIL.has(b.mould.id)) { if (d < 0) r.breaks.add(b.mould.id + '@' + Math.round(-2400 - b.mid.z)); return; }
            r.room = Math.min(r.room, d);
          });
          // two blocks that shut on the way leave next to none of it
          if (jaws.some(z => Math.abs(z - q.z) < 50 + R)) r.room = -3;
          if (r.room < -4) return r;
        }
      }
      if (k % 5 === 0 && ship.z > p.z + 10) {
        eye.copy(ship).add(new V3(0, 5, 16));
        for (let i = 19; i > 0; i -= 3) {
          if (i * (232.2 / 19) - (232.2 - t.out) < 10) continue;
          const d = t.p[i].clone().sub(eye);
          if (d.z > -20 || d.y > 0.55 * -d.z) continue;
          r.looks++;
          if (Math.abs(d.x) < 1.15 * -d.z && see(eye, t.p[i])) r.seen++;
          // how much of the way it takes up
          if (Math.abs(t.p[i].x - mid(s)) < 40) r.cover++;
        }
      }
    }
    return r;
  };
  const sizes = act === 'spike' ? [1] : act === 'reach' ? [0.75, 1] : act === 'rear' ? [0.8, 1, 1.15] : [0.5, 0.62, 0.75, 0.88, 1];
  for (let s = from; s <= to; s += 12)
    for (const side of [-1, 1])
      for (const a of act === 'reach' ? [30, 42, 54, 70] : act === 'spike' ? [14, 22, 30, 38] : act === 'rear' ? [36, 48, 60, 72] : [40, 52, 64, 76, 88, 100])
        for (const long of sizes) {
          const place = [s, act === 'reach' ? a : a * side, side, long],
            lanes = act === 'rear' || act === 'reach' ? [-24, 0, 24] : [0];
          const one = run(place, lanes[0]);
          if (!one || one.room < 0.3) continue;
          const all = [one, ...lanes.slice(1).map(q => run(place, q))];
          if (all.some(q => !q || q.room < 0.3)) continue;
          const seen = Math.min(...all.map(q => q.seen / Math.max(1, q.looks))),
            cover = all[0].cover;
          if (seen < 0.6) continue;
          out.push({ place, seen, room: Math.min(...all.map(q => q.room)), breaks: [...new Set(all.flatMap(q => [...q.breaks]))], rank: seen + long * 0.5 + Math.min(cover, 12) * 0.03 - (act === 'spike' ? Math.abs(Math.abs(a) - 27) * 0.02 : 0) });
        }
  out.sort((a, b) => b.rank - a.rank);
  // not all in one spot
  const kept = [];
  for (const q of out) if (kept.length < top && kept.every(k => Math.abs(k.place[0] - q.place[0]) > 20 || k.place[2] !== q.place[2])) kept.push(q);
  return kept;
}
