# Controls

## Phone controls

What works now came from trying three other schemes. Don't bring these back:

| Tried | Why it went |
| --- | --- |
| Dragging the screen to look, with auto-fire | The right thumb was busy with the camera, so it couldn't fight |
| The ship flies itself and the left stick steers its nose | There was no way to stop or control speed |
| A STOP button added to that | Dropped after a try. Letting go of the stick now stops the ship instead |

Now the left stick moves the ship: push further to go faster, let go to stop. FIRE shoots while held and aims when the same
thumb slides. BOOST aims the same way, and a quick tap does the ship's special move. Empty space on the right turns the view
without shooting, and a small faint stick waits there, in the gap above FIRE, because nothing else showed a new player that
the right thumb steers the view. It is the same stick that follows the thumb, so there is never a second one. It has no word
on it, and it stays dimmer than everything that can be pressed. The cost is that one thumb can't hold FIRE and BOOST
together. BOMB is aimed the same way, by sliding the finger that holds it. What a freed boss lent has a button of its own, in gold, once there is
something for it. It is right over FIRE, where the thumb already is, and the faint stick waits in the empty space above it instead: a stick
that only says that the thumb has a job can be further off than a button that has to be hit in a fight. It never goes away for it.
In Plane the lever has that place and is too tall to share it, so upright the button is over BOMB, and sideways past BOMB. One press does all of it. While FIRE is held, the view drifts gently onto a target; that is aim help, not auto-fire.

The thumbs are in the same places on every ship. What changes from ship to ship is how the ship answers the left stick (see
Ships below). Whatever a ship does, it must stop by itself when the stick is let go; `flight` checks every ship, picking each
from the menu with a real tap.

**Fingers are read from touch events, not pointer events.** A phone's browser sometimes never reports that a finger lifted. With
pointer events, which tell of one finger at a time, that left the left stick frozen and FIRE shooting, new touches were ignored,
and even a pause only cured it until the next tap on FIRE. Every touch event lists all the fingers on the glass, so
`bindFingers` in `src/touch.ts` checks what is held against that list each time, and whatever is missing has lifted. If the lift
itself goes unreported, the next touch anywhere puts it right. FIRE and BOOST have no memory of their own: they are held while a
finger in `held` is on them. Pointer events still work the same controls for a mouse or a pen. `touch` loses events on purpose, in every ship.

## The Plane controls

A second set of controls, an optional setting (`src/helm.ts`, numbers in `PLANE` in `src/config.ts`).
Classic is the default and what the game is built around, and none of this runs while it is on. The main menu has a row for it that names the style in use, because nobody
looks for this in the settings before they have flown; it opens a page (`pStyle`) with a line on how each one flies. The pause screen and the settings have the same switch.

- **One thumb flies and the other fights.** With Classic each thumb does half the flying, and on a phone the right one also has every button. Here the
  left stick turns the ship, up is up, and the right thumb never has to steer.
- **Sideways banks and turns together.** A stick that only rolled the ship would need a second push to turn, which is a lot to ask of a thumb.
- **Speed is a lever that stays where it is put**, and all the way down is a hover. So the ship flies on with no thumb on the glass. The rule for Classic,
  that a ship stops when the stick is let go, is not met here on purpose. Both ends of the lever catch it.
  It stands over FIRE at the right edge: the left thumb is busy steering all the time, the right one only when there is something to shoot. A finger belongs to what it came
  down on until it lifts, so pulling the lever down past FIRE doesn't shoot, and a landing just beside it (`#lever u`) takes the lever and is no dodge. Its name is on the handle, where it needs no room.
  A run starts at a hover, so that nobody is flown into a wall before they have found it.
- **Sliding FIRE, BOOST or BOMB leans the view off the way the ship flies**, a little way, and it comes back afterwards. If it turned the ship, both thumbs would be steering.
  Past the edge of that lean the ship comes round too, and in a hover it always does, which makes a hover the steady place to aim from.
- **A swipe on the empty right side dodges that way**: the ship's own Space move, thrown to that side (`trick` with `to`). It may begin on the ship itself, even
  left of the middle, while the other thumb flies. A slow slide there still looks round. The push of it (`hop`) is added on top of whatever the ship is doing, as the wind is,
  because some ships would swallow it otherwise. It comes back in 55% of the usual time (`again`): with no sliding sideways or backing up it is the only way
  out of a shot's path, and at the usual pace the test pilot lost to the Void Titan in the Shard and the Needle.
- **A held bomb locks on** to what the crosshair has rested on for a moment, and keeps it while you look elsewhere. Stored charges still make it bigger, and a quick tap still
  throws it straight. Only one thing is marked and only while the button is held, since the screen has to stay clear.
- **A nose left a hair off level comes level.** Unattended, it would sink into the lava a minute later. A climb or a dive that was meant is left alone.
- **Each ship keeps its nature in how it turns**: the Hammer is slow round and skids, the Shadow drifts wide, the Halo swings out, the Spark turns on the spot. Slides to the side and
  backing up are gone, so the Halo and the Needle keep a part of theirs inside the turn (`slide`), and the Shard snaps shut when the lever comes down.
- **The tutorial is the same one.** Only the lines for flying, looking round, bombs and, on a phone, sending a shot back have other words (`plane` in `LESSONS`). The help that turns a lost player to what is
  next waits for the stick there, because with the lever up it would fly the ship on by itself.
- **The lists of controls** in the menus change with the setting: `data-plane` on a line in `index.html` holds its other words.

## Controllers

`src/pad.ts` holds nearly all of it. The sticks and triggers do what the thumbs do on a phone, through the same function
(`drive` in `src/touch.ts`), so a change to how thumbs steer or aim changes controllers too: the same speeds, the same gentle
pull onto a target while firing.

- **Everything done while aiming is on a trigger, a shoulder button or a stick click**, so the right thumb never has to leave the
  stick in a fight. A and B, up and down, are for flying about.
- **Unlike on a phone, FIRE and boost work together**, because they have a finger each. The ship's move has its own button too, so
  it happens whenever it is pressed, as with Space, and not only when a shot is close.
- **Whatever was touched last is in charge.** While that is the controller, `body` has the class `pad`, the thumb controls are off
  and the mouse isn't asked for. A key, a click, a finger or a firm move of the mouse takes it back. Words that differ are in
  spans marked `mouse`, `thumb` and `padded`.
- **Menus are not listed anywhere.** `choices` finds the buttons on the screen that is up and `go` picks the nearest one in the
  direction pushed. A new screen works by itself if it is made of real buttons. `pad` checks that each one can be reached.
- **On a menu, the first press after using something else only shows what is selected.** Otherwise waking the controller with A would
  start a run. The first screen is the exception: it asks for any button, so any button opens the menu.
- **The arrow keys and WASD walk the menus by the same two functions**, so a page that works with a controller works with keys.
- **A press is used up by whatever answered it**, so the A that launches doesn't also climb. The end screen ignores presses for most
  of a second, because a run usually ends with buttons being hammered.
- **Losing the controller pauses the run.** They run flat and go to sleep.
- **A controller alone can't switch sound on** in most browsers: only a key, click or tap counts. A run that starts silent says so for a
  few seconds. `unlock` in `src/audio.ts` tries first with an empty audio context, because sounds sent to one that is still
  waiting would all play at once when it starts.
- **There is no setting that flips up and down.** Up is up on every way of playing, so the pause screen has one less thing on it.
- Only the browser's `standard` layout is read. Other controllers number their buttons and sticks at random.
- The tests can't say how it feels in the hand, or whether a particular controller and browser agree.

## Over the top

Pushing the view up or down never stops: past straight up a ship goes over on its back and round again (`src/loop.ts`, numbers in `LOOP` in `src/config.ts`).
It used to stop a few degrees short of straight up and down, so facing something behind and above meant turning all the way round first.

- **Turning is the same at every angle.** What you look at moves exactly the way the stick is pushed, at the same pace, wherever it points (`turnBy`). Sideways used to turn round
  the world's upright, with another way of turning close to straight up. That slowed sideways down the steeper the view was, and a slanted push never got past about 75°: it went
  round and round there. A thumb hardly ever pushes dead straight, so that was a wall. Don't add a height at which turning changes.
- **The horizon is held level while flying level, and less and less toward straight up and down** (`hold`). It is only a roll about the crosshair, so it never slows a turn.
- **The stick is read as a whole**, not one axis at a time. With a dead middle and a curve on each axis, a slanted push was bent toward the nearest of up, down, left and right.
  Up and down are nearly as quick as sideways for the same reason.
- **Turning softens with a target in sight only while the stick is pushed part of the way.** A full push means to turn, and used to stick as the crosshair crossed an enemy.
- **Let go and the ship rolls the right way up**, about the crosshair, so whatever you were aiming at stays there. Upside down it waits longer (`rest`), or lifting the thumb to push
  again in the middle of a loop would roll it. Half a loop is therefore a quick way to turn round, and nobody is left hanging upside down. Nothing rolls while the view is being
  turned, as that would bend the turn away from the thumb. Only a small tilt goes during a turn to the side. Rolling much quicker than `roll` whips the world round.
- **Left, right and up are always those of the picture**, upside down too, for the view, the ship and the dodges. Only the height keys and the wind mean the real up and down.
- `yaw` and `pitch` stay within straight up and straight down, so aiming at a thing works as it always did. The third angle is `over`, half a turn being upside down.
  At the top `yaw` jumps to the opposite side while the ship hardly turns. Whatever follows `yaw` a moment late has to take that jump at once: it is handed on as `slip`.
- **The lens hangs under the ship when it is upside down**, so low over the ground it is drawn up level with it (`squeeze`), or it would be pushed into the hull.
- Anything that puts the view somewhere new calls `rig.upright()`.

## Keeping your bearings

In free flight it is easy to lose track of which way is up and where to go next, mostly on a phone. Two aids, both small on
purpose:

- **A faint level line beside the crosshair.** It sinks as you look up and climbs as you look down. It is a gauge, not a true
  horizon: a true one leaves the screen after about ten degrees. It stops short of the messages above the crosshair.
- **Two quick taps on the empty space to the right, or T, turn the view to the nearest thing that still needs breaking**.
  Again while still looking at it moves on to the next nearest. Only taps that start on empty space count, so FIRE, BOOST and
  BOMB keep theirs, and a touch that slides or lingers is aiming.
  It turns the view and nothing else: it never moves the ship or fires.
- **No distances and no arrows on the screen.** There used to be a pink pointer round the crosshair with the range in meters
  and arrows for higher and lower, and an orange arrow for a shot coming from out of view. They crowded the one part of
  a small screen that has to stay clear. What to break next is found with the double tap or T, and a shot on its way still
  has its ring round the ship and its sound. Don't add a marker, a range or a compass to solve a problem of finding things;
  make the thing itself easier to see.
