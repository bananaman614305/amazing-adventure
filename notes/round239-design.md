# Round 239 — Pip's gate answer follows the key errand

## The mismatch

Pip's "What is beyond the gate?" reply was a two-way switch: `key === 'done'`
got the open line, everything else got `GATE_LOCKED_REPLY` — "Halden says the
key is somewhere and will not say where." That line is true only before the
errand starts. The moment `state.quests.key` is `'started'`, Halden's own
dialogue has already told the player where he dropped the key ("South-east, by
the crates"), and once it is `'found'` the key is off the grass. Pip repeating
"will not say where" in those states rings wrong, the same way Cob's crates
answer did before round 238.

## What changed

`src/pipidle.js` gains a guarded `safeKeyStatus(state)` that reads
`state.quests.key` and returns `'none' | 'started' | 'found' | 'done'`, and
`gateReply(state)` maps it to four lines:

- `'none'` — the original `GATE_LOCKED_REPLY` (locked; key unspoken for; no
  location named).
- `'started'` — `GATE_STARTED_REPLY`: still locked, Halden dropped the key
  south-east by the crates and said so himself.
- `'found'` — `GATE_FOUND_REPLY`: still locked for now, the key is off the
  grass by the east wall, get it back to Halden at his post. It never claims
  the player is carrying it, and never claims the gate stands open.
- `'done'` — the original `GATE_OPEN_REPLY`.

The key errand has no `state.outcomes` row, so none is read or invented. Any
junk or throwing quest table falls back to `'none'` and the fresh line, as
every other reader in the module does.

## What did not change

Pip's five labels, their order (`ribbon, wall, gate, trader, aroundHere`), the
`RECALL.gate` text (it makes no key claim), the opening-line ladder, and every
other reply. No Three.js, assets, manifest or public API touched.

## Evidence

- `node --test tests/pipidle.test.mjs tests/dialogue.test.mjs` — all pass
  (new tests: four-state gate reply wording/distinctness, junk and throwing
  quest tables falling back to fresh).
- `node scripts/test-round239.mjs` — 7/7 browser checks on the real booted
  game; screenshot `output/playwright/round239-pip-gate.png` saved and checked
  by byte size only (no visual inspection claimed).
- Rebuilt `dist/` via `node scripts/build-preview.mjs`.
