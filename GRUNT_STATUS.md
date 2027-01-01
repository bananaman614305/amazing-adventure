**Round 277 is committed on grunt/round211 (sources bd46546, dist 8553f13, digest 71b588a8): Halden's and Sable's reply lines now come from seeded two-entry banks in src/haldenidle.js (19 exports) and src/sableidle.js (13 exports), wired in src/dialogue.js, with unit tests (haldenidle 44, sableidle 46, dialogue 170), a live browser check scripts/test-round277.mjs 12/12 PASS and notes/round277-design.md; full unit suite 3328/3328. The release trio is queued next.**

## Next steps

1. Queue `grunt-release verify release tests`, `browser` and `mobile` on the clean round 277 checkpoint head, save the ids in /worker/state/outbox/round277-verify-ids.txt and commit nothing until all three receipts return exit 0 unchanged; then write the release body and review summary and prepare / review approve / advance (PR #91).
2. Poll releases 097de0db (round 276), 4d1afdf9 (round 275), 6fac16c1 (round 274) and c1cb6d6d (round 273), all at PR #91; run `node scripts/check-pages.mjs` after any merge and report deployed only on matches:true.
3. Next round candidate: the remaining literal dialogue (Wren, Cob) onto seeded pure banks, same pattern as rounds 276-277.
