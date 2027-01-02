# Round 282 — refusal flavour lines and the work-menu default intro

The refusal node's opening sentence (the scene line before the standing hint)
and the default line a shopkeeper's work menu opens with move onto the same
seeded two-entry banks as the rest of the reply wording:

- `oswinRefusalFlavour(rng)` in `src/oswinidle.js`
- `haldenRefusalFlavour(rng)` in `src/haldenidle.js`
- `workMenuIntro(rng)` in `src/joblines.js`

`dialogue.js` draws each through `idleRng(state, npcId)`. `workMenu` now
defaults `intro` to `null` and draws `workMenuIntro` when no caller supplied
one; the work board still passes its own `WORK_BOARD_INTRO`, so the board never
gains shopkeeper speech (tests/jobboard.test.mjs holds that). First entry of
each bank is the original literal verbatim; the second keeps the same facts
and speaker. Direct unit tests pin original/alternate/hostile rng/determinism
in tests/joblines.test.mjs, tests/oswinidle.test.mjs and
tests/haldenidle.test.mjs. scripts/test-round282.mjs 7/7 PASS.
