# Icehenge

The fourth world: a reef under a sea that froze when ink was blown over the sky. A giant octopus did that, and it lives here, as every boss belongs in the place it holds. **Only its first
part is built**: the course over the ice up to where the octopus breaks out. Its portal at home stays shut until there is a fight. `game.go('icehenge')` in a test build goes there, and so does the preview's list of places.

`src/icehenge.ts` is the world as `Land` asks for it, `src/icefield.ts` the place and everything in it that moves or stops a ship, `src/icework.ts` the shapes of the ice, `src/icelook.ts` its
sky, sea and ice as they are drawn.

## The course
- **A place is `s` metres along, `a` to the right of the middle and some way over the sea.** `middle` in `src/icefield.ts` says where the middle is, and `WAY` is the same sum for shaders. Change both.
- **It is open.** One flies over, under, round or through, 250 m to either side, and a wind turns back whoever goes further. Nothing marks the way but what stands along it.
- **Each stretch asks for something else**: arches and the hollows of frozen waves, which fill up the boost; floes where bergs come up; walls with slabs that hang, topple and clap together; and a stretch of thin,
  clear ice with nothing to hide behind. A ring of stones is at the end.
- **Three gates, each held shut by crystals** set round a window of ice (`GATES`). What is left of a gate stays broken when the hull goes.
- **Whoever loses the hull goes on from the last of `STOPS`** in `src/icehenge.ts`, one behind each gate and one about halfway to the next. With gates alone one flew a minute and a half to get back.
- **Nothing moves without a word.** Cracks run out over the sea for 1.25 s before anything comes up, and what is about to fall shakes and sheds snow. All of it can be flown round after that, in the slowest ship.
- **What a ship runs into is what is drawn.** The ice is made as a distance field (`Mould`), which is meshed for the eye and asked for the way out (`gap`).

## The shadow
`src/kraken.ts` swims below the ship from the first ice on, ahead of it most of the time, and everything that comes up through the sea comes from it: it swims there first. It is the same body as the one
that breaks out, seen through the ice, and it is dark, so nothing down there may be darker. The `icehenge` test measures how much of the way it can be seen.

`src/breakout.ts` is the end: it waits under the ring, the ice domes and splits, and it comes up with a ship in front of it, and never under one.

## What keeps the crystals
`src/nautili.ts`: void nautiluses that swim backwards by jets. They swell before they throw a ball of ink, which hangs in the air as a stain to fly round. Rolled through, it is torn up and a ball is thrown
back. Ink opens up close to the lens, as a screen full of black is nothing one can fly in.

## What lives there
- **The reef is asleep under the ice** (`src/icereef.ts`), and that is what one is there to bring back: coral heads, shoals that scatter from the ship's shadow and the octopus alike, jellies. Near a low
  ship it wakes and shows its colours. It is real geometry under a sea one can see through.
- **The sea is drawn before everything else one can see through** (`renderOrder` −5), and what glows under it before that (−6). Later than the sea it fails the depth test and is simply gone.
- **Five leads of open water** (`OPEN`) with brash ice, where the whales come up to breathe and a ship throws spray. Elsewhere it ploughs the snow, or lights up the clear ice under it, with the same `Furrows` the desert has.
- **Penguins, seals, terns and narwhals** (`src/icefolk.ts`). Penguins look up, and dive on their bellies from whoever comes too low. Terns fly along for eight seconds and then leave: nothing may follow a ship all the time.
- **Stone turtles and marker stones** (`src/icestones.ts`) are all there is of the ones who were here before. The runes on the markers wake as a ship comes near.
- **Icicles and snow** (`src/icefall.ts`) come down from arches and waves as a ship goes under, or when it shoots them. They do no harm.

## What it costs
About 300,000 to 650,000 triangles in a picture. Icicles, penguins, coral and stones are kept in lists along the way, and only those near the ship go to the graphics chip. Draw a new kind of thing like that too.
The sea's shader counts each lead and each layer of bubbles only where there is one.

## To look at it
`node tests/frost.mjs` photographs it from fixed places (`FROST=walls,ring`, or `s:a:y:yaw:pitch:seconds` for any place), and `node tests/frostfly.mjs` while the test's pilot flies it, or films that.
