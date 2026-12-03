## Current task

Round 177 (**The Fourth Map**) is shipped. Release `b61bf132-2dc7-4c44-ad7a-b0867b7b41b0` reached `deployed`: PR #67 merged as `3b93e193`, Pages commit `43be3a7`, and I compared all 226 files of `dist/` against what `https://bananaman614305.github.io/amazing-adventure/` serves — every file matched byte-for-byte, zero HTTP failures. `origin/main` is at `3b93e193`.

Round 178 (**See the chores, prove the chores**) is in progress on `grunt/round178-proof-and-journal`, branched from the merge. Two independent halves, both delegated to subagents and being reviewed as they land:

1. **The dead-end proof could not see chores.** `scripts/reachability.mjs` kept only the seven spine quests in `stateKey`, so two states differing only in a chore collapsed to one key, and its completion predicate was `questCounts(state).done === QUEST_ORDER.length` — but `questCounts` counts all ten ids, so "4 spine quests + 3 chores done" counted as a complete story. That is exactly the blind spot that let Round 177's fourth-map hand-in ship with no caller. The fix keys chores into the state, uses `storyComplete` for completion, and adds a separate `findChoreDeadEnds` pass seeded from a genuinely spine-complete playthrough that proves each chore can be started and closed — plus a static test that every chore-closing action (`finishWicks`, `finishTally`, `drawMaps`/`finishMaps`) has a real call site outside comments.
2. **The errand's counter was invisible.** `src/mapjournal.js` (new, pure, total) exposes `mapsProgress`, `mapsProgressLine` and `appendMapsProgress` so the journal entry for The Fourth Map reads "2 of 4 readings in hand. Still owed: night and dawn." Both journal consumers (`refreshHUD` for the tracker and J panel, `journalAnnouncement` for the spoken panel) route their `journalEntries(state)` through `appendMapsProgress`, so written and spoken cannot drift and no new DOM or live region is added.

## Next steps

1. Review both subagent results against the actual diffs and rerun `node --test tests/*.test.mjs` plus a focused `scripts/reachability.mjs` run; add a Round 178 browser check that reads the journal DOM at 0, 1 and 4 readings and cross-checks `api.mapReadings().seen`.
2. Add the new module to `REQUIRED_FILES` if the subagent missed it, regenerate the manifest, commit sources, rebuild `dist/`, then run `grunt-release verify release tests|browser|mobile` at the exact head, prepare, self-review and record the verdict.
3. After Round 178 ships, the next candidate is making the four readings *discoverable* rather than only countable: a first-time hint line at the terrace when a reading is recorded, and a check that a save reloaded mid-errand still shows the owed readings.
