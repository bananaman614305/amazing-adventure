# Round 280 — the last dialogue literals: the clue letters and Oswin's fixed replies

## Why

After round 279 every NPC reply in `src/dialogue.js` that a player could read
on a path was driven by a seeded two-entry bank, except two groups: the three
ledger letter replies (`CLUE_LINES`) and Oswin's fixed one-line answers around
the night round (where the post is, the oil pitch, the offer and its terms,
the "again" invitation, and the settle pair). This round moves them.

## What changed

- `src/ledgerclues.js` gains `clueReply(clueId, rng)`: a three-bank table keyed
  by clue id, first variant the original line verbatim (plain double quotes as
  before), second a same-facts alternate; unknown or non-string ids return `''`
  and a non-function / throwing / non-finite rng reads as 0.5 (the wrenidle
  convention, local helper because this module had no rng).
- `src/oswinidle.js` gains seven banks, all drawn with the module's own `pick`
  (bad rng reads as the first variant): `oswinWherePostReply`,
  `oswinOilPitchReply`, `oswinNightOfferOpening`, `oswinNightOfferReply`,
  `oswinNightAgainReply`, `oswinNightSettledReply`, `oswinNightNotYetReply`.
  The marker and favour spend replies stay literals because
  `scripts/test-round185.mjs` pins the favour text exactly.
- `src/dialogue.js`: `clueLine` calls `clueReply` with `idleRng(state, 'oswin')`
  for Oswin's pledge letter and `idleRng(state, 'cob')` for Cob's two; each
  Oswin literal is a bank call through `idleRng(state, 'oswin')`.
- Tests: `tests/ledgerclues.test.mjs` pins the three originals, alternates,
  determinism, hostile rng and unknown ids; `tests/oswinidle.test.mjs` pins all
  seven Oswin banks the same way.
- `scripts/test-round280.mjs`: pure banks in the served bundle (original at
  0.1, alternate at 0.9, hostile draws total), live Cob barrel then pattern
  letter, live Oswin pledge letter, where-was-post on the night-order node,
  fresh oil pitch, lane-lit offer opening + terms, the walked-state guard
  (no settle choice while the order is not walked). The "not yet" settle
  reply (only when `finishNightLight` refuses a walked row) and the "anything
  else need doing" again reply (the lanterns-done node sits below the
  night-order offer whenever the lane is lit) cannot be reached through the
  fresh UI, so both are unit-tested only.
