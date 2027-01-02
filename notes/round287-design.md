# Round 287 — A Coin for the Fountain

Since round 219 the fountain could be looked into, and that was the whole of
it: a player with a purse full of coins from Oswin's wares, the wick round and
the lane's chores had nothing to spend them on at the middle of the map. This
round gives the plaza's centre its second answer: one coin, tossed once, kept
by the fountain from then on.

- `src/fountainwish.js` (pure) owns the wish. `FOUNTAIN_WISH_FLAG =
  'fountainWish'`, `FOUNTAIN_WISH_COST = 1`. `fountainWishDone(state)` is true
  only for a strict `true` in the flags table. `canTossCoin(state)` walks the
  refusals in the order a player meets them — an unusable state, the coin
  already lying in the water (`FOUNTAIN_WISH_ALREADY_LINE`), an empty purse
  (`FOUNTAIN_WISH_BROKE_LINE`), and a flags table that would not keep the wish
  — and answers `{ ok, reason }`. `tossCoin(state)` follows the house
  pay-then-consume rule (lanehelp.js, buntingrepair.js): the coin is taken
  first with `addCoins(state, -1)` and confirmed to have really decreased;
  only a flag write that reads back `true` keeps it spent, and a write that
  fails puts the coin back and refuses, so a refusal never costs the player
  their coin. `fountainWishHint(state)` is `'toss a coin into the fountain'`
  while the toss is possible and `''` otherwise. Every export is total on junk
  state, missing tables, throwing getters and a frozen flags object, and never
  emits NaN.
- `src/world.js`: a `FountainCoin` mesh (a 0.07 m brass cylinder lying flat)
  hangs off `fountainGroup` — not the stand-in, which `upgradeFountain`
  removes — at (0.95, 0.748, 0.25), on the modelled lower water disc (y = 0.74,
  radius 1.29) clear of the column (radius 0.28). It starts hidden;
  `environment.setFountainCoin(on)` shows it and is called from the frame's
  `syncPickups()` from the saved flag, so a reload keeps the coin and the call
  is idempotent. One draw call when visible, no light, no per-frame loop, so
  no quality-tier gating; its material name deliberately matches none of the
  dressing passes' regexes (`/water/i`, `/cloth/i`).
- `src/main.js`: inside `FOUNTAIN_LOOK`'s reach, the wish is pushed **before**
  the look. Both share the same distance, and `orderInteractables` breaks ties
  by caller order, so a wish that can be missed is never hidden behind a look
  that can always be repeated. `performTossCoin()` is the shared action for
  the interactable and the `api.fountainWish` hook: it toasts and announces
  the module's one line, shows the coin, plays the `quest` cue, refreshes the
  HUD and touch button and saves — and on a refusal speaks why nothing
  changed. `syncPickups()` also re-derives the coin from the flag, so a
  "Begin again" restart hides it and a saved wish restores it without any
  extra wiring.
- `src/touch.js`: `interactLabel('fountainwish')` is `Toss`, so the phone's
  action button names the verb the hint strip names.
- `src/manifest.js` + `release-manifest.json`: `src/fountainwish.js` added to
  `REQUIRED_FILES` (269 files).
- Economy: the sink is one coin, one time, `hasItem`-style guarded by the flag
  alone; no restock, no dawn reset, no standing paid.

Tests: `tests/fountainwish.test.mjs` (11 tests) holds the module to that
contract — constants, the spend-and-flag, the one-time refusal, the empty and
junk purse, the frozen/locked flags table restoring the coin, hostile states,
the MAX_COINS ceiling, strict-true `done` and determinism. `tests/touch.test.mjs`
pins the new verb. `scripts/test-round287.mjs` boots the real game and walks
the whole route (12 checks): the wish is offered first with the look behind it,
the coin mesh exists hidden at the authored spot, the shared perform spends
exactly one coin, sets the flag, shows the coin and pays no standing, the look
still answers, a second toss is refused, an empty purse is refused without the
wish being offered, the flag round-trips through the frame sync keeping the
coin visible in the fountain group, a screenshot is saved
(`output/playwright/round287-fountain-wish.png`, byte size only — no visual
inspection claimed), no page errors, and the quality tier and adaptive flag are
restored.
