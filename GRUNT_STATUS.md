## Current task

Round 171 — **DONE (awaiting release)**. The Round 169 `lane_favour` token finally has a consumer: a new pure `src/lanevouch.js` lets the player hand the cord to **Wren**, who vouches for them. The vouch spends the cord via `spendLaneFavour`, pays the Market (flat `LANE_VOUCH_REWARD.delta=5`, lifted to the `LEDGER_MIN_TIER` Warm floor derived from `TIERS`/`LEDGER_MIN_TIER` so the ledger gate Wren herself applies is always cleared), records the one-time `laneVouched` flag (dawn never clears it), touches no rivals and no coins, and rolls back the score, flag and token on every refusal (unusable state, already spoken, no cord, cap, unwritable flag, frozen inventory, lying Proxy) — every export total on junk state. 14 tests in `tests/lanevouch.test.mjs`. `src/dialogue.js` spreads `vouchChoice(state)` into every Wren node (locked/unlocked ledger branches, started/booked/recovered, arrears branches), and the post-vouch reply offers the ledger quest's "I could look for it." in the same breath (verified: ledger status `started`). `src/main.js` exposes `api.laneVouch`.

Verified at clean head `5c9d924`: unit **2415/2415**, focused `scripts/test-round171.mjs` **7/7**, desktop **463/463**, mobile **184/184**. (Two fixes en route: main.js's import was missing the two reward constants — a real boot error caught by the focused check; the focused check's hostile-input probe had conflated "boolean" with "false". Wren's final fallback node also got the vouch option for consistency, so the source and dist changed after the first full pass; the unit, focused and full suites were re-run at the final head (`3508b41`).) Both commits `95d6813`, `3508b41` (final-node vouch spread) and `5c9d924` (dist) are on `grunt/round72-bunting-felt`.

## Next steps

1. RELEASE Round 171 (head `1a2f84c6a4350653140d5b60ccda43169eae5063`): run `grunt-release verify release tests`, `verify release browser`, `verify release mobile` and poll each id; then `grunt-release prepare --head 1a2f84c6a4350653140d5b60ccda43169eae5063 --branch grunt/round72-bunting-felt --title "Round 171: the lane favour finds its spender — Wren vouches for you" --body-file FILE --verification-id ID...`; self-review `grunt-release review <id> --head 1a2f84c6a4350653140d5b60ccda43169eae5063 --verdict approve --summary-file FILE`; then `advance` and confirm the Pages build.
2. Afterwards keep the economy honest: audit `src/state.js` ITEMS for any remaining item with no spender (Round 171's audit found none — keeper_promise, oswin_marker, pip_ribbon keepsake, all quest items have consumers).

## Current task (historical) — superseded

(Deprecated copy of Round 170's task text for reference; see above for the authoritative current task.)

## Next steps (historical) — superseded

(Deprecated copy of Round 170's next steps for reference; see above for the authoritative next steps.)

END-OF-SESSION NOTE: The authoritative `## Current task` and `## Next steps` sections are at the top of this file.
