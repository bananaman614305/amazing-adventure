## Current task

**Round 208 in progress: the ledger deduction (Cob + Oswin's three
letters).** All code, unit tests, reachability proof, dist/ and release
records are in place. HEAD is `81a4248` on `grunt/round205`.
Design: while the hunt is 'started', Cob (barrel, pattern) and Oswin
(pledge) hand over letters via the ledger question. The first letter
sets ledger_clues, which opens the barrels without the rumour; the
close is recoverViaDeduction (ledgerclues.js) — it walks the quest
'started'->'booked' then calls recoverLedger, because the state
machine only records 'recovered' through the booked door. The
world's setLedgerVisible reads the flag; the proof keys the quest
step and the three letter items but NOT the four clue flags (they
are read only by the offers the dialogue enumeration already covers).

Round 208 release `fa3d386e-61a5-4c4a-a373-f668a5587202` is
prepared and approved (review recorded in
`/worker/state/outbox/round208-review.md`), head
`81a4248cd4e17c5c7571531116976594808a63ea`, all three verifications
(tests 453a6e26, browser 3efa25f0, mobile 23b68ce3) exit 0
unchanged:true. It is now at phase `pull_request` (PR #83); the
host will merge and deploy. Pages still serves the older
91d566c4 build until then (check-pages matches:false).
Moot/blocked records, do not re-advance:
408c88c6, 71d1c840, 08f1dc8f, c503557f, 9cbfda45, f1bde81e.

## Next steps

1. Poll the release phases (7ba48b3b, 4cb3a8a2 for PR #83;
   fa3d386e for round 208) until merge/deploy; then
   `node scripts/check-pages.mjs` — report deployed only on
   matches:true for the exact served build.
2. Close out the blocked round-205 release
   `0435c38f-51dd-4fac-b75e-514c098871ba` (phase
   verification_required); do not re-advance the moot records.
3. Rewrite GRUNT_STATUS.md with the final current task and next
   steps (deployment evidence included).
