# Round 241 — Sable's pre-terrace key note follows the key errand

## The mismatch

Sable's pre-terrace note — the line a player hears when they have spoken to
Mara or Halden but not yet climbed the ramp — was a fixed sentence:
"Halden's key will be in the grass. Small brass things always are." The note
was gated on `knowsKey` (`questStatus(state, 'key') !== 'none'`), which stays
true forever once the errand exists, so Sable kept telling the player to look
in the grass after the key was off the grass (`state.quests.key === 'found'`)
and after it was back on Halden's belt (`'done'`, gate open). The same
ring-wrong family as round 238 (Pip's crates), 239 (Pip's gate) and 240
(Sable's terrace key line).

## What changed

`src/dialogue.js`:

- Three exported constants replace the fixed sentence: `KEY_NOTE_STARTED`
  (the original wording, kept verbatim), `KEY_NOTE_FOUND` ("off the grass now
  — carry it to his post and he will open the gate"; never claims the pack or
  pocket holds it, never says the gate is open) and `KEY_NOTE_DONE`
  ("Halden has his key back and the gate stands open"; never sends the player
  back to the grass).
- `sableKeyNote(state)` reads `state.quests.key` inside try/catch: only the
  exact `'found'` and `'done'` steps replace the started sentence; any other
  non-empty value (junk, an unknown step) keeps the old "she knows" behaviour
  so no live errand loses its note; `null`, `undefined`, `''` and `'none'`,
  a missing row, a non-object quests table or a throwing getter read as
  untouched — no note, no throw.
- `knowsKey` is derived from the note instead of an unguarded
  `questStatus` call, and the `maps` and `lanterns` quest reads in Sable's
  `talk` are wrapped the same way, so a hostile quests table now opens the
  plain "Mind the ink" node instead of throwing out of a dialogue click
  (audited against throwing/null/array quests and throwing `maps` and
  `lanterns` rows: all six degrade to a node).

`src/terrace.js`: the `questStatus` import left unused by round 240 is
dropped (line 12).

`tests/dialogue.test.mjs`: two new tests — the note follows started, found
and done (found matches /grass/ and /Halden/, not /pack|pocket|carrying/i and
not open-gate wording; done matches key-back and open-gate wording, never
"look for"; all three distinct, the choice replays the note verbatim), and
totality on junk (`'DONE'`, `'exploded'`, `9` fall back to the started note)
and hostile tables (null/missing row, null/array quests, throwing row and
throwing quests getter offer no note and never throw).

`scripts/test-round241.mjs`: 8-check browser script driving the real booted
game (quality pinned low) through the three live states, the fresh state,
the junk and throwing paths, the standing choices on both nodes,
determinism, a screenshot and page-error capture.

## What did not change

The started sentence's wording, the "What did you say about the key?" label,
the lantern note, every other Sable branch and every other NPC, the terrace
lines from round 240 (`KEY_FOUND_LINE` / `KEY_DONE_LINE` stay separate: those
are spoken from the terrace, the notes are spoken below it), `REACTION_LABELS`,
the manifest, assets and the public API.

## Evidence

- `node --test tests/dialogue.test.mjs tests/terrace.test.mjs` — 86/86 pass
  (was 81 pass / 5 fail before the guards: the same hostile-table cases used
  to throw out of Sable's talk).
- `node --test tests/dialogue.test.mjs tests/terrace.test.mjs
  tests/state.test.mjs tests/manifest.test.mjs tests/preview.test.mjs
  tests/sableidle.test.mjs` — 190/191 pass; the one failure is the stale
  committed `dist/` preview, which this round rebuilds after the source
  commit.
- `node scripts/test-round241.mjs` — 7/7 PASS on the real booted game, no
  page errors; screenshot `output/playwright/round241-sable-key-note.png`
  731139 B, checked by byte size only (no visual inspection claimed).
- Host verifications `verify release tests|browser|mobile` queued on the
  committed head after the dist rebuild; ids recorded in GRUNT_STATUS.md.
