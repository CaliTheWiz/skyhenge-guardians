# The tunnels under the lava

At home there are two holes low down in the canyon's lava. Under them is a maze that ends in a great room below the volcano, where the Arrow's skin, the Redtail, flies free.
`src/warren.ts` runs it, and the head of each of its files says what is in it. It is not the lava tunnel of a first flight (`src/cave.ts`, docs/runs.md).

- **Nothing says that it is there.** No text, sign, list, count or empty place in a menu, not even once it has been found. `skinTask` says nothing for a skin that is `found`
  (`FROM` in `src/progress.ts`). What helps is there to be seen: each hole is the head of an old shaft, arches stand along the ways that lead to the room and along no others, and they are less
  broken the nearer they are to it.
- **Beating a level in the Arrow no longer wins its skin.** A save that has won it that way keeps it.
- **It is there at home only.** During a run the lava is whole, or a ship could leave the canyon with a boss after it.
- **The shape is a sum, not a mesh** (`src/burrow.ts`): capsules and a drum run together. What is drawn, what a ship bumps into and what the lens keeps out of all ask `out`, so they can't
  disagree. Ways pass over each other, so anything asked for a point needs its height too. To change the maze, change `PLACES`, `WAYS` and `WALLS` there; nothing else has numbers for it.
- **Built piece by piece while somebody is at home** (`Works` in `src/making.ts`), so that loading is no longer than before. Whoever dives straight in gets the rest at once, which is felt as
  one short stop. Keep each piece that `build` yields short.
- **Light is baked into the corners** (`glow` in `src/grotto.ts`): what comes off lava is kept apart from the rest, so that it can flicker. There are no lamps in the scene, since each one is
  paid for by every ship and stone in sight. A wall that is hit lights the rock round it through `BLAST`.
- **A wall has to look as if it could break, and answer every shot.** There are three kinds (`src/walls.ts`): fallen boulders, leaning basalt, and a carved seal before the
  room and at a few forks. All have real depth and fire behind them. Each shot tears pieces off where it struck and lets more of the fire through, until it bursts; its edge stays, glows and cools.
  A flat plate with glowing lines looked like a tile. Every ship's own gun takes one to two seconds. They stand again the next time the save is opened, so that the maze stays one.
- **A ship is held 9.5 m off a wall** (`STAND`), clear of what sticks out of it, and pieces fly slower toward the lens than away from it.
- **Ships fly slower in there** (`ease`), and rock never stops one: speed into it is turned along it, as in the lava tunnel.
- **Dead ends hold runes**, once each in a save, so that a wrong turn is worth something.
- **The room has a light of its own** (`hall`). `chill` in `src/world.ts` goes below nothing for it, which takes the canyon's shade off everything in there. It has to go there smoothly, or
  every ship turns blue for a moment in the door.
- **The shaft over the room is the way out and never a way in** (`gale` in `hold`), or anyone who dives into the crater would be in the room without having seen the maze.
- **The hawk is not caged.** It circles the room until a ship comes within 19 m, and then goes into the ship the way every skin that is found does (`src/joining.ts`); how a hawk does it is `STOOP`.
  It counts as won the moment that begins, whatever becomes of the ship after that.
- **A hole is held open by something somebody built** (`src/brink.ts`): a worn ring with stone feathers laid round it like the rays of a sun, as on the seal in front of the great room.
  A bare hole in lava makes no sense, since lava would close it. The ring has sunk and leans, so it takes no colour or light of its own to be noticed, and from far off it goes under in the glare.
- **The ring is felt as well as seen** (`lining`): its stones and the lava on them stand further in than the rock, and the lens would slip behind them.
- **Lava comes over the low side only, and only where the stones lie below the canyon's lava** (`TONGUES`, `GAPS`, `RING.lean`): it can't climb.
- **Lava that hangs is thick** (`src/ooze.ts`): tongues with real depth that creep half a metre a second, black along both sides, folded in the middle, with a rounded toe that slowly
  stretches. Drops that fell off it looked like beads. Bright, fast and thin, it reads as water. Every fall down here is one of these; the volcano's own are described in docs/ground.md.
- Teeth of rock stay out of the canyon and away from the walls (`dress`). A lava fall may only be where no way goes off (`FALLS`), or it hangs across the way.
