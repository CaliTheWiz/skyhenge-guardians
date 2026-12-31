# Skyhenge

## Lava

- **Flying too low over the lava burns the hull.** Before that a ship could skim the lava for a whole run and lose
  nothing. The numbers are `lava…` in `CFG`, and the code is `lava` in `src/main.ts`.
- **A warning first, then the burn.** From 12 m over the lava its heat shows: cinders climb past the hull, the air wavers,
  a glow comes up from the bottom of the screen and a fire roars, all growing as the ship sinks. Under 5.5 m it burns:
  8 hull, a line of text the first time in a run, and the hull stays alight and then smokes for a couple of seconds.
- **Each burn throws the ship back up**, so one touch costs one burn and a player who has lost track of which way is up
  (see [Keeping your bearings](controls.md#keeping-your-bearings)) is lifted clear without doing anything. Push down again, or hold
  the stick down, and it burns again every 0.55 seconds until the hull is gone. The end screen then says it was the lava.
- **Only lava burns.** Rock beside a river is safe at any height, so the test is the surface under the ship, not how deep
  in the canyon it is.
- **The burn line must stay under the speed rings.** The lowest ring round the volcano's foot hangs 24 m up, with its lower edge at 16 m.
  `lava` checks that every one of them clears the burn; raise `lavaBurn` and that check tells you.
- A burn is not a hit: it gives no moment of safety after it and takes none from the hit before it, so a shot that lands
  on a burning ship still lands. A Space move or the Shadow's phase keeps the lava off like everything else.
- Enemies and the Sky Dragon are stone and don't burn. The test pilot keeps 9 m over lava (`HOT` in `tests/pilot.js`)
  and `play` fails if it burns more than a few times, because that means its way through the canyon got worse.
- **It must not make the Sky Dragon's fight a wall.** It flies no lower than about 20 m over the lava, so chasing
  it is safe, but on foot it goes low. A pilot made clumsy on purpose (wobbly aim, no dodging, knows nothing about lava,
  keeps below its target) freed it 12 times out of 12, taking about one burn a fight and never more than four. Try the same
  again after changing either one.
- **Not heard yet.** `simmer` and `sizzle` in `src/audio.ts` were written without anyone hearing them.

## Water, steam and the heat of the canyon

- **Every waterfall falls all the way to the clouds,** or to the side of the volcano. The ones on the sky islands used to be 58 m long
  whatever the island's height, so most ended well above them. None passes through an island on the way. `waterfalls` in
  `src/world.ts` turns a stream that would come down in the crater or in an opening to the nearest clear side of its island. It does it there, not in `planFalls`,
  because the keepouts in `planFalls` decide where the rest of the map goes.
- **Every fall comes out of something** (`src/springs.ts`). Water that started in the middle of the grass and lava that started on bare rock looked
  painted on. Each waterfall now runs over the bank of a small spring pool with stones, reeds and lily pads; each lava fall wells up out of a
  little ring of black rock where the ground is level, and out of a hole in the mountainside where it is steep.
  - They are small on purpose, 2 to 3 m from the middle to the shore, and lower than any ship flies, so nothing has to steer round them and nothing collides with them.
  - `poolOf` in `src/world.ts` slides a pool along its stream to where there is the most room between the ruins, the trees and what there is to collect. If there is
    none, the stream is turned a little. It is done as late as the turning in `waterfalls`, so the rest of the map stays where it is.
  - Where a lava fall starts is in `FLOWS` in `src/peak.ts`. Move it there and its source moves along.
- The pattern on the water is laid out by how long it has been falling, not how far, so threads stretch as they speed up.
- **A ship shelters the water under it.** That is what the gap is: it opens round the hull, drops away at the speed the water
  falls, and closes. The water also presses the hull down and takes about a tenth of its speed, once, on the way in.
- **Water must not carry a ship off.** The push is spent in half a second, or a ship left hovering in a fall would sink by
  itself, which breaks the rule that a ship stops when the stick is let go. `water` checks it.
- **You must be able to see through all of it.** Close up the water thins to threads. A puff of steam or smoke thins to a
  fifth when it hangs between the lens and the ship, the target in the sights or the Sky Dragon, and all of them fade
  at the lens, so nothing ever turns the screen white. The drops on the lens keep to the edges and are off with reduced motion.
- Plumes rise from the lava, clear of the roosts, ring lanes, the volcano, shelves, crystals, turrets and the middle of the
  canyon (`vents`). They do nothing to a ship: steam that hurt or pushed would be one more thing to learn next to the lava.
- **The wake is ten points.** Each puff looks for the nearest stretch of it, moves aside, curls round it, and has a hole cut
  where the ship went. All of it is worked out on the GPU; the ship only writes its position.
- **The air shows how low you are.** Cool violet under the clouds, orange beside the lava: haze, falling ash that turns into
  climbing embers, the light on everything, and rock that glows where it stands in the lava. It all runs off `heatAt` in
  `src/config.ts` and its twin in `GL_DEEP`. Change `HEAT_AT` and both follow.
- **The wavering air belongs to the burn warning alone.** The slow heat never uses it, nor the glow at the bottom of the
  screen, so that when they start they still mean "too low".
- **Pink has to stay pink.** The first version of the hot light took most of the blue out, and the crystals and shackles you are
  meant to shoot went the colour of the rock. Check them after any change to that light.
- `splash` and `vapour` in `src/audio.ts` have not been heard by anyone yet.

## Flying through the clouds

- **Going through used to be one flat pink screen,** with the ship gone from sight for a third of a second and nothing happening to it. Now
  the clouds tear open round the ship and close behind it, soft wisps are thrown up where it goes in and comes out, mist clings to
  the hull for a second, and more of it streams past the lens. The same both ways, and in every heap of cloud a ship can reach.
- **The gap is what keeps the ship in sight** (`CLOUD_CUT` in `src/textures.ts`, laid by `src/mist.ts`). It runs from behind the lens to
  just ahead of the nose, because whatever is between those two would hide the ship. Both the layer and the heaps leave it out.
- **It stays light.** No push, no shake, no lost speed: that belongs to the waterfalls, and clouds are crossed far more often. The mist is
  thin in the middle of the picture, where the ship and the fight are, and off the lens within about half a second.
- **It costs next to nothing outside the clouds**: the wisps aren't drawn, and the last step of the picture skips the mist. `cloudAt` in
  `src/world.ts` is the one answer to where cloud is, and knows about the openings. With reduced motion the mist doesn't stream.
- `uVeil` in the last step is now only the white a run opens out of.
- `cloud` in `src/audio.ts` has not been heard by anyone yet.

## The edges of the map

- **Nothing may end in a line.** The cloud sea used to stop at a ruled edge below the horizon, seen from anywhere high up, and the canyon
  walls end in a flat top because the sealed clouds sit right on it. `src/edges.ts` hides both with cloud.
- Above: two rings of cloud banks (`banks`) stand beyond the last islands, with haze at their feet, and between them the cloud sea
  turns into sky in drifts (`MELT` in `src/config.ts`). It has to be sky before 1400 m, where the sea stops, and what it turns into has to
  be worked out as the dome works it out, not as the fog does: the fog adds the shade under the clouds, which showed as a faint line.
- **At home the clouds end sooner, and a planet lies below** ([Home](home.md#the-planet-below)). All of this section is about a run, and about home while you are under the clouds.
- Out where the sea's grid is coarse its waves are long and low. Short waves there turned into spikes and ruled strips.
- Below: heaps of cloud lie along the top of the walls (`sill`) with mist spilling from under them (`Curtain`). The heaps stay sunk in
  the cloud layer, because seen from above they are a string of beads round the map.
- The heaps along the walls are skipped from above, where the cloud layer covers them. The banks are not skipped from below: their feet
  show over the walls from right under the clouds.

## The volcano

- **One mountain says why there are islands over a lava canyon.** The two halves of the map were one above the other for no reason
  anybody could see. Now a volcano stands in the middle and reaches from the lava to over the clouds: the islands are the top it blew off, the main
  island is the floor of its crater, and the Sky Dragon was chained up at its foot to keep it quiet. Setting it free sets the volcano off.
- **Its shape is plain numbers** (`src/peak.ts`), and everything asks there: what a ship hits, what a shot hits, where the Dragon may fly,
  where the map has room. `src/volcano.ts` draws the same numbers. Never collide with anything but what is drawn.
- **The island and the crater are one piece of ground at the front** (`apron` in `src/peak.ts`). The island is a mesh of its own laid in the crater, and in
  the break between the two flows its side stood 4 m out of the rock, a glowing red step in the middle of the view from where you come home to. The rock now comes up to
  the grass and slopes down from there to the rim. It is raised only at the front: at the back the Sun Gate stands in the break, and higher ground would fill it.
- **The mountain and five vents round it are one bed of fire** (`VENTS` in `src/layout.ts`, `chimneys` in `src/world.ts`). All six are stopped when a
  run begins and all six go when the Dragon does, so freeing it changes the whole map and not just one place. The mountain goes first and
  the others after it, outward. Its door in the south face, where a run starts, is the biggest and the one you can't miss.
- The five stand in open lava, clear of the mountain's foot, the islands, the roosts, the Dragon's ways up and the lap of speed rings, because
  a column of air pushes whatever flies through it. They also stand out of the line from where you come home to any portal, which
  the `home` test checks. Move a vent and check all of that again.
- **You see early that it is shut, and learn later what opens it.** The door is stopped with the plug the tunnel's vent has, dark slabs with
  fire in the cracks. Freeing the Dragon makes it groan; the Dragon flies straight at it, the door blows in front of its nose, and the crater goes as it comes out.
- **What you see says what it does.** Runes round an open door burn in the Dragon's green, and the fire inside cools to that green on its way up.
- **The vent carries you along its middle** (`stream`, `hold`), bends and all, whatever the ship and with the stick let go or held forward. The line it follows never turns back on itself: where it did, ships held forward stuck in the bend.
- **The view follows the vent by itself** (`nod`, `bend`), or you would look at a wall all the way up, and comes level over the crater. The
  moment the player turns the view, that stops.
- **You can go back down it** (`diving` in `src/entities.ts`). A ship that sets off against the stream is let down the vent instead, all the way
  out at the door, for as long as it keeps going. Judging it anew at every bend left ships hanging halfway, where neither direction won.
  Letting go, or turning to go up, puts it back in the stream. The view turns to look down the way too, and the crater draws in whoever
  comes down at it steeply, since hitting a hole that size from the air with a thumb is hard.
- **At home everything you opened stays open**: the door, the crater and the five vents, whose wind is drawn fainter there. What rises from the crater
  stops just over its edge (`DRAFT.low`), because the way from where you come in to the Sun Gate and the islands behind it runs right over it.
  The vent in front of the ships' island blows no higher than its rim there (`HUSHED`), or it would carry off whoever slows down to choose a ship.
- **Rising air never ends in an edge** (`GL_FRAY` in `src/textures.ts`, `wisps` and `Fizz` in `src/vents.ts`). It is drawn on a tube, and a tube cut off level looks like
  one. In its last third it opens out and sways, tears into wisps that let go at different heights, and ends in sparks that wink out, as the waterfalls end in
  spray. The wisps go up to 34 m over the height where the air lets go of a ship, so you come out among them, not at a lid.
  - How bright it is and how high it reaches are two numbers (`draftU`, `draftTip`). When they were one, fainter air at home was also cut off level at two thirds.
  - Its sides thin out to nothing where it is seen edge on. Without that a thin bright line ran up both sides of it.
- **There is always a way back up from the lava at home**: the door, and any vent. Nothing down there is out to get you, and both blow for
  anyone to see.
- **The freed Dragon has a day of its own at home** (`settle` in `src/keeper.ts`, its errands and ways in `src/dragonday.ts`). It was chained for the whole of the
  run, so what it does with its freedom is the thanks for it. `DAY` is the order: it goes round the islands, sees to something, rests on one of them, dives
  through the clouds, bathes in the lava, sleeps on a broad roost, keeps watch from a tall one and comes back up. One day is five to eight minutes.
  - **Its day begins on the grass of the crater** (`BED` in `src/layout.ts`, `first` in `src/dragonday.ts`, `greet` in `src/keeper.ts`), beside the vent it left by and
    in the middle of what you see as you arrive. It lies there behind the menu too, so it is still there when you fly home. Then it gets up, opens its wings, roars,
    and flies out through the break in the rim and across in front of you: the first thing you meet at home is what you set free. The break is narrower than
    its wings, so it keeps them half shut until it is out. Don't put it on the rim: a level ledge for it there spoiled the volcano's outline.
  - **It goes through the clouds where a vent keeps them open.** They are open inside the volcano and over the five vents (`wells` in `src/world.ts`), and nowhere else.
  - **It touches the place**: it feeds the volcano with light and the fire flares, sends light into a portal and the sheet ripples, sets the gongs
    ringing with its wings, and looks over your ships. Which comes next is drawn, never the same one twice running.
  - **It answers you.** Come up to it while it goes round and it flies ahead of you, on the inside of a long bend, where it can be seen. It rolls when you do and goes round you
    when you stop. After a while it goes its own way. Asleep, it wakes and watches you.
  - **It stays in the picture.** It turns far slower than a ship, so in a quick bend it once swung out of a phone held upright. Now it slides sideways
    to where you look, as fast as the picture sweeps and faster only out of sight, picks the clearest of six places ahead of you before an
    island comes, and passes rock over or under rather than round it. Lose it for 2.5 s and it goes its own way, soon ready to join you again.
  - Every way is settled before it sets off, as in the fight, and `DragonDay.room` keeps it off the rock, the rings and the ships. What it sees to it hangs beside, never in front of,
    so no portal is shut in.
  - **Its voice is a purr** (`croon` in `src/audio.ts`): deep in its chest, with nothing high in it, and fainter from further off. It used to sing four notes
    that slid up past 1700 Hz, as loud as could be from anywhere near, each time it did something. It does things all day, so `call` also keeps it quiet for
    20 s after each. Only the moments a shackle breaks, it goes free or it helps you get the longer, fuller one. `npm test -- sounds` measures both.
    In chains it has another voice, `lament`.
  - It never attacks and nothing hurts it. The flare over the crater is only for show: the air there lifts a ship no higher, or it would carry you off your way over the crater.
  - **It lands and lies like an animal** (`lie`, `nap` and `curl` in `src/dragon.ts`, `plant` in `src/keeper.ts`). Lowering the standing body sank it into the
    ground and folded its back legs across each other, so lying down is a pose of its own, a lion's: thighs along the belly and the shins folded back under
    them, elbows by the ribs, front paws laid out, neck and tail curled round, chin on the ground. At home it brakes on its wings and sets its back feet down
    first, and it is up on its feet before it springs off. In a fight it still drops, all at once.
  - **It rests only where there is room** (`LAIRS` in `src/layout.ts`): over the clouds that is the crater, where its day begins, with the one way round that fits between the
    stones. The island of the stone fliers was a second place until they got the middle of it. No tree is planted there. It never comes down on the island you arrive over (its grass, the first of `LAWNS`, stays
    open): it would fill the view and be in the way. Into the crater it comes steeply over the rim, and leaves it by the break every time (`outward`).
    The islands are not level, so each end of it, and each foot, goes by the ground under it.
  - **It looks back over one shoulder, not through itself.** With you behind it, the shorter way round changes sides with every step you take, and its
    neck went to and fro. `neck` keeps it on the side it was looking to until you are well round on the other, no further than 1.55 rad from its body,
    and then its head crosses in front of it. In the fight the same goes, and it turns its body round by that side.
  - On a tall roost it never lies down: its paws would hang through the edge. It stands there, its head a little down.
  - Its back legs give at the heel when it comes down heavily. They can't fold tighter, and without that its feet went into the ground.
- **The rim is broken at the front and at the back.** Through the front you look in from where a run and home begin. The Sun Gate stands in
  the break at the back: straight ahead from there with nothing in front of it, and far enough from the crater that nobody who
  rides the vent up comes out into a portal.
- **Bare black rock and lava below, grass on the upper walls.** The mountain has to belong to the canyon at its foot and to the islands at its
  top, so the change happens on the way up it.
- **The flags on the rim are the six ships' own**, two colours and a mark each, facing where you start.
- Its rock is drawn by one mesh in pieces, so what you can't see is skipped, and the cloud that lies round it hides the line where it
  comes through the cloud sea.
- **The hanging rocks are cleared away at home** (`thin`), along with what a ship would hit there. In a run they say the peak blew
  apart. At home the sky has to show the portals.
- The clear ground inside the canyon is a ring now. Nothing to fight stands on the mountain, and shelves, stacks, crystals and pickups
  stand clear of it. The Dragon's flights go round it (`src/crags.ts`), and the Titan crosses over the rim.
- **A canyon crystal stands on rock, never in lava.** Down in the lava you burn while you aim at it. The old
  river beds still shape the floor under the lava, so `carve` puts the rock under each skylight back last, after the rivers and the
  ring lanes. `npm test -- placing` checks every crystal. Run it after moving one, a shelf or a lane.
- The five vents, the tunnel's chimney, the mountain's plug and its fire are all made with the same parts (`src/vents.ts`).
- `vent` and `strain` in `src/audio.ts` have not been heard by anyone yet.
