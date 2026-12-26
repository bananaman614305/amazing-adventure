## Round 209: Pip's "around here" question is no longer a dead hook

The round-189 survey flagged a fixed line in `src/dialogue.js` —
"What do you do around here?" answering "Run messages, mostly. And
notice things nobody asks me about." — that read no game state at all.

### What changed

- **`src/pipidle.js`** — the question is now the fifth idle choice, with a
  reply that reads the two live facts Pip keeps score of: `cheer` done
  (the player watched the lanterns with Pip) and `key` done (the gate
  stands open). All four combinations get their own line, mirroring
  `wallReply`. A `RECALL` entry lets a next visit open on it. Honest by
  construction: no fixed line ever claims a gate or lantern state that
  isn't true.
- **`src/dialogue.js`** — the dead fixed line is removed; the idle block
  (via the existing `idleChoices` helper) carries the question and its
  reply. `applyChoice` remains the single `remember` site, so taking the
  topic writes `memory.pip.lastTopic` and the next visit can recall it.

### Evidence

- Unit: `node --test tests/*.test.mjs` — 2883/2883 pass (pipidle 21/21,
  dialogue 62/62).
- Browser: `npm run test:browser` — 468/468 checks pass, exit 0.
- Mobile: `npm run test:mobile` — passed (evidence on file).
- `scripts/test-round189.mjs` — 6/6 checks pass.
