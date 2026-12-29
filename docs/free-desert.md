# The free desert

What Sandhenge is once the scorpion has been freed (`free` in `src/sand.ts`). It is the same place with the storm gone and nothing in it that
means any harm.

- **It is for looking round, not for doing next.** There is no clock, no goal and no message saying that it is free: the storm blowing off shows it.
  Nothing says what the ring, the claws or a well are for either. Working that out is what there is to do here, so each has to show it by how it looks.
- **You see it happen.** After the scorpion the picture goes to the dry hollow before the line, the storm lets go, and green runs outward from the
  ruin (`bloom`, `reach` in `src/oasis.ts`). The ship is held still for that: anything else moving in the picture pulls the eye off it.
  `bloom` begins the desert again, so it has to keep the race's place and time for the results.
- **The oasis is small** (`src/oasis.ts`, `src/pools.ts`): five pools with sand between them. One wide sheet of water reads as a sea, and what makes
  an oasis one is the sand round it. The race's banners begin where the green ends. The shape of the pools is one number for any spot, written
  once for shaders and once for the rest.
- **The race and the scorpion are begun from there by flying**, not from a menu. The gold ring on the line closes the storm in and lines you up
  without a break (`lineUp`). The shell the void had round the scorpion lies by the oasis, black and empty,
  its claws upright with the last of the storm between them (`src/husk.ts`), and through them is the chase. Scorpions shed their shell, so it can lie
  there while its owner walks by in its own colours, and nobody has to fight the one that lives here. Restart goes back to where one comes in.
- **Five old wells are hidden out there** (`src/wells.ts`), each shut in its own way, so finding one is a small thing to work out and not a pick-up:
  a crystal to shoot off, a drift to blow away by flying low and fast, a wheel that unscrews as one flies round it, a cap for a bomb, and in the
  great hall a hanging stone to shoot down. A new one should be opened by something a ship does anyway, and by something no other one uses.
- **What gives them away belongs to the desert**: white birds go round over those under the sky, and the one in the great hall is under the only
  stone that hangs there. There is no marker, no count and no distance on the screen. How many are open can be seen at the oasis, where each adds a
  jet of water round the ruin, and all five put a rainbow over it. That stands away from the sun, where a real one would, so it is seen flying back.
- An open well stays open in the save (`wells` in `src/progress.ts`), pays runes once, and goes on being of use: flying through its water fills the
  boost and gives a push.
- The wells are only there while the desert is free. In the race they would be one more thing to look at where there is enough already.
- **The ruin the water comes up in is a ring of old standing stones**, some still joined across the top. Nothing is kept in it: what there is to
  find is the place itself, and the one creature it belongs to.
- **The scorpion lives here** (`living` in `src/scorpion.ts`, `src/scorpionday.ts`). It goes a round of three places on the level sand between the pools,
  and basks with its tail laid round it, cleans one claw and then the other, drinks, and digs itself in for a nap: what real ones do, at its size.
  `ROUND` keeps it clear of the palms, the ruin and the water, which is worth measuring again if any of those move.
  - It takes notice. Whoever hovers near it is looked at with claws up, until it has seen enough; a shot sends it behind its claws for a moment. It
    never hurts anybody, nothing on it can be aimed at, and it isn't waiting for the player: there is nothing to do with it but watch.
  - Small desert flowers have grown where the crystals stood on its back.
  - After the win it comes up out of the sand as the green reaches it (`settle`, `up`).
- It plugs in like the rest of the world (`src/lands.ts`): `free` in `Entry` brings you there, `outro` is the picture between the win and the summary,
  and `stay` in `account` is the button that takes you on from there.
- `npm test -- wells` opens every one of them.
