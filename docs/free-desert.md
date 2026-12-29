# The free desert

What Sandhenge is once the scorpion has been beaten (`free` in `src/sand.ts`). It is the same place with the storm gone and nothing in it that
means any harm.

- **It is for looking round, not for doing next.** There is no clock, no goal and no message saying that it is free: the storm blowing off shows it.
  The line at the top only says how to use something that is right beside the ship (the ring, the claws, a well one has been at for a while).
- **You see it happen.** After the scorpion the picture goes to the dry hollow before the line, the storm lets go, and green runs outward from the
  shrine (`bloom`, `reach` in `src/oasis.ts`). The ship is held still for that: anything else moving in the picture pulls the eye off it.
  `bloom` begins the desert again, so it has to keep the race's place and time for the results.
- **The oasis is small** (`src/oasis.ts`, `src/pools.ts`): five pools with sand between them. One wide sheet of water reads as a sea, and what makes
  an oasis one is the sand round it. The race's banners begin where the green ends. The shape of the pools is one number for any spot, written
  once for shaders and once for the rest.
- **The race and the scorpion are begun from there by flying**, not from a menu. The gold ring on the line closes the storm in and lines you up
  without a break (`lineUp`). The scorpion's claws stand in the sand by the oasis with the last of the storm between them (`src/husk.ts`), and
  through them is the chase. Restart goes back to where one comes in.
- **Five old wells are hidden out there** (`src/wells.ts`), each shut in its own way, so finding one is a small thing to work out and not a pick-up:
  a crystal to shoot off, a drift to blow away by flying low and fast, a wheel that unscrews as one flies round it, a cap for a bomb, and in the
  great hall a hanging stone to shoot down. A new one should be opened by something a ship does anyway, and by something no other one uses.
- **What gives them away belongs to the desert**: white birds go round over those under the sky, and the dragonfly flies ahead to the nearest that
  is shut (`lure`) and round it. There is no marker, no count and no distance on the screen. How many are open can be seen at the oasis, where each
  adds a jet of water round the shrine, and all five put a rainbow over it. That stands away from the sun, where a real one would, so it is seen
  flying back.
- An open well stays open in the save (`wells` in `src/progress.ts`), pays runes once, and goes on being of use: flying through its water fills the
  boost and gives a push.
- The wells are only there while the desert is free. In the race they would be one more thing to look at where there is enough already.
- **The dragonfly** (`src/darner.ts`) is what the void held in the shrine. It is in the main file, not the desert's, because it lives at its own
  ring at home as well. There it meets whoever comes near and goes through the ring first. It flies like one: it hangs still, then darts.
  It keeps out of the line of sight and always goes round the ship (`part`).
- The Sky Dragon has no such second place: home is Skyhenge set free, and it lives there already. Its ring starts a run in which it is still in chains.
- `npm test -- wells` opens every one of them.
