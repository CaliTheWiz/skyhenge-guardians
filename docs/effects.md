# Attacks, effects and sounds

## Effects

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

  What the forge can turn the Arrow's, the Spark's and the Shadow's into, and the abilities any ship can carry (`src/ways.ts`, `src/quills.ts`, `src/swoop.ts` and `src/stoop.ts` with `src/featherwork.ts` and `src/kindling.ts`, `src/volts.ts` with `src/stingers.ts`, `src/dynamo.ts` and `src/tracer.ts` with `src/levin.ts`, `src/chain.ts`, `src/shades.ts`, `src/gloom.ts`, `src/haunt.ts` and `src/prowl.ts` with `src/umbra.ts` and `src/veil.ts`, `src/tail.ts`):

  | Way | Shape and motion | Ends as | Sound |
  | --- | --- | --- | --- |
  | Sonic boom | A disc of cloud that snaps open ahead of the nose, square to the way you fly | It thins out as it spreads | `sonicBoom` |
  | Boost: break through | A cone of red-hot air over the nose with a ruff of burning feathers round it, none of them over the crosshair. It thickens as the barrier comes near | Fire torn off to both sides, embers and chips as the ship comes out of what it went through. The boom is a hoop of flame off the cone's rim | `heating`, `burstThrough`, `sonicBoom` |
  | Boost: thunder ring | The same cone throws a gold ring with twelve teeth, again and again | It spreads and thins | `ringOff` with thunder after it |
  | Boost: wings of fire | The cone and the rings, and the fire runs back into two wings bent like a diving hawk's: one thin bright front edge each, and long torn tongues that stream back past the lens. They trail a turn and close when the Dive ends | A lash of fire goes out from the wing to what it cuts | `wingsOut`, `seared` |
  | Boost: Mach 1 | Two rings of cloud torn open one behind the other as the Dive begins, a skirt of cloud round the hull, and a wide glassy cone over the nose. The picture itself bends as the boom goes out | They thin out as they spread | `gearUp` |
  | Boost: Mach 3 | The same, wider. The cone closes, bright beads stand in the engines' flames, and rings of cloud gather ahead to be flown through | The same | `gearUp`, a fourth higher and deeper below |
  | Boost: Mach 5 | The same, wider still. The cone is a needle of red-hot lines that wraps the whole ship | It cools and opens again as the ship slows down | `gearUp`, with thunder rolling from side to side |
  | Gun: side shots | A dart of white heat that draws a whole feather of fire behind it as it bows out and in | Eight petals of flame, and a few small feathers knocked loose that burn away as they fall | `quill` |
  | Gun: second pass | A crescent of hammered gold with a toothed inner side, wheeling, with one hard bright lip of light behind it. It flares where it turns round | A thin gold ring at the slant it bit, filings and chips | `quill`, `veered` |
  | Gun: ring of feathers | Barred red feathers standing point inward round the target, joined by fire as the hoop closes. With the fifth they draw back and strike as one, and the next ring starts; letting go strikes with what is there | Petals and burning feathers thrown out on every side | `perched`, a step higher each, then `volley` |
  | Gun: headwind | A dart behind a red cone of pressed air, longer and hotter the faster the ship | A torn ring, flat on to the way it came | `spear` |
  | Gun: punch through | A gold spear with a head of split stone. The air shuts behind it in a row of long diamonds between two crossing threads | A ring torn open, and a tongue of fire and chips out of the far side | `spear`, `pierced` |
  | Gun: rake | Three hooked talons of horn that tear the air open down to molten light, with burnt crust cracking outward from the cuts | The cuts close from where they began and drip embers | `talons` |
  | Bomb: one enemy each | Seekers of split stone with red feathers that rise into a wide V and peel off from it one by one | Petals of flame, or a ring as one goes through what it has beaten and on to the next | `unleashed`, then `seeker` |
  | Bomb: swallows | Those that are left spread wings of beaten gold and circle low round the ship | A gold ring and filings | `perched` as each takes its place, `stooped` as it dives |
  | Bomb: hawks | Small hawks with beating wings that fold them to dive, strike and swing up again, a thread of fire off each wing tip | Feathers fly at each strike, and after the third it climbs away and burns out | `unleashed` with a cry, `raked` |
  | Bomb: one spot | A rope of three braided cords of fire, thrown out in a high bow with the seekers riding on it | Small blows on one spot, each harder, and the last sets it all off | `hammered`, a step higher each |
  | Bomb: two ropes | The same rope twice, one round each side like a pair of claws. They pull tight in two loops round what they hit, with a strand out to everybody they drag in | Blows from both sides, then petals and a ring, and fire thrown out along both ropes | `unleashed` past each ear, `tied`, `hammered`, `landed` |
  | Bomb: great hawk | Both ropes, and a hawk of fire that goes over the top between them, folds its wings and gets there when they do | It stands on its prey with open wings while they strike, throws back everything round it, beats them twice and is gone | As two ropes, with a deep cry |
  | Gun: jump, fork, branches | Thick green lightning with a white heart from the enemy that was hit to the next, relaid many times a second and held while the hits go on. Then two arms, then a tree whose twigs reach on into the air | Green sparks that drip from each one it finds | `forked`, a note higher for each |
  | Gun: zap through, there and back, five times | One bolt from the ship in at the front and out at the far side, ending in a point. Then one back through, then a star of five, drawn by a small dragonfly made of the same lines | The dragonfly hangs still for a blink and is gone upward | `zapped`, a step higher each time through |
  | Bomb: back again, faster and faster, little dragonfly | The Storm's chain lights up again leg by leg, from its far end, then there and back at a growing pace. Last, a small dragonfly runs at the head of it and goes on to hunt with a trail behind it | It looks about, here and there, and is gone straight up | `zipped`, a step higher as it goes on |
  | Bomb: charged Dart | The hull spits thin lightning to both sides and downward, less as it runs out, and never upward, where the crosshair is. A Dart ends in thick arcs into all who stand near | A star of arcs and dripping sparks | `chargedUp`, then `forked` |
  | Bomb: lightning rod | An arc from the hull to each shot that comes close | The shot pops | `swallowed`, a step higher for each |
  | Bomb: buzzing wings | Four wings of thin lightning, half as long again as the hull's own vanes. They are kept faint, since a bright one so close to the lens hides everything ahead | They dim over their last two seconds | `buzzed` |
  | Boost: sharp corners | A star of thick crooked arms that stands where the ship turned, a little further on, or its own trail would hide it | It fades in half a second | `cornered` |
  | Boost: straight on, bolt turns | The star, and one long bolt out of it the way the ship was heading. Then the ship is carried off the new way on four wings of lightning and comes out in a second star | Whoever it goes through bursts once the ship is out on the other side, or the burst would be all there is to see | `cornered`, a note more for each |
  | Boost: light the trail | A thin live thread lies along the trail. Let go, and thick lightning runs up it from the far end into the ship | Arcs thrown out of the hull to the sides and below | `fuseLit`, then `fuseBlown` |
  | Boost: out the front, full blast | It goes on out of the nose as one bolt with a point. Then four wings snap open and it forks into everybody ahead, all with little glow, since so many lines seen from their ends would be a white wall | The wings dim | `fuseBlown`, with a run of notes |
  | Spark's strike | Forked lightning from where the ship stood to what it struck, and the ship is there with it. More arcs burst out of it for each strike in the row | Arcs crawl over whatever it would strike next | `boltGo`, `boltHit`, a step higher each time |
  | Thunderclap | A flat star of forked lightning that jumps out all round the ship, wider for a longer row, with a ring of air behind it | It fades in a blink, and takes shots with it | `thunderclap`, rolling on longer for a longer row |
  | Shades | What was beaten while the decoy is out gets up again as a hooded figure of black fire with slits for eyes, out of a ragged hole. It fires thin black Lances | It thins out to nothing | `shadeUp`, `shadeShot` |
  | The decoy's Lance | The decoy fires a thin black one of its own whenever the ship does | It shuts at once | `shadeShot` |
  | Dragon's fire | Light and scraps of fire stream into the nose. Then a winding river of billows, white at the nose and red and smoky far off, that bends as you turn and reaches out for what flies beside it | It is let go and flies on. Rock it met and enemies it touched burn on for seconds | `inhale`, then `flame`, held |
  | Scorpion's sting | A tail of twenty-six links unrolls out of the stern, arches over one shoulder, stabs as far as it aims and pumps venom along itself | A green splash that flies on past what it hit, then it draws back into the ship. The poisoned drip and smoke | `tailOut`, `tailHit` |
  | Gun: fade out, out of nowhere, still hidden | Black fire closes over the hull, dies down to a few licks and leaves clear glass. The Lance is a ragged tear with stars in it, over the light of the plain one | A small ragged hole that opens and shuts, violet and blue embers. From level 2 a slit as tall as a house, torn open where it struck and gone in less than half a second, since it lies over the crosshair | `fadeOut`, `rip` |
  | Gun: one more, by your side, all at once | A hooded figure of the same fire steps out of the hole where an enemy fell, looks round with two slits of light, and flies along or throws itself, drawn out behind its hood | A hole as wide as its reach. Where six Lances meet, one hole for all of them | `shadeUp`, `shadeShot`, `shadeBurst` |
  | Bomb: torn loose, next one, one giant | The hooded figure is dragged out of its owner by a thread and cuts back and forth through it. The giant is the same figure as tall as a tower, with two clawed arms that go up before a blow | One torn claw mark across whoever is cut. The giant leaves three side by side, wider than an enemy, and a cloud of embers | `tornLoose`, `clawed`, `towers` |
  | Bomb: not you, crossfire, everywhere | The ship's own hull, filled with space and with a burning edge, banks round a small black ball while the real one is out of sight. Smaller ones dart out of it with a tear behind them. Enemies' shots cross through it in their own orange | A ragged hole and one claw mark where a dart ends. A stray shot ends as their shots do | `dartsOut`, `clawed`, `plasma` |
  | Boost: unseen, thin cuts, ripped open | The air opens ahead in one tall slit and the ship slips through. Each cut is a short thin slit that stays on whoever wears it | The cut bursts into a claw mark and a ragged hole. From level 3 it is a tear right across the picture, and they cross each other | `slips`, `nicked`, `parts` |
  | Boost: out in front, they join in, stampede | The ship's own hull of night runs under the crosshair, and the hooded figures of whoever it beats to both sides of it. At level 3 it is a manta with beating wings, two horns and a tail | A claw mark for each blow. The charge ends in one hole with three great claws over it | `runsOut`, `clawed`, `charges` |

  The tail goes round the side and never straight over the ship: from there it stood between the lens and what it struck.

  | Enemy | Attack | Shape | Moves | Sound |
  | --- | --- | --- | --- | --- |
  | Sentinel | Charged shot | A ball of light hung in three pieces of a broken wheel | The wheel turns, streaming flame, and one loose strand snakes behind | `charge`, then `plasma` |
  | Flanker | Three darts | A feather: a long point with four torn blades | Turns slowly on one straight thread | `dart` |
  | Turret | Beam | A thin line, then a bar with barbs of light turning round it | Breaks up into beads as it dies | `lockOn`, then `railgun` |
  | Brute | Three-shot spread | A block of dark stone, alight along its edges and cracks | End over end, trailing dirty smoke | `mortar` |
  | Brute | Slam | Two jagged rings with splinters standing on the first, and broken stone | Spreads level as far as it can hurt you | `slamUp`, then `slam` |
  | Sky Dragon | Volley | A crescent blade with fire torn off its back | Wheels, each tip drawing a coil behind it | `spit`; its roar is `roar()` |
  | Sky Dragon | Fire breath | A rolling ball of fire, then a hard bright stream inside billows that roll off its sides | Bends behind the head as it swings after you, spreads out along rock or lava where it meets it, and burns out to smoke veined with gold | `inhale`, then `breath` |
  | Sky Dragon | Fireballs, and the rain of fire | A knot of flame in a coat of its own, leaving billows of fire hanging along the way it came | Gathers between its jaws, arcs up and falls on a wheel of runes that closes in on scorched ground. A pillar of fire and lumps of lava, then a ring of flames that stands round the pool while it burns | `hurl`, then `splat` |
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
  | Void Titan | Crystal thrown from overhead | A great violet splinter with the void torn along behind it, turning as it falls. A ring marks the place, and a second one in four pieces closes on its middle | A hole full of stars opens there, and snaps shut on what it flung out | `lift` while it is held up, `plunge`, `gulf` |
  | Void Titan | Its end | A shell of light, then wide torn streams of the void and splinters of black armour | They hang for a breath and are drawn into the sealed portals, a ring at a time | `shatter`, then `swallow` at each ring |
  | Spindles, two of them | Sweep | A thread of light drawn tight between them, across the way | Slack and wavering at first, then straight; it comes back past the ship leaving four fainter ones behind it | `drawThread`, then `scythe`; `stitchSnap` when one is shot |
  | Spindle, alone | Whorl | A wheel of six gold hooks on a thread | Wound up in a coil of light, thrown out, stands there spinning, and is pulled back | `windUp`, and again with 0 as it goes |
  | Void Whale's heart | Thorns | Black spikes, alight at the root | Knuckles in the crust first, then straight out, and back in | `spitThorn` |
  | Void Whale's heart | Beat | A band of red light, two bright edges with a crooked line between them, and a wake on the inside | The heart swells with a thin ring round it, and that runs out to the walls | `heartSwell`, then `pulse` |
  | Nautilus of Icehenge | Ball of ink | A wet black ball with a hot violet rim | Its thrower swells first. Where it ends it blooms into a stain that hangs there and wears through from the thin places; a roll tears it up | `inkSwell`, `inkOut`, then `inkBloom`; `inkTorn` |
  | The octopus under the ice | Bergs | Cracks that run out white from one point over the sea | 1.25 s later a berg stands there, in a ring of spray | `iceSplit`, then `iceBlow` |
  | The octopus under the ice | An arm that looks | The ice swells, cracks white and comes apart round it; it stands up as high as a tower | Its end bends down after the ship, and it is pulled back in | `iceSplit`, `iceBlow` |
  | The octopus under the ice | One that falls | The same, but far off to one side, and it stands straight up | It hangs back for a moment and comes down across the way, and throws up snow all along where it lies | `iceSplit`, `armSwing`, then `iceBlow` |
  | The octopus under the ice | One that whips | Low over the ice from the first | It is swung round in a flat half circle, with its end trailing | `iceSplit`, `armSwing` |
  | The octopus under the ice | A pair | Both sides of the way at once, one a little later | They meet over the way and close | `iceSplit`, `iceBlow` |
  | The octopus under the ice | A row | Four small ones, left and right of the way in turn | Straight up as fast as a shot, and gone again | `iceSplit`, `iceBlow` |
  | The octopus under the ice | Out of a wall | The pieces fall down the face of a wall, or of the great wave | It reaches out level, feeling about, with its end open | `iceSplit`, `iceBlow` |
  | The octopus under the ice | Ice in its way | A spire or a stack goes all at once where an arm hits it, in large pieces, snow dust and splinters | The pieces fall, bounce once and lie there, then sink in; under the water they drift down | `iceBlow`, `icicles` |
  | The Void Octopus | Slam | An arm goes up over the ship, its suckers alight | Straight down along a line, with points of ice out to both sides of it; if it missed, it is stuck there for a moment | `armWind`, `armCrack`, then `iceBlow`, `spikeUp` |
  | The Void Octopus | Sweep | An arm goes back to one side, level, its rings running to the end | Half round, over the ice or higher, trailing its end and snow | `armBack`, `armSwing` |
  | The Void Octopus | Stabs | Two or three arms curl up like snakes and look at the ship | One after another they shoot out straight at it | `armCoil`, `armStab` |
  | The Void Octopus | Clap | An arm far out on each side, both alight | They shut on the ship from left and right, with a flat white shock where they meet | `armsWide`, `armSwing`, `coilShut` |
  | The Void Octopus | Ring | Two arms up together over its own head | Both down at once, and a low wall of points goes out over the ice in a ring, to be flown over | `armsUp`, `armCrack`, `spikeUp` |
  | The Void Octopus | Running ice | One arm curls up and strikes the sea before it | One to three rows of points run after the ship over the ice, turning with it | `armWind`, `armCrack`, `spikeUp` |
  | The Void Octopus | Thrown berg | It breaks a block out of the sea and holds it up, where it can be shot to pieces | The block turns over as it flies, and bursts where it lands | `blockUp`, `blockOff`, `iceBlow` |
  | The Void Octopus | Volley | It fills its mantle, its rings bright | Five balls of ink in a fan. Each leaves a cloud hanging; a roll throws a ball back | `inkSwell`, `inkOut`, `inkBloom`, `inkTorn` |
  | The Void Octopus | Jet | It draws breath, leaning back | A stream of ink that begins beside the ship and is turned after it | `inkDraw`, `inkStream` |
  | The Void Octopus | Ink on the glass | Whatever ink has hit the ship | Blots on the view that run down in fingers and dry from the edge, never over the ship | `inkGlass` |
  | The Void Octopus | Night | It rears up and ink stands over it like a fountain, for two seconds and more | All the light goes but for the rings on its skin and the ship's own lamp. Its rings flare twice before each blow, and then it is day again all at once | `inkDraw`, `inkBloom`, `blackout`, `ringFlare` |
  | The Void Octopus | Whirl | All eight arms out | It turns on the spot like a wheel, its arms at two heights, with a way between them | `armsUp`, `whirl` |
  | The Void Octopus | Leap | It crouches, and the ice cracks where it will come down | It is in the air over one, arms wide, and comes down with a ring of ice, or through it | `crouch`, `armSwing`, `iceBlow` |
  | The Void Octopus | Burst | It is gone under the ice; its shadow comes, and the ice domes and cracks under the ship | All of it shoots up out of the sea, mantle first, and lands on its arms | `icePlunge`, `iceSplit`, `burstOut` |
  | The Void Octopus | Lunge, under the ice | Its eyes and rings light up in the dark, twice | It comes past like a torpedo, clouds of ink behind it | `lungeCall`, `lunge` |
  | The Void Octopus | Grip | One arm comes feeling after the ship, slower than that flies | It winds round the ship, suckers in, and holds it up before its eyes; a roll slips out, and in the end it throws | `coilTight`, `suckers`; `slipOut` |
  | The Void Octopus | Out of breath | After its largest moves | Its ink runs off in steam, it sags, its crystals lie open | `pant`, `inkTorn` |
  | The Void Octopus | Runs up | It ducks and its rings light up, for half a second | It comes at the ship on its arms, and stops within their reach | `crouch` |
  | The free octopus | Leap and dive | It sinks, drawing itself together | A crown of clear water with a torn white edge, a column out of the middle, a swell that runs off with foam in it, and a small one for each arm | `icePlunge` |

  Rings that mend are the one green light there is on the whale and in it, thick at the rim and clear in the middle, with motes that rise through it (`src/mends.ts`). It goes into the ship that needs it (`mended`).

  A ship that something bigger throws about whirls on a corkscrew, its trails winding behind it, with a rush of air from ear to ear for each turn (`tumble`). It always ends the right way up.

  | Hazard | Warning | Hit | Ends as | Sound |
  | --- | --- | --- | --- | --- |
  | Lava | Slow cinders climbing off the surface, the picture wavering in bands, a glow rising from the bottom edge | A tongue of fat flames from the lava up round the hull | The hull glows orange, burns, then smokes as it cools | `simmer` while it is near, `sizzle` when it burns |

- Where they live: enemy shots are one pool drawn as seven shapes, `SHOTS` in `src/shots.ts`, with what trails behind each and how each
  ends. The Dragon's fire is `src/dragonfire.ts`, what it does to the lava is `src/surge.ts`, and the beams are `beamMaterial` and `rayMaterial` in `src/embers.ts`, beside sparks,
  smoke and debris. What all fire and smoke is torn out of is in [hulls.md](hulls.md). Bolt shapes are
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
  - **The Arrow's upgraded guns are lit and torn, not flat.** Their first shapes were plain coloured polygons with one thin ribbon each, and looked like
    paper beside everything else. Now each says what it is made of, corner by corner, and one shader (`forged`) does the barbs, the hammered gold and
    the cracks. What was learned:
    - An edge that glows all the way round turns anything into a sticker. Let it burn in places.
    - A line wound round a path that runs away from you is a tangle on screen. Draw the winding across the band instead (`WAKE`).
    - Barbs need the vane's own slant and a round end. Straight ones look like a ladder.
    - What repeats several times a second on one enemy has to be small, or that enemy is never seen again.
- **What a ship leaves in the air is the colour of its hull**: the ribbons behind it, the fire in its engines, and the light its boost
  starts with and lays down. Every ship used to draw the same cyan ribbon, gold and then pink as Flow rose, so six ships looked alike from
  behind just when they were going fastest.
  - Each hull names two colours, `trail` in `CHASSIS_CONFIGS`, one pair for the ship and one for its skin: the first runs down the
    middle and the second along the edges. Take them from the paint you see from behind. A new ship or skin doesn't build without them.
  - They are laid over the picture and not only added to it, or navy, violet and pine green all turn white against the sky.
  - The edge melts into the middle. With a hard line between them the ribbon looked like painted tape.
  - It thins out near the lens, where it would cover the fight. A boost makes it wider and more solid, and Flow makes it brighter.
  - The Hammer's boost still starts with dust and no light. The gauge that curves round the tail is in the ship's colour too, and flickers when
    little is left. It used to be cyan on every ship and turn red, which can't warn anybody in a red ship.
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
- **The Dragon's fire is billows, not a tube.** Its breath used to be two skins of one smooth cone, which looked like the beam of a torch. What makes
  fire read as fire is that it changes on the way: hard and bright at the teeth, then rolling, then torn into separate flames, then smoke.
  - `Blaze` in `src/dragonfire.ts` is a pool of billows, one draw for all of them, and everything the Dragon burns with is made of it. Each turns
    faster in its middle than at its rim, which draws its flames out into curls, and has dark creases between its lumps. The smoke it ends as is
    veined with gold, like the seams in the stone.
  - `Jet` is a short bright root and the billows that ride down it. Those keep to the way the stream bends, since that is where it can hurt you. Some
    peel off early, all of them come loose at the end, and tell it `meets` and they spread along whatever they strike.
  - **A ship's stream is a shape of its own**, `Torrent` in `src/torrent.ts`, because it is seen from behind. A cone that opens from beside the lens covers the
    same piece of the screen all the way down, so its near and far flames lie on top of each other and it looks like a flat flower. This one stays
    nearly as thick far off as near you, and so closes in on the crosshair as a road does.
    - Straight behind it even that is too short to read. While it burns the lens goes up, back and to one side (`CameraRig.perch`): mostly up on an upright
      screen, mostly aside on a wide one, with the ship on the left, away from the buttons. The aim does not move.
    - Its billows are lit as balls, from the middle of the stream: hot inside, dark crust outside. That is what makes it round.
    - Its flames thin out round the crosshair further off, so that the target shows, and tongues of it reach out for enemies beside it, since it
      burns wider than it looks.
  - The dark edges matter as much as the bright middle: orange on lava can't be seen without them. Only the very hottest part passes the glow
    threshold.
  - Noise that is read by which side of a ball it is on must be read before it drifts. The fireballs drifted first, and turned to stripes within
    seconds of starting the game.
- **Shared on purpose.** Sparks where a shot lands say what was hit (shield, plate or hull), not what hit it. Things blowing
  up share `boom`. A shot you throw back turns pale green whoever fired it, because it is yours now.
- There are only 10 rings and 6 flashes to go round (`VFXPool` in `src/world.ts`), so an effect that is on screen all the
  time must be built from sparks, not rings.

- **The comet of freed Starhenge** has a set of its own: a tail of long threads in three sleeves that streams past whoever is in it, lumps of clear ice with a streak of frost before them (`cometTell` before they come, `lumpBy` past the ship, `lumpBurst`),
  slabs that go in a puff of frost with a bell a step higher each time (`slabOff`), and gold from end to end when its stone opens (`cometOpen`). Coming and going by are `cometFar` and `cometBy`, its tail breathes with `cometTail`, and a light out of it is `wish`.

## What the ships sound like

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
- **A menu you fly into silences the ship, not the game.** The forge and the obelisk's question have sounds of their own, so the audio runs on
  under them. But the engine only changes when a frame tells it to, and a paused game has no frames: a boost held on the way in would roar until you
  left. So every pause calls `rest` in `src/audio.ts`, and the frame that paused doesn't start the ship up again on its way out.
- **A ship revs once when it is picked on the menu**, so you hear what you chose, but quietly (`REV`). It used to rev as loud as in flight with a
  chime on top, in a place with nothing else but soft music, and people tap through every ship one after another. The test keeps it
  under the music.
- A drift filling up is heard in the ship's own voice. A whine shared by all of them used to play it.
- A skin changes the look only, so it sounds like its ship.
- **Not heard yet.** These were checked by measuring and by looking at pictures of the sound, not by ear.

## Holding a bomb

- **A tap throws a small bomb, and holding the button makes it bigger**, in five steps up to its full size after `bombFull` seconds. What a
  step adds is `bombWider` and `bombHarder` in `src/config.ts`. It used to take stored charges to make a bomb big, all of them at once, so
  the big ones were rare and came by luck. Now the choice is made in the moment: soon and small, or late and big. A charge is a spare bomb,
  and one throw takes one, whatever its size. Because every bomb can be a big one, each step adds less force than a charge did.
- **It goes when the button is let go**, on every kind of controls, so there is time to line it up. This matters most on a phone, where the
  thumb has to leave the aiming stick to reach BOMB; sliding on BOMB turns the view as FIRE does. It grows only while there is one to
  throw, so it can be held while the next one comes back. A pause, or the phone taking the finger away for something of its own, forgets it:
  nothing may go off that nobody let go of. All of them go through `holdBomb` and `letBombGo`.
- **A full-size one is followed by a short rest** (`bombRest`): no other bomb can be held for that long, stored or free, the button dims, and the
  free one takes that much longer to come back. Smaller ones cost nothing extra, or a quick tap would not be worth choosing.
- **It locks on** to what the crosshair rests near for a moment (`LOCK` in `src/config.ts`), and then goes after it wherever you look. It never turns the ship or the view.
- **Everything the bomb is going to hit gets a mark**, smaller than the target's own, and more snap in as it grows wide enough to reach them. Which those are is
  worked out for each kind of bomb in `src/caught.ts`: who is inside the blast or the pull, where the lightning will jump, who stands along the
  seam or in the cut, and between whom the seekers will be shared. It follows the rules in `main.ts`, and `held` checks that what was marked
  is what gets hit. The lean of the Shard's cut is settled before the throw for that reason.
- **How big it is shows in three places**: a ring growing out of the crosshair, the button filling, and the bomb itself gathering in front of the
  nose, each ship's out of its own stuff (`gather` in `src/ordnance.ts`): the boulder, the black ball, the little sun, a knot of lightning, a wheel of seekers, a
  stack of crosses, a crack in the air. At full size the ring turns white and beats, the button says MAX, and there is a chord. The
  crosshair has to carry it, because on a phone the thumb covers the button.
- **Each bomb grows in its own way**, not only in size, so that no two become the same big blast:

  | Bomb | Each step adds |
  | --- | --- |
  | Swarm | Three more seekers, in rings that open wider. When a target is gone they go after the next one |
  | Siege | A bigger boulder, and one more eruption in a ring round the crater |
  | Vortex | A bright stream winding into the hole, longer pulling, and one more ring let go along taller jets |
  | Sun | A planet circling it, which goes out as a small star |
  | Storm | One more bolt from the sky round the first, and two more jumps |
  | Seam | Two more stitches, and crosses that open out like a horn |

- **The Arrow's bomb can be upgraded two ways** (`src/swoop.ts`), and every level needs its own shape at the nose while it is held (`hold`) and its own reach in
  `caught.ts` (`marks`, `reach`). The flock is for many enemies and the strike is for a single one. Without holding, none of them breaks a shackle, and a full one does no more
  than `bombMost`: hawks strike three times and ropes come in twos, so a boss feels a share of each. `swoop` checks both, and that what was marked is hit.
- **Each level of the strike is the one before and more**: one rope, two, two and the hawk. An earlier second level climbed over its target and waited there, which had
  nothing to do with the rope and took over two seconds to land. A bigger bomb must not land later than a smaller one, and `swoop` times all three.
- **The Arrow's boost can be upgraded two ways** (`src/stoop.ts`), and both grow out of the held Dive that every Arrow has. The one is for flying into things, the other for being gone before they can hit.
  Each level is the one before and more: the cone throws rings, then its fire becomes wings; one boom, then two, then three. `stoop` flies all six.
  - The wings are seen from behind, so their fire runs back toward the lens. An earlier pair of upright feathers faced the lens flat, and looked stuck on. They stand higher on an upright screen, since that is where
    there is room, and never cross the middle.
  - Speed is shown as a sonic boom, which everybody knows from a jet: cloud, a cone, a crack. An earlier version of this path had feathers off the wind, hoops that hung behind and a cry, and nobody could tell what it was doing.
  - The booms are pale cloud and glass and the other path is fire, so one is never taken for the other. The cloud stays below what makes the picture glow, or it is one white ball.
  - The first boom has a rest (`STOOP.rest`), or tapping the boost would be a shield. In the desert race it goes no faster than a plain Dive.
  - What is beaten right at the hull goes up in a small blast without a flash. The full one whited out the screen, and it was all there was to see of a Dive through a crowd.
  - Small enemies that are thrown back come again after a moment. Bosses never are, and feel a share of the rest.
- **Whatever goes straight away from the ship is seen as a dot.** So a rope leaves in a bow, the V rises above the line of the shot, and the great hawk comes
  down across the view. What circles the ship keeps low, as wide as the screen shows, so that the crosshair is always clear.
- **Boss fights must keep their parts.** One blast takes at most `bombMost` from the Void Titan's core, so even while it is stunned
  a full bomb falls short of a whole round. On the Sky Dragon only the nearest shackle feels its size: a blast that wide
  would reach all four, and each is a chapter of the fight. `bombs` checks both.
- **The five bars on the bomb button are the spare ones.** Picking one up only lights a bar and sounds a note.
- A big bomb still has to leave the fight visible. The first crosses of a max Seam stood across the whole view, and a max Swarm
  that ran out of targets burst all at once beside the ship and turned the screen teal. So the horn starts narrow, and a
  seeker that burns out only falls apart.

## Pickups, rings and wind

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
