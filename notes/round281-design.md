# Round 281 — the refusal shortfall pair, job outcome lines and the toll prompt

This round finishes moving the plain fixed speech literals out of `src/dialogue.js`.

## What moved

- **`refusalShortfallReply(shortfall, rng)` in `src/refusal.js`.** The answer to
  "What would change your mind?" for a refused NPC used to be two literals in
  `refusalNode`. `shortfall >= 2` gets the blunt pair, anything less the "one
  good turn" pair; a non-numeric shortfall (NaN, null, strings) is treated as
  shallow and never throws. `dialogue.js` calls it with
  `idleRng(state, npcId)` so the variant follows the refused NPC's talk count.
- **`src/joblines.js`** (new, pure, added to `REQUIRED_FILES`):
  `jobDoneReply(jobId, rng)` for the four work-board outcome lines (`sweep`,
  `carry`, `drill`, default) and `tollPromptLine(cost, rng)` for Halden's toll
  prompt, with the cost interpolated only after a finiteness guard. The old
  `jobDoneLine` helper is gone; the work menu calls the bank directly.

First entry of every bank is the original literal verbatim; the second says the
same thing in the same voice with no new facts. A non-function, throwing or
non-finite rng falls back to the first entry (`refusalShortfallReply` and
`jobDoneReply` use 0.5, `tollPromptLine` uses 0), matching the module-local
`pick`/`roll` pattern of the other reply banks.

## Tests

- `tests/refusal.test.mjs` gains two tests: original/alternate at 0.1/0.9,
  threshold behaviour, hostile shortfall and rng totality, seeded determinism.
- `tests/joblines.test.mjs` (new) holds all five banks to the same contract,
  including `toString` and numeric ids falling on the default bank.
- `scripts/test-round281.mjs` (8 checks, 8/8 PASS): pure banks served to the
  page, hostile totality computed in-page, live hostile Oswin (deep reply),
  live cold Oswin (shallow), live hostile Halden (shallow), live refused
  player finishing the sweep job (sweep bank line), screenshot bytes, no page
  errors.

## Left inline on purpose

The marker/favour spend replies and the settle-debt shortfall pair stay
literals because `scripts/test-round184.mjs` and `test-round185.mjs` pin them
verbatim, and the refusal flavour lines are per-NPC scene text rather than a
repeated reply.

Round 280 (ledger letter replies, Oswin's night-round replies) was never
released; its release body and this round's are shipped together on the
round 281 head.
