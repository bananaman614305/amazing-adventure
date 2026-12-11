# Round 187 plan — the flags speak, and the spent rewards stop lying

Two independent parts, two subagents.

## Part A — three silent world flags speak (statechanges.js + main.js)

Three flags flip content open with no player-facing line: `dues_paid` (opens Wren's ledger), `laneEverLit` (opens Oswin's night work), `seen_terrace` (opens Sable's fourth-map errand). Give them a single pure wording source.

- New pure export `flagChanges(before, after)` in `src/statechanges.js`. It takes the two flags snapshots (the `flags` objects `snapshotForAnnouncements` already copies) and returns `[{ kind: 'gain', text }]` for any of the three named flags that went false→true. Total on hostile input (null/arrays/throwing getters). New text constants.
- Wire it into the three flip sites, each of which already snapshots before and computes after:
  - `withAnnouncements` (src/main.js:339) — add a `flagChanges(before.flags, after.flags)` loop next to the perkChanges loop. This covers `dues_paid` (inside `collectToll`, which dialogue runs under withAnnouncements) with zero new call-site code.
  - `performLaneLighting` (src/main.js:1406) — it already does `const before = snapshotForAnnouncements(); ... lightLaneLanterns(...)`. Announce `flagChanges(before.flags, snapshotForAnnouncements().flags)` alongside the existing choreAnnouncement.
  - `checkTerraceView` (src/main.js:1599) — inside the `visited` branch, announce the seen_terrace flag change in addition to the existing scenic line. (The existing owed-list `checkMapHint` stays as is.)

Wording (new strings):
- dues_paid: `Oswin's dues are on Wren's book now; her ledger opens to you.`
- laneEverLit: `The lane has seen you light it; Oswin will have work for you now.`
- seen_terrace: `Sable's map errand is open — you have seen the plaza from the terrace.`

Tests: `tests/statechanges.test.mjs` — flagChanges on the three flags (gain fires once, already-true is not a change, hostile snapshots return []).

## Part B — spent rewards stop lying in the journal and epilogue

Five sites render a past grant as if it were still held. Make each conditional on the live state.

- `src/state.js` `journalEntries` (the `done` branch, ~line 970): after picking the base done text, swap to a spent variant when the referenced thing is gone.
  - `lanterns.done` — `hasItem(state,'keeper_promise')` held→keep; spent→"Mara presses three coins into your hand, and her promise was kept — you called it in, and the Keepers' debt is settled."
  - `key.done` — `hasItem(state,'oswin_marker')` held→keep; spent→"...the trader's marker in your pack was good for one favour, and you spent it."
  - `toll.doneBy.waived` — `hasPerk(state,'oswin_favour')` held→keep; spent→"You talked Halden into waiving the toll. Oswin owed you a favour for it, and you called it in."
  - `ledger.doneBy.cover` — `hasPerk(state,'oswin_favour')` held→keep; spent→"...the lane remembers that, and the favour it bought you was called in."
- `src/epilogue.js` `BRANCH_LINES.toll.waived` — `hasPerk(state,'oswin_favour')` held→keep; spent→'You talked Halden into waiving the toll. Oswin kept his money and paid the favour back grudgingly.'

Tests: extend `tests/state.test.mjs` (journalEntries entries for lanterns/key/toll/ledger in both held and spent states) and `tests/epilogue.test.mjs` (the waived line in both states). Ambient `oswin_favour` chatter is already live-gated (src/ambient.js:96-97) — do not touch it.

## Integration
- Both parts are pure-text; add nothing to REQUIRED_FILES (no new module). Part A adds a statechanges.js export (already in REQUIRED_FILES).
- Browser check `scripts/test-round187.mjs` on the real booted page: dues_paid gain spoken after collectToll; laneEverLit gain spoken after lightLaneLanterns; seen_terrace gain spoken after visitTerrace; journal shows spent variants after consuming keeper_promise / oswin_marker / spending the favour; epilogue shows the spent waived line.
- Full unit suite + rebuild dist + commit.

Round 186 release remains in flight (verifications e60e55dd/779ccceb/cca63eb8 still queued on the host); round 187 work proceeds on top of the same branch independently.
