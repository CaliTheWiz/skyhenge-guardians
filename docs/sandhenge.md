# Sandhenge

- Sandhenge (`src/sand.ts`) is a race over open desert that is also a dogfight, then the void's crystals, then the chase after the Void
  Scorpion and the fight in its den. `src/gorge.ts` is the course
  and all that a ship can touch, `src/strata.ts` the sand and rock and what comes loose, `src/wastes.ts` what stands there (see [its scenery](desert-scenery.md)), `src/flora.ts`
  what grows there, `src/gale.ts` the storm, `src/gust.ts` its giant gusts, `src/squall.ts` the one that follows you from the line to the den, `src/sting.ts` the scorpion under it, `src/raiders.ts` what flies in it, `src/secrets.ts` what is hidden behind
  the start, `src/hoops.ts` the sun rings that give speed, `src/hold.ts` the crystals past the finish, `src/scorpion.ts` the chase and the
  fight, and `src/rubble.ts` what falls and what it spits there.
- **It is a file of its own** (`LOADS` in `src/lands.ts`), about 85 kB to load, so that the game opens as fast as without it. It is fetched when somebody comes home, and made
  in the passage behind the portal (see [Adding a world](worlds.md)). Only types may be imported from it anywhere else, or it ends up in the main file again. `vite.config.ts` names the file
  in the page, because `public/sw.js` keeps what the page names: that is how it can be played with no connection. If it can't be had, you come back out of the portal and are told.
- **It is a level like the others**: it has a score and runes
  (`arrive`, `freed`, `struck` in `src/sand.ts`), and home is out of its portal. Only a race that was lost has an end screen. What a win leads to is in [The free desert](free-desert.md). Starting over from the scorpion counts as a continued run, and wins the same.
- **Only the race is timed**, and a save keeps its fastest win (`raced` in `src/progress.ts`). The line at the top says so when it is beaten. The chase and the fight have no clock.
  A see-through ship that flies a past run again used to be part of Skyhenge (`src/ghost.ts`, in the history up to the commit that took it out). There it only told people to
  hurry, so if it comes back, it is for this race.
- **It keeps its place by itself, as Skyhenge does** (`reached` in `src/sand.ts`, [Saves](runs.md#saves)): at the crystals once the race is won, with the broken ones gone; at the start of the
  chase once the last of them is; and in the den once the fight has begun, with every part of the scorpion that was freed still free. There is none before the race is won, which takes a few
  minutes to win again. Coming back, the racer who overslept waits past the gate, and the others are gone.
- An earlier room was built round drawing a river with the ship. It was dropped: what to do first could not be seen from the scene,
  and something that follows the ship all the time gets in the way of flying. Hence the lamps, the rivals beside you and one way to go.
- **What sets this race apart is that the ground can't be trusted**, because something is moving under it. So it is flat and open, it
  cracks, it falls in, and the way goes through the cavern below and up again. New things here should come out of the sand or go into it.
- **It builds up** (`state` in `src/sand.ts`). You come in over quiet desert, 870 m short of the line, where nothing attacks and there is
  sand to skim and a tornado to try, off to the left so that the dry oasis ahead can be seen (`roam`). The raiders wait at their places on the line, and the scorpion runs across to them under the sand
  with its tail out. It comes up only once that spot is on screen (`Sting.roam`), and its sound (`burrow`) comes from where it is and fades
  with distance: a rumble with nothing to see is only puzzling. The view hardly shakes there. A shake that lasts uses `CameraRig.hold`:
  `shake` adds up, so calling it every frame ends at full strength. Only flying in through the gateway, or onto the place on the line that is still free, starts the lamps. Going by outside starts nothing:
  a wall of blowing sand stands across the course behind it (`BAR`, `barred`) and blows apart with the lamps. Racing again goes straight
  back to the line. The desert before the line has `s` below 0, so nothing on the course moved when it was added.
- **Each new thing comes alone, with nothing else going on, before it comes together with others.** In order: only racing and a tornado;
  a slam; a wall with a gap; the mesa, and the first swarm at the end of it; the wave over the scorpion's back; its tail; the ground
  falling in; what hangs in the cavern; and only in the second half burrs, falling columns and claws. The raiders slam less often at first
  (`breath`). When everything came within the first minute it was a mess to look at and nothing was learned.
- **The start and the finish are buildings** (`entrance`, `berth` and `gateway` in `src/masonry.ts`). There was a gold ring at each, with a beam of light over it. Rings are what gives speed everywhere else out
  here, so those two said the wrong thing, and an upright beam reads as a marker laid over the place. What shows the way from afar now is what a race course would have: masts with flags, fires on the pylons and their smoke,
  which is dark, because light is lost against that sky.
  - Through the gateway stand five stones, and the raiders hover over theirs with the one in the middle left free. So it can be seen what will happen before anything is written about it. The fifth stays empty until the one who overslept is up.
    They wait `GRID_ON` ahead of the ship: any nearer and they are out of the picture on a phone held upright.
  - The gateway is behind the lens once the ship is in its place, so nothing has to be cleared away. It is wide, and all of it counts as the way in. In the free desert only the free place itself does, or whoever looks round would be in a race.
  - The finish is an arch, and the start has a straight beam, so nobody takes one for the other. No sun ring stands near either of them.
- **It is an open desert, not a corridor.** Outside the mesa and the slot canyon nothing stops a ship at the sides but a gust, a long way
  out, and there is ground to fly over behind the start (`FIRST`) and past the finish (`LAST`). At both ends one hard gust throws it
  back; there is never a wall in the air. Going wide costs time by itself, because it is further. Everything south of `SOUTH` in
  `src/sand.ts` is the desert's ground, so the far end of the course has to stay on that side of it, or the ship drops into Skyhenge.
- **Nothing out there may feel like it holds the ship** (`loose` in `hold`, `src/gorge.ts`). There is 190 m of sky over open ground, and the edge
  is far out. Between walls and under rock the sky is low, and
  comes down to that over half a kilometre. The chase keeps the low sky, or one would be over the storm and the scorpion. None of this is a way
  round the race: the sun rings are down on the line, and going over the course or wide of it takes well over half as long again. `npm test -- sand` flies both.
- **Where the ship is along the line has to be right a long way out too** (`along`). On the outside of a bend, further out than the bend is wide,
  the search for it used to jump back and forth, and the ship hung in the air at full speed.
- What stands out there keeps to the sand: a mesa's foot follows the dune (`src/wastes.ts`), and nothing is strewn where something else has
  been put by hand (`kept` and `taken` in `src/gorge.ts`).
- **The ground is two shapes that have to agree.** Each line has its own floor, banks and a strip of desert past them, and one sheet lies
  under everything (`bed` in `src/gorge.ts`). On the inside of a bend the strip is cut short, so the sheet has to carry on from the crest of
  the bank at the same height (`crestward`); when it lay lower there, every bend had a cliff round it. What the ship is held over (`rise`)
  has to follow both. `npm test -- sand` looks for ledges.
- **What looks solid is solid** out there: mesas, pyramids and outcrops are `rock`s, sorted by square because there are so many, and shots and
  the camera stop at them too. An outcrop never stands in the foot of a mesa, where a ship would be caught between the two. The camera
  comes in and goes back out at a limited pace there, or it would jump at every rock it passes.
- **The air is still.** Nothing in the desert may lean on the ship all the time: a push that never stops is not read as wind, it is read as controls that
  are off. So there is no wind at the edges, none beside the ring, and between gusts the haze and the sand hardly move (`Gale`).
- **What wind there is comes as a giant gust** (`src/gust.ts`): a bank of storm as wide as the valley, seen for four seconds, that rolls down the course
  at you. It comes from ahead, because one that crosses the screen reads as a wall sliding by, and a phone held upright sees nothing of what is beside it.
  Then it is all round you, and takes `THICK` of your speed while it is. It has no edge anywhere: it thickens over about a second and thins out over
  three, and the speed goes and comes back by the same measure, since a storm that stops all at once reads as a door. In there it is sand in the air
  itself, not something drawn round you: `GL_STORM` in `src/textures.ts` adds up what lies between the lens and each spot, and everything with fog on it
  is seen through that, the sky too. So what is near stays clear and what is far fades out. Sheets to fly through read as one wall after another, and a
  shell round the lens as a hole. Its streaks blow across the course, because sand that comes straight at you seems to pour out of one spot. Whatever is
  drawn in the desert without the common fog has to ask `stormAt` itself, as the tornadoes and the sun rings do. It never pushes a ship off its way.
  What it does to the ship is seen on the ship: its sand breaks on the nose and streams off over the hull (`over` in `src/gust.ts`), the way the ship's own speed and the storm's add up.
  Rolling into it cuts through at full speed and fills the boost. The raiders lose as much at the same places wherever you are (`Raider.sand`), so it is
  the same race for everybody. `GUSTS` says where: open ground, as nobody can see far in there, and far enough apart that one is gone before the next is
  seen. Now and then one comes over while nobody races, so it has been met before it counts.
- **The great storm comes up behind the line as the lamps go down, and follows from then on** (`src/squall.ts`). It is why there is only one way to go, and what buries the course.
  - It never overtakes. Its front keeps between `RACE.near` and `RACE.far` behind the ship, closer to a slow one, and only ever moves forward. In long swells it comes up and drops back, or it would be forgotten.
  - Flying back into it is a crash, and the race begins again. That takes turning round: a ship that is thrown back by a hit has the storm give way before it, as that is nobody's choice.
  - It has to be felt while looking ahead, since nobody looks back in a race. It roars from behind, puffs of its sand run past on both sides, the light goes brown, and its crest comes into the
    sky overhead when it is near. Nothing about it is written on the screen until it has taken a ship.
  - A heap of sand pours over the floor ahead of the front. The course behind it is left as it is and only hidden: nobody gets to see it again before the scorpion is free.
  - Raiders who fall behind the front are gone from the picture.
- **At the ends of the desert the same storm swallows a ship for a second and throws it back** (`blast` in `src/gorge.ts`) and brings its nose round for a second. Without the
  nose it would only fly into the edge again and hang there. The storm behind the line does it too, far enough back to see the gateway.
- **A ship that flies straight ahead flies straight.** It used to follow every ripple of the ground, half by moving and half by tipping the view, and rocked
  up and down once a second. In the open it is now carried only along the long rise and fall of the course (`tide`), with the view left alone; off the course it
  isn't carried at all; and it lifts over a dune only when it would otherwise fly into it, from a second away (`over`). Between walls and under rock the view still tips
  with the floor, or a thumb alone would never get down the shaft.
- **Behind the start, off the way, are two secrets**, and nothing points to them but what can be seen: smoke over the one, and a ray of
  sun on the other, whose mirror flashes for a second every few seconds while a ship flies toward it. An upright beam of light stood there first and read
  as a marker, not as part of the desert, so whatever draws the eye here has to be something the place itself would do. A raider
  sleeps in at his camp; wake him by coming close or shooting (`hear` is for shots that aren't bolts), and he is late for every race after that, a fifth racer who catches up and
  throws it away again. He doesn't hang about the ship: he goes straight to the line (`dash` in `src/raiders.ts`) and waits there. His way leads through the hull of the first
  racer, which lies half in a dune, and he comes out of it with a gold trail, slowly enough on the way in to be watched. That shows what the hull does without a word, and the ship still has to
  fly through it for a gold trail of its own (`gild`). The trail lasts
  until the desert is left, since nobody should have to fly back there for each race. That he is up is kept in the save from the moment he wakes (`spare` in `src/progress.ts`): on the next visit
  he is on the line already. Neither makes the race easier.
- **He is always last and always gets there.** Toward the end he drops behind whoever is slowest and stops short of the gate until everybody else is through (`SHY`), and being shot down
  never puts him out of it. So waking him can't cost anybody the race, and there is always somebody left to wait at the gate.
- **Past the finish the void still holds the desert**: three crystals, each with its own kind of guard, and only when all are broken does the
  scorpion come up. There is no ring back to the line: the level goes on forward from there. They come after the race and not in it, so that the race stays a
  race, and the wide ground out there is where there is room to turn and fight. Each asks for something else: the scorpions lob glass and
  can be left alone, the scarabs' shells turn shots until they open them to charge, and the cobras' storm has to come down before the last
  crystal can be hit. A roll breaks a scarab, and all three can be flown in any order.
- Near a crystal that still stands the scorpion's tail comes up now and then and strikes once (`defend` in `src/sting.ts`). It is meant to be light:
  5 to 9 seconds apart, never under a ship that is high up, and a turn, a boost or a Space move is enough to be somewhere else.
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
  In the thrust the tail is drawn tight (`taut`): the sway of the body reaches its tip as well, and carried it up to 10 m off its mark.
- **At the gate the storm waits** while the others come in and hit the rock, and then stands before it until the crystals are broken. With the chase it comes on again, its two ends reaching
  forward past the ship, and is close by the time the den is near. Only there does it push a slow ship on. Whoever flies into it past the gate is put back ahead of it, as after any other loss there. In the den it goes round the foot of the walls.
- **The den** (`Den` in `src/gorge.ts`) is a round hall at the end of the line. As the fight begins the storm fills the way in with sand, from the floor to the roof and past both sides (`drift`), and it stays full: any gap would show a tunnel that nobody can fly into. It is a slope like the rest of the floor, so ships slide up it, and what blows runs down over it. When the fight is won the storm goes, and the way on is another one ([The free desert](free-desert.md)). Its floor, side and roof are plain functions, and `round` holds a ship in it.
- **It is set free, not killed.** The void has grown over the scorpion as black glass, and that is what breaks (`Coat`, `coat` in `src/scorpion.ts`). A claw that
  loses its crystal burns back to honey-coloured stone and turquoise light, and has no more part in the fight: it hangs and is dragged along
  (`hang`). Then the sting, and with the heart all the rest (`freeing`). So how far the fight has come can be read off it, as on the Dragon. It lies
  still for a moment, and then other eyes open. The win is only counted once it lies still, and nothing takes the view off it, so that it is seen to live. What it does after that is in [free-desert.md](free-desert.md).
- **It keeps 84 to 118 m off between two blows, and runs in for claws and tail** (`ROOM` in `src/scorpion.ts`): with its arms out it reaches 60 m ahead of itself, so nearer than that it filled the
  picture all through the fight. It doesn't turn with whoever flies round it either: see [Bosses](bosses.md#bosses).
- **The scorpion is only open when one of its own attacks has gone wrong**: a claw that missed, a sting stuck in the ground, its head against the
  side of the den. So circling it does nothing, and dodging is what wins. It is won back in order, claws, stinger, heart, and what it does changes
  with each. All that can be hurt lights up pink, and only while it can.
- **A boost or a Space move throws the tail off** (`miss` in `src/scorpion.ts`, `defend` in `src/sting.ts`, `dodgeT` and `astern` in `src/entities.ts`). Once
  the tail is up, whoever starts either is lost to it, and it comes down 19 m behind the ship. Speed alone was never enough: a boost adds
  4 to 6 m in the time the blow takes, and the sting is wider than that. Whoever flies straight on, boosting since before or not, is still hit. It stops
  aiming half a second before it lands, and the way down takes a third of a second, so that it can be seen coming.
- It lies open for 6 seconds, not 4.4, each time it has run into the side with only its heart left (`stun`): the charge is all that opens that one.
- Each attack asks for something else: claws reach whoever is near, the stab goes for where a ship is headed, the spray shuts part of the
  hall for some seconds, the charge has to be left to the last moment, and the stomp's wave runs along the ground. Rock from the roof is announced by
  dust that pours down where it will land.
- On one side of the den stands a sun ring that mends the hull as well (`springs`), on the other a bomb charge. A second such ring hangs high up
  under the roof, further in: over the reach of the claws, so that a hurt ship that is up there need not come down among them to mend. All come back,
  each in its own time, so there is always a reason to cross the hall.
- Knocked out here, a ship is back in the den after a moment and everything already done to the
  scorpion stays done; among the crystals and in the chase it is back where it was; Restart goes to the start of the chase, not to the race, and gives up none of the place that is kept. Test pilots need 1 to 2 minutes for the fight, and clumsy ones 2 to 3.
- **A column beside a wall stands in the wall.** With a gap behind it a ship was caught in the corner. `hold` in `src/gorge.ts` also lets a ship past such a column on its open side only.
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
  Both ends of the line climb over a dune, and a gust turns the ship back at them (`FIRST`, `LAST`). The storm hides what is not drawn,
  so what `SEE` in `src/strata.ts` allows and the thickness of the haze (`PALETTE.desert.fog`) go together.
- **The storm is one number**, `GUST`, which is low until something big is on its way. The haze, sand on the ground, brush, banners, what flies past the lens and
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
- The sideways stick turns every ship in here, not only the Arrow, so that it can be flown with the left thumb alone. Between walls the view tips
  with the floor by itself for the same reason. The race starts with the nose level; any lower and that thumb drags along the sand.
- `k.ease` evens the ships out: a slow one is carried further by the wind, so the same race works for all six. It is also what
  allows more than 80 m/s, which nothing else in the game may do.
- **Every quick line is also a riskier one**, and the rings show it: the narrow gap is on the inside, the wide one costs height. There
  is a ring at each thing in the way, so that following them never flies a ship into stone. Pillars get one beside them.
- `fogColor.r` below 0 is the desert's sky, and from -1 to -2 how far under it the ship is (`cavern` in `src/world.ts`).
- Parts of the course are only drawn from 760 m behind to 900 m ahead, and brush and small stones from much nearer (`reach`
  in `Strata.add`). Without it the whole nine kilometres are drawn.
- **Only first place goes on** (`arrive`, `fail`). Second, or too late, or an empty hull, and it is the start line again. So the hull, the points, the time and your
  place are on the screen from the start. Sun rings mend a little of the hull, the gate gives all of it back, and each crystal a quarter.
- **The winner stands at the gate and sees the others come in** (`arrive`, `await` in `src/sand.ts`, `finish`, `rush` in `src/raiders.ts`). They go by at full speed, miss the turn and end
  in the side of the mesa. The one who overslept brakes, and waits there until the scorpion is free. The view turns to the wall and back by itself, as it does on the line, because upright a phone
  wouldn't show it. It takes 5 to 7 seconds however far behind they were: whoever is a long way off is brought up while the view looks ahead. With nobody left to come in there is no stop, and
  nothing is asked for on the screen until the ship is let go. A lost race ends as before, without any of this.
- **The raiders fly their own race** (`PLAN` in `src/raiders.ts`). They used to press on when you were ahead and wait when you were behind, and everybody could tell:
  then nothing you do matters. Each has a plan by where it is on the course and a character that goes with it, so they are met in different places. Shot down, one is
  out of it for some seconds, gets going slowly, and makes up for that over a minute and more (`press`).
- **How good they are is settled before the start** (`fit`, `learn`): a little less than you were in the last race. One thumb on a phone and a mouse can be
  half a minute apart. After a lost race they are always somewhat easier, whatever happened in it. Test pilots who fly well win by 5 to 9 seconds at first.
- In the race a stick pushed half way is flat out (`racing` in `hold`). A thumb that steers slides off to the side of its ring, and the ship used to lose up to half its speed for that.
- Each raider has two things it does, both seen coming: it drops burrs in your way, or leans off and slams in from the side. Rolling
  into the slam spins the raider out instead. A raider close behind keeps 20 m out to the side, out of the picture, or its
  hull fills it. Their plans keep them from flying in a heap.
- The Shadow gets less than half the boost of the others back, because nothing can touch it while it boosts, walls included.
- Tune it with clumsy pilots as well as good ones. A perfect one hides both too easy and too hard.
- A shader that doesn't compile fails without a word: the ground was simply not there. In this version of three.js `vColor` has four
  parts, so it needs `.rgb`.
- `tests/scorpion.mjs` checks the tail, the chase, every attack, the order it comes apart in, and what is on a phone's screen in the fight.
- `tests/sand.mjs` flies the whole race with one thumb, both ways up, with W, A and D, and with a controller, and puts every ship
  through every opening. It also flies both shortcuts and tries the shut door.
