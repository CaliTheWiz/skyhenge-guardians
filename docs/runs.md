# Runs and saves

## Shape of a run

- **Two halves.** The first version put everything in one run, which was too much for one go. Now it is four
  canyon crystals and the Sky Dragon, then six crystals on the islands and the Void Titan. A lost run can continue from
  the last crystal or boss (see [Saves](#saves)).
- **The sun is gone until the Titan falls**: behind the menu of a save without a home, through the canyon and over the islands. When it came only with the last fight, the light coming
  back at the end gave back what had been lost for three minutes. It shows without a word what a run is for, and tells a run from home at a glance. Down by the lava the dark is milder,
  since that is where a player learns to see what is what.
- **The clouds stay sealed** and the ways up stay shut until the Sky Dragon goes free (see [The volcano](skyhenge.md#the-volcano)).
- **Nothing counts down, and nothing is timed.** There used to be a clock to beat, medals for a quick run and a leaderboard. All of it asked players to hurry through places that are there to be looked
  at. What makes a moment urgent has to be in the world and in sight: something that throws, falls, blows up behind you or races you. Only a race has a clock (`Land.clock`), and only the desert's
  keeps a best time. What else there is to find, no screen tells.
- **Few flying enemies.** The first ones were too many, too fast and impossible to aim at. At most two are out at once, they
  stop before they shoot, and shots lead their targets.
- **Rock and cloud are cover** (`spots` in `src/world.ts`). Nothing takes aim at a ship it can't see. An attack through the island
  between you can't hit, can't be answered, and looks broken from below, where only the ground overhead is being shot at. Getting
  behind something calls off an aim, and a shot in the air stops turning after the ship. The look is a fine one, since a coarse one steps
  over an island's thin rim. The Void Titan's volleys wait the same way; its beams and lances don't, so hiding doesn't stop the fight.
- **The rings to the other worlds stand in a run sealed, and must look dead.** Open archways in a run once confused people. The void in them, the irons and the crystals say
  that there is nothing to do there, and nothing on screen speaks of them. The bonus the old archways gave is in the speed rings. See [From the run to home](home.md#from-the-run-to-home).
- **Rings need a clear path** in and out. Early ones were blocked by rock.
- **The canyon floor is one sea of lava**, from wall to wall. When it was a third lava the Sky Dragon came up against the shore,
  or through whatever stood near it. Dry ground is left only under the three shelves, whose caverns are built to it, on two islets
  that carry something (`ISLETS` in `src/layout.ts`), on the roosts (`ROOSTS`, see [Bosses](bosses.md#bosses)) and along the foot of the walls.
  Ten slender stacks stand in it for cover, never within 60 m of each other. Don't fill it up again: the open view is the point.
- What lies more than 3 m under the lava is not drawn.
- **Lava is mostly dark crust.** With this much of it, the old bright lava washed the whole screen orange and hid the ships.
- **Three height tiers.** The first map was built for ground level and felt wrong once ships could really fly.

## The story before it

A save's very first run begins with a film of some twenty-two seconds, `src/prelude.ts`, in three acts. The void takes the oasis (`src/shore.ts`). It has taken the last
ring at home with it, the Titan rises before the sun, and its crystals seal the rings one by one (`src/fall.ts`). The Dragon fights it, is chained, and is dragged
down through its own volcano (`src/bound.ts`). Then it is dark, and the ship is woken in the vault below.

- **Everything in it is the game's own**, in the place where it is in play: the rings and their seals, the Titan, the Dragon, the crater. What the player finds
  afterwards is what they saw happen. Only the oasis is made for it, a small shore far off the map, because building the desert would take too long, and because
  how the whole oasis looks is kept for whoever gets there.
- **One shot runs into the next.** The last crystal shuts the picture, and what is seen in it is the dark in the last ring, out of which the lens then backs. It ends
  in the lava, and the chamber under that is black.
- **The lens never stands still.** An older film of bosses posing was dull. Here every shot is on its way somewhere, and something happens in each second of it.
- **No bars, no words, and no blur or split colours over the picture.** It should look like the game, and a phone has none of that to spare.
- **No orchestra.** Horns, rumbles, iron and silence, all made in `src/audio.ts`. The tunes begin with the ship.
- **Upright and sideways each have their own way for the lens** (`glide`), blended by the shape of the screen. A tall picture can't hold all the rings at once, so it goes past them.
- **It is told once for each save**, and holding anything for `HOLD` seconds leaves it. A tap doesn't, or somebody still tapping from the menu would miss it. The only sign
  of that is a ring that fills up while something is held.
- **It is built while the menu is up**, a few milliseconds a picture, and only for a save that has not seen it. If somebody is quicker than that, the rest is built in
  the dark a run begins with; if its file is not even there yet, the run begins in the vault.
- Each act goes by its own clock alone, so that it can be looked at from any moment. `show(false)` puts back whatever it changed.

## The waking

A run in the tunnel opens in a chamber deep under the volcano (`src/vault.ts`), where the player's ship has slept in a stone cradle, unlit and forgotten. In a little over seven
seconds it is woken, and it is the player's from then on, in the same picture. `BEATS` has the times.

- **Told by what you see and hear, and by nothing else.** No word, sign or gauge is on the screen until the ship is yours. What there is to know: the place is old
  and dead; something terrible is going on above; and you are what is left. The six other cradles are broken and empty, and give the last of their
  gold to yours.
- **One thing after another, each a change of light.** A dim sky down a well in the roof. Three blows from above, and with each the light turns more to the
  void's and the roof cracks. Gold runs along the floor from every cradle to yours. The ship coughs, dies, and comes on, and then the chamber is lit by its own gold.
- **The Dragon is not seen from here.** It once looked in through the well and was chained there. That was hard to make out through a hole, and stole the scene from the ship.
- **Cold until the ship is on.** Everything this deep is red with the heat of the lava, which made a sleeping chamber look like a furnace. `world.chill` keeps that
  out, and lets it back in as the ship flies off down the tunnel.
- **It is part of the game.** The lens lies on the floor beside the ship, and rises behind it to where it flies from. It is the real ship
  in the real chamber. The first push is what breaks the cradle, so the player does the last part of the waking.
- **It never holds anybody up.** Any key, tap or button goes on to the next part (`PARTS`): first to the gold, then to the ship coming on. Not all the way at once,
  or somebody still tapping from the menu would miss it. Escape and a controller still pause, and the pause screen can skip the whole tutorial.
- **Everything in it follows from `t`**: what is lit, where the lens is, what hangs where. That is what lets a press jump ahead with nothing left half done. Only
  sounds, dust and falling rock are set off as `t` passes their moment.
- It puts the world's own lights back when it ends, however it ends (`end`).
- **The wall behind the ship is engraved and gives no light.** Glowing strokes laid on a row of tiles looked like a sign hung in the cave. Now it is a broken slab with real grooves in it (`src/engrave.ts`).
  There is next to no light back there, so the light that shows a cut, from high up on one side, is painted into the stone.

## The way out

After that the first run goes out through lava tunnels (`src/cave.ts`). It is the
tutorial: it teaches flying, shooting and what the things in the canyon are, and sending a shot back, before there is an enemy to worry about. A player who does as they are
told is out in about a minute and a half.

- **It stands by itself as the start of the game.** The first lesson comes up as soon as the ship is awake. The mouth opens on the
  Dragon in its chains, and no line comes up there: the goal line appears with the run and says how many crystals are left. The chains drag it back
  under, and the lava it throws up rolls on after it is gone (`reset(true)` in `src/keeper.ts`). Cleared along with it, the dive had no wave at all.
- **All the teaching is in here.** A run brings up no line on how to fly, dodge or fight, not for someone who skipped the tunnel and not after changing the
  controls. Every list of controls is on the pause screen, and the tutorial can be played again. So something new that has to be taught gets a lesson here.
- **No pictures on the way.** Line drawings of the Dragon and the Titan once hung in the arches. They looked like signs beside the
  carved stone and the real bosses, and filled the screen just as a player was learning to steer.
- **One lesson, then the next** (`LESSONS`, `Step`). Each has a line that stays up until the player has done what it says, and the way
  on is shut until then, however long that takes. Nothing breaks or opens by itself: that would take the lesson out of the player's
  hands. What bars the way: a crystal, a fall of rock, a great crystal and a crystal that shoots for theirs, and two
  stone doors (`GATES`) for the ring and for boost. Without that a new player is through it before a thing has sunk in.
- **The ring's door waits for the ring alone.** It parts the moment one is flown through, and its line stays up as the ship goes on. A ring
  throws the ship at the door, so a door that also waited for the line to be read, or for the player to have looked round, was still shut when the ship got there.
- **The vault's own door waits for no lesson.** The push that breaks the ship out opens it, wide by the time the ship is there. A ship that has just learnt to go forward is at that door in
  two seconds, before anybody has looked round. So looking round is learnt on the way to the ring, and no door waits for it, only the lines after it. Only
  what the player turns counts for it (`CameraRig.turned`), since the bends turn the view as well. A ring flown through before its line came up counts too.
- **The boost door is gone before the ship is there.** The press itself opens it, the halves part in under half a second (`PART`), and
  until then the ship is eased to a stop well short of it (`WAIT`), so even the quickest boost has the room. A door you hit while
  doing what the line says would teach that boost is a mistake.
- **A gentle pace while there is something to learn.** `PlayerSkiff.ease` holds every ship to about 25 m/s, boost and bombs do nothing
  until their lesson and their buttons are unlit. After the last one the ship is itself again, just as the roof comes down.
- **By using it.** A ring to fly through, a crystal to shoot, a fall of rock with green jars at its foot, a shell with a bomb charge
  in it, a crystal only a bomb breaks, a vent up a chimney, a crystal that shoots, and last a door for boost and a collapse to outrun with it. They are the
  same jars, shell, charge, rings and vent as in the canyon, made by the same code, so what is learnt here is true there.
- **One short line for each**, at the place it is needed, worded for thumbs, a controller or keys. Two are longer: the rings' says what
  a ring gives, and the crystal's says that you can aim while you fire, which is easy to miss on a phone. The crystal's stays
  up for five seconds even when the crystal is gone in one, or nobody could read it.
- **Sending a shot back has a crystal to itself** (`by: 'back'`, `SPIT`), since the Void Titan's fight is built round it. Only its own shot breaks it. It heats to the colour of
  its shot first, as the sentinels do, and the shot is the sentinels' own at half their pace, so the closing ring can be watched. It keeps shooting until one comes back. BOOST is lit
  for this, but only for a tap: holding it waits for its own lesson, the next one.
- **Nobody can fail it or get stuck.** The score starts at the mouth, with a whole ship and no bombs in store. The hull
  never drops under 42% inside. Everything a lesson needs stays within reach until it is done, the chimney's air carries every ship
  up, and a player who flies for 14 seconds without getting any further has the view brought round to what is next.
- **It waits for the player until the end.** The roof only shuts the way back behind each lesson. After the last lesson it really follows.
- **The crosshair settles only on what it makes sense to shoot.** The rock never takes it, nor the great crystal before its own line,
  or it would pull shots off the jars and the shell. Those two draw fire a little here (`meant`), so a first try with a thumb works.
- **A wall is never a stop.** Speed into the rock becomes speed along it, and the view is eased toward the way on only while the
  hull is on the rock. That is what lets someone who only holds the stick forward get through; it is not a ship that flies itself.
- **One line is everything.** The drawn rock, what the ship slides along, what stops a shot and where the lens may go all come from
  `LINE`. The drawn rock is rough only outward from it, so nothing you can see is closer than what you can hit. Everything else is
  placed in metres along it, so after changing a stretch move what comes later by as much.
- **It lies outside the canyon**, south of the wall, and `world.cave` is empty while the map is laid out. Its mouth is cut into the wall
  from the same triangles, without drawing a random number more or less, so nothing else on the map moved. Its jars, shell and
  charge (`deep`) come last in their lists for the same reason, and are there only while someone is in the tunnel.
- **It can be left at any time, the first time as well** (`skipTunnel`): a button at the top, Enter, View on a controller, or the pause
  screen, which is the way for a mouse the game is holding. For the save it is then as if it had been flown to the end.
- **A save flies it once, on its first run** (`knowsTunnel` in `src/saves.ts`). Every later run on that save starts where the tunnel comes out. It counts once the ship is out at the
  far end. Nothing is saved while in it, so leaving half way means starting it again. A level that is won never starts with it, not
  even in a save from before there was a tutorial.
- **It can be played again on purpose** (`drill` in `src/main.ts`), from its obelisk at home or from the settings. That is the tutorial alone: a
  few seconds after the canyon opens, the screen goes dark and you are back where you started it. It is practice, so it keeps nothing: no
  runes, no checkpoint, and it doesn't stand in for a save's first run.
- The world outside isn't drawn until 330 m from the mouth, and the sun is off, so the tunnel costs less to draw than the canyon.
- In tests runs begin in the canyon unless `tunnel` is set in `openGame`.

## Saves

`src/saves.ts` keeps them, and the part of `src/main.ts` under `saves` uses them.

- **The game saves by itself**, at every crystal, before each boss and after the Sky Dragon. Nobody has to remember to, and a phone
  that closes the game loses nothing but the flight since the last crystal. "Save and quit" is the same thing said out loud: the button
  is the old Main menu button, renamed once there is a place to come back to, and the line above it names that place.
- **You come back to a place, not to a moment.** A run picked up starts where that stage starts, with a full hull and the broken
  crystals gone. Saving every enemy and shot would be far more to keep right, and could trap a player in a moment they can't survive.
- **A run goes on in the ship it was flown in.** With another ship picked, the button starts a new run, and the line over
  it says which ship the saved one is in, so choosing a ship always does what it seems to. Once there is a home the button flies there
  instead, and a run starts from the crystal there, which asks first, so the menu has no button of its own for it. The smaller button
  is there only beside Continue. A new run replaces the saved one only when it has a place of its own to keep.
- **A lost run ends on a screen and a won one doesn't**: it turns into home. See [From the run to home](home.md#from-the-run-to-home).
- **Another world keeps its place beside the run in Skyhenge** (`LandSave`, `keepPlace`), never instead of it, so going to look at the desert costs nobody a run. Continue goes on with
  whichever was flown last (`resting`). The way back is through the passage behind the world's portal, since the world has to be loaded and built first. The portal at home leads to that place too, in
  the ship it was flown in and until the world is won. In another ship it starts from the beginning, and the place stays until the new race is won. Going into a world that is free lets go of a
  race flown again there.
- A continued run can win everything a whole one can.
- **Three saves**, so that people who share a device don't fly over each other's runs. Each has its run, ship, skins and finds, and its own
  first time through the tunnel.
  The settings belong to the device.
- **Save 1 uses the names things were kept under before there were three** (`keyOf`), so nothing had to be moved, and what a player
  had is simply in it. Skins that the old leaderboard proves were won are counted once, for Save 1 only (`wasOne`, `oldWinners`).
- **A save can have a name** (`nameOf`, `keepName`), up to 12 letters, and goes by its number until then. Only what the game's own lettering
  can write is kept: an accent goes, its letter stays. The pencil on the ship page changes it. A new game's name waits for Start, like
  everything else about a save that may still be somebody's.
- **A save goes only after asking**, with the answer that keeps it selected: by deleting it on the Load game page, or by a new game
  replacing it once all three are in use, and then not until Start is pressed. Deleting (`dropSave`) leaves what belongs to the
  device alone. Anything new that is kept per save has to be cleared there and in `beginSave`.
- Whatever is read back is checked first (`isRun`). **If crystals are added, removed or moved, raise `MAP`**, or an old run comes back with the
  wrong ones broken. `isPlace` and `LAND_MAP` are the same for the desert, its crystals and the scorpion's parts.
- What a save has won is under `levels` (see [Winning ships, skins and a home](home.md#winning-ships-skins-and-a-home)).
- New things to keep: per save through `keyOf`, for the device under a plain `skyhenge-` name.
