# Lighting and speed

## Lighting and materials

- Big games make lighting and textures sit together by treating every surface the same way, so every lit thing goes through
  one shader (`src/patina.ts`): islands, canyon, ruins, ships, enemies and both bosses.
- What it adds, all from `src/bake.ts` and `src/patina.ts`: shade baked into creases and under whatever stands on the ground,
  one shared stone, gold and rune material, worn edges with grime in the hollows, and light that travels (warm bounce off
  sunlit ground, rune glow on the stone around it, lava light on the canyon rock).
- It is worked out once while the game loads, not every frame, because phones can't afford it live. That is why the sun doesn't
  move. Each island gets one small flat map (shade, ground height, bounce, rune glow), all packed into a single texture; the
  canyon floor is one more map whose glow is the lava. A ship's own creases are baked the first time it is flown, so loading
  pays for one ship.
- The picture after the 3D is drawn: sun shafts (`src/post.ts`), glow, then one grade pass in `src/main.ts` (speed blur, the
  blur of a turning camera, sharpening, colour and a film curve), then Khronos Neutral tone mapping. Neutral replaced the
  filmic curve because that one washed colours out near white; lava was made yellower to keep it looking hot.
- **Lighter on phones, on purpose:** sun shafts use fewer samples in a smaller buffer, turn blur is shorter with fewer samples, and
  edges are smoothed with 2 samples, not 4 (see [Speed and the graphics setting](#speed-and-the-graphics-setting)).
- **Left out, on purpose:** screen-space reflections, a temporal anti-aliasing pass, and blur for each moving object. All
  three need a depth or motion buffer drawn beside the picture, which could not be checked on a real iPhone and costs most
  there. Reflections come from the game's own sky instead, and edges from multisampling plus sharpening.
- Enemies and the Void Titan wear dark stone with gold showing where edges have rubbed through. How much gold
  is one number (`under`) in `src/patina.ts`: `REGAL` for them, `OBSIDIAN` for other dark stone. `REGAL` also has `gild`, which
  keeps gold gold under the violet sky of the last fight, where it otherwise turns red, and stops big flat faces from
  flashing like mirrors.
- What it costs is in the pull request that added it. None of it has been measured on a real phone.
- **Light runs smoothly over a shape, and only its steep edges are cut** (`src/smooth.ts`). Every model used to be lit one triangle at
  a time, so hulls, rocks, trees and clouds showed the flat plates they are made of.
  - `soften` averages the ways triangles face where they meet at less than 52 degrees (`CRISP`). That number lies between a
    seven-sided column, which is meant to be round, and a six-sided one, which is a crystal or a basalt prism. Raise it for one
    part with `sharp` in `add`, or `crisp` on the batch: trees and masks have higher ones. Worn edges use the same limit.
  - Each triangle also has a slightly different brightness, by chance. That is evened out over the same corners, or the plates
    would still show.
  - `roundOut` then rounds the outline: it splits edges that belong to a curve and moves the middle out. Flat plates cost
    nothing. Switch it on with `round` on a batch. **Never for the ground**, which ships and shots meet where it was first built.
    The runes on ruins would sink into a rounded wall, so ruins only have their light smoothed.
  - The Titan's armour plates are drawn from outlines, and `curved` in `src/titan.ts` rounds the gentle corners of those.
  - **What is cut like a gem stays cut**: the pink crystals, the basalt columns, claws, spikes and blades.
  - The clouds move in their shader, so they work out which way they face there as well.
  - A mirrored copy in a batch drawn on both sides shows its fronts as backs. `patina.ts` turns its light round again; without that,
    one wing of the flanker was lit from the wrong side.
  - It costs 7 to 12% more triangles and no more draws. Rounder balls for the billows took that to 24%, so they kept
    their outline.
- **Every rune comes from one set, in `src/runes.ts`**, so that they belong together wherever they are. `carved` cuts one, `inscribe` a line of them, and `runePage` with `glRunes` draws them in a shader. What is
  cut where is in `src/carvings.ts`; nothing makes up strokes of its own.
- A change to the look has to be obvious in before and after pictures taken from the same spot at phone size. Recolouring
  alone is not enough, and nor are changes too subtle to see on a phone.

## Speed and the graphics setting

- **Skip what can't be seen before making anything look worse.** The whole world used to be sent to the graphics chip for every
  picture, some 840,000 triangles, most of them behind the player or on the far side of the clouds. `src/sight.ts` now decides
  what the lens can see, and between a third and four fifths of the triangles are skipped with no change to the picture.
  - Things are skipped in pieces: scenery is cut into blocks (`quarry`), grass, banners and billows into patches, the cloud sea into
    tiles, and props are checked one by one (`PropBatch.sync`). Smaller pieces skip more but cost more draws, which
    phones are slow at too. Don't cut finer without checking both in `tests/speed.mjs`.
  - **The clouds hide a lot.** While they are shut nothing above shows from below, and once open only what lines up with an
    opening does (`clear`).
  - Something out of the picture may still throw a shadow into it, so shadows are checked on their own.
  - Err toward drawing. `graphics` draws the same moments with nothing skipped and fails if a point differs.
  - A prop whose shader moves its corners is always drawn. If yours only colours, `userData.holds` on its material lets it be skipped.
- **Costly things that others hide are drawn last**: the cloud sea and then the sky, so only what shows of them is worked out.
- **Glow and sun shafts are added in the last pass** (`Finish` in `src/post.ts`), not blended back over the picture one at a time.
- Blasts and muzzle flashes are lights that are dark most of the time. Surfaces skip a light that doesn't reach them.
- **Four settings: Auto, Low, Medium and High** (`GRAPHICS` in `src/config.ts`), on the pause screen and at the top of the settings.
  Auto is what a new player gets. On a phone it starts at Medium and steps down to Low if the game runs slowly for three
  seconds at a time. It never steps up to High by itself, because a browser can't tell how much a phone has to spare.
  **A setting the player picked is never changed for them.**
- Low halves the points drawn and thins grass, sparks and smoke. It never removes anything you fight, steer by or are warned by.
- Speed on a real phone has to be judged on one: heat and battery saving slow it down, and no test here can show that.
  So the preview (`tools/preview.mjs`) records it (`tools/recorder.js`): frame times by place, the worst seconds and hitches,
  and what was on screen then. The live game has none of this. A published preview that declares `db` keeps the report itself,
  in `speed/`; otherwise "Speed report" on the pause screen gives it to copy. Safari can't time the graphics chip, so for a
  long frame with little code time in it the report also says whether the page was held by something else, and whether the
  chip was still drawing the picture before.
