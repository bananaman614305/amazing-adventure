# Round 232 — Oswin speaks to the gate toll

## The gap

The gate toll is the one errand Halden raises and the player settles at Oswin's own
stall (fetch the three weeks of money, or talk Halden into waiving it). Halden's
idle block reads the toll row (`tollReply`); Wren's and Mara's blocks read their own
errands. Oswin's block offered debt, favour, lane, guard, night round and goods —
nothing about the toll he owes. Meanwhile the lane's ambient gossip had no script
for the in-flight step: a player handed the toll heard either the returned-key
lines or the settled `toll_collected` / `toll_waived` lines, which only speak once
the money is in Halden's hand.

## The chunk

- `src/oswinidle.js`: a seventh choice — label "The toll", topic `toll`, placed
  between "The lane" and "The guard" so the trade-side subjects stay together and
  the guard/night round remain at the end. `tollReply(state)` reads the row in the
  same order Halden's does: in-flight `started` → `collected` → `waived`, then the
  recorded outcome in `state.outcomes.toll` (finishToll collapses the row to `done`
  and stashes the branch there), then the unpaid line for a fresh game or a `done`
  row whose outcome record has been lost. The `toll` topic joins `TOPIC_LABELS` so
  the recall line reads "You asked about the toll the other day."
- `src/ambient.js`: a new `toll_started` SCRIPTS entry (three-line a/b/a, names the
  errand and Halden, claims no outcome — who pays is still the player's call) and a
  `scriptKeyFor` rung: the row carries only one toll status at a time, so the rung
  sits below the settled `toll_collected` / `toll_waived` / `toll_done` checks and
  above the perks (the errand just handed out is newer news than an old promise in
  Oswin's book, and than the returned key).
- Pinned choice lists updated deliberately (the test files say so out loud):
  `tests/oswinidle.test.mjs` (7 labels/topics), `tests/dialogue.test.mjs`
  `OSWIN_IDLE_LABELS` (includes), `scripts/test-round202.mjs` `IDLE_LABELS`
  (includes-only, so a superset still passes, but the list is kept honest).
- `scripts/test-round232.mjs`: 9-check browser script through the real modules in
  the page (order, every toll state, junk/throwing tables, the wired node + memory
  topic, the ambient script shape, the key ladder, determinism, screenshot bytes,
  no page errors). 9/9 PASS.
- `tests/ambient.test.mjs`: the old "toll outcomes change what NPCs gossip about"
  asserted `key_done` right after `startToll(paid)` — that intermediate assertion
  now reads `toll_started`, and a new test pins the rung order and wording.

## Rejected

- **Nothing to say while the toll is in flight**: Halden's reply already covers
  collected/waived; leaving the trader silent on his own debt was the gap.
- **Saying "paid" on the started step**: the started line must not settle it. The
  wording test forbids paid/collected/waived on `toll_started` and the reply on a
  `started` row, and the reply on a `done` row without an outcome stays unpaid.
- **Reordering choices to put toll at the end**: existing players' muscle memory
  and the round-210/227 pins put guard/night round at the end; toll goes where the
  trade subjects are (between lane and guard).

## Evidence

- `node --test tests/oswinidle.test.mjs tests/dialogue.test.mjs tests/ambient.test.mjs`
  → 139/139 pass.
- `node scripts/test-round232.mjs` → 9/9 PASS (screenshot 710654 B, size only).
- `node scripts/test-round202.mjs` unchanged in behaviour: its `IDLE_LABELS` every()
  check is a superset check; the new toll label is present on fresh and done nodes.

## Process note

Per the standing brief the chunk was scoped as one pure-module change with a
paired ambient rung; the two parts were small enough that a subagent split would
have been mostly context transfer, so it was done directly. No pool failure this
round.
