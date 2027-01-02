# Skyhenge Guardians

A 3D arcade flying and shooting game that runs in the browser, on desktop and phones. Wake under a volcano, race out
through its lava tunnels into a molten canyon under sealed clouds, break the crystals, free the Sky Dragon, then fight the Void
Titan that chained it. Then fly on to other worlds.
Don't fly too low over the lava: it burns.

**Play:** https://calithewiz.github.io/skyhenge-guardians/

## Put it on an iPhone home screen

Open the link in Safari, tap Share, then Add to Home Screen. It opens full screen and works offline after the first launch.

## Saves

The game saves by itself at every crystal and boss, in Skyhenge and in Sandhenge, and once in Starhenge. "Save and quit" is on the pause menu, and Continue on the main menu picks
the run up again. There are three saves, so people can share a device. New game uses an empty one, and asks before it
replaces one. Load game can also delete one. Each can have a name: press the pencil on its ship page. They stay on that device, and clearing the browser's data
clears them.

## Win ships, and a home

A new save starts with the Arrow. Beat the Void Titan and Skyhenge turns into your home around you: nothing there hurts, with gongs and stone fliers to practise on, places for
your ships, and a great ring to each world. A great dark crystal behind the crater plays Skyhenge again. The way to Sandhenge opens with it: a race across the desert against three raiders, crystals to break past the
finish, and the Void Scorpion to chase into its den and beat. That wins the Spark, and opens the way to Starhenge: open space, with rivers of stars to ride round
its worlds, and a whale so large that it can swallow one. Free it from the void to win the Shadow, and to see what was under the storms. Every other world to come wins a ship of its own. For most
ships, winning a level in one wins its skin. Fly through a ship to take it, and through its place again for its skin once you have won that. An obelisk with lava in its runes
plays the tutorial again, and so does a button in the settings. From then on the pause menu can fly you home from the middle of a level, and that crystal takes you back to
that run. A save from before this keeps every ship and skin.

One ship is not won on the way through the worlds. Something at home knows where it is.

Nothing is timed but the desert race, which keeps your best time.

## Runes and upgrades

Enemies, crystals, bosses and secrets give you runes, and you keep them even when a run is lost. Spend them at the forge at home, or with
the Upgrades button after a run or on the ship page. The Arrow, the Spark and the Shadow have two paths for their gun, two for their bomb and two for their boost, with three levels on each, eighteen in all.
You buy them level by level, fly one path of each kind, and change between those you own for nothing. The
other ships have three upgrades each, with three steps. With each kind you upgrade the Arrow grows into a longer, sharper ship with four crossed blades and one great ring engine, and its hawk skin into something grander still. The Spark comes apart into stones held together by lightning, and the Shadow's wings burn in black fire with stars in it.
A freed Sky Dragon lends its fire to any ship: put it on at the forge, and it has a button of its own.

## Play with a controller

Plug in or pair an Xbox controller and press any button. It works on a computer and on a phone, menus included.

| In flight | |
| --- | --- |
| Left stick, right stick | Fly, aim |
| RT, LT | Fire, boost |
| RB | Your ship's bomb: tap to throw, or hold to aim, lock on and make it bigger |
| LB | Your ship's move |
| A, B | Straight up, straight down |
| Click the right stick | Face the next target |
| Y | What a freed boss lent you; until then it faces the next target too |
| Menu | Pause |

In menus the D-pad or left stick moves, A selects and B goes back. Where you pick a ship, LB and RB change it and the right stick
spins it.

## Two sets of controls

Classic is what the game starts with. Plane is there for anyone who would rather steer: choose it on the main menu under Control style, on the pause screen, or in Settings under Controls. With Plane the left stick steers like an aircraft and a lever sets the speed, down being
a hover. Swipe on the right to dodge that way. With keys, W and S move the lever, the arrows and the mouse steer, and Space with
an arrow dodges. With a controller, A and B move the lever, and LB with the left stick dodges.

## If it stutters

Pause and set Graphics to Low. It is also in Settings on the main menu. Auto, which is what you start with,
lowers things by itself when the game runs slowly.

## Work on it

Needs Node 22.12 or newer.

```
npm install
npm run dev        # play it locally with live reload
npm run build      # type check and build into dist/
npm run preview    # serve the built version
npm test           # play the game in a real browser and check every screen; needs Chrome
```

GitHub runs the tests on every pull request, and again on every push to `main`, which updates the playable link if they pass.

[AGENTS.md](AGENTS.md) has the project's rules. `docs/` says why the game is the way it is, a page for each part of it, and how the tests work.

## Where things are

| File | What it holds |
| --- | --- |
| `src/config.ts` | Tuning: ships, damage, the bosses' names |
| `src/layout.ts` | The map: islands, crystals, rings, enemies |
| `src/crafts.ts`, `src/relics.ts` | The regular ships and their unlockable skins |
| `src/yard.ts` | What every hull is built with |
| `src/redtail.ts`, `src/moth.ts`, `src/glasswing.ts` | The skins of the Arrow, the Halo and the Spark |
| `src/leafwork.ts` | Wings of painted leaf on metal ribs, bent in the shader, for the Halo's skin |
| `src/sailer.ts`, `src/cloth.ts` | The regular Halo's hull, and the cloth of its sail and streamers |
| `src/hammer.ts` | The regular Hammer's hull |
| `src/spark.ts` | The regular Spark's hull |
| `src/needle.ts` | The Needle's hull and its skin |
| `src/shard.ts` | The Shard's hull |
| `src/fox.ts` | The nine-tailed fox: its bones, gaits, leaps and tails. The Shard's skin |
| `src/ripple.ts`, `src/rift.ts`, `src/stray.ts`, `src/crack.ts` | Broken air, the rift at home with the fox in it, the run it leads you on, and the way into its wood |
| `src/wood.ts`, `src/ninetail.ts`, `src/foxwood.ts` | The broken wood behind it, the fight with the fox, and the two as a world |
| `src/foxfire.ts` | Foxes made of light: the ones the fox throws, its jaws and its flames |
| `src/cuts.ts` | The Shard's gun and bomb: cuts that open on the target, and one across the whole sky |
| `src/entities.ts` | Flight, crystals, drones |
| `src/keeper.ts`, `src/warden.ts` | The two bosses |
| `src/dragonday.ts` | The day of the freed Sky Dragon at home: what it does, where, and the ways between |
| `src/dragonskin.ts`, `src/dragon.ts` | The Sky Dragon's body, and how it moves |
| `src/uprush.ts` | How the Sky Dragon leaves through the volcano once it is free |
| `src/shackles.ts`, `src/dragonfire.ts`, `src/torrent.ts`, `src/surge.ts` | Its shackles and chains, its fire, the same fire as a ship breathes it, and the lava it swims in, leaps out of and throws up in waves |
| `src/crags.ts`, `src/course.ts` | The roosts it lands on and climbs, the lava it can come up through, and the ways it flies |
| `src/follow.ts` | The springs that living things move on |
| `src/foes.ts`, `src/ordnance.ts` | Other enemies, and bombs |
| `src/caught.ts` | What a held bomb is going to hit, so that it can be marked |
| `src/shots.ts` | What enemies throw: the shapes and the fire on them |
| `src/titan.ts` | The void, stone and gold that the Void Titan, its enemies and its crystals are made of |
| `src/heavens.ts` | How the black hole looks |
| `src/winds.ts` | The Halo's rings, whirlwind, gust and tunnel, and who they throw |
| `src/vapour.ts` | How wind looks: moving air with a depth to it, lit by the sun and sky of the place, and the grit that races in it |
| `src/scoops.ts` | The Halo's gun as it is upgraded: rings that carry enemies off and grow into a storm, or that stay on them and tighten |
| `src/tempest.ts` | The Halo's bomb as it is upgraded: a whirlwind full of rocks it throws, up to a boulder, or two that chase the aim and become one giant |
| `src/funnel.ts` | The Halo's boost as it is upgraded: a tunnel that sucks enemies in and fires them, or a wall of wind that is pushed ahead and let go |
| `src/pickups.ts` | Bomb charges, sealed shells and jars of ether |
| `src/salvo.ts` | How the seekers' ribbons, the burning rock and the lightning look |
| `src/world.ts`, `src/textures.ts` | Scenery, shaders and generated textures |
| `src/peak.ts`, `src/volcano.ts` | The volcano in the middle of the map: its shape, and how it looks, erupts and carries a ship up or down |
| `src/vents.ts` | The five vents round it, and what its own and the tunnel's are made of: the plug, how it blows, and what rises out |
| `src/elements.ts` | Waterfalls, steam and smoke, and how a ship cuts through them |
| `src/springs.ts` | Where the falls come from: the pools on the islands, and the wells and holes the lava runs out of |
| `src/mist.ts` | Flying through the clouds: the gap a ship tears, the wisps, and the mist over the lens |
| `src/edges.ts` | Where the map stops, and the clouds that hide it |
| `src/planet.ts` | The planet below home, and how the void lets go of its lands |
| `src/afar.ts` | That planet seen from Starhenge, Starhenge's world seen from Skyhenge, and the sun both have |
| `src/grain.ts` | What rock, turf, sand and cloud look like from close by, painted while the game loads |
| `src/warren.ts`, `src/burrow.ts`, `src/grotto.ts`, `src/walls.ts`, `src/aerie.ts`, `src/brink.ts`, `src/ooze.ts`, `src/hewn.ts` | What lies under the lava at home: its shape, the ways in, the lava that hangs there, what stands in it, the walls that break, and the great room |
| `src/joining.ts` | How a skin found out in a world goes into the ship |
| `src/lava.ts`, `src/water.ts` | The lava and the lying water that every place shares |
| `src/stones.ts`, `src/leaves.ts` | Broken boulders and pillars, and the leaves of trees, bushes and grass |
| `src/voxels.ts`, `src/carver.ts`, `src/chisel.ts` | How shut in and how sharp each corner of a shape is, and the worker that finds that out on the side |
| `src/bake.ts`, `src/patina.ts` | Light worked out while the game loads, and the shared stone, gold and paint shader that uses it |
| `src/hulls.ts` | The pattern cut into each ship, skin, enemy and boss |
| `src/fumes.ts`, `src/embers.ts` | The picture that all fire and smoke is torn out of, and sparks, smoke, broken pieces and beams |
| `src/smooth.ts` | What makes light run smoothly over a shape and rounds its outline |
| `src/post.ts` | Screen effects that need a pass of their own: the sun shafts and the glow |
| `src/sight.ts` | What can be seen from where you are, so that nothing else is drawn |
| `src/audio.ts`, `src/engines.ts` | All the sound; how each ship sounds flying and boosting |
| `src/score.ts`, `src/tracks.ts`, `src/instruments.ts` | The music: what plays it, the tunes written down, and what they are played on |
| `src/main.ts`, `src/dom.ts` | The game loop and HUD, and finding things on the page |
| `src/state.ts`, `src/types.ts` | What the game is doing, and the shapes modules share |
| `src/menu.ts` | The start menu: every page of it |
| `src/glyphs.ts` | The small drawings of ships and skins |
| `src/style.css` | How everything in front of the picture looks: menus, gauges, buttons |
| `src/lettering.css` | The game's own two typefaces, written by `tools/lettering.py` |
| `src/touch.ts` | Thumb controls for phones |
| `src/loop.ts` | Turning past straight up and straight down |
| `src/helm.ts` | The Plane controls: turning, the speed lever, looking aside and dodging |
| `src/pad.ts` | Game controllers: flying, and finding the way round menus |
| `src/prelude.ts` | The story before a save's first run, told in three acts: `src/shore.ts` (the oasis), `src/fall.ts` (the rings and the Titan) and `src/bound.ts` (the Dragon) |
| `src/vault.ts` | Where a new game opens: the chamber under the volcano, and the waking of the ship |
| `src/cave.ts` | The lava tunnel a save's first run starts in, which is the tutorial: its shape, walls, lessons and collapse |
| `src/saves.ts` | The three saves, and what each one keeps |
| `src/carry.ts` | Moves saves from the game's first name to its new one |
| `src/riddle.ts` | The question mark on the menu where a ship or skin still to be won would be |
| `src/progress.ts`, `src/skins.ts` | What a save has won: levels, ships and skins |
| `src/home.ts`, `src/obelisk.ts`, `src/primer.ts` | Skyhenge as your home: the ships on their stands, the gongs and the portals, the great obelisk that is the forge, and the one that plays the tutorial |
| `src/moorings.ts` | The island of the ships: its shape, the fan of paved ways, the step behind it and the two stone wings |
| `src/hurl.ts` | What the Void Titan throws down while it hangs over the islands, out of reach |
| `src/tethers.ts` | The cords that tie the crystals on the islands to it up there |
| `src/exodus.ts` | The Void Titan's end: how it shatters and flees into the sealed portals |
| `src/dawn.ts` | The ring of light that turns a won run into home, one thing after another |
| `src/portals.ts`, `src/vistas.ts` | What is in the portals: the rippling sheet and its motes, and the view of each world behind it |
| `src/flock.ts` | The stone fliers at home that wake for a practice fight |
| `src/encore.ts` | The shard of the Titan's crystal at home that Skyhenge is begun again from |
| `src/seals.ts` | What is on the portals: the void, its irons and its crystals on a sealed one, the light that pours out of an open one, and how one bursts into the other |
| `src/seep.ts`, `src/overgrowth.ts`, `src/tokens.ts` | How a world has come through its ring onto the island the ring stands on: the ground there, open and sealed, what stands on it and what blows about, and the shapes of those things |
| `src/upgrades.ts`, `src/runes.ts`, `src/forge.ts` | The ships' upgrades and what they cost, the runes that pay for them, and the forge's screen |
| `src/ways.ts`, `src/chain.ts`, `src/shades.ts`, `src/tail.ts` | The Arrow's held Dive and its boom, what the freed bosses' abilities do in flight, the Spark's chain lightning, the Shadow's shades and its decoy's Lance, and the Scorpion's tail that one ability grows |
| `src/quills.ts` | The Arrow's gun as it is upgraded: bolts that swing wide, blades that come back, a ring of feathers, spears, and the talons that rake |
| `src/volts.ts` | The Spark's gun as it is upgraded: lightning that jumps from one to the next, and a bolt that goes through and through |
| `src/stingers.ts` | How the Spark's stingers look at each level of its gun |
| `src/dynamo.ts` | The Spark's bomb as it is upgraded: lightning that runs back along its chain, and a ship that is charged by what it throws |
| `src/tracer.ts` | The Spark's boost as it is upgraded: lightning at sharp turns, and a trail that can be lit |
| `src/levin.ts` | The green lightning the Spark's upgrades are drawn with, and the small dragonfly made of it |
| `src/gloom.ts` | The Shadow's gun as it is upgraded: a ship that fades while its Lance charges and rips the air open, and enemies that get up again on its side |
| `src/haunt.ts` | The Shadow's bomb as it is upgraded: enemies' own shadows torn loose and turned on them, up to a giant made of all of them, and a Vortex that looks like the ship and draws their fire |
| `src/prowl.ts` | The Shadow's boost as it is upgraded: unseen and leaving cuts that burst open, or with its own shadow running ahead and everyone that beats behind it |
| `src/veil.ts` | The Shadow out of sight, for whichever of its upgrades hides it |
| `src/umbra.ts` | The black fire with deep space in it that the Shadow's upgrades are drawn with: tears, slits, holes, flames and hooded figures |
| `src/stoop.ts` | The Arrow's boost as it is upgraded: a cone of burning air, toothed rings and wings of fire, or three sonic booms, each one faster, up to Mach 5 |
| `src/swoop.ts` | The Arrow's bomb as it is upgraded: seekers that each take an enemy of their own, swallows that stay up, hawks, a rope, two ropes that tie down and drag in, and the great hawk between them |
| `src/kindling.ts` | The fire, sparks and loose feathers that gun and bomb share, in one set of draws |
| `src/featherwork.ts` | What gun and bomb are made of: barbed vanes, hammered gold, horn and split stone, the bands of fire behind them, and the air torn open by the rake |
| `src/fittings.ts`, `src/arrowworks.ts`, `src/sunhawk.ts`, `src/sparkworks.ts`, `src/stormwing.ts`, `src/nightworks.ts`, `src/abysswing.ts`, `src/riggings.ts`, `src/mothcourt.ts` | How upgrades show on a ship, and what the Arrow, the Spark, the Shadow and the Halo wear, each with its skin's |
| `src/carvings.ts` | What is cut into the stones, place by place; `src/runes.ts` cuts it, and `src/engrave.ts` where it is a groove in the stone and gives no light |
| `src/lands.ts` | What a world past Skyhenge has to bring, and the list of them |
| `src/passage.ts` | The tunnel of light behind a portal, which the next world is built behind |
| `src/homeward.ts` | The ring that leads home, the same one in every world |
| `src/altar.ts` | The piece of home that ring stands on: its floor and stones, trees, and the turf that spreads from it over the world's own ground |
| `src/making.ts`, `src/readying.ts` | Building something big a piece at a time, and handing it to the graphics chip the same way, so that the picture never stops |
| `src/sand.ts`, `src/gorge.ts` | Sandhenge from end to end, loaded only when there is a way there, and its course |
| `src/wells.ts`, `src/hollows.ts`, `src/captive.ts` | The five wells in the free desert, the ground they lie in, and what is held in the den until they are open |
| `src/joining.ts` | How a skin found out in a world goes into the ship |
| `src/strata.ts`, `src/desert.ts`, `src/wastes.ts`, `src/flora.ts`, `src/gale.ts`, `src/gust.ts`, `src/squall.ts` | The desert's sand and rock, what stands and grows on it, its storm, the giant gusts, and the storm that follows the race |
| `src/raiders.ts`, `src/hoops.ts`, `src/secrets.ts` | The raiders and swarms in the race, the sun rings, and what is hidden there |
| `src/oasis.ts`, `src/daybreak.ts`, `src/pools.ts`, `src/critters.ts` | The desert once it is free: the oasis, the light it comes back in, the lie of its rock and water, and the small life there |
| `src/remnants.ts` | What still sticks out of the sand where the course ran |
| `src/starhenge.ts`, `src/deep.ts` | Starhenge from end to end, and the part of space it is in |
| `src/orbit.ts`, `src/stream.ts`, `src/pikes.ts` | Flying round worlds, the rivers of stars, and what hunts in them |
| `src/guards.ts` | What keeps a crystal in space, for any list of places |
| `src/orbs.ts`, `src/air.ts`, `src/wake.ts`, `src/icering.ts`, `src/henges.ts`, `src/sunrock.ts` | Worlds and the night behind them, their air and clouds, the ring of ice, what was built out there, and the rock in the sun |
| `src/leviathan.ts`, `src/whale.ts`, `src/swim.ts`, `src/hunt.ts` | The Void Whale: its body, how it swims, how it finds its way somewhere, and the hunt |
| `src/crowned.ts` | The void's crystals in their crowns, the same in every world |
| `src/feast.ts`, `src/sunder.ts`, `src/spout.ts`, `src/wreck.ts` | How it eats a world and the ship, what it blows out of the top of its head, and what is left where the world stood |
| `src/awake.ts`, `src/globe.ts`, `src/garden.ts`, `src/blight.ts`, `src/starfall.ts`, `src/frolic.ts` | Once it is free: the great world with its hills, caves and hollow middle, the shape of all that, its birds and seeds, the crystals the void left there, the stars that fill the sky, and how the whale leaps and sings |
| `src/soil.ts`, `src/scatter.ts`, `src/grove.ts`, `src/verge.ts`, `src/tors.ts`, `src/cascades.ts`, `src/petals.ts`, `src/lodes.ts` | What that world is made of: its ground and water, how thousands of things are strewn over it, and those things, in order: trees, grass, rocks, waterfalls, glass flowers, and what is in its caves |
| `src/eddies.ts`, `src/shed.ts` | What a ship does to the water and the plants of that world, and the leaves it knocks off |
| `src/comet.ts`, `src/comettail.ts`, `src/iceheart.ts` | The comet that comes by there now and then: how it flies, carries whoever is in its tail, sheds ice and is shot open, the tail itself, and its head of ice and carved stone with what flies off that |
| `src/belly.ts`, `src/gut.ts`, `src/heart.ts`, `src/shaft.ts`, `src/spindles.ts` | The inside of it: the hall and its gates, the flesh it is made of, the room with the heart, the way up and out, and what spins the webs |
| `src/mends.ts` | The rings on its body and round its heart that mend a ship |
| `src/icehenge.ts`, `src/icefield.ts` | Icehenge, of which the course is there and the fight is not yet: the world from end to end, and the course over its frozen sea with all that moves there |
| `src/icework.ts`, `src/icelook.ts` | The shapes of its ice, and how its sky, sea and ice are drawn |
| `src/kraken.ts`, `src/stalker.ts`, `src/breakout.ts` | The octopus, what it sends after a ship along the way, and how it breaks out between the stones |
| `src/tentacles.ts`, `src/icebreak.ts`, `src/shatter.ts` | Its arms, which are all one sees of it until then, the ice that breaks as one comes through, and what becomes of ice that one hits |
| `src/nautili.ts` | The void nautiluses that keep its crystals, and their ink |
| `src/icedeep.ts` | Under the ice: the cracks that are shot open, the dark, the crystals and gold down there, and how one freezes |
| `src/icereef.ts`, `src/icecoral.ts`, `src/icewave.ts`, `src/icestones.ts`, `src/icefall.ts` | What is there besides: the reef asleep below, its corals that stand in the ice, the great wave that froze as it broke, the stone turtles and markers, and the icicles and snow that come down |
| `src/mirror.ts`, `src/robbed.ts` | The pieces of the broken mirror that bring the fox home, one in each freed world, and the hollow pyramid where the desert's hangs |
| `src/ruins.ts`, `src/masonry.ts`, `src/statues.ts`, `src/geodes.ts` | The shapes of all that stands in the desert: broken ships and pyramids, what was built along the race, guardians and bones, crystals |
| `src/fabric.ts` | The sandstone, timber and bone that is made of |
| `src/furrows.ts`, `src/bow.ts` | What a ship does to sand, water, plants and whatever falls as it goes by, and the sheet of it that goes up on either side, in space too |
| `src/keepers.ts` | The scorpions, scarabs and cobras of the void that sit round a crystal in the desert, before it is free and after |
| `src/hold.ts`, `src/sting.ts`, `src/scorpion.ts`, `src/rubble.ts` | The desert's crystals, and the Void Scorpion: under the race, chased, and in its den |
| `src/turntable.ts` | Turning the ship round on the start menu |
| `tests/` | Automatic tests, with a pilot that flies whole runs |
| `tools/` | What writes the lettering, puts the next build together, packs the game into one file to try out, and reports how GitHub's runs went |
| `docs/` | Why things are the way they are |

Models, textures, lettering and sound are all generated in code. What you have won and found is saved only on the player's own device.
