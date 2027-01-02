/* SKYHENGE GUARDIANS / audio.ts
   Every sound is synthesised here. Signal flow:

     engine, wind, foley, one-shots ─► master ─┬─► out (mute) ─► slow-motion filter ─► compressor ─► speakers
     music (src/score.ts) ─────────────────────┤
     each also has a send, wet or musicWet ────┴─ by way of the canyon convolver (parallel, never dries out the direct sound)

   The two volume sliders set master with wet, and music with musicWet. */
import { CFG, clamp, rand, smooth, len } from './config';
import { Engines } from './engines';
import { Score, heatOf } from './score';
import type { TrackId } from './tracks';
import type { ChassisConfig, ChassisId, Throttle, ToneOptions } from './types';

type BombKind = ChassisConfig['bomb'];

/* =====================================================================
   3. AUDIO ENGINE (everything synthesised, no samples)
   ===================================================================== */
/** A panner where the browser has one, otherwise a plain pass-through. */
type Panner = StereoPannerNode | GainNode;
/** What has a volume of its own. */
export type Bus = 'music' | 'effects';
const LOUD = { master: 0.8, wet: 0.5, music: 0.72, musicWet: 0.5 };
export class AudioEngine {
  ctx: AudioContext | null;
  muted: boolean;
  /** The tune this place has, and how lively it is there at the least, 0 to 1. */
  private tune: TrackId = 'title';
  private least = 0;
  voices: Map<AudioScheduledSourceNode, AudioParam>;
  ear: { x: number; z: number; yaw: number };
  /** How far up each slider is, 0 to 1. */
  readonly volume: Record<Bus, number> = { music: 1, effects: 1 };
  out!: GainNode;
  /** The last thing before the speaker, shut while the game is paused. */
  gate!: GainNode;
  master!: GainNode;
  musicWet!: GainNode;
  muffle!: BiquadFilterNode;
  noise!: AudioBuffer;
  wet!: GainNode;
  windF!: BiquadFilterNode;
  windG!: GainNode;
  engines!: Engines;
  scrapeG!: GainNode;
  scrapeP!: Panner;
  scrapeF!: [BiquadFilterNode, number][];
  fallsG!: GainNode;
  simmerG!: GainNode;
  simmerF!: BiquadFilterNode;
  stormG!: GainNode;
  stormF!: BiquadFilterNode;
  fallsP!: Panner;
  music!: GainNode;
  score!: Score;

  private trial: AudioContext | null = null;

  constructor() {
    this.ctx = null;
    this.muted = false;
    this.voices = new Map(); // one-shot source -> its volume
    this.ear = { x: 0, z: 0, yaw: 0 };
  }
  unlock(sure = false) {
    if (this.ctx) {
      if (this.ctx.state !== 'running') this.suspend(false); // also covers iOS 'interrupted' after a call or an app switch
      return;
    }
    const AC = window.AudioContext;
    if (!AC) return;
    // A press on a controller is not enough for most browsers. A context that has to wait would play everything it was
    // asked for in the meantime at once, so find out with an empty one first
    if (!sure && navigator.userActivation?.hasBeenActive === false) {
      if (this.trial) return;
      const t = (this.trial = new AC());
      t.onstatechange = () => {
        if (t.state !== 'running') return;
        t.onstatechange = null;
        t.close();
        if (!this.ctx) this.unlock(true);
      };
      t.resume().catch(() => {});
      return;
    }
    const c = (this.ctx = new AC()),
      { music, effects } = this.volume;
    this.out = this.gain(this.muted ? 0 : 1);
    this.master = this.gain(LOUD.master * effects * effects);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 14;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.16; // master bus glue, stops stacked explosions from clipping
    const trim = this.gain(0.92);
    this.gate = this.gain(1);
    this.muffle = c.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 20000;
    this.master.connect(this.out).connect(this.muffle).connect(comp).connect(trim).connect(this.gate).connect(c.destination);
    const len = c.sampleRate * 2,
      nb = (this.noise = c.createBuffer(1, len, c.sampleRate)),
      nd = nb.getChannelData(0);
    for (let i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    const verb = c.createConvolver(),
      pre = c.createDelay(0.2),
      hp = c.createBiquadFilter(),
      back = this.gain(0.85);
    verb.buffer = this.canyon(3.4);
    pre.delayTime.value = 0.024;
    hp.type = 'highpass';
    hp.frequency.value = 180; // keep the low end out of the echo so it stays clear
    this.wet = this.gain(LOUD.wet * effects * effects);
    this.musicWet = this.gain(LOUD.musicWet * music * music);
    this.musicWet.connect(pre);
    this.wet.connect(pre).connect(hp).connect(verb).connect(back).connect(this.out);

    // the ship you fly (src/engines.ts), over band-passed wind
    this.engines = new Engines(c, nb, this.master, kind => this.letGo(kind));
    const wind = c.createBufferSource();
    wind.buffer = nb;
    wind.loop = true;
    this.windF = c.createBiquadFilter();
    this.windF.type = 'bandpass';
    this.windF.Q.value = 0.8;
    this.windG = this.gain(0);
    wind.connect(this.windF).connect(this.windG).connect(this.master);
    wind.start();
    this.foley(c, wind);

    this.music = this.gain(LOUD.music * music * music);
    this.music.connect(this.out);
    this.score = new Score(c, this.music, this.musicWet);
    this.score.want(this.tune);
  }
  /** Canyon impulse: a few hard slaps off opposite walls, each duller than the last, over a diffuse tail. */
  canyon(sec: number) {
    const c = this.live,
      sr = c.sampleRate,
      ir = c.createBuffer(2, sr * sec, sr),
      slaps = [
        [0.071, 0.85, 0.2],
        [0.118, 0.7, 0.8],
        [0.193, 0.58, 0.1],
        [0.284, 0.46, 0.9],
        [0.402, 0.34, 0.35],
        [0.561, 0.24, 0.65],
        [0.78, 0.15, 0.5],
      ];
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < d.length; i++) {
        const t = i / sr,
          k = 0.75 * Math.exp(-t * 1.5) + 0.05;
        lp += (Math.random() * 2 - 1 - lp) * k;
        d[i] = lp * Math.exp(-t * 2.5) * 0.34 * smooth(0, 0.05, t);
      } // the tail darkens as it decays
      for (const [at, vol, side] of slaps) {
        const a = (ch ? side : 1 - side) * vol,
          n = Math.floor(at * sr),
          w = Math.floor(sr * (0.003 + at * 0.016));
        for (let i = 0; i < w && n + i < d.length; i++) d[n + i] += (Math.random() * 2 - 1) * a * (1 - i / w) ** 2;
      }
    }
    return ir;
  }
  /** Continuous foley voices: hull scrape (noise ringing three metal modes) and distant falling water. Silent until driven. */
  foley(c: AudioContext, src: AudioNode) {
    this.scrapeG = this.gain(0);
    this.scrapeP = this.panner();
    this.scrapeG.connect(this.scrapeP).connect(this.master);
    this.scrapeP.connect(this.wet);
    this.scrapeF = [
      [1130, 14, 0.9],
      [2370, 20, 0.7],
      [4080, 24, 0.5],
    ].map(([f, q, v]): [BiquadFilterNode, number] => {
      const b = c.createBiquadFilter(),
        g = this.gain(v * 2.6);
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q;
      src.connect(b).connect(g).connect(this.scrapeG);
      return [b, f];
    });
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    this.fallsG = this.gain(0);
    this.fallsP = this.panner();
    src.connect(lp).connect(this.fallsG).connect(this.fallsP).connect(this.master);
    // the lava's heat: low noise that flutters unevenly, the way a fire roars. Two slow wobbles that never line up do the fluttering
    this.simmerF = c.createBiquadFilter();
    this.simmerF.type = 'bandpass';
    this.simmerF.frequency.value = 260;
    this.simmerF.Q.value = 0.7;
    const flutter = this.gain(0.5);
    for (const f of [7.3, 12.7]) {
      const o = c.createOscillator(),
        a = this.gain(0.24);
      o.frequency.value = f;
      o.connect(a).connect(flutter.gain);
      o.start();
    }
    this.simmerG = this.gain(0);
    src.connect(this.simmerF).connect(flutter).connect(this.simmerG).connect(this.master);
    // a wall of sand coming on: deep under everything, with grit in it that comes up as it nears
    this.stormF = c.createBiquadFilter();
    this.stormF.type = 'lowpass';
    this.stormF.frequency.value = 90;
    this.stormF.Q.value = 0.9;
    this.stormG = this.gain(0);
    src.connect(this.stormF).connect(this.stormG).connect(this.master);
  }
  /** Grinding metal for glancing hits. Pitch follows speed; the gain falls away by itself when contact ends. */
  scrape(speed: number, force: number, pan: number) {
    if (!this.ctx) return;
    const t = this.now,
      g = this.scrapeG.gain;
    for (const [b, f] of this.scrapeF) b.frequency.setTargetAtTime(f * (0.72 + speed * 0.5) * rand(0.92, 1.08), t, 0.02);
    if ('pan' in this.scrapeP) this.scrapeP.pan.setTargetAtTime(pan, t, 0.02);
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.1 + force * 0.26, t, 0.006);
    g.setTargetAtTime(0, t + 0.05, 0.05);
  }
  falls(vol: number, pan: number) {
    if (!this.ctx) return;
    this.fallsG.gain.setTargetAtTime(vol, this.now, 0.25);
    if ('pan' in this.fallsP) this.fallsP.pan.setTargetAtTime(pan, this.now, 0.15);
  }
  /** The roar of the lava's heat under the hull, 0 to 1. It brightens as it grows. */
  simmer(k: number) {
    if (!this.ctx) return;
    this.simmerG.gain.setTargetAtTime(k * 0.34, this.now, 0.08);
    this.simmerF.frequency.setTargetAtTime(240 + k * 620, this.now, 0.1);
  }
  /** The storm behind the race, 0 to 1. */
  storm(k: number) {
    if (!this.ctx) return;
    this.stormG.gain.setTargetAtTime(k * 0.8, this.now, 0.3);
    this.stormF.frequency.setTargetAtTime(80 + k * k * 420, this.now, 0.3);
  }
  /** Where a sound sits for the listener: stereo position, loudness, and how much echo distance adds. */
  place(x: number, z: number) {
    const d = len(x - this.ear.x, z - this.ear.z) || 1;
    return {
      pan: this.panOf(x, z),
      vol: clamp(1.18 - d / 150, 0.22, 1),
      wet: 0.25 + clamp(d / 110, 0, 1) * 0.55,
    };
  }
  /** Stereo position alone, for sounds that are re-aimed every frame. */
  panOf(x: number, z: number) {
    const e = this.ear,
      dx = x - e.x,
      dz = z - e.z,
      d = len(dx, dz) || 1;
    return clamp((dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / d, -1, 1) * 0.8 * smooth(2, 16, d);
  }
  /** Which tune belongs here. The boss fights set `least`, so that the drums never drop out of one. */
  play(tune: TrackId, least = 0) {
    this.tune = tune;
    this.least = least;
    if (this.ctx) this.score.want(tune);
  }
  panner(): Panner {
    return 'createStereoPanner' in this.live ? this.live.createStereoPanner() : this.gain(1);
  }
  gain(v: number) {
    const g = this.live.createGain();
    g.gain.value = v;
    return g;
  }
  /** The running context, for code that only runs once sound is unlocked. */
  get live() {
    if (!this.ctx) throw new Error('Sound is still locked');
    return this.ctx;
  }
  get now() {
    return this.live.currentTime;
  }
  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 1, this.now, 0.03);
  }
  /** Turns the music or everything else up or down. Ears hear in ratios, so the slider is squared: half way sounds like half. */
  setVolume(bus: Bus, v: number) {
    this.volume[bus] = clamp(v, 0, 1);
    this.level();
  }
  private level(slow = 0.03) {
    if (!this.ctx) return;
    const { effects } = this.volume,
      music = this.stilled ? 0 : this.volume.music,
      to = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, this.now, slow);
    to(this.master, LOUD.master * effects * effects);
    to(this.wet, LOUD.wet * effects * effects);
    to(this.music, LOUD.music * music * music);
    to(this.musicWet, LOUD.musicWet * music * music);
  }
  private stilled = false;
  /** No music at all, and then the tune that has been waiting under it, which comes in as slowly as asked. */
  still(on: boolean, slow = 0.7) {
    if (on === this.stilled || !this.ctx) return;
    this.stilled = on;
    this.level(on ? 0.12 : slow);
  }
  private tasted = 0;
  /** Lets you hear what a slider does while it moves: a moment of the music with all its parts, or a ring's chime. */
  taste(bus: Bus) {
    if (!this.ctx || this.now < this.tasted) return;
    if (bus === 'music') {
      this.tasted = this.score.taste(1.2) - 0.08;
    } else {
      this.chime(2);
      this.tasted = this.now + 0.45;
    }
  }
  /** Slow motion sounds like it: everything ducks behind a low-pass. */
  slow(on: boolean) {
    if (this.ctx) this.muffle.frequency.setTargetAtTime(on ? 780 : 20000, this.now, on ? 0.06 : 0.18);
  }
  private stop = 0;
  /** Stops all sound, or lets it go on. Stopping dead cuts every wave off in the middle, which clicks, and buzzes on some phones, so it fades
      out first: too quickly to notice, but all the way. */
  suspend(on: boolean) {
    clearTimeout(this.stop);
    if (!this.ctx) return;
    this.gate.gain.setTargetAtTime(on ? 0 : 1, this.now, on ? 0.012 : 0.02);
    if (on) this.stop = window.setTimeout(() => this.ctx?.suspend(), 140);
    else this.ctx.resume();
  }

  /** Every frame. `speed01` is forward speed, for the wind and the score; `s` is what the ship itself is doing. */
  engine(ship: ChassisId, s: Throttle, speed01: number, boost: number, drift: number, alive: number, flow = 1, live = false) {
    if (!this.ctx) return;
    const t = this.now,
      fl = (flow - 1) / 7;
    this.engines.update(ship, s, fl, alive, live);
    this.windF.frequency.setTargetAtTime(420 + speed01 * 1300 + boost * 900, t, 0.1);
    this.windG.gain.setTargetAtTime(alive * this.engines.wind(ship) * (speed01 * speed01 * 0.07 + boost * 0.07 + drift * 0.05), t, 0.1);
    this.score.update(live ? heatOf(speed01, fl, this.least) : 0.04);
  }
  /** The ship and the wind around it go silent until the next `engine`. Everything else plays on, so a menu keeps its own sounds. */
  rest() {
    if (!this.ctx) return;
    this.engines.rest();
    this.windG.gain.setTargetAtTime(0, this.now, 0.05);
  }
  /** Unplugs a one-shot voice the moment it ends, and remembers it until then so a restart can cut it short. */
  track(src: AudioScheduledSourceNode, out: GainNode, ...chain: AudioNode[]) {
    this.voices.set(src, out.gain);
    src.onended = () => {
      this.voices.delete(src);
      src.disconnect();
      out.disconnect();
      for (const n of chain) n.disconnect();
    };
  }
  /** Stops every one-shot still ringing. The engine and music keep running. */
  hush() {
    if (!this.ctx) return;
    this.engines.hush();
    for (const [src, vol] of this.voices) {
      vol.cancelScheduledValues(this.now);
      vol.setTargetAtTime(0, this.now, 0.01);
      src.stop(this.now + 0.05);
    }
  }
  close() {
    if (!this.ctx) return;
    this.hush();
    clearTimeout(this.stop);
    this.ctx.close();
    this.ctx = null;
  }
  tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    vol: number,
    { at = 0, attack = 0.004, wet = 0, pan = 0 }: ToneOptions = {},
  ) {
    const c = this.live,
      t = this.now + at,
      o = c.createOscillator(),
      g = this.gain(0);
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    o.connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.master);
    } else g.connect(this.master);
    if (wet) {
      const w = this.gain(wet);
      g.connect(w).connect(this.wet);
    }
    o.start(t);
    o.stop(t + dur + 0.03);
    this.track(o, g);
    return o;
  }
  hiss(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 1, wet = 0, pan = 0, at = 0) {
    const c = this.live,
      t = this.now + at,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = this.gain(0);
    s.buffer = this.noise;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    if (at) g.gain.setValueAtTime(0, this.now);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    s.connect(f).connect(g);
    if (pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.master);
    } else g.connect(this.master);
    if (wet) {
      const w = this.gain(wet);
      g.connect(w).connect(this.wet);
    }
    s.start(t, Math.random());
    s.stop(t + dur + 0.03);
    this.track(s, g, f);
  }
  /** The same noise, but it comes up slowly to its loudest, `peak` of the way through, and is let go. */
  private swell(type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, { q = 1, wet = 0, pan = 0, at = 0, peak = 0.85 } = {}) {
    const c = this.live,
      t = this.now + at,
      s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = this.gain(0),
      p = c.createStereoPanner();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur * peak);
    g.gain.setValueAtTime(0.0004, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * peak);
    g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(this.master);
    if (wet) g.connect(this.gain(wet)).connect(this.wet);
    s.start(t, Math.random());
    s.stop(t + dur + 0.03);
    this.track(s, g, f, p);
  }
  /* The story before the first run. */
  /** An evening at the water: a breath of wind, and small waves that come in one after another. */
  evening(D: number) {
    if (!this.ctx) return;
    this.swell('bandpass', 240, 420, D * 1.3, 0.55, { q: 0.6, wet: 0.3, pan: -0.3, peak: 0.45 });
    this.swell('bandpass', 700, 520, D, 0.16, { q: 0.8, wet: 0.4, pan: 0.5, peak: 0.6 });
    for (let at = 0.1; at < D - 0.6; at += rand(0.5, 0.8)) {
      this.swell('lowpass', 500, 1500, 0.7, 0.34, { q: 0.8, pan: rand(-0.7, 0.7), at, peak: 0.35 });
      this.tone('sine', rand(380, 620), rand(700, 900), 0.06, 0.06, { at: at + 0.25, pan: rand(-0.6, 0.6), wet: 0.4 });
    }
  }
  /** Something coming up from a long way down: hardly a sound yet, and then in your chest. */
  brew(D: number) {
    if (!this.ctx) return;
    this.tone('sine', 31, 43, D, 0.5, { attack: D * 0.8 });
    this.tone('sawtooth', 46, 62, D, 0.07, { attack: D * 0.85, wet: 0.6 });
    this.tone('sawtooth', 46.7, 65.5, D, 0.06, { attack: D * 0.85, wet: 0.6 });
    this.swell('lowpass', 80, 340, D, 0.45, { q: 0.9, wet: 0.3 });
  }
  /** A bubble bursts. The wide ones are low. */
  plop(wide: number, pan: number) {
    if (!this.ctx) return;
    const f = (rand(0.85, 1.15) * 330) / (0.5 + wide);
    this.tone('sine', f, f * 2.3, 0.09, 0.1 + wide * 0.05, { attack: 0.012, pan, wet: 0.25 });
    this.hiss('bandpass', 1500, 700, 0.07, 0.07, 1.2, 0.2, pan, 0.07);
  }
  /** The void turning over in the water: a voice of no kind, that bends the wrong way. */
  warp(D: number) {
    if (!this.ctx) return;
    for (const [f, side] of [[110, -0.5], [116.5, 0.5], [174.6, 0]]) {
      this.tone('triangle', f, f * 0.53, D, 0.09, { attack: D * 0.5, wet: 0.9, pan: side });
      this.tone('sine', f * 4, f * 2.4, D * 0.9, 0.022, { attack: D * 0.6, wet: 1, pan: -side });
    }
  }
  /** One of the void's crystals comes up out of the ground, so wide and so near (0 to 1). */
  sprout(wide: number, near: number, pan: number) {
    if (!this.ctx) return;
    const k = rand(0.85, 1.2) / (0.7 + wide * 0.22);
    this.hiss('highpass', 2600 * k, 5200 * k, 0.09, 0.3 * near, 0.9, 0.35, pan);
    this.tone('triangle', 520 * k, 1900 * k, 0.1, 0.13 * near, { attack: 0.002, pan });
    this.tone('triangle', 1870 * k, 1840 * k, 0.45, 0.05 * near, { at: 0.07, wet: 0.7, pan });
    this.tone('sine', 120 * k, 46, 0.2, 0.36 * near, { attack: 0.003, pan: pan * 0.5 });
  }
  /** All of it on the move and after you. */
  chase(D: number) {
    if (!this.ctx) return;
    this.tone('sine', 38, 74, D, 0.7, { attack: D * 0.9 });
    this.tone('sawtooth', 55, 138, D, 0.1, { attack: D * 0.92, wet: 0.5 });
    this.swell('bandpass', 260, 2100, D, 1, { q: 0.7, wet: 0.35, peak: 0.94 });
    this.swell('highpass', 5200, 2600, D, 0.14, { q: 0.8, wet: 0.5, peak: 0.95 });
  }
  /** The last one shuts everything out, and what is left is what rang. */
  shutOut() {
    if (!this.ctx) return;
    this.tone('sine', 104, 25, 1.3, 0.95, { attack: 0.002, wet: 0.3 });
    this.hiss('lowpass', 3400, 90, 0.7, 0.8, 0.8, 0.6);
    this.hiss('highpass', 4200, 1800, 0.14, 0.45, 0.9, 0.6);
    [392, 554, 830, 1245, 1976].forEach((f, i) => this.tone(i % 2 ? 'sine' : 'triangle', f, f * 0.985, 1.7 - i * 0.2, 0.16 / (1 + i * 0.4), { at: 0.015, wet: 0.9, pan: (i - 2) * 0.25 }));
  }
  /** The last ring's light goes out: a chord that sinks and is left hanging. */
  dying(D: number) {
    if (!this.ctx) return;
    for (const [i, f] of [587, 440, 294, 147].entries()) this.tone(i % 2 ? 'triangle' : 'sine', f, f * 0.5, D * 1.3, 0.13, { attack: 0.03, wet: 0.9, pan: (i - 1.5) * 0.4 });
    this.hiss('lowpass', 1800, 120, D * 1.1, 0.4, 0.7, 0.5);
    this.tone('sine', 66, 33, D * 1.4, 0.4, { attack: 0.2 });
  }
  /** Something the size of a mountain sounds: deep horns, a fifth and then a half step between them, that swell until they stop dead. */
  horn(D: number) {
    if (!this.ctx) return;
    for (const [f, at, side] of [[36.7, 0, -0.3], [55, 0.05, 0.3], [73.4, 0.1, 0], [58.3, D * 0.42, 0.45], [77.8, D * 0.42, -0.45]])
      for (const off of [0.994, 1.007]) this.tone('sawtooth', f * off, f * off * 1.012, D - at, 0.085, { at, attack: (D - at) * 0.72, wet: 0.5, pan: side });
    this.swell('lowpass', 90, 620, D, 0.5, { q: 1.2, wet: 0.5, peak: 0.9 });
    this.tone('sine', 36.7, 36.7, D, 0.6, { attack: D * 0.6 });
  }
  /** One of its crystals lands and closes on a ring: near (1) or over there (less). */
  clampOn(near: number, pan: number) {
    if (!this.ctx) return;
    this.tone('sine', 118, 27, 0.9 + near * 0.6, 0.95 * near, { attack: 0.002, wet: 0.3, pan: pan * 0.4 });
    this.hiss('lowpass', 2800, 110, 0.5 + 0.5 * near, 0.8 * near, 0.8, 0.5, pan);
    this.hiss('highpass', 5200, 2400, 0.16, 0.3 * near, 0.9, 0.6, pan);
    for (const [i, f] of [523, 784, 1108, 1661].entries()) this.tone('triangle', f * rand(0.97, 1.03), f * 0.98, 0.9 - i * 0.12, (0.13 * near) / (1 + i * 0.4), { at: 0.02 + i * 0.012, wet: 0.8, pan });
    for (let i = 0; i < 4; i++) this.tone('square', rand(180, 260), rand(120, 160), 0.05, 0.1 * near, { at: 0.12 + i * 0.05, wet: 0.5, pan }); // the irons run shut
  }
  /** Dragged down into the rock by all its chains: iron running, and the voice of the mountain coming up as everything else goes. */
  haul(D: number) {
    if (!this.ctx) return;
    for (let i = 0, at = 0; at < D * 0.8; i++, at += 0.075 - 0.028 * Math.min(1, at)) {
      const f = rand(300, 420) * (1 - at * 0.22);
      this.tone('square', f, f * 0.8, 0.05, 0.075, { at, attack: 0.002, wet: 0.6, pan: rand(-0.6, 0.6) });
      this.hiss('bandpass', 2400, 1500, 0.04, 0.12, 5, 0.5, rand(-0.6, 0.6), at);
    }
    this.tone('sawtooth', 150, 34, D, 0.16, { attack: 0.05, wet: 0.6 });
    this.tone('sine', 40, 62, D, 0.8, { attack: D * 0.9 });
    this.swell('lowpass', 120, 900, D, 0.8, { q: 0.8, wet: 0.4, peak: 0.95 });
  }
  pew(deep = 1) {
    // 2-operator FM zap
    if (!this.ctx) return;
    const c = this.live,
      t = this.now,
      k = deep * rand(0.92, 1.08);
    const car = this.tone('sine', 1250 * k, 240, 0.15, 0.15, { attack: 0.002, wet: 0.18 });
    const mod = c.createOscillator(),
      mg = this.gain(0);
    mod.frequency.setValueAtTime(2600 * k, t);
    mod.frequency.exponentialRampToValueAtTime(310, t + 0.13);
    mg.gain.setValueAtTime(1700, t);
    mg.gain.exponentialRampToValueAtTime(8, t + 0.12);
    mod.connect(mg).connect(car.frequency);
    mod.start(t);
    mod.stop(t + 0.18);
    this.track(mod, mg);
  }
  /** The Arrow's gun once it swings wide: a bolt that whips off to one side, a blade that whirrs, a feather let go. */
  quill(level: number, side: number) {
    if (!this.ctx) return;
    const k = rand(0.94, 1.06),
      pan = side * 0.35;
    if (level === 1) {
      this.tone('sine', 1500 * k, 330, 0.13, 0.13, { attack: 0.002, wet: 0.2, pan });
      this.hiss('bandpass', 2600 * k, 900, 0.14, 0.12, 1.8, 0.15, pan);
    } else if (level === 2) {
      this.tone('triangle', 980 * k, 610, 0.12, 0.1, { attack: 0.002, wet: 0.25, pan });
      for (let i = 0; i < 3; i++) this.hiss('bandpass', 1900 * k, 2500, 0.035, 0.13, 3, 0.1, pan * (1 + i * 0.6), i * 0.045);
    } else {
      this.hiss('highpass', 2400 * k, 5200, 0.09, 0.1, 0.8, 0.15, pan);
      this.tone('sine', 620 * k, 1180, 0.08, 0.07, { attack: 0.004, wet: 0.3, pan });
    }
  }
  /** One turns round in the air and comes back. */
  veered(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 900, 2600, 0.16, 0.13 * vol, 2.4, wet, pan);
  }
  /** A feather takes its place in the ring, a step higher for each. */
  perched(n: number) {
    if (!this.ctx) return;
    const f = 523 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][Math.min(n, 12) - 1] / 12 || 0);
    this.tone('triangle', f, f, 0.09, 0.05, { attack: 0.002, wet: 0.4 });
  }
  /** And all of them strike at once: a rush in, one hard knock, and a shiver after it, harder the more there are. */
  volley(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = clamp(n / 12, 0.1, 1);
    this.hiss('bandpass', 5200, 1100, 0.12 + 0.1 * k, (0.14 + 0.3 * k) * vol, 1, wet, pan);
    this.tone('sine', 210, 44, 0.12 + 0.2 * k, (0.16 + 0.46 * k) * vol, { attack: 0.001, wet, pan });
    if (n > 3) for (const f of [1318, 1976, 2637]) this.tone('triangle', f, f * 0.985, 0.3, 0.05 * k * vol, { at: 0.02, attack: 0.001, wet: wet + 0.3, pan });
  }
  /** The Arrow's bolts with the ship's own speed behind them: lower and harder the faster it goes, then with a crack of air. */
  spear(k: number, level: number) {
    if (!this.ctx) return;
    this.pew(1 - k * 0.28);
    this.tone('sine', 210, 62, 0.09, 0.08 + 0.2 * k, { attack: 0.001 });
    if (level > 1 && k > 0.6) this.hiss('highpass', 3000, 6500, 0.045, 0.16, 0.8, 0.2);
  }
  /** Three talons across the air, one hard after the other. */
  talons(side: number) {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) {
      const at = i * 0.032,
        k = 1 - i * 0.12;
      this.hiss('bandpass', 4200 * k, 620, 0.19, 0.3, 1.3, 0.2, side * (0.4 - i * 0.4), at);
      this.tone('sawtooth', 420 * k, 90, 0.13, 0.06, { at, attack: 0.002, wet: 0.2, pan: side * (0.4 - i * 0.4) });
    }
    this.tone('sine', 150, 46, 0.24, 0.34, { attack: 0.004 });
  }
  tick() {
    if (this.ctx) {
      this.tone('triangle', 2100, 1500, 0.07, 0.1);
      this.hiss('highpass', 3500, 5200, 0.05, 0.09);
    }
  }
  boom(x?: number, z?: number) {
    // sub drop, body, glass; pitched +/-8% so no two match
    if (!this.ctx) return;
    const { pan, vol, wet } = x === undefined || z === undefined ? { pan: 0, vol: 1, wet: 0.5 } : this.place(x, z),
      k = rand(0.92, 1.08);
    this.tone('sine', 118 * k, 27, 0.85, 0.85 * vol, { attack: 0.003, pan: pan * 0.4 });
    this.hiss('lowpass', 2600 * k, 70, 0.75, 0.6 * vol, 0.7, wet, pan);
    this.hiss('highpass', 2600 * k, 7200, 0.28, 0.2 * vol, 0.8, wet, pan);
    for (let i = 0; i < 6; i++) {
      const f = rand(1900, 5200) * k;
      this.tone('sine', f, f * 0.97, rand(0.25, 0.7), 0.035 * vol, { at: rand(0.09), wet: wet + 0.2, pan });
    }
  }
  /** First-stage hit: brittle snap plus a short falling ring. */
  crack(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.92, 1.08);
    this.hiss('highpass', 3200 * k, 900, 0.11, 0.5 * vol, 0.9, wet, pan);
    this.tone('square', 1700 * k, 240, 0.07, 0.14 * vol, { pan });
    for (let i = 0; i < 4; i++)
      this.tone('triangle', rand(1400, 3600) * k, rand(900, 1300), 0.22, 0.05 * vol, { at: i * 0.018, wet: wet + 0.1, pan });
  }
  /** A crystal's cord to the Titan letting go: a string under great strain that parts, and the end of it whistling away upward. */
  twang(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (const [i, f] of [196, 293, 415].entries()) this.tone('sawtooth', f * 1.5, f * 0.62, 0.5 - i * 0.1, (0.13 * vol) / (1 + i * 0.5), { at: 0.03, attack: 0.002, wet: wet + 0.2, pan });
    this.tone('triangle', 420, 2300, 0.85, 0.1 * vol, { at: 0.1, attack: 0.25, wet: 0.6, pan });
    this.hiss('bandpass', 700, 4600, 0.95, 0.3 * vol, 2.4, 0.5, pan, 0.06);
  }
  thud(k: number) {
    if (this.ctx) {
      this.tone('triangle', 150, 38, 0.3, 0.3 + 0.35 * k);
      this.hiss('bandpass', 900, 200, 0.22, 0.35 * k + 0.1, 1.2);
    }
  }
  charge(vol: number, pan: number, D = CFG.charge, low = false) {
    // 1.2 s telegraph: rising tone with a quickening tremolo. The Void Titan's is an octave down and growls, so it is never
    // taken for a sentinel's
    if (!this.ctx) return null;
    const c = this.live,
      t = this.now,
      o = c.createOscillator(),
      f = c.createBiquadFilter(),
      g = this.gain(0),
      trem = this.gain(0.55),
      l = c.createOscillator(),
      lg = this.gain(0.45),
      p = this.panner();
    o.type = low ? 'square' : 'sawtooth';
    o.frequency.setValueAtTime(low ? 62 : 170, t);
    o.frequency.exponentialRampToValueAtTime(low ? 370 : 1320, t + D);
    f.type = 'bandpass';
    f.Q.value = low ? 1.2 : 2.5;
    f.frequency.setValueAtTime(low ? 180 : 420, t);
    f.frequency.exponentialRampToValueAtTime(low ? 1100 : 3000, t + D);
    l.type = low ? 'sine' : 'square';
    l.frequency.setValueAtTime(low ? 3 : 7, t);
    l.frequency.linearRampToValueAtTime(low ? 11 : 30, t + D);
    l.connect(lg).connect(trem.gain);
    g.gain.linearRampToValueAtTime(vol, t + D * 0.9);
    g.gain.linearRampToValueAtTime(0, t + D + 0.02);
    if ('pan' in p) p.pan.value = pan;
    o.connect(f).connect(trem).connect(g).connect(p).connect(this.master);
    o.start(t);
    l.start(t);
    o.stop(t + D + 0.05);
    l.stop(t + D + 0.05);
    this.track(o, g, f, trem, p);
    this.track(l, lg);
    return {
      stop: () => {
        g.gain.cancelScheduledValues(this.now);
        g.gain.setTargetAtTime(0, this.now, 0.02);
        o.stop(this.now + 0.12);
        l.stop(this.now + 0.12);
      },
    };
  }
  plasma(vol: number, pan: number) {
    if (this.ctx) {
      this.tone('square', 760, 88, 0.34, 0.16 * vol, { wet: 0.4, pan });
      this.tone('sine', 220, 48, 0.4, 0.4 * vol, { pan });
      this.hiss('bandpass', 2400, 320, 0.3, 0.22 * vol, 1.4, 0.3);
    }
  }
  /* Every enemy that shoots has a voice of its own. `plasma` is the sentinels'; the five below are the others'. */
  /** A brute's shot: a mortar's cough, all low end. */
  mortar(vol: number, pan: number) {
    if (!this.ctx) return;
    this.tone('sine', 132, 34, 0.5, 0.6 * vol, { attack: 0.002, pan });
    this.tone('triangle', 66, 40, 0.3, 0.3 * vol, { pan });
    this.hiss('lowpass', 1100, 140, 0.4, 0.5 * vol, 0.8, 0.25, pan);
  }
  /** A brute winding up its slam: a growl that climbs for as long as you have to get clear. */
  slamUp(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 48, 132, 0.66, 0.3 * vol, { attack: 0.3, wet, pan });
    this.tone('square', 96, 198, 0.66, 0.1 * vol, { attack: 0.4, pan });
  }
  /** ...and the slam: stone on stone, with rubble after it. */
  slam(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 84, 24, 0.7, 0.9 * vol, { attack: 0.002, pan: pan * 0.4 });
    this.hiss('lowpass', 1500, 80, 0.55, 0.7 * vol, 0.8, wet, pan);
    for (let i = 0; i < 6; i++) this.tone('triangle', rand(120, 300), rand(50, 90), 0.1, 0.16 * vol, { at: rand(0.08, 0.6), pan });
  }
  /** The Dragon's volley: a hiss with a rattle in it. */
  spit() {
    if (!this.ctx) return;
    this.hiss('highpass', 2600, 6800, 0.55, 0.42, 1, 0.5);
    this.tone('sine', 300, 140, 0.45, 0.28, { wet: 0.5 });
    for (let i = 0; i < 5; i++) this.tone('square', 900, 700, 0.03, 0.06, { at: i * 0.05, wet: 0.3 });
  }
  /** The Sky Dragon drawing breath: air rushing in, rising, before the fire. */
  inhale(D: number) {
    if (!this.ctx) return;
    for (let i = 0; i < 3; i++) this.hiss('bandpass', 380 + i * 500, 900 + i * 900, D / 3 + 0.12, 0.12 + i * 0.09, 2.2, 0.5, 0, (i * D) / 3);
    this.tone('sine', 70, 150, D, 0.16, { attack: D * 0.8, wet: 0.5 });
  }
  /** Its fire breath: a long tearing roar that sinks as it runs out. */
  breath(D: number) {
    if (!this.ctx) return;
    this.hiss('lowpass', 2600, 420, D, 0.55, 0.7, 0.5);
    this.hiss('bandpass', 190, 110, D, 0.4, 1.4, 0.3);
    this.tone('sawtooth', 58, 44, D, 0.2, { attack: 0.08, wet: 0.4 });
    this.tone('square', 87.5, 60, D * 0.8, 0.08, { attack: 0.1, wet: 0.4 });
  }
  /** Its breath swung from side to side: the same fire, but with a howl in it that slides past you. */
  sweep(D: number, side: number) {
    if (!this.ctx) return;
    this.hiss('bandpass', 420, 1500, D * 0.55, 0.5, 1.6, 0.4, side * 0.8);
    this.hiss('bandpass', 1500, 380, D * 0.55, 0.5, 1.6, 0.4, side * -0.8, D * 0.45);
    this.hiss('lowpass', 1900, 500, D, 0.35, 0.7, 0.4);
    this.tone('sawtooth', 74, 49, D, 0.16, { attack: 0.12, wet: 0.5 });
  }
  /** Coming at you under the lava: a rumble that climbs until it breaks through. */
  rush(D: number) {
    if (!this.ctx) return;
    this.tone('sawtooth', 26, 74, D, 0.3, { attack: D * 0.85, wet: 0.3 });
    this.hiss('lowpass', 120, 900, D, 0.3, 1.2, 0.2);
    for (let i = 0; i < 9; i++) this.tone('triangle', 62 + i * 7, 40, 0.13, 0.08 + i * 0.028, { at: (D * (1 - (1 - i / 9) ** 1.6)) });
  }
  /** Its whole weight dropped on the lava, and the wave that rolls away from it. */
  surf(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 62, 19, 1.3, 1 * vol, { attack: 0.002, pan: pan * 0.4 });
    this.hiss('lowpass', 700, 90, 0.7, 0.8 * vol, 0.7, wet, pan);
    this.hiss('bandpass', 180, 620, 2.6, 0.5 * vol, 0.6, wet, pan * 0.5, 0.25);
    this.hiss('highpass', 3400, 1700, 2.4, 0.12 * vol, 0.7, wet, 0, 0.5);
  }
  /** Held fast by the lava setting round it: it groans, and the crust creaks and snaps. */
  stuck() {
    if (!this.ctx) return;
    this.tone('sawtooth', 88, 52, 0.8, 0.2, { attack: 0.2, wet: 0.6 });
    this.tone('square', 131, 70, 0.7, 0.05, { attack: 0.25, wet: 0.6 });
    for (let i = 0; i < 5; i++) this.hiss('bandpass', rand(700, 2100), rand(300, 600), 0.06, 0.3, 5, 0.3, rand(-0.4, 0.4), rand(0.1, 0.8));
  }
  /** A gob of lava coughed up into the air: a wet thump. */
  hurl() {
    if (!this.ctx) return;
    const k = rand(0.9, 1.1);
    this.tone('sine', 230 * k, 62, 0.34, 0.42, { attack: 0.01, wet: 0.3 });
    this.hiss('lowpass', 1100, 180, 0.3, 0.32, 0.8, 0.3);
    this.tone('triangle', 520 * k, 180, 0.1, 0.12);
  }
  /** And landing: a slap, then it sizzles where it lies. */
  splat() {
    if (!this.ctx) return;
    this.tone('triangle', 120, 40, 0.4, 0.4, { wet: 0.4 });
    this.hiss('lowpass', 2000, 160, 0.45, 0.4, 0.8, 0.4);
    this.hiss('highpass', 5200, 7400, 1.3, 0.1, 1, 0.3, 0, 0.08);
  }
  /** The Sky Dragon's scream as it draws back to lunge, or when a shackle breaks: a rising screech. */
  shriek() {
    if (!this.ctx) return;
    this.tone('sawtooth', 380, 1320, 0.95, 0.16, { attack: 0.3, wet: 0.7 });
    this.tone('square', 571, 1975, 0.95, 0.07, { attack: 0.4, wet: 0.7 });
    this.hiss('bandpass', 1800, 5200, 0.95, 0.2, 3, 0.6);
  }
  /** One shot from the Void Titan's core: a struck bell over a low drone. */
  toll() {
    if (!this.ctx) return;
    const k = rand(0.97, 1.03);
    this.tone('sine', 523 * k, 517 * k, 0.6, 0.2, { attack: 0.002, wet: 0.7 });
    this.tone('sine', 1411 * k, 1400 * k, 0.3, 0.07, { attack: 0.002, wet: 0.7 });
    this.tone('triangle', 131, 58, 0.4, 0.3);
  }
  /** One shot from a Void Titan anchor: glass splitting off. */
  splinter(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('triangle', 2100, 1850, 0.28, 0.14 * vol, { attack: 0.002, wet: wet + 0.4, pan });
    this.tone('square', 1050, 320, 0.09, 0.07 * vol, { pan });
    this.hiss('highpass', 7000, 4200, 0.08, 0.16 * vol, 2, wet, pan);
  }
  /** A bomb with `n` charges in it has the voice it always had, only lower, longer and louder. */
  private bigger(n: number): Pick<AudioEngine, 'tone' | 'hiss'> {
    const low = 1 - n * 0.055,
      long = 1 + n * 0.11,
      loud = 1 + n * 0.05;
    return {
      tone: (type, f0, f1, dur, vol, o) => this.tone(type, f0 * low, f1 * low, dur * long, vol * loud, o),
      hiss: (type, f0, f1, dur, vol, ...rest) => this.hiss(type, f0 * low, f1 * low, dur * long, vol * loud, ...rest),
    };
  }
  /* Every ship's bomb leaves, hangs and bursts with a voice of its own. */
  bombAway(kind: BombKind, n = 0) {
    if (!this.ctx) return;
    const v = this.bigger(n);
    // the more there is in it, the more it weighs as it goes
    if (n) this.tone('sine', 96 - n * 8, 30, 0.24 + n * 0.09, 0.14 + n * 0.09, { attack: 0.004 });
    if (kind === 'swarm') {
      // light and quick: a clutch of seekers
      v.tone('sine', 330, 96, 0.2, 0.42);
      v.hiss('bandpass', 1500, 5600, 0.22, 0.26, 1.4, 0.3);
    } else if (kind === 'siege') {
      // a heavy shell leaving a short barrel
      v.tone('sine', 120, 30, 0.6, 0.8);
      v.tone('square', 60, 44, 0.3, 0.12);
      v.hiss('lowpass', 900, 110, 0.5, 0.5, 0.8, 0.2);
    } else if (kind === 'well') {
      // falls away instead of rising: something being swallowed
      v.tone('sine', 280, 52, 0.5, 0.5, { wet: 0.5 });
      v.tone('sawtooth', 640, 120, 0.34, 0.07, { wet: 0.6 });
    } else if (kind === 'sun') {
      // a warm fifth opening up
      v.tone('triangle', 330, 495, 0.42, 0.2, { attack: 0.05, wet: 0.6 });
      v.tone('sine', 165, 110, 0.5, 0.4);
      v.hiss('bandpass', 900, 2400, 0.4, 0.16, 1, 0.4);
    } else if (kind === 'seam') {
      // a bow drawn and let go
      v.tone('triangle', 196, 392, 0.16, 0.22, { attack: 0.02 });
      v.hiss('bandpass', 2600, 700, 0.12, 0.3, 3, 0.2);
    } else if (kind === 'split') {
      // a stone lobbed: a soft push of air with one low knock in it
      v.tone('sine', 140, 60, 0.3, 0.36, { attack: 0.006 });
      v.tone('sine', 392, 294, 0.16, 0.09, { attack: 0.008, wet: 0.3 });
      v.hiss('lowpass', 500, 1100, 0.2, 0.1, 0.7);
    } else {
      // storm: a spark jumping a gap
      v.tone('triangle', 240, 900, 0.14, 0.16, { attack: 0.008 });
      v.tone('sine', 180, 60, 0.3, 0.4);
      v.hiss('bandpass', 1500, 2600, 0.26, 0.12, 1, 0.3);
    }
  }
  /** One stitch of the Needle's seam going down: a wooden knock, each a step higher than the last. */
  stitchDown(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 220 * 2 ** (n / 12);
    this.tone('triangle', f * 2, f, 0.07, 0.3 * vol, { attack: 0.001, wet, pan });
  }
  /** One stitch going off: a hard clap with a string note in it, each a step lower. */
  stitchSnap(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 330 * 2 ** (-n / 12);
    this.tone('sawtooth', f, f * 0.5, 0.18, 0.14 * vol, { attack: 0.001, wet, pan });
    this.tone('sine', 110, 34, 0.3, 0.6 * vol, { attack: 0.002, pan });
    this.hiss('bandpass', 1900, 500, 0.1, 0.45 * vol, 0.8, wet, pan);
  }
  /** The Shard's shot: a page turned, close to your ear. There are eleven a second, so it has no note and no edge to it, and no two are
      quite alike. */
  cutAir() {
    if (!this.ctx) return;
    const k = rand(0.75, 1.3);
    this.hiss('bandpass', 1300 * k, 520 * k, 0.055, 0.075, 0.9, 0.05);
    if (Math.random() < 0.5) this.tone('sine', 190 * k, 110, 0.05, 0.05, { attack: 0.004 });
  }
  private note = 0;
  /** Two foxes of light let go: a breath of flame, with the same loose tune in it as the Shard's pieces but softer. */
  kits() {
    if (!this.ctx) return;
    this.note = (this.note + 1 + Math.floor(rand(3))) % 5;
    const f = [294, 349, 392, 440, 523][this.note];
    this.hiss('bandpass', 420, 1250, 0.16, 0.11, 0.8, 0.2);
    this.tone('sine', f, f * 1.12, 0.16, 0.075, { attack: 0.02, wet: 0.35 });
    this.tone('sine', f * 0.5, f * 0.42, 0.1, 0.1, { attack: 0.005 });
  }
  /** Jaws shut on something: one soft wooden clap. */
  nip(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.88, 1.12);
    this.tone('triangle', 420 * k, 150, 0.07, 0.2 * vol, { attack: 0.002, pan });
    this.tone('sine', 150 * k, 62, 0.14, 0.24 * vol, { attack: 0.003, pan });
    this.hiss('bandpass', 1700 * k, 700, 0.05, 0.1 * vol, 1, wet, pan);
  }
  /** It cuts through something: a dull chop. */
  cut(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.9, 1.1);
    this.tone('triangle', 260 * k, 120, 0.08, 0.16 * vol, { attack: 0.003, pan });
    this.hiss('bandpass', 1200 * k, 600, 0.07, 0.1 * vol, 0.9, wet, pan);
  }
  /** The Shard shutting: one low, soft slam, and two stones settling. `k` is how far apart they were. */
  snap(k: number, plunged: boolean) {
    if (!this.ctx) return;
    const big = plunged ? 1.3 : 1;
    this.tone('sine', 128, 40 / big, 0.26 + 0.2 * k, (0.26 + 0.24 * k) * big, { attack: 0.005, wet: 0.2 });
    this.hiss('lowpass', 1000, 180, 0.16 + 0.1 * k, (0.12 + 0.1 * k) * big, 0.7, 0.2);
    for (let i = 0; i < 2; i++) this.tone('triangle', 330 - i * 60, 210, 0.06, 0.06, { at: 0.05 + i * 0.06, attack: 0.005 });
  }
  /** A shot going between its pieces: one breath past your ear. */
  slip(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 900, 380, 0.18, 0.12 * vol, 1.6, wet, pan);
  }
  /** It flies apart: air whirling up and round, with a handful of loose stones falling through it. */
  swirl() {
    if (!this.ctx) return;
    this.hiss('bandpass', 320, 1100, 0.24, 0.2, 1.1, 0.2);
    this.hiss('bandpass', 1100, 360, 0.28, 0.16, 1.1, 0.2, 0, 0.2);
    [523, 440, 392, 349, 294].forEach((f, i) => this.tone('sine', f, f * 0.97, 0.12, 0.055, { at: 0.03 + i * 0.07, attack: 0.005, wet: 0.3 }));
  }
  /** The sky breaks and hangs there: a chord played backwards, swelling for as long as it lasts and cut off dead. */
  riven(x: number, z: number, lasts: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 110, 55, 0.3, 0.4 * vol, { attack: 0.004, pan });
    for (const [f, v] of [[147, 0.2], [220, 0.13], [330, 0.08]]) this.tone('sine', f, f, lasts + 0.05, v * vol, { attack: lasts * 0.92, wet, pan });
  }
  /** The Needle's Sling: two cords whipping round, twice, each pass higher. */
  sling() {
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) this.hiss('bandpass', 500 + i * 260, 1100 + i * 380, 0.1, 0.34, 5, 0.2, 0, i * 0.1);
    this.tone('sine', 140, 420, 0.42, 0.2, { attack: 0.05 });
  }
  /** Letting go of what it caught. */
  slung() {
    if (!this.ctx) return;
    this.tone('triangle', 880, 1760, 0.12, 0.2, { attack: 0.001, wet: 0.4 });
    this.hiss('bandpass', 3200, 900, 0.16, 0.4, 2, 0.3);
  }
  /** A big bomb going off again beside where it landed: a thud of falling rock, or the crack of another bolt. */
  bombAfter(x: number, z: number, kind: BombKind) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.8, 1.2);
    if (kind === 'storm') {
      this.hiss('bandpass', 2000 * k, 600, 0.14, 0.26 * vol, 0.8, wet, pan);
      this.tone('triangle', 210 * k, 46, 0.26, 0.22 * vol, { pan });
    } else {
      this.tone('sine', 92 * k, 26, 0.6, 0.6 * vol, { attack: 0.003, pan });
      this.hiss('lowpass', 1500 * k, 90, 0.5, 0.4 * vol, 0.7, wet, pan);
    }
  }
  bombBurst(x: number, z: number, kind: BombKind, n = 0) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      v = this.bigger(n);
    if (kind === 'well') {
      // an implosion: everything rushes in, then one dull thump
      v.hiss('bandpass', 300, 4200, 0.24, 0.5 * vol, 1.2, wet, pan);
      v.tone('sawtooth', 110, 880, 0.24, 0.1 * vol, { pan });
      v.tone('sine', 74, 20, 1.2, 0.95 * vol, { at: 0.22, attack: 0.003, pan: pan * 0.3 });
      v.hiss('lowpass', 900, 50, 0.9, 0.5 * vol, 0.7, wet, pan, 0.22);
    } else if (kind === 'sun') {
      // a flare going out: a bright fall with a sizzle that climbs away
      v.tone('sawtooth', 660, 55, 0.9, 0.2 * vol, { wet: wet + 0.3, pan });
      v.tone('sine', 110, 30, 1.1, 0.7 * vol, { pan: pan * 0.3 });
      v.hiss('highpass', 2200, 7600, 0.9, 0.4 * vol, 0.8, wet + 0.2, pan);
    } else if (kind === 'storm') {
      // a thunderclap: the crack first, the rumble after
      v.hiss('bandpass', 2400, 500, 0.2, 0.46 * vol, 0.7, wet, pan);
      v.tone('triangle', 170, 38, 0.5, 0.4 * vol, { pan });
      v.hiss('lowpass', 700, 50, 1.4, 0.7 * vol, 0.7, wet + 0.2, pan, 0.08);
    } else if (kind === 'siege') {
      // the big one: longest and lowest
      v.tone('sine', 70, 17, 2, 1 * vol, { attack: 0.003, pan: pan * 0.3 });
      v.tone('square', 220, 36, 0.4, 0.16 * vol, { pan });
      v.hiss('lowpass', 2600, 45, 1.7, 0.85 * vol, 0.7, wet, pan);
      for (let i = 0; i < 6; i++) v.tone('triangle', rand(140, 320), rand(50, 90), 0.12, 0.14 * vol, { at: rand(0.3, 1.3), pan });
    } else if (kind === 'split') {
      // a great door shut: one deep blow, then its echo in steps, each further off
      v.tone('sine', 88, 27, 0.95, 0.85 * vol, { attack: 0.003, pan: pan * 0.3 });
      v.hiss('lowpass', 1700, 120, 0.45, 0.5 * vol, 0.7, wet, pan);
      for (let i = 1; i < 5; i++) v.tone('triangle', 230 - i * 24, 90, 0.16, (0.17 * vol) / i, { at: i * 0.11, attack: 0.008, wet: wet + 0.2, pan });
    } else {
      // swarm, when it hits something before it can open
      v.tone('sine', 150, 40, 0.6, 0.7 * vol, { attack: 0.003, pan: pan * 0.3 });
      v.hiss('bandpass', 2600, 500, 0.5, 0.5 * vol, 1, wet, pan);
    }
  }
  /** The Arrow's bomb opening into seekers: a quick release for each, up to sixteen. */
  fan(count = 8) {
    if (!this.ctx) return;
    for (let i = 0; i < Math.min(16, count); i++) this.tone('triangle', 700 + i * 110, 1100 + i * 140, 0.05, 0.07, { at: i * 0.014, wet: 0.3 });
    this.hiss('bandpass', 1800, 5200, 0.2, 0.2, 1.5, 0.3);
  }
  /** The Arrow's upgraded bomb opening. A flock: a rush of feathers, and for hawks a cry in it. A strike: a rope hauled tight, or eight notes that close into one. */
  unleashed(way: 'flock' | 'strike', level: number, count: number) {
    if (!this.ctx) return;
    if (way === 'strike') {
      // one rope, or one past each ear
      for (const pan of level === 1 ? [0] : [-0.7, 0.7]) {
        this.tone('sawtooth', 90, 210, 0.4, level === 1 ? 0.12 : 0.09, { attack: 0.03, pan });
        this.hiss('bandpass', 700, 2600, 0.42, level === 1 ? 0.3 : 0.24, 2.2, 0.25, pan);
      }
      if (level === 3) this.screech(0.3, 0, 0.45, 0.62);
      return;
    }
    for (let i = 0; i < Math.min(12, count); i++) this.hiss('bandpass', 1500 + i * 130, 3300 + i * 170, 0.05, 0.15, 2.5, 0.25, (i % 2 ? 1 : -1) * (0.15 + i * 0.05), i * 0.03);
    this.tone('triangle', 520, 1040, 0.16, 0.09, { wet: 0.3 });
    if (level === 3) this.screech(0.16, 0, 0.3);
  }
  /** A hawk's cry: high and hoarse, falling all the way. */
  private screech(vol: number, pan: number, wet: number, low = 1, at = 0) {
    this.tone('sawtooth', 2350 * low, 1250 * low, 0.55 / low ** 0.5, vol * 0.55, { at, attack: 0.03, wet, pan });
    this.tone('square', 2390 * low, 1290 * low, 0.5 / low ** 0.5, vol * 0.22, { at, attack: 0.03, wet, pan });
    this.hiss('bandpass', 3600 * low, 1900 * low, 0.6 / low ** 0.5, vol * 1.1, 3, wet, pan, at);
  }
  /** One leaves the ring round the ship and dives. */
  stooped(x: number, z: number, hawk: boolean) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.92, 1.08);
    this.hiss('bandpass', (hawk ? 900 : 2000) * k, (hawk ? 2600 : 4600) * k, 0.2, 0.2 * vol, 2, wet, pan);
    if (!hawk) this.tone('sine', 1568 * k, 2093 * k, 0.09, 0.05 * vol, { attack: 0.003, wet: wet + 0.2, pan });
  }
  /** A hawk strikes and is past: claws, and a short dry knock, lower as it has fewer goes left. */
  raked(x: number, z: number, left: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = 0.8 + left * 0.12;
    for (let i = 0; i < 2; i++) this.hiss('bandpass', 4600 * k, 1300, 0.07, 0.26 * vol, 1.6, wet, pan, i * 0.035);
    this.tone('sine', 330 * k, 88, 0.1, 0.3 * vol, { attack: 0.001, pan });
  }
  /** One after another on the same spot, each a step higher and harder. */
  hammered(x: number, z: number, i: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = Math.min(i, 12);
    this.tone('square', 131 * 2 ** (k / 12), 60, 0.08, (0.07 + 0.008 * k) * vol, { attack: 0.001, pan });
    this.tone('triangle', 262 * 2 ** (k / 12), 196 * 2 ** (k / 12), 0.1, (0.16 + 0.016 * k) * vol, { attack: 0.001, wet, pan });
    this.hiss('bandpass', 1500 + k * 170, 600, 0.06, (0.2 + 0.02 * k) * vol, 1.2, wet, pan);
  }
  /** Two ropes pulled tight round something: they creak, a step for everybody they have hold of, and snap shut. */
  tied(x: number, z: number, count: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 3 + Math.min(6, count); i++) this.tone('sawtooth', 110 + i * 24, 150 + i * 30, 0.05, 0.12 * vol, { at: i * 0.028, attack: 0.004, wet, pan });
    this.hiss('bandpass', 2600, 500, 0.2, 0.36 * vol, 2, wet, pan);
    this.tone('sine', 150, 52, 0.22, 0.5 * vol, { at: 0.03, attack: 0.002, pan });
  }
  /** The last of them strikes: a deep blow with metal ringing on after it, or a blow and then the clap of the great hawk's wings. */
  landed(x: number, z: number, hawk: boolean, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      v = this.bigger(n);
    v.tone('sine', 128, 26, 0.9, 0.95 * vol, { attack: 0.002, pan: pan * 0.3 });
    v.hiss('lowpass', 2400, 110, 0.6, 0.6 * vol, 0.8, wet, pan);
    if (!hawk) {
      for (const f of [392, 587, 1109]) v.tone('triangle', f, f * 0.99, 0.9, 0.09 * vol, { attack: 0.001, wet: wet + 0.4, pan });
      return;
    }
    v.hiss('lowpass', 900, 70, 0.7, 0.95 * vol, 0.7, wet + 0.2, pan, 0.1);
    v.tone('sine', 84, 34, 0.5, 0.6 * vol, { at: 0.1, attack: 0.01, pan: pan * 0.3 });
    for (const at of [0.16, 0.6]) v.hiss('lowpass', 520, 120, 0.26, 0.45 * vol, 0.8, wet + 0.2, pan, at);
  }
  /** One seeker going off: a short flat pop. */
  seeker(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.9, 1.1);
    this.tone('sine', 540 * k, 130, 0.09, 0.3 * vol, { attack: 0.002, pan });
    this.hiss('bandpass', 1900 * k, 700, 0.1, 0.34 * vol, 1.2, wet, pan);
  }
  /** It goes through something: a thump and a ring of metal that falls as it has fewer left. */
  pierced(x: number, z: number, left: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 660 * 2 ** (Math.min(left, 6) / 12);
    this.tone('sine', 180, 48, 0.16, 0.5 * vol, { attack: 0.001, pan });
    this.tone('triangle', f, f * 0.98, 0.42, 0.13 * vol, { attack: 0.001, wet: wet + 0.3, pan });
    this.tone('sine', f * 2.76, f * 2.7, 0.24, 0.06 * vol, { attack: 0.001, wet: wet + 0.3, pan });
    this.hiss('bandpass', 2600, 900, 0.12, 0.3 * vol, 1, wet, pan);
  }
  /** The Arrow's upgraded Dive. The air in front of it begins to glow: a low roar that swells for as long as it takes to the barrier. */
  heating() {
    if (!this.ctx) return;
    this.swell('lowpass', 190, 760, 1.3, 0.3, { q: 0.9, wet: 0.15, peak: 0.9 });
    this.tone('sawtooth', 55, 98, 1.3, 0.07, { attack: 0.9 });
  }
  /** It goes through somebody: a crack, and the pieces rattling past on both sides. */
  burstThrough() {
    if (!this.ctx) return;
    this.tone('sine', 170, 36, 0.3, 0.62, { attack: 0.001 });
    this.hiss('bandpass', 2900, 500, 0.16, 0.5, 0.8, 0.2);
    for (let i = 0; i < 6; i++) this.hiss('bandpass', rand(1400, 3000), 700, 0.05, 0.2 - i * 0.022, 2.4, 0.3, i % 2 ? 0.7 : -0.7, 0.05 + i * 0.035);
  }
  /** The ring of teeth leaves the rim: struck gold, over the thunder of the boom. */
  ringOff() {
    if (!this.ctx) return;
    for (const [i, f] of [294, 441, 698, 1046].entries()) this.tone('triangle', f, f * 0.97, 0.8 - i * 0.12, 0.11 - i * 0.02, { at: i * 0.012, attack: 0.001, wet: 0.45 });
    this.hiss('bandpass', 1200, 4200, 0.34, 0.2, 2, 0.4, 0, 0.03);
  }
  /** Two wings of fire open: one great clap of cloth, and fire catching all along them. */
  wingsOut() {
    if (!this.ctx) return;
    for (const pan of [-0.6, 0.6]) {
      this.hiss('lowpass', 420, 95, 0.3, 0.6, 0.8, 0.2, pan, 0.06);
      this.swell('bandpass', 480, 1500, 1, 0.24, { q: 0.7, wet: 0.25, pan, peak: 0.25 });
    }
    this.tone('sine', 92, 40, 0.42, 0.5, { at: 0.06, attack: 0.012 });
  }
  /** A wing goes over somebody: a slap, and a hiss as it burns. */
  seared(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 240, 70, 0.13, 0.42 * vol, { attack: 0.001, pan });
    this.hiss('bandpass', 1700, 4200, 0.3, 0.32 * vol, 1.1, wet, pan);
  }
  /** One of the Arrow's three gears past the sound barrier, 0 to 2: two cracks close together, deeper and longer each time, and the howl of the air going up
      a fourth. The last tears the sky open from one side to the other. */
  gearUp(n: number) {
    if (!this.ctx) return;
    const k = 1 - n * 0.2,
      up = 2 ** ((n * 5) / 12);
    for (const at of [0, 0.075 + n * 0.02]) {
      this.tone('sine', 170 * k, 32, 0.3 + n * 0.16, 0.56, { at, attack: 0.001, wet: 0.2 });
      this.hiss('lowpass', 2600, 260 * k, 0.1 + n * 0.05, 0.55, 0.7, 0.2, 0, at);
    }
    this.swell('bandpass', 520 * up, 1900 * up, 0.75 + n * 0.25, 0.2 + n * 0.05, { q: 2.4, wet: 0.3, peak: 0.3 });
    this.tone('sawtooth', 110 * up, 165 * up, 0.6 + n * 0.2, 0.05, { attack: 0.12, wet: 0.35 });
    if (n < 2) return;
    this.tone('sine', 62, 24, 1.5, 0.6, { at: 0.05, attack: 0.01, wet: 0.4 });
    for (let i = 0; i < 7; i++) this.hiss('bandpass', rand(700, 1500), 180, 0.24, 0.32 - i * 0.035, 1, 0.5, (i / 3 - 1) * 0.8, 0.1 + i * 0.075);
  }
  /** The Scorpion's tail comes out of the ship: shell on shell, link after link, quicker and higher as it winds up. */
  tailOut(D: number) {
    if (!this.ctx) return;
    this.tone('sawtooth', 46, 96, D, 0.2, { attack: D * 0.6, wet: 0.3 });
    for (let i = 0; i < 11; i++) {
      const at = D * (1 - (1 - i / 11) ** 1.7);
      this.hiss('bandpass', 700 + i * 90, 420, 0.035, 0.26, 2.2, 0.2, 0, at);
      this.tone('triangle', 150 + i * 17, 90, 0.05, 0.16, { at, attack: 0.002 });
    }
    this.hiss('bandpass', 380, 3000, 0.13, 0.5, 0.9, 0.2, 0, D); // and it goes
  }
  /** It strikes: a crack through stone, something heavy behind it, and venom pumped in three gulps. */
  tailHit(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z);
    this.tone('sine', 128, 30, 0.6, 0.9, { attack: 0.001, wet: 0.3, pan });
    this.hiss('bandpass', 1500, 320, 0.18, 0.7, 0.8, wet + 0.2, pan);
    for (let i = 0; i < 3; i++) {
      const at = 0.1 + i * 0.13;
      this.tone('sine', 210 - i * 26, 74, 0.12, 0.34, { at, attack: 0.012, pan });
      this.hiss('lowpass', 900, 260, 0.13, 0.3, 3, 0.2, pan, at);
    }
    this.hiss('highpass', 3600, 2200, 1.3, 0.07, 0.7, 0.4, pan, 0.4); // what it left, eating in
  }
  /** The Dragon's breath from the ship: it catches with a cough, then roars until the function this returns is called. */
  flame(): () => void {
    if (!this.ctx) return () => {};
    const c = this.live,
      t = this.now,
      s = c.createBufferSource(),
      low = c.createBiquadFilter(),
      high = c.createBiquadFilter(),
      thin = this.gain(0.3),
      g = this.gain(0);
    this.tone('sine', 150, 46, 0.24, 0.5, { attack: 0.003 });
    this.hiss('bandpass', 420, 1600, 0.2, 0.4, 0.8, 0.2);
    s.buffer = this.noise;
    s.loop = true;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(260, t);
    low.frequency.exponentialRampToValueAtTime(760, t + 0.3);
    high.type = 'bandpass';
    high.frequency.value = 2300;
    high.Q.value = 0.7;
    g.gain.setTargetAtTime(0.55, t, 0.05);
    s.connect(low).connect(g);
    s.connect(high).connect(thin).connect(g);
    g.connect(this.master);
    g.connect(this.wet);
    s.start(t, Math.random());
    this.track(s, g, low, high, thin);
    return () => {
      if (!this.ctx || !this.voices.has(s)) return;
      const n = this.now;
      g.gain.cancelScheduledValues(n);
      g.gain.setTargetAtTime(0, n, 0.09);
      low.frequency.setTargetAtTime(160, n, 0.12);
      s.stop(n + 0.6);
    };
  }
  /** The Halo's little sun while it hangs: a steady burning chord, where the Shadow's vortex climbs. */
  sunHum(x: number, z: number, dur: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('triangle', 196, 202, dur, 0.2 * vol, { attack: 0.2, wet, pan });
    this.tone('sine', 294, 290, dur, 0.12 * vol, { attack: 0.3, wet: wet + 0.3, pan });
    this.hiss('bandpass', 2400, 2000, dur, 0.07 * vol, 3, wet, pan);
  }
  /** The Needle's shots: a taut string plucked, short, with no hiss in it at all. Each of a run is a step higher. */
  stitch(n: number) {
    if (!this.ctx) return;
    const k = rand(0.99, 1.01) * 2 ** (n / 6);
    this.tone('sine', 660 * k, 640 * k, 0.09, 0.13, { attack: 0.001 });
    this.tone('square', 1320 * k, 1300 * k, 0.025, 0.03, { attack: 0.001 });
  }
  /** The Spark's stingers: a small, round tick, nothing like the Arrow's zap. */
  sting() {
    if (!this.ctx) return;
    const k = rand(0.92, 1.08);
    this.tone('triangle', 1480 * k, 880, 0.055, 0.09, { attack: 0.003 });
    this.hiss('bandpass', 2500 * k, 1700, 0.035, 0.05, 2);
  }
  /** The fifth stinger setting off the rest: glass going all at once. */
  stingBurst(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 5; i++)
      this.tone('triangle', 1560 - i * 200, 1500 - i * 200, 0.18, 0.07 * vol, { at: i * 0.022, attack: 0.004, wet: wet + 0.3, pan });
    this.tone('sine', 220, 70, 0.2, 0.34 * vol, { pan });
    this.hiss('bandpass', 2300, 1100, 0.14, 0.12 * vol, 1, wet, pan);
  }
  /** The Spark goes off as a bolt: the hum it flies on is snatched upward, a step higher for each strike so far. */
  boltGo(n: number) {
    if (!this.ctx) return;
    const f = 196 * 2 ** ([0, 2, 5, 7, 9, 12, 14, 17][Math.min(n, 7)] / 12);
    this.tone('sine', f, f * 2, 0.13, 0.24, { attack: 0.004, wet: 0.25 });
    this.hiss('bandpass', 700, 2600, 0.14, 0.2, 0.9, 0.2);
  }
  /** It strikes: a clap close by with a bell of glass over it, on the same rising steps. */
  boltHit(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 392 * 2 ** ([0, 2, 5, 7, 9, 12, 14, 17][Math.min(n, 8) - 1] / 12);
    this.hiss('lowpass', 2600, 300, 0.12, 0.42 * vol, 0.7, wet + 0.15, pan);
    this.tone('sine', 180, 48, 0.22, 0.46 * vol, { attack: 0.002, wet, pan });
    this.tone('triangle', f, f, 0.3, 0.13 * vol, { attack: 0.003, wet: wet + 0.35, pan });
    this.tone('sine', f * 2, f * 2, 0.4, 0.05 * vol, { at: 0.02, attack: 0.003, wet: wet + 0.45, pan });
  }
  /** The row ends: one crack, and thunder that rolls away under it, longer for a longer row. */
  thunderclap(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = Math.min(n, 8) / 8;
    this.hiss('lowpass', 3200, 260, 0.16, 0.6 * vol, 0.7, 0.3, pan);
    this.tone('sine', 120, 30, 0.5 + k * 0.5, 0.6 * vol, { attack: 0.002, wet: 0.4, pan });
    for (let i = 0; i < 2 + Math.round(k * 3); i++) this.hiss('lowpass', 560 - i * 80, 80, 0.32, (0.3 - i * 0.045) * vol, 0.8, wet + 0.35, pan, 0.14 + i * 0.16);
  }
  /** A stinger's lightning jumping on: a quick bubbling run upward, a note for each enemy it finds. */
  forked(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.97, 1.03);
    for (let i = 0; i < Math.min(n, 5); i++) this.tone('triangle', 420 * k * 2 ** ((i * 4) / 12), 700 * k * 2 ** ((i * 4) / 12), 0.05, 0.075 * vol, { at: i * 0.018, attack: 0.003, wet: wet + 0.15, pan });
    this.hiss('bandpass', 1500 * k, 2600, 0.05, 0.1 * vol, 1.4, wet, pan);
  }
  /** Lightning right through something: a snap with a drop under it, higher every time it comes back through. */
  zapped(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 330 * 2 ** ([0, 5, 9, 12, 17][Math.min(n, 4)] / 12);
    this.hiss('lowpass', 3400, 500, 0.07, 0.3 * vol, 0.8, wet + 0.1, pan);
    this.tone('triangle', f * 2.4, f, 0.09, 0.15 * vol, { attack: 0.002, wet: wet + 0.2, pan });
    if (!n) this.tone('sine', 160, 52, 0.16, 0.34 * vol, { attack: 0.002, wet, pan });
  }
  /** The Storm running along its chain again: a chirp, a step higher the longer it goes on. */
  zipped(x: number, z: number, step: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 370 * 2 ** ([0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24][Math.min(step, 10)] / 12);
    this.tone('triangle', f, f * 1.9, 0.055, 0.12 * vol, { attack: 0.002, wet: wet + 0.2, pan });
    this.hiss('bandpass', 1700, 2800, 0.04, 0.09 * vol, 1.2, wet, pan);
  }
  /** The ship takes on a charge: a hum that climbs and stays. */
  chargedUp(level: number) {
    if (!this.ctx) return;
    this.tone('sine', 98, 196, 0.5, 0.24, { attack: 0.05, wet: 0.25 });
    for (let i = 0; i < 2 + level; i++) this.tone('triangle', 294 * 1.5 ** i * 0.8, 294 * 1.5 ** i, 0.1, 0.07, { at: 0.06 + i * 0.07, attack: 0.004, wet: 0.3 });
  }
  /** A shot is drawn into the hull: a gulp, upside down, higher for each. */
  swallowed(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol } = this.place(x, z),
      f = 240 * 2 ** ((n * 2) / 12);
    this.tone('sine', f * 2.2, f, 0.1, 0.22 * vol, { attack: 0.003, wet: 0.2, pan });
    this.tone('triangle', f, f * 3, 0.06, 0.09 * vol, { at: 0.08, attack: 0.003, wet: 0.3, pan });
  }
  /** Wings of lightning going through something: a short flutter. */
  buzzed(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 3; i++) this.tone('triangle', 210 + i * 14, 290, 0.028, 0.12 * vol, { at: i * 0.034, attack: 0.003, wet, pan });
  }
  /** A sharp turn in a boost: a crack like a whip, with a second and a third note for what else goes off with it. */
  cornered(level: number) {
    if (!this.ctx) return;
    const k = rand(0.96, 1.04);
    this.hiss('lowpass', 3600, 500, 0.08, 0.34, 0.8, 0.2);
    for (let i = 0; i < level; i++) this.tone('triangle', 520 * k * 1.5 ** i, 260 * k * 1.5 ** i, 0.09, 0.16 - i * 0.03, { at: i * 0.035, attack: 0.002, wet: 0.25 });
    this.tone('sine', 150, 58, 0.14, 0.26, { attack: 0.002, wet: 0.15 });
  }
  /** Lightning on its way up the trail behind the ship: a rush that climbs, longer trails from further down. */
  fuseLit(k: number) {
    if (!this.ctx) return;
    this.tone('triangle', 180 - k * 60, 880, 0.21, 0.17, { attack: 0.03, wet: 0.25 });
    this.hiss('bandpass', 500, 3200, 0.21, 0.2 + k * 0.1, 0.9, 0.2);
  }
  /** It gets there, and goes on out of the nose if it can. */
  fuseBlown(k: number, level: number) {
    if (!this.ctx) return;
    this.hiss('lowpass', 3400, 300, 0.12, 0.36 + k * 0.14, 0.7, 0.3);
    this.tone('sine', 140, 40, 0.24 + k * 0.14, 0.36 + k * 0.12, { attack: 0.002, wet: 0.3 });
    if (level > 1) this.tone('triangle', 990, 330, 0.16, 0.17, { attack: 0.002, wet: 0.35 });
    if (level > 2) for (let i = 0; i < 4; i++) this.tone('triangle', 495 * 2 ** ((i * 5) / 12), 660 * 2 ** ((i * 5) / 12), 0.06, 0.08, { at: 0.05 + i * 0.03, attack: 0.003, wet: 0.4 });
  }
  /** The Arrow going through the sound barrier: two thumps close together, then air rushing back in. */
  sonicBoom(wide = false) {
    if (!this.ctx) return;
    if (wide) {
      // thunder: it rolls on after the crack
      this.tone('sine', 84, 26, 1.1, 0.42, { at: 0.05, attack: 0.01, wet: 0.5 });
      for (let i = 0; i < 3; i++) this.hiss('lowpass', 620 - i * 130, 90, 0.34, 0.3 - i * 0.07, 0.8, 0.5, 0, 0.16 + i * 0.17);
    }
    for (const at of [0, 0.07]) {
      this.tone('sine', 150, 34, 0.28, 0.5, { at, attack: 0.002, wet: 0.2 });
      this.hiss('lowpass', 1900, 240, 0.12, 0.5, 0.7, 0.2, 0, at);
    }
    this.hiss('bandpass', 500, 2600, 0.5, 0.16, 0.8, 0.4, 0, 0.1);
  }
  /** One rises on the Shadow's side: a breath drawn in, and two low voices sliding up into a fifth. */
  shadeUp(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 260, 900, 0.5, 0.2 * vol, 1.4, wet + 0.4, pan);
    this.tone('sine', 98, 147, 0.7, 0.2 * vol, { attack: 0.16, wet: wet + 0.4, pan });
    this.tone('triangle', 147, 220, 0.7, 0.07 * vol, { at: 0.06, attack: 0.2, wet: wet + 0.5, pan });
  }
  /** One of them fires: a thin, breathy copy of the Lance. The decoy's is lower. */
  shadeShot(x: number, z: number, low: boolean) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = low ? 0.7 : 1;
    this.tone('triangle', 620 * k, 110 * k, 0.16, 0.1 * vol, { attack: 0.004, wet: wet + 0.3, pan });
    this.hiss('bandpass', 1500 * k, 500, 0.12, 0.1 * vol, 1, wet + 0.2, pan);
  }
  /** One throws itself at something: a hollow knock with the air going out of it. */
  shadeBurst(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 210, 48, 0.32, 0.36 * vol, { attack: 0.003, wet: wet + 0.2, pan });
    this.hiss('bandpass', 1100, 220, 0.34, 0.24 * vol, 1, wet + 0.3, pan);
  }
  /** Gone from sight: the air closes over it. */
  unseen() {
    if (!this.ctx) return;
    this.hiss('lowpass', 1600, 160, 0.6, 0.16, 0.8, 0.5);
    this.tone('sine', 196, 98, 0.6, 0.12, { attack: 0.05, wet: 0.5 });
  }
  /** The Shadow fades while its Lance charges: a short breath in. */
  fadeOut() {
    if (!this.ctx) return;
    this.hiss('bandpass', 300, 1300, 0.34, 0.07, 1.2, 0.4);
    this.tone('sine', 147, 98, 0.4, 0.07, { attack: 0.08, wet: 0.5 });
  }
  /** The air is ripped open: cloth tearing, lower and lower, over a soft drop. */
  rip() {
    if (!this.ctx) return;
    for (let i = 0; i < 6; i++) this.hiss('bandpass', 2300 - i * 290, 1500 - i * 200, 0.05, 0.13, 1.6, 0.3, 0, i * 0.028);
    this.tone('sine', 98, 31, 0.7, 0.36, { attack: 0.004, wet: 0.4 });
    this.tone('triangle', 233, 87, 0.45, 0.06, { at: 0.05, attack: 0.03, wet: 0.7 });
  }
  /** A shadow is ripped off whoever cast it: cloth tearing upward, and a voice that goes with it. */
  tornLoose(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 4; i++) this.hiss('bandpass', 700 + i * 330, 1100 + i * 380, 0.05, 0.15 * vol, 1.6, wet + 0.2, pan, i * 0.03);
    this.tone('sine', 131, 208, 0.4, 0.16 * vol, { at: 0.05, attack: 0.06, wet: wet + 0.4, pan });
  }
  /** It cuts someone: one dry slash. The big one's has weight under it. */
  clawed(x: number, z: number, big: boolean) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      k = rand(0.94, 1.06);
    this.hiss('bandpass', 2100 * k, 600, big ? 0.16 : 0.07, (big ? 0.26 : 0.16) * vol, 1.2, wet + 0.1, pan);
    this.tone('triangle', 330 * k, 98, 0.1, 0.08 * vol, { attack: 0.002, wet: wet + 0.2, pan });
    if (big) this.tone('sine', 92, 29, 0.6, 0.55 * vol, { attack: 0.004, wet: wet + 0.2, pan });
  }
  /** All of them run together into one, and it stands up: three low voices that sink while they grow. */
  towers(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (const [i, f] of [98, 73.4, 49].entries()) this.tone(i ? 'sine' : 'triangle', f * 1.12, f, 1.1, (i ? 0.26 : 0.12) * vol, { at: i * 0.05, attack: 0.22, wet: wet + 0.4, pan });
    this.hiss('lowpass', 200, 900, 0.7, 0.2 * vol, 0.9, wet + 0.3, pan);
  }
  /** A shadow of the ship darts off: a breath with a note falling away behind it. */
  dartsOut(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = 392 * 2 ** ([0, 3, 7, 10, 12][n % 5] / 12);
    this.tone('triangle', f, f * 0.5, 0.18, 0.08 * vol, { attack: 0.004, wet: wet + 0.3, pan });
    this.hiss('bandpass', 1500, 700, 0.12, 0.12 * vol, 1, wet + 0.2, pan);
  }
  /** The Shadow slips away unseen: air drawn in behind a closing door. */
  slips() {
    if (!this.ctx) return;
    this.hiss('bandpass', 1400, 260, 0.32, 0.1, 1.1, 0.4);
    this.tone('sine', 165, 82, 0.4, 0.09, { attack: 0.03, wet: 0.5 });
  }
  /** A thin cut, the `n`th of this boost: a tick like a drawn blade, each a little higher. */
  nicked(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 3000 + n * 260, 4600 + n * 260, 0.05, 0.13 * vol, 3, wet + 0.2, pan);
    this.tone('sine', 880 * 2 ** (n / 12), 830 * 2 ** (n / 12), 0.12, 0.04 * vol, { attack: 0.002, wet: wet + 0.5, pan });
  }
  /** The cuts burst open: a tear each, and one drop under all of them that is deeper when the sky goes with them. */
  parts(n: number, wide: boolean) {
    if (!this.ctx) return;
    for (let i = 0; i < Math.min(n, 6); i++) this.hiss('bandpass', 2500 - i * 220, 700, wide ? 0.16 : 0.08, 0.13, 1.4, 0.3, 0, 0.05 + i * 0.035);
    this.tone('sine', wide ? 87 : 117, wide ? 28 : 44, wide ? 0.8 : 0.45, wide ? 0.42 : 0.28, { at: 0.05, attack: 0.004, wet: 0.4 });
  }
  /** Its shadow goes on ahead: a low rush. With the wings it has two slow beats under it. */
  runsOut(wings: boolean) {
    if (!this.ctx) return;
    this.hiss('lowpass', 260, 1300, 0.42, 0.22, 0.8, 0.3);
    this.tone('triangle', 73, 131, 0.4, 0.13, { attack: 0.06, wet: 0.4 });
    if (wings) for (const at of [0.08, 0.42]) this.tone('sine', 62, 37, 0.34, 0.3, { at, attack: 0.05, wet: 0.3 });
  }
  /** All of them charge: a rush that climbs, which ends where `clawed` begins. */
  charges(n: number) {
    if (!this.ctx) return;
    this.hiss('bandpass', 300, 1900, 0.34, 0.2, 0.9, 0.3);
    for (let i = 0; i < Math.min(n, 5); i++) this.tone('triangle', 98 + i * 24, 196 + i * 48, 0.3, 0.06, { at: i * 0.03, attack: 0.05, wet: 0.4 });
  }
  /** A rune reaching the ship: a tap on stone with a small clear note in it. They climb while they keep coming. */
  rune(n: number) {
    if (!this.ctx) return;
    const f = 1046.5 * 2 ** ([0, 3, 5, 7, 10, 12][n % 6] / 12);
    this.tone('triangle', f, f, 0.16, 0.07, { attack: 0.001, wet: 0.4 });
    this.hiss('bandpass', 2400, 1500, 0.03, 0.12, 3);
  }
  /** An upgrade is made: two blows of a hammer on stone, then the rune lights. */
  forged() {
    if (!this.ctx) return;
    for (const at of [0, 0.16]) {
      this.tone('triangle', 310, 120, 0.12, 0.34, { at, attack: 0.001, wet: 0.2 });
      this.tone('sine', 1870, 1840, 0.4, 0.07, { at, attack: 0.001, wet: 0.5 });
      this.hiss('bandpass', 3000, 900, 0.07, 0.3, 1.2, 0.2, 0, at);
    }
    [0, 7, 12, 19].forEach((k, i) => this.tone('sine', 392 * 2 ** (k / 12), 393 * 2 ** (k / 12), 0.9, 0.1, { at: 0.34 + i * 0.05, wet: 0.7 }));
  }
  /** The Spark's dart: one beat of its wings. */
  hop() {
    if (!this.ctx) return;
    this.tone('triangle', 220, 610, 0.12, 0.18, { attack: 0.006 });
    this.tone('sine', 440, 1220, 0.12, 0.06, { attack: 0.006 });
    this.hiss('bandpass', 1500, 2600, 0.1, 0.07, 1.4);
  }
  /** The Shadow's blink: gone with one soft pop, back with another. */
  blink() {
    if (!this.ctx) return;
    this.tone('sine', 980, 300, 0.09, 0.08, { wet: 0.6 });
    this.tone('sine', 300, 1180, 0.11, 0.08, { at: 0.1, wet: 0.6 });
    this.hiss('bandpass', 2400, 600, 0.1, 0.03, 2, 0.4);
  }
  /** The Halo's rewind: its boost's clock run backwards, quickening and climbing. */
  rewind() {
    if (!this.ctx) return;
    for (let i = 0; i < 6; i++)
      this.tone('triangle', 1175 * 2 ** (i / 12), 1170 * 2 ** (i / 12), 0.07, 0.05 + i * 0.012, { at: 0.42 - 0.42 * (1 - i / 6) ** 2, wet: 0.7 });
    this.tone('sine', 82, 330, 0.5, 0.3, { attack: 0.3, wet: 0.6 });
  }
  /** A crystal calling for help. */
  summon(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 70, 160, 0.55, 0.13 * vol, { attack: 0.12, wet, pan });
    this.tone('sine', 420, 300, 0.6, 0.12 * vol, { attack: 0.08, wet: wet + 0.3, pan });
  }
  dart(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol } = this.place(x, z);
    this.tone('square', 1250, 260, 0.13, 0.09 * vol, { pan });
  }
  lockOn(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol } = this.place(x, z);
    for (let i = 0; i < 4; i++) this.tone('triangle', 980 + i * 90, 980 + i * 90, 0.09, 0.11 * vol, { at: i * 0.26, pan });
  }
  railgun(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 1900, 90, 0.3, 0.2 * vol, { pan });
    this.hiss('highpass', 6000, 900, 0.32, 0.34 * vol, 0.8, wet, pan);
  }
  /** The Halo's sunbeam: one short overlapping note per tick, rising as it heats. */
  sear(heat: number) {
    if (!this.ctx) return;
    this.tone('sawtooth', 210 + heat * 210, 216 + heat * 220, 0.16, 0.035 + heat * 0.03, { attack: 0.03, wet: 0.3 });
    this.tone('sine', 420 + heat * 420, 424 + heat * 424, 0.18, 0.06, { attack: 0.03, wet: 0.4 });
  }
  /** Each ship's boost starts in its own way. What it sounds like while it lasts is in src/engines.ts, and how it ends is
      `letGo`. The Shadow's start is `phase`. */
  drive(kind: ChassisConfig['drive']) {
    if (!this.ctx) return;
    if (kind === 'afterburner') {
      // a gulp of air, then it lights
      this.hiss('bandpass', 400, 1300, 0.11, 0.2, 1.6);
      this.tone('sine', 150, 38, 0.45, 0.6, { at: 0.1, attack: 0.003 });
      this.hiss('lowpass', 1900, 420, 0.6, 0.6, 0.7, 0.3, 0, 0.1);
    } else if (kind === 'ram') {
      // a latch, then three blows closing up as it gets going
      this.tone('square', 310, 130, 0.06, 0.16);
      [0.05, 0.21, 0.32].forEach((at, i) => {
        this.tone('triangle', 128 + i * 14, 48, 0.2, 0.36 + i * 0.07, { at, attack: 0.002 });
        this.hiss('bandpass', 1250 + i * 130, 760, 0.1, 0.5 + i * 0.1, 5, 0.25, 0, at);
      });
      this.tone('sawtooth', 62, 98, 0.7, 0.2, { attack: 0.08, wet: 0.2 });
    } else if (kind === 'time') {
      for (let i = 0; i < 4; i++)
        this.tone('triangle', 1568, 1560, 0.1, 0.1 - i * 0.015, { at: 0.08 * i * (1 + i * 0.5), wet: 0.7 }); // a clock running down
      this.tone('sine', 330, 82, 1, 0.3, { wet: 0.6 });
    } else if (kind === 'wake') {
      // a switch thrown: one soft snap, then the charge climbing
      this.hiss('bandpass', 2200, 1100, 0.09, 0.14, 0.9, 0.2);
      for (let i = 0; i < 5; i++) this.tone('triangle', 220 + i * 70, 300 + i * 100, 0.09, 0.09, { at: 0.03 + i * 0.035, attack: 0.012, wet: 0.3 });
    } else if (kind === 'plunge') {
      // the floor going: one soft drop, and the wind coming up in three gusts with nothing between them
      this.tone('sine', 196, 62, 0.45, 0.3, { attack: 0.012, wet: 0.2 });
      for (let i = 0; i < 3; i++) this.hiss('bandpass', 260 + i * 130, 560 + i * 200, 0.2, 0.13 + i * 0.04, 0.9, 0.15, 0, i * 0.17);
    } else if (kind === 'reach') {
      // a line paid out: two plucks, the second an octave up, and the string sliding after them
      this.tone('sine', 520, 516, 0.22, 0.2, { attack: 0.001, wet: 0.5 });
      this.tone('sine', 1040, 1034, 0.3, 0.16, { at: 0.07, attack: 0.001, wet: 0.6 });
      this.tone('triangle', 588, 1176, 0.26, 0.1, { at: 0.07, attack: 0.06, wet: 0.4 });
    }
  }
  /** ...and ends in its own way too, when a boost that was held is let go or runs dry. */
  letGo(ship: ChassisId) {
    if (!this.ctx) return;
    if (ship === 'interceptor') {
      // the turbine running down, with two pops out of a hot pipe
      this.tone('triangle', 640, 230, 0.95, 0.08, { wet: 0.2 });
      for (const at of [0.06, 0.2]) this.hiss('bandpass', 820, 260, 0.08, 0.5, 1.2, 0.35, 0, at);
    } else if (ship === 'vanguard') {
      // one last blow, and steam let out
      this.tone('triangle', 120, 40, 0.3, 0.42, { attack: 0.002 });
      this.hiss('bandpass', 1050, 700, 0.12, 0.6, 6, 0.3);
      this.hiss('highpass', 3600, 1500, 0.75, 0.13, 0.7, 0.2, 0, 0.1);
    } else if (ship === 'phantom') {
      // it comes back into the world on a breath in
      this.tone('sine', 1320, 440, 0.3, 0.03, { attack: 0.03, wet: 0.7 });
      this.hiss('bandpass', 380, 1250, 0.5, 0.1, 7, 0.5, 0, 0.05);
    } else if (ship === 'orrery') {
      // the bowl struck once: time goes on
      for (const [f, v, d] of [[293.7, 0.2, 1.8], [588, 0.1, 1.3], [810, 0.08, 0.9], [1586, 0.05, 0.5]])
        this.tone('sine', f, f, d, v, { attack: 0.003, wet: 0.6 });
    } else if (ship === 'dragonfly') {
      // it fizzles: spits further and further apart
      [0, 0.05, 0.12, 0.23, 0.4].forEach((at, i) => {
        this.hiss('bandpass', 2100 - i * 220, 1100 - i * 90, 0.04, 0.12 - i * 0.015, 2, 0.3, 0, at);
        this.tone('triangle', 640 - i * 90, 280, 0.07, 0.09, { at, attack: 0.006, wet: 0.3 });
      });
    } else if (ship === 'shard') {
      // the wind drops, and three stones find their places
      this.hiss('bandpass', 640, 260, 0.3, 0.13, 0.9, 0.2);
      [0, 0.07, 0.13].forEach((at, i) => this.tone('triangle', 247 - i * 27, 150, 0.08, 0.13 - i * 0.02, { at, attack: 0.005 }));
    } else {
      // the string let go: a twang, bending down
      this.tone('sawtooth', 594, 440, 0.4, 0.07, { attack: 0.001, wet: 0.4 });
      this.tone('triangle', 297, 292, 0.55, 0.17, { attack: 0.001, wet: 0.4 });
    }
  }
  /** Lightning, one leap at a time. */
  leap(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 2400, 1000, 0.16, 0.17 * vol, 0.8, wet, pan);
    this.tone('triangle', 1000, 120, 0.13, 0.13 * vol, { attack: 0.004, pan });
  }
  /** The Shadow's lance; `k` is how far it was charged. */
  lance(k: number) {
    if (!this.ctx) return;
    this.tone('sawtooth', 900 + 700 * k, 70, 0.22 + 0.2 * k, 0.12 + 0.12 * k, { wet: 0.4 });
    this.tone('sine', 150, 36, 0.4, 0.5 * k);
    this.hiss('highpass', 7000, 1400, 0.25, 0.14 + 0.2 * k, 0.8, 0.4);
  }
  scatter() {
    if (!this.ctx) return;
    this.tone('sine', 170, 44, 0.24, 0.5);
    this.hiss('lowpass', 4200, 260, 0.26, 0.46, 0.7, 0.15);
  }
  bulwark() {
    if (!this.ctx) return;
    this.tone('sine', 190, 46, 0.7, 0.6, { wet: 0.4 });
    this.tone('triangle', 620, 1240, 0.35, 0.16, { wet: 0.7 });
    this.hiss('bandpass', 420, 2600, 0.45, 0.3, 1, 0.4);
  }
  /** Something pulling everything toward it. */
  well(x: number, z: number, dur: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 58, 170, dur, 0.55 * vol, { attack: 0.1, pan });
    this.tone('sawtooth', 90, 520, dur, 0.09 * vol, { attack: 0.2, wet, pan });
  }
  /** Picked up a bomb charge. */
  cell(n: number) {
    if (this.ctx)
      [0, 5, 12].forEach((k, i) =>
        this.tone('triangle', 330 * 2 ** ((k + n) / 12), 332 * 2 ** ((k + n) / 12), 0.42, 0.16, { at: i * 0.06, wet: 0.6 }),
      );
  }
  /** A held bomb has grown a step: a note higher each time, over a hum that thickens. */
  swelling(n: number) {
    if (!this.ctx) return;
    this.tone('triangle', 196 * 2 ** ((n * 3) / 12), 208 * 2 ** ((n * 3) / 12), 0.2, 0.1 + n * 0.015);
    this.tone('sine', 62 + n * 7, 66 + n * 7, 0.42, 0.12 + n * 0.03, { attack: 0.05 });
  }
  /** It is as big as it gets: an open fifth that rings on, with a low thud under it. */
  brimming() {
    if (!this.ctx) return;
    this.tone('sine', 104, 58, 0.4, 0.34, { attack: 0.004 });
    [587, 880, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.7, 0.13, { at: i * 0.045, wet: 0.6 }));
  }
  /** One more enemy is within its reach. */
  marked() {
    if (this.ctx) this.tone('triangle', 1175, 1175, 0.045, 0.06);
  }
  /** A held bomb has locked on: two short notes, the second one ringing. */
  locked() {
    if (!this.ctx) return;
    this.tone('triangle', 880, 880, 0.06, 0.12);
    this.tone('sine', 1318, 1318, 0.28, 0.15, { at: 0.07, wet: 0.35 });
  }
  /** Bomb key with nothing to fire. */
  empty() {
    if (this.ctx) this.tone('square', 150, 110, 0.09, 0.07);
  }
  parry() {
    if (this.ctx) {
      this.tone('sine', 1760, 1740, 0.7, 0.2, { wet: 0.8 });
      this.tone('triangle', 2637, 2620, 0.5, 0.12, { at: 0.02, wet: 0.8 });
      this.tone('square', 240, 1500, 0.13, 0.09);
      this.hiss('highpass', 5200, 2400, 0.14, 0.22, 0.8, 0.3);
    }
  }
  roll() {
    if (this.ctx) this.hiss('bandpass', 520, 3300, 0.4, 0.26, 1.3, 0.2);
  }
  shield(k: number, vol = 1) {
    if (this.ctx) {
      this.tone('sine', 880 + k * 260, 620, 0.16, 0.1 * vol, { wet: 0.5 });
      this.hiss('bandpass', 5200, 2600, 0.07, 0.12 * vol, 3);
    }
  }
  /** A practice gong: a low bronze note and the uneven ones above it, dying slowly. It drops in pitch as it gets near
      breaking (`left` is 1 whole, 0 broken), and a big one is deeper. */
  gong(x: number, z: number, size: number, left: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = (210 / Math.sqrt(size)) * (0.84 + 0.16 * left),
      last = left <= 0;
    for (const [k, v, d] of [
      [1, 0.2, 1.5],
      [2.02, 0.12, 1.1],
      [2.74, 0.09, 0.8],
      [4.1, 0.05, 0.45],
    ])
      this.tone('sine', f * k, f * k * (last ? 0.7 : 0.995), d * (last ? 0.7 : 1), v * vol, { attack: 0.003, wet: wet + 0.25, pan });
    this.hiss('bandpass', 2600, 900, 0.06, 0.16 * vol, 1.4, wet, pan);
    if (last) this.hiss('lowpass', 1500, 160, 0.5, 0.4 * vol, 0.8, wet, pan);
  }
  /** Changing ships: a latch, then a rising fifth as the new one wakes. */
  boardShip() {
    if (!this.ctx) return;
    this.tone('square', 420, 180, 0.05, 0.12);
    this.hiss('bandpass', 700, 2400, 0.3, 0.2, 1.3, 0.3);
    [0, 7, 14].forEach((k, i) => this.tone('triangle', 196 * 2 ** (k / 12), 198 * 2 ** (k / 12), 0.5, 0.14, { at: 0.06 + i * 0.07, wet: 0.5 }));
  }
  /** A ship's skin at home: stone splits and something breathes in underneath, or slabs slide home over it. */
  wakeSkin(up: boolean) {
    if (!this.ctx) return;
    if (up) {
      for (let i = 0; i < 5; i++) this.hiss('bandpass', 2600 - i * 380, 900, 0.07, 0.3, 2.4, 0.2, 0, i * 0.045);
      this.tone('sine', 92, 44, 0.4, 0.3);
      this.hiss('lowpass', 300, 1900, 0.9, 0.26, 1.1, 0.5, 0, 0.2);
      [0, 4, 9].forEach((k, i) => this.tone('sine', 262 * 2 ** (k / 12), 294 * 2 ** (k / 12), 0.9, 0.11, { at: 0.24 + i * 0.05, wet: 0.7 }));
    } else {
      this.hiss('lowpass', 1300, 220, 0.42, 0.34, 1.6, 0.2);
      [0, 0.13, 0.3].forEach((at, i) => this.tone('triangle', 150 - i * 24, 62, 0.13, 0.3, { at }));
    }
  }
  shieldBreak(x = this.ear.x, z = this.ear.z) {
    if (this.ctx) {
      const { pan, vol } = this.place(x, z),
        k = rand(0.92, 1.08);
      this.tone('sawtooth', 980 * k, 120, 0.38, 0.12 * vol, { wet: 0.5, pan });
      this.hiss('highpass', 6400 * k, 1500, 0.4, 0.26 * vol, 0.9, 0.5, pan);
    }
  }
  soul() {
    if (this.ctx)
      [0, 7, 12].forEach((n, i) =>
        this.tone('sine', 880 * 2 ** (n / 12), 885 * 2 ** (n / 12), 0.5, 0.13, { at: i * 0.045, wet: 0.8 }),
      );
  }
  crumble() {
    if (this.ctx) {
      this.hiss('lowpass', 900, 70, 1.3, 0.7, 0.8, 0.2);
      this.tone('sine', 70, 30, 0.8, 0.5);
      for (let i = 0; i < 7; i++) this.tone('triangle', rand(90, 220), rand(40, 70), 0.12, 0.2, { at: rand(0.05, 0.9) });
    }
  }
  /** A giant gust, as it goes over you: the wind has climbed until now, and this is the weight behind it. */
  gust() {
    if (!this.ctx) return;
    this.hiss('lowpass', 1500, 130, 1.3, 0.55, 0.7, 0.25);
    this.hiss('bandpass', 700, 2300, 0.7, 0.22, 0.9, 0.3);
    this.tone('sine', 62, 30, 0.7, 0.4);
  }
  /** Sand sliding off something that moves under it: dry and soft, from where it is, and gone when that is far away. */
  burrow(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const vol = k * smooth(320, 60, len(x - this.ear.x, z - this.ear.z)),
      { pan, wet } = this.place(x, z);
    if (vol < 0.02) return;
    this.hiss('bandpass', rand(1500, 2100), rand(500, 800), 0.62, 0.34 * vol, 0.7, wet, pan);
    this.hiss('lowpass', 420, 160, 0.55, 0.3 * vol, 0.8, 0.1, pan);
  }
  /** The sun breaks through and the desert comes back to life: a warm chord that opens slowly, with a long breath of air under it. */
  daybreak() {
    if (!this.ctx) return;
    this.swell('bandpass', 300, 1500, 5, 0.2, { q: 0.6, wet: 0.5, peak: 0.4 });
    [0, 7, 12, 16, 19].forEach((s, i) => {
      const f = 146.83 * 2 ** (s / 12);
      this.tone('triangle', f, f, 7.5 - i * 0.4, 0.085 - i * 0.009, { attack: 1.6 + i * 0.35, at: i * 0.22, wet: 0.8, pan: (i % 2 ? 1 : -1) * 0.12 * i });
    });
  }
  /** What grows, the `i`th time: two plucked notes, higher each time. */
  bloom(i: number) {
    if (!this.ctx) return;
    const f = 440 * 2 ** ([0, 5, 9, 12, 17, 21][i % 6] / 12);
    for (const [q, at] of [[1, 0], [1.5, 0.13]]) {
      this.tone('sine', f * q, f * q, 1.5, 0.06, { at, wet: 0.9, pan: rand(-0.5, 0.5) });
      this.tone('triangle', f * q * 2, f * q * 2, 0.35, 0.018, { at, wet: 0.7 });
    }
  }
  /** Water that comes down for the first time lands in a dry pool. */
  flood(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 96, 38, 0.5, 0.3 * vol, { pan });
    this.hiss('lowpass', 3600, 500, 1.5, 0.36 * vol, 0.7, wet, pan);
  }
  /** A volcanic vent blowing its plug: a cork, the crack of stone, then a long breath that climbs as the way up clears. */
  vent(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 210, 34, 0.5, 0.6 * vol, { attack: 0.003, pan: pan * 0.5, wet: 0.2 });
    this.tone('triangle', 88, 41, 1.5, 0.3 * vol, { attack: 0.02, pan: pan * 0.5 });
    this.hiss('bandpass', 300, 2100, 1.9, 0.5 * vol, 0.8, wet, pan, 0.06);
    for (let i = 0; i < 5; i++) this.hiss('bandpass', rand(500, 1500), rand(200, 400), 0.09, 0.3 * vol, 3, wet, pan, rand(0.02, 0.5));
  }
  /** The plugs straining before they go: a groan that climbs out of the ground. */
  strain() {
    if (!this.ctx) return;
    this.tone('sawtooth', 31, 58, 2.6, 0.16, { attack: 1.2, wet: 0.5 });
    this.hiss('lowpass', 90, 420, 2.6, 0.5, 0.9, 0.3);
  }
  /** Through a waterfall: a heavy slap, the roar of it on the hull, then drips running off. */
  splash() {
    if (!this.ctx) return;
    this.tone('sine', 130, 46, 0.22, 0.26);
    this.hiss('lowpass', 5200, 700, 0.5, 0.42, 0.7, 0.2);
    for (let i = 0; i < 7; i++) {
      const f = rand(900, 2300);
      this.tone('sine', f, f * 1.7, 0.05, 0.035, { at: rand(0.3, 1.1), pan: rand(-0.6, 0.6), wet: 0.4 });
    }
  }
  /** Low through the ring of a world: ice against the hull, one small bright knock at a time. */
  ice(k: number) {
    if (!this.ctx) return;
    const f = rand(1500, 4200),
      pan = rand(-0.7, 0.7);
    this.tone('sine', f, f * 0.985, rand(0.06, 0.22), 0.035 + 0.05 * k, { pan, wet: 0.5 });
    if (Math.random() < 0.4) this.hiss('highpass', 5200, 3000, 0.05, 0.05 * k, 0.8, 0.2, pan);
  }
  /** Right through it: a rush, and the whole sheet rings. */
  pierce() {
    if (!this.ctx) return;
    this.hiss('bandpass', 700, 4200, 0.34, 0.34, 0.8, 0.4);
    this.hiss('highpass', 6000, 2600, 1.1, 0.07, 0.6, 0.6, 0, 0.12);
    [0, 7, 12, 19, 24].forEach((n, i) => this.tone('sine', 523 * 2 ** (n / 12), 520 * 2 ** (n / 12), 1.5 - i * 0.15, 0.07, { at: i * 0.035, wet: 0.85, pan: (i - 2) * 0.25 }));
  }
  /* Icehenge. */
  /** Cracks run out over the sea: a whip, high and thin, and it goes on a long way off. `D` is how long it takes. */
  iceSplit(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 2600, 190, 0.34, 0.2 * vol, { attack: 0.001, wet: wet + 0.3, pan });
    this.tone('triangle', 900, 120, 0.5, 0.12 * vol, { at: 0.05, attack: 0.001, wet: wet + 0.3, pan });
    for (let i = 0; i < 9; i++) this.hiss('bandpass', rand(1800, 5200), rand(900, 2000), 0.04, rand(0.08, 0.2) * vol, 4, wet, pan, (i / 9) ** 0.7 * D + rand(0, 0.04));
    this.tone('sine', 52, 88, D, 0.34 * vol, { attack: D * 0.8, wet: 0.3, pan });
  }
  /** Something knocks against the ice from below, once: dull, near, and with the whole sheet ringing after it. */
  iceKnock(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 92, 41, 0.3, 0.85 * vol * k, { attack: 0.002, wet, pan });
    this.hiss('lowpass', 900, 140, 0.1, 0.6 * vol * k, 1, wet, pan);
    this.hiss('bandpass', rand(2600, 3600), 1500, 0.05, 0.22 * vol * k, 5, wet + 0.2, pan);
    this.tone('triangle', rand(380, 460), 300, 0.9, 0.05 * vol * k, { at: 0.02, attack: 0.002, wet: 0.9, pan });
  }
  /** A shot goes into ice that is cracked through already: `k` is how near it is to going. */
  iceWeb(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('highpass', 2600, 5200, 0.07, 0.3 * vol, 0.7, wet, pan);
    this.tone('triangle', 900 - 420 * k, 300, 0.18, 0.22 * vol, { attack: 0.001, wet: wet + 0.2, pan });
    this.tone('sine', 150 - 60 * k, 52, 0.22, 0.45 * vol, { attack: 0.002, wet, pan });
  }
  /** Through the ice, down into the water or up out of it. */
  icePlunge(down: boolean) {
    if (!this.ctx) return;
    this.hiss('lowpass', down ? 3600 : 700, down ? 180 : 4200, down ? 0.9 : 0.6, 0.55, 0.7, 0.3, 0);
    this.tone('sine', down ? 130 : 60, down ? 36 : 120, 0.7, 0.6, { attack: 0.004, wet: 0.3 });
    for (let i = 0; i < (down ? 11 : 4); i++) this.tone('sine', rand(260, 620), rand(700, 1300), 0.09, 0.07, { at: rand(0.15, 1.3), attack: 0.01, wet: 0.5, pan: rand(-0.6, 0.6) });
  }
  /** Everything as one hears it with one's head under water. */
  under(on: boolean) {
    if (this.ctx) this.muffle.frequency.setTargetAtTime(on ? 1150 : 20000, this.now, on ? 0.05 : 0.12);
  }
  /** The hull draws together in the cold, the more so the colder it is. */
  frostTick(k: number) {
    if (!this.ctx) return;
    const pan = rand(-0.7, 0.7);
    this.tone('square', rand(150, 210) * (1 + k * 0.5), 88, 0.16 + 0.2 * k, 0.05 + 0.09 * k, { attack: 0.004, wet: 0.4, pan });
    this.tone('sine', rand(760, 1050), rand(1100, 1500), 0.3 + 0.3 * k, 0.05 + 0.1 * k, { attack: 0.03, wet: 0.6, pan });
    if (k > 0.72) this.tone('sine', 66, 48, 0.2, 0.5 * k, { attack: 0.005, wet: 0.1 });
  }
  /** Gold, off the bed of the sea. `n` is how many that makes in a row. */
  goldFound(n: number) {
    if (!this.ctx) return;
    const f = 523.25 * 2 ** ([0, 3, 5, 7, 10][n % 5] / 12);
    for (const [k, v] of [[1, 0.2], [2.76, 0.08], [5.4, 0.035]]) this.tone('sine', f * k, f * k, 1.3 / k ** 0.5, v, { attack: 0.002, wet: 0.6 });
  }
  /** It is there, in the dark beside one: two low breaths, and clicks. */
  krakenNear(pan: number) {
    if (!this.ctx) return;
    for (const at of [0, 1.5]) this.tone('sawtooth', 52, 38, 1.6, 0.3, { at, attack: 0.5, wet: 0.6, pan });
    for (let i = 0; i < 9; i++) this.tone('sine', rand(300, 420), 180, 0.05, 0.2, { at: 0.9 + i * 0.11, attack: 0.002, wet: 0.5, pan });
  }
  /** An arm as long as a street comes down out of the snow: a rush that falls. */
  armSwing(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.swell('bandpass', 900, 160, 1.0, 0.8 * vol, { q: 1.1, wet, pan, peak: 0.75 });
    this.tone('sawtooth', 70, 34, 1.0, 0.2 * vol, { attack: 0.6, wet, pan });
  }
  /** And something comes through. */
  iceBlow(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 120, 30, 0.6, 0.75 * vol * k, { attack: 0.002, wet, pan });
    this.hiss('highpass', 1400, 4200, 0.5, 0.34 * vol * k, 0.7, wet, pan);
    this.hiss('lowpass', 2400, 200, 0.9, 0.5 * vol * k, 0.7, wet, pan);
    for (let i = 0; i < 7; i++) this.tone('sine', rand(1400, 3900), rand(1300, 3600), rand(0.15, 0.5), 0.05 * vol, { at: rand(0.02, 0.5), attack: 0.001, wet: wet + 0.3, pan: clamp(pan + rand(-0.3, 0.3), -1, 1) });
  }
  /** Ice lets go overhead, or a tower of it leans: a long creak that climbs. */
  iceCreak(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 68, 132, D, 0.1 * vol, { attack: D * 0.5, wet: wet + 0.2, pan });
    for (let i = 0; i < 12; i++) this.hiss('bandpass', 500 + i * 90 + rand(0, 200), 420, 0.05, rand(0.1, 0.26) * vol, 7, wet, pan, (i / 12) * D);
  }
  /** Icicles that let go, `n` of them: thin glass, high to low, no two alike. */
  icicles(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < Math.min(5, n); i++) {
      const f = [1568, 1865, 2093, 2489, 2793, 3136][Math.floor(Math.random() * 6)];
      this.tone('sine', f, f * 0.985, 0.34, 0.04 * vol, { attack: 0.002, at: i * 0.055 + rand(0, 0.03), wet: wet + 0.3, pan });
      this.tone('triangle', f * 2.42, f * 2.4, 0.07, 0.014 * vol, { attack: 0.001, at: i * 0.055, wet, pan });
    }
  }
  /** Coral that froze through, and snaps: dry, hollow, and bits of it after. `k` is how large. */
  coralSnap(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', rand(1500, 2300), 700, 0.07, 0.42 * vol, 3, wet, pan);
    this.tone('triangle', rand(520, 700) * (1.2 - 0.6 * k), 170, 0.11 + 0.1 * k, 0.26 * vol, { attack: 0.001, wet, pan });
    for (let i = 0; i < 4 + k * 4; i++) this.tone('triangle', rand(900, 2600) * (1.1 - 0.4 * k), rand(600, 900), 0.045, 0.08 * vol, { at: 0.03 + i * rand(0.03, 0.06), attack: 0.001, wet: wet + 0.1, pan });
  }
  /** Snow that slides off something high: soft, and gone at once. */
  snowSlide(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('lowpass', 1400, 260, 0.55, 0.13 * vol * k, 0.5, wet, pan);
  }
  /** One of the nautiluses takes in air, or whatever it is that it breathes. */
  inkSwell(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('triangle', 96, 260, D, 0.3 * vol, { attack: D * 0.9, wet, pan });
    this.tone('sine', 192, 540, D, 0.14 * vol, { attack: D * 0.9, wet, pan });
    for (let i = 0; i < 8; i++) this.tone('sine', 260 + i * 46, 420 + i * 60, 0.05, 0.1 * vol, { at: (i / 8) * D, wet, pan });
  }
  inkOut(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 620, 74, 0.26, 0.55 * vol, { attack: 0.003, wet, pan });
    this.hiss('lowpass', 1500, 240, 0.22, 0.4 * vol, 2, wet, pan);
  }
  /** It bursts and spreads: soft, wet, and then nothing. */
  inkBloom(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 170, 38, 0.5, 0.5 * vol, { attack: 0.004, wet, pan });
    this.hiss('lowpass', 900, 90, 1.1, 0.42 * vol, 1.2, wet + 0.2, pan);
    for (let i = 0; i < 5; i++) this.tone('sine', rand(240, 520), rand(600, 900), 0.06, 0.07 * vol, { at: rand(0.05, 0.5), wet, pan });
  }
  inkTorn(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 500, 3400, 0.3, 0.5 * vol, 1.1, wet, pan);
    this.tone('sine', 300, 720, 0.18, 0.2 * vol, { attack: 0.004, wet, pan });
  }
  /** A gate breaks: all of it at once, and then piece after piece. */
  iceGate() {
    if (!this.ctx) return;
    this.tone('sine', 110, 26, 1.4, 0.8, { attack: 0.002, wet: 0.4 });
    this.hiss('highpass', 2200, 6200, 1.2, 0.42, 0.6, 0.5);
    this.hiss('lowpass', 4200, 180, 1.6, 0.5, 0.6, 0.4);
    for (let i = 0; i < 22; i++) this.tone('sine', rand(1100, 4600), rand(1000, 4200), rand(0.12, 0.7), 0.055, { at: (i / 22) ** 1.5 * 1.9, attack: 0.001, wet: 0.7, pan: rand(-0.8, 0.8) });
  }
  /** What swims under the ice goes by below: more felt than heard, with a voice in it. */
  underIce(k: number, pan: number) {
    if (!this.ctx) return;
    this.tone('sine', 38, 54, 2.8, 0.6 * k, { attack: 1.2, wet: 0.4, pan });
    this.swell('lowpass', 90, 240, 2.8, 0.55 * k, { wet: 0.4, pan, peak: 0.5 });
    this.tone('triangle', 116, 82, 2.2, 0.1 * k, { at: 0.5, attack: 0.9, wet: 0.9, pan });
  }
  /** An arm leans back to strike: skin that is drawn tight, higher and higher, and then holds still. */
  armWind(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 58, 176, D, 0.2 * vol, { attack: D * 0.8, wet, pan });
    for (let i = 0; i < 10; i++) this.hiss('bandpass', 320 + i * 70, 260 + i * 60, 0.05, 0.3 * vol, 9, wet, pan, (i / 10) ** 0.8 * D);
  }
  /** It comes down: a crack at its end, like a whip as long as a street, before it lands. */
  armCrack(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.swell('bandpass', 260, 2400, 0.42, 0.9 * vol, { q: 1, wet, pan, peak: 0.9 });
    this.hiss('highpass', 3400, 1800, 0.09, 0.7 * vol, 0.7, wet + 0.2, pan, 0.38);
  }
  /** It is drawn back along the ice, a long way: a rope being paid out, lower and lower, for the one that goes round. */
  armBack(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 150, 62, D, 0.2 * vol, { attack: D * 0.3, wet, pan });
    this.swell('bandpass', 900, 260, D, 0.5 * vol, { q: 2.5, wet, pan, peak: 0.7 });
  }
  /** Wound up as tight as it goes, in clicks that come faster and faster. Then it goes off like a bolt. */
  armCoil(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 13; i++) this.hiss('bandpass', 700 + i * 130, 500 + i * 90, 0.035, 0.5 * vol, 7, wet, pan, D * (1 - (1 - i / 13) ** 2));
  }
  armStab(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 5200, 900, 0.16, 1 * vol, 1.4, wet, pan);
    this.tone('square', 320, 70, 0.16, 0.3 * vol, { attack: 0.002, wet, pan });
  }
  /** Two are opened, one to each side: a wide low chord that stands still, and waits. */
  armsWide(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (const [f, k] of [[65, -0.8], [98, 0.8], [69, 0]] as const) this.tone('sawtooth', f, f * 1.03, D, 0.13 * vol, { attack: D * 0.5, wet, pan: clamp(pan + k * 0.5, -1, 1) });
  }
  /** All of it rears up. */
  armsUp(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sawtooth', 44, 132, D, 0.26 * vol, { attack: D * 0.7, wet, pan });
    this.tone('sine', 88, 264, D, 0.14 * vol, { attack: D * 0.8, wet, pan });
    this.swell('lowpass', 300, 1500, D, 0.6 * vol, { q: 1, wet, pan, peak: 0.9 });
  }
  /** One of its arms is set down on the ice. */
  armStep(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', rand(58, 74), 34, 0.28, 0.42 * vol * k, { attack: 0.004, wet, pan });
    this.hiss('lowpass', 900, 200, 0.16, 0.34 * vol * k, 1, wet, pan);
    this.hiss('bandpass', rand(1800, 3000), 1200, 0.05, 0.12 * vol * k, 6, wet, pan, 0.03);
  }
  /** It gathers itself to jump, and everything about it creaks. */
  crouch(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('triangle', 120, 46, D, 0.4 * vol, { attack: D * 0.2, wet, pan });
    this.tone('sine', 46, 210, 0.22, 0.4 * vol, { at: D - 0.1, attack: 0.02, wet, pan });
  }
  /** Round and round: what one hears of it is each arm that goes by. */
  whirl(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { vol, wet } = this.place(x, z);
    for (let t = 0, i = 0; t < D; t += 0.27, i++) this.swell('bandpass', 260, 900, 0.3, 0.55 * vol * Math.min(1, t + 0.4), { q: 1.6, wet, pan: i % 2 ? 0.6 : -0.6, at: t });
  }
  /** A point of ice comes up, one of many. */
  spikeUp(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('highpass', rand(2400, 4200), 1500, 0.07, 0.34 * vol, 1, wet, pan);
    this.tone('triangle', rand(150, 210), 60, 0.1, 0.24 * vol, { attack: 0.002, wet, pan });
  }
  /** It draws in, for everything it has: a breath as long as a tunnel. And then a river of it. */
  inkDraw(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.swell('bandpass', 180, 1100, D, 1 * vol, { q: 2.2, wet, pan, peak: 0.95 });
    this.tone('sine', 52, 96, D, 0.34 * vol, { attack: D * 0.8, wet, pan });
  }
  inkStream(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.swell('lowpass', 1500, 700, D, 1.1 * vol, { q: 1.4, wet, pan, peak: 0.12 });
    for (let i = 0; i < D * 9; i++) this.tone('sine', rand(160, 420), rand(90, 160), 0.1, 0.12 * vol, { at: i / 9 + rand(0, 0.06), wet, pan });
  }
  /** Ink on one's own glass: it slaps, and then it runs. */
  inkGlass() {
    if (!this.ctx) return;
    this.hiss('lowpass', 1500, 240, 0.2, 0.9, 2, 0.1, 0);
    for (let i = 0; i < 5; i++) this.tone('sine', rand(300, 520), rand(140, 200), 0.09, 0.14, { at: 0.12 + i * 0.16, attack: 0.01, wet: 0.2, pan: rand(-0.6, 0.6) });
  }
  /** In the dark its rings light up, twice: the second a fifth higher. */
  ringFlare(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z);
    for (const k of [1, 2.01]) this.tone('sine', (n ? 440 : 294) * k, (n ? 430 : 288) * k, 0.5, 0.3 / k, { attack: 0.005, wet: wet + 0.2, pan });
  }
  /** Out of breath. */
  pant(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.swell('bandpass', 260, 520, 0.5, 0.5 * vol, { q: 1.6, wet, pan, peak: 0.6 });
    this.swell('bandpass', 420, 170, 0.55, 0.6 * vol, { q: 1.4, wet, pan, peak: 0.2, at: 0.52 });
  }
  /** Something large went by, very near, and missed. */
  slipBy() {
    if (!this.ctx) return;
    this.swell('bandpass', 420, 3000, 0.34, 0.6, { q: 1.2, wet: 0.2, pan: 0, peak: 0.5 });
    this.tone('sine', 784, 1176, 0.24, 0.12, { attack: 0.01, wet: 0.5 });
  }
  /** Down in the dark: it has seen one. Two notes that slide apart. Then all of it goes by. */
  lungeCall(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z);
    this.tone('sine', 196, 294, D, 0.4, { attack: D * 0.3, wet: wet + 0.3, pan });
    this.tone('sine', 190, 142, D, 0.4, { attack: D * 0.3, wet: wet + 0.3, pan });
    for (let i = 0; i < 4; i++) this.tone('sine', 58, 38, 0.22, 0.6, { at: (i * D) / 4, attack: 0.01, wet: 0.2, pan });
  }
  lunge(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z);
    this.swell('lowpass', 240, 1400, 1.3, 1.2, { q: 1.2, wet, pan, peak: 0.45 });
    this.tone('sawtooth', 70, 38, 1.2, 0.34, { attack: 0.2, wet, pan });
  }
  /** Something as large as a house is pulled out of the ice, and something that large goes by through the air. */
  blockUp(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('lowpass', 1100, 190, 0.9, 0.7 * vol, 1, wet, pan);
    this.tone('triangle', 60, 104, 0.9, 0.34 * vol, { attack: 0.3, wet, pan });
    for (let i = 0; i < 8; i++) this.hiss('bandpass', rand(900, 2600), 700, 0.06, 0.24 * vol, 5, wet, pan, i * 0.1);
  }
  blockOff(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 210, 52, 1.5, 0.3 * vol, { attack: 0.05, wet, pan });
    for (let i = 0; i < 9; i++) this.hiss('bandpass', 520 - i * 30, 200, 0.12, 0.34 * vol * (1 - i * 0.07), 2.4, wet, pan, i * 0.13);
  }
  /** Its ring draws tight: wet rope on rope, and then it shuts. */
  coilTight(x: number, z: number, D: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 12; i++) this.tone('sawtooth', 84 + i * 9, 70 + i * 9, 0.07, 0.16 * vol, { at: (i / 12) * D, wet, pan });
  }
  coilShut(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('square', 150, 44, 0.3, 0.3 * vol, { attack: 0.002, wet, pan });
    this.hiss('lowpass', 2100, 300, 0.24, 0.7 * vol, 3, wet, pan);
    this.tone('sine', 74, 36, 0.7, 0.6 * vol, { attack: 0.004, wet, pan });
  }
  /** It comes on under the ice: each push of it lifts the sheet and lets it fall. `k` is how near it is. */
  iceBulge(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z);
    this.tone('sine', 48 + 26 * k, 34, 0.24, 0.7 * k, { attack: 0.01, wet, pan });
    this.hiss('bandpass', 1500 + 1400 * k, 500, 0.09, 0.3 * k, 6, wet, pan);
  }
  /** Sun on ink: it hisses, and boils. `k` is how near it is to going. */
  inkBoil(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('highpass', 2600 + 2600 * k, 5200, 0.22, 0.22 * vol, 0.7, wet, pan);
    this.tone('sine', rand(240, 420), rand(520, 900), 0.07, 0.16 * vol, { wet, pan });
  }
  /** All of the light goes. What is left is one's own blood, and somebody else's breath. */
  blackout() {
    if (!this.ctx) return;
    this.swell('lowpass', 2600, 60, 1.9, 0.9, { wet: 0.5, peak: 0.25 });
    this.tone('sine', 88, 24, 2.6, 0.8, { attack: 0.01, wet: 0.5 });
    for (let i = 0; i < 6; i++) this.tone('sine', i % 2 ? 41 : 49, 36, 0.3, 0.6, { at: 1.4 + i * (i % 2 ? 0.95 : 1) * 0.9, attack: 0.02, wet: 0.2 });
    for (const at of [2.4, 5.1]) this.hiss('bandpass', 420, 240, 1.7, 0.16, 1.6, 0.8, rand(-0.5, 0.5), at);
  }
  /** It goes out of sight: every colour it has, one after another, and then ice. */
  hideAway(pan: number) {
    if (!this.ctx) return;
    [1244, 988, 831, 622, 494, 415].forEach((f, i) => this.tone('sine', f, f * 0.96, 0.5, 0.07, { at: i * 0.07, attack: 0.01, wet: 0.9, pan: pan * (1 - i / 6) }));
    this.hiss('highpass', 5200, 2400, 0.9, 0.08, 0.6, 0.8, pan);
  }
  /** Caught: suckers, one after another, all round the hull. And out of that again. */
  suckers() {
    if (!this.ctx) return;
    for (let i = 0; i < 9; i++) this.tone('sine', 190 + i * 24, 84, 0.07, 0.5, { at: i * 0.045, attack: 0.002, wet: 0.15, pan: (i % 3) * 0.5 - 0.5 });
    this.tone('sawtooth', 66, 48, 0.8, 0.3, { attack: 0.1, wet: 0.3 });
  }
  slipOut() {
    if (!this.ctx) return;
    for (let i = 0; i < 7; i++) this.tone('sine', 110 + i * 40, 420 + i * 90, 0.06, 0.34, { at: i * 0.03, attack: 0.002, wet: 0.2, pan: 0.5 - (i % 3) * 0.5 });
    this.hiss('bandpass', 600, 3200, 0.4, 0.4, 1, 0.3);
  }
  /** It is its own again. The same throat as before, and now there is a chord in it. */
  krakenFree() {
    if (!this.ctx) return;
    for (const [i, n] of [0, 7, 12, 16, 19, 24].entries()) {
      const f = 87.3 * 2 ** (n / 12);
      this.tone(i < 2 ? 'triangle' : 'sine', f * 0.94, f, 5.4 - i * 0.4, 0.24 - i * 0.03, { at: i * 0.22, attack: 0.9, wet: 0.85, pan: (i - 2.5) * 0.2 });
    }
    this.hiss('bandpass', 300, 1400, 3.6, 0.14, 0.8, 0.8, 0, 0.3);
  }
  /** The great wave lets go: first the ice in it, all of it, and then the water. */
  waveLoose() {
    if (!this.ctx) return;
    this.tone('sine', 2100, 120, 0.5, 0.3, { attack: 0.001, wet: 0.7 });
    for (let i = 0; i < 26; i++) this.hiss('bandpass', rand(1600, 5200), rand(700, 1600), 0.05, rand(0.14, 0.34), 4, 0.6, rand(-0.8, 0.8), (i / 26) ** 0.6 * 1.6);
    this.swell('lowpass', 90, 1700, 4.2, 1, { wet: 0.5, peak: 0.7 });
    this.tone('sine', 30, 62, 4, 0.8, { attack: 2.4, wet: 0.3 });
  }
  /** It makes a rush; and its roof comes down on one. */
  waveRush() {
    if (!this.ctx) return;
    this.swell('lowpass', 240, 1900, 2.4, 0.75, { wet: 0.4, peak: 0.35 });
    this.tone('sine', 66, 38, 1.8, 0.5, { attack: 0.3, wet: 0.3 });
  }
  waveFall() {
    if (!this.ctx) return;
    this.hiss('lowpass', 5200, 260, 1.5, 0.9, 0.7, 0.3);
    this.tone('sine', 96, 28, 1, 0.8, { attack: 0.003, wet: 0.2 });
  }
  /** The octopus: a throat as wide as a house, and many of them at once. */
  krakenRoar(k = 1) {
    if (!this.ctx) return;
    for (const [i, f] of [43, 57.5, 86, 129].entries()) {
      this.tone('sawtooth', f * 1.5, f * 0.72, 3.4 - i * 0.3, (0.24 - i * 0.04) * k, { attack: 0.35 + i * 0.1, wet: 0.7, pan: (i - 1.5) * 0.3 });
      this.tone('sine', f * 3.1, f * 1.1, 2.6, 0.1 * k, { at: 0.2, attack: 0.5, wet: 0.9 });
    }
    this.swell('bandpass', 300, 900, 3.2, 0.5 * k, { q: 2.4, wet: 0.6, peak: 0.35 });
    for (let i = 0; i < 26; i++) this.hiss('bandpass', rand(260, 700), rand(160, 400), 0.07, rand(0.1, 0.24) * k, 5, 0.5, rand(-0.5, 0.5), 0.2 + i * 0.1);
  }
  /** Lightning somewhere in the cloud: no crack, only the roll of it. `k` is how near, `late` how long it takes to come. */
  rumble(k: number, pan: number, late: number) {
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) this.hiss('lowpass', rand(150, 420) * (0.6 + k), 60, rand(0.5, 1.3), (0.5 - i * 0.09) * k, 0.7, 0.5, pan, late + i * rand(0.14, 0.34));
    this.tone('sine', 64, 34, 1.3, 0.32 * k, { at: late, attack: 0.05, pan, wet: 0.4 });
  }
  /** The sun, close to: more felt than heard. It is played again and again, each time over the end of the last. */
  sunSong(k: number) {
    if (!this.ctx) return;
    for (const [f, v] of [[41, 0.34], [61.7, 0.2], [82.4, 0.12], [123.5, 0.05]]) this.tone('sine', f, f * 1.012, 4.2, v * k, { attack: 1.7, wet: 0.4 });
    this.hiss('bandpass', 160, 420, 3.4, 0.12 * k, 0.6, 0.4);
  }
  /** A comet, far off: glass rubbed at its rim, from where it is, and air that begins to move. */
  cometFar(pan: number) {
    if (!this.ctx) return;
    [0, 7, 14, 19, 26].forEach((n, i) => {
      const f = 415.3 * 2 ** (n / 12);
      this.tone('sine', f * 0.994, f * 1.004, 4.6 - i * 0.4, 0.085 - i * 0.011, { at: i * 0.32, attack: 1.1, wet: 0.95, pan });
      this.tone('sine', f * 1.007, f, 4.2 - i * 0.4, 0.05 - i * 0.007, { at: i * 0.32, attack: 1.4, wet: 0.95, pan: pan * 0.6 });
    });
    this.swell('bandpass', 380, 1500, 6, 0.09, { q: 1.4, wet: 0.7, pan, peak: 0.7 });
  }
  /** And as it goes by: all of its weight, falling in pitch as it leaves. */
  cometBy(k: number, pan: number) {
    if (!this.ctx) return;
    this.swell('lowpass', 160, 1300, 3.4, 0.6 * k, { wet: 0.5, pan, peak: 0.45 });
    this.swell('highpass', 2600, 6200, 2.8, 0.13 * k, { wet: 0.6, pan, peak: 0.5 });
    this.tone('triangle', 88, 47, 3.2, 0.34 * k, { attack: 1, wet: 0.6, pan });
    this.tone('sawtooth', 176, 92, 2.8, 0.05 * k, { attack: 1.1, wet: 0.8, pan });
  }
  /** In its tail: a breath of it, one after another for as long as that lasts. */
  cometTail(n: number) {
    if (!this.ctx) return;
    const f = 207.65 * 2 ** ([0, 7, 3, 10, 5, 12][n % 6] / 12),
      pan = n % 2 ? 0.45 : -0.45;
    this.tone('sine', f, f * 1.004, 3.4, 0.075, { attack: 1.2, wet: 0.9, pan });
    this.tone('sine', f * 3.01, f * 3, 2.6, 0.022, { attack: 1, wet: 0.95, pan: -pan });
    this.swell('bandpass', 700, 1900, 2.8, 0.1, { q: 0.9, wet: 0.4, pan, peak: 0.5 });
  }
  /** Its ice gives: two dry cracks and a groan, a moment before lumps of it come. */
  cometTell(pan: number) {
    if (!this.ctx) return;
    this.hiss('highpass', 5200, 2400, 0.06, 0.42, 1, 0.35, pan);
    this.tone('square', 760, 190, 0.07, 0.12, { attack: 0.001, wet: 0.4, pan });
    this.hiss('highpass', 6400, 1900, 0.09, 0.5, 1, 0.45, pan, 0.17);
    this.tone('square', 980, 160, 0.1, 0.13, { at: 0.17, attack: 0.001, wet: 0.5, pan });
    this.tone('sawtooth', 96, 141, 0.7, 0.1, { at: 0.1, attack: 0.4, wet: 0.5, pan });
  }
  /** A lump of it goes to pieces. */
  lumpBurst(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('highpass', 3400, 7400, 0.2, 0.3 * vol * k, 0.9, wet, pan);
    this.tone('triangle', 210, 74, 0.16, 0.3 * vol * k, { attack: 0.002, wet, pan });
    for (let i = 0; i < 3; i++) this.tone('sine', rand(1900, 3600), rand(1700, 3200), 0.22, 0.06 * vol * k, { at: i * 0.045, wet: 0.6, pan });
  }
  /** One just misses. */
  lumpBy(side: number) {
    if (!this.ctx) return;
    this.swell('bandpass', 1500, 420, 0.42, 0.3, { q: 1.6, wet: 0.2, pan: side, peak: 0.4 });
    this.tone('triangle', 172, 88, 0.36, 0.13, { attack: 0.09, pan: side });
  }
  /** A slab comes off: a sheet of ice goes, and under it a bell, one step higher for each that is gone. */
  slabOff(gone: number, pan: number) {
    if (!this.ctx) return;
    const f = 233.08 * 2 ** ([0, 2, 5, 7, 9, 12, 14][gone % 7] / 12);
    this.hiss('highpass', 1700, 6800, 0.55, 0.5, 0.8, 0.5, pan);
    this.hiss('lowpass', 900, 120, 0.4, 0.55, 0.8, 0.3, pan);
    this.tone('triangle', 118, 38, 0.42, 0.5, { attack: 0.002, wet: 0.35, pan });
    for (const [n, v] of [[1, 0.2], [2.76, 0.1], [5.4, 0.05]]) this.tone('sine', f * n, f * n * 0.997, 2.4, v, { at: 0.05, attack: 0.004, wet: 0.85, pan });
    for (let i = 0; i < 5; i++) this.tone('sine', rand(2200, 4600), rand(2000, 4000), 0.3, 0.04, { at: 0.08 + i * 0.06, wet: 0.7, pan: rand(-0.6, 0.6) });
  }
  /** The stone in it opens: it draws in, breaks, and everything in it sings at once. */
  cometOpen() {
    if (!this.ctx) return;
    this.hiss('lowpass', 2400, 60, 1.6, 0.8, 0.7, 0.6);
    this.tone('sine', 92, 26, 1.7, 0.75, { attack: 0.004, wet: 0.4 });
    this.hiss('highpass', 2200, 8200, 1.1, 0.34, 0.8, 0.7);
    [0, 7, 12, 16, 19, 24, 28].forEach((n, i) => {
      const f = 233.08 * 2 ** (n / 12);
      this.tone('triangle', f, f, 3.8 - i * 0.2, 0.15 - i * 0.014, { at: 0.1 + i * 0.07, attack: 0.02, wet: 0.9, pan: (i % 2 ? 1 : -1) * i * 0.09 });
      this.tone('sine', f * 2.004, f * 2, 3, 0.06, { at: 0.14 + i * 0.07, attack: 0.05, wet: 0.95 });
    });
  }
  /** A light out of its tail, one step up with each of its word, and the word whole. */
  wish(n: number, all: boolean) {
    if (!this.ctx) return;
    const step = (k: number) => 622.25 * 2 ** ([0, 2, 5, 7, 9, 12][k % 6] / 12),
      f = step(n);
    this.tone('sine', f, f, 0.7, 0.2, { attack: 0.003, wet: 0.7 });
    this.tone('triangle', f * 2, f * 2.003, 0.4, 0.06, { attack: 0.002, wet: 0.6 });
    if (all) for (let i = 0; i < 6; i++) this.tone('sine', step(i) * 2, step(i) * 2, 1, 0.09, { at: 0.12 + i * 0.05, wet: 0.85, pan: (i - 2.5) * 0.2 });
  }
  /** The Void Whale calls: two long notes that slide into each other, deep enough to be felt, with their overtones going the same way a little late. */
  leviathan(k: number, pan: number) {
    if (!this.ctx) return;
    [1, 2, 3.02, 5.05, 7.1].forEach((n, i) => {
      const v = [0.34, 0.24, 0.13, 0.05, 0.025][i] * k,
        late = i * 0.05;
      this.tone(i > 1 ? 'sine' : 'triangle', 58 * n, 92 * n, 1.7, v, { attack: 0.5, wet: 0.75, pan, at: late });
      this.tone(i > 1 ? 'sine' : 'triangle', 93 * n, 49 * n, 2.8, v, { attack: 0.35, wet: 0.85, pan, at: 1.3 + late });
    });
    this.hiss('bandpass', 260, 90, 3.4, 0.16 * k, 1.4, 0.6, pan);
  }
  /** Its song, one wall of it at a time, each a step higher. */
  ringOut(n: number, x: number, z: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z),
      f = 73.4 * 2 ** ([0, 3, 7, 10][n % 4] / 12);
    for (const [k, v] of [[1, 0.42], [2, 0.26], [3.01, 0.16], [4.98, 0.08]]) this.tone('triangle', f * k * 1.06, f * k, 1.5, v, { attack: 0.03, wet: Math.max(wet, 0.5), pan });
    this.hiss('bandpass', 900, 260, 0.9, 0.3, 1.6, 0.4, pan);
  }
  /** Its tail comes up out of the clouds: the weight of it, and what runs off it. */
  heave(x: number, z: number) {
    if (!this.ctx) return;
    const { pan } = this.place(x, z);
    this.swell('lowpass', 140, 900, 2.3, 0.5, { wet: 0.3, pan, peak: 0.85 });
    this.tone('triangle', 41, 78, 2.3, 0.4, { attack: 1.2, wet: 0.5, pan });
  }
  /** Inside it: its heart, once for each beat, `k` is how near. */
  heartbeat(k: number) {
    if (!this.ctx) return;
    this.tone('sine', 62, 34, 0.32, 0.62 * k, { attack: 0.012, wet: 0.35 });
    this.tone('sine', 52, 30, 0.36, 0.44 * k, { attack: 0.012, wet: 0.35, at: 0.28 });
    this.hiss('lowpass', 210, 60, 0.3, 0.2 * k, 0.8, 0.3);
  }
  /** A web of the void tears. */
  rend() {
    if (!this.ctx) return;
    this.hiss('bandpass', 2400, 500, 0.34, 0.5, 1.2, 0.4);
    this.tone('sawtooth', 320, 60, 0.3, 0.12, { wet: 0.4 });
  }
  /** Thorns: the creak before them, and then the thrust. */
  spitThorn(out: number) {
    if (!this.ctx) return;
    if (out) {
      this.hiss('highpass', 3800, 1500, 0.16, 0.24, 0.9, 0.3);
      this.tone('triangle', 520, 130, 0.12, 0.2, { attack: 0.002, wet: 0.3 });
    } else this.tone('sawtooth', 70, 132, 0.8, 0.09, { attack: 0.5, wet: 0.5 });
  }
  /** The heart draws itself up before a beat that goes out to the walls, and then that beat. */
  heartSwell(D: number) {
    if (!this.ctx) return;
    this.tone('sine', 38, 96, D, 0.34, { attack: D * 0.85, wet: 0.4 });
    this.tone('triangle', 152, 392, D, 0.07, { attack: D * 0.9, wet: 0.7 });
    this.hiss('bandpass', 260, 1100, D, 0.1, 2.2, 0.5);
  }
  pulse() {
    if (!this.ctx) return;
    this.tone('sine', 120, 27, 0.9, 0.85, { attack: 0.006, wet: 0.45 });
    this.tone('sawtooth', 196, 74, 1.5, 0.09, { wet: 0.7 });
    this.hiss('lowpass', 1700, 130, 1.5, 0.4, 0.8, 0.5);
  }
  /** A ring gives its light to a ship: three warm notes that open into one, with water in them. */
  mended() {
    if (!this.ctx) return;
    [329.6, 415.3, 493.9, 659.3].forEach((f, i) => {
      this.tone('sine', f, f * 1.003, 1.5 - i * 0.12, 0.15, { at: i * 0.07, attack: 0.05, wet: 0.8, pan: (i - 1.5) * 0.25 });
      this.tone('triangle', f * 2, f * 2.01, 0.5, 0.04, { at: 0.05 + i * 0.07, wet: 0.9 });
    });
    this.hiss('bandpass', 700, 2600, 0.8, 0.07, 3, 0.7);
  }
  /** Spindles let themselves down out of the walls: threads run off, one after another. */
  unspool() {
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) {
      this.tone('triangle', 1250 - i * 140, 430 - i * 50, 0.42, 0.07, { at: i * 0.11, wet: 0.6, pan: i % 2 ? 0.5 : -0.5 });
      this.hiss('bandpass', 3400 - i * 300, 1300, 0.3, 0.06, 6, 0.4, i % 2 ? 0.5 : -0.5, i * 0.11);
    }
  }
  /** Two of them draw the thread between them tight: a string that is tuned up. */
  drawThread(D: number, x: number, z: number) {
    if (!this.ctx) return;
    const pan = this.panOf(x, z);
    this.tone('sawtooth', 110, 440, D, 0.08, { attack: D * 0.7, wet: 0.5, pan });
    this.tone('sine', 220, 880, D, 0.13, { attack: D * 0.8, wet: 0.5, pan });
  }
  /** And swing it through the air. */
  scythe(x: number, z: number) {
    if (!this.ctx) return;
    const pan = this.panOf(x, z);
    this.tone('sine', 880, 660, 1.1, 0.16, { attack: 0.01, wet: 0.5, pan });
    this.hiss('bandpass', 900, 5200, 0.75, 0.26, 2.4, 0.4, pan, 0.12);
  }
  /** One winds up its whorl for so many seconds, and with none it lets go: a top that hums off and comes back. */
  windUp(D: number, x: number, z: number) {
    if (!this.ctx) return;
    const pan = this.panOf(x, z);
    if (D) {
      for (let i = 0; i < 7; i++) this.tone('square', 90 + i * 26, 70 + i * 26, 0.05, 0.05, { at: D * (1 - (1 - i / 7) ** 1.6), wet: 0.3, pan });
      return;
    }
    this.tone('triangle', 230, 520, 0.7, 0.17, { attack: 0.02, wet: 0.4, pan });
    this.tone('triangle', 520, 210, 0.75, 0.15, { at: 0.72, attack: 0.02, wet: 0.4, pan });
    this.hiss('bandpass', 700, 1500, 1.4, 0.12, 5, 0.3, pan);
  }
  /** The room shuts round the ship, one stroke of it, `k` from 0 to 1 through. */
  clench(k: number) {
    if (!this.ctx) return;
    this.tone('sine', 88 + 34 * k, 26, 0.55, 0.9, { attack: 0.008, wet: 0.3 });
    this.hiss('lowpass', 900 + 900 * k, 90, 0.6, 0.55, 1.1, 0.35);
    this.hiss('bandpass', 420, 190, 0.5, 0.22, 3.5, 0.5, 0, 0.08);
    this.tone('sawtooth', 55 * 2 ** (k * 1.2), 52 * 2 ** (k * 1.2), 0.62, 0.1, { attack: 0.2, wet: 0.6 });
  }
  /** A ship that is thrown about goes round once more: the air over its wings, from one ear to the other. */
  tumble(k: number, side: number) {
    if (!this.ctx) return;
    this.hiss('bandpass', 380, 1500 + 700 * k, 0.24, 0.24 * k, 1.6, 0.25, 0.65 * side);
    this.hiss('bandpass', 1400, 320, 0.3, 0.2 * k, 1.6, 0.25, -0.65 * side, 0.2);
    this.tone('triangle', 150 + 50 * k, 82, 0.4, 0.13 * k, { attack: 0.06, wet: 0.3, pan: 0.4 * side });
  }
  /** Up the shaft: a column of air, higher and higher, until it is out. */
  geyser(D: number) {
    if (!this.ctx) return;
    this.hiss('bandpass', 260, 4200, D, 0.6, 0.8, 0.3);
    this.hiss('lowpass', 300, 1500, D, 0.5, 0.7, 0.2);
    this.tone('sawtooth', 46, 185, D, 0.16, { attack: D * 0.8, wet: 0.4 });
    this.tone('sine', 92, 740, D, 0.12, { attack: D * 0.9, wet: 0.7 });
  }
  /** And out. */
  burstOut() {
    if (!this.ctx) return;
    this.tone('sine', 150, 20, 2.6, 1, { attack: 0.004, wet: 0.4 });
    this.hiss('highpass', 900, 5200, 3.4, 0.4, 0.5, 0.6);
    this.hiss('lowpass', 5200, 160, 4.2, 0.7, 0.5, 0.5);
    [261.6, 392, 523.3, 784, 1046.5].forEach((f, i) => this.tone('sine', f, f * 1.002, 4.6 - i * 0.4, 0.11, { at: 0.1 + i * 0.09, attack: 0.05, wet: 0.9, pan: (i - 2) * 0.3 }));
  }
  /** And comes up out of the clouds, or goes back in: the whole sky pushed aside. */
  breach(k: number, pan: number) {
    if (!this.ctx) return;
    this.hiss('lowpass', 2600, 110, 3.2, 0.7 * k, 0.6, 0.35, pan);
    this.hiss('bandpass', 1500, 420, 4.6, 0.2 * k, 0.6, 0.6, pan, 0.25);
    this.hiss('highpass', 5200, 2400, 2.6, 0.07 * k, 0.5, 0.6, pan, 0.4);
    this.tone('sine', 58, 23, 2.2, 0.7 * k, { attack: 0.03, wet: 0.2, pan });
  }
  /** Something winds round the ship `turns` times in so many seconds, quicker and quicker: a breath of air for each time, from one ear to the
      other, over a note that climbs. */
  spiral(secs: number, turns: number) {
    if (!this.ctx) return;
    let last = 0;
    for (let i = 1, k = 0; i <= 200; i++) {
      k = i / 200;
      const n = Math.floor(turns * 2 * (0.45 * k + 0.55 * k ** 2.2)); // as in joining.ts
      if (n === last) continue;
      last = n;
      this.hiss('bandpass', 420 + 900 * k, 1500 + 1900 * k, 0.5 - 0.3 * k, 0.12 + 0.16 * k, 1.1, 0.35, n % 2 ? 0.7 : -0.7, k * secs);
      this.tone('sine', 262 * 2 ** (n * 2 / 12), 262 * 2 ** ((n * 2 + 0.4) / 12), 0.5, 0.05 + 0.03 * k, { at: k * secs, wet: 0.7, pan: n % 2 ? 0.5 : -0.5 });
    }
    this.tone('sine', 66, 210, secs * 1.15, 0.12, { attack: secs * 0.8, wet: 0.3 });
  }
  /** Birds going up off the water, `n` of them: a rush of wings that quickens. */
  flush(x: number, z: number, n: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 6 + Math.min(4, n); i++) this.hiss('bandpass', rand(700, 1000), rand(300, 420), 0.075, 0.085 * vol * (1 - i * 0.07), 1.1, wet, clamp(pan + rand(-0.25, 0.25), -1, 1), i * 0.095 + rand(0, 0.03));
  }
  /** A fish out of the water, or back into it. */
  splish(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 300, 720, 0.07, 0.07 * vol * k, { pan, wet });
    this.hiss('bandpass', 2600, 900, 0.2, 0.1 * vol * k, 0.8, wet, pan);
  }
  /** Into the clouds: one soft breath of air that swells and is gone, with nothing hard in it. */
  cloud() {
    if (!this.ctx) return;
    this.hiss('lowpass', 420, 1500, 0.32, 0.1, 0.5, 0.3);
    this.hiss('lowpass', 1500, 260, 0.9, 0.2, 0.5, 0.45, 0, 0.12);
  }
  /** Through a plume. Steam is a breathy rush that opens out; smoke is a low, muffled one. */
  vapour(smoke: boolean) {
    if (!this.ctx) return;
    if (smoke) this.hiss('lowpass', 520, 150, 0.7, 0.3, 0.8, 0.2);
    else this.hiss('bandpass', 1500, 5200, 0.6, 0.15, 0.5, 0.25);
  }
  /** The hull catching in the lava's heat: steam that climbs, a soft whump under it, then spitting. */
  sizzle() {
    if (!this.ctx) return;
    this.hiss('highpass', 1700, 7600, 0.6, 0.3, 0.8, 0.15);
    this.tone('sine', 170, 52, 0.32, 0.3);
    for (let i = 0; i < 6; i++) this.hiss('bandpass', rand(1600, 4400), rand(800, 1300), 0.035, 0.24, 6, 0, rand(-0.6, 0.6), rand(0.05, 0.6));
  }
  zap() {
    if (this.ctx) {
      this.tone('sawtooth', 1900, 90, 0.3, 0.18);
      this.hiss('highpass', 3000, 900, 0.28, 0.3);
    }
  }
  flowUp(n: number) {
    if (this.ctx) {
      const f = 440 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][n - 1] / 12);
      this.tone('triangle', f, f, 0.22, 0.1, { wet: 0.6 });
      this.tone('triangle', f * 1.5, f * 1.5, 0.3, 0.08, { at: 0.06, wet: 0.6 });
    }
  }
  flowDown() {
    if (this.ctx) this.tone('sawtooth', 330, 82, 0.4, 0.09, { wet: 0.3 });
  }
  /** The Dragon's voice in chains: low, sinking and bent out of tune. */
  lament() {
    if (!this.ctx) return;
    [98, 139, 185].forEach((f, i) => {
      this.tone('sine', f, f * 0.84, 2.2, 0.2 - i * 0.03, { attack: 0.5, at: i * 0.1, wet: 0.95 });
      this.tone('triangle', f * 2, f * 1.7, 1.7, 0.05, { attack: 0.6, at: i * 0.16, wet: 0.95 });
    });
  }
  /** Its voice once it is free: a purr deep in its chest that swells, sinks and ends in a breath. `near` is how close it is, 0 to 1. When it is
      `glad`, on being set free and when it helps you, the purr is longer and fuller. */
  croon(near = 1, pan = 0, glad = false) {
    if (!this.ctx) return;
    const c = this.live,
      t = this.now,
      D = glad ? 2.6 : 1.5,
      vol = near * (glad ? 1.4 : 1),
      f = (glad ? 58 : 66) * rand(0.94, 1.06),
      side = this.panner(),
      flutter = this.gain(0.62), // the purr itself: its breath catching some twenty times a second, slower as it runs out
      beat = c.createOscillator(),
      deep = this.gain(0.38);
    if ('pan' in side) side.pan.value = pan;
    beat.frequency.setValueAtTime(23, t);
    beat.frequency.linearRampToValueAtTime(15, t + D);
    beat.connect(deep).connect(flutter.gain);
    beat.start(t);
    beat.stop(t + D + 0.1);
    this.track(beat, deep, flutter, side);
    flutter.connect(side).connect(this.master);
    const far = this.gain(0.35);
    side.connect(far).connect(this.wet);
    // two hollows, throat and chest: they carry it on a phone, whose speaker plays next to nothing of the note itself
    for (const [from, to, q, v] of [
      [300, 220, 2.2, 0.5],
      [560, 390, 3, 0.3],
    ]) {
      const o = c.createOscillator(),
        hollow = c.createBiquadFilter(),
        g = this.gain(0);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 1.16, t + D * 0.35);
      o.frequency.linearRampToValueAtTime(f * 0.82, t + D);
      hollow.type = 'bandpass';
      hollow.Q.value = q;
      hollow.frequency.setValueAtTime(from, t);
      hollow.frequency.linearRampToValueAtTime(to, t + D);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v * vol, t + D * 0.3);
      g.gain.linearRampToValueAtTime(v * vol * 0.6, t + D * 0.65);
      g.gain.linearRampToValueAtTime(0, t + D);
      o.connect(hollow).connect(g).connect(flutter);
      o.start(t);
      o.stop(t + D + 0.03);
      this.track(o, g, hollow);
    }
    // and the breath, let go through its nose
    const n = c.createBufferSource(),
      soft = c.createBiquadFilter(),
      g = this.gain(0),
      at = t + D * 0.55;
    n.buffer = this.noise;
    soft.type = 'lowpass';
    soft.frequency.setValueAtTime(620, at);
    soft.frequency.linearRampToValueAtTime(240, at + 1);
    g.gain.setValueAtTime(0, t);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.1 * vol, at + 0.35);
    g.gain.linearRampToValueAtTime(0, at + 1);
    n.connect(soft).connect(g).connect(this.master);
    n.start(at, Math.random());
    n.stop(at + 1.03);
    this.track(n, g, soft);
  }
  /** The Sky Dragon's roar is a beast's. The Void Titan's is a machine's: lower, steadier, with a ring of struck metal in it. */
  roar(warden = false) {
    if (!this.ctx) return;
    if (warden) {
      this.tone('square', 36, 30, 3, 0.34, { attack: 0.5, wet: 0.6 });
      this.tone('sawtooth', 54, 49, 2.8, 0.3, { attack: 0.6, wet: 0.7 });
      for (const f of [311, 466, 740]) this.tone('sine', f, f * 0.985, 2.4, 0.07, { attack: 0.02, wet: 0.9 });
      this.hiss('bandpass', 1400, 300, 2.4, 0.3, 2, 0.7);
      return;
    }
    this.tone('sawtooth', 62, 31, 2.6, 0.42, { attack: 0.35, wet: 0.7 });
    this.tone('sawtooth', 93.5, 45, 2.4, 0.26, { attack: 0.45, wet: 0.7 });
    this.tone('square', 41, 28, 2.8, 0.22, { attack: 0.2, wet: 0.5 });
    this.hiss('bandpass', 260, 900, 2.2, 0.5, 1.1, 0.7);
  }
  /* The opening, under the volcano. All of it comes from far above, through rock, until the ship itself makes a sound. */
  /** The mountain turning over, 0 to 1. */
  deep(k: number) {
    if (!this.ctx) return;
    this.tone('sine', 44, 27, 2.6, 0.6 * k, { attack: 0.5 });
    this.hiss('lowpass', 160, 70, 2.8, 0.9 * k, 0.8, 0.5);
    this.hiss('bandpass', 420, 180, 1.8, 0.22 * k, 1.2, 0.6);
    for (let i = 0; i < 9; i++) this.hiss('bandpass', rand(900, 2600), rand(500, 900), 0.06, rand(0.04, 0.13) * k, 5, 0.7, rand(-0.7, 0.7), rand(0.3, 2.2));
  }
  /** The mountain is struck, so hard (0 to 1), and hums with it. */
  quake(k: number) {
    if (!this.ctx) return;
    this.tone('sine', 88, 24, 1.1, 0.95 * k, { attack: 0.003, wet: 0.3 });
    this.hiss('lowpass', 900, 60, 1, 0.9 * k, 0.8, 0.6);
    this.tone('triangle', 61, 44, 1.6, 0.2 * k, { attack: 0.05, wet: 0.7 });
    for (let i = 0; i < 8; i++) this.hiss('bandpass', rand(700, 2200), rand(300, 700), 0.07, rand(0.06, 0.2) * k, 4, 0.6, rand(-0.8, 0.8), rand(0.08, 0.9));
  }
  /** Great wings going over: two slow strokes of air. */
  wingbeat() {
    if (!this.ctx) return;
    for (const [at, side] of [[0, -0.4], [0.62, 0.35]]) {
      this.hiss('bandpass', 150, 520, 0.5, 0.55, 0.9, 0.6, side, at);
      this.tone('sine', 62, 34, 0.55, 0.3, { at, attack: 0.12, wet: 0.4 });
    }
  }
  /** The Dragon's call down the well, while it is still free: its own voice, high and open, cut off by the first chain. */
  cry() {
    if (!this.ctx) return;
    const c = this.live,
      t = this.now,
      D = 1.25,
      out = this.gain(0),
      wet = this.gain(0.9);
    out.connect(this.master);
    out.connect(wet).connect(this.wet);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(1, t + 0.16);
    out.gain.setValueAtTime(1, t + D - 0.3);
    out.gain.linearRampToValueAtTime(0, t + D);
    for (const [k, v, q] of [[1, 0.5, 700], [1.5, 0.3, 1150], [2.02, 0.16, 1900]]) {
      const o = c.createOscillator(),
        f = c.createBiquadFilter(),
        g = this.gain(v);
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(104 * k, t);
      o.frequency.exponentialRampToValueAtTime(214 * k, t + 0.3);
      o.frequency.exponentialRampToValueAtTime(176 * k, t + D);
      f.type = 'bandpass';
      f.Q.value = 2.4;
      f.frequency.setValueAtTime(q * 0.55, t);
      f.frequency.linearRampToValueAtTime(q, t + 0.35);
      f.frequency.linearRampToValueAtTime(q * 0.7, t + D);
      o.connect(f).connect(g).connect(out);
      o.start(t);
      o.stop(t + D + 0.05);
      this.track(o, g, f, ...(k > 2 ? [out, wet] : [])); // they all end together
    }
    this.hiss('bandpass', 500, 1500, D, 0.3, 1.2, 0.8);
  }
  /** A great chain slamming shut across the well: iron on stone, a run of links, and a ring that sours. `i` counts them, each lower. */
  shackle(i: number) {
    if (!this.ctx) return;
    const k = 1 - i * 0.13;
    for (let n = 0; n < 6; n++) this.hiss('bandpass', rand(1500, 3200) * k, 900, 0.05, 0.2 + n * 0.03, 6, 0.5, 0.6 * (i % 2 ? 1 : -1) * (1 - n / 5), n * 0.022);
    this.tone('sine', 96 * k, 30, 0.8, 0.8, { at: 0.12, attack: 0.002, wet: 0.3 });
    this.hiss('lowpass', 2400, 120, 0.5, 0.7, 0.9, 0.6, 0, 0.12);
    [311, 497, 823, 1290, 1777].forEach((f, n) => this.tone(n % 2 ? 'triangle' : 'sine', f * k, f * k * 0.955, 1.6 - n * 0.2, 0.15 / (1 + n * 0.5), { at: 0.12, attack: 0.002, wet: 0.9 }));
  }
  /** The last gold running along the floor: many small notes gathering, each a little nearer the last. */
  seep(D: number) {
    if (!this.ctx) return;
    const steps = [0, 7, 12, 14, 19, 24, 26, 31];
    for (let i = 0; i < 16; i++) {
      const u = i / 15,
        f = 146.8 * 2 ** (steps[Math.min(7, (u * 7.9) | 0)] / 12);
      this.tone('sine', f, f * 1.004, 0.9, 0.035 + u * 0.05, { at: D * Math.sqrt(u) * 0.95, attack: 0.03, wet: 0.9, pan: Math.sin(i * 2.4) * 0.6 * (1 - u) });
    }
    this.tone('triangle', 73.4, 146.8, D, 0.12, { attack: D * 0.8, wet: 0.5 });
  }
  /** The ship tries, and cannot: a few dry turns that run down. */
  cough() {
    if (!this.ctx) return;
    for (let i = 0; i < 4; i++) {
      this.tone('sawtooth', 150 - i * 22, 70 - i * 8, 0.12, 0.2 - i * 0.035, { at: i * (0.12 + i * 0.012), wet: 0.3 });
      this.hiss('bandpass', 1300 - i * 230, 420, 0.1, 0.32 - i * 0.05, 1.4, 0.4, 0, i * (0.12 + i * 0.012));
    }
    this.tone('triangle', 220, 58, 0.75, 0.12, { at: 0.42, wet: 0.7 });
  }
  /** And then it does: one deep strike, a chord that opens over it, and a breath of dust. */
  rouse() {
    if (!this.ctx) return;
    this.tone('sine', 130, 36, 1.1, 0.85, { attack: 0.003, wet: 0.4 });
    this.hiss('lowpass', 400, 4200, 0.9, 0.42, 0.7, 0.6);
    [146.8, 220, 293.7, 440, 587.3].forEach((f, i) => {
      this.tone('triangle', f * 0.985, f, 2.2, 0.12 - i * 0.014, { at: i * 0.045, attack: 0.05, wet: 0.8 });
      this.tone('sine', f * 2, f * 2, 1.5, 0.035, { at: 0.1 + i * 0.045, wet: 1 });
    });
  }
  /** Old stone giving way all round it. */
  breakFree() {
    if (!this.ctx) return;
    this.hiss('highpass', 1900, 700, 0.16, 0.5, 0.8, 0.5);
    for (let i = 0; i < 9; i++) this.tone('triangle', rand(240, 620), rand(80, 150), 0.12, 0.2, { at: rand(0, 0.45), wet: 0.3, pan: rand(-0.7, 0.7) });
  }
  /** A stone coming down somewhere in the chamber, 0 to 1. */
  knock(x: number, z: number, k: number) {
    if (!this.ctx) return;
    const { pan, vol } = this.place(x, z);
    this.tone('sine', 120 * rand(0.8, 1.2), 44, 0.22, 0.4 * k * vol, { wet: 0.3, pan });
    this.hiss('bandpass', rand(700, 1300), 300, 0.12, 0.36 * k * vol, 1.6, 0.5, pan);
  }
  beamWarn(D: number) {
    if (this.ctx) {
      this.tone('triangle', 420, 1260, D, 0.11, { attack: D * 0.7, wet: 0.4 });
      for (let i = 0; i < 4; i++) this.tone('square', 1480, 1480, 0.06, 0.05, { at: D * (0.35 + i * 0.17), wet: 0.3 });
    }
  }
  beamFire(D: number) {
    if (this.ctx) {
      this.tone('sawtooth', 146, 110, D, 0.2, { attack: 0.02, wet: 0.4 });
      this.tone('sawtooth', 219.6, 164, D, 0.13, { attack: 0.02, wet: 0.4 });
      this.hiss('bandpass', 1900, 700, D, 0.34, 1.6, 0.4);
      this.tone('sine', 90, 36, 0.5, 0.6);
    }
  }
  stagger() {
    if (this.ctx) {
      this.tone('sine', 150, 26, 1.1, 0.8);
      this.tone('sawtooth', 700, 60, 0.9, 0.22, { wet: 0.6 });
      this.hiss('lowpass', 3200, 120, 0.9, 0.5, 0.9, 0.5);
      for (let i = 0; i < 5; i++) this.tone('sine', rand(900, 2400), rand(700, 900), 0.7, 0.06, { at: i * 0.05, wet: 0.9 });
    }
  }
  phase() {
    if (this.ctx) {
      this.tone('sine', 420, 1680, 0.3, 0.03, { attack: 0.03, wet: 0.7 });
      this.tone('triangle', 1680, 420, 0.34, 0.022, { at: 0.04, attack: 0.03, wet: 0.7 });
      this.hiss('bandpass', 900, 3200, 0.3, 0.03, 2, 0.5);
    }
  }
  rustle() {
    if (this.ctx) this.hiss('bandpass', 3800, 1500, 0.28, 0.2, 0.7);
  }
  /** A fox, once: two short notes, high to low, from where it is. */
  yip(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('triangle', 760, 470, 0.13, 0.12 * vol, { attack: 0.012, wet, pan });
    this.tone('triangle', 900, 430, 0.2, 0.13 * vol, { attack: 0.012, at: 0.17, wet, pan });
  }
  /** A paw lands on nothing: glass, touched. */
  /** Its nose to the moon: one long note that climbs, holds and falls away. */
  howl() {
    if (!this.ctx) return;
    this.tone('sine', 330, 620, 0.5, 0.12, { attack: 0.12, wet: 0.8 });
    this.tone('sine', 620, 540, 1.3, 0.16, { attack: 0.1, at: 0.42, wet: 0.9 });
    this.tone('triangle', 622, 543, 1.2, 0.05, { attack: 0.12, at: 0.44, wet: 0.9 });
  }
  paw(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z),
      f = [523, 587, 698, 784, 880][Math.floor(Math.random() * 5)];
    this.tone('sine', f, f * 0.995, 0.5, 0.045 * vol, { attack: 0.008, wet, pan });
  }
  /** A foot of the great scorpion, or with a bigger `k` one of its hands, going into the sand. */
  tread(x: number, z: number, k = 1) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', rand(74, 96), 38, 0.16, 0.13 * vol * k, { attack: 0.004, wet, pan });
    this.hiss('bandpass', rand(900, 1500), 480, 0.14 + 0.08 * k, 0.07 * vol * k, 0.8, wet, pan);
  }
  /** A pane of glass goes all at once, and then its pieces come down. */
  riftBreak(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('highpass', 5200, 2400, 0.22, 0.26 * vol, 0.8, wet, pan);
    this.hiss('bandpass', 1500, 500, 0.3, 0.2 * vol, 0.9, wet, pan);
    for (let i = 0; i < 16; i++) {
      const f = 1500 + Math.random() * 2600;
      this.tone('sine', f, f * 0.985, 0.12 + Math.random() * 0.35, 0.03 * vol * (1 - i / 22), { at: 0.02 + (i / 16) ** 1.7 * 1.1 + Math.random() * 0.03, attack: 0.003, wet, pan });
    }
  }
  /** The Void Titan shatters: a wall of glass going, and then a long breath drawn in as all of it is pulled away. */
  shatter() {
    if (!this.ctx) return;
    this.tone('sine', 96, 24, 1.6, 0.6, { attack: 0.004 });
    this.hiss('highpass', 6400, 1500, 0.5, 0.42, 0.8, 0.6);
    for (let i = 0; i < 22; i++) {
      const f = 900 + Math.random() * 4200;
      this.tone('triangle', f, f * 0.9, 0.15 + Math.random() * 0.6, 0.05 * (1 - i / 30), { at: (i / 22) ** 2 * 0.9, attack: 0.002, wet: 0.8 });
    }
    this.hiss('bandpass', 160, 2400, 3.4, 0.3, 1.6, 0.6, 0, 0.5);
    this.tone('sawtooth', 44, 176, 3.2, 0.1, { at: 0.6, attack: 1.6, wet: 0.5 });
  }
  /** It takes a splinter of its crystal up in its hand, for `D` seconds: a creak that climbs, a long way up. */
  lift(D: number) {
    if (!this.ctx) return;
    this.tone('sawtooth', 52, 131, D, 0.16, { attack: D * 0.8, wet: 0.7 });
    this.tone('triangle', 311, 466, D, 0.07, { attack: D * 0.85, wet: 0.8 });
    this.hiss('bandpass', 300, 1500, D, 0.12, 3, 0.7);
  }
  /** And throws it down at you: `D` seconds of something heavy coming, falling in pitch as a thing does that comes from above. */
  plunge(D: number, x: number, z: number) {
    if (!this.ctx) return;
    const { pan } = this.place(x, z);
    this.hiss('lowpass', 2600, 500, 0.4, 0.4, 0.9, 0.5);
    this.tone('triangle', 1180, 233, D, 0.17, { attack: D * 0.75, wet: 0.35, pan });
    this.tone('sine', 590, 116, D, 0.2, { attack: D * 0.75, wet: 0.3, pan });
  }
  /** Where it lands a hole opens, and claps shut. */
  gulf(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 130, 30, 0.5, 0.75 * vol, { attack: 0.003, wet, pan });
    this.hiss('bandpass', 420, 3000, 0.5, 0.3 * vol, 1.4, wet, pan);
    this.hiss('highpass', 1800, 900, 0.09, 0.5 * vol, 0.8, wet, pan, 0.5);
    this.tone('square', 74, 58, 0.12, 0.2 * vol, { at: 0.5, attack: 0.002, wet, pan });
  }
  /** Something of it goes into a sealed ring: swallowed, with a lid coming down on it. */
  swallow(x: number, z: number, hard: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 210, 46, 0.34, 0.5 * vol * hard, { attack: 0.02, wet, pan });
    this.hiss('lowpass', 420, 1900, 0.22, 0.24 * vol * hard, 1.4, wet, pan);
    this.tone('triangle', 640, 590, 0.5, 0.06 * vol * hard, { at: 0.18, attack: 0.003, wet: wet + 0.3, pan });
  }
  /** The sky gives way. */
  skyBreak(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('sine', 120, 38, 1.3, 0.34 * vol, { attack: 0.01, wet, pan });
    this.hiss('lowpass', 2600, 180, 1.1, 0.3 * vol, 0.7, wet, pan);
    for (let i = 0; i < 9; i++) this.tone('sine', 1500 - i * 110, 1420 - i * 110, 0.5, 0.03 * vol, { at: 0.05 + i * 0.06 + Math.random() * 0.03, wet, pan });
  }
  chime(step: number) {
    if (!this.ctx) return;
    const scale = [0, 2, 4, 7, 9],
      root = 587.33;
    for (let i = 0; i < 5; i++) {
      const n = step + i * 2,
        f = root * 2 ** ((scale[n % 5] + 12 * Math.floor(n / 5)) / 12 - 1);
      this.tone('sine', f, f, 0.85, 0.13, { at: i * 0.062, wet: 0.8 });
      this.tone('triangle', f * 2, f * 2, 0.35, 0.03, { at: i * 0.062, wet: 0.8 });
    }
  }
  /** An arrow in the canyon: a push of wind and one note, higher with each arrow caught in a row. */
  surge(n: number) {
    if (!this.ctx) return;
    const f = 196 * 2 ** ([0, 2, 4, 7, 9][n % 5] / 12 + Math.min(3, Math.floor(n / 5)) * 0.5);
    this.hiss('bandpass', 500, 3400, 0.4, 0.26, 0.9, 0.3);
    this.tone('sawtooth', f, f * 1.5, 0.3, 0.07, { wet: 0.3 });
    this.tone('triangle', f * 2, f * 3, 0.42, 0.12, { wet: 0.5 });
  }
  /** Past somebody: two quick notes up. */
  overtake() {
    if (!this.ctx) return;
    this.tone('triangle', 392, 392, 0.22, 0.13, { wet: 0.5 });
    this.tone('triangle', 587, 587, 0.4, 0.13, { at: 0.09, wet: 0.5 });
  }
  /** A raider thrown into a spin: its engine winds down round and round. */
  spinOut(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 6; i++) this.tone('sawtooth', 420 - i * 50, 190 - i * 22, 0.2, 0.13 * vol, { at: i * 0.17, wet, pan });
    this.hiss('lowpass', 2400, 200, 0.7, 0.5 * vol, 0.8, wet, pan);
  }
  /** Somebody asleep: a breath in that catches, and a long one out. */
  snore(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, wet } = this.place(x, z),
      vol = smooth(330, 70, len(x - this.ear.x, z - this.ear.z));
    if (vol < 0.02) return;
    for (let i = 0; i < 7; i++) this.tone('sawtooth', 74 + i * 4, 66 + i * 4, 0.12, 0.09 * vol, { at: i * 0.13, wet, pan });
    this.hiss('bandpass', 700, 1500, 1, 0.12 * vol, 2.2, wet, pan);
    this.tone('sine', 520, 330, 0.9, 0.05 * vol, { at: 1.5, attack: 0.2, wet, pan });
  }
  /** And woken with a start: a yelp, and more of them on the run. */
  startle(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('square', 420, 1250, 0.24, 0.09 * vol, { wet, pan });
    for (let i = 0; i < 7; i++) this.tone('triangle', 620 + (i % 2) * 210, 880 + (i % 2) * 190, 0.11, 0.13 * vol, { at: 0.5 + i * 0.27, wet, pan });
  }
  /** An engine that coughs, and coughs, and catches. */
  sputter(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 5; i++) {
      this.hiss('lowpass', 900, 160, 0.12, 0.4 * vol, 1, wet, pan, i * 0.16);
      this.tone('sawtooth', 130 + i * 22, 70, 0.13, 0.12 * vol, { at: i * 0.16, wet, pan });
    }
  }
  /** A raider leans off before it slams: a blade drawn over stone. */
  slamTell(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('bandpass', 900, 5200, 0.55, 0.4 * vol, 7, wet, pan);
    this.tone('square', 130, 520, 0.55, 0.07 * vol, { attack: 0.2, wet, pan });
  }
  /** A burr is let go: three hollow knocks. */
  burr(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    for (let i = 0; i < 3; i++) this.tone('sine', 300 - i * 60, 150 - i * 30, 0.12, 0.2 * vol, { at: i * 0.08, wet, pan });
  }
  /** And goes off: glass and a low thump. */
  burst(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.hiss('highpass', 5200, 1800, 0.4, 0.4 * vol, 1, wet, pan);
    this.tone('sine', 140, 44, 0.4, 0.4 * vol, { wet, pan });
  }
  /** A swarm comes out of the storm: many wings, rising. */
  swarm() {
    if (!this.ctx) return;
    for (const f of [172, 181, 193]) this.tone('sawtooth', f, f * 1.7, 0.9, 0.05, { attack: 0.35, wet: 0.5 });
    this.hiss('bandpass', 700, 2100, 0.9, 0.12, 3, 0.4);
  }
  /** Its wings, for as long as it is near. */
  wings(k: number) {
    if (this.ctx) this.tone('sawtooth', rand(165, 200), rand(165, 200), 0.17, 0.035 * k, { attack: 0.03 });
  }
  /** One of them folds its wings and comes for you. */
  dive(x: number, z: number) {
    if (!this.ctx) return;
    const { pan, vol, wet } = this.place(x, z);
    this.tone('square', 1500, 1900, 0.07, 0.07 * vol, { wet, pan });
    this.tone('sawtooth', 1250, 260, 0.75, 0.09 * vol, { at: 0.12, wet, pan });
  }
  whoosh(k: number) {
    if (this.ctx) {
      this.hiss('bandpass', 380, 2700, 0.45, 0.22 + 0.3 * k, 1.1, 0.3);
      this.tone('sawtooth', 90, 230 + 160 * k, 0.32, 0.1);
    }
  }
  /** What sounds while you are in the passage between two worlds, however long that takes. */
  private rift: (() => void) | null = null;
  /** The passage: air that opens up round you and goes on rising, over two low notes that beat against each other. */
  passage(on: boolean) {
    this.rift?.();
    this.rift = null;
    if (!on || !this.ctx) return;
    const c = this.live,
      t = this.now,
      air = c.createBufferSource(),
      band = c.createBiquadFilter(),
      low = [55, 55.7, 82.6].map(f => {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(f * 0.7, t);
        o.frequency.exponentialRampToValueAtTime(f, t + 0.7);
        return o;
      }),
      out = this.gain(0),
      hum = this.gain(0.34);
    air.buffer = this.noise;
    air.loop = true;
    band.type = 'bandpass';
    band.Q.value = 1.1;
    band.frequency.setValueAtTime(260, t);
    band.frequency.exponentialRampToValueAtTime(1500, t + 2.4);
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.3, t + 0.5);
    air.connect(band).connect(out);
    for (const o of low) o.connect(hum);
    hum.connect(out);
    out.connect(this.master);
    for (const o of [air, ...low]) o.start(t);
    this.rift = () => {
      out.gain.cancelScheduledValues(this.now);
      out.gain.setTargetAtTime(0, this.now, 0.07);
      for (const o of [air, ...low]) o.stop(this.now + 0.5);
      air.onended = () => [air, band, ...low, hum, out].forEach(n => n.disconnect());
    };
  }
  /** Out of it: the air closes behind you with one deep soft knock. */
  arrive() {
    if (!this.ctx) return;
    this.tone('sine', 120, 38, 0.9, 0.34, { attack: 0.01, wet: 0.5 });
    this.hiss('lowpass', 3200, 240, 1.1, 0.2, 0.5, 0.5);
  }
  /** Yours, or with what `place` gives, somebody else's, over there. */
  fanfare({ pan, vol } = { pan: 0, vol: 1 }) {
    if (this.ctx)
      [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => {
        const f = 293.66 * 2 ** (s / 12);
        this.tone('triangle', f, f, 2.4, 0.13 * vol, { at: i * 0.1, wet: 0.9, pan });
        this.tone('sine', f * 2, f * 2, 1.6, 0.05 * vol, { at: i * 0.1, wet: 0.9, pan });
      });
  }
  fall() {
    if (this.ctx)
      [7, 3, 0, -5].forEach((s, i) => {
        const f = 293.66 * 2 ** (s / 12);
        this.tone('triangle', f, f * 0.985, 1.1, 0.13, { at: i * 0.16, wet: 0.8 });
      });
  }
}
