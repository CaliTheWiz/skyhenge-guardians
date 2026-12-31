# Testing

`npm test` builds the game and plays it in a real browser. It needs Chrome, or `npx playwright install chromium`. A test that passes prints one line. One that fails also
prints a `FAIL` line for each thing that did, and, if it broke off, the last checks that passed before. `--all`, or `VERBOSE=1`, prints every check with what it measured.
Keep the scripts this quiet: an agent reads all they print, and then reads it again at every later step.

| Test | What it checks |
| --- | --- |
| `smoke` | Open the menu, launch, fly, fire, bomb, pause, restart and quit with mouse and keyboard; a run brings up no message by itself, with either controls; a clear message if 3D is missing |
| `saves` | A run comes back after the page is closed, from every kind of place; three saves stay apart; what was there before belongs to Save 1; a new save starts in the Arrow, whatever another has won, and wins the rest; one is only replaced after asking; damaged saves and blocked storage do no harm; with keys, a finger and a controller |
| `place` | The desert comes back where it was left after the page is closed: at the crystals, at the start of the chase and in the den, with what was broken still broken and the racer who overslept still up; the run in Skyhenge stays as it is, and Continue goes on with whichever was flown last; the menu and the pause screen say so and fit a phone; damaged places and blocked storage do no harm |
| `finds` | Secrets pay once in a save and are kept; the ring climb counts only in one go; no page of the menu says that there is something to find, before or after; only a faster race is a better one |
| `home` | A new save has one ship and no skins; winning opens the rest and a home; there, nothing hurts and no clock runs, every ship can be taken from its stand and break a gong, nothing stands in a portal's way, each has a view of its own behind it, open ones shine and sealed ones are dark and in irons, shut portals turn you back, the shard in the Sun Gate's place darkens the sky and starts a run, and shows behind the menus; the freed Dragon lies in the crater, gets up and crosses in front of you and has its day, lands on its back feet first, lies with no foot in the ground and stays in the picture upright; the kept run is left alone; the tutorial can be played again from its obelisk and the settings, comes back there and changes nothing in the save; with keys, thumbs and a controller |
| `flock` | The gongs hang off the outer side of their island; the stone fliers stand in the very middle of it, clear of the stones, the fox and the Dragon; they sleep on however near anybody flies and through a few stray shots, wake when they are really shot at, hit without costing any hull, can be shot down, sit there again afterwards, and are never in a run; with a mouse, a thumb on FIRE upright and sideways, and a controller |
| `fox` | The way to the ship that is won off the way: following the fox at home opens the way in, which stays, stands clear at the back of its island and shows the wood brightly from every side; the fight in the wood is won with keys, thumbs and a controller, in one to five minutes, and never from inside a rock; winning brings the Shard and the fox home; a loss can go on from the tails it has left |
| `forge` | Runes and what they pay for: what beating things brings in, that it is kept, the forge's screen with mouse, thumbs, keys and a controller, what an older save paid for coming back once, that every upgrade changes what it says it changes, that the Spark's Dart goes from one enemy to the next, that the Shadow's decoy fires and what it hides raises shades, and that each boss's ability does what it is for |
| `quills` | The six levels of the Arrow's gun: bolts that come in from the side, turn round, gather in a ring and strike together, hit harder with speed, go through, and rake; bosses stay a fight; other ships shoot as before |
| `levels` | What each level gives on every ship: a gun and a bomb that hit harder, less so on bosses, and a longer boost; the Spark's stingers have more to them with each level; a ship or a skin that is won is flown at once, wherever that is |
| `volts` | The six levels of the Spark's gun: lightning that jumps to one, two or everybody about, and a bolt that goes through plates once, twice or five times; no level lands later than the one before |
| `gloom` | The six levels of the Shadow's gun: out of sight while the Lance charges, the rip and who it reaches, staying hidden after a win, and shadows that get up, fly along, fire together and throw themselves; no level fires later than the one before |
| `haunt` | The six levels of the Shadow's bomb: shadows torn off their owners, going on to the next, the giant; the bait that is aimed at, the crossfire round it and the shadows of the ship that dart out; what can be marked, how little a boss feels, and that none goes off or lands later than the one before |
| `prowl` | The six levels of the Shadow's boost: out of sight and for how long, cuts that burst as it ends and tear on, the shadow in front, who runs along, the charge; nobody behind the ship is touched, how little a boss feels, and that nothing comes later than on the level before |
| `dynamo` | The six levels of the Spark's bomb: the chain that runs back, faster, and as a dragonfly that finds more; the charged ship's Dart, the shots it swallows and its wings; no tap breaks a shackle |
| `tracer` | The six levels of the Spark's boost: what a sharp turn sets off, the flash that stops short of a wall, and the trail that is lit when a boost ends |
| `swoop` | The six levels of its bomb: each seeker takes an enemy of its own, the spare ones stay up, hawks come back; ropes land on one spot, tie down and drag in, none later than the level before; what was marked is hit; a boss feels only a share |
| `stoop` | The six levels of its boost: through enemies and full again, rings again and again, wings that cut to both sides; one, two and three booms, each faster and wider, that throw small enemies back and break shots, with nothing able to hit the ship at Mach 5; a boss only feels a share; the tutorial and other ships fly plain |
| `ending` | The sun is gone from the first menu to the last fight, and the Titan hangs over the islands out of reach, tied to each crystal that still stands, throws things that hit only who stays where they are marked, and comes down with the last crystal; in a run every portal stands sealed and solid; when the Titan falls you fly on in the same spot and the place turns into exactly the home you come back to later, the first portal bursting open while you are there; the score and then the skin that is won fit every screen and go by themselves; pausing, leaving half way, the shard and a new run in the middle of it do no harm |
| `touch` | Real multi-finger touches on the thumb controls, upright and sideways; BOMB is aimed while held and goes on letting go; nothing stays held when the browser loses a finger's lift; the mouse works them too |
| `spin` | Turning the ship on the start menu by mouse, finger and keys; every ship and skin stays on screen all the way round, none flashes at any of a spread of angles, none is inside out, and no shape has a broken corner |
| `pad` | A make-believe Xbox controller does everything with nothing else touched: menus, flying, pausing, spelling a name. Mouse, keys and thumbs take over again |
| `story` | The film before a save's first run: nothing is written over it, what each part is about is in the picture on every screen, it is told once, holding a key, the mouse, a finger or a button leaves it and a tap does not, and the world is as it was however it is left |
| `waking` | A new game's opening under the volcano: nothing is written over it, the whole ship is in the picture on every screen, a press of anything goes on to its next part and no further, the ship lies still until the first push breaks it out, and the world's own light is back afterwards |
| `tunnel` | Every ship is taught each lesson of the lava tunnel in order, at a gentle pace, by a good and a clumsy player. Nothing moves on for one who does nothing, or only pushes ahead, and it can still be done afterwards. The crystal that shoots breaks by its own shot sent back, and by nothing else. Nobody loses the ship there, the run then starts afresh, only a save's first run goes through it, and it can be skipped by key, tap, controller and from the pause screen |
| `race` | Only first place goes on from the desert race and the ship can be lost in it, both back to the start line; the winner stands at the gate while the others come in and hit the rock, for a few seconds, and the one who overslept stops there, last; the hull, points, time and place are on a phone's screen; the raiders fly their own race whatever you do, lose a lot when shot down, and are matched to your last race; a ship that flies ahead isn't bobbed up and down, pushed or turned; one gust at the ends of the desert; giant ones that can be seen coming, and that slow the ship and the raiders for a moment; no column in the first shortcut that holds a ship, and nothing standing in a sun ring |
| `sand` | The desert race can be flown from the start to the gate with one thumb, keys and a controller, every ship fits through every opening, both shortcuts lead somewhere, and nothing of the desert is left behind afterwards |
| `storm` | The storm follows a fast, a slow and a still ship and never passes, takes whoever flies back into it but nobody who is thrown back, and waits at the gate; no hole in the ground round the start and the oasis; the course lies under open sand once the desert is free, can be flown over to the den, and is there again for the next race |
| `scorpion` | The Void Scorpion can be chased, hurt only when an attack has gone wrong, and freed; being knocked out costs little; nothing overlaps on a phone in the fight |
| `wells` | The desert once it is free: nothing hurts and nothing is written over it, the ring leads back to the race, a ship that goes low marks sand and water and scares what lives there, the freed scorpion goes its round without harm to anybody, the racer who overslept flies there only if somebody woke him, and out of the den the sun, the water, the green and the scorpion come one after another, in front of a ship that flies straight on |
| `mirror` | The piece of the mirror is in the free desert and not in the race; every ship gets into the hollow pyramid to it and out again, and neither ship nor lens goes into the stone however hard it is flown at; it is kept at once and without a word, and the fox is at home only for a save that has every piece there is so far, or that had the fox before |
| `captive` | The five wells on the way to the den: any ship breaks a crystal, the water comes and stays, and nothing but the fifth opens the cage in the den, whatever is fired or flown at it; what was in it flies clear of the rock, wins the Spark's skin for whoever flies up to it, changes nothing on the ship, and nothing is written about it |
| `worlds` | Coming home from a win, the next portal bursts open in front of you without a message; from home through Sandhenge's portal and back out of it; what beating the scorpion wins and keeps; the way out of its den into the free desert, with no screen in between; saves from when Skyhenge was the only world lose nothing; with the desert's file out of reach you come back out of the portal |
| `passage` | The tunnel behind a portal: the desert is built in it a piece at a time and comes out corner for corner the same as in one go, all of it has been drawn unseen before you arrive, the picture is nothing but light as one place becomes the other, the ship stays in sight and goes where it is pushed, upright and sideways, and pausing or leaving there is safe |
| `belly` | Inside the whale: each gate holds until its crystals are gone and is kept, the heart can be shot from all round and from far off with nothing pulling at the ship, its waves come when they should, what attacks there can be dodged, and the ship is driven out from wherever it is; the rings that mend |
| `flight` | Each ship answers the stick its own way, with thumbs and with keys; none flies itself; double tap and T face the next target; the level line |
| `nose` | The nose tips up the picture when the ship is pointed up and down when it is pointed down, from the first moment to a steady climb, in every ship and both sets of controls, with thumbs, mouse and keys, and a controller |
| `loop` | Every ship goes all the way round, backward and forward, with nothing jumping and the ship in the picture throughout; let go upside down it rolls the right way up with the crosshair where it was; upside down, straight up and straight down, a push to one side goes to that side of the picture; held in any of 16 directions, from level, steep and upside down, the view turns exactly that way and never slower; both sets of controls, with thumbs, upright and sideways, mouse and keys, and a controller |
| `plane` | The Plane controls: in every ship the lever, the turn, the dodge by swipe, aiming off to the side, and a bomb that locks on; with thumbs, upright and sideways, and with keys and a controller |
| `rings` | The speed rings that climb round the volcano to the highest island, and the lap round its foot: every ring faces along the way, each is in sight of the last with clear air between, no two rings anywhere are bunched together, and every ship gets through all of them on boost, both ways, with keys and with thumbs |
| `lava` | Flying too low over the lava burns the hull, with keys and with thumbs, upright and sideways; rock beside it and the speed rings over it stay safe |
| `water` | Every waterfall runs out of a pool with room round it, reaches the clouds and can be flown through at any height; one left hovering in it stays put; steam and smoke keep clear of the rings and do nothing to the ship |
| `clouds` | Flying through the clouds, down and up, upright, sideways and on a desk: they open round the ship so that it is never hidden, close again, the mist clears by itself, and none of it touches the hull, the speed or a ship that hovers there |
| `warren` | The tunnels under the lava are there at home only and nothing speaks of them; every ship's gun breaks every kind of wall in a few seconds and no ship gets through before; somebody flying by hand gets from either hole to the great room; a dead end pays once; the shaft lets ships out and none in; the hawk wins the Arrow's skin once and for good |
| `vents` | The volcano's vent is plugged and still until the Sky Dragon goes free; then it flies in at the door and out of the crater without touching the rock, the door blowing before the crater, and flying in at the door comes out of the crater with every ship, the stick held or let go, at no cost to the hull, with keys and with thumbs, upright and sideways. The five vents round it do the same and lift a ship to the clouds, and at home every ship can dive through the crater to the lava and come back up |
| `cover` | Under the islands and over the canyon's shelves nothing aims or fires through rock or cloud; getting behind rock calls off an aim and a shot on its way; in the open every enemy still fires |
| `freed` | The Sky Dragon flies out and opens the second half whatever it was doing when it was freed: standing, climbing, about to jump, stuck in the lava |
| `placing` | Every bomb charge, sealed shell and jar of ether stands clear of the stones, trees and rings around it, and out of the lava; and the ground runs out over the front of the crater without an edge |
| `bombs` | For every ship, that a bigger bomb hits harder, that one throw takes one stored bomb, that the button shows how many are left, and that no bomb ends a part of a boss fight by itself |
| `held` | For every ship, that a tap throws a small bomb and a hold a bigger one, that the crosshair and the button show it, and that everything marked is hit |
| `layout` | Every screen at ten iPhone sizes, with the notch and Safari's bars, and two desktop sizes |
| `offline` | Loads from a sub-folder, opens with no connection, survives a 404 from the host |
| `graphics` | The graphics setting can be chosen and is kept, Auto steps down and a chosen setting doesn't; and the same moments drawn with and without skipping what is out of sight come out the same; a point that is no number is filled in, not shown black |
| `edges` | Where the map stops: in both moods the far end of the cloud sea is the same colour as the sky behind it, and mist covers the top of the canyon walls all the way round |
| `effects` | Sets off every shot, bomb, Space move and boost and saves black-and-white pictures of them to compare by eye; the Dragon's head never whips round |
| `sounds` | Records every ship idling, cruising, boosting and letting go, and measures that no two sound alike, none is much louder than the rest, the Shadow is the quietest, picking one on the menu stays under the music, the freed Dragon's voice is low and soft, and a ship that is put back goes quiet. Play the recordings in `shots/sounds/` |
| `music` | Plays every tune into a recording: none is shrill, silent, or much louder than the rest, and no two sound alike. Every place asks for its own tune, and one that has faded is unplugged. Play the recordings in `shots/music/` |
| `pausing` | The sound fades out before a pause stops it, comes back when you go on, and stays on if you go on at once, with a finger and with keys. Boosting into the forge or the tutorial's obelisk quiets the ship and leaves the screen its own sounds |
| `play` | A pilot flies a full run in each ship, with keys, with thumbs and with Plane; restarts leave nothing in memory |

- **To see how a run on GitHub went**, use `node tools/ci.mjs`, not the raw logs, which are mostly set-up. It prints a line for each run of the commit you are on, and for a failed job
  only what failed. `--wait` stays quiet until the runs have finished.
- **On a pull request GitHub runs what its files need**, and all of them once before anything goes live: see [going-live.md](going-live.md). `tests/picks.mjs` says
  which test is about which file and how long each takes, and deals them out over machines. A new test gets a line there, and so does a new file in `src/`: nothing runs until a test is
  about it. `npm test -- changed` runs the same ones here. When one fails on GitHub, its pictures are kept with the run for five days.
- **Most tests draw the game small and rough** and draw nothing ahead of time, because drawing in software is what takes the time: a page opens in 8 seconds and not in 20. Those that
  look at the picture itself are marked `sharp`. `SHARP=1 npm test -- layout` draws any of them in full, for pictures worth looking at.
- `layout` plays the game once and turns the page to every size at each screen, so nothing may only fit because the screen was opened at that size.
- Run some of them with `npm test -- layout touch`. `npm run pilots` runs only `play`; its options are at the top of
  `tests/play.mjs`.
- **Chance is the same in every run**, so a test that fails has met something new. `SEED=5 npm test -- home` starts it from somewhere else: worth a few
  tries after changing anything that chooses its own way. Give `fingers` in `tests/lib.mjs` the milliseconds between touches for whatever has to be quick, since a busy
  machine is slow to tap.
- Known and rare: about once in 150 of its days at home, the freed Dragon still brushes an island. `plan` in `src/dragonday.ts` takes the clearest way it finds, and now and then
  none is quite clear.
- Pictures land in `shots/`. **Look at them.** Tests can't see ugly or confusing.
- `node tests/look.mjs` poses scenes all over the game and saves pictures for judging lighting and materials. It checks nothing. Run it
  on two versions and compare the pictures stacked, at no more than 1000 px wide: some viewers shrink wider ones and the
  shrunken picture looks hazy.
- `node tests/speed.mjs` prints what each part of a run asks of a phone: triangles, draws and kilobytes sent. Run it before and after
  anything that adds scenery or effects.
- `node tests/sights.mjs` photographs everything large in the desert from near by and from several sides, race and free desert alike. `SIGHTS=wreck,pyramid` takes only some of it.
- `node tests/pickups.mjs` does the same for bomb charges, shells, jars of ether, and speed rings, close up and
  through the game's own camera. `PICK_FILM=1` makes films.
- `node tests/clips.mjs` films a bomb from the throw to the last ember, from the ship and from close by; `CLIP_SIZED=5` makes it a full one. Run it on two versions
  to show a change moving.
- `node tests/curse.mjs` photographs the Sky Dragon losing its collars one by one: its face, all of it, and the view from the ship.
- `node tests/attacks.mjs` films or photographs every attack made against the player, from the ship or from beside the fight. The
  options are at the top of the file.
- `SIZES=upright npm test -- layout` checks only the screens whose name has that word in it, for a re-run after a fix.
- Put anything new on screen into `BLOCKS` in `tests/layout.mjs`. Flaws left for later go in `KNOWN` there.
- Tests reach the game through `window.game`, which exists only in test builds opened with `#debug`. There, nothing moves until
  a test calls `game.tick(1 / 60)`.
- The pilot knows where everything is and never hesitates. It proves a run can be finished, not that it is fun or fair. On
  2026-12-27, with the rebuilt canyon, the new Sky Dragon and lava that burns, it finished 10 of 10 runs in 147 to 225
  seconds. It flies the Arrow by looking where it wants to go, because the Arrow can't slide sideways.
- On Plane the pilot moves aside from the columns the Titan calls down, 0.4 seconds after their marks appear (`spare` in `tests/pilot.js`). Without that, it lost every
  fight in the Shadow, whose hull is the thinnest. Classic doesn't need it, because there it is always sliding sideways.
- Crystals drift round their own spots on a clock that never resets, so anything measured against one changes with when it
  is measured.
- `node tests/fly.mjs` films a ship flown through one fixed routine, from the game's camera or from beside or above it. How a
  hull moves can't be judged from a still picture.
- `flight` moves a ship to the longest open stretch of canyon (`open`) before any check that swings it about at full speed, or it meets a
  pillar or the volcano and the bounce reads as lost speed.
- Leaving a run lets go of the mouse a moment later. A test that quits and starts again in one step can find the new run
  paused; `fresh` in `tests/flight.mjs` shows the way round it.
- Enemies wake 2.5 seconds into a run, and one stray shot knocks a coasting ship about. `flight` keeps them asleep while it
  measures.
- Tests draw in software, so they say nothing about frame rate, heat, sound or how steering feels in the hand.
