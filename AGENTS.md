# Working on Skyhenge Warriors

A 3D flying action game for the browser: strict TypeScript, Three.js, Vite. Read `README.md` for how to run it and where things
are. This file holds what the code can't tell you: the rules, how to test, and why things are the way they are.

This repo is public. Keep names, email addresses, local paths, keys and private links out of it.

## Rules

- **Pushing to `main` updates the live game.** Run `npm test` and `npm run build` first.
- **Don't rename the repo.** Shared links and home screen icons point at its address.
- **Every change must work with mouse and keyboard and on an iPhone**, upright and sideways, with nothing overlapping or off
  screen.
- **Keep loading fast.** Everything is generated in code: no image, model or sound files, and nothing loaded from other sites.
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
| `smoke` | Launch, fly, fire, bomb, pause, restart and quit with mouse and keyboard; a clear message if 3D is missing |
| `touch` | Real multi-finger touches on the thumb controls, upright and sideways |
| `flight` | Each ship answers the stick its own way, with thumbs and with keys; none flies itself; double tap and T face the next target; the level line |
| `layout` | Every screen at ten iPhone sizes, with the notch and Safari's bars, and two desktop sizes |
| `offline` | Loads from a sub-folder, opens with no connection, survives a 404 from the host |
| `effects` | Sets off every shot, bomb, Space move and boost and saves black-and-white pictures of them to compare by eye |
| `play` | A pilot flies a full run in each ship, with keys and again with thumbs; restarts leave nothing in memory |

- Run some of them with `npm test -- layout touch`. `npm run pilots` runs only `play`; its options are at the top of
  `tests/play.mjs`.
- Pictures land in `shots/`. **Look at them.** Tests can't see ugly or confusing.
- `node tests/look.mjs` poses scenes all over the game and saves pictures for judging lighting and materials. It checks nothing. Run it
  on two versions and compare the pictures stacked, at no more than 1000 px wide: some viewers shrink wider ones and the
  shrunken picture looks hazy.
- Put anything new on screen into `BLOCKS` in `tests/layout.mjs`. Flaws left for later go in `KNOWN` there.
- Tests reach the game through `window.game`, which exists only in test builds opened with `#debug`. There, nothing moves until
  a test calls `game.tick(1 / 60)`.
- The pilot knows where everything is and never hesitates. It proves a run can be finished, not that it is fun or fair. On
  2026-12-26, with each ship flying its own way and its numbers spread apart, it finished 10 of 10 runs in 133 to 200
  seconds, with over 490 seconds left on the clock. It flies the Arrow by looking where it wants to go, because the Arrow can't slide sideways.
- `flight` lifts a ship 40 m before any check that swings it about at full speed, or it meets a pillar and the bounce reads as lost speed.
- Leaving a run lets go of the mouse a moment later. A test that quits and starts again in one step can find the new run
  paused; `fresh` in `tests/flight.mjs` shows the way round it.
- Enemies wake 2.5 seconds into a run, and one stray shot knocks a coasting ship about. `flight` keeps them asleep while it
  measures.
- Tests draw in software, so they say nothing about frame rate, heat, sound or how steering feels in the hand.

## Decisions, and why

### Phone controls

What works now came from trying three other schemes. Don't bring these back:

| Tried | Why it went |
| --- | --- |
| Dragging the screen to look, with auto-fire | The right thumb was busy with the camera, so it couldn't fight |
| The ship flies itself and the left stick steers its nose | There was no way to stop or control speed |
| A STOP button added to that | The owner didn't like it |

Now the left stick moves the ship: push further to go faster, let go to stop. FIRE shoots while held and aims when the same thumb
slides. BOOST aims the same way, and a quick tap does the ship's special move. Empty space on the right turns the view without
shooting. The cost is that one thumb can't hold FIRE and BOOST together. While FIRE is held, the view drifts gently onto a
target; that is aim help, not auto-fire.

The thumbs are in the same places on every ship. What changes from ship to ship is how the ship answers the left stick (see
Ships below). Whatever a ship does, it must stop by itself when the stick is let go; `flight` checks every ship, picking each
from the menu with a real tap.

### Keeping your bearings

The owner enjoys the controls but loses track of which way is up and where to go next, mostly on the phone. Two aids, both
small on purpose:

- **A faint level line beside the crosshair.** It sinks as you look up and climbs as you look down. It is a gauge, not a true
  horizon: a true one leaves the screen after about ten degrees. It stops short of the messages above the crosshair and the
  range below it.
- **Two quick taps on the empty space to the right, or T, turn the view to the nearest thing that still needs breaking**, the
  same thing the pink pointer round the crosshair leans toward. Again while still looking at it moves on to the next nearest.
  Only taps that start on empty space count, so FIRE, BOOST and BOMB keep theirs, and a touch that slides or lingers is aiming.
  It turns the view and nothing else: it never moves the ship or fires.

### Shape of a run

- **Two halves.** The first version put everything in one run, and the owner ran out of time with too much to do. Now it is four
  canyon crystals and the Stone Serpent, then six crystals on the islands and the Sky Titan. A lost run can continue from
  either boss or from the islands.
- **The clouds stay sealed** and the wind columns stay off until the Stone Serpent goes free.
- **The clock pushes you along, it isn't meant to beat you.**
- **Few flying enemies.** The owner found the first ones too many, too fast and impossible to aim at. At most two are out at
  once, they stop before they shoot, and shots lead their targets.
- **No archways.** They confused people. Their bonus moved into the speed rings.
- **Rings need a clear path** in and out. Early ones were blocked by rock.
- **Three height tiers.** The first map was built for ground level and felt wrong once ships could really fly.

### Bosses

- The first mini boss didn't suit the game's look. The Stone Serpent replaced it: a carved stone sky serpent that you free from
  its shackles rather than kill, and that comes back to help in the last fight.
- The Sky Titan's four phases move around the whole map on purpose. A line under its health bar always says what to do next.

### Names

- The owner renamed the ships, their skins and both bosses on 2026-12-26. This guide uses the new names. **Comments and
  identifiers in the code still use the old ones**, and the ids in saves are older again, so look a name up here:

  | Players read | Skin | In code comments | Id in code and saves | Skin was |
  | --- | --- | --- | --- | --- |
  | Arrow | Redtail | Kestrel | `interceptor` | Stone Falcon |
  | Hammer | Ringback | Scarab | `vanguard` | World Turtle, and Horned Beetle before that |
  | Shadow | Nightfin | Manta | `phantom` | Obsidian Ray |
  | Halo | Starscale | Orrery | `orrery` | Star Dragon, and Star Rings before that |
  | Spark | Glasswing | Dragonfly | `dragonfly` | Glasswing |
  | Tide | Inkfin | Tide | `tide` | |
  | Stone Serpent | | Gatekeeper | `keeper` | |
  | Sky Titan | | Aether Warden, Warden | `warden` | |

- A name players read lives in one place: `name`, `relic` and `tip` in `CHASSIS_CONFIGS`, and `BOSS`, both in
  `src/config.ts`. `index.html`, the manifest and the README repeat the boss names in plain text. Nothing saved holds a
  name, so a rename never touches saves.
- Enemies, moves, bombs and the target scores kept their names, with one exception: the Arrow's boost was Stoop, a falcon's
  word, and is now Dive. Its handling is still `trait: 'stoop'` in the code.

### Ships

- Six ships, each with its own handling, gun, bomb, special move and boost. Tuning is in `CHASSIS_CONFIGS` in `src/config.ts`.
  The sixth, the Tide, was added on 2026-12-26 and rebuilt as a pressure ship the same day; a bat and a hummingbird are drawn up in `src/drafts.ts` and not built yet.
- **Each ship answers the stick its own way**, because the owner wanted the ships to feel more unlike each other. The numbers
  are in `FLIGHT` in `src/config.ts`, and the code is one block in `PlayerSkiff.step`, chosen by `trait`. Keys get the same
  handling as thumbs.

  | Ship | How it flies |
  | --- | --- |
  | Spark | Free: the same in every direction, stops on the spot. This is how every ship flew before |
  | Arrow | A jet: forward is thrust, sideways banks the view round and keeps the speed it has, back brakes. It never slides sideways or backs up |
  | Hammer | A heavy hovercraft: its engine winds up while the stick is held, so it creeps for half a second and then charges, along or across. Skids for about a second when you let go |
  | Shadow | A glider: the stick carves its course round without costing speed, so it slides wide through turns, and when you let go it sails on the way it was going while you look and shoot anywhere. Pull back to brake |
  | Halo | Sideways always circles: round whatever is in its sights at a steady range, or round the point 42 m ahead when nothing is. Flying straight spins its speed up |
  | Tide | In beats: its engine thumps about every 0.7 s. Each stroke throws it the way the stick points, faster than it cruises, and then it coasts, slowing and barely steering, until the next. Let go and the beats stop |

- **A difference has to be one of kind to be felt on a phone.** The first try changed only how quickly the Hammer, Shadow and
  Halo sped up and slowed down, and the Halo circled only with a target locked. The owner flew it and said only the
  Arrow felt different. So each ship now does something the others don't do at all: the Arrow turns instead of sliding, the
  Hammer creeps before it goes, the Shadow keeps sliding, the Halo's view swings round as it sidesteps.
- The Arrow's left stick turns the view, which sounds like the "steers its nose" scheme that was thrown out. The difference
  is that it only moves while you push, so you can always stop.
- **Steering must not cost the Arrow or the Shadow their speed.** The owner flew both on a phone and said that moving the
  stick left and right stopped them. Measured, with the stick swung from forward to hard over: the Arrow fell from 55 m/s to
  19 in half a second, and the Shadow from 45 to 30, then to 2 when the stick went to the other side. Three causes:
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
- **No two ships should share a number either.** After the handling was settled the owner reviewed all five side by side
  and asked for the overlaps to go. So the numbers are spread on purpose, with gaps big enough to feel: cruise speed 34 to
  54, hull 55 to 220, boost speed 50 to 88, gun reach 58 to 150 m, bombs back in 6 to 16 seconds by how strong they are.
  Check a new number against the other four ships before settling on it. The menu's Speed and Armor bars are set by hand to
  follow cruise speed and hull.
- **A ship is a craft first. Its creature is only a skin.** The Tide was first built as a squid all the way through: it
  swam in squirts, lashed with two whip arms, threw a cloud of ink and caught shots in a web. The owner flew it and
  turned it down: "I want a spacecraft that stands on its own as a craft and just has a skin of what it is. Like the
  other vehicles we have are not centered around the skin with their mechanics. It's just a fun skin." So first decide
  what kind of vehicle a new ship is, as the Arrow is a jet and the Hammer a hovercraft, and give it a gun, bomb, Space
  move and boost that make sense with no animal in mind. The animal comes last and changes only the look. This goes for
  the bat and the hummingbird in `src/drafts.ts` as well. An earlier round had already settled the same thing for looks:
  a regular ship is a real spacecraft, and ears, limbs and tentacles belong to the skin.
- **The Tide is a pressure ship**: it builds pressure and lets it go. The owner picked that from three kinds of craft. It
  is a stone bell flying point first, with a pusher plate behind it for an engine, and the squid is only its skin, the
  Inkfin.
  - The ship tells its hull where the engine is in its beat (`beat` in `HullMotion`), so the plate is slammed back on the
    very stroke that pushes the ship. A hull that kept its own time would drift out of step with what the stick feels.
  - Its boost is the other way round from every other ship's: holding it builds pressure and all but stops the ship, and
    letting go launches it, harder the longer the hold. Held at full it goes by itself after a moment, so holding BOOST
    down still boosts, and the test pilot, which only knows how to hold it, can fly it. A tap is too short a hold to
    launch, so a tap on BOOST is still only the Space move.
  - Its air cannon knocks what it hits 7 m back along the shot (not turrets, which are bolted down), and an enemy driven
    into rock is hurt again. The card the owner picked from described a shot that grows while FIRE is held; the Shadow's
    lance is already hold and let go, so the gun was changed and the owner was told.
  - Its bomb is a wall of force that rolls ahead for 2.3 s, about 125 m, carrying enemies on its face and swallowing
    their shots, and then breaks over them. What is bolted down (crystals, turrets, pylons, the bosses) it goes over,
    and that lands once, as hard as any other bomb's blast. It keeps the height and heading it opened with and rock does
    not stop it, or it would end at once in the canyon. It is drawn as a faint sheet under a bright curling lip. Drawn
    as ribs and rails it looked like a net.
  - Its Space move swallows shots, each worth a fifth of the boost tank, and fires them all back out of the nose when
    it shuts (`held` on a shot, in `DroneSquad.step`). **Every Space move has to send shots back.** The first build
    only swallowed them, and the pilot lost every fight with the Sky Titan, which is built round staggering it with its
    own shots.
  - Its cruising speed of 44 is the middle of the stroke: it runs from about 35 to 55 within each beat.
- The Hammer used to stop dead, like the Spark. The heaviest ship should not stop like the lightest, so it skids.
- The Halo's boost is slow (50) because its spin adds up to 26 on top, and at 60 a spun-up Halo out-boosted the Arrow.
  Its build-up is called spinning up, so that it is not confused with the Hammer's engine winding up.
- The Shadow's hull was tried at 50 and the pilot lost twice to the Sky Titan with thumbs; at 55 it finishes.
- The Shadow fades out over about eight seconds after letting go, close to the glide it always had. It still has to stop: a
  glide that never ends is a ship that flies itself. The camera lets it slide further off the middle of the screen than the
  other ships, so the glide can be seen.
- The owner liked the five creature designs but not as the main ships. They are skins, unlocked by beating the Sky Titan in that
  ship, and they change only the look.
- No open cockpits or pilots sticking out.
- **The Halo's skin is Starscale, a star dragon.** It was Star Rings, a core hung inside turning rune rings. On 2026-12-26 the
  owner asked for a cosmic, celestial dragon instead, and said in the same message that the Horned Beetle feels too stiff.
  So this one is built to move: a chain of carved plates, each a hinge on the one before, that swims as it flies. The head
  looks into a turn at once and the turn runs down the body a plate at a time. It keeps the Halo's orbits as a pearl and a
  moon circling its chest, and the beam comes from its mouth.
- **A limb that should flow has no joints.** The owner said the Inkfin's tentacles "need to be more fluid" when they were
  chains of four rigid links. `limbs` in `src/tide.ts` builds each one straight and lays it along a curve afresh every
  frame, so it bends all the way down, and ten limbs cost three meshes instead of forty-eight pieces. Use it for the next
  tail, tentacle or whisker. The stone shader works its faces out from where the corners are, so only those are rewritten.
- The Inkfin sits 1.5 m forward of where the ship is. What trails behind a ship hangs toward the camera and off the foot of a
  phone's screen, and on a squid that is the part worth watching.
- Starscale is about sixty moving pieces, several times any other hull, so only its body plates throw a shadow
  (`shade` in `Yard.piece`). Count the pieces before building another hull like it.
- **The Hammer's skin is Ringback, a world turtle.** It was the Horned Beetle. The owner found the beetle stiff and, after seeing
  the others, a weaker design. The reason is where the camera sits: you see your ship from behind and a little above, and
  from there the beetle was a closed dome whose wings only came out during a boost. The turtle is a stone sea turtle with
  a henge on its shell, and it always has something moving on the side you look at: the fore flippers row in long strokes
  that run out to their tips, the hind ones paddle and swing over to steer, the tail sways, and five trilithons ride round
  a crystal on its back. Charging, it pulls its head in under the shell, lays its flippers back, and the stones lean out
  as their ring spins up. It is 24 moving pieces.
- **Judge a skin from behind first.** Pose it through the game's own camera (`LOOK_SHIP=vanguard:relic LOOK_VIEWS=chase
  node tests/look.mjs`) before polishing the side that only the menu shows. A skin that is still from there will read as
  stiff however good it looks side on.
- **Every skin is open for now.** `SKINS_OPEN` in `src/skins.ts` lets everyone wear every skin. The owner asked for it on
  2026-12-26, while testing. Real wins are still recorded and saves are untouched, so setting it to `false` brings back
  earning a skin by beating the Sky Titan in its ship, with every lock where it would have been. Ask before turning it off.
- **A skin belongs to its ship, not to its name.** Saves record which ships have earned and are wearing a skin
  (`src/skins.ts`), so replacing a skin hands the new one to everyone who had the old one, with no change to saves.

### Effects

- **The owner asked for this on 2026-12-25**, after the ships' numbers were spread apart: the effects for each craft's attacks
  and abilities need to be unique, and the same goes for the enemies. Before that, every enemy fired the same orange ball
  with the same sound, all five bombs were the same ball in the same hoops, and three Space moves shared a shield or a sound.
- **Recolouring does not count.** The first attempt gave each one its own colour and little else, and the owner said so in
  plain words. An effect of its own is a different shape, a different motion and a different kind of ending, as well as a
  different sound. The check is to look at it in black and white: `npm test -- effects` stages every one of them and saves
  the pictures, already grey, as `shots/effects-*.png`. If two can only be told apart in colour, they are the same effect.
- Who owns what. Sounds are functions in `src/audio.ts`.

  | Ship | Gun | Bomb in flight | Bomb's end | Space move | Boost starts with |
  | --- | --- | --- | --- | --- | --- |
  | Arrow | Long bolts, `pew` | A small pod that opens (`fan`) into eight corkscrewing seekers | Each seeker pops (`seeker`) | The hex shell, `roll` | Fire out the back |
  | Hammer | Tumbling lumps of shot shedding embers, `scatter` | A dark rock in two glowing bands, smoking | A fireball, thrown rock and dust | A ring of stone plates thrown outward, `bulwark` | A bow wave: two walls of dust and grit peeling away behind |
  | Shadow | A ray, `lance` | A black speck in a flat spinning disc, which widens as it pulls (`well`) | Falls in to a point, then two thin jets | A slit in the air at each end and a thread between, `blink` | Light falling in to where it was, `phase` |
  | Halo | A beam, `sear` | A bright ball in two slow orbits, throwing spikes (`sunHum`) | Straight rays inside one flat ring | The path it flew lit up, flat rings, `rewind` | A great sphere and a ripple |
  | Spark | Flat barbed darts, `sting`, bursting with `stingBurst` | No body: a knot of arcs | A bolt down from the sky, then `leap` for each jump | A dashed line down the hop and a pinwheel left by each fan, `hop` | Four thin jets, one from each fan, then its trail |
  | Tide | Two hollow caps of air, one behind the other, that open out as they fly, `thump`; a flat ring where one lands, `whump` | A flat bar across its path, for a blink | A wall rolling ahead, a faint sheet under a bright curling lip (`surge`), which breaks forward all along its length | Hoops drawn in to its nose from ahead, like a funnel, `intake`, then `swallow` for each shot | Two rings close on its pusher plate (`build`), then three hoops blown out behind round one streak, `launch` |

  | Enemy | Attack | Shape | Moves | Sound |
  | --- | --- | --- | --- | --- |
  | Sentinel | Charged shot | A boiling ball | Straight | `charge`, then `plasma` |
  | Flanker | Three darts | A four-sided spike | Draws a thread behind it | `dart` |
  | Turret | Beam | A thin line that thickens | | `lockOn`, then `railgun` |
  | Brute | Three-shot spread | A lump of rock | End over end, smoking | `mortar` |
  | Brute | Slam | Rings along the ground | | `slamUp`, then `slam` |
  | Stone Serpent | Volley | A crescent | Wheels, flinging sparks off its tips | `spit`; its roar is `roar()` |
  | Sky Titan's core | Volley | A hollow ring, face on | Breathes, leaves hoops of motes | `charge(…, true)`, then `toll`; its roar is `roar(true)` |
  | Sky Titan's anchors | Single shot | A caltrop | Tumbles slowly, shedding glitter | `splinter` |
  | Sky Titan | Sweeping beams, falling lances | As they were | | `beamWarn`, `beamFire` |

- Where they live: enemy shots are one pool drawn as six shapes, `SHOTS` in `src/entities.ts`. Bolt shapes are
  `BOLT_SHAPES` in `src/world.ts`. What a bomb is in flight is `shape` in `src/ordnance.ts`, and how it ends is `burst`.
- **Shared on purpose.** Sparks where a shot lands say what was hit (shield, plate or hull), not what hit it. Things blowing
  up share `boom`. A shot you throw back turns pale green whoever fired it, because it is yours now.
- There are only 110 puffs of smoke too, shared by everything that makes dust.
- There are only 10 rings and 6 flashes to go round (`VFXPool` in `src/world.ts`), so an effect that is on screen all the
  time must be built from sparks, not rings.

### Lighting and materials

- The owner asked what big games do to make lighting and textures sit together, saw it on one showcase scene first, and then
  asked for the whole game. Every lit thing now goes through one shader (`src/patina.ts`): islands, canyon, ruins, ships,
  enemies and both bosses.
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
- **Lighter on phones, on purpose:** sun shafts use fewer samples in a smaller buffer and switch off at the first quality step
  down; turn blur is shorter with fewer samples and switches off at the second; edges are smoothed with 2 samples, not 4.
- **Left out, on purpose:** screen-space reflections, a temporal anti-aliasing pass, and blur for each moving object. All
  three need a depth or motion buffer drawn beside the picture, which could not be checked on a real iPhone and costs most
  there. Reflections come from the game's own sky instead, and edges from multisampling plus sharpening.
- Enemies and the Sky Titan are dark stone with gold showing where edges have rubbed through. The owner did not ask for the gold
  and may veto it; it is one number (`under`) in `OBSIDIAN` in `src/patina.ts`.
- What it costs is in the pull request that added it. None of it has been measured on a real phone.
- A change to the look has to be obvious in before and after pictures taken from the same spot at phone size. Recolouring
  alone has been turned down before, and so have changes too subtle to see on a phone.

### Menus

- The pause and end screens both have a Main menu button. It ends the run without asking.
- The mouse cursor never shows as a "+" in flight. If the browser won't lock the mouse, holding it near an edge keeps turning.

## Traps

- **Old names in saves.** The game was first called Aether Drift. `src/carry.ts` moves old saves over, and must be imported
  before anything reads one. Ship ids (`interceptor`, `vanguard`, `phantom`) are older names still. Scores, ghosts and
  unlocked skins store the ids, so don't rename them (see [Names](#names)). Saved keys start with `skyhenge-`.
- **The icon opens `index.html`, not the bare folder.** After the rename, GitHub kept serving an old 404 at the folder address
  and broke home screen icons. `public/sw.js` also falls back to its saved copy when the host answers with an error.
- **Shaders can be built twice.** `prepare()` compiles them for the off-screen target the game draws into. Compiling for the
  screen as well nearly doubled the work (140 instead of 78). The `play` test prints the count.
- **The loading screen can hide things.** It once covered error messages and swallowed taps while it faded. `#fail` must sit on
  top of it, and it must let taps through.
- **iPhone height is smaller than it looks.** Sideways in Safari leaves about 330 px, and the notch takes 59 px off each side.
  Use `--t --r --b --l` near screen edges.
- **The map depends on the order random numbers are drawn.** `WorldBuilder` places everything from one seeded generator, so one
  extra or missing draw while building scenery moves every island after it. The patina path keeps drawing the numbers it no
  longer uses for exactly this reason.
- **Patina shaders are shared by key.** `patinaMaterial` compiles one program per key (`still`, `fade`, `mesh`, `prop`,
  `crystal`), not per material. A new key is a new program on every phone.
- **A patina material expects vertex colours.** Pass `vertexColors: false` for a mesh that has none, or it draws black.
- **A spark with no speed was not drawn.** Sparks are stretched along the way they move, and one standing still had no
  direction, so it vanished. That hid the flankers' wing threads from the day they were written. Fixed in `VFXPool.update`.
- **A rhythm is counted up, never the clock times a rate that changes.** The ray skin's wing beat was `time * (rate that
  follows speed)`, so every change of speed threw the wings to a new place in their stroke, worse the longer the game had
  been open. It showed as a flutter once the Shadow began to glide. Add `dt * rate` to a counter each frame instead.
- **Drawing is batched.** Repeated objects go through `PropBatch` in `src/world.ts`, and shots, sparks and pickups are pooled.
  Create objects once and reuse them, or phones stutter.
- **GitHub Pages ignores `public/_headers`.** It only does something on hosts such as Netlify or Cloudflare Pages.
- **`minify: 'esbuild'`** in `vite.config.ts` is an option Vite has marked as deprecated, so a major Vite update may need it
  changed.
