# Round 267 — Oswin's rope strings the lane's bunting taut

Oswin's stall has sold a coil of rope since round 76 (`OSWIN_WARES`, 3 coins,
one-time) and nothing in the world ever asked what it was for: it cost coins
and sat in the pack as a receipt. The lane's middle bunting strand has hung
low and sagging since the lane was built. This round ties the two together.

- `src/buntingrepair.js` (new, pure) — the rule for standing under the
  `bunting-mid` lanecarries strand with the rope in the pack and making it
  taut once. Exports `BUNTING_REPAIR_ITEM` ('rope'), `BUNTING_REPAIR_FLAG`
  ('laneBuntingHitched'), `BUNTING_REPAIR_LINE`, `buntingRepairPoint`,
  `buntingRepairAt`, `buntingRepairDone`, `canHitchRope`, `hitchRope`,
  `buntingRepairHint`. Pay-then-consume guarded both ways: the rope is removed
  first and restored if the flag write does not stick. No coins, no standing,
  no clock cost; one-time, no dawn reset.
- `src/world.js` — the middle strand's rope and pennants are collected during
  the bunting build; `environment.setBuntingHitch(on)` re-hangs them taut at
  `strand.y` / `strand.y - 0.11` (sagged as authored when off). Other strands
  are untouched, and the per-frame flutter pass only writes rotation.
- `src/main.js` — a `bunting` interactable when `buntingRepairHint` is
  non-empty; `performHitchRope()` toasts/announces the line, calls
  `setBuntingHitch(true)`, cues 'work', refreshes HUD and autosaves;
  `syncPickups()` re-applies the strand from the saved flag each frame;
  `api.buntingRepair` exposes the rule and `perform()`.
- `src/touch.js` — `interactLabel('bunting')` is 'Tie' (pinned in
  `tests/touch.test.mjs`).
- Tests: `tests/buntingrepair.test.mjs` 19/19; manifest + lanehelp +
  interactorder + touch + lanecarries 89/89 plus touch 43/43.
- Browser: `scripts/test-round267.mjs` 9/9 PASS; screenshot
  round267-bunting-taut.png 789739 B (size only); no page errors.
