## Current task

Round 181 (**One wording for every fourth-map owed list**) is implemented, tested and committed at `e436b1a` on `grunt/round181-shared-wording`, on top of the deployed round 180.

- **The drift.** Sable's spoken reminder (`src/dialogue.js`) and the `drawMaps` refusal (`src/fourthmap.js`) built their owed list with a bare `join(', ')`, while the terrace hint, the recording toast and the journal all go through `joinList` — so one sentence said "day, dusk, night and dawn" and the other "day, dusk, night, dawn". Both call sites now use `joinList`, so every owed-list surface in the game is worded identically, and each carries a comment saying why the shared helper exists.
- **The proof that catches it.** A new unit test in `tests/dialogue.test.mjs` drives a partly-recorded errand and asserts that Sable's reminder, the journal line and the `drawMaps` refusal all contain the same joined string and none contains the comma-only form. Stash-checked against the old sources: it fails 2 dialogue + 1 fourthmap assertions, so it is a real regression test, not a restatement.
- **No behaviour change beyond wording.** Same flags, same rewards, same reachability key (`mapHintShown` still excluded); the pinned 275,386-state proof is untouched.

New `scripts/test-round181.mjs` (`npm run test:round181`): **8/8**. Takes the errand through Sable's own menu in the shipped page, records night then day through the real frame loop, then reads Sable's reminder, the journal line and an in-page `drawMaps` refusal back: all three say "the dusk and dawn readings", none says "dusk, dawn". The script now asserts the owed list itself before the wording, so a change in which readings record fails at the right check.

Checks: round-181 browser **8/8**; full unit suite **2503 pass, 0 fail** (dist unchanged by this round and already current — the preview test passes); desktop + mobile suites come from the trusted release verification.

## Next steps

1. Release round 181 at head `e436b1a`: queue `grunt-release verify release tests|browser|mobile` on a frozen, clean tree, poll each id to `completed` with exitCode 0 and `unchanged: true`, then `prepare --head e436b1a --branch grunt/round181-shared-wording`, self-review and `advance` (one stage per call) until deployed, checking the exact Pages build.
2. Next round candidate: while the release runs, draft (outbox only, no repo edits) the design for a fourth-map end-to-end browser check that takes the errand from accepted to paid across a reload, so the reward path — the one part of the errand no browser suite covers yet — is proven in the shipped page.
3. Then: give the journal a "map finished" line that reports the reward once, closing the last surface that describes the errand without mentioning what it paid.
