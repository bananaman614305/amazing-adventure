## Current task

**Round 144 (speak the standing change from the lane-lamp and wick chores):
complete at exact head 54883ad67418d78742d6184c3f97a4435481b1d8, published as
PR #59.**
Added pure `src/choreannounce.js` and `tests/choreannounce.test.mjs` (11 tests, all
pass) plus `scripts/test-round144.mjs` (9 checks, all pass). `choreAnnouncement`
derives the standing sentence from the same before/after reputation diff the
dialogue path uses, in fixed Keepers/Market/Watch order, while deliberately not
repeating the chore's own coin line. `performLaneLighting` and
`performWicksTrim` in `src/main.js` now snapshot reputation before the mutation
and announce the diff afterwards (dropping the drifted "Traders will remember
it." tail), and `performWicksTrim` is now exposed on the public API. Added to
`REQUIRED_FILES` and manifest regenerated (198 required files); dist rebuilt
and committed. Fixed the desktop suite's moon-disc check to read the night
interior at 120s and pin the 105s midpoint as a blend (round 136's continuous
opacity made the old 105==1 assertion stale). Unit suite at this head:
1966/1966 pass (exit 0). Mobile suite: 185/185 pass (exit 0, 4 profiles).
Desktop browser suite: 464 PASS, 0 FAIL. Playthrough: 15 coins, 3 items, story
complete, epilogue present.

## Next steps
1. Round 145 (in progress): `syncPhase` in `src/main.js` toasts the dusk and
   dawn transitions but never passes them to `announce()`, so a screen-reader
   player never hears the day change. Add pure `src/phaseannounce.js` + tests,
   wire it into `syncPhase`, manifest, browser check, suites, dist.
2. Read `/worker/state/outbox/publish-result.json` next cycle; the trusted
   channel remains blocked by host git/size limits, so continue the PR-only
   fallback (`publish.json` + end turn).
3. Choose the next small playable/visual improvement.
