# Round 233 — Wren's "Is Oswin short again?" reads the toll

## The gap

Round 232 gave Oswin and the lane the in-flight gate toll. Wren the Toll Clerk's
"short again" answer was still the fixed line "Oswin is always short of
something … He pays his toll late and his compliments never" — the last line in
her block that described a fact the world can change, and the one owed to her
own ledger, spoken unchanged while the player was carrying the toll, had paid
it, or had talked Halden into waiving it.

## The chunk

- `src/wrenidle.js`: `traderReply(state)` reads the toll row defensively
  (`safeTollStatus`, try/catch, string only). `started` → the in-flight line;
  `collected` / `waived` → their own wording; `done` → reads
  `state.outcomes.toll` (`tollOutcome`, try/catch) for `collected` / `waived`,
  else a neutral "the toll column has closed" line that does not claim which
  way; anything else → the original unpaid line, kept byte-identical. The
  order mirrors Oswin's and Halden's toll replies, because `finishToll`
  collapses the row to `done` and records the branch in `outcomes.toll`.
  No choice or topic is added, so the five-topic list and the pinned arrays in
  `tests/wrenidle.test.mjs:300` and `scripts/test-round231.mjs:125` are
  unchanged.
- `tests/wrenidle.test.mjs`: three new tests — every toll state including
  done-with-outcome, the started row outranking a junk outcome, distinct
  wording per state; totality across null/junk/throwing quests and outcomes;
  label and five-topic order unchanged. `wrenidle` + `dialogue` suites 102/102.
- `scripts/test-round233.mjs`: 7-check browser script through the real modules
  in a booted page (topics/labels, every state, junk/throwing tables, the wired
  terminal Wren node + `memory.wren.lastTopic === 'trader_short'` and the
  started reply through dialogue, determinism, screenshot
  `round233-wren-short.png` 731276 B size-only, no page errors). 7/7 PASS.

## Rejected

- **Heaping the toll onto the debt opener** (`DEBT_LINES`): the opener is the
  passive hint; the question is where the player asks, and the opener's recall
  suppression works off the topic key.
- **Adding a sixth "The toll" choice**: the five-topic order is pinned in two
  places and the question already reads the toll's most natural home.
- **Letting a done row without an outcome default to "paid"**: the neutral
  closed line is the only true statement when the branch was lost.

## Evidence

- `node --test tests/wrenidle.test.mjs tests/dialogue.test.mjs` → 102/102 pass.
- `node scripts/test-round233.mjs` → 7/7 PASS (screenshot 731276 B, size only).

## Process note

The chunk was split as two subagents on non-overlapping files (module+unit tests;
browser script+note), but both were rejected by the free pool (503 "a request is
already running", 429 "no tool-capable adapter with function tools"); the work
was then done directly and both parts verified by re-running them here.
