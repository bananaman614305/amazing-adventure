## Current task

**Round 143 (announce inventory and standing changes): complete at exact head 14d4ce8e5167fb397045151c5094e105b06e2378.**
Added pure `src/statechanges.js` and `tests/statechanges.test.mjs` (13 tests, all
pass) plus `scripts/test-round143.mjs` (10 checks, all pass). `stateChanges`
emits gain/loss/reputation entries with exact wording, `carriedItems` and
`standingSummary` feed both the `describe()` key and the transition
announcements, and `withAnnouncements()` in `src/main.js` now diffs inventory
and reputation (with snapshot copies of both) on top of quest/coin changes.
`announce.describeState` speaks carrying/standing lines, dropping empty ones so
there are no double spaces. Added to `REQUIRED_FILES` and manifest regenerated
(198 required files); dist rebuilt and committed. Unit suite at this head:
1955/1955 pass (exit 0). Mobile suite: 184/184 pass (exit 0, 4 profiles).
Browser audit: Round 143 10/10 pass, no page errors, quality restored.

## Next steps
1. Refresh `/worker/state/outbox/publish.json` with head 14d4ce8, commit the checkpoint and end the turn so the supervisor can publish PR-only.
2. Read `/worker/state/outbox/publish-result.json` next cycle to confirm publication.
3. Choose the next small playable/visual improvement; the trusted release channel remains blocked by host git/size limits, so continue the PR-only fallback.
