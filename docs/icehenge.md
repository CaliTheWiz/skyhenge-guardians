# Icehenge

The fourth world: a reef under a sea that froze over as it was, in the middle of a storm. A giant octopus did that, and it lives here, as every boss belongs in the place it holds.
**It is a reef and not the far north.** No polar animals, no icebergs adrift, no open water: whatever is there was a reef, and the cold is the octopus's. It is a hard place to be in, with a
blizzard that never stops, and nothing in it is pretty for its own sake.

It is played from end to end: the course over the ice, the fight with the octopus between the stones, the thaw, and the ride out on the great wave into a reef that one can go on flying about in. Freeing the octopus wins the Hammer
(`game.cleared('icehenge')` in `src/octofight.ts`). **It stays out of `HUNG` until its piece of the mirror really hangs there.** Its Hammer still has the older, smaller set of power-ups.

`game.go('icehenge')` in a test build goes there, `game.go('icehenge', { late: true })` straight to the fight, `{ free: true }` to the reef, and so does the preview's list of places.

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
`src/entrance.ts` is what the octopus does by that clock (`WHEN`): it knocks three times, five arms come through in ways of their own and go back, and then it bursts out turning, flies over the hole, lands beyond it, sets its arms
down one by one, shakes the sea off and
roars. **No two arms have the same moment or speed in any of that**: with all of them in one pose it looked like a figure on a lift, however high it jumped. Nobody gets nearer than `HOLD` until it is out.
**What is first seen there is drawn once long before that** (`unseen`, `rehearse` in `src/icehenge.ts`), one piece a frame and hidden by the snow. Otherwise a phone stands still for a quarter of a second just as it bursts out.

## The fight
`src/octofight.ts` is what comes after what (`stage`: fight, thaw, ride, free) and what is seen, heard and won. `src/beast.ts` is the octopus: one script for what it does with all of itself (`script`), and one for each arm that
is busy (`blows`), each a generator that is asked once a frame. That reads in the order in which it happens, and can be stopped anywhere (`cut`).

It builds up to one moment: the octopus comes free and the frozen wave breaks. Three parts (`part`), each in another place:
1. **Over the ice**, four of its arms carry a crystal (`CROWNED`). An arm that has come down beside the ship is stuck there for a moment (`stuck`), and its crystal breaks twice as fast. A free arm is coral red with blue rings, strikes at nobody, and lets the
   sun burn a hole through ink and ice (`src/sunpools.ts`), which is a way down and up later on. What is left of them may be on its far side: then one flies round it.
2. **Under it.** With the fourth arm gone it comes up round the ship and takes it down (`drag`). Three crystals stand on the reef there, and it hunts in the dark between them. One freezes as anywhere under the ice, so it takes a breath or two up in the sun.
3. **Over it again**, three crystals in its head, under ink (`head`). They lie open for some seconds after its largest moves, when it is out of breath (`tired`).

- **It never stands still.** It walks on arms that are really set down (`haul` in `src/kraken.ts`), and goes off under the ice every few moves to burst out somewhere else. It only looks heavy because its arms come after: each
  bone is pulled to where it ought to be by a spring (`flow`), softer toward the end, so no pose has to lead to the next.
- **It does not turn with the ship** (`mind` in `src/beast.ts`). Every three to eight seconds it looks where that is and turns there, or where it is going itself, each time at another speed. So one gets round to its side and behind
  it, where it takes some seconds to notice and strikes more rarely. A boss that always
  faces whoever flies round it has only one side. Its eyes follow at once. Only what it blows or spits needs its front (`front`).
- **It keeps away, and comes for its attacks.** Between them it goes to some place of its own far from the ship (`settle`). For a blow with its arms it ducks, lights up and runs up to about `REACH` (`close`), and afterwards it goes
  off again; every third move is one that works from afar. Always within reach, it gave nobody the time to look at it.
- **An arm bends like an arm.** No bone turns further from the one before than `flow` lets it, and the side with the suckers turns along with it, a little from bone to bone (`roll`). Without that an arm that swung about was wrung
  like a rag. As it leaves the body the way it grows, it has to be aimed a little past what it is to hit (`toward`).
- **It is drawn at `BULK` of its size**, so that all of it is in the picture from where one fights it. At full size there was only skin to be seen.
- **Every blow is announced**, by a shape, a sound and light in the arm that does it, for about a second, longer for the larger ones. Only an arm that strikes does harm (`hard`); one that just stands there pushes a ship aside.
- **They all follow the ship, and a roll or a boost loses them** for a little more than half a second (`slip`). So flying on is not enough, and the dodge always is. Whoever does it late enough to be brushed by it is paid in Flow.
- **The mark on the ship that says when to roll against a shot says it for the arms too** (`threat` in `src/beast.ts`, `danger` in `src/main.ts`), and BOOST lights up on a phone. A new blow has to say when it lands (`due`, or
  `comes` while it is on its way), and its script must
  really miss whoever rolls as soon as the mark is there: what it had aimed at goes over, under or behind the ship. An arm that touches the ship in the middle of a roll is thrown back, and its crystal takes some of that.
- **Rings and bombs** (`RINGS`, `BOMBS` in `src/octofight.ts`, `src/icerings.ts`) stand where its body hardly comes, five and three over the ice, three and two under it. A ring mends a little, fills half the boost and throws the
  ship on, and has its light back after 11 s. It is stones with nothing between
  them, so an arm swung through one pushes them apart and they come together again. Bombs are larger than at home, or nobody sees them from across the ring.
- **The night is never just dark**: the octopus shows in rings and eyes, and its rings flare twice before each blow.
- **Whoever loses the hull keeps what is done**, and each loss makes the next blows a little weaker and rarer (`mercy`).
- The ship is kept inside the stones while it lasts (`tight`), and the octopus never goes further than `ROOM` from the middle.
- `tests/octopilot.js` flies it in three grades. With the Arrow they need about five, six and nine minutes, and lose two, two or three, and four to seven hulls, without ever using a ring or a bomb. Keep it near that, and ask it
  again after changing any number there.

**The thaw** (`thaw`): the void runs out of it from between its eyes, the sky tears open, the ice goes under, and it floats, gathers itself and leaps: up across the view, once round, and down head first with its arms after it, where
the water is deep (`open`, `leap`, `swim` in `src/octofight.ts`). Only once it is under does the great wave come into view from far off behind (`src/breaker.ts`). It always gains on a ship, however fast
that is, or somebody in a hurry would never see it. The view turns to what matters by itself, slower than a thumb, and lets go as soon as one steers (`watch`). Nobody can lose the hull from there on.
**The ride**: one flies in the hollow of it, past ice that it has picked up. **The octopus swims ahead in the water of the wall**, on the side where that is thick enough for all of it (`wall` in `src/breaker.ts`), and the wall is
clear in front of it, so that it is seen whole (`within`). The outer side of the wave has to be drawn before the inner one for that. The wave has its body and its arms alike (`borne`): at its speed arms that follow on springs are
left behind. It comes up from below and leaves the same way. The
wave has its own speed, and what a ship does only says where in the hollow it is (`carry`); the view turns no further than `LOOKS`, as behind one there is nothing but the inside of the foam. When it has run out the octopus leaps, in
front of whoever comes out (`LEAP`).
**The water answers** (`src/splash.ts`): whatever of it goes through the surface at some speed throws up a crown and a column and sends off a swell, each arm a small one of its own (`wet`). In the free reef it leaps again now and
then, if somebody is near and the water is deep there.

**The reef**: a barrier reef, far more of it under the water than over it. The octopus lives there, at less than half the size it had with the void in it, and swims round one of the islands. Two portals on the islands lead home.
Flying in again later leads straight there, and a restart freezes it all again.
- **It is coral red with blue rings there** (`TONES` in `src/kraken.ts`): gold belongs to the scorpion. Now and then it takes on the colors of what it swims by, which spread over it from between its eyes, and then its own come back.
  A ship that comes close startles it, and its rings flash.
- **The floor is one function** (`raise` in `src/lagoon.ts`), baked into a table, and everything asks that table (`sand`, `reefy`): the ship, the plants, the fish, the sea's own colour and surf. An outer wall that falls away into
  blue, a back reef with channels and sand between, a
  blue hole, a jelly basin, and flats and islands that stand out of the sea. Two ways through it stay open: the wave's, where a ship comes down out of the ride, and the octopus's own round (`ROUND`), as it is too large for a reef one can see the bottom of.
- **Corals** (`src/corals.ts`) are planted in squares as a ship comes near, by what the place is: depth, slope, sand or reef. Each square stands in three degrees, and from afar only as lumps in the same colours. What is soft bends
  away from a ship, clams shut, eels draw in.
- **Fish** (`src/fishes.ts`): the computer's own chip moves the schools, and the graphics chip each fish in one. A school that is left behind comes up again ahead of the ship, in a place that suits its kind, and grows in from
  nothing so that none is seen to appear. That way few schools fill a reef
  of four kilometres. No mantas and no sea turtles: they are ship guardians, who live nowhere in the worlds.
- **Arches, tunnels, pillars and the drowned ring** (`src/caverns.ts`) are the only things down there that stop a ship, next to the floor.
- **Nobody freezes or runs out of air in it.** The freeze meter belongs to the ice.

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
The fight and the thaw draw less than the course does: 90 to 140 draws, and at most half a million triangles. The free reef takes 120 to 210 draws and 140,000 to 450,000 triangles, and the course about 330,000 to 750,000 triangles
in a picture, and 380,000 to 540,000 under the ice. Icicles, coral and stones are kept in lists along the way, and only those near the ship go to the graphics chip. Draw a new kind of
thing like that too. The near shape of a coral has ten thousand, so it is only used within 50 m, and under the ice within 24.

## To look at it
`node tests/frost.mjs` photographs it from fixed places (`FROST=walls,ring`, or `s:a:y:yaw:pitch:seconds` for any place, and `:1` after that for the ship's own lens, which one wants under the ice), and `node tests/frostfly.mjs`
while the test's pilot flies it, or films that.
`node tests/arms.mjs` photographs the octopus's arms at each place where they come through the ice (`ARMS=lash,9.1`: a kind, or a beat and which of its places), and `ARMS_FROM=ship` from where the ship is. `node tests/armplan.mjs` looks for such places.
