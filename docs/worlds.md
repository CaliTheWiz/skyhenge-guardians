# Adding a world

`src/lands.ts` holds what a world past Skyhenge has to bring (`Land`). `src/main.ts` runs whichever one you are in (`land`) by asking it, and never by name.

- **It used to be done by name.** The desert and the wood were each known in some thirty places of `src/main.ts`: the way in, the clock, the line at the top, the boss's bar, the
  music, the pause and end screens. A third world would have meant finding them all again. If a new one needs something `Land` has no word for, add the word, as an optional
  one, rather than a check for that world.
- **To add one:**
  1. A class that fills in `Land`, in a file of its own. `src/foxwood.ts` is the shortest example, `src/sand.ts` a whole world.
  2. A line in `LOADS`, so that it loads by itself while somebody is at home. The game must open as fast as before.
  3. Its id in `LevelId` (`src/types.ts`) and its line in `LEVELS` (`src/progress.ts`), which says what it wins and opens its portal. The portals and what is seen through them are
     already there for every world: see [What is behind the portals](home.md#what-is-behind-the-portals).
  4. A tune (`src/tracks.ts`), a page here, and tests.
- **A world is built while you fly to it, a piece at a time.** `LOADS` names a `Maker`: a generator (`Making` in `src/making.ts`) that builds the world and stops at every `yield`. The
  passage behind the portal (see [Home](home.md#the-passage)) goes on for as long as that takes, with about 8 ms of building in each picture (`SLICE` in `src/main.ts`). The desert used to be
  built in one go as you touched its portal, and the picture stood still for seconds.
  - No piece should take longer than about 30 ms on a computer. Put a `yield` after each thing that is built and inside long loops. A small world can be `function* (game) { return new X(game); }`.
  - Carving (`carveGeometry`) is put off by itself and done in between, so a shape's `aLook` isn't there yet in the lines after it. Don't copy or merge a shape that has just been carved.
  - `src/readying.ts` then has every shader built and draws everything once where nobody sees it. It finds what is new by itself, hidden things too.
    It hands over only a few new shapes in each picture, more while the pictures stay quick: the graphics chip does that work after the code has moved
    on, so no clock in the code sees it, and dozens of shapes at once stopped a phone for half a second.
  - A shader that a world draws by itself, into a picture of its own, is in no scene that `readying` can see. Draw it once while building, or the first
    picture after arriving waits for it (`warm` in `src/air.ts`).
  - Big pictures painted on the graphics chip are painted a strip in each picture (`paint` in `src/orbs.ts`), for the same reason.
  - What can't be split goes in `enter`, the first time only, like the desert's reflections. That runs behind a picture that is nothing but light.
  - Without the passage (`go` from a test or a menu) the same pieces are built all at once. The `passage` test checks that both come out the same.
- **`enter` puts everything in its place and `end` puts everything away**, as often as somebody comes and goes. `reset` has run just before `enter`, so anything `main.ts` keeps is as at
  the start of a run. The `worlds` test checks that nothing of a world is left in the next one.
- **Every world hides a piece of the broken mirror once it is free** (`Fragment` in `src/mirror.ts`; [why](fox.md)). It brings its own shape, cut so that the five fit together, its
  light, and what happens when a ship comes to it. The world gives it a place to hang that is found by looking round, not by a sign.
- **`exits` says where the way home stands just now** (`src/homeward.ts`), as a list of places, or null while there is none, such as in a fight. `main.ts` does the rest: the ring opens at the nearest, and flying through it goes home.
  Every world needs one wherever it is calm, as there is no button for it. Give it a place near where one arrives and beside the way, not in it, about 100 m across that is free, and say what its altar lies on (`Bed` in `src/altar.ts`).
- **`struck` is the only way something in a world is hurt.** The number it is given is for one shot. For a bomb it is 1 for a full hit, and the world says what that is worth.
- Skyhenge and home are older and still live in `src/main.ts`.
- The tests call the worlds `game.sand` and `game.fox`. The game doesn't: `openGame` in `tests/lib.mjs` adds those names.
