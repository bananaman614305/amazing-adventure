**Round 276 is committed on grunt/round211 (sources ed67ae0, dist f93f6e5, digest 8271e8a9). Pip's errand replies (watched opening, ribbon handover, the note errand's three lines, who-lights, started opening, why-the-wall, the lantern hook and plea) and Oswin's sell-node wording (pitch, already-owned, bought with a guarded price, coins-first) move onto seeded two-entry banks in src/pipidle.js and src/oswinidle.js; dialogue.js draws them with idleRng, and the unused memoryFor import is gone. Tests: tests/pipidle.test.mjs and tests/oswinidle.test.mjs (first variant equals the original, alternate reachable, hostile rng total), scripts/test-round276.mjs 15/15 PASS live, full unit suite 3323/3324 before the dist rebuild (the one failure was the stale preview) and preview/manifest 21/21 after. Notes: notes/round276-design.md.**
**Round 262 is released to PR #90 (release ffb8861c-57c7-493e-b353-0b141571c93a, phase pull_request, head d897f1e780820982c2140e934f10100ed24e1a61, receipts on d897f1e: tests d33acaa6-00aa-4d2d-9bbf-9c3788e77bbc, browser b07c4075-2e3e-4094-a09d-7fb8063b0096, mobile 5f64d1c9-83a7-46a5-b158-89e620c690b2 all exit 0 unchanged; review approve /worker/state/outbox/round262-review-summary.txt, body /worker/state/outbox/round262-release.md).** the lane's covered readings (describe weather/damp/eave/paving sentences and the HUD pill phrase) now follow the player's spot under the canopy instead of the whole lane rectangle; the open gate approach and far dark end read as open sky and soaked paving.** New pure module src/laneends.js (lanePoint, laneCovered, laneOpen reading rainCoveredPoint's box; no point or junk point keeps the old area-only answer, total). weatherSentence/groundDamp/eaveDrips/pavingSoaked/weatherHUDPhrase/weatherHUDText take an optional point; describeState takes options.spot; main.js passes player.position for Key C, touch describe, api.describe, refreshHUD and api.weatherHUD. Evidence: tests/laneends 8/8, affected announce suites 101/101, scripts/test-round262.mjs 8/8 PASS (112-sample sweep, 0 mismatches, screenshot round262-lane-ends.png 881062 B size-only, no page errors). Rain bed cover factor / audio setArea stay area-only (next candidate).**Round 262 is released to PR #90 (release ffb8861c-57c7-493e-b353-0b141571c93a, phase pull_request, head d897f1e780820982c2140e934f10100ed24e1a61, receipts on d897f1e: tests d33acaa6-00aa-4d2d-9bbf-9c3788e77bbc, browser b07c4075-2e3e-4094-a09d-7fb8063b0096, mobile 5f64d1c9-83a7-46a5-b158-89e620c690b2 all exit 0 unchanged; review approve /worker/state/outbox/round262-review-summary.txt, body /worker/state/outbox/round262-release.md).** The lane's covered readings (describe weather/damp/eave/paving sentences and the HUD pill phrase) follow the player's spot under the canopy (src/laneends.js lanePoint/laneCovered/laneOpen reading rainCoveredPoint's box; sentences and describeState options.spot; main.js passes player.position); the open gate approach and far dark end read as open sky and soaked paving. Evidence: tests/laneends 8/8, affected announce suites 101/101, scripts/test-round262.mjs 8/8 PASS (112-sample sweep 0 mismatches, screenshot round262-lane-ends.png 881062 B size-only, no page errors). Previous: round 261 released to PR #90 (release ac4dacc6, head 5807a11).## Current task

Round 276 is committed on grunt/round211 (sources ed67ae0, dist f93f6e5) and its
release verification trio (tests/browser/mobile) is being queued on that head;
ids are recorded in /worker/state/outbox/round276-verify-ids.txt. Do not commit
anything until those receipts return exit 0 unchanged, then prepare, review and
advance the release. Round 275 is released to PR #91 (release
4d1afdf9-94d1-4bb0-9dbc-0022a8f4a252, phase pull_request, receipts 0eda7abe /
eabf2536 / 18d8bb84); rounds 274 and 273 are also at PR #91 and Pages is still
stale (check-pages matches false).

## Next steps

1. Collect the round 276 verification receipts (ids in round276-verify-ids.txt);
   commit nothing until they return exit 0 unchanged. Then write the release
   body and review summary, `grunt-release prepare`, review approve, advance to
   pull_request, and record the release id here.
2. Poll releases 4d1afdf9 (round 275), 6fac16c1 (round 274) and c1cb6d6d (round
   273), all at PR #91; run `node scripts/check-pages.mjs` after any merge and
   report deployed only on matches:true.
3. Round 277: survey the remaining literal dialogue strings in dialogue.js
   (Mara, Halden, Wren, Sable branches) for the next pure-bank pass, or another
   playable improvement of similar size.
