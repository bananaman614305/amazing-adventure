## Current task

**Round 141 (work board extracted to a pure module): complete at exact head a5026140e13123b7b669389ce35c29867912092f.**
New `src/workboard.js` is the single decision layer behind the plaza board:
slip order, cost sentence, faction name, pay at standing, availability. It reuses
`repair.js`'s `JOBS`, `canWork` and `payFor`, so the board and NPC offers can
never drift. `dialogue.js`'s `workMenu` now reads slips from it (board uses
`workBoard`, NPCs use `workSlip` per job) and `JOB_BOARD_SPEAKER` quotes
`WORK_BOARD_INTRO`. Added to `REQUIRED_FILES` and manifest regenerated
(197 required files). New `tests/workboard.test.mjs` holds the contract: slip
order, cost wording, pay scaling across tiers, availability, junk-input
totality, determinism. New `scripts/test-round141.mjs` drives the real board:
opens as a board (not a person), quotes the shared intro, lists the three slips
in order, Carry spends 2 coins without moving the clock and raises trade, Sweep
advances the clock and raises keepers, an unaffordable Carry slip stays on the
board with its canWork reason, quality restored. Unit suite: 1939/1939 pass.
dist rebuilt and committed. publish.json still points at the stale Round 140
head 0f15c72 and needs refreshing to a502614 this cycle.

## Next steps
1. Refresh `/worker/state/outbox/publish.json` with head a502614, commit and end the turn so the supervisor can publish PR-only.
2. Read `/worker/state/outbox/publish-result.json` next cycle to confirm publication.
3. Choose the next small playable/visual improvement after the work-board extraction; the decal-field audit browser check is still open if desired.