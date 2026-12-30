# Round 255 — the two look texts name the live rain

## The gap

Rounds 249 and 250 gave the shower a spoken sentence on the describe key and a
word on the HUD pill, and round 254 taught the describe key about the lane's
roof. The two viewpoint interactions never caught up: standing at the fountain
rim in a shower and pressing E said "the four plaza lamps float upside down in
the water" with no word about the sky, and the north terrace — the game's one
landmark viewpoint — described the lamps, the lane and the gate but not the
rain over the player's head.

## Change

- `src/terracerail.js`: `terraceLook(state, phase, clockSeconds)` gains an
  optional clock second. A private `safeWeather` guard asks
  `weatherSentence(clockSeconds)` (open ground — a viewpoint has no roof) and
  pushes the sentence last, after the lane and gate clauses. A dry, missing or
  junk clock adds nothing; a two-argument call is byte-identical to before.
- `src/fountain.js`: `fountainLook(state, phase, clockSeconds)` gains the same
  optional clock and the same guard; the rain sentence is appended with a
  single space after the existing line. The fountain still never mentions the
  lane.
- `src/main.js`: both interactable call sites pass the `clockSeconds` they
  already hold.

No new src/ file, so the manifest is unchanged. No UI, tier or draw call.

## Tests

- `tests/terracerail.test.mjs` (16/16): steady and light rain end the line,
  clause order lane → gate → rain, dry/junk/missing clocks add nothing,
  two-argument calls unchanged, hostile state safe, determinism.
- `tests/fountain.test.mjs` (10/10): steady/light appended last on every phase,
  dry/junk adds nothing, trimmed two-arg wording unchanged, hostile state
  safe, determinism, still no lane mention.
- `scripts/test-round255.mjs` (9/9): real booted game — E at the fountain rim
  and on the terrace slab in the shower speaks the rain sentence, toast and
  live region agree, dry clocks unchanged, page sweep agrees with
  `weatherSentence`, screenshot `round255-look-rain.png` (594183 B), no page
  errors.

## Subagent split

Part A (terrace) was done by a subagent on the free pool; part B (fountain)
was re-queued after the pool returned 503 and done directly with the same
shape. The two parts touched disjoint files (`src/terracerail.js` +
`tests/terracerail.test.mjs` vs `src/fountain.js` + `tests/fountain.test.mjs`);
the `src/main.js` wiring, the browser check and the review were done directly.
