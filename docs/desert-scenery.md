# The desert's scenery

What stands and lies in Sandhenge apart from the oasis: broken ships, pyramids, bones, guardians of stone, everything that was built along the race, and what is left
of that once the desert is free.

- **All of it has to bear being flown up to and all the way round.** During the race it goes by in a second, but the free desert is for looking round. So nothing is a plain box or cylinder, nothing is
  open at the back, and everything stands in the sand on every side.
- **What it is made of is painted where it is** (`src/fabric.ts`): sandstone, old timber, bone, and gold leaf on any of them. It is worked out from where a point is, at several sizes, so
  there is something to see from far off and from an arm's length away, and two copies of one model never look alike. Sand lies on whatever is level.
- **The shapes come from a few hands.** `src/ruins.ts` has hewn blocks with broken corners, turned drums, limbs that bend and taper, cloth, sand that has drifted against a foot, the ships and the pyramids.
  `src/masonry.ts` lays columns, obelisks, arches, walls, stands and the two great gates from those, `src/statues.ts` the guardians, the first racer's ship and the bones, `src/geodes.ts` the crystals and dripstone. The ruins in the
  free desert (`src/remnants.ts`) are built from the same, so they are seen to be the same buildings.
- **Nothing hangs in the air.** A pyramid is carried down course by course until the ground covers its foot on every side, and stands where the ground near its spot is flattest. A ship is laid along the slope and let down
  until its keel is in the sand (`settle`). Then sand is drifted up against it, deepest on the side the wind has always blown to (`lee`).
- **Nothing grows through a building.** `sites` in `src/wastes.ts` holds all that is built, and plants, rocks and mesas keep off it. Add to it with anything new.
- **Openings belong to `src/gorge.ts`.** It says how wide an arch, a wall's gap or the way through the ribs is, and no model may stand out into one. The neck and the tail of the great skeleton lie off to the sides for that reason.
- **It has to load quickly.** The first version took nearly three times as long to build as what it replaced. What brought that down to about a quarter more:
  - The guardians and the blocks of the stands are cut once and set down many times (`cut` and `put` in `src/strata.ts`). The grain goes by the place, so nobody sees it.
  - Whatever has much on it is made a second time with fewer corners, for when it is far off (`twice`; `rough` in `src/ruins.ts` makes every shape simpler while it is on).
  - What is carved takes less than half the memory (`carveSmall` in `src/bake.ts`), and our own copy is dropped once the graphics card has it. **Nothing can read such a shape after it has been drawn.**
  - Its shade and edges are worked out in a worker (`src/carver.ts`, `src/chisel.ts`) while the passage goes on moving. Where there can be none, or it fails or goes quiet, it is done on the spot. Whoever starts straight in the desert,
    as most tests do, never uses it; the `passage` test does.
- `node tests/sights.mjs` photographs all of it from near by and from more than one side.
