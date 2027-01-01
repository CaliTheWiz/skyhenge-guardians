# Starhenge

The third world: open space, with a great world of storms, a cracked one, a moon, and two rivers of stars between them. `src/starhenge.ts` is the world as `Land` asks for it,
`src/deep.ts` is the place.

## Flying round worlds
- **Up is whichever way leads off the nearest world** (`src/orbit.ts`). `tilt` turns the whole of a ship's flying, so level flight carries you round. Nothing steers for the player.
- **Turn the view only through `turnBy` or `rig.gaze`**, or a view that is past straight up turns the wrong way.
- **Nothing stands on a world until the whale is free.** Its ground is far down under the clouds and is only paint. Whatever was built hangs in the air: rings, gateways, islands (`src/henges.ts`). Then one
  of them wakes and has real ground: see "Once it is free".
- **The air of a world is one thing** (`src/air.ts`), walked through in small steps, with no layers to see. It is drawn small, before the picture. What hangs in it fades by `GL_AIR`.
- **A world is one picture from space down into its clouds.** Its clouds wear the storms and colours that were painted on it (`uFace`), all of them from far off and still over half close to. Clouds with
  colours of their own turned a blue world into a pink one within a second. They come up through the painting while its ground goes down behind them (`lowered`), and only then stand up and open.
- **A shadow may dim a thing but never hide it.** The dark half of a world still has to be flown.

## The Void Whale
It is freed, not killed: the void has grown over it, and it is the void that breaks. It is about 5 km long, so it is flown along like a cliff. `S` in `src/leviathan.ts` is the one number for
its size.

| Part | File | What happens |
| --- | --- | --- |
| The hunt | `src/hunt.ts` | It swims round both worlds. Nine crystals hold the void on it: six hang about the worlds, some of them hidden, three are in its back |
| Swallowed | `src/feast.ts`, `src/sunder.ts` | It breaks the cracked world, eats it, turns and comes for the ship |
| Inside | `src/belly.ts`, `src/heart.ts` | A hall of ribs that squeezes, with webs across it and three nests, each shut by a gate that crystals hold. Then the heart, in a room of its own |
| The way out | `src/shaft.ts`, `src/spout.ts` | The room shuts round the ship and drives it up through the roof, out of the top of its head, past the islands, to the moon |
| After that | `src/wreck.ts`, `src/awake.ts`, `src/frolic.ts` | It lives there. The world does not come back: there is broken crust, and islands. The other one wakes |

- **A ship is stopped by the skin that is drawn.** `reach` in `src/leviathan.ts` is measured off that skin when it is built, for a few ways its mouth can stand, and `near` in `src/whale.ts` asks it.
  A round shape of its own let ships in: its jaw and throat hang up to 200 m outside of one. Change its shape and there is nothing else to change. Its side fins and its tail do not stop a ship.
- **Whoever meets it head on goes up and over its back** (`vault` in `src/starhenge.ts`). The view comes round with the ship for a second, or the nose stays pointed into its face and the ship circles its chin.
- **Guns reach further out here** (`sight` in `src/starhenge.ts`). A ship passes a crystal at about 200 m/s, and with the reach they have elsewhere that was half a second in range: a crystal took
  three passes or more. The crystals of the hunt can be aimed at from further still (`far` on their marks, 720 m), and a shot at one lives long enough to get there. One good pass breaks one.
- **To a ship that closes in on it, the whale lies still** (`tow`, from 1150 m off for whoever is headed for it, from 560 m for anyone else). It takes the ship along, and what the ship has fired, and a crystal's `vel` is told as the ship sees it. Shots used to be led by how fast
  the crystal went through space, which jerked by 30 m/s several times a second, so they went to all sides of it. Two things may not come back: a step in its spine or in which way its back is turned from one frame to
  the next (`pose` in `src/whale.ts`), and leading a shot by a speed that was read off two frames without smoothing it. A ship that is after a crystal which hangs in space is not taken along when the whale goes by.
- **Its hide does not hold a ship** (`soft` in `src/orbit.ts`). Drawn down to it like to a world, nobody could stay up beside a crystal, and as its body bent the view was turned off whatever was aimed at. Now it only says
  which way is up, and the lens rolls to that round the crosshair.
- **What is behind its body is not a target** (`look` in `src/hunt.ts`), as nothing else would stop a shot from that far.
- **Its crystals are kept** (`src/guards.ts`) by two or three of the stone fish of the rivers, larger, that go round them like sharks and leave one at a time. Only one group is on the whale, which has enough to throw at a
  ship by itself. They go with their crystal and do not come back. The class takes any list of places, moving ones too.
- **All it does to a rider ends with its last crystal** (`rage`), also what is already running along its body, and its rings go too. From then on there is only the world it eats to look at.
- **Its crystals are Skyhenge's, many times as large** (`src/crowned.ts`): the same crown, which opens and loses its plates as the crystal is hurt, or nobody can tell a hit from a miss at that speed.
- **Its blowhole is a hole** (`VENT` in `src/leviathan.ts`): two lips with a band of gold in them, and a way down that can be seen into. The skin over it is left out by the shader, so nothing may be laid on its back
  there. It is a slit between two breaths and opens with each one (`exhale`). The top of its head faces the way it throws the ship, the ship begins down in the hole, and whoever turns round looks straight
  back into it: so what is blown out is thin when seen from right above.
- **Free, there is nothing on it that could be taken for the void.** Crust, thorns, the glass teeth and the bad veins in its mouth are gone, and its own plates, which were dark, turn to pale stone (`uWaking`).
- **Its mouth stays all but shut until it eats.** The throat is black: no light, so that it looks as deep as it is.
- **It is never put anywhere.** `swim` in `src/swim.ts` finds a way from where the whale is, and how it is headed, to any one of a few places it could be, round both worlds and the ship, and it swims
  that way at its own pace. To eat the world it may come up from any side, as long as that is across the view. A chase that steers at a point missed it by a kilometre or more, and had to jump.
- **Nothing draws a ship that cannot see what does it.** When the world has gone, the whale comes round to a place in front of the ship, with nothing between, over the great world's air, and best of
  all where the view is headed. It opens its mouth there, dust and stones go in, and a second after that the ship does (`turn` in `src/feast.ts`).
- **Behind the great world** the whale waits a few seconds for you to come and see, and then eats without you. The light and the sound of that get there, and after that it comes round to where you are.
  Hide again before it has hold of you, and it comes round again.
- **Down on the world that it eats** there is nothing to see of it, so the ground shakes and lights up under the cloud. Then the world breaks up round the ship, and the ship goes down with the pieces
  (`taken`). So does whoever hangs in front of its mouth. The air of a broken world thins out over three seconds (`left` in `src/air.ts`).
- **The view turns slowly to what goes on**, and any touch of it takes it back (`watch`).
- **The world breaks by one number** (`src/sunder.ts`), the seconds since it began. The debris that stays is that number stopped late, so it costs nothing to come back to.
- **`CRACKED.at` moves.** When the world is gone its middle is put far away, so nothing pulls or stops a ship there. `feast.home` keeps where it was.
- **Nothing chases the ship once it is out.** There was a black hole where the world had stood, to be outrun by flying through a line of stars. Whoever lost the line was pulled in again and again
  with no way to tell what to do about it, and it stood where the islands should be seen.
- **Rings that mend hang over its hide** (`src/mends.ts`), between its crystals, where the way from one to the next goes through them. The whole of each is clear of the skin and its thorns however the whale bends. One keeps its light if the ship is whole, and otherwise has it back after
  14 seconds, so that going round again is worth it.
- **A save keeps one place here, inside the whale** (`belly` in `src/saves.ts`), with which crystals of the hall are gone. It is kept when you are swallowed and each time a gate opens, and lasts until the win.
- **Flying into its open mouth later starts it all again.** The world is back for as long as that takes, because the whale has to have something to eat.

## Inside it
- **Nothing pulls at the heart.** It used to be flown round like a world, which held every ship down on its crust: there was one way to fly there and nothing to choose. Now the room is over 400 m to the
  walls, guns reach across it (`sight`), and there are vessels, islands and rings that mend out there to use.
- **A crystal behind the heart is not a target** (`alive` goes, `hp` stays), because nothing else stops a shot there.
- **What it does depends on where you are.** Thorns are for whoever is within 125 m of the crust. The ring that a beat sends out is for everybody, in the plane the ship flies in, so any way out of that plane will do.
- **Spindles** (`src/spindles.ts`) guard the nests, and come out of the walls after the third and the sixth crystal. They keep before the ship wherever it goes, so they pull a fight away from the crystal it was at.
- **The room, the vessels, the ribs and what a ship can touch shut by one number** (`uClench`; `wall` says it in the code, `GL_CLENCH` on the graphics card). Change one and change the other.
- **The ship is driven out, it does not have to find the way.** `drive` in `src/shaft.ts` takes it round the heart, never through it, and up. That is the one place here that turns the view by itself (`face`).
- **The whale throws the ship about twice**: on its way in, and from the shaft until most of the way to the moon (`toss` in `src/starhenge.ts`, `thrown` on the ship). Only the hull whirls. Where the ship is and the view stay as they are,
  because a view that turned with it would make people ill. From the first pull until it is let go at the moon a ship flies neither forward nor back, and has no boost and no Space move (`swept`): pushing against what carries
  it only made it stutter.
- **Everything lives by the heart's beat**: its light in the walls, the pulses along the vessels, and each stroke with which the room shuts.

## The islands in the debris
They are there from the moment the ship is out (`src/wreck.ts`). They are few and large, and their solid parts turn with them, so `Wreck.solid` asks in each island's own measure instead of `Deep`'s list.
The world's piece of the mirror ([why](fox.md)) is there.

## Once it is free
The place has to change as much as Skyhenge does when its eclipse ends, or Sandhenge when the storm goes. So something large is kept back for that moment, in the sky, on the great world, and in the whale.

- **The sky is all but black before** (`lit` in `night`, `src/orbs.ts`). The threads of gas are left at a fortieth, enough for a crystal or the whale to stand out against. The stars leave by the blowhole behind the
  ship and light the sky as they go over it, in about five seconds (`src/starfall.ts`). It is one number, the angle they have got to, so the night has no second picture to load.
- **The great world wakes** (`wake` in `src/deep.ts`). The storm tears open in bands while the ship is on its way from the blowhole to the moon (`part` in `src/orbs.ts`), with
  the view turned that way, so that it is seen going and not found gone. The land is there underneath from the first hole on (`Awake`). The other world was eaten and stays debris.
- **Its shape is one field of distances** (`src/globe.ts`), 112 cells to a side: hills, rivers, five ways down to a hollow in its middle, and two more under the hills. The skin that is drawn is laid over that field, and the
  ship, the shots and the lens ask the same field. Nothing has a shape of its own for being bumped into, so there is no wall that cannot be seen and no hole that cannot be flown into.
- **Up lets go under the ground** (`hold` in `Ground`, `src/orbit.ts`). Over the hills up leads off the world as everywhere. In a cave that would roll the view all the way through, so there a ship flies as in open space, and slower.
- **Its ground never breaks a ship.** A soft push begins 13 m off, and what gets through that slides (`hills` in `src/starhenge.ts`). This is a place to look round in.
- **The caves are lit by what the sky is lit by:** stars in the rock, and a small sun in the hollow, with three rings of gold about it. Dark rock with a glow in the cracks is the lava tunnel's look and stays there. The small sun mends whoever comes close.
- **It has to read as a living world from far off, and not as a moon.** What does that is water, dark woods, snow on the highest ground, and shade: every point of the skin knows how open it lies and whether a hill stands before the
  sun (`lies` in `src/globe.ts`), and clouds throw shadows.
- **And from close by it has to hold as well as the islands do**, from every side. Its ground is one skin with one shader (`src/soil.ts`): rock in level beds, turf, beaches, snow, and water with its bed showing through. Each ends where another stands
  higher than it, never along a line. What grows on it asks the same functions for its colour (`GL_TURF`), so grass is always the colour of the turf it stands in.
- **What stands on the ground tells the ground so** (`Chart` in `src/soil.ts`): a small map of the world's heights with foam, wear and shade marked on it. That is where the shade under a tree, the foam at the foot of a fall and the bare earth round
  a gate come from. Anything new that is put there should mark it too, or it looks laid on top.
- **There are thousands of each thing, and only those that can be seen are drawn** (`Scatter` in `src/scatter.ts`): their places lie in a picture on the graphics card, and a list says which to draw and how finely, sorted out just before each picture by
  where the lens is (`look` in `src/awake.ts`). One shape goes over into the next speck by speck, but a tree spray by spray (`aMid` in `src/grove.ts`): specks crawl over leaves, and looked like a fault. The sprays between the lens and the ship draw in the same way, so that a tree you fly through opens round the ship and never hides it. Grass and small flowers exist only round the lens (`src/verge.ts`), a few cells worked out at a time.
- **Water and plants answer a ship** (`src/eddies.ts`), and go on doing so after it has gone by, which is what makes it look real. Two small square pictures travel with the ship. In one the height of the water is worked out like real
  waves, so they cross, run out behind in a V and come back off the shore; in the other each spot is a spring that the ship's air bends, and trees, grass and flowers look up how far over they are. Nothing else may move a plant by how near the
  ship is. It costs two small pictures a frame, and nothing once all is calm. Leaves come off a tree that is flown through (`src/shed.ts`), and beside a low ship stands a sheet of spray (`src/bow.ts`, the desert's too).
- **Its water shows what is really over it** (`heaven` and `across` in `src/soil.ts`): the painted sky, the clouds, the land on the far side, known only from the map of heights and its shade, the ship, and the sun as a road of sparks.
- **Three small flocks of birds are enough.** Nine filled the sky over so small a world.
- **Everything stands straight up and in the ground.** `upright` and `footing` in `src/scatter.ts` are for that: the ground that is drawn is a little smoother than the map of its heights, so a height from that map alone leaves things hanging. Buildings
  stand on footings as deep as the ground there is uneven (`level` in `src/awake.ts`), and nothing is built where that is more than they reach.
- **The order they are made in matters:** water first, since it finds its own way down (`src/cascades.ts`), then what was built, then trees, rocks and flowers wherever there is room left.
- **Rocks high enough for a ship to meet are solid** (`lumps`). What is lower than the soft push of the ground is not, and trees never are.
- **The void has left six crystals there** (`src/blight.ts`), four on the ground and two inside, so that there is something to do that changes the place. The ground round each is dead: one list of places and widths (`uBlight`) tells the land, the
  trees, the flowers and the caves, so they can't disagree. When one breaks life runs outward from it, and light goes on over the land. What keeps a crystal (`keepers`, `src/guards.ts`) goes with it, and goes for nobody through the ground.
  Broken ones are kept in the save (`healed`), also when the whale is fought again.
- **What the void had in the rivers goes with it:** no pikes, and nothing at the top of the screen that says where to go.
- **The ring home** (`exits`) hangs where one comes in, by the moon and over the top of the awake world. It hangs straight up, so on a round world only a place near the top will do. In space its altar lies on a rock of its own, and up there on the ground. Before the whale is free there is only the first, until the hunt has begun.
- **It is built while nobody waits for it.** All of it takes well under a second on a computer, so it is made in steps of 3 ms while the ship is inside the whale (`rest`), and what is left of it when the ship gets out is done at once. Only a
  save that is free already pays for it while loading. Keep each step short: `yield` in `raise` is where it may stop.
- **What is in the caves is not drawn** until a ship is near enough to look in (`inner` in `src/awake.ts`).

The whale plays (`src/frolic.ts`):
- **It has a round of its own** (`playground`), wider than the one of the hunt and clear of the world, with two leaps in it. Where it comes up and goes down hang pools of stars. They lean toward the middle, or whoever is there sees only an edge.
- **Its song is a wall that goes out from it at 300 m/s**, three in a row, every 13 seconds. It can be seen from far off, and the plants and the ground of the awake world light up as it goes over them.
- **Whoever flies the way the song goes is taken along**, and stays free to steer and to leave by turning off. It never takes a ship that is close to a world, down on the whale's hide, or going some other way, and after it has let go there are a few
  seconds of rest: without them it caught the same ship again and again. It goes through a world, but takes a ship round it.
- **Its hide lets go of a ship that flies at its open mouth.** Held like a world holds, a ship was turned aside before it got there.

## The comet
Now and then one comes by once the whale is free (`src/comet.ts`), so that there are runes to be had in a freed world without playing a level again. It starts by itself, and nothing on the screen says so: no text, clock or list.

- **It has to be noticed.** It comes in where the view is, never from behind a world (`come`), across the picture, or its tail would be a point. A sound of its own comes from where it is. From far off its tail is drawn wider and brighter
  than it is close to, and its light never gets smaller than a tenth of the picture. The view is not turned to it.
- **It has one tail.** The second one that real comets have, straight away from the sun, read as a beam of light standing on it.
- **It comes by fast and then slows down**, so that it is chased and not met. Whoever is headed for it goes three times their own speed (`goal` in `src/orbit.ts`), and is taken along bit by bit from 1,500 m behind it. The slowest ship catches it.
- **In its tail it lies still.** A ship there is told by how far behind the head and how far to a side it is (`Berth` in `src/comettail.ts`), and is put back there after each step, so it stays in the tail round every bend. The view turns with it (`bend` in
  `src/orbit.ts`), and so does what was fired. No world pulls meanwhile. Flying out to the side is all it takes to leave.
- **It never turns tighter than 820 m**, because whoever is in its tail turns with it. It looks far ahead for that, and goes round the worlds, the islands and the whale.
- **Its breath blows a ship back** close to, or whoever hung before its nose would be out of reach of all it does.
- **What it sheds is told first by a crack**, and always has a way out: a handful with one lump at the ship, a ring with room in the middle and one more lump after it, and a row to be got over or under. Shots break any of it.
- **It turns a whole slab to whoever is behind it**, so nobody waits for one to come round, and what faces away is not a target.
- **The runes of the stone show through its ice**, bent and dimmed, so that it is seen from the start that there is something in there.
- **It pays up to 68 runes** (`wish`, `slab` and `comet` in `src/upgrades.ts`): 1 for each light in its tail, 3 for each of seven slabs, 24 for the stone. Most of it is for cracking it open. The next comes two and a half to four minutes after the last has gone.
- **It stays as long as somebody rides it**, and otherwise for about three minutes. What was broken stays broken, so whoever loses the ship can catch up with it again.

## Home in the sky
Home's planet hangs over all of it, straight across from where home sees this world. How and why: [The worlds in each other's sky](home.md#the-worlds-in-each-others-sky).

What belongs to Skyhenge is put out of sight here one thing at a time, and `hide` in `src/world.ts` must not bring any of it back: the far half of its clouds once hung out here as a pale square.

## What hides in the sun
`src/sunrock.ts` keeps a rock exactly between the ship and the sun until somebody flies into the glare. Nothing points to it. The glare is hidden by whatever stands before the sun, like the sun itself. The Shadow's creature is in a cage there, which holds until the
whale is free.

## Loading
Weather and rock are painted once onto cubes while the world is built (`src/orbs.ts`), which is most of the wait. `raise` in `src/deep.ts` stops between them.
