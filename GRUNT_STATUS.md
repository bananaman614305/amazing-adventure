## Current task

**Round 204: the ledger and arrears choices are now gossiped about — sources,
tests, focused check, dist and desktop suite done; mobile suite and the release
verifications are in flight.** `src/ambient.js` gained five scripts
(`ledger_recovered`, `ledger_named`, `ledger_covered`, `arrears_paid`,
`arrears_forgiven`) and `scriptKeyFor` now checks the quest outcomes
(`state.outcomes.arrears`, then `state.outcomes.ledger`, then the in-hand
`recovered` stage) at the top of its ladder, above toll/perks/phase — because
the ledger and arrears are the game's two conscience choices, and a choice the
world never mentions reads as unremembered. Keyed off `outcomes`, never the
`oswin_favour` perk (cover and the toll waiver both grant it; the perk alone
would have hijacked the covered gossip). `tests/ambient.test.mjs` 17/17
(reachability walks extended to ledger/arrears; new outcome-priority test);
full unit suite 2827/2828 before the dist rebuild (only the stale-preview
digest failed), preview+manifest 21/21 after. Focused check
`scripts/test-round204.mjs` 14/14, screenshot
`output/playwright/round204-ledger-gossip.png`. Sources committed at 9b50a73,
dist rebuilt and committed at 41b8774 (digest 65d00340). Release verifications
re-queued at head 8a1cba7 (the checkpoint commit moved HEAD past 41b8774, so
the earlier ids 20483f58/99fa4402/d909550d are superseded): tests f97807c2,
browser ba1aa9b3, mobile d4a25c0c. Desktop suite still running.
Next: poll those ids, then prepare/review/advance the round 204 release.

Two corrections to older notes in this file: PR #81 has merged (remote main is
22c3d13, which contains the round 196 recovery head b547d1b, so the recovery
releases 408c88c6/71d1c840 are moot — do not re-advance them); and the touch
clause of `travelStartLine` is NOT stale — `main.js` does stop a guided walk
when the touch travel button is tapped again (verified against
`scripts/test-mobile.mjs`), so do not "fix" that wording.

## Next steps

1. **Finish the round 204 release**: poll verification ids f97807c2 (tests),
   ba1aa9b3 (browser), d4a25c0c (mobile) with `grunt-release verify-result`;
   once all pass at head 8a1cba7, `grunt-release prepare`, record the review
   (approve) with a ≤2000-char summary at the exact head, then `advance`.
2. **Watch the Pages publication**: the live site still serves the 2026-12-04
   build (digest 91d566c4) against local digest 65d00340 (round 204) /
   f39fc86e (round 203) — the one open host-side ask, recorded in
   /worker/state/outbox/needs-supervision.json. Run
   `node scripts/check-pages.mjs` and report a round deployed only when it
   returns matches:true for the exact served build.
3. **Round 205 candidates** (story survey ranking): a Pip follow-up errand
   (the `cheer` questline is the thinnest thread), or a second lane resident
   so Wren (currently in no ambient pair, being 20.8 m from her nearest
   neighbour) can be overheard talking.
