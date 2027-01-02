# Round 278 — Wren's reply banks

## Why

Rounds 276 and 277 moved Pip, Oswin, Halden and Sable onto seeded two-entry
banks. Wren, the Market stallholder who hands out the toll-ledger errand and
the Mara arrears, still spoke in literals inside `src/dialogue.js`. Only a
booted browser could read them and the unit suite could not hold them to a
contract; a player who came back to her twice read the same sentences again.

## What changed

- `src/wrenidle.js`: twenty-one two-entry banks drawn with the existing seeded
  `pick(bank, rng)`. The refusal and trust lines: `wrenRefusalOpening`,
  `wrenEarnTrustReply`, `wrenTrustRestReply`. The ledger errand: `wrenLookReply`,
  `wrenProblemReply`, `wrenBlankPageOpening`, `wrenLettersOpening(letters, rng)`
  (a hostile or non-positive count reads as none and falls back to the
  blank-page line; the count is pluralised in both variants), `wrenRumourReply`,
  `wrenDeductionHintReply`, `wrenBookedOpening`, `wrenWhereAgainReply`,
  `wrenRecoveredOpening`. The arrears: `wrenArrearsOfferOpening`,
  `wrenCarryReply`, `wrenWhyNotSendReply`, `wrenArrearsStartedOpening`,
  `wrenDeliveredReceiptOpening`, `wrenDeliveredNoteOpening`,
  `wrenDeliveredNothingOpening`, `wrenArrearsDoneReceiptReply`,
  `wrenArrearsDoneNoteReply`. The first variant is the original line verbatim,
  so the dialogue tests that match on it still hold; the second is a small
  alternate phrasing carrying the same facts.
- `src/dialogue.js`: `wren.talk` draws from a per-visit `idleRng(state, 'wren')`
  thunk and every literal in that branch is now a bank call; the duplicate
  "Then look. I want the ledger…" reply in `wrenAfterVouch` draws from
  `wrenLookReply` too. The three vouch-cord narration lines in `wrenAfterVouch`
  stay literal (narration, not replies) — a later round can move them.
- `tests/wrenidle.test.mjs`: the first variant equals the original, the
  alternate is reachable at rng 0.9, contract regexes hold, hostile rng is
  total (no NaN/undefined/null in the text), determinism, and
  `wrenLettersOpening` names the count and falls back on hostile input.
- `scripts/test-round278.mjs`: reads the pure banks from the served bundle,
  then drives live Wren through every stage — refused, unlocked, started with
  no letters and two letters, booked, recovered, done with the arrears offer,
  arrears carried, and delivered with receipt, note and nothing. Regexes accept
  both variants because the variant follows the save's talk count.
