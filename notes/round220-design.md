# Round 220 — the fountain speaks back: a look cue, and Mara notices the reflection

Round 219 gave the fountain a look interaction. Two loose ends are worth one
small round, and they are independent (different files, no shared state):

## Part A — a `look` cue in the cue table

Every other interactable plays a cue (talk, choose, close, pickup, quest,
refuse, work). The new fountain interactable is the only silent one. Add a
`look` entry to `CUES` in `src/audio.js` (brief, quiet, within `MAX_CUE_GAIN`),
fire `cue('look')` in the fountain `run` in `src/main.js`, and extend the
`names` list in the round-2 browser check that pins every cue playing.
`tests/audio.test.mjs`'s per-cue loop covers the new entry automatically.

## Part B — Mara's fountain reply learns the reflection

`FOUNTAIN_REPLY` in `src/maraidle.js` is deliberately one fixed line — the
comment says the fountain "does not change with anybody's errand". That is
still true of errands, but round 219 made the fountain itself change: the
plaza lamps it reflects are trimmed by the wick round. So the reply becomes a
small pure function of the wick state: the fixed line when the wicks are not
trimmed tonight, and a line that mentions the four lamps floating in the basin
when `wicksTrimmed` is set. It reads only `getFlag(state, 'wicksTrimmed')` —
the same flag `wickGlow` reads — and stays inside the "no errand changes the
fountain" rule, because trimming the wicks is the plaza's nightly care, not an
errand outcome. Truthfulness: the trimmed line must only ever be spoken while
the flag is genuinely set, and the fixed line otherwise; no lane mention.

Tests: `tests/maraidle.test.mjs`'s fixed-reply test updates to cover both
banks (the fixed line on a fresh save and on a lanterns-done save; the
reflection line only with `wicksTrimmed` set, and cleared again when the flag
is absent). No new module needed — the reply function lives in maraidle.js.
