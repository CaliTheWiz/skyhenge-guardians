/* The passage behind a portal: that the next world is built in it piece by piece and comes out the same as in one go, that the picture is all light
   when you leave it, that the ship stays in sight and answers, and that you can pause there and go away. */
import { check, openGame, run, shot } from './lib.mjs';

const won = () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge"],"times":{}}'),
  enter = (page, id) =>
    page.evaluate(async id => {
      await game.fetch(id);
      game.going = id;
      game.tick(1 / 60);
    }, id),
  /** Gives the page `tally`, which says what the desert is made of, in short: every mesh with its corners, added up. It has to be asked before the desert is drawn, as the
      game keeps no copy of most of it after that (`dress` in src/bake.ts). */
  count = page =>
    page.evaluate(() => {
      window.tally = () => {
        const out = [];
        game.sand.gorge.root.traverse(o => {
          const g = o.geometry;
          if (!g) return;
          const sums = Object.entries(g.attributes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([n, a]) => {
            let q = 0;
            for (let i = 0; i < a.array.length; i += 7) q = (q * 31 + Math.round(a.array[i] * 100)) % 1e9;
            return n + a.count + ':' + q;
          });
          out.push(o.type + (o.count ?? '') + sums.join());
        });
        return out;
      };
    });

export default async ({ browser, url }) => {
  await Promise.all([
    (async () => {
      const { page, context, errors } = await openGame(browser, url, { w: 480, h: 270, before: won });
      await page.evaluate(() => game.goHome());
      await run(page, 30);
      await enter(page, 'sandhenge');
      await count(page);
      const way = await page.evaluate(async () => {
        const p = game.passage,
          out = { on: p.on, stage: game.stage, hud: document.body.classList.contains('passing'), ticks: 0, half: 0, blank: 0, unseen: 0 },
          shaders = () => game.renderer.info.programs.length;
        let had = 0; // the shaders there were before the step that came out on the other side
        while (game.stage === 'home' && out.ticks < 5000) {
          out.blank = p.blank;
          had = shaders();
          game.tick(1 / 60);
          out.ticks++;
          if (game.works.sandhenge) out.half++; // begun, and not done
          else if (game.sand) window.first ??= tally();
          if (out.ticks % 20 === 0) await new Promise(r => setTimeout(r));
        }
        game.draw();
        out.built = shaders() - had;
        game.scene.traverse(o => (out.unseen += (o.isMesh || o.isPoints) && !game.readying.known.has(o) ? 1 : 0));
        return { ...out, after: game.stage, level: game.level, lens: game.camera.layers.mask, off: !p.on && !p.root.visible, clear: !document.body.classList.contains('passing'), haze: game.haze };
      });
      check(way.on && way.stage === 'home' && way.hud, 'a portal leads into the passage, with no gauges over it ' + JSON.stringify(way));
      check(way.half > 20 && way.after === 'away' && way.level === 'sandhenge', `the desert is built there in ${way.half} pictures`);
      check(way.blank === 1 && way.haze > 1.09, 'the last picture of it and the first of the desert are nothing but light');
      check(!way.unseen, 'and by then everything has been handed to the graphics chip');
      check(way.built < 1, `arriving builds no shaders, which would hold the game up for seconds: ${way.built}`);
      check(way.lens === 1 && way.off && way.clear, 'nothing of the passage is left');
      const other = await openGame(browser, url, { w: 480, h: 270, before: won });
      await other.page.evaluate(() => (game.goHome(), game.fetch('sandhenge')));
      await run(other.page, 30);
      await count(other.page);
      const [a, b] = [await page.evaluate(() => first), await other.page.evaluate(() => (game.build('sandhenge', Infinity), tally()))],
        odd = a.findIndex((q, i) => q !== b[i]);
      check(a.length > 200 && a.length === b.length && odd < 0, `piece by piece it is the same desert as in one go: ${a.length} meshes` + (odd < 0 ? '' : ` ${a[odd]} / ${b[odd]}`));
      await other.context.close();
      // Starhenge paints its haze with shaders of its own, which no drawing ahead of time sees
      const space = await openGame(browser, url, { w: 480, h: 270, before: won });
      await space.page.evaluate(() => game.goHome());
      await run(space.page, 30);
      await enter(space.page, 'starhenge');
      const met = await space.page.evaluate(async () => {
        const shaders = () => game.renderer.info.programs.length;
        let had = 0,
          n = 0;
        while (game.stage === 'home' && n < 5000) {
          had = shaders();
          game.tick(1 / 60);
          if (++n % 20 === 0) await new Promise(r => setTimeout(r));
        }
        game.draw();
        return { level: game.level, built: shaders() - had };
      });
      check(met.level === 'starhenge' && met.built < 1, `nor does arriving in Starhenge: ${met.built}`);
      await space.context.close();
      // the second time there is nothing to wait for
      await page.evaluate(() => (game.toTitle(), game.goHome()));
      await run(page, 5);
      await enter(page, 'sandhenge');
      const again = await page.evaluate(() => {
        let n = 0;
        while (game.stage === 'home' && n < 5000) (game.tick(1 / 60), n++);
        return n / 60;
      });
      check(again > 1 && again < 2.3, `the next time through takes ${again.toFixed(1)} s`);
      check(!errors.length, 'no errors ' + errors);
      await context.close();
    })(),
    (async () => {
      for (const [w, h, phone] of [[844, 390, true], [390, 844, true], [1280, 720, false]]) {
        const { page, context, errors } = await openGame(browser, url, { w, h, phone, before: won });
        await page.evaluate(() => game.goHome());
        await run(page, 60);
        await enter(page, 'sandhenge');
        const seen = await page.evaluate(() => {
          const out = [],
            at = () => {
              const p = game.skiff.root.position.clone().project(game.camera);
              return [p.x, p.y];
            },
            p = game.passage,
            real = p.ready;
          // held open for as long as this takes
          Object.defineProperty(p, 'ready', { get: () => false, set: () => {}, configurable: true });
          for (const keys of [['KeyW'], ['KeyA'], ['KeyD'], ['Space'], []]) {
            game.keys.clear();
            keys.forEach(k => game.keys.add(k));
            for (let i = 0; i < 70; i++) {
              game.tick(1 / 60);
              out.push(at());
            }
          }
          delete p.ready;
          p.ready = real;
          const q = out.map(v => v[0]);
          return { x: [Math.min(...q), Math.max(...q)], y: [Math.min(...out.map(v => v[1])), Math.max(...out.map(v => v[1]))], left: q[139], right: q[209] };
        });
        check(Math.max(...seen.x.map(Math.abs)) < 0.8 && seen.y[0] > -0.8 && seen.y[1] < 0.2, `${w}x${h}: the ship stays well inside the picture ` + JSON.stringify(seen));
        check(seen.left < -0.05 && seen.right > 0.05, `${w}x${h}: and goes where it is pushed`);
        await shot(page, `passage-${w}`);
        if (w === 1280) {
          // away from the middle of it
          await page.evaluate(() => game.pause());
          check((await page.evaluate(() => game.state)) === 'PAUSED', 'it can be paused');
          await page.evaluate(() => game.resume());
          await run(page, 3);
          check(await page.evaluate(() => game.passage.on && game.state === 'PLAYING'), 'and goes on from there');
          await page.evaluate(() => (game.pause(), game.toTitle()));
          await run(page, 5);
          check(await page.evaluate(() => !game.passage.on && game.state === 'TITLE' && game.camera.layers.mask === 1 && !document.body.classList.contains('passing')), 'leaving for the menu ends it');
          await page.evaluate(() => game.goHome());
          await run(page, 5);
          check(await page.evaluate(() => game.stage === 'home' && !game.passage.on && !game.going), 'and home is as it was');
        }
        check(!errors.length, 'no errors ' + errors);
        await context.close();
      }
    })(),
  ]);
};
