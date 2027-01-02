# Round 290 — the ending remembers the wished coin

## Why

Round 287 gave the fountain a one-time coin toss; round 288 let the plaza
speak of it; round 289 gave Sable a terrace reaction. The epilogue was still
silent about it. A player who finished the story with a coin lying in the
basin read a full ending that never mentioned it, because the wish is
neither an errand (no quest row) nor a chore (`CHORE_ORDER`). The ending
promises to be composed from what the player actually did, so it needs a
place for small flag-keyed deeds.

## Mementos

A new `mementos` list on the object `buildEpilogue` returns, built by a new
exported `mementoLines(state)`:

- `FOUNTAIN_COIN_MEMENTO = 'fountainCoin'` — the memento id, exported so the
  tests and browser check do not hard-code it.
- `MEMENTO_LINES.fountainCoin` — one sentence: the coin is still under the
  water and the fountain keeps whatever was asked. It claims only what the
  save records (the toss), never what was wished.
- `flagIsSet(state, flag)` reads `state.flags.fountainWish` through guarded
  `safeRead` helpers and accepts **only** strict `true`; a truthy `'true'`,
  `1`, a thrown getter, frozen junk or a missing flag reads as no coin.

`buildEpilogue` adds `mementos: mementoLines(state)` after `sidework`. The
existing `branches`, `sidework`, `closers`, `standing`, `opening`,
`closing`, `branchesUnrecorded` and `title` fields are untouched, so the
`sidework` ordering invariants and `scripts/test-round2.mjs` line counts still
hold.

## Rendering and speech

- `index.html`: a new `<div id="epilogue-mementos">` directly after
  `#epilogue-sidework` inside the epilogue card.
- `src/main.js` `showEpilogue`: fills the block with `.epilogue-line`
  paragraphs and hides it when empty (no heading, no blank space), the same
  pattern as the side-work block.
- `src/screenannounce.js` `epilogueAnnouncement`: speaks the mementos after
  the side work and before the closers, in panel order. A missing, hostile
  or throwing `mementos` getter reads as no mementos, exactly like the other
  fields.

## Boundaries kept

- No new state, no quest row, no objective, journal, ambient, world, mesh,
  light, tier or manifest change. `src/epilogue.js` stays pure: no Three.js,
  no DOM, no clock, no random.
- A save finished before round 290 (no flag) gets no memento line, so old
  endings read as before apart from the extra empty block being hidden.
- Rewriting the flag to a false or non-true value silences the line again.

## Tests

- `tests/epilogue.test.mjs`: three new tests — silent without the flag, one
  line with the flag strictly true, totality on junk/truthy non-true/hostile
  flags, fixed order, separated from side work, determinism (27 tests total).
- `tests/screenannounce.test.mjs`: two new tests — the spoken ending places
  the memento after the side work and before the closers, and a throwing
  `mementos` getter is skipped rather than fatal (32 tests total).
- `scripts/test-round290.mjs`: browser run — finished story without the coin
  shows no memento line and a hidden block, and the spoken ending does not
  mention the fountain; the coin tossed through `api.fountainWish.perform()`
  produces one `fountainCoin` memento shown in the panel, not listed as side
  work, with branches and chore line intact, and spoken after the wick round
  and before the closers; truthy non-true flags are not claimed; screenshot
  bytes; zero page errors; tier and adaptive restored.
