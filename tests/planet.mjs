/* The planet under home. It is only there at home and over the clouds, it shows past their edge from high up, nothing of the canyon shows through the gaps, and the
   void lies on the lands of the worlds that are not won yet. */
import { check, openGame } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 320, h: 240, seed: 3, fresh: true });
  const r = await page.evaluate(() => {
    const g = game,
      w = g.world,
      P = w.planet,
      c = g.camera,
      gl = g.renderer.getContext(),
      stain = () => [...w.skyMat.uniforms.uStain.value.toArray()].map(v => +v.toFixed(2)),
      shoot = (from, turn, tip) => {
        c.clearViewOffset();
        c.fov = 60;
        c.position.set(...from);
        c.rotation.set(tip, turn, 0, 'YXZ');
        c.updateProjectionMatrix();
        c.updateMatrixWorld();
        w.dive(c.position.y);
        for (const k of ['uVeil', 'uFast']) g.grade.uniforms[k].value = 0;
        g.draw();
        g.draw();
        const { width: W, height: H } = g.canvas,
          px = new Uint8Array(W * H * 4);
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return px;
      },
      /** The share of dots that two pictures don't agree on. */
      odd = (a, b, by = 12) => {
        let n = 0;
        for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > by) n++;
        return n / (a.length / 4);
      },
      out = {};
    const first = P.open;
    while (P.paint(g.renderer));
    g.checkpoint = { ship: g.ship, broken: [], score: 0, left: 0, spent: 0, flow: 1, at: 'islands' };
    g.start(true);
    for (let i = 0; i < 10; i++) g.tick(1 / 60);
    out.before = [first, P.open];

    g.progress.beat('skyhenge');
    g.goHome();
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    out.home = [P.open, stain()];
    // out over the edge toward the desert, high up
    const east = [[60, 182, 60], -1, -0.22];
    const held = shoot(...east);
    P.hold(id => id === 'sandhenge', null);
    const freed = shoot(...east);
    P.part(0);
    out.shows = odd(freed, shoot(...east));
    P.part(1);
    out.stain = odd(held, freed);

    // looking out and down from the edge of home, all the way round, with the canyon there and without it: no telling them apart
    const low = [];
    g.scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position) return;
      o.geometry.boundingBox ?? o.geometry.computeBoundingBox();
      o.updateWorldMatrix(true, false);
      if (o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).max.y < -44) low.push(o);
    });
    out.low = low.length;
    out.through = out.missing = 0;
    for (let i = 0; i < 12; i++) {
      const turn = (i / 12) * Math.PI * 2,
        at = [[-Math.sin(turn) * 330, i % 2 ? 195 : 60, -Math.cos(turn) * 330 - 45], turn, i % 2 ? -0.9 : -0.35],
        a = shoot(...at),
        was = low.map(o => o.layers.mask);
      for (const o of low) o.layers.mask = 0;
      const b = shoot(...at);
      low.forEach((o, k) => (o.layers.mask = was[k]));
      out.through = Math.max(out.through, odd(a, b));
      // and with nothing skipped for being out of sight
      const kept = [];
      g.sight.all = true;
      g.scene.traverse(o => o.frustumCulled && (kept.push(o), (o.frustumCulled = false)));
      out.missing = Math.max(out.missing, odd(a, shoot(...at)));
      g.sight.all = false;
      for (const o of kept) o.frustumCulled = true;
    }
    w.dive(-70);
    out.under = P.open;
    w.dive(60);

    // the desert has been won, and you come home from it
    g.progress.beat('sandhenge');
    g.goHome();
    out.back = [stain()];
    for (const s of [4, 8]) {
      for (let i = 0; i < s * 60; i++) w.update(1 / 60);
      out.back.push(stain());
    }
    g.goHome();
    out.again = stain();
    g.toTitle();
    out.menu = P.open;
    g.start();
    out.run = P.open;
    return out;
  });
  check(r.before.every(k => k === 0), 'there is no planet before Skyhenge is won ' + r.before);
  check(r.home[0] === 1 && r.home[1].join() === '1,1,1,1', 'at home it is there, and the void still holds every land on it ' + JSON.stringify(r.home));
  check(r.shows > 0.12, `from high up it fills ${(r.shows * 100).toFixed(0)}% of the view`);
  check(r.stain > 0.01, `the void on the desert can be seen from there: ${(r.stain * 100).toFixed(1)}% of the view`);
  check(r.low > 4 && r.through < 0.001, `nothing of the canyon shows through the gaps in the clouds (${r.low} pieces of it, ${(r.through * 100).toFixed(2)}% of the view at worst)`);
  check(r.missing <= 0.0005, `what is skipped for being out of sight is not missed (${(r.missing * 100).toFixed(3)}% of the view at worst)`);
  check(r.under === 0, 'under the clouds they are as they always were');
  const [now, mid, end] = r.back;
  check(now[0] === 1 && mid[0] > 0 && mid[0] < 1 && end[0] === 0 && end.slice(1).join() === '1,1,1', 'the void is seen to let go of the desert when you come home from winning it, and of nothing else ' + JSON.stringify(r.back));
  check(r.again.join() === '0,1,1,1', 'and the next time it is gone from the start ' + r.again);
  check(r.menu === 1 && r.run === 0, `the menu of a save with a home shows it, and a run doesn't ${r.menu} ${r.run}`);
  check(!errors.length, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
  await context.close();
};
