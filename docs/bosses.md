# Bosses and enemies

## Bosses

- The first mini boss didn't suit the game's look. The Sky Dragon replaced it: a carved stone sky dragon that you free from
  its shackles rather than kill, and that comes back to help in the last fight.
- **The Sky Dragon has to look regal and captive at the same time.** The dragon is white
  marble, gold and turquoise, with runes of cool light running down it. What holds it belongs to the last boss and
  is its opposite: spiked collars and chains cut out of the void, which are near black with stars showing through,
  and carry the pink crystals you shoot. `src/dragonskin.ts` is its body, `src/dragon.ts` how the body moves,
  `src/shackles.ts` what holds it, `src/dragonfire.ts` its breath and lava, and `src/keeper.ts` decides what it does and where it
  can be hit.
- **It is one body, not a chain of parts.** The hide is a single skin drawn round a solid shape (`hide`, `nets` in
  `src/dragonskin.ts`) from nose to the blade at the tip of its tail, bent by one skeleton. A body assembled from rows of pieces
  showed every joint between them, however well each piece was made. `BUILD` is the trunk's outline.
- **Everything hangs from the chest.** `keeper.ts` moves and turns the chest and says what the moment calls for (`Drive`); the
  hips, neck, tail, wings and legs are each worked out from that, every frame, through springs. No part follows the path another
  part took: that read as a train on rails, and when the leader hesitated the rest piled up on it. No joint bends far and the neck
  and the tail each have a limit to their whole bend, so it cannot fold up into a ball wherever it is sent.
- **It settles a whole flight before it leaves, and then flies it** (`chart` in `src/keeper.ts`, `Course` and `judge` in
  `src/course.ts`). It draws a couple of hundred ways to a few places it could go, throws out those that pass too near rock or turn
  tighter than it can, and takes the best one to the end. Nothing decides again on the way. A creature steering by the moment can
  be caught between two wishes, and then it dithers.
- **Every move ends in another** (the modes in `src/keeper.ts`): under, rise, hold, cross, then dive back under, or land, climb,
  stand and spring off again. Lunge and breach end in the lava, a leap ends stuck in it, and a drop on its belly throws it back up. To check a change, fly long fights with nobody steering them and
  look for a mode that outstays its welcome, the head or tail coming near the chest, and the chest inside rock.
  - Freeing it has to end every one of them (`hurt`, `push`). One that falls through to the usual next move sends it back into its round of
    the canyon, and the run can never go on.
- **Its claws and its face carry the feeling.** Every toe has three joints on springs that don't match (`TOES`, `grip`), so a
  paw spreads wide while it winds up, clenches as it lets go, arches on rock, and kneads the air when it has nothing to do. The legs
  answer each stroke of the wings and every change of speed. The eyes have slits and lids, and find you before the head does;
  the brows, the lips and the jaw show what is coming. `tense` and `snap` in `Drive` run through all of it, from brow to claw.
- **Its material is its own, and a lean one.** Attacking, it comes close enough to fill half of an upright phone. In the patina that
  the island stone wears it was a third of the cost of drawing the picture, for moss, wear and baked light that never showed on it.
  The same goes for its fire: one wall of the cone is drawn, not both.
- **Under its collars it belongs to the void, and each one that breaks gives a part of it back** (`uCurse` in `src/dragonskin.ts`, `bewitch` in
  `src/dragon.ts`). Void spreads from every collar over the hide, down the legs and out along the wings, with veins running ahead of it, and what it
  hasn't reached is drained: ashen marble, dead gold, dull wings. When a collar goes, the void burns back along its edge and the colour
  returns to that part alone. So how far the fight has come can be read off the Dragon itself.
  - **Its eyes are the void's**: blank and cold white like the Titan's, set in black. At every collar it blinks and looks out of its own eyes for
    a second and a half before it is taken again, which says there is somebody in there to save. Free, it shuts them and opens them as itself.
  - **The front of its face stays bare.** Black all over, it lost its brow, lips and teeth, which are what show an attack coming.
  - The void in its hide is darker than in the chains and never pink, so that the crystals are the brightest thing on it. It is a cheaper void than `GL_VOID`: up close
    this fills half of an upright phone. The freed Dragon doesn't pay for it.
  - `node tests/curse.mjs` takes pictures of every step, and `CURSE_SIZE=390x844` as a phone sees it.
- Each collar pins down one part, so breaking it gives something back you can see. The last target is the tight collar at its neck,
  whose crystal stands up behind the head, between the horns, so that it shows over the brow when it faces you. A shackle
  round the face was tried and hid the face. When it bursts, the dragon's own gold crown stands up again
  and the ruff opens round its face. **The ruff stays clamped shut until then, even in attacks, and rests wide open ever
  after**: that is what fills the place of the crystal and shows it was held.
- **The chains are simulated, not animated** (`src/shackles.ts`). They hang from each collar to the next,
  lie over its body and whip when it lunges. **Every chain is fastened at both ends**: a trailing end says it already got
  away. When a collar breaks, its chains drop at both ends, so none is left hanging. Chains that ran out from the collars
  to something in the arena were tried too, and were clutter: linking ring to ring already says it is held.
  Shackles shaped like stone hands were tried and dropped: they read as part of the animal, not as something holding it.
- **Being set free has a beat of its own**: it draws itself up while the ruff unfolds from the top down each side, then is off.
  **It leaves through the volcano** (`escape`, laid out in `src/uprush.ts`): round to the door, in with its wings and legs held
  back, up at nearly twice its speed with one full spin in the vent and one out of it, and its wings thrown open over the crater. So the way you
  take next is the way you have just watched it take.
  - In the vent every part of it is laid along the vent's own middle line (`rail`, `thread`) instead of being swung by its springs, since it is about 100 m
    long in a tunnel that bends. `turns` works out which way its back faces, spins included, before it sets off.
  - The door, the vent and the crater are as wide as that needs (`DOOR`, `WAY` in `src/peak.ts`, `DRAFT` in `src/layout.ts`). The `vents` test measures
    its skin against the rock all the way.
  - The view turns gently after it while it is in sight, unless the player is turning the view.
- **Rock is solid to it** (`src/crags.ts`): flights are planned round the floor, the shelves and the pillars, and feet and tail are
  kept out of them. `near` measures to the pillars as they are drawn (`Collider.faces`), because the round shape used for
  hits stands a metre or two off, and a claw has to be seen to touch. Its wings are not kept out, because folding them round rock
  looked worse than letting a tip through.
- **It lands only on its own roosts** (`ROOSTS` in `src/layout.ts`, `roost` in `src/world.ts`), nine crags of basalt columns capped
  with cut stone, gold and runes. Landing wherever the ground allowed it gave some fine pictures and some poor ones. Each roost is
  set by hand with open lava to come in over, nothing low overhead and a clear view of it from all round. The five tall ones it climbs
  straight up in profile to you, so their upper half stands sheer: a stair of columns there kept its claws off the rock. The four
  broad ones it lands on at the edge and crosses on foot. It likes one you are already looking at, and not the one it was on last.
  A foot stays where it was put down until the body has gone past it.
- **Its head and the crystal stay under the clouds** (`ROOF` in `src/keeper.ts`), or its face, and the thing to shoot, would be hidden
  when it matters most. The tall roosts are 43 m for that reason, the neck stoops as it nears the roof, and for the rain of
  fire, which it calls down with its head thrown right back, it goes to a broad roost.
- **You can never see into it.** Its hide is drawn from outside only, which is cheaper, so every part has to be wound outward (the `vents`
  test checks) and the lens is moved out of its body when you fly right up to it (`clear` in `src/dragon.ts`).
- **A foot follows its shin** (`POINT` in `src/dragon.ts`), as far as an ankle bends. Aimed on its own it came out turned half round when the
  legs trailed in flight. In flight the back shins hang, so all four feet curl the same way; stretched straight out behind, the claws point at the sky.
- **It comes up a long way from where it went in** (`SWIM` in `src/keeper.ts`: 110 m, or 85 when it hunts), or 60 when
  it leaps at you), and you can follow it there by the lava alone. Nearer than that it looked as if it had only turned round.
- **It moves the lava, and the lava shows where it is** (`src/surge.ts`). Its back shoves up a hump that races along with bow waves off
  it and leaves a wake of bare lava that crusts over again; the hump stops, swells and cracks where it will come up; then a sheet of
  lava stands up round it and the rest pours off its wings and chin. It used to be a line of coloured sparks and rings, which marked
  the place and disturbed nothing.
  - **Only the lava's own colours.** Bare lava is gold and what is thrown up has dark skins on it, because gold and black are the
    two things that show against orange. The steep faces are shaded, or a wave has no shape.
  - It is the canyon's own lava pattern (`lavaAt` in `src/textures.ts`) carried by a mesh that lifts, so there is no seam where it starts.
  - What washes over the camera thins out, so the ship and what comes next stay in sight.
- **It goes in and comes up only through open lava** (`open` in `src/crags.ts`): 26 m clear all round of shore, stacks, vents, rings
  and shelves, which is room for all of it with its wings opening. If you add something to the canyon that is not a collider, add it there.
- **You see a landing and a take-off coming, and both have weight.** Landing, the wings are thrown up to brake, the legs reach, and the
  whole body falls the last of the way at once and sinks on its legs. Taking off, it crouches with its wings opening, then leaps on
  one downstroke. Dust and chips are lighter than the rock, or they can't be seen against it.
- Its shackles are the Titan's void and its crystals the Titan's crystal (`GL_VOID` and `gemMaterial` in `src/titan.ts`), so a
  change to those changes both bosses. The violet edge is there so a black chain can be read against black rock.
- **In the last fight the freed Dragon helps from about 200 m out**, circling and sending a stream of pale light into the
  boss. Close in, it hid the boss and got in the way of shots. The help itself (`allyStrike`) is worth what it was.
- **The Sky Dragon has no path.** It used to swim one fixed oval and fire from its brow, which made every fight the same
  and left most of the arena unused. Now it lives in the lava. Each time it comes up it rears, turns its head to you, does
  one thing from its mouth (sometimes two once it is angry), rests, then flies a long slow loop to other lava.
- Its moves (`MOVES` in `src/keeper.ts`) are drawn from a shuffled bag, never the same one twice running. The specials, a hunt
  from below and a rain of fire, join the bag once it is hurt. Each broken shackle brings out one special, in a set order (`owed`): the leap, the
  rain of fire, the hunt, the wave. It makes for another reach of the lava first,
  unless it leaps. So even a short fight shows most of what it can do.
- **It is harder by asking for more, not by hurting more.** Its health and what a hit costs are what they were. Three moves each want
  a different answer:
  - **The leap** (`ambush`, `lane`, `vault`): the hump races up in front of you, stops, and it comes out of it jaws first, low and flat. It is settled where it will
    go before it comes out, so get out of the way and it lands on its belly and sticks (`mired`) while the crust sets round it and it
    wrenches at it. That is the best opening in the fight. If it gets you it is loose again at once. If you have run too far to reach, it leaps where you were and
    sticks all the same, or running would never pay.
    Stuck, it hauls slowly, up and back, one long pull at a time, and hangs its head in between. It doesn't look round for you: you are behind it, where no
    neck reaches, and trying threw its head from side to side. For the same reason it looks where you are from its chest, not its mouth, while it rises past you.
  - **The scythe**: it draws its head right back to one side and swings its fire level across. Go over it or under it. Once it is angry
    it swings back at the height you went to.
  - **The wave**: it rears, folds its wings and drops on the lava, and a ring of lava as high as a house rolls out. Climb over it. Behind rock you are safe.
- **It has weight** (`FIERCE` in `src/keeper.ts`, `heft` in `Drive`). It gathers, strikes fast, and stops hard, with the wings beating quicker and the
  body dropping between strokes. Floating between moves at one easy speed made it look like a kite. Each broken shackle speeds it up a little (`tempo`).
  These numbers are only for the fight: the freed Dragon's day at home flies on the old, easier ones.
- **Its wings carry it, everywhere** (`stroke` in `src/dragon.ts`). Every stroke is a full one: down fast on open wings, which throws the chest up by about
  seven metres and shoves it along, and up again slower with the wrists folded, while it drops and loses speed. The neck takes up most of that, so its head stays
  steady, and the rest runs on down its tail. Flying along, it strokes at least three times until it is over its line, and only then opens its wings and
  sinks, until it has to work again. A small stroke that grew and shrank by itself, on a body that kept its height and speed, looked like a kite
  however well the wing itself moved: on something 100 m long, a metre up and down can't be seen.
  - The wings are 1.4 times the size they were first drawn at (`WIDE` in `src/dragonskin.ts`), about 137 m from tip to tip on a body 123 m long. Shorter than the
    body, they looked too small to lift it however they moved. At 1.25 that still showed, and at 1.55 they were all you saw of it. It draws them in where
    there is little room, most of all over the crater (`cross` in `src/keeper.ts`).
  - `effort` says how hard it works, not how big its strokes are: uphill it never glides, and well downhill it hardly strokes.
  - `node tests/wings.mjs` films it at home and in the fight. Judge it from the film.
- **No boss keeps its face to you all the time** (`src/regard.ts`). It looks where you are, comes round to there at a pace of its own, holds that, and only after a while looks
  again, so there is a way round behind it and the fight is not one long stare. That goes for the Dragon, the Titan and the scorpion; a new boss should do it too.
  The whale never faces anybody.
  - It strikes only at somebody in front of it (`aim` in each one's `TURN`), so its back is worth reaching. After a few seconds of that it has had enough, and each
    answers in its own way: the Dragon drops on the lava, or flies off, the Titan whips round with its cloak flying, the scorpion scuttles round. What falls from above or goes out all round still comes.
  - In an attack the Dragon's head does the aiming and its body need not follow. Body and head look at different times (`regard`, `peer`).
  - `npm test -- flank` flies round each of them and measures how long one is behind it.
- **Between attacks a boss keeps its distance, and it closes that to strike** (`ROOM`, `CLOSE` in `src/keeper.ts`, `BERTH` in `src/warden.ts`). The Dragon comes up about 90 m off, sweeps in
  for its breath, its scythe and its crescents, and backs off again. Out of breath or in the middle of an attack it hardly gives way, or a ship with a short reach would never get at it. Its flights pass
  at 50 to 100 m, since half of its wings is 70.
- Every attack has a wind-up you can read: a jaw dropping, a breath drawn in, the head pulled back, rings on the ground.
  The breath turns more slowly than any ship can fly across it.
- **There is always room to breathe.** After its attacks it hangs out of breath for two or three seconds (`winded`) and takes
  half as much again. Its flights (`chart`) pass near you, last 10 to 20 seconds, and carry no attack until the shackles are
  all gone: they are the time to chase it. Quicker, denser attacks made it a wall for anyone slower than the test pilot, so
  try a change here with a pilot that aims badly and doesn't dodge.
- It comes up only through `pools`: lava that is deep, open to the sky, and clear of rock stacks and speed rings.
- The test pilot frees it in 24 to 87 seconds in any ship and never loses one. One that aims badly, dodges nothing and ignores every
  warning takes from 90 to over 200, and now and then loses the Arrow. A person falls between the two.
- **The Titan hangs over the islands from the moment you reach them** (`WATCH` in `src/warden.ts`), and comes down when their last crystal breaks. So the one who
  has the sun is there to be seen all along, and the last fight is with somebody you know. It is higher than any ship flies, nothing can be done to it there, and its heart is dim for that.
  It keeps to the far side of the volcano from you and beside the column of heat, so you see it when you look in, and has cold light behind it, without which its armour is lost in the dark.
- **What it throws from there is rare and slow** (`src/hurl.ts`): the islands have enemies of their own. It holds each one up, and the place is marked from when it lets go, for a second and
  three quarters. Whoever keeps moving is not hit, and an island overhead stops it. It leaves you alone below the clouds. It throws a little more often as the crystals go.
- **A cord of light ties each crystal on the islands to its heart** (`src/tethers.ts`), so that what the crystals are for can be seen: they feed it, and it stays up there while they do.
  Light runs up the cord in gulps, and the heart lights up as they arrive. When a crystal breaks, its cord lets go at that end and lashes back up, and the Titan throws its head back.
  - **It is also how a crystal is found from far off**, which an upright beam did before. So a cord is never drawn thinner than
    can be seen on a phone from across the map, and it is pink at the crystal and violet further up: pink is where to shoot.
  - It leaves the crystal straight up and bends over to the Titan. Pulled straight, it went through the islands beside the low crystals. It touches nothing and hurts nobody.
  - All of them turn in to the heart from in front and meet there in one knot of light. Fastened each at a place of its own on the chest, they looked stuck on at random. The knot is cold
    and not pink, since the heart can't be shot up there.
- The Void Titan's four phases move around the whole map on purpose. The goal line under its health bar says where it went and what to break, and nothing more.

## The void

The Void Titan, its enemies and its crystals are one family, and its opposite is the Sky Dragon. `src/titan.ts` holds the
materials and the shapes they share.

- **Void is what they are made of.** Stone and gold are armour strapped round a dark full of stars, with nobody inside. The stars
  stay put as you fly past, so it looks like a hole into somewhere else and not a pattern on a surface. The Titan's cloak is
  void too, every crystal has some shut inside, and the ground round a crystal has worn through to it.
- **Void needs a bright edge.** It is a dark boss on a dark sky. The cold violet light along its rim and the
  burning hem of the cloak are what keep its outline readable, so check both before dimming either.
- **It must not look like the Shadow's bomb.** That is a small, true black ball with a bright spinning disc that bends the
  picture. This has stars, never spins, and never bends anything.
- **Its end is one of a kind**: it breaks into void and splinters that are drawn into the sealed portals. See [From the run to home](home.md#from-the-run-to-home).
- **Pink means shoot here.** On the Titan only the heart is a big bright pink. Its eyes and mouth are cold white for that
  reason. Under the eclipse the runes are violet and the lava red, and neither is pink. Closed doors and folded hands mean it can't be hurt; an open chest and open hands mean it can.
- **Its hands say what comes next:** folded over the heart while it is shielded, pointing along a beam, raised to call lances,
  drawn in before a volley, limp when it is stunned.
- **Three signs tie the family together:** the mask, the crown of horns, and the broken wheel. The sentinel is an eye in the wheel,
  the flanker the mask with wings, the turret a crowned head whose jaw drops to fire, and the brute carries the mask as a shield. A
  crystal sits in the crown (`src/crowned.ts`), in every world, so that whoever has broken one knows the next. The crown opens and loses plates as the crystal is hurt.
- **Only the Titan has hands.** A brute's arms end in blocks of stone, and nothing holds a crystal in a fist.
- Hit areas, health and timing are not tied to the models. The enemies are drawn a little larger than their carving so that
  they show at phone size.
- `node tests/titan.mjs` takes pictures of all of it, in every mood, into `shots/titan/`.
