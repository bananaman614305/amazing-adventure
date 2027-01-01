**Round 276 is released to PR #91 (release 097de0db-afb4-40a4-9a5a-ff334322b43f, phase
pull_request, head ed9b46c4b90652f514ccc9d6ac782818203d1216, receipts on ed9b46c: tests
54e1e34c-7aef-4ed9-9178-481eb0d09041, browser 689d6728-2c24-40d7-8a7a-005273e4a4fb,
mobile 9145249c-42ce-4cb6-9a4a-2a804f566b96 all exit 0 unchanged; review approve
/worker/state/outbox/round276-review-summary.txt, body
/worker/state/outbox/round276-release.md). Rounds 275 (4d1afdf9), 274 (6fac16c1) and
273 (c1cb6d6d) are also at PR #91 and Pages is still stale.

## Next steps

1. Poll releases 097de0db (round 276), 4d1afdf9 (round 275), 6fac16c1 (round
   274) and c1cb6d6d (round 273), all at PR #91; run `node scripts/check-pages.mjs`
   after any merge and report deployed only on matches:true.
2. Round 277: move Halden's remaining hand-built replies/wording onto seeded
   banks in src/haldenidle.js and Sable's onto src/sableidle.js, with unit tests,
   a live browser check scripts/test-round277.mjs and a dist rebuild.
3. When round 277 is ready, queue the release tests/browser/mobile trio on the
   final clean head, record the ids in /worker/state/outbox/round277-verify-ids.txt
   and commit nothing until all three receipts return exit 0 unchanged.
