# Round 269 — Halden's opening names the settled toll (and finally reaches the player)

Why: the round-268 survey of idle openings found Halden the one cast member whose
idle block never opened his node. `haldenIdle` computes a live-fact opening
(key in pack, open gate, a remembered topic, dusk lanterns, generic), and the
unit tests pin it — but `dialogue.js` only consumed `idle.node.choices` through
`idleChoices`. The done node returned one fixed line ("The gate stands open, and
the Watch is easier for it. Much obliged.") and the default node its own
`Still here` / `Keep off the walls` pair. So the pure ladder was computed and
dropped on every visit, and the toll branch this round adds would never have
been said: the toll can only be raised after the key is back, and that branch
was the one with the hard-coded text.

Two parts, both in the two files that already own the seam:

1. `src/haldenidle.js`: `tollBranch(state)` reads the settled toll branch from
   the quest row (`collected` / `waived`, in flight) or `state.outcomes.toll`
   (`finishToll` collapses the row to `done` first), behind the same guard as
   `tollReply` so the opening and the answer cannot disagree. The opening ladder
   inserts it for `key === 'done'` above the open-gate line (a settled toll is
   the newer, more specific fact about the same visit) and below the key in the
   pack. `WAIVED_OPENING_LINES` (Halden's conscience) and
   `COLLECTED_OPENING_LINES` (the Watch's ledger) each have two variants, one
   rng draw as before.

2. `src/dialogue.js`: the done node and the default node now open on
   `${idle.node.text}${standingGreeting(state, 'halden')}` like Mara, Pip, Wren
   and Cob, and the done node reuses the single `idle` object it already
   computes for its choices. The standing greeting rides on the text because
   the pure module does not know faction tiers. The default node's old
   `mem.talks > 0` wording is gone; the unreferenced `mem` local was removed.
   The key-returned and key-started nodes are unchanged.

Tests: `tests/haldenidle.test.mjs` gains two tests for the ladder (waived and
collected openings, in-flight row, junk/throwing outcomes, no branch → gate
line; key in pack and unread key row still outrank the toll).
`tests/dialogue.test.mjs` gains two seam tests: the done node opens on the
waived branch (live and after `finishToll`), the collected branch differs, the
toll choices survive, and nothing settled → the open-gate line; the default node
opens on the idle text and a remembered topic. `scripts/test-round269.mjs`
checks the pure rule in the served bundle, then the live dialogue panel for
waived → collected → cleared (open gate), screenshot size only and no page
errors.

Done directly rather than split across agents: one pure-module ladder plus one
seam rewiring in files that are tightly coupled; a subagent on one half would
have hit the seam the other half changes.
