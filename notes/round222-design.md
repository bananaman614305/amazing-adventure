# Round 222 — the touch button names the work

The phone's thumb button labels itself with `interactLabel(kind)` in
`src/touch.js`, and every kind but two has a real verb: npc Talk, key Pick up,
ledger Take, bench Rest, gate Gate, notice Read, lanterns Light, lend Help,
fountain Look. The two the late game is made of — `jobboard` (read the work
board) and `wicks` (trim the plaza wicks) — fall to the default `Use`, so the
button a phone player sees for the work board says Use while the desktop
sentence says "read the work board". Two one-word fixes, one test update, one
browser check. Small round, one surface, no world changes.

## Part A — real verbs for the two place kinds (`src/touch.js`)

`interactLabel` gains `case 'jobboard': return 'Read';` and
`case 'wicks': return 'Trim';`. The verbs are the ones the interactable's own
label already uses in `src/main.js` ("read the work board", the wick round's
"Trim the wicks" hint from `areas.js` `wicksHint`), so the button and the hint
strip cannot disagree. Total as before: anything else keeps the `Use` default.

Tests in `tests/touch.test.mjs`: extend the existing label loop with the two
new kinds (every label is a real word, never `E`), and pin the exact strings
`Read` and `Trim` beside the existing `fountain` → `Look` pin.

## Part B — the touch sheet's example names them too (`src/helptext.js`)

`TOUCH_LINES[2]` is "The button at the bottom right names the action: Talk,
Pick up, Rest". The example list is pinned by `tests/helptext.test.mjs`
(lines 94-99 and the `names the action` assertion). Adding the new verbs to
the example list keeps the sheet honest about what the button can say without
lengthening the line beyond a phone screen: the list becomes "Talk, Pick up,
Rest, Read, Trim" — the order follows the kind table, not the frequency of
use. The tests that pin the example names get the two new names appended.

No manifest change (both files are already in `REQUIRED_FILES`), no
world.js change, no new round check of the sky or the lane. The browser check
(`scripts/test-round222.mjs`) boots the game, simulates a phone, stands the
player at the work board and at the wick lamp, and pins the live button's
label through `interactLabel` in-page and through the DOM (`#touch-interact`
button text) the way round 191's live touch check did.

## Truthfulness

None of this touches state, flags or phases: `interactLabel` is a pure
lookup, so no describe/announce/journal surface can drift from it. The one
discipline is that the verbs must stay the verbs the interactables actually
use, so a future kind added to `interactables()` needs its verb added here in
the same round — say so in the `src/touch.js` header.
