# Traps

- **Old names in saves.** The game was first called Aether Drift, then Skyhenge Warriors until 2026-12-27, when the
  repo and the address changed too. The old address is gone for good and has no forwarding page. Browsers keep saves for the whole of
  the host, so they carried over; an iPhone home screen icon has its own and starts afresh. `src/carry.ts` moves old saves over, and must be imported
  before anything reads one. Ship ids (`interceptor`, `vanguard`, `phantom`) are older names still. Scores and
  unlocked skins store the ids, so don't rename them (see [Names](names.md)). Saved keys start with `skyhenge-`.
- **Old times are still read.** There is no leaderboard any more, but what it kept stays in the browser and still proves things: `skyhenge-best`, or `skyhenge-ghost-4` before that, says that Save 1 has beaten
  Skyhenge (`oldClear`), and `skyhenge-board` which skins it won (`oldWinners`). Leave those in: someone may not have opened the game since.
- **The icon opens `index.html`, not the bare folder.** After the rename, GitHub kept serving an old 404 at the folder address
  and broke home screen icons. `public/sw.js` also falls back to its saved copy when the host answers with an error.
- **Shaders can be built twice.** `prepare()` compiles them for the off-screen target the game draws into. Compiling for the
  screen as well nearly doubled the work (140 instead of 78). The `play` test prints the count.
- **A shader left for the first draw makes everything wait.** The browser builds shaders side by side while the loading bar runs, but one that nothing asked for by
  then is built alone, with the page standing still. `others()` in `src/main.ts` asks for the ones no material in the scene brings along: shadows, the sun shafts and
  the glow. A new pass should be added to it.
- **To make loading quicker, look at what is worked out twice.** The volcano had made it a tenth slower. What won that back: noise that keeps the
  random numbers on its whole points (`noise2`), surfaces painted a whole tile at a time (`octaves` in `src/textures.ts`), and paths that ask for the ground only where something is
  near. Such a change must leave every shape as it was: compare the vertices of the whole scene before and after, since one number off moves things.
  Sending off the shaders while the ships were still being made was tried and gained nothing.
- **The loading screen can hide things.** It once covered error messages and swallowed taps while it faded. `#fail` must sit on
  top of it, and it must let taps through.
- **iPhone height is smaller than it looks.** Sideways in Safari leaves about 330 px, and the notch takes 59 px off each side.
  Use `--t --r --b --l` near screen edges.
- **The map depends on the order random numbers are drawn.** `WorldBuilder` places everything from one seeded generator, so one
  extra or missing draw while building scenery moves every island after it. The patina path keeps drawing the numbers it no
  longer uses for exactly this reason.
- **What follows a bolt isn't told when the bolt ends.** Rock, barrels and shells stop a bolt by setting its `life` to 0 and say nothing to whoever draws a trail for it, so a trail has to look for itself
  whether its bolt is still flying, and still its own, as `Quills.update` does. And bolts, bombs and shots of every kind move in fixed steps, which stop with the ship: what is in the air when it is lost is put out
  then (`adrift` in `src/main.ts`), or it would hang there behind the summary. The `spent` test tries all of it.
- **One lamp fewer is every shader again.** A picture taken aside that hides something carrying a light, such as the ship with its
  lamp, is drawn with fewer lights than the game, and everything in it needs a new shader, built with the game standing still. The
  mirage in the den did that on every arrival in the desert, for seconds on some machines. Hide what is round the lamp, never the
  lamp; `passage` counts the shaders built on arrival.
- **Patina shaders are shared by key.** `patinaMaterial` compiles one program per key (`still`, `fade`, `mesh`, `prop`,
  `crystal`), not per material. A new key is a new program on every phone.
- **A broken shader says nothing.** The build drops every `console` call, three.js's own included, so a shader that doesn't compile
  just leaves its thing out of the picture. One clash of names made every billow vanish, and nothing reported it. Compare
  pictures from before and after a change to a shader. three.js already uses short names such as `im` in its own.
- **A patina material expects vertex colours.** Pass `vertexColors: false` for a mesh that has none, or it draws black.
- **One bad pixel can black out a phone.** The glow pass spreads every pixel over the whole screen. Turned to a rare angle, a
  ship's canopy caught the sun so squarely that the light came out tens of thousands of times too bright, then as no number
  at all. A computer drew a flash with a dark dot in it; an iPhone's graphics may pass such a pixel on, which turns the whole
  picture black. So the sun's reflection is capped on every lit material (`GLINT` in `src/patina.ts`), and the passes
  that spread light read the picture through `sane` (`src/post.ts`). A new pass that blurs or gathers light needs it too.
  - **Values run past their ends along a facet's rim.** Edges are smoothed by drawing partly outside the triangle, so a value
    that is 0 to 1 at the corners can arrive far outside that range when the facet is nearly edge on. Clamp it before raising
    it to a power: the engine flames flashed for want of it, and thin sheets of light left black threads on an iPhone, round
    the lava tunnels' walls and round a piece of the mirror. A computer hides this, since it mostly makes 0 of such a power.
    Two nets catch what is missed (`src/post.ts`): every power in a shader is taken of the size of a number, without its
    sign, and a point that is no number at all is filled in from its neighbours before it is shown.
- **One bad corner in a shape can black out the menu.** The last ring of the star dragon's tail sat a hair past the tip, where
  its thickness was a power of a number below zero, which is no number at all. The skin drew almost as it should, but the menu
  measures a ship before it lets it turn, so the camera was sent nowhere and only the buttons were left. Keep what goes
  into a power at zero or above. `spin` checks every corner of every shape, and a comparison with "not a number" is always
  false, so write tests to pass on a good value, not to fail on a bad one.
- **A spark with no speed was not drawn.** Sparks are stretched along the way they move, and one standing still had no
  direction, so it vanished. That hid the flankers' wing threads from the day they were written. Fixed in `VFXPool.update`.
- **A rhythm is counted up, never the clock times a rate that changes.** The ray skin's wing beat was `time * (rate that
  follows speed)`, so every change of speed threw the wings to a new place in their stroke, worse the longer the game had
  been open. It showed as a flutter once the Shadow began to glide. Add `dt * rate` to a counter each frame instead. It came back in a shader, where
  trees shook as a ship came near: there is no counter there, so the rate must be a fixed number, and only how far a thing moves may change.
- **An angle worked out per corner breaks where it wraps.** `atan` jumps from one end of its range to the other inside one
  strip of a cylinder, and the whole pattern gets squeezed into that strip as a hard vertical line. Pass the direction
  along and take the angle in the fragment shader, as `draftMaterial` does.
- **Drawing is batched.** Repeated objects go through `PropBatch` in `src/world.ts`, and shots, sparks and pickups are pooled.
  Create objects once and reuse them, or phones stutter.
- **GitHub Pages ignores `public/_headers`.** It only does something on hosts such as Netlify or Cloudflare Pages.
- **`minify: 'esbuild'`** in `vite.config.ts` is an option Vite has marked as deprecated, so a major Vite update may need it
  changed.
