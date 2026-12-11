## Current task

**Publication is stalled host-side: the merged releases (PR #79, #80, #78)
never deployed, the live Pages site still serves the pre-round-193 build, and
the release records 08f1dc8f (PR #80) and c503557f (PR #79) report
blocked/stale_evidence after a re-advance. Recorded in
`/worker/state/outbox/needs-supervision.json`.**

## Next steps

1. **Recover the host-side deployment stall.** The trusted release state for
   `c503557f-...` (PR #79) and `08f1dc8f-...` (PR #80) was lost when re-advancing
   them flipped them to blocked/stale_evidence. `node scripts/check-pages.mjs`
   is now the exact check that says whether the live site serves the committed
   `dist/` (it currently reports stale: the site serves the 2026-12-04 build).
   The host must re-run the Pages publication for main (head `1e304ed`) and the
   release records must return to deploying. Report deployed only after the
   check passes.
2. **Recover round 191's release** `f1bde81e-4693-4904-9bbc-3837e0e8c0e3`
   (PR #77, blocked on `stale_evidence`) and **round 192's release**
   `9cbfda45-fb58-497c-a4c7-688bd2cd6adb` (PR #78, `release_not_advanced`).
   PR #78 is merged on GitHub but its release record is not advanced. Prepare
   each from its exact head and correct verification ids when the evidence is
   clean; do not retry round 189.
3. **Round 195 and the exact-pages checker are committed.** Round 195 head
   b284ec8 (tests/browser/mobile green there; release id
   `08f1dc8f-dc9c-4859-9dd0-0842b62b0189`), plus
   `scripts/check-pages.mjs` + its preview-test case (uncommitted before this
   note; unit-tested with no network).
4. Re-run the price/time/gate wording audits one agent at a time (the free pool
   hit 429 for the parallel spawns). Only report deployed after the exact Pages
   build is verified via `node scripts/check-pages.mjs`.
