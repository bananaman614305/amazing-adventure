## Current task

Round 183 (**The paid quests name their pay in the journal**) is in flight on `grunt/round183-quest-pay-voice` (branched from the frozen round-182 head `2108b87`). The round-182 release is **blocked host-side** and is reported in `needs-supervision.json`.

- **Four pay clauses appended** in `src/state.js` (existing beats untouched, per house style): wicks — "Two coins for the round, and the Keepers' thanks besides."; tally — "Halden counts two coins into your hand and does not grumble about it."; arrears (both doneBy branches) — "Wren pays you three coins for the errand, and the books still balance." / "She still finds three coins for you, and will not hear of anything less."; lanterns — "Mara presses three coins into your hand, and her promise is in your pack — the Keepers owe you a favour now." Each agrees with the code's reward (WICKS_REWARD/TALLY_REWARD = 2 coins, ARREARS_REWARD = 3, deliverOil = 3 + keeper_promise) and with the NPC offer lines (dialogue.js:319, 612).
- **The arrears edge**: no literal `done` — journalEntries renders doneBy[outcome] (state.js:940), so both branch strings carry their own clause.
- **The wicks edge**: trimWicks pays once (wicksPaid) and wicksAtDawn clears the trim but not the pay; the clause is the same promise-kept shape as round 182's maps line, so left as-is.
- **Design note** at `/worker/state/outbox/round183-design.md`; audit that picked the four at `/worker/state/outbox/round183-audit.md`.

Checks so far: focused units pass. Three subagents running in parallel: unit tests pinning the four clauses (incl. both arrears branches), `scripts/test-round183.mjs` browser check driving each quest to done and asserting the clause in the journal, and an independent review of the four edits.

## Next steps

1. Integrate the three subagent results: apply any fixes from the review, run the new unit tests + focused suites, run `node scripts/test-round183.mjs`.
2. Commit sources, rebuild dist (`node scripts/build-preview.mjs`, clean tree), commit dist, run the full unit + browser + mobile suites once.
3. Drive the round-182 release when the host unblocks it (verifications 25036de3/e5fb1c1f/f320d506 all valid at 2108b87; prepare 514f6a77/63580683 blocked on `release_not_advanced`).
