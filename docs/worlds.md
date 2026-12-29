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
  4. A tune (`src/tracks.ts`), a list on the leaderboard if it has a time (`LEGS` in `src/config.ts`), a page here, and tests.
- **`enter` puts everything in its place and `end` puts everything away**, as often as somebody comes and goes. `reset` has run just before `enter`, so anything `main.ts` keeps is as at
  the start of a run. The `worlds` test checks that nothing of a world is left in the next one.
- **`struck` is the only way something in a world is hurt.** The number it is given is for one shot. For a bomb it is 1 for a full hit, and the world says what that is worth.
- Skyhenge and home are older and still live in `src/main.ts`.
- The tests call the worlds `game.sand` and `game.fox`. The game doesn't: `openGame` in `tests/lib.mjs` adds those names.
