/* The two planets in each other's sky. Starhenge's world is seen from Skyhenge, with its storm until that is won, and home's planet is seen from Starhenge, straight the other way, with
   the void on the lands that are not won yet. And nothing of Skyhenge itself is left standing out there. */
import { check, openGame } from './lib.mjs';

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 320, h: 240, seed: 3, before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","sandhenge"]}') });
  await page.evaluate(() => {
    const g = game,
      c = g.camera,
      gl = g.renderer.getContext();
    window.shoot = (way, from) => {
      c.clearViewOffset();
      c.fov = 50;
      if (from) c.position.set(...from);
      c.up.set(0, 1, 0);
      c.lookAt(c.position.clone().add({ x: way[0], y: way[1], z: way[2] }));
      c.updateProjectionMatrix();
      c.updateMatrixWorld();
      for (const k of ['uVeil', 'uFast']) g.grade.uniforms[k].value = 0;
      g.draw();
      g.draw();
      const { width: W, height: H } = g.canvas,
        px = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    window.odd = (a, b, by = 12) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > by) n++;
      return n / (a.length / 4);
    };
    window.bare = f => {
      // only the sky, whatever stands before it
      const was = [];
      g.scene.traverse(o => o.isMesh && o.renderOrder !== 20 && (was.push([o, o.layers.mask]), (o.layers.mask = 0)));
      const r = f();
      for (const [o, m] of was) o.layers.mask = m;
      return r;
    };
  });
  const WAY = [0.224, 0.284, -0.932];
  const home = await page.evaluate(way => {
    const g = game,
      { afar, skyMat } = g.world,
      look = skyMat.uniforms.uAfar.value,
      from = [-2, 60, 200],
      shows = () => {
        const a = shoot(way, from);
        look.x = 0;
        const b = shoot(way, from);
        look.x = 1;
        return odd(a, b);
      },
      out = {};
    g.goHome();
    for (let i = 0; i < 30; i++) g.tick(1 / 60);
    out.storm = look.y;
    bare(() => {
      out.home = shows();
      const a = shoot(way, from);
      afar.hold(true);
      out.change = odd(a, shoot(way, from));
      out.awake = shows();
    });
    out.real = shows(); // with the islands in front
    g.progress.beat('starhenge');
    g.goHome();
    out.back = [look.y];
    for (const s of [5, 5]) {
      for (let i = 0; i < s * 60; i++) g.world.update(1 / 60);
      out.back.push(+look.y.toFixed(2));
    }
    g.goHome();
    out.again = look.y;
    g.toTitle();
    g.start();
    for (let i = 0; i < 20; i++) g.tick(1 / 60);
    g.world.dive(60);
    for (const u of [g.world.fog.color]) u.g = 0;
    skyMat.uniforms.uDeep.value = 0;
    out.run = bare(shows);
    return out;
  }, WAY);
  check(home.home > 0.03 && home.awake > 0.03, `Starhenge's world is in the sky of home (${(home.home * 100).toFixed(1)}% of the view in its storm, ${(home.awake * 100).toFixed(1)}% without)`);
  check(home.real > 0.02, `and shows from where you come home to, with the islands before it: ${(home.real * 100).toFixed(1)}%`);
  check(home.storm === 1 && home.change > 0.01, `it has its storm until the whale is free, and looks another world after that (${(home.change * 100).toFixed(1)}% of the view)`);
  check(home.back[0] === 1 && home.back[1] > 0 && home.back[1] < 1 && home.back[2] === 0 && home.again === 0, `the storm is seen to go when you come home from winning there, and only then ${home.back} ${home.again}`);
  check(home.run > 0.02, `it is there in the eclipse too: ${(home.run * 100).toFixed(1)}%`);

  const star = await page.evaluate(async way => {
    const g = game,
      back = way.map(v => -v),
      out = {};
    await g.fetch('starhenge');
    g.go('starhenge');
    for (let i = 0; i < 60; i++) g.tick(1 / 60);
    // whatever of Skyhenge is still drawn
    g.draw();
    out.left = g.world.outside.filter(o => o.visible).length;
    const from = [0, 4000, -4000],
      land = g.world.planet,
      look = () => bare(() => shoot(back, from)),
      a = look();
    let globe;
    g.scene.traverse(o => o.material?.uniforms?.uGlobe && (globe = o.material.uniforms.uGlobe));
    const page = globe.value;
    globe.value = null;
    out.shows = odd(a, look());
    globe.value = page;
    // the same with a land more in the void's hands
    const { done } = g.progress;
    g.progress.done = id => id !== 'sandhenge' && done.call(g.progress, id);
    g.lands.starhenge.sees();
    out.stain = odd(a, look());
    g.progress.done = done;
    g.lands.starhenge.sees();
    out.same = odd(a, look());
    out.open = land.open;
    g.goHome();
    g.tick(1 / 60);
    g.draw();
    out.home = g.world.outside.filter(o => o.visible).length;
    return out;
  }, WAY);
  check(star.shows > 0.1, `home's planet stands in the sky of Starhenge, straight the other way: ${(star.shows * 100).toFixed(0)}% of the view`);
  check(star.stain > 0.005 && star.same < 0.001, `with the void on the lands it still has (${(star.stain * 100).toFixed(1)}% of the view for the desert), and not on others (${(star.same * 100).toFixed(2)}%)`);
  check(star.left === 0 && star.home > 50, `nothing of Skyhenge is left standing out there, and all of it is back at home ${star.left} ${star.home}`);
  check(!errors.length, 'no errors' + (errors.length ? ': ' + errors[0] : ''));
  await context.close();
};
