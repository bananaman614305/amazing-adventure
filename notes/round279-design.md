# Round 279 — Mara's reply banks and Wren's vouch-cord lines

## Why

Rounds 276–278 moved Pip, Oswin, Halden, Sable and Wren onto seeded two-entry
banks. Two gaps remained in `src/dialogue.js`: Mara's hand-built replies
(the lantern hook, the oil hand-over, the wick round, the arrears pouch and
marks, Pip's note, small talk) and Wren's three vouch-cord narration lines in
`wrenAfterVouch`. Both were literals only a booted browser could read.

## What changed

- `src/maraidle.js`: eighteen two-entry banks exported individually (the house
  style used by wrenidle.js): `maraArrearsPouchOpening`, `maraArrearsPaidReply`,
  `maraArrearsForgivenReply`, `maraMarkLostOpening`, `maraMarkNoteOpening`,
  `maraMarkReceiptOpening`, `maraFreshMarkReply`, `maraPipNoteOpening`,
  `maraPipNoteReply`, `maraOilReply`, `maraPromiseReply`, `maraWicksDoneReply`,
  `maraWhoKeepsReply`, `maraLanternsStartedOpening`, `maraWhereOswinReply`,
  `maraLanternsHookReply`, `maraWhyNobodyReply`, `maraWhoAreYouReply`. The
  three wick templates take the window phrase from `wickwindow.js` directly
  (`maraWicksStartReply`, `maraWicksStartedReply`, `maraWicksNotYetReply`), so
  the phrase is never duplicated; `maraAskOswinReply(owe, rng)` reads the debt
  branch.
- `src/wrenidle.js`: three banks for the vouch-cord lines —
  `wrenVouchRefusedReply`, `wrenVouchKnotOpening` (the ledger offer in the
  same breath), `wrenVouchSpentReply`.
- `src/dialogue.js`: `mara.talk` gets a per-visit `mr = () => idleRng(state,
  'mara')` thunk and every literal in that branch is a bank call;
  `wrenAfterVouch` draws from `idleRng(state, 'wren')`. The unused
  `WICK_WINDOW_PHRASE` import is dropped from dialogue.js.
- Tests: `tests/maraidle.test.mjs` pins first variant and exact alternate text,
  determinism, hostile-rng totality, the wick templates' phrase and the debt
  branch; `tests/wrenidle.test.mjs` pins the three vouch banks.
- `scripts/test-round279.mjs` (12 checks) reads the pure banks from the served
  bundle and drives live Mara through fresh, lantern-started, oil-carried,
  done (small talk, wick start/reminder/trimmed, promise), arrears (pouch, paid,
  forgiven, mark receipt/note/lost, fresh mark), Pip's note, and live Wren's
  vouch. A note: the wick "not yet" reply is only reachable when the quest is
  trimmed but `finishWicks` refuses, which the UI cannot produce through
  choices, so the check does not exercise that variant live (the unit test
  does).
