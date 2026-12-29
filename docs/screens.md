# Screens and menus

## Screens, gauges and lettering

- **One set of colours, and one tint per ship.** Every screen is dusk glass with pale stone lines and a little gold (`--ink`,
  `--line`, `--gold` in `src/style.css`). Each ship has a `hue` in `src/config.ts` that `pick()` puts in `--tint`, and it
  colours only what is about that ship: its button, stats, skin and START on the menu, and the thumb controls, gauges and
  crosshair corners in flight. The clock, score, goal, messages, pause and end screens stay neutral. If everything changed
  colour the game would look like six different games.
- **Pink means danger or a target, on every ship** (`--foe`): crystals left, the boss's bar, the crosshair when it is on
  something, a hull about to go. No ship may have a tint near it.
- **A skin keeps its ship's tint**, because its shots keep the ship's colour too. What it leaves in the air is its own (see [Effects](effects.md#effects)).
- **The thumb buttons are their own gauges.** On a phone BOOST's outline is the boost, and the bomb button's is the next bomb. A bar
  for each along the bottom sat right where the thumbs and the ship are.
  - The hull is not on a thumb control. It used to be the ring round the left stick, but a ring round a stick reads as part of the
    stick, and the thumb covers it. So it is a bar with its name beside it, at the top left by the clock. Low turns bar and name pink.
  - What a hit took off the hull stays white for a moment and then drains, on every screen, so the eye learns what the bar is.
  - The left stick waits in its corner when no thumb is on it, as faint as the right one, and still starts wherever the thumb lands.
  - A computer has no thumb controls, so there the four gauges sit in one line along the bottom, over a little dusk.
  - Gauges read `--v`, from 0 to 1, along `#fin` or `#disc` in `index.html`. Both start at the top and run clockwise.
- **Messages are few, and the one thing in flight that asks to be read** (`hud.toast`, `hud.hold`; what may be one is in [Story](story.md)). In a fight the eye is on the crosshair, so
  they are larger than anything near them, and a thin gold line runs out from the middle as each comes up. The movement is what gets noticed.
  There is no box round them: that would hide the sky people fly into.
  - What stands between two stars in a message is the thing to do, and is shown in gold: `'*Break the crystals* in the canyon'`. Mark
    one short piece, or none in a line that only tells. If all of it is gold, none of it stands out.
  - The time a message stays comes from its length, so don't give one a time of its own without a reason. With Plane controls
    three come one after another, each once the one before it is gone (`tipT`).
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

## Menus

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
  - The ship hangs in the middle of all seven portals (`src/wheel.ts`), so the menu says at a glance how far the game has got: each is in irons until it is won, and blazing
    from then on. On their islands they are too far apart for one picture, and an upright phone would see two, so while the menu is up they leave them and hang in the
    sky in an oval, as large as the part of the page left free lets it be. They glide to their new places when another page comes up. The one that is won last is at the
    top, and the others follow clockwise in the order they are won.
  - They are the very rings of home, without the feet they stand on, so whatever changes how a portal looks there changes it here too. Only the Sun Gate can't come, being a part of the volcano: a
    ring like the others stands in for it. Whatever leaves the menu puts them back (`apart` in `src/home.ts`).
  - The ship is drawn smaller on the first two pages, where it is only a part of the picture, than where it is being chosen. It hangs askew, because straight on from behind the wings hide the hull.
  - **The menu goes by the save that has come furthest** (`furthest` in `src/progress.ts`), not by the one in use, so starting another save never shuts the portals behind it.
  - It is as calm as home: no speed rings, hanging rocks, crystals or pickups. The great plume stands at its full height here, though home keeps it low, because nobody
    has to see past it to a portal.
  - Until a save has won its home they are all sealed (`Home.show`), as they are in the run, so nothing is said of what is behind them, and no views are painted while a new player waits. The ships of the tower stay away: the menu is showing those hulls itself.
  - The Dragon that save set free goes about its day behind the menu, and goes on with it when you fly home from there.
  - The view sways slowly to both sides, and less on a narrow screen. The portals go most of the way along with it, so they never slide behind a page.
- **What a won run comes to stands in `#won`**, where messages go, and never with one: whichever comes last takes the place. See [From the run to home](home.md#from-the-run-to-home).
- The pause and end screens both have a Main menu button. It ends the run without asking.
- The mouse cursor never shows as a "+" in flight. If the browser won't lock the mouse, holding it near an edge keeps turning.

## The ghost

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
