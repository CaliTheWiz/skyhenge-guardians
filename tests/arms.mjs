/* Icehenge's tentacles, photographed as they come through the ice, for judging how they look and move. It checks nothing.
   ARMS=lash,row node tests/arms.mjs   some of them only (see `BEATS` in src/stalker.ts); ARMS_AT=0.9,1.1 when, in seconds; ARMS_FROM=ship as whoever flies there sees it,
   ARMS_NEAR=0.5 from closer by */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';
const ALL = { rear: 700, lash: 960, sweep: 1630, arch: 1985, row: 1290, wall: 3100, wave: 4500, grope: 2640, bed: 3990 },
  names = process.env.ARMS?.split(',') ?? Object.keys(ALL),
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
  // the ship goes its way, 50 m a second, and nothing harms it
  window.fly = (n, y, x) => {
    const s = game.skiff;
    for (let i = 0; i < n; i++) {
      s.safe = 9;
      s.pos.set(x, y, s.pos.z);
      s.vel.set(0, 0, -50);
      game.rig.yaw = game.inp.yaw = 0;
      game.rig.pitch = game.inp.pitch = -0.02;
      game.tick(1 / 60);
    }
  };
});
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
for (const name of names) {
  const said = await page.evaluate(
    ([name, s]) => {
      const L = game.lands.icehenge,
        wet = name === 'grope' || name === 'bed';
      L.set(s);
      const k = game.skiff;
      window.lane = [wet ? 212 : 268, k.pos.x];
      if (wet) ((L.field.below = true), (k.pos.y = 212), (L.deep.cold = 0));
      k.pos.z = -2400 - s;
      game.rig.snap = true;
      fly(20, ...lane);
      L.stalker.next = 99;
      L.stalker.begin(name === 'wave' ? 'wall' : name, k, name === 'wave' ? 1 : -1);
      window.arm = L.limbs.arms.find(a => a.t !== null);
      return arm ? `${L.stalker.now} at ${Math.round(-2400 - arm.at.z)}, ${Math.round(arm.at.x - k.pos.x)}, ${Math.round(arm.at.y - 240)}` : 'no room';
    },
    [name, ALL[name]],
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
