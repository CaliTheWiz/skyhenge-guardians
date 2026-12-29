/* What each part of a run asks of a phone, for comparing two versions of the game. Takes about a minute.

   node tests/speed.mjs                   as an upright iPhone, before Auto has lowered anything
   SPEED_LEVEL=low node tests/speed.mjs   on one graphics setting: low, medium or high
   SPEED_ONLY=canyon,desert               only some parts
   BUILD_DIR=/some/older/build SPEED_KEEP=1   a build that is already there

   It checks nothing. The counts are exact and are what to go by: triangles, draws, and kilobytes sent to the graphics chip for
   each picture. The milliseconds come from drawing in software, so they only say which of two versions has less to draw. */
import { build, openBrowser, openGame, serve } from './lib.mjs';

const PARTS = { menu: null, canyon: ['', 150], dragon: ['keeper', 420], islands: ['islands', 240], titan: ['warden', 520], home: ['home', 90], desert: ['sand', 700], wood: ['wood', 30] },
  only = process.env.SPEED_ONLY?.split(','),
  level = process.env.SPEED_LEVEL;

if (!process.env.SPEED_KEEP) build();
const browser = await openBrowser(),
  site = await serve(),
  { page, errors } = await openGame(browser, site.url, { w: 390, h: 844, phone: true, seed: 1, scale: 3, desert: true });
if (level) await page.evaluate(k => game.setGraphics(k), level);
for (const [name, part] of Object.entries(PARTS)) {
  if (only && !only.includes(name)) continue;
  const r = await page.evaluate(part => {
    if (part?.[0] === 'home') {
      game.progress.beat('skyhenge');
      game.goHome();
      for (let i = 0; i < part[1]; i++) game.tick(1 / 60);
    } else if (part?.[0] === 'wood') {
      game.progress.beat('skyhenge');
      game.intoWood();
      for (let i = 0; i < part[1]; i++) game.tick(1 / 60);
    } else if (part?.[0] === 'sand') {
      game.goSand(true);
      game.sand.gorge.jump(part[1]);
      game.sand.gorge.place(part[1], 0, 14, game.skiff.pos);
      for (let i = 0; i < 30; i++) game.tick(1 / 60);
    } else if (part) {
      game.checkpoint = part[0] ? { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: part[0] } : null;
      game.start(!!part[0]);
      for (let i = 0; i < part[1]; i++) game.tick(1 / 60);
    }
    const gl = game.renderer.getContext(),
      send = gl.bufferSubData,
      done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)), // waits for the picture to be finished
      time = [];
    let bytes = 0;
    game.draw();
    done();
    gl.bufferSubData = function (...a) {
      bytes += a.length > 4 ? a[4] * a[2].BYTES_PER_ELEMENT : a[2].byteLength;
      return send.apply(gl, a);
    };
    for (let i = 0; i < 5; i++) {
      game.tick(1 / 60);
      const from = performance.now();
      game.draw();
      done();
      time.push(performance.now() - from);
    }
    delete gl.bufferSubData;
    const { triangles, calls } = game.renderer.info.render,
      { width, height } = game.canvas;
    return `${String(Math.round(triangles / 1000)).padStart(4)}k triangles ${String(calls).padStart(4)} draws ${String(Math.round(bytes / 5120)).padStart(4)} KB sent ${String(Math.round(time.sort((a, b) => a - b)[2])).padStart(5)} ms at ${width} x ${height}`;
  }, part);
  console.log(name.padEnd(8), r);
}
if (errors.length) console.log(errors.join('\n'));
await browser.close();
site.stop();
process.exit();
