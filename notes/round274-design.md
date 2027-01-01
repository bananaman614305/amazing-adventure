# Round 274 — the last two hand-built `mem.talks` openings

## Why

Rounds 269–273 moved every cast member's opening line onto a pure
`*Idle`/opening bank so the wording is unit-testable and seeded. Two nodes in
`src/dialogue.js` still built their opening by hand from `memoryFor(state, …)`
+ `mem.talks > 0`:

- Mara, `status === 'oil_bought' && hasItem(state, 'lantern_oil')` — the
  "Hand it over" flask line, two arms keyed on `mem.talks`.
- Wren, `status === 'none'` and unlocked — three arms: back again
  (`mem.talks > 0`), dues already settled (`duesSettleTheBook`), and the plain
  column. The dues arm was the only place still importing
  `duesSettleTheBook` from state.js into dialogue.js.

This round moves both into their existing pure modules (`src/maraidle.js`,
`src/wrenidle.js`), removes the `memoryFor` reads and the `duesSettleTheBook`
import from dialogue.js for those nodes, and closes one small gap: the Mara
oil-carried node never appended `standingGreeting(state, 'mara')` before, so
the Keepers' warm greeting now rides on it like every other Mara opening.

## What changed

`src/maraidle.js`

- `OIL_BACK_LINES` / `OIL_FIRST_LINES` banks, `maraOilOpening(state, rng)` —
  picks by `hasTalked(state)` (memory.mara.talks finite > 0), every variant
  contains "Hand it over".
- Bad `rng` falls back to `pick`'s middle variant; junk/hostile state reads as
  a first visit (same guard pattern as `maraIdle`).

`src/wrenidle.js`

- `NOTES_BACK_LINES`, `DUES_MISSING_LEDGER_LINES`, `MISSING_LEDGER_LINES`
  banks and `wrenMissingLedger(state, rng)`.
- Order: back again (`hasTalked` on memory.wren) → dues settled
  (`flagOn(state, 'dues_paid')`, wrapped in try/catch because flagOn throws on
  hostile getters) → plain column.
- The original hand-built lines are kept verbatim as the first variant of each
  bank; second variants are alternate phrasings. No variant mentions lanterns
  (the old notes wording was dropped in an earlier round and must not come
  back). The back-again dues-agnostic line is preserved.

`src/dialogue.js`

- Mara oil-carried node: `` `${maraOilOpening(state, idleRng(state, 'mara'))}${standingGreeting(state, 'mara')}` ``
- Wren fresh ledger-missing node: `` `${wrenMissingLedger(state, idleRng(state, 'wren'))}${greeting}` ``
- Removed the now-unused `duesSettleTheBook` import and the two `mem` locals.

## Tests

- `tests/maraidle.test.mjs` +5: bank difference, talks trigger, "Hand it over"
  on every variant, determinism, bad rng → middle variant, junk/hostile state.
- `tests/wrenidle.test.mjs` +7: plain bank, back-again bank, dues outranks
  plain and back-again outranks dues (+ falsy dues values), every non-back
  variant names the ledger and none mentions lanterns, both variants reachable
  per bank, determinism + bad rng middle, junk/hostile state.
- `tests/dialogue.test.mjs` +2 seam tests: Mara's oil-carried node on
  `maraOilOpening` (first visit exact text at neutral, back-again differs,
  delivery choice kept, Keepers greeting appended when warm); Wren's fresh
  ledger-missing node on `wrenMissingLedger` (plain / dues / back again,
  Market greeting appended, offer kept). Note: at neutral standing Wren
  refuses the ledger offer, so the warm states use reputation.trade = 30.
- `scripts/test-round274.mjs` — live booted-game check of the served bundle
  (pure banks) and the live dialogue text for warm Wren (plain), dues Wren,
  back-again Wren, Mara with oil, and warm Mara with the Keepers greeting.
  Saves one screenshot (bytes only).

## Split

Two independent parts were launched as fork subagents in one message: Mara
(`maraidle` + tests) and Wren (`wrenidle` + tests). The Wren subagent failed
immediately with a pool 503 ("a request for this task is already running"), so
that part was done directly in the parent. The seam tests, dialogue wiring,
browser check and review were done by the parent.
