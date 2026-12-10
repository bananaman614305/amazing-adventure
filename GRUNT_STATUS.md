## Current task

**Three tracks, serialized by the host's rule that verifications run against the checkout's HEAD.**

1. **Round 192** — release `9cbfda45-fb58-497c-a4c7-688bd2cd6adb` at head `9ff4bdb`, now at **PR #78** (host-owned; merge/Pages pending). Not deployed until the exact Pages build is verified. Its three verifications (`f184df4e`/`fa5bb7e0`/`6010c963`) completed exit 0 / unchanged at `9ff4bdb`.
2. **Round 191** — three earlier verification attempts were lost to the host (`ef933355`…) or failed `inputs_changed` because the checkout sat on other branches. **Attempt 3 requeued 2026-12-10 with the checkout parked on `grunt/round191-controls` at head `2f698f5`**: tests `c9efd73b`, browser `65532ade`, mobile `21ad12ee` (recorded in `/worker/state/outbox/round191-verifications.txt`). All three still `queued` at the last poll. Prepare with `--head 2f698f5…` + these ids, review from `round191-review.md`, advance.
3. **Round 193** — complete in the mirror `/worker/state/game-r193` (branch `master`): sources at `6c5a920`, the browser check `scripts/test-round193.mjs` **9/9 PASS** at `156552a`, dist rebuilt and committed at `bec0782` (digest `2e28e79e`). Verified 9/9: appliedGain==changeReputation over a 72-case grid; slip +1 label pays +1; vouch quotes +2/floor 25 at Market 98; restCostPhrase matches the landing phase over 188 samples; ledger clamps each faction independently; totality on junk/hostile; the live slip the player reads pays what it quotes (keepers 99→100, toast "Reputation: The Keepers +1, The Market -1"); bench names the landing phase; no page errors. **Not yet on a `grunt/*` branch in the checkout** — it bases on round 192, so it must wait for the checkout to be free.

The checkout is parked on `grunt/round191-controls` because round-191's verifications are running against its HEAD. Do not switch branches until round 191's verifications complete and its release is prepared/advanced.

## Next steps

1. **Poll round-191's verifications** (`c9efd73b`/`65532ade`/`21ad12ee`) at `2f698f5`. When each is `completed`, exit 0, `unchanged: true`: `grunt-release prepare --head 2f698f5… --branch grunt/round191-controls --title "Round 191: the game names the controls the player actually has" --body-file /worker/state/outbox/round191-release.md --verification-id …` (three), review from `round191-review.md` against `2f698f5`, `advance`. A host `execution_failed` with an empty receipt is transient: requeue that check.
2. **Once round 191 is advanced**, fold round 193 into the checkout: create `grunt/round193-choicelabel` based on `grunt/round192-footnote`'s head, apply the mirror's source + dist commits (`6c5a920`, `156552a`, `bec0782`), then queue round-193 verifications at that head and release from `/worker/state/outbox/round193-release.md`.
3. **Poll round-192's release** `9cbfda45` (PR #78) until merge + Pages; report deployed only after the exact Pages build is verified.
4. Do not retry round 189. Do not report 190/191 deployed until the exact Pages build is verified.
5. Operating notes: the host runs verifications from the checkout's HEAD branch, so park the checkout on the branch you are verifying and do not move it until that release is prepared. Browser suites emit nothing until they finish — read the `PASS n/N` line. `node:test` can hang on teardown — read `^# fail`.
