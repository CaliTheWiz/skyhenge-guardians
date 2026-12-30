# Starhenge

The third world: open space, with a great world of storms, a cracked one, a moon, and two rivers of stars between them. `src/starhenge.ts` is the world as `Land` asks for it,
`src/deep.ts` is the place.

## Flying round worlds
- **Up is whichever way leads off the nearest world** (`src/orbit.ts`). `tilt` turns the whole of a ship's flying, so level flight carries you round. Nothing steers for the player.
- **Turn the view only through `turnBy` or `rig.gaze`**, or a view that is past straight up turns the wrong way.
- **Nothing stands on a world.** Its ground is far down under the clouds and is only paint. Whatever was built hangs in the air: rings, gateways, islands (`src/henges.ts`).
- **The air of a world is one thing** (`src/air.ts`), walked through in small steps, with no layers to see. It is drawn small, before the picture. What hangs in it fades by `GL_AIR`.
- **A shadow may dim a thing but never hide it.** The dark half of a world still has to be flown.

## The Void Whale
It is freed, not killed: the void has grown over it, and it is the void that breaks. It is about 5 km long, so it is flown along like a cliff. `S` in `src/leviathan.ts` is the one number for
its size.

| Part | File | What happens |
| --- | --- | --- |
| The hunt | `src/hunt.ts` | It swims round both worlds. Nine crystals hold the void on it: six hang about the worlds, some of them hidden, three are in its back |
| Swallowed | `src/feast.ts`, `src/sunder.ts` | It breaks the cracked world, eats it, turns and comes for the ship |
| Inside | `src/belly.ts` | A hall of ribs that squeezes, webs with one hole each, and the heart |
| The way out | `src/spout.ts` | Out of the top of its head, past the islands, to the moon |
| After that | `src/wreck.ts` | It lives there. The world does not come back: there is broken crust, and islands |

- **Its hide is not round.** `within` and `finned` in `src/leviathan.ts` say how far a point is from it, with the ridge and the fin. An ellipse let ships fly under the skin.
- **Its mouth stays all but shut until it eats.** The throat is black: no light, so that it looks as deep as it is.
- **What it eats is seen.** The ship is carried round the great world if that is in the way, and pushed off to where all of it fits in the picture. The view turns there slowly, and any touch of it
  takes it back (`watch`). The feast waits for that for about 20 seconds at most (`watched`).
- **The world breaks by one number** (`src/sunder.ts`), the seconds since it began. The debris that stays is that number stopped late, so it costs nothing to come back to.
- **`CRACKED.at` moves.** When the world is gone its middle is put far away, so nothing pulls or stops a ship there. `feast.home` keeps where it was.
- **Nothing chases the ship once it is out.** There was a black hole where the world had stood, to be outrun by flying through a line of stars. Whoever lost the line was pulled in again and again
  with no way to tell what to do about it, and it stood where the islands should be seen.
- **A save keeps one place here, inside the whale** (`belly` in `src/saves.ts`). It is kept when you are swallowed, and lasts until the win.
- **Flying into its open mouth later starts it all again.** The world is back for as long as that takes, because the whale has to have something to eat.

## The islands in the debris
They are there from the moment the ship is out (`src/wreck.ts`). They are few and large, and their solid parts turn with them, so `Wreck.solid` asks in each island's own measure instead of `Deep`'s list.
The world's piece of the mirror ([why](fox.md)) is there.

## What hides in the sun
`src/sunrock.ts` keeps a rock exactly between the ship and the sun until somebody flies into the glare. Nothing points to it. The Shadow's creature is in a cage there, which holds until the
whale is free.

## Loading
Weather and rock are painted once onto cubes while the world is built (`src/orbs.ts`), which is most of the wait. `raise` in `src/deep.ts` stops between them.
