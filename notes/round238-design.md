# Round 238 — Cob's "Are the crates for the Watch really?" reads the key errand

## The gap

After rounds 235-237 taught Cob's Wren and gate-toll answers and Wren's
gate-toll answer to read live errands, the porter's `crates` reply
(`src/cobidle.js`) was the last fixed errand-adjacent line in his block. The
crates by the east wall are where Halden dropped his brass key, so "stacked to
stay" rang wrong while the key quest was open (started: key in the grass by
the crates; found: key out of the grass, still to be handed back; done: key
back, gate open).

## The chunk

- `src/cobidle.js`: guarded `safeKeyStatus(state)` (try/catch; anything other
  than the three string steps reads as `'none'`, a throwing quests table too)
  and `cratesReply(state)` (started / found / done / fresh). Three new
  constants; the fresh line is the original `CRATES_REPLY`. The started line
  points at the grass by the east wall, the found line names Halden and never
  claims the player's pack (Cob cannot see it), the done line says the key is
  back and the gate open. The key errand records no branch in
  `state.outcomes`, so there is no outcome read. Labels, the four-topic order
  and the `crates` recall ("Still stacked for the Watch") are unchanged; the
  recall makes no key claim.
- `tests/cobidle.test.mjs`: four new tests — fresh/started/found/done wording
  and four distinct replies, junk/throwing key tables falling back to the fresh
  line without throwing, the four choices keeping order/label under a live key
  row, determinism and the crates recall making no key claim.
- `scripts/test-round238.mjs`: 7-check browser script booting the real game,
  exercising every key state, the junk paths, the wired Cob node and remembered
  `crates` topic, determinism, screenshot `output/playwright/round238-cob-crates.png`
  (710718 B, size only, no visual inspection claimed) and no page errors.

## Rejected

- **Reading the toll/ledger outcomes in the crates line**: the crates line is
  about the Watch's crates and the key lost beside them; outcomes.toll /
  outcomes.ledger would be guesses the porter would not make. Left untouched.

## Evidence

- `node --test tests/cobidle.test.mjs tests/dialogue.test.mjs` → 105/105 pass.
- `node scripts/test-round238.mjs` → 7/7 PASS (no page errors).
- dist rebuilt: 246 files, 11828 KB, digest
  `9a7e3035204d0e560aff8e79d0ec29be936d10994de0a90294bf06471c4638d0`.

## Process note

Done directly, not split into subagents: the change is one pure module, its
unit test file and one new browser script which are not independent pieces.
