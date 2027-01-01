# Round 275 — Oswin's six hand-built openings move onto pure banks

## Why

Round 274 moved the last Mara and Wren openings out of `src/dialogue.js`.
The remaining hand-built openings were all Oswin's: six literal strings chosen
inline by the lantern / night-order branch, so their wording could only be
checked through a browser and could not vary between talks. This round moves
them into `src/oswinidle.js` beside the idle block.

## What changed

`src/oswinidle.js` — new banks (original line first, an alternate second) and
exports:

- `oswinOilTradeOpening(state, rng)` — debt arm (`another promise`) vs plain
  ("Four coins … a promise I can call in later").
- `oswinOilCarriedOpening(state, rng)` — carried oil.
- `oswinNightLitOpening(state, rng)` — lane lit, points at the post.
- `oswinNightDarkOpening(state, rng)` — dawn put the lanterns out.
- `oswinWalkedOpening(state, rng)` — round walked, a deal is a deal.
- `oswinNightDoneOpening(state, rng)` — "The night trade is good this week."
- `oswinLanternDoneOpening(state, rng)` — paid-in-full / ledger-debt pair;
  every paid variant starts "Paid in full." and every debt variant starts
  "There you are. My ledger still has your name in it." (the round-216 browser
  check pins the prefix).

`src/dialogue.js` — the six nodes now append `standingGreeting(state, 'oswin')`
to the bank text; the old literal lines are gone.

## Tests

- `tests/oswinidle.test.mjs` +6: original first variant + reachable alternate,
  determinism and middle fallback on bad rng, totality on null/junk/hostile
  state, oil-trade arms, lantern-done pair.
- `tests/dialogue.test.mjs` 124/124 (with oswinidle: 176/176 incl. state) — the
  round-216 greeting sweep and nightlight-choice tests still pass unchanged.
- `scripts/test-round275.mjs`: 14/14 PASS in real headless Chrome — served
  bundle banks, the six live Oswin nodes (neutral oil trade, carried oil, night
  lit, dark, walked, night done), lantern-done paid + debt, warm greeting
  suffix, screenshot `output/playwright/round275-oswin-openings.png` (551936 B,
  size only), no page errors.

## Split

Two parts: the pure banks + unit tests and the browser check script were
launched as fork subagents together. The banks subagent failed with a pool 503
and was done in the parent; the script subagent completed (and the parent
fixed its pure-check rng to 0.1 so it reads the first variant, and pointed the
paid checks at `oswinLanternDoneOpening`).
