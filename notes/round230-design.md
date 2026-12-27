# Round 230 — The lane talks about the errands while they are still running

## The gap

Round 229 made Halden's idle ledger and arrears replies read the settled
outcomes, and round 228 gave the notice board its settled lines. But both
errands have long in-flight stretches: the ledger row runs `started → booked →
recovered` while the player hunts Wren's book through the barrels, and the
arrears row runs `started → delivered` while the pouch goes south and Mara's
mark comes back north. Through all of that, Halden — the Watch's own voice at
the gate — still said the neutral line ("the Watch will know before I do"),
and the notice board still pinned yesterday's notices. Wren and Mara already
read the in-flight steps (round 227); the guard and the board did not.

## The chunk

- `src/haldenidle.js`: `ledgerReply` gains three in-flight replies (missing /
  barrels / carrying, all in the established precedence — the recorded
  outcome first, then the step, then the neutral line) and `arrearsReply`
  gains two (pouch south / mark back north), all via the existing defensive
  `safeQuestStatus` helper, which already maps a junk or throwing quests
  table to `'none'`. New constants are distinct lines that never borrow the
  settled words, so a test can tell the branches apart by regex. The module
  header prose gains one paragraph explaining the step read and why the
  settled outcome stays first.
- `src/areas.js` `noticeText`: two in-flight arrears lines placed after the
  settled pay/forgive lines and before the settled ledger lines — the arrears
  errand is the newer news, and a recorded outcome outranks a step. The quest
  reads in `noticeText` are now behind a small local `questStep` guard because
  `questStatus` dereferences `state.quests` bare and a hand-edited save with a
  null quests table must still produce a notice (the existing nightlight/toll
  reads are guarded by the same helper, not weakened).
- Tests: four new `tests/haldenidle.test.mjs` tests (in-flight ledger steps,
  in-flight arrears steps, outcome-over-step precedence, junk quest tables
  including a throwing getter) and one new `tests/areas.test.mjs` test
  (in-flight board lines, precedence, junk quests fall through to the default
  notice).
- `scripts/test-round230.mjs`: boots the real game, imports the real modules
  in the page, checks the in-flight wording, the precedence, the junk paths,
  determinism and a screenshot (byte size only).

## Rejected

- Reading the in-flight ledger steps on the notice board too: the board is
  the lane's public face, and Wren's ledger errand is a private hunt through
  the barrels — pinning "someone's book is missing" for the whole lane would
  spoil the errand's own reveal and duplicate what the player's journal
  already says.
- Demoting the outcome to read the quest row only: the quest row collapses to
  `done` on settlement, so the outcome is the only place the branch survives;
  it stays first in both places.
- Making `questStatus` in `state.js` defensive instead: many call sites
  deliberately live on real states and a bare read is the honest contract
  there; the board is the one reader that runs on a hand-edited save path, so
  the guard lives beside it.

## Evidence

`node --test tests/haldenidle.test.mjs tests/areas.test.mjs
tests/dialogue.test.mjs` 125/125. `scripts/test-round230.mjs` 11/11 PASS
(screenshot `output/playwright/round230-inflight-errands.png`, 731100 B by
size only). Full desktop and mobile suites via trusted verifications on the
released head.

## Process note

Both Agent subagents launched for the split failed at once on free-pool
capacity (HTTP 503: "a request for this task is already running"), so the
modules, tests and check script were written directly.
