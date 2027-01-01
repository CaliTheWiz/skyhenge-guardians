/* SKYHENGE GUARDIANS / tracks.ts
   The music, written down. Every area has a tune of its own, with its own time, scale and instruments.

   How a tune is written:
   - `chords`, for each section: 'Bm7:2 G D/F#'. A chord lasts one bar, or as many as follow the colon.
   - `form` is the order the sections are played in, and then it starts again.
   - `parts[].say` is what a part plays in each section, or in all of them ('*'). It is repeated until the section is full. A `|` is only there to
     help the eye. Notes: 'F#4:3' is three steps long, 'r' is a rest, and a `!` at the end plays it hard. In place of a note:
       *        the whole chord
       0 1 2    a note of the chord, counted up from `low`
       b f o    its bass note, the fifth over that, and the bass note an octave up
     Drums have one letter for each step: X hard, x, o soft, '.' nothing. */
import type { InstrumentId } from './instruments';

export interface Part {
  by: InstrumentId;
  vol: number;
  say: Partial<Record<string, string>>;
  /** The lowest note its chords may use. */
  low?: string;
  /** It comes in once `heat` is here, and leaves again at `upto`. */
  at?: number;
  upto?: number;
  /** -1 is left, 1 is right. `wide` is a crowd on both sides. */
  pan?: number;
  wide?: boolean;
  /** How much of it goes to the canyon's echo, and to one in time with the tune. */
  wet?: number;
  echo?: number;
  /** Takes the edge off, in Hz. */
  dull?: number;
  /** A plucked or struck note is stopped after this share of its length, and doesn't ring on. */
  short?: number;
  /** A drum the rest makes way for, this much. */
  pump?: number;
}
export interface Track {
  bpm: number;
  /** Steps in a beat, and in a bar. */
  beat: number;
  bar: number;
  vol: number;
  form: string;
  chords: Record<string, string>;
  /** Steps between echoes. */
  echo?: number;
  /** Cuts in, and doesn't wait for the tune before it to fade. For bosses. */
  sharp?: boolean;
  parts: Part[];
}
const track = (t: Track) => t;

/* Skyhenge's own tune. It is in everything that belongs to the guardians: low on the menu, as a waltz at home, in full over
   the islands, and in the minor when the Titan has the sky. */
const THEME = 'A4:4 D5:8 E5:4 | F#5:12 E5:4 | D5:6 C#5:2 B4:8 | D5:16 | B4:4 D5:8 E5:4 | F#5:6 G5:2 F#5:4 D5:4 | E5:12 C#5:4 | E5:16',
  ANSWER = 'F#5:4 B5:8 A5:4 | F#5:12 E5:4 | D5:4 G5:8 F#5:4 | E5:12 D5:4 | F#5:6 E5:2 D5:4 A4:4 | B4:4 D5:12 | E5:16 | C#5:8 E5:8';

export const TRACKS = {
  /** The menus: the last guardian wakes. One horn, alone over something very large; a heart that starts to beat; and then it gets up. Its four rising notes are in the minor
      until the drums fall in, and there they are the theme. It plays at a standstill, so nothing in it waits for `heat`. */
  title: track({
    bpm: 92, beat: 4, bar: 16, vol: 0.55, echo: 3, sharp: true, form: 'IJABCD',
    chords: { I: 'Bm:4', J: 'Bm G Em F#', A: 'Bm G A F#', B: 'D D:0.5 A:0.5 Bm G D G Em F#', C: 'Bm G D A Bm G Em F#', D: 'Bm Em G F#' },
    parts: [
      { by: 'horn', vol: 0.31, wet: 0.6, pan: 0.05, say: {
        I: 'F#3:4 B3:8 C#4:4 | D4:14 r:2 | F#3:4 B3:4 D4:4 G4:4 | F#4:14 r:2',
        J: 'B3:4 D4:4 F#4:6 E4:2 | D4:10 C#4:2 B3:4 | E4:4 G4:4 B4:6 A4:2 | A#4:12 F#4:4',
        D: 'B3:16 | r:4 E4:4 G4:4 F#4:4 | D4:12 B3:4 | C#4:14 r:2' } },
      { by: 'brass', vol: 0.47, wet: 0.35, pan: 0.05, say: {
        A: 'F#3:4 B3:8 C#4:4 | D4:10 C#4:2 B3:4 | C#4:4 E4:8 F#4:2 G4:2 | F#4:12! r:4',
        B: 'A3:4! D4:8! E4:4 | F#4:6! G4:2 E4:8 | D4:6! C#4:2 B3:4 D4:4 | B3:12 D4:4 | A3:4! D4:6! E4:2 F#4:4 | G4:10! F#4:2 E4:4 | G4:6! F#4:2 E4:4 B3:4 | C#4:8! A#3:8!',
        C: 'F#4:4! B4:8! A4:4 | G4:6! F#4:2 D4:8 | F#4:4! A4:8! G4:4 | E4:12 C#4:4 | F#4:4! B4:8! C#5:4 | D5:6! C#5:2 B4:8 | G4:4! B4:4 E5:6! D5:2 | C#5:8! A#4:8!' } },
      { by: 'strings', vol: 0.3, wide: true, wet: 0.45, say: {
        A: 'F#4:4 B4:8 C#5:4 | D5:10 C#5:2 B4:4 | C#5:4 E5:8 F#5:2 G5:2 | F#5:12! r:4',
        B: 'A4:4 D5:8 E5:4 | F#5:6 G5:2 E5:8 | D5:6 C#5:2 B4:4 D5:4 | B4:12 D5:4 | A4:4 D5:6 E5:2 F#5:4 | G5:10 F#5:2 E5:4 | G5:6 F#5:2 E5:4 B4:4 | C#5:8 A#4:8' } },
      { by: 'drone', vol: 0.34, low: 'B1', wide: true, wet: 0.5, say: { I: 'b:64', J: 'b:16', D: 'b:16' } },
      { by: 'gong', vol: 0.5, wet: 0.8, pan: -0.2, say: { I: 'B2:32 r:32', B: 'D3:64 r:64' } },
      { by: 'hum', vol: 0.15, low: 'D3', wide: true, wet: 0.6, say: { I: '*:64', J: '*:16', D: '*:16' } },
      { by: 'choir', vol: 0.17, low: 'D4', wide: true, wet: 0.5, say: { B: '*:16', C: '*:16' } },
      { by: 'bows', vol: 0.25, low: 'D3', wet: 0.2, pan: 0.2, say: {
        J: 'b r b r b r b r b r b r b r b r', A: 'b! b b b b! b b b b! b b b b! b f f | b! b b b b! b b b b! b b b b! b f f | b! b b b b! b b b b! b b b b! b f f | b! b b b b! b b b o! o o o r:4',
        B: 'b! r b b b! r b b b! r b b f! f b b', C: 'b! b b b! b b b! b b b b! b b b! f f' } },
      { by: 'power', vol: 0.27, low: 'E2', wet: 0.12, pan: -0.2, say: { B: 'b:8! b:6! b:2!', C: 'b:3! b:3! b:4! b:3! b:3!', D: 'b:16! | r:48' } },
      { by: 'bass', vol: 0.28, low: 'E1', wet: 0.05, say: { J: 'b:16', A: 'b:2 b:2 b:2 b:2 b:2 b:2 b:2 b:2 | b:2 b:2 b:2 b:2 b:2 b:2 b:2 b:2 | b:2 b:2 b:2 b:2 b:2 b:2 b:2 b:2 | b:2 b:2 b:2 b:2 b:4 r:4', B: 'b:8! b:6 b:2', C: 'b:3! b:3! b:4! b:3! b:3!', D: 'b:16' } },
      { by: 'taiko', vol: 1, wet: 0.45, pump: 0.15, say: {
        I: 'X............... | ................ | X............... | ................', J: 'x..o............ | x..o............ | x..o....x..o.... | x..o....x..o....',
        A: 'X..x....X..x.... | X..x....X..x.... | X..xX..xX..xX..x | X.x.X.x.XXXX....', B: 'X.....X.....x.x. | X.....X...x.x.xx', C: 'X..X..X...X..X.. | X..X..X...X.xxXX', D: 'X............... | ................ | x..o............ | x..o............' } },
      { by: 'snare', vol: 0.75, wet: 0.4, say: { A: '................ | ................ | ....o.......o... | o.o.o.o.xxxX....', B: '........X....... | ........X.....o.', C: '........X....... | ........X...x.xx' } },
      { by: 'tom', vol: 0.65, wet: 0.3, pan: 0.3, say: { A: '......x.......x. | ......x.......x. | ..x...x...x...x. | ..x...x...xx....', B: '................ | ............xxXX', C: '..x..x..x..x..x.' } },
      { by: 'crash', vol: 0.55, wet: 0.5, pan: 0.25, say: { B: 'X............... | ................ | ................ | ................', C: 'X............... | ................ | ................ | ................', D: 'X............... | ................ | ................ | ................' } },
    ],
  }),
  /** Home, once Skyhenge is won back: the same tune, as a slow waltz. */
  home: track({
    bpm: 104, beat: 2, bar: 6, vol: 0.58, echo: 3, form: 'CABAD',
    chords: {
      C: 'D Dmaj7 G/D D | D Dmaj7 G/D A',
      A: 'D D Bm Bm | G G A A | D D Bm Bm | G D/F# A7 D',
      B: 'G A F#m Bm | G A D D | Em F#m G D/F# | Em G A A',
      D: 'Bm F#m G D | Bm F#m G A',
    },
    parts: [
      { by: 'harp', vol: 0.21, low: 'F#3', wet: 0.45, echo: 0.14, pan: -0.25, say: { '*': '0 2 3 4 3 2', D: '0 1 2 3 2 1' } },
      { by: 'bass', vol: 0.45, low: 'D2', wet: 0.15, say: { '*': 'b:6' } },
      { by: 'strings', vol: 0.2, low: 'D3', wide: true, wet: 0.4, dull: 1700, say: { '*': '*:6' } },
      { by: 'flute', vol: 0.26, wet: 0.5, echo: 0.16, pan: 0.15, say: {
        A: 'A4:2 D5:3 E5 | F#5:4 E5:2 | D5:3 C#5 B4:2 | D5:6 | B4:2 D5:3 E5 | F#5:2 G5:2 F#5:2 | E5:6 | r:6 | A4:2 D5:3 E5 | F#5:4 A5:2 | B5:3 A5 F#5:2 | D5:6 | G5:2 F#5:2 E5:2 | F#5:2 E5:2 D5:2 | E5:3 C#5:3 | D5:6' } },
      { by: 'viol', vol: 0.29, wet: 0.45, pan: -0.1, say: {
        B: 'G4:2 B4:2 D5:2 | C#5:4 A4:2 | C#5:3 B4 A4:2 | B4:6 | D5:2 B4:2 G4:2 | E5:3 D5 C#5:2 | D5:6 | r:6 | E4:2 G4:2 B4:2 | A4:4 C#5:2 | D5:3 C#5 B4:2 | A4:6 | G4:2 B4:2 E5:2 | D5:4 B4:2 | A4:6 | C#5:6' } },
      { by: 'bell', vol: 0.35, wet: 0.7, echo: 0.3, pan: 0.35, say: {
        C: 'F#5:6 | A5:6 | G5:3 D5:3 | r:6 | F#5:6 | C#5:6 | B4:3 D5:3 | r:6',
        D: 'D5:6 | C#5:6 | B4:3 D5:3 | A4:6 | F#5:3 D5:3 | C#5:6 | B4:3 G4:3 | E5:6' } },
      { by: 'hum', vol: 0.14, low: 'A3', wide: true, wet: 0.6, say: { B: '*:6', D: '*:6' } },
      { by: 'frame', vol: 1.2, wet: 0.3, at: 0.2, say: { A: 'x...o.', B: 'x..o..' } },
      { by: 'jingle', vol: 0.21, wet: 0.3, pan: 0.4, at: 0.34, say: { A: '..x.x.', B: '..x.x.' } },
    ],
  }),
  /** The way out of the volcano, from the moment the ship wakes, and the canyon over the lava that it leads to: a mountain that is coming down. A heart beats under it, and a low
      string never stops. Out in the open the drums and running notes join in, for good. */
  tunnel: track({
    bpm: 104, beat: 4, bar: 16, vol: 0.84, echo: 3, form: 'IABAC',
    chords: { I: 'Bm:4', A: 'Bm:4 G:2 C:2', B: 'Em:2 Bm:2 C:2 F#m:2', C: 'G:2 D:2 Em:2 F#m:2' },
    parts: [
      { by: 'drone', vol: 0.28, low: 'B1', wide: true, wet: 0.4, say: { '*': 'b:32' } },
      { by: 'bows', vol: 0.32, low: 'D3', wet: 0.3, pan: -0.25, say: { '*': 'b! r b b r b b r b! r b b r b f f', I: 'b! r b b r b b r b r b b r b b r | b! r b b r b b r b r b b r b b r | b! r b b r b b r b! r b b r b b r | b! r b b f b b f o! r b b f b f f' } },
      { by: 'hum', vol: 0.12, low: 'F#3', wide: true, wet: 0.8, say: { B: '*:32', C: '*:32' } },
      { by: 'stone', vol: 0.74, wet: 0.5, echo: 0.35, pan: 0.2, say: {
        A: 'F#4:3 B4:3 D5:2 r:8 | r:4 C#5:3 B4:3 F#4:6 | F#4:3 B4:3 E5:2 D5:2 r:6 | r:16 | D4:3 G4:3 B4:2 r:8 | r:4 A4:3 G4:3 D4:6 | E4:3 G4:3 C5:2 B4:2 r:6 | r:16',
        B: 'E4:3 G4:3 B4:4 G4:3 E4:3 | r:16 | D4:3 F#4:3 B4:4 F#4:3 D4:3 | r:16 | E4:3 G4:3 C5:4 E5:6 | r:16 | C#4:3 F#4:3 A4:4 C#5:6 | r:16',
        C: '0:3 1:3 2:2 3:3 2:3 1:2' }, low: 'D4' },
      { by: 'bell', vol: 0.3, wet: 1, echo: 0.7, pan: -0.5, say: { B: 'r:22 F#5:9 r:49 B4:7 r:41' } },
      { by: 'horn', vol: 0.44, wet: 0.7, dull: 1500, say: {
        A: 'r:64 | r:8 D4:4 E4:4 | D4:12 B3:4 | r:8 E4:4 G4:4 | C4:16',
        C: 'r:4 D4:8 E4:4 | F#4:16 | r:4 D4:8 E4:4 | A4:16 | r:4 B4:8 A4:4 | G4:12 E4:4 | F#4:28 r:4' } },
      { by: 'taiko', vol: 1.1, wet: 0.4, say: { '*': 'X..x........x... | X..x......o.x.x.', I: 'X..x........x... | X..x........x... | X..x....X..x.... | X..x..X.x.x.xxXX' } },
      { by: 'frame', vol: 1.1, wet: 0.35, say: { '*': '......x...x..... | ......x...o.o.x.', I: '................' } },
      { by: 'bass', vol: 0.31, low: 'B1', wet: 0.15, say: { '*': 'b:6 b:4 f:4 b:2', I: 'r:64' } },
      { by: 'shaker', vol: 0.19, wet: 0.2, pan: -0.3, at: 0.2, say: { '*': 'o.x.o.x.o.x.o.xo' } },
      { by: 'tom', vol: 0.57, wet: 0.3, pan: 0.3, at: 0.34, say: { '*': '..x..x....x..x.x' } },
      // from here on it is what the canyon adds
      { by: 'koto', vol: 0.12, low: 'D4', wet: 0.4, echo: 0.2, pan: 0.35, at: 0.5, say: { '*': '0 1 2 3 2 1 3 2 4 3 2 1 2 3 1 2' } },
      { by: 'strings', vol: 0.13, low: 'B3', wide: true, wet: 0.4, at: 0.5, say: { '*': '*:32' } },
      { by: 'kick', vol: 0.79, wet: 0, pump: 0.35, at: 0.5, say: { '*': 'X...x...X...x...' } },
      { by: 'snare', vol: 0.22, wet: 0.3, at: 0.5, say: { '*': '....X.......X... | ....X.......X..x' } },
      { by: 'choir', vol: 0.072, low: 'D4', wide: true, wet: 0.6, at: 0.72, say: { B: '*:32', C: '*:32' } },
      { by: 'hat', vol: 0.11, wet: 0.1, pan: -0.35, at: 0.76, say: { '*': 'xoxoxoxoxoxoxoxo' } },
    ],
  }),
  /** The tunnels under home, which nobody is in a hurry to leave: the way out of the volcano again, at rest. */
  warren: track({
    bpm: 84, beat: 4, bar: 16, vol: 0.73, echo: 3, form: 'ABAC',
    chords: { A: 'Bm:4 G:2 Em:2', B: 'Em:2 Bm:2 G:2 F#m:2', C: 'G:2 D:2 Em:2 F#m:2' },
    parts: [
      { by: 'drone', vol: 0.29, low: 'B1', wide: true, wet: 0.4, say: { '*': 'b:32' } },
      { by: 'hum', vol: 0.12, low: 'F#3', wide: true, wet: 0.8, say: { B: '*:32', C: '*:32' } },
      { by: 'stone', vol: 0.76, wet: 0.6, echo: 0.4, pan: 0.2, say: {
        A: 'F#4:3 B4:3 D5:2 r:8 | r:4 C#5:3 B4:3 F#4:6 | F#4:3 B4:3 E5:2 D5:2 r:6 | r:16 | D4:3 G4:3 B4:2 r:8 | r:4 A4:3 G4:3 D4:6 | E4:3 G4:3 B4:2 r:8 | r:16',
        B: 'E4:3 G4:3 B4:4 G4:3 E4:3 | r:16 | D4:3 F#4:3 B4:4 F#4:3 D4:3 | r:16 | D4:3 G4:3 B4:4 D5:6 | r:16 | C#4:3 F#4:3 A4:4 C#5:6 | r:16',
        C: '0:3 1:3 2:2 3:3 2:3 1:2' }, low: 'D4' },
      { by: 'bell', vol: 0.23, wet: 1, echo: 0.7, pan: -0.5, say: { '*': 'r:22 F#5:9 r:49 B5:7 r:41' } },
      { by: 'horn', vol: 0.43, wet: 0.8, dull: 1300, say: { C: 'r:4 D4:8 E4:4 | F#4:16 | r:4 D4:8 E4:4 | A4:16 | r:4 B4:8 A4:4 | G4:12 E4:4 | F#4:28 r:4' } },
      { by: 'taiko', vol: 2.4, wet: 0.5, say: { '*': 'x..o............ | ................' } },
      { by: 'frame', vol: 1.1, wet: 0.4, at: 0.18, say: { '*': 'x.....x...x..... | x.....x...o.o...' } },
      { by: 'bass', vol: 0.32, low: 'B1', wet: 0.15, at: 0.24, say: { '*': 'b:6 b:4 f:4 b:2' } },
      { by: 'shaker', vol: 0.22, wet: 0.2, pan: -0.3, at: 0.34, say: { '*': 'o.x.o.x.o.x.o.xo' } },
    ],
  }),
  /** The Sky Dragon in its chains: big drums rolling in threes, and a lament over them, because it is a prisoner. */
  dragon: track({
    bpm: 138, beat: 3, bar: 12, vol: 0.99, echo: 3, sharp: true, form: 'IABAC',
    chords: { I: 'Dm:4', A: 'Dm:2 Eb:2 Dm:2 C Bb', B: 'Gm:2 Dm:2 Bb:2 A:2', C: 'Dm:2 Bb:2 Gm:2 A:2' },
    parts: [
      { by: 'bows', vol: 0.33, low: 'D3', wet: 0.25, pan: -0.25, say: { '*': 'b! b b f! b b o! b b f! b f' } },
      { by: 'bows', vol: 0.27, low: 'D4', wet: 0.25, pan: 0.35, at: 0.8, say: { '*': '0:3 1:3 2:3 1:3' } },
      { by: 'drone', vol: 0.39, low: 'G1', wide: true, wet: 0.2, say: { '*': 'b:12' } },
      { by: 'choir', vol: 0.28, wide: true, wet: 0.5, say: {
        A: 'A4:6 D5:6 | F5:9 E5:3 | Eb5:6 D5:3 Bb4:3 | G4:12 | A4:6 D5:6 | F5:6 G5:6 | E5:9 D5:3 | D5:12',
        B: 'Bb4:6 D5:6 | G5:9 F5:3 | F5:6 E5:3 D5:3 | A4:12 | D5:6 F5:6 | Bb5:9 A5:3 | A5:6 G5:3 E5:3 | C#5:12' } },
      { by: 'horn', vol: 0.45, wet: 0.45, say: {
        B: 'G3:12 | Bb3:6 D4:6 | A3:12 | D4:12 | D4:12 | F4:12 | E4:12 | E4:6 C#4:6',
        C: 'D4:9 E4:3 | F4:6 E4:3 D4:3 | F4:9 E4:3 | D4:12 | Bb3:9 C4:3 | D4:6 Bb3:3 G3:3 | A3:12 | C#4:6 E4:6' } },
      { by: 'taiko', vol: 0.65, wet: 0.3, pump: 0.25, say: { '*': 'X..x..X.x.x. | X..x..X..xxx', I: 'X.....x..... | X.....x..x.. | X..x..X..x.. | X.xx.xX.xXXX' } },
      { by: 'tom', vol: 0.51, wet: 0.3, pan: 0.3, say: { '*': '..x.x...x.xo', I: '............' } },
      { by: 'shaker', vol: 0.17, wet: 0.1, pan: -0.35, at: 0.8, say: { '*': 'xooxooxooxoo' } },
      { by: 'clap', vol: 0.25, wet: 0.5, at: 0.86, say: { '*': '......X.....' } },
      { by: 'gong', vol: 0.56, wet: 0.6, say: { I: 'D3:48', '*': 'D3:96' } },
    ],
  }),
  /** Over the clouds, among the islands: the theme in full, with nothing in the way. In D, as the chimes of the speed rings are. */
  islands: track({
    bpm: 132, beat: 4, bar: 16, vol: 0.82, echo: 3, form: 'CABDAB',
    chords: { C: 'D:2 E:2 G:2 A:2', A: 'D:2 Bm:2 G:2 A:2', B: 'Bm:2 G:2 D/F# G A:2', D: 'G:2 A:2 F#m:2 Bm:2' },
    parts: [
      { by: 'strings', vol: 0.15, low: 'D3', wide: true, wet: 0.4, say: { '*': '*:16' } },
      { by: 'harp', vol: 0.11, low: 'A3', wet: 0.4, echo: 0.2, pan: 0.3, say: { '*': '0 1 2 3 4 3 2 1 0 1 2 3 4 5 4 3' } },
      { by: 'bass', vol: 0.23, low: 'G1', wet: 0.08, say: { '*': 'b:6 b:2 f:4 b:4' } },
      { by: 'flute', vol: 0.21, wet: 0.5, echo: 0.2, pan: 0.15, say: { C: 'F#5:12 A5:4 | F#5:16 | G#5:12 E5:4 | B4:16 | B4:4 D5:4 G5:8 | F#5:4 E5:4 D5:8 | E5:28 r:4', D: 'D5:4 B4:4 G4:8 | r:16 | E5:4 C#5:4 A4:8 | r:16 | C#5:4 A4:4 F#4:8 | r:16 | D5:4 C#5:4 B4:8 | r:16' } },
      { by: 'horn', vol: 0.26, wet: 0.45, pan: -0.15, say: { A: THEME, B: ANSWER } },
      { by: 'viol', vol: 0.13, wet: 0.4, pan: 0.2, at: 0.45, say: { A: THEME, B: ANSWER } },
      { by: 'choir', vol: 0.075, low: 'D4', wide: true, wet: 0.6, at: 0.4, say: { B: '*:16', D: '*:16' } },
      { by: 'kick', vol: 0.73, wet: 0, pump: 0.3, at: 0.18, say: { '*': 'X.......x.x.....' } },
      { by: 'tom', vol: 0.55, wet: 0.35, pan: -0.25, at: 0.28, say: { '*': '....x..x....x.x.' } },
      { by: 'snare', vol: 0.2, wet: 0.3, at: 0.46, say: { '*': '....X..o.o..X..o' } },
      { by: 'jingle', vol: 0.14, wet: 0.2, pan: 0.4, at: 0.36, say: { '*': 'x.o.x.o.x.o.x.oo' } },
      { by: 'bows', vol: 0.25, low: 'D4', wet: 0.3, pan: -0.35, at: 0.55, say: { '*': '0 0 1 0 2 0 1 0 0 0 1 0 2 1 2 1' } },
    ],
  }),
  /** The Void Titan under the eclipse: the theme turned to the minor, on an organ, over drums at half the pace. */
  titan: track({
    bpm: 140, beat: 4, bar: 16, vol: 1.2, echo: 3, sharp: true, form: 'IABACB',
    chords: { I: 'Dm:4', A: 'Dm:2 Bb:2 Gm:2 A:2', B: 'Eb:2 Dm:2 Eb:2 A:2', C: 'Bb:2 C:2 Dm:2 A:2' },
    parts: [
      { by: 'synth', vol: 0.64, low: 'G1', wet: 0.1, say: { '*': 'b! b b b b! b b b b! b b b b! b o b' } },
      { by: 'organ', vol: 0.15, low: 'D3', wide: true, wet: 0.5, say: { '*': '*:32', I: 'r:64' } },
      { by: 'horn', vol: 0.41, wet: 0.4, say: {
        A: 'A3:4 D4:8 E4:4 | F4:12 E4:4 | D4:6 C4:2 Bb3:8 | D4:16 | Bb3:4 D4:8 E4:4 | G4:6 A4:2 G4:4 D4:4 | E4:12 C#4:4 | E4:16',
        C: 'D4:4 F4:8 G4:4 | Bb4:12 A4:4 | G4:4 E4:8 D4:4 | C4:16 | A3:4 D4:8 E4:4 | F4:8 A4:8 | A4:12 G4:4 | E4:8 C#4:8' } },
      { by: 'choir', vol: 0.16, wide: true, wet: 0.6, say: { B: 'Bb4:16 | G4:16 | A4:16 | F4:16 | Bb4:16 | Eb5:16 | E5:16 | C#5:16', C: 'F4:32 | G4:32 | A4:32 | C#5:16 E5:16' } },
      { by: 'taiko', vol: 0.69, wet: 0.35, pump: 0.35, say: { '*': 'X..x......x.x... | X..x......x.xxxx', I: 'X............... | X............... | X.......X....... | X...X...X.X.XXXX' } },
      { by: 'clap', vol: 0.25, wet: 0.6, say: { '*': '........X.......', I: '................' } },
      { by: 'snare', vol: 0.28, wet: 0.4, say: { '*': '........X.......', I: '................' } },
      { by: 'hat', vol: 0.11, wet: 0.1, pan: 0.35, at: 0.8, say: { '*': 'x.x.x.x.x.x.x.xo' } },
      { by: 'bows', vol: 0.22, low: 'D4', wet: 0.3, pan: -0.3, at: 0.84, say: { '*': '0 1 2 1 0 1 2 1 0 1 2 1 3 2 1 2' } },
      { by: 'gong', vol: 0.57, wet: 0.6, say: { '*': 'D3:128', I: 'D3:64' } },
    ],
  }),
  /** The open desert before the race, and the crystals after it: a lute that takes its time, a reed that answers, and a drone. The drums come in when there is
      something to fight. */
  desert: track({
    bpm: 84, beat: 4, bar: 16, vol: 0.77, echo: 6, form: 'ABAC',
    chords: { A: 'D5:8', B: 'D5:2 Gm:2 Cm:2 D5:2', C: 'Gm:2 D5:2 Eb Cm D5:2' },
    parts: [
      { by: 'drone', vol: 0.37, low: 'A2', wide: true, wet: 0.3, say: { '*': 'D3:32' } },
      { by: 'drone', vol: 0.14, low: 'G3', wet: 0.3, say: { '*': '*:16' } },
      { by: 'oud', vol: 0.41, wet: 0.35, echo: 0.2, pan: -0.15, say: {
        A: 'D4:2 Eb4 F#4 G4:4 F#4:2 Eb4:2 D4:4 | r:16 | A4:2 Bb4 A4 G4:2 F#4:2 G4:4 Eb4:4 | D4:8 r:8 | D4 D4 A4:2 A4 Bb4 A4 G4 F#4:4 G4:4 | A4:8 r:8 | G4 F#4 Eb4:2 F#4 Eb4 D4:2 C4:4 Eb4:4 | D4:8 r:8',
        B: 'D3:4 A3:4 D4:8 | r:16 | G3:4 D4:4 G4:8 | r:16 | C4:4 G3:4 Eb4:8 | r:16 | D3:4 A3:4 D4:2 Eb4:2 D4:4 | r:16',
        C: 'G4:2 A4 Bb4 A4:2 G4:2 F#4:4 G4:4 | D4:8 r:8 | F#4:2 G4 A4 G4:2 F#4:2 Eb4:4 F#4:4 | D4:8 r:8 | G4:2 F#4 Eb4 G4:4 Bb4:8 | G4:2 F#4 Eb4 C4:4 Eb4:8 | D4:16 | r:16' } },
      { by: 'reed', vol: 0.26, wet: 0.7, echo: 0.2, pan: 0.2, say: {
        A: 'r:112 r:8 A4:8',
        B: 'A4:8 Bb4:2 A4:2 G4:4 | F#4:4 G4:4 A4:8 | D5:6 C5:2 Bb4:4 A4:4 | G4:12 A4:4 | G4:6 F#4:2 Eb4:8 | G4:4 F#4:4 Eb4:4 C4:4 | D4:24 r:8' } },
      { by: 'frame', vol: 0.86, wet: 0.35, at: 0.2, say: { '*': 'X.....o.x...o... | X...o...x...o.o.' } },
      { by: 'jingle', vol: 0.27, wet: 0.3, pan: 0.4, at: 0.3, say: { '*': '....x...o...x.o.' } },
      { by: 'doum', vol: 0.92, wet: 0.2, at: 0.42, say: { '*': 'X.......X..x....' } },
      { by: 'tek', vol: 0.39, wet: 0.25, pan: 0.25, at: 0.42, say: { '*': '...x..x.....x.oo' } },
      { by: 'bass', vol: 0.26, low: 'C2', wet: 0.1, at: 0.42, say: { '*': 'b:3 b:3 f:2 b:3 b:3 f:2' } },
    ],
  }),
  /** The desert race. */
  race: track({
    bpm: 148, beat: 4, bar: 16, vol: 0.99, echo: 3, sharp: true, form: 'ABAC',
    chords: { A: 'D:3 Cm D:3 Eb', B: 'Gm:2 D:2 Cm Eb D:2', C: 'D:2 Eb:2 Cm:2 D:2' },
    parts: [
      { by: 'doum', vol: 0.63, wet: 0.12, pump: 0.3, say: { '*': 'X.......X..x.... | X.....x.X..x..x.' } },
      { by: 'tek', vol: 0.19, wet: 0.2, pan: 0.25, say: { '*': '..X...x.....X.o. | ..X...x...o.X.oo' } },
      { by: 'ka', vol: 0.16, wet: 0.2, pan: -0.3, at: 0.6, say: { '*': 'oo.oxo.oooo.x.x.' } },
      { by: 'clap', vol: 0.18, wet: 0.3, at: 0.62, say: { '*': '....X.......X...' } },
      { by: 'jingle', vol: 0.14, wet: 0.15, pan: 0.4, say: { '*': 'x.o.x.o.x.o.x.o.' } },
      { by: 'bass', vol: 0.19, low: 'G1', wet: 0.05, short: 0.9, say: { '*': 'b:2 r b b:2 f:2 b:2 r b o:2 f:2' } },
      { by: 'oud', vol: 0.19, wet: 0.25, echo: 0.12, pan: -0.2, say: {
        A: 'D4 D4 Eb4 F#4 G4:2 F#4 Eb4 D4:2 C4 D4 Eb4:2 D4:2 | A4 A4 G4 F#4 G4:2 F#4 Eb4 F#4:2 Eb4 F#4 D4:4 | D4 D4 Eb4 F#4 G4:2 A4 Bb4 A4:2 G4 F#4 G4:2 F#4:2 | Eb4 G4 Eb4 C4 G4 Eb4 C4 Eb4 G4:2 F#4 Eb4 C4:4',
        B: '0 1 2 1 3 2 1 2 0 1 2 1 3 2 1 0', C: 'D4 Eb4 D4 C4 D4:4 D4 Eb4 F#4 G4 F#4:4 | A4 G4 F#4 Eb4 F#4:4 D4 Eb4 D4 C4 D4:4 | G4 Bb4 G4 Eb4 G4:4 Eb4 F#4 G4 Bb4 G4:4 | Bb4 G4 F#4 Eb4 G4:4 Eb4 D4 C4 D4 Eb4:4 | C4 Eb4 G4 Eb4 C4:4 G4 F#4 Eb4 D4 C4:4 | Eb4 F#4 G4 F#4 Eb4:4 C4 D4 Eb4 F#4 G4:4 | A4 Bb4 A4 G4 F#4:4 G4 A4 G4 F#4 Eb4:4 | D4 D4 r D4 D4 r D4 D4 D4:4 r:4' }, low: 'D4' },
      { by: 'viol', vol: 0.3, wet: 0.35, pan: 0.15, say: {
        B: 'D5:6 Eb5:2 D5:4 C5:4 | Bb4:12 A4:4 | A4:6 Bb4:2 A4:4 G4:4 | F#4:12 A4:4 | G4:6 F#4:2 Eb4:4 G4:4 | Bb4:6 A4:2 G4:8 | F#4:4 G4:4 A4:8 | D5:16' } },
      { by: 'reed', vol: 0.25, wet: 0.4, pan: 0.15, at: 0.55, say: {
        A: 'r:64 | A4:12 G4:4 | F#4:8 G4:8 | A4:16 | Bb4:8 G4:8',
        C: 'F#4:16 | A4:16 | G4:12 F#4:4 | Eb4:16 | G4:8 Eb4:8 | C4:8 Eb4:8 | D4:32' } },
      { by: 'strings', vol: 0.13, low: 'G3', wide: true, wet: 0.35, at: 0.58, say: { '*': '*:16' } },
      { by: 'bows', vol: 0.4, low: 'D3', wet: 0.2, pan: -0.35, at: 0.7, say: { '*': 'b r b b r b b r b r b b r b f f' } },
    ],
  }),
  /** The Void Scorpion, chased and fought: seven beats to a bar, so that it never lies down, and a tail that rattles. */
  scorpion: track({
    bpm: 152, beat: 4, bar: 14, vol: 1.1, echo: 3, sharp: true, form: 'IABAC',
    chords: { I: 'D5:4', A: 'D5:2 Eb D5 | D5:2 Cm D5', B: 'Gm:2 D5:2 | Eb:2 Cm D5', C: 'Cm:2 Eb:2 | Gm:2 D5:2' },
    parts: [
      { by: 'bows', vol: 0.42, wet: 0.2, pan: -0.2, low: 'D3', say: {
        I: 'D3:2! D3 D3 Eb3:2 D3:2! F#3:2 Eb3:2! C3:2', A: 'D3:2! D3 D3 Eb3:2 D3:2! F#3:2 Eb3:2! C3:2 | D3:2! D3 D3 Eb3:2 G3:2! F#3:2 Eb3:2! F#3:2 | Eb3:2! Eb3 Eb3 G3:2 Bb3:2! G3:2 F#3:2! Eb3:2 | D3:2! D3 D3 Eb3:2 D3:2! C3:2 D3:2! D3:2',
        B: 'b:2! b b f:2 o:2! f:2 b:2! f:2', C: 'b! b b f b b o:2! f b b:2! f:2' } },
      { by: 'bass', vol: 0.24, low: 'C2', wet: 0.05, short: 0.9, say: { '*': 'b:6 b:4 b:4' } },
      { by: 'oud', vol: 0.31, wet: 0.3, echo: 0.15, pan: 0.25, say: {
        A: 'r:28 | r:6 G4 F#4 Eb4 F#4 G4:4 | D4:14 | r:28 | r:6 Eb4 D4 C4 D4 Eb4:4 | D4:14',
        C: 'G4 F#4 Eb4 F#4 G4:2 Eb4:4 C4:4 | r:14 | Bb4 A4 G4 A4 Bb4:2 G4:4 Eb4:4 | r:14 | D5 C5 Bb4 C5 D5:2 Bb4:4 G4:4 | r:14 | A4 G4 F#4 G4 A4:2 F#4:4 Eb4:4 | D4:14' } },
      { by: 'viol', vol: 0.33, wet: 0.4, pan: 0.1, say: { B: 'G4:6 Bb4:4 A4:4 | G4:6 A4:4 Bb4:4 | A4:14 | F#4:6 Eb4:4 D4:4 | G4:6 Bb4:4 Eb5:4 | D5:6 C5:4 Bb4:4 | G4:6 F#4:4 Eb4:4 | D4:14' } },
      { by: 'choir', vol: 0.086, low: 'D4', wide: true, wet: 0.6, at: 0.8, say: { B: '*:14', C: '*:14' } },
      { by: 'taiko', vol: 0.56, wet: 0.25, pump: 0.25, say: { '*': 'X.....X...X... | X..x..X...X.x.', I: 'X............. | X.....x...x... | X.....X...X... | X.x.x.X.x.XxXx' } },
      { by: 'tek', vol: 0.25, wet: 0.2, pan: 0.3, say: { '*': '..x.x...x...xo', I: '..............' } },
      { by: 'ka', vol: 0.13, wet: 0.2, pan: -0.3, at: 0.84, say: { '*': 'ooxooxoxooxoox' } },
      { by: 'rattle', vol: 0.41, wet: 0.25, pan: 0.45, say: { '*': '..........x.x. | ..............' } },
      { by: 'clap', vol: 0.17, wet: 0.4, say: { B: '......X...X...', C: '......X...X...' } },
      { by: 'gong', vol: 0.59, wet: 0.5, say: { I: 'D3:56' } },
    ],
  }),
  /** Starhenge, and the hunt for the whale round its worlds. Ten steps to a bar, as three, three, two and two, so that it leans into every turn. The whale sings
      over it from far off, a fifth up and then half a tone back. At rest there is only that, and starlight; the drums are the hunt's. */
  hunt: track({
    bpm: 172, beat: 2, bar: 10, vol: 0.87, echo: 6, form: 'SABAC',
    chords: { S: 'D:2 E/D:2 D:2 E/D:2', A: 'D:2 E/D:2 Bm:2 G A', B: 'Bm:2 G:2 E:2 F#m A', C: 'G:2 A:2 Bm:2 E:2' },
    parts: [
      { by: 'drone', vol: 0.24, low: 'A1', wide: true, wet: 0.4, say: { '*': 'b:20' } },
      { by: 'glass', vol: 0.13, low: 'A4', wet: 0.6, echo: 0.3, pan: 0.3, say: { '*': '0 r 1 2 r 1 3 r 2 r | 1 r 2 3 r 2 1 r 0 r' } },
      { by: 'whale', vol: 0.4, wet: 0.8, echo: 0.2, pan: -0.15, say: {
        S: 'r:10 D4:20 r:10 | A4:20 | G#4:20', A: 'D4:10 | A4:20 | G#4:10 | F#4:14 D4:6 | B3:10 | E4:10', C: 'r:20 | r:20 | B4:20 | G#4:20' } },
      { by: 'synth', vol: 0.13, low: 'D3', wide: true, wet: 0.4, say: { '*': '*:10' } },
      { by: 'horn', vol: 0.41, wet: 0.45, pan: 0.12, at: 0.5, say: {
        B: 'B3:3 D4:3 F#4:4 | E4:3 D4:3 B3:4 | B3:3 D4:3 G4:4 | F#4:6 D4:4 | E4:3 G#4:3 B4:4 | A4:3 G#4:3 E4:4 | F#4:6 A4:4 | E4:10',
        C: 'D4:3 G4:3 B4:4 | A4:6 G4:4 | E4:3 A4:3 C#5:4 | B4:6 A4:4 | r:20 | r:20' } },
      { by: 'bows', vol: 0.18, low: 'D3', wet: 0.25, pan: -0.3, at: 0.5, say: { '*': 'b! b b o! b b f! b f! b', S: 'r:20 | r:20 | r:20 | b! b b b! b b b! b b! b | b! b b o! b b f! b f! b' } },
      { by: 'bass', vol: 0.24, low: 'G1', wet: 0.06, short: 0.9, at: 0.4, say: { '*': 'b:3 b:3 o:2 f:2' } },
      { by: 'taiko', vol: 0.7, wet: 0.3, pump: 0.25, at: 0.5, say: { '*': 'X..X..x.x. | X..X..x.xx', S: 'X......... | ..........' } },
      { by: 'tom', vol: 0.63, wet: 0.3, pan: 0.3, at: 0.6, say: { '*': '..x..x...x', S: '..........' } },
      { by: 'shaker', vol: 0.19, wet: 0.15, pan: 0.35, at: 0.44, say: { '*': 'x.ox.ox.x.' } },
      { by: 'snare', vol: 0.26, wet: 0.35, at: 0.7, say: { '*': '......X... | ......X.x.', S: '..........' } },
      { by: 'choir', vol: 0.072, low: 'D4', wide: true, wet: 0.6, at: 0.62, say: { B: '*:20', C: '*:20' } },
      { by: 'gong', vol: 0.59, wet: 0.7, say: { S: 'D3:80' } },
    ],
  }),
  /** Icehenge's course. Something is after you in a blizzard: low strings that never stop, leaning on the half step over their own note, iron struck in the dark, and drums that push in
      threes against the beat. None of it rests, and there is not one warm note in it. It gets louder as the octopus comes near. */
  icehenge: track({
    bpm: 144, beat: 4, bar: 16, vol: 0.8, echo: 3, form: 'IABAC',
    chords: { I: 'F#5:4', A: 'F#5:3 G F#5:2 D C#', B: 'Bm:2 G:2 F#m:2 D C#', C: 'G:2 F#5:2 C:2 C#:2' },
    parts: [
      { by: 'drone', vol: 0.2, low: 'F#1', wide: true, wet: 0.4, say: { '*': 'b:16' } },
      { by: 'bows', vol: 0.4, low: 'F#2', wet: 0.16, pan: -0.2, say: {
        I: 'F#3! F#3 F#3 G3! F#3 F#3 F#3! F#3 F#3 G3! F#3 F#3 A3! F#3 G3! F#3',
        A: 'F#3! F#3 F#3 G3! F#3 F#3 A3! F#3 F#3 G3! F#3 F#3 C4! B3 G3! F#3 | F#3! F#3 F#3 G3! F#3 F#3 A3! F#3 F#3 C4! F#3 F#3 B3! A3 G3! F#3 | F#3! F#3 F#3 G3! F#3 F#3 A3! F#3 F#3 G3! F#3 F#3 C4! B3 G3! F#3 | G3! G3 G3 A3! G3 G3 B3! G3 G3 D4! G3 G3 C4! B3 A3! G3 | F#3! F#3 F#3 G3! F#3 F#3 A3! F#3 F#3 G3! F#3 F#3 C4! B3 G3! F#3 | F#3! F#3 F#3 G3! F#3 F#3 A3! F#3 F#3 C4! F#3 F#3 D4! C#4 A3! F#3 | D3! D3 D3 F#3! D3 D3 A3! D3 D3 F#3! D3 D3 A3! G3 F#3! D3 | C#3! C#3 C#3 D3! C#3 C#3 F3! C#3 C#3 G#3! C#3 C#3 B3! G#3 F3! D3',
        B: 'b! b b f! b b o! b b f! b b o! f b! f', C: 'b! b b o! b b f! b b o! b b f! b o! b' } },
      { by: 'bass', vol: 0.28, low: 'F#1', wet: 0.05, short: 0.85, say: { '*': 'b:3 b:3 b:3 b:3 b:2 b:2' } },
      { by: 'anvil', vol: 0.34, wet: 0.55, echo: 0.3, pan: 0.35, say: {
        I: 'r:12 C#5:4! | r:16', A: 'r:6 G4:6! r:4 | r:16 | r:12 C#5:4! | r:6 D5:3! C#5:7', B: 'r:12 F#4:4! | r:6 C#5:10', C: 'G4:3! r:9 C#5:4! | r:16' } },
      { by: 'glass', vol: 0.11, low: 'C#5', wet: 0.7, echo: 0.3, pan: -0.4, say: { I: 'C#6:3 D6:13 | r:16', A: 'r:16 | C#6:3 G5:3 D6:10', B: '2 r 1 3 r 2 r 1 r 3 r 2 1 r 0 r', C: 'r:16 | G6:3 F#6:3 C#6:10' } },
      { by: 'horn', vol: 0.46, wet: 0.4, pan: 0.1, at: 0.45, say: {
        A: 'F#3:3! G3:13 | r:16 | F#3:3! G3:3 C#4:10 | D4:12 B3:4 | C#4:3! D4:13 | r:16 | A3:3! D4:3 F#4:10 | F4:8 C#4:8',
        B: 'F#4:3! D4:3 B3:10 | C#4:6 D4:10 | G4:3! D4:3 B3:10 | A3:6 B3:10 | C#4:3! A3:3 F#4:10 | G4:6 F#4:10 | A4:3! F#4:3 D4:10 | F4:6 G#4:10',
        C: 'G4:12 F#4:4 | G4:16 | F#4:12 C#4:4 | F#4:16 | G4:12 E4:4 | C5:16 | B4:12 G#4:4 | C#5:16' } },
      { by: 'iron', vol: 0.22, low: 'C#3', wet: 0.12, pan: 0.25, short: 0.55, at: 0.58, say: { '*': 'b:3! b:3 b:3! b:3 b:2! f:2' } },
      { by: 'bows', vol: 0.06, wet: 0.5, pan: 0.45, at: 0.62, dull: 3000, say: { B: 'F#5 G5 F#5 G5 F#5 G5 F#5 G5 F#5 G5 F#5 G5 F#5 G5 F#5 G5', C: 'C#5 D5 C#5 D5 C#5 D5 C#5 D5 C#5 D5 C#5 D5 C#5 D5 C#5 D5' } },
      { by: 'taiko', vol: 0.78, wet: 0.3, pump: 0.25, say: { '*': 'X..x..X..x..X.x. | X..x..X..x..X.xx', I: 'X..x..X..x..X.x. | X..x..X..x..XxXx' } },
      { by: 'tom', vol: 0.5, wet: 0.3, pan: -0.35, at: 0.5, say: { '*': '..o..x..o..x...x', I: '................' } },
      { by: 'snare', vol: 0.3, wet: 0.3, at: 0.55, say: { '*': '....X.......X... | ....X..o....X.xx' } },
      { by: 'tek', vol: 0.14, wet: 0.15, pan: 0.3, at: 0.42, say: { '*': 'xoxxoxxoxxoxxoxo' } },
      { by: 'kick', vol: 0.42, wet: 0.05, at: 0.72, say: { '*': 'X...X...X...X...' } },
      { by: 'choir', vol: 0.085, low: 'C#4', wide: true, wet: 0.7, at: 0.78, say: { B: '*:16', C: '*:16' } },
      { by: 'gong', vol: 0.5, wet: 0.6, say: { I: 'F#2:64' } },
    ],
  }),
  /** The octopus. It begins as a few low steps and a drum, and there is always another arm of it: something comes in at every step of `heat` from 0.74 on, until all of it plays at once. */
  kraken: track({
    bpm: 158, beat: 4, bar: 16, vol: 0.75, echo: 3, sharp: true, form: 'IABAC',
    chords: { I: 'C5:4', A: 'C5:2 Db:2 C5:2 Ab G', B: 'Fm:2 Db:2 Ab:2 G:2', C: 'Ab:2 Bb:2 Cm:2 Db G' },
    parts: [
      { by: 'drone', vol: 0.3, low: 'G1', wide: true, wet: 0.5, say: { '*': 'b:16' } },
      { by: 'stone', vol: 0.5, wet: 0.55, echo: 0.3, pan: -0.25, say: {
        I: 'C4:3 Db4:3 C4:2 r:4 B3:2 C4:2 | r:8 Gb4:3 F4:3 Db4:2', A: 'r:4 C4 Db4 Eb4 D4 Db4:2 C4:2 r:4 | r:10 Gb4:2 F4:2 C4:2', B: '0:2 1 r 2:2 r 3 r:2 2:2 1:2 0:2', C: '0:2 1 r 2:2 r 3 r:2 4:2 3:2 1:2' }, low: 'F3' },
      { by: 'synth', vol: 0.15, low: 'G2', wide: true, wet: 0.5, say: { '*': '*:16' } },
      { by: 'bows', vol: 0.36, low: 'G2', wet: 0.16, pan: -0.15, at: 0.79, say: {
        I: 'C3:3! C3:3 Db3:2! C3:2 Eb3:2! D3:2 Db3:2',
        A: 'C3:3! C3:3 Db3:2! C3:2 Eb3:2! D3:2 Db3:2 | C3:3! C3:3 Gb3:2! F3:2 Eb3:2! Db3:2 C3:2 | Db3:3! Db3:3 F3:2! Db3:2 Ab3:2! G3:2 F3:2 | Db3:3! Db3:3 F3:2! Ab3:2 G3:2! F3:2 Db3:2 | C3:3! C3:3 Db3:2! C3:2 Eb3:2! D3:2 Db3:2 | C3:3! C3:3 Gb3:2! F3:2 Eb3:2! Db3:2 C3:2 | Ab2:3! Ab2:3 C3:2! Eb3:2 Ab3:2! Eb3:2 C3:2 | G2:3! G2:3 B2:2! D3:2 G3:2! F3:2 D3:2',
        B: 'b! b b f! b b o! b b! b f! b o! b f! b', C: 'b! b b f! b b o! b b! b f! b o! f o! f' } },
      { by: 'bass', vol: 0.3, low: 'G1', wet: 0.05, short: 0.9, say: { '*': 'b:3 b:3 b:2 b:3 b:3 f:2' } },
      { by: 'taiko', vol: 0.8, wet: 0.3, pump: 0.28, say: { '*': 'X.....x.X.....x. | X.....x.X..x..x.', I: 'X............... | X.......x....... | X.....x.X.....x. | X..x..X.X..x..XX' } },
      { by: 'horn', vol: 0.44, wet: 0.4, pan: 0.1, say: {
        A: 'C4:6 Db4:2 C4:8 | G3:16 | F4:6 Eb4:2 Db4:8 | Ab3:16 | C4:6 Db4:2 Eb4:8 | Gb4:10 F4:6 | Eb4:8 C4:8 | D4:8 B3:8',
        B: 'F4:6 G4:2 Ab4:8 | C5:10 Ab4:6 | F4:6 Ab4:2 Db5:8 | C5:10 Ab4:6 | Eb5:6 C5:2 Ab4:8 | Bb4:10 C5:6 | B4:8 G4:8 | D5:16',
        C: 'Eb5:10 C5:6 | Ab4:16 | D5:10 Bb4:6 | F4:16 | Eb5:10 D5:6 | C5:16 | Db5:8 F5:8 | D5:8 B4:8' } },
      { by: 'tom', vol: 0.55, wet: 0.25, pan: 0.3, at: 0.78, say: { '*': '...x..x....x..x. | ...x..x..xx.x.x.', I: '................' } },
      { by: 'anvil', vol: 0.28, wet: 0.5, echo: 0.25, pan: 0.4, at: 0.8, say: { '*': 'r:8 G4:3! C5:5 | r:16', C: 'r:4 G4:4! r:4 C5:4!' } },
      { by: 'snare', vol: 0.32, wet: 0.25, at: 0.82, say: { '*': '....X.......X... | ....X.......X..x', I: '................' } },
      { by: 'iron', vol: 0.25, low: 'G2', wet: 0.12, pan: 0.2, short: 0.6, at: 0.86, say: { '*': 'b:3! b:3 b:2! b:2 f:2! b:2 b:2' } },
      { by: 'tek', vol: 0.17, wet: 0.15, pan: -0.35, at: 0.88, say: { '*': 'xoxoxoxoxoxoxoxo' } },
      { by: 'choir', vol: 0.11, low: 'C4', wide: true, wet: 0.6, at: 0.9, say: { A: '*:6 *:2 *:8', B: '*:16', C: '*:16' } },
      { by: 'kick', vol: 0.5, wet: 0.05, at: 0.93, say: { '*': 'X...X...X...X.X.' } },
      { by: 'viol', vol: 0.26, wet: 0.4, pan: -0.3, at: 0.95, say: {
        A: 'C5 Db5 C5 B4 C5:4 Eb5 D5 Db5 C5 G4:4 | r:16 | Db5 Eb5 Db5 C5 Db5:4 F5 Eb5 Db5 C5 Ab4:4 | r:16', B: 'F5:8 Ab5:8 | G5:4 F5:4 C5:8', C: 'Eb5 F5 Eb5 D5 C5:4 Ab4:8 | F5 G5 F5 Eb5 D5:4 Bb4:8' } },
      { by: 'organ', vol: 0.1, low: 'G3', wet: 0.5, at: 0.97, say: { B: '*:16', C: '*:16' } },
      { by: 'gong', vol: 0.6, wet: 0.5, say: { I: 'C3:64', C: 'Ab2:128' } },
    ],
  }),
  /** The reef, once the sea is free and warm again. Nobody is in a hurry: a steel pan with a tune for the afternoon, something small and strummed on the off beat, wooden bars that
      ripple under it, and a bass that comes in when it feels like it. */
  reef: track({
    bpm: 88, beat: 4, bar: 16, vol: 0.62, echo: 6, form: 'IABAC',
    chords: { I: 'Fmaj7:2 Bbmaj7:2', A: 'Fmaj7 Dm7 Bbmaj7 C | Fmaj7 Am7 Bbmaj7 C', B: 'Dm7 Am7 Bbmaj7 F | Gm7 Am7 Bbmaj7 C', C: 'Bbmaj7:2 Fmaj7:2 | Gm7:2 C:2' },
    parts: [
      { by: 'uke', vol: 0.25, low: 'A3', wet: 0.16, pan: -0.3, short: 0.6, say: { '*': 'r:2 *:1 r r:2 *:1 * r:2 *:1 r r:2 *:1 r', I: 'r:2 *:1 r r:2 *:1 r r:2 *:1 r r:2 *:1 r' } },
      { by: 'bass', vol: 0.42, low: 'F1', wet: 0.06, say: { '*': 'b:5 r f:2 o:3 r f:4 | b:3 r:3 b:2 r:2 f:3 r o:2', I: 'r:16 | r:16 | b:5 r f:2 b:6 r:2' } },
      { by: 'pan', vol: 0.3, wet: 0.35, echo: 0.22, pan: 0.2, say: {
        A: 'C5:3 D5 r F5:3 A5:4 r:4 | F5:2 D5:2 r C5:3 A4:4 r:4 | D5:3 F5 r G5:3 F5:2 D5:6 | C5:8 r:8 | C5:3 D5 r F5:3 A5:3 C6:5 | A5:2 G5:2 r E5:3 G5:8 | F5:3 D5 r Bb4:3 D5:4 F5:4 | G5:10 r:6',
        C: 'D5:6 F5:10 | r:16 | C5:6 A4:10 | r:16 | Bb4:4 D5:4 G5:8 | r:16 | E5:6 G5:10 | r:16' } },
      { by: 'flute', vol: 0.2, wet: 0.45, echo: 0.15, pan: -0.1, say: {
        B: 'A4:6 C5:2 D5:8 | E5:6 D5:2 C5:8 | D5:4 F5:4 A5:8 | G5:4 F5:4 C5:8 | Bb4:6 D5:2 G5:8 | E5:6 C5:10 | D5:6 F5:2 A5:8 | G5:16' } },
      { by: 'wood', vol: 0.26, low: 'C4', wet: 0.3, echo: 0.12, pan: 0.35, say: { I: '0 r 1 2 r 1 3 r 2 r 1 2 r 1 r 2', A: 'r:8 0 1 2 r 3 r 2 r | r:16', B: '0 r 1 2 r 1 3 r 2 r 1 2 r 1 r 2', C: '0 1 2 3 2 1 2 r 3 2 1 2 1 r 0 r' } },
      { by: 'hum', vol: 0.09, low: 'C4', wide: true, wet: 0.6, say: { B: '*:16', C: '*:16' } },
      { by: 'strings', vol: 0.07, low: 'F3', wide: true, wet: 0.5, dull: 1500, say: { '*': '*:16' } },
      { by: 'shaker', vol: 0.15, wet: 0.15, pan: 0.3, say: { '*': 'o.xoo.xoo.xoo.xo' } },
      { by: 'doum', vol: 0.5, wet: 0.2, say: { '*': 'X.......x..x.... | X.....o.x.......', I: '................' } },
      { by: 'block', vol: 0.1, wet: 0.35, pan: -0.4, at: 0.25, say: { '*': '...x..x...x...x. | ................', I: '................' } },
      { by: 'ka', vol: 0.16, wet: 0.3, pan: 0.1, at: 0.3, say: { '*': '....x.......x..o', I: '................' } },
    ],
  }),
  /** Inside the whale: a church made of ribs, with its heart for a drum. Three beats to a bar, and the heart is on none of the others. */
  belly: track({
    bpm: 112, beat: 4, bar: 12, vol: 0.96, echo: 3, sharp: true, form: 'IABAC',
    chords: { I: 'Dm:4', A: 'Dm:2 Eb:2 Dm:2 A:2', B: 'Gm:2 Eb:2 Bb:2 A:2', C: 'Eb:2 Dm:2 Eb:2 A:2' },
    parts: [
      { by: 'drone', vol: 0.37, low: 'A1', wide: true, wet: 0.4, say: { '*': 'b:12' } },
      { by: 'organ', vol: 0.16, low: 'D3', wet: 0.7, say: {
        A: '*:20 r:4', B: '*:20 r:4', C: '*:8 r:4' } },
      { by: 'organ', vol: 0.34, wet: 0.7, pan: 0.15, say: {
        A: 'D4:8 F4:4 | A4:12 | G4:8 F4:4 | Eb4:12 | D4:8 F4:4 | D5:12 | C#5:8 A4:4 | E4:12',
        B: 'Bb4:8 A4:4 | G4:12 | G4:8 Bb4:4 | Eb5:12 | D5:8 C5:4 | Bb4:12 | A4:8 C#5:4 | E5:12' } },
      { by: 'whale', vol: 0.49, wet: 1, echo: 0.3, pan: -0.2, say: { I: 'r:12 | A3:36', C: 'Bb3:24 | A3:24 | Bb3:12 Eb4:12 | C#4:24' } },
      { by: 'bows', vol: 0.31, low: 'D3', wet: 0.25, pan: -0.25, say: { '*': 'b! b b b b b b b f b f b', I: 'r:24 | b b b b b b b b b b b b | b! b b b b! b b b f! b f b' } },
      { by: 'taiko', vol: 1.4, wet: 0.45, pump: 0.3, say: { '*': 'X.x.........' } },
      { by: 'tom', vol: 0.58, wet: 0.4, pan: 0.3, at: 0.5, say: { '*': '......x..x.x', I: '............' } },
      { by: 'block', vol: 0.24, wet: 0.8, echo: 0.3, pan: 0.45, say: { '*': '....x..o.... | .......o..x.' } },
      { by: 'clap', vol: 0.25, wet: 0.7, at: 0.5, say: { '*': '........X...', I: '............' } },
      { by: 'gong', vol: 0.57, wet: 0.7, say: { I: 'D3:48', B: 'D3:96' } },
    ],
  }),
  /** Away from the black hole. Its second half climbs a step with every bar, and the whale sings on the way up. */
  collapse: track({
    bpm: 168, beat: 4, bar: 16, vol: 1, echo: 3, sharp: true, form: 'IABAB',
    chords: { I: 'Bm:4', A: 'Bm:2 G:2 D:2 E:2', B: 'G A Bm C#m D E F#m A' },
    parts: [
      { by: 'synth', vol: 0.49, low: 'G1', wet: 0.08, say: { '*': 'b! b o b b! b o b b! b o b b! o b o' } },
      { by: 'bows', vol: 0.19, low: 'B3', wet: 0.25, pan: -0.3, say: { I: 'r:32 | 0 0 0 0 1 1 1 1 0 0 0 0 1 1 1 1 | 0 1 2 1 2 3 2 3 4 3 4 3 4 3 4 3', A: '0 1 2 1 0 1 2 1 0 1 2 1 3 2 1 2', B: '0 1 2 3 1 2 3 4 2 3 4 5 2 3 4 5' } },
      { by: 'horn', vol: 0.36, wet: 0.35, pan: 0.1, say: {
        A: 'F#4:6 E4:2 F#4:8 | B4:12 A4:4 | G4:6 F#4:2 G4:8 | D4:16 | F#4:6 E4:2 F#4:8 | A4:12 F#4:4 | G#4:6 F#4:2 E4:8 | B4:16',
        B: 'D4:6 G4:10 | E4:6 A4:10 | F#4:6 B4:10 | E4:6 G#4:10 | F#4:6 A4:10 | G#4:6 B4:10 | A4:6 C#5:10 | C#5:8 E5:8' } },
      { by: 'whale', vol: 0.31, wet: 0.7, pan: -0.15, say: { B: 'B3:16 | C#4:16 | D4:16 | E4:16 | F#4:16 | G#4:16 | A4:32', I: 'B3:32 | F#4:32' } },
      { by: 'strings', vol: 0.11, low: 'D4', wide: true, wet: 0.4, say: { B: '*:16', A: '*:32' } },
      { by: 'choir', vol: 0.071, low: 'D4', wide: true, wet: 0.6, at: 0.8, say: { B: '*:16' } },
      { by: 'kick', vol: 0.4, wet: 0, pump: 0.4, say: { '*': 'X...X...X...X...', I: 'X............... | X............... | X.......X....... | X...X...X...X...' } },
      { by: 'taiko', vol: 0.62, wet: 0.3, say: { '*': 'X..x..x...x..x.. | X..x..x...x.xxxx', I: 'X............... | X............... | X.......x....... | x.x.x.x.xxxxXXXX' } },
      { by: 'snare', vol: 0.2, wet: 0.3, say: { '*': '....X.......X...', I: '................' } },
      { by: 'shaker', vol: 0.12, wet: 0.1, pan: 0.35, say: { '*': 'xoxoxoxoxoxoxoxo', I: '................' } },
      { by: 'gong', vol: 0.8, wet: 0.6, say: { I: 'B2:64' } },
    ],
  }),
  /** Starhenge with the whale free in it: the song that the hunt only had the start of, whole, and another that answers. Slow swells of twelve. */
  deep: track({
    bpm: 58, beat: 3, bar: 12, vol: 0.62, echo: 6, form: 'ABAC',
    chords: { A: 'D E/D D A/C# | Bm G Em7 A', B: 'G A F#m Bm | G E A:2', C: 'D E/D G A | D E/D D:2' },
    parts: [
      { by: 'drone', vol: 0.24, low: 'A1', wide: true, wet: 0.4, say: { '*': 'b:12' } },
      { by: 'strings', vol: 0.15, low: 'D3', wide: true, wet: 0.5, dull: 1500, say: { '*': '*:12' } },
      { by: 'glass', vol: 0.19, low: 'A3', wet: 0.6, echo: 0.3, pan: 0.3, say: { '*': '0 1 2 3 4 5 4 3 2 3 2 1' } },
      { by: 'whale', vol: 0.3, wet: 0.7, echo: 0.2, pan: -0.15, say: {
        A: 'D4:4 A4:8 | G#4:8 E4:4 | F#4:9 D4:3 | E4:12 | D4:4 F#4:8 | G4:6 D4:6 | E4:6 G4:6 | A4:12',
        B: 'B4:9 A4:3 | A4:6 E4:6 | F#4:9 E4:3 | D4:12 | B3:4 D4:4 G4:4 | G#4:9 E4:3 | A4:18 r:6',
        C: 'D4:4 A4:8 | G#4:8 E4:4 | G4:8 B4:4 | A4:12 | D4:4 A4:8 | G#4:12 | A4:18 r:6' } },
      { by: 'hum', vol: 0.13, wide: true, wet: 0.9, echo: 0.2, say: { A: 'r:6 F#4:6 | r:6 B4:6 | r:6 A4:6 | r:6 C#5:6 | r:6 B4:6 | r:6 B4:6 | r:6 B4:6 | r:6 C#5:6', C: '*:12' }, low: 'A3' },
      { by: 'bass', vol: 0.48, low: 'A1', wet: 0.15, say: { '*': 'b:9 f:3' } },
      { by: 'horn', vol: 0.3, wet: 0.6, pan: 0.2, say: { C: 'r:12 | r:12 | D4:6 G4:6 | E4:12 | r:12 | r:12 | F#4:18 r:6' } },
      { by: 'frame', vol: 0.95, wet: 0.45, at: 0.2, say: { '*': 'X.....o..x.. | X.....o..x.o' } },
      { by: 'taiko', vol: 1.3, wet: 0.4, at: 0.5, say: { '*': 'X........x..' } },
      { by: 'shaker', vol: 0.27, wet: 0.3, pan: -0.35, at: 0.36, say: { '*': 'o.xo.xo.xo.x' } },
    ],
  }),
  /** The fox's wood, before it shows itself: five slow beats, with room between them. */
  wood: track({
    bpm: 60, beat: 4, bar: 20, vol: 0.62, echo: 3, form: 'ABAC',
    chords: { A: 'Em:2 Cmaj7 Em', B: 'Am Em Cmaj7 Bm', C: 'Cmaj7 Bm Am Em' },
    parts: [
      { by: 'hum', vol: 0.11, low: 'E3', wide: true, wet: 0.8, say: { '*': '*:20' } },
      { by: 'drone', vol: 0.39, low: 'E2', wet: 0.3, say: { '*': 'b:20' } },
      { by: 'koto', vol: 0.48, wet: 0.6, echo: 0.35, pan: -0.2, say: {
        A: 'B4 C5 B4:2 G4:2 F#4:4 r:10 | r:4 E4:2 F#4:2 G4:4 B4:8 | G4 F#4 E4:2 C4:4 E4:4 r:8 | r:4 B3:4 E4:12',
        B: 'C5:2 B4:2 A4:4 E4:4 r:8 | B4:2 G4:2 F#4:4 E4:4 r:8 | C4:2 E4:2 G4:4 B4:4 r:8 | F#4:4 E4:2 F#4:2 B3:12',
        C: 'r:8 E5:2 C5:2 B4:8 | r:8 D5:2 B4:2 F#4:8 | r:8 C5:2 B4:2 A4:8 | G4 F#4 E4:18' } },
      { by: 'bell', vol: 0.25, wet: 1, echo: 0.5, pan: 0.4, say: { '*': 'r:13 E5:7 | r:20 | r:9 B4:4 G5:7 | r:20' } },
      { by: 'flute', vol: 0.42, wet: 0.8, echo: 0.3, pan: 0.2, say: { C: 'G4:8 r:12 | F#4:8 r:12 | E4:8 r:12 | r:20', B: 'r:12 E5:6 r:2 | r:12 B4:6 r:2 | r:12 G4:6 r:2 | r:20' } },
      { by: 'block', vol: 0.33, wet: 0.9, echo: 0.3, pan: 0.5, say: { '*': '..........x..o...... | ....................' } },
      { by: 'frame', vol: 2.1, wet: 0.6, at: 0.2, say: { '*': 'x.........o.........' } },
    ],
  }),
  /** The Ninetail at play: the wood's own tune, at a run. */
  fox: track({
    bpm: 126, beat: 4, bar: 16, vol: 1, echo: 3, sharp: true, form: 'IABAC',
    chords: { I: 'Em:4', A: 'Em:2 C:2 Am:2 Bm:2', B: 'C:2 D:2 Em:2 Bm:2', C: 'Am:2 Em:2 C:2 Bm:2' },
    parts: [
      { by: 'koto', vol: 0.21, low: 'E4', wet: 0.3, echo: 0.16, pan: -0.2, say: {
        I: 'B4 C5 B4 G4 F#4:2 E4:2 r:8',
        A: 'B4 C5 B4 G4 F#4:2 E4:2 r:2 E4 F#4 G4:2 F#4:2 | E4 F#4 G4 F#4 E4:2 B3:2 r:4 B4:4 | C5 B4 G4 E4 G4:2 E4:2 r:2 E4 G4 B4:2 G4:2 | E4 G4 B4 G4 E4:2 C4:2 r:8 | C5 B4 A4 B4 C5:2 A4:2 r:2 A4 B4 C5:2 B4:2 | A4 B4 C5 B4 A4:2 E4:2 r:8 | B4 A4 F#4 A4 B4:2 F#4:2 r:2 F#4 A4 B4:2 A4:2 | F#4 A4 B4 D5 B4:4 r:8',
        B: '0 1 2 1 3 1 2 1 0 1 2 1 3 2 1 2', C: '0 r 2 1 r 3 2 r 0 r 2 1 r 3 2 1' } },
      { by: 'flute', vol: 0.23, wet: 0.45, echo: 0.18, pan: 0.2, say: {
        B: 'E5:6 D5:2 C5:4 G4:4 | E5:8 G5:8 | F#5:6 E5:2 D5:4 A4:4 | F#5:16 | G5:6 F#5:2 E5:4 B4:4 | G5:4 F#5:4 E5:8 | D5:6 C5:2 B4:4 F#4:4 | B4:12 r:4',
        C: 'C5:4 E5:4 A5:6 G5:2 | E5:16 | B4:4 E5:4 G5:6 F#5:2 | E5:16 | C5:4 E5:4 G5:6 E5:2 | B4:16 | D5:4 C5:4 B4:4 A4:4 | F#4:12 r:4' } },
      { by: 'bass', vol: 0.22, low: 'G1', wet: 0.08, short: 0.9, say: { '*': 'b:3 b:3 f:2 b:3 b:3 o:2', I: 'r:64' } },
      { by: 'strings', vol: 0.15, low: 'E3', wide: true, wet: 0.4, say: { '*': '*:32', I: 'r:64' } },
      { by: 'choir', vol: 0.049, low: 'E4', wide: true, wet: 0.6, at: 0.8, say: { B: '*:32', C: '*:32' } },
      { by: 'taiko', vol: 0.6, wet: 0.3, pump: 0.25, say: { '*': 'X..x..x.X..x..x. | X..x..x.X.x.x.xx', I: 'X............... | X............... | X.......X....... | X...X...X.x.xxXX' } },
      { by: 'block', vol: 0.14, wet: 0.35, pan: 0.35, say: { '*': '..x..x....x..x..' } },
      { by: 'tek', vol: 0.36, wet: 0.25, pan: -0.35, at: 0.8, say: { '*': '....x..o....x.oo' } },
      { by: 'jingle', vol: 0.22, wet: 0.2, pan: 0.45, say: { '*': 'o...x...o...x...', I: '................' } },
    ],
  }),
} satisfies Record<string, Track>;
export type TrackId = keyof typeof TRACKS;
