# Music

`src/tracks.ts` has the tunes, written down as text, `src/instruments.ts` what they are played on, and `src/score.ts` plays them. `tune` in `src/main.ts` says
which one belongs where you are.

- **Every area has a tune of its own.** One used to play everywhere, with other chords for the bosses. As with the places themselves, new chords on the same instruments
  wouldn't count: each has its own pace, time, scale and lead instrument. A new world gets new ones.

  | Tune | Where | Time | Scale | What leads |
  | --- | --- | --- | --- | --- |
  | `title` | The menus | 4 | B minor | One horn alone, then brass with everything behind it |
  | `home` | Home, and the end of every win | 3 | D major | Flute, then a viol |
  | `tunnel` | The way out of the volcano, from the waking on, and Skyhenge under the clouds | 4 | B minor, with a C in it | Bars of stone, over a heartbeat |
  | `warren` | The tunnels under home | 4, slow | B minor | Bars of stone |
  | `dragon` | The Sky Dragon | 12, in threes | D minor | Choir over drums: a lament, because it is a prisoner |
  | `islands` | Skyhenge over the clouds | 4 | D major | Horns, the theme in full |
  | `titan` | The Void Titan | 4, drums at half pace | D minor | Horn and organ |
  | `desert` | Before the race, and the crystals after it | 4, slow | D hijaz | Lute, with a reed that answers |
  | `race` | The race | 4, fast | D hijaz | Lute over hand drums |
  | `scorpion` | The chase and the den | 7 | D hijaz | Low strings, and a rattle |
  | `hunt` | Starhenge, until the whale swallows you | 10, as 3 3 2 2 | D with a raised fourth | The whale, then horns |
  | `belly` | Inside the whale | 3 | D minor, leaning on E flat | Organ, and a heart for a drum |
  | `collapse` | The race from the black hole | 4, the fastest | From B minor upward, a step in every bar | Horn, and the whale under it |
  | `deep` | Starhenge with the whale free | 12, slow | D with a raised fourth | The whale, and another that answers |
  | `icehenge` | Icehenge's course, under the ice too | 4, in threes against the beat | F# with the half step over it | Low strings that never stop, struck iron, horns that call in half steps |
  | `kraken` | From when the octopus breaks out | 4, fast | C with the half step over it | Stone and a few low steps, then horns; another part with every step of heat |
  | `reef` | For the sea once it is thawed. Not played anywhere yet | 4, slow | F major | Steel pan, a strummed string on the off beat, bars of wood |
  | `wood` | The fox's wood | 5, slow | E, five notes and a few more | Plucked strings and silence |
  | `fox` | The Ninetail | 4, fast | The same | The wood's tune at a run, and a flute |

- **One theme holds Skyhenge together** (`THEME`): A D E F#. It wakes up on the menu, whole over the islands, in the minor for the Titan and a waltz
  at home. The void's other places and the wood don't have it.
- **The menu says what the game is about: the last guardian wakes, and gets up anyway.** One horn has four rising notes to itself, in the minor, over something very large. A heart starts to
  beat, strings start to run, and after half a minute the drums fall in and the same four notes are the theme. Then it sinks back to the horn, because people sit in a menu for a while.
- **Keep to the whole scale, half steps included.** Five notes on a plucked string over big drums bring a real part of the world to mind, which Skyhenge isn't.
- **The way out of the volcano is an escape**, so its low string and its heartbeat play from the first bar and wait for nothing, even while the ship hardly moves. It goes on without a break into the canyon over the lava, where the
  drums and running notes join it and stay (`tune` gives it a least there): there is a Dragon in chains and a floor that kills, and a tune that rested whenever the ship slowed down
  made that a pleasant place. The tunnels under home
  are for looking round in, and have the same tune at rest.
- **The whale has a voice of its own** (`whale`), which slides up into every note from far below. Its call is a fifth up and then half a tone back: only that during the hunt, the whole song
  once it is free.
- **It follows how you fly.** `heat` comes from speed and Flow, and a part comes in at its `at`. The boss fights, the race and the crystals have a least (`tune`), so the drums never drop out there.
- **Skyhenge's tunes stay in D**, because the speed rings, Flow and the fanfare chime in D.
- **Notes are recordings the game makes itself**: a string is a burst of noise going round a loop, a choir is a smear round each overtone turned into sound at once. Playing one back
  costs next to nothing, so a phone can have a dozen instruments. They are made one in each frame while the tune before goes on, and dropped when a tune no longer needs them.
- **Drums are heard on a phone by their slap and upper notes.** Its speaker can't play the lowest at all; mixed by headphones, all drums vanish there.
- **Icehenge's three tunes are one story**: no warm note in the first and no rest in it either, since something is after you; the fight starts small so that it has somewhere to go; and the reef
  is in no hurry at all. The course's tune presses harder while the octopus is near (`dread` in `src/stalker.ts`) and as the ship freezes.
- **Loudness is weighed for a phone's speaker**, tune against tune and part against part: the lead on top, chords 6 to 8 dB under it. The menus, home and the wood are the quietest.
  Nothing plays high notes for long.
- `music` in the list of tests leaves a recording of each. They were checked by measuring, not by ear.
