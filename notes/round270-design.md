# Round 270 — Sable's opening reaches the player (the last idle block wired in)

Why: after round 269 wired Halden's idle module into his dialogue nodes, Sable
was the only cast member left whose `sableIdle` text was computed and then
dropped. Her three dialogue nodes (pre-terrace notes, terrace-seen, fresh)
opened on hand-built sentences and consumed only `idle.node.choices`, so the
whole ladder — owed readings, offer, recall, dusk lanterns, notes, generic —
never reached the dialogue panel.

Two parts, both in the two files that own the seam:

1. `src/sableidle.js`: the pre-terrace notes the old opening hand-built move in
   as data (`LANTERN_NOTE`, `KEY_NOTE_STARTED/FOUND/DONE`, the old wording
   verbatim) plus `sableNotes(state)`, which returns the lantern note when the
   lantern errand row is known and the key note for any live key row. The key
   row is read raw so a non-null, non-empty value of any type counts as "she
   knows", matching round 241's helper; null/missing/throwing reads as no note.
   In the pre-terrace else-branch, notes outrank a remembered topic and the
   dusk light: `opening = 'You have been busy. ' + notes[0]`. The second note
   stays reachable as its own question, which is dialogue.js's job. The terrace
   branches still outrank notes, as they did before.

2. `src/dialogue.js`: all three Sable nodes open on
   `${idle.node.text}${standingGreeting(state, 'sable')}` and reuse the same
   `idle` object for `idleChoices`. The old hand-built `sableKeyNote` helper
   and the knowsKey/knowsLanterns branches are gone; the notes node keeps the
   "What did you say about the key?" second-note question. `KEY_NOTE_*` is
   still exported from dialogue.js as re-exports so existing importers
   (tests/dialogue.test.mjs, scripts/test-round241.mjs) keep working.

Tests: `tests/sableidle.test.mjs` gains seven tests for `sableNotes` (lantern
note, one key note per stage, junk 9 → started, unknown row → empty, order,
throwing/null state, hostile rng on the notes opening) and for the ladder
order (notes outrank recall and dusk, terrace outranks notes).
`tests/dialogue.test.mjs`'s errand-stage opening test now pins the module's
owed-readings sentence (the old assertion pinned the hand-built greeting).
`scripts/test-round270.mjs` drives the real booted game: pure ladder via the
served bundle, fresh/lantern/owed/warm live openings, a screenshot (bytes only)
and no page errors.

Not split across subagents: the dialogue/sableidle seam is one coupled edit.
