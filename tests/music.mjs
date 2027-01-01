/* Plays every tune into a recording, faster than real time, and checks that none is much louder than the rest, shrill, or cut off; that each
   is a piece of its own; and that every place in the game asks for the right one.

   It leaves recordings in shots/music/. **Play them.** Numbers can't say whether a tune is any good.

   MUSIC_PRINT=1       also print the numbers behind each check
   MUSIC_ONLY=race     only these tunes, with commas between them
   MUSIC_LONG=1        all of each tune, and not only its first 20 seconds */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, check, openGame } from './lib.mjs';
import { apart, print, wav } from './sounds.mjs';

const RATE = 32000,
  // how lively each is when nothing much goes on there, and at its height
  HEAT = { title: [0.04], home: [0.1, 0.4], wood: [0.1, 0.4], tunnel: [0.1, 0.9], warren: [0.1, 0.45], hunt: [0.1, 0.9], belly: [0.74, 1], collapse: [0.74, 1], deep: [0.1, 0.5], islands: [0.2, 0.9], dragon: [0.74, 1], titan: [0.74, 1], desert: [0.1, 0.5], race: [0.5, 0.95], scorpion: [0.74, 1], fox: [0.74, 1], icehenge: [0.5, 0.95], kraken: [0.74, 1], reef: [0.1, 0.5] };

/** Runs in the page. */
const record = async ([id, heat, sec, rate]) => {
  const Real = window.AudioContext,
    tape = new OfflineAudioContext(2, rate * sec, rate),
    a = new game.audio.constructor();
  // every tune is recorded in the same room, with the same hiss: those are made by chance, and the game behind this page draws from it too,
  // so that without this a change to anything at all in the game moves the numbers
  const chance = Math.random;
  let s = 7;
  Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  window.AudioContext = function () {
    return tape;
  };
  a.play(id);
  a.unlock(true);
  window.AudioContext = Real;
  Math.random = chance;
  a.master.gain.value = 0;
  const cost = [],
    frame = first => {
      const t = performance.now();
      a.score.update(heat);
      if (first && a.score.deck) a.score.deck.heat = heat;
      if (a.score.wait) cost.push(performance.now() - t);
      return !!a.score.wait;
    };
  let n = 0;
  while (frame()) n++;
  frame(true);
  for (let i = 1; i < (sec - 0.1) * 20; i++) tape.suspend(i / 20).then(() => (frame(), tape.resume()));
  const b = await tape.startRendering();
  return {
    n,
    cost: Math.max(...cost),
    sound: [0, 1].map(ch => {
      const f = b.getChannelData(ch),
        out = new Int16Array(f.length);
      for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
      let s = '';
      const bytes = new Uint8Array(out.buffer);
      for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(s);
    }),
  };
};

/** Records some of the tunes, in a page of their own. */
const listen = async (browser, url, ids, all, errors) => {
  const g = await openGame(browser, url, { w: 400, h: 300, seed: 5 }),
    dir = path.join(SHOTS, 'music');
  for (const id of ids)
    for (const heat of HEAT[id]) {
      const got = await g.page.evaluate(record, [id, heat, process.env.MUSIC_LONG ? 112 : 20, RATE]),
        ch = got.sound.map(s => {
          const b = Buffer.from(s, 'base64');
          return Float32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length / 2), v => v / 32767);
        }),
        mono = ch[0].map((v, i) => (v + ch[1][i]) / 2),
        p = print(mono.slice(RATE * 2)),
        sum = p.bands.reduce((s, v) => s + v * v, 0),
        high = p.bands.reduce((s, v, i) => s + (100 * 2 ** (i / 3.4) >= 3000 ? v * v : 0), 0) / sum;
      fs.writeFileSync(path.join(dir, `${id}-${heat === HEAT[id][0] ? 'calm' : 'lively'}.wav`), wav(ch, RATE));
      let hush = 9; // the quietest second says whether a tune ever stops
      for (let i = 3 * RATE; i + RATE < mono.length - RATE; i += RATE / 2) hush = Math.min(hush, Math.hypot(...mono.slice(i, i + RATE).filter((_, k) => k % 8 === 0)) / Math.sqrt(RATE / 8));
      (all[id] ??= []).push({ ...p, heat, high, hush, n: got.n, cost: got.cost, peak: ch.reduce((m, c) => c.reduce((n, v) => Math.max(n, Math.abs(v)), m), 0) });
    }
  errors.push(...g.errors);
  await g.context.close();
};

/** Goes from place to place and asks what is played there. */
const places = async (browser, url, errors) => {
  const { page, context, errors: e } = await openGame(browser, url, { w: 844, h: 390, seed: 5, tap: true, desert: true, before: () => localStorage.setItem('skyhenge-levels', '{"all":true,"beaten":["skyhenge","foxwood"]}') }),
    at = await page.evaluate(async () => {
      await game.fetch('starhenge');
      const heard = {},
        a = game.audio,
        go = (name, f) => {
          f();
          game.tick(1 / 60);
          heard[name] = a.score.id;
        };
      a.unlock(true);
      go('menu', () => game.toTitle());
      go('canyon', () => game.start());
      go('dragon', () => game.wakeKeeper());
      go('islands', () => game.keeperDown());
      go('titan', () => game.summon());
      go('won', () => (game.fsm.to('PLAYING'), game.win()));
      go('lost', () => (game.toTitle(), game.start(), game.lose('time')));
      go('tunnel', () => (game.toTitle(), game.goHome(), game.start(false, 'home')));
      go('home', () => game.goHome());
      go('desert', () => game.goSand(false));
      go('line', () => game.goSand(true));
      for (const s of ['race', 'done', 'chase', 'fight']) go(s, () => (game.sand.state = s));
      go('wood', () => (game.toTitle(), game.goHome(), game.intoWood()));
      go('fox', () => game.intoWood(1));
      go('under home', () => {
        game.toTitle();
        game.goHome();
        Object.defineProperty(game.world.warren, 'dark', { get: () => true, configurable: true });
      });
      delete game.world.warren.dark;
      go('stars', () => game.go('starhenge'));
      const star = game.lands.starhenge,
        its = stage => {
          star.stage = stage;
          return star.tune[0];
        };
      for (const s of ['hunt', 'gulp', 'belly', 'free']) heard[s] = its(s);
      heard.away = its('race');
      star.stage = 'hunt';
      go('menu again', () => game.toTitle());
      return heard;
    }),
    want = { menu: 'title', canyon: 'tunnel', dragon: 'dragon', islands: 'islands', titan: 'titan', won: 'home', lost: 'tunnel', tunnel: 'tunnel', home: 'home', desert: 'desert', line: 'race', race: 'race', done: 'desert', chase: 'scorpion', fight: 'scorpion', wood: 'wood', fox: 'fox', 'under home': 'warren', stars: 'hunt', hunt: 'hunt', gulp: 'belly', belly: 'belly', away: 'collapse', free: 'deep', 'menu again': 'title' },
    wrong = Object.keys(want).filter(k => at[k] !== want[k]);
  check(!wrong.length, `every place asks for its own tune (${wrong.length ? wrong.map(k => `${k} plays ${at[k]}`).join(', ') : Object.keys(want).join(', ')})`);
  // from tune to tune, for real: the last one must be the one that is heard, and nothing of the others may stay plugged in
  const left = await page.evaluate(async () => {
    const a = game.audio,
      s = a.score;
    await a.ctx.resume();
    let gone = 0;
    for (const id of ['tunnel', 'dragon', 'islands', 'title']) {
      a.play(id);
      for (let i = 0; i < 60; i++) s.update(0.5);
      // counted from the start, because on a slow machine the first can be gone before the last begins
      const { out } = s.deck,
        off = out.disconnect.bind(out);
      if (id !== 'title') out.disconnect = () => (gone++, off());
      await new Promise(r => setTimeout(r, 120));
    }
    a.play('home');
    a.play('title'); // changed your mind before it began
    const same = s.deck.id === 'title' && !s.wait;
    for (let i = 0; i < 60 && gone < 3; i++) await new Promise(r => setTimeout(r, 250));
    const kept = new Set([...s.takes.keys()].map(k => k.replace(/-?\d+$/, ''))),
      used = new Set(s.deck.parts.map(p => p.part.by));
    return { gone, same, spare: [...kept].filter(k => !used.has(k)) };
  });
  check(left.gone === 3 && left.same && !left.spare.length, `a tune that has faded is unplugged, and only the instruments in use are kept (${left.gone} of 3 gone, ${left.spare.length} to spare)`);
  const taste = await page.evaluate(() => {
    const a = game.audio,
      t = a.ctx.currentTime;
    a.taste('music');
    return a.tasted - t;
  });
  check(taste > 0.8 && taste < 2, `moving the music slider plays a moment of it (${taste.toFixed(1)} s)`);
  errors.push(...e);
  await context.close();
};

export default async ({ browser, url }) => {
  const only = process.env.MUSIC_ONLY?.split(','),
    ids = Object.keys(HEAT).filter(id => !only || only.includes(id)),
    all = {},
    errors = [];
  fs.mkdirSync(path.join(SHOTS, 'music'), { recursive: true });
  await Promise.all([0, 1, 2].map(k => listen(browser, url, ids.filter((_, i) => i % 3 === k), all, errors)).concat(only ? [] : places(browser, url, errors)));
  const list = ids.flatMap(id => all[id].map(p => ({ id, ...p })));
  if (process.env.MUSIC_PRINT)
    for (const p of list) console.log(`    ${p.id.padEnd(9)} heat ${p.heat.toFixed(2)}  ${p.db.toFixed(1).padStart(6)} dB  peak ${p.peak.toFixed(2)}  over 3 kHz ${(p.high * 100).toFixed(1).padStart(4)}%  quietest second ${p.hush.toFixed(3)}  ${p.n} recordings, longest ${p.cost.toFixed(1)} ms`);
  const worst = (f, digits = 2) => {
      const p = list.reduce((a, b) => (f(b) > f(a) ? b : a));
      return `${p.id}, ${Math.abs(f(p)).toFixed(digits)}`;
    },
    calm = ids.map(id => all[id][0].db),
    top = ids.filter(id => HEAT[id].length > 1 && HEAT[id][1] > 0.6).map(id => all[id][1].db);
  check(list.every(p => p.peak < 0.9), `nothing is so loud that it breaks up (${worst(p => p.peak)})`);
  check(list.every(p => p.high < 0.14), `none is shrill (most over 3 kHz: ${worst(p => p.high)})`);
  check(list.every(p => p.hush > 0.004), `none falls silent (quietest second: ${worst(p => -p.hush, 3)})`);
  check(Math.max(...calm) - Math.min(...calm) < 9 && (!top.length || Math.max(...top) - Math.min(...top) < 4), `none is much louder than the rest (calm ${Math.min(...calm).toFixed(1)} to ${Math.max(...calm).toFixed(1)} dB, lively ${Math.min(...top).toFixed(1)} to ${Math.max(...top).toFixed(1)})`);
  let near = 9,
    who = '';
  for (const a of ids) for (const b of ids) if (a < b) {
    const d = apart(all[a][0], all[b][0]);
    if (d < near) [near, who] = [d, `${a} and ${b}`];
  }
  check(ids.length < 2 || near > 0.25, `no two sound alike (nearest: ${who}, ${near.toFixed(2)})`);
  check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
};
