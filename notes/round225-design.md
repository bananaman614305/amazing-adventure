# Round 225 design — the fourth map reaches the cast and the describe key

## The gap

Sable's fourth-map errand (`src/fourthmap.js`, round 179) is watched from the
north terrace and written into the journal (`src/mapjournal.js`, round 222's
counter) and spoken by the journal. Two player-facing surfaces still knew
nothing of it:

- The NPC-to-NPC gossip bank (`src/ambient.js`) had scripts for every other
  quest and chore — the toll, the ledger, the arrears, the lane, the wick trim
  — but no line about the map errand. A player who came down off the terrace
  heard the cast talk about lamps and debts and never about the sheets they
  were carrying.
- The describe key on the terrace (round 224's `onTerrace` option in
  `src/announce.js`) said the player was up on the gallery, but not how many of
  the four readings were in hand or which ones were still owed. A blind player
  standing on the very spot the errand sends them to had to open the journal to
  find out.

## The chunk

Two independent parts, in different files, both pure-first:

1. **Gossip (`src/ambient.js`, `tests/ambient.test.mjs`).** Three scripts:
   - `maps_owed` — errand `started`, at least one reading held, not all four.
     Deliberately names no specific missing reading, because one script serves
     every partial state.
   - `maps_hand` — errand `started` with all four readings in hand.
   - `maps_done` — errand `done`: Sable has drawn the fourth map.

   Selection sits after the dusk and night lane lines (so the lane keeps
   precedence at those hours, as round 218/221 established) and above the
   lantern/key ladder, so the errand is heard by day while it is news. A
   started errand with no sheets yet falls through (nothing owed has been
   watched yet). `ambient.js` imports `drawnCount` and `allReadingsSeen` from
   `fourthmap.js`; that module does not import `ambient.js`, so the graph stays
   acyclic.

2. **Describe key (`src/announce.js`, `tests/announce.test.mjs`).**
   `describeState` already computes `onTerrace` from the literal boolean true.
   When it is true, the function now calls `mapsProgressLine(state)` from
   `src/mapjournal.js` under try/catch and pushes the sentence directly after
   the terrace sentence. `mapsProgressLine` returns `''` unless the errand is
   `started`, so a drawn or finished map adds nothing beyond the terrace line
   and a fresh save is untouched. Reusing the journal's own sentence means the
   spoken key and the written journal can never disagree about the owed list;
   no new module, so `REQUIRED_FILES` is unchanged.

## Rejected

- Adding a new `maps_hint` line to the describe key that names the next reading:
  the journal counter already says the whole owed list; a second wording would
  be a second source to drift.
- Making the map scripts fire at dusk/night too: dusk and night are owned by
  the lane lines (round 218 made them truthful about a lit or dark lane); a map
  line there would shadow or be shadowed unpredictably. Day is when the map
  errand's talk is unambiguously news.
- Also mentioning the fourth map in the epilogue side-work line: round 179
  already added it there; that surface was not a gap.

## Evidence

- `tests/ambient.test.mjs` 20/20 — reachability walk through the real errand
  functions (visitTerrace → startMaps → recordMapReading day/dusk/night/dawn →
  drawMaps → finishMaps), day selection per stage, night/dusk lane precedence,
  started-with-no-sheets falling through.
- `tests/announce.test.mjs` 35/35 — owed line on the terrace after the terrace
  sentence, absent off the terrace and when the errand is unstarted or drawn,
  the all-in-hand closing line, hostile flags read under guard; all 33 earlier
  tests unchanged.
- `scripts/test-round225.mjs` 6/6 PASS in headless Chrome on the booted game:
  describe() on/off the terrace, C key into the live region, in-page ambient
  picks for owed/hand/done and night/dusk precedence, screenshot
  round225-terrace-maps.png 517081 B (size only), no page errors.
- No new `src/` file; manifest unchanged. `dist/` rebuilt and committed.

## Process note

Two subagents were launched together for the two parts. The ambient agent
completed (I reviewed its diff, tightened one comment and reran its tests); the
describe-key agent died twice on the pool's HTTP 503 "already running", with no
edits on disk, so part 2 was done directly.
