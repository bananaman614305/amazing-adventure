# Round 240 — Sable's terrace key line follows the key errand

## The mismatch

`REACTIONS.key` in `src/terrace.js` was a fixed line: "Look down at the grass
south-east of him, by the crates: that is where a dropped thing would fall and
not be seen." Sable kept saying it from the terrace even after the key had been
picked up (`state.quests.key === 'found'`) or returned to Halden (`'done'`, gate
open), the same way Pip's gate line rang wrong before round 239.

## What changed

`src/terrace.js`:

- `KEY_FOUND_LINE` — the key is off the grass by the east wall, carry it to
  Halden at his post and he will open the gate. It never says the key is still
  on the grass, never claims the pack holds it, and never claims the gate is
  open.
- `KEY_DONE_LINE` — Halden has his key back and the gate stands open; the lane
  comes and goes through it. It never sends the player back to the grass.
- `REACTIONS.key` stays the fresh/started line: Halden's own hint names the
  crates south-east, so the line still fits once the errand has started, and it
  is what the `'started'` state and every junk/unknown value continue to get.
- `safeKeyStatus(state)` reads `state.quests.key` with the module's guarded
  `read`/`questsTable` helpers and only recognises `'started' | 'found' |
  'done'`; anything else (junk value, uppercase, null, throwing getter) reads
  as `'none'`.
- `reactionLine(state, questId)` picks the state-aware line for `key` and
  `REACTIONS[questId]` for every other quest; both `terraceReaction` and
  `terraceReactions` go through it.
- `activeStatus(state, questId)` replaces the direct `questStatus` call so a
  throwing getter on the quests table reads as untouched instead of throwing
  out of a dialogue click (this also hardens the pre-existing path).

`tests/terrace.test.mjs`:

- the existing "active quests in quest order" test now asserts
  `REACTIONS[r.quest] === r.line` only for non-key quests (the key's line is
  state-aware now); labels, order and length checks are unchanged.
- new test "the key reaction follows the key errand through found and done":
  started === `REACTIONS.key` (names the crates south-east), found ===
  `KEY_FOUND_LINE` (east wall, Halden, no pack/pocket claim, not open), done ===
  `KEY_DONE_LINE` (key back, gate stands open, no "look down/for"), all three
  distinct, `terraceReactions` picks the same line with label
  `REACTION_LABELS.key` (≤40 chars, shorter than the line).
- new test "the key reaction is total on junk and throwing quest tables":
  junk values fall back to `REACTIONS.key`; null/missing rows and throwing
  getters return `''` without throwing or emitting NaN/undefined.

## What did not change

`REACTION_LABELS` (keys and text), the order of `terraceReactions`, every other
quest's line, `visitTerrace`/`seenTerrace`, dialogue.js wiring, manifest, assets
and the public API.

## Evidence

- `node --test tests/terrace.test.mjs tests/dialogue.test.mjs
  tests/wickwindow-surface.test.mjs` — 90/90 pass.
- `node --test tests/terrace.test.mjs tests/dialogue.test.mjs
  tests/wickwindow-surface.test.mjs tests/manifest.test.mjs` — 100/100 pass.
- `node scripts/test-round240.mjs` — 8/8 PASS on the real booted game, no page
  errors; screenshot `output/playwright/round240-terrace-key.png` 731114 B,
  checked by byte size only (no visual inspection claimed).
- Rebuilt `dist/` via `node scripts/build-preview.mjs`.
