# Names

- The ships, their skins and both bosses were renamed on 2026-12-26, and the bosses again on 2026-12-27: the Sky Dragon was
  the Stone Serpent and then, for a day, the Sky Guardian. The Void Titan was the Sky Titan. This guide uses the new names. **Comments and
  identifiers in the code still use the old ones**, and the ids in saves are older again, so look a name up here:

  | Players read | Skin | In code comments | Id in code and saves | Skin was |
  | --- | --- | --- | --- | --- |
  | Arrow | Redtail | Kestrel | `interceptor` | Stone Falcon |
  | Hammer | Ringback | Scarab | `vanguard` | World Turtle, and Horned Beetle before that |
  | Shadow | Nightfin | Manta | `phantom` | Obsidian Ray |
  | Halo | Starscale | Orrery | `orrery` | Star Dragon, and Star Rings before that |
  | Spark | Glasswing | Dragonfly | `dragonfly` | Glasswing, with a different body until 2026-12-27 |
  | Needle | Rubythroat | Needle | `needle` | New on 2026-12-27 |
  | Shard | Ninetail, a nine-tailed fox | Shard | `shard` | New on 2026-12-28 |
  | Sky Dragon | | Gatekeeper, the serpent (a few names in the code still say so) | `keeper` | |
  | Void Titan | | Aether Warden, Warden | `warden` | |

- A name players read lives in one place: `name`, `relic` and `tip` in `CHASSIS_CONFIGS`, and `BOSS`, both in
  `src/config.ts`. `index.html`, the manifest and the README repeat the boss names in plain text. Nothing saved holds a
  name, so a rename never touches saves.
- Enemies, moves, bombs and the target scores kept their names, with one exception: the Arrow's boost was Stoop, a falcon's
  word, and is now Dive. Its handling is still `trait: 'stoop'` in the code.
