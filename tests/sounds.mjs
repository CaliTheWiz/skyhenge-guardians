/* Listens to every ship and checks that no two sound alike. The game's own sound code plays into a recording, faster than real
   time, so this needs no speakers. Each ship idles, cruises, boosts and lets go.

   It leaves recordings in shots/sounds/. **Play them.** Numbers can say that two sounds differ, not that either is any good.

   SOUND_PRINT=1    also print the numbers behind each check */
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, check, openGame } from './lib.mjs';

const SHIPS = { interceptor: 'Arrow', vanguard: 'Hammer', phantom: 'Shadow', orrery: 'Halo', dragonfly: 'Spark', needle: 'Needle', shard: 'Shard' },
  RATE = 32000,
  /* How often each ship is recorded. Rushing wind is noise, new each time the game opens, and how loud two seconds of it come out differs by a decibel or more.
     So what counts is what several takes come to, and each of them starts from a chance of its own. Otherwise anything new in the game that draws
     on chance would move these numbers, with no sound changed. */
  TAKES = 4,
  // when each part of the recording starts and ends, in seconds, leaving out where one runs into the next
  PARTS = { idle: [0.6, 1.9], cruise: [2.8, 4.9], start: [5, 5.45], boost: [5.7, 7.9], end: [8.02, 8.6] };

/** Plays one ship into a recording and hands back both channels. Runs in the page. */
const record = async ([ship, cruise, rate, take]) => {
  chance(take);
  const Real = window.AudioContext,
    tape = new OfflineAudioContext(2, rate * 9.5, rate),
    was = game.audio,
    a = new was.constructor();
  window.AudioContext = function () {
    return tape;
  };
  a.unlock(true);
  window.AudioContext = Real;
  a.music.gain.value = 0;
  const frame = t => {
    const on = t >= 5 && t < 8,
      go = t < 2 ? 0 : on ? cruise + (1 - cruise) * Math.min(1, (t - 5) * 3) : t < 8 ? Math.min(cruise, (t - 2) * 1.6) : Math.max(0, 1 - (t - 8) * 1.2);
    if (on && !frame.on) kindOf === 'phase' ? a.phase() : a.drive(kindOf);
    frame.on = on;
    a.engine(ship, { go, hold: on ? 1 : 0, rush: 0, wound: 0, spin: 0 }, go, on ? 1 : 0, 0, 1, 1, true);
    a.music.gain.value = 0;
  };
  game.pick(ship);
  const kindOf = game.skiff.st.drive;
  frame(0);
  // stop the tape sixty times a second to move the controls, as the game does
  for (let i = 1; i < 9.4 * 60; i++) tape.suspend(i / 60).then(() => (frame(i / 60), tape.resume()));
  const b = await tape.startRendering();
  return [0, 1].map(ch => {
    const f = b.getChannelData(ch),
      out = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
    let s = '';
    const bytes = new Uint8Array(out.buffer);
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(s);
  });
};

/** Picks a ship on the start menu a second in, the way a tap does, or only plays the menu's music when no ship is given. Runs in the page. */
const recordPick = async ([from, ship, rate]) => {
  chance(1);
  const Real = window.AudioContext,
    tape = new OfflineAudioContext(2, rate * 4, rate),
    was = game.audio,
    a = new was.constructor(),
    still = { go: 0, hold: 0, rush: 0, wound: 0, spin: 0 };
  window.AudioContext = function () {
    return tape;
  };
  game.pick(from, true);
  a.unlock(true);
  window.AudioContext = Real;
  if (ship) a.music.gain.value = 0;
  else a.master.gain.value = 0;
  const frame = () => a.engine(game.skiff.kind, still, 0, 0, 0, 0.5, 1, false);
  frame();
  for (let i = 1; i < 3.9 * 60; i++)
    tape.suspend(i / 60).then(() => {
      if (i === 60 && ship) {
        game.audio = a;
        game.pick(ship);
        game.audio = was;
      }
      frame();
      tape.resume();
    });
  const b = await tape.startRendering();
  return Array.from(b.getChannelData(0), (v, i) => +((v + b.getChannelData(1)[i]) / 2).toFixed(5));
};

/** The freed Dragon's voice by itself, from close by. Runs in the page. */
const recordVoice = async ([glad, rate]) => {
  chance(1);
  const Real = window.AudioContext,
    tape = new OfflineAudioContext(2, rate * 4.5, rate),
    a = new game.audio.constructor();
  window.AudioContext = function () {
    return tape;
  };
  a.unlock(true);
  window.AudioContext = Real;
  a.music.gain.value = 0;
  a.croon(1, 0, glad);
  const b = await tape.startRendering();
  return [0, 1].map(ch => Array.from(b.getChannelData(ch), v => +v.toFixed(5)));
};

export const wav = ([l, r], rate) => {
  const b = Buffer.alloc(44 + l.length * 4);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + l.length * 4, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) {
    b.writeInt16LE(Math.round(l[i] * 32767), 44 + i * 4);
    b.writeInt16LE(Math.round(r[i] * 32767), 46 + i * 4);
  }
  return b;
};
/** Loudness of each frequency, in place. */
const fft = (re, im) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j], im[i], im[j]] = [re[j], re[i], im[j], im[i]];
  }
  for (let len = 2; len <= n; len <<= 1)
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const a = (-2 * Math.PI * k) / len,
          c = Math.cos(a),
          s = Math.sin(a),
          p = i + k,
          q = p + len / 2,
          x = re[q] * c - im[q] * s,
          y = re[q] * s + im[q] * c;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
  return re.map((v, i) => v * v + im[i] * im[i]);
};
/** What a phone's little speaker leaves of a sound: hardly anything under 300 Hz, and the ear's own dip at both ends. */
const heard = f => {
  const q = f * f,
    a = (148693636 * q * q) / ((q + 424.36) * Math.sqrt((q + 11599.29) * (q + 544496.41)) * (q + 148693636));
  return (1.2589 * a) ** 2 / (1 + (300 / Math.max(f, 1)) ** 4);
};
/** Three things that tell sounds apart: which pitches it is made of, how much it pulses and how fast, and how pure it is. */
export const print = x => {
  const N = 2048,
    bands = new Float64Array(24),
    env = [];
  let all = 0,
    flat = 0,
    n = 0;
  for (let i = 0; i + N <= x.length; i += 256) {
    const re = new Float64Array(N),
      im = new Float64Array(N);
    for (let j = 0; j < N; j++) re[j] = x[i + j] * (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / N));
    const p = fft(re, im);
    let e = 0,
      logs = 0,
      m = 0;
    for (let k = 2; k < N / 2; k++) {
      const f = (k * RATE) / N,
        v = p[k] * heard(f);
      e += v;
      bands[Math.max(0, Math.min(23, Math.floor(Math.log2(f / 100) * 3.4)))] += v;
      if (f > 300 && f < 6000) {
        logs += Math.log(v + 1e-12);
        m++;
      }
    }
    flat += Math.exp(logs / m) / (e / m + 1e-12);
    env.push(Math.sqrt(e));
    all += e;
    n++;
  }
  const mean = env.reduce((a, b) => a + b, 0) / env.length,
    M = 1024,
    er = new Float64Array(M),
    ei = new Float64Array(M);
  env.slice(0, M).forEach((v, i) => (er[i] = (v / mean - 1) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / Math.min(M, env.length)))));
  const beat = fft(er, ei),
    pulse = [0.7, 2, 4.5, 8, 14, 30].map((f, i, a) => {
      let s = 0;
      for (let k = 1; k < M / 2; k++) {
        const h = (k * RATE) / 256 / M;
        if (h >= f && h < (a[i + 1] ?? 60)) s += beat[k];
      }
      return Math.sqrt(s) / env.length;
    }),
    sum = bands.reduce((a, b) => a + b, 0);
  return { db: 10 * Math.log10(all / n / (N * N) + 1e-15) + 40, bands: [...bands].map(b => Math.sqrt(b / sum)), pulse: pulse.map(v => v * 4), pure: Math.log10(flat / n + 1e-6) };
};
/** What several takes of one sound come to. */
const middle = all => {
  const mean = f => all.reduce((sum, p) => sum + f(p), 0) / all.length;
  return { db: mean(p => p.db), pure: mean(p => p.pure), bands: all[0].bands.map((_, i) => mean(p => p.bands[i])), pulse: all[0].pulse.map((_, i) => mean(p => p.pulse[i])) };
};
export const apart = (a, b) =>
  Math.hypot(...a.bands.map((v, i) => v - b.bands[i])) + Math.hypot(...a.pulse.map((v, i) => v - b.pulse[i])) + Math.abs(a.pure - b.pure) * 0.4;

export default async ({ browser, url }) => {
  const { page, context, errors } = await openGame(browser, url, { w: 844, h: 390, seed: 5 }),
    dir = path.join(SHOTS, 'sounds'),
    prints = {};
  fs.mkdirSync(dir, { recursive: true });
  for (const [ship, name] of Object.entries(SHIPS)) {
    const cruise = await page.evaluate(k => (game.pick(k), game.skiff.st.cruise / game.skiff.st.boost), ship),
      takes = [];
    for (let i = 0; i < TAKES; i++)
      takes.push(
        (await page.evaluate(record, [ship, cruise, RATE, i + 1])).map(s => {
          const b = Buffer.from(s, 'base64');
          return Float32Array.from(new Int16Array(b.buffer, b.byteOffset, b.length / 2), v => v / 32767);
        }),
      );
    fs.writeFileSync(path.join(dir, `${name.toLowerCase()}.wav`), wav(takes[0], RATE));
    const mono = takes.map(got => got[0].map((v, i) => (v + got[1][i]) / 2));
    prints[ship] = Object.fromEntries(Object.entries(PARTS).map(([k, [a, b]]) => [k, middle(mono.map(x => print(x.slice(a * RATE, b * RATE))))]));
    prints[ship].peak = Math.max(...takes.flat().map(ch => ch.reduce((n, v) => Math.max(n, Math.abs(v)), 0)));
  }
  const ids = Object.keys(SHIPS);
  if (process.env.SOUND_PRINT) {
    for (const s of ids)
      console.log(
        `    ${SHIPS[s].padEnd(7)} peak ${prints[s].peak.toFixed(2)}  ` +
          Object.keys(PARTS)
            .map(k => {
              const p = prints[s][k],
                top = p.bands.indexOf(Math.max(...p.bands));
              return `${k} ${p.db.toFixed(0)} dB, ${Math.round(100 * 2 ** ((top + 0.5) / 3.4))} Hz, pure ${p.pure.toFixed(1)}, pulse ${p.pulse.map(v => v.toFixed(2)).join('/')}`;
            })
            .join('\n' + ' '.repeat(23)),
      );
    for (const k of Object.keys(PARTS)) for (const a of ids) console.log(`    ${k.padEnd(6)} ${SHIPS[a].padEnd(7)} ${ids.map(b => apart(prints[a][k], prints[b][k]).toFixed(2)).join('  ')}`);
  }
  for (const [part, least] of [['cruise', 0.55], ['start', 0.45], ['boost', 0.55], ['end', 0.45]]) {
    let near = 9,
      who = '';
    for (const a of ids)
      for (const b of ids) {
        const d = a < b ? apart(prints[a][part], prints[b][part]) : 9;
        if (d < near) [near, who] = [d, `${SHIPS[a]} and ${SHIPS[b]}`];
      }
    check(near > least, `no two ships sound alike: ${part} (nearest: ${who}, ${near.toFixed(2)})`);
  }
  for (const s of ids) {
    const p = prints[s];
    check(apart(p.cruise, p.boost) > 0.4, `${SHIPS[s]}: its boost is a sound of its own, not its engine turned up (${apart(p.cruise, p.boost).toFixed(2)})`);
  }
  // the Shadow is the one that sneaks, so it is held to a level of its own
  const loud = ids.filter(s => s !== 'phantom');
  for (const part of ['cruise', 'boost']) {
    const all = loud.map(s => prints[s][part].db),
      hush = Math.min(...all) - prints.phantom[part].db;
    check(Math.max(...all) - Math.min(...all) < 6, `no ship is much louder than another: ${part} (${loud.map((s, i) => `${SHIPS[s]} ${all[i].toFixed(1)}`).join(', ')})`);
    check(hush > 6 && hush < 16, `the Shadow is far quieter than the rest, but there: ${part} (${hush.toFixed(1)} dB under the next quietest)`);
  }
  check(ids.every(s => prints[s].peak < 0.98), 'nothing is so loud that it breaks up');
  // picking a ship on the menu plays a little of it, under the music and far under how it sounds in flight
  const loudest = x => {
      let top = -99;
      for (let at = 0.9 * RATE; at + 0.25 * RATE < x.length; at += 0.05 * RATE) top = Math.max(top, print(x.slice(at, at + 0.25 * RATE)).db);
      return top;
    },
    tune = loudest(await page.evaluate(recordPick, ['interceptor', null, RATE])),
    picks = {};
  for (const s of ids) picks[s] = loudest(await page.evaluate(recordPick, [s === 'interceptor' ? 'vanguard' : 'interceptor', s, RATE]));
  const said = ids.map(s => `${SHIPS[s]} ${picks[s].toFixed(1)}`).join(', ');
  check(ids.every(s => picks[s] < tune), `picking a ship on the menu is quieter than the music there (${said}; music ${tune.toFixed(1)})`);
  check(loud.every(s => picks[s] < prints[s].cruise.db - 6), `...and far quieter than the ship in flight (${loud.map(s => `${SHIPS[s]} ${prints[s].cruise.db.toFixed(1)}`).join(', ')})`);
  // the freed Dragon is heard again and again at home, so its voice is low and soft: it never climbs into a whistle, and is about as loud as a ship
  for (const glad of [false, true]) {
    const got = await page.evaluate(recordVoice, [glad, RATE]),
      all = got[0].map((v, i) => (v + got[1][i]) / 2),
      { bands } = print(all.slice(0, (glad ? 2.6 : 1.5) * RATE)),
      high = bands.reduce((sum, b, i) => sum + (100 * 2 ** (i / 3.4) > 1000 ? b * b : 0), 0),
      top = loudest([...new Float32Array(0.9 * RATE), ...all]),
      under = Math.min(...loud.map(s => prints[s].cruise.db)) - top;
    fs.writeFileSync(path.join(dir, `dragon-${glad ? 'glad' : 'calm'}.wav`), wav(got, RATE));
    check(high < 0.1, `the Dragon's voice is low${glad ? ' when it is glad' : ''} (${(high * 100).toFixed(1)}% of what is heard is over 1000 Hz)`);
    check(under > (glad ? -6 : -4) && under < 10, `...and about as loud as a ship in flight (${(-under).toFixed(1)} dB over the quietest)`);
  }
  // changing ships again and again must not leave old ones playing
  const left = await page.evaluate(async () => {
    const a = game.audio;
    a.unlock(true);
    await a.ctx.resume();
    let made = 0,
      ended = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...x) {
      made++;
      this.addEventListener('ended', () => ended++);
      return start.apply(this, x);
    };
    for (const k of ['interceptor', 'vanguard', 'phantom', 'orrery', 'dragonfly', 'needle', 'shard', 'interceptor']) {
      game.pick(k);
      game.tick(1 / 60);
      await new Promise(r => setTimeout(r, 60));
    }
    const mine = made;
    await new Promise(r => setTimeout(r, 1200));
    OscillatorNode.prototype.start = start;
    return { mine, ended };
  });
  check(left.mine > 20 && left.mine - left.ended < 4, `a ship that is put back goes quiet for good (${left.ended} of ${left.mine} parts gone)`);
  check(!errors.length, 'no errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  await context.close();
};
