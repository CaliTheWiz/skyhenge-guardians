# Working on Skyhenge Guardians

A 3D flying action game for the browser: strict TypeScript, Three.js, Vite. Read `README.md` for how to run it and where things
are. This file holds what the code can't tell you: the rules, how to test, and why things are the way they are.

This repo is public. Keep names, email addresses, local paths, keys and private links out of it. Give the reason for a
decision, never who asked for it or what they said, here and in code comments, commit messages and pull requests.

## Rules

- **Pushing to `main` updates the live game.** Run `npm test` and `npm run build` first.
- **Don't rename the repo again.** Shared links and home screen icons point at its address, and all break.
- **Every change must work with mouse and keyboard and on an iPhone**, upright and sideways, with nothing overlapping or off
  screen. **Everything must also work with a controller alone**, menus included.
- **Keep loading fast.** Everything is generated in code: no image, model, font or sound files from elsewhere, and
  nothing loaded from other sites.
- **Scores stay on the player's device.** No accounts, no server, no online leaderboard.
- **New ships, enemies and bosses are carved stone, gold and runes.** Generic spaceships and plain machines don't fit.
- **Every attack and ability has a look and a sound of its own.** No two ships share an effect for a gun, a bomb, a Space
  move or a boost, and no two enemies share one for an attack. A new ship, enemy or boss gets new ones: you should be able
  to tell what it is with the sound off, and again with your eyes shut. That means a different shape, motion and ending.
  A different colour alone is not a different effect: check new ones in black and white with `npm test -- effects`. The list
  of who owns what is under [Effects](#effects); add to it.
- Say plainly what wasn't tested on a real phone. The tests only imitate one.

## Testing

`npm test` builds the game and plays it in a real browser. It needs Chrome, or `npx playwright install chromium`.

| Test | What it checks |
| --- | --- |
| `smoke` | Open the menu, launch, fly, fire, bomb, pause, restart and quit with mouse and keyboard; the first message stays long enough to read and the next waits for it; a clear message if 3D is missing |
| `saves` | A run comes back after the page is closed, from every kind of place; three saves stay apart; what was there before belongs to Save 1; a new save starts with one ship and wins the rest; one is only replaced after asking; each part of the game has its own best times; damaged saves and blocked storage do no harm; with keys, a finger and a controller |
| `home` | A new save has one ship and no skins; winning opens the rest and a home; there, nothing hurts and no clock runs, every ship can be taken from its stand and break a gong, nothing stands in a portal's way, each has a view of its own behind it, shut portals turn you back and the lit one starts a run; the freed Dragon lies in the crater, gets up and crosses in front of you and has its day, lands on its back feet first, lies with no foot in the ground and stays in the picture upright; the kept run, best time and ghost are left alone; the tutorial can be played again from its obelisk and the settings, comes back there and changes nothing in the save; with keys, thumbs and a controller |
| `fox` | The way to the ship that is won off the way: following the fox at home breaks the sky, and it stays broken; the fight in the wood is won with keys, thumbs and a controller, in one to five minutes, and never from inside a rock; winning brings the Shard and the fox home; a loss can go on from the tails it has left |
| `ending` | The last words come up after a win, fit every screen, and are gone with the next run |
| `touch` | Real multi-finger touches on the thumb controls, upright and sideways; BOMB is aimed while held and goes on letting go; nothing stays held when the browser loses a finger's lift; the mouse works them too |
| `spin` | Turning the ship on the start menu by mouse, finger and keys; every ship and skin stays on screen all the way round, none flashes at any of a spread of angles, none is inside out, and no shape has a broken corner |
| `pad` | A make-believe Xbox controller does everything with nothing else touched: menus, flying, pausing, spelling a callsign. Mouse, keys and thumbs take over again |
| `tunnel` | Every ship is taught each lesson of the lava tunnel in order, at a gentle pace, by a good and a clumsy player. Nothing moves on for one who does nothing, or only pushes ahead, and it can still be done afterwards. Nobody loses the ship there, the run then starts afresh, only a save's first run goes through it, and it can be skipped by key, tap, controller and from the pause screen |
| `sand` | The desert race can be flown from the start to the gate with one thumb, keys and a controller, every ship fits through every opening, both shortcuts lead somewhere, and nothing of the desert is left behind afterwards |
| `scorpion` | The Void Scorpion can be chased, hurt only when an attack has gone wrong, and beaten; being knocked out costs little; nothing overlaps on a phone in the fight |
| `worlds` | From home through Sandhenge's portal and back out of it; what beating the scorpion wins and keeps; saves from when Skyhenge was the only world lose nothing; with the desert's file out of reach you stay at home |
| `flight` | Each ship answers the stick its own way, with thumbs and with keys; none flies itself; double tap and T face the next target; the level line |
| `nose` | The nose tips up the picture when the ship is pointed up and down when it is pointed down, from the first moment to a steady climb, in every ship and both sets of controls, with thumbs, mouse and keys, and a controller |
| `plane` | The Plane controls: in every ship the lever, the turn, the dodge by swipe, aiming off to the side, and a bomb that locks on; with thumbs, upright and sideways, and with keys and a controller |
| `rings` | The speed rings that climb round the volcano to the highest island, and the lap round its foot: every ring faces along the way, each is in sight of the last with clear air between, and every ship gets through all of them on boost, both ways, with keys and with thumbs |
| `lava` | Flying too low over the lava burns the hull, with keys and with thumbs, upright and sideways; rock beside it and the speed rings over it stay safe |
| `water` | Every waterfall runs out of a pool with room round it, reaches the clouds and can be flown through at any height; one left hovering in it stays put; steam and smoke keep clear of the rings and do nothing to the ship |
| `clouds` | Flying through the clouds, down and up, upright, sideways and on a desk: they open round the ship so that it is never hidden, close again, the mist clears by itself, and none of it touches the hull, the speed or a ship that hovers there |
| `vents` | The volcano's vent is plugged and still until the Sky Dragon goes free; then it flies in at the door and out of the crater without touching the rock, the door blowing before the crater, and flying in at the door comes out of the crater with every ship, the stick held or let go, at no cost to the hull, with keys and with thumbs, upright and sideways. The five vents round it do the same and lift a ship to the clouds, and at home every ship can dive through the crater to the lava and come back up |
| `cover` | Under the islands and over the canyon's shelves nothing aims or fires through rock or cloud; getting behind rock calls off an aim and a shot on its way; in the open every enemy still fires |
| `placing` | Every bomb charge, sealed shell and jar of ether stands clear of the stones, trees and rings around it, and out of the lava; and the ground runs out over the front of the crater without an edge |
| `bombs` | For every ship, that stored charges make a bigger bomb, that one throw takes them all, that the button shows how big it is, and that no bomb ends a part of a boss fight by itself |
| `layout` | Every screen at ten iPhone sizes, with the notch and Safari's bars, and two desktop sizes |
| `ghost` | The ghost starts switched off, follows a whole run that the pilot really flew, and never comes from a run that was lost, continued, or saved badly |
| `offline` | Loads from a sub-folder, opens with no connection, survives a 404 from the host |
| `graphics` | The graphics setting can be chosen and is kept, Auto steps down and a chosen setting doesn't; and the same moments drawn with and without skipping what is out of sight come out the same |
| `edges` | Where the map stops: in both moods the far end of the cloud sea is the same colour as the sky behind it, and mist covers the top of the canyon walls all the way round |
| `effects` | Sets off every shot, bomb, Space move and boost and saves black-and-white pictures of them to compare by eye; the Dragon's head never whips round |
| `sounds` | Records every ship idling, cruising, boosting and letting go, and measures that no two sound alike, none is much louder than the rest, the Shadow is the quietest, picking one on the menu stays under the music, the freed Dragon's voice is low and soft, and a ship that is put back goes quiet. Play the recordings in `shots/sounds/` |
| `music` | Plays every tune into a recording: none is shrill, silent, or much louder than the rest, and no two sound alike. Every place asks for its own tune, and one that has faded is unplugged. Play the recordings in `shots/music/` |
| `pausing` | The sound fades out before a pause stops it, comes back when you go on, and stays on if you go on at once, with a finger and with keys |
| `play` | A pilot flies a full run in each ship, with keys and again with thumbs; restarts leave nothing in memory |

- Run some of them with `npm test -- layout touch`. `npm run pilots` runs only `play`; its options are at the top of
  `tests/play.mjs`.
- Pictures land in `shots/`. **Look at them.** Tests can't see ugly or confusing.
- `node tests/look.mjs` poses scenes all over the game and saves pictures for judging lighting and materials. It checks nothing. Run it
  on two versions and compare the pictures stacked, at no more than 1000 px wide: some viewers shrink wider ones and the
  shrunken picture looks hazy.
- `node tests/speed.mjs` prints what each part of a run asks of a phone: triangles, draws and kilobytes sent. Run it before and after
  anything that adds scenery or effects.
- `node tests/pickups.mjs` does the same for bomb charges, shells, jars of ether, and speed rings, close up and
  through the game's own camera. `PICK_FILM=1` makes films.
- `node tests/clips.mjs` films a bomb from the throw to the last ember, from the ship and from close by; `CLIP_CHARGES=5` makes it a max bomb. Run it on two versions
  to show a change moving.
- `node tests/attacks.mjs` films or photographs every attack made against the player, from the ship or from beside the fight. The
  options are at the top of the file.
- `SIZES=upright npm test -- layout` checks only the screens whose name has that word in it, for a re-run after a fix.
- Put anything new on screen into `BLOCKS` in `tests/layout.mjs`. Flaws left for later go in `KNOWN` there.
- Tests reach the game through `window.game`, which exists only in test builds opened with `#debug`. There, nothing moves until
  a test calls `game.tick(1 / 60)`.
- The pilot knows where everything is and never hesitates. It proves a run can be finished, not that it is fun or fair. On
  2026-12-27, with the rebuilt canyon, the new Sky Dragon and lava that burns, it finished 10 of 10 runs in 147 to 225
  seconds, with at least 585 seconds left on the clock. It flies the Arrow by looking where it wants to go, because the Arrow can't slide sideways.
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

## Decisions, and why

### Story

The game had two bosses, crystals and a sealed sky, and never said why. The story now, which every line in the game should fit:

> The Void Titan imprisoned the Sky Dragon. Break the crystals to set it free.

- **Say less, and say it flat.** The first version had a villain stealing the sky and a hero taking it back. Big words over big
  pictures say the same thing twice. The pictures carry the drama; the words only name what you are looking at. If a line
  could be the tagline of a film, cut it.
- **The players are the guardians**, Skyhenge's own. The word means them and nobody else, so no boss, enemy or place is called
  one. They are the ones breaking in, and the crystals call enemies to protect themselves.
- The bosses' names tell half the story, so use them. Lines in play shorten them to the Dragon and the Titan (`NICK`).
- **No film before the first run.** There was one, up to 23 seconds of the bosses posing for the lens. Whoever opens a game wants to
  fly, and however short it is, a film is a wait. The tunnel opens the game instead (see [The way out](#the-way-out)).
- **The tutorial tells no story in words.** Its lines teach, and only that; a new player has enough to read. The place tells the
  story instead: the vault, the shaking mountain, and the Dragon in its chains where the canyon opens. Words about it start with the bosses.
- The ending is one line and adds nothing else.
- **Then told by the lines you already read in play**, so nothing stops the flying. Those lines are also how players learn
  what to do, so each one has to say what to do next, and carries the story only in the words around that. Keep them under
  about 68 letters, or they don't fit the smallest phone.
- Plain, everyday words, and no invented names.
- The crystal on the Dragon's brow is what makes it fight you. That is why you shoot at something you came to free.

### Phone controls

What works now came from trying three other schemes. Don't bring these back:

| Tried | Why it went |
| --- | --- |
| Dragging the screen to look, with auto-fire | The right thumb was busy with the camera, so it couldn't fight |
| The ship flies itself and the left stick steers its nose | There was no way to stop or control speed |
| A STOP button added to that | Dropped after a try. Letting go of the stick now stops the ship instead |

Now the left stick moves the ship: push further to go faster, let go to stop. FIRE shoots while held and aims when the same
thumb slides. BOOST aims the same way, and a quick tap does the ship's special move. Empty space on the right turns the view
without shooting, and a small faint stick waits there, in the gap above FIRE, because nothing else showed a new player that
the right thumb steers the view. It is the same stick that follows the thumb, so there is never a second one. It has no word
on it, and it stays dimmer than everything that can be pressed. The cost is that one thumb can't hold FIRE and BOOST
together. BOMB is aimed the same way, by sliding the finger that holds it. While FIRE is held, the view drifts gently onto a target; that is aim help, not auto-fire.

The thumbs are in the same places on every ship. What changes from ship to ship is how the ship answers the left stick (see
Ships below). Whatever a ship does, it must stop by itself when the stick is let go; `flight` checks every ship, picking each
from the menu with a real tap.

**Fingers are read from touch events, not pointer events.** A phone's browser sometimes never reports that a finger lifted. With
pointer events, which tell of one finger at a time, that left the left stick frozen and FIRE shooting, new touches were ignored,
and even a pause only cured it until the next tap on FIRE. Every touch event lists all the fingers on the glass, so
`bindFingers` in `src/touch.ts` checks what is held against that list each time, and whatever is missing has lifted. If the lift
itself goes unreported, the next touch anywhere puts it right. FIRE and BOOST have no memory of their own: they are held while a
finger in `held` is on them. Pointer events still work the same controls for a mouse or a pen. `touch` loses events on purpose, in every ship.

### The Plane controls

A second set of controls, an optional setting (`src/helm.ts`, numbers in `PLANE` in `src/config.ts`).
Classic is the default and what the game is built around, and none of this runs while it is on. The main menu has a row for it that names the style in use, because nobody
looks for this in the settings before they have flown; it opens a page (`pStyle`) with a line on how each one flies. The pause screen and the settings have the same switch.

- **One thumb flies and the other fights.** With Classic each thumb does half the flying, and on a phone the right one also has every button. Here the
  left stick turns the ship, up is up, and the right thumb never has to steer.
- **Sideways banks and turns together.** A stick that only rolled the ship would need a second push to turn, which is a lot to ask of a thumb.
- **Speed is a lever that stays where it is put**, and all the way down is a hover. So the ship flies on with no thumb on the glass. The rule for Classic,
  that a ship stops when the stick is let go, is not met here on purpose. Both ends of the lever catch it.
  It stands over FIRE at the right edge: the left thumb is busy steering all the time, the right one only when there is something to shoot. A finger belongs to what it came
  down on until it lifts, so pulling the lever down past FIRE doesn't shoot, and a landing just beside it (`#lever u`) takes the lever and is no dodge. Its name is on the handle, where it needs no room.
  A run starts at a hover, so that nobody is flown into a wall before they have found it.
- **Sliding FIRE, BOOST or BOMB leans the view off the way the ship flies**, a little way, and it comes back afterwards. If it turned the ship, both thumbs would be steering.
  Past the edge of that lean the ship comes round too, and in a hover it always does, which makes a hover the steady place to aim from.
- **A swipe on the empty right side dodges that way**: the ship's own Space move, thrown to that side (`trick` with `to`). It may begin on the ship itself, even
  left of the middle, while the other thumb flies. A slow slide there still looks round. The push of it (`hop`) is added on top of whatever the ship is doing, as the wind is,
  because some ships would swallow it otherwise. It comes back in 55% of the usual time (`again`): with no sliding sideways or backing up it is the only way
  out of a shot's path, and at the usual pace the test pilot lost to the Void Titan in the Shard and the Needle.
- **A held bomb locks on** to what the crosshair has rested on for a moment, and keeps it while you look elsewhere. Stored charges still make it bigger, and a quick tap still
  throws it straight. Only one thing is marked and only while the button is held, since the screen has to stay clear.
- **A nose left a hair off level comes level.** Unattended, it would sink into the lava a minute later. A climb or a dive that was meant is left alone.
- **Each ship keeps its nature in how it turns**: the Hammer is slow round and skids, the Shadow drifts wide, the Halo swings out, the Spark turns on the spot. Slides to the side and
  backing up are gone, so the Halo and the Needle keep a part of theirs inside the turn (`slide`), and the Shard snaps shut when the lever comes down.
- **The tutorial is the same one.** Only the lines for flying, looking round and bombs have other words (`plane` in `LESSONS`). The help that turns a lost player to what is
  next waits for the stick there, because with the lever up it would fly the ship on by itself.
- **The lists of controls** in the menus change with the setting: `data-plane` on a line in `index.html` holds its other words.

### Controllers

`src/pad.ts` holds nearly all of it. The sticks and triggers do what the thumbs do on a phone, through the same function
(`drive` in `src/touch.ts`), so a change to how thumbs steer or aim changes controllers too: the same speeds, the same gentle
pull onto a target while firing.

- **Everything done while aiming is on a trigger, a shoulder button or a stick click**, so the right thumb never has to leave the
  stick in a fight. A and B, up and down, are for flying about.
- **Unlike on a phone, FIRE and boost work together**, because they have a finger each. The ship's move has its own button too, so
  it happens whenever it is pressed, as with Space, and not only when a shot is close.
- **Whatever was touched last is in charge.** While that is the controller, `body` has the class `pad`, the thumb controls are off
  and the mouse isn't asked for. A key, a click, a finger or a firm move of the mouse takes it back. Words that differ are in
  spans marked `mouse`, `thumb` and `padded`.
- **Menus are not listed anywhere.** `choices` finds the buttons on the screen that is up and `go` picks the nearest one in the
  direction pushed. A new screen works by itself if it is made of real buttons. `pad` checks that each one can be reached.
- **On a menu, the first press after using something else only shows what is selected.** Otherwise waking the controller with A would
  start a run. The first screen is the exception: it asks for any button, so any button opens the menu.
- **The arrow keys and WASD walk the menus by the same two functions**, so a page that works with a controller works with keys.
- **A press is used up by whatever answered it**, so the A that launches doesn't also climb. The end screen ignores presses for most
  of a second, because a run usually ends with buttons being hammered.
- **Losing the controller pauses the run.** They run flat and go to sleep.
- **A controller alone can't switch sound on** in most browsers: only a key, click or tap counts. A run that starts silent says so for a
  few seconds. `unlock` in `src/audio.ts` tries first with an empty audio context, because sounds sent to one that is still
  waiting would all play at once when it starts.
- **There is no setting that flips up and down.** Up is up on every way of playing, so the pause screen has one less thing on it.
- Only the browser's `standard` layout is read. Other controllers number their buttons and sticks at random.
- The tests can't say how it feels in the hand, or whether a particular controller and browser agree.

### Keeping your bearings

In free flight it is easy to lose track of which way is up and where to go next, mostly on a phone. Two aids, both small on
purpose:

- **A faint level line beside the crosshair.** It sinks as you look up and climbs as you look down. It is a gauge, not a true
  horizon: a true one leaves the screen after about ten degrees. It stops short of the messages above the crosshair.
- **Two quick taps on the empty space to the right, or T, turn the view to the nearest thing that still needs breaking**.
  Again while still looking at it moves on to the next nearest. Only taps that start on empty space count, so FIRE, BOOST and
  BOMB keep theirs, and a touch that slides or lingers is aiming.
  It turns the view and nothing else: it never moves the ship or fires.
- **No distances and no arrows on the screen.** There used to be a pink pointer round the crosshair with the range in meters
  and arrows for higher and lower, and an orange arrow for a shot coming from out of view. They crowded the one part of
  a small screen that has to stay clear. What to break next is found with the double tap or T, and a shot on its way still
  has its ring round the ship and its sound. Don't add a marker, a range or a compass to solve a problem of finding things;
  make the thing itself easier to see.

### Shape of a run

- **Two halves.** The first version put everything in one run, which was too much to do before the clock ran out. Now it is four
  canyon crystals and the Sky Dragon, then six crystals on the islands and the Void Titan. A lost run can continue from
  the last crystal or boss (see [Saves](#saves)).
- **The clouds stay sealed** and the ways up stay shut until the Sky Dragon goes free (see [The volcano](#the-volcano)).
- **The clock pushes you along, it isn't meant to beat you.**
- **Few flying enemies.** The first ones were too many, too fast and impossible to aim at. At most two are out at once, they
  stop before they shoot, and shots lead their targets.
- **Rock and cloud are cover** (`spots` in `src/world.ts`). Nothing takes aim at a ship it can't see. An attack through the island
  between you can't hit, can't be answered, and looks broken from below, where only the ground overhead is being shot at. Getting
  behind something calls off an aim, and a shot in the air stops turning after the ship. The look is a fine one, since a coarse one steps
  over an island's thin rim. The Void Titan's volleys wait the same way; its beams and lances don't, so hiding doesn't stop the fight.
- **No archways in a run.** They confused people. Their bonus moved into the speed rings.
- **Rings need a clear path** in and out. Early ones were blocked by rock.
- **The canyon floor is one sea of lava**, from wall to wall. When it was a third lava the Sky Dragon came up against the shore,
  or through whatever stood near it. Dry ground is left only under the three shelves, whose caverns are built to it, on two islets
  that carry something (`ISLETS` in `src/layout.ts`), on the roosts (`ROOSTS`, see [Bosses](#bosses)) and along the foot of the walls.
  Ten slender stacks stand in it for cover, never within 60 m of each other. Don't fill it up again: the open view is the point.
- What lies more than 3 m under the lava is not drawn.
- **Lava is mostly dark crust.** With this much of it, the old bright lava washed the whole screen orange and hid the ships.
- **Three height tiers.** The first map was built for ground level and felt wrong once ships could really fly.

### The way out

A save's first run starts asleep in a vault under the volcano and comes out through lava tunnels (`src/cave.ts`). It is the
tutorial: it teaches flying, shooting and what the things in the canyon are, before anything shoots back. A player who does as they are
told is out in about a minute and a half.

- **It stands by itself as the start of the game.** The first lesson comes up as soon as the picture has faded in. The mouth opens on the
  Dragon in its chains, and the line there says only what to do next.
- **No pictures on the way.** Line drawings of the Dragon and the Titan once hung in the arches. They looked like signs beside the
  carved stone and the real bosses, and filled the screen just as a player was learning to steer.
- **One lesson, then the next** (`LESSONS`, `Step`). Each has a line that stays up until the player has done what it says, and the way
  on is shut until then, however long that takes. Nothing breaks or opens by itself: that would take the lesson out of the player's
  hands. What bars the way: the vault for flying and looking round, a crystal, a fall of rock and a great crystal for theirs, and two
  stone doors (`GATES`) for the ring and for boost. Without that a new player is through it before a thing has sunk in.
- **The boost door is gone before the ship is there.** The press itself opens it, the halves part in under half a second (`PART`), and
  until then the ship is eased to a stop well short of it (`WAIT`), so even the quickest boost has the room. A door you hit while
  doing what the line says would teach that boost is a mistake.
- **A gentle pace while there is something to learn.** `PlayerSkiff.ease` holds every ship to about 25 m/s, boost and bombs do nothing
  until their lesson and their buttons are unlit. After the last one the ship is itself again, just as the roof comes down.
- **By using it.** A ring to fly through, a crystal to shoot, a fall of rock with green jars at its foot, a shell with a bomb charge
  in it, a crystal only a bomb breaks, a vent up a chimney, and last a door for boost and a collapse to outrun with it. They are the
  same jars, shell, charge, rings and vent as in the canyon, made by the same code, so what is learnt here is true there.
- **One short line for each**, at the place it is needed, worded for thumbs, a controller or keys. Two are longer: the rings' says what
  a ring gives, and the crystal's says that you can aim while you fire, which is easy to miss on a phone. The crystal's stays
  up for five seconds even when the crystal is gone in one, or nobody could read it.
- **Nobody can fail it or get stuck.** The clock and the score start at the mouth, with a whole ship and no bombs in store. The hull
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

### Saves

`src/saves.ts` keeps them, and the part of `src/main.ts` under `saves` uses them.

- **The game saves by itself**, at every crystal, before each boss and after the Sky Dragon. Nobody has to remember to, and a phone
  that closes the game loses nothing but the flight since the last crystal. "Save and quit" is the same thing said out loud: the button
  is the old Main menu button, renamed once there is a place to come back to, and the line above it names that place.
- **You come back to a place, not to a moment.** A run picked up starts where that stage starts, with a full hull and the broken
  crystals gone. Saving every enemy and shot would be far more to keep right, and could trap a player in a moment they can't survive.
- **The clock is what it was, or a fair share for what is left to do, whichever is more** (`start` in `src/main.ts`). Without the
  second part, a run saved with seconds to go could never be finished.
- **A run goes on in the ship it was flown in.** With another ship picked, the button starts a new run and says so, and the line over
  it says which ship the saved one is in, so choosing a ship always does what it seems to. Once there is a home the button flies there
  instead, and a run starts at its portal or with the smaller button. A new run replaces the saved one only when it has a place of its own to keep.
- A continued run can win a skin and a medal, since the time flown keeps adding up, but sets no best time.
- **Three saves**, so that people who share a device don't fly over each other's runs. Each has its run, ship, skins and best time, and its own
  first time through the tunnel.
  The leaderboard, callsign, settings and the ghost belong to the device: a board is more fun with everyone on it.
- **Save 1 uses the names things were kept under before there were three** (`keyOf`), so nothing had to be moved, and what a player
  had is simply in it. Skins that old scores prove were won are counted once, for Save 1 only (`wasOne`).
- **A save can have a name** (`nameOf`, `keepName`), up to 12 letters, and goes by its number until then. Only what the game's own lettering
  can write is kept: an accent goes, its letter stays. The pencil on the ship page changes it. A new game's name waits for Start, like
  everything else about a save that may still be somebody's.
- **A save goes only after asking**, with the answer that keeps it selected: by deleting it on the Load game page, or by a new game
  replacing it once all three are in use, and then not until Start is pressed. Deleting (`dropSave`) leaves what belongs to the
  device alone. Anything new that is kept per save has to be cleared there and in `beginSave`.
- Whatever is read back is checked first (`isRun`). **If crystals are added, removed or moved, raise `MAP`**, or an old run comes back with the
  wrong ones broken.
- What a save has won is under `levels` (see [Winning ships, skins and a home](#winning-ships-skins-and-a-home)).
- New things to keep: per save through `keyOf`, for the device under a plain `skyhenge-` name.

### Winning ships, skins and a home

`src/progress.ts` keeps what a save has won, `src/home.ts` builds the home, and the part of `src/main.ts` from `goHome` on flies it.

- **A new save starts with the Arrow and nothing else.** Beating a level wins a ship, so there is always a next thing to fly for. Skyhenge, the first
  one, wins the home and the way on instead.
  Beating any level in a ship wins that ship's skin.
- **Every ship is won from the boss of its own world, and nowhere else.** `LEVELS` lists the levels that can be played and the ship each one
  wins. The ships of worlds that are still to be built stay locked in new saves, and all that is said of them is that their world is not open yet. To add a world, put
  it in the list, and its ship can be won.
- **A ship that is won stays won** (`had`), whichever world wins it later on. The list is written at every win. A save without one is from when
  Skyhenge was the only world and won every ship, so if it had beaten that, it keeps them all (`early`). The `worlds` test opens such saves.
- **Once one save on the device has every ship and every skin, a new save may start with any one ship** (`starters`, `beginSave`). It still has
  only that ship, and no skins. The ships won off the way (`aside`) don't have to be among them.
- Each level keeps the fastest full clear in the save (`time`). A continued run counts as beating a level, but sets no time.
- **Nothing a player had is taken away.** A save from before ships had to be won (`inUse`) keeps every ship and skin open for good (`all`).
  A ship won off the way was never in such a save, so it has to be won there too, or its level would have nothing to give the people who have played longest.
- **A ship or skin still to be won stays a mystery**, so that winning it is a surprise. All that is shown is its outline in one flat dark (`veil` in
  `src/entities.ts`), which can be turned, and how it is won. Its name, words, numbers, skin, drawing and color are held back, for screen readers too: the
  buttons say Locked and have a question mark. `hides` in `src/menu.ts` decides, by what the save on show has won. Dark stone was dropped because light still
  picked out every detail in it. Anything new that names or draws a ship has to ask first. The Start button of a locked ship is dimmed.
- **Skyhenge itself is the home**, not a new place: the islands you fought over, quiet, with the freed Dragon going about its day. It opens when the
  Void Titan is beaten, and the button beside the ship then says Fly home. Continue on the main menu goes there too when no run is kept.
- **Home can be reached from anywhere in a level once it is open**, with Fly home on the pause menu and on the end screen of a lost run.
  Going home keeps the run's place, just as quitting does, and the portal then goes on with that run if you are in the ship it was
  flown in. Without that, a trip to the forge would cost the run. In any other ship the portal starts a new one, and Restart always does.
- **At home there is no clock, no score, and nothing hurts**, so there is nothing to lose by trying things. A hit is still
  felt (`whole` in `src/entities.ts`), or sending shots back could not be practised. A sentinel over one of the back islands is there for that.
- It must leave the run alone: no checkpoint, best time or ghost comes from it, and a kept run is still there afterwards.
- **The ships climb in a low spiral over the grass of the western island** (`FLEET` in `src/layout.ts`, `CLIMB` in `src/home.ts`), in the order they are
  won, and a new one goes on top. They belong to the island, so they are kept close to it: high over its stones they read as something else in the sky. Its
  colonnade and the stones in the middle are left out for them, in runs too (`inTheWay`). A quarter turn between neighbours keeps each clear of the others from any
  side, and the place you hit is flatter than it is wide. One pass takes one ship (`calm`). The ship you are heading for lights up its seat.
- **Fly through a ship to take it**, without stopping. A ring under each to fly through was tried and dropped: the ship is the plainer target. They are the real hulls, lent by the skiff (`line`, `clear`), so
  they wear their skins and move. Every one has to be back before `setChassis` or a run; `reset` sees to it.
- **Each world has an island of its own at home, with a great ring in the middle of it** (`PORTALS` in `src/layout.ts`, `LEADS` in
  `src/home.ts`). They are cut like the Sun Gate, broken crown and all, and the Sun Gate itself is Skyhenge's. Each shows the world
  behind it (see [What is behind the portals](#what-is-behind-the-portals)). Worlds still to be made have no name on screen. A shut one is solid.
  They are only at home: archways in a run confused people.
- **Each portal stands higher than the one before**, on alternate sides of the sky, so the way up through the worlds can be seen from
  where you come in. The highest island has the last one, for the final boss, with a stone set in the ring for every world, lit as each is won.
  To change the order of the worlds, reorder `LEADS` and `RUNES` in `src/home.ts` and `VISTAS` in `src/vistas.ts` and leave the rings where they are.
- **Nothing stands in a portal's way, from in front or behind** (`inTheWay` in `src/world.ts`, `clear` in `src/pickups.ts`, and the `home` test).
  Obelisks that did are set up on either side of it, in runs too, since the islands are the same ones. Columns, trees and banners there are left out. Jars,
  shells and charges there are only put away at home.
- A portal opens by itself once its level is in `LEVELS` and every level before it is won. `enter` in `src/main.ts` starts the level.
- **A level marked `aside` in `LEVELS` is off the way.** It wins a ship but has no portal and is not one of the worlds the next portal waits for
  (`WAY`), so nobody has to find it to go on.
- **You come home out of the portal of the world you left** (`outOf` in `src/home.ts`, `level` in `src/main.ts`), so you know where you are. From Skyhenge you
  arrive over the southern shore, with every portal in view.
- The island furthest back belongs to the fox (`DEN` in `src/layout.ts`). See the next part.
- **Where you come in is kept clear.** The ships are over the western island, the forge is across from them in the middle of the eastern one (`FORGE` in `src/layout.ts`), and what
  there is to practise on, the gongs and the sentinel, is by the islands at the back. All of it in the first view was too much at once.
- **Home is the same place as Skyhenge, without what only a run needs** (`calm` in `src/world.ts`). Its islands, old stones, trees, flags, water, light and colors are what
  make it that place, so home and the level have the same ones, and nothing is added at one that the other does not have. What goes at home is what fills the
  open air between you and the portals: the speed rings, the turning gates and the hanging rocks. Charges, shells and jars stay only by the gongs (`idle`). What is
  put away is not solid and gives nothing, or you would run into things you can't see. A run gets all of it back, which the `home` test checks. Anything new
  that belongs to a run and hangs in the open air above the clouds should go through `calm` too. Judge a change here next to a picture of how it was.
- **The level has little in the open air as well, so that what is there means something.** The speed rings up there are one climb round the volcano (`LAPS` in
  `src/layout.ts`) and two between the crystals in the sky (`SPANS`), each leading to the next, and give more than when every pair of islands had one. Two turning gates are left. No rock hangs where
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
  count twice. The creature of every skin that is won circles its ship as a small light. Until then only its outline stands there, and you are told how it is won.
- Of a ship still to be won there is only the outline too (`idols`), with no name and no light of its own, and it can't be taken.
- **A ship won off the way isn't there at all until it is won** (`secret`): no seat, no outline and no line, so nothing among the ships says that something is missing.
- What you can do shows as one line at the top, only when you are near and facing it.
- Gongs are bronze, never pink: pink is danger. One that is struck swings and rings lower as it gets near breaking. The great one takes a bomb.
- `gong`, `boardShip` and `wakeSkin` in `src/audio.ts` have not been heard by anyone yet.

### What is behind the portals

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
- **Rings run out from the middle** through the picture, and from wherever a shut one is touched. The last portal's run inward, because it
  leads into the void, and so do its motes.
- **An open portal and a shut one differ in more than brightness**: things blow out of an open one, and rings run through it. A shut one is dusky and
  still, with a closed ring of runes turning in it.
- Each world has its own light along the stone (`band`) and its own motes (`MOVE`, `TINT`): embers, sand, snowflakes, rain, leaves, stars, splinters.
  All the motes are one draw, worked out in the shader from a few numbers each was dealt.
- The game's glow and film curve lift bright colours a long way, so a view goes in darker and richer than it should come out. Judge one in the
  game and never by itself.
- In test builds the views are painted small, or every test that goes home would wait for them. Add `?fine` to the address for the real size.
- **The hole the fox breaks is hung with the same sheet**, so that the hidden way in looks as if it belongs with the rings. Three things set it
  apart: its edge is ragged (`RAGGED`, which `src/crack.ts` hangs its rocks round), toward that edge the picture is still in pieces like a window
  that has been hit, and round it hangs broken rock in place of a carved ring. Its view is the one that does show its creature: the fight there
  is settled, and by then you have met the fox. It is painted only when the fox first bows to you (`late`), since most visits never see it.

### The fox, and its wood

`src/rift.ts` is the broken air it is caught in at home, `src/stray.ts` the run it leads you on, `src/crack.ts` the hole it makes, `src/wood.ts` the place behind it and
`src/ninetail.ts` the fight. All of it moves the one fox in `src/fox.ts`.

- **Nothing points to it from afar.** Over the island furthest back hangs a rift (`src/rift.ts`, `RIFT` in `src/layout.ts`): a ball of air in pieces. It has no
  colour and no surface, and all that shows is what it does to the view behind it, so from across home there is nothing there and it fades in as you come.
  Only close up is there a fox in it, and none outside it. A line says to fly through once you are near and facing it.
  The menu says nothing either: until a save has won the Shard, no page of it shows that ship or its skin, names it or counts it (`known` in `src/menu.ts`).
- **It is sunk in the grass**, inside the ring of stones. Up in the air over the island it was set off by ships that were only passing. Now you have to come down for it,
  and the fox stands on the ground, leaping out over the arches.
- **It looks alike from every side.** A flat sheet read as a pane hung in the sky. The pieces are two broken balls, one in the other, and each shows the view behind it
  a little aside, by how it leans to you; some have it the other way round. Rings and a slow wave go out from the middle through the same view.
- **What is behind it is the picture so far**, copied when the rift's turn comes (`look`), so it must be drawn after everything else that can be seen through.
  The picture has several samples a point and three.js has no call for this halfway, so the copy is made by hand.
- **The fox in it is the real one**, painted small from where you are just before the rift is drawn, and only when that is in the picture and near. It is kept on a
  layer of its own (`INSIDE`), which no other lens sees. About half the pieces show it as it was a moment ago.
- **Its cuts are barely lit**: a trace of split light, uneven, never brighter than the air there, and more only as the wave goes by. Even lines round every piece looked drawn on.
- **Flying into it lets the fox out**, from any side: the pieces fly on the way you were going and the fox is off along its way to the first island. No big flash
  there: it hid the rift coming apart, which is the thing to see. Left alone, the fox is caught again.
- **It can't be lost and can't be caught.** It keeps a set way ahead, so it goes as fast as whoever follows, and it waits on a rock if you fall behind. Its path is
  built once along `TRACK`, touches down where there is ground and leaps from the air where there is none.
- **It only waits on islands that are always there at home**, beside a portal where one stands, so the run shows you round them, climbs to the highest and
  drops again. `plan` in `src/stray.ts` bends its way round trees and stones and eases it onto each rim. The `fox` test looks at every step, so move an
  island, a portal or a tree and it will tell you if the fox now runs through it.
- **The hole stays** (`crack` in the save), so the run is a discovery once and not a toll each time.
- **The rock round the hole is lit and worn like any other stone.** It was flat dark triangles with a white line down each edge, which looked
  drawn on beside the rings. What gives it weight is thickness, facets that all face outward, and the same patina as the ruins.
- **The wood is one place, seen from inside a broken sky**: nine flat pieces of ground with red trees, under a moon in pieces. It is dark blue and violet so that red,
  gold and the fox's edges stand out. It takes over the map's floor, roof, walls and trees while it is on (`begin`, `end` in `src/wood.ts`),
  and is only built on the first visit.
- **An opening has to be earned.** The fox can't be hurt to speak of (`GUARD`) until one of its own moves has failed: a leap slipped past from close by, a storm waited
  out, a tail sent back, the real one found among three, or being caught up with. So the way to win is to stay close and dodge.
- **One opening gives only so much** (`ENOUGH`). Otherwise a strong bomb ends a third of the fight at once, and the fight is over before it has shown what it can do.
- **It fights with the Shard's own moves**, thrown pieces, bursting into a storm, falling apart into more than one, so that winning the ship feels like learning its tricks.
- **Three tails go out with each third of its health**, outer ones first, and each third adds a move. The number of tails is the health bar you can see on the animal.
- **Openings mend the hull a little**, because there are no rings here, and a storm that hits doesn't hit again for two seconds. Without those the light ships were
  dead in under a minute. Aim for two to three minutes with a pilot that aims badly and dodges about half the time, in every ship.
- **A loss after the first three tails can go on from there.** Such a win counts but sets no time.
- The clock counts up. There is nothing here to run out of but hull.
- It isn't killed. It sits down and bows, and from then on it runs about at home.
- A tree must not look like a ball: leaves are single triangles round a dark heart near the clearing, and coarse clumps far off, which is a third of the triangles.

### Runes and upgrades

`src/upgrades.ts` has the twenty-one upgrades, their prices and what beating things pays. `src/runes.ts` draws the runes that fly in, `src/forge.ts`
is the forge's screen, and the forge itself stands in `src/home.ts`. `game.up(id)` gives an upgrade's number as it stands.

- **Runes come from play only**: enemies, crystals, bosses and medals. Nothing here can be bought with money. Ships are won, not bought;
  runes only make the ones you have better.
- **They count the moment something is beaten, and a lost run keeps them.** What flies to the ship is for show. So somebody who can't beat
  the Titan yet still gets stronger, and the end screen has a button to the forge, since they have no home to fly to.
- **Each ship has three upgrades of its own, one for its gun, one for its bomb and one for its Space move or boost.** None is shared, and none
  is only a bigger number for damage: each adds or stretches something that can be seen (a second bolt, a second blast, a wider plate).
  A new ship needs three more, in `UPGRADES`; the game does not compile without them. Read each number through `up`, never from `CFG`.
- **A little stronger, not super strong.** The bosses are meant to stay a fight: the test pilot needs 65 to 110 seconds for the Titan in a
  finished ship, and 70 to 130 in a plain one.
  The `CFG.bombMost` limit on one blast still holds, and the Hammer's second blast has a smaller one of its own.
- One clear pays about 200 runes and a ship takes about 600, so the first step is one or two runs away and a finished ship is a few clears.
- The forge opens by flying into it, and has to be left before it will open again, or it would trap you. It hangs under the way out so
  that nobody flies into it by accident. Its three tablets light for the ship you are in.
- The ship page and the end screen each have a button to it. Any menu can open it with `openForge(ship)`, over the screen that is up;
  `closeForge` goes back there. A new game's ship page has no button, as nothing has been earned yet. It is made of real buttons, so
  a controller works it with nothing added to `src/pad.ts` but B to leave.
- The count of runes shows beside the score only as they come in. The flight screen stays clear.
- Runes and upgrades belong to the save (`runes`), and a new save starts with none.
- `npm test -- forge` measures all twenty-one, plain and finished. Their sounds have not been heard by anyone yet.

### Lava

- **Flying too low over the lava burns the hull.** Before that a ship could skim the lava for a whole run and lose
  nothing. The numbers are `lava…` in `CFG`, and the code is `lava` in `src/main.ts`.
- **A warning first, then the burn.** From 12 m over the lava its heat shows: cinders climb past the hull, the air wavers,
  a glow comes up from the bottom of the screen and a fire roars, all growing as the ship sinks. Under 5.5 m it burns:
  8 hull, a line of text the first time in a run, and the hull stays alight and then smokes for a couple of seconds.
- **Each burn throws the ship back up**, so one touch costs one burn and a player who has lost track of which way is up
  (see [Keeping your bearings](#keeping-your-bearings)) is lifted clear without doing anything. Push down again, or hold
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

### Water, steam and the heat of the canyon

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

### The desert

- Sandhenge (`src/sand.ts`) is a race over open desert that is also a dogfight, then the void's crystals, then the chase after the Void
  Scorpion and the fight in its den. `src/gorge.ts` is the course
  and all that a ship can touch, `src/strata.ts` the sand and rock and what comes loose, `src/wastes.ts` what stands there, `src/flora.ts`
  what grows there, `src/gale.ts` the storm, `src/squall.ts` the one that comes up behind in the chase, `src/sting.ts` the scorpion under it, `src/raiders.ts` what flies in it, `src/secrets.ts` what is hidden behind
  the start, `src/hoops.ts` the sun rings that give speed, `src/hold.ts` the crystals past the finish, `src/scorpion.ts` the chase and the
  fight, and `src/rubble.ts` what falls and what it spits there.
- **It is a file of its own** (`fetchDesert` in `src/main.ts`), about 85 kB to load, so that the game opens as fast as without it. It is fetched when somebody comes home, and made on
  the way through the portal. Only types may be imported from it anywhere else, or it ends up in the main file again. `vite.config.ts` names the file
  in the page, because `public/sw.js` keeps what the page names: that is how it can be played with no connection. If it can't be had, you stay at home and are told.
- **It is a level like the others**: it has a time (`clock`, from the start of the race to the end of the scorpion, knock-outs included), a place on the leaderboard, runes
  and an end screen (`raced`, `freed`, `sandHit` in `src/main.ts`), and home is out of its portal. Starting over from the scorpion counts as a continued run, which wins but sets no time.
  It keeps no place, and leaves a run waiting in Skyhenge as it is.
- An earlier room was built round drawing a river with the ship. It was dropped: what to do first could not be seen from the scene,
  and something that follows the ship all the time gets in the way of flying. Hence the lamps, the rivals beside you and one way to go.
- **What sets this race apart is that the ground can't be trusted**, because something is moving under it. So it is flat and open, it
  cracks, it falls in, and the way goes through the cavern below and up again. New things here should come out of the sand or go into it.
- **It builds up** (`state` in `src/sand.ts`). You come in over quiet desert, 870 m short of the line, where nothing attacks and there is
  sand to skim and a tornado to try (`roam`). The raiders loop over the stands, and the scorpion runs across to them under the sand
  with its tail out. It comes up only once that spot is on screen (`Sting.roam`), and its sound (`burrow`) comes from where it is and fades
  with distance: a rumble with nothing to see is only puzzling. The view hardly shakes there. A shake that lasts uses `CameraRig.hold`:
  `shake` adds up, so calling it every frame ends at full strength. Only flying through the lit ring in the empty place on the line starts the lamps. Going by outside it starts nothing:
  a wall of blowing sand stands across the course behind it (`BAR`, `barred`) and blows apart with the lamps. Racing again goes straight
  back to the line. The desert before the line has `s` below 0, so nothing on the course moved when it was added.
- **Each new thing comes alone, with nothing else going on, before it comes together with others.** In order: only racing and a tornado;
  a slam; a wall with a gap; the mesa, and the first swarm at the end of it; the wave over the scorpion's back; its tail; the ground
  falling in; what hangs in the cavern; and only in the second half burrs, falling columns and claws. The raiders slam less often at first
  (`breath`). When everything came within the first minute it was a mess to look at and nothing was learned.
- **It is an open desert, not a corridor.** Outside the mesa and the slot canyon nothing stops a ship at the sides but the wind, a long way
  out, and there is ground to fly over behind the start (`FIRST`) and past the finish (`LAST`). At both ends the wind pushes back over the
  last stretch; there is never a wall in the air. Going wide costs time by itself, because it is further. Everything south of `SOUTH` in
  `src/sand.ts` is the desert's ground, so the far end of the course has to stay on that side of it, or the ship drops into Skyhenge.
- What stands out there keeps to the sand: a mesa's foot follows the dune (`src/wastes.ts`), and nothing is strewn where something else has
  been put by hand (`kept` and `taken` in `src/gorge.ts`).
- **The ground is two shapes that have to agree.** Each line has its own floor, banks and a strip of desert past them, and one sheet lies
  under everything (`bed` in `src/gorge.ts`). On the inside of a bend the strip is cut short, so the sheet has to carry on from the crest of
  the bank at the same height (`crestward`); when it lay lower there, every bend had a cliff round it. What the ship is held over (`rise`)
  has to follow both. `npm test -- sand` looks for ledges.
- **What looks solid is solid** out there: mesas, pyramids and outcrops are `rock`s, sorted by square because there are so many, and shots and
  the camera stop at them too. An outcrop never stands in the foot of a mesa, where a ship would be caught between the two. The camera
  comes in and goes back out at a limited pace there, or it would jump at every rock it passes.
- At the far edges the wind brings the nose round as well as holding the ship, and beside the starting ring it blows harder and harder. A
  ship that is only stopped slides along the edge sideways, or shakes.
- **Behind the start, off the way, are two secrets**, and nothing points to them but what can be seen: smoke over the one, and a ray of
  sun on the other, whose mirror flashes for a second every few seconds while a ship flies toward it. An upright beam of light stood there first and read
  as a marker, not as part of the desert, so whatever draws the eye here has to be something the place itself would do. A raider
  sleeps in at his camp; wake him by coming close or shooting (`hear` is for shots that aren't bolts), and he is late for every race after that, a fifth racer who catches up and
  throws it away again. The hull of the first racer lies half in a dune, and flying through it turns the trail gold (`gild`). Both last
  until the desert is left, since nobody should have to fly back there for each race. Neither makes the race easier.
- **Past the finish the void still holds the desert**: three crystals, each with its own kind of guard, and only when all are broken does the
  scorpion come up. There is no ring back to the line: the level goes on forward from there. They come after the race and not in it, so that the race stays a
  race, and the wide ground out there is where there is room to turn and fight. Each asks for something else: the scorpions lob glass and
  can be left alone, the scarabs' shells turn shots until they open them to charge, and the cobras' storm has to come down before the last
  crystal can be hit. A roll breaks a scarab, and all three can be flown in any order.
- Near a crystal that still stands the scorpion's tail comes up now and then and strikes once (`defend` in `src/sting.ts`). It is meant to be light:
  5 to 9 seconds apart, never under a ship that is high up, and a turn is enough to be somewhere else.
- **The chase** (`chase` in `src/sand.ts`): it runs half out of the sand, about 62 m ahead of you, slows down for whoever falls behind and throws rock
  back. It carries its tail low and out to one side (`trail`), because a raised one stood right in front of the crystals on its back. Its
  crystals come up one at a time (`ripens`), the last just before the way goes underground: when all five could be shot from the start, the back was bare long before the
  den and the rest was only following. Sun rings and bomb charges stand high over its back all the way (`hunt`). If any
  are left when it reaches its den it circles under the floor there (`ring`), so nobody can miss them for good.
- **It never holds still** (`alive`, `haul`, `wade` in `src/scorpion.ts`). All shell and no give looked like a toy on a stick. What moves is what
  moves on a real one: the legs go in two sets of four, turn about; the weight shifts over the feet that are down; it goes in short bursts and stops
  dead to feel where you are; and the tail, a quarter of it by weight, is last to know about every turn. All of that hangs on springs (`give`), so an
  attack only has to push (`lunge`) and the rest follows. Under the sand it drags itself along arm over arm, and body, head and tail keep time with that.
  While the sting is stuck, `pin` holds the end of the tail, or it would swing out of the ground.
- A real sting either thrusts or goes round in a ring and comes back. The great stab is the first kind and leaves it open. The quick ones
  before it (`jab`, and `feint` for the claws) are the second: weaker, and they open nothing. They hit whoever hovers and miss whoever flies.
- **The storm behind the chase** (`src/squall.ts`) starts far back and is close by the time the den is near, its two ends reaching forward past the ship. It pushes
  a slow ship on and never hurts: it is there so that there is one way to go. In the den it packs the doorway and goes round the foot of the walls.
- **The den** (`Den` in `src/gorge.ts`) is a round hall at the end of the line. A fall of rock and the storm shut the way in as the fight begins and
  both are gone when it is won. Its floor, side and roof are plain functions, and `round` holds a ship in it.
- **The scorpion is only open when one of its own attacks has gone wrong**: a claw that missed, a sting stuck in the ground, its head against the
  side of the den. So circling it does nothing, and dodging is what wins. It comes apart in order, claws, stinger, heart, and what it does changes
  with each. All that can be hurt lights up pink, and only while it can.
- Each attack asks for something else: claws reach whoever is near, the stab goes for where a ship is headed, the spray shuts part of the
  hall for some seconds, the charge has to be left to the last moment, and the stomp's wave runs along the ground. Rock from the roof is announced by
  dust that pours down where it will land.
- On one side of the den stands a sun ring that mends the hull as well (`spring`), on the other a bomb charge. Both come back, so there is
  always a reason to cross the hall.
- This is the only place in the desert where the hull can be lost. Knocked out, a ship is back in the den after a moment and everything already done to the
  scorpion stays done; Restart goes to the start of the chase, not to the race. Test pilots need 1 to 2 minutes for the fight, and clumsy ones 2 to 3.
- **Speed comes from sun rings** (`src/hoops.ts`), not from arrows drawn in light: things in a world should look as if they had been built there. What
  counts as through (`REACH`) is wider than the stone, and the middle is clear, so that what is behind can be seen through it. They stand about
  `APART` from each other and no closer: with twice as many the race was one tunnel of rings and none of them meant anything. Each push carries on
  about as long as it takes to the next one (`CARRY`), so the pace is the same. `pick` in `src/gorge.ts` chooses which of the possible places get one.
- **The two shortcuts both start behind falling sand.** The one in the mesa leaves the canyon at a slant, so its mouth stands where the rock has closed in on
  both sides (`FALL`), and the door well inside (`DOOR`), or the hall behind it can be seen from the side. The door opens by itself once somebody is
  coming through the sand (`mouth` in `src/sand.ts`). It was a thing to shoot once, and at that speed nobody could tell.
- Bomb charges stand a little before each swarm, in the open where the raiders fly close, and one in each shortcut (`BOMBS`), a little off the quickest
  line, so that each is a choice. They look like all the others in the game, only larger, because they are met at full speed.
- The crystals are desert roses with a pink heart, crusted with sand, in the grip of the scorpion's pincers. In other worlds they should grow out
  of that place and its own boss in the same way. The blight on the sand around one fades as it breaks, so it shows what has been won back.
- The blight is drawn right after the ground and before the crystal and its guards (`STANDS` in `src/hold.ts`). A flat thing on uneven ground has to
  be nudged toward the eye, and a nudge that is big enough from afar also covers what stands on it.
- The ground over the cavern (`crust` in `src/strata.ts`) has to stay level until it is past the first bend. The sheet it runs into lies deep there, and once it hung down across
  the way as a wall. `npm test -- sand` looks for rock across it.
- `Strata.add` sets `visible` on what it is given in every frame, by distance. Anything that has to be hidden for another reason must sit in a
  group inside that.
- **It has to look the same whichever way you turn.** Under the whole desert lies one sheet of ground in squares (`desert` in `src/strata.ts`),
  with dunes that grow to 80 m away from the line (`land`, `bed` in `src/gorge.ts`), and the strips along the line only lie on top of it.
  Both ends of the line climb over a dune, and the wind turns the ship back some way before them (`FIRST`, `LAST`). The storm hides what is not drawn,
  so what `SEE` in `src/strata.ts` allows and the thickness of the haze (`PALETTE.desert.fog`) go together.
- **The storm is one number**, `GUST`, which swings all the time. The haze, sand on the ground, brush, banners, what flies past the lens and
  the sound all follow it. The haze comes over in clouds (`fog_fragment` in `src/textures.ts`), worked out from where in the world
  each pixel is, so it lies on the ground without an edge where they meet. Sheets of cloud in the scene showed exactly that edge.
- **What moves under the sand moves the sand itself**: `mounds` in `src/gorge.ts` push up the ground in its shader and in `swell`, which is what
  the ship feels. A separate lump of sand on top of the ground had an outline.
- Tornadoes are 165 m tall, drawn from their front only and faded toward their rims, or their triangles show. Most of them stand far out
  and are only looked at. The furthest are drawn first.
- **It must not go on in one way for long.** The first course was one straight canyon and wore thin. This one changes every 10 to 15
  seconds: flats, mesa, needles, cavern, great hall, shaft, plateau, slot canyon, flats. Keep the turns, and keep some height in them.
- **There is always something to use, not only to dodge**: tornadoes that whirl a ship forward, the wave over the scorpion's back,
  sand to skim for boost, the air in the shaft, teeth of the roof to shoot down on a raider. What the desert does, it does to the raiders too.
- **A roll in front of an opening goes through it** (`aim`, `roll`, `path` and `turning` in `src/gorge.ts`), in every ship, whatever its own Space move does: a hop to
  the side there looked wrong and hit the wall. It can begin about a second before the wall (`REACH`), if the ship is headed for the opening or
  nearly so, and `aim` lights the frame of the one it would take. The path is a curve that ends level in the middle of the opening, the ship
  keeps its speed, and the stick has it back as soon as it is out of the wall, so it is a move and not a scene to watch. It goes through a tall slit on its
  edge and a low one on its back. Nothing may flare up over the ship while it is in the wall, so the reward comes behind it. The camera is kept
  in the same opening (`lens`), or it would cut through the stone.
- **A course is a line with a width** (`Lane`), and there are three: the main one, a shortcut behind a door anybody can see and has to
  shoot open, and a hidden one behind a sandfall. `find` says which the ship is in. Where two meet, the shader cuts each wall along
  the other's edge (`aCut`), since taking whole triangles away left saw teeth and holes. The main floor is never cut.
- While the ship is on a shortcut nothing on the main line can touch it (`aside`), and `s` is what its place is worth over there. The
  raiders make up most of what it won, or the fight would be over for half a minute.
- Everything in a line is placed by `s` along, `a` to the right and `b` above the floor (`LINE`, `at`, `place`), and `hold` answers what the ship touches in the same three numbers. It steers nothing by itself: the ship can be
  flown backwards or stopped. Walls, columns and floors only push away, and an opening draws a ship in by a few metres, because a
  thumb can't hit a 6 m gap at 90 m/s without it.
- The sideways stick turns every ship in here, not only the Arrow, so that it can be flown with the left thumb alone. The view tips
  with the floor by itself for the same reason. The race starts with the nose level; any lower and that thumb drags along the sand.
- `k.ease` evens the ships out: a slow one is carried further by the wind, so the same race works for all six. It is also what
  allows more than 80 m/s, which nothing else in the game may do.
- **Every quick line is also a riskier one**, and the rings show it: the narrow gap is on the inside, the wide one costs height. There
  is a ring at each thing in the way, so that following them never flies a ship into stone. Pillars get one beside them.
- `fogColor.r` below 0 is the desert's sky, and from -1 to -2 how far under it the ship is (`cavern` in `src/world.ts`).
- Parts of the course are only drawn from 760 m behind to 900 m ahead, and brush and small stones from much nearer (`reach`
  in `Strata.add`). Without it the whole nine kilometres are drawn.
- The raiders press on when you are ahead and ease off when you are behind (`RAIDER.rubber`), and what they aim for is a place a
  little in FRONT of you. Level with you they were never on the screen, and there was nobody to shoot at.
- Each raider has two things it does, both seen coming: it drops burrs in your way, or leans off and slams in from the side. Rolling
  into the slam spins the raider out instead. A raider close behind keeps 20 m out to the side, out of the picture, or its
  hull fills it. Each has its own place ahead of you (`lead`), so they don't fly in a heap.
- The Shadow gets less than half the boost of the others back, because nothing can touch it while it boosts, walls included.
- Tune it with clumsy pilots as well as good ones. A perfect one hides both too easy and too hard.
- A shader that doesn't compile fails without a word: the ground was simply not there. In this version of three.js `vColor` has four
  parts, so it needs `.rgb`.
- `tests/scorpion.mjs` checks the tail, the chase, every attack, the order it comes apart in, and what is on a phone's screen in the fight.
- `tests/sand.mjs` flies the whole race with one thumb, both ways up, with W, A and D, and with a controller, and puts every ship
  through every opening. It also flies both shortcuts and tries the shut door.

### Flying through the clouds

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

### The edges of the map

- **Nothing may end in a line.** The cloud sea used to stop at a ruled edge below the horizon, seen from anywhere high up, and the canyon
  walls end in a flat top because the sealed clouds sit right on it. `src/edges.ts` hides both with cloud.
- Above: two rings of cloud banks (`banks`) stand beyond the last islands, with haze at their feet, and between them the cloud sea
  turns into sky in drifts (`MELT` in `src/config.ts`). It has to be sky before 1400 m, where the sea stops, and what it turns into has to
  be worked out as the dome works it out, not as the fog does: the fog adds the shade under the clouds, which showed as a faint line.
- Out where the sea's grid is coarse its waves are long and low. Short waves there turned into spikes and ruled strips.
- Below: heaps of cloud lie along the top of the walls (`sill`) with mist spilling from under them (`Curtain`). The heaps stay sunk in
  the cloud layer, because seen from above they are a string of beads round the map.
- The heaps along the walls are skipped from above, where the cloud layer covers them. The banks are not skipped from below: their feet
  show over the walls from right under the clouds.

### The volcano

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
  stops just over its edge (`DRAFT.low`), because the way from where you come in to the first portal runs right over it.
- **Rising air never ends in an edge** (`GL_FRAY` in `src/textures.ts`, `wisps` and `Fizz` in `src/vents.ts`). It is drawn on a tube, and a tube cut off level looks like
  one. In its last third it opens out and sways, tears into wisps that let go at different heights, and ends in sparks that wink out, as the waterfalls end in
  spray. The wisps go up to 34 m over the height where the air lets go of a ship, so you come out among them, not at a lid.
  - How bright it is and how high it reaches are two numbers (`draftU`, `draftTip`). When they were one, fainter air at home was also cut off level at two thirds.
  - Its sides thin out to nothing where it is seen edge on. Without that a thin bright line ran up both sides of it.
- **There is always a way back up from the lava at home**: the door, and any vent. Nothing down there is out to get you, and the line at the top of the screen
  names what you are next to.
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
  - It never attacks and nothing hurts it. The flare over the crater is only for show: the air there lifts a ship no higher, or it would carry you off the way to the first portal.
  - **It lands and lies like an animal** (`lie`, `nap` and `curl` in `src/dragon.ts`, `plant` in `src/keeper.ts`). Lowering the standing body sank it into the
    ground and folded its back legs across each other, so lying down is a pose of its own, a lion's: thighs along the belly and the shins folded back under
    them, elbows by the ribs, front paws laid out, neck and tail curled round, chin on the ground. At home it brakes on its wings and sets its back feet down
    first, and it is up on its feet before it springs off. In a fight it still drops, all at once.
  - **It rests only where there is room** (`LAIRS` in `src/layout.ts`): the crater, where its day begins, and one island at the back, each with the
    one way round that fits between the stones. No tree is planted there. It never comes down on the island you arrive over (its grass, `LAWN`, stays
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

### Bosses

- The first mini boss didn't suit the game's look. The Sky Dragon replaced it: a carved stone sky dragon that you free from
  its shackles rather than kill, and that comes back to help in the last fight.
- **The Sky Dragon has to look regal and captive at the same time.** The dragon is white
  marble, gold and turquoise, with runes of cool light running down it. What holds it belongs to the last boss and
  is its opposite: spiked collars and chains cut out of the void, which are near black with stars showing through,
  and carry the pink crystals you shoot. `src/dragonskin.ts` is its body, `src/dragon.ts` how the body moves,
  `src/shackles.ts` what holds it, `src/serpentfire.ts` its breath and lava, and `src/keeper.ts` decides what it does and where it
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
- **Its claws and its face carry the feeling.** Every toe has three joints on springs that don't match (`TOES`, `grip`), so a
  paw spreads wide while it winds up, clenches as it lets go, arches on rock, and kneads the air when it has nothing to do. The legs
  answer each stroke of the wings and every change of speed. The eyes have slits and lids, and find you before the head does;
  the brows, the lips and the jaw show what is coming. `tense` and `snap` in `Drive` run through all of it, from brow to claw.
- **Its material is its own, and a lean one.** Attacking, it comes close enough to fill half of an upright phone. In the patina that
  the island stone wears it was a third of the cost of drawing the picture, for moss, wear and baked light that never showed on it.
  The same goes for its fire: one wall of the cone is drawn, not both.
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
- Every attack has a wind-up you can read: a jaw dropping, a breath drawn in, the head pulled back, rings on the ground.
  The breath turns more slowly than any ship can fly across it.
- **There is always room to breathe.** After its attacks it hangs out of breath for two or three seconds (`winded`) and takes
  half as much again. Its flights (`chart`) pass near you, last 10 to 20 seconds, and carry no attack until the shackles are
  all gone: they are the time to chase it. Quicker, denser attacks made it a wall for anyone slower than the test pilot, so
  try a change here with a pilot that aims badly and doesn't dodge.
- It comes up only through `pools`: lava that is deep, open to the sky, and clear of rock stacks and speed rings.
- The test pilot frees it in 24 to 87 seconds in any ship and never loses one. One that aims badly, dodges nothing and ignores every
  warning takes from 90 to over 200, and now and then loses the Arrow. A person falls between the two.
- The Void Titan's four phases move around the whole map on purpose. A line under its health bar always says what to do next.

### The void

The Void Titan, its enemies and its crystals are one family, and its opposite is the Sky Dragon. `src/titan.ts` holds the
materials and the shapes they share.

- **Void is what they are made of.** Stone and gold are armour strapped round a dark full of stars, with nobody inside. The stars
  stay put as you fly past, so it looks like a hole into somewhere else and not a pattern on a surface. The Titan's cloak is
  void too, every crystal has some shut inside, and the ground round a crystal has worn through to it.
- **Void needs a bright edge.** Most of the last fight is a dark boss on a dark sky. The cold violet light along its rim and the
  burning hem of the cloak are what keep its outline readable, so check both before dimming either.
- **It must not look like the Shadow's bomb.** That is a small, true black ball with a bright spinning disc that bends the
  picture. This has stars, never spins, and never bends anything.
- **Pink means shoot here.** On the Titan only the heart is a big bright pink. Its eyes and mouth are cold white for that
  reason. Closed doors and folded hands mean it can't be hurt; an open chest and open hands mean it can.
- **Its hands say what comes next:** folded over the heart while it is shielded, pointing along a beam, raised to call lances,
  drawn in before a volley, limp when it is stunned.
- **Three signs tie the family together:** the mask, the crown of horns, and the broken wheel. The sentinel is an eye in the wheel,
  the flanker the mask with wings, the turret a crowned head whose jaw drops to fire, and the brute carries the mask as a shield. A
  crystal sits in the crown.
- **Only the Titan has hands.** A brute's arms end in blocks of stone, and nothing holds a crystal in a fist.
- Hit areas, health and timing are not tied to the models. The enemies are drawn a little larger than their carving so that
  they show at phone size.
- `node tests/titan.mjs` takes pictures of all of it, in every mood, into `shots/titan/`.

### Names

- The ships, their skins and both bosses were renamed on 2026-12-26, and the bosses again on 2026-12-27: the Sky Dragon was
  the Stone Serpent and then, for a day, the Sky Guardian. The Void Titan was the Sky Titan. This guide uses the new names. **Comments and
  identifiers in the code still use the old ones**, and the ids in saves are older again, so look a name up here:

  | Players read | Skin | In code comments | Id in code and saves | Skin was |
  | --- | --- | --- | --- | --- |
  | Arrow | Redtail | Kestrel | `interceptor` | Stone Falcon |
  | Hammer | Ringback | Scarab | `vanguard` | World Turtle, and Horned Beetle before that |
  | Shadow | Nightfin | Manta | `phantom` | Obsidian Ray |
  | Halo | Starscale | Orrery | `orrery` | Star Dragon, and Star Rings before that |
  | Spark | Glasswing | Dragonfly | `dragonfly` | Glasswing, with a different body until 2026-12-27 |
  | Needle | Rubythroat | Needle | `needle` | New on 2026-12-27 |
  | Shard | Ninetail, a nine-tailed fox | Shard | `shard` | New on 2026-12-28 |
  | Sky Dragon | | Gatekeeper, the serpent (a few names in the code still say so) | `keeper` | |
  | Void Titan | | Aether Warden, Warden | `warden` | |

- A name players read lives in one place: `name`, `relic` and `tip` in `CHASSIS_CONFIGS`, and `BOSS`, both in
  `src/config.ts`. `index.html`, the manifest and the README repeat the boss names in plain text. Nothing saved holds a
  name, so a rename never touches saves.
- Enemies, moves, bombs and the target scores kept their names, with one exception: the Arrow's boost was Stoop, a falcon's
  word, and is now Dive. Its handling is still `trait: 'stoop'` in the code.

### Ships

- Seven ships, each with its own handling, gun, bomb, special move and boost. Tuning is in `CHASSIS_CONFIGS` in `src/config.ts`.
- **Each ship answers the stick its own way**, so that no two feel alike to fly. The numbers are in `FLIGHT` in
  `src/config.ts`, and the code is one block in `PlayerSkiff.step`, chosen by `trait`. Keys get the same handling as thumbs.

  | Ship | How it flies |
  | --- | --- |
  | Spark | Free: the same in every direction, stops on the spot. This is how every ship flew before |
  | Needle | The stick places it instead of pushing it: it sits as far from its station as the stick is held, so a flick is a dart out and letting go is a dart home. A push that is held moves the station too, which is how it travels |
  | Shard | It falls the way the stick points: gentle at first, faster the longer that way is held, and its pieces drift apart as it speeds up. Let go and it snaps shut, stops dead and hits whatever is close |
  | Arrow | A jet: forward is thrust, sideways banks the view round and keeps the speed it has, back brakes. It never slides sideways or backs up |
  | Hammer | A heavy hovercraft: its engine winds up while the stick is held, so it creeps for half a second and then charges, along or across. Skids for about a second when you let go |
  | Shadow | A glider: the stick carves its course round without costing speed, so it slides wide through turns, and when you let go it sails on the way it was going while you look and shoot anywhere. Pull back to brake |
  | Halo | A weight on a long thread: sideways swings it across while the view stays where it is aimed. Its speed is on a spring, so nothing starts, stops or turns back sharply, and it sinks into the fast middle of a swing and rises at the ends. Swinging, or flying straight, spins its speed up |

- **A difference has to be one of kind to be felt on a phone.** The first try changed only how quickly the Hammer, Shadow and
  Halo sped up and slowed down, and the Halo circled only with a target locked. In the hand, only the Arrow
  felt different. So each ship now does something the others don't do at all: the Arrow turns instead of sliding, the Hammer
  creeps before it goes, the Shadow keeps sliding, the Halo swings like a pendulum.
- **The nose leads the view up and down, it never follows it** (`pose` in `src/entities.ts`; `lead` and `poise` in `FLIGHT`). The camera tips with the
  ship, so all you ever see is the difference between the two. The hull used to go only 85% of the way and a moment late, which on the screen was
  up to 25 degrees the wrong way: the nose sank as you climbed and rose as you dived. Now it goes past the view while that turns, and stays a
  little past it through a climb or a dive. Thrust and slopes tip the nose too, and give way to this. The moving parts of a skin
  (`rise` in `HullMotion`) must tip the same way.
- The Arrow's left stick turns the view, which sounds like the "steers its nose" scheme that was thrown out. The difference
  is that it only moves while you push, so you can always stop.
- **Steering must not cost the Arrow or the Shadow their speed.** On a phone, moving the stick left and right
  used to stop them. Measured, with the stick swung from forward to hard over: the Arrow fell from 55 m/s to 19 in half a second,
  and the Shadow from 45 to 30, then to 2 when the stick went to the other side. Three causes:
  - The Arrow took only the forward part of the stick as thrust, so a sideways stick was no engine at all. It now holds the
    speed it has while the stick is pushed any way but back, and still only gains speed from a push forward.
  - The Shadow chased the stick one direction at a time, so forward speed died while sideways speed grew, and a push from one
    side to the other counted as flying against itself and put the airbrake on. Now the way it is going swings toward the
    stick (`carve`) at the speed it has. Straight across, it comes round by the nose.
  - A thumb crossing from side to side passes the middle, often a little behind it. That used to be read as letting go, or as
    braking. Now braking needs the stick clearly back and further back than sideways, and how far the stick was pushed is
    remembered for a fifth of a second.
  Letting go is as it was. How far the stick is pushed still sets how much speed a ship may keep, so easing it slows down.
- The Hammer only eases off when the stick is eased back, and brakes hard only when it is let go or reversed. Braking hard on
  any drop made it crawl under an unsteady thumb; the pilot lost three runs in a row that way.
- **No two ships should share a number either.** Side by side, ships that shared a speed, a hull or a reach blurred together
  even once they handled differently. So the numbers are spread on purpose, with gaps big enough to feel: cruise speed 34 to 54,
  hull 55 to 220, boost speed 50 to 88, gun reach 58 to 150 m, bombs back in 6 to 16 seconds by how strong they are.
  Check a new number against every other ship before settling on it. The menu's Speed and Armor bars are set by hand to
  follow cruise speed and hull.
- The Hammer used to stop dead, like the Spark. The heaviest ship should not stop like the lightest, so it skids.
- **The Halo's sideways push used to circle**: round its target, or the point ahead, with the view turning as it went. That
  made left and right a rotation, and took the aim out of the player's hands. Now only the player turns the view. It is not the
  Shadow again: the Shadow bends its course round and keeps its speed, where the Halo gives its speed up at the end of each
  swing and gets it back in the middle.
- The camera goes down with the Halo as it sinks, all but a tenth (`dipSeen` in `FLIGHT`). With more of the sinking showing,
  the regular hull spent its swings behind the gauges at the bottom of the screen. The swing shows in how the ship slides
  across the view instead. Close to the ground it doesn't sink at all.
- The Halo's boost is slow (50) because its spin adds up to 26 on top, and at 60 a spun-up Halo out-boosted the Arrow.
  Its build-up is called spinning up, so that it is not confused with the Hammer's engine winding up.
- The Shadow's hull was tried at 50 and the pilot lost twice to the Void Titan with thumbs; at 55 it finishes.
- The Shadow fades out over about eight seconds after letting go, close to the glide it always had. It still has to stop: a
  glide that never ends is a ship that flies itself. The camera lets it slide further off the middle of the screen than the
  other ships, so the glide can be seen.
- The five creature designs are skins, not the main ships: a regular ship should look like a craft. They are
  unlocked by beating a level in that ship, and they change only the look.
- No open cockpits or pilots sticking out.
- **A ship is a craft first. Its creature is only a skin.** First decide what kind of vehicle a new ship is, as the Arrow is
  a jet and the Hammer a hovercraft, and give it a gun, bomb, Space move and boost that make sense with no animal in mind.
  The animal comes last and changes only the look: a regular ship is a real spacecraft, and ears, limbs and tentacles
  belong to the skin. A ship built the other way round, with every move borrowed from one animal, plays as a costume
  beside the others.
- The ship picker takes any number of ships in one row.
- **The Needle has to be seen to dart.** The camera stays nearer its station than the ship (`seen` in `FLIGHT`), so a flick
  crosses about a quarter of an upright phone's screen. With the camera glued to the ship, the world jumps instead. Small
  pushes are answered more than the stick's soft middle would give, because this ship is about placing it exactly.
- **The regular Needle is built like a sewing needle** (`src/needle.ts`): a gold point at the bow, and at the stern a tall
  almond-shaped eye of carved stone with a spindle of light turning in it, where another ship has engines. The eye is what
  tells it apart from behind: narrow and upright, where the Halo's ring is wide and round. The wings sweep back at every
  chord and curve up. Threads of light from the eye to the wings were tried and dropped: from behind they were wires
  stretched across the ship, and the eye says "needle" without them. It has no ring drives now: only the Arrow does.
- **The Needle's shots only go forward.** An early build had needles that turned round and flew home to the ship. Shots
  coming at the player look like danger, so they went. Now each run starts wide and closes on the crosshair. Its Sling lets
  caught shots go at whatever is in the crosshair, where the other ships send them back to whoever fired.
- **The Shard is flown by letting go** (`src/shard.ts`, `trait: 'fall'`). Every other ship's move is in the push; its blow is in the
  stop. Falling longer makes it faster, looser and harder hitting, so the choice is when to end it, and it ends beside the
  enemy instead of at a distance.
  - The build-up belongs to one way of falling. Swinging the stick across keeps a part of it (`kept`), turning right round
    starts again. A thumb crossing the middle for a moment is not letting go (`slack`), or it would snap shut in every turn.
  - Apart, a shot has to come closer to hit it (`CFG.slim`). It is never safe, only harder to hit: a ship that could not be shot
    while moving would never need its Space move.
  - The snap is weaker than a bomb and reaches a few metres. Letting go after a short nudge does nothing (`CFG.snapFrom`), so placing it
    carefully isn't an attack.
  - **The ship is simulated, not animated.** The hull is really cut up (`shatter`), and every piece is a weight on a spring of its own. Pieces
    trade places, slices of the ship jump sideways and back, and nothing repeats. It is whole only for a third of a second after it
    shuts, which is what makes shutting look hard. Anything new it does should come out of the same pieces and springs, not keyframes.
  - The colour is in the breaks: every broken face is lit round its rim in one colour of the spectrum, by where on the ship it is
    (`split`). The stone stays dark so that the light shows, and because pale stone vanishes against the sky.
  - **Everything it does is made of itself or of cuts.** The Space move is the whole ship as a storm of pieces. The bomb and the snap cut straight lines across the picture
    itself and slide the slices along them, a few lines in the grade pass (`uFlaw`), costing nothing when neither is in view. Every line it draws is white light that comes apart
    into three colours (`SPLIT`).
  - **Its shots skip the distance** (`reach` in `src/main.ts`, `src/cuts.ts`). Nothing flies: a slit opens at the nose and its twin on the target in the same
    instant, with a black blade going through. So it can't miss what it is locked on, it opens behind a brute's plate, and rock in between doesn't matter. A shield
    all round still has to be worn down, at twice the rate, or the crystals would have no first half. It locks on out to `CFG.cutRange`, not across the map, so you still fly to the fight.
  - That one property is the whole gun. Before it came two kinds of thrown piece that flew out and home again, and they were slow, busy and close to what other ships do.
  - **The bomb is the same thing at full size**: one cut from side to side, `splitSky`, which hits everything along its line for `CFG.splitFar`. There is nothing in flight
    to wait for, so placing it is a matter of rolling enemies into one line. Its slant is drawn by chance, but what it hits is tall enough to forgive that.
- **The Shard's skin is an animal that moves like one** (`src/fox.ts`). The same broken stone, but on a fox's bones: it stands, looks
  round, sits, bows, shakes itself, walks, trots, gallops and leaps. One rig serves wherever a fox is wanted. It is told what to do
  through `FoxAct`, and what a ship does is turned into that in one place, at the bottom of the file.
  - Feet are placed and the legs bent to reach them, so a stride never slides. All four gaits are one table (`GAITS`).
  - **In flight it goes from leap to leap.** The ship flies level and the fox arcs through that line, half over it and half under, lands on
    the air, which cracks under its paws (`print`), and pushes off again. There are seven ways to jump (`LEAPS`) and never the same one
    twice running, because one good jump on repeat looks like a machine by the third time. A new way is one more entry.
  - **For as long as it boosts it is broken open** (`FoxAct.burst`): every piece stands off the body and winds round the line it flies, with two
    echoes of light slid out to either side (`cast`). It is held, not played once, so letting go is what closes it.
  - **The fox fights as the Shard does.** A skin never changes an attack, here or on any other ship; it only lends the cuts the colours of its tails (`Cuts.fox`).
  - The foxes made of light in `src/foxfire.ts` (the small ones, the jaws, the flames) belong to the boss.
  - The cracks go along with the ship for a moment. Left where they were made, they would be behind the lens before they were seen.
  - **Nine tails, and nine ways to hold them** (`TAIL_POSES`), blended for each tail by itself with the middle one leading, on springs that
    feel the turns. They carry the colour, since a skin is mostly seen from behind.
  - A tall fan hides both the fox and whatever is being aimed at. So it is kept for the menu and for home (`HullMotion.shown`), in flight the
    tails are carried low, and while the gun is in use the leaps that throw them up are left out (`FIGHTS`).
- The Seam runs on through whatever it was aimed at and stops only at rock and gates, so one bomb can hit everything in a
  line. Each target answers to the stitch it is nearest, or a big one would be hit by several.
- **Every Space move has to send shots back**, not only stop them. The Void Titan's fight is built round staggering it with
  its own shots returned, and the test pilot loses it every time without that.
- The test pilot needs to know how close a new gun likes to fight (`REACH` in `tests/pilot.js`), or it loses in the canyon.
- **The Halo's skin is Starscale, a star dragon** (`src/starscale.ts`). It was Star Rings, a core hung inside turning rune
  rings, and then a dragon of some fifteen stiff plates on hinges, each bending a set amount to a steady beat. That still read
  as a machine. What makes it flow now, and would for any long creature:
  - **One skin over many bones** (`Yard.pelt`), so there are no plates to see turning.
  - **The turn is a spring running down the body**, not a delay. Each bone chases the one before and swings a little past.
    The bones remember which way they pointed in the world, so when the ship turns or rolls the tail is truly left behind.
  - **It faces where it is going.** Swinging sideways, its chest comes round to the way it slides and its head leads, so you
    see the whole length of it from the side. Sliding across while pointing ahead looked like a toy on a stick.
  - **The wave goes up and down as well as sideways**, grows toward the tail, and its beat and width drift, so no two strokes match.
  - It coils when it brakes, draws out long in a boost, and rears and curls its tail when it hangs still.
  - Mane, whiskers, fins, tail and legs are short chains of the same springs, and stream out straighter the faster it flies.
- Starscale keeps the Halo's orbits as a pearl and a moon circling its chest. The beam comes from its mouth (`mouth` on the
  hull), which moves. It has about a hundred bones and is drawn in five calls, where the old one took about sixty.
- It must fit an upright phone when it swings right across, which is what sets its length and how far its chest turns.
- **The Hammer's skin is Ringback, a world turtle.** It was the Horned Beetle. The beetle looked stiff, and weaker than the
  others, because of where the camera sits: you see your ship from behind and a little above, and
  from there the beetle was a closed dome whose wings only came out during a boost. The turtle is a stone sea turtle with
  a henge on its shell, and it always has something moving on the side you look at: the fore flippers row in long strokes
  that run out to their tips, the hind ones paddle and swing over to steer, the tail sways, and five trilithons ride round
  a crystal on its back. Charging, it pulls its head in under the shell, lays its flippers back, and the stones lean out
  as their ring spins up. It is 24 moving pieces.
- **The Arrow's skin is Redtail, a hawk of carved spikes** (`src/redtail.ts`). It used to be a hull with a canopy, a flat pair
  of wings and rings at the stern, so from behind it was a jet with feathers on, and it held nearly still. Now a wide tail edged
  in coral faces the player: it opens to hover, shuts to dive and tilts into turns. Each wing is three joints and seven loose
  fingers, and a stroke runs from the shoulder to the tips. It rows a few strokes and then sails, and always rows when it hangs
  still or climbs. The wake starts at the end of the tail: started at the body, it hid the tail. The feathers are spikes, widest
  near the root and each standing clear of the next, in ivory, coral and teal. Rounded, barred ones in brown were tried and lost
  the sharp outline that tells this ship from the others. It is some 55 meshes.
- **The Spark's skin is Glasswing, a dragonfly with stained-glass wings** (`src/glasswing.ts`). The wings used to be flat blades
  seen edge-on from behind, so they were four thin lines. They are now held with the leading edge high, which turns the glass
  to the player. The panes are cells grown round scattered points, because rows of square panes read as a brick wall. The two
  pairs beat against each other, about seven strokes a second, and each wing bends in three lengths. A film's colour is
  multiplied by its ship's glow, so `TINT` divides that out to let blue and rose through. It is some 65 meshes.
- **Judge a skin from behind first.** Pose it through the game's own camera (`LOOK_SHIP=vanguard:relic LOOK_VIEWS=chase
  node tests/look.mjs`) before polishing the side that only the menu shows. A skin that is still from there will read as
  stiff however good it looks side on.
- **The regular Hammer is built like the tool** (`src/hammer.ts`): a stone hammerhead across the bow with a striking face at
  each end, a short haft, and one low square furnace at the stern. It used to be a body between two turning ring drives,
  and from behind, where the player always sees it, that is the Arrow. So it has no ring drives: leave round engines on
  the sides to the Arrow. What moves is six trip-hammers that pound faster with speed, furnace slats that
  open, and a head that is thrust forward in a charge. Stay low at the stern, or it hides the head, which is what makes the
  ship readable. It is 12 moving pieces.
- **The regular Spark is a lightning rod that flies** (`src/spark.ts`): a slim hull cut like a gem, a crystal set in the stern,
  and four cornered vanes in an X, stone to the corner and crystal past it. Lightning jumps the gap between the tips on each
  side. It used to be a pod between four ring fans, which is a hobby drone: a plain machine with nothing of its name in it.
  The first vanes were curved and feathered and made a bird of it, which is the skin's job, so they are straight and turn one
  hard corner. The corners also keep it from being the usual fighter with four flat wings. The bolts follow the tips as the
  vanes move, and with reduced motion on they change only every second or two. Eleven pieces move: the crystal, the vanes, and three
  bolts a side that take turns.
- **From behind, every ship needs an outline no other ship has.** Wings over two rings, a crossbar and a square, a flat
  delta, a ring, an X closed by lightning, a small bird on swept wings, and a stack of broken pieces are taken. Check a new one in black and white through the
  `chase` view of `tests/look.mjs`, next to the others.
- **Show a fast wing as a wing, not as its blur.** The Rubythroat was first drawn with streaks where its wings had been and a
  dashed line at the edge of their sweep, and it read as machinery round the bird. Now both wings are solid, bend at the
  wrist, and beat eight to eleven times a second. That is near the limit: at 30 frames a second it leaves three poses to a
  beat, and with two or fewer a wing flickers or seems to stop.
- **A skin is won by beating the Void Titan in its ship.** For a while every skin was open to everyone. A save from that time keeps
  them all, and real wins were recorded all along. Any skin or ship can be looked at in the menu before it is won, so there is
  something to want, but it can't be flown.
- **A skin belongs to its ship, not to its name.** Saves record which ships have earned and are wearing a skin
  (`src/skins.ts`), so replacing a skin hands the new one to everyone who had the old one, with no change to saves.

### Effects

- **Every craft's attacks and abilities have effects of their own, and so do the enemies'.** Spreading the ships' numbers
  apart was not enough while they looked and sounded alike. Before that, every enemy fired the same orange ball
  with the same sound, all five bombs were the same ball in the same hoops, and three Space moves shared a shield or a sound.
- **Recolouring does not count.** The first attempt gave each one its own colour and little else, and in play they still
  looked the same. An effect of its own is a different shape, a different motion and a different kind of ending, as well as a
  different sound. The check is to look at it in black and white: `npm test -- effects` stages every one of them and saves
  the pictures, already grey, as `shots/effects-*.png`. If two can only be told apart in colour, they are the same effect.
- Who owns what. Sounds are functions in `src/audio.ts`.

  | Ship | Gun | Bomb in flight | Bomb's end | Space move | Boost starts with |
  | --- | --- | --- | --- | --- | --- |
  | Arrow | Long bolts, each with a tail and two strands of light wound round it, `pew` | A small pod that opens (`fan`) into eight winged darts, each drawing a ribbon of light as it corkscrews in | Each splits forward into a cone of splinters (`seeker`) | The hex shell, `roll` | Fire out the back |
  | Hammer | Tongues of fire out of the barrels and lumps of shot that leave white hot and cool to dull red, `scatter` | A craggy rock split by glowing cracks, tumbling in its own flames | Fire that rolls out and cools to smoke, lumps of lava on long arcs, dust along the ground | A ring of stone plates thrown outward, `bulwark` | A bow wave: two walls of dust and grit peeling away behind |
  | Shadow | A black line in a violet sheath that shuts at once and leaves two threads fraying apart, `lance` | A small black ball that opens into a black hole: true black, a ring of light, a spinning disc, the picture bending round it (`well`) | Falls in to a point, then two thin jets, one flat ring and slow cinders | A slit in the air at each end and a thread between, `blink` | Light falling in to where it was, `phase` |
  | Halo | A held beam with pulses running down it and two flames wound round it that close on what it burns, and fire where it lands, `sear` | A boiling ball in two slow orbits, with a corona, loops of fire and shimmering air (`sunHum`) | Draws in, turns white, then straight rays inside one flat ring, leaving embers | The path it flew lit up, flat rings, `rewind` | A great sphere and a ripple |
  | Spark | Flat barbed darts on crooked sparks, `sting`. More lightning clings to a target with each one that sticks, and the fifth throws it outward, `stingBurst` | No body: a knot of lightning | A forked bolt down from the sky with roots where it lands, then `leap` for each jump | A dashed line down the hop and a pinwheel left by each vane tip, `hop` | Four thin jets, one from each vane tip, then its trail |
  | Needle | Runs of five long needles with an eye at the tail, wingtip to wingtip, `stitch` climbing a step each | A row of tall crosses laid one by one and laced together, `stitchDown` | The lace pulls straight and the crosses snap shut in turn, `stitchSnap` | It spins between two long lines with weights on the end, `sling`, then `slung` as they let go | Four strokes of light out to where it can now dart |
  | Shard | No shot: a slit of split light on the target and a black blade through it, at any slant, the same instant it fires, `cutAir` | Nothing is thrown | One jagged cut from side to side across the sky with stars behind it, and the two halves of the picture slip along it, `split` | The ship is a storm of its own pieces for a moment, each on a tilted ring, `swirl` | Jagged holes torn in the air one after another, ahead |

  | Enemy | Attack | Shape | Moves | Sound |
  | --- | --- | --- | --- | --- |
  | Sentinel | Charged shot | A ball of light hung in three pieces of a broken wheel | The wheel turns, streaming flame, and one loose strand snakes behind | `charge`, then `plasma` |
  | Flanker | Three darts | A feather: a long point with four torn blades | Turns slowly on one straight thread | `dart` |
  | Turret | Beam | A thin line, then a bar with barbs of light turning round it | Breaks up into beads as it dies | `lockOn`, then `railgun` |
  | Brute | Three-shot spread | A block of dark stone, alight along its edges and cracks | End over end, trailing dirty smoke | `mortar` |
  | Brute | Slam | Two jagged rings with splinters standing on the first, and broken stone | Spreads level as far as it can hurt you | `slamUp`, then `slam` |
  | Sky Dragon | Volley | A crescent blade with fire torn off its back | Wheels, each tip drawing a coil behind it | `spit`; its roar is `roar()` |
  | Sky Dragon | Fire breath | One long stream that billows and winds round itself, with tongues peeling off it | Bends behind the head as it swings after you, and splashes up where it meets rock or lava | `inhale`, then `breath` |
  | Sky Dragon | Fireballs, and the rain of fire | A ball of lava in a coat of flame with a long tail | Gathers between its jaws, arcs up and falls on a wheel of runes that closes in on scorched ground. A pillar of fire and lumps of lava, then a ring of flames that stands round the pool while it burns | `hurl`, then `splat` |
  | Sky Dragon | Lunge | Its own head, jaw open, wrapped in fire | Draws back with flame licking between its teeth, then straight at you, a line of light off each wingtip | `shriek`, then `roar()` |
  | Sky Dragon | Fire swung from side to side | The same stream, let go level and cut loose at the end like a thrown rope | Its head winds up over one shoulder, then the whole neck whips across | `sweep` |
  | Sky Dragon | Leap from the lava | A hump of lava racing at you, then the dragon through a standing sheet of it | Stops, swells, bursts; then it lies heaving in a collar of black crust | `rush`, `shriek`, then `stuck` |
  | Sky Dragon | Wave | A ring of lava, dark in front and alight along a torn crest | Stands up round its belly and rolls out, sinking | `surf` |
  | Void Titan's core | Volley | A ring of thorns round a hole with stars in it, face on | Breathes, and leaves thin rings behind it | `charge(…, true)`, then `toll`; its roar is `roar(true)` |
  | Void Titan's anchors | Single shot | A crystal caltrop, four spikes | Tumbles, drawing three threads and shedding glitter | `splinter` |
  | Ninetail | A fan of pieces | A little fox of fire at a dead run, three flames for tails | Gallops, and jaws close where it lands | `kits`, `nip` |
  | Ninetail | Leap | The fox itself, every tail a flame as long again as it is | Jaws of light bigger than your ship shut as it reaches you, or on nothing | `leap`, `nip` |
  | Ninetail | Storm | Its tails close over it like a bud, burst, and then fly round it in a ring with its own pieces inside | Rolls after you | `swirl` |
  | Void Titan | Sweeping beams, falling lances | A tear in the air: void inside, both edges burning, two strands wound round it | Its hands point the beams and call the lances down. A lance breaks the ground where it lands | `beamWarn`, `beamFire` |

  | Hazard | Warning | Hit | Ends as | Sound |
  | --- | --- | --- | --- | --- |
  | Lava | Slow cinders climbing off the surface, the picture wavering in bands, a glow rising from the bottom edge | A tongue of fat flames from the lava up round the hull | The hull glows orange, burns, then smokes as it cools | `simmer` while it is near, `sizzle` when it burns |

- Where they live: enemy shots are one pool drawn as seven shapes, `SHOTS` in `src/shots.ts`, with what trails behind each and how each
  ends. The Dragon's fire is `src/serpentfire.ts`, what it does to the lava is `src/surge.ts`, and the beams are `beamMaterial` and `rayMaterial` in `src/textures.ts`. Bolt shapes are
  `BOLT_SHAPES` in `src/world.ts`. What a bomb is in flight is `shape` in `src/ordnance.ts`, and how it ends is `burst`.
  The little sun and the black hole are drawn in `src/heavens.ts`; the ribbons, fire, lava and lightning of the other three
  in `src/salvo.ts`.
- **The sun and the black hole were rebuilt first, as a test of style** for the other attacks. Only the look changed: reach,
  damage and timing are as they were. What was learned on the way:
  - **You must be able to see the fight behind an attack.** The first rebuild was nearly twice this size with wide glow, and
    the hanging sun changed 11 to 16% of a phone's screen from 52 m, its burst a third. Now the hanging sun is about 1 to 4%, the
    hole about 1%, and the bursts stay under 7%. The glow, rays and bending count as much as the ball. Close by, both are drawn smaller so
    they never fill the view (`SUN_LOOKS` and `HOLE_LOOKS` in `src/heavens.ts`).
  - **Keep big bright things just under the glow threshold.** The sun was first drawn far brighter, and the glow pass
    flooded the whole view: up close there was only white, and from 60 m no ball at all. Dimmer, it looks hotter.
  - A thing that glows needs a darker edge than its own halo, or it melts into this game's bright sky. The sun reddens toward its
    edge, and the sky dims a little round both.
  - The bending and the shimmer are a few lines in the grade pass, worked out from where the thing is on screen. They cost
    nothing when neither is in view, and are hidden when rock is in the way. With reduced motion on, the shimmer is off.
- **The other three bombs followed in the same style**, under the same rule about seeing the fight behind them. They used to end in
  glowing spheres as wide as their reach; the Hammer's changed 23% of a phone's screen from 52 m and now changes 3%.
  - **Light alone vanishes against this game's bright sky.** Ribbons and fire are laid over the picture so that they darken it a
    little as well as adding to it (`LAID` in `src/salvo.ts`). That is what makes teal and green lines readable at sunset.
  - Every line on screen is one draw and every tongue of fire is another. A new effect made of lines should go through
    `Salvo` rather than add a mesh of its own.
  - A ribbon has a least and a greatest width on screen. Without the first it breaks up far off; without the second one that
    passes the camera covers everything.
  - Lightning flares three times in a fifth of a second. With reduced motion on it strikes once and fades.
- **The guns came last**, drawn with the same ribbons and fire (`BoltPool.trails` in `src/world.ts` for what follows a bolt, `ray` and
  `beam` in `src/salvo.ts`).
  - The Shadow's ray and the Halo's beam were solid cylinders bright enough that the glow pass laid a haze over most of the
    screen on every shot. Now they are lines with a shape: you can see what you are shooting at.
  - **Judge a gun from behind the ship first.** A line fired away from the camera is seen almost end on, so an effect that is
    bold from the side can all but vanish in play, and strands wound evenly round it pile up into a smear. The Halo's
    narrow toward the target for that reason, and the Hammer's flames are thrown far enough to clear its wide head.
  - The Needle's gun has no ribbons on purpose: its needles are its look.
- **What a ship leaves in the air is the colour of its hull**: the ribbons behind it, the fire in its engines, and the light its boost
  starts with and lays down. Every ship used to draw the same cyan ribbon, gold and then pink as Flow rose, so six ships looked alike from
  behind just when they were going fastest.
  - Each hull names two colours, `trail` in `CHASSIS_CONFIGS`, one pair for the ship and one for its skin: the first runs down the
    middle and the second along the edges. Take them from the paint you see from behind. A new ship or skin doesn't build without them.
  - They are laid over the picture and not only added to it, or navy, violet and pine green all turn white against the sky.
  - The edge melts into the middle. With a hard line between them the ribbon looked like painted tape.
  - It thins out near the lens, where it would cover the fight. A boost makes it wider and more solid, and Flow makes it brighter.
  - The Hammer's boost still starts with dust and no light. The gauge that curves round the tail keeps its own colours, since they
    tell how much boost is left.
- At home: a gong swings, then goes to pieces with its bronze flying on and its stone hoop dropping (`gong`). Changing ships is two hoops of
  light closing on the hull from either end (`boardShip`).
- **What is thrown at you was rebuilt last.** The enemies' shots were plain solids, and the Dragon's fireball three flat orange lumps, beside
  player attacks that had already been redrawn. Reach, damage, timing and warnings are as they were.
  - **An attack shows where it can hurt you.** The flames round a burning pool stand on its rim, and a slam's rings stop where its blow does.
  - **In the canyon everything is orange, so dark is what shows.** A landing mark scorches the ground under its runes; gold lines
    straight on glowing lava could not be seen. Fireballs drag dark smoke for the same reason.
  - A shot is a solid with a readable outline, plus a skirt of torn flame, in one shader (`shotMaterial`). A new shape only says how
    hot each corner is and how far out in the flame it is.
  - A tail is worked out from how the shot flies, not remembered, so it costs one draw whatever is in the air.
  - The Titan's beams and lances cover what is behind them instead of only adding light. When they only added it, a lance near the
    ship turned the whole screen pink.
  - Everything the enemies burn shares one pool of flames, `fire` in `VFXPool`, which thins with the graphics setting. It fades close to
    the lens, and so do the fireballs' tails.
- **Shared on purpose.** Sparks where a shot lands say what was hit (shield, plate or hull), not what hit it. Things blowing
  up share `boom`. A shot you throw back turns pale green whoever fired it, because it is yours now.
- There are only 10 rings and 6 flashes to go round (`VFXPool` in `src/world.ts`), so an effect that is on screen all the
  time must be built from sparks, not rings.

### What the ships sound like

- **Each ship is a different instrument, not one engine at seven pitches** (`src/engines.ts`). The first six used to share one engine,
  and only the first half second of a boost was a ship's own, so with your eyes shut they were one ship. As with the look of
  an effect, a change of pitch alone doesn't count: the sounds differ in how they are made, in rhythm and in what speed does to them.

  | Ship | Flying | What speed does | Boost starts, `drive` | While it lasts | Let go, `letGo` |
  | --- | --- | --- | --- | --- | --- |
  | Arrow | A jet turbine: a low hum over rushing air | The hum climbs, a little behind the throttle | A gulp of air, then it lights | A deep, rolling roar under the hum | Two pops and the turbine running down |
  | Hammer | Millstones turning over: one low, steady rumble | It gets heavier, with a soft push inside it | A latch and three blows closing up | Stone teeth grinding over the rumble | One last blow, and steam |
  | Shadow | No engine: air blown across hollow stone, wandering out of tune | The hollow note rises and sways faster | Two tones crossing, `phase` | The air is gone, and a chord turns inside out | A breath in |
  | Halo | A singing bowl holding one chord | The note never climbs. The ring's turning goes from ear to ear, faster | A clock running down | Everything drops an octave, and the clock ticks | The bowl struck once |
  | Spark | The warm hum of a charged coil, fluttering | Pitch jumps at once, as the ship does | A soft snap, the charge climbing | The hum opens out and shivers | It fades in soft puffs, further and further apart |
  | Needle | One bowed string, nearly silent at rest | It slides up more than an octave with every dart | Two plucks and a slide | The bow shaking on two strings | A twang |
  | Shard | A low, soft breath of air that keeps dropping out, never in a beat. No note in it, and nearly silent when slow | The gaps come and go, louder with speed | One soft drop and three gusts | The same wind, nearer, with more of it missing | The wind drops and three stones find their places |

- **What tells a ship apart sits above 300 Hz.** A phone's speaker plays almost nothing lower, and the old engine was mostly
  lower. The test measures what is left after a phone's speaker, not the whole sound.
- **Nothing that never stops may have a hard edge.** The Hammer first had trip-hammers striking an anvil two to ten times a second.
  It was the easiest ship to name with your eyes shut, and it wore thin within minutes. A sound that plays for a whole run has
  to be one you can stop noticing, so hard blows are only for a boost starting or ending.
- **No held note goes high.** The Arrow's turbine used to whine up to 1700 Hz, with another note above that, for as long as a boost lasted, and
  it was shrill. It now tops out near 600 Hz, with the second note near 900, and
  the boost is told by its roar.
- **The Spark says lightning without being sharp.** It first buzzed, spat and crackled, and its gun, bomb and Dart were square
  waves and hiss above 5 kHz. On one ship at once that was harsh. Now its engine, gun, bomb and Dart are all rounded tones with their noise kept
  under about 3 kHz. Give anything new on it the same treatment.
- **The Shadow is quiet on purpose.** It is the stealth ship, so its flying, its Phase and its Blink sit some 10 dB under the other
  ships, and even the common wind is nearly gone. Don't level it with the rest. Its lance still cracks: that is the moment it gives itself away.
- **Keep the wind under the ship.** The rush of wind is the same for all of them, and in a boost it was louder than the engine, which is
  most of why the boosts sounded alike. `WIND` sets how much of it each ship lets through.
- The level is about what the old engine's was, so the score and the shots still come through.
- **Sound never stops dead.** Pausing used to cut the audio off in the middle of a wave, which clicks, and can buzz on a phone. `suspend`
  in `src/audio.ts` shuts `gate`, the last thing before the speaker, over about a twentieth of a second, and only then stops the audio. Stop it any
  other way and the click is back.
- **A ship revs once when it is picked on the menu**, so you hear what you chose, but quietly (`REV`). It used to rev as loud as in flight with a
  chime on top, in a place with nothing else but soft music, and people tap through every ship one after another. The test keeps it
  under the music.
- A drift filling up is heard in the ship's own voice. A whine shared by all of them used to play it.
- A skin changes the look only, so it sounds like its ship.
- **Not heard yet.** These were checked by measuring and by looking at pictures of the sound, not by ear.

### Music

`src/tracks.ts` has the tunes, written down as text, `src/instruments.ts` what they are played on, and `src/score.ts` plays them. `tune` in `src/main.ts` says
which one belongs where you are.

- **Every area has a tune of its own.** One used to play everywhere, with other chords for the bosses. As with the places themselves, new chords on the same instruments
  wouldn't count: each has its own pace, time, scale and lead instrument. A new world gets new ones.

  | Tune | Where | Time | Scale | What leads |
  | --- | --- | --- | --- | --- |
  | `title` | The menus | 4, slow | D major | Bell over a harp |
  | `home` | Home, and the end of every win | 3 | D major | Flute, then a viol |
  | `tunnel` | The way out of the volcano | 4, slow | B minor | Bars of stone |
  | `canyon` | Skyhenge under the clouds | 4 | D major | Horn, over the running notes of the game's first tune |
  | `dragon` | The Sky Dragon | 12, in threes | D minor | Choir over drums: a lament, because it is a prisoner |
  | `islands` | Skyhenge over the clouds | 4 | D major | Horns, the theme in full |
  | `titan` | The Void Titan | 4, drums at half pace | D minor | Horn and organ |
  | `desert` | Before the race, and the crystals after it | 4, slow | D hijaz | Lute, with a reed that answers |
  | `race` | The race | 4, fast | D hijaz | Lute over hand drums |
  | `scorpion` | The chase and the den | 7 | D hijaz | Low strings, and a rattle |
  | `wood` | The fox's wood | 5, slow | E, five notes and a few more | Plucked strings and silence |
  | `fox` | The Ninetail | 4, fast | The same | The wood's tune at a run, and a flute |

- **One theme holds Skyhenge together** (`THEME`): A D E F#. It is slow on the menu, in the canyon only its first notes, whole over the islands, in the minor for the Titan and a waltz
  at home. The void's other places and the wood don't have it.
- **It follows how you fly.** `heat` comes from speed and Flow, and a part comes in at its `at`. The boss fights, the race and the crystals have a least (`tune`), so the drums never drop out there.
- **Skyhenge's tunes stay in D**, because the speed rings, Flow and the fanfare chime in D.
- **Notes are recordings the game makes itself**: a string is a burst of noise going round a loop, a choir is a smear round each overtone turned into sound at once. Playing one back
  costs next to nothing, so a phone can have a dozen instruments. They are made one in each frame while the tune before goes on, and dropped when a tune no longer needs them.
- **Drums are heard on a phone by their slap and upper notes.** Its speaker can't play the lowest at all; mixed by headphones, all drums vanish there.
- **Loudness is weighed for a phone's speaker**, tune against tune and part against part: the lead on top, chords 6 to 8 dB under it. The menus, home and the wood are the quietest.
  Nothing plays high notes for long.
- `music` in the list of tests leaves a recording of each. They were checked by measuring, not by ear.

### Stored charges

- **A throw puts every stored charge into one bomb**, up to five for a max bomb. Each charge used to buy one more bomb of the same
  size, which meant holding a key down; now there is a reason to save up. With none stored the bomb is the old one, free on
  its cooldown. With any stored there is no wait. What a charge adds is `bombWider` and `bombHarder` in `src/config.ts`: at five,
  1.6 times the size and reach and 3.5 times the force. Five single bombs used to add up to more, but had to be aimed five times.
- **A bomb goes when its button is let go, not when it is pressed**, on every kind of controls, so there is time to line it up. This matters
  most on a phone, where the thumb has to leave the aiming stick to reach BOMB; sliding on BOMB now turns the view as FIRE does. A
  quick tap still throws at once. While it is held and there is a bomb to throw, the dot in the crosshair opens into a ring. Whether one
  is ready counts at the moment of letting go, so it can be held while the next one comes back. A pause, or the phone taking the finger
  away for something of its own, forgets it: nothing may go off that nobody let go of. All of them go through `holdBomb` and `letBombGo`.
- **Each bomb grows in its own way**, not only in size, so that no two become the same big blast:

  | Bomb | Each charge adds |
  | --- | --- |
  | Swarm | Four more seekers, in rings that open wider. When a target is gone they go after the next one |
  | Siege | A bigger boulder, and one more eruption in a ring round the crater |
  | Vortex | A bright stream winding into the hole, longer pulling, and one more ring let go along taller jets |
  | Sun | A planet circling it, which goes out as a small star |
  | Storm | One more bolt from the sky round the first, and two more jumps |
  | Seam | Two more stitches, and crosses that open out like a horn |

- **Boss fights must keep their parts.** One blast takes at most `bombMost` from the Void Titan's core, so even while it is stunned
  a max bomb falls short of a whole round. On the Sky Dragon only the nearest shackle feels the charges: a blast that wide
  would reach all four, and each is a chapter of the fight. `bombs` checks both.
- **The bomb button is the gauge.** Its five bars climb like steps, it grows and fills with the ship's colour, and at five it says MAX.
  Nothing was added to the middle of the screen, which is kept clear. The computer's gauge does the same without growing.
- A big bomb still has to leave the fight visible. The first crosses of a max Seam stood across the whole view, and a max Swarm
  that ran out of targets burst all at once beside the ship and turned the screen teal. So the horn starts narrow, and a
  seeker that burns out only falls apart.

### Pickups, rings and wind

- Bomb charges, sealed shells and jars of ether are in `src/pickups.ts`. **They have to belong to the ruins and still stand
  out from them.** They used to be plain glowing shapes (a flat blue ball in a hoop, a green cylinder in a cage), which
  looked unfinished beside carved ships and stonework. Now each is stone and gold round a light, and its light falls on the
  stone.

  | Thing | Shape | What it tells you by moving |
  | --- | --- | --- |
  | Bomb charge | A tall crystal between six gold claws, five rune stones circling it | The claws open as you come near. Taken, the crystal flies into the ship and the stones scatter; they come home and their runes light one by one as a new crystal grows, so you can see how soon it is back |
  | Sealed shell | A dome of 28 fitted plates | Loses plates with every hit, so you can see how much is left |
  | Jar of ether (`Barrel` in the code) | A jar with two handles, green ether bubbling in its belly | Lit, it boils and swells. It goes up as a crown of eight tongues that fall where the blast reaches |
  | Speed ring | Stone blocks banded in gold, runes on both faces | Turns gold as you pass through |

- **None of them may hide the fight.** A jar going up close by used to turn the whole screen yellow-green, because it was one big
  ball of light, and jars stand in clusters that go off together. Now its light is in thin streams under the glow threshold. For
  the same reason a charge no longer throws a bubble round the ship when it is collected, its scattering stones shrink as they
  fly, because the camera is right behind the ship, and a speed ring's flare fades close to the lens.
- A charge has to be found from across the map. Its halo never gets smaller than a set size on screen, and it is partly laid over
  the picture instead of only added: added light turns white against this game's bright sky, and a white spark there is lost.
- **Nothing you collect may stand inside a stone.** Columns and standing stones are dealt out at random and keep clear of shells and
  jars but not of charges, and rock pillars, speed rings and the lava looked at none of them. A charge ended up inside a column that way. Teaching
  the ruins to keep clear would deal every island again, so the spots in `src/layout.ts` are picked by hand and `npm test -- placing`
  measures them against the finished scenery. Run it after moving a pickup or changing what stands on the map.
- The rising air was once a tube with bright edges and read as glass. Seen edge on, air must thin out. From far away only
  the near side's ribbons are drawn, because both sides together cross into a lattice.

### Lighting and materials

- Big games make lighting and textures sit together by treating every surface the same way, so every lit thing goes through
  one shader (`src/patina.ts`): islands, canyon, ruins, ships, enemies and both bosses.
- What it adds, all from `src/bake.ts` and `src/patina.ts`: shade baked into creases and under whatever stands on the ground,
  one shared stone, gold and rune material, worn edges with grime in the hollows, and light that travels (warm bounce off
  sunlit ground, rune glow on the stone around it, lava light on the canyon rock).
- It is worked out once while the game loads, not every frame, because phones can't afford it live. That is why the sun doesn't
  move. Each island gets one small flat map (shade, ground height, bounce, rune glow), all packed into a single texture; the
  canyon floor is one more map whose glow is the lava. A ship's own creases are baked the first time it is flown, so loading
  pays for one ship.
- The picture after the 3D is drawn: sun shafts (`src/post.ts`), glow, then one grade pass in `src/main.ts` (speed blur, the
  blur of a turning camera, sharpening, colour and a film curve), then Khronos Neutral tone mapping. Neutral replaced the
  filmic curve because that one washed colours out near white; lava was made yellower to keep it looking hot.
- **Lighter on phones, on purpose:** sun shafts use fewer samples in a smaller buffer, turn blur is shorter with fewer samples, and
  edges are smoothed with 2 samples, not 4 (see [Speed and the graphics setting](#speed-and-the-graphics-setting)).
- **Left out, on purpose:** screen-space reflections, a temporal anti-aliasing pass, and blur for each moving object. All
  three need a depth or motion buffer drawn beside the picture, which could not be checked on a real iPhone and costs most
  there. Reflections come from the game's own sky instead, and edges from multisampling plus sharpening.
- Enemies and the Void Titan wear dark stone with gold showing where edges have rubbed through. How much gold
  is one number (`under`) in `src/patina.ts`: `REGAL` for them, `OBSIDIAN` for other dark stone. `REGAL` also has `gild`, which
  keeps gold gold under the violet sky of the last fight, where it otherwise turns red, and stops big flat faces from
  flashing like mirrors.
- What it costs is in the pull request that added it. None of it has been measured on a real phone.
- **Light runs smoothly over a shape, and only its steep edges are cut** (`src/smooth.ts`). Every model used to be lit one triangle at
  a time, so hulls, rocks, trees and clouds showed the flat plates they are made of.
  - `soften` averages the ways triangles face where they meet at less than 52 degrees (`CRISP`). That number lies between a
    seven-sided column, which is meant to be round, and a six-sided one, which is a crystal or a basalt prism. Raise it for one
    part with `sharp` in `add`, or `crisp` on the batch: trees and masks have higher ones. Worn edges use the same limit.
  - Each triangle also has a slightly different brightness, by chance. That is evened out over the same corners, or the plates
    would still show.
  - `roundOut` then rounds the outline: it splits edges that belong to a curve and moves the middle out. Flat plates cost
    nothing. Switch it on with `round` on a batch. **Never for the ground**, which ships and shots meet where it was first built.
    The runes on ruins would sink into a rounded wall, so ruins only have their light smoothed.
  - The Titan's armour plates are drawn from outlines, and `curved` in `src/titan.ts` rounds the gentle corners of those.
  - **What is cut like a gem stays cut**: the pink crystals, the basalt columns, claws, spikes and blades.
  - The clouds move in their shader, so they work out which way they face there as well.
  - A mirrored copy in a batch drawn on both sides shows its fronts as backs. `patina.ts` turns its light round again; without that,
    one wing of the flanker was lit from the wrong side.
  - It costs 7 to 12% more triangles and no more draws. Rounder balls for the billows took that to 24%, so they kept
    their outline.
- A change to the look has to be obvious in before and after pictures taken from the same spot at phone size. Recolouring
  alone is not enough, and nor are changes too subtle to see on a phone.

### Speed and the graphics setting

- **Skip what can't be seen before making anything look worse.** The whole world used to be sent to the graphics chip for every
  picture, some 840,000 triangles, most of them behind the player or on the far side of the clouds. `src/sight.ts` now decides
  what the lens can see, and between a third and four fifths of the triangles are skipped with no change to the picture.
  - Things are skipped in pieces: scenery is cut into blocks (`quarry`), grass, banners and billows into patches, the cloud sea into
    tiles, and props are checked one by one (`PropBatch.sync`). Smaller pieces skip more but cost more draws, which
    phones are slow at too. Don't cut finer without checking both in `tests/speed.mjs`.
  - **The clouds hide a lot.** While they are shut nothing above shows from below, and once open only what lines up with an
    opening does (`clear`).
  - Something out of the picture may still throw a shadow into it, so shadows are checked on their own.
  - Err toward drawing. `graphics` draws the same moments with nothing skipped and fails if a point differs.
  - A prop whose shader moves its corners is always drawn. If yours only colours, `userData.holds` on its material lets it be skipped.
- **Costly things that others hide are drawn last**: the cloud sea and then the sky, so only what shows of them is worked out.
- **Glow and sun shafts are added in the last pass** (`Finish` in `src/post.ts`), not blended back over the picture one at a time.
- Blasts and muzzle flashes are lights that are dark most of the time. Surfaces skip a light that doesn't reach them.
- **Four settings: Auto, Low, Medium and High** (`GRAPHICS` in `src/config.ts`), on the pause screen and at the top of the settings.
  Auto is what a new player gets. On a phone it starts at Medium and steps down to Low if the game runs slowly for three
  seconds at a time. It never steps up to High by itself, because a browser can't tell how much a phone has to spare.
  **A setting the player picked is never changed for them.**
- Low halves the points drawn and thins grass, sparks and smoke. It never removes anything you fight, steer by or are warned by.
- Speed on a real phone has to be judged on one: heat and battery saving slow it down, and no test here can show that.

### Screens, gauges and lettering

- **One set of colours, and one tint per ship.** Every screen is dusk glass with pale stone lines and a little gold (`--ink`,
  `--line`, `--gold` in `src/style.css`). Each ship has a `hue` in `src/config.ts` that `pick()` puts in `--tint`, and it
  colours only what is about that ship: its button, stats, skin and START on the menu, and the thumb controls, gauges and
  crosshair corners in flight. The clock, score, goal, messages, pause and end screens stay neutral. If everything changed
  colour the game would look like six different games.
- **Pink means danger or a target, on every ship** (`--foe`): crystals left, the boss's bar, the crosshair when it is on
  something, a hull about to go. No ship may have a tint near it.
- **A skin keeps its ship's tint**, because its shots keep the ship's colour too. What it leaves in the air is its own (see [Effects](#effects)).
- **The thumb buttons are their own gauges.** On a phone BOOST's outline is the boost, and the bomb button's is the next bomb. A bar
  for each along the bottom sat right where the thumbs and the ship are.
  - The hull is not on a thumb control. It used to be the ring round the left stick, but a ring round a stick reads as part of the
    stick, and the thumb covers it. So it is a bar with its name beside it, at the top left by the clock. Low turns bar and name pink.
  - What a hit took off the hull stays white for a moment and then drains, on every screen, so the eye learns what the bar is.
  - The left stick waits in its corner when no thumb is on it, as faint as the right one, and still starts wherever the thumb lands.
  - A computer has no thumb controls, so there the four gauges sit in one line along the bottom, over a little dusk.
  - Gauges read `--v`, from 0 to 1, along `#fin` or `#disc` in `index.html`. Both start at the top and run clockwise.
- **Messages are the one thing in flight that asks to be read** (`hud.toast`, `hud.hold`). In a fight the eye is on the crosshair, so
  they are larger than anything near them, and a thin gold line runs out from the middle as each comes up. The movement is what gets noticed.
  There is no box round them: that would hide the sky people fly into.
  - What stands between two stars in a message is the thing to do, and is shown in gold: `'*Break the crystals* in the canyon'`. Mark
    one short piece, or none in a line that only tells. If all of it is gold, none of it stands out.
  - The time a message stays comes from its length, so don't give one a time of its own without a reason. A ship's first tip waits
    until the message before it is gone (`tipT`).
  - A phone on its side has room for two lines between the hull and the crosshair, about 70 letters. Upright takes three.
- **Buttons are see-through and slanted**, one round corner and one sharp, like a fin. The slant is on a shape behind the words, so
  it reaches a few pixels past the button's box. Leave that much room at the safe area.
- **The lettering is the game's own**: `Glide` leans and is for names, numbers and buttons; `Glide Text` stands up and is for
  reading. `python3 tools/lettering.py` draws both and writes `src/lettering.css`, 11 KB in all. They hold
  capitals, small letters, digits and ` !"#%'()+,-./:;?×–’→−`, nothing else. Draw any other sign in that script before using it, or
  the browser fills it in from another typeface. All digits are the same width, so the clock doesn't shake.
- **The pause button is the one solid shape at the top of the flight screen**: a pale fin with three dark lines, the sign for a menu and the one
  on a controller's Menu button. Two thin bars with nothing behind them were lost beside the clock and against the sky. It is no
  bigger than its touch area, so it takes no more of the view, and it doesn't take the ship's tint.
- **The crystals left are shown as small shards, right over the words that say how many** (`#gems` in `#task`). They are drawn like the
  crystals in the world, tall and faceted, so nobody has to learn what they stand for. A broken one leaves its outline, from the left.
  The bars by a boss's name are its shackles and stay bars. Upright there is no room beside the hull, so clock, shards and words are one column.
- **What a controller has selected gets a thick gold outline** round the button's own shape. Nothing else on screen is outlined in
  gold, so the eye finds it from a sofa.
- The button that switches thumb controls on by hand shows only on a machine with both a touchscreen and a mouse. A phone turns them on by
  itself.

### Menus

`src/menu.ts` is the whole start menu, `index.html` holds its pages, and `data-page` on `#title` says which one is up.

- **One page, one job.** Everything used to share one screen: ships, skins, scores, controls and saves. Nothing said what
  belonged to what, least of all which save Continue meant. Now a page asks one thing, its button says what it does, and what is about a
  ship is beside the ship.
- **The way through is tap to start, main menu, ship, fly.** The first screen has only the name and one line. A browser lets no sound
  start before a first tap, so that tap is worth having, and the picture gets a moment by itself.
- **Continue comes first, but only when there is a run to go on with**, and names the save and the ship. Someone coming back to play
  is one press away.
- **New game takes the first empty save**, so nobody has to think about saves before their first run. The ship and the controls are on
  the same page: that is the last quiet moment before they are needed.
- **The leaderboard is always up on the main menu.** It has a list for all of Skyhenge, one for each half of it and one for Sandhenge (`LEGS` in `src/config.ts`),
  by time, because a time says the same thing in all of them and points don't. A run that ends in the second half still
  counts for the first. A desktop shows them all at once and a phone has a tab for each. Rows from before halves were timed show only
  under Skyhenge, and lost runs from then not at all.
- **The collection shows what the save in use has won**, counts it, and says how to win the rest without showing what it is. It has a page of its own because what
  there is to play for belongs on the main menu, not among switches. Looking at another ship there changes nothing.
- **The settings hold the switches**, and the controls and all the times to read.
- **The times to beat are Gold, Silver and Bronze** (`TARGETS` in `src/config.ts`), each with a coin where a run has its rank. They used to
  be made-up pilots, who looked like real ones. Gold and Silver are what the medals of the same names ask for, so change
  them together (`MEDALS`). Runs are ranked among themselves only. The main menu shows the three with the fastest run and the one just
  set, and a large screen some more; the settings show every one.
- **Back is always one step**, by the button, Escape or B, and comes back to the button that led there.
- **Music and effects have a volume each** (`setVolume` in `src/audio.ts`), in the settings and on the pause screen. The pause screen is
  silent, so setting one there lets the sound through for a moment, and moving either plays a bit of what it changes. A new sound goes to
  `master` and `wet`, never straight to `out`, or no slider reaches it.
- **There is no Quit.** A page may close only a window it opened itself, so the button could do nothing but say goodbye.
- **Every page leaves an empty box, `.view`, for the ship.** `stageTitle` measures it and puts the ship there, so moving things about in
  the style sheet needs no numbers changed. `layout` checks that enough of it is left.
- **The ship on the start menu can be turned** (`src/turntable.ts`): drag anywhere on the scene, or hold Q or E. Down and up
  tip it to show its back and its belly. The ship turns, not the camera, so the scene behind it stays as it was composed and the
  camera never swings into a pillar.
  - The next ship picked is shown from the same side, so two backs or two skins can be compared.
  - Only a drag that begins on the scene turns it, never one on a button or a panel, which may be scrolling.
  - Once it has been turned the camera steps back as far as that hull needs (`room`), because long hulls ran off an upright
    phone when they were side on. Until then the menu looks as it always did.
  - The line of text that says it can be turned goes for good after the first proper turn. It is the only thing this adds to
    the screen, because on a phone the menu is meant to show the scene.
- **Behind the start menu is home** (`berth` in `src/main.ts`, `BERTH` in `src/layout.ts`). The menu shows the place the game is about, as it
  is now, so it needs no picture of its own to be kept up to date.
  - The ship hangs just where you come home to, with the volcano behind it, so Continue goes on from the very same view. It hangs askew,
    because straight on from behind the wings hide the hull.
  - It is as calm as home: no speed rings, hanging rocks, crystals or pickups. The great plume stands at its full height here, though home keeps it low, because nobody
    has to see past it to a portal.
  - A save that has won its home sees its own portals, open or shut (`Home.show`). One that has not sees none, so the menu gives away nothing of what is to come,
    and no views are painted while a new player waits. The ships of the tower stay away: the menu is showing those hulls itself.
  - The Dragon that save set free goes about its day behind the menu, and goes on with it when you fly home from there.
  - The view sways slowly to both sides of the volcano, and less on a narrow screen, where it would leave the picture.
- The pause and end screens both have a Main menu button. It ends the run without asking.
- The mouse cursor never shows as a "+" in flight. If the browser won't lock the mouse, holding it near an edge keeps turning.

### The ghost

A see-through ship that flies a past win again, to race against (`src/ghost.ts`).

- **It starts switched off**, and its switch is in the settings, not on the pause or end screen, because those
  are crowded on a phone. Someone who never looks for it never meets it. It adds nothing else to the screen in flight.
- **It is only ever a flight that was flown on this device, from the canyon to the end, and won.** A run picked up from a
  checkpoint has no beginning, so it doesn't count, and a route that is cut short, damaged or has a hole in it is thrown away,
  never patched. No route ships with the game. The line under the switch says which win it is, by time and ship.
- **It is the fastest win, not the latest**, so a slow run never replaces a good one.
- **Runs are recorded even while it is off**, so that switching it on has something to show.
- **Its time can differ from the best time.** For a while the game kept best times without routes. Such a player has a best time and
  no ghost, and their next win becomes one even if it is slower than their best. Don't make one up from the best time.
- It runs on the run's own clock (`elapsed`), so whatever comes before the clock starts is not part of it.
- It fades when it is close to the ship or to the lens, so it never hides what you are aiming at. It is moon white, because
  pink is danger and the decoy a blink leaves is cyan. It is laid over the picture, not added to it: as added light, a ship 20 m
  ahead flared into a white ball.
- It wears the regular hull of the ship that won, whatever skin was on.
- **Raise `MAP` in `src/ghost.ts` when the map changes** enough that an old route would go through rock. Old ghosts are then dropped.

## Traps

- **Old names in saves.** The game was first called Aether Drift, then Skyhenge Warriors until 2026-12-27, when the
  repo and the address changed too. The old address is gone for good and has no forwarding page. Browsers keep saves for the whole of
  the host, so they carried over; an iPhone home screen icon has its own and starts afresh. `src/carry.ts` moves old saves over, and must be imported
  before anything reads one. Ship ids (`interceptor`, `vanguard`, `phantom`) are older names still. Scores and
  unlocked skins store the ids, so don't rename them (see [Names](#names)). Saved keys start with `skyhenge-`.
- **Best times once lived inside a recorded flight.** The game used to fly a see-through copy of your best run beside you and
  kept the best time in the same save, `skyhenge-ghost-4`. The ghost has a save of its own now (see [The ghost](#the-ghost)). `BestRun` in `src/leaderboard.ts` moves the time
  to `skyhenge-best` and only then deletes the old save, so leave that step in: someone may not have opened the game since.
- **The icon opens `index.html`, not the bare folder.** After the rename, GitHub kept serving an old 404 at the folder address
  and broke home screen icons. `public/sw.js` also falls back to its saved copy when the host answers with an error.
- **Shaders can be built twice.** `prepare()` compiles them for the off-screen target the game draws into. Compiling for the
  screen as well nearly doubled the work (140 instead of 78). The `play` test prints the count.
- **A shader left for the first draw makes everything wait.** The browser builds shaders side by side while the loading bar runs, but one that nothing asked for by
  then is built alone, with the page standing still. `others()` in `src/main.ts` asks for the ones no material in the scene brings along: shadows, the sun shafts and
  the glow. A new pass should be added to it.
- **To make loading quicker, look at what is worked out twice.** The volcano had made it a tenth slower. What won that back: noise that keeps the
  random numbers on its whole points (`noise2`), surfaces painted a whole tile at a time (`octaves` in `src/textures.ts`), and paths that ask for the ground only where something is
  near. Such a change must leave every shape as it was: compare the vertices of the whole scene before and after, since one number off moves things.
  Sending off the shaders while the ships were still being made was tried and gained nothing.
- **The loading screen can hide things.** It once covered error messages and swallowed taps while it faded. `#fail` must sit on
  top of it, and it must let taps through.
- **iPhone height is smaller than it looks.** Sideways in Safari leaves about 330 px, and the notch takes 59 px off each side.
  Use `--t --r --b --l` near screen edges.
- **The map depends on the order random numbers are drawn.** `WorldBuilder` places everything from one seeded generator, so one
  extra or missing draw while building scenery moves every island after it. The patina path keeps drawing the numbers it no
  longer uses for exactly this reason.
- **Patina shaders are shared by key.** `patinaMaterial` compiles one program per key (`still`, `fade`, `mesh`, `prop`,
  `crystal`), not per material. A new key is a new program on every phone.
- **A broken shader says nothing.** The build drops every `console` call, three.js's own included, so a shader that doesn't compile
  just leaves its thing out of the picture. One clash of names made every billow vanish, and nothing reported it. Compare
  pictures from before and after a change to a shader. three.js already uses short names such as `im` in its own.
- **A patina material expects vertex colours.** Pass `vertexColors: false` for a mesh that has none, or it draws black.
- **One bad pixel can black out a phone.** The glow pass spreads every pixel over the whole screen. Turned to a rare angle, a
  ship's canopy caught the sun so squarely that the light came out tens of thousands of times too bright, then as no number
  at all. A computer drew a flash with a dark dot in it; an iPhone's graphics may pass such a pixel on, which turns the whole
  picture black. So the sun's reflection is capped on every lit material (`GLINT` in `src/patina.ts`), and the passes
  that spread light read the picture through `sane` (`src/post.ts`). A new pass that blurs or gathers light needs it too.
  - **Values run past their ends along a facet's rim.** Edges are smoothed by drawing partly outside the triangle, so a value
    that is 0 to 1 at the corners can arrive far outside that range when the facet is nearly edge on. Clamp it before raising
    it to a power: the engine flames flashed for want of it.
- **One bad corner in a shape can black out the menu.** The last ring of the star dragon's tail sat a hair past the tip, where
  its thickness was a power of a number below zero, which is no number at all. The skin drew almost as it should, but the menu
  measures a ship before it lets it turn, so the camera was sent nowhere and only the buttons were left. Keep what goes
  into a power at zero or above. `spin` checks every corner of every shape, and a comparison with "not a number" is always
  false, so write tests to pass on a good value, not to fail on a bad one.
- **A spark with no speed was not drawn.** Sparks are stretched along the way they move, and one standing still had no
  direction, so it vanished. That hid the flankers' wing threads from the day they were written. Fixed in `VFXPool.update`.
- **A rhythm is counted up, never the clock times a rate that changes.** The ray skin's wing beat was `time * (rate that
  follows speed)`, so every change of speed threw the wings to a new place in their stroke, worse the longer the game had
  been open. It showed as a flutter once the Shadow began to glide. Add `dt * rate` to a counter each frame instead.
- **An angle worked out per corner breaks where it wraps.** `atan` jumps from one end of its range to the other inside one
  strip of a cylinder, and the whole pattern gets squeezed into that strip as a hard vertical line. Pass the direction
  along and take the angle in the fragment shader, as `draftMaterial` does.
- **Drawing is batched.** Repeated objects go through `PropBatch` in `src/world.ts`, and shots, sparks and pickups are pooled.
  Create objects once and reuse them, or phones stutter.
- **GitHub Pages ignores `public/_headers`.** It only does something on hosts such as Netlify or Cloudflare Pages.
- **`minify: 'esbuild'`** in `vite.config.ts` is an option Vite has marked as deprecated, so a major Vite update may need it
  changed.
