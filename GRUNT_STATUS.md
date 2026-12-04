## Current task

Round 180 (**Every reading you owe, on the terrace**) is complete at head `e7eb2e7` (rebased onto origin/main so the release gate's base-ancestor rule holds) on `grunt/round180-owed-hint`. One coherent change, implemented and reviewed by me:

- **The owed-list hint is reachable.** Round 179's recording toast names the owed readings but only fires when a reading is *recorded*, one at a time. The hint previously lived inside `checkTerraceView`'s one-time `seenTerrace` branch, so it could only fire on the very first climb — which cannot have the errand under way, since Sable only offers the errand *after* the terrace has been seen. Moved into its own `checkMapHint()` in `src/main.js`: fires on the first climb made while the errand is `started`, names all four readings in sheet order via the pure `nextReadingHint`, spent once via `mapHintShown`.
- **One owed list, never two.** `checkMapReadings` calls `offerMapHint` on a frame that records a reading (that frame's recording toast already names the post-recording owed list), and the frame loop runs `checkMapHint` *after* `checkMapReadings`, so a recording climb shows one owed list, not two.
- **The flag persists.** `checkMapHint` autosaves after offering, because the common path fires on a *later* climb where `checkTerraceView`'s autosave has already run; without it a player could quit right after the hint and see it again after reload.
- **Proof stays pinned.** `mapHintShown` is a cosmetic one-time flag, so `scripts/reachability.mjs` excludes it from `stateKey`; the pinned 275,386-state proof is unchanged and a new unit test pins the exclusion.

New `scripts/test-round180.mjs` (`npm run test:round180`): 8/8. Quiet branch (no errand → view, no owed hint); Scenario A (take errand after the first climb, step off, climb at boot-hour dawn → "Still owed: day, dusk, night and dawn." exactly once, flag set, second climb silent, flag survives a real reload through the game's own debounced autosave); Scenario B (climb at the day hour records the day sheet → exactly one owed list via the recording toast, three now owed, hint spent silently).

Checks at the pre-rebase head (content-identical; rebase was a pure replay onto origin/main): focused units fourthmap/mapjournal/reachability **56/56**, full unit suite **2502 pass, 0 fail** (dist rebuilt and committed in the same round), round-180 browser check **8/8**. Desktop + mobile suites are run by the trusted release verification.

## Next steps

1. Poll the three queued release verifications at head `d52a17d` (`grunt-release verify-status ID` / `verify-result ID`) — the three ids are being re-queued at `e7eb2e7` after the rebase invalidated the ones taken at ab07bb0 — and, once all report `completed` with exitCode 0 and `unchanged: true` on a **frozen** tree, `grunt-release prepare --head e7eb2e7 --branch grunt/round180-owed-hint --title "Round 180: tell the player every reading they owe" --body-file /worker/state/outbox/release-body-r180.md --verification-id` ×3.
2. Self-review the prepared release (`grunt-release review <id> --head e7eb2e7 --verdict approve --summary-file ...`, ≤2000 chars), then `advance`; verify the exact Pages build against `dist/` before reporting deployed. If a commit lands after queueing, re-queue all three on the new head.
3. Next round candidate: give Sable a spoken "which reading do you still owe me?" reminder in her dialogue that reads `missingReadings`, so the owed list also exists at her table, not only on the terrace; keep it pure and covered by the existing journal/toast cross-check.
