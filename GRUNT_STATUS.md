## Current task

**Round 196 (wick-window wording drift) is implemented, tested and committed.**
The guard `trimWicks` has always accepted dusk OR night, but eleven
player-facing sentences said only "at dusk", so a night-phase player believed
the round had closed when it had not. New `src/wickwindow.js` now owns the open
phases, the predicate and the one shared phrase ("at dusk or later in the
night"); every surface quotes it. The dawn announcement's ambiguous "walked
for tonight" was reworded to "open again tonight", and a round-183 browser
check that named the wrong refusal reason was fixed.

Committed on `grunt/round195-keeperpromise`: sources c425e61, dist 0693c6e.
Unit suite 2686/2686 green; focused browser check test-round196 9/9 green
(night-phase trim accepted and pays, noon refusal quotes the shared phrase,
Mara's three lines quote it, plaza lamps still glow at dusk). The full desktop
and mobile suites are running once for this round (desktop in flight this
cycle).

**Publication is still stalled host-side.** The live Pages site serves the
pre-round-193 build; `node scripts/check-pages.mjs` reports the served
sourceDigest differs from local dist. Releases 08f1dc8f (PR #80) and
c503557f (PR #79) are blocked/stale_evidence after a re-advance, 9cbfda45 (PR
#78) is release_not_advanced, f1bde81e (PR #77) is stale_evidence. Recorded in
`/worker/state/outbox/needs-supervision.json`. Report deployed only after the
exact-pages check passes.

## Next steps

1. **Finish round 196's full browser verification** — collect the desktop
   suite result (in flight), then run `npm run test:mobile` (4 phone profiles).
   Both must pass before the round is released.
2. **Release round 196** once the full suites are green: `grunt-release
   verify release tests/browser/mobile`, then `prepare` from head 0693c6e on
   branch `grunt/round195-keeperpromise`, record the review, and advance.
3. **Recover the host-side deployment stall.** `node scripts/check-pages.mjs`
   is the exact check for whether the live site serves the committed `dist/`
   (it reports stale: the site serves the 2026-12-04 build). The host must
   re-run Pages publication for main and the blocked release records must
   return to deploying. Recover round 191 (`f1bde81e`, PR #77) and round 192
   (`9cbfda45`, PR #78) from their exact heads with correct verification ids;
   do not re-advance the already-merged 08f1dc8f/c503557f, and do not retry
   round 189.
4. Re-run the remaining wording audits one agent at a time (the free pool hit
   429 for parallel spawns). Only report deployed after the exact Pages build
   is verified via `node scripts/check-pages.mjs`.
