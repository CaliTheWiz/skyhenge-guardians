# Ships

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
  | Halo | Under sail: sideways slides it across while the view stays where it is aimed. Each time the stick swings it from one side to the other, the sail cracks over and holds more of the wind, so it gets faster the more it weaves. Flying straight the sail holds half of what it can, and let go it empties |

- **A difference has to be one of kind to be felt on a phone.** The first try changed only how quickly the Hammer, Shadow and
  Halo sped up and slowed down, and the Halo circled only with a target locked. In the hand, only the Arrow
  felt different. So each ship now does something the others don't do at all: the Arrow turns instead of sliding, the Hammer
  creeps before it goes, the Shadow keeps sliding, the Halo goes fastest when it weaves.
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
  Shadow again: the Shadow bends its course round and keeps its speed, where the Halo crosses over and wins some.
- What a crack of the sail is worth depends on how long it stood on the other side (`tackHold` in `FLIGHT`), so shaking the stick gets
  next to nothing. **Nothing a turn does may change its speed at once.** Each crack used to throw the ship 26 m/s across and 9 ahead and jolt
  the lens, also when only the view was turned, and that felt like a boost going off by itself. Now what a swing wins blows in over a
  second (`tackFill`), what it loses sideways as it crosses over it makes up ahead, and turning the view only swings the sail
- The Halo's boost is slow (50) because a full sail adds up to 24 on top, and at 60 a Halo with a full sail out-boosted the Arrow.
- **The regular Halo is a boat of the air** (`src/sailer.ts`): a keel under a standing crescent of carved stone, open at the top, with a cloth sail
  stretched in it and a streamer from each horn. It used to be a closed ring. The open top is what you look through at the crosshair. The
  cloth is worked out afresh for every picture (`src/cloth.ts`): plates on hinges read as a machine, and a sail that only swings has no wind in it.
  What it and its skin wear as they are upgraded is in [home.md](home.md).
  Its grids are small and it finds which way it faces from its neighbours: with finer ones and three.js's own way a ship of cloth cost nearly twice the code of any other.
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
  tells it apart from behind: narrow and upright, where the Halo's crescent is wide and open at the top. The wings sweep back at every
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
- **The Halo's skin is Leafwing, a moth built like a flying machine** (`src/moth.ts`): beaten leaf on fans of metal ribs, worn full of holes, on a body of jointed rings. It has the sail's work to do with four wings:
  they fold back rib over rib in a boost, and a tack or a catch is one hard stroke. The first moth was pale, furred and quick, and next to the carved falcon, turtle and ray it was only an animal. What makes a creature look made, and still alive:
  - **Every part shows how it works**: the ribs of a wing come out of one toothed collar at the shoulder, with a knuckle on each, and the leaf is stretched between them.
  - **A wing bends along its length and across it**, and its edge comes after its root. A flat wing on a hinge is a fan. The shader bends it (`src/leafwork.ts`), ribs and all by one rule, so it costs no code each frame however fine it is. `bend` is the
    same rule in code, for the one thing that hangs on a wing: change both.
  - **Large and slow**: under one stroke a second, a few heavy ones and then a long sail, and no two alike. A quick beat made it small.
  - The holes are cut out of the picture itself (`alphaTest`), and its shadow has them too.
- It must fit an upright phone when it slides right across, which is what sets how wide its wings are.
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
- **Every skin has to be won**, by beating the Void Titan in its ship: see
  [Home](home.md#winning-ships-skins-and-a-home). For a while every skin was open to everyone. A save from that time keeps
  them all, and real wins were recorded all along. Any skin or ship can be looked at in the menu before it is won, so there is
  something to want, but it can't be flown.
- **A skin belongs to its ship, not to its name.** Saves record which ships have earned and are wearing a skin
  (`src/skins.ts`), so replacing a skin hands the new one to everyone who had the old one, with no change to saves.
