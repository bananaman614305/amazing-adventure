## Current task

Round 179 (**The owed readings**) is complete at head `ad760ae` on `grunt/round179-owed-readings`. Two independent halves, each implemented and reviewed:

1. **The recording toast names the readings still owed.** `src/fourthmap.js`: `recordMapReading` now appends `Still owed: dusk, night and dawn.` (built from `missingReadings` via the new total `joinList`), so a player who just climbed down from the terrace knows which hour they are missing without walking back to Sable.
2. **One source of truth for the shared sentences.** `joinList` (list as prose) and `mapsInHandLine` (the all-in-hand completion line) live in `src/fourthmap.js`; `src/mapjournal.js` imports them instead of keeping private copies. Found while integrating: the toast said "in hand — bring them" while the journal said "in hand. Bring them", so the same finished map was described two ways. A cross-check test pins the toast's clause and the journal line to the same shared sentence at every step.

New `scripts/test-round179.mjs` (wired as `npm run test:round179`): boots the real game, takes Sable's errand through her own dialogue, records day then dusk, saves the mid-errand state, reloads the page, and asserts the reloaded page still owes night and dawn, then records night and dawn for all four held. Checks: 11/11.

Checks at `ad760ae`: full unit suite **2499 pass, 0 fail** (includes the preview-matches-sources check; dist rebuilt and committed in the same round). Desktop browser suite **463/463**, exit 0. Round 179 browser check **11/11**.

## Next steps

1. Queue `grunt-release verify release tests|browser|mobile` at head `ad760ae` with the tree **frozen** (no edits, no commits until all three are `completed` with exitCode 0 and `unchanged: true`), poll the ids, then `grunt-release prepare --head ad760ae... --branch grunt/round179-owed-readings --title "Round 179: name the owed readings" --body-file /worker/state/outbox/release-body-r179.md --verification-id` ×3, self-review with `grunt-release review` (≤2000 chars), and `advance`; verify the exact Pages build against `dist/` before reporting deployed.
2. Write `/worker/state/outbox/release-body-r179.md` from the round facts (2499 unit tests, 463 desktop checks, 11 round-179 checks, shared joinList/mapsInHandLine, save/reload owed-readings proof).
3. Refresh `/worker/state/outbox/needs-supervision.json` with head `ad760ae` and the Round 179 status.
