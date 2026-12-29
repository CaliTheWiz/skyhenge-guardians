# Music

`src/tracks.ts` has the tunes, written down as text, `src/instruments.ts` what they are played on, and `src/score.ts` plays them. `tune` in `src/main.ts` says
which one belongs where you are.

- **Every area has a tune of its own.** One used to play everywhere, with other chords for the bosses. As with the places themselves, new chords on the same instruments
  wouldn't count: each has its own pace, time, scale and lead instrument. A new world gets new ones.

  | Tune | Where | Time | Scale | What leads |
  | --- | --- | --- | --- | --- |
  | `title` | The menus | 4, slow | D major | Bell over a harp |
  | `home` | Home, and the end of every win | 3 | D major | Flute, then a viol |
  | `tunnel` | The way out of the volcano | 4, slow | B minor | Bars of stone |
  | `canyon` | Skyhenge under the clouds | 4 | D major | Horn, over the running notes of the game's first tune |
  | `dragon` | The Sky Dragon | 12, in threes | D minor | Choir over drums: a lament, because it is a prisoner |
  | `islands` | Skyhenge over the clouds | 4 | D major | Horns, the theme in full |
  | `titan` | The Void Titan | 4, drums at half pace | D minor | Horn and organ |
  | `desert` | Before the race, and the crystals after it | 4, slow | D hijaz | Lute, with a reed that answers |
  | `race` | The race | 4, fast | D hijaz | Lute over hand drums |
  | `scorpion` | The chase and the den | 7 | D hijaz | Low strings, and a rattle |
  | `wood` | The fox's wood | 5, slow | E, five notes and a few more | Plucked strings and silence |
  | `fox` | The Ninetail | 4, fast | The same | The wood's tune at a run, and a flute |

- **One theme holds Skyhenge together** (`THEME`): A D E F#. It is slow on the menu, in the canyon only its first notes, whole over the islands, in the minor for the Titan and a waltz
  at home. The void's other places and the wood don't have it.
- **It follows how you fly.** `heat` comes from speed and Flow, and a part comes in at its `at`. The boss fights, the race and the crystals have a least (`tune`), so the drums never drop out there.
- **Skyhenge's tunes stay in D**, because the speed rings, Flow and the fanfare chime in D.
- **Notes are recordings the game makes itself**: a string is a burst of noise going round a loop, a choir is a smear round each overtone turned into sound at once. Playing one back
  costs next to nothing, so a phone can have a dozen instruments. They are made one in each frame while the tune before goes on, and dropped when a tune no longer needs them.
- **Drums are heard on a phone by their slap and upper notes.** Its speaker can't play the lowest at all; mixed by headphones, all drums vanish there.
- **Loudness is weighed for a phone's speaker**, tune against tune and part against part: the lead on top, chords 6 to 8 dB under it. The menus, home and the wood are the quietest.
  Nothing plays high notes for long.
- `music` in the list of tests leaves a recording of each. They were checked by measuring, not by ear.
