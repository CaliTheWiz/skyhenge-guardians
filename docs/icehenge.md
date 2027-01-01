# Icehenge

The fourth world: a reef under a sea that froze over as it was, in the middle of a storm. A giant octopus did that, and it lives here, as every boss belongs in the place it holds.
**It is a reef and not the far north.** No polar animals, no icebergs adrift, no open water: whatever is there was a reef, and the cold is the octopus's. It is a hard place to be in, with a
blizzard that never stops, and nothing in it is pretty for its own sake.

**Only its first part is built**: the course over the ice up to where the octopus breaks out. It can be visited all the same: its portal opens once Starhenge is free, like any other. Past the octopus stands the way home (`last` in
`src/icehenge.ts`), ahead of whoever just flies on. **Nothing may call `beat('icehenge')`, and it stays out of `HUNG`, until there is a fight**, so a save doesn't know that anybody was there: it has neither the Hammer nor a piece of the
mirror from it, and the next portal stays shut. Once the fight is there, everybody has it still before them. The `icehenge` test goes in and out by the portals and compares the save.

`game.go('icehenge')` in a test build goes there, and so does the preview's list of places.

`src/icehenge.ts` is the world as `Land` asks for it, `src/icefield.ts` the place and everything in it that moves or stops a ship, `src/icework.ts` the shapes of the ice, `src/icelook.ts` its
sky, sea and ice as they are drawn.

## The course
- **A place is `s` metres along, `a` to the right of the middle and some way over the sea.** `middle` in `src/icefield.ts` says where the middle is, and `WAY` is the same sum for shaders. Change both.
- **It is open.** One flies over, under, round or through, 250 m to either side, and a wind turns back whoever goes further. Nothing marks the way but what stands along it. Driven snow hides what
  is more than about 500 m off, and what moves has to be nearer than that before it starts.
- **Each stretch asks for something else**: arches and the hollows of frozen waves, which fill up the boost; floes where bergs come up; walls with slabs that hang, topple and clap together; and the
  great wave (`src/icewave.ts`), 900 m of it, which froze as it broke: one flies along inside. A ring of stones is at the end.
- **Three gates, each held shut by crystals** set round a window of ice (`GATES`), and by one more under the ice for the second and the third (`SUNK` in `src/icedeep.ts`). What is left of a gate stays
  broken when the hull goes.
- **Whoever loses the hull goes on from the last of `STOPS`** in `src/icehenge.ts`, one behind each gate and one about halfway to the next. With gates alone one flew a minute and a half to get back.
- **Nothing moves without a word.** Cracks run out over the sea for 1.25 s before anything comes up, and what is about to fall shakes and sheds snow. All of it can be flown round after that, in the slowest ship.
- **What a ship runs into is what is drawn.** The ice is made as a distance field (`Mould`), which is meshed for the eye and asked for the way out (`gap`).

## Under the ice
`src/icedeep.ts`. Ice that is cracked through already lies in pairs along the way (`CRACKS`): swept clean, dark, with white cracks, and a pink glow where a crystal is below. Seven shots open one, and it stays open.
- **It is a dive with an end**: there are two holes to each, `cold` is full after 30 s, and then the hull goes. Up in the air it is gone in under four. That is the one gauge in the game that isn't the ship's, small
  and under the hull, and only there while it isn't empty. Frost grows over the edges of the picture as well, so that nobody has to look at it.
- **Getting out is easier than it looks.** Turned up near an open hole, a ship is drawn to the middle of it and lifted through (`hold` in `src/icefield.ts`), and nothing hangs close round one. Every ship needs about 8 s for a crystal
  and the way out at the next hole. Keep what stands on the ice off the 60 m before a crack as well, or shots at it end there.
- **It is nearly black.** `drowned` in `src/icelook.ts` is all the light there is: the ship's lamp, which looks where the ship looks, and daylight under an open hole, which is also how one finds out again. Every material
  there asks for the haze through `hazed`, which hands over to `drowned` as soon as the lens is under the ice (`uDeep`), so a new one needs nothing of its own.
- **Ship and lens are always on the same side of the ice** (`lens`, `below` in `src/icefield.ts`), and it is another picture from one frame to the next: the lens snaps, in a flash.
- **The sea is shut under every gate**, broken or not. Without that the dive would be a way round them.
- Nothing from above is drawn or moves while somebody is down there, and nothing from below while nobody is. What hangs there is only put in place for the four stretches there are (`DIVES`).

## The hunt
**Nobody sees the whole octopus before the fight.** What comes for a ship on the way is its arms, out of the ice in all sorts of places, so that it is as big as one thinks it is. The body is only drawn once it breaks out
at the ring, and the `icehenge` test checks that.

`src/stalker.ts` says what comes where (`BEATS`). **Every place is fixed, and was looked for**: an arm is as long as the course is wide, so wherever it comes by chance it ends up in a rock or behind one. `node tests/armplan.mjs` tries
places all along a stretch, and lists those where an arm has room, whoever flies there sees it, and what stands in its way can break; it also says how long the arm may be there (`long`). Most beats have two or three such places and take
one of them each time. Now and then it is only a knock that walks along beside the ship, and twice arms come feeling out of the dark under the ice.
They shrink back from the lamp, so they never quite have the ship and never lie across the lens.

`src/tentacles.ts` moves them. Seven ways (`Act`), which are told apart by where they come from and how they move: one stands up and bends down to look, one falls across the way, one whips low over the ice, a pair closes over it,
a row shoots up out of the way itself, one reaches out of a wall, and one gropes about below. **An arm is pushed out of its hole, end first** (`out`), and pulled back in: it never rises as a whole, which looked like something on a lift. Each of its
parts is a spring that follows a little after the one before it. What is not out yet is rolled up just behind the hole, or it would come out of the back of a thin wave. It can be flown into, and it lets go after seven shots.

**No arm goes through ice.** Each part of it asks what is there (`meet`). What is slender breaks altogether, whatever it stood on or carried with it: spires, stacks, pillars, blades, slabs, icicles (`FRAIL` in `src/shatter.ts`). Its
pieces are packed where it stood for an instant and then come down, those nearest to the blow first; they lie for some seconds, sink in, and only ever get knocked aside by a ship. What is as big as a house stays, loses splinters, and
pushes the arm out, so that it lies round it. Coral in the way breaks too. Going back to a gate, or on a new visit, all of it stands again. The `icehenge` test measures the room round every arm, at each place and in flight with every ship.

`src/icebreak.ts` is the ice it comes through, and there is no arm without it. It swells and cracks for about a second first, which is the warning. Then the pieces that fitted together come apart: the middle flies and lands flat, the
rim stays leaning round the arm as a crown, and the hole freezes over when it has gone. Five of these are enough for everything that is out at once.

`src/kraken.ts` is the body, and lends its arms (`lend`). `src/breakout.ts` is the end: it waits under the ring, the ice domes and splits, and it comes up with a ship in front of it, and never under one.

## What keeps the crystals
`src/nautili.ts`: void nautiluses that swim backwards by jets. They swell before they throw a ball of ink, which hangs in the air as a stain to fly round. Rolled through, it is torn up and a ball is thrown
back. Ink opens up close to the lens, as a screen full of black is nothing one can fly in.

## What is there
- **The reef stands in the ice** (`src/icecoral.ts`): thickets on the floes, and corals on every block and wall, which keep a little of their colour under the glaze. They are brittle. A ship goes straight
  through one, a shot breaks it, and neither does harm. Snow is plastered on the side the wind comes from (`BLOW`), on them as on the ice.
- **The reef is asleep under the ice** (`src/icereef.ts`), and that is what one is there to bring back: coral heads, shoals that scatter from the ship's shadow. Near a low ship it wakes and shows its colours. It is real
  geometry under a sea one can see through where the wind has swept it.
- **The sea is drawn before everything else one can see through** (`renderOrder` −5), and what glows under it before that (−6). Later than the sea it fails the depth test and is simply gone.
- **Stone turtles and marker stones** (`src/icestones.ts`) are all there is of the ones who were here before. The runes on the markers wake as a ship comes near.
- **Icicles and snow** (`src/icefall.ts`) come down from arches and waves as a ship goes under, or when it shoots them. They do no harm.

## What it costs
About 330,000 to 750,000 triangles in a picture, and 380,000 to 540,000 under the ice. Icicles, coral and stones are kept in lists along the way, and only those near the ship go to the graphics chip. Draw a new kind of
thing like that too. The near shape of a coral has ten thousand, so it is only used within 50 m, and under the ice within 24.

## To look at it
`node tests/frost.mjs` photographs it from fixed places (`FROST=walls,ring`, or `s:a:y:yaw:pitch:seconds` for any place, and `:1` after that for the ship's own lens, which one wants under the ice), and `node tests/frostfly.mjs` while the test's pilot flies it, or films that.
`node tests/arms.mjs` photographs the octopus's arms at each place where they come through the ice (`ARMS=lash,9.1`: a kind, or a beat and which of its places), and `ARMS_FROM=ship` from where the ship is. `node tests/armplan.mjs` looks for such places.
