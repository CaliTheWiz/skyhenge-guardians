# Names

- The ships, their skins and both bosses were renamed on 2026-12-26, and the bosses again on 2026-12-27. Comments, classes and types use the names
  players read. **Ids are older and stay**, because saves hold them, and so do the files and fields called after one (`keeper.ts`, `game.warden`):

  | Players read | Skin | Id in code and saves | Called before, in old commits |
  | --- | --- | --- | --- |
  | Arrow | Redtail | `interceptor` | Kestrel. Its skin: Stone Falcon |
  | Hammer | Ringback | `vanguard` | Scarab. Its skin: World Turtle, and Horned Beetle before that |
  | Shadow | Nightfin | `phantom` | Manta. Its skin: Obsidian Ray |
  | Halo | Leafwing | `orrery` | Orrery. Its skin: Star Rings, Star Dragon, Starscale, and Moonwing after that |
  | Spark | Glasswing | `dragonfly` | Dragonfly. Its skin had a different body until 2026-12-27 |
  | Needle | Rubythroat | `needle` | |
  | Shard | Ninetail, a nine-tailed fox | `shard` | |
  | Sky Dragon | | `keeper` | Gatekeeper, Stone Serpent, and for a day Sky Guardian |
  | Void Titan | | `warden` | Aether Warden, Sky Titan |

- A name players read lives in one place: `name` and `relic` in `CHASSIS_CONFIGS`, and `BOSS`, both in
  `src/config.ts`. `index.html`, the manifest and the README repeat the boss names in plain text. Nothing saved holds a
  name, so a rename never touches saves.
- Enemies, moves, bombs and the target scores kept their names, with one exception: the Arrow's boost was Stoop, a falcon's
  word, and is now Dive. Its handling is still `trait: 'stoop'` in the code.
