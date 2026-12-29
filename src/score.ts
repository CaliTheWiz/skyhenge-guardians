/* SKYHENGE GUARDIANS / score.ts
   Plays the tunes in src/tracks.ts. A tune is written down as text, read once, and then played a moment ahead of time, note by note.
   `heat` (0 to 1) follows speed and Flow: parts of a tune come in one after another as it rises. */
import { clamp, smooth } from './config';
import { INSTRUMENTS, RATE, type Instrument, type InstrumentId } from './instruments';
import { TRACKS, type Part, type TrackId } from './tracks';

/** Seconds of music that are always lined up. A frame may take this long before a note comes late. */
const AHEAD = 0.2;

/* =====================================================================
   READING
   ===================================================================== */
const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'F#4' as a number of half tones, as on a keyboard: 60 is middle C. */
export const pitch = (s: string) => {
  const m = /^([A-G])([#b]?)(\d)$/.exec(s);
  if (!m) throw new Error(`Not a note: ${s}`);
  return STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (Number(m[3]) + 1);
};
const CHORDS: Record<string, readonly number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], maj9: [0, 7, 11, 14], add9: [0, 4, 7, 14], m9: [0, 3, 10, 14], sus2: [0, 2, 7], sus4: [0, 5, 7], '5': [0, 7], dim: [0, 3, 6],
};
interface Chord {
  /** Which of the twelve notes are in it, counted from C. */
  tones: number[];
  bass: number;
  /** In steps, from the start of its section. */
  from: number;
  to: number;
}
/** 'Bm7:2 G D/F#' : each lasts a bar, or as many as follow the colon. */
const chords = (s: string, bar: number): Chord[] => {
  let at = 0;
  return s.split(/[\s|]+/).filter(Boolean).map(w => {
    const m = /^([A-G][#b]?)([a-z0-9]*)(?:\/([A-G][#b]?))?(?::([\d.]+))?$/.exec(w),
      kind = m && CHORDS[m[2]];
    if (!m || !kind) throw new Error(`Not a chord: ${w}`);
    const root = pitch(m[1] + '4') % 12,
      from = at;
    at += Number(m[4] ?? 1) * bar;
    return { tones: kind.map(k => (root + k) % 12), bass: m[3] ? pitch(m[3] + '4') % 12 : root, from, to: at };
  });
};
/** The lowest note at or above `low` that is `tone`. */
const above = (tone: number, low: number) => low + ((((tone - low) % 12) + 12) % 12);
export interface Note {
  /** Keys to press together. Empty for a drum. */
  keys: number[];
  /** How long, in steps. */
  long: number;
  /** How hard, 0 to 1. */
  hard: number;
}
/** One part over the whole tune: what starts on each step. See `Part` in src/tracks.ts for how it is written. */
const read = (p: Part, form: readonly { name: string; chords: Chord[]; from: number; long: number }[], total: number) => {
  const out: (Note | undefined)[] = new Array(total),
    ins: Instrument = INSTRUMENTS[p.by],
    low = pitch(p.low ?? 'C4');
  for (const { name, chords, from, long } of form) {
    const say = p.say[name] ?? p.say['*'];
    if (!say) continue;
    if (ins.drum) {
      const hits = say.replace(/[\s|]/g, '');
      for (let i = 0; i < long; i++) {
        const c = hits[i % hits.length];
        if (c !== '.') out[from + i] = { keys: [], long: 1, hard: c === 'X' ? 1 : c === 'x' ? 0.66 : 0.36 };
      }
      continue;
    }
    const words = say.split(/[\s|]+/).filter(Boolean);
    for (let i = 0, w = 0; i < long; w++) {
      const m = /^(.+?)(?::(\d+))?(!)?$/.exec(words[w % words.length])!,
        n = Number(m[2] ?? 1),
        c = chords.find(q => i >= q.from && i < q.to)!,
        tones = c.tones.map(t => above(t, low)).sort((a, b) => a - b),
        what = m[1],
        keys =
          what === 'r' ? null
          : what === '*' ? tones
          : what === 'b' ? [above(c.bass, low)]
          : what === 'o' ? [above(c.bass, low) + 12]
          : what === 'f' ? [above(c.tones.includes((c.bass + 7) % 12) ? (c.bass + 7) % 12 : c.bass, above(c.bass, low) + 1)]
          : /^\d+$/.test(what) ? [tones[Number(what) % tones.length] + 12 * Math.floor(Number(what) / tones.length)]
          : [pitch(what)];
      if (keys) out[from + i] = { keys, long: Math.min(n, long - i), hard: m[3] ? 1 : i % 4 ? 0.7 : 0.82 };
      i += n;
    }
  }
  return out;
};
export interface Tune {
  /** Seconds in a step. */
  step: number;
  bar: number;
  total: number;
  parts: { part: Part; notes: (Note | undefined)[] }[];
}
const known: Partial<Record<TrackId, Tune>> = {};
export const tuneOf = (id: TrackId): Tune =>
  (known[id] ??= (() => {
    const t = TRACKS[id];
    let from = 0;
    const form = [...t.form].map(name => {
      const list = chords(t.chords[name], t.bar),
        long = list[list.length - 1].to,
        at = from;
      from += long;
      return { name, chords: list, from: at, long };
    });
    return { step: 60 / t.bpm / t.beat, bar: t.bar, total: from, parts: t.parts.map(part => ({ part, notes: read(part, form, from) })) };
  })());

/* =====================================================================
   PLAYING
   ===================================================================== */
interface Take {
  buf: AudioBuffer;
  key: number;
}
/** One tune that is playing, or on its way out. */
interface Deck {
  id: TrackId;
  tune: Tune;
  out: GainNode;
  duck: GainNode;
  nodes: AudioNode[];
  parts: { part: Part; notes: (Note | undefined)[]; into: AudioNode[]; gate: GainNode; open: number }[];
  /** The recordings it still waits for. */
  need: [InstrumentId, number][];
  step: number;
  next: number;
  heat: number;
}

export class Score {
  /** What is heard now, or will be once its instruments are ready. */
  id: TrackId = 'title';
  private deck: Deck | null = null;
  private readonly takes = new Map<string, Take>();
  private readonly c: BaseAudioContext;
  private readonly dry: AudioNode;
  private readonly wet: AudioNode;

  constructor(c: BaseAudioContext, dry: AudioNode, wet: AudioNode) {
    this.c = c;
    this.dry = dry;
    this.wet = wet;
  }
  private gain(v: number) {
    const g = this.c.createGain();
    g.gain.value = v;
    return g;
  }
  /** The key of the recording that a note is made from: there is one for every four half tones. */
  private static keyOf(ins: Instrument, k: number) {
    return ins.drum ? 0 : Math.round(k / 4) * 4;
  }
  private take(by: InstrumentId, key: number) {
    const name = by + key;
    let t = this.takes.get(name);
    if (!t) {
      const d = INSTRUMENTS[by].make(440 * 2 ** ((key - 69) / 12)),
        buf = this.c.createBuffer(1, d.length, RATE);
      buf.copyToChannel(d, 0);
      this.takes.set(name, (t = { buf, key }));
    }
    return t;
  }
  /** Sets a tune up, without starting it. */
  private put(id: TrackId): Deck {
    const c = this.c,
      t = TRACKS[id],
      tune = tuneOf(id),
      out = this.gain(1),
      duck = this.gain(1),
      send = this.gain(1),
      echo = c.createDelay(1.5),
      back = this.gain(0.34),
      dull = c.createBiquadFilter(),
      nodes: AudioNode[] = [out, duck, send, echo, back, dull],
      need = new Map<string, [InstrumentId, number]>();
    out.connect(this.dry);
    duck.connect(out);
    send.connect(this.wet);
    // an echo in time with the tune, each one duller than the last
    echo.delayTime.value = Math.min(1.4, tune.step * (t.echo ?? 3));
    dull.type = 'lowpass';
    dull.frequency.value = 2000;
    echo.connect(dull).connect(back).connect(echo);
    dull.connect(out);
    const parts = tune.parts.map(({ part, notes }) => {
      const gate = this.gain(0),
        level = this.gain(part.vol * t.vol),
        ins: Instrument = INSTRUMENTS[part.by],
        into = (part.wide ? [-0.7, 0.7] : [part.pan ?? 0]).map(v => {
          const p = c.createStereoPanner();
          p.pan.value = v;
          p.connect(gate);
          nodes.push(p);
          return p;
        });
      let last: AudioNode = gate;
      if (part.dull) {
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = part.dull;
        nodes.push(f);
        last = gate.connect(f);
      }
      last.connect(level).connect(ins.drum ? out : duck);
      nodes.push(gate, level);
      for (const [v, to] of [[part.wet ?? 0.3, send], [part.echo ?? 0, echo]] as const) {
        if (!v) continue;
        const g = this.gain(v);
        level.connect(g).connect(to);
        nodes.push(g);
      }
      for (const n of notes) for (const k of n ? (ins.drum ? [0] : n.keys) : []) {
        const key = Score.keyOf(ins, k);
        need.set(part.by + key, [part.by, key]);
      }
      return { part, notes, into, gate, open: -1 };
    });
    return { id, tune, out, duck, nodes, parts, need: [...need.values()].filter(([by, k]) => !this.takes.has(by + k)), step: 0, next: 0, heat: 0 };
  }
  /** Fades a tune out and unplugs it once it is silent. */
  private away(d: Deck, sec: number) {
    d.out.gain.setTargetAtTime(0, this.c.currentTime, sec / 4);
    d.parts.forEach(p => p.gate.gain.setTargetAtTime(0, this.c.currentTime, sec / 4));
    // a silent source tells when that is, in the time of the sound itself, which stands still in a pause
    const s = this.c.createConstantSource();
    s.offset.value = 0;
    s.connect(d.out);
    s.onended = () => d.nodes.forEach(n => n.disconnect());
    s.start();
    s.stop(this.c.currentTime + sec * 2);
  }
  private wait: Deck | null = null;
  /** Asks for a tune. The one before goes on until the new one's instruments are ready, one worked out in each frame. */
  want(id: TrackId) {
    if (id === this.id && (this.deck || this.wait)) return;
    this.id = id;
    if (this.deck?.id === id) {
      this.wait?.nodes.forEach(n => n.disconnect());
      this.wait = null;
    } else this.wait = this.put(id);
  }
  private swap(d: Deck) {
    const was = this.deck,
      t = this.c.currentTime,
      sharp = TRACKS[d.id].sharp;
    if (was) this.away(was, sharp ? 0.5 : 2.2);
    d.next = t + (was ? (sharp ? 0.15 : 0.9) : 0.05);
    d.heat = was?.heat ?? 0;
    this.deck = d;
    this.wait = null;
    // only the instruments in use are kept: they take room
    const keep = new Set(d.parts.map(p => p.part.by));
    for (const k of this.takes.keys()) if (!keep.has(k.replace(/-?\d+$/, '') as InstrumentId)) this.takes.delete(k);
  }
  /** Every frame. */
  update(heat: number) {
    if (!this.deck && !this.wait) this.wait = this.put(this.id);
    const { wait } = this;
    if (wait) {
      const n = wait.need.pop();
      if (n) this.take(...n);
      else this.swap(wait);
    }
    const d = this.deck,
      t = this.c.currentTime;
    if (!d) return;
    d.heat += (heat - d.heat) * 0.02;
    if (d.next < t - 0.25) d.next = t + 0.04;
    this.play(d, t + AHEAD, d.heat);
  }
  /** Plays on for a moment while the game stands still, all parts in, from the first beat of a bar. Returns when it is over. */
  taste(sec: number) {
    const d = this.deck,
      t = this.c.currentTime;
    if (!d) return t;
    d.step = (Math.ceil(d.step / d.tune.bar) * d.tune.bar) % d.tune.total;
    d.next = Math.max(d.next, t + 0.04);
    const end = d.next + sec;
    this.play(d, end, 0.7);
    return end;
  }
  private play(d: Deck, until: number, heat: number) {
    const { tune, parts } = d,
      t = this.c.currentTime;
    for (const p of parts) {
      const { at = 0, upto = 9 } = p.part,
        open = (at ? smooth(at - 0.05, at + 0.07, heat) : 1) * (1 - smooth(upto - 0.06, upto + 0.06, heat));
      if (Math.abs(open - p.open) > 0.01 || (open !== p.open && (open === 0 || open === 1))) p.gate.gain.setTargetAtTime((p.open = open), t, 0.3);
    }
    while (d.next < until) {
      for (const p of parts) {
        const n = p.notes[d.step];
        if (n && p.open > 0.02) this.note(d, p, n, d.next);
      }
      d.step = (d.step + 1) % tune.total;
      d.next += tune.step;
    }
  }
  private note(d: Deck, { part, into }: Deck['parts'][number], n: Note, at: number) {
    const ins: Instrument = INSTRUMENTS[part.by],
      c = this.c;
    if (part.pump) {
      d.duck.gain.setTargetAtTime(1 - part.pump * n.hard, at, 0.005);
      d.duck.gain.setTargetAtTime(1, at + 0.05, 0.09);
    }
    for (const k of ins.drum ? [0] : n.keys) {
      const t = this.take(part.by, Score.keyOf(ins, k)),
        rate = 2 ** ((k - t.key) / 12);
      into.forEach((to, side) => {
        const s = c.createBufferSource(),
          g = c.createGain(),
          vol = n.hard ** 1.4;
        s.buffer = t.buf;
        s.playbackRate.value = rate;
        s.connect(g).connect(to);
        let end = at + t.buf.duration / rate;
        if (ins.loop) {
          const { swell = 0.05, fade = 0.1, loop } = ins,
            long = n.long * d.tune.step;
          s.loop = true;
          [s.loopStart, s.loopEnd] = loop;
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(vol, at + Math.min(swell, long * 0.8));
          g.gain.setTargetAtTime(0, at + long, fade / 2);
          end = at + long + fade * 3;
          // each side of a wide part, and each note, joins the crowd at another place
          s.start(at, loop[0] ? 0 : ((k * 0.37 + side * 0.9 + d.step * 0.013) % 1) * loop[1]);
        } else {
          g.gain.value = vol;
          if (part.short) {
            g.gain.setValueAtTime(vol, at + n.long * d.tune.step * part.short);
            g.gain.setTargetAtTime(0, at + n.long * d.tune.step * part.short, 0.04);
            end = Math.min(end, at + n.long * d.tune.step * part.short + 0.3);
          }
          s.start(at);
        }
        s.stop(end);
        s.onended = () => (s.disconnect(), g.disconnect());
      });
    }
  }
}
/** How lively it is, from how fast you fly and how long your streak is. Never under `floor`. */
export const heatOf = (speed: number, flow: number, floor: number) => clamp(speed * 0.42 + flow * 0.78, floor, 1);
