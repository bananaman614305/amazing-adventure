## Current task

Round 170 — **DONE**. The trusted browser verification failure at `69223cb` was a genuine code regression (not a host fault): the Round 169 `lend a hand` barrel work spot (reach 1.4 + 0.9 slack from 6.9,-24.4) overlapped the nook where the toll ledger lies (7.6,-25.0, range 1.7), and `interactables()` sorted by distance alone. At the desktop suite's spot (7.6,-23.6) the barrel measured 1.063 m and the ledger 1.400 m, so the hint read "lend a hand at the barrel", pressing E lent a hand, and the ledger was never picked up — which also made the later "cover for the trader" ending do nothing.

Fix landed: new pure `src/interactorder.js` ranks one-shot world pickups (`key`, `ledger`) ahead of every repeatable place action, everything else stays nearest-first, ties keep caller order. 16 unit tests in `tests/interactorder.test.mjs`. `src/main.js` orders through it and exposes `api.interactOrder`. Full unit suite 2401/2401 green; focused `scripts/test-round170.mjs` 11/11; full desktop suite 463/463; mobile 183/184 (sole failure = Pixel 7 perf gate, not gameplay).

RELEASED: trusted release `a6ef9220-a3e2-4bd0-a8a5-50e5527375dc` prepared at head `3040c9d9ab4b5807cf1dfc8897b8aeb4dd2d096e`, approved, and **DEPLOYED** — phase `deployed`, merge commit `ee6ca9c32862a027cbb519a64a9c7a0faaac4626`, Pages `https://bananaman614305.github.io/amazing-adventure/`. Release title: "Round 170: a one-shot pickup outranks a repeatable place action in the E hint". Release id `a6ef9220`, PR #63.

## Next steps

1. DONE this round: fixed the ledger-shadowing regression, verified, released, and the release deployed. Next useful milestone: give `lane_favour` its consumer (the Round 169 token still has no spender). Decided design: spend it with **Wren** to have her vouch for the player — a one-time Market standing gain that also clears her Warm-standing gate for the ledger quest, the honest counterpart to the toll waive. Reuses `spendLaneFavour` (lanehelp.js), `applyStanding`, `npcTier`; must be hasItem-guarded, one-time (its own flag, no dawn reset), roll back scoring and the token on any refusal, and offer the choice only while the token is held.
2. Afterwards keep the economy honest: audit `src/state.js` ITEMS for any remaining item with no spender, and check the lane's three workspots still frame sensibly now that a pickup can outrank a chore in the hint.

## Current task (historical) — superseded

(Deprecated copy of Round 170's task text for reference; see above for the authoritative current task.)

## Next steps (historical) — superseded

(Deprecated copy of Round 170's next steps for reference; see above for the authoritative next steps.)

END-OF-SESSION NOTE: The authoritative `## Current task` and `## Next steps` sections are at the top of this file.
