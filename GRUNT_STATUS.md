## Current task

Round 174 — **scoped and in progress on branch `grunt/round174-terrace-reach`** (off `grunt/round173-dead-exports`). Two fixes found by the Round-172 follow-up survey, both small and state-aware:

1. **Sable's terrace reactions were unreachable for most of the game.** `src/dialogue.js` Sable's talk() computes `hasSeenTerrace = seenTerrace(state)`, `knowsKey = questStatus(state,'key') !== 'none'`, `knowsLanterns = questStatus(state,'lanterns') !== 'none'`; the node with the terrace-reaction choices only runs when *neither* quest has started. Since quest status never resets, any player who has talked to Mara/Halden never sees a single terrace reaction. Fix: merge the reaction choices into the knowsKey/knowsLanterns node whenever `hasSeenTerrace` is true, and add REACTIONS entries for the `lanterns` and `key` quests (currently REACTIONS only covers nightlight/ledger/toll/wicks/tally).
2. **Halden claims the gate is locked proper again after the key quest is done.** `src/dialogue.js:630` Halden's status==='done' node opens with 'Gate is locked proper again. Much obliged.' even though completing the key opens the gate. Fix: branch the opening line on the gate state.

Also pending/recorded: Round 172 release 00a0bca3 at phase `pull_request` (PR #65, head e17a8926), all three receipts exit 0 unchanged:true (tests a48beae1, browser 8cfd562e, mobile fba3e800); Round 171 (release d5df4a2e, head 7fef123) still phase `deploying`, gh-pages still ba9d816c — do not report deployed until gh-pages advances and the exact Pages build is verified; Round 173 (dead-export purge) completed on branch grunt/round173-dead-exports, head 3d5170c, unit 2424/2424, dist rebuilt and committed.

## Next steps
1. Implement Round 174: edit src/dialogue.js (Sable branch, Halden line) and src/terrace.js (REACTIONS for lanterns/key) per the audit; add unit tests in tests/dialogue.test.mjs and tests/terrace.test.mjs (guard: seen_terrace flag false → no reaction choices; flag true + lanterns/key started → reaction choices present; gate open vs closed for Halden's line).
2. Keep the tree clean for the Round 172 release: do NOT commit anything on the release head e17a8926 while any verify job is bound to it. Round 173's commits (5865780, 3d5170c) are on a separate branch grunt/round173-dead-exports, so they do not move the release head.
3. After Round 174 sources are green: `node --test tests/*.test.mjs`, focused `scripts/test-round174.mjs`, commit sources, `node scripts/build-preview.mjs` (needs clean tree), commit dist, regenerate manifest if new files (none expected), then new release round.
4. Watch Round 171 (release d5df4a2e, phase deploying): report deployed only after gh-pages moves past ba9d816c and the exact Pages build matches head 7fef123.
