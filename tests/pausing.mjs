/* Pausing must not chop a sound off in the middle of a wave: that is heard as a click, and some phones make a buzz of it. This listens to
   what leaves the game in the middle of a loud boost, pauses, and goes on again, with a finger on a phone and with keys on a desk. */
import { check, openGame, run } from './lib.mjs';

export default async ({ browser, url }) => {
  for (const phone of [true, false]) {
    const { page, context, errors } = await openGame(browser, url, {
        ...(phone ? { w: 844, h: 390, phone } : {}),
        seed: 5,
        before: () => {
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
    check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
    await context.close();
  }
};
