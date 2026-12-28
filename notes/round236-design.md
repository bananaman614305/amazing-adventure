# Round 236 — Cob's "What does the gate toll actually pay for?" reads the toll errand

## The gap

After round 235 taught Cob's "How is Wren’s book?" to read the missing-ledger
errand, his gate-toll answer (`src/cobidle.js`, topic `gate_toll`) was still
one fixed line. The toll pays for the porter's own rounds, so the line rang
wrong while Oswin was three weeks short, and said nothing about whether the
count was collected or waived once Halden closed the column. Halden's toll
answer, Wren's trader answer (round 233) and the arrears answer already read
their quest rows; Cob was the last toll-adjacent voice that did not.

## The chunk

- `src/cobidle.js`: new guarded helpers `safeTollStatus` and `tollOutcome`
  (try/catch reads; a throwing getter or junk value reads as `'none'` /
  `null`). New `gateReply(state)` follows the same precedence as `wrenReply`
  in the same file: the recorded branch first (`outcomes.toll` 'collected' /
  'waived', which finishToll writes before the row collapses to 'done'), then
  the in-flight step ('collected' / 'waived' / 'started'), then a neutral
  closed line for a `done` row with no recorded branch, then the original
  `GATE_REPLY` for a fresh game. Four new constants; only a settled branch
  says the toll was paid or waived; the started line names the short count
  (Oswin, three weeks) without settling it; the done-default line says the
  column closed without saying how. The label, topic, choice order and the
  gate_toll recall line are unchanged (the recall already made no payment
  claim).
- `tests/cobidle.test.mjs`: five new tests — every toll state's wording and
  cleanliness, recorded-branch-over-step precedence (including junk outcome
  leaving the in-flight step), junk/throwing tables falling back to neutral or
  step wording, the four choices keeping order/labels/topics under a live toll
  row, and the gate_toll recall making no payment claim in fresh, started and
  done states.
- `scripts/test-round236.mjs`: 7-check browser script through the real
  modules in a booted page (topics, every toll state, precedence and junk,
  wired Cob node + `memory.cob.lastTopic === 'gate_toll'` and recall,
  determinism, screenshot `round236-cob-toll.png` size-only, no page errors).

## Rejected

- **Reading the ledger outcome from the crates answer too**: the crates line
  ("stacked for the Watch") is not about the toll or the ledger row's steps;
  left fixed for now.

## Evidence

- `node --test tests/cobidle.test.mjs tests/dialogue.test.mjs` → 101/101 pass.
- `node scripts/test-round236.mjs` → 7/7 PASS (screenshot
  `round236-cob-toll.png`, 731145 B by size only; no page errors).

## Process note

Both planned subagents (module+tests; browser script) were refused by the free
pool with 503 "a request is already running" immediately on launch, so both
parts were done directly here and verified by re-running the checks.
