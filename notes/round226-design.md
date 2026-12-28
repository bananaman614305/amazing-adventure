# Round 226 design — the last four errands reach the cast, and Sable sees Pip's work

## The gap

Two player-facing surfaces stopped short of the whole quest list:

- The NPC-to-NPC gossip bank (`src/ambient.js`) had a script for every spine
  quest and for the wick and map chores, but nothing for the cheer favour, Pip's
  note, Halden's gate tally or Oswin's night order. A player who finished any of
  those errands heard the cast fall back to the weather.
- Sable's terrace reactions (`src/terrace.js`, shown from `src/dialogue.js`)
  had a line per active quest for every errand except cheer and pipnote, so a
  player carrying Pip's favour or Pip's note up the ramp got nothing from the
  person who talks about everything else.

## The chunk

Two independent parts, pure modules first, both text-only (no new module, so
`REQUIRED_FILES` is unchanged):

1. **Gossip (`src/ambient.js`, `tests/ambient.test.mjs`).** Four new done-state
   scripts — `pipnote_done`, `cheer_done`, `tally_done`, `nightlight_done` —
   chosen at day directly below the round-225 map block (so a finished map
   errand keeps the floor) and above the lantern ladder. Only the done state is
   scripted: the tally and the night order are walks whose mid-state has no
   visible world change to remark on, and the pipnote lines already name the
   ribbon so the note outranks the favour it follows. The done scripts obey the
   same precedence rules as the maps: higher-priority outcomes win, and dusk and
   night still belong to the lane lines.

2. **Terrace reactions (`src/terrace.js`, `tests/terrace.test.mjs`).** `cheer`
   and `pipnote` lines plus short menu labels (`Watching from the wall?`,
   `What does the note say?`), each pointing at what the terrace can actually
   see of the errand (the whole ring coming on at dusk, the walk down to Mara's
   fountain). `terraceReactions` picks them up automatically in quest order.

## Evidence

- `tests/ambient.test.mjs` 21/21 — new reachability walk through the real state
  functions (`startCheer/watchLanterns/tellPipAboutLanterns`,
  `startPipnote/deliverPipnote/finishPipnote`,
  `startTally/walkTally/finishTally`, `lightLaneLanterns` +
  `startNightLight/walkNightLight/finishNightLight`), each asserting the quest
  really reached `done`; plus selection order, in-progress fall-through, lane
  precedence and distinct text.
- `tests/terrace.test.mjs` 9/9 — cheer and pipnote absent before the terrace is
  seen, present once seen and active, in quest/chore order, labels ≤ 40 chars.
- `tests/dialogue.test.mjs` 102/102 with terrace and ambient — Sable's choice
  list still builds.
- `scripts/test-round226.mjs` 5/5 PASS in headless Chrome on the booted game:
  in-page ambient picks for the four done errands by day, the lane lines still
  win at dusk and night, Sable's live dialogue offers both new reactions once
  the terrace is seen, screenshot round226-gossip-terrace.png 711214 B (size
  only), no page errors.
- No new `src/` file; manifest unchanged. `dist/` rebuilt and committed.

## Process note

Two subagents were launched together for the two parts, but both were refused
by the free pool (429 / "a request for this task is already running" 503), so
both parts were implemented directly in this session. The work still split
cleanly across the two file pairs with no overlap.
