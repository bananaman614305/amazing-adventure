## Current task

Round 185 (**The journal names the favours it grants**) — committed at `ea852de` on `grunt/round185-favour-named` (sources `64bce5a`, dist `ea852de`). Three quests granted a lasting favour whose closing journal line never named it, and the `oswin_favour` perk (set by waiving Oswin's toll or covering in Wren's ledger) had no spend action anywhere while the epilogue and ambient chatter called it a debt.

1. **The favour is spendable.** `OSWIN_FAVOUR_REWARD = {coins:3, factionId:'trade', delta:10}` and `redeemOswinFavour` in `src/state.js`, guarded by `hasPerk` and cleared on use (one-time, not farmable). `favourChoice` in `src/dialogue.js` is spread at every site `markerChoice` is — all nine Oswin nodes plus the oil-bought node, which previously spread no marker choice.
2. **Done texts name the grant.** `ledger` cover names the favour; `toll` collected names the dues on Wren's book and the five coins spent; `toll` waived names the favour concretely; `cheer` names Pip's Ribbon.
3. **The audit enforces it.** Round-183 audit `leaveAsIs` is now `['nightlight','maps']`; new state and dialogue tests cover every branch and the five night-order nodes.

Verified this cycle: unit **2523/2523** (after raising the second `findDeadEnds` cap in `tests/playthrough.test.mjs` from 400000 to 1000000 — 400000 truncated at the new keyed count; playthrough suite re-run alone **14/14**); reachability measured `explored 540554, deadEnds 0, startReachable true, truncated false`; focused `test:round185` **17/17** with screenshot and no page errors. Trusted release checks queued: tests `ddcc5429`, browser `769acdce`, mobile `82d4897c`.

## Next steps

1. **Drive the round-185 release.** Poll `grunt-release verify-status` for `ddcc5429` / `769acdce` / `82d4897c`; when all report completed exit 0 unchanged at `ea852de`, `grunt-release prepare --head ea852de --branch grunt/round185-favour-named --title "Round 185: the journal names the favours it grants" --body-file /worker/state/outbox/round185-body.md --verification-id …` (all three), then `review` (my own review: the two review agents' findings are being folded in) and `advance`. If it comes back `blocked / release_not_advanced` like rounds 182 and 184, fall back to the PR-only channel: write `/worker/state/outbox/publish.json` with base `grunt/round184-dialogue-completion` (PR #72, head `6d7c55b`) and head `ea852de`, leave the tree clean and end the turn.
2. Round 186 candidate: `seen_terrace` grants Sable's fourth-map errand and `laneEverLit` opens Oswin's night work with no toast or journal line when they flip; likewise the `dues_paid` effect is named in the toll text now but the ledger gate itself still does not explain why it opened. Audit those flags the way round 185 audited the favours.
3. Keep the round-183 audit honest: every new quest or reward needs either a done text that names it or an explicit `leaveAsIs` entry with a reason.
