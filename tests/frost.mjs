/* Pictures of Icehenge, for judging its ice, sea and sky by eye. It checks nothing.

   node tests/frost.mjs                      every place, sideways on a phone, into shots/frost/
   FROST=gate1,ring node tests/frost.mjs     only some. A number is that far along, from the ship's own lens
   FROST=470:40:9:0.4:-0.1:3                 s:a:y:yaw:pitch, after the ship has hung about a little before there for so many seconds
   FROST=2640:0:-30:0:-0.1:0:1               the same from the ship's own lens, here under the ice. FROST_PRE='L.deep…' is done before it goes there
   FROST_SIZE=390x844 FROST_SCALE=2          another size, or sharper
   FROST_JS='L.coral.root.visible = false'   something to change first, to see what it does. Several, with || between, are several pictures
   FROST_KEEP=1                              of the build that is already there */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, build, openBrowser, openGame, serve } from './lib.mjs';

/** Where the lens is: `s` metres along, `a` to the right, `y` over the sea, and which way it looks. */
const PLACES = {
  start: { s: 0, a: 0, y: 34 },
  arch: { s: 455, a: 0, y: 22 },
  waves: { s: 690, a: 10, y: 30 },
  curl: { s: 735, a: -18, y: 24 },
  gate1: { s: 1400, a: 0, y: 40 },
  floes: { s: 1660, a: 0, y: 26 },
  floes2: { s: 2240, a: 20, y: 40 },
  gate2: { s: 2745, a: 0, y: 40 },
  walls: { s: 2985, a: 0, y: 34 },
  walls2: { s: 3640, a: 10, y: 50 },
  gate3: { s: 4060, a: 0, y: 40 },
  thin: { s: 4300, a: 0, y: 30 },
  ring: { s: 5050, a: 0, y: 44 },
  high: { s: 1620, a: 0, y: 130, pitch: -0.35 },
  ice: { s: 2160, a: 60, y: 9, yaw: -0.6, pitch: -0.1 },
  down: { s: 240, a: 0, y: 22, pitch: -0.9 },
};
const pose = v => {
  const s = game.skiff,
    c = game.camera,
    F = game.lands.icehenge.field,
    k = Math.min(1, Math.max(0, (v.s - 200) / 700)),
    e = Math.min(1, Math.max(0, (5300 - v.s) / 800)),
    sm = t => t * t * (3 - 2 * t),
    x = sm(k) * sm(e) * (86 * Math.sin(v.s / 610) + 38 * Math.sin(v.s / 263 + 1)) + (v.a ?? 0),
    { yaw = 0, pitch = -0.04 } = v;
  s.damage = () => false;
  if (v.pre) new Function('game', 'L', 'F', v.pre)(game, game.lands.icehenge, F);
  for (let i = 0; i < (v.wait ?? 0) * 60; i++) {
    s.pos.set(x, 240 + Math.max(v.y, 40 * (v.y > 0)), -2400 - v.s + 110);
    s.vel.set(0, 0, 0);
    game.tick(1 / 60);
  }
  s.pos.set(x, 240 + v.y, -2400 - v.s);
  s.vel.set(0, 0, 0);
  s.yaw = game.rig.yaw = game.inp.yaw = yaw;
  game.rig.pitch = game.inp.pitch = pitch;
  game.rig.snap = true;
  game.tick(1 / 60);
  s.pos.set(x, 240 + v.y, -2400 - v.s);
  game.rig.snap = true;
  game.lands.icehenge.furrows.clear(); // (it has not flown here)
  game.tick(1 / 600);
  // (the lamp and the lens come to rest)
  for (let i = 0; i < (v.own ? 40 : 0); i++) {
    s.pos.set(x, 240 + v.y, -2400 - v.s);
    s.vel.set(0, 0, 0);
    game.tick(1 / 60);
  }
  if (!v.own) {
    c.position.set(x, 240 + v.y, -2400 - v.s);
    c.rotation.set(pitch, yaw, 0, 'YXZ');
    c.updateMatrixWorld();
    s.root.visible = false;
    F.ice.update(c.position, 760);
    F.sea.position.x = x;
  }
  if (v.js) new Function('game', 'L', 'F', v.js)(game, game.lands.icehenge, F);
  game.haze = 0;
  game.grade.uniforms.uVeil.value = 0;
  game.grade.uniforms.uFast.value = 0;
  const gl = game.renderer.getContext(),
    done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)),
    time = [];
  for (let i = 0; i < 3; i++) {
    done();
    const from = performance.now();
    game.draw();
    done();
    time.push(performance.now() - from);
  }
  const { triangles, calls } = game.renderer.info.render;
  s.root.visible = true;
  return `${Math.round(triangles / 1000)}k triangles, ${calls} draws, ${Math.round(Math.min(...time))} ms`;
};

const out = path.join(SHOTS, process.env.FROST_OUT ?? 'frost'),
  names = process.env.FROST?.split(',') ?? Object.keys(PLACES),
  [w, h] = (process.env.FROST_SIZE ?? '844x390').split('x').map(Number);
if (!process.env.FROST_KEEP) build();
fs.mkdirSync(out, { recursive: true });
const browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w, h, phone: !process.env.FROST_PC, seed: 3, scale: Number(process.env.FROST_SCALE) || 1.5, sharp: true });
// a shader that does not compile draws nothing at all and says nothing
await page.evaluate(() => {
  game.renderer.debug.checkShaderErrors = true;
  game.renderer.debug.onShaderError = (gl, p, v, f) => (window.broken ??= []).push((gl.getShaderInfoLog(v) || gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)).slice(0, 400));
});
const took = await page.evaluate(async () => {
  const from = performance.now();
  await game.fetch('icehenge');
  return performance.now() - from;
});
console.log(`  loaded in ${Math.round(took)} ms`);
await page.evaluate(() => {
  game.go('icehenge');
  for (let i = 0; i < 90; i++) game.tick(1 / 60);
});
await page.addStyleTag({ content: 'body > *:not(#view){display:none !important}' });
for (const n of names) {
  const [s, a, y, yaw, pitch, wait, own] = n.split(':').map(Number),
    v = PLACES[n] ?? (n.includes(':') ? { s, a, y, yaw, pitch, wait, own } : { s, a: 0, y: 24, own: 1 });
  for (const [i, js] of (process.env.FROST_JS ?? '').split('||').entries()) {
    const said = await page.evaluate(pose, { ...v, js, pre: process.env.FROST_PRE });
    await page.screenshot({ path: path.join(out, n.replaceAll(':', '_') + (i ? '-' + i : '') + '.jpg'), type: 'jpeg', quality: 90 });
    console.log(`  ${n.padEnd(8)} ${said}`);
  }
}
const broken = await page.evaluate(() => window.broken ?? []);
if (broken.length) console.log('  shaders: ' + [...new Set(broken)].join('\n'));
if (errors.length) console.log('  errors: ' + [...new Set(errors)].join(' | ').slice(0, 1500));
await browser.close();
site.stop();
process.exit();
