/* Icehenge's tentacles, photographed as they come through the ice, for judging how they look and move. It checks nothing.
   ARMS=rear,9.1 node tests/arms.mjs   some of them only: a kind, a number of `BEATS` in src/stalker.ts, or one of its turns; ARMS_AT=0.9,1.1 when, in seconds; ARMS_FROM=ship as whoever
   flies there sees it, ARMS_NEAR=0.5 from closer by. The two under the water are `grope` and `bed` */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';
const names = process.env.ARMS?.split(',') ?? null,
  at = (process.env.ARMS_AT ?? '0.6,0.93,1.0,1.1,1.25,1.5,1.8,2.1,2.5,3,3.5,4.2').split(',').map(Number),
  own = process.env.ARMS_FROM === 'ship',
  out = path.join(SHOTS, process.env.ARMS_OUT ?? 'arms');
if (!process.env.FROST_KEEP) build();
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w: 844, h: 390, phone: true, seed: 3, scale: 1, sharp: true });
await page.evaluate(async () => {
  game.renderer.debug.checkShaderErrors = true;
  game.renderer.debug.onShaderError = (gl, p, v, f) => (window.broken ??= []).push((gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 400));
  await game.fetch('icehenge');
  game.go('icehenge');
  for (let i = 0; i < 90; i++) game.tick(1 / 60);
  // the ship goes its way, 60 m a second, and nothing harms it
  window.PACE = 60;
  window.fly = (n, y, x) => {
    const s = game.skiff;
    for (let i = 0; i < n; i++) {
      s.safe = 9;
      s.pos.set(x, y, s.pos.z);
      s.vel.set(0, 0, -PACE);
      game.rig.yaw = game.inp.yaw = 0;
      game.rig.pitch = game.inp.pitch = -0.02;
      game.tick(1 / 60);
    }
  };
});
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
const turns = [...(await page.evaluate(() => game.lands.icehenge.stalker.beats.flatMap((b, i) => b.map(([kind, to], k) => ({ i, k, kind, s: to[0] }))))).filter(t => t.kind !== 'knock'), { kind: 'grope', s: 2640 }, { kind: 'bed', s: 3990 }];
for (const turn of turns) {
  const { i, k, kind, s: to } = turn,
    name = i === undefined ? kind : `${String(i).padStart(2, '0')}.${k}-${kind}`;
  if (names && !names.some(q => q === kind || q === String(i) || q === `${i}.${k}`)) continue;
  const said = await page.evaluate(
    ({ i, k, kind, s }) => {
      const L = game.lands.icehenge,
        wet = i === undefined,
        S = L.stalker,
        ship = game.skiff;
      const LEAD = { rear: [2.3, 46], lash: [2.25, 22], sweep: [2.1, 34], arch: [2.5, 60], row: [1.55, 34], wall: [1.9, 46] }[kind];
      const from = wet ? s : s - PACE * LEAD[0] - LEAD[1];
      window.PACE = wet ? 50 : 60;
      L.set(from - 20);
      window.lane = [wet ? 212 : 268, ship.pos.x];
      if (wet) ((L.field.below = true), (ship.pos.y = 212), (L.deep.cold = 0));
      game.rig.snap = true;
      // as somebody finds it who has shot his way there
      L.field.gates.forEach((g, i) => g.s < s + 150 && (L.gems.forEach(q => q.gate === i && Object.assign(q.mark, { hp: 0, alive: false })), Object.assign(g, { broke: 99 })));
      S.next = 99;
      S.turn = null;
      fly(20, ...lane);
      if (!wet) S.turn = S.beats[i][k];
      S.begin(kind, ship, wet ? -1 : S.turn[1][2]);
      S.turn = null;
      window.arm = L.limbs.arms.find(a => a.t !== null);
      return arm ? `at ${Math.round(-2400 - arm.at.z)}, ${Math.round(arm.at.x - ship.pos.x)}, ${Math.round(arm.at.y - 240)}` : 'no room';
    },
    turn,
  );
  console.log(name, said);
  let n = 0;
  for (const t of at) {
    const steps = Math.round(t * 60) - n;
    n += steps;
    await page.evaluate(
      ([steps, own, near]) => {
        fly(steps, ...lane);
        const c = game.camera,
          s = game.skiff;
        if (!own && window.arm) {
          const { at: p, n } = arm,
            up = n.y > 0.9;
          // from the way, near it
          c.position.set(p.x + (up ? (lane[1] - p.x) * 0.7 * near : n.x * 95), Math.max(240, p.y) + (up ? 12 + 22 * near : 8), p.z + (up ? 120 * near : 70));
          if (L_below()) c.position.set(p.x + Math.sign(lane[1] - p.x) * 90, 214, p.z + 40);
          c.lookAt(p.x + (lane[1] - p.x) * 0.3, (up ? 245 + 40 * near : p.y) * (L_below() ? 0 : 1) + (L_below() ? 212 : 0), p.z);
          c.updateMatrixWorld();
          s.root.visible = false;
        }
        game.haze = 0;
        game.draw();
        s.root.visible = true;
        function L_below() {
          return game.lands.icehenge.field.below;
        }
      },
      [steps, own, Number(process.env.ARMS_NEAR) || 1],
    );
    await page.screenshot({ path: path.join(out, `${name}-${String(Math.round(t * 100)).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 88 });
  }
}
const broken = await page.evaluate(() => window.broken ?? []);
if (broken.length) console.log('  shaders: ' + [...new Set(broken)].join('\n'));
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
await browser.close();
site.stop();
process.exit();
