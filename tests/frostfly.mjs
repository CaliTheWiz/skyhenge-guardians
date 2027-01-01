/* Flies Icehenge by itself and takes a picture every so often, for judging how it looks in play. It checks nothing.
   FLY=from,to,every node tests/frostfly.mjs     in seconds of play; FLY_AT=s starts so far along; FLY_BREAK=1 breaks the gates as they come */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';
const [from, to, every] = (process.env.FLY ?? '0,20,1').split(',').map(Number),
  at = Number(process.env.FLY_AT) || 0,
  out = path.join(SHOTS, process.env.FROST_OUT ?? 'frostfly');
if (!process.env.FROST_KEEP) build();
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.FROST_SIZE ?? '844x390').split('x').map(Number),
  browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w, h, phone: !process.env.FROST_PC, seed: 3, scale: Number(process.env.FROST_SCALE) || 1, sharp: true });
await page.evaluate(async at => {
  game.renderer.debug.checkShaderErrors = true;
  game.renderer.debug.onShaderError = (gl, p, v, f) => (window.broken ??= []).push((gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 400));
  await game.fetch('icehenge');
  game.go('icehenge');
  for (let i = 0; i < 60; i++) game.tick(1 / 60);
  const L = game.lands.icehenge;
  if (at) {
    for (const g of L.gems) if (L.field.gates[g.gate].s < at) ((g.mark.hp = 0), (g.mark.alive = false));
    L.set(at);
    game.skiff.safe = 2;
  }
  window.T = 0;
  const mid = s => { const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return sm(200, 900, s) * sm(5300, 4500, s) * (86 * Math.sin(s / 610) + 38 * Math.sin(s / 263 + 1)); };
  window.step = secs => {
    const s = game.skiff, F = L.field;
    for (let i = 0; i < Math.round(secs * 60); i++) {
      const a = -2400 - s.pos.z, o = s.pos;
      // straight on down the middle, over and round what is in the way
      const g = F.gates.find(k => k.broke < 0);
      if (g && g.s - a < 130) for (const k of L.gems) if (k.mark.hp > 0 && F.gates[k.gate] === g) L.struck(k.mark, 99, 'shot');
      let best = null, top = -1e9;
      for (const dx of [-60, -35, -15, 0, 15, 35, 60]) for (const y of [20, 34, 50, 70]) {
        let free = 0;
        const p = o.clone(), to = o.clone().set(mid(a + 110) + dx, 240 + y, o.z - 110).sub(o).normalize();
        for (; free < 130; free += 6) { p.copy(o).addScaledVector(to, free); if (F.ice.gap(p, 6) < 6) break; }
        const k = free - Math.abs(dx) * 0.5 - Math.abs(y - 34) * 0.4;
        if (k > top) (top = k), (best = to);
      }
      const v = window.PACE ?? 62;
      if (!s.dead) { s.vel.lerp(best.multiplyScalar(v), 0.06); game.rig.yaw = game.inp.yaw = Math.atan2(-s.vel.x, -s.vel.z) * 0.7; game.rig.pitch = game.inp.pitch = window.PITCH ?? -0.07; }
      game.tick(1 / 60);
      T += 1 / 60;
    }
    return `s ${Math.round(-2400 - s.pos.z)}, y ${Math.round(s.pos.y - 240)}, hull ${Math.round(s.hull)}${s.dead ? ' DEAD' : ''}, shadow ${Math.round(-2400 - L.kraken.at.z)}/${Math.round(L.kraken.at.x - s.pos.x)}, nautili ${L.nautili.marks.filter(m => m.alive).length}, end ${L.finale.t.toFixed(1)}`;
  };
}, at);
await page.addStyleTag({ content: process.env.FLY_BARE ? 'body > *:not(#view){display:none !important}' : 'x{}' });
if (from) console.log(await page.evaluate(s => step(s), from));
for (let t = from, i = 0; t <= to; t += every, i++) {
  const said = await page.evaluate(() => { game.draw(); const { triangles, calls } = game.renderer.info.render; return `${Math.round(triangles / 1000)}k ${calls}`; });
  await page.screenshot({ path: path.join(out, String(i).padStart(3, '0') + '.jpg'), type: 'jpeg', quality: 88 });
  console.log(t.toFixed(1), said, await page.evaluate(s => step(s), every));
}
const broken = await page.evaluate(() => window.broken ?? []);
if (broken.length) console.log('  shaders: ' + [...new Set(broken)].join('\n'));
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
await browser.close();
site.stop();
process.exit();
