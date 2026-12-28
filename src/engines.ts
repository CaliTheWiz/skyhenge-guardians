/* SKYHENGE GUARDIANS / engines.ts
   What each ship sounds like while it flies and while it boosts. Every ship is a different instrument, not one engine at seven
   pitches: a turbine, millstones, blown hollow stone, a singing bowl, a charged coil, a bowed string
   and a note that never stops falling.

   A phone's speaker plays almost nothing under about 300 Hz, so what tells a ship apart always sits above that. The low notes
   are only for headphones and big speakers. */
import { clamp, lerp, rand } from './config';
import type { ChassisId, Throttle } from './types';

type Drive = (s: Throttle, up: number) => void;

/** A curve that turns a rising ramp, -1 to 1, into one struck note: a sharp start that dies away `k` times over. */
const strike = (k: number) => {
  const c = new Float32Array(2048);
  for (let i = 0; i < c.length; i++) {
    const x = i / (c.length - 1);
    c[i] = Math.min(1, x / 0.012) * Math.exp(-x * k) * Math.min(1, (1 - x) / 0.02);
  }
  return c;
};
/** The same ramp turned into a slow, rounded push with no edge to it, -1 to 1. */
const swell = () => Float32Array.from({ length: 1024 }, (_, i) => -Math.cos((i / 1023) * Math.PI * 2));
/** A curve that pushes a sound into its limits, for rasp. */
const crush = (k: number) => {
  const c = new Float32Array(1024);
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh(((i / (c.length - 1)) * 2 - 1) * k);
  return c;
};

/** One of `of` notes spread over a slide of `octaves`. The ramp drives them all, so that as one sinks out of hearing at the
    bottom another has come in at the top. The first curve is how loud note `i` is, the second how far it has slid, in cents. */
const slide = (i: number, of: number, octaves: number) => {
  const loud = new Float32Array(2048),
    cents = new Float32Array(2048);
  for (let k = 0; k < 2048; k++) {
    const p = (k / 2047 + i / of) % 1;
    loud[k] = Math.sin(Math.PI * p) ** 2;
    cents[k] = -p * octaves * 1200;
  }
  return [loud, cents] as const;
};

/** Everything one ship's sound is built from, so that it can all be taken apart again when another ship is chosen. */
class Bench {
  private nodes: AudioNode[] = [];
  private sources: AudioScheduledSourceNode[] = [];
  private last = new Map<AudioParam, number>();
  readonly out: GainNode;
  constructor(
    readonly c: AudioContext,
    readonly noise: AudioBuffer,
    readonly pops: AudioBuffer,
  ) {
    this.out = this.gain(0);
  }
  keep<T extends AudioNode>(n: T) {
    this.nodes.push(n);
    return n;
  }
  gain(v: number, ...to: (AudioNode | AudioParam)[]) {
    const g = this.keep(this.c.createGain());
    g.gain.value = v;
    for (const n of to) n instanceof AudioParam ? g.connect(n) : g.connect(n);
    return g;
  }
  osc(type: OscillatorType, f: number, ...to: AudioNode[]) {
    const o = this.keep(this.c.createOscillator());
    o.type = type;
    o.frequency.value = f;
    for (const n of to) o.connect(n);
    o.start();
    this.sources.push(o);
    return o;
  }
  /** Noise that never stops: smooth hiss, or `pops` for a crackle. */
  hiss(to: AudioNode[], buffer = this.noise, rate = 1) {
    const s = this.keep(this.c.createBufferSource());
    s.buffer = buffer;
    s.loop = true;
    s.playbackRate.value = rate;
    for (const n of to) s.connect(n);
    s.start(0, Math.random() * buffer.duration);
    this.sources.push(s);
    return s;
  }
  filt(type: BiquadFilterType, f: number, q: number, to: AudioNode) {
    const b = this.keep(this.c.createBiquadFilter());
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(to);
    return b;
  }
  curve(c: Float32Array<ArrayBuffer>, ...to: (AudioNode | AudioParam)[]) {
    const w = this.keep(this.c.createWaveShaper());
    w.curve = c;
    for (const n of to) n instanceof AudioParam ? w.connect(n) : w.connect(n);
    return w;
  }
  /** Where a sound sits, or straight through in a browser with no panner. The second value is what to swing, if anything. */
  pan(to: AudioNode): [AudioNode, AudioParam | null] {
    if (!this.c.createStereoPanner) return [this.gain(1, to), null];
    const p = this.keep(this.c.createStereoPanner());
    p.connect(to);
    return [p, p.pan];
  }
  /** Glides a setting to a new value. Called every frame, so it does nothing when nothing changed. */
  to(p: AudioParam, v: number, slow = 0.08) {
    const was = this.last.get(p);
    if (was !== undefined && Math.abs(was - v) <= Math.abs(v) * 0.002) return;
    this.last.set(p, v);
    p.setTargetAtTime(v, this.c.currentTime, slow);
  }
  /** Fades out, then unplugs every part. */
  scrap() {
    const t = this.c.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0, t, 0.05);
    let left = this.sources.length;
    for (const s of this.sources) {
      s.onended = () => {
        if (!--left) for (const n of this.nodes) n.disconnect();
      };
      s.stop(t + 0.4);
    }
  }
}

/* Each of these builds a ship's sound once and hands back what to do with it every frame. `s.go` is speed, 0 still and 1 flat
   out in a boost; `s.hold` is the boost held; `s.rush` the kick from a ring or a drift; `s.wound` a drift filling up. `up` is how
   lively the run is going, 0 to 1. */
const VOICES: Record<ChassisId, (b: Bench) => Drive> = {
  /** Arrow, a jet. A turbine's whine that climbs with speed over a rush of air; the boost is an afterburner, which tears. */
  interceptor(b) {
    const whine = b.gain(0, b.out),
      fan = b.osc('triangle', 700, whine),
      stage = b.osc('sine', 1064, b.gain(0.5, whine)),
      rush = b.gain(0, b.out),
      air = b.filt('bandpass', 700, 0.7, rush),
      low = b.gain(0, b.out),
      burn = b.gain(0, b.out),
      // the tear in it: the roar's own loudness is thrown about by a slower, rougher noise
      flame = b.gain(0.35, b.filt('bandpass', 560, 0.6, burn)),
      jolt = b.gain(5, flame.gain);
    b.hiss([air, b.filt('lowpass', 190, 0.8, low), b.curve(crush(3), flame)]);
    b.hiss([b.filt('lowpass', 34, 0.7, jolt)], b.noise, 0.83);
    return (s, up) => {
      const f = 430 + s.go * 1000 + s.hold * 260 + s.rush * 260 + s.wound * 500 + up * 120;
      b.to(fan.frequency, f, 0.16); // a turbine is heavy: it runs up and down behind the throttle
      b.to(stage.frequency, f * 1.52, 0.16);
      b.to(whine.gain, 0.008 + s.go * 0.017 + s.wound * 0.012, 0.12);
      b.to(air.frequency, 480 + s.go * 900);
      b.to(rush.gain, 0.012 + s.go * s.go * 0.085 + s.rush * 0.05);
      b.to(low.gain, 0.16 + s.go * 0.3 + s.hold * 0.3);
      b.to(burn.gain, s.hold * 0.17, s.hold ? 0.05 : 0.14);
    };
  },
  /** Hammer, a heavy hovercraft: millstones turning over, one low, steady rumble. Its trip-hammers are only a soft push inside
      that, felt more than heard, and none at all while it hangs still. */
  vanguard(b) {
    const beat = b.osc('sawtooth', 3),
      body = b.gain(0, b.out),
      heave = b.gain(1, body),
      push = b.gain(0, heave.gain),
      grind = b.gain(0, b.out),
      jaw = b.filt('bandpass', 430, 3, grind),
      teeth = b.gain(0.5, jaw);
    beat.connect(b.curve(swell(), push, b.gain(0.08, teeth.gain)));
    const stone = b.filt('bandpass', 380, 1.6, b.gain(1.5, heave)),
      gut = b.filt('lowpass', 420, 1.5, heave),
      mill = b.osc('sawtooth', 46, teeth, b.gain(0.5, gut)),
      mill2 = b.osc('square', 69.6, b.gain(0.6, teeth), b.gain(0.25, gut));
    b.hiss([stone]);
    return (s, up) => {
      b.to(beat.frequency, 3 + s.go * 3.6 + s.hold * 2 + s.rush + s.wound * 2 + up * 0.5, 0.1);
      b.to(push.gain, s.go * (0.24 - s.hold * 0.1), 0.2);
      b.to(stone.frequency, 340 + s.go * 190 + s.wound * 160);
      b.to(gut.frequency, 360 + s.go * 260 + s.wound * 200);
      b.to(body.gain, 0.04 + s.go * 0.14 + s.rush * 0.04, 0.15);
      // the Ram: stone teeth on top of it
      b.to(jaw.frequency, 380 + s.hold * 260 + s.go * 160);
      b.to(mill.frequency, 44 + s.go * 22 + s.hold * 14);
      b.to(mill2.frequency, 66.6 + s.go * 33 + s.hold * 21);
      b.to(grind.gain, s.go * 0.03 + s.hold * 0.36, s.hold ? 0.06 : 0.2);
    };
  },
  /** Shadow, a glider: no engine at all, and far quieter than any other ship, because it is the one that sneaks. Air blown across hollow stone, wandering. In Phase the air goes and a voice is left,
      turned inside out. */
  phantom(b) {
    const breath = b.gain(0, b.out),
      sway = b.gain(0.75, breath),
      slow = b.osc('sine', 0.31, b.gain(0.28, sway.gain)),
      drift = b.gain(90), // cents: it is never quite in tune with itself
      hollows: [BiquadFilterNode, number][] = [
        [1, 1],
        [1.5, 0.8],
        [2.67, 0.55],
      ].map(([r, v]) => [b.filt('bandpass', 300 * r, 34, b.gain(v * 5, sway)), r]);
    b.osc('sine', 0.23, drift);
    for (const [h] of hollows) drift.connect(h.detune);
    const sigh = b.filt('bandpass', 1300, 0.6, b.gain(0.05, sway));
    b.hiss([...hollows.map(h => h[0]), sigh]);
    // Phase: a chord fed back through a short, sliding delay, which sweeps a hollow through it
    const under = b.gain(0, b.out),
      comb = b.keep(b.c.createDelay(0.05)),
      again = b.gain(0.74, comb),
      mix = b.gain(1, under, comb);
    comb.delayTime.value = 0.0032;
    comb.connect(again);
    comb.connect(b.gain(-0.9, under));
    b.osc('sine', 0.7, b.gain(0.0024, comb.delayTime));
    for (const f of [220, 221.7, 329.6, 440, 443, 659.3]) b.osc('sawtooth', f, b.gain(0.1, mix));
    b.hiss([b.filt('bandpass', 1700, 0.5, b.gain(0.03, mix))], b.noise, 0.7);
    return (s, up) => {
      const f = 270 + s.go * 250 + s.rush * 80 + s.wound * 190 + up * 30;
      for (const [h, r] of hollows) b.to(h.frequency, f * r, 0.3);
      b.to(slow.frequency, 0.31 + s.go * 0.5, 0.3);
      b.to(sigh.frequency, 900 + s.go * 900, 0.2);
      b.to(breath.gain, (0.014 + s.go * 0.046 + s.rush * 0.015) * (1 - s.hold), s.hold ? 0.05 : 0.25);
      b.to(under.gain, s.hold * 0.062, s.hold ? 0.09 : 0.2);
    };
  },
  /** Halo, a hull in a stone ring: a bowl that sings one steady chord. The note never climbs; the ring's turning goes round your
      head, faster with speed. Slowing time drops it an octave and leaves a clock. */
  orrery(b) {
    const bowl = b.gain(0, b.out),
      upper = b.gain(1, bowl), // all but the lowest note, which a phone loses once it has dropped an octave
      turn = b.osc('sine', 0.8),
      notes: [OscillatorNode, number][] = [];
    // [note, loudness, how much its place swings]
    [
      [293.7, 0.5, 0.7],
      [294.9, 0.42, -0.7],
      [440, 0.3, 0.5],
      [441.6, 0.24, -0.5],
      [810, 0.1, 0.9],
      [1586, 0.045, -0.9],
    ].forEach(([f, v, side]) => {
      const [seat, where] = b.pan(f < 300 ? bowl : upper),
        swell = b.gain(v, seat);
      turn.connect(b.gain(v * 0.62 * Math.sign(side), swell.gain));
      if (where) turn.connect(b.gain(side, where));
      notes.push([b.osc('sine', f, swell), f]);
    });
    const stone = b.gain(0, b.out),
      rub = b.gain(0.5, stone);
    turn.connect(b.gain(0.45, rub.gain));
    b.hiss([b.filt('bandpass', 420, 2.4, rub)]);
    const clock = b.gain(0, b.out),
      tick = b.gain(0, clock),
      tock = b.gain(0, clock),
      hand = b.osc('sawtooth', 2.6),
      other = b.osc('sawtooth', 1.3);
    hand.connect(b.curve(strike(42), tick.gain));
    other.connect(b.curve(strike(84), tock.gain));
    b.osc('triangle', 1175, tick);
    b.osc('triangle', 1760, tock);
    return (s, up) => {
      const low = s.hold ? 0.5 : 1;
      for (const [o, f] of notes) b.to(o.frequency, f * low * (1 + s.wound * 0.12), 0.16);
      b.to(turn.frequency, s.hold ? 0.55 : 0.7 + s.go * 5.2 + s.spin * 3.4 + s.rush * 2 + s.wound * 3, 0.25);
      b.to(bowl.gain, 0.04 + s.go * 0.072 + up * 0.012 + s.hold * 0.2);
      b.to(upper.gain, s.hold ? 3 : 1);
      b.to(stone.gain, 0.04 + s.go * 0.3);
      b.to(clock.gain, s.hold * 0.6, 0.05);
    };
  },
  /** Spark, a lightning rod: the warm hum of a charged coil, never quite steady. Held in a boost, the hum opens out and
      shivers. Nothing in it is sharp: raw crackle and buzz were harsh within a minute. */
  dragonfly(b) {
    const hum = b.gain(0, b.out),
      flutter = b.gain(0.8, hum),
      lid = b.filt('lowpass', 700, 0.9, flutter),
      coil = b.osc('sawtooth', 110, b.gain(0.5, lid)),
      coil2 = b.osc('triangle', 221.6, b.gain(0.8, lid)),
      snaps = b.gain(0, b.out),
      open = b.gain(0, b.out),
      shiver = b.gain(0.7, b.filt('lowpass', 1500, 0.6, open)),
      high = b.osc('triangle', 440, b.gain(0.6, shiver)),
      high2 = b.osc('triangle', 663, b.gain(0.4, shiver)),
      wave = b.osc('sine', 17, b.gain(0.28, shiver.gain));
    b.hiss([b.filt('lowpass', 9, 0.7, b.gain(8, flutter.gain))]);
    const tiny = b.hiss([b.filt('bandpass', 1300, 0.8, snaps)], b.pops, 0.35);
    return (s, up) => {
      const f = 104 + s.go * 92 + s.hold * 26 + s.rush * 30 + s.wound * 90 + up * 12;
      b.to(coil.frequency, f, 0.03); // no weight to it: it answers at once
      b.to(coil2.frequency, f * 2.014, 0.03);
      b.to(high.frequency, f * 3.01, 0.03);
      b.to(high2.frequency, f * 4.53, 0.03);
      b.to(lid.frequency, 520 + s.go * 620 + s.hold * 300, 0.05);
      b.to(hum.gain, 0.036 + s.go * 0.076 + s.hold * 0.01, 0.05);
      b.to(tiny.playbackRate, 0.3 + s.go * 0.25, 0.1);
      b.to(snaps.gain, 0.05 + s.go * 0.1, 0.05);
      b.to(wave.frequency, 13 + s.go * 6, 0.1);
      b.to(open.gain, s.hold * 0.078, s.hold ? 0.07 : 0.14);
    };
  },
  /** Needle: one taut string, bowed. It is nearly silent at rest, and slides up its note with every dart. The boost puts the
      bow on two strings and shakes it. */
  needle(b) {
    const bow = b.gain(0, b.out),
      shiver = b.gain(0.8, bow),
      wood = [
        [560, 3, 1],
        [1150, 4, 0.8],
        [2700, 3, 0.35],
      ].map(([f, q, v]) => b.filt('bandpass', f, q, b.gain(v, shiver))),
      string = b.osc('sawtooth', 294, ...wood),
      wobble = b.gain(9, string.detune),
      two = b.gain(0, ...wood),
      upper = b.osc('sawtooth', 441, two),
      shake = b.osc('triangle', 12.5, b.gain(0, shiver.gain)),
      depth = b.gain(0, shiver.gain),
      rosin = b.gain(0, b.out);
    wobble.connect(upper.detune);
    shake.connect(depth);
    b.osc('sine', 5.6, wobble);
    b.hiss([b.filt('bandpass', 3400, 1.2, rosin)]);
    return (s, up) => {
      const f = 294 * 2 ** (s.go * 1.15 + s.rush * 0.2 + s.wound * 0.4 + up * 0.08);
      b.to(string.frequency, f, 0.035);
      b.to(upper.frequency, f * 1.5, 0.035);
      b.to(two.gain, s.hold * 0.8, 0.05);
      b.to(depth.gain, s.hold * 0.62, 0.05);
      b.to(bow.gain, 0.02 + s.go * 0.1 + s.hold * 0.01, 0.05);
      b.to(rosin.gain, 0.004 + s.go * 0.035 + s.hold * 0.02, 0.05);
    };
  },
  /** Shard: no engine either, because it doesn't fly, it falls. A note that slides down for ever and never lands, steeper the
      faster it goes, with now and then a soft chink of loose glass, far under it. The boost is the drop itself, wind and all. */
  shard(b) {
    const fall = b.gain(0, b.out),
      ramp = b.osc('sawtooth', 0.03),
      N = 5;
    for (let i = 0; i < N; i++) {
      const [loud, cents] = slide(i, N, N),
        v = b.gain(0, fall),
        o = b.osc('triangle', 4700, v);
      ramp.connect(b.curve(loud, v.gain));
      ramp.connect(b.curve(cents, o.detune));
    }
    const chink = b.gain(0, b.out),
      glass = [
        [1175, 1],
        [1760, 0.7],
        [2637, 0.4],
      ].map(([f, v]) => b.filt('bandpass', f, 60, b.gain(v, chink))),
      loose = b.hiss(glass, b.pops, 0.5),
      drop = b.gain(0, b.out),
      gale = b.filt('bandpass', 900, 0.8, drop),
      flap = b.gain(0.5, gale);
    b.hiss([flap]);
    b.osc('sine', 5.5, b.gain(0.16, flap.gain)); // the wind flutters in the gaps, softly: a beat you can count wears thin
    return (s, up) => {
      b.to(ramp.frequency, 0.012 + s.go * 0.05 + s.hold * 0.16 + s.rush * 0.1 + s.wound * 0.1 + up * 0.01, 0.12);
      b.to(fall.gain, 0.008 + s.go * 0.022 + s.hold * 0.016, 0.1);
      b.to(loose.playbackRate, 0.16 + s.go * 0.22, 0.1);
      b.to(chink.gain, (0.25 + s.go * 0.55) * (1 - s.hold), 0.08); // in the boost the pieces fall in line and stop knocking
      b.to(gale.frequency, 700 + s.go * 900);
      b.to(drop.gain, s.go * 0.03 + s.hold * 0.17, s.hold ? 0.12 : 0.08);
    };
  },
};
/** How much of the ordinary rush of wind each ship lets you hear over itself. */
const WIND: Record<ChassisId, number> = { interceptor: 0.3, vanguard: 0.16, phantom: 0.02, orrery: 0.12, dragonfly: 0.14, needle: 0.22, shard: 0.12 };

/** The ship you are flying, as a sound. Only one is ever plugged in, and changing ship crossfades to the next. */
export class Engines {
  private kind: ChassisId | null = null;
  private bench: Bench | null = null;
  private drive: Drive = () => {};
  private pops: AudioBuffer;
  private revT = 0;
  private held = 0;
  private then = 0;
  constructor(
    private readonly c: AudioContext,
    private readonly noise: AudioBuffer,
    private readonly to: AudioNode,
    /** Called as a held boost ends. */
    private readonly onLetGo: (kind: ChassisId) => void,
  ) {
    // a crackle: silence with sharp little snaps in it, no two the same distance apart
    const sr = c.sampleRate;
    this.pops = c.createBuffer(1, sr * 3, sr);
    const d = this.pops.getChannelData(0);
    for (let at = 0; at < d.length; at += Math.floor(sr * 0.05 * -Math.log(1 - Math.random() * 0.98))) {
      const v = rand(0.25, 1) * (Math.random() < 0.5 ? -1 : 1),
        n = Math.floor(sr * rand(0.0006, 0.004));
      for (let i = 0; i < n && at + i < d.length; i++) d[at + i] += (Math.random() * 1.2 - 0.6 + v * (i < 4 ? 1 : 0.4)) * (1 - i / n) ** 2;
      at++;
    }
  }
  wind(kind: ChassisId) {
    return WIND[kind];
  }
  /** Forgets a boost that was cut off by a restart, so that its ending isn't heard in the next run. */
  hush() {
    this.held = 0;
  }
  update(kind: ChassisId, s: Throttle, up: number, alive: number, live: boolean) {
    const t = this.c.currentTime,
      dt = clamp(t - this.then, 0, 0.1);
    this.then = t;
    if (kind !== this.kind) {
      this.revT = this.kind && !live ? 1 : 0; // chosen on the menu, a ship revs once so you hear what you picked
      this.held = 0;
      this.kind = kind;
      this.bench?.scrap();
      const b = (this.bench = new Bench(this.c, this.noise, this.pops));
      b.out.connect(this.to);
      this.drive = VOICES[kind](b);
    }
    if (s.hold) this.held += dt;
    else {
      if (this.held > 0.25 && live && alive) this.onLetGo(kind);
      this.held = 0;
    }
    this.revT = Math.max(0, this.revT - dt / 1.5);
    if (live) this.revT = 0;
    const rev = Math.sin(Math.PI * this.revT ** 1.6); // up quickly, down slowly
    this.drive(rev ? { ...s, go: Math.max(s.go, rev * 0.72) } : s, up);
    this.bench?.to(this.bench.out.gain, lerp(alive, 1, alive && rev), 0.08);
  }
}
