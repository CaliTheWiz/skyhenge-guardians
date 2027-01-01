# Working on Skyhenge Guardians

A 3D flying action game for the browser: strict TypeScript, Three.js, Vite. Read `README.md` for how to run it and where things
are. This page holds the rules. Why the game is the way it is, and what has been tried and dropped, is in `docs/`, a page for each part of it.

This repo is public. Keep names, email addresses, local paths, keys and private links out of it. Give the reason for a
decision, never who asked for it or what they said, here and in code comments, commit messages and pull requests.

## Rules

- **Pushing to `main` updates the live game**, so don't, and don't merge into it either. A finished pull request gets the label `next build` and goes live with the others: see
  [docs/going-live.md](docs/going-live.md).
- **Don't rename the repo again.** Shared links and home screen icons point at its address, and all break.
- **Every change must work with mouse and keyboard and on an iPhone**, upright and sideways, with nothing overlapping or off
  screen. **Everything must also work with a controller alone**, menus included.
- **Keep loading fast.** Everything is generated in code: no image, model, font or sound files from elsewhere, and
  nothing loaded from other sites.
- **Scores stay on the player's device.** No accounts, no server, no online leaderboard.
- **New ships, enemies and bosses are carved stone, gold and runes.** Generic spaceships and plain machines don't fit.
- **Every attack and ability has a look and a sound of its own.** No two ships share an effect for a gun, a bomb, a Space
  move or a boost, and no two enemies share one for an attack. A new ship, enemy or boss gets new ones: you should be able
  to tell what it is with the sound off, and again with your eyes shut. That means a different shape, motion and ending.
  A different colour alone is not a different effect: check new ones in black and white with `npm test -- effects`. The list
  of who owns what is under [Effects](docs/effects.md#effects); add to it.
- Say plainly what wasn't tested on a real phone. The tests only imitate one.

## Read before you change something

Read the page for what you are about to change, and [docs/traps.md](docs/traps.md) before touching shaders, saves or how things load. The others can wait.

| Page | Read it before changing |
| --- | --- |
| [docs/going-live.md](docs/going-live.md) | anything, once it is finished: how it gets into the next build, and how that goes live |
| [docs/testing.md](docs/testing.md) | running or writing a test, or filming a before and after |
| [docs/story.md](docs/story.md) | any words players read, the opening, the ending |
| [docs/controls.md](docs/controls.md) | thumbs, keys, mouse, controllers, the camera, anything that helps a player know which way they face |
| [docs/runs.md](docs/runs.md) | how a run goes from start to end, the lava tunnel and its lessons, what is saved |
| [docs/home.md](docs/home.md) | home, portals, what wins which ship or skin, runes, the forge |
| [docs/skyhenge.md](docs/skyhenge.md) | the first world: lava, water, clouds, the volcano and its vents, the edges of the map |
| [docs/warren.md](docs/warren.md) | the hidden tunnels under the lava at home, their walls, and the room with the Arrow's skin |
| [docs/worlds.md](docs/worlds.md) | adding a world, or anything that every world has to do |
| [docs/sandhenge.md](docs/sandhenge.md) | the desert: its race, crystals and scorpion |
| [docs/free-desert.md](docs/free-desert.md) | the desert after that: the oasis, the five wells, the cage in the den, the freed scorpion |
| [docs/desert-scenery.md](docs/desert-scenery.md) | what stands and lies in the desert: ships, pyramids, bones, statues, buildings, ruins |
| [docs/starhenge.md](docs/starhenge.md) | space: flying round worlds, their air, the Void Whale, what is left after it |
| [docs/icehenge.md](docs/icehenge.md) | the frozen sea: its course, the octopus that hunts there, the dives under the ice, the reef, what is not built yet |
| [docs/fox.md](docs/fox.md) | the fox at home, the chase and the fight in the wood |
| [docs/bosses.md](docs/bosses.md) | the Sky Dragon, the Void Titan, and how enemies and crystals look |
| [docs/ships.md](docs/ships.md) | how a ship flies, looks or moves, its skin, or a new ship |
| [docs/effects.md](docs/effects.md) | any shot, bomb, trail, pickup, ring or sound |
| [docs/music.md](docs/music.md) | a tune, an instrument, or which tune plays where |
| [docs/graphics.md](docs/graphics.md) | lighting, materials, shaders, what a phone can draw |
| [docs/ground.md](docs/ground.md) | rock, sand, grass, trees, water, lava, clouds or tornadoes: how they are made and what they may not move |
| [docs/hulls.md](docs/hulls.md) | what ships, enemies, fire and smoke are made of, close up |
| [docs/screens.md](docs/screens.md) | menus, gauges, messages, lettering |
| [docs/names.md](docs/names.md) | a name in the code you do not recognise, or renaming anything |
| [docs/traps.md](docs/traps.md) | shaders, materials, saves, loading, or a bug that makes no sense |

- **The ids of ships and bosses are older than their names** and stay, because saves hold them: `interceptor` is the Arrow, for instance. The table is in [docs/names.md](docs/names.md).
- `npm test` runs everything and takes long. While you work, `npm test -- changed` runs the tests of the files you changed, or name them, such as `npm test -- layout touch`: the list is in
  [docs/testing.md](docs/testing.md). GitHub does the same on every pull request, and runs all of them before anything goes live.

## Writing things down

- Something the code can't tell goes on the page it belongs to: a decision and its reason, or a trap. Change the line that is there rather than add a second one, and take out what is no longer true.
- A new world or boss gets a page of its own, and a line in the table above. A new file in `src/` gets a line in `README.md` and a place in `tests/picks.mjs`, a new test one in [docs/testing.md](docs/testing.md) and there.
- This page is read before every piece of work, so keep it short. Only a rule for the whole game belongs here.
