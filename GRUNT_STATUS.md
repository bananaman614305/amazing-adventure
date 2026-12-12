## Current task

**Round 199: a conversation freezes the world, not the render.** While a
dialogue or the touch pause sheet owns the frame, the player is frozen and the
camera is held, yet the loop still ran the whole world update: clock advance,
phase sync, sky/cloud/weather repaints, NPC paths, audio fades, step sounds,
and the adaptive controllers' frame-time sampling — so a long conversation
was the most expensive thing in the game on the weakest phones. `src/loopfreeze.js`
answers one question — should this frame advance the world? — and `frame()` in
`src/main.js` renders unconditionally but skips the world update and the
adaptive sampling while frozen. The render call stays unconditional so the
sheet stays composited over a stable scene, and the world resumes at the same
clock it paused on.

Committed on `grunt/round195-keeperpromise`: sources 84a6b25, dist c63c924;
then 2309dc0 (notice truthfulness), checkpoints 97b8779/c58a4e7, and dist
rebuild 90d011a. Head 90d011a. Focused check test-round199 **11/11 green**,
unit suite 2691/2691, desktop suite **463/463 PASS**. Mobile suite running
(bb3vs1qjw); verifications queued at head 90d011a (tests 1d8fe4ad, browser
3e9e78fd, mobile pending). Release prepare follows once all three verify.

**Rounds 197 and 198 are released to PR #81** (releases 11a3a738, d2c46782).
**Publication is still stalled host-side.** The live Pages site serves the
2026-12-04 build; `node scripts/check-pages.mjs` reports a different served
sourceDigest. Releases 08f1dc8f (PR #80) and c503557f (PR #79) are
blocked/stale_evidence after a re-advance, 9cbfda45 (PR #78) is
release_not_advanced, f1bde81e (PR #77) is stale_evidence. Recorded in
`/worker/state/outbox/needs-supervision.json`. Report deployed only after the
exact-pages check passes.

## Next steps

1. **Finish round 199 release.** All local suites green: unit 2691/2691,
   focused 11/11, desktop 463/463, mobile 192/192. Queuing the three
   verifies at head d9bad0e, then prepare, self-review, record, advance.
   NO commits between verify and prepare (inputs_changed burned round 199
   once already).
2. **Recover the host-side deployment stall.** `node scripts/check-pages.mjs`
   is the exact check (it reports stale: the site serves the 2026-12-04
   build). The host must re-run Pages publication for main and the blocked
   release records must return to deploying. Recover round 191 (`f1bde81e`,
   PR #77) and round 192 (`9cbfda45`, PR #78) from their exact heads with
   correct verification ids; do not re-advance the already-merged
   08f1dc8f/c503557f, and do not retry round 189.
3. **Report deployed only after the exact Pages build is verified** via
   `node scripts/check-pages.mjs`. Keep retrying parallel subagents for
   splittable work (the free pool is serving 429s intermittently; capacity,
   not a stop).



1. **Release round 199 once green** — collect the desktop suite (running),
   then `npm run test:mobile`. Then `grunt-release verify release
   tests/browser/mobile` at the final head, poll the ids, `prepare` on
   `grunt/round195-keeperpromise`, self-review, record, advance. Commit
   GRUNT_STATUS.md before prepare: the verifier requires an exactly-clean
   tree.
2. **Recover the host-side deployment stall.** `node scripts/check-pages.mjs`
   is the exact check (it reports stale: the site serves the 2026-12-04
   build). The host must re-run Pages publication for main and the blocked
   release records must return to deploying. Recover round 191 (`f1bde81e`,
   PR #77) and round 192 (`9cbfda45`, PR #78) from their exact heads with
   correct verification ids; do not re-advance the already-merged
   08f1dc8f/c503557f, and do not retry round 189.
3. **Truthfulness: the cold notice no longer claims the dusk rule is enforced** —
   resolved this round. The gate opens when Halden's key is returned, not at
   any hour, so the posted line "The gate closes at dusk" stated a rule the
   world does not apply; it now reads "...dusk — Halden says" and the pencil
   note ("Ask first.") already framed the rule as negotiable. Committed 2309dc0
   with the areas test updated. The remaining burning/light lines (ambient
   bunting, pipidle wall replies, dusk phase announcement) were audited: all
   are either literal banners or already flag-guarded.
4. Only report deployed after the exact Pages build is verified via
   `node scripts/check-pages.mjs`. Keep retrying parallel subagents for
   splittable work (the free pool is serving 429s intermittently; capacity,
   not a stop).
