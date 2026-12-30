/* The graphics setting, and the skipping of whatever is out of sight.
   The second half draws the same moment twice, once as a player gets it and once with nothing skipped. Any difference is a hole in
   the world. */
import { check, openGame, reopen, run } from './lib.mjs';

const now = page =>
    page.evaluate(() => ({
      on: game.graphics,
      wide: game.canvas.width,
      tier: game.tier,
      ticked: [...document.querySelectorAll('.gfx:not(.helm) button[aria-checked="true"]')].map(e => e.dataset.k).join(),
      saved: localStorage.getItem('skyhenge-graphics'),
    })),
  slow = (page, ms, frames) =>
    page.evaluate(([ms, n]) => {
      for (let i = 0; i < n; i++) game.adapt(ms);
    }, [ms, frames]);

/** Where to look from: checkpoint, frames to play first, then how far to turn, where to look up or down, and a place to stand. */
const VIEWS = {
  'the start menu': null,
  canyon: ['', 90],
  'canyon, looking back': ['', 5, 2.6, 0.1],
  'canyon, looking up': ['', 5, 1, 1.2],
  'just under the clouds': ['', 5, 1.5, 0.4, [60, -44, 40]],
  'the dragon': ['keeper', 420],
  islands: ['islands', 60],
  'islands, looking down': ['islands', 5, 2, -1.1, [40, 90, 60]],
  'down an opening': ['islands', 5, 0.4, -1.35, 'well'],
  'canyon, up through the openings': ['islands', 5, 0.8, 0.9, [30, -85, -20]],
  'the Titan': ['warden', 400],
};

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 390, h: 844, phone: true, seed: 3 });
  let s = await now(page);
  const auto = s.wide;
  check(s.on === 'auto' && s.ticked === 'auto,auto', 'it starts on Auto, in both places it can be set');
  await slow(page, 34, 100);
  s = await now(page);
  check(s.tier === 1, 'on Auto, three slow seconds step it down once');

  await page.evaluate(() => game.start());
  await run(page, 5);
  await page.evaluate(() => game.pause());
  await page.waitForTimeout(400);
  const wide = {};
  for (const k of ['low', 'medium', 'high']) {
    await page.tap(`#pause [data-k="${k}"]`);
    await run(page, 1);
    s = await now(page);
    wide[k] = s.wide;
    check(s.on === k && s.ticked === `${k},${k}` && s.saved === k, `${k} can be tapped on the pause screen, and is kept`);
  }
  check(wide.low < wide.medium && wide.medium < wide.high, `each draws finer than the last: ${Object.values(wide).join(', ')} points across`);
  await page.evaluate(() => game.resume());
  await slow(page, 60, 400);
  check((await now(page)).wide === wide.high, 'a setting the player chose is left alone, however slow it gets');
  await reopen(page);
  s = await now(page);
  check(s.on === 'high' && s.wide === wide.high && s.ticked === 'high,high', 'it is still on after closing the game');
  await page.evaluate(() => game.menu.open('settings'));
  await page.tap('#tOptions [data-k="auto"]');
  s = await now(page);
  check(s.on === 'auto' && s.wide === auto && s.tier === 0, 'Auto can be tapped in the settings, and starts afresh');

  // small pictures are enough to find something missing, and quick to draw
  await page.setViewportSize({ width: 240, height: 420 });
  await page.evaluate(() => (game.toTitle(), game.resize()));
  for (const [name, view] of Object.entries(VIEWS)) {
    const r = await page.evaluate(view => {
      if (view) {
        const [at, frames, turn = 0, pitch = null, spot = null] = view;
        game.checkpoint = at ? { ship: game.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at } : null;
        game.start(!!at);
        for (let i = 0; i < frames; i++) game.tick(1 / 60);
        const well = game.world.wells[0];
        if (spot) game.skiff.pos.set(...(spot === 'well' ? [well.x + 6, 12, well.y + 6] : spot));
        game.rig.yaw += turn;
        for (let i = 0; i < 12; i++) {
          if (pitch !== null) game.rig.pitch = pitch;
          game.tick(1 / 60);
        }
      }
      const gl = game.renderer.getContext(),
        { width: w, height: h } = game.canvas,
        take = () => {
          game.draw();
          const px = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          return [px, game.renderer.info.render.triangles];
        },
        [some, few] = (take(), take()), // twice, because the first picture after a jump is blurred by the turn
        was = [];
      game.sight.all = true;
      game.scene.traverse(o => {
        was.push([o, o.frustumCulled, o.perObjectFrustumCulled]);
        o.frustumCulled = false;
        if (o.isBatchedMesh) o.perObjectFrustumCulled = false;
      });
      const [all, many] = take();
      game.sight.all = false;
      for (const [o, a, b] of was) {
        o.frustumCulled = a;
        if (o.isBatchedMesh) o.perObjectFrustumCulled = b;
      }
      let off = 0;
      for (let i = 0; i < all.length; i += 4) if (Math.max(Math.abs(all[i] - some[i]), Math.abs(all[i + 1] - some[i + 1]), Math.abs(all[i + 2] - some[i + 2])) > 12) off++;
      return { off, of: w * h, few, many };
    }, view);
    check(r.off <= r.of * 0.0005, `${name}: nothing missing with ${Math.round(100 - (r.few / r.many) * 100)}% of the triangles skipped (${r.off} of ${r.of} points differ)`);
  }
  // a point that is no number at all, which a phone shows as black, takes the look of those beside it. Here every eighth row of the picture is made of them
  const rows = await page.evaluate(() => {
    const { composer, renderer } = game,
      to = composer.renderTarget1,
      w = Math.floor(to.width),
      h = Math.floor(to.height),
      data = new Uint16Array(w * h * 4).map((_, i) => (i % 4 === 3 ? 0x3c00 : Math.floor(i / 4 / w) % 8 === 4 ? 0x7e00 : 0x3800)),
      texture = Object.assign(composer.renderTarget2.texture.clone(), { image: { data, width: w, height: h }, isDataTexture: true, isRenderTargetTexture: false });
    texture.needsUpdate = true;
    composer.passes.find(p => p.material?.fragmentShader.includes('tGlow')).render(renderer, to, { texture });
    const out = new Uint16Array(4 * h);
    renderer.readRenderTargetPixels(to, w >> 1, 0, 1, h, out);
    renderer.setRenderTarget(null);
    return { bad: out[4 * 12], good: out[4 * 14] };
  });
  check(rows.good > 0x3000 && Math.abs(rows.bad - rows.good) < 0x100, `a point that came out as no number at all is filled in from those beside it ${JSON.stringify(rows)}`);
  check(!errors.length, 'no errors ' + errors.join(' | '));
  await context.close();
};
