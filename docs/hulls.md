# What ships, enemies, fire and smoke are made of

The look of everything that moves, close up, and why. The ground, plants, lava and water are in [ground.md](ground.md).

`node tests/hulls.mjs` photographs every ship and skin from fixed spots, and `node tests/titan.mjs` the enemies. Take them before and after a
change. `npm test -- effects` stages every attack.

## Hulls

- **Every hull has a surface of its own**, painted in code (`src/hulls.ts`): plates and chased lines on the Arrow, a key pattern cut into the
  Hammer, long threads on the Shadow, rings on the Halo, feathers, scales and shell on the skins, scrolled gold and split stone on enemies. Ships
  that share one stone texture look alike again, however different their shape.
- A pattern has to be read from behind the ship on a phone. Lines are few, wide and deep. Fine ones shimmer at a distance and then vanish.
- They change the light, not the shape. Outlines, hit areas and colours are what they were.
- All of them are layers of one texture, and each corner of a model says which it wears (`GeoBatch.hide`). A ship made of three
  materials is still one draw.
- A pattern is laid on by where a point is in the hull's own space, so it stays put when a wing beats. What bends carries where it was at rest.
- A layer is painted the first time something wears it, which takes 35 to 150 ms on a laptop drawing in software. `paintAhead` does the rest a
  few rows at a time while the title is on screen, so that looking through the ships doesn't stall.
- The scorpion is so large that its patterns are laid on more than twice as big (`broad`). At the usual size its legs were covered in a fine net.
- Ships and enemies don't share gold. Ships have plain beaten gold. Enemies have scrolls in theirs, and cold light in the cracks of the dark
  stone, which helps their outline on a dark sky. That light is violet and thin: only pink means shoot here.
- A ship still to be won is a flat outline, and nothing of its surface may show through.

## Fire, smoke and light

- Every flame, cloud of smoke, beam and trail is torn out of one small picture (`src/fumes.ts`): lumps with creases for fire, a net of
  threads for lightning and beams, and the lean of a billow so that smoke can be lit. Working out noise for every pixel cost more and
  gave softer, rounder shapes.
- One picture doesn't make effects alike. Shape, motion and ending still belong to one attack each; see [effects.md](effects.md).
- **An edge that is torn looks hotter than one that glows**, and covers less of the fight. Rings and shock waves are broken up for that reason.
- Sparks are drawn out along their flight, smoke is lit from one side and thins from its edges in, and what is thrown out is broken stone and
  gold (`src/embers.ts`). They used to be the same small ball.
- A blast adds five cards of fire and nothing else. Many go off together in the last fight.

## Trap

- A shader that doesn't compile draws nothing, and the picture scripts for ships and attacks don't say so. If something is missing from a
  picture, look there first.
