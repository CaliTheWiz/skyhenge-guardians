/* SKYHENGE GUARDIANS / instruments.ts
   The instruments the music is played on (src/score.ts). Each note is worked out once, as a recording, and then only played back, higher or
   lower: that costs a phone next to nothing while you fly, and allows for strings, skins and voices that a handful of oscillators can't do. */

/** Samples in a second of a recording. Nothing in the music needs to be brighter than this allows. */
export const RATE = 32000;
const TAU = Math.PI * 2;

export interface Instrument {
  /** Works out one note at `f` Hz. */
  make(f: number): Float32Array<ArrayBuffer>;
  /** The part that goes round while a note is held, in seconds. Without it a note rings out by itself. */
  loop?: [number, number];
  /** Seconds to swell in and to die away, for notes that are held. */
  swell?: number;
  fade?: number;
  /** Has no pitch: there is only one recording. */
  drum?: boolean;
}

// chance of its own, so that music never changes what happens in a run that a test repeats
let seed = 1;
const chance = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const noise = () => chance() * 2 - 1,
  take = (sec: number) => new Float32Array(Math.round(sec * RATE));

/** Brings a recording to a loudness, going by its loudest tenth of a second, and takes the click off both ends. */
const level = (d: Float32Array<ArrayBuffer>, to = 0.2, ends = true) => {
  const w = RATE / 10;
  let top = 1e-9;
  for (let i = 0; i < d.length; i += w) {
    let e = 0;
    for (let k = i; k < Math.min(i + w, d.length); k++) e += d[k] * d[k];
    top = Math.max(top, e / w);
  }
  const g = to / Math.sqrt(top),
    n = d.length;
  for (let i = 0; i < n; i++) d[i] *= g * (ends ? Math.min(1, i / 24, (n - i) / 640) : 1);
  return d;
};

/* ---- strings that are plucked ---- */
interface Pluck {
  /** Seconds until it can't be heard any more. */
  ring: number;
  /** 0 is a soft thumb, 1 a hard pick. */
  bright: number;
  /** Where along the string it is plucked. Near the end is thin and nasal. */
  at: number;
  /** A second string beside it, this much out of tune. */
  pair?: number;
  /** How far the note starts too high, as a string does when it is pulled hard. */
  bend?: number;
}
/** A burst of noise goes round and round a loop as long as one wave, and loses its edge on the way, which is what a string does. */
const pluck = ({ ring, bright, at, pair = 0, bend = 0 }: Pluck) => (f: number) => {
  const out = take(Math.min(ring, 3.2));
  for (const off of pair ? [1, 1 + pair] : [1]) {
    const long = RATE / (f * off),
      n = Math.ceil(long * (1 + bend)) + 4,
      line = new Float32Array(n);
    let low = 0;
    for (let i = 0; i < n; i++) line[i] = low += (noise() - low) * (0.12 + bright * 0.8);
    const comb = Math.max(1, Math.round(long * at)),
      raw = line.slice();
    let mean = 0;
    for (let i = 0; i < n; i++) mean += line[i] = raw[i] - raw[(i + n - comb) % n];
    mean /= n;
    for (let i = 0; i < n; i++) line[i] -= mean;
    const keep = 10 ** ((-3 * long) / RATE / ring),
      soft = 0.5 - bright * 0.32;
    let w = 0,
      last = 0;
    for (let i = 0; i < out.length; i++) {
      const d = long * (1 - bend * Math.exp(-i / (RATE * 0.05))) - soft;
      let r = w - d;
      while (r < 0) r += n;
      const a = r | 0,
        v = line[a % n] + (line[(a + 1) % n] - line[a % n]) * (r - a),
        y = (v * (1 - soft) + last * soft) * keep;
      last = v;
      line[w] = y;
      w = (w + 1) % n;
      out[i] += y;
    }
  }
  return level(out);
};

/** The same string, driven until it growls, with the fizz taken off again. */
const driven = (p: Pluck, drive: number, dull: number) => (f: number) => {
  const out = pluck(p)(f),
    k = 1 - Math.exp((-TAU * dull) / RATE);
  let top = 1e-6,
    a = 0,
    b = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < out.length; i++) {
    a += (Math.tanh((out[i] / top) * drive + 0.2) - 0.197 - a) * k;
    out[i] = b += (a - b) * k;
  }
  return level(out);
};

/** A note, the fifth and the octave over it, driven together. */
const chug = (f: number) => {
  const p: Pluck = { ring: 2.6, bright: 0.62, at: 0.28, pair: 0.003 },
    k = 1 - Math.exp((-TAU * 2600) / RATE),
    out = pluck(p)(f);
  for (const [times, vol] of [[1.498, 0.8], [2, 0.6]]) pluck({ ...p, pair: 0 })(f * times).forEach((v, i) => (out[i] += v * vol));
  let a = 0,
    b = 0;
  for (let i = 0; i < out.length; i++) {
    a += (Math.tanh(out[i] * 7 + 0.15) - 0.149 - a) * k;
    out[i] = b += (a - b) * k;
  }
  return level(out);
};

/* ---- things that are struck ---- */
/** Notes that ring at once and each die in their own time: [times the pitch, loudness, seconds]. `knock` is the beater. */
const struck = (parts: readonly (readonly [number, number, number])[], knock = 0, sec = 0) => (f: number) => {
  const out = take(sec || Math.min(4, Math.max(...parts.map(p => p[2]))));
  for (const [k, vol, die] of parts) {
    const w = (TAU * f * k) / RATE;
    if (w > 2.6) continue;
    const r = 10 ** (-3 / (die * RATE)),
      c = 2 * r * Math.cos(w);
    let a = 0,
      b = -Math.sin(w) * vol;
    for (let i = 0; i < out.length; i++) {
      const y = c * a - r * r * b;
      b = a;
      a = y;
      out[i] += y;
    }
  }
  let low = 0;
  for (let i = 0; knock && i < RATE * 0.03; i++) out[i] += (low += (noise() - low) * 0.25) * knock * Math.exp(-i / (RATE * 0.005));
  return level(out);
};
/** How a skin rings above its lowest note: [times that note, loudness, share of the time]. A phone's speaker can't play the lowest at all, so
    these, and the slap, are the whole drum there. */
const SKIN = [[1, 0.75, 1], [1.59, 0.55, 0.5], [2.3, 0.4, 0.36], [3.6, 0.36, 0.24], [4.9, 0.3, 0.16]] as const;
/** A skin: a low note that drops as it is hit, over a slap of noise. `f` is where it settles. */
const skin = (f: number, drop: number, die: number, slap: number, tone: number, slapDie = 0.03) => () => {
  const out = take(die * 1.6);
  let ph = 0,
    low = 0,
    high = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    ph += (TAU * f * (1 + drop * Math.exp(-t / 0.028))) / RATE;
    low += (noise() - low) * tone;
    high += (low - high) * 0.04;
    let y = (low - high) * slap * Math.exp(-t / slapDie);
    for (const [k, v, d] of SKIN) y += v * Math.sin(ph * k) * Math.exp((-4.5 * t) / (die * d));
    out[i] = y;
  }
  return level(out, 0.2);
};
/** Grains, jingles and brushes: noise between two limits. */
const grain = (from: number, to: number, die: number, rise = 0.002, shakes = 1) => () => {
  const out = take(die * 5 + rise + (shakes - 1) * 0.018);
  let a = 0,
    b = 0;
  const hi = 1 - Math.exp((-TAU * to) / RATE),
    lo = 1 - Math.exp((-TAU * from) / RATE);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    a += (noise() - a) * hi;
    b += (a - b) * lo;
    let e = 0;
    for (let k = 0; k < shakes; k++) {
      const q = t - k * 0.018;
      if (q > 0) e += Math.min(1, q / rise) * Math.exp(-q / die) * (0.6 + 0.4 * (k / shakes));
    }
    out[i] = (a - b) * e;
  }
  return level(out, 0.1);
};

/* ---- many at once: choirs, strings, organs ---- */
/** In place. Turns loudness by pitch into sound. */
const fft = (re: Float32Array, im: Float32Array) => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = re[i],
        b = im[i];
      re[i] = re[j];
      im[i] = im[j];
      re[j] = a;
      im[j] = b;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1,
      cr = Math.cos(TAU / len),
      ci = Math.sin(TAU / len);
    for (let i = 0; i < n; i += len) {
      let wr = 1,
        wi = 0;
      for (let p = i; p < i + half; p++) {
        const q = p + half,
          x = re[q] * wr - im[q] * wi,
          y = re[q] * wi + im[q] * wr;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
        const w = wr * cr - wi * ci;
        wi = wr * ci + wi * cr;
        wr = w;
      }
    }
  }
};
const MANY = 65536;
/** A crowd on one note. Nobody in a crowd is exactly in tune, so every overtone is smeared over a few cents (`cents`), with the overtones'
    loudness from `tone`. Made as a whole and turned into sound at once, it joins up with its own beginning and can go round for ever. */
const crowd = (cents: number, tone: (n: number, hz: number) => number, air = 0) => (f: number) => {
  const re = new Float32Array(MANY),
    im = new Float32Array(MANY),
    hz = RATE / MANY,
    add = (k: number, v: number) => {
      const a = chance() * TAU;
      re[k] += v * Math.cos(a);
      im[k] += v * Math.sin(a);
    };
  for (let n = 1; n * f < 9000; n++) {
    const v = tone(n, n * f),
      wide = Math.max(0.6, ((2 ** (cents / 1200) - 1) * n * f) / hz),
      mid = (n * f) / hz;
    if (v < 1e-4) continue;
    for (let k = Math.max(1, Math.floor(mid - wide * 2.5)); k <= mid + wide * 2.5; k++) add(k, (v * Math.exp(-(((k - mid) / wide) ** 2))) / Math.sqrt(wide));
  }
  for (let k = Math.floor(500 / hz); air && k < 5000 / hz; k++) add(k, air * 0.02 * Math.exp(-(((k * hz - 1800) / 1500) ** 2)));
  fft(re, im);
  return level(re, 0.2, false);
};
/** What a mouth makes of a tone: [centre, width, loudness]. */
const AH = [[640, 160, 1], [1080, 190, 0.5], [2500, 320, 0.12]] as const,
  OO = [[330, 130, 1], [800, 200, 0.3], [2300, 300, 0.03]] as const,
  mouth = (shape: readonly (readonly [number, number, number])[]) => (n: number, hz: number) =>
    (0.06 / n + shape.reduce((s, [c, w, v]) => s + v * Math.exp(-(((hz - c) / w) ** 2)), 0)) / n ** 0.35;

/* ---- one player holding a note ---- */
/** A single wind or bowed instrument. The tone opens as the note settles, and then it sways a little. The sway fits into the loop.
    `slide` is how far under its note it starts, as a share of it, in how many seconds it gets there, and how long it all takes before the loop. */
const solo = (tone: (n: number, hz: number) => number, sway: number, breath: number, sec = 2.4, [under, rise, settled] = [0.012, 0.03, 0.4], pace = 5.1) => (f: number) => {
  const N = 1024,
    soft = new Float32Array(N + 1),
    full = new Float32Array(N + 1);
  for (let n = 1; n * f < 7000 && n < 24; n++)
    for (let i = 0; i <= N; i++) {
      const s = Math.sin((TAU * n * i) / N) * tone(n, n * f);
      full[i] += s;
      soft[i] += s / n;
    }
  const out = take(sec),
    from = RATE * settled,
    round = out.length - from, // the loop: whole waves and whole sways
    step = Math.round((f * round) / RATE) / round,
    sways = Math.round((pace * round) / RATE);
  let ph = 0,
    low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE,
      in_ = Math.min(1, t / 0.4),
      a = (TAU * sways * (i - from)) / round;
    ph += step * (1 + sway * in_ * in_ * Math.sin(a) - under * Math.exp(-t / rise));
    ph -= Math.floor(ph);
    const at = ph * N,
      k = at | 0,
      m = at - k,
      open = Math.min(1, t / 0.12) * (0.86 + 0.14 * Math.sin(a) * in_);
    low += (noise() - low) * 0.3;
    out[i] = (soft[k] + (soft[k + 1] - soft[k]) * m) * (1 - open) + (full[k] + (full[k + 1] - full[k]) * m) * open + low * breath * (1 + 3 * Math.exp(-t / 0.05));
  }
  // the breath doesn't repeat by itself, so its end is mixed into what comes before the loop
  const mix = 1600;
  for (let i = 0; i < mix; i++) {
    const k = i / mix,
      e = out.length - mix + i;
    out[e] = out[e] * (1 - k) + out[from - mix + i] * k;
  }
  return level(out, 0.2, false);
};
const HELD: [number, number] = [0.4, 2.4],
  SUNG: [number, number] = [1.6, 4],
  ROUND: [number, number] = [0, MANY / RATE];

export const INSTRUMENTS = {
  /* plucked */
  harp: { make: pluck({ ring: 3.4, bright: 0.34, at: 0.42 }) },
  oud: { make: pluck({ ring: 1.7, bright: 0.5, at: 0.16, pair: 0.0035 }) },
  koto: { make: pluck({ ring: 2.4, bright: 0.66, at: 0.1, bend: 0.012 }) },
  bass: { make: pluck({ ring: 1.5, bright: 0.42, at: 0.22, pair: 0.002 }) },
  iron: { make: driven({ ring: 1.6, bright: 0.5, at: 0.14, pair: 0.004 }, 5, 2300) },
  /* three strings of a guitar through one amplifier, which is what makes a chord of them growl as one */
  power: { make: chug },
  /* struck. The bars are stone, which has the overtones of a xylophone and hardly rings */
  stone: { make: struck([[1, 1, 0.75], [2.76, 0.3, 0.3], [5.4, 0.12, 0.12]], 0.5) },
  bell: { make: struck([[0.5, 0.35, 4], [1, 1, 3.4], [1.19, 0.24, 2.4], [2, 0.42, 2], [2.74, 0.2, 1.2], [3.76, 0.09, 0.7]], 0.05, 3.6) },
  gong: { make: struck([[1, 1, 6], [1.41, 0.7, 5], [1.98, 0.6, 4], [2.71, 0.5, 2.6], [3.62, 0.4, 1.8], [4.9, 0.24, 1.1]], 0.3, 4) },
  glass: { make: struck([[1, 1, 2.4], [2.01, 0.2, 1.4], [3.98, 0.26, 0.8], [6.7, 0.05, 0.3]], 0.04, 2.6) },
  /* a pole of iron hit with a hammer: none of its overtones belong to the others */
  anvil: { make: struck([[1, 1, 0.42], [1.59, 0.85, 0.34], [2.27, 0.6, 0.3], [2.91, 0.5, 0.2], [4.07, 0.3, 0.14]], 0.5, 0.9) },
  /* and what is played on a beach: bars of wood, and the lid of a barrel, beaten into a tune */
  wood: { make: struck([[1, 1, 0.5], [3.93, 0.26, 0.12], [9.2, 0.05, 0.04]], 0.16, 1.1) },
  pan: { make: struck([[1, 1, 0.95], [2, 0.62, 0.7], [3.01, 0.26, 0.36], [4.1, 0.1, 0.2]], 0.1, 1.6) },
  uke: { make: pluck({ ring: 0.75, bright: 0.3, at: 0.34, pair: 0.0015 }) },
  /* held by many */
  strings: { make: crowd(19, (n, hz) => 1 / n / (1 + (hz / 2600) ** 2)), loop: ROUND, swell: 0.35, fade: 0.28 },
  bows: { make: crowd(18, (n, hz) => 1 / n ** 0.8 / (1 + (hz / 2200) ** 2)), loop: ROUND, swell: 0.012, fade: 0.05 },
  choir: { make: crowd(23, mouth(AH), 0.5), loop: ROUND, swell: 0.4, fade: 0.35 },
  hum: { make: crowd(20, mouth(OO), 0.3), loop: ROUND, swell: 0.7, fade: 0.6 },
  brass: { make: crowd(9, (n, hz) => 1 / n ** 0.45 / (1 + (hz / 1900) ** 3)), loop: ROUND, swell: 0.03, fade: 0.11 },
  organ: { make: crowd(7, (n, hz) => ([1, 0.8, 0.5, 0.55, 0.12, 0.3, 0, 0.3][n - 1] ?? 0) / (1 + (hz / 3000) ** 2)), loop: ROUND, swell: 0.05, fade: 0.12 },
  drone: { make: crowd(12, (n, hz) => (1 + 0.8 * Math.sin(n * 1.9)) / n ** 0.7 / (1 + (hz / 900) ** 2)), loop: ROUND, swell: 1.2, fade: 0.9 },
  synth: { make: crowd(14, (n, hz) => 1 / n / (1 + (hz / 1500) ** 4)), loop: ROUND, swell: 0.12, fade: 0.2 },
  /* held by one */
  flute: { make: solo((n, hz) => [1, 0.42, 0.16, 0.06, 0.03][n - 1] / (1 + (hz / 4000) ** 2) || 0, 0.006, 0.035), loop: HELD, swell: 0.05, fade: 0.09 },
  reed: { make: solo((n, hz) => [0.7, 1, 0.5, 0.34, 0.16, 0.08][n - 1] / (1 + (hz / 2400) ** 2) || 0, 0.009, 0.1), loop: HELD, swell: 0.07, fade: 0.11 },
  viol: { make: solo((n, hz) => (1 / n) * (1 + Math.exp(-(((hz - 900) / 400) ** 2))) / (1 + (hz / 2400) ** 2), 0.007, 0.012), loop: HELD, swell: 0.08, fade: 0.1 },
  horn: { make: solo((n, hz) => (1 / n ** 0.6) / (1 + (hz / 1000) ** 3), 0.002, 0.01), loop: HELD, swell: 0.06, fade: 0.12 },
  /* a whale: every note is reached from far below, and it sways slowly */
  whale: { make: solo((n, hz) => [1, 0.62, 0.36, 0.2, 0.1, 0.05][n - 1] / (1 + (hz / 1500) ** 2) || 0, 0.011, 0.02, 4, [0.17, 0.14, 1.6], 2.5), loop: SUNG, swell: 0.3, fade: 0.5 },
  /* beaten */
  kick: { make: skin(52, 2.4, 0.3, 0.8, 0.3, 0.01), drum: true },
  snare: { make: skin(178, 0.3, 0.12, 1.3, 0.62, 0.055), drum: true },
  taiko: { make: skin(80, 0.8, 0.62, 1.1, 0.24), drum: true },
  tom: { make: skin(124, 0.5, 0.36, 0.8, 0.26), drum: true },
  frame: { make: skin(98, 0.35, 0.5, 0.8, 0.2), drum: true },
  doum: { make: skin(104, 0.7, 0.34, 0.4, 0.3, 0.012), drum: true },
  tek: { make: skin(420, 0.25, 0.07, 1.1, 0.7, 0.018), drum: true },
  ka: { make: skin(330, 0.2, 0.05, 1, 0.5, 0.012), drum: true },
  block: { make: () => struck([[1, 1, 0.16], [1.52, 0.5, 0.09]], 0.4, 0.2)(760), drum: true },
  shaker: { make: grain(3200, 7500, 0.022, 0.012), drum: true },
  hat: { make: grain(5200, 11000, 0.016), drum: true },
  jingle: { make: grain(4200, 8200, 0.045, 0.002, 3), drum: true },
  rattle: { make: grain(1800, 5200, 0.02, 0.006, 5), drum: true },
  crash: { make: grain(2200, 7000, 0.42), drum: true },
  clap: { make: grain(700, 2600, 0.03, 0.001, 3), drum: true },
} satisfies Record<string, Instrument>;
export type InstrumentId = keyof typeof INSTRUMENTS;
/** One note, which comes out the same whatever was made before it. `key` is as on a keyboard: 60 is middle C. */
export const record = (by: InstrumentId, key: number) => {
  seed = key;
  for (const c of by) seed = Math.imul(seed, 31) + c.charCodeAt(0);
  return INSTRUMENTS[by].make(440 * 2 ** ((key - 69) / 12));
};
