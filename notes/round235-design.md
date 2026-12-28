# Round 235 — Cob's "How is Wren’s book?" reads the missing ledger

## The gap

Cob the Lane Porter's idle block (`src/cobidle.js`) is the last idle answer in
the cast whose subject is a live errand and a fixed line. Round 231 taught
Wren's "How are the accounts?" to read the ledger row and round 229 taught
Halden's "The ledger" the same; Cob stands at the same stall every morning and
still said "The ledger balances on her watch, or it does not balance" while
the book was in the barrels, and said nothing about the recorded branch
(name/cover) once it was closed. His Wren recall line made the same claim.

## The chunk

- `src/cobidle.js`: `wrenReply(state)` reads the ledger errand in the order
  Wren's accounts answer and Halden's ledger answer use — the recorded branch
  first (`outcomes.ledger` 'name' / 'cover', which survive the collapse to
  'done'), then the in-flight step (`recovered` / `booked` / `started`), then
  a neutral closed line for a `done` row whose branch was lost, then the
  original WREN_REPLY for a fresh game. New constants per branch, each
  distinct; the open-ledger lines never say the book balances. The Wren recall
  line drops the balance claim while keeping its "You asked about Wren"
  prefix. The labels, topics and their order are unchanged. `flagOn` and
  `questIsDone` now sit behind try/catch too (a throwing getter on a
  hand-edited save used to wedge the node on a click).
- `tests/cobidle.test.mjs`: five new tests — the ledger states and their
  wording/cleanliness, outcome-over-step precedence, junk/throwing tables
  falling back to the neutral/step wording, choice order/labels/topics
  unchanged, and the recall line.
- `scripts/test-round235.mjs`: 7-check browser script through the real
  modules in a booted page (topics, every state, precedence and junk, the
  wired Cob node + `memory.cob.lastTopic === 'wren'` and recall, determinism,
  screenshot `round235-cob-ledger.png` size-only, no page errors).

## Rejected

- **A fifth "The ledger" choice**: Cob's block is the four lane topics and
  the book question is already his.

## Evidence

- `node --test tests/cobidle.test.mjs tests/dialogue.test.mjs` → 96/96 pass.
- `node scripts/test-round235.mjs` → 7/7 PASS (screenshot
  `round235-cob-ledger.png`, 710694 B by size only; no page errors).

## Process note

Both planned subagents (module+tests; browser script) were refused by the free
pool with 503 "a request is already running" immediately on launch, so both
parts were done directly here and verified by re-running the checks.
