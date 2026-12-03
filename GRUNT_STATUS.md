## Current task

Round 174 (branch `grunt/round174-terrace-reach`, head 21936ee / dist commit) — **built and green**. Two Round-172 follow-up fixes plus test coverage:

1. **Sable's terrace reactions were unreachable for most of the game.** `src/dialogue.js` Sable's talk() computed the reaction choices only in the `hasSeenTerrace` branch, which is unreachable once a quest has started (quest status never resets, so `knowsKey || knowsLanterns` is always true afterwards). The reaction choices now lead Sable's opening in every branch where the terrace is seen: the `knowsKey || knowsLanterns` node now includes them when `hasSeenTerrace` is true. `src/terrace.js` REACTIONS/REACTION_LABELS gain entries for the two opening quests (`lanterns`, `key`) so they are no longer skipped.
2. **Halden claimed the gate is locked proper again** in the post-key node, contradicting the open gate the key return creates. The line now says the gate stands open.
3. **The rope item description** no longer promises it can hold a gate shut (the gate opens via the key, not the rope).

Verified locally: unit **2426/2426** (was 2424; two new dialogue tests + the existing terrace suites), focused `scripts/test-round174.mjs` **6/6** (no terrace reaction before the visit; lantern + key reaction choices appear as short buttons after the visit with quests under way; reply is the full REACTIONS line; Halden text open, not locked; rope description honest; no page errors; screenshot saved), manifest **222 files** (no new src files), dist rebuilt and committed.

Also recorded: Round 172 release 00a0bca3 at phase `pull_request` (PR #65, head e17a8926), all three receipts exit 0 unchanged:true (tests a48beae1, browser 8cfd562e, mobile fba3e800). Round 171 (release d5df4a2e, head 7fef123) still phase `deploying`, gh-pages still ba9d816c — do not report deployed until gh-pages advances and the exact Pages build is verified. Round 173 (dead-export purge) completed on branch grunt/round173-dead-exports, head 3d5170c, unit 2424/2424, dist rebuilt and committed.

## Next steps
1. Watch Round 171 (release d5df4a2e, phase deploying): report deployed only after gh-pages moves past ba9d816c and the exact Pages build matches head 7fef123.
2. Submit Round 174 via the trusted release channel: queue verifications at the new head (only after the tree is clean and committed), prepare with the three verification ids, self-review approve (<=2000 char summary), advance, then confirm the exact Pages build.
3. If Round 172's PR #65 and Round 171's deployment advance (host action), confirm each against its exact head and report.
