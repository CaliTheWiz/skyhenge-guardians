# Home, prizes and upgrades

## Winning ships, skins and a home

`src/progress.ts` keeps what a save has won, `src/home.ts` builds the home, and the part of `src/main.ts` from `goHome` on flies it.

- **A new save starts with the Arrow and nothing else.** Beating a level wins a ship, so there is always a next thing to fly for. Skyhenge, the first
  one, wins the home and the way on instead.
  Beating any level in a ship wins that ship's skin (`skinTask` says so in words), except for the Arrow's and the Spark's, which are out in a world to be found (`skinFrom` in
  `src/progress.ts`, docs/warren.md). Nothing at home or in a menu hints at those two.
  Nothing is said of one won in a level, as a win already has the top of the screen.
  - **What is won is flown at once, not after the next portal**: a ship or a skin that a world gives is changed into a moment after it is freed (`cleared`), where nothing can go
    wrong with a ship nobody has flown yet. Only the Titan's win leaves the ship alone, since home comes up round it with everything on its stand. A skin found while home is there is put
    on its stand the same moment (`stock`), so go through `game.found`, which also says how it was won: `earn` turns down one that is won some other way, without a word.
  - **A skin that is found is picked up in flight** (`src/joining.ts`): it swirls round the ship, shrinks and goes in, and the ship is that creature from then on: whoever flies another goes over to the one it belongs to (`become` in `src/main.ts`). Each creature has its own way of coming (`Manner`).
- **Every ship is won from the boss of its own world, and nowhere else.** `LEVELS` lists the levels that can be played and the ship each one
  wins. The ships of worlds that are still to be built stay locked in new saves, and nothing is said of why. To add a world, put
  it in the list, and its ship can be won.
- **A ship that is won stays won** (`had`), whichever world wins it later on. The list is written at every win. A save without one is from when
  Skyhenge was the only world and won every ship, so if it had beaten that, it keeps them all (`early`). The `worlds` test opens such saves.
  Even when another save has everything: to start in the Arrow is where the way begins. Other ships are looked at in the collection and swapped at home.
- **Nothing a player had is taken away.** A save from before ships had to be won (`inUse`) keeps every ship and skin open for good (`all`).
  A ship won off the way was never in such a save, so it has to be won there too, or its level would have nothing to give the people who have played longest.
- **A ship or skin still to be won stays a mystery**, so that winning it is a surprise. On the menu a question mark of stone and gold stands where it would be
  (`src/riddle.ts`), the same one for all, and nothing says how it is won. Its shape, name, words, numbers, skin, drawing, color and light are held back, for screen readers too:
  the buttons say Locked and have a question mark. `hides` in `src/menu.ts` decides, by what the save on show has won. Flat dark outlines were dropped: they gave away
  that a skin is a hawk or a dragon. Anything new that names or draws a ship has to ask first. The Start button of a locked ship is dimmed.
- **Skyhenge itself is the home**, not a new place: the islands you fought over, quiet, with the freed Dragon going about its day. It opens when the
  Void Titan is beaten, and the button beside the ship then says Fly home. Continue on the main menu goes there too when no run is kept.
- **The way home is flown, not pressed** (`src/homeward.ts`). Every place that is calm has a ring with a teal light in it, and home's islands behind it at evening: Skyhenge's canyon and islands beside the start
  of a run, the desert after a won race and at the oasis, and the fox's wood once the fox is free. Inside a race or a fight there is none, since leaving that is what the pause menu's Main menu is for, and home opens from there.
  - It is the one ring everywhere, so knowing it once is knowing it. Its color is no other portal's, and the runes on it say what it is.
  - **It stands on a piece of home** (`src/altar.ts`): a round floor, obelisks, columns, two gates of the henge, cypresses, and turf and flowers that have spread out of it over that world's ground until they give out. It is what the islands
    at home do for the other worlds, the other way round. There is one altar as there is one ring. All of it is copies of a few stones, set down on whatever ground a place says it has (`Bed`), so a new place costs a few numbers. Where there is only
    air it brings a torn-out rock with it, in that world's color. The way through is kept clear to both sides, and the stones stop a ship.
  - Its view is always painted and in focus, however far off one is, unlike the portals at home: what is in it is the only thing that says where it goes. The light of that evening falls out of it on the altar, or nothing of it could be seen in the dark worlds.
  - Nothing else that glows stands upright near it. A beam over a crystal, seen past the ring, looks like the ring's own and says that something is there that isn't. So no
    crystal of the void has one, neither past the desert's gate nor in the canyon: their pink light, the ground gone bad and their guards show them.
  - It is always there to be found without being in the way: beside the line one flies, never on it. The `homeward` test checks that every place has one, and that nobody can get stuck without.
  - Going home keeps the run's place, just as quitting does, and the portal then goes on with that run if you are in the ship it was
    flown in. Without that, a trip to the forge would cost the run. In any other ship the portal starts a new one, and Restart always does.
- **At home there is no score, and nothing hurts**, so there is nothing to lose by trying things. A hit is still
  felt (`whole` in `src/entities.ts`), or sending shots back could not be practised. The stone fliers are there for that, and nothing shoots at anybody who has not woken them.
- It must leave the run alone: no checkpoint comes from it, and a kept run is still there afterwards.
- **The ships have an island of their own, built for them** (`FLEET` and `BERTHS` in `src/layout.ts`, `src/moorings.ts`). They lie side by side in one wide arc, all at one height, in the order they are
  won (`ORDER` in `src/home.ts`). A spiral over the grass was there before: from any side some ships hung behind others, and there was no telling where the next one would go.
  - **It is an open fan seen from where you come in.** A paved way runs to each ship from a round floor at the front edge, with the ship's own light in it, so picking a ship is picking a way.
    Each can be flown into at full speed straight along its way, and on over the step behind, which the `home` test does. Whatever is put there has to stay out of those lines.
  - **There are eleven places.** Six in front, and five on the step behind, seen through the gaps between the ones in front, filled from the middle outward. A new ship takes the next by itself.
    Nothing marks an empty place, or it would say that something is missing. For more than eleven, add to `BERTHS`.
  - **They float low**, 10 m over the ground. High over the stones they read as something else in the sky. Each is drawn as large as its place has room for (`room`), since hulls differ a lot.
  - **Old stone gates stand at the back** (`GATES` in `src/moorings.ts`), three of them and a single stone at either end, rough and out of true like the ring Skyhenge is named after. The ways out of all
    the places go through one or between two, so they are flown through and not round. Two great carved wings stood there before. On their posts they had nothing to do with the rest of home, and from where
    you come in they looked like paddles and hid part of Starhenge's portal. Keep whatever stands there lower than that portal.
  - The runes on them are added after the island's light is worked out. When theirs fell on the stones, those turned all teal.
  - The gates, the wall and the ways are there in a run too, without the lights. What a run lacks is only the ships and what they float over.
  - The place you hit is flatter than it is wide. One pass takes one ship (`calm`). The ship you are heading for lights up its seat and its way.
- **Fly through a ship to take it**, without stopping. A ring under each to fly through was tried and dropped: the ship is the plainer target. They are the real hulls, lent by the skiff (`line`, `clear`), so
  they wear their skins and move. Every one has to be back before `setChassis` or a run; `reset` sees to it.
- **Each world has an island of its own at home, with a great ring in the middle of it** (`PORTALS` in `src/layout.ts`, `LEADS` in
  `src/home.ts`). They are cut like the Sun Gate, broken crown and all. Each shows the world
  behind it (see [What is behind the portals](#what-is-behind-the-portals)). Worlds still to be made have no name on screen. A shut one is solid,
  and grown over by the void.
  In a run all of them stand there sealed (see [From the run to home](#from-the-run-to-home)).
- **Skyhenge is begun again from a shard of the Titan's crystal, not a portal** (`Encore` in `src/encore.ts`, `AGAIN` in `src/layout.ts`, `encore` in `src/main.ts`). A portal shows another
  place and leads there, but this is the same place, so nothing about it is a ring, there is no tunnel behind it and nothing on it to seal. It belongs to Skyhenge: its foe's crystal, its
  carved stones and its eclipse. Other worlds that can be begun again get a thing of their own.
  - It is driven into the rock where the Sun Gate stands in a run, rooted and not afloat, since most else at home floats. The gate itself is gone at home (`fell` in `src/world.ts`), with all
    of it that can be run into.
  - The eclipse is small and shut up in the head of the shard, so that the whole of it is one thing. It is part of the crystal's own shader (`within` of `gemMaterial`), seen through each
    facet as that bends the view, and can't show outside the crystal.
  - It asks before it takes you in, in the same card as the tutorial's obelisk (`offer` in `src/main.ts`), as the crater is a place to fly through. Only a yes makes the sky go dark round you
    while you still fly (`dusk`), and then the run begins. `met` answers once, then not until you have been away.
  - During a run and on the menu of a save without a home it isn't there, as there is nothing to do again, and the gate is. When the Titan falls the gate sinks and the shard breaks up
    through the rock in its place.
  - A kept run goes on from it.
- **Each portal stands higher than the one before**, on alternate sides of the sky, so the way up through the worlds can be seen from
  where you come in. The highest island has the last one, for the final boss, with a stone set in the ring for every world, lit as each is won.
  To change the order of the worlds, reorder `LEADS` and `RUNES` in `src/home.ts` and `VISTAS` in `src/vistas.ts` and leave the rings where they are.
  What the sheets and the passage draw for each goes by the world (`grain` in `LOOKS`, `src/portals.ts`), not by its place in that order.
- **Nothing stands in a portal's way, from in front or behind** (`inTheWay` in `src/world.ts`, `clear` in `src/pickups.ts`, and the `home` test).
  Obelisks that did are set up on either side of it, in runs too, since the islands are the same ones. Columns, trees and banners there are left out. Jars,
  shells and charges there are only put away at home.
- A portal opens by itself once its level is in `LEVELS` and every level before it is won. `go` in `src/main.ts` starts the level. See [Adding a world](worlds.md).
- **A level marked `aside` in `LEVELS` is off the way.** It wins a ship but has no portal and is not one of the worlds the next portal waits for
  (`WAY`), so nobody has to find it to go on.
- **You come home out of the portal of the world you left** (`outOf` in `src/home.ts`, `level` in `src/main.ts`), so you know where you are. From Skyhenge you
  arrive over the southern shore, with every portal in view.
- The island furthest back belongs to the fox (`DEN` in `src/layout.ts`). See the next part.
- **Where you come in is kept clear.** The ships are on the western island, the forge is across from them in the middle of the eastern one (`FORGE` in `src/layout.ts`), and what
  there is to practise on, the gongs and the stone fliers, is by the back island on the right. All of it in the first view was too much at once.
- **Home is the same place as Skyhenge, without what only a run needs** (`calm` in `src/world.ts`). Its islands, old stones, trees, flags, water, light and colors are what
  make it that place, so home and the level have the same ones, and nothing is added at one that the other does not have. What goes at home is what fills the
  open air between you and the portals: the speed rings, the turning gates and the hanging rocks. What a run lacks is the ships, the forge, the obelisk, the stone fliers and the gongs, until it is won. Charges, shells and jars stay only by the gongs (`idle`). What is
  put away is not solid and gives nothing, or you would run into things you can't see. A run gets all of it back, which the `home` test checks. Anything new
  that belongs to a run and hangs in the open air above the clouds should go through `calm` too. Judge a change here next to a picture of how it was.
- **The level has little in the open air as well, so that what is there means something.** The speed rings up there are one climb round the volcano (`LAPS` in
  `src/layout.ts`) and two more between islands in the sky (`SPANS`), and they give more than when every pair of islands had one. A gap the climb already goes
  through gets no second ring: rings close together at different angles look like a heap, and nobody can tell which comes next. Two turning gates are left. No rock hangs where
  there is something to fight, or on the way from ring to ring (`shards` in `src/volcano.ts`). Two empty islands that hung in front of portals are gone for good
  (`GONE`): the map is still dealt with them, because everything else on it is dealt from the same numbers and would move.
- **Speed rings are two ways round the volcano** (`LAPS` in `src/layout.ts`). Over the clouds they climb once and a half round it, from low in the south to over the
  highest island, so they take you somewhere: following them is a way to the top. Round the mountain's foot they are a lap without an end. Both rise,
  dip and swing in and out a little, because on one flat circle there is nothing to do but hold the turn. Every ring faces along the way from the one before it to
  the one after; rings that faced along the old rivers were up to 84 degrees off and could not be flown one after another. After moving any, run `rings`: it
  flies both, both ways, in every ship on boost, and measures the slope and the clear air from ring to ring.
- **The mountain's foot is hollow under its bulge.** `Peak.height` reads the top of the rock over a point, and between the bulge and the foot it gives a
  height in the open air. `World.ground` therefore asks whether there is rock just under it. Without that, ships close to the foot hit a ledge nobody could see.
- **The tutorial's obelisk has an island to itself** (`src/primer.ts`, `PRIMER` in `src/layout.ts`), at the back on the left, where it can be seen from where you
  come in. It is black with lava in its runes, so it is told apart from the pale ones and says where it leads. Flying up to it is enough, as with
  the ships and the forge, but it asks before it takes you away from home.
- **Where the ship you are in belongs, its other look stands** (`reskin` in `src/main.ts`). Fly through that to change: the stone breaks off and the
  creature is underneath, or closes up again. A place you went through does nothing more until you have been 27 m away (`spent`), or a slow pass would
  count twice. The creature of every skin that is won circles its ship as a small light. Until then that seat is bare.
- **Of a ship still to be won there is only the bare seat** (`empty`), with no name and no light of its own. Nothing is said when you fly up to it. The seats stay, because the ways laid to them would lead nowhere without.
- **A ship won off the way isn't there at all until it is won** (`secret`): no seat and no line, so nothing among the ships says that something is missing.
- What you can do shows as one line at the top, only when you are near and facing it.
- **The gongs hang off the outer side of that island**, away from the volcano (`GONGS` in `src/home.ts`). In the gap between the two they were in front of everything there is to look
  at. The freed Dragon goes past them on that side too (`GONGS` in `src/dragonday.ts`), so move both. What is within 60 m of a gong keeps its charges, shells and jars.
- **The stone fliers wake when they are shot, and only then** (`src/flock.ts`, `FLOCK` in `src/layout.ts`): two flankers and a sentinel, the same ones as in a run, asleep on three broken columns.
  - A fight has to be asked for. They used to wake as you flew up to them, and whoever only went by on the way to a gong had three fliers after them. It takes eight shots or a bomb to any one of them, and
    the cracks close again after a pause, so a stray shot doesn't do it either. Then all three wake, the one that was shot first.
  - They are statues of what comes out of them, their eyes smoulder in the pink that says shoot here, and the sights and T find them like a gong, so no line has to say what they are for. Pale stone and
    violet runes keep them apart from the rings of light, the black obelisk and the forge, which all take you somewhere.
  - Once all are down they grow back in stone after a few seconds and can be shot at again. If you go far off they give up.
  - Their shots are felt and cost nothing. They pay no runes, or the forge could be paid for without playing a level. While they are up, T and the double tap turn to them before the gongs.
  - They have the very middle of the island. The Dragon used to lie down there and doesn't any more (`LAIRS`), and the fox runs past behind them (`TRACK`). The trees still keep off the grass where it lay (`LAWNS`).
- Gongs are bronze, never pink: pink is danger. One that is struck swings and rings lower as it gets near breaking. The great one takes a bomb.
- `gong`, `boardShip` and `wakeSkin` in `src/audio.ts` have not been heard by anyone yet.

## From the run to home

`turnHome` and `turning` in `src/main.ts`, `src/dawn.ts`, and `seal`, `arise` and `burst` in `src/home.ts`.

- **A run is flown over home itself.** Every ring stands there from the first moment, in its place and as solid as at home, so the place you win is one you
  already know, and winning has only to change it. Until then all are sealed, whatever the save has won: an open one in a run reads as a way out of it.
  The Sun Gate stays the plain gate it is, with no way through (`cross`).
- **When the Titan falls nothing loads and no screen comes up.** Time runs slow over the fall and is back within two seconds, and you fly on in the same spot. A ring of
  light runs out from where it fell (`Dawn`), the sun comes back, and each thing changes as the light gets to it: speed rings burst, rocks drop, the ships, the forge and the obelisk come up out of the
  ground, and the Sun Gate goes down and the shard comes up. Then the portals this save has reached burst open one after another, and the view turns to the first of them for as long as nobody turns it.
  The bursting waits while you are below the clouds, where it can't be seen, and until all of the Titan is in (`fleeing`).
- **The Titan shatters, and what it was flees into the sealed rings** (`src/exodus.ts`): back to the worlds it still holds. Nothing falls, since wreckage on the ground says that it is
  over for good. The void inside it goes first, in long torn streams, then the armour a ring at a time, a hand to each side and the head last, up into the highest ring, where the last fight
  will be. Each ring takes it in: its lid flares, its irons are wrenched. The first ring to burst open is then seen to be the next place to go after it.
  All of it follows from the time since the blow, so it always takes the same few seconds.
- **What is left when it is over has to be exactly what `goHome` makes.** The `ending` test compares the two. So anything new that is at home and not in a run, or the other way
  round, hands over a `Turn`: where it is, how long it takes and how far along it is. Leaving half way is safe, because `reset` ends it.
- **No moment there may hide any building.** The fox and the hull of the skin about to be won are made ahead (`furnish`), one for each picture of the menu, or one every 0.4 seconds of the
  last fight for whoever left the menu at once. All in one go they cost a third of a second on a slow machine, at the very moment everybody is looking.
- **A crystal, shell, barrel or charge that would stand in a sealed ring's way is moved aside** (`ASIDE` in `src/layout.ts`), and nothing is taken out of the lists the map is dealt with, or all of the map would shift.
- **The score and what was won stand over the view for eight seconds** (`won` in `hud`), where messages go, and the next message takes their place.

## The planet below

`src/planet.ts`, with where each land lies in `LAND` (`src/layout.ts`).

- **Home is the top of the tallest volcano of one planet, and the worlds are places on that planet.** It ties the portals together without a word: each land lies about where its portal
  is, seen from the middle, so what you see out there is what you fly into. Starhenge is the space above, so it has no land: it hangs in the sky instead (see below). The last world isn't on it either.
- **The void lies on each land it still holds, and lets go when that world is freed.** When you come home from winning one, it waits a moment, so that the view is there, and then shrinks
  away over some seconds (`hold`). It is progress to look at, with no list and no text.
- **It has to stay calm.** Nothing on it moves or blinks, there is nothing to fly to, and from where you arrive the islands hide most of it. It opens out as you climb.
  The clouds round home stay, and end in torn edges past the canyon's walls. The volcano looks as it did.
- **It is only at home, and in the menu of a save that has one.** `uBelow` is 0 everywhere else, and then every shader does what it did before. In a run the clouds are shut: the sky has been taken, and
  the view is part of what winning gives back. They draw apart as the run turns into home (`dawn`), and close while you dive under them, because the sealed canyon must not have holes in its lid.
- **The clouds never open over the canyon** (`RIM_ROCK`). Its rock past that line is left out, or its square corners would show in the gaps.
- **It is a picture, drawn by the sky's shader where nothing stands in front.** So it costs no shapes. The ground is painted once, in strips while the game loads, onto two pictures laid out in rings round the
  mountain. Working it out in every picture made drawing up to a sixth slower, and dots of it flickered at the horizon. A save with no home yet doesn't wait for it: it is painted during its first run.
- **The horizon drops faster with height than it really would**, or it would not look round from as low as a ship flies. The land itself doesn't move, or it would seem to slide.
- The haze is thinner at home, or the far islands fade into a grey that the planet doesn't have.
- To put a new world on it, give it a line in `LAND` in the direction of its portal, and its ground a colour in `src/planet.ts`.

## The worlds in each other's sky

`src/afar.ts`, with the place in the sky in `AFAR` (`src/layout.ts`). Starhenge's world hangs over Skyhenge, at home and in a run, and home's planet hangs over Starhenge, so that the two read as one place under one sun.

- **They lie straight across from one another.** What is one way from here is the other way from there, and the sun is the same way from both (`SUN`). Move one and the other moves with it.
- **Starhenge's world is in the gap between the islands that is open from where you come home to**, upright and sideways. That is near the sun, so it would only be a thin sickle. Its light is brought round to the side, just far enough that a good third of it is night. Further round it looks like a flat disc.
- **It is the world that one flies to:** the same lands and seas, from the same numbers (`PERM`, `rise`), and the same ring in gold and blue. It has its storm until the whale is free, and loses it while you watch, like the void its lands. Change `rise` in `src/globe.ts` and change it there.
- **Its ring is tipped for depth.** As it is there, it would lie open round the ball from here without ever crossing it. In the sky it is nearly edge on and comes closer in, so that it goes behind the ball and before it, with the
  ball's shadow on the ring and the ring's on the ball (`TIP`, `RING`). The storm's belts lie along it.
- **In a run it is there too, as a dark thing in the eclipse**, often with the Titan in front of it. It hides under the clouds like all of the sky, and the desert and the wood don't have it.
- **Home's planet is the ground of `src/planet.ts` laid round a ball**, seven times as large as it is from home, or the lands would be dots. The volcano is in the middle, with its clouds. Past the edge of that picture the ground goes on turned inside out, where nobody can tell.
- **While the whale has the stars little more than its edge shows**, so that it comes back with them.
- **The sun has one face and one glow for both** (`GL_SUN`). From space it is smaller and sharper, as there is no air before it.
- **Both are painted once and are one look each after that.** Worked out in every picture they would cost a phone dearly. Home's planet is only painted again when one more land has been let go of. What paints them counts its noise in loops (`four` in `src/afar.ts`): written out, that one shader took nearly as long to build as the rest of the game together.

## The passage

`src/passage.ts`, run by `depart`, `pass` and `emerge` in `src/main.ts`.

- **Behind a portal lies a tunnel of light, and it is there to hide the building of the next world.** The first way into the desert takes seconds to get ready. A still picture, a bar or a
  black screen would say so; a tunnel that you fly through doesn't. It lasts as long as it has to, at least `LEAST` seconds, or `BRISK` if there is nothing to wait for.
- **Nothing is ever cut to.** The view in the portal fills the picture as you touch it, is flung away down the tunnel and hangs at its far end, and at last comes back and turns to light.
  The world comes out of the same light (`PALE`). That moment is the only one in which something slow may be done in one go, since nothing on the screen moves.
- **Each world has its own**: the colours of its portal's rim, and its own thing in the light, such as sand in streaks, cracks in ice or panes of broken sky. The rings of carved stone are the same everywhere.
- **You still fly.** The ship leans and moves with the stick, but nothing can be hit and nothing is written there. Pushing ahead hardly moves it, because nearly everyone comes in with the stick held forward.
- It is drawn on a layer of its own, and the lens looks at nothing else, so home isn't drawn at the same time.
- With reduced motion it drifts, and the lens doesn't widen.
- The way home through a ring has one too, a short one, as it is the same thing seen from the other side. From the menus it has none.

## What is behind the portals

`src/vistas.ts` paints one still view of each world, and `src/portals.ts` hangs them in the rings and does everything that moves.

- **A view is a real scene, worked out ray by ray, once.** It takes far too long to do for every picture, so it is done in the first
  second or two at home, a strip for each picture of the game, and kept on a page of the graphics chip. After that a portal only looks
  its view up, which costs no more than the flat painted ones it replaced. A player who never comes home pays nothing.
- **Every world has the same ring of standing stones in it**, in its own weather. That is what ties seven very different places to one game.
- **The views show the place and nothing else**: no boss, no creature, no hint of how a level plays, since those are settled when the level is made.
  To change one, change its piece of `VIEWS`. Nothing else depends on what is in it.
- **How it is bent** is borrowed from how a short passage between two places is worked out to look: the far side whole in the middle, squeezed together
  toward the rim, with a thin second image at the very edge, and only a little of it, because much more turns the picture to soup.
- **It has depth.** Each view also keeps how far off things are, so near stones stay with the ring as you fly past and the sky behind follows you.
- **It clears as you come close**, from the middle out. From far away it is a soft patch of that world's colour, which is what tells the portals apart
  from where you come in, so no two may have the same colour. The `home` test checks that.
- **Rings run out from the middle** through the picture, and from wherever a shut one is touched. The last portal has level waves instead, up and down
  from its middle line, because what is behind it is one land hung over another. It is another dimension and no part of space: no stars, no sun and
  no black hole, which are Starhenge's. In the same way pale blue is the ice's alone, and the storm is black cloud and pale yellow fire. The ring, the
  view and the island of a world share these colours, so change them together.
- **An open portal and a sealed one are told apart by looking, from right across the sky, and nothing on screen says it.** A sealed one is the void's:
  the void turning in the hole where the view should be, soaked into the stone and smoking off it, crystals grown out past the edge so that its very
  outline is broken, its runes gone out. Four cuffs are clamped over the stone, chained to a lock in the middle. They are the irons the Sky Dragon wears, from the same
  pieces (`src/shackles.ts`), so one look says whose work it is. The crystals are violet, never pink, as there is nothing there to shoot. An open
  one pours light: a blazing edge, a halo and rings of light well past the stone, shafts on their way out, its runes burning. Both are in `src/seals.ts`.
- **The halo is weaker the closer you are** (`vFar`), because from near by it is the view that should be seen, and light added on top washes it out.
- **A portal won since you were last home is sealed as you arrive, right ahead of you, and then bursts open** (`due`, `release`). Until it has, it is solid.
  A save that is opened again shows it open straight away. After a run every portal the save has reached does that, one by one.
- Each world has its own light along the stone (`band`) and its own motes (`MOVE`, `TINT`): embers, sand, snowflakes, rain, leaves, stars, splinters.
  All the motes are one draw, worked out in the shader from a few numbers each was dealt.
- The game's glow and film curve lift bright colours a long way, so a view goes in darker and richer than it should come out. Judge one in the
  game and never by itself.
- In test builds the views are painted small, or every test that goes home would wait for them. Add `?fine` to the address for the real size.
- **The way into the fox's wood shows its view too, but is no ring**: it is broken air, drawn by `src/crack.ts` ([The fox](fox.md)). Here it only has its motes and its page. Its view is the
  one that does show its creature: the fight there is settled, and by then you have met the fox. It is painted only when the fox first bows to you (`late`), since most visits never see it.

## The islands the rings stand on

- **Each world comes through its ring onto the island**, so that you can tell where a ring leads before you look into it, and so that the void's hold on that
  world can be seen from outside. `src/seep.ts` has the ground, `src/overgrowth.ts` what stands on it and blows over it, and `src/tokens.ts` the shapes.
- **All six rings have it.** Sandhenge has sand, palms and a pool; Starhenge a dark ground full of stars, with orbits drawn on it and rock and ice afloat;
  Icehenge snow, ice, spikes and icicles; Wildhenge moss, great roots, vines and flowers bigger than a ship; Stormhenge scorched wet stone, rods, and a cloud
  that strikes them; the last one pale stone come apart in plates
  with the void's light between them, spires that hang point to point over their own likeness, and rain that falls up. A world that is not designed yet gets only
  its weather and its ground, no creature and nothing that tells a story, so that nothing here has to be taken back when it is.
- **It takes half of the island at the most.** It is strongest at the stones and thins out into parched grass. The isles have to stay one family, and what is
  strange about one only shows against what is not. The `home` test measures it.
- **It is there whether the ring is open or sealed.** Sealed, the place is still known by its shapes, but it is dead: ash in place of colour, nothing moving, dead
  plants, the pool gone over to the void, and the same crystals and the same dark as on the ring itself lying over it. Open, all of it moves: sand runs over
  the ground, palms sway, the ring shines on what is in front of it.
- **It goes by the seal and by nothing else** (`Overgrowth.update`). `Seals.set` changes the ground at once, both ways. When a seal bursts the void burns
  off outward from the ring in under three seconds (`LONG`), and what the edge of the fire passes comes to life. A seal with a `soak` below 1 is only now being shut: the void has got that far out from the ring.
- **How far out a spot is** is worked out by `seepAt`, once here and once in the shaders. Change both together.
- What stands there is kept out of the way in to the ring, front and back, and big crystals only grow at its feet and to the sides.
- Nothing here may take a number from the map's own row (see [ground](ground.md)), and sand and snow are only heaped up once the map is laid out.
- **Lightning is a double flash every two to six seconds**, never a flicker that goes on, which is hard on the eyes. It lights the ground and the cloud from
  one number (`FLASH`), and costs no lamp.
- **From far off only the big things are drawn**, and weather only falls near the ship. The ground costs the same for every island: one patch in the turf's own shader.

## Runes and upgrades

`src/upgrades.ts` has the upgrades, their prices and what beating things pays; `src/ways.ts` what the held Dive and the powers do in flight, `src/quills.ts`, `src/swoop.ts` and `src/stoop.ts` what the Arrow's gun, bomb and boost turn into, `src/volts.ts`, `src/dynamo.ts` and `src/tracer.ts` what the Spark's turn into, `src/chain.ts` its Dart, which is the same in every Spark, `src/gloom.ts`, `src/haunt.ts` and `src/prowl.ts` what the Shadow's turn into, `src/shades.ts` what every Shadow has, and `src/scoops.ts`, `src/tempest.ts` and `src/funnel.ts` what the Halo's turn into; `src/fittings.ts` how upgrades
show on a ship, `src/arrowworks.ts` what the Arrow wears and `src/sunhawk.ts` what its skin does, `src/sparkworks.ts` and `src/stormwing.ts` the same for the Spark, `src/nightworks.ts` and `src/abysswing.ts` for the Shadow, and `src/riggings.ts` and `src/mothcourt.ts` for the Halo. `src/runes.ts` draws the runes that fly in, `src/forge.ts`
is the forge's screen, and the forge itself is the great obelisk in `src/obelisk.ts`. `game.up(id)` gives an upgrade's number as it stands.

- **Runes come from play only**: enemies, crystals, bosses and secrets. Nothing here can be bought with money. Ships are won, not bought;
  runes only make the ones you have better.
- **A phone shows the forge's screen whole, with nothing to scroll**, so that every price and level can be compared at a glance. Upright, the title and the count
  share a line; on its side, Done goes up beside them and the kinds stand in a column beside the paths. The card can still scroll, for a screen smaller than any
  iPhone in the `layout` test, which fails if one of those has to.
- **They count the moment something is beaten, and a lost run keeps them.** What flies to the ship is for show. So somebody who can't beat
  the Titan yet still gets stronger, and the end screen has a button to the forge, since they have no home to fly to.
- **Every ship's upgrades grow out of one idea that only it has**, and change how you fly it. No two ships share a list, or the same kinds of upgrade with other
  names. A way that only raised a number would be the old kind again.
- **The Arrow, the Spark, the Shadow and the Halo have two paths for each of their gun, bomb and boost, with three levels on each** (`PATHS`), and every ship is meant to get there. The Arrow's idea is a hawk: feathers, talons, a flock, a strike,
  wings and a dive faster than sound. The held Dive that breaks the sound barrier is in every Arrow for nothing, so the idea is met before anything is bought.
  - The two paths of a kind ask for different flying: one enemy or a crowd, close by or at speed, to attack or to get away.
  - Every level does and looks like the one before it and more, and never takes longer to hit. A level that is a new thing altogether takes away what was just paid for.
  - **Every level in use also gives the plain things**: a fifth more damage from the gun or the bomb, and a boost that lasts a fifth longer (`EACH`, `might`, `stamina`), whatever the path. On bosses it is a
    twentieth (`EACH_BOSS`), so that they stay a fight. The ships without paths get the same, except where a step already makes for more damage by itself (`MORE`).
  - One path is in use for each kind. Levels are bought in order for 90, 130 and 200 (`LEVELS`), and any that is owned can be flown, also a lower one.
  - **The level says how the attack looks, and the number of kinds in use says how the hull does** (`worn`). So a hull is whole with three first levels, and nobody has to finish a path for it.
  - What was spent on the ways that a ship had before it got paths (`LEFT`) comes back once, when a save is next opened.
  - Only what is in use is made ready to be drawn (`fit`), or eighteen looks would have to be loaded for the sake of three.
  - The forge shows one kind at a time, so that all six of its levels fit an upright phone. LB and RB turn from one to the next.
- **The Spark's idea is chain lightning that you fly yourself** (`src/chain.ts`). With an enemy near the crosshair the Dart goes to it as a bolt, strikes it and is ready again at once, so you go from one to the next. Every strike in a row is
  harder than the last, and the row ends in a thunderclap. All of that is in every Spark for nothing, and so are
  riding a shot back to whoever fired it and striking the same enemy again. In a row whoever has not been struck comes first, however far off the crosshair, or the Dart would stay with one enemy and never go round the crowd.
  The Dart picks its own target from what is near the crosshair, so that a phone needs one button and the thumb that already aims. In a row it takes anything in view, nearest the crosshair first, and arcs crawl over what it would take.
  Pulling back, or with nobody there, it is the plain hop. It stops short of what it strikes and springs back, or the rest of the crowd would be beside the ship and out of view.
  Its paths are all quick green lightning (`src/levin.ts`): the gun jumps from one to the next or goes through and through one, the bomb runs back along its chain or charges the ship, and the boost
  strikes at sharp turns or lights its own trail.
  Big things (`big`) keep the Dart they were struck with, and what one row does to a shackle is limited (`partMost`), or a boss could be struck without end. In the desert race it only hops, since it would jump the queue.
- **The Shadow's idea is that its enemies end up fighting for it, and that it wins by not being where they look.** In every Shadow (`src/shades.ts`), what is beaten while its decoy is out, or while it is out of sight in any other
  way, rises as a shade and fights for a few seconds, and the decoy fires with the ship. So the Blink is worth doing in the middle of a fight. Everything on its side fires Lances that can't hit the player. Bosses and their parts never rise.
  Its paths are all black fire with deep space in it (`src/umbra.ts`): in each pair, one hides the ship and the other brings shadows to fight for it.
- **The Shadow's gun** (`src/gloom.ts`). *Hide* costs no waiting: charging the Lance is what hides the ship, so the way it always fired is the way it vanishes. Enemies go on
  shooting at where they last saw it, and don't stop, or a hidden ship would empty the sky. *Get back up* turns what is beaten into help at once. Beside the ship the shadows stand in two columns at the edges of the picture, smaller the more there are, so that crosshair
  and enemies stay clear upright on a phone. One that has fired its five Lances, or has to make room, throws itself at something instead of fading out. A boss takes a fifth more from a rip and a quarter to a half of what the shadows do.
- **Its bomb comes on top of the plain Vortex** (`src/haunt.ts`), which draws in and goes off when it always did, so no level is slower than the one before. *Own shadow* sets everybody it has hold of against
  themselves, and what is left over goes for the next, someone new before someone it has already been to. A shadow that still has somebody to go for does that before it runs into the giant, or the third level would do less than the second.
  *Bait* moves the place enemies aim at (`mark`) onto the bomb. Its hull is the ship's own model with its back to the camera, because from any other side it could not be told for the ship at that size, and the black ball is drawn small so that it
  doesn't hide it. One bomb does only so much to a boss (`core`, `part`), whatever comes out of it, and never enough to break a shackle.
- **Whatever its boost does is ahead of the ship** (`src/prowl.ts`), because the camera sits behind it and never shows what it leaves. *Silent* gives a boost that nothing can touch a reason to be let go: the cuts are made on the way and burst at
  the end. No more than five are made, one after another, so a long approach is worth more than a tap, and the third level's tears reach whoever was not cut. *Stampede* keeps its runners below and to the sides of the crosshair. When the boost ends they run on for a
  moment and strike, and the charge has to do more than that would have. A new boost soon after the last one counts as the same for what a boss feels (`again`), or tapping it would get round the limit.
- **The Halo's idea is that its enemies are what it throws.** Its wind carries whoever is light enough and uses them: rings take them along and smash them, a whirlwind hurls rocks, the tunnel fires one enemy at the next, a wall
  of wind piles them up. So a crowd is worth more to it than one enemy, and on a boss, which wind can't lift, each path has something that hits it straight (the storm ball, the third ring, the rocks, whoever is fired at it, the wave).
  - Of each pair, one path is for the crowd and one for what stays put. *Squeeze* leaves its rings on a boss's parts, *Storm front* stops shots as the sail does and can be held.
  - The second whirlwind of *Twins* is not a second bomb: each has a share of the last blast (`share`), or the path would be worth twice the other.
- **Out of sight has to be seen by whoever flies it.** The hull turns to dark glass with a faint edge, added to the picture so that it hides nothing behind it, and enemies shoot at the place where they lost it (`mark`).
- **What the Dive builds up works after it is let go**, since a thumb can't hold the boost and fire at once.
- **A freed boss lends an ability** (`POWERS`), free of charge, which any ship can carry, one at a time. It has a button of its own, with its own cooldown, and takes nothing away from the ship: the bomb
  stays the bomb, and the ship looks and flies as it did. One press does all of it, so the thumb is free to aim. A save that had already won a world
  has what its boss lends too (`owed`). Only what was held and is set free lends one, so the Titan does not.
  - **Nothing is carried until it is put on at the forge**, and there is no button before that. A button that turned up by itself in the middle of a
    fight was one nobody had chosen or knew the name of. While nothing is carried, the forge lights what has been won. An ability that a save carried
    without anybody putting it on was taken off once (`carried` in the save).
- **An ability is one great moment and then a long wait** (`HOW.rest`), so using it is a decision. Each is best at something else, or there would be nothing to choose: the Dragon's fire is
  for crowds, and the Scorpion's sting is for one big enemy. The most each can take from the Titan is `fireMost`, and the sting with its venom, which is as much as the biggest bomb. Neither breaks a shackle by itself.
- **What is bought shows on the ship.** An upgraded ship turns piece by piece into the last form of itself, and is still a ship: nothing on it is borrowed from its guardian, or it would look like a
  lesser copy of the skin. The skin turns into the greatest form of that guardian. The Arrow's three stages are its engine, then its wings, then its nose with light besides, whichever kinds bring them. The Spark's are
  the crystal at its stern, then its vanes coming apart, then rods on its back with lightning from every tip. The Shadow's are its wings on fire, then two crests behind the canopy, then more loose tips with stars coming off the flames. The Halo's are sails at its sides, then its moon made whole with a ring of runes turning round it, then sails at its stern, and with all
  three a crown of gold rays and a night sky on its main sail.
  Its four blades shut and its stones stand out from the light as the held Dive nears the sound barrier (`HullMotion.brink`), so the ship itself shows how far it is. A piece may take the place of part of the hull (`sheds`). Pieces hang on the hull's own `joints`, are built the first time they are worn, and are
  judged from behind, where they are flown from: nothing may rise into the crosshair. `HULL_ONLY=interceptor:craft:first+second+third node tests/hulls.mjs` takes their picture.
- **An upgraded ship has to be known at a glance as the ship it was.** So it starts from the plain hull and keeps its outline: the Spark's four vanes keep their X and their cut, and come apart into stones with
  lightning between them. A new hull in the old colours looked like one of the other ships every time. Lightning between parts that move is strung from where they are each frame (`strung`), or it hangs beside them.
  The Shadow catches fire (`src/nightworks.ts`): black fire with deep space inside it, in place of most of its wings, then two crests and more loose tips of the same. Pieces hung on the whole hull (a cloak, a hood, blades)
  only made it busier, so what it is made of changes instead. The stars are placed by where you look, not by where they are on the ship: they stand still while the flames move over them, which is what makes it a hole and not a pattern.
- **The Halo sets more sail** (`src/riggings.ts`). The middle of its crescent stays open at every stage, because that is where the crosshair is: everything is added round the outside or below.
  Its skin (`src/mothcourt.ts`) gets nothing hung on it: ribbons, a veil and a crown only hid the moth. The worn machine is built out instead, and each stage takes the place of a part of it (`sheds`): first the front wings made whole,
  longer, with gold-rimmed windows where the holes were, then the hind wings and the tails, then a collar of armour and a crest. With all of them its leaf goes dark and fire runs out along the veins. The windows also let you see past wings this large.
- Long crystal in the Spark's green reads as leaves. On its skin the barbs and horns are gold, and only the small lights on them are green.
- Runes spent on upgrades that no longer exist come back when the save is next opened (`GONE`).
- Everything here is off in the tutorial, which teaches the plain ship.
- **The other three ships still have the older kind, one for its gun, one for its bomb and one for its Space move or boost.** None is shared, and none
  is only a bigger number for damage: each adds or stretches something that can be seen (a second bolt, a second blast, a wider plate).
  A new ship needs paths of its own in `PATHS`. Read each number through `up`, never from `CFG`.
- **A little stronger, not super strong.** The bosses are meant to stay a fight: the test pilot needs 65 to 110 seconds for the Titan in a
  finished ship, and 70 to 130 in a plain one.
  The `CFG.bombMost` limit on one blast still holds, and the Hammer's second blast has a smaller one of its own.
- One clear pays about 200 runes and a ship takes about 1,000, so there is one upgrade or two in each world, and which to take first is a choice.
  Each world comes to about that, or the shortest one would be played over and over: Starhenge gets there with 4 for each of the whale's twenty-five crystals and 40 for the whale.
- Between levels, the comet of freed Starhenge pays up to 68 ([why](starhenge.md#the-comet)). It should stay well under what a level pays for the same time.
- The forge opens by flying into it, and has to be left before it will open again, or it would trap you.
- **It is an obelisk split down the middle, 47 meters tall, that you fly in through.** It has to be the biggest thing on its island and read as an
  obelisk from where you come in, beside portals and a volcano; a low hearth between two horns did not. The split is wide enough for every ship from the front and from
  behind, and **all of it opens the screen, from the floor to the crown**: with only the space round the fire counting, a ship could go through higher up and nothing
  happened. Coming 14 meters out is enough for it to open again, so a tight turn works. The `forge` test flies all of that.
- **It shows how far your ship is without knowing what the upgrades are.** `carve` gets a number from 0 to 3 for each. A tablet circles it for each,
  up to four, and the runes on its faces burn from the foot up with all of them together, in the ship's own color. So upgrades can change without touching it.
  The tablets go round it, not in the split: three in there would be too small to read, and in the way.
- Its fire lights only what faces it (`fireside`), worked out once. A model can bring such light of its own in `userData.glow`, see `carveGeometry`.
- The ship page and the end screen each have a button to it. Any menu can open it with `openForge(ship)`, over the screen that is up;
  `closeForge` goes back there. A new game's ship page has no button, as nothing has been earned yet. It is made of real buttons, so
  a controller works it with nothing added to `src/pad.ts` but B to leave.
- The count of runes shows beside the score only as they come in. The flight screen stays clear.
- Runes and upgrades belong to the save (`runes`), and a new save starts with none.
- A plain breath of fire must stay short of breaking one of the Dragon's shackles, and burns only the shackle nearest its middle; on the Titan's core it stops at `CFG.bombMost`.
- `npm test -- forge` measures the twelve older ones, plain and finished, and flies every way and the fire on every ship. Their sounds have not been heard by anyone yet.
