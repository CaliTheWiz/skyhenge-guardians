# Ground, rock, plants, water and lava

What every place is made of, and why. `tests/scenes.mjs` takes pictures of all of it from fixed spots; take them before and after a change.

## Surfaces

- Rock, turf, sand and cloud look rough because of one picture each, painted while the game loads (`src/grain.ts`): which way the surface
  leans, how high it stands, and whether it is a crevice or a broken edge. Shaders lay it on from three sides at once by where a point is in
  the world. So it never stretches on a slope and runs on from one triangle to the next, which hides that a cliff is made of triangles.
- More triangles alone did not do it: the light still changed at each edge. The picture bends the light, and the outline only needs enough
  corners to look broken against the sky.
- Each picture is laid on at two sizes. At one size it repeats in plain sight across a mountainside.
- Rock is planes and steps with few cracks. Too many dark lines and it looks like leather or a wall somebody laid.
- Ripples in sand are two sets of waves that nearly agree. One set bent by noise gives rings, like contour lines on a map.
- A picture costs 0.1 to 0.2 seconds to paint on a laptop. Reuse one before adding another, and paint small ones where that will do.
- The same picture may not be used by a thing that moves by its place in the world: it would swim. Take the point in the thing's own space.

## Rules that keep the map as it is

- **What is drawn is what a ship hits.** The shape of the ground, and `Collider.faces` where there are any, stays what it was. Detail goes in the light.
- **The map is dealt from one row of random numbers.** A stone or tree drawn differently must still take as many numbers as the old one did,
  or everything placed after it moves, saved runs and speed rings with it. That is why some old shapes are still made and thrown away.
- **To put a different island where one was dealt**, deal the old one, throw it away, and build the new one from numbers of its own (`moor`, `berth` in `src/world.ts`, for the ships' island). Whatever is still dealt
  after that has to go by the old one, such as grass and banners. Compare every collider, tree and rock on the rest of the map before and after.

## Lava, water and clouds

- Lava is plates of black crust with fire in the cracks (`src/lava.ts`), at two sizes that drift apart. It stays mostly dark: with lakes of it on
  screen, more light than this drowns the ships in glare. Every lava in the game calls `lavaAt`.
- Lava creeps: about 0.2 m/s on a lake and 1.5 m/s down a fall. Its folds bow downhill in the middle and set black along the banks. Faster than
  that and it reads as orange water.
- Lying and running water is `waterAt` in `src/water.ts`: pools and the rivers above the falls. It draws its own foam wherever `deep` nears 0.
- Falling water is laid out by how long it has been falling, not how far, so its threads stretch as they speed up (`src/elements.ts`).
- Clouds, tornadoes and the storm behind the chase (`src/squall.ts`) read the same picture of lumps. A smooth outline looks like cloth or an egg, so they are cut ragged at the edge.
  The sun picks the lumps out on top; underneath, where the canyon looks up at them, they carry their own shade.

## Plants

- Trees, bushes and grass are cards with leaves cut out of one small picture (`src/leaves.ts`), over a dark core. Every card is lit as if it faced
  the way that part of the tree does. Lit by the way the card itself faces, a tree looks like a heap of paper.
- The fox's wood has a picture of its own with maple leaves, painted the first time somebody goes there.
- The holes in the picture are cut hard, not faded: soft edges have to be drawn from back to front, which costs too much on a phone.
- Close up, desert plants and litter swap to a finer shape. All of them fine at once is more than a phone should draw.

## Traps

- A shader that does not compile draws nothing and says nothing in a normal build. `tests/scenes.mjs` turns the check on and prints what is wrong.
- A backtick inside a comment in a shader ends the string, and the build fails somewhere else.
