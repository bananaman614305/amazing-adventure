# Round 237 — Wren's "What does the gate toll actually pay for?" reads the toll errand

## The gap

Round 236 taught Cob's gate-toll answer to read the toll row. Wren the Toll
Clerk — the one who *keeps* the toll column — still answered "What does the gate
toll actually pay for?" (topic `gate_toll` in `src/wrenidle.js`) with one fixed
line about the gate, the oil and the wick round. While Oswin's three weeks were
short, or after Halden collected or waived the count, the clerk's own answer to
the toll question did not read her ledger. Her trader answer (round 233), the
accounts answer (round 231) and the arrears answer already read their rows.

## The chunk

- `src/wrenidle.js`: `gateReply(state)` now reads the toll row, in the same
  order as `traderReply` in the same file: in-flight/settled rows
  (`started` → started line naming Oswin's short three weeks; `collected` →
  paid line; `waived` → waived line), then a `done` row reading the branch
  recorded in `state.outcomes.toll` (`collected` / `waived`, which `finishToll`
  writes before the row collapses to `done`), then a neutral closed line when
  the branch was lost, then the original `GATE_REPLY` for a fresh game. Four
  new constants. Only a settled branch says paid or waived. Labels, topics,
  choice order (five choices) and the gate_toll recall are unchanged; the
  recall ("You asked what the toll pays for. The gate, still — and the light
  over it.") makes no payment claim.
- `tests/wrenidle.test.mjs`: four new tests — every toll state's wording and
  cleanliness (five distinct replies), the done row reading its recorded branch
  while the in-flight row outranks it (same rule as the trader answer), junk
  and throwing quest/outcome tables falling back to neutral or step wording,
  and the five topics/labels keeping order under a live toll row.
- `scripts/test-round237.mjs`: 7-check browser script booting the real game,
  loading the real modules in the page, exercising every toll state, the
  precedence and junk paths, the wired Wren node + remembered `gate_toll`
  topic + recall, determinism, screenshot `output/playwright/round237-wren-toll.png`
  (710622 B, size only, no visual inspection claimed) and no page errors.

## Rejected

- **Precedence outcome-first (as Cob's round 236)**: Wren's own trader answer
  in the same block tests the row first and only consults the recorded outcome
  on a done row. Two answers in one block disagreeing on a contradictory save
  would be worse than matching Cob's order, so gateReply follows traderReply.

## Evidence

- `node --test tests/wrenidle.test.mjs tests/dialogue.test.mjs` → 106/106 pass.
- `node scripts/test-round237.mjs` → 7/7 PASS (no page errors).

## Process note

The work was not split into subagents this round: the change is confined to one
pure module, its unit test file and one new browser script, which are not
independent pieces (the script imports the module's exact wording). Free-pool
503s in recent rounds made the split unreliable anyway; recorded here as the
one-line reason required when a piece cannot be split.
