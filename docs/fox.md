# The fox, and its wood

`src/rift.ts` is the broken air it is caught in at home, `src/stray.ts` the run it leads you on, `src/crack.ts` the hole it makes, `src/wood.ts` the place behind it and
`src/ninetail.ts` the fight, and `src/foxwood.ts` makes a world of them ([Adding a world](worlds.md)). All of it moves the one fox in `src/fox.ts`.

- **Nothing points to it from afar.** Over the island furthest back hangs a rift (`src/rift.ts`, `RIFT` in `src/layout.ts`): a ball of air in pieces. It has no
  colour and no surface, and all that shows is what it does to the view behind it, so from across home there is nothing there and it fades in as you come.
  Only close up is there a fox in it, and none outside it. No line names it or says what to do there, nor at the hole in the sky:
  the fox moving in broken air is the hint, and finding out is the point.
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
