/* Opens every screen at real iPhone sizes, notch and Safari bars included, and measures: nothing may overlap, spill out of
   its box or leave the safe area. Plain width-by-height tests miss these. Desktop sizes get the same checks. */
import { check, controller, openGame, run, shot } from './lib.mjs';

// name, width, height, then safe area: sides, top, bottom. GitHub deals them out in turn over its machines (`layout:1/3`)
const PHONES = [
    ['se-sideways', 667, 325, 0, 0, 0],
    ['mini-sideways-safari', 812, 326, 50, 0, 21],
    ['15-sideways-safari', 852, 342, 59, 0, 21],
    ['15-sideways-app', 852, 393, 59, 0, 21],
    ['pro-sideways-app', 874, 402, 62, 0, 21],
    ['se-upright', 375, 548, 0, 0, 0],
    ['max-sideways-safari', 932, 379, 59, 0, 21],
    ['15-upright-safari', 393, 660, 0, 0, 0],
    ['15-upright-app', 393, 852, 0, 59, 34],
    ['max-upright-app', 430, 932, 0, 59, 34],
  ],
  DESKTOPS = [
    ['desktop-laptop', 1280, 720, 0, 0, 0],
    ['desktop-wide', 1920, 1080, 0, 0, 0],
  ];
/* Blocks that must never cover each other. Add yours here when you put something new on screen. */
const BLOCKS = [
    // title
    ['#pTap .logo', '#tap', '#rotate', '#mark', '#menu', '.page .bar-top', '#info', '#quick', '#ships', '#goSay', '#launch', '#over', '#spinHint', '#savesSay', '.slot', '.drop', '#book', '#shelf', '#thanks'],
    // in flight; #trick and #bomb are the desktop gauges, the rest of the buttons are for thumbs
    ['#clock', '#score', '#runes', '#boss', '#gems', '#goal', '#toast', '#won', '#lockHint', '#reticle', '#level', '#stick', '#aim', '#btnPause', '#btnTouch', '#dash', '#trick', '#bomb', '#power', '#btnFire', '#btnBoost', '#btnBomb', '#btnPower', '#lever', '#lever i', '#lever b', '#lever span', '#thrust', '#thrust i', '#thrust b', '#thrust span'],
  ],
  ROUND = ['#reticle', '#stick', '#aim', '#btnFire', '#btnBoost', '#btnBomb', '#btnPower', '#btnPause', '#btnTouch'];
/* Flaws you decide to live with for now, as [pattern, why]. They are printed but do not fail the run. */
const KNOWN = [];

const audit = (page, size) =>
  page.evaluate(
    ({ BLOCKS, ROUND, size: [, , , side, top, bottom] }) => {
      const out = [],
        safe = { l: side, r: innerWidth - side, t: top, b: innerHeight - bottom },
        seen = e => {
          for (let n = e; n; n = n.parentElement) {
            const s = getComputedStyle(n);
            if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return null;
          }
          const r = e.getBoundingClientRect();
          return r.width > 1 && r.height > 1 ? r : null;
        },
        /** Whether any of its words end outside it. Slanted shapes reach past their boxes on purpose, so only words count. */
        spills = (e, r) => {
          const words = document.createTreeWalker(e, NodeFilter.SHOW_TEXT),
            range = document.createRange();
          while (words.nextNode()) {
            const by = words.currentNode.parentElement;
            if (!words.currentNode.data.trim() || !seen(by)) continue;
            if (by !== e && getComputedStyle(by).textOverflow === 'ellipsis') continue; // cut short on purpose
            range.selectNodeContents(words.currentNode);
            for (const w of range.getClientRects()) if (w.left < r.left - 1 || w.right > r.right + 2) return true;
          }
          return false;
        },
        /** The box it scrolls in, if any: things may run past the screen there, because you can reach them. */
        scroller = e => {
          for (let n = e.parentElement; n; n = n.parentElement)
            if (/auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
          return null;
        };
      for (const e of document.querySelectorAll(['button,p,h2,dt,dd,li,label,input,.glass,.rows > *,.speed,#touch .ring', ...BLOCKS.flat()].join())) {
        const r = seen(e);
        if (!r || e.closest('#load')) continue;
        const name = (e.id ? '#' + e.id : e.matches('.card') ? '.card' : e.tagName.toLowerCase()) + ' "' + (e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 18) + '"',
          over = Math.ceil(Math.max(safe.t - r.top, r.bottom - safe.b));
        if (r.left < safe.l - 1 || r.right > safe.r + 1) out.push('off the side: ' + name);
        if (!scroller(e) && over > 1) out.push(`off the top or bottom by ${over} px: ${name}`);
        const s = getComputedStyle(e);
        if (spills(e, r) && s.display !== 'inline' && s.textOverflow !== 'ellipsis' && !/auto|scroll/.test(s.overflowX))
          out.push('text spills out: ' + name);
      }
      // a phone shows the whole of the forge's screen at once, with nothing to scroll to
      const forge = document.querySelector('#forge.on .card'),
        under = forge ? forge.scrollHeight - forge.clientHeight : 0;
      if (under > 1) out.push(`the forge has to be scrolled by ${under} px`);
      for (const group of BLOCKS) {
        const boxes = group.flatMap(q => {
          const e = [...document.querySelectorAll(q)].find(seen);
          let r = e && seen(e.matches('.stick') ? e.querySelector('.ring') : e); // a stick is only a point with a ring round it
          if (r && q === '#reticle') r = new DOMRect(r.x + 5, r.y + 5, r.width - 10, r.height - 10); // its corners are empty
          return r ? [[q, r, e]] : [];
        });
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const [p, a, e] = boxes[i],
              [q, b, f] = boxes[j],
              x = Math.min(a.right, b.right) - Math.max(a.left, b.left),
              y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top),
              nested = e.contains(f) || f.contains(e),
              // round buttons may share a corner of their boxes without touching
              apart =
                ROUND.includes(p) &&
                ROUND.includes(q) &&
                Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) > (a.width + b.width) / 2;
            if (x > 1 && y > 1 && !apart && !nested) out.push(`${p} and ${q} overlap by ${Math.round(x)} by ${Math.round(y)} px`);
          }
      }
      return [...new Set(out)];
    },
    { BLOCKS, ROUND, size },
  );

/** All of these sizes in one page, which is turned and stretched from one to the next at every screen. Opening the game and playing it up to
    each screen is what takes the time, so that is done once and not once for every size. */
const tour = async (browser, url, sizes) => {
    const phone = PHONES.includes(sizes[0]),
      { page, context, errors } = await openGame(browser, url, { w: sizes[0][1], h: sizes[0][2], phone, tap: true }),
      cdp = await context.newCDPSession(page),
      found = Object.fromEntries(sizes.map(([name]) => [name, []]));
    await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important}' });
    /** Turns the page to a size, and waits until the game has heard of it. */
    const fit = async ([name, w, h, side, top, bottom]) => {
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: side, right: side, top, bottom } });
      await page.setViewportSize({ width: w, height: h });
      const real = await page.evaluate(() => {
        // a message fades by itself on the real clock: it waits here, all there, until every size has been looked at
        for (const a of document.getElementById('toast').getAnimations()) if (a.playState === 'running') (a.pause(), (a.currentTime = 1200));
        dispatchEvent(new Event('resize'));
        return [innerWidth, innerHeight].join();
      });
      if (real !== [w, h].join()) throw new Error(`${name} came out as ${real}`);
      await run(page, 1);
    };
    /** Looks at every size. `least` is how much of the page's height has to be left clear for the ship. */
    const look = async (screen, least = 0) => {
      for (const size of sizes) {
        const [name] = size;
        await fit(size);
        const flaws = await audit(page, size);
        for (const f of flaws) found[name].push(`${screen}: ${f}`);
        if (flaws.length || !process.env.CI) await shot(page, `${name}-${screen}`); // GitHub only keeps pictures of what failed
        if (!least) continue;
        const v = await page.evaluate(() => (({ width, height }) => [width / innerWidth, height / innerHeight])(game.menu.view));
        if (v[0] < 0.2 || v[1] < least) found[name].push(`${screen}: only ${v.map(n => Math.round(n * 100) + '%').join(' by ')} is left clear for the ship`);
      }
    };
    const turn = async (go, screen, least) => {
      await page.evaluate(go);
      await look(screen, least);
    };
    await look('tap');
    await turn(() => game.menu.begin(), 'main', 0.26);
    await turn(() => game.menu.hangar(2, true), 'new', 0.2);
    // three saves with the longest words each can have: one with a run, one just begun, one that only has a win from long ago
    await page.evaluate(() => {
      localStorage.setItem('skyhenge-run', JSON.stringify({ map: 2, ship: 'vanguard', at: 'keeper', broken: [], score: 5000, left: 60, spent: 90, flow: 3 }));
      localStorage.setItem('skyhenge-2-ship', 'interceptor');
      localStorage.setItem('skyhenge-2-levels', '{"all":false,"first":"interceptor"}');
      localStorage.setItem('skyhenge-3-best', JSON.stringify({ time: 1171.25 }));
      game.menu.back();
    });
    await look('main-run');
    await turn(() => game.menu.open('saves'), 'saves');
    await turn(() => document.querySelector('.drop').click(), 'delete');
    await turn(() => game.menu.hangar(1), 'hangar-run', 0.2);
    await turn(() => game.menu.choose('interceptor'), 'hangar-other', 0.2);
    await turn(() => (game.menu.hangar(2), game.menu.choose('phantom'), game.dress('relic', true)), 'hangar-locked', 0.2);
    await turn(() => (game.menu.back(), game.menu.back(), document.getElementById('newGame').click()), 'replace');
    await turn(() => document.querySelector('.slot').click(), 'ask');
    await turn(() => (game.menu.open('main'), game.menu.open('settings')), 'options', 0.2);
    await page.click('#book > .tabs [data-k="controls"]');
    await look('controls');
    await turn(() => (game.menu.back(), game.menu.open('credits')), 'credits', 0.2);
    await turn(() => (game.menu.back(), game.menu.open('style')), 'style');
    await turn(() => (game.menu.back(), game.menu.open('collection')), 'worlds-dark', 0.2);
    await page.click('#shelf > .tabs [data-k="ships"]');
    await look('ships');
    await page.click('#shelf > .tabs [data-k="skins"]');
    await look('skins');
    // the widest name there can be, wherever one is shown
    await turn(() => (localStorage.setItem('skyhenge-name', '"WWWWWWWWWWWW"'), game.menu.back(), game.menu.open('main')), 'main-named', 0.26);
    await turn(() => document.getElementById('loadGame').click(), 'saves-named');
    await turn(() => game.menu.hangar(1), 'hangar-named');
    await turn(() => game.menu.open('name'), 'name');
    await page.evaluate(() => (localStorage.removeItem('skyhenge-run'), localStorage.removeItem('skyhenge-name')));
    // and one that has a home
    await page.evaluate(() => {
      localStorage.setItem('skyhenge-3-levels', '{"all":false,"beaten":["skyhenge"]}');
      game.menu.hangar(3);
    });
    await look('hangar-home');
    await page.evaluate(() => game.setHelm('plane'));
    await look('plane-hangar');
    await page.evaluate(() => (game.menu.open('settings'), game.menu.turn('controls')));
    await look('plane-controls');
    await page.evaluate(() => (game.menu.back(), game.setHelm('classic')));
    await turn(() => (game.shop.gain(400), document.getElementById('toForge').click()), 'hangar-forge');
    await page.evaluate(() => game.closeForge());
    await turn(() => (game.menu.back(), game.menu.back()), 'main-home', 0.26);
    await page.evaluate(() => {
      localStorage.setItem('skyhenge-3-run', JSON.stringify({ map: 2, ship: 'vanguard', at: 'keeper', broken: [], score: 5000, left: 60, spent: 90, flow: 3 }));
      game.menu.hangar(3);
      game.menu.choose('vanguard');
    });
    await look('hangar-home-run');
    await page.evaluate(() => {
      game.goHome();
      for (let i = 0; i < 40; i++) game.tick(1 / 60);
      const s = game.home.stands[4];
      game.skiff.pos.set(s.at.x, s.at.y, s.at.z + 16);
      game.tick(1 / 60);
      game.hud.toast('Halo. Swing it from side to side and its sail throws it on, faster each time', 9000);
    });
    await look('home');
    // the forge, with the longest words it has: each step of each ship, one done, one that costs too much
    await page.evaluate(() => {
      game.shop.gain(1100);
      game.shop.lend('fire'); // the fullest it gets: what both bosses lend stands under the upgrades
      game.shop.lend('sting');
      game.trade('vanguard');
      for (const [id, n] of [['shock', 1], ['ram', 3]]) for (let i = 0; i < n; i++) game.shop.buy(id);
      game.openForge();
    });
    await look('forge');
    // the Arrow's has a page for each kind: one path half done, one not begun
    await page.evaluate(() => {
      game.closeForge();
      game.pick('interceptor');
      for (const [kind, way, n] of [['gun', 'plume', 2], ['bomb', 'strike', 1]]) for (let i = 1; i <= n; i++) game.shop.take('interceptor', kind, way, i);
      game.openForge();
    });
    for (const k of ['gun', 'bomb', 'boost', 'boss']) {
      await page.evaluate(k => document.querySelector(`#forge [data-tab="${k}"]`)?.click(), k);
      await look('forge-' + k);
    }
    await page.evaluate(() => (game.closeForge(), game.askLesson()));
    await look('home-lesson');
    for (const kept of [false, true]) {
      await page.evaluate(k => {
        game.resume();
        Object.defineProperty(game, 'waiting', { value: k, configurable: true });
        game.askSky();
        delete game.waiting;
      }, kept);
      await look(kept ? 'home-again-kept' : 'home-again');
    }
    await page.evaluate(() => (game.resume(), game.pause()));
    await look('home-paused');
    await page.evaluate(() => {
      game.toTitle();
      game.takeSave(1);
      localStorage.removeItem('skyhenge-run');
    });
    // in flight, with the longest message the game shows
    await page.evaluate(() => {
      game.start();
      for (let i = 0; i < 60; i++) game.tick(1 / 60);
      game.shop.gain(1234);
      game.hud.toast('Hammer: hold the stick and it winds up. Let go and it skids to a stop', 9000);
      // runes show for a moment only, so they are held there
      game.hud.runes(1234);
      for (const a of document.getElementById('runes').getAnimations()) (a.pause(), (a.currentTime = 1000));
    });
    await look('canyon');
    // a message drifts as it goes, on some screens: not into the runes
    await page.evaluate(() => {
      for (const a of document.getElementById('toast').getAnimations()) (a.pause(), (a.currentTime = a.effect.getTiming().duration * 0.97));
    });
    await look('canyon-fading');
    // with what a freed boss lent, which has a button of its own, from here to the end
    await page.evaluate(() => (game.shop.lend('fire'), game.shop.lend('sting'), game.shop.carry('fire'), game.hud.arm()));
    await look('canyon-power');
    // the Plane controls: the lever at both ends, with the longest thing they say
    for (const v of [0, 1]) {
      await page.evaluate(v => {
        game.setHelm('plane');
        game.helm.throttle(v);
        game.hud.toast('*Hold the bomb button* on an enemy to lock on, let go to throw', 9000);
      }, v);
      await look(`plane-${v ? 'full' : 'hover'}`);
    }
    await page.evaluate(() => game.setHelm('classic'));
    await page.evaluate(() => {
      game.charges = 5;
      game.wakeKeeper();
      game.holdBomb(); // and held to its full size: the bomb button is at its biggest
      for (let i = 0; i < 120; i++) game.tick(1 / 60);
      if (game.size !== 5) throw new Error('the bomb did not grow');
      game.hud.toast('Hammer: hold the stick and it winds up. Let go and it skids to a stop', 9000);
      // runes show for a moment only, so they are held there
      game.hud.runes(1234);
      for (const a of document.getElementById('runes').getAnimations()) (a.pause(), (a.currentTime = 1000));
    });
    await look('gatekeeper');
    await page.evaluate(() => {
      game.keeperDown();
      game.keeper.roam();
      for (const c of game.crystals.list) c.alive = false;
      game.summon();
      for (let i = 0; i < 260; i++) ((game.skiff.hull = game.skiff.st.hull), game.tick(1 / 60));
      game.hud.toast('Hammer: hold the stick and it winds up. Let go and it skids to a stop', 9000);
      // runes show for a moment only, so they are held there
      game.hud.runes(1234);
      for (const a of document.getElementById('runes').getAnimations()) (a.pause(), (a.currentTime = 1000));
    });
    await look('warden');
    // with a home to fly to, both the pause menu and the end screen have one more button
    await page.evaluate(() => {
      window.was = game.progress.won;
      game.progress.won = { ...was, beaten: ['skyhenge'] };
      game.pause();
    });
    await look('paused');
    // a message moves as it fades out, so look at the end of it too, not only when a slow computer happens to
    await page.evaluate(() => {
      for (const a of document.getElementById('toast').getAnimations()) (a.pause(), (a.currentTime = a.effect.getTiming().duration * 0.9));
    });
    await look('fading');
    await page.evaluate(() => {
      game.resume();
      game.score = 123456;
      game.lose('hull');
      for (let i = 0; i < 400 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    });
    await look('lost');
    await page.evaluate(() => {
      game.progress.won = was;
      game.start();
      game.warden.phase = 'dying';
      game.elapsed = 170;
      game.score = 223456;
      game.flowPeak = 8;
      game.win();
      for (let i = 0; i < 200; i++) game.tick(1 / 60);
      game.hud.runes(1234);
      for (const a of document.getElementById('runes').getAnimations()) (a.pause(), (a.currentTime = 1000));
      for (const a of document.getElementById('won').getAnimations()) (a.pause(), (a.currentTime = 3000));
    });
    await look('won');
    if (!(await page.evaluate(() => game.stage === 'home' && +getComputedStyle(document.getElementById('won')).opacity === 1))) found[sizes[0][0]].push('won: what the win came to never showed');
    await page.evaluate(() => (document.getElementById('won').getAnimations().forEach(a => a.cancel()), game.toTitle()));
    // the fox's wood: its goal line sits under the health of the fox, and its end screens have words of their own
    await page.evaluate(() => {
      window.was = game.progress.won;
      game.progress.won = { ...was, beaten: ['skyhenge'] };
      game.intoWood(1);
      for (let i = 0; i < 100; i++) game.tick(1 / 60);
      game.hud.toast('Only one is real. *Shoot the one that leaves light behind it*', 9000);
      game.hud.runes(1234);
      for (const a of document.getElementById('runes').getAnimations()) (a.pause(), (a.currentTime = 1000));
    });
    await look('wood');
    await page.evaluate(() => game.pause());
    await look('wood-paused');
    await page.evaluate(() => {
      game.resume();
      game.score = 123456;
      game.lose('hull');
      for (let i = 0; i < 400 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    });
    await look('wood-lost');
    await page.evaluate(() => {
      game.intoWood();
      game.elapsed = 170;
      game.score = 223456;
      game.locker.earn = () => true;
      game.lands.foxwood.caught();
      for (let i = 0; i < 900 && game.state !== 'SUMMARY'; i++) game.tick(1 / 60);
    });
    await look('wood-won');
    // the desert: what its line says, its pause screen, and the win that gives the most
    await page.evaluate(async () => {
      await game.fetch('sandhenge');
      game.progress.won = { ...was, all: false, had: [], beaten: ['skyhenge'] };
      game.goSand();
      for (let i = 0; i < 640; i++) game.tick(1 / 60);
      game.hud.toast('*Fly through the stone gate* to start the race', 9000);
      game.hud.runes(1234);
      for (const a of document.getElementById('runes').getAnimations()) (a.pause(), (a.currentTime = 1000));
    });
    await look('sand');
    // the race, which has a clock, and what is said when it is won in the longest words there are
    await page.evaluate(() => {
      game.goSand(true);
      for (let i = 0; i < 60; i++) game.tick(1 / 60);
      Object.assign(game.sand, { state: 'race', t: 188.8, seen: 1 });
      game.hud.toast('');
      game.tick(1 / 60);
    });
    await look('race');
    await page.evaluate(() => {
      game.progress.won = { ...game.progress.won, race: 1000 };
      game.sand.arrive(game);
      game.tick(1 / 60);
      for (let i = 0; i < 780 && game.sand.rest >= 0; i++) game.tick(1 / 60); // it is said once the others are in
    });
    await look('race-won');
    if (!(await page.evaluate(() => /^1st in 3:0\d.*, your best/.test(document.getElementById('goal').textContent)))) found[sizes[0][0]].push('race-won: the time it was won in never showed');
    await page.evaluate(() => game.pause());
    await look('sand-paused');
    await page.evaluate(() => {
      game.resume();
      game.sand.state = 'won';
      game.score = 223456;
      game.sand.freed();
      for (let i = 0; i < 100; i++) game.tick(1 / 60);
      for (const a of document.getElementById('won').getAnimations()) (a.pause(), (a.currentTime = 3000));
    });
    await look('sand-won');
    if (!(await page.evaluate(() => /Spark/.test(document.getElementById('wonSay').textContent) && +getComputedStyle(document.getElementById('won')).opacity === 1))) found[sizes[0][0]].push('sand-won: what the win came to never showed');
    await page.evaluate(() => document.getElementById('won').getAnimations().forEach(a => a.cancel()));
    await page.evaluate(() => (delete game.locker.earn, (game.progress.won = was)));
    // and again with a controller in hand, which on a phone puts the computer's gauges where the thumb controls were
    const pad = await controller(page),
      press = async (...b) => {
        await pad({ b });
        await run(page, 1);
        await pad();
        await run(page, 1);
      };
    await page.evaluate(() => game.toTitle());
    await press(9);
    await look('pad-hangar');
    await page.evaluate(() => (game.menu.back(), game.menu.open('settings'), game.menu.turn('controls')));
    await look('pad-controls');
    await page.evaluate(() => game.setHelm('plane'));
    await look('pad-plane-controls');
    await page.evaluate(() => game.setHelm('classic'));
    await page.evaluate(() => {
      game.start();
      for (let i = 0; i < 60; i++) game.tick(1 / 60);
      game.hud.toast('Hammer: hold the stick and it winds up. Let go and it skids to a stop', 9000);
      game.charges = 5;
      Object.defineProperty(game.pad, 'silent', { get: () => true, set() {} }); // the hint about sound stays up
      game.lockHint();
    });
    await look('pad-canyon');
    await page.evaluate(() => game.setHelm('plane'));
    await look('pad-plane');
    await page.evaluate(() => game.setHelm('classic'));
    await press(9);
    await look('pad-paused');
    for (const [name] of sizes) {
      const all = found[name],
        known = KNOWN.filter(([test]) => all.some(f => test.test(f))),
        fresh = all.filter(f => !KNOWN.some(([test]) => test.test(f)));
      check(!fresh.length, name + fresh.map(f => '\n         ' + f).join('') + known.map(([, why]) => '\n         known: ' + why).join(''));
    }
    check(!errors.length, `no errors on ${phone ? 'phones' : 'desktops'} ` + errors.join(' | '));
    await context.close();
  };

export default async ({ browser, url }) => {
  // SIZES=upright npm test -- layout looks at some of the sizes only, for a re-run
  const [share, shares] = (process.env.SHARE ?? '1/1').split('/').map(Number),
    mine = [PHONES, DESKTOPS].map(l => l.filter(([name], i) => i % shares === share - 1 && name.includes(process.env.SIZES ?? '')));
  await Promise.all(mine.filter(l => l.length).map(l => tour(browser, url, l)));
};
