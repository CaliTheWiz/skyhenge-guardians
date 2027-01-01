/* The pilot of icehenge.mjs flies the course and it is photographed every so often, or filmed, for judging how it looks in play. It checks nothing.
   FLY=from,to,every node tests/frostfly.mjs   in seconds of play; FLY_AT=s starts so far along; FLY_BARE=1 without the buttons; FLY_SHIP=vanguard
   FLY_FILM=24 makes a film of it at that many pictures a second instead (FROST_OUT.mp4). FROST_KEEP=1 uses the last build */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { teach } from './icehenge.mjs';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';
const film = Number(process.env.FLY_FILM) || 0,
  [from, to, gap] = (process.env.FLY ?? '0,20,1').split(',').map(Number),
  every = film ? 1 / film : gap,
  at = Number(process.env.FLY_AT) || 0,
  out = path.join(SHOTS, process.env.FROST_OUT ?? 'frostfly');
if (!process.env.FROST_KEEP) build();
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const [w, h] = (process.env.FROST_SIZE ?? '844x390').split('x').map(Number),
  browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w, h, phone: !process.env.FROST_PC, seed: Number(process.env.FLY_SEED) || 3, scale: Number(process.env.FROST_SCALE) || 1, sharp: true });
await page.evaluate(async () => {
  game.renderer.debug.checkShaderErrors = true;
  game.renderer.debug.onShaderError = (gl, p, v, f) => (window.broken ??= []).push((gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 400));
  await game.fetch('icehenge');
});
await page.evaluate(teach);
await page.evaluate(
  ([at, ship]) => {
    if (ship) game.pick(ship, true);
    fresh();
    const L = game.lands.icehenge;
    if (at) {
      for (const g of L.gems) if (L.field.gates[g.gate].s < at) ((g.mark.hp = 0), (g.mark.alive = false));
      L.set(at);
      game.skiff.safe = 2;
    }
    window.said = () => {
      const { pos, hull, dead } = game.skiff;
      return `s ${Math.round(-2400 - pos.z)}, y ${Math.round(pos.y - 240)}, hull ${Math.round(hull)}${dead ? ' DEAD' : ''}, ${L.field.below ? 'UNDER, ' : ''}cold ${L.deep.cold.toFixed(2)}, ${L.stalker.now ?? ''} gems ${L.gems.map(g => +(g.mark.hp > 0)).join('')}`;
    };
  },
  [at, process.env.FLY_SHIP ?? ''],
);
await page.addStyleTag({ content: process.env.FLY_BARE ? 'body > *:not(#view){display:none !important}' : 'x{}' });
if (from) await page.evaluate(s => void pilot(s), from);
const began = Date.now();
let t = from;
for (let i = 0; t <= to; i++) {
  const cost = await page.evaluate(() => (game.draw(), `${Math.round(game.renderer.info.render.triangles / 1000)}k ${game.renderer.info.render.calls}`));
  await page.screenshot({ path: path.join(out, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 90 });
  if (!film || i % (film * 2) === 0) console.log(t.toFixed(1), cost, await page.evaluate(() => said()));
  // whole steps of a 60th, so that none of the film's pictures drifts
  const n = Math.round((i + 1) * every * 60) - Math.round(i * every * 60);
  await page.evaluate(n => void pilot(n / 60), n);
  t += every;
}
const broken = await page.evaluate(() => window.broken ?? []);
if (broken.length) console.log('  shaders: ' + [...new Set(broken)].join('\n'));
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
await browser.close();
site.stop();
if (film) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(film), '-i', path.join(out, '%04d.jpg'), '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', out + '.mp4']);
console.log(`${Math.round((Date.now() - began) / 1000)} s`);
process.exit();
