# Round 231 — Wren's accounts answer and the lane's talk about the in-flight arrears

## The gap

Round 230 gave Halden and the notice board the in-flight errand steps. Two
fixed answers were still stuck in neutral in the same places: Wren's "How are
the accounts?" choice always said the same "Balanced." line whatever state her
own ledger was in — even before the book was back, the same sentence she says
when the books balance — and the lane's passers-by had script keys for the
settled arrears outcomes (paid/forgiven) but nothing to say while the pouch was
on its way south or Mara's mark was on its way back north.

## The chunk

- `src/wrenidle.js`: the accounts reply is now `accountsReply(state)`, reading
  the ledger errand in the established precedence — the recorded outcome
  (named / covered) first, then the in-flight step (started / booked /
  recovered), then the old "Balanced." line. New constants keep each branch's
  own wording so a test can tell them apart; the default keeps the old line so
  a state with no ledger story reads exactly as before. The reads go through
  two small local helpers (`safeLedgerStatus`, `ledgerOutcome`) that map junk
  or throwing quest/outcome tables to no answer, so the node is total. The
  label and topic are unchanged (the dialogue pins and round 188/198/227 checks
  use them).
- `src/ambient.js`: two new SCRIPTS entries, `arrears_started` and
  `arrears_delivered`, each a three-line a/b/a exchange, and two ladder rungs
  in `scriptKeyFor` placed between the settled arrears outcomes and the ledger
  keys (delivered above started). A recorded outcome still outranks them, the
  arrears errand is the fresher news, and the ledger's in-hand drama sits
  below.
- Tests: four new `tests/wrenidle.test.mjs` tests (six branches distinct,
  outcome-over-step precedence, junk/throwing tables, determinism); a new
  `tests/ambient.test.mjs` test (the in-flight keys through real errand
  walks, precedence, wording and shape) and two walks added to the reachability
  test so the new keys are proven reachable from real states.
- `scripts/test-round231.mjs`: boots the real game, imports the modules in the
  page, checks the five choices, the six accounts branches, precedence, junk
  paths, the ambient scripts' shape and `scriptKeyFor` ordering, determinism
  and a screenshot (byte size only).

## Rejected

- Changing Wren's choice label or adding a new choice: the label is pinned by
  the dialogue tests and older browser checks, and the accounts question is
  already the natural place for the ledger story.
- Giving the in-flight arrears keys an outcome-shaped wording ("paid",
  "forgiven"): the steps are not outcomes, and a player who sees those words
  before walking the pouch south would be told a result they have not chosen.
- Relying on `deliverArrears` to produce the `delivered` key in the normal
  flow: it writes the outcome in the same call, so the `arrears_delivered` rung
  only fires for a save that has the step but has lost its outcome record — the
  reason it sits under the outcome reads, and the reachability walk reaches it
  by deleting the outcome after delivery.

## Evidence

`node --test tests/wrenidle.test.mjs tests/dialogue.test.mjs` 99/99;
`node --test tests/ambient.test.mjs` 22/22; `scripts/test-round231.mjs` 10/10
PASS (screenshot `output/playwright/round231-accounts-and-arrears-talk.png`,
731120 B by size only). Full desktop and mobile suites via trusted
verifications on the released head.

## Process note

Both Agent subagents launched for the split failed at once on free-pool
capacity (HTTP 429/503), so the modules, tests and check script were written
directly.
