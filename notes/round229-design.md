# Round 229 — Halden has something to say about the ledger and the arrears

## The gap

Halden the Guard's idle block (`src/haldenidle.js`) offered four subjects —
the gate, the tally, the toll and the walls — and none of them read the two
late errands that finish through the Watch he speaks for. The recovered toll
ledger is the Watch's own book, and the lane's forgiven arrears are the
Watch's own question; Wren, Mara and Oswin all have outcome-aware idle topics
for them, while Halden fell back on the toll and then said nothing. A player
who named the trader or wrote off the shortfall got no change in the guard at
the gate.

## The chunk

- `src/haldenidle.js` gains two reply banks and two choices, placed after the
  toll and before the walls: `The ledger` (`ledger`) and `The arrears`
  (`arrears`). Both replies read `state.outcomes` directly (`name`/`cover`,
  `pay`/`forgive`), because the quest rows collapse to `done` once settled and
  a settled account must not be described as unsettled. Absent or junk
  outcomes read as neutral lines that claim neither branch, and the neutral
  ledger line deliberately does not claim the ledger is back in the lane (the
  outcome is the source of truth, not a guess). Both topics are in
  `TOPIC_LABELS` so the recall template names them.
- `tests/haldenidle.test.mjs`: the four-choice pins become six-choice pins;
  new tests cover the branch wording, the neutral fallback, junk outcomes
  (including a throwing `outcomes` getter) and determinism.
- `scripts/test-round229.mjs`: boots the real game, imports the real module,
  checks the six-choice order, the ledger/arrears branch wording, neutral
  fallbacks, junk states, determinism, the recall line and a screenshot
  (byte size only).

## Rejected

- Adding these topics to the opening line: a live fact (key, open gate) and a
  recall still outrank everything, and the opening already has a fixed order
  pinned by tests. Letting the player ask is the cheaper, honest route.
- A separate pure module: the topic banks are the established shape for idle
  blocks and live beside the existing four.

## Evidence

`node --test tests/haldenidle.test.mjs` 35/35; `tests/dialogue.test.mjs`
73/73 (the seam that wires the idle block in); `scripts/test-round229.mjs`
10/10 PASS (screenshot `output/playwright/round229-halden-idle.png`, 730963 B
by size only). Full desktop and mobile suites via trusted verifications on the
released head.

## Process note

Both Agent subagents launched for the split failed at once on free-pool
capacity (HTTP 429 and HTTP 503: "no tool-capable adapter" / "a request is
already running"), so the module, tests and check script were written
directly.
