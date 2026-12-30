/* Pausing must not chop a sound off in the middle of a wave: that is heard as a click, and some phones make a buzz of it. This listens to
   what leaves the game in the middle of a loud boost, pauses, and goes on again, with a finger on a phone and with keys on a desk.
   Then it boosts into the forge and into the tutorial's obelisk, whose screens keep their own sounds, and listens for the ship. */
import { check, openGame, run } from './lib.mjs';

export default async ({ browser, url }) => {
  for (const phone of [true, false]) {
    const { page, context, errors } = await openGame(browser, url, {
        ...(phone ? { w: 844, h: 390, phone } : {}),
        seed: 5,
        before: () => {
          localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}'); // somebody who has a home
          const { connect } = AudioNode.prototype;
          AudioNode.prototype.connect = function (to, ...x) {
            if (to === this.context.destination && this.context instanceof AudioContext) {
              window.tap = new AnalyserNode(this.context, { fftSize: 32768 });
              connect.call(this, window.tap);
            }
            return connect.call(this, to, ...x);
          };
        },
      }),
      press = q => (phone ? page.tap(q) : page.click(q)),
      state = () => page.evaluate(() => game.audio.ctx.state),
      /** The loudest moment of a stretch of what was last heard, counted back from its end in seconds. */
      peak = (from, to) =>
        page.evaluate(
          ([from, to]) => {
            const b = new Float32Array(window.tap.fftSize),
              r = window.tap.context.sampleRate;
            window.tap.getFloatTimeDomainData(b);
            return b.slice(b.length - Math.round(from * r), b.length - Math.round(to * r)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
          },
          [from, to],
        ),
      loud = () => {
        const a = game.audio;
        clearInterval(window.roaring);
        window.roaring = setInterval(() => game.state === 'PLAYING' && a.engine('vanguard', { go: 1, hold: 1, rush: 0, wound: 0, spin: 0 }, 1, 1, 0, 1, 1, true), 16);
      },
      name = phone ? 'a phone' : 'a desk';
    await press('#launch');
    await run(page, 5);
    await page.evaluate(loud);
    await page.waitForTimeout(1500);
    const before = await peak(0.3, 0);
    if (phone) await press('#btnPause');
    else await page.keyboard.press('Escape');
    await page.waitForFunction(() => game.audio.ctx.state === 'suspended');
    const last = await peak(0.004, 0);
    check(before > 0.05 && last < before / 200, `pausing on ${name} fades the sound out before it stops (${before.toFixed(3)}, then ${last.toFixed(5)})`);
    await press('#resume');
    await page.waitForFunction(() => game.audio.ctx.state === 'running');
    await page.waitForTimeout(600);
    const after = await peak(0.3, 0);
    check(after > before / 4, `and going on brings it back (${after.toFixed(3)})`);
    // gone on before the fade is over: the stop that was on its way must not come
    await page.evaluate(() => (game.audio.suspend(true), game.audio.suspend(false)));
    await page.waitForTimeout(500);
    check((await state()) === 'running' && (await peak(0.3, 0)) > before / 4, 'going on at once leaves the sound on');
    // the music and the falls play on in there, so they are turned off here, and what is left is the ship
    await page.evaluate(() => {
      clearInterval(window.roaring);
      game.audio.setVolume('music', 0);
      game.audio.falls = () => {};
      game.audio.fallsG.gain.setTargetAtTime(0, game.audio.now, 0.05);
      game.goHome();
      for (let i = 0; i < 400; i++) game.tick(1 / 60);
    });
    for (const screen of ['forge', 'primer']) {
      const [boosted, roar] = await page.evaluate(async screen => {
        const { home, skiff: s, rig, inp, keys } = game,
          { spot, turn } = home.forge,
          [x, y, z, sin, cos] = screen === 'forge' ? [spot.position.x, home.forge.floor + 14, spot.position.z, turn.sin, turn.cos] : [home.primer.at.x, home.primer.at.y + 14, home.primer.at.z, 0, 1];
        s.pos.set(x + sin * 75, y, z + cos * 75);
        s.vel.set(0, 0, 0);
        s.boost = 1e3;
        rig.yaw = inp.yaw = Math.atan2(sin, cos);
        rig.pitch = inp.pitch = 0;
        keys.clear();
        keys.add('KeyW').add('ShiftLeft');
        // in step with the clock, as the sound is, and listening on the way: a slow machine takes so long to open the screen that the ship is quiet by then
        const b = new Float32Array(window.tap.fftSize);
        let roar = 0;
        for (let i = 0; i < 400 && game.state !== 'PAUSED'; i++) {
          game.tick(1 / 60);
          await new Promise(done => setTimeout(done, 16));
          window.tap.getFloatTimeDomainData(b);
          for (const v of b.subarray(-4096)) roar = Math.max(roar, Math.abs(v));
        }
        return [s.boosting || s.boostVis > 0.5, roar];
      }, screen);
      const up = await page.evaluate(q => game.state === 'PAUSED' && !document.getElementById('pause').classList.contains('on') && game.forge.up === (q === 'forge'), screen);
      await page.waitForTimeout(4500); // the echo off the rocks rings for over three seconds
      const rest = await peak(0.5, 0);
      check(boosted && up && roar > 0.02 && rest < roar / 50, `boosting into the ${screen === 'forge' ? 'forge' : "tutorial's obelisk"} on ${name}, the ship goes quiet (${roar.toFixed(3)}, then ${rest.toFixed(5)})`);
      check((await state()) === 'running', 'and the screen can still be heard');
      if (screen === 'forge') await press('#forgeBack');
      else await page.keyboard.press('Escape');
      await page.evaluate(async () => {
        game.keys.add('KeyW').add('ShiftLeft');
        for (let i = 0; i < 40; i++) {
          game.tick(1 / 60);
          await new Promise(done => setTimeout(done, 16));
        }
      });
      const again = await peak(0.3, 0);
      check(again > roar / 6, `and flying on brings it back (${again.toFixed(3)})`);
    }
    check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await context.close();
  }
};
